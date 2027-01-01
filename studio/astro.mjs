/*
  The site's own .astro files in the browser, so Pages draws with them (studio/tools/pages/site). Two doors to one
  compiler: a Vite plugin for the Studio's build (sanity.cli.ts) and an esbuild plugin for the tests
  (scripts/lib/pages-tool.mjs). Their queries go through the Studio's client (site/client.ts), and each component's own
  styles are kept in globalThis.__siteCss for the frame the page is drawn in.
*/
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {transform as compile} from '@astrojs/compiler-rs'
import {build, transform} from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const SITE_CLIENT = path.join(here, '..', 'src', 'lib', 'sanity')
const STUDIO_CLIENT = path.join(here, 'tools', 'pages', 'site', 'client.ts')
const NONE = '\0astro-none'
const isSiteClient = (source, importer) => !!importer && source.endsWith('/sanity') && path.resolve(path.dirname(importer), source) === SITE_CLIENT

async function astroToJs(file) {
  const made = await compile(await readFile(file, 'utf8'), {filename: file, internalURL: 'astro/compiler-runtime', scopedStyleStrategy: 'where', resultScopedSlot: true, resolvePath: async (s) => s})
  const {code} = await transform(made.code, {loader: 'ts', sourcefile: file, format: 'esm', target: 'es2022'})
  const css = (made.css ?? []).join('\n')
  return css ? `${code}\n;(globalThis.__siteCss ||= new Set()).add(${JSON.stringify(css)})` : code
}

export function astroVite() {
  return {
    name: 'site-astro',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.includes('?astro&')) return NONE
      if (isSiteClient(source, importer)) return STUDIO_CLIENT
    },
    async load(id) {
      if (id === NONE) return ''
      if (id.endsWith('.astro')) return {code: await astroToJs(id), moduleType: 'js'}
    },
  }
}

export function astroEsbuild() {
  return {
    name: 'site-astro',
    setup(b) {
      b.onResolve({filter: /\?astro&/}, (a) => ({path: a.path, namespace: 'astro-none'}))
      b.onLoad({filter: /.*/, namespace: 'astro-none'}, () => ({contents: ''}))
      b.onResolve({filter: /\/sanity$/}, (a) => (isSiteClient(a.path, a.importer) ? {path: STUDIO_CLIENT} : undefined))
      b.onLoad({filter: /\.astro$/}, async (a) => ({contents: await astroToJs(a.path), loader: 'js', resolveDir: path.dirname(a.path)}))
      /* Vite's `?inline`: the stylesheet as a string, its parts and fonts inside it */
      b.onResolve({filter: /\.css\?inline$/}, (a) => ({path: path.resolve(a.resolveDir, a.path.replace(/\?inline$/, '')), namespace: 'css-inline'}))
      b.onLoad({filter: /.*/, namespace: 'css-inline'}, async (a) => {
        const out = await build({entryPoints: [a.path], bundle: true, write: false, loader: {'.woff2': 'dataurl', '.woff': 'dataurl'}, plugins: [{name: 'site-files', setup: (c) => c.onResolve({filter: /^\//}, (u) => (u.kind === 'url-token' ? {path: u.path, external: true} : undefined))}], nodePaths: [path.join(here, '..', 'node_modules')], logLevel: 'error'})
        return {contents: `export default ${JSON.stringify(out.outputFiles[0].text)}`, loader: 'js'}
      })
    },
  }
}
