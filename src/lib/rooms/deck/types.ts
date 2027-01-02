/*
  ROOM DECKS: the shapes the dealer and the drawing share (spec 2026-12-08,
  section 3). No DOM here: the client page and the Rooms tool preview both
  import this module, so what Chris previews is what the client sees.
*/
import type {DeckSettings, Ground, Layout} from '../deckData.ts';
export type {HandBox, HandPage} from '../deckData.ts';
import type {BlockSpec} from './blocks.ts';
import type {Timeline} from '../timeline.ts';

export type Tile = {
  key: string; // "<update>:<label>"
  label: string; // "9" for an item, "M3" for a board block
  number: number;
  src: string | null;
  ratio: number; // width / height; 1 when unknown
  source: 'item' | 'board' | 'project';
  /** the client looks at it and does not pick it */
  look?: true;
  /** shown without its number */
  bare?: true;
  /** a deck's Media set to crop to fill: the picture covers its place */
  crop?: true;
  href?: string;
};

export type Question = {id: number; body: string; answer: 'yes' | 'no' | null; answeredBy: string | null; answeredAt: string | null; locked: boolean};

/** One entry of roomView().updates. */
export type DeckUpdate = {
  number: number;
  phase: string;
  dateLabel: string | null;
  words: string[];
  next: string | null;
  loom: {src: string; caption: string | null} | null;
  quote: {body: string; author: string} | null;
  setSource: 'items' | 'board';
  settings: DeckSettings;
  layout: Layout | null;
  items: {number: number; kind: string; caption: string | null; src: string | null; width: number | null; height: number | null}[];
  questions: Question[];
  agreed: {id: number; body: string; confirmedBy: string | null; confirmedAt: string | null}[];
  asked: {id: number; body: string; scopeNote: string | null}[];
  /** This update's own mood board, in Chris's order (spec 2026-12-09); absent on older data. */
  board?: {label: string; number: number; src: string; ratio: number; big: boolean}[];
  /** The running order this update is dealt in; null deals as before blocks existed. */
  blocks?: BlockSpec[] | null;
};

export type DeckRoom = {
  company: string;
  /** a deck (the Presentation tab): no client, so no top line, update number or date */
  isDeck?: boolean;
  status: 'pitch' | 'active' | 'closed';
  phases: {name: string; status: 'done' | 'current' | 'upcoming'}[];
  board: {number: number; title: string | null; anchor: boolean; src: string}[];
  files: {number: number; caption: string | null; src: string}[];
  ask: {reviewUrl: string} | null;
  intro: string | null;
  scope: {deliverables: string | null; revisions: string | null; processLine: string | null} | null;
  timeline?: Timeline | null;
  links?: {pay: string | null; contract: string | null; contractSigned?: string | null; paid?: string | null} | null;
};

export type Region = {x: number; y: number; w: number; h: number; g0: number; g1: number; r0: number; r1: number; rail: boolean};

export type PieceKind = 'words' | 'note' | 'video' | 'set' | 'quote' | 'decisions' | 'progress' | 'next' | 'files' | 'ask';

export type Fit = {
  h?: number;
  w?: number;
  // a sketch set
  take?: number;
  cap?: number;
  mode?: 'grid' | 'cluster' | 'gather';
  /** a Browse page: the set alone, 24 tiles in a 6 by 4 grid */
  browse?: boolean;
  /** laid out by the mix: taken over by hand, every picture gets a box of its own */
  mix?: boolean;
  spots?: {i: number; x: number; y: number; w: number; h: number}[]; // gather: where each sketch goes, from the body's top left
  k?: number;
  tw?: number;
  th?: number;
  gap?: number;
  per?: number;
  cols?: {s: number; w: number}[];
  // the next panel
  ink?: boolean;
  big?: boolean;
  // words
  ncol?: number;
};

export type DecisionGroup = 'questions' | 'asked' | 'agreed';
/** block: a note's id; groups: with a block list, which decisions groups a piece holds (para then counts within that group). */
export type Placed = {kind: PieceKind; R: Region; fit: Fit; from?: number; para?: [number, number]; block?: string; groups?: DecisionGroup[]; /** a hand page's box whose content goes on onto the pages after it */ continues?: boolean};

export type Cover = {
  top: boolean; // title along the top rows (else the bottom)
  title: 'company' | 'phase';
  ink: boolean; // ink instead of navy
  lines: number; // title lines
  small: boolean; // title at heading size (long title, or the two / one size type)
  words: boolean; // Chris's words ride on the cover
  T: Region; // the title's rows
  W: Region; // the words
  M: Region; // update name and date
};

export type Page = {
  type: 'cover' | 'page' | 'media';
  /** drawn in a format other than Wide (taller rows); absent means Wide */
  format?: 'standard';
  update: number;
  key: string;
  seed: number;
  lay: Placed[];
  tiles: Tile[];
  /** on the cover: the pictures of each Media past the first, by block id */
  sets?: Record<string, Tile[]>;
  cover?: Cover;
  media?: {n: number; bleed: boolean};
  /** the page's color when it is not white */
  ground?: Ground;
  /** the key of the hand page (layout.hand) this is, if it is one */
  hand?: string;
};

export type BlockKind = 'cover' | 'words' | 'note' | 'video' | 'set' | 'quote' | 'media' | 'questions' | 'asked' | 'agreed' | 'progress' | 'next' | 'files' | 'ask' | 'end';
/** variant: cover bit 1 = ink, bit 2 = phase as title; video 1 = beside its caption; set 1 = cluster; media 1 = side by side; next 1 = ink. */
/** `id`: the block of the running order this is (set when the update has a list), so the Studio can mark it for editing */
export type Block = {kind: BlockKind; variant: number; ref?: string; id?: string};
