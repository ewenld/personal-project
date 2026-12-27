# Slip

A habit app to build and keep the habit of sleeping 9 hours a night at regular times.
Installable on a phone as a PWA (Progressive Web App).

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # scoring and nights tests (Vitest)
npm run build      # typecheck + production build in dist/
```

Every push to `main` runs the tests, builds the app and deploys it to GitHub Pages
(`.github/workflows/deploy.yml`). In the repository settings, set **Pages → Source** to **GitHub Actions** once.
Every push to a pull request also publishes a test version at `/test/` ("Slip test", own Supabase project): see `docs/environnement-test.md`.

The "Simulation · Jour suivant" bar only shows with `npm run dev`. To show it in a build, set `VITE_SHOW_SIMULATION=true`.

## How the code is organised

Three rules keep a later move to Expo (React Native) cheap:

1. **Calculations in pure TypeScript files**, with no `window`, `document` or `localStorage` inside → `src/domain/`
2. **Storage behind an interface**, so the implementation can change without touching the rest → `src/data/`
3. **Thin screens**: they display and send actions, the logic lives elsewhere → `src/components/` + `src/hooks/useSleepApp.ts`

```
src/
  domain/      types, time helpers, nights (window), scoring (pdv rules, boost, week stats),
               state (pure state changes, recap, history, demo data) + tests
  data/        Repository interface, local (browser) and Supabase implementations, friends and ladder
  hooks/       useSleepApp: state + actions, the only place screens talk to
  components/  SleepChart, TimeSheet (night + nap entry), NightDetailSheet (confirmation and detail),
               WeekRecap (Sunday from 20:00), WeeksSheet (history), Groups, ProfilePage (Activité), Settings (Paramètres and its sheets), Avatar, PhotoMenu, ActionCard, Sheet
  App.tsx      the home screen, wires everything together
```

## Points (pdv) rules

All in `src/domain/scoring.ts` (`RULES`):

| Rule | pdv |
| --- | --- |
| Each hour slept inside the window | 10 |
| Each hour slept outside the window | 5 |
| Regularity with yesterday of at least 80 % | +10 |
| Perfect night (whole window slept: in bed by the evening bound, up after the morning one; no regularity needed, the first night too) | +50 |
| Back on track after an off-track night (< 70 % of the window slept, or not saved; regularity does not count) | × 1.25 on the total |
| Perfect week (7 nights with the whole window slept) | × 2 on the Sunday→Monday night (saved Monday morning) and the Monday naps |
| Each hour of nap (2 naps a day at most) | 10 |

Regularity (« similitude » in the PRD) compares bedtime and wake-up with yesterday: within 30 min = 100 % for that side,
each extra half hour removes 20 points (floor 0), then the two sides are averaged.
A night not saved counts as 0 h in the weekly average and as an off-track night with 0 % regularity.
Points are frozen when a night is saved: changing the bounds does not recompute the past.

## Online: accounts, friends and weekly ladder (Supabase)

The app talks to a Supabase project (URL and publishable key in `src/config.ts`, both public;
override with `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`, or set `VITE_SUPABASE_URL=` to run offline with data in the browser).

- **Database**: `supabase/schema.sql`, re-run automatically on Supabase by GitHub Actions on every push to main, before the Pages deploy (secret `SUPABASE_DB_URL`, see `docs/supabase-automatique.md`; safe to run again).
  Tables `profiles`, `nights`, `naps`, `friendships`, `groups`, `group_members`, all behind row-level security: each person reads only their own rows.
  When the file changes (new rules, new tables), paste it again before merging the PR that changes it.
- **Anti-cheat**: the app never writes points. It sends the times to `save_night` / `save_nap`, and Postgres computes the pdv
  with the same rules as `src/domain/scoring.ts`. Only today's night can be saved (± 1 day for time zones), once.
  `src/domain/serverScoring.test.ts` runs the SQL in PGlite and checks it gives exactly the same results as the TypeScript on random months of nights.
- **Sign-in**: e-mail with a one-time code (works inside the installed app on iPhone) or a link.
- **Groups**: anyone can create a group (`create_group`); its link `…/?invite=CODE` lets a friend join once signed in (`join_group`).
  Only the creator can rename or delete it. An old personal invite link joins the inviter's oldest group.
  Tables are reached only through these functions, which check membership.
- **Ladder**: `my_groups(monday)` gives each group with your rank in pdv; `group_ladder(group, monday)` gives names and totals.
- **Friend profile**: tapping a friend in a ladder opens their pseudo and this week's chart. `friend_week(friend, monday)` returns their name, bounds, nights and naps of that week,
  only if you share a group with them (the tables stay readable by their owner only).
  `src/domain/serverGroups.test.ts` checks them in PGlite.
- **Reminders** (06/12): Web Push notifications 20 min before the start of the sleep window, and « Bien dormi ? » at its end when the night
  isn't saved yet (it opens the night entry, `?nuit=1`). Switches per phone (Profil › Paramètres), or the one-time offer on the home screen;
  on iPhone only from the home-screen app, iOS 16.4+.
  The phone's subscription and time zone go to `save_push` (table `push_subscriptions`). Every minute, pg_cron calls the Edge Function
  `supabase/functions/rappel-coucher` (deployed with JWT verification off), which asks `rappels_a_envoyer()` who is due (at most once an evening or a morning,
  up to 15 min late) and sends the pushes. The VAPID keys are created by the function on its first run and kept in `app_private.push_keys`.
  « X a commenté ta nuit » (23/12): `comment_night` only saves the comment; within a minute the same function calls `notifs_a_envoyer()`, which returns the
  comments not announced yet, text included (so new texts need no redeploy), for the phones that want them. It tells the owner of the night and
  everyone who already commented it (27/12), never the author. It opens the discussion (`?fil=<day>`, plus `&de=<owner>` for a friend's night).
  `public/push-sw.js` (imported by the service worker) shows the notification. `src/domain/serverReminder.test.ts` checks the SQL in PGlite.

Code: `src/data/supabaseRepository.ts` (implements `Repository`, sends only what changed),
`src/data/social.ts` (groups, ladder), `src/hooks/useAccount.ts`, `src/components/SignIn.tsx`, `src/components/Groups.tsx`, `src/Root.tsx`.

## Next

- **Bedtime reminder**: Web Push sent by a scheduled server job; or move to Expo for native local notifications.
