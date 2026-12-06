/*
  Smoke test for the Layouts tool: mount it in a browser with a stubbed
  Sanity client, deal, and check the wall, the working pane and Keep.

  Usage: node scripts/test-layouts-tool.mjs [screenshot.png]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const outdir = path.join(root, 'node_modules', '.cache', 'layouts-tool')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'tool.js')
const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: 'const c = ({create: async (d) => { (window.__created ||= []).push(d); return {...d, _id: "doc" + window.__created.length} }, delete: async () => {}, fetch: async () => (window.__stored ?? [])}); export const useClient = () => c',
      loader: 'js',
    }))
  },
}
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {layoutsTool} from './studio/tools/LayoutsTool.tsx'; createRoot(document.getElementById('app')).render(createElement(layoutsTool.component))`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 900}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.setContent('<body style="margin:0"><div id=app></div>')
await page.evaluate(() => { window.__stored = [{_id: 'old1', spec: JSON.stringify({v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 0, image: 1, video: 0, sketches: 0}, boxes: [{kind: 'image', x: 0, y: 10, w: 18, h: 18, layer: 0, cols: 2}], headerUnits: 10, heightUnits: 68, unplaced: {}})}, {_id: 'bad', spec: 'nope'}] })
await page.addScriptTag({content: bundle})
await page.waitForTimeout(200)
check('saved layouts load into the Kept strip, a bad one skipped', (await page.locator('[data-box]').count()) === 1)
await page.getByRole('button', {name: 'Deal', exact: true}).click()
await page.waitForTimeout(300)
const thumbs = await page.locator('[data-box]').count()
check('dealing draws a wall and the working pane', thumbs > 12, `${thumbs} boxes on screen`)
await page.getByRole('button', {name: 'Mirror', exact: true}).click()
await page.getByRole('button', {name: 'Keep', exact: true}).click()
await page.waitForTimeout(200)
const created = await page.evaluate(() => window.__created ?? [])
check('Keep saves one layout document with a spec and no assets', created.length === 1 && JSON.parse(created[0].spec).mirror === true && created[0]._type === 'layout' && !/image-|cdn\.sanity/.test(created[0].spec))
await page.getByRole('button', {name: 'Six', exact: true}).click()
check('picking a lattice clears the wall', (await page.getByText('Count the pieces, then Deal.').count()) === 1)
check('no console errors', errors.length === 0, errors.join(' | ').slice(0, 300))
const shotPath = process.argv[2]
if (shotPath) { await page.getByRole('button', {name: 'Deal', exact: true}).click(); await page.waitForTimeout(300); await page.screenshot({path: shotPath, fullPage: true}) }
await browser.close()
if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
