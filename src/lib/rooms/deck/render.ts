/*
  DRAWING THE DECK (spec 2026-12-08, sections 3-4): pages and phone blocks
  from the dealer, to HTML strings with room.css's classes. No DOM: the
  client page sets innerHTML, the Rooms tool preview does the same in its
  iframe.

  Every word a client reads is Chris's own text or a label (ctx.labels);
  nothing in here writes English of its own. Every string is escaped.
  Hairline rules are off for good: nothing here draws one.
*/
import {DEFAULT_DECK, MAX_PICK_NOTE, fillLabel, type DeckSettings, type LabelKey} from '../deckData.ts';
import {CHAR_EM, LATTICES, M, rect, bodyX, bodyW} from './grid.ts';
import {cluster} from './cluster.ts';
import {phoneRows} from './gatherSet.ts';
import {compose, coverWords, decisionItems, noteParts, tilesFor, tilesOf, wordParts} from './compose.ts';
import {coverTitle, labelsFor, mainSet, wordsOnCover, type BlockType} from './blocks.ts';
import {phoneOrder, phoneSetColumns, chunk15} from './phone.ts';
import {BROWSE_PAGE} from './browse.ts';
import type {DeckRoom, DeckUpdate, Page, Placed, Question, Tile} from './types.ts';

export type Ctx = {
  labels: Record<LabelKey, string>;
  room: DeckRoom;
  updates: DeckUpdate[]; // published, oldest first
  picks: Set<number>;
  /** a short note per picked sketch, kept on the client's device until Send my picks */
  pickNotes?: Map<number, string>;
  answers: Map<number, 'yes' | 'no' | null>; // this viewer's answers since load; wins over the stored one
  canWrite: boolean;
  base: string; // the room's address, e.g. /for/halfmoon
  forms?: {referral: 'closed' | 'open' | 'sent'; feedback: 'closed' | 'open' | 'sent'};
  /** the client's own page: the top line of a page has the Menu and an unsigned contract (the Studio preview and the page thumbnails have neither) */
  menu?: boolean;
  /** the message box in the Menu: what is written in it, and whether one was just sent */
  message?: {text: string; sent: boolean};
  /** the Studio preview of the phone marks each block with its id, so a block can be touched and moved (the client room never sets this) */
  tagBlocks?: boolean;
  /** Present in the Studio: its bar has PDF */
  pdf?: boolean;
  /** drawn for a PDF (deck/pdf.ts): no top line, and a video is a link to it */
  paper?: boolean;
};

// ---- small helpers --------------------------------------------------------------

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!);
/** A heading's words, with no small one left at the end of a line (InDesign's no-break): it goes with the word after it. */
export const tie = (s: string) => s.replace(/(?<=^|\s)(a|an|i|of|to|in|on|at|by|&) (?=\S)/gi, '$1\u00a0');
const head = (s: unknown) => esc(tie(String(s ?? '')));
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const U = (n: number) => `calc(var(--u)*${r3(n)})`;
const box = (x: number, y: number, w: number, h?: number) => `left:${U(x)};top:${U(y)};width:${U(w)};${h != null ? `height:${U(h)};` : ''}`;
const nn = (n: number) => String(n).padStart(2, '0');
const L = (ctx: Ctx, key: LabelKey, vars: Record<string, number | string> = {}) => esc(fillLabel(ctx.labels[key], vars));
/** The labels one block's own wording lays over the room's (blocks spec, section 2); the chrome keeps ctx.labels. */
const lx = (ctx: Ctx, u: DeckUpdate, t: BlockType): Ctx => (u.blocks ? {...ctx, labels: labelsFor(ctx.labels, u.blocks, t)} : ctx);
const paras = (ps: string[]) => ps.map((p) => `<p>${esc(p)}</p>`).join('');
const day = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(+d) ? '' : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
};
const typeCls = (s: DeckSettings) => (s.type === 'two' ? ' two' : s.type === 'one' ? ' one' : '');
const phaseIndex = (ctx: Ctx, name: string) => ctx.room.phases.findIndex((p) => p.name === name);

/** A Loom share link becomes its embed; anything else is linked, not framed. */
export function loomEmbed(url: string | null): string | null {
  const m = url?.match(/^https:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([a-f0-9]{16,})/i);
  // Loads paused: an autoplaying Loom starts muted and the client misses the start (Chris, 2026-12-09).
  return m ? `https://www.loom.com/embed/${m[1]}?autoplay=0` : null;
}

const answerOf = (ctx: Ctx, q: Question) => (ctx.answers.has(q.id) ? ctx.answers.get(q.id)! : q.answer);
const lockedQ = (ctx: Ctx, q: Question) => q.locked || !ctx.canWrite || ctx.room.status === 'closed';

/** Unanswered, unlocked questions across the room: the strip's "N questions for you". */
export function waitingCount(updates: DeckUpdate[], answers: Map<number, 'yes' | 'no' | null>): number {
  return updates.reduce((a, u) => a + u.questions.filter((q) => !q.locked && (answers.has(q.id) ? answers.get(q.id) : q.answer) == null).length, 0);
}
function waitingHtml(ctx: Ctx, tag: 'button' | 'span' = 'button', extra = '') {
  const n = waitingCount(ctx.updates, ctx.answers);
  if (!n) return '';
  const t = n === 1 ? L(ctx, 'waitingOne') : L(ctx, 'waitingMany', {n});
  return tag === 'button' ? `<button class="wait${extra}" data-wait>${t}</button>` : `<span class="wait${extra}">${t}</span>`;
}

// ---- pieces shared by the desktop and the phone (flowing HTML) -----------------------

function videoHtml(u: DeckUpdate, ctx: Ctx) {
  const e = loomEmbed(u.loom!.src);
  const title = `${fillLabel(ctx.labels.video, {})}: ${u.loom!.caption ?? ''}`.replace(/: $/, '');
  return e && !ctx.paper
    ? `<iframe src="${esc(e)}" title="${esc(title)}" allow="fullscreen" allowfullscreen loading="lazy"></iframe>`
    : `<a class="vlink" href="${esc(u.loom!.src)}" target="_blank" rel="noopener">${L(ctx, 'video')}</a>`;
}
const videoCaption = (u: DeckUpdate, ctx: Ctx) => `${u.loom!.caption ? `${esc(u.loom!.caption.replace(/\.$/, ''))}. ` : ''}${L(ctx, 'startHere')}`;

