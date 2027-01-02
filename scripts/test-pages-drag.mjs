/*
  Picking a piece up, carrying it and putting it down, on a page and on a post, with a mouse and with a finger (the
  phone's Phone and Computer views). The two canvases share the carrying (studio/tools/pages/carry.ts) and differ in
  some ways on purpose or by history: each line below says what happens now, so that neither changes unnoticed.
  Chris, 30 Dec: pages and posts behave the same. Escape, a release never heard and leaving the page all give the drag
  up, a second finger does nothing, and on a wide touch screen a swipe scrolls.
  The finger is a real one in Chromium; elsewhere the tool is told the same events.
  Usage: node scripts/test-pages-drag.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-drag')
const engine = process.env.BROWSER ?? 'chromium'

const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const asset = (n, w = 800, h = 600) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-${w}x${h}-jpg`}})
const pic = (key) => ({_type: 'mediaImage', _key: key, image: asset(key)})
const words = (n) => Array.from({length: n}, (_, i) => `word${i}`).join(' ')
const docs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Drags', slug: {current: 'drags'}, orderRank: 'a', sections: [
    {_type: 'mediaRowSection', _key: 'r1', items: [pic('a')]},
    {_type: 'mediaRowSection', _key: 'r2', items: [pic('b'), pic('c')]},
    {_type: 'textSection', _key: 'tx', body: [blk('p1', words(30))]},
    {_type: 'mediaRowSection', _key: 'r3', items: [pic('d')]},
    {_type: 'mediaRowSection', _key: 'r4', items: [pic('e')]},
  ]},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [
    blk('w1', words(60)), {...asset('ia'), _key: 'ia'}, blk('w2', words(70)), {...asset('ib'), _key: 'ib'}, blk('w3', words(70)), {...asset('ic'), _key: 'ic'}, blk('w4', words(40)),
  ]},
})

const browser = await playwright[engine].launch()
const errors = []
const atRest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => requestAnimationFrame(r)))))

/* view: computer (a mouse), phone and wide (a phone's Phone and Computer views) */
async function mount(view, id, height = view === 'computer' || view === 'touch' ? 2600 : 844) {
  const narrow = view === 'phone' || view === 'wide', touch = narrow || view === 'touch'
  const viewport = {width: narrow ? 390 : 1440, height}
  const ctx = await browser.newContext(narrow ? {viewport, hasTouch: true, isMobile: true} : {viewport, hasTouch: touch})
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${view}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${view}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => { const [, w = 8, h = 6] = /-(\d+)x(\d+)\./.exec(r.request().url()) ?? []; return r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8fa5e6"/></svg>`}) }) /* a picture in a post's words is drawn at its file's own size */
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${viewport.height}px"></div>`}))
  await p.addInitScript(() => window.addEventListener('pointerdown', (e) => { window.__press = e.pointerId }, true))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, i]) => { window.__docs = d; window.__assets = []; window.__route = {docId: i} }, [docs(), id])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page]')
  const wait = async (ms = 150) => { await p.evaluate(atRest); await p.waitForTimeout(ms) }
  if (view === 'wide') await p.locator('[data-view="computer"]').tap()
  await wait(350)

  /* a finger: real touches where the browser gives them */
  let finger
  if (touch && engine === 'chromium' && !process.env.TOLD) {
    const cdp = await ctx.newCDPSession(p)
    finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{x, y}]})
  } else if (touch) {
    finger = (type, x, y) => p.evaluate(([type, x, y]) => {
      const name = {touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup', touchCancel: 'pointercancel'}[type]
      if (type === 'touchStart') window.__finger = {el: document.elementFromPoint(x, y), x, y}
      const f = window.__finger
      if (x !== undefined) Object.assign(f, {x, y})
      /* one taken off the screen hears nothing: a real finger's events then go to the page */
      ;(f.el.isConnected ? f.el : document.body).dispatchEvent(new PointerEvent(name, {bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: name === 'pointermove' ? -1 : 0, buttons: name === 'pointerup' || name === 'pointercancel' ? 0 : 1, clientX: f.x, clientY: f.y}))
    }, [type, x, y])
  }
  const hand = touch ? {
    /* held still a moment picks it up (`held`: how long) */
    down: async (x, y, held = 400) => { await finger('touchStart', x, y); if (held) await p.waitForTimeout(held) },
    to: async (x, y, from, steps = 6) => { for (let i = 1; i <= steps; i++) await finger('touchMove', from.x + ((x - from.x) * i) / steps, from.y + ((y - from.y) * i) / steps) },
    up: () => finger('touchEnd'),
    cancel: () => finger('touchCancel'),
  } : {
    down: async (x, y) => { await p.mouse.move(x, y); await p.mouse.down() },
    to: (x, y, from, steps = 6) => p.mouse.move(x, y, {steps}),
    up: () => p.mouse.up(),
    /* the browser takes the pointer away */
    cancel: () => p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointercancel', {bubbles: true, pointerId: 1, pointerType: 'mouse'}))),
  }
  /* a move or a release the tool hears from somewhere else on the screen */
  const told = (type, more) => p.evaluate(([type, more]) => document.body.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: window.__press ?? 1, pointerType: 'mouse', ...more})), [type, more])
  const moving = () => p.evaluate(() => !!document.querySelector('[data-moving], [data-grid][data-baseline], [data-drop-line], [data-drop-row], [data-cell][style*="scale("]'))
  const tx = () => p.evaluate(() => (window.__tx ?? []).length)
  const saved = (doc = id) => p.evaluate((doc) => { const d = window.__docs[`drafts.${doc}`]; return d ? JSON.stringify([d.body ?? d.sections, d.layoutSpec ?? null]) : null }, doc)
  const picked = () => p.evaluate(() => [...document.querySelectorAll('[data-item][data-picked], [data-cell][data-selected]')].map((e) => e.dataset.item ?? e.dataset.index).join('+') || '-')
  const top = () => p.evaluate(() => document.querySelector('[data-canvas]').scrollTop)
  const mid = async (sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await wait(100); const b = await l.boundingBox(); return {x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 60)} }
  return {p, ctx, view, id, hand, told, moving, tx, saved, picked, top, mid, wait}
}

