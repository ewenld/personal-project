// Pure date and time helpers. No browser APIs here (architecture rule 1).
import type { Day } from './types.ts';

export const pad = (n: number): string => String(n).padStart(2, '0');

/** "22:05" -> 1325 */
export const parseHM = (s: string): number => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** 1325 -> "22:05" (any number of minutes, wrapped to one day; value for <input type="time">) */
export const fmtHM = (m: number): string => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
};

/** 1320 -> "22h", 1350 -> "22h30" (a bound) */
export const fmtBorne = (m: number): string => {
  const h = Math.floor(m / 60) % 24;
  const r = m % 60;
  return `${h}h${r ? pad(r) : ''}`;
};

/** 570 -> "9h30", 480 -> "8h" (a duration in minutes) */
export const fmtDur = (m: number): string => {
  const t = Math.round(m);
  const h = Math.floor(t / 60);
  const r = t % 60;
  return `${h}h${r ? pad(r) : ''}`;
};

/** 20 -> "20 min", 90 -> "1h30" */
export const fmtMin = (m: number): string => (Math.round(m) < 60 ? `${Math.round(m)} min` : fmtDur(m));

/** Times are entered to the nearest 10 minutes. */
export const round10 = (m: number): number => Math.round(m / 10) * 10;
/** Bounds move by 15 min: to the nearest 5 min. */
export const round5 = (m: number): number => Math.round(m / 5) * 5;

export const pct = (x: number): string => `${Math.round(x * 100)} %`;

/** 12.5 -> "12,5" */
export const fmtPts = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Days since epoch for a local calendar date, safe across DST changes. */
export const dayNum = (d: Date): Day => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

/** Local date (midnight) of a Day. */
export const dateOf = (day: Day): Date => {
  const u = new Date(day * 86400000);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
};

/** 0 = Monday … 6 = Sunday (1970-01-01 was a Thursday). */
export const weekdayIdx = (day: Day): number => (((day + 3) % 7) + 7) % 7;

/** The Monday of the week that holds `day`. */
export const mondayOf = (day: Day): Day => day - weekdayIdx(day);

const fmtLongFr = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShortFr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const fmtMonthFr = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

/** "Lundi 16 novembre" */
/** « lundi » */
export const weekdayName = (day: Day): string => fmtLongFr.formatToParts(dateOf(day)).find((p) => p.type === 'weekday')!.value;
export const fmtLong = (day: Day): string => cap(fmtLongFr.format(dateOf(day)));

/** "16 nov." */
export const fmtShort = (day: Day): string => fmtShortFr.format(dateOf(day));

/** "9–15 nov." or "30 nov. – 6 déc." */
export function weekRange(monday: Day): string {
  const a = dateOf(monday);
  const b = dateOf(monday + 6);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${fmtMonthFr.format(b)}`
    : `${fmtShortFr.format(a)} – ${fmtShortFr.format(b)}`;
}

/** Line under the chart: average sleep per night of a week, naps added when there are some. */
export function avgText(st: { avg: number | null; napAvg: number }): string {
  if (st.avg === null) return 'Moyenne : pas encore de nuit';
  return `Moyenne ${fmtDur(st.avg)} par nuit${st.napAvg >= 1 ? ` + ${fmtMin(st.napAvg)} de sieste` : ''}`;
}
