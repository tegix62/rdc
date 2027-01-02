/*
  Random use of the Pages tool: clicks, typing, drags, resizes, Shuffle, grids, adding, removing, Undo and Redo, failed
  saves, leaving and coming back, on real documents, at a computer's and a phone's size. After every step:
    no error on the page, nothing covers anything it did not cover at the start, nothing hangs on the pointer,
    moving things loses no word and no picture, and words typed are saved.
  At the end: what is reopened looks as it was left, Undo all the way is the start, Redo all the way is the end.
  A run is its seed: the same seed does the same things. Nothing here touches Sanity.
  BROWSER=webkit runs it in Safari's engine.
  Usage: node scripts/stress-pages.mjs --data docs.json [--seeds 1-12] [--steps 40] [--only home] [--size phone] [--at 3]
         [--keep dir]  the page each run ends with, as saved and as shown (check-publish.mjs puts them on the site)
  docs.json: the dataset's page, siteSettings, caseStudy and blogPost documents (an array, or {result: [...]}).
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile, writeFile} from 'node:fs/promises'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const read = JSON.parse(await readFile(arg('data'), 'utf8'))
const all = Array.isArray(read) ? read : read.result
const [from, to = from] = arg('seeds', '1-12').split('-').map(Number)
const STEPS = Number(arg('steps', 40)), AT_ONCE = Number(arg('at', 3))
const only = arg('only', ''), onlySize = arg('size', '')
const docs = all.filter((d) => !d._id.startsWith('drafts.') && ((d._type === 'page' && ['home', 'about'].includes(d.slug?.current)) || d._type === 'blogPost' || (d._type === 'caseStudy' && d.pageType === 'Case Study')))
  .filter((d) => !only || d._id === only || d.slug?.current?.includes(only))
const js = arg('tool') ? await readFile(arg('tool'), 'utf8') : await buildPagesTool(root, 'pages-tool-stress')
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch() // or webkit, Safari's engine

const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v)
const canon = (d) => JSON.stringify(sort(Object.fromEntries(Object.entries(d ?? {}).filter(([k]) => !k.startsWith('_')))))
/* every word and every picture the document shows, in no order */
const contents = (d) => {
  const out = []
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v._ref === 'string') out.push(v._ref); if (v._type === 'span') out.push(v.text); Object.values(v).forEach(walk) } }
  walk(d?.body ?? null); walk(d?.sections ?? null)
  return out.filter(Boolean).sort().join('\n')
}

/* a stand-in the size its name says: the site's drawing gives a picture its file's own size, and one that fails to load
   is drawn as a broken mark, at a size that depends on when it failed */
