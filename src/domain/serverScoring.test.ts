// The server computes pdv in SQL (supabase/schema.sql) so friends can't cheat.
// This test runs that SQL in an in-memory Postgres (PGlite) and checks that it gives
// exactly the same results as src/domain/scoring.ts, over many random weeks.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { AppState, Bounds } from './types.ts';
import { addNap, addNight, emptyState, setBounds } from './state.ts';
import { fmtHM } from './time.ts';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

/** Small seeded random generator, so a failure can be replayed. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('server scoring (SQL) matches scoring.ts', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
  }, 60000);

  afterAll(async () => {
    await db?.close();
  });

  const SCENARIOS = 12;
  for (let seed = 1; seed <= SCENARIOS; seed++) {
    it(`random scenario ${seed}`, async () => {
      const r = rng(seed);
      const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)];
      const user = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
      const start = 20000 + Math.floor(r() * 700);
      let s: AppState = emptyState(start);
      // Every other scenario is a very regular sleeper, so perfect weeks (and the x2 boost) happen.
      const diligent = seed % 2 === 0;
      const pNight = diligent ? 0.98 : 0.88;
      const pNear = diligent ? 0.97 : 0.75;
      const pExtend = diligent ? 0.9 : 0.6;

      for (let day = start; day < start + 70; day++) {
        // Sometimes change the bounds (they apply to the next nights).
        if (r() < 0.05) {
          const b: Bounds = { start: pick([1260, 1290, 1320, 1350, 1380, 0, 60]), end: pick([360, 420, 450, 480, 540, 600]) };
          const next = setBounds(s, b);
          if (next.state) {
            s = next.state;
            await db.query('update public.profiles set bounds_start = $1, bounds_end = $2 where id = $3', [b.start, b.end, user]);
          }
        }

        if (r() < pNight) {
          // Mostly nights close to the window (so perfect nights and weeks happen), sometimes anything.
          const near = r() < pNear;
          const jitter = () => Math.round((r() * 70 - 35) / 5) * 5;
          const bed = fmtHM(near ? s.bounds.start + (r() < pExtend ? -Math.round(r() * 6) * 5 : jitter()) : Math.floor(r() * 288) * 5);
          const wake = fmtHM(near ? s.bounds.end + (r() < pExtend ? Math.round(r() * 6) * 5 : jitter()) : Math.floor(r() * 288) * 5);
          const ts = addNight(s, day, bed, wake);
          let server: { res: unknown; pts: number; bed: number; wake: number } | null = null;
          let serverError: string | null = null;
          try {
            server = (await db.query<{ res: unknown; pts: number; bed: number; wake: number }>(
              'select * from app_private.add_night($1, $2, $3, $4)', [user, day, bed, wake])).rows[0];
          } catch (e) {
            serverError = (e as Error).message;
          }
          const where = `day ${day}, ${bed} → ${wake}`;
          if (ts.error) {
            expect(serverError, where).toBe(ts.error);
          } else {
            s = ts.state!;
            const night = s.nights[day];
            expect(serverError, where).toBeNull();
            expect(server!.res, where).toEqual(night.res);
            expect(server!.pts, where).toBe(night.res.pts);
            expect([server!.bed, server!.wake], where).toEqual([night.bed, night.wake]);
          }
        }

        const naps = r() < 0.3 ? (r() < 0.3 ? 3 : 1) : 0;
        for (let i = 0; i < naps; i++) {
          const a = 12 * 60 + Math.floor(r() * 60) * 5;
          const b = a + Math.floor(r() * 30) * 5;
          const ts = addNap(s, day, fmtHM(a), fmtHM(b));
          let server: { res: unknown; pts: number } | null = null;
          let serverError: string | null = null;
          try {
            server = (await db.query<{ res: unknown; pts: number }>(
              'select * from app_private.add_nap($1, $2, $3, $4)', [user, day, fmtHM(a), fmtHM(b)])).rows[0];
          } catch (e) {
            serverError = (e as Error).message;
          }
          const where = `nap day ${day}, ${fmtHM(a)} → ${fmtHM(b)}`;
          if (ts.error) {
            expect(serverError, where).toBe(ts.error);
          } else {
            s = ts.state!;
            expect(serverError, where).toBeNull();
            expect(server!.res, where).toEqual(s.naps[day].at(-1)!.res);
          }
        }
      }

      // The ladder total of each week equals the app's own sum.
      for (let monday = start - (((start + 3) % 7) + 7) % 7; monday < start + 70; monday += 7) {
        let expected = 0;
        for (let d = monday; d < monday + 7; d++) {
          expected += s.nights[d]?.res.pts ?? 0;
          for (const n of s.naps[d] ?? []) expected += n.res.pts;
        }
        const got = (await db.query<{ total: number }>(
          `select (coalesce((select sum(pts) from public.nights where user_id = $1 and day between $2 and $2 + 6), 0)
                 + coalesce((select sum(pts) from public.naps where user_id = $1 and day between $2 and $2 + 6), 0))::int as total`,
          [user, monday])).rows[0].total;
        expect(got, `week of ${monday}`).toBe(expected);
      }

      const all = Object.values(s.nights);
      seen.perfect += all.filter((n) => n.res.perfect).length;
      seen.boost += all.filter((n) => n.res.boost).length;
      seen.buff += all.filter((n) => n.res.buff).length;
    }, 60000);
  }

  const seen = { perfect: 0, boost: 0, buff: 0 };
  it('exercised perfect nights, boosts and comebacks', () => {
    expect(seen.perfect).toBeGreaterThan(0);
    expect(seen.boost).toBeGreaterThan(0);
    expect(seen.buff).toBeGreaterThan(0);
  });
});
