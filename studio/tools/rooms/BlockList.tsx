/*
  The running order, on a computer and a phone alike: one row per block with its name and what it holds, ONE open at a
  time to its settings (BlockSettings). Where there is room, a block's own editor shows under its row all the time; on a
  phone it is inside the open row. A row is picked up by its grip; the cover stays first. Blocks with nothing to show are
  left out of the list (hidden); "Add a block" brings one in.
*/
import type {ReactNode} from 'react'
import type {BlockSpec, BlockType} from '../../../src/lib/rooms/deck/blocks'
import {PopMenu} from './PopMenu'
import {BlockSettings} from './BlockSettings'
import {BLOCK_NAME, moveBlock, offers} from './blocksUi'
import {addItems} from './BlockArt'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {IconButton, RButton} from '../button'
import {COLOR, FONT} from '../look'
import {useDrag} from '../useDrag'
import {useNarrow} from './narrow'

export type Props = {
  blocks: BlockSpec[]
  /** the one block open to its settings, if any */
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
  deck?: boolean
  /** the plus offers a whole case study too */
  study?: boolean
  /** a row was pressed: the page it is on should be shown */
  onSelect?: (id: string) => void
  /** the block's words */
  body: (b: BlockSpec) => ReactNode
  /** blocks kept in the order but not listed (nothing to show) */
  hidden?: Set<string>
}

export function BlockList({blocks, open, onOpen, info, onChange, onAdd, onRemove, inline, onSelect, body, hidden = new Set(), deck, study}: Props) {
  const drag = useDrag('cards')
  const narrow = useNarrow()
  const move = (id: string, to: number) => {
    const next = moveBlock(blocks, id, to)
    if (next !== blocks) onChange(next)
  }
  /* the rows that can be picked up, by their grips: the cover stays first and hidden blocks are not rows */
  const rows = blocks.filter((b) => b.type !== 'cover' && !hidden.has(b.id)).map((b) => b.id)
  /* the dragged one takes the place of the row that was where it lands */
  const drop = (next: string[], moved: string) => move(moved, blocks.findIndex((b) => b.id === rows[next.indexOf(moved)]))

  return (
    <div data-block-list style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      {blocks.map((b, i) => {
        if (hidden.has(b.id)) return null
        const {summary, empty} = info(b)
        // the neighbours in the list, not in the order: hidden blocks are skipped over
        const prevShown = [...blocks.slice(0, i)].reverse().find((x) => !hidden.has(x.id))
        const nextShown = blocks.slice(i + 1).find((x) => !hidden.has(x.id))
        const isOpen = open === b.id
        const cover = b.type === 'cover'
        const onShow = narrow ? null : inline?.(b)
        return (
          <div key={b.id} data-block data-block-id={b.id} data-type={b.type} {...(isOpen ? {'data-row-open': ''} : {})}
            style={{background: isOpen ? COLOR.white : COLOR.gray, border: `1px solid ${isOpen ? COLOR.ink : COLOR.gray}`, ...drag.look(b.id)}}
            {...(!cover && rows.length > 1 ? drag.on(b.id, rows, drop, (at) => !!at.closest('[data-drag]')) : {})}>
            <div data-bar style={{display: 'flex', alignItems: 'center'}}>
              {cover ? <span style={{width: 32, flex: 'none'}} /> : (
                /* a finger's room around the grip */
                <span data-drag aria-label={COPY.blocks.drag} title={COPY.blocks.drag} style={{cursor: 'grab', width: 44, height: 44, margin: narrow ? '0 -12px 0 0' : '-4px -12px -4px 0', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: COLOR.ink, userSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none'}}><Icon name="grip" size={18} /></span>
              )}
              <RButton data-row-head data-open aria-expanded={isOpen} onClick={() => { onOpen(isOpen ? null : b.id); onSelect?.(b.id) }}
                style={{flex: 1, minWidth: 0, height: 'auto', minHeight: narrow ? 48 : 36, justifyContent: 'flex-start', gap: 10, padding: narrow ? '8px 12px' : '2px 12px', textAlign: 'left', whiteSpace: 'normal', color: COLOR.ink}}>
                <span style={{flex: 'none', width: 112, fontSize: narrow ? 16 : 14, lineHeight: '20px'}}>{BLOCK_NAME[b.type]}</span>
                {/* an editor on show under the row already says what it holds. An open row says nothing here either: words typed in
                    it must not make it grow, and move the row that is about to be pressed */}
                <span {...(onShow || isOpen ? {} : {'data-summary': ''})} style={{flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 400, fontSize: 14, lineHeight: '19px', overflowWrap: 'anywhere'}}>{empty ? COPY.blocks.emptyNotShown : onShow || isOpen ? '' : summary}</span>
                <Icon name={isOpen ? 'chevron-up' : 'chevron-right'} size={18} />
              </RButton>
            </div>
            {onShow && <div data-inline style={{padding: '0 12px 12px'}}>{onShow}</div>}
            {isOpen && (
              <div style={{display: 'flex', flexDirection: 'column', gap: 12, padding: '0 12px 12px'}}>
                <BlockSettings block={b} inline={narrow ? inline : undefined} body={body}
                  onOwn={(on) => onChange(blocks.map((x) => (x.id === b.id ? {...x, own: on || undefined} : x)))}
                  onRemove={() => onRemove(b)}
                  moves={<>
                    <IconButton icon="up" label={COPY.blocks.moveUp} off={!prevShown || prevShown.type === 'cover'} onPress={() => prevShown && move(b.id, blocks.indexOf(prevShown))} />
                    <IconButton icon="down" label={COPY.blocks.moveDown} off={!nextShown} onPress={() => nextShown && move(b.id, blocks.indexOf(nextShown))} />
                  </>} />
              </div>
            )}
          </div>
        )
      })}
      <div><PopMenu text={COPY.blocks.add} onChoose={(t) => { const id = onAdd(t as BlockType); if (typeof id === 'string') onOpen(id) }} grid={addItems(offers(blocks, hidden, deck), study)} /></div>
    </div>
  )
}
