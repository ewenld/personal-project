import { emptyState, addNight, addNap, addNightWithFreeze, freezeOffer } from './state.ts';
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

describe('gel de série (Ewen, 28/12)', () => {
  const D = 20413;
  const from = (list: ([string, string] | null)[], gel: boolean) => {
    let s = emptyState(D);
    for (let i = 0; i < 4; i++) s = addNight(s, D + i, '22:00', '08:00').state!;
    if (gel) s = buy(s, 'gel', D + 3).state!;
    list.forEach((n, i) => { if (n) s = (gel && freezeOffer(s, D + 4 + i, n[0], n[1]) ? addNightWithFreeze : addNight)(s, D + 4 + i, n[0], n[1]).state!; });
    return s;
  };
  const P: [string, string] = ['22:00', '08:00'], LATE: [string, string] = ['02:00', '09:00'];
  const res = (s: ReturnType<typeof from>, i: number) => s.nights[D + 4 + i].res;

  it('keeps the gauge through one late night, without its bonus; the +25 % after a short night stays', () => {
    const s = from([LATE, P], true);
    expect([res(s, 0).freeze, res(s, 0).cells, res(s, 0).simBonus, res(s, 0).pts, res(s, 0).secondChance]).toEqual(['night', 3, 0, 65, true]);
    expect([res(s, 1).freeze, res(s, 1).cells, res(s, 1).buff, res(s, 1).pts]).toEqual([undefined, 4, true, 169]);
    expect(res(from([LATE, P], false), 1).cells).toBe(2); // without it: 3 − 2 + 1
  });

  it('skips one day not saved: no pdv for it, the gauge goes on', () => {
    const s = from([null, P], true);
    expect(s.nights[D + 4]).toBeUndefined();
    expect([res(s, 1).freeze, res(s, 1).cells, res(s, 1).buff]).toEqual(['day', 4, true]);
    // two days in a row are too many: the gel stays in reserve
    const two = from([null, null, P], true);
    expect([res(two, 2).freeze, res(two, 2).cells, freezeInReserve(two)]).toEqual([undefined, 1, true]);
  });

  it('is not spent on a regular night or on a gauge with few cells', () => {
    expect(freezeInReserve(from([P], true))).toBe(true);
    let s = buy({ ...emptyState(D), bonuses: { [D]: 50 } }, 'gel', D).state!;
    s = addNight(addNight(s, D, ...P).state!, D + 1, ...LATE).state!;
    expect(freezeInReserve(s)).toBe(true);
  });

  it('is only proposed: nothing is used without a yes, and it can be bought on the spot', () => {
    const s = from([], false);
    expect(freezeOffer(s, D + 4, ...P)).toBeNull();
    expect(freezeOffer(s, D + 4, ...LATE)).toEqual({ kind: 'night', cells: 3, price: 50 });
    expect(freezeOffer(s, D + 5, ...P)).toEqual({ kind: 'day', cells: 3, price: 50 });
    expect(freezeOffer(from([], true), D + 4, ...LATE)!.price).toBe(0);
    const no = addNight(from([], true), D + 4, ...LATE).state!;
    expect([no.nights[D + 4].res.freeze, freezeInReserve(no)]).toEqual([undefined, true]);
    const yes = addNightWithFreeze(s, D + 4, ...LATE).state!;
    expect([yes.purchases!.length, yes.nights[D + 4].res.freeze, freezeInReserve(yes)]).toEqual([1, 'night', false]);
    // a second break in the same week: no offer
    expect(freezeOffer(addNight(yes, D + 5, ...P).state!, D + 6, ...LATE)).toBeNull();
  });

  it('allows one in reserve and one per week', () => {
    expect(buy(from([], true), 'gel', D + 3).error).toMatch(/déjà un gel/);
    const used = from([LATE], true);
    expect([freezeWait(used, D + 5), buy(used, 'gel', D + 10).error]).toEqual([6, 'Un seul gel par semaine.']);
    expect(buy(used, 'gel', D + 11).error).toBeNull();
  });
});
