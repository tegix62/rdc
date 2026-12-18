import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import type {UserViewComponent} from 'sanity/structure'
import {fitPostBaselines} from '../../src/lib/layout/postBaseline'
import {setSpots, gridSpots} from '../../src/lib/layout/postSet'
import {LAYOUT_PX, LAYOUT_TEXT_PX, parsePostLayout, pictureFit, pinTakes, placedBoxes, postCells, withHeader} from '../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../src/lib/layout/postFlow'
import {moveBox, resizeBox, resizeCorner} from '../../src/lib/layout/edit'
import type {Corner, Edge} from '../../src/lib/layout/edit'
import {serializeLayout} from '../../src/lib/layout/spec'
import type {Lattice, Layout, TextAmount} from '../../src/lib/layout/types'
import {GREY, INK, typeStyles} from '../../src/lib/layout/render'
import {BUILT_IN, LATTICES, buildLattice, cleanLatticeSpec} from '../../src/lib/layout/lattices'
import {postInventory} from '../../src/lib/layout/postInventory'
import {sectionsToBody} from '../../src/lib/layout/pageBody'
import type {Candidate} from '../../src/lib/layout/dealForPost'
import {countsChanged, countsLine, dealCandidates, heldBoxes} from '../lib/postDeal'
import {DEFAULT_LATTICE_KEY, startCounts, startLattice, textCharsPerBox} from '../lib/dealDefaults'
import {layoutLattice} from '../lib/layoutsModel'
import {measureFromDom} from '../lib/measureDom'
import {addBoxAt, bakeView, deleteBox, dragUnit, ensureIds, needsConfirm, pinItem, pinsKeepTaking, unpinItem} from '../lib/postLayoutOps'
import {PAPER, btn, label} from '../tools/ui'
import {Choice, Row, Stepper} from '../tools/ControlStrip'

/*
  THE LAYOUT VIEW (stage 1, read-only). A blog post's real words and pictures
  on its layout, placed by the same function the page uses (postCells), drawn
  with the page's own grid at the pane's width. The text is the page's text
  size scaled by pane width / LAYOUT_PX, so the rows the estimate gives are the
  rows the view shows. It follows the draft being edited, one placement per
  animation frame at most, so typing is not slowed.

  Stage 2: a box is selected by a click, moved by dragging its middle and
  resized by an edge or corner, with the Layouts tool's snapping (edit.ts) and
  its Free toggle. While a drag is going the boxes are drawn as the layout drew
  them (a wireframe), because a drag is in the layout's units and the page's
  fitted heights are not one to one with them; on drop the edit is written once,
  to the post's draft only, and the view returns to the post.

  Stage 3: in Content mode a drag moves what is in a box instead of the box.
  Dropped on another box of its kind the item is pinned there (a picture dropped
  on a picture swaps the two, both pinned); dropped on the list below it is let
  go. A text drag moves a unit (dragUnit): a paragraph, a heading with its
  paragraph, or a whole list. A drop is saved only if the page would honour it
  (pinTakes), so what is arranged here is what the page shows. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/

const HEADING = /^h[1-6]$/
/* The page's faces (src/styles/parts/01-base.css): Gothic A1 for reading, Inter Tight for headings; loaded in sanity.config.ts */
const BODY_FACE = "'Gothic A1', sans-serif"
const HEADING_FACE = "'Inter Tight Variable', 'Inter Tight', sans-serif"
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

type Mode = 'move' | Edge | Corner
interface Drag {mode: Mode; x: number; y: number; base: Layout; index: number; moved: boolean; next: Layout}

const EDGES: {mode: Edge | Corner; style: CSSProperties; cursor: string}[] = [
  {mode: 'left', style: {left: -3, top: 10, bottom: 10, width: 6}, cursor: 'ew-resize'},
  {mode: 'right', style: {right: -3, top: 10, bottom: 10, width: 6}, cursor: 'ew-resize'},
  {mode: 'top', style: {top: -3, left: 10, right: 10, height: 6}, cursor: 'ns-resize'},
  {mode: 'bottom', style: {bottom: -3, left: 10, right: 10, height: 6}, cursor: 'ns-resize'},
  {mode: 'tl', style: {left: -4, top: -4, width: 10, height: 10}, cursor: 'nwse-resize'},
  {mode: 'tr', style: {right: -4, top: -4, width: 10, height: 10}, cursor: 'nesw-resize'},
  {mode: 'bl', style: {left: -4, bottom: -4, width: 10, height: 10}, cursor: 'nesw-resize'},
  {mode: 'br', style: {right: -4, bottom: -4, width: 10, height: 10}, cursor: 'nwse-resize'},
]

/* A finger needs more to hold than a pointer does */
const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
const fat = (style: CSSProperties): CSSProperties => {
  const out: Record<string, any> = {...style}
  for (const k of ['left', 'right', 'top', 'bottom'] as const) if (typeof out[k] === 'number' && out[k] < 0) out[k] = out[k] - 8
  if (typeof out.width === 'number') out.width += 16
  if (typeof out.height === 'number') out.height += 16
  return out
}

const boxLabel: CSSProperties = {border: `1px solid ${INK}`, font: '12px/18px sans-serif', color: INK, padding: '2px 6px', boxSizing: 'border-box', height: '100%'}

/*
  The page's baseline (03-blog.css, THE BASELINE), with the same numbers: --b is half a lattice unit; a line is 3
  baselines, a paragraph's space 4, a heading 6 above and none below; the first line is moved to land on a baseline,
  using where the fonts' baselines fall in their lines as measured at run time (--base-body, --base-head; see
  lib/layout/postBaseline.ts), or the large-size fractions until then.
*/
const PROSE: CSSProperties = {position: 'relative', lineHeight: 'calc(3 * var(--b))', top: 'calc(round(nearest, var(--bb), var(--b)) - var(--bb))', ['--bb' as any]: 'var(--base-body, calc(1.5 * var(--b) + 0.3em))'}
const HEAD_LINE: CSSProperties = {fontSize: 'inherit', lineHeight: 'calc(3 * var(--b))', fontWeight: 700, fontFamily: HEADING_FACE}

