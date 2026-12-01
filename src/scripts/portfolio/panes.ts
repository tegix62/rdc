/*
  THE VIEWS, IN PLACE. Chris: "I don't think the views need to be separate
  pages". All (Lands) and Type/Lettering are panes of this page beside the
  grid (Brand Identity, Merch); the toolbar shows one and hides the
  others - display:none, so a hidden view's pictures wait unloaded - and
  the address names the one shown (?view=all, ?view=type; none for the
  grid, which writes its own). In place (replaceState): Back leaves the
  portfolio, as it always has.

  Each view re-measures itself when shown: the grid's and Lands' resize
  observers hear their width arrive, and Type/Lettering's row arrows
  listen for 'pf-pane'.
*/
const root = document.documentElement;
const paneOf = () => root.dataset.pfPane ?? 'grid';
let switching = false;

function showPane(pane: string) {
  const was = paneOf();
  if (pane === was) return;
  // Leaving the grid, it is put back at rest - Brand Identity, nothing
  // open - so coming back to it by any button starts clean.
  if (was === 'grid') {
    switching = true;
    document.querySelector<HTMLElement>('.pf-btn[data-filter="*"]')?.click();
    switching = false;
  }
  root.dataset.pfPane = pane;
  document.querySelectorAll<HTMLElement>('.pf-pane').forEach((el) => el.classList.toggle('is-away', (el.dataset.pane ?? 'grid') !== pane));
  document.querySelectorAll<HTMLElement>('.pf-group--arrange').forEach((el) => el.classList.toggle('is-away', el.dataset.for !== pane));
  document.querySelectorAll<HTMLElement>('.pf-btn[data-pane]').forEach((b) => b.classList.toggle('is-active', b.dataset.pane === pane));
  if (pane !== 'grid') document.querySelectorAll('.pf-btn[data-filter]').forEach((b) => b.classList.remove('is-active'));
  const url = new URL(location.href);
  if (pane === 'grid') url.searchParams.delete('view');
  else url.searchParams.set('view', pane);
  // The view left takes its own words out of the address with it.
  if (was === 'all') ['seed', 'open', 'mode', 'v'].forEach((k) => url.searchParams.delete(k));
  if (was === 'grid') ['open', 'project'].forEach((k) => url.searchParams.delete(k));
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  dispatchEvent(new Event('pf-pane'));
}

document.querySelectorAll<HTMLElement>('.pf-btn[data-pane]').forEach((b) => b.addEventListener('click', () => showPane(b.dataset.pane!)));
// A grid button (Brand Identity, Merch) brings the grid back first; its
// own handler then does what it always did.
document.querySelectorAll<HTMLElement>('.pf-btn[data-filter]').forEach((b) =>
  b.addEventListener(
    'click',
    () => {
      if (!switching && paneOf() !== 'grid') showPane('grid');
    },
    {capture: true},
  ),
);
