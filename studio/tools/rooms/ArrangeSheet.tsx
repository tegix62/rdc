/*
  Arranging a page by hand on a phone: two rows of icons at the foot of the screen, over Send, like a picked piece's row
  in Pages. Move, smaller, bigger, snap to grid, done; take the box off the page, trade places, the page earlier or
  later. A tap on a box on the page picks it. The moves are arrangeSteps.ts over hand.ts, the same rules the drag uses.
  Every word (each button's name) from ui/copy.ts.
*/
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import type {LatticeName} from '../../../src/lib/rooms/deck/grid'
import {pushBlock, setFree} from '../../../src/lib/rooms/deck/hand'
import type {HandPage} from '../../../src/lib/rooms/deck/types'
import {nudgeBox, sizeBox, swapBoxes, type Dir} from './arrangeSteps'
import {COPY} from './ui/copy'
import {IconButton, RButton} from '../button'
import {BarPop} from '../pages/BarPop'
import {Icon} from '../icons'
import {COLOR, NAVY} from '../look'
type Props = {
  hand: HandPage
  blocks: BlockSpec[]
  lattice: LatticeName
  name: (blockId: string) => string
  selected: number
  onSelect: (i: number) => void
  onChange: (h: HandPage) => void
  onMovePage: (delta: -1 | 1) => void
  canEarlier: boolean
  canLater: boolean
  onClose: () => void
  /** opens the selected box's settings */
  onEdit: (block: string) => void
}

const L = COPY.layout
const MOVES: [Dir, string][] = [['left', L.moveLeft], ['up', COPY.blocks.moveUp], ['down', COPY.blocks.moveDown], ['right', L.moveRight]]
const ROW = {display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, padding: '4px 8px', boxSizing: 'border-box'} as const

export function ArrangeSheet({hand, blocks, lattice, name, selected, onSelect, onEdit, onChange, onMovePage, canEarlier, canLater, onClose}: Props) {
  const i = Math.min(selected, Math.max(0, hand.boxes.length - 1))
  const has = hand.boxes.length > 0
  const others = hand.boxes.map((b, k) => ({b, k})).filter(({b, k}) => k !== i && swapBoxes(hand, blocks, i, k) !== hand)
  return (
    <>
      {/* the room the rows stand over, so the end of the page can still be scrolled to */}
      <div style={{height: 112}} />
      <div data-arrange data-phone-tools role="region" aria-label={L.arrangeTitle} style={{position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 5, background: COLOR.white, borderTop: `1px solid ${NAVY}`}}>
        <div style={ROW}>
          {MOVES.map(([dir, label]) => <IconButton key={dir} icon={dir} label={label} off={!has} onPress={() => onChange(nudgeBox(hand, blocks, i, dir, lattice))} />)}
          <IconButton icon="minus" label={L.smaller} off={!has} onPress={() => onChange(sizeBox(hand, blocks, i, false, lattice))} />
          <IconButton icon="plus" label={L.bigger} off={!has} onPress={() => onChange(sizeBox(hand, blocks, i, true, lattice))} />
          <IconButton icon="snap" label={L.snap} on={!hand.free} onPress={() => onChange(setFree(hand, !hand.free))} />
          <IconButton icon="check" label={L.done} onPress={onClose} />
        </div>
        <div style={ROW}>
          <IconButton icon="remove" label={L.moveOff} off={!has} onPress={() => { onChange(pushBlock(hand, i)); onSelect(0) }} />
          {others.length > 0 && (
            <BarPop button={(press, open) => <RButton aria-label={L.swapTitle} title={L.swapTitle} aria-expanded={open} onClick={press} style={{width: 44, height: 44, padding: 0, background: COLOR.white}}><Icon name="swap" /></RButton>}>
              {(close) => <div data-swap style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>{others.map(({b, k}) => <RButton key={k} data-swap-with onClick={() => { close(); onChange(swapBoxes(hand, blocks, i, k)) }} style={{height: 44}}>{[name(b.block), (!name(b.block) || hand.boxes.some((x, j) => j !== k && x.block === b.block)) && k + 1].filter(Boolean).join(' ')}</RButton>)}</div>}
            </BarPop>
          )}
          <IconButton icon="options" label={L.editBox} off={!has} onPress={() => onEdit(hand.boxes[i].block)} />
          <span style={{flex: 1}} />
          <IconButton icon="page-earlier" label={L.earlier} off={!canEarlier} onPress={() => onMovePage(-1)} />
          <IconButton icon="page-later" label={L.later} off={!canLater} onPress={() => onMovePage(1)} />
        </div>
      </div>
    </>
  )
}
