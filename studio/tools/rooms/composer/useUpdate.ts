/*
  One update, read and written: its fields as they stand on screen, saving them one after another, Undo and Redo, and the
  things outside the fields that apply at once (stage, video, quote, mood board picks).
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useSteps, useUndoKeys} from '../../undo'
import {useRetry} from '../retry'
import {defaultOrder, parseBlocks} from '../../../../src/lib/rooms/deck/blocks'
import type {View} from '../../../../src/lib/rooms/deck/fromView'
import {COPY} from '../ui/copy'
import {keptOver, movedOn, toRow, unsaved, waiting, type Fields} from '../keptChanges'
import type {Pick} from '../MoodBoardPicker'
import type {Env, Full, Setup, UpdateRow} from './types'

export type Update = ReturnType<typeof useUpdate>

export function useUpdate({env, roomId, updateId, clientState}: {env: Env; roomId: number; updateId: number; clientState?: string}) {
  const {api, sure, onFail} = env
  const [full, setFull] = useState<Full | null>(null)
  const [upd, setUpd] = useState<UpdateRow | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [d, setD] = useState<Fields | null>(null)
  const dRef = useRef<Fields | null>(null)
  const [tpl, setTpl] = useState<string | null>(null)
  const [saved, setSaved] = useState<Record<string, string[]>>({})
  const [setups, setSetups] = useState<Setup[]>([])
  const [busy, setBusy] = useState('')
  const [dirty, setDirty] = useState(false)
  // Undo and Redo: every change to this update, while it is open. What they cannot bring back asks first
  const {steps, remember, clear, undo, redo, canUndo, canRedo} = useSteps(() => (upd && dRef.current ? {...upd, ...dRef.current, board_json: JSON.stringify(picksNow())} : null), (step) => {
    if (!upd) return
    if (Object.keys(step).some((k) => !(k in dRef.current!))) return void patchRow(step, false)
    void commit(step, false)
    // a sent update back as the client has it: nothing is waiting to be sent
    if (steps.current.undo.length === asSent.current) { waiting.delete(upd.id); setDirty(false) }
  })
  useUndoKeys(undo, redo)
  /** how many steps deep a sent update is what the client has (-1: changes from an earlier visit are waiting) */
  const asSent = useRef(0)
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const roomUrl = `/rooms/${roomId}`
  const fields = (u: UpdateRow, room: Record<string, any>): Fields => {
    const base: Fields = {
      blocks: parseBlocks(u.blocks_json) ?? parseBlocks(room.order_json) ?? defaultOrder(room.status === 'closed' ? 'closed' : 'active'),
      words: u.words ?? '',
      next: u.next ?? '',
      dateLabel: u.date_label ?? '',
      layout: null,
      setSource: u.set_source === 'board' ? 'board' : 'items',
      settings: {},
    }
    try { const st = u.settings_json ? JSON.parse(u.settings_json) : {}; if (st && typeof st === 'object') base.settings = st } catch { /* the room's look */ }
    try {
      base.layout = u.layout_json && u.layout_json !== '{}' ? JSON.parse(u.layout_json) : null
    } catch { /* an unreadable layout deals afresh */ }
    return {...base, ...keptOver(u)}
  }

  const loadView = useCallback(async () => setView(await api<View>(`${roomUrl}/preview?update=${updateId}`)), [api, roomUrl, updateId])
  const loadFull = useCallback(async () => setFull(await api<Full>(roomUrl)), [api, roomUrl])

  /** Saves what is unsaved in this draft, one save after another: an Undo pressed quickly must not arrive before the change it takes back. */
  const save = useCallback(() => {
    const mine = saving.current.then(async () => {
      const left = unsaved.get(updateId)
      if (!left) return
      unsaved.sending(updateId, left)
      const row = await api<UpdateRow>(`/updates/${updateId}`, {method: 'PATCH', json: toRow(left)})
      setUpd((was) => (was ? {...row, board_json: was.board_json} : row)) // words never change the board; an older answer must not undo a pick
      board.current.row = row
      unsaved.saved(updateId, left, row)
    })
    saving.current = mine.catch(() => {})
    return mine
  }, [api, updateId])
  /** Send delivers what is saved, so what is on the screen is saved first. If it cannot be, nothing goes. */
  const sendDraft = async () => { await saveFirst(); return api<UpdateRow>(`/updates/${updateId}/publish`, {method: 'POST', json: {}}) }
  const saveFirst = () => save().catch((e) => { if (e instanceof Error) e.message = `${COPY.common.notSent} ${e.message}`; throw e })
  const [tries, setTries] = useState(0)
  useRetry(() => { if (!full) setTries((n) => n + 1); else save().catch(onFail) })

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const [f, ups, tpls] = await Promise.all([api<Full>(roomUrl), api<UpdateRow[]>(`${roomUrl}/updates`), api<{id: number; name: string}[]>('/templates')])
        const u = ups.find((x) => x.id === updateId)
        if (!u) throw new Error('No such update.')
        const name = tpls.find((t) => t.id === f.room.template_id)?.name ?? null
        const [v, sg, su] = await Promise.all([
          api<View>(`${roomUrl}/preview?update=${updateId}`),
          name ? api<Record<string, string[]>>(`/templates/${encodeURIComponent(name)}/suggestions`) : Promise.resolve({}),
          name ? api<Setup[]>(`/templates/${encodeURIComponent(name)}/setups`) : Promise.resolve([]),
        ])
        if (!live) return
        const init = fields(u, f.room)
        dRef.current = init
        setFull(f); setUpd(u); setView(v); setD(init); setTpl(name); setSaved(sg); setSetups(su)
        const held = u.status === 'published' && waiting.has(u.id)
        asSent.current = held ? -1 : 0
        setDirty(held)
        await save()
      } catch (e) { onFail(e) }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateId, tries])

  /*
    The same update may be open on the phone and the computer. Coming back to this screen reads it again, so typing
    goes on from what is saved now and not over it. Undo starts afresh then: its steps would put the old values back.
  */
  const catchUp = useRef(async () => {})
  catchUp.current = async () => {
    if (!dRef.current || document.visibilityState !== 'visible') return
    await saving.current
    const before = dRef.current
    const [f, ups] = await Promise.all([api<Full>(roomUrl), api<UpdateRow[]>(`${roomUrl}/updates`)])
    const row = ups.find((x) => x.id === updateId)
    // something changed here while reading: what is on the screen stands
    if (!row || dRef.current !== before || !movedOn(row, board.current.row!)) return
    const next = fields(row, f.room)
    dRef.current = next
    board.current.row = row
    setFull(f); setUpd(row); setD(next)
    clear()
    const held = row.status === 'published' && waiting.has(row.id)
    asSent.current = held ? -1 : 0
    setDirty(held)
    await loadView()
    await save()
  }
  useEffect(() => {
    const back = () => { catchUp.current().catch(() => {}) } // offline on return: the next return tries again
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back) }
  }, [])

  const shownState = useRef(clientState)
  useEffect(() => {
    if (shownState.current === clientState) return
    shownState.current = clientState
    loadView().catch(onFail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientState])

  /** Change fields: a draft saves now; a published update holds the change until "Publish changes". */
  const commit = useCallback(async (patch: Partial<Fields>, keep = true) => {
    if (!upd) return
    if (keep) {
      if (steps.current.undo.length < asSent.current) asSent.current = -1
      remember(Object.fromEntries(Object.keys(patch).map((k) => [k, dRef.current![k as keyof Fields]])))
    }
    const next = {...dRef.current!, ...patch}
    dRef.current = next
    setD(next)
    if (upd.status === 'published') {
      waiting.add(upd.id, patch, board.current.row ?? upd)
      setDirty(true)
      return
    }
    unsaved.add(upd.id, patch, board.current.row ?? upd)
    setBusy('Saving')
    try {
      await save()
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [onFail, remember, save, steps, upd])

  /** Reads the room again. Where reads overlap, only the newest one is shown, and each waits for it. */
  const reads = useRef<{n: number; last: Promise<void>}>({n: 0, last: Promise.resolve()})
  const reload = useCallback((): Promise<void> => {
    const n = ++reads.current.n
    const mine: Promise<void> = Promise.all([api<Full>(roomUrl), api<View>(`${roomUrl}/preview?update=${updateId}`), api<UpdateRow[]>(`${roomUrl}/updates`)]).then(([f, v, l]) => {
      if (n !== reads.current.n) return reads.current.last
      setFull(f); setView(v); setUpd(l.find((x) => x.id === updateId) ?? null)
    })
    reads.current.last = mine
    return mine
  }, [api, roomUrl, updateId])

  /** A change to something outside the update's own fields (which sketches, which questions): it applies at once. */
  const liveChange = useCallback(async (status = 'published') => status !== 'published' || sure('This update is already in the client’s room. This change shows to them at once. Go ahead?', 'Change it now'), [sure])
  const direct = useCallback(async (fn: () => Promise<unknown>) => {
    if (!(await liveChange(upd?.status))) return
    setBusy('Saving')
    try {
      await fn()
      await reload()
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [liveChange, onFail, reload, upd])

  /*
    Mood board picks. What is picked is shown at once and each change is made to the picks as they are by then, never to
    what was on the screen when it began: saves go one after another, so quick taps and an upload finishing all count.
  */
  const board = useRef<{wanted: Pick[] | null; waiting: number; saving: Promise<unknown>; row: UpdateRow | null; gone: boolean}>({wanted: null, waiting: 0, saving: Promise.resolve(), row: null, gone: false})
  board.current.row = upd
  const [wanted, setWanted] = useState<Pick[] | null>(null)
  useEffect(() => { board.current.gone = false; return () => { board.current.gone = true } }, [])
  const savedPicks = (row: UpdateRow | null | undefined): Pick[] => { try { return JSON.parse(row?.board_json || '[]') } catch { return [] } } // unreadable: nothing picked
  const picksNow = () => board.current.wanted ?? savedPicks(board.current.row)
  const saveBoard = async (next: Pick[]) => {
    const b = board.current
    b.wanted = next; b.waiting++
    setWanted(next)
    setBusy('Saving')
    const mine = b.saving.then(() => api(`/updates/${updateId}`, {method: 'PATCH', json: {board_json: JSON.stringify(next)}}))
    b.saving = mine.catch(() => {})
    try {
      await mine
      await reload()
    } catch (e) { onFail(e) } finally {
      if (!--b.waiting) { b.wanted = null; setWanted(null); setBusy('') }
    }
  }
  const changePicks = async (change: (cur: Pick[]) => Pick[]) => {
    if (board.current.row?.status === 'published' && !(await liveChange())) return
    // pictures that finished after this update was left: go by what is saved now, not by what was on the screen then
    if (board.current.gone) board.current.row = (await api<UpdateRow[]>(`${roomUrl}/updates`)).find((x) => x.id === updateId) ?? board.current.row
    const before = picksNow()
    const next = change(before)
    if (board.current.row?.status === 'draft') remember({board_json: JSON.stringify(before)})
    await saveBoard(next)
  }

  /** the update's stage, video, quote and mood board. In a sent update these show to the client at once (it asks), so Undo does not reach them */
  const patchRow = (json: Record<string, unknown>, keep = true) => {
    // Undo or Redo of a pick: in turn with the picks still being saved
    if (typeof json.board_json === 'string') return liveChange(board.current.row?.status).then((ok) => (ok ? saveBoard(JSON.parse(json.board_json as string)) : undefined))
    const before = upd && Object.fromEntries(Object.keys(json).map((k) => [k, upd[k] ?? (k === 'board_json' ? '[]' : null)]))
    return direct(async () => {
      await api(`/updates/${updateId}`, {method: 'PATCH', json})
      if (keep && before && upd?.status === 'draft') remember(before)
    })
  }

  const liveOk = () => sure('This update is already with the client. This change shows to them at once. Go ahead?', 'Change it now')
  return {
    full, setFull, upd, setUpd, view, d, dRef, tpl, saved, setSaved, setups, setSetups, busy, setBusy, dirty, setDirty,
    roomUrl, loadFull, reload, commit, patchRow, direct, saveFirst, sendDraft, liveOk,
    steps, asSent, remember, undo, redo, canUndo, canRedo,
    wanted, savedPicks, changePicks,
  }
}
