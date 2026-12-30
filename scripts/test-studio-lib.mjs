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
import {checker} from './lib/check.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const {check, done} = checker()
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// --- navTools ----------------------------------------------------------------
{
  const {arrangeTools, TOOL_ORDER} = await loadStudioModule(root, 'studio/lib/navTools.ts')
  const input = [
    {name: 'vision', title: 'Vision'},
    {name: 'fonts', title: 'Fonts'},
    {name: 'layouts', title: 'Layouts'},
    {name: 'mystery', title: 'Mystery'},
    {name: 'structure', title: 'Structure'},
    {name: 'rooms', title: 'Rooms'},
    {name: 'pieces', title: 'Pieces'},
    {name: 'pages', title: 'Pages'},
    {name: 'site', title: 'Site'},
  ]
  const before = JSON.stringify(input)
  const out = arrangeTools(input)
  const names = out.map((t) => t.name)

  check('TOOL_ORDER is the four tabs, Pages first', same(TOOL_ORDER, ['pages', 'pieces', 'rooms', 'site']))
  check('vision, fonts and layouts are dropped, and Structure is reached by Edit, not from the bar', !['vision', 'fonts', 'layouts', 'structure'].some((n) => names.includes(n)), names.join(', '))
  check('known tools in TOOL_ORDER, unknown ones after', same(names, ['pages', 'pieces', 'rooms', 'site', 'mystery']), names.join(', '))
  check('input is not mutated', JSON.stringify(input) === before)
  /* Studio opens on the first tool of its config, not of the bar */
  const {readFileSync} = await import('node:fs')
  const config = readFileSync(path.join(root, 'studio/sanity.config.ts'), 'utf8')
  check('Click to edit is gone (Pages types on the page itself)', !/presentationTool/.test(config))
  check('Studio opens on Pages: it is first in the config', /tools: \(prev\) => \[pagesTool, piecesTool, roomsTool, siteTool, \.\.\.prev\]/.test(config))
}

