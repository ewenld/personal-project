import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppState, Nap, NapResult, Night, NightResult, Purchase } from '../domain/types.ts';
import { dayNum, fmtHM, mondayOf } from '../domain/time.ts';
import type { Repository } from './repository.ts';
import { messageOf } from './supabase.ts';

export interface NightRow { day: number; bed: number; wake: number; bounds_start: number; bounds_end: number; res: NightResult }
export interface NapRow { day: number; start_min: number; end_min: number; res: NapResult }

export const toNight = (r: NightRow): Night => ({ bed: r.bed, wake: r.wake, bounds: { start: r.bounds_start, end: r.bounds_end }, res: r.res });
export const toNap = (r: NapRow): Nap => ({ start: r.start_min, end: r.end_min, res: r.res });

/**
 * Data online (Supabase), for the ladder with friends.
 * The screens keep working on a whole AppState: `save` compares it with the last state sent
 * and sends only what changed. New nights and naps go through save_night / save_nap,
 * which compute the points on the server (supabase/schema.sql), so nobody can edit their pdv.
 */
export function createSupabaseRepository(sb: SupabaseClient, userId: string): Repository {
  let synced: AppState | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function fetchAll(): Promise<AppState> {
    const [p, n, z, b, s, f] = await Promise.all([
      sb.from('profiles').select('bounds_start, bounds_end, recap_seen, window_since, window_ask_from, freeze_no').eq('id', userId).single(),
      sb.from('nights').select('day, bed, wake, bounds_start, bounds_end, res').order('day'),
      sb.from('naps').select('day, start_min, end_min, res').order('id'),
      sb.from('zone_bonuses').select('week, pts'),
      sb.from('purchases').select('id, item, price, day').order('id'),
      sb.from('frozen_days').select('day').order('day'),
    ]);
    const err = p.error ?? n.error ?? z.error ?? b.error ?? s.error ?? f.error;
    if (err || !p.data) throw new Error(messageOf(err));
    let recapSeen = p.data.recap_seen as number | null;
    if (recapSeen === null) {
      // New account: no recap for weeks before it existed.
      recapSeen = mondayOf(dayNum(new Date()));
      await sb.from('profiles').update({ recap_seen: recapSeen }).eq('id', userId);
    }
    const nights: AppState['nights'] = {};
    for (const r of (n.data ?? []) as NightRow[]) nights[r.day] = toNight(r);
    const naps: AppState['naps'] = {};
    for (const r of (z.data ?? []) as NapRow[]) (naps[r.day] ??= []).push(toNap(r));
    // Zone bonuses only count in the total of the shop, not in a week (Ewen, 28/12).
    const bonuses: Record<string, number> = {};
    for (const r of (b.data ?? []) as { week: number; pts: number }[]) bonuses[r.week] = r.pts;
    return {
      version: 2,
      bounds: { start: p.data.bounds_start, end: p.data.bounds_end },
      nights, naps, bonuses, recapSeen, simDays: 0,
      purchases: (s.data ?? []) as Purchase[],
      frozenDays: ((f.data ?? []) as { day: number }[]).map((r) => r.day),
      freezeNo: p.data.freeze_no ?? undefined,
      windowPlan: { since: p.data.window_since ?? undefined, askFrom: p.data.window_ask_from ?? undefined },
    };
  }

  async function sync(next: AppState): Promise<AppState | void> {
    const prev = synced ?? (await fetchAll());
    const changes: Record<string, number | null> = {};
    if (next.bounds.start !== prev.bounds.start || next.bounds.end !== prev.bounds.end) {
      changes.bounds_start = next.bounds.start;
      changes.bounds_end = next.bounds.end;
    }
    if (next.recapSeen !== prev.recapSeen) changes.recap_seen = next.recapSeen;
    const plan = (x: AppState) => [x.windowPlan?.since ?? null, x.windowPlan?.askFrom ?? null, x.freezeNo ?? null];
    const [was, now] = [plan(prev), plan(next)];
    (['window_since', 'window_ask_from', 'freeze_no'] as const).forEach((k, i) => { if (was[i] !== now[i]) changes[k] = now[i]; });
    if (Object.keys(changes).length) {
      const { error } = await sb.from('profiles').update(changes).eq('id', userId);
      if (error) throw new Error(messageOf(error));
    }

    // Shop (Ewen, 17/12): new purchases go through buy_item, which checks the balance on the server.
    // One already bought by the save before keeps its id, even if this state was made before the answer came back.
    const purchases = (next.purchases ?? []).map((x, i) => (x.id === undefined ? prev.purchases?.[i] ?? x : x));
    const buyNew = async (which: (item: string) => boolean) => {
      for (let i = 0; i < purchases.length; i++) {
        if (purchases[i].id !== undefined || !which(purchases[i].item)) continue;
        const { data, error } = await sb.rpc('buy_item', { p_item: purchases[i].item, p_day: purchases[i].day });
        if (error) throw new Error(messageOf(error));
        const r = data as Purchase;
        purchases[i] = { id: r.id, item: r.item, price: r.price, day: r.day };
      }
    };
    // A « Gel de série » is bought, then used for yesterday or for the night: in this order.
    await buyNew((item) => item === 'gel');
    for (const day of next.frozenDays ?? []) {
      if (prev.frozenDays?.includes(day)) continue;
      const { error } = await sb.rpc('freeze_day', { p_day: day + 1 });
      if (error) throw new Error(messageOf(error));
    }

    const nights = { ...next.nights };
    const last = Math.max(...Object.keys(next.nights).map(Number));
    for (const [day, night] of Object.entries(next.nights)) {
      const old = prev.nights[day];
      // Only the last night can be corrected, during its day (Ewen, 29/12).
      const edited = old && Number(day) === last && (old.bed !== night.bed || old.wake !== night.wake || old.res.freeze !== night.res.freeze);
      if ((old && !edited) || night.demo) continue;
      const { data, error } = await sb.rpc(edited ? 'edit_night' : 'save_night', { p_day: Number(day), p_bed: fmtHM(night.bed), p_wake: fmtHM(night.wake), p_freeze: night.res.freeze === 'night' });
      if (error) throw new Error(messageOf(error));
      nights[day] = toNight(data as NightRow);
    }

    const naps = { ...next.naps };
    for (const [day, list] of Object.entries(next.naps)) {
      const done = prev.naps[day]?.length ?? 0;
      const fresh = list.slice(done).filter((p) => !p.demo);
      if (!fresh.length) continue;
      const saved = [...list.slice(0, done)];
      for (const nap of fresh) {
        const { data, error } = await sb.rpc('save_nap', { p_day: Number(day), p_start: fmtHM(nap.start), p_end: fmtHM(nap.end) });
        if (error) throw new Error(messageOf(error));
        saved.push(toNap(data as NapRow));
      }
      naps[day] = saved;
    }

    await buyNew((item) => item !== 'gel');

    synced = { ...next, nights, naps, purchases };
    return synced;
  }

  return {
    online: true,
    async load() {
      await queue;
      synced = await fetchAll();
      return synced;
    },
    save(state) {
      const run = queue.then(() => sync(state));
      // A failed save must not block the next ones: the next save starts from the server again.
      queue = run.catch(() => {
        synced = null;
      });
      return run;
    },
    async clear() {
      /* Nights saved online stay: they count in the ladder. */
    },
  };
}
