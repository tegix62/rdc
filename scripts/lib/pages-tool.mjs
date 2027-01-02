/*
  The Pages tool built for a browser with a stand-in for Sanity: an in-memory dataset (window.__docs) that keeps every
  transaction (window.__tx), refuses saves while window.__fail is set, and passes on changes made elsewhere (window.__subs).
  Used by test-pages-tool.mjs and stress-pages.mjs; with another tool (`entry`: its file and the name it exports) by
  test-pieces-tool.mjs and test-site-tool.mjs. window.__groq runs every query for real, over the documents and the assets;
  window.__stamp dates what is made, as Sanity does. Returns the script.
*/
import path from 'node:path'
import {readFile} from 'node:fs/promises'
import {buildTo} from './bundle.mjs'
import {astroEsbuild} from '../../studio/astro.mjs'

export async function buildPagesTool(root, name = 'pages-tool', entry = {file: 'PagesTool', tool: 'pagesTool'}) {

const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /\.css\?raw$/}, (a) => ({path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'css-raw'}))
    b.onLoad({filter: /.*/, namespace: 'css-raw'}, async (a) => ({contents: `export default ${JSON.stringify(await readFile(a.path, 'utf8'))}`, loader: 'js'}))
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/structure$/}, () => ({path: 'structure', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/router$/}, () => ({path: 'router', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, (a) => a.path === 'structure' ? ({
      contents: `export const usePaneRouter = () => ({params: {}, setParams: () => {}})`, loader: 'js',
    }) : a.path === 'router' ? ({
      contents: `export const route = {create: (p) => ({path: p})}
export const useRouter = () => ({state: window.__route ?? {}, navigate: (s) => { window.__route = s; window.__rerender?.() }, navigateIntent: (name, params) => { (window.__intents ||= []).push([name, params]) }})`, loader: 'js',
    }) : ({
      resolveDir: root,
      contents: `
import {parse, evaluate} from '${root}/studio/node_modules/groq-js/dist/index.js'
const docs = () => (window.__docs ||= {})
const clone = (o) => JSON.parse(JSON.stringify(o))
const client = {
  config: () => window.__config ?? {projectId: 'p', dataset: 'd', token: 'tool-token'},
  fetch: async (q, params) => {
    if (window.__groq) { if (window.__offline) throw new Error('no connection'); const plain = q.replace(/(\\.\\.\\.?)\\$(\\w+)/g, (m, dots, name) => dots + params[name]); return clone(await (await evaluate(parse(plain), {dataset: [...(window.__assets ?? []), ...Object.values(docs())], params})).get()) }
    if (q === '*[_type == "contactForm"][0]') return docs().contactForm ? clone(docs().contactForm) : null
    /* the pictures query is run for real, so a Sketch's picture is left out by the query itself */
    if (/sanity\\.imageAsset" && count|\\.altText$|_ref == \\$of/.test(q)) return clone(await (await evaluate(parse(q), {params, dataset: [...(window.__assets ?? []), ...Object.values(docs())]})).get())
    /* Home: what it was drawn from, and the work its pieces show, are asked for for real too; and Blog's posts */
    if (/"projects": |"own": pageType|coalesce\\(thumbnailImage|_type == "blogPost" && defined/.test(q)) return clone(await (await evaluate(parse(q), {dataset: Object.values(docs())})).get())
    if (/references\\(\\$id\\)|_id in \\$all|\\]\\.slug\\.current$/.test(q)) return clone(await (await evaluate(parse(q), {dataset: Object.values(docs()), params})).get())
    if (/order\\(orderRank desc\\)/.test(q)) return Object.values(docs()).map((d) => d.orderRank).filter(Boolean).sort().pop() ?? null
    if (/"other": count/.test(q)) return {other: Object.values(docs()).filter((d) => d._type === params.type && d.slug?.current === params.slug && d._id !== params.id && d._id !== params.draft).length, live: docs()[params.id]?.slug?.current ?? null}
    if (/_id in \\[\\$d, \\$p\\]/.test(q)) return [docs()[params.d], docs()[params.p]].filter(Boolean).map(clone)
    if (/_type == "page"/.test(q)) return Object.values(docs()).filter((d) => d.pageType !== 'Grid Item').map((d) => ({_id: d._id, _type: d._type, title: d.title, slug: d.slug?.current, orderRank: d.orderRank, publishedAt: d.publishedAt, _createdAt: d._createdAt}))
    return []
  },
  listen: () => ({subscribe: (o) => { (window.__subs ||= new Set()).add(o); return {unsubscribe() { window.__subs.delete(o) }} }}),
  assets: {upload: async (kind, file, opts) => {
    while (window.__slow) await new Promise((r) => setTimeout(r, 50))
    if (window.__fail || window.__failFile === file.name) throw new Error('no connection')
    ;(window.__uploads ||= []).push([kind, file.name])
    if (kind === 'file') { const made = {_id: 'file-' + file.name, _type: 'sanity.fileAsset', originalFilename: file.name, label: opts?.label}; (window.__assets ||= []).push(made); return made }
    const asset = window.__stamp ? {_id: 'image-new' + window.__uploads.length + '-800x1000-jpg', _type: 'sanity.imageAsset', originalFilename: file.name} : {_id: 'image-new123-800x1000-jpg'}
    if (window.__stamp) (window.__assets ||= []).push(asset)
    return asset
  }},
  /* what is written on a picture itself (alt text), kept with the pictures: no save of a page */
  patch: (id) => {
    const changes = []
    const p = {set: (o) => { changes.push((a) => Object.assign(a, clone(o))); return p }, unset: (ks) => { changes.push((a) => ks.forEach((k) => delete a[k])); return p }, commit: async () => { if (window.__fail) throw new Error('no connection'); const a = window.__assets.find((x) => x._id === id); changes.forEach((f) => f(a)); return {} }}
    return p
  },
  delete: async (id) => { if (window.__fail) throw new Error('no connection'); window.__assets = (window.__assets ?? []).filter((a) => a._id !== id); delete docs()[id]; (window.__deleted ||= []).push(id) },
  transaction: () => {
    const ops = []
    const t = {
      createIfNotExists: (d) => { if (window.__fail) return t; ops.push(['create', d._id]); if (!docs()[d._id]) docs()[d._id] = clone(d); return t },
      patch: (id, fn) => { if (window.__fail) return t; const p = {set: (o) => { Object.assign(docs()[id], clone(o)); ops.push(['set', Object.keys(o)]); return p }, unset: (ks) => { ks.forEach((k) => delete docs()[id][k]); ops.push(['unset', ks]); return p }}; fn(p); return t },
      publish: () => t,
      create: (d) => { if (window.__fail) return t; if (docs()[d._id]) throw new Error('exists'); ops.push(['new', d._id]); docs()[d._id] = {...(window.__stamp ? {_createdAt: new Date().toISOString()} : {}), ...clone(d)}; return t },
      createOrReplace: (d) => { if (window.__fail) return t; ops.push(['put', d._id]); docs()[d._id] = clone(d); return t },
      delete: (id) => { if (window.__fail) return t; ops.push(['delete', id]); delete docs()[id]; return t },
      commit: async () => { if (window.__fail) throw new Error('no connection'); (window.__tx ||= []).push(ops); return {} },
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
const outfile = await buildTo(name, 'tool.js', {
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {${entry.tool} as tool} from '${root}/studio/tools/${entry.file}.tsx'
const root = createRoot(document.getElementById('app'))
window.__rerender = () => root.render(createElement(tool.component, {tool}))
window.__rerender()`,
    resolveDir: root, loader: 'tsx',
  },
  format: 'iife', platform: 'browser', plugins: [astroEsbuild(), stub], nodePaths: [path.join(root, 'node_modules')],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"SANITY_STUDIO_UPLOAD_URL":"https://upload.test/"}'},
})
return readFile(outfile, 'utf8')
}
