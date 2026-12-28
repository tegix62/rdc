/*
  Small drawn pictures of the ways a set of sketches can sit on a page and of a block's looks on a phone, so a layout is
  chosen by what it looks like. The grids' pictures are in ../icons, shared with Pages. Drawn with plain SVG rectangles (no third font), in ink on white.
*/
import {COLOR} from '../look'

/** x, y, w, h and how it is filled: ink (default), a white box with an ink edge, or white on an ink page */
type Rect = [number, number, number, number, ('ink' | 'edge' | 'white')?]
const W = 48, H = 28

const rects = (list: Rect[]) => list.map(([x, y, w, h, f], i) => f === 'edge'
  ? <rect key={i} x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill={COLOR.white} stroke={COLOR.ink} strokeWidth={2} />
  : <rect key={i} x={x} y={y} width={w} height={h} fill={f === 'white' ? COLOR.white : COLOR.ink} />)

const PICTURES: Record<string, Rect[]> = {
  /* each way of sitting is its own shape: dealt cards, equal cells, a scatter, rows of each sketch's own shape, a lead
     on the left or right, and many small to browse */
  dealt: [[4, 2, 20, 16, 'edge'], [14, 7, 20, 16, 'edge'], [24, 12, 20, 16, 'edge']],
  grid: [[2, 2, 13, 11], [17, 2, 13, 11], [32, 2, 14, 11], [2, 15, 13, 11], [17, 15, 13, 11], [32, 15, 14, 11]],
  /* 6 to a page: the same six cells as grid, on a page of their own */
  large: [[0, 0, 48, 28, 'edge'], [5, 5, 11, 8], [18, 5, 11, 8], [31, 5, 11, 8], [5, 15, 11, 8], [18, 15, 11, 8], [31, 15, 11, 8]],
  cluster: [[3, 3, 14, 11], [22, 1, 9, 9], [29, 13, 17, 14], [9, 18, 11, 8]],
  gather: [[2, 2, 31, 16], [35, 2, 11, 16], [2, 20, 8, 6], [12, 20, 16, 6], [30, 20, 6, 6], [38, 20, 8, 6]],
  gatherL: [[2, 2, 28, 24], [32, 2, 14, 7], [32, 11, 14, 7], [32, 20, 14, 6]],
  gatherR: [[18, 2, 28, 24], [2, 2, 14, 7], [2, 11, 14, 7], [2, 20, 14, 6]],
  /* looks of a block on the phone: a white page, an ink page, and either with the stage as the title (a big bar of type) */
  white: [[10, 2, 28, 24, 'edge'], [14, 18, 14, 3]],
  ink: [[10, 2, 28, 24], [14, 18, 14, 3, 'white']],
  whiteTitle: [[10, 2, 28, 24, 'edge'], [14, 8, 20, 5], [14, 18, 12, 3]],
  inkTitle: [[10, 2, 28, 24], [14, 8, 20, 5, 'white'], [14, 18, 12, 3, 'white']],
  mosaic: [[2, 2, 18, 24], [22, 2, 12, 10], [36, 2, 10, 14], [22, 14, 12, 12], [36, 18, 10, 8]],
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
