import type { SupabaseClient } from '@supabase/supabase-js';
import type { Day } from '../domain/types.ts';
import { messageOf } from './supabase.ts';

export interface Profile {
  name: string | null;
  inviteCode: string;
}

export interface LadderRow {
  userId: string;
  name: string;
  pts: number;
  isMe: boolean;
}

/** Friends and ladder, online only. */
export function createSocial(sb: SupabaseClient, userId: string) {
  const fail = (e: unknown): never => {
    throw new Error(messageOf(e));
  };
  return {
    async profile(): Promise<Profile> {
      const { data, error } = await sb.from('profiles').select('name, invite_code').eq('id', userId).single();
      if (error || !data) return fail(error);
      return { name: data.name, inviteCode: data.invite_code };
    },
    async rename(name: string): Promise<void> {
      const { error } = await sb.from('profiles').update({ name: name.trim() }).eq('id', userId);
      if (error) fail(error);
    },
    /** Pdv of the week starting on `monday`, for you and your friends, best first. */
    async ladder(monday: Day): Promise<LadderRow[]> {
      const { data, error } = await sb.rpc('weekly_ladder', { p_monday: monday });
      if (error) return fail(error);
      return (data as { user_id: string; name: string; pts: number; is_me: boolean }[]).map((r) => ({
        userId: r.user_id, name: r.name, pts: r.pts, isMe: r.is_me,
      }));
    },
    /** Becomes friends with the owner of the invite code; resolves with their name. */
    async acceptInvite(code: string): Promise<string> {
      const { data, error } = await sb.rpc('accept_invite', { p_code: code });
      if (error) return fail(error);
      return data as string;
    },
    async removeFriend(friendId: string): Promise<void> {
      const { error } = await sb.rpc('remove_friend', { p_friend: friendId });
      if (error) fail(error);
    },
  };
}

export type Social = ReturnType<typeof createSocial>;

const INVITE_KEY = 'sommeil-9h/invite';

/** The invite link a user shares: the app's address with their code. */
export const inviteLink = (code: string): string =>
  `${window.location.origin}${import.meta.env.BASE_URL}?invite=${encodeURIComponent(code)}`;

/**
 * Reads ?invite=CODE once, keeps it until the person is signed in (the sign-in may take a while),
 * and removes it from the address bar.
 */
export function takeInviteFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('invite');
    if (!code) return;
    localStorage.setItem(INVITE_KEY, code);
    url.searchParams.delete('invite');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    /* storage blocked: the invite is lost, the friend can open the link again */
  }
}

export function pendingInvite(): string | null {
  try {
    return localStorage.getItem(INVITE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingInvite(): void {
  try {
    localStorage.removeItem(INVITE_KEY);
  } catch {
    /* ignore */
  }
}
