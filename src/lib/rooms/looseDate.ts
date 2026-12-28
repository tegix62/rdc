/*
  A date typed however Chris types it, as YYYY-MM-DD. Empty stays empty (the
  field is cleared); anything not a real date is null. Numbers read the US way
  (3/2/2026 is 2 March); a missing year is the current one.
*/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');

function real(y: number, m: number, d: number): string | null {
  if (!(y >= 1970 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) === iso ? iso : null;
}

const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));

export function parseLooseDate(input: string, today: string): string | null {
  const t = input.trim().toLowerCase().replace(/,/g, ' ').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\./g, (m, i, s) => (/[a-z]/.test(s[i - 1] ?? '') ? ' ' : '.')).replace(/\s+/g, ' ');
  if (!t) return '';
  const ty = Number(today.slice(0, 4));
  /* no year typed: the year that puts the day nearest today, so "Jan 5" typed in December is the one coming */
  const near = (mo: number, d: number): string | null => {
    const from = Date.parse(today);
    return [ty - 1, ty, ty + 1].map((y) => real(y, mo, d)).filter((x): x is string => !!x)
      .sort((a, b) => Math.abs(Date.parse(a) - from) - Math.abs(Date.parse(b) - from))[0] ?? null;
  };
  if (t === 'today') return today;
  if (t === 'tomorrow') return new Date(new Date(today + 'T00:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return real(Number(m[1]), Number(m[2]), Number(m[3]));
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) return real(year(m[3]), Number(m[1]), Number(m[2]));
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})$/))) return near(Number(m[1]), Number(m[2]));
  const named = (w: string) => (/^[a-z]{3,9}$/.test(w) && MONTHS.includes(w.slice(0, 3)) ? MONTHS.indexOf(w.slice(0, 3)) + 1 : 0);
  if ((m = t.match(/^([a-z]{3,9}) (\d{1,2})(?: (\d{4}))?$/)) && named(m[1])) return m[3] ? real(Number(m[3]), named(m[1]), Number(m[2])) : near(named(m[1]), Number(m[2]));
  if ((m = t.match(/^(\d{1,2}) ([a-z]{3,9})(?: (\d{4}))?$/)) && named(m[2])) return m[3] ? real(Number(m[3]), named(m[2]), Number(m[1])) : near(named(m[2]), Number(m[1]));
  return null;
}
