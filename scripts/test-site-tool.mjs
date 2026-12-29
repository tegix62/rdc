/*
  The Site tab (studio/tools/SiteTool.tsx), mounted in a browser with the stand-in Sanity of the Pages tool, its queries
  run by groq-js, at a computer's size and a phone's (by finger). Opening writes nothing; each change is one transaction
  on the draft of Site Settings or of the contact form.
  Usage: node scripts/test-site-tool.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'site-tool', {file: 'SiteTool', tool: 'siteTool'})

const img = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-800x600-png`}})
const study = (id, title, slug, category) => ({_id: id, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: slug}, category})
const DOCS = [
  {_id: 'siteSettings', _type: 'siteSettings', siteTitle: 'Studio Name', tagline: 'One line', logo: img('logo'), legalName: 'Name LLC', contactUrl: 'https://tally.so/r/x', metaPixelId: '1234567890',
    socialLinks: [{_key: 'so1', platform: 'Instagram', url: 'https://instagram.com/x', primary: true}],
    proofStats: [{_key: 'r1', stat: '22% Increase', rest: ' in yearly revenue.', name: 'Ana', org: 'Mug', href: '/work/mug', quote: 'kept'}, {_key: 'r2', stat: '$3500', rest: ' in a day.', name: 'Bo', org: 'Bar', href: '/work/bar'}]},
  study('c1', 'Mug', 'mug', 'Brand Identity'), study('c2', 'Bar', 'bar', 'Brand Identity'),
  {_id: 'p1', _type: 'page', title: 'About', slug: {current: 'about'}},
  {_id: 'b1', _type: 'blogPost', title: 'A post', slug: {current: 'a-post'}},
]

const browser = await playwright.chromium.launch()
const errors = []

async function open(width, height, phone) {
  const ctx = await browser.newContext({viewport: {width, height}, isMobile: phone, hasTouch: phone})
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  await page.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#8fa5e6"/></svg>'}))
  await page.route('http://site.test/', (r) => r.fulfill({contentType: 'text/html', body: '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app></div>'}))
  await page.goto('http://site.test/')
  await page.evaluate(({docs, height}) => {
    window.__groq = true
    window.__docs = Object.fromEntries(docs.map((d) => [d._id, d]))
    window.__assets = [{_id: 'file-a', _type: 'sanity.fileAsset', label: 'site-font', originalFilename: 'Old.woff2'}]
    document.getElementById('app').style.height = height + 'px'
  }, {docs: DOCS, height})
  await page.addScriptTag({content: bundle})
  await page.waitForSelector('[data-section="footer"]')
  const wait = () => page.waitForTimeout(90)
  const t = {
    page, ctx, wait,
    tx: () => page.evaluate(() => (window.__tx ?? []).length),
    s: () => page.evaluate(() => window.__docs['drafts.siteSettings'] ?? null),
    f: () => page.evaluate(() => window.__docs['drafts.contactForm'] ?? null),
    press: async (l) => { await l.first().evaluate((e) => e.scrollIntoView({block: 'center'})); await (phone ? l.first().tap() : l.first().click()); await wait() },
    /* type over what is there and keep it */
    type: async (words, key = 'Enter') => { await page.keyboard.press('Control+a'); if (words) await page.keyboard.type(words); else await page.keyboard.press('Delete'); await page.keyboard.press(key); await wait() },
    away: async () => { await page.keyboard.press('Escape'); await wait() },
    undo: () => t.press(page.locator('[data-undo]')),
    redo: () => t.press(page.locator('[data-redo]')),
    entry: (list, key) => page.locator(`[data-entry="${list}"]${key ? `[data-key="${key}"]` : ''}`),
    words: (label) => page.locator(`[data-words="${label}"]`),
    field: () => page.locator('[data-panel] input'),
    remove: () => page.locator(phone ? '[data-phone-tools] [data-bar-remove], [data-phone-tools] [aria-label="Remove"]' : '[data-panel] [aria-label="Remove"]'),
    /* hold and carry one thing onto another */
    drag: async (from, to, after) => {
      await from.evaluate((e) => e.scrollIntoView({block: 'center'}))
      const a = await from.boundingBox(), b = await to.boundingBox()
      const start = {x: a.x + Math.min(a.width / 2, 12), y: a.y + a.height / 2}
      const end = {x: after === 'x' ? b.x - 4 : start.x, y: after === 'x' ? b.y + b.height / 2 : b.y - 4}
      if (phone) {
        const cdp = await ctx.newCDPSession(page)
        const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: p ? [p] : []})
        await touch('touchStart', start); await page.waitForTimeout(400)
        for (let i = 1; i <= 8; i++) await touch('touchMove', {x: start.x + (end.x - start.x) * i / 8, y: start.y + (end.y - start.y) * i / 8})
        await page.waitForTimeout(60); await touch('touchEnd')
      } else {
        await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y, {steps: 8}); await page.mouse.up()
      }
      await page.waitForTimeout(150)
    },
  }
  return t
}
const keys = (list) => (list ?? []).map((i) => i._key).join()
const labels = (list) => (list ?? []).map((i) => i.label).join()

