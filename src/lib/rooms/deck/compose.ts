/*
  THE DESKTOP DEALER (spec 2026-12-08, section 3), ported from the approved
  trial: a cover, then pages packed full on the module grid, a media row
  after the sketch set. Pure and deterministic for a given layout: the
  client page and the Rooms tool preview call the same function.

  It never reads picks or answers, so a page never moves under the client
  (anti-goal: "a layout that changes under the client").
*/
import type {HandBox, DeckSettings, HandPage, Layout} from '../deckData.ts';
import {BROWSE_PAGE} from './browse.ts';
import {M, FIELD, FORMAT, setFormat, rowsOf, BARE, stretchY, type FormatName, LATTICES, rect, bodyW, bodyX, rng, pick, seedFor, linesOf, headH, colsH, ncolFor, type LatticeName} from './grid.ts';
import {fillSet} from '../../layout/sets.ts';
import {mixFit, mixGround, mixMax, mixSplit} from '../../layout/mixSet.ts';

/** How a set is laid out: gatherL and gatherR are the gather with its first sketch large on that side (Fit.mode stays 'gather'). */
type SetMode = 'mix' | 'grid' | 'cluster' | 'gather' | 'gatherL' | 'gatherR' | 'browse' | 'large';
const isGather = (m: SetMode): m is 'gather' | 'gatherL' | 'gatherR' => m === 'gather' || m === 'gatherL' || m === 'gatherR';
/** The mix: the next pictures, as many as a page takes, filling the region. The way is chosen for a 16:9 page of that width, so 3:2 draws the same one. */
function mixOf(R: Region, tiles: Tile[], seed: number, take = Math.min(tiles.length, mixMax(tiles.length))): Fit {
  const w = bodyW(R), wide = (R.h * (3 * rowsOf('wide', BARE).rh + 4)) / FIELD.h;
  return {cap: take, take, mode: 'gather', mix: true, spots: mixFit(tiles.slice(0, take), w, R.h, 1, seed, {w, h: wide}, BARE ? 0.94 : undefined)};
}
import {coverTitle, wordsOnCover, type BlockSpec, mainSet, setOf} from './blocks.ts';
import type {Cover, DecisionGroup, DeckRoom, DeckUpdate, Fit, Page, PieceKind, Placed, Region, Tile} from './types.ts';

const IMAGE_KINDS = new Set(['sketch', 'image']);

/** What the cover says: the update's own words, else Chris's note at the top of the room (2026-12-09). */
export const coverWords = (u: DeckUpdate, room: DeckRoom): string[] => (u.words.length ? u.words : room.intro ? [room.intro] : []);

/** This update's own mood board as tiles, the large ones first (spec 2026-12-09). */
export function boardTiles(u: DeckUpdate): Tile[] {
  const b = [...(u.board ?? []).filter((x) => x.big), ...(u.board ?? []).filter((x) => !x.big)];
  return b.map((x) => ({key: `${u.number}:${x.label}`, label: x.label, number: x.number, src: x.src, ratio: x.ratio || 1, source: 'board' as const}));
}

/**
 * The update's sketch set: its own sketches and images, or (older updates) the room's Are.na board, anchors first.
 * With more than one Media the pictures the others hold come too, whatever the first one shows (tilesOf: one Media's alone).
 * which = 'board': the update's own mood board.
 */
export function tilesFor(u: DeckUpdate, room: DeckRoom, which: 'sketches' | 'board' = 'sketches'): Tile[] {
  if (which === 'board') return boardTiles(u);
  const held = () => itemTiles(u).filter((t) => u.blocks?.some((b) => b.items?.includes(t.number)));
  if (u.setSource === 'board' && u.board?.length) return [...boardTiles(u), ...held()];
  if (u.setSource === 'board') {
    const b = [...room.board.filter((x) => x.anchor), ...room.board.filter((x) => !x.anchor)];
    return [...b.map((x) => ({key: `${u.number}:M${x.number}`, label: `M${x.number}`, number: x.number, src: x.src, ratio: 1, source: 'board' as const})), ...held()];
  }
  return itemTiles(u);
}

/** The update's own pictures. */
const itemTiles = (u: DeckUpdate): Tile[] =>
  u.items
    .filter((i) => IMAGE_KINDS.has(i.kind))
    .map((i) => ({
      key: `${u.number}:${i.number}`,
      label: String(i.number),
      number: i.number,
      src: i.src,
      ratio: i.width && i.height && i.width > 0 && i.height > 0 ? i.width / i.height : 1,
      source: 'item' as const,
      ...(setOf(u.blocks, i.number)?.pick === false ? {look: true as const} : {}),
      ...(setOf(u.blocks, i.number)?.numbers === false ? {bare: true as const} : {}),
      ...(setOf(u.blocks, i.number)?.crop ? {crop: true as const} : {}),
    }));

/** The pictures one Media shows: its own, or for the first every one no other holds. */
export const tilesOf = (u: DeckUpdate, room: DeckRoom, b: BlockSpec | undefined): Tile[] =>
  tilesFor(u, room).filter((t) => (t.source !== 'item' ? !b?.items : !u.blocks || (b ? setOf(u.blocks, t.number)?.id === b.id : !u.blocks.some((x) => x.items?.includes(t.number)))));

/*
  Chris's paragraphs, with any paragraph too long for one full page cut at a
  space. A part always fits a whole field in either lattice, so no words
  piece can ever be taller than the page it lands on.
*/
const PART_MAX = 1500;
export function wordParts(u: DeckUpdate, room?: DeckRoom): string[] {
  // with no words in the update, the room's top note stands in for them
  return chunkParas(room ? coverWords(u, room) : u.words);
}

