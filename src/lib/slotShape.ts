/*
  THE SHAPE OF A MEDIA ROW'S SLOTS, shared by the site (Sections.astro) and the Pages tool (builder/rows.ts), so the
  tool draws a row at the shape the site gives it. Moved here from Sections.astro unchanged; the reasons stay there.

  Under Layout "fit" or "fill" (Equal slots) every slot in a row takes one shape: the row's Slot shape when set, else the
  widest shape any item states, else a square.
*/
import {onlyText} from './rowText'
import {stripStegaKey} from './stega'

/** Pixel size from an image asset reference (Sanity puts it in the id), or null. Same as imageDimensions in image.ts. */
function dimensions(source: any): {width: number; height: number} | null {
  const ref: string | undefined = source?.asset?._ref ?? source?._ref
  if (typeof ref !== 'string') return null
  const match = ref.match(/-(\d+)x(\d+)-[a-z0-9]+$/i)
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!width || !height) return null
  return {width, height}
}

/** The shape an item states (a picture's own, a video's poster), or null when nothing says. */
export function knownAspect(item: any): number | null {
  const source = item?._type === 'mediaVideo' ? item.videoPoster : item?.image
  const d = dimensions(source)
  return d && d.height > 0 ? d.width / d.height : null
}

/** The slot shape as CSS gives it to --cell-ar: a named shape as written ("9 / 16"), else a number, else "1 / 1". */
export function cellAspect(section: any, items: any[]): string {
  const shape = stripStegaKey(section?.cellShape)
  if (shape && shape !== 'auto') return shape
  const ratios = items.map(knownAspect).filter((r): r is number => r !== null)
  if (!ratios.length) return '1 / 1'
  return Math.max(...ratios).toFixed(4)
}

/** "9 / 16", "0.8000" or "4/5" as a number (width / height); 1 when it cannot be read. */
export function aspectNumber(css: string): number {
  const parts = css.split('/').map((p) => Number(p.trim()))
  const r = parts.length === 2 ? parts[0] / parts[1] : parts[0]
  return Number.isFinite(r) && r > 0 ? r : 1
}

/** A row whose slots are equal: Layout set to anything but "shape". */
export function hasSlots(section: any): boolean {
  const layout = stripStegaKey(section?.rowLayout)
  return Boolean(layout) && layout !== 'shape' && !onlyText(section?.items)
}
