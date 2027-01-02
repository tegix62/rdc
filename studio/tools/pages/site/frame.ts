/*
  The frame the site's drawing stands in, and where everything in it landed. Plain DOM work, no React: the page is put
  in (`put`), the site's own scripts that lay a page out are run on it (`hydrate`), and each block and item is read
  back as a box (`measure`) for the picking, typing and dragging on top (PageCanvas).
*/
import {alignTops} from '../../../../src/lib/layout/tops'
import {setUp as mosaic} from '../../../../src/scripts/mosaic'
import {setUp as gather} from '../../../../src/scripts/gather-block'
import {wireStrips} from '../../../../src/scripts/strips'
import {fitPostPage} from '../../../../src/lib/layout/postBaseline'
import {composeParagraph} from '../../../../src/lib/compose/paragraph'
import {hyphenateSync} from 'hyphen/en-us'
import {initContactForm} from '../../../../src/lib/contactForm'
import {PLAIN} from '../../../../src/lib/plain'
import {readableOn} from '../../../../src/lib/color'
import globalCss from '../../../../src/styles/global.css?inline'
import fontsCss from '../../../../src/styles/fonts.css?inline'
import interCss from '../../../node_modules/@fontsource-variable/inter-tight/index.css?inline'

/* `vh` is the window's height on the site; the frame is as tall as its whole page, so it is told what a screen is. */
/* Nothing inside url(): an embedded font is letters and figures, and one of them spells a height. */
const screens = (css: string) => css.replace(/url\([^)]*\)|(\d*\.?\d+)(?:s|d|l)?vh\b/g, (all, n) => (n === undefined ? all : `calc(${n} * var(--screen, 1vh))`))

/** How the site wraps a page's blocks, by what the page is. */
export interface Wrap {kind: 'caseStudy' | 'whole' | 'video' | 'own' | 'post'; color?: string; title?: string; /** no block has a heading: the name is there for a screen reader */ hidden?: boolean}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

function wrapped(wrap: Wrap, html: string): string {
  const name = esc(wrap.title ?? '')
  if (wrap.kind === 'post') return html
  if (wrap.kind === 'caseStudy') {
    const fg = wrap.color ? readableOn(wrap.color) : null
    const style = wrap.color ? `--work-accent: ${esc(wrap.color)};${fg ? `--work-accent-fg: ${fg}` : ''}` : ''
    return `<div class="work-band full-bleed" style="${style}"><div class="work-band__inner">${html}</div></div>`
  }
  if (wrap.kind === 'own') return `<div class="vp"><h1 class="vp__title">${name}</h1><div class="page-sections">${html}</div></div>`
  const whole = `${wrap.hidden ? `<h1 class="visually-hidden">${name}</h1>` : ''}<div class="page-sections page-sections--whole">${html}</div>`
  return wrap.kind === 'video' ? `<div class="vp">${whole}</div>` : whole
}

/* what Pages needs of its own: the frame never scrolls or catches a press, and a block that draws nothing keeps a place */
const OWN = `html,body{margin:0;overflow:hidden;background:transparent!important}
main.wrap{background:transparent}
.work-band{background:transparent!important}
[data-nothing]{height:160px}
@media (max-width:40rem){.is-strip [data-empty]{height:min(var(--strip-h),calc(88vw / var(--ar,1)));aspect-ratio:var(--ar)}}
.strip-rule{pointer-events:none}
/* a post: its words hide the grid lines behind them, and a paragraph with none keeps its line */
.layout-post__cell>.prose{background:var(--color-white)}
.blog-article .prose p:empty{min-height:1.5em}
.blog-article [data-hole]{height:160px;margin:2rem 0}
/* the frame never scrolls: nothing waits to be scrolled to */
.card,.blog-article .prose{animation:none!important}`

