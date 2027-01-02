/*
  PAGES BESIDE THE BUILT SITE. Pages draws case studies and pages with the site's own components, run in the browser
  (studio/tools/pages/site; Astro calls that part experimental). The same made-up documents are built into a site and
  opened in Pages, and every block, picture and line of words must stand in the same place at the same size, at a
  computer's width and a phone's. An Astro update, or a change on one side only, fails here.
  Usage: node scripts/test-pages-site.mjs
*/
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {siteFromFile} from './lib/site-from-file.mjs'
import {buildTo} from './lib/bundle.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const engine = process.env.BROWSER ?? 'chromium'

const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const asset = (n, w = 800, h = 600) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-${w}x${h}-jpg`}})
const pic = (key, w, h) => ({_type: 'mediaImage', _key: key, image: asset(key, w, h)})
const words = 'Hand lettered marks for a small brewery, drawn large so that they hold up on a can, a crate and the side of a van. '
const sections = () => [
  {_type: 'mediaRowSection', _key: 'r1', heading: 'A row with a heading', items: [{...pic('a'), caption: [blk('c1', 'A caption under the first')]}, pic('b', 600, 800), {_type: 'mediaTextItem', _key: 'w', body: [blk('w1', words)]}]},
  {_type: 'textSection', _key: 'tx', heading: 'A heading on words', body: [blk('p1', words + words), blk('p2', words)]},
  {_type: 'mediaRowSection', _key: 'r2', panel: 'dark', items: [pic('c'), pic('d')]},
  {_type: 'mediaRowSection', _key: 'r3', edgeToEdge: true, items: [pic('e', 1600, 700)]},
  {_type: 'mediaRowSection', _key: 'r4', items: [pic('f', 600, 900)]},
  {_type: 'gridSection', _key: 'mo', tiles: ['m1', 'm2', 'm3'].map((k, i) => ({_type: 'gridPicture', _key: k, image: asset(k, 800, 600 + 100 * i)}))},
  {_type: 'gatherSection', _key: 'ga', pieces: ['pc1', 'pc2'].map((id) => ({_type: 'reference', _key: id, _ref: id}))},
  {_type: 'buttonSection', _key: 'bt', label: "Let's Work", link: '/contact'},
  {_type: 'contactFormSection', _key: 'cf'},
]
const piece = (id, w, h) => ({_id: id, _type: 'page', pageType: 'Grid Item', title: id, slug: {_type: 'slug', current: id}, mainImage: asset(id, w, h), thumbnailImage: asset(id, w, h), orderRank: id})
/* a post: one running column, and the same on a layout (made the way Shuffle makes it) */
const body = () => [
  {...blk('h', 'A heading in a post'), style: 'h2'}, blk('b1', words + words), {...asset('ia'), _key: 'ia'}, blk('b2', words),
  {...blk('l1', 'A line of a list'), listItem: 'bullet', level: 1}, {...blk('l2', 'Another'), listItem: 'bullet', level: 1}, {...blk('q', words), style: 'blockquote'},
  {_type: 'mediaRowSection', _key: 'pr', items: [{...pic('c'), caption: [blk('pc', 'Under it')]}, pic('d')]},
  {_type: 'buttonSection', _key: 'pb', label: "Let's Work", link: '/contact'},
  blk('b3', words),
]
const post = (id, slug, more) => ({_id: id, _type: 'blogPost', title: `The title of ${slug}`, slug: {_type: 'slug', current: slug}, category: 'Brand Identity', author: 'Chris', publishedAt: '2025-06-01T12:00:00Z', excerpt: 'What it says of itself.', mainImage: asset('hdr', 1200, 800), body: body(), ...more})
const laidFile = await buildTo('pages-site', 'laid.mjs', {stdin: {contents: `export {readingLayout} from '${root}/src/lib/layout/readingLayout.ts'
export {withHeader} from '${root}/src/lib/layout/postFlow.ts'
export {LATTICES} from '${root}/src/lib/layout/lattices.ts'
export {serializeLayout} from '${root}/src/lib/layout/spec.ts'`, resolveDir: root, loader: 'ts'}})
const L = await import(laidFile)
const laid = L.serializeLayout(L.readingLayout(L.withHeader(body(), asset('hdr', 1200, 800), 'x'), L.LATTICES.six, 11, null, new Set()))
const docs = [
  {_id: 'siteSettings', _type: 'siteSettings'},
  post('bp1', 'column'), post('bp2', 'laid', {layoutSpec: laid}),
  {_id: 'page-blog', _type: 'page', title: 'Blog', slug: {_type: 'slug', current: 'blog'}, sections: [{_type: 'textSection', _key: 'page-words', heading: 'Blog', body: [blk('i', words)]}, {_type: 'postListSection', _key: 'blog-posts'}]},
  {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Study', slug: {_type: 'slug', current: 'study'}, orderRank: 'a', accentColor: '#002a86', sections: sections()},
  {_id: 'pg1', _type: 'page', title: 'Plain', slug: {_type: 'slug', current: 'plain'}, sections: sections()},
  piece('pc1', 800, 600), piece('pc2', 600, 800),
]
const PAGES = [{id: 'cs1', at: '/work/study', name: 'case study'}, {id: 'pg1', at: '/plain', name: 'page'}, {id: 'page-blog', at: '/blog', name: 'Blog page'},
  /* a post's own page ends with more of the site (related work, more posts): Pages draws the post itself */
  {id: 'bp1', at: '/blog/column', name: 'post in one column', post: true}, {id: 'bp2', at: '/blog/laid', name: 'post on a layout', post: true}]
/* the computer's page in Pages in a 1440 window, and a phone */
const SIZES = [{name: 'computer', tool: {width: 1440, height: 900}, site: {width: 1344, height: 800}}, {name: 'phone', tool: {width: 390, height: 844}, site: {width: 390, height: 844}}]

const out = await mkdtemp(path.join(os.tmpdir(), 'pages-site-'))
await siteFromFile(root, docs, out)
const bundle = await buildPagesTool(root, 'pages-site')
const browser = await playwright[engine].launch()

const picture = (r) => {
  const [, w = 8, h = 6] = /-(\d+)x(\d+)\./.exec(r.request().url()) ?? []
  return r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8fa5e6"/></svg>`})
}
const TYPES = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml'}

