/*
  src/lib/rooms/deck/render.ts - the deck drawn to HTML strings, for the
  client page and the Rooms tool preview alike. Every word from the labels,
  every string escaped, nothing a closed room or a locked question should not
  offer.
  Usage: node scripts/test-rooms-deck-render.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_LABELS} from '../src/lib/rooms/deckData.ts'
import {composeRoom, tilesFor} from '../src/lib/rooms/deck/compose.ts'
import {renderPages, renderPhone, renderViewer, renderSheet, renderMenu, loomEmbed, waitingCount} from '../src/lib/rooms/deck/render.ts'
import {deckCtx, deckRoom, update, update2, sketches, QID} from './lib/deck-fixtures.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
const {check, done} = checker()

const text = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const ctx = deckCtx()
const pages = composeRoom(ctx.room, ctx.updates)
const desk = renderPages(pages, ctx)
const phone = renderPhone(ctx)
const withQ = (q) => deckCtx({updates: [deckCtx().updates[0], {...update2(), questions: [{...update2().questions[0], ...q}]}]})

check('every page drawn with its key', (desk.match(/data-key="\d+:[0-9m]+"/g) || []).length === pages.length)
check('pieces carry their kind', /data-piece="set"/.test(desk) && /data-piece="decisions"/.test(desk) && /data-piece="progress"/.test(desk))
const all = Object.fromEntries(Object.keys(DEFAULT_LABELS).map((k) => [k, `«${k}»`]))
const swapped = renderPages(pages, {...ctx, labels: all}) + renderPhone({...ctx, labels: all}) + renderViewer(tilesFor(ctx.updates[1], ctx.room), 0, {...ctx, labels: all}, false) + renderSheet(pages, {...ctx, labels: all}) + renderMenu({...ctx, labels: all})
const defaults = ['A question for you', 'Yes', 'What happens next', 'Where we are', 'Tap one to see it bigger', 'You picked', 'Already agreed', 'You asked', 'Update 2', 'Menu', 'Close', 'Step 2', 'Start here', 'Sketch', 'page 1 of', 'What’s included']
check('no default English when every label is overridden', !defaults.some((s) => text(swapped).includes(s)), defaults.filter((s) => text(swapped).includes(s)).join(', '))
check('viewer Pick button uses its label', text(renderViewer(tilesFor(ctx.updates[1], ctx.room), 0, {...ctx, labels: all}, false)).includes('«pick»'))
check('overridden labels are what shows', text(swapped).includes('«questionsOne»') && text(swapped).includes('«youPicked»'))

const hostile = deckCtx({room: deckRoom({company: '<b>&Co "x"'}), updates: [{...update2(), questions: [{...update2().questions[0], body: 'Is "<script>alert(1)</script>" ok?'}], quote: {body: '"><img src=x onerror=1>', author: 'J'}}]})
const hh = renderPages(composeRoom(hostile.room, hostile.updates), hostile) + renderPhone(hostile) + renderMenu(hostile)
check('markup in data is escaped', !hh.includes('<b>&Co') && !hh.includes('<script>') && !hh.includes('<img src=x'))
check('quotes escaped inside attributes', !/="[^"]*<[^"]*"/.test(hh.replace(/="[^"]*"/g, (m) => (m.includes('<') ? m : '=""'))))

check('unanswered question: Yes and No', phone.includes(`data-answer="${QID}" data-v="yes"`) && phone.includes(`data-answer="${QID}" data-v="no"`))
check('the desktop draws the same buttons', desk.includes(`data-answer="${QID}" data-v="yes"`))
const yes = renderPhone(withQ({answer: 'yes', answeredBy: 'Jordan'}))
check('answered: You said yes. + Change', text(yes).includes('You said yes.') && yes.includes(`data-change="${QID}"`) && !yes.includes(`data-answer="${QID}"`))
check('the viewer’s own answer wins over the stored one', text(renderPhone({...ctx, answers: new Map([[QID, 'no']])})).includes('You said no.'))
check('a cleared answer brings the buttons back', renderPhone({...withQ({answer: 'yes'}), answers: new Map([[QID, null]])}).includes(`data-answer="${QID}"`))
const lock = renderPhone(withQ({answer: 'no', locked: true}))
check('locked: the answer, no buttons', text(lock).includes('You said no.') && !/data-(answer|change)=/.test(lock))
const closedCtx = deckCtx({room: deckRoom({status: 'closed', files: [{number: 40, caption: 'Logo pack', src: '/for/halfmoon/files/40'}, {number: 41, caption: 'Guide', src: '/for/halfmoon/files/41'}], ask: {reviewUrl: 'https://g.page/r/x'}}), canWrite: false})
const closedHtml = renderPages(composeRoom(closedCtx.room, closedCtx.updates), closedCtx) + renderPhone(closedCtx) + renderViewer(tilesFor(closedCtx.updates[1], closedCtx.room), 0, closedCtx, false)
check('closed: no Pick, no Yes/No', !/data-(pick|answer|change)=/.test(closedHtml))
check('closed: files listed with everything (.zip)', closedHtml.includes('href="/for/halfmoon/files/40"') && closedHtml.includes('href="/for/halfmoon/files.zip"') && text(closedHtml).includes('Everything (.zip)'))
check('closed: the review ask is offered', closedHtml.includes('href="https://g.page/r/x"') && closedHtml.includes('data-open="referral"'))
check('a sent referral says thanks', text(renderPhone({...closedCtx, forms: {referral: 'sent', feedback: 'closed'}})).includes('Thank you. Chris will reach out'))
check('an open referral shows its form', renderPhone({...closedCtx, forms: {referral: 'open', feedback: 'closed'}}).includes('data-form="referral"'))

const u2pages = pages.filter((p) => p.update === 2)
check('strip: You picked counts this update only', text(renderPages(u2pages, ctx)).includes('You picked 2') && !text(renderPages(pages.filter((p) => p.update === 1), ctx)).includes('You picked'))
const strips = [...renderPages(u2pages, ctx).matchAll(/<div class="strip">(.*?)<\/div>/g)].map((m) => m[1])
check('strip: the page count opens all the pages', strips.length === u2pages.length && /<button class="s" data-sheet[^>]*>Page 1 of \d+<\/button>/.test(strips[0]))
{
  const own = [...renderPages(u2pages, {...ctx, menu: true}).matchAll(/<div class="strip">(.*?)<\/div>/g)].map((m) => m[1])
  check('strip: on the client page the Menu is on every page, beside the page count', own.length === u2pages.length && own.every((s) => /<button data-sheet>Page \d+ of \d+<\/button> <button data-menu>Menu<\/button>/.test(s)))
}
check('strip: each update goes there, the one shown is marked', strips.every((s) => /<button data-go="1">Update 1<\/button> <button data-go="2" class="now">Update 2<\/button>/.test(s)), strips[0])
check('strip: every word in it is a button', strips.every((s) => text(s.replace(/<button[^>]*>.*?<\/button>/g, '')).trim() === ''), strips[0])
{
  const many = deckCtx({updates: Array.from({length: 14}, (_, i) => ({...update2(), number: i + 1}))})
  const line = (n) => [...renderPages(composeRoom(many.room, many.updates).filter((p) => p.update === n), many).matchAll(/<div class="strip">(.*?)<\/div>/g)][0][1].match(/<span class="s"[^>]*>(.*?)<\/span>/)[1]
  check('strip: many updates stay short, and the one shown is always there', [1, 7, 14].every((n) => text(line(n)).length <= 40 && line(n).includes(`class="now">Update ${n}<`)), [1, 7, 14].map((n) => text(line(n))).join(' | '))
}
check('waiting count, room-wide', text(phone).includes('1 question for you') && waitingCount(ctx.updates, new Map()) === 1 && waitingCount(ctx.updates, new Map([[QID, 'yes']])) === 0)
check('nothing needed once answered: no pill', !text(renderPages(pages, {...ctx, answers: new Map([[QID, 'yes']])})).includes('Nothing needed from you'))
check('phone: newest first, End of update', phone.indexOf('id="u2"') < phone.indexOf('id="u1"') && text(phone).includes('End of update 2') && text(phone).includes('End of update 1'))
check('phone: Step 2 of 7 in the strip', text(phone).includes('Step 2 of 7: Rough sketches'))
check('phone: 20 sketches -> 3 across (grid deal)', renderPhone(deckCtx({updates: [{...update2(), settings: {...update2().settings, inside: 'grid'}}]})).includes('repeat(3,'))
check('phone: 100 sketches in cluster -> 7 clusters', (renderPhone(deckCtx({updates: [{...update2(), items: sketches(100), settings: {...update2().settings, inside: 'cluster'}}]})).match(/class="pclu"/g) || []).length === 7)
check('picked sketches marked', /class="cell pick"[^>]*data-tile="2:9"|data-tile="2:9"[^>]*class="[^"]*pick/.test(desk + phone) || /pick[^>]*data-tile="2:9"/.test(desk + phone))
const imgs = (desk + phone).match(/<img [^>]*>/g) || []
check('images lazy, with alt text', imgs.length > 20 && imgs.every((i) => /loading="lazy"/.test(i) && /alt="[^"]+"/.test(i)))
check('no rgba, no transparent, no opacity', !/rgba\(|transparent|opacity\s*:/.test(desk + phone))
check('no rule elements', !/class="rule"|class="[^"]* rule[ "]/.test(desk + phone))
check('video: a Loom embed with a title', /<iframe [^>]*src="https:\/\/www\.loom\.com\/embed\/0123456789abcdef0123\?autoplay=0"[^>]*title="Video: A 6-minute video/.test(desk))
check('loom embed loads paused (autoplay=0, nothing allowed to autoplay)', loomEmbed('https://www.loom.com/share/0123456789abcdef0123') === 'https://www.loom.com/embed/0123456789abcdef0123?autoplay=0' && !/allow="[^"]*autoplay/.test(desk) && loomEmbed('https://evil.test/x') === null && loomEmbed(null) === null)
check('a non-Loom video is linked, not framed', (() => { const c = deckCtx({updates: [{...update2(), loom: {src: 'https://vimeo.com/1', caption: null}}]}); const h = renderPages(composeRoom(c.room, c.updates), c); return h.includes('href="https://vimeo.com/1"') && !h.includes('<iframe') })())
check('board tiles: no Pick in the viewer', !renderViewer(tilesFor(ctx.updates[0], ctx.room), 0, ctx, false).includes('data-pick'))
const v = renderViewer(tilesFor(ctx.updates[1], ctx.room), 8, ctx, false)
check('viewer: a dialog, picked state, step buttons', /role="dialog"/.test(v) && /aria-modal="true"/.test(v) && v.includes('data-pick="9"') && v.includes('aria-pressed="true"') && v.includes('data-step="-1"') && v.includes('data-step="1"') && text(v).includes('you picked this'))
check('sheet: every page as a thumbnail, inert', (renderSheet(pages, ctx).match(/data-goto="/g) || []).length === pages.length && renderSheet(pages, ctx).includes(' inert'))
check('sheet and menu: What’s included', text(renderSheet(pages, ctx)).includes('A logo, a wordmark') && text(renderMenu(ctx)).includes('Two rounds.'))
check('menu: all 7 phases, updated ones go there', (renderMenu(ctx).match(/class="rp/g) || []).length >= 7 && renderMenu(ctx).includes('data-go="2"'))
const oneCtx = deckCtx({updates: deckCtx().updates.map((u) => ({...u, settings: {...u.settings, type: 'one'}}))})
check('type one: class on frames and phone', /class="fr[^"]* one"/.test(renderPages(composeRoom(oneCtx.room, oneCtx.updates), oneCtx)) && renderPhone(oneCtx).includes('class="ph one"'))
// final review: strip items keep to their columns
{
  const railCtx = deckCtx({updates: deckCtx().updates.map((u) => ({...u, phase: 'Choosing a direction', settings: {...u.settings, lattice: 'rail'}}))})
  const railStrip = renderPages(composeRoom(railCtx.room, railCtx.updates), railCtx).match(/<div class="strip">.*?<\/div>/)[0]
  check('strip: every item has a max width', (railStrip.match(/max-width:/g) || []).length === (railStrip.match(/class="s[" ]/g) || []).length)
}

/* Gather sets on the phone (plan 2026-12-08 gather sets, Task 2) */
{
  const g = {...update2(), items: sketches(20), settings: {...update2().settings, inside: 'gather'}}
  const ph = renderPhone(deckCtx({updates: [g]}))
  check('phone gather: a gathered set', ph.includes('class="pset gather"'))
  const src = (await import('node:fs')).readFileSync(new URL('../src/lib/rooms/deck/render.ts', import.meta.url), 'utf8')
  check('the client code does not use Object.groupBy (iOS Safari before 17.4 lacks it)', !/Object\.groupBy/.test(src))
  const lone = renderPhone(deckCtx({updates: [{...g, items: [{...sketches(1)[0], width: 100, height: 1000}]}]}))
  check('phone gather: a lone 1:10 sketch is capped at 36 units tall', /class="pc"[^>]*style="[^"]*width:/.test(lone) && !/flex:0\.1;/.test(lone))
  const rows = (ph.match(/class="grow"/g) || []).length
  check('phone gather: the 20 sketches in rows', rows >= 3 && rows <= 10 && (ph.match(/class="pc[ "][^"]*"[^>]*style="flex:/g) || []).length === 20, `rows ${rows}`)
}

// --- block wording and notes (blocks spec sections 1 and 2) --------------------------------
{
  const base = deckCtx()
  const withBlocks = (blocks) => deckCtx({updates: base.updates.map((u) => ({...u, blocks}))})
  const order = (tweak) => defaultOrder('active').map((b) => tweak(b))
  const draw = (c) => renderPages(composeRoom(c.room, c.updates), c) + renderPhone(c)
  const worded = withBlocks(order((b) => (b.type === 'questions' ? {...b, words: {yes: 'Yes, go ahead', no: 'Not now'}} : b)))
  const hw = draw(worded)
  check('questions wording shows on the Yes and No buttons', text(hw).includes('Yes, go ahead') && text(hw).includes('Not now'))
  check('wording on one block does not touch another', text(hw).includes('Already agreed') && text(hw).includes('You asked') && text(hw).includes('Done'))
  const agreed = draw(withBlocks(order((b) => (b.type === 'agreed' ? {...b, words: {agreed: 'Settled'}} : b))))
  check('agreed heading wording shows only on agreed', text(agreed).includes('Settled') && !text(agreed).includes('Already agreed') && text(agreed).includes('You asked'))
  const progressW = draw(withBlocks(order((b) => (b.type === 'progress' ? {...b, words: {whereWeAre: 'The steps'}} : b))))
  check('progress wording shows on the progress piece', text(progressW).includes('The steps') && !text(progressW).includes('Where we are'))
  const withNote = draw(withBlocks([{id: 'a', type: 'cover'}, {id: 'n', type: 'note', heading: '<b>Hi</b>', text: '<script>x</script>\n\nSecond.'}, {id: 'd', type: 'set'}]))
  check('a note is drawn on desktop and phone', text(withNote).includes('Second.') && (withNote.match(/Second\./g) || []).length >= 2)
  check('a note is escaped', !withNote.includes('<script>') && !withNote.includes('<b>Hi</b>') && withNote.includes('&lt;script&gt;'))
  const noWords = renderPhone(withBlocks([{id: 'a', type: 'cover'}, {id: 'd', type: 'set'}]))
  check('phone cover has no opening words without a words block', !text(noWords).includes(base.updates[1].words[0].slice(0, 20)))
  check('a null block list draws exactly as before', draw(deckCtx({updates: base.updates.map((u) => ({...u, blocks: null}))})) === draw(base))
}

{
  // Chris's "note at the top" never showed on an update's cover (2026-12-09): with no words of its own, the cover says the note.
  const c = deckCtx({room: deckRoom({intro: 'Round one is up: text me the numbers that catch your eye.'}), updates: [{...update(), words: []}]})
  check('cover shows the room note when the update has no words', text(renderPages(composeRoom(c.room, c.updates), c)).includes('Round one is up') && text(renderPhone(c)).includes('Round one is up'))
  const w = deckCtx({room: deckRoom({intro: 'Round one is up.'})})
  check('an update with its own words keeps them, not the note', !text(renderPages(composeRoom(w.room, w.updates), w).split('data-key="2:1"')[0].split('data-key="2:0"')[1] || '').includes('Round one is up'))
}

/* Real weeks and links in the menu (2026-12-09) */
{
  const stage = (name, status, planFrom, planTo, drawFrom, drawTo, state, note = null) => ({name, status, planFrom, planTo, note, drawFrom, drawTo, state})
  const timeline = {start: '2026-03-02', weeks: [1, 2, 3, 4].map((n) => ({n, from: `2026-03-${String(2 + (n - 1) * 7).padStart(2, '0')}`, to: `2026-03-${String(8 + (n - 1) * 7).padStart(2, '0')}`, current: n === 4})), stages: [
    stage('Work Begins', 'done', 1, 1, 1, 1, 'on-plan', 'Discovery Call'), stage('Strategy', 'current', 2, 2, 2, 4, 'over'), stage('Early one', 'done', 1, 3, 1, 2, 'early'), stage('Final', 'upcoming', null, null, null, null, 'planned')]}
  const c = deckCtx({room: deckRoom({timeline, links: {pay: 'https://pay.example.com/x', contract: 'javascript:alert(1)'}})})
  const m = renderMenu(c)
  check('timeline: one cell per week, only one current', (m.match(/class="tl-w[ "]/g) || []).length === 4 && (m.match(/tl-w cur/g) || []).length === 1)
  check('timeline: real dates beside the week numbers', text(m).includes('Week 1') && text(m).includes('Mar 2') && text(m).includes('Week 4'))
  check('timeline: an over stage says so in plain words and its bar spans its weeks', /data-state="over"/.test(m) && text(m).includes('A little past the plan') && m.includes('grid-column:2 / 5'))
  check('timeline: an early stage says so', /data-state="early"/.test(m) && text(m).includes('Finished early'))
  check('timeline: a stage with no weeks has a row but no bar', text(m).includes('Final') && (m.match(/class="tl-bar"/g) || []).length === 3)
  check('timeline: the stage note shows', text(m).includes('Discovery Call'))
  check('links: a Pay button opens in a new tab safely', /<a href="https:\/\/pay\.example\.com\/x" target="_blank" rel="noopener">/.test(m))
  check('links: a non-web contract link is not drawn', !m.includes('javascript:') && !text(m).includes('Review and sign'))
  const withC = renderMenu(deckCtx({room: deckRoom({links: {pay: null, contract: 'https://sign.example.com/a'}})}))
  check('links: a web contract link is drawn as Review and sign, with when it will read as signed beside it', text(withC).includes('Review and sign') && text(withC).includes('I’ll mark this signed when it reaches me') && /data-contract="waiting"/.test(withC) && withC.includes('https://sign.example.com/a') && !text(withC).includes('Pay'))
  check('links: those words are not drawn in the gray dim style (no gray text)', !/class="dim"[^>]*>I’ll mark/.test(withC))
  const signed = renderMenu(deckCtx({room: deckRoom({links: {pay: null, contract: 'https://sign.example.com/a', contractSigned: 'Dec 17'}})}))
  check('links: once signed it says Signed with the date and no link to sign', text(signed).includes('Signed Dec 17') && /data-contract="signed"/.test(signed) && !signed.includes('sign.example.com') && !text(signed).includes('Review and sign'))
  const none = renderMenu(deckCtx({room: deckRoom({timeline: null, links: {pay: null, contract: null}})}))
  check('no timeline, no links: the menu has neither', !none.includes('class="tl') && !none.includes('class="links"'))
  const labelled = renderMenu({...c, room: deckRoom({timeline, links: {pay: 'https://pay.example.com/x', contract: 'https://sign.example.com/a'}}), labels: all})
  check('timeline and link words come from the labels', ['«timeline»', '«week»', '«pastPlan»', '«finishedEarly»', '«contractSign»', '«contractWaiting»', '«pay»'].every((w) => text(labelled).includes(w)), text(labelled).slice(0, 300))
}
// ---- round three (Chris, 2026-12-24)
{
  const L = {contract: 'https://sign.example.com/a', pay: 'https://pay.example.com/a'}
  const bar = (links, o = {}) => { const c = deckCtx({room: deckRoom({links}), updates: [{...update2(), questions: []}], menu: true, ...o}); return [renderPages(composeRoom(c.room, c.updates), c).match(/<div class="strip">.*?<\/div>/)[0], renderPhone(c).match(/<div class="pbar">.*?<\/div>/)[0]] }
  check('unsigned: Review and sign in the top line, no Pay', bar(L).every((h) => h.includes('Review and sign') && !h.includes('>Pay<')))
  check('signed: Pay in the top line', bar({...L, contractSigned: 'Dec 24'}).every((h) => h.includes('>Pay<') && !h.includes('Review and sign')))
  check('a question goes before Pay', bar({...L, contractSigned: 'Dec 24'}, {updates: [update2()]}).every((h) => h.includes('1 question for you') && !h.includes('>Pay<')))
  check('paid: gone from the top line', bar({...L, contractSigned: 'Dec 24', paid: 'Dec 24'}).every((h) => !h.includes('>Pay<')))
  check('no contract: Pay stays in the Menu', bar({contract: null, pay: L.pay}).every((h) => !h.includes('>Pay<')))
  const menu = text(renderMenu(deckCtx({room: deckRoom({links: {...L, contractSigned: 'Dec 24', paid: 'Dec 25'}})})))
  check('the Menu says Paid with its day, and no Pay', menu.includes('Paid Dec 25') && !/\bPay\b/.test(menu), menu)

  const F = ['logo.png', 'logo.svg', 'guide.pdf', 'logo.ai', 'notes.xyz', 'Logo.JPG'].map((caption, i) => ({number: i + 1, caption, src: `/f/${i + 1}`}))
  const c = deckCtx({room: deckRoom({files: F})})
  for (const [size, h] of [['desktop', renderPages(composeRoom(c.room, c.updates), c)], ['phone', renderPhone(c)]]) {
    const t = text(h)
    const at = ['For sign makers and printers', 'logo.svg', 'logo.ai', 'To open, print or send', 'guide.pdf', 'For websites and documents', 'logo.png', 'For email and social media', 'Logo.JPG', 'notes.xyz', 'Everything (.zip)'].map((w) => t.indexOf(w))
    check(`${size}: files stand under what they are for, each once`, at.every((x, i) => x > (at[i - 1] ?? -1)) && F.every((f) => h.split(`href="${f.src}"`).length === 2), at.join())
  }

  const board = [1, 2, 3, 4, 5, 6].map((n) => ({label: `P${n}`, number: n, src: `/p/${n}`, ratio: 1, big: false}))
  for (const lattice of ['six', 'rail']) {
    const u = {...update2(), board, blocks: defaultOrder('active')}; u.settings = {...u.settings, lattice}
    const b = deckCtx({updates: [u]})
    check(`${lattice}: the mood board says Mood board, once on a desktop and once on a phone`, [renderPages(composeRoom(b.room, b.updates), b), renderPhone(b)].every((h) => (h.replace(/<[^>]*>/g, '|').match(/\|Mood board\|/g) || []).length === 1))
  }
}

// ---- 6 to a page
for (const lattice of ['six', 'rail', 'gerstner', 'room']) for (const format of ['wide', 'standard']) {
  const bad = []
  for (const n of [1, 2, 3, 4, 5, 6, 7, 13, 20, 40]) {
    const u = {...update2(), items: sketches(n), blocks: defaultOrder('active')}; u.settings = {...u.settings, lattice, inside: 'large'}
    const c = deckCtx({updates: [u]})
    const pages = composeRoom(c.room, [u], format)
    const sets = pages.filter((p) => p.lay.some((l) => l.kind === 'set'))
    const seen = [...renderPages(pages, c).matchAll(/data-tile="2:(\d+)" style="([^"]*)"/g)].map((m) => [Number(m[1]), ...['left', 'top', 'width', 'height'].map((k) => Number(m[2].match(new RegExp(`${k}:[^;]*?([\\d.]+)\\)`))?.[1]))])
    if (seen.map((s) => s[0]).join() !== sketches(n).map((s) => s.number).join()) bad.push(`${n}: not each once in order (${seen.length})`)
    if (sets.length !== Math.ceil(n / 6) || sets.some((p) => p.lay.length > 1)) bad.push(`${n}: ${sets.length} pages`)
    if (pages.some((p) => p.type === 'media')) bad.push(`${n}: some twice`)
    if (seen.some(([, x, y, w, h]) => w < 16 || h < 12 || x + w > 58.01 || y + h > (format === 'wide' ? 28 : 34) + 0.01)) bad.push(`${n}: small or over the edge ${JSON.stringify(seen[0])}`)
  }
  check(`6 to a page: ${lattice}, ${format}: every sketch once, in order, large, in the page`, !bad.length, bad.join('; '))
}
done()
