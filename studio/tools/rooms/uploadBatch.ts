/*
  Uploading a batch of sketches so that an interruption costs nothing (spec 2026-12-16 rooms UX, section 8).
  Phase 1: the small watermarked copy goes up first and puts the sketch in the room, numbered. Phase 2: the full
  original follows, one at a time. Numbers are reserved for the whole batch up front and each file carries a key,
  so a retry never makes a duplicate and a failed file never stops the others. Calling it again with the same
  keys (and the `reserved` numbers it returned) finishes only what is missing.
  The screens, the device queue and the wake lock are slice 6; this file knows nothing about them.
*/
import type {Env} from './Composer'

/** Filename order, numbers as numbers: s2 before s10. */
export const byName = (files: Iterable<File>) => [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}))

export type BatchFile = {file: File; key: string}
export type Prepared = {client: File; width: number; height: number}
export type BatchState = 'waiting' | 'copy' | 'original' | 'done' | 'failed'
export type BatchRow = {name: string; key: string; state: BatchState; id?: number; number?: number; originalSaved: boolean; error?: string}
type Opts = {
  api: Env['api']
  roomId: number
  phaseId: number
  kind: 'sketch' | 'image'
  updateId?: number
  prepare: (f: File) => Promise<Prepared>
  /** tries per request, default 3 */
  retries?: number
  /** backoff between tries: 1000 * 2^try ms by default */
  sleep?: (ms: number) => Promise<void>
  /** numbers an earlier call reserved, by key: reused instead of reserving again */
  reserved?: Record<string, number>
  /** asked between requests: true stops the batch cleanly (Pause, page hidden); unstarted rows stay waiting */
  shouldStop?: () => boolean
  /** called once the numbers are reserved, so a device queue can keep them */
  onReserved?: (reserved: Record<string, number>) => void
  onRow: (row: BatchRow, all: BatchRow[]) => void
}
export type BatchResult = {rows: BatchRow[]; copiesIn: number; originalsIn: number; failed: BatchRow[]; reserved: Record<string, number>; stopped: boolean}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function uploadBatch(files: BatchFile[], opts: Opts): Promise<BatchResult> {
  const {api, roomId} = opts
  const tries = Math.max(1, opts.retries ?? 3)
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const list = [...files].sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, {numeric: true}))
  const rows: BatchRow[] = list.map((f) => ({name: f.file.name, key: f.key, state: 'waiting', originalSaved: false}))
  const emit = (i: number, patch: Partial<BatchRow>) => { Object.assign(rows[i], patch); opts.onRow({...rows[i]}, rows.map((r) => ({...r}))) }
  const attempt = async <T,>(fn: () => Promise<T>): Promise<T> => {
    let last: unknown
    for (let t = 0; t < tries; t++) {
      try { return await fn() } catch (e) { last = e; if (t < tries - 1) await sleep(1000 * 2 ** t) }
    }
    throw last
  }
  rows.forEach((_, i) => emit(i, {}))

  // numbers for the files that have none yet, handed out in filename order
  const reserved: Record<string, number> = {...(opts.reserved ?? {})}
  const need = list.filter((f) => reserved[f.key] == null)
  if (need.length) {
    try {
      const {numbers} = await attempt(() => api<{numbers: number[]}>(`/rooms/${roomId}/numbers`, {method: 'POST', json: {kind: opts.kind, count: need.length}}))
      need.forEach((f, i) => { reserved[f.key] = numbers[i] })
    } catch (e) {
      rows.forEach((_, i) => emit(i, {state: 'failed', error: message(e)}))
      return {rows, copiesIn: 0, originalsIn: 0, failed: [...rows], reserved, stopped: false}
    }
  }

  opts.onReserved?.({...reserved})
  const stop = () => !!opts.shouldStop?.()
  let stopped = false
  // phase 1: the small copies, in filename order
  for (let i = 0; i < list.length; i++) {
    if (stop()) { stopped = true; break }
    emit(i, {state: 'copy', error: undefined})
    try {
      const it = await attempt(async () => {
        const p = await opts.prepare(list[i].file)
        const form = new FormData()
        form.set('phaseId', String(opts.phaseId)); form.set('kind', opts.kind); form.set('uploadKey', list[i].key)
        form.set('number', String(reserved[list[i].key])); form.set('originalLater', '1')
        form.set('client', p.client); form.set('width', String(p.width)); form.set('height', String(p.height))
        if (opts.updateId != null) form.set('updateId', String(opts.updateId))
        return api<{id: number; number: number; originalSaved?: boolean}>(`/rooms/${roomId}/items`, {method: 'POST', body: form})
      })
      emit(i, {id: it.id, number: it.number, originalSaved: it.originalSaved === true})
    } catch (e) {
      emit(i, {state: 'failed', error: message(e)})
    }
  }

  // phase 2: the originals, one at a time, for the sketches that are in the room
  for (let i = 0; i < list.length && !stopped; i++) {
    if (stop()) { stopped = true; break }
    const row = rows[i]
    if (row.id == null) continue
    if (row.originalSaved) { emit(i, {state: 'done'}); continue }
    emit(i, {state: 'original'})
    try {
      await attempt(async () => {
        const form = new FormData()
        form.set('original', list[i].file)
        await api(`/items/${row.id}/original`, {method: 'POST', body: form})
      })
      emit(i, {state: 'done', originalSaved: true})
    } catch (e) {
      emit(i, {state: 'failed', error: message(e)})
    }
  }
  const failed = rows.filter((r) => r.state === 'failed')
  return {rows, copiesIn: rows.filter((r) => r.id != null).length, originalsIn: rows.filter((r) => r.originalSaved).length, failed, reserved, stopped}
}
