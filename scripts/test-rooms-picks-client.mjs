/*
  Picks and notes in an ordinary room (not Browse): Send my picks is there, a sketch takes a note without being picked, notes and
  Sent are still there in a new tab, Yes and No look alike until answered, and Chris sees the picks in the Rooms tool.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-picks-client.mjs [folder for pictures]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const shots = process.argv[2]
const browser = await chromium.launch()
const A = 'https://rumeaudesign.co/api/rooms-admin'
const errors = []

for (const [size, viewport] of [['computer', {width: 1440, height: 900}], ['phone', {width: 390, height: 844}]]) {
  const context = await browser.newContext({viewport, deviceScaleFactor: shots ? 2 : 1})
  const shot = async (page, name) => { if (shots) await page.screenshot({path: path.join(shots, `${size}-${name}.png`), style: '#demo-toast {visibility: hidden}'}) }
  const open = async () => {
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
    // the demo answers the admin API only once it has swapped in its fetch, and is ready when its last room is closed
    await page.waitForFunction(() => !String(window.fetch).includes('[native code]'), null, {polling: 250, timeout: 120000})
    await page.evaluate(async (a) => { for (let i = 0; i < 240; i++) { const rooms = await (await fetch(a + '/rooms')).json().catch(() => []); if (rooms.some?.((r) => r.slug === 'gristmill-bakery' && r.status === 'closed')) return; await new Promise((ok) => setTimeout(ok, 500)) } }, A)
    await page.waitForTimeout(1000)
    await page.click('#bar [data-view="client"]')
    await page.click('#bar [data-room="halfmoon-coffee"]')
    await page.waitForSelector('#room [data-tile$=":9"]', {timeout: 30000})
    await page.waitForTimeout(800)
    return page
  }
  const look = async (page, n) => { await page.locator(`#room [data-tile$=":${n}"]:not([data-picks-tray] *)`).first().click(); await page.waitForSelector('.room-viewer') }
  const shut = async (page) => { await page.locator('.room-viewer [data-close]').click(); await page.waitForTimeout(200) }

  const page = await open()
  const bar = page.locator('[data-picks-tray]')
  check(`${size}: an ordinary room with picks has the picks line`, (await bar.count()) === 1)
  check(`${size}: with Send my picks`, (await bar.innerText()).includes('Send my picks'))

  const colours = await page.locator('#room [data-answer]').evaluateAll((all) => all.slice(0, 2).map((b) => { const s = getComputedStyle(b); return [s.backgroundColor, s.color, s.borderTopColor, s.borderBottomColor].join() }))
  check(`${size}: Yes and No look alike until answered`, colours.length === 2 && colours[0] === colours[1], colours.join(' | '))
  await page.locator('#room [data-answer]').first().scrollIntoViewIfNeeded()
  await shot(page, '1-question')

  await look(page, 3)
  const note = page.locator('.room-viewer [data-pick-note]')
  check(`${size}: a sketch that is not picked takes a note`, (await note.count()) === 1)
  await note.fill('too busy for a small cup')
  await shot(page, '2-note-without-a-pick')
  await shut(page)
  check(`${size}: the note shows in the line, apart from the picks`, /Your notes\s*3/.test((await bar.innerText()).replace(/\n/g, ' ')), JSON.stringify(await bar.innerText()))
  check(`${size}: and the sketch is not picked`, (await page.locator('.browse-picks [data-tile$=":3"][data-noted]').count()) === 1)

  await look(page, 9)
  await note.fill('love the lettering')
  await page.locator('.room-viewer [data-pick]').click(); await page.waitForTimeout(400)
  check(`${size}: dropping a pick keeps its words in sight`, (await note.inputValue()) === 'love the lettering')
  await page.locator('.room-viewer [data-pick]').click(); await page.waitForTimeout(400)
  await shut(page)
  await shot(page, '3-picks-line')
  check(`${size}: nothing scrolls sideways`, (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  check(`${size}: the line is one row`, (await bar.boundingBox()).height < 70, JSON.stringify(await bar.boundingBox()))

  await bar.locator('[data-send-picks]').click(); await page.waitForTimeout(1000)
  check(`${size}: it says Sent`, /Sent/.test(await bar.innerText()))
  await shot(page, '4-sent')

  const room = await page.evaluate(async (a) => { const rooms = await (await fetch(a + '/rooms')).json(); return (await fetch(`${a}/rooms/${rooms.find((r) => r.slug === 'halfmoon-coffee').id}`)).json() }, A)
  const said = room.notes.map((n) => n.body).find((b) => b.startsWith('Picks:'))
  check(`${size}: Chris gets the picks and both notes`, said === 'Picks: #9 (love the lettering), #14\nNotes: #3 (too busy for a small cup)', JSON.stringify(said))

  // back another day: a new tab in the same browser
  const later = await open()
  const bar2 = later.locator('[data-picks-tray]')
  await look(later, 9)
  check(`${size}: in a new tab the note is still there`, (await later.locator('.room-viewer [data-pick-note]').inputValue()) === 'love the lettering')
  await shut(later)
  check(`${size}: and it still says Sent`, /Sent/.test(await bar2.innerText()), JSON.stringify(await bar2.innerText()))
  await look(later, 9)
  await later.locator('.room-viewer [data-pick-note]').fill('love it, larger')
  await shut(later)
  check(`${size}: a changed note can be sent again`, (await bar2.innerText()).includes('Send my picks'))

  // Chris's side: What they said, in the Rooms tool
  check(`${size}: the Rooms tool gets everyone's picks, sent or not`, JSON.stringify(room.picks.map((p) => [p.name, p.number, p.sent])) === JSON.stringify([['Jordan', 9, true], ['Jordan', 14, true], ['Sam', 14, false]]), JSON.stringify(room.picks))
  await page.click('#bar [data-view="studio"]')
  await page.locator('[data-room-card], [data-room-row], button, a').filter({hasText: 'Halfmoon Coffee'}).filter({visible: true}).last().click()
  await page.locator('[data-manage]').click()
  await page.getByText('What they said', {exact: true}).first().click()
  const picks = page.locator('[data-room-picks]')
  await picks.waitFor()
  check(`${size}: and says who picked what`, /Jordan picked #9, #14\s+Sam picked #14 \(not sent yet\)/.test((await picks.innerText()).replace(/\n+/g, ' ')), JSON.stringify(await picks.innerText()))
  await shot(page, '5-what-they-said')
  await context.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
