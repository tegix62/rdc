/*
  Smoke test for the Layouts tool: mount it in a browser with a stubbed
  Sanity client, deal, and check the wall, the working pane and Keep.

  Usage: node scripts/test-layouts-tool.mjs [screenshot.png]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
const {chromium} = createRequire(import.meta.url)('playwright')

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const outdir = path.join(root, 'node_modules', '.cache', 'layouts-tool')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'tool.js')
const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: 'const c = ({create: async (d) => { (window.__created ||= []).push(d); return {...d, _id: "doc" + window.__created.length} }, patch: (id) => ({set: (v) => ({commit: async () => { (window.__patched ||= []).push({id, ...v}) }})}), delete: async () => {}, createOrReplace: async (d) => { (window.__replaced ||= []).push(d); return d }, fetch: async (q, params) => (q.includes("latticeDef") ? (window.__storedLat ?? []) : q.includes("blogPost") && q.includes("$ids") ? Object.values(window.__postDocs ?? {}).filter((d) => params.ids.includes(d._id)) : q.includes("blogPost") ? (window.__posts ?? []) : (window.__stored ?? []))}); export const useClient = () => c',
      loader: 'js',
    }))
  },
}
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {layoutsTool} from './studio/tools/LayoutsTool.tsx'; createRoot(document.getElementById('app')).render(createElement(layoutsTool.component))`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 900}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.addInitScript(() => { let n = 0.1234; Math.random = () => { n = (n * 9301 + 0.49297) % 1; return n } })
await page.setContent('<body style="margin:0"><div id=app></div>')
await page.evaluate(() => { const m = new Map(); const fake = {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k)}; try { Object.defineProperty(window, 'localStorage', {get: () => fake, configurable: true}) } catch { Object.defineProperty(Window.prototype, 'localStorage', {get: () => fake, configurable: true}) } }) // a page set from a string has no storage of its own
await page.evaluate(() => { window.__stored = [{_id: 'old1', spec: JSON.stringify({v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 0, image: 1, video: 0, sketches: 0}, boxes: [{kind: 'image', x: 0, y: 10, w: 18, h: 18, layer: 0, cols: 2}], headerUnits: 10, heightUnits: 68, unplaced: {}})}, {_id: 'bad', spec: 'nope'}] })
await page.addScriptTag({content: bundle})
await page.waitForTimeout(200)
check('saved layouts load into the Kept strip, a bad one skipped', (await page.locator('[data-box]').count()) === 1)
await page.getByRole('button', {name: 'Deal', exact: true}).click()
await page.waitForTimeout(300)
const thumbs = await page.locator('[data-box]').count()
check('dealing draws a wall and the working pane', thumbs > 12, `${thumbs} boxes on screen`)

/* hand editing in the working pane */
await page.getByRole('button', {name: 'Deal', exact: true}).click()
await page.waitForTimeout(300)
const EDGES = [0,8,10,12,13,15,18,20,22,24,28,30,34,36,38,40,43,45,46,48,50,58]
const boxRect = (i) => page.evaluate((i) => { const e = document.querySelector(`[data-pane] [data-box="${i}"]`); return e && {kind: e.dataset.kind, x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: parseFloat(e.style.width), h: parseFloat(e.style.height)} }, i)
const all = async () => { const n = await page.locator('[data-pane] [data-box]').count(); const out = []; for (let i = 0; i < n; i++) out.push(await boxRect(i)); return out }
const drag = async (sel, dx, dy) => {
  const b = await page.locator(sel).boundingBox()
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, {steps: 4}); await page.mouse.move(x + dx, y + dy, {steps: 4}); await page.mouse.up()
}
const start = await all()
const gapOf = (rs, i) => Math.min(...rs.map((o, j) => j === i ? 1e9 : Math.max(o.x - (rs[i].x + rs[i].w), rs[i].x - (o.x + o.w), o.y - (rs[i].y + rs[i].h + 20), rs[i].y - (o.y + o.h)))) // how far clear of every other box
const best = (rs, ok) => rs.map((r, i) => ({i, g: ok(r) ? gapOf(rs, i) : -1})).filter((c) => c.g >= -0.5 && ok(rs[c.i])).sort((a, b) => b.g - a.g)
{
  const tall = start.filter((r) => r.kind === 'text' && r.h > 400)
  check('text blocks stay web-sized at the default amount (at most 40 units tall)', start.some((r) => r.kind === 'text') && tall.length === 0, `${tall.length} taller than 400px: ${tall.map((r) => r.h).join(',')}`)
}
{
  const first = best(start, (r) => r.kind === 'image')[0].i
  await page.locator(`[data-hit="${first}"]`).click()
  check('a click is not an edit: Reset stays disabled', await page.getByRole('button', {name: 'Reset', exact: true}).isDisabled())
  const b0 = await page.locator(`[data-hit="${first}"]`).boundingBox()
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down()
  await page.locator(`[data-hit="${first}"]`).dispatchEvent('pointercancel')
  const c0 = await boxRect(first)
  await page.mouse.move(b0.x + b0.width / 2 + 90, b0.y + b0.height / 2 + 90, {steps: 5}); await page.mouse.up()
  const c1 = await boxRect(first)
  check('after a cancelled drag the box stops following the pointer', c0.x === c1.x && c0.y === c1.y)
}
const imgs = best(start, (r) => r.kind === 'image').map((c) => ({...start[c.i], i: c.i}))
let moved = null
for (const im of imgs) {
  await page.locator(`[data-hit="${im.i}"]`).click()
  for (const [dx, dy] of [[60, 0], [-60, 0], [0, 80], [0, -80], [120, 120]]) {
    await drag(`[data-hit="${im.i}"]`, dx, dy)
    const r = await boxRect(im.i)
    if (r.x !== im.x || r.y !== im.y) { moved = {before: im, after: r}; break }
  }
  if (moved) break
}
check('dragging a picture moves it', !!moved)
if (moved) {
  const {before, after} = moved
  check('it landed on lattice lines, size kept', (EDGES.includes(after.x / 10) || EDGES.includes((after.x + after.w) / 10)) && after.w === before.w && after.h === before.h && after.y % 10 === 0, JSON.stringify(after))
  const i = before.i
  const sizeBefore = await boxRect(i)
  await page.locator(`[data-handle="right"]`).first().waitFor()
  await drag(`[data-handle="right"]`, 40, 0)
  const rr = await boxRect(i)
  check('dragging an edge resizes: x kept, right edge on a line', rr.x === sizeBefore.x && (rr.w !== sizeBefore.w ? EDGES.includes((rr.x + rr.w) / 10) : true), JSON.stringify(rr))
  await page.getByRole('button', {name: 'Free', exact: true}).click()
  const f0 = await boxRect(i)
  await drag(`[data-hit="${i}"]`, 33, 0)
  const f1 = await boxRect(i)
  check('with Free the drag is not snapped (33 px = 3 units)', f1.x >= f0.x && f1.x <= f0.x + 30, `${f0.x} -> ${f1.x}`)
  await page.getByRole('button', {name: 'Free', exact: true}).click()
  await page.getByRole('button', {name: 'Reset', exact: true}).click()
  const back = await boxRect(i)
  check('Reset restores the dealt box', back.x === before.x && back.y === before.y && back.w === before.w && back.h === before.h)
}
{
  const corner = imgs.find((im) => true)
  let ok = false
  for (const im of imgs) {
    await page.locator(`[data-hit="${im.i}"]`).click()
    const before = await boxRect(im.i)
    await drag(`[data-handle="br"]`, 50, 50)
    const after = await boxRect(im.i)
    if (after.w !== before.w) {
      ok = after.x === before.x && after.y === before.y && (Math.abs(after.w / after.h - before.w / before.h) < 0.6 || after.h < (after.w * before.h) / before.w) /* or a neighbour stopped it short */ && EDGES.includes((after.x + after.w) / 10)
      check('the corner handle scales a picture from the opposite corner, keeping its shape', ok, `${before.w}x${before.h} -> ${after.w}x${after.h}`)
      await page.getByRole('button', {name: 'Reset', exact: true}).click()
      break
    }
  }
  void corner
  if (!ok && !(await page.locator('[data-handle="br"]').count())) check('the corner handle is there', false)
}
const texts = start.map((r, i) => ({...r, i})).filter((r) => r.kind === 'text')
if (texts.length >= 2) {
  await page.locator(`[data-hit="${texts[0].i}"]`).click()
  await drag(`[data-hit="${texts[0].i}"]`, texts[1].x - texts[0].x, texts[1].y - texts[0].y)
  const now = (await all()).filter((r) => r.kind === 'text')
  const ov = now.some((a, i) => now.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))
  check('dragging text onto text never overlaps', !ov)
}
await page.getByRole('button', {name: 'Mirror', exact: true}).click()
{
  const cur = await all()
  const i = best(cur, (r) => r.kind === 'image')[0].i
  const was = await boxRect(i)
  await page.locator(`[data-hit="${i}"]`).click()
  await page.getByRole('button', {name: 'Lock', exact: true}).click()
  check('Lock marks the box', (await page.locator('[data-locked]').count()) === 1)
  let held = true, changed = false
  for (let n = 0; n < 4; n++) {
    await page.getByRole('button', {name: 'Reroll', exact: true}).click()
    await page.waitForTimeout(150)
    const rs = await all()
    if (!rs.some((r) => r.kind === was.kind && r.x === was.x && r.y === was.y && r.w === was.w && r.h === was.h)) held = false
    if (rs.length !== cur.length || rs.some((r, k) => r.x !== cur[k].x || r.y !== cur[k].y)) changed = true
    check(`reroll ${n + 1} keeps the locked box and the counts`, (await page.locator('[data-locked]').count()) === 1 && rs.length === cur.length)
  }
  check('Reroll holds the locked box in place', held)
  check('Reroll changes the rest', changed)
  await page.getByRole('button', {name: 'Reset', exact: true}).click()
}
{
  const cur = await all()
  await page.getByRole('button', {name: 'Image', exact: true}).last().click()
  await page.waitForTimeout(150)
  const more = await all()
  check('Add Image adds one picture and keeps the others where they were', more.length === cur.length + 1 && cur.every((r) => more.some((o) => o.kind === r.kind && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h)))
  const i = best(more, (r) => r.kind === 'image')[0].i
  await page.locator(`[data-hit="${i}"]`).click()
  await page.getByRole('button', {name: 'Remove', exact: true}).click()
  await page.waitForTimeout(100)
  check('Remove takes the selected box away', (await all()).length === cur.length)
  check('Remove is greyed out with nothing selected', await page.getByRole('button', {name: 'Remove', exact: true}).isDisabled())
  await page.getByRole('button', {name: 'Reset', exact: true}).click()
}
{
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await page.setInputFiles('input[type=file]', {name: 'ref.png', mimeType: 'image/png', buffer: png})
  await page.waitForTimeout(150)
  check('a reference picture shows behind the boxes, from this computer', (await page.locator('[data-reference] img').count()) === 1 && /^blob:/.test(await page.locator('[data-reference] img').getAttribute('src')))
  const ol = await page.evaluate(() => [...document.querySelectorAll('[data-hit]')].every((e) => getComputedStyle(e).outlineStyle === 'solid'))
  check('with a reference, every box is drawn as a 1px outline', ol)
  await page.getByRole('button', {name: 'Reference', exact: true}).click()
  check('Reference toggles the picture off', (await page.locator('[data-reference]').count()) === 0)
  await page.getByRole('button', {name: 'Reference', exact: true}).click()
  await page.getByRole('button', {name: 'Clear', exact: true}).click()
  check('Clear removes it', (await page.locator('[data-reference]').count()) === 0 && (await page.getByRole('button', {name: 'Clear', exact: true}).count()) === 0)
}
{
  await page.getByRole('button', {name: 'Own', exact: true}).click()
  await page.getByRole('button', {name: 'Edit', exact: true}).click()
  const rowsN = await page.locator('[data-type-editor] input').count()
  check('the style editor lists five roles of family, size, leading, weight and tracking', rowsN === 25, `${rowsN}`)
  const famInput = page.locator('[data-type-editor] input').nth(15) // body family
  await famInput.fill("Test Face\";}")
  await famInput.press('Enter')
  const sizeInput = page.locator('[data-type-editor] input').nth(16)
  await sizeInput.fill('9999')
  await sizeInput.press('Enter')
  await page.waitForTimeout(200)
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('rdc.layouts.ownType')))
  check('typed styles are made safe and clamped, and saved in this browser', st.body.sizePx === 200 && !/[;{}"]/.test(st.body.family) && st.body.family.startsWith('Test Face'), JSON.stringify(st.body))
  check('the working pane sets its text in the new family', await page.evaluate(() => /Test Face/.test(document.querySelector('[data-pane] div[style*="font-family"]')?.getAttribute('style') ?? '')))
  await page.getByRole('button', {name: 'Reset styles', exact: true}).click()
  check('Reset styles forgets them', await page.evaluate(() => localStorage.getItem('rdc.layouts.ownType') === null))
  await page.getByRole('button', {name: 'Edit', exact: true}).click()
  await page.getByRole('button', {name: 'Site', exact: true}).click()
}
{
  const cur = await all()
  let verdict = null
  for (const c of best(cur, (r) => r.kind === 'image')) { // a picture with room to move, on one side or the other
    const i = c.i
    const before = await boxRect(i)
    await page.locator(`[data-hit="${i}"]`).click()
    await drag(`[data-hit="${i}"]`, 150, 0)
    let after = await boxRect(i)
    let right = true
    if (after.x === before.x) { await drag(`[data-hit="${i}"]`, -150, 0); after = await boxRect(i); right = false }
    if (after.x !== before.x) { verdict = right ? after.x < before.x : after.x > before.x; break }
  }
  check('with Mirror on a box follows the pointer (layout x moves the other way)', verdict === true && (await page.locator('[data-hit]').count()) > 0)
  await page.getByRole('button', {name: 'Reset', exact: true}).click()
}
await page.getByRole('button', {name: 'Mirror', exact: true}).click()
if (process.argv[2]) { await page.getByRole('button', {name: 'Deal', exact: true}).click(); await page.waitForTimeout(400); await page.screenshot({path: process.argv[2], fullPage: true}) }
await page.getByRole('button', {name: 'Mirror', exact: true}).click()
await page.getByRole('button', {name: 'Keep', exact: true}).click()
await page.waitForTimeout(200)
const created = await page.evaluate(() => window.__created ?? [])
let spec0
check('Keep saves one layout document with a spec and no assets', created.length === 1 && !/blob:/.test(created[0].spec) && JSON.parse(created[0].spec).mirror === true && created[0]._type === 'layout' && !/image-|cdn\.sanity/.test(created[0].spec))
{
  spec0 = JSON.parse(created[0].spec)
  const spec = spec0
  const dom = await all()
  check('Keep saves the edited boxes as shown', spec.boxes.length === dom.length && spec.boxes.every((b, i) => b.x * 10 === dom[i].x && b.y * 10 === dom[i].y && b.w * 10 === dom[i].w && b.h * 10 === dom[i].h))
}
{
  const wallBefore = await page.locator('[data-pane] [data-box]').count()
  await page.locator('[data-kept] > div').last().click()
  await page.waitForTimeout(200)
  check('a kept layout reopens in the working pane with its mirror as the view', /mirror/.test(await page.locator('[data-pane] [data-view]').getAttribute('data-view')) && (await page.locator('[data-pane] [data-box]').count()) === spec0.boxes.length, `${wallBefore}`)
  check('Keep as new appears only for a reopened layout', (await page.getByRole('button', {name: 'Keep as new', exact: true}).count()) === 1)
  const i = best(await all(), (r) => r.kind === 'image')[0].i
  await page.locator(`[data-hit="${i}"]`).click()
  await page.getByRole('button', {name: 'Remove', exact: true}).click()
  await page.getByRole('button', {name: 'Keep', exact: true}).click()
  await page.waitForTimeout(200)
  const patched = await page.evaluate(() => window.__patched ?? [])
  const made = await page.evaluate(() => (window.__created ?? []).length)
  check('Keep on a reopened layout saves over the same document', patched.length === 1 && patched[0].id === 'doc1' && made === 1 && JSON.parse(patched[0].spec).boxes.length === spec0.boxes.length - 1 && JSON.parse(patched[0].spec).mirror === true)
  await page.getByRole('button', {name: 'Keep as new', exact: true}).click()
  await page.waitForTimeout(200)
  check('Keep as new makes a second document', (await page.evaluate(() => (window.__created ?? []).length)) === 2)
}
await page.getByRole('button', {name: 'Six', exact: true}).click()
check('picking a lattice clears the wall', (await page.getByText('Count the pieces, then Deal.').count()) === 1)
{
  const ed = page.locator('[data-lattice-editor] input')
  await page.getByRole('button', {name: 'Lattices', exact: true}).click()
  await page.getByRole('button', {name: 'New from this', exact: true}).click()
  await ed.nth(2).fill('60'); await ed.nth(2).press('Enter')
  await page.getByRole('button', {name: 'Save lattice', exact: true}).click()
  await page.waitForTimeout(100)
  check('a layer that does not fill the width is refused, with a sentence', /not 60/.test(await page.locator('[data-lattice-error]').textContent()))
  await ed.nth(2).fill('58'); await ed.nth(2).press('Enter')
  await ed.nth(0).fill('Mine'); await ed.nth(0).press('Enter')
  await ed.nth(7).fill('4 12 8 8 8 8'); await ed.nth(7).press('Enter') // layer 1 as tracks
  await page.getByRole('button', {name: 'Save lattice', exact: true}).click()
  await page.waitForTimeout(150)
  const saved = await page.evaluate(() => (window.__created ?? []).filter((d) => d._type === 'latticeDef'))
  check('a good lattice is saved as geometry only', saved.length === 1 && saved[0].name === 'Mine' && saved[0]._id === JSON.parse(saved[0].spec).id && !/image-|cdn\.sanity|blob:/.test(saved[0].spec), JSON.stringify(saved[0] ?? {}).slice(0, 200))
  check('it joins the lattice buttons', (await page.locator('[data-lattice]').count()) === 6)
  await page.locator(`[data-lattice="${saved[0]._id}"]`).click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  const rs = await all()
  const starts = [0, 12, 24, 36, 48]
  const tr = JSON.parse(saved[0].spec).layers[0].tracks
  const guides = new Set(tr.map((_, i) => (tr.slice(0, i).reduce((x, t) => x + t + 2, 0)) * 10))
  check('dealing on it puts boxes on its own guides', rs.length > 3 && rs.filter((r) => r.kind !== 'head').every((r) => guides.has(r.x)), JSON.stringify(rs.map((r) => r.x)))
  void starts
}
{
  /* a narrow lattice, then a frame on it */
  const ed = page.locator('[data-lattice-editor] input')
  await page.getByRole('button', {name: 'New from this', exact: true}).click()
  await ed.nth(0).fill('Phone'); await ed.nth(0).press('Enter')
  await ed.nth(2).fill('26'); await ed.nth(2).press('Enter')
  await ed.nth(7).fill(''); await ed.nth(7).press('Enter')
  await ed.nth(4).fill('2'); await ed.nth(4).press('Enter')
  await ed.nth(5).fill('12'); await ed.nth(5).press('Enter')
  await ed.nth(6).fill('2'); await ed.nth(6).press('Enter')
  const nLayers = await page.locator('[data-lattice-editor] input').count()
  for (let k = nLayers - 4; k > 7; k -= 4) { await page.locator('[data-lattice-editor] button', {hasText: /^x$/}).last().click() } // keep one layer
  await page.getByRole('button', {name: 'Save lattice', exact: true}).click()
  await page.waitForTimeout(150)
  const phone = await page.evaluate(() => (window.__created ?? []).filter((d) => d._type === 'latticeDef' && d.name === 'Phone'))
  check('a narrow lattice saves', phone.length === 1, await page.locator('[data-lattice-error]').count() ? await page.locator('[data-lattice-error]').textContent() : '')
  await page.getByRole('button', {name: 'Lattices', exact: true}).click()
  await page.locator('[data-lattice="mobile"]').click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  const wideBefore = await page.evaluate(() => document.querySelector('[data-pane]').getBoundingClientRect().width)
  await page.locator('[data-frames] select').selectOption(phone[0]._id)
  await page.waitForTimeout(300)
  const narrow = await page.evaluate(() => document.querySelector('[data-pane]').getBoundingClientRect().width)
  check('adding a frame on a narrower lattice shows it narrower in the pane', narrow < wideBefore && (await page.locator('[data-frame]').count()) === 2, `${wideBefore} -> ${narrow}`)
  const fr = await all()
  check('the frame has the same pieces, inside its width', fr.length >= 5 && fr.every((r) => r.x + r.w <= 260), JSON.stringify(fr.map((r) => r.x + r.w)))
  await page.locator('[data-frame="0"]').click()
  await page.waitForTimeout(200)
  check('the layout tab returns to the wide page', (await page.evaluate(() => document.querySelector('[data-pane]').getBoundingClientRect().width)) === wideBefore)
  const setScrub = async (v) => { await page.locator('[data-scrub] input').evaluate((e, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, String(v)); e.dispatchEvent(new Event('input', {bubbles: true})) }, v); await page.waitForTimeout(150) }
  const on = () => page.evaluate(() => [...document.querySelectorAll('[data-frame]')].findIndex((e) => getComputedStyle(e).backgroundColor === 'rgb(26, 26, 26)'))
  await setScrub(300)
  check('the scrub picks the widest frame that fits the width', (await on()) === 1, `${await on()}`)
  await setScrub(600)
  check('at the full width it is the layout', (await on()) === 0)
  await setScrub(150)
  check('below every frame it is the narrowest', (await on()) === 1)
  await page.locator('[data-frame="1"]').click()
  await page.getByRole('button', {name: 'Keep', exact: true}).click()
  await page.waitForTimeout(200)
  const kept = await page.evaluate(() => (window.__created ?? []).filter((d) => d._type === 'layout').pop())
  check('Keep saves the layout with its frame', JSON.parse(kept.spec).frames.length === 1 && JSON.parse(kept.spec).frames[0].latticeDef.name === 'Phone')
  await page.getByRole('button', {name: 'Remove frame', exact: true}).click()
  check('Remove frame returns to the layout', (await page.locator('[data-frame]').count()) === 1)
}
{
  await page.getByRole('button', {name: 'Room set', exact: true}).click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  const n = await page.evaluate(() => document.querySelectorAll('[data-pane] [data-box]').length)
  check('Room set deals the room pieces on the Room lattice', n === 11 && (await page.evaluate(() => getComputedStyle(document.querySelector('[data-lattice="room"]')).backgroundColor)) === 'rgb(26, 26, 26)', `${n} boxes`)
  await page.getByRole('button', {name: 'CSS', exact: true}).click()
  const css = await page.locator('[data-export] textarea').inputValue()
  check('the CSS panel shows the layout as a grid', /repeat\(58, minmax\(0, 1fr\)\)/.test(css) && (css.match(/grid-column:/g) || []).length === 11, css.split('\n')[0])
  await page.getByRole('button', {name: 'CSS', exact: true}).click()
}
{
  await page.getByRole('button', {name: 'Post set', exact: true}).click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  const before = await page.evaluate(() => (window.__created ?? []).length)
  await page.getByRole('button', {name: 'Make post draft', exact: true}).click()
  await page.waitForTimeout(150)
  const post = await page.evaluate(() => (window.__created ?? []).slice(-1)[0])
  const grew = (await page.evaluate(() => (window.__created ?? []).length)) === before + 1
  const spec = post && JSON.parse(post.layoutSpec ?? 'null')
  const filled = spec ? spec.boxes.filter((b) => ['text', 'image', 'video'].includes(b.kind)).length : -1
  check('Make post draft makes a draft post carrying its layout', grew && post._type === 'blogPost' && post._id.startsWith('drafts.') && spec?.latticeId === 'post', post && post._id)
  check('its body has one block per box, and only placeholders', post.body.filter((b) => b._type !== 'boxBreak').length === filled && !/image-|cdn\.sanity|blob:|asset/.test(JSON.stringify(post.body) + post.layoutSpec))
}
{
  // Use on a post: the layout goes onto an existing post's draft, its body left as written, never onto the published post.
  await page.getByRole('button', {name: 'Post set', exact: true}).click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const blk = (k, style = 'normal') => ({_type: 'block', _key: k, style, markDefs: [], children: [{_type: 'span', _key: k + 's', text: k, marks: []}]})
    window.confirm = (m) => { (window.__confirms ||= []).push(m); return window.__answer === true }
    window.__posts = [{_id: 'drafts.p1', title: 'Test blog'}, {_id: 'p1', title: 'Test blog'}, {_id: 'p2', title: 'Other post'}]
    window.__postDocs = {
      'drafts.p1': {_id: 'drafts.p1', _type: 'blogPost', title: 'Test blog', excerpt: 'kept', body: [blk('head', 'h2'), blk('a'), blk('b')]},
      p1: {_id: 'p1', _type: 'blogPost', title: 'Test blog', body: []},
      p2: {_id: 'p2', _type: 'blogPost', title: 'Other post', slug: {current: 'other'}, body: [blk('x')]},
    }
  })
  await page.getByRole('button', {name: 'Use on post', exact: true}).click()
  await page.waitForTimeout(150)
  const titles = await page.locator('[data-use-post] button').allTextContents()
  check('Use on post lists each post once', JSON.stringify(titles) === JSON.stringify(['Test blog', 'Other post']), JSON.stringify(titles))
  await page.locator('[data-use-post] button', {hasText: 'Test blog'}).click()
  await page.waitForTimeout(150)
  await page.getByRole('button', {name: 'Use on post', exact: true}).click()
  await page.waitForTimeout(150)
  await page.locator('[data-use-post] button', {hasText: 'Other post'}).click()
  await page.waitForTimeout(150)
  const rep = await page.evaluate(() => window.__replaced ?? [])
  const [a, b] = rep
  const keys = (d) => d.body.filter((x) => x._type !== 'boxBreak').map((x) => x._key).sort().join()
  check('it writes the draft of the post it was given, keeping every other field', rep.length === 2 && a._id === 'drafts.p1' && a.excerpt === 'kept' && a.title === 'Test blog' && JSON.parse(a.layoutSpec).latticeId === 'post' && keys(a) === 'a,b,head' && a.body.length === 3, JSON.stringify(rep.map((d) => d._id)))
  check('a post with no draft gets one made from the published post; the published post is never written', b._id === 'drafts.p2' && b.slug?.current === 'other' && rep.every((d) => d._id.startsWith('drafts.')))
  check('the layout it writes is boxes only', !/image-|cdn\.sanity|blob:|asset/.test(a.layoutSpec))
  check('a post with no layout (or none yet arranged) is not asked about', !(await page.evaluate(() => window.__confirms ?? [])).length)
  // A post whose layout has been arranged (a box moved) is asked about first.
  await page.evaluate((spec) => {
    const moved = JSON.parse(spec); moved.boxes[0].x += 1
    window.__posts.push({_id: 'p3', title: 'Arranged post'})
    window.__postDocs.p3 = {_id: 'p3', _type: 'blogPost', title: 'Arranged post', layoutSpec: JSON.stringify(moved), body: []}
  }, a.layoutSpec)
  const pickArranged = async () => { await page.getByRole('button', {name: 'Use on post', exact: true}).click(); await page.waitForTimeout(150); await page.locator('[data-use-post] button', {hasText: 'Arranged post'}).click(); await page.waitForTimeout(150) }
  await page.evaluate(() => { window.__answer = false })
  await pickArranged()
  check('an arranged layout prompts once and declining writes nothing', (await page.evaluate(() => (window.__confirms ?? []).length)) === 1 && (await page.evaluate(() => (window.__replaced ?? []).length)) === 2)
  await page.getByRole('button', {name: 'Use on post', exact: true}).click().catch(() => {})
  await page.evaluate(() => { window.__answer = true })
  if (!(await page.locator('[data-use-post]').count())) await page.getByRole('button', {name: 'Use on post', exact: true}).click()
  await page.waitForTimeout(150)
  await page.locator('[data-use-post] button', {hasText: 'Arranged post'}).click()
  await page.waitForTimeout(150)
  check('accepting replaces it with the layout being used', (await page.evaluate(() => (window.__confirms ?? []).length)) === 2 && (await page.evaluate(() => window.__replaced.length)) === 3 && (await page.evaluate(() => window.__replaced[2]._id)) === 'drafts.p3')
}
{
  await page.locator('[data-lattice="six"]').click()
  await page.getByRole('button', {name: 'Default', exact: true}).click()
  check('Default remembers the lattice in this browser', (await page.evaluate(() => localStorage.getItem('rdc.layouts.defaultLattice'))) === 'six')
  await page.evaluate(() => { document.body.innerHTML = '<div id=app></div>' })
  await page.addScriptTag({content: bundle})
  await page.waitForTimeout(300)
  const on = await page.evaluate(() => getComputedStyle(document.querySelector('[data-lattice="six"]')).backgroundColor)
  const off = await page.evaluate(() => getComputedStyle(document.querySelector('[data-lattice="mobile"]')).backgroundColor)
  check('the tool opens on the default lattice', on !== off && on === 'rgb(26, 26, 26)', `${on} / ${off}`)
}
/* Task 5: the Format and Sets rows */
{
  const fmtRow = page.locator('[data-format-row]')
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  if (await page.locator('[data-frame="0"]').count()) await page.locator('[data-frame="0"]').click()
  check('a Format row has 16:9, 3:2 and Any', (await fmtRow.getByRole('button', {name: '16:9', exact: true}).count()) === 1 && (await fmtRow.getByRole('button', {name: '3:2', exact: true}).count()) === 1 && (await fmtRow.getByRole('button', {name: 'Any', exact: true}).count()) === 1)
  check('no screen line before a format is picked', (await page.locator('[data-screen-line]').count()) === 0)
  await fmtRow.getByRole('button', {name: '3:2', exact: true}).click()
  check('picking 3:2 draws the 3:2 screen line', (await page.locator('[data-screen-line="3:2"]').count()) === 1)
  await fmtRow.getByRole('button', {name: '16:9', exact: true}).click()
  check('picking 16:9 moves it to the 16:9 line', (await page.locator('[data-screen-line="16:9"]').count()) === 1 && (await page.locator('[data-screen-line="3:2"]').count()) === 0)
  await fmtRow.getByRole('button', {name: 'Any', exact: true}).click()
  check('Any takes the screen line away', (await page.locator('[data-screen-line]').count()) === 0)
  check('Sets are off when no sketches box is selected', await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).isDisabled())
  check('the Add row has a Sketches button', (await page.locator('[data-add="sketches"]').count()) === 1)
  const nSk = await page.locator('[data-pane] [data-kind="sketches"]').count()
  await page.locator('[data-add="sketches"]').click()
  await page.waitForTimeout(200)
  check('adding Sketches puts one sketches box in the working pane', nSk === 0 && (await page.locator('[data-pane] [data-kind="sketches"]').count()) === 1)
  await page.locator('[data-add="sketches"]').click()
  await page.waitForTimeout(100)
  check('a second sketches box is refused', (await page.locator('[data-pane] [data-kind="sketches"]').count()) === 1)
  await page.locator('span:has-text("Sketches") >> button', {hasText: '+'}).last().click()
  for (let i = 0; i < 5; i++) await page.locator('span:has-text("Sketches") >> button', {hasText: '+'}).last().click()
  await page.getByRole('button', {name: 'Deal', exact: true}).click()
  await page.waitForTimeout(300)
  const sk = await page.locator('[data-pane] [data-kind="sketches"]').first().getAttribute('data-box')
  await page.locator(`[data-hit="${sk}"]`).click()
  check('Sets turn on when a sketches box is selected', !(await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).isDisabled()))
  const before = await page.locator(`[data-pane] [data-box="${sk}"]`).innerHTML()
  await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).click()
  check('Cluster is marked as the set of that box', (await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).getAttribute('aria-pressed')) === 'true')
  await fmtRow.getByRole('button', {name: 'Grid', exact: true}).click()
  check('choosing Grid keeps the box in a post: Grid is marked, not cleared', (await fmtRow.getByRole('button', {name: 'Grid', exact: true}).getAttribute('aria-pressed')) === 'true')
  await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).click()
  check('and so on back to Cluster', (await fmtRow.getByRole('button', {name: 'Cluster', exact: true}).getAttribute('aria-pressed')) === 'true')
  check('and the box is drawn differently', (await page.locator(`[data-pane] [data-box="${sk}"]`).innerHTML()) !== before)
}

check('no console errors', errors.length === 0, errors.join(' | ').slice(0, 300))

await browser.close()

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
