/*
  The upload screens (plan 2026-12-17-rooms-upload-screens-slice-6, task 2): pre-flight, two bars, pause and resume,
  wake lock and storage fallbacks, repeats, failed files, the finish checked against the room.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-upload-ui.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./
const A = 'https://rumeaudesign.co/api/rooms-admin'

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  return {page, call, hm, draft}
}
// choose pictures the way a drop does; a name ending .pdf is not a picture
const choose = (page, names) => page.evaluate(async (names) => {
  const dt = new DataTransfer()
  for (const name of names) {
    if (name.endsWith('.pdf')) { dt.items.add(new File(['%PDF'], name, {type: 'application/pdf'})); continue }
    const c = document.createElement('canvas'); c.width = 120; c.height = 90
    const x = c.getContext('2d'); x.fillStyle = `hsl(${(name.length * 37 + name.charCodeAt(1) * 11) % 360} 60% 50%)`; x.fillRect(0, 0, 120, 90)
    const b = await new Promise((r) => c.toBlob(r, 'image/png'))
    dt.items.add(new File([b], name, {type: 'image/png'}))
  }
  document.querySelector('[data-sketch-drop]').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
}, names)
const slow = (page, ms) => page.evaluate((ms) => { const real = window.fetch; if (!window.__real) window.__real = real; window.fetch = (u, init) => (/\/original$/.test(String(u)) ? new Promise((r) => setTimeout(r, ms)).then(() => window.__real(u, init)) : window.__real(u, init)) }, ms)
const items = async (S) => (await S.call(`/rooms/${S.hm.id}`)).items.filter((i) => i.update_id === S.draft.id && i.kind === 'sketch' && !i.deleted)
const panel = (page, state) => page.waitForSelector(`[data-upload="${state}"]`, {timeout: 60000})
const sees = async (page, loc) => (await page.locator(loc).innerText())

const S = await boot({width: 1440, height: 900})
const {page} = S

// ---- preflight, run, finish
await choose(page, ['a3.png', 'a1.png', 'a2.png', 'a5.png', 'a4.png', 'notes.pdf'])
await panel(page, 'preflight')
const pre = await sees(page, '[data-upload="preflight"]')
check('pre-flight says how many and skips the PDF by name', /Add 5 photos/.test(pre) && /5 photos, about/.test(pre) && /notes\.pdf/.test(pre), pre)
check('no dot-like character in the pre-flight', !DOTS.test(pre.replace(/\d\.\d/g, '')), pre)
check('no cellular line on a wired connection', (await page.locator('[data-upload-cellular]').count()) === 0)
await page.locator('[data-upload-go]').click()
await panel(page, 'done')
const dn = await sees(page, '[data-upload="done"]')
check('the finish is checked against the room: 5 of 5 in the room, 5 of 5 originals saved, nothing missing', /5 of 5 in the room/.test(dn) && /5 of 5 originals saved/.test(dn) && /Nothing missing/.test(dn), dn)
check('no dot-like character in the finish', !DOTS.test(dn), dn)
let list = await items(S)
check('the room holds 5 sketches, every original saved', list.length === 5 && list.every((i) => i.originalSaved === true), JSON.stringify(list.map((i) => i.originalSaved)))
check('numbered in filename order', list.sort((a, b) => a.number - b.number).every((x, i) => i === 0 || x.number === list[i - 1].number + 1))
await choose(page, ['z1.png'])
await panel(page, 'preflight')
check('more sketches can be chosen under a finished upload', !(await page.getByText('An upload is already running').count()) && /Add 1 photo/.test(await sees(page, '[data-upload="preflight"]')))
await page.locator('[data-upload-cancel]').click()

// ---- a repeat from this device is flagged; Skip it leaves it out
await choose(page, ['a1.png', 'b1.png'])
await panel(page, 'preflight')
check('a name already added from this device is flagged', (await page.locator('[data-upload-repeat]').count()) === 1 && /a1\.png/.test(await sees(page, '[data-upload-repeat]')))
await page.locator('[data-upload-skip]').click()
check('Skip it changes the count to 1', /Add 1 photo/.test(await sees(page, '[data-upload="preflight"]')))
await page.locator('[data-upload-go]').click()
await panel(page, 'done')
check('and only the other one went up', (await items(S)).length === 6)
await page.locator('[data-upload-see]').click()
await choose(page, ['a1.png'])
await panel(page, 'preflight')
await page.locator('[data-upload-anyway]').click()
await page.locator('[data-upload-go]').click()
await panel(page, 'done')
check('Add anyway uploads the repeat', (await items(S)).length === 7)
await page.locator('[data-upload-see]').click()

// ---- cellular
await page.evaluate(() => Object.defineProperty(navigator, 'connection', {value: {type: 'cellular'}, configurable: true}))
await choose(page, ['c1.png'])
await panel(page, 'preflight')
check('on cellular the pre-flight says so', (await page.locator('[data-upload-cellular]').count()) === 1)
await page.locator('[data-upload-cancel]').click()
await page.evaluate(() => Object.defineProperty(navigator, 'connection', {value: undefined, configurable: true}))
check('Cancel closes it and adds nothing', (await page.locator('[data-upload]').count()) === 0 && (await items(S)).length === 7)

// ---- no wake lock, and storage that throws: still uploads, and says so
await slow(page, 700)
await page.evaluate(() => { Object.defineProperty(navigator, 'wakeLock', {value: undefined, configurable: true}); window.__open = indexedDB.open.bind(indexedDB); indexedDB.open = () => { throw new Error('no storage') } })
await choose(page, ['d1.png', 'd2.png'])
await panel(page, 'preflight')
await page.locator('[data-upload-go]').click()
await panel(page, 'running')
await page.waitForSelector('[data-upload-awake="off"]')
check('without a wake lock the panel says the screen may sleep', /may sleep/.test(await sees(page, '[data-upload-awake]')))
check('with no storage it says it cannot resume after closing', (await page.locator('[data-upload-notresumable]').count()) === 1 && (await page.locator('[data-upload="running"]').getAttribute('data-upload-source')) === 'memory')
check('a second drop while it runs is refused with a line, not mixed in', await (async () => { await choose(page, ['z1.png']); await page.waitForSelector('[data-upload-problem]'); return /already running/.test(await sees(page, '[data-upload-problem]')) })())
await panel(page, 'done')
check('and it still finished', /2 of 2 originals saved/.test(await sees(page, '[data-upload="done"]')))
await page.locator('[data-upload-see]').click()
await page.evaluate(() => { indexedDB.open = window.__open })

// ---- the page is hidden mid-run: it pauses, and picks up by itself on return
await choose(page, ['e1.png', 'e2.png', 'e3.png'])
await panel(page, 'preflight')
await page.locator('[data-upload-go]').click()
await panel(page, 'running')
await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', {get: () => 'hidden', configurable: true}); document.dispatchEvent(new Event('visibilitychange')) })
await panel(page, 'paused')
const ps = await sees(page, '[data-upload="paused"]')
check('hidden mid-run it pauses, names what is in and what waits, and offers Resume', /Paused/.test(ps) && /You left this page/.test(ps) && (await page.locator('[data-upload-resume]').count()) === 1, ps)
check('no dot-like character when paused', !DOTS.test(ps), ps)
await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', {get: () => 'visible', configurable: true}); document.dispatchEvent(new Event('visibilitychange')) })
await panel(page, 'done')
check('coming back resumes by itself and finishes', /3 of 3 originals saved/.test(await sees(page, '[data-upload="done"]')))
list = await items(S)
check('with no duplicate sketches', list.length === 7 + 2 + 3 && new Set(list.map((i) => i.number)).size === list.length, String(list.length))
await page.locator('[data-upload-see]').click()

// ---- Pause by hand, then Resume
await choose(page, ['f1.png', 'f2.png', 'f3.png'])
await panel(page, 'preflight')
await page.locator('[data-upload-go]').click()
await panel(page, 'running')
await page.locator('[data-upload-pause]').click()
await panel(page, 'paused')
check('Pause stops at a clean point and offers Resume and Finish later', (await page.locator('[data-upload-later]').count()) === 1)
await page.locator('[data-upload-resume]').click()
await panel(page, 'done')
check('Resume finishes the batch', /3 of 3 in the room/.test(await sees(page, '[data-upload="done"]')))
await page.locator('[data-upload-see]').click()

// ---- one file fails every try: the rest go up, it is named, Retry sends only it
// the key does not carry the name: fail the second copy request, every try
await page.evaluate(() => { const real = window.fetch; let n = 0; window.fetch = (u, init) => (String(u).endsWith('/items') && init?.method === 'POST' && init.body instanceof FormData && (++n >= 2 && n <= 4) ? Promise.resolve(new Response('{"error":"disk full"}', {status: 500})) : real(u, init)) })
await choose(page, ['g1.png', 'g2.png', 'g3.png'])
await panel(page, 'preflight')
await page.locator('[data-upload-go]').click()
await panel(page, 'done')
const bad = await sees(page, '[data-upload-problem]')
check('the failed file is named and the other two are in', /g2\.png/.test(bad) && /2 of 3 in the room/.test(await sees(page, '[data-upload="done"]')), bad)
check('the check against the room says one is missing', /1 not in the room/.test(await sees(page, '[data-upload-checked]')))
await page.locator('[data-upload-retry]').click()
await panel(page, 'done')
await page.waitForFunction(() => /3 of 3 in the room/.test(document.querySelector('[data-upload="done"]')?.innerText ?? ''))
check('Retry brings it in, 3 of 3', true)
await page.locator('[data-upload-see]').click()

// ---- review fixes: a second time hidden still pauses; a double tap on Add makes one batch
{
  await slow(page, 700)
  await choose(page, ['h1.png', 'h2.png', 'h3.png'])
  await panel(page, 'preflight')
  const before = (await items(S)).length
  await page.locator('[data-upload-go]').dblclick()
  await panel(page, 'running')
  const hide = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'visibilityState', {get: () => (h ? 'hidden' : 'visible'), configurable: true}); document.dispatchEvent(new Event('visibilitychange')) }, hidden)
  await hide(true)
  await panel(page, 'paused')
  check('while it runs the files are read back from the device store, not the picker handles (iOS makes those unreadable once the page sleeps)', (await page.locator('[data-upload="running"], [data-upload="paused"]').first().getAttribute('data-upload-source')) === 'device')
  await hide(false)
  await panel(page, 'running')
  await hide(true)
  await panel(page, 'paused')
  check('hidden a second time, after an automatic resume, it pauses again instead of failing', (await page.locator('[data-upload-problem]').count()) === 0)
  await hide(false)
  await panel(page, 'done')
  check('a double tap on Add made one batch: no duplicates, all originals saved', (await items(S)).length === before + 3 && /3 of 3 originals saved/.test(await sees(page, '[data-upload="done"]')), `${(await items(S)).length - before}`)
  // the count is of that upload: once a sketch is removed it no longer holds, so it goes, and the sketches stay
  const had = (await items(S)).length
  await page.locator('[data-sketch-grid] [aria-label^="Remove sketch"]').last().click()
  await page.getByRole('button', {name: 'Remove', exact: true}).last().click()
  await page.waitForTimeout(800)
  check('removing a sketch takes the finished count away with it', (await page.locator('[data-upload]').count()) === 0 && (await items(S)).length === had - 1, `${await page.locator('[data-upload]').count()} shown, ${had} then ${(await items(S)).length}`)
}

// ---- the phone
const P = await boot({width: 390, height: 844}, true)
// the sketches row of the phone block list holds the drop zone
const opened = await P.page.locator('[data-sketch-drop]').count()
if (!opened) { await P.page.locator('[data-block][data-type="set"]').first().click().catch(() => {}); await P.page.waitForTimeout(500) }
await P.page.locator('[data-sketch-drop]').scrollIntoViewIfNeeded()
await choose(P.page, ['p1.png', 'p2.png'])
await panel(P.page, 'preflight')
check('phone: no sideways scroll in the pre-flight', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
check('phone: every button in the panel is at least 44px high', await P.page.locator('[data-upload] [data-rbutton]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
await P.page.locator('[data-upload-go]').click()
await panel(P.page, 'done')
check('phone: finishes 2 of 2', /2 of 2 originals saved/.test(await sees(P.page, '[data-upload="done"]')))
check('phone: no sideways scroll in the finish', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
