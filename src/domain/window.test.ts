import { describe, expect, it } from 'vitest';
import type { AppState } from './types.ts';
import { addNight, emptyState, setBounds } from './state.ts';
import { acceptOffer, declineOffer, windowOffer } from './window.ts';
import { windowFor, windowOf } from './nights.ts';

const D = 20451;
type Pair = [string, string];
const add = (s: AppState, from: number, list: Pair[]): AppState => list.reduce((x, [b, w], i) => addNight(x, from + i, b, w).state!, s);
const five = (b: string, w: string): Pair[] => Array.from({ length: 5 }, () => [b, w]);
const len = (s: AppState) => windowOf(s.bounds).len;

const seven = { start: 30, end: 450 };
const good: Pair = ['01:00', '07:00'];

describe('15 min minutes (Ewen, 29/12)', () => {
  it('after 5 regular nights, then after 5 days with the new window', () => {
    let s = add(emptyState(D, seven), D, five(...good));
    expect([windowOffer(add(emptyState(D, seven), D, five(...good).slice(2)), D + 2), windowOffer(s, D + 4)]).toEqual([null, { kind: 'extend', by: 15, regular: 5, bounds: { start: 15, end: 450 } }]);
    s = acceptOffer(s, D + 4);
    expect([len(s), windowOffer(s, D + 4)]).toEqual([435, null]);
    s = add(s, D + 5, five('00:50', '07:00'));
    expect([windowOffer(s, D + 8), windowOffer(s, D + 9)?.bounds]).toEqual([null, { start: 0, end: 450 }]);
    // choosing the bounds yourself: the message starts again from there
    expect(setBounds(s, { start: 22 * 60, end: 8 * 60 }).state!.windowPlan).toEqual({ since: D + 9 });
  });

  it('moves bedtime 15 min later, never under 7 h, when 4 of 7 nights start too late', () => {
    const w8 = { start: 23 * 60, end: 7 * 60 };
    const at = (...beds: string[]) => windowOffer(add(emptyState(D, w8), D, beds.map((b) => [b, '07:30'])), D + beds.length - 1);
    const L = '00:00', OK = '23:50'; // 50 min of room for 8 h
    expect(at(OK, L, OK, L, OK, L, L)).toEqual({ kind: 'later', by: 15, bounds: { start: 23 * 60 + 15, end: 7 * 60 } });
    expect([at(L, L, L, L, L, L, OK), at(OK, L, OK, L, OK, OK, L), at(L, L, L, L, L, L)]).toEqual([null, null, null]);
    // then 7 nights with the new window before the next message
    const late = (n: number): Pair[] => Array.from({ length: n }, () => ['01:30', '08:00']);
    const s = add(acceptOffer(add(emptyState(D, w8), D, late(7)), D + 6), D + 7, late(7));
    expect([windowOffer(s, D + 12), windowOffer(s, D + 13)?.kind, len(s)]).toEqual([null, 'later', 465]);
    expect(windowOffer(add(emptyState(D, { start: 0, end: 420 }), D, late(7)), D + 6)?.bounds).toEqual({ start: 15, end: 435 });
  });

  it('starts from the real hours, 7 h at least', () => {
    expect(windowFor({ start: 60, end: 420 })).toEqual({ start: 30, end: 450 });
    expect(windowFor({ start: 23 * 60, end: 300 })).toEqual({ start: 22 * 60 + 30, end: 330 });
    expect(windowFor({ start: 0, end: 480 })).toEqual({ start: 0, end: 480 });
  });

  it('waits 14 days after a no', () => {
    const s = declineOffer(add(emptyState(D, seven), D, five(...good)), D + 4);
    const more = add(s, D + 5, [...five(...good), ...five(...good), ...five(...good)]);
    expect([windowOffer(more, D + 17), windowOffer(more, D + 18)?.by]).toEqual([null, 15]);
  });

  it('is for every window under 9 h, also set by hand', () => {
    const at = (start: number, end: number, b: string, w: string) => windowOffer(add(emptyState(D, { start, end }), D, five(b, w)), D + 4)?.by;
    expect(at(23 * 60, 7 * 60, '23:00', '07:00')).toBe(15);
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
    let s = emptyState(D, seven);
    const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    for (let i = 0; i < 100; i++) {
      s = add(s, D + i, [[hm(s.bounds.start), hm(s.bounds.end)]]);
      s = acceptOffer(s, D + i);
    }
    expect([len(s), s.bounds]).toEqual([540, { start: 22 * 60 + 30, end: 450 }]);
  });
});
