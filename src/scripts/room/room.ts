/*
  THE CLIENT ROOM (/for/<company>): fetches room.json (src/lib/rooms/view.ts
  says what it holds; nothing private) and draws it as the deck on desktop
  and one scroll on phones (spec 2026-12-08, sections 3-4). The layout and
  the drawing live in src/lib/rooms/deck/, shared with the Rooms tool
  preview; this file only holds the viewer's state and handles taps.

  Plain DOM, one render() from state, event delegation.
*/
import {composeRoom, tilesFor} from '../../lib/rooms/deck/compose.ts';
import {renderPages, renderPhone, renderViewer, renderSheet, renderMenu, renderPitch, waitingCount, type Ctx} from '../../lib/rooms/deck/render.ts';
import type {DeckRoom, DeckUpdate, Page, Tile} from '../../lib/rooms/deck/types.ts';
import {DEFAULT_LABELS} from '../../lib/rooms/deckData.ts';

export {waitingCount};

type View = {
  status: 'pitch' | 'active' | 'closed' | 'off';
  company: string;
  intro: string | null;
  pitchRefs: string[];
  phases?: {name: string; status: 'done' | 'current' | 'upcoming'}[];
  files?: {number: number; caption: string | null; src: string | null}[];
  scope?: DeckRoom['scope'];
  board?: {blocks: DeckRoom['board']; channelUrl: string | null; embed: boolean};
  ask?: {reviewUrl: string} | null;
  labels?: Ctx['labels'];
  updates?: DeckUpdate[];
  picks?: number[];
  canWrite?: boolean;
};

/** room.json, as the deck's room. */
export function toDeckRoom(v: View): DeckRoom {
  return {
    company: v.company,
    status: v.status === 'closed' ? 'closed' : v.status === 'pitch' ? 'pitch' : 'active',
    phases: v.phases ?? [],
    board: v.board?.blocks ?? [],
    files: (v.files ?? []).filter((f) => f.src).map((f) => ({number: f.number, caption: f.caption, src: f.src!})),
    ask: v.ask ?? null,
    intro: v.intro ?? null,
    scope: v.scope ?? null,
  };
}

/** A new answers map with one answer set (null = taken back). */
export function nextAnswers(m: Map<number, 'yes' | 'no' | null>, noteId: number, v: 'yes' | 'no' | null): Map<number, 'yes' | 'no' | null> {
  const out = new Map(m);
  out.set(noteId, v);
  return out;
}

