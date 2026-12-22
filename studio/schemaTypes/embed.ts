import {defineField, defineType} from 'sanity'
import {embedProblem, parseEmbed, EMBED_HOSTS} from '../../src/lib/embed'

/*
  An embed in a blog post or on a page - a Bandcamp, Spotify, SoundCloud or Apple Music
  player. Added with /embed, or from the + menu.

  The field takes whatever the service's "Share / Embed" button gives you.
  The site never puts that code on the page as-is: it reads the player's
  link out of it and writes its own iframe, and only for the hosts listed in
  src/lib/embed.ts. This field checks against the same list, so a paste that
  will not show on the site is flagged here, while writing.
*/
export default defineType({
  name: 'embed',
  title: 'Embed (Bandcamp, Spotify, SoundCloud, Apple Music)',
  type: 'object',
  fields: [
    defineField({
      name: 'code',
      title: 'Embed code',
      type: 'text',
      rows: 4,
      description:
        `Paste the embed code from the service's Share → Embed button (it starts with <iframe), ` +
        `or just the player link. Works with ${Object.values(EMBED_HOSTS).join(', ')}.`,
      validation: (rule) => rule.custom((code) => (code ? embedProblem(code) ?? true : true)),
    }),
  ],
  preview: {
    select: {code: 'code'},
    prepare: ({code}) => {
      const e = parseEmbed(code)
      return e
        ? {title: e.title, subtitle: `${e.service} embed`}
        : {title: code ? 'Embed - not shown yet' : 'Embed - paste the code', subtitle: code ? embedProblem(code) ?? '' : ''}
    },
  },
})
