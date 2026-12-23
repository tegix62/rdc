/*
  PAGES, on a computer: the one bar above the page. Back to the list, the page's name (its settings), Shuffle and what it
  has made, the grids and Free; then the phone's page beside this one, Undo, Redo, Publish. A lit grid has its lines
  showing; clicking it again hides them. Everything about a piece stands on the piece (PageCanvas, PostCanvas).
*/
import type {ReactNode} from 'react'
import {Icon} from '../icons'
import {FINGER, Group, IconButton, phoneBtn} from './PhoneChrome'
import {GRID_IDS} from './gridLines'
import type {GridId} from './gridLines'
import {NAVY} from '../look'


export function Bar({title, onPages, listOpen, onTitle, onShuffle, deals, grid, onGrid, gridOn, free, setFree, beside, setBeside, canUndo, undo, canRedo, redo, publish}: {
  title: string; onPages: () => void; listOpen: boolean; onTitle: () => void; /** none: the page is not one to shuffle (Home) */ onShuffle?: () => void
  /** The shuffles, after there are any (DealsStrip). */
  deals: ReactNode
  /** none: the grids say nothing about this page (Home) */ grid: GridId; onGrid?: (g: GridId) => void; gridOn: boolean; free: boolean; setFree: (b: boolean) => void
  /** The phone's page stands beside the computer's. */
  beside: boolean; setBeside: (b: boolean) => void
  canUndo: boolean; undo: () => void; canRedo: boolean; redo: () => void; publish: ReactNode
}) {
  const choice = (g: GridId | 'free', on: boolean, press: () => void, data: Record<string, string>) => (
    <button key={g} type="button" aria-pressed={on} title={g === 'free' ? 'Boxes and loose pieces ignore the column lines while this is on' : undefined} onClick={press} style={{...phoneBtn(on), gap: 6, padding: '0 10px'}} {...data}><Icon name={g} />{g[0].toUpperCase() + g.slice(1)}</button>
  )
  return (
    <div data-tray style={{display: 'flex', alignItems: 'center', gap: 8, height: 56, flex: '0 0 56px', padding: '0 8px', boxSizing: 'border-box', borderBottom: `1px solid ${NAVY}`, background: '#fff'}}>
      <IconButton icon="back" label="Pages" on={undefined} onPress={onPages} data-back="" data-list-open={listOpen ? '' : undefined} />
      <button type="button" data-page-name title={title} onClick={onTitle} style={{flex: '0 1 auto', minWidth: 60, maxWidth: 240, height: FINGER, padding: '0 8px 0 0', border: 0, background: 'none', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', font: '700 16px "Inter Tight", sans-serif', color: NAVY, cursor: 'pointer'}}>{title}</button>
      {onShuffle && <button type="button" data-shuffle style={{...phoneBtn(false, false, true), padding: '0 14px'}} onClick={onShuffle}>Shuffle</button>}
      {deals}
      {onGrid && <Group>
        {GRID_IDS.map((g) => choice(g, gridOn && grid === g, () => onGrid(g), {'data-grid-choice': g}))}
        {choice('free', free, () => setFree(!free), {'data-free': ''})}
      </Group>}
      <div style={{flex: '1 1 0'}} />
      <IconButton icon="phone" label="Phone" on={beside} onPress={() => setBeside(!beside)} data-beside="" />
      <IconButton icon="undo" label="Undo" off={!canUndo} onPress={undo} data-undo="" />
      <IconButton icon="redo" label="Redo" off={!canRedo} onPress={redo} data-redo="" />
      {publish}
    </div>
  )
}
