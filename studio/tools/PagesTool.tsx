/*
  PAGES: a case study, a page or the home page built by clicking onto the page itself (spec 2026-12-21).
  Full height under the top bar: the list on the left, the tray and the page on the right.
  The open document's id is in the tool's address, so a reload returns to it.

  Opening writes nothing. Every change is one patch to the draft (usePageDoc), made by the pure functions in
  src/lib/builder/edit.ts.
*/
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import {route, useRouter} from 'sanity/router'
import {PhoneStack} from '../components/PhoneStack'
import {Content, imageSrc, PostCanvas} from './pages/PostCanvas'
import type {PostCtl, PostState} from './pages/PostCanvas'
import {addToRow, setItemField, moveItem, moveItemToNewRow, moveRow, placeRow, removeItem, setImage, setRow, setText} from '../../src/lib/builder/edit'
import {parsePostLayout} from '../../src/lib/layout/postFlow'
import {serializeLayout} from '../../src/lib/layout/spec'
import {typeStyles} from '../../src/lib/layout/render'
import {joinLoose, moveLoose} from '../../src/lib/builder/loose'
import {pagesLayout, reconcile, shufflePicked} from '../../src/lib/builder/shuffle'
import {measureFromDom} from '../lib/measureDom'
import {LATTICE_OF} from './pages/gridLines'
import {DealsStrip} from './pages/DealsStrip'
import type {DealShot} from './pages/DealsStrip'
import {Bar} from './pages/Bar'
import {PageCanvas} from './pages/PageCanvas'
import type {CanvasApi, GridId, Pick} from './pages/PageCanvas'
import {PageList} from './pages/PageList'
import {PageSettings} from './pages/PageSettings'
import {usePageDoc} from './pages/usePageDoc'
import {useNarrow} from './rooms/narrow'
import {PAPER} from './ui'
import {btnStyle} from './pages/Bar'

const NAVY = '#002885'
const validSections = (doc: any): any[] => (Array.isArray(doc?.sections) ? doc.sections.filter((x: any) => x && typeof x._type === 'string') : [])

/* Publish: the document's own publish operation (what Structure's Publish runs), after any change still being written. */
function PublishButton({id, type, hasDraft, idle}: {id: string; type: string; hasDraft: boolean; idle: () => Promise<unknown>}) {
  const {publish} = useDocumentOperation(id, type)
  const off = !hasDraft || !!publish.disabled
  return <button type="button" data-publish disabled={off} style={off ? btnStyle(false, true) : {...btnStyle(), background: '#002885', color: '#fff', border: '2px solid #002885', fontWeight: 700}} onClick={() => { void idle().then(() => publish.execute()) }}>Publish</button>
}

