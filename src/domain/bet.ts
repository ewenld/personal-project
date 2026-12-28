// Bets on a bedtime (Ewen, 29/12): « je te parie que la nuit prochaine je me couche à X heures ». Pure rules, no pdv.
import type { Night } from './types.ts';
import { parseHM } from './time.ts';

export type BetResult = 'won' | 'lost' | 'waiting';

/** "23:00" -> 1380, "00:30" -> 1470: minutes on the timeline of a night's `bed`. Null outside 18:00 → 05:59. */
export function betTarget(hm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hm)) return null;
  const m = parseHM(hm);
  if (m >= 18 * 60) return m;
  return m < 6 * 60 ? m + 1440 : null;
}

/** Won when in bed at the time of the bet or before. A night never saved loses once its day is over. */
export function betResult(target: number, night: Pick<Night, 'bed'> | null, dayOver: boolean): BetResult {
  if (night) return night.bed <= target ? 'won' : 'lost';
  return dayOver ? 'lost' : 'waiting';
}
