/*
  The browser's own drag (a computer only, no finger): hold one thing, drop it on another. What the drop does is the
  list's own business. The newer shared drag, which follows the pointer and works by finger, is useDrag.ts.
*/
import {useState, type DragEvent} from 'react'

export function useNativeDrag<K>() {
  const [dragging, setDragging] = useState<K | null>(null)
  return {
    /** what is being held, if anything */
    dragging,
    /** for the thing that is picked up */
    from: (key: K) => ({onDragStart: () => setDragging(key), onDragEnd: () => setDragging(null)}),
    /** for a thing that takes the drop */
    onto: (drop: (moved: K) => void) => ({
      onDragOver: (e: DragEvent) => { if (dragging != null) e.preventDefault() },
      onDrop: (e: DragEvent) => { e.preventDefault(); if (dragging != null) drop(dragging); setDragging(null) },
    }),
  }
}
