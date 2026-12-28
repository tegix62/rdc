import {buttonProblem} from '../../src/lib/button'
import {defineField, defineType} from 'sanity'
import {imageSpec} from './imageFields'
import {VIDEO_FIELDSET, videoBehaviourFields, videoFieldsets} from './videoFields'
import {wordsLink} from './wordsLink'
import {captionField, captionPlain} from './captionField'
import {NOTES_MAX} from '../../src/lib/rowText'
import {SLOT_SHAPES} from '../lib/rowShapes'
import {MediaRowInput} from '../components/rowEditor/MediaRowInput'
import {RowPreview} from '../components/rowEditor/RowThumb'
import {RowItemInput} from '../components/rowEditor/RowItemInput'
import {videoPreviewMedia} from '../components/rowEditor/VideoStillMedia'
import {HiddenItemsField} from '../components/rowEditor/HiddenItemsField'

/*
  Every image in every section block goes through here, so alt text stays up
  front and the compression toggle stays folded away. Deliberately not passing
  `tile: true`: print mode is a toggle on /portfolio, and nothing inside a
  section block ever renders there, so the print-mode treatment would be a
  question with no consequence.
*/
const image = (name: string, title: string) => defineField(imageSpec({name, title}) as any)

/*
  NAMING A BLOCK IN THE PAGE BUILDER.

  The list showed each block by its TYPE - "Full Image", "Full Image", "Full
  Image" - so a page with three of them offered three identical rows and no
  way to tell which was the band photo. Adelante has exactly that. Finding a
  block meant opening them one at a time.

  Title and subtitle were the wrong way round. The type is the least
  distinguishing thing about a block, because every block of that type shares
  it; what separates them is what is IN them. So the title is now what the
  block is about and the subtitle is what kind of block it is - which also
  keeps the type visible, since it was worth showing, just not first.

  Two ways to get a title, in order:

    1. A label, typed by hand. Last in the form and never rendered - it exists
       for this list and says so.
    2. Failing that, whatever the block already knows: its heading, or its
       image's alt text. Most blocks name themselves this way with nothing
       typed, which is the point - a naming scheme that needs work to be
       useful does not get used.
*/
const labelField = () =>
  defineField({
    name: 'label',
    title: 'Label for the Page Builder list',
    type: 'string',
    description:
      'Optional, and never appears on the site. Only for telling this block ' +
      'apart from its neighbours in the list above - useful when a page has ' +
      'several of the same kind.',
  })

/*
  title = what this block is about, subtitle = what kind it is, plus whatever
  detail the block already reported. Undefined rather than an empty string, so
  Studio renders no subtitle at all instead of a blank line.
*/
const describe = (
  kind: string,
  name?: string,
  ...details: (string | undefined | null)[]
): {title: string; subtitle?: string} => {
  const detail = details.filter(Boolean).join(' · ')
  const subtitle = [name ? kind : null, detail || null].filter(Boolean).join(' · ')
  return {title: name || kind, subtitle: subtitle || undefined}
}






export const statCalloutSection = defineType({
  name: 'statCalloutSection',
  title: 'Stat Callout',
  type: 'object',
  description: 'A short services/checklist list paired with one big stat, e.g. "+22% Increase in Yearly Revenue".',
  fields: [
    defineField({name: 'heading', type: 'string'}),
    defineField({
      name: 'checklist',
      title: 'Checklist',
      type: 'array',
      of: [{type: 'string'}],
    }),
    defineField({name: 'statValue', title: 'Stat Value', type: 'string', description: 'e.g. "+22%"'}),
    defineField({
      name: 'statLabel',
      title: 'Stat Label',
      type: 'string',
      description: 'e.g. "Increase in Yearly Revenue"',
    }),
    labelField(),
  ],
  preview: {
    select: {label: 'label', heading: 'heading', stat: 'statValue'},
    prepare: ({label, heading, stat}) => describe('Stat Callout', label || heading, stat),
  },
})

export const textSection = defineType({
  name: 'textSection',
  title: 'Text',
  type: 'object',
  description: 'A heading and/or a paragraph of rich text, no image - for Challenge/Strategy/testimonial-style blocks.',
  fields: [
    defineField({name: 'heading', type: 'string'}),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'array',
      of: [{type: 'block', marks: {annotations: [wordsLink]}}],
    }),
    labelField(),
  ],
  preview: {
    select: {label: 'label', heading: 'heading'},
    prepare: ({label, heading}) => describe('Text', label || heading),
  },
})

