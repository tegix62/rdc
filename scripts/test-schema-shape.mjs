/*
  Checks the Studio schema is internally consistent, without running Studio.

  Why this exists: the schema was reorganised into tabs, collapsed fieldsets and
  conditional fields, and every one of those is a *reference* that can dangle.
  A field saying `fieldset: 'delivery'` whose parent never declares a fieldset
  called `delivery`, or `group: 'page'` where no such group exists, is valid
  JavaScript and a broken Studio. `npm run build` on the site would not notice
  either, because the site never loads the schema.

  There is no sandbox here that can run Studio, so these are the assertions that
  would otherwise have to be checked by opening it and clicking around.

  What it checks:

    fieldsets    every `fieldset:` names one its parent declares
    groups       every `group:` names one the document declares
    ink mode     the print-mode radio only appears where print mode can apply
    removed      the five dead fields really are gone
    hidden       page-only fields on caseStudy carry a `hidden` predicate, and
                 the tile fields deliberately do not
    alt          every image field still offers alt text

  Usage: node scripts/test-schema-shape.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadSchemaTypes} from './lib/load-schema.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const types = await loadSchemaTypes(root)
const byName = new Map(types.map((t) => [t.name, t]))

let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

/*
  Walk every field of every type, including fields nested inside objects and
  array members, carrying the parent along so a fieldset reference can be
  resolved against whoever declares it.
*/
function walk(node, visit, parent = null, trail = []) {
  if (!node || typeof node !== 'object') return
  const here = [...trail, node.name ?? node.type ?? '?']
  if (parent) visit(node, parent, here)
  for (const child of node.fields ?? []) walk(child, visit, node, here)
  for (const member of node.of ?? []) walk(member, visit, node, here)
}

// --- fieldsets and groups resolve -------------------------------------------
const danglingFieldsets = []
const danglingGroups = []
for (const type of types) {
  walk(type, (field, parent, trail) => {
    if (field.fieldset) {
      const declared = (parent.fieldsets ?? []).some((f) => f.name === field.fieldset)
      if (!declared) danglingFieldsets.push(`${trail.join('.')} -> '${field.fieldset}'`)
    }
    if (field.group) {
      const groups = Array.isArray(field.group) ? field.group : [field.group]
      // Groups are declared on the document, which is the root of this walk.
      const declared = (type.groups ?? []).map((g) => g.name)
      for (const g of groups) {
        if (!declared.includes(g)) danglingGroups.push(`${trail.join('.')} -> '${g}'`)
      }
    }
  })
}
check(
  'every fieldset reference resolves',
  danglingFieldsets.length === 0,
  danglingFieldsets.join(' | ') || 'no dangling fieldsets',
)
check(
  'every group reference resolves',
  danglingGroups.length === 0,
  danglingGroups.join(' | ') || 'no dangling groups',
)

// --- print-mode treatment only where print mode can apply -------------------
/*
  Print mode is a switch on /portfolio and nowhere else, so the treatment can
  only ever change a grid tile. It used to be on ~20 image fields, including
  archiveMark - which IS the hand-drawn print version.
*/
const INK_ALLOWED = new Set(['caseStudy.thumbnail', 'caseStudy.mainImage'])
const inkFound = []
for (const type of types) {
  walk(type, (field, _parent, trail) => {
    if ((field.fields ?? []).some((f) => f.name === 'inkMode')) {
      inkFound.push(trail.join('.'))
    }
  })
}
const inkUnexpected = inkFound.filter((p) => !INK_ALLOWED.has(p))
check(
  'print-mode treatment only on tile images',
  inkUnexpected.length === 0,
  inkUnexpected.length ? `also on: ${inkUnexpected.join(', ')}` : inkFound.join(', '),
)

