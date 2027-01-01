/*
  What a page and a blog post both do with the same pieces, on a computer and on a phone: the buttons a picked piece
  has, the fields under it, the pictures panel, Delete, and the frame they are drawn in. Written before the two editors
  were given one frame and one set of buttons, and held to since. Where the two lists differ, that is what they do today.
  Usage: node scripts/test-pages-both.mjs     (PRINT=1 says what is found instead of checking it)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-both')

const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const asset = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-800x600-jpg`}})
const pic = (key, more) => ({_type: 'mediaImage', _key: key, image: asset(key), ...more})
const rows = () => [
  {_type: 'mediaRowSection', _key: 'r1', items: [pic('a'), pic('b', {caption: 'Said'})]},
  {_type: 'mediaRowSection', _key: 'r2', heading: 'Named', items: [pic('c')]},
  {_type: 'mediaRowSection', _key: 'rv', items: [{_type: 'mediaVideo', _key: 'v', videoSrc: 'https://video.test/v.mp4'}]},
  {_type: 'mediaRowSection', _key: 're', items: [{_type: 'mediaImage', _key: 'e'}]},
  {_type: 'buttonSection', _key: 'bt', label: 'Go', href: '/work'},
]
const docs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Both', slug: {current: 'both'}, orderRank: 'a', sections: [{_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here')]}, ...rows()]},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Both', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [blk('w1', 'First words here'), ...rows()]},
})

const browser = await chromium.launch()
const errors = []

async function mount(view, id) {
  const phone = view === 'phone'
  const viewport = phone ? {width: 390, height: 844} : {width: 1440, height: 2600}
  const ctx = await browser.newContext(phone ? {viewport, hasTouch: true, isMobile: true} : {viewport})
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${view} ${id}: ${e}`))
  await p.route(/cdn\.sanity\.io|video\.test/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#8fa5e6"/></svg>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, i]) => { window.__docs = d; window.__assets = []; window.__route = {docId: i} }, [docs(), id])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page]')
  await p.waitForTimeout(500)
  return {p, ctx, phone}
}

/* a press on the piece holding `sel`, then what is there to press */
async function picked(t, sel) {
  const l = t.p.locator(sel).first()
  await l.scrollIntoViewIfNeeded()
  if (t.phone) await l.tap(); else await l.click()
  await t.p.waitForTimeout(350)
  return t.p.evaluate((phone) => {
    const bar = [...document.querySelectorAll(phone ? '[data-picked-actions] button' : '[data-canvas] [data-bar] button')].map((b) => b.getAttribute('aria-label'))
    return [bar.join(', ') || '-', document.querySelector('[data-block-fields]') && 'fields', document.querySelector('[data-pictures]') && 'pictures'].filter(Boolean).join(' | ')
  }, t.phone)
}

/* the piece each name stands for: a page picks a picture, a post the box its row is in */
const where = {
  cs1: {picture: '[data-item="a"]', said: '[data-item="b"]', headed: '[data-item="c"]', video: '[data-item="v"]', button: '[data-item="bt"]', words: '[data-item="tx"] [data-para]'},
  bp1: {picture: '[data-row-item="a"]', said: '[data-row-item="b"]', headed: '[data-row-item="c"]', video: '[data-row-item="v"]', button: '[data-cell]:has([data-button-face])', words: '[data-cell] p[data-key="w1"]'},
}
const WORDS = 'Bold, Italic, Heading, Smaller heading, Bulleted list, Numbered list, Quote, Link'
const VIDEO = 'Click to play, Poster with play button, Autoplay, Mute audio, Change video, Change poster, Caption, Heading, Row shape, Remove | fields'
const PANELS = 'Panel None, Panel Light, Panel Dark, Remove'
/* a picture on a page has its row's width and panel too; a post's boxes have places of their own */
const page = (first, width = 'Normal width, Edge to edge') => `Change image, ${first}, Row shape, ${width}, ${PANELS}`
/* Change image: the picture pressed in a post's row, as on a page */
const post = (first) => `Change image, ${first}, Row shape, Remove`
const WANT = {}
for (const view of ['computer', 'phone']) {
  const wide = view === 'computer' ? 'Normal width, Full width, Edge to edge' : undefined // a phone's one column has no Full width
  Object.assign(WANT, {
    [`page, ${view}, picture`]: page('Caption, Heading, Opens a case study'),
    [`page, ${view}, said`]: page('Heading, Opens a case study'),
    [`page, ${view}, headed`]: page('Caption, Opens a case study', wide),
    [`page, ${view}, video`]: VIDEO,
    [`page, ${view}, button`]: 'Remove | fields',
    [`page, ${view}, words`]: `${WORDS}, ${view === 'phone' ? 'Close the keyboard, ' : ''}Remove`,
    [`post, ${view}, picture`]: post('Caption, Heading, Opens a case study'),
    [`post, ${view}, said`]: post('Heading, Opens a case study'),
    [`post, ${view}, headed`]: post('Caption, Opens a case study'),
    [`post, ${view}, video`]: VIDEO,
    [`post, ${view}, button`]: 'Remove | fields',
    [`post, ${view}, words`]: `${WORDS}, Add here, ${view === 'phone' ? 'Close the keyboard, ' : ''}Remove`,
  })
}

for (const [id, name] of [['cs1', 'page'], ['bp1', 'post']]) {
  for (const view of ['computer', 'phone']) {
    for (const [piece, sel] of Object.entries(where[id])) {
      const t = await mount(view, id)
      let got
      try { got = await picked(t, sel) } catch (e) { got = String(e).split('\n')[0] }
      const key = `${name}, ${view}, ${piece}`
      if (process.env.PRINT) console.log(`  '${key}': ${JSON.stringify(got)},`)
      else check(`${key}: ${WANT[key]}`, got === WANT[key], got)
      await t.ctx.close()
    }
    /* the frame they are drawn in */
    const t = await mount(view, id)
    const frame = await t.p.evaluate(() => {
      const c = document.querySelector('[data-canvas]'), s = getComputedStyle(c), w = document.querySelector('[data-page-wrap]')
      return [s.overflowX, s.overflowY, s.backgroundColor, getComputedStyle(w).marginBottom, c.dataset.phone ?? 'computer'].join(' ')
    })
    const want = `hidden auto rgb(255, 255, 255) ${view === 'phone' ? '140px' : '96px'} ${view === 'phone' ? 'phone' : 'computer'}`
    check(`${name}, ${view}: the frame`, frame === want, frame)
    /* Delete takes the picked picture out, and a press on the page shuts the pictures */
    if (view === 'computer') {
      await picked(t, where[id].picture)
      await t.p.keyboard.press('Delete')
      await t.p.waitForTimeout(400)
      const left = await t.p.evaluate((i) => JSON.stringify(Object.values(window.__docs).find((d) => d._id === `drafts.${i}`) ?? window.__docs[i]).includes('"_key":"a"'), id)
      check(`${name}: Delete takes the picked picture out`, !left)
      await picked(t, where[id].headed)
      await t.p.locator('[data-canvas] [data-bar] [data-change-image]').click()
      await t.p.waitForSelector('[data-pictures]')
      await t.p.mouse.click(5, 400)
      await t.p.waitForTimeout(300)
      check(`${name}: a press on the page shuts the pictures`, !(await t.p.locator('[data-pictures]').count()))
    }
    await t.ctx.close()
  }
}
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))
await browser.close()
done()
