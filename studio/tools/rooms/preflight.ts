/*
  What to tell Chris before an upload starts (board 13): how many pictures, how big, which numbers they will take,
  whether the connection is a cellular one, and which look like ones already in the update.
*/
/** size unknown (kept only by name) matches on the name alone */
export type Existing = {name: string; size?: number}
export type Repeat = {file: File; matches: string}
export type Preflight = {accepted: File[]; skipped: string[]; repeats: Repeat[]; count: number; bytes: number; cellular: boolean}

type Conn = {type?: string; effectiveType?: string; saveData?: boolean}

export function preflight(files: File[], existing: Existing[], opts: {onlyImages: boolean; connection?: Conn}): Preflight {
  const accepted = opts.onlyImages ? files.filter((f) => f.type.startsWith('image/')) : [...files]
  const skipped = files.filter((f) => !accepted.includes(f)).map((f) => f.name)
  const repeats: Repeat[] = []
  for (const f of accepted) {
    const hit = existing.find((e) => e.name === f.name && (e.size == null || e.size === f.size))
    if (hit) repeats.push({file: f, matches: hit.name})
  }
  const c = opts.connection
  const cellular = !!c && (c.type === 'cellular' || c.effectiveType === '2g' || c.effectiveType === '3g' || c.effectiveType === 'slow-2g')
  return {accepted, skipped, repeats, count: accepted.length, bytes: accepted.reduce((n, f) => n + f.size, 0), cellular}
}

const KB = 1024
export function sizeText(bytes: number): string {
  if (bytes < KB * KB) return `${Math.round(bytes / KB)} KB`
  if (bytes < KB * KB * KB) {
    const mb = bytes / (KB * KB)
    return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`
  }
  return `${Math.round((bytes / (KB * KB * KB)) * 10) / 10} GB`
}

/** "6 to 17", a single number "6", nothing for none. */
export function rangeText(numbers: number[]): string {
  if (!numbers.length) return ''
  const lo = Math.min(...numbers)
  const hi = Math.max(...numbers)
  return lo === hi ? String(lo) : `${lo} to ${hi}`
}
