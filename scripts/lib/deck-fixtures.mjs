/*
  A Halfmoon-like room for the deck tests: two updates, the second with 20
  sketches, a video, a question, an agreed decision, a change request, a
  quote and a next step. Plain data in the shape roomView() gives.
*/
import {DEFAULT_DECK, DEFAULT_LABELS} from '../../src/lib/rooms/deckData.ts'

export const PHASES = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction', 'First designs', 'Refining', 'Final artwork', 'Delivery']

export const deckRoom = (o = {}) => ({
  company: 'Halfmoon Coffee', status: 'active', intro: null, files: [], ask: null,
  scope: {deliverables: 'A logo, a wordmark and a one-page guide.', revisions: 'Two rounds.', processLine: null},
  phases: PHASES.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})),
  board: Array.from({length: 12}, (_, i) => ({number: i + 1, title: null, anchor: [3, 7, 12].includes(i + 1), src: `/for/halfmoon/arena/${i + 1}`})),
  ...o,
})

export const sketches = (n, first = 1) => Array.from({length: n}, (_, i) => ({number: first + i, kind: 'sketch', caption: null, src: `/for/halfmoon/files/${first + i}`, width: [400, 300, 600, 500][i % 4], height: 400}))

export const update = (o = {}) => ({
  number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', words: [], next: null, loom: null, quote: null, setSource: 'items',
  settings: {...DEFAULT_DECK}, layout: null, items: [], questions: [], agreed: [], asked: [], ...o,
})

export const QID = 5
export const update1 = () => update({
  number: 1, phase: 'Moodboard & discovery', dateLabel: 'Nov 18', setSource: 'board',
  words: ['On our call you said: honest, warm, like an old 1950s coffee counter. Not cute.', 'These are pictures I collected to match that. Tap the ones that feel like you.'],
  next: 'First sketches arrive Dec 4.',
})
export const update2 = () => update({
  words: ['Here are my first sketches. They build on the coffee tins you liked (M3, M7, M12).', 'Tap the ones you like and press Pick, or just text me the numbers. Nothing is final yet.'],
  loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'A 6-minute video of me walking you through them'},
  quote: {body: 'Really into #9 and #14. Could #20 work as a cup sleeve?', author: 'Jordan'},
  questions: [{id: QID, body: 'Should the half-moon be its own separate badge, apart from the name?', answer: null, answeredBy: null, answeredAt: null, locked: false}],
  agreed: [{id: 4, body: 'The name will be hand-drawn. A simpler font is used only when it is very small.', confirmedBy: 'Jordan', confirmedAt: '2026-12-01T10:00:00Z'}],
  asked: [{id: 6, body: 'Can we add a holiday version for the cups?', scopeNote: 'My answer: yes, as an extra. It costs $450 and adds 4 days.'}],
  next: 'Pick up to 3 sketches you like by Friday. The week after, I will develop 3 of them further.',
  items: sketches(20),
})

export const deckCtx = (o = {}) => ({
  labels: {...DEFAULT_LABELS}, room: deckRoom(), updates: [update1(), update2()],
  picks: new Set([9, 14]), answers: new Map(), canWrite: true, base: '/for/halfmoon', forms: {referral: 'closed', feedback: 'closed'}, ...o,
})
