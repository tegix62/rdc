/*
  Phone-width check for the Rooms tool. Below NARROW_PX the two-column layouts
  (rooms | room, form | preview) become one screen at a time. Desktop widths
  never see any of it.
*/
import {useEffect, useState} from 'react'

export const NARROW_PX = 700
const QUERY = `(max-width: ${NARROW_PX}px)`
/** no room beside a block's name for more than its buttons: under 1280px, or any screen used with a finger, where they are 44px */
export const TIGHT = '(max-width: 1279px), (pointer: coarse)'

export const isNarrow = () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches

export function useNarrow(query = QUERY): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

/** Height of the "← Rooms" bar that sticks to the top on a phone; the Edit/Preview tabs stick just under it. */
export const BAR_H = 48
