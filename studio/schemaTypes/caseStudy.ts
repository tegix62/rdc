import {defineField, defineType} from 'sanity'
import {BlockMenuInput} from '../components/BlockMenu'
import {blockPreviewUrl} from '../lib/blockMenu'
import {CaseStudyInput} from '../components/CaseStudyInput'
import {videoPreviewMedia} from '../components/rowEditor/VideoStillMedia'
import {orderRankField, orderRankOrdering} from '@sanity/orderable-document-list'
import {imageSpec} from './imageFields'
import {VideoUpload} from '../components/VideoUpload'
import {SearchLengthInput} from '../components/CharacterCount'

const CATEGORIES = ['Brand Identity', 'Merch & Apparel', 'Typography', 'Illustration', 'Photography']
const ASSET_TYPES = [
  'Identity / Brand Sheet',
  'Apparel',
  'Social Card',
  'Wide Video',
  'Packaging',
  'Vinyl / Record',
]

/*
  ONE DOCUMENT TYPE, TWO JOBS

  Measured across the dataset: 13 documents are Case Studies, which get a page
  at /work/<slug> and can use all 31 fields. 62 are Grid Items - a tile with no
  page of its own - and a tile can only use 11 of them. The other 19 were shown
  on all 62 anyway: 1,426 field slots that were always empty and always on
  screen, which is most of the reason this form felt heavy.

  So anything that can only ever appear on a project page is hidden when there
  isn't one. Nothing is deleted and no content moves - `hidden` is Studio UI
  only, the data and every GROQ query are untouched. Deleting the line puts a
  field back.

  Note which image fields are NOT hidden: `thumbnail`, `mainImage` and
  `archiveMark` all feed the grid. mainImage especially - the tile falls back to
  it when there is no thumbnail (`item.thumbnail || item.mainImage`), so hiding
  it on Grid Items would have taken away the only image some tiles have.
*/
const onlyOnCaseStudies = ({document}: any) => document?.pageType !== 'Case Study'
const onlyOnGridItems = ({document}: any) => document?.pageType === 'Case Study'
/*
  Legacy fields (Studio stage 1): shown on a project only while they still
  hold something, so stored content stays editable until stage 4 moves it,
  and an empty one adds nothing to the form.
*/
const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
const onlyWhileFilled = ({document, value}: any) => document?.pageType !== 'Case Study' || isEmpty(value)

