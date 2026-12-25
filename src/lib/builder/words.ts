/*
  WORDS TYPED ON THE PAGE (Pages builder). Pure; only Studio uses it. A text is a list of paragraphs, each a run of
  words with marks (strong, em, or the key of a link). The browser is given them as HTML and gives back what it has after
  typing; these turn one into the other. A paragraph nobody touched comes back as the very same object.
*/
export interface Run {text: string; marks: string[]}
export interface Typed {key: string | null; runs: Run[]; head?: boolean; list?: boolean; /** where the links typed in it go, by their key */ links?: Record<string, string>} // head, list: what the paragraph still is, after typing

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
const TAG: Record<string, string> = {strong: 'b', em: 'i'}
/** The paragraphs as HTML. A link is `<a data-link>`: it goes nowhere while typing. */
export const toHtml = (body: any[]): string =>
  body.map((b, i) => `<p data-para="${esc(String(b._key ?? i))}"${isHead(b) ? ' data-h=""' : ''}${b.listItem ? ` data-list="${b.listItem === 'number' ? 'number' : ''}"` : ''}>${runsOf(b).map((r) => r.marks.reduce((h, m) => (TAG[m] ? `<${TAG[m]}>${h}</${TAG[m]}>` : `<a data-link="${esc(m)}" data-to="${esc(String(b.markDefs?.find((d: any) => d._key === m)?.href ?? ''))}" style="text-decoration:underline">${h}</a>`), esc(r.text))).join('') || '<br>'}</p>`).join('')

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
    const unhead = isHead(from) && t.head === false
    const tohead = !isHead(from) && t.head === true // made a heading while typing; posts write theirs as h2
    const unlist = !!from.listItem && t.list === false
    if (!fresh && !unhead && !tohead && !unlist && !moved.length && runs.length === old.length && runs.every((r, i) => r.text === old[i].text && same(r.marks, old[i].marks))) return from
    const key = fresh ? newKey() : from._key
    const {listItem, level, ...plain} = from
    return {...(unlist ? plain : from), ...(unhead && {style: 'normal'}), ...(tohead && {style: 'h2'}), _key: key, children: (runs.length ? runs : [{text: '', marks: []}]).map((r, i) => ({_type: 'span', _key: (!fresh && from.children[i]?._key) || `${key}s${i}`, text: r.text, marks: r.marks})), markDefs: defs.filter((d) => runs.some((r) => r.marks.includes(d._key)))}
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
