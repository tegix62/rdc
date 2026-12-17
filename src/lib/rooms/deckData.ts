/*
  ROOM DECKS: THE WORDS AND SETTINGS A ROOM IS DRAWN WITH.

  Every client-facing label has a plain default (spec 2026-12-08, section 1),
  and Chris can rewrite any of them per template and per room. Deck settings
  (lattice, type, what happens inside a sketch set, the media row) are set per
  room and overridden per update. A saved layout keeps the seeds and locks
  Chris settled on, so the client sees what he published.

  Pure: no database, no DOM. The server uses it to validate writes and build
  the room JSON; stage 2's browser code uses it to read them back.

  On write, anything malformed is refused with a reason. On read, anything
  malformed falls back to the default, key by key, so a bad value can never
  blank a client's room.
*/

export const DEFAULT_LABELS = Object.freeze({
  questionsOne: 'A question for you',
  questionsMany: 'Questions for you',
  yes: 'Yes',
  no: 'No',
  youSaidYes: 'You said yes.',
  youSaidNo: 'You said no.',
  change: 'Change',
  youAsked: 'You asked',
  agreed: 'Already agreed',
  whereWeAre: 'Where we are',
  earlierUpdates: 'Earlier updates',
  latestUpdate: 'Latest update',
  stepOf: 'Step {n} of {total}',
  done: 'Done',
  now: 'Now',
  next: 'What happens next',
  waitingOne: '1 question for you',
  waitingMany: '{n} questions for you',
  nothingNeeded: 'Nothing needed from you',
  youPicked: 'You picked {n}',
  tapToEnlarge: 'Tap one to see it bigger.',
  goToSketch: 'Go to sketch',
  go: 'Go',
  yourPicks: 'Your picks',
  sendPicks: 'Send my picks',
  picksSent: 'Sent',
  noSuchSketch: 'There is no sketch {n}',
  typeANumber: 'Type a sketch number',
  update: 'Update {n}',
  endOf: 'End of update {n}',
  startHere: 'Start here.',
  pick: 'Pick',
  picked: 'Picked',
  youPickedThis: 'you picked this',
  menu: 'Menu',
  close: 'Close',
  // Words the deck draws that the spec's table left out (plan stage 2, Task 2):
  // with these, no English is written into the drawing code.
  sketch: 'Sketch',
  moodboard: 'Moodboard',
  video: 'Video',
  pageOf: 'page {i} of {n}',
  files: 'Your files',
  downloadAll: 'Everything (.zip)',
  review: 'Leave a Google review',
  refer: 'Refer someone',
  tellMe: 'Anything to tell me?',
  send: 'Send',
  thanksReferral: 'Thank you. Chris will reach out to them personally.',
  thanksFeedback: 'Thanks. Only Chris sees this.',
  whatsIncluded: 'What’s included',
  timeline: 'Timeline',
  week: 'Week {n}',
  pastPlan: 'A little past the plan',
  finishedEarly: 'Finished early',
  contract: 'Contract',
  contractSign: 'Review and sign',
  contractWaiting: 'Waiting for signature',
  contractSigned: 'Signed {date}',
  pay: 'Pay',
  youGet: 'You get',
  rounds: 'Rounds',
  sketchesVsFinals: 'Sketches vs. finals',
  previous: 'Previous',
  nextOne: 'Next',
  letsWork: 'Let’s work',
  allPages: 'Every page',
  notFinal: 'Not final',
});

export type LabelKey = keyof typeof DEFAULT_LABELS;
export const LABEL_MAX = 200;

const isKey = (k: string): k is LabelKey => Object.prototype.hasOwnProperty.call(DEFAULT_LABELS, k);
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const tryParse = (json: string | null | undefined): unknown => {
  if (json == null || json === '') return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/** Layers are JSON strings, lowest first (template, then room). Later layers win; bad input is skipped. */
export function mergeLabels(...layers: (string | null | undefined)[]): Record<LabelKey, string> {
  const out: Record<string, string> = {...DEFAULT_LABELS};
  for (const layer of layers) {
    const o = tryParse(layer);
    if (!isPlainObject(o)) continue;
    for (const [k, v] of Object.entries(o)) {
      if (isKey(k) && typeof v === 'string' && v.trim() && v.length <= LABEL_MAX) out[k] = v.trim();
    }
  }
  return out as Record<LabelKey, string>;
}

/** For writes: returns normalised JSON, or throws with the reason. */
export function validateLabels(json: string): string {
  const o = tryParse(json);
  if (!isPlainObject(o)) throw new Error('Labels must be a JSON object.');
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    if (!isKey(k)) throw new Error(`Unknown label: ${k}`);
    if (typeof v !== 'string') throw new Error(`Label ${k} must be text.`);
    const t = v.trim();
    if (!t) throw new Error(`Label ${k} is empty.`);
    if (t.length > LABEL_MAX) throw new Error(`Label ${k} is over ${LABEL_MAX} characters.`);
    out[k] = t;
  }
  return JSON.stringify(out);
}

