/*
  PAGES: how a picture row shares its width (by each picture's shape, or equal slots, whole or cropped) and, for equal slots,
  the shape they take. Each is drawn. The shapes offered are the ones the site uses; a row set to another keeps it in the list.
*/
import {IconButton} from '../button'
import {COLOR, NAVY} from '../look'
import {SLOT_SHORT, slotRatio} from '../../lib/rowShapes'
import {BarPop} from './BarPop'

const LAYOUTS = [['shape', 'By shape'], ['fit', 'Equal, whole'], ['fill', 'Equal, cropped']] as const
const HOUSE = ['auto', '5 / 4', '4 / 5', '9 / 16']

export interface RowShapeProps {
  layout?: string
  shape?: string
  onSet: (field: 'rowLayout' | 'cellShape', value: string) => void
}

const box = (x: number, y: number, w: number, h: number, full = false) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={h} fill={full ? NAVY : 'none'} />
const art = (of: string) => (
  of === 'shape' ? [box(2.5, 8.5, 36, 27), box(42.5, 8.5, 19, 27)]
    : of === 'fit' ? [box(2.5, 8.5, 28, 28), box(33.5, 8.5, 28, 28), box(8, 9, 17, 27, true), box(34, 16, 27, 13, true)]
      : [box(2.5, 8.5, 28, 28), box(33.5, 8.5, 28, 28), box(3, 9, 27, 27, true), box(34, 9, 27, 27, true)]
)
function slot(value: string) {
  const r = slotRatio(value)
  if (!r) return <path d="M18.5 8.5h27v27h-27z" strokeDasharray="4 3" fill="none" />
  const w = Math.min(52, 32 * r), h = w / r
  return box((64 - w) / 2, (44 - h) / 2, w, h)
}

export function RowShape({layout = 'shape', shape = 'auto', onSet}: RowShapeProps) {
  const known = HOUSE.includes(shape) ? HOUSE : [...HOUSE, shape].sort((a, b) => (slotRatio(b) ?? 99) - (slotRatio(a) ?? 99))
  const choice = (on: boolean, press: () => void, drawing: React.ReactNode, say: string, data: Record<string, string>) => (
    <button key={say} type="button" aria-pressed={on} onClick={press} {...data} style={{minWidth: 0, minHeight: 72, padding: '4px 2px 8px', border: 0, borderRadius: 0, background: COLOR.white, boxShadow: on ? `inset 0 -3px 0 ${NAVY}` : 'none', color: NAVY, font: `${on ? 700 : 400} 13px/16px "Inter Tight Variable", "Inter Tight", sans-serif`, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 6}}>
      <svg aria-hidden="true" width="64" height="44" viewBox="0 0 64 44" stroke={NAVY}>{drawing}</svg>
      {say}
    </button>
  )
  return (
    <BarPop data-row-shape="" button={(press) => <IconButton icon="rowshape" label="Row shape" onPress={press} data-bar-shape="" />}>
      {() => <>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4}}>
          {LAYOUTS.map(([v, say]) => choice(layout === v, () => { if (layout !== v) onSet('rowLayout', v) }, art(v), say, {'data-layout': v}))}
        </div>
        {layout !== 'shape' && <div style={{display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, marginTop: 8, paddingTop: 8, borderTop: `1px solid ${NAVY}`}}>
          {known.map((v) => choice(shape === v, () => { if (shape !== v) onSet('cellShape', v) }, slot(v), SLOT_SHORT[v] ?? v, {'data-shape': v}))}
        </div>}
      </>}
    </BarPop>
  )
}
