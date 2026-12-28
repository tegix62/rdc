/*
  WORDS TYPED ON THE PAGE (Pages builder). Pure; only Studio uses it. A text is a list of paragraphs, each a run of
  words with marks (strong, em, or the key of a link). The browser is given them as HTML and gives back what it has after
  typing; these turn one into the other. A paragraph nobody touched comes back as the very same object.
*/
export interface Run {text: string; marks: string[]}
/* head, quote, list: what the paragraph is after typing; left out, it stays what it was. `true`: the usual one of its kind. */
export interface Typed {key: string | null; runs: Run[]; head?: boolean | string; quote?: boolean; list?: boolean | 'bullet' | 'number'; /** where the links typed in it go, by their key */ links?: Record<string, string>}

/** Can these be typed on the page? Paragraphs of words only (a picture or a note inside them is for the form). */
export const canType = (body: any): boolean =>
  Array.isArray(body) && body.length > 0 && body.every((b) => b?._type === 'block' && Array.isArray(b.children) && b.children.every((c: any) => c?._type === 'span'))

const same = (a: string[], b: string[]) => a.length === b.length && a.every((m) => b.includes(m))
/** Neighbours with the same marks are one run; empty ones go. */
const tidy = (runs: Run[]): Run[] => runs.reduce<Run[]>((out, r) => {
  const last = out[out.length - 1]
  if (!r.text) return out
  if (last && same(last.marks, r.marks)) last.text += r.text
  else out.push({text: r.text, marks: [...r.marks]})
  return out
}, [])
export const runsOf = (b: any): Run[] => tidy((b?.children ?? []).map((c: any) => ({text: String(c?.text ?? ''), marks: c?.marks ?? []})))

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const HEAD = /^h[1-6]$/
export const isHead = (b: any): boolean => HEAD.test(b?.style ?? '')
/* the marks that are not links. Underline, strike and code are never added here, but what has them keeps them. */
const TAG: Record<string, string> = {strong: 'b', em: 'i', underline: 'u', 'strike-through': 's', code: 'code'}
/** What a paragraph is besides words, as the attributes it carries on the page: data-h ('' h2, '3' h3, and so on), data-q a
    quote, data-list ('' bullets, 'number'). */
export const styleAttrs = (b: any): {'data-h'?: string; 'data-q'?: string; 'data-list'?: string} => ({
  ...(isHead(b) && {'data-h': b.style === 'h2' ? '' : b.style.slice(1)}),
  ...(b?.style === 'blockquote' && {'data-q': ''}),
  ...(b?.listItem && {'data-list': b.listItem === 'number' ? 'number' : ''}),
})
/** Words with their marks as HTML, every letter escaped. A link is `<a data-link>`: it goes nowhere while typing. */
export const runsHtml = (runs: Run[], href: (mark: string) => string): string =>
  runs.map((r) => r.marks.reduce((h, m) => (TAG[m] ? `<${TAG[m]}>${h}</${TAG[m]}>` : `<a data-link="${esc(m)}" data-to="${esc(href(m))}" style="text-decoration:underline">${h}</a>`), esc(r.text))).join('')

/** The paragraphs as HTML. */
export const toHtml = (body: any[]): string =>
  body.map((b, i) => `<p data-para="${esc(String(b._key ?? i))}"${Object.entries(styleAttrs(b)).map(([k, v]) => ` ${k}="${v}"`).join('')}>${runsHtml(runsOf(b), (m) => String(b.markDefs?.find((d: any) => d._key === m)?.href ?? '')) || '<br>'}</p>`).join('')

