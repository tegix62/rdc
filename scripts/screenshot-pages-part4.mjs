/*
  Pages part 4 (the phone): the tool at 390x844 with a finger, beside the mockup R5-02 (the phone page) drawn from its own
  script (its renderVals through a small reader of its template) at the same size. Writes part4-*-390x844.png (the tool),
  r5-02-*-390x844.png (the mockup) and part4-side-by-side.png into docs/superpowers/specs/pages-builder/.
  The tool's pictures are flat fills, as in the mockup. Usage: node scripts/screenshot-pages-part4.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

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

/* ---- the tool ---- */
const asset = (n, w, h) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}-${w}x${h}-jpg`}})
const pic = (k, w, h) => ({_type: 'mediaImage', _key: k, image: asset(k, w, h)})
const words = (k, t) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text: t, marks: []}]})
const text = (k, t) => ({_type: 'mediaTextItem', _key: k, body: [words(k + 'p', t)]})


const postBody = [{...words('h1', 'Brand identity cost'), style: 'h2'}, words('b1', 'What a brand identity costs depends on what it has to carry. A mark for a shop sign is one job and a system for a clothing line is another, and the price follows the work and not the word logo'), {...asset('pa', 800, 600), _key: 'ia'}, words('b2', 'The second part is about who does the work and how long it takes, and why a studio of one can be quicker than a team and still take longer than you expect'), {...asset('pb', 600, 800), _key: 'ib'}, words('b3', 'Last comes what you get at the end: files, rules for using them, and the drawings that did not make it')]
const sections = [
  {_type: 'textSection', _key: 'h', heading: 'Chateau Seven', body: [words('a1', 'Two or three paragraphs about the project sit here, set in one column on the baseline of the grid and kept short enough to read in a glance'), words('a2', 'A second paragraph follows, with the same margins and the same line height, so the two read as one block')]},
  {_type: 'mediaRowSection', _key: 'r3', edgeToEdge: true, items: [pic('p1', 1600, 900)]},
  {_type: 'mediaRowSection', _key: 'r4', items: [pic('p2', 800, 1000), pic('p3', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r5', items: [pic('p4', 800, 1000)]},
  {_type: 'mediaRowSection', _key: 'r6', panel: 'light', items: [pic('p5', 800, 1000), pic('p6', 800, 1000), pic('p7', 800, 1000)]},
  {_type: 'textSection', _key: 'q', body: [words('q1', 'A short quote from the client sits here, set large')]},
  {_type: 'mediaRowSection', _key: 'r8', edgeToEdge: true, panel: 'dark', items: [pic('p8', 1200, 800)]},
]
const open = async () => {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2})
  const page = await ctx.newPage()
  await page.route(/cdn\.sanity\.io/, (r) => { const n = [...r.request().url()].reduce((a, c) => a + c.charCodeAt(0), 0); r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${FILLS[n % 4]}"/></svg>`}) })
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${fonts} body{margin:0}</style><body><div id=app style="height:844px"></div>`)
  await page.evaluate(([s, b]) => {
    window.__docs = {
      cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, sections: s, orderRank: 'b'},
      cs0: {_id: 'cs0', _type: 'caseStudy', pageType: 'Case Study', title: 'Two Point Oh', orderRank: 'a'},
      bp1: {_id: 'bp1', _type: 'blogPost', title: 'Brand Identity Cost?', slug: {current: 'brand-identity-cost'}, publishedAt: '2025-06-01T00:00:00Z', body: b, mainImage: {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdr-1200x800-jpg'}}},
      home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}},
    }
    window.__route = {docId: 'cs1'}
  }, [sections, postBody])
  await page.addScriptTag({content: bundle})
  await page.waitForSelector('[data-page]')
  await page.waitForTimeout(500)
  return {ctx, page}
}
const shot = (page, name) => page.screenshot({path: path.join(dir, name)})

/* ---- the tool ---- */
{
  const {ctx, page} = await open()
  await shot(page, 'part4-phone-390x844.png')
  await page.locator('[data-view="computer"]').tap(); await page.waitForTimeout(400)
  await shot(page, 'part4-computer-390x844.png')
  await page.locator('[data-view="phone"]').tap(); await page.waitForTimeout(300)
  const second = page.locator('[data-row="r4"] [data-item]').first()
  await second.scrollIntoViewIfNeeded(); await page.waitForTimeout(200)
  await page.evaluate(() => { const c = document.querySelector('[data-canvas]'); const r = document.querySelector('[data-row="r4"]').getBoundingClientRect(); c.scrollTop += r.top - 130 }); await page.waitForTimeout(200)
  await second.tap(); await page.waitForTimeout(300)
  await shot(page, 'part4-picked-390x844.png')
  await page.evaluate(() => { window.__route = {docId: 'bp1'}; window.__rerender() }); await page.waitForTimeout(900)
  await shot(page, 'part4-post-390x844.png')
  await page.locator('[data-phone-post] [data-cell]').nth(1).tap(); await page.waitForTimeout(300)
  await shot(page, 'part4-post-picked-390x844.png')
  await ctx.close()
  console.log('tool shots written')
}

/* ---- the mockup R5-02, drawn from its own script ---- */
{
  const html = await readFile(path.join(dir, 'R5-02.dc.html'), 'utf8')
  const script = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]
  const tpl = /<x-dc>([\s\S]*?)<\/x-dc>/.exec(html)[1].replace(/<helmet>[\s\S]*?<\/helmet>/, '')
  const css = /<helmet>[\s\S]*?<style>([\s\S]*?)<\/style>/.exec(html)[1]
  const get = (ctx, p) => p.split('.').reduce((o, k) => o?.[k], ctx)
  const render = (t, ctx) => {
    let out = ''
    let i = 0
    while (i < t.length) {
      const f = t.indexOf('<sc-', i)
      if (f < 0) { out += t.slice(i); break }
      out += t.slice(i, f)
      const isFor = t.startsWith('<sc-for', f)
      const tag = isFor ? 'sc-for' : 'sc-if'
      const end = t.indexOf('>', f)
      const op = t.slice(f, end + 1)
      let depth = 1
      const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'g')
      re.lastIndex = end + 1
      let m
      while ((m = re.exec(t))) { if (m[0].startsWith('</')) { depth--; if (!depth) break } else depth++ }
      const inner = t.slice(end + 1, m.index)
      i = m.index + tag.length + 3
      if (isFor) { const list = get(ctx, /list="\{\{ ([\w.]+) \}\}"/.exec(op)[1]); const as = /as="(\w+)"/.exec(op)[1]; for (const it of list ?? []) out += render(inner, {...ctx, [as]: it}) }
      else if (get(ctx, /value="\{\{ ([\w.]+) \}\}"/.exec(op)[1])) out += render(inner, ctx)
    }
    return out.replace(/\{\{ ([\w.]+) \}\}/g, (_, p) => { const v = get(ctx, p); return typeof v === 'function' ? '' : String(v ?? '') })
  }
  const Component = new Function('DCLogic', script + '; return Component')(class { constructor() { this.state = {} } setState(o) { Object.assign(this.state, o) } })
  const mock = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2})
  const draw = async (name, state, after) => {
    const c = new Component()
    c.state = state
    const markup = render(tpl, c.renderVals()).replace(/\son[A-Z]\w*="[^"]*"/g, '')
    await mock.setContent(`<style>${fonts} ${css}</style><body>${markup}</body>`)
    await mock.waitForTimeout(250)
    if (after) await mock.evaluate(after)
    await mock.waitForTimeout(150)
    await mock.screenshot({path: path.join(dir, name)})
  }
  await draw('r5-02-phone-390x844.png', {})
  await draw('r5-02-computer-390x844.png', {view: 'computer'})
  await draw('r5-02-picked-390x844.png', {picks: ['p2']}, () => { const sc = document.querySelector('[data-scroller="canvas"]'); const b = [...document.querySelectorAll('button[aria-label^="Image"]')].find((e) => e.getAttribute('aria-pressed') === 'true'); if (b) sc.scrollTop += b.getBoundingClientRect().top - 130 })
  await draw('r5-02-post-390x844.png', {page: 'post'})
  console.log('mockup shots written')
}

/* ---- side by side ---- */
{
  const both = await browser.newPage({viewport: {width: 1700, height: 960}})
  const img = async (f) => `data:image/png;base64,${(await readFile(path.join(dir, f))).toString('base64')}`
  const pairs = [['Phone: a case study', 'phone'], ['Computer, at the phone\'s width', 'computer'], ['A picked picture and its actions', 'picked'], ['A post', 'post']]
  const cols = []
  for (const [title, k] of pairs) cols.push(`<div style="flex:none"><div style="margin-bottom:6px">${title}</div><div style="display:flex;gap:12px"><div><div style="font-weight:400">R5-02 (mockup)</div><img style="width:390px;display:block;outline:1px solid #1a1a1a" src="${await img(`r5-02-${k}-390x844.png`)}"></div><div><div style="font-weight:400">Pages tool (built)</div><img style="width:390px;display:block;outline:1px solid #1a1a1a" src="${await img(`part4-${k}-390x844.png`)}"></div></div></div>`)
  await both.setContent(`<style>${fonts}</style><body style="margin:16px;background:#fff;display:flex;gap:40px;flex-wrap:wrap;font:700 16px 'Inter Tight',sans-serif;color:#1a1a1a">${cols.join('')}</body>`)
  await both.screenshot({path: path.join(dir, 'part4-side-by-side.png'), fullPage: true})
}
await browser.close()
console.log('done')
