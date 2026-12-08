/*
  ROOM DECKS: SUGGESTED WORDING (spec 2026-12-08 blocks, section 2). Every
  wording field has a short list of suggestions; the first is today's default.
  Alternatives are added here once Chris has approved the list in the plan
  (docs/superpowers/plans/2026-12-08-room-decks-3a-blocks.md). Words he saves
  from the tool live in the template (room_templates.suggestions_json).
*/
import {DEFAULT_LABELS, LABEL_MAX, type LabelKey} from '../deckData.ts';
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

/** For writes: wording Chris saved, per label key. Returns normalised JSON, or throws. */
export function validateSuggestions(input: unknown): string {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Suggestions must be an object.');
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!(k in SUGGESTIONS)) throw new Error(`No suggestions for ${k}.`);
    if (!Array.isArray(v) || v.length > 20) throw new Error(`Suggestions for ${k} must be a list of at most 20.`);
    const list = v.map((t) => {
      if (typeof t !== 'string' || !t.trim() || t.trim().length > LABEL_MAX) throw new Error(`A suggestion for ${k} is empty or over ${LABEL_MAX} characters.`);
      return t.trim();
    });
    out[k] = [...new Set(list)];
  }
  return JSON.stringify(out);
}
