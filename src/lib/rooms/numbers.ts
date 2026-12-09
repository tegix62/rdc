/*
  Item numbers. Sketches count 1, 2, 3 on their own: those are the numbers a client
  types ("#14"). Everything else a room holds (a Loom, a mood-board picture, a final
  file) is numbered from OTHER_BASE + 1, so a sketch's number never skips over one.
  A mood-board picture Chris dropped shows to clients as P1, P2 (not 1001).
*/
export const OTHER_BASE = 1000;

/** What a dropped mood-board picture is called: P1, P2 … Anything below OTHER_BASE keeps its own number. */
export const pictureLabel = (number: number): string => (number > OTHER_BASE ? `P${number - OTHER_BASE}` : String(number));
