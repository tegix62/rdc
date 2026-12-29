/*
  Upload endpoint for video files. Receives a file from the Sanity Studio
  custom input component, stores it in the R2 bucket, and returns the
  public URL.

  Who may upload: a person signed in to the Sanity project (the Studio sends
  their sign-in as `Authorization: Bearer ...`), or, until the Studio has
  switched to that, anyone with the upload password. The password is built into
  the Studio's public code, so it goes once the sign-in is in use (S7).

  Requires three bindings in Cloudflare Pages → Settings → Bindings:
    VIDEO_BUCKET   R2 bucket binding
    UPLOAD_TOKEN   secret string — must match the Studio's env var
    VIDEO_PUBLIC_URL   the public URL base of the bucket
                       (e.g. https://video.rumeaudesign.co)
*/

interface Env {
  VIDEO_BUCKET: R2Bucket;
  UPLOAD_TOKEN: string;
  VIDEO_PUBLIC_URL: string;
}

/* The project's own host, so the answer is this person's part in THIS project. It only reads. */
const WHO_AM_I = 'https://8337vjtf.api.sanity.io/v2021-06-07/users/me';

/** Is this the sign-in of someone in the project who may change things? Anything unclear is a no. */
async function mayUpload(request: Request): Promise<boolean> {
  const sent = request.headers.get('Authorization') ?? '';
  if (!sent.startsWith('Bearer ')) return false;
  try {
    const res = await fetch(WHO_AM_I, { headers: { Authorization: sent } });
    if (!res.ok) return false;
    const me = (await res.json()) as { id?: string; roles?: { name?: string }[] };
    return !!me.id && !!me.roles?.some((r) => r.name && r.name !== 'viewer');
  } catch {
    return false;
  }
}

const ALLOWED_ORIGINS = [
  'https://rumeau-design-co.sanity.studio',
  'http://localhost:3333',
];

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Upload-Token, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get('Origin')) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get('Origin'));

  if (!env.VIDEO_BUCKET) {
    return Response.json(
      { error: 'R2 bucket not bound — add VIDEO_BUCKET in Pages settings' },
      { status: 500, headers: cors },
    );
  }

  const password = !!env.UPLOAD_TOKEN && request.headers.get('X-Upload-Token') === env.UPLOAD_TOKEN;
  if (!password && !(await mayUpload(request))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: cors });
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: 'No file provided' }, { status: 400, headers: cors });
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const stem = file.name.replace(/\.[^.]+$/, '');
  const slug = stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const key = `v/${slug || 'video'}-${Date.now().toString(36)}.${ext}`;

  await env.VIDEO_BUCKET.put(key, file.stream(), {
    httpMetadata: { contentType: file.type || 'video/mp4' },
  });

  let base = (env.VIDEO_PUBLIC_URL || '').replace(/\/$/, '');
  if (base && !base.startsWith('http')) base = `https://${base}`;
  const url = `${base}/${key}`;

  return Response.json({ url }, { headers: cors });
};
