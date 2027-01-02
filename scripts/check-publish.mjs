/*
  Publish, all the way through, without publishing: pages, posts, case studies and Home as somebody left them in the Pages
  tool are taken as published, the site is built from them, and the site is held against what Pages showed: every picture
  and every paragraph is there, in the same order, in the same place and as wide. Nothing is read from or written to Sanity.
  Usage: node scripts/stress-pages.mjs --data all.json --size desk --seeds 0-7 --keep dir   (used pages; or none, for the pages as they are)
         node scripts/check-publish.mjs --data all.json [--used dir] [--shots dir]
  all.json: every published document of the dataset, the pictures' own too.
*/
import http from 'node:http'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {siteFromFile} from './lib/site-from-file.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const read = JSON.parse(await readFile(arg('data'), 'utf8'))
const all = (Array.isArray(read) ? read : read.result).filter((d) => !d._id.startsWith('drafts.'))
let failed = 0
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${detail && !ok ? ` - ${detail}` : ''}`) }

/* the pages as they were left */
const used = arg('used') ? await Promise.all((await readdir(arg('used'))).filter((f) => f.endsWith('.json')).map(async (f) => JSON.parse(await readFile(path.join(arg('used'), f), 'utf8')).doc)) : []
const pub = new Map(all.map((d) => [d._id, d]))
for (const d of used) pub.set(d._id.replace('drafts.', ''), {...d, _id: d._id.replace('drafts.', '')})

const js = await buildPagesTool(root, 'pages-tool-publish')
const browser = await playwright.chromium.launch()
const PIC = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#8fa5e6"/></svg>'

/* every picture and every paragraph under one element: what it is, and where, as parts of the width */
const SEE = (sel) => {
  const page = document.querySelector(sel), at = page.getBoundingClientRect(), out = []
  const put = (what, r, dash = false, clip = false) => { if (r.width > 1 && r.height > 1) out.push({what, dash, clip, x: (r.x - at.x) / at.width, w: r.width / at.width, y: (r.y - at.y) / at.width}) }
  for (const i of page.querySelectorAll('img')) { const h = (i.currentSrc || i.src).match(/([0-9a-f]{40})-/)?.[1]; if (h && !i.closest('[data-home-face="homeWorkSection"]') && getComputedStyle(i).visibility !== 'hidden') put(`picture ${h.slice(0, 10)}`, i.getBoundingClientRect(), false, !!i.closest('[data-row]')?.querySelector('[data-kind="video"]')) }
  for (const v of page.querySelectorAll('video[poster]')) { const h = v.poster.match(/([0-9a-f]{40})-/)?.[1]; if (h) put(`picture ${h.slice(0, 10)}`, v.getBoundingClientRect()) }
  const words = new Map(), walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const n = walk.currentNode
    if (!n.data.trim() || n.parentElement.closest('style, script, noscript, svg, [data-chooser], [data-add-zone], button, [data-home-face="homeWorkSection"]')) continue
    let e = n.parentElement
    while (e !== page && /^inline/.test(getComputedStyle(e).display)) e = e.parentElement
    if (getComputedStyle(e).visibility === 'hidden') continue
    words.set(e, [...(words.get(e) ?? []), n])
  }
  for (const [, l] of words) { const g = document.createRange(); g.setStartBefore(l[0]); g.setEndAfter(l[l.length - 1]); { const t = l.map((n) => n.data).join('').replace(/\s+/g, ' ').trim(); put(`“${t.replace(/^[–•]\s*/, '').slice(0, 60)}”`, g.getBoundingClientRect(), /^[–•]/.test(t)) } }
  return {seen: out, wide: at.width}
}

async function tool() {
  const p = await browser.newPage({viewport: {width: 1440, height: 1000}})
  p.setDefaultTimeout(8000)
  await p.route('**/*', (r) => (r.request().url() === 'https://tool.test/' ? r.fulfill({contentType: 'text/html', body: '<meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id="app" style="height:100vh"></div>'}) : /\.(woff2?)/.test(r.request().url()) ? r.abort() : r.fulfill({contentType: 'image/svg+xml', body: PIC})))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = Object.fromEntries(d.filter((x) => !/^sanity\./.test(x._type)).map((x) => [x._id, x])); window.__assets = d.filter((x) => /^sanity\./.test(x._type)) }, [...pub.values()])
  await p.addScriptTag({content: js})
  await p.waitForTimeout(800)
  return p
}
const LINK = (d) => (d._type === 'blogPost' ? `/blog/${d.slug.current}/` : d._type === 'caseStudy' ? `/work/${d.slug.current}/` : d.slug.current === 'home' ? '/' : `/${d.slug.current}/`)
const looked = [...pub.values()].filter((d) => (d._type === 'page' && ['home', 'about'].includes(d.slug?.current)) || d._type === 'blogPost' || (d._type === 'caseStudy' && d.pageType !== 'Grid Item' && d.sections?.length))

const p = await tool(), inPages = new Map()
/* a new post, case study and page, made by the plus in the list, with words typed in them */
const wait = (ms = 250) => p.waitForTimeout(ms)
for (const [type, title] of [['blogPost', 'Made in Pages, a post'], ['caseStudy', 'Made in Pages, a case study'], ['page', 'Made in Pages, a page']]) {
  if (!(await p.locator('[data-page-list]').count())) { await p.locator('[data-back]').first().click(); await wait() }
  await p.locator(`[data-page-list] [data-new="${type}"]`).click(); await p.waitForSelector('[data-page]'); await wait()
  await p.keyboard.type(title); await p.locator('[data-settings-close]').click(); await wait()
  if (await p.locator('[data-add-zone]').count()) await p.locator('[data-add-zone]').first().click()
  else { const b = await p.locator('[data-page]').boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + 60) }
  await wait(); await p.locator('[data-choose="text"]').click(); await wait()
  await p.keyboard.type(`Words of ${title}`); await p.evaluate(() => document.activeElement?.blur()); await wait()
  await p.locator('[data-publish]').click(); await wait()
  const made = await p.evaluate((t) => Object.values(window.__docs).find((d) => d.title === t), title)
  check(`${title}: Publish takes it`, !!made && (await p.evaluate(() => (window.__publishes ?? []).flat().join())).includes(made._id.replace('drafts.', '')), JSON.stringify(made)?.slice(0, 300))
  if (!made) continue
  const doc = {...made, _id: made._id.replace('drafts.', '')}
  pub.set(doc._id, doc); looked.push(doc)
  await p.evaluate((d) => { window.__docs[d._id] = d }, doc)
}
for (const d of looked) {
  await p.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, d._id)
  await p.waitForSelector('[data-page]')
  await p.waitForTimeout(700)
  /* a case study or a page is the site's own drawing, in a frame of Pages: that is what is read */
  const site = await p.$('[data-page][data-drawn] iframe[data-site]')
  const drawn = site && await site.contentFrame()
  inPages.set(d._id, drawn ? {...await drawn.evaluate(SEE, 'main'), screen: await drawn.evaluate(() => innerWidth)} : await p.evaluate(SEE, '[data-page]'))
  if (arg('shots')) { await mkdir(arg('shots'), {recursive: true}); await p.screenshot({path: path.join(arg('shots'), `${d.slug.current}-pages.png`)}) }
}
await p.close()

const out = path.join(root, 'dist-publish')
await siteFromFile(root, [...pub.values()], out)
const T = {css: 'text/css', js: 'text/javascript', html: 'text/html; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml'}
const server = http.createServer(async (q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; try { const b = await readFile(path.join(out, f)); r.writeHead(200, {'Content-Type': T[f.split('.').pop()] ?? 'application/octet-stream'}); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise((r) => server.listen(0, r))
const s = await browser.newPage({viewport: {width: 1440, height: 1000}})
await s.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.request().resourceType() === 'image' ? r.fulfill({contentType: 'image/svg+xml', body: PIC}) : r.abort()))
const report = {}
for (const d of looked) {
  /* the site in a window as wide as the one Pages drew it for: widths that follow the window are then the same */
  await s.setViewportSize({width: inPages.get(d._id).screen ?? 1440, height: 1000})
  const res = await s.goto(`http://localhost:${server.address().port}${LINK(d)}`)
  const name = d.slug.current
  if (!res.ok()) { check(`${name}: is on the site`, false, String(res.status())); continue }
  await s.addStyleTag({content: '*{animation:none!important;transition:none!important}'})
  await s.waitForTimeout(400)
  report[name] = {pages: inPages.get(d._id), site: await s.evaluate(SEE, 'main')}
  if (arg('shots')) await s.screenshot({path: path.join(arg('shots'), `${name}-site.png`), fullPage: true})
}
if (arg('shots')) await writeFile(path.join(arg('shots'), 'report.json'), JSON.stringify(report))
/* Pages draws a page at its own width, the site at the screen's: one scale and one start for a whole page, then each piece */
/* Home's own pieces are laid out by the site's rules for Home, in both: held to what is there and its order */
const NAMES = new Set(['“Video”', '“Achievements”', '“Case studies”']) // Pages says what a piece is where it does not draw it
const middle = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)]
for (const [n, r] of Object.entries(report)) {
  const px = (l, w) => l.map((v) => ({what: v.what, dash: v.dash, clip: v.clip, x: v.x * w, y: v.y * w, w: v.w * w}))
  const mine = px(r.pages.seen, r.pages.wide).filter((v) => !NAMES.has(v.what)).sort((a, b) => a.y - b.y || a.x - b.x), site = px(r.site.seen, r.site.wide)
  const gone = mine.filter((a) => !site.some((b) => b.what === a.what))
  check(`${n}: all ${mine.length} pieces of it are on the site`, mine.length > 0 && !gone.length, `${gone.length} are not: ${gone.slice(0, 5).map((g) => g.what).join(', ')}`)
  /* the scale: by the pictures' own widths, else by how far apart pieces stand */
  const alone = (l, a) => l.filter((b) => b.what === a.what).length === 1
  const once = mine.filter((a) => alone(mine, a) && alone(site, a)).map((a) => [a, site.find((b) => b.what === a.what)])
  const slopes = once.flatMap(([a, b], i) => once.slice(i + 1).filter(([c]) => Math.abs(c.x - a.x) > 150).map(([c, d]) => (d.x - b.x) / (c.x - a.x)))
  const pics = once.filter(([a]) => /^picture/.test(a.what)).map(([a, b]) => b.w / a.w)
  const k = pics.length ? middle(pics) : slopes.length ? middle(slopes) : 1, start = once.length ? middle(once.map(([a, b]) => b.x - a.x * k)) : 0
  /* the same words or picture twice: each is held against its own */
  const taken = new Set()
  const pairs = mine.flatMap((a) => { const far = (b) => (Math.abs(b.x - start - a.x * k) > 8 ? 1 : 0), b = site.filter((b) => b.what === a.what && !taken.has(b)).sort((b, c) => far(b) - far(c) || b.y - c.y)[0]; if (b) taken.add(b); return b ? [[a, b]] : [] })
  /* a list's dash is part of the words in Pages and hangs beside them on the site: the words then start later */
  const clips = pairs.filter(([a]) => a.clip).length
  if (clips) console.log(`      ${n}: ${clips} picture(s) beside a video are held to being there and in order only: a video file sizes itself on the site`)
  const off = pairs.filter(([a, b]) => !a.clip && ((!a.dash && Math.abs(b.x - start - a.x * k) > 8) || (/^picture/.test(a.what) && Math.abs(b.w - a.w * k) > 10)))
  if (n !== 'home') check(`${n}: each in its place across the page, as wide as it was`, !off.length, `${off.length} of ${pairs.length} (scale ${k.toFixed(3)}): ${off.slice(0, 5).map(([a, b]) => `${a.what.slice(0, 34)} ${Math.round(a.x * k + start)} wide ${Math.round(a.w * k)}, on the site ${Math.round(b.x)} wide ${Math.round(b.w)}`).join('; ')}`)
  const late = pairs.flatMap(([a, b], i) => pairs.slice(i + 1).filter(([c, d]) => c.y - a.y > 30 && d.y < b.y - 4).map(([c]) => `${c.what.slice(0, 30)} above ${a.what.slice(0, 30)}`))
  check(`${n}: in the same order down the page`, !late.length, late.slice(0, 4).join('; '))
}
await browser.close(); server.close()
process.exit(failed ? 1 : 0)
