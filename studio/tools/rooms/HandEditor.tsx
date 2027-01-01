/*
  A hand-made page's controls (blocks spec section 4): what is on the page
  (each box with Move off this page), Add to this page for what is not, and
  Snap to grid, which turns snapping on and off. The boxes themselves are moved on the preview (Preview.tsx);
  both change the same HandPage through the rules in deck/hand.ts.
*/
import {Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsCheckbox} from './RoomsCheckbox'
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {pullBlock, pushBlock, setFree} from '../../../src/lib/rooms/deck/hand'
import type {HandPage} from '../../../src/lib/rooms/deck/types'
import {PopMenu, type PopItem} from './PopMenu'
import {BLOCK_NAME, nameAmong} from './blocksUi'
import {RButton} from '../button'
import {COLOR} from '../look'

const HAND_TYPES = ['words', 'note', 'video', 'set', 'quote', 'questions', 'asked', 'agreed', 'progress', 'next', 'files', 'ask']
const PARTED = ['words', 'set']

export const blockLabel = (b: BlockSpec, blocks: BlockSpec[]) => (b.type === 'note' && b.text?.trim() ? `Note: ${b.text.trim().slice(0, 28)}` : b.type === 'set' ? nameAmong(blocks, b) : BLOCK_NAME[b.type])
const partText = (part?: [number, number]) => (part ? ` (${part[0] + 1}${part[1] - part[0] > 1 ? `–${part[1]}` : ''})` : '')

/** "3" or "2-4" (counted from 1) as a range from 0. */
export function parsePart(s: string): [number, number] | null {
  const m = s.trim().match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/)
  if (!m) return null
  const a = Number(m[1])
  const b = m[2] ? Number(m[2]) : a
  return a >= 1 && b >= a ? [a - 1, b] : null
}

export function HandEditor({hand, blocks, onChange, ask}: {hand: HandPage; blocks: BlockSpec[]; onChange: (h: HandPage) => void; ask: (title: string, initial?: string) => Promise<string | null>}) {
  const byId = (id: string) => blocks.find((b) => b.id === id)
  const onPage = new Set(hand.boxes.map((b) => b.block))
  const items: PopItem[] = []
  for (const b of blocks.filter((x) => HAND_TYPES.includes(x.type))) {
    if (!onPage.has(b.id)) items.push({text: blockLabel(b, blocks), onClick: () => onChange(pullBlock(hand, blocks, b.id))})
    if (PARTED.includes(b.type)) {
      items.push({text: `${blockLabel(b, blocks)}, a part`, onClick: async () => {
        const r = await ask(`Which ${b.type === 'set' ? 'sketches' : 'paragraphs'}? Count from 1, like 3 or 2-4.`)
        const part = r ? parsePart(r) : null
        if (part) onChange(pullBlock(hand, blocks, b.id, part))
      }})
    }
  }
  return (
    <Card data-hand-editor padding={2} border radius={1} style={{background: COLOR.white}}>
      <Stack gap={2}>
        <Flex gap={2} align="center" wrap="wrap">
          <Text size={1} weight="medium">On this page</Text>
          <Flex as="label" gap={1} align="center">
            <RoomsCheckbox aria-label="Snap to grid" checked={!hand.free} onChange={(e) => onChange(setFree(hand, !e.currentTarget.checked))} />
            <Text size={1}>Snap to grid</Text>
          </Flex>
          <PopMenu text="Add to this page" items={items.length ? items : [{text: 'Everything is on this page', onClick: () => {}, disabled: true}]} />
        </Flex>
        {hand.boxes.length === 0 && <Text size={1} muted>Nothing is on this page.</Text>}
        {hand.boxes.map((b, i) => {
          const spec = byId(b.block)
          return (
            <Flex key={i} gap={2} align="center" data-hand-row={i}>
              <Text size={1}>{spec ? blockLabel(spec, blocks) : 'Missing block'}{partText(b.part)}</Text>
              <RButton small variant="quiet" aria-label={`Move ${spec ? blockLabel(spec, blocks) : 'block'} off this page`} onClick={() => onChange(pushBlock(hand, i))}>Move off this page</RButton>
            </Flex>
          )
        })}
      </Stack>
    </Card>
  )
}
