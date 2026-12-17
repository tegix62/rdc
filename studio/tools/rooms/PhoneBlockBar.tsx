/*
  Direct editing on the phone preview: touch a block in the preview and this bar says which one it is and offers what
  can be done to it: Earlier, Later (the update's running order), its looks, and its words. Plain elements; the same
  looks as the Block looks panel, narrowed to the one block. Words from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import {PhoneLooks, type LookKind} from './PhoneLooks'

const K = COPY.phoneBlock
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhoneBlockBar({name, kind, looks, browseOn, canEarlier, canLater, onEarlier, onLater, onLook, onWords, onDone, half, onHalf}: {
  /** null: this block has no width choice */
  half?: boolean | null; onHalf?: (half: boolean) => void
  name: string; kind: LookKind | null; looks: Partial<Record<LookKind, number>>; browseOn?: boolean
  canEarlier: boolean; canLater: boolean; onEarlier: () => void; onLater: () => void
  onLook: (kind: LookKind, look: number | null) => void; onWords: () => void; onDone: () => void
}) {
  return (
    <div data-phone-block-bar style={{background: COLOR.white, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, color: COLOR.ink, fontFamily: FONT.body}}>
      <style>{R_CSS}</style>
      <b style={{fontFamily: FONT.head, fontSize: 16}}>{name}</b>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <RButton data-pb="earlier" disabledReason={canEarlier ? undefined : K.atTop} onClick={onEarlier} style={{minHeight: 44}}>{K.earlier}</RButton>
        <RButton data-pb="later" disabledReason={canLater ? undefined : K.atEnd} onClick={onLater} style={{minHeight: 44}}>{K.later}</RButton>
        <RButton data-pb="words" onClick={onWords} style={{minHeight: 44}}>{K.words}</RButton>
        <RButton data-pb="done" onClick={onDone} style={{minHeight: 44}}>{K.done}</RButton>
      </div>
      {half != null && onHalf && (
        <div role="group" aria-label="Width" style={{display: 'flex', flexDirection: 'column', gap: 6}}>
          <div style={{display: 'flex', gap: 8}}>
            <RButton data-pb="full" aria-pressed={!half} onClick={() => onHalf(false)} style={{minHeight: 44, ...(!half ? SELECTED : {})}}>{K.full}</RButton>
            <RButton data-pb="half" aria-pressed={half} onClick={() => onHalf(true)} style={{minHeight: 44, ...(half ? SELECTED : {})}}>{K.half}</RButton>
          </div>
          <p style={{margin: 0, fontSize: 15, lineHeight: 1.4}}>{K.halfNote}</p>
        </div>
      )}
      {kind && <PhoneLooks kinds={[kind]} looks={looks} onLook={onLook} browseOn={browseOn} />}
    </div>
  )
}
