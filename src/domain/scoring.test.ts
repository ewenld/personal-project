// Run with `npm test` (Vitest, globals enabled).
import { buildNight, overlap, upsertNight, weekOf, seedDemo, weekHoursInWindow } from './nights.ts';
import { evaluateNight, similarity, weekPdv } from './scoring.ts';
import { fmtTotal } from './time.ts';

const bounds = { start: 22 * 60, end: 8 * 60 };
const night = (bed: string, wake: string, day: number) => buildNight(bed, wake, new Date(2026, 10, day));
const pdvOf = (nights: ReturnType<typeof night>[], i: number) => evaluateNight(nights, nights[i], bounds).pdv;

describe('nights', () => {
  it('puts bedtime on the previous day when it is after the wake time', () => {
    const n = night('23:00', '07:00', 20);
    expect([new Date(n.bed).getDate(), new Date(n.wake).getDate()]).toEqual([19, 20]);
  });

  it('keeps an after-midnight bedtime on the same day', () => {
    const n = night('00:30', '08:00', 20);
    expect(new Date(n.bed).getDate()).toBe(20);
  });

  it('counts only hours inside the window', () => {
    expect(overlap(night('21:40', '07:00', 18), bounds)).toBeCloseTo(9, 5);
    expect(overlap(night('22:20', '08:30', 19), bounds)).toBeCloseTo(9 + 40 / 60, 5);
    expect(overlap(night('14:00', '15:00', 19), bounds)).toBe(0);
  });

  it('keeps one night per wake-up day', () => {
    const nights = upsertNight([night('22:00', '07:00', 19)], night('23:00', '07:00', 19));
    expect(nights).toHaveLength(1);
  });

  it('builds a Monday to Sunday week', () => {
    const now = new Date(2026, 10, 20, 23, 0);
    const week = weekOf(now, seedDemo(now));
    expect(week[0].date.getDate()).toBe(16);
    expect(week.map((d) => d.isToday)).toEqual([false, false, false, false, true, false, false]);
    expect(fmtTotal(weekHoursInWindow(week, bounds))).toBe('37h05');
  });
});

describe('scoring', () => {
  it('measures similarity with yesterday inside the window', () => {
    expect(similarity(night('22:00', '07:00', 19), night('22:00', '07:00', 20), bounds)).toBe(1);
    expect(similarity(night('22:00', '07:00', 19), night('23:00', '07:00', 20), bounds)).toBeCloseTo(8 / 9, 5);
    expect(similarity(night('22:00', '07:00', 19), null, bounds)).toBeNull();
  });

  it('gives 10 pdv per hour inside the window', () => {
    expect(pdvOf([night('22:00', '07:00', 20)], 0)).toBe(90);
  });

  it('gives 5 pdv per hour outside the window', () => {
    expect(pdvOf([night('21:00', '07:00', 20)], 0)).toBe(95);
  });

  it('adds 20 pdv when similarity is above 80 %', () => {
    expect(pdvOf([night('22:00', '07:00', 19), night('22:10', '07:00', 20)], 1)).toBe(108);
  });

  it('adds 50 pdv for a perfect night', () => {
    const nights = [night('22:00', '08:00', 19), night('22:00', '08:00', 20)];
    const r = evaluateNight(nights, nights[1], bounds);
    expect([r.perfect, r.pdv]).toEqual([true, 170]);
  });

  it('boosts by 25 % when getting back on track', () => {
    const nights = [night('01:30', '06:00', 19), night('22:00', '07:00', 20)];
    const r = evaluateNight(nights, nights[1], bounds);
    expect([r.comeback, r.pdv]).toEqual([true, 113]);
  });

  it('sums the week', () => {
    const now = new Date(2026, 10, 20, 23, 0);
    const nights = seedDemo(now);
    expect(weekPdv(weekOf(now, nights), nights, bounds)).toBe(435);
  });
});