function PagesTool() {
  const router = useRouter()
  const state = (router.state ?? {}) as {docId?: string}
  const openId = state.docId ?? null
  const narrow = useNarrow()
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const {doc, hasDraft, write, undo, canUndo, redo, canRedo, idle} = usePageDoc(openId)
  const [settings, setSettings] = useState(false)
  const [grid, setGrid] = useState<GridId>('six')
  const [gridOn, setGridOn] = useState(true)
  const [free, setFree] = useState(false) // not saved: it lasts while the page is open
  const [zoom, setZoom] = useState(false)
  const sections = validSections(doc)
  const now = useRef<any[]>(sections)
  now.current = sections
  /* the layout Shuffle made (a box for each section), if the page has one; any other saved layout is a dealt one */
  const layout = useMemo(() => pagesLayout(doc?.layoutSpec, parsePostLayout), [doc?.layoutSpec])
  const layoutNow = useRef(layout)
  layoutNow.current = layout
  const isPost = doc?._type === 'blogPost'
  const dealt = !isPost && !!doc?.layoutSpec && !layout
  const postCtl = useRef<PostCtl | null>(null)
  const [post, setPost] = useState<PostState>({picks: 0, hasContent: false, hasLayout: false, holds: false})
  const [picks, setPicks] = useState<Pick[]>([])
  const [deals, setDeals] = useState<DealShot[]>([])
  const [curDeal, setCurDeal] = useState(0)
  const live = picks.filter((p) => sections.some((s) => s._key === p.rowKey))

  /* one change, one patch; nothing when the edit changed nothing */
  const specNow = useRef<unknown>(undefined)
  specNow.current = doc?.layoutSpec
  const apply = useCallback((next: any[]) => {
    if (next === now.current) return
    const before = now.current
    now.current = next
    const l = layoutNow.current
    /* with loose pieces on the page the layout follows the sections, in the same patch; a page of rows only writes sections alone */
    if (l) { const nl = reconcile(before, next, l, l.latticeId); void write({sections: next, layoutSpec: nl ? serializeLayout(nl) : undefined}, {sections: before, layoutSpec: specNow.current}) }
    else void write({sections: next}, {sections: before})
  }, [write])

  const shuffle = () => {
    if (!live.length || dealt) return
    const before = now.current
    const prev = layoutNow.current
    const latticeId = layoutNow.current?.latticeId ?? LATTICE_OF[grid]
    const m: any = measureFromDom(24, typeStyles('site'))
    try {
      const r = shufflePicked(before, layoutNow.current, live, latticeId, Math.floor(Math.random() * 1e9), m)
      now.current = r.sections
      void write({sections: r.sections, layoutSpec: serializeLayout(r.layout)}, {sections: before, layoutSpec: specNow.current})
      setPicks(r.picked as Pick[])
      setDeals((d) => { const list = d.slice(); if (list.length) list[curDeal] = {sections: before, layout: prev}; list.push({sections: r.sections, layout: r.layout}); setCurDeal(list.length - 1); return list })
    } finally { m.dispose?.() }
  }
  const takeDeal = (i: number) => {
    if (i === curDeal || !deals[i]) return
    const before = now.current
    const list = deals.slice()
    list[curDeal] = {sections: before, layout: layoutNow.current}
    setDeals(list); setCurDeal(i)
    now.current = list[i].sections
    void write({sections: list[i].sections, layoutSpec: list[i].layout ? serializeLayout(list[i].layout!) : undefined}, {sections: before, layoutSpec: specNow.current})
    setPicks([])
  }
  const selectAll = () => setPicks(sections.flatMap((s: any) => (s._type === 'mediaRowSection' ? (s.items ?? []).map((i: any) => ({rowKey: s._key, itemKey: i._key})) : [{rowKey: s._key, itemKey: s._key}])))


  const api: CanvasApi = {
    onPlace: (at, kind) => {
      const next = placeRow(now.current, at, kind)
      apply(next)
      return next[Math.max(0, Math.min(next.length - 1, at))]
    },
    onAddToRow: (rowKey, end) => apply(addToRow(now.current, rowKey, end)),
    onSetRow: (rowKey, field, value) => apply(setRow(now.current, rowKey, field, value)),
    onRemove: (rowKey, itemKey) => apply(itemKey ? removeItem(now.current, rowKey, itemKey) : removeItem(now.current, rowKey)),
    onRemovePicks: (list) => apply(list.reduce((all, p) => {
      const sec = all.find((s: any) => s._key === p.rowKey)
      return !sec ? all : removeItem(all, p.rowKey, sec._type === 'mediaRowSection' ? p.itemKey : undefined)
    }, now.current)),
    onType: (rowKey, itemKey, paraKey, text) => apply(setText(now.current, rowKey, itemKey, paraKey, text)),
    onFile: (rowKey, itemKey, file) => {
      Promise.resolve((client as any).assets.upload('image', file, {filename: file.name})).then((asset: any) => apply(setImage(now.current, rowKey, itemKey, asset._id))).catch(() => {})
    },
    onSetItem: (rowKey, itemKey, field, value) => apply(setItemField(now.current, rowKey, itemKey, field, value)),
    onPoster: (rowKey, itemKey, file) => {
      Promise.resolve((client as any).assets.upload('image', file, {filename: file.name})).then((asset: any) => apply(setItemField(now.current, rowKey, itemKey, 'videoPoster', {_type: 'image', asset: {_type: 'reference', _ref: asset._id}}))).catch(() => {})
    },
    onEditItem: (rowKey, itemKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"].items[_key=="${itemKey}"]`}),
    onMoveRow: (rowKey, to) => apply(moveRow(now.current, rowKey, to)),
    onMoveItem: (from, itemKey, toRow, index) => apply(moveItem(now.current, from, itemKey, toRow, index)),
    onMoveItemToNewRow: (from, itemKey, at) => apply(moveItemToNewRow(now.current, from, itemKey, at)),
    onEditBlock: (rowKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"]`}),
    onMoveLoose: (key, x, y) => {
      const l = layoutNow.current
      if (!l) return
      const nl = moveLoose(l, key, {x, y}, {free})
      if (nl !== l) void write({layoutSpec: serializeLayout(nl)}, {layoutSpec: specNow.current})
    },
    onJoin: (key, toRow, index) => {
      const l = layoutNow.current
      const before = now.current
      const r = l ? joinLoose(before, l, key, toRow, index) : null
      if (!r) return
      now.current = r.sections
      void write({sections: r.sections, layoutSpec: r.layout ? serializeLayout(r.layout) : undefined}, {sections: before, layoutSpec: specNow.current})
    },
    onZoomIn: (y, scroller) => { setZoom(false); setTimeout(() => { if (scroller) scroller.scrollTop = Math.max(0, y - 280) }, 60) },
  }

  const move = (index: number, by: -1 | 1) => {
    const to = index + by
    if (to < 0 || to >= sections.length) return
    const next = [...sections]
    ;[next[index], next[to]] = [next[to], next[index]]
    apply(next)
  }
  const moveBody = (index: number, by: -1 | 1) => {
    const list: any[] = Array.isArray(doc?.body) ? doc.body : []
    const to = index + by
    if (to < 0 || to >= list.length) return
    const next = [...list]
    ;[next[index], next[to]] = [next[to], next[index]]
    void write({body: next}, {body: list})
  }
  const open = (id: string) => router.navigate({docId: id})
  useEffect(() => { setZoom(false); setSettings(false); setPicks([]); setDeals([]); setCurDeal(0) }, [openId])

  if (narrow && !openId) return <div data-pages-tool style={{height: '100%', background: PAPER}}><PageList openId={null} onOpen={open} width="100%" /></div>
  return (
    <div data-pages-tool style={{display: 'flex', height: '100%', background: PAPER}}>
      {!narrow && <PageList openId={openId} onOpen={open} />}
      <div data-page-area style={{flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: narrow ? 'auto' : 'hidden'}}>
        {narrow && <button data-back onClick={() => router.navigate({})} style={{height: 48, width: '100%', textAlign: 'left', padding: '0 16px', border: 0, borderBottom: '1px solid #1a1a1a', background: PAPER, font: '700 14px "Inter Tight", sans-serif', color: '#002885'}}>Pages</button>}
        {narrow && doc && isPost && <div style={{padding: 16}}><PhoneStack sections={Array.isArray(doc.body) ? doc.body : []} draw={(piece) => <Content piece={piece} opening={false} src={(i: any) => imageSrc(i, projectId as string, dataset as string)} inline />} onMove={moveBody} onSet={() => undefined} /></div>}
        {narrow && doc && !isPost && <div style={{padding: 16}}><PhoneStack sections={sections} draw={(piece) => <Content piece={piece} opening={false} src={(i: any) => imageSrc(i, projectId as string, dataset as string)} inline />} onMove={move} onSet={(key, f, v) => apply(sections.map((x: any) => (x._key === key ? {...x, [f]: v} : x)))} /></div>}
        {!narrow && openId && (
          <>
            <Bar grid={grid} setGrid={(g) => { setGrid(g); if (isPost) postCtl.current?.regrid(g) }} gridOn={gridOn} setGridOn={setGridOn} free={free} setFree={setFree} zoom={zoom} setZoom={setZoom} canUndo={canUndo} undo={undo} canRedo={canRedo} redo={redo}
              left={<button type="button" data-settings-open aria-pressed={settings} style={btnStyle(settings)} onClick={() => setSettings(!settings)}>Page settings</button>}
              middle={isPost ? <>
                <button type="button" data-deal-all disabled={!post.hasContent} style={post.hasContent ? {...btnStyle(), background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, fontWeight: 700} : btnStyle(false, true)} onClick={() => postCtl.current?.deal()}>Deal</button>
                <button type="button" data-shuffle disabled={!post.picks} style={post.picks ? {...btnStyle(), background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, fontWeight: 700} : btnStyle(false, true)} onClick={() => postCtl.current?.shuffle()}>Shuffle</button>
                <button type="button" data-select-all disabled={!post.hasContent} style={post.hasContent ? btnStyle() : btnStyle(false, true)} onClick={() => postCtl.current?.selectAll()}>Select all</button>
              </> : <>
                <button type="button" data-shuffle disabled={!live.length || dealt} style={live.length && !dealt ? {...btnStyle(), background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, fontWeight: 700} : btnStyle(false, true)} onClick={shuffle}>Shuffle</button>
                <button type="button" data-select-all style={btnStyle()} onClick={selectAll}>Select all</button>
              </>}
              right={doc ? <PublishButton id={openId} type={doc._type} hasDraft={hasDraft} idle={idle} /> : null} />
            {isPost && doc?.layoutSpec ? (
              <div data-post-layout-line style={{display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, padding: '0 16px', borderBottom: '1px solid #1a1a1a', background: '#e6e6e6', font: '400 15px "Gothic A1", sans-serif', color: '#1a1a1a'}}>
                This post has a layout
                <button type="button" data-clear-layout style={btnStyle()} onClick={() => { void write({layoutSpec: undefined}, {layoutSpec: specNow.current}) }}>Clear the layout</button>
              </div>
            ) : null}
            {!isPost && doc?.layoutSpec ? (
              <div data-dealt={dealt ? '' : undefined} data-loose-line={dealt ? undefined : ''} style={{display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, padding: '0 16px', borderBottom: '1px solid #1a1a1a', background: '#e6e6e6', font: '400 15px "Gothic A1", sans-serif', color: '#1a1a1a'}}>
                {dealt ? 'This page has a dealt layout' : 'This page has loose pieces'}
                <button type="button" data-use-rows style={btnStyle()} onClick={() => { void write({layoutSpec: undefined}, {layoutSpec: specNow.current}); setPicks([]) }}>Use the rows</button>
              </div>
            ) : null}
            <div style={{position: 'relative', flex: '1 1 0', minHeight: 0}}>
              {doc && <PageSettings doc={doc} open={settings} write={write} onClose={() => setSettings(false)} onEditForm={isPost ? () => (router as any).navigateIntent('edit', {id: openId, type: doc._type}) : undefined} />}
              {doc && isPost && <PostCanvas doc={doc} write={write} grid={grid} gridOn={gridOn} free={free} zoomOut={zoom} projectId={projectId as string} dataset={dataset as string} ctlRef={postCtl} onState={setPost} onEdit={(key, itemKey) => (router as any).navigateIntent('edit', {id: openId, type: doc._type, path: itemKey ? `body[_key=="${key}"].items[_key=="${itemKey}"]` : `body[_key=="${key}"]`})} />}
              {doc && !isPost && <PageCanvas sections={sections} grid={grid} gridOn={gridOn} projectId={projectId as string} dataset={dataset as string} zoomOut={zoom} api={api} layout={layout} picks={picks} onPicks={setPicks} />}
              {doc && !isPost && deals.length > 0 && <DealsStrip deals={deals.map((d, i) => (i === curDeal ? {sections, layout} : d))} current={curDeal} onPick={takeDeal} latticeId={layout?.latticeId ?? LATTICE_OF[grid]} />}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export const pagesTool = {
  name: 'pages',
  title: 'Pages',
  component: PagesTool,
  router: route.create('/:docId'),
}