/** "Step {n} of {total}" + {n: 2, total: 7} -> "Step 2 of 7". Unknown names stay as written. */
export function fillLabel(text: string, vars: Record<string, number | string>): string {
  return text.replace(/\{(\w+)\}/g, (m, name) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m));
}

import {cleanLatticeSpec} from '../layout/lattices.ts';
import type {LatticeSpec} from '../layout/types.ts';

// ---- Deck settings ---------------------------------------------------------

export type DeckSettings = {
  lattice: 'six' | 'rail' | 'mobile' | 'custom';
  /** one of Chris's own lattices (from the Layouts tool), kept with the settings so the room never needs Sanity to draw */
  latticeDef?: LatticeSpec;
  type: 'display' | 'two' | 'one';
  inside: 'dealt' | 'grid' | 'cluster' | 'gather' | 'gatherL' | 'gatherR' | 'browse';
  media: 0 | 1 | 2 | 3 | 4 | -3;
};

export const DEFAULT_DECK: Readonly<DeckSettings> = Object.freeze({lattice: 'six', type: 'display', inside: 'dealt', media: 2});

const DECK_VALUES: {[K in keyof DeckSettings]: readonly DeckSettings[K][]} = {
  lattice: ['six', 'rail', 'mobile', 'custom'],
  type: ['display', 'two', 'one'],
  inside: ['dealt', 'grid', 'cluster', 'gather', 'gatherL', 'gatherR', 'browse'],
  media: [0, 1, 2, 3, 4, -3],
};
const isDeckKey = (k: string): k is keyof DeckSettings => Object.prototype.hasOwnProperty.call(DECK_VALUES, k);

/** The layer of a custom lattice the deck deals on: the one with 3 to 8 columns nearest six. Null when it has none, or is not 58 units wide. */
export function deckLayerOf(spec: LatticeSpec): number | null {
  if (spec.widthUnits !== 58) return null;
  let best: number | null = null;
  spec.layers.forEach((l, i) => {
    if (l.count < 3 || l.count > 8) return;
    if (best === null || Math.abs(l.count - 6) < Math.abs(spec.layers[best].count - 6)) best = i;
  });
  return best;
}
/** A lattice spec the deck can use, or a plain sentence saying why not. */
export function deckSpec(raw: unknown): LatticeSpec {
  const spec = cleanLatticeSpec(raw);
  if (spec.widthUnits !== 58) throw new Error('A room needs a lattice 58 units wide.');
  if (deckLayerOf(spec) === null) throw new Error('A room needs a lattice with a layer of 3 to 8 columns.');
  return spec;
}
const okValue = (k: keyof DeckSettings, v: unknown) => (DECK_VALUES[k] as readonly unknown[]).includes(v);

/** Layers lowest first (room deck_json, then update settings_json); invalid values are skipped per key. */
export function parseDeck(...layers: (string | null | undefined)[]): DeckSettings {
  const out: Record<string, unknown> = {...DEFAULT_DECK};
  for (const layer of layers) {
    const o = tryParse(layer);
    if (!isPlainObject(o)) continue;
    for (const [k, v] of Object.entries(o)) {
      if (isDeckKey(k) && okValue(k, v)) out[k] = v;
      else if (k === 'latticeDef') { try { out.latticeDef = deckSpec(v); } catch { /* unusable: the room keeps its own grid */ } }
    }
    // an update's own lattice replaces the room's; a custom one with no usable definition is not a lattice at all
    if (layer === layers[layers.length - 1] && o.lattice !== undefined && o.lattice !== 'custom') delete out.latticeDef;
  }
  if (out.lattice === 'custom' && !out.latticeDef) out.lattice = 'six';
  return out as DeckSettings;
}

