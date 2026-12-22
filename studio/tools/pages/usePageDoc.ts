/*
  The open document, as the builder sees it: its draft if it has one, else the published copy.
  Reading writes nothing. A change is one transaction on the draft (created from the published copy if there is none),
  and only one is in flight at a time. The sections before each change are kept for Undo.
  About, until it is first changed here, is shown as the blocks it becomes (lib/builder/fixedPage.ts): `turned` holds
  those fields, written with the first change to its blocks and not with its title or address.
  Undo and Redo last for the visit to Studio: leaving a page keeps its steps (`kept`), and coming back gives them again
  unless the page was changed somewhere else meanwhile, when an old step would overwrite that change.
  `unsaved` is a page a plus has just opened (newPage.ts): nowhere in the dataset until its first change.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {aboutAsBlocks} from '../../../src/lib/builder/fixedPage'

export type PageDoc = Record<string, any> & {_id: string; _type: string}

type Steps = Record<string, any>[]
type Kept = {undo: Steps; redo: Steps; was: string; busy: Promise<unknown>}
const kept = new Map<string, Kept>()

/* the page's own fields as one string, whatever order its keys come in */
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
const contentOf = (d: PageDoc) => JSON.stringify(sorted(Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('_')))))

export function usePageDoc(id: string | null, unsaved: PageDoc | null = null) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [doc, setDoc] = useState<PageDoc | null>(null)
  const [hasDraft, setHasDraft] = useState(false)
  const [undo, setUndo] = useState<Record<string, any>[]>([])
  const undoStack = useRef<Record<string, any>[]>([])
  const redoStack = useRef<Record<string, any>[]>([]) // what Undo took back, until something new is done
  const [redoCount, setRedoCount] = useState(0)
  const busy = useRef<Promise<unknown>>(Promise.resolve())
  const latest = useRef<PageDoc | null>(null)
  const turned = useRef<{doc: PageDoc; fields: Record<string, any>} | null>(null)
  const [error, setError] = useState('')
  const fresh = useRef(unsaved)
  fresh.current = unsaved

  useEffect(() => {
    latest.current = null
    undoStack.current = []; redoStack.current = []; setRedoCount(0)
    setDoc(null); setUndo([]); setHasDraft(false)
    if (!id) return
    let live = true
    let back = kept.get(id)
    kept.delete(id)
    /* the first read waits for changes still being written when the page was left */
    const load = () => Promise.resolve(back?.busy).then(() => client.fetch(`*[_id in [$d, $p]]`, {d: `drafts.${id}`, p: id})).then((rows: any[]) => {
      if (!live) return
      const draft = rows.find((r) => r._id === `drafts.${id}`)
      const d = draft ?? rows.find((r) => r._id === id) ?? (fresh.current?._id === id ? fresh.current : null)
      const fields = aboutAsBlocks(d)
      turned.current = d && fields ? {doc: d, fields} : null
      latest.current = d && fields ? {...d, ...fields} : d
      setDoc(latest.current); setHasDraft(!!draft)
      if (back && latest.current && !undoStack.current.length && !redoStack.current.length && contentOf(latest.current) === back.was) {
        undoStack.current = back.undo; redoStack.current = back.redo; setUndo(back.undo); setRedoCount(back.redo.length)
      }
      back = undefined
    }).catch(() => {})
    load()
    const sub = (client as any).listen?.(`*[_id in ["drafts.${id}", "${id}"]]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.(() => { load() })
    return () => {
      live = false; sub?.unsubscribe?.()
      if (back) kept.set(id, back) // left before it had loaded
      else if (latest.current && (undoStack.current.length || redoStack.current.length)) kept.set(id, {undo: undoStack.current, redo: redoStack.current, was: contentOf(latest.current), busy: busy.current})
    }
  }, [client, id])

  /* Write fields to the draft: one transaction. `before` is what Undo puts back. */
  const write = useCallback((change: Record<string, any>, before?: Record<string, any>, remember = true) => {
    const cur = latest.current
    if (!id || !cur) return Promise.resolve()
    const turn = turned.current
    const blocks = !!turn && ('sections' in change || 'layoutSpec' in change)
    const fields = blocks ? {...turn!.fields, ...change} : change
    if (blocks) turned.current = null
    const prev = before ?? Object.fromEntries(Object.keys(change).map((k) => [k, cur[k]]))
    if (remember) { undoStack.current = [...undoStack.current, prev]; setUndo(undoStack.current); redoStack.current = []; setRedoCount(0) }
    const next = {...cur, ...fields, _id: `drafts.${id}`}
    latest.current = next as PageDoc
    setDoc(next as PageDoc); setHasDraft(true)
    const run = async () => {
      const draftId = `drafts.${id}`
      const unset = Object.keys(fields).filter((k) => fields[k] === undefined)
      const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
      const {_rev, _createdAt, _updatedAt, ...body} = (turn ? turn.doc : cur) as any
      const tx = (client as any).transaction().createIfNotExists({...body, _id: draftId})
      tx.patch(draftId, (p: any) => { let q = p; if (Object.keys(set).length) q = q.set(set); if (unset.length) q = q.unset(unset); return q })
      try { await tx.commit(); setError('') } catch (e: any) { setError(e?.message ?? 'Not saved') }
    }
    busy.current = busy.current.then(run, run)
    return busy.current
  }, [client, id])

  /* Undo puts back the fields the last change replaced, and keeps what they were so Redo can take them again; each is one patch. */
  const undoOnce = useCallback(() => {
    const last = undoStack.current[undoStack.current.length - 1]
    const cur = latest.current
    if (!last || !cur) return
    undoStack.current = undoStack.current.slice(0, -1); setUndo(undoStack.current)
    redoStack.current = [...redoStack.current, Object.fromEntries(Object.keys(last).map((k) => [k, (cur as any)[k]]))]; setRedoCount(redoStack.current.length)
    void write({...last}, undefined, false)
  }, [write])
  const redoOnce = useCallback(() => {
    const next = redoStack.current[redoStack.current.length - 1]
    const cur = latest.current
    if (!next || !cur) return
    redoStack.current = redoStack.current.slice(0, -1); setRedoCount(redoStack.current.length)
    undoStack.current = [...undoStack.current, Object.fromEntries(Object.keys(next).map((k) => [k, (cur as any)[k]]))]; setUndo(undoStack.current)
    void write({...next}, undefined, false)
  }, [write])

  /** Resolves when every change made so far has been written. */
  const idle = useCallback(() => busy.current, [])
  return {doc, hasDraft, write, undo: undoOnce, canUndo: undo.length > 0, redo: redoOnce, canRedo: redoCount > 0, error, idle}
}
