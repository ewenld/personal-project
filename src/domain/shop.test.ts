import { emptyState, addNight, addNap } from './state.ts';
import { balanceOf, buy, earnedPts, fmtPts } from './shop.ts';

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
