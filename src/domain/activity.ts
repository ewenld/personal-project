// Profile page, « Activité » tab (Ewen, 05/12): this week against last week, day by day,
// in pdv (nights, naps and bonuses) or in hours of sleep (nights and naps).
import type { AppState, Day } from './types.ts';
import { weekdayIdx } from './time.ts';
import { weekHasData } from './state.ts';

export type Metric = 'pts' | 'sleep';

/** pdv, or minutes of sleep, of one day: its night (the night ends that day) and its naps. */
export function dayValue(s: Pick<AppState, 'nights' | 'naps'>, day: Day, metric: Metric): number {
  const n = s.nights[day];
  const naps = s.naps[day] ?? [];
  if (metric === 'sleep') return (n ? n.res.dur : 0) + naps.reduce((t, p) => t + p.res.dur, 0);
  return (n ? n.res.pts : 0) + naps.reduce((t, p) => t + p.res.pts, 0);
}

/** Running total from Monday to Sunday of the week starting on `monday`. */
export function cumulWeek(s: Pick<AppState, 'nights' | 'naps'>, monday: Day, metric: Metric): number[] {
  let t = 0;
  return [0, 1, 2, 3, 4, 5, 6].map((i) => (t += dayValue(s, monday + i, metric)));
}

export interface WeekCompare {
  /** 0 = Monday … 6 = Sunday: today */
  idx: number;
  cur: number[];
  /** null when last week has no data */
  prev: number[] | null;
  /** totals up to today, this week and last week (same weekday) */
  curV: number;
  prevV: number | null;
  /** curV − prevV */
  delta: number | null;
}

/** This week so far against last week counted up to the same weekday. */
export function compareWeeks(s: Pick<AppState, 'nights' | 'naps'>, today: Day, metric: Metric): WeekCompare {
  const idx = weekdayIdx(today);
  const monday = today - idx;
  const cur = cumulWeek(s, monday, metric);
  const prev = weekHasData(s, monday - 7) ? cumulWeek(s, monday - 7, metric) : null;
  const curV = cur[idx];
  const prevV = prev ? prev[idx] : null;
  return { idx, cur, prev, curV, prevV, delta: prevV === null ? null : curV - prevV };
}
