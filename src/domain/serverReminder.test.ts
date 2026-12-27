// The bedtime reminder (supabase/schema.sql, « Rappel du coucher »): who gets a notification, and when.
// Runs that SQL in an in-memory Postgres (PGlite), like serverGroups.test.ts.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

describe('bedtime reminder (SQL)', () => {
  let db: PGlite;
  const as = (user: string | null) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  const newUser = async (start: number) => {
    const id = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
    await db.query('update public.profiles set name = $1, bounds_start = $2 where id = $3', ['x', start, id]);
    return id;
  };
  const subscribe = async (user: string, endpoint: string, tz: string) => {
    await as(user);
    await db.query('select public.save_push($1, $2, $3, $4)', [endpoint, 'p', 'a', tz]);
    await as(null);
  };
  const dueAll = async (now: string) =>
    (await db.query<{ endpoint: string; kind: string; bed: number; wake: number; name: string }>(
      'select endpoint, kind, bed, wake, name from public.rappels_a_envoyer($1::timestamptz) order by kind, endpoint', [now])).rows;
  /** evening reminders only, as { endpoint, bed } */
  const due = async (now: string) =>
    (await dueAll(now)).filter((r) => r.kind === 'soir').map(({ endpoint, bed }) => ({ endpoint, bed }));
  const dayOf = (iso: string) => Math.round(Date.parse(iso) / 86400000);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
    await db.exec(sql('schema.sql')); // safe to run again
  }, 60000);
  afterAll(async () => {
    await db?.close();
  });

  it('sends once, from 20 min before bedtime, in the phone time zone', async () => {
    const paris = await newUser(22 * 60); // 22:00
    await subscribe(paris, 'https://push.example/paris', 'Europe/Paris');
    // 6 December: Paris is UTC+1. 21:39 in Paris = 20:39 UTC.
    expect(await due('2026-12-06T20:39:00Z')).toEqual([]);
    expect(await due('2026-12-06T20:40:00Z')).toEqual([{ endpoint: 'https://push.example/paris', bed: 1320 }]);
    expect(await due('2026-12-06T20:41:00Z')).toEqual([]); // already sent tonight
    expect(await due('2026-12-07T20:52:00Z')).toEqual([{ endpoint: 'https://push.example/paris', bed: 1320 }]); // next evening, a bit late
  });

  it('skips a reminder more than 15 min late', async () => {
    const u = await newUser(23 * 60);
    await subscribe(u, 'https://push.example/late', 'UTC');
    expect(await due('2026-12-06T22:55:00Z')).toEqual([]);
  });

  it('handles a bedtime just after midnight', async () => {
    const u = await newUser(10); // 00:10 → reminder at 23:50 the day before
    await subscribe(u, 'https://push.example/midnight', 'UTC');
    expect(await due('2026-12-06T23:49:00Z')).toEqual([]);
    expect(await due('2026-12-06T23:55:00Z')).toEqual([{ endpoint: 'https://push.example/midnight', bed: 10 }]);
    expect(await due('2026-12-07T00:02:00Z')).toEqual([]); // same evening, after midnight
  });

  it('follows the current sleep window and an unknown time zone falls back to Paris', async () => {
    const u = await newUser(22 * 60);
    await subscribe(u, 'https://push.example/moved', 'Mars/Olympus');
    await db.query('update public.profiles set bounds_start = 1380 where id = $1', [u]);
    expect(await due('2026-12-08T21:40:00Z')).toEqual([{ endpoint: 'https://push.example/moved', bed: 1380 }]);
  });

  it('lets people manage only their own phones', async () => {
    const a = await newUser(22 * 60);
    const b = await newUser(22 * 60);
    await subscribe(a, 'https://push.example/a', 'UTC');
    await as(b);
    await db.query('select public.drop_push($1)', ['https://push.example/a']);
    await as(null);
    expect((await db.query('select 1 from public.push_subscriptions where endpoint = $1', ['https://push.example/a'])).rows).toHaveLength(1);
    await as(a);
    await db.query('select public.drop_push($1)', ['https://push.example/a']);
    await as(null);
    expect((await db.query('select 1 from public.push_subscriptions where endpoint = $1', ['https://push.example/a'])).rows).toHaveLength(0);
  });

  it('asks « Bien dormi ? » at the end of the window, unless the night is saved', async () => {
    const u = await newUser(22 * 60); // window 22:00 → 08:00 (default end)
    await subscribe(u, 'https://push.example/morning', 'Europe/Paris');
    // 10 December: 07:59 in Paris = 06:59 UTC.
    expect((await dueAll('2026-12-10T06:59:00Z')).filter((r) => r.kind === 'matin' && r.endpoint.endsWith('morning'))).toEqual([]);
    expect((await dueAll('2026-12-10T07:00:00Z')).filter((r) => r.kind === 'matin' && r.endpoint.endsWith('morning')))
      .toEqual([{ endpoint: 'https://push.example/morning', kind: 'matin', bed: 1320, wake: 480, name: 'x' }]);
    expect((await dueAll('2026-12-10T07:05:00Z')).filter((r) => r.kind === 'matin' && r.endpoint.endsWith('morning'))).toEqual([]); // once a morning
    // 11 December: the night is already saved → nothing.
    await db.query('select app_private.add_night($1, $2, $3, $4)', [u, dayOf('2026-12-11'), '22:00', '07:50']);
    expect((await dueAll('2026-12-11T07:02:00Z')).filter((r) => r.kind === 'matin' && r.endpoint.endsWith('morning'))).toEqual([]);
  });

  it('lets each phone keep only the evening or only the morning', async () => {
    const u = await newUser(22 * 60);
    await as(u);
    await db.query('select public.save_push($1, $2, $3, $4, $5, $6)', ['https://push.example/choice', 'p', 'a', 'UTC', false, true]);
    // saved again without choices (new time zone…): the choices stay
    await db.query('select public.save_push($1, $2, $3, $4)', ['https://push.example/choice', 'p', 'a', 'UTC']);
    await as(null);
    expect((await dueAll('2026-12-12T21:41:00Z')).filter((r) => r.endpoint.endsWith('choice'))).toEqual([]);
    expect((await dueAll('2026-12-13T08:01:00Z')).filter((r) => r.endpoint.endsWith('choice')).map((r) => r.kind)).toEqual(['matin']);
  });

  it('announces a comment once, to the owner of the night, on the phones that want it', async () => {
    const owner = await newUser(22 * 60);
    const friend = await newUser(22 * 60);
    await db.query(`update public.profiles set name = 'Emma' where id = $1`, [friend]);
    await subscribe(owner, 'https://push.example/owner', 'UTC');
    await subscribe(friend, 'https://push.example/friend', 'UTC');
    await as(owner);
    await db.query('select public.save_push($1, $2, $3, $4, $5, $6, $7)', ['https://push.example/owner-off', 'p', 'a', 'UTC', true, true, false]);
    await db.query('select public.save_push($1, $2, $3, $4)', ['https://push.example/owner-off', 'p', 'a', 'UTC']); // the choice stays
    await as(null);
    const T = dayOf('2026-12-23');
    const comment = (by: string, body: string, at: string) =>
      db.query('insert into public.feed_comments (owner, day, user_id, body, created_at) values ($1, $2, $3, $4, $5)', [owner, T, by, body, at]);
    const notifs = async (now: string) => (await db.query<{ endpoint: string; title: string; body: string; path: string; tag: string }>(
      'select endpoint, title, body, path, tag from public.notifs_a_envoyer($1::timestamptz)', [now])).rows;

    await comment(friend, 'Trop vieux', '2026-12-23T08:00:00Z');
    await comment(friend, 'Bien joué !', '2026-12-23T09:59:30Z');
    await comment(owner, 'Merci', '2026-12-23T09:59:40Z'); // your own comment never notifies you
    await db.query('insert into public.feed_cheers (owner, day, user_id) values ($1, $2, $3)', [owner, T, friend]); // nor a cheer
    expect(await notifs('2026-12-23T10:00:00Z')).toEqual([
      { endpoint: 'https://push.example/owner', title: 'Emma a commenté ta nuit', body: 'Bien joué !', path: `?fil=${T}`, tag: expect.stringMatching(/^commentaire-\d+$/) },
    ]);
    expect(await notifs('2026-12-23T10:01:00Z')).toEqual([]);

    // only the Edge Function may read them
    await db.query('set role authenticated');
    await expect(db.query('select * from public.notifs_a_envoyer()')).rejects.toThrow(/permission denied/);
    await db.query('reset role');
  });

  it('also tells those who already commented the night, never the author', async () => {
    const [owner, ana, bob, gone] = [await newUser(1320), await newUser(1320), await newUser(1320), await newUser(1320)];
    const names = new Map([[owner, 'Hugo'], [ana, 'Emma'], [bob, 'Tom'], [gone, 'Zoé']]);
    for (const [id, name] of names) {
      await db.query('update public.profiles set name = $1 where id = $2', [name, id]);
      await subscribe(id, `https://push.example/r-${name}`, 'UTC');
    }
    await as(owner);
    const g = (await db.query<{ id: string }>(`select public.create_group('Potes') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    for (const id of [ana, bob, gone]) { await as(id); await db.query('select * from public.join_group($1)', [code]); }
    await as(null);
    const T = dayOf('2026-12-27');
    const comment = (by: string, body: string, at: string) =>
      db.query('insert into public.feed_comments (owner, day, user_id, body, created_at) values ($1, $2, $3, $4, $5)', [owner, T, by, body, at]);
    const notifs = async (now: string) => (await db.query<{ endpoint: string; title: string; path: string }>(
      'select endpoint, title, path from public.notifs_a_envoyer($1::timestamptz)', [now])).rows
      .map((r) => [r.endpoint.split('r-')[1], r.title, r.path]);
    const mine = `?fil=${T}`, his = `?fil=${T}&de=${owner}`;

    await comment(gone, 'Salut', '2026-12-27T10:00:10Z');
    await comment(ana, 'Bravo', '2026-12-27T10:00:20Z');
    await comment(ana, 'Vraiment', '2026-12-27T10:00:30Z');
    await db.query('update public.feed_comments set notified_at = now() where owner = $1', [owner]);
    await db.query('delete from public.group_members where group_id = $1 and user_id = $2', [g, gone]); // no longer in the group

    await comment(owner, 'Merci', '2026-12-27T10:01:00Z'); // the owner answers: Ana, once
    expect(await notifs('2026-12-27T10:02:00Z')).toEqual([['Emma', 'Hugo a répondu sous sa nuit', his]]);
    await comment(bob, 'Pareil', '2026-12-27T10:03:00Z');
    expect(await notifs('2026-12-27T10:04:00Z')).toEqual([
      ['Emma', 'Tom a aussi commenté la nuit de Hugo', his], ['Hugo', 'Tom a commenté ta nuit', mine]]);
    expect(await notifs('2026-12-27T10:05:00Z')).toEqual([]);
  });

  it('keeps the first VAPID keys', async () => {
    expect((await db.query('select public.push_public_key() as k')).rows).toEqual([{ k: null }]);
    await db.query(`select * from public.push_keys('PUB1', '{"d":"1"}')`);
    const r = await db.query<{ public_key: string }>(`select * from public.push_keys('PUB2', '{"d":"2"}')`);
    expect(r.rows[0].public_key).toBe('PUB1');
    expect((await db.query('select public.push_public_key() as k')).rows).toEqual([{ k: 'PUB1' }]);
  });
});
