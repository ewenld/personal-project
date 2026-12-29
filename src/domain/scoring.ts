// Points (pdv) rules. Pure TypeScript so the same file can later run on the
// server to compute the ladder and prevent cheating.
import type { Bounds, Day, Nap, NapResult, Night, NightResult, NightTimes } from './types.ts';
import { MIN_WINDOW, inWindow, windowOf } from './nights.ts';
import { GAUGE_CELLS, afterLoss, gaugePct } from './gauge.ts';
import { pad, round10, weekdayIdx, mondayOf } from './time.ts';

export const RULES = {
  /** pdv per hour slept inside the window */
  perHourIn: 10,
  /** pdv per hour slept outside the window */
  perHourOut: 5,
  /** a night is regular up to this share of the window from each bound (Ewen, 29/12): 1 h for 10 h, 40 min for 7 h */
  regularGap: 0.1,
  /** a gauge with fewer cells is not worth a « Gel de série » (proposal of Claude, 28/12) */
  freezeMinCells: 3,
  /** a perfect night adds this share of the pdv of the hours slept (Ewen, 28/12; was +50 pdv) */
  perfectShare: 0.1,
  /** below this window ratio, the night is off track (a night not saved too) */
  offTrackThreshold: 0.7,
  /** multiplier after a perfect week (the Sunday→Monday night and the Monday naps) */
  perfectWeekBoost: 2,
  /** pdv per hour of nap */
  perHourNap: 10,
  maxNapsPerDay: 2,
} as const;

type Nights = Record<string, Night>;

/** Minutes allowed after the evening bound and before the morning one: 10 % of the window, rounded to 10 min. */
export const regularGap = (b: Bounds): number => round10(windowOf(b).len * RULES.regularGap);

/** A regular night: close to both bounds of the window (Ewen, 29/12). Earlier to bed or later up is fine. */
export function isRegular(night: NightTimes, bounds: Bounds): boolean {
  const win = windowOf(bounds);
  const gap = regularGap(bounds);
  return night.bed <= win.ws + gap && night.wake >= win.we - gap;
}

/** Cells of the gauge just before the night of `day`: each day not saved since the last night costs 3 cells, except the `frozen` ones.
 * Nights saved before the gauge count for nothing: it starts empty for everyone (Ewen, 29/12). */
export function cellsBefore(day: Day, nights: Nights, frozen: Day[] = []): { cells: number; missed: number } {
  for (let d = day - 1; d >= day - 1 - GAUGE_CELLS; d--) {
    if (!nights[d]) continue;
    const missed = day - 1 - d - frozen.filter((f) => f > d && f < day).length;
    let cells = Math.min(GAUGE_CELLS, nights[d].res.cells ?? 0);
    for (let k = 0; k < missed; k++) cells = afterLoss(cells);
    return { cells, missed };
  }
  return { cells: 0, missed: 0 };
}

/** The gauge shown on the home screen; `atRisk`: last night's cells are at stake because yesterday was not saved. */
export function gaugeNow(today: Day, nights: Nights, frozen: Day[] = []): { cells: number; atRisk: boolean } {
  if (nights[today]) return { cells: cellsBefore(today + 1, nights, frozen).cells, atRisk: false };
  const { cells, missed } = cellsBefore(today, nights, frozen);
  return missed === 1 ? { cells: cellsBefore(today - 1, nights, frozen).cells, atRisk: true } : { cells, atRisk: false };
}

/** The whole window slept. */
export const fullNight = (n: Night | undefined): boolean => !!n && n.res.freeze !== 'day' && n.res.winLen >= MIN_WINDOW && n.res.inWin >= n.res.winLen;

/** Perfect week: the 7 nights saved, each with 100 % of the window slept (regularity not required). */
export function perfectWeek(monday: Day, nights: Nights): boolean {
  for (let d = monday; d < monday + 7; d++) if (!fullNight(nights[d])) return false;
  return true;
}

/** Nights of the week with the whole window slept. */
export function perfectCount(monday: Day, nights: Nights): number {
  let k = 0;
  for (let d = monday; d < monday + 7; d++) if (fullNight(nights[d])) k++;
  return k;
}

