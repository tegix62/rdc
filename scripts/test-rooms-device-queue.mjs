/*
  The upload queue kept on the device (plan 2026-12-17-rooms-upload-screens-slice-6, task 1).
  IndexedDB is not available on file: or about:blank, so the bundle is served from a fake http origin.
  Usage: node scripts/test-rooms-device-queue.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {build} from 'esbuild'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const out = await build({entryPoints: [path.join(root, 'studio/tools/rooms/deviceQueue.ts')], bundle: true, format: 'iife', globalName: 'Q', write: false, logLevel: 'error'})
const js = out.outputFiles[0].text
const browser = await chromium.launch()
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('https://queue.test/**', (r) => r.fulfill({contentType: 'text/html', body: '<!doctype html><title>q</title>'}))
await page.goto('https://queue.test/')
await page.addScriptTag({content: js})
const r = await page.evaluate(async () => {
  const s = Q.idbStore()
  const rec = {id: Q.newBatchId(), roomId: 7, phaseId: 3, kind: 'sketch', label: 'x', createdAt: 1, reserved: {a: 5}, files: [{key: 'a', name: 'a.png', size: 3, type: 'image/png', blob: new Blob(['abc'])}, {key: 'b', name: 'b.png', size: 2, type: 'image/png', blob: new Blob(['de'])}]}
  await s.put(rec)
  const all = await s.all()
  const text = await all[0].files[0].blob.text()
  await s.remove(rec.id)
  const none = (await s.all()).length
  const safe = await Q.safeStore()
  return {n: all.length, text, reserved: all[0].reserved.a, none, durable: safe.durable}
})
check('a record with blobs round-trips', r.n === 1 && r.text === 'abc' && r.reserved === 5)
check('remove empties it', r.none === 0)
check('safeStore is durable where IndexedDB works', r.durable === true)
const fallback = await browser.newPage()
await fallback.goto('about:blank')
await fallback.addScriptTag({content: js})
const f = await fallback.evaluate(async () => { const s = await Q.safeStore(); await s.store.put({id: 'm', roomId: 1, phaseId: 1, kind: 'sketch', label: '', createdAt: 0, reserved: {}, files: []}); return {durable: s.durable, n: (await s.store.all()).length} })
check('where IndexedDB cannot open it falls back to memory and still works', f.durable === false && f.n === 1, JSON.stringify(f))
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
