/*
  Media in the Pages tool: one choice for a picture or a video (studio/tools/pages/Pictures.tsx). A video file goes to
  the video store (stood in for) with the Studio sign-in; a pasted link needs no upload. Computer and phone.
  Usage: node scripts/test-pages-media.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-media')
const browser = await chromium.launch()
const errors = []
const docs = () => ({
  pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: []},
  pg2: {_id: 'pg2', _type: 'page', title: 'Other', slug: {current: 'other'}, sections: []},
  bp: {_id: 'bp', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: []},
})
const clip = {name: 'My Clip.mov', mimeType: 'video/quicktime', buffer: Buffer.from('x')}

async function mount(size, id) {
  const ctx = await browser.newContext(size), p = await ctx.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(String(e)))
  const server = {sent: [], status: 200, hold: null}
  await p.route('https://upload.test/**', async (r) => {
    server.sent.push(await r.request().allHeaders())
    await server.hold
    await r.fulfill({status: server.status, headers: {'access-control-allow-origin': '*'}, contentType: 'application/json',
      body: JSON.stringify(server.status === 200 ? {url: 'https://video.test/v/my-clip.mov'} : {error: 'Unauthorized'})})
  })
  await p.route(/cdn\.sanity\.io|video\.test/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, id]) => { window.__docs = d; window.__assets = []; window.__route = {docId: id} }, [docs(), id])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page]')
  const wait = (ms = 250) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(sel).first(); if (size.hasTouch) await l.tap(); else await l.click(); await wait() }
  const openChooser = async () => {
    if (await p.locator('[data-add-zone]').count()) return tap('[data-add-zone]')
    const b = await p.locator('[data-place-here]').first().boundingBox()
    await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait()
  }
  const addMedia = async () => { await openChooser(); await tap('[data-chooser] [data-choose="image"]') }
  /* the one item of the media row the document now holds */
  const item = (doc) => p.evaluate((d) => { const x = window.__docs['drafts.' + d]; return (x?.sections ?? x?.body ?? []).find((s) => s._type === 'mediaRowSection')?.items?.[0] ?? null }, doc)
  const tx = () => p.evaluate(() => (window.__tx ?? []).length)
  const said = () => p.locator('body').innerText()
  const panel = () => p.locator('[data-pictures]').count()
  return {p, ctx, server, wait, tap, openChooser, addMedia, item, tx, said, panel}
}

for (const size of [{viewport: {width: 1440, height: 900}}, {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}]) {
  const at = size.hasTouch ? 'phone' : 'computer'
  for (const id of ['pg1', 'bp']) {
    const name = `${at}, ${id === 'bp' ? 'post' : 'page'}`
    {
      const t = await mount(size, id), {p} = t
      await t.openChooser()
      const labels = (await p.locator('[data-chooser] button').allInnerTexts()).map((x) => x.trim())
      check(`${name}: the menu says Media, with no Image or Video`, labels.includes('Media') && !labels.includes('Image') && !labels.includes('Video'), labels.join())
      await t.tap('[data-chooser] [data-choose="image"]')
      const before = await t.tx()
      await p.locator('[data-file]').setInputFiles(clip); await t.wait(600)
      const v = await t.item(id)
      check(`${name}: a video file from the panel makes the box a video`, v?._type === 'mediaVideo' && v.videoSrc === 'https://video.test/v/my-clip.mov' && !('image' in v), JSON.stringify(v))
      check(`${name}: sent once, with the Studio sign-in`, t.server.sent.length === 1 && t.server.sent[0].authorization === 'Bearer tool-token' && (await t.tx()) === before + 1, `${t.server.sent.length} ${(await t.tx()) - before}`)
      await t.ctx.close()
    }
    {
      const t = await mount(size, id), {p} = t
      await t.addMedia()
      await p.locator('[data-pictures] [data-field="video"]').fill('youtu.be/SB6vDhZRaxo'); await p.keyboard.press('Enter'); await t.wait(400)
      const v = await t.item(id)
      check(`${name}: a YouTube link makes the box a video, with no upload`, v?._type === 'mediaVideo' && v.url === 'https://youtu.be/SB6vDhZRaxo' && !t.server.sent.length && !(await t.panel()), JSON.stringify(v))
      await t.ctx.close()
    }
  }
}

