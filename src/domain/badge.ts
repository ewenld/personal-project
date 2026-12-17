// Ornament around the avatar (Ewen, 17/12, piste B of the design canvas, then lightened at 08:40 and 08:41):
// a gold ring once you have slept one perfect night, a thicker ring with six dots and a star (one per night)
// once you have done one perfect week. Mirrors app_private.badge_of in supabase/schema.sql.
import type { Day, Night } from './types.ts';
import { fullNight, perfectWeek } from './scoring.ts';
import { mondayOf } from './time.ts';

export type Badge = 'night' | 'week';

/** 'week' after at least one perfect week, 'night' after at least one perfect night, else null. */
export function badgeOf(nights: Record<string, Night | undefined>): Badge | null {
  const mondays = new Set<Day>();
  let night = false;
  for (const [k, n] of Object.entries(nights)) {
    if (!n) continue;
    if (n.res.perfect) night = true;
    if (fullNight(n)) mondays.add(mondayOf(Number(k)));
  }
  for (const m of mondays) if (perfectWeek(m, nights as Record<string, Night>)) return 'week';
  return night ? 'night' : null;
}

export const badgeLabel = (b: Badge): string => (b === 'week' ? 'Semaine parfaite réussie' : 'Nuit parfaite réussie');
