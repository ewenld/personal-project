// A friend's profile: pseudo and nights of one week, loaded from Supabase (friend_week).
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
    social.friendWeek(friendId, monday).then((w) => alive && setWeek(w), (e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [social, friendId, monday]);
  const stats = useMemo(() => (week ? weekStats(monday, today, week.nights, week.naps) : null), [week, monday, today]);
  return { week, stats, error };
}
