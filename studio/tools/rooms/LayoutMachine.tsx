/*
  The layout machine: for the page you are on, a roll of other ways the dealer could lay it out, drawn small. Take one
  and the page is dealt from its seed (what Try another does, but you see six at once). Roll again for six more.
  Works on dealt pages in 16:9 and 3:2; kept and hand pages are not the dealer's to roll. Plain elements; words from ui/copy.ts.
*/
import {useMemo, useState} from 'react'
import {compose} from '../../../src/lib/rooms/deck/compose'
import {renderPages, type Ctx} from '../../../src/lib/rooms/deck/render'
import type {Layout} from '../../../src/lib/rooms/deckData'
import type {DeckUpdate, Page} from '../../../src/lib/rooms/deck/types'
import type {FormatName} from '../../../src/lib/rooms/deck/grid'
import {DeckFrame} from './Preview'
import {COPY} from './ui/copy'
import {RButton} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

const K = COPY.machine
const HOW_MANY = 6

type Props = {
  cur: Page; layout: Layout; me: DeckUpdate; ctx: Ctx; fmt: FormatName; last: boolean
  rand: () => number; blob: (p: string) => Promise<string>; roomSlug: string
  onTake: (seed: number) => void; onClose: () => void
}

const looksOf = (html: string) => (html.match(/style="[^"]*"/g) ?? []).join('|')

export function LayoutMachine({cur, layout, me, ctx, fmt, last, rand, blob, roomSlug, onTake, onClose}: Props) {
  const [roll, setRoll] = useState(0)
  const options = useMemo(() => {
    const seen = new Set([looksOf(renderPages([cur], ctx, {inert: true}))])
    const out: {seed: number; html: string}[] = []
    for (let i = 0; i < 60 && out.length < HOW_MANY; i++) {
      const seed = rand() >>> 0
      const next: Layout = {...layout, pages: {...layout.pages, [cur.key]: seed}, locks: [...layout.locks], loose: 1}
      const page = compose(me, ctx.room, me.settings, next, {last, format: fmt}).find((p) => p.key === cur.key)
      if (!page) continue
      const html = renderPages([page], ctx, {inert: true})
      const k = looksOf(html)
      if (seen.has(k)) continue
      seen.add(k)
      out.push({seed, html})
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll, cur.key, fmt, me.settings.lattice, me.settings.inside])
  return (
    <div data-machine style={{background: COLOR.white, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, color: COLOR.ink, fontFamily: FONT.body}}>
      <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
        <b style={{fontFamily: FONT.head, fontSize: 16, flex: 1}}>{K.title}</b>
        <RButton data-machine-roll onClick={() => setRoll(roll + 1)} style={{minHeight: 44}}>{K.roll}</RButton>
        <RButton data-machine-close onClick={onClose} style={{minHeight: 44}}>{K.close}</RButton>
      </div>
      {options.length === 0 ? (
        <p data-machine-none style={{margin: 0, fontSize: 15}}>{K.none}</p>
      ) : (
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12}}>
          {options.map((o, i) => (
            <div key={`${roll}:${o.seed}`} data-machine-option={i} style={{display: 'flex', flexDirection: 'column', gap: 6}}>
              <DeckFrame data="rail" title={`${K.option} ${i + 1}`} html={o.html} lines={false} blob={blob} roomSlug={roomSlug} width="100%" />
              <RButton data-machine-take={i} onClick={() => onTake(o.seed)} style={{minHeight: 44}}>{K.take}</RButton>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
