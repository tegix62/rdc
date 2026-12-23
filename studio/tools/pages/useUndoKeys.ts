/* PAGES: Cmd+Z (Ctrl+Z) is Undo, with Shift (or Ctrl+Y) Redo. While words are being typed the keys are the typing's own. */
import {useEffect, useRef} from 'react'

export function useUndoKeys(undo: () => void, redo: () => void) {
  const now = useRef({undo, redo})
  now.current = {undo, redo}
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (e.defaultPrevented || e.altKey || !(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y')) return
      const t = e.target as HTMLElement
      if (t.isContentEditable || t.closest?.('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      if (k === 'y' || e.shiftKey) now.current.redo()
      else now.current.undo()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}
