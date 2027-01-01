/*
  THE CLIENT ROOM (/for/<company>): fetches room.json (src/lib/rooms/view.ts
  says what it holds; nothing private) and draws it as the deck on desktop
  and one scroll on phones (spec 2026-12-08, sections 3-4). The layout and
  the drawing live in src/lib/rooms/deck/, shared with the Rooms tool
  preview; this file only holds the viewer's state and handles taps.

  Plain DOM, one render() from state, event delegation.
*/
import {composeRoom, tilesFor} from '../../lib/rooms/deck/compose.ts';
import {watchRoomBaselines, fitRoomBaselines} from '../../lib/rooms/deck/baseline.ts';
import {renderPages, renderPhone, renderViewer, renderSheet, renderMenu, renderPresent, renderEarlier, renderPicksBar, pickedAndNoted, waitingCount, type Ctx} from '../../lib/rooms/deck/render.ts';
import {attachPresent, moveTo, presentFormat, takeScreen, type PresentMove} from '../../lib/rooms/deck/present.ts';
import type {DeckRoom, DeckUpdate, Page, Tile} from '../../lib/rooms/deck/types.ts';
import {DEFAULT_LABELS, MAX_PICK_NOTE} from '../../lib/rooms/deckData.ts';
import {toDeckRoom, type View} from '../../lib/rooms/deck/fromView.ts';

export {waitingCount};

export {toDeckRoom};

/** A new answers map with one answer set (null = taken back). */
export function nextAnswers(m: Map<number, 'yes' | 'no' | null>, noteId: number, v: 'yes' | 'no' | null): Map<number, 'yes' | 'no' | null> {
  const out = new Map(m);
  out.set(noteId, v);
  return out;
}