export const achievementsSection = defineType({
  name: 'achievementsSection',
  title: 'Achievements',
  type: 'object',
  description: 'Two images paired with a short bulleted list of results/achievements.',
  fields: [
    image('imageLeft', 'Left Image'),
    image('imageRight', 'Right Image'),
    defineField({
      name: 'items',
      title: 'Achievements',
      type: 'array',
      of: [{type: 'block'}],
    }),
    labelField(),
  ],
  preview: {
    select: {label: 'label', alt: 'imageLeft.alt', assetAlt: 'imageLeft.asset.altText', media: 'imageLeft'},
    prepare: ({label, alt, assetAlt, media}) => ({
      ...describe('Achievements', label || alt || assetAlt),
      media,
    }),
  },
})

export const videoHeroSection = defineType({
  name: 'videoHeroSection',
  title: 'Video Hero (full-bleed, can autoplay)',
  type: 'object',
  description:
    'A full-bleed video opener for a case study, with the title along the bottom. ' +
    'Leave the title blank to show the video on its own.',
  fields: [
    defineField({
      name: 'url',
      title: 'Video URL',
      type: 'url',
      description: 'YouTube or Vimeo URL.',
    }),
    defineField({name: 'heading', type: 'string'}),
    ...videoBehaviourFields('primary'),
    labelField(),
  ],
  fieldsets: videoFieldsets('primary'),
  preview: {
    select: {label: 'label', heading: 'heading', url: 'url'},
    prepare: ({label, heading, url}) => describe('Video Hero', label || heading, url),
  },
})


/*
  Recovered from the abandoned "Home 2" draft on Webflow, where it existed as
  Section-Trends: a heading beside a row of three "Trend Block" tiles labelled
  Vintage / Minimalist / Collage. One tile had an empty image slot and the other
  two had none, so the iconography was scaffolded and never filled in.

  Rebuilt as a placeable block rather than pinned to one page, because its job -
  showing range across several aesthetics - is useful on the homepage, an about
  page or a services page, and the layout it belongs in is still being decided.

  Two to six tiles rather than exactly three: the original was a triplet, but
  the point is breadth and that shouldn't be capped by the draft.
*/
export const aestheticRangeSection = defineType({
  name: 'aestheticRangeSection',
  title: 'Aesthetic Range (icon tray)',
  type: 'object',
  fields: [
    defineField({
      name: 'heading',
      type: 'string',
      description: 'The original draft read "What styles are trending now?".',
    }),
    defineField({
      name: 'intro',
      title: 'Supporting line',
      type: 'text',
      rows: 2,
      description: 'Optional. Sits under the heading.',
    }),
    defineField({
      name: 'items',
      title: 'Aesthetics',
      type: 'array',
      validation: (Rule) => Rule.min(2).max(6),
      of: [
        {
          type: 'object',
          fields: [
            defineField({name: 'label', type: 'string', validation: (Rule) => Rule.required()}),
            image('icon', 'Icon'),
            defineField({
              name: 'iconAlt',
              title: 'Icon alt text',
              type: 'string',
              description:
                'Leave empty if the icon only repeats the label - a screen reader ' +
                'would otherwise read the same word twice.',
            }),
            defineField({
              name: 'href',
              title: 'Link (optional)',
              type: 'string',
              description: 'e.g. /portfolio or a case study path, if this aesthetic has work behind it.',
            }),
          ],
          preview: {select: {title: 'label', media: 'icon'}},
        },
      ],
    }),
    labelField(),
  ],
  preview: {
    select: {label: 'label', heading: 'heading'},
    prepare: ({label, heading}) => describe('Aesthetic Range', label || heading, 'Icon tray'),
  },
})

