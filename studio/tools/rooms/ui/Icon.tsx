/* Drawn icons, never glyph characters (a glyph falls back to a third font). Decorative: aria-hidden. */
const PATH = {
  'chevron-right': 'M6 3l5 5-5 5',
  'chevron-up': 'M3 10l5-5 5 5',
  up: 'M8 13V3M3.5 7.5L8 3l4.5 4.5',
  down: 'M8 3v10M3.5 8.5L8 13l4.5-4.5',
  back: 'M13 8H3M7.5 3.5L3 8l4.5 4.5',
  forward: 'M3 8h10M8.5 3.5L13 8l-4.5 4.5',
  check: 'M3 8.5l3.2 3L13 4.5',
  lock: 'M3 7h10v7H3zM5 7V5a3 3 0 0 1 6 0v2',
} as const

export type IconName = keyof typeof PATH

export function Icon({name, size = 16}: {name: IconName; size?: number}) {
  return (
    <svg data-icon={name} width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true" style={{flex: 'none', display: 'block'}}>
      <path d={PATH[name]} />
    </svg>
  )
}
