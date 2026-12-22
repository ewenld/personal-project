import { describe, expect, it } from 'vitest';
import { ladderZone, rankOf, sortLadder, type LadderRow } from '../data/social.ts';
import { minutesToResults, resultsCountdown, zoneEnd, zonePts } from './results.ts';

// 14/12/2026 is a Monday; Paris is UTC+1 in December.
const at = (iso: string) => new Date(iso);

describe('résultats du dimanche 20 h, heure de Paris', () => {
  it('compte les minutes jusqu’au dimanche 20 h de Paris', () => {
    expect(minutesToResults(at('2026-12-20T18:00:00Z'))).toBe(60); // dimanche 19 h à Paris
    expect(minutesToResults(at('2026-12-20T19:00:00Z'))).toBe(0); // dimanche 20 h à Paris
  });
  it('affiche des jours, puis des heures le dernier jour', () => {
    expect(resultsCountdown(at('2026-12-14T07:00:00Z'))).toBe('Encore 6 jours'); // lundi 8 h
    expect(resultsCountdown(at('2026-12-17T09:00:00Z'))).toBe('Encore 3 jours'); // jeudi 10 h
    expect(resultsCountdown(at('2026-12-19T07:00:00Z'))).toBe('Encore 1 jour'); // samedi 8 h
    expect(resultsCountdown(at('2026-12-19T19:00:00Z'))).toBe('Plus que 24 heures'); // samedi 20 h
    expect(resultsCountdown(at('2026-12-20T07:30:00Z'))).toBe('Plus que 12 heures'); // dimanche 8 h 30
    expect(resultsCountdown(at('2026-12-20T18:30:00Z'))).toBe('Plus que 1 heure'); // dimanche 19 h 30
  });
  it('annonce les résultats du dimanche 20 h à minuit', () => {
    expect(resultsCountdown(at('2026-12-20T20:00:00Z'))).toBe('Les résultats sont tombés !');
  });
});

describe('zone bonus : top 20 % du classement', () => {
  const z = (ranks: number[]) => zoneEnd(ranks, ranks.map(() => 10));
  it('garde au moins le 1er, pas de zone à un seul membre', () => {
    expect(z([1, 2, 3, 4])).toBe(1);
    expect(z([1])).toBe(0);
    expect(z([])).toBe(0);
  });
  it('arrondit le top 20 % au-dessus, sans dépasser la 4e place', () => {
    expect(z([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])).toBe(3);
    expect(z([1, 2, 3, 4, 5, 6])).toBe(2);
    expect(z(Array.from({ length: 60 }, (_, i) => i + 1))).toBe(4);
  });
  it('compte les ex aequo, pas ceux qui n\'ont aucun pdv', () => {
    expect(z([1, 1, 3, 4])).toBe(2);
    expect(zoneEnd([1, 1], [0, 0])).toBe(0);
  });
  it('donne 100, 80, 50 puis 30 pdv selon la place', () => {
    expect([1, 2, 3, 4, 5].map(zonePts)).toEqual([100, 80, 50, 30, 0]);
  });
});

describe('classement par heures de sommeil', () => {
  const row = (name: string, pts: number, sleepMin: number): LadderRow =>
    ({ userId: name, name, photo: null, pts, sleepMin, isMe: false, nightToday: false, badge: null });
  const rows = [row('Ana', 300, 2400), row('Ben', 200, 3000), row('Cyd', 100, 3000), row('Dan', 0, 0)];
  it('trie par heures, ex aequo au même rang, avec sa propre zone bonus', () => {
    const s = sortLadder(rows, 'sleepMin');
    expect(s.map((r) => r.name)).toEqual(['Ben', 'Cyd', 'Ana', 'Dan']);
    expect(s.map((_, i) => rankOf(s, i, 'sleepMin'))).toEqual([1, 1, 3, 4]);
    expect([ladderZone(rows), ladderZone(s, 'sleepMin')]).toEqual([1, 2]);
    expect(rows[0].name).toBe('Ana'); // the ladder in pdv is left as it was
  });
});
