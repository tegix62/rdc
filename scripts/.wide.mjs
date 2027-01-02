import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
const out = '/tmp/claude-0/s/836066760741/scratchpad'
const docs = JSON.parse(await readFile(`${out}/docs.json`, 'utf8')).result.filter((d) => !d._id.startsWith('drafts.'))
const js = await buildPagesTool(process.cwd(), 'wide')
const browser = await chromium.launch()
const o = {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2}
const t = await browser.newPage(o)
await t.route('**/*', (r) => r.request().url() === 'https://tool.test/' ? r.fulfill({status: 200, contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:844px"></div>`}) : r.continue())
await t.goto('https://tool.test/')
await t.evaluate(([d, id]) => { window.__groq = true; window.__docs = Object.fromEntries(d.map((x) => [x._id, x])); window.__assets = []; window.__route = {docId: id} }, [docs, docs.find((d) => d._type === 'blogPost' && d.layoutSpec)._id])
await t.addScriptTag({content: js})
await t.waitForSelector('[data-page][data-drawn]', {timeout: 30000}); await t.waitForTimeout(3000)
await t.locator('[data-view="computer"]').tap(); await t.waitForTimeout(1500)
await t.locator('[data-canvas] [data-cell]').first().tap({position: {x: 20, y: 10}}); await t.waitForTimeout(800)
await t.screenshot({path: `${out}/wide.png`})
await browser.close()
