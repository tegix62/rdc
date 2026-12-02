/*
  THE PIECES GALLERY'S RULES (Studio stage 3), as data in and data out so
  scripts/test-studio-lib.mjs can check them. Used by components/pieces/.
*/
export type Piece = {
  _id: string
  title?: string
  slug?: string
  category?: string
  assetType?: string
  brand?: string
  image?: any
  /* A piece that is a video: its YouTube/Vimeo link, or self-hosted file. */
  videoUrl?: string
  videoSrc?: string
  _updatedAt?: string
  _createdAt?: string
}

/* The portfolio's filters, in its order (caseStudy.ts CATEGORIES). */
export const CATEGORY_CHIPS = ['Brand Identity', 'Merch & Apparel', 'Typography', 'Illustration', 'Photography']

const baseId = (id: string) => id.replace(/^drafts\./, '')

/* One piece per document, the unpublished draft winning, A-Z by title. */
export function mergeDrafts(rows: Piece[]): Piece[] {
  const byId = new Map<string, Piece>()
  for (const row of rows) {
    const id = baseId(row._id)
    const isDraft = row._id.startsWith('drafts.')
    if (isDraft || !byId.has(id)) byId.set(id, {...row, _id: id})
  }
  return [...byId.values()].sort((a, b) => (a.title ?? '').localeCompare(b.title ?? '', undefined, {sensitivity: 'base'}))
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/* Category exact; search across title, brand and asset type, case- and accent-blind. */
export function matchPieces(pieces: Piece[], {category, query}: {category?: string; query?: string}): Piece[] {
  const words = fold(query ?? '').split(/\s+/).filter(Boolean)
  return pieces.filter((p) => {
    if (category && p.category !== category) return false
    if (words.length === 0) return true
    const hay = fold([p.title, p.brand, p.assetType].filter(Boolean).join(' '))
    return words.every((w) => hay.includes(w))
  })
}

/* Addresses used by more than one piece (each such piece gets flagged). */
export function duplicateSlugs(pieces: Piece[]): Set<string> {
  const seen = new Map<string, number>()
  for (const p of pieces) if (p.slug) seen.set(p.slug, (seen.get(p.slug) ?? 0) + 1)
  return new Set([...seen].filter(([, n]) => n > 1).map(([s]) => s))
}

/* "Dark_Dominion-hoodie BACK (2).webp" -> "Dark Dominion hoodie back". */
export function titleFromFilename(name: string): string {
  const words = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\(\d+\)/g, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return words.map((w, i) => (i === 0 ? w : w === w.toUpperCase() && w.length > 1 ? w.toLowerCase() : w)).join(' ')
}

/* "Hug a Mug — Cup!" -> "hug-a-mug-cup". */
export function slugify(text: string): string {
  return fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96)
}

/*
  What to say after adding pieces from pictures (stage 3 review: a failure
  part-way used to name only the failed file, and drop the rest silently).
*/
export function addSummary({added, total, failed, error}: {added: number; total: number; failed?: string; error?: string}): string {
  if (failed) return `Added ${added} of ${total}. Could not add ${failed}${error ? ` (${error})` : ''}; the rest were not sent.`
  return total > 1 ? `Added ${added} pieces as drafts.` : ''
}

/* How the gallery can be ordered (Chris: "A-Z, default, most recently edited"). */
export const SORTS = [
  {value: 'az', label: 'A–Z'},
  {value: 'edited', label: 'Recently edited'},
  {value: 'newest', label: 'Newest'},
] as const
export type SortValue = (typeof SORTS)[number]['value']

const byTitle = (a: Piece, b: Piece) => (a.title ?? '').localeCompare(b.title ?? '', undefined, {sensitivity: 'base'})
const byDesc = (key: '_updatedAt' | '_createdAt') => (a: Piece, b: Piece) =>
  (b[key] ?? '').localeCompare(a[key] ?? '') || byTitle(a, b)

/* A new, sorted list; anything unrecognised sorts A-Z. */
export function sortPieces(pieces: Piece[], sort: string): Piece[] {
  const cmp = sort === 'edited' ? byDesc('_updatedAt') : sort === 'newest' ? byDesc('_createdAt') : byTitle
  return pieces.slice().sort(cmp)
}

/*
  What the Pieces pane reads. Its picture is the one the site's tile shows
  (src/lib/image.ts tileImage): the tile picture when it has an asset, else
  the main image. A coalesce picked an EMPTY main image over a real tile
  picture, so pieces filed with the old Grid image showed blank (Chris).
  With no picture at all, a piece that is a video shows its video's still.
*/
export const PIECES_FILTER = '_type == "caseStudy" && pageType != "Case Study" && !(category == "Sketch")'
export const PIECES_QUERY = `*[${PIECES_FILTER}]{_id, title, "slug": slug.current, category, assetType, "brand": parentBrand->title, "image": select(defined(thumbnail.asset) => thumbnail, defined(mainImage.asset) => mainImage), "videoUrl": heroVideo, "videoSrc": heroVideoSrc, _updatedAt, _createdAt}`
