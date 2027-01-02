/*
  ROOM DECKS: BLOCKS (spec 2026-12-08 blocks, section 1). A block is one thing
  the client sees in an update, with its own wording. A running order is a list
  of blocks; the dealer reads it instead of a fixed order. Content (Chris's
  words, questions, sketches) stays where the deck spec put it: blocks say
  where and how it appears, and in which words.

  Pure: no database, no DOM. On write anything malformed is refused with a
  reason; on read it is dropped, so a bad value never blanks a client's room.
*/
import {LABEL_MAX, checkHand, type HandPage, type LabelKey} from '../deckData.ts';

export type BlockType = 'cover' | 'words' | 'note' | 'video' | 'set' | 'board' | 'quote' | 'media' | 'questions' | 'asked' | 'agreed' | 'progress' | 'next' | 'files' | 'ask' | 'newpage';

export type BlockSpec = {
  id: string;
  type: BlockType;
  /** alone on its page */
  own?: boolean;
  /** wording for this block's own fields */
  words?: Partial<Record<LabelKey, string>>;
  /** a note's heading and text; on the cover, this update's own title (none: the company or the stage, as dealt) */
  heading?: string;
  text?: string;
  /** Media past the first: the numbers of the pictures it shows. The one without them shows every picture no other holds */
  items?: number[];
  /** Media: false when the client looks and does not pick */
  pick?: false;
  /** Media: false when its pictures show no numbers */
  numbers?: false;
  /** Media, in a deck: true when its pictures are cropped to fill the page */
  crop?: true;
  /** words and note: true when its paragraphs run to both edges */
  justify?: true;
};

/** The label keys a block of each type can reword. */
export const WORDING: Record<BlockType, LabelKey[]> = {
  cover: [],
  words: [],
  note: [],
  video: ['startHere'],
  set: ['tapToEnlarge'],
  board: ['boardTitle', 'tapToEnlarge'],
  quote: [],
  media: [],
  questions: ['questionsOne', 'questionsMany', 'yes', 'no', 'youSaidYes', 'youSaidNo', 'change'],
  asked: ['youAsked'],
  agreed: ['agreed'],
  progress: ['whereWeAre', 'stepOf', 'done', 'now'],
  next: ['next'],
  files: ['files', 'downloadAll'],
  ask: ['review', 'refer'],
  newpage: [],
};

const TYPES = Object.keys(WORDING) as BlockType[];
/** Text, Media and new pages may repeat; every other kind shows one thing, so it appears once (a second would draw the same content twice). */
export const REPEATABLE: BlockType[] = ['note', 'set', 'newpage'];
/** One Media holds what no other does; past it each says which pictures are its own. */
const again = (b: {type: BlockType; items?: unknown}, out: BlockSpec[]) => (b.type === 'set' ? !Array.isArray(b.items) && !!mainSet(out) : !REPEATABLE.includes(b.type) && out.some((x) => x.type === b.type));
/** The Media that shows every picture no other one holds. */
export const mainSet = (blocks: BlockSpec[] | null | undefined): BlockSpec | undefined => blocks?.find((b) => b.type === 'set' && !b.items);
/** The Media a picture is in. */
export const setOf = (blocks: BlockSpec[] | null | undefined, number: number): BlockSpec | undefined => blocks?.find((b) => b.items?.includes(number)) ?? mainSet(blocks);
const isNumber = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
export const MAX_BLOCKS = 60;
export const NOTE_MAX = 2000;
export const TITLE_MAX = 80;

// Questions first: what the client must answer sits right under the cover (spec 2026-12-09, "For you").
const ACTIVE: BlockType[] = ['cover', 'questions', 'video', 'words', 'set', 'board', 'media', 'quote', 'asked', 'agreed', 'files', 'ask', 'progress', 'next'];
const CLOSED: BlockType[] = ['cover', 'files', 'video', 'words', 'set', 'board', 'media', 'quote', 'questions', 'asked', 'agreed', 'progress', 'next', 'ask'];

