/*
  Words typed on the preview, the way Pages does it (studio/tools/rooms/previewWords.tsx), on the clickable demo:
  what Chris wrote can be typed where it stands on the computer's pages and the phone's, goes through the update's own
  one change (Undo, a draft's saving, a sent update's Send changes), and is stored as the plain string it was. What the
  client wrote, and every label and count, cannot.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-type-on-page.mjs
  (local check, like test-rooms-demo.mjs: build-check has no browser; test-rooms-deck.yml runs it.)
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {A as ADMIN, contentsOpen, DEMO, roomsCall, seededRooms, phoneView} from './lib/rooms-demo.mjs'

/** The words as read, not as set: the composer ties and hyphenates them on the page. */
const read = (t) => t.replace(/\u00a0/g, ' ').replace(/\u00ad/g, '')
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

async function start(phone) {
  const ctx = await browser.newContext(phone ? {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true} : {viewport: {width: 1500, height: 1000}})
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  await contentsOpen(page)
  await page.goto(DEMO)
  const call = roomsCall(page)
  let rooms = await seededRooms(page, call)
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const full = await call(`/rooms/${hm.id}`)
  const p2 = full.phases.find((p) => p.name === 'Rough sketches')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {phaseId: p2.id, dateLabel: 'Dec 20'})
  for (const it of full.items.filter((i) => i.kind === 'sketch' && i.phase_id === p2.id).slice(0, 8)) await call(`/items/${it.id}/update`, 'POST', {updateId: draft.id})
  const blocks = [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'words', own: true}, {id: 'b3', type: 'note', own: true, heading: 'About the colours', text: 'First thoughts.\n\nNot a palette.'}, {id: 'b4', type: 'questions'}, {id: 'b5', type: 'set', own: true}, {id: 'b6', type: 'next'}]
  await call(`/updates/${draft.id}`, 'PATCH', {words: 'Round two: three of your picks.\n\nLook at the second one.', next: 'Tell me your three by Friday.', blocks_json: JSON.stringify(blocks)})
  await call(`/rooms/${hm.id}/notes`, 'POST', {kind: 'decision', source: 'call', body: 'Keep the half-moon inside the name?', phaseId: p2.id, updateId: draft.id, isQuestion: true})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  const stored = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id)
  const note = async () => JSON.parse((await stored()).blocks_json).find((b) => b.id === 'b3')
  return {page, ctx, call, hm, draft, stored, note, prev: page.frameLocator('iframe[data-preview]'), wait: (ms = 600) => page.waitForTimeout(ms)}
}

