/*
  ROOM DECKS: SUGGESTED WORDING (spec 2026-12-08 blocks, section 2). Every
  wording field has a short list of suggestions; the first is today's default.
  Alternatives are added here once Chris has approved the list in the plan
  (docs/superpowers/plans/2026-12-08-room-decks-3a-blocks.md). Words he saves
  from the tool live in the template (room_templates.suggestions_json).
*/
import {DEFAULT_LABELS, type LabelKey} from '../deckData.ts';
import {WORDING} from './blocks.ts';

export const SUGGESTIONS: Partial<Record<LabelKey, string[]>> = Object.fromEntries(
  [...new Set(Object.values(WORDING).flat())].map((k) => [k, [DEFAULT_LABELS[k]]]),
);

/** The seeded suggestions first, then the saved ones, no duplicates. */
export function suggestionsFor(key: LabelKey, saved: Record<string, string[]> | null | undefined): string[] {
  const out = [...(SUGGESTIONS[key] ?? [DEFAULT_LABELS[key]])];
  for (const s of saved?.[key] ?? []) if (typeof s === 'string' && s.trim() && !out.includes(s.trim())) out.push(s.trim());
  return out;
}
