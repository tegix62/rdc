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
  plus: 'M8 3v10M3 8h10',
  text: 'M3 4h10M8 4v9M6 13h4',
  image: 'M2.5 3.5h11v9h-11zM2.5 11l3.5-3.5 3 3 2-2 2.5 2.5',
  grid: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  page: 'M4 2.5h5.5L12.5 5.5v8H4zM9.5 2.5v3h3',
  shuffle: 'M2 4.5h2.5c3 0 4 7 7 7H14M2 11.5h2.5c1.2 0 2-1.4 2.7-2.8M9 6.2c.7-1 1.5-1.7 2.5-1.7H14M12 2.5l2 2-2 2M12 9.5l2 2-2 2',
  move: 'M8 2v12M2 8h12M8 2L6 4M8 2l2 2M8 14l-2-2M8 14l2-2M2 8l2-2M2 8l2 2M14 8l-2-2M14 8l-2 2',
  options: 'M3 4.5h10M3 8h10M3 11.5h10M6 3v3M10 6.5v3M6 10v3',
  grip: 'M3 5.5h10M3 10.5h10',
  link: 'M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1',
  open: 'M9 3h4v4M13 3L7.5 8.5M11 9.5V13H3V5h3.5',
  undo: 'M3 6h6.5a3.5 3.5 0 0 1 0 7H6M3 6l3-3M3 6l3 3',
} as const

export type IconName = keyof typeof PATH

export function Icon({name, size = 16}: {name: IconName; size?: number}) {
  return (
    <svg data-icon={name} width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true" style={{flex: 'none', display: 'block'}}>
      <path d={PATH[name]} />
    </svg>
  )
}
