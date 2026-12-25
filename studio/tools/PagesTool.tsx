/*
  PAGES: a case study, a page or the home page built by clicking onto the page itself (spec 2026-12-21).
  One bar (pages/Bar.tsx) and the page has the rest; the list opens over it from the bar's arrow, and the phone's page can
  stand beside the computer's, both live.
  The open document's id is in the tool's address, so a reload returns to it.

  A plus in the list opens a page that is nowhere yet (pages/newPage.ts); Publish waits for a title and a free address.

  Opening writes nothing. Every change is one patch to the draft (usePageDoc), made by the pure functions in
  src/lib/builder/edit.ts.
*/
import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import {route, useRouter} from 'sanity/router'
import {PostCanvas} from './pages/PostCanvas'
import type {PostCtl, PostState} from './pages/PostCanvas'
import {addToRow, setItemField, moveItem, moveItemToNewRow, moveRow, placeRow, removeItem, setImage, setRow, setBody, setText} from '../../src/lib/builder/edit'
import {parsePostLayout} from '../../src/lib/layout/postFlow'
import type {Layout} from '../../src/lib/layout/types'
import {serializeLayout} from '../../src/lib/layout/spec'
import {typeStyles} from '../../src/lib/layout/render'
import {boxesInOrder, inSight, joinLoose, putAbove} from '../../src/lib/builder/loose'
import {freshPage, pagesLayout, reconcile, shufflePicked} from '../../src/lib/builder/shuffle'
import {measureFromDom} from '../lib/measureDom'
import {GRID_IDS, LATTICE_OF, gridOf} from './pages/gridLines'
import {DealsStrip} from './pages/DealsStrip'
import type {DealShot} from './pages/DealsStrip'
import {Bar} from './pages/Bar'
import {PageCanvas} from './pages/PageCanvas'
import {CaseTop} from './pages/CaseTop'
import type {PageTop} from './pages/PageCanvas'
import type {CanvasApi, GridId, Pick} from './pages/PageCanvas'
import {PageList, pageName} from './pages/PageList'
import type {PageEntry} from './pages/PageList'
import {newPage, publishProblem} from './pages/newPage'
import type {NewType, Problem} from './pages/newPage'
import {BESIDE_W, GridButton, PhoneTools} from './pages/PhoneChrome'
import {IconButton, RButton, R_CSS} from './button'
import {FAINT} from './buttonStyle'
import {PicturesOf} from './pages/Pictures'
import {copyPage, deletePage, heldBy, isFixed, orderWork, takeOff, type ListStep} from './pages/wholePage'
import {ListOver} from './DocList'
import {ToolBar} from './ToolBar'
import {PageSettings} from './pages/PageSettings'
import {say} from './pages/saving'
import {useUndoKeys} from './undo'
import {useOwnPress} from './pages/useOwnPress'
import {usePageDoc} from './pages/usePageDoc'
import {isOwnBlock, rowsOnly} from '../../src/lib/homeBlocks'
import {useNarrow} from './rooms/narrow'
import {ALERT, COLOR, NAVY} from './look'

const validSections = (doc: any): any[] => (Array.isArray(doc?.sections) ? doc.sections.filter((x: any) => x && typeof x._type === 'string') : [])

/* Publish: the document's own publish operation (what Structure's Publish runs), after any change still being written. */
function PublishButton({id, doc, problem, hasDraft, idle, onBlocked}: {id: string; doc: any; problem: Problem; hasDraft: boolean; idle: () => Promise<boolean>; onBlocked: () => void}) {
  const {publish} = useDocumentOperation(id, doc._type)
  const op = useRef(publish)
  op.current = publish
  const client = useClient({apiVersion: '2024-01-01'})
  const latest = useRef(doc)
  latest.current = doc
  /* off with no title or address, but still pressable: the press shows which box needs changing */
  const off = !!problem || !hasDraft || !!publish.disabled
  const press = async () => {
    /* what is on the page, never the words before a change that is not saved yet */
    if (!(await idle())) return
    const wrong = await publishProblem(client, latest.current).catch(() => { say('Not published: no connection'); return undefined })
    if (wrong === undefined) return
    if (wrong) { onBlocked(); return }
    /* Studio hears of the draft a moment after it is saved */
    for (let i = 0; i < 30 && op.current.disabled; i++) await new Promise((r) => setTimeout(r, 100))
    if (op.current.disabled) { say('Not published yet: try again in a moment'); return }
    op.current.execute()
  }
  /* faint when there is nothing to publish; with something missing it is still pressed, to say what */
  return <RButton variant="primary" data-publish disabled={off && !problem} data-off={off || undefined} style={off && problem ? {background: 'none', color: FAINT} : undefined} onClick={() => { void press() }}>Publish</RButton>
}

