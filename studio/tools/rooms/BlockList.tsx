/*
  The running order, one list for a computer and a phone: each block's name and what it holds, "Starts a new page", up,
  down, Wording and Remove, and Add a block. Blocks with nothing to show are left out (hidden); the cover stays first.
  On a computer every row shows its editor and is dragged by its handle; on a phone (board 3 of
  docs/superpowers/specs/rooms-ux-mockups) a row is one tidy line and ONE opens at a time, with plain elements only (no
  Sanity UI text fields or checkboxes). Undo brings a removed block back.
*/
import {eatSecondPress} from '../secondPress'
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {Box, Card, Flex, Stack, Text} from '@sanity/ui'
import type {BlockSpec, BlockType} from '../../../src/lib/rooms/deck/blocks'
import {PopMenu} from './PopMenu'
import {BLOCK_NAME, moveBlock, offers} from './blocksUi'
import {addItems} from './BlockArt'
import {Tick} from './Tick'
import {AddGrid} from '../AddGrid'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {TIGHT, useNarrow} from './narrow'
import {RButton} from '../button'
import {COLOR, FONT, INK} from '../look'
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
  /** the block's own editor (words, sketches, questions...) */
  inline?: (b: BlockSpec) => ReactNode
  /** the block's bar was clicked (not one of its buttons): the page it is on should be shown */
  onSelect?: (id: string) => void
  /** wording, and the page it starts: behind Wording */
  body: (b: BlockSpec) => ReactNode
  /** blocks kept in the order but not listed (nothing to show) */
  hidden?: Set<string>
}

