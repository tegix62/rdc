/*
  PAGES: what stands above the pieces on Collage and Portfolio, drawn as the site draws it (src/pages/collage.astro,
  portfolio.astro) so editing looks like the live page. A still: the collages and the pieces themselves are changed in
  Pieces. The Collage heading is typed where it stands. Sizes are the site's own pixels, shown at the page's scale.
*/
import {useEffect, useState} from 'react'
import type {CSSProperties, ReactNode} from 'react'
import {useClient} from 'sanity'
import {COLLAGE_FILTER, collageSeries} from '../../../src/lib/collage'
import {orderTiles} from '../../../src/lib/gridOrder'
import {pieceImage} from '../../../src/lib/gatherPiece'
import {hotspotPosition, imageDimensions} from '../../../src/lib/assetSize'
import {realSize, sizeText} from '../../../src/lib/realSize'
import {roomAt} from '../../../src/lib/measure'
import {PHONE_MARGIN} from '../../../src/lib/builder/phoneRows'
import {stripStegaKey} from '../../../src/lib/stega'
import {DrawnWords} from './DrawnWords'
import {RowWordsTyping} from './RowWords'
import type {PageTop} from './PageCanvas'
import type {Change} from './usePageDoc'
import {COLOR, INK, NAVY} from '../look'

const HEAD = '"Inter Tight Variable", "Inter Tight", sans-serif'
const BODY = '"Gothic A1", sans-serif'
const GRAY = '#666666' // the site's --color-gray

const COLLAGES = `*[_type == "caseStudy" && ${COLLAGE_FILTER} && !(_id in path("drafts.**"))]{_id, title, thumbnail, mainImage, medium, year, realWidth, "scan": fullScan.asset->{url, "w": metadata.dimensions.width, "h": metadata.dimensions.height}}`
/* the grid's own list (getAllGridItems, queries.ts) */
const GRID = `*[_type == "caseStudy" && pageType in ["Case Study", "Grid Item"] && !(category == "Sketch") && (defined(thumbnail) || defined(mainImage)) && !(_id in path("drafts.**"))]{_id, title, pageType, thumbnail, mainImage, tileTreatment, assetType, category, orderRank, "slug": slug.current, "parentSlug": select(parentBrand->pageType == "Grid Item" => parentBrand->parentBrand->slug.current, parentBrand->slug.current), "parentType": select(parentBrand->pageType == "Grid Item" => parentBrand->parentBrand->pageType, parentBrand->pageType)} | order(pageType asc, title asc)`
export const stillTopOf = (doc: any): 'collage' | 'portfolio' | null => (doc?._type === 'page' && (doc.slug?.current === 'collage' || doc.slug?.current === 'portfolio') ? doc.slug.current : null)

function useRows(query: string): any[] {
  const client = useClient({apiVersion: '2024-01-01'})
  const [rows, setRows] = useState<any[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(query)).then((r: any) => { if (live) setRows((r ?? []).filter((x: any) => pieceImage(x)?.asset?._ref)) }).catch(() => {})
    return () => { live = false }
  }, [client, query])
  return rows
}

type Props = PageTop & {doc: any; write: (change: Change) => unknown}

function Frame({width, scale, onPhone, children, tag}: {width: number; scale: number; onPhone: boolean; children: ReactNode; tag: string}) {
  return <div data-still-top={tag} style={{width, zoom: scale, margin: onPhone ? '0 auto' : '24px auto 0', background: COLOR.white, color: INK} as CSSProperties}>{children}</div>
}

