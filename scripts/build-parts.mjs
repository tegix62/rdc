/*
  Builds the parts page (demo/parts) into ONE self-contained file, public/parts/index.html: every shared part of the
  Studio's tools, drawn by the tools' own code. https://rumeaudesign.co/parts/

    node scripts/build-parts.mjs [out.html]

  The output is COMMITTED, because the site's own build installs no Studio packages. Rebuild and commit after any change
  to studio/tools/ or what it imports; scripts/test-parts.mjs fails until then. Needs `cd studio && npm ci` once.
*/
import {build} from 'esbuild'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const studioMods = path.join(root, 'studio/node_modules')
const out = process.argv[2] ?? path.join(root, 'public/parts/index.html')

/* The names in one of a file's own lists (`const NAME = {...} satisfies`), which it does not export. */
const must = (source, name, file) => {
  if (!new RegExp(`^const ${name} = `, 'm').test(source)) throw new Error(`${file} has no list called ${name} now: update scripts/build-parts.mjs`)
}

const plugin = {
  name: 'parts-page',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: path.join(root, 'demo/parts/sanity-stub.ts')}))
    // One copy of React and Sanity UI: the Studio's.
    b.onResolve({filter: /^(react|react-dom|react\/jsx-runtime|react-dom\/client|@sanity\/ui|@sanity\/ui\/theme|styled-components)$/}, (a) =>
      a.pluginData?.studio ? undefined : b.resolve(a.path, {resolveDir: studioMods, kind: a.kind, pluginData: {studio: true}}),
    )
    b.onResolve({filter: /\.css\?raw$/}, (a) => ({path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'css-raw'}))
    b.onLoad({filter: /.*/, namespace: 'css-raw'}, (a) => ({contents: `export default ${JSON.stringify(readFileSync(a.path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')) /* the notes stay in the source */}`, loader: 'js'}))
    // Lists and styles the page needs that the files keep to themselves: exported in what is bundled, the files are not touched.
    b.onLoad({filter: /studio[\\/]tools[\\/]icons\.tsx$/}, (a) => {
      const source = readFileSync(a.path, 'utf8')
      must(source, 'ICONS', 'icons.tsx')
      must(source, 'GRIDS', 'icons.tsx')
      return {contents: `${source}\nexport const PARTS_ICONS = Object.keys(ICONS)\nexport const PARTS_GRIDS = Object.keys(GRIDS)\n`, loader: 'tsx'}
    })
    b.onLoad({filter: /studio[\\/]tools[\\/]RoomsTool\.tsx$/}, (a) => {
      const source = readFileSync(a.path, 'utf8')
      must(source, 'FEEL', 'RoomsTool.tsx')
      must(source, 'LOOK', 'RoomsTool.tsx')
      return {contents: `${source}\nexport const PARTS_ROOMS_CSS = FEEL + LOOK\n`, loader: 'tsx'}
    })
  },
}

const res = await build({
  absWorkingDir: root,
  entryPoints: ['demo/parts/main.tsx'],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  legalComments: 'none',
  define: {'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}'},
  plugins: [plugin],
  logLevel: 'warning',
})
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')

// The fonts are asked for as public/rooms-admin asks for them. Everything else is in this one file.
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Parts</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
</head>
<body>
<div id="root"></div>
<script id="parts-code">${js}</script>
</body>
</html>
`
mkdirSync(path.dirname(out), {recursive: true})
writeFileSync(out, html)
console.log(`${path.relative(root, out)} built (${(html.length / 1024 / 1024).toFixed(2)} MB)`)