function Words({items}: {items: any[]; opening: boolean}) {
  return (
    <div data-prose style={PROSE}>
      {items.map((b, i) => {
        const heading = HEADING.test(b.style ?? '')
        const last = i === items.length - 1
        const style: CSSProperties = heading
          ? {...HEAD_LINE, margin: `${i > 0 ? 'calc(6 * var(--b))' : '0'} 0 0`, position: 'relative', top: 'calc(var(--bb) - var(--base-head, calc(1.5 * var(--b) + 0.36em)))', textWrap: 'balance'} as CSSProperties
          : {margin: last || (b.listItem && items[i + 1]?.listItem) ? 0 : '0 0 calc(4 * var(--b))', paddingLeft: b.listItem ? '1.25em' : 0, hyphens: 'auto', textWrap: 'pretty'} as CSSProperties // as the page's .prose p
        return <p key={b._key ?? i} data-key={b._key} style={style}>{b.listItem ? '– ' : ''}{plain(b)}</p>
      })}
    </div>
  )
}

function Picture({item, src, inline = false}: {item: any; src: string | null; inline?: boolean}) {
  const whole = pictureFit(item) === 'whole'
  const dims = typeof item?.asset?._ref === 'string' ? /-(\d+)x(\d+)-[a-z0-9]+$/.exec(item.asset._ref) : null
  const wrap: CSSProperties = {position: 'relative', ...(inline ? {aspectRatio: dims ? `${dims[1]} / ${dims[2]}` : '4 / 3'} : {height: '100%'}), background: src ? undefined : GREY, border: whole ? `1px solid ${GREY}` : undefined, boxSizing: 'border-box'}
  const fill: CSSProperties = {position: 'absolute', inset: whole ? 'calc(16px * var(--s))' : 0, width: '100%', height: '100%', objectFit: whole ? 'contain' : 'cover', display: 'block'}
  if (whole) { fill.width = 'calc(100% - 2 * 16px * var(--s))'; fill.height = 'calc(100% - 2 * 16px * var(--s))' }
  return <div style={wrap}>{src && <img src={src} alt="" style={fill} />}</div>
}

/* A sketches box's pictures at their own shapes, as the page draws them (setSpots), or the plain grid. */
function SetTiles({piece, set, src}: {piece: Piece; set: NonNullable<Cell['set']>; src: (i: any) => string | null}) {
  const ratio = (i: any) => { const d = typeof i?.asset?._ref === 'string' ? /-(\d+)x(\d+)-[a-z0-9]+$/.exec(i.asset._ref) : null; return d ? Number(d[1]) / Number(d[2]) : 1 }
  const spots = setSpots(set.mode, piece.items.map(ratio), set.w, set.h)
  const tile = (i: any, k: number, pos: CSSProperties) => (
    <div key={k} data-tile style={{background: GREY, boxSizing: 'border-box', ...pos}}>
      {src(i) && <img src={src(i)!} alt="" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />}
    </div>
  )
  const where = spots?.pct ?? gridSpots(piece.items.length)
  return <div data-set-tiles style={{position: 'relative', height: '100%'}}>{piece.items.map((i, k) => { const q = where.find((x) => x.i === k)!; return tile(i, k, {position: 'absolute', left: `${q.x}%`, top: `${q.y}%`, width: `${q.w}%`, height: `${q.h}%`}) })}</div>
}

function Content({piece, opening, src, inline = false, set}: {piece: Piece; opening: boolean; src: (i: any) => string | null; inline?: boolean; set?: Cell['set']}) {
  const first = piece.items[0]
  if (piece.kind === 'set' && set) return <SetTiles piece={piece} set={set} src={src} />
  if (first?._type === 'image') return <Picture item={first} src={src(first)} inline={inline} />
  if (piece.items.every((i) => i?._type === 'block')) return <Words items={piece.items} opening={opening} />
  return <div style={boxLabel}>{first?._type ?? 'block'}</div>
}

/* The boxes as the layout drew them, while a drag is going: exact, so what is dragged is what is saved. */
function Wireframe({layout, selected, w}: {layout: Layout; selected: number | null; w: number}) {
  const {boxes, units, indexes} = placedBoxes(layout)
  const unit = w / units
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const bottom = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : 0
  return (
    <div style={{position: 'relative', height: (bottom - top) * unit}}>
      {boxes.map((b, i) => (
        <div
          key={indexes[i]} data-wire
          style={{position: 'absolute', left: b.x * unit, top: (b.y - top) * unit, width: b.w * unit, height: b.h * unit, boxSizing: 'border-box', border: `1px solid ${indexes[i] === selected ? INK : GREY}`, background: PAPER, font: '12px/18px sans-serif', color: indexes[i] === selected ? INK : GREY, padding: '2px 6px'}}
        >
          {b.kind}
        </div>
      ))}
    </div>
  )
}

/* Deal for this post: candidates dealt from the post's own counts, previewed in the grid, saved only by Use this.
   The rows are the Layouts tool's strip (docs/superpowers/specs/2026-12-16-post-deal-lattices-design.md). */
const AMOUNTS: {id: TextAmount; label: string}[] = [{id: 'little', label: 'Little'}, {id: 'some', label: 'Some'}, {id: 'lots', label: 'Lots'}]
const readDefault = (): string | null => { try { return localStorage.getItem(DEFAULT_LATTICE_KEY) } catch { return null } }