// --- blockMenu ---------------------------------------------------------------
{
  const {splitBlockTypes, ADDABLE_BLOCKS, RARELY_USED_BLOCKS, RETIRED_BLOCKS} = await loadStudioModule(
    root,
    'studio/lib/blockMenu.ts',
  )
  check('addable blocks', same(ADDABLE_BLOCKS, ['textSection', 'mediaRowSection', 'buttonSection', 'embed', 'contactFormSection', 'gridSection', 'gatherSection', 'workSection']))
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

// --- pieces (the Pieces tool, studio/tools/PiecesTool.tsx) ---------------------
{
  const P = await loadStudioModule(root, 'studio/lib/pieces.ts')
  const pairs = P.pairDrafts([{_id: 'b', title: 'Bee'}, {_id: 'a', title: 'Old'}, {_id: 'drafts.a', title: 'New'}])
  check('a draft and its published copy are one piece', pairs.size === 2 && pairs.get('a').draft.title === 'New' && pairs.get('a').published.title === 'Old' && !pairs.get('b').draft)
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
  check('a title from a filename', P.titleFromFilename('Dark_Dominion-hoodie BACK (2).webp') === 'Dark Dominion hoodie back', P.titleFromFilename('Dark_Dominion-hoodie BACK (2).webp'))
  check('an address from a title', P.slugify('Hug a Mug — Cup!') === 'hug-a-mug-cup' && P.slugify('Dark Dominion hoodie back') === 'dark-dominion-hoodie-back')
  check('a taken address gets a number', P.freeSlug('Cup', new Set(['cup', 'cup-2'])) === 'cup-3' && P.freeSlug('Cup', new Set()) === 'cup' && P.freeSlug('!!', new Set()) === 'piece')
  check('HEIC and what is no picture are refused', /HEIC/.test(P.refusal({name: 'a.HEIC', type: ''})) && P.refusal({name: 'a.pdf', type: 'application/pdf'}) === 'not a picture' && P.refusal({name: 'a.png', type: 'image/png'}) === null)
  const docs = {cs: {pageType: 'Case Study'}, shirt: {parentBrand: {_ref: 'cs'}}, back: {parentBrand: {_ref: 'shirt'}}, x: {parentBrand: {_ref: 'y'}}, y: {parentBrand: {_ref: 'x'}}}
  const of = (id) => P.projectOf(id, (i) => docs[i])
  check('a project through a shirt; a loop ends', of('back') === 'cs' && of('shirt') === 'cs' && of('cs') === 'cs' && of('x') === null && of('gone') === null)
  /* the same picture the site's tile shows (src/lib/image.ts tileImage): Chris's pieces with the old Grid image showed blank */
  const a = {asset: {_ref: 'image-a'}}, b = {asset: {_ref: 'image-b'}}
  check('its picture: the tile picture first, only if it has an asset', P.pictureOf({thumbnail: a, mainImage: b}).ref === 'image-a' && P.pictureOf({thumbnail: {}, mainImage: b}).ref === 'image-b' && P.pictureOf({}).ref === null)
  check('a video is known', P.isVideo({heroVideo: 'u'}) && P.isVideo({heroVideoSrc: 'u'}) && !P.isVideo({}))
}

// --- alt text ------------------------------------------------------------------
{
  const A = await loadStudioModule(root, 'studio/lib/altText.ts')
  check('needs alt text: none, or only spaces', A.needsAlt({}) && A.needsAlt({altText: '  '}) && !A.needsAlt({altText: 'A cup'}))
  const three = {_id: 'b', usedBy: [{_id: 'p'}, {_id: 'drafts.p'}, {_id: 'q'}]}, two = {_id: 'a', usedBy: [{_id: 'p'}, {_id: 'drafts.p'}, {_id: 'versions.r.p'}]}
  check('a draft and its published copy are one use', A.usersOf(three).length === 2 && A.usersOf(two).length === 1)
  check('most used first', A.mostUsedFirst([two, three])[0] === three)
  check('a readable name from a filename', A.readableName({_id: 'x', originalFilename: '0123456789abcdef0123_Adelante-Wordmark.webp'}) === 'Adelante Wordmark')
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

// A page, a project and a post open on their form only: the Layout view went when posts opened in Pages.
{
  // structure.ts imports whole panes; their code is not under test, so they are stood in for by a marker.
  const {build} = await import('esbuild')
  const {mkdtemp} = await import('node:fs/promises')
  const {tmpdir} = await import('node:os')
  const out = path.join(await mkdtemp(path.join(tmpdir(), 'structure-')), 'structure.mjs')
  await build({
    entryPoints: [path.join(root, 'studio/structure.ts')], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
    plugins: [{name: 'panes', setup(b) {
      b.onResolve({filter: /(^@sanity\/orderable-document-list|^rxjs)$/}, (a) => ({path: a.path, namespace: 'pane'}))
      b.onLoad({filter: /.*/, namespace: 'pane'}, () => ({contents: 'export const orderableDocumentListDeskItem = () => null; export const map = () => null', loader: 'js'}))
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
    check(`${type}: opens on its form, no views and no Layout tab`, defaultDocumentNode(S, {schemaType: type}).unchanged === true)
  }
  for (const type of ['siteSettings', 'contactForm', 'layout']) {
    check(`${type}: no views set`, defaultDocumentNode(S, {schemaType: type}).unchanged === true)
  }
}

// --- no old create buttons ----------------------------------------------------
{
  const {newDocumentChoices} = await loadStudioModule(root, 'studio/lib/navTools.ts')
  const all = [{templateId: 'page'}, {templateId: 'caseStudy'}]
  const left = (type) => newDocumentChoices(all, {creationContext: {type}}).length
  check('the Studio offers nothing to create in the top bar or in the forms lists (the plus in Pages and Pieces makes things)', left('global') === 0 && left('structure') === 0)
  check('a field inside a form can still make what it points at', left('document') === 2)
}

done()
