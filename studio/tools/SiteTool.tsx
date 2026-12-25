/*
  SITE: what belongs to the whole site, on one page that scrolls (spec 2026-12-25, step 3). The header and footer as the
  site draws them, where Contact goes and the contact form's words, how the site shows in search and when shared, the
  client results, the fonts.
  Two documents, siteSettings and contactForm, each held as a page is (usePageDoc): opening writes nothing, every change
  is one patch to a draft, and the contact form's is made with its first change. One Undo and Redo for both, in the order
  things were done. Publish publishes what has changed.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {pathFor} from '../components/PagePreview'
import {RButton, R_CSS} from './button'
import {ToolBar} from './ToolBar'
import {PublishButton} from './PublishButton'
import {useUndoKeys} from './undo'
import {useNarrow} from './rooms/narrow'
import {usePageDoc} from './pages/usePageDoc'
import {PhoneTools} from './pages/PhoneChrome'
import {cdnSrc} from './pages/PageCanvas'
import {Pictures} from './pages/Pictures'
import {ALERT, COLOR, NAVY} from './look'
import {Footer, Header} from './site/Chrome'
import {Contact} from './site/Contact'
import {Share} from './site/Share'
import {Results} from './site/Results'
import {Fonts} from './site/Fonts'
import {WORDS_CSS} from './site/Words'
import type {Ctl, Doc, PageRow, Picked, Which} from './site/ctl'

const PAGES = `*[_type in ["page", "caseStudy", "blogPost"] && defined(slug.current) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{_type, title, pageType, category, "slug": slug.current}`
/* the pages with no document of their own to list */
const ALWAYS = ['/portfolio', '/merchfolio', '/collage', '/video', '/blog', '/about', '/contact']
/* what a document not there yet starts as: written with its first change */
const SETTINGS: Doc = {_id: 'siteSettings', _type: 'siteSettings'}
const FORM: Doc = {_id: 'contactForm', _type: 'contactForm'}
/* which document each step was made on, oldest first; kept while Studio is open, as the steps themselves are */
const order: {undo: Which[]; redo: Which[]} = {undo: [], redo: []}

function SiteTool() {
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const narrow = useNarrow()
  const s = usePageDoc('siteSettings', SETTINGS)
  const f = usePageDoc('contactForm', FORM)
  const docs = {s, f}
  const ready = !!s.doc && !!f.doc

  const change: Ctl['change'] = useCallback((which, fn) => {
    void (which === 's' ? s : f).write((d) => {
      const fields = fn(d as Doc)
      if (fields) { order.undo.push(which); order.redo = [] }
      return fields
    })
  }, [s.write, f.write])
  /* a document changed somewhere else has dropped its steps: theirs are passed over */
  const can = (from: 'undo' | 'redo') => order[from].some((w) => (from === 'undo' ? docs[w].canUndo : docs[w].canRedo))
  const take = (from: 'undo' | 'redo', to: 'undo' | 'redo') => {
    for (let w = order[from].pop(); w; w = order[from].pop()) {
      if (!(from === 'undo' ? docs[w].canUndo : docs[w].canRedo)) continue
      docs[w][from]()
      order[to].push(w)
      return
    }
  }
  const history = {canUndo: can('undo'), undo: () => take('undo', 'redo'), canRedo: can('redo'), redo: () => take('redo', 'undo')}
  useUndoKeys(history.undo, history.redo)

  const [pages, setPages] = useState<PageRow[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(PAGES)).then((rows: any) => { if (live) setPages(rows ?? []) }).catch(() => {})
    return () => { live = false }
  }, [client])

  const [picked, pick] = useState<Picked>(null)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [choosing, choose] = useState<string | null>(null)
  /* a press anywhere but the picked thing and its buttons leaves it, and so does Escape */
  useEffect(() => {
    if (!picked) return
    const down = (e: Event) => { if (!(e.target as HTMLElement).closest?.('[data-picked], [data-phone-tools], [data-tool-bar], [data-add]')) pick(null) }
    const key = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.key === 'Escape' && !t.isContentEditable && !t.matches('input, textarea, select')) pick(null) }
    document.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key) }
  }, [picked])

  const src = useCallback((ref: unknown, w: number) => cdnSrc(ref as string | undefined, projectId as string, dataset as string, w), [projectId, dataset])
  const setPicture = (field: string, id: string) => change('s', (d) => { const {asset: _a, hotspot: _h, crop: _c, ...rest} = d[field] ?? {}; return {[field]: {...rest, _type: 'image', asset: {_type: 'reference', _ref: id}}} })

  const latest = useRef({s, f})
  latest.current = {s, f}
  const idle = useCallback(async () => (await Promise.all([latest.current.s.idle(), latest.current.f.idle()])).every(Boolean), [])

  const error = s.error || f.error
  const ctl: Ctl | null = ready ? {s: s.doc as Doc, f: f.doc as Doc, change, narrow, src, picked, pick, slot, choose, pages} : null
  const band = <div aria-hidden="true" style={{height: 8, margin: '32px 0', background: COLOR.gray}} />

  return (
    <div data-site-tool style={{isolation: 'isolate', display: 'flex', flexDirection: 'column', height: '100%', background: COLOR.white, position: 'relative'}}>
      <style>{R_CSS + WORDS_CSS}</style>
      <ToolBar name="Site" history={history}
        actions={ready ? <PublishButton id="siteSettings" type="siteSettings" hasDraft={s.hasDraft} also={{id: 'contactForm', type: 'contactForm', hasDraft: f.hasDraft}} idle={idle} /> : <RButton variant="primary" disabled>Publish</RButton>} />
      {error && <div data-not-saved role="alert" style={{flex: 'none', padding: '6px 16px', background: ALERT, color: '#fff', font: '700 14px/20px "Inter Tight", sans-serif'}}>{error}</div>}
      <div data-page-area style={{position: 'relative', flex: '1 1 0', minHeight: 0, overflow: 'hidden'}}>
        <div data-scrolls style={{height: '100%', overflowY: 'auto', overflowX: 'hidden', paddingBottom: 96, boxSizing: 'border-box'}}>
          {ctl && <>
            <Header ctl={ctl} />
            {band}
            <Footer ctl={ctl} />
            {band}
            <Contact ctl={ctl} />
            {band}
            <Share ctl={ctl} />
            {band}
            <Results ctl={ctl} />
            {band}
            <Fonts />
          </>}
          <datalist id="site-pages">
            {pages.map((p) => ({title: p.title, path: p._type === 'page' && p.slug === 'home' ? '/' : pathFor({...p, slug: {current: p.slug}})?.path})).concat(ALWAYS.map((path) => ({title: undefined, path})))
              .filter((p, i, all) => p.path && all.findIndex((x) => x.path === p.path) === i)
              .map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}
          </datalist>
        </div>
        {choosing && ctl && <Pictures now={ctl.s[choosing]?.asset?._ref} phone={narrow} onClose={() => choose(null)} onPick={(id) => setPicture(choosing, id)} />}
      </div>
      {narrow && <PhoneTools picked={!!picked} slotRef={setSlot}>{null}</PhoneTools>}
    </div>
  )
}

export const siteTool = {name: 'site', title: 'Site', component: SiteTool}
