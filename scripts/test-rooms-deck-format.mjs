/* Formats: the same room drawn Wide (62 x 35) or Standard (62 x 41, taller rows). Wide is untouched; Standard keeps every piece. */
import {checker} from './lib/fake-d1.mjs'
import * as C from '../src/lib/rooms/deck/compose.ts'
import * as G from '../src/lib/rooms/deck/grid.ts'
import * as F from './lib/deck-fixtures.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
const {check, done} = checker()

G.setFormat('standard')
const std = [G.stretchY(0), G.stretchY(8), G.stretchY(10), G.stretchY(18), G.stretchY(20), G.stretchY(28)]
check('Wide units map onto Standard rows: edges keep their rows', std.join() === '0,10,12,22,24,34', std.join())
check('Standard is three rows 10 high, field 34, frame 41', G.RH === 10 && G.FIELD.h === 34 && G.FRAME_H === 41 && G.ROWS.join() === '5,17,29')
G.setFormat('wide')
check('and Wide is back to 8 high rows, field 28, frame 35', G.RH === 8 && G.FIELD.h === 28 && G.FRAME_H === 35 && G.ROWS.join() === '5,15,25' && G.stretchY(28) === 28)

const u = {...F.update2(), items: F.sketches(14), settings: {...DEFAULT_DECK}, layout: {seed: 5, pages: {}, locks: [], phoneSeed: 5}}
const room = F.deckRoom()
const wide = C.compose(u, room, u.settings, u.layout, {last: true})
const tall = C.compose(u, room, u.settings, u.layout, {last: true, format: 'standard'})
check('Wide pages carry no format mark', wide.every((p) => p.format === undefined))
check('Standard pages say so', tall.length > 0 && tall.every((p) => p.format === 'standard'))
const inField = (pages, bottom) => pages.every((p) => p.lay.every((l) => l.R.y >= 5 && l.R.y + l.R.h <= bottom + 1e-9))
check('every Wide piece sits inside its 28-high field', inField(wide, 33))
check('every Standard piece sits inside its 34-high field', inField(tall, 39))
check('Standard uses the taller rows', tall.some((p) => p.lay.some((l) => l.R.h > 28)) || tall.some((p) => p.lay.some((l) => l.R.h === 10 || l.R.h === 22)), JSON.stringify(tall.flatMap((p) => p.lay.map((l) => l.R.h))))
const sketches = (pages) => pages.flatMap((p) => p.lay).filter((l) => l.kind === 'set').reduce((a, l) => a + (l.fit.take ?? 0), 0)
check('both formats show every sketch', sketches(wide) === 14 && sketches(tall) === 14, `${sketches(wide)} / ${sketches(tall)}`)
const kinds = (pages) => [...new Set(pages.flatMap((p) => p.lay.map((l) => l.kind)))].sort().join()
check('and the same kinds of piece', kinds(wide) === kinds(tall), `${kinds(wide)} | ${kinds(tall)}`)
check('composing Wide again after Standard gives Wide', JSON.stringify(C.compose(u, room, u.settings, u.layout, {last: true})) === JSON.stringify(wide))
done()
