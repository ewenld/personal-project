// A friend's profile: pseudo and nights of one week, loaded from Supabase (friend_week).
import { useEffect, useState } from 'react';
import type { Day } from '../domain/types.ts';
import type { FriendWeek, Social } from '../data/social.ts';

export function useFriendWeek(social: Social, friendId: string, monday: Day) {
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
  return { week, error };
}
