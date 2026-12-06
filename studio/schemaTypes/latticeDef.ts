import {defineField, defineType} from 'sanity'

/*
  A lattice Chris built in the Layouts tool: columns, tracks and gaps in
  units. Geometry only, nothing client-side, so it is safe in the public
  dataset. The spec is checked by cleanLatticeSpec (src/lib/layout/lattices.ts).
*/
export default defineType({
  name: 'latticeDef',
  title: 'Lattice',
  type: 'document',
  fields: [
    defineField({name: 'name', title: 'Name', type: 'string', validation: (rule) => rule.required(), readOnly: true}),
    defineField({
      name: 'spec',
      title: 'Spec',
      type: 'text',
      rows: 6,
      description: 'The lattice as JSON. Written by the Layouts tool; not meant for hand editing.',
      readOnly: true,
    }),
  ],
  preview: {select: {title: 'name'}},
})
