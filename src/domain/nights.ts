import type { Bounds, NightTimes } from './types.ts';
import { parseHM, round10 } from './time.ts';

/** Bounds are 7 h at least (Ewen, 29/12) and 16 h at most, nights 16 h at most. */
export const MIN_WINDOW = 7 * 60;
export const MAX_WINDOW = 16 * 60;
export const MAX_NIGHT = 16 * 60;

/**
 * The window on the night timeline (minutes from 00:00 the day before the wake-up day).
 * 22:00 -> 08:00 = { ws: 1320, we: 1920, len: 600 }.
 */
export function windowOf(b: Bounds): { ws: number; we: number; len: number } {
  const ws = b.start >= 720 ? b.start : 1440 + b.start;
  let we = 1440 + b.end;
  if (we <= ws) we += 1440;
  return { ws, we, len: we - ws };
}

/**
 * A night from the two times typed, rounded to 10 min.
 * A bedtime from 12:00 is on the day before the wake-up; before 12:00 it is after midnight.
 */
export function toNight(bedStr: string, wakeStr: string): NightTimes {
  const b = round10(parseHM(bedStr));
  const w = round10(parseHM(wakeStr));
  return { bed: b >= 720 ? b : 1440 + b, wake: 1440 + w };
}

/** Minutes slept inside the window. */
export function inWindow(n: NightTimes, b: Bounds): number {
  const win = windowOf(b);
  return Math.max(0, Math.min(n.wake, win.we) - Math.max(n.bed, win.ws));
}

/** Returns an error message, or null if the night can be saved. */
export function nightError(n: NightTimes): string | null {
  if (n.wake - n.bed > MAX_NIGHT) return 'Plus de 16h de sommeil : vérifie tes heures.';
  if (n.wake - n.bed < 10) return 'Le lever doit venir après le coucher.';
  return null;
}

/** The window for these usual hours: the same ones, or 7 h around them when the nights are shorter. */
export function windowFor(b: Bounds): Bounds {
  const { ws, len } = windowOf(b);
  if (len >= MIN_WINDOW) return b;
  const start = round10(ws - (MIN_WINDOW - len) / 2);
  return { start: start % 1440, end: (start + MIN_WINDOW) % 1440 };
}

export function boundsError(b: Bounds): string | null {
  const len = windowOf(b).len;
  if (len < MIN_WINDOW) return 'La fenêtre fait 7h au moins.';
  return len > MAX_WINDOW ? 'La fenêtre fait 16h au plus.' : null;
}
