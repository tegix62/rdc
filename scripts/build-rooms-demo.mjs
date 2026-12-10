/*
  Builds the client-rooms demo (demo/rooms) into ONE self-contained HTML file:
  the real room page and the real Studio Rooms tool over a fake backend that
  runs the real Functions code in the page. Nothing to set up, no accounts.

    node scripts/build-rooms-demo.mjs [out.html]

  Default output: dist-demo/rooms-demo.html (git-ignored). Rebuild after any
  change to the room page, the tool or src/lib/rooms.
*/
import {build} from 'esbuild'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const studioMods = path.join(root, 'studio/node_modules')
// --artifact: the page body only (claude.ai Artifacts add their own <html>/<head>/<body>).
const artifact = process.argv.includes('--artifact')
const out = process.argv.filter((a) => !a.startsWith('--'))[2] || path.join(root, artifact ? 'dist-demo/rooms-demo.artifact.html' : 'dist-demo/rooms-demo.html')

const stubs = {
  name: 'demo-stubs',
  setup(b) {
    // No Cloudflare Access in the demo.
    b.onResolve({filter: /adminAuth(\.ts)?$/}, () => ({path: path.join(root, 'demo/rooms/adminAuthStub.ts')}))
    b.onResolve({filter: /^sanity$/}, () => ({path: path.join(root, 'demo/rooms/sanity-stub.ts')}))
    // One copy of React and Sanity UI: the Studio's.
    b.onResolve({filter: /^(react|react-dom|react\/jsx-runtime|react-dom\/client|@sanity\/ui|@sanity\/ui\/theme|styled-components)$/}, (a) =>
      a.pluginData?.studio ? undefined : b.resolve(a.path, {resolveDir: studioMods, kind: a.kind, pluginData: {studio: true}}),
    )
    // `import css from './x.css?raw'`, as the Studio's bundler reads it
    b.onResolve({filter: /\.css\?raw$/}, (a) => ({path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'css-raw'}))
    b.onLoad({filter: /.*/, namespace: 'css-raw'}, (a) => ({contents: `export default ${JSON.stringify(readFileSync(a.path, 'utf8'))}`, loader: 'js'}))
    // sql.js only reaches for Node's modules when it runs under Node.
    b.onResolve({filter: /^(fs|path|crypto|stream)$/}, (a) => ({path: a.path, namespace: 'empty'}))
    b.onLoad({filter: /.*/, namespace: 'empty'}, () => ({contents: 'module.exports = {}'}))
  },
}

const res = await build({
  entryPoints: [path.join(root, 'demo/rooms/main.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  loader: {'.sql': 'text'},
  define: {
    'process.env.NODE_ENV': '"production"',
    __SQL_WASM_B64__: JSON.stringify(readFileSync(path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm')).toString('base64')),
  },
  plugins: [stubs],
  logLevel: 'warning',
})
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')

const css = [
  readFileSync(path.join(studioMods, '@sanity/ui/dist/styles.css'), 'utf8'),
  readFileSync(path.join(root, 'src/styles/room.css'), 'utf8'),
].join('\n')

const head = `<title>Rooms Demo</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
<style>
:root {
  --color-navy: #002885; --color-navy-dark: #001c5e; --color-white: #fff; --color-gray-light: #f4f4f4;
  --color-gray: #666; --color-border: #e5e5e5; --color-ink: #1a1a1a;
  --font-heading: 'Inter Tight', 'Helvetica Neue', Arial, sans-serif; --font-body: 'Gothic A1', 'Helvetica Neue', Arial, sans-serif;
  --content-width: 72rem; color-scheme: light;
}
html, body { margin: 0; background: #fff; }
body::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); z-index: 2001; background: #1a1a1a; }
/* the site\'s own <main class=wrap> (src/styles/parts/02-site-chrome.css): the room must get past it */
.wrap { max-width: 72rem; margin: 0 auto; padding-inline: 1.5rem; }
#bar { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 2000; display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; padding: 8px max(16px, env(safe-area-inset-left)); background: #1a1a1a; color: #fff; font: 500 12px/1 var(--font-heading); }
#bar b { font-weight: 600; margin-right: 4px; }
#bar .seg { display: flex; flex-wrap: wrap; border: 1px solid #555; }
#bar .seg button { background: none; border: 0; border-right: 1px solid #555; color: #bbb; padding: 6px 9px; font: inherit; cursor: pointer; }
#bar .seg button:last-child { border-right: 0; }
#bar .seg button[aria-pressed="true"] { background: #fff; color: #1a1a1a; }
#bar .hint { color: #999; font-weight: 400; margin-left: auto; }
#studio { height: calc(100vh - 42px); }
.demo-site { display: flex; justify-content: space-between; align-items: center; max-width: var(--content-width); margin: 0 auto; padding: 12px max(16px, env(safe-area-inset-left)); border-bottom: 1px solid var(--color-navy); }
.demo-site .wm { font: 700 15px/1.05 var(--font-heading); color: var(--color-navy); letter-spacing: -.02em; text-transform: uppercase; }
.demo-site nav { display: flex; gap: 18px; align-items: center; font: 600 14px var(--font-heading); }
.demo-site a { color: var(--color-navy); text-decoration: none; }
.demo-site .demo-contact { border: 1px solid var(--color-navy); border-bottom-width: 3px; padding: 7px 12px; }
.demo-foot { max-width: var(--content-width); margin: 24px auto 0; padding: 14px max(16px, env(safe-area-inset-left)) 32px; border-top: 1px solid var(--color-border); font: 12px var(--font-body); color: var(--color-gray); }
.demo-loom { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; text-align: center; color: #ccc; font: 500 13px var(--font-heading); }
#demo-toast { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3000; background: var(--color-navy); color: #fff; font: 500 13px var(--font-heading); padding: 10px 14px; max-width: calc(100vw - 32px); }
@media (max-width: 640px) { .demo-site nav a:not(.demo-contact) { display: none; } #bar .hint { display: none; } }
${css}
</style>`
const body = `<div id="bar"></div>
<main id="client" class="wrap"></main>
<div id="studio" hidden></div>
<div id="demo-toast" role="status" hidden></div>
<script>${js}</script>`
const html = artifact
  ? `${head}\n${body}\n`
  : `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`
mkdirSync(path.dirname(out), {recursive: true})
writeFileSync(out, html)
console.log(`${out} (${(html.length / 1024 / 1024).toFixed(2)} MB)`)
