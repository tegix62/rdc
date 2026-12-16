/*
  Phone-width check for the Rooms tool. Below NARROW_PX the two-column layouts
  (rooms | room, form | preview) become one screen at a time. Desktop widths
  never see any of it.
*/
import {useEffect, useState} from 'react'

export const NARROW_PX = 700
const QUERY = `(max-width: ${NARROW_PX}px)`

export const isNarrow = () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches

export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(isNarrow)
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

/** Height of the "← Rooms" bar that sticks to the top on a phone; the Edit/Preview tabs stick just under it. */
export const BAR_H = 48
