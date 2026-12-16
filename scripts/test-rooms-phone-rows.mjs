/*
  Phone gather rows: no sketch is a sliver beside a wide one (stress test, 2026-12-16:
  54px beside 281px, the number badge filling the small tile).
  Usage: node --experimental-strip-types scripts/test-rooms-phone-rows.mjs
*/
import {phoneRows} from '../src/lib/layout/gatherSet.ts'
import {renderPhone} from '../src/lib/rooms/deck/render.ts'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {deckCtx, update2, sketches} from './lib/deck-fixtures.mjs'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()
const dims = [[400,400],[300,400],[1200,300],[500,500],[800,500],[400,900],[900,400],[600,600]]
const tiles = Array.from({length: 66}, (_, i) => { const [w, h] = dims[(i * 7) % dims.length]; return {ratio: w / h} })
const rows = phoneRows(tiles)
const narrow = []
for (const r of rows) { if (r.items.length < 2 || r.even) continue; const sum = r.items.reduce((a, t) => a + t.ratio, 0); for (const t of r.items) if ((28 * t.ratio) / sum < 6) narrow.push((28 * t.ratio / sum).toFixed(1)) }
check('no sketch in a shared row is narrower than 6 of 28 units', narrow.length === 0, narrow.slice(0, 6).join(' '))
check('every sketch is placed once', rows.flatMap((r) => r.items.map((t) => t.ratio)).length === 66)
check("sliver rows become pairs of equal width, never a longer scroll than one row each", rows.filter((r) => r.even).every((r) => r.items.length <= 2) && rows.length <= 40, String(rows.length))
for (const inside of ['grid', 'gather']) {
  const u = {...update2(), items: sketches(66), settings: {...DEFAULT_DECK, inside}}
  const ph = renderPhone(deckCtx({updates: [u]}))
  const labels = [...ph.matchAll(/<p class="pl pr">([^<]+)<\/p>/g)].map((m) => m[1])
  check(`${inside}: a 66-sketch set is broken into screenfuls with range labels`, labels.length === 4 && labels[0] === '16–30' && labels[3] === '61–66', labels.join(' '))
  check(`${inside}: every sketch drawn once`, (ph.match(/data-tile=/g) || []).length === 66)
}
const few = renderPhone(deckCtx({updates: [{...update2(), items: sketches(12)}]}))
check('a set of 15 or fewer has no extra labels', !/class="pl pr"/.test(few))
done()
