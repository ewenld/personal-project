// Pure state changes. The hook calls these and saves the result through the Repository.
import type { AppState, Bounds, Day, Nap, Night } from './types.ts';
import { boundsError, nightError, toNight } from './nights.ts';
import { RULES, evaluateNap, evaluateNight, gaugeNow, napError } from './scoring.ts';
import { balanceOf, buy, freezeInReserve, freezeWait, itemOf, priceOf } from './shop.ts';
import { dateOf, mondayOf, parseHM, weekdayIdx } from './time.ts';

export const DEFAULT_BOUNDS: Bounds = { start: 22 * 60, end: 8 * 60 };

type Result = { state: AppState; error: null } | { state: null; error: string };

export const emptyState = (today: Day, bounds: Bounds = DEFAULT_BOUNDS): AppState => ({
  version: 2, bounds, nights: {}, naps: {}, recapSeen: mondayOf(today), simDays: 0,
});

/** Saves the night that ends on `day`. Only once per day: see editNight to correct it. */
export function addNight(s: AppState, day: Day, bed: string, wake: string, demo = false, useFreeze = false): Result {
  if (s.nights[day]) return { state: null, error: 'La nuit du jour est déjà saisie.' };
  const times = toNight(bed, wake);
  const error = nightError(times);
  if (error) return { state: null, error };
  const night: Night = { ...times, bounds: { ...s.bounds }, res: evaluateNight(times, day, s.nights, s.bounds, useFreeze && freezeInReserve(s), s.frozenDays) };
  if (demo) night.demo = true;
  return { state: { ...s, nights: { ...s.nights, [day]: night } }, error: null };
}

export interface FreezeOffer {
  /** why cells would be lost: this night, or yesterday not saved */
  kind: 'night' | 'day';
  cells: number;
  /** pdv to pay now, or 0 with a gel in reserve */
  price: number;
}

/** The « Gel de série » to propose before saving a night that would empty cells of the gauge, or null (Ewen, 28/12). */
export function freezeOffer(s: AppState, day: Day, bed: string, wake: string): FreezeOffer | null {
  const times = toNight(bed, wake);
  if (s.nights[day] || nightError(times)) return null;
  const { freeze, cells = 0 } = evaluateNight(times, day, s.nights, s.bounds, true, s.frozenDays);
  const price = freezePrice(s, day);
  return freeze && price !== null ? { kind: 'night', cells, price } : null;
}

/** Pdv to pay for a gel used on `day` (0: one in reserve), or null when none can be had. */
function freezePrice(s: AppState, day: Day): number | null {
  if (freezeInReserve(s)) return 0;
  const price = priceOf(s, itemOf('gel')!);
  return freezeWait(s, day) > 0 || balanceOf(s) < price ? null : price;
}

/** The first thing shown the day after a day without a night (Ewen, 29/12): freeze it to keep the gauge. Null once answered or tonight saved. */
export function dayFreezeOffer(s: AppState, today: Day): FreezeOffer | null {
  if (s.nights[today] || s.freezeNo === today - 1) return null;
  const { cells, atRisk } = gaugeNow(today, s.nights, s.frozenDays);
  const price = freezePrice(s, today);
  return atRisk && cells >= RULES.freezeMinCells && price !== null ? { kind: 'day', cells, price } : null;
}

/** Freezes yesterday, not saved, with a gel bought on the spot when none is in reserve. */
export function freezeYesterday(s: AppState, today: Day): Result {
  if (!dayFreezeOffer(s, today)) return { state: null, error: 'Hier ne peut plus être gelé.' };
  const got = freezeInReserve(s) ? { state: s, error: null } : buy(s, 'gel', today);
  return got.state ? { state: { ...got.state, frozenDays: [...(s.frozenDays ?? []), today - 1] }, error: null } : { state: null, error: got.error! };
}

/** Saves the night with a « Gel de série », bought on the spot when none is in reserve. */
export function addNightWithFreeze(s: AppState, day: Day, bed: string, wake: string): Result {
  const got = freezeInReserve(s) ? { state: s, error: null } : buy(s, 'gel', day);
  return got.state ? addNight(got.state, day, bed, wake, false, true) : { state: null, error: got.error! };
}

/** The state as if the night of `day` was not saved yet, with the window it was saved with. */
export function withoutNight(s: AppState, day: Day): AppState {
  const { [day]: old, ...nights } = s.nights;
  return old ? { ...s, nights, bounds: { ...old.bounds } } : s;
}

