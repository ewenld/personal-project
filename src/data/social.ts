import type { SupabaseClient } from '@supabase/supabase-js';
import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { messageOf } from './supabase.ts';
import { toNap, toNight, type NapRow, type NightRow } from './supabaseRepository.ts';
import type { Badge } from '../domain/badge.ts';
import { zoneEnd } from '../domain/results.ts';
import { NEWS, type News } from '../domain/news.ts';
import { STORAGE_PREFIX } from '../config';

export interface Profile {
  name: string | null;
  inviteCode: string;
  /** address of the profile photo, or null */
  photo: string | null;
}

/** Someone shown as an avatar: pseudo and photo. */
export interface Member {
  userId: string;
  name: string;
  photo: string | null;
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
  /** the first 4 of the week, for the stack of avatars of the card */
  top: Member[];
}

/** What a group's ladder ranks by: pdv (first tab) or minutes slept, naps included (Ewen, 22/12). */
export type LadderMetric = 'pts' | 'sleepMin';

export interface LadderRow extends Member {
  pts: number;
  /** minutes slept in the week, naps included */
  sleepMin: number;
  isMe: boolean;
  /** the night of the day was saved (green dot) */
  nightToday: boolean;
  /** ornament around the avatar: a perfect night or a perfect week already done */
  badge: Badge | null;
}

/** A friend's profile: pseudo and the nights and naps of one week, for their chart. */
export interface FriendWeek {
  name: string;
  photo: string | null;
  /** the friend's current bounds: their chart is drawn between them */
  bounds: Bounds;
  nights: Record<string, Night>;
  naps: Record<string, Nap[]>;
  /** ornament around the avatar (all their nights, not only this week's) */
  badge: Badge | null;
}

export interface FriendWeekRow {
  name: string;
  photo_v?: number | null;
  bounds_start: number;
  bounds_end: number;
  nights: NightRow[];
  naps: NapRow[];
  badge?: Badge | null;
}

/** Address of the profile photo of `userId`, or null without a photo. Photos live in the public bucket « avatars »
 * at <id>.jpg; the version in the address changes with each new photo, so phones don't show the old one from cache. */
export type PhotoUrl = (userId: string, version: number | null | undefined) => string | null;

/** Turns the answer of friend_week (supabase/schema.sql) into what SleepChart draws. */
export function toFriendWeek(r: FriendWeekRow, photo: string | null = null): FriendWeek {
  const nights: FriendWeek['nights'] = {};
  for (const n of r.nights) nights[n.day] = toNight(n);
  const naps: FriendWeek['naps'] = {};
  for (const z of r.naps) (naps[z.day] ??= []).push(toNap(z));
  return { name: r.name, photo, bounds: { start: r.bounds_start, end: r.bounds_end }, nights, naps, badge: r.badge ?? null };
}

/** Likes and comments under a post of the feed. */
export interface Talk {
  /** likes (one per person); `cheerers`: the last 3 people who liked, the latest first */
  cheers: number;
  cheered: boolean;
  cheerers: (Member & { isMe: boolean })[];
  comments: (Member & { id: number; body: string; at: string })[];
}

/** A message of Slip in the feed (Ewen, 28/12), with its likes and comments. */
export interface NewsPost extends News, Talk {}

/** A night in the feed (Ewen, 14/12 then 17/12 and 20/12 on the prototype): Strava-like post. */
export interface FeedPost extends Talk {
  /** the author */
  author: Member & { isMe: boolean; badge: Badge | null };
  bounds: Bounds;
  day: Day;
  night: Night;
  /** nights of the author's week up to today, for the small chart */
  week: { day: Day; bed: number; wake: number; perfect: boolean }[];
}

