/*
  Layout tool, browser half: baseline fitting measured two independent ways
  (an inline probe, and the pixels of a capital H), on a 10 px and a 16 px
  unit, and fitting after a late font.

  Usage: node scripts/test-layout-browser.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'layout-browser')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'layout.js')
await build({
  stdin: {
    contents: `import * as B from './src/lib/layout/baseline.ts'; window.LB = {...B};`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error',
})
const bundle = await readFile(outfile, 'utf8')
const font = await readFile('/usr/share/fonts/opentype/unifont/unifont_jp.otf')

const fixture = (u) => `<!doctype html><meta charset=utf-8><style>
@font-face{font-family:Late;src:url(/late.otf);font-display:swap}
body{margin:0;background:#fff;color:#000}
#root{position:relative;width:${58 * u}px;height:${70 * u}px;font:${1.4 * u}px/${2 * u}px Late,Caladea,serif}
.f{position:absolute;margin:0}
</style><div id=root>
<div class=f data-fit data-case=body style="left:0;top:${2 * u}px;width:${20 * u}px">HHH body text sits here and runs onto a second line of text.</div>
<div class=f data-fit data-case=head1 style="left:0;top:${8 * u}px;width:${50 * u}px;font-size:${5 * u}px;line-height:${6 * u}px">HHH</div>
<div class=f data-fit data-case=head2 style="left:0;top:${16 * u}px;width:${50 * u}px;font-size:${3 * u}px;line-height:${4 * u}px">HHH</div>
<div class=f data-fit data-case=head3 style="left:0;top:${22 * u}px;width:${50 * u}px;font-size:${2.2 * u}px;line-height:${3 * u}px">HHH</div>
<div class=f data-fit data-case=cols style="left:0;top:${28 * u}px;width:${40 * u}px;column-count:2;column-gap:${2 * u}px">HHH two columns of body text that wrap across the two columns of this block.</div>
<div class=f data-fit data-case=caption style="left:0;top:${40 * u}px;width:${30 * u}px;font-size:${0.9 * u}px;line-height:${u}px">HHH caption</div>
</div>`

const browser = await chromium.launch()
async function open(u, delay = 0) {
  const ctx = await browser.newContext({deviceScaleFactor: 4, viewport: {width: 700, height: 900}})
  const page = await ctx.newPage()
  await page.route('http://fixture.test/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/late.otf') {
      await new Promise((r) => setTimeout(r, delay))
      return route.fulfill({body: font, contentType: 'font/otf'})
    }
    return route.fulfill({body: fixture(u), contentType: 'text/html'})
  })
  await page.goto('http://fixture.test/', {waitUntil: 'domcontentloaded'})
  await page.addScriptTag({content: bundle})
  return {ctx, page}
}

/* worst probe deviation from a body baseline line, and the pixel scan of each H */
async function measure(page, u, offset, scale) {
  const probes = await page.evaluate(([u, offset, scale]) => {
    const rootEl = document.getElementById('root')
    const rt = rootEl.getBoundingClientRect().top
    return [...rootEl.querySelectorAll('[data-fit]')].map((el) => {
      const i = document.createElement('i')
      i.style.cssText = 'display:inline-block;width:0;height:0'
      let host = el
      while (host.firstElementChild && getComputedStyle(host.firstElementChild).display === 'block') host = host.firstElementChild
      host.insertBefore(i, host.firstChild)
      const y = (i.getBoundingClientRect().bottom - rt) / scale
      i.remove()
      const d = (((y - offset) % u) + u) % u
      return {name: el.dataset.case, dev: Math.min(d, u - d)}
    })
  }, [u, offset, scale])
  const shot = await page.screenshot({fullPage: true})
  const scans = await page.evaluate(async ([b64, u]) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob())
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d'); g.drawImage(img, 0, 0)
    const dsf = img.width / document.documentElement.scrollWidth
    const rootEl = document.getElementById('root')
    const rr = rootEl.getBoundingClientRect()
    return [...rootEl.querySelectorAll('[data-fit]')].map((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight)
      const x0 = Math.round((r.left + window.scrollX) * dsf), x1 = Math.round((r.left + window.scrollX + fs * 0.5) * dsf)
      const y0 = Math.round((r.top + window.scrollY) * dsf), y1 = Math.round((r.top + window.scrollY + lh) * dsf)
      const d = g.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data
      const w = Math.max(1, x1 - x0)
      let last = -1
      for (let i = 0; i < d.length; i += 4) if (d[i] < 128) last = Math.floor(i / 4 / w)
      return {name: el.dataset.case, bottom: last < 0 ? NaN : (y0 + last + 1) / dsf - (rr.top + window.scrollY)}
    })
  }, [shot.toString('base64'), u])
  return {probes, scans}
}

