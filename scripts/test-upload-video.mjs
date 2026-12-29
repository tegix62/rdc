/*
  Who may put a file in the video store (functions/api/upload-video.ts): a
  person signed in to the Sanity project, or, until the Studio has switched,
  the old upload password. Sanity is stood in for; nothing leaves this machine.
*/
import {pathToFileURL} from 'node:url'
import {buildTo} from './lib/bundle.mjs'
import {checker} from './lib/check.mjs'

const {check, done} = checker()
const {onRequestPost, onRequestOptions} = await import(
  pathToFileURL(await buildTo('upload-video', 'upload-video.mjs', {entryPoints: ['functions/api/upload-video.ts']})).href
)

/* who Sanity says each token is */
const PEOPLE = {
  admin: [200, {id: 'p1', roles: [{name: 'administrator'}]}],
  viewer: [200, {id: 'p2', roles: [{name: 'viewer'}]}],
  stranger: [200, {}],
  expired: [401, {message: 'Session not found'}],
}
const asked = []
globalThis.fetch = async (url, init) => {
  asked.push(String(url))
  const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '')
  if (token === 'down') throw new Error('no network')
  const [status, body] = PEOPLE[token] ?? [401, {}]
  return new Response(JSON.stringify(body), {status})
}

async function send(headers, env = {}) {
  const stored = []
  const form = new FormData()
  form.append('file', new File(['x'], 'My Clip.mp4', {type: 'video/mp4'}))
  const res = await onRequestPost({
    request: new Request('https://rumeaudesign.co/api/upload-video', {method: 'POST', headers, body: form}),
    env: {UPLOAD_TOKEN: 'old-password', VIDEO_PUBLIC_URL: 'https://video.example', VIDEO_BUCKET: {put: async (key) => stored.push(key)}, ...env},
  })
  return {status: res.status, body: await res.json(), stored}
}
const signedIn = (t) => ({Authorization: `Bearer ${t}`})

let r = await send(signedIn('admin'))
check('a signed-in member uploads, with no password', r.status === 200 && r.stored.length === 1 && r.body.url.startsWith('https://video.example/v/my-clip-'), JSON.stringify(r.body))
check('the sign-in is checked with this project', asked.at(-1) === 'https://8337vjtf.api.sanity.io/v2021-06-07/users/me', asked.at(-1))
r = await send({'X-Upload-Token': 'old-password'})
check('the old password still uploads, until the Studio has switched', r.status === 200 && r.stored.length === 1)

for (const [name, headers, env] of [
  ['nothing at all', {}],
  ['a wrong password', {'X-Upload-Token': 'guess'}],
  ['a made-up sign-in', signedIn('guess')],
  ['an expired sign-in', signedIn('expired')],
  ['someone who is not in the project', signedIn('stranger')],
  ['a viewer, who may not change anything', signedIn('viewer')],
  ['Sanity out of reach', signedIn('down')],
  ['no password set and none sent', {}, {UPLOAD_TOKEN: undefined}],
]) {
  r = await send(headers, env)
  check(`refused, and nothing stored: ${name}`, r.status === 401 && !r.stored.length, `${r.status} ${r.stored}`)
}

const pre = await onRequestOptions({request: new Request('https://rumeaudesign.co/api/upload-video', {method: 'OPTIONS', headers: {Origin: 'https://rumeau-design-co.sanity.studio'}}), env: {}})
check('the Studio may send its sign-in from its own address', /\bAuthorization\b/.test(pre.headers.get('Access-Control-Allow-Headers')))

done()
