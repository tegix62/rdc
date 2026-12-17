/*
  The two-phase upload engine (plan 2026-12-17-rooms-upload-reliability-slice-5, task 3), against a fake api.
  Usage: node --experimental-strip-types scripts/test-rooms-upload-batch.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {uploadBatch} from '../studio/tools/rooms/uploadBatch.ts'
const {check, done} = checker()

// a fake server: the three routes over memory
function server(fail = () => false, s = {items: [], next: 100, calls: [], numberRequests: 0}) {
  const api = async (path, init = {}) => {
    s.calls.push(path)
    if (fail(path, init, s)) throw new Error('network down')
    if (path.endsWith('/numbers')) { s.numberRequests++; const n = init.json.count; const out = Array.from({length: n}, (_, i) => s.next + i); s.next += n; return {numbers: out} }
    if (/\/rooms\/\d+\/items$/.test(path)) {
      const f = init.body
      const key = f.get('uploadKey')
      const had = s.items.find((i) => i.key === key)
      if (had) return had
      const it = {id: s.items.length + 1, key, number: Number(f.get('number')), originalSaved: false}
      s.items.push(it); return it
    }
    const m = path.match(/\/items\/(\d+)\/original$/)
    if (m) { s.items.find((i) => i.id === Number(m[1])).originalSaved = true; return {ok: true} }
    throw new Error('unexpected ' + path)
  }
  return {s, api}
}
const files = (names) => names.map((n) => ({file: new File(['x'], n), key: 'k-' + n}))
const base = (api, extra = {}) => ({api, roomId: 7, phaseId: 3, kind: 'sketch', prepare: async (f) => ({client: new File(['c'], f.name), width: 10, height: 8}), sleep: async () => {}, onRow: () => {}, ...extra})

{
  const {s, api} = server()
  const events = []
  const r = await uploadBatch(files(['s10.png', 's2.png', 's1.png', 's3.png', 's4.png']), base(api, {onRow: (row) => { if (row.name === 's1.png' && events[events.length - 1] !== row.state) events.push(row.state) }}))
  check('numbers are handed out in natural filename order', r.rows.map((x) => x.name).join() === 's1.png,s2.png,s3.png,s4.png,s10.png' && r.rows.map((x) => x.number).join() === '100,101,102,103,104', r.rows.map((x) => x.number).join())
  check('one reservation for the whole batch', s.numberRequests === 1)
  check('everything is in and saved', r.copiesIn === 5 && r.originalsIn === 5 && r.failed.length === 0 && r.rows.every((x) => x.state === 'done'))
  check('a clean file goes waiting, copy, original, done', events.join() === 'waiting,copy,original,done', events.join())
  const firstOriginal = s.calls.findIndex((c) => c.endsWith('/original'))
  check('every small copy is in before the first original', s.calls.slice(0, firstOriginal).filter((c) => c.endsWith('/items')).length === 5)
}
{
  let n = 0
  const {s, api} = server((p) => p.endsWith('/items') && ++n <= 2)
  const r = await uploadBatch(files(['a.png']), base(api))
  check('a copy that fails twice then works ends done on the third try', r.rows[0].state === 'done' && r.rows[0].number === 100)
}
{
  const {s, api} = server((p, init) => p.endsWith('/items') && init.body.get('uploadKey') === 'k-b.png')
  const r = await uploadBatch(files(['a.png', 'b.png', 'c.png', 'd.png', 'e.png']), base(api))
  check('a copy that always fails marks only that row failed', r.failed.length === 1 && r.failed[0].name === 'b.png' && r.rows.filter((x) => x.state === 'done').length === 4)
  check('and the others still sent their originals', r.originalsIn === 4 && r.copiesIn === 4)
  check('the failed row skipped phase 2', s.calls.filter((c) => c.endsWith('/original')).length === 4)
  // a second call with the same keys and reservations finishes only what is missing
  const {api: api2} = server((p) => p.endsWith('/numbers'), s)
  const r2 = await uploadBatch(files(['a.png', 'b.png', 'c.png', 'd.png', 'e.png']), base(api2, {reserved: r.reserved}))
  check('a second call finishes b, with its reserved number and no duplicates', r2.failed.length === 0 && r2.rows[1].number === r.reserved['k-b.png'] && s.items.length === 5 && new Set(s.items.map((x) => x.key)).size === 5)
}
{
  const {s, api} = server((p) => p === '/items/3/original')
  const r = await uploadBatch(files(['a.png', 'b.png', 'c.png', 'd.png', 'e.png']), base(api))
  const c = r.rows[2]
  check('an original that cannot go up leaves the sketch in the room, flagged', r.copiesIn === 5 && r.originalsIn === 4 && c.state === 'failed' && c.originalSaved === false && c.id === 3 && c.number === 102)
}
{
  const {s, api} = server((p) => p.endsWith('/numbers'))
  const r = await uploadBatch(files(['a.png', 'b.png']), base(api))
  check('if numbers cannot be reserved every row fails and nothing is uploaded', r.failed.length === 2 && s.items.length === 0)
}
{
  const {s, api} = server()
  let seen = null
  const r = await uploadBatch(files(['a.png', 'b.png', 'c.png']), base(api, {shouldStop: () => s.items.length >= 1, onReserved: (m) => { seen = m }}))
  check('shouldStop pauses between requests: one copy in, the rest waiting, no originals', r.stopped === true && s.items.length === 1 && r.rows[1].state === 'waiting' && r.rows[2].state === 'waiting' && r.originalsIn === 0)
  check('onReserved hands over the numbers', seen && seen['k-a.png'] === 100 && seen['k-c.png'] === 102)
  const r2 = await uploadBatch(files(['a.png', 'b.png', 'c.png']), base(api, {reserved: r.reserved}))
  check('and a second call finishes everything, once each', r2.stopped === false && r2.originalsIn === 3 && s.items.length === 3)
}
done()