/** Corrects the night of the day (Ewen, 29/12): everything is computed again as if it had not been saved, so a gel it used is back in reserve. */
export function editNight(s: AppState, day: Day, bed: string, wake: string, useFreeze = false): Result {
  if (!s.nights[day] || Object.keys(s.nights).some((d) => Number(d) > day)) return { state: null, error: 'Cette nuit ne peut plus être modifiée.' };
  const r = (useFreeze ? addNightWithFreeze : addNight)(withoutNight(s, day), day, bed, wake);
  return r.state ? { state: { ...r.state, bounds: s.bounds }, error: null } : r;
}

/** Filling yesterday's forgotten night with a « Gel de série » (Ewen, 29/12 10:30). `price`: 0 with a gel in reserve or already
 * used for that day; `wait` / `missing`: why no gel can be had (days to wait, pdv missing). */
export type FillOffer = { price: number; frozen: boolean } | { wait: number; missing: number };

/** Null when yesterday is saved, or before the player's first night. */
export function fillOffer(s: AppState, today: Day): FillOffer | null {
  const day = today - 1;
  if (s.nights[day] || !Object.keys(s.nights).some((d) => Number(d) < day)) return null;
  if (s.frozenDays?.includes(day)) return { price: 0, frozen: true };
  const price = freezePrice(s, today);
  if (price !== null) return { price, frozen: false };
  return { wait: freezeWait(s, today), missing: Math.max(0, priceOf(s, itemOf('gel')!) - balanceOf(s)) };
}

/**
 * Saves yesterday's night with a gel, bought on the spot when none is in reserve. It is a frozen night (Ewen, 29/12 10:33):
 * the pdv of the hours slept, without bonus, and a gauge that does not move. Today's night, if saved, is computed again.
 */
export function fillYesterday(s: AppState, today: Day, bed: string, wake: string): Result {
  const day = today - 1;
  const offer = fillOffer(s, today);
  if (!offer || !('price' in offer)) return { state: null, error: 'Cette nuit ne peut plus être remplie.' };
  const times = toNight(bed, wake);
  const error = nightError(times);
  if (error) return { state: null, error };
  const got = offer.frozen || freezeInReserve(s) ? { state: s, error: null } : buy(s, 'gel', today);
  if (!got.state) return { state: null, error: got.error! };
  // the gel used for the day goes to its night
  const frozenDays = (s.frozenDays ?? []).filter((d) => d !== day);
  const night: Night = { ...times, bounds: { ...s.bounds }, res: evaluateNight(times, day, s.nights, s.bounds, 'day', frozenDays) };
  const next: AppState = { ...got.state, frozenDays, nights: { ...s.nights, [day]: night } };
  const last = s.nights[today];
  if (!last) return { state: next, error: null };
  const res = evaluateNight(last, today, withoutNight(next, today).nights, last.bounds, !!last.res.freeze, next.frozenDays);
  return { state: { ...next, nights: { ...next.nights, [today]: { ...last, res } } }, error: null };
}

/** Saves a nap of `day` (2 per day at most). */
export function addNap(s: AppState, day: Day, start: string, end: string, demo = false): Result {
  const a = parseHM(start);
  const b = parseHM(end);
  const today = s.naps[day] ?? [];
  const error = napError(a, b, today.length);
  if (error) return { state: null, error };
  const nap: Nap = { start: a, end: b, res: evaluateNap({ start: a, end: b }, day, s.nights) };
  if (demo) nap.demo = true;
  return { state: { ...s, naps: { ...s.naps, [day]: [...today, nap] } }, error: null };
}

/** New bounds apply to the next nights; saved nights keep their points. The messages about the window count from there. */
export function setBounds(s: AppState, bounds: Bounds): Result {
  const error = boundsError(bounds);
  if (error) return { state: null, error };
  const days = Object.keys(s.nights).map(Number);
  return { state: { ...s, bounds, windowPlan: days.length ? { since: Math.max(...days) } : undefined }, error: null };
}

export const hasDemo = (s: AppState): boolean =>
  Object.values(s.nights).some((n) => n.demo) || Object.values(s.naps).some((l) => l.some((p) => p.demo));

export function clearDemo(s: AppState): AppState {
  const nights = Object.fromEntries(Object.entries(s.nights).filter(([, n]) => !n.demo));
  const naps = Object.fromEntries(
    Object.entries(s.naps).map(([k, l]) => [k, l.filter((p) => !p.demo)] as const).filter(([, l]) => l.length),
  );
  return { ...s, nights, naps };
}

