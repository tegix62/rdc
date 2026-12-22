/*
  Pages, a new page and the uploaded pictures: the tool at 1440x900 and at 390x844 with a finger, on a copy of the
  published documents (read only; nothing is written to the dataset). Writes newpage-*.png into
  docs/superpowers/specs/pages-builder/. Run test-pages-tool.mjs first: this uses the tool it bundles.
  Usage: node scripts/test-pages-tool.mjs && node scripts/screenshot-pages-newpage.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {execFile, execFileSync} from 'node:child_process'
import {promisify} from 'node:util'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'docs/superpowers/specs/pages-builder')
const bundle = await readFile(path.join(root, 'node_modules/.cache/pages-tool/tool.js'), 'utf8')
const published = JSON.parse(execFileSync('curl', ['-sS', '--fail', '--max-time', '60', '-G', 'https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production', '--data-urlencode', 'query=*'], {maxBuffer: 1 << 28})).result
const assets = published.filter((d) => d._type === 'sanity.imageAsset')
/* the stand-in lists every case study it is given; the tool's own query takes only Case Studies, so grid items (the
   sketches among them, which the pictures query must still see) go under another type */
const docs = Object.fromEntries(published.filter((d) => ['page', 'caseStudy', 'blogPost'].includes(d._type)).map((d) => [d._id, d._type === 'caseStudy' && d.pageType !== 'Case Study' ? {...d, _type: 'gridItem'} : d]))

const b64 = async (f) => `data:font/woff2;base64,${(await readFile(path.join(root, 'node_modules', f))).toString('base64')}`
const fonts = `@font-face{font-family:'Gothic A1';font-weight:400;src:url(${await b64('@fontsource/gothic-a1/files/gothic-a1-latin-400-normal.woff2')})}
@font-face{font-family:'Gothic A1';font-weight:700;src:url(${await b64('@fontsource/gothic-a1/files/gothic-a1-latin-700-normal.woff2')})}
@font-face{font-family:'Inter Tight';font-weight:100 900;src:url(${await b64('@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2')})}`

const browser = await chromium.launch()
for (const size of [{name: '1440x900', viewport: {width: 1440, height: 900}}, {name: '390x844', viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2}]) {
  const {name, ...options} = size
  const ctx = await browser.newContext(options)
  const page = await ctx.newPage()
  await page.route(/cdn\.sanity\.io/, async (r) => {
    try {
      const {stdout} = await promisify(execFile)('curl', ['-sS', '--fail', '--max-time', '20', r.request().url().replace('/images/p/d/', '/images/8337vjtf/production/').replace('&auto=format', '&fm=jpg')], {encoding: 'buffer', maxBuffer: 1 << 26})
      await r.fulfill({status: 200, contentType: 'image/jpeg', body: stdout})
    } catch { await r.abort() }
  })
  await page.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${fonts}</style><body style="margin:0"><div id=app style="height:${size.viewport.height}px"></div>`}))
  await page.goto('https://tool.test/')
  await page.evaluate(([d, a]) => { window.__docs = d; window.__assets = a; window.__route = {} }, [docs, assets])
  await page.addScriptTag({content: bundle})
  await page.waitForSelector('[data-page-entry]')
  const phone = !!options.hasTouch
  const tap = async (sel) => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await page.waitForTimeout(300) }
  const shot = async (what) => { await page.evaluate(() => Promise.all([...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r })))); await page.waitForTimeout(300); await page.screenshot({path: path.join(dir, `newpage-${what}-${name}.png`)}) }
  if (!phone) { await tap(`[data-page-entry="${Object.values(docs).find((d) => d._type === 'caseStudy' && d.slug?.current === 'chateau-seven')._id}"]`) }
  await shot('list')
  await tap('[data-new="page"]')
  await page.waitForSelector('[data-page]')
  await shot('new-page')
  await tap('[data-settings-close]')
  if (phone) await tap('[data-plus-spot="end"]')
  else { const b = await page.locator('[data-page]').boundingBox(); await page.mouse.click(b.x + 100, b.y + 80); await page.waitForTimeout(200) }
  await tap('[data-choose="image"]')
  await page.waitForSelector('[data-picture]')
  await page.waitForTimeout(2500)
  await shot('pictures')
  await ctx.close()
}
await browser.close()