/** What was typed, put back into the paragraphs. One split in two gives its style to both; a new one gets `newKey()`. */
export function fromTyped(body: any[], typed: Typed[], newKey: () => string): any[] {
  const used = new Set<string>()
  let from = body[0]
  const out = typed.map((t) => {
    const was = body.find((b, i) => String(b._key ?? i) === t.key)
    if (was) from = was
    const fresh = !was || used.has(t.key!)
    if (was) used.add(t.key!)
    const kept = from.children.some((c: any) => String(c.text ?? '').includes('\u00a0'))
    const had: any[] = from.markDefs ?? [], moved = Object.entries(t.links ?? {}).filter(([k, href]) => href && had.find((d) => d._key === k)?.href !== href)
    const defs = had.map((d) => { const to = moved.find(([k]) => k === d._key); return to ? {...d, href: to[1]} : d }).concat(moved.filter(([k]) => !had.some((d) => d._key === k)).map(([k, href]) => ({_type: 'link', _key: k, href})))
    const runs = tidy(t.runs.map((r) => ({text: kept ? r.text : r.text.replace(/\u00a0/g, ' '), marks: r.marks.filter((m) => TAG[m] || defs.some((d) => d._key === m))})))
    const old = runsOf(from)
    let style: string | undefined = from.style
    if (typeof t.head === 'string') style = t.head
    else if (t.head === true) style = isHead(from) ? style : 'h2'
    else if (t.quote) style = 'blockquote'
    else if ((t.head === false && isHead(from)) || (t.quote === false && style === 'blockquote')) style = 'normal'
    const list: string | undefined = t.list === false ? undefined : typeof t.list === 'string' ? t.list : t.list ? from.listItem ?? 'bullet' : from.listItem
    const restyled = (style ?? 'normal') !== (from.style ?? 'normal') || list !== from.listItem
    if (!fresh && !restyled && !moved.length && runs.length === old.length && runs.every((r, i) => r.text === old[i].text && same(r.marks, old[i].marks))) return from
    const key = fresh ? newKey() : from._key
    const {listItem: _l, level, ...plain} = from
    return {...plain, ...(list && {listItem: list, level: level ?? 1}), ...(style !== from.style && {style}), _key: key, children: (runs.length ? runs : [{text: '', marks: []}]).map((r, i) => ({_type: 'span', _key: (!fresh && from.children[i]?._key) || `${key}s${i}`, text: r.text, marks: r.marks})), markDefs: defs.filter((d) => runs.some((r) => r.marks.includes(d._key)))}
  })
  /* the first paragraph keeps the first one's key, also when that one was rubbed out: a post's layout holds the box by it */
  if (out.length && !used.has(String(body[0]._key ?? 0))) out[0] = {...out[0], _key: body[0]._key}
  const next = out.length ? out : [{...body[0], children: [{_type: 'span', _key: `${body[0]._key}s0`, text: '', marks: []}], markDefs: []}]
  return next.length === body.length && next.every((b, i) => b === body[i]) ? body : next
}

/** Words stored as a plain string (a room's), as paragraphs to type in; a blank line parts them. The string is not changed. */
export const plainBody = (text: string): any[] =>
  text.split(/\n[ \t]*\n\s*/).map((p, i) => ({_type: 'block', _key: `p${i}`, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `p${i}s0`, text: p, marks: []}]}))
/** And back to the string it is stored as: the words alone, a blank line between paragraphs. */
export const plainText = (body: any[]): string => body.map((b) => runsOf(b).map((r) => r.text).join('')).filter((t) => t.trim()).join('\n\n')

/** A post's body with the words of one box typed anew. What stands among them (a picture, a blank paragraph not shown) keeps its place. */
export function putWords(list: any[], was: any[], next: any[]): any[] {
  const keys = new Set(was.map((b) => b._key))
  const groups = new Map<string, any[]>()
  let at: string = was[0]._key
  for (const b of next) {
    if (keys.has(b._key)) at = b._key
    groups.set(at, [...(groups.get(at) ?? []), b])
  }
  return list.flatMap((b) => (b?._type === 'block' && keys.has(b._key) ? groups.get(b._key) ?? [] : [b]))
}

/* How a list and a quote look where the words are drawn or typed on the page, under `at`: as the site draws them. */
export const listCss = (at: string): string => `
${at} [data-para][data-list]{display:list-item;margin-left:40px!important;list-style:disc outside}
${at} [data-para][data-list=number]{list-style-type:decimal}
${at} :not([data-list=number])+[data-list=number],${at} [data-list=number]:first-child{counter-set:list-item 1}
${at} [data-list=""]+[data-list=""],${at} [data-list=number]+[data-list=number]{margin-top:0!important}
${at} [data-para][data-q]{border-left:3px solid;padding-left:24px;font-style:italic}`

/* WHAT IS PASTED. A page's own HTML is never put into ours: it is read into these paragraphs, which hold only what can be
   typed here, and the words are written from them. `body` comes from DOMParser, which runs and loads nothing. */
