/*
  ABOUT AS BLOCKS. About was drawn by its own file from its words and picture; Pages opens it as blocks that look the
  same, on Six: the picture, the words beside it, the work, the two buttons. Pure.

  Nothing is written by opening it. The first change writes these blocks and takes `body` and the picture out of their
  old fields in the same patch, and that is how the site knows: About with words in `body` is drawn as it always was,
  About without is drawn from its blocks (src/pages/about.astro). So the live page changes when it is published.
  The keys are fixed, so opening it twice gives the same blocks.
*/
import {LATTICES} from '../layout/lattices'
import {serializeLayout} from '../layout/spec'
import type {Box, Layout} from '../layout/types'
import {POST_LIST} from '../homeBlocks'
import {CONTACT_HEADING, CONTACT_INTRO} from '../contactCopy'

const has = (a: unknown): boolean => Array.isArray(a) && a.length > 0

/** Whether this is About, still drawn from its old fields. */
export const isFixedAbout = (doc: any): boolean => doc?._type === 'page' && doc?.slug?.current === 'about' && has(doc.body)

/** The fields About has as blocks (undefined: taken out), or null for any page that is made of blocks already. */
export function aboutAsBlocks(doc: any): Record<string, any> | null {
  if (!isFixedAbout(doc)) return null
  const old = has(doc.sections) ? doc.sections : []
  const picture = doc.heroImage?.asset ? {_type: 'mediaRowSection', _key: 'about-picture', items: [{_type: 'mediaImage', _key: 'about-picture-1', image: {...doc.heroImage, ...(doc.heroAlt ? {alt: doc.heroAlt} : {})}}]} : null
  const words = {_type: 'textSection', _key: 'about-words', heading: doc.heading || doc.title || 'About', body: doc.body}
  const end = [
    {_type: 'workSection', _key: 'about-work', heading: 'Recent work'},
    {_type: 'buttonSection', _key: 'about-contact', label: "Let's Work", link: '/contact'},
    {_type: 'buttonSection', _key: 'about-portfolio', label: 'See Portfolio', link: '/portfolio', outline: true},
  ]
  const fields = {sections: [...(picture ? [picture] : []), words, ...old, ...end], body: undefined, heroImage: undefined, heroAlt: undefined}
  /* blocks he had placed under the words already: rows one below the next, for him to arrange */
  return {...fields, layoutSpec: old.length || !picture ? undefined : serializeLayout(aboutLayout())}
}

/* The page as it was: the picture on two columns, the words on the four beside it, the work across, the buttons under it. */
function aboutLayout(): Layout {
  const lat = LATTICES.six
  const top = lat.headerUnits
  const at: [string, number, number, number, number][] = [
    ['about-picture', 0, top, 18, 18],
    ['about-words', 20, top, 38, 18],
    ['about-work', 0, top + 21, 58, 15],
    ['about-contact', 0, top + 39, 8, 2],
    ['about-portfolio', 10, top + 39, 8, 2],
  ]
  const boxes: Box[] = at.map(([, x, y, w, h], i) => ({kind: 'image', x, y, w, h, layer: 0, cols: lat.layers[0]?.count ?? 1, id: `l${i + 1}`, from: 'pages'}))
  return {
    v: 1, latticeId: lat.id, amount: 'some', seed: 0, loose: 0, headerUnits: top, heightUnits: top + 43,
    inventory: {head: 0, text: 0, image: boxes.length, video: 0, sketches: 0},
    boxes, unplaced: {}, pins: Object.fromEntries(at.map(([key], i) => [key, `l${i + 1}`])),
  }
}

/*
  THE OTHER PAGES WITH A FILE OF THEIR OWN. Blog, Contact, Privacy, Image License and Video open the same way: as the words and
  the parts they show, writing nothing. The first change writes them, and words that were in `body` leave it in that change.
*/
const para = (key: string, text: string) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `${key}s`, text, marks: []}]})
export const BLOG_INTRO = 'Notes on heritage brand identity, hand lettering, merch design, and the process behind the work at Rumeau Design Co.'
const NAMES: Record<string, string> = {blog: 'Blog', contact: CONTACT_HEADING, 'privacy-policy': 'Privacy Policy', 'image-license-info': 'Image License Info', video: 'Video'}

/** Contact had no document of its own: this is what Pages opens until its first change makes it. */
export const CONTACT_PAGE = {_id: 'page-contact', _type: 'page', title: 'Contact', slug: {_type: 'slug', current: 'contact'}}

/** The site draws the page from its pieces (and not from its old fields). */
export const isPieces = (page: any): boolean => has(page?.sections) && !has(page?.body)

/** The block whose heading the site draws as the page's main one (PageWhole.astro): on a page with a file of its own, the first
    Text block that has a heading. */
export function mainHeadingKey(doc: any, sections: any[]): string | undefined {
  const slug = doc?.slug?.current
  if (doc?._type !== 'page' || !(slug === 'about' || Object.hasOwn(NAMES, slug ?? ''))) return undefined
  return sections.find((s: any) => s?._type === 'textSection' && s.heading)?._key
}

/** The fields a page with a file of its own has as blocks, or null for any page made of blocks already. `form` is the contact form's document. */
export function pageAsBlocks(doc: any, form?: any): Record<string, any> | null {
  if (isFixedAbout(doc)) return aboutAsBlocks(doc)
  const slug = doc?.slug?.current, name = doc?._type === 'page' && Object.hasOwn(NAMES, slug ?? '') ? NAMES[slug] : null
  if (!name || isPieces(doc)) return null
  /* blank lines take no room on the site: they stay behind */
  const blank = (b: any) => b?._type === 'block' && !(b.children ?? []).some((c: any) => c?._type !== 'span' || String(c.text ?? '').trim())
  const body = has(doc.body) ? doc.body.filter((b: any) => !blank(b)) : slug === 'blog' ? [para('blog-intro', BLOG_INTRO)] : slug === 'contact' ? [para('contact-intro', form?.intro || CONTACT_INTRO)] : [para('page-first', '')]
  const heading = doc.heading || (slug === 'contact' ? form?.heading || name : doc.title || name)
  const words = {_type: 'textSection', _key: 'page-words', heading, body}
  const own = slug === 'blog' ? [{_type: POST_LIST, _key: 'blog-posts'}] : slug === 'contact' ? [{_type: 'contactFormSection', _key: 'contact-form'}] : []
  return {sections: [words, ...(has(doc.sections) ? doc.sections : []), ...own], ...(has(doc.body) ? {body: undefined} : {})}
}

/** How the site wraps a page's blocks, by which file draws it: Pages draws them the same way (site/frame.ts). */
export function siteWrap(doc: any, mainHeading: string | undefined): {kind: 'caseStudy' | 'whole' | 'video' | 'own'; color?: string; title?: string; hidden?: boolean} {
  const title: string = doc.heading ?? doc.title ?? ''
  if (doc._type === 'caseStudy') return {kind: 'caseStudy', color: doc.accentColor}
  const slug: string = doc.slug?.current ?? ''
  if (slug !== 'about' && !(slug in NAMES)) return {kind: 'own', title}
  return {kind: slug === 'video' ? 'video' : 'whole', title, hidden: !mainHeading}
}
