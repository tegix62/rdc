/*
  What Pages does on a case study and on an ordinary page, by mouse and by finger, 1440 and 390 wide. Written before the
  site's own drawing went under Pages, and passing on the old drawing and the new: it presses where a piece stands and
  reads what was saved, and never asks what a piece is drawn with.
  Usage: node scripts/test-pages-behaviour.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-behaviour')
const engine = process.env.BROWSER ?? 'chromium'

const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const asset = (n, w = 800, h = 600) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-${w}x${h}-jpg`}})
const pic = (key, w, h) => ({_type: 'mediaImage', _key: key, image: asset(key, w, h)})
const sections = () => [
  {_type: 'mediaRowSection', _key: 'r1', items: [pic('a')]},
  {_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here')]},
  {_type: 'mediaRowSection', _key: 'r2', items: [pic('b'), pic('c')]},
  {_type: 'mediaRowSection', _key: 'r3', items: [{_type: 'mediaImage', _key: 'none'}]},
  {_type: 'mediaRowSection', _key: 'r4', items: [pic('d')]},
]
const docs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Study', slug: {current: 'study'}, orderRank: 'a', sections: sections()},
  pg1: {_id: 'pg1', _type: 'page', title: 'Plain', slug: {current: 'plain'}, sections: sections()},
  pg0: {_id: 'pg0', _type: 'page', title: 'Blank', slug: {current: 'blank'}, sections: []},
})

const browser = await playwright[engine].launch()
const errors = []
const atRest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => requestAnimationFrame(r)))))

async function mount(width, hand, id, change) {
  const narrow = width < 600, touch = hand === 'finger'
  const viewport = {width, height: narrow ? 844 : 2600}
  const ctx = await browser.newContext(touch ? {viewport, hasTouch: true, ...(narrow && engine !== 'firefox' ? {isMobile: true} : {})} : {viewport})
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${width} ${hand}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${width} ${hand}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"><rect width="8" height="6" fill="#8fa5e6"/></svg>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, i]) => { let s = 7; Math.random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); window.__groq = true; window.__docs = d; window.__assets = []; window.__route = {docId: i} }, [((d) => { change?.(d); return d })(docs()), id])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page]')
  const wait = async (ms = 250) => { await p.evaluate(atRest); await p.waitForTimeout(ms) }
  await wait(900)
  let cdp
  if (touch && engine === 'chromium' && !process.env.TOLD) cdp = await ctx.newCDPSession(p)
  const finger = (type, x, y) => cdp ? cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]}) : p.evaluate(([type, x, y]) => {
    const name = {touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup'}[type]
    if (type === 'touchStart') window.__finger = {el: document.elementFromPoint(x, y), x, y}
    const f = window.__finger
    if (x !== undefined) Object.assign(f, {x, y})
    ;(f.el.isConnected ? f.el : document.body).dispatchEvent(new PointerEvent(name, {bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: name === 'pointermove' ? -1 : 0, buttons: name === 'pointerup' ? 0 : 1, clientX: f.x, clientY: f.y}))
    if (name === 'pointerup') f.el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, clientX: f.x, clientY: f.y}))
  }, [type, x, y])
  const press = async (x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await wait() }
  const carry = async (from, to) => {
    if (touch) {
      await finger('touchStart', from.x, from.y); await p.waitForTimeout(420)
      for (let i = 1; i <= 8; i++) await finger('touchMove', from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8)
    } else { await p.mouse.move(from.x, from.y); await p.mouse.down(); if (narrow) await p.waitForTimeout(420); await p.mouse.move(to.x, to.y, {steps: 8}) }
    await wait()
    const lines = await p.evaluate(() => [...document.querySelectorAll('[data-baseline]')].some((e) => getComputedStyle(e).visibility === 'visible'))
    if (touch) await finger('touchEnd'); else await p.mouse.up()
    await wait(500)
    return lines
  }
  const box = async (sel) => { const l = p.locator(sel).first(); await l.waitFor({timeout: 5000}); await l.evaluate((e) => e.scrollIntoView({block: 'center'})); await wait(60); return l.boundingBox() }
  const mid = async (sel) => { const b = await box(sel); return {x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 60)} }
  const tx = () => p.evaluate(() => (window.__tx ?? []).length)
  const saved = () => p.evaluate((id) => window.__docs[`drafts.${id}`] ?? window.__docs[id], id)
  const undo = async () => { await p.locator('[data-undo]:visible').first().click(); await wait(500) }
  const shows = (sel) => p.locator(sel).count()
  /* the buttons of a picked piece are on it, or in the bar at the foot of a phone */
  const button = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.waitFor({timeout: 5000}); if (touch) await l.tap(); else await l.click(); await wait(500) }
  return {p, ctx, wait, press, carry, box, mid, tx, saved, undo, shows, button, narrow, touch}
}

