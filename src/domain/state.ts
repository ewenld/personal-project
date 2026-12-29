// Pure state changes. The hook calls these and saves the result through the Repository.
import type { AppState, Bounds, Day, Nap, Night } from './types.ts';
import { boundsError, nightError, toNight } from './nights.ts';
import { RULES, evaluateNap, evaluateNight, gaugeNow, napError } from './scoring.ts';
import { balanceOf, freezeInReserve, freezePrice, freezeWait, payFreeze } from './shop.ts';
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

/** The cells of the gauge at stake and the price of the gel, when the « Gel de série » of the week can save a night too far from the window, or null (Ewen, 28/12). */
export function freezeOffer(s: AppState, day: Day, bed: string, wake: string): { cells: number; price: number } | null {
  const times = toNight(bed, wake);
  if (s.nights[day] || nightError(times) || freezeWait(s, day) || balanceOf(s) < freezePrice(s)) return null;
  const { freeze, cells = 0 } = evaluateNight(times, day, s.nights, s.bounds, true, s.frozenDays);
  return freeze ? { cells, price: freezePrice(s) } : null;
}

/** Saves the night with the « Gel de série » of the week, paid now. */
export const addNightWithFreeze = (s: AppState, day: Day, bed: string, wake: string): Result =>
  freezeOffer(s, day, bed, wake) ? addNight(payFreeze(s, day), day, bed, wake, false, true) : { state: null, error: 'Pas de gel disponible.' };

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

/** Yesterday's forgotten night can be filled with the « Gel de série » of the week (Ewen, 29/12). `wait`: days before the next gel;
 * `missing`: pdv missing to pay for it (both 0: it can be filled now; a day already frozen costs nothing more). Null when yesterday is saved, or before the player's first night. */
export function fillOffer(s: AppState, today: Day): { wait: number; missing: number; price: number } | null {
  const day = today - 1;
  if (s.nights[day] || !Object.keys(s.nights).some((d) => Number(d) < day)) return null;
  if (s.frozenDays?.includes(day)) return { wait: 0, missing: 0, price: 0 };
  const price = freezePrice(s);
  return { wait: freezeWait(s, today), missing: Math.max(0, price - balanceOf(s)), price };
}

const canFill = (s: AppState, today: Day): boolean => {
  const o = fillOffer(s, today);
  return !!o && !o.wait && !o.missing;
};

/** The first thing shown the day after a forgotten night (Ewen, 29/12): the cells at stake (0 or more), or null once answered or tonight saved. */
export function forgotOffer(s: AppState, today: Day): number | null {
  if (s.nights[today] || s.freezeNo === today - 1 || s.frozenDays?.includes(today - 1) || !canFill(s, today)) return null;
  const { cells, atRisk } = gaugeNow(today, s.nights, s.frozenDays);
  return atRisk ? cells : 0;
}

/**
 * Saves yesterday's night with the gel. It is a frozen night (Ewen, 29/12 10:33): the pdv of the hours slept, without bonus,
 * and a gauge that does not move. Today's night, if saved, is computed again.
 */
export function fillYesterday(s: AppState, today: Day, bed: string, wake: string): Result {
  const day = today - 1;
  if (!canFill(s, today)) return { state: null, error: 'Cette nuit ne peut plus être remplie.' };
  const times = toNight(bed, wake);
  const error = nightError(times);
  if (error) return { state: null, error };
  // a day already frozen: its gel goes to the night
  const frozenDays = (s.frozenDays ?? []).filter((d) => d !== day);
  const night: Night = { ...times, bounds: { ...s.bounds }, res: evaluateNight(times, day, s.nights, s.bounds, 'day', frozenDays) };
  const paid = frozenDays.length < (s.frozenDays?.length ?? 0) ? s : payFreeze(s, today);
  const next: AppState = { ...paid, frozenDays, nights: { ...s.nights, [day]: night } };
  const last = s.nights[today];
  if (!last) return { state: next, error: null };
  const res = evaluateNight(last, today, withoutNight(next, today).nights, last.bounds, !!last.res.freeze, frozenDays);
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