for (const [width, height, phone] of [[1440, 900, false], [390, 844, true]]) {
  const t = await open(width, height, phone)
  const {page} = t
  const at = (name) => `${width}: ${name}`
  await page.waitForTimeout(200)

  check(at('opening writes nothing'), (await t.tx()) === 0 && !(await t.s()) && !(await t.f()))
  check(at('the header and footer show the default links, and the pages\' columns'), (await t.entry('headerLinks').count()) === 3 && (await t.entry('footerLinks').count()) === 7 && (await page.locator('[data-work]').innerText()).includes('Mug'))
  const sideways = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('[data-scrolls]').scrollWidth) - innerWidth)
  check(at('nothing scrolls sideways'), (await sideways()) <= 0, String(await sideways()))
  if (phone) {
    const small = await page.evaluate(() => [...document.querySelectorAll('[data-site-tool] :is(button, input:not([type=file]), select, [role="button"])')]
      .map((e) => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 43.5 || r.width < 43.5)).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`))
    check(at('every control is 44px for a finger'), !small.length, small.slice(0, 6).join('; '))
    check(at('typing is 16px'), await page.evaluate(() => [...document.querySelectorAll('[data-site-tool] :is(input:not([type=file]), select)')].every((e) => parseFloat(getComputedStyle(e).fontSize) >= 16)))
  }

  /* words and link */
  await t.press(t.words('Link words'))
  await t.type('Work')
  let s = await t.s()
  check(at('typing a link\'s words is one change, and writes the whole list'), (await t.tx()) === 1 && labels(s?.headerLinks) === 'Work,About,Video' && s.headerLinks.every((l) => l._type === 'siteLink' && l.link), JSON.stringify(s?.headerLinks))
  check(at('the published copy is untouched'), await page.evaluate(() => !window.__docs.siteSettings.headerLinks))
  await t.press(t.words('Link words')); await t.type('Nope', 'Escape')
  check(at('Escape leaves the words as they were'), (await t.tx()) === 1 && (await t.words('Link words').first().innerText()) === 'Work')
  await t.press(t.entry('headerLinks', 'about'))
  if (!(await t.field().count())) await t.press(t.entry('headerLinks', 'about'))
  if (await page.locator('[data-typing]').count()) await t.away()
  const offered = await page.locator('#site-pages option').evaluateAll((os) => os.map((o) => o.value))
  check(at('the link box offers every page, study and post'), ['/work/mug', '/about', '/blog/a-post', '/portfolio', '/contact'].every((v) => offered.includes(v)) && (await t.field().getAttribute('list')) === 'site-pages', offered.join())
  await t.field().fill('not a link'); await t.field().press('Enter'); await t.wait()
  check(at('a bad link is refused in words and not saved'), (await t.tx()) === 1 && (await page.locator('[data-panel]').innerText()).includes('Start with /'))
  await t.field().fill('/blog'); await t.field().press('Enter'); await t.wait()
  check(at('a good one is saved'), (await t.tx()) === 2 && (await t.s()).headerLinks[1].link === '/blog')

  /* add, remove, drag, undo, redo */
  await page.locator('[data-tool-bar]').click({position: {x: 4, y: 4}})
  await t.press(page.locator('[data-add="headerLinks"]')); await t.type('New')
  check(at('a plus adds a link, the cursor in it'), labels((await t.s()).headerLinks) === 'Work,About,Video,New', labels((await t.s()).headerLinks))
  await t.press(t.remove())
  check(at('remove takes it away'), labels((await t.s()).headerLinks) === 'Work,About,Video')
  await t.undo()
  check(at('Undo brings it back'), labels((await t.s()).headerLinks) === 'Work,About,Video,New')
  await t.redo()
  check(at('Redo takes it again'), labels((await t.s()).headerLinks) === 'Work,About,Video')
  await t.drag(t.entry('headerLinks', 'video'), t.entry('headerLinks', 'portfolio'), 'x')
  check(at('a header link drags into order, sideways'), keys((await t.s()).headerLinks) === 'video,portfolio,about', keys((await t.s()).headerLinks))
  await t.undo()
  check(at('Undo puts the order back'), keys((await t.s()).headerLinks) === 'portfolio,about,video')
  await t.redo()
  check(at('Redo'), keys((await t.s()).headerLinks) === 'video,portfolio,about')
  await t.drag(t.entry('footerLinks').nth(2), t.entry('footerLinks').nth(0), 'y')
  check(at('a footer link drags up, and the footer\'s list is written whole'), ((await t.s()).footerLinks ?? []).map((l) => l.label).join() === 'Collage,Portfolio,Merch,Video,Blog,About,Contact')

  /* social links */
  await t.press(page.locator('[data-add="socialLinks"]')); await t.type('Vimeo')
  await t.field().fill('nonsense'); await t.field().press('Enter'); await t.wait()
  check(at('a social link that is no address is refused'), (await page.locator('[data-panel], [data-phone-tools]').first().innerText()).includes('https://') && !(await t.s()).socialLinks[1].url)
  await t.field().fill('https://vimeo.com/x'); await t.field().press('Enter'); await t.wait()
  await t.press(page.locator('[data-main]'))
  let so = (await t.s()).socialLinks
  check(at('a social link is added, with its address and Main one'), so.length === 2 && so[1].url === 'https://vimeo.com/x' && so[1].primary === true && so[1].platform === 'Vimeo', JSON.stringify(so))
  await page.locator('[data-tool-bar]').click({position: {x: 4, y: 4}})
  await t.drag(t.entry('socialLinks').nth(1), t.entry('socialLinks').nth(0), 'x')
  check(at('social links drag'), (await t.s()).socialLinks[1].platform === 'Instagram')
  await t.press(t.entry('socialLinks').nth(0)); if (await page.locator('[data-typing]').count()) await t.away()
  await t.press(t.remove())
  check(at('a social link is removed'), (await t.s()).socialLinks.length === 1)
  await t.undo()
  check(at('and undone'), (await t.s()).socialLinks.length === 2)

  /* words of the footer and header buttons, the line, the name */
  await t.press(t.words('Header button')); await t.type('Hello')
  await t.press(t.words('Footer button')); await t.type('Write to me')
  await t.press(page.locator('[data-empty="footerText"]')); await t.type('A line')
  await t.press(t.words('Company name')); await t.type('Other LLC')
  s = await t.s()
  check(at('button words, the line and the company name are typed where they stand'), s.headerButton === 'Hello' && s.footerButton === 'Write to me' && s.footerText === 'A line' && s.legalName === 'Other LLC', JSON.stringify([s.headerButton, s.footerButton, s.footerText, s.legalName]))
  await t.press(t.words('Header button')); await t.type('')
  check(at('emptied, a button is today\'s words again'), !('headerButton' in (await t.s())) && (await t.words('Header button').innerText()) === 'Contact')

  /* the logo */
  await t.press(page.locator('[data-logo]'))
  check(at('pressing the logo opens the pictures'), (await page.locator('[data-pictures]').count()) === 1)
  await page.setInputFiles('[data-file]', {name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('xx')}); await page.waitForTimeout(200)
  check(at('and the one chosen is the logo'), (await t.s()).logo.asset._ref === 'image-new123-800x1000-jpg', JSON.stringify((await t.s()).logo))
  if (await page.locator('[data-pictures-close]').count()) await t.press(page.locator('[data-pictures-close]'))
  await t.undo()
  check(at('Undo gives the old logo back'), (await t.s()).logo.asset._ref === 'image-logoabc-800x600-png')

  /* contact */
  const contact = (v) => page.locator(`[data-contact="${v}"]`)
  check(at('an address elsewhere shows as the choice, with its box'), (await contact('other').getAttribute('aria-pressed')) === 'true' && (await page.locator('[data-field="link"]').inputValue()) === 'https://tally.so/r/x')
  await t.press(contact('form'))
  check(at('"This site\'s form" empties the address'), !('contactUrl' in (await t.s())) && (await page.locator('[data-field="link"]').count()) === 0)
  let before = await t.tx()
  await t.press(contact('other'))
  check(at('"Another address" alone writes nothing'), (await t.tx()) === before && (await page.locator('[data-field="link"]').count()) === 1)
  await page.locator('[data-field="link"]').fill('tally'); await page.locator('[data-field="link"]').press('Enter'); await t.wait()
  check(at('a bad address is refused'), (await t.tx()) === before)
  await page.locator('[data-field="link"]').fill('https://cal.com/x'); await page.locator('[data-field="link"]').press('Enter'); await t.wait()
  check(at('a good one is saved'), (await t.s()).contactUrl === 'https://cal.com/x')

  /* the form's words */
  check(at('every step of the form is drawn, with the site\'s markup'), (await page.locator('[data-step]').count()) === 7 && (await page.locator('[data-step] .contact-form__step').count()) === 5 && (await page.locator('[data-step="0"] legend').innerText()) === 'Welcome!')
  before = await t.tx()
  check(at('the contact form document is not there before its first change'), !(await t.f()))
  await t.press(t.words('step1Heading')); await t.type('Hi there')
  check(at('the first change makes it, as a draft'), (await t.f())?._type === 'contactForm' && (await t.f()).step1Heading === 'Hi there' && (await t.tx()) === before + 1)
  await t.press(t.words('step1Heading')); await t.type('')
  check(at('emptied, a text is today\'s words again'), !('step1Heading' in (await t.f())) && (await t.words('step1Heading').innerText()) === 'Welcome!')
  await t.undo()
  check(at('Undo, one order over both documents: the form first'), (await t.f()).step1Heading === 'Hi there')
  await t.undo(); await t.undo()
  check(at('then Site Settings'), !(await t.f()).step1Heading && (await t.s()).contactUrl !== 'https://cal.com/x')
  await t.redo()
  check(at('Redo'), (await t.s()).contactUrl === 'https://cal.com/x')

  /* search and sharing */
  await t.press(t.words('Site name')); await t.type('New Name')
  await t.press(t.words('One line about the site')); await t.type('Another line')
  await page.locator('[data-plain-field="locality"] input').fill('Vermont'); await page.locator('[data-plain-field="locality"] input').press('Enter'); await t.wait()
  await page.locator('[data-plain-field="metaPixelId"] input').fill('abc'); await page.locator('[data-plain-field="metaPixelId"] input').press('Enter'); await t.wait()
  s = await t.s()
  check(at('name, line and facts are saved, a pixel that is not digits is not'), s.siteTitle === 'New Name' && s.tagline === 'Another line' && s.locality === 'Vermont' && s.metaPixelId === '1234567890' && (await page.locator('[data-plain-field="metaPixelId"]').innerText()).includes('digits'))
  await t.press(page.locator('[data-picture-of="socialImage"]'))
  await page.setInputFiles('[data-file]', {name: 'share.png', mimeType: 'image/png', buffer: Buffer.from('xx')}); await page.waitForTimeout(200)
  check(at('the share picture is chosen'), (await t.s()).socialImage?.asset._ref === 'image-new123-800x1000-jpg')
  if (await page.locator('[data-pictures-close]').count()) await t.press(page.locator('[data-pictures-close]'))

  /* results */
  await t.press(t.words('Who said it')); await t.type('Cy')
  s = await t.s()
  check(at('a result is typed where it stands, and keeps what is not shown'), s.proofStats[0].name === 'Cy' && s.proofStats[0].quote === 'kept', JSON.stringify(s.proofStats[0]))
  await t.press(t.words('Number')); await t.type('30%')
  await t.press(t.words('Sentence')); await t.type('in sales.')
  s = await t.s()
  check(at('the number and the sentence: the stat keeps its other words, the sentence its space'), s.proofStats[0].stat === '30% Increase' && s.proofStats[0].rest === ' in sales.', JSON.stringify(s.proofStats[0]))
  /* changed where the cursor stands, not typed over: the other words are not said twice */
  await t.press(t.words('Number')); await page.keyboard.press('End'); await page.keyboard.type('+'); await page.keyboard.press('Enter'); await t.wait()
  s = await t.s()
  check(at('the number changed in place keeps the other words once'), s.proofStats[0].stat === '30%+ Increase', s.proofStats[0].stat)
  await t.entry('proofStats', 'r1').locator('select').selectOption('/work/bar'); await t.wait()
  check(at('its case study is chosen from a list'), (await t.s()).proofStats[0].href === '/work/bar')
  await t.press(page.locator('[data-add="proofStats"]')); await t.type('5x')
  s = await t.s()
  check(at('a result is added'), s.proofStats.length === 3 && s.proofStats[2].stat === '5x')
  await t.press(t.remove())
  check(at('and removed'), (await t.s()).proofStats.length === 2)
  await t.undo(); check(at('Undo'), (await t.s()).proofStats.length === 3)
  await t.redo(); check(at('Redo'), (await t.s()).proofStats.length === 2)
  await page.locator('[data-tool-bar]').click({position: {x: 4, y: 4}})
  await t.drag(t.entry('proofStats', 'r2'), t.entry('proofStats', 'r1'), 'y')
  check(at('results drag'), keys((await t.s()).proofStats) === 'r2,r1', keys((await t.s()).proofStats))

  /* fonts */
  await page.setInputFiles('[data-font-file]', {name: 'New.woff2', mimeType: 'font/woff2', buffer: Buffer.from('xx')}); await page.waitForTimeout(150)
  check(at('a font is added, labelled for the build'), (await page.locator('[data-font]').count()) === 2 && await page.evaluate(() => window.__assets.some((a) => a.originalFilename === 'New.woff2' && a.label === 'site-font')))
  await page.setInputFiles('[data-font-file]', {name: 'no.txt', mimeType: 'text/plain', buffer: Buffer.from('xx')}); await page.waitForTimeout(150)
  check(at('another kind of file is refused in words'), (await page.locator('[data-not-saved]').innerText()).includes('Font files only'))
  await t.press(page.locator('[data-font="Old.woff2"] [data-font-remove]'))
  check(at('the bin asks first'), !(await page.evaluate(() => window.__deleted)) && (await page.locator('[data-font]').count()) === 2)
  await page.waitForTimeout(500)
  await t.press(page.locator('[data-font="Old.woff2"] [data-font-remove]'))
  await page.waitForTimeout(150)
  check(at('a second press removes it'), (await page.evaluate(() => window.__deleted ?? [])).join() === 'file-a' && (await page.locator('[data-font]').count()) === 1)

  check(at('still nothing sideways'), (await sideways()) <= 0, String(await sideways()))
  await t.ctx.close()
}

/* Publish: what has changed, both if both have; a save that fails is said */
{
  const t = await open(1440, 900, false)
  const {page} = t
  const published = () => page.evaluate(() => (window.__publishes ?? []).map((p) => p[0]).join())
  check('Publish is off with nothing changed', (await page.locator('[data-publish]').getAttribute('data-off')) === 'true')
  await t.press(t.words('step1Heading')); await t.type('Hi')
  await t.press(page.locator('[data-publish]')); await page.waitForTimeout(300)
  check('Publish publishes the form alone when only it changed', (await published()) === 'contactForm', await published())
  await t.press(t.words('Site name')); await t.type('N')
  await page.evaluate(() => { window.__publishes = [] })
  await t.press(page.locator('[data-publish]')); await page.waitForTimeout(300)
  check('and both when both have', (await published()) === 'siteSettings,contactForm', await published())
  await page.evaluate(() => { window.__fail = true })
  await t.press(t.words('Company name')); await t.type('Lost LLC')
  await page.waitForTimeout(400)
  check('a save that fails is said', (await page.locator('[data-not-saved]').count()) === 1)
  await t.ctx.close()
}

check('no page errors', !errors.length, errors.slice(0, 4).join(' | '))
await browser.close()
done()
