import type { AppState } from './types.ts';
import { addNight, emptyState } from './state.ts';
import { dayNum } from './time.ts';
import { badgeOf, badgeLabel } from './badge.ts';

/** Monday 16 November 2026 */
const MON = dayNum(new Date(2026, 10, 16));

function withNights(list: ([string, string] | null)[], first: number): AppState {
  let s = emptyState(first);
  list.forEach((n, i) => {
    if (!n) return;
    const r = addNight(s, first + i, n[0], n[1]);
    if (!r.state) throw new Error(r.error);
    s = r.state;
  });
  return s;
}
const FULL: [string, string] = ['22:00', '08:00'];

describe('avatar badge', () => {
  it('has none before any perfect night', () => {
    expect(badgeOf({})).toBeNull();
    expect(badgeOf(withNights([['23:00', '07:00'], ['00:00', '07:00']], MON).nights)).toBeNull();
  });

  it('is « night » after one perfect night, and stays after worse nights', () => {
    expect(badgeOf(withNights([['23:00', '07:00'], FULL, ['01:00', '06:00']], MON).nights)).toBe('night');
  });

  it('is « week » after 7 full nights from Monday to Sunday, not across two weeks', () => {
    expect(badgeOf(withNights(Array(7).fill(FULL), MON).nights)).toBe('week');
    // Wednesday to Tuesday: 7 full nights in a row, but no whole week.
    expect(badgeOf(withNights(Array(7).fill(FULL), MON + 2).nights)).toBe('night');
    // 6 full nights and a missing Sunday.
    expect(badgeOf(withNights([...Array(6).fill(FULL), null], MON).nights)).toBe('night');
  });

  it('labels the profile pill', () => {
    expect(badgeLabel('night')).toBe('Nuit parfaite réussie');
    expect(badgeLabel('week')).toBe('Semaine parfaite réussie');
  });
});