/** Makes the frame's document ready; `screen`: the height of the window it stands for. */
export function prepare(doc: Document): void {
  if (doc.getElementById('site-css')) return
  doc.open()
  doc.write(`<!doctype html><html lang="en"${PLAIN ? ' data-plain' : ''}><head><meta charset="utf-8"></head><body><main class="wrap" id="main-content"></main></body></html>`)
  doc.close()
  const style = doc.createElement('style')
  style.id = 'site-css'
  doc.head.append(style)
}

export function put(doc: Document, html: string, wrap: Wrap, screen: number): void {
  prepare(doc)
  const own = [...((globalThis as any).__siteCss ?? [])].join('\n')
  const css = screens(`${interCss}\n${fontsCss}\n${globalCss}\n${own}`) + `\n${OWN}\n:root{--screen:${screen / 100}px}`
  const style = doc.getElementById('site-css')!
  if (style.textContent !== css) style.textContent = css
  const main = doc.getElementById('main-content')!
  const next = doc.createElement('template')
  next.innerHTML = screens(wrapped(wrap, html))
  const fresh = doc.importNode(next.content, true)
  /* A block that is as it was keeps its element, so its pictures and players do not start again */
  const old = new Map<string, Element>()
  for (const e of Array.from(main.querySelectorAll('[data-k]'))) old.set(`${e.getAttribute('data-k')}\n${(e as any).__source}`, e)
  for (const [key, el] of marked(fresh, 'k')) {
    const source = el.outerHTML
    const was = old.get(`${key}\n${source}`)
    if (was) el.replaceWith(was)
    else { el.setAttribute('data-k', key); (el as any).__source = source }
  }
  main.replaceChildren(fresh)
}

/* The element each comment names: the one after it, or a place kept for a block that draws nothing. */
function marked(root: Node, what: 'k' | 'i' | 'c' | 'p'): [string, HTMLElement][] {
  const doc = root.ownerDocument ?? (root as Document)
  const walker = doc.createTreeWalker(root, 128 /* comments */)
  const marks: Comment[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n as Comment).data.startsWith(`${what}:`)) marks.push(n as Comment)
  return marks.map((c) => {
    let next = c.nextSibling
    while (next && next.nodeType === 3 && !next.textContent?.trim()) next = next.nextSibling
    if (!next || next.nodeType !== 1) {
      const empty = doc.createElement('div')
      empty.setAttribute('data-nothing', '')
      empty.className = 'work-section'
      c.after(empty)
      next = empty
    }
    return [c.data.slice(2), next as HTMLElement]
  })
}

/** The faces a post's words and headings are set in, loaded: lines chosen and boxes read before then are by the wrong
   widths. Safari's engine says it is ready while they are still on their way, so they are asked for by name. */
export const fontsIn = (doc: Document): Promise<unknown> => Promise.all(['400 16px "Gothic A1"', '700 16px "Gothic A1"', 'italic 400 16px "Gothic A1"', '700 16px "Inter Tight Variable"']
  .map((face) => doc.fonts?.load(face, 'Aa0\u2019\u201c\u2014').catch(() => {})))

/** What the site's scripts do once a page is up: Mosaic and Gather laid out, strips marked, pieces put on lines. */
export function hydrate(doc: Document): void {
  for (const [key, el] of marked(doc.getElementById('main-content')!, 'i')) el.setAttribute('data-i', key)
  for (const img of Array.from(doc.querySelectorAll('img'))) img.loading = 'eager'
  for (const v of Array.from(doc.querySelectorAll('video'))) v.preload = 'metadata'
  for (const [selector, setUp] of [['[data-mosaic]', mosaic], ['[data-gather]', gather]] as const)
    for (const block of Array.from(doc.querySelectorAll<HTMLElement>(selector))) if (block.dataset.ready === undefined) { block.dataset.ready = ''; setUp(block) }
  wireStrips(doc)
  /* a post's paragraphs broken into lines as the post page breaks them (ParagraphComposer); its fonts are in (`fontsIn`) */
  const article = doc.querySelector<HTMLElement>('.blog-article')
  if (article && article.dataset.composed === undefined) {
    article.dataset.composed = ''
    const narrow = !!doc.defaultView?.matchMedia('(max-width: 40rem)')?.matches
    for (const p of Array.from(article.querySelectorAll<HTMLElement>('.prose p'))) composeParagraph(p, hyphenateSync, narrow)
  }
  const grid = doc.querySelector<HTMLElement>('.layout-post__grid')
  if (grid && grid.dataset.fit === undefined) { grid.dataset.fit = ''; fitPostPage(doc) }
  const form = doc.getElementById('contact-form')
  if (form && form.dataset.ready === undefined) { form.dataset.ready = ''; initContactForm(doc) }
  align(doc)
}

