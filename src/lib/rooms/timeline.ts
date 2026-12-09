/*
  THE ROOM'S TIMELINE: real calendar weeks from one start date.

  Each stage has an optional planned week range (week 1 starts on the room's
  start date). What actually happened wins over the plan once it exists: a
  stage that started or finished is drawn from its real dates, and a stage
  still running past its planned end keeps growing. Pure; no clock of its own.
  Spec: docs/superpowers/specs/2026-12-09-room-scope-and-timeline-design.md
*/
export type TimelineStage = {
  name: string;
  status: 'done' | 'current' | 'upcoming';
  planFrom: number | null;
  planTo: number | null;
  note: string | null;
  drawFrom: number | null;
  drawTo: number | null;
  state: 'planned' | 'running' | 'over' | 'early' | 'on-plan';
};
export type Timeline = {start: string; weeks: {n: number; from: string; to: string; current: boolean}[]; stages: TimelineStage[]};

type PhaseIn = {name: string; status: string; plan_from_week: number | null; plan_to_week: number | null; plan_note: string | null; started_at: string | null; ended_at: string | null};

const DAY = 86400000;
const dayMs = (iso: string) => Date.parse(iso.slice(0, 10) + 'T00:00:00Z');
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function buildTimeline(input: {start: string | null; today: string; phases: PhaseIn[]}): Timeline | null {
  const {start, today} = input;
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(dayMs(start))) return null;
  const s0 = dayMs(start);
  const weekOf = (iso: string) => Math.floor(Math.floor((dayMs(iso) - s0) / DAY) / 7) + 1;
  const todayWeek = weekOf(today);
  const planned = (p: PhaseIn) => Number.isInteger(p.plan_from_week) && Number.isInteger(p.plan_to_week);
  if (!input.phases.some(planned)) return null;

  const stages: TimelineStage[] = input.phases.map((p) => {
    const status = (p.status === 'done' || p.status === 'current' ? p.status : 'upcoming') as TimelineStage['status'];
    const planFrom = planned(p) ? p.plan_from_week : null;
    const planTo = planned(p) ? p.plan_to_week : null;
    const out: TimelineStage = {name: p.name, status, planFrom, planTo, note: p.plan_note ?? null, drawFrom: planFrom, drawTo: planTo, state: 'planned'};
    const startedWeek = p.started_at ? Math.max(1, weekOf(p.started_at)) : null;
    if (status === 'current') {
      out.drawFrom = startedWeek ?? planFrom;
      if (out.drawFrom == null && planTo == null) { out.drawTo = null; return out; }
      out.drawFrom = out.drawFrom ?? todayWeek;
      out.drawTo = Math.max(planTo ?? todayWeek, todayWeek, out.drawFrom);
      out.state = planTo != null && todayWeek > planTo ? 'over' : 'running';
    } else if (status === 'done') {
      out.drawFrom = startedWeek ?? planFrom;
      if (out.drawFrom == null) return out;
      out.drawTo = Math.max(p.ended_at ? weekOf(p.ended_at) : planTo ?? out.drawFrom, out.drawFrom);
      out.state = planTo != null && out.drawTo < planTo ? 'early' : planTo != null && out.drawTo > planTo ? 'over' : 'on-plan';
    }
    return out;
  });

  const last = Math.max(1, ...stages.flatMap((s) => [s.planTo ?? 0, s.drawTo ?? 0]));
  const weeks = Array.from({length: last}, (_, i) => ({
    n: i + 1,
    from: isoDay(s0 + i * 7 * DAY),
    to: isoDay(s0 + (i * 7 + 6) * DAY),
    current: todayWeek === i + 1,
  }));
  return {start, weeks, stages};
}
