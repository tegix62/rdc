/*
  Ragged-right line breaking for a whole paragraph at once (Knuth-Plass, as
  InDesign's paragraph composer does it), instead of filling one line at a
  time the way a browser does.

  A line costs the square of how far it falls short of the measure, so the
  rag evens out. A hyphenated line costs extra, two in a row cost more, a
  third is not allowed, and the last word is never split. The last line's
  shortfall is free, but a last line of one short word is penalised. No line
  may be wider than the measure.

  The browser can still break inside some words on its own: after a hyphen,
  at a dash, at a zero-width space (the preview build's click-to-edit markers
  are full of them). A line never ends with room for such a word's first
  piece, or the browser
  would pull it up and the lines would no longer be the ones planned. Those
  places are also free breaks the breaker may use itself: no hyphen is
  added (the glyph is already there), they cost only what the caller says,
  and they do not count as hyphenated lines.

  Widths are whatever unit the caller measured in (pixels on the page).
*/
export interface Word { width: number; hyphens: {at: number; width: number; restWidth: number; free?: boolean; cost?: number}[] }
export interface BreakOptions { measure: number; space: number; hyphenCost?: number; doubleHyphenCost?: number; shortLastCost?: number }
export interface Break { word: number; hyphen: number | null }

/** The cheapest breaks and what they cost (lower is a smoother rag), or null if the words cannot be set. */
export function planBreaks(words: Word[], o: BreakOptions): {breaks: Break[]; cost: number} | null {
  const m = o.measure
  const hyphenCost = o.hyphenCost ?? m * m * 0.02
  const doubleCost = o.doubleHyphenCost ?? m * m * 0.1
  const shortLastCost = o.shortLastCost ?? m * m * 0.25
  const n = words.length
  if (!n) return {breaks: [], cost: 0}

  // Every place a line may end, in reading order: a word's hyphens, then its end. The last word only ends.
  const nodes: Break[] = []
  words.forEach((w, i) => {
    if (i < n - 1) w.hyphens.forEach((_, h) => nodes.push({word: i, hyphen: h}))
    nodes.push({word: i, hyphen: null})
  })

  // best[k][c]: cheapest way to end a line at nodes[k] with c hyphenated lines in a row. k = -1 is the start.
  const INF = Infinity
  const best = nodes.map(() => [INF, INF, INF])
  const from = nodes.map(() => [[-2, 0], [-2, 0], [-2, 0]])
  const start = (k: number, c: number) => (k < 0 ? (c === 0 ? 0 : INF) : best[k][c])

  for (let a = -1; a < nodes.length - 1; a++) {
    const prev = a < 0 ? null : nodes[a]
    // The line starts with the rest of a split word, or with the next whole word.
    const carry = prev && prev.hyphen !== null ? words[prev.word].hyphens[prev.hyphen].restWidth : null
    const first = prev ? prev.word + (carry === null ? 1 : 0) : 0
    let full = carry // width of the whole words placed so far on this line
    for (let b = a + 1; b < nodes.length; b++) {
      const end = nodes[b]
      if (end.word < first || (carry !== null && end.word === prev!.word)) continue
      const add = (w: number) => (full === null ? w : full + o.space + w)
      const width = end.hyphen === null ? add(words[end.word].width) : add(words[end.word].hyphens[end.hyphen].width)
      if (width > m) {
        if (end.hyphen === null) break // later ends on this line are wider still
        continue
      }
      const last = b === nodes.length - 1
      const pull = end.hyphen === null ? words[end.word + 1]?.hyphens.find((h) => h.free)?.width : undefined
      if (!last && pull !== undefined && width + o.space + pull <= m) {
        full = add(words[end.word].width)
        continue
      }
      for (let c = 0; c < 3; c++) {
        const base = start(a, c)
        if (base === INF) continue
        let cost: number
        let next = 0
        if (last) {
          const alone = end.word === first && carry === null && n > 1
          cost = alone && width < m * 0.15 ? shortLastCost : 0
        } else {
          cost = (m - width) ** 2
          const h = end.hyphen === null ? null : words[end.word].hyphens[end.hyphen]
          if (h?.free) cost += h.cost ?? 0
          else if (h) {
            if (c === 2) continue
            next = c + 1
            cost += hyphenCost + (c > 0 ? doubleCost : 0)
          }
        }
        if (base + cost < best[b][next]) { best[b][next] = base + cost; from[b][next] = [a, c] }
      }
      if (end.hyphen === null) full = add(words[end.word].width)
    }
  }

  const lastNode = nodes.length - 1
  let c = [0, 1, 2].reduce((x, y) => (best[lastNode][y] < best[lastNode][x] ? y : x), 0)
  if (best[lastNode][c] === INF) return null
  const out: Break[] = []
  for (let k = from[lastNode][c][0], cc = from[lastNode][c][1]; k >= 0; ) {
    out.push(nodes[k])
    ;[k, cc] = from[k][cc]
  }
  return {breaks: out.reverse(), cost: best[lastNode][c]}
}

export function chooseBreaks(words: Word[], o: BreakOptions): Break[] | null {
  return planBreaks(words, o)?.breaks ?? null
}
