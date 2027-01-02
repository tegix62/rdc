/*
  THE ADMIN SIDE OF ROOMS: WHAT STAGE 2'S STUDIO TOOL CALLS.

  Every route requires a verified Cloudflare Access identity (adminAuth.ts).
  Each is a thin call into store.ts / arena.ts; rules live there. Responses
  carry no R2 keys except where Chris asks for an original by item id.
  CORS is open only to the hosted Studio and local Studio, with
  credentials, because Access's own cookie has to ride along.
*/
import {checkAccess} from './adminAuth.ts';
import {setAnchors, syncArena, listBoard, type BucketLike} from './arena.ts';
import * as S from './store.ts';
import {dueStatus} from './cadence.ts';
import {previewData} from './clientRoutes.ts';
import {roomView} from './view.ts';

const NO_CLIENT = 'A deck has no client: nothing to share or send.';

export interface AdminDeps {
  db: S.D1Like;
  bucket: BucketLike;
  fetch: typeof fetch;
  env: {ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; ARENA_TOKEN?: string; ROOMS_LINK_SECRET?: string; ROOMS_ADMIN_EMAIL?: string};
  now: string;
}

const ORIGINS = ['https://rumeau-design-co.sanity.studio', 'http://localhost:3333'];
const SITE = 'https://rumeaudesign.co';
// The standalone Rooms page (/rooms-admin/) is on the site itself: its writes are same-origin, so Origin is the site's.
const WRITE_ORIGINS = [...ORIGINS, SITE];

