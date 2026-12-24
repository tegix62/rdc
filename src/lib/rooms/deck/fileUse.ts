/*
  WHAT A FINAL FILE IS FOR, read from its kind (.svg, .png and so on), so a client knows which one the sign maker needs
  and Chris never writes a note per file. Each use is a heading (a label, so it can be reworded) with its files under it.
  Pure: no database, no DOM.
*/
import type {LabelKey} from '../deckData.ts';

const USES: [LabelKey, string[]][] = [
  ['filesPrint', ['svg', 'ai', 'eps']],
  ['filesPdf', ['pdf']],
  ['filesWeb', ['png', 'webp', 'gif']],
  ['filesPhoto', ['jpg', 'jpeg']],
  ['filesFont', ['otf', 'ttf', 'woff', 'woff2']],
  ['filesVideo', ['mp4', 'mov']],
];

/** The files in the order of their uses, each use once; anything of another kind comes last, with no heading. */
export function filesByUse<F extends {caption: string | null}>(files: F[]): {use: LabelKey | null; files: F[]}[] {
  const kind = (f: F) => f.caption?.match(/\.([a-z0-9]+)\s*$/i)?.[1].toLowerCase() ?? '';
  const known = new Set(USES.flatMap(([, k]) => k));
  return [
    ...USES.map(([use, kinds]) => ({use, files: files.filter((f) => kinds.includes(kind(f)))})),
    {use: null, files: files.filter((f) => !known.has(kind(f)))},
  ].filter((g) => g.files.length);
}
