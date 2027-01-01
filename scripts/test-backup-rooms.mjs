/*
  The Rooms backup copies every file (over more than one page of the list) and puts each back under its own name and type;
  and the weekly workflow never uploads a copy that is not locked with the password.
  Usage: node scripts/test-backup-rooms.mjs
*/
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {restore, save} from './backup-rooms.mjs'
import {checker} from './lib/check.mjs'

const {check, done, throws} = checker()
const bucket = {'1/o-a b.png': 'one', '1/c-b.jpg': 'twotwo', '2/final.pdf': 'three'}
const answer = (body) => new Response(typeof body === 'string' ? body : JSON.stringify(body))
const fetch = async (url) => {
  const u = new URL(url)
  const key = u.pathname.split('/objects/')[1]
  if (key) return answer(bucket[decodeURIComponent(key)])
  const keys = Object.keys(bucket)
  const page = u.searchParams.get('cursor') ? keys.slice(2) : keys.slice(0, 2)
  return answer({success: true, result: page.map((k) => ({key: k, size: bucket[k].length, http_metadata: {contentType: 'x/y'}})), result_info: u.searchParams.get('cursor') ? {is_truncated: false} : {cursor: 'next', is_truncated: true}})
}
const folder = await mkdtemp(path.join(os.tmpdir(), 'rooms-backup-'))
const got = await save(folder, {account: 'a', token: 't', fetch})
check('both pages of the list are saved', got.files === 3 && got.bytes === 14, JSON.stringify(got))
check('a file holds what was in the bucket', (await readFile(path.join(folder, 'files/1/c-b.jpg'), 'utf8')) === 'twotwo')
const puts = []
await restore(folder, (args) => puts.push(args))
check('each goes back under its name and type', puts.length === 3 && puts[0][3] === 'rdc-rooms/1/o-a b.png' && puts[0].includes('--content-type=x/y'))
check('a refused request stops the copy', await throws(() => save(folder, {account: 'a', token: 't', fetch: async () => new Response('no', {status: 403})})))
check('a file name that climbs out of the folder is refused', await throws(() => save(folder, {account: 'a', token: 't', fetch: async () => answer({success: true, result: [{key: '../../x'}]})})))
await rm(folder, {recursive: true, force: true})

const wf = readFileSync(new URL('../.github/workflows/backup-rooms.yml', import.meta.url), 'utf8')
const uploads = [...wf.matchAll(/^\s+path: (.*)$/gm)].map((m) => m[1])
check('only the locked copy is uploaded', uploads.length === 1 && uploads[0].endsWith('.gpg'), uploads.join())
check('no password, no backup', wf.includes('BACKUP_PASSPHRASE') && /-ge 20/.test(wf))
done()
