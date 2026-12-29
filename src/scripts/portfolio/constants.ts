/* The portfolio grid's category filter, shared by the page and its modules. */
export const MERCH_FILTER = '.merch-apparel';

/** What kind of tile this is, for sizing and ordering a gathered set: 0 merch, 1 a logo or wordmark (marked as one in
    Studio, or twice as wide as tall), 2 anything else. */
export const tileKind = (el: HTMLElement) =>
  el.matches(MERCH_FILTER) ? 0 : el.classList.contains('pf-item--mark') || el.dataset.wide !== undefined ? 1 : 2;
