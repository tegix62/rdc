/*
  The files of the client rooms (sketches, finals, mood board copies), copied out of their private bucket, and put back.
  The weekly workflow (.github/workflows/backup-rooms.yml) runs `save`; docs/rooms-backup.md says how to restore.
  Only counts and sizes are printed: this repository is public, and so are its logs.

    node scripts/backup-rooms.mjs save <folder>      needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
    node scripts/backup-rooms.mjs restore <folder>   uploads the folder's files with wrangler (signed in)
*/
import {execFileSync} from 'node:child_process'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

export const BUCKET = 'rdc-rooms'

/** Where a key's file goes in the folder; a key that would climb out of it is refused. */
export function fileFor(folder, key) {
  const file = path.resolve(folder, 'files', key)
  if (!file.startsWith(path.resolve(folder, 'files') + path.sep)) throw new Error('a file name in the bucket points outside the folder')
  return file
}

/** Every file in the bucket into <folder>/files, and their names and types into <folder>/files.json. */
export async function save(folder, {account, token, fetch = globalThis.fetch}) {
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${BUCKET}/objects`
  const ask = async (url) => {
    const res = await fetch(url, {headers: {authorization: `Bearer ${token}`}})
    if (!res.ok) throw new Error(`Cloudflare answered ${res.status}. Does the token have "Workers R2 Storage: Read"?`)
    return res
  }
  const list = []
  for (let cursor = ''; ; ) {
    const page = await (await ask(`${base}?per_page=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).json()
    if (!page.success) throw new Error('Cloudflare did not list the bucket')
    list.push(...page.result)
    cursor = page.result_info?.cursor
    if (!cursor || page.result_info.is_truncated === false) break
  }
  for (const {key, size} of list) {
    const file = fileFor(folder, key)
    const body = Buffer.from(await (await ask(`${base}/${encodeURIComponent(key)}`)).arrayBuffer())
    if (size != null && body.length !== Number(size)) throw new Error(`a file came back ${body.length} bytes of ${size}`)
    await mkdir(path.dirname(file), {recursive: true})
    await writeFile(file, body)
  }
  await mkdir(folder, {recursive: true})
  const kept = list.map((o) => ({key: o.key, type: o.http_metadata?.contentType}))
  await writeFile(path.join(folder, 'files.json'), JSON.stringify(kept, null, 1))
  return {files: list.length, bytes: list.reduce((n, o) => n + Number(o.size ?? 0), 0)}
}

/** Puts every saved file back under its own name. */
export async function restore(folder, run = (args) => execFileSync('npx', ['wrangler@3', ...args], {stdio: 'inherit'})) {
  const kept = JSON.parse(await readFile(path.join(folder, 'files.json'), 'utf8'))
  for (const {key, type} of kept) run(['r2', 'object', 'put', `${BUCKET}/${key}`, `--file=${fileFor(folder, key)}`, ...(type ? [`--content-type=${type}`] : [])])
  return kept.length
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [what, folder] = process.argv.slice(2)
  if (what === 'save' && folder) {
    const {CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token} = process.env
    if (!account || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are needed')
    const got = await save(folder, {account, token})
    console.log(`${got.files} files, ${(got.bytes / 1e6).toFixed(1)} MB`)
  } else if (what === 'restore' && folder) {
    console.log(`${await restore(folder)} files put back`)
  } else {
    console.error('usage: node scripts/backup-rooms.mjs save|restore <folder>')
    process.exit(1)
  }
}
