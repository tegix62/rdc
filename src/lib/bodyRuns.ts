/*
  A blog post body, split into what renders as prose and what renders as a
  page builder block - in the order they were written.

  The body is one Portable Text array holding both: paragraphs, headings,
  lists and inline images, with Grid / Media Row / Full Image / Media + Text
  / Video blocks dropped in among them (studio/components/slashCommands.ts).
  Prose goes through renderPortableText as HTML; blocks go through the same
  Sections component the case studies use. Neither can render the other, so
  the page walks the runs and hands each to the right one.

  Consecutive items of the same kind stay together: a list interrupted by
  nothing stays one list, and two blocks in a row share one Sections call.
*/
// An embed is a player in the reading column, so it travels with the prose.
const PROSE = new Set(['block', 'image', 'embed']);

import { parseEmbed } from './embed';

export type BodyRun =
  | { kind: 'prose'; items: any[] }
  | { kind: 'blocks'; items: any[] };

export function bodyRuns(body: unknown): BodyRun[] {
  if (!Array.isArray(body)) return [];
  const runs: BodyRun[] = [];
  for (const item of body) {
    if (!item || typeof item !== 'object' || typeof item._type !== 'string') continue;
    // A layout's "Next box" line means nothing in one column.
    if (item._type === 'boxBreak') continue;
    const kind = PROSE.has(item._type) ? 'prose' : 'blocks';
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.items.push(item);
    else runs.push({ kind, items: [item] } as BodyRun);
  }
  return runs;
}

/** For the Pages tool, before a run of prose: which pieces the site draws in it, in order (studio/tools/pages/site). */
export function proseMark(items: any[]): string {
  // a picture with no file, or an embed that is no player, draws nothing (portableText.ts)
  const drawn = items.filter((i) => (i._type === 'image' ? !!i.asset : i._type === 'embed' ? !!parseEmbed(i.code) : true));
  return `<!--p:${drawn.map((i) => i._key).join(',')}-->`;
}