function chunkParas(ps: string[]): string[] {
  const out: string[] = [];
  for (const p of ps) {
    let rest = p;
    while (rest.length > PART_MAX) {
      let cut = rest.lastIndexOf(' ', PART_MAX);
      if (cut < PART_MAX / 2) cut = PART_MAX;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** A note block's paragraphs (blank-line separated), each cut as words are. */
export function noteParts(b: BlockSpec): string[] {
  return chunkParas((b.text ?? '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean));
}

type Entry = {kind: PieceKind; ord: number; para?: [number, number]; grp: number; block?: string; groups?: DecisionGroup[]; bi?: number};
type Ctx = {u: DeckUpdate; room: DeckRoom; parts: string[]; settings: DeckSettings; last: boolean; notes: Map<string, string[]>};

/** A heading allowance that does not depend on label text (labels are Chris's to rewrite). */
const HEAD_ALLOW = 'x'.repeat(24);

/** Questions, then change requests, then agreed decisions, as one list a decisions piece takes a range of. */
export function decisionItems(u: DeckUpdate, only?: DecisionGroup[]): {group: DecisionGroup; i: number}[] {
  return [
    ...u.questions.map((_, i) => ({group: 'questions' as const, i})),
    ...u.asked.map((_, i) => ({group: 'asked' as const, i})),
    ...u.agreed.map((_, i) => ({group: 'agreed' as const, i})),
  ].filter((it) => !only || only.includes(it.group));
}

function decisionsH(u: DeckUpdate, bw: number, range: [number, number], only?: DecisionGroup[]): number {
  let h = 0;
  let group = '';
  for (const it of decisionItems(u, only).slice(range[0], range[1])) {
    if (it.group !== group) h += 3; // a heading wherever a group starts in this piece
    group = it.group;
    if (it.group === 'questions') h += linesOf(u.questions[it.i].body, bw) + 3; // body, a fixed 2-unit answer row, a gap
    else if (it.group === 'asked') h += linesOf(u.asked[it.i].body, bw) + (u.asked[it.i].scopeNote ? linesOf(u.asked[it.i].scopeNote!, bw) : 0) + 1;
    else h += linesOf(u.agreed[it.i].body, bw) + 2;
  }
  return h;
}

/*
  The pieces that are sized the same wherever they land, dealt or hand placed. A dealt region takes one only if it
  fits and fills enough of it (need); a hand box grows to it where there is room (handPages).
*/
const videoFit = (R: Region): {w: number; h: number} => {
  const w = Math.min(R.w, ((R.h - 3) * 16) / 9);
  return {w, h: (w * 9) / 16 + 3};
};
const quoteH = (u: DeckUpdate, w: number) => Math.ceil(u.quote!.body.length / Math.max(1, Math.floor(w / 1.12))) * 2.5 + 2.5;
/** The final-files list, or the part of it from `para[0]` up to `para[1]`. */
const filesH = (room: DeckRoom, bw: number, para?: [number, number]) =>
  3 + (para ? room.files.slice(...para) : room.files).reduce((a, f) => a + linesOf(f.caption || 'File 00', bw), 0) + (room.files.length > 1 ? 1 : 0);
/** The list cut where it fills a field; a list that fits has no `para`. */
function fileRuns(room: DeckRoom, bw: number, maxH: number): {para?: [number, number]}[] {
  if (filesH(room, bw) <= maxH) return [{}];
  const out: {para: [number, number]}[] = [];
  let from = 0;
  for (let i = 1; i <= room.files.length; i++) {
    if (i === room.files.length || filesH(room, bw, [from, i + 1]) > maxH) {
      out.push({para: [from, i]});
      from = i;
    }
  }
  return out;
}
/** The least the "next" panel can be: its head and its words. It takes all the height it is given. */
const nextMinH = (u: DeckUpdate, w: number) => 1 + headH(HEAD_ALLOW, w - 2) + 1 + linesOf(u.next!, w - 2) + 1;
/** It sets large where the type is display and the region holds it; `page` picks its colors. */
function nextFit(u: DeckUpdate, R: Region, settings: DeckSettings, page: number): Fit {
  const dl = Math.ceil((HEAD_ALLOW.length * 0.55 * 6.5) / Math.max(1, R.w - 2));
  const big = settings.type === 'display' && R.h >= 18 && R.w >= 28 && 1 + dl * 6 + 1 + linesOf(u.next!, R.w - 2) + 1 <= R.h;
  return {h: R.h, big, ink: rng(seedFor(u.layout, page, `${page}:nx`))() < 0.4};
}

/* What a piece needs of a region, in units; null when it does not fit or would leave the region sparse. */
function need(e: Entry, R: Region, c: Ctx): Fit | null {
  const {u, room} = c;
  const bw = bodyW(R);
  if (R.w < 18) return null;
  switch (e.kind) {
    case 'words': {
      const ncol = ncolFor(bw);
      const h = headH(u.phase, R.w) + colsH(c.parts.slice(e.para![0], e.para![1]), bw, ncol) + 1;
      return h <= R.h && h >= R.h * 0.3 ? {h, ncol} : null;
    }
    case 'video': {
      if (R.h < 8) return null;
      const fit = videoFit(R);
      return fit.w >= R.w * 0.55 ? fit : null;
    }
    case 'quote': {
      const h = quoteH(u, R.w);
      return h <= R.h && h >= R.h * 0.3 ? {h} : null;
    }
    case 'decisions': {
      const h = decisionsH(u, bw, e.para!, e.groups);
      return h <= R.h && h >= R.h * 0.35 ? {h} : null;
    }
    case 'note': {
      const b = u.blocks?.find((x) => x.id === e.block);
      const ncol = ncolFor(bw);
      const h = (b?.heading ? headH(b.heading, R.w) : 0) + colsH(c.notes.get(e.block!)!.slice(e.para![0], e.para![1]), bw, ncol) + 1;
      return h <= R.h && h >= R.h * 0.3 ? {h, ncol} : null;
    }
    case 'progress': {
      const h = 3 + 2 * room.phases.length;
      return R.h >= h ? {h} : null;
    }
    case 'next':
      return nextMinH(u, R.w) > R.h ? null : nextFit(u, R, c.settings, u.number);
    case 'files': {
      const h = filesH(room, bw, e.para);
      return h <= R.h ? {h} : null;
    }
    case 'ask': {
      const h = 13; // three links and room for one open form
      return h <= R.h ? {h} : null;
    }
    default:
      return null;
  }
}

/* A sketch set in a region: lattice cells (one, two or three a column, 4:3), or a cluster. */
/** gatherFit answers for the compose in progress (reset at the start of each). */
let gcache = new Map<string, ReturnType<typeof fillSet>>();

/** Browse: the set alone on a page, 6 across and 4 down at a readable size (8 by 6 units), 24 to a page. Any smaller region cannot hold it. */
function browseFit(R: Region, left: number): Fit | null {
  const th = 6, gap = 1;
  const cols = LATTICES.six.cols;
  if (R.w < 58 || Math.floor((R.h + gap) / (th + gap)) < 4) return null;
  return {k: 1, tw: 8, th, gap, cols, per: 6, cap: BROWSE_PAGE, take: Math.min(left, BROWSE_PAGE), mode: 'grid', browse: true};
}

/**
  6 to a page (Chris, 2026-12-24): every sketch large enough to judge by scrolling alone. Three across and two down; a set
  of up to four gets fewer, larger ones. The whole set decides, so the last page keeps the size of the pages before it.
*/
const LARGE_PAGE = 6;
function largeFit(R: Region, left: number, total: number): Fit {
  const gap = 2, W = bodyW(R), x0 = bodyX(R) - M;
  const want = Math.min(total, LARGE_PAGE);
  let best = {per: 3, rows: 2, size: -1};
  for (const rows of [1, 2]) for (const per of [1, 2, 3]) {
    if (per * rows < want) continue;
    // how large a 4:3 sketch gets in such a box
    const size = Math.min((W - gap * (per - 1)) / per, (((R.h - gap * (rows - 1)) / rows) * 4) / 3);
    if (size > best.size) best = {per, rows, size};
  }
  const tw = (W - gap * (best.per - 1)) / best.per, th = (R.h - gap * (best.rows - 1)) / best.rows;
  const cap = best.per * best.rows;
  return {k: 1, tw, th, gap, cols: Array.from({length: best.per}, (_, i) => ({s: x0 + i * (tw + gap), w: tw})), per: best.per, cap, take: Math.min(left, cap), mode: 'grid'};
}

function setFit(R: Region, left: number, mode: SetMode, lattice: LatticeName, rest: Tile[] = [], strict = true, total = left): Fit | null {
  if (mode === 'mix') return mixOf(R, rest.slice(0, left), 1);
  if (mode === 'browse') return browseFit(R, left);
  if (mode === 'large') return R.w < 58 || R.h < 28 ? null : largeFit(R, left, total);
  if (R.w < 8) return null;
  if (isGather(mode)) {
    // the dealer tries the same region sizes many times over: one answer per size and place in the set
    const key = `${mode}:${rest.length}:${left}:${bodyW(R)}:${R.h}:${strict}`;
    if (!gcache.has(key)) gcache.set(key, fillSet(mode, rest.slice(0, left), bodyW(R), R.h, 0.8, strict));
    const g = gcache.get(key)!;
    return g ? {cap: g.take, take: g.take, mode: 'gather', spots: g.spots} : null;
  }
  const {cols: c, groups: gs} = LATTICES[lattice];
  const cols: {s: number; w: number}[] = [];
  for (let g = R.g0; g <= R.g1; g++) for (const ci of gs[g]) if (!(R.rail && ci === 0)) cols.push(c[ci]);
  if (mode === 'cluster') {
    const cap = Math.max(4, Math.floor((R.w * R.h) / 40));
    const take = Math.min(left, cap);
    return take < left || take / cap >= 0.45 || left <= 4 ? {cap, take, mode} : null;
  }
  const size = (k: number): Fit => {
    const tw = (8 - (k - 1)) / k;
    const th = (tw * 3) / 4;
    const gap = k === 1 ? 2 : 1;
    const per = cols.reduce((a, col) => a + Math.floor((col.w + 1) / (tw + 1)), 0);
    const rows = Math.floor((R.h + gap) / (th + gap));
    const cap = per * rows;
    return {k, tw, th, gap, cols, per, cap, take: Math.min(left, cap), mode};
  };
  let best = [1, 2, 3].map(size).find((o) => o.cap! >= left && o.cap! > 0);
  if (!best) best = size(2);
  if (!best.cap) return null;
  if (best.take! < left) return best;
  return best.take! / best.cap >= 0.55 || left <= 4 ? best : null;
}

/* A guillotine split of a block of the field into k regions, on module lines. */
type Q = [number, number, number, number];
function split(r: () => number, g0: number, g1: number, r0: number, r1: number, k: number): Q[] | null {
  if (k === 1) return [[g0, g1, r0, r1]];
  const opts: ['g' | 'r', number][] = [];
  for (let g = g0; g < g1; g++) opts.push(['g', g]);
  for (let w = r0; w < r1; w++) opts.push(['r', w]);
  if (!opts.length) return null;
  const [d, at] = pick(r, opts);
  const A: Q = d === 'g' ? [g0, at, r0, r1] : [g0, g1, r0, at];
  const B: Q = d === 'g' ? [at + 1, g1, r0, r1] : [g0, g1, at + 1, r1];
  const area = (q: Q) => (q[1] - q[0] + 1) * (q[3] - q[2] + 1);
  const k1 = Math.max(1, Math.min(k - 1, Math.round((k * area(A)) / (area(A) + area(B)))));
  if (area(A) < k1 || area(B) < k - k1) return null;
  const a = split(r, ...A, k1);
  const b = split(r, ...B, k - k1);
  return a && b ? a.concat(b) : null;
}
const perms = (xs: number[]): number[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms(xs.filter((_, j) => j !== i)).map((p) => [x, ...p])));

/* The cover: a display title on the top or bottom rows, Chris's words and the update's name in the rest. */
function coverOf(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, seed: number): Cover {
  const lat = settings.lattice;
  const ng = LATTICES[lat].groups.length;
  const r = rng(seed);
  const top = r() < 0.5;
  const title = pick(r, ['company', 'phase'] as const);
  const text = coverTitle(u.blocks) ?? (title === 'company' ? room.company : u.phase);
  let small = settings.type !== 'display';
  let lines = Math.ceil(text.length / Math.floor(58 / (0.55 * 6.5)));
  if (!small && lines > 3) small = true;
  if (small) lines = Math.ceil(text.length / Math.floor(58 / (0.56 * 2)));
  const rows = small ? (lines <= 3 ? 1 : 2) : lines <= 1 ? 1 : 2;
  const T = top ? rect(lat, 0, ng - 1, 0, rows - 1) : rect(lat, 0, ng - 1, 3 - rows, 2);
  const rest: [number, number] = top ? [rows, 2] : [0, 2 - rows];
  const at = 1 + Math.floor(r() * (ng - 2));
  const A = rect(lat, 0, at - 1, ...rest);
  const B = rect(lat, at, ng - 1, ...rest);
  const [W, Mt] = A.w >= B.w ? [A, B] : [B, A];
  const ink = r() < 0.45;
  const bw = bodyW(W);
  const words = u.words.length > 0 && colsH(u.words, bw, ncolFor(bw)) <= W.h;
  return {top, title, ink, lines, small, words, T, W, M: Mt};
}


/* ---- hand-made pages (blocks spec section 4) --------------------------------------------------------------------- */

const HAND_WHOLE = new Set(['video', 'quote', 'questions', 'asked', 'agreed', 'files', 'ask', 'progress', 'next']);
type HandUse = {key: string; page: HandPage; boxes: {box: HandPage['boxes'][number]; b: BlockSpec; from: number; to: number}[]};

/** The hand pages that can be drawn for this update, and what they take out of the dealt flow. */
function readHand(layout: Layout | null, blocks: BlockSpec[] | null, counts: (b: BlockSpec) => number): {uses: HandUse[]; taken: Map<string, Set<number>>} | null {
  if (!blocks || !layout?.hand) return null;
  const uses: HandUse[] = [];
  const taken = new Map<string, Set<number>>();
  for (const [key, page] of Object.entries(layout.hand)) {
    const use: HandUse = {key, page, boxes: []};
    for (const box of page.boxes) {
      const b = blocks.find((x) => x.id === box.block);
      if (!b || !(HAND_WHOLE.has(b.type) || b.type === 'words' || b.type === 'note' || b.type === 'set')) continue;
      const n = counts(b);
      if (!n) continue;
      const whole = HAND_WHOLE.has(b.type);
      const from = whole || !box.part ? 0 : Math.min(box.part[0], n);
      const to = whole || !box.part ? n : Math.min(box.part[1], n);
      if (to <= from) continue;
      const used = taken.get(b.id) ?? new Set<number>();
      let clash = false;
      for (let i = from; i < to; i++) if (used.has(i)) clash = true;
      if (clash) continue;
      for (let i = from; i < to; i++) used.add(i);
      taken.set(b.id, used);
      use.boxes.push({box, b, from, to});
    }
    if (use.boxes.length) uses.push(use);
  }
  return uses.length ? {uses, taken} : null;
}

/** Runs of indices in [0, n) that no hand page took. */
function freeRuns(n: number, taken?: Set<number>): [number, number][] {
  const out: [number, number][] = [];
  let from = -1;
  for (let i = 0; i <= n; i++) {
    const free = i < n && !taken?.has(i);
    if (free && from < 0) from = i;
    if (!free && from >= 0) { out.push([from, i]); from = -1; }
  }
  return out;
}

const handRegion = (x: number, y: number, w: number, h: number): Region => ({x: FIELD.x + x, y: FIELD.y + stretchY(y), w, h: stretchY(y + h) - stretchY(y), g0: 0, g1: 0, r0: 0, r1: 0, rail: false});
const halfUp = (v: number) => Math.ceil(v * 2) / 2;

/** A sketch set in a hand box: whatever mode is chosen, as many as fit; take 0 when the box is too small for one. */
function handSetFit(R: Region, tiles: Tile[], mode: SetMode, lattice: LatticeName): Fit {
  const left = tiles.length;
  if (mode === 'mix') return mixOf(R, tiles, left);
  if (mode === 'large') return largeFit(R, left, left);
  if (mode === 'browse') mode = 'grid'; // a hand box is not a full page of 24: it shows as many as fit, as a grid
  if (isGather(mode)) {
    const g = fillSet(mode, tiles, bodyW(R), R.h, 0.8, false);
    if (g) return {cap: g.take, take: g.take, mode: 'gather', spots: g.spots};
    mode = 'cluster';
  }
  if (mode === 'cluster') {
    const cap = Math.max(4, Math.floor((R.w * R.h) / 40));
    return {cap, take: Math.min(left, cap), mode};
  }
  const x0 = R.x - FIELD.x;
  const inside = LATTICES[lattice].cols.filter((col) => col.s >= x0 - 0.01 && col.s + col.w <= x0 + R.w + 0.01);
  const cols = inside.length ? inside : [{s: x0, w: R.w}];
  const size = (k: number): Fit => {
    const tw = (8 - (k - 1)) / k;
    const th = (tw * 3) / 4;
    const gap = k === 1 ? 2 : 1;
    const per = cols.reduce((a, col) => a + Math.floor((col.w + 1) / (tw + 1)), 0);
    const rows = Math.floor((R.h + gap) / (th + gap));
    const cap = per * rows;
    return {k, tw, th, gap, cols, per, cap, take: Math.min(left, cap), mode: 'grid'};
  };
  return [1, 2, 3].map(size).find((o) => o.cap! >= left && o.cap! > 0) ?? size(2);
}

/** The pages of one update, drawn in a format (Wide unless asked). A page of another format says so. */
export function compose(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null, opts: {last?: boolean; format?: FormatName} = {}): Page[] {
  setFormat(opts.format ?? 'wide', room.isDeck);
  const pages = composeIn(u, room, settings, layout, opts);
  if (FORMAT !== 'wide') for (const p of pages) p.format = FORMAT;
  return pages;
}

function composeIn(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null, opts: {last?: boolean} = {}): Page[] {
  const last = opts.last ?? true;
  // 6 to a page is for sketches: a mood board keeps its scatter
  if (settings.inside === 'large' && u.setSource === 'board') settings = {...settings, inside: 'dealt'};
  const large = settings.inside === 'large';
  const mix = settings.inside === 'mix';
  /** the sketches have pages of their own, apart from the words */
  const ownPages = large || mix || settings.inside === 'browse';
  // every sketch is already large, so none is shown twice
  if ((large || mix) && settings.media) settings = {...settings, media: 0};
  gcache = new Map();
  const lat = settings.lattice;
  const ng = LATTICES[lat].groups.length;
  const n = u.number;
  const tiles = tilesOf(u, room, mainSet(u.blocks));
  const parts = wordParts(u);
  const blocks = u.blocks && u.blocks.length ? u.blocks : null;
  const notes = new Map<string, string[]>();
  for (const b of blocks ?? []) if (b.type === 'note' && b.text?.trim()) notes.set(b.id, noteParts(b));
  const c: Ctx = {u, room, parts, settings, last, notes};
  /** what each Media past the first shows */
  const own = new Map((blocks ?? []).filter((b) => b.items).map((b) => [b.id, tilesOf(u, room, b)]));
  const counts = (b: BlockSpec): number =>
    b.type === 'words' ? parts.length : b.type === 'note' ? notes.get(b.id)?.length ?? 0 : b.type === 'set' ? (b.items ? own.get(b.id)!.length : tiles.length)
    : b.type === 'video' ? (u.loom ? 1 : 0) : b.type === 'quote' ? (u.quote ? 1 : 0) : b.type === 'next' ? (u.next ? 1 : 0)
    : b.type === 'questions' ? (u.questions.length ? 1 : 0) : b.type === 'asked' ? (u.asked.length ? 1 : 0) : b.type === 'agreed' ? (u.agreed.length ? 1 : 0)
    : b.type === 'files' ? (last && room.files.length ? 1 : 0) : b.type === 'ask' ? (last && room.ask ? 1 : 0) : b.type === 'progress' ? (room.phases.length ? 1 : 0) : 0;
  const hand = readHand(layout, blocks, counts);
  const wordsTaken = !!blocks && blocks.some((b) => b.type === 'words' && hand?.taken.has(b.id));
  const coverKey = `${n}:0`;
  const coverSeed = seedFor(layout, n, coverKey);
  // with a block list, the words ride the cover only when the list puts them first (wordsOnCover)
  const ownWords = blocks && (!wordsOnCover(blocks) || wordsTaken) && u.words.length;
  const cover = coverOf({...u, words: ownWords ? [] : coverWords(u, room)}, room, settings, coverSeed);
  const out: Page[] = [{type: 'cover', update: n, key: coverKey, seed: coverSeed, lay: [], tiles, ...(own.size ? {sets: Object.fromEntries(own)} : {}), cover}];
  // a top note too long for the cover follows it, as an update's own words do
  const notedOnly = !u.words.length && !cover.words;
  if (notedOnly) parts.push(...wordParts(u, room));

  // The order pieces are dealt in (spec 3; plan 2026-12-08 stage 2, Task 1), or the block list's (blocks spec, section 3).
  const closed = room.status === 'closed';
  const kinds: Entry[] = [];
  let ord = 0;
  let grp = 0; // a new page block, or an own-page block, starts a new group: nothing in it shares a page with another group
  let curBi = -1; // the block being dealt, for placing hand pages after it
  let setBi = -1;
  const add = (kind: PieceKind, extra: Partial<Entry> = {}) => kinds.push({kind, ord: ord++, grp, bi: curBi, ...extra});
  const full = rect(lat, 0, ng - 1, 0, 2);
  // pack paragraphs into pieces that each fit a whole field
  const packParas = (ps: string[], head: number, kind: PieceKind, extra: Partial<Entry> = {}, off = 0) => {
    const bw = bodyW(full);
    let from = 0;
    for (let i = 1; i <= ps.length; i++) {
      const h = (j: number) => head + colsH(ps.slice(from, j), bw, ncolFor(bw)) + 1;
      if (i === ps.length || h(i + 1) > full.h) {
        add(kind, {para: [from + off, i + off], ...extra});
        from = i;
      }
    }
  };
  const packDecisions = (only?: DecisionGroup[]) => {
    const nd = decisionItems(u, only).length;
    const bw = bodyW(full);
    let from = 0;
    for (let i = 1; i <= nd; i++) {
      if (i === nd || decisionsH(u, bw, [from, i + 1], only) > full.h) {
        add('decisions', {para: [from, i], ...(only ? {groups: only} : {})});
        from = i;
      }
    }
  };
  let setOrd = 0;
  let setGrp = 0;
  // sketches a hand page took are not dealt twice
  const takenTiles = blocks ? blocks.filter((b) => b.type === 'set' && !b.items).flatMap((b) => [...(hand?.taken.get(b.id) ?? [])]) : [];
  const dealtTiles = takenTiles.length ? tiles.filter((_, i) => !takenTiles.includes(i)) : tiles;
  const addFiles = () => {
    for (const run of fileRuns(room, bodyW(full), full.h)) add('files', run);
  };
  if (!blocks) {
    if (closed && last && room.files.length) addFiles();
    if (u.loom) add('video');
    if (!cover.words && parts.length) packParas(parts, headH(u.phase, full.w), 'words');
    setOrd = ord;
    const browseSet = ownPages && tiles.length > 0;
    if (browseSet) grp++; // the set is its own pages, between the video and the quote
    setGrp = grp;
    if (tiles.length) add('set');
    if (browseSet) grp++;
    if (u.quote) add('quote');
    packDecisions();
    if (!closed && last && room.files.length) addFiles();
    if (!closed && last && room.ask) add('ask');
    if (room.phases.length) add('progress');
    if (u.next) add('next');
    if (closed && last && room.ask) add('ask');
  } else {
    const CANON: DecisionGroup[] = ['questions', 'asked', 'agreed'];
    // no words block to carry a long top note: it follows the cover
    if (notedOnly && parts.length && !blocks.some((b) => b.type === 'words')) packParas(parts, headH(u.phase, full.w), 'words');
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.type === 'cover') continue;
      if (b.type === 'newpage') {
        grp++;
        continue;
      }
      curBi = bi;
      // what a hand page took leaves the flow: a whole block, or the paragraphs and sketches it holds
      const tk = hand?.taken.get(b.id);
      if (tk && (HAND_WHOLE.has(b.type) || freeRuns(counts(b), tk).length === 0)) continue;
      const alone = b.own || (b.type === 'set' && (ownPages || !!b.items));
      if (alone) grp++;
      const before = kinds.length;
      switch (b.type) {
        case 'words':
          if (!cover.words && parts.length) for (const [a, z] of freeRuns(parts.length, tk)) packParas(parts.slice(a, z), headH(u.phase, full.w), 'words', {}, a);
          break;
        case 'note':
          if (notes.has(b.id)) for (const [a, z] of freeRuns(notes.get(b.id)!.length, tk)) packParas(notes.get(b.id)!.slice(a, z), b.heading ? headH(b.heading, full.w) : 0, 'note', {block: b.id}, a);
          break;
        case 'video':
          if (u.loom) add('video');
          break;
        case 'set':
          if (!b.items && dealtTiles.length) {
            setOrd = ord;
            setGrp = grp;
            setBi = bi;
            add('set');
          }
          break;
        case 'quote':
          if (u.quote) add('quote');
          break;
        case 'questions':
        case 'asked':
        case 'agreed': {
          // questions, change requests and agreed decisions that sit next to each other, in that order and on the same page, share pieces as before
          const run: DecisionGroup[] = [b.type];
          while (!b.own) {
            const nx = blocks[bi + 1];
            if (!nx || nx.own || hand?.taken.has(nx.id) || !CANON.includes(nx.type as DecisionGroup) || CANON.indexOf(nx.type as DecisionGroup) <= CANON.indexOf(run[run.length - 1])) break;
            run.push(nx.type as DecisionGroup);
            bi++;
          }
          packDecisions(run.length === CANON.length ? undefined : run);
          break;
        }
        case 'files':
          if (last && room.files.length) addFiles();
          break;
        case 'ask':
          if (last && room.ask) add('ask');
          break;
        case 'progress':
          if (room.phases.length) add('progress');
          break;
        case 'next':
          if (u.next) add('next');
          break;
      }
      if (alone && kinds.length > before) grp++;
    }
  }

  const entries = kinds;
  const biOf = new Map<Page, number>(); // the last block of the running order each dealt page holds
  const mode: SetMode =
    settings.inside !== 'dealt' ? settings.inside : u.setSource === 'board' ? 'cluster' : pick(rng(seedFor(layout, n, `${n}:mode`)), ['grid', 'grid', 'cluster'] as const);
  const pending = entries.filter((e) => e.kind !== 'set');
  let left = !blocks || mainSet(blocks) ? dealtTiles.length : 0;
  let from = 0;
  let guard = 0;
  /** where in the set each page of the mix starts, for putting a page made by hand back among them */
  const mixAt = new Map<Page, number>();
  while ((pending.length || left > 0) && guard++ < 60) {
    // the mix: every page of the set at once, when its turn comes
    if (mix && left > 0 && (!pending.length || setGrp < pending[0].grp)) {
      for (const [pg, first] of mixPages(tiles, new Set(takenTiles), 's', n, layout, full)) {
        out.push(pg);
        biOf.set(pg, setBi);
        mixAt.set(pg, first);
      }
      left = 0;
      continue;
    }
    const key = `${n}:${out.length}`;
    const seed = seedFor(layout, n, key);
    const r = rng(seed);
    let placed: Placed[] | null = null;
    // groups (new page, own page): this page takes from the first group in the queue; the set joins only if it sits in that group
    const hg = pending.length ? pending[0].grp : setGrp;
    let lead = 0;
    while (lead < pending.length && pending[lead].grp === hg) lead++;
    const setFirst = left > 0 && pending.length > 0 && setGrp < hg;
    for (let j = setFirst ? -1 : Math.min(4, lead); j >= 0 && !placed; j--) {
      const chosen = pending.slice(0, j);
      const withSet = left > 0 && (!pending.length || setGrp === hg);
      const k = j + (withSet ? 1 : 0);
      if (!k) break;
      const after = chosen.some((e) => e.ord > setOrd);
      for (let tries = 0; tries < 160 && !placed; tries++) {
        let qs = split(r, 0, ng - 1, 0, 2, k);
        if (!qs) continue;
        // alone on its page (not the set), after a Shuffle or Try another: it may sit left, right or centred, not only fill the page
        if (k === 1 && !withSet && layout?.loose) {
          const w = ng - 1, a = Math.ceil(ng * 0.62) - 1, b = Math.floor(ng * 0.38), c = Math.floor(ng * 0.17);
          const q = pick(r, [[0, w], [0, a], [b, w], [c, w - c]] as const);
          qs = [[q[0], q[1], 0, 2]] as typeof qs;
        }
        const regions = qs.map((q) => rect(lat, ...q));
        const items: (Entry | 'set')[] = withSet ? [...chosen, 'set'] : chosen;
        for (const pm of perms(regions.map((_, i) => i)).sort(() => r() - 0.5).slice(0, 24)) {
          let ok = true;
          const lay: Placed[] = [];
          for (let i = 0; i < items.length && ok; i++) {
            const R = regions[pm[i]];
            const it = items[i];
            if (it === 'set') {
              const f = setFit(R, left, mode, lat, dealtTiles.slice(from), true, dealtTiles.length);
              if (!f) ok = false;
              else lay.push({kind: 'set', R, fit: f, from});
            } else {
              const f = need(it, R, c);
              if (!f) ok = false;
              else lay.push({kind: it.kind, R, fit: f, ...(it.para ? {para: it.para} : {}), ...(it.block ? {block: it.block} : {}), ...(it.groups ? {groups: it.groups} : {})});
            }
          }
          // a piece that comes after the set may share its page only where the set ends
          if (ok && withSet && after && lay.find((l) => l.kind === 'set')!.fit.take! < left) ok = false;
          if (ok) {
            placed = lay;
            break;
          }
        }
      }
    }
    if (!placed) {
      // alone on a page, whatever it takes; the earlier of the next piece and the set goes first
      const R = rect(lat, 0, ng - 1, 0, 2);
      const head = pending[0];
      if (left > 0 && (!head || head.ord > setOrd)) {
        placed = [{kind: 'set', R, fit: setFit(R, left, mode, lat, dealtTiles.slice(from), true, dealtTiles.length) || (isGather(mode) ? setFit(R, left, mode, lat, dealtTiles.slice(from), false) : null) || setFit(R, left, 'cluster', lat) || {cap: left, take: left, mode: 'cluster'}, from}];
      } else {
        const f = need(head, R, c) || {h: R.h, w: R.w};
        placed = [{kind: head.kind, R, fit: f, ...(head.para ? {para: head.para} : {}), ...(head.block ? {block: head.block} : {}), ...(head.groups ? {groups: head.groups} : {})}];
      }
    }
    const ordOf = (l: Placed) => (l.kind === 'set' ? setOrd : pending.find((e) => e.kind === l.kind && (!l.para || e.para === l.para))!.ord);
    placed.sort((a, b) => ordOf(a) - ordOf(b));
    const pageBi = Math.max(-1, ...placed.map((l) => (l.kind === 'set' ? setBi : pending.find((e) => e.kind === l.kind && (!l.para || e.para === l.para))?.bi ?? -1)));
    for (const l of placed) {
      if (l.kind === 'set') {
        from += l.fit.take!;
        left -= l.fit.take!;
      } else pending.splice(pending.findIndex((e) => e.kind === l.kind && (!l.para || e.para === l.para)), 1);
    }
    const pg: Page = {type: 'page', update: n, key, seed, lay: placed, tiles: dealtTiles};
    out.push(pg);
    biOf.set(pg, pageBi);
    if (left <= 0 && settings.media && placed.some((l) => l.kind === 'set') && (!blocks || blocks.some((b) => b.type === 'media'))) {
      const mp: Page = {type: 'media', update: n, key: `${n}:m`, seed: 0, lay: [], tiles: dealtTiles, media: {n: Math.min(Math.abs(settings.media), 4), bleed: settings.media < 0}};
      out.push(mp);
      biOf.set(mp, setBi);
    }
  }
  let mediaFollowsHand = false;
  // the whole set went to hand pages: the media row, which follows the set, still deals (from every sketch)
  if (hand && blocks && takenTiles.length && !dealtTiles.length && settings.media && blocks.some((b) => b.type === 'media') && !out.some((p) => p.type === 'media')) {
    const mp: Page = {type: 'media', update: n, key: `${n}:m`, seed: 0, lay: [], tiles, media: {n: Math.min(Math.abs(settings.media), 4), bleed: settings.media < 0}};
    let at = out.length;
    for (let i = 1; i < out.length; i++) if ((biOf.get(out[i]) ?? -1) > setBi) { at = i; break; }
    out.splice(at, 0, mp);
    biOf.set(mp, setBi);
    mediaFollowsHand = true;
  }
  /** pages of one block's own, put where the running order has the block */
  const putAt = (bi: number, made: Page[]) => {
    let at = 1;
    for (let i = 1; i < out.length; i++) if ((biOf.get(out[i]) ?? -1) < bi) at = i + 1;
    for (const pg of made) biOf.set(pg, bi);
    out.splice(at, 0, ...made);
  };
  // The mood board block: its own pages, dealt as a set of its own and put where the running order puts the block.
  const bb = blocks ? blocks.findIndex((b) => b.type === 'board') : -1;
  if (bb >= 0 && u.board?.length) {
    const ofMix = mix && mixPages(boardTiles(u), new Set(), 'b', n, layout, full).map(([pg]) => pg);
    const solo: DeckUpdate = {...u, words: [], loom: null, quote: null, next: null, questions: [], asked: [], agreed: [], items: [], setSource: 'board', blocks: [{id: 'board', type: 'set'}], layout: null};
    const made = ofMix || composeIn(solo, {...room, files: [], ask: null}, settings, null, {last: false})
      .filter((p) => p.type !== 'cover')
      .map((p, i) => ({...p, key: `${n}:b${i}`}));
    putAt(bb, made);
  }
  // every other Media: pages of its own too, always by the mix
  blocks?.forEach((b, bi) => { if (b.items) putAt(bi, mixPages(own.get(b.id)!, hand?.taken.get(b.id) ?? new Set(), `m-${b.id.replace(/\W/g, '_')}-`, n, layout, full, b.id).map(([pg]) => pg)); });
  if (hand) {
    for (const use of hand.uses) {
      const A = use.page.after == null ? -1 : (blocks ?? []).findIndex((b) => b.id === use.page.after);
      let at = 1; // after the cover
      for (let i = 1; i < out.length; i++) if ((biOf.get(out[i]) ?? -1) <= A) at = i + 1;
      // pictures placed by hand stay in number order among the pages of the mix they came from
      const first = mix && blocks?.[A]?.type === 'set' ? Math.min(...use.boxes.filter((x) => x.b.type === 'set').map((x) => x.from)) : Infinity;
      const next = first < Infinity ? out.findIndex((p) => (mixAt.get(p) ?? -1) > first) : -1;
      if (next > 0) at = next;
      const made = handPages(use, c, settings, lat, ng, tiles, own, n, mode);
      if (first < Infinity) for (const pg of made) mixAt.set(pg, first);
      for (const pg of made) biOf.set(pg, A);
      out.splice(at, 0, ...made);
    }
    // the media row follows the sketches, wherever the hand pages put them
    if (mediaFollowsHand) {
      const mi = out.findIndex((p) => p.type === 'media');
      const last = out.map((p, i) => (p.type === 'page' && /^\d+:h/.test(p.key) && p.lay.some((l) => l.kind === 'set') ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
      if (mi >= 0 && last >= 0 && mi < last) {
        const [mp] = out.splice(mi, 1);
        out.splice(last, 0, mp);
      }
    }
  }
  return out;
}

/**
  The pages of the mix, each with the place in the set it starts at. How many pictures go on each page is drawn from the
  update's own `mode` seed, which Shuffle keeps while any page is kept (steer.ts), so a kept page keeps its pictures.
  Pictures a hand page took leave a gap in their own page and move no other.
*/
function mixPages(tiles: Tile[], taken: Set<number>, set: string, n: number, layout: Layout | null, full: Region, block?: string): [Page, number][] {
  const out: [Page, number][] = [];
  const free = tiles.filter((_, i) => !taken.has(i));
  let at = 0, from = 0;
  mixSplit(tiles.length, seedFor(layout, n, `${n}:mode`) + (set === 's' ? 0 : set === 'b' ? 1 : [...set].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)), (i) => (tiles[i].ratio || 1) / (full.w / full.h) >= 0.65).forEach((k, i) => {
    let take = 0;
    for (let t = at; t < at + k; t++) if (!taken.has(t)) take++;
    if (take) {
      const key = `${n}:${set}${i}`;
      const seed = seedFor(layout, n, key);
      const ground = mixGround(seed);
      out.push([{type: 'page', update: n, key, seed, lay: [{kind: 'set', R: full, fit: mixOf(full, free.slice(from), seed, take), from, ...(block ? {block} : {})}], tiles: free, ...(ground ? {ground} : {})}, at]);
    }
    at += k;
    from += take;
  });
  return out;
}

/** A hand page, and the pages its boxes continue onto (text and sketches that did not fit). */
function handPages(use: HandUse, c: Ctx, settings: DeckSettings, lat: LatticeName, ng: number, main: Tile[], own: Map<string, Tile[]>, n: number, mode: SetMode): Page[] {
  const {u} = c;
  // one list for the page: the first Media's pictures, then those of each other Media placed on it
  const tiles = [...main];
  const startOf = new Map<string, number>();
  for (const {b} of use.boxes) if (b.items && !startOf.has(b.id)) { startOf.set(b.id, tiles.length); tiles.push(...own.get(b.id)!); }
  const full = rect(lat, 0, ng - 1, 0, 2);
  const lay: Placed[] = [];
  const spill: Placed[][] = [];
  const decisionsOf = (t: string) => [t as DecisionGroup];
  // hand boxes are kept in Wide's units; the room below a box is checked in the format being drawn
  const at = (b: HandBox) => ({x: b.x, w: b.w, y: stretchY(b.y), h: stretchY(b.y + b.h) - stretchY(b.y)});
  const clearFor = (box: HandBox, h: number) => { const a = at(box); return a.y + h <= FIELD.h && !use.boxes.some((o) => { const q = at(o.box); return o.box !== box && a.x < q.x + q.w && q.x < a.x + a.w && a.y < q.y + q.h && q.y < a.y + h }) };
  for (const {box, b, from, to} of use.boxes) {
    const R = handRegion(box.x, box.y, box.w, box.h);
    if (b.type === 'words' || b.type === 'note') {
      const ps = b.type === 'words' ? c.parts : c.notes.get(b.id)!;
      const head = b.type === 'words' ? headH(u.phase, R.w) : b.heading ? headH(b.heading, R.w) : 0;
      const ncol = ncolFor(R.w);
      const hOf = (a: number, z: number) => head + colsH(ps.slice(a, z), R.w, ncol) + 1;
      let k = to - from;
      while (k > 1 && hOf(from, from + k) > R.h) k--;
      // a first paragraph taller than its box: the box grows if the room below is free, else the text goes whole to the next page
      if (hOf(from, from + k) > R.h) {
        if (clearFor(box, halfUp(hOf(from, from + k)))) R.h = halfUp(hOf(from, from + k));
        else k = 0;
      }
      const continues = from + k < to;
      const h = k ? hOf(from, from + k) : 0;
      if (k) {
      const placed: Placed = {kind: b.type, R: continues ? R : {...R, h: Math.min(R.h, halfUp(h))}, fit: {h: continues ? R.h : Math.min(R.h, halfUp(h)), ncol}, para: [from, from + k], ...(b.type === 'note' ? {block: b.id} : {}), ...(continues ? {continues: true} : {})};
      lay.push(placed);
      }
      // the rest, a page's worth at a time
      let at = from + k;
      while (at < to) {
        let z = at + 1;
        while (z < to && head + colsH(ps.slice(at, z + 1), bodyW(full), ncolFor(bodyW(full))) + 1 <= full.h) z++;
        spill.push([{kind: b.type, R: full, fit: {h: Math.min(full.h, head + colsH(ps.slice(at, z), bodyW(full), ncolFor(bodyW(full))) + 1), ncol: ncolFor(bodyW(full))}, para: [at, z], ...(b.type === 'note' ? {block: b.id} : {})}]);
        at = z;
      }
    } else if (b.type === 'set') {
      const o = startOf.get(b.id) ?? 0, mark = b.items ? {block: b.id} : {};
      const f = handSetFit(R, tiles.slice(o + from, o + to), mode, lat);
      const take = Math.min(f.take ?? 0, to - from);
      lay.push({kind: 'set', R, fit: {...f, take}, from: o + from, ...mark, ...(from + take < to ? {continues: true} : {})});
      let at = from + take;
      while (at < to) {
        const rest = tiles.slice(o + at, o + to);
        const g = setFit(full, rest.length, mode, lat, rest, false, to - from) || setFit(full, rest.length, 'cluster', lat) || {cap: rest.length, take: rest.length, mode: 'cluster' as const};
        const t = Math.max(1, Math.min(g.take ?? rest.length, rest.length));
        spill.push([{kind: 'set', R: full, fit: {...g, take: t}, from: o + at, ...mark}]);
        at += t;
      }
    } else if (b.type === 'questions' || b.type === 'asked' || b.type === 'agreed') {
      const only = decisionsOf(b.type);
      const nd = decisionItems(u, only).length;
      const bw = bodyW(R);
      let k = nd;
      while (k > 1 && decisionsH(u, bw, [0, k], only) > R.h) k--;
      const continues = k < nd;
      const h = Math.min(R.h, halfUp(decisionsH(u, bw, [0, k], only)));
      lay.push({kind: 'decisions', R: continues ? R : {...R, h}, fit: {h: continues ? R.h : h}, para: [0, k], groups: only, ...(continues ? {continues: true} : {})});
      let at = k;
      while (at < nd) {
        let z = at + 1;
        while (z < nd && decisionsH(u, bodyW(full), [at, z + 1], only) <= full.h) z++;
        spill.push([{kind: 'decisions', R: full, fit: {h: Math.min(full.h, decisionsH(u, bodyW(full), [at, z], only))}, para: [at, z], groups: only}]);
        at = z;
      }
    } else {
      const kind = b.type as PieceKind;
      let fit: Fit;
      // these cannot split: a box too small for one grows if the room below is free, else the piece goes whole to a page after
      const needH = kind === 'next' ? nextMinH(u, R.w)
        : kind === 'quote' ? quoteH(u, R.w)
        : kind === 'progress' ? 3 + 2 * c.room.phases.length
        : kind === 'files' ? filesH(c.room, bodyW(R))
        : kind === 'ask' ? 13 : 0;
      if (needH > R.h) {
        const grown = {x: box.x, y: box.y, w: box.w, h: halfUp(needH)};
        if (clearFor(box, grown.h)) R.h = grown.h;
        else if (kind === 'files') {
          for (const run of fileRuns(c.room, bodyW(full), full.h)) {
            const h = Math.min(full.h, filesH(c.room, bodyW(full), run.para));
            spill.push([{kind, R: {...full, h}, fit: {h}, ...run}]);
          }
          continue;
        } else {
          const alone = kind === 'next' ? {h: full.h, big: false, ink: rng(seedFor(u.layout, n, `${n}:nx`))() < 0.4} : {h: Math.min(full.h, needH)};
          spill.push([{kind, R: kind === 'next' ? full : {...full, h: alone.h}, fit: alone}]);
          continue;
        }
      }
      if (kind === 'video') fit = videoFit(R);
      else if (kind === 'quote') fit = {h: Math.min(R.h, quoteH(u, R.w))};
      else if (kind === 'progress') fit = {h: Math.min(R.h, 3 + 2 * c.room.phases.length)};
      else if (kind === 'next') fit = nextFit(u, R, settings, n);
      else if (kind === 'files') fit = {h: Math.min(R.h, filesH(c.room, bodyW(R)))};
      else fit = {h: Math.min(R.h, 13)};
      lay.push({kind, R: kind === 'video' || kind === 'next' ? R : {...R, h: fit.h!}, fit});
    }
  }
  // every box went on: the hand page is the first of them, not a blank
  if (!lay.length && spill.length) lay.push(...spill.shift()!);
  const pages: Page[] = [{type: 'page', update: n, key: `${n}:${use.key}`, seed: 0, lay, tiles, hand: use.key, ...(use.page.ground ? {ground: use.page.ground} : {})}];
  spill.forEach((l, i) => pages.push({type: 'page', update: n, key: `${n}:${use.key}c${i + 1}`, seed: 0, lay: l, tiles}));
  return pages;
}

/** Every published update, oldest first; files and the review ask ride on the newest. */
export function composeRoom(room: DeckRoom, updates: DeckUpdate[], format: FormatName = 'wide'): Page[] {
  return updates.flatMap((u, i) => compose(u, room, u.settings, u.layout, {last: i === updates.length - 1, format}));
}