function answerUi(q: Question, ctx: Ctx) {
  const a = answerOf(ctx, q);
  const locked = lockedQ(ctx, q);
  if (a) return `<p class="said">${L(ctx, a === 'yes' ? 'youSaidYes' : 'youSaidNo')}${locked ? '' : ` <button class="lnk" data-change="${q.id}">${L(ctx, 'change')}</button>`}</p>`;
  if (locked) return '<p class="said"></p>';
  return `<p class="yn"><button class="ok" data-answer="${q.id}" data-v="yes">${L(ctx, 'yes')}</button><button class="ok no" data-answer="${q.id}" data-v="no">${L(ctx, 'no')}</button></p>`;
}
const questionsHtml = (u: DeckUpdate, ctx: Ctx, hc: string, qs = u.questions) =>
  `<h3 class="${hc}">${L(ctx, u.questions.length === 1 ? 'questionsOne' : 'questionsMany')}</h3>${qs.map((q) => `<div class="q" id="q${q.id}"><p class="qb">${esc(q.body)}</p>${answerUi(q, ctx)}</div>`).join('')}`;
const askedHtml = (u: DeckUpdate, ctx: Ctx, hc: string) =>
  `<h3 class="${hc}">${L(ctx, 'youAsked')}</h3>${u.asked.map((a) => `<div class="q"><p class="qb">${esc(a.body)}</p>${a.scopeNote ? `<p>${esc(a.scopeNote)}</p>` : ''}</div>`).join('')}`;
const agreedHtml = (u: DeckUpdate, ctx: Ctx, hc: string) =>
  `<h3 class="${hc}">${L(ctx, 'agreed')}</h3>${u.agreed
    .map((a) => `<div class="q"><p>${esc(a.body)}</p><p class="dim">${esc([a.confirmedBy, day(a.confirmedAt)].filter(Boolean).join(' · '))}</p></div>`)
    .join('')}`;
function progressRows(u: DeckUpdate, ctx: Ctx) {
  const at = phaseIndex(ctx, u.phase);
  return ctx.room.phases
    .map((p, k) => `<div class="prow${k === at ? ' cur' : k > at ? ' up' : ''}"><span>${nn(k + 1)}</span><span>${esc(p.name)}</span><span>${k < at ? L(ctx, 'done') : k === at ? L(ctx, 'now') : ''}</span></div>`)
    .join('');
}
function filesHtml(ctx: Ctx, hc: string, part?: [number, number]) {
  const all = ctx.room.files;
  const fs = part ? all.slice(...part) : all;
  return `<h3 class="${hc}">${L(ctx, 'files')}</h3><ul class="links">${fs.map((f) => `<li><a href="${esc(f.src)}" download>${esc(f.caption || String(f.number))}</a></li>`).join('')}${
    all.length > 1 && (!part || part[1] === all.length) ? `<li><a href="${esc(ctx.base)}/files.zip" download><b>${L(ctx, 'downloadAll')}</b></a></li>` : ''
  }</ul>`;
}
function askHtml(ctx: Ctx) {
  const f = ctx.forms ?? {referral: 'closed', feedback: 'closed'};
  let h = `<ul class="links"><li><a href="${esc(ctx.room.ask!.reviewUrl)}" target="_blank" rel="noopener">${L(ctx, 'review')}</a></li><li><button class="lnk" data-open="referral">${L(ctx, 'refer')}</button></li><li><button class="lnk" data-open="feedback">${L(ctx, 'tellMe')}</button></li></ul>`;
  if (f.referral === 'sent') h += `<p class="dim">${L(ctx, 'thanksReferral')}</p>`;
  else if (f.referral === 'open')
    h += `<form class="rform" data-form="referral"><input name="name" maxlength="200" required placeholder="${L(ctx, 'referName')}" aria-label="${L(ctx, 'referName')}"><input name="contact" maxlength="300" required placeholder="${L(ctx, 'referContact')}" aria-label="${L(ctx, 'referContact')}"><button class="ok" type="submit">${L(ctx, 'send')}</button></form>`;
  if (f.feedback === 'sent') h += `<p class="dim">${L(ctx, 'thanksFeedback')}</p>`;
  else if (f.feedback === 'open')
    h += `<form class="rform" data-form="feedback"><textarea name="body" maxlength="4000" required aria-label="${L(ctx, 'tellMe')}"></textarea><button class="ok" type="submit">${L(ctx, 'send')}</button></form>`;
  return h;
}
const webHref = (u: string | null | undefined) => (u && /^https?:\/\/[^\s]+$/i.test(u) ? u : null);
/** Real weeks: a column per week, a bar per stage, what happened winning over the plan (spec 2026-12-09). */
export function renderTimeline(ctx: Ctx): string {
  const t = ctx.room.timeline;
  if (!t || !t.weeks.length) return '';
  const n = t.weeks.length;
  const cells = t.weeks.map((w) => `<span class="tl-w${w.current ? ' cur' : ''}"><b>${L(ctx, 'week', {n: w.n})}</b><span class="dim">${esc(day(w.from))}</span></span>`).join('');
  const rows = t.stages
    .map((s) => {
      const word = s.state === 'over' ? L(ctx, 'pastPlan') : s.state === 'early' ? L(ctx, 'finishedEarly') : '';
      const bar = s.drawFrom != null && s.drawTo != null ? `<div class="tl-track" style="--n:${n}"><span class="tl-bar" style="grid-column:${s.drawFrom} / ${s.drawTo + 1}"></span></div>` : '';
      return `<div class="tl-row" data-state="${s.state}"><div class="tl-head"><span>${esc(s.name)}</span>${word ? `<span class="dim">${word}</span>` : ''}</div>${s.note ? `<p class="dim">${esc(s.note)}</p>` : ''}${bar}</div>`;
    })
    .join('');
  return `<section class="tl"><h3 class="ph2">${L(ctx, 'timeline')}</h3><div class="tl-weeks" style="--n:${n}">${cells}</div>${rows}</section>`;
}
export function renderLinks(ctx: Ctx): string {
  const pay = webHref(ctx.room.links?.pay), contract = webHref(ctx.room.links?.contract);
  const signed = ctx.room.links?.contractSigned ?? null;
  const paid = ctx.room.links?.paid ?? null;
  if (!pay && !contract && !signed && !paid) return '';
  const a = (href: string, k: LabelKey) => `<li><a href="${esc(href)}" target="_blank" rel="noopener">${L(ctx, k)}</a></li>`;
  // Chris marked it signed: say so, with the day, and stop offering the link. Otherwise the link, worded as the next step.
  const contractLi = signed
    ? `<li data-contract="signed">${L(ctx, 'contractSigned', {date: signed})}</li>`
    : contract ? `<li data-contract="waiting"><a href="${esc(contract)}" target="_blank" rel="noopener">${L(ctx, 'contractSign')}</a> <span>${L(ctx, 'contractWaiting')}</span></li>` : '';
  return `<ul class="links">${contractLi}${paid ? `<li data-paid>${L(ctx, 'paid', {date: paid})}</li>` : pay ? a(pay, 'pay') : ''}</ul>`;
}
/** The contract, in the top line for as long as it waits to be signed. One thing at a time: it goes before a question, which is on the page and in the Menu too. */
function signHtml(ctx: Ctx): string {
  const href = ctx.room.links?.contractSigned ? null : webHref(ctx.room.links?.contract);
  return href ? `<a class="wait" href="${esc(href)}" target="_blank" rel="noopener">${L(ctx, 'contractSign')}</a>` : '';
}
/** Pay, in the top line once this person's contract is signed and until Chris marks it paid. A question goes before it. */
function payHtml(ctx: Ctx): string {
  const l = ctx.room.links, href = l?.contractSigned && !l.paid ? webHref(l.pay) : null;
  return href ? `<a class="wait" href="${esc(href)}" target="_blank" rel="noopener">${L(ctx, 'pay')}</a>` : '';
}
/** The one thing waiting for the client, for the top line: the contract, then a question, then Pay. */
const dueHtml = (ctx: Ctx) => signHtml(ctx) || waitingHtml(ctx) || payHtml(ctx);
/** A message to Chris, from the Menu: the one place to ask or say something about the whole room. */
function messageHtml(ctx: Ctx): string {
  if (!ctx.canWrite || ctx.room.status === 'closed') return '';
  const m = ctx.message ?? {text: '', sent: false};
  return `<form class="rform" data-form="message">${m.sent ? `<p role="status">${L(ctx, 'messageSent')}</p>` : ''}<textarea name="body" rows="3" maxlength="4000" required data-message placeholder="${L(ctx, 'message')}" aria-label="${L(ctx, 'message')}">${esc(m.text)}</textarea><button class="btn" type="submit">${L(ctx, 'send')}</button></form>`;
}
function scopeHtml(ctx: Ctx, hc: string) {
  const s = ctx.room.scope;
  if (!s || !(s.deliverables || s.revisions || s.processLine)) return '';
  const cell = (k: LabelKey, t: string | null) => (t ? `<div><p class="dim">${L(ctx, k)}</p><p>${esc(t)}</p></div>` : '');
  return `<section class="scope"><h3 class="${hc}">${L(ctx, 'whatsIncluded')}</h3>${cell('youGet', s.deliverables)}${cell('rounds', s.revisions)}${cell('sketchesVsFinals', s.processLine)}</section>`;
}

