import type {Layout} from './types'

/*
  A layout as the body of a blog post: one placeholder block per piece, in
  reading order (top to bottom, then left to right). Text and headings become
  paragraphs and an h2; pictures and video become empty image blocks to fill.
  Placeholders only - no assets, no real text - so it is safe in the public
  dataset.
*/
let n = 0
const key = () => `lay${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const para = (style: string, text: string) => ({_type: 'block', _key: key(), style, markDefs: [], children: [{_type: 'span', _key: key(), text, marks: []}]})

export function layoutToPostBody(layout: Layout): unknown[] {
  const boxes = [...layout.boxes].sort((a, b) => a.y - b.y || a.x - b.x)
  const out: unknown[] = []
  for (const b of boxes) {
    if (b.kind === 'head') out.push(para('h2', 'Heading'))
    else if (b.kind === 'text') out.push(para('normal', 'Text'))
    else if (b.kind === 'image' || b.kind === 'video') out.push({_type: 'image', _key: key()})
  }
  return out
}