/* Every block and what is in it, from the first block's top. Runs in the document that holds the drawing. */
const boxes = (doc, post) => {
  const all = [...doc.querySelectorAll(post ? 'article.blog-article :is(h1, h2, h3, p, li, blockquote, figure, figcaption, img, .blog-byline, .layout-post__cell, .work-section, .button)'
    : 'main :is(.work-section, .work-section :is(figure, figcaption, img, h1, h2, p, button, fieldset))')]
  const seen = all.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().width > 0)
  const top = seen[0]?.getBoundingClientRect().top ?? 0
  return seen.map((e) => {
    const r = e.getBoundingClientRect()
    return {what: `${e.tagName.toLowerCase()}.${e.classList[0] ?? ''} ${(e.textContent ?? '').trim().slice(0, 20)}`, box: [r.left, r.top - top, r.width, r.height].map(Math.round)}
  })
}
const settle = async (p) => { await p.waitForTimeout(1500) }

for (const size of SIZES) for (const page of PAGES) {
  const at = `${page.name}, ${size.name}`
  const site = await browser.newPage({viewport: size.site})
  await site.route('**/*', async (r) => {
    const url = new URL(r.request().url())
    if (url.host !== 'site.test' || url.pathname.startsWith('/img')) return picture(r)
    const file = path.join(out, path.extname(url.pathname) ? url.pathname : path.join(url.pathname, 'index.html'))
    try { await r.fulfill({status: 200, contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body: await readFile(file)}) } catch { await r.fulfill({status: 404, body: ''}) }
  })
  await site.goto(`https://site.test${page.at}`)
  await site.addStyleTag({content: '.card,.blog-article .prose{animation:none!important}'}) /* words fade up as they are scrolled to: compared where they come to rest */
  await site.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await document.fonts.ready })
  await settle(site)
  const built = await site.evaluate(`(${boxes})(document, ${!!page.post})`)

  const tool = await browser.newPage({viewport: size.tool, ...(size.name === 'phone' && engine !== 'firefox' ? {hasTouch: true, isMobile: true} : {})})
  await tool.route('**/*', (r) => (r.request().url() === 'https://tool.test/'
    ? r.fulfill({status: 200, contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.tool.height}px"></div>`})
    : picture(r)))
  await tool.goto('https://tool.test/')
  await tool.evaluate(([d, i]) => { window.__groq = true; window.__docs = d; window.__assets = []; window.__route = {docId: i} }, [Object.fromEntries(docs.map((d) => [d._id, d])), page.id])
  await tool.addScriptTag({content: bundle})
  if (!(await tool.waitForSelector('[data-page][data-drawn]', {timeout: 20000}).catch(() => null))) { check(`${at}: Pages draws it with the site's own drawing`, false); await site.close(); await tool.close(); continue }
  await settle(tool)
  const inPages = await tool.evaluate(`(${boxes})(document.querySelector('iframe[data-site]').contentDocument, ${!!page.post})`)

  check(`${at}: the built page has its blocks`, built.length > (page.id === 'page-blog' ? 5 : 12), String(built.length))
  check(`${at}: Pages draws as many things as the site`, inPages.length === built.length, `${inPages.length} ${built.length}`)
  const off = built.map((b, i) => ({b, t: inPages[i]})).filter(({b, t}) => !t || b.box.some((n, k) => Math.abs(n - t.box[k]) > 1))
  check(`${at}: each stands where the site has it, at its size`, off.length === 0, off.slice(0, 6).map(({b, t}) => `\n      ${b.what} site ${b.box} Pages ${t?.what === b.what ? '' : t?.what + ' '}${t?.box}`).join(''))
  /* the drawing read again while a piece is carried out of place: the outlines stay where the piece belongs */
  if (page.post || page.id === 'page-blog') { await site.close(); await tool.close(); continue }
  const outlines = () => tool.evaluate(() => JSON.stringify([[...document.querySelectorAll('[data-row]')].map((r) => [r.style.top, r.querySelector('[data-item]')?.style.left]), [...document.querySelector('iframe[data-site]').contentDocument.querySelectorAll('[data-k]')].map((e) => e.style.top)]))
  const held = await outlines()
  await tool.evaluate(() => { const d = document.querySelector('iframe[data-site]').contentDocument; d.querySelectorAll('[data-k]')[1].style.translate = '12px -17px'; d.querySelector('img').dispatchEvent(new Event('load')) })
  await settle(tool)
  check(`${at}: read while a piece is carried, the outlines stay`, (await outlines()) === held, `${held} ${await outlines()}`)
  await site.close(); await tool.close()
}

await browser.close()
await rm(out, {recursive: true, force: true})
done()
