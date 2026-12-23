import {useEffect} from 'react'

/*
  A button is only pressed by a press that began on a button. On a phone a tap can open something under the finger (Home's
  projects, the tools at the foot), and the browser then gives the end of that same tap to whatever is now there.
*/
export function useOwnPress() {
  useEffect(() => {
    let onButton = true
    const buttonOf = (t: EventTarget | null) => (t instanceof Element ? t.closest('button') : null)
    const down = (e: PointerEvent) => { onButton = !!buttonOf(e.target) }
    /* detail 0: a key, not a finger or a mouse */
    const click = (e: MouseEvent) => { if (e.detail > 0 && !onButton && buttonOf(e.target)) { e.preventDefault(); e.stopPropagation() } }
    window.addEventListener('pointerdown', down, true); window.addEventListener('click', click, true)
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('click', click, true) }
  }, [])
}