/*
  Media Row, and the two item types it holds.

  Replaces the need for a separate "Two Videos" and "Three Videos" block: a row
  is a list of slots, and each slot is independently an image or a video. Three
  animated GIFs across, two videos side by side, a video next to a mockup - all
  the same block, and the layout adapts to how many items are in it.

  Two named member types rather than one object with both an image and a URL
  field, because Sanity then offers a straight "Image or Video?" choice when you
  add an item, instead of an object with half its fields left blank.

  Two Images and Three Images are kept, not removed: existing case studies use
  them, and there is no reason to break working content.
*/
export const mediaImage = defineType({
  name: 'mediaImage',
  title: 'Image',
  type: 'object',
  // A Back to row bar at the top (components/rowEditor/RowItemInput.tsx).
  components: {input: RowItemInput},
  fields: [
    image('image', 'Image'),
    captionField(),
    defineField({
      name: 'linkTo',
      title: 'Links to',
      type: 'reference',
      to: [{type: 'caseStudy'}],
      options: {filter: 'pageType == "Case Study"', disableNew: true},
      description: 'Optional. Clicking this picture goes to that case study.',
    }),
  ],
  preview: {
    select: {media: 'image', title: 'caption', alt: 'image.alt'},
    prepare: ({media, title, alt}) => ({title: captionPlain(title) || alt || 'Image', media}),
  },
})

export const mediaVideo = defineType({
  name: 'mediaVideo',
  title: 'Video',
  type: 'object',
  // A Back to row bar at the top (components/rowEditor/RowItemInput.tsx).
  components: {input: RowItemInput},
  fields: [
    /*
      The URL is first now. It used to sit under all seven behaviour fields,
      under a description that said "leave empty when uploading a file above" -
      pointing at fields that are now folded away. The two ways to name a video
      belong next to each other.
    */
    defineField({
      name: 'url',
      title: 'Video URL (YouTube or Vimeo)',
      type: 'url',
      description:
        'For long or sound-on videos only. Leave empty when uploading a file ' +
        'instead. An upload wins if both are filled in.',
    }),
    ...videoBehaviourFields('primary'),
    captionField(),
  ],
  fieldsets: videoFieldsets('primary'),
  // With a picture: poster, else a YouTube/Vimeo still, else the first frame.
  preview: {
    select: {title: 'caption', url: 'url', videoSrc: 'videoSrc', videoPoster: 'videoPoster'},
    prepare: ({title, url, videoSrc, videoPoster}: any) => ({
      title: captionPlain(title) || 'Video',
      subtitle: url || videoSrc,
      media: videoPoster?.asset ? videoPoster : videoPreviewMedia(url, videoSrc),
    }),
  },
})

/*
  TEXT IN A MEDIA ROW (Studio stage 2). A 50/50 image-and-words spread is a
  two-item row: a picture and one of these. Full editing (headings, bold,
  italic, lists, links), and a few small pictures - notes - that sit in the
  space under the words. How it is sized: src/lib/rowText.ts.
*/
export const mediaTextItem = defineType({
  name: 'mediaTextItem',
  title: 'Text',
  type: 'object',
  // A Back to row bar at the top (components/rowEditor/RowItemInput.tsx).
  components: {input: RowItemInput},
  fields: [
    defineField({
      name: 'body',
      title: 'Text',
      type: 'array',
      of: [
        {
          type: 'block',
          styles: [
            {title: 'Normal', value: 'normal'},
            // h2, h3 and a quote are what Pages' buttons write everywhere; h4 is what older text holds
            {title: 'Heading', value: 'h2'},
            {title: 'Smaller heading', value: 'h3'},
            {title: 'Small heading', value: 'h4'},
            {title: 'Quote', value: 'blockquote'},
          ],
          lists: [
            {title: 'Bullets', value: 'bullet'},
            {title: 'Numbers', value: 'number'},
          ],
          marks: {
            decorators: [
              {title: 'Bold', value: 'strong'},
              {title: 'Italic', value: 'em'},
            ],
            annotations: [wordsLink],
          },
        },
      ],
    }),
    defineField({
      name: 'notes',
      title: 'Notes under the text',
      type: 'array',
      description: 'Small pictures that sit in the space below the words.',
      of: [imageSpec() as any], // imageSpec returns a loose record (the known tsc baseline)
      options: {layout: 'grid'},
      validation: (Rule) => Rule.max(NOTES_MAX),
    }),
  ],
  preview: {
    select: {body: 'body', notes: 'notes'},
    prepare: ({body, notes}) => {
      const first = (body ?? []).map((b: any) => (b.children ?? []).map((c: any) => c.text).join('')).find((t: string) => t.trim())
      const n = notes?.length ?? 0
      return {title: first || 'Text', subtitle: n ? `${n} note${n === 1 ? '' : 's'}` : undefined}
    },
  },
})