// --- compression is still available everywhere, just folded away ------------
const imagesMissingCompression = []
const imagesMissingAlt = []
for (const type of types) {
  walk(type, (field, _parent, trail) => {
    if (field.type !== 'image') return
    const names = (field.fields ?? []).map((f) => f.name)
    // The favicon is shown by the browser at 32px and never goes through the
    // site's image pipeline, so it legitimately has neither.
    if (trail.join('.') === 'siteSettings.favicon') return
    if (!names.includes('noRecompress')) imagesMissingCompression.push(trail.join('.'))
    if (!names.includes('alt')) imagesMissingAlt.push(trail.join('.'))
  })
}
check(
  'every image still offers the compression toggle',
  imagesMissingCompression.length === 0,
  imagesMissingCompression.join(', ') || 'all of them',
)
check(
  'every image still offers alt text',
  imagesMissingAlt.length === 0,
  imagesMissingAlt.join(', ') || 'all of them',
)

// --- the dead fields are gone ----------------------------------------------
const REMOVED = [
  ['caseStudy', 'featured'],
  ['blogPost', 'featured'],
  ['blogPost', 'color'],
  ['blogPost', 'length'],
  ['siteSettings', 'navLinks'],
  /* nothing on the site read these any more (the Site tab, 25 Dec) */
  ...['heroVideo', 'heroBackground', 'featuredWorkHeading', 'processVideoSrc', 'processVideoPoster', 'processVideoPlayback', 'clientLogos', 'checklist', 'closerPrefix', 'closerBold', 'closerSuffix'].map((f) => ['siteSettings', f]),
]
const stillPresent = REMOVED.filter(([t, f]) =>
  (byName.get(t)?.fields ?? []).some((x) => x.name === f),
).map(([t, f]) => `${t}.${f}`)
check(
  'the dead fields are removed',
  stillPresent.length === 0,
  stillPresent.join(', ') || 'featured x2, color, length, navLinks, eleven of Site Settings',
)

// --- conditional visibility on caseStudy -----------------------------------
/*
  62 of 75 documents are Grid Items, which have no page. Anything that can only
  appear on a project page must carry a `hidden` predicate; the fields a tile
  actually uses must NOT, or a Grid Item would lose the form it needs.

  mainImage is deliberately in the second list: the grid falls back to it when
  there is no thumbnail, so on some Grid Items it is the only image there is.
*/
/*
  heroVideo and heroVideoSrc are not page-only any more: on a grid item they
  make the piece a video (the Video panel on its Tile tab) - see TILE_ALWAYS.
*/
const PAGE_ONLY = [
  'heroVideoFile', 'heroVideoWebm', 'heroVideoPlayback',
  'headline', 'subtitle', 'oneLineSummary', 'summary', 'resultStat',
  // creditsText left this list in December 2026: a piece may carry its own credits (see caseStudy.ts).
  'client', 'clientLogo', 'sections',
  'body', 'servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid',
  'filmEmbed', 'accentColor',
]
const TILE_ALWAYS = [
  'title', 'slug', 'pageType', 'category', 'thumbnail', 'mainImage',
  'archiveMark', 'heroTile', 'assetType', 'tileTreatment',
  // A grid item that is a video. Chris: "it would be nice if these could become grid items".
  'heroVideo', 'heroVideoSrc',
]
const csFields = new Map((byName.get('caseStudy')?.fields ?? []).map((f) => [f.name, f]))

const missingHidden = PAGE_ONLY.filter((n) => csFields.has(n) && !csFields.get(n).hidden)
const wronglyHidden = TILE_ALWAYS.filter((n) => csFields.has(n) && csFields.get(n).hidden)
check(
  'page-only fields are hidden on a Grid Item',
  missingHidden.length === 0,
  missingHidden.join(', ') || `${PAGE_ONLY.length} fields`,
)
check(
  'fields a tile needs are never hidden',
  wronglyHidden.length === 0,
  wronglyHidden.join(', ') || `${TILE_ALWAYS.length} fields`,
)

