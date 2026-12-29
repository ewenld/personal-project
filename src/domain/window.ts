// The window moves by 15 min (Ewen, 29/12): longer each time 4 of the last 5 days are regular, up to 9 h; later when
// more than half of the last 5 nights start over an hour late, so that it stays within reach.
import type { AppState, Bounds, Day, Night } from './types.ts';
import { MIN_WINDOW, windowOf } from './nights.ts';
import { isRegular } from './scoring.ts';

/** Days looked at, and regular days needed among them (Ewen, 29/12). */
const LAST = 5;
const REGULAR = 4;
/** « Garder mes heures »: no new message before this many days (proposal of Claude). */
const ASK_AGAIN = 14;
const STEP = 15;
/** Going to bed more than this after the evening bound is late, for at least 3 of the last 5 nights (Ewen, 29/12). */
const LATE_AFTER = 60;
const LATE = 3;
/** Extensions stop at 9 h: enough room for 8 h of sleep (proposal of Claude). */
const GOAL_MAX = 9 * 60;

export interface ExtendOffer { kind: 'extend'; bounds: Bounds; by: number; regular: number }
export interface LaterOffer { kind: 'later'; bounds: Bounds; by: number }
export type WindowOffer = ExtendOffer | LaterOffer;

/** The window is under 9 h, and 4 of the last 5 days are regular, the last one included: bedtime 15 min earlier. */
function extendOffer(s: AppState, today: Day): ExtendOffer | null {
  const { since = -Infinity } = s.windowPlan ?? {};
  const { ws, len } = windowOf(s.bounds);
  if (len >= GOAL_MAX) return null;
  const end = s.nights[today] ? today : today - 1;
  const ok = (d: Day) => !!s.nights[d] && isRegular(s.nights[d], s.bounds);
  const regular = Array.from({ length: LAST }, (_, i) => end - i).filter(ok).length;
  if (end - LAST < since || !ok(end) || regular < REGULAR) return null;
  const by = Math.min(STEP, GOAL_MAX - len);
  return { kind: 'extend', bounds: { start: (ws - by + 1440) % 1440, end: s.bounds.end }, by, regular };
}

/** 3 of the last 5 nights saved with this window start over 1 h late, the last one included: bedtime 15 min later. The morning moves only to keep 7 h. */
function laterOffer(s: AppState, today: Day): LaterOffer | null {
  const since = s.windowPlan?.since ?? -Infinity;
  const { ws, len } = windowOf(s.bounds);
  const last: Night[] = [];
  for (let d = today; d > today - 10 && d > since && last.length < LAST; d--) if (s.nights[d]) last.push(s.nights[d]);
  const late = (n: Night) => n.bed > ws + LATE_AFTER;
  if (last.length < LAST || !late(last[0]) || last.filter(late).length < LATE) return null;
  return { kind: 'later', bounds: { start: (ws + STEP) % 1440, end: (ws + STEP + Math.max(MIN_WINDOW, len - STEP)) % 1440 }, by: STEP };
}

export function windowOffer(s: AppState, today: Day): WindowOffer | null {
  if (today < (s.windowPlan?.askFrom ?? -Infinity)) return null;
  return extendOffer(s, today) ?? laterOffer(s, today);
}

/** « Oui »: the new window counts from the next night, and is lived with for 5 days before the next message. */
export function acceptOffer(s: AppState, today: Day): AppState {
  const offer = windowOffer(s, today);
  return offer ? { ...s, bounds: offer.bounds, windowPlan: { since: s.nights[today] ? today : today - 1 } } : s;
}

/** « Garder » asks again in 14 days, closing the sheet tomorrow (`days`). */
export const declineOffer = (s: AppState, today: Day, days = ASK_AGAIN): AppState => ({ ...s, windowPlan: { ...s.windowPlan, askFrom: today + days } });
