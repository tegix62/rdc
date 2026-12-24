/*
  The connection is back, or Chris pressed Retry. RoomsTool says so with one event; whatever could not load or save tries
  again, so nothing has to be closed and opened.
*/
import {useEffect, useRef} from 'react'

const EVENT = 'rooms-retry'
export const sayRetry = () => window.dispatchEvent(new Event(EVENT))
export function useRetry(fn: () => void): void {
  const now = useRef(fn)
  now.current = fn
  useEffect(() => {
    const go = () => now.current()
    window.addEventListener(EVENT, go)
    return () => window.removeEventListener(EVENT, go)
  }, [])
}
