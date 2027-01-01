/*
  Phone-width check for the Rooms tool. Below NARROW_PX the two-column layouts
  (rooms | room, form | preview) become one screen at a time. Desktop widths
  never see any of it.
*/
import {useEffect, useState} from 'react'

export const NARROW_PX = 700
const QUERY = `(max-width: ${NARROW_PX}px)`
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
