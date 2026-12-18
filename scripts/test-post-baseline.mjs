/*
  Posts on a layout sit on a real baseline (Chris, 2026-12-08: "make this real
  according to the thing we set up, not just thin air"). Measured, not asserted
  (layout tool spec: "Baseline snapping must be proven by measurement"):

  - the page's own CSS (src/styles), the page's markup (components/LayoutPost.astro),
    the site's fonts, cells placed by postCells;
  - an inline zero-height probe at the start and the end of every paragraph,
    heading and list item: each sits on a baseline, a whole number of
    baselines (half a lattice unit) below the grid's top, in every text box;
  - independently, the pixels: the bottom of a capital H is where its probe says;
  - no text box overflows, so no row is stretched off the rhythm;
  - at the full frame (1104px) and narrower (960px), where everything scales;
  - below 55rem the post is stacked, as on a phone.
  Usage: node scripts/test-post-baseline.mjs   (BROWSER=firefox or BROWSER=webkit for the others)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import * as pw from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const outdir = path.join(root, 'node_modules', '.cache', 'post-baseline')
await mkdir(outdir, {recursive: true})
await build({
  stdin: {contents: `export * from '${root}/src/lib/layout/postFlow.ts'`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'flow.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const F = await import(path.join(outdir, 'flow.mjs'))
await build({
  stdin: {contents: `import {fitPostPage} from '${root}/src/lib/layout/postBaseline.ts'; window.fitPostPage = fitPostPage`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'fit.js'), bundle: true, format: 'iife', platform: 'browser', logLevel: 'error',
})
const fitJs = await readFile(path.join(outdir, 'fit.js'), 'utf8')

/* the site's stylesheet, in global.css's order */
const global = await readFile(path.join(root, 'src/styles/global.css'), 'utf8')
const parts = [...global.matchAll(/@import '\.\/(parts\/[^']+)';/g)].map((m) => m[1])
const css = (await Promise.all(parts.map((p) => readFile(path.join(root, 'src/styles', p), 'utf8')))).join('\n') + global.replace(/@import[^;]+;/g, '')
const fonts = `
@font-face{font-family:'Gothic A1';font-weight:400;src:url(http://fonts.local/g/gothic-a1-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Gothic A1';font-weight:700;src:url(http://fonts.local/g/gothic-a1-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'Inter Tight Variable';font-weight:100 900;src:url(http://fonts.local/i/inter-tight-latin-wght-normal.woff2) format('woff2')}`

/* a post: words of real length, a heading mid-box, a list, pictures, on Tufte */
const words = (n, seed) => Array.from({length: n}, (_, i) => ['the', 'grid', 'holds', 'Hamburg', 'columns', 'measure', 'of', 'a', 'typographic', 'page', 'and', 'its', 'baseline', 'reads'][(i * 7 + seed) % 14]).join(' ')
const block = (k, text, style = 'normal', extra = {}) => ({_type: 'block', _key: k, style, markDefs: [], ...extra, children: [{_type: 'span', _key: k + 's', text, marks: []}]})
const img = (k) => ({_type: 'image', _key: k, asset: {_type: 'reference', _ref: `image-${k}a1-800x600-jpg`}})
const body = [
  block('p1', 'Hold ' + words(70, 1)), img('i1'), block('p2', 'Here ' + words(55, 2)), block('h1', 'Heading in the box', 'h2'), block('p3', 'Hence ' + words(60, 3)),
  img('i2'), block('l1', 'Hats ' + words(14, 4), 'normal', {listItem: 'bullet', level: 1}), block('l2', 'Hands ' + words(12, 5), 'normal', {listItem: 'bullet', level: 1}),
  block('p4', 'Hours ' + words(80, 6)), img('i3'), block('p5', 'Halls ' + words(50, 7)),
]
const layout = {v: 1, latticeId: 'rail', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 3, image: 3, video: 0, sketches: 0}, unplaced: {}, heightUnits: 110, headerUnits: 0, boxes: [
  {kind: 'text', x: 0, y: 0, w: 28, h: 38, layer: 0, cols: 1},
  {kind: 'image', x: 30, y: 0, w: 28, h: 21, layer: 0, cols: 1},
  {kind: 'image', x: 30, y: 24, w: 8, h: 11, layer: 0, cols: 1},
  {kind: 'text', x: 40, y: 24, w: 18, h: 40, layer: 0, cols: 1},
  {kind: 'text', x: 0, y: 44, w: 28, h: 52, layer: 0, cols: 1},
  {kind: 'image', x: 30, y: 70, w: 28, h: 18, layer: 0, cols: 1},
]}
const {cells} = F.postCells(F.parsePostLayout(JSON.stringify(layout)), body)
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
/* as renderPortableText writes it: p, h2, and runs of list items in one ul */
const html = (items) => {
  let out = ''
  let list = false
  for (const b of items) {
    if (b.listItem && !list) { out += '<ul>'; list = true }
    if (!b.listItem && list) { out += '</ul>'; list = false }
    const t = esc(b.children.map((c) => c.text).join(''))
    out += b.listItem ? `<li>${t}</li>` : /^h\d$/.test(b.style) ? `<${b.style}>${t}</${b.style}>` : `<p>${t}</p>`
  }
  return out + (list ? '</ul>' : '')
}
const cellHtml = cells.map((c) => c.piece.items[0]?._type === 'image'
  ? `<div class="layout-post__cell layout-post__cell--picture" style="${c.style}"><img alt="" style="background:#ddd"></div>`
  : `<div class="layout-post__cell" style="${c.style}"><div class="prose">${html(c.piece.items)}</div></div>`).join('')
