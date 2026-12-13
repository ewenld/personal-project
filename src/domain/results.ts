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
