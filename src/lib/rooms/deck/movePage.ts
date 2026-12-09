/*
  MOVING A PAGE (Chris, 2026-12-09: "dragging a thumbnail moves that page's blocks as one"). Pure: the Rooms tool
  saves the result. A dealt page moves by moving the blocks it holds in the running order, together and in their old
  order, to just after the last block of the page it lands behind. A hand-made page keeps its blocks and only changes
  the block it follows. The cover stays first. A block that spans several pages moves with all of them.
*/
import type {Layout} from '../deckData.ts';
import type {BlockSpec} from './blocks.ts';
import type {Page} from './types.ts';
import {blockOf} from './hand.ts';

const DECISIONS = ['questions', 'asked', 'agreed'] as const;

/** The blocks a page shows, each once, in the order they appear on it. */
export function pageBlockIds(page: Page, blocks: BlockSpec[], layout: Layout | null): string[] {
  const out: string[] = [];
  const add = (id: string | undefined) => { if (id && !out.includes(id)) out.push(id); };
  if (page.type === 'cover') return out;
  if (page.type === 'media') { add(blocks.find((b) => b.type === 'media')?.id); return out; }
  if (page.hand) { for (const b of layout?.hand?.[page.hand]?.boxes ?? []) add(b.block); return out; }
  if (/^\d+:b\d+$/.test(page.key)) { add(blocks.find((b) => b.type === 'board')?.id); return out; }
  for (const l of page.lay) {
    if (l.kind === 'decisions') for (const g of l.groups ?? DECISIONS) add(blocks.find((b) => b.type === g)?.id);
    else add(blockOf(l, blocks)?.block);
  }
  return out;
}

/** Move pages[from] to sit before pages[to] (to = pages.length: last). Null when nothing would change. */
export function movePage(pages: Page[], from: number, to: number, blocks: BlockSpec[], layout: Layout): {blocks: BlockSpec[]; layout: Layout} | null {
  if (from < 1 || from >= pages.length || to < 1 || to > pages.length || to === from || to === from + 1) return null;
  const page = pages[from];
  const moved = pageBlockIds(page, blocks, layout);
  const mine = (p: Page) => { const ids = pageBlockIds(p, blocks, layout); return ids.length > 0 && ids.every((id) => moved.includes(id)); };
  // the last block of the nearest page before the landing spot that is not part of what moves
  let prev: string | null = null;
  for (let i = to - 1; i >= 1; i--) {
    if (i === from || (!page.hand && mine(pages[i]))) continue;
    const p = pages[i];
    if (p.hand) { prev = layout.hand?.[p.hand]?.after ?? null; break; }
    const ids = pageBlockIds(p, blocks, layout).filter((id) => !moved.includes(id));
    if (ids.length) { prev = ids[ids.length - 1]; break; }
  }
  if (page.hand) {
    const h = layout.hand?.[page.hand];
    if (!h || (h.after ?? null) === prev) return null;
    return {blocks, layout: {...layout, hand: {...layout.hand, [page.hand]: {...h, after: prev}}}};
  }
  if (!moved.length) return null;
  const rest = blocks.filter((b) => !moved.includes(b.id));
  const at = prev == null ? Math.max(1, rest.findIndex((b) => b.type === 'cover') + 1) : rest.findIndex((b) => b.id === prev) + 1;
  if (at === 0) return null;
  const next = [...rest.slice(0, at), ...blocks.filter((b) => moved.includes(b.id)), ...rest.slice(at)];
  return next.every((b, i) => b.id === blocks[i].id) ? null : {blocks: next, layout};
}
