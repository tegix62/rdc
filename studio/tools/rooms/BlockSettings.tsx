/*
  What can be changed about one block: its own editor, its words, "Starts a new page", and Remove. The one part behind
  the list in Contents (BlockList) and the panel of what was tapped on the page (composer/BlockPanel).
*/
import type {ReactNode} from 'react'
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {RButton} from '../button'
import {eatSecondPress} from '../secondPress'
import {Tick} from './Tick'
import {COPY} from './ui/copy'

export function BlockSettings({block: b, inline, body, onOwn, onRemove, moves}: {
  block: BlockSpec
  inline?: (b: BlockSpec) => ReactNode; body: (b: BlockSpec) => ReactNode
  onOwn: (on: boolean) => unknown; onRemove: () => void
  /** up and down, in the list: they share Remove's row */
  moves?: ReactNode
}) {
  const editor = inline?.(b)
  const cover = b.type === 'cover'
  return (
    <>
      {editor && <div data-inline>{editor}</div>}
      <div data-wording>{body(b)}</div>
      {!cover && b.type !== 'newpage' && <Tick label={COPY.blocks.startsNewPage} on={!!b.own} onChange={onOwn} />}
      {!cover && (
        <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center'}}>
          {moves}
          <RButton takesAway data-remove-block onClick={() => { eatSecondPress(); onRemove() }}>{COPY.blocks.remove}</RButton>
        </div>
      )}
    </>
  )
}