/*
  And the predicates actually do what they claim, rather than merely existing.
  Called with a Grid Item and with a Case Study.
*/
const asGrid = {pageType: 'Grid Item'}
const asStudy = {pageType: 'Case Study'}
const badPredicate = PAGE_ONLY.filter((n) => {
  const f = csFields.get(n)
  if (!f || typeof f.hidden !== 'function') return false
  // Legacy fields also hide while empty (stage 1), so give them a value.
  const value = ['body', 'servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid'].includes(n)
    ? [{_key: 'a'}]
    : n === 'filmEmbed' ? 'https://youtu.be/x' : undefined
  return !(f.hidden({document: asGrid, value}) === true && f.hidden({document: asStudy, value}) === false)
})
check(
  'those predicates hide on Grid Item and show on Case Study',
  badPredicate.length === 0,
  badPredicate.join(', ') || 'verified by calling each one',
)

// parentBrand is the inverse: only a Grid Item has a parent.
const pb = csFields.get('parentBrand')
check(
  'parentBrand is hidden on a Case Study instead',
  typeof pb?.hidden === 'function' &&
    pb.hidden({document: asStudy}) === true &&
    pb.hidden({document: asGrid}) === false,
)

/*
  CAPTIONS CAN HOLD A LINK, AND THE MIGRATION KNOWS WHICH TYPES.

  scripts/migrate-captions-to-rich-text.mjs converts the caption on exactly
  three block types. If one of them were switched back to a string, or a
  fourth gained a rich caption the script does not know, the dataset and the
  schema would disagree - which is the state a Studio marks invalid. So the
  two lists are held together here.
*/
// videoSection went in stage 4 (converted to media rows).
const CAPTION_TYPES = ['mediaImage', 'mediaVideo']
for (const name of CAPTION_TYPES) {
  const cap = (byName.get(name)?.fields ?? []).find((f) => f.name === 'caption')
  const block = cap?.of?.find((m) => m.type === 'block')
  const link = block?.marks?.annotations?.find((a) => a.name === 'link')
  check(
    `${name}.caption is rich text with a link`,
    cap?.type === 'array' && Boolean(link),
    cap ? `type ${cap.type}` : 'no caption field',
  )
  check(
    `${name}.caption offers no bold, italic or lists`,
    (block?.marks?.decorators ?? []).length === 0 && (block?.lists ?? []).length === 0,
  )
}
const strayRichCaptions = types
  .filter((t) => !CAPTION_TYPES.includes(t.name))
  .flatMap((t) => (t.fields ?? []).filter((f) => f.name === 'caption' && f.type === 'array').map(() => t.name))
check(
  'no other type has a rich caption the migration does not convert',
  strayRichCaptions.length === 0,
  strayRichCaptions.join(', ') || 'none',
)

/*
  THE CREDITS PANEL IS ONE FIELD.

  It replaced a collaborator list and two Principal Type fields, and
  scripts/migrate-credits-to-rich-text.mjs removed those from every
  document. If one came back in the schema, Studio would offer two places
  to write the same credit and the page would only ever show one of them.
*/
const creditsText = csFields.get('creditsText')
const creditsBlock = creditsText?.of?.find((m) => m.type === 'block')
check(
  'credits are one rich field with bold and a link',
  creditsText?.type === 'array' &&
    (creditsBlock?.marks?.decorators ?? []).some((d) => d.value === 'strong') &&
    (creditsBlock?.marks?.annotations ?? []).some((a) => a.name === 'link'),
)
const oldCredits = ['credits', 'principalType', 'principalTypeUrl'].filter((n) => csFields.has(n))
check('the three old credits fields are gone', oldCredits.length === 0, oldCredits.join(', ') || 'none')

