/*
  DRAWS A CLIENT ROOM from /for/<slug>/room.json (src/lib/rooms/view.ts says
  exactly what that holds; nothing private is in it).

  Layout from Chris's sketch (3 Dec 2026): a bare three-column top, phases
  down the left, the words and a 2-up grid of numbered thumbnails in the
  middle, the video and the tapped sketch large on the right. Below it,
  only final files and the ask. Things to confirm, notes and scope open in
  one panel. The Are.na board lives in the first phase, not its own section.
  opts.sheet draws every phase in that grid for printing / saving as PDF.

  Plain DOM, no framework: one render() from state, event delegation, every
  string from the server escaped. First pass: Chris will overhaul it.
*/

type Item = {number: number; kind: string; caption: string | null; src: string | null};
type PhaseV = {name: string; status: string; startedAt: string | null; items: Item[]};
type NoteV = {
  id: number; kind: 'note' | 'decision' | 'change_request'; status: string; body: string; author: string; source: string;
  itemNumbers: number[]; scopeNote: string | null; confirmedBy: string | null; confirmedAt: string | null;
  supersedes: number | null; supersededBy: number | null; createdAt: string;
};
type RoomV = {
  status: 'pitch' | 'active' | 'closed' | 'off'; company: string; intro: string | null; pitchRefs: string[]; you?: string;
  currentPhase?: PhaseV | null; earlierPhases?: PhaseV[]; upcomingPhases?: string[]; files?: Item[];
  scope?: {deliverables: string | null; revisions: string | null; processLine: string | null};
  notes?: NoteV[]; board?: {blocks: {number: number; title: string | null; anchor: boolean; src: string}[]; channelUrl: string | null; embed: boolean};
  picks?: number[]; ask?: {reviewUrl: string} | null; canWrite?: boolean;
};


const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!);
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '');
const isImage = (i: Item) => i.kind === 'sketch' || i.kind === 'image';

/* A Loom share link becomes its embed; anything else is linked, not framed. */
function loomEmbed(url: string | null): string | null {
  const m = url?.match(/^https:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([a-f0-9]{16,})/i);
  return m ? `https://www.loom.com/embed/${m[1]}` : null;
}

