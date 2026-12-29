import { emptyState, addNight, addNap, addNightWithFreeze, editNight, fillOffer, fillYesterday, forgotOffer, freezeOffer } from './state.ts';
import { freezeInReserve, freezeWait, balanceOf, buy, earnedPts, fmtPts } from './shop.ts';

describe('pdv shop (Ewen, 17/12)', () => {
  const day = 20412;
  let s = emptyState(day);
  for (let d = day - 20; d <= day; d++) s = addNight(s, d, '22:00', '08:00').state ?? s;
  s = addNap(s, day, '14:00', '15:00').state ?? s;
  s = { ...s, bonuses: { [day - 3]: 100 } };

  it('counts every pdv earned: nights, naps and zone bonuses', () => {
    let nights = 0;
    for (const n of Object.values(s.nights)) nights += n.res.pts;
    expect(earnedPts(s)).toBe(nights + 10 + 100);
    expect(balanceOf(s)).toBe(earnedPts(s));
  });

  it('trades 1000 pdv for a cookie voucher, without touching the nights', () => {
    const r = buy(s, 'cookie', day);
    expect(r.error).toBeNull();
    expect(r.state!.purchases).toEqual([{ item: 'cookie', price: 1000, day }]);
    expect(balanceOf(r.state!)).toBe(balanceOf(s) - 1000);
    expect(r.state!.nights).toBe(s.nights);
  });

  it('makes the next cookies cost 10 000 pdv (Ewen, 22/12)', () => {
    const rich = { ...s, bonuses: { [day - 3]: 20000 } };
    const one = buy(rich, 'cookie', day).state!;
    expect(buy(s, 'cookie', day).state!.purchases![0].price).toBe(1000);
    const two = buy(one, 'cookie', day);
    expect(two.error).toBeNull();
    expect(two.state!.purchases!.map((p) => p.price)).toEqual([1000, 10000]);
    const poorAfterOne = buy(s, 'cookie', day).state!;
    expect(buy(poorAfterOne, 'cookie', day).error).toBe(`Il te manque ${10000 - balanceOf(poorAfterOne)} pdv.`);
  });

  it('refuses when pdv are missing, or for an unknown item', () => {
    const poor = emptyState(day);
    expect(buy(poor, 'cookie', day)).toEqual({ state: null, error: 'Il te manque 1000 pdv.' });
    expect(buy(s, 'voiture', day).error).toMatch(/n’existe plus/);
  });

  it('writes numbers the French way', () => {
    expect(fmtPts(3695)).toBe('3 695');
  });
});