export const mediaRowSection = defineType({
  name: 'mediaRowSection',
  title: 'Media Row (images and/or videos across)',
  type: 'object',
  // Edited as a row: miniature, chips, drag (components/rowEditor/). In the
  // page builder's list, each row is drawn as a small picture of itself.
  components: {input: MediaRowInput, preview: RowPreview as any},
  fields: [
    defineField({
      name: 'items',
      title: 'Items',
      type: 'array',
      of: [{type: 'mediaImage'}, {type: 'mediaVideo'}, {type: 'mediaTextItem'}],
      // Same reason as the Page Builder array in caseStudy.ts: a Video item is
      // a URL, a poster with its own alt text, and two collapsed panels. That
      // is not a popover's worth of form.
      // Drawn by the row editor; kept here, hidden, because Sanity opens each
      // item's editor from this list (components/rowEditor/HiddenItemsField.tsx).
      components: {field: HiddenItemsField},
      options: {modal: {type: 'dialog', width: 'auto'}},
      description:
        'Two or three reads best. Four still works. On a phone they stack ' +
        'vertically whatever you choose, because three things side by side on ' +
        'a 390px screen is unreadable.',
      validation: (Rule) => Rule.min(1).max(4),
    }),
    defineField({
      name: 'heading',
      type: 'string',
      description: 'Optional heading above the row.',
    }),
    /*
      HOW THE ROW DIVIDES ITS WIDTH.

      By default each item's width comes from its own shape, so a wide photo
      beside a tall one splits the row 69/31, and a row of tall items pulls in
      narrower than a row of wide ones. Nothing is ever cropped, which is the
      right default for work whose edges matter - a mark, a flyer, a poster.

      Equal slots is the other discipline, and it is what makes a page of
      loose images read as a grid: every slot the same width, every row the
      same width, whatever is in them. The cost is that an item whose shape
      differs from the slot has to either be cropped or sit inside with space
      around it - so that choice is the same field.
    */
    defineField({
      name: 'rowLayout',
      title: 'Layout',
      type: 'string',
      options: {
        list: [
          {title: 'Sized by shape - widths follow each image, never cropped', value: 'shape'},
          {title: 'Equal slots - images sit inside, never cropped', value: 'fit'},
          {title: 'Equal slots - images fill the slot and are cropped', value: 'fill'},
        ],
        layout: 'radio',
      },
      initialValue: 'shape',
      description:
        'Equal slots keeps every row the same width, which reads as a grid ' +
        'rather than a stack of rows. Use "fill" for photography that can ' +
        'take a crop, and "sit inside" for artwork whose edges matter.',
    }),
    defineField({
      name: 'cellShape',
      title: 'Slot shape',
      type: 'string',
      // Meaningless while widths come from the images themselves.
      hidden: ({parent}: any) => !parent?.rowLayout || parent.rowLayout === 'shape',
      options: {
        // The list lives in lib/rowShapes.ts so the row editor's chips use it too.
        list: SLOT_SHAPES,
        layout: 'radio',
      },
      initialValue: 'auto',
      description:
        'Automatic is right nearly always: the slots take the shape of the ' +
        'widest image here, so nothing is made smaller than the row and the ' +
        'only space added is beside the narrower ones. Pick a shape when you ' +
        'want one imposed - Tall for a row of phone-shaped video, Landscape ' +
        'across several rows of photography that should all match.',
    }),
    /*
      A PANEL BEHIND THE ROW.

      The one answer to work whose shape cannot fill a wide column. A lone
      4:5 poster reaches 38% of the measure and three 9:16 clips reach 68% -
      measured - and no setting changes that, because a row bounded by its
      height is as wide as its shapes make it. Cropping is the wrong trade
      when the shape IS the work.

      So the panel reaches the edge instead, and the pictures sit on it. The
      space around them becomes part of the presentation rather than a
      shortfall, which is what it already looks like on a page where every
      other block spans.
    */
    defineField({
      name: 'panel',
      title: 'Panel behind the row',
      type: 'string',
      options: {
        list: [
          {title: 'None', value: 'none'},
          {title: 'Light - a pale ground, the usual choice', value: 'light'},
          {title: 'Dark', value: 'dark'},
        ],
        layout: 'radio',
      },
      initialValue: 'none',
      description:
        'For work that cannot fill the column on its own - phone-shaped ' +
        'video, a single poster, anything tall. The panel spans the page and ' +
        'the pictures sit on it at their own shape, so nothing is cropped and ' +
        'the block still reaches both edges.',
    }),
    defineField({
      name: 'arrangement',
      title: 'Arrangement',
      type: 'string',
      options: {
        list: [
          {title: 'Row', value: 'row'},
          {title: 'Grid', value: 'grid'},
          {title: 'Cluster', value: 'cluster'},
          {title: 'Gather', value: 'gather'},
          {title: 'Gather lead left', value: 'gatherL'},
          {title: 'Gather lead right', value: 'gatherR'},
        ],
        layout: 'radio',
      },
      initialValue: 'row',
      // Words in the row are not placed by a fill; the pictures and videos are.
      hidden: ({parent}: any) => (parent?.items ?? []).some((i: any) => i?._type === 'mediaTextItem'),
      description: 'How the group fills its box across the page: Row is the usual one, the others are the Rooms fills. On a phone they stack as a row does.',
    }),
    defineField({
      name: 'edgeToEdge',
      title: 'Edge to edge',
      type: 'boolean',
      initialValue: false,
      description: 'Breaks the group out to the full width of the window.',
    }),
    // All six columns instead of the middle four. Set in Studio's Pages tool, on the picture; the form does not show it.
    defineField({name: 'wide', title: 'Full width', type: 'boolean', hidden: true}),
    labelField(),
  ],
  /*
    Counts the videos, because "3 item(s)" does not tell you a row contains
    one - and a Media Row is one of the four blocks that can put a video on the
    page while being listed under a name that does not say so.
  */
  preview: {
    select: {label: 'label', heading: 'heading', items: 'items', rowLayout: 'rowLayout', cellShape: 'cellShape', panel: 'panel'},
    prepare: ({label, heading, items, rowLayout, cellShape, panel}) => {
      const n = items?.length ?? 0
      const videos = (items ?? []).filter((i: any) => i?._type === 'mediaVideo').length
      const count = `${n} item${n === 1 ? '' : 's'}`
      const clips = videos ? `${videos} video${videos === 1 ? '' : 's'}` : undefined
      // items and settings ride along for RowPreview's picture of the row.
      return {...describe('Media Row', label || heading, count, clips), items, rowLayout, cellShape, panel}
    },
  },
})

