/*
  WHERE A DOCUMENT LIVES ON THE PREVIEW SITE.

  The address logic: Page settings' line under Address, the blog form's "Open preview" and "Open the live page".
  The preview site shows drafts. It is statically built, so it shows one only after it rebuilds.
*/
export const PREVIEW_URL =
  (import.meta as any).env?.SANITY_STUDIO_PREVIEW_URL ||
  'https://preview.rumeau-design-co.pages.dev'

/*
  Returns null for anything with no page of its own. A Grid Item is a tile on
  the Portfolio, not a URL, so it points at the grid instead, with a note.
*/
export function pathFor(doc: any): {path: string; note?: string} | null {
  if (!doc) return null
  const slug = doc?.slug?.current
  if (doc._type === 'caseStudy') {
    if (doc.pageType !== 'Case Study') {
      return {
        path: '/portfolio',
        note: 'A Grid Item has no page of its own - this is the grid it appears in.',
      }
    }
    return slug ? {path: `/work/${slug}`} : null
  }
  if (doc._type === 'blogPost') return slug ? {path: `/blog/${slug}`} : null
  if (doc._type === 'page') return slug ? {path: `/${slug}`} : null
  return null
}
