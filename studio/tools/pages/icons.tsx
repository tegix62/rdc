/* PAGES: the line icons on the phone's buttons, 24px, square ends, in the button's own colour. The word is the button's label for a screen reader. */
import type {ReactNode} from 'react'

const block = {fill: 'currentColor'} as const
const ICONS = {
  back: <path d="M15 5l-7 7 7 7" />,
  phone: <><rect x="7" y="3" width="10" height="18" /><path d="M11 18h2" /></>,
  computer: <><rect x="3" y="4" width="18" height="12" /><path d="M8 20h8M12 16v4" /></>,
  undo: <path d="M8 5L4 9l4 4M4 9h11v9H9" />,
  redo: <path d="M16 5l4 4-4 4M20 9H9v9h6" />,
  remove: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  picture: <><rect x="3" y="4" width="18" height="16" /><path d="M3 16l5-5 5 5 3-3 5 4" /></>,
  zoomIn: <><circle cx="10" cy="10" r="6" /><path d="M15 15l5 5M10 8v4M8 10h4" /></>,
  zoomOut: <><circle cx="10" cy="10" r="6" /><path d="M15 15l5 5M8 10h4" /></>,
  sound: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9v6M20 7v10" /></>,
  muted: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9l5 6M21 9l-5 6" /></>,
  edit: <path d="M4 20l1-4L16 5l3 3L8 19z" />,
  bold: <path strokeWidth="3" d="M7 5v14M7 5h6a3.4 3.4 0 010 7H7M7 12h7a3.5 3.5 0 010 7H7" />,
  italic: <path d="M10 5h8M6 19h8M14 5l-4 14" />,
  link: <path d="M9 8H6a4 4 0 000 8h3M15 8h3a4 4 0 010 8h-3M8 12h8" />,
  down: <path d="M5 9l7 7 7-7" />,
  normal: <><path d="M3 4v16M21 4v16" /><rect x="8" y="8" width="8" height="8" style={block} /></>,
  wide: <><path d="M3 4v16M21 4v16" /><rect x="6" y="8" width="12" height="8" style={block} /></>,
  edge: <><path d="M3 4v3M21 4v3M3 17v3M21 17v3" /><rect x="2" y="9" width="20" height="6" style={block} /></>,
  gerstner: <path strokeWidth="1.5" d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8zM9 3v18M15 3v18M3 9h18M3 15h18" />,
  six: <path strokeWidth="1.6" d="M2 4v16M6 4v16M10 4v16M14 4v16M18 4v16M22 4v16" />,
  times: <path strokeWidth="1.6" d="M2 4v16M4.5 4v16M10 4v16M14 4v16M18 4v16M22 4v16" />,
  tufte: <><path d="M14 4v16" /><path strokeWidth="1.6" d="M3 6h7M3 10h7M3 14h7M3 18h7M18 6h3M18 10h3" /></>,
  free: <rect x="3" y="4" width="18" height="16" strokeDasharray="2 4" />,
} satisfies Record<string, ReactNode>
export type IconName = keyof typeof ICONS

export function Icon({name}: {name: IconName}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" style={{display: 'block', flex: 'none', pointerEvents: 'none'}}>{ICONS[name]}</svg>
}
