/*
  FROM ROOM JSON TO THE DECK: the one path both the client page
  (src/scripts/room/room.ts) and the Rooms tool preview take, so what Chris
  previews is what the client sees (spec 2026-12-08, section 7).
*/
import {DEFAULT_LABELS, type LabelKey} from '../deckData.ts';
import type {Ctx} from './render.ts';
import type {DeckRoom, DeckUpdate} from './types.ts';
import type {Timeline} from '../timeline.ts';

/** room.json as roomView() writes it (src/lib/rooms/view.ts), the fields the deck reads. */
export type View = {
  status: 'pitch' | 'active' | 'closed' | 'off';
  company: string;
  isDeck?: boolean;
  intro: string | null;
  phases?: {name: string; status: 'done' | 'current' | 'upcoming'}[];
  files?: {number: number; caption: string | null; src: string | null}[];
  scope?: DeckRoom['scope'];
  timeline?: Timeline | null;
  links?: {pay: string | null; contract: string | null; contractSigned?: string | null; paid?: string | null};
  board?: {blocks: DeckRoom['board']; channelUrl: string | null; embed: boolean};
  ask?: {reviewUrl: string} | null;
  labels?: Ctx['labels'];
  updates?: DeckUpdate[];
  picks?: number[];
  /** the person whose link this is, so one browser keeps each person's notes apart */
  you?: string;
  canWrite?: boolean;
};

/** room.json, as the deck's room. */
export function toDeckRoom(v: View): DeckRoom {
  return {
    company: v.company,
    ...(v.isDeck ? {isDeck: true} : {}),
    status: v.status === 'closed' ? 'closed' : 'active',
    phases: v.phases ?? [],
    board: v.board?.blocks ?? [],
    files: (v.files ?? []).filter((f) => f.src).map((f) => ({number: f.number, caption: f.caption, src: f.src!})),
    ask: v.ask ?? null,
    intro: v.intro ?? null,
    scope: v.scope ?? null,
    timeline: v.timeline ?? null,
    links: v.links ?? null,
  };
}

export type PreviewOpts = {
  /** Words-panel text not yet saved; an empty string means "back to the default". */
  labels?: Partial<Record<LabelKey, string>>;
  /** The update being written, with the fields Chris has typed but not saved. */
  draft?: {number: number} & Partial<DeckUpdate>;
  /** "Show as client with N picks": the first N sketches of the draft (or newest update) count as picked. */
  picks?: number;
  base?: string;
  /** the Studio's phone preview marks each block so it can be touched and moved */
  tagBlocks?: boolean;
};

/** The client's drawing context for the Rooms tool preview: the client's own, with Chris's unsaved typing laid over it. */
export function previewCtx(view: View, opts: PreviewOpts = {}): Ctx {
  const labels = {...DEFAULT_LABELS, ...(view.labels ?? {})} as Ctx['labels'];
  for (const [k, v] of Object.entries(opts.labels ?? {})) (labels as Record<string, string>)[k] = v ? v : DEFAULT_LABELS[k as LabelKey];
  const d = opts.draft;
  const updates = (view.updates ?? []).map((u) => (d && u.number === d.number ? {...u, ...d} : u));
  const target = (d && updates.find((u) => u.number === d.number)) || updates[updates.length - 1];
  const sketches = (target?.items ?? []).filter((i) => i.kind === 'sketch' || i.kind === 'image').map((i) => i.number);
  return {
    labels,
    room: toDeckRoom(view),
    updates,
    picks: new Set(opts.picks ? sketches.slice(0, opts.picks) : (view.picks ?? [])),
    answers: new Map(),
    canWrite: !!view.canWrite && view.status === 'active',
    base: opts.base ?? '',
    forms: {referral: 'closed', feedback: 'closed'},
    tagBlocks: opts.tagBlocks,
    menu: !view.isDeck, // as on the client's page: the Menu, and the contract or Pay in the top line
  };
}
