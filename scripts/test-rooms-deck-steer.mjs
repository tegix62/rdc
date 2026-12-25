/*
  src/lib/rooms/deck/steer.ts and fromView.ts: Deal / Reshape / Lock on a
  update's layout, and the Rooms tool's preview context, which must draw
  exactly what the client draws.
  Usage: node scripts/test-rooms-deck-steer.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_LABELS} from '../src/lib/rooms/deckData.ts'
import {compose, composeRoom} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {renderPages, renderPhone} from '../src/lib/rooms/deck/render.ts'
import {layoutOf, deal, reshape, toggleLock} from '../src/lib/rooms/deck/steer.ts'
import {toDeckRoom, previewCtx} from '../src/lib/rooms/deck/fromView.ts'
import {deckRoom, update1, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker()

// a counter-based stand-in for crypto randomness, so the test is repeatable
const counter = (start) => { let n = start; return () => (n = (n * 1103515245 + 12345) >>> 0) }

const room = deckRoom()
const u = {...update2(), number: 2, items: sketches(20), words: Array.from({length: 4}, (_, i) => `Paragraph ${i + 1}. ` + 'Plain words for a client. '.repeat(30))}
const pagesOf = (layout) => compose({...u, layout}, room, u.settings, layout)
const byKey = (pages) => Object.fromEntries(pages.map((p) => [p.key, JSON.stringify(p)]))

const l0 = layoutOf(u)
check('layoutOf: a fresh update gets a layout from its number', l0.seed === 2 * 7919 + 1 && Object.keys(l0.pages).length === 0 && l0.locks.length === 0)
check('layoutOf: the phone order is the same as with no layout', JSON.stringify(phoneOrder(u, room, u.settings, null)) === JSON.stringify(phoneOrder(u, room, u.settings, l0)))
check('layoutOf: a saved layout is kept', layoutOf({...u, layout: {seed: 5, pages: {'2:1': 9}, locks: ['2:1'], phoneSeed: 3}}).seed === 5)
check('layoutOf draws what the client draws for a fresh update', JSON.stringify(pagesOf(null)) === JSON.stringify(pagesOf(l0)))

const before = byKey(pagesOf(l0))
const keys = Object.keys(before).filter((k) => !k.endsWith(':m'))
check('fixture has several pages', keys.length >= 3, keys.join())
const lockKey = keys[1]
const seedOf = (pages, key) => pages.find((p) => p.key === key).seed
const locked = toggleLock(l0, lockKey, seedOf(pagesOf(l0), lockKey))
check('lock pins the page seed', locked.locks.includes(lockKey) && locked.pages[lockKey] === seedOf(pagesOf(l0), lockKey))
const dealt = deal(locked, counter(7))
const after = byKey(pagesOf(dealt))
check('lock then deal keeps the locked page seed', seedOf(pagesOf(dealt), lockKey) === seedOf(pagesOf(l0), lockKey))
// the page draws the same when what reaches it is the same: lock it and the pages before it
const cur = pagesOf(l0)
const lockedRun = keys.slice(0, 2).reduce((l, k) => toggleLock(l, k, seedOf(cur, k)), l0)
check('lock a page and the ones before it, then deal: it draws the same', byKey(pagesOf(deal(lockedRun, counter(7))))[lockKey] === before[lockKey])
check('deal changes the unlocked pages', keys.filter((k) => k !== lockKey).some((k) => after[k] !== before[k]))
check('deal keeps only locked pins (and the update-wide draws while something is locked)', Object.keys(dealt.pages).sort().join() === [lockKey, '2:mode', '2:nx'].sort().join() && dealt.seed !== locked.seed)
check('deal with nothing locked pins nothing', Object.keys(deal(l0, counter(3)).pages).length === 0)
check('deal reaches the phone too', dealt.phoneSeed !== locked.phoneSeed && dealt.phoneSeed > 0)
check('deal keeps the locks', dealt.locks.join() === lockKey)

const shaped = reshape(l0, keys[1], counter(99))
const afterShape = byKey(pagesOf(shaped))
check('reshape page 2 leaves page 1 alone', afterShape[keys[0]] === before[keys[0]])
check('reshape changes page 2', afterShape[keys[1]] !== before[keys[1]])
check('reshape a locked page does nothing', reshape(locked, lockKey, counter(1)) === locked)
const unlocked = toggleLock(locked, lockKey, 0)
check('unlock removes the lock, keeps the pin until the next deal', !unlocked.locks.includes(lockKey) && unlocked.pages[lockKey] === locked.pages[lockKey])
check('steering never mutates its input', l0.locks.length === 0 && Object.keys(l0.pages).length === 0)

// ---- the preview context ----
const view = {
  status: 'active', company: room.company, intro: null, pitchRefs: [],
  phases: room.phases, files: [], scope: room.scope, board: {blocks: room.board, channelUrl: null, embed: false}, ask: null,
  labels: {...DEFAULT_LABELS, next: 'Coming up'}, updates: [update1(), update2()], picks: [], canWrite: true,
}
// the client's context, built the way src/scripts/room/room.ts builds it
const clientCtx = {
  labels: view.labels, room: toDeckRoom(view), updates: view.updates, picks: new Set(view.picks), answers: new Map(),
  canWrite: true, base: '/for/halfmoon', forms: {referral: 'closed', feedback: 'closed'}, menu: true, pitchCards: [],
}
const pc = previewCtx(view, {base: '/for/halfmoon'})
const draw = (c) => renderPages(composeRoom(c.room, c.updates), c) + renderPhone(c)
check('preview of a published update draws exactly what the client draws', draw(pc) === draw(clientCtx))
{
  const waits = previewCtx({...view, links: {pay: 'https://pay.example.com/x', contract: 'https://rumeaudesign.co/for/x'}})
  const pages = renderPages(composeRoom(waits.room, waits.updates), waits)
  check('the preview has the Menu and Review and sign, like the client page', pages.includes('data-menu') && pages.includes('Review and sign'))
}
const typed = previewCtx(view, {base: '/for/halfmoon', draft: {number: 2, words: ['Typed now'], next: 'Typed next'}})
check('typed words show before saving', draw(typed).includes('Typed now') && draw(typed).includes('Typed next'))
check('the typed draft leaves the other update alone', typed.updates[0] === view.updates[0])
check('show as client with 3 picks', previewCtx(view, {picks: 3}).picks.size === 3 && [...previewCtx(view, {picks: 3}).picks].every((n) => view.updates[1].items.some((i) => i.number === n)))
check('labels typed in the Words panel show at once', draw(previewCtx(view, {labels: {next: 'Soon'}})).includes('Soon'))
check('an emptied label falls back to the default', draw(previewCtx({...view, labels: {...DEFAULT_LABELS}}, {labels: {next: ''}})).includes('What happens next'))

// hand pages (3b): Deal leaves them alone; take over and give back
{
  const {takeOverPage, giveBackPage, setHandPage, newHandKey, deal, layoutOf} = await import('../src/lib/rooms/deck/steer.ts')
  const hp = {after: null, boxes: [{block: 'b3', x: 0, y: 0, w: 18, h: 8}]}
  const base = layoutOf({number: 2, layout: null})
  const withHand = takeOverPage(base, 'hk1', hp)
  check('take over stores the hand page under its key', JSON.stringify(withHand.hand) === JSON.stringify({hk1: hp}))
  check('Deal keeps hand pages', JSON.stringify(deal(withHand, () => 12345).hand) === JSON.stringify({hk1: hp}))
  check('give back removes it, and the hand map when empty', giveBackPage(withHand, 'hk1').hand === undefined && JSON.stringify(giveBackPage(withHand, 'hk1')) === JSON.stringify(base))
  check('a hand page can be replaced', setHandPage(withHand, 'hk1', {...hp, free: true}).hand.hk1.free === true)
  const k = newHandKey(withHand, () => 987654321)
  check('a new key is unused and valid', /^h[0-9a-z]{1,8}$/.test(k) && !(k in withHand.hand))
}

done()
