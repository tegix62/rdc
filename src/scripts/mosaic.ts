/*
  THE MOSAIC BLOCK, IN THE BROWSER (src/components/Mosaic.astro).

  Lays each block's pictures into the one screen with src/lib/layout/mosaic.ts
  and lays them again, round the picture, when one is clicked. Clicking it
  again or pressing Escape goes back. The layout follows the screen (a
  resize, a phone turned sideways); the block never runs past its height.
*/
import {mosaicLayout, type MosaicPiece} from '../lib/layout/mosaic';
import {eachBlock, openOne, place, type Side} from './open-one';

const PHONE_MAX = 768;

/* The window is the block's own: Pages draws these in a frame of its own (studio/tools/pages/site). */
export function setUp(block: HTMLElement) {
  const win = block.ownerDocument.defaultView ?? window;
  const stage = block.querySelector<HTMLElement>('.mosaic__stage');
  if (!stage) return;
  const tiles = [...stage.querySelectorAll<HTMLButtonElement>('.mosaic__tile')];
  if (!tiles.length) return;
  const byId = new Map(tiles.map((t) => [t.dataset.piece ?? '', t]));
  const pieces: MosaicPiece[] = tiles.map((t) => ({id: t.dataset.piece ?? '', aspect: Number(t.dataset.aspect) || 1}));

  const lay = (open: string | null, side: Side) => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const boxes = mosaicLayout(pieces, {width, height, phone: win.innerWidth < PHONE_MAX, open, side});
    for (const box of boxes) {
      const t = byId.get(box.id);
      if (!t) continue;
      place(t, box, box.id === open);
    }
    stage.classList.add('is-laid');
    block.toggleAttribute('data-open', open !== null);
  };

  const again = openOne({stage, tiles, lay, keys: block.ownerDocument});
  let lastW = 0;
  let lastH = 0;
  new win.ResizeObserver(() => {
    if (stage.clientWidth === lastW && stage.clientHeight === lastH) return;
    lastW = stage.clientWidth;
    lastH = stage.clientHeight;
    again();
  }).observe(stage);
}

eachBlock('[data-mosaic]', setUp);
