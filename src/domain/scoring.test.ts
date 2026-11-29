// Run with `npm test` (Vitest, globals enabled).
import type { AppState } from './types.ts';
import { inWindow, toNight, windowOf } from './nights.ts';
import { boostFor, evaluateNap, perfectWeek, regularity, sideScore, weekStats } from './scoring.ts';
import { addNap, addNight, demoState, emptyState, historyWeeks, migrateV1, recapDue, setBounds } from './state.ts';
import { dayNum, fmtDur, mondayOf, weekdayIdx } from './time.ts';

const bounds = { start: 22 * 60, end: 8 * 60 };
/** Monday 16 November 2026 */
const MON = dayNum(new Date(2026, 10, 16));

/** Saves nights on consecutive days from `first`; null = night not saved. */
function withNights(list: ([string, string] | null)[], first = MON, s: AppState = emptyState(first)): AppState {
  list.forEach((n, i) => {
    if (!n) return;
    const r = addNight(s, first + i, n[0], n[1]);
    if (!r.state) throw new Error(r.error);
    s = r.state;
  });
  return s;
}
const res = (s: AppState, day: number) => s.nights[day].res;
const PERFECT_WEEK: [string, string][] = Array.from({ length: 7 }, () => ['22:00', '08:00']);

describe('time', () => {
  it('starts weeks on Monday', () => {
    expect(weekdayIdx(MON)).toBe(0);
    expect(mondayOf(MON + 6)).toBe(MON);
    expect(mondayOf(MON + 7)).toBe(MON + 7);
  });
});

describe('nights', () => {
  it('places bedtime before noon after midnight, and from noon on the day before', () => {
    expect(toNight('23:00', '07:00')).toEqual({ bed: 1380, wake: 1860 });
    expect(toNight('00:30', '08:00')).toEqual({ bed: 1470, wake: 1920 });
  });

  it('rounds times to 10 minutes', () => {
    expect(toNight('22:04', '07:56')).toEqual({ bed: 1320, wake: 1920 });
  });

  it('counts only minutes inside the window', () => {
    expect(windowOf(bounds).len).toBe(600);
    expect(inWindow(toNight('21:40', '07:00'), bounds)).toBe(540);
    expect(inWindow(toNight('22:20', '08:30'), bounds)).toBe(580);
  });

  it('saves one night per day, once', () => {
    const s = withNights([['22:00', '07:00']]);
    expect(addNight(s, MON, '23:00', '07:00').error).toBe('La nuit du jour est déjà saisie.');
  });

  it('refuses nights over 16 h and bounds over 16 h', () => {
    expect(addNight(emptyState(MON), MON, '12:00', '07:00').error).toBe('Plus de 16h de sommeil : vérifie tes heures.');
    expect(setBounds(emptyState(MON), { start: 14 * 60, end: 8 * 60 }).error).toBe('La fenêtre fait 16h au plus.');
  });

  it('keeps the points of saved nights when the bounds change', () => {
    let s = withNights([['22:00', '08:00']]);
    s = setBounds(s, { start: 23 * 60, end: 7 * 60 }).state!;
    expect(res(s, MON).pts).toBe(100);
  });
});

describe('regularity', () => {
  it('is 100 % within 30 minutes on each side', () => {
    expect(regularity(toNight('22:00', '08:00'), toNight('22:00', '08:30'))).toBe(1);
    expect(regularity(toNight('22:00', '08:00'), toNight('22:30', '07:30'))).toBe(1);
  });

  it('removes 20 points per extra half hour on a side, then averages both sides', () => {
    expect(sideScore(31)).toBe(0.8);
    expect(sideScore(60)).toBe(0.8);
    expect(sideScore(61)).toBe(0.6);
    expect(sideScore(300)).toBe(0);
    // wake-up 2 h earlier: 40 % on that side, 100 % on bedtime
    expect(regularity(toNight('22:00', '06:00'), toNight('22:00', '08:00'))).toBe(0.7);
  });
});

describe('night points', () => {
  it('gives 10 pdv per hour inside the window', () => {
    expect(res(withNights([['22:00', '07:00']]), MON).pts).toBe(90);
  });

  it('gives 5 pdv per hour outside the window', () => {
    expect(res(withNights([['21:00', '07:00']]), MON).pts).toBe(95);
  });

  it('does not compute regularity for the first night', () => {
    const r = res(withNights([['22:00', '08:00']]), MON);
    expect([r.isFirst, r.sim, r.perfect]).toEqual([true, null, false]);
  });

  it('adds 20 pdv when regularity is above 80 %', () => {
    expect(res(withNights([['22:00', '07:00'], ['22:10', '07:00']]), MON + 1).pts).toBe(108);
  });

  it('adds 50 more for a perfect night (bonuses add up)', () => {
    const r = res(withNights([['22:00', '08:00'], ['22:00', '08:00']]), MON + 1);
    expect([r.perfect, r.simBonus, r.perfectBonus, r.pts]).toEqual([true, 20, 50, 170]);
  });

  it('allows 30 minutes of gap and sleeping past the bounds for a perfect night', () => {
    expect(res(withNights([['22:00', '08:00'], ['21:30', '08:30']]), MON + 1).perfect).toBe(true);
    expect(res(withNights([['22:00', '08:00'], ['22:00', '06:00']]), MON + 1).perfect).toBe(false);
  });

  it('multiplies the total by 1.25 when getting back on track', () => {
    const r = res(withNights([['01:30', '06:00'], ['22:00', '07:00']]), MON + 1);
    expect([r.buff, r.pts]).toEqual([true, 113]);
  });

  it('treats a night not saved as off track with 0 % regularity', () => {
    const r = res(withNights([['22:00', '08:00'], null, ['22:00', '08:00']]), MON + 2);
    expect([r.prevMissing, r.sim, r.ratee, r.buff, r.pts]).toEqual([true, 0, true, true, 125]);
  });
});

