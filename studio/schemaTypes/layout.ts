import {defineField, defineType} from 'sanity'

/*
  A layout kept from the Layouts tool. Placeholder content only: the spec is
  the box list (positions in lattice units and piece counts), never an image
  or file reference. The tool refuses to save anything that looks like an
  asset id (src/lib/layout/spec.ts), because this dataset is public and
  private client material must not reach it.
*/
export default defineType({
  name: 'layout',
  title: 'Layout',
  type: 'document',
  fields: [
    defineField({name: 'title', title: 'Title', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'latticeId',
      title: 'Lattice',
      type: 'string',
      options: {list: [{title: 'Gerstner', value: 'mobile'}, {title: 'Six', value: 'six'}, {title: 'Tufte', value: 'rail'}, {title: 'Room', value: 'room'}, {title: 'Post', value: 'post'}]},
      readOnly: true,
    }),
    defineField({
      name: 'spec',
      title: 'Spec',
      type: 'text',
      rows: 6,
      description: 'The layout as JSON. Written by the Layouts tool; not meant for hand editing.',
      readOnly: true,
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'latticeId'}},
})