/*
  Media + Text - Image + Text, generalised so the media half can be a video.

  The image and the video are separate fields rather than a one-item list,
  matching how a case study hero already works: fill in the video and it plays
  instead of the image. That pattern is already on this site, so it is one less
  thing to learn.
*/

/*
  MOSAIC (Chris, 18 Dec). The old Grid block (built, never used) is the Mosaic
  block: pictures only, in the order listed, packed into one screen the way
  the portfolio's All view packs them (src/lib/layout/mosaic.ts). No sizes,
  no links, no controls, and no words unless a picture is given a caption. The code name stays
  gridSection so nothing saved is orphaned; the old words tiles (gridWords)
  are no longer offered, and no published page held one when this was made.
*/
const gridPicture = defineType({
  name: 'gridPicture',
  title: 'Picture',
  type: 'object',
  fields: [
    imageSpec({name: 'image', title: 'Picture'}),
    defineField({name: 'caption', title: 'Caption (optional)', type: 'string', description: 'The only words a Mosaic shows. Left empty, the picture has none.'}),
  ],
  preview: {
    select: {media: 'image', alt: 'image.alt', caption: 'caption'},
    prepare: ({media, alt, caption}) => ({title: caption || alt || 'Picture', media}),
  },
})
const gridWords = defineType({
  name: 'gridWords',
  title: 'Words',
  type: 'object',
  fields: [
    defineField({name: 'text', title: 'Words', type: 'array', of: [{type: 'block'}]}),
    defineField({name: 'size', title: 'Size', type: 'string'}),
  ],
})
export const gridSection = defineType({
  name: 'gridSection',
  title: 'Mosaic (pictures filling one screen)',
  type: 'object',
  fields: [
    defineField({
      name: 'tiles',
      title: 'Pictures',
      type: 'array',
      description: 'In order. They fill one screen as a mosaic; a click on one grows it.',
      of: [{type: 'gridPicture'}],
    }),
  ],
  preview: {
    select: {tiles: 'tiles'},
    prepare: ({tiles}) => ({title: 'Mosaic', subtitle: `${tiles?.length ?? 0} pictures`}),
  },
})