/** A sketch, board block or project in its 1px box: contained, and cropped only where a deck's Media asks to crop to fill. */
function tileHtml(t: Tile, ctx: Ctx, cls: string, style: string, cap = '') {
  const word = L(ctx, t.source === 'board' ? 'moodboard' : 'sketch');
  const picked = t.source === 'item' && ctx.picks.has(t.number);
  const inner = `${t.src ? `<img src="${esc(t.src)}" alt="${t.source === 'project' ? esc(t.label) : `${word} ${esc(t.label)}`}" loading="lazy" decoding="async">` : `<i class="stand" style="aspect-ratio:${r3(t.ratio)}"></i>`}`;
  // no number where the Media says so, except on a picked one: the number is its mark
  const name = t.bare && !picked ? cap.replace(/^ · /, '') : esc(t.label) + cap;
  const b = name ? `<b>${name}</b>` : '';
  if (t.bare) cls = `bare ${cls}`;
  if (t.crop) cls = `crop ${cls}`;
  if (t.source === 'project') return `<a class="${cls}" href="${esc(t.href)}" style="${style}">${inner}${b}</a>`;
  return `<button class="${cls}${picked ? ' pick' : ''}" data-tile="${esc(t.key)}" style="${style}" aria-label="${word} ${esc(t.label)}${picked ? `, ${L(ctx, 'picked')}` : ''}">${inner}${b}</button>`;
}

/** What fills a media row: this viewer's picks first, then the set in order. */
function mediaTiles(tiles: Tile[], n: number, ctx: Ctx): Tile[] {
  const out = tiles.filter((t) => t.source === 'item' && ctx.picks.has(t.number));
  for (const t of tiles) {
    if (out.length >= n) break;
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, n);
}

// ---- the desktop deck ------------------------------------------------------------------

/** A screen with the sign for play on it: the same picture as the Studio's Present (tools/icons.tsx). */
const presentButton = (ctx: Ctx) => `<button class="go-present" data-present aria-label="${L(ctx, 'present')}" title="${L(ctx, 'present')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 4h20v14H2zM10 8v6l5-3z"/></svg></button>`;

/** What stands where a room's update number does, on a deck's cover. */
const DECK_SUB = 'Selected work';

