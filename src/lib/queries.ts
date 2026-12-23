import { sanityClient } from './sanity';
import { tileImage } from './image';

/*
  Uploaded video files have to be projected explicitly.

  A bare `*[_type == "x"][0]` returns a file field as an unresolved reference -
  `{_type: 'file', asset: {_ref: 'file-abc-mp4'}}` - with no URL anywhere in it.
  Nothing errors; the video simply never plays, which is the worst kind of bug
  because the page still looks fine. So every video-bearing field gets `asset->`.

  `items[]` reaches inside a Media Row, whose slots each carry their own video.
  Sections with no `items` array just come back without one.
*/
const VIDEO_FILES = `videoFile{asset->{url}}, videoWebm{asset->{url}}`;

/*
  A piece in a Gather block (studio gatherSection): its picture, what kind of
  piece it is (merch, a mark, anything else), the piece it hangs off (so the
  opened piece's own shots lead), its sub-brand, and the project page it
  belongs to, for the link under the opened piece.
*/
export const GATHER_PIECE = `
  _id, title, thumbnail, mainImage, category, tileTreatment, merchPlacement, subBrand,
  "parent": parentBrand._ref,
  "tileOpaque": coalesce(thumbnail.asset->metadata.isOpaque, mainImage.asset->metadata.isOpaque),
  "href": coalesce(
    select(pageType == "Case Study" => "/work/" + slug.current),
    select(parentBrand->pageType == "Case Study" => "/work/" + parentBrand->slug.current),
    select(parentBrand->parentBrand->pageType == "Case Study" => "/work/" + parentBrand->parentBrand->slug.current)
  ),
  "project": coalesce(
    select(pageType == "Case Study" => title),
    select(parentBrand->pageType == "Case Study" => parentBrand->title),
    parentBrand->parentBrand->title
  )
`;

const SECTIONS = `sections[]{
  ...,
  ${VIDEO_FILES},
  items[]{ ..., ${VIDEO_FILES}, "linkHref": select(linkTo->pageType == "Case Study" => "/work/" + linkTo->slug.current) },
  pieces[]->{ ${GATHER_PIECE} },
  layout->{ spec }
}`;

export function getPage(slug: string) {
  // `collage` is About's one collage (see page.ts), followed so the page
  // has its picture and its scan; every other page leaves it empty.
  return sanityClient.fetch(
    `*[_type == "page" && slug.current == $slug][0]{
      ..., ${SECTIONS},
      collage->{
        title, "slug": slug.current, thumbnail, mainImage,
        "scan": fullScan.asset->{url, "w": metadata.dimensions.width, "h": metadata.dimensions.height}
      }
    }`,
    { slug },
  );
}

export function getCaseStudy(slug: string) {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Case Study" && slug.current == $slug][0]{
      ...,
      heroVideoFile{asset->{url}},
      heroVideoWebm{asset->{url}},
      ${SECTIONS}
    }`,
    { slug },
  );
}

export function getOtherCaseStudies(excludeId: string) {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Case Study" && _id != $excludeId && defined(coalesce(thumbnail.asset, mainImage.asset))]{
      title, slug, thumbnail, mainImage, client, archiveMark
    } | order(title asc)[0...4]`,
    { excludeId },
  );
}

export function getGridItems(caseStudyId: string) {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Grid Item" && ${NOT_SKETCH} && ${IN_PROJECT('$id')}] | order(title asc)`,
    { id: caseStudyId },
  );
}

