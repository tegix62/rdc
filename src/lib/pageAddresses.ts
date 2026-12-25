/*
  The addresses a `page` document cannot take: every top-level file and folder in src/pages, public and functions,
  every address public/_redirects sends elsewhere, and /ms-paint (removed at Chris's request; its document is kept).
  src/pages/[slug].astro draws a page at any other address, and Pages will not publish one of these for a new page.
  scripts/test-page-addresses.mjs compares this list with those folders, so a new file cannot be forgotten.
*/
export const TAKEN_ADDRESSES: ReadonlySet<string> = new Set([
  // src/pages
  '404', 'about', 'blog', 'collage', 'contact', 'image-license-info', 'index', 'merchfolio', 'portfolio', 'privacy-policy',
  'robots.txt', 'room-shell', 'rss.xml', 'sitemap.xml', 'style-guide', 'video', 'work',
  // public
  '_headers', '_redirects', '_routes.json', 'parallax-demo', 'parts', 'rooms-admin', 'sw.js', 'vendor',
  // functions
  '_middleware', 'api', 'for', 'img',
  // public/_redirects
  'case-studies', 'catalog', 'hello', 'home2026', 'merch-portfolio', 'next', 'portfolio-copy-3', 'post', 'project', 'turbo',
  // the home page's own document, the build's files, and the page Chris had removed
  'home', '_astro', 'ms-paint',
]);

/* One path segment of letters, digits, - and _ (a slash or a dot would be another route, or a file), and not taken. */
export const addressFree = (slug: unknown): slug is string =>
  typeof slug === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(slug) && !TAKEN_ADDRESSES.has(slug.toLowerCase());

/* The page documents the site draws at their own address: each free address once. A bad one is left out, never an error. */
export const freeAddresses = (rows: {slug?: unknown}[]): string[] => [...new Set(rows.map((r) => r.slug).filter(addressFree))];