function strip(p: Page, ctx: Ctx, u: DeckUpdate | null, ofPages: [number, number]) {
  if (ctx.paper || ctx.room.isDeck) return '';
  const lat = (u?.settings ?? DEFAULT_DECK).lattice;
  const c = LATTICES[lat].cols;
  const x = (ci: number) => M + c[ci].s;
  // each item keeps to the room before the next one (a unit of gap); the last may use the margin
  const stops = u ? [M, x(lat === 'rail' ? 2 : 1), x(c.length - 3), x(c.length - 2), x(c.length - 1), 62] : [M, x(c.length - 1), 62];
  const room = (k: number) => stops[k + 1] - stops[k] - (k + 1 < stops.length - 1 ? 1 : 0);
  const at = (k: number) => `style="left:${U(stops[k])};max-width:${U(room(k))}"`;
  if (!u) return `<div class="strip"><span class="s" ${at(0)}>${esc(ctx.room.company)}</span><a class="s" href="/contact" ${at(1)}>${L(ctx, 'letsWork')}</a></div>`;
  // every item goes somewhere: the start of this update, each update, the first sketch picked, all the pages, the question
  let h = `<div class="strip"><button class="s" data-go="${u.number}" ${at(0)}>${esc(ctx.room.company)}</button>`;
  // each update by its name when they fit their room, else the others by their number, else only the latest that fit
  const name = (n: number, short: boolean) => (short && n !== u.number ? String(n) : L(ctx, 'update', {n}));
  const fits = (ns: number[], short: boolean) => ns.reduce((sum, n) => sum + name(n, short).length + 2, 0) * CHAR_EM * 0.75 <= room(1);
  let shown = ctx.updates.map((x) => x.number);
  const short = !fits(shown, false);
  while (short && shown.length > 1 && !fits(shown, true)) shown = shown.slice(shown[0] === u.number ? 0 : 1, shown[0] === u.number ? -1 : undefined);
  h += `<span class="s" ${at(1)}>${shown.map((n) => `<button data-go="${n}"${n === u.number ? ' class="now"' : ''}>${name(n, short)}</button>`).join(' ')}</span>`;
  const mine = tilesFor(u, ctx.room).filter((t) => t.source === 'item' && ctx.picks.has(t.number)).length;
  if (mine) h += `<button class="s" data-picked="${u.number}" ${at(2)}>${L(ctx, 'youPicked', {n: mine})}</button>`;
  const page = L(ctx, 'pageOf', {i: ofPages[0], n: ofPages[1]}).replace(/^\p{L}/u, (c) => c.toUpperCase());
  h += ctx.menu
    ? `<span class="s" ${at(3)}><button data-sheet>${page}</button> <button data-menu>${L(ctx, 'menu')}</button> ${presentButton(ctx)}</span>`
    : `<button class="s" data-sheet ${at(3)}>${page}</button>`;
  h += `<span class="s" ${at(4)}>${ctx.menu ? dueHtml(ctx) : waitingHtml(ctx)}</span>`;
  return h + '</div>';
}

/** The class of words whose block is set to run to both edges. */
const justified = (u: DeckUpdate, type: 'words') => (u.blocks?.some((b) => b.type === type && b.justify) ? ' just' : '');

function coverHtml(p: Page, ctx: Ctx, u: DeckUpdate | null) {
  const cv = p.cover!;
  const title = u ? (coverTitle(u.blocks) ?? (ctx.room.isDeck || cv.title === 'company' ? ctx.room.company : u.phase)) : ctx.room.company;
  const words = u ? (cv.words ? coverWords(u, ctx.room) : []) : ctx.room.intro ? [ctx.room.intro] : [];
  const W = cv.W;
  const deck = ctx.room.isDeck;
  const sub = !u ? '' : deck ? DECK_SUB : (cv.title === 'company' ? `${L(ctx, 'update', {n: u.number})}: ${esc(u.phase)}` : `${esc(ctx.room.company)} · ${L(ctx, 'update', {n: u.number})}`);
  let h = `<div class="cv-t${cv.top ? '' : ' bot'}" style="${box(cv.T.x, cv.T.y, cv.T.w, cv.T.h)}"><h2 class="${cv.small ? 'h' : 'd'}">${head(title)}</h2></div>`;
  if (words.length && (cv.words || !u)) h += `<div class="t" data-piece="cover-words" style="${box(bodyX(W), W.y, bodyW(W), W.h)}column-count:${bodyW(W) >= 38 ? 2 : 1}">${paras(words)}</div>`;
  h += `<div class="cv-m" style="${box(cv.M.x, cv.M.y, cv.M.w)}">${u ? `<p class="s">${sub}</p><p class="s">${esc(deck ? '' : (u.dateLabel ?? ''))}</p>` : `<a class="ok" href="/contact">${L(ctx, 'letsWork')}</a>`}</div>`;
  return h;
}

function setHtml(l: Placed, p: Page, ctx: Ctx) {
  const {R, fit: f} = l;
  const ts = p.tiles.slice(l.from!, l.from! + f.take!);
  if (!ts.length) return '';
  const ox = bodyX(R) - R.x;
  let h = '';
  // an update's own mood board says what it is, in the space over it (Times says it in its margin)
  const ownBoard = ts[0].source === 'board' && !!ctx.updates.find((x) => x.number === p.update)?.board?.length;
  if (!R.rail && l.from === 0 && ownBoard) h += `<h2 class="s bname">${L(ctx, 'boardTitle')}</h2>`;
  if (R.rail)
    h += `<div class="s rail" style="${box(0, 0, 4)}"><span>${L(ctx, ownBoard ? 'boardTitle' : ts[0].source === 'board' ? 'moodboard' : 'sketch')}</span>${ts.every((t) => t.bare) ? '' : `<span>${esc(ts[0].label)}–${esc(ts[ts.length - 1].label)}</span><span class="dim">/ ${p.tiles.length}</span>`}</div>`;
  if (f.mode === 'gather') {
    for (const q of f.spots!) h += tileHtml(ts[q.i], ctx, 'pc', box(ox + q.x, q.y, q.w, q.h));
    return h;
  }
  if (f.mode === 'cluster') {
    for (const q of cluster(ts, bodyW(R), R.h, 0.8)) h += tileHtml(ts[q.i], ctx, 'pc', box(ox + q.x, q.y, q.w, q.h));
    return h;
  }
  const slots: number[] = [];
  for (const col of f.cols!) {
    const n = Math.floor((col.w + 1) / (f.tw! + 1));
    for (let j = 0; j < n; j++) slots.push(M + col.s + j * (f.tw! + 1) - R.x);
  }
  ts.forEach((t, k) => {
    h += tileHtml(t, ctx, 'cell', box(slots[k % f.per!], Math.floor(k / f.per!) * (f.th! + f.gap!), f.tw!, f.th!));
  });
  return h;
}