/* what is taken hold of: a picture, on a page and on a post */
const PIECE = {cs1: '[data-item="d"]', bp1: '[data-cell][data-kind="picture"]'}
/* the drag every check below starts from: down and to the side, far enough to land elsewhere */
async function carry(t, {dy = -260, dx = t.view === 'computer' ? -200 : 0, sel = PIECE[t.id]} = {}) {
  const from = await t.mid(sel), to = {x: from.x + dx, y: Math.max(80, from.y + dy)}
  await t.hand.down(from.x, from.y)
  await t.hand.to(to.x, to.y, from)
  await t.wait()
  return {from, to}
}
/* What is true of the screen after it: written or not, and whether anything is still in the hand. */
async function after(t) {
  await t.wait(350)
  const n = await t.tx()
  return `${n} saved, ${(await t.moving()) ? 'still moving' : 'at rest'}`
}

const VIEWS = ['computer', 'phone', 'wide']
for (const view of VIEWS) for (const id of ['cs1', 'bp1']) {
  const name = `${id === 'cs1' ? 'page' : 'post'}, ${view}`
  const fresh = (h) => mount(view, id, h)

  /* carried and let go */
  {
    const t = await fresh()
    await carry(t)
    const held = `${await t.moving()} ${await t.tx()}`
    await t.hand.up()
    check(`${name}: in the hand it moves and writes nothing; let go, one save`, held === 'true 0' && (await after(t)) === '1 saved, at rest', `${held} / ${await after(t)}`)
    check(`${name}: and letting go opens and types nothing`, (await t.p.locator('[data-pictures], [data-chooser], [contenteditable="true"]').count()) === 0 && (await t.p.evaluate(() => (window.__intents ?? []).length)) === 0)
    /* the hand is empty: moving again moves nothing */
    if (view === 'computer') { await t.p.mouse.move(300, 300, {steps: 4}); check(`${name}: after it, the mouse moving carries nothing`, (await after(t)) === '1 saved, at rest') }
    await t.ctx.close()
  }
  /* the browser takes the pointer away: nothing is written */
  {
    const t = await fresh()
    await carry(t)
    await t.hand.cancel()
    const got = await after(t)
    check(`${name}: a drag the browser cancels writes nothing`, got === '0 saved, at rest', got)
    await t.ctx.close()
  }
  /* Escape gives the drag up, as it does in lists */
  if (view === 'computer') {
    const t = await fresh()
    await carry(t)
    await t.p.keyboard.press('Escape'); await t.wait()
    const held = await t.moving()
    await t.hand.up()
    const got = await after(t)
    check(`${name}: Escape gives the drag up, and letting go saves nothing`, !held && got === '0 saved, at rest', `${held} ${got}`)
    await t.ctx.close()
  }
  /* how far the hand goes before the piece counts as moved */
  {
    const far = view === 'computer' ? 4 : 6
    const t = await fresh()
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y)
    await t.hand.to(from.x + far - 1, from.y, from, 1); await t.wait()
    const short = await t.moving()
    await t.hand.to(from.x + far + 1, from.y, from, 1); await t.wait()
    const enough = await t.moving()
    await t.hand.up()
    check(`${name}: it moves once the hand has gone ${far}px, not before`, !short && enough, `${short} ${enough}`)
    await t.ctx.close()
  }
  /* a button found to be up (its release was never heard) */
  {
    const t = await fresh()
    const {to} = await carry(t)
    await t.told('pointermove', {buttons: 0, clientX: to.x, clientY: to.y})
    const got = await after(t)
    check(`${name}: a move with the button up gives the drag up`, got === '0 saved, at rest', got)
    await t.ctx.close()
  }
  /* only the hand that picked it up puts it down */
  {
    const t = await fresh()
    const {to} = await carry(t)
    await t.told('pointerup', {pointerId: 99, buttons: 0, clientX: to.x, clientY: to.y})
    const got = await after(t)
    check(`${name}: another pointer's release does nothing`, got === '0 saved, still moving', got)
    await t.hand.up()
    check(`${name}: and its own still puts it down`, (await after(t)) === '1 saved, at rest', await after(t))
    await t.ctx.close()
  }
  /* a phone: what was put down stays picked */
  if (view !== 'computer') {
    const t = await fresh()
    await carry(t)
    await t.hand.up(); await t.wait(350)
    const pick = await t.picked(), tools = await t.p.locator('[data-picked-actions]').count()
    check(`${name}: after the drop the piece stays picked`, pick !== '-' || tools === 1, `${pick} ${tools}`)
    await t.ctx.close()
  }
  /* the page scrolled under a still hand (a wheel) counts as moving */
  if (view === 'computer') {
    const t = await fresh(700)
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y)
    await t.p.locator('[data-canvas]').evaluate((e) => { e.scrollTop += 40 }); await t.wait()
    await t.hand.to(from.x + 1, from.y, from, 1); await t.wait()
    const moving = await t.moving()
    await t.hand.up()
    check(`${name}: scrolled under a still hand, the piece counts as moved`, moving, String(moving))
    await t.ctx.close()
  }
  /* held at the foot of the screen the page scrolls under it, and stops when it is put down or taken away */
  for (const end of ['up', 'cancel']) {
    const t = await fresh(view === 'computer' ? 700 : 844)
    const from = await t.mid(id === 'cs1' ? '[data-item="a"]' : PIECE[id])
    await t.hand.down(from.x, from.y)
    const foot = await t.p.locator('[data-canvas]').evaluate((e) => Math.min(innerHeight, e.getBoundingClientRect().bottom))
    await t.hand.to(from.x, foot - 20, from)
    const one = await t.top(); await t.p.waitForTimeout(300); const two = await t.top()
    await t.hand[end](); await t.wait(120)
    const three = await t.top(); await t.p.waitForTimeout(300); const four = await t.top()
    check(`${name}: at the screen's edge the page scrolls under it, and no more after ${end === 'up' ? 'it is let go' : 'a cancel'}`, two > one + 40 && four === three, `${one} ${two} ${three} ${four}`)
    await t.ctx.close()
  }
  /* left for another page with a piece in the hand */
  {
    const t = await fresh(), other = id === 'cs1' ? 'bp1' : 'cs1'
    await carry(t)
    await t.p.evaluate((other) => { window.__route = {docId: other}; window.__rerender() }, other); await t.wait(300)
    await t.hand.up()
    await t.wait(350)
    const got = `${await t.tx()} saved, other page ${(await t.saved(other)) === null ? 'untouched' : 'written'}`
    const want = '0 saved, other page untouched'
    check(`${name}: left for another page mid-drag: ${want}`, got === want, got)
    await t.ctx.close()
  }
  if (view === 'computer') continue
  /* a finger: not held long enough, it is no drag */
  {
    const t = await fresh()
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y, 80)
    await t.hand.to(from.x, from.y - 200, from); await t.wait()
    const held = await t.moving()
    await t.hand.up()
    const got = await after(t)
    check(`${name}: a swipe over a piece moves nothing`, !held && got === '0 saved, at rest', `${held} ${got}`)
    await t.ctx.close()
  }
  /* a finger that wanders a little while held still picks up; one that goes further does not */
  for (const [wander, lifts] of [[5, true], [12, false]]) {
    const t = await fresh()
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y, 0)
    await t.hand.to(from.x + wander, from.y, from, 1)
    await t.p.waitForTimeout(400)
    await t.hand.to(from.x, from.y - 200, {x: from.x + wander, y: from.y}); await t.wait()
    const got = await t.moving()
    await t.hand.up(); await t.wait()
    check(`${name}: a finger that wanders ${wander}px while it is held ${lifts ? 'still picks up' : 'picks nothing up'}`, got === lifts, String(got))
    await t.ctx.close()
  }
  /* held and let go without moving */
  {
    const t = await fresh()
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y)
    await t.hand.up()
    const got = await after(t), pick = await t.picked()
    /* a post in Phone view draws no mark on its picked box that a test can read the same way, so its tools are asked for */
    const tools = await t.p.locator('[data-picked-actions]').count()
    check(`${name}: a finger held and let go picks it, writes nothing and opens nothing`, got === '0 saved, at rest' && (pick !== '-' || tools === 1) && (await t.p.locator('[data-pictures]').count()) === 0, `${got} ${pick} ${tools}`)
    await t.ctx.close()
  }
}
/* a wide screen that is touched: a swipe scrolls, a finger held carries */
for (const id of ['cs1', 'bp1']) {
  const name = `${id === 'cs1' ? 'page' : 'post'}, wide touch screen`
  for (const held of [0, 400]) {
    const t = await mount('touch', id)
    const from = await t.mid(PIECE[id])
    await t.hand.down(from.x, from.y, held)
    await t.hand.to(from.x - 200, from.y - 200, from); await t.wait()
    const moving = await t.moving()
    await t.hand.up()
    const got = await after(t)
    check(`${name}: ${held ? 'a finger held carries the piece, one save' : 'a swipe over a piece moves nothing'}`, moving === !!held && got === `${held ? 1 : 0} saved, at rest`, `${moving} ${got}`)
    await t.ctx.close()
  }
}
/* the bar beside a row of several moves the whole row */
{
  const t = await mount('computer', 'cs1')
  await t.p.locator('[data-item="b"]').click(); await t.wait()
  const bar = await t.mid('[data-row-handle]')
  await t.hand.down(bar.x, bar.y)
  await t.hand.to(bar.x + 3, bar.y, bar, 1); await t.wait()
  const short = await t.moving()
  await t.hand.to(bar.x, bar.y + 500, bar); await t.wait()
  const held = await t.moving()
  await t.hand.up()
  const got = await after(t)
  const doc = await t.p.evaluate(() => window.__docs['drafts.cs1'])
  check('page: the bar beside a row carries the whole row, one save', !short && held && got === '1 saved, at rest' && doc.sections.some((s) => s.items?.map((i) => i._key).join() === 'b,c'), `${short} ${held} ${got}`)
  await t.ctx.close()
}
check('nothing went wrong in the console', !errors.length, errors.join('\n'))
await browser.close()
done()
