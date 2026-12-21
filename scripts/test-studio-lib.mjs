/*
  The decisions inside Studio that are plain data in, data out, kept in
  studio/lib/ so they can be checked here without running Studio:

    navTools     which tools the top bar shows, in what order, under what name
    blockMenu    which page-builder blocks can be added, and which sit behind
                 the small "Rarely used" button

  Loaded through the same esbuild stubs as the schema (scripts/lib/load-schema.mjs).

  Usage: node scripts/test-studio-lib.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadStudioModule} from './lib/load-schema.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// --- navTools ----------------------------------------------------------------
{
  const {arrangeTools, TOOL_ORDER} = await loadStudioModule(root, 'studio/lib/navTools.ts')
  const input = [
    {name: 'vision', title: 'Vision'},
    {name: 'bulk-sketches', title: 'Bulk Sketch'},
    {name: 'alt-text', title: 'Alt text'},
    {name: 'presentation', title: 'Presentation'},
    {name: 'fonts', title: 'Fonts'},
    {name: 'layouts', title: 'Layouts'},
    {name: 'mystery', title: 'Mystery'},
    {name: 'structure', title: 'Structure'},
    {name: 'pages', title: 'Pages'},
  ]
  const before = JSON.stringify(input)
  const out = arrangeTools(input, 145)
  const names = out.map((t) => t.name)

  check('TOOL_ORDER is the agreed six', same(TOOL_ORDER, ['structure', 'pages', 'rooms', 'presentation', 'alt-text', 'bulk-sketches']))
  check('vision, fonts and layouts are dropped', !names.includes('vision') && !names.includes('fonts') && !names.includes('layouts'), names.join(', '))
  check(
    'known tools in TOOL_ORDER, unknown ones after',
    same(names, ['structure', 'pages', 'presentation', 'alt-text', 'bulk-sketches', 'mystery']),
    names.join(', '),
  )
  check('pages is second and called Pages', names[1] === 'pages' && out[1].title === 'Pages', names.join(', '))
  const title = (n, list = out) => list.find((t) => t.name === n)?.title
  check('presentation is called Click to edit', title('presentation') === 'Click to edit')
  check('bulk sketch is called Sketches', title('bulk-sketches') === 'Sketches')
  check('alt text shows its count', title('alt-text') === 'Alt text · 145', title('alt-text'))
  check('no count at zero', title('alt-text', arrangeTools(input, 0)) === 'Alt text')
  check('no count while unknown', title('alt-text', arrangeTools(input, null)) === 'Alt text')
  check('input is not mutated', JSON.stringify(input) === before)
}

// --- blockMenu ---------------------------------------------------------------
{
  const {splitBlockTypes, ADDABLE_BLOCKS, RARELY_USED_BLOCKS, RETIRED_BLOCKS} = await loadStudioModule(
    root,
    'studio/lib/blockMenu.ts',
  )
  check('addable blocks', same(ADDABLE_BLOCKS, ['textSection', 'mediaRowSection', 'gridSection', 'gatherSection']))
  check(
    'rarely used blocks',
    same(RARELY_USED_BLOCKS, ['achievementsSection', 'videoHeroSection', 'statCalloutSection', 'aestheticRangeSection']),
  )
  check('the layout block is retired: still drawn, never offered', same(RETIRED_BLOCKS, ['layoutSection']))
  const all = [...ADDABLE_BLOCKS, ...RARELY_USED_BLOCKS, ...RETIRED_BLOCKS]
  check('the three lists do not overlap', new Set(all).size === all.length)

  const of = ['videoHeroSection', 'fullImageSection', 'gridSection', 'mediaRowSection', 'mysterySection', 'statCalloutSection', 'textSection'].map(
    (name) => ({name}),
  )
  const {addable, rare} = splitBlockTypes(of)
  check('addable keeps input order', same(addable.map((t) => t.name), ['gridSection', 'mediaRowSection', 'textSection']))
  check('rare keeps input order', same(rare.map((t) => t.name), ['videoHeroSection', 'statCalloutSection']))
  check('retired and unlisted are in neither', ![...addable, ...rare].some((t) => ['fullImageSection', 'mysterySection'].includes(t.name)))
}

// --- formGroups ----------------------------------------------------------------
// Final review: switching Page Type hides the tab Chris is on, and Sanity
// then shows no tab and no fields. groupToReopen names the tab to fall back to.
{
  const {groupToReopen} = await loadStudioModule(root, 'studio/lib/formGroups.ts')
  const g = (names, selected) => names.map((name) => ({name, selected: name === selected}))
  check('nothing to do while a visible tab is selected', groupToReopen(g(['piece', 'all-fields'], 'piece')) === null)
  check('a piece whose tab vanished reopens on Piece', groupToReopen(g(['piece', 'all-fields'], undefined)) === 'piece')
  check('a project whose tab vanished reopens on Page', groupToReopen(g(['page', 'details', 'all-fields'], undefined)) === 'page')
  check('no groups, nothing to do', groupToReopen([]) === null)
}

// --- rowOrder ------------------------------------------------------------------
// Reordering a media row's items by key, never by an index from an old render.
{
  const {moveByKey, moveStep} = await loadStudioModule(root, 'studio/lib/rowOrder.ts')
  const items = ['a', 'b', 'c', 'd'].map((k) => ({_key: k}))
  const before = JSON.stringify(items)
  const keys = (list) => list.map((i) => i._key).join('')
  check('move by key to a position', keys(moveByKey(items, 'd', 1)) === 'adbc', keys(moveByKey(items, 'd', 1)))
  check('targets are clamped', keys(moveByKey(items, 'a', 99)) === 'bcda' && keys(moveByKey(items, 'd', -5)) === 'dabc')
  check('an unknown key changes nothing', keys(moveByKey(items, 'z', 0)) === 'abcd' && moveByKey(items, 'z', 0) !== items)
  check('step right', keys(moveStep(items, 'b', 1)) === 'acbd')
  check('step left', keys(moveStep(items, 'b', -1)) === 'bacd')
  check('a step past either end changes nothing', keys(moveStep(items, 'a', -1)) === 'abcd' && keys(moveStep(items, 'd', 1)) === 'abcd')
  check('inputs are not mutated', JSON.stringify(items) === before)
}

// --- stage 2: thumbnail add menu and /split -------------------------------------
{
  const {blockPreviewUrl, ADDABLE_BLOCKS, RARELY_USED_BLOCKS, RETIRED_BLOCKS} = await loadStudioModule(root, 'studio/lib/blockMenu.ts')
  check(
    'every offered block has a thumbnail',
    [...ADDABLE_BLOCKS, ...RARELY_USED_BLOCKS].every((n) => blockPreviewUrl(n) === `/static/blocks/${n}.svg`),
  )
  check('retired blocks have none', RETIRED_BLOCKS.every((n) => blockPreviewUrl(n) === undefined))
  const {SLASH_COMMANDS, slashBlock} = await loadStudioModule(root, 'studio/components/slashCommands.ts')
  const split = slashBlock('split')
  check('/split makes a media row', SLASH_COMMANDS.split === 'mediaRowSection' && split?._type === 'mediaRowSection')
  check(
    '/split starts as a picture and words',
    JSON.stringify((split?.items ?? []).map((i) => i._type)) === JSON.stringify(['mediaImage', 'mediaTextItem']) &&
      split.items.every((i) => typeof i._key === 'string' && i._key.length > 0) &&
      split.rowLayout === 'fit',
  )
  check('/split keys are fresh each time', slashBlock('split').items[0]._key !== slashBlock('split').items[0]._key)
  check('other commands insert a bare block', JSON.stringify(slashBlock('row')) === JSON.stringify({_type: 'mediaRowSection'}))
  // Stage 4: /image and /video used to insert retired blocks; now a row of one.
  const one = (name) => slashBlock(name)
  check('/image makes a row of one picture', one('image')?._type === 'mediaRowSection' && one('image').items?.length === 1 && one('image').items[0]._type === 'mediaImage' && Boolean(one('image').items[0]._key))
  check('/video makes a row of one video', one('video')?._type === 'mediaRowSection' && one('video').items?.[0]?._type === 'mediaVideo')
  check('no command inserts a retired block', Object.values(SLASH_COMMANDS).every((t) => !['fullImageSection', 'videoSection', 'mediaTextSection'].includes(t)))
}

// --- back out of a row item --------------------------------------------------
// Chris: opening an image or video in a row had "no easy quick click back out".
// Each item gets a Back to row button, which reopens the row's own path.
{
  const {rowPathOf} = await loadStudioModule(root, 'studio/lib/rowOrder.ts')
  const row = ['sections', {_key: 'r1'}]
  check('an item path leads back to its row', JSON.stringify(rowPathOf([...row, 'items', {_key: 'i1'}])) === JSON.stringify(row))
  check('anything else has no row', rowPathOf(['title']) === null && rowPathOf([]) === null)
}

// The row editor draws these itself, so the form below it must not repeat
// them (Chris: the drawing and Sanity's own item grid "seem repetitive").
{
  const {ROW_SETTINGS_REPLACED, MAX_ROW_ITEMS} = await loadStudioModule(root, 'studio/lib/rowOrder.ts')
  // The items field must stay in the form, only out of sight: Sanity draws an
  // item's editor from that list, so leaving it out made items impossible to
  // open (found by Chris on the trial Studio).
  check('the chips replace layout, slot and panel - not the items', same([...ROW_SETTINGS_REPLACED].sort(), ['cellShape', 'panel', 'rowLayout']))
  check('a row takes four items at most', MAX_ROW_ITEMS === 4)
}

// --- stage 3: pieces ---------------------------------------------------------
{
  const P = await loadStudioModule(root, 'studio/lib/pieces.ts')
  const merged = P.mergeDrafts([{_id: 'b', title: 'Bee'}, {_id: 'a', title: 'Old'}, {_id: 'drafts.a', title: 'New'}])
  check('a draft wins over its published copy', merged.length === 2 && merged.find((p) => p._id === 'a')?.title === 'New')
  check('pieces sort by title', same(merged.map((p) => p.title), ['Bee', 'New']))
  const pieces = [
    {_id: '1', title: 'Café sign', category: 'Brand Identity', assetType: 'Identity / Brand Sheet', brand: 'Hug a Mug'},
    {_id: '2', title: 'Skull tee', category: 'Merch & Apparel', assetType: 'Apparel', brand: 'Dumpstat'},
    {_id: '3', title: 'Hoodie', category: 'Merch & Apparel', assetType: 'Apparel', brand: 'Dumpstat'},
  ]
  const ids = (list) => list.map((p) => p._id).join('')
  check('empty search shows everything', ids(P.matchPieces(pieces, {query: ''})) === '123')
  check('search matches a brand', ids(P.matchPieces(pieces, {query: 'dumpstat'})) === '23')
  check('search matches an asset type', ids(P.matchPieces(pieces, {query: 'brand sheet'})) === '1')
  check('search ignores accents', ids(P.matchPieces(pieces, {query: 'cafe'})) === '1')
  check('category and search combine', ids(P.matchPieces(pieces, {category: 'Merch & Apparel', query: 'hood'})) === '3')
  const d = P.duplicateSlugs([{_id: 'a', slug: 'x'}, {_id: 'b', slug: 'x'}, {_id: 'c', slug: 'y'}, {_id: 'd'}, {_id: 'e'}])
  check('duplicate addresses are found', d.has('x') && !d.has('y') && d.size === 1)
  check('a title from a filename', P.titleFromFilename('Dark_Dominion-hoodie BACK (2).webp') === 'Dark Dominion hoodie back', P.titleFromFilename('Dark_Dominion-hoodie BACK (2).webp'))
  check('an address from a title', P.slugify('Hug a Mug — Cup!') === 'hug-a-mug-cup' && P.slugify('Dark Dominion hoodie back') === 'dark-dominion-hoodie-back')
  check('category chips', same(P.CATEGORY_CHIPS, ['Brand Identity', 'Merch & Apparel', 'Typography', 'Illustration', 'Photography']))
}

// Stage 3 review: a partly failed upload says what happened.
{
  const {addSummary} = await loadStudioModule(root, 'studio/lib/pieces.ts')
  check('all added', addSummary({added: 3, total: 3}) === 'Added 3 pieces as drafts.')
  check('one added says nothing', addSummary({added: 1, total: 1}) === '')
  check(
    'a failure part-way says how many and which',
    addSummary({added: 1, total: 3, failed: 'b.jpg', error: 'Network'}) === 'Added 1 of 3. Could not add b.jpg (Network); the rest were not sent.',
  )
}

// Sorting the gallery (Chris: "A-Z, default, most recently edited").
{
  const {sortPieces, SORTS} = await loadStudioModule(root, 'studio/lib/pieces.ts')
  const ps = [
    {_id: 'a', title: 'Bravo', _updatedAt: '2026-11-01T00:00:00Z', _createdAt: '2026-01-03T00:00:00Z'},
    {_id: 'b', title: 'alpha', _updatedAt: '2026-12-01T00:00:00Z', _createdAt: '2026-01-01T00:00:00Z'},
    {_id: 'c', title: 'Charlie', _updatedAt: '2026-10-01T00:00:00Z', _createdAt: '2026-01-02T00:00:00Z'},
  ]
  const before = JSON.stringify(ps)
  const ids = (list) => list.map((p) => p._id).join('')
  check('sorts offered: A-Z, recently edited, newest', same(SORTS.map((x) => x.value), ['az', 'edited', 'newest']) && SORTS[0].label === 'A–Z')
  check('A-Z ignores capitals', ids(sortPieces(ps, 'az')) === 'bac')
  check('recently edited first', ids(sortPieces(ps, 'edited')) === 'bac')
  check('newest added first', ids(sortPieces(ps, 'newest')) === 'acb')
  check('an unknown sort falls back to A-Z', ids(sortPieces(ps, 'zzz')) === 'bac')
  check('sorting does not change the list it was given', JSON.stringify(ps) === before)
}

// Publish reads at a glance (Chris: "its all some shade of grey so i can't
// really tell when i can and cant do smth"): solid navy when there is
// something to publish, pale and outlined when there is not.
{
  const {readFileSync} = await import('node:fs')
  const look = readFileSync(path.join(root, 'studio/components/StudioLook.tsx'), 'utf8')
  check(
    'Publish is solid navy when it can be pressed',
    /\[data-testid="action-publish"\]:not\(\[data-ui="MenuItem"\]\):not\(\[data-disabled="true"\]\):not\(:disabled\)\s*\{[^}]*background:\s*#002885/.test(look),
  )
  check(
    'and pale with an outline when it cannot',
    /\[data-testid="action-publish"\]:not\(\[data-ui="MenuItem"\]\)\[data-disabled="true"\][^{]*\{[^}]*opacity:\s*0?\.\d+/.test(look),
  )
}

// The gallery shows the same picture the site's tile does (src/lib/image.ts
// tileImage): the tile picture if it has an asset, else the main image. An
// empty main image no longer hides a real tile picture (Chris: pieces that
// used the old Grid image showed blank).
{
  const {PIECES_QUERY} = await loadStudioModule(root, 'studio/lib/pieces.ts')
  check('gallery picture: tile picture first, only if it has an asset', /select\(\s*defined\(thumbnail\.asset\)\s*=>\s*thumbnail\s*,\s*defined\(mainImage\.asset\)\s*=>\s*mainImage\s*\)/.test(PIECES_QUERY), PIECES_QUERY)
  check('no plain coalesce of the two', !/coalesce\(mainImage, thumbnail\)/.test(PIECES_QUERY))
  check('the query also reads the piece\'s video', /"videoUrl":\s*heroVideo/.test(PIECES_QUERY) && /"videoSrc":\s*heroVideoSrc/.test(PIECES_QUERY))
}

// A page opens on its Layout view; the form is the Page tab (Chris, 20 Dec).
{
  // structure.ts imports whole panes; their code is not under test, so they are stood in for by a marker.
  const {build} = await import('esbuild')
  const {mkdtemp} = await import('node:fs/promises')
  const {tmpdir} = await import('node:os')
  const out = path.join(await mkdtemp(path.join(tmpdir(), 'structure-')), 'structure.mjs')
  await build({
    entryPoints: [path.join(root, 'studio/structure.ts')], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
    plugins: [{name: 'panes', setup(b) {
      b.onResolve({filter: /(\/(FontsTool|PiecesPane|PostLayoutView)|^@sanity\/orderable-document-list|^rxjs)$/}, (a) => ({path: a.path, namespace: 'pane'}))
      b.onLoad({filter: /.*/, namespace: 'pane'}, () => ({contents: 'export const FontsPane = () => null; export const PiecesPane = () => null; export const PostLayoutView = () => null; export const orderableDocumentListDeskItem = () => null; export const map = () => null', loader: 'js'}))
    }}],
  })
  const {defaultDocumentNode} = await import(out)
  const chain = (rec) => { return {...rec, id(v) { return chain({...rec, vid: v}) }, title(v) { return chain({...rec, vtitle: v}) }} }
  const S = {
    document: () => ({unchanged: true, views: (v) => ({views: v})}),
    view: {form: () => chain({kind: 'form'}), component: (c) => chain({kind: 'component', c})},
  }
  for (const type of ['caseStudy', 'page', 'blogPost']) {
    const views = defaultDocumentNode(S, {schemaType: type}).views
    check(`${type}: two views`, views?.length === 2)
    check(`${type}: the Layout view comes first`, views?.[0]?.vid === 'layout' && views?.[0]?.vtitle === 'Layout' && views?.[0]?.kind === 'component')
    check(`${type}: the form is the Page tab`, views?.[1]?.kind === 'form' && views?.[1]?.vtitle === 'Page')
  }
  for (const type of ['siteSettings', 'contactForm', 'layout']) {
    check(`${type}: no views set`, defaultDocumentNode(S, {schemaType: type}).unchanged === true)
  }
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
