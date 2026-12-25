/*
  PAGES: what is on its way to being saved, a list for each document, kept outside the page so leaving it loses nothing.
  Changes are written one at a time, in order. One that fails stays first in the list and is tried again every few
  seconds and when the connection is back; until then the page says so, and closing the tab asks first.
*/
export interface Job {body: Record<string, any>; set: Record<string, any>; unset: string[]}
interface Box {jobs: Job[]; going: Promise<boolean> | null; failed: boolean; saved: number; client: any; timer?: ReturnType<typeof setTimeout>}

const boxes = new Map<string, Box>()
const heard = new Set<() => void>()
const tell = () => heard.forEach((f) => f())
export const AGAIN = 3000

const boxOf = (id: string, client?: any): Box => {
  let b = boxes.get(id)
  if (!b) boxes.set(id, (b = {jobs: [], going: null, failed: false, saved: 0, client}))
  if (client) b.client = client
  return b
}

/** Writes what is waiting. False when it could not: it stays waiting, and is tried again. */
export function saveNow(id: string): Promise<boolean> {
  const b = boxOf(id)
  if (b.going) return b.going
  if (!b.jobs.length) return Promise.resolve(true)
  clearTimeout(b.timer)
  const run = async () => {
    const draftId = `drafts.${id}`
    while (b.jobs.length) {
      const {body, set, unset} = b.jobs[0]
      try {
        const tx = b.client.transaction().createIfNotExists({...body, _id: draftId})
        tx.patch(draftId, (p: any) => { let q = p; if (Object.keys(set).length) q = q.set(set); if (unset.length) q = q.unset(unset); return q })
        await tx.commit()
      } catch {
        b.going = null; b.failed = true
        b.timer = setTimeout(() => { void saveNow(id) }, AGAIN)
        tell()
        return false
      }
      b.jobs.shift(); b.saved++
      if (b.failed) { b.failed = false; tell() }
    }
    b.going = null
    return true
  }
  /* begun on the next tick, so `going` is set before a change that fails at once clears it */
  b.going = Promise.resolve().then(run)
  return b.going
}

export function save(client: any, id: string, job: Job): Promise<boolean> {
  boxOf(id, client).jobs.push(job)
  return saveNow(id)
}

/** How many changes to this document have been written: a read begun before one of them is out of date. */
export const savedCount = (id: string): number => boxOf(id).saved
export const waiting = (id: string): boolean => boxOf(id).jobs.length > 0
/** Something, on this page or one left behind, could not be saved yet. */
export const anyFailed = (): boolean => [...boxes.values()].some((b) => b.failed)

/** A document as it will be once what is waiting is written. */
export function withWaiting(id: string, doc: any): any {
  let d = doc
  for (const {body, set, unset} of boxOf(id).jobs) {
    d = {...(d ?? body), ...set, _id: `drafts.${id}`}
    for (const k of unset) delete d[k]
  }
  return d
}

/* A line said for a moment, for what cannot be tried again (a picture that did not upload). */
let said = ''
let quiet: ReturnType<typeof setTimeout> | undefined
export const lineSaid = (): string => said
export function say(text: string) {
  said = text
  clearTimeout(quiet)
  quiet = setTimeout(() => { said = ''; tell() }, 8000)
  tell()
}
export const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f) } }

/* Words still being typed are saved when the tab is put away or closed, and closing it before they are written asks first. */
if (typeof window !== 'undefined') {
  const finish = () => { const el = document.activeElement as HTMLElement | null; if (el?.closest?.('[data-pages-tool], [data-pieces-tool], [data-site-tool]')) el.blur() }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') finish() })
  window.addEventListener('pagehide', finish)
  window.addEventListener('beforeunload', (e) => {
    finish()
    if ([...boxes.values()].some((b) => b.jobs.length)) { e.preventDefault(); e.returnValue = '' }
  })
  window.addEventListener('online', () => boxes.forEach((_, id) => { void saveNow(id) }))
}
