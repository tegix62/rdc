/*
  Small drawn pictures of the grids and of the ways a set of sketches can sit on a page, so a layout is chosen by what it
  looks like. Drawn with plain SVG rectangles (no third font), in ink on white.
*/
import {COLOR} from './ui/tokens'

/** x, y, w, h and how it is filled: ink (default), a white box with an ink edge, or white on an ink page */
type Rect = [number, number, number, number, ('ink' | 'edge' | 'white')?]
const W = 48, H = 28

const rects = (list: Rect[]) => list.map(([x, y, w, h, f], i) => f === 'edge'
  ? <rect key={i} x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill={COLOR.white} stroke={COLOR.ink} strokeWidth={2} />
  : <rect key={i} x={x} y={y} width={w} height={h} fill={f === 'white' ? COLOR.white : COLOR.ink} />)

const PICTURES: Record<string, Rect[]> = {
  six: [[2, 2, 6, 24], [10, 2, 6, 24], [18, 2, 6, 24], [26, 2, 6, 24], [34, 2, 6, 24], [42, 2, 4, 24]],
  gerstner: [[2, 2, 21, 11], [25, 2, 21, 11], [2, 15, 13, 11], [17, 15, 13, 11], [32, 15, 14, 11]],
  room: [[2, 2, 12, 24], [16, 2, 12, 24], [30, 2, 16, 24]],
  rail: [[2, 2, 8, 24], [14, 2, 32, 11], [14, 15, 32, 11]],
  dealt: [[2, 2, 20, 12], [26, 2, 20, 24], [2, 16, 20, 10]],
  grid: [[2, 2, 13, 11], [17, 2, 13, 11], [32, 2, 14, 11], [2, 15, 13, 11], [17, 15, 13, 11], [32, 15, 14, 11]],
  cluster: [[4, 4, 16, 12], [22, 2, 12, 9], [26, 13, 18, 12], [8, 18, 12, 8]],
  gather: [[2, 2, 20, 11], [24, 2, 22, 11], [2, 15, 12, 11], [16, 15, 14, 11], [32, 15, 14, 11]],
  gatherL: [[2, 2, 22, 24], [26, 2, 20, 7], [26, 11, 20, 7], [26, 20, 20, 6]],
  gatherR: [[24, 2, 22, 24], [2, 2, 20, 7], [2, 11, 20, 7], [2, 20, 20, 6]],
  /* looks of a block on the phone: a white page, an ink page, and either with the stage as the title (a big bar of type) */
  white: [[10, 2, 28, 24, 'edge'], [14, 18, 14, 3]],
  ink: [[10, 2, 28, 24], [14, 18, 14, 3, 'white']],
  whiteTitle: [[10, 2, 28, 24, 'edge'], [14, 8, 20, 5], [14, 18, 12, 3]],
  inkTitle: [[10, 2, 28, 24], [14, 8, 20, 5, 'white'], [14, 18, 12, 3, 'white']],
  browse: [[2, 2, 6, 5], [10, 2, 6, 5], [18, 2, 6, 5], [26, 2, 6, 5], [34, 2, 6, 5], [2, 9, 6, 5], [10, 9, 6, 5], [18, 9, 6, 5], [26, 9, 6, 5], [34, 9, 6, 5], [2, 16, 6, 5], [10, 16, 6, 5], [18, 16, 6, 5], [26, 16, 6, 5], [34, 16, 6, 5]],
}

export type Swatch = keyof typeof PICTURES

export function SwatchPicture({name, scale = 1}: {name: Swatch; scale?: number}) {
  return (
    <svg data-swatch={name} width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{display: 'block', flex: 'none', background: COLOR.white}}>
      {rects(PICTURES[name])}
    </svg>
  )
}
