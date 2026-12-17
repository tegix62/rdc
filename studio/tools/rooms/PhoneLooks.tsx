/*
  Per-block looks on the phone preview (plan 2026-12-17 slice 13): for each block that has a choice (the cover, the
  sketches, the mood board, What happens next) the looks it can take, with Dealt to hand it back to the dealer. The
  choice is saved in the update's layout and survives Shuffle all layouts. Plain elements; words from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

const K = COPY.looks
export type LookKind = 'cover' | 'set' | 'board' | 'next'
const CHOICES: Record<LookKind, readonly string[]> = {cover: K.coverLooks, set: K.setLooks, board: K.boardLooks, next: K.nextLooks}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhoneLooks({kinds, looks, onLook, browseOn}: {kinds: LookKind[]; looks: Partial<Record<LookKind, number>>; onLook: (kind: LookKind, look: number | null) => void; /** Sets: browse is chosen: it decides the sketches' look */ browseOn?: boolean}) {
  if (!kinds.length) return null
  return (
    <div data-phone-looks style={{background: COLOR.white, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, color: COLOR.ink, fontFamily: FONT.body}}>
      <style>{R_CSS}</style>
      <b style={{fontFamily: FONT.head, fontSize: 16}}>{K.title}</b>
      <p style={{margin: 0, fontSize: 15, lineHeight: 1.4}}>{K.note}</p>
      {kinds.map((kind) => (
        <div key={kind} data-look-block={kind} role="group" aria-labelledby={`look-${kind}`} style={{display: 'flex', flexDirection: 'column', gap: 6}}>
          <span id={`look-${kind}`} style={{fontFamily: FONT.head, fontSize: 15, fontWeight: 600}}>{K[kind]}</span>
          {kind === 'set' && browseOn ? <p data-browse-on style={{margin: 0, fontSize: 15}}>{K.browseOn}</p> : <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            <RButton data-look="dealt" aria-pressed={looks[kind] === undefined} onClick={() => onLook(kind, null)} style={{minHeight: 44, ...(looks[kind] === undefined ? SELECTED : {})}}>{K.dealt}</RButton>
            {CHOICES[kind].map((name, i) => (
              <RButton key={name} data-look={i} aria-pressed={looks[kind] === i} onClick={() => onLook(kind, i)} style={{minHeight: 44, ...(looks[kind] === i ? SELECTED : {})}}>{name}</RButton>
            ))}
          </div>}
        </div>
      ))}
    </div>
  )
}