/*
  GATHER (December 2026). The portfolio's gather on any page. Chris wanted
  it "clickable, but also able to be set": the pieces chosen here rest as a
  filled grid, or open with the first one already large and the rest
  gathered beside it, and a visitor clicking any piece makes that one the
  centre. The layout is src/lib/gather.ts - the same one the layout editor
  can use for a box.
*/
export const gatherSection = defineType({
  name: 'gatherSection',
  title: 'Gather (pieces that open and gather)',
  type: 'object',
  fields: [
    defineField({name: 'heading', title: 'Heading (optional)', type: 'string'}),
    defineField({
      name: 'pieces',
      title: 'Pieces',
      type: 'array',
      description:
        'In order. Any pieces or projects from the portfolio. Clicking one on the page opens it large and gathers the rest beside it.',
      of: [
        {
          type: 'reference',
          to: [{type: 'caseStudy'}],
          options: {filter: 'category != "Sketch"', disableNew: true},
        },
      ],
      validation: (Rule) => Rule.min(2).max(40).unique(),
    }),
    defineField({
      name: 'openFirst',
      title: 'Open with the first piece',
      type: 'boolean',
      initialValue: true,
      description: 'On: the page opens with the first piece large and the rest gathered beside it. Off: the pieces rest as a grid until someone clicks one.',
    }),
    defineField({
      name: 'side',
      title: 'The opened piece sits on the',
      type: 'string',
      options: {list: [{title: 'Left', value: 'left'}, {title: 'Right', value: 'right'}], layout: 'radio', direction: 'horizontal'},
      initialValue: 'left',
    }),
  ],
  preview: {
    select: {heading: 'heading', pieces: 'pieces', openFirst: 'openFirst', first: 'pieces.0.thumbnail', firstMain: 'pieces.0.mainImage', firstTitle: 'pieces.0.title'},
    prepare: ({heading, pieces, openFirst, first, firstMain, firstTitle}) => ({
      title: heading || 'Gather',
      subtitle: `${pieces?.length ?? 0} pieces - ${openFirst === false ? 'rests as a grid' : `opens with ${firstTitle ?? 'the first'}`}`,
      media: first ?? firstMain,
    }),
  },
})

/*
  LAYOUT (December 2026). The page builder's way into the layout engine: pick a
  layout kept from the Layouts tool, write the text and add the pictures, and
  they take the layout's boxes in order, exactly as a post does. Layouts hold
  boxes only (no content), so nothing private reaches the public dataset.
*/
export const layoutSection = defineType({
  name: 'layoutSection',
  title: 'Layout (text and pictures on a saved layout)',
  type: 'object',
  fields: [
    defineField({
      name: 'layout',
      title: 'Layout',
      type: 'reference',
      to: [{type: 'layout'}],
      options: {disableNew: true},
      description: 'One kept from the Layouts tool. The text and pictures below fill its boxes in reading order.',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'body',
      title: 'Text and pictures',
      type: 'array',
      of: [{type: 'block'}, imageSpec()],
    }),
    labelField(),
  ],
  preview: {
    select: {label: 'label', layout: 'layout.title', body: 'body'},
    prepare: ({label, layout, body}) => describe('Layout', label, layout, `${body?.length ?? 0} items`),
  },
})