/* A piece being carried is read where it belongs (putting it back changes no size, so nothing would read it again).
   Returns what picks it up again. */
function putDown(doc: Document): () => void {
  const carried = Array.from(doc.querySelectorAll<HTMLElement>('[data-k], [data-i], .layout-post__cell, .prose > *, .blog-hero-img')).filter((e) => e.style.translate).map((e) => [e, e.style.translate] as const)
  for (const [e] of carried) e.style.translate = ''
  return () => { for (const [e, to] of carried) e.style.translate = to }
}

/* A block the site draws with no height (Work with nothing featured) still needs a place to be picked. Asked again each
   time the page is read: before its pictures are in, a block that does draw has no height either. (One with nothing
   inside is the place `marked` made.) */
function keepPlaces(doc: Document): void {
  for (const e of Array.from(doc.querySelectorAll<HTMLElement>('[data-k]'))) {
    if (!e.childElementCount) continue
    e.removeAttribute('data-nothing')
    if (!e.offsetHeight) e.setAttribute('data-nothing', '')
  }
}

export function align(doc: Document): void {
  keepPlaces(doc)
  const carry = putDown(doc)
  for (const e of Array.from(doc.querySelectorAll<HTMLElement>('.page-sections, .work-band__inner'))) {
    const grid = e.querySelector<HTMLElement>(':scope > .work-section--layout-pages .layout-post__grid')
    if (grid) alignTops(grid)
    else if (!e.querySelector(':scope > .work-section--layout')) alignTops(e)
  }
  carry()
}

export interface Box {x: number; y: number; w: number; h: number}
export interface ItemBox extends Box {cap: number; capAt?: number}
export interface Measured {box: Box; /** drawn nothing: the tool draws what stands for it */ nothing: boolean; /** how far onto its line it was moved */ nudge: number; /** the paragraphs of its words */ paras: Box[]; /** the colours the site gives its words and its heading, for typing over them */ ink: string; headInk?: string; /** where the first line of its words sits */ base?: number; /** a row's heading */ head?: Box; items: Map<string, ItemBox & {paras: Box[]}>; strip?: number}
export interface Sizes {height: number; blocks: Map<string, Measured>; post?: PostSizes}

/** A piece of a post's words, picture or player, as the site drew it. */
export interface Para extends Box {size: number; line: number; after: number; ink: string; el: HTMLElement}
export interface PostSizes {
  /** by the key of the body item */ paras: Map<string, Para>
  /** on a layout: each box, by the key of the first item in it */ cells: Map<string, Box & {el: HTMLElement}>
  title?: Box; hero?: Box
  /** the layout's grid */ grid?: Box
  /** the room between the page's margins */ frame: Box
  /** where the post ends */ end: number
  /** the elements of the body items that are blocks, to move or hide */ blocks: Map<string, HTMLElement>
}

