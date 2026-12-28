// Run with `npm test` (Vitest, globals enabled).
import { gaugePct } from './gauge.ts';
import type { AppState } from './types.ts';
import { inWindow, toNight, windowOf } from './nights.ts';
import { boostBadge, boostEarned, boostFor, perfectCount, evaluateNap, fmtClock, nightTip, sleepPts, windowSpan, perfectWeek, regularity, sideScore, weekStats } from './scoring.ts';
import { addNap, addNight, demoState, emptyState, historyWeeks, migrateV1, recapCardWeek, recapDue, setBounds } from './state.ts';
import { avgText, dayNum, fmtDur, mondayOf, weekdayIdx } from './time.ts';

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
    expect(res(s, MON).pts).toBe(110);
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

  it('does not compute regularity for the first night, which can still be perfect', () => {
    const r = res(withNights([['22:00', '08:00']]), MON);
    expect([r.isFirst, r.sim, r.simBonus, r.perfect, r.pts]).toEqual([true, null, 0, true, 110]);
  });

  it('adds 10 % of the night for a first regular night (80 % or more)', () => {
    expect(res(withNights([['22:00', '07:00'], ['22:10', '07:00']]), MON + 1).pts).toBe(97);
    // 1 h of gap with the evening bound only: 90 %, the bonus is earned
    const r = res(withNights([['22:00', '07:00'], ['23:00', '08:00']]), MON + 1);
    expect([r.sim, r.simBonus, r.perfect, r.pts]).toEqual([0.9, 9, false, 99]);
    // below 80 %: no bonus
    expect(res(withNights([['22:00', '07:00'], ['00:10', '08:00']]), MON + 1).simBonus).toBe(0);
  });

  it('adds 10 % for a perfect night, without the regularity share on it', () => {
    const r = res(withNights([['22:00', '08:00'], ['22:00', '08:00']]), MON + 1);
    expect([r.perfect, r.simBonus, r.perfectBonus, r.pts]).toEqual([true, 10, 10, 120]);
  });

  it('fills one cell per regular night, up to 5', () => {
    const s = withNights([...PERFECT_WEEK, ['22:00', '08:00'], ['22:00', '08:00']], MON + 1);
    expect(Array.from({ length: 9 }, (_, i) => res(s, MON + 1 + i).cells)).toEqual([0, 1, 2, 3, 4, 5, 5, 5, 5]);
    expect(res(s, MON + 9).simBonus).toBe(30);
  });

  it('gives +10 % then 5 more per cell, +30 % when full', () => {
    expect([0, 1, 2, 3, 4, 5].map(gaugePct)).toEqual([0, 10, 15, 20, 25, 30]);
  });

  it('loses 3 cells for one bad night, and one good night is enough to fill again (Ewen, 28/12)', () => {
    const R: [string, string] = ['23:00', '07:00'], SHORT: [string, string] = ['03:00', '08:00'];
    const s = withNights([R, R, R, R, R, R, SHORT, R, R]);
    expect([5, 6, 7, 8].map((i) => [res(s, MON + i).cells, res(s, MON + i).cellsLost, res(s, MON + i).gaugePct])).toEqual([[5, 0, 30], [2, 3, 0], [3, 0, 20], [4, 0, 25]]);
    // a day not saved costs the same 3 cells, then the regular night fills one
    const m = withNights([R, R, R, R, R, R, null, R]);
    expect([res(m, MON + 7).cells, res(m, MON + 7).cellsLost]).toEqual([3, 2]);
    // never below 0, and a short night is never regular, even at the same times
    expect(res(withNights([SHORT, SHORT, SHORT]), MON + 2).cells).toBe(0);
  });

  it('never empties the gauge when you come back to your window after a week that drifted (Ewen, 29/12)', () => {
    const s = withNights([['23:00', '08:00'], ['00:00', '08:00'], ['01:00', '08:00'], ['02:00', '08:00'], ['22:00', '08:00'], ['22:00', '08:00']]);
    expect([2, 3, 4, 5].map((i) => [res(s, MON + i).cells, res(s, MON + i).cellsLost])).toEqual([[2, 0], [0, 2], [1, 0], [2, 0]]);
    // a gauge that still has cells goes up too
    const t = withNights([['23:00', '08:00'], ['00:00', '08:00'], ['01:00', '08:00'], ['01:00', '08:00'], ['22:00', '08:00']]);
    expect([res(t, MON + 4).cells, res(t, MON + 4).cellsLost]).toEqual([4, 0]);
  });

  it('counts new hours from their second night', () => {
    const R: [string, string] = ['22:00', '06:00'], N: [string, string] = ['00:00', '08:30'];
    const s = withNights([R, R, R, R, N, N]);
    expect([3, 4, 5].map((i) => res(s, MON + i).cells)).toEqual([3, 0, 1]);
  });

  it('pays regular 8 h nights more than swinging between 6 h and a perfect night', () => {
    const total = (s: AppState) => Object.values(s.nights).reduce((t, n) => t + n.res.pts, 0);
    const fill = (a: [string, string], b: [string, string]) => withNights(Array.from({ length: 28 }, (_, i) => (i % 2 ? b : a)));
    const swing = total(fill(['01:00', '07:00'], ['22:00', '08:00']));
    expect(total(fill(['23:00', '07:00'], ['23:00', '07:00']))).toBeGreaterThan(swing);
    // even with one late Saturday a week
    const late = withNights(Array.from({ length: 28 }, (_, i): [string, string] => (i % 7 === 5 ? ['02:30', '10:30'] : ['23:00', '07:00'])));
    expect(total(late)).toBeGreaterThan(swing);
  });

  it('gives no +25 % after an off-track night any more (Ewen, 29/12); an empty gauge fills its first cell without a bonus', () => {
    const P: [string, string] = ['22:00', '08:00'];
    const s = withNights([P, ['02:00', '08:00'], P, P]);
    expect([2, 3].map((i) => [res(s, MON + i).buff, res(s, MON + i).cells, res(s, MON + i).gaugePct, res(s, MON + i).pts])).toEqual([[false, 1, 0, 110], [false, 2, 15, 125]]);
  });

  it('allows 30 minutes of gap and sleeping past the bounds for a perfect night', () => {
    expect(res(withNights([['22:00', '08:00'], ['21:30', '08:30']]), MON + 1).perfect).toBe(true);
    expect(res(withNights([['22:00', '08:00'], ['22:00', '06:00']]), MON + 1).perfect).toBe(false);
  });

  it('calls a night off track below 70 % of the window, whatever the regularity', () => {
    // 6h50 of a 10h window: off track even with the same times as yesterday
    const short = res(withNights([['01:10', '08:00'], ['01:10', '08:00']]), MON + 1);
    expect([short.sim, short.ratee]).toEqual([0.5, true]); // a short night is not a reference
    // whole window, even 2 h later than yesterday: back to your own hours, so regular (Ewen, 29/12)
    const late = res(withNights([['20:00', '06:00'], ['22:00', '08:00']]), MON + 1);
    expect([late.sim, late.ratee]).toEqual([1, false]);
  });

  it('treats a night not saved as off track; the next one is still compared with the last regular one', () => {
    const r = res(withNights([['22:00', '08:00'], null, ['22:00', '08:00']]), MON + 2);
    expect([r.prevMissing, r.sim, r.ratee, r.pts]).toEqual([true, 1, false, 120]);
  });
});

