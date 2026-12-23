/*
  PAGES: what a plus can add, each as a small drawing of itself, for a phone and a computer. Chooser.tsx puts it on the
  page and closes it.
*/
import {ADD_CHOICES} from '../../../src/lib/blocks'
import type {AddId} from '../../../src/lib/blocks'
import {NAVY} from '../look'

const ORDER: AddId[] = ['image', 'text', 'video', 'button', 'embed', 'contact', 'mosaic', 'gather', 'work']

const r = (x: number, y: number, w: number, h: number, full = false) => <rect key={`${x},${y}`} x={x + (full ? 0 : 0.5)} y={y + (full ? 0 : 0.5)} width={full ? w : w - 1} height={full ? h : h - 1} fill={full ? NAVY : '#fff'} stroke={full ? undefined : NAVY} />
const DRAWN: Record<AddId, React.ReactNode> = {
  image: <>{r(0, 0, 64, 44)}<path d="M1 34l18-16 16 14 10-9 18 14" fill="none" stroke={NAVY} /></>,
  text: [r(2, 6, 60, 2, true), r(2, 14, 60, 2, true), r(2, 22, 60, 2, true), r(2, 30, 44, 2, true)],
  video: <>{r(0, 0, 64, 44)}<path d="M26 12l16 10-16 10z" fill={NAVY} /></>,
  button: <>{r(4, 12, 56, 20, true)}<path d="M20 22h24" stroke="#fff" strokeWidth="2" /></>,
  embed: <><rect x="1" y="1" width="62" height="42" fill="#fff" stroke={NAVY} strokeWidth="2" strokeDasharray="5 3" />{r(12, 11, 40, 22)}</>,
  contact: [r(0, 0, 64, 44), r(6, 6, 52, 9), r(6, 18, 52, 9), r(6, 31, 24, 7, true)],
  mosaic: [r(0, 0, 30, 22, true), r(32, 0, 32, 10), r(32, 12, 14, 10), r(48, 12, 16, 10), r(0, 24, 14, 20), r(16, 24, 48, 20)],
  gather: [r(0, 0, 38, 44, true), r(42, 0, 22, 13), r(42, 15, 22, 13), r(42, 30, 22, 14)],
  work: [r(0, 4, 30, 2, true), r(0, 14, 14, 20), r(17, 14, 14, 20), r(34, 14, 14, 20), r(51, 14, 13, 20)],
}

export function AddSheet({only, hasForm, onChoose}: {only: boolean; hasForm: boolean; onChoose: (kind: string) => void}) {
  const ids = ORDER.filter((id) => (only ? ['image', 'text', 'button', 'embed'].includes(id) : !(hasForm && id === 'contact')))
  return (
    <div data-add-sheet style={{display: 'grid', gridTemplateColumns: `repeat(${only ? 2 : 3}, minmax(0, 1fr))`, gap: 0, padding: 8}}>
      <style>{`[data-add-sheet] button:is(:hover, :focus-visible){box-shadow:inset 0 0 0 2px ${NAVY}}`}</style>
      {ids.map((id) => (
        <button key={id} type="button" data-choose={id} onClick={() => onChoose(id)} style={{height: 84, minWidth: 0, padding: 0, background: '#fff', color: NAVY, border: 0, borderRadius: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, font: '400 15px "Gothic A1", sans-serif', cursor: 'pointer', touchAction: 'manipulation'}}>
          <svg aria-hidden="true" viewBox="0 0 64 44" width="64" height="44" style={{display: 'block'}}>{DRAWN[id]}</svg>
          {ADD_CHOICES.find((c) => c.id === id)!.label}
        </button>
      ))}
    </div>
  )
}
