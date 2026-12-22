import {defineBehavior, raise} from '@portabletext/editor/behaviors'
import * as selectors from '@portabletext/editor/selectors'

/*
  Slash commands for the blog post body.

  Type one of these on an empty line and press Enter, and the line becomes
  that block, with a fresh paragraph after it so the writing carries on:

    /grid    Grid - pictures and words, sized
    /row     Media Row - two to four pictures or videos side by side
    /image   Full Image - one picture, full width
    /split   Media + Text - a picture beside a paragraph
    /video   Video
    /embed   Embed - a Bandcamp, Spotify, SoundCloud or Apple Music player
    /button  Button
    /next    Next box - in a post on a layout, the words below go in the next box

  Chris asked for posts that are "supremely easy to write in" with the page
  builder "from a slash command, so I can get a grid going whenever I want."
  Studio 3.99 has no slash menu of its own, but its editor accepts behaviors,
  and this is one: it waits for Enter, reads the line, and only acts on an
  exact match. Anything else - "/grid please", "/g", a URL - is left alone
  and Enter does what it always does.

  The new block arrives empty. Click it to fill it in, same as one added from
  the + menu.
*/
export const SLASH_COMMANDS: Record<string, string> = {
  grid: 'gridSection',
  row: 'mediaRowSection',
  image: 'mediaRowSection',
  // An image and words, side by side: a media row with a text item (stage 2).
  split: 'mediaRowSection',
  video: 'mediaRowSection',
  embed: 'embed',
  button: 'buttonSection',
  next: 'boxBreak',
}

const key = () => Math.random().toString(36).slice(2, 12)

/*
  What each command inserts. Most are a bare block of their type; /split is a
  media row already holding an image and a text item, in equal slots, so the
  50/50 spread is one command away.
*/
export function slashBlock(name: string): Record<string, any> | undefined {
  const type = SLASH_COMMANDS[name]
  if (!type) return undefined
  // A row of one picture or one video (stage 4 retired the old single blocks).
  if (name === 'image') return {_type: type, items: [{_type: 'mediaImage', _key: key()}]}
  if (name === 'video') return {_type: type, items: [{_type: 'mediaVideo', _key: key()}]}
  if (name === 'split') {
    return {
      _type: type,
      rowLayout: 'fit',
      items: [
        {_type: 'mediaImage', _key: key()},
        {_type: 'mediaTextItem', _key: key()},
      ],
    }
  }
  return {_type: type}
}

/*
  A factory rather than a constant, so nothing from the editor runs when this
  file is merely imported. The schema loader (scripts/lib/load-schema.mjs)
  imports every schema file in Node with the editor stubbed out, and a
  defineBehavior() call at import time is the one thing its stub cannot
  answer. The plugin builds it once, on first render.
*/
export const createSlashCommandBehavior = () => defineBehavior({
  on: 'insert.break',
  guard: ({snapshot}) => {
    const focus = selectors.getFocusTextBlock(snapshot)
    if (!focus) return false
    const text = focus.node.children
      .map((child) => ('text' in child && typeof child.text === 'string' ? child.text : ''))
      .join('')
      .trim()
      .toLowerCase()
    const match = /^\/([a-z]+)$/.exec(text)
    const block = match ? slashBlock(match[1]) : undefined
    if (!block) return false
    return {path: focus.path, block}
  },
  actions: [
    (_, {path, block}) => [
      // Order matters: each insert lands after the SELECTION, not after the
      // last insert. Selecting the new block first is what puts the
      // paragraph below it rather than between it and the command line.
      raise({type: 'insert.block', block, placement: 'after', select: 'end'}),
      raise({
        type: 'insert.block',
        block: {_type: 'block', style: 'normal', markDefs: [], children: [{_type: 'span', text: '', marks: []}]},
        placement: 'after',
        select: 'start',
      }),
      raise({type: 'delete.block', at: path}),
    ],
  ],
})
