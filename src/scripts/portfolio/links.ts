/*
  SHAREABLE LINKS on the portfolio grid: the address follows what is shown
  (?view=, ?open=), and arriving at such an address replays it. Moved out of
  src/pages/portfolio.astro; the page calls startLinks() once the grid is
  laid out.
*/
import {MERCH_FILTER, TYPE_FILTER} from './constants';

export function startLinks(grid: HTMLElement, PROJECT: string | null) {
  /*
    SHAREABLE LINKS. THE ADDRESS BAR SAYS WHAT IS ON SCREEN.

    Chris wants to send a creative director straight to his merch, or to
    one shirt with its project gathered round it - "as long as it stays
    speedy". So the page keeps its address in step with the view and the
    open piece:

      /portfolio?view=merch                     the Merch & Apparel view
      /portfolio?view=merch&open=more-kilos-tee that shirt, opened, gathered
      /portfolio?view=brand                     a plain filter works too

    and arriving at such an address puts the page in that state.

    SPEED. replaceState, not pushState: the address changes in place, so
    browsing forty pieces does not leave forty entries for Back to walk
    through - Back leaves the portfolio, as it always has. It runs once per
    frame at most, after the click has done its work, and compares before
    writing, so a click that changes nothing writes nothing. Nothing is
    fetched and nothing is laid out; the cost is a string comparison.

    A piece is named by its slug, which reads as words in an email; the
    Sanity id is the fallback for a piece without one.
  */
  const NAME_OF: Record<string, string> = {
    [MERCH_FILTER]: 'merch',
    [TYPE_FILTER]: 'type',
    '.brand-identity': 'brand',
  };
  const filterNamed = (name: string) =>
    Object.keys(NAME_OF).find((f) => NAME_OF[f] === name) ??
    (/^[a-z0-9-]+$/.test(name) ? `.${name}` : null);
  const keyOf = (el: HTMLElement) => el.dataset.slug || el.dataset.piece || null;

  const writeLink = () => {
    // The address is the grid's only while the grid is the view shown.
    if ((document.documentElement.dataset.pfPane ?? 'grid') !== 'grid') return;
    const url = new URL(window.location.href);
    const active = Array.from(document.querySelectorAll<HTMLElement>('.pf-btn[data-filter].is-active'))
      .map((b) => b.dataset.filter!)
      .filter((f) => f !== '*');
    if (active.length) url.searchParams.set('view', active.map((f) => NAME_OF[f] ?? f.replace(/^\./, '')).join(','));
    else url.searchParams.delete('view');
    const open = grid.querySelector<HTMLElement>('.pf-item.is-expanded');
    const key = open ? keyOf(open) : null;
    if (key) url.searchParams.set('open', key);
    else url.searchParams.delete('open');
    // The homepage's arrival hint is spent once the visitor is steering;
    // the open piece now says the same thing more precisely.
    url.searchParams.delete('project');
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
  };
  let linkQueued = false;
  const queueLink = () => {
    if (linkQueued) return;
    linkQueued = true;
    requestAnimationFrame(() => {
      linkQueued = false;
      writeLink();
    });
  };

  /*
    ARRIVING ON A SHARED LINK. The view first, at once - it is a button
    press, and the tiles can be filtered before anything has been placed.
    The open piece after the same 1200ms the homepage's ?project= waits,
    for the same reason: gather() anchors to where the tile sits, so
    masonry has to have put it somewhere first.
  */
  const ARRIVE = new URLSearchParams(window.location.search);
  const ARRIVE_VIEW = ARRIVE.get('view');
  const ARRIVE_OPEN = ARRIVE.get('open');
  // ?view=all or ?view=type is another pane of this page (see THE VIEWS,
  // IN PLACE): its link is that view's to replay, not the grid's.
  const ON_GRID = (document.documentElement.dataset.pfPane ?? 'grid') === 'grid';
  if (ON_GRID && ARRIVE_VIEW) {
    for (const name of ARRIVE_VIEW.split(',')) {
      const f = filterNamed(name.trim());
      const btn = f ? document.querySelector<HTMLElement>(`.pf-btn[data-filter="${f}"]`) : null;
      if (btn && !btn.classList.contains('is-active')) btn.click();
    }
  }
  if (ON_GRID && ARRIVE_OPEN && !PROJECT) {
    window.setTimeout(() => {
      const all = Array.from(grid.querySelectorAll<HTMLElement>('.pf-item'));
      const shown = (el: HTMLElement) => el.style.display !== 'none';
      let tile = all.find((el) => keyOf(el) === ARRIVE_OPEN || el.dataset.piece === ARRIVE_OPEN);
      /*
        A closeup parented to a shirt waits under it in the Merch view, so
        a link to the closeup opens its shirt, which brings it out. Anything
        else that is filtered away leaves the grid as it is - the same quiet
        failure as a ?project= that matches nothing.
      */
      if (tile && !shown(tile) && tile.dataset.pieceParent) {
        tile = all.find((el) => el.dataset.piece === tile!.dataset.pieceParent);
      }
      if (!tile || !shown(tile)) return;
      tile.scrollIntoView({block: 'center', behavior: 'instant' as ScrollBehavior});
      tile.querySelector('img')?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    }, 1200);
  }
  // Registered after arrival, so replaying a link does not rewrite it
  // half-way; from here on every click and key brings the address up to date.
  document.addEventListener('click', queueLink);
  document.addEventListener('keyup', queueLink);
}
