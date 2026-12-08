/*
  src/lib/rooms/deckData.ts - plain label defaults, per-room overrides, deck
  settings and saved layouts: what is accepted on write, what is read back.
  Usage: node scripts/test-rooms-deckdata.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_LABELS, mergeLabels, validateLabels, fillLabel, DEFAULT_DECK, parseDeck, validateDeck, parseLayout, validateLayout} from '../src/lib/rooms/deckData.ts'
const {check, done} = checker()
const throwsSync = (fn) => { try { fn(); return false } catch { return true } }

check('defaults present', DEFAULT_LABELS.questionsOne === 'A question for you' && DEFAULT_LABELS.next === 'What happens next' && DEFAULT_LABELS.tapToEnlarge === 'Tap one to see it bigger.')
check('48 label keys, the drawing needs no English of its own', Object.keys(DEFAULT_LABELS).length === 48)
check('new keys for the deck', DEFAULT_LABELS.sketch === 'Sketch' && DEFAULT_LABELS.pageOf === 'page {i} of {n}' && DEFAULT_LABELS.downloadAll === 'Everything (.zip)' && DEFAULT_LABELS.notFinal === 'Not final' && DEFAULT_LABELS.letsWork === 'Let’s work')
check('room overrides template overrides default', mergeLabels('{"next":"Coming up"}', '{"next":"Up next"}').next === 'Up next')
check('template applies when room is silent', mergeLabels('{"next":"Coming up"}', '{}').next === 'Coming up')
check('bad JSON layer ignored', mergeLabels('{oops', null).yes === 'Yes')
check('unknown key ignored on merge', !('bogus' in mergeLabels('{"bogus":"x"}')))
check('non-string value ignored on merge', mergeLabels('{"yes":5}').yes === 'Yes')
check('validate normalises', validateLabels('{ "yes" : " Sure " }') === '{"yes":"Sure"}')
check('validate rejects unknown key', throwsSync(() => validateLabels('{"bogus":"x"}')))
check('validate rejects 201 chars', throwsSync(() => validateLabels(JSON.stringify({yes: 'x'.repeat(201)}))))
check('validate accepts 200 chars', !throwsSync(() => validateLabels(JSON.stringify({yes: 'x'.repeat(200)}))))
check('validate rejects blank', throwsSync(() => validateLabels('{"yes":"  "}')))
check('validate rejects bad JSON', throwsSync(() => validateLabels('{oops')))
check('validate rejects an array', throwsSync(() => validateLabels('["yes"]')))
check('fillLabel', fillLabel('Step {n} of {total}', {n: 2, total: 7}) === 'Step 2 of 7')
check('fillLabel leaves unknown names', fillLabel('{n} of {x}', {n: 1}) === '1 of {x}')
check('deck defaults', JSON.stringify(parseDeck(null)) === JSON.stringify({lattice: 'six', type: 'display', inside: 'dealt', media: 2}) && DEFAULT_DECK.media === 2)
const d = parseDeck('{"lattice":"rail"}', '{"media":4}')
check('update overrides room per key', d.lattice === 'rail' && d.media === 4 && d.type === 'display')
check('invalid deck value ignored on read', parseDeck('{"media":7}').media === 2)
check('bleed (-3) accepted', parseDeck('{"media":-3}').media === -3)
check('validateDeck rejects media 7', throwsSync(() => validateDeck('{"media":7}', {partial: true})))
check('validateDeck rejects unknown key', throwsSync(() => validateDeck('{"colour":"red"}', {partial: true})))
check('validateDeck partial accepts one key', validateDeck('{"media":1}', {partial: true}) === '{"media":1}')
check('validateDeck full needs all keys', throwsSync(() => validateDeck('{"media":1}', {partial: false})))
check('validateDeck full accepts all keys', !throwsSync(() => validateDeck('{"lattice":"rail","type":"one","inside":"grid","media":4}', {partial: false})))
const L = parseLayout('{"seed":5,"pages":{"2:0":9},"locks":["2:0"],"phoneSeed":3}')
check('layout round-trips', L && L.pages['2:0'] === 9 && L.locks[0] === '2:0' && L.phoneSeed === 3)
check('absent layout reads as null', parseLayout(null) === null && parseLayout('{}') === null)
check('invalid layout reads as null', parseLayout('{"seed":-1}') === null)
check('lock not in pages rejected', throwsSync(() => validateLayout('{"seed":5,"pages":{},"locks":["2:0"],"phoneSeed":3}')))
check('update-wide draws may be pinned (2:mode, 2:nx)', !throwsSync(() => validateLayout('{"seed":5,"pages":{"2:mode":1,"2:nx":2},"locks":[],"phoneSeed":3}')))
check('a lock must name a page, not a draw', throwsSync(() => validateLayout('{"seed":5,"pages":{"2:mode":1},"locks":["2:mode"],"phoneSeed":3}')))
check('bad page key rejected', throwsSync(() => validateLayout('{"seed":5,"pages":{"x":1},"locks":[],"phoneSeed":3}')))
check('seed 2^32 rejected', throwsSync(() => validateLayout(`{"seed":${2 ** 32},"pages":{},"locks":[],"phoneSeed":3}`)))
check('fractional seed rejected', throwsSync(() => validateLayout('{"seed":1.5,"pages":{},"locks":[],"phoneSeed":3}')))
check('valid layout normalised', validateLayout('{"seed":5,"pages":{"2:0":9},"locks":["2:0"],"phoneSeed":3}') === '{"seed":5,"pages":{"2:0":9},"locks":["2:0"],"phoneSeed":3}')
done()
