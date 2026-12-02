/*
  STAGE 4 CONVERSIONS, as pure functions (scripts/test-stage4-convert.mjs).

  Each retired page-builder block becomes a media row holding the same
  pictures, videos and words. The result is always a DRAFT, so nothing
  changes on the site until Chris publishes it in Studio.

  The legacy fields (Webflow-import text and picture grids, shown nowhere on
  the site) are NOT touched here: about 70 documents carry them, mostly
  empty, and clearing them would rewrite every one for no visible change.
  They are hidden from Studio for good in the schema instead (LEGACY_FIELDS).
*/
export const LEGACY_FIELDS = ['body', 'servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid']
const SYSTEM = new Set(['_id', '_rev', '_createdAt', '_updatedAt', '_originalId', '_system'])

let n = 0
const key = (base) => `${base}${(n++).toString(36)}`
const hasImage = (img) => Boolean(img?.asset?._ref)
const imageItem = (img, base) => ({_type: 'mediaImage', _key: key(base), image: img})
const row = (block, items, extra = {}) =>
  items.length === 0
    ? null
    : {_type: 'mediaRowSection', _key: block._key, items, ...(block.label ? {label: block.label} : {}), ...extra}
const span = (text) => ({_type: 'span', _key: key('s'), text, marks: []})
const para = (text, style = 'normal') => ({_type: 'block', _key: key('b'), style, markDefs: [], children: [span(text)]})

/** One page-builder block in; a media row (or the block unchanged, or null if empty) out. */
export function convertBlock(block) {
  const k = block?._key ?? 'x'
  switch (block?._type) {
    case 'twoUpSection':
      return row(block, [block.imageLeft, block.imageRight].filter(hasImage).map((img) => imageItem(img, k)), {rowLayout: 'shape'})
    case 'threeUpSection':
      return row(block, [block.imageOne, block.imageTwo, block.imageThree].filter(hasImage).map((img) => imageItem(img, k)), {rowLayout: 'shape'})
    case 'fullImageSection':
      return row(block, hasImage(block.image) ? [imageItem(block.image, k)] : [], {rowLayout: 'shape'})
    case 'videoSection': {
      const {_type, _key, label, ...video} = block
      const playable = video.url || video.videoSrc || video.videoFile || video.videoWebm
      return row(block, playable ? [{_type: 'mediaVideo', _key: key(k), ...video}] : [], {rowLayout: 'shape'})
    }
    case 'imageTextSection': {
      const words = [
        ...(block.heading ? [para(block.heading, 'h3')] : []),
        ...String(block.text ?? '')
          .split(/\n\s*\n/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => para(t)),
      ]
      const text = words.length ? [{_type: 'mediaTextItem', _key: key(k), body: words}] : []
      const picture = hasImage(block.image) ? [imageItem(block.image, k)] : []
      const items = block.imagePosition === 'Right' ? [...text, ...picture] : [...picture, ...text]
      return row(block, items, {rowLayout: 'fit'})
    }
    default:
      return block
  }
}

/** A document in; {draft, changes} out. draft is null when nothing needs changing. */
export function convertDocument(doc) {
  const changes = []
  const draft = {}
  for (const [k, v] of Object.entries(doc)) if (!SYSTEM.has(k)) draft[k] = v
  draft._id = `drafts.${doc._id.replace(/^drafts\./, '')}`
  for (const field of ['sections', 'body']) {
    if (!Array.isArray(doc[field])) continue
    if (field === 'body' && doc._type === 'caseStudy') continue // a project's body is the legacy field, left alone
    let touched = 0
    const next = doc[field]
      .map((b) => {
        const out = convertBlock(b)
        if (out !== b) touched++
        return out
      })
      .filter(Boolean)
    if (touched) {
      draft[field] = next
      changes.push(`${field}: ${touched} retired block(s) to media rows`)
    }
  }
  return {draft: changes.length ? draft : null, changes}
}