function Collage({doc, write, src, width, scale, phoneView, onPhone, quiet, onTyping}: Props) {
  const series = collageSeries(useRows(COLLAGES))
  const [typing, setTyping] = useState(false)
  const inner = phoneView ? width - 2 * PHONE_MARGIN : roomAt(width)
  const screen = phoneView ? 844 : Math.round((width * 900) / 1512)
  const heading = doc.heading ?? doc.title ?? 'Collage'
  const look: CSSProperties = {margin: 0, font: `700 28px/1.2 ${HEAD}`, color: NAVY, textAlign: 'center'}
  const stop = () => { setTyping(false); onTyping(false) }
  const body = Array.isArray(doc.body) ? doc.body : []
  return (
    <Frame width={width} scale={scale} onPhone={onPhone} tag="collage">
      <div style={{padding: '48px 0 24px', textAlign: 'center'}}>
        {typing
          ? <div data-still-heading onInput={() => {}}><RowWordsTyping value={heading} look={look} onStop={stop} onDone={(next) => { if (next !== heading) write({heading: next}) }} /></div>
          : <h1 data-still-heading onClick={quiet ? undefined : (e) => { e.stopPropagation(); setTyping(true); onTyping(true) }} style={{...look, cursor: 'text'}}>{heading}</h1>}
        {body.length > 0 && <div style={{maxWidth: '44ch', margin: '16px auto 0', font: `400 16px/1.5 ${BODY}`}}><DrawnWords body={body} /></div>}
        {series.some((p: any) => p.scan?.url) && <p style={{margin: '16px 0 0', font: `400 14px/1.5 ${BODY}`, color: GRAY}}>{phoneView ? 'Press and hold a collage to look closer, then drag.' : 'Move over a collage to look closer. Click to go closer still.'}</p>}
      </div>
      {series.map((p: any) => {
        const image = pieceImage(p), d = imageDimensions(image), a = d ? d.width / d.height : 1
        const size = p.scan?.url ? realSize(p.scan, p.realWidth) : null
        const detail = [stripStegaKey(p.medium), size ? sizeText(size) : ''].filter(Boolean).join(', ')
        return (
          <div key={p._id} data-still-piece={p._id} style={{padding: '48px 0'}}>
            <img src={src(image.asset._ref, 1200) ?? undefined} alt="" loading="lazy" draggable={false} style={{display: 'block', width: Math.min(inner, (screen - 240) * a, 1100), aspectRatio: String(a), objectFit: 'cover', objectPosition: hotspotPosition(image), margin: '0 auto', boxShadow: '0 1px 2px rgb(0 0 0 / 0.08), 0 12px 32px -12px rgb(0 0 0 / 0.25)'}} />
            <p style={{display: 'flex', justifyContent: 'center', gap: '0.75em', margin: '16px 0 0', font: `400 15px/1.3 ${HEAD}`}}><b style={{color: NAVY}}>{p.name}</b>{p.year && <span style={{color: GRAY}}>{p.year}</span>}</p>
            {(detail || size) && <p style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', gap: '4px 16px', margin: '4px 0 0', font: `400 16px/1.5 ${HEAD}`, color: GRAY}}>{detail && <span>{detail}</span>}{size && <span style={{color: NAVY, textDecoration: 'underline', textUnderlineOffset: '0.2em'}}>See it at actual size</span>}</p>}
          </div>
        )
      })}
    </Frame>
  )
}

function Portfolio({src, width, scale, phoneView, onPhone}: Props) {
  const rows = useRows(GRID)
  /* the site's order: the case studies as dragged, the rest dealt round the projects. The deal differs at each build. */
  let seed = 1
  const items = orderTiles(rows as any[], () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646).items
  const columns = phoneView ? 3 : width >= 1280 ? 7 : 6
  const count = new Map<string, number>()
  /* as the site counts: every tile that leads to the project, the project's own among them */
  for (const p of rows) { const to = p.pageType === 'Case Study' ? p.slug : p.parentType === 'Case Study' ? p.parentSlug : null; if (to) count.set(to, (count.get(to) ?? 0) + 1) }
  /* the site's filter row, its default view chosen (PortfolioToolbar.astro): a kind with nothing in it has no button */
  const views = ['All', 'Brand Identity', ...(rows.some((p) => p.category === 'Merch & Apparel') ? ['Merch & Apparel'] : []), ...(rows.some((p) => p.category === 'Photography') ? ['Photography'] : []), 'Projects']
  const button = (label: string, on = false) => <span key={label} style={{display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: phoneView ? '4px' : '6px 14px', minHeight: phoneView ? 36 : undefined, boxSizing: 'border-box', border: `1px solid ${NAVY}`, borderBottomWidth: 3, background: on ? NAVY : COLOR.white, color: on ? COLOR.white : NAVY, font: `400 ${phoneView ? 10 : 13}px/18px ${HEAD}`, letterSpacing: '0.04em', textTransform: 'uppercase'}}>{label}</span>
  /* as the site lays them: across, each into the shortest column */
  const stacks = Array.from({length: columns}, () => ({tall: 0, items: [] as any[]}))
  for (const p of items as any[]) {
    const d = imageDimensions(pieceImage(p)), into = stacks.reduce((a, b) => (b.tall < a.tall - 0.01 ? b : a))
    into.items.push(p)
    into.tall += (d ? d.height / d.width : 1) + (p.pageType === 'Case Study' && !phoneView ? 0.3 : 0)
  }
  return (
    <Frame width={width} scale={scale} onPhone={onPhone} tag="portfolio">
      <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px 24px', padding: phoneView ? '16px 8px 24px' : '16px 16px 24px'}}>
        <div style={phoneView ? {display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: '100%'} : {display: 'flex', gap: 8}}>{views.map((v) => button(v, v === 'Brand Identity'))}</div>
        <div style={{display: 'flex', gap: 8}}>{['Shuffle', '−', '+'].map((v) => button(v))}</div>
      </div>
      <div style={{display: 'flex', alignItems: 'flex-start', padding: '0 8px'}}>
        {stacks.map((stack, at) => <div key={at} style={{flex: '1 1 0', minWidth: 0}}>{stack.items.map((p: any) => {
          const image = pieceImage(p), d = imageDimensions(image), study = p.pageType === 'Case Study', n = count.get(p.slug) ?? 0
          return (
            <div key={p._id} data-still-piece={p._id} style={{padding: phoneView ? 2 : 4}}>
              <img src={src(image.asset._ref, 400) ?? undefined} alt="" loading="lazy" draggable={false} style={{display: 'block', width: '100%', aspectRatio: d ? `${d.width} / ${d.height}` : '1'}} />
              {study && !phoneView && <p data-still-bar style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '10px 0 0', padding: '5px 8px', background: NAVY, color: COLOR.white, font: `400 16px/1.2 ${HEAD}`, borderBottom: '3px solid #001a5c'}}><span>{p.title}</span>{n > 1 && <b style={{whiteSpace: 'nowrap', color: '#bfc9e0'}}>/ {n} pieces</b>}</p>}
            </div>
          )
        })}</div>)}
      </div>
    </Frame>
  )
}

export const StillTop = (props: Props) => (stillTopOf(props.doc) === 'collage' ? <Collage {...props} /> : <Portfolio {...props} />)
