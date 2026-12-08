/*
  THE DESKTOP DEALER (spec 2026-12-08, section 3), ported from the approved
  trial: a cover, then pages packed full on the module grid, a media row
  after the sketch set. Pure and deterministic for a given layout: the
  client page and the Rooms tool preview call the same function.

  It never reads picks or answers, so a page never moves under the client
  (anti-goal: "a layout that changes under the client").
*/
import type {DeckSettings, Layout} from '../deckData.ts';
import {LATTICES, rect, bodyW, rng, pick, seedFor, linesOf, headH, colsH, ncolFor, type LatticeName} from './grid.ts';
import {gatherFit} from './gatherSet.ts';
import type {BlockSpec} from './blocks.ts';
import type {Cover, DecisionGroup, DeckRoom, DeckUpdate, Fit, Page, PieceKind, Placed, Region, Tile} from './types.ts';

const IMAGE_KINDS = new Set(['sketch', 'image']);

/** The update's sketch set: its own sketches and images, or the room's Are.na board (anchors first). */
export function tilesFor(u: DeckUpdate, room: DeckRoom): Tile[] {
  if (u.setSource === 'board') {
    const b = [...room.board.filter((x) => x.anchor), ...room.board.filter((x) => !x.anchor)];
    return b.map((x) => ({key: `${u.number}:M${x.number}`, label: `M${x.number}`, number: x.number, src: x.src, ratio: 1, source: 'board' as const}));
  }
  return u.items
    .filter((i) => IMAGE_KINDS.has(i.kind))
    .map((i) => ({
      key: `${u.number}:${i.number}`,
      label: String(i.number),
      number: i.number,
      src: i.src,
      ratio: i.width && i.height && i.width > 0 && i.height > 0 ? i.width / i.height : 1,
      source: 'item' as const,
    }));
}

