/* PAGES: Delete or Backspace removes what is picked, unless the keys are going into a box or a field. */
import {useEffect, useRef} from 'react'

export function useDeleteKey(remove: (() => void) | null) {
  const now = useRef(remove)
  now.current = remove
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key !== 'Delete' && e.key !== 'Backspace') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !now.current) return
      const t = e.target as HTMLElement
      if (t.isContentEditable || t.closest?.('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      now.current()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}
