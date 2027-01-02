/*
  One batch of sketches going up, kept OUTSIDE the screens. The panel only shows it, so another tab, block or update
  takes the panel away and the upload goes on; coming back shows the same one. There is one job per place (an update's
  sketches, or an image being put on its page), so a batch is never run twice.
  It drives uploadBatch (small copy first, original second), keeps the batch on the device until every original is
  saved, holds the screen awake, and pauses by itself when the page is hidden.
*/
import {useEffect, useSyncExternalStore} from 'react'
import type {Rect} from '../../../src/lib/rooms/deck/elements'
import {makeClientVersion} from '../../lib/roomsWatermark'
import type {Env} from './Composer'
import {preflight, type Preflight} from './preflight'
import {loadSeen, memoryStore, newBatchId, safeStore, saveSeen, type QueueRecord, type QueueStore} from './deviceQueue'
import {uploadBatch, type BatchFile, type BatchRow} from './uploadBatch'
import {keepAwake} from './wakeLock'

export type Added = {id: number; number: number}[]
type Verified = {inRoom: number; originals: number; numbers: number[]; checked: boolean}
export type JobState = {
  phase: 'preflight' | 'running' | 'paused' | 'done'
  rows: BatchRow[]
  skip: Set<File>
  held: boolean | null
  durable: boolean | null
  away: boolean
  verified: Verified | null
  source: 'device' | 'memory'
  total: number
}
export type Place = {roomId: number; updateId?: number; slot: 'sketches' | 'image'; /** the Media block they are for, past the first */ into?: string}
/** Where an image drawn on the page goes once its pictures are in. */
export type ImageMeta = {page?: string; rect?: Rect; cell?: boolean; before: number}
type Init = Place & {env: Env; phaseId: number; /** the update the batch belongs to, where a batch left behind says otherwise */ sendTo?: number; disclaimer: string; files: File[]; /** no watermark: work picked from the site, unless asked */ plain?: boolean; resume?: QueueRecord; meta?: ImageMeta}

export type Job = ReturnType<typeof makeJob>

const jobs = new Map<string, Job>()
const owners = new Map<string, (job: Job, added: Added) => unknown>()
const watchers = new Set<() => void>()
const changed = () => watchers.forEach((f) => f())
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }

const keyOf = (p: Place) => `${p.roomId}:${p.updateId}:${p.slot}:${p.into ?? ''}`
const updateKey = (p: {roomId: number; updateId?: number}) => `${p.roomId}:${p.updateId}`

/** The batches on the device that a job here already has in hand: nothing else may run them. */
export const inHand = (recordId: string) => [...jobs.values()].some((j) => j.recordId() === recordId)

/** The upload in this place, if there is one. */
export const useJobAt = (p: Place) => useSyncExternalStore(watch, () => jobs.get(keyOf(p)) ?? null)
export const useJobState = (job: Job) => useSyncExternalStore(watch, job.state)

/** The screen of one update takes what goes up in it. What went up while it was away reaches it now. */
export function ownUploads(roomId: number, updateId: number, take: (job: Job, added: Added) => unknown) {
  const key = updateKey({roomId, updateId})
  owners.set(key, take)
  for (const j of jobs.values()) if (j.updateKey === key) j.handOver()
  return () => { if (owners.get(key) === take) owners.delete(key) }
}

/** A new upload in this place; a finished one that was there gives way. */
export function startJob(init: Init) {
  jobs.get(keyOf(init))?.close()
  const job = makeJob(init)
  jobs.set(keyOf(init), job)
  changed()
  return job
}

