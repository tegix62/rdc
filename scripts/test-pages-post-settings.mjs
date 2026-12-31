/*
  PAGES: a post's card picture, excerpt, date, author and audio are in Page settings, on a computer and on a phone, so a
  post needs no form. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-post-settings.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-post-settings')
const {check, done: finish} = checker({detailOnOk: false})

const words = {_type: 'block', _key: 'a', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 'as', text: 'Words', marks: []}]}
const docs = () => ({
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, author: 'Chris Rumeau', publishedAt: '2024-03-05T17:30:00.000Z', body: [words]},
  pg1: {_id: 'pg1', _type: 'page', title: 'A page', slug: {current: 'a-page'}, sections: []},
})

const browser = await chromium.launch()
const errors = []
for (const size of [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const {name} = size
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"/>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {} }, docs())
  await p.addScriptTag({content: bundle})
  const wait = (ms = 300) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (size.opts.hasTouch) await l.tap(); else await l.click(); await wait() }
  const open = async (id) => {
    if (!(await p.locator('[data-page-entry]:visible').count())) await tap('[data-back]')
    await tap(`[data-page-entry="${id}"]`); await wait(600)
    await tap(size.opts.hasTouch ? '[data-phone-title]' : '[data-page-name]')
  }
  const doc = () => p.evaluate(() => window.__docs['drafts.bp1'] ?? window.__docs.bp1)
  const panel = '[data-page-settings][aria-hidden="false"]'
  const type = async (field, text) => { const f = p.locator(`${panel} [data-field="${field}"]`); await f.fill(text); await f.blur(); await wait() }

  await open('bp1')
  await type('excerpt', 'Two lines about it')
  check(`${name}: the excerpt is written`, (await doc()).excerpt === 'Two lines about it', JSON.stringify(await doc()))
  check(`${name}: the date shows the day`, (await p.locator(`${panel} [data-field="date"]`).inputValue()) === '2024-03-05')
  await type('date', '2024-04-01')
  check(`${name}: a new day keeps the time`, (await doc()).publishedAt === '2024-04-01T17:30:00.000Z', (await doc()).publishedAt)
  await type('author', 'Someone Else')
  check(`${name}: the author is written`, (await doc()).author === 'Someone Else')
  await tap(`${panel} [data-listed-picture="thumbnailImage"]`)
  await p.setInputFiles('[data-pictures] [data-file]', {name: 'card.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx')}); await wait(500)
  check(`${name}: the card picture is chosen, the header one left alone`, (await doc()).thumbnailImage?.asset?._ref === 'image-new123-800x1000-jpg' && !(await doc()).mainImage, JSON.stringify(await doc()))
  await p.setInputFiles(`${panel} [data-audio-file]`, {name: 'voice.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('xx')}); await wait(500)
  check(`${name}: the audio is uploaded and set`, (await doc()).audioNarration?.asset?._ref === 'file-voice.mp3', JSON.stringify((await doc()).audioNarration))
  check(`${name}: it shows there is audio`, (await p.locator(`${panel} [data-audio-remove]`).count()) === 1)
  await tap(`${panel} [data-audio-remove]`)
  check(`${name}: and Remove takes it off`, !(await doc()).audioNarration)
  await type('excerpt', '')
  check(`${name}: an emptied excerpt is taken away`, !('excerpt' in (await doc())), JSON.stringify(await doc()))
  await tap(`${panel} [data-settings-close]`)
  await open('pg1')
  check(`${name}: a page's settings have none of these`, (await p.locator(`${panel} [data-field="excerpt"], ${panel} [data-field="date"], ${panel} [data-audio-file]`).count()) === 0)
  await ctx.close()
}
check('no errors in the browser', !errors.length, errors.join('\n'))
await browser.close()
finish()
