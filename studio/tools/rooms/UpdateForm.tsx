/*
  Pieces of the update form (one-screen spec): a section heading that folds to
  one line, and the Loom field. The sections themselves are laid out by the
  composer, top to bottom: Stage, Your words, Loom, Sketches, Mood board,
  For you, Files, More, Rearrange.
*/
import {NAVY} from '../look'
import {useEffect, useState, type ReactNode} from 'react'
import {Box, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {RButton} from '../button'
import {Icon} from '../icons'

/** A form section. Folding ones open on a click of their one-line heading; the others always show. */
export function Section({title, summary, fold, startOpen, children, attr}: {title: string; summary?: string; fold?: boolean; startOpen?: boolean; children: ReactNode; attr?: Record<string, string>}) {
  const [open, setOpen] = useState(!!startOpen)
  const shown = !fold || open
  return (
    <Box {...attr} style={{borderTop: '1px solid #1a1a1a', paddingTop: 10}}>
      <Stack gap={3}>
        {fold ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
            style={{all: 'unset', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'baseline'}}>
            <Text size={1} weight="semibold">{title}</Text>
            {summary && <Text size={1} muted>{summary}</Text>}
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} />
          </button>
        ) : (
          <Flex gap={2} align="baseline">
            <Text size={1} weight="semibold">{title}</Text>
            {summary && <Text size={1} muted>{summary}</Text>}
          </Flex>
        )}
        {shown && children}
      </Stack>
    </Box>
  )
}

export const LOOM_RE = /^https:\/\/(www\.)?loom\.com\/(share|embed)\/[0-9a-f]{10,}/i

/** The update's Loom: paste a share link (Enter or leaving the field keeps it); Remove takes it off. */
export function LoomField({url, onSet, onRemove, onFail}: {url: string | null; onSet: (url: string) => Promise<unknown>; onRemove: () => Promise<unknown>; onFail: (e: unknown) => void}) {
  const [v, setV] = useState('')
  useEffect(() => setV(''), [url])
  const keep = async () => {
    const s = v.trim()
    if (!s || s === url) return
    if (!LOOM_RE.test(s)) return onFail(new Error('That doesn’t look like a Loom share link (loom.com/share/…).'))
    await onSet(s)
  }
  if (url) {
    return (
      <Flex gap={2} align="center">
        <Box flex={1} style={{minWidth: 0}}><Text size={1} textOverflow="ellipsis"><a href={url} target="_blank" rel="noreferrer" style={{color: NAVY}}>{url}</a></Text></Box>
        <RButton small variant="quiet" takesAway onClick={onRemove}>Remove</RButton>
      </Flex>
    )
  }
  return (
    <RoomsTextInput fontSize={1} padding={2} aria-label="Loom link" placeholder="Paste the Loom share link" value={v}
      onChange={(e) => setV(e.currentTarget.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} />
  )
}
