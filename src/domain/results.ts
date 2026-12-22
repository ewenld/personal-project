// Results of the group ladders: every Sunday at 20:00, Paris time (Ewen, 13/12).
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const parisFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Minutes left until Sunday 20:00 in Paris (0 once it has passed, until Monday 00:00). */
export function minutesToResults(now: Date): number {
  const parts = Object.fromEntries(parisFmt.formatToParts(now).map((p) => [p.type, p.value]));
  const since = WEEKDAYS.indexOf(parts.weekday) * 1440 + Number(parts.hour) * 60 + Number(parts.minute);
  return Math.max(0, 6 * 1440 + 20 * 60 - since);
}

/**
 * « Encore 4 jours », then « Plus que 12 heures » in the last 24 h (whole days rounded down, hours rounded up),
 * then « Les résultats sont tombés ! » from Sunday 20:00 to midnight. Thresholds chosen by Claude, 13/12.
 */
export function resultsCountdown(now: Date): string {
  const left = minutesToResults(now);
  if (left <= 0) return 'Les résultats sont tombés !';
  if (left <= 24 * 60) {
    const h = Math.max(1, Math.ceil(left / 60));
    return `Plus que ${h} heure${h > 1 ? 's' : ''}`;
  }
  const d = Math.floor(left / 1440);
  return `Encore ${d} jour${d > 1 ? 's' : ''}`;
}

/** pdv bonus by place in the zone (Ewen, 17/12: « 100 pdv pour le premier, 80% de ça pour le deuxième et 50% de ça
 * le troisième et 30% de ça le 4e »). Same as award_zone_bonus in supabase/schema.sql. */
export const ZONE_PTS = [100, 80, 50, 30];

/** Bonus for a rank in the zone, 0 past the 4th place. */
export const zonePts = (rank: number): number => ZONE_PTS[rank - 1] ?? 0;

/**
 * Zone bonus (Ewen, 17/12, like the leagues of Alan): the top 20 % of a group's ladder, rounded up so there is
 * always at least the 1st, ties included, never past the 4th place. `ranks` are the ranks of the rows, best first
 * (equal scores share a rank) and `pts` their pdv or minutes slept (each ladder has its zone, Ewen 22/12): a member at 0 this week is not in the zone, and a group
 * of one has no zone. Returns how many rows, from the top, are in the zone. Same rule as award_zone_bonus (SQL).
 */
export function zoneEnd(ranks: number[], pts: number[]): number {
  if (ranks.length < 2) return 0;
  const k = Math.min(ZONE_PTS.length, Math.ceil(ranks.length * 0.2));
  let i = 0;
  while (i < ranks.length && ranks[i] <= k && pts[i] > 0) i++;
  return i;
}
