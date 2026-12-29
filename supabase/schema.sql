-- Slip : base de données Supabase (comptes, nuits, siestes, amis, groupes, classement).
-- À coller en entier dans Supabase > SQL Editor > New query, puis « Run ».
-- Le fichier peut être relancé sans risque : il ne supprime aucune donnée.
--
-- Principe anti-triche : l'app n'écrit jamais les points elle-même. Elle envoie
-- seulement les heures (« 23:00 », « 07:30 ») à save_night / save_nap, et c'est la base
-- qui calcule les pdv avec les mêmes règles que src/domain/scoring.ts
-- (le test src/domain/serverScoring.test.ts vérifie que les deux donnent le même résultat).
--
-- Un jour (« day ») est une date comptée en jours depuis le 01/01/1970, comme dans l'app.
-- Une nuit appartient au jour du réveil. Heures en minutes : voir src/domain/types.ts.

create schema if not exists app_private;

-- ─────────────────────────── Tables ───────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text check (char_length(btrim(name)) between 1 and 30),
  invite_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  bounds_start int not null default 1320 check (bounds_start between 0 and 1439),
  bounds_end int not null default 480 check (bounds_end between 0 and 1439),
  recap_seen int,
  created_at timestamptz not null default now()
);

create table if not exists public.nights (
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null,
  bed int not null,
  wake int not null,
  bounds_start int not null,
  bounds_end int not null,
  res jsonb not null,
  pts int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.naps (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null,
  start_min int not null,
  end_min int not null,
  res jsonb not null,
  pts int not null,
  created_at timestamptz not null default now()
);
create index if not exists naps_user_day on public.naps (user_id, day);

-- Deux lignes par amitié (a → b et b → a) pour des lectures simples.
create table if not exists public.friendships (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- Fenêtre et gel (Ewen, 29/12). window_since : dernier jour avant la fenêtre actuelle ; window_ask_from : pas de message
-- sur la fenêtre avant ce jour ; freeze_no : dernier jour sans nuit pour lequel le gel a été refusé. Lus par l'app seulement.
alter table public.profiles add column if not exists window_since int;
alter table public.profiles add column if not exists window_ask_from int;
alter table public.profiles add column if not exists freeze_no int;

-- Jours sans nuit gardés par un « Gel de série » : la jauge de régularité les saute. Écrits par freeze_day seulement.
create table if not exists public.frozen_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ─────────────────────────── Sécurité (RLS) ───────────────────────────
-- Chacun lit seulement ses propres lignes. Personne n'écrit directement dans
-- nights, naps ou friendships : tout passe par les fonctions plus bas.

alter table public.profiles enable row level security;
alter table public.nights enable row level security;
alter table public.naps enable row level security;
alter table public.friendships enable row level security;

drop policy if exists "profil : lecture du sien" on public.profiles;
create policy "profil : lecture du sien" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profil : modification du sien" on public.profiles;
create policy "profil : modification du sien" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "nuits : lecture des siennes" on public.nights;
create policy "nuits : lecture des siennes" on public.nights
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "siestes : lecture des siennes" on public.naps;
create policy "siestes : lecture des siennes" on public.naps
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "amis : lecture des siens" on public.friendships;
create policy "amis : lecture des siens" on public.friendships
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.frozen_days enable row level security;
drop policy if exists "jours gelés : lecture des siens" on public.frozen_days;
create policy "jours gelés : lecture des siens" on public.frozen_days
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.frozen_days from anon, authenticated;
grant select on public.frozen_days to authenticated;

revoke all on public.profiles, public.nights, public.naps, public.friendships from anon, authenticated;
grant select on public.profiles, public.nights, public.naps, public.friendships to authenticated;
-- Sur le profil, on ne peut changer que son pseudo, ses bornes, le récap vu et les messages sur la fenêtre et le gel
-- (pas son code d'invitation).
grant update (name, bounds_start, bounds_end, recap_seen, window_since, window_ask_from, freeze_no) on public.profiles to authenticated;

-- ─────────────────────────── Photo de profil (05/12) ───────────────────────────
-- Facultative. Le fichier va dans le bucket public « avatars » de Supabase Storage, à l'adresse
-- <id du compte>.jpg (256 × 256 px, JPEG, réduit par l'app). Le profil garde seulement photo_v,
-- un numéro de version (null = pas de photo) : l'app en déduit l'adresse, et le numéro change
-- à chaque nouvelle photo pour que les téléphones ne gardent pas l'ancienne en cache.
alter table public.profiles add column if not exists photo_v bigint check (photo_v > 0);
grant update (photo_v) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 512000, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 512000, allowed_mime_types = array['image/jpeg'];

-- Chacun dépose, remplace ou supprime seulement sa propre photo. La lecture se fait par l'adresse publique.
drop policy if exists "avatars : ajout de la sienne" on storage.objects;
create policy "avatars : ajout de la sienne" on storage.objects
  for insert to authenticated with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars : lecture de la sienne" on storage.objects;
create policy "avatars : lecture de la sienne" on storage.objects
  for select to authenticated using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars : remplacement de la sienne" on storage.objects;
create policy "avatars : remplacement de la sienne" on storage.objects
  for update to authenticated using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars : suppression de la sienne" on storage.objects;
create policy "avatars : suppression de la sienne" on storage.objects
  for delete to authenticated using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');

-- ─────────────────────────── Règles de points ───────────────────────────
-- Copie fidèle de src/domain/nights.ts et src/domain/scoring.ts.
-- Calculs en float8 et arrondi floor(x + 0,5), comme Math.round en JavaScript.

create or replace function app_private.js_round(x float8) returns float8
language sql immutable as $$ select floor(x + 0.5) $$;

create or replace function app_private.weekday_idx(d int) returns int
language sql immutable as $$ select (((d + 3) % 7) + 7) % 7 $$;

create or replace function app_private.monday_of(d int) returns int
language sql immutable as $$ select d - app_private.weekday_idx(d) $$;

-- Fenêtre sur la ligne de temps de la nuit. 22:00 → 08:00 = (1320, 1920, 600).
create or replace function app_private.window_of(b_start int, b_end int, out ws int, out we int, out len int)
language plpgsql immutable as $$
begin
  ws := case when b_start >= 720 then b_start else 1440 + b_start end;
  we := 1440 + b_end;
  if we <= ws then we := we + 1440; end if;
  len := we - ws;
end $$;

-- "22:05" → 1325, ou null si le texte n'est pas une heure.
create or replace function app_private.parse_hm(s text) returns int
language plpgsql immutable as $$
declare h int; m int;
begin
  if s !~ '^\d{1,2}:\d{2}$' then return null; end if;
  h := split_part(s, ':', 1)::int;
  m := split_part(s, ':', 2)::int;
  if h > 23 or m > 59 then return null; end if;
  return h * 60 + m;
end $$;

create or replace function app_private.round10(m int) returns int
language sql immutable as $$ select (app_private.js_round(m / 10.0::float8) * 10)::int $$;

-- Anciennes règles (régularité avec la veille), remplacées le 29/12.
drop function if exists app_private.regularity(int, int, int, int);
drop function if exists app_private.side_score(int);

-- Nuit régulière : au plus 10 % de la fenêtre après la borne du soir et avant celle du matin, arrondi à 10 min. Comme isRegular.
create or replace function app_private.is_regular(p_bed int, p_wake int, b_start int, b_end int) returns boolean
language plpgsql immutable as $$
declare win record; gap int;
begin
  select * into win from app_private.window_of(b_start, b_end);
  gap := app_private.js_round((win.len * 0.1::float8) / 10) * 10;
  return p_bed <= win.ws + gap and p_wake >= win.we - gap;
end $$;

-- Jauge de régularité (5 cases) juste avant la nuit du jour p_day : chaque jour sans nuit depuis la dernière coûte 3 cases,
-- sauf les jours gelés. Les nuits d'avant la jauge ne comptent pas : elle part de 0 pour tout le monde (E-153). Comme cellsBefore.
create or replace function app_private.cells_before(p_user uuid, p_day int, out cells int, out missed int)
language plpgsql stable as $$
declare n public.nights;
begin
  cells := 0; missed := 0;
  select * into n from public.nights where user_id = p_user and day between p_day - 6 and p_day - 1 order by day desc limit 1;
  if n.day is null then return; end if;
  missed := p_day - 1 - n.day
    - (select count(*)::int from public.frozen_days f where f.user_id = p_user and f.day > n.day and f.day < p_day);
  cells := least(5, coalesce((n.res->>'cells')::int, 0));
  cells := greatest(0, cells - 3 * missed);
end $$;

-- Nuits saisies le 29/12 avant que la jauge parte de 0 : leur jauge comptait les anciennes nuits. Les pdv ne changent pas.
update public.nights set res = res || jsonb_build_object('cells', (res->>'sim')::int, 'cellsLost', 0)
where created_at < '2026-12-29 03:00+00' and res ? 'cells' and (res->>'cells')::int > (res->>'sim')::int;

create or replace function app_private.full_night(p_user uuid, p_day int) returns boolean
language sql stable as $$
  select coalesce((select (res->>'winLen')::float8 >= 420 and (res->>'inWin')::float8 >= (res->>'winLen')::float8
                   from public.nights where user_id = p_user and day = p_day), false)
$$;

-- Semaine parfaite : les 7 nuits saisies, chacune avec 100 % de la fenêtre dormie.
create or replace function app_private.perfect_week(p_user uuid, p_monday int) returns boolean
language sql stable as $$
  select bool_and(app_private.full_night(p_user, d)) from generate_series(p_monday, p_monday + 6) d
$$;

-- Nuits de la semaine avec toute la fenêtre dormie.
create or replace function app_private.perfect_count(p_user uuid, p_monday int) returns int
language sql stable as $$
  select count(*)::int from generate_series(p_monday, p_monday + 6) d where app_private.full_night(p_user, d)
$$;

-- La semaine gagne le boost x2 (Ewen, 20/12 : « s'il fait N+1 nuit parfaite alors il a le boost x2 lundi pro ») :
-- au moins une nuit parfaite de plus que la semaine d'avant ; une semaine parfaite le gagne toujours. Comme boostEarned.
create or replace function app_private.boost_earned(p_user uuid, p_monday int) returns boolean
language sql stable as $$
  select app_private.perfect_week(p_user, p_monday)
    or app_private.perfect_count(p_user, p_monday) >= app_private.perfect_count(p_user, p_monday - 7) + 1
$$;

-- Après une semaine qui a gagné le boost : × 2 sur la nuit dimanche → lundi (saisie lundi matin)
-- et sur les siestes du lundi. p_kind est gardé pour la lisibilité : les deux tombent le lundi.
create or replace function app_private.boost_for(p_user uuid, p_day int, p_kind text) returns boolean
language sql stable as $$
  select case
    when app_private.weekday_idx(p_day) <> 0 then false
    else app_private.boost_earned(p_user, p_day - 7)
  end
$$;

-- Enregistre la nuit qui se termine le jour p_day et calcule ses points.
-- Aucune vérification de date ici (voir save_night) pour pouvoir la tester.
-- p_freeze : la personne accepte d'utiliser son « Gel de série » pour cette nuit.
drop function if exists app_private.add_night(uuid, int, text, text);
drop function if exists app_private.add_night(uuid, int, text, text, boolean);
-- p_bounds_* : la fenêtre d'origine d'une nuit corrigée (voir edit_night) ; sinon celle du profil.
create or replace function app_private.add_night(p_user uuid, p_day int, p_bed text, p_wake text, p_freeze boolean default false,
  p_bounds_start int default null, p_bounds_end int default null)
returns public.nights
language plpgsql as $$
declare
  prof public.profiles;
  b int; w int; bed int; wake int;
  win record;
  dur int; in_win int; outside int; ratio float8;
  is_first boolean; prev public.nights;
  regular boolean; prev_missing boolean := false; before record;
  kept int; from_cells int; cells int; pct int := 0; frozen boolean := false;
  perfect boolean; ratee boolean;
  pts_in float8; pts_out float8; sim_bonus int; perfect_bonus int; base float8;
  boost boolean; pts int;
  r_out public.nights;
begin
  -- Une seule écriture à la fois par personne.
  select * into prof from public.profiles where id = p_user for update;
  if not found then raise exception 'Profil introuvable.'; end if;
  if exists (select 1 from public.nights where user_id = p_user and day = p_day) then
    raise exception 'La nuit du jour est déjà saisie.';
  end if;
  prof.bounds_start := coalesce(p_bounds_start, prof.bounds_start);
  prof.bounds_end := coalesce(p_bounds_end, prof.bounds_end);

  b := app_private.parse_hm(p_bed);
  w := app_private.parse_hm(p_wake);
  if b is null or w is null then raise exception 'Heure invalide.'; end if;
  b := app_private.round10(b);
  w := app_private.round10(w);
  bed := case when b >= 720 then b else 1440 + b end;
  wake := 1440 + w;
  if wake - bed > 960 then raise exception 'Plus de 16h de sommeil : vérifie tes heures.'; end if;
  if wake - bed < 10 then raise exception 'Le lever doit venir après le coucher.'; end if;

  select * into win from app_private.window_of(prof.bounds_start, prof.bounds_end);
  dur := wake - bed;
  in_win := greatest(0, least(wake, win.we) - greatest(bed, win.ws));
  outside := dur - in_win;
  ratio := in_win::float8 / win.len;
  is_first := not exists (select 1 from public.nights where user_id = p_user and day < p_day);
  select * into prev from public.nights where user_id = p_user and day = p_day - 1;
  regular := app_private.is_regular(bed, wake, prof.bounds_start, prof.bounds_end);
  select * into before from app_private.cells_before(p_user, p_day);
  kept := case when before.missed = 1 then (app_private.cells_before(p_user, p_day - 1)).cells else before.cells end;
  if not is_first then
    prev_missing := prev.day is null
      and not exists (select 1 from public.frozen_days f where f.user_id = p_user and f.day = p_day - 1);
    -- Le gel ne sert qu'à une nuit loin de la fenêtre, avec 3 cases ou plus.
    frozen := p_freeze and kept >= 3 and not prev_missing and not regular and app_private.gel_in_reserve(p_user);
  end if;
  -- Nuit parfaite : toute la fenêtre dormie, 7 h au moins, sans condition de régularité (Ewen, 06/12 et 29/12).
  perfect := win.len >= 420 and in_win >= win.len;
  -- Nuit ratée : moins de 70 % de la fenêtre dormie (la régularité ne compte plus).
  ratee := ratio < 0.7;
  pts_in := (in_win::float8 / 60) * 10;
  pts_out := (outside::float8 / 60) * 5;
  perfect_bonus := case when perfect then app_private.js_round((pts_in + pts_out) * 0.1::float8) else 0 end;
  -- Une nuit régulière remplit une case ; une autre en vide 3, sauf avec un gel.
  from_cells := case when frozen then kept else before.cells end;
  cells := case when regular then least(5, from_cells + 1) when frozen then from_cells else greatest(0, from_cells - 3) end;
  -- +10 % puis 5 de plus par case ; jauge vide après une nuit pas régulière : 1re case sans bonus.
  if regular and not (from_cells = 0 and coalesce(prev.res ? 'cells', false)
      and not app_private.is_regular(prev.bed, prev.wake, prev.bounds_start, prev.bounds_end)) then
    pct := 5 + 5 * cells;
  end if;
  sim_bonus := app_private.js_round((pts_in + pts_out) * pct / 100);
  base := pts_in + pts_out + sim_bonus + perfect_bonus;
  boost := app_private.boost_for(p_user, p_day, 'night');
  pts := app_private.js_round(base * (case when boost then 2 else 1 end))::int;

  insert into public.nights (user_id, day, bed, wake, bounds_start, bounds_end, res, pts)
  values (p_user, p_day, bed, wake, prof.bounds_start, prof.bounds_end, jsonb_build_object(
    'dur', dur, 'inWin', in_win, 'outside', outside, 'ratio', ratio, 'winLen', win.len,
    'sim', case when regular then 1 else 0 end, 'isFirst', is_first, 'prevMissing', prev_missing, 'perfect', perfect, 'ratee', ratee,
    'ptsIn', pts_in, 'ptsOut', pts_out, 'simBonus', sim_bonus, 'perfectBonus', perfect_bonus,
    'cells', cells, 'cellsLost', greatest(0, kept - cells), 'gaugePct', pct,
    'base', base, 'buff', false, 'boost', boost, 'pts', pts
  ) || case when frozen then '{"freeze": "night"}'::jsonb else '{}'::jsonb end, pts)
  returning * into r_out;
  return r_out;
end $$;

-- Enregistre une sieste du jour p_day (2 par jour au plus) : +10 pdv/h, × 2 un lundi boost.
create or replace function app_private.add_nap(p_user uuid, p_day int, p_start text, p_end text)
returns public.naps
language plpgsql as $$
declare
  a int; e int; dur int; boost boolean; base float8; pts int;
  r_out public.naps;
begin
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'Profil introuvable.'; end if;
  a := app_private.parse_hm(p_start);
  e := app_private.parse_hm(p_end);
  if a is null or e is null then raise exception 'Heure invalide.'; end if;
  if (select count(*) from public.naps where user_id = p_user and day = p_day) >= 2 then
    raise exception 'Deux siestes par jour au plus.';
  end if;
  if e <= a then raise exception 'La fin doit venir après le début.'; end if;
  dur := e - a;
  boost := app_private.boost_for(p_user, p_day, 'nap');
  base := (dur::float8 / 60) * 10;
  pts := app_private.js_round(base * (case when boost then 2 else 1 end))::int;
  insert into public.naps (user_id, day, start_min, end_min, res, pts)
  values (p_user, p_day, a, e, jsonb_build_object('dur', dur, 'base', base, 'boost', boost, 'pts', pts), pts)
  returning * into r_out;
  return r_out;
end $$;

-- « Aujourd'hui » vu du serveur : on accepte la veille et le lendemain de la date UTC
-- pour couvrir tous les fuseaux horaires. Pas de saisie d'une nuit plus ancienne.
create or replace function app_private.check_today(p_day int) returns void
language plpgsql stable as $$
declare utc_day int := floor(extract(epoch from now()) / 86400)::int;
begin
  if p_day < utc_day - 1 or p_day > utc_day + 1 then
    raise exception 'On ne peut saisir que la nuit du jour.';
  end if;
end $$;

-- ─────────────────────────── Fonctions appelées par l'app ───────────────────────────

drop function if exists public.save_night(int, text, text);
create or replace function public.save_night(p_day int, p_bed text, p_wake text, p_freeze boolean default false)
returns public.nights
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  perform app_private.check_today(p_day);
  return app_private.add_night(auth.uid(), p_day, p_bed, p_wake, coalesce(p_freeze, false));
end $$;

-- Corrige la nuit du jour (Ewen, 29/12) : tout est recalculé comme si elle n'avait pas été saisie, avec sa fenêtre d'origine.
-- Un gel utilisé pour elle revient en réserve. Les vagues et les commentaires (rangés par personne et jour) restent.
create or replace function app_private.edit_night(p_user uuid, p_day int, p_bed text, p_wake text, p_freeze boolean default false)
returns public.nights
language plpgsql as $$
declare old public.nights; r_out public.nights;
begin
  perform 1 from public.profiles where id = p_user for update;
  select * into old from public.nights where user_id = p_user and day = p_day;
  if not found or exists (select 1 from public.nights where user_id = p_user and day > p_day) then
    raise exception 'Cette nuit ne peut plus être modifiée.';
  end if;
  delete from public.nights where user_id = p_user and day = p_day;
  perform app_private.add_night(p_user, p_day, p_bed, p_wake, p_freeze, old.bounds_start, old.bounds_end);
  update public.nights set created_at = old.created_at where user_id = p_user and day = p_day returning * into r_out;
  return r_out;
end $$;

create or replace function public.edit_night(p_day int, p_bed text, p_wake text, p_freeze boolean default false)
returns public.nights
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  perform app_private.check_today(p_day);
  return app_private.edit_night(auth.uid(), p_day, p_bed, p_wake, coalesce(p_freeze, false));
end $$;

-- Gèle la veille de p_day, sans nuit, avec le gel en réserve (Ewen, 29/12). Mêmes conditions que freezeYesterday.
create or replace function app_private.freeze_day(p_user uuid, p_day int) returns void
language plpgsql as $$
begin
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'Profil introuvable.'; end if;
  if exists (select 1 from public.nights where user_id = p_user and day in (p_day - 1, p_day))
    or (app_private.cells_before(p_user, p_day)).missed <> 1
    or (app_private.cells_before(p_user, p_day - 1)).cells < 3 then
    raise exception 'Hier ne peut plus être gelé.';
  end if;
  if not app_private.gel_in_reserve(p_user) then raise exception 'Tu n''as pas de gel en réserve.'; end if;
  insert into public.frozen_days (user_id, day) values (p_user, p_day - 1);
end $$;

create or replace function public.freeze_day(p_day int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  perform app_private.check_today(p_day);
  perform app_private.freeze_day(auth.uid(), p_day);
end $$;

create or replace function public.save_nap(p_day int, p_start text, p_end text)
returns public.naps
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  perform app_private.check_today(p_day);
  return app_private.add_nap(auth.uid(), p_day, p_start, p_end);
end $$;

-- Devient ami avec le propriétaire du code d'invitation. Renvoie son pseudo.
create or replace function public.accept_invite(p_code text)
returns text
language plpgsql security definer set search_path = '' as $$
declare other public.profiles;
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  select * into other from public.profiles where invite_code = btrim(p_code);
  if not found then raise exception 'Lien d''invitation inconnu.'; end if;
  if other.id = auth.uid() then raise exception 'C''est ton propre lien d''invitation.'; end if;
  insert into public.friendships (user_id, friend_id) values (auth.uid(), other.id), (other.id, auth.uid())
  on conflict do nothing;
  return coalesce(other.name, 'ton ami');
end $$;

create or replace function public.remove_friend(p_friend uuid)
returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
  where (user_id = auth.uid() and friend_id = p_friend) or (user_id = p_friend and friend_id = auth.uid());
$$;

-- Classement de la semaine qui commence le lundi p_monday : toi et tes amis.
-- Seuls le pseudo et le total de pdv des amis sont visibles, pas leurs nuits.
create or replace function public.weekly_ladder(p_monday int)
returns table (user_id uuid, name text, pts int, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with people as (
    select auth.uid() as id
    union
    select f.friend_id from public.friendships f where f.user_id = auth.uid()
  )
  select p.id, coalesce(pr.name, 'Sans pseudo'),
    (coalesce((select sum(n.pts) from public.nights n where n.user_id = p.id and n.day between p_monday and p_monday + 6), 0)
     + coalesce((select sum(z.pts) from public.naps z where z.user_id = p.id and z.day between p_monday and p_monday + 6), 0))::int,
    p.id = auth.uid()
  from people p join public.profiles pr on pr.id = p.id
  where auth.uid() is not null
  order by 3 desc, 2;
$$;

-- Un profil est créé pour chaque nouveau compte.
create or replace function app_private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- Comptes créés avant ce script : leur donner un profil aussi.
insert into public.profiles (id) select id from auth.users on conflict do nothing;

-- Bornes : 7 h de fenêtre au moins (Ewen, 29/12), 16 h au plus (même règle que l'app). Vérifié seulement quand elles changent,
-- pour ne pas bloquer un profil dont la fenêtre était déjà plus courte.
create or replace function app_private.check_bounds() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.bounds_start = old.bounds_start and new.bounds_end = old.bounds_end then return new; end if;
  if (app_private.window_of(new.bounds_start, new.bounds_end)).len < 420 then
    raise exception 'La fenêtre fait 7h au moins.';
  end if;
  if (app_private.window_of(new.bounds_start, new.bounds_end)).len > 960 then
    raise exception 'La fenêtre fait 16h au plus.';
  end if;
  return new;
end $$;
drop trigger if exists profiles_check_bounds on public.profiles;
create trigger profiles_check_bounds before insert or update on public.profiles
  for each row execute function app_private.check_bounds();

-- ─────────────────────────── Groupes d'amis ───────────────────────────
-- Un groupe a un nom, un créateur et un code d'invitation (lien ?invite=CODE).
-- Chaque groupe a son classement de la semaine. Seul le créateur peut le renommer, le supprimer ou en retirer un membre.
-- Personne ne lit ces tables directement : tout passe par les fonctions plus bas,
-- qui vérifient que tu es membre du groupe.

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  creator uuid references auth.users (id) on delete set null,
  code text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from anon, authenticated;

-- pdv d'une personne sur la semaine qui commence le lundi p_monday (nuits + siestes).
-- ─────────────────────────── Zone bonus (Ewen, 17/12) ───────────────────────────
-- Chaque dimanche à 20h (heure de Paris), le top 20 % de chaque groupe (arrondi au-dessus, donc au moins le 1er,
-- ex aequo compris) gagne des pdv bonus selon sa place : 1er 100, 2e 80, 3e 50, 4e 30 (pas au-delà de la 4e place).
-- Deux classements ont chacun leur zone (Ewen, 22/12) : points de vie, et heures de sommeil (siestes comprises).
-- Il faut un score au-dessus de 0 dans la semaine et au moins 2 membres dans le groupe. Une personne reçoit un seul
-- bonus par semaine, le meilleur de tous ses groupes et des deux classements (Ewen, 22/12 : « Seul le meilleur des deux »).
-- Le bonus s'ajoute au total de pdv (shop, pdv_balance), jamais aux pdv d'une semaine : il ne donne pas d'avance
-- dans le classement de la semaine d'après (Ewen, 28/12).
-- Même règle que zoneEnd / ZONE_PTS (src/domain/results.ts).
create table if not exists public.zone_bonuses (
  user_id uuid not null references auth.users (id) on delete cascade,
  week int not null,
  group_id uuid references public.groups (id) on delete set null,
  place int not null check (place between 1 and 4),
  pts int not null check (pts > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, week)
);
-- Semaines déjà versées : chaque semaine n'est versée qu'une fois.
create table if not exists app_private.zone_weeks (
  week int primary key,
  done_at timestamptz not null default now()
);
alter table public.zone_bonuses enable row level security;
drop policy if exists "zone bonus : lecture des siens" on public.zone_bonuses;
create policy "zone bonus : lecture des siens" on public.zone_bonuses
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.zone_bonuses from anon, authenticated;
grant select on public.zone_bonuses to authenticated;

-- pdv d'une personne sur la semaine qui commence le lundi p_monday (nuits + siestes, sans la zone bonus).
create or replace function app_private.week_pts(p_user uuid, p_monday int) returns int
language sql stable as $$
  select (coalesce((select sum(n.pts) from public.nights n where n.user_id = p_user and n.day between p_monday and p_monday + 6), 0)
        + coalesce((select sum(z.pts) from public.naps z where z.user_id = p_user and z.day between p_monday and p_monday + 6), 0))::int
$$;

-- Minutes dormies d'une personne sur la semaine qui commence le lundi p_monday (nuits + siestes). Même calcul que activity.ts.
create or replace function app_private.week_sleep(p_user uuid, p_monday int) returns int
language sql stable as $$
  select (coalesce((select sum((n.res->>'dur')::numeric) from public.nights n where n.user_id = p_user and n.day between p_monday and p_monday + 6), 0)
        + coalesce((select sum((z.res->>'dur')::numeric) from public.naps z where z.user_id = p_user and z.day between p_monday and p_monday + 6), 0))::int
$$;

-- Verse la zone bonus de la semaine qui commence le lundi p_monday, une seule fois. Rend le nombre de personnes payées.
create or replace function app_private.award_zone_bonus(p_monday int) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into app_private.zone_weeks (week) values (p_monday) on conflict do nothing;
  if not found then return 0; end if;
  insert into public.zone_bonuses (user_id, week, group_id, place, pts)
  select distinct on (r.user_id) r.user_id, p_monday, r.group_id, r.place, (array[100, 80, 50, 30])[r.place]
  from (
    select m.group_id, m.user_id, w.score,
      rank() over (partition by m.group_id, w.metric order by w.score desc)::int as place,
      count(*) over (partition by m.group_id, w.metric) as members
    from public.group_members m
    cross join lateral (values
      ('pts', app_private.week_pts(m.user_id, p_monday)),
      ('sleep', app_private.week_sleep(m.user_id, p_monday))) as w (metric, score)
  ) r
  where r.place <= least(4, ceil(r.members * 0.2)) and r.score > 0 and r.members >= 2
  order by r.user_id, r.place, r.group_id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Appelée chaque heure le dimanche et le lundi (pg_cron, plus bas) : verse la semaine en cours dès dimanche 20h
-- à Paris, et le lundi rattrape la semaine d'avant si l'appel du dimanche a manqué.
create or replace function app_private.award_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare
  loc timestamp := p_now at time zone 'Europe/Paris';
  d int := loc::date - date '1970-01-01';
  m int := app_private.monday_of(d);
begin
  if app_private.weekday_idx(d) = 6 and extract(hour from loc) >= 20 then
    return app_private.award_zone_bonus(m);
  elsif app_private.weekday_idx(d) = 0 then
    return app_private.award_zone_bonus(m - 7);
  end if;
  return 0;
end $$;

create or replace function app_private.is_member(p_group uuid, p_user uuid) returns boolean
language sql stable as $$
  select exists (select 1 from public.group_members where group_id = p_group and user_id = p_user)
$$;

create or replace function app_private.clean_group_name(p_name text) returns text
language plpgsql immutable as $$
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 30 then
    raise exception 'Le nom du groupe doit faire de 1 à 30 caractères.';
  end if;
  return btrim(p_name);
end $$;

-- Tes groupes, avec ton rang de la semaine (1, 2, 2, 4… : à égalité, même rang)
-- et les 4 premiers du classement (pseudo, photo) pour la pile d'avatars de la carte.
drop function if exists public.my_groups(int);
create or replace function public.my_groups(p_monday int)
returns table (id uuid, name text, code text, is_creator boolean, creator_name text, members int, my_rank int, top jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.* from public.groups g
    join public.group_members m on m.group_id = g.id and m.user_id = auth.uid()
  ),
  ranked as (
    select m.group_id, m.user_id,
      rank() over (partition by m.group_id order by app_private.week_pts(m.user_id, p_monday) desc) as r,
      count(*) over (partition by m.group_id) as n
    from public.group_members m where m.group_id in (select mine.id from mine)
  )
  select g.id, g.name, g.code, g.creator = auth.uid(), coalesce(c.name, 'un ancien membre'),
    rk.n::int, rk.r::int,
    (select coalesce(jsonb_agg(jsonb_build_object('user_id', t.user_id, 'name', t.name, 'photo_v', t.photo_v) order by t.pts desc, t.name), '[]'::jsonb)
     from (select m.user_id, coalesce(p.name, 'Sans pseudo') as name, p.photo_v, app_private.week_pts(m.user_id, p_monday) as pts
           from public.group_members m join public.profiles p on p.id = m.user_id
           where m.group_id = g.id order by 4 desc, 2 limit 4) t)
  from mine g
  join ranked rk on rk.group_id = g.id and rk.user_id = auth.uid()
  left join public.profiles c on c.id = g.creator
  order by g.created_at, g.id;
$$;

-- Ornement autour de l'avatar (Ewen, 17/12) : 'week' après au moins une semaine parfaite (7 nuits à 100 %
-- de la fenêtre, du lundi au dimanche), 'night' après au moins une nuit parfaite, sinon null.
-- Même règle que badgeOf (src/domain/badge.ts).
create or replace function app_private.badge_of(p_user uuid) returns text
language sql stable as $$
  select case
    when exists (select 1 from public.nights n
                 where n.user_id = p_user and (n.res->>'inWin')::float8 >= (n.res->>'winLen')::float8
                 group by app_private.monday_of(n.day) having count(*) = 7) then 'week'
    when exists (select 1 from public.nights n where n.user_id = p_user and (n.res->>'perfect')::boolean) then 'night'
  end
$$;

-- Classement d'un groupe pour la semaine qui commence le lundi p_monday.
-- Le pseudo, la photo, le total de pdv, les minutes dormies (siestes comprises), si la nuit du jour p_today est saisie (pastille verte) et l'ornement
-- de l'avatar ; les nuits d'un membre se lisent avec friend_week.
drop function if exists public.group_ladder(uuid, int);
-- Les colonnes badge (17/12) et sleep_min (22/12) changent le type de retour : il faut supprimer l'ancienne version avant de la recréer.
do $$ begin
  if exists (select 1 from pg_proc where oid = to_regprocedure('public.group_ladder(uuid, int, int)')
             and not 'sleep_min' = any(coalesce(proargnames, '{}'))) then
    drop function public.group_ladder(uuid, int, int);
  end if;
end $$;
create or replace function public.group_ladder(p_group uuid, p_monday int, p_today int)
returns table (user_id uuid, name text, pts int, is_me boolean, photo_v bigint, night_today boolean, badge text, sleep_min int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if not app_private.is_member(p_group, auth.uid()) then raise exception 'Tu ne fais pas partie de ce groupe.'; end if;
  return query
    select m.user_id, coalesce(p.name, 'Sans pseudo'), app_private.week_pts(m.user_id, p_monday), m.user_id = auth.uid(),
      p.photo_v, exists (select 1 from public.nights n where n.user_id = m.user_id and n.day = p_today),
      app_private.badge_of(m.user_id), app_private.week_sleep(m.user_id, p_monday)
    from public.group_members m join public.profiles p on p.id = m.user_id
    where m.group_id = p_group
    order by 3 desc, 2;
end $$;

-- Vrai si les deux personnes sont dans au moins un même groupe.
create or replace function app_private.share_group(a uuid, b uuid) returns boolean
language sql stable as $$
  select exists (
    select 1 from public.group_members x join public.group_members y on y.group_id = x.group_id
    where x.user_id = a and y.user_id = b)
$$;

-- Profil d'un ami : son pseudo, ses bornes, ses nuits et ses siestes de la semaine qui commence
-- le lundi p_monday (pour son graphique « Cette semaine »). Seulement pour quelqu'un qui partage
-- un groupe avec toi : les tables restent fermées (chacun ne lit que ses lignes), tout passe par ici.
create or replace function public.friend_week(p_friend uuid, p_monday int)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.profiles;
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if p_friend <> auth.uid() and not app_private.share_group(auth.uid(), p_friend) then
    raise exception 'Tu ne fais pas partie d''un groupe avec cette personne.';
  end if;
  select * into p from public.profiles where id = p_friend;
  if not found then raise exception 'Profil introuvable.'; end if;
  return jsonb_build_object(
    'name', coalesce(p.name, 'Sans pseudo'),
    'photo_v', p.photo_v,
    'bounds_start', p.bounds_start,
    'bounds_end', p.bounds_end,
    'badge', app_private.badge_of(p_friend),
    'nights', coalesce((
      select jsonb_agg(jsonb_build_object('day', n.day, 'bed', n.bed, 'wake', n.wake,
        'bounds_start', n.bounds_start, 'bounds_end', n.bounds_end, 'res', n.res) order by n.day)
      from public.nights n where n.user_id = p_friend and n.day between p_monday and p_monday + 6), '[]'::jsonb),
    'naps', coalesce((
      select jsonb_agg(jsonb_build_object('day', z.day, 'start_min', z.start_min, 'end_min', z.end_min, 'res', z.res) order by z.id)
      from public.naps z where z.user_id = p_friend and z.day between p_monday and p_monday + 6), '[]'::jsonb));
end $$;
drop function if exists app_private.bonus_in(uuid, int); -- le bonus ne compte plus dans une semaine (Ewen, 28/12)

create or replace function public.create_group(p_name text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  insert into public.groups (name, creator) values (app_private.clean_group_name(p_name), auth.uid()) returning id into g;
  insert into public.group_members (group_id, user_id) values (g, auth.uid());
  return g;
end $$;

-- Rejoint le groupe d'un lien d'invitation. Un ancien lien personnel (code du profil, avant les groupes)
-- fait rejoindre le premier groupe créé par cet ami, ou un groupe « Les amis de … » créé pour l'occasion.
create or replace function public.join_group(p_code text)
returns table (id uuid, name text)
language plpgsql security definer set search_path = '' as $$
declare g public.groups; other public.profiles;
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  select * into g from public.groups where code = btrim(p_code);
  if not found then
    select * into other from public.profiles where invite_code = btrim(p_code);
    if not found then raise exception 'Lien d''invitation inconnu.'; end if;
    if other.id = auth.uid() then raise exception 'C''est ton propre lien d''invitation.'; end if;
    select * into g from public.groups where creator = other.id order by created_at, groups.id limit 1;
    if not found then
      insert into public.groups (name, creator)
      values (left('Les amis de ' || coalesce(other.name, 'ton ami'), 30), other.id) returning * into g;
      insert into public.group_members (group_id, user_id) values (g.id, other.id);
    end if;
    insert into public.friendships (user_id, friend_id) values (auth.uid(), other.id), (other.id, auth.uid())
    on conflict do nothing;
  end if;
  insert into public.group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return query select g.id, g.name;
end $$;

create or replace function public.rename_group(p_group uuid, p_name text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  update public.groups set name = app_private.clean_group_name(p_name) where id = p_group and creator = auth.uid();
  if not found then raise exception 'Seul le créateur du groupe peut le renommer.'; end if;
end $$;

-- Le créateur retire un membre du groupe (Ewen, 14/12). Le membre ne voit plus le groupe ni son classement ;
-- ses nuits et ses pdv ne changent pas. Le créateur ne peut pas se retirer lui-même.
create or replace function public.remove_member(p_group uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if not exists (select 1 from public.groups where id = p_group and creator = auth.uid()) then
    raise exception 'Seul le créateur du groupe peut retirer un membre.';
  end if;
  if p_user = auth.uid() then raise exception 'Tu ne peux pas te retirer de ton propre groupe.'; end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  if not found then raise exception 'Cette personne ne fait pas partie du groupe.'; end if;
end $$;

-- Le groupe et son classement disparaissent pour tous. Les nuits et les pdv ne changent pas.
create or replace function public.delete_group(p_group uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  delete from public.groups where id = p_group and creator = auth.uid();
  if not found then raise exception 'Seul le créateur du groupe peut le supprimer.'; end if;
end $$;

-- Reprise des amitiés d'avant les groupes, une seule fois (tant qu'aucun groupe n'existe) :
-- pour chaque personne qui a des amis, par ordre d'inscription, un groupe « Les amis de … »
-- avec ses amis qui ne partagent encore aucun groupe avec elle.
do $$
declare u record; g uuid;
begin
  if exists (select 1 from public.groups) then return; end if;
  for u in
    select p.id, p.name from public.profiles p
    where exists (select 1 from public.friendships f where f.user_id = p.id)
    order by p.created_at, p.id
  loop
    if not exists (
      select 1 from public.friendships f
      where f.user_id = u.id and not exists (
        select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
        where a.user_id = u.id and b.user_id = f.friend_id)
    ) then continue; end if;
    insert into public.groups (name, creator) values (left('Les amis de ' || coalesce(u.name, 'ton ami'), 30), u.id)
    returning id into g;
    insert into public.group_members (group_id, user_id) values (g, u.id);
    insert into public.group_members (group_id, user_id)
    select g, f.friend_id from public.friendships f
    where f.user_id = u.id and not exists (
      select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
      where a.user_id = u.id and b.user_id = f.friend_id);
  end loop;
end $$;

-- ─────────────────────────── Droits ───────────────────────────

revoke all on schema app_private from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;
revoke all on function public.save_night(int, text, text, boolean), public.edit_night(int, text, text, boolean), public.freeze_day(int), public.save_nap(int, text, text),
  public.accept_invite(text), public.remove_friend(uuid), public.weekly_ladder(int),
  public.my_groups(int), public.group_ladder(uuid, int, int), public.friend_week(uuid, int), public.create_group(text), public.join_group(text),
  public.rename_group(uuid, text), public.delete_group(uuid), public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.save_night(int, text, text, boolean), public.edit_night(int, text, text, boolean), public.freeze_day(int), public.save_nap(int, text, text),
  public.accept_invite(text), public.remove_friend(uuid), public.weekly_ladder(int),
  public.my_groups(int), public.group_ladder(uuid, int, int), public.friend_week(uuid, int), public.create_group(text), public.join_group(text),
  public.rename_group(uuid, text), public.delete_group(uuid), public.remove_member(uuid, uuid) to authenticated;

-- ─────────────────────────── Rappels (06/12) ───────────────────────────
-- Deux notifications, sur chaque téléphone où tu les as activées (Profil › Paramètres) :
-- - le soir, 20 min avant le début de ta fenêtre de sommeil (bounds_start) ;
-- - le matin, à la fin de ta fenêtre (bounds_end), « Bien dormi ? », si ta nuit n'est pas encore saisie.
-- C'est du Web Push : le téléphone donne une « adresse d'abonnement » (endpoint + clés), qu'on garde ici
-- avec le fuseau horaire du téléphone. Chaque minute, pg_cron appelle la fonction Edge « rappel-coucher »
-- (supabase/functions), qui demande à rappels_a_envoyer() qui doit être prévenu maintenant, puis envoie.

create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  tz text not null,
  -- date (heure locale) du dernier rappel du soir envoyé : un seul par soir
  reminded_on date,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions add column if not exists evening boolean not null default true;
alter table public.push_subscriptions add column if not exists morning boolean not null default true;
-- une notification quand quelqu'un commente ta nuit, ou une nuit que tu as commentée (23/12, 27/12)
alter table public.push_subscriptions add column if not exists comments boolean not null default true;
-- date (heure locale) du dernier « Bien dormi ? » envoyé : un seul par matin
alter table public.push_subscriptions add column if not exists morning_on date;
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Les clés VAPID (la « signature » de Slip auprès d'Apple, Google et Mozilla). La fonction Edge
-- les crée elle-même au premier passage et les range ici : rien à copier à la main.
-- La clé privée ne sort jamais de la base, sauf vers la fonction Edge (clé secrète).
create table if not exists app_private.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

-- Minutes écoulées depuis l'heure p_at (minutes depuis minuit, peut être négative ou dépasser 24 h),
-- à l'heure locale p_local, entre 0 et 1439. Ex. p_at = 21:40, il est 21:43 → 3.
drop function if exists app_private.minutes_since_reminder(timestamp, int);
create or replace function app_private.minutes_since(p_local timestamp, p_at int) returns int
language sql immutable as $$
  select (((extract(hour from p_local) * 60 + extract(minute from p_local))::int - p_at + 2880) % 1440)::int
$$;

-- L'app enregistre (ou met à jour) l'abonnement de ce téléphone et ses choix (null = ne change pas).
drop function if exists public.save_push(text, text, text, text);
drop function if exists public.save_push(text, text, text, text, boolean, boolean);
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_tz text,
  p_evening boolean default null, p_morning boolean default null, p_comments boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d’abord.'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then p_tz := 'Europe/Paris'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, tz, evening, morning, comments)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_tz, coalesce(p_evening, true), coalesce(p_morning, true), coalesce(p_comments, true))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh,
    auth = excluded.auth, tz = excluded.tz,
    evening = coalesce(p_evening, push_subscriptions.evening), morning = coalesce(p_morning, push_subscriptions.morning),
    comments = coalesce(p_comments, push_subscriptions.comments);
end $$;

-- L'app désactive les rappels sur ce téléphone.
create or replace function public.drop_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- La clé publique VAPID, dont l'app a besoin pour s'abonner (null tant que la fonction Edge n'a pas tourné).
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select public_key from app_private.push_keys where id = 1
$$;

-- Fonction Edge seulement : les clés, ou les enregistre si c'est la première fois.
create or replace function public.push_keys(p_public_key text default null, p_private_jwk jsonb default null)
returns table (public_key text, private_jwk jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  if p_public_key is not null and p_private_jwk is not null then
    insert into app_private.push_keys (id, public_key, private_jwk) values (1, p_public_key, p_private_jwk)
    on conflict (id) do nothing;
  end if;
  return query select k.public_key, k.private_jwk from app_private.push_keys k where k.id = 1;
end $$;

-- Fonction Edge seulement : les rappels à envoyer maintenant (kind = 'soir' ou 'matin'), avec le pseudo.
-- Un rappel part entre son heure et 15 min après (au cas où l'appel aurait du retard), une seule fois
-- par soir ou par matin : la ligne est marquée tout de suite, pour qu'un second appel ne l'envoie pas deux fois.
-- Le matin, rien si la nuit du jour (jour du réveil) est déjà saisie.
drop function if exists public.rappels_a_envoyer(timestamptz);
create or replace function public.rappels_a_envoyer(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, kind text, bed int, wake int, name text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (
    select s.endpoint as e, p.bounds_start as b, p.bounds_end as w, p.name as n,
      ((p_now at time zone s.tz)
        - make_interval(mins => app_private.minutes_since(p_now at time zone s.tz, p.bounds_start - 20)))::date as d
    from public.push_subscriptions s join public.profiles p on p.id = s.user_id
    where s.evening and app_private.minutes_since(p_now at time zone s.tz, p.bounds_start - 20) < 15
    for update of s skip locked
  )
  update public.push_subscriptions s set reminded_on = due.d
  from due
  where s.endpoint = due.e and s.reminded_on is distinct from due.d
  returning s.endpoint, s.p256dh, s.auth, 'soir'::text, due.b, due.w, due.n;

  return query
  with due as (
    select s.endpoint as e, p.bounds_start as b, p.bounds_end as w, p.name as n,
      ((p_now at time zone s.tz)
        - make_interval(mins => app_private.minutes_since(p_now at time zone s.tz, p.bounds_end)))::date as d,
      s.user_id as u
    from public.push_subscriptions s join public.profiles p on p.id = s.user_id
    where s.morning and app_private.minutes_since(p_now at time zone s.tz, p.bounds_end) < 15
    for update of s skip locked
  )
  update public.push_subscriptions s set morning_on = due.d
  from due
  where s.endpoint = due.e and s.morning_on is distinct from due.d
    and not exists (select 1 from public.nights n where n.user_id = due.u and n.day = due.d - date '1970-01-01')
  returning s.endpoint, s.p256dh, s.auth, 'matin'::text, due.b, due.w, due.n;
end $$;

-- Fonction Edge seulement : oublie un abonnement que le téléphone a supprimé (réponse 404 ou 410).
create or replace function public.forget_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint
$$;

revoke all on function public.save_push(text, text, text, text, boolean, boolean, boolean), public.drop_push(text), public.push_public_key(),
  public.push_keys(text, jsonb), public.rappels_a_envoyer(timestamptz), public.forget_push(text) from public, anon, authenticated;
grant execute on function public.save_push(text, text, text, text, boolean, boolean, boolean), public.drop_push(text), public.push_public_key() to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.push_keys(text, jsonb), public.rappels_a_envoyer(timestamptz), public.forget_push(text) to service_role;
  end if;
end $$;
revoke all on function app_private.minutes_since(timestamp, int) from public, anon, authenticated;

-- Chaque minute, pg_cron appelle la fonction Edge (via pg_net). Rien ne se passe sur une base sans
-- pg_cron (les tests). La fonction doit être déployée sous le nom « rappel-coucher ».
-- Sur la base de test, deploy.yml remplace l'adresse et la clé ci-dessous par celles de slip-test.
-- L'appel porte la clé publishable (publique, la même que dans src/config.ts) : Supabase refuse
-- en 401 un appel sans clé (« Verify JWT » désactivé ou pas), et la clé anon « legacy » est refusée
-- (INVALID_API_KEY, constaté le 06/12).
do $$
declare
  url text := 'https://zozwyhjlatqhvpwjokpf.supabase.co/functions/v1/rappel-coucher';
  pub text := 'sb_publishable_rltVx3FdTC8Zmv428U_70A_NvlXQzsC';
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    return;
  end if;
  create extension if not exists pg_cron with schema pg_catalog;
  create extension if not exists pg_net with schema extensions;
  execute format($c$select cron.schedule('rappel-coucher', '* * * * *', %L)$c$,
    format($j$select net.http_post(url := %L, body := '{}'::jsonb, headers := %L::jsonb)$j$, url,
      jsonb_build_object('Content-Type', 'application/json', 'apikey', pub)::text));
end $$;

-- Zone bonus : chaque heure le dimanche et le lundi (UTC), award_due verse ce qui est dû (une fois par semaine).
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    return;
  end if;
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('zone-bonus', '5 * * * 0,1', 'select app_private.award_due()');
end $$;

-- ─────────────────────────── Shop de pdv (Ewen, 17/12) ───────────────────────────
-- Compteur de pdv en haut de l'accueil = tous les pdv gagnés (nuits, siestes, zone bonus) moins ceux échangés au shop.
-- « Bon pour un cookie » à 1000 pdv, puis 10 000 pdv les suivants (Ewen, 22/12) ; « Gel de série » à 50 pdv (Ewen, 28/12).
-- Mêmes articles et prix que SHOP_ITEMS (src/domain/shop.ts).
-- Échanger ne retire rien aux pdv de la semaine ni au classement : les achats ne sont lus que par le compteur.
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  price int not null check (price > 0),
  day int not null,
  created_at timestamptz not null default now()
);
create index if not exists purchases_user on public.purchases (user_id);
alter table public.purchases enable row level security;
drop policy if exists "achats : lecture des siens" on public.purchases;
create policy "achats : lecture des siens" on public.purchases
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;

-- Prix d'un article quand on en a déjà p_owned : le 1er cookie 1000 pdv, les suivants 10 000 (Ewen, 22/12).
drop function if exists app_private.shop_price(text);
create or replace function app_private.shop_price(p_item text, p_owned int) returns int
language sql immutable as $$
  select case p_item when 'cookie' then case when p_owned > 0 then 10000 else 1000 end when 'gel' then 50 end
$$;

-- Solde d'une personne : pdv gagnés depuis le début moins pdv échangés.
create or replace function app_private.pdv_balance(p_user uuid) returns int
language sql stable as $$
  select (coalesce((select sum(n.pts) from public.nights n where n.user_id = p_user), 0)
        + coalesce((select sum(z.pts) from public.naps z where z.user_id = p_user), 0)
        + coalesce((select sum(b.pts) from public.zone_bonuses b where b.user_id = p_user), 0)
        - coalesce((select sum(p.price) from public.purchases p where p.user_id = p_user), 0))::int
$$;

-- « Gel de série » : un seul en réserve (acheté, pas encore utilisé), et le suivant s'achète 7 jours après. Comme freezeInReserve et freezeWait.
create or replace function app_private.gel_in_reserve(p_user uuid) returns boolean
language sql stable as $$
  select (select count(*) from public.purchases where user_id = p_user and item = 'gel')
    > (select count(*) from public.nights where user_id = p_user and res ? 'freeze')
    + (select count(*) from public.frozen_days where user_id = p_user)
$$;
create or replace function app_private.gel_wait(p_user uuid, p_day int) returns int
language sql stable as $$
  select greatest(0, coalesce(max(u.d) + 7 - p_day, 0)) from (
    select day as d from public.nights where user_id = p_user and res ? 'freeze'
    union all select day + 1 from public.frozen_days where user_id = p_user) u
$$;

-- Échange des pdv contre un article. Le solde est vérifié ici : l'app ne peut pas dépenser des pdv qu'elle n'a pas.
create or replace function public.buy_item(p_item text, p_day int)
returns public.purchases
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  cost int;
  left_pts int;
  bought public.purchases;
begin
  if me is null then raise exception 'Connecte-toi d''abord.'; end if;
  perform app_private.check_today(p_day);
  -- Deux échanges en même temps ne dépensent pas deux fois les mêmes pdv.
  perform pg_advisory_xact_lock(hashtext('buy:' || me::text));
  cost := app_private.shop_price(p_item, (select count(*)::int from public.purchases p where p.user_id = me and p.item = p_item));
  if cost is null then raise exception 'Cet article n''existe plus.'; end if;
  if p_item = 'gel' and app_private.gel_in_reserve(me) then raise exception 'Tu as déjà un gel en réserve.'; end if;
  if p_item = 'gel' and app_private.gel_wait(me, p_day) > 0 then raise exception 'Un seul gel par semaine.'; end if;
  left_pts := app_private.pdv_balance(me);
  if left_pts < cost then raise exception 'Il te manque % pdv.', cost - left_pts; end if;
  insert into public.purchases (user_id, item, price, day) values (me, p_item, cost, p_day) returning * into bought;
  return bought;
end $$;

revoke all on function app_private.shop_price(text, int), app_private.pdv_balance(uuid) from public, anon, authenticated;
revoke all on function public.buy_item(text, int) from public, anon;
grant execute on function public.buy_item(text, int) to authenticated;

-- ─────────────────────────── Back office (Ewen, 20/12) ───────────────────────────
-- « un back office avec quelques stats sur l'app » + « voir quel profil est-ce que un joueur consulte ».
-- Page ?admin de l'app, lue seulement par les comptes de app_private.admins.

-- Qui regarde qui : une ligne à chaque fois qu'on ouvre l'accueil d'un ami (kind = 'home', depuis le classement)
-- ou son profil (kind = 'profile', en touchant son avatar). Personne ne lit cette table directement.
create table if not exists public.profile_views (
  id bigint generated always as identity primary key,
  viewer uuid not null references auth.users (id) on delete cascade,
  viewed uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('home', 'profile')),
  created_at timestamptz not null default now(),
  check (viewer <> viewed)
);
create index if not exists profile_views_at on public.profile_views (created_at);
alter table public.profile_views enable row level security;
revoke all on public.profile_views from anon, authenticated;

create or replace function public.log_profile_view(p_friend uuid, p_kind text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_friend = auth.uid() then return; end if;
  if p_kind not in ('home', 'profile') then raise exception 'Type de consultation inconnu.'; end if;
  if not app_private.share_group(auth.uid(), p_friend) then return; end if;
  insert into public.profile_views (viewer, viewed, kind) values (auth.uid(), p_friend, p_kind);
end $$;
revoke all on function public.log_profile_view(uuid, text) from public, anon;
grant execute on function public.log_profile_view(uuid, text) to authenticated;

-- Comptes qui voient le back office. Au premier passage du script, le tout premier compte créé (celui d'Ewen)
-- y est mis. Pour en ajouter un : insert into app_private.admins select id from auth.users where email = '…';
create table if not exists app_private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
insert into app_private.admins (user_id)
  select id from auth.users where not exists (select 1 from app_private.admins) order by created_at limit 1;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app_private.admins where user_id = auth.uid())
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Les stats du back office, pour le jour p_today (jour de l'app d'Ewen). « Joueur » = compte avec un pseudo.
create or replace function public.admin_stats(p_today int)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  last7 int := p_today - 6;
begin
  if not public.is_admin() then raise exception 'Réservé au back office.'; end if;
  return jsonb_build_object(
    'players', (select count(*) from public.profiles where name is not null),
    'new_7d', (select count(*) from public.profiles where name is not null and created_at >= now() - interval '7 days'),
    'active_today', (select count(distinct user_id) from public.nights where day = p_today),
    'active_7d', (select count(distinct user_id) from public.nights where day between last7 and p_today),
    -- Rétention : parmi ceux qui ont saisi au moins une nuit les 7 jours d'avant, combien en ont saisi une ces 7 jours.
    'prev_active', (select count(distinct user_id) from public.nights where day between p_today - 13 and p_today - 7),
    'kept', (select count(distinct a.user_id) from public.nights a
             where a.day between p_today - 13 and p_today - 7
               and exists (select 1 from public.nights b where b.user_id = a.user_id and b.day between last7 and p_today)),
    'nights_by_day', (select jsonb_agg(jsonb_build_object('day', d,
                        'n', (select count(*) from public.nights n where n.day = d)) order by d)
                      from generate_series(p_today - 13, p_today) d),
    'nights_7d', (select count(*) from public.nights where day between last7 and p_today),
    'avg_dur_7d', (select round(avg((res->>'dur')::numeric)) from public.nights where day between last7 and p_today),
    'perfect_7d', (select count(*) from public.nights where day between last7 and p_today and (res->>'perfect')::boolean),
    'ratee_7d', (select count(*) from public.nights where day between last7 and p_today and (res->>'ratee')::boolean),
    'naps_7d', (select count(*) from public.naps where day between last7 and p_today),
    'groups', (select count(*) from public.groups),
    'groups_2plus', (select count(*) from public.groups g where (select count(*) from public.group_members m where m.group_id = g.id) >= 2),
    'avg_group_size', (select round(avg(c), 1) from (select count(*) c from public.group_members group by group_id) s),
    'cookies', (select count(*) from public.purchases where item = 'cookie'),
    'views_7d', (select count(*) from public.profile_views where created_at >= now() - interval '7 days'),
    -- Qui regarde qui, jour par jour (heure de Paris) sur 90 jours (Ewen, 21/12 : « une historique plus grand … par jour
    -- de qui a vu qui ») : une ligne par jour et par paire, les jours les plus récents en haut.
    'views', coalesce((
      select jsonb_agg(jsonb_build_object('date', v.date, 'viewer', coalesce(a.name, 'Sans pseudo'), 'viewed', coalesce(b.name, 'Sans pseudo'),
               'n', v.n, 'homes', v.homes, 'profiles', v.profiles, 'last', v.last) order by v.date desc, v.last desc)
      from (select (created_at at time zone 'Europe/Paris')::date as date, viewer, viewed, count(*) n,
                   count(*) filter (where kind = 'home') homes, count(*) filter (where kind = 'profile') profiles, max(created_at) last
            from public.profile_views where created_at >= now() - interval '90 days'
            group by 1, viewer, viewed order by 1 desc, max(created_at) desc limit 1000) v
      join public.profiles a on a.id = v.viewer join public.profiles b on b.id = v.viewed), '[]'::jsonb),
    -- Les plus regardés sur 30 jours.
    'most_viewed', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(p.name, 'Sans pseudo'), 'n', t.n, 'viewers', t.viewers) order by t.n desc)
      from (select viewed, count(*) n, count(distinct viewer) viewers from public.profile_views
            where created_at >= now() - interval '30 days' group by viewed order by count(*) desc limit 5) t
      join public.profiles p on p.id = t.viewed), '[]'::jsonb));
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;

-- ─────────────────────────── Fil des nuits (22/12, maquette du prototype) ───────────────────────────
-- Chaque matin, les nuits de tes amis (les membres de tes groupes) et la tienne apparaissent dans le fil,
-- façon Strava : horaire de sommeil, durée et graphique de la semaine. On peut liker une nuit
-- (un like par personne) et écrire des commentaires. Une nuit est partagée d'office dès qu'elle est saisie.
-- Les tables restent fermées : tout passe par night_feed, cheer_night et comment_night, qui vérifient le groupe.
create table if not exists public.feed_cheers (
  owner uuid not null references auth.users (id) on delete cascade,
  day int not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, day, user_id)
);
create table if not exists public.feed_comments (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  day int not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists feed_comments_post on public.feed_comments (owner, day);
alter table public.feed_cheers enable row level security;
alter table public.feed_comments enable row level security;
revoke all on public.feed_cheers, public.feed_comments from anon, authenticated;

-- Peut voir la nuit de p_owner : soi-même ou quelqu'un d'un même groupe.
create or replace function app_private.can_see(p_owner uuid) returns boolean
language sql stable as $$
  select p_owner = auth.uid() or app_private.share_group(auth.uid(), p_owner)
$$;

-- Le fil : les nuits du jour p_today (ce matin) et de la veille (hier), les plus récentes d'abord.
-- Scroll infini (Ewen, 27/12) : avec p_before, les 2 jours d'avant qui ont une nuit (les jours vides sont sautés) ;
-- avec p_from en plus, tous les jours de p_from à p_before - 1 (relire une nuit déjà affichée).
-- Pour chaque nuit : l'auteur, ses bornes, la nuit, les nuits de sa semaine (pour le petit graphique),
-- le nombre de likes, si tu as liké, les 3 derniers à avoir liké, et les commentaires.
drop function if exists public.night_feed(int); -- l'ancienne, sans p_before
create or replace function public.night_feed(p_today int, p_before int default null, p_from int default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  return coalesce((
    with people as materialized (select pr.id from public.profiles pr where app_private.can_see(pr.id)),
    days as materialized (
      select distinct x.day from public.nights x
      where x.user_id in (select id from people)
        and case when p_before is null then x.day in (p_today, p_today - 1)
                 else x.day < p_before and x.day <= p_today and (p_from is null or x.day >= p_from) end
      order by x.day desc
      limit case when p_before is not null and p_from is null then 2 end
    )
    select jsonb_agg(post order by (post->>'day')::int desc, (post->>'wake')::int desc)
    from (
      select jsonb_build_object(
        'user_id', n.user_id, 'name', coalesce(p.name, 'Sans pseudo'), 'photo_v', p.photo_v, 'is_me', n.user_id = auth.uid(),
        'badge', app_private.badge_of(n.user_id),
        'bounds_start', p.bounds_start, 'bounds_end', p.bounds_end,
        'day', n.day, 'bed', n.bed, 'wake', n.wake, 'res', n.res,
        'week', coalesce((
          select jsonb_agg(jsonb_build_object('day', w.day, 'bed', w.bed, 'wake', w.wake, 'perfect', (w.res->>'perfect')::boolean) order by w.day)
          from public.nights w
          where w.user_id = n.user_id and w.day between app_private.monday_of(n.day) and least(p_today, app_private.monday_of(n.day) + 6)), '[]'::jsonb),
        'cheers', (select count(*) from public.feed_cheers c where c.owner = n.user_id and c.day = n.day),
        'cheered', exists (select 1 from public.feed_cheers c where c.owner = n.user_id and c.day = n.day and c.user_id = auth.uid()),
        'cheerers', coalesce((
          select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', x.name, 'photo_v', x.photo_v))
          from (select c.user_id, coalesce(cp.name, 'Sans pseudo') as name, cp.photo_v
                from public.feed_cheers c join public.profiles cp on cp.id = c.user_id
                where c.owner = n.user_id and c.day = n.day order by c.created_at desc limit 3) x), '[]'::jsonb),
        'comments', coalesce((
          select jsonb_agg(jsonb_build_object('id', m.id, 'user_id', m.user_id, 'name', coalesce(mp.name, 'Sans pseudo'),
                                              'photo_v', mp.photo_v, 'body', m.body, 'at', m.created_at) order by m.created_at, m.id)
          from public.feed_comments m join public.profiles mp on mp.id = m.user_id
          where m.owner = n.user_id and m.day = n.day), '[]'::jsonb)
      ) as post
      from public.nights n join public.profiles p on p.id = n.user_id
      where n.day in (select day from days) and n.user_id in (select id from people)
    ) posts
  ), '[]'::jsonb);
end $$;

-- Envoie (p_on vrai) ou retire ton like sur la nuit p_day de p_owner.
create or replace function public.cheer_night(p_owner uuid, p_day int, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if not app_private.can_see(p_owner) then raise exception 'Tu ne fais pas partie d''un groupe avec cette personne.'; end if;
  if not exists (select 1 from public.nights where user_id = p_owner and day = p_day) then raise exception 'Nuit introuvable.'; end if;
  if p_on then
    insert into public.feed_cheers (owner, day, user_id) values (p_owner, p_day, auth.uid()) on conflict do nothing;
  else
    delete from public.feed_cheers where owner = p_owner and day = p_day and user_id = auth.uid();
  end if;
end $$;

-- Ajoute un commentaire (1 à 300 caractères) sous la nuit p_day de p_owner.
create or replace function public.comment_night(p_owner uuid, p_day int, p_body text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if not app_private.can_see(p_owner) then raise exception 'Tu ne fais pas partie d''un groupe avec cette personne.'; end if;
  if not exists (select 1 from public.nights where user_id = p_owner and day = p_day) then raise exception 'Nuit introuvable.'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 300 then raise exception 'Le commentaire doit faire de 1 à 300 caractères.'; end if;
  insert into public.feed_comments (owner, day, user_id, body) values (p_owner, p_day, auth.uid(), btrim(p_body));
end $$;

-- ─────────────────────────── Messages de Slip dans le fil (Ewen, 28/12) ───────────────────────────
-- Les textes sont dans l'app (src/domain/news.ts) ; ici, seulement les likes et les commentaires, rangés par identifiant de message.
-- Comme pour une nuit, on ne voit que ceux des membres de ses groupes et les siens.
create table if not exists public.news_cheers (
  news text not null check (news ~ '^[a-z0-9-]{1,60}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (news, user_id)
);
create table if not exists public.news_comments (
  id bigint generated always as identity primary key,
  news text not null check (news ~ '^[a-z0-9-]{1,60}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists news_comments_news on public.news_comments (news);
alter table public.news_cheers enable row level security;
alter table public.news_comments enable row level security;
revoke all on public.news_cheers, public.news_comments from anon, authenticated;

create or replace function public.news_talk()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  return coalesce((
    with people as materialized (
      select pr.id, coalesce(pr.name, 'Sans pseudo') as name, pr.photo_v from public.profiles pr where app_private.can_see(pr.id)),
    likes as materialized (
      select c.news, c.created_at, p.* from public.news_cheers c join people p on p.id = c.user_id),
    words as materialized (
      select m.news, m.id as word, m.body, m.created_at, p.* from public.news_comments m join people p on p.id = m.user_id)
    select jsonb_agg(jsonb_build_object(
      'news', n.news,
      'cheers', (select count(*) from likes l where l.news = n.news),
      'cheered', exists (select 1 from likes l where l.news = n.news and l.id = auth.uid()),
      'cheerers', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', x.id, 'name', x.name, 'photo_v', x.photo_v) order by x.created_at desc)
        from (select l.* from likes l where l.news = n.news order by l.created_at desc limit 3) x), '[]'::jsonb),
      'comments', coalesce((
        select jsonb_agg(jsonb_build_object('id', w.word, 'user_id', w.id, 'name', w.name, 'photo_v', w.photo_v,
                                            'body', w.body, 'at', w.created_at) order by w.created_at, w.word)
        from words w where w.news = n.news), '[]'::jsonb)))
    from (select news from likes union select news from words) n
  ), '[]'::jsonb);
end $$;

create or replace function public.cheer_news(p_news text, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if p_on then
    insert into public.news_cheers (news, user_id) values (p_news, auth.uid()) on conflict do nothing;
  else
    delete from public.news_cheers where news = p_news and user_id = auth.uid();
  end if;
end $$;

create or replace function public.comment_news(p_news text, p_body text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord.'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 300 then raise exception 'Le commentaire doit faire de 1 à 300 caractères.'; end if;
  insert into public.news_comments (news, user_id, body) values (p_news, auth.uid(), btrim(p_body));
end $$;
revoke all on function public.news_talk(), public.cheer_news(text, boolean), public.comment_news(text, text) from public, anon;
grant execute on function public.news_talk(), public.cheer_news(text, boolean), public.comment_news(text, text) to authenticated;

-- Notifications des commentaires (Ewen, 23/12 : « Juste sur les commentaires », pas les vagues).
-- date d'envoi : un commentaire ne prévient qu'une fois
alter table public.feed_comments add column if not exists notified_at timestamptz;

-- Fonction Edge seulement : les commentaires pas encore annoncés, un par téléphone qui le veut. Sont prévenus :
-- la personne à qui est la nuit, et ceux qui l'ont déjà commentée (Ewen, 27/12), s'ils partagent toujours un groupe
-- avec elle. Jamais l'auteur du commentaire. Un commentaire de plus d'une heure n'est plus annoncé.
-- Le texte est écrit ici, pas dans la fonction Edge : le changer ne demande pas de la redéployer.
create or replace function public.notifs_a_envoyer(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, title text, body text, path text, tag text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with fresh as (
    update public.feed_comments c set notified_at = p_now
    where c.notified_at is null and c.created_at > p_now - interval '1 hour'
    returning c.id, c.owner, c.day, c.user_id, c.body
  ), dest as (
    select f.id, f.owner as u from fresh f
    union -- sans doublon : une seule notification par personne et par commentaire
    select f.id, c.user_id from fresh f
      join public.feed_comments c on c.owner = f.owner and c.day = f.day and c.id < f.id
    where c.user_id <> f.owner and app_private.share_group(c.user_id, f.owner)
  )
  select s.endpoint, s.p256dh, s.auth,
    coalesce(nullif(btrim(p.name), ''), 'Quelqu’un') || case
      when d.u = f.owner then ' a commenté ta nuit'
      when f.user_id = f.owner then ' a répondu sous sa nuit'
      else ' a aussi commenté la nuit de ' || coalesce(nullif(btrim(o.name), ''), 'ton ami') end,
    f.body, '?fil=' || f.day || case when d.u = f.owner then '' else '&de=' || f.owner end, 'commentaire-' || f.id
  from fresh f
    join dest d on d.id = f.id and d.u <> f.user_id
    join public.profiles p on p.id = f.user_id
    join public.profiles o on o.id = f.owner
    join public.push_subscriptions s on s.user_id = d.u and s.comments
  order by f.id, s.endpoint;
end $$;
revoke all on function public.notifs_a_envoyer(timestamptz) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.notifs_a_envoyer(timestamptz) to service_role;
  end if;
end $$;

revoke all on function app_private.can_see(uuid) from public, anon, authenticated;
revoke all on function public.night_feed(int, int, int), public.cheer_night(uuid, int, boolean), public.comment_night(uuid, int, text) from public, anon;
grant execute on function public.night_feed(int, int, int), public.cheer_night(uuid, int, boolean), public.comment_night(uuid, int, text) to authenticated;
