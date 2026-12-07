import type {Layout} from './types'
import {placedBoxes} from './postFlow'

/*
  A layout as the body of a blog post: one placeholder block per piece, in
  reading order (top to bottom, then left to right). Text becomes a
  paragraph; pictures and video become empty image blocks to fill. The head
  box is skipped: the post's own title is the head. Two text boxes in a row
  get a "Next box" line between them so the page can tell them apart.
  Placeholders only - no assets, no real text - so it is safe in the public
  dataset.
*/
let n = 0
const key = () => `lay${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const para = (style: string, text: string) => ({_type: 'block', _key: key(), style, markDefs: [], children: [{_type: 'span', _key: key(), text, marks: []}]})

export function layoutToPostBody(layout: Layout): unknown[] {
  const {boxes} = placedBoxes(layout)
  const out: unknown[] = []
  let prevText = false
  for (const b of boxes) {
    if (b.kind === 'text' && prevText) out.push({_type: 'boxBreak', _key: key()})
    if (b.kind === 'text') out.push(para('normal', 'Text'))
    else if (b.kind === 'image' || b.kind === 'video') out.push({_type: 'image', _key: key()})
    prevText = b.kind === 'text'
  }
  return out
}
