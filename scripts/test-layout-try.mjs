/* "Try another": keep dealing until what shows differs. Usage: node scripts/test-layout-try.mjs */
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()
const {tryAnother} = await import('../src/lib/layout/tryAnother.ts')

const seq = (xs) => { let n = 0; return {next: () => xs[Math.min(n++, xs.length - 1)], get calls() { return n }} }
const id = (t) => t

let s = seq(['a', 'a', 'b'])
let r = tryAnother({next: s.next, looks: id, was: 'a'})
check('returns the first different look', r.value === 'b' && r.changed === true)
check('and stops dealing there', s.calls === 3, String(s.calls))

s = seq(['a'])
r = tryAnother({next: s.next, looks: id, was: 'a'})
check('a page with only one look stops after 12 tries and says no other', s.calls === 12 && r.changed === false, `${s.calls} ${r.changed}`)

s = seq(['a'])
r = tryAnother({next: s.next, looks: id, was: 'a', tries: 3})
check('tries is respected', s.calls === 3 && r.changed === false)

s = seq(['b'])
r = tryAnother({next: s.next, looks: id, was: 'a', tries: 0})
check('0 tries deals nothing', s.calls === 0 && r.changed === false)
done()