function cors(request: Request): Record<string, string> {
  const o = request.headers.get('origin');
  if (!o || !ORIGINS.includes(o)) return {};
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const stripKeys = (item: any) => {
  if (!item) return item;
  const {original_key, client_key, upload_key, original_saved, ...rest} = item;
  return {...rest, hasOriginal: !!original_key, hasClient: !!client_key, originalSaved: original_saved !== 0, uploadKey: (upload_key as string | null) ?? null};
};

const extOf = (f: File) => {
  const m = f.name.match(/\.([a-z0-9]{1,8})$/i);
  return m ? m[1].toLowerCase() : 'bin';
};

async function putFile(bucket: BucketLike, roomId: number, which: 'o' | 'c', f: File): Promise<string> {
  const key = `rooms/${roomId}/${which}/${crypto.randomUUID()}.${extOf(f)}`;
  await bucket.put(key, new Uint8Array(await f.arrayBuffer()), {httpMetadata: {contentType: f.type || 'application/octet-stream'}});
  return key;
}

export async function handleAdmin(request: Request, deps: AdminDeps): Promise<Response> {
  const h = cors(request);
  const json = (status: number, body: unknown) => Response.json(body, {status, headers: {...h, 'Cache-Control': 'no-store'}});
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: h});
  // Cross-site request forgery: Access attaches Chris's identity to ANY
  // request carrying its cookie (SameSite=None, so Studio can call this), so
  // a page he visits could fire writes here. Browsers always send Origin on
  // cross-origin writes; only Studio's is accepted.
  if (request.method !== 'GET' && !WRITE_ORIGINS.includes(request.headers.get('origin') || '')) {
    return json(403, {error: 'Writes are accepted only from Studio.'});
  }

  const who = await checkAccess(request, {fetch: deps.fetch, teamDomain: deps.env.ACCESS_TEAM_DOMAIN, aud: deps.env.ACCESS_AUD, now: Date.parse(deps.now)});
  if (!('email' in who)) return json(401, {error: 'Sign in through Cloudflare Access.', why: who.why});

  // Optional second lock: if ROOMS_ADMIN_EMAIL is set, only that login is admin, even if Access later admits others.
  const only = deps.env.ROOMS_ADMIN_EMAIL?.trim().toLowerCase();
  if (only && who.email.toLowerCase() !== only) return json(403, {error: 'This login is not the rooms admin.'});

  const {db, now} = deps;
  // With no R2 bucket bound to the site, say which setting is missing instead of "reading 'put' of undefined".
  const bucket: BucketLike = deps.bucket ?? (new Proxy({}, {get: () => async () => { throw new Error('File storage is not connected to this site: the R2 bucket binding ROOMS_BUCKET is missing. See docs/rooms-setup.md, section 1, the Bindings step.'); }}) as BucketLike);
  const p = new URL(request.url).pathname.replace(/^\/api\/rooms-admin\/?/, '').split('/').filter(Boolean);
  const m = request.method;
  const id = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : NaN);
  const body = async () => {
    try {
      return await request.json();
    } catch {
      return {};
    }
  };
  /* For a change that can clear something: the field has to have arrived, so an empty or cut off save clears nothing. */
  const sent = async (key: string): Promise<any> => {
    const b: any = await body();
    if (!b || !(key in b)) throw new Error('That save did not arrive whole. Try it again.');
    return b[key];
  };
  const roomOr404 = async (rid: number) => (Number.isNaN(rid) ? null : S.getRoom(db, rid));

  try {
    // The Studio's Sign in button lands here: Access has just logged Chris in, so send him back to the Rooms screen
    // (only to a Studio we know) instead of leaving him on a page of JSON.
    if (p[0] === 'signed-in' && p.length === 1 && m === 'GET') {
      const to = new URL(request.url).searchParams.get('to') || '';
      return new Response(null, {status: 302, headers: {Location: to === SITE ? `${SITE}/rooms-admin/` : `${ORIGINS.includes(to) ? to : ORIGINS[0]}/rooms`, 'Cache-Control': 'no-store'}});
    }
    // /rooms
    if (p[0] === 'rooms' && p.length === 1) {
      if (m === 'GET') {
        const rooms = await S.listRooms(db);
        const out = [];
        for (const r of rooms) {
          const phases = await S.listPhases(db, r.id);
          const last = await db.prepare("SELECT MAX(published_at) AS t FROM room_updates WHERE room_id = ? AND status = 'published'").bind(r.id).first<{t: string | null}>();
          const due = dueStatus(r as any, last?.t ?? null, new Date());
          out.push({...r, rounds: phases.filter((x) => x.status !== 'upcoming').length, dueDays: due?.days ?? null, dueAt: due?.dueAt ?? null});
        }
        return json(200, out);
      }
      if (m === 'POST') {
        const b = await body();
        const made = b.deck ? await S.createDeck(db, b.company, now) : await S.createRoom(db, {slug: b.slug, company: b.company, templateName: b.templateName || 'Brand identity', status: b.status}, now);
        // A room opens on its first update, already drafted (spec 2026-12-09).
        const first = await S.createUpdate(db, made.id, {}, now);
        return json(200, {...made, firstUpdateId: first.id});
      }
    }
    if (p[0] === 'rooms' && p.length >= 2) {
      const room = await roomOr404(id(p[1]));
      if (!room) return json(404, {error: 'No such room.'});
      const sub = p[2];
      if (room.deck && (sub === 'preview-link' || sub === 'people')) return json(400, {error: NO_CLIENT});
      if (!sub) {
        if (m === 'GET') {
          const [people, phases, items, notes, board, picks, paidAt, payDefault] = await Promise.all([
            S.listPeople(db, room.id), S.listPhases(db, room.id), S.listItems(db, room.id), S.listNotes(db, room.id), listBoard(db, room.id), S.listRoomPicks(db, room.id),
            S.getPaid(db, room), S.getSetting(db, 'pay_url'),
          ]);
          return json(200, {room, people: people.filter((x) => x.name !== S.PREVIEW_PERSON).map(({token_hash, ...x}) => x), phases, items: items.map(stripKeys), notes, board, picks, payment: {link: !!(room.pay_url || payDefault), paidAt}});
        }
        if (m === 'PATCH') {
          await S.updateRoom(db, room.id, await body());
          return json(200, await S.getRoom(db, room.id));
        }
      }
      if (sub === 'status' && m === 'POST') {
        await S.setRoomStatus(db, room.id, (await body()).status, now);
        return json(200, await S.getRoom(db, room.id));
      }
      if (sub === 'paid' && m === 'POST') {
        try {
          await S.setPaid(db, room, !!(await sent('paid')), now);
          return json(200, {ok: true});
        } catch (e) {
          return json(400, {error: e instanceof Error ? e.message : 'Could not change that.'});
        }
      }
      if (sub === 'preview-link' && m === 'POST') {
        return json(200, {link: `${SITE}/for/${room.slug}?k=${await S.previewToken(db, room.id, now)}`});
      }
      if (sub === 'people' && m === 'POST') {
        const b = await body();
        const {person, token} = await S.addPerson(db, room.id, {name: b.name, email: b.email}, now, deps.env.ROOMS_LINK_SECRET);
        const {token_hash, ...safe} = person;
        return json(200, {person: safe, link: `${SITE}/for/${room.slug}?k=${token}`});
      }
      if (sub === 'scope-apply' && m === 'POST') {
        return json(200, {phases: await S.applyScope(db, room.id, await body())});
      }
      if (sub === 'phases') {
        if (p.length === 3 && m === 'POST') return json(200, await S.addPhase(db, room.id, (await body()).name));
        if (p[3] === 'order' && m === 'POST') {
          await S.reorderPhases(db, room.id, (await body()).ids);
          return json(200, await S.listPhases(db, room.id));
        }
        if (p[4] === 'current' && m === 'POST') {
          await S.setCurrentPhase(db, room.id, id(p[3]), now);
          return json(200, await S.listPhases(db, room.id));
        }
      }
      if (sub === 'items' && m === 'POST') {
        const form = await request.formData();
        const kind = String(form.get('kind') || '') as S.ItemKind;
        const original = form.get('original');
        const client = form.get('client');
        const input: any = {
          phaseId: Number(form.get('phaseId')),
          kind,
          caption: form.get('caption') ? String(form.get('caption')) : undefined,
          url: form.get('url') ? String(form.get('url')) : undefined,
          updateId: form.get('updateId') ? Number(form.get('updateId')) : undefined,
          width: form.get('width') ? Number(form.get('width')) : undefined,
          height: form.get('height') ? Number(form.get('height')) : undefined,
          uploadKey: form.get('uploadKey') ? String(form.get('uploadKey')) : undefined,
          number: form.get('number') ? Number(form.get('number')) : undefined,
          originalLater: form.get('originalLater') === '1',
        };
        // Validate before storing anything, so a refused upload leaves no orphan files.
        // a sent-again file (same upload key) is the item already there: store nothing
        if (input.uploadKey) {
          const had = await db.prepare('SELECT * FROM room_items WHERE room_id = ? AND upload_key = ? AND deleted = 0').bind(room.id, input.uploadKey).first<S.Item>();
          if (had) return json(200, stripKeys(had));
        }
        const laterOk = input.originalLater && (kind === 'sketch' || kind === 'image');
        if ((kind === 'sketch' || kind === 'image') && !((original instanceof File || laterOk) && client instanceof File)) return json(400, {error: `${kind} needs an original and a client version`});
        if (kind === 'file' && !(original instanceof File)) return json(400, {error: 'file needs an original'});
        // A final file without a caption is named after itself: the caption is its download name.
        if (kind === 'file' && original instanceof File && !input.caption) input.caption = original.name.slice(0, 200);
        if (original instanceof File) input.originalKey = await putFile(bucket, room.id, 'o', original);
        if (client instanceof File) input.clientKey = await putFile(bucket, room.id, 'c', client);
        try {
          return json(200, stripKeys(await S.addItem(db, room.id, input, now)));
        } catch (e) {
          // refused after the files went in (a number nobody held, a bad key): take them out again
          for (const k of [input.originalKey, input.clientKey]) if (k) await bucket.delete(k);
          return json(400, {error: e instanceof Error ? e.message : 'Could not add that.'});
        }
      }
      if (sub === 'numbers' && m === 'POST') {
        const b = await body();
        try {
          return json(200, {numbers: await S.reserveNumbers(db, room.id, b.kind, b.count, now)});
        } catch (e) {
          return json(400, {error: e instanceof Error ? e.message : 'Could not reserve numbers.'});
        }
      }
      if (sub === 'notes') {
        if (m === 'GET') return json(200, await S.listNotes(db, room.id));
        if (m === 'POST') {
          const b = await body();
          return json(200, await S.addNote(db, room.id, {kind: b.kind, source: b.source, body: b.body, phaseId: b.phaseId, itemNumbers: b.itemNumbers, updateId: b.updateId, isQuestion: !!b.isQuestion}, now));
        }
      }
      if (sub === 'arena' && m === 'POST') {
        if (p[3] === 'refresh') {
          const stats: {left?: number} = {};
          const r = await syncArena({db, bucket, fetch: deps.fetch, token: deps.env.ARENA_TOKEN || '', now}, {...room, arena_refreshed_at: null}, stats);
          // 'partial': a big channel copies in runs; the Studio asks again until left is 0
          return json(200, {result: r, left: stats.left ?? 0, board: await listBoard(db, room.id)});
        }
        if (p[3] === 'anchors') {
          await setAnchors(db, room.id, (await sent('blockIds')) || []);
          return json(200, await listBoard(db, room.id));
        }
      }
      if (sub === 'updates') {
        if (m === 'GET') return json(200, await S.listUpdates(db, room.id, {publishedOnly: false}));
        if (m === 'POST') {
          const b = await body();
          return json(200, await S.createUpdate(db, room.id, {phaseId: b.phaseId, dateLabel: b.dateLabel, ...(b.blocks !== undefined ? {blocks: b.blocks} : {}), ...(b.hand !== undefined ? {hand: b.hand} : {})}, now));
        }
      }
      if (sub === 'preview' && m === 'GET') {
        // the room as a client will see it once this update is published
        const uid = id(new URL(request.url).searchParams.get('update') ?? undefined);
        const u = Number.isNaN(uid) ? null : await S.getUpdate(db, uid);
        if (!u || u.room_id !== room.id) return json(404, {error: 'No such update in this room.'});
        const st = room.status === 'pitch' || room.status === 'off' ? 'active' : (room.status as S.RoomStatus);
        return json(200, roomView(await previewData(db, room, u.id, st), st));
      }
      if ((sub === 'files' || sub === 'arena') && m === 'GET' && /^[1-9]\d{0,5}$/.test(p[3] ?? '')) {
        const n = Number(p[3]);
        const key =
          sub === 'arena'
            ? await db.prepare('SELECT image_key FROM room_arena_blocks WHERE room_id = ? AND number = ? AND retired = 0').bind(room.id, n).first<string>('image_key')
            : (await S.listItems(db, room.id)).find((i) => i.number === n && (i.kind === 'sketch' || i.kind === 'image'))?.client_key ?? null;
        const obj = key ? await bucket.get(key) : null;
        if (!obj) return json(404, {error: 'No such file.'});
        return new Response(obj.body, {
          headers: {...h, 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream', 'Cache-Control': sub === 'arena' ? 'private, max-age=600' : 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'"},
        });
      }
      if (sub === 'referrals' && m === 'GET') return json(200, await S.listReferrals(db, room.id));
      if (sub === 'feedback' && m === 'GET') return json(200, await S.listFeedback(db, room.id));
    }
    if (p[0] === 'people' && p[2] === 'relink' && m === 'POST') {
      const rb = await body().catch(() => ({}));
      const fresh = rb?.fresh === true;
      // no secret: a link can't be shown twice, so copying one means making a new one, which has to be asked for
      if (!deps.env.ROOMS_LINK_SECRET && !fresh && (await db.prepare('SELECT id FROM room_people WHERE id = ?').bind(id(p[1])).first())) return json(409, {error: 'A permanent link needs ROOMS_LINK_SECRET.', needsFresh: true});
      const r = await S.relinkPerson(db, id(p[1]), {secret: deps.env.ROOMS_LINK_SECRET, fresh});
      if (!r) return json(404, {error: 'No such person.'});
      const rm = await S.getRoom(db, r.roomId);
      return json(200, {link: `${SITE}/for/${rm!.slug}?k=${r.token}`, stable: !!deps.env.ROOMS_LINK_SECRET});
    }
    if (p[0] === 'people' && p.length === 2 && m === 'PATCH') {
      await S.setContractUrl(db, id(p[1]), (await sent('contractUrl')) ?? null);
      return json(200, {ok: true});
    }
    if (p[0] === 'people' && p[2] === 'signed' && m === 'POST') {
      try {
        await S.setContractSigned(db, id(p[1]), !!(await sent('signed')), now);
        return json(200, {ok: true});
      } catch (e) {
        return json(400, {error: e instanceof Error ? e.message : 'Could not change that.'});
      }
    }
    if (p[0] === 'people' && p[2] === 'revoke' && m === 'POST') {
      const r = await S.revokePerson(db, id(p[1]));
      if (!r.meta?.changes) return json(404, {error: 'No such person.'});
      return json(200, {ok: true});
    }
    if (p[0] === 'phases' && p.length === 2 && m === 'PATCH') {
      const b = await body();
      if (b.name == null && b.plan == null) return json(400, {error: 'A stage change needs a name or a plan.'});
      if (b.name != null && !String(b.name).trim()) return json(400, {error: 'name is required'});
      // the plan first: it is the one that can be refused, and a refusal must not leave a rename behind
      if (b.plan != null) await S.setPhasePlan(db, id(p[1]), b.plan);
      if (b.name != null) await S.renamePhase(db, id(p[1]), b.name);
      return json(200, {ok: true});
    }
    if (p[0] === 'phases' && p.length === 2 && m === 'DELETE') {
      await S.removePhase(db, id(p[1]));
      return json(200, {ok: true});
    }
    if (p[0] === 'items' && p.length >= 2) {
      const item = await S.getItem(db, id(p[1]));
      if (!item) return json(404, {error: 'No such item.'});
      if (p.length === 2 && m === 'DELETE') {
        await S.deleteItem(db, item.id);
        return json(200, {ok: true});
      }
      if (p.length === 2 && m === 'PATCH') {
        await S.renameFile(db, item.id, String((await sent('caption')) ?? ''));
        return json(200, {ok: true});
      }
      if (p[2] === 'client' && m === 'PUT') {
        const client = (await request.formData()).get('client');
        if (!(client instanceof File)) return json(400, {error: 'client file required'});
        await S.replaceClientKey(db, item.id, await putFile(bucket, item.room_id, 'c', client));
        return json(200, {ok: true});
      }
      if (p[2] === 'original' && m === 'POST') {
        // the full original, after the small copy went up first
        if (item.deleted) return json(404, {error: 'No such item.'});
        const original = (await request.formData()).get('original');
        if (!(original instanceof File)) return json(400, {error: 'original file required'});
        if (!['sketch', 'image', 'file'].includes(item.kind)) return json(400, {error: 'only sketches, images and final files have an original'});
        const key = await putFile(bucket, item.room_id, 'o', original);
        let replaced: string | null;
        try {
          ({replaced} = await S.attachOriginal(db, item.id, key));
        } catch (e) {
          await bucket.delete(key); // refused after the file went in: take it out again
          return json(400, {error: e instanceof Error ? e.message : 'Could not attach that.'});
        }
        if (replaced) await bucket.delete(replaced);
        return json(200, {ok: true});
      }
      if (p[2] === 'original' && m === 'GET') {
        const obj = item.original_key ? await bucket.get(item.original_key) : null;
        if (!obj) return json(404, {error: 'No original.'});
        // Originals are Chris's uploads served from the site's own origin: download, never render or run them.
        return new Response(obj.body, {headers: {...h, 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'", 'Content-Disposition': 'attachment'}});
      }
    }
    if (p[0] === 'updates' && p.length >= 2) {
      const u = await S.getUpdate(db, id(p[1]));
      if (!u) return json(404, {error: 'No such update.'});
      if (p.length === 2 && m === 'PATCH') {
        await S.editUpdate(db, u.id, await body());
        return json(200, await S.getUpdate(db, u.id));
      }
      if (p[2] === 'publish' && m === 'POST') {
        if ((await S.getRoom(db, u.room_id))?.deck) return json(400, {error: NO_CLIENT});
        await S.publishUpdate(db, u.id, now);
        return json(200, await S.getUpdate(db, u.id));
      }
    }
    if (p[0] === 'updates' && p[2] === 'items' && p[3] === 'order' && m === 'POST') {
      await S.reorderUpdateItems(db, id(p[1]), (await body()).itemIds || []);
      return json(200, {ok: true});
    }
    if (p[0] === 'notes' && p[2] === 'answer' && m === 'POST') {
      await S.recordAnswer(db, id(p[1]), (await sent('answer')) ?? null, now);
      return json(200, {ok: true});
    }
    if (p[0] === 'items' && p[2] === 'update' && m === 'POST') {
      await S.setItemUpdate(db, id(p[1]), (await sent('updateId')) ?? null);
      return json(200, {ok: true});
    }
    if (p[0] === 'notes' && p.length === 2 && m === 'DELETE') {
      await S.deleteDraftQuestion(db, id(p[1]));
      return json(200, {ok: true});
    }
    if (p[0] === 'notes' && p.length === 2 && m === 'PATCH') {
      await S.rewordQuestion(db, id(p[1]), String((await sent('body')) ?? ''));
      return json(200, {ok: true});
    }
    if (p[0] === 'notes' && p.length === 3 && m === 'POST') {
      const b = await body();
      if (p[2] === 'update') {
        await S.setNoteUpdate(db, id(p[1]), b.updateId ?? null);
        return json(200, {ok: true});
      }
      if (p[2] === 'supersede') return json(200, await S.supersedeNote(db, id(p[1]), {body: b.body, scopeNote: b.scopeNote}, now));
      if (p[2] === 'scope') {
        await S.markOutsideScope(db, id(p[1]), b.scopeNote);
        return json(200, {ok: true});
      }
      if (p[2] === 'status') {
        await S.setNoteStatus(db, id(p[1]), b.status);
        return json(200, {ok: true});
      }
    }
    if (p[0] === 'templates' && p.length === 1) {
      if (m === 'GET') return json(200, await S.listTemplates(db));
      if (m === 'POST') {
        const b = await body();
        await S.saveTemplate(db, b.name, b.phases);
        return json(200, await S.listTemplates(db));
      }
    }
    if (p[0] === 'templates' && p.length === 3) {
      const name = decodeURIComponent(p[1]);
      if (p[2] === 'order' && m === 'PUT') {
        await S.putTemplateOrder(db, name, String((await sent('order_json')) ?? ''));
        return json(200, {ok: true});
      }
      if (p[2] === 'setups') {
        if (m === 'GET') return json(200, await S.getTemplateSetups(db, name));
        if (m === 'PUT') {
          await S.putTemplateSetups(db, name, (await body()).setups);
          return json(200, await S.getTemplateSetups(db, name));
        }
      }
      if (p[2] === 'suggestions') {
        if (m === 'GET') return json(200, await S.getTemplateSuggestions(db, name));
        if (m === 'PUT') {
          await S.putTemplateSuggestions(db, name, (await body()).suggestions);
          return json(200, await S.getTemplateSuggestions(db, name));
        }
      }
    }
    if (p[0] === 'storage') {
      if (p.length === 1 && m === 'GET') {
        const removed = await S.removedWithFiles(db);
        let bytes = 0;
        for (const r of removed) for (const k of [r.original_key, r.client_key]) if (k && bucket.head) bytes += (await bucket.head(k))?.size ?? 0;
        return json(200, {removed: {count: removed.length, bytes}, unusedPictures: {count: (await S.unusedPictures(db)).length}});
      }
      if (p[1] === 'clear-removed' && m === 'POST') {
        if (!bucket.delete) return json(400, {error: 'This storage cannot delete files.'});
        let cleared = 0;
        for (const r of await S.removedWithFiles(db)) {
          for (const k of [r.original_key, r.client_key]) if (k) await bucket.delete(k);
          await S.filesCleared(db, r.id);
          cleared++;
        }
        return json(200, {cleared});
      }
      if (p[1] === 'remove-unused-pictures' && m === 'POST') {
        const idle = await S.unusedPictures(db);
        for (const r of idle) await S.deleteItem(db, r.id);
        return json(200, {removed: idle.length});
      }
    }
    if (p[0] === 'settings' && p.length === 2) {
      if (m === 'GET') return json(200, {key: p[1], value: await S.getSetting(db, p[1])});
      if (m === 'PUT') {
        await S.putSetting(db, p[1], String((await sent('value')) ?? ''));
        return json(200, {ok: true});
      }
    }
    return json(404, {error: 'No such route.'});
  } catch (e: any) {
    // store.ts refuses bad input by throwing; that is the client's mistake, not ours.
    return json(400, {error: String(e?.message || e)});
  }
}