function DealPanel({body, saved, preview, onPreview, onUse}: {
  body: unknown; saved: Layout | null; preview: Layout | null
  onPreview: (l: Layout | null) => void; onUse: (l: Layout) => void
}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [cands, setCands] = useState<Candidate[] | null>(null)
  const [custom, setCustom] = useState<Lattice[]>([]) // Chris's own lattices, as the Layouts tool loads them
  const [defaultId, setDefaultId] = useState<string | null>(readDefault)
  const [picked, setPicked] = useState<string | null>(null)
  const [counts, setCounts] = useState(() => startCounts(body))
  const [loose, setLoose] = useState(0)
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch<{_id: string; spec?: string}[]>('*[_type == "latticeDef" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, spec}'))
      .then((rows) => {
        if (!live) return
        const out: Lattice[] = []
        for (const r of rows ?? []) {
          try { out.push(buildLattice(cleanLatticeSpec({...JSON.parse(r.spec ?? ''), id: r._id}))) } catch { /* one that no longer checks is skipped */ }
        }
        setCustom(out)
      })
      .catch(() => undefined)
    return () => { live = false }
  }, [client])
  const all = useMemo(() => [...BUILT_IN.map((id) => LATTICES[id]), ...custom], [custom])
  /* held boxes (a pin, or locked) live on one lattice: a deal around them stays on it */
  const holds = heldBoxes(saved, body).length > 0
  const chosenId = holds && saved ? saved.latticeId : picked ?? startLattice(defaultId, all.map((l) => l.id))
  const lattice = holds && saved ? layoutLattice(saved) : all.find((l) => l.id === chosenId) ?? LATTICES.post
  const hasWords = useMemo(() => postInventory(body).words > 0, [body])
  const changed = countsChanged(saved, body)
  const setInv = (k: 'text' | 'image' | 'video', n: number) => setCounts((c) => ({...c, inventory: {...c.inventory, [k]: n}}))
  const deal = () => {
    /* box heights come from the post's own length: its characters shared across the text boxes asked for */
    const m = measureFromDom(lattice.unitPx, typeStyles('site'), {textChars: textCharsPerBox(body, counts.inventory.text, counts.amount)})
    try {
      if (process.env.NODE_ENV !== 'production') (window as any).__lastDeal = {...counts.inventory, loose, amount: counts.amount}
      setCands(dealCandidates(saved, body, lattice, m, Math.floor(Math.random() * 1e9), {inventory: counts.inventory, amount: counts.amount, loose}))
      onPreview(null)
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  const close = () => { setCands(null); onPreview(null) }
  /* candidates were dealt and fitted for the post as it was: when it changes they are put away and the counts start again from the post */
  const bodyKey = JSON.stringify(body ?? null)
  const seenKey = useRef(bodyKey)
  useEffect(() => { if (seenKey.current !== bodyKey) { seenKey.current = bodyKey; setCounts(startCounts(body)); close() } }, [bodyKey])
  const makeDefault = () => {
    setDefaultId(chosenId)
    try { localStorage.setItem(DEFAULT_LATTICE_KEY, chosenId) } catch { /* it lasts this visit */ }
  }
  return (
    <div data-deal style={{marginBottom: 8}}>
      <div style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 4}}>
        <button data-deal-open style={btn(!!cands)} onClick={() => (cands ? close() : deal())}>Deal for this post</button>
        {changed && !cands && (
          <>
            <span data-deal-note style={{font: '12px/18px sans-serif', color: INK, marginLeft: 16}}>{changed}</span>
            <button data-redeal style={{...btn(false), marginLeft: 8}} onClick={deal}>Re-deal for the new counts</button>
          </>
        )}
      </div>
      {cands && (
        <div style={{marginTop: 8}}>
          <div style={{...label, width: 'auto', marginBottom: 4}}>{countsLine(body)}</div>
          <Row label="Pieces">
            <span data-stepper="text"><Stepper label="Text" value={counts.inventory.text} min={hasWords ? 1 : 0} onChange={(n) => setInv('text', n)} /></span>
            <span data-stepper="image"><Stepper label="Picture" value={counts.inventory.image} onChange={(n) => setInv('image', n)} /></span>
            <span data-stepper="video"><Stepper label="Video" value={counts.inventory.video} onChange={(n) => setInv('video', n)} /></span>
            <button style={btn(false)} onClick={() => setCounts(startCounts(body))}>From post</button>
          </Row>
          <Row label="Lattice">
            {all.map((l) => (
              <button key={l.id} data-lattice-pick={l.id} aria-pressed={chosenId === l.id} disabled={holds} style={btn(chosenId === l.id, holds)} onClick={() => !holds && setPicked(l.id)}>{l.name}</button>
            ))}
            <button disabled={holds} style={{...btn(defaultId === chosenId, holds), marginLeft: 8}} onClick={makeDefault}>Default</button>
            {holds && <span data-lattice-held style={{font: '12px/18px sans-serif', color: INK, marginLeft: 16}}>Pinned or locked boxes keep this layout's lattice.</span>}
          </Row>
          <Row label="Text amount">
            <Choice<TextAmount> value={counts.amount} options={AMOUNTS} onChange={(amount) => setCounts((c) => ({...c, amount}))} />
            <span style={{...label, marginLeft: 24, width: 44}}>Loose</span>
            <input data-loose type="range" min={0} max={100} value={Math.round(loose * 100)} onChange={(e) => setLoose(Number(e.target.value) / 100)} />
            <span style={{width: 28, marginLeft: 6}}>{Math.round(loose * 100)}</span>
            <button style={{...btn(true), marginLeft: 24}} onClick={deal}>Deal</button>
          </Row>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            {cands.map((c, i) => (
              <button key={c.seed} data-candidate={i} data-lattice={c.layout.latticeId} data-fits={c.fits ? '' : undefined} onClick={() => onPreview(c.layout)}
                style={{width: 168, padding: 4, background: PAPER, border: `${preview === c.layout ? 2 : 1}px solid ${INK}`, borderRadius: 0, cursor: 'pointer', textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'flex-start'}}>
                <Wireframe layout={c.layout} selected={null} w={158} />
                {!c.fits && <div style={{font: '11px/16px sans-serif', color: INK}}>doesn't fit</div>}
              </button>
            ))}
          </div>
          <div style={{marginTop: 8, display: 'flex', alignItems: 'center'}}>
            <button data-use disabled={!preview} style={btn(false, !preview)} onClick={() => { if (preview) { onUse(preview); close() } }}>Use this</button>
            <button data-deal-again style={{...btn(false), marginLeft: 8}} onClick={deal}>Deal again</button>
            <button style={{...btn(false), marginLeft: 8}} onClick={close}>Close</button>
            {!preview && <span data-use-hint style={{font: '12px/18px sans-serif', color: INK, marginLeft: 16}}>Pick a candidate above</span>}
          </div>
        </div>
      )}
    </div>
  )
}

/*
  The panel for a case study, a page or the home page (the post view keeps the Deal panel for now). There is nothing to
  set: the layout is dealt for you from how much text and how many pictures the page has, and shown as a preview until
  you use it (so a page is never laid out by accident). Shuffle deals again; the grid is Gerstner, Six or Tufte.
*/
const GRID_CHOICES: {id: string; label: string}[] = [{id: 'mobile', label: 'Gerstner'}, {id: 'six', label: 'Six'}, {id: 'rail', label: 'Tufte'}]

function PagePanel({body, saved, preview, onPreview, onUse, onClear}: {
  body: unknown; saved: Layout | null; preview: Layout | null
  onPreview: (l: Layout | null) => void; onUse: (l: Layout) => void; onClear: () => void
}) {
  const [grid, setGrid] = useState('six')
  const hasContent = useMemo(() => { const i = postInventory(body).inventory; return i.text + i.image + i.video > 0 }, [body])
  const holds = heldBoxes(saved, body).length > 0
  const lattice = holds && saved ? layoutLattice(saved) : LATTICES[grid] ?? LATTICES.six
  const deal = (gridId = grid): Layout | null => {
    const lat = holds && saved ? layoutLattice(saved) : LATTICES[gridId] ?? LATTICES.six
    const counts = startCounts(body)
    const m = measureFromDom(lat.unitPx, typeStyles('site'), {textChars: textCharsPerBox(body, counts.inventory.text, counts.amount)})
    try {
      const cands = dealCandidates(saved, body, lat, m, Math.floor(Math.random() * 1e9), {inventory: counts.inventory, amount: counts.amount, loose: 0})
      return (cands.find((c) => c.fits) ?? cands[0])?.layout ?? null
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  const shuffle = (gridId = grid) => {
    const next = deal(gridId)
    if (!next) return
    if (saved && !preview) onUse(next) // the page's own layout: the new deal is saved at once
    else onPreview(next)
  }
  /* A page with content and no layout opens with its first deal shown (not saved) */
  const first = useRef(false)
  useEffect(() => {
    if (first.current || saved || preview || !hasContent) return
    first.current = true
    const id = requestAnimationFrame(() => { const l = deal(); if (l) onPreview(l) })
    return () => cancelAnimationFrame(id)
  }, [saved, preview, hasContent])
  const pick = (id: string) => { setGrid(id); if (!holds) shuffle(id) }
  const current = holds && saved ? saved.latticeId : (preview ?? saved)?.latticeId ?? grid
  return (
    <div data-page-panel style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 4, marginBottom: 8}}>
      <button data-shuffle disabled={!hasContent} style={{...btn(false, !hasContent), marginRight: 16}} onClick={() => shuffle()}>Shuffle</button>
      {GRID_CHOICES.map((g) => (
        <button key={g.id} data-grid-pick={g.id} aria-pressed={current === g.id} disabled={holds} style={btn(current === g.id, holds)} onClick={() => !holds && pick(g.id)}>{g.label}</button>
      ))}
      {preview && <button data-use-layout style={{...btn(true), marginLeft: 16}} onClick={() => onUse(preview)}>Use this layout</button>}
      {preview && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 8}}>Not on the page yet</span>}
      {saved && !preview && <button data-clear-layout style={{...btn(false), marginLeft: 16}} onClick={onClear}>Back to the page builder's layout</button>}
      {holds && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 16}}>Kept boxes hold the grid.</span>}
      <span hidden>{lattice.id}</span>
    </div>
  )
}