/** For writes. partial: true allows missing keys (an update's overrides); false needs every key (a room). */
export function validateDeck(json: string, {partial}: {partial: boolean}): string {
  const o = tryParse(json);
  if (!isPlainObject(o)) throw new Error('Deck settings must be a JSON object.');
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (k === 'latticeDef') { out.latticeDef = deckSpec(v); continue; }
    if (!isDeckKey(k)) throw new Error(`Unknown deck setting: ${k}`);
    if (!okValue(k, v)) throw new Error(`Deck setting ${k} cannot be ${JSON.stringify(v)}.`);
    out[k] = v;
  }
  if (out.lattice === 'custom' && !out.latticeDef) throw new Error('A custom grid needs its lattice.');
  if (!partial) for (const k of Object.keys(DECK_VALUES)) if (!(k in out)) throw new Error(`Deck setting ${k} is missing.`);
  return JSON.stringify(out);
}

// ---- Saved layout ----------------------------------------------------------

/** One box on a hand-made page (deck spec 3b): a block, or a range of its paragraphs / sketches, in field units. */
export type HandBox = {block: string; part?: [number, number]; x: number; y: number; w: number; h: number};
/** A hand-made page: after a block of the running order (null: the start), its boxes, and whether snapping is off. */
export type HandPage = {after: string | null; boxes: HandBox[]; free?: boolean};
/** The looks Chris chose for blocks on the phone (the rest are dealt): cover 0 to 3 (bit 1 ink, bit 2 the stage as the title), set 0 to 3 (grid, cluster, gather, gather with a lead; Browse is the Sets choice, never a look), board 0 or 1 (grid, cluster), next 0 or 1 (white, ink). */
export type PhoneLooks = {cover?: number; set?: number; board?: number; next?: number};
export const PHONE_LOOK_MAX: Record<keyof PhoneLooks, number> = {cover: 3, set: 3, board: 1, next: 1};

export type Layout = {seed: number; pages: Record<string, number>; locks: string[]; phoneSeed: number; phoneLooks?: PhoneLooks; /** blocks (by id) Chris set to half width on the phone: two in a row sit side by side */ phoneHalf?: string[]; hand?: Record<string, HandPage>; /** Shuffle or Try another has been used: a piece alone on a page may sit left, right or centred */ loose?: 1};

const isSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 2 ** 32;
const PAGE_KEY = /^\d+:\d+$/;
/** A page, or one of the update-wide draws Deal keeps while a page is locked (deck/steer.ts). */
const PIN_KEY = /^\d+:(\d+|mode|nx)$/;

const HAND_KEY = /^h[0-9a-z]{1,8}$/;
const half = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v * 2);
export function checkHand(v: unknown): Record<string, HandPage> {
  if (!isPlainObject(v)) throw new Error('Layout hand must be an object.');
  const keys = Object.keys(v);
  if (keys.length > 12) throw new Error('A layout holds at most 12 hand pages.');
  const out: Record<string, HandPage> = {};
  for (const k of keys) {
    if (!HAND_KEY.test(k)) throw new Error(`Hand page key ${k} must look like h1.`);
    const h = v[k];
    if (!isPlainObject(h)) throw new Error(`Hand page ${k} must be an object.`);
    if (h.after !== null && (typeof h.after !== 'string' || !h.after || h.after.length > 24)) throw new Error(`Hand page ${k}: after is a block id or null.`);
    if (!Array.isArray(h.boxes) || h.boxes.length > 12) throw new Error(`Hand page ${k} holds at most 12 boxes.`);
    const boxes: HandBox[] = h.boxes.map((raw: unknown) => {
      if (!isPlainObject(raw)) throw new Error(`Hand page ${k}: each box must be an object.`);
      const {block, part, x, y, w, h: bh} = raw;
      if (typeof block !== 'string' || !block || block.length > 24) throw new Error(`Hand page ${k}: a box needs a block id.`);
      if (!half(x) || !half(y) || !half(w) || !half(bh)) throw new Error(`Hand page ${k}: box sizes and places are in half units.`);
      if (x < 0 || y < 0 || w < 1 || bh < 1) throw new Error(`Hand page ${k}: a box is at least 1 unit across and starts inside the field.`);
      if (x + w > 58 || y + bh > 28) throw new Error(`Hand page ${k}: a box stays inside the field (58 by 28).`);
      if (part !== undefined && (!Array.isArray(part) || part.length !== 2 || !Number.isInteger(part[0]) || !Number.isInteger(part[1]) || part[0] < 0 || part[1] <= part[0])) throw new Error(`Hand page ${k}: a part is a range like [0, 3].`);
      return {block, ...(part ? {part: [part[0], part[1]] as [number, number]} : {}), x, y, w, h: bh};
    });
    out[k] = {after: h.after as string | null, boxes, ...(h.free === true ? {free: true} : {})};
  }
  return out;
}

