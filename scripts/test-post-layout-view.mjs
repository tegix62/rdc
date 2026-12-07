/*
  The Layout view on a blog post (studio/components/PostLayoutView.tsx):
  mount it in a browser with a stubbed Sanity, give it a post and a layout, and
  check that it places the post the way the page does (postCells), scales with
  the pane, follows the draft, and writes nothing in the read-only stage.

  Usage: node scripts/test-post-layout-view.mjs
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
const outdir = path.join(root, 'node_modules', '.cache', 'post-layout-view')
await mkdir(outdir, {recursive: true})

/* The page's own placement, in Node, for comparison */
await build({
  stdin: {contents: `export * from '${root}/src/lib/layout/lattices.ts'; export * from '${root}/src/lib/layout/deal.ts'; export * from '${root}/src/lib/layout/postFlow.ts'; export * from '${root}/src/lib/layout/spec.ts';`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const L = await import(path.join(outdir, 'core.mjs'))

const layout = L.deal({
  lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
  measure: {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2},
})
const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const img = (key, id) => ({_type: 'image', _key: key, asset: {_type: 'reference', _ref: `image-${id}-800x600-jpg`}})
const SENTENCE = 'Zebra quartz nobody planned the smudged edition'
const body = [
  blk('h1', 'A heading for the first box', 'h2'),
  blk('p1', `${SENTENCE}, it came from a roller that was never cleaned properly.`),
  blk('p2', 'Typographically it is a mess: the counters fill in, the hairlines vanish, and the italic loses its rhythm entirely.'),
  img('i1', 'aaa111'), img('i2', 'bbb222'), img('i3', 'ccc333'),
  blk('p3', 'But the misregistration gives every copy a different temperament, and collectors noticed before the designers did.'),
  blk('p4', 'A fourth paragraph so that two text boxes both have something to show on the page.'),
  blk('p5', 'A fifth paragraph, still ordinary, to give the second box some weight of its own.'),
  blk('p6', 'A sixth paragraph that closes the run of words.'),
]
const spec = L.serializeLayout(layout)
const expected = L.postCells(layout, body)

const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: `const client = {config: () => ({projectId: 'p', dataset: 'd'}), fetch: async () => (window.__alpha ?? [])}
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
window.__render = (props) => root.render(createElement(PostLayoutView, props))`,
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
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
await page.route(/cdn\.sanity\.io/, (r) => r.abort())
await page.setContent('<body style="margin:0"><div id=app style="width:1100px"></div>')
await page.addScriptTag({content: bundle})
const render = (displayed) => page.evaluate((d) => window.__render({documentId: 'post1', document: {displayed: d}}), displayed)
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const cellInfo = () => page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => ({style: c.getAttribute('data-style'), text: c.textContent})))

/* no layout: one line, no grid */
await render({_id: 'drafts.post1', body})
await frame()
check('a post with no layout says to put one on it', /Put a layout on this post/.test(await page.locator('#app').innerText()))
check('and draws no cells', (await page.locator('[data-cell]').count()) === 0)

/* a layout */
await render({_id: 'drafts.post1', body, layoutSpec: spec})
await frame()
let info = await cellInfo()
check('the view has the page\'s cells', info.length === expected.cells.length && info.length > 0, `${info.length} vs ${expected.cells.length}`)
check('each cell sits where the page puts it', info.every((c, i) => c.style === expected.cells[i].style))
check('text boxes show the real words, once', info.filter((c) => c.text.includes(SENTENCE)).length === 1)
const restCount = await page.locator('[data-rest] [data-piece]').count()
check('pieces past the last box are listed below, as on the page', restCount === expected.rest.length, `${restCount} vs ${expected.rest.length}`)

/* scaling */
const sizeAt = async (w) => {
  await page.evaluate((w) => { document.getElementById('app').style.width = w + 'px' }, w)
  await frame(); await frame()
  return page.evaluate(() => {
    const t = [...document.querySelectorAll('[data-cell]')].find((c) => c.querySelector('p'))
    return {font: parseFloat(getComputedStyle(t.querySelector('p')).fontSize), cells: [...document.querySelectorAll('[data-cell]')].map((c) => c.getAttribute('data-style'))}
  })
}
const a = await sizeAt(1104), b = await sizeAt(700), c = await sizeAt(1100)
check('at the page\'s width the text is 18px', Math.abs(a.font - 18) < 0.5, `${a.font}`)
check('the text scales with the pane', Math.abs(b.font - (18 * 700) / 1104) < 0.5, `${b.font}`)
check('placement does not depend on the pane\'s width', JSON.stringify(a.cells) === JSON.stringify(b.cells) && JSON.stringify(a.cells) === JSON.stringify(c.cells))

/* following the draft */
await page.evaluate(() => { window.__placements = 0 })
const longer = [...body, blk('p7', 'ADDED paragraph about the late arrival of the proofs.')]
await page.evaluate(([b, l, sp]) => { for (let i = 0; i < 5; i++) window.__render({documentId: 'post1', document: {displayed: {_id: 'drafts.post1', body: i === 4 ? l : b, layoutSpec: sp}}}) }, [body, longer, spec])
await frame()
check('an edited draft shows up', (await cellInfo()).some((x) => x.text.includes('ADDED') ) || (await page.locator('[data-rest]').innerText()).includes('ADDED'))
const placements = await page.evaluate(() => window.__placements)
check('placement runs at most once per frame while the draft changes', placements <= 2, `${placements} runs for 5 renders in one frame`)

/* the read-only stage writes nothing */
check('no patch is executed', !(await page.evaluate(() => (window.__patches ?? []).length)))
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))

await browser.close()
if (failures) { console.log(`${failures} failed`); process.exit(1) }
console.log('all passed')
