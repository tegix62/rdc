/*
  Studio's corner mark (studio/components/StudioLogo.tsx). Sanity draws it on
  the sign-in screen too, where there is no signed-in source to read the
  favicon from - reading it there threw and took the sign-in screen down
  (stage 3 review). Rendered here with the Sanity client unavailable, it must
  fall back to the drawn "RDC" mark instead of throwing.
  Usage: node scripts/test-studio-logo.mjs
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
const dir = path.join(root, 'studio', 'node_modules', '.cache', 'studio-logo-test')
await mkdir(dir, {recursive: true})
const entry = path.join(dir, 'entry.tsx')
await writeFile(
  entry,
  `import {renderToStaticMarkup} from 'react-dom/server'
   import {createElement} from 'react'
   import {StudioLogo} from ${JSON.stringify(path.join(root, 'studio/components/StudioLogo.tsx'))}
   export const render = () => renderToStaticMarkup(createElement(StudioLogo))`,
)
const outfile = path.join(dir, 'logo.mjs')
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  banner: {js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);"},
  plugins: [{name: 'no-source', setup(b) {
    // What Sanity does on the sign-in screen: useClient throws for want of a source.
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: "export function useClient() { throw new Error('Could not find source context') }",
      loader: 'js',
    }))
  }}],
  logLevel: 'warning',
})
const {render} = await import(`${outfile}?t=${Date.now()}`)
let html = ''
let threw = null
try {
  html = render()
} catch (e) {
  threw = e
}
check('no source: the mark does not throw', threw === null, threw?.message)
check('no source: the drawn RDC mark shows', html.includes('>RDC<'))

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