export default defineType({
  name: 'caseStudy',
  title: 'Case Study',
  type: 'document',
  // Reopens Page or Piece if a Page Type change hides the current tab.
  components: {input: CaseStudyInput},
  /*
    TWO JOBS, TWO FORMS (Studio stage 1).

    A project opens on Page: a folded Intro, then the Page Builder - Chris:
    "I usually just want to get right to page builder and media row as fast
    as possible". Its title, set once, is under Tile & details with the rest:
    tile picture,
    category, video, credits, search text, password - is under Tile & details.
    A piece (anything that is not a Case Study) opens on Piece: the six fields
    Chris actually fills in, then one folded More.

    No group is marked `default`, on purpose. Sanity opens a default group
    even when it is hidden, which would open every piece on an empty Page tab.
    With none marked, it opens the first group that is not hidden. Declaring
    'all-fields' here keeps the All fields tab, and puts it last.
    scripts/test-schema-shape.mjs holds all of this.
  */
  groups: [
    {name: 'page', title: 'Page', hidden: ({document}: any) => document?.pageType !== 'Case Study'},
    {name: 'piece', title: 'Piece', hidden: ({document}: any) => document?.pageType === 'Case Study'},
    {name: 'details', title: 'Tile & details', hidden: ({document}: any) => document?.pageType !== 'Case Study'},
    {name: 'all-fields', title: 'All fields'},
  ],
  /*
    WHAT FOLDS AWAY ON THE PROJECT PAGE TAB.

    Chris's workflow, in his words: open a project, click Project page,
    scroll all the way down to the Page Builder. Everything above it was
    between him and the only field he opens the tab for - so the Page
    Builder is now first and these three panels hold what he passes on the
    way.

    Which fields those are is measured, not assumed
    (scripts/audit-case-study-fields.mjs, across the published case
    studies):

      accessPassword     0 uses
      heroVideoSrc       0        heroVideoFile  0     heroVideoWebm  0
      heroVideoPlayback  0        heroFit        0
      heroVideo          2 (hug-a-mug, two-point-oh)

    So the whole hero-video apparatus is six fields for one occasionally
    used link, and the password is a field nobody has ever filled sitting
    at the very top of the form.

    Collapsed rather than removed, and collapsed rather than conditionally
    hidden: the fields that would reveal the panel are the ones inside it,
    which is the trap videoFields.ts documents at length. A shut panel with
    a clear title is a thing you can open; a hidden one is a thing you
    cannot find.
  */
  fieldsets: [
    {
      name: 'hero',
      title: 'Video',
      options: {collapsible: true, collapsed: true},
      description:
        'Optional. On a project page it plays at the top, instead of Main ' +
        'Project Image. On a grid item the piece IS this video: it plays ' +
        'where it is when opened in the All view, with its project lit round ' +
        'it. A grid thumbnail is optional for a YouTube video (YouTube\'s own ' +
        'still is used).',
    },
    {
      name: 'tileOptions',
      title: 'More',
      options: {collapsible: true, collapsed: true},
      description:
        'Rarely needed: a separate tile picture, the full scan, medium, year and ' +
        'size for the label, how the tile sits in the grid, the homepage pin, ' +
        'the archive mark, and the page type.',
    },
    {
      name: 'intro',
      title: 'Intro',
      options: {collapsible: true, collapsed: true},
      description: 'The words at the top of the project page: headline, kicker, summary, client.',
    },
    {
      name: 'access',
      title: 'Password protection',
      options: {collapsible: true, collapsed: true},
      description: 'For NDA work. Leave alone for a public page.',
    },
  ],
  /*
    THE PROJECTS' ORDER, BY DRAGGING. Chris: "is it possible we could go
    and make the case studies draggable so that I could order them according
    to the way that I want them to be seen?" The Projects list in Studio is
    a drag-to-order list (structure.ts); where each one sits is kept in this
    hidden field, which the site reads to lay the case studies out in that
    order. Nothing to fill in.
  */
  orderings: [orderRankOrdering],
  fields: [
    orderRankField({type: 'caseStudy'}),
    defineField({
      name: 'title',
      type: 'string',
      group: ['piece', 'details'],
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      group: ['piece', 'details'],
      options: {source: 'title'},
      // Not asked of a sketch: there are many, and none has an address yet.
      validation: (Rule) =>
        Rule.custom((value, context) =>
          value?.current || (context.document as {category?: string} | undefined)?.category === 'Sketch' ? true : 'Required',
        ),
    }),
    imageSpec({
      name: 'mainImage',
      title: 'Main image',
      group: ['piece', 'details'],
      tile: true,
      description:
        'The big image at the top of a project page, and the tile picture ' +
        'unless a separate one is set under More.',
    }),
    defineField({
      name: 'category',
      title: 'Category',
      description: 'Decides which Portfolio filter it appears under.',
      type: 'string',
      group: ['piece', 'details'],
      /*
        SKETCH is a category, not a field. Chris: "I'm gonna upload the
        sketches ... we probably don't want these to show up on the
        portfolio grids just yet ... but they will be incorporated into the
        site somehow". So a sketch is a piece like any other - its picture,
        a title, a year, and Parent Brand for what it is a sketch OF (a
        case study, a shirt, or a piece that is neither, like the Red
        Kettle collage) - and the site leaves every Sketch out until it has
        a place for them (NOT_SKETCH in src/lib/queries.ts). No new fields.
      */
      options: {
        list: [...CATEGORIES, {title: 'Sketch - kept off the site for now', value: 'Sketch'}],
        layout: 'radio',
        direction: 'horizontal',
      },
    }),
    defineField({
      name: 'parentBrand',
      title: 'Belongs to',
      type: 'reference',
      to: [{type: 'caseStudy'}],
      group: 'piece',
      // The inverse condition: a Case Study IS the parent, so it has none.
      hidden: onlyOnGridItems,
      /*
        A piece can hang off another piece. Chris: "parent them to their
        shirt mockup rather than to a case study... those things will still
        get parented to the case study because that shirt is still parented
        to the case study." The site reads the project through the piece
        (see PROJECT_FIELDS in src/lib/queries.ts), and in the merch view a
        shirt's own shots arrive beside it when it is opened.
      */
      description:
        'Which Case Study this tile is a piece of - the tile then offers a ' +
        'link through to that project. Or pick another PIECE: an alternate ' +
        'angle or a sketch can hang off its shirt, and it still belongs to ' +
        "the shirt's project, links there and shows on its page. In the Merch " +
        'view a shirt\'s own shots wait until the shirt is opened, then sit ' +
        'right beside it. Optional: standalone assets simply show the picture ' +
        'with no link.',
    }),
    /*
      SUB-BRAND (gather styles, December 2026). Chris: DumpStat has "so many
      offshoot graphics and brands under the brand of DumpStat", and their
      marks shouldn't be "randomly spread out". Pieces with the same
      sub-brand sit together when their project gathers. Without one the site
      guesses from the first word of the piece's own title.
    */
    defineField({
      name: 'subBrand',
      title: 'Sub-brand',
      type: 'string',
      group: 'piece',
      hidden: onlyOnGridItems,
      description:
        'Optional. An offshoot brand inside the project, like Dark Dominion or Rime under DumpStat. ' +
        "Its pieces sit together when the project's pieces gather around an opened one.",
    }),

    /*
      In the Tile tab, and NOT hidden on a Grid Item, despite being the project
      page's hero. The grid falls back to it when there is no thumbnail
      (`item.thumbnail || item.mainImage`), so on some Grid Items it is the only
      image there is - hiding it would have taken their tile away.
    */
    defineField({
      name: 'assetType',
      title: 'What it is',
      type: 'string',
      group: ['piece', 'details'],
      description:
        'What this piece physically is. Also the fallback for Tile Layout ' +
        'below when that is left empty: Identity / Brand Sheet and Vinyl / ' +
        'Record are treated as logomarks, everything else fills its tile.',
      options: {list: ASSET_TYPES, layout: 'radio', direction: 'horizontal'},
    }),
    imageSpec({
      name: 'thumbnail',
      title: 'Tile picture (optional)',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      tile: true,
      description:
        'Only when the tile should show a different picture from the main image. ' +
        'The image this piece shows as a tile on the Portfolio and homepage ' +
        'grids. If you leave it empty the grid falls back to Main Project Image.',
    }),
    /*
      THE ORIGINAL, FOR THE MAGNIFIER.

      The collages are 9" and 13" squares scanned at 600 DPI - around 7,800px
      across - and the site only holds 2,000px web copies, at which their
      text and print texture are unreadable. The loupe on a collage page
      opens over the web copy and fetches only the patch of THIS image under
      the glass, via the CDN's rect crop, so the full file is never sent to
      a visitor.

      Its own field rather than a bigger Main Image: the tiles and the hero
      would happily downscale a 60-megapixel upload, but every one of those
      requests would then be resized from it, and a slow first fetch on the
      grid is the wrong place to find that out. Read by nothing else.
    */
    imageSpec({
      name: 'fullScan',
      title: 'Full-resolution scan - for the magnifier (optional)',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      options: {hotspot: false},
      description:
        'The original scan at full size, for collages. Never shown whole: the ' +
        'magnifier fetches only the patch under the glass. Export as JPEG, ' +
        'quality about 90, sRGB, at the full pixel size. Leave empty on ' +
        'everything else.',
    }),
    /*
      THE PIECE'S LABEL, as a museum would write it. Chris's idea of
      treating irreverent work with reverence: a podcast's skull tee
      captioned like a painting - title, medium, year. Both optional. Left
      empty, the label says what the site already knows (the Asset Type or
      the category) and leaves the year out, rather than guess at either.
    */
    defineField({
      name: 'medium',
      title: 'Medium',
      type: 'string',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      description:
        'For the piece\'s label. Optional. ' +
        'What it is made of, the way a museum label says it: "Screenprint on ' +
        'cotton", "Ink on bristol", "Paper collage on board". Left empty the ' +
        'label uses the Asset Type, or the category.',
    }),
    defineField({
      name: 'year',
      title: 'Year made',
      description: 'For the piece\'s label. Optional.',
      type: 'number',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      validation: (Rule) => Rule.integer().min(1990).max(2100),
    }),
    /*
      A collage's real size, for "See it at actual size". Read from the scan
      when there is one - 600 DPI, so pixels across / 600 is inches - and
      this is only for when that would be wrong (a scan at another
      resolution, or cropped).
    */
    defineField({
      name: 'realWidth',
      title: 'Real width (inches)',
      type: 'number',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      hidden: ({document}: any) => !document?.fullScan?.asset,
      description:
        'Only if the scan above was not made at 600 DPI. Left empty, the real ' +
        'size is read from the scan: its width in pixels divided by 600.',
      validation: (Rule) => Rule.positive().max(120),
    }),
    /*
      Tile treatment, which is the idea Chris's Adobe Portfolio gallery is built
      on: a logomark strong enough to speak for itself gets room and no caption,
      while a photograph or poster fills its frame. It is a presentation choice,
      not a subject taxonomy, which is why it has two values rather than six.
    */
    /*
      THE ALL VIEW'S SIZE AND PIN (preview): Chris's say over the mosaic,
      which the lands engine's search respects (lib/world.ts). Size: Large is
      held big, Small takes little ground; Auto leaves it to the engine.
      Pin: first on the homepage, before every other project's pieces.
    */
    defineField({
      name: 'tileSize',
      title: 'Size in the mosaic',
      type: 'string',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      options: {list: [
        {title: 'Auto', value: 'auto'},
        {title: 'Small', value: 'small'},
        {title: 'Large', value: 'large'},
      ], layout: 'radio', direction: 'horizontal'},
      initialValue: 'auto',
      description: 'How much room this piece takes in the All view and the homepage. Auto lets the layout decide.',
    }),
    defineField({
      name: 'homePin',
      title: 'Pin to the front of the homepage',
      type: 'boolean',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      description: 'Large, and its project shown first on the homepage, ahead of everything else. Use for one or two pieces at most.',
    }),
    defineField({
      name: 'heroTile',
      title: 'Hero Tile - spans two columns',
      type: 'boolean',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      description:
        'Spans two columns AND crops to landscape, so it reads as a spread ' +
        'among the usual vertical tiles. Works on the Portfolio grid and the ' +
        'homepage grid alike. Clicking it does not grow it further. ' +
        'IMPORTANT: set the hotspot on the thumbnail, and turn Compression OFF ' +
        'on it - cropping needs the CDN, so a pass-through image ignores the ' +
        'crop and keeps its own shape. Without a hotspot Sanity crops from the ' +
        'centre, which cuts the top off a logo or a face. Use sparingly; one or ' +
        'two per screenful is what makes them work.',
    }),
    defineField({
      name: 'tileTreatment',
      title: 'Tile Layout - override how it sits in the grid',
      type: 'string',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      options: {
        list: [
          {title: 'Logomark - floats, with air around it', value: 'mark'},
          {title: 'Image - fills the tile edge to edge', value: 'bleed'},
        ],
        layout: 'radio',
      },
      description:
        'Only needed when Asset Type above gets it wrong. A logomark gets ' +
        'padding so the mark reads on its own; an image or poster is cropped to ' +
        'fill. Left empty it is inferred, so work already tagged with an Asset ' +
        'Type needs no re-entry.',
    }),
    /*
      Where the piece sits in the Merch & Apparel view: the simple mockups
      first, other angles and scenes after. Inferred from the picture - a
      garment cut out on transparency leads - so this is only for the
      exceptions, the way Tile Layout above is. The one known exception on
      the day this was added: Two Point Oh's Luna Tee, a flat tee on a solid
      grey ground. See merchPlacement() in src/lib/tiles.ts.

      Hidden unless the piece is Merch & Apparel, where it means nothing.
    */
    defineField({
      name: 'merchPlacement',
      title: 'Merch View - front or back',
      type: 'string',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      hidden: ({document}) => document?.category !== 'Merch & Apparel',
      options: {
        list: [
          {title: 'Front - a single mockup, shown first', value: 'lead'},
          {title: 'Back - other angles, scenes and details', value: 'later'},
        ],
        layout: 'radio',
      },
      description:
        'Only needed when it is sorted wrong. Left empty, a garment on a ' +
        'transparent background goes to the front and anything with a ' +
        'background - a photo, a scene, a detail shot - goes to the back.',
    }),
    imageSpec({
      name: 'archiveMark',
      title: 'Archive Mark - hand-drawn B&W alternate',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      description:
        'A hand-thresholded black-and-white version of this tile, shown instead ' +
        'of the colour image whenever a visitor switches the Portfolio grid to ' +
        'print mode. This beats anything a filter can do - a computed threshold ' +
        'flattens midtones, yours are drawn. Optional per project: anything ' +
        'without one falls back to the automatic threshold, so the archive gets ' +
        'better as you make more.',
    }),
    defineField({
      name: 'pageType',
      title: 'Page Type',
      type: 'string',
      group: ['piece', 'details'],
      fieldset: 'tileOptions',
      description:
        'Case Study = a full project page at /work/… Grid Item = a tile only, ' +
        'which links to its parent brand. This choice decides which tabs above ' +
        'apply: a Grid Item has no page, so the page-only fields are hidden.',
      options: {list: ['Case Study', 'Grid Item']},
      initialValue: 'Case Study',
    }),
    defineField({
      name: 'heroVideo',
      title: 'YouTube or Vimeo link',
      type: 'url',
      /*
        Two uses, one field (Chris: a field should serve more than one
        function): a project page's hero video, and - on a grid item - the
        piece itself, a video among the work. On the Tile tab for a grid
        item, the Project page tab for a case study.
      */
      group: ['piece', 'details'],
      fieldset: 'hero',
      description:
        'A YouTube or Vimeo link. On a project page it plays as the page hero ' +
        'INSTEAD of Main Project Image. On a grid item, the piece is this video. ' +
        'For a video further down a project page, use the Page Builder.',
    }),
    /*
      THE SELF-HOSTED HERO, which the template has been reading for months
      from fields that existed in no schema.

      work/[slug].astro reads heroVideoFile, heroVideoWebm and
      heroVideoPlayback, and none of the three was declared anywhere - so a
      hero video set as an uploaded file would render on the page with no
      field in Studio to edit it through. Undeclared is also unsettable, so
      in practice the branch was simply dead.

      heroVideoSrc is new, and it is the one that matters. `heroVideo` above
      is a url, and Video.astro only treats a source as self-hosted when it
      arrives as an uploaded file or through the videoSrc prop - so pasting an
      R2 link into heroVideo produced no video at all: not an embed, because
      it is not YouTube or Vimeo, and not a file, because a url is not one.
      The hero was the only place on the site with no R2 path.

      Same order as a section's video block: the R2 field first as the one to
      reach for, the slow Sanity uploads folded behind it.
    */
    defineField({
      name: 'heroVideoSrc',
      title: 'Or a self-hosted video (R2)',
      type: 'url',
      group: ['piece', 'details'],
      fieldset: 'hero',
      components: {input: VideoUpload},
      description:
        'Drop a video or paste a URL. Uploads go straight to R2 - no Sanity ' +
        'upload stalls. Use this for a short silent loop; use the YouTube or ' +
        'Vimeo field above for anything long or with sound.',
    }),
    defineField({
      name: 'heroVideoPlayback',
      title: 'Hero playback',
      type: 'string',
      group: 'details',
      fieldset: 'hero',
      hidden: onlyOnCaseStudies,
      options: {
        list: [
          {title: 'Autoplay, silent, looping (default)', value: 'autoplay'},
          {title: 'Click to play (centered button)', value: 'click'},
          {title: 'Poster with corner play button', value: 'poster'},
        ],
        layout: 'radio',
      },
      initialValue: 'autoplay',
      description:
        'The template already defaults a hero to autoplay, which is what a ' +
        'short silent loop wants. Autoplay only works on a self-hosted file.',
    }),
    /*
      HOW THE HERO IS SHOWN - the one image on the page that had no say.

      Every picture inside the Page Builder can be told what to do with its
      shape: a Full Image has "Plate fit", a Media Row has slots. The hero,
      which is the biggest image on a case study, had nothing. Its CSS was
      fixed at `max-height: 80vh; object-fit: cover`, so it was ALWAYS
      cropped - which is why DumpStat opens on a fragment of the tee cut off
      at both edges instead of the tee.

      Cropping is right for a hero built from a wide detail, and wrong for one
      that is a whole piece of work. That is a judgement about the picture, so
      it belongs to whoever chose the picture.

      The same two words a Full Image uses, deliberately: one vocabulary for
      one question wherever it comes up.
    */
    defineField({
      name: 'heroFit',
      title: 'Hero image fit',
      type: 'string',
      group: 'details',
      fieldset: 'hero',
      hidden: onlyOnCaseStudies,
      options: {
        list: [
          {title: 'Crop to a band across the top (default)', value: 'band'},
          {title: 'Show the whole image', value: 'whole'},
        ],
        layout: 'radio',
      },
      initialValue: 'band',
      description:
        'A band is right when the hero is a wide detail - a crop is what ' +
        'makes it a band. Choose "whole" when the hero IS the work and losing ' +
        'its edges loses the point. A tall image shown whole still stops at ' +
        '80% of the screen and centres, so it cannot run off the bottom.',
    }),
    defineField({
      name: 'headline',
      title: 'Display Headline - overrides Title in the big heading',
      type: 'string',
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
      description:
        'Only if the project needs a different heading on its page than the ' +
        'name it goes by everywhere else. Left empty, Title is used.',
    }),
    defineField({
      name: 'subtitle',
      title: 'Kicker - small line ABOVE the heading',
      type: 'string',
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
    }),
    defineField({
      name: 'summary',
      title: 'Project summary - the paragraph under the title',
      /*
        RICH TEXT, for one reason: it can hold a link.

        Chris asked for this directly - "this should have more text
        capabilities like hyperlinking". It was a plain string, so a
        collaborator's name or a client's site in the opening paragraph was
        a name you could read and not a place you could go, while the same
        credit three fields down in Credits was a real link.

        DELIBERATELY NOT THE FULL EDITOR. No headings, no lists, no images,
        no block quotes. This is one paragraph in a coloured band: a heading
        inside it would compete with the h1 directly above, and a list would
        break a shape that is sized and coloured to be prose. Bold, italic
        and a link are what a sentence needs; everything else here would be
        a way to make the band look like something it is not.

        The five summaries already written were converted first, in one
        transaction, with the site already rendering both shapes - see
        scripts/migrate-summary-to-rich-text.mjs for why that order.
      */
      type: 'array',
      of: [
        {
          type: 'block',
          styles: [{title: 'Paragraph', value: 'normal'}],
          lists: [],
          marks: {
            decorators: [
              {title: 'Bold', value: 'strong'},
              {title: 'Italic', value: 'em'},
            ],
            annotations: [
              {
                name: 'link',
                type: 'object',
                title: 'Link',
                fields: [
                  {
                    name: 'href',
                    type: 'url',
                    title: 'URL',
                    validation: (Rule: any) =>
                      Rule.uri({scheme: ['http', 'https', 'mailto']}).required(),
                  },
                ],
              },
            ],
          },
        },
      ],
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
      description:
        'What a visitor reads at the top of the page. Two or three sentences, ' +
        'around 250 characters - which is the length of the ones already ' +
        'written here, not a rule from anywhere else. Select any words and ' +
        'press the link button to link them. The search blurb on the Search ' +
        'tab is a different job: this one is for someone already reading, ' +
        'that one is for a stranger deciding whether to.',
      /*
        The character ceiling has to count differently now.

        Rule.max() on an array counts BLOCKS, not characters - so the old
        max(600) would have silently become "no more than 600 paragraphs",
        which is not a rule, it is a joke. Counting the text out of the
        blocks is the only way to keep saying the thing that was meant.

        Still a warning, and still 600, for the reason it always was: the
        summaries already written run 236 to 508, so a hard limit anywhere
        in that range would reject copy that is on the site right now.
      */
      validation: (Rule) =>
        Rule.custom((blocks: any) => {
          if (!Array.isArray(blocks)) return true
          const length = blocks
            .filter((b) => b?._type === 'block')
            .flatMap((b) => (Array.isArray(b.children) ? b.children : []))
            .map((span: any) => (typeof span?.text === 'string' ? span.text : ''))
            .join(' ').length
          return length <= 600
            ? true
            : `${length} characters. Longer than any summary on the site so far - the band ` +
                'this sits in is sized for two or three sentences, and past that it starts ' +
                'to compete with the work below it.'
        }).warning(),
    }),
    defineField({
      name: 'client',
      title: 'Client Name',
      type: 'string',
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
    }),
    imageSpec({
      name: 'clientLogo',
      title: "Client's Logo - shown beside the project intro",
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
    }),
    defineField({
      name: 'resultStat',
      title: 'Result Stat - the one number a client scans for',
      type: 'string',
      group: 'page',
      fieldset: 'intro',
      hidden: onlyOnCaseStudies,
      description:
        'One headline number for this project, e.g. "3x merch sell-through in ' +
        'the first week". Shown on its own line under the summary.',
    }),
    /*
      Chris ticked this on Chateau Seven, saw nothing widen, and reasonably
      concluded it was broken. It was not: at the time the Portfolio grid
      rendered only "Grid Item" documents, so a Case Study could not be widened
      there because it was not there at all.

      That turned out to be the real fault, and the grid now includes case
      studies. The flag works on both types everywhere it is read, so there is
      nothing left to warn about - only the crop to explain, which is the part
      that still catches people out.
    */
    // --- Project page: nothing below here exists on a Grid Item -------------
    /*
      The two video fields were the most confusable pair in this schema: both
      took a YouTube or Vimeo link and were called "Hero Video" and "Film
      Embed", which says nothing about the difference. They are now named for
      WHERE they appear, which is the only thing that actually distinguishes
      them.
    */
    defineField({
      name: 'layoutSpec',
      title: 'Layout',
      type: 'text',
      rows: 2,
      group: 'page',
      hidden: onlyOnCaseStudies,
      description:
        'Set by the Layout tab: places this page\'s pictures and text on a grid. Clear it to go back to the page builder\'s own layout. Boxes only, no images.',
    }),
    defineField({
      name: 'sections',
      title: 'Page Builder',
      type: 'array',
      group: 'page',
      hidden: onlyOnCaseStudies,
      description:
        'The body of the project page, top to bottom. Add a Media row for ' +
        'pictures and video, Text for words, Grid for a spread. Achievements, ' +
        'stats and video heroes are under Rarely used.',
      /*
        A block opens in a dialog rather than the default popover.

        These are not small members. Media + Text carries an image with its own
        alt text and compression panel, a video panel, a position, a heading and
        a paragraph; Achievements carries two images and a rich-text list. A
        popover is a bubble sized to the field it is anchored to, so editing one
        of these meant scrolling a long form inside a small floating box that
        closes on an outside click. A dialog gets the width, and it stays put.

        `width: 'auto'` rather than a number: the tall blocks want the room, and
        Text - a heading and a paragraph - does not.
      */
      // Add menu as pictures of each block, with a list view too (stage 2).
      options: {collapseItemsAfter: 10, modal: {type: 'dialog', width: 'auto'}, insertMenu: {views: [{name: 'grid', previewImageUrl: blockPreviewUrl}, {name: 'list'}]}},
      // Add menu: Media row, Text, Grid, plus a small Rarely used button (lib/blockMenu.ts).
      components: {input: BlockMenuInput},
      of: [
        {type: 'mediaRowSection'},
        {type: 'textSection'},
        {type: 'buttonSection'},
        {type: 'embed'},
        {type: 'contactFormSection'},
        {type: 'statCalloutSection'},
        {type: 'achievementsSection'},
        {type: 'videoHeroSection'},
        {type: 'aestheticRangeSection'},
        {type: 'gridSection'},
        {type: 'gatherSection'},
        {type: 'workSection'},
        {type: 'layoutSection'},
      ],
    }),
    /*
      THE LAST THING ON THE PAGE, before the ask.

      A case study used to end on whatever its final block happened to be,
      then a row of other projects' cards, then the footer. It now closes on
      one image, large and whole, and then "Let's Work": the strongest
      picture of the project is the last thing a visitor sees. This chooses
      it. Left empty, the page closes on Main Project Image shown whole -
      which, when the hero cropped it to a band, is the first time the
      whole picture appears - unless the hero already showed it whole.
    */
    imageSpec({
      name: 'closingImage',
      title: 'Closing image - the last picture, before "Let\'s Work"',
      group: 'page',
      hidden: onlyOnCaseStudies,
      description:
        'The strongest single picture of the project, shown large and whole ' +
        'at the very end. Leave empty to close on Main Project Image.',
    }),
    defineField({
      name: 'accessPassword',
      title: 'Password Protection',
      type: 'string',
      group: 'details',
      fieldset: 'access',
      hidden: onlyOnCaseStudies,
      description:
        'Set a password to gate this case study. Visitors see a prompt before ' +
        'the content. Leave empty for a public page. This is a casual gate ' +
        'for NDA work, not encryption.',
    }),

    // --- Search: written for a stranger, shown on no page ----------------
    defineField({
      name: 'oneLineSummary',
      title: 'Search blurb (one line)',
      type: 'string',
      group: 'details',
      components: {input: SearchLengthInput},
      hidden: onlyOnCaseStudies,
      /*
        MOVED OFF THE PROJECT PAGE TAB, because it is not on the page.

        Chris said he did not think this showed up anywhere, and the count
        says he is right about every page as it stands: three case studies
        have a blurb and all three also have a summary, which wins. So
        today this field is purely the search and social description.

        It is still a fallback, which is why it moved rather than went: the
        page renders `summary ?? oneLineSummary`, so clearing a summary
        would put this back on the page. The description says so, because a
        field that is usually invisible and occasionally not is exactly the
        kind that gets written carelessly.
      */
      description:
        'Written for a stranger in a search result, not for someone already ' +
        'reading the page. Sanity keeps it off the page as long as the ' +
        'project summary is filled in - clear that and this becomes the ' +
        'paragraph under the title.',
    }),
    /*
      The search-result line, when it should differ from anything on the page.

      Every other description on a project page is page copy doing double duty:
      the short blurb and the full summary both APPEAR, so rewriting one to read
      better in Google changes the design. This field appears nowhere. It exists
      for the case where the honest thing to show a visitor who already clicked
      and the honest thing to show a stranger deciding whether to are not the
      same sentence.

      Left empty, the page falls back to the blurb, then the summary, then a
      line assembled from category and client - see caseStudyDescription in
      src/lib/meta.ts. So this is an override, never a requirement.
    */
    defineField({
      name: 'seoDescription',
      title: 'Search description (optional) - shown in Google, not on the page',
      type: 'text',
      rows: 2,
      group: 'details',
      components: {input: SearchLengthInput},
      hidden: onlyOnCaseStudies,
      description:
        'Leave empty and the short blurb is used. Fill it in when the line ' +
        'that should pull a stranger in differs from the line that belongs on ' +
        'the page. Around 150 characters is what Google shows; longer is ' +
        'trimmed at a word boundary.',
      validation: (Rule) =>
        Rule.max(300).warning(
          'Google renders about 150 characters. This will be cut off - which is ' +
            'fine if the first 150 stand on their own.',
        ),
    }),

    // --- Credits -----------------------------------------------------------
    /*
      ONE FIELD, TYPED THE WAY THE PANEL READS.

      This was three inputs: a list of collaborator objects (each a little
      form with a name, a role and a link), a Principal Type string and a
      Principal Type URL. Chris: "I really just need a rich text on the right
      side that I can hyperlink myself rather than the many different
      options." So it is the panel itself:

        **Producer** - Henry Heissenbuttel
        **Audio Engineer** - Adam Cichocki      <- name linked
                                                <- an empty line starts a group
        **Principal Type** - Forevs by OhNo Type Co

      Bold and a link are the whole toolbar. The page still reads structure
      out of it - bold is the role, a link is a person - because the
      collaborators go into the structured data as contributors and Principal
      Type feeds the derived search description. See src/lib/credits.ts.

      The five panels that existed were moved into this field, and the three
      old fields removed from those documents, in one transaction - see
      scripts/migrate-credits-to-rich-text.mjs.
    */
    defineField({
      name: 'creditsText',
      title: 'Credits',
      type: 'array',
      /*
        On a piece too (December 2026): a piece's caption showed its
        project's credits, every DumpStat piece the same names - Chris:
        "pulling from the main project ... rather than getting a little bit
        more specific about what the thing is". Empty on a piece, the
        project's credits still show.
      */
      group: ['details', 'piece'],
      description:
        'The panel beside the title, one credit per line. Bold the role, then ' +
        'select a name and press the link button to link their work. Leave an ' +
        'empty line to start a new group - the way Principal Type sits apart ' +
        "from the collaborators. On a piece: its own credits, shown under it when it's opened; " +
        "leave empty to show the project's.",
      of: [
        {
          type: 'block',
          styles: [{title: 'Normal', value: 'normal'}],
          lists: [],
          marks: {
            decorators: [{title: 'Bold', value: 'strong'}],
            annotations: [
              {
                name: 'link',
                type: 'object',
                title: 'Link',
                fields: [
                  {
                    name: 'href',
                    type: 'url',
                    title: 'URL',
                    validation: (Rule: any) =>
                      Rule.uri({scheme: ['http', 'https', 'mailto']}).required(),
                  },
                ],
              },
            ],
          },
        },
      ],
    }),
    defineField({
      name: 'accentColor',
      title: 'Accent Colour - background of the page-builder band',
      type: 'string',
      group: 'details',
      hidden: onlyOnCaseStudies,
      description:
        "Background colour for this project's section band (hex, e.g. " +
        '#2f5233). Leave blank for white. Text colour is worked out from it ' +
        'automatically, so a dark band gets light type without you setting it.',
    }),

    // --- Legacy ------------------------------------------------------------
    /*
      The pre-Page-Builder way of building a case study, inherited from Webflow.
      The template still honours it - `sections` if present, otherwise these -
      and five case studies still render from here, so it cannot be deleted yet.

      Grouped and labelled as legacy so it stops competing with the Page Builder
      for attention. Retiring it means moving those five projects across, which
      is content work rather than a schema edit.
    */
    defineField({
      name: 'body',
      title: 'Project Details (legacy - prefer Page Builder)',
      type: 'array',
      group: 'details',
      // Hidden for good (stage 4): Webflow-import leftovers the site shows
      // nowhere. Stored data left alone; see scripts/lib/stage4-convert.mjs.
      hidden: true,
      of: [{type: 'block'}, imageSpec()],
    }),
    defineField({
      name: 'servicesRendered',
      title: 'Services Rendered (legacy)',
      type: 'array',
      group: 'details',
      // Hidden for good (stage 4): Webflow-import leftovers the site shows
      // nowhere. Stored data left alone; see scripts/lib/stage4-convert.mjs.
      hidden: true,
      of: [{type: 'block'}],
    }),
    defineField({
      name: 'merchGrid',
      title: 'Merch Grid (legacy)',
      type: 'array',
      group: 'details',
      // Hidden for good (stage 4): Webflow-import leftovers the site shows
      // nowhere. Stored data left alone; see scripts/lib/stage4-convert.mjs.
      hidden: true,
      of: [imageSpec()],
    }),
    defineField({
      name: 'flyerGrid',
      title: 'Flyer Grid (legacy)',
      type: 'array',
      group: 'details',
      // Hidden for good (stage 4): Webflow-import leftovers the site shows
      // nowhere. Stored data left alone; see scripts/lib/stage4-convert.mjs.
      hidden: true,
      of: [imageSpec()],
    }),
    defineField({
      name: 'processGrid',
      title: 'Process Grid (legacy)',
      type: 'array',
      group: 'details',
      // Hidden for good (stage 4): Webflow-import leftovers the site shows
      // nowhere. Stored data left alone; see scripts/lib/stage4-convert.mjs.
      hidden: true,
      of: [imageSpec()],
    }),
    defineField({
      name: 'filmEmbed',
      title: 'Video further down the page (below the intro)',
      type: 'url',
      group: 'details',
      hidden: onlyWhileFilled,
      description:
        'A YouTube or Vimeo link, embedded below the project intro. Distinct ' +
        'from the top-of-page video on the Project page tab, which replaces the ' +
        'hero image. For anything new, a Video block in the Page Builder gives ' +
        'you the same thing with control over where it sits.',
    }),
  ],
  /*
    `featured` used to sit here - a boolean set on 74 of 75 documents that
    nothing in src/ has ever read. It was migration noise wearing the costume of
    a setting. Removed; the stored values are cleared by
    studio/migration/unset-dead-fields.mjs so Studio does not report them as
    unknown fields on 74 documents.
  */
  // The site's tile picture (src/lib/image.ts tileImage): tile picture if it
  // has an asset, else the main image - so a piece filed either way shows.
  preview: {
    select: {title: 'title', subtitle: 'pageType', thumbnail: 'thumbnail', mainImage: 'mainImage', heroVideo: 'heroVideo', heroVideoSrc: 'heroVideoSrc'},
    prepare: ({title, subtitle, thumbnail, mainImage, heroVideo, heroVideoSrc}: any) => ({
      title,
      subtitle,
      // ...and for a video piece with neither, its video's still or first frame.
      media: thumbnail?.asset ? thumbnail : mainImage?.asset ? mainImage : videoPreviewMedia(heroVideo, heroVideoSrc),
    }),
  },
})