describe('perfect week boost', () => {
  it('needs 7 nights with the whole window slept, regularity not required', () => {
    const s = withNights([['22:00', '08:00'], ['21:00', '08:00'], ['22:00', '09:30'], ['22:00', '08:00'], ['20:00', '08:00'], ['22:00', '08:00'], ['22:00', '08:00']]);
    expect(perfectWeek(MON, s.nights)).toBe(true);
    expect(perfectWeek(MON, withNights([...PERFECT_WEEK.slice(0, 6), ['22:30', '08:00']]).nights)).toBe(false);
  });

  it('doubles the Monday→Tuesday night only', () => {
    const s = withNights([...PERFECT_WEEK, ['22:00', '08:00'], ['22:00', '08:00'], ['22:00', '08:00']]);
    expect([res(s, MON + 7).boost, res(s, MON + 8).boost, res(s, MON + 9).boost]).toEqual([false, true, false]);
    expect(res(s, MON + 8).pts).toBe(340);
  });

  it('stacks with the × 1.25 comeback', () => {
    const s = withNights([...PERFECT_WEEK, ['01:00', '07:00'], ['22:00', '08:00']]);
    expect(res(s, MON + 8).pts).toBe(250);
  });

  it('doubles Monday naps', () => {
    const s = withNights(PERFECT_WEEK);
    expect(boostFor(MON + 7, 'nap', s.nights)).toBe(true);
    expect(evaluateNap({ start: 840, end: 870 }, MON + 7, s.nights).pts).toBe(10);
    expect(evaluateNap({ start: 840, end: 870 }, MON + 8, s.nights).pts).toBe(5);
  });
});

describe('naps', () => {
  it('gives 10 pdv per hour, 2 naps a day at most', () => {
    let s = emptyState(MON);
    s = addNap(s, MON, '14:00', '15:30').state!;
    s = addNap(s, MON, '16:00', '16:20').state!;
    expect(s.naps[MON].map((p) => p.res.pts)).toEqual([15, 3]);
    expect(addNap(s, MON, '18:00', '18:30').error).toBe('Deux siestes par jour au plus.');
    expect(addNap(emptyState(MON), MON, '15:00', '14:00').error).toBe('La fin doit venir après le début.');
  });

  it('does not change the next night', () => {
    let s = withNights([['22:00', '08:00']]);
    s = addNap(s, MON, '14:00', '15:00').state!;
    s = withNights([null, ['22:00', '08:00']], MON, s);
    expect(res(s, MON + 1).pts).toBe(170);
  });
});

describe('week stats', () => {
  it('averages over the days gone by, a night not saved counts 0 h', () => {
    const s = withNights([['22:00', '08:00'], null, ['22:00', '07:00']]);
    // seen on Thursday before saving: Monday, Tuesday, Wednesday count
    const st = weekStats(MON, MON + 3, s.nights, s.naps);
    expect([st.count, fmtDur(st.avg!), st.pts]).toEqual([3, '6h20', 100 + 113]);
  });

  it('counts today once its night is saved, and adds naps to the points', () => {
    let s = withNights([['22:00', '08:00']]);
    s = addNap(s, MON, '14:00', '14:30').state!;
    const st = weekStats(MON, MON, s.nights, s.naps);
    expect([st.count, st.avg, st.napMin, st.pts]).toEqual([1, 600, 30, 105]);
  });
});

describe('recap and history', () => {
  it('shows the recap once per new week, when last week has data', () => {
    const s = withNights([['22:00', '08:00']]);
    expect(recapDue(s, MON + 3)).toBe(null);
    expect(recapDue(s, MON + 8)).toBe(MON);
    expect(recapDue({ ...s, recapSeen: MON + 7 }, MON + 8)).toBe(null);
    expect(recapDue(s, MON + 15)).toBe(null);
  });

  it('lists weeks back to the first one with data', () => {
    const s = withNights([['22:00', '08:00']]);
    expect(historyWeeks(s, MON + 15)).toEqual([MON + 14, MON + 7, MON]);
  });

  it('demo data: last week is perfect and the recap is due', () => {
    const today = MON + 15; // Tuesday 1 December
    const s = demoState(today);
    expect(perfectWeek(MON + 7, s.nights)).toBe(true);
    expect(recapDue(s, today)).toBe(MON + 7);
    expect(Object.keys(s.nights).map(Number).filter((d) => d >= MON + 14)).toEqual([MON + 14]);
  });

  it('migrates version 1 nights', () => {
    const wake = new Date(2026, 10, 17, 8, 0).getTime();
    const bed = new Date(2026, 10, 16, 22, 0).getTime();
    const s = migrateV1({ bounds, nights: [{ bed, wake }], simDays: 0 }, MON + 1);
    expect([s.nights[MON + 1].bed, s.nights[MON + 1].wake, s.nights[MON + 1].res.pts]).toEqual([1320, 1920, 100]);
  });
});