const page = (w) => `<!doctype html><html lang="en"><head><style>${css}${fonts}</style></head><body style="margin:0">
<article class="blog-article blog-article--layout" style="width:${w}px;padding:0;margin:0"><div class="layout-post"><div class="layout-post__grid" style="--units:58">${cellHtml}</div></div></article></body></html>`

const engine = process.env.BROWSER ?? 'chromium' // chromium, firefox or webkit (Safari's engine): CI runs all three
const browser = await pw[engine].launch()
console.log(`in ${engine}`)
const fresh = async () => {
  const t = await browser.newPage({viewport: {width: 1300, height: 3000}, deviceScaleFactor: 1})
  await t.route(/fonts\.local/, (r) => {
    const u = r.request().url()
    r.fulfill({path: path.join(root, 'node_modules', u.includes('/i/') ? '@fontsource-variable/inter-tight/files' : '@fontsource/gothic-a1/files', u.split('/').pop())})
  })
  return t
}
let tab = await fresh()
check('the fixture puts text in three boxes', cells.filter((c) => c.piece.items[0]?._type === 'block').length === 3)

for (const [w, script] of [[1104, true], [960, true], [1104, false], [960, false]]) {
  tab = await fresh() // a new page each time: no script or measurement carries over
  await tab.setContent(page(w))
  await tab.evaluate(() => Promise.all(["400 18px 'Gothic A1'", "700 18px 'Inter Tight Variable'"].map((f) => document.fonts.load(f))).then(() => document.fonts.ready))
  if (script) { await tab.addScriptTag({content: fitJs}); await tab.evaluate(() => { window.fitPostPage() }) }
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))) // settled, with or without the script
  /* Without the script the CSS falls back to fixed fractions of the size, which browsers' pixel rounding puts off by
     up to a few pixels (2.1px measured in one Chrome build): approximate, allowed a third of a baseline. With it: exact. */
  const tol = script ? 0.5 : (w / 58 / 2) / 3
  const name = script ? `${w}px` : `${w}px, no script (approximate)`
  const res = await tab.evaluate(() => {
    const grid = document.querySelector('.layout-post__grid')
    const gr = grid.getBoundingClientRect()
    const m = document.createElement('div'); m.style.cssText = 'position:absolute;height:calc(30000 * var(--b))'; grid.appendChild(m); const b = m.getBoundingClientRect().height / 30000 || null; m.remove() // --b as the engine resolves it
    const probe = () => { const s = document.createElement('span'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; return s }
    const lines = []
    for (const el of grid.querySelectorAll('.prose :is(p, h2, h3, li)')) {
      const a = probe(); const z = probe()
      el.prepend(a); el.append(z)
      lines.push({tag: el.tagName, first: a.getBoundingClientRect().bottom - gr.top, last: z.getBoundingClientRect().bottom - gr.top})
    }
    const over = [...grid.querySelectorAll('.layout-post__cell')].filter((c) => c.querySelector('.prose') && c.querySelector('.prose').offsetHeight > c.clientHeight).length // layout heights: the first-line nudge (top) moves nothing
    const cellTops = [...grid.querySelectorAll('.layout-post__cell')].map((c) => c.getBoundingClientRect().top - gr.top)
    const pr = grid.querySelector('.prose'); const cs = getComputedStyle(pr)
    const diag = {top: cs.top, bb: cs.getPropertyValue('--bb'), baseBody: getComputedStyle(grid).getPropertyValue('--base-body'), lh: cs.lineHeight, fs: cs.fontSize, round: CSS.supports('top', 'round(nearest, 10px, 3px)'), roundEm: CSS.supports('top', 'round(nearest, calc(1em + 3px), 4px)'), hyphens: getComputedStyle(grid.querySelector('.prose p')).hyphens || getComputedStyle(grid.querySelector('.prose p')).webkitHyphens, cells: [...grid.querySelectorAll('.layout-post__cell')].map((c) => `${c.style.gridRow || getComputedStyle(c).gridRow}:${(c.getBoundingClientRect().height / (gr.width / 58)).toFixed(2)}`)}
    return {b, unit: gr.width / 58, lines, over, cellTops, display: getComputedStyle(grid).display, diag}
  })
  const bpx = res.b ?? res.unit / 2 // a third of a whole pixel count (03-blog.css): lines are whole pixels in every engine
  const off = (y) => { const r = ((y % bpx) + bpx) % bpx; return Math.min(r, bpx - r) }
  const worst = Math.max(...res.lines.flatMap((l) => [off(l.first), off(l.last)]))
  check(`${name}: the baseline is half a lattice unit, to a sixth of a pixel, and a line is whole pixels (${bpx.toFixed(3)}px)`, res.b !== null && Math.abs(res.b - res.unit / 2) <= 1 / 6 + 1e-3 && Math.abs(res.b * 3 - Math.round(res.b * 3)) < 1e-3, `b ${res.b}`)
  check(`${name}: every line of every text box sits on the baseline (probes within ${tol.toFixed(2)}px)`, res.lines.length >= 8 && worst <= tol, `${res.lines.length} probes, worst ${worst.toFixed(2)}px${worst > tol ? ' | ' + JSON.stringify(res.diag) + ' | in b: ' + res.lines.map((l) => `${l.tag} ${(l.first / bpx).toFixed(2)}/${(l.last / bpx).toFixed(2)}`).join(' ') : ''}`)
  check(`${name}: headings too`, res.lines.filter((l) => l.tag === 'H2').every((l) => off(l.first) <= tol))
  if (process.env.SHOWLINES) console.log(res.lines.map((l) => `${l.tag} ${Math.round((l.last - l.first) / (3 * bpx)) + 1}`).join(" "), JSON.stringify(res.diag.cells))
  check(`${name}: every box starts on a lattice row${script ? '' : ' (approximate: on the baseline at least)'}`, res.cellTops.every((t) => !script ? off(t) <= tol : off(t) <= 0.5 && Math.abs(t / (2 * bpx) - Math.round(t / (2 * bpx))) < 0.02), `tops in units: ${res.cellTops.map((t) => (t / (2 * bpx)).toFixed(3)).join(' ')} | lines: ${res.lines.map((l) => `${l.tag} ${Math.round((l.last - l.first) / (3 * bpx)) + 1}`).join(' ')} | ${JSON.stringify(res.diag)}`)
  check(`${name}: no text box overflows (no row is stretched off the rhythm)`, res.over === 0, `${res.over} over`)

  /* the pixels, independently: the lowest ink of the first capital H in each paragraph is on its probe's baseline */
  const hs = await tab.evaluate(() => [...document.querySelectorAll('.prose p')].slice(0, 4).map((p) => {
    const r = document.createRange(); const t = [...p.childNodes].find((n) => n.nodeType === 3); r.setStart(t, 0); r.setEnd(t, 1)
    const box = r.getBoundingClientRect(); const pr = p.querySelector('span').getBoundingClientRect()
    return {x: box.left, y: box.top, w: box.width, h: box.height, base: pr.bottom, ch: t.textContent.slice(0, 12)}
  }))
  let worstInk = 0
  const inks = []
  for (const h of hs) {
    const shot = await tab.screenshot({clip: {x: Math.floor(h.x), y: Math.floor(h.y), width: Math.ceil(h.w), height: Math.ceil(h.h) + 2}})
    const ink = await tab.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode()
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0)
      const d = g.getImageData(0, 0, im.width, im.height).data
      let low = -1; const art = []
      for (let y = 0; y < im.height; y++) { let row = ''; for (let x = 0; x < im.width; x++) { const v = d[(y * im.width + x) * 4]; if (v < 200) low = y /* grey too: a stem between two pixels is drawn grey in both */; row += v < 110 ? '#' : v < 200 ? '+' : '.' } art.push(row) }
      return {low, art: art.join('/')}
    }, shot.toString('base64')).then((r) => { h.art = r.art; return r.low })
    worstInk = Math.max(worstInk, Math.abs(Math.floor(h.y) + ink + 1 - h.base))
    inks.push(`ink ${Math.floor(h.y) + ink + 1} probe ${h.base.toFixed(2)} clip ${Math.floor(h.y)}+${Math.ceil(h.h) + 2} "${h.ch}"${Math.abs(Math.floor(h.y) + ink + 1 - h.base) > 1 ? " " + h.art : ""}`)
  }
  if (worstInk > 1 && process.env.SHOTS) await tab.screenshot({path: `${process.env.SHOTS}/${engine}-${w}-${script}.png`, fullPage: true})
  check(`${name}: the pixels agree: each capital H stands on its probe's baseline (within 1px)`, hs.length === 4 && worstInk <= 1, `worst ${worstInk.toFixed(2)}px${worstInk > 1 ? ' | ' + inks.join('; ') : ''}`)
}

