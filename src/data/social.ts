import type { SupabaseClient } from '@supabase/supabase-js';
import type { Day } from '../domain/types.ts';
import { messageOf } from './supabase.ts';

export interface Profile {
  name: string | null;
  inviteCode: string;
}

export interface Group {
  id: string;
  name: string;
  /** invite code of the group, for ?invite=CODE */
  code: string;
  isCreator: boolean;
  creatorName: string;
  members: number;
  /** your rank this week (equal pdv share a rank) */
  myRank: number;
}

export interface LadderRow {
  userId: string;
  name: string;
  pts: number;
  isMe: boolean;
}

/** Profile, friend groups and their ladders, online only. */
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
    /** Your groups, with your rank in the week starting on `monday`. */
    async groups(monday: Day): Promise<Group[]> {
      const { data, error } = await sb.rpc('my_groups', { p_monday: monday });
      if (error) return fail(error);
      return (data as { id: string; name: string; code: string; is_creator: boolean; creator_name: string; members: number; my_rank: number }[])
        .map((g) => ({ id: g.id, name: g.name, code: g.code, isCreator: g.is_creator, creatorName: g.creator_name, members: g.members, myRank: g.my_rank }));
    },
    /** Pdv of the week starting on `monday` for the members of a group, best first. */
    async ladder(groupId: string, monday: Day): Promise<LadderRow[]> {
      const { data, error } = await sb.rpc('group_ladder', { p_group: groupId, p_monday: monday });
      if (error) return fail(error);
      return (data as { user_id: string; name: string; pts: number; is_me: boolean }[]).map((r) => ({
        userId: r.user_id, name: r.name, pts: r.pts, isMe: r.is_me,
      }));
    },
    /** Creates a group you are the creator of; resolves with its id. */
    async createGroup(name: string): Promise<string> {
      const { data, error } = await sb.rpc('create_group', { p_name: name });
      if (error) return fail(error);
      return data as string;
    },
    /** Joins the group of an invite code (or an old personal invite code). */
    async joinGroup(code: string): Promise<{ id: string; name: string }> {
      const { data, error } = await sb.rpc('join_group', { p_code: code });
      if (error) return fail(error);
      const row = (data as { id: string; name: string }[])[0];
      return { id: row.id, name: row.name };
    },
    async renameGroup(groupId: string, name: string): Promise<void> {
      const { error } = await sb.rpc('rename_group', { p_group: groupId, p_name: name });
      if (error) fail(error);
    },
    async deleteGroup(groupId: string): Promise<void> {
      const { error } = await sb.rpc('delete_group', { p_group: groupId });
      if (error) fail(error);
    },
  };
}

export type Social = ReturnType<typeof createSocial>;

const INVITE_KEY = 'sommeil-9h/invite';

/** The invite link of a group: the app's address with its code. */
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

/** 1, 2, 2, 4… : equal pdv share the same rank. */
export function rankOf(rows: LadderRow[], i: number): number {
  let k = i;
  while (k > 0 && rows[k - 1].pts === rows[i].pts) k--;
  return k + 1;
}