// ---- the computer --------------------------------------------------------------------
{
  const {page, ctx, prev, stored, note, wait} = await start(false)
  const rail = page.frameLocator('iframe[data-rail]')
  await rail.locator('section.fr').first().waitFor()
  const typing = prev.locator('[data-typing]')
  const undo = page.locator('[data-undo]').first()
  const redo = page.locator('[data-redo]').first()
  /** show the page that holds this, then click the very end of its last line */
  const pageWith = async (sel) => {
    const i = await rail.locator('body').evaluate((b, s) => [...b.querySelectorAll('section.fr')].findIndex((x) => x.querySelector(s)), sel)
    await rail.locator('section.fr').nth(i).click()
    await wait(400)
    return i
  }
  const clickOn = async (loc) => { const b = await loc.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait(300) }
  const toEnd = () => page.keyboard.press('Control+End')
  const leave = async () => { await page.keyboard.press('Escape'); await wait() }

  await pageWith('.pz-words')
  const words = prev.locator('section.fr:visible .pz-words .t')
  check('words Chris wrote say they can be typed, by the cursor alone', (await words.getAttribute('data-words-at')) === 'words' && (await words.evaluate((e) => getComputedStyle(e).cursor)) === 'text' && (await words.evaluate((e) => getComputedStyle(e).outlineStyle)) === 'none')
  check('the page’s label over them does not', (await prev.locator('section.fr:visible .pz-words h2').getAttribute('data-words-at')) === null)
  const undoOff = await undo.isDisabled()
  const boxWas = await words.boundingBox()
  await clickOn(words.locator('p').last())
  check('one click types there', (await typing.count()) === 1)
  check('with nothing over the words and no margin round them', (await typing.evaluate((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); const top = e.ownerDocument.elementFromPoint(r.left + 3, r.top + 3); return s.paddingTop === '0px' && s.marginTop === '0px' && e.contains(top) && s.outlineStyle === 'solid' })))
  check('clicking did not make the page hand-made or take an Undo step', (await stored()).layout_json === '{}' && (await undo.isDisabled()) === undoOff)
  const boxNow = await typing.boundingBox()
  check('nothing jumps when typing starts', Math.abs(boxNow.y - boxWas.y) < 4 && Math.abs(boxNow.x - boxWas.x) < 4, JSON.stringify([boxWas, boxNow]))
  await toEnd()
  await page.keyboard.type(' Then call me.')
  await wait(200)
  check('the panel shows the words as they are typed', (await page.locator('[data-type="words"] textarea').first().inputValue()).endsWith('second one. Then call me.'), await page.locator('[data-type="words"] textarea').first().inputValue())
  check('typing keeps the cursor: the page was not drawn again under it', (await typing.count()) === 1 && (await typing.evaluate((e) => e === e.ownerDocument.activeElement)))
  check('nothing is saved while typing', (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one.')
  await page.keyboard.press('Control+b')
  await page.keyboard.type(' Plain.')
  check('no bold in words stored as plain text', (await typing.locator('b, strong').count()) === 0)
  await leave()
  check('Escape leaves and the draft saves the plain string', (await typing.count()) === 0 && (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one. Then call me. Plain.', JSON.stringify((await stored()).words))
  await undo.click(); await wait()
  check('one Undo takes back the whole stretch of typing', (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one.' && (await words.innerText().then(read)).includes('second one.') && !(await words.innerText().then(read)).includes('call me'))
  await redo.click(); await wait()
  check('and Redo brings it back', (await stored()).words.endsWith('Then call me. Plain.'))

  // three clicks, inside the preview's frame
  await clickOn(words.locator('p').last())
  const p0 = typing.locator('[data-para]').first()
  await p0.click({clickCount: 3})
  const took = await p0.evaluate((p) => { const s = p.ownerDocument.getSelection(); return {text: s.toString(), inside: p.contains(s.anchorNode) && p.contains(s.focusNode), end: [s.focusNode === p, s.focusNode.nodeName, s.focusOffset]} })
  await page.keyboard.type('New first.')
  await leave()
  check('three clicks take one paragraph, and typing keeps the break after it', took.inside && (await stored()).words === 'New first.\n\nLook at the second one. Then call me. Plain.', JSON.stringify([took, (await stored()).words]))
  await undo.click(); await wait()

  // a long paste: it goes in as plain words, the pages are dealt again when the typing stops
  const nPages = await rail.locator('section.fr').count()
  await clickOn(words.locator('p').last())
  await toEnd()
  await page.keyboard.press('Enter')
  const long = Array.from({length: 14}, (_, i) => `Paragraph ${i + 1}. ` + 'The mark should read at a cup sleeve’s size and on the side of a van. '.repeat(6).trim()).join('\n\n')
  await typing.evaluate((el, t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); dt.setData('text/html', '<b style="color:red">' + t + '</b>'); el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true})) }, long)
  await wait(300)
  check('a long paste stays in view while typing: the frame grows with it', await page.locator('iframe[data-preview]').evaluate((f) => f.contentDocument.querySelector('[data-typing]').getBoundingClientRect().bottom <= f.clientHeight + 1 && f.contentDocument.scrollingElement.scrollTop === 0))
  await leave()
  const pasted = (await stored()).words
  check('the paste is stored as plain paragraphs', pasted.includes('Then call me. Plain.\n\nParagraph 1.') && pasted.endsWith('side of a van.') && !pasted.includes('<'), pasted.slice(0, 200))
  check('and the words run on to more pages', (await rail.locator('section.fr').count()) > nPages, `${nPages} ${await rail.locator('section.fr').count()}`)

  // a later piece of the same words: typing there changes only its own paragraphs
  const last = await rail.locator('body').evaluate((b) => [...b.querySelectorAll('section.fr')].map((x, i) => (x.querySelector('.pz-words') ? i : -1)).filter((i) => i >= 0).at(-1))
  await rail.locator('section.fr').nth(last).click(); await wait(400)
  await clickOn(prev.locator('section.fr:visible .pz-words .t p').last())
  await toEnd()
  await page.keyboard.type(' LAST')
  await leave()
  check('typing on a later page of long words changes only its end', (await stored()).words === pasted + ' LAST', (await stored()).words.slice(-80))
  await undo.click(); await wait()
  await undo.click(); await wait()
  check('Undo takes the paste back whole', (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one. Then call me. Plain.')

  // emptied
  await pageWith('.pz-words')
  await clickOn(words.locator('p').last())
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace')
  await leave()
  check('emptying the words empties them', !(await stored()).words && (await rail.locator('.pz-words').count()) === 0)
  await undo.click(); await wait()
  check('and Undo brings them back', (await stored()).words.startsWith('Round two') && (await rail.locator('.pz-words').count()) === 1)

  // a note: heading (one line) and text
  await pageWith('.pz-note')
  await clickOn(prev.locator('section.fr:visible .pz-note h2'))
  await toEnd(); await page.keyboard.type(' again'); await page.keyboard.press('Enter'); await wait()
  check('a note’s heading is one line: Enter ends the typing', (await typing.count()) === 0 && (await note()).heading === 'About the colours again', (await note()).heading)
  await clickOn(prev.locator('section.fr:visible .pz-note .t'))
  await toEnd(); await page.keyboard.press('Enter'); await page.keyboard.type('Third.'); await leave()
  check('a note’s text takes paragraphs', (await note()).text === 'First thoughts.\n\nNot a palette.\n\nThird.', JSON.stringify((await note()).text))
  check('the panel shows the same', (await page.locator('[data-block][data-type="note"]').getByLabel('Text').inputValue()) === (await note()).text)

  // the next steps, then switching page in the middle of typing
  const at = await pageWith('.pz-next')
  await clickOn(prev.locator('section.fr:visible .pz-next .panel p'))
  await toEnd(); await page.keyboard.type(' Or text me.')
  await rail.locator('section.fr').nth(0).click(); await wait()
  check('another page picked mid-typing: the words are kept', (await stored()).next === 'Tell me your three by Friday. Or text me.', (await stored()).next)
  check('and that page is shown', at !== 0 && (await rail.locator('section.fr').nth(0).getAttribute('class')).includes('sel'))
  await pageWith('.pz-next')
  await clickOn(prev.locator('section.fr:visible .pz-next .panel p'))
  await toEnd(); await page.keyboard.type(' X')
  await page.keyboard.press('ArrowUp')
  check('arrow keys move the cursor, not the page', (await typing.count()) === 1)
  const shape = page.getByRole('button', {name: '3:2'})
  await shape.scrollIntoViewIfNeeded()
  const was = await shape.boundingBox()
  await page.mouse.move(was.x + 10, was.y + 10); await page.mouse.down(); await wait(300)
  check('a press that ends the typing does not move the screen from under the pointer', Math.abs((await shape.boundingBox()).y - was.y) < 4, JSON.stringify([was, await shape.boundingBox()]))
  await page.mouse.up(); await wait()
  check('a change of shape mid-typing keeps the words', (await stored()).next.includes('Or text me. X'), (await stored()).next)

  // 3:2
  await pageWith('.pz-note')
  await clickOn(prev.locator('section.fr:visible .pz-note h2'))
  check('3:2 pages type too', (await typing.count()) === 1 && (await prev.locator('section.fr.std:visible').count()) === 1)
  await leave()
  await page.getByRole('button', {name: '16:9'}).click(); await wait()

  // what is not his
  await rail.locator('section.fr').nth(0).click(); await wait()
  check('the cover’s name, date and the strip are not for typing', (await prev.locator('section.fr:visible :is(.cv-m, .strip) [data-words-at], section.fr:visible :is(.cv-m, .strip)[data-words-at]').count()) === 0)

  // dragging a box of words still moves it
  await pageWith('.pz-note')
  const hb = prev.locator('.hb[data-block="b3"]')
  const b = await hb.locator('[data-h="right"]').boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x - 150, b.y + b.height / 2, {steps: 8}); await page.mouse.up(); await wait()
  check('a box of words is still arranged by dragging, without typing', (await stored()).layout_json.includes('"hand"') && (await typing.count()) === 0)
  await clickOn(prev.locator('section.fr:visible .pz-note h2'))
  check('and on the page by hand one click still types, the boxes out of the way', (await typing.count()) === 1 && !(await prev.locator('[data-hand-ov]').isVisible()))
  await leave()
  check('the boxes come back after', await prev.locator('[data-hand-ov]').isVisible())

  await ctx.close()
  check('no page errors on the computer', errors.length === 0, errors.join(' | '))
}

{
  // a sent update: the change waits for Send changes, with Undo
  const {page, ctx, prev, stored, call, hm, wait} = await start(false)
  await call(`/rooms/${hm.id}/people`, 'POST', {name: 'Test person'})
  await page.getByRole('button', {name: 'Send to client'}).click()
  await page.getByRole('button', {name: 'Send', exact: true}).click(); await wait(1200)
  const rail = page.frameLocator('iframe[data-rail]')
  const i = await rail.locator('body').evaluate((b) => [...b.querySelectorAll('section.fr')].findIndex((x) => x.querySelector('.pz-next')))
  await rail.locator('section.fr').nth(i).click(); await wait(400)
  const p = prev.locator('section.fr:visible .pz-next .panel p')
  const box = await p.boundingBox()
  await page.mouse.click(box.x + 3, box.y + 3); await wait(300)
  await page.keyboard.press('Control+End'); await page.keyboard.type(' Sent words.'); await page.keyboard.press('Escape'); await wait()
  const send = page.locator('[data-send]').first()
  check('a sent update: typing waits for Send changes', (await stored()).next === 'Tell me your three by Friday.' && (await send.innerText().then(read)).includes('Send changes') && (await prev.locator('section.fr:visible .pz-next').innerText().then(read)).includes('Sent words.'))
  await page.locator('[data-undo]').first().click(); await wait()
  check('Undo leaves nothing to send', !(await send.innerText().then(read)).includes('Send changes') && !(await prev.locator('section.fr:visible .pz-next').innerText().then(read)).includes('Sent words.'))
  await page.locator('[data-redo]').first().click(); await wait()
  await send.getByRole('button', {name: 'Send changes'}).click(); await wait(900)
  check('Send changes sends the typed words', (await stored()).next === 'Tell me your three by Friday. Sent words.', (await stored()).next)
  await ctx.close()
}

// ---- a phone -------------------------------------------------------------------------
{
  const {page, ctx, prev, stored, note, wait} = await start(true)
  await phoneView(page, 'pages'); await wait(1200)
  const typing = prev.locator('[data-typing]')
  const words = prev.locator('[data-bid="b2"] .c6')
  const tap = async (loc) => {
    await loc.evaluate((e) => e.scrollIntoView({block: 'center'})); await wait(250)
    const b = await loc.boundingBox(); await page.touchscreen.tap(b.x + Math.min(40, b.width / 2), b.y + 8); await wait(500)
  }
  await tap(words.locator('p').first())
  check('phone: one tap on his words types there', (await typing.count()) === 1 && (await typing.evaluate((e) => e === e.ownerDocument.activeElement)))
  check('phone: nothing stands over them: no drag handle, no bar, no thick outline', (await page.locator('[data-phone-blockbar]').count()) === 0 && (await words.evaluate((e) => getComputedStyle(e).outlineStyle)) === 'none')
  await page.keyboard.press('Control+End'); await page.keyboard.type(' From the phone.')
  await page.keyboard.press('Escape'); await wait()
  check('phone: the draft saves the plain string', (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one. From the phone.', JSON.stringify((await stored()).words))
  check('phone: then the block is picked, to be moved', (await page.locator('[data-phone-blockbar]').count()) === 1)
  await page.locator('[data-undo]').first().click(); await wait()
  check('phone: one Undo', (await stored()).words === 'Round two: three of your picks.\n\nLook at the second one.')
  await tap(prev.locator('[data-bid="b3"] .ph2'))
  await page.keyboard.press('Control+End'); await page.keyboard.type('!')
  // from one text straight into another: one tap, nothing opens over it, and both keep their words
  await tap(prev.locator('[data-bid="b6"] .pnext > p'))
  check('phone: one tap goes on in other words', (await typing.count()) === 1 && (await prev.locator('[data-bid="b6"] [data-typing]').count()) === 1 && (await page.locator('[data-phone-blockbar]').count()) === 0)
  await page.keyboard.press('Control+End'); await page.keyboard.type(' Thanks.')
  await tap(prev.locator('[data-bid="b3"] .ph2')); await wait()
  check('phone: and both keep what was typed', (await stored()).next === 'Tell me your three by Friday. Thanks.' && (await note()).heading === 'About the colours!' && (await prev.locator('[data-bid="b3"] [data-typing]').count()) === 1, JSON.stringify([(await stored()).next, (await note()).heading]))
  await page.keyboard.press('Escape'); await wait(); await page.locator('[data-undo]').first().click(); await wait()
  await tap(prev.locator('[data-bid="b3"] .ph2'))
  // a tap elsewhere ends the typing and does nothing else
  await tap(prev.locator('[data-bid="b1"] .pl').first())
  check('phone: a tap elsewhere keeps the words', (await note()).heading === 'About the colours!' && (await typing.count()) === 0, (await note()).heading)
  await tap(prev.locator('[data-bid="b6"] .pnext > p'))
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Escape'); await wait()
  check('phone: emptying the next steps', !(await stored()).next && (await prev.locator('[data-bid="b6"]').count()) === 0)
  await page.locator('[data-undo]').first().click(); await wait()
  check('phone: and Undo', (await stored()).next === 'Tell me your three by Friday.')
  await ctx.close()
}

// ---- an update with no words of its own: the room's note at the top stands on the cover ----
for (const phone of [false, true]) {
  const {page, ctx, call, hm, draft, stored, prev, wait} = await start(phone), how = phone ? 'phone' : 'computer'
  await call(`/updates/${draft.id}`, 'PATCH', {words: '', blocks_json: JSON.stringify([{id: 'b1', type: 'cover'}, {id: 'b2', type: 'words'}])})
  const intro = (await call(`/rooms/${hm.id}`)).room.intro
  await page.locator('[data-back]').first().click(); await wait()
  await page.locator('[data-list-away], [data-rooms-root]').getByRole('button', {name: /Gristmill/}).first().click(); await wait(1200); await page.locator('[data-back]').first().click(); await wait()
  await page.locator('[data-list-away], [data-rooms-root]').getByRole('button', {name: /Halfmoon Coffee/}).first().click(); await wait(800); await page.getByRole('button', {name: `Open update ${draft.number}`}).click(); await wait(1500)
  if (phone) { await phoneView(page, 'pages'); await wait(1500) }
  const at = prev.locator('[data-words-at="words"]').first()
  check(`${how}: the room's note on the cover can be typed over`, !!intro && (await at.innerText().then(read)).includes(intro))
  const press = async () => { const b = await at.boundingBox(); if (phone) await page.touchscreen.tap(b.x + 20, b.y + 6); else await page.mouse.click(b.x + 20, b.y + 6); await wait(500) }
  await press(); await page.keyboard.press('Escape'); await wait()
  check(`${how}: looking changes nothing`, !(await stored()).words && (await call(`/rooms/${hm.id}`)).room.intro === intro)
  await press(); await page.keyboard.type('Round three.'); await page.keyboard.press('Escape'); await wait(900)
  check(`${how}: the first letter takes its place, in this update alone`, (await stored()).words === 'Round three.' && (await call(`/rooms/${hm.id}`)).room.intro === intro, JSON.stringify((await stored()).words))
  await ctx.close()
}

check('no page errors', errors.length === 0, errors.join(' | '))
// ---- headings, buttons, the cover title, a question and a file's name (D10) --------------
for (const phone of [false, true]) {
  const {page, ctx, call, hm, draft, stored, prev, wait} = await start(phone)
  const on = phone ? 'phone' : 'computer'
  const blocks = [{id: 'b1', type: 'cover'}, {id: 'b4', type: 'questions'}, {id: 'b7', type: 'files', own: true}, {id: 'b6', type: 'next'}]
  const sent = await page.evaluate(async ([url, phase, update]) => {
    const form = new FormData()
    form.set('phaseId', String(phase)); form.set('updateId', String(update)); form.set('kind', 'file'); form.set('caption', 'Logo files.zip')
    form.set('original', new File(['x'], 'Logo files.zip', {type: 'application/zip'}))
    const r = await fetch(url, {method: 'POST', body: form}); return `${r.status} ${await r.text()}`
  }, [`${ADMIN}/rooms/${hm.id}/items`, draft.phase_id, draft.id])
  check(`${on}: a final file is in`, sent.startsWith('20'), sent)
  await call(`/updates/${draft.id}`, 'PATCH', {blocks_json: JSON.stringify(blocks)})
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await wait(1500)
  if (phone) { await phoneView(page, 'pages'); await wait(1500) }
  const typing = prev.locator('[data-typing]')
  const block = async (id) => JSON.parse((await stored()).blocks_json).find((b) => b.id === id)
  const questions = async () => (await call(`/rooms/${hm.id}`)).notes.filter((n) => n.update_id === draft.id && n.is_question)
  const show = async (sel) => {
    if (phone) return
    const rail = page.frameLocator('iframe[data-rail]')
    const i = await rail.locator('body').evaluate((b, s) => [...b.querySelectorAll('section.fr')].findIndex((x) => x.querySelector(s)), sel)
    await rail.locator('section.fr').nth(Math.max(0, i)).click(); await wait(400)
  }
  /** click or tap the words, type over them all, and leave */
  const retype = async (at, sel, text) => {
    await show(sel)
    const el = prev.locator(`[data-words-at="${at}"]:visible`).first()
    await el.evaluate((e) => e.scrollIntoView({block: 'center'})); await wait(200)
    const r = await el.boundingBox()
    if (phone) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
    await wait(300)
    const open = (await typing.count()) === 1
    await page.keyboard.press('Control+a')
    if (text) await page.keyboard.type(text); else await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter'); await wait(900)
    return open
  }
  const coverSel = phone ? '.pcover' : '.cv-t'
  check(`${on}: the cover title is typed on the page`, (await retype('title:b1', coverSel, 'A new mark')) && (await block('b1')).heading === 'A new mark', JSON.stringify(await block('b1')))
  check(`${on}: and drawn there`, (await prev.locator(`${coverSel} h2:visible`).first().innerText().then(read)).includes('A new mark'))
  await retype('title:b1', coverSel, '')
  if ((await typing.count()) === 1) { await page.keyboard.press('Escape'); await wait(900) }
  check(`${on}: emptied, nothing of his own is stored`, !(await block('b1')).heading)
  check(`${on}: a button’s words are typed on the button, spaces and all`, (await retype('word:b4:yes', '.q', 'Yes please do')) && (await block('b4')).words?.yes === 'Yes please do', JSON.stringify(await block('b4')))
  check(`${on}: a heading too`, (await retype('word:b4:questionsOne', '.q', 'One thing to ask')) && (await block('b4')).words?.questionsOne === 'One thing to ask', JSON.stringify(await block('b4')))
  const q = (await questions())[0]
  check(`${on}: an unsent question’s words are typed on the page`, (await retype(`question:${q.id}`, '.q', 'Keep the moon?')) && (await questions())[0].body === 'Keep the moon?', (await questions())[0].body)
  if (!phone) {
    const file = async () => (await call(`/rooms/${hm.id}`)).items.find((i) => i.kind === 'file' && i.update_id === draft.id && !i.deleted)
    const f0 = await file()
    check('computer: a final file’s name is typed on the page, and keeps its ending', !!f0 && (await retype(`file:${f0.number}`, '.links', 'Your logos')) && (await file()).caption === 'Your logos.zip', JSON.stringify(await file()))
    await call(`/updates/${draft.id}/publish`, 'POST', {})
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await wait(2000)
    await show('.q')
    check('computer: once sent, the question gives no sign of typing', (await prev.locator('[data-words-at^="question:"]').count()) === 0)
  }
  await ctx.close()
}

await browser.close()
done()
