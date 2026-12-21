/*
  Part 2: the Pages tool after a Shuffle, beside the mockup R4-02 (docs/superpowers/specs/pages-builder/R4-02.dc.html) after its own Shuffle.
  Renders the tool on a Chateau-like case study with a stubbed Sanity (pictures are flat fills, as in the mockup),
  and renders the mockup the way its own script fills it (its renderVals), both at 1440x852: the window under the
  Studio top bar. Writes tool-1440x900.png, r4-01-1440x900.png and a side-by-side into the same folder.
  Writes tool-shuffled-1440x900.png, r4-02-shuffled-1440x900.png and side-by-side-part2.png. Usage: node scripts/screenshot-pages-part2.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'docs/superpowers/specs/pages-builder')
const outdir = path.join(root, 'node_modules', '.cache', 'pages-tool-shot2')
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
  config: () => ({projectId: 'p', dataset: 'd'}),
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
const FILLS = ['#002885', '#1a1a1a', '#c3cde8', '#e6e6e6']
const browser = await chromium.launch({args: ['--allow-file-access-from-files']})

const asset = (n, w, h) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}-${w}x${h}-jpg`}})
const pic = (k, w, h) => ({_type: 'mediaImage', _key: k, image: asset(k, w, h)})
const words = (k, t) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text: t, marks: []}]})
const sections = [
  {_type: 'textSection', _key: 'h', heading: 'Chateau Seven', body: []},
  {_type: 'textSection', _key: 't1', body: [words('a', 'Two or three paragraphs about the project sit here, set in one column on the baseline of the grid and kept short enough to read in a glance')]},
  {_type: 'mediaRowSection', _key: 'r1', items: [pic('p1', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r2', items: [pic('p2', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r3', items: [pic('p3', 800, 1000), pic('p4', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r4', items: [pic('p5', 1200, 800)]},
  {_type: 'mediaRowSection', _key: 'r5', edgeToEdge: true, items: [pic('p6', 1600, 900)]},
]
const tool = await browser.newPage({viewport: {width: 1440, height: 852}, deviceScaleFactor: 1})
await tool.route(/cdn\.sanity\.io/, (r) => { const n = [...r.request().url()].reduce((a, c) => a + c.charCodeAt(0), 0); r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${FILLS[n % 4]}"/></svg>`}) })
await tool.setContent(`<style>${fonts} body{margin:0}</style><body><div id=app style="height:852px"></div>`)
await tool.evaluate((s) => {
  window.__docs = {
    cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, sections: s, orderRank: 'b'},
    cs0: {_id: 'cs0', _type: 'caseStudy', pageType: 'Case Study', title: 'Two Point Oh', orderRank: 'a'},
    cs2: {_id: 'cs2', _type: 'caseStudy', pageType: 'Case Study', title: 'Adelante Barbell Club', orderRank: 'c'},
    home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}},
    about: {_id: 'about', _type: 'page', title: 'About', slug: {current: 'about'}},
  }
  window.__route = {docId: 'cs1'}
}, sections)
await tool.addScriptTag({content: bundle})
await tool.waitForSelector('[data-row="r5"]')
await tool.waitForTimeout(400)
/* pick the pair's second picture and the last narrow row, Shuffle, then a second deal so the strip shows two */
await tool.locator('[data-row="r3"] [data-item]').nth(1).click()
await tool.locator('[data-row="r1"] [data-item]').click({modifiers: ['Shift']})
await tool.locator('[data-shuffle]').click(); await tool.waitForTimeout(300)
await tool.locator('[data-shuffle]').click(); await tool.waitForTimeout(500)
await tool.locator('[data-zoom]').click(); await tool.waitForTimeout(400)
await tool.screenshot({path: path.join(dir, 'tool-shuffled-1440x900.png')})
console.log('tool shot written')

