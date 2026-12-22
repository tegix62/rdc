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
