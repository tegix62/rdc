/*
  Offered above the layout controls when a set of sketches is too big to read on one page.
  Browse is always an explicit choice (the Sets select); this only suggests it.
*/
import {RButton} from './ui/RButton'
import {COPY} from './ui/copy'
import {COLOR, FONT} from './ui/tokens'

export const BROWSE_HINT_FROM = 60

export function BrowseHint({count, inside, onUse}: {count: number; inside: string; onUse: () => void}) {
  if (count <= BROWSE_HINT_FROM || inside === 'browse') return null
  return (
    <div data-browse-hint style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8, background: COLOR.white}}>
      <span style={{flex: '1 1 220px', fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{COPY.layout.browseHint.replace('{n}', String(count))}</span>
      <RButton variant="secondary" onClick={onUse}>{COPY.layout.useBrowse}</RButton>
    </div>
  )
}
