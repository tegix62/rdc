/*
  The phone shell's tokens (spec 2026-12-16 rooms UX, section 3). Solid colours only:
  no transparency, no gray text. Alert red is for overdue, errors and the second tap of
  a removal, nothing else. Two typefaces; both are loaded by the standalone page.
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
