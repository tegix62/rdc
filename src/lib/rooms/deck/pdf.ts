/*
  SAVE AS PDF: the pages Present shows, every one, a sheet each, handed to the browser's own print window ("Save as PDF" is
  there). The sheets' size and what stays off paper are room.css's ("on paper").

  `doc` holds the room's stylesheet: the frame Present is drawn in, or a tab of its own. Gives back false when a picture did
  not load, and then nothing is printed.
*/
import {fitRoomBaselines} from './baseline.ts';
import {renderPages, type Ctx} from './render.ts';
import type {Page} from './types.ts';

export async function printPages(doc: Document, pages: Page[], ctx: Ctx, title: string, pictures: (root: HTMLElement) => Promise<unknown>[]): Promise<boolean> {
  const win = doc.defaultView!;
  doc.querySelector('.room-print')?.remove();
  const root = doc.createElement('div');
  root.className = 'room room-print';
  // read into a page of its own first: a picture there is not fetched until it may be
  const drawn = new DOMParser().parseFromString(`<div class="room-deck">${renderPages(pages, {...ctx, pdf: undefined, paper: true})}</div>`, 'text/html');
  for (const img of drawn.images) img.loading = 'eager';
  root.append(doc.adoptNode(drawn.body.firstElementChild!));
  const got = pictures(root);
  doc.body.append(root);
  try {
    await Promise.all(got);
    await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode()));
  } catch {
    root.remove();
    return false;
  }
  // the type's own files are asked for when words in it are first drawn
  await doc.fonts.ready;
  fitRoomBaselines(root);
  // the file is named after the window's title
  const top = win.parent.document, was = top.title;
  doc.title = top.title = title;
  win.addEventListener('afterprint', () => { top.title = was; if (win !== win.parent) root.remove(); }, {once: true});
  win.focus();
  win.print();
  return true;
}
