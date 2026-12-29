// The online storage against the real SQL (supabase/schema.sql) in an in-memory Postgres (PGlite), through a small stand-in
// for the Supabase client: what the app saves is what it finds back after a reload.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppState } from '../domain/types.ts';
import { addNight, addNightWithFreeze, editNight, freezeOffer, freezeYesterday, setBounds, withoutNight } from '../domain/state.ts';
import { balanceOf, freezeInReserve } from '../domain/shop.ts';
import { acceptOffer, declineOffer, windowOffer } from '../domain/window.ts';
import { createSupabaseRepository } from './supabaseRepository.ts';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');
type Reply = { data: unknown; error: { message: string } | null };

function fakeClient(db: PGlite): SupabaseClient {
  const run = async (q: string, params: unknown[], one = false): Promise<Reply> => {
    try {
      const { rows } = await db.query(q, params);
      return { data: one ? rows[0] : rows, error: null };
    } catch (e) {
      return { data: null, error: { message: (e as Error).message } };
    }
  };
  return {
    from: (table: string) => ({
      select: (cols: string) => {
        const q = `select ${cols} from public.${table}`;
        return {
          order: (col: string) => run(`${q} order by ${col}`, []),
          eq: (col: string, v: unknown) => ({ single: () => run(`${q} where ${col} = $1`, [v], true) }),
          then: (ok: (r: Reply) => unknown, ko: (e: unknown) => unknown) => run(q, []).then(ok, ko),
        };
      },
      update: (values: Record<string, unknown>) => ({
        eq: (col: string, v: unknown) => {
          const set = Object.keys(values).map((k, i) => `${k} = $${i + 2}`).join(', ');
          return run(`update public.${table} set ${set} where ${col} = $1`, [v, ...Object.values(values)]);
        },
      }),
    }),
    rpc: (name: string, args: Record<string, unknown>) => {
      const list = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(', ');
      return run(`select * from public.${name}(${list})`, Object.values(args), true);
    },
  } as unknown as SupabaseClient;
}

describe('online storage', () => {
  let db: PGlite;
  const today = Math.floor(Date.now() / 86400000);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
  }, 60000);
  afterAll(async () => {
    await db?.close();
  });

  /** A player with 5 regular nights up to `last`, read as themselves (row level security on). */
  const player = async (last: number) => {
    await db.exec('reset role');
    const user = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
    await db.query('update public.profiles set bounds_start = 1380, bounds_end = 420 where id = $1', [user]);
    for (let d = last - 4; d <= last; d++) await db.query('select app_private.add_night($1, $2, $3, $4)', [user, d, '23:00', '07:00']);
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user]);
    await db.exec('set role authenticated');
    const repo = () => createSupabaseRepository(fakeClient(db), user);
    const r = repo();
    return { r, s: (await r.load())!, reload: async () => (await repo().load())! };
  };
  const LATE: [string, string] = ['03:00', '09:00'];
  const kept = (s: AppState) => ({ nights: s.nights, frozen: s.frozenDays, no: s.freezeNo, plan: s.windowPlan, bounds: s.bounds, bal: balanceOf(s) });

  it('freezes yesterday, then saves the night of the day', async () => {
    const p = await player(today - 2);
    const frozen = freezeYesterday(p.s, today).state!;
    await p.r.save(frozen);
    expect(kept(await p.reload())).toEqual(kept(frozen));
    const night = addNight(frozen, today, '23:00', '07:00').state!;
    await p.r.save(night);
    const back = await p.reload();
    expect(kept(back)).toEqual(kept(night));
    expect([back.nights[today].res.cells, freezeInReserve(back)]).toEqual([5, false]);
  });

  it('does both in one save, uses a gel for a late night, remembers a refusal', async () => {
    const a = await player(today - 2);
    const both = addNight(freezeYesterday(a.s, today).state!, today, '23:00', '07:00').state!;
    await a.r.save(both);
    expect(kept(await a.reload())).toEqual(kept(both));
    const b = await player(today - 1);
    const late = addNightWithFreeze(b.s, today, ...LATE).state!;
    await b.r.save(late);
    const back = await b.reload();
    expect(kept(back)).toEqual(kept(late));
    expect([back.nights[today].res.freeze, back.nights[today].res.cells]).toEqual(['night', 5]);
    const c = await player(today - 2);
    await c.r.save({ ...c.s, freezeNo: today - 1 });
    expect((await c.reload()).freezeNo).toBe(today - 1);
  });

  it('corrects the night of the day, and gives its gel back', async () => {
    const p = await player(today - 1);
    const late = addNightWithFreeze(p.s, today, ...LATE).state!;
    await p.r.save(late);
    const fixed = editNight((await p.reload()), today, '23:00', '07:00').state!;
    await p.r.save(fixed);
    const back = await p.reload();
    expect(kept(back)).toEqual(kept(fixed));
    expect([back.nights[today].res.freeze, back.nights[today].res.cells, freezeInReserve(back)]).toEqual([undefined, 5, true]);
    // wrong again: the gel in reserve is proposed for free, and used
    expect(freezeOffer(withoutNight(back, today), today, ...LATE)?.price).toBe(0);
    await p.r.save(editNight(back, today, ...LATE, true).state!);
    const frozen = await p.reload();
    expect([frozen.nights[today].res.freeze, freezeInReserve(frozen), frozen.purchases?.length]).toEqual(['night', false, 1]);
    // the player's own saved nights only, and never one from before
    await expect(db.query(`select public.edit_night(${today - 1}, '23:00', '08:00')`)).rejects.toThrow('ne peut plus être modifiée');
    await expect(db.query(`select public.edit_night(${today - 3}, '23:00', '08:00')`)).rejects.toThrow('nuit du jour');
    expect(editNight(frozen, today - 1, '23:00', '08:00').error).toBe('Cette nuit ne peut plus être modifiée.');
  });

  it('keeps the messages about the window', async () => {
    const p = await player(today);
    expect(windowOffer(p.s, today)?.kind).toBe('extend');
    await p.r.save(declineOffer(p.s, today));
    expect((await p.reload()).windowPlan?.askFrom).toBe(today + 14);
    const yes = acceptOffer(p.s, today);
    await p.r.save(yes);
    expect(kept(await p.reload())).toEqual(kept(yes));
    const own = setBounds(yes, { start: 0, end: 480 }).state!;
    await p.r.save(own);
    expect(kept(await p.reload())).toEqual(kept(own));
  });

  it('sells one gel at a time, one a week, and only freezes a day that can be', async () => {
    const p = await player(today - 2);
    const run = (q: string) => db.query(q);
    await expect(run(`select public.freeze_day(${today})`)).rejects.toThrow('pas de gel');
    await run(`select public.buy_item('gel', ${today})`);
    await expect(run(`select public.buy_item('gel', ${today})`)).rejects.toThrow('déjà un gel');
    await run(`select public.freeze_day(${today})`);
    await expect(run(`select public.freeze_day(${today})`)).rejects.toThrow('ne peut plus');
    await expect(run(`select public.buy_item('gel', ${today})`)).rejects.toThrow('Un seul gel par semaine');
    await expect(run('insert into public.frozen_days values (auth.uid(), 1)')).rejects.toThrow();
    expect((await p.reload()).frozenDays).toEqual([today - 1]);
  });
});