/* The phone's format of a page: the blocks in the order the page stacks them. Move up and Move down change that order. */
function PhoneStack({sections, src, onMove}: {sections: any[]; src: (i: any) => string | null; onMove: (index: number, by: -1 | 1) => void}) {
  const [sel, setSel] = useState<number | null>(null)
  const rows = (Array.isArray(sections) ? sections : []).filter((x) => x && typeof x._type === 'string')
  const piece = (sec: any): Piece => {
    const flat = sectionsToBody([sec])
    return flat.every((i) => i?._type === 'block') ? {kind: 'prose', items: flat} : {kind: 'blocks', items: [sec]}
  }
  return (
    <div data-phone-stack style={{width: 'min(390px, 100%)', ['--s' as any]: 390 / LAYOUT_PX, ['--b' as any]: '5px'}}>
      {rows.map((sec, i) => (
        <div key={sec._key ?? i} data-phone-row={i} onClick={() => setSel(i)} style={{position: 'relative', padding: '8px 0', outline: sel === i ? '2px solid #002885' : undefined, cursor: 'pointer', fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, fontFamily: BODY_FACE}}>
          <Content piece={piece(sec)} opening={false} src={src} inline />
        </div>
      ))}
      <div style={{position: 'sticky', bottom: 0, background: PAPER, borderTop: '2px solid #002885', padding: '8px 0', display: 'flex', gap: 0}}>
        <button data-move-up disabled={sel === null || sel === 0} style={btn(false, sel === null || sel === 0)} onClick={() => { if (sel !== null) { onMove(sel, -1); setSel(sel - 1) } }}>Move up</button>
        <button data-move-down disabled={sel === null || sel >= rows.length - 1} style={btn(false, sel === null || sel >= rows.length - 1)} onClick={() => { if (sel !== null) { onMove(sel, 1); setSel(sel + 1) } }}>Move down</button>
        {sel === null && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 12, alignSelf: 'center'}}>Tap a block</span>}
      </div>
    </div>
  )
}

