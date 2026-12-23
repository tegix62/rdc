/*
  Random use of the Rooms tool: any button that shows, typing in any box, selects, checkboxes, Escape, another room, the client's
  view and back, at a computer's and a phone's size, on the demo's sample rooms (node scripts/build-rooms-demo.mjs first).
  After every step: no error on the page, nothing sideways on a phone, no "undefined" or "NaN" in the words, the tool still there.
  A run is its seed. Nothing here reaches a real room.
  Usage: node scripts/stress-rooms.mjs [--seeds 1-6] [--steps 60] [--size phone] [--at 3] [--shots dir]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as playwright from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const [from, to = from] = arg('seeds', '1-6').split('-').map(Number)
const STEPS = Number(arg('steps', 60)), onlySize = arg('size', '')
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch()

async function run(seed) {
  const phone = onlySize ? onlySize === 'phone' : seed % 2 === 1
  let a = (seed * 104729) % 2147483647 || 1
  const rnd = () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646 }
  const page = await browser.newPage(phone ? {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true} : {viewport: {width: 1440, height: 900}})
  await page.route(/^https?:/, (r) => r.abort())
  const errors = [], did = []
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).split('\n').slice(0, 3).join(' ')))
  page.on('dialog', (d) => d.accept().catch(() => {}))
  page.on('filechooser', () => {})
  let bad = ''
  try {
    await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
    await page.waitForTimeout(2500)
    await page.click('#bar [data-view="studio"]')
    await page.waitForTimeout(700)
    for (let i = 0; i < STEPS && !bad; i++) {
      const r = rnd()
      if (r < 0.04) { await page.keyboard.press('Escape'); did.push('Escape') }
      else if (r < 0.07) { await page.click('#bar [data-view="client"]', {timeout: 1500}).catch(() => {}); await page.waitForTimeout(400); await page.click('#bar [data-view="studio"]', {timeout: 1500}).catch(() => {}); did.push('client and back') }
      else {
        /* what is on the screen and on top, so a person could press it */
        const all = await page.locator('button:visible, select:visible, input:visible, textarea:visible, summary:visible, [role="button"]:visible').elementHandles()
        const up = []
        for (const h of all) if (await h.evaluate((e) => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !e.closest('#bar') && !e.disabled && b.width > 0 && !!t && (e.contains(t) || t.contains(e)) }).catch(() => false)) up.push(h)
        if (!up.length) { await page.mouse.wheel(0, 300); did.push('scroll'); continue }
        const h = up[Math.floor(rnd() * up.length)]
        const what = await h.evaluate((e) => ({tag: e.tagName, type: e.type, name: (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').replace(/\s+/g, ' ').slice(0, 40)})).catch(() => null)
        if (!what) continue
        did.push(`${what.tag} ${what.name}`)
        if (what.tag === 'SELECT') { const n = await h.evaluate((e) => e.options.length); await h.selectOption({index: Math.floor(rnd() * n)}, {timeout: 1500}).catch(() => {}) }
        else if (what.tag === 'TEXTAREA' || (what.tag === 'INPUT' && !['checkbox', 'radio', 'file', 'range', 'color'].includes(what.type))) { await h.fill(['', 'Soft shapes, two weights', 'x'.repeat(140), '3', '2026-12-30'][Math.floor(rnd() * 5)], {timeout: 1500}).catch(() => {}); if (rnd() < 0.5) await page.keyboard.press('Tab') }
        else await (phone ? h.tap({timeout: 1500}) : h.click({timeout: 1500})).catch(() => {})
      }
      await page.waitForTimeout(140)
      const s = await page.evaluate(() => ({over: document.documentElement.scrollWidth - innerWidth, words: document.body.innerText.match(/.{0,30}\b(undefined|NaN|\[object Object\])\b.{0,20}/)?.[0] ?? '', there: !!document.querySelector('[data-rooms-root]')}))
      if (errors.length) bad = `error: ${errors[0]}`
      else if (s.words) bad = `words: ${s.words}`
      else if (!s.there) bad = 'the tool is gone'
      else if (phone && s.over > 1) bad = `sideways by ${s.over}`
    }
  } catch (e) { bad = `stopped: ${e.message.split('\n')[0]}` }
  if (bad && arg('shots')) await page.screenshot({path: path.join(arg('shots'), `rooms-${seed}.png`)}).catch(() => {})
  console.log(`${bad ? 'FAIL' : 'ok   '} seed ${seed}  ${phone ? 'phone' : 'computer'}  ${did.length} steps${bad ? `\n      ${bad.slice(0, 500)}\n      last: ${did.slice(-6).join(' > ')}` : ''}`)
  await page.close()
  return !bad
}
const seeds = Array.from({length: to - from + 1}, (_, i) => from + i), results = []
await Promise.all(Array.from({length: Number(arg('at', 3))}, async () => { while (seeds.length) results.push(await run(seeds.shift())) }))
await browser.close()
const failed = results.filter((x) => !x).length
console.log(failed ? `\n${failed} of ${results.length} runs failed` : '\nall runs clean')
process.exit(failed ? 1 : 0)
