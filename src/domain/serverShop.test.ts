// The pdv shop (Ewen, 17/12) in Supabase (supabase/schema.sql), run in an in-memory Postgres (PGlite):
// buy_item checks the balance on the server, and spending pdv does not change the weekly ladder.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { SHOP_ITEMS } from './shop.ts';
import { mondayOf } from './time.ts';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

describe('pdv shop (SQL)', () => {
  let db: PGlite;
  const today = Math.floor(Date.now() / 86400000);
  const as = (user: string | null) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  const fails = async (q: string, params: unknown[] = []) => {
    try {
      await db.query(q, params);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const newUser = async () => (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
  const balance = async (u: string) => (await db.query<{ b: number }>('select app_private.pdv_balance($1) as b', [u])).rows[0].b;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
  }, 60000);

  afterAll(async () => {
    await db?.close();
  });

  it('has the same items and prices as shop.ts', async () => {
    for (const it of SHOP_ITEMS) {
      const first = await db.query<{ p: number }>('select app_private.shop_price($1, 0) as p', [it.id]);
      expect(first.rows[0].p).toBe(it.price);
      const next = await db.query<{ p: number }>('select app_private.shop_price($1, 1) as p', [it.id]);
      expect(next.rows[0].p).toBe(it.nextPrice ?? it.price);
    }
  });

  it('refuses without enough pdv, then sells once the balance is there', async () => {
    const u = await newUser();
    await as(u);
    expect(await fails('select public.buy_item($1, $2)', ['cookie', today])).toMatch(/Il te manque 1000 pdv/);
    // 900 pdv of nights spread over past weeks, plus a 100 pdv zone bonus.
    await db.query('insert into public.nights (user_id, day, bed, wake, bounds_start, bounds_end, res, pts) values ($1, $2, 1320, 1920, 1320, 480, $3, 900)', [u, today - 30, '{}']);
    expect(await fails('select public.buy_item($1, $2)', ['cookie', today])).toMatch(/Il te manque 100 pdv/);
    await db.query('insert into public.zone_bonuses (user_id, week, place, pts) values ($1, $2, 1, 150)', [u, today - 14]);
    const r = await db.query<{ item: string; price: number; day: number }>('select item, price, day from public.buy_item($1, $2)', ['cookie', today]);
    expect(r.rows).toEqual([{ item: 'cookie', price: 1000, day: today }]);
    expect(await balance(u)).toBe(50);
    // The next cookie costs 10 000 pdv (Ewen, 22/12).
    expect(await fails('select public.buy_item($1, $2)', ['cookie', today])).toMatch(/Il te manque 9950 pdv/);
    await db.query('insert into public.nights (user_id, day, bed, wake, bounds_start, bounds_end, res, pts) values ($1, $2, 1320, 1920, 1320, 480, $3, 9950)', [u, today - 60, '{}']);
    const r2 = await db.query<{ price: number }>('select price from public.buy_item($1, $2)', ['cookie', today]);
    expect(r2.rows).toEqual([{ price: 10000 }]);
    expect(await balance(u)).toBe(0);
    // The weekly pdv (ladder) are not touched by spending.
    const w = await db.query<{ p: number }>('select app_private.week_pts($1, $2) as p', [u, mondayOf(today - 30)]);
    expect(w.rows[0].p).toBe(900);
  });

  it('refuses an unknown item, another day, or no account', async () => {
    const u = await newUser();
    await as(u);
    expect(await fails('select public.buy_item($1, $2)', ['voiture', today])).toMatch(/n'existe plus/);
    expect(await fails('select public.buy_item($1, $2)', ['cookie', today - 5])).toMatch(/nuit du jour/);
    await as(null);
    expect(await fails('select public.buy_item($1, $2)', ['cookie', today])).toMatch(/Connecte-toi/);
  });

  it('lets each person read only their own purchases', async () => {
    const a = await newUser(), b = await newUser();
    await db.query('insert into public.purchases (user_id, item, price, day) values ($1, $2, 1000, $3)', [a, 'cookie', today]);
    await db.query('set role authenticated');
    try {
      await as(b);
      expect((await db.query('select * from public.purchases where user_id = $1', [a])).rows).toEqual([]);
      expect(await fails('insert into public.purchases (user_id, item, price, day) values ($1, $2, 1, $3)', [b, 'cookie', today])).not.toBeNull();
    } finally {
      await db.query('reset role');
    }
  });
});
