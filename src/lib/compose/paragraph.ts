/*
  Sets one paragraph's line breaks in place, on the page.

  Each word is measured with its own font (a link or an italic is measured as
  drawn), the breaks are chosen for the whole paragraph (breaks.ts), and they
  are locked without touching the paragraph's structure: inside a line, spaces
  become no-break spaces; at a chosen hyphen, a soft hyphen goes in; spaces
  at the chosen breaks stay ordinary. Only the text of text nodes changes, so
  links and emphasis are untouched.

  The original text of every node is kept and always composed from, so
  setting a paragraph again at a new width never builds on the last setting.

  The guard: after setting, the lines drawn must match the plan and none may
  overflow. If not, or if anything throws, the paragraph is put back exactly
  as it was and left to the browser.
*/
import {chooseBreaks, type Word} from './breaks'
import {hyphenPoints, NBSP, SHY} from './hyphenRules'

const originals = new WeakMap<Text, string>()
const SAFETY = 0.985 // compose a little under the width: canvas does not see ligatures or oldstyle figures
let ctx: CanvasRenderingContext2D | null = null

function textNodes(p: HTMLElement): Text[] {
  const out: Text[] = []
  const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n as Text)
  return out
}

function fontOf(el: Element): {font: string; spacing: string} {
  const cs = getComputedStyle(el)
  return {font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, spacing: cs.letterSpacing}
}

function widthOf(text: string, f: {font: string; spacing: string}): number {
  ctx ??= document.createElement('canvas').getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.font = f.font
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = f.spacing === 'normal' ? '0px' : f.spacing
  return ctx.measureText(text).width
}

export function restoreParagraph(p: HTMLElement): void {
  for (const t of textNodes(p)) {
    const o = originals.get(t)
    if (o !== undefined && t.data !== o) t.data = o
  }
  p.style.hyphens = ''
  if (!p.getAttribute('style')) p.removeAttribute('style')
}

/* Lines as drawn: runs of client rects that overlap vertically. */
function drawnLines(p: HTMLElement): {count: number; right: number} {
  const r = document.createRange()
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

export function composeParagraph(p: HTMLElement, patterns: (w: string) => string): boolean {
  try {
    restoreParagraph(p)
    const nodes = textNodes(p)
    for (const t of nodes) if (!originals.has(t)) originals.set(t, t.data)
    const full = nodes.map((t) => t.data).join('')
    // Which node, and which font, each character belongs to.
    const owner: number[] = []
    nodes.forEach((t, i) => { for (let k = 0; k < t.data.length; k++) owner.push(i) })
    const fonts = nodes.map((t) => fontOf(t.parentElement ?? p))
    const measureRange = (s: number, e: number) => {
      let w = 0
      for (let a = s; a < e; ) {
        let b = a
        while (b < e && owner[b] === owner[a]) b++
        w += widthOf(full.slice(a, b), fonts[owner[a]])
        a = b
      }
      return w
    }

    const spans = [...full.matchAll(/[^ \t\n\r]+/g)].map((m) => ({s: m.index!, e: m.index! + m[0].length}))
    if (spans.length < 2) return false
    const words: Word[] = spans.map(({s, e}) => ({
      width: measureRange(s, e),
      hyphens: hyphenPoints(full.slice(s, e), patterns).map((at) => ({
        at,
        width: measureRange(s, s + at) + widthOf('-', fonts[owner[s + at]]),
        restWidth: measureRange(s + at, e),
      })),
    }))
    const cs = getComputedStyle(p)
    const measure = (p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) * SAFETY
    const breaks = chooseBreaks(words, {measure, space: widthOf(' ', fontOf(p))})
    if (!breaks) return false

    // What each character becomes: kept, a no-break space, dropped (extra spaces in a run), or a soft hyphen before it.
    const out = full.split('')
    const endsLine = new Set(breaks.filter((b) => b.hyphen === null).map((b) => b.word))
    for (let i = 0; i < spans.length - 1; i++) {
      if (endsLine.has(i)) continue
      for (let k = spans[i].e; k < spans[i + 1].s; k++) out[k] = k === spans[i].e ? NBSP : ''
    }
    for (const b of breaks) if (b.hyphen !== null) {
      const k = spans[b.word].s + words[b.word].hyphens[b.hyphen].at
      out[k] = SHY + out[k]
    }
    const next = nodes.map(() => '')
    out.forEach((c, k) => { next[owner[k]] += c })
    nodes.forEach((t, i) => { if (t.data !== next[i]) t.data = next[i] })
    p.style.hyphens = 'manual'

    const drawn = drawnLines(p)
    const contentRight = p.getBoundingClientRect().left + p.clientWidth - parseFloat(cs.paddingRight)
    if (drawn.count !== breaks.length + 1 || drawn.right > contentRight + 0.5) {
      restoreParagraph(p)
      return false
    }
    return true
  } catch {
    restoreParagraph(p)
    return false
  }
}