export function startRoom(root: HTMLElement, opts: {base?: string; sheet?: boolean} = {}) {
  // The room's own address; the demo (demo/rooms) passes it, the site reads it from the URL.
  const base = (opts.base ?? location.pathname).replace(/\/+$/, '');
  const sanity = {project: root.dataset.sanityProject!, dataset: root.dataset.sanityDataset!};
  let data: RoomV | null = null;
  let viewing = ''; // phase name being looked at
  let stage: number | null = null; // the sketch on the big frame
  let panel: null | 'ok' | 'notes' | 'scope' = null; // the one overlay: things to confirm, notes, what's included
  let picks = new Set<number>();
  let referral: 'closed' | 'open' | 'sent' = 'closed';
  let feedback: 'closed' | 'open' | 'sent' = 'closed';
  let armed: number | null = null; // a decision whose Confirm was tapped once (the second tap locks it)
  let pitchCards: {title: string; slug: string; img: string | null; year?: string}[] | null = null;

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

  async function post(route: string, body: unknown) {
    const r = await fetch(`${base}/${route}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), credentials: 'same-origin'});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again, or text Chris.');
    return j;
  }

  async function load() {
    const r = await fetch(`${base}/room.json`, {credentials: 'same-origin', cache: 'no-store'});
    if (!r.ok) {
      root.innerHTML = `<div class="room-deadend">${r.status === 410 ? 'This room is closed.' : "This link isn't valid."}</div>`;
      return;
    }
    data = (await r.json()) as RoomV;
    picks = new Set(data.picks || []);
    if (!viewing || !allPhases().some((p) => p.name === viewing)) viewing = data.currentPhase?.name || data.earlierPhases?.[0]?.name || '';
    document.title = `${data.company} · Rumeau Design Co`;
    if (data.status === 'pitch' && data.pitchRefs?.length && !pitchCards) loadPitch(data.pitchRefs);
    render();
  }

  /* Pitch rooms reference portfolio projects by Sanity id; the dataset is public, so read it directly. */
  async function loadPitch(ids: string[]) {
    const q = `*[_id in $ids]{_id, title, "slug": slug.current, "img": mainImage.asset->url, year}`;
    const u = `https://${sanity.project}.apicdn.sanity.io/v2024-01-01/data/query/${sanity.dataset}?query=${encodeURIComponent(q)}&$ids=${encodeURIComponent(JSON.stringify(ids))}`;
    try {
      const res = (await (await fetch(u)).json()).result as any[];
      pitchCards = ids.map((id) => res.find((d) => d._id === id)).filter(Boolean);
    } catch {
      pitchCards = [];
    }
    render();
  }

  /* Phases in job order: done (oldest first), current. */
  function allPhases(): PhaseV[] {
    if (!data) return [];
    return [...(data.earlierPhases || []).slice().reverse(), ...(data.currentPhase ? [data.currentPhase] : [])];
  }

  /* Numbered square thumbnails. In a phase they set the stage; on the moodboard they open the lightbox. */
  function tiles(items: {number: number; src: string}[], opts: {mood?: boolean; cls?: string; stage?: number | null} = {}) {
    return `<div class="room-tiles ${opts.cls || ''}">${items
      .map((i) => {
        const picked = !opts.mood && picks.has(i.number);
        const on = !opts.mood && opts.stage === i.number;
        const label = `${opts.mood ? 'Moodboard' : 'Sketch'} ${i.number}`;
        return `<button class="room-tile${picked ? ' picked' : ''}${on ? ' on' : ''}" data-${opts.mood ? 'mood' : 'show'}="${i.number}" aria-label="${label}${picked ? ', picked' : ''}"${on ? ' aria-current="true"' : ''}><img src="${esc(i.src)}" alt="" loading="lazy" decoding="async"><span class="room-num">${opts.mood ? 'M' : ''}${i.number}</span>${picked ? '<span class="room-tag">Picked</span>' : ''}</button>`;
      })
      .join('')}</div>`;
  }

  /* What is on the stage for a phase: the tapped thumbnail, else its first image. */
  function stageFor(p: PhaseV): (Item & {src: string}) | null {
    const imgs = p.items.filter(isImage) as (Item & {src: string})[];
    return imgs.find((i) => i.number === stage) || imgs[0] || null;
  }

  function loomBlock(p: PhaseV) {
    return p.items
      .filter((i) => i.kind === 'loom')
      .map((l) => {
        const e = loomEmbed(l.src);
        return e
          ? `<div class="room-loom"><iframe src="${esc(e)}" title="Loom video: ${esc(l.caption || p.name)}" allow="fullscreen" allowfullscreen loading="lazy"></iframe></div>`
          : `<p class="room-line"><a href="${esc(l.src)}" target="_blank" rel="noopener">Watch the video${l.caption ? ': ' + esc(l.caption) : ''}</a></p>`;
      })
      .join('');
  }

  function wordsFor(p: PhaseV) {
    let h = '';
    for (const t of p.items.filter((i) => i.kind === 'text')) h += `<p class="room-words">${esc(t.caption)}</p>`;
    for (const t of p.items.filter((i) => i.kind === 'portfolio')) h += `<p class="room-line"><a href="${esc(t.src)}" target="_blank" rel="noopener">${esc(t.caption || t.src)}</a></p>`;
    return h;
  }

  /* One short line per decision. Plain notes fold away; the ledger detail lives in Studio. */
  function decisionRow(n: NoteV) {
    const nums = n.itemNumbers.map((x) => `<button class="room-ref" data-jump="${x}">${x}</button>`).join('');
    let state = '';
    if (n.status === 'confirmed') state = `<span class="room-ok">${esc(n.confirmedBy)} · ${day(n.confirmedAt)}</span>`;
    else if (data?.canWrite)
      state =
        armed === n.id
          ? `<span class="room-arm"><button class="room-link" data-confirm-yes="${n.id}">Yes, lock it in</button><button class="room-link room-link--dim" data-confirm-no>Cancel</button></span>`
          : `<button class="room-link" data-confirm="${n.id}">Confirm</button>`;
    else state = '<span class="room-dim">Not confirmed</span>';
    return `<li class="room-dec${n.kind === 'change_request' ? ' cr' : ''}"><span class="room-dec-body">${nums}${esc(n.body)}</span>${state}</li>`;
  }

  function noteRow(n: NoteV) {
    const nums = n.itemNumbers.map((x) => `<button class="room-ref" data-jump="${x}">${x}</button>`).join('');
    return `<li><span class="room-dec-body">${nums}${esc(n.body)}</span><span class="room-dim">${esc(n.author)} · ${day(n.createdAt)}</span></li>`;
  }

  function filesList(files: Item[]) {
    return `<ul class="room-list">${files
      .map((f) => `<li><a href="${esc(f.src)}" download>${esc(f.caption || `File ${f.number}`)}</a></li>`)
      .join('')}${files.length > 1 ? `<li><a href="${base}/files.zip" download><strong>Everything (.zip)</strong></a></li>` : ''}</ul>`;
  }

  /* A row below the top: a label in the phase column, the content across the rest. */
  const row = (label: string, body: string, cls = '') => `<section class="room-row ${cls}"><h2 class="room-label">${label}</h2><div class="room-body">${body}</div></section>`;

  function phaseNav(phases: PhaseV[], closed: boolean) {
    const d = data!;
    const items = [
      ...phases.map((p, i) => {
        const st = p.status === 'current' && !closed ? 'current' : 'done';
        return `<li class="${st}${p.name === viewing ? ' viewing' : ''}"><button data-phase="${esc(p.name)}" aria-current="${p.name === viewing}"><span class="n">${String(i + 1).padStart(2, '0')}</span>${esc(p.name)}</button></li>`;
      }),
      ...(d.upcomingPhases || []).map((n, i) => `<li class="upcoming"><button disabled><span class="n">${String(phases.length + i + 1).padStart(2, '0')}</span>${esc(n)}</button></li>`),
    ];
    return `<nav class="room-nav" aria-label="Phases"><ol>${items.join('')}</ol></nav>`;
  }

  /* Portfolio sheet: every phase laid out in the same grid, one per printed page. */
  function renderSheet() {
    const d = data!;
    let h = `<div class="room-wrap room-sheet"><section class="room-top"><div class="room-nav"><span class="room-label">${esc(d.company)}</span></div><div class="room-mid"><h1>${esc(d.company)}</h1>${d.intro ? `<p class="room-intro">${esc(d.intro)}</p>` : ''}</div><div class="room-stage"><button class="room-link no-print" data-print>Save as PDF</button></div></section>`;
    allPhases().forEach((p, i) => {
      const imgs = p.items.filter(isImage) as (Item & {src: string})[];
      if (!imgs.length && !p.items.some((x) => x.kind === 'text')) return;
      h += `<section class="room-top room-page"><div class="room-nav"><span class="room-label"><span class="n">${String(i + 1).padStart(2, '0')}</span>${esc(p.name)}</span></div><div class="room-mid">${wordsFor(p)}</div><div class="room-stage"><div class="room-sheet-grid">${imgs
        .map((m) => `<figure><img src="${esc(m.src)}" alt="${esc(p.name)} ${m.number}"><figcaption>${m.number}</figcaption></figure>`)
        .join('')}</div></div></section>`;
    });
    if (d.files?.length) h += row('Final files', filesList(d.files), 'room-page');
    root.innerHTML = h + '</div>';
  }

  function render() {
    if (!data) return;
    const d = data;
    if (d.status === 'off') {
      root.innerHTML = '<div class="room-deadend">This room is closed.</div>';
      return;
    }
    if (opts.sheet && d.status !== 'pitch') return renderSheet();
    const closed = d.status === 'closed';
    const pitch = d.status === 'pitch';
    const phases = allPhases();
    const intro = d.intro || (pitch ? '' : closed ? 'That’s a wrap. Your final files are below.' : '');
    const head = `<h1>${esc(d.company)}</h1>${intro ? `<p class="room-intro">${esc(intro)}</p>` : ''}`;

    if (pitch) {
      let cards = '';
      if (!d.pitchRefs?.length) cards = '<p class="room-dim">More soon.</p>';
      else if (!pitchCards) cards = '<p class="room-dim">Loading…</p>';
      else
        cards = `<div class="room-pitch">${pitchCards
          .map((c) => `<a class="room-card" href="/work/${esc(c.slug)}"><div class="ph">${c.img ? `<img src="${esc(c.img)}?w=720&auto=format" alt="" loading="lazy">` : ''}</div><b>${esc(c.title)}</b>${c.year ? `<small>${esc(c.year)}</small>` : ''}</a>`)
          .join('')}</div>`;
      root.innerHTML = `<div class="room-wrap"><section class="room-top"><div class="room-nav"><span class="room-label">For ${esc(d.you || d.company)}</span></div><div class="room-mid">${head}<p class="room-line"><a class="room-btn" href="/contact">Let’s work</a></p></div><div class="room-stage">${cards}</div></section></div>`;
      return;
    }

    const v = phases.find((p) => p.name === viewing);
    const imgs = v ? (v.items.filter(isImage) as (Item & {src: string})[]) : [];
    const big = v ? stageFor(v) : null;
    const loom = v ? loomBlock(v) : '';

    const notes = d.notes || [];
    const pending = notes.filter((n) => n.kind !== 'note' && !n.supersededBy && n.status !== 'confirmed');
    const sc = d.scope;
    const hasScope = !!(sc && (sc.deliverables || sc.revisions || sc.processLine));
    const links = [
      notes.length || d.canWrite ? `<button class="room-link room-link--dim" data-panel="notes">Notes${notes.length ? ` (${notes.length})` : ''}</button>` : '',
      hasScope ? `<button class="room-link room-link--dim" data-panel="scope">What’s included</button>` : '',
    ].filter(Boolean);
    const side = links.length ? `<div class="room-side">${links.join('')}</div>` : '';
    // The Are.na board is the first phase's content (every template opens with Moodboard & discovery), not a section of its own.
    const board = d.board;
    const onBoard = !!v && v === phases[0];
    const blocks = onBoard && board ? [...board.blocks.filter((b) => b.anchor), ...board.blocks.filter((b) => !b.anchor)] : [];
    let mid = head + (pending.length && d.canWrite ? `<button class="room-nudge" data-panel="ok">${pending.length === 1 ? '1 thing needs' : `${pending.length} things need`} your OK →</button>` : '');
    if (v) mid += wordsFor(v);
    if (blocks.length) mid += `${imgs.length ? '<p class="room-label room-sub">Moodboard</p>' : ''}${tiles(blocks, {mood: true, cls: 'room-thumbs many'})}`;
    else if (onBoard && board?.embed && board.channelUrl) mid += `<p class="room-line"><a href="${esc(board.channelUrl)}" target="_blank" rel="noopener">Open the moodboard on Are.na</a></p>`;
    if (imgs.length) mid += `${blocks.length ? '<p class="room-label room-sub">Sketches</p>' : ''}${tiles(imgs, {cls: `room-thumbs${imgs.length > 6 ? ' many' : ''}`, stage: big?.number})}`;
    if (!v) mid += '<p class="room-dim">Nothing to look at yet. Chris will text you when the first round is up.</p>';
    else if (!imgs.length && !blocks.length && !loom && !v.items.some((i) => i.kind === 'text' || i.kind === 'portfolio')) mid += '<p class="room-dim">Nothing here yet.</p>';

    let right = loom;
    if (!big && blocks.length) {
      const anchors = blocks.filter((b) => b.anchor).slice(0, 3);
      right += (anchors.length ? anchors : blocks.slice(0, 1)).map((b) => `<figure class="room-big"><button data-mood="${b.number}" aria-label="Moodboard ${b.number}, larger"><img src="${esc(b.src)}" alt=""></button><figcaption><span class="room-num-lg">M${b.number}</span><span class="room-dim">${esc(b.title || 'From Are.na')}</span></figcaption></figure>`).join('');
    }
    if (big) {
      const picked = picks.has(big.number);
      right += `<figure class="room-big"><button data-item="${big.number}" aria-label="Sketch ${big.number}, larger"><img src="${esc(big.src)}" alt=""></button><figcaption><span class="room-num-lg">${big.number}</span>${
        d.canWrite ? `<button class="room-link" data-pick="${big.number}" aria-pressed="${picked}">${picked ? 'Picked ✓' : 'Pick this one'}</button>` : ''
      }</figcaption></figure><p class="room-disc">Internal deliverable · not final</p>`;
    }


    let h = `<div class="room-wrap"><section class="room-top"><div class="room-left">${phases.length || d.upcomingPhases?.length ? phaseNav(phases, closed) : ''}${side}</div><div class="room-mid">${mid}</div><div class="room-stage">${right}</div></section>`;

    if (d.files?.length) h += row('Final files', filesList(d.files));

    if (d.ask) {
      let b = `<ul class="room-list"><li><a href="${esc(d.ask.reviewUrl)}" target="_blank" rel="noopener">Leave a Google review</a></li><li><button class="room-link" data-open="referral">Refer someone</button></li><li><button class="room-link" data-open="feedback">Anything to tell me?</button></li></ul>`;
      if (referral === 'sent') b += '<p class="room-thanks">Thank you. Chris will reach out to them personally.</p>';
      else if (referral === 'open')
        b += `<form class="room-form" data-form="referral"><input name="name" maxlength="200" placeholder="Their name" required><input name="contact" maxlength="300" placeholder="How to reach them" required><button class="room-link" type="submit">Send referral</button></form>`;
      if (feedback === 'sent') b += '<p class="room-thanks">Thanks. Only Chris sees this.</p>';
      else if (feedback === 'open')
        b += `<form class="room-form" data-form="feedback"><textarea name="body" maxlength="4000" placeholder="Only Chris sees this." required></textarea><button class="room-link" type="submit">Send</button></form>`;
      h += row('Thank you', b);
    }
    root.innerHTML = h + '<div class="room-end"></div></div>' + (panel ? panelHtml(panel, pending, notes) : '');
    if (panel) (root.querySelector('.room-panel [data-panel-close]') as HTMLElement)?.focus();
  }

  /* One overlay at a time, so the page itself stays bare. */
  function panelHtml(which: 'ok' | 'notes' | 'scope', pending: NoteV[], notes: NoteV[]) {
    const d = data!;
    let title = '';
    let b = '';
    if (which === 'ok') {
      title = 'Needs your OK';
      b = pending.length ? `<ul class="room-decs">${pending.map(decisionRow).join('')}</ul><p class="room-dim">Confirming saves your name and the date.</p>` : '<p class="room-dim">All caught up.</p>';
    } else if (which === 'notes') {
      title = 'Notes';
      const live = notes.filter((n) => !n.supersededBy);
      b = live.length ? `<ul class="room-decs">${live.map((n) => (n.kind === 'note' ? noteRow(n) : decisionRow(n))).join('')}</ul>` : '<p class="room-dim">No notes yet.</p>';
      if (d.canWrite) b += `<form class="room-compose" data-form="note"><input name="body" maxlength="4000" placeholder="Add a note. #4 points at sketch 4." aria-label="Add a note"><button class="room-link" type="submit">Add</button></form>`;
    } else {
      title = 'What’s included';
      const sc = d.scope!;
      const cell = (k: string, t: string | null) => (t ? `<div><span class="room-dim">${k}</span><p>${esc(t)}</p></div>` : '');
      b = `<div class="room-scope">${cell('You get', sc.deliverables)}${cell('Rounds', sc.revisions)}${cell('Sketches vs. finals', sc.processLine)}</div>`;
    }
    return `<div class="room-scrim" data-panel-close></div><aside class="room-panel" role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2><button class="room-link room-link--dim" data-panel-close>Close</button></header>${b}</aside>`;
  }

  /* Lightbox: the phase's sketches or the moodboard, with arrow keys and Pick. */
  let lbKey: ((e: KeyboardEvent) => void) | null = null;
  function closeLightbox() {
    document.querySelector('.room-lb')?.remove();
    if (lbKey) document.removeEventListener('keydown', lbKey);
    lbKey = null;
  }
  function lightbox(kind: 'item' | 'mood', n: number) {
    closeLightbox();
    if (!data) return;
    const list: {number: number; src: string}[] =
      kind === 'item'
        ? allPhases().flatMap((p) => p.items.filter(isImage)).map((i) => ({number: i.number, src: i.src!}))
        : [...(data.board?.blocks.filter((b) => b.anchor) || []), ...(data.board?.blocks.filter((b) => !b.anchor) || [])];
    const at = list.findIndex((x) => x.number === n);
    if (at < 0) return;
    const cur = list[at];
    const picked = picks.has(n);
    const el = document.createElement('div');
    el.className = 'room room-lb';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', `${kind === 'item' ? 'Sketch' : 'Moodboard'} ${n}`);
    el.innerHTML = `<header><b>${kind === 'mood' ? 'M' : ''}${n}</b><span>${kind === 'item' ? 'Sketch' : 'Moodboard'} · ${at + 1} of ${list.length}</span>${
      kind === 'item' && data.canWrite ? `<button class="ghost" data-lpick aria-pressed="${picked}">${picked ? 'Picked' : 'Pick'}</button>` : ''
    }<button class="ghost x" data-lclose>Close</button></header><div class="stage"><img src="${esc(cur.src)}" alt="${kind === 'item' ? 'Sketch' : 'Moodboard'} ${n}"></div><footer><button class="ghost" data-lnav="-1" ${at <= 0 ? 'disabled' : ''}>← Prev</button><span>${kind === 'item' ? 'Internal deliverable · not a final deliverable' : 'From Are.na'}</span><button class="ghost" data-lnav="1" ${at >= list.length - 1 ? 'disabled' : ''}>Next →</button></footer>`;
    document.body.append(el);
    (el.querySelector('[data-lclose]') as HTMLElement).focus();
    el.addEventListener('click', async (e) => {
      const t = (e.target as HTMLElement).closest('button');
      if (!t) {
        if ((e.target as HTMLElement).classList.contains('stage')) closeLightbox();
        return;
      }
      if (t.dataset.lclose !== undefined) closeLightbox();
      if (t.dataset.lnav) lightbox(kind, list[at + Number(t.dataset.lnav)].number);
      if (t.dataset.lpick !== undefined) {
        await togglePick(n);
        lightbox(kind, n);
      }
    });
    lbKey = (e) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight' && at < list.length - 1) lightbox(kind, list[at + 1].number);
      if (e.key === 'ArrowLeft' && at > 0) lightbox(kind, list[at - 1].number);
    };
    document.addEventListener('keydown', lbKey);
  }

  async function togglePick(n: number) {
    try {
      const r = await post('picks', {number: n});
      r.picked ? picks.add(n) : picks.delete(n);
      render();
    } catch (err: any) {
      toast(err.message);
    }
  }

  root.addEventListener('click', async (e) => {
    if ((e.target as HTMLElement).classList.contains('room-scrim')) {
      panel = null;
      return render();
    }
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!t) return;
    const ds = t.dataset;
    if (ds.phase) {
      viewing = ds.phase;
      stage = null;
      render();
      root.querySelector('.room-top')?.scrollIntoView({block: 'start', behavior: 'smooth'});
    } else if (ds.show) {
      // On a phone there is no side stage: a thumbnail opens the full view.
      if (matchMedia('(max-width: 760px)').matches) return lightbox('item', Number(ds.show));
      stage = Number(ds.show);
      render();
    } else if (ds.item) lightbox('item', Number(ds.item));
    else if (ds.pick) togglePick(Number(ds.pick));
    else if (ds.mood) lightbox('mood', Number(ds.mood));
    else if (ds.panel) {
      panel = ds.panel as typeof panel;
      render();
    } else if (ds.panelClose !== undefined) {
      panel = null;
      render();
    } else if (ds.print !== undefined) window.print();
    else if (ds.jump) {
      const n = Number(ds.jump);
      const p = allPhases().find((x) => x.items.some((i) => i.number === n));
      if (!p) return toast(`${n} isn’t up yet`);
      viewing = p.name;
      stage = n;
      panel = null;
      render();
      root.querySelector('.room-top')?.scrollIntoView({block: 'start', behavior: 'smooth'});
    } else if (ds.confirm) {
      armed = Number(ds.confirm);
      render();
    } else if (ds.confirmNo !== undefined) {
      armed = null;
      render();
    } else if (ds.confirmYes) {
      t.disabled = true;
      try {
        await post('confirm', {noteId: Number(ds.confirmYes)});
        armed = null;
        toast('Confirmed. Chris gets an email.');
        await load();
      } catch (err: any) {
        toast(err.message);
        t.disabled = false;
      }
    } else if (ds.open === 'referral') {
      referral = referral === 'sent' ? 'sent' : 'open';
      render();
    } else if (ds.open === 'feedback') {
      feedback = feedback === 'sent' ? 'sent' : 'open';
      render();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !document.querySelector('.room-lb')) {
      panel = null;
      render();
    }
  });

  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const btn = form.querySelector('button[type=submit]') as HTMLButtonElement;
    btn.disabled = true;
    try {
      if (form.dataset.form === 'note') {
        const body = (f.body || '').trim();
        if (!body) return;
        const itemNumbers = [...new Set([...body.matchAll(/#(\d+)/g)].map((m) => Number(m[1])))].filter((n) => allPhases().some((p) => p.items.some((i) => i.number === n)));
        await post('notes', {body, itemNumbers});
        toast('Added. Chris gets an email.');
        await load();
      } else if (form.dataset.form === 'referral') {
        await post('referral', {name: f.name, contact: f.contact});
        referral = 'sent';
        render();
      } else if (form.dataset.form === 'feedback') {
        await post('feedback', {body: f.body});
        feedback = 'sent';
        render();
      }
    } catch (err: any) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  load().catch(() => (root.innerHTML = '<div class="room-deadend">Couldn’t load the room. Refresh to try again.</div>'));
}
