/*
  PAGES: a case study, a page or the home page built by clicking onto the page itself (spec 2026-12-21).
  Full height under the top bar: the list on the left, the page on the right.
  The open document's id is in the tool's address, so a reload returns to it.
*/
import {route, useRouter} from 'sanity/router'
import {PageList} from './pages/PageList'
import {useNarrow} from './rooms/narrow'
import {useClient} from 'sanity'
import {PhoneStack} from '../components/PhoneStack'
import {Content, imageSrc} from '../components/PostLayoutView'
import {PageCanvas} from './pages/PageCanvas'
import type {GridId} from './pages/PageCanvas'
import {useState} from 'react'
import {usePageDoc} from './pages/usePageDoc'
import {PAPER} from './ui'

function PagesTool() {
  const router = useRouter()
  const state = (router.state ?? {}) as {docId?: string}
  const openId = state.docId ?? null
  const narrow = useNarrow()
  const [grid] = useState<GridId>('six')
  const client = useClient({apiVersion: '2024-01-01'})
  const {doc, write} = usePageDoc(openId)
  const {projectId, dataset} = client.config()
  const move = (index: number, by: -1 | 1) => {
    const list: any[] = Array.isArray(doc?.sections) ? doc!.sections.filter((x: any) => x && typeof x._type === 'string') : []
    const to = index + by
    if (to < 0 || to >= list.length) return
    const next = [...list]
    ;[next[index], next[to]] = [next[to], next[index]]
    void write({sections: next})
  }
  const open = (id: string) => router.navigate({docId: id})
  if (narrow && !openId) return <div data-pages-tool style={{height: '100%', background: PAPER}}><PageList openId={null} onOpen={open} width="100%" /></div>
  return (
    <div data-pages-tool style={{display: 'flex', height: '100%', background: PAPER}}>
      {!narrow && <PageList openId={openId} onOpen={open} />}
      <div data-page-area style={{flex: 1, minWidth: 0, position: 'relative', overflow: narrow ? 'auto' : 'hidden'}}>
        {!narrow && doc && <PageCanvas sections={doc.sections ?? []} grid={grid} gridOn projectId={projectId as string} dataset={dataset as string} />}
        {narrow && <button data-back onClick={() => router.navigate({})} style={{height: 48, width: '100%', textAlign: 'left', padding: '0 16px', border: 0, borderBottom: '1px solid #1a1a1a', background: PAPER, font: '700 14px "Inter Tight", sans-serif', color: '#002885'}}>Pages</button>}
        {narrow && doc && <div style={{padding: 16}}><PhoneStack sections={doc.sections ?? []} draw={(piece) => <Content piece={piece} opening={false} src={(i: any) => imageSrc(i, projectId as string, dataset as string)} inline />} onMove={move} onSet={(key, f, v) => { void write({sections: (doc.sections ?? []).map((x: any) => (x._key === key ? {...x, [f]: v} : x))}) }} /></div>}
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
