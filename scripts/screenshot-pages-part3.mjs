/*
  Part 3: a case study with the pluses, a picked video with its settings in the bar, and a post while typing, at normal zoom.
  Renders the tool on a Chateau-like case study with a stubbed Sanity (pictures are flat fills, as in the mockup),
  and renders the mockup the way its own script fills it (its renderVals), both at 1440x852: the window under the
  Studio top bar. Writes tool-1440x900.png, r4-01-1440x900.png and a side-by-side into the same folder.
  Reads the two posts from the dataset (read-only). Usage: node scripts/screenshot-pages-part3.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'docs/superpowers/specs/pages-builder')
const outdir = path.join(root, 'node_modules', '.cache', 'pages-tool-shot4')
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
const q = (query) => JSON.parse(execFileSync('curl', ['-s', '-G', 'https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production', '--data-urlencode', `query=${query}`], {maxBuffer: 1 << 26}).toString()).result
const post = q('*[_type=="blogPost" && slug.current=="logo-design-worth-paying-for"][0]')
delete post.layoutSpec
const FILLS = ['#002885', '#1a1a1a', '#c3cde8', '#e6e6e6']
const asset = (n, w, h) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}-${w}x${h}-jpg`}})
const pic = (k, w, h) => ({_type: 'mediaImage', _key: k, image: asset(k, w, h)})
const words = (k, t) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text: t, marks: []}]})
const study = {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, orderRank: 'a', sections: [
  {_type: 'textSection', _key: 't1', heading: 'Chateau Seven', body: [words('a', 'Two or three paragraphs about the project sit here, set in one column on the baseline of the grid')]},
  {_type: 'mediaRowSection', _key: 'r1', items: [pic('p1', 800, 1000), pic('p2', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r2', items: [{_type: 'mediaVideo', _key: 'v1', url: 'https://youtu.be/abc', videoPlayback: 'poster', videoPosterBackground: 'black', videoPoster: asset('vp', 1600, 900)}]},
]}
const tool = await browser.newPage({viewport: {width: 1440, height: 852}, deviceScaleFactor: 1})
await tool.route(/cdn\.sanity\.io\/images\/8337vjtf\/production\/(p\d|vp)/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${FILLS[r.request().url().length % 4]}"/></svg>`}))
await tool.setContent(`<style>${fonts} body{margin:0}</style><body><div id=app style="height:852px"></div>`)
await tool.evaluate(([a, b]) => { window.__docs = {[a._id]: a, [b._id]: b}; window.__route = {docId: a._id} }, [study, post])
await tool.addScriptTag({content: bundle})
await tool.waitForSelector('[data-row="r2"]'); await tool.waitForTimeout(800)
await tool.screenshot({path: path.join(dir, 'part3-pluses-1440x900.png')})
await tool.locator('[data-row="r2"] [data-item]').click(); await tool.waitForTimeout(300)
await tool.evaluate(() => document.querySelector('[data-canvas]').scrollTo(0, 400)); await tool.waitForTimeout(200)
await tool.screenshot({path: path.join(dir, 'part3-video-settings-1440x900.png')})
await tool.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, post._id)
await tool.waitForSelector('[data-post] [data-cell]'); await tool.waitForTimeout(2000)
const tc = tool.locator('[data-cell]').filter({has: tool.locator('p[data-key]')}).first()
await tc.click({position: {x: 30, y: 30}}); await tool.waitForTimeout(150)
await tc.locator('p[data-key]').first().click(); await tool.waitForTimeout(150)
await tool.keyboard.type('Typing now. '); await tool.waitForTimeout(300)
await tool.screenshot({path: path.join(dir, 'part3-typing-1440x900.png')})
await browser.close()
console.log('done')
