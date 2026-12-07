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

/*
  Fit a post's existing body to a layout without changing a word of it:
  for posts made by the first Make post draft, which put a Heading block
  first and no "Next box" lines between neighbouring text boxes.

  Walking the layout's boxes in reading order: a run of k text boxes that
  meets a run of exactly k text blocks gets a Next box line between each; a
  run with more or fewer blocks is left as written and counted as unsure
  (only the writer knows where one box should end). A Heading block at the
  very start joins the first text box, so it does not take a picture's box.
  A body that already holds Next box lines is left exactly as it is.
*/
const HEADING = new Set(['h1', 'h2', 'h3', 'h4'])

export function fitBodyToLayout(body: any[], layout: Layout): {body: any[]; unsure: number} {
  if (!Array.isArray(body) || body.some((b) => b?._type === 'boxBreak')) return {body, unsure: 0}
  const boxes = placedBoxes(layout).boxes
  let lead = body[0]?._type === 'block' && HEADING.has(body[0].style) ? body[0] : null
  const items = lead ? body.slice(1) : body
  // Units: a run of text blocks, or one other item.
  const units: any[][] = []
  for (const it of items) {
    const last = units[units.length - 1]
    if (it?._type === 'block' && last?.[0]?._type === 'block') last.push(it)
    else units.push([it])
  }
  const out: any[] = []
  let unsure = 0
  let u = 0
  for (let b = 0; b < boxes.length && u < units.length; ) {
    const unit = units[u++]
    const isText = unit[0]?._type === 'block'
    if (boxes[b].kind !== 'text') {
      if (isText) unsure++
      out.push(...unit)
      b++
      continue
    }
    let k = 0
    while (boxes[b + k]?.kind === 'text') k++
    if (lead && isText) { out.push(lead); lead = null }
    if (isText && unit.length === k) unit.forEach((it, i) => { if (i) out.push({_type: 'boxBreak', _key: key()}); out.push(it) })
    else { unsure++; out.push(...unit) }
    b += k
  }
  for (; u < units.length; u++) out.push(...units[u])
  if (lead) out.unshift(lead)
  return {body: out, unsure}
}