function pieceHtml(l: Placed, p: Page, ctx: Ctx, u: DeckUpdate) {
  const {R, fit: f, kind} = l;
  const hang = R.rail ? ` style="margin-left:${U(6)}"` : '';
  let inner = '';
  switch (kind) {
    case 'words': {
      const ps = wordParts(u, ctx.room).slice(l.para![0], l.para![1]);
      inner = `<h2 class="h">${head(u.phase)}</h2><div class="t${justified(u, 'words')}"${R.rail ? ` style="margin-left:${U(6)};column-count:${f.ncol}"` : ` style="column-count:${f.ncol}"`}>${paras(ps)}</div>`;
      break;
    }
    case 'note': {
      const b = u.blocks?.find((x) => x.id === l.block);
      const ps = b ? noteParts(b).slice(l.para![0], l.para![1]) : [];
      inner = `${b?.heading ? `<h2 class="h">${head(b.heading)}</h2>` : ''}<div class="t${b?.justify ? ' just' : ''}"${R.rail ? ` style="margin-left:${U(6)};column-count:${f.ncol}"` : ` style="column-count:${f.ncol}"`}>${paras(ps)}</div>`;
      break;
    }
    case 'video':
      inner = `<div class="vid" style="width:${U(f.w!)};height:${U((f.w! * 9) / 16)}">${videoHtml(u, ctx)}</div><p class="s cap">${videoCaption(u, lx(ctx, u, 'video'))}</p>`;
      break;
    case 'quote':
      inner = `<blockquote class="h">“${esc(u.quote!.body)}”</blockquote><p class="s by">${esc(u.quote!.author)}</p>`;
      break;
    case 'decisions':
    {
      // this piece's range of the decisions list; the question heading keeps the count of all questions
      const its = decisionItems(u, l.groups).slice(l.para![0], l.para![1]);
      const of = (g: string) => new Set(its.filter((it) => it.group === g).map((it) => it.i));
      const qs = of('questions'), as = of('asked'), ag = of('agreed');
      const part = {...u, asked: u.asked.filter((_, i) => as.has(i)), agreed: u.agreed.filter((_, i) => ag.has(i))};
      inner = `<div class="t dec"${hang}>${qs.size ? questionsHtml(u, lx(ctx, u, 'questions'), 'h', u.questions.filter((_, i) => qs.has(i))) : ''}${as.size ? askedHtml(part, lx(ctx, u, 'asked'), 'h') : ''}${ag.size ? agreedHtml(part, lx(ctx, u, 'agreed'), 'h') : ''}</div>`;
    }
      break;
    case 'progress':
      inner = `<h2 class="h">${L(lx(ctx, u, 'progress'), 'whereWeAre')}</h2><div class="t"${hang}>${progressRows(u, lx(ctx, u, 'progress'))}</div>`;
      break;
    case 'next':
      inner = `<div class="panel${f.ink ? ' ink' : ''}"><h2 class="${f.big ? 'd' : 'h'}">${L(lx(ctx, u, 'next'), 'next')}</h2><p class="t">${esc(u.next)}</p></div>`;
      break;
    case 'set':
      inner = setHtml(l, p, ctx);
      break;
    case 'files':
      inner = `<div class="t"${hang}>${filesHtml(lx(ctx, u, 'files'), 'h', l.para)}</div>`;
      break;
    case 'ask':
      inner = `<div class="t"${hang}>${askHtml(lx(ctx, u, 'ask'))}</div>`;
      break;
  }
  return `<div class="pz pz-${kind}" data-piece="${kind}" style="${box(R.x, R.y, R.w, R.h)}">${inner}</div>`;
}

function mediaHtml(p: Page, ctx: Ctx, u: DeckUpdate) {
  const lat = u.settings.lattice;
  const gs = LATTICES[lat].groups;
  const ng = gs.length;
  const {n, bleed} = p.media!;
  const ts = mediaTiles(p.tiles, n, ctx);
  let g = 0;
  let h = '';
  for (let i = 0; i < n; i++) {
    const take = Math.round((ng - g) / (n - i));
    const R = rect(lat, g, g + take - 1, 0, 2);
    g += take;
    const t = ts[i];
    if (!t) continue;
    let {x, w, y, h: hh} = R;
    if (bleed) {
      y = 3.5;
      hh = 31.5;
      const x0 = i === 0 ? 0 : R.x - 1;
      const x1 = i === n - 1 ? 62 : R.x + R.w + 1;
      x = x0;
      w = x1 - x0;
    }
    const cap = i === 0 && u.quote ? ` · ${esc(u.quote.author)}: “${esc(u.quote.body)}”` : '';
    h += tileHtml(t, ctx, `slotm${bleed ? ' bleed' : ''}" data-piece="media`, box(x, y, w, hh), cap);
  }
  return h;
}

/** A Browse page says which sketches it holds: the client script finds the page for "Go to sketch" from these. */
function browseAttrs(p: Page): string {
  if (p.type !== 'page') return '';
  const l = p.lay.find((x) => x.kind === 'set' && x.fit.browse);
  if (!l) return '';
  const ts = p.tiles.slice(l.from!, l.from! + l.fit.take!);
  return ts.length ? ` data-browse data-from="${ts[0].number}" data-to="${ts[ts.length - 1].number}" data-cols="6"` : '';
}

/** The class of a page that is not white. */
const groundOf = (p: Page) => (p.type === 'cover' ? ` loud${p.cover!.ink ? ' ink' : ''}` : p.ground ? ` loud${p.ground === 'ink' ? ' ink' : ''}` : '');

export function renderPages(pages: Page[], ctx: Ctx, opts: {inert?: boolean} = {}): string {
  return pages
    .map((p) => {
      const u = ctx.updates.find((x) => x.number === p.update) ?? null;
      const mine = pages.filter((x) => x.update === p.update);
      const s = u?.settings ?? DEFAULT_DECK;
      const cls = groundOf(p);
      const body = p.type === 'cover' ? coverHtml(p, ctx, u) : p.type === 'media' ? mediaHtml(p, ctx, u!) : p.lay.map((l) => pieceHtml(l, p, ctx, u!)).join('');
      return `<section class="fr${cls}${p.format === 'standard' ? ' std' : ''}${typeCls(s)}" data-key="${esc(p.key)}" data-update="${p.update}"${browseAttrs(p)}${opts.inert ? ' inert' : ''}>${strip(p, ctx, u, [mine.indexOf(p) + 1, mine.length])}${body}</section>`;
    })
    .join('');
}