export const PostLayoutView: UserViewComponent = (props) => {
  const doc = (props.document.displayed ?? {}) as any
  /* The view serves posts (the words in `body`, the header image) and, now, case studies and pages (`sections`). */
  const docType: string = (props as any).schemaType?.name ?? 'blogPost'
  const isPost = docType === 'blogPost'
  const content = useMemo(() => (isPost ? doc.body : sectionsToBody(doc.sections)), [isPost, doc.body, doc.sections])
  const headerImage = isPost ? doc.mainImage : undefined
  const [format, setFormat] = useState<'desktop' | 'phone'>('desktop')
  const layoutSpec: unknown = doc.layoutSpec
  const saved = useMemo(() => parsePostLayout(layoutSpec), [layoutSpec])
  const [preview, setPreview] = useState<Layout | null>(null) // a dealt candidate being looked at; nothing is written until Use this
  const layout = preview ?? saved
  /* The header image is the post's first picture: the layout's picture boxes take it like any other (withHeader).
     The deal counts it whatever the layout on the post is; placement and pins see it only if the layout has a picture box. */
  const dealBody = useMemo(() => withHeader(content, headerImage, doc.title), [content, headerImage, doc.title])
  const body = useMemo(() => withHeader(content, headerImage, doc.title, layout), [content, headerImage, doc.title, layout])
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

  /*
    The width the layout is drawn at. Text is scaled with it, so the layout keeps its shape at any width and its
    height is a fixed ratio of its width. Unzoomed, it is drawn small enough for all of it to fit the window's height
    (never wider than the pane). Zoomed, it is the pane's width, or on a phone twice that, panned sideways. Phones
    open zoomed, since a whole layout on a phone is too small to read or hold.
  */
  const [zoomSet, setZoom] = useState<boolean | null>(null) // null: by pane width
  const zoom = zoomSet ?? w < 600
  const [ratio, setRatio] = useState(0) // grid height / drawn width, measured
  const [avail, setAvail] = useState(0) // the window's height below the controls
  const fitW = ratio > 0 && avail > 0 ? Math.max(240, Math.min(w, avail / ratio)) : w
  const dw = zoom ? (w < 600 ? Math.min(LAYOUT_PX, 2 * w) : w) : fitW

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

  /* Fit: measure the grid's shape and the room the window leaves for it */
  const [tick, setTick] = useState(0)
  const fitMoves = useRef(0)
  useEffect(() => { fitMoves.current = 0 }, [layout, body, w, zoom, avail])
  useEffect(() => { const on = () => setTick((t) => t + 1); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  useLayoutEffect(() => {
    const grid = pane.current?.querySelector('[data-grid]') as HTMLElement | null
    if (!grid) return
    const r = grid.getBoundingClientRect()
    if (r.width > 0) { const q = r.height / r.width; if (Math.abs(q - ratio) > 0.01 * Math.max(q, 0.01)) {
      /* the grid's height steps with its width (whole text rows), so fitting by it can chase its own tail: after a few moves only growth is taken, which settles on the tallest shape */
      if (fitMoves.current < 6 || q > ratio) { fitMoves.current++; setRatio(q) }
    } }
    let sp: HTMLElement | null = grid.parentElement
    while (sp && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight)) sp = sp.parentElement
    const room = sp
      ? sp.clientHeight - (r.top - sp.getBoundingClientRect().top + sp.scrollTop)
      : window.innerHeight - (r.top + window.scrollY)
    const a = Math.max(0, room - 16)
    if (Math.abs(a - avail) > 2) setAvail(a)
  })

  /* Editing */
  const publishedId = String(props.documentId ?? '').replace(/^drafts\./, '')
  const {patch} = useDocumentOperation(publishedId, docType)
  const fingers = useMemo(coarse, [])
  const [selected, setSelected] = useState<number | null>(null)
  const [free, setFree] = useState(false)
  const [lines, setLines] = useState(false) // the baseline drawn, as ?baseline draws it on the page
  const [mode, setMode] = useState<'boxes' | 'content'>('boxes')
  const [ghost, setGhost] = useState<{x: number; y: number; label: string; over: number | 'rest' | 'unpin' | null} | null>(null)
  const [live, setLive] = useState<Layout | null>(null) // the layout while a drag is going
  const drag = useRef<Drag | null>(null)
  /* Where the fonts' baselines fall in their lines, measured as the page measures it, at the size drawn */
  const type = useRef<HTMLDivElement>(null)
  const [fontsIn, setFontsIn] = useState(0)
  useEffect(() => { let live = true; document.fonts?.ready.then(() => { if (live) setFontsIn((n) => n + 1) }); return () => { live = false } }, [])
  useLayoutEffect(() => {
    const wrap = type.current
    const host = wrap?.querySelector<HTMLElement>('[data-prose]')
    if (!wrap || !host) return
    fitPostBaselines(wrap, host, (kind) => {
      const e = document.createElement('p')
      if (kind === 'head') Object.assign(e.style, {fontFamily: HEADING_FACE, fontWeight: '700', lineHeight: 'calc(3 * var(--b))'})
      return e
    })
  }, [model, dw, live, fontsIn])

  const removeRef = useRef<() => void>(() => undefined) // the Delete key calls whatever remove is now
  useEffect(() => {
    if (selected === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !(e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || (e.target as HTMLElement)?.isContentEditable)) removeRef.current()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [selected])
  /* Steps taken, newest last: the post's layoutSpec as it was before each one */
  const history = useRef<unknown[]>([])
  const [depth, setDepth] = useState(0)
  useEffect(() => { history.current = []; setDepth(0) }, [publishedId])
  /* A layout dealt for the post says so (forPost); a hand edit makes it the author's own, so the counts note goes. */
  const save = (next: Layout | undefined, dealt = false) => {
    if (patch.disabled) return
    history.current.push(layoutSpec)
    setDepth(history.current.length)
    if (!next) { patch.execute([{unset: ['layoutSpec']}]); return }
    patch.execute([{set: {layoutSpec: serializeLayout(dealt || !next.forPost ? next : {...next, forPost: undefined})}}])
  }
  const undo = () => {
    if (preview || patch.disabled || !history.current.length) return
    const before = history.current.pop()
    setDepth(history.current.length)
    setSelected(null)
    patch.execute([before === undefined ? {unset: ['layoutSpec']} : {set: {layoutSpec: before}}])
  }
  /* The layouts kept in the Layouts tool, to put on this post */
  const [kept, setKept] = useState<{_id: string; title?: string; spec?: string}[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch<{_id: string; title?: string; spec?: string}[]>('*[_type == "layout" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, title, spec}'))
      .then((rows) => { if (live) setKept((rows ?? []).filter((r) => typeof r.spec === 'string')) })
      .catch(() => undefined)
    return () => { live = false }
  }, [client])
  const choose = (id: string) => {
    const row = kept.find((k) => k._id === id)
    const lay = row ? parsePostLayout(row.spec) : null
    if (!lay || preview) return
    if (needsConfirm(typeof layoutSpec === 'string' ? layoutSpec : undefined, lay) && !window.confirm('This post\'s layout has been arranged. Replace it? Pins are dropped.')) return
    setSelected(null)
    save(lay)
  }
  const useDealt = (next: Layout) => {
    const ready = ensureIds(next)
    const dropsPin = !!saved?.pins && Object.keys(saved.pins).length > 0 && !pinsKeepTaking(saved, ready, body)
    if (dropsPin && !window.confirm('This post\'s layout has been arranged. Replace it? Pins are dropped.')) return
    setSelected(null)
    setPreview(null)
    save(ready, true)
  }
  const clearLayout = () => {
    if (patch.disabled || !window.confirm('Go back to the page builder\'s own layout? The saved layout is cleared.')) return
    setSelected(null)
    save(undefined as any)
  }
  const dealPanel = isPost
    ? <DealPanel body={dealBody} saved={saved} preview={preview} onPreview={(l) => { setSelected(null); setPreview(l) }} onUse={useDealt} />
    : <PagePanel body={dealBody} saved={saved} preview={preview} onPreview={(l) => { setSelected(null); setPreview(l) }} onUse={useDealt} onClear={clearLayout} />
  const picker = kept.length > 0 && (
    <select data-picker value="" onChange={(e) => choose(e.target.value)} style={{...btn(false), marginLeft: 16, appearance: 'auto'}}>
      <option value="">Layout…</option>
      {kept.map((k) => <option key={k._id} value={k._id}>{k.title || k._id}</option>)}
    </select>
  )
  const moveSection = (index: number, by: -1 | 1) => {
    const list: any[] = Array.isArray(doc.sections) ? doc.sections.filter((x: any) => x && typeof x._type === 'string') : []
    const to = index + by
    if (patch.disabled || to < 0 || to >= list.length) return
    const next = [...list]
    ;[next[index], next[to]] = [next[to], next[index]]
    patch.execute([{set: {sections: next}}])
  }
  const add = (kind: 'text' | 'image') => {
    if (!layout || preview) return
    const m = measureFromDom(layoutLattice(layout).unitPx, typeStyles('site'))
    try {
      const next = addBoxAt(layout, kind, m, Math.floor(Math.random() * 1e9))
      if (next) { save(next); setSelected(null) }
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  const remove = () => {
    if (!layout || preview || selected === null) return
    save(deleteBox(layout, selected))
    setSelected(null)
  }
  removeRef.current = remove
  const beginContent = (e: React.PointerEvent, c: Cell) => {
    if (!layout) return
    e.preventDefault()
    if (c.piece.kind === 'set') return // a set is moved as a box, not by its pictures
    const first = c.piece.items[0]
    const isText = first?._type === 'block'
    const items: any[] = Array.isArray(body) ? body : []
    const under = ((e.target as HTMLElement).closest('[data-key]') as HTMLElement | null)?.dataset.key
    const key = isText ? dragUnit(items, under ?? first._key) : first?._key
    if (typeof key !== 'string') return
    const start = {x: e.clientX, y: e.clientY}
    let moved = false
    const find = (x: number, y: number): {cell: Cell | null; rest: boolean; unpin: boolean} => {
      const stack = document.elementsFromPoint(x, y)
      const el = stack.map((n) => n.closest('[data-cell]')).find(Boolean) as HTMLElement | undefined
      const idx = el ? Number(el.dataset.index) : -1
      return {cell: model?.cells.find((k) => k.index === idx) ?? null, rest: stack.some((n) => n.closest('[data-rest]')), unpin: stack.some((n) => n.closest('[data-unpin]'))}
    }
    const label = isText ? 'text' : String(first?._type ?? 'block')
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { stop(); return }
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return
      moved = true
      const hit = find(ev.clientX, ev.clientY)
      setGhost({x: ev.clientX, y: ev.clientY, label, over: hit.unpin ? 'unpin' : hit.rest ? 'rest' : hit.cell && hit.cell !== c ? hit.cell.index : null})
    }
    const up = (ev: PointerEvent) => {
      const hit = find(ev.clientX, ev.clientY)
      stop()
      if (!moved) return
      if (hit.rest || hit.unpin) {
        if (layout.pins && key in layout.pins) save(unpinItem(bakeView(layout), key))
        return
      }
      const target = hit.cell
      if (!target || target === c) return
      if (target.piece.kind === 'set') return // a set holds a run of pictures; nothing is dropped on it
      const targetIsText = target.piece.items[0]?._type === 'block'
      if (targetIsText !== isText) return // text goes to text boxes, everything else to the others
      const base = ensureIds(bakeView(layout))
      const idOf = (i: number) => base.boxes[i].id as string
      let next = pinItem(base, key, idOf(target.index))
      const swapKey = !isText ? target.piece.items[0]?._key : undefined
      if (typeof swapKey === 'string' && swapKey !== key) next = pinItem(next, swapKey, idOf(c.index))
      if (!pinTakes(next, body, key) || (typeof swapKey === 'string' && swapKey !== key && !pinTakes(next, body, swapKey))) return // the page would not show it there
      if (!pinsKeepTaking(layout, next, body)) return // it would quietly switch an earlier pin off
      save(next)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      setGhost(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop) // the browser took the finger to scroll
  }
  const begin = (e: React.PointerEvent, index: number, mode: Mode) => {
    if (!layout) return
    e.preventDefault()
    e.stopPropagation()
    const base = bakeView(layout)
    setSelected(index)
    const d: Drag = {mode, x: e.clientX, y: e.clientY, base, index, moved: false, next: base}
    drag.current = d
    const unit = dw / (model?.units ?? 52)
    const lattice = layoutLattice(base)
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { finish(false); return }
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 3) return // a click is not a drag
      d.moved = true
      const dx = (ev.clientX - d.x) / unit
      const dy = (ev.clientY - d.y) / unit
      const opts = {free}
      d.next =
        d.mode === 'move' ? moveBox(d.base, lattice, d.index, dx, dy, opts)
        : d.mode === 'left' || d.mode === 'right' ? resizeBox(d.base, lattice, d.index, d.mode, dx, opts)
        : d.mode === 'top' || d.mode === 'bottom' ? resizeBox(d.base, lattice, d.index, d.mode, dy, opts)
        : resizeCorner(d.base, lattice, d.index, d.mode, dx, dy, opts)
      setLive(d.next)
    }
    const up = () => finish(true)
    const cancel = () => finish(false)
    const finish = (commit: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      drag.current = null
      setLive(null)
      if (commit && d.moved && JSON.stringify(d.next) !== JSON.stringify(d.base)) save(d.next) // a drag that ends where it began writes nothing
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  /* The item that opens a cell is pinned to that cell's box, and the page honours it */
  const isPinned = (c: Cell) => {
    const key = c.piece.items[0]?._key
    return !!layout?.pins && typeof key === 'string' && layout.pins[key] !== undefined && layout.pins[key] === layout.boxes[c.index]?.id
  }
  const src = (i: any) => imageSrc(i, projectId, dataset)
  const firstText = model?.cells.find((c) => c.piece.items.some((i: any) => i?._type === 'block'))
  return (
    <div ref={pane} style={{padding: '16px 0 96px', boxSizing: 'border-box', width: '100%'}}>
      {dealPanel}
      {!isPost && (
        <div style={{display: 'flex', marginBottom: 8}}>
          <button data-format="desktop" aria-pressed={format === 'desktop'} style={btn(format === 'desktop')} onClick={() => setFormat('desktop')}>Desktop</button>
          <button data-format="phone" aria-pressed={format === 'phone'} style={btn(format === 'phone')} onClick={() => setFormat('phone')}>Phone</button>
        </div>
      )}
      {!isPost && format === 'phone' ? (
        <PhoneStack sections={doc.sections} src={src} onMove={moveSection} />
      ) : !layoutSpec && !preview ? (
        <div style={{display: 'flex', alignItems: 'center'}}>
          {isPost ? (picker || <div style={{...label, width: 'auto'}}>No kept layouts yet. Make one in Layouts.</div>) : <div style={{...label, width: 'auto'}}>Nothing on this page to lay out yet.</div>}
        </div>
      ) : !layout ? (
        <div style={{...label, width: 'auto'}}>This layout could not be read.</div>
      ) : (
      <>
      <div data-controls style={{display: 'flex', flexWrap: 'wrap', rowGap: 4, alignItems: 'center', marginBottom: 8, position: 'sticky', top: 0, zIndex: 5, background: PAPER, padding: '4px 0'}}>
        <button style={{...btn(zoom), marginRight: 16}} onClick={() => setZoom(!zoom)}>Zoom</button>
        <button style={{...btn(lines), marginRight: 16}} onClick={() => setLines(!lines)}>Lines</button>
        <button disabled={depth === 0} style={{...btn(false, depth === 0), marginRight: 16}} onClick={undo}>Undo</button>
        <button style={btn(mode === 'boxes')} onClick={() => setMode('boxes')}>Boxes</button>
        <button style={btn(mode === 'content')} onClick={() => { setMode('content'); setSelected(null) }}>Content</button>
        {mode === 'content' && (
          <div data-unpin {...(ghost?.over === 'unpin' ? {'data-drop': ''} : {})} style={{marginLeft: 16, border: `1px solid ${INK}`, padding: '2px 14px', font: '12px/18px sans-serif', color: INK, background: PAPER, outline: ghost?.over === 'unpin' ? `1px solid ${INK}` : undefined}}>Unpin</div>
        )}
        {mode === 'boxes' && (
          <>
            <button style={{...btn(false), marginLeft: 16}} onClick={() => add('text')}>+ Text</button>
            <button style={btn(false)} onClick={() => add('image')}>+ Picture</button>
            <button disabled={selected === null} style={btn(false, selected === null)} onClick={remove}>Delete</button>
            <button style={{...btn(free), marginLeft: 16}} onClick={() => setFree(!free)}>Free</button>
            {picker}
          </>
        )}
      </div>
      <div style={{overflowX: zoom ? 'auto' : 'visible', ...(preview ? {pointerEvents: 'none'} : {})}}>
      <div ref={type} style={{position: 'relative', containerType: 'inline-size', width: dw, ['--s' as any]: dw / LAYOUT_PX, ['--b' as any]: `${Math.round(dw * 3 / (model?.units ?? 52) / 2) / 3}px`}}>
        {lines && layout && (() => {
          const lat = layoutLattice(layout)
          const u = lat.widthUnits
          const edges = [...new Set([...lat.starts, ...lat.ends])].sort((a, b) => a - b)
          return (
            <div data-columns aria-hidden="true" style={{position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 4}}>
              {edges.map((e) => <div key={e} style={{position: 'absolute', top: 0, bottom: 0, left: `${(e / u) * 100}%`, width: 1, background: '#8fa5e6'}} />)}
            </div>
          )
        })()}
        {live ? <Wireframe layout={live} selected={selected} w={dw} /> : (
        <div
          data-grid lang="en" {...(lines ? {'data-baseline': ''} : {})}
          style={{
            display: 'grid', gridTemplateColumns: `repeat(${model?.units ?? 52}, 1fr)`, gridAutoRows: 'minmax(calc(2 * var(--b)), auto)',
            fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, color: INK, columnGap: 0,
            background: lines ? `repeating-linear-gradient(to bottom, ${PAPER} 0 calc(var(--b) - 1px), #a8a8a8 calc(var(--b) - 1px) var(--b))` : undefined, fontFamily: BODY_FACE, fontVariantLigatures: 'common-ligatures contextual', fontVariantNumeric: 'oldstyle-nums', fontKerning: 'normal',
          }}
        >
          {model?.cells.map((c: Cell, i: number) => (
            <div
              key={i} data-cell data-index={c.index} data-style={c.style} data-selected={selected === c.index ? '' : undefined}
              onPointerDown={(e) => (mode === 'content' ? (e.pointerType !== 'touch' ? beginContent(e, c) : undefined) : begin(e, c.index, 'move'))}
              style={{...css(c.style), position: 'relative', minWidth: 0, cursor: mode === 'content' ? 'grab' : 'move', userSelect: 'none', touchAction: mode === 'boxes' && selected === c.index ? 'none' : undefined, outline: selected === c.index || (ghost && ghost.over === c.index) ? `1px solid ${INK}` : mode === 'boxes' ? `1px solid ${GREY}` : undefined, outlineOffset: -1}}
              {...(ghost && ghost.over === c.index ? {'data-drop': ''} : {})}
            >
              <Content piece={c.piece} opening={c === firstText} src={src} set={c.set} />
              {isPinned(c) && <div data-pinned style={{position: 'absolute', left: 0, top: 0, width: 8, height: 8, background: INK, zIndex: 2}} />}
              {mode === 'content' && ( // top-left, on screen however far a zoomed layout is panned; black when pinned, over the pin mark
                <div data-grip onPointerDown={(e) => { e.stopPropagation(); beginContent(e, c) }} style={{position: 'absolute', left: 0, top: 0, width: fingers ? 36 : 24, height: fingers ? 36 : 24, boxSizing: 'border-box', border: `1px solid ${INK}`, background: isPinned(c) ? INK : PAPER, color: isPinned(c) ? PAPER : INK, font: '14px/22px sans-serif', textAlign: 'center', touchAction: 'none', cursor: 'grab', zIndex: 3}}>≡</div>
              )}
              {mode === 'boxes' && selected === c.index && EDGES.map((h) => (
                <div key={h.mode} data-handle={h.mode} onPointerDown={(e) => begin(e, c.index, h.mode)} style={{position: 'absolute', cursor: h.cursor, touchAction: 'none', zIndex: 2, background: PAPER, border: h.mode.length === 2 ? `1px solid ${INK}` : undefined, boxSizing: 'border-box', ...(fingers ? fat(h.style) : h.style)}} />
              ))}
            </div>
          ))}
        </div>
        )}
        {mode === 'boxes' && model && !live && layout && (() => {
          const drawn = new Set(model.cells.map((c) => c.index))
          const empty = layout.boxes.flatMap((b, i) => (drawn.has(i) ? [] : [{b, i}]))
          return empty.length > 0 && (
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 12}}>
              {empty.map(({b, i}) => (
                <div
                  key={i} data-empty data-index={i} data-selected={selected === i ? '' : undefined}
                  onPointerDown={(e) => { e.stopPropagation(); setSelected(i) }}
                  style={{border: `1px solid ${selected === i ? INK : GREY}`, outline: selected === i ? `1px solid ${INK}` : undefined, outlineOffset: -2, font: '12px/18px sans-serif', color: selected === i ? INK : GREY, padding: '2px 8px', cursor: 'pointer', background: PAPER}}
                >
                  empty {b.kind === 'image' ? 'picture' : b.kind}
                </div>
              ))}
            </div>
          )
        })()}
        {model && model.rest.length > 0 && (
          <div data-rest {...(ghost?.over === 'rest' ? {'data-drop': ''} : {})} style={{marginTop: 24, borderTop: `1px solid ${INK}`, outline: ghost?.over === 'rest' ? `1px solid ${INK}` : undefined, paddingTop: 12, fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`}}>
            {model.rest.map((p, i) => (
              <div key={i} data-piece><Content piece={p} opening={false} src={src} inline /></div>
            ))}
          </div>
        )}
      </div>
      </div>
      {ghost && <div data-ghost style={{position: 'fixed', left: ghost.x + 8, top: ghost.y + 8, border: `1px solid ${INK}`, background: PAPER, font: '12px/18px sans-serif', color: INK, padding: '0 6px', pointerEvents: 'none', zIndex: 10}}>{ghost.label}</div>}
      </>
      )}
    </div>
  )
}
