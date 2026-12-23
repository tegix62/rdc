/*
  EDITING A PAGE'S SECTIONS (Pages builder, part 1). Pure: each function takes `sections` and gives back a new array,
  never changing its input; when nothing can change it gives the same array back, so a caller can tell. Only Studio
  uses this. Rows are found by their section `_key`, items by their own `_key`.

  A row never holds more than 4 items (MAX_ITEMS). A picture moved into a full row lands in a new row right below it.
*/
import {ADD_CHOICES, newBlock} from '../blocks'
import type {AddId} from '../blocks'
import {TEXT_ITEM} from '../rowText'

export const MAX_ITEMS = 4

type Sections = any[]
let counter = 0
const newKey = (): string => `n${Date.now().toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

const isRow = (s: any): boolean => s?._type === 'mediaRowSection'
const indexOf = (sections: Sections, key: string): number => sections.findIndex((s) => s?._key === key)
const emptyPicture = (): any => ({_type: 'mediaImage', _key: newKey()})

/** A new row or block at index `at` (past the end goes last). Image and Video make a row of one; Text a text section; any other block type its empty block. */
export function placeRow(sections: Sections, at: number, kind: AddId | string): Sections {
  const choice = ADD_CHOICES.find((c) => c.id === kind)
  const item = choice ? newBlock(choice.id, false).item : {_type: kind, _key: newKey()}
  const i = Math.max(0, Math.min(sections.length, Math.floor(at)))
  return [...sections.slice(0, i), item, ...sections.slice(i)]
}

/** An empty picture, or words, at that end of a row, only if the row has fewer than 4 items. */
export function addToRow(sections: Sections, rowKey: string, end: 'start' | 'end', kind: 'image' | 'text' = 'image'): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0 || !isRow(sections[i])) return sections
  const items: any[] = sections[i].items ?? []
  if (items.length >= MAX_ITEMS) return sections
  const item = kind === 'text' ? {_type: TEXT_ITEM, _key: newKey(), body: newBlock('text', false).item.body} : emptyPicture()
  const next = end === 'start' ? [item, ...items] : [...items, item]
  return sections.map((s, j) => (j === i ? {...s, items: next} : s))
}

/** An item from a row (a row left empty goes), or, with no item, the whole row or block. */
export function removeItem(sections: Sections, rowKey: string, itemKey?: string): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0) return sections
  if (itemKey === undefined) return sections.filter((_, j) => j !== i)
  if (!isRow(sections[i])) return sections
  const items: any[] = sections[i].items ?? []
  if (!items.some((it) => it?._key === itemKey)) return sections
  const left = items.filter((it) => it?._key !== itemKey)
  return left.length ? sections.map((s, j) => (j === i ? {...s, items: left} : s)) : sections.filter((_, j) => j !== i)
}

/** Edge to edge, Panel or Full width on a media row. */
export function setRow(sections: Sections, rowKey: string, field: 'edgeToEdge' | 'panel' | 'wide', value: boolean | string): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0 || !isRow(sections[i])) return sections
  return sections.map((s, j) => (j === i ? {...s, [field]: value} : s))
}

/** A row or block moved so it sits at index `to` of the result. */
export function moveRow(sections: Sections, rowKey: string, to: number): Sections {
  const from = indexOf(sections, rowKey)
  if (from < 0) return sections
  const rest = sections.filter((_, j) => j !== from)
  const i = Math.max(0, Math.min(rest.length, Math.floor(to)))
  if (i === from) return sections
  return [...rest.slice(0, i), sections[from], ...rest.slice(i)]
}

/*
  An item moved into another row at `index` if that row has room, else into a new row right below it. Inside its own
  row it is only reordered. A row the item leaves empty goes.
*/
export function moveItem(sections: Sections, fromRow: string, itemKey: string, toRow: string, index: number): Sections {
  const fi = indexOf(sections, fromRow)
  const ti = indexOf(sections, toRow)
  if (fi < 0 || ti < 0 || !isRow(sections[fi])) return sections
  const item = (sections[fi].items ?? []).find((it: any) => it?._key === itemKey)
  if (!item) return sections
  const clamp = (n: number, len: number) => Math.max(0, Math.min(len, Math.floor(n)))
  if (fi === ti) {
    const rest = sections[fi].items.filter((it: any) => it._key !== itemKey)
    const at = clamp(index, rest.length)
    const items = [...rest.slice(0, at), item, ...rest.slice(at)]
    return sections.map((s, j) => (j === fi ? {...s, items} : s))
  }
  const target = sections[ti]
  const room = isRow(target) && (target.items ?? []).length < MAX_ITEMS
  const without = removeItem(sections, fromRow, itemKey)
  const at = indexOf(without, toRow)
  if (room) {
    const items: any[] = without[at].items
    const k = clamp(index, items.length)
    return without.map((s, j) => (j === at ? {...s, items: [...items.slice(0, k), item, ...items.slice(k)]} : s))
  }
  const row = {_type: 'mediaRowSection', _key: newKey(), items: [item]}
  return [...without.slice(0, at + 1), row, ...without.slice(at + 1)]
}

const plainBlock = (b: any): boolean =>
  !!b && b._type === 'block' && Array.isArray(b.children) && b.children.length > 0 &&
  b.children.every((c: any) => c?._type === 'span' && (!c.marks || c.marks.length === 0)) &&
  (!b.markDefs || b.markDefs.length === 0)

/**
 * The words of one paragraph, if it carries no marks (bold, italic, a link). One that does is left alone and the same
 * array comes back, so typing never flattens it. `itemKey` is the text item in a row, or null for a text section.
 */
/** In place of a paragraph's key: the heading of a text section. */
export const HEADING = 'heading'

export function setText(sections: Sections, rowKey: string, itemKey: string | null, paragraphKey: string, text: string): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0) return sections
  const retext = (body: any[] | undefined): any[] | null => {
    if (!Array.isArray(body)) return null
    const p = body.find((b) => b?._key === paragraphKey)
    if (!plainBlock(p)) return null
    return body.map((b) => (b === p ? {...b, children: [{...b.children[0], text}, ...b.children.slice(1).map((c: any) => ({...c, text: ''}))]} : b))
  }
  const sec = sections[i]
  if (itemKey === null) {
    if (paragraphKey === HEADING) return sections.map((s, j) => (j === i ? {...s, heading: text.trim()} : s))
    const body = retext(sec.body)
    return body ? sections.map((s, j) => (j === i ? {...s, body} : s)) : sections
  }
  if (!isRow(sec)) return sections
  const item = (sec.items ?? []).find((it: any) => it?._key === itemKey)
  const body = retext(item?.body)
  if (!body) return sections
  return sections.map((s, j) => (j === i ? {...s, items: s.items.map((it: any) => (it._key === itemKey ? {...it, body} : it))} : s))
}

/** All the words of a text: a section's (`itemKey` null) or a text in a row's. */
export function setBody(sections: Sections, rowKey: string, itemKey: string | null, body: any[]): Sections {
  return sections.map((s) => (s?._key !== rowKey ? s : itemKey === null ? {...s, body} : {...s, items: (s.items ?? []).map((it: any) => (it?._key === itemKey ? {...it, body} : it))}))
}

/** A picture in an item of a row, by the id of its asset. */
export function setImage(sections: Sections, rowKey: string, itemKey: string, assetId: string): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0 || !isRow(sections[i])) return sections
  if (!(sections[i].items ?? []).some((it: any) => it?._key === itemKey)) return sections
  const image = {_type: 'image', asset: {_type: 'reference', _ref: assetId}}
  return sections.map((s, j) => (j === i ? {...s, items: s.items.map((it: any) => (it._key === itemKey ? {...it, image} : it)).map((it: any) => it)} : s))
}

/** An item taken out of its row and made a row of its own at index `at` of what is left (the empty space of the page). */
export function moveItemToNewRow(sections: Sections, fromRow: string, itemKey: string, at: number): Sections {
  const fi = indexOf(sections, fromRow)
  if (fi < 0 || !isRow(sections[fi])) return sections
  const item = (sections[fi].items ?? []).find((it: any) => it?._key === itemKey)
  if (!item) return sections
  const without = removeItem(sections, fromRow, itemKey)
  const i = Math.max(0, Math.min(without.length, Math.floor(at)))
  return [...without.slice(0, i), {_type: 'mediaRowSection', _key: newKey(), items: [item]}, ...without.slice(i)]
}

/** One field of one item of a row (a video's Playback, Mute audio, Poster background, Poster): that item only, the rest as it was. */
export function setItemField(sections: Sections, rowKey: string, itemKey: string, field: string, value: unknown): Sections {
  const i = indexOf(sections, rowKey)
  if (i < 0 || !isRow(sections[i])) return sections
  if (!(sections[i].items ?? []).some((it: any) => it?._key === itemKey)) return sections
  return sections.map((s, j) => (j === i ? {...s, items: s.items.map((it: any) => (it._key === itemKey ? {...it, [field]: value} : it))} : s))
}
