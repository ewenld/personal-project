import { compareWeeks, cumulWeek, dayValue, passesLastWeek } from './activity.ts';
import { hueOf, initialOf } from './avatar.ts';
import { addNap, addNight, aheadDemoState, emptyState } from './state.ts';
import type { AppState } from './types.ts';

const MON = 20416; // a Monday

function withNights(): AppState {
  let s = emptyState(MON + 9);
  const put = (r: { state: AppState | null }) => { s = r.state!; };
  put(addNight(s, MON, '22:00', '07:00')); // last week, Monday: 9 h
  put(addNight(s, MON + 1, '23:00', '07:00')); // Tuesday: 8 h
  put(addNap(s, MON + 1, '14:00', '14:30'));
  put(addNight(s, MON + 7, '22:00', '08:00')); // this week, Monday: 10 h
  put(addNight(s, MON + 9, '22:00', '06:00')); // Wednesday: 8 h
  return s;
}

describe('profile activity', () => {
  it('adds the night and the naps of a day, in minutes or pdv', () => {
    const s = withNights();
    expect(dayValue(s, MON + 1, 'sleep')).toBe(8 * 60 + 30);
    expect(dayValue(s, MON + 1, 'pts')).toBe(s.nights[MON + 1].res.pts + s.naps[MON + 1][0].res.pts);
    expect(dayValue(s, MON + 2, 'pts')).toBe(0);
  });

  it('keeps a running total from Monday to Sunday', () => {
    expect(cumulWeek(withNights(), MON, 'sleep')).toEqual([540, 1050, 1050, 1050, 1050, 1050, 1050]);
  });

  it('compares this week with last week up to the same weekday', () => {
    const c = compareWeeks(withNights(), MON + 9, 'sleep');
    expect(c.idx).toBe(2);
    expect(c.curV).toBe(600 + 480);
    expect(c.prevV).toBe(1050);
    expect(c.delta).toBe(30);
  });

  it('has nothing to compare with when last week is empty', () => {
    const c = compareWeeks(withNights(), MON + 23, 'pts');
    expect(c.prev).toBeNull();
    expect(c.delta).toBeNull();
  });
});

describe('passing last week in hours of sleep', () => {
  const log = (s: AppState, day: number, bed: string, wake: string) => addNight(s, day, bed, wake).state!;

  it('is true once, on the night that passes last week', () => {
    let s = aheadDemoState(MON + 7);
    const wed = MON + 9;
    expect(s.simDays).toBe(2);
    expect(passesLastWeek(s, wed - 1)).toBe(false); // 14 h 30 against 15 h
    expect(passesLastWeek(s, wed)).toBe(false); // night not logged yet
    s = log(s, wed, '22:00', '08:00');
    expect(passesLastWeek(s, wed)).toBe(true);
    expect(passesLastWeek(log(s, wed + 1, '22:00', '08:00'), wed + 1)).toBe(false);
  });

  it('waits for Tuesday, and needs a last week', () => {
    let s = log(log(emptyState(MON + 7), MON, '23:00', '07:00'), MON + 1, '23:00', '07:00');
    s = log(s, MON + 7, '22:00', '08:00');
    expect(passesLastWeek(s, MON + 7)).toBe(false);
    s = log(s, MON + 8, '22:00', '08:00');
    expect(passesLastWeek(s, MON + 8)).toBe(true);
    expect(passesLastWeek(s, MON + 1)).toBe(false);
  });

  it('leaves the message to the next night when a nap passed last week', () => {
    let s = log(log(log(emptyState(MON + 7), MON, '23:00', '07:00'), MON + 1, '23:00', '07:00'), MON + 2, '23:00', '07:00');
    s = log(log(s, MON + 7, '23:00', '07:00'), MON + 8, '23:00', '07:00');
    s = addNap(s, MON + 8, '14:00', '14:30').state!;
    expect(passesLastWeek(s, MON + 8)).toBe(false);
    expect(passesLastWeek(log(s, MON + 9, '23:00', '07:00'), MON + 9)).toBe(true);
  });
});

describe('avatar', () => {
  it('draws the same colour for the same name, and the first letter', () => {
    expect(hueOf('Ewen')).toBe(hueOf('Ewen'));
    expect(hueOf('Ewen')).not.toBe(hueOf('Léa'));
    expect(initialOf(' élise')).toBe('É');
    expect(initialOf('')).toBe('');
  });
});
