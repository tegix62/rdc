import {createClient} from '@sanity/client'

// Visual editing is opt-in per build. When it's on, the client embeds
// invisible "stega" markers into every string it returns, which is what lets
// Sanity's Presentation tool map a bit of text on the page back to the field
// that produced it. Those markers must never reach the real site: they're
// zero-width characters that tag along when text is copied, and they add
// weight to every page. So this stays off unless a build explicitly asks.
export const VISUAL_EDITING = import.meta.env.PUBLIC_SANITY_VISUAL_EDITING === 'true'

/*
  DRAFTS ON THE PREVIEW, NEVER ON THE REAL SITE.

  The preview build reads with a token and the 'drafts' perspective, so an
  unpublished post - and an unpublished edit to anything - shows up on
  preview.rumeau-design-co.pages.dev before it goes live. Chris asked to see
  what a post and its grid will look like while still writing it.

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

// Where the "edit this" links point. Must match the deployed Studio.
export const STUDIO_URL =
  import.meta.env.PUBLIC_SANITY_STUDIO_URL || 'https://rumeau-design-co.sanity.studio'

// Fields whose values are parsed by the browser rather than read by a person,
// so they must come back as clean strings. Keep this in sync when adding a
// schema field that ends up in an attribute, a URL, or a style value.
const NON_TEXT_FIELDS = new Set([
  'accentColor',
  'href',
  'linkHref', // a picture's link to a case study, from linkTo
  'url',
  'contactUrl',
  'filmEmbed',
  'current', // slug.current
  '_ref',
  '_type',
  '_key',
  /*
    These are compared against literals or used as lookup keys and CSS class
    names, so they must come back as clean strings.

    `category` being absent from this list is what broke the Portfolio filters.
    Its value is used as a key into the filter map, and stega appended invisible
    characters to it, so "Brand Identity" stopped matching "Brand Identity" and
    every tile silently got no filter class. Nothing was visible in the data,
    the markup, or the page - the string simply was not the string any more.
  */
  'category',
  'pageType',
  'parentType',
  'assetType',
  'tileTreatment',
  'inkMode',
  /*
    The layout settings, added after they broke the same way and were caught
    by the check rather than by eye.

    `rowLayout` came back as "fit" plus invisible characters, which is truthy
    and is not "shape" - so a Media Row took the has-slots class - but failed
    `=== 'fit'`, so data-fit was never written and nothing applied object-fit.
    Every image in that row was stretched to its slot. `cellShape` went
    straight into --cell-ar still carrying the markers, making the
    aspect-ratio invalid on top of it.

    Which is the likeliest explanation for what Chris reported the first
    evening this shipped: distorted pictures on preview, correct ones on
    production, where visual editing is off and none of this happens.

    Sections.astro also strips these on the way in. Both, deliberately: this
    list is the fix, and the strip is the second line of defence for the day
    someone adds a fourth setting and does not find this comment.
  */
  'rowLayout',
  'cellShape',
  'plateFit',
  'heroFit',
  'imagePosition',
  'mediaPosition',
  'videoPlayback',
  'heroVideoPlayback',
  /*
    Alt text lands in an attribute, not in visible prose, and a screen reader
    reads the attribute verbatim - including the zero-width characters stega
    hides in it. Same class of bug as the Portfolio filters above, except the
    only people who would ever notice are the ones relying on assistive
    technology. Excluded before the field ever shipped.
  */
  'alt',
  'iconAlt',
  /*
    A datetime looks like prose to the filter below - it is not a URL, a path or
    a hex colour - so it was being marked, and `new Date()` on a marked string
    returns an Invalid Date. The preview build was printing the literal words
    "Invalid Date" where a blog post's date should be.
  */
  'publishedAt',
  /*
    A post's layout is a JSON string the page parses. On the preview build
    stega tagged it with invisible characters, JSON.parse failed, and the post
    quietly fell back to the plain layout - so Use on post appeared to do nothing.
  */
  'layoutSpec',
  // Compared against 'crop' and 'whole' (pictureFit in lib/layout/postFlow.ts).
  'boxFit',
])

// Hex colours, and anything that is plainly a URL or path rather than prose.
const MACHINE_VALUE = /^(#[0-9a-fA-F]{3,8}|https?:\/\/\S*|\/\S*)$/

export const sanityClient = createClient({
  projectId: '8337vjtf',
  dataset: 'production',
  apiVersion: '2024-01-01',
  /*
    NEVER THE CDN.

    This read `!VISUAL_EDITING`, so preview builds bypassed the CDN and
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
  stega: {
    enabled: VISUAL_EDITING,
    studioUrl: STUDIO_URL,
    // Stega works by hiding zero-width characters inside strings. That's
    // harmless in prose, but corrupts any string the browser has to parse:
    // a hex colour becomes an invalid CSS value, a URL becomes a broken
    // link. Sanity skips things that already look like URLs, which is not
    // enough here - `accentColor` lands in a style attribute and would take
    // the whole case study band's background down with it.
    filter: (props) => {
      const lastKey = (path: unknown) => {
        if (!Array.isArray(path) || !path.length) return ''
        const last = path[path.length - 1]
        // Path segments are strings for keys, objects for array indices.
        return typeof last === 'string' ? last : ''
      }
      if (NON_TEXT_FIELDS.has(lastKey(props.sourcePath))) return false
      if (NON_TEXT_FIELDS.has(lastKey(props.resultPath))) return false
      // Belt and braces: catch machine-readable values even from a field name
      // nobody remembered to add above.
      if (MACHINE_VALUE.test(props.value ?? '')) return false
      return props.filterDefault(props)
    },
  },
})
