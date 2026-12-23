import { createImageUrlBuilder } from '@sanity/image-url';
import { sanityClient } from './sanity';

const builder = createImageUrlBuilder(sanityClient);

/*
  The raw builder. Throws on an image field with no file attached, which is why
  nothing outside this file is allowed to call it - use `imageUrl()` below.

  scripts/test-image-guards.mjs enforces that rule by grep, because the failure
  it prevents is not subtle: a single half-finished image field took down all 21
  pages for hours, and it did it twice.
*/
export const QUALITY_FLAT = 92;
/*
  Photographs at 90, no longer 80. Chris: "Images don't seem so sharp on
  the site". Measured on the live site (scripts/diagnose-sharpness.mjs,
  October 2026): every view sends enough pixels - the softness was the
  compression. At 80 the WebP the picture route sends everyone smoothed
  fabric grain and softened ink edges (the DumpStat "Drop the
  Intelligence" photo side by side at 80, 92 and lossless); and many
  uploads are already lossy WebP, so 80 was a second loss on top of the
  first. 90 holds the texture, at about 1.5x the bytes of 80. The picture
  route keeps one copy per address at Cloudflare, so the weight is
  bandwidth, never a request more.
*/
export const QUALITY_PHOTO = 90;

function urlFor(source: unknown) {
  // `auto('format')` lets Sanity's CDN negotiate WebP/AVIF per browser
  // instead of always shipping the original JPEG/PNG. (The picture route,
  // functions/img, sends WebP to everyone for now - see imageProxy.ts.)
  //
  // Not for a PNG upload: those are the mockups, cut-outs and graphics, flat
  // saturated colour on dark, which WebP at 80 breaks into blotches. Chris:
  // the BalloonShop 19th Anniversary Tee "is low res wherever I see it even
  // though I gave a hi res image" - a 3687px upload, served at the right
  // width, its pink lettering smeared (scripts/diagnose-one-image.mjs, side
  // by side at 80, 92 and lossless). 92 holds the edges, at about twice the
  // bytes of 80, for those pictures only. The extension is only a hint here
  // (see mayBeAnimated): a mislabelled file just gets the better setting.
  return builder.image(source as never).auto('format').quality(sourceExtension(source) === 'png' ? QUALITY_FLAT : QUALITY_PHOTO);
}

/*
  urlFor, but null instead of an exception when there is no file attached.

  THE BUG THIS EXISTS TO END

  A Sanity image field can be saved as an object shell - crop, hotspot,
  inkMode, noRecompress - with no asset. Studio produces one just by opening
  the field's options before dropping a file in, which is what happened to
  Golden Coast's archive mark. `urlFor()` throws on it: "Unable to resolve
  image URL from source".

  Because the whole site is one static build, one document in that state does
  not break one tile - it breaks every page. GROQ cannot filter it out either,
  since `defined(field)` is true for the shell: the field exists, it just has
  nothing in it.

  Every call site guarded itself with a truthiness check, and a shell is truthy,
  so every call site was wrong in the same way. This is the single place that
  gets it right, and the only place allowed to call the builder.

  Returns the builder so callers keep chaining as before:

    imageUrl(settings.logo)?.width(512).url()
*/
export function imageUrl(source: unknown) {
  return hasAsset(source) ? urlFor(source) : null;
}