/** Profile, friend groups and their ladders, online only. */
export function createSocial(sb: SupabaseClient, userId: string) {
  const fail = (e: unknown): never => {
    throw new Error(messageOf(e));
  };
  const photoUrl: PhotoUrl = (id, v) => (v ? `${sb.storage.from(AVATARS).getPublicUrl(`${id}.jpg`).data.publicUrl}?v=${v}` : null);
  const member = (r: { user_id: string; name: string; photo_v: number | null }): Member =>
    ({ userId: r.user_id, name: r.name, photo: photoUrl(r.user_id, r.photo_v) });
  /** Last ladder loaded per group and week: a group's page shows it at once, then refreshes it (Ewen, 17/12). */
  const ladders = new Map<string, LadderRow[]>();
  const ladderKey = (groupId: string, monday: Day, today: Day) => `${groupId}|${monday}|${today}`;
  const social = {
    async profile(): Promise<Profile> {
      const { data, error } = await sb.from('profiles').select('name, invite_code, photo_v').eq('id', userId).single();
      if (error || !data) return fail(error);
      return { name: data.name, inviteCode: data.invite_code, photo: photoUrl(userId, data.photo_v) };
    },
    /** Puts a new profile photo (a JPEG already reduced); resolves with its address. */
    async setPhoto(jpeg: Blob): Promise<string> {
      const { error } = await sb.storage.from(AVATARS).upload(`${userId}.jpg`, jpeg, { upsert: true, contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) return fail(error);
      const v = Date.now();
      const { error: e2 } = await sb.from('profiles').update({ photo_v: v }).eq('id', userId);
      if (e2) return fail(e2);
      return photoUrl(userId, v)!;
    },
    async removePhoto(): Promise<void> {
      const { error } = await sb.from('profiles').update({ photo_v: null }).eq('id', userId);
      if (error) fail(error);
      // The file goes too; if that fails, nobody sees it anymore anyway.
      await sb.storage.from(AVATARS).remove([`${userId}.jpg`]).catch(() => undefined);
    },
    async rename(name: string): Promise<void> {
      const { error } = await sb.from('profiles').update({ name: name.trim() }).eq('id', userId);
      if (error) fail(error);
    },
    /** Your groups, with your rank in the week starting on `monday`. */
    async groups(monday: Day): Promise<Group[]> {
      const { data, error } = await sb.rpc('my_groups', { p_monday: monday });
      if (error) return fail(error);
      type Row = { id: string; name: string; code: string; is_creator: boolean; creator_name: string; members: number; my_rank: number;
        top: { user_id: string; name: string; photo_v: number | null }[] | null };
      return (data as Row[]).map((g) => ({
        id: g.id, name: g.name, code: g.code, isCreator: g.is_creator, creatorName: g.creator_name, members: g.members, myRank: g.my_rank,
        top: (g.top ?? []).map(member),
      }));
    },
    /** Pdv of the week starting on `monday` for the members of a group, best first; `today` sets the green dots. */
    async ladder(groupId: string, monday: Day, today: Day): Promise<LadderRow[]> {
      const { data, error } = await sb.rpc('group_ladder', { p_group: groupId, p_monday: monday, p_today: today });
      if (error) return fail(error);
      type Row = { user_id: string; name: string; pts: number; is_me: boolean; photo_v: number | null; night_today: boolean; badge: Badge | null; sleep_min?: number };
      const rows = (data as Row[]).map((r) => ({
        ...member(r), pts: r.pts, isMe: r.is_me, nightToday: r.night_today, badge: r.badge ?? null, sleepMin: r.sleep_min ?? 0,
      }));
      ladders.set(ladderKey(groupId, monday, today), rows);
      return rows;
    },
    /** The ladder last loaded for this group and week, if any (shown while the fresh one loads). */
    cachedLadder(groupId: string, monday: Day, today: Day): LadderRow[] | null {
      return ladders.get(ladderKey(groupId, monday, today)) ?? null;
    },
    /** Loads the ladders of these groups for the week ahead of time, and their photos, so their pages open at once. */
    prefetchLadders(groupIds: string[], monday: Day, today: Day): void {
      for (const id of groupIds) {
        social.ladder(id, monday, today).then((rows) => {
          for (const r of rows) if (r.photo) new Image().src = r.photo;
        }, () => undefined);
      }
    },
    /** The feed: your nights and those of the people of your groups, this morning (`today`) and yesterday.
     * With `before`: the two days before it that have a night (endless scroll, Ewen 27/12); with `from` too: every day from `from` to `before` - 1. */
    async feed(today: Day, before: Day | null = null, from: Day | null = null): Promise<FeedPost[]> {
      const { data, error } = await sb.rpc('night_feed', { p_today: today, p_before: before, p_from: from });
      if (error) return fail(error);
      type M = { user_id: string; name: string; photo_v: number | null };
      type Row = M & { is_me: boolean; badge: Badge | null; bounds_start: number; bounds_end: number; day: number; bed: number; wake: number;
        res: NightRow['res']; week: FeedPost['week']; cheers: number; cheered: boolean; cheerers: M[]; comments: (M & { id: number; body: string; at: string })[] };
      return (data as Row[]).map((r) => ({
        author: { ...member(r), isMe: r.is_me, badge: r.badge ?? null },
        bounds: { start: r.bounds_start, end: r.bounds_end },
        day: r.day,
        night: toNight({ day: r.day, bed: r.bed, wake: r.wake, bounds_start: r.bounds_start, bounds_end: r.bounds_end, res: r.res }),
        week: r.week, cheers: Number(r.cheers), cheered: r.cheered,
        cheerers: r.cheerers.map((c) => ({ ...member(c), isMe: c.user_id === userId })),
        comments: r.comments.map((c) => ({ ...member(c), id: c.id, body: c.body, at: c.at })),
      }));
    },
    /** Sends (on) or takes back your like on a night. */
    async cheer(owner: string, day: Day, on: boolean): Promise<void> {
      const { error } = await sb.rpc('cheer_night', { p_owner: owner, p_day: day, p_on: on });
      if (error) fail(error);
    },
    async comment(owner: string, day: Day, body: string): Promise<void> {
      const { error } = await sb.rpc('comment_night', { p_owner: owner, p_day: day, p_body: body });
      if (error) fail(error);
    },
    /** The messages of Slip, with the likes and comments of the people of your groups. */
    async news(): Promise<NewsPost[]> {
      const { data, error } = await sb.rpc('news_talk');
      if (error) return fail(error);
      type M = { user_id: string; name: string; photo_v: number | null };
      type Row = { news: string; cheers: number; cheered: boolean; cheerers: M[]; comments: (M & { id: number; body: string; at: string })[] };
      const rows = new Map((data as Row[]).map((r) => [r.news, r]));
      return NEWS.map((n) => {
        const r = rows.get(n.id);
        return {
          ...n, cheers: Number(r?.cheers ?? 0), cheered: r?.cheered ?? false,
          cheerers: (r?.cheerers ?? []).map((c) => ({ ...member(c), isMe: c.user_id === userId })),
          comments: (r?.comments ?? []).map((c) => ({ ...member(c), id: c.id, body: c.body, at: c.at })),
        };
      });
    },
    async cheerNews(id: string, on: boolean): Promise<void> {
      const { error } = await sb.rpc('cheer_news', { p_news: id, p_on: on });
      if (error) fail(error);
    },
    async commentNews(id: string, body: string): Promise<void> {
      const { error } = await sb.rpc('comment_news', { p_news: id, p_body: body });
      if (error) fail(error);
    },
    /** Pseudo and week starting on `monday` of someone who shares a group with you. */
    async friendWeek(friendId: string, monday: Day): Promise<FriendWeek> {
      const { data, error } = await sb.rpc('friend_week', { p_friend: friendId, p_monday: monday });
      if (error) return fail(error);
      const row = data as FriendWeekRow;
      return toFriendWeek(row, photoUrl(friendId, row.photo_v));
    },
    /** Notes that you opened a friend's home or profile, for the back office (Ewen, 20/12). Never fails. */
    logView(friendId: string, kind: 'home' | 'profile'): void {
      void sb.rpc('log_profile_view', { p_friend: friendId, p_kind: kind }).then(() => undefined, () => undefined);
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
    /** Removes a member from a group you created (Ewen, 14/12). */
    async removeMember(groupId: string, userId: string): Promise<void> {
      const { error } = await sb.rpc('remove_member', { p_group: groupId, p_user: userId });
      if (error) fail(error);
    },
  };
  return social;
}

/** A bet on a bedtime (Ewen, 29/12): `owner` says they will be in bed at `target`, `taker` bets they won't. */
export interface Bet {
  owner: Member & { isMe: boolean };
  /** the first person of the groups who accepted, or null */
  taker: (Member & { isMe: boolean }) | null;
  /** the wake-up day of the night */
  day: Day;
  /** same timeline as `Night.bed` */
  target: number;
}

export interface BetApi {
  /** bets of the last days (accepted ones only) and of the next night */
  list(today: Day): Promise<Bet[]>;
  place(day: Day, target: number): Promise<void>;
  /** takes back your bet, as long as nobody accepted it */
  drop(day: Day): Promise<void>;
  take(owner: string, day: Day): Promise<void>;
}

/** `bets`: prototype only for now (no table in Supabase yet), so the feed of the app shows nothing about them. */
export type Social = ReturnType<typeof createSocial> & { bets?: BetApi };

const AVATARS = 'avatars';
const INVITE_KEY = `${STORAGE_PREFIX}/invite`;

/** The invite link of a group: the app's address with its code. */
export const inviteLink = (code: string): string =>
  `${window.location.origin}${import.meta.env.BASE_URL}?invite=${encodeURIComponent(code)}`;

/**
 * Reads ?invite=CODE, keeps it until the person is signed in (the sign-in may take a while).
 * `inUrl` false: the code leaves the address bar. `inUrl` true (iPhone, still in a browser or in
 * Messenger): the code stays in the address, and comes back if it was lost, because the home-screen
 * app starts from that address and does not share this browser's storage. The web app manifest is
 * then removed: with one, iOS would start the home-screen app from its fixed start_url instead.
 */
export function takeInviteFromUrl(inUrl = false): void {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('invite');
    if (code) localStorage.setItem(INVITE_KEY, code);
    const pending = code ?? localStorage.getItem(INVITE_KEY);
    if (inUrl) {
      if (!pending) return;
      document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove());
      if (code) return;
      url.searchParams.set('invite', pending);
    } else {
      if (!code) return;
      url.searchParams.delete('invite');
    }
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    /* storage blocked: the invite is lost, the friend can open the link again */
  }
}

