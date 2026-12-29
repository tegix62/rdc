/*
  Test-only builders of layouts, for tests of code that is still live (the dealer, postCells, the save format).
  They make the same layouts the removed Layouts tool made, so those checks keep their inputs.
  `L` is the test's bundle of the layout code.
*/

/** `count` layouts dealt from consecutive seeds on Gerstner. */
export const dealWall = (L, measure, baseSeed, count, inventory = {head: 1, text: 2, image: 4, video: 0, sketches: 0}) =>
  Array.from({length: count}, (_, i) => L.deal({lattice: L.LATTICES.mobile, inventory, seed: baseSeed + i, loose: 0, amount: 'some', measure}))

/** A layout dealt again from a new seed, with every locked box held where it is. */
export const reroll = (L, l, measure, seed) => L.deal({
  lattice: L.layoutLattice(l), inventory: l.inventory, seed, loose: l.loose, amount: l.amount, measure,
  fixed: l.boxes.filter((b) => b.locked), headerFloor: l.headerUnits,
})

/** A layout as the body of a blog post: one placeholder block per piece, in reading order, the head skipped. */
export function postBody(L, layout) {
  let n = 0
  const key = () => `lay${(n++).toString(36)}`
  const out = []
  let prevText = false
  for (const b of L.placedBoxes(layout).boxes) {
    if (b.kind === 'text' && prevText) out.push({_type: 'boxBreak', _key: key()})
    if (b.kind === 'text') out.push({_type: 'block', _key: key(), style: 'normal', markDefs: [], children: [{_type: 'span', _key: key(), text: 'Text', marks: []}]})
    else if (b.kind === 'image' || b.kind === 'video') out.push({_type: 'image', _key: key()})
    prevText = b.kind === 'text'
  }
  return out
}

/** Layouts dealt from a post's own counts; each is re-dealt (up to 12 seeds) until everything visible lands in a box. */
export function dealForPost(L, {body, lattice, measure, baseSeed, count = 4}) {
  const own = L.postInventory(body)
  const seen = (p) => (p?.items ?? []).some((i) => i?._type !== 'block' || (Array.isArray(i.children) && i.children.some((c) => typeof c?.text === 'string' && c.text.trim())))
  return Array.from({length: count}, (_, slot) => {
    let last
    for (let t = 0; t < 12; t++) {
      const seed = baseSeed + slot * 12 + t
      const layout = {...L.deal({lattice, inventory: own.inventory, seed, loose: 0, amount: own.amount, measure}), forPost: {...own.inventory}}
      last = {layout, seed, fits: L.postCells(layout, body).rest.every((p) => !seen(p))}
      if (last.fits) break
    }
    return last
  })
}