/**
  One page over the whole window (present.ts moves it). The page it came from stays under it while the new one slides over;
  `dir` 0 draws it still, for a pick or an answer.
*/
export function renderPresent(pages: Page[], at: number, ctx: Ctx, dir: -1 | 0 | 1 = 0): string {
  const p = pages[at];
  if (!p) return '';
  const old = dir ? pages[at - dir] : undefined;
  const sheet = (x: Page, was: boolean) => `<div class="pp${x.format === 'standard' ? ' std' : ''}${was ? ' was' : dir ? (dir > 0 ? ' on-next' : ' on-prev') : ''}"${was ? ' aria-hidden="true" inert' : ''}>${renderPages([x], ctx)}${was ? '' : presentBar(at, pages.length, x, ctx)}</div>`;
  return `<div class="room-present${groundOf(p)}" role="dialog" aria-modal="true" tabindex="-1" aria-label="${L(ctx, 'pageOf', {i: at + 1, n: pages.length})}">${old ? sheet(old, true) : ''}${sheet(p, false)}</div>`;
}
const presentBar = (at: number, n: number, p: Page, ctx: Ctx) =>
  `<div class="pbtns${groundOf(p)}"><button data-present-go="prev" aria-label="${L(ctx, 'previous')}"${at <= 0 ? ' disabled' : ''}>←</button><span aria-hidden="true">${at + 1} / ${n}</span><button data-present-go="next" aria-label="${L(ctx, 'nextOne')}"${at >= n - 1 ? ' disabled' : ''}>→</button>${ctx.pdf ? '<button data-present-pdf aria-label="Save as PDF" title="Save as PDF">PDF</button>' : ''}<button data-present-go="close">${L(ctx, 'close')}</button></div>`;

// ---- the phone ---------------------------------------------------------------------------

/** A label that breaks a long phone set into screenfuls: "16–30". */
const rangeLabel = (ch: Tile[]) => (ch.every((t) => t.bare) ? '' : `<p class="pl pr">${esc(ch[0].label)}–${esc(ch[ch.length - 1].label)}</p>`);

function phoneSet(u: DeckUpdate, tiles: Tile[], variant: number, ctx: Ctx) {
  const head = `${tiles[0].source === 'board' && u.board?.length ? `<h3 class="ph2">${L(ctx, 'boardTitle')}</h3>` : ''}<p class="pl">${tiles.every((t) => t.bare) ? '' : `${esc(tiles[0].label)}–${esc(tiles[tiles.length - 1].label)}<br>`}<span class="dim">${L(ctx, 'tapToEnlarge')}</span></p>`;
  if (variant === 1) {
    const W = 28;
    return `<div class="c6">${head}${chunk15(tiles)
      .map((ch) => {
        const ps = cluster(ch, W, Math.ceil(ch.length / 3) * 7, 0.6);
        const y0 = Math.min(...ps.map((q) => q.y));
        const hh = Math.max(...ps.map((q) => q.y + q.h)) - y0;
        return `<div class="pclu" style="height:${U(hh)}">${ps.map((q) => tileHtml(ch[q.i], ctx, 'pc', `left:${r3((q.x / W) * 100)}%;top:${U(q.y - y0)};width:${r3((q.w / W) * 100)}%;height:${U(q.h)}`)).join('')}</div>`;
      })
      .join('')}</div>`;
  }
  if (variant === 3) {
    // the gather opened: the first sketch across the width, the rest in the gather's rows under it
    const row = (r: ReturnType<typeof phoneRows>[number]) =>
      r.width
        ? `<div class="grow lone">${tileHtml(tiles[r.items[0].i + 1], ctx, 'pc', `width:${r3((r.width / 28) * 100)}%;aspect-ratio:${r3(r.items[0].ratio)}`)}</div>`
        : `<div class="grow">${r.items.map((it) => tileHtml(tiles[it.i + 1], ctx, 'pc', `${r.even ? `flex:1;aspect-ratio:${r3(it.ratio)}` : `flex:${r3(it.ratio)};aspect-ratio:${r3(it.ratio)}`}`)).join('')}</div>`;
    return `<div class="c6">${head}<div class="pset gather"><div class="grow lone">${tileHtml(tiles[0], ctx, 'pc', `width:100%;aspect-ratio:${r3(tiles[0].ratio)}`)}</div>${tiles.length > 1 ? phoneRows(tiles.slice(1)).map(row).join('') : ''}</div></div>`;
  }
  if (variant === 2) {
    const row = (r: ReturnType<typeof phoneRows>[number]) =>
      r.width
        ? `<div class="grow lone">${tileHtml(tiles[r.items[0].i], ctx, 'pc', `width:${r3((r.width / 28) * 100)}%;aspect-ratio:${r3(r.items[0].ratio)}`)}</div>`
        : `<div class="grow">${r.items.map((it) => tileHtml(tiles[it.i], ctx, 'pc', `${r.even ? `flex:1;aspect-ratio:${r3(it.ratio)}` : `flex:${r3(it.ratio)};aspect-ratio:${r3(it.ratio)}`}`)).join('')}</div>`;
    return `<div class="c6">${head}${chunk15(tiles).map((ch, k) => `${k ? rangeLabel(ch) : ''}<div class="pset gather">${phoneRows(ch).map((r) => row({...r, items: r.items.map((it) => ({...it, i: it.i + k * 15}))})).join('')}</div>`).join('')}</div>`;
  }
  if (variant === 4) {
    // Browse: pages of 24, three across, each with its range as a label
    const pages: Tile[][] = [];
    for (let i = 0; i < tiles.length; i += BROWSE_PAGE) pages.push(tiles.slice(i, i + BROWSE_PAGE));
    return `<div class="c6">${head}${pages.map((ch) => `<p class="pl pr">${ch[0].number} to ${ch[ch.length - 1].number}</p><div class="pset browse" data-browse data-from="${ch[0].number}" data-to="${ch[ch.length - 1].number}" style="grid-template-columns:repeat(3,minmax(0,1fr))">${ch.map((t) => tileHtml(t, ctx, 'cell', '')).join('')}</div>`).join('')}</div>`;
  }
  const cols = phoneSetColumns(tiles.length);
  return `<div class="c6">${head}${chunk15(tiles).map((ch, k) => `${k ? rangeLabel(ch) : ''}<div class="pset" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${ch.map((t) => tileHtml(t, ctx, 'cell', '')).join('')}</div>`).join('')}</div>`;
}