/*
  `parentType` is projected alongside `parentSlug` because tileHref refuses to
  link to a parent that is not itself a Case Study - a Grid Item has no page at
  /work/<slug>, so linking to one produces a 404. Without this field every merch
  tile linked to /portfolio instead, including the ones that do have a project
  page to go to.
*/
export function getMerchItems() {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && category == "Merch & Apparel"]{
      ...,
      ${PROJECT_FIELDS}
    } | order(title asc)`,
  );
}

export function getBlogPosts() {
  return sanityClient.fetch(
    `*[_type == "blogPost" && defined(slug.current)] | order(publishedAt desc){
      ...,
      "body": body[]{_type, children[]{text}}
    }`,
  );
}

export function getBlogPost(slug: string) {
  return sanityClient.fetch(
    /* Blocks live inside the body now (studio/components/slashCommands.ts),
       so their video files are followed there - prose blocks are left as-is. */
    `*[_type == "blogPost" && slug.current == $slug][0]{
      ...,
      mainImage{..., "hasAlpha": asset->metadata.hasAlpha},
      body[]{
        ...,
        _type == "image" => { "hasAlpha": asset->metadata.hasAlpha },
        _type != "block" => { ${VIDEO_FILES}, items[]{ ..., ${VIDEO_FILES} } }
      }
    }`,
    { slug },
  );
}

export async function getRelatedWork(category: string | undefined, limit = 4) {
  if (category) {
    const matched = await sanityClient.fetch(
      `*[_type == "caseStudy" && pageType == "Case Study" && category == $category
         && (defined(thumbnail) || defined(mainImage))]
        | order(title asc)[0...$limit]{
          title, slug, thumbnail, mainImage, archiveMark
        }`,
      { category, limit },
    );
    if (matched.length) return matched;
  }
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Case Study"
       && (defined(thumbnail) || defined(mainImage))]
      | order(title asc)[0...$limit]{
        title, slug, thumbnail, mainImage, archiveMark
      }`,
    { limit },
  );
}

/*
  Every case study, for the footer index - title, slug and category only.

  Memoised for the whole build. The footer is in the layout, so without this
  every one of the site's ~30 pages would run the same query again; one promise
  shared across them all is the same shape lib/animated.ts uses for its per-
  asset cache.

  `category` and `slug.current` are both on the never-mark list in
  lib/sanity.ts, so they come back as clean strings - which matters, because
  one is a grouping key and the other is a URL. That list exists precisely
  because stega marking `category` once broke the Portfolio filters.
*/
let footerWork: Promise<any[]> | null = null;

