/*
  Per-block looks on the phone preview (plan 2026-12-17 slice 13): for each block that has a choice (the cover, the
  sketches, the mood board, What happens next) the looks it can take, with Dealt to hand it back to the dealer. The
  choice is saved in the update's layout and survives Shuffle all layouts. Plain elements; words from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {R_CSS} from './ui/RButton'
import {SwatchPicture, type Swatch} from './LayoutSwatches'
import {COLOR, FONT} from './ui/tokens'

const K = COPY.looks
export type LookKind = 'cover' | 'set' | 'board' | 'next'
const CHOICES: Record<LookKind, readonly string[]> = {cover: K.coverLooks, set: K.setLooks, board: K.boardLooks, next: K.nextLooks}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

/** The swatch for each look, in the order of CHOICES (the first is always Dealt, which has its own picture). */
const PICTURE: Record<LookKind, Swatch[]> = {cover: ['white', 'ink', 'whiteTitle', 'inkTitle'], set: ['grid', 'cluster', 'gather', 'gatherL'], board: ['grid', 'cluster'], next: ['white', 'ink']}

function Look({value, name, swatch, on, onClick}: {value: string; name: string; swatch: Swatch; on: boolean; onClick: () => void}) {
  return (
    <button type="button" data-look={value} data-rfocus aria-pressed={on} aria-label={name} title={name} onClick={onClick}
      style={{all: 'unset', boxSizing: 'border-box', cursor: 'pointer', minWidth: 52, minHeight: 44, padding: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', background: COLOR.white, border: '1px solid ' + COLOR.ink, ...(on ? SELECTED : {})}}>
      <SwatchPicture name={swatch} scale={0.9} />
    </button>
  )
}

export function PhoneLooks({kinds, looks, onLook, browseOn}: {kinds: LookKind[]; looks: Partial<Record<LookKind, number>>; onLook: (kind: LookKind, look: number | null) => void; /** Sets: browse is chosen: it decides the sketches' look */ browseOn?: boolean}) {
  if (!kinds.length) return null
  return (
    <div data-phone-looks style={{display: 'flex', flexDirection: 'column', gap: 8, color: COLOR.ink, fontFamily: FONT.body}}>
      <style>{R_CSS}</style>
      <span style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600}} title={K.note}>{K.title}</span>
      {kinds.map((kind) => (
        <div key={kind} data-look-block={kind} role="group" aria-labelledby={`look-${kind}`} style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
          <span id={`look-${kind}`} style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, width: 112, flex: 'none'}}>{K[kind]}</span>
          {kind === 'set' && browseOn ? <p data-browse-on style={{margin: 0, fontSize: 14}}>{K.browseOn}</p> : <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
            <Look value="dealt" name={K.dealt} swatch="dealt" on={looks[kind] === undefined} onClick={() => onLook(kind, null)} />
            {CHOICES[kind].map((name, i) => <Look key={name} value={String(i)} name={name} swatch={PICTURE[kind][i]} on={looks[kind] === i} onClick={() => onLook(kind, i)} />)}
          </div>}
        </div>
      ))}
    </div>
  )
}
