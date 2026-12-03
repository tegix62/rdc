/*
  The Pieces gallery (studio/components/pieces/PiecesView.tsx), rendered with
  real React to static HTML: tiles, list rows, filters, search, duplicates.
  Usage: node scripts/test-pieces-view.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}
// Inside studio/, so every package resolves from Studio's own node_modules
// (the site has its own React, Sanity UI and styled-components).
const dir = path.join(root, 'studio', 'node_modules', '.cache', 'pieces-view-test')
await mkdir(dir, {recursive: true})
const entry = path.join(dir, 'entry.tsx')
await writeFile(
  entry,
  `import {renderToStaticMarkup} from 'react-dom/server'
   import {createElement} from 'react'
   import {ThemeProvider} from '@sanity/ui'
   import {buildTheme} from '@sanity/ui/theme'
   import {PiecesView} from ${JSON.stringify(path.join(root, 'studio/components/pieces/PiecesView.tsx'))}
   const theme = buildTheme()
   export const render = (p) => renderToStaticMarkup(createElement(ThemeProvider, {theme}, createElement(PiecesView, {
     view: 'gallery', query: '', dupes: new Set(), projectId: 'p', dataset: 'd',
     renderLink: (piece, children) => createElement('a', {href: '#' + piece._id}, children),
     onView() {}, onCategory() {}, onQuery() {}, onNew() {}, onFiles() {}, ...p})))`,
)
const outfile = path.join(dir, 'view.mjs')
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  banner: {js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);"},
  plugins: [{name: 'stub-sanity', setup(b) {
    b.onResolve({filter: /^sanity(\/|$)/}, (a) => ({path: a.path, namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'module.exports = new Proxy({}, {get: () => () => null})', loader: 'js'}))
  }}],
  logLevel: 'warning',
})
const {render} = await import(`${outfile}?t=${Date.now()}`)

const pieces = [
  {_id: 'a', title: 'Skull tee', slug: 'x', category: 'Merch & Apparel', assetType: 'Apparel', image: {asset: {_ref: 'image-abc-800x1000-jpg'}}},
  {_id: 'b', title: 'Hoodie', slug: 'x', category: 'Merch & Apparel', assetType: 'Apparel'},
]
const g = render({pieces, dupes: new Set(['x'])})
check('one tile per piece', (g.match(/href="#[ab]"/g) ?? []).length === 2)
check('pictures come from their reference', g.includes('cdn.sanity.io/images/p/d/abc-800x1000.jpg'))
check('no picture, a labelled placeholder', g.includes('No picture'))
check('duplicates are flagged', (g.match(/Same address as another piece/g) ?? []).length === 2)
check('the search box is labelled', /aria-label="Search pieces"/.test(g))
check('category chips: All and the five', ['All', 'Brand Identity', 'Merch &amp; Apparel', 'Typography', 'Illustration', 'Photography'].every((c) => g.includes(`>${c}<`)))
const pressedFor = (html, label) =>
  [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)].find((m) => m[2].includes(`>${label}<`))?.[1]
const withCat = render({pieces, category: 'Merch & Apparel'})
check('the selected category is pressed, the others not', pressedFor(withCat, 'Merch &amp; Apparel') === 'true' && pressedFor(withCat, 'All') === 'false')
check('+ New piece is offered', g.includes('+ New piece'))
const l = render({pieces, view: 'list'})
check('list rows show category and asset type', l.includes('Merch &amp; Apparel · Apparel'))
check('nothing found says so', render({pieces: []}).includes('No pieces match'))

// The sort control.
{
  const h = render({pieces, sort: 'edited'})
  check('the sort choices are shown', ['A–Z', 'Recently edited', 'Newest'].every((x) => h.includes(`>${x}<`)))
  check('the chosen sort is pressed', pressedFor(h, 'Recently edited') === 'true' && pressedFor(h, 'A–Z') === 'false')
}

// A piece that IS a video, with no picture: the YouTube still, as the site uses.
{
  const v = render({pieces: [{_id: 'v', title: 'Clip', videoUrl: 'https://youtu.be/SB6vDhZRaxo'}]})
  check('a YouTube piece shows its still', v.includes('i.ytimg.com/vi/SB6vDhZRaxo/') && !v.includes('No picture'))
  const f = render({pieces: [{_id: 'f', title: 'File', videoSrc: 'https://video.rumeaudesign.co/v/a.mp4'}]})
  check('a self-hosted video piece shows its first frame', /<video[^>]+a\.mp4#t=0\.1/.test(f))
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
