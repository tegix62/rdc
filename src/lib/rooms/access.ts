/*
  WHO GETS INTO /for/<slug>.

  No password: each invited person has a personal link carrying a token
  (?k=). Opening it once trades the token for a cookie scoped to that room's
  path and strips it from the address bar. Every request re-checks the
  cookie against the database, so revoking someone takes effect on their
  very next click.

  Anything that isn't a valid, unrevoked person of THIS room gets the same
  'denied', whether the room exists or not, so a guessed slug reveals nothing.
*/
import {getPersonByHash, getRoomBySlug, type D1Like, type Person, type Room, type RoomStatus} from './store.ts';
import {hashToken} from './tokens.ts';

export type Visit =
  | {kind: 'enter'; redirect: string; setCookie: string}
  | {kind: 'ok'; room: Room; person: Person}
  | {kind: 'off'}
  | {kind: 'denied'};

export const COOKIE_MAX_AGE = 15552000; // 180 days
export const cookieName = (slug: string) => `room_${slug}`;

export function effectiveStatus(room: {status: RoomStatus; expires_at?: string | null}, now: string): RoomStatus {
  if (room.expires_at && room.expires_at <= now) return 'off';
  return room.status;
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export async function resolveVisitor(request: Request, db: D1Like, slug: string, now: string): Promise<Visit> {
  const room = await getRoomBySlug(db, slug);
  if (!room || room.deck) return {kind: 'denied'};
  const fromQuery = new URL(request.url).searchParams.get('k');
  const token = fromQuery || readCookie(request, cookieName(slug));
  if (!token || token.length > 200) return {kind: 'denied'};
  const person = await getPersonByHash(db, await hashToken(token));
  if (!person || person.room_id !== room.id || person.revoked) return {kind: 'denied'};
  if (effectiveStatus(room, now) === 'off') return {kind: 'off'};
  if (fromQuery) {
    return {
      kind: 'enter',
      redirect: `/for/${slug}`,
      setCookie: `${cookieName(slug)}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/for/${slug}; Max-Age=${COOKIE_MAX_AGE}`,
    };
  }
  return {kind: 'ok', room, person};
}
