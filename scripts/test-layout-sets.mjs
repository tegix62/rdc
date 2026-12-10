/*
  The shared set fillers (src/lib/layout/sets.ts): one entry point over cluster, gather and the gather's lead
  variants. Usage: node scripts/test-layout-sets.mjs
*/
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const S = await import('../src/lib/layout/sets.ts')
const G = await import('../src/lib/layout/gatherSet.ts')
const tiles = [1.5, 1, 0.75, 1.33, 1, 1.5, 0.8].map((ratio) => ({ratio}))

const inside = (s, w, h) => s.x >= -1e-6 && s.y >= -1e-6 && s.x + s.w <= w + 1e-6 && s.y + s.h <= h + 1e-6
const clear = (a, b) => a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6
const six = tiles.slice(0, 6)
const c = S.fillSet('cluster', six, 40, 20, 1)
check('cluster places every one of 6 tiles', c && c.take === 6 && c.spots.length === 6)
check('cluster spots are inside the box', c.spots.every((s) => inside(s, 40, 20)))
check('cluster spots do not overlap', c.spots.every((a, i) => c.spots.every((b, j) => i === j || clear(a, b))))
check('gather equals gatherFit', JSON.stringify(S.fillSet('gather', tiles, 40, 20, 1)) === JSON.stringify(G.gatherFit(tiles, 40, 20, 1)))
check('gatherL equals gatherLeadFit left', JSON.stringify(S.fillSet('gatherL', tiles, 40, 20, 1)) === JSON.stringify(G.gatherLeadFit(tiles, 40, 20, 1, 'left', true)))
check('gatherR equals gatherLeadFit right', JSON.stringify(S.fillSet('gatherR', tiles, 40, 20, 1)) === JSON.stringify(G.gatherLeadFit(tiles, 40, 20, 1, 'right', true)))
check('SET_MODES are the five modes in order', JSON.stringify(S.SET_MODES.map((m) => m.id)) === JSON.stringify(['grid', 'cluster', 'gather', 'gatherL', 'gatherR']))
done()
