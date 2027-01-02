/*
  The upload queue kept on the device (spec section 8): a batch is written here before it starts and removed when
  every original is saved, so a closed tab or a locked phone loses nothing. If IndexedDB cannot be used (private
  mode, full storage) the upload still runs from memory, and the panel says it cannot be resumed after closing.
*/
export type QueueRecord = {
  id: string; roomId: number; phaseId: number; updateId?: number; kind: 'sketch'; label: string; createdAt: number
  files: {key: string; name: string; size: number; type: string; blob: Blob}[]
  reserved: Record<string, number>
  /** no watermark on the client copies */
  plain?: true
}
export interface QueueStore { put(r: QueueRecord): Promise<void>; all(): Promise<QueueRecord[]>; remove(id: string): Promise<void> }

const DB = 'rooms-upload-queue'
const STORE = 'batches'

export const newBatchId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `b${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`)

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const q = indexedDB.open(DB, 1)
    q.onupgradeneeded = () => { q.result.createObjectStore(STORE, {keyPath: 'id'}) }
    q.onsuccess = () => res(q.result)
    q.onerror = () => rej(q.error ?? new Error('IndexedDB did not open'))
    q.onblocked = () => rej(new Error('IndexedDB is blocked'))
  })
}
const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open()
  try {
    return await new Promise<T>((res, rej) => {
      const t = db.transaction(STORE, mode)
      const r = f(t.objectStore(STORE))
      t.oncomplete = () => res(r.result)
      t.onerror = () => rej(t.error ?? new Error('IndexedDB failed'))
      t.onabort = () => rej(t.error ?? new Error('IndexedDB aborted'))
    })
  } finally { db.close() }
}

export const idbStore = (): QueueStore => ({
  put: async (r) => { await run('readwrite', (s) => s.put(r)) },
  all: () => run('readonly', (s) => s.getAll() as IDBRequest<QueueRecord[]>),
  remove: async (id) => { await run('readwrite', (s) => s.delete(id)) },
})

export function memoryStore(): QueueStore {
  const m = new Map<string, QueueRecord>()
  return {put: async (r) => { m.set(r.id, r) }, all: async () => [...m.values()], remove: async (id) => { m.delete(id) }}
}

// one memory store for the whole visit, so the panel and the return banner see the same batches
const fallback = memoryStore()

/** The device store when it works (proved with a probe record), else memory. */
export async function safeStore(): Promise<{store: QueueStore; durable: boolean}> {
  try {
    const s = idbStore()
    const probe: QueueRecord = {id: '__probe__', roomId: 0, phaseId: 0, kind: 'sketch', label: '', createdAt: 0, files: [], reserved: {}}
    await s.put(probe)
    await s.remove(probe.id)
    return {store: s, durable: true}
  } catch {
    return {store: fallback, durable: false}
  }
}

// Names added from this device, per update, for the "looks like one you already added" check. Only the name and size
// are kept (never shown to the client). localStorage can be missing or full: then nothing is remembered.
const SEEN = 'rooms-upload-seen'
export function loadSeen(updateId?: number): {name: string; size: number}[] {
  try { return (JSON.parse(localStorage.getItem(SEEN) || '{}') as Record<string, {name: string; size: number}[]>)[String(updateId ?? 0)] ?? [] } catch { return [] }
}
export function saveSeen(updateId: number | undefined, files: {name: string; size: number}[]) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN) || '{}') as Record<string, {name: string; size: number}[]>
    const k = String(updateId ?? 0)
    all[k] = [...(all[k] ?? []), ...files].slice(-500)
    localStorage.setItem(SEEN, JSON.stringify(all))
  } catch { /* not remembered */ }
}
