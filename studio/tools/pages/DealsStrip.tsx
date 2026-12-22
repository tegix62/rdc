/*
  PAGES: the deals strip (R4-02): floating bottom-left over the canvas, the word Deal, then thumbnails (60px, pictures
  navy, words #c3cde8), the one on the page outlined navy. The first is always the tidy rows, with no saved layout (a
  post's running column); the rest are each deal made this session. A click makes that one the page.
  The strip is for this session only: nothing in it is stored.
*/
import {dealMini} from '../../../src/lib/builder/deals'
import type {Layout} from '../../../src/lib/layout/types'

const NAVY = '#002885'
export type DealShot = {sections: any[]; layout: Layout | null}

export function DealsStrip({rows, rowsOn, onRows, deals, current, onPick, latticeId, bar = false}: {rows: DealShot; rowsOn: boolean; onRows: () => void; deals: DealShot[]; current: number; onPick: (i: number) => void; latticeId: string; bar?: boolean}) {
  const shown = deals.map((_, i) => i).filter((i) => deals.length <= 6 || i === 0 || i >= deals.length - 5)
  /* one thumbnail; `n` is the deal's number, none for the rows */
  const thumb = (shot: DealShot, on: boolean, n: number | null, pick: () => void) => {
    const m = dealMini(shot.sections, shot.layout, latticeId)
    return (
      <button key={n ?? 'rows'} type="button" data-deal={n === null ? undefined : n - 1} data-deal-rows={n === null ? '' : undefined} data-deal-current={on || undefined} aria-label={n === null ? 'Use the rows' : `Deal ${n}`} aria-pressed={on} onClick={pick}
        style={{position: 'relative', display: 'block', flex: '0 0 auto', padding: 0, margin: 0, background: '#fff', border: `2px solid ${on ? NAVY : '#c3cde8'}`, borderRadius: 0, boxSizing: 'border-box', width: 68, height: (bar ? Math.min(m.h, 52) : m.h) + 4, cursor: 'pointer'}}>
        <span style={{position: 'relative', display: 'block', width: 60, height: bar ? Math.min(m.h, 52) : m.h, background: '#fff', overflow: 'hidden'}}>
          {m.minis.map((q, k) => <span key={k} style={{position: 'absolute', left: q.x, top: q.y, width: q.w, height: q.h, background: q.color}} />)}
        </span>
        {n !== null && <span style={{position: 'absolute', left: 0, bottom: 0, background: on ? NAVY : '#fff', color: on ? '#fff' : '#1a1a1a', font: '700 14px "Inter Tight", sans-serif', padding: '2px 7px'}}>{n}</span>}
      </button>
    )
  }
  /* on a phone the strip is a row of its own above the tools, scrolling sideways */
  if (bar) {
    return (
      <div data-deals data-deals-bar style={{display: 'flex', alignItems: 'center', gap: 8, height: 64, flex: '0 0 64px', padding: '0 8px', boxSizing: 'border-box', borderTop: '1px solid #1a1a1a', background: '#fff', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none'}}>
        <span style={{flex: '0 0 auto', font: '700 14px "Inter Tight", sans-serif', color: NAVY}}>Deal</span>
        {thumb(rows, rowsOn, null, onRows)}
        {shown.map((i) => thumb(deals[i], i === current, i + 1, () => onPick(i)))}
        <span aria-hidden="true" style={{flex: '0 0 4px', height: 1}} />
      </div>
    )
  }
  return (
    <div data-deals style={{position: 'absolute', left: 16, bottom: 16, zIndex: 60, display: 'flex', alignItems: 'flex-end', gap: 8, background: '#fff', border: `2px solid ${NAVY}`, padding: '6px 8px', boxSizing: 'border-box'}}>
      <span style={{font: '700 14px "Inter Tight", sans-serif', color: NAVY, padding: '0 4px 4px'}}>Deal</span>
      {thumb(rows, rowsOn, null, onRows)}
      {shown.map((i) => thumb(deals[i], i === current, i + 1, () => onPick(i)))}
    </div>
  )
}
