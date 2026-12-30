/*
  PAGES: what a click, a tap, a second tap and Shift do, on a page and on a post alike.

    computer              a click on words types in them, anything else is picked alone; Shift adds or takes away
    phone, Phone view     one tap on words types; anything else is picked alone, and a second tap lets it go
    phone, Computer view  words are small there: two taps in a row type; otherwise as in Phone view

  Each canvas says what counts as words, and what to do with words that cannot be typed where they stand.
*/
export type View = 'computer' | 'phone' | 'wide'

const TWICE_MS = 380
export type LastTap = {key: string; t: number} | null
export const tappedTwice = (last: LastTap, key: string): boolean => !!last && last.key === key && Date.now() - last.t < TWICE_MS

/** type: the cursor goes in. add: Shift. only: this one is picked. toggle: this one is picked, or let go if it was. */
export function tapDoes(view: View, {words = false, shift = false, twice = false}): 'type' | 'add' | 'only' | 'toggle' {
  if (view === 'computer') return shift ? 'add' : words ? 'type' : 'only'
  return words && (view === 'phone' || twice) ? 'type' : 'toggle' // a phone has no Shift key
}

/** Shift: one more in the pick, or one fewer. */
export const addOrDrop = <T>(picks: T[], one: T, is: (p: T) => boolean): T[] => (picks.some(is) ? picks.filter((p) => !is(p)) : [...picks, one])
/** A tap with no Shift key: this one and no other (one picked before may be off the screen), or none if it was picked. */
export const oneOrNone = <T>(picks: T[], one: T, is: (p: T) => boolean): T[] => (picks.some(is) ? [] : [one])
