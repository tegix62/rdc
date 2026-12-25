/*
  The open document, as the builder sees it: its draft if it has one, else the published copy.
  Reading writes nothing. A change is one transaction on the draft (created from the published copy if there is none);
  saving.ts writes them one at a time, tries again what fails, and holds them after the page is left. What is read is
  always shown with the changes still waiting on top, so a slow save never puts old words back.
  A change belongs to the document it was made on: one that ends after another page is open (a picture uploading) is
  given as a function of the document, and goes to its own.
  Pages with a file of their own (About, Home, Contact), until first changed here, are shown as the blocks they become (lib/builder/fixedPage.ts, lib/homeBlocks.ts): `turned` holds
  those fields, written with the first change to its blocks and not with its title or address.
  Undo and Redo last for the visit to Studio: leaving a page keeps its steps (`kept`), and coming back gives them again.
  A page changed somewhere else drops them, there or here: an old step would overwrite that change.
  `unsaved` is a page a plus has just opened (newPage.ts): nowhere in the dataset until its first change.
*/
import {useCallback, useEffect, useReducer, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {CONTACT_PAGE, pageAsBlocks} from '../../../src/lib/builder/fixedPage'
import {homeAsBlocks, homeIsBlocks, isHome} from '../../../src/lib/homeBlocks'
import {useSteps, type Step, type Steps} from '../undo'
import {AGAIN, anyFailed, lineSaid, listen, save, saveNow, savedCount, say, waiting, withWaiting} from './saving'

export type PageDoc = Record<string, any> & {_id: string; _type: string}

type Kept = Steps & {was: string}
type Fields = Record<string, any>
/** What a change writes, or a function of the document giving it (null: nothing to change). */
export type Change = Fields | ((doc: PageDoc) => Fields | null)
const idOf = (d: PageDoc | null) => d?._id.replace(/^drafts\./, '')
const READ = `*[_id in [$d, $p]]`
const kept = new Map<string, Kept>()

/* the page's own fields as one string, whatever order its keys come in */
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
export const contentOf = (d: PageDoc) => JSON.stringify(sorted(Object.fromEntries(Object.entries(d)
  .filter(([k]) => !k.startsWith('_') && k !== 'orderRank' /* its place in the list has steps of its own */))))

/* A page with a file of its own (Home, About, Blog, Contact, Privacy, Image License) before its first change here: the fields it becomes. Home was drawn from Site Settings: they are read
   with it, and if they cannot be, Home does not open half filled. */
async function asBlocks(client: any, d: PageDoc | null): Promise<Fields | null> {
  if (!isHome(d) || homeIsBlocks(d!.sections)) {
    const form = d?.slug?.current === 'contact' ? await client.fetch(`*[_id == "contactForm"][0]{heading, intro}`) : null
    return pageAsBlocks(d, form)
  }
  const from = await client.fetch(`{"settings": *[_type == "siteSettings" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))][0], "projects": *[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{_id, title, client}}`)
  return homeAsBlocks(d, from?.settings, from?.projects ?? [])
}

export function usePageDoc(id: string | null, unsaved: PageDoc | null = null) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [doc, setDoc] = useState<PageDoc | null>(null)
  const [hasDraft, setHasDraft] = useState(false)
  const [published, setPublished] = useState(false)
  const latest = useRef<PageDoc | null>(null)
  const turned = useRef<{doc: PageDoc; fields: Record<string, any>} | null>(null)
  const writing = useRef<(step: Step) => void>(() => {})
  const {steps, set: setSteps, clear, remember: keep, undo, redo, canUndo, canRedo} = useSteps(() => latest.current, (step) => writing.current(step))
  const [lost, setLost] = useState(false) // the page could not be read
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => listen(redraw), [])
  const changes = useRef(0) // how many made here
  const fresh = useRef(unsaved)
  fresh.current = id === CONTACT_PAGE._id ? CONTACT_PAGE : unsaved // Contact is always there to open

  useEffect(() => {
    latest.current = null
    clear()
    setDoc(null); setHasDraft(false); setPublished(false); setLost(false)
    if (!id) return
    let live = true
    const any = () => steps.current.undo.length + steps.current.redo.length > 0
    let back = kept.get(id)
    kept.delete(id)
    let again: ReturnType<typeof setTimeout> | undefined
    let turn = 0
    const read = async (): Promise<void> => {
      const mine = ++turn
      const before = savedCount(id)
      const rows: any[] = await client.fetch(READ, {d: `drafts.${id}`, p: id})
      const draft = rows.find((r) => r._id === `drafts.${id}`)
      const d: PageDoc | null = withWaiting(id, draft ?? rows.find((r) => r._id === id) ?? (fresh.current?._id === id ? fresh.current : null))
      const fields = await asBlocks(client, d)
      if (!live || mine !== turn) return // a later read answers
      if (savedCount(id) !== before || changes.current !== seen) { seen = changes.current; return read() } // changed here while it was read
      const next = d && fields ? {...d, ...fields} : d
      const was = latest.current
      turned.current = d && fields ? {doc: d, fields} : null
      if (was && next && any() && contentOf(was) !== contentOf(next)) clear()
      latest.current = next
      setLost(false)
      setDoc(next); setHasDraft(!!draft || waiting(id)); setPublished(rows.some((r) => r._id === id))
      if (back && next && !any() && contentOf(next) === back.was) setSteps({undo: back.undo, redo: back.redo})
      back = undefined
    }
    let seen = changes.current
    const load = () => {
      clearTimeout(again)
      seen = changes.current
      read().catch(() => { if (live) { if (!latest.current) setLost(true); again = setTimeout(load, AGAIN) } })
    }
    load()
    /* back at this tab after a while (or a sleep): what changed elsewhere meanwhile */
    const seenAgain = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', seenAgain)
    const sub = (client as any).listen?.(`*[_id in ["drafts.${id}", "${id}"]]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.({next: () => { load() }, error: () => { /* it is read again when the tab is looked at */ }})
    return () => {
      live = false; clearTimeout(again); document.removeEventListener('visibilitychange', seenAgain); sub?.unsubscribe?.()
      if (back) kept.set(id, back) // left before it had loaded
      else if (latest.current && any()) kept.set(id, {...steps.current, was: contentOf(latest.current)})
    }
  }, [client, id, clear, setSteps, steps])

  /* Write fields to the draft: one transaction. `before` is what Undo puts back. */
  const write = useCallback((change: Change, before?: Fields, remember = true): Promise<unknown> => {
    const cur = latest.current
    if (!id) return Promise.resolve()
    const split = (fields: Fields) => ({set: Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)), unset: Object.keys(fields).filter((k) => fields[k] === undefined)})
    const bodyOf = ({_rev, _createdAt, _updatedAt, ...body}: any) => body
    if (!cur || idOf(cur) !== id) {
      /* its page was left: read it, and change it there */
      return Promise.resolve(client.fetch(READ, {d: `drafts.${id}`, p: id})).then(async (rows: any[]) => {
        const d = withWaiting(id, rows.find((r) => r._id === `drafts.${id}`) ?? rows.find((r) => r._id === id) ?? null)
        const turn = await asBlocks(client, d)
        const wanted = d && (typeof change === 'function' ? change({...d, ...turn}) : change)
        if (!wanted) throw new Error('nothing to change')
        const fields = turn && 'sections' in wanted ? {...turn, ...wanted} : wanted
        return save(client, id, {body: bodyOf(d), ...split(fields)})
      }).catch(() => say('A change to the page you left was not saved'))
    }
    const wanted = typeof change === 'function' ? change(cur) : change
    if (!wanted) return Promise.resolve()
    const turn = turned.current
    const blocks = !!turn && ('sections' in wanted || 'layoutSpec' in wanted)
    const fields = blocks ? {...turn!.fields, ...wanted} : wanted
    if (blocks) turned.current = null
    const prev = before ?? Object.fromEntries(Object.keys(wanted).map((k) => [k, cur[k]]))
    if (remember) keep(prev)
    const next = {...cur, ...fields, _id: `drafts.${id}`} as PageDoc
    latest.current = next
    changes.current++
    setDoc(next); setHasDraft(true)
    return save(client, id, {body: bodyOf(turn ? turn.doc : cur), ...split(fields)})
  }, [client, id, keep])
  writing.current = (step) => void write(step, undefined, false)

  /** Resolves when every change made so far has been written: false if one could not be. */
  const idle = useCallback(() => (id ? saveNow(id) : Promise.resolve(true)), [id])
  /* never the page before, in the moment after another is opened */
  const shown = doc && idOf(doc) === id ? doc : null
  const error = anyFailed() ? 'Not saved yet. Trying again' : lost ? 'This page did not open. Trying again' : lineSaid()
  return {doc: shown, hasDraft, published, write, undo, canUndo, redo, canRedo, error, idle}
}
