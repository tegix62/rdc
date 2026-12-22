/*
  Embeds in a blog post or on a page - a Bandcamp player, a Spotify track, a SoundCloud set.

  Chris pastes the embed code a service gives him (or just its link) into an
  Embed block, added with /embed. That code is NEVER put on the page as-is.
  It is read for one thing - the iframe's src - and the page gets an iframe
  this file writes itself, from a short list of hosts. So a pasted <script>,
  an onload= handler, or a src from anywhere unexpected renders nothing.

  YouTube and Vimeo are deliberately NOT on the list. Those already have a
  proper home - the Video block (/video) - which shows a poster and loads the
  player only when someone presses play, so no third party runs on the page
  until a visitor chooses it. The Studio field says so when one is pasted.

  Embeds here load lazily (loading="lazy"): the service is contacted when the
  visitor scrolls near the player, not on page load. Not a facade - a 42px
  audio player behind a "press to load" button would need two presses to
  play anything - but nothing is fetched for a visitor who never gets there.

  Shared with the Studio field's validation (studio/schemaTypes/embed.ts),
  so the warning while writing and what the site accepts cannot disagree.
*/

export const EMBED_HOSTS: Record<string, string> = {
  'bandcamp.com': 'Bandcamp',
  'open.spotify.com': 'Spotify',
  'w.soundcloud.com': 'SoundCloud',
  'embed.music.apple.com': 'Apple Music',
};

export const VIDEO_HOSTS = [
  'youtube.com', 'www.youtube.com', 'youtu.be', 'youtube-nocookie.com',
  'www.youtube-nocookie.com', 'vimeo.com', 'player.vimeo.com',
];

export type Embed = { src: string; height: number; title: string; service: string };

const DEFAULT_HEIGHT = 152;

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The src a paste points at: an iframe's src, or the paste itself if it is a bare URL. */
export function embedSrc(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  const text = code.trim();
  if (!text) return null;
  const iframe = /<iframe\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/i.exec(text);
  const raw = iframe ? decode(iframe[2]) : /^https?:\/\/\S+$/i.test(text) ? text : null;
  return raw ? raw.trim() : null;
}

/** Why a paste will not render, in words for the Studio field; null when it will. */
export function embedProblem(code: unknown): string | null {
  const src = embedSrc(code);
  if (!src) return 'Paste the embed code (it starts with <iframe) or the player link.';
  let url: URL;
  try { url = new URL(src); } catch { return 'That link could not be read.'; }
  if (url.protocol !== 'https:') return 'The player link has to start with https://';
  if (VIDEO_HOSTS.includes(url.hostname)) {
    return 'YouTube and Vimeo go in a Video block instead (/video) - it loads the player only when someone presses play.';
  }
  if (!EMBED_HOSTS[url.hostname]) {
    return `Embeds can come from ${Object.values(EMBED_HOSTS).join(', ')}. This one is from ${url.hostname}.`;
  }
  return null;
}

/** The width a pasted player was made for, in px (its iframe's own), or null when it says none. */
export function embedWidth(code: unknown): number | null {
  const tag = /<iframe\b[^>]*>/i.exec(typeof code === 'string' ? code : '')?.[0] ?? '';
  const m = /[\s;"']width\s*:\s*(\d+)px/i.exec(tag) ?? /\swidth\s*=\s*["']?(\d+)(?![\d%])/i.exec(tag);
  return m ? Number(m[1]) : null;
}

/** A paste turned into what the page renders, or null if it will not render. */
export function parseEmbed(code: unknown): Embed | null {
  if (embedProblem(code)) return null;
  const text = String(code);
  const src = embedSrc(code)!;
  const host = new URL(src).hostname;

  const styleH = /height\s*:\s*(\d+)\s*px/i.exec(/<iframe\b[^>]*\bstyle\s*=\s*(["'])(.*?)\1/i.exec(text)?.[2] ?? '');
  const attrH = /<iframe\b[^>]*\bheight\s*=\s*(["']?)(\d+)\1/i.exec(text);
  const h = Number(styleH?.[1] ?? attrH?.[2] ?? DEFAULT_HEIGHT);
  const height = Math.min(1000, Math.max(40, Number.isFinite(h) ? h : DEFAULT_HEIGHT));

  // The fallback link inside the iframe is the best name there is ("The Kids -
  // Live In London by Mark Kozelek"); an iframe needs a title for screen readers.
  const inner = /<iframe\b[^>]*>([\s\S]*?)<\/iframe>/i.exec(text)?.[1] ?? '';
  const linkText = decode(inner.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  const titleAttr = /<iframe\b[^>]*\btitle\s*=\s*(["'])(.*?)\1/i.exec(text)?.[2];
  const service = EMBED_HOSTS[host];
  const title = (titleAttr ? decode(titleAttr) : linkText) || `${service} player`;

  return { src, height, title, service };
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/*
  The markup for a parsed embed. Every value is escaped; nothing from the paste
  is passed through raw.

  No sandbox attribute. The services' own embed codes do not use one, the
  host list above is what keeps a stranger's frame off the page, and a sandbox
  that turned out to block a player's audio could not be checked from where
  this was built (bandcamp.com is unreachable there). Add one back only after
  watching each listed player still play inside it.
*/
export function embedHtml(e: Embed): string {
  return (
    `<figure class="embed embed--${esc(e.service.toLowerCase().replace(/\s+/g, '-'))}">` +
    `<iframe src="${esc(e.src)}" title="${esc(e.title)}" style="height:${e.height}px" ` +
    `loading="lazy" referrerpolicy="strict-origin-when-cross-origin" ` +
    `allow="autoplay; encrypted-media; clipboard-write"></iframe>` +
    `</figure>`
  );
}
