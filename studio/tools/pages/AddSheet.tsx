/*
  PAGES, on a phone: what a plus can add, each as a small drawing of itself. It stands at the bottom of the screen under
  the place the plus was; a tap anywhere else closes it (Chooser.tsx).
*/
import {ADD_CHOICES} from '../../../src/lib/blocks'
import type {AddId} from '../../../src/lib/blocks'

const NAVY = '#002885'
const INK = '#1a1a1a'
const PALE = '#c3cde8'
const ORDER: AddId[] = ['image', 'text', 'video', 'button', 'embed', 'contact', 'mosaic', 'gather', 'work']

const r = (x: number, y: number, w: number, h: number, fill: string = PALE, line?: string) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={h} fill={fill} stroke={line} />
const DRAWN: Record<AddId, React.ReactNode> = {
  image: r(0.5, 0.5, 63, 43, PALE, INK),
  text: [r(2, 6, 60, 2, INK), r(2, 14, 60, 2, INK), r(2, 22, 60, 2, INK), r(2, 30, 44, 2, INK)],
  video: <>{r(0.5, 0.5, 63, 43, PALE, INK)}<path d="M26 12l16 10-16 10z" fill={NAVY} /></>,
  button: [r(4, 12, 56, 20, NAVY), r(20, 21, 24, 2, '#fff')],
  embed: <><rect x="1" y="1" width="62" height="42" fill="#fff" stroke={NAVY} strokeWidth="2" strokeDasharray="5 3" />{r(12, 11, 40, 22, '#e6e6e6')}</>,
  contact: [r(0.5, 0.5, 63, 43, '#fff', INK), r(6.5, 6.5, 51, 8, '#fff', INK), r(6.5, 18.5, 51, 8, '#fff', INK), r(6, 31, 24, 7, NAVY)],
  mosaic: [r(0, 0, 30, 22, NAVY), r(32, 0, 32, 10), r(32, 12, 14, 10), r(48, 12, 16, 10), r(0, 24, 14, 20), r(16, 24, 48, 20)],
  gather: [r(0, 0, 38, 44, NAVY), r(42, 0, 22, 13), r(42, 15, 22, 13), r(42, 30, 22, 14)],
  work: [r(0, 4, 30, 2, INK), r(0, 14, 14, 20), r(17, 14, 14, 20), r(34, 14, 14, 20), r(51, 14, 13, 20)],
}

export function AddSheet({only, hasForm, onChoose}: {only: boolean; hasForm: boolean; onChoose: (kind: string) => void}) {
  const ids = ORDER.filter((id) => (only ? ['image', 'text', 'button', 'embed'].includes(id) : !(hasForm && id === 'contact')))
  return (
    <div style={{display: 'grid', gridTemplateColumns: `repeat(${only ? 2 : 3}, minmax(0, 1fr))`, gap: 8, padding: 8}}>
      {ids.map((id) => (
        <button key={id} type="button" data-choose={id} onClick={() => onChoose(id)} style={{height: 84, minWidth: 0, padding: 0, background: '#fff', color: INK, border: `1px solid ${INK}`, borderRadius: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, font: '400 15px "Gothic A1", sans-serif', cursor: 'pointer', touchAction: 'manipulation'}}>
          <svg aria-hidden="true" viewBox="0 0 64 44" width="64" height="44" style={{display: 'block'}}>{DRAWN[id]}</svg>
          {ADD_CHOICES.find((c) => c.id === id)!.label}
        </button>
      ))}
    </div>
  )
}