const hasData = (s: Pick<AppState, 'nights' | 'naps'>, monday: Day): boolean => {
  for (let d = monday; d < monday + 7; d++) if (s.nights[d] || s.naps[d]?.length) return true;
  return false;
};

/** Sunday from 20:00: the recap of the week that ends is shown. */
export const RECAP_HOUR = 20;

/** The week whose recap is shown now: this week from Sunday 20:00, else last week. */
export const recapTarget = (today: Day, evening: boolean): Day =>
  weekdayIdx(today) === 6 && evening ? mondayOf(today) : mondayOf(today) - 7;

/**
 * The Monday of the week to recap, or null. Once per week, on Sunday from 20:00,
 * or at the next opening if the app was not opened then; only if that week has data.
 * `recapSeen` is the Monday after the last week recapped.
 */
export function recapDue(s: AppState, today: Day, evening: boolean): Day | null {
  const target = recapTarget(today, evening);
  if (s.recapSeen !== null && s.recapSeen > target) return null;
  return hasData(s, target) ? target : null;
}

export const weekHasData = hasData;

/**
 * The week of the « Tes résultats de la semaine sont là ! » card of the home screen, or null (Ewen, 27/12: « tant que la
 * semaine prochaine n'a pas commencé … jusqu'à 1h avant le Lundi matin à la borne du réveil »): from Sunday 20:00 until
 * Monday, 1 h before the wake-up bound (`nowMin` = minutes since midnight); only if that week has data.
 */
export function recapCardWeek(s: AppState, today: Day, evening: boolean, nowMin: number): Day | null {
  const wd = weekdayIdx(today);
  const on = (wd === 6 && evening) || (wd === 0 && nowMin < s.bounds.end - 60);
  if (!on) return null;
  const target = recapTarget(today, evening);
  return hasData(s, target) ? target : null;
}

/** Mondays from the current week back to the first week with data. */
export function historyWeeks(s: AppState, today: Day): Day[] {
  const days = [...Object.keys(s.nights), ...Object.keys(s.naps)].map(Number);
  const first = mondayOf(Math.min(today, ...days));
  const out: Day[] = [];
  for (let m = mondayOf(today); m >= first; m -= 7) out.push(m);
  return out;
}

/** Example data: two full weeks before this one (the last one perfect), then this week until yesterday. */
export function demoState(today: Day): AppState {
  const cur = mondayOf(today);
  let s: AppState = { ...emptyState(today), recapSeen: cur - 7 };
  const older: ([string, string] | null)[] = [
    ['23:00', '07:00'], ['22:30', '07:30'], ['00:30', '07:00'], null, ['22:00', '08:00'], ['23:30', '09:00'], ['22:00', '08:00'],
  ];
  const perfect: [string, string][] = [
    ['22:00', '08:00'], ['22:00', '08:10'], ['21:50', '08:00'], ['22:00', '08:30'], ['22:00', '08:00'], ['21:40', '08:00'], ['22:00', '08:20'],
  ];
  const current: [string, string][] = [
    ['22:00', '08:00'], ['22:10', '08:00'], ['23:00', '07:30'], ['22:00', '08:00'], ['22:20', '08:00'], ['01:00', '07:00'],
  ];
  const naps: Record<number, [string, string][]> = { 2: [['14:00', '14:30']], 5: [['15:00', '16:00']], 9: [['13:30', '14:00']], 12: [['14:00', '14:20'], ['16:00', '16:30']] };
  const plan = [...older, ...perfect, ...current.slice(0, today - cur)];
  plan.forEach((n, i) => {
    const day = cur - 14 + i;
    if (n) s = addNight(s, day, n[0], n[1], true).state ?? s;
    for (const [a, b] of naps[i] ?? []) s = addNap(s, day, a, b, true).state ?? s;
  });
  return s;
}

/** Example (simulation): the next Wednesday, whose night, once logged, passes last week (« Tu fais mieux que… »). */
export function aheadDemoState(realToday: Day): AppState {
  const wed = realToday + ((2 - weekdayIdx(realToday) + 7) % 7);
  const last: [string, string][] = [
    ['22:30', '07:30'], ['01:00', '07:00'], ['02:00', '07:00'], ['23:00', '07:00'], ['23:00', '08:00'], ['01:00', '08:30'], ['23:30', '08:30'],
  ];
  const now: [string, string][] = [['00:30', '06:30'], ['22:30', '07:00']];
  let s: AppState = { ...emptyState(wed), simDays: wed - realToday };
  [...last, ...now].forEach(([bed, wake], i) => { s = addNight(s, wed - 9 + i, bed, wake, true).state ?? s; });
  return s;
}

