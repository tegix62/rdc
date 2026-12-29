/* Arrow-key navigation on the portfolio grid: a visible highlight moves
   through the tiles, Enter does what a click on the picked tile does. */
export function startKeys(grid: HTMLElement, perRow: () => number) {
  // Arrow-key navigation: move a visible highlight through the grid.
  let cursor = -1;
  function visibleItems(): HTMLElement[] {
    return Array.from(grid.querySelectorAll<HTMLElement>('.pf-item'))
      .filter((el) => el.style.display !== 'none' && !el.classList.contains('isotope-hidden'));
  }
  function setCursor(i: number) {
    const items = visibleItems();
    if (!items.length) return;
    items.forEach((el) => el.classList.remove('pf-item--focus'));
    cursor = Math.max(0, Math.min(i, items.length - 1));
    const item = items[cursor];
    item.classList.add('pf-item--focus');
    item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
    // Alt+Left is Back, and the rest are the browser's too.
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // Another view of the portfolio is showing: the keys scroll the page.
    if (!grid.getClientRects().length) return;
    // A focused button or link keeps its own Enter.
    if (e.key === 'Enter' && (e.target as HTMLElement).closest('a, button')) return;
    const items = visibleItems();
    if (!items.length) return;
    // Tiles in a row as the visitor sees it: live, zoom included, and the
    // merch view's tiles span two columns.
    const c = perRow();
    if (e.key === 'ArrowRight') { e.preventDefault(); setCursor(cursor + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setCursor(cursor - 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(cursor + c); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(cursor - c); }
    else if (e.key === 'Enter' && cursor >= 0 && cursor < items.length) {
      e.preventDefault();
      const item = items[cursor];
      // The end tile is a button: its link does the work. Any other tile opens,
      // as on a click (never its first link, which may be a collaborator's).
      ((item.classList.contains('pf-end') && item.querySelector('a')) || item).click();
    }
  });
}
