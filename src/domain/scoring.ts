// Points (pdv) rules. Pure TypeScript so the same file can later run on the
// server to compute the ladder and prevent cheating.
import type { Bounds, Night } from './types.ts';
import { overlap, previousNight, winHours, clip, type WeekDay } from './nights.ts';

export const RULES = {
  /** pdv per hour slept inside the window */
  perHourIn: 10,
  /** pdv per hour slept outside the window */
  perHourOut: 5,
  /** similarity with yesterday above this earns the bonus */
  similarityThreshold: 0.8,
  similarityBonus: 20,
  perfectBonus: 50,
  /** below this (hours ratio or similarity), the night is "off track" */
  offTrackThreshold: 0.7,
  /** multiplier when you get back on track after an off-track night */
  comebackBoost: 0.25,
} as const;

/** Shared hours inside the window divided by the hours covered by either night (0..1). */
export function similarity(a: Night | null, b: Night | null, bounds: Bounds): number | null {
  if (!a || !b) return null;
  const [x0, x1] = clip(a, bounds);
  const [y0, y1] = clip(b, bounds);
  const inter = Math.max(0, Math.min(x1, y1) - Math.max(x0, y0));
  const union = (x1 - x0) + (y1 - y0) - inter;
  return union <= 0 ? 0 : inter / union;
}

const isFull = (x: number) => Math.round(x * 1000) === 1000;

function core(nights: Night[], n: Night, bounds: Bounds) {
  const prev = previousNight(nights, n);
  const W = winHours(bounds);
  const hours = (n.wake - n.bed) / 3600000;
  const inWindow = overlap(n, bounds);
  const ratio = inWindow / W;
  const sim = similarity(n, prev, bounds);
  const perfect = sim !== null && isFull(sim) && isFull(ratio);
  const offTrack = ratio < RULES.offTrackThreshold || (sim !== null && sim < RULES.offTrackThreshold);
  return { prev, W, hours, inWindow, ratio, sim, perfect, offTrack };
}

export type NightResult = ReturnType<typeof evaluateNight>;

export function evaluateNight(nights: Night[], n: Night, bounds: Bounds) {
  const c = core(nights, n, bounds);
  const outside = Math.max(0, c.hours - c.inWindow);
  const ptsIn = c.inWindow * RULES.perHourIn;
  const ptsOut = outside * RULES.perHourOut;
  const simBonus = c.sim !== null && c.sim > RULES.similarityThreshold ? RULES.similarityBonus : 0;
  const perfectBonus = c.perfect ? RULES.perfectBonus : 0;
  const base = ptsIn + ptsOut + simBonus + perfectBonus;
  const comeback = !!c.prev && core(nights, c.prev, bounds).offTrack && c.ratio >= RULES.offTrackThreshold;
  const pdv = Math.round(comeback ? base * (1 + RULES.comebackBoost) : base);
  return { ...c, outside, ptsIn, ptsOut, simBonus, perfectBonus, comeback, pdv };
}

export const weekPdv = (week: WeekDay[], nights: Night[], bounds: Bounds): number =>
  week.reduce((t, d) => t + (d.night ? evaluateNight(nights, d.night, bounds).pdv : 0), 0);
