// A longer window (Ewen, 29/12): 15 more minutes proposed each time 4 of the last 5 days are regular, up to 9 h.
import type { AppState, Bounds, Day } from './types.ts';
import { windowOf } from './nights.ts';
import { isRegular } from './scoring.ts';

/** Days looked at, and regular days needed among them (Ewen, 29/12). */
const LAST = 5;
const REGULAR = 4;
/** « Garder mes heures »: no new message before this many days (proposal of Claude). */
const ASK_AGAIN = 14;
const EXTEND_BY = 15;
/** Extensions stop at 9 h: enough room for 8 h of sleep (proposal of Claude). */
const GOAL_MAX = 9 * 60;

export interface WindowOffer { bounds: Bounds; by: number; regular: number }

/** The window is under 9 h, and 4 of the last 5 days are regular, the last one included: bedtime 15 min earlier. */
export function windowOffer(s: AppState, today: Day): WindowOffer | null {
  const { since = -Infinity, askFrom = -Infinity } = s.windowPlan ?? {};
  const { ws, len } = windowOf(s.bounds);
  if (len >= GOAL_MAX || today < askFrom) return null;
  const end = s.nights[today] ? today : today - 1;
  const ok = (d: Day) => !!s.nights[d] && isRegular(s.nights[d], s.bounds);
  const regular = Array.from({ length: LAST }, (_, i) => end - i).filter(ok).length;
  if (end - LAST < since || !ok(end) || regular < REGULAR) return null;
  const by = Math.min(EXTEND_BY, GOAL_MAX - len);
  return { bounds: { start: (ws - by + 1440) % 1440, end: s.bounds.end }, by, regular };
}

/** « Ajouter »: the new window counts from the next night, and is lived with for 5 days before the next message. */
export function acceptOffer(s: AppState, today: Day): AppState {
  const offer = windowOffer(s, today);
  return offer ? { ...s, bounds: offer.bounds, windowPlan: { since: s.nights[today] ? today : today - 1 } } : s;
}

/** « Garder » asks again in 14 days, closing the sheet tomorrow (`days`). */
export const declineOffer = (s: AppState, today: Day, days = ASK_AGAIN): AppState => ({ ...s, windowPlan: { ...s.windowPlan, askFrom: today + days } });
