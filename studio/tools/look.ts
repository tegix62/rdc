/*
  The look of the Studio's tools, Pages and Rooms alike (Chris: one set of parts). Solid colours only: no transparency,
  no gray text. Alert red is for errors, what is overdue and what takes something away, nothing else. Two typefaces.
*/
export const COLOR = {
  ink: '#1a1a1a',
  navy: '#002885',
  navyDark: '#001c5e',
  gray: '#f4f4f4',
  white: '#ffffff',
  alert: '#a31515',
} as const

export const FONT = {
  head: "'Inter Tight', system-ui, -apple-system, 'Segoe UI', sans-serif",
  body: "'Gothic A1', system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const

/** The name over a field or a choice, in both tools: ink, for navy is what can be pressed. */
export const LABEL = {fontFamily: FONT.head, fontSize: 13, fontWeight: 600, lineHeight: '18px', color: COLOR.ink} as const

/* Beside the palette, not in it: words are never in these (docs/ui-rules.md). */
/** light navy: what does nothing now, and guide lines */
export const FAINT = '#8fa5e6'
/** paler still: lines drawn over a dark panel or under pictures */
export const GUIDE = '#c3cde8'

/* the ones a style line names most */
export const NAVY = COLOR.navy
export const NAVY_DARK = COLOR.navyDark
export const INK = COLOR.ink
export const ALERT = COLOR.alert

/* The one typed-into box: Page settings, Pieces, and every box in Rooms. A many-line box sets its own height. */
export const FIELD = {display: 'block', width: '100%', height: 40, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${INK}`, background: '#fff', color: INK, fontFamily: '"Gothic A1", sans-serif', fontSize: 16, borderRadius: 0} as const
