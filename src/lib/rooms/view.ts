/*
  WHAT A CLIENT'S BROWSER IS ALLOWED TO KNOW ABOUT A ROOM.

  The JSON stage 2's page renders from. Built from whitelisted fields only:
  no R2 keys, no tokens, no one's email address. What appears depends on the
  room's status (spec: "After the job"): a closed room keeps the files, the
  watermarked phases and a read-only ledger, and loses Looms, the moodboard
  and on-page input.
*/
import type {BoardBlock} from './arena.ts';
import {pictureLabel} from './numbers.ts';
import {mergeLabels, parseDeck, parseLayout} from './deckData.ts';
import {parseBlocks} from './deck/blocks.ts';
import {buildTimeline} from './timeline.ts';
import type {Item, Note, Phase, Room, RoomStatus, Update} from './store.ts';

export interface RoomData {
  room: Room;
  phases: Phase[];
  items: Item[];
  notes: Note[];
  board: BoardBlock[];
  picks: number[];
  people: {id: number; name: string}[];
  /** Published updates only (clientRoutes.loadData), oldest first. */
  updates: Update[];
  template: {labels_json: string} | null;
  /** The one Google review link set in Settings; a room's own review_url wins. */
  reviewDefault?: string | null;
  /** The pay link every room without its own uses (Settings). */
  payDefault?: string | null;
  /** the day Chris marked this room paid */
  paidAt?: string | null;
  /** The viewing person's own contract link; absent for the preview and for anyone without one. */
  viewerContractUrl?: string | null;
  /** When Chris marked the viewing person's contract signed (ISO); absent for the preview. */
  viewerContractSignedAt?: string | null;
}

/** "Dec 17": the day Chris marked it signed. */
const signedLabel = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) : null;
};
const webLink = (u: string | null | undefined) => (u && /^https?:\/\/[^\s]+$/i.test(u) ? u : null);

