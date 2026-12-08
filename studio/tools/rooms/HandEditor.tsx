/*
  A taken-over page's controls (blocks spec section 4): what is on the page
  (each box with Push off), Pull on for what is not, and Free, which turns
  snapping off. The boxes themselves are moved on the preview (Preview.tsx);
  both change the same HandPage through the rules in deck/hand.ts.
*/
import {Button, Card, Checkbox, Flex, Stack, Text} from '@sanity/ui'
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {pullBlock, pushBlock, setFree} from '../../../src/lib/rooms/deck/hand'
import type {HandPage} from '../../../src/lib/rooms/deck/types'
import {PopMenu, type PopItem} from './PopMenu'
import {BLOCK_NAME} from './blocksUi'

const HAND_TYPES = ['words', 'note', 'video', 'set', 'quote', 'questions', 'asked', 'agreed', 'progress', 'next', 'files', 'ask']
const PARTED = ['words', 'set']

export const blockLabel = (b: BlockSpec) => (b.type === 'note' && b.text?.trim() ? `Note: ${b.text.trim().slice(0, 28)}` : BLOCK_NAME[b.type])
const partText = (part?: [number, number]) => (part ? ` (${part[0] + 1}${part[1] - part[0] > 1 ? `–${part[1]}` : ''})` : '')

/** "3" or "2-4" (counted from 1) as a range from 0. */
export function parsePart(s: string): [number, number] | null {
  const m = s.trim().match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/)
  if (!m) return null
  const a = Number(m[1])
  const b = m[2] ? Number(m[2]) : a
  return a >= 1 && b >= a ? [a - 1, b] : null
}

export function HandEditor({hand, blocks, onChange, onGiveBack, ask}: {hand: HandPage; blocks: BlockSpec[]; onChange: (h: HandPage) => void; onGiveBack: () => void; ask: (title: string, initial?: string) => Promise<string | null>}) {
  const byId = (id: string) => blocks.find((b) => b.id === id)
  const onPage = new Set(hand.boxes.map((b) => b.block))
  const items: PopItem[] = []
  for (const b of blocks.filter((x) => HAND_TYPES.includes(x.type))) {
    if (!onPage.has(b.id)) items.push({text: blockLabel(b), onClick: () => onChange(pullBlock(hand, blocks, b.id))})
    if (PARTED.includes(b.type)) {
      items.push({text: `${blockLabel(b)}, a part…`, onClick: async () => {
        const r = await ask(`Which ${b.type === 'set' ? 'sketches' : 'paragraphs'}? Count from 1, like 3 or 2-4.`)
        const part = r ? parsePart(r) : null
        if (part) onChange(pullBlock(hand, blocks, b.id, part))
      }})
    }
  }
  return (
    <Card data-hand-editor padding={2} border radius={1} style={{background: '#fff'}}>
      <Stack gap={2}>
        <Flex gap={2} align="center" wrap="wrap">
          <Text size={1} weight="medium">On this page</Text>
          <Flex as="label" gap={1} align="center">
            <Checkbox aria-label="Free" checked={!!hand.free} onChange={(e) => onChange(setFree(hand, e.currentTarget.checked))} />
            <Text size={1}>Free</Text>
          </Flex>
          <PopMenu text="Pull on" items={items.length ? items : [{text: 'Everything is on this page', onClick: () => {}, disabled: true}]} />
          <Button fontSize={1} padding={2} mode="ghost" tone="critical" text="Give back" onClick={onGiveBack} />
        </Flex>
        {hand.boxes.length === 0 && <Text size={1} muted>Nothing is on this page.</Text>}
        {hand.boxes.map((b, i) => {
          const spec = byId(b.block)
          return (
            <Flex key={i} gap={2} align="center" data-hand-row={i}>
              <Text size={1}>{spec ? blockLabel(spec) : 'Missing block'}{partText(b.part)}</Text>
              <Button fontSize={0} padding={1} mode="bleed" text="Push off" aria-label={`Push off ${spec ? blockLabel(spec) : 'block'}`} onClick={() => onChange(pushBlock(hand, i))} />
            </Flex>
          )
        })}
      </Stack>
    </Card>
  )
}
