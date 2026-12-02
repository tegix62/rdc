/*
  Studio's row miniature (studio/components/rowEditor/RowMiniature.tsx),
  rendered with real React to static HTML. Nobody can log into Studio from a
  sandbox, so this is how the miniature's proportions get checked at all:

    equal slots   every item flex 1 1 0 at the slot's shape
    by shape      each item grows by its own shape; text by the average
    no picture    a labelled placeholder, never a broken image
    video         its poster, else its own first frame (#t=0.1)

  Usage: node scripts/test-row-miniature.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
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

const outdir = path.join(root, 'node_modules', '.cache', 'row-miniature-test')
await mkdir(outdir, {recursive: true})
const entry = path.join(outdir, 'entry.tsx')
const {writeFileSync} = await import('node:fs')
writeFileSync(
  entry,
  `import {renderToStaticMarkup} from 'react-dom/server'
   import {createElement} from 'react'
   import {RowThumb} from ${JSON.stringify(path.join(root, 'studio/components/rowEditor/RowThumb.tsx'))}
   import {RowMiniature} from ${JSON.stringify(path.join(root, 'studio/components/rowEditor/RowMiniature.tsx'))}
   export const thumb = (props) => renderToStaticMarkup(createElement(RowThumb, {projectId: 'p', dataset: 'd', ...props}))
   export const render = (props) => renderToStaticMarkup(createElement(RowMiniature, {projectId: 'p', dataset: 'd', selected: null, onSelect() {}, onOpen() {}, onMove() {}, onStep() {}, ...props}))`,
)
const outfile = path.join(outdir, 'mini.mjs')
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  // react-dom/server is CommonJS and requires Node built-ins.
  banner: {js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);"},
  nodePaths: [path.join(root, 'studio/node_modules')],
  // One React: Studio's. The site has its own copy at the root, and two
  // copies in one bundle break hooks.
  alias: {
    react: path.join(root, 'studio/node_modules/react'),
    'react-dom': path.join(root, 'studio/node_modules/react-dom'),
  },
  // The miniature imports a file helper from VideoPosterPicker, which pulls
  // in Studio; stub everything Sanity, as the schema loader does.
  plugins: [
    {
      name: 'stub-sanity',
      setup(b) {
        b.onResolve({filter: /^(sanity|@sanity\/)/}, (a) => ({path: a.path, namespace: 'stub'}))
        b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'module.exports = new Proxy({}, {get: () => () => null})', loader: 'js'}))
      },
    },
  ],
  logLevel: 'warning',
})
const {render, thumb} = await import(`${outfile}?t=${Date.now()}`)

const img = (k, w, h) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: `image-abc-${w}x${h}-jpg`}}})
const text = {_type: 'mediaTextItem', _key: 't', body: [{_type: 'block', children: [{_type: 'span', text: 'The brief'}]}]}

const eq = render({items: [img('a', 800, 1000), img('b', 1000, 1000), text], rowLayout: 'fit', cellShape: '4 / 5'})
check('equal slots: every item shares the row', (eq.match(/flex:1 1 0/g) ?? []).length === 3)
check('equal slots: the slot shape', (eq.match(/aspect-ratio:0\.8\b/g) ?? []).length === 3)

const shaped = render({items: [img('a', 800, 1000), img('b', 1000, 1000), text]})
check('by shape: items grow by their shape', /flex:0\.8 1 0/.test(shaped) && /flex:1 1 0/.test(shaped))
check('by shape: text takes the average (0.9)', /flex:0\.9 1 0/.test(shaped))
check('text shows its first line', shaped.includes('The brief'))

const empty = render({items: [{_type: 'mediaImage', _key: 'x'}]})
check('a missing picture is a labelled placeholder', empty.includes('add a picture') && !/<img/.test(empty))

const vid = render({items: [{_type: 'mediaVideo', _key: 'v', videoSrc: 'https://img.example/clip.mp4'}]})
check('a video with no poster shows its first frame', /<video[^>]+clip\.mp4#t=0\.1/.test(vid))
const yt = render({items: [{_type: 'mediaVideo', _key: 'y', url: 'https://youtu.be/abcdefgh'}]})
check('a YouTube link shows its still', yt.includes('i.ytimg.com/vi/abcdefgh'))

check('every item has a numbered drag handle', (eq.match(/Drag to move item/g) ?? []).length === 3)
check('an empty row says how to start', render({items: []}).includes('An empty row'))

// The page builder's list (stage 2): each row shown as a small picture of
// itself, 44px tall, so the page's order reads at a glance. Not interactive.
{
  const t = thumb({items: [img('a', 800, 1000), img('b', 1000, 1000), text]})
  check('thumb: items at their shape, 44px tall', /width:35\.2px/.test(t) && /width:44px/.test(t) && /width:39\.6px/.test(t), (t.match(/width:[\d.]+px/g) ?? []).join(' '))
  check('thumb: no drag handles, nothing to tab to', !t.includes('Drag to move') && !t.includes('tabindex'))
  const te = thumb({items: [img('a', 800, 1000), img('b', 1000, 1000)], rowLayout: 'fit', cellShape: '1 / 1'})
  check('thumb: equal slots share the slot shape', (te.match(/width:44px/g) ?? []).length === 2)
  check('thumb: an empty row says so', thumb({items: []}).includes('Empty row'))
}

// Video stills from every common YouTube and Vimeo address (Chris: "the
// YouTube ones don't" show a thumbnail).
{
  const id = 'dQw4w9WgXcQ'
  const forms = [
    `https://www.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/watch?si=abc123&v=${id}&t=10s`,
    `https://youtube.com/watch?app=desktop&v=${id}`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}?si=xyz`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/live/${id}?feature=share`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `youtube.com/watch?v=${id}`,
  ]
  const missed = forms.filter((u) => !render({items: [{_type: 'mediaVideo', _key: 'y', url: u}]}).includes(`i.ytimg.com/vi/${id}/`))
  check('every YouTube address gets its still', missed.length === 0, missed.join(' | '))
  const vimeo = render({items: [{_type: 'mediaVideo', _key: 'v', url: 'https://vimeo.com/76979871'}]})
  check('a Vimeo address gets a still', vimeo.includes('vumbnail.com/76979871'))
  const vimeoPlayer = render({items: [{_type: 'mediaVideo', _key: 'v', url: 'https://player.vimeo.com/video/76979871?h=abc'}]})
  check('a Vimeo player address too', vimeoPlayer.includes('vumbnail.com/76979871'))
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
