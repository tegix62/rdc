/*
  The client room in a real browser, on the clickable demo (Halfmoon Coffee
  through the real routes, in sql.js): pieces never overlap, text never
  spills, sketches are never cropped, the phone never scrolls sideways, the
  strip stays put, and Yes / No, Pick, the viewer, the contact sheet and the
  menu work. Run in Chromium, Firefox and WebKit (.github/workflows/test-rooms-deck.yml).

  Usage: node scripts/build-rooms-demo.mjs && BROWSER=webkit node scripts/test-rooms-deck-browser.mjs
  SHOTS=<dir> also saves screenshots.
*/
import path from 'node:path'
import {mkdirSync, readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const pw = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const engine = process.env.BROWSER || 'chromium'
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, {recursive: true})
let browser = null
const tag = (s) => `${s} [${engine}]`
const url = 'file://' + path.join(root, 'dist-demo/rooms-demo.html')

async function open(viewport, slug) {
  // A browser of its own for each part. In one WebKit kept for the whole run, the load after the long desktop part
  // stalled for two minutes (21 and 22 Dec) or took the browser down (22 Dec); each load brings the demo's whole database.
  await browser?.close()
  browser = await pw[engine].launch()
  const page = await browser.newPage({viewport})
  const errors = []
  // WebKit announces 'ResizeObserver loop completed with undelivered notifications' as a page error. It is a notice that a
  // frame's layout needed another pass, not a failure; every other page error still counts.
  page.on('pageerror', (e) => { if (!/^ResizeObserver loop completed with undelivered notifications/.test(e.message)) errors.push(e.message) })
  await page.goto(url)
  // the demo answers the admin API only once it has swapped in its fetch; asked earlier, the call reaches the real site, and Access's refusal shows as a page error in Firefox and WebKit
  await page.waitForFunction(() => !String(window.fetch).includes('[native code]'), null, {polling: 250, timeout: 120000})
  // wait for the demo to seed every room, then open the one asked for
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(async () => {
      try { return (await (await fetch('https://rumeaudesign.co/api/rooms-admin/rooms')).json()).some((r) => r.slug === 'gristmill-bakery' && r.status === 'closed') } catch { return false }
    }).catch(() => false)
    if (ok) break
    await page.waitForTimeout(500)
  }
  await page.click(`#bar [data-room="${slug}"]`)
  await page.waitForSelector('#room .fr, #room .ph', {timeout: 20000})
  await page.waitForTimeout(300)
  return {page, errors}
}

// ---- a window shaped like a laptop at 3:2 gets the Standard format ----
{
  const {page} = await open({width: 1200, height: 800}, 'halfmoon-coffee')
  check(tag('Standard: a 3:2 window draws Standard pages'), await page.$$eval('#room .room-deck .fr', (frs) => frs.length > 0 && frs.every((f) => f.classList.contains('std'))))
  check(tag('Standard: a page is one screen tall'), await page.$$eval('#room .room-deck .fr', (frs) => frs.every((fr) => { const r = fr.getBoundingClientRect(); return r.width >= innerWidth - 1 && Math.abs(r.height - innerHeight) <= 2 })))
  check(tag('Standard: everything stays inside its page'), await page.$$eval('#room .room-deck .fr', (frs) => frs.every((fr) => { const F = fr.getBoundingClientRect(); return [...fr.querySelectorAll('[data-piece], .cell, .pc')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= F.left - 2 && r.right <= F.right + 2 && r.top >= F.top - 2 && r.bottom <= F.bottom + 2 }) })))
  await page.setViewportSize({width: 1840, height: 900})
  await page.waitForTimeout(400)
  check(tag('resizing to 16:9 goes back to Wide'), await page.$$eval('#room .room-deck .fr', (frs) => frs.length > 0 && frs.every((f) => !f.classList.contains('std'))))
  await page.close()
}

// ---- desktop: a page fills the screen (Chris, 2026-12-09: "scaled down where I thought it would be full page") ----
{
  const {page} = await open({width: 1840, height: 900}, 'halfmoon-coffee')
  const w = await page.$eval('#room .room-deck .fr', (e) => e.getBoundingClientRect().width)
  const want = Math.min(1840 - 32, (900 - 32) * 62 / 35)
  check(tag('a desktop page is as big as the screen allows'), w >= want - 2, `${Math.round(w)} < ${Math.round(want)}`)
  await page.close()
}

