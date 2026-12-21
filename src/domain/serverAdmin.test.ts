// Back office (Ewen, 20/12) in Supabase (supabase/schema.sql), run in an in-memory Postgres (PGlite):
// who looks at whose profile is logged, and only admins read the stats.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

describe('back office (SQL)', () => {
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
  const newUser = async (name: string) => {
    const id = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
    await db.query('update public.profiles set name = $2 where id = $1', [id, name]);
    return id;
  };
  let ewen: string, ana: string, bob: string, carl: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
    ewen = await newUser('Ewen');
    ana = await newUser('Ana');
    bob = await newUser('Bob');
    carl = await newUser('Carl');
    // Re-running the script makes the first account an admin (only while there is none).
    await db.exec(sql('schema.sql'));
    await db.exec(sql('schema.sql'));
    const g = (await db.query<{ id: string }>(`insert into public.groups (name, creator) values ('G', $1) returning id`, [ewen])).rows[0].id;
    for (const u of [ewen, ana, bob]) await db.query('insert into public.group_members values ($1, $2)', [g, u]);
  }, 60000);

  afterAll(async () => {
    await db?.close();
  });

  it('makes only the first account an admin', async () => {
    const r = await db.query<{ user_id: string }>('select user_id from app_private.admins');
    expect(r.rows.map((x) => x.user_id)).toEqual([ewen]);
  });

  it('logs profile views between members of a same group only', async () => {
    await as(ana);
    await db.query(`select public.log_profile_view($1, 'home')`, [bob]);
    await db.query(`select public.log_profile_view($1, 'home')`, [bob]);
    await db.query(`select public.log_profile_view($1, 'profile')`, [bob]);
    await db.query(`select public.log_profile_view($1, 'home')`, [ana]); // yourself: ignored
    await db.query(`select public.log_profile_view($1, 'home')`, [carl]); // no shared group: ignored
    expect(await fails(`select public.log_profile_view($1, 'x')`, [bob])).toMatch(/inconnu/);
    await as(bob);
    await db.query(`select public.log_profile_view($1, 'home')`, [ana]);
    const r = await db.query<{ n: number }>('select count(*)::int n from public.profile_views');
    expect(r.rows[0].n).toBe(4);
  });

  it('refuses the stats to anyone but an admin, and nobody reads the views table', async () => {
    await as(ana);
    expect(await fails('select public.admin_stats($1)', [today])).toMatch(/Réservé/);
    await db.query('set role authenticated');
    try {
      expect(await fails('select * from public.profile_views')).not.toBeNull();
      expect((await db.query<{ a: boolean }>('select public.is_admin() a')).rows[0].a).toBe(false);
    } finally {
      await db.query('reset role');
    }
  });

  it('gives the admin the stats and who looks at whom', async () => {
    const night = (u: string, day: number, perfect: boolean) => db.query(
      'insert into public.nights (user_id, day, bed, wake, bounds_start, bounds_end, res, pts) values ($1, $2, 1320, 1920, 1320, 480, $3, 100)',
      [u, day, JSON.stringify({ dur: perfect ? 600 : 300, perfect, ratee: !perfect })]);
    await night(ana, today, true);
    await night(ana, today - 8, true);
    await night(bob, today - 9, false);
    await night(ewen, today - 1, false);
    await as(ewen);
    const s = (await db.query<{ s: Record<string, unknown> }>('select public.admin_stats($1) s', [today])).rows[0].s;
    expect(s).toMatchObject({ players: 4, active_today: 1, active_7d: 2, prev_active: 2, kept: 1, nights_7d: 2,
      avg_dur_7d: 450, perfect_7d: 1, ratee_7d: 1, groups: 1, groups_2plus: 1, avg_group_size: 3, views_7d: 4 });
    expect((s.nights_by_day as unknown[]).length).toBe(14);
    expect(s.views).toEqual([
      expect.objectContaining({ viewer: 'Bob', viewed: 'Ana', n: 1, homes: 1, profiles: 0 }),
      expect.objectContaining({ viewer: 'Ana', viewed: 'Bob', n: 3, homes: 2, profiles: 1 }),
    ]);
    expect(s.most_viewed).toEqual([{ name: 'Bob', n: 3, viewers: 1 }, { name: 'Ana', n: 1, viewers: 1 }]);
  });

  it('splits who looks at whom by day (Paris), newest day first, over 90 days', async () => {
    const at = (days: number) => `now() - interval '${days} days'`;
    await db.query(`insert into public.profile_views (viewer, viewed, kind, created_at) values ($1, $2, 'home', ${at(2)}), ($1, $2, 'profile', ${at(2)}), ($2, $1, 'home', ${at(60)}), ($2, $1, 'home', ${at(100)})`, [ana, bob]);
    await as(ewen);
    const s = (await db.query<{ s: { views: { date: string; viewer: string; viewed: string; n: number }[] } }>('select public.admin_stats($1) s', [today])).rows[0].s;
    const v = s.views;
    expect(v.map((x) => `${x.viewer}>${x.viewed}:${x.n}`)).toEqual(['Bob>Ana:1', 'Ana>Bob:3', 'Ana>Bob:2', 'Bob>Ana:1']);
    expect(v[2].date < v[1].date && v[3].date < v[2].date).toBe(true);
  });
});
