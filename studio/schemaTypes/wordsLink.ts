/* The link in a page's words: a text, the words beside pictures, a post. A page here (/about) or a whole address; the
   Pages tool types it on the page (tools/pages/TypeWords.tsx) and src/lib/linkMark.ts draws it. */
export const wordsLink = {
  name: 'link',
  type: 'object',
  title: 'Link',
  fields: [
    {
      name: 'href',
      type: 'url',
      title: 'URL',
      validation: (Rule: any) => Rule.uri({scheme: ['http', 'https', 'mailto'], allowRelative: true}).required(),
    },
  ],
}
