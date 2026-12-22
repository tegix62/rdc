import {stripStegaKey} from './stega';

/*
  A BUTTON's link, as typed or pasted. One reading of it for the site, the Pages tool and the field in Studio, so what
  the tool takes and what the site draws cannot disagree. A page here starts with / (or # for a place on the page); an
  address without its https:// gets one, and an email address becomes a mailto:. Anything else (javascript: above all)
  is no link, and the site draws no button.
*/
export function buttonLink(value: unknown): string | null {
  const v = stripStegaKey(value).trim();
  if (!v || /\s/.test(v)) return null;
  if (/^(\/(?![/\\])|#)/.test(v) || /^(https?:\/\/|mailto:|tel:)[^/]/i.test(v)) return v;
  if (/^[^@:/]+@[^@:/]+\.[a-z]{2,}$/i.test(v)) return `mailto:${v}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#].*)?$/i.test(v)) return `https://${v}`;
  return null;
}

/** Why a link will not work, in words for the field; null when it will, or when there is none yet. */
export const buttonProblem = (value: unknown): string | null =>
  stripStegaKey(value).trim() && !buttonLink(value) ? 'Start with / for a page here, or paste a full address.' : null;

/** A button's words, one line. */
export const buttonWords = (value: unknown): string => (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim();
