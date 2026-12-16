import type {Inventory, TextAmount} from './types'

/*
  What a post holds, as the dealer counts it (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md).
  Post layouts skip head boxes (the post's own title is the head) and have no sketches, so those are 0.
  Pictures and embeds, and any other block, each take a picture box (as postCells places them); text boxes
  follow the words, but never fewer than the pieces a boxBreak makes.
*/
export const WORDS_PER_BOX = 140
const MAX_BOXES = 6
const FROM_WORDS_MAX = 4

const wordsIn = (b: any): number =>
  (Array.isArray(b?.children) ? b.children : []).map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join(' ').split(/\s+/).filter(Boolean).length

/** Characters a reader sees in the post's text (the preview build's zero-width markers take no room). */
export function postTextChars(body: unknown): number {
  if (!Array.isArray(body)) return 0
  return body.reduce((n: number, b: any) => n + (b?._type === 'block' && Array.isArray(b.children) ? b.children.reduce((m: number, c: any) => m + (typeof c?.text === 'string' ? c.text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').length : 0), 0) : 0), 0)
}

export function postInventory(body: unknown): {inventory: Inventory; amount: TextAmount; words: number} {
  const inventory: Inventory = {head: 0, text: 0, image: 0, video: 0, sketches: 0}
  let words = 0
  let pieces = 0
  let blocks = 0 // paragraphs with words: a text box needs one to hold
  let inText = false
  if (Array.isArray(body)) {
    for (const item of body) {
      if (!item || typeof item !== 'object' || typeof item._type !== 'string') continue
      if (item._type === 'boxBreak') { inText = false; continue }
      if (item._type === 'block') {
        if (!inText) { inText = true; pieces++ }
        const n = wordsIn(item)
        words += n
        if (n > 0) blocks++
      } else {
        if (item._type === 'embed') inventory.video++
        else inventory.image++
      }
    }
  }
  if (words > 0) {
    const fromWords = Math.min(FROM_WORDS_MAX, Math.max(1, Math.round(words / WORDS_PER_BOX)))
    inventory.text = Math.min(MAX_BOXES, blocks, Math.max(pieces, fromWords))
  }
  const per = inventory.text ? words / inventory.text : 0
  const amount: TextAmount = per < 90 ? 'little' : per < 200 ? 'some' : 'lots'
  return {inventory, amount, words}
}
