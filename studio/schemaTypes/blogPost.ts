import {defineField, defineType} from 'sanity'
import {imageSpec} from './imageFields'
import {SlashCommandsPlugin} from '../components/SlashCommandsPlugin'
import {BlogPostPreviewBar} from '../components/BlogPostPreviewBar'

const CATEGORIES = ['Brand Identity', 'Merch & Apparel', 'Typography', 'Illustration', 'Process']

export default defineType({
  name: 'blogPost',
  title: 'Blog Post',
  type: 'document',
  // The Preview beside / Open in a tab bar above the post.
  components: {input: BlogPostPreviewBar},
  fields: [
    defineField({
      name: 'title',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {source: 'title'},
      validation: (Rule) => Rule.required(),
    }),
    defineField({name: 'author', type: 'string'}),
    defineField({name: 'publishedAt', title: 'Date published', type: 'datetime'}),
    defineField({
      name: 'category',
      title: 'Category',
      type: 'string',
      description:
        'Matches the project categories. Posts with a category show related ' +
        'work from that category at the bottom.',
      options: {list: CATEGORIES},
    }),
    /*
      Two images, and the difference is which page they appear on - which is now
      what they are called. "Main Image" and "Thumbnail Image" were near enough
      identical to be a coin toss.
    */
    imageSpec({
      name: 'thumbnailImage',
      title: 'Card image - the /blog index',
      description: 'Shown on the blog index. Falls back to the header image below.',
    }),
    imageSpec({
      name: 'mainImage',
      title: 'Header image - top of the post itself',
      description: 'Also used for the social share card when this post is linked.',
    }),
    /*
      Both of these are "a short description of the post", which is why they
      needed telling apart by where they surface rather than by wording.
    */
    defineField({
      name: 'excerpt',
      title: 'Excerpt - shown under the title on /blog',
      type: 'text',
      rows: 3,
    }),
    defineField({
      name: 'metaDescription',
      title: 'Search & social description - not shown on the site',
      type: 'string',
      description:
        'What Google and a shared link display. Falls back to the excerpt ' +
        'above when empty, so only fill this in when the two should differ.',
    }),
    defineField({
      name: 'audioNarration',
      title: 'Audio narration - your voice reading the post',
      type: 'file',
      options: {accept: 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg'},
      description:
        'Upload an MP3 or M4A of you reading this post. Shows a player at ' +
        'the top so visitors can listen instead of read.',
    }),
    /*
      One field for the whole post. The page builder blocks live INSIDE the
      writing, so a grid goes wherever it is wanted rather than only after
      the last paragraph. This replaces the earlier "sections" trial, which
      kept the blocks in a second field under the words and on the preview
      only; no post had used it, so nothing needed migrating.

      Two ways in, both from the keyboard or one click:
        - type /grid, /row, /image, /split, /video or /embed on an empty line, Enter
        - the + at the end of the toolbar, which has a search box
      See studio/components/slashCommands.ts.
    */
    defineField({
      name: 'body',
      title: 'Post',
      type: 'array',
      description:
        'Write as normal - "# " makes a heading, "- " a list. On an empty line, ' +
        'type /grid, /row, /image, /split, /video or /embed and press Enter to drop in a block.',
      // "Rows & images" first. Sanity always adds an All tab too, so the older
      // blocks stay reachable there until stage 4 converts them.
      options: {
        insertMenu: {
          filter: true,
          groups: [{name: 'main', title: 'Rows & images', of: ['mediaRowSection', 'image', 'embed', 'gridSection']}],
        },
      },
      components: {portableText: {plugins: SlashCommandsPlugin}},
      of: [
        {type: 'block'},
        imageSpec(),
        {type: 'gridSection'},
        {type: 'mediaRowSection'},
        {type: 'fullImageSection'},
        {type: 'mediaTextSection'},
        {type: 'videoSection'},
        {type: 'embed'},
      ],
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
