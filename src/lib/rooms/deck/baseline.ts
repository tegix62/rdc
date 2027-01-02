/*
  Whole baselines in rooms (browser only; blocks spec §0). The baseline is half
  a lattice unit below the top of a frame (.fr, 62 units wide) or a phone page
  (.ph, 32). Room line heights are already whole baselines; what the CSS cannot
  know is where inside a line a font's baseline falls, since browsers round a
  font's ascent and descent to whole pixels. So each block of text has its
  first baseline measured with a zero-height probe (as posts do,
  lib/layout/postBaseline.ts) and is moved onto the nearest baseline with
  `translate`, which moves nothing else. Sketch tiles, the video, buttons and
  the video link keep their places.
*/

import {composeParagraph} from '../../compose/paragraph.ts';
import hyphen from 'hyphen/en-us/index.js'; // the full path: Node loads this file too
const {hyphenateSync} = hyphen;

/** The running words of a room: their line breaks are chosen by the composer the blog uses, before they are snapped. */
const WORDS = '.fr .t p, .ph .c6 > p, .ph .pcover div > p:not([class])';

const SKIP = '.cell, .pc, .slotm, .pmed, .vid, .pvid, button, a.vlink';

const ownText = (el: Element): Text | undefined =>
  [...el.childNodes].find((n): n is Text => n.nodeType === 3 && !!n.textContent?.trim());

/** Every line of room text under `root` onto the baseline of its frame. Safe to run again: it clears its own moves first. */
export function fitRoomBaselines(root: HTMLElement): void {
  for (const p of root.querySelectorAll<HTMLElement>(WORDS)) if (p.clientWidth) composeParagraph(p, hyphenateSync);
  for (const fr of root.querySelectorAll<HTMLElement>('.fr, .ph')) {
    /* the strip across the top of a page is one line of words and buttons (display: contents, so its children move): all
       of them move together, by the first word's move */
    const strips = [...fr.querySelectorAll<HTMLElement>('.strip')];
    const stripKids = strips.flatMap((st) => [...st.children] as HTMLElement[]);
    const els = [...fr.querySelectorAll<HTMLElement>('*')].filter((el) => ownText(el) && !el.closest(SKIP) && !el.closest('.strip'));
    for (const el of [...els, ...stripKids]) el.style.translate = '';
    const box = fr.getBoundingClientRect();
    // a client page is the window: its drawing is scaled to fit, so the unit is the smaller of the two ratios
    const b = (fr.classList.contains('fr') ? Math.min(box.width / 62, box.height / (fr.classList.contains('std') ? 41 : 35)) : box.width / 32) / 2;
    if (!(b > 0)) continue;
    const moves = new Map<HTMLElement, number>();
    const moveOf = (el: HTMLElement): number => {
      if (/^inline/.test(getComputedStyle(el).display) || !el.getClientRects().length) return 0;
      const p = document.createElement('i');
      p.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline';
      el.insertBefore(p, ownText(el)!);
      const y = p.getBoundingClientRect().bottom - box.top;
      p.remove();
      /* words under a heading keep their distance from it: snapped from where the heading's move would take them, or the
         gap would be a baseline more under one heading than under another */
      const over = el.closest('.fr .t')?.previousElementSibling as HTMLElement | null | undefined;
      const carried = (over?.matches('h2.h') && moves.get(over)) || 0;
      const d = Math.round((y + carried) / b + 0.01) * b - y;
      /* A line pinned to the bottom of its piece (a quote's author) must not be pushed out of it: the piece clips, so a
         move down past its bottom cuts the letters off (Firefox, 15 Dec). Move it up to the baseline above instead. */
      const piece = el.closest<HTMLElement>('[data-piece]');
      if (d > 0 && piece && el.getBoundingClientRect().bottom + d > piece.getBoundingClientRect().bottom + 0.5) return d - b;
      return d;
    };
    for (const el of els) moves.set(el, moveOf(el));
    /* Two lines one under the other can each go to their nearest baseline and meet: the lower one then takes the baseline below,
       or, with no room left in its piece, the upper one the baseline above. */
    for (const el of els) {
      const up = el.previousElementSibling as HTMLElement | null;
      if (!up || !moves.has(up) || /^inline/.test(getComputedStyle(up).display + getComputedStyle(el).display) || !el.getClientRects().length) continue;
      const u = up.getBoundingClientRect();
      const e = el.getBoundingClientRect();
      if (e.left >= u.right || u.left >= e.right) continue;
      if (u.bottom - e.top > b / 2) continue; // words in columns: a paragraph split over two has one box round both in Safari
      const closer = Math.min(u.bottom - e.top, 0) + moves.get(up)! - moves.get(el)!;
      if (closer <= b / 2) continue;
      const piece = el.closest<HTMLElement>('[data-piece]');
      if (piece && e.bottom + moves.get(el)! + b > piece.getBoundingClientRect().bottom + 0.5) moves.set(up, moves.get(up)! - b);
      else moves.set(el, moves.get(el)! + b);
    }
    for (const st of strips) {
      const first = [...st.querySelectorAll<HTMLElement>('*')].find((el) => ownText(el) && !/^inline/.test(getComputedStyle(el).display));
      if (first) { const d = moveOf(first); for (const k of st.children) moves.set(k as HTMLElement, d); }
    }
    for (const [el, d] of moves) if (Math.abs(d) > 0.05) el.style.translate = `0 ${d.toFixed(2)}px`;
  }
}

/** Fit now, again once the fonts are in, and whenever the room's width changes. */
export function watchRoomBaselines(root: HTMLElement): void {
  fitRoomBaselines(root);
  document.fonts?.ready.then(() => fitRoomBaselines(root));
  if (typeof ResizeObserver !== 'undefined') {
    let w = -1;
    /* refit on the next frame, not inside the observer: moving lines while it reports made WebKit warn of a resize loop */
    new ResizeObserver(() => { if (root.clientWidth !== w) { w = root.clientWidth; requestAnimationFrame(() => fitRoomBaselines(root)); } }).observe(root);
  }
}
