/*
  The line icons of the Studio's tools, Pages and Rooms alike, on a 24px square, square ends, in the button's own colour.
  Drawn, never typed (a typed arrow or cross falls back to a third font). The line stays 2px at every size. The word is
  the button's label for a screen reader.
*/
import type {ReactNode} from 'react'
import {LATTICES, layerEdges} from '../../src/lib/layout/lattices'
import type {ColumnLayer} from '../../src/lib/layout/types'

const block = {fill: 'currentColor'} as const
const ICONS = {
  back: <path d="M15 5l-7 7 7 7" />,
  /* the client's room draws the same one (deck/render.ts) */
  present: <path d="M2 4h20v14H2zM10 8v6l5-3z" />,
  phone: <><rect x="7" y="3" width="10" height="18" /><path d="M11 18h2" /></>,
  computer: <><rect x="3" y="4" width="18" height="12" /><path d="M8 20h8M12 16v4" /></>,
  undo: <path d="M8 5L4 9l4 4M4 9h11v9H9" />,
  redo: <path d="M16 5l4 4-4 4M20 9H9v9h6" />,
  remove: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  picture: <><rect x="3" y="4" width="18" height="16" /><path d="M3 16l5-5 5 5 3-3 5 4" /></>,
  film: <><rect x="3" y="4" width="18" height="16" /><path style={block} strokeWidth="0" d="M9.5 8.5v7l6-3.5z" /></>,
  /* an opening picture: cropped to a band, or shown whole */
  band: <><path d="M3 4h18M3 20h18" /><rect x="3" y="8" width="18" height="8" style={block} /></>,
  whole: <><rect x="3" y="3" width="18" height="18" /><rect x="8" y="7" width="8" height="10" style={block} /></>,
  /* a number to be proud of: a line that climbs */
  stat: <path d="M4 18l5-6 4 3 7-9M15 6h5v5" />,
  zoomIn: <><circle cx="10" cy="10" r="6" /><path d="M15 15l5 5M10 8v4M8 10h4" /></>,
  zoomOut: <><circle cx="10" cy="10" r="6" /><path d="M15 15l5 5M8 10h4" /></>,
  sound: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9v6M20 7v10" /></>,
  muted: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9l5 6M21 9l-5 6" /></>,
  edit: <path d="M4 20l1-4L16 5l3 3L8 19z" />,
  bold: <path strokeWidth="3" d="M7 5v14M7 5h6a3.4 3.4 0 010 7H7M7 12h7a3.5 3.5 0 010 7H7" />,
  italic: <path d="M10 5h8M6 19h8M14 5l-4 14" />,
  heading: <path strokeWidth="3" d="M6 5v14M18 5v14M6 12h12" />,
  /* a smaller H than Heading's */
  subheading: <path strokeWidth="3" d="M8 10v9M16 10v9M8 14.5h8" />,
  bullets: <><path d="M9 6h11M9 12h11M9 18h11" /><path style={block} strokeWidth="0" d="M3 4.5h3v3H3zM3 10.5h3v3H3zM3 16.5h3v3H3z" /></>,
  numbers: <><path d="M10 6h11M10 12h11M10 18h11" /><path strokeWidth="1.5" d="M3 4.5L4.8 3.5V9M3 9h3.5M3 15h3.5v2.5H3V20h3.5" /></>,
  quote: <path strokeWidth="3" d="M5 7h4v5l-2 5M15 7h4v5l-2 5" />,
  link: <path d="M9 8H6a4 4 0 000 8h3M15 8h3a4 4 0 010 8h-3M8 12h8" />,
  'chevron-down': <path d="M5 9l7 7 7-7" />,
  'chevron-up': <path d="M5 16l7-7 7 7" />,
  'chevron-right': <path d="M9 5l7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  normal: <><path d="M3 4v16M21 4v16" /><rect x="8" y="8" width="8" height="8" style={block} /></>,
  wide: <><path d="M3 4v16M21 4v16" /><rect x="6" y="8" width="12" height="8" style={block} /></>,
  edge: <><path d="M3 4v3M21 4v3M3 17v3M21 17v3" /><rect x="2" y="9" width="20" height="6" style={block} /></>,
  free: <rect x="3" y="4" width="18" height="16" strokeDasharray="2 4" />,
  up: <path d="M12 19.5V4.5M5.25 11.25L12 4.5l6.75 6.75" />,
  down: <path d="M12 4.5v15M5.25 12.75L12 19.5l6.75 -6.75" />,
  left: <path d="M19.5 12H4.5M11.25 5.25L4.5 12l6.75 6.75" />,
  right: <path d="M4.5 12h15M12.75 5.25L19.5 12l-6.75 6.75" />,
  rowshape: <path d="M3 6h8v12H3zM14 9h7v6h-7z" />,
  caption: <path d="M4 4h16v10H4zM4 19h16" />,
  check: <path d="M4.5 12.75l4.8 4.5L19.5 6.75" />,
  lock: <path d="M4.5 10.5h15v10.5H4.5zM7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3" />,
  plus: <path d="M12 4.5v15M4.5 12h15" />,
  minus: <path d="M4.5 12h15" />,
  /* boxes kept to the grid */
  snap: <path d="M4 4h16v16H4zM12 4v16M4 12h16" />,
  swap: <path d="M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5" />,
  /* this page one place earlier, or later: a page with an arrow out of its side */
  'page-earlier': <path d="M12 4h8v16h-8zM10 12H3M6 8.5L2.5 12 6 15.5" />,
  'page-later': <path d="M4 4h8v16H4zM14 12h7M18 8.5l3.5 3.5-3.5 3.5" />,
  text: <path d="M4.5 6h15M12 6v13.5M9 19.5h6" />,
  grid: <path d="M3.75 3.75h6.75v6.75H3.75zM13.5 3.75h6.75v6.75H13.5zM3.75 13.5h6.75v6.75H3.75zM13.5 13.5h6.75v6.75H13.5z" />,
  page: <path d="M6 3.75h8.25L18.75 8.25v12H6zM14.25 3.75v4.5h4.5" />,
  shuffle: <path d="M3 6.75h3.75c4.5 0 6 10.5 10.5 10.5H21M3 17.25h3.75c1.8 0 3 -2.1 4.05 -4.2M13.5 9.3c1.05 -1.5 2.25 -2.55 3.75 -2.55H21M18 3.75l3 3 -3 3M18 14.25l3 3 -3 3" />,
  /* every page at once: the shuffle over its pages. `shuffle` alone is this page only. */
  shuffleAll: <><path d="M3 4h3.75c4.5 0 6 9 10.5 9H21M3 13h3.75c1.8 0 3 -1.8 4.05 -3.6M13.5 7.6C14.55 6.1 15.75 4 17.25 4H21M18 1.5l2.5 2.5 -2.5 2.5M18 10.5l2.5 2.5 -2.5 2.5" /><path style={block} strokeWidth="0" d="M3 17h4v6H3zM10 17h4v6h-4zM17 17h4v6h-4z" /></>,
  move: <path d="M12 3v18M3 12h18M12 3L9 6M12 3l3 3M12 21l-3 -3M12 21l3 -3M3 12l3 -3M3 12l3 3M21 12l-3 -3M21 12l-3 3" />,
  options: <path d="M4.5 6.75h15M4.5 12h15M4.5 17.25h15M9 4.5v4.5M15 9.75v4.5M9 15v4.5" />,
  grip: <path d="M4.5 8.25h15M4.5 15.75h15" />,
  open: <path d="M13.5 4.5h6v6M19.5 4.5L11.25 12.75M16.5 14.25V19.5H4.5V7.5h5.25" />,
} satisfies Record<string, ReactNode>
/*
  One picture per grid, the same in Pages and Rooms: thin lines in a frame, a square 58 units across like the grids
  (src/lib/layout/lattices), standing where the grid's columns stand. Gerstner: square fields, two by two and three by three over
  each other. Six: six columns. Times: the front page, a name across the top of its columns. Tufte: the wide column and the notes
  in its margin. Room: three columns over six.
*/
const lines = (layer: ColumnLayer, y1: number, y2: number) => { const {starts, ends} = layerEdges(layer); return starts.slice(1).map((x, i) => `M${(x + ends[i]) / 2} ${y1}V${y2}`).join('') }
const across = (...ys: number[]) => ys.map((y) => `M0 ${y}H58`).join('')
const note = (y: number) => `M${layerEdges(LATTICES.tufte.layers[0]).starts[1]} ${y}H50`
const GRIDS = {
  gerstner: () => across(58 / 3, 29, 116 / 3) + `M${58 / 3} 0V58M29 0V58M${116 / 3} 0V58`,
  six: () => lines(LATTICES.six.layers[0], 0, 58),
  times: () => across(14) + lines(LATTICES.times.layers[0], 14, 58),
  tufte: () => lines(LATTICES.tufte.layers[0], 0, 58) + note(12) + note(18) + note(36) + note(42),
  room: () => across(35) + lines(LATTICES.room.layers[0], 0, 35) + lines(LATTICES.room.layers[1], 35, 58),
} satisfies Record<string, () => string>
export type IconName = keyof typeof ICONS | keyof typeof GRIDS

export function Icon({name, size}: {name: IconName; size?: number}) {
  const box = {'data-icon': name, 'aria-hidden': true, style: {display: 'block', flex: 'none', pointerEvents: 'none'}} as const
  if (name in GRIDS) return <svg {...box} viewBox="-2 -2 62 62" width={size ?? 31} height={size ?? 31} fill="none" stroke="currentColor" strokeWidth="3"><path d={`M0 0H58V58H0z${GRIDS[name as keyof typeof GRIDS]()}`} /></svg>
  return drawn(name as keyof typeof ICONS, box, size ?? 24)
}
function drawn(name: keyof typeof ICONS, box: object, size: number) {
  return <svg {...box} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={48 / size} strokeLinecap="square">{ICONS[name]}</svg>
}