const picture = (r) => { const [, w, h] = /-(\d+)x(\d+)\./.exec(r.request().url()) ?? []; return w ? r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8fa5e6"/></svg>`}) : r.abort() }

async function run(seed) {
  const doc = docs[seed % docs.length]
  const phone = onlySize ? onlySize === 'phone' : seed % 2 === 1
  let a = (seed * 104729) % 2147483647 || 1
  const rnd = () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646 }
  const pick = (l) => l[Math.floor(rnd() * l.length)]
  const ctx = await browser.newContext(phone ? {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true} : {viewport: {width: 1440, height: 1000}})
  const p = await ctx.newPage()
  p.setDefaultTimeout(4000)
  const other = all.find((d) => d._type === 'page' && !d._id.startsWith('drafts.') && d._id !== doc._id)._id // where 'leaving' goes
  const did = [], bad = []
  const wrong = (what) => { if (bad.length < 6) bad.push(`${what}  <- ${did.slice(-4).join(' > ')}`) }
  p.on('pageerror', (e) => wrong(`error on the page: ${e.message.slice(0, 160)}`))
  await p.route('**/*', (r) => (r.request().url() === 'https://tool.test/' ? r.fulfill({status: 200, contentType: 'text/html', body: `<meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${phone ? 844 : 1000}px"></div>`}) : picture(r)))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, id, s]) => { let a = s + 7; Math.random = () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646 }; window.__docs = Object.fromEntries(d.map((x) => [x._id, x])); window.__route = {docId: id} }, [all, doc._id, seed])
  /* what the page heard, said when a piece hangs */
  await p.evaluate(() => { window.__heard = []; for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'dragstart', 'dragend', 'mouseup', 'blur']) window.addEventListener(k, (e) => { const l = window.__heard, w = `${k}:${e.target?.tagName ?? 'window'}${e.buttons ?? ''}`; if (l[l.length - 1] !== w) l.push(w); if (l.length > 40) l.shift() }, true) })
  await p.addScriptTag({content: js})
  const wait = async (ms = 60) => { await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => Promise.race([Promise.allSettled(document.getAnimations().map((x) => x.finished)), new Promise((q) => setTimeout(q, 600))]).then(() => requestAnimationFrame(r))))); await p.waitForTimeout(ms) }
  await p.waitForSelector('[data-page]'); await wait(500)
  const now = () => p.evaluate((id) => window.__docs['drafts.' + id] ?? window.__docs[id], doc._id)
  const look = () => p.evaluate(() => {
    const page = document.querySelector('[data-page]')
    if (!page) return null
    const at = page.getBoundingClientRect(), els = [...page.querySelectorAll('[data-item], [data-cell]')]
    return {items: els.map((e, i) => { const r = e.getBoundingClientRect(); return {k: e.dataset.item ?? e.dataset.piece ?? String(i), strip: !!e.closest('[data-strip]'), x: Math.round(r.x - at.x), y: Math.round(r.y - at.y), w: Math.round(r.width), h: Math.round(r.height)} }), text: page.innerText.replace(/\s+/g, ' ').trim(), wide: Math.round(at.width), moving: !!document.querySelector('[data-moving]')}
  })
  const covers = (l) => new Set((l?.items ?? []).flatMap((a, i) => (a.strip ? [] : l.items.slice(i + 1).filter((b) => !b.strip && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 4 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 4).map((b) => [a.k, b.k].sort().join(' and ')))))
  const same = (a, b) => { if (!a || !b) return 'no page'; if (a.text !== b.text) return 'the words differ'; if (a.items.length !== b.items.length) return `${a.items.length} pieces, then ${b.items.length}`; const o = a.items.findIndex((x, i) => (x.strip ? ['y', 'w', 'h'] : ['x', 'y', 'w', 'h']).some((k) => Math.abs(x[k] - b.items[i][k]) > 2)); return o < 0 ? '' : `piece ${a.items[o].k} at ${Object.values(a.items[o]).slice(2)} then ${Object.values(b.items[o]).slice(2)}` }
  const go = async (id) => { await p.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, id); await wait(250) }
  /* a place on something that is on the screen and not under something else */
  const spot = async (sel) => p.evaluate(([sel, r1, r2, r3]) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 6 && r.height > 6 && r.bottom > 70 && r.top < innerHeight - 70 && r.right > 0 && r.left < innerWidth })
    for (let i = 0; i < 6 && els.length; i++) {
      const e = els[Math.floor(((r1 + i * 0.17) % 1) * els.length)], r = e.getBoundingClientRect()
      const x = Math.max(2, r.left) + (Math.min(innerWidth - 2, r.right) - Math.max(2, r.left)) * (0.15 + 0.7 * r2), y = Math.max(66, r.top) + (Math.min(innerHeight - 66, r.bottom) - Math.max(66, r.top)) * (0.15 + 0.7 * r3)
      const hit = document.elementFromPoint(x, y)
      if (e.contains(hit) && !hit.closest('[data-project]')) return {x, y} // a project in Home's open chooser is a choice, not a piece
    }
    return null
  }, [sel, rnd(), rnd(), rnd()])
  const press = async (s) => (phone ? p.touchscreen.tap(s.x, s.y) : p.mouse.click(s.x, s.y))
  const button = async (sel) => { const s = await spot(sel); if (!s) return false; await press(s); return true }
  const leave = async () => { await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('Escape') }
  const PIECE = '[data-page] [data-item], [data-page] [data-cell]', WORDS = '[data-page] [data-para], [data-page] p[data-key], [data-line]'
  let token = 0
  /* kind: keeps = the contents may not change; types = a word of its own goes in; free = anything */
  const DO = {
    scroll: ['keeps', 3, async () => { await p.evaluate((r) => { const c = document.querySelector('[data-canvas], [data-page-area] [style*="overflow"]'); if (c) c.scrollTop = r * c.scrollHeight }, rnd()) }],
    drag: ['keeps', phone ? 0 : 5, async () => { const s = await spot(PIECE); if (!s) return; await p.mouse.move(s.x, s.y); await p.mouse.down(); await p.mouse.move(rnd() * 1440, 60 + rnd() * 930, {steps: pick([1, 4, 20])}); await p.mouse.up() }],
    resize: ['keeps', phone ? 0 : 2, async () => { const s = await spot('[data-handle]'); if (!s) return; await p.mouse.move(s.x, s.y); await p.mouse.down(); await p.mouse.move(s.x + (rnd() - 0.5) * 900, s.y + (rnd() - 0.5) * 600, {steps: 8}); await p.mouse.up() }],
    shuffle: ['keeps', 2, async () => button('[data-shuffle]')],
    grid: ['keeps', 1, async () => button('[data-grid-choice]')],
    free: ['keeps', 1, async () => button('[data-free]')],
    deal: ['keeps', phone ? 0 : 1, async () => button('[data-deal], [data-deal-rows]')],
    pick: ['keeps', 3, async () => button(PIECE)],
    margin: ['keeps', 1, async () => press({x: phone ? 3 : 10, y: 400})],
    escape: ['keeps', 1, async () => p.keyboard.press('Escape')],
    phoneBeside: ['keeps', phone ? 0 : 1, async () => button('[data-beside]')],
    view: ['keeps', phone ? 1 : 0, async () => button('[data-view]')],
    away: ['keeps', 1, async () => { await go(other); await go(doc._id) }],
    type: ['types', 5, async () => { const s = await spot(WORDS); if (!s) return null; await press(s); await wait(60); if (!(await p.evaluate(() => document.activeElement?.isContentEditable))) return null; const w = `zq${++token}x`; did.push(await p.evaluate(() => document.activeElement.dataset.line ?? document.activeElement.dataset.para ?? 'words')); await p.keyboard.press(pick(['End', 'Home'])); await p.keyboard.type(` ${w} `); if (rnd() < 0.3) { await p.keyboard.press('Enter'); await p.keyboard.type('more') } const how = pick(['leave', 'margin', 'away']); did.push(how); if (how === 'leave') await leave(); else if (how === 'margin') await press({x: phone ? 3 : 10, y: 500}); else { await go(other); await go(doc._id) } return w }],
    add: ['free', 2, async () => { if (await button('[data-add-zone], [data-pluses] button, [data-plus-open]')) { await wait(80); await button('[data-choose]') } }],
    remove: ['free', 1, async () => { await button(PIECE); await wait(50); await leave(); await p.keyboard.press('Delete') }],
    undo: ['free', 3, async () => (phone || rnd() < 0.5 ? button('[data-undo]') : p.keyboard.press('ControlOrMeta+z'))],
    redo: ['free', 2, async () => (phone || rnd() < 0.5 ? button('[data-redo]') : p.keyboard.press('ControlOrMeta+Shift+z'))],
    failing: ['keeps', 1, async () => { await p.evaluate(() => { window.__fail = !window.__fail }) }],
  }
  const bag = Object.entries(DO).flatMap(([n, [, w]]) => Array(w).fill(n))
  const start = await look(), startDoc = canon(await now()), first = covers(start)
  try {
    for (let i = 0; i < STEPS && bad.length < 3; i++) {
      const name = pick(bag), [kind, , act] = DO[name]
      const before = await now(), failing = await p.evaluate(() => !!window.__fail || !!document.querySelector('[data-not-saved]')) // an earlier change may still be on its way
      did.push(name)
      const got = await act()
      await wait(80)
      const l = await look()
      if (!l) { wrong('the page is gone'); break }
      if (l.moving) wrong(`a piece hangs on the pointer (heard: ${await p.evaluate(() => window.__heard.slice(-10).join(' '))})`)
      /* the page shows what is saved: every word typed here is on both, or on neither (an unsaved one is only on the page) */
      if (!failing && !(await p.evaluate(() => !!window.__fail || !!document.querySelector('[data-not-saved]') || !!document.activeElement?.isContentEditable))) {
        const words = (t) => [...new Set(t.match(/zq\d+x/g) ?? [])].sort().join()
        const here = words(l.text), held = words(JSON.stringify(await now()))
        if (here !== held) wrong(`the page shows ${here || 'none'} of the words typed, the saved page has ${held || 'none'}`)
      }
      let fresh = [...covers(l)].filter((c) => !first.has(c))
      /* the site's own drawing takes a few frames: what is still covered after them is what counts */
      if (fresh.length) { await wait(1200); const still = covers(await look()); fresh = fresh.filter((c) => still.has(c)) }
      if (fresh.length && !(await p.evaluate(() => document.activeElement?.isContentEditable))) { wrong(`covered: ${fresh.slice(0, 2).join('; ')}`); fresh.forEach((c) => first.add(c)) }
      if (!failing && !(await p.evaluate(() => !!window.__fail))) {
        const after = await now()
        if (kind === 'keeps' && before.sections?.length !== 0 && contents(before) !== contents(after) && canon(before) !== startDoc) { const [b, c] = [contents(before), contents(after)].map((t) => t.split('\n')); wrong(`${name} changed what the page holds: less ${b.filter((x) => !c.includes(x)).slice(0, 3).join('/').slice(0, 90) || 'nothing'}, more ${c.filter((x) => !b.includes(x)).slice(0, 3).join('/').slice(0, 90) || 'nothing'}, ${b.length} then ${c.length}`) }
        if (kind === 'types' && got && !JSON.stringify(after).includes(got)) wrong(`typed ${got} was not saved`)
      }
    }
    /* everything saved, then opened again */
    await leave(); await p.evaluate(() => { window.__fail = false; window.dispatchEvent(new Event('online')) }); await wait(3300)
    if (await p.locator('[data-not-saved]').count()) wrong('still not saved')
    if (!phone && (await p.locator('[data-phone-beside]').count())) await button('[data-beside]')
    await p.evaluate(() => document.querySelectorAll('[data-chooser]').length); await wait(200)
    let n = 0
    const walk = async (sel) => { while (n++ < 400) { const u = p.locator(sel).first(); if (!(await u.count()) || (await u.isDisabled()) || (await u.getAttribute('data-off')) !== null) break; await u.click(); await p.waitForTimeout(25) } await wait(250) }
    await walk('[data-redo]') // a session can stop on an Undo
    const end = await look(), endDoc = await now()
    await go(other); await go(doc._id); await wait(300)
    const again = same(end, await look()); if (again) wrong(`opened again it is not as it was left: ${again}`)
    n = 0; await walk('[data-undo]')
    const back = same(start, await look()); if (back) wrong(`Undo all the way is not the start: ${back}`)
    n = 0; await walk('[data-redo]')
    if (canon(await now()) !== canon(endDoc)) wrong('Redo all the way is not the end')
  } catch (e) { wrong(`stopped: ${e.message.split('\n')[0].slice(0, 160)}`) }
  if (bad.length && arg('shots')) await p.screenshot({path: path.join(arg('shots'), `stress-${seed}.png`)}).catch(() => {})
  if (arg('keep')) await writeFile(path.join(arg('keep'), `${doc.slug?.current}.json`), JSON.stringify({doc: await now(), look: phone ? null : await look()}))
  await ctx.close()
  console.log(`${bad.length ? 'FAIL' : 'ok  '}  seed ${seed}  ${phone ? 'phone' : 'computer'}  ${doc.slug?.current}  ${did.length} steps${bad.map((b) => `\n        ${b}`).join('')}`)
  return bad.length
}

const seeds = Array.from({length: to - from + 1}, (_, i) => from + i)
let failed = 0
await Promise.all(Array.from({length: AT_ONCE}, async () => { while (seeds.length) failed += (await run(seeds.shift())) ? 1 : 0 }))
await browser.close()
console.log(failed ? `\n${failed} run(s) found something` : '\nall runs clean')
process.exit(failed ? 1 : 0)
