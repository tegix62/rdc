/*
  Room decks under heavy but ordinary data, in a real browser with the site's
  fonts: many questions, long company and phase names, both lattices, many
  seeds. The demo test covers one room on Six; this one covers what it misses
  (final review of stage 2): text that clips inside a piece, a strip whose
  items run into each other, a cover whose update line runs into the words.

  Draws composeRoom + renderPages output with src/styles/room.css into a
  file:// page; no build needed.
  Usage: node scripts/test-rooms-deck-stress.mjs   (BROWSER=firefox|webkit to switch)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK, DEFAULT_LABELS} from '../src/lib/rooms/deckData.ts'
import {composeRoom} from '../src/lib/rooms/deck/compose.ts'
import {renderPages, renderPhone} from '../src/lib/rooms/deck/render.ts'
import {deckRoom, sketches, update} from './lib/deck-fixtures.mjs'

const pw = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const engine = process.env.BROWSER || 'chromium'
const tag = (s) => `${s} [${engine}]`
// fonts inline: Firefox refuses fonts from another file:// folder
const nm = (p) => 'data:font/woff2;base64,' + readFileSync(path.join(root, 'node_modules', p)).toString('base64')

const q = (id, body) => ({id, body, answer: null, answeredBy: null, answeredAt: null, locked: false})
const QS = [
  'Should the half-moon be its own separate badge, apart from the name?',
  'Do you want the cups to use the same colours as the sign out front?',
  'Is it all right if the wordmark is drawn by hand instead of set in a font?',
  'Should the menu boards match the new logo this round, or wait until spring?',
  'Can the bakery name sit under the coffee name on the bags?',
  'Would you like a version of the logo that works in one colour only?',
  'Should we keep the old moon shape in the corner of the receipts?',
  'Do you want a separate mark for the catering side of the business?',
]

function room(o = {}) {
  return deckRoom(o)
}
function upd(n, o = {}) {
  return update({number: n, phase: 'Choosing a direction', words: ['Two directions to choose between. Tap the ones you like.'], ...o})
}

const cases = []
for (const lattice of ['six', 'rail', 'mobile']) {
  for (let seed = 1; seed <= 6; seed++) {
    const settings = {...DEFAULT_DECK, lattice}
    const layout = {seed, pages: {}, locks: [], phoneSeed: 0}
    cases.push({
      name: `${lattice} seed ${seed}: 8 questions`,
      room: room(),
      updates: [upd(3, {settings, layout, questions: QS.map((b, i) => q(i + 1, b))})],
    })
    cases.push({
      name: `${lattice} seed ${seed}: 3 questions, asked, agreed`,
      room: room(),
      updates: [upd(3, {settings, layout, items: sketches(6), next: 'First designs arrive in two weeks.',
        questions: QS.slice(0, 3).map((b, i) => q(i + 1, b)),
        asked: [{id: 9, body: 'Can we add a holiday version for the cups?', scopeNote: 'My answer: yes, as an extra. It costs $450 and adds 4 days.'}],
        agreed: [{id: 10, body: 'The name will be hand-drawn. A simpler font is used only when it is very small.', confirmedBy: 'Jordan', confirmedAt: '2026-12-01T10:00:00Z'}]})],
    })
    cases.push({
      name: `${lattice} seed ${seed}: long names`,
      room: room({company: 'Northwest Community Credit Union of Oregon',
        phases: ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction between the two concepts', 'First designs', 'Refining', 'Final artwork', 'Delivery']
          .map((name, i) => ({name, status: i < 2 ? 'done' : i === 2 ? 'current' : 'upcoming'}))}),
      updates: [upd(8, {settings, layout, phase: 'Choosing a direction between the two concepts', items: sketches(4)})],
    })
  }
}

// gathered sets (plan 2026-12-08 gather sets): ordinary, many, and extreme shapes
const odd = (n) => sketches(n).map((t, i) => (i % 7 === 3 ? {...t, width: 1000, height: 100} : i % 7 === 5 ? {...t, width: 100, height: 1000} : t))
for (const lattice of ['six', 'rail', 'mobile']) {
  for (let seed = 1; seed <= 4; seed++) {
    const settings = {...DEFAULT_DECK, lattice, inside: 'gather'}
    const layout = {seed, pages: {}, locks: [], phoneSeed: seed}
    for (const n of [12, 40, 100]) cases.push({name: `${lattice} seed ${seed}: gather ${n}`, gather: true, room: room(), updates: [upd(3, {settings, layout, items: odd(n), questions: QS.slice(0, 2).map((b, i) => q(i + 1, b))})]})
  }
}

const pages = cases.map((c) => {
  const ctx = {labels: {...DEFAULT_LABELS}, room: c.room, updates: c.updates, picks: new Set(), answers: new Map(), canWrite: true, base: '/for/x', forms: {referral: 'closed', feedback: 'closed'}}
  return `<section data-case="${c.name}"${c.gather ? ` data-gather="${c.updates[0].items.length}"` : ''}><div class="room-deck">${renderPages(composeRoom(c.room, c.updates), ctx)}</div></section>`
}).join('')

const css = readFileSync(path.join(root, 'src/styles/room.css'), 'utf8')
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Inter Tight Variable';src:url(${nm('@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2')}) format('woff2');font-weight:100 900}
@font-face{font-family:'Gothic A1';src:url(${nm('@fontsource/gothic-a1/files/gothic-a1-latin-400-normal.woff2')}) format('woff2');font-weight:400}
@font-face{font-family:'Gothic A1';src:url(${nm('@fontsource/gothic-a1/files/gothic-a1-latin-700-normal.woff2')}) format('woff2');font-weight:700}
:root{--color-navy:#002885;--color-navy-dark:#001c5e;--color-gray:#666;--color-ink:#1a1a1a;--font-heading:'Inter Tight Variable',sans-serif;--font-body:'Gothic A1',sans-serif}
body{margin:0;width:1272px}
${css}</style></head><body><div class="room">${pages}</div></body></html>`
const dir = path.join(root, '.superpowers', 'stress')
mkdirSync(dir, {recursive: true})
const file = path.join(dir, 'deck-stress.html')
writeFileSync(file, html)

const browser = await pw[engine].launch()
const page = await browser.newPage({viewport: {width: 1272, height: 900}})
await page.goto('file://' + file)
await page.evaluate(() => document.fonts.ready)

const fontsOk = await page.evaluate(() => document.fonts.check("15px 'Inter Tight Variable'") && document.fonts.check("15px 'Gothic A1'"))
check(tag('the site fonts loaded'), fontsOk)

const res = await page.evaluate(() => {
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
  const out = {clip: [], strip: [], cover: [], lost: [], set: [], shown: []}
  for (const sec of document.querySelectorAll('section[data-case]')) {
    const name = sec.dataset.case
    for (const pz of sec.querySelectorAll('.pz')) {
      if (pz.dataset.piece === 'set') continue
      if (pz.scrollHeight > pz.clientHeight + 1) out.clip.push(`${name}: ${pz.dataset.piece} ${pz.scrollHeight}>${pz.clientHeight}`)
    }
    for (const fr of sec.querySelectorAll('.fr')) {
      const items = [...fr.querySelectorAll('.strip > *')].map((e) => e.getBoundingClientRect())
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (hit(items[i], items[j])) out.strip.push(`${name}: strip items ${i} and ${j}`)
      const frR = fr.getBoundingClientRect()
      for (const r of items) if (r.right > frR.right + 1) out.strip.push(`${name}: strip past the page`)
      const m = fr.querySelector('.cv-m')
      if (m) {
        const mr = [...m.children].map((e) => e.getBoundingClientRect())
        const others = [...fr.querySelectorAll('.cv-t h2, [data-piece="cover-words"]')].map((e) => e.getBoundingClientRect())
        for (const a of mr) {
          if (a.right > frR.right + 1 || a.bottom > frR.bottom + 1) out.cover.push(`${name}: update line past the page`)
          for (const b of others) if (hit(a, b)) out.cover.push(`${name}: update line over the cover`)
          // the line must keep to its own column
        }
        for (const e of m.children) if (e.scrollWidth > e.clientWidth + 1) out.cover.push(`${name}: update line past its column`)
      }
    }
    const ids = new Set([...sec.querySelectorAll('.q[id]')].map((e) => e.id))
    const seen = new Set()
    for (const b of sec.querySelectorAll('[data-answer][data-v="yes"]')) {
      const box = b.closest('.pz').getBoundingClientRect(), r = b.getBoundingClientRect()
      if (r.bottom <= box.bottom + 1) seen.add(b.closest('.q').id)
    }
    if (seen.size < ids.size) out.lost.push(`${name}: ${ids.size - seen.size} questions have no visible Yes`)
    for (const pz of sec.querySelectorAll('.pz-set')) {
      const box = pz.getBoundingClientRect()
      const ts = [...pz.querySelectorAll('.pc')].map((e) => e.getBoundingClientRect())
      for (const t of ts) if (t.left < box.left - 1 || t.right > box.right + 1 || t.top < box.top - 1 || t.bottom > box.bottom + 1) out.set.push(`${name}: a sketch outside its set`)
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) if (hit(ts[i], ts[j])) out.set.push(`${name}: sketches ${i} and ${j} overlap`)
    }
    if (sec.dataset.gather) out.shown.push([name, sec.querySelectorAll('.pz-set .pc').length, Number(sec.dataset.gather)])
  }
  return out
})
check(tag('gathered sketches stay inside their set and never overlap'), res.set.length === 0, res.set.slice(0, 6).join(' | '))
check(tag('a gathered set shows every sketch once'), res.shown.every(([, got, want]) => got === want), res.shown.filter(([, g, w]) => g !== w).slice(0, 4).map((x) => x.join(' ')).join(' | '))
check(tag('no piece clips its text (questions, asked, agreed)'), res.clip.length === 0, res.clip.slice(0, 6).join(' | '))
check(tag('every question shows its Yes / No'), res.lost.length === 0, res.lost.slice(0, 4).join(' | '))
check(tag('strip items never run into each other'), res.strip.length === 0, res.strip.slice(0, 6).join(' | '))
check(tag('the cover update line keeps to its column'), res.cover.length === 0, res.cover.slice(0, 6).join(' | '))

// the phone: gathered rows never push the page sideways
const phones = cases.filter((c) => c.gather).map((c) => {
  const ctx = {labels: {...DEFAULT_LABELS}, room: c.room, updates: c.updates, picks: new Set(), answers: new Map(), canWrite: true, base: '/for/x', forms: {referral: 'closed', feedback: 'closed'}}
  return `<section data-case="${c.name}" class="ph-case">${renderPhone(ctx)}</section>`
}).join('')
const pfile = path.join(dir, 'deck-stress-phone.html')
writeFileSync(pfile, html.replace('body{margin:0;width:1272px}', 'body{margin:0}').replace(/<body>[\s\S]*<\/body>/, () => `<body><div class="room">${phones}</div></body>`))
const phone = await browser.newPage({viewport: {width: 390, height: 844}})
await phone.goto('file://' + pfile)
await phone.evaluate(() => document.fonts.ready)
const wide = await phone.evaluate(() => ({doc: document.documentElement.scrollWidth, win: innerWidth, rows: [...document.querySelectorAll('.pset.gather .grow')].filter((r) => r.scrollWidth > r.clientWidth + 1).length, n: document.querySelectorAll('.pset.gather').length}))
const shapes = await phone.evaluate(() => [...document.querySelectorAll('.pset.gather .pc')].map((e) => {
  const want = parseFloat(e.style.aspectRatio)
  return {want, got: e.clientWidth / e.clientHeight, w: e.clientWidth}
}))
const off = shapes.filter((x) => x.w >= 20 && Math.abs(x.got / x.want - 1) > 0.02)
check(tag('phone: every gathered sketch keeps its shape (within 2%)'), shapes.length > 0 && off.length === 0, `${off.length} off, e.g. ${JSON.stringify(off[0])}`)
check(tag('phone: no gathered sketch is a sliver (under 20 px wide)'), shapes.every((x) => x.w >= 20), JSON.stringify(shapes.filter((x) => x.w < 20).slice(0, 3)))
check(tag('phone: gathered rows never scroll sideways'), wide.n > 0 && wide.doc <= wide.win && wide.rows === 0, JSON.stringify(wide))

await browser.close()
done()
