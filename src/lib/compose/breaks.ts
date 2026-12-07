/*
  Ragged-right line breaking for a whole paragraph at once (Knuth-Plass, as
  InDesign's paragraph composer does it), instead of filling one line at a
  time the way a browser does.

  A line costs the square of how far it falls short of the measure, so the
  rag evens out. A hyphenated line costs extra, two in a row cost more, a
  third is not allowed, and the last word is never split. The last line's
  shortfall is free, but a last line of one short word is penalised. No line
  may be wider than the measure.

  Widths are whatever unit the caller measured in (pixels on the page).
*/
export interface Word { width: number; hyphens: {at: number; width: number; restWidth: number}[] }
export interface BreakOptions { measure: number; space: number; hyphenCost?: number; doubleHyphenCost?: number; shortLastCost?: number }
export interface Break { word: number; hyphen: number | null }

export function chooseBreaks(words: Word[], o: BreakOptions): Break[] | null {
  const m = o.measure
  const hyphenCost = o.hyphenCost ?? m * m * 0.02
  const doubleCost = o.doubleHyphenCost ?? m * m * 0.1
  const shortLastCost = o.shortLastCost ?? m * m * 0.25
  const n = words.length
  if (!n) return []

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
          if (end.hyphen !== null) {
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
  return out.reverse()
}
