/*
  Where a word may take a hyphen, by the composer's rules: words of 6 letters
  or more, at least 3 letters before the hyphen and 3 after, never in a word
  that starts with a capital, never in a word already holding a hyphen. The
  candidate points come from Liang's patterns (the `hyphen` package),
  passed in so this stays testable without the patterns.

  Indices are positions in the word as given, punctuation included.
*/
export const SHY = '­'
export const NBSP = ' '

export function hyphenPoints(word: string, patterns: (w: string) => string): number[] {
  const m = /^([^\p{L}]*)(\p{L}+)([^\p{L}]*)$/u.exec(word)
  if (!m) return [] // holds a hyphen, a soft hyphen, a digit inside, or no letters
  const [, lead, core] = m
  if (core.length < 6 || /^\p{Lu}/u.test(core)) return []
  const out: number[] = []
  let at = 0
  for (const part of patterns(core).split(SHY).slice(0, -1)) {
    at += part.length
    if (at >= 3 && core.length - at >= 3) out.push(lead.length + at)
  }
  return out
}