describe('perfect week boost', () => {
  it('needs 7 nights with the whole window slept, regularity not required', () => {
    const s = withNights([['22:00', '08:00'], ['21:00', '08:00'], ['22:00', '09:30'], ['22:00', '08:00'], ['20:00', '08:00'], ['22:00', '08:00'], ['22:00', '08:00']]);
    expect(perfectWeek(MON, s.nights)).toBe(true);
    expect(perfectWeek(MON, withNights([...PERFECT_WEEK.slice(0, 6), ['22:30', '08:00']]).nights)).toBe(false);
  });

  it('doubles the Sunday→Monday night only (saved on Monday morning)', () => {
    const s = withNights([...PERFECT_WEEK, ['22:00', '08:00'], ['22:00', '08:00']]);
    expect([res(s, MON + 6).boost, res(s, MON + 7).boost, res(s, MON + 8).boost]).toEqual([false, true, false]);
    expect(res(s, MON + 7).pts).toBe(280);
  });

  it('shows the « x2 boost » badge from Sunday 20:00 of a perfect week, then all Monday', () => {
    const s = withNights(PERFECT_WEEK);
    expect(boostBadge(MON + 6, false, s.nights)).toBe(false);
    expect(boostBadge(MON + 6, true, s.nights)).toBe(true);
    expect(boostBadge(MON + 7, false, s.nights)).toBe(true);
    expect(boostBadge(MON + 8, true, s.nights)).toBe(false);
    // 6 perfect nights after a week of 7: no boost (N+1 not reached, not a perfect week).
    const notPerfect = withNights([...PERFECT_WEEK, ...PERFECT_WEEK.slice(0, 6), ['23:00', '08:00']]);
    expect(boostBadge(MON + 13, true, notPerfect.nights)).toBe(false);
  });

  it('gives the boost for one perfect night more than the week before (N+1, Ewen 20/12)', () => {
    const short: [string, string] = ['23:00', '08:00'];
    // Week 1: 2 perfect nights. Week 2: 3 → boost on the next Monday. Week 3: 3 again → no boost.
    const w1 = [PERFECT_WEEK[0], PERFECT_WEEK[1], short, short, short, short, short];
    const w2 = [PERFECT_WEEK[0], PERFECT_WEEK[1], PERFECT_WEEK[2], short, short, short, short];
    const s = withNights([...w1, ...w2, ...w2, short]);
    expect(perfectCount(MON + 7, s.nights)).toBe(3);
    expect(boostEarned(MON, s.nights)).toBe(true); // nothing before: 1 is enough
    expect(boostEarned(MON + 7, s.nights)).toBe(true);
    expect(boostEarned(MON + 14, s.nights)).toBe(false);
    expect(boostFor(MON + 14, 'night', s.nights)).toBe(true);
    expect(boostFor(MON + 21, 'night', s.nights)).toBe(false);
    expect(boostBadge(MON + 13, true, s.nights)).toBe(true);
  });

  it('always gives the boost for a perfect week, even after another one', () => {
    const s = withNights([...PERFECT_WEEK, ...PERFECT_WEEK]);
    expect(boostEarned(MON + 7, s.nights)).toBe(true);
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
    expect(res(s, MON + 1).pts).toBe(120);
  });
});