export function roomView(data: RoomData, status: RoomStatus, today: string = new Date().toISOString().slice(0, 10)) {
  const {room} = data;
  const base = `/for/${room.slug}`;
  // "pitch" is retired (spec 2026-12-09): a room before signing is a room with an early update.
  // A deck has no client to close it to: it always draws as it stands.
  if (status === 'pitch' || room.deck) status = 'active';
  const pitch = {status, company: room.company, intro: room.intro ?? null, ...(room.deck ? {isDeck: true} : {})};
  if (status === 'off') return pitch;

  const closed = status === 'closed';
  const sent = data.updates.length > 0;
  const nameOf = (id: number | null) => (id == null ? 'Chris' : data.people.find((p) => p.id === id)?.name ?? 'Client');
  const itemOut = (i: Item) => ({
    number: i.number,
    kind: i.kind,
    caption: i.caption ?? null,
    src: i.kind === 'loom' ? webLink(i.url) : i.kind === 'text' ? null : `${base}/files/${i.number}`,
    width: i.width ?? null,
    height: i.height ?? null,
  });
  const shown = data.items; // already filtered by visibleItems (clientRoutes.ts)
  const phaseOut = (p: Phase) => ({
    name: p.name,
    status: p.status,
    startedAt: p.started_at ?? null,
    items: shown.filter((i) => i.phase_id === p.id && i.kind !== 'file').map(itemOut),
  });
  const current = data.phases.find((p) => p.status === 'current') ?? null;
  const earlier = data.phases.filter((p) => p.status === 'done').reverse();

  /*
    ROOM DECKS: one entry per published update, with only what the deck
    draws (spec 2026-12-08, sections 2-4). Notes and items arrive already
    filtered for this viewer (drafts removed by loadData).
  */
  const live = (n: Note) => !n.supersededBy;
  // This update's own mood board, in Chris's order (spec 2026-12-09): Are.na pieces and dropped pictures.
  // A closed room shows none (Chris, 28 Dec).
  const boardOut = (u: Update) => {
    if (closed) return [];
    let picks: {a?: number; i?: number; big?: boolean}[] = [];
    try { picks = JSON.parse((u as any).board_json || '[]'); } catch { /* unreadable: no board */ }
    const out: {label: string; number: number; src: string; ratio: number; big: boolean}[] = [];
    for (const e of picks) {
      if (e.a != null && data.board.some((b) => b.number === e.a)) out.push({label: `M${e.a}`, number: e.a, src: `${base}/arena/${e.a}`, ratio: 1, big: !!e.big});
      const it = e.i != null ? shown.find((x) => x.number === e.i && x.kind === 'image') : undefined;
      if (it) out.push({label: pictureLabel(it.number), number: it.number, src: `${base}/files/${it.number}`, ratio: it.width && it.height ? it.width / it.height : 1, big: !!e.big});
    }
    return out;
  };
  const updateOut = (u: Update) => {
    const mine = data.notes.filter((n) => n.update_id === u.id && live(n));
    const loom = u.loom_item_id == null ? null : shown.find((i) => i.id === u.loom_item_id && i.kind === 'loom');
    const quote = u.quote_note_id == null ? null : data.notes.find((n) => n.id === u.quote_note_id);
    return {
      number: u.number,
      phase: data.phases.find((p) => p.id === u.phase_id)?.name ?? '',
      dateLabel: u.date_label ?? null,
      words: (u.words ?? '').split(/\n\s*\n/).map((w: string) => w.trim()).filter(Boolean),
      next: u.next ?? null,
      loom: loom && webLink(loom.url) ? {src: webLink(loom.url) as string, caption: loom.caption ?? null} : null,
      quote: quote ? {body: quote.body, author: nameOf(quote.author_person_id)} : null,
      setSource: u.set_source,
      settings: parseDeck(room.deck_json, u.settings_json),
      layout: parseLayout(u.layout_json),
      blocks: parseBlocks(u.blocks_json),
      items: shown.filter((i) => i.update_id === u.id && i.kind !== 'loom' && i.kind !== 'file').map(itemOut),
      board: boardOut(u),
      questions: mine
        .filter((n) => n.kind === 'decision' && n.is_question)
        .map((n) => ({
          id: n.id,
          body: n.body,
          answer: n.answer ?? null,
          answeredBy: n.answered_by_person_id ? nameOf(n.answered_by_person_id) : null,
          answeredAt: n.answered_at ?? null,
          locked: closed || n.status !== 'open',
        })),
      agreed: mine
        .filter((n) => n.kind === 'decision' && !n.is_question && n.status === 'confirmed')
        .map((n) => ({id: n.id, body: n.body, confirmedBy: n.confirmed_by_person_id ? nameOf(n.confirmed_by_person_id) : null, confirmedAt: n.confirmed_at ?? null})),
      asked: mine.filter((n) => n.kind === 'change_request').map((n) => ({id: n.id, body: n.body, scopeNote: n.scope_note ?? null})),
    };
  };

  return {
    ...pitch,
    currentPhase: current ? phaseOut(current) : null,
    earlierPhases: earlier.map(phaseOut),
    upcomingPhases: data.phases.filter((p) => p.status === 'upcoming').map((p) => p.name),
    // Every phase in job order, for the deck's strip, progress and menu.
    phases: data.phases.map((p) => ({name: p.name, status: p.status})),
    files: data.items.filter((i) => i.kind === 'file').map(itemOut),
    // The deck reaches a client only through a sent update, so scope, weeks and links wait for the first one.
    scope: sent ? {deliverables: room.scope_deliverables ?? null, revisions: room.scope_revisions ?? null, processLine: room.scope_process_line ?? null} : {deliverables: null, revisions: null, processLine: null},
    timeline: sent ? buildTimeline({start: room.project_start ?? null, today, phases: data.phases as any}) : null,
    links: sent ? {pay: webLink(room.pay_url || data.payDefault), contract: webLink(data.viewerContractUrl), contractSigned: signedLabel(data.viewerContractSignedAt), paid: signedLabel(data.paidAt)} : {pay: null, contract: null, contractSigned: null, paid: null},
    notes: data.notes.map((n) => ({
      id: n.id,
      kind: n.kind,
      status: n.status,
      body: n.body,
      author: nameOf(n.author_person_id),
      source: n.source,
      itemNumbers: n.itemNumbers,
      scopeNote: n.scope_note ?? null,
      confirmedBy: n.confirmed_by_person_id ? nameOf(n.confirmed_by_person_id) : null,
      confirmedAt: n.confirmed_at ?? null,
      supersedes: n.supersedes_id ?? null,
      supersededBy: n.supersededBy,
      createdAt: n.created_at,
    })),
    board: closed
      ? undefined
      : {
          blocks: data.board.map((b) => ({number: b.number, title: b.title, anchor: !!b.anchor, src: `${base}/arena/${b.number}`})),
          channelUrl: webLink(room.arena_channel),
          embed: !!room.arena_public,
        },
    picks: data.picks,
    labels: mergeLabels(data.template?.labels_json, room.labels_json),
    deck: parseDeck(room.deck_json),
    updates: data.updates.map((u) => updateOut(u)),
    ask: room.ask_visible && webLink(room.review_url || data.reviewDefault) ? {reviewUrl: webLink(room.review_url || data.reviewDefault) as string} : null,
    canWrite: !closed,
  };
}
