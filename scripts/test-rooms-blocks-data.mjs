/*
  Running order, setups and suggestions in the data (blocks spec sections 3, 5, 8):
  a new update takes the room's order and keeps it; what is written is validated;
  the client sees a published update's own blocks and never a draft's.
  Usage: node scripts/test-rooms-blocks-data.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {loadData} from '../src/lib/rooms/clientRoutes.ts'
import {roomView} from '../src/lib/rooms/view.ts'
import {defaultOrder, parseBlocks} from '../src/lib/rooms/deck/blocks.ts'
const {check, throws, done} = checker()
const db = fakeD1()
const now = '2026-12-08T10:00:00Z'

const r = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}, now)
const ph = await S.listPhases(db, r.id)
await S.setCurrentPhase(db, r.id, ph[1].id, now)
const {person: jordan} = await S.addPerson(db, r.id, {name: 'Jordan'}, now)

const u1 = await S.createUpdate(db, r.id, {phaseId: ph[1].id}, now)
check('a new update takes the default order for the room status', JSON.stringify(parseBlocks(u1.blocks_json)) === JSON.stringify(defaultOrder('active')))

const MINE = [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'next'}, {id: 'b3', type: 'set'}]
await S.updateRoom(db, r.id, {order_json: JSON.stringify(MINE)})
const u2 = await S.createUpdate(db, r.id, {phaseId: ph[1].id}, now)
check('the next update takes the room’s own order', JSON.stringify(parseBlocks(u2.blocks_json)) === JSON.stringify(MINE))
check('an earlier update keeps its own blocks when the room order changes', JSON.stringify(parseBlocks((await S.getUpdate(db, u1.id)).blocks_json)) === JSON.stringify(defaultOrder('active')))
check('room order refuses an unknown type', await throws(() => S.updateRoom(db, r.id, {order_json: '[{"id":"a","type":"bogus"}]'})))
check('room order may be cleared', (await S.updateRoom(db, r.id, {order_json: ''}), (await S.getRoom(db, r.id)).order_json === ''))
await S.updateRoom(db, r.id, {order_json: JSON.stringify(MINE)})

const SETUP = [{id: 'a', type: 'cover'}, {id: 'b', type: 'questions'}]
const u3 = await S.createUpdate(db, r.id, {phaseId: ph[1].id, blocks: SETUP}, now)
check('an update can start from a setup', JSON.stringify(parseBlocks(u3.blocks_json)) === JSON.stringify(SETUP))
check('a bad setup is refused', await throws(() => S.createUpdate(db, r.id, {phaseId: ph[1].id, blocks: [{id: 'a', type: 'bogus'}]}, now)))

await S.editUpdate(db, u1.id, {blocks_json: JSON.stringify(MINE)})
check('editUpdate stores blocks', JSON.stringify(parseBlocks((await S.getUpdate(db, u1.id)).blocks_json)) === JSON.stringify(MINE))
check('editUpdate refuses bad blocks', await throws(() => S.editUpdate(db, u1.id, {blocks_json: '{}'})))
check('editUpdate refuses wording a block cannot reword', await throws(() => S.editUpdate(db, u1.id, {blocks_json: '[{"id":"a","type":"next","words":{"yes":"x"}}]'})))

// the client sees a published update's own blocks, never a draft's
const SECRET = [{id: 'a', type: 'cover'}, {id: 'n', type: 'note', heading: 'SECRET DRAFT NOTE', text: 'private'}]
await S.editUpdate(db, u2.id, {blocks_json: JSON.stringify(SECRET)})
await S.editUpdate(db, u1.id, {blocks_json: JSON.stringify([{id: 'x', type: 'cover'}, {id: 'y', type: 'questions', words: {yes: 'Yes, go ahead'}}])})
await S.publishUpdate(db, u1.id, now)
const view = roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active'), 'active')
const v1 = view.updates.find((u) => u.number === 1)
check('the view carries a published update’s blocks', v1.blocks?.[1]?.words?.yes === 'Yes, go ahead')
check('a draft’s blocks never reach the client', !JSON.stringify(view).includes('SECRET DRAFT NOTE') && !view.updates.some((u) => u.number === 2))
await S.updateRoom(db, r.id, {order_json: '[{"id":"z","type":"cover"}]'})
const view2 = roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active'), 'active')
check('editing the room order does not change a published update', JSON.stringify(view2.updates.find((u) => u.number === 1).blocks) === JSON.stringify(v1.blocks))
await S.editUpdate(db, u3.id, {blocks_json: ''})
check('an update with no blocks reads as null (the old dealing)', roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active'), 'active').updates.every((u) => u.blocks === null || Array.isArray(u.blocks)))

// templates: order, setups, suggestions
await S.putTemplateOrder(db, 'Brand identity', JSON.stringify(MINE))
const r2 = await S.createRoom(db, {slug: 'second-co', company: 'Second Co', templateName: 'Brand identity', status: 'active'}, now)
check('a new room copies the template order', JSON.stringify(parseBlocks(r2.order_json)) === JSON.stringify(MINE))
const SETUPS = [{id: 's1', name: 'Quick round', blocks: [{id: 'a', type: 'cover'}, {id: 'b', type: 'next'}]}]
await S.putTemplateSetups(db, 'Brand identity', SETUPS)
check('setups round-trip', JSON.stringify(await S.getTemplateSetups(db, 'Brand identity')) === JSON.stringify(SETUPS))
check('setups with a bad block are refused', await throws(() => S.putTemplateSetups(db, 'Brand identity', [{id: 's', name: 'x', blocks: [{id: 'a', type: 'bogus'}]}])))
check('setups without a name are refused', await throws(() => S.putTemplateSetups(db, 'Brand identity', [{id: 's', name: ' ', blocks: []}])))
await S.putTemplateSuggestions(db, 'Brand identity', {yes: ['Yep']})
check('suggestions round-trip', (await S.getTemplateSuggestions(db, 'Brand identity')).yes[0] === 'Yep')
check('suggestions for an unknown key are refused', await throws(() => S.putTemplateSuggestions(db, 'Brand identity', {bogus: ['x']})))
check('an unknown template is refused', await throws(() => S.putTemplateSetups(db, 'Nope', [])))

// phases: remove
const added = await S.addPhase(db, r.id, 'Extra step')
await S.removePhase(db, added.id)
check('an unused phase can be removed', !(await S.listPhases(db, r.id)).some((p) => p.id === added.id))
check('positions close up after a removal', (await S.listPhases(db, r.id)).map((p) => p.position).join() === '0,1,2,3,4,5,6')
check('a phase an update uses cannot be removed', await throws(() => S.removePhase(db, ph[1].id)))
const cur = (await S.listPhases(db, r.id)).find((p) => p.status === 'current')
check('the current phase cannot be removed', await throws(() => S.removePhase(db, cur.id)))
const used = await S.addPhase(db, r.id, 'Holds an item')
await S.addItem(db, r.id, {phaseId: used.id, kind: 'file', originalKey: 'o', clientKey: 'c', caption: 'f'}, now)
check('a phase that holds items cannot be removed', await throws(() => S.removePhase(db, used.id)))

// an update started from a setup with hand pages (3b)
{
  const SB = [{id: 'a', type: 'cover'}, {id: 'w', type: 'words'}, {id: 'n', type: 'next'}]
  const HAND = {h1: {after: 'w', boxes: [{block: 'n', x: 0, y: 0, w: 18, h: 8}]}}
  const u4 = await S.createUpdate(db, r.id, {phaseId: ph[1].id, blocks: SB, hand: HAND}, now)
  const l4 = JSON.parse(u4.layout_json)
  check('the new update has the hand page in its layout', JSON.stringify(l4.hand) === JSON.stringify(HAND), u4.layout_json)
  check('and the layout is a whole one', Number.isInteger(l4.seed) && Number.isInteger(l4.phoneSeed) && Array.isArray(l4.locks))
  const u5 = await S.createUpdate(db, r.id, {phaseId: ph[1].id, blocks: SB}, now)
  check('an update with no hand has no layout', !u5.layout_json || u5.layout_json === '{}')
  check('a bad hand is refused', await throws(() => S.createUpdate(db, r.id, {phaseId: ph[1].id, blocks: SB, hand: {zz: 1}}, now)))
}
// A group of pictures (28 Dec) belongs to its update: the next update starts without it, and a room's own order never carries picture ids
const g = await S.createRoom(db, {slug: 'group-co', company: 'Group Co', templateName: 'Brand identity', status: 'active'}, now)
const gp = await S.listPhases(db, g.id)
const g1 = await S.createUpdate(db, g.id, {phaseId: gp[1].id, blocks: [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'set'}, {id: 'b3', type: 'pictures', items: [7, 8], look: 'mosaic'}]}, now)
check('a group of pictures is saved on its update', parseBlocks(g1.blocks_json)[2].items.join() === '7,8')
const g2 = await S.createUpdate(db, g.id, {phaseId: gp[1].id}, now)
check('the next update starts without it', !parseBlocks(g2.blocks_json).some((b) => b.type === 'pictures') && parseBlocks(g2.blocks_json).length > 0, g2.blocks_json)
await S.updateRoom(db, g.id, {order_json: g1.blocks_json})
const g3 = await S.createUpdate(db, g.id, {phaseId: gp[1].id}, now)
check('nor when the room’s own order was saved from one with a group', parseBlocks(g3.blocks_json).map((b) => b.type).join() === 'cover,set', g3.blocks_json)
done()