function checkLayout(o: unknown): Layout {
  if (!isPlainObject(o)) throw new Error('Layout must be a JSON object.');
  const {seed, pages, locks, phoneSeed} = o;
  if (!isSeed(seed)) throw new Error('Layout seed must be a whole number from 0 to 2^32 - 1.');
  if (!isSeed(phoneSeed)) throw new Error('Layout phoneSeed must be a whole number from 0 to 2^32 - 1.');
  if (!isPlainObject(pages)) throw new Error('Layout pages must be an object.');
  const outPages: Record<string, number> = {};
  for (const [k, v] of Object.entries(pages)) {
    if (!PIN_KEY.test(k)) throw new Error(`Layout page key ${k} must look like 2:0.`);
    if (!isSeed(v)) throw new Error(`Layout page ${k} has a bad seed.`);
    outPages[k] = v;
  }
  if (!Array.isArray(locks)) throw new Error('Layout locks must be a list.');
  for (const k of locks) if (typeof k !== 'string' || !PAGE_KEY.test(k) || !(k in outPages)) throw new Error(`Locked page ${String(k)} has no seed.`);
  const hand = o.hand === undefined ? undefined : checkHand(o.hand);
  let phoneLooks: PhoneLooks | undefined;
  if (o.phoneLooks !== undefined) {
    if (!isPlainObject(o.phoneLooks)) throw new Error('Layout phoneLooks must be an object.');
    phoneLooks = {};
    for (const [k, v] of Object.entries(o.phoneLooks)) {
      if (!Object.hasOwn(PHONE_LOOK_MAX, k)) throw new Error(`Layout phoneLooks has no block called ${k}.`);
      if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > PHONE_LOOK_MAX[k as keyof PhoneLooks]) throw new Error(`Layout phoneLooks ${k} must be a whole number from 0 to ${PHONE_LOOK_MAX[k as keyof PhoneLooks]}.`);
      phoneLooks[k as keyof PhoneLooks] = v as number;
    }
  }
  let phoneHalf: string[] | undefined;
  if (o.phoneHalf !== undefined) {
    if (!Array.isArray(o.phoneHalf) || o.phoneHalf.length > 64 || o.phoneHalf.some((x: unknown) => typeof x !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(x))) throw new Error('Layout phoneHalf must be a list of block ids.');
    phoneHalf = [...new Set(o.phoneHalf as string[])];
  }
  return {seed, pages: outPages, locks: [...locks], phoneSeed, ...(phoneLooks && Object.keys(phoneLooks).length ? {phoneLooks} : {}), ...(phoneHalf && phoneHalf.length ? {phoneHalf} : {}), ...(hand && Object.keys(hand).length ? {hand} : {}), ...(o.loose === 1 ? {loose: 1 as const} : {})};
}

/** null when absent or invalid: the dealer then starts from its own seed. */
export function parseLayout(json: string | null | undefined): Layout | null {
  const o = tryParse(json);
  try {
    return checkLayout(o);
  } catch {
    // a bad hand, or a bad look, must not take the dealt layout with it
    if (isPlainObject(o) && ('hand' in o || 'phoneLooks' in o || 'phoneHalf' in o)) {
      const {hand: _hand, phoneLooks: _looks, phoneHalf: _half, ...rest} = o;
      try { return checkLayout(rest); } catch { return null; }
    }
    return null;
  }
}

/** For writes: normalised JSON, or throws with the reason. */
export function validateLayout(json: string): string {
  const o = tryParse(json);
  if (o === null) throw new Error('Layout must be JSON.');
  return JSON.stringify(checkLayout(o));
}
