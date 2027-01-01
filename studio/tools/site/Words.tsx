/*
  A word or a line of the site, typed where it stands: one press puts the cursor in (TypeWords, as on a page), Enter or
  leaving keeps it, Escape leaves it as it was. `value` empty: `fallback` is drawn, as the site does, and emptying the
  words goes back to it. With neither, a dashed spot with the icon of words.
*/
import {useState} from 'react'
import type {CSSProperties} from 'react'
import {plainBody, plainText} from '../../../src/lib/builder/words'
import {Icon} from '../icons'
import {TypeWords} from '../pages/TypeWords'
import {COLOR, NAVY} from '../look'

/* 44px for a finger, taking no more room than the words do */
export const WORDS_CSS = `[data-words]{cursor:text;display:inline-block;min-width:1em}
[data-words]:focus-visible{outline:2px solid ${NAVY};outline-offset:2px}
[data-typing-words]{display:inline-block;min-width:4em;outline:1px solid ${NAVY};outline-offset:2px}
[data-typing-words] [data-typing] p{margin:0}
@media (pointer:coarse){[data-words],[data-typing-words]{padding-block:15px;margin-block:-15px;min-width:44px}}`

export function Words({value, fallback = '', label, shown, typing, onTyping, onSave, blocked, style}: {
  value: string | undefined; fallback?: string
  /** the name of what is typed, for a screen reader */ label: string
  /** what the site shows of it, when that is not the words as typed */ shown?: string
  /** typed in from outside (a new one) */ typing?: boolean
  onTyping?: (on: boolean) => void
  onSave: (next: string) => void
  /** the press that ends a drag types nothing */ blocked?: () => boolean
  style?: CSSProperties
}) {
  const [own, setOwn] = useState(false)
  const on = own || !!typing
  const set = (next: boolean) => { setOwn(next); onTyping?.(next) }
  const words = (value ?? '').trim()
  if (on) {
    const start = words || fallback
    return (
      <span data-typing-words onClick={(e) => e.stopPropagation()}>
        <TypeWords body={plainBody(start)} at="p0" plain line escapeDrops look={{minHeight: 0, minWidth: 40}} onStop={() => set(false)}
          onDone={(body) => { const next = plainText(body).replace(/\s+/g, ' ').trim(); if (next !== start) onSave(next) }} />
      </span>
    )
  }
  const drawn = shown ?? (words || fallback)
  const open = () => { if (!blocked?.()) set(true) }
  return (
    <span data-words={label} role="button" tabIndex={0} aria-label={`${label}: ${drawn}`} title={label} onClick={open} style={style}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}>
      {drawn || <span data-empty-words style={{display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 64, minHeight: 28, border: `2px dashed ${COLOR.faint}`, color: NAVY}}><Icon name="text" size={20} /></span>}
    </span>
  )
}
