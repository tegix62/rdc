/*
  The page's pictures and text drawn by the site's own components, in the browser (Astro's container). One drawing: what
  Pages shows is what the site builds. Astro calls the container experimental; scripts/test-pages-site.mjs compares the
  two, so an update that breaks it is noticed.
*/
import {experimental_AstroContainer as Container} from 'astro/container'
import SectionsOrLayout from '../../../../src/components/SectionsOrLayout.astro'
import PostArticle from '../../../../src/components/PostArticle.astro'
import {GATHER_PIECE} from '../../../../src/lib/queries'

let made: Promise<any> | null = null

/* as the site would build it; no scripts (the frame runs what lays a page out) */
async function draw(component: any, props: Record<string, unknown>): Promise<string> {
  made ??= Container.create()
  const html: string = await (await made).renderToString(component, {props: {...props, edit: true}})
  return html.replace(/<script\b[\s\S]*?<\/script>/g, '')
}
/** A page's or case study's sections as HTML. */
export const drawSections = (props: {sections: any[]; layoutSpec?: unknown; where: string}): Promise<string> => draw(SectionsOrLayout, props)
/** A blog post itself, from its title to its last word. */
export const drawPost = (post: any): Promise<string> => draw(PostArticle, {post, where: 'Pages'})

/* What the site's query follows before it draws (queries.ts, SECTIONS): a picture's case study link, a Gather's pieces
   and a saved grid. Each thing pointed at is read once. */
const found = new Map<string, any>()
const refsOf = (sections: any[]): string[] => sections.flatMap((s: any) => [
  ...(s.items ?? []).map((i: any) => i?.linkTo?._ref), ...(s.pieces ?? []).map((p: any) => p?._ref), s.layout?._ref,
]).filter(Boolean)
export async function follow(client: any, sections: any[]): Promise<any[]> {
  const ids = [...new Set(refsOf(sections))].filter((id) => !found.has(id))
  if (ids.length) {
    const rows: any[] = (await client.fetch(`*[_id in $ids]{${GATHER_PIECE}, "link": select(pageType == "Case Study" => "/work/" + slug.current), spec}`, {ids})) ?? []
    for (const r of rows) found.set(r._id, r)
  }
  return sections.map((s: any) => ({
    ...s,
    ...(s.items && {items: s.items.map((i: any) => (i?.linkTo ? {...i, linkHref: found.get(i.linkTo._ref)?.link} : i))}),
    ...(s.pieces && {pieces: s.pieces.map((p: any) => found.get(p?._ref)).filter(Boolean)}),
    ...(s.layout?._ref && {layout: {spec: found.get(s.layout._ref)?.spec}}),
  }))
}
