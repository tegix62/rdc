/*
  THE PHONE ORDER (spec 2026-12-08, section 4): one scroll, newest update
  first; each update a fixed sequence with a few dealt choices. The phone
  seed is the update's own (layout.phoneSeed), so Chris's redeal reaches
  phones too. Never reads picks or answers.
*/
import type {DeckSettings, Layout} from '../deckData.ts';
import {rng, pick, seedFor} from './grid.ts';
import {tilesOf} from './compose.ts';
import {mainSet, wordsOnCover} from './blocks.ts';
import type {Block, DeckRoom, DeckUpdate} from './types.ts';

/** 2 across up to 6 sketches, 3 up to 30, 4 beyond. */
export const phoneSetColumns = (n: number): 2 | 3 | 4 => (n <= 6 ? 2 : n <= 30 ? 3 : 4);

/** Big sets become a run of clusters of about 15, one per screenful. */
export function chunk15<T>(xs: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += 15) out.push(xs.slice(i, i + 15));
  return out;
}

export function phoneOrder(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null, opts: {last?: boolean} = {}): Block[] {
  const out = dealtOrder(u, room, settings, layout, opts);
  const looks = layout?.phoneLooks;
  if (!looks) return out;
  // The looks Chris chose replace the dealt ones AFTER the deal, so every other block keeps the look it was dealt.
  return out.map((b) => {
    // Sets: browse is an explicit choice that also draws the client's browse bar: a set look never overrides it
    const v = b.kind === 'cover' ? looks.cover : b.kind === 'set' ? (b.ref === 'board' ? looks.board : settings.inside === 'browse' ? undefined : looks.set) : b.kind === 'next' ? looks.next : undefined;
    return v === undefined ? b : {...b, variant: v};
  });
}

/** The mix on a phone: rows at their own shape, with or without a lead, or an even grid; a long set keeps to the two that stay readable. */
const mixVariant = (n: number, r: () => number): number => pick(r, n > 30 ? [0, 2] : [0, 2, 2, 3, 3]);
/** How the phone draws the sketches: 0 grid, 1 cluster, 2 gather, 3 gather with a lead, 4 browse. */
function setVariant(u: DeckUpdate, settings: DeckSettings, n: number, r: () => number): number {
  if (settings.inside === 'mix') return mixVariant(n, r);
  const mode = settings.inside !== 'dealt' && settings.inside !== 'large' ? settings.inside : u.setSource === 'board' ? 'cluster' : pick(r, ['grid', 'grid', 'cluster'] as const);
  return mode === 'cluster' ? 1 : mode === 'gather' ? 2 : mode === 'gatherL' || mode === 'gatherR' ? 3 : mode === 'browse' ? 4 : 0;
}

function dealtOrder(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null, opts: {last?: boolean} = {}): Block[] {
  const last = opts.last ?? true;
  const r = rng(layout ? layout.phoneSeed || 1 : seedFor(null, u.number, `p${u.number}`));
  const out: Block[] = [];
  const closed = room.status === 'closed';
  const tiles = tilesOf(u, room, mainSet(u.blocks));
  out.push({kind: 'cover', variant: (r() < 0.45 ? 1 : 0) | (r() < 0.5 ? 2 : 0)});
  if (u.blocks && u.blocks.length) return listed(u, room, settings, opts.last ?? true, r, tiles.length, out);
  if (closed && last && room.files.length) out.push({kind: 'files', variant: 0});
  // Always full width, caption beneath (beside it the caption was a ~100px column); the draw is still taken so later choices keep their values.
  if (u.loom) { r(); out.push({kind: 'video', variant: 0}); }
  if (tiles.length) {
    out.push({kind: 'set', variant: setVariant(u, settings, tiles.length, r)});
  }
  if (u.quote) out.push({kind: 'quote', variant: 0});
  // no media row on the phone: the set above already shows every sketch, so the row only repeated the first ones
  if (u.questions.length) out.push({kind: 'questions', variant: 0});
  if (u.asked.length) out.push({kind: 'asked', variant: 0});
  if (u.agreed.length) out.push({kind: 'agreed', variant: 0});
  if (!closed && last && room.files.length) out.push({kind: 'files', variant: 0});
  if (!closed && last && room.ask) out.push({kind: 'ask', variant: 0});
  // where-we-are is the room's, not the update's: once, on the newest update, not under every one of them
  const prog = room.phases.length && last ? [{kind: 'progress' as const, variant: 0}] : [];
  const nx = u.next ? [{kind: 'next' as const, variant: r() < 0.4 ? 1 : 0}] : [];
  out.push(...(r() < 0.5 ? [...prog, ...nx] : [...nx, ...prog]));
  if (closed && last && room.ask) out.push({kind: 'ask', variant: 0});
  out.push({kind: 'end', variant: 0});
  return out;
}

/**
  With a block list (blocks spec, section 3) the phone scroll follows the list. The dealt choices (cover look, video
  beside its caption, how the set is drawn, the media row, the next panel) are drawn in the order the old fixed
  sequence drew them, so a list that is the default one keeps every variant. Opening words ride on the cover as before;
  with no words block they are left off (render). New page and own page mean nothing on one scroll.
*/
function listed(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, last: boolean, r: () => number, ntiles: number, out: Block[]): Block[] {
  const coverId = u.blocks!.find((x) => x.type === 'cover')?.id;
  if (out[0] && coverId) out[0] = {...out[0], id: coverId};
  for (const b of u.blocks!) {
    const from = out.length;
    switch (b.type) {
      case 'words':
        if (!wordsOnCover(u.blocks) && u.words.length) out.push({kind: 'words', variant: 0});
        break;
      case 'note':
        if (b.text?.trim()) out.push({kind: 'note', variant: 0, ref: b.id});
        break;
      case 'video':
        // Always full width, caption beneath: beside the video the caption was a ~100px column on a phone.
        // The draw is still taken, so every later choice in the order keeps the value it had.
        if (u.loom) { r(); out.push({kind: 'video', variant: 0}); }
        break;
      case 'set':
        if (b.items) {
          const k = tilesOf(u, room, b).length;
          if (k) out.push({kind: 'set', variant: mixVariant(k, r), ref: b.id});
        } else if (ntiles) {
          out.push({kind: 'set', variant: setVariant(u, settings, ntiles, r)});
        }
        break;
      case 'board':
        if (u.board?.length) out.push({kind: 'set', variant: settings.inside === 'mix' ? mixVariant(u.board.length, r) : settings.inside === 'grid' ? 0 : 1, ref: 'board'});
        break;
      case 'quote':
        if (u.quote) out.push({kind: 'quote', variant: 0});
        break;
      case 'media':
        break; // desktop only: the phone's set already shows every sketch
      case 'questions':
        if (u.questions.length) out.push({kind: 'questions', variant: 0});
        break;
      case 'asked':
        if (u.asked.length) out.push({kind: 'asked', variant: 0});
        break;
      case 'agreed':
        if (u.agreed.length) out.push({kind: 'agreed', variant: 0});
        break;
      case 'files':
        if (last && room.files.length) out.push({kind: 'files', variant: 0});
        break;
      case 'ask':
        if (last && room.ask) out.push({kind: 'ask', variant: 0});
        break;
      case 'progress':
        if (last && room.phases.length) out.push({kind: 'progress', variant: 0});
        break;
      case 'next':
        if (u.next) out.push({kind: 'next', variant: r() < 0.4 ? 1 : 0});
        break;
    }
    for (let i = from; i < out.length; i++) out[i] = {...out[i], id: b.id};
  }
  out.push({kind: 'end', variant: 0});
  return out;
}
