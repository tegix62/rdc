/*
  Builds the standalone Rooms page (studio/standalone/rooms-admin.tsx) into
  public/rooms-admin/ (app.js + index.html), which ships with the site as
  static files: https://rumeaudesign.co/rooms-admin/

    node scripts/build-rooms-admin.mjs

  The output is COMMITTED, because the site's own build installs no Studio
  packages. Rebuild and commit after any change to studio/tools/RoomsTool.tsx,
  studio/tools/rooms/, studio/components/StudioLook.tsx or src/lib/rooms/.
  Needs `cd studio && npm ci` once.
*/
import {build} from 'esbuild'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const studioMods = path.join(root, 'studio/node_modules')
const outDir = path.join(root, 'public/rooms-admin')

const plugin = {
  name: 'studio-packages',
  setup(b) {
    // `sanity` itself is the Studio framework: the tool only needs useClient (the pitch picker), which the standalone page answers empty.
    b.onResolve({filter: /^sanity$/}, () => ({path: path.join(root, 'studio/standalone/sanity-shim.ts')}))
    // One copy of React and Sanity UI: the Studio's.
    b.onResolve({filter: /^(react|react-dom|react\/jsx-runtime|react-dom\/client|@sanity\/ui|@sanity\/ui\/theme|styled-components)$/}, (a) =>
      a.pluginData?.studio ? undefined : b.resolve(a.path, {resolveDir: studioMods, kind: a.kind, pluginData: {studio: true}}),
    )
    b.onResolve({filter: /\.css\?raw$/}, (a) => ({path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'css-raw'}))
    b.onLoad({filter: /.*/, namespace: 'css-raw'}, (a) => ({contents: `export default ${JSON.stringify(readFileSync(a.path, 'utf8'))}`, loader: 'js'}))
  },
}

await build({
  entryPoints: [path.join(root, 'studio/standalone/rooms-admin.tsx')],
  outfile: path.join(outDir, 'app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  define: {'process.env.NODE_ENV': '"production"'},
  plugins: [plugin],
  logLevel: 'warning',
})

// app.js is served with a four-hour browser cache, so index.html (never cached) names it by content: a new build is a new address.
const version = createHash('sha256').update(readFileSync(path.join(outDir, 'app.js'))).digest('hex').slice(0, 10)
const css = readFileSync(path.join(studioMods, '@sanity/ui/dist/styles.css'), 'utf8')
mkdirSync(outDir, {recursive: true})
writeFileSync(
  path.join(outDir, 'index.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Rooms</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
<style>
html, body { height: 100%; } #root { min-height: 100%; }
/* a computer (over NARROW_PX, studio/tools/rooms/narrow.ts): the tool is as tall as the window and a room scrolls inside it. A phone scrolls the page itself. */
@media (min-width: 700.02px) { #root, #root > * { height: 100%; } }
html, body, #root { margin: 0; background: #fff; color-scheme: light; }
body { font-family: 'Inter Tight', system-ui, sans-serif; }
${css}
</style>
</head>
<body>
<div id="root"></div>
<script src="app.js?v=${version}"></script>
</body>
</html>
`,
)
console.log('public/rooms-admin/ built')
