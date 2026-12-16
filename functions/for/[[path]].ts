/*
  /for/<slug>/* - client rooms. All logic is in src/lib/rooms/clientRoutes.ts
  (tested by scripts/test-rooms-client.mjs); this only wires Cloudflare's
  bindings in. Needs DB (D1, already bound) and ROOMS_BUCKET (private R2,
  see docs/rooms-setup.md).
*/
import {handleClient} from '../../src/lib/rooms/clientRoutes.ts';

interface Env {
  ASSETS: {fetch: (r: Request | string) => Promise<Response>};
  DB: any;
  ROOMS_BUCKET: any;
  RESEND_API_KEY?: string;
  CONTACT_NOTIFY_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  ARENA_TOKEN?: string;
  ROOMS_MAX_ZIP_BYTES?: string;
  ROOMS_LINK_SECRET?: string;
}

export const onRequest = ({request, env, waitUntil}: {request: Request; env: Env; waitUntil: (p: Promise<unknown>) => void}) =>
  handleClient(request, {
    db: env.DB,
    bucket: env.ROOMS_BUCKET,
    fetch: (u: any, i?: any) => fetch(u, i),
    env,
    now: new Date().toISOString(),
    waitUntil,
    // The empty room page from the static build (src/pages/room-shell.astro).
    shell: async () => {
      const r = await env.ASSETS.fetch(new Request(new URL('/room-shell/', request.url)));
      return r.ok ? r.text() : null;
    },
  });