export function startRoom(root: HTMLElement, opts: {base?: string} = {}) {
  // The room's own address; the demo (demo/rooms) passes it, the site reads it from the URL.
  const base = (opts.base ?? location.pathname).replace(/\/+$/, '');
  const sanity = {project: root.dataset.sanityProject!, dataset: root.dataset.sanityDataset!};
  const phoneQ = matchMedia('(max-width: 699.98px)');
  let view: View | null = null;
  let room: DeckRoom | null = null;
  let updates: DeckUpdate[] = [];
  let pages: Page[] = [];
  let picks = new Set<number>();
  let answers = new Map<number, 'yes' | 'no' | null>();
  let forms: NonNullable<Ctx['forms']> = {referral: 'closed', feedback: 'closed'};
  let viewer: {tiles: Tile[]; at: number; back: string} | null = null; // back: the tile to refocus
  let overlay: null | 'sheet' | 'menu' = null;
  let pitchCards: Ctx['pitchCards'] | null = null;
  let landed = false;
  const busy = new Set<number>();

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
    pages = room.status === 'pitch' ? [] : composeRoom(room, updates);
    picks = new Set(view.picks ?? []);
    answers = new Map(); // the stored answers are in the view now
    document.title = `${view.company} · Rumeau Design Co`;
    if (view.status === 'pitch' && view.pitchRefs?.length && !pitchCards) loadPitch(view.pitchRefs);
    render();
    if (!landed) {
      landed = true;
      // Desktop: land at the newest update; earlier ones are above, and in the strip and the contact sheet.
      if (!phoneQ.matches && updates.length > 1) root.querySelector(`.fr[data-update="${updates[updates.length - 1].number}"]`)?.scrollIntoView({block: 'start'});
    }
  }

  /* Pitch rooms reference portfolio projects by Sanity id; the dataset is public, so read it directly. */
  async function loadPitch(ids: string[]) {
    const q = `*[_id in $ids]{_id, title, "slug": slug.current, "img": mainImage.asset->url, "ratio": mainImage.asset->metadata.dimensions.aspectRatio}`;
    const u = `https://${sanity.project}.apicdn.sanity.io/v2024-01-01/data/query/${sanity.dataset}?query=${encodeURIComponent(q)}&$ids=${encodeURIComponent(JSON.stringify(ids))}`;
    try {
      const res = (await (await fetch(u)).json()).result as {_id: string; title: string; slug: string; img: string | null; ratio: number | null}[];
      pitchCards = ids
        .map((id) => res.find((d) => d._id === id))
        .filter((d): d is NonNullable<typeof d> => !!d && !!d.slug)
        .map((d) => ({title: d.title, href: `/work/${d.slug}`, src: d.img ? `${d.img}?w=900&auto=format` : null, ratio: d.ratio || 1}));
    } catch {
      pitchCards = [];
    }
    render();
  }

  const ctx = (): Ctx => ({
    labels: view?.labels ?? {...DEFAULT_LABELS},
    room: room!,
    updates,
    picks,
    answers,
    canWrite: !!view?.canWrite && room?.status === 'active',
    base,
    forms,
    pitchCards: pitchCards ?? [],
  });

  function render() {
    if (!view || !room) return;
    const c = ctx();
    const phone = phoneQ.matches;
    let h: string;
    if (room.status === 'pitch') h = `<div class="${phone ? 'room-phone' : 'room-deck'}">${renderPitch(c, phone)}</div>`;
    else if (!updates.length) h = '<div class="room-deadend">Nothing to look at yet. Chris will text you when the first round is up.</div>';
    else h = phone ? `<div class="room-phone">${renderPhone(c)}</div>` : `<div class="room-deck">${renderPages(pages, c)}</div>`;
    if (viewer) h += renderViewer(viewer.tiles, viewer.at, c, phone);
    else if (overlay === 'sheet') h += renderSheet(pages, c);
    else if (overlay === 'menu') h += renderMenu(c);
    root.innerHTML = h;
    document.documentElement.classList.toggle('room-locked', !!(viewer || overlay));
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
    const tiles = tilesFor(u, room);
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

  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button, [data-goto]') as HTMLElement | null;
    if (!t) {
      if ((e.target as HTMLElement).classList.contains('vstage')) closeLayer();
      return;
    }
    const ds = t.dataset;
    if (ds.tile) openTile(ds.tile);
    else if (ds.step && viewer) {
      viewer.at = Math.max(0, Math.min(viewer.tiles.length - 1, viewer.at + Number(ds.step)));
      render();
    } else if (ds.pick) togglePick(Number(ds.pick));
    else if (ds.close !== undefined) closeLayer();
    else if (ds.answer) answer(t as HTMLButtonElement, Number(ds.answer), ds.v === 'no' ? 'no' : 'yes');
    else if (ds.change) answer(t as HTMLButtonElement, Number(ds.change), null);
    else if (ds.go) {
      viewer = null;
      overlay = null;
      render();
      bring(phoneQ.matches ? root.querySelector(`#u${ds.go}`) : root.querySelector(`.fr[data-update="${ds.go}"]`));
    } else if (ds.wait !== undefined) {
      viewer = null;
      overlay = null;
      render();
      const id = firstOpenQuestion();
      if (id != null) bring(root.querySelector(`#q${id}`), 'center');
    } else if (ds.sheet !== undefined) {
      overlay = 'sheet';
      render();
    } else if (ds.goto) {
      overlay = null;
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
    if (viewer && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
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
  load().catch(() => deadend('Couldn’t load the room. Refresh to try again.'));
}
