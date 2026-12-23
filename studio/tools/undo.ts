/*
  Undo and Redo, for Pages and Rooms. A step is the fields a change replaced, with what they held before: undoing puts
  them back and keeps what they were, so Redo can take them again. `now` gives the fields as they are; `put` writes a
  step without remembering it as a new one.
  Keys: Cmd+Z (Ctrl+Z) is Undo, with Shift (or Ctrl+Y) Redo. While words are being typed the keys are the typing's own.
*/
import {useCallback, useEffect, useReducer, useRef} from 'react'

export type Step = Record<string, any>
export type Steps = {undo: Step[]; redo: Step[]}

export function useSteps(now: () => Step | null, put: (step: Step) => void) {
  const steps = useRef<Steps>({undo: [], redo: []})
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const use = useRef({now, put})
  use.current = {now, put}
  const set = useCallback((s: Steps) => { steps.current = s; redraw() }, [])
  const clear = useCallback(() => set({undo: [], redo: []}), [set])
  const remember = useCallback((before: Step) => set({undo: [...steps.current.undo, before], redo: []}), [set])
  const take = useCallback((from: 'undo' | 'redo', to: 'undo' | 'redo') => {
    const step = steps.current[from].at(-1), cur = use.current.now()
    if (!step || !cur) return
    const back = Object.fromEntries(Object.keys(step).map((k) => [k, cur[k]]))
    set({...steps.current, [from]: steps.current[from].slice(0, -1), [to]: [...steps.current[to], back]})
    use.current.put({...step})
  }, [set])
  const undo = useCallback(() => take('undo', 'redo'), [take])
  const redo = useCallback(() => take('redo', 'undo'), [take])
  return {steps, set, clear, remember, undo, redo, canUndo: steps.current.undo.length > 0, canRedo: steps.current.redo.length > 0}
}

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
