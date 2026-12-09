/*
  src/lib/rooms/timeline.ts: real calendar weeks from a start date, planned
  weeks per stage, and what actually happened winning over the plan.
  Usage: node scripts/test-rooms-timeline.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {buildTimeline} from '../src/lib/rooms/timeline.ts'
const {check, done} = checker()
const ph = (name, status, a, b, extra = {}) => ({name, status, plan_from_week: a, plan_to_week: b, plan_note: null, started_at: null, ended_at: null, ...extra})
const base = [ph('Work Begins', 'done', 1, 1, {started_at: '2026-03-02T09:00:00Z', ended_at: '2026-03-08T09:00:00Z'}), ph('Strategy', 'current', 2, 2, {started_at: '2026-03-10T09:00:00Z'}), ph('Final', 'upcoming', 3, 3)]

let t = buildTimeline({start: '2026-03-02', today: '2026-03-12', phases: base})
check('weeks 1 to 3 with real dates', t.weeks.length === 3 && t.weeks[0].from === '2026-03-02' && t.weeks[0].to === '2026-03-08' && t.weeks[1].from === '2026-03-09')
check('only today\'s week is current', t.weeks.filter((w) => w.current).map((w) => w.n).join() === '2')
check('a stage in progress is running, an upcoming one planned', t.stages[1].state === 'running' && t.stages[2].state === 'planned' && t.stages[2].drawFrom === 3 && t.stages[2].drawTo === 3)
check('a stage that ended on plan', t.stages[0].state === 'on-plan' && t.stages[0].drawTo === 1)

t = buildTimeline({start: '2026-03-02', today: '2026-03-25', phases: base})
check('a current stage past its plan is over and its bar grows', t.stages[1].state === 'over' && t.stages[1].drawTo === 4 && t.weeks.length === 4 && t.weeks[3].current)

t = buildTimeline({start: '2026-03-02', today: '2026-03-20', phases: [ph('A', 'done', 2, 3, {started_at: '2026-03-09T00:00:00Z', ended_at: '2026-03-12T00:00:00Z'})]})
check('finished before its planned end is early', t.stages[0].state === 'early' && t.stages[0].drawFrom === 2 && t.stages[0].drawTo === 2)
t = buildTimeline({start: '2026-03-02', today: '2026-03-30', phases: [ph('A', 'done', 1, 1, {started_at: '2026-03-02T00:00:00Z', ended_at: '2026-03-12T00:00:00Z'})]})
check('finished after its planned end is over', t.stages[0].state === 'over' && t.stages[0].drawTo === 2)

t = buildTimeline({start: '2026-03-02', today: '2026-02-20', phases: base})
check('a start in the future: no current week, no throw', t && !t.weeks.some((w) => w.current))
check('no stage with weeks gives no timeline', buildTimeline({start: '2026-03-02', today: '2026-03-12', phases: [ph('A', 'upcoming', null, null)]}) === null)
check('no start date gives no timeline', buildTimeline({start: null, today: '2026-03-12', phases: base}) === null)
check('an unreadable start date gives no timeline', buildTimeline({start: 'soon', today: '2026-03-12', phases: base}) === null)
t = buildTimeline({start: '2026-03-02', today: '2026-03-03', phases: [ph('A', 'upcoming', 1, 1), ph('Half', 'upcoming', 2, null)]})
check('a stage with only one of from/to counts as no plan', t.stages[1].planFrom === null && t.stages[1].drawFrom === null)
t = buildTimeline({start: '2026-03-02', today: '2027-03-03', phases: [ph('A', 'upcoming', 1, 1)]})
check('today far past the last week does not stretch the timeline', t.weeks.length === 1 && !t.weeks[0].current)
check('notes carry through', buildTimeline({start: '2026-03-02', today: '2026-03-03', phases: [ph('A', 'upcoming', 1, 1, {plan_note: 'Kick off'})]}).stages[0].note === 'Kick off')
done()
