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

/** A page drawn in a frame of its own (a room's preview) has the keys after a press on it: Undo and Redo go on to the tool, and what `also` names. */
export function passUndoKeys(doc: Document, frame: HTMLElement, also?: (e: KeyboardEvent) => boolean) {
  const pass = (e: KeyboardEvent) => {
    if (!also?.(e) && (!(e.metaKey || e.ctrlKey) || !/^[zy]$/i.test(e.key) || (e.target as HTMLElement).isContentEditable)) return
    e.preventDefault()
    frame.dispatchEvent(new KeyboardEvent('keydown', {key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, bubbles: true, cancelable: true}))
  }
  doc.addEventListener('keydown', pass)
  return () => doc.removeEventListener('keydown', pass)
}

export function useUndoKeys(undo: () => void, redo: () => void) {
  const now = useRef({undo, redo})
  now.current = {undo, redo}
  useEffect(() => {
    // a box being typed in has its own undo, once something is typed in it; one only opened, a tick or a choice has none
    let typed: EventTarget | null = null
    const input = (e: Event) => { typed = e.target }
    const focus = () => { typed = null }
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (e.defaultPrevented || e.altKey || !(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y')) return
      const t = e.target as HTMLElement
      if (t.isContentEditable || (t === typed && t.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range])'))) return
      e.preventDefault()
      if (k === 'y' || e.shiftKey) now.current.redo()
      else now.current.undo()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('input', input, true)
    window.addEventListener('focusin', focus)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('input', input, true); window.removeEventListener('focusin', focus) }
  }, [])
}

/* Steps of a list's own (a page deleted, Work put in order, pieces added): each knows how to take itself back and do itself again. */
export type ListStep = {undo: () => Promise<unknown>; redo: () => Promise<unknown>}
export type ListSteps = {undo: ListStep[]; redo: ListStep[]}

/** `store` is kept by the tool while Studio is open, as a page's own steps are. */
export function useListSteps(store: ListSteps, failed: () => void) {
  const [, moved] = useReducer((n: number) => n + 1, 0)
  const take = (from: 'undo' | 'redo', to: 'undo' | 'redo') => {
    const step = store[from].pop()
    if (!step) return
    moved()
    step[from]().then(() => { store[to].push(step) }, () => { store[from].push(step); failed() }).finally(moved)
  }
  const push = (step: ListStep) => { store.undo.push(step); store.redo = []; moved() }
  return {push, history: {canUndo: store.undo.length > 0, undo: () => take('undo', 'redo'), canRedo: store.redo.length > 0, redo: () => take('redo', 'undo')}}
}
