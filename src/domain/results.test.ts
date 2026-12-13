import { describe, expect, it } from 'vitest';
import { minutesToResults, resultsCountdown } from './results.ts';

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
