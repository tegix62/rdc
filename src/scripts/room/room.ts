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
import {renderPages, renderPhone, renderViewer, renderSheet, renderMenu, renderEarlier, renderBrowseBar, renderPicksBar, waitingCount, type Ctx} from '../../lib/rooms/deck/render.ts';
import type {DeckRoom, DeckUpdate, Page, Tile} from '../../lib/rooms/deck/types.ts';
import {DEFAULT_LABELS, fillLabel} from '../../lib/rooms/deckData.ts';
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
  // a short note per picked sketch: kept on this device (so a reload keeps it) and sent with Send my picks
  const notesKey = `room-pick-notes:${base}`;
  const pickNotes = new Map<number, string>();
  try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem(notesKey) || '{}'))) if (typeof v === 'string') pickNotes.set(Number(k), v); } catch { /* no saved notes */ }
  const saveNotes = () => { try { sessionStorage.setItem(notesKey, JSON.stringify(Object.fromEntries(pickNotes))); } catch { /* private mode: notes live until the page closes */ } };
  // where the page was scrolled before a layer opened: rebuilding the page must never move the reader
  let keepY = 0;
  let answers = new Map<number, 'yes' | 'no' | null>();
  let forms: NonNullable<Ctx['forms']> = {referral: 'closed', feedback: 'closed'};
  let viewer: {tiles: Tile[]; at: number; back: string} | null = null; // back: the tile to refocus
  let overlay: null | 'sheet' | 'menu' = null;
  // the update on screen: the latest unless the client tapped an earlier one (?u=<number>)
  let shown: number | null = Number(new URLSearchParams(location.search).get('u')) || null;
  const busy = new Set<number>();
  // the Browse bar's own state: a message under Go to sketch, and whether the picks were sent
  const browseUi = {msg: '', sent: false, sending: false, found: ''};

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
    view = (await r.json()) as View;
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
  });

  function render() {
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
    // Browse: ranges and Go to sketch sit in the flow above the sketches; the slim picks line is pinned to the foot
    h = renderBrowseBar(c, shownUpdate, browseUi) + h + renderPicksBar(c, shownUpdate, browseUi);
    if (viewer) h += renderViewer(viewer.tiles, viewer.at, c, phone);
    else if (overlay === 'sheet') h += renderSheet(pages.filter((p) => p.update === n), c);
    else if (overlay === 'menu') h += renderMenu(c);
    // the page is rebuilt from scratch: hold its height for a moment so the browser cannot clamp the scroll position to the top
    root.style.minHeight = `${root.offsetHeight}px`;
    root.innerHTML = h;
    if (browseUi.found) root.querySelector(`[data-tile="${CSS.escape(browseUi.found)}"]`)?.classList.add('found');
    fitRoomBaselines(root);
    html.classList.toggle('room-locked', !!(viewer || overlay));
    if (Math.abs(scrollY - y) > 1) window.scrollTo({top: y, behavior: 'instant'});
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.minHeight = ''; }));
    if (viewer || overlay) (root.querySelector('.room-viewer [data-close], .room-sheet [data-close], .room-menu [data-close]') as HTMLElement | null)?.focus();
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
      r.picked ? picks.add(n) : (picks.delete(n), pickNotes.delete(n), saveNotes());
      browseUi.sent = false;
      render();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  /** Browse: bring the page that holds a range or a sketch into view. */
  function browsePage(from: number, to: number = from): HTMLElement | null {
    for (const el of root.querySelectorAll<HTMLElement>('[data-browse]')) if (Number(el.dataset.from) <= to && Number(el.dataset.to) >= from) return el;
    return null;
  }
  function goToSketch(raw: string) {
    const text = raw.trim();
    const u = updates.find((x) => x.number === current());
    const have = new Set(u ? tilesFor(u, room!).filter((t) => t.source === 'item').map((t) => t.number) : []);
    if (!/^\d+$/.test(text)) browseUi.msg = (view?.labels ?? DEFAULT_LABELS).typeANumber;
    else if (!have.has(Number(text))) browseUi.msg = fillLabel((view?.labels ?? DEFAULT_LABELS).noSuchSketch, {n: Number(text)});
    else browseUi.msg = '';
    render();
    if (browseUi.msg) return;
    const n = Number(text);
    browseUi.found = `${u!.number}:${n}`;
    render();
    const tile = root.querySelector<HTMLElement>(`[data-tile="${CSS.escape(browseUi.found)}"]`);
    // the sticky bar covers the foot of the screen: put the sketch itself in the middle
    if (tile) { const r = tile.getBoundingClientRect(); window.scrollTo({top: r.top + scrollY - innerHeight / 2 + r.height / 2}); }
    tile?.focus({preventScroll: true});
  }
  async function sendPicks() {
    if (browseUi.sending) return;
    browseUi.sending = true;
    render();
    try {
      const nums = (root.querySelector<HTMLElement>('[data-send-picks]')?.dataset.picks ?? '').split(',').filter(Boolean).map(Number);
      const notes: Record<string, string> = {};
      for (const n of nums) { const t = pickNotes.get(n)?.trim(); if (t) notes[n] = t; }
      await post('send-picks', {itemNumbers: nums, notes});
      browseUi.sent = true;
    } catch (err) {
      toast((err as Error).message);
    } finally {
      browseUi.sending = false;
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

  root.addEventListener('submit', (e) => {
    const form = (e.target as HTMLElement).closest('[data-bgo-form]') as HTMLFormElement | null;
    if (!form) return;
    e.preventDefault();
    goToSketch(String(new FormData(form).get('n') ?? ''));
  });

  root.addEventListener('input', (e) => {
    const f = e.target as HTMLInputElement;
    if (f.dataset?.pickNote === undefined) return;
    const t = f.value.slice(0, 200);
    t.trim() ? pickNotes.set(Number(f.dataset.pickNote), t) : pickNotes.delete(Number(f.dataset.pickNote));
    browseUi.sent = false;
    saveNotes();
  });

  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button, [data-goto]') as HTMLElement | null;
    if (!t) {
      if ((e.target as HTMLElement).closest('[data-close-stage]')) closeLayer();
      return;
    }
    const ds = t.dataset;
    if (ds.rangeFrom) {
      const page = browsePage(Number(ds.rangeFrom));
      if (page) bring(page);
    } else if (ds.sendPicks !== undefined) sendPicks();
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
    if (e.key === 'Escape' && (viewer || overlay)) closeLayer();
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
