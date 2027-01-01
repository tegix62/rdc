/* The space bar shuffles, wherever the last press was but on something that takes a space itself. */
import {useEffect, useRef} from 'react'

const TAKES_SPACE = 'button,a,input,textarea,select,summary,label,[contenteditable],[role=button],[role=radio],[role=dialog]'
/** A space bar that nothing under the cursor wants. */
export const freeSpace = (e: KeyboardEvent): boolean =>
  e.key === ' ' && !e.defaultPrevented && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as Element | null)?.closest?.(TAKES_SPACE)

export function useSpaceKey(press: () => void) {
  const now = useRef(press)
  now.current = press
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!freeSpace(e) || document.querySelector('[role=dialog]')) return
      e.preventDefault() // the page would scroll
      now.current()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}
