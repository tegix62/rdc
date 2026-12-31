/*
  WHICH PAGE-BUILDER BLOCKS CAN BE ADDED (Studio stage 1).

  Chris builds pages from media rows. The add menu offers those, Text (until
  stage 2 lets a media row hold text) and Grid. The rest are retired: still rendered and editable where a
  page already uses them, never offered for new content, and converted to
  media rows in stage 4.

  Used by components/BlockMenu.tsx; checked by scripts/test-studio-lib.mjs and
  scripts/test-schema-shape.mjs (which also holds that no block in a page
  builder is left unclassified).
*/
// One list with the Layout view's Add a box (src/lib/blocks.ts): the page builder offers the same blocks.
import {ADD_CHOICES} from '../../src/lib/blocks'
export const ADDABLE_BLOCKS: string[] = [...new Set(ADD_CHOICES.map((c) => c.type))]
// The Layout view is how a page is arranged now, so a layout block is no longer offered for new content; pages that
// already hold one still render it.
export const RETIRED_BLOCKS: string[] = ['layoutSection']

/** What an add menu offers of a field's types. */
export const addableTypes = <T extends {name: string}>(of: T[]): T[] => of.filter((t) => ADDABLE_BLOCKS.includes(t.name))

/*
  A picture of each offered block for the add menu's grid view (Studio stage
  2): simple line drawings in studio/static/blocks/, which Studio serves at
  /static/. Retired blocks are never offered, so they have none.
*/
export function blockPreviewUrl(name: string): string | undefined {
  return ADDABLE_BLOCKS.includes(name) ? `/static/blocks/${name}.svg` : undefined
}
