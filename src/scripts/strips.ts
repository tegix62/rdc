/*
  The scroll mark under a strip of pictures (Sections.astro, StripRule.astro). `doc`: the page, or the frame Pages
  draws it in (studio/tools/pages/site).
*/
const ROWS = '.media-row__items.is-strip';

function wire(row: HTMLElement) {
  const win = row.ownerDocument.defaultView ?? window;
  /*
    The rule lives at the top of the block, not beside the row.

    This used to read row.parentElement, which was the same thing until a
    Media Row could be wrapped in a panel - then the row's parent is the
    panel and the rule is the panel's sibling, so the lookup returned null
    and the whole indicator silently never wired. Chris found it: a row of
    four clips that scrolled with nothing at all saying so.

    Going up to the block and back down is what both shapes have in common,
    and it stays true if anything else is ever wrapped around a row.
  */
  const rule = row
    .closest('.work-section')
    ?.querySelector<HTMLElement>(':scope > .strip-rule');
  if (!rule) return;

  let queued = false;
  const measure = () => {
    queued = false;
    const travel = row.scrollWidth - row.clientWidth;
    // Nothing to scroll: a row whose plates fit is an ordinary row, and an
    // indicator on it would be a control for a thing that cannot move.
    if (travel <= 1) {
      rule.classList.remove('is-active');
      return;
    }
    rule.classList.add('is-active');
    rule.style.setProperty('--strip-f', String(row.clientWidth / row.scrollWidth));
    rule.style.setProperty('--strip-p', String(row.scrollLeft / travel));
  };

  /*
    rAF-throttled rather than debounced: a scroll indicator that arrives
    after the gesture has finished is worse than none, because it contradicts
    what the thumb is for. Same treatment the Portfolio grid's resize handler
    uses.
  */
  const schedule = () => {
    if (queued) return;
    queued = true;
    win.requestAnimationFrame(measure);
  };

  row.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule, { passive: true });
  /*
    Images carry width and height so the row's width is known before they
    arrive, but a late-decoding image can still nudge it, and the strip only
    exists below 40rem where a re-measure costs nothing.
  */
  win.addEventListener('load', schedule);
  measure();
}

export const wireStrips = (doc: Document): void => doc.querySelectorAll<HTMLElement>(ROWS).forEach(wire);
