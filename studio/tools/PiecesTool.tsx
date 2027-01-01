/*
  PIECES: one wall of single pictures (spec 2026-12-25, four tabs). Three choices: Pieces, Sketches, Needs alt text; a
  project and a search; drop files anywhere to add them; press one for its panel. A piece is a caseStudy that is not a
  Case Study, and belongs to a project through parentBrand, straight or by way of another piece.

  Opening writes nothing. The open piece is read and written by usePageDoc, as a page is. Undo and Redo are the tool's own
  steps (a field, a picture's alt text, a batch added, a deletion), kept while Studio is open, so they reach a piece
  whether or not it is open.
*/
import {useEffect, useRef, useState} from 'react'
import type {DragEvent} from 'react'
import {useClient} from 'sanity'
import {useRouter} from 'sanity/router'
import {mostUsedFirst, needsAlt, readableName, usersOf} from '../lib/altText'
import {freeSlug, isSketch, isVideo, matchPieces, pairDrafts, pictureOf, projectOf, refusal, titleFromFilename, type Pair} from '../lib/pieces'
import {Group, RButton, R_CSS} from './button'
import {ToolBar} from './ToolBar'
import {useListSteps, useUndoKeys, type ListStep, type ListSteps} from './undo'
import {cdnSrc, Pictures} from './pages/Pictures'
import {newPicture} from '../../src/lib/builder/edit'
import {PublishButton, useProblem} from './PublishButton'
import {publishProblem} from './pages/newPage'
import {say, saveNow, withWaiting} from './pages/saving'
import {useOwnPress} from './pages/useOwnPress'
import {contentOf, usePageDoc, type Change} from './pages/usePageDoc'
import {copyPage, deletePage, heldBy, madeStep, takeOff} from './pages/wholePage'
import {AssetPanel, PiecePanel} from './pieces/Panel'
import type {PictureField} from './pieces/PieceMore'
import {publishAll} from './pieces/publishing'
import {uploadPicture} from './pieces/upload'
import {useWall} from './pieces/useWall'
import {STEP, Wall, type Cell, type Going} from './pieces/Wall'
import {useNarrow} from './rooms/narrow'
import {ALERT, COLOR, FONT, INK, NAVY} from './look'

type View = 'pieces' | 'sketches' | 'alt'
type Write = (change: Change, before?: Record<string, any>, remember?: boolean) => Promise<unknown>

