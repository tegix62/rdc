/*
  ONE LIST OF BLOCKS. The page builder's Add menu and the Layout view's Add a box both read this list, so a new kind
  of block is added in one place. A new kind of block is three things: an entry here, its type in the page and case
  study `sections` lists, and a case in `Sections.astro`; `scripts/test-blocks.mjs` checks all three.
*/
import {POST_LIST} from './homeBlocks'

export type AddId = 'text' | 'image' | 'button' | 'embed' | 'contact' | 'video' | 'mosaic' | 'gather' | 'work'
export interface AddChoice {id: AddId; label: string; type: string}

export const ADD_CHOICES: AddChoice[] = [
  {id: 'text', label: 'Text', type: 'textSection'},
  {id: 'image', label: 'Image', type: 'mediaRowSection'},
  {id: 'button', label: 'Button', type: 'buttonSection'},
  {id: 'embed', label: 'Embed', type: 'embed'},
  {id: 'contact', label: 'Contact form', type: 'contactFormSection'},
  {id: 'video', label: 'Video', type: 'mediaRowSection'},
  {id: 'mosaic', label: 'Mosaic', type: 'gridSection'},
  {id: 'gather', label: 'Gather', type: 'gatherSection'},
  {id: 'work', label: 'Work', type: 'workSection'},
]

/** A line of the words' own column, sized by what it is and not by pictures: a button, a player, the contact form, Blog's posts. */
export const isLine = (type: unknown): boolean => type === 'buttonSection' || type === 'embed' || type === 'contactFormSection' || type === POST_LIST

/** Every type a page's or case study's `sections` may hold. */
export const PAGE_BLOCK_TYPES: string[] = [
  'videoHeroSection', 'mediaRowSection', 'textSection', 'buttonSection', 'embed', 'contactFormSection', 'statCalloutSection', 'achievementsSection',
  'aestheticRangeSection', 'gridSection', 'gatherSection', 'workSection', 'layoutSection',
]

let counter = 0
/** A new `_key` for a block or an item. */
export const newKey = (): string => `n${Date.now().toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

/** A new empty block of that kind. A post's body holds paragraphs and the page builder's blocks; a page holds sections. */
export function newBlock(id: AddId, isPost: boolean): {item: any; key: string} {
  const key = newKey()
  if (id === 'text') {
    const block = {_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `${key}s`, text: '', marks: []}]}
    return isPost ? {item: block, key} : {item: {_type: 'textSection', _key: newKey(), body: [block]}, key}
  }
  if (id === 'image') return {item: {_type: 'mediaRowSection', _key: key, items: [{_type: 'mediaImage', _key: `${key}i`}]}, key}
  if (id === 'video') return {item: {_type: 'mediaRowSection', _key: key, items: [{_type: 'mediaVideo', _key: `${key}v`}]}, key}
  if (id === 'button') return {item: {_type: 'buttonSection', _key: key}, key}
  if (id === 'embed') return {item: {_type: 'embed', _key: key}, key}
  if (id === 'contact') return {item: {_type: 'contactFormSection', _key: key}, key}
  if (id === 'work') return {item: {_type: 'workSection', _key: key}, key}
  if (id === 'gather') return {item: {_type: 'gatherSection', _key: key, pieces: [], openFirst: true, side: 'left'}, key}
  return {item: {_type: 'gridSection', _key: key, tiles: []}, key}
}
