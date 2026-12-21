/*
  Part 2b: Pages on a blog post, at normal zoom, beside the same post on the built site (dist directory given as DIST, served on SITE).
  Renders the tool on a Chateau-like case study with a stubbed Sanity (pictures are flat fills, as in the mockup),
  and renders the mockup the way its own script fills it (its renderVals), both at 1440x852: the window under the
  Studio top bar. Writes tool-1440x900.png, r4-01-1440x900.png and a side-by-side into the same folder.
  Reads the two posts from the dataset (read-only). Usage: SITE=http://localhost:8110 node scripts/screenshot-pages-part2b.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'docs/superpowers/specs/pages-builder')
const outdir = path.join(root, 'node_modules', '.cache', 'pages-tool-shot3')
await mkdir(outdir, {recursive: true})

const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/structure$/}, () => ({path: 'structure', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/router$/}, () => ({path: 'router', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, (a) => a.path === 'structure' ? ({
      contents: `export const usePaneRouter = () => ({params: {}, setParams: () => {}})`, loader: 'js',
    }) : a.path === 'router' ? ({
      contents: `export const route = {create: (p) => ({path: p})}
export const useRouter = () => ({state: window.__route ?? {}, navigate: (s) => { window.__route = s; window.__rerender?.() }, navigateIntent: (name, params) => { (window.__intents ||= []).push([name, params]) }})`, loader: 'js',
    }) : ({
      contents: `
const docs = () => (window.__docs ||= {})
const clone = (o) => JSON.parse(JSON.stringify(o))
const client = {
  config: () => ({projectId: '8337vjtf', dataset: 'production'}),
  fetch: async (q, params) => {
    if (/_id in \\[\\$d, \\$p\\]/.test(q)) return [docs()[params.d], docs()[params.p]].filter(Boolean).map(clone)
    if (/_type == "page"/.test(q)) return Object.values(docs()).map((d) => ({_id: d._id, _type: d._type, title: d.title, slug: d.slug?.current, orderRank: d.orderRank}))
    return []
  },
  listen: () => ({subscribe: () => ({unsubscribe() {}})}),
  assets: {upload: async (kind, file) => { (window.__uploads ||= []).push([kind, file.name]); return {_id: 'image-new123-800x1000-jpg'} }},
  transaction: () => {
    const ops = []
    const t = {
      createIfNotExists: (d) => { ops.push(['create', d._id]); if (!docs()[d._id]) docs()[d._id] = clone(d); return t },
      patch: (id, fn) => { const p = {set: (o) => { Object.assign(docs()[id], clone(o)); ops.push(['set', Object.keys(o)]); return p }, unset: (ks) => { ks.forEach((k) => delete docs()[id][k]); ops.push(['unset', ks]); return p }}; fn(p); return t },
      publish: () => t,
      commit: async () => { (window.__tx ||= []).push(ops); return {} },
    }
    return t
  },
}
export const useClient = () => client
export const useDocumentOperation = (id, type) => ({patch: {disabled: false, execute: () => {}}, publish: {disabled: false, execute: () => { (window.__publishes ||= []).push([id, type]) }}})`,
      loader: 'js',
    }))
  },
}
const outfile = path.join(outdir, 'tool.js')
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {pagesTool} from '${root}/studio/tools/PagesTool.tsx'
const root = createRoot(document.getElementById('app'))
window.__rerender = () => root.render(createElement(pagesTool.component, {tool: pagesTool}))
window.__rerender()`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const b64 = async (f) => `data:font/woff2;base64,${(await readFile(path.join(root, 'node_modules', f))).toString('base64')}`
const G4 = await b64('@fontsource/gothic-a1/files/gothic-a1-latin-400-normal.woff2')
const G7 = await b64('@fontsource/gothic-a1/files/gothic-a1-latin-700-normal.woff2')
const IT = await b64('@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2')
const fonts = `@font-face{font-family:'Gothic A1';font-weight:400;src:url(${G4})}
@font-face{font-family:'Gothic A1';font-weight:700;src:url(${G7})}
@font-face{font-family:'Inter Tight';font-weight:100 900;src:url(${IT})}
@font-face{font-family:'Inter Tight Variable';font-weight:100 900;src:url(${IT})}`
const browser = await chromium.launch({args: ['--allow-file-access-from-files']})
const SITE = process.env.SITE ?? 'http://localhost:8110'
const q = (query) => JSON.parse(execFileSync('curl', ['-s', '-G', 'https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production', '--data-urlencode', `query=${query}`], {maxBuffer: 1 << 26}).toString()).result
const plain = q('*[_type=="blogPost" && slug.current=="logo-design-worth-paying-for"][0]')
const laid = q('*[_type=="blogPost" && slug.current=="testpage"][0]')
delete plain.layoutSpec
const tool = await browser.newPage({viewport: {width: 1440, height: 852}, deviceScaleFactor: 1})
await tool.setContent(`<style>${fonts} body{margin:0}</style><body><div id=app style="height:852px"></div>`)
await tool.evaluate(([a, b]) => {
  window.__docs = {[a._id]: a, [b._id]: b}
  window.__route = {docId: a._id}
}, [plain, laid])
await tool.addScriptTag({content: bundle})
await tool.waitForSelector('[data-post] [data-cell]')
await tool.waitForTimeout(2500)
const shot = (n) => tool.screenshot({path: path.join(dir, n)})
await shot('post-nolayout-1440x900.png')
await tool.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, laid._id)
await tool.waitForTimeout(2500)
await shot('post-layout-1440x900.png')
await tool.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, plain._id)
await tool.waitForTimeout(1500)
await tool.locator('[data-deal-all]').click(); await tool.waitForTimeout(2500)
await shot('post-after-deal-1440x900.png')
await tool.locator('[data-cell]').nth(0).click({position: {x: 30, y: 30}})
await tool.locator('[data-cell]').nth(1).click({position: {x: 30, y: 30}, modifiers: ['Shift']})
await tool.locator('[data-shuffle]').click(); await tool.waitForTimeout(2500)
await shot('post-after-shuffle-1440x900.png')
await tool.locator('[data-add-zone]').scrollIntoViewIfNeeded()
await tool.locator('[data-add-zone]').click(); await tool.waitForTimeout(200)
await tool.locator('[data-choose="text"]').click(); await tool.waitForTimeout(1500)
const tc = tool.locator('[data-cell]').filter({has: tool.locator('p[data-key]')}).first()
await tc.click({position: {x: 30, y: 30}}); await tool.waitForTimeout(150)
await tc.locator('p[data-key]').first().click(); await tool.waitForTimeout(150)
await tool.keyboard.press('Home'); await tool.keyboard.type('Typed in Pages. '); await tool.waitForTimeout(200)
await tool.screenshot({path: path.join(dir, 'post-after-add-and-type-1440x900.png')})
/* the same posts on the built site */
const site = await browser.newPage({viewport: {width: 1440, height: 900}})
await site.goto(`${SITE}/blog/logo-design-worth-paying-for/`, {waitUntil: 'networkidle'}); await site.waitForTimeout(800)
await site.screenshot({path: path.join(dir, 'site-post-nolayout-1440x900.png')})
await site.goto(`${SITE}/blog/testpage/`, {waitUntil: 'networkidle'}); await site.waitForTimeout(800)
await site.screenshot({path: path.join(dir, 'site-post-layout-1440x900.png')})
const both = await browser.newPage({viewport: {width: 2900, height: 900}})
const img = async (f) => `data:image/png;base64,${(await readFile(path.join(dir, f))).toString('base64')}`
for (const [a, b, out, t] of [['post-nolayout-1440x900.png', 'site-post-nolayout-1440x900.png', 'side-by-side-post-nolayout.png', 'a post with no layout'], ['post-layout-1440x900.png', 'site-post-layout-1440x900.png', 'side-by-side-post-layout.png', 'the post that has a layout']]) {
  await both.setContent(`<body style="margin:0;background:#fff;display:flex;gap:20px;font:700 16px 'Inter Tight',sans-serif"><div>Pages: ${t}<br><img src="${await img(a)}"></div><div>Built site<br><img src="${await img(b)}"></div></body>`)
  await both.screenshot({path: path.join(dir, out), fullPage: true})
}
await browser.close()
console.log('done')