/* kept while Studio is open, as a page's own steps are */
const steps: ListSteps = {undo: [], redo: []}
/* when each piece was first made, as first seen: newest first, and nothing moves as it is edited, published or brought back */
const born = new Map<string, string>()
const bornAt = (p: Pair): string => {
  const at = born.get(p.id) ?? [p.published?._createdAt, p.draft?._createdAt].filter(Boolean).sort()[0] ?? new Date().toISOString()
  born.set(p.id, at)
  return at
}
const BOX = {height: 44, minWidth: 0, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${NAVY}`, borderRadius: 0, background: COLOR.white, color: INK, fontFamily: FONT.body, fontSize: 16} as const

function PiecesTool() {
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const router = useRouter()
  const phone = useNarrow()
  const rows = useNarrow('(max-width: 1100px)') // too narrow for the choices beside the name
  const {wall, assets, reload, reloadAssets} = useWall()
  const [view, setView] = useState<View>('pieces') // opens on Pieces every time
  const [project, setProject] = useState('') // '' all, a case study's id, or 'none'
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [asset, setAsset] = useState<string | null>(null)
  const [limit, setLimit] = useState(STEP)
  const {doc, hasDraft, published, write, error, idle} = usePageDoc(openId)
  const problem = useProblem(client, doc)
  const [blocked, setBlocked] = useState(false) // Publish was pressed with something missing
  const [choosing, setChoosing] = useState<{id: string; write: Write; field?: PictureField} | null>(null) // a picture for this piece
  const [going, setGoing] = useState<(Going & {sketch: boolean})[]>([])
  const [dragging, setDragging] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const {push, history} = useListSteps(steps, () => say('Not done: no connection'))
  useUndoKeys(history.undo, history.redo)
  useOwnPress()

  /* everything read, one entry for each document, with what is still on its way to being saved on top */
  const pieces = pairDrafts(wall?.pieces ?? [])
  const studies = pairDrafts(wall?.projects ?? [])
  const current = (id: string): any => {
    if (id === openId && doc) return doc
    const p = pieces.get(id) ?? studies.get(id)
    return p ? withWaiting(id, p.draft ?? p.published) : null
  }
  const isPublished = (id: string) => !!(pieces.get(id) ?? studies.get(id))?.published
  const projects = [...studies.keys()].map((id) => { const d = current(id); return {id, title: d?.title || 'Untitled', ref: (d?.mainImage?.asset?._ref ?? d?.thumbnail?.asset?._ref ?? null) as string | null} }).sort((a, b) => a.title.localeCompare(b.title))
  const items = [...pieces.values()].map((p) => ({id: p.id, pair: p, d: current(p.id), at: bornAt(p)})).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? -1 : 1))
  const differs = (i: (typeof items)[number]) => i.d._id.startsWith('drafts.') && (!i.pair.published || contentOf(i.d) !== contentOf(i.pair.published))
  const parentName = (d: any) => (d?.parentBrand?._ref ? current(d.parentBrand._ref)?.title ?? '' : '')
  const inProject = (ids: string[]) => {
    if (!project) return true
    const found = ids.map((id) => projectOf(id, current))
    return project === 'none' ? found.every((x) => !x) : found.includes(project)
  }
  const nameOfProject = (id: string) => projects.find((p) => p.id === projectOf(id, current))?.title ?? ''

  const shown = view === 'alt' ? [] : matchPieces(items.filter((i) => isSketch(i.d) === (view === 'sketches') && inProject([i.id])).map((i) => ({_id: i.id, title: i.d.title, assetType: i.d.assetType, brand: `${parentName(i.d)} ${nameOfProject(i.id)}`})), {query}).map((p) => items.find((i) => i.id === p._id)!)

  /* Alt text: the pictures that had none when the choice was pressed, so one described stays where it is */
  const [alts, setAlts] = useState<Record<string, string>>({}) // as last saved here
  const byId = new Map((assets ?? []).map((a) => [a._id, a]))
  const altOf = (id: string) => alts[id] ?? byId.get(id)?.altText ?? ''
  const missing = (assets ?? []).filter((a) => needsAlt({altText: altOf(a._id)}))
  const [asked, setAsked] = useState<string[] | null>(null)
  const ask = () => mostUsedFirst((assets ?? []).filter((a) => needsAlt({altText: altOf(a._id)}))).map((a) => a._id)
  useEffect(() => { if (view === 'alt' && !asked && assets) setAsked(ask()) }, [view, asked, assets])
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shownAssets = view !== 'alt' ? [] : (asked ?? []).map((id) => byId.get(id)!).filter((a) => a
    && inProject(usersOf(a).map((u) => u.id))
    && words.every((w) => `${a.originalFilename ?? ''} ${readableName(a)} ${usersOf(a).map((u) => u.title).join(' ')}`.toLowerCase().includes(w)))

  const cells: Cell[] = view === 'alt'
    ? shownAssets.map((a) => ({key: a._id, name: readableName(a), ref: a._id, data: {'data-asset': a._id}}))
    : shown.map((i) => ({key: i.id, name: i.d.title || 'Untitled', ref: pictureOf(i.d).ref, video: isVideo(i.d), changed: differs(i), data: {'data-piece': i.id}}))
  const open = view === 'alt' ? asset : openId

  const openCell = (key: string | null) => {
    setBlocked(false); setChoosing(null)
    if (view === 'alt') setAsset(key)
    else setOpenId(key)
    const at = key ? cells.findIndex((c) => c.key === key) : -1
    if (at >= limit) setLimit(at + STEP)
  }
  const close = () => { openCell(null) }
  const fresh = () => { close(); setLimit(STEP) }
  const choose = (next: View) => {
    close(); setLimit(STEP); setOpenId(null); setAsset(null)
    if (next === 'alt') { setAsked(assets ? ask() : null); reloadAssets().catch(() => {}) }
    setView(next)
  }

  /* left and right go along the wall; a piece that has left it (a new category) still knows where it was */
  const stood = useRef(0)
  const at = cells.findIndex((c) => c.key === open)
  if (at >= 0) stood.current = at
  const keys = useRef((_: KeyboardEvent) => {})
  keys.current = (e) => {
    if (e.defaultPrevented || choosing || !open || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target as HTMLElement
    if (e.key === 'Escape') { t.blur?.(); close(); return }
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by || t.isContentEditable || t.matches?.('input, textarea, select')) return
    e.preventDefault()
    const next = cells[at >= 0 ? at + by : stood.current + (by > 0 ? 0 : -1)]
    if (next) openCell(next.key)
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  /* a step of the list, with the wall read again after it */
  const after = (step: ListStep): ListStep => ({
    undo: async () => { await step.undo(); await reload().catch(() => {}) },
    redo: async () => { await step.redo(); await reload().catch(() => {}) },
  })
  /* put fields on a piece, open or not, if they are still what this step left there */
  const put = async (id: string, w: Write, expected: Record<string, any>, next: Record<string, any>) => {
    if (!(await saveNow(id))) throw new Error('not saved')
    const found: any[] = await client.fetch(`*[_id in [$d, $p]]`, {d: `drafts.${id}`, p: id})
    const there = found.find((r) => r._id === `drafts.${id}`) ?? found[0]
    if (!there || Object.keys(expected).some((k) => contentOf({v: there[k] ?? null} as any) !== contentOf({v: expected[k] ?? null} as any))) { say('Changed somewhere else, so it was left as it is'); return }
    await w(next, undefined, false)
    await reload().catch(() => {})
  }
  const now = useRef(current)
  now.current = current
  /* one change, one save, one Undo step */
  const edit = (id: string, w: Write, change: Change) => {
    const d = now.current(id)
    const fields = d && (typeof change === 'function' ? change(d) : change)
    if (!fields || Object.keys(fields).every((k) => JSON.stringify(fields[k]) === JSON.stringify(d[k]))) return
    const before = Object.fromEntries(Object.keys(fields).map((k) => [k, d[k]]))
    void w(fields, undefined, false).then(() => reload()).catch(() => {})
    push({undo: () => put(id, w, fields, before), redo: () => put(id, w, before, fields)})
  }

  const saveAlt = async (id: string, text: string) => {
    await (text ? client.patch(id).set({altText: text}) : client.patch(id).unset(['altText'])).commit()
    setAlts((a) => ({...a, [id]: text}))
  }
  const describe = (id: string, text: string) => {
    const was = altOf(id)
    if (text === was) return
    saveAlt(id, text).then(() => push({undo: () => saveAlt(id, was), redo: () => saveAlt(id, text)}), () => say('The alt text was not saved. Try it again'))
  }
  /* an open piece's picture that no list holds yet (just chosen or uploaded) is asked for its words */
  const shot = doc ? pictureOf(doc).ref : null
  useEffect(() => {
    if (!shot || !assets || byId.has(shot) || shot in alts) return
    client.fetch(`*[_id == $a][0]{_id, altText}`, {a: shot}).then((a: any) => setAlts((all) => (shot in all ? all : {...all, [shot]: a?.altText ?? ''}))).catch(() => {})
  }, [shot, !assets])

  /* a pointer at something not on the site yet has to be a weak one, which publishing makes full */
  const refTo = (id: string) => ({_type: 'reference', _ref: id, ...(isPublished(id) ? {} : {_weak: true, _strengthenOnPublish: {type: 'caseStudy'}})})

  /* Adding: one file at a time, a batch after the one before. The whole batch is one Undo step. */
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const serial = useRef(0)
  const adding = useRef(0)
  const add = (files: File[]) => {
    if (view === 'alt' || !files.length) return
    const sketch = view === 'sketches'
    const parent = project && project !== 'none' ? refTo(project) : null
    const failed: string[] = []
    const tell = () => say(`Not added: ${failed.join('; ')}`)
    const batch = files.filter((file) => {
      const why = refusal(file)
      if (why) failed.push(`${file.name} (${why})`)
      return !why
    }).map((file) => ({key: `a${++serial.current}`, name: file.name, part: 0, file, sketch}))
    if (failed.length) tell()
    if (!batch.length) return
    setGoing((g) => [...batch, ...g])
    adding.current++
    queue.current = queue.current.then(async () => {
      const made: string[] = []
      const taken = new Set<string>(await client.fetch(`*[_type == "caseStudy" && defined(slug.current)].slug.current`).catch(() => []))
      for (const b of batch) {
        try {
          const picture = await uploadPicture(client, b.file, (part) => setGoing((g) => g.map((x) => (x.key === b.key ? {...x, part} : x))))
          const title = titleFromFilename(b.file.name) || 'Untitled piece'
          const id = crypto.randomUUID()
          const slug = sketch ? null : freeSlug(title, taken)
          /* the site never shows a sketch, so it is published at once; a piece waits for Publish */
          await client.transaction().create({
            _id: sketch ? id : `drafts.${id}`, _type: 'caseStudy', pageType: 'Grid Item', title,
            ...(slug ? {slug: {_type: 'slug', current: slug}} : {category: 'Sketch'}),
            thumbnail: {_type: 'image', asset: {_type: 'reference', _ref: picture._id}},
            ...(parent ? {parentBrand: parent} : {}),
          } as any).commit()
          if (slug) taken.add(slug)
          made.push(id)
          await reload().catch(() => {})
        } catch {
          failed.push(`${b.name} (it did not upload)`)
          tell()
        }
        setGoing((g) => g.filter((x) => x.key !== b.key))
      }
      if (made.length) push(after(madeStep(client, made)))
      adding.current--
      reloadAssets().catch(() => {})
    })
  }
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => { if (adding.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [])
  const picker = useRef<HTMLInputElement>(null)
  const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes('Files')

  /* the piece as a whole */
  const away = async (done: string, go: (id: string) => Promise<unknown>) => {
    const id = openId!
    try {
      if (!(await idle())) throw new Error('not saved')
      const why = published ? await heldBy(client, id) : null
      if (why) { say(`Not ${done}: ${why}`); return }
      await go(id)
      await reload()
    } catch { say(`Not ${done}: no connection`) }
  }
  const copy = () => {
    void idle().then(async (ok) => {
      if (!ok) throw new Error('not saved')
      const id = await copyPage(client, doc!)
      push(after(madeStep(client, [id])))
      await reload()
      setOpenId(id)
    }).catch(() => say('Not duplicated: no connection'))
  }

  const toPublish = shown.filter(differs).map((i) => i.id)
  const publishMany = async () => {
    setPublishing(true)
    try {
      const not = await publishAll(client, toPublish)
      if (not.length) say(`Not published: ${not.join('; ')}`)
    } catch { say('Not published: no connection') }
    await reload().catch(() => {})
    setPublishing(false)
  }
  const publishButton = view !== 'alt' && openId && doc
    ? <PublishButton key={openId} id={openId} type={doc._type} check={() => publishProblem(client, doc)} problem={problem} hasDraft={hasDraft} idle={idle} onBlocked={() => setBlocked(true)} />
    : <RButton variant="primary" data-publish disabled={!toPublish.length || publishing} busy={publishing} onClick={() => { void publishMany() }}>{toPublish.length ? `Publish ${toPublish.length}` : 'Publish'}</RButton>

  const choices = (
    <Group>
      {([['pieces', 'Pieces'], ['sketches', 'Sketches'], ['alt', assets ? `Needs alt text ${missing.length}` : 'Needs alt text']] as const).map(([v, label]) => (
        <RButton key={v} data-view={v} aria-pressed={view === v} style={{minHeight: 44, ...(phone && {padding: '0 10px'})}} onClick={() => choose(v)}>{label}</RButton>
      ))}
    </Group>
  )
  const filters = <>
    <select data-project-filter data-rfocus aria-label="Project" value={project} onChange={(e) => { fresh(); setProject(e.target.value) }} style={{...BOX, flex: rows ? '1 1 140px' : '0 1 280px'}}>
      <option value="">All projects</option>
      {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      <option value="none">No project</option>
    </select>
    <input data-search data-rfocus type="search" aria-label="Search" placeholder="Search" value={query} onChange={(e) => { fresh(); setQuery(e.target.value) }} style={{...BOX, flex: rows ? '1 1 140px' : '0 1 220px', width: rows ? 0 : 220, appearance: 'none'}} />
  </>

  const assetNow = asset ? byId.get(asset) : null
  const others = items.filter((i) => i.id !== openId && !isSketch(i.d)).filter((i) => {
    const seen = new Set<string>()
    for (let x: string | undefined = i.id; x && !seen.has(x); x = current(x)?.parentBrand?._ref) { if (x === openId) return false; seen.add(x) }
    return true
  }).map((i) => ({_id: i.id, title: i.d.title, brand: nameOfProject(i.id), ref: pictureOf(i.d).ref}))
  const picture = (ref: string, w: number) => cdnSrc(ref, projectId as string, dataset as string, w)
  const panelOpen = view === 'alt' ? !!assetNow : !!doc

  return (
    <div data-pieces-tool style={{isolation: 'isolate', display: 'flex', flexDirection: 'column', height: '100%', background: COLOR.white, position: 'relative'}}>
      <style>{R_CSS}</style>
      <ToolBar name={rows ? 'Pieces' : '' /* the first choice says it */} middle={rows ? undefined : <><div style={{flex: 'none', marginLeft: -10}}>{choices}</div>{filters}</>} history={history} actions={publishButton} />
      {rows && (
        <div data-filter-row style={{flex: 'none', display: 'flex', flexWrap: 'wrap', gap: 8, padding: '4px 16px 8px', borderBottom: `1px solid ${NAVY}`}}>
          <div style={{flex: '1 0 100%', display: 'flex', flexWrap: 'wrap', marginLeft: -10 /* the first word on the name's edge */}}>{choices}</div>
          {filters}
        </div>
      )}
      {error && <div data-not-saved role="alert" style={{flex: 'none', padding: '6px 16px', background: ALERT, color: COLOR.white, font: `700 14px/20px ${FONT.head}`, overflowWrap: 'anywhere'}}>{error}</div>}
      <div data-wall-area style={{position: 'relative', flex: '1 1 0', minHeight: 0, overflow: 'hidden'}}
        onDragOver={(e) => { if (!hasFiles(e)) return; e.preventDefault(); if (view !== 'alt') setDragging(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}
        onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setDragging(false); add([...e.dataTransfer.files]) }}>
        <Wall cells={wall ? cells : []} going={going.filter((g) => g.sketch === (view === 'sketches') && view !== 'alt')} open={open} onOpen={openCell} onPlus={view === 'alt' || !wall ? undefined : () => picker.current?.click()}
          limit={limit} onMore={() => setLimit((n) => n + STEP)} projectId={projectId as string} dataset={dataset as string} narrow={phone} room={!phone && panelOpen ? 360 : 0}
          empty={view === 'alt' && assets && !missing.length ? <p style={{margin: 0, padding: 12, font: `400 15px/22px ${FONT.body}`, color: INK}}>Every picture in use has alt text</p> : null} />
        {dragging && <div data-dropping style={{position: 'absolute', inset: 0, border: `4px solid ${NAVY}`, pointerEvents: 'none', zIndex: 70}} />}
        {view !== 'alt' && doc && openId && (
          <PiecePanel key={openId} doc={doc} published={published} projects={projects} others={others} parentName={parentName(doc) || 'Another piece'} picture={picture} alt={shot ? altOf(shot) : ''} bad={blocked ? problem : null} phone={phone}
            onWrite={(change) => edit(openId, write, change)} onAlt={describe} onPicture={() => setChoosing({id: openId, write})} onChoose={(field) => setChoosing({id: openId, write, field})}
            onParent={(id) => edit(openId, write, {parentBrand: id ? refTo(id) : undefined})}
            onClose={close} onEdit={() => (router as any).navigateIntent('edit', {id: openId, type: 'caseStudy'})}
            onCopy={copy}
            onTakeOff={published ? () => { void away('unpublished', (id) => takeOff(client, id)) } : undefined}
            onDelete={() => { void away('deleted', async (id) => { push(after(await deletePage(client, id))); close() }) }} />
        )}
        {view === 'alt' && assetNow && (
          <AssetPanel key={assetNow._id} id={assetNow._id} src={picture(assetNow._id, 720)} name={readableName(assetNow)} alt={altOf(assetNow._id)} used={usersOf(assetNow).map((u) => u.title).filter(Boolean)} phone={phone}
            onAlt={describe} onNext={() => { const i = cells.findIndex((c) => c.key === asset); openCell(cells[i + 1]?.key ?? null) }} onClose={close} />
        )}
        {choosing && <Pictures phone={phone} onClose={() => setChoosing(null)} onPick={(assetId) => edit(choosing.id, choosing.write, (d) => {
          const field = choosing.field ?? pictureOf(d).field
          return {[field]: newPicture(assetId, d[field])}
        })} />}
      </div>
      <input ref={picker} data-add-files type="file" accept="image/*" multiple style={{display: 'none'}} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; add(files) }} />
    </div>
  )
}

export const piecesTool = {
  name: 'pieces',
  title: 'Pieces',
  component: PiecesTool,
}
