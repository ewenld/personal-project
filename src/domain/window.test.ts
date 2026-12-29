import { describe, expect, it } from 'vitest';
import type { AppState } from './types.ts';
import { addNight, emptyState, setBounds } from './state.ts';
import { acceptOffer, declineOffer, windowOffer } from './window.ts';
import { windowOf } from './nights.ts';

const D = 20451;
type Pair = [string, string];
const add = (s: AppState, from: number, list: Pair[]): AppState => list.reduce((x, [b, w], i) => addNight(x, from + i, b, w).state!, s);
const five = (b: string, w: string): Pair[] => Array.from({ length: 5 }, () => [b, w]);
const len = (s: AppState) => windowOf(s.bounds).len;

describe('window message (Ewen, 29/12)', () => {
  it('moves the window around your usual hours, shorter only if needed, never under 7 h', () => {
    const at = (b: string, w: string) => { const o = windowOffer(add(emptyState(D), D, five(b, w)), D + 4); return o && [o.bounds.start, o.bounds.end]; };
    expect(at('23:30', '07:30')).toEqual([23 * 60, 8 * 60]);
    expect(at('01:00', '07:00')).toEqual([30, 7 * 60 + 30]);
    expect(at('01:00', '10:00')).toEqual([30, 10 * 60 + 30]);
    expect(at('02:00', '07:00')).toBeNull(); // 5 h fits no window of 7 h
    expect(at('22:30', '07:30')).toBeNull(); // already regular
  });

  it('needs 5 nights, at much the same hours', () => {
    expect(windowOffer(add(emptyState(D), D, five('01:00', '07:00').slice(1)), D + 3)).toBeNull();
    const swing: Pair[] = [['01:00', '07:00'], ['22:00', '08:00'], ['01:00', '07:00'], ['22:00', '08:00'], ['01:00', '07:00']];
    expect(windowOffer(add(emptyState(D), D, swing), D + 4)).toBeNull();
  });

  it('tells your usual hours, whatever one odd night', () => {
    const list: Pair[] = [['01:00', '07:00'], ['00:50', '07:00'], ['04:00', '10:00'], ['01:00', '07:10'], ['01:10', '07:00']];
    expect(windowOffer(add(emptyState(D), D, list), D + 4)).toMatchObject({ kind: 'adjust', usual: { bed: 1440 + 60, wake: 1440 + 420 } });
  });

  it('waits 14 days after a no', () => {
    const s = declineOffer(add(emptyState(D), D, five('01:00', '07:00')), D + 4);
    const more = add(s, D + 5, [...five('01:00', '07:00'), ...five('01:00', '07:00'), ...five('01:00', '07:00')]);
    expect([windowOffer(more, D + 17), windowOffer(more, D + 18)?.kind]).toEqual([null, 'adjust']);
  });

  it('adds 15 min to bedtime after 5 regular nights, then waits after a step back', () => {
    let s = acceptOffer(add(emptyState(D), D, five('01:00', '07:00')), D + 4);
    expect([len(s), windowOffer(s, D + 4)]).toEqual([420, null]);
    s = add(s, D + 5, five('01:00', '07:00'));
    expect(windowOffer(s, D + 8)).toBeNull();
    expect(windowOffer(s, D + 9)).toEqual({ kind: 'extend', by: 15, regular: 5, bounds: { start: 15, end: 450 } });
    s = acceptOffer(s, D + 9);
    expect([len(s), windowOffer(s, D + 9)]).toEqual([435, null]);
    // the last night is broken: not today
    expect(windowOffer(add(s, D + 10, [...five('00:50', '07:00').slice(1), ['03:00', '07:00']]), D + 14)).toBeNull();
    // the extension was too much: back to 7 h, and no extension for 14 days
    let back = acceptOffer(add(s, D + 10, five('01:00', '07:00')), D + 14);
    expect([len(back), back.windowPlan?.growFrom]).toEqual([420, D + 28]);
    back = add(back, D + 15, [...five('01:00', '07:00'), ...five('01:00', '07:00'), ...five('01:00', '07:00')]);
    expect([windowOffer(back, D + 27), windowOffer(back, D + 28)?.kind]).toEqual([null, 'extend']);
    // choosing the bounds yourself ends the plan
    expect(setBounds(s, { start: 22 * 60, end: 8 * 60 }).state!.windowPlan).toBeUndefined();
  });

  it('is for every window under 9 h, also set by hand', () => {
    const at = (start: number, end: number, b: string, w: string) => windowOffer(add(emptyState(D, { start, end }), D, five(b, w)), D + 4)?.kind;
    expect(at(23 * 60, 7 * 60, '23:00', '07:00')).toBe('extend');
    expect([at(22 * 60, 7 * 60, '22:00', '07:00'), at(22 * 60, 8 * 60, '22:00', '08:00')]).toEqual([undefined, undefined]);
  });

  it('accepts 4 regular days out of 5, one odd or missing night, but not on the odd one', () => {
    const at = (...odd: number[]) => {
      let s = emptyState(D, { start: 23 * 60, end: 7 * 60 });
      for (let i = 0; i < 5; i++) if (odd[0] !== -1 || i !== 2) s = add(s, D + i, [odd.includes(i) ? ['03:00', '07:00'] : ['23:00', '07:00']]);
      const o = windowOffer(s, D + 4);
      return o?.kind === 'extend' ? o.regular : null;
    };
    expect([at(), at(0), at(3), at(-1), at(4), at(1, 3)]).toEqual([5, 4, 4, 4, null, null]);
  });

  it('ends at 9 h', () => {
    let s = acceptOffer(add(emptyState(D), D, five('01:00', '07:00')), D + 4);
    const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    for (let i = 0; i < 100; i++) {
      s = add(s, D + 5 + i, [[hm(s.bounds.start), hm(s.bounds.end)]]);
      if (windowOffer(s, D + 5 + i)?.kind === 'extend') s = acceptOffer(s, D + 5 + i);
    }
    expect([len(s), s.bounds]).toEqual([540, { start: 22 * 60 + 30, end: 450 }]);
  });
});