export function getFooterWork(): Promise<any[]> {
  footerWork ??= sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Case Study" && defined(slug.current)]
      | order(title asc){ title, "slug": slug.current, category }`,
  );
  return footerWork;
}

export function getOtherBlogPosts(excludeSlug: string, limit = 3) {
  return sanityClient.fetch(
    `*[_type == "blogPost" && defined(slug.current) && slug.current != $slug]
      | order(publishedAt desc)[0...$limit]{
        title, slug, thumbnailImage, mainImage, publishedAt, excerpt, category,
        "body": body[]{_type, children[]{text}}
      }`,
    { slug: excludeSlug, limit },
  );
}

export function getSiteSettings() {
  return sanityClient.fetch(`*[_type == "siteSettings"][0]`);
}

/*
  The copy for every step of /contact.

  Returns undefined until the document is created in Studio, and every field on
  it is optional, so the contact template reads each string through `copy()`
  below and falls back to the wording that is live today. That is what makes
  this deployable on its own: nothing changes on the site until someone types
  something.
*/
export function getContactForm() {
  return sanityClient.fetch(`*[_type == "contactForm"][0]`);
}

/*
  `parentType` is fetched alongside the slug because only "Case Study"
  documents get a page at /work/<slug>. Linking a Grid Item to its own slug
  would produce a 404 that reads as a broken site, so a tile only links to a
  parent that is a real case study - or, for a Case Study tile, to itself.
*/
// Everything a tile needs to render, wherever it is rendered. Shared so the
// homepage grid and the Portfolio grid cannot drift into showing different
// things about the same piece of work.
/*
  A PIECE CAN BE PARENTED TO ANOTHER PIECE, AND STILL BELONG TO THE PROJECT.

  Chris: "take some grid items and parent them to their shirt mockup rather
  than to a case study. But those things that still get parented to a shirt
  on the grid will still get parented to the case study because that shirt
  is still parented to the case study."

  Parent Brand has always accepted any caseStudy document, Grid Items
  included - and five pieces already used it that way (the Desperate Foes
  hoodie under the Desperate Foes artwork, under DumpStat). The site read a
  Grid Item parent as "no project", so those five had no link, never
  gathered with DumpStat, and were missing from its case study page.

  So the project is now read THROUGH a piece parent: when the parent is a
  Grid Item, the project is the parent's parent. `pieceParent` keeps the
  piece itself, which is what the merch view uses to put a shirt's alternate
  shots next to it. One level of piece is followed, which is the deepest the
  data goes; a piece of a piece of a piece would read as having no project,
  the same as today.

  Out here rather than as a comment in the GROQ: GROQ takes // comments
  only, and a block comment inside a query fails the whole build.
*/
const VIA_PIECE = `parentBrand->pageType == "Grid Item"`;
const PROJECT_FIELDS = `
  "pieceParent": select(${VIA_PIECE} => parentBrand._ref),
  "parentSlug": select(${VIA_PIECE} => parentBrand->parentBrand->slug.current, parentBrand->slug.current),
  "parentTitle": select(${VIA_PIECE} => parentBrand->parentBrand->title, parentBrand->title),
  "parentType": select(${VIA_PIECE} => parentBrand->parentBrand->pageType, parentBrand->pageType)
`;
// The project a piece belongs to, by id, whichever route it takes there.
const IN_PROJECT = (id: string) => `(parentBrand._ref == ${id} || parentBrand->parentBrand._ref == ${id})`;

/*
  `tileOpaque` is whether the picture the tile shows has real transparency -
  a garment cut out on nothing. select() makes the same choice tileImage()
  makes about which picture to show: the thumbnail when it has an asset, the
  main image otherwise. Not coalesce(), which would fall through to the main
  image's flag whenever the thumbnail's was missing - reading one picture's
  transparency for a tile that shows another. See merchPlacement() in
  lib/tiles.ts for what it decides.

  OUT HERE, NOT INSIDE THE QUERY. GROQ takes // comments and nothing else;
  a block comment inside the template string failed every build with
  "expected '}' following object body", on the homepage, which shares this
  projection.

  projectCredits is the piece's own Credits panel when it has one, else the
  project's it belongs to (or the case study's own), for the museum label's
  line of names - see lib/museumLabel.ts. subBrand groups an offshoot
  brand's pieces when a project gathers (styles in src/scripts/portfolio/).

  headline, subtitle, client, resultStat and the summary as plain text are
  the words on a project's block beside its merch cluster - see
  src/lib/clusterCard.ts. Only case studies have them; on a piece they are
  null and cost nothing.
*/
const TILE = `
  _id,
  title, slug, pageType, thumbnail, mainImage, category, archiveMark, heroTile, orderRank,
  tileSize, homePin,
  tileTreatment, assetType, merchPlacement, medium, year,
  // A grid item that is a video (the Video panel on its Tile tab): it plays in the All view.
  heroVideo, heroVideoSrc,
  // The piece's own credits first (a piece may have its own since December 2026), if they say anything -
  // a field touched and left empty mustn't hide the project's - else its project's.
  "projectCredits": coalesce(select(length(pt::text(creditsText)) > 0 => creditsText), select(${VIA_PIECE} => parentBrand->parentBrand->creditsText, parentBrand->creditsText)),
  subBrand,
  headline, subtitle, client, resultStat, "summaryText": pt::text(summary),
  "tileOpaque": select(
    defined(thumbnail.asset) => thumbnail.asset->metadata.isOpaque,
    mainImage.asset->metadata.isOpaque
  ),
  ${PROJECT_FIELDS}
`;

/*
  Every tile on the Portfolio grid: the projects themselves AND the pieces that
  make them up.

  It used to be Grid Items only, which meant Chris's 13 actual projects were
  absent from the page most people browse. Chateau Seven simply was not on the
  Portfolio grid, and the only route to a project page was the jump button on
  one of its derivative tiles - so a visitor reached "Adelante Barbell Club"
  by way of a photo of a hoodie. That is backwards.

  Case studies sort first. The grid is shuffleable and the order is not sacred,
  but the first screenful is what most people see, and it should be the work
  rather than its offcuts.
*/
/*
  SKETCHES ARE KEPT OFF THE SITE FOR NOW. Chris: "we probably don't want
  these to show up on the portfolio grids just yet, especially considering
  how much extra tileage they are". A sketch is a Grid Item filed under the
  Sketch category (studio/schemaTypes/caseStudy.ts), and every query that
  lists pieces leaves them out with this. Written as a negated match, not
  `category != "Sketch"`, so a piece with no category is never caught by
  how GROQ compares a missing value.
*/
export const NOT_SKETCH = '!(category == "Sketch")';

/*
  The grid items that are only a video - no picture of their own, which
  every other grid shows - for the All view, which shows YouTube's still in
  its place and plays it (LandsView, THE VIDEO WORK, WITH THE REST).
*/
export function getVideoGridItems() {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Grid Item" && ${NOT_SKETCH}
       && !(defined(thumbnail.asset) || defined(mainImage.asset))
       && (defined(heroVideo) || defined(heroVideoSrc))]{${TILE}}
     | order(title asc)`,
  );
}