function postSizes(doc: Document): PostSizes | undefined {
  const article = doc.querySelector<HTMLElement>('.blog-article')
  if (!article) return undefined
  const view = doc.defaultView!
  const paras = new Map<string, Para>()
  for (const [keys, prose] of marked(article, 'p')) {
    const parts = Array.from(prose.querySelectorAll<HTMLElement>(':scope > :not(ul, ol), li'))
    keys.split(',').forEach((key, i) => {
      const el = parts[i]
      if (!el) return
      const s = view.getComputedStyle(el)
      paras.set(key, {...boxOf(el), el, size: parseFloat(s.fontSize), line: parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5, after: parseFloat(s.marginBottom) || parseFloat(view.getComputedStyle(el.parentElement!).marginBottom) || 0, ink: s.color})
    })
  }
  const cells = new Map(marked(article, 'c').map(([k, el]) => [k, {...boxOf(el), el}]))
  const one = (sel: string) => { const e = article.querySelector(sel); return e ? boxOf(e) : undefined }
  const main = doc.getElementById('main-content')!, pad = view.getComputedStyle(main), outer = boxOf(main)
  const x = outer.x + parseFloat(pad.paddingLeft), w = outer.w - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)
  return {paras, cells, title: one('.blog-header h1'), hero: one('.blog-hero-img'), grid: one('.layout-post__grid'), frame: {x, y: outer.y, w, h: outer.h}, end: boxOf(article).y + boxOf(article).h,
    blocks: new Map(Array.from(article.querySelectorAll<HTMLElement>('[data-k]')).map((e) => [e.dataset.k!, e]))}
}

const boxOf = (e: Element): Box => { const r = e.getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height} }

/* The paragraphs of a text, as its body has them: each line of a list is one. */
const parasOf = (e: Element): Box[] => Array.from(e.querySelectorAll(':scope :is(p, li, blockquote, h2:not(.t-h3), h3, h4)')).filter((p) => !p.parentElement?.closest('li, blockquote, figcaption')).map(boxOf)

function baseOf(words: Element): number | undefined {
  const first = words.querySelector('p')
  if (!first) return undefined
  const probe = words.ownerDocument.createElement('i')
  probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
  first.prepend(probe)
  const y = probe.getBoundingClientRect().bottom
  probe.remove()
  return y
}

export function measure(doc: Document): Sizes {
  const carry = putDown(doc)
  const blocks = new Map<string, Measured>()
  for (const e of Array.from(doc.querySelectorAll<HTMLElement>('[data-k]'))) {
    const head = e.querySelector(':scope > .media-row__heading, .work-section--text > :is(h1, h2.t-h3)') ?? (e.matches('.work-section--text') ? e.querySelector(':scope > :is(h1, h2.t-h3)') : null)
    const row = e.querySelector<HTMLElement>('.media-row__items')
    const items = new Map<string, ItemBox & {paras: Box[]}>()
    const slid = row?.scrollLeft ?? 0
    for (const figure of Array.from(e.querySelectorAll<HTMLElement>('[data-i]'))) {
      const box = boxOf(figure), caption = figure.querySelector(':scope > figcaption')
      const capAt = caption ? boxOf(caption).y : undefined
      const picture = capAt === undefined ? box.h : Math.max(0, capAt - box.y - parseFloat(doc.defaultView!.getComputedStyle(caption!).marginTop || '0'))
      items.set(figure.dataset.i!, {...box, x: box.x + slid, h: picture, cap: box.h - picture, capAt, paras: parasOf(figure)})
    }
    const strip = row && row.scrollWidth - row.clientWidth > 1 ? row.scrollWidth : undefined
    const words = e.matches('.work-section--text') ? e : e.querySelector(':scope > .work-section--text')
    const colour = (x: Element) => doc.defaultView!.getComputedStyle(x).color
    blocks.set(e.dataset.k!, {base: words ? baseOf(words) : undefined, ink: colour(words?.querySelector('p') ?? e), headInk: head ? colour(head) : undefined, box: boxOf(e), nothing: e.hasAttribute('data-nothing'), nudge: parseFloat(e.style.top) || 0, paras: words ? parasOf(words) : [], head: head ? boxOf(head) : undefined, items, strip})
  }
  const height = Math.ceil(doc.getElementById('main-content')!.getBoundingClientRect().bottom)
  const post = postSizes(doc)
  carry()
  return {height, blocks, post}
}
