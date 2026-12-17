// A friend's profile (Ewen, 13/12: the same « Activité » as your own profile): their nights of this week and
// of last week, loaded from Supabase (friend_week, one call per week).
import { useEffect, useMemo, useState } from 'react';
import { weekStats } from '../domain/scoring.ts';
import type { Day } from '../domain/types.ts';
import type { FriendWeek, Social } from '../data/social.ts';

/** `today` is the viewer's day: it sets which days count in the average, as on your own screen. */
export function useFriendWeek(social: Social, friendId: string, monday: Day, today: Day) {
  const [week, setWeek] = useState<FriendWeek | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setWeek(null);
    setError(null);
    Promise.all([social.friendWeek(friendId, monday), social.friendWeek(friendId, monday - 7)]).then(
      ([cur, prev]) => alive && setWeek({ ...cur, nights: { ...prev.nights, ...cur.nights }, naps: { ...prev.naps, ...cur.naps }, bonuses: { ...prev.bonuses, ...cur.bonuses } }),
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [social, friendId, monday]);
  /** this week only (`week` also holds last week, for the comparison) */
  const stats = useMemo(() => (week ? weekStats(monday, today, week.nights, week.naps, week.bonuses) : null), [week, monday, today]);
  return { week, stats, error };
}