/* a box whose words run a line longer than its rows (as WebKit set one paragraph of this fixture): the script pads
   it to whole rows, so the boxes below stay on the lattice; without it they slip half a unit */
for (const script of [false, true]) {
  tab = await fresh()
  await tab.setContent(page(1104))
  await tab.evaluate(() => Promise.all(["400 18px 'Gothic A1'", "700 18px 'Inter Tight Variable'"].map((f) => document.fonts.load(f))).then(() => document.fonts.ready))
  await tab.evaluate(() => { const ps = [...document.querySelectorAll('.layout-post__cell .prose')].map((x) => x.querySelector('p:last-child')).filter(Boolean); for (const q of ps) q.textContent += ' One more sentence, long enough to need a line of its own in any of these boxes, and then some.' })
  if (script) { await tab.addScriptTag({content: fitJs}); await tab.evaluate(() => { window.fitPostPage() }) }
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const tops = await tab.evaluate(() => {
    const g = document.querySelector('.layout-post__grid'); const gr = g.getBoundingClientRect()
    const m = document.createElement('div'); m.style.cssText = 'position:absolute;height:calc(2000 * var(--b))'; g.appendChild(m); const row = m.getBoundingClientRect().height / 1000; m.remove()
    return [...g.querySelectorAll('.layout-post__cell')].map((c) => (c.getBoundingClientRect().top - gr.top) / row)
  })
  const offRow = Math.max(...tops.map((t) => Math.abs(t - Math.round(t))))
  if (script) check('a box that runs over is padded to whole rows: every box below is still on the lattice', offRow < 0.02, tops.map((t) => t.toFixed(3)).join(' '))
  else check('(the test can tell: without the script a box that runs over puts the boxes below off the lattice)', offRow > 0.2, tops.map((t) => t.toFixed(3)).join(' '))
}