/** The order a room starts with: what the dealer did before blocks existed, for each room status. */
export function defaultOrder(status: 'pitch' | 'active' | 'closed'): BlockSpec[] {
  return (status === 'closed' ? CLOSED : ACTIVE).map((type, i) => ({id: `b${i + 1}`, type}));
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const tryParse = (json: string | null | undefined): unknown => {
  if (json == null || json === '') return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};
const wordingOf = (type: BlockType, v: unknown): Partial<Record<LabelKey, string>> | null => {
  if (!isObj(v)) return null;
  const out: Partial<Record<LabelKey, string>> = {};
  for (const [k, t] of Object.entries(v)) {
    if (!WORDING[type].includes(k as LabelKey) || typeof t !== 'string' || !t.trim() || t.length > LABEL_MAX) return null;
    out[k as LabelKey] = t.trim();
  }
  return out;
};

/** For writes: returns normalised JSON, or throws with the reason. */
export function validateBlocks(json: string): string {
  const a = tryParse(json);
  if (!Array.isArray(a)) throw new Error('Blocks must be a list.');
  if (a.length > MAX_BLOCKS) throw new Error(`A running order holds at most ${MAX_BLOCKS} blocks.`);
  const ids = new Set<string>();
  const out: BlockSpec[] = [];
  for (const raw of a) {
    if (!isObj(raw)) throw new Error('Each block must be an object.');
    const {id, type} = raw;
    if (typeof id !== 'string' || !id || id.length > 24) throw new Error('Each block needs an id.');
    if (ids.has(id)) throw new Error(`Block id ${id} is used twice.`);
    ids.add(id);
    if (typeof type !== 'string' || !TYPES.includes(type as BlockType)) throw new Error(`Unknown block type: ${String(type)}`);
    if (again(raw as {type: BlockType}, out)) throw new Error(`A running order has one ${type} block.`);
    const b: BlockSpec = {id, type: type as BlockType};
    if (raw.own === true) b.own = true;
    if (raw.words !== undefined) {
      for (const [k, t] of Object.entries(isObj(raw.words) ? raw.words : {})) {
        if (!WORDING[b.type].includes(k as LabelKey)) throw new Error(`A ${b.type} block cannot reword ${k}.`);
        if (typeof t !== 'string' || !t.trim()) throw new Error(`Wording ${k} is empty.`);
        if (t.length > LABEL_MAX) throw new Error(`Wording ${k} is over ${LABEL_MAX} characters.`);
      }
      const w = wordingOf(b.type, raw.words);
      if (w && Object.keys(w).length) b.words = w;
    }
    if (b.type === 'set') {
      if (raw.items !== undefined) {
        if (!Array.isArray(raw.items) || !raw.items.every(isNumber)) throw new Error('The pictures of a Media block are numbers.');
        if (new Set(raw.items).size < raw.items.length || out.some((x) => x.items?.some((n) => (raw.items as number[]).includes(n)))) throw new Error('A picture is in one Media block.');
        b.items = raw.items;
      }
      if (raw.pick === false) b.pick = false;
      if (raw.numbers === false) b.numbers = false;
      if (raw.crop === true) b.crop = true;
    }
    if (b.type === 'cover' && raw.heading !== undefined) {
      if (typeof raw.heading !== 'string') throw new Error('A cover title must be text.');
      if (raw.heading.trim().length > TITLE_MAX) throw new Error(`A cover title is at most ${TITLE_MAX} characters.`);
      if (raw.heading.trim()) b.heading = raw.heading.trim();
    }
    if ((b.type === 'note' || b.type === 'words') && raw.justify === true) b.justify = true;
    if (b.type === 'note') {
      for (const f of ['heading', 'text'] as const) {
        const v = raw[f];
        if (v === undefined) continue;
        if (typeof v !== 'string') throw new Error(`A note's ${f} must be text.`);
        if (v.length > NOTE_MAX) throw new Error(`A note's ${f} is over ${NOTE_MAX} characters.`);
        b[f] = v;
      }
    }
    out.push(b);
  }
  return JSON.stringify(out);
}

/** For reads: null for empty or malformed or []; bad entries are dropped. */
export function parseBlocks(json: string | null | undefined): BlockSpec[] | null {
  const a = tryParse(json);
  if (!Array.isArray(a)) return null;
  const out: BlockSpec[] = [];
  const ids = new Set<string>();
  for (const raw of a) {
    if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id || ids.has(raw.id) || typeof raw.type !== 'string' || !TYPES.includes(raw.type as BlockType)) continue;
    if (again(raw as {type: BlockType}, out)) continue;
    ids.add(raw.id);
    const b: BlockSpec = {id: raw.id, type: raw.type as BlockType};
    if (raw.own === true) b.own = true;
    const w = raw.words === undefined ? null : wordingOf(b.type, raw.words);
    if (w && Object.keys(w).length) b.words = w;
    if (b.type === 'set') {
      if (Array.isArray(raw.items)) b.items = [...new Set(raw.items.filter(isNumber))].filter((n) => !out.some((x) => x.items?.includes(n)));
      if (raw.pick === false) b.pick = false;
      if (raw.numbers === false) b.numbers = false;
      if (raw.crop === true) b.crop = true;
    }
    if (b.type === 'cover' && typeof raw.heading === 'string' && raw.heading.trim()) b.heading = raw.heading.trim().slice(0, TITLE_MAX);
    if ((b.type === 'note' || b.type === 'words') && raw.justify === true) b.justify = true;
    if (b.type === 'note') {
      if (typeof raw.heading === 'string') b.heading = raw.heading.slice(0, NOTE_MAX);
      if (typeof raw.text === 'string') b.text = raw.text.slice(0, NOTE_MAX);
    }
    out.push(b);
  }
  return out.length ? out : null;
}

