/*
  The parts of a block's form that do not depend on an update: a box that keeps
  what is typed until Chris leaves it, a note's heading and text, and the
  wording fields every block type offers. The composer and the Words panel both
  use them.
*/
import {useEffect, useState} from 'react'
import {Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {RoomsTextArea} from './RoomsTextArea'
import {WORDING, type BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {suggestionsFor} from '../../../src/lib/rooms/deck/suggestions'
import {WordingField} from './WordingField'

/** A text box that keeps what is being typed and hands it over when Chris leaves it. */
export function Typed({label, value, onCommit, multiline, rows = 4, placeholder, hideLabel}: {label: string; value: string; onCommit: (v: string) => void; multiline?: boolean; rows?: number; placeholder?: string; hideLabel?: boolean}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <Stack gap={2}>
      {!hideLabel && <Text size={1} weight="medium">{label}</Text>}
      {multiline ? (
        <RoomsTextArea aria-label={label} rows={rows} placeholder={placeholder} value={v} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => v !== value && onCommit(v)} />
      ) : (
        <RoomsTextInput aria-label={label} placeholder={placeholder} value={v} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => v !== value && onCommit(v)} />
      )}
    </Stack>
  )
}

export function NoteFields({block, onChange}: {block: BlockSpec; onChange: (patch: Partial<BlockSpec>) => void}) {
  return (
    <Stack gap={4}>
      <Typed label="Heading" value={block.heading ?? ''} onCommit={(v) => onChange({heading: v})} />
      <Typed label="Text" multiline value={block.text ?? ''} onCommit={(v) => onChange({text: v})} />
    </Stack>
  )
}

/** The wording this block type can change, one field each; `onBlock` gets the block with its new wording. */
export function BlockWording({block, saved, onBlock, onSaveSuggestion}: {
  block: BlockSpec
  saved: Record<string, string[]>
  onBlock: (b: BlockSpec) => void
  onSaveSuggestion?: (key: string, text: string) => void
}) {
  return (
    <>
      {WORDING[block.type].map((key) => (
        <WordingField key={key} labelKey={key} value={block.words?.[key] ?? ''} suggestions={suggestionsFor(key, saved)}
          onSaveSuggestion={onSaveSuggestion ? (t) => onSaveSuggestion(key, t) : undefined}
          onChange={(v) => {
            const w = {...(block.words ?? {})}
            if (v) w[key] = v
            else delete w[key]
            const {words: _drop, ...rest} = block
            onBlock(Object.keys(w).length ? {...rest, words: w} : rest)
          }} />
      ))}
    </>
  )
}