/*
  Chris's paragraphs, with any paragraph too long for one full page cut at a
  space. A part always fits a whole field in either lattice, so no words
  piece can ever be taller than the page it lands on.
*/
const PART_MAX = 1500;
export function wordParts(u: DeckUpdate): string[] {
  return chunkParas(u.words);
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

type Entry = {kind: PieceKind; ord: number; para?: [number, number]; grp: number; block?: string; groups?: DecisionGroup[]};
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
      const w = Math.min(R.w, ((R.h - 3) * 16) / 9);
      return w >= R.w * 0.55 ? {w, h: (w * 9) / 16 + 3} : null;
    }
    case 'quote': {
      const h = Math.ceil(u.quote!.body.length / Math.max(1, Math.floor(R.w / 1.12))) * 2.5 + 2.5;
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
    case 'next': {
      const tl = linesOf(u.next!, R.w - 2);
      if (1 + headH(HEAD_ALLOW, R.w - 2) + 1 + tl + 1 > R.h) return null;
      const dl = Math.ceil((HEAD_ALLOW.length * 0.55 * 6.5) / (R.w - 2));
      const big = c.settings.type === 'display' && R.h >= 18 && R.w >= 28 && 1 + dl * 6 + 1 + tl + 1 <= R.h;
      return {h: R.h, big, ink: rng(seedFor(u.layout, u.number, `${u.number}:nx`))() < 0.4};
    }
    case 'files': {
      const h = 3 + room.files.reduce((a, f) => a + linesOf(f.caption || 'File 00', bw), 0) + (room.files.length > 1 ? 1 : 0);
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
let gcache = new Map<string, ReturnType<typeof gatherFit>>();

function setFit(R: Region, left: number, mode: 'grid' | 'cluster' | 'gather', lattice: LatticeName, rest: Tile[] = [], strict = true): Fit | null {
  if (R.w < 8) return null;
  if (mode === 'gather') {
    // the dealer tries the same region sizes many times over: one answer per size and place in the set
    const key = `${rest.length}:${left}:${bodyW(R)}:${R.h}:${strict}`;
    if (!gcache.has(key)) gcache.set(key, gatherFit(rest.slice(0, left), bodyW(R), R.h, 0.8, strict));
    const g = gcache.get(key)!;
    return g ? {cap: g.take, take: g.take, mode, spots: g.spots} : null;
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
  const text = title === 'company' ? room.company : u.phase;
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

export function compose(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null, opts: {last?: boolean} = {}): Page[] {
  const last = opts.last ?? true;
  gcache = new Map();
  const lat = settings.lattice;
  const ng = LATTICES[lat].groups.length;
  const n = u.number;
  const tiles = tilesFor(u, room);
  const parts = wordParts(u);
  const blocks = u.blocks && u.blocks.length ? u.blocks : null;
  const notes = new Map<string, string[]>();
  for (const b of blocks ?? []) if (b.type === 'note' && (b.heading || b.text)) notes.set(b.id, noteParts(b));
  const c: Ctx = {u, room, parts, settings, last, notes};
  const coverKey = `${n}:0`;
  const coverSeed = seedFor(layout, n, coverKey);
  // with a block list and no words block, Chris's words do not ride on the cover either
  const cover = coverOf(blocks && !blocks.some((b) => b.type === 'words') ? {...u, words: []} : u, room, settings, coverSeed);
  const out: Page[] = [{type: 'cover', update: n, key: coverKey, seed: coverSeed, lay: [], tiles, cover}];

  // The order pieces are dealt in (spec 3; plan 2026-12-08 stage 2, Task 1), or the block list's (blocks spec, section 3).
  const closed = room.status === 'closed';
  const kinds: Entry[] = [];
  let ord = 0;
  let grp = 0; // a new page block, or an own-page block, starts a new group: nothing in it shares a page with another group
  const add = (kind: PieceKind, extra: Partial<Entry> = {}) => kinds.push({kind, ord: ord++, grp, ...extra});
  const full = rect(lat, 0, ng - 1, 0, 2);
  // pack paragraphs into pieces that each fit a whole field
  const packParas = (ps: string[], head: number, kind: PieceKind, extra: Partial<Entry> = {}) => {
    const bw = bodyW(full);
    let from = 0;
    for (let i = 1; i <= ps.length; i++) {
      const h = (j: number) => head + colsH(ps.slice(from, j), bw, ncolFor(bw)) + 1;
      if (i === ps.length || h(i + 1) > full.h) {
        add(kind, {para: [from, i], ...extra});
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
  if (!blocks) {
    if (closed && last && room.files.length) add('files');
    if (u.loom) add('video');
    if (!cover.words && parts.length) packParas(parts, headH(u.phase, full.w), 'words');
    setOrd = ord;
    if (tiles.length) add('set');
    if (u.quote) add('quote');
    packDecisions();
    if (!closed && last && room.files.length) add('files');
    if (!closed && last && room.ask) add('ask');
    if (room.phases.length) add('progress');
    if (u.next) add('next');
    if (closed && last && room.ask) add('ask');
  } else {
    const CANON: DecisionGroup[] = ['questions', 'asked', 'agreed'];
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.type === 'cover') continue;
      if (b.type === 'newpage') {
        grp++;
        continue;
      }
      if (b.own) grp++;
      const before = kinds.length;
      switch (b.type) {
        case 'words':
          if (!cover.words && parts.length) packParas(parts, headH(u.phase, full.w), 'words');
          break;
        case 'note':
          if (notes.has(b.id)) packParas(notes.get(b.id)!, b.heading ? headH(b.heading, full.w) : 0, 'note', {block: b.id});
          break;
        case 'video':
          if (u.loom) add('video');
          break;
        case 'set':
          if (tiles.length) {
            setOrd = ord;
            setGrp = grp;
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
            if (!nx || nx.own || !CANON.includes(nx.type as DecisionGroup) || CANON.indexOf(nx.type as DecisionGroup) <= CANON.indexOf(run[run.length - 1])) break;
            run.push(nx.type as DecisionGroup);
            bi++;
          }
          packDecisions(run.length === CANON.length ? undefined : run);
          break;
        }
        case 'files':
          if (last && room.files.length) add('files');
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
      if (b.own && kinds.length > before) grp++;
    }
  }

  const entries = kinds;
  const mode: 'grid' | 'cluster' | 'gather' =
    settings.inside !== 'dealt' ? settings.inside : u.setSource === 'board' ? 'cluster' : pick(rng(seedFor(layout, n, `${n}:mode`)), ['grid', 'grid', 'cluster'] as const);
  const pending = entries.filter((e) => e.kind !== 'set');
  let left = !blocks || blocks.some((b) => b.type === 'set') ? tiles.length : 0;
  let from = 0;
  let guard = 0;
  while ((pending.length || left > 0) && guard++ < 60) {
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
        const qs = split(r, 0, ng - 1, 0, 2, k);
        if (!qs) continue;
        const regions = qs.map((q) => rect(lat, ...q));
        const items: (Entry | 'set')[] = withSet ? [...chosen, 'set'] : chosen;
        for (const pm of perms(regions.map((_, i) => i)).sort(() => r() - 0.5).slice(0, 24)) {
          let ok = true;
          const lay: Placed[] = [];
          for (let i = 0; i < items.length && ok; i++) {
            const R = regions[pm[i]];
            const it = items[i];
            if (it === 'set') {
              const f = setFit(R, left, mode, lat, tiles.slice(from));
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
        placed = [{kind: 'set', R, fit: setFit(R, left, mode, lat, tiles.slice(from)) || (mode === 'gather' ? setFit(R, left, mode, lat, tiles.slice(from), false) : null) || setFit(R, left, 'cluster', lat) || {cap: left, take: left, mode: 'cluster'}, from}];
      } else {
        const f = need(head, R, c) || {h: R.h, w: R.w};
        placed = [{kind: head.kind, R, fit: f, ...(head.para ? {para: head.para} : {}), ...(head.block ? {block: head.block} : {}), ...(head.groups ? {groups: head.groups} : {})}];
      }
    }
    const ordOf = (l: Placed) => (l.kind === 'set' ? setOrd : pending.find((e) => e.kind === l.kind && (!l.para || e.para === l.para))!.ord);
    placed.sort((a, b) => ordOf(a) - ordOf(b));
    for (const l of placed) {
      if (l.kind === 'set') {
        from += l.fit.take!;
        left -= l.fit.take!;
      } else pending.splice(pending.findIndex((e) => e.kind === l.kind && (!l.para || e.para === l.para)), 1);
    }
    out.push({type: 'page', update: n, key, seed, lay: placed, tiles});
    if (left <= 0 && settings.media && placed.some((l) => l.kind === 'set') && (!blocks || blocks.some((b) => b.type === 'media'))) {
      out.push({type: 'media', update: n, key: `${n}:m`, seed: 0, lay: [], tiles, media: {n: Math.min(Math.abs(settings.media), 4), bleed: settings.media < 0}});
    }
  }
  return out;
}

/** Every published update, oldest first; files and the review ask ride on the newest. */
export function composeRoom(room: DeckRoom, updates: DeckUpdate[]): Page[] {
  return updates.flatMap((u, i) => compose(u, room, u.settings, u.layout, {last: i === updates.length - 1}));
}
