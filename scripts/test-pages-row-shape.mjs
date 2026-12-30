/*
  PAGES: how a picture row shares its width, and the shape of its equal slots, chosen from the picked picture's buttons, on a
  page and on a post, on a computer and on a phone. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-row-shape.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-row-shape')
const {check, done: finish} = checker({detailOnOk: false})

const pic = (key, size) => ({_type: 'mediaImage', _key: key, image: {_type: 'image', asset: {_ref: `image-${key}abc-${size}-jpg`}}})
const rows = () => [
  {_type: 'mediaRowSection', _key: 'fr', items: [pic('one', '1200x800'), pic('two', '800x1200')]},
  {_type: 'mediaRowSection', _key: 'sq', rowLayout: 'fill', cellShape: '1 / 1', items: [pic('old', '1200x800')]},
]
const words = {_type: 'block', _key: 'a', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 'as', text: 'Words', marks: []}]}
const docs = () => ({
  pg1: {_id: 'pg1', _type: 'page', title: 'Rows', slug: {current: 'rows'}, sections: rows()},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [words, ...rows()]},
})

const browser = await chromium.launch()
const errors = []
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
for (const size of SIZES) for (const id of ['pg1', 'bp1']) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const name = `${size.name} ${id === 'bp1' ? 'post' : 'page'}`
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => { const [, w, h] = /-(\d+)x(\d+)\.jpg/.exec(r.request().url()); return r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"/>`}) })
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {} }, docs())
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 300) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await wait() }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap(`[data-page-entry="${id}"]`); await wait(600)
  const row = (k) => p.evaluate(([id, k]) => { const d = window.__docs[`drafts.${id}`] ?? window.__docs[id]; return (d.sections ?? d.body).find((s) => s._key === k) }, [id, k])
  const writes = () => p.evaluate(() => (window.__tx ?? []).length)
  const picture = (k) => (id === 'bp1' ? `[data-row-item="${k}"]` : `[data-item="${k}"]`)
  const shape = async () => { const b = await p.locator(picture('one')).first().boundingBox(); return b.width / b.height }
  const marked = (attr) => p.locator(`[data-row-shape] [${attr}][aria-pressed="true"]`).evaluateAll((es, a) => es.map((e) => e.getAttribute(a)).join(), attr)
  const shapes = () => p.locator('[data-row-shape] [data-shape]').evaluateAll((es) => es.map((e) => e.getAttribute('data-shape')).join('|'))

  await tap(picture('one'))
  check(`${name}: a picked picture has the row shape button`, (await p.locator('[data-bar-shape]:visible').count()) === 1)
  await tap('[data-bar-shape]')
  check(`${name}: the three ways are there, By shape marked, and no slot shapes`, (await p.locator('[data-row-shape] [data-layout]').count()) === 3 && (await marked('data-layout')) === 'shape' && (await shapes()) === '')
  const inside = () => p.locator('[data-row-shape]').evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })
  check(`${name}: the choices are on the screen`, await inside())
  check(`${name}: looking writes nothing`, (await writes()) === 0)
  await tap('[data-layout="fill"]')
  check(`${name}: Equal, cropped is saved, and the choices stay open`, (await row('fr')).rowLayout === 'fill' && (await p.locator('[data-row-shape]').count()) === 1, JSON.stringify(await row('fr')))
  check(`${name}: now the slot shapes, Auto marked`, (await shapes()) === 'auto|5 / 4|4 / 5|9 / 16' && (await marked('data-shape')) === 'auto', await shapes())
  check(`${name}: they are all on the screen`, await inside())
  await tap('[data-shape="4 / 5"]')
  check(`${name}: the slot shape is saved`, (await row('fr')).cellShape === '4 / 5', JSON.stringify(await row('fr')))
  /* a phone's page stacks a pair, each at its own shape, as the site does */
  const got = await shape(), want = phone && id === 'pg1' ? 1.5 : 0.8
  check(`${name}: and the pictures are drawn as the site draws them`, Math.abs(got - want) < 0.03, String(got))
  await p.keyboard.press('Escape'); await wait()
  check(`${name}: Escape closes the choices`, (await p.locator('[data-row-shape]').count()) === 0)
  await tap('[data-undo]')
  check(`${name}: Undo takes the slot shape back`, !(await row('fr')).cellShape || (await row('fr')).cellShape === 'auto', JSON.stringify(await row('fr')))

  await tap(picture('old'))
  if (!(await p.locator('[data-bar-shape]:visible').count())) await tap(picture('old'))
  await tap('[data-bar-shape]')
  check(`${name}: a row already set to another shape shows it, marked`, (await shapes()) === 'auto|5 / 4|1 / 1|4 / 5|9 / 16' && (await marked('data-shape')) === '1 / 1', await shapes())
  if (id === 'pg1') {
    const b = await p.locator('[data-item="old"]').boundingBox()
    check(`${name}: a picture on its own takes its row's slot shape`, Math.abs(b.width / b.height - 1) < 0.03, String(b.width / b.height))
  }
  await ctx.close()
}
check('no errors in the browser', !errors.length, errors.join('\n'))
await browser.close()
finish()
