/*
  Small drawn pictures of the grids and of the ways a set of sketches can sit on a page, so a layout is chosen by what it
  looks like. Drawn with plain SVG rectangles (no third font), in ink on white.
*/
import {COLOR} from './ui/tokens'

type Rect = [number, number, number, number]
const W = 48, H = 28

const rects = (list: Rect[], fill = COLOR.ink) => list.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />)

const PICTURES: Record<string, Rect[]> = {
  six: [[2, 2, 6, 24], [10, 2, 6, 24], [18, 2, 6, 24], [26, 2, 6, 24], [34, 2, 6, 24], [42, 2, 4, 24]],
  gerstner: [[2, 2, 21, 11], [25, 2, 21, 11], [2, 15, 13, 11], [17, 15, 13, 11], [32, 15, 14, 11]],
  rail: [[2, 2, 8, 24], [14, 2, 32, 11], [14, 15, 32, 11]],
  dealt: [[2, 2, 20, 12], [26, 2, 20, 24], [2, 16, 20, 10]],
  grid: [[2, 2, 13, 11], [17, 2, 13, 11], [32, 2, 14, 11], [2, 15, 13, 11], [17, 15, 13, 11], [32, 15, 14, 11]],
  cluster: [[4, 4, 16, 12], [22, 2, 12, 9], [26, 13, 18, 12], [8, 18, 12, 8]],
  gather: [[2, 2, 20, 11], [24, 2, 22, 11], [2, 15, 12, 11], [16, 15, 14, 11], [32, 15, 14, 11]],
  gatherL: [[2, 2, 22, 24], [26, 2, 20, 7], [26, 11, 20, 7], [26, 20, 20, 6]],
  gatherR: [[24, 2, 22, 24], [2, 2, 20, 7], [2, 11, 20, 7], [2, 20, 20, 6]],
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
