/*
  Any page at its address (src/pages/[slug].astro). First: the list of taken addresses (src/lib/pageAddresses.ts)
  holds everything in src/pages, public, functions and _redirects. Then a whole site build with made-up documents
  added to a copy of the published dataset (read only), served by a stand-in for @sanity/client that answers the
  site's own queries with groq-js. Needs studio/node_modules (groq-js). Usage: node scripts/test-page-addresses.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {build as astroBuild} from 'astro'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const dir = path.join(root, 'node_modules', '.cache', 'page-addresses')
await mkdir(dir, {recursive: true})

await build({entryPoints: [path.join(root, 'src/lib/pageAddresses.ts')], outfile: path.join(dir, 'list.mjs'), format: 'esm', logLevel: 'error'})
const {TAKEN_ADDRESSES, addressFree} = await import(path.join(dir, 'list.mjs'))
for (const folder of ['src/pages', 'public', 'functions']) {
  const names = (await readdir(path.join(root, folder))).filter((n) => !n.startsWith('[')).map((n) => n.replace(/\.(astro|ts)$/, ''))
  const missing = names.filter((n) => !TAKEN_ADDRESSES.has(n))
  check(`every name in ${folder} is taken`, !missing.length, missing.join())
}
const redirects = (await readFile(path.join(root, 'public/_redirects'), 'utf8')).split('\n').filter((l) => l.startsWith('/')).map((l) => l.split(/\s+/)[0].split('/')[1]).filter(Boolean)
const unlisted = [...new Set(redirects)].filter((n) => !TAKEN_ADDRESSES.has(n))
check('every address _redirects sends elsewhere is taken', !unlisted.length, unlisted.join())
check('ms-paint and home are taken, a new address is free', !addressFree('ms-paint') && !addressFree('home') && !addressFree('Portfolio') && !addressFree('a/b') && !addressFree('') && addressFree('my-new-page'))

/* the published documents, read only, plus the made-up ones */
const res = execFileSync('curl', ['-sS', '--fail', '--max-time', '60', '-G', 'https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production', '--data-urlencode', 'query=*'], {maxBuffer: 1 << 28})
const slug = (current) => ({_type: 'slug', current})
const words = (t) => ({_type: 'block', _key: t.slice(0, 6), style: 'normal', markDefs: [], children: [{_type: 'span', _key: 's', text: t, marks: []}]})
const page = (id, title, address, more = {}) => ({_id: id, _type: 'page', _createdAt: '2026-01-01T00:00:00Z', _updatedAt: '2026-01-02T00:00:00Z', title, slug: slug(address), ...more})
const made = [
  page('t1', 'Made Up Page', 'made-up-page', {seoDescription: 'Made up for a test', sections: [{_type: 'textSection', _key: 'a', heading: 'A heading', body: [words('Words on a made up page')]}]}),
  page('t2', 'Same Address', 'made-up-page'),
  page('t3', 'NOT THE PORTFOLIO', 'portfolio'),
  page('t4', 'Bare Page', 'bare-page'),
  page('t5', 'Slashed', 'a/b'),
  {_id: 't6', _type: 'caseStudy', pageType: 'Case Study', _createdAt: '2026-01-01T00:00:00Z', _updatedAt: '2026-01-02T00:00:00Z', title: 'Only A Title', slug: slug('only-a-title')},
  {_id: 't7', _type: 'blogPost', _createdAt: '2026-01-01T00:00:00Z', _updatedAt: '2026-01-02T00:00:00Z', title: 'Only A Post Title', slug: slug('only-a-post-title'), publishedAt: '2026-01-02T00:00:00Z', body: []},
]
const data = path.join(dir, 'data.json')
await writeFile(data, JSON.stringify([...JSON.parse(res).result, ...made]))
const stub = path.join(dir, 'client.mjs')
await writeFile(stub, `import {readFileSync} from 'node:fs'
import {parse, evaluate} from ${JSON.stringify(path.join(root, 'studio/node_modules/groq-js/dist/index.js'))}
const dataset = JSON.parse(readFileSync(${JSON.stringify(data)}, 'utf8'))
export const createClient = (config) => ({config: () => config, fetch: async (q, params = {}) => (await evaluate(parse(q, {params}), {dataset, params})).get()})
`)
const out = path.join(dir, 'dist')
await astroBuild({root, outDir: out, logLevel: 'error', vite: {resolve: {alias: {'@sanity/client': stub}}}})

const read = (p) => readFile(path.join(out, p), 'utf8')
const made1 = await read('made-up-page/index.html')
check('a normal page builds: its heading, its blocks, its description', made1.includes('>Made Up Page</h1>') && made1.includes('Words on a made up page') && made1.includes('content="Made up for a test"') && /<title>Made Up Page \| /.test(made1))
check('no "coming soon" on a new page, and two pages at one address are one page', !/coming soon/i.test(made1) && !made1.includes('Same Address'))
check('a page with no blocks builds', (await read('bare-page/index.html')).includes('>Bare Page</h1>') && !/coming soon/i.test(await read('bare-page/index.html')))
check('a page at /portfolio is skipped', !(await read('portfolio/index.html')).includes('NOT THE PORTFOLIO'))
check('/ms-paint is still a 404', !existsSync(path.join(out, 'ms-paint')) && !existsSync(path.join(out, 'ms-paint.html')))
check('an address with a slash is skipped', !existsSync(path.join(out, 'a')))
check('a case study with only a title builds', (await read('work/only-a-title/index.html')).includes('Only A Title'))
check('a post with only a title builds', (await read('blog/only-a-post-title/index.html')).includes('Only A Post Title'))
const map = await read('sitemap.xml')
check('the new pages are in the sitemap once, the skipped ones are not', map.split('/made-up-page<').length + map.split('/made-up-page/<').length === 3 && /\/bare-page\/?</.test(map) && !/ms-paint|\/a\/b/.test(map) && map.split(/\/portfolio\/?</).length === 2)
const stray = (await readdir(out)).filter((n) => !TAKEN_ADDRESSES.has(n.replace(/\.html$/, '')) && !['made-up-page', 'bare-page'].includes(n))
check('everything else at the top of the built site is a taken address', !stray.length, stray.join())
console.log(failures ? `${failures} FAILED` : 'all passed')
process.exit(failures ? 1 : 0)
