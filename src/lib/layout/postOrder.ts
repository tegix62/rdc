import {hasWords} from './postFlow'
import {readingLayout} from './readingLayout'
import type {Lattice, Layout} from './types'

/*
  THE ORDER OF A POST, changed by hand (Pages on a phone). Pure. What is dragged or added on Phone moves in the post
  itself, and the layout is made again for the new order: every other box keeps its columns.
*/

/** The post with these blocks moved in front of the block `before` (null: to the end). The same list when nothing a reader sees moves. */
export function moveInPost(list: any[], keys: string[], before: string | null): any[] {
  const moving = new Set(keys)
  if (before !== null && (moving.has(before) || !list.some((b) => b?._key === before))) return list
  const taken: any[] = []
  const rest: any[] = []
  let after = false // blank paragraphs straight after a moved block go with it
  for (const b of list) {
    const blank = b?._type === 'block' && !hasWords(b)
    after = moving.has(b?._key) || (after && blank && b._key !== before)
    ;(after ? taken : rest).push(b)
  }
  const at = before === null ? rest.length : rest.findIndex((b) => b?._key === before)
  const next = [...rest.slice(0, at), ...taken, ...rest.slice(at)]
  const seen = (l: any[]) => l.filter((b) => b?._type !== 'block' || hasWords(b)).map((b) => b?._key).join('|')
  return seen(next) === seen(list) ? list : next
}

/** The post without these blocks, and without the blank paragraphs straight after them. The same list when none of them is in it. */
export function removeFromPost(list: any[], keys: string[]): any[] {
  const going = new Set(keys)
  let after = false
  const next = list.filter((b) => {
    after = going.has(b?._key) || (after && b?._type === 'block' && !hasWords(b))
    return !after
  })
  return next.length === list.length ? list : next
}

/** The post with a new block in front of the block `before` (null: at the end). */
export function insertInPost(list: any[], item: any, before: string | null): any[] {
  const at = before === null ? -1 : list.findIndex((b) => b?._key === before)
  return at < 0 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)]
}

/**
 * The layout for the post's new order. A picture or player in `moved` gets a place that suits it where it now is; words
 * stay in their column. A new paragraph has no words yet, but it has its place.
 */
export function layoutForOrder(body: unknown, lat: Lattice, seed: number, was: Layout, moved: string[]): Layout {
  const list = (Array.isArray(body) ? body : []).map((b) => (b?._type === 'block' && moved.includes(b._key) && !hasWords(b) ? {...b, children: [{_type: 'span', text: 'x'}]} : b))
  const ids = new Set(list.flatMap((b) => (b?._type !== 'block' && moved.includes(b?._key) && was.pins?.[b._key] ? [was.pins[b._key]] : [])))
  return readingLayout(list, lat, seed, was, ids)
}
