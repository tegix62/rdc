/*
  PAGES: the deals strip (R4-02): floating bottom-left over the canvas, the word Deal, then a thumbnail of each deal made
  this session (60px, pictures navy, words #c3cde8), the one on the page outlined navy. A click makes that deal the page.
  The strip is for this session only: nothing in it is stored.
*/
import {dealMini} from '../../../src/lib/builder/deals'
import type {Layout} from '../../../src/lib/layout/types'

const NAVY = '#002885'
export type DealShot = {sections: any[]; layout: Layout | null}

export function DealsStrip({deals, current, onPick, latticeId}: {deals: DealShot[]; current: number; onPick: (i: number) => void; latticeId: string}) {
  if (!deals.length) return null
  const shown = deals.map((_, i) => i).filter((i) => deals.length <= 6 || i === 0 || i >= deals.length - 5)
  return (
    <div data-deals style={{position: 'absolute', left: 16, bottom: 16, zIndex: 60, display: 'flex', alignItems: 'flex-end', gap: 8, background: '#fff', border: `2px solid ${NAVY}`, padding: '6px 8px', boxSizing: 'border-box'}}>
      <span style={{font: '700 14px "Inter Tight", sans-serif', color: NAVY, padding: '0 4px 4px'}}>Deal</span>
      {shown.map((i) => {
        const on = i === current
        const m = dealMini(deals[i].sections, deals[i].layout, latticeId)
        return (
          <button key={i} type="button" data-deal={i} data-deal-current={on || undefined} aria-label={`Deal ${i + 1}`} aria-pressed={on} onClick={() => onPick(i)}
            style={{position: 'relative', display: 'block', padding: 0, margin: 0, background: '#fff', border: `2px solid ${on ? NAVY : '#c3cde8'}`, borderRadius: 0, boxSizing: 'border-box', width: 68, height: m.h + 4, cursor: 'pointer'}}>
            <span style={{position: 'relative', display: 'block', width: 60, height: m.h, background: '#fff', overflow: 'hidden'}}>
              {m.minis.map((q, k) => <span key={k} style={{position: 'absolute', left: q.x, top: q.y, width: q.w, height: q.h, background: q.color}} />)}
            </span>
            <span style={{position: 'absolute', left: 0, bottom: 0, background: on ? NAVY : '#fff', color: on ? '#fff' : '#1a1a1a', font: '700 14px "Inter Tight", sans-serif', padding: '2px 7px'}}>{i + 1}</span>
          </button>
        )
      })}
    </div>
  )
}
