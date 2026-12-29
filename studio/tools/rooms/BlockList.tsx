/*
  The running order, behind Rearrange: a handle to drag by, the block's name
  and what it holds, and "Starts a new page". Blocks with nothing to show are
  left out of the list (hidden); Add brings one in. A row opens in place to
  its wording. The cover stays first.
*/
import {eatSecondPress} from '../secondPress'
import type {ReactNode} from 'react'
import {Box, Card, Flex, Stack, Text} from '@sanity/ui'
import {REPEATABLE, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import {PopMenu} from './PopMenu'
import {ADDABLE, BLOCK_NAME, moveBlock} from './blocksUi'
import {blockItems} from './BlockArt'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {TIGHT, useNarrow} from './narrow'
import {RButton} from '../button'
import {useDrag} from '../useDrag'

/* The row's own controls (new page, up, down, Wording) show on the row under the pointer, the open row and the row with focus; a touch screen has no pointer, so there they always show. They stay in the page either way. */
const ROW_CSS = `[data-block] [data-row-controls]{opacity:0}[data-block]:hover [data-row-controls],[data-block]:focus-within [data-row-controls],[data-block][data-row-open] [data-row-controls]{opacity:1}@media (hover:none){[data-block] [data-row-controls]{opacity:1}}`

export type Props = {
  blocks: BlockSpec[]
  /** the one block open to its content, if any */
  open: string | null
  onOpen: (id: string | null) => void
  /** per block: how it reads in the list, and whether it would be left out */
  info: (b: BlockSpec) => {summary: string; empty: boolean}
  onChange: (next: BlockSpec[]) => void
  /** returns the id of the block that is now in the list (new, or one that was in the order but hidden) */
  onAdd: (type: BlockType) => string | void
  onRemove: (b: BlockSpec) => void
  /** the block's own editor, always on show under its row (words, sketches, questions...) */
  inline?: (b: BlockSpec) => ReactNode
  /** the block's bar was clicked (not one of its buttons): the page it is on should be shown */
  onSelect?: (id: string) => void
  /** wording, and the page it starts: behind Wording */
  body: (b: BlockSpec) => ReactNode
  /** blocks kept in the order but not listed (nothing to show) */
  hidden?: Set<string>
}

export function BlockList({blocks, open, onOpen, info, onChange, onAdd, onRemove, inline, onSelect, body, hidden = new Set()}: Props) {
  const tight = useNarrow(TIGHT)
  const drag = useDrag('cards')

  const move = (id: string, to: number) => {
    const next = moveBlock(blocks, id, to)
    if (next !== blocks) onChange(next)
  }
  /* the rows that can be picked up, by their handles: the cover stays first and hidden blocks are not rows */
  const rows = blocks.filter((b) => b.type !== 'cover' && !hidden.has(b.id)).map((b) => b.id)
  /* the dragged one takes the place of the row that was where it lands */
  const drop = (next: string[], moved: string) => move(moved, blocks.findIndex((b) => b.id === rows[next.indexOf(moved)]))

  return (
    <Stack gap={1}>
      <style>{ROW_CSS}</style>
      {blocks.map((b, i) => {
        if (hidden.has(b.id)) return null
        const {summary, empty} = info(b)
        // the neighbours in the list, not in the order: hidden blocks are skipped over
        const prevShown = [...blocks.slice(0, i)].reverse().find((x) => !hidden.has(x.id))
        const nextShown = blocks.slice(i + 1).find((x) => !hidden.has(x.id))
        const isOpen = open === b.id
        const cover = b.type === 'cover'
        /* where it is tight it is inside the opened row: beside the buttons it lay over the block's name */
        const newPage = !cover && b.type !== 'newpage' && (
          <label data-row-controls style={{display: 'flex', flex: 'none', gap: 6, alignItems: 'center', cursor: 'pointer', padding: '14px 4px', margin: tight ? 0 : '-14px 0'}}>
            <input type="checkbox" aria-label="Starts a new page" checked={!!b.own} onChange={(e) => onChange(blocks.map((x) => (x.id === b.id ? {...x, own: e.currentTarget.checked || undefined} : x)))} />
            <Text size={0} muted>Starts a new page</Text>
          </label>
        )
        return (
          <Card key={b.id} border data-block data-block-id={b.id} data-type={b.type} {...(isOpen ? {'data-row-open': ''} : {})} style={drag.look(b.id)}
            {...(!cover && rows.length > 1 ? drag.on(b.id, rows, drop, (at) => !!at.closest('[data-drag]')) : {})}>
            <Flex align="center" gap={2} paddingX={2} paddingY={1} data-bar style={{cursor: onSelect ? 'pointer' : undefined}}
              onClick={(e) => { if (onSelect && !(e.target as HTMLElement).closest('button, input, label, [data-drag]')) onSelect(b.id) }}>
              {cover ? (
                <Box style={{width: 18}} />
              ) : (
                /* a finger's room around the grip, taking none in the row */
                <span data-drag aria-label="Drag to move" title="Drag to move" style={{cursor: 'grab', width: 44, height: 44, margin: '-13px', flex: 'none', alignItems: 'center', color: '#1a1a1a', userSelect: 'none', WebkitTouchCallout: 'none', display: 'flex', justifyContent: 'center'}}><Icon name="grip" size={18} /></span>
              )}
              <Box flex={1} style={{minWidth: 0}}>
                <Flex gap={2} align="baseline">
                  <Box flex={tight ? undefined : 'none'}><Text size={1} weight="medium">{BLOCK_NAME[b.type]}</Text></Box>
                  {/* a block whose editor is on show under the row already says what it holds there */}
                  {summary && !inline?.(b) && <Box flex={1} style={{minWidth: 0}} data-summary><Text size={1} textOverflow="ellipsis">{summary}</Text></Box>}
                  {empty && <Box flex={tight ? undefined : 'none'}><Text size={1}>{COPY.blocks.emptyNotShown}</Text></Box>}
                </Flex>
              </Box>
              {!tight && newPage}
              {!cover && (
                <span data-row-controls style={{display: 'flex'}}>
                  <RButton small variant="quiet" aria-label="Move up" title="Move up" disabled={!prevShown || prevShown.type === 'cover'} onClick={() => prevShown && move(b.id, blocks.indexOf(prevShown))}><Icon name="up" size={18} /></RButton>
                  <RButton small variant="quiet" aria-label="Move down" title="Move down" disabled={!nextShown} onClick={() => nextShown && move(b.id, blocks.indexOf(nextShown))}><Icon name="down" size={18} /></RButton>
                </span>
              )}
              <span data-row-controls style={{display: 'flex'}}><RButton small variant="quiet" data-open aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : b.id)}>{isOpen ? 'Close' : 'Wording'}</RButton>
                {!cover && <RButton small variant="quiet" aria-label="Remove" title={`Remove ${BLOCK_NAME[b.type]}`} data-remove-block onClick={() => { eatSecondPress(); onRemove(b) }}><Icon name="remove" size={18} /></RButton>}</span>
            </Flex>
            {inline?.(b) && <Box padding={3} data-inline style={{borderTop: '1px solid var(--card-border-color)'}}>{inline(b)}</Box>}
            {isOpen && (
              <Box padding={3} style={{borderTop: '1px solid var(--card-border-color)'}}>
                {tight && newPage}
                <Stack gap={3}>
                  {body(b)}
                </Stack>
              </Box>
            )}
          </Card>
        )
      })}
      <Flex>
        <PopMenu text="Add a block" onChoose={(t) => onAdd(t as BlockType)} grid={blockItems(ADDABLE.filter((t) => REPEATABLE.includes(t) || !blocks.some((b) => b.type === t && !hidden.has(b.id))))} />
      </Flex>
    </Stack>
  )
}
