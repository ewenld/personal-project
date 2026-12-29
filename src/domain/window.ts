// The window moves by 15 min (Ewen, 29/12): longer each time 4 of the last 5 days are regular, up to 9 h; later when
// 4 of the last 7 nights start too late to be regular, so that it stays within reach.
import type { AppState, Bounds, Day, Night } from './types.ts';
import { MIN_WINDOW, windowOf } from './nights.ts';
import { isRegular, regularGap } from './scoring.ts';

/** Days looked at, and regular days needed among them (Ewen, 29/12). */
const LAST = 5;
const REGULAR = 4;
/** « Garder mes heures »: no new message before this many days (proposal of Claude). */
const ASK_AGAIN = 14;
const STEP = 15;
/** Nights looked at to go later, and nights off among them (Ewen, 29/12: « 4/7 nuits »). */
const LATE_LAST = 7;
const LATE = 4;
/** Extensions stop at 9 h: enough room for 8 h of sleep (proposal of Claude). */
export const GOAL_MAX = 9 * 60;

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

/** 4 of the last 7 nights saved with this window (14 days at most) start too late to be regular, the last one included: bedtime 15 min later. The morning moves only to keep 7 h. */
function laterOffer(s: AppState, today: Day): LaterOffer | null {
  const since = s.windowPlan?.since ?? -Infinity;
  const { ws, len } = windowOf(s.bounds);
  const last: Night[] = [];
  for (let d = today; d > today - 14 && d > since && last.length < LATE_LAST; d--) if (s.nights[d]) last.push(s.nights[d]);
  const late = (n: Night) => n.bed > ws + regularGap(s.bounds);
  if (last.length < LATE_LAST || !late(last[0]) || last.filter(late).length < LATE) return null;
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
