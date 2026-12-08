/*
  /api/rooms-admin/* - what the Studio Rooms tool calls. Logic in
  src/lib/rooms/adminRoutes.ts (tested by scripts/test-rooms-admin.mjs).
  Must sit behind Cloudflare Access; see docs/rooms-setup.md.
*/
import {handleAdmin} from '../../../src/lib/rooms/adminRoutes.ts';

export const onRequest = ({request, env}: {request: Request; env: any}) =>
  handleAdmin(request, {
    db: env.DB,
    bucket: env.ROOMS_BUCKET,
    fetch: (u: any, i?: any) => fetch(u, i),
    env,
    now: new Date().toISOString(),
  });