function phoneUpdate(u: DeckUpdate, ctx: Ctx, last: boolean) {
  const tiles = tilesOf(u, ctx.room, mainSet(u.blocks));
  const blocks = phoneOrder(u, ctx.room, u.settings, u.layout, {last});
  const asPhase = !!blocks[0] && (blocks[0].variant & 2) === 2;
  let h = `<section class="prep" id="u${u.number}">`;
  for (const b of blocks) {
    const mark = h.length;
    switch (b.kind) {
      case 'cover': {
        const title = coverTitle(u.blocks) ?? (asPhase && !ctx.room.isDeck ? u.phase : ctx.room.company);
        const sub = ctx.room.isDeck ? DECK_SUB : asPhase ? `${esc(ctx.room.company)} · ${L(ctx, 'update', {n: u.number})}` : `${L(ctx, 'update', {n: u.number})}: ${esc(u.phase)}`;
        h += `<div class="c6 pcover${b.variant & 1 ? ' ink' : ''}"><div><p class="pl">${sub}</p><p class="pl">${esc(ctx.room.isDeck ? '' : (u.dateLabel ?? ''))}</p></div><h2 class="pd">${head(title)}</h2><div>${u.blocks && !wordsOnCover(u.blocks) && u.words.length ? '' : paras(coverWords(u, ctx.room))}</div></div>`;
        break;
      }
      case 'words':
        h += `<div class="c6${justified(u, 'words')}">${paras(u.words)}</div>`;
        break;
      case 'note': {
        const nb = u.blocks?.find((x) => x.id === b.ref);
        if (nb) h += `<div class="c6${nb.justify ? ' just' : ''}">${nb.heading ? `<h3 class="ph2">${head(nb.heading)}</h3>` : ''}${paras(noteParts(nb))}</div>`;
        break;
      }
      case 'video':
        h += b.variant
          ? `<div class="c4"><div class="pvid">${videoHtml(u, ctx)}</div></div><div class="c2"><p class="pl">${videoCaption(u, lx(ctx, u, 'video'))}</p></div>`
          : `<div class="c6"><div class="pvid">${videoHtml(u, ctx)}</div><p class="pl cap">${videoCaption(u, lx(ctx, u, 'video'))}</p></div>`;
        break;
      case 'set':
        h += b.ref === 'board' ? phoneSet(u, tilesFor(u, ctx.room, 'board'), b.variant, lx(ctx, u, 'board')) : phoneSet(u, b.ref ? tilesOf(u, ctx.room, u.blocks!.find((x) => x.id === b.ref)) : tiles, b.variant, lx(ctx, u, 'set'));
        break;
      case 'quote':
        h += `<div class="c6"><p class="ph2">“${esc(u.quote!.body)}”</p><p class="pl">${esc(u.quote!.author)}</p></div>`;
        break;
      case 'media':
        h += mediaTiles(tiles, Math.abs(u.settings.media), ctx)
          .map((t) => tileHtml(t, ctx, `pmed ${b.variant ? 'c3' : 'c6'}`, ''))
          .join('');
        break;
      case 'questions':
        h += `<div class="c6 pdecs">${questionsHtml(u, lx(ctx, u, 'questions'), 'ph2')}</div>`;
        break;
      case 'asked':
        h += `<div class="c6 pdecs">${askedHtml(u, lx(ctx, u, 'asked'), 'ph2')}</div>`;
        break;
      case 'agreed':
        h += `<div class="c6 pdecs">${agreedHtml(u, lx(ctx, u, 'agreed'), 'ph2')}</div>`;
        break;
      case 'files':
        h += `<div class="c6">${filesHtml(lx(ctx, u, 'files'), 'ph2')}</div>`;
        break;
      case 'ask':
        h += `<div class="c6">${askHtml(lx(ctx, u, 'ask'))}</div>`;
        break;
      case 'progress':
        {
          const pc = lx(ctx, u, 'progress');
          h += `<div class="c6"><h3 class="ph2">${L(pc, 'whereWeAre')}</h3><p class="pl">${L(pc, 'stepOf', {n: phaseIndex(ctx, u.phase) + 1, total: ctx.room.phases.length})}</p>${progressRows(u, pc)}</div>`;
        }
        break;
      case 'next':
        h += `<div class="c6"><div class="pnext${b.variant ? ' ink' : ''}"><h3 class="ph2">${L(lx(ctx, u, 'next'), 'next')}</h3><p>${esc(u.next)}</p></div></div>`;
        break;
      case 'end':
        h += `<p class="pend">${L(ctx, 'endOf', {n: u.number})}</p>`;
        break;
    }
    // the Studio preview wraps a block in a box that takes no space, so it can be found, outlined and moved
    if (ctx.tagBlocks && b.id && h.length > mark) h = h.slice(0, mark) + `<div class="pb" data-bid="${esc(b.id)}" style="display:contents">` + h.slice(mark) + '</div>';
  }
  return h + '</section>';
}

export function renderPhone(ctx: Ctx): string {
  const newest = ctx.updates[ctx.updates.length - 1];
  const s = newest?.settings ?? DEFAULT_DECK;
  const step = newest ? `${L(ctx, 'stepOf', {n: phaseIndex(ctx, newest.phase) + 1, total: ctx.room.phases.length})}: ${esc(newest.phase)}` : '';
  const bar = ctx.room.isDeck ? '' : `<div class="pbar"><span>${esc(ctx.room.company)}<br><span class="dim">${step}</span></span><span class="pbar-r">${dueHtml(ctx)}<button class="menu" data-menu>${L(ctx, 'menu')}</button>${ctx.menu ? presentButton(ctx) : ''}</span></div>`;
  const ups = [...ctx.updates].reverse().map((u, i) => phoneUpdate(u, ctx, i === 0));
  return `<div class="ph${typeCls(s)}">${bar}${ups.join('')}</div>`;
}

// ---- overlays ----------------------------------------------------------------------------

/** The sketches of one update this person picked, and the ones they only wrote a note on. */
export function pickedAndNoted(ctx: Ctx, u: DeckUpdate): {picked: number[]; noted: number[]} {
  const all = tilesFor(u, ctx.room).filter((t) => t.source === 'item').map((t) => t.number);
  return {picked: all.filter((n) => ctx.picks.has(n)), noted: all.filter((n) => !ctx.picks.has(n) && !!ctx.pickNotes?.get(n)?.trim())};
}

