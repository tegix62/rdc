/*
  A TEXT ITEM IN A MEDIA ROW (Studio stage 2).

  A media row's items can be an image, a video or text. Text has no shape of
  its own, so it borrows one: the average of the other items in its row. A
  50/50 image-and-text row then splits evenly, and in equal-slot rows it takes
  one slot like anything else. Words that outgrow the slot make the row
  taller rather than being cut off (08-media.css).

  Plain data in, data out, imported by both src/components/Sections.astro and
  Studio's row miniature (studio/components/rowEditor/). Nothing here may
  import from Astro or the browser. scripts/test-row-text.mjs checks it.
*/
export const TEXT_ITEM = 'mediaTextItem'

/** Notes are the small pictures under the words. */
export const NOTES_MAX = 4

const blockHasWords = (block: any) =>
  Array.isArray(block?.children) && block.children.some((c: any) => typeof c?.text === 'string' && c.text.trim() !== '')

/** True when a text item has words or at least one note picture to show. */
export function hasText(item: any): boolean {
  if (item?._type !== TEXT_ITEM) return false
  const words = Array.isArray(item.body) && item.body.some(blockHasWords)
  const notes = Array.isArray(item.notes) && item.notes.some((n: any) => Boolean(n?.asset?._ref || n?.asset?._id))
  return words || notes
}

/** A row that holds only words. It has no picture to match, so it has no slots either: it is as tall as its words. */
export const onlyText = (items: unknown): boolean => Array.isArray(items) && items.length > 0 && items.every((i: any) => i?._type === TEXT_ITEM)

/** The shape a text item takes: the mean of the row's known shapes, or square. */
export function textItemAspect(otherAspects: number[]): number {
  const known = otherAspects.filter((a) => Number.isFinite(a) && a > 0)
  if (known.length === 0) return 1
  return Math.round((known.reduce((sum, a) => sum + a, 0) / known.length) * 10000) / 10000
}
