/*
  Sets one paragraph's line breaks in place, on the page.

  Each word is measured where it stands, as the page draws it (a Range over
  the live text), so the real font, kerning, ligatures, italics and any
  fallback font are all in the measurement. The breaks are chosen for the whole paragraph (breaks.ts), and they
  are locked without touching the paragraph's structure: inside a line, spaces
  become no-break spaces; at a chosen hyphen, a soft hyphen goes in; spaces
  at the chosen breaks stay ordinary. Only the text of text nodes changes, so
  links and emphasis are untouched.

  The original text of every node is kept and always composed from, so
  setting a paragraph again at a new width never builds on the last setting.

  The browser can still break inside some words on its own (after a hyphen,
  at a dash, at the zero-width spaces of the preview's click-to-edit
  markers). Those places go to the breaker as free breaks, so it plans
  around them. A paragraph holding a line break or an image is left alone.

  The guard: after setting, every planned line must start a new drawn line,
  the count must match, and nothing may overflow. If not, or if anything throws, the paragraph is put back exactly
  as it was and left to the browser.
*/
import {planBreaks, type Break, type Word} from './breaks.ts'
import {hyphenPoints, NBSP, SHY} from './hyphenRules.ts'

/** The paragraphs the site composes: blog posts and pages' text. The Pages tool composes the same ones. */
export const PROSE = '.blog-article .prose p, .work-section .prose p, .work-section--text p, .media-row__text p'

const originals = new WeakMap<Text, string>()
const SAFETY = 1 // px: words are measured as drawn, so only rounding is left; the guard catches the rest

function textNodes(p: HTMLElement): Text[] {
  const out: Text[] = []
  const walk = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n as Text)
  return out
}

/* Width of one glyph in the paragraph's font, drawn off to the side and removed. */
function glyphWidth(p: HTMLElement, text: string): number {
  const s = p.ownerDocument.createElement('span')
  s.textContent = text
  s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'
  p.appendChild(s)
  const w = s.getBoundingClientRect().width
  s.remove()
  return w
}

/*
  Where the browser may break inside a word by itself, and what ending a line
  there costs (as a share of measure squared): after a hyphen or en dash,
  before and after an em dash, after a zero-width space. A line starting
  just after a click-to-edit marker would usually start with punctuation,
  so those cost the most.
*/
function freePoints(text: string): {at: number; cost: number}[] {
  const out = new Map<number, number>()
  for (let i = 1; i < text.length - 1; i++) {
    const c = text[i]
    if ((c === '-' || c === '\u2013') && /\p{L}/u.test(text[i - 1])) out.set(i + 1, 0.02)
    else if (c === '\u2014') { out.set(i, 0.02); out.set(i + 1, 0.02) }
    else if (c === '\u200B' && !out.has(i)) out.set(i + 1, 1) // one per run of markers is enough
  }
  return [...out].map(([at, cost]) => ({at, cost}))
}

export function restoreParagraph(p: HTMLElement): void {
  unhang(p)
  for (const t of textNodes(p)) {
    const o = originals.get(t)
    if (o !== undefined && t.data !== o) t.data = o
  }
  p.style.hyphens = ''
  p.style.letterSpacing = ''
  p.style.wordSpacing = ''
  p.style.textAlign = ''
  if (!p.getAttribute('style')) p.removeAttribute('style')
}

