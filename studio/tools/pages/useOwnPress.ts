import {useEffect} from 'react'

/*
  A button is only pressed by a press that began on a button. On a phone a tap can open something under the finger (Home's
  projects, the tools at the foot), and the browser then gives the end of that same tap to whatever is now there.
  And a piece moves by the tool's own hand only: under a quick one Safari can start a drag of its own, the tool never hears
  it let go, and the piece stayed on the pointer. Words being typed in keep the browser's.
*/
export function useOwnPress() {
  useEffect(() => {
    let onButton = true
    const buttonOf = (t: EventTarget | null) => (t instanceof Element ? t.closest('button') : null)
    const down = (e: PointerEvent) => { onButton = !!buttonOf(e.target) }
    /* detail 0: a key, not a finger or a mouse */
    const click = (e: MouseEvent) => { if (e.detail > 0 && !onButton && buttonOf(e.target)) { e.preventDefault(); e.stopPropagation() } }
    const own = (e: DragEvent) => {
      const at = e.target instanceof Element ? e.target : (e.target as Node | null)?.parentElement
      if (at?.closest('[data-page]') && !at.closest('[contenteditable="true"]')) e.preventDefault()
    }
    window.addEventListener('pointerdown', down, true); window.addEventListener('click', click, true); window.addEventListener('dragstart', own, true)
    return () => { window.removeEventListener('dragstart', own, true); window.removeEventListener('pointerdown', down, true); window.removeEventListener('click', click, true) }
  }, [])
}
