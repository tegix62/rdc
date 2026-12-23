/*
  Arrange a page with buttons (board 9 of docs/superpowers/specs/rooms-ux-mockups): pick a box, nudge it a column or a
  row, make it bigger or smaller, snap to grid on or off, move it off the page, move the page earlier or later. It sits
  under the page, which stays on screen so each change shows. The moves are arrangeSteps.ts over hand.ts, the same
  rules the drag uses. Plain elements, every word from ui/copy.ts.
*/
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import type {LatticeName} from '../../../src/lib/rooms/deck/grid'
import {pushBlock, setFree} from '../../../src/lib/rooms/deck/hand'
import type {HandPage} from '../../../src/lib/rooms/deck/types'
import {nudgeBox, sizeBox, swapBoxes, type Dir} from './arrangeSteps'
import {RoomsCheckbox} from './RoomsCheckbox'
import {COPY} from './ui/copy'
import {Icon, type IconName} from '../icons'
import {RButton} from './ui/RButton'
import {COLOR, FONT} from '../look'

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
}

const L = COPY.layout
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}
const PAD: {dir: Dir; icon: IconName; label: string; col: number; row: number}[] = [
  {dir: 'up', icon: 'up', label: COPY.blocks.moveUp, col: 2, row: 1},
  {dir: 'left', icon: 'left', label: L.moveLeft, col: 1, row: 2},
  {dir: 'right', icon: 'right', label: L.moveRight, col: 3, row: 2},
  {dir: 'down', icon: 'down', label: COPY.blocks.moveDown, col: 2, row: 3},
]

export function ArrangeSheet({hand, blocks, lattice, name, selected, onSelect, onChange, onMovePage, canEarlier, canLater, onClose}: Props) {
  const i = Math.min(selected, Math.max(0, hand.boxes.length - 1))
  const has = hand.boxes.length > 0
  return (
    <div data-arrange style={{display: 'flex', flexDirection: 'column', gap: 12, padding: 12, background: COLOR.white}}>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
        <span style={{fontFamily: FONT.head, fontSize: 17, fontWeight: 600, color: COLOR.ink}}>{L.arrangeTitle}</span>
        <RButton variant="quiet" onClick={onClose}>{L.done}</RButton>
      </div>
      <div>
        <div style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink, marginBottom: 6}}>{L.pickBox}</div>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          {hand.boxes.map((b, k) => (
            <RButton key={k} data-arrange-box aria-pressed={k === i} style={{height: 44, ...(k === i ? SELECTED : {})}} onClick={() => onSelect(k)}>{name(b.block) || `${k + 1}`}</RButton>
          ))}
        </div>
      </div>
      {has && (
        <div style={{display: 'flex', gap: 16, alignItems: 'flex-start'}}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 48px)', gridTemplateRows: 'repeat(3, 48px)', gap: 4, flex: 'none'}}>
            {PAD.map((p) => (
              <RButton key={p.dir} aria-label={p.label} style={{gridColumn: p.col, gridRow: p.row, width: 48, padding: 0}} onClick={() => onChange(nudgeBox(hand, blocks, i, p.dir, lattice))}><Icon name={p.icon} size={18} /></RButton>
            ))}
          </div>
          <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 8}}>
            <div style={{display: 'flex', gap: 8}}>
              <RButton style={{flex: 1}} onClick={() => onChange(sizeBox(hand, blocks, i, false, lattice))}>{L.smaller}</RButton>
              <RButton style={{flex: 1}} onClick={() => onChange(sizeBox(hand, blocks, i, true, lattice))}>{L.bigger}</RButton>
            </div>
            <label style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.ink}}>
              <RoomsCheckbox aria-label={L.snap} checked={!hand.free} onChange={(e) => onChange(setFree(hand, !e.currentTarget.checked))} />
              {L.snap}
            </label>
            <RButton onClick={() => { onChange(pushBlock(hand, i)); onSelect(0) }}>{L.moveOff}</RButton>
          </div>
        </div>
      )}
      {has && hand.boxes.some((b, k) => k !== i && b.block !== hand.boxes[i]?.block) && (
        <div data-swap>
          <div style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink, marginBottom: 6}}>{L.swapTitle}</div>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            {hand.boxes.map((b, k) => (k === i || b.block === hand.boxes[i]?.block ? null : <RButton key={k} data-swap-with onClick={() => onChange(swapBoxes(hand, blocks, i, k))} style={{height: 44}}>{name(b.block) || `${k + 1}`}</RButton>))}
          </div>
        </div>
      )}
      <div style={{display: 'flex', gap: 8}}>
        <RButton style={{flex: 1}} disabled={!canEarlier} onClick={() => onMovePage(-1)}>{L.earlier}</RButton>
        <RButton style={{flex: 1}} disabled={!canLater} onClick={() => onMovePage(1)}>{L.later}</RButton>
      </div>
      <div style={{fontFamily: FONT.body, fontSize: 13, lineHeight: '18px', color: COLOR.ink}}>{L.dragHint}</div>
    </div>
  )
}
