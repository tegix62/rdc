/*
  CONTRACT SCOPE TO ROOM FIELDS: a rule-based splitter, no AI.

  Chris pastes the scope section of a contract in Studio; this proposes the
  room's scope fields and stages as a draft he edits before using it. It never
  throws, carries his wording across as written, keeps anything that looks
  like money out of every field (listed in leftOutMoney, for his eyes only),
  and returns what it could not place in `other`.
  Spec: docs/superpowers/specs/2026-12-09-room-scope-and-timeline-design.md
*/
export type ScopeStage = {name: string; fromWeek: number | null; toWeek: number | null; note: string};
export type ScopeDraft = {
  processLine: string;
  deliverables: string;
  revisions: string;
  stages: ScopeStage[];
  other: string;
  leftOutMoney: string[];
};

const MONEY = /[$€£]|\b(usd|eur|gbp)\b|\d\s*(usd|eur|gbp)\b|royalt|addendum|\bfees?\b|per hour|hourly|\/\s*(hour|hr)\b|\d\s*\/\s*(hour|hr)\b/i;
const BULLET = /^\s*(?:[•\-–*]|\d+[.)])\s+/;
const ROW = /^(phase|timeline|milestones)$/i;
const quotes = (s: string) => (s.match(/"/g) || []).length;

/** Lines, with a tab-separated row whose quoted cell holds line breaks joined back into one row. */
function logicalLines(text: string): string[] {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    if (line.includes('\t') && quotes(line) % 2 === 1) {
      let j = i + 1;
      while (j < raw.length && quotes(line) % 2 === 1) line += '\n' + raw[j++];
      if (quotes(line) % 2 === 0) i = j - 1;
      else line = raw[i];
    }
    out.push(line);
  }
  return out;
}

/** A table cell as plain items: line breaks and top-level commas separate them, so money can be dropped item by item. */
const cellItems = (c: string) =>
  c.trim().replace(/^"|"$/g, '').split('\n').flatMap((x) => x.split(/,\s+(?![^(]*\))/)).map((x) => x.trim()).filter(Boolean);

export function splitScope(text: string): ScopeDraft {
  const draft: ScopeDraft = {processLine: '', deliverables: '', revisions: '', stages: [], other: '', leftOutMoney: []};
  const deliverables: string[] = [];
  const revisions: string[] = [];
  const other: string[] = [];
  const rows: Record<string, string[][]> = {};
  let inDeliverables = false;

  for (const raw of logicalLines(String(text ?? ''))) {
    const line = raw.trim();
    if (!line) continue;
    const cells = raw.split('\t');
    if (cells.length > 1 && ROW.test(cells[0].trim())) {
      rows[cells[0].trim().toLowerCase()] = cells.slice(1).map((c) => {
        const items = cellItems(c);
        draft.leftOutMoney.push(...items.filter((x) => MONEY.test(x)));
        return items.filter((x) => !MONEY.test(x));
      });
      continue;
    }
    if (/scope of work/i.test(line) || /^rumeau design co$/i.test(line)) continue;
    if (/process deliverables/i.test(line)) {
      const clauses = line.split(';').map((c) => c.trim()).filter(Boolean);
      draft.leftOutMoney.push(...clauses.filter((c) => MONEY.test(c)));
      draft.processLine = clauses.filter((c) => !MONEY.test(c)).join('; ');
      continue;
    }
    if (/^[A-Za-z ]{0,40}deliverables:?$/i.test(line)) { inDeliverables = true; continue; }
    if (BULLET.test(line)) {
      const clauses = line.replace(BULLET, '').split(';').map((c) => c.trim()).filter(Boolean);
      const kept = clauses.filter((c) => !MONEY.test(c));
      draft.leftOutMoney.push(...clauses.filter((c) => MONEY.test(c)));
      if (!kept.length) continue;
      const body = kept.join('; ');
      if (/revision/i.test(body)) revisions.push(body);
      else if (inDeliverables) deliverables.push(body);
      else other.push(line);
      continue;
    }
    if (MONEY.test(line)) { draft.leftOutMoney.push(line); continue; }
    other.push(line);
  }

  const weeks: (number | null)[] = [];
  let at: number | null = null;
  (rows.phase ?? []).forEach((c, j) => {
    const m = /week\s*(\d+)/i.exec(c.join(' '));
    if (m) at = Number(m[1]);
    weeks[j] = at;
  });
  (rows.timeline ?? []).forEach((names, j) => {
    const name = names.join(', ');
    if (!name) return;
    const w = weeks[j] ?? null;
    draft.stages.push({name, fromWeek: w, toWeek: w, note: (rows.milestones?.[j] ?? []).join(', ')});
  });
  draft.deliverables = deliverables.join('\n');
  draft.revisions = revisions.join('\n');
  draft.other = other.join('\n');
  return draft;
}
