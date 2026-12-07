import {defineField, defineType} from 'sanity'

/*
  In a post written on a layout, the line between two text boxes: the words
  above it go in one box, the words below it in the next. Pictures already
  end a box, so this is only needed between two runs of text. Make post
  draft puts them in; renders nothing on the site. See src/lib/layout/postFlow.ts.
*/
export default defineType({
  name: 'boxBreak',
  title: 'Next box',
  type: 'object',
  fields: [defineField({name: 'note', type: 'string', hidden: true})],
  preview: {prepare: () => ({title: '— Next box —'})},
})
