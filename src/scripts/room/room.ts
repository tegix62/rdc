/*
  DRAWS A CLIENT ROOM from /for/<slug>/room.json (src/lib/rooms/view.ts says
  exactly what that holds; nothing private is in it).

  Order, from the spec ("The client's view"): company and Chris's note, the
  phase being looked at (current first), scope, the notes ledger, the
  moodboard, earlier phases, final files, the review/referral ask.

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

const DISCLAIMER = 'Internal deliverable. Property of Rumeau Design Co. For internal process review only; not a final deliverable.';
const KIND_LABEL = {note: 'Note', decision: 'Decision', change_request: 'Change request'} as const;
const SOURCE_LABEL: Record<string, string> = {page: 'on page', text: 'from text', email: 'from email', call: 'from call'};

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!);
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '');
const isImage = (i: Item) => i.kind === 'sketch' || i.kind === 'image';

/* A Loom share link becomes its embed; anything else is linked, not framed. */
function loomEmbed(url: string | null): string | null {
  const m = url?.match(/^https:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([a-f0-9]{16,})/i);
  return m ? `https://www.loom.com/embed/${m[1]}` : null;
}

export function startRoom(root: HTMLElement, opts: {base?: string} = {}) {
  // The room's own address; the demo (demo/rooms) passes it, the site reads it from the URL.
  const base = (opts.base ?? location.pathname).replace(/\/+$/, '');
  const sanity = {project: root.dataset.sanityProject!, dataset: root.dataset.sanityDataset!};
  let data: RoomV | null = null;
  let viewing = ''; // phase name being looked at
  const open = new Set<string>(); // earlier phases expanded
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

  function tiles(items: {number: number; src: string}[], opts: {mood?: boolean; anchors?: boolean} = {}) {
    return `<div class="room-tiles${opts.anchors ? ' room-anchors' : ''}">${items
      .map((i) => {
        const picked = !opts.mood && picks.has(i.number);
        const label = `${opts.mood ? 'Moodboard' : 'Sketch'} ${i.number}`;
        return `<button class="room-tile${picked ? ' picked' : ''}" data-${opts.mood ? 'mood' : 'item'}="${i.number}" aria-label="${label}${picked ? ', picked' : ''}"><img src="${esc(i.src)}" alt="" loading="lazy" decoding="async"><span class="room-num">${i.number}</span>${picked ? '<span class="room-tag">Picked</span>' : ''}</button>`;
      })
      .join('')}</div>`;
  }

  function phaseBody(p: PhaseV) {
    const imgs = p.items.filter(isImage) as (Item & {src: string})[];
    let h = '';
    for (const l of p.items.filter((i) => i.kind === 'loom')) {
      const e = loomEmbed(l.src);
      h += e
        ? `<div class="room-loom"><iframe src="${esc(e)}" title="Loom video: ${esc(l.caption || p.name)}" allow="fullscreen" allowfullscreen loading="lazy"></iframe></div>`
        : `<p><a href="${esc(l.src)}" target="_blank" rel="noopener">Watch the video${l.caption ? ': ' + esc(l.caption) : ''}</a></p>`;
    }
    h += imgs.length ? tiles(imgs) : p.items.some((i) => i.kind === 'loom' || i.kind === 'text' || i.kind === 'portfolio') ? '' : '<div class="room-empty">Nothing here yet.</div>';
    if (imgs.length) h += `<p class="room-disc">${DISCLAIMER} Tap a sketch to see it larger${data?.canWrite ? ' and pick it' : ''}.</p>`;
    for (const t of p.items.filter((i) => i.kind === 'text')) h += `<div class="room-textitem"><b>${t.number}</b>${esc(t.caption)}</div>`;
    for (const t of p.items.filter((i) => i.kind === 'portfolio'))
      h += `<p class="room-textitem"><b>${t.number}</b><a href="${esc(t.src)}" target="_blank" rel="noopener">${esc(t.caption || t.src)}</a></p>`;
    return h;
  }

  function noteRow(n: NoteV) {
    const nums = n.itemNumbers.map((x) => `<button data-jump="${x}">#${x}</button>`).join(' ');
    let state: string;
    if (n.status === 'confirmed') state = `<span class="room-state ok">Confirmed by ${esc(n.confirmedBy)} · ${day(n.confirmedAt)}</span>`;
    else if (n.kind !== 'note' && !n.supersededBy)
      state = data?.canWrite
        ? armed === n.id
          ? `<span class="room-state"><button class="room-btn room-btn--sm" data-confirm-yes="${n.id}">Yes, lock it in</button> <button class="room-btn room-btn--sm room-btn--outline" data-confirm-no>Cancel</button><span class="room-meta">Saved with your name and today’s date.</span></span>`
          : `<span class="room-state"><button class="room-btn room-btn--sm" data-confirm="${n.id}">Confirm</button></span>`
        : '<span class="room-state">Not confirmed</span>';
    else state = `<span class="room-state">${n.status === 'addressed' ? 'Addressed' : n.supersededBy ? '' : 'Open'}</span>`;
    const meta = [n.author, SOURCE_LABEL[n.source] || n.source, day(n.createdAt)].join(' · ') + (n.supersededBy ? ' · replaced by a newer version' : '') + (n.supersedes ? ' · new version' : '') + (n.scopeNote ? ` · ${n.scopeNote}` : '');
    return `<div class="room-note${n.supersededBy ? ' old' : ''}"><span class="room-kind">${KIND_LABEL[n.kind] || n.kind}</span><div><p>${esc(n.body)}</p><span class="room-meta">${esc(meta)}${nums ? ' · ' + nums : ''}</span></div>${state}</div>`;
  }

  function filesList(files: Item[]) {
    return `<div class="room-files">${files
      .map((f) => `<a href="${esc(f.src)}" download><span>${esc(f.caption || `File ${f.number}`)}</span><span>Download</span></a>`)
      .join('')}${files.length > 1 ? `<a href="${base}/files.zip" download><span><strong>Download everything (.zip)</strong></span><span>${files.length} files</span></a>` : ''}</div><p class="room-disc">Full-resolution originals. These are yours.</p>`;
  }

  function render() {
    if (!data) return;
    const d = data;
    if (d.status === 'off') {
      root.innerHTML = '<div class="room-deadend">This room is closed.</div>';
      return;
    }
    const closed = d.status === 'closed';
    const pitch = d.status === 'pitch';
    const phases = allPhases();
    const intro = d.intro || (pitch ? '' : closed ? 'That’s a wrap. Your final files are below, and the rounds we went through stay here for reference.' : '');

    const phaseList = pitch
      ? ''
      : `<ul class="room-phases" aria-label="Phases">${[
          ...phases.map((p) => {
            const st = p.status === 'current' ? 'current' : 'done';
            return `<li class="${st}${p.name === viewing ? ' viewing' : ''}"><button data-phase="${esc(p.name)}" aria-current="${p.name === viewing}"><span>${esc(p.name)}</span><span>${st === 'current' && !closed ? 'Now' : 'Done'}</span></button></li>`;
          }),
          ...(d.upcomingPhases || []).map((n) => `<li class="upcoming"><button disabled><span>${esc(n)}</span><span></span></button></li>`),
        ].join('')}</ul>`;

    let h = `<section class="room-band"><div class="room-wrap"><div><h1>${esc(d.company)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}<div class="room-who">From Chris${d.you ? ` · for ${esc(d.you)}` : ''}</div></div>${phaseList}</div></section>`;

    if (pitch) {
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label">Selected for you</p>`;
      if (!d.pitchRefs?.length) h += '<div class="room-empty">More soon.</div>';
      else if (!pitchCards) h += '<div class="room-empty">Loading…</div>';
      else
        h += `<div class="room-pitch">${pitchCards
          .map((c) => `<a class="room-card" href="/work/${esc(c.slug)}"><div class="ph">${c.img ? `<img src="${esc(c.img)}?w=720&auto=format" alt="" loading="lazy">` : ''}</div><b>${esc(c.title)}</b>${c.year ? `<small>${esc(c.year)}</small>` : ''}</a>`)
          .join('')}</div>`;
      h += `</div></section><div class="room-ask room-wrap room-end"><a class="room-btn" href="/contact">Let’s work</a></div>`;
      root.innerHTML = h;
      return;
    }

    const v = phases.find((p) => p.name === viewing);
    if (v) {
      const isCur = v.status === 'current';
      const count = v.items.filter(isImage).length;
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label"><span>${esc(v.name)}${isCur && !closed ? ' — current' : ''}</span><em>${count} item${count === 1 ? '' : 's'}${isCur ? '' : ' · earlier phase'}</em></p>${phaseBody(v)}</div></section>`;
    } else {
      h += `<section class="room-sec"><div class="room-wrap"><div class="room-empty">Nothing to look at yet. Chris will text you when the first round is up.</div></div></section>`;
    }

    if (d.files?.length) h += `<section class="room-sec"><div class="room-wrap"><p class="room-label">Final files</p>${filesList(d.files)}</div></section>`;

    const sc = d.scope;
    if (sc && (sc.deliverables || sc.revisions || sc.processLine)) {
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label">Scope</p><dl class="room-scope">${sc.deliverables ? `<dt>Final deliverables</dt><dd>${esc(sc.deliverables)}</dd>` : ''}${sc.revisions ? `<dt>Revisions included</dt><dd>${esc(sc.revisions)}</dd>` : ''}${sc.processLine ? `<dt>Process vs. final</dt><dd>${esc(sc.processLine)}</dd>` : ''}</dl></div></section>`;
    }

    const notes = d.notes || [];
    const confirmed = notes.filter((n) => n.status === 'confirmed' && !n.supersededBy).length;
    h += `<section class="room-sec"><div class="room-wrap"><p class="room-label"><span>Notes</span><em>${confirmed} confirmed decision${confirmed === 1 ? '' : 's'}</em></p><div class="room-ledger">${notes.map(noteRow).join('') || '<div class="room-empty" style="border-top:0">No notes yet.</div>'}</div>${
      d.canWrite
        ? `<form class="room-compose" data-form="note"><label for="room-note-in" class="sr-only" hidden>Add a note</label><textarea id="room-note-in" name="body" maxlength="4000" placeholder="Add a note. Mention sketches like #4 and they link up."></textarea><button class="room-btn room-btn--outline" type="submit">Add</button></form>`
        : ''
    }</div></section>`;

    const board = d.board;
    if (board && board.blocks.length) {
      const anchors = board.blocks.filter((b) => b.anchor);
      const rest = board.blocks.filter((b) => !b.anchor);
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label"><span>Moodboard</span><em>from Are.na · numbered separately</em></p>${anchors.length ? tiles(anchors, {mood: true, anchors: true}) : ''}${tiles(rest, {mood: true})}</div></section>`;
    } else if (board?.embed && board.channelUrl) {
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label">Moodboard</p><p><a href="${esc(board.channelUrl)}" target="_blank" rel="noopener">Open the moodboard on Are.na</a></p></div></section>`;
    }

    const earlier = phases.filter((p) => p.name !== viewing).reverse();
    if (earlier.length) {
      h += `<section class="room-sec"><div class="room-wrap"><p class="room-label">${closed ? 'The rounds' : 'Other phases'}</p><div class="room-earlier">${earlier
        .map((p) => {
          const isOpen = open.has(p.name);
          const n = p.items.filter(isImage).length;
          return `<button data-toggle="${esc(p.name)}" aria-expanded="${isOpen}"><span>${esc(p.name)}</span><span>${n} item${n === 1 ? '' : 's'} ${isOpen ? '−' : '+'}</span></button>${isOpen ? phaseBody(p) : ''}`;
        })
        .join('')}</div></div></section>`;
    }

    if (d.ask) {
      h += `<div class="room-ask room-wrap"><a class="room-btn" href="${esc(d.ask.reviewUrl)}" target="_blank" rel="noopener">Leave a Google review</a><button class="room-btn room-btn--outline" data-open="referral">Refer someone</button><button class="room-btn room-btn--outline" data-open="feedback">Anything to tell me?</button></div>`;
      if (referral === 'sent') h += '<p class="room-thanks">Thank you. Chris will reach out to them personally.</p>';
      else if (referral === 'open')
        h += `<form class="room-form room-wrap" data-form="referral"><input name="name" maxlength="200" placeholder="Their name" required><input name="contact" maxlength="300" placeholder="How to reach them (email, phone, Instagram)" required><button class="room-btn" type="submit">Send referral</button></form>`;
      if (feedback === 'sent') h += '<p class="room-thanks">Thanks. Only Chris sees this.</p>';
      else if (feedback === 'open')
        h += `<form class="room-form room-wrap" data-form="feedback"><textarea name="body" maxlength="4000" placeholder="Anything you’d tell me privately. Only Chris sees this." required></textarea><button class="room-btn" type="submit">Send</button></form>`;
    }
    h += '<div class="room-end"></div>';
    root.innerHTML = h;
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
    el.innerHTML = `<header><b>${n}</b><span>${kind === 'item' ? 'Sketch' : 'Moodboard'} · ${at + 1} of ${list.length}</span>${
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
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!t) return;
    const ds = t.dataset;
    if (ds.phase) {
      viewing = ds.phase;
      open.clear();
      render();
      root.querySelector('.room-sec')?.scrollIntoView({block: 'start', behavior: 'smooth'});
    } else if (ds.item) lightbox('item', Number(ds.item));
    else if (ds.mood) lightbox('mood', Number(ds.mood));
    else if (ds.toggle) {
      open.has(ds.toggle) ? open.delete(ds.toggle) : open.add(ds.toggle);
      render();
    } else if (ds.jump) {
      const n = Number(ds.jump);
      const p = allPhases().find((x) => x.items.some((i) => i.number === n));
      if (!p) return toast(`#${n} isn’t visible yet`);
      if (p.name !== viewing) open.add(p.name);
      render();
      const el = root.querySelector(`[data-item="${n}"]`);
      el?.scrollIntoView({block: 'center', behavior: 'smooth'});
      el?.classList.add('flash');
      setTimeout(() => el?.classList.remove('flash'), 1400);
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
        const itemNumbers = [...new Set([...body.matchAll(/#(\d+)/g)].map((m) => Number(m[1])))];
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
