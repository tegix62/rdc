/*
  The Layout view on a case study and a page (studio/components/PostLayoutView.tsx, the same component as for posts):
  mounted in a browser with a stubbed Sanity. A page with content and no layout opens on a dealt preview that is not
  saved; Use this layout saves it; Lines shows the grid's columns; Phone shows the stack and Move up and Move down
  change the order of the page's blocks; Back to the page builder's layout clears it. Nothing is written by looking.

  Usage: node scripts/test-layout-view-pages.mjs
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
const outdir = path.join(root, 'node_modules', '.cache', 'layout-view-pages')
await mkdir(outdir, {recursive: true})

const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/structure$/}, () => ({path: 'structure', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, (a) => a.path === 'structure' ? ({
      contents: `export const usePaneRouter = () => ({params: window.__params ?? {id: 'post1', view: 'layout'}, setParams: (p) => { window.__params = p }})`,
      loader: 'js',
    }) : ({
      contents: `const client = {config: () => ({projectId: 'p', dataset: 'd'}), fetch: async (q) => (/_type == "layout"/.test(q) ? (window.__kept ?? []) : /latticeDef/.test(q) ? (window.__latticeDefs ?? []) : (window.__alpha ?? []))}
export const useClient = () => client
export const useDocumentOperation = (id, type) => { (window.__opFor ||= []).push([id, type]); return {patch: {disabled: false, execute: (ops) => { (window.__patches ||= []).push(ops) }}} }`,
      loader: 'js',
    }))
  },
}
const outfile = path.join(outdir, 'view.js')
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {PostLayoutView} from '${root}/studio/components/PostLayoutView.tsx'
const root = createRoot(document.getElementById('app'))
window.__unmount = () => root.render(null)
window.__render = (props) => root.render(createElement(PostLayoutView, props))`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const words = (n) => Array.from({length: n}, (_, i) => `Word${i}`).join(' ')
const sections = [
  {_type: 'textSection', _key: 'sa', heading: 'The brief', body: [blk('p1', words(60)), blk('p2', words(60))]},
  {_type: 'mediaRowSection', _key: 'r1', items: [{_type: 'mediaImage', _key: 'm1', image: {_type: 'image', asset: {_type: 'reference', _ref: 'image-aaa111-800x600-jpg'}}}]},
  {_type: 'mediaRowSection', _key: 'r2', items: [{_type: 'mediaImage', _key: 'm2', image: {_type: 'image', asset: {_type: 'reference', _ref: 'image-bbb222-800x600-jpg'}}}]},
  {_type: 'textSection', _key: 'sb', body: [blk('p3', words(80))]},
]
const patches = () => page.evaluate(() => window.__patches ?? [])
await mkdir(outdir, {recursive: true})

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 2600}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
await page.route(/cdn\.sanity\.io/, (r) => r.abort())
await page.setContent('<body style="margin:0"><div id=app style="width:1100px"></div>')
await page.addScriptTag({content: bundle})
const render = (displayed, type = 'caseStudy') => page.evaluate(([d, t]) => window.__render({documentId: 'cs1', schemaType: {name: t}, document: {displayed: d}}), [displayed, type])
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

/* looking writes nothing, and a page with content opens on a dealt preview */
await render({_id: 'drafts.cs1', title: 'A project', sections})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
await frame()
check('a case study with content opens on a dealt layout', (await page.locator('[data-cell]').count()) > 0)
check('it says it is not on the page yet', /Not on the page yet/.test(await page.locator('#app').innerText()))
check('the words are in it', /Word0/.test(await page.locator('#app').innerText()) && /The brief/.test(await page.locator('#app').innerText()))
check('the Deal panel and the picker are not there', (await page.locator('[data-deal], [data-picker]').count()) === 0)
check('nothing was written by looking', (await patches()).length === 0)
check('the grid choices are Gerstner, Six and Tufte', (await page.locator('[data-grid-pick]').allInnerTexts()).join() === 'Gerstner,Six,Tufte')

/* Shuffle on a preview stays a preview */
await page.locator('[data-shuffle]').click(); await frame()
check('Shuffle deals again and still writes nothing', (await patches()).length === 0 && (await page.locator('[data-cell]').count()) > 0)

/* Use this layout saves it */
await page.locator('[data-use-layout]').click(); await frame()
let ps = await patches()
check('Use this layout writes the layout, once', ps.length === 1 && typeof ps[0][0]?.set?.layoutSpec === 'string' && JSON.parse(ps[0][0].set.layoutSpec).boxes.length > 0)
check('and it holds boxes and counts, no pictures', !/image-|cdn\.sanity/.test(ps[0][0].set.layoutSpec))
const spec = ps[0][0].set.layoutSpec

/* with a layout saved: Lines shows columns, Shuffle saves a new deal, Back clears it */
await render({_id: 'drafts.cs1', title: 'A project', sections, layoutSpec: spec})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
check('a saved layout shows no "not on the page" note', !/Not on the page yet/.test(await page.locator('#app').innerText()))
await page.getByRole('button', {name: 'Lines', exact: true}).click(); await frame()
const cols = await page.locator('[data-columns] > div').count()
check('Lines draws the grid\'s columns', cols >= 7, `${cols} lines`)
check('and the baseline', await page.evaluate(() => /repeating-linear-gradient/.test(document.querySelector('[data-grid]').style.background)))
await page.getByRole('button', {name: 'Lines', exact: true}).click(); await frame()
const before = (await patches()).length
await page.locator('[data-shuffle]').click(); await frame()
ps = await patches()
check('Shuffle on a saved layout saves the new deal', ps.length === before + 1 && typeof ps[ps.length - 1][0]?.set?.layoutSpec === 'string')
page.once('dialog', (d) => d.accept())
await page.locator('[data-clear-layout]').click(); await frame()
ps = await patches()
check('Back to the page builder\'s layout clears layoutSpec', JSON.stringify(ps[ps.length - 1]) === JSON.stringify([{unset: ['layoutSpec']}]))

/* the phone's format */
await render({_id: 'drafts.cs1', title: 'A project', sections, layoutSpec: spec})
await page.locator('[data-format="phone"]').click(); await frame()
check('Phone shows the blocks stacked, in order', (await page.locator('[data-phone-row]').count()) === 4)
const n = (await patches()).length
await page.locator('[data-phone-row="1"]').click()
await page.locator('[data-move-down]').click(); await frame()
ps = await patches()
const moved = ps[ps.length - 1]?.[0]?.set?.sections
check('Move down swaps the block with the next in the page\'s order', ps.length === n + 1 && moved && moved.map((s) => s._key).join() === 'sa,r2,r1,sb')
await page.locator('[data-phone-row="0"]').click()
check('the first block cannot move up', await page.locator('[data-move-up]').isDisabled())
check('desktop is one click back', (await page.locator('[data-format="desktop"]').click(), await frame(), (await page.locator('[data-cell]').count()) > 0))

/* a page (the same view; Studio mounts a new view for each document) */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.pg1', title: 'About', sections}, 'page')
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
check('a page works the same way', (await page.locator('[data-use-layout]').count()) === 1)
const opFor = await page.evaluate(() => window.__opFor.map((x) => x[1]))
check('and writes to its own document type', opFor.includes('caseStudy') && opFor.includes('page'))

/* an empty page */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.pg2', title: 'Empty', sections: []}, 'page')
await frame()
check('a page with nothing on it says so', /Nothing on this page to lay out yet/.test(await page.locator('#app').innerText()))
check('no page errors', errors.length === 0, errors.join('; '))
await browser.close()
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
