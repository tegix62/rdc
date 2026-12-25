import {createClient} from '@sanity/client'

/*
  DRAFTS ON THE PREVIEW, NEVER ON THE REAL SITE.

  The preview build reads with a token and the 'drafts' perspective, so an
  unpublished post - and an unpublished edit to anything - shows up on
  preview.rumeau-design-co.pages.dev before it goes live. Chris asked to see
  what a post and its grid will look like while still writing it.

  The text comes back exactly as it was written: Studio's old Click to edit hid invisible markers in it, and that went with
  the Pages tool (DEAD.md).

  Gated on BOTH the preview flag and the token. Production sets neither
  (deploy-production.yml), so it can only ever read what is published - the
  same as before this existed. The preview is noindexed (robots.txt and a
  meta tag), so drafts there are not public in any way that matters.

  A document with both versions appears once, as its draft.
*/
const PREVIEW_TOKEN =
  import.meta.env.PUBLIC_IS_PREVIEW === 'true'
    ? (import.meta.env.SANITY_API_TOKEN ?? process.env.SANITY_API_TOKEN)
    : undefined

export const sanityClient = createClient({
  projectId: '8337vjtf',
  dataset: 'production',
  apiVersion: '2024-01-01',
  /*
    NEVER THE CDN.

    This was on for production only, so preview builds bypassed the CDN and
    PRODUCTION builds used it. The reasoning was that the CDN is right for
    the real site - which would be true if this client ran on the real
    site. It does not: every call happens at build time, the output is
    static HTML, and a visitor never touches Sanity at all. The CDN was
    buying nothing, and a cached response per query is a real way for a
    build to disagree with the dataset it was told to rebuild from.

    Honest about why this changed, since the comment first shipped claiming
    more than it had: it was changed while chasing eight grid items of
    Chris's that were missing from /portfolio, on the theory that the build
    was reading a stale cache. That theory was wrong - the tiles were
    missing because each had an empty Grid Thumbnail shell that beat its
    real Main Project Image, which is fixed in tileImage() in image.ts.
    Nothing here was ever shown to serve a stale read.

    It stays `false` on its own merits, not as that fix: build-time-only
    reads get nothing from the CDN, and the cost is a slower build and more
    API requests on a build that runs a few times a day.
  */
  useCdn: false,
  ...(PREVIEW_TOKEN ? {token: PREVIEW_TOKEN, perspective: 'drafts' as const} : {}),
})
