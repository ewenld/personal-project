import type { Bounds, Night } from './types.ts';
import { dayKey, dayNum, parseHM, startOfDay } from './time.ts';

/** Length of the sleep window in hours (22h -> 8h = 10). */
export const winHours = (b: Bounds): number => (((b.end - b.start + 1440) % 1440) || 1440) / 60;

/** Hours between the window start and a moment, from -12 to +12. */
export const offsetFromStart = (d: Date, b: Bounds): number =>
  ((((d.getHours() * 60 + d.getMinutes()) - b.start + 1440 + 720) % 1440) - 720) / 60;

/** Night position relative to the window start, in hours. */
export function span(n: Night, b: Bounds): { s: number; e: number } {
  const s = offsetFromStart(new Date(n.bed), b);
  return { s, e: s + (n.wake - n.bed) / 3600000 };
}

/** The part of the night inside the window, as [start, end] in hours. */
export function clip(n: Night, b: Bounds): [number, number] {
  const { s, e } = span(n, b);
  const W = winHours(b);
  return [Math.max(0, Math.min(W, s)), Math.max(0, Math.min(W, e))];
}

/** Hours slept inside the window. */
export function overlap(n: Night, b: Bounds): number {
  const [s, e] = clip(n, b);
  return Math.max(0, e - s);
}

/** Build a night that ends on `day` at `wakeStr`; bedtime goes to the previous day if needed. */
export function buildNight(bedStr: string, wakeStr: string, day: Date): Night {
  const w = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, parseHM(wakeStr));
  const b = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, parseHM(bedStr));
  if (b >= w) b.setDate(b.getDate() - 1);
  return { bed: b.getTime(), wake: w.getTime() };
}

/** One night per wake-up day: a new night replaces the one already on that day. */
export function upsertNight(nights: Night[], night: Night): Night[] {
  const k = dayKey(new Date(night.wake));
  return nights.filter((n) => dayKey(new Date(n.wake)) !== k).concat([night]);
}

export const nightOn = (nights: Night[], d: Date): Night | null =>
  nights.find((n) => dayKey(new Date(n.wake)) === dayKey(d)) ?? null;

export function previousNight(nights: Night[], n: Night): Night | null {
  return nightOn(nights, startOfDay(new Date(n.wake), -1));
}

export interface WeekDay {
  letter: string;
  date: Date;
  night: Night | null;
  isToday: boolean;
}

/** Monday to Sunday around `now`. */
export function weekOf(now: Date, nights: Night[]): WeekDay[] {
  const idx = (now.getDay() + 6) % 7;
  const letters = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  return letters.map((letter, i) => {
    const date = startOfDay(now, i - idx);
    return { letter, date, night: nightOn(nights, date), isToday: dayNum(date) === dayNum(now) };
  });
}

export const weekHoursInWindow = (week: WeekDay[], b: Bounds): number =>
  week.reduce((t, d) => t + (d.night ? overlap(d.night, b) : 0), 0);

/** Example nights for the four days before `now`. */
export function seedDemo(now: Date): Night[] {
  const spec: [string, string][] = [['22:10', '07:05'], ['22:00', '07:30'], ['21:40', '07:00'], ['22:20', '08:30']];
  return spec.map(([bed, wake], k) => ({ ...buildNight(bed, wake, startOfDay(now, -(spec.length - k))), demo: true }));
}