// --- stage 1 form layout -----------------------------------------------------
/*
  Studio stage 1 (docs/superpowers/specs/2026-12-01-studio-overhaul-design.md).
  A project opens on Page (title, intro, page builder); a piece opens on its
  own short form; everything else is under Tile & details.

  Sanity opens a group marked `default` even when that group is hidden, which
  would open a piece on an empty Page tab. So no group is marked default: with
  none, Sanity opens the first group that is not hidden, and the order below
  makes that Page for a project and Piece for anything else. Declaring
  `all-fields` ourselves keeps the All fields tab, last.

  "Anything else" includes a document with no pageType: the site treats that
  as a tile (it only builds pages where pageType == "Case Study"), and so do
  the field predicates above.
*/
const csType = byName.get('caseStudy')
const csGroups = csType?.groups ?? []
check(
  'caseStudy groups are page, piece, details, all-fields',
  JSON.stringify(csGroups.map((g) => [g.name, g.title])) ===
    JSON.stringify([['page', 'Page'], ['piece', 'Piece'], ['details', 'Tile & details'], ['all-fields', 'All fields']]),
  csGroups.map((g) => g.name).join(', '),
)
check('no caseStudy group is marked default', csGroups.every((g) => !g.default))

check('caseStudy reopens a valid tab after Page Type changes', typeof csType?.components?.input === 'function')

const groupHidden = (name, document) => {
  const g = csGroups.find((x) => x.name === name)
  return typeof g?.hidden === 'function' ? g.hidden({document}) : Boolean(g?.hidden)
}
const asNone = {}
check(
  'page and details show on a Case Study only',
  ['page', 'details'].every(
    (n) => groupHidden(n, asStudy) === false && groupHidden(n, asGrid) === true && groupHidden(n, asNone) === true,
  ),
)
check(
  'piece shows on everything but a Case Study',
  groupHidden('piece', asStudy) === true && groupHidden('piece', asGrid) === false && groupHidden('piece', asNone) === false,
)
check(
  'all-fields is never hidden',
  [asStudy, asGrid, asNone].every((d) => groupHidden('all-fields', d) === false),
)

const inGroup = (g) =>
  (csType?.fields ?? []).filter((f) => (Array.isArray(f.group) ? f.group : [f.group]).includes(g)).map((f) => f.name)
const piece = inGroup('piece')
check(
  'a piece starts with its seven fields (Sub-brand after Belongs to)',
  JSON.stringify(piece.slice(0, 7)) === JSON.stringify(['title', 'slug', 'mainImage', 'category', 'parentBrand', 'subBrand', 'assetType']),
  piece.slice(0, 7).join(', '),
)
const INTRO = ['headline', 'subtitle', 'summary', 'client', 'clientLogo', 'resultStat']
check(
  'Page is the folded intro, the page builder, the closing image (title under Tile & details)',
  JSON.stringify(inGroup('page')) === JSON.stringify([...INTRO, 'layoutSpec', 'sections', 'closingImage']),
  inGroup('page').join(', '),
)
check(
  'the intro fields share one collapsed Intro panel',
  INTRO.every((n) => csFields.get(n)?.fieldset === 'intro') &&
    (csType?.fieldsets ?? []).some((f) => f.name === 'intro' && f.title === 'Intro' && f.options?.collapsed === true),
)
check('the page builder is still called Page Builder', /Page Builder/.test(csFields.get('sections')?.title ?? ''))
check(
  'the old tabs are gone',
  !csGroups.some((g) => ['tile', 'credits', 'seo', 'legacy'].includes(g.name)),
)

// Legacy fields (stage 4): Webflow-import text and grids that the site shows
// on no project. Hidden in Studio for good; their stored data is left alone
// (clearing it would rewrite ~70 documents for no visible change).
const LEGACY = ['body', 'servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid']
check('legacy fields are hidden for good', LEGACY.every((n) => csFields.get(n)?.hidden === true), LEGACY.filter((n) => csFields.get(n)?.hidden !== true).join(', ') || LEGACY.join(', '))
// Removed in stage 4: empty in every document, and Tags had no documents.
check('the two slow Sanity hero uploads are gone', ['heroVideoFile', 'heroVideoWebm'].every((n) => !csFields.has(n)))
// Restored after the stage 4 review: empty, but features Chris asked for -
// the self-hosted (R2) video link for a hero or a video piece, and the
// manual fix for a mis-sorted merch tile.
check('the self-hosted video link and merch placement stay', csFields.has('heroVideoSrc') && csFields.has('merchPlacement'))
check('the Tag type is gone', !byName.has('tag'))
check('no empty fieldset is left behind', !(csType?.fieldsets ?? []).some((f) => f.name === 'heroUploads'))

