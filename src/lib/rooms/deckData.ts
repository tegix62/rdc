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
  stepOf: 'Step {n} of {total}',
  done: 'Done',
  now: 'Now',
  next: 'What happens next',
  waitingOne: '1 question for you',
  waitingMany: '{n} questions for you',
  nothingNeeded: 'Nothing needed from you',
  youPicked: 'You picked {n}',
  tapToEnlarge: 'Tap one to see it bigger.',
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
export function fillLabel(text: string, vars: Record<string, number>): string {
  return text.replace(/\{(\w+)\}/g, (m, name) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m));
}

// ---- Deck settings ---------------------------------------------------------

export type DeckSettings = {
  lattice: 'six' | 'rail';
  type: 'display' | 'two' | 'one';
  inside: 'dealt' | 'grid' | 'cluster' | 'gather';
  media: 0 | 1 | 2 | 3 | 4 | -3;
};

export const DEFAULT_DECK: Readonly<DeckSettings> = Object.freeze({lattice: 'six', type: 'display', inside: 'dealt', media: 2});

const DECK_VALUES: {[K in keyof DeckSettings]: readonly DeckSettings[K][]} = {
  lattice: ['six', 'rail'],
  type: ['display', 'two', 'one'],
  inside: ['dealt', 'grid', 'cluster', 'gather'],
  media: [0, 1, 2, 3, 4, -3],
};
const isDeckKey = (k: string): k is keyof DeckSettings => Object.prototype.hasOwnProperty.call(DECK_VALUES, k);
const okValue = (k: keyof DeckSettings, v: unknown) => (DECK_VALUES[k] as readonly unknown[]).includes(v);

/** Layers lowest first (room deck_json, then update settings_json); invalid values are skipped per key. */
export function parseDeck(...layers: (string | null | undefined)[]): DeckSettings {
  const out: Record<string, unknown> = {...DEFAULT_DECK};
  for (const layer of layers) {
    const o = tryParse(layer);
    if (!isPlainObject(o)) continue;
    for (const [k, v] of Object.entries(o)) if (isDeckKey(k) && okValue(k, v)) out[k] = v;
  }
  return out as DeckSettings;
}

/** For writes. partial: true allows missing keys (an update's overrides); false needs every key (a room). */
export function validateDeck(json: string, {partial}: {partial: boolean}): string {
  const o = tryParse(json);
  if (!isPlainObject(o)) throw new Error('Deck settings must be a JSON object.');
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (!isDeckKey(k)) throw new Error(`Unknown deck setting: ${k}`);
    if (!okValue(k, v)) throw new Error(`Deck setting ${k} cannot be ${JSON.stringify(v)}.`);
    out[k] = v;
  }
  if (!partial) for (const k of Object.keys(DECK_VALUES)) if (!(k in out)) throw new Error(`Deck setting ${k} is missing.`);
  return JSON.stringify(out);
}

// ---- Saved layout ----------------------------------------------------------

export type Layout = {seed: number; pages: Record<string, number>; locks: string[]; phoneSeed: number};

const isSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 2 ** 32;
const PAGE_KEY = /^\d+:\d+$/;
/** A page, or one of the update-wide draws Deal keeps while a page is locked (deck/steer.ts). */
const PIN_KEY = /^\d+:(\d+|mode|nx)$/;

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
  return {seed, pages: outPages, locks: [...locks], phoneSeed};
}

/** null when absent or invalid: the dealer then starts from its own seed. */
export function parseLayout(json: string | null | undefined): Layout | null {
  try {
    return checkLayout(tryParse(json));
  } catch {
    return null;
  }
}

/** For writes: normalised JSON, or throws with the reason. */
export function validateLayout(json: string): string {
  const o = tryParse(json);
  if (o === null) throw new Error('Layout must be JSON.');
  return JSON.stringify(checkLayout(o));
}