describe('week stats', () => {
  it('averages over the saved nights only: a missed night does not weigh in it', () => {
    const s = withNights([['22:00', '08:00'], null, ['22:00', '07:00']]);
    // seen on Thursday before saving: Monday and Wednesday count, the missed Tuesday does not
    const st = weekStats(MON, MON + 3, s.nights, s.naps);
    expect([st.count, fmtDur(st.avg!), st.pts]).toEqual([2, '9h30', 110 + 99]);
    // Ewen's example: 7 h slept, then a missed night = 7 h on average
    const t = withNights([['00:00', '07:00'], null]);
    expect(fmtDur(weekStats(MON, MON + 2, t.nights, t.naps).avg!)).toBe('7h');
    // no saved night yet
    expect(weekStats(MON, MON + 2, {}, {}).avg).toBeNull();
  });

  it('counts today once its night is saved, and adds naps to the points', () => {
    let s = withNights([['22:00', '08:00']]);
    s = addNap(s, MON, '14:00', '14:30').state!;
    const st = weekStats(MON, MON, s.nights, s.naps);
    expect([st.count, st.avg, st.napMin, st.pts]).toEqual([1, 600, 30, 115]);
  });
});

describe('recap and history', () => {
  it('shows the recap once per week, on Sunday from 20:00 or at the next opening', () => {
    const s = withNights([['22:00', '08:00']]);
    expect(recapDue(s, MON + 3, true)).toBe(null);
    expect(recapDue(s, MON + 6, false)).toBe(null);
    expect(recapDue(s, MON + 6, true)).toBe(MON);
    // not opened on Sunday evening: shown on Monday or later
    expect(recapDue(s, MON + 8, false)).toBe(MON);
    // seen on Sunday evening (recapSeen = next Monday): not shown again
    expect(recapDue({ ...s, recapSeen: MON + 7 }, MON + 6, true)).toBe(null);
    expect(recapDue({ ...s, recapSeen: MON + 7 }, MON + 8, false)).toBe(null);
    // the week after has no data
    expect(recapDue({ ...s, recapSeen: MON + 7 }, MON + 13, true)).toBe(null);
    expect(recapDue(s, MON + 15, false)).toBe(null);
  });

  it('shows the « résultats de la semaine » card from Sunday 20:00 to Monday 1 h before the wake-up bound', () => {
    const s = withNights([['22:00', '08:00']]); // wake-up bound 08:00
    expect(recapCardWeek(s, MON + 6, false, 19 * 60)).toBe(null);
    expect(recapCardWeek(s, MON + 6, true, 20 * 60)).toBe(MON);
    expect(recapCardWeek(s, MON + 7, false, 6 * 60 + 59)).toBe(MON);
    expect(recapCardWeek(s, MON + 7, false, 7 * 60)).toBe(null);
    expect(recapCardWeek(s, MON + 13, true, 20 * 60)).toBe(null); // next week has no data
  });

  it('lists weeks back to the first one with data', () => {
    const s = withNights([['22:00', '08:00']]);
    expect(historyWeeks(s, MON + 15)).toEqual([MON + 14, MON + 7, MON]);
  });

  it('demo data: last week is perfect and the recap is due', () => {
    const today = MON + 15; // Tuesday 1 December
    const s = demoState(today);
    expect(perfectWeek(MON + 7, s.nights)).toBe(true);
    expect(recapDue(s, today, false)).toBe(MON + 7);
    expect(Object.keys(s.nights).map(Number).filter((d) => d >= MON + 14)).toEqual([MON + 14]);
  });

  it('migrates version 1 nights', () => {
    const wake = new Date(2026, 10, 17, 8, 0).getTime();
    const bed = new Date(2026, 10, 16, 22, 0).getTime();
    const s = migrateV1({ bounds, nights: [{ bed, wake }], simDays: 0 }, MON + 1);
    expect([s.nights[MON + 1].bed, s.nights[MON + 1].wake, s.nights[MON + 1].res.pts]).toEqual([1320, 1920, 110]);
  });
});

