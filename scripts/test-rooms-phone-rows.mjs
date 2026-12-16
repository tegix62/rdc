/*
  Phone gather rows: no sketch is a sliver beside a wide one (stress test, 2026-12-16:
  54px beside 281px, the number badge filling the small tile).
  Usage: node --experimental-strip-types scripts/test-rooms-phone-rows.mjs
*/
import {phoneRows} from '../src/lib/layout/gatherSet.ts'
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
done()