export function getAllGridItems() {
  return sanityClient.fetch(
    `*[_type == "caseStudy" && pageType in ["Case Study", "Grid Item"] && ${NOT_SKETCH}
       && (defined(thumbnail) || defined(mainImage))]{${TILE}}
     | order(pageType asc, title asc)`,
  );
}

/*
  The homepage work grid.

  Curated first: whatever is in Site Settings → Homepage Work Grid, in that
  order. The picker is the point; everything below is only what happens while
  it is empty.

  The fallback is the CASE STUDIES, not the most recent tiles. Recency was a
  bad default and it showed: with the picker empty the homepage led with a
  DoomWoken GIF standing in for DumpStat and an unfinished Terremoto, because
  those happened to be uploaded last. The projects are the work; a derivative
  tile is a detail from one. If the homepage has to guess, it should guess at
  the projects.

  The filter on the curated list matters: a reference to a deleted document
  resolves to null, and one stale pick would otherwise blow up the map in the
  template.
*/
/*
  How many columns the homepage grid has. Mirrors `.peek__grid` in global.css,
  which is `repeat(4, 1fr)` with a 2-column phone breakpoint - and 4 is a
  multiple of 2, so filling whole rows at 4 fills them at 2 as well.
*/
export const PEEK_COLUMNS = 4;

/** A hero tile occupies two cells, here exactly as on the Portfolio grid. */
export const cellsUsedBy = (items: any[]) =>
  items.reduce((n, item) => n + (item?.heroTile ? 2 : 1), 0);

/*
  Make a list of tiles fill whole rows.

  Pure, exported and tested (scripts/test-peek-grid.mjs) because it is
  arithmetic whose only symptom when wrong is a homepage that looks slightly
  off - nobody opens a bug for "the grid feels ragged", they just think the site
  is a bit amateur.

  Tops up from `filler` first, since a full grid beats a short one. Falls back to
  trimming to the last complete row when there is not enough filler, because a
  shorter tidy grid still beats a ragged full one.
*/
/*
  The image a tile actually SHOWS. The grids render tileImage(), so that is
  what has to be unique - two documents can be perfectly distinct and still put
  the same picture on screen twice.

  Derived from tileImage rather than reaching for the refs itself, so the
  duplicate check can never disagree with what the grid puts on screen.
*/
export const displayedRef = (item: any): string | null =>
  tileImage(item)?.asset?._ref ?? null;

export function fitToRows(items: any[], filler: any[] = [], columns = PEEK_COLUMNS) {
  const cells = cellsUsedBy(items);
  const shortfall = (columns - (cells % columns)) % columns;
  if (shortfall === 0) return items;

  /*
    WHAT FILLER IS ALLOWED TO BE

    This shipped without these rules and Chris caught it on his phone within the
    hour: the homepage showed eight tiles, of which the last was the same
    photograph as the first and the two before it were the same monogram sheet
    as each other - three tiles captioned "ADELANTE BARBELL CLUB" in a row.

    Two causes, and I wrote both.

    A Grid Item may reuse its parent's image; the dataset has eight such pairs.
    I topped up the row from a project's children without checking what those
    children would actually DRAW. Filling a grid with copies of what is already
    in it is worse than the ragged row I set out to fix.

    And the caption is `parentTitle ?? title`, so a child of Adelante is
    captioned "Adelante Barbell Club" whatever picture it carries. My stated
    reason for preferring children - "thematically the same work" - was
    therefore guaranteed to produce repeated captions even with distinct images.
    The rationale was wrong, not just the implementation, so the filler pool is
    now other work rather than children.

    Filler must be:

      not a hero       two cells would overshoot the row it completes
      a new image      compared on displayedRef, because distinct documents can
                       show one picture
      a new caption    what the tile actually says, so the grid never repeats a
                       name - which also stops one brand's children taking the
                       whole last row
  */
  const captionOf = (i: any) => i?.parentTitle ?? i?.title ?? null;
  const seenImages = new Set(items.map(displayedRef).filter(Boolean));
  const seenParents = new Set(items.map(captionOf).filter(Boolean));
  const usable: any[] = [];
  for (const f of filler) {
    if (!f || f.heroTile) continue;
    const ref = displayedRef(f);
    if (!ref || seenImages.has(ref)) continue;
    const parent = captionOf(f);
    if (parent && seenParents.has(parent)) continue;
    seenImages.add(ref);
    if (parent) seenParents.add(parent);
    usable.push(f);
    if (usable.length === shortfall) break;
  }
  if (usable.length === shortfall) return [...items, ...usable];

  const keep = cells - (cells % columns);
  if (keep === 0) return items;
  const trimmed: any[] = [];
  for (const item of items) {
    if (cellsUsedBy([...trimmed, item]) > keep) break;
    trimmed.push(item);
  }
  return trimmed.length ? trimmed : items;
}

