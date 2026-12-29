// Adjusting your window (Ewen, 29/12): a message proposes new bounds when your nights keep falling outside, then
// 15 more minutes each time the gauge has been full for a while, up to 9 h.
import type { AppState, Bounds, Day, Night } from './types.ts';
import { GAUGE_CELLS } from './gauge.ts';
import { MIN_WINDOW, windowOf } from './nights.ts';
import { isRegular } from './scoring.ts';
import { round10 } from './time.ts';

/** Nights looked at, in both messages. */
const LAST = 5;
/** « Garder mes heures »: no new message before this many days (proposal of Claude). */
const ASK_AGAIN = 14;
export const EXTEND_BY = 15;
/** Extensions stop at 9 h: enough room for 8 h of sleep (proposal of Claude). */
const GOAL_MAX = 9 * 60;

/** `alike`: nights of the last 5 at much the same hours, all between `from` and `to`. */
export interface AdjustOffer { kind: 'adjust'; alike: number; from: number; to: number; bounds: Bounds }
export interface ExtendOffer { kind: 'extend'; bounds: Bounds; by: number }
export type WindowOffer = AdjustOffer | ExtendOffer;

const toBounds = (ws: number, len: number): Bounds => ({ start: ((ws % 1440) + 1440) % 1440, end: (ws + len) % 1440 });
const middle = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

/** Your last 5 nights saved with the current window, at most 10 days old. */
function lastNights(s: AppState, today: Day): Night[] {
  const since = s.windowPlan?.since ?? -Infinity;
  const list: Night[] = [];
  for (let d = today; d > today - 10 && d > since && list.length < LAST; d--) if (s.nights[d]) list.push(s.nights[d]);
  return list;
}

/**
 * At least 3 of the last 5 nights are not regular, but 4 of them are at much the same hours: the window moves around
 * them. It gets shorter only if needed, with 30 min of room on each side, and never under 7 h.
 */
function adjustOffer(s: AppState, today: Day): AdjustOffer | null {
  const last = lastNights(s, today);
  if (last.length < LAST || last.filter((n) => !isRegular(n, s.bounds)).length < 3) return null;
  const usual = { bed: middle(last.map((n) => n.bed)), wake: middle(last.map((n) => n.wake)) };
  const alike = last.filter((n) => Math.abs(n.bed - usual.bed) <= 60 && Math.abs(n.wake - usual.wake) <= 60);
  if (alike.length < 4) return null;
  const slept = usual.wake - usual.bed;
  const len = Math.min(windowOf(s.bounds).len, Math.max(MIN_WINDOW, slept + 60));
  const bounds = toBounds(round10(usual.bed - (len - slept) / 2), len);
  // Too short a night (under about 5h40) fits no window: nothing to propose.
  if (!isRegular(usual, bounds) || isRegular(usual, s.bounds)) return null;
  return { kind: 'adjust', alike: alike.length, from: Math.min(...alike.map((n) => n.bed)), to: Math.max(...alike.map((n) => n.wake)), bounds };
}

/** The window was shortened, and the last 5 days are regular with a full gauge: bedtime 15 min earlier. */
function extendOffer(s: AppState, today: Day): ExtendOffer | null {
  const { goalLen, since = -Infinity, growFrom = -Infinity } = s.windowPlan ?? {};
  const { ws, len } = windowOf(s.bounds);
  if (!goalLen || len >= goalLen || today < growFrom) return null;
  const end = s.nights[today] ? today : today - 1;
  for (let d = end; d > end - LAST; d--) if (d <= since || !s.nights[d] || !isRegular(s.nights[d], s.bounds)) return null;
  if ((s.nights[end].res.cells ?? 0) < GAUGE_CELLS) return null;
  const by = Math.min(EXTEND_BY, goalLen - len);
  return { kind: 'extend', bounds: toBounds(ws - by, len + by), by };
}

export function windowOffer(s: AppState, today: Day): WindowOffer | null {
  if (s.windowPlan?.askFrom !== undefined && today < s.windowPlan.askFrom) return null;
  return extendOffer(s, today) ?? adjustOffer(s, today);
}

/**
 * « Oui »: the new window counts from the next night. The goal is the first length, 9 h at most. Going back to a
 * shorter window after an extension: no new extension for 14 days, so that the two messages do not alternate.
 */
export function acceptOffer(s: AppState, today: Day): AppState {
  const offer = windowOffer(s, today);
  if (!offer) return s;
  const goalLen = s.windowPlan?.goalLen ?? Math.min(GOAL_MAX, windowOf(s.bounds).len);
  const growFrom = offer.kind === 'adjust' && s.windowPlan?.goalLen ? today + ASK_AGAIN : undefined;
  return { ...s, bounds: offer.bounds, windowPlan: { goalLen, since: s.nights[today] ? today : today - 1, growFrom } };
}

/** « Garder » asks again in 14 days, closing the sheet tomorrow (`days`). */
export const declineOffer = (s: AppState, today: Day, days = ASK_AGAIN): AppState => ({ ...s, windowPlan: { ...s.windowPlan, askFrom: today + days } });