/** Where the magic link of the e-mail leads: the app, with the invite the person came with. */
export function inviteRedirect(base: string, invite: string | null): string {
  return invite ? `${base}?invite=${encodeURIComponent(invite)}` : base;
}

/** The invite kept on the account when it was created (sign-up from an invite link), if not used yet. */
export function accountInvite(session: { user: { user_metadata?: Record<string, unknown> } } | null | undefined): string | null {
  const v = session?.user.user_metadata?.invite;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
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
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } catch {
    /* ignore */
  }
}

/** 1, 2, 2, 4… : equal pdv (or equal minutes slept) share the same rank. `rows` are sorted by `metric`, best first. */
export function rankOf(rows: LadderRow[], i: number, metric: LadderMetric = 'pts'): number {
  let k = i;
  while (k > 0 && rows[k - 1][metric] === rows[i][metric]) k--;
  return k + 1;
}

/** The ladder sorted by `metric`, best first (the server sends it sorted by pdv, then name). */
export function sortLadder(rows: LadderRow[], metric: LadderMetric): LadderRow[] {
  return metric === 'pts' ? rows : [...rows].sort((a, b) => b[metric] - a[metric]);
}

/** How many rows, from the top of a ladder sorted by `metric`, are in its zone bonus. */
export function ladderZone(rows: LadderRow[], metric: LadderMetric = 'pts'): number {
  return zoneEnd(rows.map((_, i) => rankOf(rows, i, metric)), rows.map((r) => r[metric]));
}
