/*
  PAGES: the tray above the page (56px, R4-01): what the tool passes in, the grids, Free, Zoom out, then Undo at the right.
  A lit grid has its lines showing; clicking it again hides them.
*/
import type {ReactNode} from 'react'
import type {GridId} from './PageCanvas'

const NAVY = '#002885'
const INK = '#1a1a1a'
const BTN = {height: 40, minWidth: 40, padding: '0 14px', background: '#fff', color: INK, border: `1px solid ${INK}`, borderRadius: 0, fontFamily: '"Gothic A1", sans-serif', fontSize: 14, fontWeight: 400, boxSizing: 'border-box', cursor: 'pointer'} as const
const SEL = {...BTN, background: '#e6e6e6', color: NAVY, border: `2px solid ${NAVY}`, fontWeight: 700} as const
const OFF = {...BTN, color: INK, cursor: 'default', background: '#f4f4f4'} as const

export const btnStyle = (on = false, off = false) => (off ? OFF : on ? SEL : BTN)

export function Bar({grid, onGrid, gridOn, free, setFree, zoom, setZoom, canUndo, undo, canRedo, redo, left, middle, right}: {
  grid: GridId; onGrid: (g: GridId) => void; gridOn: boolean; free: boolean; setFree: (b: boolean) => void
  zoom: boolean; setZoom: (b: boolean) => void; canUndo: boolean; undo: () => void; canRedo: boolean; redo: () => void
  left?: ReactNode; middle?: ReactNode; right?: ReactNode
}) {
  const sep = <div style={{width: 1, height: 32, background: INK}} />
  return (
    <div data-tray style={{display: 'flex', alignItems: 'center', gap: 8, height: 56, flex: '0 0 56px', padding: '0 16px', boxSizing: 'border-box', borderBottom: `1px solid ${INK}`, background: '#fff'}}>
      {left}
      {left ? sep : null}
      {middle}
      {middle ? sep : null}
      {(['gerstner', 'six', 'tufte'] as GridId[]).map((g) => (
        <button key={g} type="button" data-grid-choice={g} aria-pressed={gridOn && grid === g} style={btnStyle(gridOn && grid === g)} onClick={() => onGrid(g)}>{g[0].toUpperCase() + g.slice(1)}</button>
      ))}
      <button type="button" data-free aria-pressed={free} title="Boxes and loose pieces ignore the column lines while this is on" style={btnStyle(free)} onClick={() => setFree(!free)}>Free</button>
      <button type="button" data-zoom aria-pressed={zoom} style={btnStyle(zoom)} onClick={() => setZoom(!zoom)}>Zoom out</button>
      <div style={{flex: '1 1 0'}} />
      <button type="button" data-undo disabled={!canUndo} style={btnStyle(false, !canUndo)} onClick={undo}>Undo</button>
      <button type="button" data-redo disabled={!canRedo} style={btnStyle(false, !canRedo)} onClick={redo}>Redo</button>
      {right}
    </div>
  )
}
