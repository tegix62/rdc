/*
  The top bar of the Studio's tools, Pages and Rooms alike (Chris: one set of parts), on a computer and a phone: back and
  the name on the left, then Undo and Redo, then what this screen alone can do. Undo and Redo stand in the same place in both
  tools, because what follows them is always as wide. A long name takes two lines.
*/
import type {ReactNode} from 'react'
import {IconButton} from './button'
import {useNarrow} from './rooms/narrow'
import {COLOR, FONT, NAVY} from './look'

export const BAR_H = 56

type Data = {[k: `data-${string}`]: string | undefined}
export type History = {canUndo: boolean; undo: () => void; canRedo: boolean; redo: () => void}

export function ToolBar({back, name, onName, nameData, middle, history, actions, ...data}: {
  back?: {label: string; onPress: () => void; open?: boolean; data?: Data}
  name: string
  /** the name pressed: what is set about the thing as a whole (Page settings, Manage) */
  onName?: () => void
  nameData?: Data
  /** what stands after the name (Pages: Shuffle and the grids) */
  middle?: ReactNode
  /** 'slot': the open editor puts its own Undo and Redo here ([data-undo-slot]) */
  history?: History | 'slot'
  actions?: ReactNode
} & Data) {
  const narrow = useNarrow()
  const look = {minWidth: 0, minHeight: 44, padding: 0, border: 0, background: 'none', textAlign: 'left', fontFamily: FONT.head, /* on a phone a long word is set smaller, not broken */ fontSize: narrow ? (history && /\S{9}/.test(name) ? 13 : 15) : 16, fontWeight: 700, lineHeight: '18px', color: NAVY} as const
  /* whole lines only, and no dots: what does not fit is not there */
  const words = <span data-name-words style={{display: 'block', maxHeight: 36, overflow: 'hidden', overflowWrap: 'break-word'}}>{name}</span>
  return (
    <div data-tool-bar {...data} style={{position: 'sticky', top: 0, zIndex: 5, display: 'flex', alignItems: 'center', gap: narrow ? 0 : 8, height: BAR_H, flex: `0 0 ${BAR_H}px`, padding: narrow ? '0 8px 0 0' : '0 8px', boxSizing: 'border-box', borderBottom: `1px solid ${NAVY}`, background: COLOR.white}}>
      {back ? <IconButton icon="back" label={back.label} onPress={back.onPress} data-back="" data-list-open={back.open ? '' : undefined} {...back.data} /> : <span style={{width: narrow ? 16 : 0, flex: 'none'}} /> /* the name stands 16px in, as a list's rows do */}
      {onName
        ? <button type="button" title={name} onClick={onName} style={{...look, flex: middle ? '0 1 auto' : '1 1 0', ...(middle ? {minWidth: 60, maxWidth: 240} : {}), cursor: 'pointer'}} {...nameData}>{words}</button>
        : name && <span title={name} style={{...look, flex: middle ? '0 0 auto' /* what follows stands beside it */ : '1 1 0', display: 'flex', alignItems: 'center'}} {...nameData}>{words}</span>}
      {middle}
      {middle && <div style={{flex: '1 1 0'}} />}
      {history && (
        <div data-history style={{display: 'flex', flex: 'none', gap: narrow ? 0 : 8, minWidth: narrow ? 88 : 96}}>
          {history === 'slot' ? <span data-undo-slot style={{display: 'flex'}} /> : <>
            <IconButton icon="undo" label="Undo" off={!history.canUndo} onPress={history.undo} data-undo="" />
            <IconButton icon="redo" label="Redo" off={!history.canRedo} onPress={history.redo} data-redo="" />
          </>}
        </div>
      )}
      {(actions || history) && <div data-actions style={{display: 'flex', flex: 'none', alignItems: 'center', justifyContent: 'flex-end', gap: narrow ? 0 : 8, ...(history ? {minWidth: narrow ? 164 : 'min(176px, 18vw)' /* a narrow window gives this room to the name */} : {})}}>{actions}</div>}
    </div>
  )
}