/** Example (simulation): a Friday after 4 regular nights in a row; the night of the day is the 5th. */
export function gaugeDemoState(realToday: Day): AppState {
  const fri = realToday + ((4 - weekdayIdx(realToday) + 7) % 7);
  let s: AppState = { ...emptyState(fri), simDays: fri - realToday };
  const list: [string, string][] = [
    ['22:00', '06:00'], ['01:00', '09:00'], ['21:30', '06:00'], ['01:00', '09:00'], ['21:30', '06:00'], ['01:30', '09:30'], ['00:30', '09:30'],
    ['23:00', '07:10'], ['22:40', '07:20'], ['22:00', '08:00'], ['22:30', '07:20'],
  ];
  list.forEach(([bed, wake], i) => { s = addNight(s, fri - 11 + i, bed, wake, true).state ?? s; });
  return s;
}

/** Example (simulation): a Friday, full gauge, the night of Thursday not saved. */
export function missedDemoState(realToday: Day): AppState {
  const fri = realToday + ((4 - weekdayIdx(realToday) + 7) % 7);
  let s: AppState = { ...emptyState(fri, { start: 23 * 60, end: 450 }), simDays: fri - realToday };
  const list: [string, string][] = [['23:10', '07:30'], ['23:00', '07:20'], ['23:30', '07:40'], ['23:10', '07:30'], ['23:20', '07:30'], ['23:00', '07:30']];
  list.forEach(([bed, wake], i) => { s = addNight(s, fri - 7 + i, bed, wake, true).state ?? s; });
  return s;
}

/** Example (simulation): a Friday, its night saved, 5 of the last 7 nights started too late. */
export function lateDemoState(realToday: Day): AppState {
  const fri = realToday + ((4 - weekdayIdx(realToday) + 7) % 7);
  let s: AppState = { ...emptyState(fri, { start: 23 * 60, end: 450 }), simDays: fri - realToday };
  const list: [string, string][] = [['00:20', '08:00'], ['23:10', '07:40'], ['00:30', '08:00'], ['01:00', '08:00'], ['23:20', '07:30'], ['00:20', '07:50'], ['00:40', '08:00']];
  list.forEach(([bed, wake], i) => { s = addNight(s, fri - 6 + i, bed, wake, true).state ?? s; });
  return s;
}

/** Example (simulation): a Friday, its night saved, after 5 regular nights in a 7 h window. */
export function extendDemoState(realToday: Day): AppState {
  const fri = realToday + ((4 - weekdayIdx(realToday) + 7) % 7);
  let s: AppState = { ...emptyState(fri, { start: 30, end: 450 }), simDays: fri - realToday };
  const list: [string, string][] = [['01:00', '07:00'], ['00:50', '07:00'], ['01:00', '07:10'], ['00:40', '07:00'], ['01:00', '07:00']];
  list.forEach(([bed, wake], i) => { s = addNight(s, fri - 4 + i, bed, wake, true).state ?? s; });
  return s;
}

/** Version 1 stored nights as epoch milliseconds, without frozen points: rebuild them in order. */
export function migrateV1(old: { bounds?: Bounds; nights?: { bed: number; wake: number; demo?: boolean }[]; simDays?: number }, today: Day): AppState {
  let s: AppState = { ...emptyState(today, old.bounds ?? DEFAULT_BOUNDS), simDays: old.simDays ?? 0 };
  const list = [...(old.nights ?? [])].sort((a, b) => a.wake - b.wake);
  for (const n of list) {
    const w = new Date(n.wake);
    const day = Math.round(Date.UTC(w.getFullYear(), w.getMonth(), w.getDate()) / 86400000);
    const origin = dateOf(day - 1).getTime();
    const bed = Math.round((n.bed - origin) / 60000);
    const wake = Math.round((n.wake - origin) / 60000);
    if (s.nights[day] || wake - bed < 10) continue;
    const times = { bed, wake };
    const night: Night = { ...times, bounds: { ...s.bounds }, res: evaluateNight(times, day, s.nights, s.bounds) };
    if (n.demo) night.demo = true;
    s = { ...s, nights: { ...s.nights, [day]: night } };
  }
  return s;
}

export const napsLeft = (s: AppState, day: Day): number => RULES.maxNapsPerDay - (s.naps[day]?.length ?? 0);