/* ---- the mockup, after its own Select all and Shuffle ---- */
const html = await readFile(path.join(dir, 'R4-02.dc.html'), 'utf8')
const script = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]
const mock = await browser.newPage({viewport: {width: 1440, height: 852}, deviceScaleFactor: 1})
await mock.setContent(`<style>${fonts} body{margin:0} button{font-family:'Gothic A1',sans-serif}</style><body><div id=m></div>`)
await mock.evaluate(([src]) => {
  class DCLogic { constructor() { this.state = {} } setState(o) { Object.assign(this.state, o) } }
  const Component = new Function('DCLogic', src + '; return Component')(DCLogic)
  const c = new Component()
  let v = c.renderVals()
  const L = c.L()
  const ids = L.allIds(c.state.doc ?? L.base())
  c.setState({picks: ids.slice(-3)})
  c.renderVals().shuffle()
  v = c.renderVals()
  c.renderVals().shuffle()
  v = c.renderVals()
  const el = (style, inner = '', tag = 'div') => `<${tag} style="${style}">${inner}</${tag}>`
  const list = v.groups.slice(0, 3).map((g) => el("font-family:'Inter Tight',sans-serif;font-weight:700;font-size:13px;color:#002885;padding:16px 16px 6px", g.name) + g.entries.map((e) => el(e.style, e.label, 'button')).join('')).join('')
  const tray = el('display:flex;align-items:center;gap:8px;height:56px;flex:0 0 56px;padding:0 16px;box-sizing:border-box;border-bottom:1px solid #1a1a1a;background:#fff',
    el(v.settingsStyle, 'Page settings', 'button') + el('width:1px;height:32px;background:#1a1a1a') + el(v.shuffleStyle, 'Shuffle', 'button') + el(v.btnStyle, 'Select all', 'button') + el('width:1px;height:32px;background:#1a1a1a') + v.gridBtns.map((g) => el(g.style, g.label, 'button')).join('') + el(v.gridStyle, 'Grid', 'button') + el(v.zoomStyle, 'Zoom out', 'button') + el('flex:1 1 0') + el(v.btnStyle, 'Undo', 'button'))
  const items = v.items.map((it) => el(it.wrap, el(it.face, it.isTxt ? el(it.tstyle, it.copy, 'span') : el(it.lstyle, it.shape, 'span'), 'div')))
  const strips = v.strips.map((s) => el(s.style, el(s.chip, 'Add to the row', 'span'), 'div')).join('')
  const page = el(v.pageStyle, el(v.baseStyle) + v.cols.map((c) => el(c.style)).join('') + v.bands.map((b) => el(b.style)).join('') + items.join('') + strips)
  const hist = el('position:absolute;left:16px;bottom:16px;z-index:60;display:flex;align-items:flex-end;gap:8px;background:#fff;border:2px solid #002885;padding:6px 8px;box-sizing:border-box', el("font-family:'Inter Tight',sans-serif;font-weight:700;font-size:14px;color:#002885;padding:0 4px 4px", 'Deal', 'span') + v.hist.map((h) => el(h.style, el(h.boxStyle, h.minis.map((m) => el(m.style, '', 'span')).join(''), 'span') + el(h.numStyle, String(h.num), 'span'), 'button')).join(''))
  const canvas = el('position:relative;flex:1 1 0;min-height:0;overflow:hidden', el('position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;background:#f4f4f4', el(v.wrapStyle, page)) + hist)
  document.getElementById('m').innerHTML = el('width:1440px;height:852px;display:flex;background:#fff;font-family:\'Gothic A1\',sans-serif;color:#1a1a1a', el('width:240px;flex:0 0 240px;box-sizing:border-box;border-right:1px solid #1a1a1a;background:#fff;overflow:hidden', list) + el('flex:1 1 0;min-width:0;display:flex;flex-direction:column', tray + canvas))
}, [script])
await mock.waitForTimeout(500)
await mock.screenshot({path: path.join(dir, 'r4-02-shuffled-1440x900.png')})
console.log('mockup shot written')

const both = await browser.newPage({viewport: {width: 2900, height: 900}})
const img = async (f) => `data:image/png;base64,${(await readFile(path.join(dir, f))).toString('base64')}`
await both.setContent(`<body style="margin:0;background:#fff;display:flex;gap:20px;font:700 16px 'Inter Tight',sans-serif"><div>R4-02 (mockup) after Shuffle<br><img src="${await img('r4-02-shuffled-1440x900.png')}"></div><div>Pages tool (built) after Shuffle<br><img src="${await img('tool-shuffled-1440x900.png')}"></div></body>`)
await both.screenshot({path: path.join(dir, 'side-by-side-part2.png'), fullPage: true})
await browser.close()
console.log('done')
