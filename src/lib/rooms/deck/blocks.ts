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

export type BlockType = 'cover' | 'words' | 'note' | 'video' | 'set' | 'board' | 'quote' | 'media' | 'questions' | 'asked' | 'agreed' | 'progress' | 'next' | 'files' | 'ask' | 'newpage' | 'pictures';

/** How a group of pictures is arranged; absent means large, six to a page. */
export const GROUP_LOOKS = ['large', 'grid', 'cluster', 'gather', 'gatherL', 'gatherR', 'browse', 'mosaic'] as const;
export type GroupLook = (typeof GROUP_LOOKS)[number];

export type BlockSpec = {
  id: string;
  type: BlockType;
  /** alone on its page */
  own?: boolean;
  /** wording for this block's own fields */
  words?: Partial<Record<LabelKey, string>>;
  /** a note's heading and text */
  heading?: string;
  text?: string;
  /** a group of pictures: which of the update's sketches it holds (item ids), in order */
  items?: number[];
  look?: GroupLook;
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
  pictures: ['tapToEnlarge'],
};

const TYPES = Object.keys(WORDING) as BlockType[];
/** Notes, new pages and groups of pictures may repeat; every other kind shows one thing, so it appears once (a second would draw the same content twice). */
export const REPEATABLE: BlockType[] = ['note', 'newpage', 'pictures'];
export const GROUP_MAX = 300;
const idList = (v: unknown) => Array.isArray(v) && v.length <= GROUP_MAX && v.every((n) => Number.isInteger(n) && n > 0);
export const MAX_BLOCKS = 60;
export const NOTE_MAX = 2000;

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
    if (!REPEATABLE.includes(type as BlockType) && out.some((x) => x.type === type)) throw new Error(`A running order has one ${type} block.`);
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
    if (b.type === 'note') {
      for (const f of ['heading', 'text'] as const) {
        const v = raw[f];
        if (v === undefined) continue;
        if (typeof v !== 'string') throw new Error(`A note's ${f} must be text.`);
        if (v.length > NOTE_MAX) throw new Error(`A note's ${f} is over ${NOTE_MAX} characters.`);
        b[f] = v;
      }
    }
    if (b.type === 'pictures') {
      if (raw.items !== undefined) {
        if (!idList(raw.items)) throw new Error(`A group of pictures holds at most ${GROUP_MAX}.`);
        b.items = [...new Set(raw.items as number[])];
      }
      if (raw.look !== undefined) {
        if (!GROUP_LOOKS.includes(raw.look as GroupLook)) throw new Error(`Unknown arrangement: ${String(raw.look)}`);
        b.look = raw.look as GroupLook;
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
    if (!REPEATABLE.includes(raw.type as BlockType) && out.some((x) => x.type === raw.type)) continue;
    ids.add(raw.id);
    const b: BlockSpec = {id: raw.id, type: raw.type as BlockType};
    if (raw.own === true) b.own = true;
    const w = raw.words === undefined ? null : wordingOf(b.type, raw.words);
    if (w && Object.keys(w).length) b.words = w;
    if (b.type === 'note') {
      if (typeof raw.heading === 'string') b.heading = raw.heading.slice(0, NOTE_MAX);
      if (typeof raw.text === 'string') b.text = raw.text.slice(0, NOTE_MAX);
    }
    if (b.type === 'pictures') {
      if (idList(raw.items)) b.items = raw.items as number[];
      if (GROUP_LOOKS.includes(raw.look as GroupLook)) b.look = raw.look as GroupLook;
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
    if (boxes.length) out[k] = {after: page.after, boxes, ...(page.free ? {free: true} : {})};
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

/** A setup is shared by every room made from the template, so it keeps where a note sits but not what it says. */
export function stripNotes(blocks: BlockSpec[]): BlockSpec[] {
  return blocks.map((b) => {
    if (b.type === 'pictures') { const {items: _i, ...rest} = b; return rest; }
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
