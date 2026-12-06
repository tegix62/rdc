import {guideLines, guidePx} from './lattices'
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

/* Site styles read from src/styles/parts/01-base.css (heading: Inter Tight, body: Gothic A1) and set on the 10 px unit. */
const SITE: TypeStyles = {
  display: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 56, leadingUnits: 6, weight: 700, caps: false, trackingEm: -0.02},
  headline: {family: "'Inter Tight Variable','Inter Tight',sans-serif", sizePx: 28, leadingUnits: 3, weight: 700, caps: false, trackingEm: -0.02},
  deck: {family: "'Gothic A1',sans-serif", sizePx: 18, leadingUnits: 3, weight: 400, caps: false, trackingEm: 0},
  body: {family: "'Gothic A1',sans-serif", sizePx: 14, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  caption: {family: "'Gothic A1',sans-serif", sizePx: 10, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
}

/* Plainly placeholder: Chris defines his own list in plan 2. */
const OWN_PLACEHOLDER: TypeStyles = {
  display: {family: "'Courier New',monospace", sizePx: 48, leadingUnits: 5, weight: 700, caps: true, trackingEm: 0},
  headline: {family: "'Courier New',monospace", sizePx: 24, leadingUnits: 3, weight: 700, caps: true, trackingEm: 0},
  deck: {family: "'Courier New',monospace", sizePx: 16, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  body: {family: "'Courier New',monospace", sizePx: 12, leadingUnits: 2, weight: 400, caps: false, trackingEm: 0},
  caption: {family: "'Courier New',monospace", sizePx: 10, leadingUnits: 1, weight: 400, caps: false, trackingEm: 0},
}

export function typeStyles(source: 'site' | 'own', own?: TypeStyles): TypeStyles {
  return source === 'own' ? own ?? OWN_PLACEHOLDER : SITE
}

const LOREM =
  'Placeholder text sets the measure and the colour of the page. It stands where real copy will go, and it runs long enough to fill whatever column it is given. '
const para = LOREM.repeat(12)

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
    out.push(content(b, headIndex, u, opts))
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

function content(b: Box, headIndex: number, u: number, o: RenderOptions): string {
  const w = b.w * u
  const fill = 'position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box'
  switch (b.kind) {
    case 'head': {
      const t = headIndex === 0 ? o.types.display : o.types.headline
      return o.vals ? bars(b.h, u, w) : `<div data-fit style="position:absolute;left:0;top:0;width:100%;overflow:hidden;height:100%;${css(t, u)}">Placeholder headline</div>`
    }
    case 'text':
      {
        /* whole lines only: the text fills the box down to its last whole line, never a half line */
        const lines = Math.max(1, Math.floor(b.h / o.types.body.leadingUnits))
        return o.vals ? bars(b.h, u, w) : `<div data-fit style="position:absolute;left:0;top:0;width:100%;height:${lines * o.types.body.leadingUnits * u}px;overflow:hidden;${css(o.types.body, u)}">${para}</div>`
      }
    case 'image':
      return `<div style="${fill};background:${GREY}"></div>`
    case 'video':
      return `<div style="${fill};background:${INK}"></div>`
    case 'sketches': {
      const tiles = b.tiles ?? 0
      const cols = Math.max(1, b.cols)
      const cells: string[] = []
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