// --- stage 1 block menus ------------------------------------------------------
/*
  Every block a page builder holds must be classified on purpose: addable,
  behind "Rarely used", or retired (still rendered, never added). And no
  retired type may leave `of`, or the projects that use it stop rendering.
  The lists live in studio/lib/blockMenu.ts; they are restated here so a
  change to them is a change to this test too.
*/
{
  const ADDABLE = ['textSection', 'mediaRowSection', 'buttonSection', 'embed', 'contactFormSection', 'gridSection', 'gatherSection', 'workSection']
  const RARE = ['achievementsSection', 'videoHeroSection', 'statCalloutSection', 'aestheticRangeSection']
  const RETIRED = ['layoutSection']
  /* Home's and Blog's own pieces (src/lib/homeBlocks.ts): on pages only, never offered in a menu */
  const HOME = ['homeTopSection', 'homeRowSection', 'homeWorkSection', 'homeEndSection', 'postListSection']
  const GONE = ['fullImageSection', 'mediaTextSection', 'videoSection', 'twoUpSection', 'threeUpSection', 'imageTextSection']
  check('the retired block types are gone from the schema', GONE.every((t) => !byName.has(t)), GONE.filter((t) => byName.has(t)).join(', ') || 'all six')
  const blogBody = (byName.get('blogPost')?.fields ?? []).find((f) => f.name === 'body')
  check('and from blog posts', !(blogBody?.of ?? []).some((m) => GONE.includes(m.type)))
  for (const typeName of ['caseStudy', 'page']) {
    const field = (byName.get(typeName)?.fields ?? []).find((f) => f.name === 'sections')
    const members = (field?.of ?? []).map((m) => m.type)
    const unclassified = members.filter((m) => [ADDABLE, RARE, RETIRED, ...(typeName === 'page' ? [HOME] : [])].filter((l) => l.includes(m)).length !== 1)
    check(`${typeName}.sections: every block is classified once`, unclassified.length === 0, unclassified.join(', ') || members.length + ' blocks')
    check(`${typeName}.sections: uses the block menu input`, typeof field?.components?.input === 'function')
  }
}

// --- stage 1 blog post ---------------------------------------------------------
// A post opens on Write (header image, title, the post itself); the rest is
// under Details, most of it folded into More.
{
  const bp = byName.get('blogPost')
  const bpFields = bp?.fields ?? []
  const bpField = (n) => bpFields.find((f) => f.name === n)
  const ofGroup = (g) => bpFields.filter((f) => (Array.isArray(f.group) ? f.group : [f.group]).includes(g)).map((f) => f.name)
  check(
    'blogPost groups are Write (default) and Details',
    JSON.stringify((bp?.groups ?? []).map((g) => [g.name, g.title, Boolean(g.default)])) ===
      JSON.stringify([['write', 'Write', true], ['details', 'Details', false]]),
  )
  check('Write holds header image, title, post', JSON.stringify(ofGroup('write')) === JSON.stringify(['mainImage', 'title', 'body']), ofGroup('write').join(', '))
  const MORE = ['thumbnailImage', 'metaDescription', 'slug', 'layoutSpec', 'author', 'audioNarration']
  check(
    'Details holds category, excerpt, date, then More',
    JSON.stringify(ofGroup('details')) === JSON.stringify(['category', 'excerpt', 'publishedAt', ...MORE]),
    ofGroup('details').join(', '),
  )
  check(
    'More is one collapsed panel',
    MORE.every((n) => bpField(n)?.fieldset === 'more') &&
      (bp?.fieldsets ?? []).some((f) => f.name === 'more' && f.title === 'More' && f.options?.collapsed === true),
  )
  check('author starts as Chris Rumeau', bpField('author')?.initialValue === 'Chris Rumeau')
  const date = bpField('publishedAt')?.initialValue
  check(
    'date starts as today',
    typeof date === 'function' && /^\d{4}-\d{2}-\d{2}T/.test(date()) && Math.abs(Date.parse(date()) - Date.now()) < 60000,
  )
  // The excerpt warns past 160 characters. Probed with a stand-in Rule that
  // records what the validation asks for.
  const calls = []
  const R = new Proxy({}, {get: (_t, k) => (...a) => (calls.push([k, ...a]), R)})
  bpField('excerpt')?.validation?.(R)
  check(
    'excerpt warns past 160 characters',
    calls.some(([k, n]) => k === 'max' && n === 160) && calls.some(([k]) => k === 'warning'),
    JSON.stringify(calls),
  )
}