function useProblem(client: any, doc: any): Problem {
  const [problem, setProblem] = useState<Problem>(null)
  useEffect(() => {
    let live = true
    if (doc) publishProblem(client, doc).then((p) => { if (live) setProblem(p) }).catch(() => {})
    else setProblem(null)
    return () => { live = false }
  }, [client, doc?._id, doc?.title, doc?.slug?.current])
  return problem
}

/* kept while Studio is open, as a page's own steps are */
const listSteps: {undo: ListStep[]; redo: ListStep[]} = {undo: [], redo: []}

function PagesTool() {
  const router = useRouter()
  const state = (router.state ?? {}) as {docId?: string}
  const openId = state.docId ?? null
  const narrow = useNarrow()
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const [unsaved, setUnsaved] = useState<any>(null) // what the last plus opened
  const born = useRef<string | null>(null)
  const {doc, hasDraft, published, write, undo, canUndo, redo, canRedo, error, idle} = usePageDoc(openId, unsaved)
  useOwnPress()
  /* the list has steps of its own (a page deleted, Work put in order): Undo is theirs while the list is what is on the screen */
  const [, listMoved] = useState(0)
  const listDo = (from: 'undo' | 'redo', to: 'undo' | 'redo') => {
    const step = listSteps[from].pop()
    if (!step) return
    listMoved((n) => n + 1)
    step[from]().then(() => { listSteps[to].push(step) }, () => { listSteps[from].push(step); say('Not done: no connection') }).finally(() => listMoved((n) => n + 1))
  }
  const listStep = (step: ListStep) => { listSteps.undo.push(step); listSteps.redo = []; listMoved((n) => n + 1) }
  const listHistory = {canUndo: listSteps.undo.length > 0, undo: () => listDo('undo', 'redo'), canRedo: listSteps.redo.length > 0, redo: () => listDo('redo', 'undo')}
  const listAny = listHistory.canUndo || listHistory.canRedo
  const [settings, setSettings] = useState(false)
  const [blocked, setBlocked] = useState(false) // Publish was pressed with something missing
  const problem = useProblem(client, doc)
  const bad = blocked ? problem : null
  const [grid, setGrid] = useState<GridId>('six')
  const [gridOn, setGridOn] = useState(true)
  const [free, setFree] = useState(false) // not saved: it lasts while the page is open
  const [zoom, setZoom] = useState(false)
  /* a phone: Phone draws the page as a phone sees it, Computer the computer page at the phone's width; Zoom in shows it full size */
  const [view, setView] = useState<'phone' | 'computer'>('phone')
  const [zoomIn, setZoomIn] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const onList = !openId || (listOpen && listAny)
  const history = onList ? listHistory : {canUndo, undo, canRedo, redo}
  useUndoKeys(history.undo, history.redo)
  const order = (ids: string[], moved: string) => { orderWork(client, ids, moved).then(listStep, () => { say('The order was not saved. Try it again') }) }
  const closeList = useCallback(() => setListOpen(false), [])
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  /* a computer: the phone's page beside the computer's, and which of the two was pressed last */
  const [beside, setBeside] = useState(false)
  const [hand, setHand] = useState<'phone' | 'computer'>('computer')
  const [strip, setStrip] = useState<HTMLElement | null>(null) // where a post puts its thumbnails
  const phoneCtl = useRef<PostCtl | null>(null)
  const [phonePost, setPhonePost] = useState<PostState>({hasContent: false, picked: 0})
  /* a case study's page is drawn on its colour */
  const color: string | undefined = doc?._type === 'caseStudy' ? doc.accentColor : undefined
  const sections = validSections(doc)
  const now = useRef<any[]>(sections)
  if (doc) now.current = sections // in the moment between two pages, still those of the one being left
  /* the layout Shuffle made (a box for each section), if the page has one; any other saved layout is a dealt one */
  const layout = useMemo(() => pagesLayout(doc?.layoutSpec, parsePostLayout), [doc?.layoutSpec])
  const layoutNow = useRef(layout)
  if (doc) layoutNow.current = layout
  /* the lit grid is the grid the saved layout is on, also after Undo, Redo, a thumbnail or opening another page */
  const savedLattice = useMemo(() => (parsePostLayout(doc?.layoutSpec) as any)?.latticeId, [doc?.layoutSpec])
  useEffect(() => {
    const g = gridOf(savedLattice)
    if (g) setGrid(g)
  }, [openId, savedLattice])
  const isPost = doc?._type === 'blogPost'
  /* Home and Blog are rows, one under the next: there is nothing to shuffle */
  const home = rowsOnly(doc)
  const postCtl = useRef<PostCtl | null>(null)
  const [post, setPost] = useState<PostState>({hasContent: false, picked: 0})
  const [picks, setPicks] = useState<Pick[]>([])
  const [deals, setDeals] = useState<DealShot[]>([])
  const [curDeal, setCurDeal] = useState(0)
  const live = picks.filter((p) => sections.some((s) => s._key === p.rowKey))
  /* a case study's top stands over its pieces: one or the other is picked, never both */
  const [topPicked, setTopPicked] = useState(false)
  const top = doc?._type === 'caseStudy' ? (t: PageTop) => <CaseTop {...t} doc={doc} write={write} onPick={(on) => { if (t.quiet) return; setTopPicked(on); if (on) setPicks([]) }} /> : undefined

  /* one change, one patch; nothing when the edit changed nothing */
  const specNow = useRef<unknown>(undefined)
  if (doc) specNow.current = doc.layoutSpec
  const apply = useCallback((next: any[]) => {
    if (next === now.current) return
    const before = now.current
    now.current = next
    const l = layoutNow.current
    /* with loose pieces on the page the layout follows the sections, in the same patch; a page of rows only writes sections alone */
    if (l) { const nl = reconcile(before, next, l, l.latticeId); void write({sections: next, layoutSpec: nl ? serializeLayout(nl) : undefined}, {sections: before, layoutSpec: specNow.current}) }
    else void write({sections: next}, {sections: before})
  }, [write])

  /* sections and the layout that holds them, in one patch */
  const keep = (next: any[], l: Layout) => {
    const before = now.current, old = {layoutSpec: specNow.current}
    now.current = next
    if (next === before) void write({layoutSpec: serializeLayout(l)}, old)
    else void write({sections: next, layoutSpec: serializeLayout(l)}, {sections: before, ...old})
  }

  /* a change that can end after another page is opened (a picture uploading) goes to its own page */
  const openNow = useRef(openId)
  openNow.current = openId
  const later = (edit: (all: any[]) => any[]) => {
    if (openNow.current === openId) apply(edit(now.current))
    else void write((d) => { const s = validSections(d); const next = edit(s); return next === s ? null : {sections: next} })
  }

  /* every piece on the page, each as a pick */
  const allPieces = (): Pick[] => sections.flatMap((s: any) => (s._type === 'mediaRowSection' ? (s.items ?? []).map((i: any) => ({rowKey: s._key, itemKey: i._key})) : [{rowKey: s._key, itemKey: s._key}]))
  /* Shuffle with nothing picked shuffles every piece, and leaves nothing picked */
  const shuffle = () => {
    const chosen = live.length ? live : allPieces()
    if (!chosen.length) return
    const before = now.current
    const prev = layoutNow.current
    /* with nothing picked the whole page is laid out afresh on the lit grid; a few picked pieces stay on the grid the rest is on */
    const from = !live.length && prev?.latticeId !== LATTICE_OF[grid] ? null : prev
    const latticeId = from?.latticeId ?? LATTICE_OF[grid]
    const m: any = measureFromDom(24, typeStyles('site'))
    try {
      const seed = Math.floor(Math.random() * 1e9)
      const r = live.length ? shufflePicked(before, from, chosen, latticeId, seed, m) : freshPage(before, latticeId, seed, deals.map((d) => d.layout), prev)
      if (!r) return // the only way this grid has for the page is the one on show
      now.current = r.sections
      void write({sections: r.sections, layoutSpec: serializeLayout(r.layout)}, {sections: before, layoutSpec: specNow.current})
      setPicks(live.length ? (r.picked as Pick[]) : [])
      setDeals((d) => { const list = d.slice(); if (prev && (list[curDeal] || !list.length)) list[list.length ? curDeal : 0] = {sections: before, layout: prev}; list.push({sections: r.sections, layout: r.layout}); setCurDeal(list.length - 1); return list })
    } finally { m.dispose?.() }
  }
  /* the lit grid again hides the lines; any grid shows them (another one also becomes the grid) */
  const pickGrid = (g: GridId) => {
    if (free) setFree(false) // a grid is one of the five: Free goes off
    else if (g === grid && gridOn) { setGridOn(false); return }
    setGridOn(true)
    if (g !== grid) { setGrid(g); if (isPost) postCtl.current?.regrid(g) }
  }
  const takeDeal = (i: number) => {
    if (!deals[i] || (i === curDeal && specNow.current)) return
    const before = now.current
    const list = deals.slice()
    if (i !== curDeal && layoutNow.current && list[curDeal]) list[curDeal] = {sections: before, layout: layoutNow.current}
    setDeals(list); setCurDeal(i)
    now.current = list[i].sections
    void write({sections: list[i].sections, layoutSpec: list[i].layout ? serializeLayout(list[i].layout!) : undefined}, {sections: before, layoutSpec: specNow.current})
    setPicks([])
  }


  /* the first thumbnail: the tidy rows. It takes the saved layout off the page, one Undo step. */
  const takeRows = () => {
    if (!specNow.current) return
    if (layoutNow.current && deals[curDeal]) setDeals(deals.map((d, i) => (i === curDeal ? {sections: now.current, layout: layoutNow.current} : d)))
    void write({layoutSpec: undefined}, {layoutSpec: specNow.current})
    setPicks([])
  }

  const api: CanvasApi = {
    onPlace: (at, kind) => {
      const next = placeRow(now.current, at, kind), l = layoutNow.current, under = now.current[at]?._key
      const nl = l && under && next !== now.current ? reconcile(now.current, next, l, l.latticeId) : null
      if (nl) keep(next, putAbove(nl, next[at]._key, under))
      else apply(next)
      return next[Math.max(0, Math.min(next.length - 1, at))]
    },
    onAddToRow: (rowKey, end, kind) => {
      apply(addToRow(now.current, rowKey, end, kind))
      const items = now.current.find((s: any) => s._key === rowKey)?.items ?? []
      return items[end === 'start' ? 0 : items.length - 1]
    },
    onSetRow: (rowKey, field, value) => apply(setRow(now.current, rowKey, field, value)),
    onRemove: (rowKey, itemKey) => { if (!isOwnBlock(now.current.find((s: any) => s._key === rowKey)?._type)) apply(itemKey ? removeItem(now.current, rowKey, itemKey) : removeItem(now.current, rowKey)) },
    onRemovePicks: (list) => apply(list.reduce((all, p) => {
      const sec = all.find((s: any) => s._key === p.rowKey)
      return !sec || isOwnBlock(sec._type) ? all : removeItem(all, p.rowKey, sec._type === 'mediaRowSection' ? p.itemKey : undefined)
    }, now.current)),
    onType: (rowKey, itemKey, paraKey, text) => apply(setText(now.current, rowKey, itemKey, paraKey, text)),
    onWords: (rowKey, itemKey, body) => apply(setBody(now.current, rowKey, itemKey, body)),
    onImage: (rowKey, itemKey, assetId) => later((all) => setImage(all, rowKey, itemKey, assetId)),
    onFile: (rowKey, itemKey, file) => {
      Promise.resolve((client as any).assets.upload('image', file, {filename: file.name})).then((asset: any) => later((all) => setImage(all, rowKey, itemKey, asset._id))).catch(() => say('The picture was not added. Try it again'))
    },
    onSetItem: (rowKey, itemKey, field, value) => apply(setItemField(now.current, rowKey, itemKey, field, value)),
    onPoster: (rowKey, itemKey, assetId) => later((all) => setItemField(all, rowKey, itemKey, 'videoPoster', {_type: 'image', asset: {_type: 'reference', _ref: assetId}})),
    onEditItem: (rowKey, itemKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"].items[_key=="${itemKey}"]`}),
    onMoveRow: (rowKey, to) => apply(moveRow(now.current, rowKey, to)),
    onMoveItem: (from, itemKey, toRow, index) => apply(moveItem(now.current, from, itemKey, toRow, index)),
    onMoveItemToNewRow: (from, itemKey, at) => apply(moveItemToNewRow(now.current, from, itemKey, at)),
    onEditBlock: (rowKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"]`}),
    onSetBlock: (rowKey, next) => apply(now.current.map((s: any) => (s._key === rowKey ? next : s))),
    onEditWords: (rowKey, itemKey, paraKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"]${itemKey ? `.items[_key=="${itemKey}"]` : ''}${paraKey ? `.body[_key=="${paraKey}"]` : ''}`}),
    onSetHome: (rowKey, field, value) => later((all) => (all.some((s: any) => s._key === rowKey) ? all.map((s: any) => (s._key === rowKey ? {...s, [field]: value} : s)) : all)),
    onMoveLoose: (next, all, key) => { const read = inSight(all, next, key); keep(read, read === all ? next : boxesInOrder(next, read)) },
    onJoin: (key, toRow, index, lift) => {
      const r = joinLoose(lift.sections, lift.layout, key, toRow, index)
      if (r && JSON.stringify(r.sections) !== JSON.stringify(now.current)) apply(r.sections)
    },
    onZoomIn: (y, scroller) => { setZoom(false); setTimeout(() => { if (scroller) scroller.scrollTop = Math.max(0, y - 280) }, 60) },
  }

  /* the open page's name again opens its Page settings, the way in for a page with no heading */
  const open = (e: PageEntry) => {
    if (e.id === openId) setSettings(true)
    else router.navigate({docId: e.id})
  }
  /* a plus: a new page on the canvas with Page settings open; nothing is written until something is typed or added */
  const create = (type: NewType) => {
    void newPage(client, type).then((made) => { born.current = made._id; setUnsaved(made); setListOpen(false); router.navigate({docId: made._id}) })
  }
  /* the page as a whole, from Page settings */
  const stored = hasDraft || published
  const whole = !doc || !stored || isFixed(doc, published) ? {} : {
    onCopy: () => { void idle().then((ok) => (ok ? copyPage(client, doc) : Promise.reject())).then((id) => { born.current = id; router.navigate({docId: id}) }).catch(() => say('Not duplicated: no connection')) },
    onTakeOff: published ? () => { void away('unpublished', (id) => takeOff(client, id)) } : undefined,
    onDelete: () => { void away('deleted', async (id) => { const step = await deletePage(client, id); listStep(step); setListOpen(false); if (openNow.current === id) router.navigate({}) }) },
  }
  const away = async (done: string, go: (id: string) => Promise<unknown>) => {
    const id = openId!
    try {
      if (!(await idle())) throw new Error('not saved')
      const why = published ? await heldBy(client, id) : null
      if (why) { say(`Not ${done}: ${why}`); return }
      await go(id)
    } catch { say(`Not ${done}: no connection`) }
  }
  useEffect(() => { setZoom(false); setZoomIn(false); setFree(false); setTopPicked(false); setSettings(born.current === openId && !!openId); born.current = null; setBlocked(false); setListOpen(false); setPicks([]); setDeals([]); setCurDeal(0) }, [openId])
  const publishButton = doc ? <PublishButton id={openId!} doc={doc} problem={problem} hasDraft={hasDraft} idle={idle} onBlocked={() => { setBlocked(true); setSettings(true) }} /> : null

  const name = pageName(doc)
  /* choosing a picture on a case study starts with that project's pieces */
  const ofProject = (tool: ReactNode) => <PicturesOf.Provider value={doc?._type === 'caseStudy' ? openId : null}>{tool}</PicturesOf.Provider>
  if (narrow && !openId) return <div data-pages-tool style={{isolation: 'isolate', height: '100%', background: COLOR.white}}><PageList onOrder={order} title="Pages" history={listAny ? listHistory : undefined} openId={null} onOpen={open} onNew={create} width="100%" /></div>
  const line = error ? <div data-not-saved role="alert" style={{flex: 'none', padding: '6px 16px', background: ALERT, color: '#fff', font: '700 14px/20px "Inter Tight", sans-serif'}}>{error}</div> : null
  if (narrow) {
    const picked = isPost ? post.picked > 0 : live.length > 0 || topPicked
    return ofProject(
      <div data-pages-tool data-phone-shell style={{isolation: 'isolate', display: 'flex', flexDirection: 'column', height: '100%', background: COLOR.white, position: 'relative'}}>
        <style>{R_CSS}</style>
        <ToolBar data-phone-top="" back={{label: 'Pages', onPress: () => setListOpen((o) => !o)}} name={name} onName={() => setSettings(true)} nameData={{'data-phone-title': ''}} history={history}
          actions={<>
            <IconButton icon={view === 'phone' ? 'computer' : 'phone'} label={view === 'phone' ? 'Computer' : 'Phone'} onPress={() => { setView(view === 'phone' ? 'computer' : 'phone'); setZoomIn(false) }} data-view={view === 'phone' ? 'computer' : 'phone'} />
            {publishButton}
          </>} />
        {line}
        <div data-page-area style={{position: 'relative', flex: '1 1 0', minHeight: 0, overflowX: 'clip' /* the settings wait beside the page: unclipped they made the whole tool wider than the phone */}}>
          {doc && isPost && <PostCanvas doc={doc} write={write} grid={grid} gridOn={gridOn} free={free} zoomOut={false} phone={view === 'phone' ? 'phone' : 'wide'} zoomedIn={zoomIn} slot={slot} onLaid={() => setView('computer')} projectId={projectId as string} dataset={dataset as string} ctlRef={postCtl} onState={setPost} onTitle={() => setSettings(true)} onEdit={(key, itemKey) => (router as any).navigateIntent('edit', {id: openId, type: doc._type, path: itemKey ? `body[_key=="${key}"].items[_key=="${itemKey}"]` : `body[_key=="${key}"]`})} />}
          {doc && !isPost && <PageCanvas top={top} color={color} free={free} key={`canvas-${doc._id.replace(/^drafts\./, '')}`} sections={sections} grid={grid} gridOn={gridOn && !home} projectId={projectId as string} dataset={dataset as string} api={api} layout={layout} picks={picks} onPicks={setPicks} phone={view === 'phone' ? 'phone' : 'wide'} zoomedIn={zoomIn} slot={slot} />}
          {doc && view === 'computer' && <div style={{position: 'absolute', right: 8, bottom: isPost ? 72 : 8, zIndex: 50}}><IconButton icon={zoomIn ? 'zoomOut' : 'zoomIn'} label={zoomIn ? 'Zoom out' : 'Zoom in'} onPress={() => setZoomIn(!zoomIn)} data-zoom-in="" /></div>}
          {doc && <PageSettings {...whole} key={`settings-${doc._id.replace(/^drafts\./, '')}`} phone doc={doc} published={published} bad={bad} open={settings} write={write} onClose={() => setSettings(false)} onEditForm={() => (router as any).navigateIntent('edit', {id: openId, type: doc._type})} />}
        </div>
        {doc && !isPost && !home && view === 'computer' && (sections.length > 0 || !!doc.layoutSpec) && <DealsStrip bar readable={!!layout} rows={{sections, layout: null}} rowsOn={!doc.layoutSpec} onRows={takeRows} deals={deals.map((d, i) => (i === curDeal && layout ? {sections, layout} : d))} current={doc.layoutSpec ? curDeal : -1} onPick={takeDeal} latticeId={layout?.latticeId ?? LATTICE_OF[grid]} />}
        <PhoneTools picked={picked} slotRef={setSlot}>
          {view === 'computer' && doc ? (
            <>
              {!home && <RButton data-shuffle style={{flex: 'none', height: 52, marginRight: 'auto', padding: '0 10px'}} onClick={() => (isPost ? postCtl.current?.shuffle() : shuffle())}>Shuffle</RButton>}
              {!home && GRID_IDS.map((g) => <GridButton key={g} grid={g} on={gridOn && grid === g} onPress={() => pickGrid(g)} data-grid-choice={g} />)}
              {!home && <GridButton grid="free" on={free} onPress={() => setFree(!free)} data-free="" />}
            </>
          ) : null}
        </PhoneTools>
        {listOpen && (
          <div data-phone-list style={{position: 'absolute', inset: 0, zIndex: 100, display: 'flex'}}>
            <PageList onOrder={order} title="Pages" history={listAny ? listHistory : undefined} onBack={closeList} openId={openId} onOpen={(e) => { closeList(); open(e) }} onNew={create} width="100%" />
          </div>
        )}
      </div>
    )
  }
  const id = doc?._id.replace(/^drafts\./, '')
  const toForm = (path?: string) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, ...(path ? {path} : {})})
  const editPost = (key: string, itemKey?: string) => toForm(itemKey ? `body[_key=="${key}"].items[_key=="${itemKey}"]` : `body[_key=="${key}"]`)
  const both = {grid, gridOn: gridOn && !home, projectId: projectId as string, dataset: dataset as string}
  /* one of the two pages; side by side they know which of them is in hand */
  const canvas = (on: 'phone' | 'computer') => {
    const phone = on === 'phone' ? 'phone' as const : undefined
    const side = !beside ? undefined : hand === on ? 'hand' as const : 'other' as const
    return !doc ? null : isPost
      ? <PostCanvas {...both} onTitle={() => setSettings(true)} key={`${on}-${id}`} doc={doc} write={write} free={free} zoomOut={!phone && zoom} phone={phone} slot={phone && slot} strip={phone ? null : strip} beside={side} ctlRef={phone ? phoneCtl : postCtl} onState={phone ? setPhonePost : setPost} onEdit={editPost} />
      : <PageCanvas {...both} top={top} color={color} free={free} key={`${on}-${id}`} sections={sections} zoomOut={!phone && zoom} phone={phone} slot={phone && slot} beside={side} api={api} layout={layout} picks={picks} onPicks={setPicks} />
  }
  if (!openId) return <div data-pages-tool style={{isolation: 'isolate', display: 'flex', height: '100%', background: COLOR.white}}><PageList onOrder={order} title="Pages" history={listAny ? listHistory : undefined} openId={null} onOpen={open} onNew={create} /></div>
  const thumbs = !isPost && !home && doc && (sections.length > 0 || !!doc.layoutSpec) ? <DealsStrip readable={!!layout} rows={{sections, layout: null}} rowsOn={!doc.layoutSpec} onRows={takeRows} deals={deals.map((d, i) => (i === curDeal && layout ? {sections, layout} : d))} current={doc.layoutSpec ? curDeal : -1} onPick={takeDeal} latticeId={layout?.latticeId ?? LATTICE_OF[grid]} /> : null
  return ofProject(
    <div data-pages-tool style={{isolation: 'isolate', display: 'flex', flexDirection: 'column', height: '100%', background: COLOR.white}}>
      <style>{R_CSS}</style>
      <Bar title={name} onPages={() => setListOpen(!listOpen)} listOpen={listOpen} onTitle={() => setSettings(true)} onShuffle={home ? undefined : () => (isPost ? postCtl.current?.shuffle() : shuffle())}
        deals={isPost ? <div ref={setStrip} style={{display: 'flex', flex: '0 1 auto', minWidth: 0}} /> : thumbs}
        grid={grid} onGrid={home ? undefined : pickGrid} gridOn={gridOn} free={free} setFree={setFree} beside={beside} setBeside={(b) => { setBeside(b); setHand('computer') }} {...history} publish={publishButton} />
      {line}
      <div data-page-area style={{position: 'relative', flex: '1 1 0', minHeight: 0, display: 'flex', overflow: 'hidden'}}>
        <div data-computer-page onPointerDownCapture={() => { setHand('computer'); setSettings(false) }} /* the settings lie over the page: a press on it puts them away */ style={{position: 'relative', flex: '1 1 0', minWidth: 0}}>
          {canvas('computer')}
          {doc && <div style={{position: 'absolute', right: 16, bottom: 16, zIndex: zoom ? 95 : 75}}><IconButton icon={zoom ? 'zoomIn' : 'zoomOut'} label={zoom ? 'Zoom in' : 'Zoom out'} onPress={() => setZoom(!zoom)} data-zoom="" /></div>}
        </div>
        {beside && doc && (
          <div data-phone-shell data-phone-beside onPointerDownCapture={() => { setHand('phone'); setSettings(false) }} style={{position: 'relative', flex: `0 0 ${BESIDE_W}px`, boxSizing: 'border-box', borderLeft: '1px solid #002885', display: 'flex', flexDirection: 'column', overflow: 'hidden'}}>
            <div style={{position: 'relative', flex: '1 1 0', minHeight: 0}}>{canvas('phone')}</div>
            <PhoneTools picked={hand === 'phone' && (isPost ? phonePost.picked > 0 : live.length > 0 || topPicked)} slotRef={setSlot}>{null}</PhoneTools>
          </div>
        )}
        {doc && <PageSettings {...whole} key={`settings-${id}`} doc={doc} published={published} bad={bad} open={settings} write={write} onClose={() => setSettings(false)} onEditForm={() => toForm()} />}
        {listOpen && (
          <ListOver onClose={closeList}>
            <PageList onOrder={order} openId={openId} onOpen={(e) => { closeList(); open(e) }} onNew={create} />
          </ListOver>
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
