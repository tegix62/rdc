/*
  One piece of wording on a block: the words as they stand (the default until
  Chris changes them), a menu of suggestions, a way to keep his own wording as a
  suggestion for next time, and chips for the numbers a line can carry.
*/
import {useEffect, useRef, useState} from 'react'
import {Box, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {DEFAULT_LABELS, type LabelKey} from '../../../src/lib/rooms/deckData'
import {PopMenu} from './PopMenu'
import {fieldName} from './blocksUi'
import {RButton} from './ui/RButton'

type Props = {
  labelKey: LabelKey
  /** this block's own wording, or '' for the default */
  value: string
  suggestions: string[]
  onChange: (v: string) => void
  /** left out where the template keeps no suggestions for this word */
  onSaveSuggestion?: (text: string) => void
}

export function WordingField({labelKey, value, suggestions, onChange, onSaveSuggestion}: Props) {
  const base = DEFAULT_LABELS[labelKey]
  const shown = value || base
  const [v, setV] = useState(shown)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => setV(shown), [shown])
  const commit = (t: string) => {
    const text = t.trim()
    const next = !text || text === base ? '' : text
    if (next !== value) onChange(next)
  }
  const chips = [...new Set([...base.matchAll(/\{(\w+)\}/g)].map((m) => m[0]))]
  const insert = (chip: string) => {
    const el = input.current
    const at = el?.selectionStart ?? v.length
    const t = v.slice(0, at) + chip + v.slice(el?.selectionEnd ?? at)
    setV(t)
    commit(t)
  }
  const mine = !!onSaveSuggestion && !!v.trim() && v.trim() !== base && !suggestions.includes(v.trim())
  return (
    <Stack gap={2} data-wording={labelKey}>
      <Text size={1} weight="medium">{fieldName(labelKey)}</Text>
      <Flex gap={2} align="center">
        <Box flex={1}>
          <RoomsTextInput ref={input} aria-label={fieldName(labelKey)} value={v} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => commit(v)} />
        </Box>
        <PopMenu text="Suggestions" items={[
          ...suggestions.map((t) => ({text: t, pressed: t === shown, onClick: () => { setV(t); commit(t) }})),
          {text: `Back to “${base}”`, disabled: !value, divider: true, onClick: () => { setV(base); commit(base) }},
        ]} />
      </Flex>
      {(chips.length > 0 || mine) && (
        <Flex gap={2} wrap="wrap" align="center">
          {chips.map((c) => <RButton small key={c} title="Put this number into the words" onClick={() => insert(c)}>{c}</RButton>)}
          {mine && <RButton small variant="quiet" onClick={() => onSaveSuggestion?.(v.trim())}>Save my wording as a suggestion</RButton>}
        </Flex>
      )}
    </Stack>
  )
}
