/*
  CHRIS'S IDENTITY ON THE ADMIN ENDPOINTS, FROM CLOUDFLARE ACCESS.

  Not a shared secret: the video upload's UPLOAD_TOKEN is bundled into the
  public Studio JavaScript, so anyone can read it. Here Cloudflare Access
  sits in front of /api/rooms-admin/* and only lets Chris's login through;
  it attaches a signed JWT (Cf-Access-Jwt-Assertion) which this verifies
  against the team's public keys, so a request that somehow skipped Access
  still gets nothing.
*/
type Jwk = JsonWebKey & {kid?: string};
let certs: {keys: Jwk[]; at: number; domain: string} | null = null;
const CERT_TTL = 60 * 60 * 1000;

const b64uBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64uJson = (s: string) => JSON.parse(new TextDecoder().decode(b64uBytes(s)));

async function keysFor(domain: string, f: typeof fetch, nowMs: number, force: boolean): Promise<Jwk[]> {
  if (!force && certs && certs.domain === domain && nowMs - certs.at < CERT_TTL) return certs.keys;
  const r = await f(`https://${domain}/cdn-cgi/access/certs`);
  if (!r.ok) return certs && certs.domain === domain ? certs.keys : []; // only this team's own keys, never another's
  const body: any = await r.json();
  certs = {keys: body.keys || [], at: nowMs, domain};
  return certs.keys;
}

/** Why a request was or was not let through: the identity, or the one check that failed (safe to show: it names a setting, never a value). */
export async function checkAccess(
  request: Request,
  deps: {fetch: typeof fetch; teamDomain?: string; aud?: string; now: number},
): Promise<{email: string} | {why: string}> {
  if (!deps.teamDomain) return {why: 'ACCESS_TEAM_DOMAIN-not-set'};
  if (!deps.aud) return {why: 'ACCESS_AUD-not-set'};
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return {why: 'no-token'};
  const parts = token.split('.');
  if (parts.length !== 3) return {why: 'unreadable-token'};
  try {
    const header = b64uJson(parts[0]);
    const claims = b64uJson(parts[1]);
    if (header.alg !== 'RS256') return {why: 'unreadable-token'};
    let keys = await keysFor(deps.teamDomain, deps.fetch, deps.now, false);
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await keysFor(deps.teamDomain, deps.fetch, deps.now, true); // keys rotate
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) return {why: keys.length ? 'unknown-key' : 'team-keys-unreachable'};
    const key = await crypto.subtle.importKey('jwk', {kty: jwk.kty, n: jwk.n, e: jwk.e}, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64uBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return {why: 'bad-signature'};
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(deps.aud)) return {why: 'wrong-audience'};
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= deps.now) return {why: 'expired'};
    if (typeof claims.email !== 'string') return {why: 'no-email'};
    return {email: claims.email};
  } catch {
    return {why: 'unreadable-token'};
  }
}

export async function verifyAccess(
  request: Request,
  deps: {fetch: typeof fetch; teamDomain?: string; aud?: string; now: number},
): Promise<{email: string} | null> {
  const r = await checkAccess(request, deps);
  return 'email' in r ? r : null;
}