const keys = (d) => (d.sections ?? []).map((s) => s._key).join()
const step = async (name, fn) => { try { await fn() } catch (e) { check(name, false, String(e).split('\n')[0]) } }

for (const width of [1440, 390]) for (const hand of ['mouse', 'finger']) for (const id of ['cs1', 'pg1']) {
  const at = `${id === 'cs1' ? 'case study' : 'page'}, ${width}, ${hand}`
  const t = await mount(width, hand, id)
  check(`${at}: opening writes nothing`, (await t.tx()) === 0)
  check(`${at}: every piece stands on the page`, (await t.shows('[data-row]')) === 5 && (await t.shows('[data-item]')) === 6)

  await step(`${at}: pick`, async () => {
    const c = await t.mid('[data-item="c"]')
    await t.press(c.x, c.y)
    check(`${at}: a press picks a picture and writes nothing`, (await t.shows('[data-item="c"][data-picked]')) === 1 && (await t.shows('[data-picked-actions]:visible, [data-bar]:visible')) > 0 && (await t.tx()) === 0)
    await t.press(c.x, c.y)
    await t.p.keyboard.press('Escape'); await t.wait()
  })

  await step(`${at}: Edge to edge`, async () => {
    if (!(await t.shows('[data-item="c"][data-picked]'))) { const c = await t.mid('[data-item="c"]'); await t.press(c.x, c.y) }
    const was = await t.box('[data-item="b"]'), n = await t.tx()
    await t.button('[data-bar-edge]')
    const now = await t.box('[data-item="b"]')
    check(`${at}: Edge to edge is one save and the row gets wider`, (await t.tx()) === n + 1 && (await t.saved()).sections.find((s) => s._key === 'r2').edgeToEdge === true && now.width > was.width, `${Math.round(was.width)} ${Math.round(now.width)}`)
    await t.undo()
    check(`${at}: Undo puts the row back`, !(await t.saved()).sections.find((s) => s._key === 'r2').edgeToEdge)
  })

  /* type in place: a phone's finger taps twice at most, a mouse clicks the words */
  await step(`${at}: typing`, async () => {
    await t.p.keyboard.press('Escape'); await t.wait()
    const n = await t.tx()
    const b = await t.box('[data-row="tx"] [data-item]')
    const scale = t.narrow && (await t.shows('[data-view="phone"]:visible')) ? 390 / 1200 : 1
    await t.p.evaluate(() => { window.__heard = []; for (const k of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'focusin', 'focusout']) window.addEventListener(k, (e) => window.__heard.push(`${k}:${e.target?.tagName}:${e.target?.closest?.('[data-item]')?.dataset.item ?? ''}${e.target?.isContentEditable ? '*' : ''}`), true) })
    await t.press(b.x + 20 * scale, b.y + 12 * scale)
    if (engine === 'webkit' && t.touch) console.log('DBG', at, JSON.stringify(await t.p.evaluate(([x, y]) => ({at: [x, y], under: document.elementFromPoint(x, y)?.outerHTML.slice(0, 160), active: document.activeElement?.tagName, editable: !!document.activeElement?.isContentEditable, view: [...document.querySelectorAll('[data-view]')].map((e) => e.dataset.view), heard: window.__heard}), [b.x + 20 * scale, b.y + 12 * scale])), await t.p.locator('[data-row="tx"]').innerHTML().then((h) => h.replace(/style="[^"]*"/g, '').slice(0, 600)))
    if (!(await t.p.evaluate(() => document.activeElement?.isContentEditable || document.activeElement?.contentDocument?.activeElement?.isContentEditable))) await t.press(b.x + 20 * scale, b.y + 12 * scale)
    await t.p.keyboard.type('NEW ')
    await t.wait()
    check(`${at}: nothing is saved while the words are typed`, (await t.tx()) === n)
    await t.press(5, 300)
    await t.wait(500)
    const words = () => t.saved().then((d) => d.sections.find((s) => s._key === 'tx').body[0].children.map((c) => c.text).join(''))
    const got = await words()
    check(`${at}: words typed where they stand are saved once`, got.includes('NEW') && (await t.tx()) === n + 1, `${got} ${(await t.tx()) - n}`)
    await t.undo()
    check(`${at}: Undo puts the words back`, (await words()) === 'First words here', await words())
  })

  await step(`${at}: drag`, async () => {
    await t.p.keyboard.press('Escape'); await t.wait()
    const n = await t.tx(), was = keys(await t.saved()), spec = (await t.saved()).layoutSpec
    const d = await t.mid('[data-item="d"]')
    const a = await t.p.locator('[data-item="a"]').boundingBox()
    const to = {x: d.x, y: Math.max(100, Math.min(d.y - 400, a.y + 10))}
    const lines = await t.carry(d, to)
    const now = await t.saved()
    check(`${at}: a piece carried up is saved once where it was put`, (await t.tx()) === n + 1 && (keys(now) !== was || now.layoutSpec !== spec), `${(await t.tx()) - n} ${keys(now)}`)
    check(`${at}: the grid lines show while it is carried`, lines || (t.narrow && (await t.shows('[data-view="computer"]:visible')) === 1))
    await t.undo()
    check(`${at}: Undo puts it back`, keys(await t.saved()) === was && (await t.saved()).layoutSpec === spec)
  })

  await step(`${at}: empty spot`, async () => {
    await t.p.keyboard.press('Escape'); await t.wait()
    const n = await t.tx()
    await t.box('[data-row="r3"]')
    await t.button('[data-row="r3"] [data-slot-image]')
    check(`${at}: an empty picture's spot opens the pictures and writes nothing`, (await t.shows('[data-pictures]')) === 1 && (await t.tx()) === n)
    await t.p.keyboard.press('Escape'); await t.wait()
  })

  await step(`${at}: plus`, async () => {
    await t.p.mouse.click(5, 300); await t.wait()
    const n = await t.tx(), count = (await t.saved()).sections.length
    if (t.narrow) await t.button('[data-plus-spot="end"]')
    else {
      const last = await t.box('[data-row="r4"]')
      await t.press(last.x + last.width / 2, last.y + last.height + 90)
    }
    await t.button('[data-add-sheet] button:has-text("Text")')
    await t.wait(500)
    check(`${at}: a plus adds a piece, one save`, (await t.saved()).sections.length === count + 1 && (await t.tx()) === n + 1, `${(await t.tx()) - n}`)
    await t.p.mouse.click(5, 300); await t.wait(500)
    await t.undo()
  })

  await step(`${at}: Shuffle and Free`, async () => {
    await t.p.mouse.click(5, 300); await t.wait()
    if (t.narrow) { await t.button('[data-view="computer"]') }
    const n = await t.tx()
    await t.button('[data-free]')
    check(`${at}: Free writes nothing`, (await t.tx()) === n)
    await t.button('[data-free]')
    const spec = (await t.saved()).layoutSpec
    await t.button('[data-shuffle]')
    check(`${at}: Shuffle is one save of a new layout`, (await t.tx()) === n + 1 && (await t.saved()).layoutSpec !== spec)
    await t.undo()
    check(`${at}: Undo takes the Shuffle back`, (await t.saved()).layoutSpec === spec)
  })

  if (t.narrow) await step(`${at}: views`, async () => {
    const n = await t.tx()
    await t.button('[data-view="phone"]')
    const phone = await t.box('[data-item="a"]')
    await t.button('[data-view="computer"]')
    const wide = await t.box('[data-item="a"]')
    check(`${at}: Phone and Computer views write nothing; the computer's page is the smaller`, (await t.tx()) === n && phone.width > wide.width, `${Math.round(phone.width)} ${Math.round(wide.width)}`)
    const over = await t.p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    check(`${at}: nothing scrolls sideways`, over <= 0, String(over))
  })
  await t.ctx.close()
}

/* an empty page shows where its first piece goes */
for (const width of [1440, 390]) {
  const t = await mount(width, width === 390 ? 'finger' : 'mouse', 'pg0')
  check(`blank page, ${width}: it shows where the first piece goes, writing nothing`, (await t.shows('[data-place-here], [data-pluses] button')) > 0 && (await t.tx()) === 0)
  await t.ctx.close()
}
check('nothing went wrong in the console', !errors.length, errors.slice(0, 5).join('\n'))
/* a text with a heading: each paragraph, and the heading, is still typed in where it stands */
for (const id of ['cs1', 'pg1']) {
  const at = `${id === 'cs1' ? 'case study' : 'page'} with a heading on its words`
  const t = await mount(1440, 'mouse', id, (d) => { d[id].sections[1] = {_type: 'textSection', _key: 'tx', heading: 'Title', body: [blk('p1', 'First words here'), blk('p2', 'Second words here')]} })
  for (const [para, field] of [['p2', (x) => x.body[1].children[0].text], ['heading', (x) => x.heading]]) await step(`${at}: ${para}`, async () => {
    const n = await t.tx(), spot = await t.box(`[data-item="tx"] [data-para="${para}"]`)
    await t.press(spot.x + 10, spot.y + spot.height / 2)
    await t.p.keyboard.type('NEW')
    await t.press(5, 300); await t.wait(900)
    const now = field((await t.saved()).sections[1])
    check(`${at}: ${para} is typed in where it stands, one save`, (await t.tx()) === n + 1 && now.includes('NEW'), `${now} ${(await t.tx()) - n}`)
  })
  await t.ctx.close()
}

await browser.close()
done()
