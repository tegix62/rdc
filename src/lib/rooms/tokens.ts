/*
  Personal-link tokens for client rooms. A token is the key: whoever holds
  the link gets in, so it is long and random, and only its SHA-256 is stored
  (a leaked database row does not open a room).
*/
const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A link that can be shown again: HMAC(secret, person + version). Only its SHA-256 is stored, as with random
 * tokens, so a leaked database row still opens nothing. Raising the version makes a new link and retires the old.
 */
export async function derivedToken(secret: string, personId: number, version: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`rooms-link:${personId}:${version}`))));
}
