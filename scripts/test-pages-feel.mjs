/* PAGES: how a drag feels (studio/tools/pages/feel.ts). node scripts/test-pages-feel.mjs */
import {build} from 'esbuild'
const out = await build({entryPoints: ['studio/tools/pages/feel.ts'], bundle: true, format: 'esm', write: false})
const F = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
let bad = 0
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : more) }
/* columns 100 apart; right of 200 stands box b, below 200 box c */
const aim = (x, y) => { const X = Math.round(x / 100) * 100, Y = Math.round(y / 24) * 24; return {x: X, y: Y, w: 80, pushed: [...(X >= 200 ? ['b'] : []), ...(Y >= 200 ? ['c'] : [])]} }
const start = aim(0, 0)
const drag = (path) => path.reduce((d, [dx, dy]) => F.step(d, start, {dx, dy}, aim), {now: start, held: null})
const right = (to) => drag(Array.from({length: to}, (_, i) => [i + 1, 0]))
check('it stays put until the hand is nearer the next column', right(49).now.x === 0 && right(51).now.x === 100)
check('a block not pushed yet holds it', right(160).now.x === 100 && right(160).held.ids.join() === 'b')
check('and lets it through after a firmer pull', right(150 + F.PULL + 2).now.x === 200 && right(150 + F.PULL + 2).held === null)
check('once pushed it does not hold again', F.step(right(200), start, {dx: 300, dy: 0}, aim).now.x === 300)
check('pulled back, it lets go of the block', F.step(right(160), start, {dx: 100, dy: 0}, aim).held === null)
check('held one way it still slides the other', drag([[100, 0], [155, 0], [160, 48]]).now.y === 48 && drag([[100, 0], [155, 0], [160, 48]]).now.x === 100)
const far = F.lean(start, start, {dx: 900, dy: -900})
const by = (dx) => F.lean(start, start, {dx, dy: 0}).x
check('the lean is slight, always answers, and has an end', by(20) > 2 && by(20) < 8 && by(300) > by(200) + 1 && far.x < 40 && far.y > -40)
check('on a page drawn at half size the pull is the same under the hand', F.step(F.step({now: aim(100, 0), held: null}, start, {dx: 155, dy: 0}, aim, 0.5), start, {dx: 155 + F.PULL + 4, dy: 0}, aim, 0.5).now.x === 100)
check('words lean by whole lines only', [-40, -13, -3, 0, 9, 11, 30].every((y) => F.onLine(y) % 24 === 0) && Math.abs(F.onLine(11)) === 0 && F.onLine(30) === 24)
const m = F.ruled(17, 96)
check('the box round words: its top is the line above their first, its bottom the line under their last', m.top === -7 && m.height === 120)
check('in a row it ends inside the row', F.ruled(24, 200, false).top === 0 && F.ruled(24, 200, false).height <= 200)
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0)
