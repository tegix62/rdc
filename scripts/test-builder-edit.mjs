/*
  Pages builder, Task 3: editing a page's sections as pure functions (src/lib/builder/edit.ts).
  Each takes sections and returns a new array; the input is never changed. Every result must be something the schema
  can hold: known types, only fields the type has, a unique key on everything, never more than 4 items in a row.
  Usage: node scripts/test-builder-edit.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {loadSchemaTypes} from './lib/load-schema.mjs'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'builder')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'edit.mjs')
await build({stdin: {contents: `export * from './src/lib/builder/edit.ts'; export {PAGE_BLOCK_TYPES, ADD_CHOICES} from './src/lib/blocks.ts'`, resolveDir: root, loader: 'ts'}, outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error'})
const E = await import(outfile)

const types = await loadSchemaTypes(root)
const byName = new Map(types.map((t) => [t.name, t]))
const fieldNames = (t) => new Set((byName.get(t)?.fields ?? []).map((f) => f.name))
const itemTypes = new Map()
for (const m of byName.get('mediaRowSection').fields.find((f) => f.name === 'items').of) itemTypes.set(m.type, m)

/* Everything the schema can say about a result. Returns a list of problems. */
function problems(sections) {
  const out = []
  const keys = new Set()
  const key = (o, where) => { if (!o?._key) out.push(`${where}: no _key`); else if (keys.has(o._key)) out.push(`${where}: duplicate key ${o._key}`); keys.add(o._key) }
  for (const s of sections) {
    key(s, s._type)
    if (!E.PAGE_BLOCK_TYPES.includes(s._type)) out.push(`unknown section type ${s._type}`)
    const known = fieldNames(s._type)
    for (const k of Object.keys(s)) if (!['_type', '_key'].includes(k) && !known.has(k)) out.push(`${s._type} has no field ${k}`)
    if (s._type === 'mediaRowSection') {
      if ((s.items ?? []).length > 4) out.push('a row holds more than 4 items')
      if ((s.items ?? []).length === 0) out.push('an empty row was left')
      for (const it of s.items ?? []) {
        key(it, 'item')
        if (!itemTypes.has(it._type)) out.push(`unknown item type ${it._type}`)
        const f = new Set(((byName.get(it._type) ?? itemTypes.get(it._type))?.fields ?? []).map((x) => x.name))
        for (const k of Object.keys(it)) if (!['_type', '_key'].includes(k) && !f.has(k)) out.push(`${it._type} has no field ${k}`)
      }
    }
  }
  return out
}
const clean = (name, sections) => { const p = problems(sections); check(`${name}: the result fits the schema`, p.length === 0, p.join('; ')) }
const frozen = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(frozen); Object.freeze(o) } return o }

const blk = (k, text, marks = []) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text, marks}]})
const pic = (k) => ({_type: 'mediaImage', _key: k})
const row = (k, n, extra = {}) => ({_type: 'mediaRowSection', _key: k, items: Array.from({length: n}, (_, i) => pic(`${k}i${i}`)), ...extra})
const base = () => frozen([
  {_type: 'textSection', _key: 'tx', body: [blk('p1', 'First'), blk('p2', 'Bold words', ['strong'])]},
  row('r1', 2), row('r4', 4), {_type: 'statCalloutSection', _key: 'st'},
])
const keysOf = (s) => s.map((x) => x._key).join()

