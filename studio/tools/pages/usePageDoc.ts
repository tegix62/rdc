/*
  The open document, as the builder sees it: its draft if it has one, else the published copy.
  Reading writes nothing. A change is one transaction on the draft (created from the published copy if there is none),
  and only one is in flight at a time. The sections before each change are kept for Undo.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'

export type PageDoc = Record<string, any> & {_id: string; _type: string}

export function usePageDoc(id: string | null) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [doc, setDoc] = useState<PageDoc | null>(null)
  const [hasDraft, setHasDraft] = useState(false)
  const [undo, setUndo] = useState<Record<string, any>[]>([])
  const busy = useRef<Promise<unknown>>(Promise.resolve())
  const latest = useRef<PageDoc | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    latest.current = null
    setDoc(null); setUndo([]); setHasDraft(false)
    if (!id) return
    let live = true
    const load = () => Promise.resolve(client.fetch(`*[_id in [$d, $p]]`, {d: `drafts.${id}`, p: id})).then((rows: any[]) => {
      if (!live) return
      const draft = rows.find((r) => r._id === `drafts.${id}`)
      const d = draft ?? rows.find((r) => r._id === id) ?? null
      latest.current = d
      setDoc(d); setHasDraft(!!draft)
    }).catch(() => {})
    load()
    const sub = (client as any).listen?.(`*[_id in ["drafts.${id}", "${id}"]]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.(() => { load() })
    return () => { live = false; sub?.unsubscribe?.() }
  }, [client, id])

  /* Write fields to the draft: one transaction. `before` is what Undo puts back. */
  const write = useCallback((fields: Record<string, any>, before?: Record<string, any>, remember = true) => {
    const cur = latest.current
    if (!id || !cur) return Promise.resolve()
    const prev = before ?? Object.fromEntries(Object.keys(fields).map((k) => [k, cur[k]]))
    if (remember) setUndo((u) => [...u, prev])
    const next = {...cur, ...fields, _id: `drafts.${id}`}
    latest.current = next as PageDoc
    setDoc(next as PageDoc); setHasDraft(true)
    const run = async () => {
      const draftId = `drafts.${id}`
      const unset = Object.keys(fields).filter((k) => fields[k] === undefined)
      const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
      const {_rev, _createdAt, _updatedAt, ...body} = cur as any
      const tx = (client as any).transaction().createIfNotExists({...body, _id: draftId})
      tx.patch(draftId, (p: any) => { let q = p; if (Object.keys(set).length) q = q.set(set); if (unset.length) q = q.unset(unset); return q })
      try { await tx.commit(); setError('') } catch (e: any) { setError(e?.message ?? 'Not saved') }
    }
    busy.current = busy.current.then(run, run)
    return busy.current
  }, [client, id])

  const undoOnce = useCallback(() => {
    setUndo((u) => {
      if (!u.length) return u
      const last = u[u.length - 1]
      const fields = Object.fromEntries(Object.entries(last).map(([k, v]) => [k, v]))
      void write(fields, undefined, false)
      return u.slice(0, -1)
    })
  }, [write])

  /** Resolves when every change made so far has been written. */
  const idle = useCallback(() => busy.current, [])
  return {doc, hasDraft, write, undo: undoOnce, canUndo: undo.length > 0, error, idle}
}
