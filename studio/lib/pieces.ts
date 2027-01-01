/*
  THE PIECES TOOL'S RULES, as data in and data out so scripts/test-studio-lib.mjs can check them. Used by
  tools/PiecesTool.tsx. A piece is a caseStudy that is not a Case Study; a sketch is a piece filed under Sketch.
*/
export type Piece = {
  _id: string
  title?: string
  category?: string
  assetType?: string
  brand?: string
}

export const isSketch = (d: {category?: string} | null | undefined) => d?.category === 'Sketch'

/* Every piece, and the case studies by name. Drafts and published copies both come: the tool shows the draft. */
export const PIECES_QUERY = `{
  "pieces": *[_type == "caseStudy" && pageType != "Case Study" && !(_id in path("versions.**"))],
  "projects": *[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("versions.**"))]{_id, title, pageType, mainImage, thumbnail}
}`

export type Pair = {id: string; draft?: any; published?: any}

/* One entry per document, with its draft and its published copy. */
export function pairDrafts(rows: {_id: string}[]): Map<string, Pair> {
  const by = new Map<string, Pair>()
  for (const row of rows) {
    const id = row._id.replace(/^drafts\./, '')
    const pair = by.get(id) ?? {id}
    pair[row._id.startsWith('drafts.') ? 'draft' : 'published'] = row
    by.set(id, pair)
  }
  return by
}

/*
  The picture a piece shows is the one the site's tile does (src/lib/image.ts tileImage): the tile picture when it has an
  asset, else the main image. An empty main image never hides a real tile picture (Chris: pieces filed with the old Grid
  image showed blank). With neither, a new picture is the tile picture.
*/
export function pictureOf(d: any): {field: 'thumbnail' | 'mainImage'; ref: string | null} {
  if (d?.thumbnail?.asset?._ref) return {field: 'thumbnail', ref: d.thumbnail.asset._ref}
  if (d?.mainImage?.asset?._ref) return {field: 'mainImage', ref: d.mainImage.asset._ref}
  return {field: 'thumbnail', ref: null}
}

export const isVideo = (d: any) => !!(d?.heroVideo || d?.heroVideoSrc || d?.heroVideoFile?.asset)

/*
  The project a piece belongs to: through parentBrand, straight or by way of another piece (a shot hangs off its shirt,
  the shirt off its case study). `doc` gives a document by id. A loop ends it. A case study is its own project.
*/
export function projectOf(id: string, doc: (id: string) => any): string | null {
  const seen = new Set<string>()
  let at: string | undefined = id
  while (at && !seen.has(at)) {
    seen.add(at)
    const d = doc(at)
    if (d?.pageType === 'Case Study') return at
    at = d?.parentBrand?._ref
  }
  return null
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

/* An address no other case study has: -2, -3 and so on. */
export function freeSlug(title: string, taken: Set<string>): string {
  const from = slugify(title) || 'piece'
  let slug = from
  for (let n = 2; taken.has(slug); n++) slug = `${from}-${n}`
  return slug
}

/* Why a file cannot be added, in plain words; null when it can. */
export function refusal(file: {name: string; type: string}): string | null {
  if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type)) return 'HEIC does not show on the web, export it as JPEG'
  if (!file.type.startsWith('image/')) return 'not a picture'
  return null
}