/*
  Sanity encodes an asset's intrinsic size in its reference:
    image-<hash>-<width>x<height>-<ext>
  so the real dimensions are available at build time without fetching
  anything. That's what lets every <img> carry width/height and reserve its
  space before it loads - without them the page reflows as each image
  arrives, which reads as janky scrolling.
*/
/*
  True pass-through: the asset's own URL with no query string at all, so the
  CDN hands back the exact bytes that were uploaded.

  This is built from the asset reference rather than via the URL builder on
  purpose. The builder is where auto('format') and the quality live, and a
  future edit there would silently start re-encoding images that are meant to
  ship untouched. Constructing the URL directly means there is no code path
  from here to a transform parameter.

  Reference format: image-<assetId>-<width>x<height>-<ext>
*/
export function originalUrl(source: any): string | null {
  const ref: string | undefined = source?.asset?._ref ?? source?._ref;
  if (typeof ref !== 'string') return null;
  // Deliberately permissive on the asset id. Sanity uses hex digests today,
  // but a stricter pattern that fails to match returns null here, and null
  // silently falls back to the transform pipeline - which would re-encode the
  // very animations this exists to protect. Failing open to "no pass-through"
  // is the one outcome that must not happen quietly.
  const match = ref.match(/^image-([a-zA-Z0-9_-]+)-(\d+x\d+)-([a-z0-9]+)$/i);
  if (!match) return null;
  const [, assetId, dimensions, ext] = match;
  const {projectId, dataset} = sanityClient.config();
  return `https://cdn.sanity.io/images/${projectId}/${dataset}/${assetId}-${dimensions}.${ext}`;
}

/*
  The URL for a Sanity file asset (video, PDF, etc. — anything stored as
  `{_type: 'file', asset: {_ref: 'file-<id>-<ext>'}}` rather than an image).

  Built from the reference rather than via the image URL builder, which
  only handles images and would throw on a file ref.
*/
export function fileUrl(source: any): string | null {
  const ref: string | undefined = source?.asset?._ref ?? source?._ref;
  if (typeof ref !== 'string') return null;
  const match = ref.match(/^file-([a-zA-Z0-9_-]+)-([a-z0-9]+)$/i);
  if (!match) return null;
  const [, assetId, ext] = match;
  const {projectId, dataset} = sanityClient.config();
  return `https://cdn.sanity.io/files/${projectId}/${dataset}/${assetId}.${ext}`;
}

