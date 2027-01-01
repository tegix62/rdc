/*
  What you tapped on the page, to change it there (spec 2027-01-01): the block's own editor, its words, and Remove, beside
  the pages while Contents is closed. The same editor and words the list in Contents opens (BlockList).
*/
import type {ReactNode} from 'react'
import type {BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import {IconButton, RButton} from '../../button'
import {COLOR, FONT} from '../../look'
import {BLOCK_NAME} from '../blocksUi'
import {Tick} from '../Tick'
import {COPY} from '../ui/copy'

export function BlockPanel({block: b, sheet, busy, inline, body, onOwn, onRemove, onClose}: {
  block: BlockSpec; /** on a phone: up from the bottom, over the Send bar */ sheet: boolean; busy: string
  inline: (b: BlockSpec) => ReactNode; body: (b: BlockSpec) => ReactNode
  onOwn: (on: boolean) => unknown; onRemove: () => void; onClose: () => void
}) {
  const editor = inline(b)
  const cover = b.type === 'cover'
  return (
    <aside data-block-panel data-block data-block-id={b.id} data-type={b.type} aria-label={BLOCK_NAME[b.type]} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}
      style={{boxSizing: 'border-box', overflow: 'auto', background: COLOR.white, color: COLOR.ink, padding: '8px 16px 24px', display: 'grid', alignContent: 'start', gap: 16,
        ...(sheet ? {position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 10, maxHeight: '70vh', borderTop: '2px solid ' + COLOR.navy} : {width: 360, flex: 'none', borderLeft: '1px solid ' + COLOR.ink, position: 'sticky', top: 0, maxHeight: 'var(--room-h, calc(100vh - 150px))'})}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8, marginRight: -12}}>
        <b style={{flex: 1, fontFamily: FONT.head, fontSize: 20}}>{BLOCK_NAME[b.type]}</b>
        <IconButton icon="close" label={COPY.blocks.closePanel} onPress={onClose} data-panel-close="" />
      </div>
      {busy && <p role="status" style={{margin: 0, fontFamily: FONT.body, fontSize: 15}}>{busy}</p>}
      {editor && <div data-inline>{editor}</div>}
      {body(b)}
      {!cover && b.type !== 'newpage' && <Tick label={COPY.blocks.startsNewPage} on={!!b.own} onChange={onOwn} />}
      {!cover && <div><RButton takesAway data-remove-block onClick={onRemove}>{COPY.blocks.remove}</RButton></div>}
    </aside>
  )
}