/**
 * The week earns the x2 boost (Ewen, 20/12: « s'il fait N+1 nuit parfaite alors il a le boost x2 lundi pro »):
 * at least one perfect night more than the week before (N+1). Proposals of Claude: a perfect week (7/7) always
 * earns it; with no week before (or an empty one), 1 perfect night is enough. Same rule as boost_earned (SQL).
 */
export function boostEarned(monday: Day, nights: Nights): boolean {
  if (perfectWeek(monday, nights)) return true;
  return perfectCount(monday, nights) >= perfectCount(monday - 7, nights) + 1;
}

/**
 * After a week that earned the boost, × 2 on the Sunday→Monday night (saved on Monday morning)
 * and on the Monday naps. `kind` is kept for readability: both fall on the Monday.
 */
export function boostFor(day: Day, _kind: 'night' | 'nap', nights: Nights): boolean {
  if (weekdayIdx(day) !== 0) return false;
  return boostEarned(day - 7, nights);
}

/**
 * The « x2 boost » badge: from Sunday 20:00 when the week has earned the boost so far
 * (the night that starts will count double), then all Monday.
 */
export function boostBadge(today: Day, evening: boolean, nights: Nights): boolean {
  if (boostFor(today, 'night', nights)) return true;
  return weekdayIdx(today) === 6 && evening && boostEarned(mondayOf(today), nights);
}

/**
 * Points of a night, frozen when the night is saved. `nights` holds the nights already saved.
 * `useFreeze`: the player accepted to use a « Gel de série » (Ewen, 28/12: only proposed when cells would be lost).
 */
export function evaluateNight(night: NightTimes, day: Day, nights: Nights, bounds: Bounds, useFreeze: boolean | 'day' = false, frozen: Day[] = []): NightResult {
  const win = windowOf(bounds);
  const dur = night.wake - night.bed;
  const inWin = inWindow(night, bounds);
  const outside = dur - inWin;
  const ratio = inWin / win.len;
  const isFirst = !Object.keys(nights).some((k) => Number(k) < day);
  const prev = nights[day - 1];
  const regular = isRegular(night, bounds);
  let prevMissing = false;
  let freeze: NightResult['freeze'];
  // Off-track night: less than 70 % of the window slept (regularity no longer counts).
  const ratee = ratio < RULES.offTrackThreshold;
  const before = cellsBefore(day, nights, frozen);
  const kept = before.missed === 1 ? cellsBefore(day - 1, nights, frozen).cells : before.cells;
  const canFreeze = useFreeze && kept >= RULES.freezeMinCells;
  if (!isFirst) {
    prevMissing = !prev && !frozen.includes(day - 1);
    if (canFreeze && !prevMissing && !regular) freeze = 'night';
  }
  const filled = useFreeze === 'day';
  if (filled) freeze = 'day';
  // Perfect night: the whole window slept (in bed by the evening bound, up after the morning one).
  // No regularity needed, so the first night can be perfect too (Ewen, 06/12).
  const perfect = !filled && win.len >= MIN_WINDOW && inWin >= win.len;
  const ptsIn = (inWin / 60) * RULES.perHourIn;
  const ptsOut = (outside / 60) * RULES.perHourOut;
  const perfectBonus = perfect ? Math.round((ptsIn + ptsOut) * RULES.perfectShare) : 0;
  // Share of the pdv of the hours slept (not of the perfect night bonus), growing with the gauge.
  // A regular night fills a cell; another one loses 3, except with a « Gel de série ».
  const from = freeze === 'night' ? kept : before.cells;
  const cells = filled ? from : regular ? Math.min(GAUGE_CELLS, from + 1) : freeze ? from : afterLoss(from);
  const cellsLost = kept > cells ? kept - cells : 0;
  // Empty gauge after a night that was not regular: the first cell fills without a bonus, so that swinging between short
  // and long nights does not pay (proposal of Claude, 28/12). A night saved before the gauge does not count.
  const pct = !filled && regular && !(from === 0 && prev?.res.cells !== undefined && !isRegular(prev, prev.bounds)) ? gaugePct(cells) : 0;
  const simBonus = Math.round((ptsIn + ptsOut) * pct / 100);
  const base = ptsIn + ptsOut + simBonus + perfectBonus;
  const boost = boostFor(day, 'night', nights);
  const pts = Math.round(base * (boost ? RULES.perfectWeekBoost : 1));
  return {
    dur, inWin, outside, ratio, winLen: win.len, sim: regular ? 1 : 0, isFirst, prevMissing, perfect, ratee,
    ptsIn, ptsOut, cells, cellsLost, gaugePct: pct, freeze, simBonus, perfectBonus, base, buff: false, boost, pts,
  };
}

