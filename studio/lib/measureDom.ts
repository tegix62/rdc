import {placeholderText} from '../../src/lib/layout/render'
import type {TypeStyles} from '../../src/lib/layout/render'
import type {Measure} from '../../src/lib/layout/types'

/* A Measure that asks the browser: the placeholder text, set in the site's styles, in a hidden element. */
export function measureFromDom(unitPx: number, types: TypeStyles, opts: {textChars?: number} = {}): Measure {
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'
  document.body.appendChild(host)
  const rows = (w: number, t: typeof types.body, text: string, cols = 1) => {
    host.style.width = `${w * unitPx}px`
    host.style.cssText += `;font-family:${t.family};font-size:${t.sizePx}px;line-height:${t.leadingUnits * unitPx}px;font-weight:${t.weight};column-count:${cols};column-gap:${2 * unitPx}px`
    host.textContent = text
    return host.getBoundingClientRect().height / unitPx
  }
  const m: Measure = {
    /* The amount is a number of lines, whatever the width: Little 3-9, Some 6-19, Lots 8-25 lines per column, as in the trial. A block is as long as a web page's paragraph, not as long as the column is narrow. */
    textRows(w, cols, amount, seed) {
      /* a post's own length: this many characters a box, whatever the amount says */
      if (opts.textChars !== undefined && opts.textChars > 0) return rows(w, types.body, placeholderText(seed, Math.round(opts.textChars)), cols)
      const [lo, hi] = {little: [3, 9], some: [6, 19], lots: [8, 25]}[amount]
      const lines = Math.round(lo + (hi - lo) * ((seed % 1000) / 999))
      const colW = (w - (cols - 1) * 2) * unitPx / cols
      const chars = lines * cols * Math.max(8, Math.floor(colW / (types.body.sizePx * 0.5)))
      return rows(w, types.body, placeholderText(seed, chars), cols)
    },
    headRows: (w, size) => rows(w, {...types.display, sizePx: Math.round(size * unitPx * 0.78), leadingUnits: size}, 'Placeholder headline'),
    captionRows: (w) => rows(w, types.caption, 'Placeholder caption'),
  }
  ;(m as Measure & {dispose?: () => void}).dispose = () => host.remove()
  return m
}