describe('gel de série (Ewen, 28/12), 100 pdv when used, once a week (29/12 19:36)', () => {
  const D = 20413;
  const P: [string, string] = ['22:00', '08:00'], LATE: [string, string] = ['02:00', '09:00'];
  /** `list` from day D; the gel is used whenever it is proposed for a late night */
  const from = (list: ([string, string] | null)[], gel = false) => {
    let s: ReturnType<typeof emptyState> = { ...emptyState(D), bonuses: { 0: 100 } };
    list.forEach((n, i) => { if (n) s = (gel && freezeOffer(s, D + i, ...n) ? addNightWithFreeze : addNight)(s, D + i, ...n).state!; });
    return s;
  };

  it('keeps the gauge through one late night, without its bonus', () => {
    const s = from([P, P, P, P, LATE, P], true);
    expect(s.nights[D + 4].res).toMatchObject({ freeze: 'night', cells: 4, simBonus: 0, pts: 65 });
    expect(s.nights[D + 5].res).toMatchObject({ cells: 5, pts: 140 });
    expect(from([P, P, P, P, LATE, P]).nights[D + 5].res.cells).toBe(2); // without it: 4 − 3 + 1
  });

  it('is only proposed when cells are at stake, from the first one, once a week', () => {
    expect([freezeOffer(from([P]), D + 1, ...LATE), freezeOffer(from([P]), D + 1, ...P), freezeOffer(from([LATE]), D + 1, ...LATE)]).toEqual([{ cells: 1, price: 100 }, null, null]);
    expect(freezeOffer({ ...from([P]), bonuses: {} , purchases: [{ item: 'cookie', price: 50, day: D }] }, D + 1, ...LATE)).toBeNull(); // too few pdv
    expect(addNight(from([P]), D + 1, ...LATE).state!.nights[D + 1].res.freeze).toBeUndefined();
    const used = from([P, LATE, P, P, P, P, P, P], true);
    expect([freezeWait(used, D + 7), freezeOffer(from([P, LATE, P], true), D + 3, ...LATE), freezeOffer(used, D + 8, ...LATE)]).toEqual([1, null, { cells: 5, price: 100 }]);
    expect(balanceOf(used)).toBe(earnedPts(used) - 100);
    // a gel already paid (shop of 29/12, or a corrected night) is used first
    const held = { ...from([P]), purchases: [{ item: 'gel', price: 50, day: D }] };
    expect(balanceOf(addNightWithFreeze(held, D + 1, ...LATE).state!)).toBe(earnedPts(addNightWithFreeze(held, D + 1, ...LATE).state!) - 50);
    const fixed = editNight(addNightWithFreeze(from([P]), D + 1, ...LATE).state!, D + 1, ...P).state!;
    expect([freezeInReserve(fixed), fixed.purchases!.length]).toEqual([true, 1]);
    expect(buy(used, 'gel', D + 8).error).toMatch(/n’existe plus/);
  });

  it('proposes to fill the forgotten night of yesterday, whatever the gauge', () => {
    const FREE = { wait: 0, missing: 0, price: 100 };
    const s = from([P, P, P, P, P]), T = D + 6; // D + 5 forgotten
    expect([forgotOffer(s, T), fillOffer(s, T), forgotOffer(s, D + 5)]).toEqual([5, FREE, null]);
    expect(forgotOffer(from([LATE]), D + 2)).toBe(0); // nothing to lose, but its pdv to get
    // refused, or tonight saved: not proposed again, but the column still opens it
    const no = { ...s, freezeNo: T - 1 }, saved = addNight(s, T, ...P).state!;
    expect([forgotOffer(no, T), fillOffer(no, T), forgotOffer(saved, T), fillOffer(saved, T)]).toEqual([null, FREE, null, FREE]);
    // a frozen night: 10 h of pdv, no bonus, and the gauge does not move
    const ok = fillYesterday(s, T, ...P).state!;
    expect(ok.nights[T - 1].res).toMatchObject({ freeze: 'day', cells: 5, cellsLost: 0, pts: 100, perfect: false });
    expect(fillYesterday(s, T, ...LATE).state!.nights[T - 1].res).toMatchObject({ freeze: 'day', cells: 5, cellsLost: 0 });
    expect(fillYesterday(from([P, P]), D + 3, ...P).state!.nights[D + 2].res.cells).toBe(2);
    // same night of today, whether yesterday was filled before or after
    expect(fillYesterday(saved, T, ...P).state!.nights).toEqual(addNight(ok, T, ...P).state!.nights);
    // a day already frozen is filled without another gel
    expect(fillYesterday({ ...s, frozenDays: [T - 1] }, T, ...P).state!.frozenDays).toEqual([]);
    expect(ok.purchases).toEqual([{ item: 'gel', price: 100, day: T }]);
    // too few pdv: the column says how many are missing, nothing opens by itself
    const poor = { ...from([LATE]), bonuses: { 0: 0 } };
    expect([fillOffer(poor, D + 2), forgotOffer(poor, D + 2)]).toEqual([{ wait: 0, missing: 35, price: 100 }, null]);
    // once a week, not two days later, and nothing before the first night
    const next = addNight(ok, T, ...P).state!;
    expect([fillOffer(next, T + 2), forgotOffer(next, T + 2), fillYesterday(next, T + 2, ...P).state, fillOffer(emptyState(T), T)]).toEqual([{ wait: 5, missing: 0, price: 100 }, null, null, null]);
  });
});
