/*
  PAGES: what Shuffle has made, as thumbnails (60px wide, pictures navy, words #c3cde8), the one on the page outlined
  navy. The first is always the tidy rows, with no saved layout (a post's running column); the rest are each shuffle of
  this session. A click makes that one the page. They stand beside Shuffle on a computer and in a row of their own above
  the tools on a phone, once Shuffle has been pressed; the layout the page came with is the first of them. Nothing in it is stored.
*/
import {useEffect, useRef, useState} from 'react'
import {dealMini} from '../../../src/lib/builder/deals'
import type {Layout} from '../../../src/lib/layout/types'
import {COLOR, NAVY, GUIDE} from '../look'

export type DealShot = {sections: any[]; layout: Layout | null}

/** What Shuffle has made of the open page or post (`open`) in this session, and which was taken last (`at`). */
export function useDeals<T>(open: unknown) {
  const [made, set] = useState<{list: T[]; at: number}>({list: [], at: 0})
  useEffect(() => set({list: [], at: 0}), [open])
  return {
    ...made,
    /** A new one, after the rest. `now`, what was on the page, goes first if there are none yet, else into the one at `at`. */
    add: (next: T, now?: T, at = made.at) => set(({list}) => {
      const out = list.length ? list.map((d, i) => (i === at && now ? now : d)) : now ? [now] : []
      return {list: [...out, next], at: out.length}
    }),
    /** The one at `i` as it is now (`shot`), and `to`: the one taken. */
    keep: (i: number, shot?: T, to?: number) => set((was) => ({list: shot ? was.list.map((d, k) => (k === i ? shot : d)) : was.list, at: to ?? was.at})),
  }
}

export function DealsStrip({rows, rowsOn, onRows, deals, current, onPick, latticeId, readable, bar = false}: {rows: DealShot; rowsOn: boolean; onRows: () => void; deals: DealShot[]; current: number; onPick: (i: number) => void; latticeId: string; /** the saved layout can be drawn; one that cannot has only the rows to go to */ readable: boolean; bar?: boolean}) {
  /* the one on the page is never scrolled out of sight */
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = strip.current, on = el?.querySelector<HTMLElement>('[data-deal-current]')
    if (!el || !on) return
    const a = el.getBoundingClientRect(), b = on.getBoundingClientRect()
    if (b.right > a.right) el.scrollLeft += b.right - a.right
    else if (b.left < a.left) el.scrollLeft -= a.left - b.left
  }, [current, deals.length, rowsOn])
  if (!deals.length && (rowsOn || readable)) return null
  const shown = deals.map((_, i) => i).filter((i) => deals.length <= 6 || i === 0 || i >= deals.length - 5)
  const tall = bar ? 52 : 40
  /* one thumbnail; `n` is the shuffle's number, none for the rows */
  const thumb = (shot: DealShot, on: boolean, n: number | null, pick: () => void) => {
    const m = dealMini(shot.sections, shot.layout, latticeId)
    /* the whole page, pressed flat to fit (a very long one by its first part), so two shuffles never look alike because only their tops show */
    const flat = Math.max(0.15, Math.min(1, tall / Math.max(...m.minis.map((q) => q.y + q.h))))
    return (
      <button key={n ?? 'rows'} type="button" data-deal={n === null ? undefined : n - 1} data-deal-rows={n === null ? '' : undefined} data-deal-current={on || undefined} aria-label={n === null ? 'Use the rows' : `Shuffle ${n}`} aria-pressed={on} onClick={pick}
        style={{position: 'relative', display: 'block', flex: '0 0 auto', padding: 0, margin: 0, background: COLOR.white, border: `2px solid ${on ? NAVY : GUIDE}`, borderRadius: 0, boxSizing: 'border-box', width: 64, height: tall + 4, cursor: 'pointer'}}>
        <span style={{position: 'relative', display: 'block', width: 60, height: tall, background: COLOR.white, overflow: 'hidden'}}>
          {m.minis.map((q, k) => <span key={k} style={{position: 'absolute', left: q.x, top: q.y * flat, width: q.w, height: Math.max(1, q.h * flat - (flat < 1 ? 1 : 0)), background: q.color}} />)}
        </span>
      </button>
    )
  }
  return (
    <div ref={strip} data-deals data-deals-bar={bar ? '' : undefined} style={{display: 'flex', alignItems: 'center', gap: bar ? 8 : 4, overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', ...(bar ? {height: 64, flex: '0 0 64px', padding: '0 8px', boxSizing: 'border-box', borderTop: `1px solid ${COLOR.navy}`, background: COLOR.white} : {flex: '0 1 auto', minWidth: 64})}}>
      {thumb(rows, rowsOn, null, onRows)}
      {shown.map((i) => thumb(deals[i], i === current, i + 1, () => onPick(i)))}
      {bar && <span aria-hidden="true" style={{flex: '0 0 4px', height: 1}} />}
    </div>
  )
}
