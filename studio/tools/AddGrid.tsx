/*
  WHAT A PLUS CAN ADD, each as a small drawing of itself over its name. One grid for Pages (pages/AddSheet.tsx) and
  Rooms (rooms/BlockArt.tsx), so they look and press the same.
*/
import type {ReactNode} from 'react'
import {NAVY} from './look'

export type AddItem = {id: string; label: string; art: ReactNode}

/** A drawing's rectangle: an outline, or filled navy. */
export const r = (x: number, y: number, w: number, h: number, full = false) => <rect key={`${x},${y}`} x={x + (full ? 0 : 0.5)} y={y + (full ? 0 : 0.5)} width={full ? w : w - 1} height={full ? h : h - 1} fill={full ? NAVY : '#fff'} stroke={full ? undefined : NAVY} />

export function AddGrid({items, cols = 3, onChoose, menu = false}: {items: AddItem[]; cols?: number; onChoose: (id: string) => void; /** inside a menu: its buttons are menu items */ menu?: boolean}) {
  return (
    <div data-add-sheet style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 0, padding: 8}}>
      <style>{`[data-add-sheet] button:is(:hover, :focus-visible){box-shadow:inset 0 0 0 2px ${NAVY}}`}</style>
      {items.map((i) => (
        <button key={i.id} type="button" role={menu ? 'menuitem' : undefined} data-choose={i.id} data-rfocus onClick={() => onChoose(i.id)} style={{minHeight: 84, minWidth: 0, padding: '8px 4px', background: '#fff', color: NAVY, border: 0, borderRadius: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, font: '400 15px/18px "Gothic A1", sans-serif', textAlign: 'center', cursor: 'pointer', touchAction: 'manipulation'}}>
          <svg aria-hidden="true" viewBox="0 0 64 44" width="64" height="44" style={{display: 'block', flex: 'none'}}>{i.art}</svg>
          {i.label}
        </button>
      ))}
    </div>
  )
}
