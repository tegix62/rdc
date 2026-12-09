/*
  src/lib/rooms/deck/blocks.ts and suggestions.ts - the block model: default
  orders, what is accepted on write, what is read back, wording per block type.
  Usage: node scripts/test-rooms-blocks.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_LABELS} from '../src/lib/rooms/deckData.ts'
import {WORDING, defaultOrder, validateBlocks, parseBlocks, labelsFor, validateSetups, wordsOnCover, cleanHand} from '../src/lib/rooms/deck/blocks.ts'
import {SUGGESTIONS, suggestionsFor} from '../src/lib/rooms/deck/suggestions.ts'
const {check, done} = checker()
const throwsSync = (fn) => { try { fn(); return false } catch { return true } }

const act = defaultOrder('active'), clo = defaultOrder('closed')
check('default order puts questions right after the cover and the mood board after sketches', act.map((b) => b.type).join() === 'cover,questions,video,words,set,board,media,quote,asked,agreed,files,ask,progress,next')
check('active ids b1..b14', act.map((b) => b.id).join() === Array.from({length: 14}, (_, i) => `b${i + 1}`).join())
check('closed order puts files second and ask last', clo.map((b) => b.type).join() === 'cover,files,video,words,set,board,media,quote,questions,asked,agreed,progress,next,ask')
check('pitch gets the active order', defaultOrder('pitch').map((b) => b.type).join() === act.map((b) => b.type).join())
check('default orders validate', !throwsSync(() => validateBlocks(JSON.stringify(act))) && !throwsSync(() => validateBlocks(JSON.stringify(clo))))

const rt = [{id: 'x1', type: 'note', heading: 'A note', text: 'Words.'}, {id: 'x2', type: 'questions', own: true, words: {yes: 'Yes, go ahead'}}]
check('round trip', JSON.stringify(JSON.parse(validateBlocks(JSON.stringify(rt)))) === JSON.stringify(rt))
check('refuses unknown type', throwsSync(() => validateBlocks('[{"id":"a","type":"bogus"}]')))
check('refuses duplicate id', throwsSync(() => validateBlocks('[{"id":"a","type":"words"},{"id":"a","type":"next"}]')))
check('refuses over 60 blocks', throwsSync(() => validateBlocks(JSON.stringify(Array.from({length: 61}, (_, i) => ({id: `i${i}`, type: 'words'}))))))
check('refuses a note over 2000 characters', throwsSync(() => validateBlocks(JSON.stringify([{id: 'a', type: 'note', heading: 'h', text: 'x'.repeat(2001)}]))))
check('refuses wording that block type cannot reword', throwsSync(() => validateBlocks('[{"id":"a","type":"next","words":{"yes":"Sure"}}]')))
check('refuses wording over the limit', throwsSync(() => validateBlocks(JSON.stringify([{id: 'a', type: 'next', words: {next: 'x'.repeat(201)}}]))))
check('refuses non-array', throwsSync(() => validateBlocks('{}')))

check('parse empty, bad and [] are null', parseBlocks('') === null && parseBlocks(null) === null && parseBlocks('{') === null && parseBlocks('[]') === null)
check('parse drops bad entries', parseBlocks('[{"id":"a","type":"words"},{"id":"b","type":"bogus"},5]').length === 1)

check('every WORDING key is a label', Object.values(WORDING).flat().every((k) => k in DEFAULT_LABELS))
const lab = labelsFor(DEFAULT_LABELS, rt, 'questions')
check('questions wording lands on its own key', lab.yes === 'Yes, go ahead')
check('and only on that key', lab.agreed === DEFAULT_LABELS.agreed && lab.done === DEFAULT_LABELS.done && lab.no === DEFAULT_LABELS.no)
check('another type is untouched', labelsFor(DEFAULT_LABELS, rt, 'agreed').yes === 'Yes')
const two = [{id: 'a', type: 'next', words: {next: 'First'}}, {id: 'b', type: 'next', words: {next: 'Second'}}]
check('index picks the second block of a type', labelsFor(DEFAULT_LABELS, two, 'next', 1).next === 'Second' && labelsFor(DEFAULT_LABELS, two, 'next').next === 'First')
check('empty wording is ignored', labelsFor(DEFAULT_LABELS, [{id: 'a', type: 'next', words: {next: '  '}}], 'next').next === DEFAULT_LABELS.next)
check('no list leaves the labels as they were', labelsFor(DEFAULT_LABELS, null, 'questions').yes === 'Yes')

check('every reworded key has a seeded suggestion', Object.values(WORDING).flat().every((k) => SUGGESTIONS[k]?.[0] === DEFAULT_LABELS[k]))
check('saved suggestions follow the seeded, no duplicates', suggestionsFor('yes', {yes: ['Yep', 'Yes']}).join() === 'Yes,Yep')
check('no saved suggestions gives the seeded', suggestionsFor('yes', null).join() === 'Yes')

// Final review 2: one block of each kind that shows content; setups hold no client material
check('a second questions block is refused', throwsSync(() => validateBlocks(JSON.stringify([{id: 'a', type: 'questions'}, {id: 'b', type: 'questions'}]))))
check('two notes and two new pages are fine', !throwsSync(() => validateBlocks(JSON.stringify([{id: 'a', type: 'note'}, {id: 'b', type: 'note'}, {id: 'c', type: 'newpage'}, {id: 'd', type: 'newpage'}]))))
check('reading drops a repeated kind', parseBlocks(JSON.stringify([{id: 'a', type: 'set'}, {id: 'b', type: 'set'}, {id: 'c', type: 'next'}])).map((b) => b.id).join() === 'a,c')
const setup = JSON.parse(validateSetups([{id: 's1', name: 'Quick', blocks: [{id: 'a', type: 'cover'}, {id: 'n', type: 'note', heading: 'Jordan, about Halfmoon', text: 'Client words.'}]}]))
check('a setup keeps a note’s place but not its words', setup[0].blocks[1].type === 'note' && setup[0].blocks[1].heading === undefined && setup[0].blocks[1].text === undefined, JSON.stringify(setup))
// words ride the cover only when nothing but a video (or the closed room's files) comes first
check('default orders keep the words on the cover', wordsOnCover(act) && wordsOnCover(clo) && wordsOnCover(null))
check('words after a set do not ride the cover', !wordsOnCover([{id: 'a', type: 'cover'}, {id: 'b', type: 'set'}, {id: 'c', type: 'words'}]))
check('own-page words do not ride the cover', !wordsOnCover([{id: 'a', type: 'cover'}, {id: 'b', type: 'words', own: true}]))

// setups keep hand pages as positions only (3b)
{
  const bl = [{id: 'a', type: 'cover'}, {id: 'w', type: 'words'}, {id: 's', type: 'set'}, {id: 'n', type: 'note', heading: 'Hi', text: 'Client words.'}]
  const hand = {h1: {after: 'w', free: true, boxes: [{block: 'w', part: [0, 3], x: 0, y: 0, w: 18, h: 8}, {block: 's', part: [2, 9], x: 20, y: 0, w: 28, h: 8}, {block: 'n', x: 0, y: 10, w: 18, h: 8}, {block: 'gone', x: 0, y: 20, w: 18, h: 8}]}, h2: {after: 'missing', boxes: [{block: 'w', x: 0, y: 0, w: 18, h: 8}]}}
  const out = JSON.parse(validateSetups([{id: 's1', name: 'Mine', blocks: bl, hand}]))[0]
  check('a setup round-trips a hand page', out.hand?.h1?.after === 'w' && out.hand.h1.free === true)
  check('with positions only: no part ranges, no boxes of a missing block', out.hand.h1.boxes.length === 3 && out.hand.h1.boxes.every((b) => !('part' in b)), JSON.stringify(out.hand))
  check('a page that follows a block the setup lacks is dropped', !('h2' in out.hand))
  check('a setup with no hand pages has no hand key', !('hand' in JSON.parse(validateSetups([{id: 's2', name: 'Plain', blocks: bl, hand: {h2: hand.h2}}]))[0]))
  let bad = false
  try { validateSetups([{id: 's3', name: 'Bad', blocks: bl, hand: {h1: {after: null, boxes: [{block: 'w', x: 0, y: 0, w: 99, h: 8}]}}}]) } catch { bad = true }
  check('a hand page outside the field is refused', bad)
  check('cleanHand is the same rule', JSON.stringify(cleanHand(hand, bl)) === JSON.stringify(out.hand))
}
done()
