/*
  A page's pictures and text (sections[]) in the form the layout engine already reads for a post (postFlow.ts): a list
  where words are `block` items and everything else is one item that takes a picture box and is drawn by Sections.
  So a case study, a page or the home page can be put on a grid with the same dealing, placing and editing as a post.

  A text section gives its words as blocks (its heading first, as a heading block), so text is shared out across the
  layout's text boxes. A text section that carries anything else keeps whole, like every other block (a media row, a
  gather, the Mosaic block): it takes a box of its own and draws as it does on the page.
*/
const TEXT_KEYS = new Set(['_type', '_key', 'body', 'heading', 'label'])

export function sectionsToBody(sections: unknown): any[] {
  if (!Array.isArray(sections)) return []
  const out: any[] = []
  for (const s of sections) {
    if (!s || typeof s !== 'object' || typeof (s as any)._type !== 'string') continue
    const sec = s as any
    const wholeText = sec._type === 'textSection' && Array.isArray(sec.body) && Object.keys(sec).every((k) => TEXT_KEYS.has(k)) && sec.body.every((b: any) => b?._type === 'block')
    if (!wholeText) { out.push(sec); continue }
    const key = typeof sec._key === 'string' ? sec._key : 'text'
    if (typeof sec.heading === 'string' && sec.heading.trim()) {
      out.push({_type: 'block', _key: `${key}-h`, style: 'h2', markDefs: [], children: [{_type: 'span', _key: 's', text: sec.heading, marks: []}]})
    }
    out.push(...sec.body)
  }
  return out
}
