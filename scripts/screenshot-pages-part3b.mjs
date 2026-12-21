/*
  Part 3b: the bar, a plus open, and the deals strip with the tidy rows first, at 1440x900, on a made-up case study
  with a stubbed Sanity (pictures are flat fills). Writes part3b-*.png beside the mockups.
  Usage: node scripts/screenshot-pages-part3b.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'docs/superpowers/specs/pages-builder')
const outdir = path.join(root, 'node_modules', '.cache', 'pages-tool-shot3b')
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
const browser = await chromium.launch()
const FILLS = ['#002885', '#1a1a1a', '#c3cde8', '#8fa5e6']
const asset = (n, w, h) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}-${w}x${h}-jpg`}})
const pic = (k, w, h) => ({_type: 'mediaImage', _key: k, image: asset(k, w, h)})
const words = (k, t) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text: t, marks: []}]})
const study = {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, orderRank: 'a', sections: [
  {_type: 'textSection', _key: 't1', heading: 'Chateau Seven', body: [words('a', 'Two or three paragraphs about the project sit here, set in one column on the baseline of the grid')]},
  {_type: 'mediaRowSection', _key: 'r1', items: [pic('p1', 800, 1000), pic('p2', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r2', items: [pic('p3', 1600, 900)]},
]}
const tool = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1})
await tool.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${FILLS[Number(/p(\d)/.exec(r.request().url())?.[1] ?? 0) % 4]}"/></svg>`}))
await tool.setContent(`<style>${fonts} body{margin:0}</style><body><div id=app style="height:900px"></div>`)
await tool.evaluate((a) => { window.__docs = {[a._id]: a}; window.__route = {docId: a._id} }, study)
await tool.addScriptTag({content: bundle})
await tool.waitForSelector('[data-row="r2"]'); await tool.waitForTimeout(800)
const shot = (name) => tool.screenshot({path: path.join(dir, `part3b-${name}-1440x900.png`)})
await shot('bar')
const r1 = await tool.locator('[data-row="r1"] [data-item]').first().boundingBox()
await tool.mouse.move(r1.x + 40, r1.y - 24); await tool.mouse.click(r1.x + 40, r1.y - 24); await tool.waitForTimeout(300)
await shot('plus')
await tool.keyboard.press('Escape')
await tool.locator('[data-shuffle]').click(); await tool.waitForTimeout(400)
await tool.locator('[data-shuffle]').click(); await tool.waitForTimeout(600)
await shot('deals')
await browser.close()
console.log('done')