/** The asset's file extension, from its reference. */
export function sourceExtension(source: any): string | null {
  const ref: string | undefined = source?.asset?._ref ?? source?._ref;
  if (typeof ref !== 'string') return null;
  const match = ref.match(/-([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : null;
}

/*
  Animated images must never go through the resize/re-encode pipeline: the CDN
  re-encodes frame by frame and the result can be several times the original.
  Measured on this dataset, one 867 KB GIF comes back as 4,602 KB.

  What this must NOT do is trust the file extension in the asset reference.
  Sanity's stored extension is unreliable here - a diagnostic over the whole
  dataset found assets whose reference ends `-webp` whose actual bytes are
  JPEG, and assets labelled `-gif` that are static PNG. An earlier version of
  this decided pass-through from the extension alone, which forced dozens of
  perfectly ordinary static images to ship at full size with no srcset and made
  /portfolio 7 MB heavier.

  So animation is determined by reading the file header - see ./animated.ts -
  and the extension is used only to decide whether a probe is worth doing.
*/
/**
 * Whether this source is worth probing for animation. Only these containers
 * can hold one, so everything else skips the network call. This is a hint
 * about where to look, never a verdict - see the note above.
 */
export function mayBeAnimated(source: any): boolean {
  const ext = sourceExtension(source);
  return ext === 'gif' || ext === 'webp';
}

/**
 * Whether this image ships untouched: confirmed animated by reading its bytes,
 * or marked "serve exactly as uploaded" in Studio - unless it is a still too
 * heavy to send whole (tooHeavy in ./animated), which is sized like any other.
 */
export function isPassThrough(source: any, animated = false, heavy = false): boolean {
  return animated || (source?.noRecompress === true && !heavy);
}

/*
  Whether an image field actually has a file attached, as opposed to an object
  shell with sub-fields (crop, hotspot, inkMode, noRecompress...) saved but no
  asset - which Sanity Studio can and does produce, e.g. by opening an image
  field's options before dropping a file in.

  urlFor() throws outright on a shell like that: "Unable to resolve image URL
  from source". Nothing upstream filters it out - GROQ's `defined(field)` is
  true for the shell too, since the field itself exists - so this is the one
  check standing between a half-finished edit in Studio and every page on the
  site failing to build.
*/
export function hasAsset(source: any): boolean {
  return typeof (source?.asset?._ref ?? source?._ref) === 'string';
}

/*
  THE picture a tile shows, anywhere a tile is drawn.

  Grid Thumbnail wins over Main Project Image, which is the intent: the
  thumbnail field exists precisely to override the project's hero with
  something that reads at 150px. But "wins" has to mean "wins when it holds a
  file", and for a long time this was written as `thumbnail || mainImage` in
  five places, which means "wins when it is truthy".

  Those are different claims, and the gap between them cost Chris eight tiles.
  He uploaded a batch of grid items, put each picture in Main Project Image,
  and never touched Grid Thumbnail - except that opening that field in Studio
  had saved its crop/hotspot settings with no file behind them. An empty shell
  like that is an object, so it is truthy, so it won the `||`; then Img saw no
  asset and skipped it (correctly - urlFor() throws on a shell). The result is
  the worst shape a bug can take: a `pf-item` box renders, the grid counts 80
  tiles against the dataset's 80, every check passes, and eight of them are
  blank. "It is in Sanity and the page has the right number of tiles" and "I
  can see it" turn out to be three separate claims.

  hasAsset on BOTH fields, so a shell falls through to the real image instead
  of swallowing it. Returns null when neither holds a file, which is what the
  callers already test for - a tile with no picture is not a tile.

  One function rather than five expressions: the first version of this fixed
  /portfolio and left WorkGrid, merchfolio and the homepage picks reading the
  old way, which is how half a site ends up correct.
*/
export function tileImage(item: any): any | null {
  if (hasAsset(item?.thumbnail)) return item.thumbnail;
  if (hasAsset(item?.mainImage)) return item.mainImage;
  return null;
}

/*
  Which picture a related-work card shows, and how to treat it.

  The "More Work" and "See the work" grids draw each project as an archive
  card rather than a photographic thumbnail, and there are two ways to get
  one:

    drawn  the project has an Archive Mark, and that IS the card.
    inked  it has none, so its ordinary tile gets the ink treatment - the
           grayscale/contrast/multiply pass in global.css.

  The second is the common case and not a shortfall. An empty Archive Mark
  field usually means the tile ALREADY IS the mark: Chateau Seven's thumbnail
  is its logo, so there was never anything to add. An earlier draft of this
  left those cards in full colour and the result was a half-converted grid -
  some marks, some photographs - which read as a bug rather than a view.
  Inking in place is what makes the row one set either way.

  hasAsset rather than a truthiness check, because an image field in Studio
  can hold crop and hotspot settings with no file attached - a shell that is
  truthy and unrenderable. Falling through to `inked` is exactly right for
  one of those.

  Lives here rather than in the three pages that draw these grids: three
  copies of one rule is how two of them end up out of step, which has already
  happened twice in this layout.
*/
export function archiveCard(item: any): {image: any; mode: 'drawn' | 'inked'} {
  if (hasAsset(item?.archiveMark)) return {image: item.archiveMark, mode: 'drawn'};
  return {image: tileImage(item), mode: 'inked'};
}

/*
  The Studio hotspot as a CSS position string, e.g. "62.40% 18.75%".

  Sanity stores the hotspot as x/y in the range 0-1; both object-position and
  background-position take percentages, so the conversion is the same for either
  and the same value works in both.

  This lived inline in Img.astro. It moved here when the hero background needed
  it too - and a second copy of the arithmetic is exactly how one path ends up
  honouring the hotspot while the other quietly stops.

  Returns undefined when no hotspot is set, so callers can fall back to `center`
  rather than printing "50.00% 50.00%" and implying somebody chose it.
*/
export function hotspotPosition(source: any): string | undefined {
  const hotspot = source?.hotspot;
  if (typeof hotspot?.x !== 'number' || typeof hotspot?.y !== 'number') return undefined;
  return `${(hotspot.x * 100).toFixed(2)}% ${(hotspot.y * 100).toFixed(2)}%`;
}

export function imageDimensions(source: any): {width: number; height: number} | null {
  const ref: string | undefined = source?.asset?._ref ?? source?._ref;
  if (typeof ref !== 'string') return null;
  const match = ref.match(/-(\d+)x(\d+)-[a-z0-9]+$/i);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) return null;
  return {width, height};
}

/*
  The width to actually ask the CDN for, never larger than the file itself.

  Upscaling is not just wasteful, it is catastrophic on an animated source:
  the CDN re-encodes every frame at the requested size, so a 200x200 animated
  WebP asked for at w=800 came back at 2,539 KB, and an 800x800 one asked for
  at w=1800 came back at 10,704 KB - by itself 98% of the homepage's weight.

  buildSrcSet has always clamped. The single `src` attribute and the two CSS
  background images did not, and those are where every one of the measured
  offenders came from. Clamping lives here so no call site has to remember:
  ask for whatever width the layout wants and get back the largest width that
  is real.
*/
export function cappedWidth(source: unknown, requested: number): number {
  const intrinsic = imageDimensions(source);
  if (!intrinsic) return requested;
  return Math.min(requested, intrinsic.width);
}

/*
  A URL for a CSS background image.

  Backgrounds don't go through Img.astro, so they got none of its protections -
  no width clamp and, more importantly, no pass-through. The homepage hero is
  an animated 800x800 WebP that was requested at w=1800 and came back at
  10,704 KB: 98% of that page's weight in one file.

  Clamping alone isn't enough for an animated source. The CDN re-encodes every
  frame at whatever size it's given, so even a correctly-clamped w=800 request
  re-encodes the whole animation. The only safe answer is to hand back the
  uploaded bytes untouched, exactly as Img.astro does.

  Async because deciding whether a file is animated means reading its header -
  the asset reference's extension is not trustworthy on this dataset.
*/
export async function backgroundUrl(source: any, width: number): Promise<string | null> {
  // hasAsset, not truthiness: a saved-but-empty image field is an object, so
  // `!source` waved it through and the builder threw on it. This is the
  // homepage hero and the proof band, so the whole page went with it.
  if (!hasAsset(source)) return null;
  const {isAnimatedSource, tooHeavy} = await import('./animated');
  if (isPassThrough(source, await isAnimatedSource(source), await tooHeavy(source))) {
    const original = originalUrl(source);
    if (original) return original;
  }
  return imageUrl(source)?.width(cappedWidth(source, width)).url() ?? null;
}

/*
  A social-card image: 1200x630, JPEG, absolute, or null if there is no file.

  THE SHAPE IS NOT NEGOTIABLE. Slack, iMessage, LinkedIn and X all crop an
  og:image to roughly 1.91:1 themselves, so handing them anything else means
  they decide what to cut. 1200x630 is the size every one of them documents.

  format('jpg') is forced for the same reason it is forced on case studies: an
  animated source left to auto-format comes back as an animated WebP, which
  every scraper rejects outright and which can run to megabytes.

  `pad` is the whole reason this is a function rather than a chain at the call
  site:

    pad: false   crop to fill the frame, honouring the hotspot set in Studio.
                 Right for a photograph or a purpose-made card.

    pad: true    letterbox the whole image onto white. Right for the WORDMARK,
                 which is wide and short - cropping it to 1.91:1 slices the
                 middle out and prints two letters.

  ignoreImageParams() is what makes padding actually happen, and it is not
  obvious. Given both a width and a height, @sanity/image-url computes a
  `rect=x,y,w,h` crop of the source BEFORE the CDN ever sees fit=fill - so
  `fit('fill')` alone still cropped the wordmark and the bg colour was never
  used. Dropping the image params drops the rect, and fit=fill then pads as
  intended. Verified against the generated URL, not assumed:
  scripts/test-images.mjs asserts the rect is absent.
*/
export function socialCardUrl(source: unknown, {pad = false} = {}): string | null {
  const b = imageUrl(source);
  if (!b) return null;
  const sized = b.width(1200).height(630).format('jpg');
  return pad
    ? sized.fit('fill').bg('ffffff').ignoreImageParams().url()
    : sized.fit('crop').url();
}

/*
  The pixel size of a social-card URL, read back OUT of the URL.

  og:image:width and og:image:height let a scraper reserve the card's shape
  before fetching the file, and LinkedIn in particular is much more willing to
  render a large card when they are present. The temptation is to hardcode
  1200x630, since that is what socialCardUrl always asks for.

  Hardcoding it would be a lie waiting to happen. `ogImage` is a plain string
  prop on the Layout - any page could pass a URL from somewhere else, and the
  tags would then confidently state the wrong dimensions, which is worse than
  omitting them: a scraper that trusts them lays out a space the image does not
  fill. Reading w and h back out of the URL means the numbers cannot disagree
  with the image, and a URL that carries neither simply gets no tags.
*/
export function socialCardDimensions(url: string | undefined): {width: number; height: number} | null {
  if (!url) return null;
  let params: URLSearchParams;
  try {
    params = new URL(url).searchParams;
  } catch {
    return null;
  }
  const width = Number(params.get('w'));
  const height = Number(params.get('h'));
  if (!Number.isFinite(width) || !Number.isFinite(height) || !width || !height) return null;
  return {width, height};
}

// The widths offered to the browser. Chosen to bracket the sizes this site
// actually renders at rather than a generic ladder. Sanity generates each on
// first request and caches it.
const SRCSET_WIDTHS = [320, 480, 640, 800, 1080, 1440, 1920, 2400];

/**
 * Builds a srcset capped at the intrinsic width, so the CDN is never asked
 * to upscale, and at `maxWidth`, so a thumbnail doesn't offer 2400px files.
 */
export function buildSrcSet(
  source: unknown,
  maxWidth: number,
  aspect?: {width: number; height: number},
): string | undefined {
  const ceiling = cappedWidth(source, maxWidth);
  const widths = SRCSET_WIDTHS.filter((w) => w <= ceiling);
  // Include the ceiling itself so the largest rendering isn't handed a file
  // smaller than it needs.
  if (!widths.includes(ceiling)) widths.push(ceiling);
  if (widths.length < 2) return undefined;

  /*
    Same rule as the `src` in Img.astro, computed here rather than passed in so
    the two cannot drift: when the layout wants more pixels than the file has,
    the file is delivered at higher quality and lightly sharpened.

    This has to be here as well, not only on `src`. Once a srcset exists the
    browser chooses from IT, so improving only the fallback would improve the
    one URL almost nobody is served.

    Only the LARGEST candidate - the file at its own width. A browser takes
    the smallest candidate at least as wide as the space, so a smaller one is
    only ever shown at or below its own size; only the full-width file can be
    shown enlarged. Every candidate used to get it, and on the mosaic that was
    most pictures: a tile asks for up to 1400px, so any upload narrower than
    that counted as "stretched" - 191 of the 285 pictures in use (November
    2026), each sent at q92 and sharpened at every size, 29% more bytes than
    q90, almost always for a tile showing it smaller than the file.
  */
  const intrinsic = imageDimensions(source);
  const willStretch = !!intrinsic && intrinsic.width < maxWidth;

  return widths
    .map((w) => {
      let b = urlFor(source).width(w);
      if (willStretch && w === ceiling) b = b.quality(92).sharpen(15);
      // Preserve a deliberate crop ratio across every variant, otherwise the
      // wider entries come back at the source aspect and the layout shifts
      // when the browser swaps them.
      if (aspect) b = b.height(Math.round((w * aspect.height) / aspect.width)).fit('crop');
      // srcset is a comma-separated list, and cropping makes Sanity emit a
      // `rect=x,y,w,h` parameter - those commas split the attribute into
      // nonsense entries. Encoding them keeps each candidate intact; the CDN
      // decodes %2C back to a comma.
      return `${b.url().replace(/,/g, '%2C')} ${w}w`;
    })
    .join(', ');
}