// --- stage 2: a media row can hold text ----------------------------------------
{
  const row = byName.get('mediaRowSection')
  const items = (row?.fields ?? []).find((f) => f.name === 'items')
  check(
    'a media row holds images, videos and text',
    JSON.stringify((items?.of ?? []).map((m) => m.type)) === JSON.stringify(['mediaImage', 'mediaVideo', 'mediaTextItem']),
    (items?.of ?? []).map((m) => m.type).join(', '),
  )
  const t = byName.get('mediaTextItem')
  const body = (t?.fields ?? []).find((f) => f.name === 'body')
  const blk = body?.of?.find((m) => m.type === 'block')
  check(
    'text has headings, bold, italic, lists and links',
    JSON.stringify((blk?.styles ?? []).map((x) => x.value)) === JSON.stringify(['normal', 'h2', 'h3', 'h4', 'blockquote']) &&
      ['strong', 'em'].every((v) => (blk?.marks?.decorators ?? []).some((d) => d.value === v)) &&
      (blk?.marks?.annotations ?? []).some((a) => a.name === 'link') &&
      (blk?.lists ?? []).length === 2,
  )
  const notes = (t?.fields ?? []).find((f) => f.name === 'notes')
  check('notes are pictures', notes?.type === 'array' && notes.of?.every((m) => m.type === 'image'))
}

// --- stage 2: the add menu shows thumbnails ------------------------------------
{
  const {existsSync} = await import('node:fs')
  for (const typeName of ['caseStudy', 'page']) {
    const field = (byName.get(typeName)?.fields ?? []).find((f) => f.name === 'sections')
    const views = field?.options?.insertMenu?.views ?? []
    check(`${typeName}.sections: add menu offers grid and list`, JSON.stringify(views.map((v) => v.name)) === JSON.stringify(['grid', 'list']))
  }
  const offered = ['mediaRowSection', 'textSection', 'gridSection', 'achievementsSection', 'videoHeroSection', 'statCalloutSection', 'aestheticRangeSection']
  const missing = offered.filter((n) => !existsSync(path.join(root, 'studio/static/blocks', `${n}.svg`)))
  check('every offered block has its picture', missing.length === 0, missing.join(', ') || `${offered.length} pictures`)
}

// --- stage 2: rows in the page builder list show as pictures -------------------
{
  const row = byName.get('mediaRowSection')
  check('a row in the list is drawn as itself', typeof row?.components?.preview === 'function')
  check('its preview receives the items and settings', ['items', 'rowLayout', 'cellShape', 'panel'].every((k) => k in (row?.preview?.select ?? {})))
}

// The row's items list stays in the form but out of sight (it is what opens
// an item's editor); its field component hides it.
{
  const items = (byName.get('mediaRowSection')?.fields ?? []).find((f) => f.name === 'items')
  check('the items list is kept, hidden', typeof items?.components?.field === 'function')
}
// Every kind of row item has the Back to row bar.
check(
  'row items carry a Back to row button',
  ['mediaImage', 'mediaVideo', 'mediaTextItem'].every((n) => typeof byName.get(n)?.components?.input === 'function'),
)

