/*
  One page at a time on a phone (board 8 of docs/superpowers/specs/rooms-ux-mockups): Previous and Next, "Page N of M",
  Try another layout and Keep this layout, and a way into the Arrange sheet. A page made by hand says so and offers
  Back to automatic instead. Plain elements, every word from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {Icon} from './ui/Icon'
import {RButton} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

type Props = {
  at: number
  count: number
  kept: boolean
  hand: boolean
  onlyOne: boolean
  /** a dealt page: it can be tried again and kept */
  canTry: boolean
  onPrev: () => void
  onNext: () => void
  onTry: () => void
  onKeep: () => void
  onBack: () => void
  /** opens the Arrange sheet; left out until there is one */
  onArrange?: () => void
}

const L = COPY.layout
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhonePageBar({at, count, kept, hand, onlyOne, canTry, onPrev, onNext, onTry, onKeep, onBack, onArrange}: Props) {
  return (
    <div data-phone-pagebar style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 8}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <RButton aria-label={L.previous} style={{width: 48, padding: 0}} disabled={at <= 0} onClick={onPrev}><Icon name="back" /></RButton>
        <div data-page-of style={{flex: 1, textAlign: 'center', fontFamily: FONT.head, fontSize: 16, fontWeight: 600, color: COLOR.ink}}>{L.page} {at + 1} {L.of} {count}</div>
        <RButton aria-label={L.next} style={{width: 48, padding: 0}} disabled={at >= count - 1} onClick={onNext}><Icon name="chevron-right" /></RButton>
      </div>
      {hand ? (
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          <span style={{flex: 1, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{L.madeByHand}</span>
          <RButton onClick={onBack}>{L.backToAuto}</RButton>
        </div>
      ) : canTry && (
        <div style={{display: 'flex', gap: 8}}>
          <RButton style={{flex: 1}} disabled={kept} onClick={onTry}>{L.tryAnother}</RButton>
          <RButton aria-pressed={kept} style={{flex: 1, ...(kept ? SELECTED : {})}} onClick={onKeep}>{kept && <Icon name="lock" />}{L.keep}</RButton>
        </div>
      )}
      {onlyOne && <div data-only-one style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{L.onlyOne}</div>}
      {onArrange && <RButton style={{width: '100%'}} onClick={onArrange}>{L.arrange}</RButton>}
    </div>
  )
}
