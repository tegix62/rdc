import {POST_CATEGORIES} from '../lib/categories'
import {defineField, defineType} from 'sanity'
import {imageSpec} from './imageFields'
import {wordsLink} from './wordsLink'
import {SlashCommandsPlugin} from '../components/SlashCommandsPlugin'
import {BlogPostPreviewBar} from '../components/BlogPostPreviewBar'


export default defineType({
  name: 'blogPost',
  title: 'Blog Post',
  type: 'document',
  // The "Open preview" button above the post.
  components: {input: BlogPostPreviewBar},
  /*
    WRITE FIRST (Studio stage 1). A post opens on Write: the header image, the
    title, and the post itself - laid out in the order the post reads. The
    rest is under Details: category, excerpt and date, then one folded More
    for the things with a sensible default. scripts/test-schema-shape.mjs
    holds this.
  */
  groups: [
    {name: 'write', title: 'Write', default: true},
    {name: 'details', title: 'Details'},
  ],
  fieldsets: [
    /*
      Folded so Write opens on the post itself (Chris: "For blog, I want to
      get to the text as fast as possible"). Open it once to set the title and
      header image when the post is new.
    */
    {name: 'heading', title: 'Title & header image', options: {collapsible: true, collapsed: true}},
    {
      name: 'more',
      title: 'More',
      options: {collapsible: true, collapsed: true},
      description: 'Card image, search description, address, author and audio narration. Each has a sensible default.',
    },
  ],
  fields: [
    /*
      Two images, and the difference is which page they appear on - which is
      what they are called. This one heads the post itself; the card image
      under Details > More is for the /blog index.
    */
    imageSpec({
      name: 'mainImage',
      title: 'Header image',
      group: 'write',
      fieldset: 'heading',
      description: 'Top of the post. Also the social share card, and the /blog card unless a card image is set under Details.',
    }),
    defineField({
      name: 'title',
      type: 'string',
      group: 'write',
      fieldset: 'heading',
      validation: (Rule) => Rule.required(),
    }),
    /*
      One field for the whole post. The page builder blocks live INSIDE the
      writing, so a grid goes wherever it is wanted rather than only after
      the last paragraph. This replaces the earlier "sections" trial, which
      kept the blocks in a second field under the words and on the preview
      only; no post had used it, so nothing needed migrating.

      Two ways in, both from the keyboard or one click:
        - type /grid, /row, /image, /split, /video, /button or /embed on an empty line, Enter
        - the + at the end of the toolbar, which has a search box
      See studio/components/slashCommands.ts.
    */
    defineField({
      name: 'body',
      group: 'write',
      title: 'Post',
      type: 'array',
      description:
        'Write as normal - "# " makes a heading, "- " a list. On an empty line, ' +
        'type /grid, /row, /image, /split, /video, /button or /embed and press Enter to drop in a block.',
      // "Rows & images" first. Sanity always adds an All tab too, so the older
      // blocks stay reachable there until stage 4 converts them.
      options: {
        insertMenu: {
          filter: true,
          groups: [{name: 'main', title: 'Rows & images', of: ['mediaRowSection', 'image', 'embed', 'buttonSection', 'gridSection', 'boxBreak']}],
        },
      },
      components: {portableText: {plugins: SlashCommandsPlugin}},
      of: [
        {type: 'block', marks: {annotations: [wordsLink]}},
        imageSpec({blog: true}),
        {type: 'gridSection'},
        {type: 'mediaRowSection'},
        {type: 'embed'},
        {type: 'buttonSection'},
        {type: 'boxBreak'},
      ],
    }),
    defineField({
      name: 'category',
      title: 'Category',
      type: 'string',
      group: 'details',
      description:
        'Matches the project categories. Posts with a category show related ' +
        'work from that category at the bottom.',
      options: {list: POST_CATEGORIES, layout: 'radio', direction: 'horizontal'},
    }),
    defineField({
      name: 'excerpt',
      title: 'Excerpt',
      type: 'text',
      rows: 3,
      group: 'details',
      description: 'Shown under the title on /blog. Keep it to a line or two.',
      validation: (Rule) => Rule.max(160).warning('Long for a card - aim for 160 characters or fewer.'),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Date published',
      type: 'datetime',
      group: 'details',
      description: 'Set to today when the post is created. Change it if you publish later.',
      initialValue: () => new Date().toISOString(),
    }),
    imageSpec({
      name: 'thumbnailImage',
      title: 'Card image',
      group: 'details',
      fieldset: 'more',
      description: 'Shown on the /blog index. Falls back to the header image.',
    }),
    /*
      Both this and the excerpt are "a short description of the post", told
      apart by where they surface rather than by wording.
    */
    defineField({
      name: 'metaDescription',
      title: 'Search description',
      type: 'string',
      group: 'details',
      fieldset: 'more',
      description:
        'What Google and a shared link display - not shown on the site. Falls ' +
        'back to the excerpt, so only fill this in when the two should differ.',
    }),
    defineField({
      name: 'slug',
      title: 'Address',
      type: 'slug',
      group: 'details',
      fieldset: 'more',
      description: 'The post lives at /blog/<this>. Press Generate to make it from the title.',
      options: {source: 'title'},
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'layoutSpec',
      title: 'Layout',
      type: 'text',
      rows: 2,
      group: 'details',
      fieldset: 'more',
      description:
        'Set by "Make post draft" in the Layouts tool: places the post\'s text and pictures on that layout, ' +
        'in order. Clear it to go back to one plain column. Boxes only, no images.',
    }),
    defineField({name: 'author', type: 'string', group: 'details', fieldset: 'more', initialValue: 'Chris Rumeau'}),
    defineField({
      name: 'audioNarration',
      title: 'Audio narration',
      type: 'file',
      group: 'details',
      fieldset: 'more',
      options: {accept: 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg'},
      description:
        'Your voice reading the post: an MP3 or M4A. Shows a player at the ' +
        'top so visitors can listen instead of read.',
    }),
  ],
  /*
    Three fields removed here, all confirmed read by nothing in src/:

      featured  a boolean set on all 5 posts
      color     set on 1
      length    "Read Length", set on 2

    Two of them - `color` and `length` - were invisible to the automated CMS
    audit, because it decides "is this read?" by grepping src/ for the field
    name and those names appear everywhere for unrelated reasons (CSS colour,
    Array.length). Found by hand instead. Worth knowing that blind spot exists.

    Stored values are cleared by studio/migration/unset-dead-fields.mjs, so
    Studio does not start reporting them as unknown fields on documents that
    still carry them.
  */
  preview: {
    select: {title: 'title', subtitle: 'author', media: 'thumbnailImage'},
  },
})
