/*
  THE LINKS IN THE HEADER AND THE FOOTER, as Site Settings holds them. Until a list is changed there it is the one below.
  One reading of them for the site and the Site tab, so they cannot disagree.
*/
import {buttonLink} from './button';
import {stripStegaKey} from './stega';

export type SiteLink = {_key: string; label: string; link: string};

const list = (rows: [string, string][]): SiteLink[] => rows.map(([label, link]) => ({_key: label.toLowerCase(), label, link}));
export const HEADER_LINKS = list([['Portfolio', '/portfolio?view=all'], ['About', '/about'], ['Video', '/video']]);
export const FOOTER_LINKS = list([
  ['Portfolio', '/portfolio'], ['Merch', '/merchfolio'], ['Collage', '/collage'], ['Video', '/video'],
  ['Blog', '/blog'], ['About', '/about'], ['Contact', '/contact'],
]);
export const HEADER_BUTTON = 'Contact';
export const FOOTER_BUTTON = 'Get in Touch';

const own = (settings: any, field: 'headerLinks' | 'footerLinks', first: SiteLink[]): any[] =>
  Array.isArray(settings?.[field]) ? settings[field] : first;

/** The links to draw: one with no words, or a link that is none, is left out. `/contact` goes where Contact goes (a form elsewhere, if one is set). */
export function linksOf(settings: any, field: 'headerLinks' | 'footerLinks', contactUrl = '/contact'): {label: string; href: string}[] {
  return own(settings, field, field === 'headerLinks' ? HEADER_LINKS : FOOTER_LINKS).flatMap((l) => {
    const href = buttonLink(l?.link);
    return href && stripStegaKey(l.label).trim() ? [{label: l.label, href: href === '/contact' ? contactUrl : href}] : [];
  });
}

export const headerButton = (settings: any): string => (stripStegaKey(settings?.headerButton).trim() ? settings.headerButton : HEADER_BUTTON);
export const footerButton = (settings: any): string => (stripStegaKey(settings?.footerButton).trim() ? settings.footerButton : FOOTER_BUTTON);

const path = (href: string) => { const p = href.split(/[?#]/)[0]; return p === '/' ? '/' : p.replace(/\/+$/, ''); };
/** The page being looked at is the one this link goes to. Every view of the portfolio is the Portfolio page. */
export const isHere = (href: string, here: string): boolean =>
  href.startsWith('/') && (path(href) === path(here) || (path(href) === '/portfolio' && path(here) === '/portfolio/up-close'));
