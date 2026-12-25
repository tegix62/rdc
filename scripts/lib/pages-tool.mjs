/*
  The Pages tool built for a browser with a stand-in for Sanity: an in-memory dataset (window.__docs) that keeps every
  transaction (window.__tx), refuses saves while window.__fail is set, and passes on changes made elsewhere (window.__subs).
  Used by test-pages-tool.mjs and stress-pages.mjs. Returns the script to put on a page.
*/
import path from 'node:path'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'

export async function buildPagesTool(root, name = 'pages-tool') {
const outdir = path.join(root, 'node_modules', '.cache', name)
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
      resolveDir: root,
      contents: `
import {parse, evaluate} from '${root}/studio/node_modules/groq-js/dist/index.js'
const docs = () => (window.__docs ||= {})
const clone = (o) => JSON.parse(JSON.stringify(o))
const client = {
  config: () => ({projectId: 'p', dataset: 'd'}),
  fetch: async (q, params) => {
    /* the pictures query is run for real, so a Sketch's picture is left out by the query itself */
    if (/sanity\\.imageAsset" && count|\\.altText$|_ref == \\$of/.test(q)) return clone(await (await evaluate(parse(q), {params, dataset: [...(window.__assets ?? []), ...Object.values(docs())]})).get())
    /* Home: what it was drawn from, and the work its pieces show, are asked for for real too; and Blog's posts */
    if (/"projects": |"own": pageType|coalesce\\(thumbnailImage/.test(q)) return clone(await (await evaluate(parse(q), {dataset: Object.values(docs())})).get())
    if (/references\\(\\$id\\)|_id in \\$all|\\]\\.slug\\.current$/.test(q)) return clone(await (await evaluate(parse(q), {dataset: Object.values(docs()), params})).get())
    if (/order\\(orderRank desc\\)/.test(q)) return Object.values(docs()).map((d) => d.orderRank).filter(Boolean).sort().pop() ?? null
    if (/"other": count/.test(q)) return {other: Object.values(docs()).filter((d) => d._type === params.type && d.slug?.current === params.slug && d._id !== params.id && d._id !== params.draft).length, live: docs()[params.id]?.slug?.current ?? null}
    if (/_id in \\[\\$d, \\$p\\]/.test(q)) return [docs()[params.d], docs()[params.p]].filter(Boolean).map(clone)
    if (/_type == "page"/.test(q)) return Object.values(docs()).filter((d) => d.pageType !== 'Grid Item').map((d) => ({_id: d._id, _type: d._type, title: d.title, slug: d.slug?.current, orderRank: d.orderRank, publishedAt: d.publishedAt, _createdAt: d._createdAt}))
    return []
  },
  listen: () => ({subscribe: (o) => { (window.__subs ||= new Set()).add(o); return {unsubscribe() { window.__subs.delete(o) }} }}),
  /* a picture's own words are written on the picture, at once */
  patch: (id) => { const p = {set: (o) => { p.o = o; return p }, unset: (ks) => { p.ks = ks; return p }, commit: async () => { if (window.__fail) throw new Error('no connection'); const a = (window.__assets ?? []).find((x) => x._id === id); Object.assign(a, p.o); p.ks?.forEach((k) => delete a[k]); (window.__assetTx ||= []).push([id, p.o ?? p.ks]) }}; return p },
  assets: {upload: async (kind, file) => { while (window.__slow) await new Promise((r) => setTimeout(r, 50)); (window.__uploads ||= []).push([kind, file.name]); return {_id: 'image-new123-800x1000-jpg'} }},
  transaction: () => {
    const ops = []
    const t = {
      createIfNotExists: (d) => { if (window.__fail) return t; ops.push(['create', d._id]); if (!docs()[d._id]) docs()[d._id] = clone(d); return t },
      patch: (id, fn) => { if (window.__fail) return t; const p = {set: (o) => { Object.assign(docs()[id], clone(o)); ops.push(['set', Object.keys(o)]); return p }, unset: (ks) => { ks.forEach((k) => delete docs()[id][k]); ops.push(['unset', ks]); return p }}; fn(p); return t },
      publish: () => t,
      create: (d) => { if (window.__fail) return t; if (docs()[d._id]) throw new Error('exists'); ops.push(['new', d._id]); docs()[d._id] = clone(d); return t },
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
return readFile(outfile, 'utf8')
}