// --- intro stuff folded away (Chris: "get right to page builder", "to the text") --
{
  check('a project keeps its title under Tile & details', JSON.stringify(csFields.get('title')?.group) === JSON.stringify(['piece', 'details']))
  const bp = byName.get('blogPost')
  const bpf = (n) => (bp?.fields ?? []).find((f) => f.name === n)
  check(
    "a post's title and header image fold into one panel",
    ['mainImage', 'title'].every((n) => bpf(n)?.fieldset === 'heading') &&
      (bp?.fieldsets ?? []).some((f) => f.name === 'heading' && f.title === 'Title & header image' && f.options?.collapsed === true),
  )
  const pg = byName.get('page')
  const PAGE_INTRO = ['title', 'slug', 'seoDescription', 'heading', 'heroImage', 'heroAlt']
  check(
    "a page's title and intro fold into one panel",
    PAGE_INTRO.every((n) => (pg?.fields ?? []).find((f) => f.name === n)?.fieldset === 'intro') &&
      (pg?.fieldsets ?? []).some((f) => f.name === 'intro' && f.title === 'Title & intro' && f.options?.collapsed === true),
  )
  for (const t of ['caseStudy', 'page']) {
    const sec = (byName.get(t)?.fields ?? []).find((f) => f.name === 'sections')
    check(`${t}: the page builder shows ten blocks before "Show all"`, sec?.options?.collapseItemsAfter === 10)
  }
}

// A video item's own preview carries a picture (Chris: YouTube videos showed
// "a blank thumbnail, just blue text"): poster, else a provider still, else
// its first frame.
{
  const mv = byName.get('mediaVideo')
  const sel = mv?.preview?.select ?? {}
  check('a video preview selects its link, file and poster', ['url', 'videoSrc', 'videoPoster'].every((k) => k in sel))
  const yt = mv?.preview?.prepare?.({url: 'https://youtu.be/SB6vDhZRaxo'})
  check('a YouTube video preview has a picture', typeof yt?.media === 'function' || (yt?.media && typeof yt.media === 'object'))
  const poster = {asset: {_ref: 'image-abc-10x10-jpg'}}
  check('a poster wins', mv?.preview?.prepare?.({url: 'https://youtu.be/x', videoPoster: poster})?.media === poster)
}

// A project or piece previews with the site's tile picture too.
{
  const pv = csType?.preview
  const pic = (doc) => pv?.prepare?.(doc)?.media
  const t = {asset: {_ref: 'image-t-1x1-jpg'}}
  const m = {asset: {_ref: 'image-m-1x1-jpg'}}
  check('preview: tile picture first', pic({thumbnail: t, mainImage: m}) === t)
  check('preview: main image when the tile picture is empty', pic({thumbnail: {}, mainImage: m}) === m && pic({mainImage: m}) === m)
  check('preview: tile picture when the main image is empty', pic({thumbnail: t, mainImage: {_type: 'image'}}) === t)
  check('preview: a video piece with no picture shows its still', typeof pic({heroVideo: 'https://youtu.be/SB6vDhZRaxo'}) === 'function')
}

// --- how much lighter did the form actually get? ---------------------------
const visibleOnGrid = (byName.get('caseStudy')?.fields ?? []).filter(
  (f) => !(typeof f.hidden === 'function' && f.hidden({document: asGrid})),
).length
const visibleOnStudy = (byName.get('caseStudy')?.fields ?? []).filter(
  (f) => !(typeof f.hidden === 'function' && f.hidden({document: asStudy})),
).length
console.log(
  `\ncaseStudy form: ${visibleOnGrid} fields on a Grid Item, ` +
    `${visibleOnStudy} on a Case Study (was 31 for both)`,
)

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