for (const u of [10, 16]) {
  const {ctx, page} = await open(u)
  await page.evaluate(() => document.fonts.load('16px Late'))
  const offset = await page.evaluate(([u]) => window.LB.calibrate(document.getElementById('root'), u), [u])
  const before = await measure(page, u, offset, 1)
  check(`unit ${u}: unfitted headers are off the line (the test can fail)`, Math.max(...before.probes.map((p) => p.dev)) > 0.5)
  await page.evaluate(([u, o]) => window.LB.fitBaselines(document.getElementById('root'), u, o, 1), [u, offset])
  const {probes, scans} = await measure(page, u, offset, 1)
  const worstP = Math.max(...probes.map((p) => p.dev))
  check(`unit ${u}: probe baselines within 0.5 px of a body line`, worstP <= 0.5, `worst ${worstP.toFixed(3)}`)
  const body = scans.find((s) => s.name === 'body').bottom
  const dev = scans.map((s) => { const d = (((s.bottom - body) % u) + u) % u; return Math.min(d, u - d) })
  const worstS = Math.max(...dev)
  check(`unit ${u}: capital-H pixel scan within 0.6 px of the body line`, worstS <= 0.6, `worst ${worstS.toFixed(3)} (${scans.map((s) => s.name + ':' + s.bottom.toFixed(2)).join(' ')})`)
  const od = (((body - offset) % u) + u) % u
  check(`unit ${u}: calibrated offset agrees with the pixels`, Math.min(od, u - od) <= 0.6, `offset ${offset.toFixed(2)}, pixels ${body.toFixed(2)}`)
  await ctx.close()
}

/* a late font: the offset measured before and after differ, and the late one fits */
{
  const u = 10
  const {ctx, page} = await open(u, 700)
  const early = await page.evaluate(([u]) => window.LB.calibrate(document.getElementById('root'), u), [u])
  await page.evaluate(() => document.fonts.load('16px Late'))
  const late = await page.evaluate(([u]) => window.LB.calibrate(document.getElementById('root'), u), [u])
  check('calibrating before and after a late font gives different offsets', Math.abs(early - late) > 0.05, `${early.toFixed(2)} vs ${late.toFixed(2)}`)
  await page.evaluate(([u, o]) => window.LB.fitBaselines(document.getElementById('root'), u, o, 1), [u, late])
  const {probes} = await measure(page, u, late, 1)
  const worst = Math.max(...probes.map((p) => p.dev))
  check('fitting with the late offset passes', worst <= 0.5, `worst ${worst.toFixed(3)}`)
  await ctx.close()
}

/* a scaled view: measured in CSS px through the scale */
{
  const u = 10
  const {ctx, page} = await open(u)
  await page.evaluate(() => document.fonts.load('16px Late'))
  await page.evaluate(() => { document.getElementById('root').style.cssText += ';transform:scale(.5);transform-origin:0 0' })
  const offset = await page.evaluate(([u]) => window.LB.calibrate(document.getElementById('root'), u), [u])
  await page.evaluate(([u, o]) => window.LB.fitBaselines(document.getElementById('root'), u, o, 0.5), [u, offset])
  const {probes} = await measure(page, u, offset, 0.5)
  const worst = Math.max(...probes.map((p) => p.dev))
  check('fitting under scale 0.5 stays within 0.5 px', worst <= 0.5, `worst ${worst.toFixed(3)}`)
  await ctx.close()
}

await browser.close()
if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