// placeRow
{
  const s = base()
  const a = E.placeRow(s, 1, 'image')
  check('placeRow image: a one-picture row at that index', a.length === 5 && a[1]._type === 'mediaRowSection' && a[1].items.length === 1 && a[1].items[0]._type === 'mediaImage')
  clean('placeRow image', a)
  const v = E.placeRow(s, 0, 'video')
  check('placeRow video: a row holding one video', v[0].items[0]._type === 'mediaVideo'); clean('placeRow video', v)
  const t = E.placeRow(s, 4, 'text')
  check('placeRow text at the end: a text section', t[4]._type === 'textSection' && t.length === 5); clean('placeRow text', t)
  for (const ty of E.PAGE_BLOCK_TYPES.filter((x) => !['mediaRowSection', 'textSection'].includes(x))) {
    const b = E.placeRow(s, 2, ty)
    check(`placeRow ${ty}: an empty block of that type`, b[2]._type === ty && b.length === 5)
  }
  for (const c of E.ADD_CHOICES) check(`placeRow ${c.id}: the block the page builder adds`, E.placeRow(s, 0, c.id)[0]._type === c.type)
  check('placeRow: an index past the end goes last', E.placeRow(s, 99, 'image').length === 5 && E.placeRow(s, 99, 'image')[4]._type === 'mediaRowSection')
  check('placeRow: the input is not changed', keysOf(s) === 'tx,r1,r4,st')
}
// addToRow
{
  const s = base()
  const a = E.addToRow(s, 'r1', 'end')
  check('addToRow end: an empty picture at the end', a[1].items.length === 3 && a[1].items[2]._type === 'mediaImage' && !a[1].items[2].image); clean('addToRow end', a)
  const b = E.addToRow(s, 'r1', 'start')
  check('addToRow start: an empty picture at the start', b[1].items.length === 3 && b[1].items[0].image === undefined && b[1].items[1]._key === 'r1i0')
  check('addToRow: the fifth is refused (same array back)', E.addToRow(s, 'r4', 'end') === s)
  check('addToRow: not a row, nothing happens', E.addToRow(s, 'tx', 'end') === s)
}
// removeItem
{
  const s = base()
  const a = E.removeItem(s, 'r1', 'r1i0')
  check('removeItem: one item leaves, the row stays', a[1].items.length === 1 && a[1].items[0]._key === 'r1i1'); clean('removeItem', a)
  const b = E.removeItem(a, 'r1', 'r1i1')
  check('removeItem: a row left empty goes', !b.some((x) => x._key === 'r1') && b.length === 3)
  check('removeItem without an item: the whole row goes', !E.removeItem(s, 'r4').some((x) => x._key === 'r4'))
  check('removeItem without an item: a block goes', !E.removeItem(s, 'st').some((x) => x._key === 'st'))
  check('removeItem: unknown key changes nothing', E.removeItem(s, 'zzz') === s)
}
// setRow
{
  const s = base()
  const a = E.setRow(s, 'r1', 'edgeToEdge', true)
  check('setRow edgeToEdge', a[1].edgeToEdge === true && s[1].edgeToEdge === undefined); clean('setRow edge', a)
  const b = E.setRow(s, 'r1', 'panel', 'dark')
  check('setRow panel', b[1].panel === 'dark'); clean('setRow panel', b)
  check('setRow: not a media row, nothing happens', E.setRow(s, 'st', 'panel', 'dark') === s)
}
// moveRow
{
  const s = base()
  check('moveRow down', keysOf(E.moveRow(s, 'tx', 2)) === 'r1,r4,tx,st')
  check('moveRow up', keysOf(E.moveRow(s, 'st', 0)) === 'st,tx,r1,r4')
  check('moveRow: past the end goes last', keysOf(E.moveRow(s, 'tx', 99)) === 'r1,r4,st,tx')
  check('moveRow: to where it is changes nothing', E.moveRow(s, 'r1', 1) === s)
}
// moveItem
{
  const s = base()
  const a = E.moveItem(s, 'r1', 'r1i0', 'r4', 0)
  check('moveItem into a full row (4): a new row right below it', a.length === 5 && keysOf(a).startsWith('tx,r1,r4,') && a[3]._type === 'mediaRowSection' && a[3].items.length === 1 && a[3].items[0]._key === 'r1i0' && a[2].items.length === 4 && a[1].items.length === 1)
  clean('moveItem into a full row', a)
  const b = E.moveItem(s, 'r4', 'r4i3', 'r1', 1)
  check('moveItem into a row with room: it joins at that index', b.find((x) => x._key === 'r1').items.map((i) => i._key).join() === 'r1i0,r4i3,r1i1' && b.find((x) => x._key === 'r4').items.length === 3)
  clean('moveItem joins', b)
  const c = E.moveItem(frozen([row('a', 1), row('b', 1)]), 'a', 'ai0', 'b', 1)
  check('moveItem: a row left empty goes', keysOf(c) === 'b' && c[0].items.length === 2)
  const d = E.moveItem(s, 'r1', 'r1i0', 'r1', 1)
  check('moveItem inside its own row reorders it', d[1].items.map((i) => i._key).join() === 'r1i1,r1i0' && d[1].items.length === 2)
  const e = E.moveItem(s, 'r1', 'r1i0', 'tx', 0)
  check('moveItem onto a text section: a new row right below it', e[1]._type === 'mediaRowSection' && e[1].items[0]._key === 'r1i0' && e[2]._key === 'r1')
  check('moveItem: never more than 4 in any row', [a, b, c, d, e].every((r) => r.every((x) => x._type !== 'mediaRowSection' || x.items.length <= 4)))
}
// moveItemToNewRow
{
  const s = base()
  const a = E.moveItemToNewRow(s, 'r1', 'r1i0', 0)
  check('moveItemToNewRow: the picture becomes a row of its own at that index', a.length === 5 && a[0]._type === 'mediaRowSection' && a[0].items.length === 1 && a[0].items[0]._key === 'r1i0' && a[2].items.length === 1)
  clean('moveItemToNewRow', a)
  const b = E.moveItemToNewRow(frozen([row('a', 1), row('b', 1)]), 'a', 'ai0', 99)
  check('moveItemToNewRow: a row it leaves empty goes, and the index counts what is left', keysOf(b).split(',').length === 2 && b[0]._key === 'b' && b[1].items[0]._key === 'ai0')
  check('moveItemToNewRow: unknown item changes nothing', E.moveItemToNewRow(s, 'r1', 'zzz', 0) === s)
}
// setText
{
  const s = base()
  const a = E.setText(s, 'tx', null, 'p1', 'Changed')
  check('setText: a plain paragraph takes the words', a[0].body[0].children[0].text === 'Changed' && s[0].body[0].children[0].text === 'First')
  const b = E.setText(s, 'tx', null, 'p2', 'Flat')
  check('setText: a paragraph with a mark is not typed in place (same array back)', b === s)
  const withItem = frozen([{_type: 'mediaRowSection', _key: 'rt', items: [{_type: 'mediaTextItem', _key: 'ti', body: [blk('q1', 'Caption'), blk('q2', 'Em', ['em'])]}]}])
  const c = E.setText(withItem, 'rt', 'ti', 'q1', 'New caption')
  check('setText: a paragraph in a text item of a row', c[0].items[0].body[0].children[0].text === 'New caption'); clean('setText item', c)
  check('setText: a marked paragraph in a text item is left alone', E.setText(withItem, 'rt', 'ti', 'q2', 'x') === withItem)
  check('setText: unknown paragraph, nothing happens', E.setText(s, 'tx', null, 'nope', 'x') === s)
  const link = frozen([{_type: 'textSection', _key: 'tl', body: [{_type: 'block', _key: 'l1', style: 'normal', markDefs: [{_key: 'm1', _type: 'link', href: 'https://x.y'}], children: [{_type: 'span', _key: 'l1s', text: 'a link', marks: ['m1']}]}]}])
  check('setText: a link is never flattened', E.setText(link, 'tl', null, 'l1', 'x') === link)
}
// setImage
{
  const s = base()
  const a = E.setImage(s, 'r1', 'r1i0', 'image-abc123-800x600-jpg')
  check('setImage: the item holds a reference to the asset', a[1].items[0].image?.asset?._ref === 'image-abc123-800x600-jpg' && a[1].items[0].image?._type === 'image' && s[1].items[0].image === undefined); clean('setImage', a)
  check('setImage: unknown item, nothing happens', E.setImage(s, 'r1', 'zzz', 'image-a-1x1-jpg') === s)
}
done()
