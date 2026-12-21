/*
  PAGES: what to place. Image and Text as two large buttons, then every other block the page can hold as plain words
  in the same panel, and Cancel. One level; nothing opens from it.
*/
import {ADD_CHOICES} from '../../../src/lib/blocks'
import {PAPER} from '../ui'

const NAVY = '#002885'
const INK = '#1a1a1a'

/* The words the page builder uses for the blocks beyond Image and Text (the Layout view's Add a box says the same). */
const OTHER: {id: string; label: string}[] = [
  ...ADD_CHOICES.filter((c) => c.id !== 'text' && c.id !== 'image').map((c) => ({id: c.id as string, label: c.label})),
  {id: 'statCalloutSection', label: 'Stat callout'},
  {id: 'achievementsSection', label: 'Achievements'},
  {id: 'aestheticRangeSection', label: 'Icon tray'},
  {id: 'videoHeroSection', label: 'Video hero'},
]

export function Chooser({x, y, onChoose, onCancel, only = false}: {x: number; y: number; onChoose: (kind: string) => void; onCancel: () => void; only?: boolean}) {
  const primary = {height: 56, minWidth: 140, padding: '0 20px', background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, borderRadius: 0, font: '700 16px "Inter Tight", sans-serif', cursor: 'pointer'} as const
  const word = {display: 'block', width: '100%', height: 40, textAlign: 'left', padding: '0 12px', background: PAPER, color: INK, border: 0, borderTop: `1px solid ${INK}`, borderRadius: 0, font: '400 15px "Gothic A1", sans-serif', cursor: 'pointer'} as const
  return (
    <div data-chooser onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', left: x, top: y, zIndex: 70, width: 300, background: PAPER, outline: `2px solid ${NAVY}`, padding: 8, boxSizing: 'border-box'}}>
      <div style={{display: 'flex', gap: 8, marginBottom: 8}}>
        <button type="button" data-choose="image" style={primary} onClick={() => onChoose('image')}>Image</button>
        <button type="button" data-choose="text" style={primary} onClick={() => onChoose('text')}>Text</button>
      </div>
      {!only && OTHER.map((o) => <button key={o.id} type="button" data-choose={o.id} style={word} onClick={() => onChoose(o.id)}>{o.label}</button>)}
      <button type="button" data-choose-cancel style={{...word, fontWeight: 700}} onClick={onCancel}>Cancel</button>
    </div>
  )
}
