import {guideLines, guidePx} from './lattices'
import {mulberry32} from './rng'
import {fillSet} from './sets'
import type {Box, Lattice, Layout} from './types'

/*
  One renderer for the site and for Studio. It returns an HTML string: one
  absolutely positioned element per box, guides as 1px lines.

  No transparency anywhere: solid ink and the flat grey only. Mirror and
  flip are a view: they set a transform on the wrapper, and each box's
  content counter-flips so type stays readable. The stored layout is never
  touched.
*/

export const INK = '#1a1a1a'
export const GREY = '#b8b8b8'
const PAPER = '#ffffff'

export interface TypeStyle {family: string; sizePx: number; leadingUnits: number; weight: number; caps: boolean; trackingEm: number}
export type TypeStyles = Record<'display' | 'headline' | 'deck' | 'body' | 'caption', TypeStyle>

/*
  Site styles: the site's families (src/styles/parts/01-base.css: heading Inter Tight, body Gothic A1) at the
  proportion the Gerstner (formerly Mobile) trial used: body 9 px on a 10 px unit, one line per unit. A header takes its size from
  its box (0.78 of its leading), so display and headline sizes here are only the fallback.
*/
const SITE: TypeStyles = {
  display: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 56, leadingUnits: 6, weight: 700, caps: false, trackingEm: -0.02},
  headline: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 28, leadingUnits: 3, weight: 700, caps: false, trackingEm: -0.02},
  deck: {family: "'Gothic A1',sans-serif", sizePx: 11, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  body: {family: "'Gothic A1',sans-serif", sizePx: 9, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
  caption: {family: "'Gothic A1',sans-serif", sizePx: 8, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
}

/* Starting point for Chris's own list: Gothic A1 throughout, sized a little larger than the site; he edits it in the tool. */
export const OWN_PLACEHOLDER: TypeStyles = {
  display: {family: "'Gothic A1',sans-serif", sizePx: 48, leadingUnits: 5, weight: 700, caps: true, trackingEm: 0},
  headline: {family: "'Gothic A1',sans-serif", sizePx: 24, leadingUnits: 3, weight: 700, caps: true, trackingEm: 0},
  deck: {family: "'Gothic A1',sans-serif", sizePx: 16, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  body: {family: "'Gothic A1',sans-serif", sizePx: 12, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  caption: {family: "'Gothic A1',sans-serif", sizePx: 10, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
}

export const TYPE_ROLES = ['display', 'headline', 'deck', 'body', 'caption'] as const

const num = (v: unknown, lo: number, hi: number, fallback: number, whole = false): number => {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n) || (typeof v === 'string' && v.trim() === '')) return fallback
  const c = Math.min(hi, Math.max(lo, n))
  return whole ? Math.round(c) : c
}

/** One style made safe to put in a style attribute: numbers clamped, the family stripped of anything that could end the attribute or the rule. */
export function cleanTypeStyle(raw: Partial<Record<keyof TypeStyle, unknown>> | null | undefined, base: TypeStyle): TypeStyle {
  const r = raw ?? {}
  const family = typeof r.family === 'string' ? r.family.replace(/[;{}<>"\\]/g, '').trim().slice(0, 120) : ''
  return {
    family: family || base.family,
    sizePx: num(r.sizePx, 4, 200, base.sizePx),
    leadingUnits: num(r.leadingUnits, 1, 60, base.leadingUnits, true),
    weight: num(r.weight, 100, 900, base.weight, true),
    caps: typeof r.caps === 'boolean' ? r.caps : base.caps,
    trackingEm: num(r.trackingEm, -0.2, 1, base.trackingEm),
  }
}

/** A saved or typed list of styles, any part of it, made whole and safe. */
export function cleanOwnStyles(raw: unknown): TypeStyles {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const out = {} as TypeStyles
  for (const k of TYPE_ROLES) out[k] = cleanTypeStyle(o[k], OWN_PLACEHOLDER[k])
  return out
}

export function typeStyles(source: 'site' | 'own', own?: TypeStyles): TypeStyles {
  return source === 'own' ? own ?? OWN_PLACEHOLDER : SITE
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

const css = (t: TypeStyle, unitPx: number) =>
  `font-family:${t.family};font-size:${t.sizePx}px;line-height:${t.leadingUnits * unitPx}px;font-weight:${t.weight};` +
  `${t.caps ? 'text-transform:uppercase;' : ''}letter-spacing:${t.trackingEm}em;color:${INK}`

export interface RenderOptions {
  types: TypeStyles; vals?: boolean; guides?: boolean; baseline?: boolean; mirror?: boolean; flip?: boolean
}

export function renderLayout(layout: Layout, lattice: Lattice, opts: RenderOptions): string {
  const u = lattice.unitPx
  const W = lattice.widthUnits * u
  const H = layout.heightUnits * u
  const mirror = opts.mirror ?? layout.mirror ?? false
  const flip = opts.flip ?? layout.flip ?? false
  const sx = mirror ? -1 : 1
  const sy = flip ? -1 : 1
  const view = [mirror ? 'mirror' : '', flip ? 'flip' : ''].filter(Boolean).join(' ')
  const out: string[] = []
  out.push(
    `<div data-view="${view}" style="position:relative;width:${W}px;height:${H}px;background:${PAPER};` +
      `--sx:${sx};--sy:${sy};transform:scale(var(--sx),var(--sy))">`,
  )

  if (opts.baseline) {
    out.push(
      `<div data-baseline style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;` +
        `background:repeating-linear-gradient(${GREY} 0,${GREY} 1px,${PAPER} 1px,${PAPER} ${u}px)"></div>`,
    )
  }
  if (opts.guides) {
    for (const g of guideLines(lattice)) {
      out.push(
        `<div data-guide="${g.mark}" style="position:absolute;left:${guidePx(g, u)}px;top:0;width:1px;height:${H}px;background:${GREY}"></div>`,
      )
    }
  }

  let headIndex = 0
  layout.boxes.forEach((b: Box, i) => {
    const pos = `left:${b.x * u}px;top:${b.y * u}px;width:${b.w * u}px;height:${b.h * u}px`
    const attrs = `data-box="${i}" data-kind="${b.kind}"${b.off ? ' data-off' : ''}`
    out.push(`<div ${attrs} style="position:absolute;${pos}">`)
    out.push(`<div style="position:absolute;left:0;top:0;width:100%;height:100%;transform:scale(var(--sx),var(--sy))">`)
    out.push(content(b, headIndex, u, opts, layout.seed, i))
    if (b.kind === 'head') headIndex++
    if (b.caption) out.push(caption(b, u, opts))
    if (b.off) {
      out.push(`<div style="position:absolute;right:0;top:0;border:1px solid ${INK};background:${PAPER};color:${INK};font:700 9px/10px monospace;padding:0 2px">OFF</div>`)
    }
    out.push('</div></div>')
  })
  out.push('</div>')
  return out.join('')
}

function bars(rows: number, unitPx: number, w: number): string {
  // flat bars standing in for lines of text: solid ink, 4 of every 10 px
  return `<div data-bar style="position:absolute;left:0;top:0;width:${w}px;height:${rows * unitPx}px;background:repeating-linear-gradient(${INK} 0,${INK} ${Math.round(unitPx * 0.4)}px,${PAPER} ${Math.round(unitPx * 0.4)}px,${PAPER} ${unitPx}px)"></div>`
}

const HEADS = ['Placeholder headline', 'Another headline', 'A third line']

function content(b: Box, headIndex: number, u: number, o: RenderOptions, seed: number, index: number): string {
  const w = b.w * u
  const fill = 'position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box'
  switch (b.kind) {
    case 'head': {
      const t = headIndex === 0 ? o.types.display : o.types.headline
      const lead = b.rows ?? t.leadingUnits
      const sized = {...t, sizePx: Math.round(lead * u * 0.78), leadingUnits: lead}
      return o.vals ? bars(b.h, u, w) : `<div data-fit style="position:absolute;left:0;top:0;width:100%;overflow:hidden;height:100%;${css(sized, u)}">${HEADS[headIndex % HEADS.length]}</div>`
    }
    case 'text':
      {
        /* whole lines only: the text fills the box down to its last whole line, never a half line */
        const lines = Math.max(1, Math.floor(b.h / o.types.body.leadingUnits))
        return o.vals ? bars(b.h, u, w) : `<div data-fit style="position:absolute;left:0;top:0;width:100%;height:${lines * o.types.body.leadingUnits * u}px;overflow:hidden;column-count:${b.tcols ?? 1};column-gap:${2 * u}px;column-fill:auto;${css(o.types.body, u)}">${placeholderText(seed * 131 + index, 12000)}</div>`
      }
    case 'image':
      return `<div style="${fill};background:${GREY}"></div>`
    case 'video':
      return `<div style="${fill};background:${INK}"></div>`
    case 'sketches': {
      const tiles = b.tiles ?? 0
      const cols = Math.max(1, b.cols)
      const cells: string[] = []
      if (b.set && b.set !== 'grid' && tiles > 0) {
        /* a lead variant that is too wide for the box to hold every tile falls back to the plain gather first, then the grid */
        const ts = Array.from({length: tiles}, () => ({ratio: 4 / 3}))
        let got = fillSet(b.set, ts, b.w, b.h, 1, false)
        if ((!got || got.spots.length < tiles) && (b.set === 'gatherL' || b.set === 'gatherR')) got = fillSet('gather', ts, b.w, b.h, 1, false)
        /* a set that cannot hold every tile in the box would lose sketches: draw the plain grid instead */
        if (got && got.spots.length >= tiles) {
          for (const s of got.spots) {
            cells.push(`<div style="position:absolute;left:${s.x * u}px;top:${s.y * u}px;width:${s.w * u}px;height:${s.h * u}px;box-sizing:border-box;border:1px solid ${INK};background:${GREY}"></div>`)
          }
          return cells.join('')
        }
      }
      for (let t = 0; t < tiles; t++) {
        const x = (t % cols) * 10 * u
        const y = Math.floor(t / cols) * 10 * u
        cells.push(`<div style="position:absolute;left:${x}px;top:${y}px;width:${8 * u}px;height:${8 * u}px;box-sizing:border-box;border:1px solid ${INK};background:${GREY}"></div>`)
      }
      return cells.join('')
    }
  }
}

function caption(b: Box, u: number, o: RenderOptions): string {
  const rows = b.caption!.rows
  /* one unit of air under the picture, then the caption in the rest of its rows */
  const pos = `left:0;top:${(b.h + 1) * u}px;width:${b.w * u}px;height:${Math.max(1, rows - 1) * u}px`
  if (o.vals) return `<div data-bar style="position:absolute;${pos};background:repeating-linear-gradient(${INK} 0,${INK} ${Math.round(u * 0.3)}px,${PAPER} ${Math.round(u * 0.3)}px,${PAPER} ${u}px)"></div>`
  return `<div data-fit style="position:absolute;${pos};overflow:hidden;${css(o.types.caption, u)}">Placeholder caption</div>`
}
