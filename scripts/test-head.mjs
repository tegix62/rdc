/*
  Reads the BUILT HTML and asserts every page carries what it is supposed to.

  WHY THIS EXISTS SEPARATELY FROM test-meta.mjs

  test-meta.mjs proves the composition functions are right. It cannot prove the
  templates call them. Those are different failures, and the second one is the
  one that actually shipped: og:image was correct on the two templates that
  passed it and simply absent from the other nine pages, and nothing noticed for
  weeks because the audit measures bytes, LCP and CLS and never looks at <head>.

  So this checks the artefact. Every assertion here is something whose absence
  is invisible on the site:

    <title> carries the site name  a bookmark or a search result that says
                                   "About" and nothing else
    a meta description             and no two pages sharing one
    og:image                       a link pasted into Slack rendering as a bare
                                   text card
    a canonical                    the preview competing with the real site
    exactly one <h1>               /portfolio had none at all
    a skip link                    keyboard users tabbing the nav on every page

  Runs after `npm run build`, against dist/. No network: the build already did
  the fetching.

  Usage: node scripts/test-head.mjs [dir]     (default: dist)
*/
import {readdir, readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.resolve(root, process.argv[2] ?? 'dist')

const {check, failures} = checker()

// --- collect the built pages -------------------------------------------------
const pages = []
/*
  /rooms-admin/ is not a page of the site: it is the Rooms admin tool (a static
  app, public/rooms-admin/), noindex, behind Cloudflare Access. It has no
  title, description, canonical or structured data by design. Skipped by path,
  narrowly, the same way scripts/check-production-build.mjs skips it; any other
  HTML file is still a page.
*/
/* /parts/ (public/parts/, the tools' shared parts on one noindex page) is treated the same */
const ADMIN_TOOL = /(^|[\\/])(rooms-admin|parts)[\\/]/
const walk = async (d) => {
  for (const entry of await readdir(d, {withFileTypes: true})) {
    const full = path.join(d, entry.name)
    if (entry.isDirectory()) await walk(full)
    else if (entry.name.endsWith('.html') && !ADMIN_TOOL.test(path.relative(dir, full))) pages.push(full)
  }
}
try {
  await walk(dir)
} catch {
  console.log(`FAIL  no built output at ${path.relative(root, dir) || dir} - run \`npm run build\` first`)
  process.exit(1)
}
pages.sort()

if (!pages.length) {
  console.log(`FAIL  ${dir} contains no HTML`)
  process.exit(1)
}

const SITE_NAME_PATTERN = /Rumeau Design/i

/*
  Attribute values come out of the HTML escaped, and every value here is then
  pattern-matched - so they have to be decoded first.

  This is not hypothetical tidiness. It is the bug the checker shipped with:
  Astro escapes `&` in an attribute, so a Sanity image URL renders as
  `...w=1200&#38;h=630&#38;fm=jpg`, and the test for `[?&]fm=jpg` matched
  nothing. The checker reported every single og:image as not forced to JPEG.
  Found by pointing it at a hand-built correct page and requiring silence -
  see the note at the top of this file about why that step is not optional.

  Both the named and the numeric forms, because Astro has used `&#38;` and
  hand-written markup uses `&amp;`.
*/
const decode = (value) =>
  value == null
    ? value
    : value
        .replace(/&(?:amp|#38|#x26);/gi, '&')
        .replace(/&(?:quot|#34|#x22);/gi, '"')
        .replace(/&(?:apos|#39|#x27);/gi, "'")
        .replace(/&(?:lt|#60|#x3c);/gi, '<')
        .replace(/&(?:gt|#62|#x3e);/gi, '>')

const attr = (html, re) => {
  const m = html.match(re)
  return m ? decode(m[1]) : null
}
const meta = (html, name) =>
  attr(html, new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["']`, 'i')) ??
  attr(html, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${name}["']`, 'i'))

const docs = []
for (const file of pages) {
  const html = await readFile(file, 'utf8')
  docs.push({
    route: `/${path.relative(dir, file).replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '')}` || '/',
    file: path.relative(root, file),
    html,
    title: attr(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
    description: meta(html, 'description'),
    ogImage: meta(html, 'og:image'),
    ogTitle: meta(html, 'og:title'),
    ogSiteName: meta(html, 'og:site_name'),
    robots: meta(html, 'robots'),
    canonical: attr(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i),
    h1s: html.match(/<h1[\s>]/gi)?.length ?? 0,
    ogImageAlt: meta(html, 'og:image:alt'),
    ogImageWidth: meta(html, 'og:image:width'),
    ogImageHeight: meta(html, 'og:image:height'),
    twitterCard: meta(html, 'twitter:card'),
    twitterImageAlt: meta(html, 'twitter:image:alt'),
    /*
      Captured RAW, not through decode(). The contents of a <script> are not
      HTML-escaped, so running the entity decoder over them would rewrite any
      literal "&amp;" inside a JSON string value and produce JSON that differs
      from what the browser and Google actually parse - a checker corrupting its
      own evidence.
    */
    jsonLd: html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/i)?.[1] ?? null,
  })
}

console.log(`${docs.length} built pages in ${path.relative(root, dir) || dir}\n`)

const report = (list) => list.map((d) => d.route).join(', ')

// --- titles ------------------------------------------------------------------
const noTitle = docs.filter((d) => !d.title?.trim())
check('every page has a <title>', noTitle.length === 0, report(noTitle))

const titleMissingSite = docs.filter((d) => d.title && !SITE_NAME_PATTERN.test(d.title))
check('every <title> names the studio', titleMissingSite.length === 0, report(titleMissingSite) || `${docs.length} pages`)

/*
  The specific failure the suffix logic exists to avoid. The homepage's title IS
  the site name, so appending unconditionally prints it twice on the first page
  anyone sees.
*/
const doubled = docs.filter((d) => (d.title?.match(/Rumeau Design/gi)?.length ?? 0) > 1)
check('no <title> names the studio twice', doubled.length === 0, doubled.map((d) => `${d.route}: ${d.title}`).join(' | '))

// Stega markers in a title would be invisible here and wrong everywhere.
const contaminated = docs.filter((d) => /[​-‏⁠-⁤﻿]/.test(d.title ?? ''))
check('no <title> carries zero-width characters', contaminated.length === 0, report(contaminated))

// --- descriptions ------------------------------------------------------------
const noDesc = docs.filter((d) => !d.description?.trim())
check('every page has a meta description', noDesc.length === 0, report(noDesc))

/*
  The one that was actually broken: the old search blurb was empty on most projects,
  so every one of those pages shipped the layout's default and Google saw a site
  whose pages all describe themselves identically.

  The homepage and /portfolio are allowed to share nothing - they are checked
  the same as the rest. A duplicate here is a finding, not noise.
*/
const byDescription = new Map()
for (const d of docs) {
  if (!d.description) continue
  const list = byDescription.get(d.description) ?? []
  list.push(d.route)
  byDescription.set(d.description, list)
}
const dupes = [...byDescription.entries()].filter(([, routes]) => routes.length > 1)
check(
  'no two pages share a meta description',
  dupes.length === 0,
  dupes.map(([desc, routes]) => `"${desc.slice(0, 40)}…" on ${routes.join(' + ')}`).join(' | ') ||
    `${byDescription.size} distinct across ${docs.length} pages`,
)

// --- social ------------------------------------------------------------------
const noOgImage = docs.filter((d) => !d.ogImage)
check('every page has an og:image', noOgImage.length === 0, report(noOgImage))

const badOgImage = docs.filter((d) => d.ogImage && !/^https:\/\//.test(d.ogImage))
check('every og:image is an absolute https URL', badOgImage.length === 0, report(badOgImage))

/*
  A scraper rejects an animated WebP outright, and an auto-formatted animated
  source is exactly what it gets. Every card is forced to JPEG.
*/
const notJpeg = docs.filter((d) => d.ogImage?.includes('cdn.sanity.io') && !/[?&]fm=jpg(&|$)/.test(d.ogImage))
check('every Sanity og:image is forced to jpeg', notJpeg.length === 0, report(notJpeg))

/*
  og:image:alt describes the card to somebody who cannot see it - screen readers
  announce it on Slack and Mastodon. An og:image with no alt is the image
  equivalent of a bare <img>.
*/
const noOgAlt = docs.filter((d) => d.ogImage && !d.ogImageAlt?.trim())
check('every og:image has an alt', noOgAlt.length === 0, report(noOgAlt))

const noTwitterAlt = docs.filter((d) => d.ogImage && !d.twitterImageAlt?.trim())
check('every twitter:image has an alt', noTwitterAlt.length === 0, report(noTwitterAlt))

/*
  og:image:width and og:image:height, checked AGAINST the URL rather than merely
  for presence.

  Presence alone is the easy check and the useless one: the whole risk with these
  two tags is that they state a size the file does not have, which is worse than
  omitting them - a scraper that trusts them lays out a space the image does not
  fill. So the numbers are compared to the w and h in the image URL itself. If
  they ever disagree, one of them is lying and this says which.
*/
// Never throws: a URL this cannot parse is already reported by the absolute-https
// check above, and a checker that crashes reports nothing at all about the other
// twenty pages.
const askedSize = (url) => {
  try {
    const params = new URL(url).searchParams
    return {w: params.get('w'), h: params.get('h')}
  } catch {
    return {w: null, h: null}
  }
}

const sized = docs.filter((d) => d.ogImage?.includes('cdn.sanity.io'))
const missingSize = sized.filter((d) => !d.ogImageWidth || !d.ogImageHeight)
check('every Sanity og:image states its dimensions', missingSize.length === 0, report(missingSize))

const wrongSize = sized.filter((d) => {
  const {w, h} = askedSize(d.ogImage)
  return w !== d.ogImageWidth || h !== d.ogImageHeight
})
check(
  'the stated dimensions match the image URL',
  wrongSize.length === 0,
  wrongSize
    .map((d) => {
      const {w, h} = askedSize(d.ogImage)
      return `${d.route}: says ${d.ogImageWidth}x${d.ogImageHeight}, URL asks for ${w}x${h}`
    })
    .join(' | ') || `${sized.length} pages`,
)

const smallCard = docs.filter((d) => d.ogImage && d.twitterCard !== 'summary_large_image')
check('every page with an image asks for the large card', smallCard.length === 0, report(smallCard))

/*
  og:title sits directly above og:site_name in every social card, so restating
  the studio's name there prints it twice.

  Checked as "does not END with a separator and the site name", not as "contains
  a pipe". The first version tested for ' | ' and failed /collage, /merchfolio
  and /video - and a title like "Video | Motion Work" is not a defect at all.
  Testing for the pipe was testing for a symptom of the thing I had in mind
  rather than for the thing itself.

  The offending value is printed, not just the route. A check that says only
  which page is wrong makes the next person guess at why, which is how the
  animated-WebP diagnosis burned two wrong theories.

  Compared against the page's OWN og:site_name rather than a hardcoded name, so
  this and the strip in lib/meta.ts cannot disagree. A hardcoded /Rumeau Design/
  would flag a title ending "| Rumeau Design" while the code - which strips the
  full site name - could not remove it: a red gate with no fix available. Exact
  match only, deliberately. A near-miss slipping through is cheap; an
  unfixable failure is not.
*/
const restatesSite = (d) => {
  if (!d.ogTitle || !d.ogSiteName) return false
  const escaped = d.ogSiteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\s*[|–—·:-]\\s*${escaped}\\.?\\s*$`, 'i').test(d.ogTitle)
}
const suffixedShareTitle = docs.filter(restatesSite)
check(
  'no og:title restates the site name',
  suffixedShareTitle.length === 0,
  suffixedShareTitle.map((d) => `${d.route}: "${d.ogTitle}"`).join(' | ') || `${docs.length} pages`,
)

// --- canonicals --------------------------------------------------------------
const noCanonical = docs.filter((d) => !d.canonical)
check('every page has a canonical', noCanonical.length === 0, report(noCanonical))

// A canonical pointing at the preview host would let the preview compete with
// the real site for its own URLs.
const wrongHost = docs.filter((d) => d.canonical && !d.canonical.startsWith('https://rumeaudesign.co'))
check('every canonical points at the real domain', wrongHost.length === 0, report(wrongHost))

// A canonical has to be the address the host answers with a 200. Cloudflare
// Pages serves a directory page at /about/ and 308s /about to it, so a
// slashless canonical points at a redirect - which is what this site shipped
// until 25 Nov 2026, and Search Console split /portfolio and /portfolio/ into
// two pages over it. dist/404.html is a file, not a directory, and keeps no
// slash. The sitemap check below holds the sitemap to the same form.
const slashless = docs.filter((d) => {
  if (!d.canonical || d.route === '/404') return false
  return !new URL(d.canonical).pathname.endsWith('/')
})
check('every canonical has the trailing slash the host serves', slashless.length === 0, report(slashless))

// --- structure ---------------------------------------------------------------
/*
  /portfolio had no <h1> at all - the main surface of the site, opening onto a
  row of unlabelled controls with nothing naming the page.
*/
// /room-shell is an empty shell: the client script draws the room, and its
// heading, after room.json loads. Nothing is there to name at build time.
const DRAWN_LATER = new Set(['/room-shell'])
const noH1 = docs.filter((d) => d.h1s === 0 && !DRAWN_LATER.has(d.route))
check('every page has an <h1>', noH1.length === 0, report(noH1))

const manyH1 = docs.filter((d) => d.h1s > 1)
check('no page has more than one <h1>', manyH1.length === 0, manyH1.map((d) => `${d.route} has ${d.h1s}`).join(', '))

// WCAG 2.4.1. Comes from the layout, so its absence anywhere means a page is
// not using the layout.
const noSkip = docs.filter((d) => !d.html.includes('class="skip-link"'))
check('every page has a skip link', noSkip.length === 0, report(noSkip))

const noSkipTarget = docs.filter((d) => !d.html.includes('id="main-content"'))
check('every page has the skip target', noSkipTarget.length === 0, report(noSkipTarget))

// --- indexing ----------------------------------------------------------------
/*
  Two opposite mistakes, and both ship silently.

  On a PREVIEW build every page must be noindex, or it competes with
  rumeaudesign.co for duplicated copy. On a PRODUCTION build only the internal
  pages may be - a stray noindex on a real page removes it from Google and
  nothing on the site looks any different.
*/
const IS_PREVIEW = process.env.PUBLIC_IS_PREVIEW === 'true'
const INTERNAL = new Set(['/style-guide', '/room-shell'])
// Up close: the same work as /portfolio, one piece at a time, so
// deliberately noindex - /portfolio is the page that should rank (as
// /catalog was; scripts/check-production-build.mjs, NOINDEX_ALLOWED).
const VIEWS = new Set(['/portfolio/up-close'])
const indexable = docs.filter((d) => !/noindex/i.test(d.robots ?? ''))

if (IS_PREVIEW) {
  check('a preview build noindexes every page', indexable.length === 0, report(indexable))
} else {
  const leaked = docs.filter((d) => INTERNAL.has(d.route) && !/noindex/i.test(d.robots ?? ''))
  check('internal pages are noindexed', leaked.length === 0, report(leaked))
  const hidden = docs.filter((d) => !INTERNAL.has(d.route) && !VIEWS.has(d.route) && d.route !== '/404' && /noindex/i.test(d.robots ?? ''))
  check('no real page is accidentally noindexed', hidden.length === 0, report(hidden))
}

/*
  Google shows a small thumbnail beside a result unless a site opts in to a large
  one. For a portfolio the image IS the pitch, so the opt-in matters more here
  than the text snippet does - and being an opt-in, its absence is silent.
*/
if (!IS_PREVIEW) {
  const smallPreview = indexable.filter((d) => !/max-image-preview:large/.test(d.robots ?? ''))
  check('indexable pages opt in to large image previews', smallPreview.length === 0, report(smallPreview))
}

/*
  Pictures load through /img/ on the site's own address - Cloudflare keeps
  each one, so Sanity serves it once (functions/img/[[path]].ts and
  scripts/proxy-images.mjs). This used to check every page preconnected to
  cdn.sanity.io; loading straight from there is what spent the Sanity
  plan's bandwidth, so now a page that does it fails. <meta> tags and
  JSON-LD keep absolute Sanity addresses for other sites' crawlers.
*/
const direct = docs.filter((d) =>
  /<(img|source|video)\b[^>]*\s(src|srcset|poster)=["'][^"']*https:\/\/cdn\.sanity\.io/.test(d.html),
)
check('no page loads a picture straight from Sanity', direct.length === 0, report(direct))

// --- structured data ---------------------------------------------------------
/*
  WHY THIS IS CHECKED AT ALL

  The JSON-LD block was shipped and never verified beyond "a script tag exists".
  It is the single most breakable thing in the head: it is machine-only, so no
  amount of looking at the site reveals a fault, and one unescaped character
  anywhere in it invalidates the WHOLE block - not the field that contained it.
  A studio name with an apostrophe, a project title with a "</" in it, and every
  page silently stops carrying any structured data at all.

  So: it must parse, and it must contain the nodes it is supposed to.
*/
// Private pages (Layout privatePage) carry no structured data on purpose:
// nothing about a client room is for crawlers.
const PRIVATE = new Set(['/room-shell'])
const noJsonLd = docs.filter((d) => !d.jsonLd?.trim() && !PRIVATE.has(d.route))
check('every page emits a JSON-LD block', noJsonLd.length === 0, report(noJsonLd))

const parsed = new Map()
const unparseable = []
for (const d of docs) {
  if (!d.jsonLd?.trim()) continue
  try {
    parsed.set(d.route, JSON.parse(d.jsonLd))
  } catch (error) {
    unparseable.push(`${d.route}: ${error.message}`)
  }
}
check('every JSON-LD block is valid JSON', unparseable.length === 0, unparseable.join(' | ') || `${parsed.size} parsed`)

const typesOf = (graph) =>
  new Set((graph?.['@graph'] ?? []).map((node) => node?.['@type']).filter(Boolean))

const REQUIRED_NODES = ['Organization', 'WebSite', 'WebPage']
const missingNodes = [...parsed.entries()].filter(
  ([, graph]) => !REQUIRED_NODES.every((type) => typesOf(graph).has(type)),
)
check(
  'every page states Organization, WebSite and WebPage',
  missingNodes.length === 0,
  missingNodes.map(([route, graph]) => `${route}: has ${[...typesOf(graph)].join('+') || 'nothing'}`).join(' | '),
)

// The per-template nodes. A case study that lost its work node still looks
// perfect and no longer says who made the work or who it was for.
//
// THE FAMILY, NOT ONE NAME. This asked for the literal string 'CreativeWork'
// and the pages say 'VisualArtwork' - which is a SUBTYPE of CreativeWork and
// was chosen on purpose (see caseStudyNode: it tells a crawler this is a
// portfolio piece rather than writing about one). So the check has been red
// since that line was narrowed, for a page that got better rather than worse.
//
// A set, so narrowing the type again to something more specific still passes
// as long as it is a kind of creative work.
const WORK_TYPES = ['CreativeWork', 'VisualArtwork']
const workPages = [...parsed.entries()].filter(([route]) => route.startsWith('/work/'))
const noWorkNode = workPages.filter(([, graph]) => !WORK_TYPES.some((t) => typesOf(graph).has(t)))
check(
  `every case study states one of ${WORK_TYPES.join(' / ')}`,
  noWorkNode.length === 0,
  noWorkNode.map(([route, graph]) => `${route}: has ${[...typesOf(graph)].join('+') || 'nothing'}`).join(', ') ||
    `${workPages.length} pages`,
)

/*
  A CATEGORY PAGE IS NOT A POST.

  /blog/.+ matches /blog/category/typography as readily as /blog/some-post,
  so five listing pages were being asked to declare themselves BlogPostings -
  which would be a lie about what they are. They list posts; they are not
  one.

  This is the same shape of mistake as the slot check measuring a caption:
  the assertion was right about posts and wrong about what counts as one,
  and a check that is always red is a check nobody reads.
*/
const isCategoryListing = (route) => route.startsWith('/blog/category/')
const postPages = [...parsed.entries()].filter(
  ([route]) => /^\/blog\/.+/.test(route) && !isCategoryListing(route),
)
const noPostNode = postPages.filter(([, graph]) => !typesOf(graph).has('BlogPosting'))
check(
  'every blog post states a BlogPosting',
  noPostNode.length === 0,
  noPostNode.map(([route]) => route).join(', ') || `${postPages.length} pages`,
)

/*
  Breadcrumbs are required where a page sits inside something: a project
  under Portfolio, a post under Blog. The category listings are left out
  for now and that is a GAP, not a decision - they are nested too, and
  giving them a trail is a small win whenever someone is in there next.
*/
const noCrumbs = [...parsed.entries()]
  .filter(([route]) => route.startsWith('/work/') || (/^\/blog\/.+/.test(route) && !isCategoryListing(route)))
  .filter(([, graph]) => !typesOf(graph).has('BreadcrumbList'))
check('every nested page states a breadcrumb trail', noCrumbs.length === 0, noCrumbs.map(([route]) => route).join(', '))

/*
  Zero-width stega markers inside JSON-LD are the failure that broke the
  Portfolio filters, except the reader here is Google rather than a click
  handler - so it produces no symptom at all, just subtly wrong strings.
*/
const stegaInJsonLd = [...parsed.entries()].filter(([, graph]) =>
  /[​-‏⁠-⁤﻿]/.test(JSON.stringify(graph)),
)
check('no JSON-LD carries zero-width characters', stegaInJsonLd.length === 0, stegaInJsonLd.map(([route]) => route).join(', '))

/*
  The licence URL attached to every image must be a page that actually exists and
  can be crawled. Google requires it for the licensable-image markup to count,
  and more plainly: a licence nobody can reach is not a licence.

  Checked against the built output rather than assumed, because the page it points
  at was previously left out of the sitemap on the grounds that it was thin
  boilerplate - exactly the kind of page that gets deleted in a tidy-up.
*/
const licenceUrls = new Set()
for (const [, graph] of parsed) {
  for (const match of JSON.stringify(graph).matchAll(/"(?:license|acquireLicensePage)":"([^"]+)"/g)) {
    licenceUrls.add(match[1])
  }
}
const licenceRoutes = [...licenceUrls]
  .map((url) => {
    try {
      return new URL(url).pathname.replace(/(.)\/$/, '$1')
    } catch {
      return url
    }
  })
const builtRoutes = new Set(docs.map((d) => d.route))
const danglingLicence = licenceRoutes.filter((route) => !builtRoutes.has(route))
check(
  'the licence page every image points at was built',
  danglingLicence.length === 0,
  danglingLicence.join(', ') || [...licenceUrls].join(', ') || 'no licensable images on this build',
)

const licencePageIndexable = docs.find((d) => licenceRoutes.includes(d.route))
if (!IS_PREVIEW && licencePageIndexable) {
  check(
    'the licence page is indexable',
    !/noindex/i.test(licencePageIndexable.robots ?? ''),
    licencePageIndexable.route,
  )
}

// --- sitemap -----------------------------------------------------------------
/*
  Checked here rather than trusted, because this file now interpolates
  hand-written titles and query-string URLs into XML - and "Hug a Mug Coffeehouse
  & Ceramics Studio" contains a character that makes the whole document a parse
  error rather than a sitemap with one odd title in it. A broken sitemap does not
  degrade; Search Console rejects the file entirely.
*/
const sitemapPath = path.join(dir, 'sitemap.xml')
let sitemap = null
try {
  sitemap = await readFile(sitemapPath, 'utf8')
} catch {
  // Astro emits this route only on a full build; a partial dist is not a failure
  // of the sitemap itself.
  console.log('skip  sitemap.xml not in this build')
}

if (sitemap) {
  /*
    No XML parser in the standard library, so this asserts the property that
    actually breaks: a bare & that is not the start of an entity. That is the one
    the titles and the image URLs can introduce.
  */
  const bareAmp = sitemap.match(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi)
  check('sitemap has no unescaped ampersands', !bareAmp, bareAmp ? `${bareAmp.length} found` : 'clean')

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  check('sitemap lists URLs', locs.length > 0, `${locs.length} <loc> entries`)

  const relative = locs.filter((loc) => !loc.startsWith('https://'))
  check('every sitemap URL is absolute', relative.length === 0, relative.join(', '))

  // Trailing slashes must match the canonicals exactly or a crawler reads two
  // URLs for one page. This is the pair that silently drifted once already.
  const canonicals = new Set(docs.map((d) => d.canonical).filter(Boolean))
  const unmatched = locs.filter((loc) => !canonicals.has(loc))
  check(
    'every sitemap URL matches a page canonical exactly',
    unmatched.length === 0,
    unmatched.join(', ') || `${locs.length} URLs`,
  )

  const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1])
  const badLastmod = lastmods.filter((value) => !/^\d{4}-\d{2}-\d{2}$/.test(value))
  check('every lastmod is a W3C date', badLastmod.length === 0, badLastmod.join(', ') || `${lastmods.length} dated`)

  // A lastmod in the future is the shape a fabricated one takes, and crawlers
  // discount the field when they see it.
  const today = new Date().toISOString().slice(0, 10)
  const futureLastmod = lastmods.filter((value) => value > today)
  check('no lastmod is in the future', futureLastmod.length === 0, futureLastmod.join(', '))

  if (!IS_PREVIEW) {
    check('sitemap declares the image namespace', sitemap.includes('sitemap-image/1.1'), '')
    const imageLocs = [...sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1])
    check('sitemap declares project images', imageLocs.length > 0, `${imageLocs.length} images`)
    const badImage = imageLocs.filter((loc) => !loc.startsWith('https://cdn.sanity.io/'))
    check('every sitemap image is a CDN URL', badImage.length === 0, badImage.join(', '))
  }
}

/* a line an agent once wrote under the Blog heading and into the feed; Chris: get rid of that (2 Jan 2027) */
for (const file of ['blog/index.html', 'rss.xml']) {
  const built = await readFile(path.join(dir, file), 'utf8').catch(() => '')
  check(`${file} does not carry the old line`, !!built && !built.includes('Notes on heritage'))
}

console.log(failures() ? `\n${failures()} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures() ? 1 : 0)