/* A button: words and where it goes. Made and changed on the page itself in the Pages tool (tools/pages/BlockFace.tsx). */
export const buttonSection = defineType({
  name: 'buttonSection',
  title: 'Button',
  type: 'object',
  fields: [
    defineField({name: 'label', title: 'Words', type: 'string'}),
    defineField({
      name: 'link',
      title: 'Link',
      type: 'string',
      description: 'A page here starts with / (like /contact). Anywhere else, paste the full address.',
      validation: (Rule) => Rule.custom((link) => buttonProblem(link) ?? true),
    }),
    defineField({name: 'outline', title: 'Outlined', type: 'boolean'}),
  ],
  preview: {
    select: {title: 'label', subtitle: 'link'},
    prepare: ({title, subtitle}) => ({title: title || 'Button', subtitle}),
  },
})

/* The contact form of /contact, on any page. Nothing to set: its words are the Contact Form document. One to a page. */
export const contactFormSection = defineType({
  name: 'contactFormSection',
  title: 'Contact form',
  type: 'object',
  // An object needs at least one field.
  fields: [defineField({name: 'note', type: 'string', hidden: true})],
  preview: {prepare: () => ({title: 'Contact form'})},
})

/* One row of the Homepage picks under a heading, on any page. Which pieces: siteSettings.featuredWork, picked once for all. */
export const workSection = defineType({
  name: 'workSection',
  title: 'Work',
  type: 'object',
  fields: [defineField({name: 'heading', title: 'Heading', type: 'string', description: 'Empty shows Recent work. The pieces are the Homepage picks in Site settings.'})],
  preview: {select: {title: 'heading'}, prepare: ({title}) => ({title: title || 'Recent work', subtitle: 'Work'})},
})

/*
  HOME'S OWN PARTS (src/lib/homeBlocks.ts), edited on Home in Pages. On no other page, and in no Add menu.
*/
const projectList = (title: string, description: string) => defineField({
  name: 'projects', title, type: 'array', description,
  of: [{type: 'reference', to: [{type: 'caseStudy'}], options: {filter: 'pageType == "Case Study"'}}],
})
export const homeSectionTypes = [
  defineType({
    name: 'homeTopSection', title: 'Home: headline', type: 'object',
    fields: [
      defineField({name: 'heading', title: 'Headline', type: 'string'}),
      defineField({name: 'text', title: 'Words under it', type: 'text', rows: 3}),
      image('image', 'Your face beside it'),
    ],
    preview: {select: {title: 'heading', media: 'image'}, prepare: ({title, media}) => ({title: title || 'Headline', subtitle: 'Home', media})},
  }),
  defineType({
    name: 'homeRowSection', title: 'Home: case studies', type: 'object',
    fields: [projectList('Which projects, in which order', '3 to 5 fill the row. None, there is no row.')],
    preview: {prepare: () => ({title: 'Case studies', subtitle: 'Home'})},
  }),
  defineType({
    name: 'homeWorkSection', title: 'Home: the field of work', type: 'object',
    fields: [projectList('Which projects come first', 'The rest of the work follows them.')],
    preview: {prepare: () => ({title: 'The field of work', subtitle: 'Home'})},
  }),
  defineType({
    name: 'homeEndSection', title: 'Home: closing', type: 'object',
    fields: [defineField({name: 'heading', title: 'Closing words', type: 'string'}), image('image', 'Portrait')],
    preview: {select: {title: 'heading', media: 'image'}, prepare: ({title, media}) => ({title: title || 'Closing', subtitle: 'Home', media})},
  }),
]

/* Blog's own part: the posts, newest first. Nothing to set, so one hidden field, as the contact form has none to show. */
export const postListSection = defineType({
  name: 'postListSection', title: 'Posts', type: 'object',
  fields: [defineField({name: 'note', type: 'string', hidden: true})],
  preview: {prepare: () => ({title: 'Posts', subtitle: 'Blog'})},
})

export const caseStudySectionTypes = [
  ...homeSectionTypes,
  postListSection,
  statCalloutSection,
  textSection,
  buttonSection,
  contactFormSection,
  workSection,
  achievementsSection,
  videoHeroSection,
  aestheticRangeSection,
  // The two item types are registered too, because an array member type has to
  // exist in the schema even though nothing places it directly on a page.
  mediaImage,
  mediaVideo,
  mediaTextItem,
  mediaRowSection,
  gridPicture,
  gridWords,
  gridSection,
  gatherSection,
  layoutSection,
]
