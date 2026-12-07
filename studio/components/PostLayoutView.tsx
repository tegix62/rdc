import {useEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties} from 'react'
import {useClient} from 'sanity'
import type {UserViewComponent} from 'sanity/structure'
import {LAYOUT_PX, LAYOUT_TEXT_PX, parsePostLayout, pictureFit, postCells} from '../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../src/lib/layout/postFlow'
import {GREY, INK} from '../../src/lib/layout/render'
import {label} from '../tools/ui'

/*
  THE LAYOUT VIEW (stage 1, read-only). A blog post's real words and pictures
  on its layout, placed by the same function the page uses (postCells), drawn
  with the page's own grid at the pane's width. The text is the page's text
  size scaled by pane width / LAYOUT_PX, so the rows the estimate gives are the
  rows the view shows. It follows the draft being edited, one placement per
  animation frame at most, so typing is not slowed. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/

const HEADING = /^h[1-6]$/
const plain = (b: any): string => (Array.isArray(b?.children) ? b.children : []).map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('')

/* image-<id>-<W>x<H>-<ext> to a CDN address, by hand: no dependency, nothing stored. */
function imageSrc(item: any, projectId: string, dataset: string): string | null {
  const ref = item?.asset?._ref
  const m = typeof ref === 'string' ? /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref) : null
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=800&auto=format` : null
}

const css = (s: string): CSSProperties =>
  Object.fromEntries(s.split(';').filter(Boolean).map((d) => {
    const [k, v] = d.split(':')
    return [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.trim()]
  }))

const boxLabel: CSSProperties = {border: `1px solid ${INK}`, font: '12px/18px sans-serif', color: INK, padding: '2px 6px', boxSizing: 'border-box', height: '100%'}

function Words({items, opening}: {items: any[]; opening: boolean}) {
  return (
    <>
      {items.map((b, i) => {
        const heading = HEADING.test(b.style ?? '')
        const style: CSSProperties = heading
          ? {margin: i > 0 ? 'calc(64px * var(--s)) 0 calc(8px * var(--s))' : '0 0 calc(8px * var(--s))', fontSize: 'inherit', lineHeight: 1.2, fontWeight: 700}
          : {margin: '0 0 2.5375em', lineHeight: opening && i === 0 ? 1.5 : 1.75, paddingLeft: b.listItem ? '1.25em' : 0}
        return <p key={b._key ?? i} style={style}>{b.listItem ? '– ' : ''}{plain(b)}</p>
      })}
    </>
  )
}

function Picture({item, src}: {item: any; src: string | null}) {
  const whole = pictureFit(item) === 'whole'
  const wrap: CSSProperties = {position: 'relative', height: '100%', background: src ? undefined : GREY, border: whole ? `1px solid ${GREY}` : undefined, boxSizing: 'border-box'}
  const fill: CSSProperties = {position: 'absolute', inset: whole ? 'calc(16px * var(--s))' : 0, width: '100%', height: '100%', objectFit: whole ? 'contain' : 'cover', display: 'block'}
  if (whole) { fill.width = 'calc(100% - 2 * 16px * var(--s))'; fill.height = 'calc(100% - 2 * 16px * var(--s))' }
  return <div style={wrap}>{src && <img src={src} alt="" style={fill} />}</div>
}

function Content({piece, opening, src}: {piece: Piece; opening: boolean; src: (i: any) => string | null}) {
  const first = piece.items[0]
  if (first?._type === 'image') return <Picture item={first} src={src(first)} />
  if (piece.items.every((i) => i?._type === 'block')) return <Words items={piece.items} opening={opening} />
  return <div style={boxLabel}>{first?._type ?? 'block'}</div>
}

export const PostLayoutView: UserViewComponent = (props) => {
  const doc = (props.document.displayed ?? {}) as any
  const body = doc.body
  const layoutSpec: unknown = doc.layoutSpec
  const layout = useMemo(() => parsePostLayout(layoutSpec), [layoutSpec])
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config() as {projectId: string; dataset: string}

  /* How wide the pane is */
  const pane = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(LAYOUT_PX)
  useEffect(() => {
    const el = pane.current
    if (!el) return
    const read = () => setW(el.getBoundingClientRect().width || LAYOUT_PX)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* Which pictures have transparency, so the view crops and shows whole as the page does (pictureFit) */
  const refs = useMemo(
    () => (Array.isArray(body) ? [...new Set(body.flatMap((i: any) => (i?._type === 'image' && typeof i.asset?._ref === 'string' ? [i.asset._ref as string] : [])))].sort() : []),
    [body],
  )
  const refKey = refs.join('|')
  const [alpha, setAlpha] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (!refs.length) return
    let live = true
    Promise.resolve(client.fetch<{_id: string; hasAlpha?: boolean}[]>('*[_id in $refs]{_id, "hasAlpha": metadata.hasAlpha}', {refs}))
      .then((rows) => { if (live) setAlpha(Object.fromEntries((rows ?? []).map((r) => [r._id, r.hasAlpha === true]))) })
      .catch(() => undefined)
    return () => { live = false }
  }, [refKey, client])

  /* Placement: at most once a frame, however fast the draft changes */
  const [model, setModel] = useState<ReturnType<typeof postCells> | null>(null)
  useEffect(() => {
    if (!layout) { setModel(null); return }
    const id = requestAnimationFrame(() => {
      if (process.env.NODE_ENV !== 'production') (window as any).__placements = ((window as any).__placements ?? 0) + 1
      const withAlpha = Array.isArray(body) ? body.map((i: any) => (i?._type === 'image' ? {...i, hasAlpha: alpha[i.asset?._ref] === true} : i)) : body
      setModel(postCells(layout, withAlpha))
    })
    return () => cancelAnimationFrame(id)
  }, [layout, body, alpha])

  const src = (i: any) => imageSrc(i, projectId, dataset)
  const firstText = model?.cells.find((c) => c.piece.items.some((i: any) => i?._type === 'block'))
  return (
    <div ref={pane} style={{padding: '16px 0', boxSizing: 'border-box', width: '100%'}}>
      {!layoutSpec ? (
        <div style={{...label, width: 'auto'}}>Put a layout on this post from Layouts (Use on post).</div>
      ) : !layout ? (
        <div style={{...label, width: 'auto'}}>This post's layout could not be read.</div>
      ) : (
      <div style={{containerType: 'inline-size', ['--s' as any]: w / LAYOUT_PX}}>
        <div
          data-grid
          style={{
            display: 'grid', gridTemplateColumns: `repeat(${model?.units ?? 52}, 1fr)`, gridAutoRows: `minmax(calc(100cqw / ${model?.units ?? 52}), auto)`,
            fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, color: INK, columnGap: 0,
          }}
        >
          {model?.cells.map((c: Cell, i: number) => (
            <div key={i} data-cell data-style={c.style} style={{...css(c.style), position: 'relative', minWidth: 0}}>
              <Content piece={c.piece} opening={c === firstText} src={src} />
            </div>
          ))}
        </div>
        {model && model.rest.length > 0 && (
          <div data-rest style={{marginTop: 24, borderTop: `1px solid ${INK}`, paddingTop: 12, fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`}}>
            {model.rest.map((p, i) => (
              <div key={i} data-piece><Content piece={p} opening={false} src={src} /></div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  )
}