// ---- type on a navy or ink page is white, not the site's heading blue (Chris, 2026-12-09: a cover whose title vanished) ----
{
  const {page} = await open({width: 1280, height: 900}, 'halfmoon-coffee')
  // the live page carries the site's base heading rule; the demo doesn't, so put the real one in
  const base = readFileSync(path.join(root, 'src/styles/parts/01-base.css'), 'utf8')
  await page.addStyleTag({content: base.match(/\nh1, h2, h3, h4, h5, h6,[^{]*\{[^}]*\}/)[0]})
  const bad = await page.$$eval('#room .fr.loud h2, #room .fr .panel h2, #room .fr .panel h3', (els) => els.filter((e) => getComputedStyle(e).color !== 'rgb(255, 255, 255)').map((e) => e.className + ':' + getComputedStyle(e).color))
  const n = await page.$$eval('#room .fr.loud h2', (els) => els.length)
  check(tag('headings on a navy or ink page are white'), n > 0 && bad.length === 0, JSON.stringify(bad))
  await page.close()
}

// ---- the latest update leads; earlier ones are listed at the end (spec 2026-12-09) ----
for (const vp of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  const {page, errors} = await open(vp, 'halfmoon-coffee')
  const sel = vp.width > 600 ? '.fr[data-update="1"]' : '#u1'
  const cur = vp.width > 600 ? '.fr[data-update="2"]' : '#u2'
  const t = await page.$eval('#room', (e) => e.innerText)
  check(tag(`client sees only the latest update, earlier ones listed (${vp.width})`), !(await page.$(sel)) && !!(await page.$(cur)) && /Earlier updates/i.test(t))
  await page.click('#room [data-show="1"]')
  await page.waitForTimeout(200)
  check(tag(`tapping an earlier update shows it (${vp.width})`), !!(await page.$(sel)) && !(await page.$(cur)) && !!(await page.$('#room [data-show="2"]')))
  check(tag(`no page errors (earlier updates ${vp.width})`), errors.length === 0, errors.join(' | '))
  await page.close()
}

