/*
  PAGES: a case study, a page or the home page built by clicking onto the page itself (spec 2026-12-21).
  Full height under the top bar: the list on the left, the tray and the page on the right.
  The open document's id is in the tool's address, so a reload returns to it.

  Opening writes nothing. Every change is one patch to the draft (usePageDoc), made by the pure functions in
  src/lib/builder/edit.ts.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {route, useRouter} from 'sanity/router'
import {PhoneStack} from '../components/PhoneStack'
import {Content, imageSrc} from '../components/PostLayoutView'
import {addToRow, moveItem, moveItemToNewRow, moveRow, placeRow, removeItem, setImage, setRow, setText} from '../../src/lib/builder/edit'
import {Bar} from './pages/Bar'
import {PageCanvas} from './pages/PageCanvas'
import type {CanvasApi, GridId} from './pages/PageCanvas'
import {PageList} from './pages/PageList'
import {usePageDoc} from './pages/usePageDoc'
import {useNarrow} from './rooms/narrow'
import {PAPER} from './ui'

const validSections = (doc: any): any[] => (Array.isArray(doc?.sections) ? doc.sections.filter((x: any) => x && typeof x._type === 'string') : [])

function PagesTool() {
  const router = useRouter()
  const state = (router.state ?? {}) as {docId?: string}
  const openId = state.docId ?? null
  const narrow = useNarrow()
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const {doc, write, undo, canUndo} = usePageDoc(openId)
  const [grid, setGrid] = useState<GridId>('six')
  const [gridOn, setGridOn] = useState(true)
  const [zoom, setZoom] = useState(false)
  const sections = validSections(doc)
  const now = useRef<any[]>(sections)
  now.current = sections

  /* one change, one patch; nothing when the edit changed nothing */
  const apply = useCallback((next: any[]) => { if (next !== now.current) { const before = now.current; now.current = next; void write({sections: next}, {sections: before}) } }, [write])

  const api: CanvasApi = {
    onPlace: (at, kind) => apply(placeRow(now.current, at, kind)),
    onAddToRow: (rowKey, end) => apply(addToRow(now.current, rowKey, end)),
    onSetRow: (rowKey, field, value) => apply(setRow(now.current, rowKey, field, value)),
    onRemove: (rowKey, itemKey) => apply(itemKey ? removeItem(now.current, rowKey, itemKey) : removeItem(now.current, rowKey)),
    onType: (rowKey, itemKey, paraKey, text) => apply(setText(now.current, rowKey, itemKey, paraKey, text)),
    onFile: (rowKey, itemKey, file) => {
      Promise.resolve((client as any).assets.upload('image', file, {filename: file.name})).then((asset: any) => apply(setImage(now.current, rowKey, itemKey, asset._id))).catch(() => {})
    },
    onMoveRow: (rowKey, to) => apply(moveRow(now.current, rowKey, to)),
    onMoveItem: (from, itemKey, toRow, index) => apply(moveItem(now.current, from, itemKey, toRow, index)),
    onMoveItemToNewRow: (from, itemKey, at) => apply(moveItemToNewRow(now.current, from, itemKey, at)),
    onEditBlock: (rowKey) => (router as any).navigateIntent('edit', {id: openId, type: doc?._type, path: `sections[_key=="${rowKey}"]`}),
    onZoomIn: (y, scroller) => { setZoom(false); setTimeout(() => { if (scroller) scroller.scrollTop = Math.max(0, y - 280) }, 60) },
  }

  const move = (index: number, by: -1 | 1) => {
    const to = index + by
    if (to < 0 || to >= sections.length) return
    const next = [...sections]
    ;[next[index], next[to]] = [next[to], next[index]]
    apply(next)
  }
  const open = (id: string) => router.navigate({docId: id})
  useEffect(() => { setZoom(false) }, [openId])

  if (narrow && !openId) return <div data-pages-tool style={{height: '100%', background: PAPER}}><PageList openId={null} onOpen={open} width="100%" /></div>
  return (
    <div data-pages-tool style={{display: 'flex', height: '100%', background: PAPER}}>
      {!narrow && <PageList openId={openId} onOpen={open} />}
      <div data-page-area style={{flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: narrow ? 'auto' : 'hidden'}}>
        {narrow && <button data-back onClick={() => router.navigate({})} style={{height: 48, width: '100%', textAlign: 'left', padding: '0 16px', border: 0, borderBottom: '1px solid #1a1a1a', background: PAPER, font: '700 14px "Inter Tight", sans-serif', color: '#002885'}}>Pages</button>}
        {narrow && doc && <div style={{padding: 16}}><PhoneStack sections={sections} draw={(piece) => <Content piece={piece} opening={false} src={(i: any) => imageSrc(i, projectId as string, dataset as string)} inline />} onMove={move} onSet={(key, f, v) => apply(sections.map((x: any) => (x._key === key ? {...x, [f]: v} : x)))} /></div>}
        {!narrow && openId && (
          <>
            <Bar grid={grid} setGrid={setGrid} gridOn={gridOn} setGridOn={setGridOn} zoom={zoom} setZoom={setZoom} canUndo={canUndo} undo={undo} />
            <div style={{position: 'relative', flex: '1 1 0', minHeight: 0}}>
              {doc && <PageCanvas sections={sections} grid={grid} gridOn={gridOn} projectId={projectId as string} dataset={dataset as string} zoomOut={zoom} api={api} />}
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
