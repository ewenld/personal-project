// The server computes pdv in SQL (supabase/schema.sql) so friends can't cheat.
// This test runs that SQL in an in-memory Postgres (PGlite) and checks that it gives
// exactly the same results as src/domain/scoring.ts, over many random weeks.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { AppState, Bounds } from './types.ts';
import { addNap, addNight, dayFreezeOffer, editNight, emptyState, freezeYesterday, setBounds } from './state.ts';
import { freezeInReserve, freezeWait } from './shop.ts';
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
        // Halfway, some players have only nights saved before the gauge (no `cells`): it starts empty.
        if (day === start + 35 && seed % 3 === 0) {
          const old = Object.entries(s.nights).map(([d, n]) => [d, { ...n, res: { ...n.res, cells: undefined } }]);
          s = { ...s, nights: Object.fromEntries(old) };
          await db.query("update public.nights set res = res - 'cells' where user_id = $1", [user]);
        }
        // Sometimes change the bounds (they apply to the next nights).
        if (r() < 0.05) {
          const b: Bounds = { start: pick([1260, 1290, 1320, 1350, 1380, 0, 60]), end: pick([360, 420, 450, 480, 540, 600]) };
          const next = setBounds(s, b);
          if (next.state) {
            s = next.state;
            await db.query('update public.profiles set bounds_start = $1, bounds_end = $2 where id = $3', [b.start, b.end, user]);
          }
        }

        // Now and then a « Gel de série », bought (free here) then used for yesterday or for the night.
        const wait = (await db.query<{ w: number; g: boolean }>('select app_private.gel_wait($1, $2) as w, app_private.gel_in_reserve($1) as g', [user, day])).rows[0];
        expect([wait.w, wait.g], `gel day ${day}`).toEqual([freezeWait(s, day), freezeInReserve(s)]);
        if (!freezeInReserve(s) && !freezeWait(s, day) && r() < 0.5) {
          s = { ...s, purchases: [...(s.purchases ?? []), { item: 'gel', price: 50, day }] };
          await db.query("insert into public.purchases (user_id, item, price, day) values ($1, 'gel', 50, $2)", [user, day]);
        }
        const offer = dayFreezeOffer(s, day);
        const freezeDay = () => db.query('select app_private.freeze_day($1, $2)', [user, day]);
        if (!offer) await expect(freezeDay(), `freeze before ${day}`).rejects.toThrow();
        else if (freezeInReserve(s) && r() < 0.7) {
          s = freezeYesterday(s, day).state!;
          await freezeDay();
          seen.day++;
        }

        if (r() < pNight) {
          const useFreeze = r() < 0.7;
          // Mostly nights close to the window (so perfect nights and weeks happen), sometimes anything.
          const near = r() < pNear;
          const jitter = () => Math.round((r() * 70 - 35) / 5) * 5;
          const bed = fmtHM(near ? s.bounds.start + (r() < pExtend ? -Math.round(r() * 6) * 5 : jitter()) : Math.floor(r() * 288) * 5);
          const wake = fmtHM(near ? s.bounds.end + (r() < pExtend ? Math.round(r() * 6) * 5 : jitter()) : Math.floor(r() * 288) * 5);
          const ts = addNight(s, day, bed, wake, false, useFreeze);
          let server: { res: unknown; pts: number; bed: number; wake: number } | null = null;
          let serverError: string | null = null;
          try {
            server = (await db.query<{ res: unknown; pts: number; bed: number; wake: number }>(
              'select * from app_private.add_night($1, $2, $3, $4, $5)', [user, day, bed, wake, useFreeze])).rows[0];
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
            // Now and then the night is corrected the same day, sometimes after the window changed.
            if (r() < 0.25) {
              const window = s.bounds;
              const moved: Bounds = r() < 0.3 ? { start: 1290, end: 450 } : window;
              await db.query('update public.profiles set bounds_start = $1, bounds_end = $2 where id = $3', [moved.start, moved.end, user]);
              const again = r() < 0.5 ? ['23:00', '07:30'] : [fmtHM(night.bounds.start), fmtHM(night.bounds.end)];
              const freeze = r() < 0.5 && freezeInReserve({ ...s, nights: Object.fromEntries(Object.entries(s.nights).filter(([d]) => Number(d) !== day)) });
              s = editNight({ ...s, bounds: moved }, day, again[0], again[1], freeze).state!;
              const fixed = (await db.query<{ res: unknown; bounds_start: number }>('select * from app_private.edit_night($1, $2, $3, $4, $5)', [user, day, again[0], again[1], freeze])).rows[0];
              expect([fixed.res, fixed.bounds_start], `corrected ${where}`).toEqual([s.nights[day].res, night.bounds.start]);
              seen.edit++;
            }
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
      seen.night += all.filter((n) => n.res.freeze).length;
      seen.full += all.filter((n) => n.res.gaugePct === 30).length;
    }, 60000);
  }

  it('wants a window of 7 h at least, but only when it changes', async () => {
    const user = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
    const set = (q: string) => db.query(`update public.profiles set ${q} where id = $1`, [user]);
    await expect(set('bounds_start = 60, bounds_end = 420')).rejects.toThrow('La fenêtre fait 7h au moins.');
    await set('bounds_start = 0, bounds_end = 420');
    // a shorter window from before the rule does not block the rest of the profile
    await db.exec('alter table public.profiles disable trigger profiles_check_bounds');
    await set('bounds_start = 60');
    await db.exec('alter table public.profiles enable trigger profiles_check_bounds');
    await set('recap_seen = 20000');
  });

  const seen = { perfect: 0, boost: 0, night: 0, day: 0, full: 0, edit: 0 };
  it('exercised perfect nights, boosts, full gauges and gels', () => {
    expect(seen.perfect).toBeGreaterThan(0);
    expect(seen.boost).toBeGreaterThan(0);
    expect(seen.full).toBeGreaterThan(0);
    expect(seen.night).toBeGreaterThan(0);
    expect(seen.day).toBeGreaterThan(0);
    expect(seen.edit).toBeGreaterThan(0);
  });
});
