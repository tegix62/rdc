import { toHTML } from '@portabletext/to-html';
import { imageUrl } from './image';
import { linkMark } from './linkMark';
import { embedHtml, parseEmbed } from './embed';

/** `holes`: the Pages tool only, where a picture not yet chosen, or an embed that is no player yet, keeps a place to be pressed. */
export function renderPortableText(blocks: unknown, holes = false): string {
  if (!blocks || !Array.isArray(blocks) || !blocks.length) return '';
  return toHTML(blocks as never, {
    components: {
      marks: {
        link: linkMark as never,
      },
      types: {
        /*
          An image block with no file attached renders nothing at all. Emitting
          `<img src="">` instead would ask the browser to fetch the current page
          as an image and draw a broken-image glyph in the middle of the prose -
          worse than the gap it replaces.
        */
        image: ({ value }) => {
          const src = imageUrl(value)?.width(1200).fit('max').url();
          if (!src) return holes ? '<div data-hole></div>' : '';
          return `<img src="${src}" alt="${value.alt ?? ''}" loading="lazy" />`;
        },
        /*
          A player from an allowed host, in the reading column. A paste that
          is not one renders nothing rather than anything from the paste -
          see lib/embed.ts.
        */
        embed: ({ value }) => {
          const e = parseEmbed(value?.code);
          return e ? embedHtml(e) : holes ? '<div data-hole></div>' : '';
        },
      },
    },
  });
}
