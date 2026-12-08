/*
  src/scripts/room/room.ts - the client room's controller: the pure parts
  (room.json to the deck's room, answers, the waiting count). The tapping
  itself is checked in a browser (scripts/test-rooms-deck-browser.mjs).
  Usage: node scripts/test-rooms-controller.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {toDeckRoom, nextAnswers, waitingCount} from '../src/scripts/room/room.ts'
import {update2, QID} from './lib/deck-fixtures.mjs'
const {check, done} = checker()

const view = {
  status: 'active', company: 'Halfmoon Coffee', intro: null, pitchRefs: [],
  phases: [{name: 'Moodboard & discovery', status: 'done'}, {name: 'Rough sketches', status: 'current'}],
  files: [{number: 40, kind: 'file', caption: 'Logo pack', src: '/for/h/files/40', width: null, height: null}],
  scope: {deliverables: 'A logo', revisions: null, processLine: null},
  board: {blocks: [{number: 3, title: null, anchor: true, src: '/for/h/arena/3'}], channelUrl: null, embed: false},
  ask: {reviewUrl: 'https://g.page/r'}, updates: [], picks: [9], canWrite: true,
}
const dr = toDeckRoom(view)
check('toDeckRoom keeps company, status, phases, scope, ask', dr.company === 'Halfmoon Coffee' && dr.status === 'active' && dr.phases.length === 2 && dr.scope.deliverables === 'A logo' && dr.ask.reviewUrl === 'https://g.page/r')
check('toDeckRoom: files as links', dr.files.length === 1 && dr.files[0].src === '/for/h/files/40' && dr.files[0].caption === 'Logo pack')
check('toDeckRoom: board blocks', dr.board.length === 1 && dr.board[0].anchor === true)
const closed = toDeckRoom({...view, status: 'closed', board: undefined})
check('toDeckRoom: closed room has no board', closed.board.length === 0 && closed.status === 'closed')
check('toDeckRoom: a pitch view without the active fields', (() => { const p = toDeckRoom({status: 'pitch', company: 'X', intro: 'Hi', pitchRefs: []}); return p.phases.length === 0 && p.files.length === 0 && p.intro === 'Hi' })())

const a0 = new Map()
const a1 = nextAnswers(a0, QID, 'yes')
check('nextAnswers sets an answer without touching the old map', a1.get(QID) === 'yes' && !a0.has(QID))
const a2 = nextAnswers(a1, QID, null)
check('nextAnswers clears to null (taken back)', a2.has(QID) && a2.get(QID) === null)
const u = update2()
check('waitingCount: unanswered counts', waitingCount([u], new Map()) === 1)
check('waitingCount: answered does not', waitingCount([u], a1) === 0)
check('waitingCount: taken back counts again', waitingCount([u], a2) === 1)
check('waitingCount: locked does not count', waitingCount([{...u, questions: u.questions.map((q) => ({...q, locked: true}))}], new Map()) === 0)
done()
