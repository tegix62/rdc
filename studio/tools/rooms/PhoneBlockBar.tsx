/*
  What you can do with the block selected in the Phone preview (plan 2026-12-18 phone edit): move it up or down the scroll,
  choose its look, or put it down. The cover cannot move. Plain elements; every word from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

const K = COPY.looks
export type BarLookKind = 'cover' | 'set' | 'board' | 'next'
const CHOICES: Record<BarLookKind, readonly string[]> = {cover: K.coverLooks, set: K.setLooks, board: K.boardLooks, next: K.nextLooks}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhoneBlockBar({name, canMove, canUp, canDown, onUp, onDown, lookKind, look, browseOn, onLook, onDone}: {
  name: string; canMove: boolean; canUp: boolean; canDown: boolean; onUp: () => void; onDown: () => void
  /** the blocks that have looks to choose; null for the rest */
  lookKind: BarLookKind | null; look: number | undefined; browseOn: boolean
  onLook: (look: number | null) => void; onDone: () => void
}) {
  return (
    <div data-phone-blockbar style={{background: COLOR.white, color: COLOR.ink, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid ' + COLOR.ink, fontFamily: FONT.body}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <b style={{flex: 1, fontFamily: FONT.head, fontSize: 17, overflowWrap: 'anywhere'}}>{name}</b>
        <RButton variant="quiet" onClick={onDone} style={{minHeight: 44}}>{COPY.layout.done}</RButton>
      </div>
      {canMove ? (
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton disabled={!canUp} onClick={onUp} style={{minHeight: 44}}>{COPY.blocks.moveUp}</RButton>
          <RButton disabled={!canDown} onClick={onDown} style={{minHeight: 44}}>{COPY.blocks.moveDown}</RButton>
          <span style={{alignSelf: 'center', fontSize: 14}}>{COPY.looks.dragNote}</span>
        </div>
      ) : (
        <p style={{margin: 0, fontSize: 14}}>{COPY.looks.coverStays}</p>
      )}
      {lookKind && (lookKind === 'set' && browseOn ? <p style={{margin: 0, fontSize: 15}}>{K.browseOn}</p> : (
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton aria-pressed={look === undefined} onClick={() => onLook(null)} style={{minHeight: 44, ...(look === undefined ? SELECTED : {})}}>{K.dealt}</RButton>
          {CHOICES[lookKind].map((n, i) => <RButton key={n} aria-pressed={look === i} onClick={() => onLook(i)} style={{minHeight: 44, ...(look === i ? SELECTED : {})}}>{n}</RButton>)}
        </div>
      ))}
    </div>
  )
}
