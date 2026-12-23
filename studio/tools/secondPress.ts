/*
  For a button that goes, or moves, as it is pressed (Remove, the add picker): the second half of a double press would
  land on whatever takes its place. Call it as the button acts: a press at the same spot within 400ms then does nothing.
*/
const KINDS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const

export function eatSecondPress() {
  const by = window.event
  if (!(by instanceof MouseEvent) || !by.detail) return // the keyboard, or no press at all
  const {clientX: x, clientY: y} = by
  const eat = (e: MouseEvent) => {
    if (Math.abs(e.clientX - x) > 8 || Math.abs(e.clientY - y) > 8) return
    e.stopImmediatePropagation()
    e.preventDefault()
  }
  /* after this press is over */
  setTimeout(() => {
    KINDS.forEach((k) => window.addEventListener(k, eat, true))
    setTimeout(() => KINDS.forEach((k) => window.removeEventListener(k, eat, true)), 400)
  }, 0)
}
