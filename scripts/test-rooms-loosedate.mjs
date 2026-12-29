/*
  Dates typed any way (src/lib/rooms/looseDate.ts): the Studio fields turn them into YYYY-MM-DD.
  Usage: node scripts/test-rooms-loosedate.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {parseLooseDate} from '../src/lib/rooms/looseDate.ts'
const {check, done} = checker()
const today = '2026-12-09'
const cases = [
  ['2026-03-02', '2026-03-02'], ['2026/03/02', '2026-03-02'], ['2026.3.2', '2026-03-02'],
  ['3/2/2026', '2026-03-02'], ['03/02/26', '2026-03-02'], ['3-2-2026', '2026-03-02'],
  ['Dec 21', '2026-12-21'], ['dec 21 2027', '2027-12-21'], ['December 21, 2026', '2026-12-21'], ['21 Dec 2026', '2026-12-21'], ['Dec. 3rd', '2026-12-03'],
  ['12/21', '2026-12-21'], ['today', '2026-12-09'], ['tomorrow', '2026-12-10'], ['  mar 2  ', '2027-03-02'],
  ['', ''],
]
for (const [input, want] of cases) check(`"${input}" reads as ${want || 'nothing (cleared)'}`, parseLooseDate(input, today) === want)
/* no year typed: the year that puts the day nearest today */
for (const [on, input, want] of [['2026-12-28', 'Jan 5', '2027-01-05'], ['2026-12-28', '1/5', '2027-01-05'], ['2027-01-03', 'Dec 20', '2026-12-20'], ['2026-12-09', 'Sep 1', '2026-09-01']])
  check(`"${input}" typed on ${on} reads as ${want}`, parseLooseDate(input, on) === want, parseLooseDate(input, on))
for (const bad of ['soon', 'Feb 30', '13/40/2026', '2026-02-31', 'next-ish']) check(`"${bad}" is refused`, parseLooseDate(bad, today) === null)
done()