/*
  HANGING PUNCTUATION (InDesign's optical margin alignment): a quote that starts a line stands out in the left margin,
  and in justified words a stop, comma or quote that ends one stands out in the right, so both edges look straight.
  Each such mark gets a span of its own with a margin as wide as itself; undone if it moves a line.
*/
const OPENS = /["'\u201C\u2018]/
const CLOSES = /["'.,\u201D\u2019-]/
const hung = new WeakMap<HTMLElement, Node[]>() // what was split off or put in, to take out again

function unhang(p: HTMLElement): void {
  for (const n of hung.get(p) ?? []) n.parentNode?.removeChild(n)
  hung.delete(p)
}

function hang(p: HTMLElement, nodes: Text[], lines: {at: number; from: number; end: number}[], map: {out: string[]; owner: number[]; landed: number[]}): void {
  const right = getComputedStyle(p).textAlign === 'justify'
  const marks: {node: number; at: number; side: 'marginLeft' | 'marginRight'}[] = []
  lines.forEach((l, i) => {
    if (OPENS.test(nodes[l.at].data[l.from] ?? '')) marks.push({node: l.at, at: l.from, side: 'marginLeft'})
    if (!right || i === lines.length - 1) return
    let k = l.end - 1
    while (k > 0 && (!map.out[k] || /\s/.test(map.out[k]))) k--
    if (CLOSES.test(nodes[map.owner[k]].data[map.landed[k]] ?? '')) marks.push({node: map.owner[k], at: map.landed[k], side: 'marginRight'})
  })
  if (!marks.length) return
  const before = drawnLines(p).count
  const whole = new Map(marks.map((m) => [nodes[m.node], nodes[m.node].data]))
  const made: Node[] = []
  const range = p.ownerDocument.createRange()
  // last first: splitting a node leaves the places before the cut where they were
  for (const m of marks.sort((a, b) => b.node - a.node || b.at - a.at)) {
    const node = nodes[m.node]
    range.setStart(node, m.at)
    range.setEnd(node, m.at + 1)
    const width = range.getBoundingClientRect().width
    const tail = node.splitText(m.at + 1)
    const mark = node.splitText(m.at)
    const span = p.ownerDocument.createElement('span')
    span.dataset.hang = ''
    span.style[m.side] = `${-width}px`
    mark.replaceWith(span)
    span.append(mark)
    made.push(span, tail)
  }
  hung.set(p, made)
  if (drawnLines(p).count === before) return
  unhang(p) // a line moved: leave every mark where it was
  for (const [node, data] of whole) node.data = data
}

/* Lines as drawn: runs of client rects that overlap vertically. */
function drawnLines(p: HTMLElement): {count: number; right: number} {
  const r = p.ownerDocument.createRange()
  r.selectNodeContents(p)
  const rects = [...r.getClientRects()].filter((x) => x.width > 0.5).sort((a, b) => a.top - b.top)
  let count = 0
  let bottom = -Infinity
  let right = -Infinity
  for (const x of rects) {
    if (x.top >= bottom - 1) { count++; bottom = x.bottom } else bottom = Math.max(bottom, x.bottom)
    right = Math.max(right, x.right)
  }
  return {count, right}
}

/*
  One rule everywhere (Chris, 2 Jan 2027): hyphens in shorter words, a cheaper hyphen than the breaker's own, and a
  small paragraph-wide change to letter-spacing and word spacing (the same on every line, so it reads as even). Each
  combination is planned and the smoothest rag wins; the plain setting is kept unless another is clearly better.
  A paragraph justified by its stylesheet is measured ragged, then justified along the lines chosen.
*/
const LETTER = [0, -0.01, 0.01] // em
const WORD = [0, -0.04, 0.04, -0.08, 0.08] // share of a space
const CLEARLY_BETTER = 0.97

export function composeParagraph(p: HTMLElement, patterns: (w: string) => string): boolean {
  try {
    restoreParagraph(p)
    if (p.querySelector('br, img, picture, svg, video, iframe, input, button')) return false
    p.style.textAlign = 'left' // justified spaces would be measured stretched
    const nodes = textNodes(p)
    for (const t of nodes) if (!originals.has(t)) originals.set(t, t.data)
    const full = nodes.map((t) => t.data).join('')
    // Which node each character belongs to, and where it sits in that node.
    const owner: number[] = []
    const offset: number[] = []
    nodes.forEach((t, i) => { for (let k = 0; k < t.data.length; k++) { owner.push(i); offset.push(k) } })
    const range = p.ownerDocument.createRange()
    const measureRange = (s: number, e: number) => {
      let w = 0
      for (let a = s; a < e; ) {
        let b = a
        while (b < e && owner[b] === owner[a]) b++
        range.setStart(nodes[owner[a]], offset[a])
        range.setEnd(nodes[owner[a]], offset[b - 1] + 1)
        for (const r of range.getClientRects()) w += r.width // a word the browser hyphenated across two lines has two rects
        a = b
      }
      return w
    }
    const cs = getComputedStyle(p)
    const measure = p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - SAFETY
    const spans = [...full.matchAll(/[^ \t\n\r]+/g)].map((m) => ({s: m.index!, e: m.index! + m[0].length}))
    if (spans.length < 2) return false
    const rules = {minWord: 5, before: 2, after: 3}
    const measureAll = () => {
      const hyphen = glyphWidth(p, '-')
      const words: Word[] = spans.map(({s, e}) => {
        const text = full.slice(s, e)
        const soft = hyphenPoints(text, patterns, rules).map((at) => ({at, width: measureRange(s, s + at) + hyphen, restWidth: measureRange(s + at, e)}))
        const free = freePoints(text).map(({at, cost}) => ({at, width: measureRange(s, s + at), restWidth: measureRange(s + at, e), free: true, cost: cost * measure * measure}))
        return {width: measureRange(s, e), hyphens: [...soft, ...free].sort((a, b) => a.at - b.at)}
      })
      // A space as drawn: the commonest gap between two words on the same line.
      const gaps = spans.slice(1).map((_, i) => measureRange(spans[i].e, spans[i].e + 1)).filter((w) => w > 0).sort((x, y) => x - y)
      return {words, space: gaps.length ? gaps[gaps.length >> 1] : glyphWidth(p, '\u00A0')}
    }
    let chosen: {cost: number; breaks: Break[]; words: Word[]; letter: number; word: number} | null = null
    for (const letter of LETTER) {
      p.style.letterSpacing = letter ? `${letter}em` : ''
      const {words, space} = measureAll()
      for (const k of WORD) {
        const plan = planBreaks(words, {measure, space: space + k * space, hyphenCost: measure * measure * 0.01})
        if (plan && (!chosen || plan.cost < chosen.cost * CLEARLY_BETTER)) chosen = {...plan, words, letter, word: k * space}
      }
    }
    if (!chosen) { restoreParagraph(p); return false }
    const {words, breaks} = chosen
    p.style.letterSpacing = chosen.letter ? `${chosen.letter}em` : ''
    p.style.wordSpacing = chosen.word ? `${chosen.word.toFixed(3)}px` : ''

    // What each character becomes: kept, a no-break space, dropped (extra spaces in a run), or a soft hyphen before it.
    const out = full.split('')
    const endsLine = new Set(breaks.filter((b) => b.hyphen === null).map((b) => b.word))
    for (let i = 0; i < spans.length - 1; i++) {
      if (endsLine.has(i)) continue
      for (let k = spans[i].e; k < spans[i + 1].s; k++) out[k] = k === spans[i].e ? NBSP : ''
    }
    for (const b of breaks) if (b.hyphen !== null && !words[b.word].hyphens[b.hyphen].free) {
      const k = spans[b.word].s + words[b.word].hyphens[b.hyphen].at
      out[k] = SHY + out[k]
    }
    const next = nodes.map(() => '')
    const landed: number[] = [] // where each original character sits in its node's new text
    out.forEach((c, k) => {
      landed[k] = next[owner[k]].length + (c.startsWith(SHY) ? 1 : 0)
      next[owner[k]] += c
    })
    nodes.forEach((t, i) => { if (t.data !== next[i]) t.data = next[i] })
    p.style.hyphens = 'manual'

    // Where each planned line starts, and how far down the page that character was drawn.
    const starts = [spans[0].s, ...breaks.map((b) => (b.hyphen === null ? spans[b.word + 1].s : spans[b.word].s + words[b.word].hyphens[b.hyphen].at))]
    const topOf = (k: number) => {
      for (; k < full.length; k++) {
        if (!out[k]) continue
        range.setStart(nodes[owner[k]], landed[k])
        range.setEnd(nodes[owner[k]], landed[k] + 1)
        // The last rect: right after a break the browser also reports an empty one at the end of the line before.
        const rs = range.getClientRects()
        if (rs.length) return rs[rs.length - 1].top
      }
      return Infinity
    }
    const tops = starts.map(topOf)
    const inOrder = tops.every((t, i) => i === 0 || t > tops[i - 1] + 1)
    const drawn = drawnLines(p)
    const contentRight = p.getBoundingClientRect().left + p.clientWidth - parseFloat(cs.paddingRight)
    if (!inOrder || drawn.count !== breaks.length + 1 || drawn.right > contentRight + 0.5) {
      restoreParagraph(p)
      return false
    }
    p.style.textAlign = ''
    hang(p, nodes, starts.map((k, i) => ({at: owner[k], from: landed[k], end: i + 1 < starts.length ? starts[i + 1] : full.length})), {out, owner, landed})
    return true
  } catch {
    restoreParagraph(p)
    return false
  }
}
