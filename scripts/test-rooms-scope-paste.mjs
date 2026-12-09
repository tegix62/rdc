/*
  src/lib/rooms/scopePaste.ts: Chris's contract scope, split into the room's
  fields as a draft. Rule-based, never throws, never lets money through, and
  returns what it cannot place.
  Usage: node scripts/test-rooms-scope-paste.mjs
*/
import {readFileSync} from 'node:fs'
import {checker} from './lib/fake-d1.mjs'
import {splitScope} from '../src/lib/rooms/scopePaste.ts'
const {check, done} = checker()
const SAMPLE = readFileSync(new URL('./fixtures/scope-sample.txt', import.meta.url), 'utf8')
const d = splitScope(SAMPLE)

check('the process sentence becomes the process line', d.processLine.startsWith('Only the Final Deliverables') && d.processLine.endsWith('research purposes only.'))
check('deliverables keep the files line and drop the money lines', d.deliverables === 'Final files in all required formats (.png, .jpg, print-ready, etc.)', JSON.stringify(d.deliverables))
check('revisions keep the promise and drop the rate', d.revisions === 'Minor revisions included', JSON.stringify(d.revisions))
check('four stages from the table with their weeks', JSON.stringify(d.stages.map((s) => [s.name, s.fromWeek, s.toWeek])) === JSON.stringify([['Work Begins', 1, 1], ['Discovery / Research', 1, 1], ['Strategy / Dev', 2, 2], ['Final Deliverables', 3, 3]]), JSON.stringify(d.stages))
check('stage notes come from the milestones row', d.stages[0].note === 'Discovery Call, Contract Signed, Invoice Fulfilled' && d.stages[3].note === 'Final Files (.png, .jpg, etc.), Minor Revisions Deadline: March 13, 2026')
check('three money items are left out and listed', d.leftOutMoney.length === 3 && d.leftOutMoney.some((x) => x.includes('$250')) && d.leftOutMoney.some((x) => /royalty/i.test(x)) && d.leftOutMoney.some((x) => x.includes('$60/hour')), JSON.stringify(d.leftOutMoney))
check('no dollar sign in any field Chris could send', !JSON.stringify([d.processLine, d.deliverables, d.revisions, d.stages, d.other]).includes('$'))
check('what it could not place is returned, titles are not', d.other === 'Project: Star Cadet Merch Design - BalloonShop 20th Anniversary Collection', JSON.stringify(d.other))

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
check('CRLF line endings give the same result', same(splitScope(SAMPLE.replace(/\n/g, '\r\n')), d))
const empty = splitScope('')
check('empty text gives an empty draft', empty.processLine === '' && empty.deliverables === '' && empty.revisions === '' && empty.stages.length === 0 && empty.other === '' && empty.leftOutMoney.length === 0)
const flat = splitScope(SAMPLE.replace(/\t/g, ' '))
check('without tabs there are no stages and the table text is kept in other', flat.stages.length === 0 && flat.other.includes('Timeline Work Begins') && flat.deliverables === d.deliverables)
const quoted = SAMPLE.replace('Final Files (.png, .jpg, etc.), Minor Revisions Deadline: March 13, 2026', '"Final Files (.png, .jpg, etc.)\nMinor Revisions Deadline: March 13, 2026"')
check('quoted multi-line cells give the same stages', same(splitScope(quoted).stages.map((s) => s.name), d.stages.map((s) => s.name)) && splitScope(quoted).stages[3].note === 'Final Files (.png, .jpg, etc.), Minor Revisions Deadline: March 13, 2026', JSON.stringify(splitScope(quoted).stages[3]))
const money = splitScope('Fee: $500\n- Royalty 5% of sales\n- Billed at $60 per hour')
check('only money lines: nothing placed, all listed', money.deliverables === '' && money.revisions === '' && money.other === '' && money.leftOutMoney.length === 3)
check('a stray quote does not swallow the rest', splitScope('He said "hello\nDesign Deliverables\n- A logo').deliverables === 'A logo')
// review fixes: money in the process line and in table cells
{
  const pl = splitScope('Process deliverables include sketches; $500 deposit due first')
  check('a process line keeps its words and loses the money clause', pl.processLine === 'Process deliverables include sketches' && pl.leftOutMoney.some((x) => x.includes('$500')), JSON.stringify(pl))
  const table = (mile) => `Phase\tWeek 1\nTimeline\tKick off\nMilestones\t${mile}`
  const a = splitScope(table('Call, Deposit $1,500 due, Moodboard'))
  check('a table cell loses its money items only', a.stages[0].note === 'Call, Moodboard' && a.leftOutMoney.some((x) => x.includes('$1,500')), JSON.stringify(a.stages))
  const b = splitScope(table('"Final payment\n€2,000"'))
  check('a quoted cell with a euro amount loses it', !JSON.stringify(b.stages).includes('€') && b.leftOutMoney.some((x) => x.includes('€2,000')), JSON.stringify(b))
  for (const m of ['£400 extra', '90 USD', '85/hr', 'billed hourly']) check(`money wording: ${m}`, splitScope('- ' + m).leftOutMoney.length === 1 && splitScope('- ' + m).other === '', m)
  check('Invoice Fulfilled in a milestone stays', splitScope(table('Contract Signed, Invoice Fulfilled')).stages[0].note === 'Contract Signed, Invoice Fulfilled')
  check('a stage whose name is money is left out', splitScope('Phase\tWeek 1\nTimeline\tFee $200').stages.length === 0)
}
done()