const desk = {viewport: {width: 1440, height: 900}}
{ // a photo goes in as before
  const t = await mount(desk, 'pg1'), {p} = t
  await t.addMedia()
  await p.locator('[data-file]').setInputFiles({name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x')}); await t.wait(400)
  const v = await t.item('pg1')
  check('a photo is still a picture', v?._type === 'mediaImage' && !!v.image?.asset && !t.server.sent.length, JSON.stringify(v))
  await t.ctx.close()
}
{ // refused by the video store
  const t = await mount(desk, 'pg1'), {p} = t
  await t.addMedia(); t.server.status = 401
  const before = await t.tx()
  await p.locator('[data-file]').setInputFiles(clip); await t.wait(600)
  check('a refused upload says why and changes nothing', (await t.item('pg1'))?._type === 'mediaImage' && (await t.tx()) === before && /Unauthorized/.test(await t.said()))
  await t.ctx.close()
}
{ // signed out, and too big: nothing is sent
  const t = await mount(desk, 'pg1'), {p} = t
  await p.evaluate(() => { window.__config = {projectId: 'p', dataset: 'd'} })
  await t.addMedia()
  await p.locator('[data-file]').setInputFiles(clip); await t.wait(400)
  check('signed out: says to sign in again, sends nothing', !t.server.sent.length && /sign in again/i.test(await t.said()))
  await t.ctx.close()
}
{
  const t = await mount(desk, 'pg1'), {p} = t
  await t.addMedia()
  await p.evaluate(() => {
    const input = document.querySelector('[data-pictures] [data-file]'), big = new File(['x'], 'big.mp4', {type: 'video/mp4'})
    Object.defineProperty(big, 'size', {value: 96 * 1024 * 1024})
    Object.defineProperty(input, 'files', {configurable: true, value: [big]})
    input.dispatchEvent(new Event('change', {bubbles: true}))
  }); await t.wait(400)
  check('over 95 MB: says so, sends nothing', !t.server.sent.length && /95 MB/.test(await t.said()))
  await t.ctx.close()
}
{ // the page is left while the video is on its way: it goes to its own page
  const t = await mount(desk, 'pg1'), {p} = t
  let land
  t.server.hold = new Promise((r) => { land = r })
  await t.addMedia()
  await p.locator('[data-file]').setInputFiles(clip); await t.wait(300)
  check('while it uploads, it says so', /Adding the video/.test(await t.said()))
  await p.evaluate(() => { window.__route = {docId: 'pg2'}; window.__rerender() }); await t.wait(300)
  land(); await t.wait(700)
  check('a video that lands after the page is left goes to its own page', (await t.item('pg1'))?.videoSrc === 'https://video.test/v/my-clip.mov' && (await t.item('pg2')) === null)
  await t.ctx.close()
}
{ // dropped on the empty box
  const t = await mount(desk, 'pg1'), {p} = t
  await t.addMedia(); await t.tap('[data-pictures-close]')
  await p.locator('[data-item][data-kind="image"]').first().evaluate((el) => {
    const dt = new DataTransfer(); dt.items.add(new File(['x'], 'd.mp4', {type: 'video/mp4'}))
    el.dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: dt}))
  }); await t.wait(600)
  check('a video dropped on the box goes in', (await t.item('pg1'))?._type === 'mediaVideo')
  await t.ctx.close()
}
for (const [what, name, type, want] of [['a video', 'd.mp4', 'video/mp4', 'mediaVideo'], ['a picture', 'd.jpg', 'image/jpeg', 'mediaImage']]) { // dropped on a post's empty box
  const t = await mount(desk, 'bp'), {p} = t
  await t.addMedia(); await t.tap('[data-pictures-close]')
  await p.locator('[data-cell]').filter({has: p.locator('[data-block-empty]')}).first().evaluate((el, [n, ty]) => {
    const dt = new DataTransfer(); dt.items.add(new File(['x'], n, {type: ty}))
    el.dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: dt}))
  }, [name, type]); await t.wait(600)
  const got = await t.item('bp')
  check(`${what} dropped on a post's box goes in`, got?._type === want && (want === 'mediaVideo' || !!got.image?.asset), JSON.stringify(got))
  await t.ctx.close()
}
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))
await browser.close()
done()