describe('nightTip and the saved-night pill', () => {
  const B = { start: 22 * 60, end: 8 * 60 };
  it('gives no perfect-night advice when part of the window was missed', () => {
    const r = res(withNights([['22:00', '08:00'], ['22:30', '07:00']]), MON + 1);
    expect([r.perfect, nightTip(r)]).toEqual([false, '']);
    const p = res(withNights([['22:00', '08:00'], ['21:00', '08:00']]), MON + 1);
    expect([p.perfect, nightTip(p)]).toEqual([true, '']);
  });
  it('writes the times like Ewen asked (« entre 00h30 et 6h »)', () => {
    expect([fmtClock(30), fmtClock(360), fmtClock(1410), fmtClock(1440 + 540)]).toEqual(['00h30', '6h', '23h30', '9h']);
  });
  it('puts inside and outside the bounds in the sentence, and the perfect bonus', () => {
    const r = res(withNights([['23:30', '09:00']]), MON);
    expect(sleepPts(r)).toBe(90);
    const p = res(withNights([['22:00', '08:00'], ['22:00', '08:00']]), MON + 1);
    expect(sleepPts(p)).toBe(110);
  });
  it('places the gauge on the part of the window slept', () => {
    expect(windowSpan({ bed: 1440 + 30, wake: 1440 + 420 }, B)).toEqual({ from: 0.25, to: 0.9 });
    expect(windowSpan({ bed: 1260, wake: 1440 + 540 }, B)).toEqual({ from: 0, to: 1 });
  });
});

describe('avgText (line under the chart, yours and a friend\'s)', () => {
  it('says when there is no night yet, and adds naps from 1 min', () => {
    expect(avgText({ avg: null, napAvg: 0 })).toBe('Moyenne : pas encore de nuit');
    expect(avgText({ avg: 480, napAvg: 0.4 })).toBe(`Moyenne ${fmtDur(480)} par nuit`);
    expect(avgText({ avg: 480, napAvg: 20 })).toBe(`Moyenne ${fmtDur(480)} par nuit + 20 min de sieste`);
  });
});
