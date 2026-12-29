/*
  The layouts' ink, grey, site type styles and placeholder words, for the Pages tool
  (PostCanvas.tsx and studio/lib/measureDom.ts).
*/
import {mulberry32} from './rng'

export const INK = '#1a1a1a'
export const GREY = '#b8b8b8'

export interface TypeStyle {family: string; sizePx: number; leadingUnits: number; weight: number; caps: boolean; trackingEm: number}
export type TypeStyles = Record<'display' | 'headline' | 'deck' | 'body' | 'caption', TypeStyle>

/*
  Site styles: the site's families (src/styles/parts/01-base.css: heading Inter Tight, body Gothic A1) at the
  proportion the Gerstner (formerly Mobile) trial used: body 9 px on a 10 px unit, one line per unit. A header takes its size from
  its box (0.78 of its leading), so the display size here is only the fallback.
*/
const SITE: TypeStyles = {
  display: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 56, leadingUnits: 6, weight: 700, caps: false, trackingEm: -0.02},
  headline: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 28, leadingUnits: 3, weight: 700, caps: false, trackingEm: -0.02},
  deck: {family: "'Gothic A1',sans-serif", sizePx: 11, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  body: {family: "'Gothic A1',sans-serif", sizePx: 9, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
  caption: {family: "'Gothic A1',sans-serif", sizePx: 8, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
}

export function typeStyles(_source: 'site'): TypeStyles {
  return SITE
}

const WORDS = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum').split(' ')

/** Seeded placeholder words, at least `chars` long: plainly stand-in, and different in every box. */
export function placeholderText(seed: number, chars: number): string {
  const rng = mulberry32(seed)
  const out: string[] = []
  let len = 0
  let sentence = 0
  while (len < chars) {
    let w = WORDS[Math.floor(rng() * WORDS.length)]
    if (sentence === 0) w = w[0].toUpperCase() + w.slice(1)
    sentence++
    if (sentence > 6 + Math.floor(rng() * 8)) { w += '.'; sentence = 0 }
    out.push(w)
    len += w.length + 1
  }
  return out.join(' ')
}
