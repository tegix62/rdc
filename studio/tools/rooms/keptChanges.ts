/*
  An update's changes that are not saved yet, kept on this device so a reload or a closed tab does not lose them:
  `unsaved` holds a draft's (a save that failed leaves them there, and the next one takes them along), `waiting` holds a
  sent update's, until "Send changes".

  Words kept here never overwrite newer saved ones: with each change goes what the server held before it (and whatever
  has been sent since). Where the server holds something else by then, it was saved after, and the kept change is dropped.
*/
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import type {DeckSettings, Layout} from '../../../src/lib/rooms/deckData'

/** What Chris can change in an update. */
export type Fields = {blocks: BlockSpec[]; words: string; next: string; dateLabel: string; layout: Layout | null; setSource: 'items' | 'board'; /** this update's look where it differs from the room's: grid, inside a set */ settings: Partial<DeckSettings>}

const COLUMN: Record<keyof Fields, string> = {blocks: 'blocks_json', words: 'words', next: 'next', dateLabel: 'date_label', layout: 'layout_json', setSource: 'set_source', settings: 'settings_json'}

/** Whether a field Chris can change, or whether it is sent, differs between two readings of an update. */
export const movedOn = (a: Row, b: Row) => ['status', ...Object.values(COLUMN)].some((c) => same(a[c]) !== same(b[c]))

/** The changed fields as the server takes them. */
export const toRow = (p: Partial<Fields>): Record<string, unknown> => {
  const o: Record<string, unknown> = {}
  if (p.blocks) o.blocks_json = JSON.stringify(p.blocks)
  if ('words' in p) o.words = p.words
  if ('next' in p) o.next = p.next
  if ('dateLabel' in p) o.date_label = p.dateLabel
  if ('layout' in p) o.layout_json = p.layout ? JSON.stringify(p.layout) : '{}'
  if ('setSource' in p) o.set_source = p.setSource
  if ('settings' in p) o.settings_json = JSON.stringify(p.settings ?? {})
  return o
}

/** An update as the server holds it, by column. */
type Row = Record<string, any>
/** by column: what the server may hold for this change still to go over it */
type Was = Record<string, string[]>
const same = (v: unknown) => (v == null ? '' : String(v).trim())

function kept(name: string) {
  const memory = new Map<string, unknown>() // for this visit, where the device will not take it
  const read = <T,>(key: string): T | undefined => {
    if (memory.has(key)) return memory.get(key) as T
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : undefined } catch { return undefined }
  }
  const write = (key: string, v: unknown) => {
    memory.set(key, v)
    try { if (v === undefined) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)) } catch { /* no storage: held for this visit only */ }
  }
  const at = (id: number) => `rooms.${name}.${id}`
  const wasAt = (id: number) => `rooms.${name}.was.${id}`
  const get = (id: number) => read<Partial<Fields>>(at(id))
  const put = (id: number, patch: Partial<Fields>, was: Was) => {
    const none = !Object.keys(patch).length
    write(at(id), none ? undefined : patch)
    write(wasAt(id), none ? undefined : was)
  }
  const wasOf = (id: number) => ({...(read<Was>(wasAt(id)) ?? {})})
  /** also lets each of these go over what the server holds (`from`) or is being sent */
  const allow = (was: Was, row: Row) => { for (const [col, v] of Object.entries(row)) was[col] = [...new Set([...(was[col] ?? []), same(v)])] }
  return {
    get,
    has: (id: number) => get(id) !== undefined,
    delete: (id: number) => put(id, {}, {}),
    /** changes just made, over the update as the server holds it */
    add(id: number, patch: Partial<Fields>, row: Row) {
      const was = wasOf(id)
      for (const k of Object.keys(patch) as (keyof Fields)[]) if (!was[COLUMN[k]]) was[COLUMN[k]] = [same(row[COLUMN[k]])]
      put(id, {...get(id), ...patch}, was)
    },
    /** about to be sent: the server may hold it even where no answer comes back */
    sending(id: number, patch: Partial<Fields>) {
      const was = wasOf(id)
      allow(was, toRow(patch))
      put(id, get(id) ?? {}, was)
    },
    /** `sent` is saved: what has not changed since is done with, the rest now goes over the server's new values */
    saved(id: number, sent: Partial<Fields>, row: Row) {
      const left = Object.entries(get(id) ?? {}).filter(([k, v]) => v !== sent[k as keyof Fields] && JSON.stringify(v) !== JSON.stringify(sent[k as keyof Fields]))
      const was = wasOf(id)
      for (const [k] of left) was[COLUMN[k as keyof Fields]] = [same(row[COLUMN[k as keyof Fields]])]
      put(id, Object.fromEntries(left), was)
    },
    /** the changes that still stand over the server's update; those it has moved past are dropped */
    over(id: number, row: Row): Partial<Fields> | undefined {
      const patch = get(id)
      if (!patch) return undefined
      const was = wasOf(id)
      // kept before this was recorded: taken as it is
      const stand = Object.entries(patch).filter(([k]) => !was[COLUMN[k as keyof Fields]] || was[COLUMN[k as keyof Fields]].includes(same(row[COLUMN[k as keyof Fields]])))
      if (stand.length !== Object.keys(patch).length) put(id, Object.fromEntries(stand), was)
      return get(id)
    },
  }
}

export const waiting = kept('waiting')
export const unsaved = kept('unsaved')

/** An update read afresh, with what is kept here still to go. A draft's changes that find it sent wait for "Send changes". */
export function keptOver(u: {id: number; status: string} & Row): Partial<Fields> {
  const held = unsaved.over(u.id, u)
  if (held && u.status === 'published') {
    waiting.add(u.id, held, u)
    unsaved.delete(u.id)
  }
  return {...waiting.over(u.id, u), ...unsaved.get(u.id)}
}
