/*
  PAGES: a picture row's heading and a picture's caption, typed where they stand, on a page and on a post (TypeWords). Both are
  one line that Enter ends. A caption has Link and nothing else; an old one stored as a string goes back as paragraphs.
*/
import type {CSSProperties} from 'react'
import {TypeWords} from './TypeWords'
import {captionWords} from '../../../src/lib/builder/rows'

/** The words being typed: a row's heading (`item` null), or the caption of a picture in it. */
export interface RowTyping {row: string; item: string | null}

const para = (key: string, text: string) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `${key}s0`, text, marks: []}]})
const asBody = (value: unknown): any[] => (Array.isArray(value) && value.length ? value : String(typeof value === 'string' ? value : '').split('\n').map((t, i) => para(`cap${i}`, t)))

/** `value`: the heading, a string, or the caption. `onDone` is told nothing (undefined) when the words are all rubbed out. */
export function RowWordsTyping({caption = false, value, look, onStop, onDone}: {caption?: boolean; value: unknown; look?: CSSProperties; onStop: () => void; onDone: (next: any) => void}) {
  const body = asBody(value)
  return <TypeWords body={body} at={String(body[body.length - 1]._key)} line plain={!caption} linkOnly={caption} look={{minHeight: 'inherit', ...look}} onStop={onStop}
    onDone={(next) => onDone(!captionWords(next) ? undefined : caption ? next : captionWords(next).replace(/\n/g, ' '))} />
}
