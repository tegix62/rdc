/*
  The Are.na board: numbers in the order blocks were added, never moved or
  reused; the last good copy survives an Are.na outage.
  Usage: node scripts/test-rooms-arena.mjs
*/
import {fakeD1, memBucket, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {channelSlug, syncArena, listBoard, setAnchors} from '../src/lib/rooms/arena.ts'
const {check, throws, done} = checker()
const db = fakeD1()
const bucket = memBucket()
let t = 0
const at = () => new Date(Date.UTC(2026, 11, 3, 10, (t += 11))).toISOString()
const room0 = await S.createRoom(db, {slug: 'hm-co', company: 'HM', templateName: 'Brand identity', status: 'active'}, at())
await S.updateRoom(db, room0.id, {arena_channel: 'https://www.are.na/chris-r/halfmoon-refs'})
const room = async () => S.getRoom(db, room0.id)

const block = (id, connected) => ({id, class: 'Image', title: `b${id}`, connected_at: connected, image: {display: {url: `https://img.are.na/${id}.jpg`}}, source: {url: `https://src/${id}`}})
let channel = {status: 'private', contents: [block(30, '2026-01-03'), block(10, '2026-01-01'), block(20, '2026-01-02'), {id: 99, class: 'Text', connected_at: '2026-01-04'}]}
let apiDown = 0
const fetch = async (url, init) => {
  const u = String(url)
  if (u.startsWith('https://img.are.na/')) return new Response('IMG' + u, {headers: {'content-type': 'image/jpeg'}})
  if (apiDown) return new Response('down', {status: apiDown})
  if (init?.headers?.Authorization !== 'Bearer tok') return new Response('no', {status: 401})
  if (u.includes('/contents')) return Response.json({contents: channel.contents, length: channel.contents.length})
  return Response.json({status: channel.status, slug: 'halfmoon-refs'})
}
const deps = () => ({db, bucket, fetch, token: 'tok', now: at()})

check('channelSlug from URL', channelSlug('https://www.are.na/chris-r/halfmoon-refs') === 'halfmoon-refs')
check('channelSlug bare', channelSlug('halfmoon-refs') === 'halfmoon-refs')
check('channelSlug junk', channelSlug('https://example.com/') === null)
check('first sync', (await syncArena(deps(), await room())) === 'synced')
let board = await listBoard(db, room0.id)
check('numbers 1..n by connected_at, images only', board.map((b) => `${b.number}:${b.block_id}`).join() === '1:10,2:20,3:30')
check('images cached in the private bucket', bucket.store.has(`arena/${room0.id}/10`))
check('private channel -> arena_public 0', (await room()).arena_public === 0)
check('second sync within 10 minutes skipped', (await syncArena({...deps(), now: (await room()).arena_refreshed_at}, await room())) === 'skipped')
channel.contents = [...channel.contents, block(40, '2026-01-05')]
await syncArena(deps(), await room())
board = await listBoard(db, room0.id)
check('new block gets n+1, others unchanged', board.map((b) => `${b.number}:${b.block_id}`).join() === '1:10,2:20,3:30,4:40')
channel.contents = channel.contents.filter((b) => b.id !== 20)
channel.contents.push(block(50, '2026-01-06'))
await syncArena(deps(), await room())
board = await listBoard(db, room0.id)
check('removed block retired, its number not reused', board.map((b) => b.number).join() === '1,3,4,5')
const saved = channel.contents
channel.contents = []
check('200 with no images after a good sync -> failed', (await syncArena(deps(), await room())) === 'failed')
check('board and anchors kept', (await listBoard(db, room0.id)).length === 4)
channel.contents = saved
apiDown = 500
check('API 500 -> failed', (await syncArena(deps(), await room())) === 'failed')
check('board survives the outage', (await listBoard(db, room0.id)).length === 4)
apiDown = 0
const fresh = await S.createRoom(db, {slug: 'fresh-co', company: 'F', templateName: 'Brand identity', status: 'active'}, at())
await S.updateRoom(db, fresh.id, {arena_channel: 'halfmoon-refs'})
check('never-synced room with bad token -> failed, empty board', (await syncArena({...deps(), token: 'wrong'}, await S.getRoom(db, fresh.id))) === 'failed' && (await listBoard(db, fresh.id)).length === 0)
await setAnchors(db, room0.id, ['40', '30'])
board = await listBoard(db, room0.id)
check('anchors listed first, in number order', board.slice(0, 2).map((b) => b.number).join() === '3,4' && board[0].anchor === 1)
check('fourth anchor refused', await throws(() => setAnchors(db, room0.id, ['10', '30', '40', '50'])))
channel.status = 'public'
await syncArena(deps(), await room())
check('public channel -> arena_public 1', (await room()).arena_public === 1)
done()
