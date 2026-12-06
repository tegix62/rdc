import type {Lattice, Layout} from './types'

/*
  A layout as CSS grid, to paste into a stylesheet (the client room's, say).
  One grid column per lattice unit, one grid row per unit (--u, default the
  lattice's unit), every box placed by whole units. Boxes are numbered in
  deal order and commented with their kind; the caption rows a box carries are
  noted but not part of its rows. Frames become max-width media queries: a
  frame applies at widths below the next wider one.
*/

export function layoutToCss(layout: Layout, latticeOf: (l: Layout) => Lattice, name = 'lay'): string {
  const grid = (lat: Lattice) => `.${name} { display: grid; grid-template-columns: repeat(${lat.widthUnits}, minmax(0, 1fr)); grid-auto-rows: var(--u, ${lat.unitPx}px); }`
  const rules = (l: Layout, indent: string) =>
    l.boxes.map((b, i) => {
      const cap = b.caption ? `, caption ${b.caption.rows} rows below` : ''
      return `${indent}.${name}-b${i + 1} { grid-column: ${b.x + 1} / ${b.x + b.w + 1}; grid-row: ${b.y + 1} / ${b.y + b.h + 1}; } /* ${b.kind}${cap} */`
    })
  const main = latticeOf(layout)
  const css: string[] = [`/* ${name}: ${main.name}, ${main.widthUnits} units, ${layout.boxes.length} boxes */`, grid(main), ...rules(layout, '')]
  const widthPx = (lat: Lattice) => lat.widthUnits * lat.unitPx
  const frames = (layout.frames ?? []).map((f) => ({f, lat: latticeOf(f)})).sort((a, b) => widthPx(b.lat) - widthPx(a.lat))
  let wider = widthPx(main)
  for (const {f, lat} of frames) {
    css.push('', `@media (max-width: ${wider - 1}px) {`, `  /* ${lat.name}, ${lat.widthUnits} units */`, `  ${grid(lat)}`, ...rules(f, '  '), '}')
    wider = widthPx(lat)
  }
  return css.join('\n') + '\n'
}
