/*
  PAGES, on a computer: what it puts in the tools' bar (tools/ToolBar.tsx). Back to the list, the page's name (its settings), Shuffle and what it
  has made, the grids and Free; then the phone's page beside this one, Undo, Redo, Publish. A lit grid has its lines
  showing; clicking it again hides them. Everything about a piece stands on the piece (PageCanvas, PostCanvas).
*/
import type {ReactNode} from 'react'
import {Icon} from '../icons'
import {Group, IconButton, phoneBtn} from './PhoneChrome'
import {ToolBar} from '../ToolBar'
import {GRID_IDS} from './gridLines'
import type {GridId} from './gridLines'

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
    <ToolBar data-tray="" back={{label: 'Pages', onPress: onPages, open: listOpen}} name={title} onName={onTitle} nameData={{'data-page-name': ''}}
      history={{canUndo, undo, canRedo, redo}}
      middle={<>
        {onShuffle && <button type="button" data-shuffle style={{...phoneBtn(false, false, true), padding: '0 14px'}} onClick={onShuffle}>Shuffle</button>}
        {deals}
        {onGrid && <Group>
          {GRID_IDS.map((g) => choice(g, gridOn && grid === g, () => onGrid(g), {'data-grid-choice': g}))}
          {choice('free', free, () => setFree(!free), {'data-free': ''})}
        </Group>}
      </>}
      actions={<>
        <IconButton icon="phone" label="Phone" on={beside} onPress={() => setBeside(!beside)} data-beside="" />
        {publish}
      </>} />
  )
}