/** A nap: +10 pdv/h, × 2 on a boost Monday. It does not change perfect nights or regularity. */
export function evaluateNap(nap: { start: number; end: number }, day: Day, nights: Nights): NapResult {
  const dur = nap.end - nap.start;
  const boost = boostFor(day, 'nap', nights);
  const base = (dur / 60) * RULES.perHourNap;
  return { dur, base, boost, pts: Math.round(base * (boost ? RULES.perfectWeekBoost : 1)) };
}

export function napError(start: number, end: number, napsToday: number): string | null {
  if (napsToday >= RULES.maxNapsPerDay) return 'Deux siestes par jour au plus.';
  if (end <= start) return 'La fin doit venir après le début.';
  return null;
}

export interface WeekStats {
  pts: number;
  nightMin: number;
  napMin: number;
  perfect: number;
  /** nights with the whole window slept */
  full: number;
  /** nights counted in the average: the saved ones (Ewen, 17/12) */
  count: number;
  /** average sleep per saved night (a missed night does not weigh in it); null before the first saved night */
  avg: number | null;
  napAvg: number;
  isPerfect: boolean;
  /** the week earned the x2 boost of the next Monday (N+1 perfect nights, or a perfect week) */
  boost: boolean;
  /** perfect nights of the week before (for the recap) */
  prevFull: number;
}

/**
 * Stats of the week starting on `monday`, seen on `today`.
 * The average counts only the saved nights up to today (Ewen, 17/12: « si une personne a manqué une nuit
 * elle ne pèse pas dans sa moyenne »): 7 h slept and a missed night = 7 h. Naps are averaged over the same nights.
 * The zone bonus is not in `pts`, as in week_pts (SQL): it only goes to the shop total (Ewen, 28/12).
 */
export function weekStats(monday: Day, today: Day, nights: Nights, naps: Record<string, Nap[]>): WeekStats {
  let count = 0;
  let pts = 0, nightMin = 0, napMin = 0, perfect = 0, full = 0;
  for (let d = monday; d < monday + 7; d++) {
    const n = nights[d];
    if (n && d <= today) count++;
    if (n) {
      pts += n.res.pts;
      nightMin += n.res.dur;
      if (n.res.perfect) perfect++;
      if (fullNight(n)) full++;
    }
    for (const p of naps[d] ?? []) {
      pts += p.res.pts;
      napMin += p.res.dur;
    }
  }
  return {
    pts, nightMin, napMin, perfect, full, count,
    avg: count ? nightMin / count : null,
    napAvg: count ? napMin / count : 0,
    isPerfect: perfectWeek(monday, nights),
    boost: boostEarned(monday, nights),
    prevFull: perfectCount(monday - 7, nights),
  };
}

/** What fills a cell of the gauge, with your own window: « Endors-toi à 23h au plus tard et réveille-toi à 7h au plus tôt ». */
export const regularAdvice = (b: Bounds): string =>
  `Endors-toi à ${fmtClock(b.start + regularGap(b))} au plus tard et réveille-toi à ${fmtClock(b.end - regularGap(b))} au plus tôt`;

/** 30 -> "00h30", 360 -> "6h", 1410 -> "23h30": bed and wake times in the night sentence (Ewen, 02/12) */
export const fmtClock = (m: number): string => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  const h = Math.floor(x / 60);
  const r = x % 60;
  return `${h === 0 ? '00' : h}h${r ? pad(r) : ''}`;
};

/** pdv of the night's sleep shown in the sentence: inside + outside the bounds, plus the perfect night bonus. */
export const sleepPts = (r: NightResult): number => Math.round(r.ptsIn + r.ptsOut) + r.perfectBonus;

/** Part of the window slept, as fractions of the window (0 = evening bound, 1 = morning bound), for the gauge. */
export function windowSpan(n: NightTimes, b: Bounds): { from: number; to: number } {
  const win = windowOf(b);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  const from = clamp((Math.max(n.bed, win.ws) - win.ws) / win.len);
  const to = Math.max(from, clamp((Math.min(n.wake, win.we) - win.ws) / win.len));
  return { from, to };
}