/** One slim line pinned to the foot of the screen: what this person has picked and noted so far, and Send. '' until there is something to send. */
export function renderPicksBar(ctx: Ctx, u: DeckUpdate | undefined, ui: {sent: boolean; sending: boolean}): string {
  if (!u) return '';
  const open = ctx.canWrite && ctx.room.status === 'active';
  const {picked, noted} = pickedAndNoted(ctx, u);
  if (!picked.length && !noted.length) return '';
  const chip = (n: number, only = false) => `<button type="button" data-tile="${u.number}:${n}"${only ? ' data-noted' : ''} aria-label="${L(ctx, 'sketch')} ${n}">${n}${ctx.pickNotes?.get(n) ? '<i aria-hidden="true"></i>' : ''}</button>`;
  const group = (label: 'yourPicks' | 'yourNotes', chips: string) => (chips ? `<b>${L(ctx, label)}</b>${chips}` : '');
  return `<div class="picks-bar" data-picks-tray><span class="browse-picks">${group('yourPicks', picked.map((n) => chip(n)).join(''))}${group('yourNotes', noted.map((n) => chip(n, true)).join(''))}</span>${open ? `<button type="button" data-send-picks class="btn on"${ui.sending || ui.sent ? ' disabled' : ''}>${L(ctx, ui.sent ? 'picksSent' : picked.length ? 'sendPicks' : 'sendNotes')}</button>` : ''}</div>`;
}

export function renderViewer(tiles: Tile[], at: number, ctx: Ctx, phone: boolean): string {
  const t = tiles[at];
  if (!t) return '';
  const word = L(ctx, t.source === 'board' ? 'boardTitle' : 'sketch');
  const picked = t.source === 'item' && ctx.picks.has(t.number);
  const canPick = t.source === 'item' && !t.look && ctx.canWrite && ctx.room.status !== 'closed';
  return `<div class="room-viewer${phone ? ' on-phone' : ''}" role="dialog" aria-modal="true" aria-label="${word} ${esc(t.label)}"><div class="vbar">${t.bare && !picked ? '' : `<b class="vn">${esc(t.label)}</b>`}<span class="dim">${t.bare && !picked ? '' : `${word} ${esc(t.label)} · `}${at + 1} / ${tiles.length}${picked ? ` · ${L(ctx, 'youPickedThis')}` : ''}</span><button class="btn" data-close>${L(ctx, 'close')}</button></div><div class="vstage" data-close-stage>${
    t.src ? `<img src="${esc(t.src)}" alt="${word} ${esc(t.label)}" decoding="async">` : `<i class="stand" style="aspect-ratio:${r3(t.ratio)}"></i>`
  }</div>${canPick ? `<div class="vnotebox"><textarea data-pick-note="${t.number}" rows="2" maxlength="${MAX_PICK_NOTE}" aria-label="${L(ctx, 'noteOnPick')}" placeholder="${L(ctx, 'noteOnPick')}">${esc(ctx.pickNotes?.get(t.number) ?? '')}</textarea></div>` : ''}<div class="vacts"><button class="btn" data-step="-1" aria-label="${L(ctx, 'previous')}"${at <= 0 ? ' disabled' : ''}>←</button>${
    canPick ? `<button class="btn${picked ? ' on' : ''}" data-pick="${t.number}" aria-pressed="${picked}">${L(ctx, picked ? 'picked' : 'pick')}</button>` : ''
  }<button class="btn" data-step="1" aria-label="${L(ctx, 'nextOne')}"${at >= tiles.length - 1 ? ' disabled' : ''}>→</button></div>${t.source === 'item' ? `<p class="dim vnote">${L(ctx, 'notFinal')}</p>` : ''}</div>`;
}

export function renderSheet(pages: Page[], ctx: Ctx): string {
  const groups = ctx.updates
    .map((u) => {
      const mine = pages.filter((p) => p.update === u.number);
      return `<h2 class="sh">${L(ctx, 'update', {n: u.number})} <span class="dim">${esc(u.phase)}${u.dateLabel ? ` · ${esc(u.dateLabel)}` : ''}</span></h2><div class="grid">${mine
        .map((p, i) => `<div class="it" role="button" tabindex="0" data-goto="${esc(p.key)}" aria-label="${L(ctx, 'update', {n: u.number})} · ${L(ctx, 'pageOf', {i: i + 1, n: mine.length})}">${renderPages([p], ctx, {inert: true})}</div>`)
        .join('')}</div>`;
    })
    .join('');
  return `<div class="room-sheet" role="dialog" aria-modal="true" aria-label="${L(ctx, 'allPages')}"><div class="vbar"><b>${esc(ctx.room.company)}</b><span class="dim">${L(ctx, 'allPages')}</span><button class="btn" data-close>${L(ctx, 'close')}</button></div>${groups}${scopeHtml(ctx, 'sh')}</div>`;
}

export function renderMenu(ctx: Ctx): string {
  const rows = ctx.room.phases
    .map((p, k) => {
      const u = [...ctx.updates].reverse().find((x) => x.phase === p.name);
      return u
        ? `<button class="rp" data-go="${u.number}"><span>${nn(k + 1)}</span><span>${esc(p.name)}</span><span>${L(ctx, 'update', {n: u.number})}${u.dateLabel ? ` · ${esc(u.dateLabel)}` : ''}</span></button>`
        : `<div class="rp up"><span>${nn(k + 1)}</span><span>${esc(p.name)}</span><span></span></div>`;
    })
    .join('');
  const wait = waitingCount(ctx.updates, ctx.answers) ? `<button class="rp" data-wait><span></span>${waitingHtml(ctx, 'span')}<span></span></button>` : '';
  return `<div class="room-menu" role="dialog" aria-modal="true" aria-label="${L(ctx, 'menu')}"><div class="in"><button class="btn x" data-close>${L(ctx, 'close')}</button><h2 class="ph2">${esc(ctx.room.company)}</h2><div class="mc">${rows}${wait}</div><div class="mc">${renderLinks(ctx)}${messageHtml(ctx)}</div><div class="mc">${renderTimeline(ctx)}</div><div class="mc">${scopeHtml(ctx, 'ph2')}</div></div></div>`;
}

/* The latest update leads; the earlier ones are a plain list after it, one tap each (spec 2026-12-09). */
export function renderEarlier(updates: DeckUpdate[], shown: number, ctx: Ctx): string {
  if (updates.length < 2) return '';
  const latest = updates[updates.length - 1].number;
  const rows = [...updates]
    .reverse()
    .filter((u) => u.number !== shown)
    .map((u) => `<li><button class="rearl" data-show="${u.number}">${u.number === latest ? L(ctx, 'latestUpdate') : L(ctx, 'update', {n: u.number})}${u.dateLabel ? ` · ${esc(u.dateLabel)}` : ''}</button></li>`)
    .join('');
  return `<nav class="room-earlier" aria-label="${L(ctx, 'earlierUpdates')}"><h3>${L(ctx, 'earlierUpdates')}</h3><ul>${rows}</ul></nav>`;
}