/** `base` with the wording of the index-th block of that type laid over it. */
export function labelsFor(base: Record<LabelKey, string>, blocks: BlockSpec[] | null | undefined, type: BlockType, index = 0): Record<LabelKey, string> {
  const b = blocks?.filter((x) => x.type === type)[index];
  if (!b?.words) return base;
  const out = {...base};
  for (const [k, t] of Object.entries(b.words)) if (typeof t === 'string' && t.trim()) out[k as LabelKey] = t.trim();
  return out;
}

export type Setup = {id: string; name: string; blocks: BlockSpec[]; hand?: Record<string, HandPage>};

/**
  Hand pages as a setup or a new update keeps them: positions only. A part of a
  block (which paragraphs, which sketches) belongs to the update it was made in,
  so it is dropped; boxes of a block the list lacks, and pages that follow one
  it lacks, are dropped. Throws on a hand that is not valid. Returns undefined when nothing is left.
*/
export function cleanHand(input: unknown, blocks: BlockSpec[]): Record<string, HandPage> | undefined {
  const ids = new Set(blocks.map((b) => b.id));
  const out: Record<string, HandPage> = {};
  for (const [k, page] of Object.entries(checkHand(input))) {
    if (page.after !== null && !ids.has(page.after)) continue;
    const boxes = page.boxes.filter((b) => ids.has(b.block)).map(({part: _p, ...b}) => b);
    if (boxes.length) out[k] = {after: page.after, boxes, ...(page.free ? {free: true} : {}), ...(page.ground ? {ground: page.ground} : {})};
  }
  return Object.keys(out).length ? out : undefined;
}

/** For writes: a template's setups, each a name and a valid block list. Returns normalised JSON, or throws. */
export function validateSetups(input: unknown): string {
  if (!Array.isArray(input)) throw new Error('Setups must be a list.');
  if (input.length > 20) throw new Error('A template holds at most 20 setups.');
  const ids = new Set<string>();
  const out: Setup[] = [];
  for (const raw of input) {
    if (!isObj(raw)) throw new Error('Each setup must be an object.');
    const {id, name} = raw;
    if (typeof id !== 'string' || !id || id.length > 24) throw new Error('Each setup needs an id.');
    if (ids.has(id)) throw new Error(`Setup id ${id} is used twice.`);
    ids.add(id);
    if (typeof name !== 'string' || !name.trim()) throw new Error('Each setup needs a name.');
    if (name.trim().length > 60) throw new Error('A setup name is at most 60 characters.');
    const list = stripNotes(JSON.parse(validateBlocks(JSON.stringify(raw.blocks))));
    const hand = raw.hand === undefined ? undefined : cleanHand(raw.hand, list);
    out.push({id, name: name.trim(), blocks: list, ...(hand ? {hand} : {})});
  }
  return JSON.stringify(out);
}

/** A cover title is one update's, and so are the pictures a Media block holds: nothing that starts another update carries them on. */
export function stripCoverTitle(blocks: BlockSpec[]): BlockSpec[] {
  return blocks.filter((b) => !b.items).map((b) => {
    if (b.type !== 'cover' && b.type !== 'set') return b;
    const {heading: _h, pick: _p, numbers: _n, crop: _c, ...rest} = b;
    return rest;
  });
}
/** This update's own cover title, if it has one. */
export const coverTitle = (blocks: BlockSpec[] | null | undefined): string | undefined => blocks?.find((b) => b.type === 'cover')?.heading;

/** A setup is shared by every room made from the template, so it keeps where a note sits but not what it says. */
export function stripNotes(blocks: BlockSpec[]): BlockSpec[] {
  return stripCoverTitle(blocks).map((b) => {
    if (b.type !== 'note') return b;
    const {heading: _h, text: _t, ...rest} = b;
    return rest;
  });
}

/**
  Whether Chris's words ride on the cover: with no list always, with one only when nothing but a video (or a closed
  room's files) is listed before the words block and it is not on its own page.
*/
export function wordsOnCover(blocks: BlockSpec[] | null | undefined): boolean {
  if (!blocks || !blocks.length) return true;
  for (const b of blocks) {
    // the questions sit under the cover; the opening words still ride the cover above them (spec 2026-12-09)
    if (b.type === 'cover' || b.type === 'video' || b.type === 'files' || b.type === 'questions') continue;
    return b.type === 'words' && !b.own;
  }
  return false;
}