export function startRoom(root: HTMLElement, opts: {base?: string} = {}) {
  // The room's own address; the demo (demo/rooms) passes it, the site reads it from the URL.
  const base = (opts.base ?? location.pathname).replace(/\/+$/, '');
  const phoneQ = matchMedia('(max-width: 699.98px)');
  /** a window shaped less than about 1.65:1 (a laptop at 3:2, a tablet, a window that is not full screen) gets the Standard format */
  const standardQ = matchMedia('(max-aspect-ratio: 33/20)');
  let format: 'wide' | 'standard' = standardQ.matches ? 'standard' : 'wide';
  let view: View | null = null;
  let room: DeckRoom | null = null;
  let updates: DeckUpdate[] = [];
  let pages: Page[] = [];
  let picks = new Set<number>();
  // a note per sketch, picked or not, and what was last sent from each update: kept in this browser, for this person, and sent with Send my picks
  let kept = {get: () => null as string | null, set: (_v: string) => {}};
  const pickNotes = new Map<number, string>();
  let sentFrom: Record<string, string> = {};
  /** the message box in the Menu; half-written words are kept like a note */
  const message = {text: '', sent: false};
  function readKept(you = '') {
    const key = `room-notes:${base}:${you}`;
    kept = {get: () => localStorage.getItem(key), set: (v) => localStorage.setItem(key, v)};
    try {
      const k = JSON.parse(kept.get() || '{}');
      for (const [n, v] of Object.entries(k.notes ?? {})) if (typeof v === 'string') pickNotes.set(Number(n), v);
      sentFrom = k.sent ?? {};
      if (typeof k.message === 'string') message.text = k.message;
    } catch { /* nothing kept, or storage is off */ }
  }
  const keep = () => { try { kept.set(JSON.stringify({notes: Object.fromEntries(pickNotes), sent: sentFrom, message: message.text})); } catch { /* storage is off: notes live until the page closes */ } };
  // where the page was scrolled before a layer opened: rebuilding the page must never move the reader
  let keepY = 0;
  let answers = new Map<number, 'yes' | 'no' | null>();
  let forms: NonNullable<Ctx['forms']> = {referral: 'closed', feedback: 'closed'};
  let viewer: {tiles: Tile[]; at: number; back: string} | null = null; // back: the tile to refocus
  let overlay: null | 'sheet' | 'menu' = null;
  /** one page over the whole window; `end` gives back the keys and the screen */
  let present: {at: number; end: () => void} | null = null;
  // the update on screen: the latest unless the client tapped an earlier one (?u=<number>)
  let shown: number | null = Number(new URLSearchParams(location.search).get('u')) || null;
  const busy = new Set<number>();
  let sending = false;
  /** What Send would send from the update on screen. */
  function toSend() {
    const u = updates.find((x) => x.number === current());
    const {picked, noted} = u && room ? pickedAndNoted(ctx(), u) : {picked: [], noted: []};
    const notes: Record<string, string> = {};
    for (const n of [...picked, ...noted]) { const t = pickNotes.get(n)?.trim(); if (t) notes[n] = t; }
    return {itemNumbers: picked, notes};
  }

  watchRoomBaselines(root);

  const toastEl = document.createElement('div');
  toastEl.className = 'room-toast';
  toastEl.hidden = true;
  toastEl.setAttribute('role', 'status');
  document.body.append(toastEl);
  let toastTimer = 0;
  function toast(t: string) {
    toastEl.textContent = t;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2400);
  }
  const deadend = (t: string) => (root.innerHTML = `<div class="room-deadend">${t}</div>`);

  async function post(route: string, body: unknown) {
    const r = await fetch(`${base}/${route}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), credentials: 'same-origin'});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again, or text Chris.');
    return j;
  }

  async function load() {
    const r = await fetch(`${base}/room.json`, {credentials: 'same-origin', cache: 'no-store'});
    if (!r.ok) return deadend(r.status === 410 ? 'This room is closed.' : "This link isn't valid.");
    const first = !view;
    view = (await r.json()) as View;
    if (first) readKept(view.you);
    if (view.status === 'off') return deadend('This room is closed.');
    room = toDeckRoom(view);
    updates = view.updates ?? [];
    format = standardQ.matches ? 'standard' : 'wide';
    pages = composeRoom(room, updates, format);
    if (shown != null && !updates.some((u) => u.number === shown)) shown = null;
    picks = new Set(view.picks ?? []);
    answers = new Map(); // the stored answers are in the view now
    document.title = `${view.company} · Rumeau Design Co`;
    render();
    if (first && updates.length && new URLSearchParams(location.search).has('present')) startPresent(0);
  }

  const current = () => shown ?? updates[updates.length - 1]?.number ?? 0;
  function show(n: number | null) {
    shown = n == null || n === updates[updates.length - 1]?.number ? null : n;
    const q = new URL(location.href);
    if (shown == null) q.searchParams.delete('u');
    else q.searchParams.set('u', String(shown));
    history.replaceState(null, '', q);
  }

  const ctx = (): Ctx => ({
    labels: view?.labels ?? {...DEFAULT_LABELS},
    room: room!,
    updates,
    picks,
    pickNotes,
    answers,
    canWrite: !!view?.canWrite && room?.status === 'active',
    base,
    forms,
    menu: true,
    message,
  });

  const presentPages = () => composeRoom(room!, updates, presentFormat(innerWidth, innerHeight)).filter((p) => p.update === current());
  /** Full screen from a page (the one on screen). */
  function startPresent(at: number) {
    if (present || !room) return;
    overlay = null;
    const keys = attachPresent(document, {move: movePresent, draw: () => render(), busy: () => !!viewer});
    const screen = takeScreen(document, () => (viewer ? closeLayer() : endPresent())); // the browser's own Escape leaves full screen: same rule
    present = {at, end: () => { keys(); screen(); }};
    render();
  }
  function endPresent() {
    if (!present) return;
    const at = present.at;
    present.end();
    present = null;
    viewer = null;
    const key = presentPages()[at]?.key;
    render();
    if (!phoneQ.matches && key) bring(root.querySelector(`.fr[data-key="${CSS.escape(key)}"]`));
    (root.querySelector('[data-present]') as HTMLElement | null)?.focus({preventScroll: true});
  }
  function movePresent(m: PresentMove) {
    if (!present) return;
    if (m === 'close') return endPresent();
    const was = present.at;
    present.at = moveTo(was, presentPages().length, m);
    if (present.at !== was) render((Math.sign(present.at - was)) as -1 | 1);
  }

  /** `dir`: the way a page shown full screen was turned to */
  function render(dir: -1 | 0 | 1 = 0) {
    if (!view || !room) return;
    const want = standardQ.matches ? 'standard' : 'wide';
    if (want !== format) { format = want; pages = composeRoom(room, updates, format); }
    const c = ctx();
    const phone = phoneQ.matches;
    const html = document.documentElement;
    // a layer open on top (viewer, sheet, menu) freezes the page; remember where the reader was, and put them back after every rebuild
    const y = html.classList.contains('room-locked') ? keepY : scrollY;
    keepY = y;
    let h: string;
    const n = current();
    if (!updates.length) h = '<div class="room-deadend">Nothing to look at yet. Chris will text you when the first round is up.</div>';
    else
      h = (phone ? `<div class="room-phone">${renderPhone({...c, updates: updates.filter((u) => u.number === n)})}</div>` : `<div class="room-deck">${renderPages(pages.filter((p) => p.update === n), c)}</div>`) +
        renderEarlier(updates, n, c);
    const shownUpdate = updates.find((u) => u.number === n);
    // the slim picks line is pinned to the foot
    h = h + renderPicksBar(c, shownUpdate, {sending, sent: sentFrom[n] === JSON.stringify(toSend())});
    if (present) {
      const ps = presentPages();
      present.at = Math.min(present.at, ps.length - 1);
      h = renderPresent(ps, present.at, c, Math.abs(dir) && ps[present.at - dir] ? dir : 0);
      const next = ps[present.at + 1];
      if (next) for (const m of renderPages([next], c).matchAll(/<img[^>]* src="([^"]+)"/g)) new Image().src = m[1].replace(/&amp;/g, '&'); // there when it is turned to
    }
    if (viewer) h += renderViewer(viewer.tiles, viewer.at, c, phone);
    else if (overlay === 'sheet') h += renderSheet(pages.filter((p) => p.update === n), c);
    else if (overlay === 'menu') h += renderMenu(c);
    // the page is rebuilt from scratch: hold its height for a moment so the browser cannot clamp the scroll position to the top
    root.style.minHeight = `${root.offsetHeight}px`;
    const held = root.querySelector('.room-viewer, .room-sheet, .room-menu') ? (document.activeElement as HTMLElement | null) : null;
    const key = !held || !root.contains(held) ? '' : held.dataset.step ? `[data-step="${held.dataset.step}"]:not([disabled])` : held.dataset.pick ? '[data-pick]' : '';
    // the layer on top keeps its own place too: a message sent from the foot of the Menu must not throw the reader to its top
    const layerY = root.querySelector('.room-menu, .room-sheet')?.scrollTop ?? 0;
    root.innerHTML = h;
    const layer = root.querySelector('.room-menu, .room-sheet');
    if (layer && layerY) layer.scrollTop = layerY;
    fitRoomBaselines(root);
    html.classList.toggle('room-locked', !!(viewer || overlay || present));
    if (Math.abs(scrollY - y) > 1) window.scrollTo({top: y, behavior: 'instant'});
    if (!present) requestAnimationFrame(() => requestAnimationFrame(() => { root.style.minHeight = ''; }));
    if (present && !viewer && !root.contains(document.activeElement)) (root.querySelector('.room-present') as HTMLElement | null)?.focus({preventScroll: true});
    if (viewer || overlay) ((key && root.querySelector(`.room-viewer ${key}`) || root.querySelector('.room-viewer [data-close], .room-sheet [data-close], .room-menu [data-close]')) as HTMLElement | null)?.focus({preventScroll: !!layerY});
  }

  /** Scroll so el sits under the phone's sticky strip (or at the top on desktop). */
  function bring(el: Element | null, block: 'start' | 'center' = 'start') {
    if (!el) return;
    const bar = phoneQ.matches ? (root.querySelector('.pbar') as HTMLElement | null) : null;
    if (!bar) return el.scrollIntoView({block});
    const top = el.getBoundingClientRect().top + scrollY - bar.offsetHeight - 8;
    window.scrollTo({top});
  }

  function closeLayer() {
    const back = viewer?.back;
    viewer = null;
    overlay = null;
    render();
    if (back) (root.querySelector(`[data-tile="${CSS.escape(back)}"]`) as HTMLElement | null)?.focus({preventScroll: true});
  }

  function openTile(key: string) {
    const n = Number(key.split(':')[0]);
    const u = updates.find((x) => x.number === n);
    if (!u || !room) return;
    const tiles = [tilesFor(u, room), tilesFor(u, room, 'board')].find((ts) => ts.some((t) => t.key === key)) ?? [];
    const at = tiles.findIndex((t) => t.key === key);
    if (at < 0) return;
    viewer = {tiles, at, back: key};
    render();
  }

  async function togglePick(n: number) {
    try {
      const r = await post('picks', {number: n});
      r.picked ? picks.add(n) : picks.delete(n);
      render();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function sendPicks() {
    if (sending) return;
    sending = true;
    render();
    try {
      const from = current();
      const what = toSend();
      await post('send-picks', what);
      sentFrom[from] = JSON.stringify(what);
      keep();
    } catch (err) {
      toast((err as Error).message);
    } finally {
      sending = false;
      render();
    }
  }

  async function answer(btn: HTMLButtonElement, noteId: number, v: 'yes' | 'no' | null) {
    if (busy.has(noteId)) return; // one request per question at a time
    busy.add(noteId);
    btn.disabled = true;
    try {
      await post('answer', {noteId, answer: v});
      answers = nextAnswers(answers, noteId, v);
      render();
      await load(); // picks up a lock Chris set meanwhile
    } catch (err) {
      toast((err as Error).message);
      render();
    } finally {
      busy.delete(noteId);
    }
  }

  function firstOpenQuestion(): number | null {
    for (const u of phoneQ.matches ? [...updates].reverse() : updates)
      for (const q of u.questions) if (!q.locked && (answers.has(q.id) ? answers.get(q.id) : q.answer) == null) return q.id;
    return null;
  }

  root.addEventListener('input', (e) => {
    const f = e.target as HTMLInputElement;
    if (f.dataset?.message !== undefined) { message.text = f.value; keep(); return; }
    if (f.dataset?.pickNote === undefined) return;
    const t = f.value.slice(0, MAX_PICK_NOTE);
    t.trim() ? pickNotes.set(Number(f.dataset.pickNote), t) : pickNotes.delete(Number(f.dataset.pickNote));
    keep();
  });

  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button, [data-goto]') as HTMLElement | null;
    if (!t) {
      if ((e.target as HTMLElement).closest('[data-close-stage]')) closeLayer();
      return;
    }
    const ds = t.dataset;
    if (ds.present !== undefined) {
      const mid = innerHeight / 2;
      const frs = [...root.querySelectorAll('.room-deck .fr')];
      startPresent(Math.max(0, frs.findIndex((f) => f.getBoundingClientRect().bottom > mid)));
    } else if (ds.presentGo) movePresent(ds.presentGo as PresentMove);
    else if (ds.sendPicks !== undefined) sendPicks();
    else if (ds.tile) openTile(ds.tile);
    else if (ds.step && viewer) {
      viewer.at = Math.max(0, Math.min(viewer.tiles.length - 1, viewer.at + Number(ds.step)));
      render();
    } else if (ds.pick) togglePick(Number(ds.pick));
    else if (ds.close !== undefined) closeLayer();
    else if (ds.answer) answer(t as HTMLButtonElement, Number(ds.answer), ds.v === 'no' ? 'no' : 'yes');
    else if (ds.change) answer(t as HTMLButtonElement, Number(ds.change), null);
    else if (ds.show) {
      show(Number(ds.show));
      render();
      window.scrollTo({top: root.getBoundingClientRect().top + scrollY});
    } else if (ds.go) {
      viewer = null;
      overlay = null;
      show(Number(ds.go));
      render();
      bring(phoneQ.matches ? root.querySelector(`#u${ds.go}`) : root.querySelector(`.fr[data-update="${ds.go}"]`));
    } else if (ds.picked) {
      bring(root.querySelector(`.fr[data-update="${ds.picked}"] [data-tile].pick`), 'center');
    } else if (ds.wait !== undefined) {
      viewer = null;
      overlay = null;
      render();
      const id = firstOpenQuestion();
      const holder = updates.find((u) => u.questions.some((q) => q.id === id));
      if (holder) show(holder.number);
      render();
      if (id != null) bring(root.querySelector(`#q${id}`), 'center');
    } else if (ds.sheet !== undefined) {
      overlay = 'sheet';
      render();
    } else if (ds.goto) {
      overlay = null;
      show(Number(ds.goto.split(':')[0]));
      render();
      bring(root.querySelector(`.fr[data-key="${CSS.escape(ds.goto)}"]`));
    } else if (ds.menu !== undefined) {
      message.sent = false;
      overlay = 'menu';
      render();
    } else if (ds.open === 'referral' || ds.open === 'feedback') {
      const k = ds.open;
      forms = {...forms, [k]: forms[k] === 'sent' ? 'sent' : 'open'};
      render();
    }
  });

  root.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && t.dataset?.goto) {
      e.preventDefault();
      t.click();
    }
  });

  document.addEventListener('keydown', (e) => {
    // the one Escape closes one thing: the picture, not the presentation under it
    if (e.key === 'Escape' && (viewer || overlay)) { closeLayer(); return e.stopImmediatePropagation(); }
    /* Tab goes round inside the layer on top, never to the page behind it */
    const layer = e.key === 'Tab' && (viewer || overlay) ? root.querySelector('.room-viewer, .room-sheet, .room-menu') : null;
    if (layer) {
      const all = [...layer.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea, [tabindex="0"]')].filter((x) => x.getClientRects().length);
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (all.length && (i < 0 || i === (e.shiftKey ? 0 : all.length - 1))) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    }
    if (viewer && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target as HTMLElement).closest?.('input, textarea')) {
      e.preventDefault();
      const at = viewer.at + (e.key === 'ArrowRight' ? 1 : -1);
      if (at >= 0 && at < viewer.tiles.length) {
        viewer.at = at;
        render();
      }
    }
  });

  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const btn = form.querySelector('button[type=submit]') as HTMLButtonElement;
    btn.disabled = true;
    try {
      if (form.dataset.form === 'referral') {
        await post('referral', {name: f.name, contact: f.contact});
        forms = {...forms, referral: 'sent'};
      } else if (form.dataset.form === 'feedback') {
        await post('feedback', {body: f.body});
        forms = {...forms, feedback: 'sent'};
      } else if (form.dataset.form === 'message') {
        await post('notes', {body: f.body});
        message.text = '';
        message.sent = true;
        keep();
      }
      render();
    } catch (err) {
      toast((err as Error).message);
      btn.disabled = false;
    }
  });

  phoneQ.addEventListener('change', () => render());
  standardQ.addEventListener('change', () => render());
  load().catch(() => deadend('Couldn’t load the room. Refresh to try again.'));
}
