/* What a case study brings into a deck: the pictures its page shows, in its order, its summary as plain words, and how they start out on the pages. */
import type {HandPage} from '../../../src/lib/rooms/deckData.ts'

/** How many pictures stand beside the words, and the most that share the page after them. */
const BESIDE = 3
const NEXT = 6

/** The main picture, then every picture in its sections. Videos are left out, and each picture comes once. */
export function casePictures(doc: {main?: string | null; sections?: unknown}): string[] {
  const out: string[] = []
  const add = (ref: unknown) => { if (typeof ref === 'string' && ref.startsWith('image-') && !out.includes(ref)) out.push(ref) }
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!v || typeof v !== 'object' || (v as {_type?: string})._type === 'mediaVideo') return
    add((v as {_ref?: string})._ref)
    Object.values(v).forEach(walk)
  }
  add(doc.main)
  walk(doc.sections)
  return out
}

/** Rich text as the words a Text takes: one paragraph per block, a blank line between. */
export function plainWords(v: unknown): string {
  if (typeof v === 'string') return v.trim()
  if (!Array.isArray(v)) return ''
  return v.map((b) => (b?.children ?? []).map((c: {text?: string}) => c.text ?? '').join('').trim()).filter(Boolean).join('\n\n')
}

/**
 * The pages a case study starts with, as hand-made ones (Chris, 2 Jan 2027: words across the whole page looked like a big box):
 * its words in a column with the first pictures beside them, then the rest together. More than one page's worth are left to the dealer.
 */
export function casePages(words: string, media: string, count: number): HandPage[] {
  const page = (after: string, boxes: HandPage['boxes']): HandPage => ({after, boxes})
  const first = page(words, [{block: words, x: 0, y: 0, w: 18, h: 28}, {block: media, part: [0, Math.min(count, BESIDE)], x: 20, y: 0, w: 38, h: 28}])
  const rest = count - BESIDE
  return rest > 0 && rest <= NEXT ? [first, page(media, [{block: media, part: [BESIDE, count], x: 0, y: 0, w: 58, h: 28}])] : [first]
}
