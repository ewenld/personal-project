// The two concepts of the streak of regular nights, side by side in the prototype (Ewen, 28/12). One of them will be removed.
export type Concept = 'gauge' | 'flame';
/** colour of the flame from 5 nights on */
export type FlameTone = 'red' | 'gold';

/** Regular nights in a row that give the full bonus. */
export const STREAK_GOAL = 5;

const KEY = 'slip-proto/concept';
const read = (): { concept: Concept; tone: FlameTone } => {
  try { return { concept: 'gauge', tone: 'red', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { concept: 'gauge', tone: 'red' }; }
};
let choice = read();
export const concept = (): Concept => choice.concept;
export const flameTone = (): FlameTone => choice.tone;
export function choose(c: Partial<typeof choice>): void {
  choice = { ...choice, ...c };
  try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch { /* memory only */ }
}

/**
 * Bonus of a regular night, in % of the pdv of the hours slept.
 * Gauge: +10 % then 5 more each night, full at +30 % on the 5th. Flame: +20 %, then +30 % from the 5th night on.
 */
export function streakPct(streak: number, c: Concept = choice.concept): number {
  if (streak <= 0) return 0;
  if (c === 'flame') return streak >= STREAK_GOAL ? 30 : 20;
  return 5 + 5 * Math.min(streak, STREAK_GOAL);
}