function makeJob(init: Init) {
  const {env, roomId, resume} = init
  const phaseId = resume?.phaseId ?? init.phaseId
  const updateId = resume ? resume.updateId : init.sendTo ?? init.updateId
  const pre: Preflight = preflight(init.files, loadSeen(updateId), {onlyImages: true, connection: (navigator as unknown as {connection?: {type?: string; effectiveType?: string}}).connection})
  let s: JobState = {phase: resume ? 'running' : 'preflight', rows: [], skip: new Set(), held: null, durable: null, away: false, verified: null, source: 'memory', total: 0}
  const set = (patch: Partial<JobState>) => { s = {...s, ...patch}; changed() }

  let disclaimer = init.disclaimer
  const plain = resume ? !!resume.plain : !!init.plain
  let stop = false, away = false, running = false, starting = false, durable = false, closed = false
  let lock: {release: () => Promise<void>} | null = null
  let store: QueueStore | null = null
  let rec: QueueRecord | null = resume ?? null
  let files: BatchFile[] = []
  let reserved: Record<string, number> = {}
  let owed: Added | null = null
  let shownBy = 0

  const setFiles = (next: BatchFile[]) => { files = next; set({total: next.length}) }
  const release = async () => { const l = lock; lock = null; await l?.release() }
  const addedNow = () => s.rows.filter((r) => r.id != null).map((r) => ({id: r.id as number, number: r.number as number}))

  /** what went up goes to the update's screen; if that is away, it waits */
  const handOver = async () => {
    const take = owners.get(updateKey(init))
    if (!owed || !take) return
    const added = owed
    owed = null
    await take(job, added)
  }
  const deliver = () => { owed = addedNow(); return handOver() }

  const finish = async () => {
    await release()
    let v: Verified = {inRoom: 0, originals: 0, numbers: [], checked: false}
    try {
      const room = await env.api<{items: {uploadKey: string | null; number: number; originalSaved: boolean; deleted?: number}[]}>(`/rooms/${roomId}`)
      const mine = new Set(files.map((f) => f.key))
      const found = room.items.filter((i) => i.uploadKey && mine.has(i.uploadKey) && !i.deleted)
      v = {inRoom: found.length, originals: found.filter((i) => i.originalSaved).length, numbers: found.map((i) => i.number), checked: true}
    } catch { /* the line below says the check could not run */ }
    set({verified: v})
    const clean = s.rows.every((r) => r.state === 'done')
    if (clean && rec) { try { await store?.remove(rec.id) } catch { /* nothing to remove */ } }
    saveSeen(updateId, files.filter((f) => s.rows.some((r) => r.key === f.key && r.id != null)).map((f) => ({name: f.file.name, size: f.file.size})))
    set({phase: 'done'})
    await deliver()
  }

  // iOS Safari makes the picker's File handles unreadable once the page has slept, so every run reads the files back
  // from the device store (IndexedDB blobs are kept on disk) and falls back to the handles only when there is no store
  const fromDevice = async (batch: BatchFile[]): Promise<BatchFile[]> => {
    if (!durable || !rec || !store) { set({source: 'memory'}); return batch }
    try {
      const saved = (await store.all()).find((r) => r.id === rec!.id)
      if (!saved) { set({source: 'memory'}); return batch }
      const byKey = new Map(saved.files.map((x) => [x.key, new File([x.blob], x.name, {type: x.type})]))
      setFiles(files.map((f) => ({key: f.key, file: byKey.get(f.key) ?? f.file})))
      set({source: 'device'})
      return batch.map((f) => ({key: f.key, file: byKey.get(f.key) ?? f.file}))
    } catch { set({source: 'memory'}); return batch }
  }

  const remaining = () => files.filter((f) => s.rows.find((r) => r.key === f.key)?.state !== 'done')

  const run = async (batch: BatchFile[]) => {
    if (running || closed) return
    running = true
    stop = false
    let again = false
    set({phase: 'running'})
    batch = await fromDevice(batch)
    if (!lock) { const l = await keepAwake(); lock = l; set({held: l.held}) }
    try {
      const r = await uploadBatch(batch, {
        api: env.api, roomId, phaseId, kind: 'sketch', updateId,
        reserved,
        prepare: async (f) => { const c = await makeClientVersion(f, plain ? {watermark: false} : {disclaimer}); return {client: c.file, width: c.width, height: c.height} },
        shouldStop: () => stop,
        onReserved: (m) => { reserved = {...reserved, ...m}; if (rec) { rec.reserved = reserved; void store?.put(rec).catch(() => {}) } },
        onRow: (row, all) => {
          // keep the rows of earlier calls (a retry runs only some files)
          const merged = new Map(s.rows.map((x) => [x.key, x]))
          for (const x of all) merged.set(x.key, x)
          set({rows: files.map((f) => merged.get(f.key)).filter(Boolean) as BatchRow[]})
        },
      })
      if (closed) return // closed under it: the batch stays on the device for the banner
      if (r.stopped) {
        await release()
        set({phase: 'paused'})
        await deliver()
        // the page came back while this run was still ending: pick up again, once this run has let go
        if (away && document.visibilityState === 'visible' && !closed) again = true
      } else { away = false; await finish() }
    } finally { running = false }
    if (again) { away = false; set({away: false}); void run(remaining()) }
  }

  // leaving the page pauses; coming back picks up by itself
  const onVisibility = () => {
    if (document.visibilityState === 'hidden' && running && !stop) { away = true; set({away: true}); stop = true }
    else if (document.visibilityState === 'visible' && away && !running && s.phase === 'paused') { away = false; set({away: false}); void run(remaining()) }
  }
  document.addEventListener('visibilitychange', onVisibility)

  const job = {
    id: newBatchId(),
    updateKey: updateKey(init),
    meta: init.meta,
    plain,
    into: init.into,
    pre,
    state: () => s,
    recordId: () => rec?.id,
    handOver,
    /** nothing is uploading any more, and nothing can be tried again: more files may take its place */
    over: () => s.phase === 'done' && !s.rows.some((r) => r.state === 'failed'),
    setSkip: (skip: Set<File>) => set({skip}),
    async start(words: string) {
      const list = pre.accepted.filter((f) => !s.skip.has(f))
      if (!list.length || starting || running) return
      starting = true
      disclaimer = words
      const safe = await safeStore()
      store = safe.store; durable = safe.durable; set({durable})
      const id = newBatchId()
      const r: QueueRecord = {id, roomId, phaseId, updateId, kind: 'sketch', label: `${list.length}`, createdAt: Date.now(), ...(plain ? {plain: true as const} : {}), reserved: {}, files: list.map((f, i) => ({key: `${id}-${i}`, name: f.name, size: f.size, type: f.type, blob: f}))}
      rec = r
      try { await store.put(r) } catch { store = memoryStore(); await store.put(r); durable = false; set({durable}) } // the device would not take it: keep it for this visit
      setFiles(r.files.map((x) => ({file: new File([x.blob], x.name, {type: x.type}), key: x.key})))
      starting = false
      void run(files)
    },
    pause: () => { stop = true },
    resume: () => { away = false; set({away: false}); void run(remaining()) },
    retryFailed: () => { const bad = new Set(s.rows.filter((r) => r.state === 'failed').map((r) => r.key)); void run(files.filter((f) => bad.has(f.key))) },
    close() {
      if (closed) return
      closed = true
      stop = true
      void release()
      document.removeEventListener('visibilitychange', onVisibility)
      if (jobs.get(keyOf(init)) === job) jobs.delete(keyOf(init))
      changed()
    },
    /** A panel is showing it. A finished one that has been seen goes when its panel does. */
    shown() {
      shownBy++
      return () => { shownBy--; queueMicrotask(() => { if (!shownBy && job.over()) job.close() }) }
    },
  }

  // a batch left on the device by an earlier visit
  if (resume) {
    void (async () => {
      const safe = await safeStore()
      store = safe.store; durable = safe.durable; set({durable})
      reserved = resume.reserved
      setFiles(resume.files.map((x) => ({file: new File([x.blob], x.name, {type: x.type}), key: x.key})))
      void run(files)
    })()
  }
  return job
}

/** Marks a job as on the screen while the panel using it is. */
export function useShown(job: Job) {
  useEffect(() => job.shown(), [job])
}