export function BlockList({blocks, open, onOpen, info, onChange, onAdd, onRemove, inline, onSelect, body, hidden = new Set()}: Props) {
  const narrow = useNarrow()
  const tight = useNarrow(TIGHT)
  const drag = useDrag('cards')
  const [row, setRow] = useState<string | null>(null) // a phone's one open row
  const [adding, setAdding] = useState(false)

  // a phone's list of what can be added opens at the foot of the page, where the bar with Send stands over it: bring all of it into view
  const addList = useRef<HTMLDivElement>(null)
  useEffect(() => { if (adding) addList.current?.scrollIntoView({block: 'end'}) }, [adding])

  const move = (id: string, to: number) => {
    const next = moveBlock(blocks, id, to)
    if (next !== blocks) onChange(next)
  }
  const shown = blocks.filter((b) => !hidden.has(b.id))
  /* the rows that can be picked up, by their handles: not the cover */
  const rows = shown.filter((b) => b.type !== 'cover').map((b) => b.id)
  /* the dragged one takes the place of the row that was where it lands */
  const drop = (next: string[], moved: string) => move(moved, blocks.findIndex((b) => b.id === rows[next.indexOf(moved)]))
  const addable = addItems(offers(blocks, hidden))
  const toggle = (id: string) => {
    onOpen(null)
    setRow(row === id ? null : id)
    if (row !== id) onSelect?.(id)
  }

  const list = shown.map((b, i) => {
    const {summary, empty} = info(b)
    const cover = b.type === 'cover'
    // the neighbours in the list, not in the order: hidden blocks are skipped over
    const prev = shown[i - 1], next = shown[i + 1]
    const wordingShown = open === b.id
    const isOpen = narrow ? row === b.id : wordingShown
    const attrs = {'data-block': true, 'data-block-id': b.id, 'data-type': b.type, ...(isOpen ? {'data-row-open': ''} : {})}
    const words = COPY.blocks
    const newPage = !cover && b.type !== 'newpage' && (
      <Tick {...(narrow ? {} : {'data-row-controls': ''})} label={words.startsNewPage} on={!!b.own} onChange={(on) => onChange(blocks.map((x) => (x.id === b.id ? {...x, own: on || undefined} : x)))}
        style={narrow ? undefined : {flex: 'none', gap: 6, fontSize: 13, padding: '0 4px', margin: tight ? 0 : '-14px 0'}} />
    )
    const arrows = !cover && ([['up', words.moveUp, !prev || prev.type === 'cover' ? null : prev], ['down', words.moveDown, next]] as const).map(([icon, name, to]) => (
      <RButton key={icon} small={!narrow} aria-label={name} title={name} style={narrow ? {width: 48, padding: 0} : undefined} disabled={!to} onClick={() => to && move(b.id, blocks.indexOf(to))}><Icon name={icon} size={18} /></RButton>
    ))
    const remove = () => { eatSecondPress(); setRow(null); onRemove(b) }

    if (narrow) return (
      <div key={b.id} {...attrs} style={{background: isOpen ? COLOR.white : COLOR.gray, border: `1px solid ${isOpen ? COLOR.ink : COLOR.gray}`, borderRadius: 0}}>
        <button type="button" data-rfocus data-row-head aria-expanded={isOpen} onClick={() => toggle(b.id)}
          style={{all: 'unset', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '8px 12px', cursor: 'pointer'}}>
          <span style={{flex: 'none', width: 112, fontFamily: FONT.head, fontSize: 16, fontWeight: 600, lineHeight: '20px', color: COLOR.ink}}>{BLOCK_NAME[b.type]}</span>
          <span data-summary style={{flex: 1, minWidth: 0, fontFamily: FONT.body, fontSize: 14, lineHeight: '19px', color: COLOR.ink, overflowWrap: 'anywhere'}}>{empty ? words.emptyNotShown : summary}</span>
          <Icon name={isOpen ? 'chevron-up' : 'chevron-right'} size={18} />
        </button>
        {isOpen && (
          <div style={{display: 'flex', flexDirection: 'column', gap: 12, padding: '0 12px 12px'}}>
            {inline?.(b) && <div data-inline>{inline(b)}</div>}
            {newPage}
            {!cover && (
              <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                {arrows}
                <RButton aria-expanded={wordingShown} onClick={() => onOpen(wordingShown ? null : b.id)}>{wordingShown ? words.closeWording : words.wording}</RButton>
                <RButton takesAway onClick={remove}>{words.remove}</RButton>
              </div>
            )}
            {wordingShown && <div data-wording>{body(b)}</div>}
          </div>
        )}
      </div>
    )

    return (
      <Card key={b.id} border {...attrs} style={drag.look(b.id)} {...(!cover && rows.length > 1 ? drag.on(b.id, rows, drop, (at) => !!at.closest('[data-drag]')) : {})}>
        <Flex align="center" gap={2} paddingX={2} paddingY={1} data-bar style={{cursor: onSelect ? 'pointer' : undefined}}
          onClick={(e) => { if (onSelect && !(e.target as HTMLElement).closest('button, input, label, [data-drag]')) onSelect(b.id) }}>
          {cover ? (
            <Box style={{width: 18}} />
          ) : (
            /* a finger's room around the grip, taking none in the row */
            <span data-drag aria-label="Drag to move" title="Drag to move" style={{cursor: 'grab', width: 44, height: 44, margin: '-13px', flex: 'none', alignItems: 'center', color: INK, userSelect: 'none', WebkitTouchCallout: 'none', display: 'flex', justifyContent: 'center'}}><Icon name="grip" size={18} /></span>
          )}
          <Box flex={1} style={{minWidth: 0}}>
            <Flex gap={2} align="baseline">
              <Box flex={tight ? undefined : 'none'}><Text size={1} weight="medium">{BLOCK_NAME[b.type]}</Text></Box>
              {/* a block whose editor is on show under the row already says what it holds there */}
              {summary && !inline?.(b) && <Box flex={1} style={{minWidth: 0}} data-summary><Text size={1} textOverflow="ellipsis">{summary}</Text></Box>}
              {empty && <Box flex={tight ? undefined : 'none'}><Text size={1}>{words.emptyNotShown}</Text></Box>}
            </Flex>
          </Box>
          {!tight && newPage}
          {!cover && <span data-row-controls style={{display: 'flex'}}>{arrows}</span>}
          <span data-row-controls style={{display: 'flex'}}><RButton small data-open aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : b.id)}>{isOpen ? 'Close' : words.wording}</RButton>
            {!cover && <RButton small aria-label={words.remove} title={`${words.remove} ${BLOCK_NAME[b.type]}`} data-remove-block onClick={remove}><Icon name="remove" size={18} /></RButton>}</span>
        </Flex>
        {inline?.(b) && <Box padding={3} data-inline style={{borderTop: '1px solid var(--card-border-color)'}}>{inline(b)}</Box>}
        {/* where it is tight, Starts a new page is inside the opened row: beside the buttons it lay over the block's name */}
        {isOpen && (
          <Box padding={3} style={{borderTop: '1px solid var(--card-border-color)'}}>
            {tight && newPage}
            <Stack gap={3}>{body(b)}</Stack>
          </Box>
        )}
      </Card>
    )
  })

  if (!narrow) return (
    <Stack gap={1}>
      <style>{ROW_CSS}</style>
      {list}
      <Flex>
        <PopMenu text={COPY.blocks.add} onChoose={(t) => onAdd(t as BlockType)} grid={addable} />
      </Flex>
    </Stack>
  )
  return (
    <div data-phone-blocks style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      {list}
      <button type="button" data-rfocus data-add-toggle aria-expanded={adding} onClick={() => setAdding(!adding)}
        style={{all: 'unset', boxSizing: 'border-box', minHeight: 44, display: 'flex', alignItems: 'center', padding: 0, fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.navy, cursor: 'pointer'}}>
        + {COPY.blocks.add}
      </button>
      {adding && (
        <div ref={addList} data-add-list style={{scrollMarginBottom: 80, margin: '0 -8px'}}>
          <AddGrid items={addable} onChoose={(t) => { setAdding(false); const id = onAdd(t as BlockType); if (typeof id === 'string') setRow(id) }} />
        </div>
      )}
    </div>
  )
}