export interface Pasted extends Typed {head: false | 'h2' | 'h3'; quote: boolean; list: false | 'bullet' | 'number'; links: Record<string, string>}
/** Where a link may go: a web or mail address, or a path on this site. `//` and `/\` would leave the site. */
export const safeLink = (href: string): boolean => /^(https?:\/\/|mailto:|\/(?![\/\\]))[^\u0000-\u0020]*$/i.test(href)
const DROPPED = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'HEAD', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'IMG', 'VIDEO', 'AUDIO', 'CANVAS', 'BUTTON', 'SELECT', 'TEXTAREA', 'INPUT'])
const BLOCKS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'TR', 'TD', 'TH', 'PRE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'DL', 'DT', 'DD', 'HR'])
type Kind = Pick<Pasted, 'head' | 'quote' | 'list'>

export function fromPasted(body: Node): Pasted[] {
  const out: Pasted[] = []
  let open: Pasted | null = null
  let links = 0
  const close = () => { open = null }
  const put = (text: string, marks: string[], kind: Kind, href?: [string, string]) => {
    if (!open) { if (!text.trim()) return; open = {key: null, runs: [], links: {}, ...kind}; out.push(open) }
    if (href) open.links[href[0]] = href[1]
    open.runs.push({text, marks: href ? [...marks, href[0]] : marks})
  }
  const walk = (n: Node, marks: string[], kind: Kind, href?: [string, string]) => {
    if (n.nodeType === 3) { put((n.textContent ?? '').replace(/[ \t\r\n\f]+/g, ' '), marks, kind, href); return }
    if (n.nodeType !== 1) return
    const el = n as HTMLElement, tag = el.tagName.toUpperCase(), css = el.getAttribute('style') ?? ''
    if (DROPPED.has(tag) || /mso-list:\s*ignore|display:\s*none/i.test(css)) return
    if (tag === 'BR') { close(); return }
    /* a style says more than the tag: Google Docs wraps all of it in a <b> that is not bold */
    const weight = /font-weight:\s*(\w+)/i.exec(css)?.[1], slant = /font-style:\s*(\w+)/i.exec(css)?.[1]
    const bold = weight ? /^(bold|bolder|[6-9]00)$/i.test(weight) : tag === 'B' || tag === 'STRONG' ? true : marks.includes('strong')
    const italic = slant ? /^(italic|oblique)$/i.test(slant) : tag === 'I' || tag === 'EM' ? true : marks.includes('em')
    let next = [...(bold && !kind.head ? ['strong'] : []), ...(italic ? ['em'] : [])]
    if (tag === 'A') { const to = (el.getAttribute('href') ?? '').trim(); href = safeLink(to) ? [`p${Date.now().toString(36)}l${(links++).toString(36)}`, to] : undefined }
    let at = kind
    const level = /^H([1-6])$/.exec(tag)?.[1]
    if (level) { at = {head: +level < 3 ? 'h2' : 'h3', quote: false, list: false}; next = next.filter((m) => m !== 'strong') }
    else if (tag === 'BLOCKQUOTE') at = {head: false, quote: true, list: false}
    else if (tag === 'LI') at = {head: false, quote: false, list: el.parentElement?.tagName === 'OL' ? 'number' : 'bullet'}
    else if (tag === 'P' && /mso-list:/i.test(css)) at = {head: false, quote: false, list: /^\s*(\d+|[a-z])[.)]/i.test(el.textContent ?? '') ? 'number' : 'bullet'} // Word's lists are paragraphs with a marker
    const block = BLOCKS.has(tag)
    /* a paragraph inside a list line or a quote is that line */
    if (block) close()
    el.childNodes.forEach((c) => walk(c, next, at, href))
    if (block) close()
  }
  body.childNodes.forEach((c) => walk(c, [], {head: false, quote: false, list: false}))
  return out.map((p) => {
    const runs = tidy(p.runs.map((r) => ({text: r.text.replace(/\u00a0/g, ' '), marks: r.marks})))
    if (runs.length) { runs[0].text = runs[0].text.replace(/^ +/, ''); const last = runs[runs.length - 1]; last.text = last.text.replace(/ +$/, '') }
    return {...p, runs: runs.filter((r) => r.text)}
  }).filter((p) => p.runs.some((r) => r.text.trim()))
}
