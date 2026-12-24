/*
  Whole baselines in rooms (blocks spec §0): on the clickable demo, every line
  of room text, desktop and phone, sits on a half-unit baseline below the top
  of its frame. Sketch tiles, buttons and the video link are left as they are.

  Usage: node scripts/build-rooms-demo.mjs && BROWSER=webkit node scripts/test-rooms-baseline.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const pw = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const engine = process.env.BROWSER || 'chromium'
const browser = await pw[engine].launch()
const tag = (s) => `${s} [${engine}]`
const url = 'file://' + path.join(root, 'dist-demo/rooms-demo.html')

async function open(viewport, slug) {
  const page = await browser.newPage({viewport})
  await page.goto(url)
  // the demo answers the admin API only once it has swapped in its fetch; asked earlier, the call reaches the real site
  await page.waitForFunction(() => !String(window.fetch).includes('[native code]'), null, {polling: 250, timeout: 120000})
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(async () => {
      try { return (await (await fetch('https://rumeaudesign.co/api/rooms-admin/rooms')).json()).some((r) => r.slug === 'gristmill-bakery' && r.status === 'closed') } catch { return false }
    }).catch(() => false)
    if (ok) break
    await page.waitForTimeout(500)
  }
  await page.click(`#bar [data-room="${slug}"]`)
  await page.waitForSelector('#room .fr, #room .ph', {timeout: 20000})
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  return page
}

/* every line of every text block: its baseline's distance from the nearest baseline, in px */
const measure = (frSel, cols) => {
  const out = []
  for (const fr of document.querySelectorAll(frSel)) {
    const top = fr.getBoundingClientRect().top
    const b = fr.getBoundingClientRect().width / cols / 2
    const own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const els = [...fr.querySelectorAll('*')].filter((el) => own(el) && !/^inline/.test(getComputedStyle(el).display) && !el.closest('.cell, .pc, .slotm, .pmed, .vid, .pvid, button, a.vlink') && el.getClientRects().length)
    for (const el of els) {
      const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim())
      const p = document.createElement('i')
      p.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline'
      el.insertBefore(p, t)
      const first = p.getBoundingClientRect().bottom - top
      p.remove()
      const lh = parseFloat(getComputedStyle(el).lineHeight)
      const r = document.createRange(); r.selectNodeContents(el)
      const lines = Math.max(1, Math.round(el.getBoundingClientRect().height / lh)) // line boxes in the block
      for (let k = 0; k < Math.min(lines, 6); k++) {
        const y = first + k * lh
        const off = Math.abs(y - Math.round(y / b) * b)
        out.push({off, at: `${fr.dataset.key || 'ph'} ${el.tagName.toLowerCase()}.${el.className} line ${k + 1}: ${(el.textContent || '').trim().slice(0, 24)}`})
      }
    }
  }
  return out
}

for (const [name, vp, sel, cols] of [['desktop', {width: 1280, height: 900}, '#room .room-deck .fr', 62], ['phone', {width: 390, height: 844}, '#room .ph', 32]]) {
  const page = await open(vp, 'halfmoon-coffee')
  const lines = await page.evaluate(([s, c, f]) => (0, eval)(`(${f})`)(s, c), [sel, cols, measure.toString()])
  const off = lines.filter((l) => l.off > 0.6)
  check(tag(`${name}: some lines measured`), lines.length > 20, `${lines.length}`)
  check(tag(`${name}: every line on the baseline`), off.length === 0, `${off.length} of ${lines.length} off, e.g. ${off.slice(0, 3).map((l) => `${l.at} (${l.off.toFixed(2)}px)`).join('; ')}`)
  // the strip across the top of a page reads as one line: every word in it, buttons included, on the same baseline
  if (name === 'desktop') {
    const spread = await page.evaluate(() => [...document.querySelectorAll('#room .room-deck .fr .strip')].map((st) => {
      const ys = [...st.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((el) => {
        const p = document.createElement('i')
        p.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
        el.insertBefore(p, [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()))
        const y = p.getBoundingClientRect().bottom; p.remove(); return y
      })
      return Math.max(...ys) - Math.min(...ys)
    }))
    check(tag('desktop: the strip is one line'), spread.length > 0 && spread.every((d) => d < 0.6), spread.map((d) => d.toFixed(2)).join(','))
  }
  // the fit run again changes nothing
  const before = await page.evaluate(() => [...document.querySelectorAll('#room *')].map((e) => e.style.translate).join('|'))
  await page.setViewportSize({width: vp.width + 1, height: vp.height}); await page.setViewportSize(vp); await page.waitForTimeout(400)
  const after = await page.evaluate(() => [...document.querySelectorAll('#room *')].map((e) => e.style.translate).join('|'))
  check(tag(`${name}: fitting again does not add up`), before === after)
  await page.close()
}

/* two lines one under the other, each moved to its nearest baseline, never run into each other (24 Dec: a question and its answer, the update and its date) */
{
  const page = await open({width: 1440, height: 900}, 'halfmoon-coffee')
  for (const [width, height] of [[1280, 720], [1440, 900], [1728, 1117], [1920, 1080], [1024, 768], [390, 844]]) {
    await page.setViewportSize({width, height}); await page.waitForTimeout(700)
    const {pairs, bad} = await page.evaluate(() => {
      const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      const bad = []; let pairs = 0
      for (const e of document.querySelectorAll('#room :is(.fr, .ph) *')) {
        const q = e.nextElementSibling
        if (!q || !own(e) || !own(q) || !e.getClientRects().length || !q.getClientRects().length || /inline/.test(getComputedStyle(e).display + getComputedStyle(q).display)) continue
        // the lines of letters themselves, not the boxes: a paragraph split over two columns has one box round both in Safari
        const lines = (x) => { const r = document.createRange(); r.selectNodeContents(x); return [...r.getClientRects()].filter((c) => c.width > 1) }
        const B = q.getBoundingClientRect()
        const lh = parseFloat(getComputedStyle(q).lineHeight)
        const gaps = lines(e).flatMap((a) => lines(q).filter((c) => c.left < a.right && a.left < c.right).map((c) => Math.abs((c.top + c.bottom - a.top - a.bottom) / 2)))
        if (!gaps.length) continue
        pairs++
        const over = 1 - Math.min(...gaps) / lh
        if (over > 0.26) bad.push(`${over.toFixed(2)} of a line: ${e.textContent.slice(0, 24)} / ${q.textContent.slice(0, 24)}`)
        const piece = q.closest('[data-piece]')
        if (piece && B.bottom > piece.getBoundingClientRect().bottom + 1) bad.push(`out of its piece: ${q.textContent.slice(0, 24)}`)
      }
      return {pairs, bad}
    })
    check(tag(`${width}x${height}: no line runs into the next`), pairs > 1 && bad.length === 0, `${pairs} pairs; ${bad.join('; ')}`)
  }
  await page.close()
}

await browser.close()
done()
