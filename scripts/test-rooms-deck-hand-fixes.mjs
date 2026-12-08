/*
  Hand pages, from the final review of 3b: a second hand page lands where its block says;
  Take over keeps the page, its neighbours and the media row as dealt; text and whole
  blocks in boxes too small never run off, and no hand page is drawn blank.
  Usage: node scripts/test-rooms-deck-hand-fixes.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {takeOver, afterFor} from '../src/lib/rooms/deck/hand.ts'
import {isDealtKey} from '../src/lib/rooms/deck/steer.ts'
const {check, done} = checker()
const PH = ['A', 'B', 'C', 'D']
const room = () => ({company: 'X', status: 'active', intro: null, scope: null, files: [], ask: null, phases: PH.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})), board: []})
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const Q = (id, body) => ({id, body, answer: null, answeredBy: null, answeredAt: null, locked: false})
const ORDER = defaultOrder('active')
const id = (t) => ORDER.find((b) => b.type === t).id
const FULL = {number: 2, phase: 'B', dateLabel: 'Dec 4', words: ['Here are my first sketches. They build on the coffee tins you liked.', 'Tap the ones you like and press Pick.'], loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'v'}, quote: {body: 'Really into #9 and #14.', author: 'J'}, questions: [Q(5, 'Should the half-moon be its own badge?')], agreed: [{id: 4, body: 'The name will be hand-drawn.', confirmedBy: 'J', confirmedAt: '2026-12-01'}], asked: [{id: 6, body: 'Holiday version?', scopeNote: 'yes'}], next: 'Pick up to 3 by Friday.', items: sk(36), setSource: 'items', settings: {...DEFAULT_DECK}, layout: null, blocks: ORDER}
const lay = (seed, hand) => ({seed, pages: {}, locks: [], phoneSeed: seed, ...(hand ? {hand} : {})})
const keys = (ps) => ps.map((p) => p.key)
// what the pages hold, without where: pieces by kind, group and paragraph; sketches by count
const holds = (ps) => {
  const o = []
  let tiles = 0
  for (const p of ps) for (const l of p.lay) {
    if (l.kind === 'set') tiles += l.fit.take
    else if (l.kind === 'decisions') for (const g of l.groups ?? ['questions', 'asked', 'agreed']) o.push(`decisions:${g}`)
    else o.push(l.kind + (l.para && (l.kind === 'words' || l.kind === 'note') ? JSON.stringify(l.para) : ''))
  }
  return [...o.sort(), `tiles:${tiles}`].join('|')
}

// 1. two hand pages: each after its own block
{
  const two = {h1: {after: id('next'), boxes: [{block: id('quote'), x: 0, y: 0, w: 28, h: 10}]}, h2: {after: id('words'), boxes: [{block: id('video'), x: 0, y: 0, w: 28, h: 16}]}}
  const ks = keys(compose(FULL, room(), DEFAULT_DECK, lay(2, two)))
  check('a second hand page follows its own block, not the first hand page', ks.indexOf('2:h2') < ks.indexOf('2:h1') && ks.indexOf('2:h2') < ks.indexOf('2:m'), ks.join(','))
}

// 2. Take over keeps the page, the pages around it and the media row
for (const seed of [2, 5]) {
  const base = compose(FULL, room(), DEFAULT_DECK, lay(seed))
  for (const pg of base.filter((p) => p.type === 'page')) {
    const hp = takeOver(pg, ORDER, afterFor(base, pg, ORDER), 'six', base[0].tiles)
    if (!hp) continue
    const after = compose(FULL, room(), DEFAULT_DECK, lay(seed, {h1: hp}))
    const at = `seed ${seed}, page ${pg.key}`
    check(`take over keeps everything shown (${at})`, holds(after) === holds(base), `${holds(base)} / ${holds(after)}`)
    check(`and the number of pages (${at})`, after.length === base.length, `${keys(base)} / ${keys(after)}`)
    const m = after.findIndex((p) => p.type === 'media'), h = after.findIndex((p) => p.hand)
    if (pg.lay.some((l) => l.kind === 'set') && m >= 0) check(`the media row stays after the sketches (${at})`, m > h, keys(after).join(','))
  }
}

// 3. a page of sketches taken over after another hand page took some
{
  const h0 = {h0: {after: null, boxes: [{block: id('set'), part: [0, 4], x: 0, y: 0, w: 28, h: 10}]}}
  const b = compose(FULL, room(), DEFAULT_DECK, lay(2, h0))
  const sp = b.find((p) => p.type === 'page' && !p.hand && p.lay.some((l) => l.kind === 'set'))
  const hp = takeOver(sp, ORDER, afterFor(b, sp, ORDER), 'six', b[0].tiles)
  const a = compose(FULL, room(), DEFAULT_DECK, lay(2, {...h0, h1: hp}))
  check('the sketches taken over stay on the new hand page', a.find((p) => p.hand === 'h1')?.lay.some((l) => l.kind === 'set'))
  check('and every sketch is shown once', holds(a).endsWith('tiles:36'), holds(a))
}

// 4. text and whole blocks that do not fit their box
{
  const W = {...FULL, words: ['One very long paragraph. ' + 'It goes on and on across many lines of the page. '.repeat(14)]}
  const below = {block: id('quote'), x: 0, y: 8, w: 18, h: 18}
  const hn = {hn: {after: null, boxes: [{block: id('words'), part: [0, 1], x: 0, y: 0, w: 18, h: 6}, below]}}
  const a = compose(W, room(), DEFAULT_DECK, lay(2, hn))
  const wl = a.flatMap((p) => p.lay.map((l) => [p, l])).filter(([, l]) => l.kind === 'words')
  check('a paragraph taller than its box, with no room to grow, is not drawn running out of it', wl.every(([, l]) => l.fit.h <= l.R.h + 1e-6), JSON.stringify(wl.map(([, l]) => [l.fit.h, l.R.h])))
  check('and it is still shown', wl.length >= 1)
  const only = compose(FULL, room(), DEFAULT_DECK, lay(2, {hx: {after: null, boxes: [{block: id('next'), x: 0, y: 20, w: 18, h: 8}]}}))
  check('a hand page whose only piece moved on is not drawn blank', only.filter((p) => p.hand || /^2:hx/.test(p.key)).every((p) => p.lay.length > 0), keys(only).join(','))
}

// 5. which pages the composer may steer
check('dealt pages are steered; hand pages, their continuations and the media row are not', isDealtKey('2:1') && !isDealtKey('2:h1') && !isDealtKey('2:h1c1') && !isDealtKey('2:m'))
done()