/** The case study row under the homepage band (Site Settings > Homepage): the projects Chris picked, in his order. */
export async function getHomeCaseStudies() {
  const picked: any[] | null = await sanityClient.fetch(
    `*[_type == "siteSettings"][0].homeCaseStudies[]->{${TILE}}`,
  );
  return (picked ?? []).filter((item) => item && (item.mainImage || tileImage(item))).slice(0, 5);
}

/** Projects by id, in the order asked (Home's row of case studies, picked on Home in Pages). */
export async function getWorkByIds(ids: string[]) {
  if (!ids.length) return [];
  const found: any[] = (await sanityClient.fetch(`*[_type == "caseStudy" && _id in $ids]{${TILE}}`, {ids})) ?? [];
  return ids.map((id) => found.find((f) => f._id.replace(/^drafts\./, '') === id)).filter((f) => f && (f.mainImage || tileImage(f)));
}

export async function getFeaturedWork(limit = 8) {
  const curated: any[] | null = await sanityClient.fetch(
    `*[_type == "siteSettings"][0].featuredWork[]->{${TILE}}`,
  );
  // tileImage, so a pick whose Grid Thumbnail is an empty shell is kept and
  // drawn from its Main Project Image, instead of counting as a tile and
  // rendering blank. See lib/image.ts.
  const picked = (curated ?? []).filter((item) => item && tileImage(item));
  // A curated list is a decision, so it is shown exactly as picked - ragged
  // last row included. Only the automatic fallback gets tidied below.
  if (picked.length) return picked;

  const studies: any[] = await sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Case Study"
       && (defined(thumbnail) || defined(mainImage))]
      | order(title asc)[0...$limit]{${TILE}}`,
    { limit },
  );

  /*
    Fill the last row.

    The grid is four columns, and there are now five case studies - Chris
    deleted "More Kilos, Less Egos", which was a placeholder shirt for Adelante
    Barbell Club. Five tiles in four columns is a full row and then one orphan
    sitting alone against three empty cells, which reads as a broken grid rather
    than as a short one.

    My first version topped up from the children of the projects already shown,
    on the reasoning that they are thematically the same work. That was wrong,
    and Chris caught it on his phone within the hour: the homepage rendered the
    same photograph twice and the same monogram sheet twice, under three
    consecutive captions reading "ADELANTE BARBELL CLUB".

    Two reasons children are the wrong pool, and the second kills the idea
    outright:

      - a Grid Item may reuse its parent's image, and eight such pairs exist in
        this dataset, so the filler was often a copy of a tile already on screen
      - the caption is `parentTitle ?? title`, so a child of Adelante is
        CAPTIONED "Adelante Barbell Club" whatever picture it carries

    So the pool is other work, and fitToRows enforces a distinct image and a
    distinct caption on top of that. A pool rather than an exact count, because
    those two rules reject candidates and the query cannot know in advance how
    many will survive.

    If not enough survives, the list is TRIMMED to a whole number of rows
    instead. A shorter tidy grid beats a full ragged one, and the Portfolio link
    sits right beside the heading.
  */
  const shortfall =
    (PEEK_COLUMNS - (cellsUsedBy(studies) % PEEK_COLUMNS)) % PEEK_COLUMNS;
  if (shortfall === 0) return studies;

  const pool: any[] = await sanityClient.fetch(
    `*[_type == "caseStudy" && pageType == "Grid Item" && ${NOT_SKETCH}
       && (defined(thumbnail) || defined(mainImage))
       && !(parentBrand._ref in $shown) && !(parentBrand->parentBrand._ref in $shown)]
      | order(title asc)[0...24]{${TILE}}`,
    { shown: studies.map((s) => s._id).filter(Boolean) },
  );

  return fitToRows(studies, pool ?? []);
}
