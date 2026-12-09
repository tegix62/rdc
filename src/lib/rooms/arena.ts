/*
  THE ROOM'S MOODBOARD, READ FROM ARE.NA.

  Chris builds boards on Are.na (usually private channels) and keeps doing
  so; the room shows them with numbers that never move. A block's number is
  given the first time the site sees it, in the order blocks were added to
  the channel; a block removed from the channel is retired and its number
  is never handed out again.

  The table doubles as the rainy-day copy: a failed read changes nothing,
  so the room keeps showing the last good board. Images are copied into the
  private ROOMS_BUCKET, because a private channel's images can't be
  hotlinked to a client.

  API: https://api.are.na/v2 (channels/:slug and channels/:slug/contents).
  Verified against the v2 shape in use as of late 2026 (contents[] with
  id, class, title, connected_at, image.display.url, source.url; channel
  status 'public' | 'closed' | 'private'). If Are.na retires v2, update
  API and the field names here.
*/
import type {D1Like, Room} from './store.ts';

const API = 'https://api.are.na/v2';
const REFRESH_MS = 10 * 60 * 1000;
const PER = 100;
/*
  New images copied per run. One Worker request may make 50 outside fetches on
  the free plan (1,000 paid); a run spends ~5 reading the channel and one per
  image. A board of 300 copies over 15 runs: Refresh in the Studio repeats
  until done, and each client visit carries on an unfinished copy.
*/
export const COPY_PER_RUN = 20;
const FETCH_AT_ONCE = 6;

export interface BucketLike {
  put(key: string, value: any, opts?: {httpMetadata?: {contentType?: string}}): Promise<unknown>;
  get(key: string): Promise<{body: ReadableStream; httpMetadata?: {contentType?: string}} | null>;
  delete?(key: string): Promise<unknown>;
  head?(key: string): Promise<{size: number} | null>;
}

export interface BoardBlock {
  block_id: string;
  number: number;
  title: string | null;
  image_key: string | null;
  source_url: string | null;
  anchor: number;
}

