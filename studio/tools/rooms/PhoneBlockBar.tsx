/*
  What you can do with the block picked in the Phone preview, as one row of icons, like a picked piece in Pages: up,
  down, its looks, its words. A second tap on the block, or a tap off any block, puts it down. The cover cannot move.
  On a phone the row stands at the foot of the screen, over Send (Chris, 31 Dec). Every word from ui/copy.ts.
*/
import {useState} from 'react'
import {COPY} from './ui/copy'
import {IconButton, RButton} from '../button'
import {Icon} from '../icons'
import {COLOR, NAVY} from '../look'

const K = COPY.looks
export type BarLookKind = 'cover' | 'set' | 'board' | 'next'
const CHOICES: Record<BarLookKind, readonly string[]> = {cover: K.coverLooks, set: K.setLooks, board: K.boardLooks, next: K.nextLooks}

export function PhoneBlockBar({foot, name, canMove, canUp, canDown, onUp, onDown, lookKind, look, browseOn, onLook, onWords}: {
  /** at the foot of the screen (a phone); else it sticks under the preview (a desktop window) */
  foot: boolean
  name: string; canMove: boolean; canUp: boolean; canDown: boolean; onUp: () => void; onDown: () => void
  /** the blocks that have looks to choose; null for the rest */
  lookKind: BarLookKind | null; look: number | undefined; browseOn: boolean
  onLook: (look: number | null) => void; onWords: () => void
}) {
  const [looksOpen, setLooksOpen] = useState(false)
  return (
    <div data-phone-blockbar role="region" aria-label={name} style={{...(foot ? {position: 'fixed', left: 0, right: 0} : {position: 'sticky'}), bottom: 0, zIndex: 5, background: COLOR.white, color: COLOR.ink, borderTop: `1px solid ${NAVY}`}}>
      {lookKind && looksOpen && (lookKind === 'set' && browseOn ? <p style={{margin: 0, padding: 12, fontSize: 15}}>{K.browseOn}</p> : (
        <div data-looks style={{display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 8px 0'}}>
          <RButton aria-pressed={look === undefined} onClick={() => onLook(null)}>{K.dealt}</RButton>
          {CHOICES[lookKind].map((n, i) => <RButton key={n} aria-pressed={look === i} onClick={() => onLook(i)}>{n}</RButton>)}
        </div>
      ))}
      <div style={{display: 'flex', alignItems: 'center', gap: 4, minHeight: 63, padding: '4px 8px', boxSizing: 'border-box'}}>
        {canMove && (
          <>
            <IconButton icon="up" label={COPY.blocks.moveUp} off={!canUp} onPress={onUp} />
            <IconButton icon="down" label={COPY.blocks.moveDown} off={!canDown} onPress={onDown} />
          </>
        )}
        {lookKind && <RButton aria-label={K.button} title={K.button} aria-expanded={looksOpen} aria-pressed={looksOpen} onClick={() => setLooksOpen(!looksOpen)} style={{width: 44, height: 44, padding: 0}}><Icon name="grid" /></RButton>}
        <IconButton icon="options" label={K.words} onPress={onWords} data-edit-block="" />
      </div>
    </div>
  )
}
