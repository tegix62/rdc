/*
  HOME AS BLOCKS. Home's own parts, each a piece of the page in the Pages tool: the headline with his face, the row of
  case studies, the field of work, and the closing. They are Home's alone (never in the Add menu, never taken off), and
  any other block goes between them. Pure; the site and Studio both use it.

  As with About (builder/fixedPage.ts) nothing is written by opening Home. Its first change writes these blocks, filled
  from the Site Settings fields Home was drawn from; the site draws Home from its blocks once they are published, and
  from Site Settings until then.
*/
export const HOME_BLOCK_TYPES = ['homeTopSection', 'homeRowSection', 'homeWorkSection', 'homeEndSection'] as const
/** The posts, newest first: the Blog page's own part, as Home's are Home's. */
export const POST_LIST = 'postListSection'
export const isOwnBlock = (type: unknown): boolean => type === POST_LIST || (HOME_BLOCK_TYPES as readonly unknown[]).includes(type)
/** Pages made of rows only, one under the next: their own parts have nothing to shuffle. */
export const rowsOnly = (doc: any): boolean => isHome(doc) || (doc?._type === 'page' && doc?.slug?.current === 'blog')
export const isHome = (doc: any): boolean => doc?._type === 'page' && doc?.slug?.current === 'home'
/** Home is drawn from its blocks: the headline is one of them. */
export const homeIsBlocks = (sections: any): boolean => Array.isArray(sections) && sections.some((s: any) => s?._type === 'homeTopSection')

export const HOME_HEADLINE = 'Brand identity & merch design for heritage apparel brands.'
/* Chris: "use the municipal selfie not that other one" (chrisrumeau-municipalselfie-blue, the 1900px upload) */
export const HOME_FACE = {_type: 'image', asset: {_type: 'reference', _ref: 'image-c74769e63b77e501e3b7bd233664d25e36508d80-1900x1900-webp'}}
/* the projects Chris named to come first; from Home's blocks on, his own picks */
export const HOME_FIRST = ['Chateau Seven', 'Adelante Barbell Club', 'Two Point Oh', 'DumpStat', 'BalloonShop', 'Star Cadet']
export const HOME_ROW_MAX = 5

const tidy = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim()
const squash = (s: unknown): string => tidy(s).toLowerCase().replace(/[^a-z0-9]/g, '')
const ref = (id: string, i: number) => ({_type: 'reference', _key: `p${i + 1}`, _ref: id})

/** The fields Home has as blocks, or null for any other page and for Home once it is made of them. */
export function homeAsBlocks(doc: any, settings: any, projects: {_id: string; title?: string; client?: string}[]): Record<string, any> | null {
  if (!isHome(doc) || homeIsBlocks(doc.sections)) return null
  const s = settings ?? {}
  const first = HOME_FIRST.map((n) => projects.find((p) => [p.title, p.client].some((t) => squash(t).startsWith(squash(n))))?._id).filter((id, i, all): id is string => !!id && all.indexOf(id) === i)
  const row = (Array.isArray(s.homeCaseStudies) ? s.homeCaseStudies : []).map((r: any) => r?._ref).filter(Boolean)
  const old = Array.isArray(doc.sections) ? doc.sections : []
  const image = (v: any) => (v?.asset ? {image: v} : {})
  return {
    sections: [
      {_type: 'homeTopSection', _key: 'home-top', heading: tidy(s.tagline) || HOME_HEADLINE, text: s.bioText ?? '', image: s.headFace?.asset ? s.headFace : HOME_FACE},
      {_type: 'homeRowSection', _key: 'home-row', projects: row.map(ref)},
      ...old,
      /* blocks he had put on Home took the place of the field: they stay, and it comes after them */
      {_type: 'homeWorkSection', _key: 'home-work', projects: first.map(ref)},
      {_type: 'homeEndSection', _key: 'home-end', heading: tidy(s.finalCtaLine) || tidy(s.finalCtaHeading).replace(/:\s*$/, ''), ...image(s.portrait)},
    ],
    layoutSpec: undefined,
  }
}

/** Home's blocks in runs: each of its own by itself (one of a kind), and the ordinary ones between them together. */
export function homeRuns(sections: any[]): {own?: any; blocks?: any[]}[] {
  const out: {own?: any; blocks?: any[]}[] = []
  const seen = new Set<string>()
  for (const s of sections) {
    if (!s) continue
    if (isOwnBlock(s._type)) { if (!seen.has(s._type)) out.push({own: s}); seen.add(s._type) }
    else if (out[out.length - 1]?.blocks) out[out.length - 1].blocks!.push(s)
    else out.push({blocks: [s]})
  }
  return out
}