export function channelSlug(url: string | null | undefined): string | null {
  if (!url) return null;
  const s = url.trim();
  if (/^[a-z0-9-]+$/i.test(s)) return s;
  const m = s.match(/^https?:\/\/(?:www\.)?are\.na\/[^/]+\/([a-z0-9-]+)\/?(?:[?#].*)?$/i);
  return m ? m[1] : null;
}

export async function syncArena(
  deps: {db: D1Like; bucket: BucketLike; fetch: typeof fetch; token: string; now: string},
  room: Room,
  stats: {left?: number} = {},
): Promise<'synced' | 'partial' | 'failed' | 'skipped'> {
  const {db, bucket, now} = deps;
  const slug = channelSlug(room.arena_channel);
  if (!slug) return 'failed';
  if (room.arena_refreshed_at && Date.parse(now) - Date.parse(room.arena_refreshed_at) < REFRESH_MS) return 'skipped';
  const headers = {Authorization: `Bearer ${deps.token}`};
  let channel: any;
  const contents: any[] = [];
  try {
    const ch = await deps.fetch(`${API}/channels/${slug}`, {headers});
    if (!ch.ok) return 'failed';
    channel = await ch.json();
    for (let page = 1; page <= 50; page++) {
      const r = await deps.fetch(`${API}/channels/${slug}/contents?per=${PER}&page=${page}`, {headers});
      if (!r.ok) return 'failed';
      const batch = ((await r.json()) as any).contents;
      if (!Array.isArray(batch)) return 'failed';
      contents.push(...batch);
      if (batch.length < PER) break;
    }
  } catch {
    return 'failed';
  }

  const images = contents
    .filter((b) => b && b.class === 'Image' && b.image?.display?.url)
    .sort((a, b) => String(a.connected_at).localeCompare(String(b.connected_at)) || Number(a.id) - Number(b.id));
  const known = new Map(
    (await db.prepare('SELECT block_id, retired FROM room_arena_blocks WHERE room_id = ?').bind(room.id).all<any>()).results.map((r) => [r.block_id, r]),
  );
  // A board that had blocks and now reads as empty is far more likely an API
  // change, lost access or a bad response than Chris emptying the channel.
  // Keep the last good copy rather than retire everything (and lose anchors).
  if (!images.length && [...known.values()].some((r: any) => !r.retired)) return 'failed';
  const present = new Set(images.map((b) => String(b.id)));

  // Pick what to copy this run (oldest first), fetch a few at a time, then
  // number the ones that arrived in the order they were added to the channel.
  const fresh: any[] = [];
  let left = 0;
  for (const b of images) {
    const id = String(b.id);
    if (known.has(id)) {
      if (known.get(id).retired) await db.prepare('UPDATE room_arena_blocks SET retired = 0 WHERE room_id = ? AND block_id = ?').bind(room.id, id).run();
      continue;
    }
    // stop before the request runs out of fetches; numbers still go in the order blocks were added
    if (fresh.length >= COPY_PER_RUN) { left++; continue; }
    fresh.push(b);
  }
  const copy = async (b: any): Promise<boolean> => {
    const key = `arena/${room.id}/${b.id}`;
    try {
      const img = await deps.fetch(b.image.display.url);
      if (!img.ok) return false;
      await bucket.put(key, new Uint8Array(await img.arrayBuffer()), {httpMetadata: {contentType: img.headers.get('content-type') || 'image/jpeg'}});
      return true;
    } catch {
      return false; // picked up on the next sync
    }
  };
  const ok: boolean[] = [];
  for (let i = 0; i < fresh.length; i += FETCH_AT_ONCE) ok.push(...(await Promise.all(fresh.slice(i, i + FETCH_AT_ONCE).map(copy))));
  for (let i = 0; i < fresh.length; i++) {
    if (!ok[i]) continue;
    const b = fresh[i];
    const id = String(b.id);
    await db.batch([
      db
        .prepare(
          `INSERT INTO room_arena_blocks (room_id, block_id, number, title, image_key, source_url, first_seen_at)
           VALUES (?, ?, (SELECT arena_next_number FROM rooms WHERE id = ?), ?, ?, ?, ?)`,
        )
        .bind(room.id, id, room.id, b.title || null, `arena/${room.id}/${id}`, b.source?.url || null, now),
      db.prepare('UPDATE rooms SET arena_next_number = arena_next_number + 1 WHERE id = ?').bind(room.id),
    ]);
  }
  for (const id of known.keys()) {
    if (!present.has(id)) await db.prepare('UPDATE room_arena_blocks SET retired = 1, anchor = 0 WHERE room_id = ? AND block_id = ?').bind(room.id, id).run();
  }
  stats.left = left;
  // an unfinished copy leaves refreshed_at alone, so the next Refresh or client visit carries on at once
  await db
    .prepare(`UPDATE rooms SET arena_public = ?${left ? '' : ', arena_refreshed_at = ?'} WHERE id = ?`)
    .bind(...(left ? [channel?.status === 'public' ? 1 : 0, room.id] : [channel?.status === 'public' ? 1 : 0, now, room.id]))
    .run();
  return left ? 'partial' : 'synced';
}

export const listBoard = async (db: D1Like, roomId: number): Promise<BoardBlock[]> =>
  (await db
    .prepare(
      `SELECT block_id, number, title, image_key, source_url, anchor FROM room_arena_blocks
       WHERE room_id = ? AND retired = 0 ORDER BY anchor DESC, number`,
    )
    .bind(roomId)
    .all<BoardBlock>()).results;

export async function setAnchors(db: D1Like, roomId: number, blockIds: string[]): Promise<void> {
  if (blockIds.length > 3) throw new Error('at most 3 anchors');
  await db.batch([
    db.prepare('UPDATE room_arena_blocks SET anchor = 0 WHERE room_id = ?').bind(roomId),
    ...blockIds.map((id) => db.prepare('UPDATE room_arena_blocks SET anchor = 1 WHERE room_id = ? AND block_id = ? AND retired = 0').bind(roomId, String(id))),
  ]);
}