/* the overlay Chris can check by eye (?baseline): the lines drawn are where the text's baselines are */
tab = await fresh()
await tab.route('http://post.local/**', (r) => r.fulfill({contentType: 'text/html', body: page(1104)}))
await tab.goto('http://post.local/blog/x?baseline')
await tab.evaluate(() => Promise.all(["400 18px 'Gothic A1'", "700 18px 'Inter Tight Variable'"].map((f) => document.fonts.load(f))).then(() => document.fonts.ready))
await tab.addScriptTag({content: fitJs})
await tab.evaluate(() => { window.fitPostPage(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) })
check('?baseline turns the overlay on', await tab.evaluate(() => document.querySelector('.layout-post__grid').hasAttribute('data-baseline')))
const ov = await tab.evaluate(() => {
  const g = document.querySelector('.layout-post__grid'); const gr = g.getBoundingClientRect(); const u = gr.width / 58
  const ys = []
  for (const el of g.querySelectorAll('.prose :is(p, h2, li)')) { const s = document.createElement('i'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.prepend(s); ys.push(s.getBoundingClientRect().bottom); s.remove() }
  return {x: Math.round(gr.left + 29 * u), top: gr.top, h: gr.height, ys} // x: the gutter between the two columns, where nothing covers the lines
})
const strip = await tab.screenshot({clip: {x: ov.x, y: Math.floor(ov.top), width: 1, height: Math.floor(ov.h)}})
const lineRows = await tab.evaluate(async (b64) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode()
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0)
  const d = g.getImageData(0, 0, 1, im.height).data; const rows = []
  for (let y = 0; y < im.height; y++) if (d[y * 4] < 200) rows.push(y)
  return rows
}, strip.toString('base64'))
const top = Math.floor(ov.top)
const onLine = ov.ys.map((y) => Math.min(...lineRows.map((r) => Math.abs(top + r + 1 - y))))
check('the overlay draws lines (one a baseline apart)', lineRows.length > 50, `${lineRows.length} rows`)
check('every text baseline sits on a drawn line, measured in the screen\'s pixels (within 1px)', onLine.length >= 8 && Math.max(...onLine) <= 1, `worst ${Math.max(...onLine).toFixed(2)}px`)

await tab.setContent(page(800))
check('under 55rem the post is stacked, as on a phone', (await tab.evaluate(() => getComputedStyle(document.querySelector('.layout-post__grid')).display)) === 'block')

await browser.close()
if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
