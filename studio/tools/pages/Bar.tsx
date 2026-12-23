/*
  PAGES, on a computer: what it puts in the tools' bar (tools/ToolBar.tsx). Back to the list, the page's name (its settings), Shuffle and what it
  has made, the grids and Free; then the phone's page beside this one, Undo, Redo, Publish. A lit grid has its lines
  showing; clicking it again hides them. Everything about a piece stands on the piece (PageCanvas, PostCanvas).
*/
import {useNarrow} from '../rooms/narrow'
import type {ReactNode} from 'react'
import {Icon} from '../icons'
import {Group, IconButton, RButton} from '../button'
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
  /* a window too narrow for the words shows the grids' pictures alone */
  const tight = useNarrow('(max-width: 999px)')
  const choice = (g: GridId | 'free', on: boolean, press: () => void, data: Record<string, string>) => (
    <RButton key={g} aria-pressed={on} aria-label={tight ? g[0].toUpperCase() + g.slice(1) : undefined} title={g === 'free' ? 'Boxes and loose pieces ignore the column lines while this is on' : tight ? g[0].toUpperCase() + g.slice(1) : undefined} onClick={press} style={{gap: 6, padding: tight ? '0 6px' : '0 10px'}} {...data}><Icon name={g} />{!tight && g[0].toUpperCase() + g.slice(1)}</RButton>
  )
  return (
    <ToolBar data-tray="" back={{label: 'Pages', onPress: onPages, open: listOpen}} name={title} onName={onTitle} nameData={{'data-page-name': ''}}
      history={{canUndo, undo, canRedo, redo}}
      middle={<>
        {onShuffle && <RButton data-shuffle style={{flex: 'none'}} onClick={onShuffle}>Shuffle</RButton>}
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
