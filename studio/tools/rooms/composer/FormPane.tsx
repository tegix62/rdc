/* The form side: the update's stage, its running order (each block opening to its content and wording), and the rest. */
import type {ReactNode} from 'react'
import {Box, Flex, Select, Stack, Text} from '@sanity/ui'
import {RButton} from '../../button'
import {RoomsTextInput} from '../RoomsTextInput'
import {BlockList, type Props as ListProps} from '../BlockList'
import {PhoneBlockList} from '../PhoneBlockList'
import {BlockWording, Typed} from '../BlockWording'
import {Section} from '../UpdateForm'
import type {BlockSpec, BlockType} from '../../../../src/lib/rooms/deck/blocks'
import {Setups} from './Setups'
import type {Env} from './types'
import type {Update} from './useUpdate'

export function FormPane({env, u, narrow, wide, blocks, wordsFor, open, setOpen, info, addBlock, showBlock, removeBlock, hidden, inline, selectBlock, saveSuggestion, picks, setPicks, onBack, footer}: {
  env: Env
  u: Update & {full: NonNullable<Update['full']>; upd: NonNullable<Update['upd']>; d: NonNullable<Update['d']>}
  narrow: boolean; wide: boolean; blocks: BlockSpec[]
  wordsFor: string | null; open: string | null; setOpen: (id: string | null) => void
  info: ListProps['info']; addBlock: (t: BlockType) => string; showBlock: (id: string) => void; removeBlock: ListProps['onRemove']
  hidden: Set<string>; inline: (b: BlockSpec) => ReactNode; selectBlock: (id: string) => void
  saveSuggestion: (key: string, text: string) => unknown
  picks: number; setPicks: (n: number) => void; onBack?: () => void
  /** what stays at the foot of the form */
  footer: ReactNode
}) {
  const {full, upd, d, busy, saved, commit, patchRow} = u
  const setBlocks = (next: BlockSpec[]) => commit({blocks: next})
  return (
    <Box data-form style={narrow
      // one column: the Rooms pane scrolls, so Send sticks to its edge
      ? {display: 'flex', width: '100%', flex: 'none', flexDirection: 'column', scrollPaddingBottom: 90}
      : {display: wide ? 'none' : 'flex', width: 'min(520px, 46%)', flex: 'none', overflow: 'auto', borderRight: '1px solid var(--card-border-color)', flexDirection: 'column', position: 'sticky', top: 0, maxHeight: 'calc(100vh - 150px - var(--manage, 0px))', scrollPaddingBottom: 90}}>
      <Stack gap={4} style={{flex: '1 0 auto', padding: 16}}>
        <Flex align="center" gap={2} wrap="wrap">
          {onBack && <RButton small variant="quiet" onClick={onBack}>Back to room</RButton>}
          <Text size={2} weight="semibold">Update {upd.number}</Text>
          <Box flex={1} />
          {busy && <Text size={1} muted>{busy}</Text>}
        </Flex>

        <Section title="Stage">
          <Select aria-label="Stage" value={String(upd.phase_id)} onChange={(e) => patchRow({phase_id: Number(e.currentTarget.value)})}>
            {full.phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}
          </Select>
        </Section>

        {/* a phone gets one tidy row per block, one open at a time; desktop keeps the full list */}
        {(() => {
          const List = narrow ? PhoneBlockList : BlockList
          return <List {...(narrow ? {startOpen: wordsFor} : {})} blocks={blocks} open={open} onOpen={setOpen} info={info} onChange={setBlocks} onAdd={(t) => { const id = addBlock(t); if (!narrow) showBlock(id); return id }} onRemove={removeBlock} hidden={hidden} inline={inline} onSelect={selectBlock}
            body={(b) => <BlockWording block={b} saved={saved} onBlock={(nb) => setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)))} onSaveSuggestion={saveSuggestion} />} />
        })()}

        <Section title="More" fold>
          <Typed label="Date shown" value={d.dateLabel} onCommit={(v) => commit({dateLabel: v})} placeholder="Filled in when you send" />
          <Flex gap={2} align="center">
            <Text size={1}>Preview as a client who picked</Text>
            <RoomsTextInput fontSize={1} padding={2} type="number" min={0} max={20} aria-label="Picks" value={picks} onChange={(e) => setPicks(Math.max(0, Number(e.currentTarget.value) || 0))} style={{width: 64}} />
            <Text size={1}>sketches</Text>
          </Flex>
        </Section>

        <Setups env={env} u={u} blocks={blocks} />
      </Stack>

      {/* the footer: what sending does, always in view */}
      {footer}
    </Box>
  )
}
