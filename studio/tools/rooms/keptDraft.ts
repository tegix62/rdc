/* A new thing being typed (not saved anywhere yet), kept on the device so leaving the box does not lose it. */
import {useState} from 'react'

const memory = new Map<string, object>() // for this visit, where the device will not take it

export function useKeptDraft<T extends object>(key: string, empty: T): [T, (patch: Partial<T>) => void] {
  const read = (): T => {
    if (memory.has(key)) return memory.get(key) as T
    try { const v = localStorage.getItem(key); return v ? {...empty, ...JSON.parse(v)} : empty } catch { return empty }
  }
  const [, redraw] = useState(0)
  const set = (patch: Partial<T>) => {
    const next = {...read(), ...patch}
    memory.set(key, next)
    try { if (JSON.stringify(next) === JSON.stringify(empty)) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(next)) } catch { /* held for this visit only */ }
    redraw((n) => n + 1)
  }
  return [read(), set]
}
