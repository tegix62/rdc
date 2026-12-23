/* PAGES, on a phone: one tap on words types where the finger was. The tap is kept until the paragraph takes the cursor. */
let at: {x: number; y: number} | null = null
export const tappedAt = (x: number, y: number): void => { at = {x, y} }
export function caretToTap(el: HTMLElement): void {
  const p = at
  at = null
  const r = p && (document as any).caretRangeFromPoint?.(p.x, p.y)
  if (!r || !el.contains(r.startContainer)) return
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(r)
}
