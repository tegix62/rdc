/* PAGES: the plus on the strips and the empty places. Drawn, not typed: two bars, navy unless the page's colour needs white, 2px, square ends, 16px across. */
import type {CSSProperties, MouseEvent} from 'react'
import {COLOR, NAVY, FAINT} from '../look'
import {afterPress} from './PhoneChrome'

export function Plus({color = NAVY}: {color?: string}) {
  return (
    <span aria-hidden="true" data-plus style={{position: 'relative', display: 'block', width: 16, height: 16, flex: 'none'}}>
      <span style={{position: 'absolute', left: 0, top: 7, width: 16, height: 2, background: color}} />
      <span style={{position: 'absolute', left: 7, top: 0, width: 2, height: 16, background: color}} />
    </span>
  )
}

const middle: CSSProperties = {display: 'flex', alignItems: 'center', justifyContent: 'center'}
/** Where a piece can go: a dashed box. */
export const dashed = (color: string = FAINT) => `2px dashed ${color}`

/** A plus that is pressed, on a spot of a finger's size (`hole`: the white it clears round its two bars). `bar`: the long dashed one at the end. */
export function PlusButton({kind, label = 'Place here', open, onPress, style, hole, bar}: {kind: 'gap' | 'row' | 'end'; label?: string; open: boolean; onPress: (e: MouseEvent<HTMLElement>) => void; style: CSSProperties; hole: CSSProperties; bar?: boolean}) {
  return (
    <button type="button" data-add-zone data-plus-spot={kind} data-plus-open={open ? '' : undefined} aria-label={label} onPointerDown={(e) => e.stopPropagation()} {...afterPress((e) => { e.stopPropagation(); onPress(e) })}
      style={{position: 'absolute', margin: 0, padding: 0, border: bar ? dashed() : 0, borderRadius: 0, background: bar ? COLOR.white : 'none', ...middle, cursor: 'pointer', touchAction: 'manipulation', ...style}}>
      <span style={{...middle, background: COLOR.white, ...hole}}><Plus /></span>
    </button>
  )
}

/** The place under the pointer, or the one the menu is open for, on a computer: a dashed box with a plus. */
export const PlaceHere = ({at, color, plus, label}: {at: {x: number; y: number; w: number; h: number}; color: string; plus?: string; label?: string}) => (
  <div data-place-here aria-label={label} style={{position: 'absolute', left: at.x, top: at.y, width: at.w, height: at.h, zIndex: 2, boxSizing: 'border-box', border: dashed(color), pointerEvents: 'none', ...middle}}><Plus color={plus} /></div>
)
