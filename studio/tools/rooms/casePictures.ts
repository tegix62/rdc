/* What a case study brings into a deck: the pictures its page shows, in its order, and its summary as plain words. */

/** The main picture, then every picture in its sections. Videos are left out, and each picture comes once. */
export function casePictures(doc: {main?: string | null; sections?: unknown}): string[] {
  const out: string[] = []
  const add = (ref: unknown) => { if (typeof ref === 'string' && ref.startsWith('image-') && !out.includes(ref)) out.push(ref) }
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!v || typeof v !== 'object' || (v as {_type?: string})._type === 'mediaVideo') return
    add((v as {_ref?: string})._ref)
    Object.values(v).forEach(walk)
  }
  add(doc.main)
  walk(doc.sections)
  return out
}

/** Rich text as the words a Text takes: one paragraph per block, a blank line between. */
export function plainWords(v: unknown): string {
  if (typeof v === 'string') return v.trim()
  if (!Array.isArray(v)) return ''
  return v.map((b) => (b?.children ?? []).map((c: {text?: string}) => c.text ?? '').join('').trim()).filter(Boolean).join('\n\n')
}
