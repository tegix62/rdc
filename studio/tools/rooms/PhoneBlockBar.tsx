/*
  What you can do with the block selected in the Phone preview (plan 2026-12-18 phone edit): move it up or down the scroll,
  choose its look, or put it down. The cover cannot move. Plain elements; every word from ui/copy.ts.
*/
import {useState} from 'react'
import {COPY} from './ui/copy'
import {Icon} from './ui/Icon'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

const K = COPY.looks
export type BarLookKind = 'cover' | 'set' | 'board' | 'next'
const CHOICES: Record<BarLookKind, readonly string[]> = {cover: K.coverLooks, set: K.setLooks, board: K.boardLooks, next: K.nextLooks}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhoneBlockBar({stickyBottom, name, canMove, canUp, canDown, onUp, onDown, lookKind, look, browseOn, onLook, onWords, onDone}: {
  /** how far above the foot of the screen it sticks: the phone's bottom bar is 72px, a desktop window has none */
  stickyBottom: number
  name: string; canMove: boolean; canUp: boolean; canDown: boolean; onUp: () => void; onDown: () => void
  /** the blocks that have looks to choose; null for the rest */
  lookKind: BarLookKind | null; look: number | undefined; browseOn: boolean
  onLook: (look: number | null) => void; onWords: () => void; onDone: () => void
}) {
  const [looksOpen, setLooksOpen] = useState(false)
  return (
    <div data-phone-blockbar role="region" aria-label={name} style={{position: 'sticky', bottom: stickyBottom, zIndex: 3, background: COLOR.white, color: COLOR.ink, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid ' + COLOR.ink, borderBottom: '1px solid ' + COLOR.ink, fontFamily: FONT.body}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <b role="heading" aria-level={2} style={{flex: 1, fontFamily: FONT.head, fontSize: 17, overflowWrap: 'anywhere'}}>{name}</b>
        <RButton variant="quiet" onClick={onDone} style={{minHeight: 44}}>{COPY.layout.done}</RButton>
      </div>
      <div style={{display: 'flex', gap: 8}}>
        {canMove && (
          <>
            <RButton aria-label={COPY.blocks.moveUp} disabled={!canUp} onClick={onUp} style={{minHeight: 44, minWidth: 44, padding: 0}}><Icon name="up" size={20} /></RButton>
            <RButton aria-label={COPY.blocks.moveDown} disabled={!canDown} onClick={onDown} style={{minHeight: 44, minWidth: 44, padding: 0}}><Icon name="down" size={20} /></RButton>
          </>
        )}
        {lookKind && <RButton aria-expanded={looksOpen} onClick={() => setLooksOpen(!looksOpen)} style={{flex: 1, minHeight: 44, ...(looksOpen ? SELECTED : {})}}>{K.button}</RButton>}
        <RButton onClick={onWords} style={{flex: 1, minHeight: 44}}>{K.words}</RButton>
      </div>
      {!canMove && <p style={{margin: 0, fontSize: 14}}>{COPY.looks.coverStays}</p>}
      {lookKind && looksOpen && (lookKind === 'set' && browseOn ? <p style={{margin: 0, fontSize: 15}}>{K.browseOn}</p> : (
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton aria-pressed={look === undefined} onClick={() => onLook(null)} style={{minHeight: 44, ...(look === undefined ? SELECTED : {})}}>{K.dealt}</RButton>
          {CHOICES[lookKind].map((n, i) => <RButton key={n} aria-pressed={look === i} onClick={() => onLook(i)} style={{minHeight: 44, ...(look === i ? SELECTED : {})}}>{n}</RButton>)}
        </div>
      ))}
    </div>
  )
}