// ---- desktop: Halfmoon -----------------------------------------------------------------------
{
  const {page, errors} = await open({width: 1280, height: 900}, 'halfmoon-coffee')
  check(tag('desktop draws the deck, not the phone'), (await page.$$('#room .fr')).length >= 4 && !(await page.$('#room .ph')))
  const bad = await page.$$eval('#room .room-deck .fr', (frs) => {
    const out = []
    frs.forEach((fr, f) => {
      const els = [...fr.children].filter((e) => e.matches('[data-piece], .cv-t, .cv-m'))
      const rs = els.map((e) => e.getBoundingClientRect())
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i], b = rs[j]
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${fr.dataset.key}: ${els[i].dataset.piece || els[i].className} x ${els[j].dataset.piece || els[j].className}`)
      }
    })
    return out
  })
  check(tag('desktop: pieces never overlap on any page'), bad.length === 0, bad.slice(0, 4).join(' | '))
  const spill = await page.$$eval('#room .room-deck [data-piece]:not([data-piece="set"]):not([data-piece="media"]), #room .room-deck .cv-t', (els) =>
    els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.closest('.fr').dataset.key} ${e.dataset.piece || e.className} ${e.scrollHeight}>${e.clientHeight}`))
  check(tag('desktop: no text spills out of its piece'), spill.length === 0, spill.slice(0, 4).join(' | '))
  const inFrame = await page.$$eval('#room .room-deck .fr', (frs) => frs.every((fr) => { const F = fr.getBoundingClientRect(); return [...fr.querySelectorAll('[data-piece], .cell, .pc')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= F.left - 1 && r.right <= F.right + 1 && r.top >= F.top - 1 && r.bottom <= F.bottom + 1 }) }))
  check(tag('desktop: everything stays inside its page'), inFrame)
  check(tag('no sketch is cropped'), await page.$$eval('#room .cell img, #room .pc img, #room .slotm img', (is) => is.length > 0 && is.every((i) => getComputedStyle(i).objectFit === 'contain')))
  check(tag('pages are the window'), await page.$$eval('#room .room-deck .fr', (frs) => frs.every((fr) => { const r = fr.getBoundingClientRect(); return r.width >= innerWidth - 1 && Math.abs(r.height - Math.max(innerHeight, 448)) <= 2 })))
  check(tag('every page has its strip'), await page.$$eval('#room .room-deck .fr', (frs) => frs.every((fr) => fr.querySelector('.strip')?.textContent.includes('Halfmoon Coffee'))))
  check(tag('lands on the newest update'), await page.evaluate(() => { const r = document.querySelector('#room .fr[data-update="2"]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 }))
  if (shots) await page.screenshot({path: `${shots}/desktop-${engine}.png`, fullPage: true})

  // the viewer
  const firstTile = await page.$('#room .fr[data-update="2"] [data-tile]')
  const key = await firstTile.getAttribute('data-tile')
  await firstTile.click()
  check(tag('viewer opens, focus on Close'), !!(await page.$('.room-viewer')) && (await page.evaluate(() => document.activeElement?.hasAttribute('data-close'))))
  check(tag('viewer image contained'), await page.$eval('.room-viewer .vstage img, .room-viewer .vstage .stand', (i) => i.tagName !== 'IMG' || getComputedStyle(i).objectFit === 'contain'))
  // a big square picture (an Are.na piece) sits whole inside the stage, never cropped by the screen (Chris, 2026-12-09)
  {
    const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="3000"><rect width="3000" height="3000" fill="red"/></svg>')
    await page.$eval('.room-viewer .vstage img', (i, u) => { i.src = u }, svg).catch(() => {})
    await page.waitForTimeout(400)
    const fit = await page.evaluate(() => { const i = document.querySelector('.room-viewer .vstage img'); if (!i) return null; const r = i.getBoundingClientRect(), s = document.querySelector('.room-viewer .vstage').getBoundingClientRect(); return {inside: r.top >= s.top - 1 && r.bottom <= s.bottom + 1 && r.left >= s.left - 1 && r.right <= s.right + 1, r: [r.top, r.bottom, s.top, s.bottom].map(Math.round)} })
    check(tag('a big square picture sits whole inside the viewer stage'), !fit || fit.inside, JSON.stringify(fit))
  }
  const n0 = await page.$eval('.room-viewer .vn', (e) => e.textContent)
  await page.keyboard.press('ArrowRight')
  const n1 = await page.$eval('.room-viewer .vn', (e) => e.textContent)
  check(tag('arrow keys flip'), n0 !== n1)
  await page.keyboard.press('Escape')
  check(tag('Escape closes, focus back on a sketch'), !(await page.$('.room-viewer')) && (await page.evaluate(() => !!document.activeElement?.dataset?.tile)))

  // full bleed: the pages reach both edges of the window (the site's <main class=wrap> must not cap them)
  check(tag('desktop pages run edge to edge'), await page.evaluate(() => { const r = document.querySelector('#room .fr').getBoundingClientRect(); return r.left <= 1 && r.right >= innerWidth - 1 }))

  // one page, one screen: the page is the window, and its drawing fits inside it
  check(tag('a page is one screen tall'), await page.evaluate(() => { const r = document.querySelector('#room .fr').getBoundingClientRect(); return Math.abs(r.height - Math.max(innerHeight, 448)) <= 2 }))
  check(tag('the drawing fits inside the page'), await page.evaluate(() => { const f = document.querySelector('#room .fr'), r = f.getBoundingClientRect(); return [...f.querySelectorAll(':scope > *, .strip > *')].every((e) => { const b = e.getBoundingClientRect(); return !b.width || (b.left >= r.left - 2 && b.right <= r.right + 2 && b.top >= r.top - 2) }) }))

  // Pick
  const picked = async () => Number((await page.$eval('#room .fr[data-update="2"] .strip', (s) => s.textContent)).match(/You picked (\d+)/)[1])
  const before = await picked()
  const unpicked = await page.$('#room .fr[data-update="2"] [data-tile]:not(.pick)')
  await unpicked.click()
  await page.click('.room-viewer [data-pick]')
  await page.waitForSelector('.room-viewer [data-pick][aria-pressed="true"]', {timeout: 5000}).catch(() => {})
  check(tag('Pick marks it picked'), !!(await page.$('.room-viewer [data-pick][aria-pressed="true"]')))
  await page.keyboard.press('Escape')
  check(tag('You picked goes up'), (await picked()) === before + 1, `${before} -> ${await picked()}`)

  // the line across the top: every item goes somewhere
  const topOf = (sel) => page.$eval(sel, (e) => Math.round(e.getBoundingClientRect().top))
  await page.click('#room .fr[data-update="2"] [data-picked]')
  check(tag('You picked goes to the first picked sketch'), await page.waitForFunction(() => { const r = document.querySelector('#room .fr[data-update="2"] [data-tile].pick').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }, null, {timeout: 4000}).then(() => true, () => false))
  await page.locator('#room .fr[data-update="2"] .strip > [data-go="2"]').nth(1).click()
  await page.waitForTimeout(900)
  check(tag('the company name goes to the start of the update'), Math.abs(await topOf('#room .fr[data-update="2"]')) < 80, String(await topOf('#room .fr[data-update="2"]')))

  // Yes / No
  await page.click('#room .room-deck [data-answer][data-v="yes"]')
  await page.waitForFunction(() => document.querySelector('#room .room-deck')?.textContent.includes('You said yes.'), null, {timeout: 5000}).catch(() => {})
  check(tag('Yes -> You said yes.'), (await page.textContent('#room .room-deck')).includes('You said yes.'))
  check(tag('nothing needed now: no pill'), !(await page.textContent('#room .room-deck')).includes('Nothing needed from you'))
  await page.click('#bar [data-room="halfmoon-coffee"]')
  await page.waitForSelector('#room .fr', {timeout: 20000})
  await page.waitForTimeout(300)
  check(tag('the answer survives a reload'), (await page.textContent('#room .room-deck')).includes('You said yes.'))
  await page.click('#room .room-deck [data-change]')
  await page.waitForSelector('#room .room-deck [data-answer]', {timeout: 5000}).catch(() => {})
  check(tag('Change brings Yes / No back'), !!(await page.$('#room .room-deck [data-answer][data-v="yes"]')))

  // the contact sheet
  await page.click('#room .fr[data-update="2"] [data-sheet]')
  const nThumbs = (await page.$$('.room-sheet .it')).length
  check(tag('contact sheet: every page'), nThumbs === (await page.$$('#room .room-deck > .fr')).length && nThumbs > 0)
  await page.click('.room-sheet .it >> nth=0')
  check(tag('a thumbnail closes the sheet'), !(await page.$('.room-sheet')))

  const translucent = await page.$$eval('#room *', (els) => els.filter((e) => { const s = getComputedStyle(e); return /rgba\([^)]*,\s*0?\.\d+\)/.test(s.backgroundColor + s.color + s.borderTopColor) || Number(s.opacity) < 1 }).map((e) => e.className).slice(0, 4))
  check(tag('no transparency anywhere'), translucent.length === 0, translucent.join(', '))
  check(tag('no page errors (desktop)'), errors.length === 0, errors.join(' | '))
  await page.close()
}

// ---- desktop: a hand-made page among the dealt ones --------------------------------------------
{
  const {page, errors} = await open({width: 1280, height: 900}, 'halfmoon-coffee')
  const A = 'https://rumeaudesign.co/api/rooms-admin'
  const made = await page.evaluate(async (A) => {
    const rooms = await (await fetch(`${A}/rooms`)).json()
    const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
    const ups = await (await fetch(`${A}/rooms/${hm.id}/updates`)).json()
    const u = ups.find((x) => x.number === 2)
    const blocks = JSON.parse(u.blocks_json || 'null')
    return {id: u.id, blocks}
  }, A)
  const ids = made.blocks ? Object.fromEntries(made.blocks.map((b) => [b.type, b.id])) : null
  if (ids) {
    const hand = {hq1: {after: null, boxes: [{block: ids.words, x: 0, y: 0, w: 18, h: 28}, {block: ids.set, x: 20, y: 0, w: 38, h: 18}, {block: ids.next, x: 20, y: 20, w: 18, h: 8}]}}
    await page.evaluate(async ([A, id, hand]) => { await fetch(`${A}/updates/${id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({layout_json: JSON.stringify({seed: 7, pages: {}, locks: [], phoneSeed: 7, hand})})}) }, [A, made.id, hand])
    await page.click('#bar [data-room="gristmill-bakery"]')
    await page.click('#bar [data-room="halfmoon-coffee"]')
    await page.waitForSelector('#room .fr[data-key="2:hq1"]', {timeout: 20000}).catch(() => {})
    await page.waitForTimeout(300)
    const sel = '#room .fr[data-key^="2:hq1"]'
    check(tag('hand page: it is drawn'), (await page.$$(sel)).length >= 1)
    const bad = await page.$$eval(sel, (frs) => {
      const out = []
      for (const fr of frs) {
        const els = [...fr.children].filter((e) => e.matches('[data-piece]'))
        const rs = els.map((e) => e.getBoundingClientRect())
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
          const a = rs[i], b = rs[j]
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${fr.dataset.key}: ${els[i].dataset.piece} x ${els[j].dataset.piece}`)
        }
      }
      return out
    })
    check(tag('hand page: pieces never overlap'), bad.length === 0, bad.join(' | '))
    const spill = await page.$$eval(`${sel} [data-piece]:not([data-piece="set"]):not([data-piece="media"])`, (els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.closest('.fr').dataset.key} ${e.dataset.piece}`))
    check(tag('hand page: no text spills out of its piece'), spill.length === 0, spill.join(' | '))
    check(tag('hand page: everything stays inside its page'), await page.$$eval(sel, (frs) => frs.every((fr) => { const F = fr.getBoundingClientRect(); return [...fr.querySelectorAll('[data-piece], .cell, .pc')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= F.left - 1 && r.right <= F.right + 1 && r.top >= F.top - 1 && r.bottom <= F.bottom + 1 }) })))
    check(tag('hand page: it is the window'), await page.$$eval(sel, (frs) => frs.every((fr) => { const r = fr.getBoundingClientRect(); return r.width >= innerWidth - 1 && Math.abs(r.height - Math.max(innerHeight, 448)) <= 2 })))
  } else {
    check(tag('hand page: the demo update has a running order'), false)
  }
  check(tag('no page errors (hand page)'), errors.length === 0, errors.join(' | '))
  await page.close()
}

// ---- desktop: the closed room and a room before signing ---------------------------------------------------
{
  const {page, errors} = await open({width: 1280, height: 900}, 'gristmill-bakery')
  const html = await page.innerHTML('#room')
  check(tag('closed: files, no Pick, no Yes/No'), html.includes('files.zip') && !/data-(pick|answer|change)=/.test(html))
  if (!(await page.$('#room [data-tile]'))) await page.click('#room [data-show]')
  await page.click('#room [data-tile]')
  check(tag('closed: the viewer offers no Pick'), !!(await page.$('.room-viewer')) && !(await page.$('.room-viewer [data-pick]')))
  await page.keyboard.press('Escape')
  const spill = await page.$$eval('#room .room-deck [data-piece]:not([data-piece="set"]):not([data-piece="media"])', (els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).length)
  check(tag('closed: no text spills'), spill === 0)
  check(tag('no page errors (closed)'), errors.length === 0, errors.join(' | '))
  await page.close()
}
{
  const {page, errors} = await open({width: 1280, height: 900}, 'northline-supply')
  check(tag('before signing: a Loom and a mood board, no pitch page'), !!(await page.$('#room [data-piece="video"]')) && (await page.$$('#room [data-tile^="1:"]')).length === 5 && !(await page.$('#room a[href^="/work/"]')))
  check(tag('no page errors (before signing)'), errors.length === 0, errors.join(' | '))
  await page.close()
}

// ---- phone: Halfmoon ---------------------------------------------------------------------------
{
  const {page, errors} = await open({width: 390, height: 844}, 'halfmoon-coffee')
  check(tag('phone draws the scroll, not the deck'), !!(await page.$('#room .ph')) && !(await page.$('#room .fr')))
  check(tag('phone: no sideways scroll'), await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  check(tag('phone: the newest update leads, the earlier one is listed'), await page.evaluate(() => !!document.querySelector('#u2') && !document.querySelector('#u1') && !!document.querySelector('[data-show="1"]')))
  check(tag('phone: sketches contained'), await page.$$eval('#room .ph .cell img, #room .ph .pc img, #room .ph .pmed img', (is) => is.length > 0 && is.every((i) => getComputedStyle(i).objectFit === 'contain')))
  if (shots) await page.screenshot({path: `${shots}/phone-${engine}.png`, fullPage: true})
  await page.evaluate(() => scrollTo(0, 2400))
  await page.waitForTimeout(150)
  check(tag('phone: the strip stays at the top'), await page.evaluate(() => { const r = document.querySelector('#room .pbar').getBoundingClientRect(); return r.top >= -1 && r.top < 120 && r.bottom > 0 }))
  await page.click('#room [data-menu]')
  check(tag('phone: Menu lists all 7 phases'), (await page.$$('.room-menu .rp')).length >= 7)
  await page.click('.room-menu [data-close]')
  check(tag('phone: Close closes the menu'), !(await page.$('.room-menu')))
  await page.click('#room .ph [data-tile]')
  check(tag('phone: a sketch opens full screen'), await page.evaluate(() => { const r = document.querySelector('.room-viewer')?.getBoundingClientRect(); return !!r && r.width >= innerWidth - 1 && r.height >= innerHeight - 1 }))
  await page.click('.room-viewer [data-close]')
  await page.click('#room .ph [data-answer][data-v="no"]')
  await page.waitForFunction(() => document.querySelector('#room .ph')?.textContent.includes('You said no.'), null, {timeout: 5000}).catch(() => {})
  check(tag('phone: No -> You said no.'), (await page.textContent('#room .ph')).includes('You said no.'))
  check(tag('phone: still no sideways scroll'), await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  check(tag('no page errors (phone)'), errors.length === 0, errors.join(' | '))
  await page.close()
}

await browser.close()
done()
