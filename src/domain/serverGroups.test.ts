// Friend groups live in Supabase (supabase/schema.sql). This test runs that SQL in an
// in-memory Postgres (PGlite) and checks the group rules: members only, creator only for
// rename, delete and removing a member, invite links, and the migration of friendships made before groups.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { toFriendWeek, type FriendWeekRow } from '../data/social.ts';
import { weekStats } from './scoring.ts';

const sql = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), 'utf8');

describe('friend groups (SQL)', () => {
  let db: PGlite;
  const newUser = async (name: string) => {
    const id = (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
    await db.query('update public.profiles set name = $1 where id = $2', [name, id]);
    return id;
  };
  const as = (user: string | null) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  const fails = async (q: string, params: unknown[] = []) => {
    try {
      await db.query(q, params);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const MON = 20412; // a Monday
  const night = (user: string, day: number, bed: string, wake: string) =>
    db.query('select app_private.add_night($1, $2, $3, $4)', [user, day, bed, wake]);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(sql('test/auth-stub.sql'));
    await db.exec(sql('schema.sql'));
  }, 60000);

  afterAll(async () => {
    await db?.close();
  });

  it('migrates friendships made before groups, once, without duplicates', async () => {
    const fresh = new PGlite();
    await fresh.exec(sql('test/auth-stub.sql'));
    // Before groups: the PR 2 schema had friendships only. Simulate it with the current schema,
    // then empty the groups and run the script again.
    await fresh.exec(sql('schema.sql'));
    const ids: string[] = [];
    for (const n of ['Ewen', 'Léa', 'Hugo']) {
      const id = (await fresh.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
      await fresh.query('update public.profiles set name = $1 where id = $2', [n, id]);
      ids.push(id);
    }
    const [ewen, lea, hugo] = ids;
    await fresh.query(`insert into public.friendships values ($1, $2), ($2, $1), ($1, $3), ($3, $1)`, [ewen, lea, hugo]);
    await fresh.exec(sql('schema.sql'));
    await fresh.exec(sql('schema.sql')); // safe to run again
    const groups = await fresh.query<{ name: string; n: number }>(
      `select g.name, count(*)::int as n from public.groups g join public.group_members m on m.group_id = g.id group by g.id, g.name`);
    expect(groups.rows).toEqual([{ name: 'Les amis de Ewen', n: 3 }]);
    await fresh.close();
  }, 60000);

  it('creates a group, joins it by link, ranks the members of the week', async () => {
    const ewen = await newUser('Ewen');
    const lea = await newUser('Léa');
    const tom = await newUser('Tom');
    await night(ewen, MON, '22:00', '08:00'); // 120 pdv: 100 + 10 % perfect + 10 % for the first cell of the gauge
    await night(lea, MON, '22:00', '07:00'); // 99 pdv: 90 + 10 %
    await night(lea, MON + 7, '22:00', '07:00'); // next week, not counted

    await as(ewen);
    const g = (await db.query<{ id: string }>(`select public.create_group('  Les lève-tôt ') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.my_groups($1)', [MON])).rows[0].code;

    await as(lea);
    expect((await db.query('select * from public.join_group($1)', [code])).rows).toEqual([{ id: g, name: 'Les lève-tôt' }]);
    await db.query('select * from public.join_group($1)', [code]); // twice is fine

    // Green dot: the night of the day asked for is saved (Léa has none on MON + 1). Ewen's 2nd night is perfect: 100 + 10 + 15 %.
    await night(ewen, MON + 1, '22:00', '08:00');
    expect((await db.query('select name, pts, is_me, night_today from public.group_ladder($1, $2, $3)', [g, MON, MON + 1])).rows).toEqual([
      { name: 'Ewen', pts: 245, is_me: false, night_today: true },
      { name: 'Léa', pts: 99, is_me: true, night_today: false },
    ]);
    expect((await db.query('select name, is_creator, creator_name, members, my_rank, top from public.my_groups($1)', [MON])).rows)
      .toEqual([{ name: 'Les lève-tôt', is_creator: false, creator_name: 'Ewen', members: 2, my_rank: 2,
        top: [{ user_id: ewen, name: 'Ewen', photo_v: null }, { user_id: lea, name: 'Léa', photo_v: null }] }]);

    // Not a member: no ladder, nothing listed.
    await as(tom);
    expect(await fails('select * from public.group_ladder($1, $2, $3)', [g, MON, MON])).toBe('Tu ne fais pas partie de ce groupe.');
    expect((await db.query('select * from public.my_groups($1)', [MON])).rows).toEqual([]);
    expect(await fails('select * from public.join_group($1)', ['nope'])).toBe('Lien d\'invitation inconnu.');
  });

  it('lets only the creator rename or delete a group', async () => {
    const a = await newUser('Inès');
    const b = await newUser('Malo');
    await as(a);
    const g = (await db.query<{ id: string }>(`select public.create_group('Coloc') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    expect(await fails(`select public.create_group('')`)).toBe('Le nom du groupe doit faire de 1 à 30 caractères.');
    await as(b);
    await db.query('select * from public.join_group($1)', [code]);
    expect(await fails('select public.rename_group($1, $2)', [g, 'Pirates'])).toBe('Seul le créateur du groupe peut le renommer.');
    expect(await fails('select public.delete_group($1)', [g])).toBe('Seul le créateur du groupe peut le supprimer.');
    await as(a);
    await db.query('select public.rename_group($1, $2)', [g, 'La coloc']);
    expect((await db.query('select name from public.my_groups($1)', [MON])).rows).toEqual([{ name: 'La coloc' }]);
    await db.query('select public.delete_group($1)', [g]);
    await as(b);
    expect((await db.query('select * from public.my_groups($1)', [MON])).rows).toEqual([]);
  });

  it('lets only the creator remove a member, who then no longer sees the group', async () => {
    const a = await newUser('Lina');
    const b = await newUser('Sacha');
    const c = await newUser('Yann');
    await as(a);
    const g = (await db.query<{ id: string }>(`select public.create_group('Les dormeurs') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    for (const u of [b, c]) {
      await as(u);
      await db.query('select * from public.join_group($1)', [code]);
    }
    await as(b);
    expect(await fails('select public.remove_member($1, $2)', [g, c])).toBe('Seul le créateur du groupe peut retirer un membre.');
    await as(a);
    expect(await fails('select public.remove_member($1, $2)', [g, a])).toBe('Tu ne peux pas te retirer de ton propre groupe.');
    await db.query('select public.remove_member($1, $2)', [g, c]);
    expect(await fails('select public.remove_member($1, $2)', [g, c])).toBe('Cette personne ne fait pas partie du groupe.');
    expect((await db.query('select name from public.group_ladder($1, $2, $3)', [g, MON, MON])).rows)
      .toEqual([{ name: 'Lina' }, { name: 'Sacha' }]);
    expect(await fails('select public.friend_week($1, $2)', [c, MON])).toBe('Tu ne fais pas partie d\'un groupe avec cette personne.');
    await as(c);
    expect((await db.query('select * from public.my_groups($1)', [MON])).rows).toEqual([]);
    expect(await fails('select * from public.group_ladder($1, $2, $3)', [g, MON, MON])).toBe('Tu ne fais pas partie de ce groupe.');
  });

  it('turns an old personal invite link into the inviter\'s group', async () => {
    const noe = await newUser('Noé');
    const jade = await newUser('Jade');
    const code = (await db.query<{ invite_code: string }>('select invite_code from public.profiles where id = $1', [noe])).rows[0].invite_code;
    await as(jade);
    const joined = (await db.query<{ name: string }>('select name from public.join_group($1)', [code])).rows;
    expect(joined).toEqual([{ name: 'Les amis de Noé' }]);
    await as(noe);
    expect((await db.query('select name, is_creator, members from public.my_groups($1)', [MON])).rows)
      .toEqual([{ name: 'Les amis de Noé', is_creator: true, members: 2 }]);
    expect(await fails('select * from public.join_group($1)', [code])).toBe('C\'est ton propre lien d\'invitation.');
  });

  it('shows a member\'s week to the people of their groups only', async () => {
    const ana = await newUser('Ana');
    const bob = await newUser('Bob');
    const eve = await newUser('Eve');
    await night(bob, MON, '22:00', '08:00');
    await night(bob, MON + 1, '23:00', '07:00');
    await night(bob, MON + 7, '22:00', '08:00'); // next week, not shown
    await db.query('select app_private.add_nap($1, $2, $3, $4)', [bob, MON + 1, '14:00', '14:30']);

    await as(ana);
    const g = (await db.query<{ id: string }>(`select public.create_group('Duo') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    await as(bob);
    await db.query('select * from public.join_group($1)', [code]);

    await as(ana);
    const w = (await db.query<{ w: FriendWeekRow }>('select public.friend_week($1, $2) as w', [bob, MON])).rows[0].w;
    const week = toFriendWeek(w);
    expect(week.name).toBe('Bob');
    expect(week.bounds).toEqual({ start: 1320, end: 480 });
    expect(Object.keys(week.nights).map(Number)).toEqual([MON, MON + 1]);
    expect(week.nights[MON]).toMatchObject({ bed: 1320, wake: 1920, bounds: { start: 1320, end: 480 } });
    expect(week.nights[MON].res.pts).toBe(120);
    expect(week.naps[MON + 1]).toHaveLength(1);
    expect(week.naps[MON + 1][0]).toMatchObject({ start: 840, end: 870 });
    // Stats under the friend's chart, seen on Sunday morning: average over their 2 saved nights (missed ones don't count, Ewen 17/12).
    const st = weekStats(MON, MON + 6, week.nights, week.naps);
    expect(st.pts).toBe(week.nights[MON].res.pts + week.nights[MON + 1].res.pts + week.naps[MON + 1][0].res.pts);
    expect(st.avg).toBe((600 + 480) / 2);

    // An empty week, and not in a group with Eve.
    expect(toFriendWeek((await db.query<{ w: FriendWeekRow }>('select public.friend_week($1, $2) as w', [bob, MON - 7])).rows[0].w))
      .toMatchObject({ name: 'Bob', nights: {}, naps: {} });
    expect(await fails('select public.friend_week($1, $2)', [eve, MON])).toBe('Tu ne fais pas partie d\'un groupe avec cette personne.');
    await as(eve);
    expect(await fails('select public.friend_week($1, $2)', [bob, MON])).toBe('Tu ne fais pas partie d\'un groupe avec cette personne.');
    // Tables stay closed: Eve reads no night of Bob directly.
    await db.query('set role authenticated');
    expect((await db.query('select * from public.nights where user_id = $1', [bob])).rows).toEqual([]);
    await db.query('reset role');
    // Once the group is deleted, Ana no longer sees Bob's nights.
    await as(ana);
    await db.query('select public.delete_group($1)', [g]);
    expect(await fails('select public.friend_week($1, $2)', [bob, MON])).toBe('Tu ne fais pas partie d\'un groupe avec cette personne.');
  });

  it('keeps a profile photo per person: only its version is in the profile, only you can change your file', async () => {
    const zoe = await newUser('Zoé');
    const max = await newUser('Max');
    await as(zoe);
    await db.query('set role authenticated');
    await db.query('update public.profiles set photo_v = 123 where id = $1', [zoe]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${zoe}.jpg`]);
    expect(await fails(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${max}.jpg`]))
      .toMatch(/row-level security/);
    // Max's photo version cannot be set by Zoé.
    await db.query('update public.profiles set photo_v = 9 where id = $1', [max]);
    await db.query('reset role');
    expect((await db.query('select id, photo_v from public.profiles where id in ($1, $2) order by name', [max, zoe])).rows)
      .toEqual([{ id: max, photo_v: null }, { id: zoe, photo_v: 123 }]);
    expect((await db.query(`select public from storage.buckets where id = 'avatars'`)).rows).toEqual([{ public: true }]);
    // Friends see the version in the ladder and the friend's profile.
    const g = (await db.query<{ id: string }>(`select public.create_group('Photo') as id`)).rows[0].id;
    expect((await db.query('select name, photo_v from public.group_ladder($1, $2, $3)', [g, MON, MON])).rows)
      .toEqual([{ name: 'Zoé', photo_v: 123 }]);
    expect((await db.query<{ w: FriendWeekRow }>('select public.friend_week($1, $2) as w', [zoe, MON])).rows[0].w.photo_v).toBe(123);
  });

  it('gives each member the ornament of their avatar: a perfect night, a perfect week', async () => {
    const ana = await newUser('Ana');
    const ben = await newUser('Ben');
    const cyd = await newUser('Cyd');
    const W = MON + 74; // a Monday (day 0, 1 Jan 1970, is a Thursday) with no other nights
    for (let d = W; d < W + 7; d++) await night(ana, d, '22:00', '08:00'); // perfect week
    await night(ben, W + 2, '22:00', '08:00'); // one perfect night
    await night(ben, W + 3, '23:00', '07:00');
    for (let d = W + 3; d < W + 10; d++) await night(cyd, d, '23:00', '07:00'); // full week, never the whole window
    await as(ana);
    const g = (await db.query<{ id: string }>(`select public.create_group('Badges') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    for (const u of [ben, cyd]) {
      await as(u);
      await db.query('select * from public.join_group($1)', [code]);
    }
    expect((await db.query('select name, badge from public.group_ladder($1, $2, $3) order by name', [g, W, W])).rows)
      .toEqual([{ name: 'Ana', badge: 'week' }, { name: 'Ben', badge: 'night' }, { name: 'Cyd', badge: null }]);
    const week = async (u: string) => (await db.query<{ w: FriendWeekRow }>('select public.friend_week($1, $2) as w', [u, MON])).rows[0].w;
    expect(toFriendWeek(await week(ana)).badge).toBe('week');
    expect(toFriendWeek(await week(cyd)).badge).toBeNull();
    // 7 perfect nights in a row but across two weeks: only a perfect night.
    const dan = await newUser('Dan');
    for (let d = W + 3; d < W + 10; d++) await night(dan, d, '22:00', '08:00');
    expect((await db.query('select app_private.badge_of($1) as b', [dan])).rows).toEqual([{ b: 'night' }]);
  });

  it('gives the minutes slept of the week, naps included, next to the pdv', async () => {
    const [eva, tom] = [await newUser('Eva'), await newUser('Tom')];
    const W = MON + 74;
    await night(eva, W, '22:00', '08:00'); // 10 h
    await night(tom, W, '23:00', '07:00'); // 8 h, fewer pdv…
    await db.query(`insert into public.naps (user_id, day, start_min, end_min, res, pts) values ($1, $2, 780, 960, '{"dur": 180}', 0)`, [tom, W + 1]); // …but 3 h of nap
    await as(eva);
    const g = (await db.query<{ id: string }>(`select public.create_group('Heures') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    await as(tom);
    await db.query('select * from public.join_group($1)', [code]);
    const rows = (await db.query<{ name: string; sleep_min: number }>('select name, sleep_min from public.group_ladder($1, $2, $3)', [g, W, W])).rows;
    expect(rows).toEqual([{ name: 'Eva', sleep_min: 600 }, { name: 'Tom', sleep_min: 660 }]); // sorted by pdv, the screen sorts by hours
  });

  it('replaces a ladder without the badge column when the schema runs again', async () => {
    // The version before 17/12 returned no badge: create or replace alone would fail on it.
    await db.exec(`drop function public.group_ladder(uuid, int, int);
      create function public.group_ladder(p_group uuid, p_monday int, p_today int)
      returns table (user_id uuid, name text, pts int, is_me boolean, photo_v bigint, night_today boolean)
      language sql as $$ select null::uuid, ''::text, 0, false, null::bigint, false $$;`);
    await db.exec(sql('schema.sql'));
    await db.exec(sql('schema.sql')); // and once more, with the badge column already there
    expect((await db.query(`select count(*)::int as n from pg_proc where proname = 'group_ladder'`)).rows).toEqual([{ n: 1 }]);
  });

  it('pays the zone bonus on Sunday 20h in Paris: top 20 % of each group, 100 / 80 / 50 / 30 pdv, once a week', async () => {
    // A fresh base: the bonus looks at every group.
    const fresh = new PGlite();
    await fresh.exec(sql('test/auth-stub.sql'));
    await fresh.exec(sql('schema.sql'));
    const user = async (name: string) => {
      const id = (await fresh.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id;
      await fresh.query('update public.profiles set name = $1 where id = $2', [name, id]);
      return id;
    };
    const login = (u: string) => fresh.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    const group = async (creator: string, members: string[]) => {
      await login(creator);
      const g = (await fresh.query<{ id: string }>(`select public.create_group('G') as id`)).rows[0].id;
      const code = (await fresh.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
      for (const u of members) {
        await login(u);
        await fresh.query('select * from public.join_group($1)', [code]);
      }
      return g;
    };
    const W = MON + 4; // Monday 24 Nov 2025 (day 0 is a Thursday); Sunday W + 6 is in winter time (UTC+1)
    const big: string[] = [];
    for (let i = 0; i < 12; i++) {
      const u = await user(`P${i}`);
      // 08:00, 07:50, 07:40…: fewer pdv down the list, all different
      if (i < 11) await fresh.query('select app_private.add_night($1, $2, $3, $4)', [u, W, '22:00', `0${Math.floor((480 - i * 10) / 60)}:${String((480 - i * 10) % 60).padStart(2, '0')}`]);
      big.push(u);
    }
    const gBig = await group(big[0], big.slice(1));
    // Small group: P1 (2nd of the big group) ties Zoé for the 1st place; Yan has no pdv.
    const zoe = await user('Zoé');
    const yan = await user('Yan');
    await fresh.query('select app_private.add_night($1, $2, $3, $4)', [zoe, W, '22:00', '07:50']);
    await group(zoe, [big[1], yan]);
    // Two ladders, two winners: Max has the pdv, Nina the hours (a long nap worth nothing here).
    const max = await user('Max');
    const nina = await user('Nina');
    await fresh.query('select app_private.add_night($1, $2, $3, $4)', [max, W, '22:00', '08:00']);
    await fresh.query('select app_private.add_night($1, $2, $3, $4)', [nina, W, '23:00', '07:00']);
    await fresh.query(`insert into public.naps (user_id, day, start_min, end_min, res, pts) values ($1, $2, 780, 960, '{"dur": 180}', 0)`, [nina, W + 1]);
    await group(max, [nina]);
    // Alone in a group: no bonus.
    const solo = await user('Solo');
    await fresh.query('select app_private.add_night($1, $2, $3, $4)', [solo, W, '22:00', '08:00']);
    await group(solo, []);

    const due = async (iso: string) => (await fresh.query<{ n: number }>('select app_private.award_due($1) as n', [iso])).rows[0].n;
    const sunday = new Date((W + 6) * 86400000).toISOString().slice(0, 10);
    expect(await due(`${sunday}T18:59:00Z`)).toBe(0); // 19:59 in Paris: not yet
    expect(await due(`${sunday}T19:05:00Z`)).toBe(6); // 20:05 in Paris
    expect(await due(`${sunday}T20:05:00Z`)).toBe(0); // once only
    const monday = new Date((W + 7) * 86400000).toISOString().slice(0, 10);
    expect(await due(`${monday}T08:00:00Z`)).toBe(0); // Monday catch-up: already paid

    const paid = await fresh.query<{ name: string; place: number; pts: number }>(
      `select p.name, b.place, b.pts from public.zone_bonuses b join public.profiles p on p.id = b.user_id where b.week = $1 order by p.name`, [W]);
    // Big group of 12: top 20 % = 3 places (P2, 3rd: 50). P1 is 2nd there (80) and 1st ex aequo with Zoé (100): the best only.
    // P0, P1, P2 and Zoé are in both zones (pdv and hours): one bonus each, the best (Ewen, 22/12).
    expect(paid.rows).toEqual([
      { name: 'Max', place: 1, pts: 100 }, { name: 'Nina', place: 1, pts: 100 },
      { name: 'P0', place: 1, pts: 100 }, { name: 'P1', place: 1, pts: 100 }, { name: 'P2', place: 3, pts: 50 }, { name: 'Zoé', place: 1, pts: 100 },
    ]);

    // The bonus goes to the total of the shop, not to the next week's ladder (Ewen, 28/12); readable by its owner only.
    await login(big[0]);
    const next = await fresh.query<{ name: string; pts: number }>('select name, pts from public.group_ladder($1, $2, $3) where pts > 0', [gBig, W + 7, W + 7]);
    expect(next.rows).toEqual([]);
    const total = (await fresh.query<{ b: number; n: number }>(
      'select app_private.pdv_balance($1) as b, app_private.week_pts($1, $2) as n', [big[0], W])).rows[0];
    expect(total.b).toBe(total.n + 100);
    await fresh.query('set role authenticated');
    expect((await fresh.query('select user_id from public.zone_bonuses')).rows).toEqual([{ user_id: big[0] }]);
    await fresh.query('reset role');
    await fresh.close();
  }, 60000);

  it('shows the night feed to the people of your groups: cheers and comments, this morning and yesterday', async () => {
    const ana = await newUser('Fana');
    const bob = await newUser('Fbob');
    const eve = await newUser('Feve');
    const T = MON + 706; // a Wednesday (day 0 is a Thursday), far from the other tests
    await night(ana, T - 2, '22:00', '08:00'); // Monday: in the week chart only
    await night(ana, T, '23:00', '07:00'); // this morning
    await night(bob, T - 1, '22:00', '08:00'); // yesterday, perfect
    await night(bob, T - 2, '22:00', '08:00'); // Monday: not in the feed, in the week chart
    await night(eve, T, '22:00', '07:00'); // not in a group with Ana
    await as(ana);
    const g = (await db.query<{ id: string }>(`select public.create_group('Fil') as id`)).rows[0].id;
    const code = (await db.query<{ code: string }>('select code from public.groups where id = $1', [g])).rows[0].code;
    await as(bob);
    await db.query('select * from public.join_group($1)', [code]);

    type Post = { name: string; day: number; is_me: boolean; cheers: number; cheered: boolean; week: { day: number }[]; comments: { name: string; body: string }[] };
    const feed = async () => (await db.query<{ f: Post[] }>('select public.night_feed($1) as f', [T])).rows[0].f;
    await db.query('select public.cheer_night($1, $2, true)', [ana, T]);
    await db.query('select public.cheer_night($1, $2, true)', [ana, T]); // twice is one cheer
    await db.query('select public.comment_night($1, $2, $3)', [ana, T, '  Bien joué !  ']);
    expect(await fails('select public.comment_night($1, $2, $3)', [ana, T, '   '])).toBe('Le commentaire doit faire de 1 à 300 caractères.');
    expect(await fails('select public.cheer_night($1, $2, true)', [eve, T])).toBe('Tu ne fais pas partie d\'un groupe avec cette personne.');
    expect(await fails('select public.cheer_night($1, $2, true)', [ana, T - 1])).toBe('Nuit introuvable.');

    const f = await feed();
    expect(f.map((p) => [p.name, p.day, p.is_me])).toEqual([['Fana', T, false], ['Fbob', T - 1, true]]);
    expect(f[0]).toMatchObject({ cheers: 1, cheered: true, comments: [{ name: 'Fbob', body: 'Bien joué !' }] });
    expect(f[0].week.map((n) => n.day)).toEqual([T - 2, T]);
    expect(f[1].week.map((n) => n.day)).toEqual([T - 2, T - 1]);

    // A message of Slip: liked and commented like a night, seen by the people of your groups only (Bob is signed in).
    type News = { news: string; cheers: number; cheered: boolean; cheerers: { name: string }[]; comments: { name: string; body: string }[] };
    const news = async () => (await db.query<{ n: News[] }>('select public.news_talk() as n')).rows[0].n;
    expect(await news()).toEqual([]);
    await db.query(`select public.cheer_news('maj', true)`);
    await db.query(`select public.cheer_news('maj', true)`); // twice is one like
    expect(await fails(`select public.comment_news('maj', '  ')`)).toBe('Le commentaire doit faire de 1 à 300 caractères.');
    await as(eve);
    await db.query(`select public.cheer_news('maj', true)`);
    await db.query(`select public.comment_news('maj', ' Top ')`);
    expect(await news()).toMatchObject([{ news: 'maj', cheers: 1, cheered: true, comments: [{ name: 'Feve', body: 'Top' }] }]);
    await as(ana);
    expect(await news()).toMatchObject([{ news: 'maj', cheers: 1, cheered: false, cheerers: [{ name: 'Fbob' }], comments: [] }]);
    await as(bob);
    await db.query(`select public.cheer_news('maj', false)`);
    expect(await news()).toEqual([]);

    // Endless scroll: older nights by the two days that have one, empty days skipped, until there is none.
    const older = async (before: number, from: number | null = null) =>
      (await db.query<{ f: Post[] }>('select public.night_feed($1, $2, $3) as f', [T, before, from])).rows[0].f;
    await night(bob, T - 9, '22:00', '08:00');
    await night(bob, T - 12, '22:00', '08:00');
    await night(eve, T - 5, '22:00', '08:00'); // not in a group with Bob
    await as(bob);
    const page = await older(T - 1);
    expect(page.map((p) => [p.name, p.day])).toEqual([['Fana', T - 2], ['Fbob', T - 2], ['Fbob', T - 9]]);
    expect((await older(T - 9)).map((p) => p.day)).toEqual([T - 12]);
    // a range reads every day of it again
    expect((await older(T + 1, T - 9)).map((p) => p.day)).toEqual([T, T - 1, T - 2, T - 2, T - 9]);

    // Ana sees the cheer, not as hers; she can take back nothing she didn't send.
    await as(ana);
    expect((await feed())[1]).toMatchObject({ name: 'Fbob', cheers: 0 });
    await db.query('select public.cheer_night($1, $2, false)', [ana, T]);
    expect((await feed()).find((p) => p.day === T)).toMatchObject({ cheers: 1, cheered: false });
    // Eve sees only her own night; the tables stay closed.
    await as(eve);
    expect((await feed()).map((p) => p.name)).toEqual(['Feve']);
    await db.query('set role authenticated');
    expect(await fails('select * from public.feed_comments')).toMatch(/permission denied/);
    await db.query('reset role');
  });

  it('needs a signed-in user', async () => {
    await as(null);
    expect(await fails(`select public.create_group('x')`)).toBe('Connecte-toi d\'abord.');
  });
});
