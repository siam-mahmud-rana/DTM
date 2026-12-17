-- =====================================================================
-- DTM (Debate Tournament Manager) | 001_schema.sql
-- Tables, constraints, indexes and conflict-prevention triggers.
-- Run migrations 001 -> 005 in order in the Supabase SQL Editor. Safe to re-run.
-- =====================================================================

-- ---------- profiles (one row per auth user) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text check (full_name is null or char_length(full_name) <= 120),
  role        text not null default 'viewer' check (role in ('admin','viewer')),
  created_at  timestamptz not null default now()
);

-- ---------- tournaments ----------
create table if not exists public.tournaments (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 160),
  status        text not null default 'setup' check (status in ('setup','active','completed')),
  setup_step    text not null default 'stages' check (setup_step in ('stages','stage_config','adjudicators','venues','matches','done')),
  points_win    int  not null default 2 check (points_win  between 0 and 100),
  points_loss   int  not null default 0 check (points_loss between 0 and 100),
  is_public     boolean not null default true,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists tournaments_created_idx on public.tournaments(created_at desc);
create index if not exists tournaments_created_by_idx on public.tournaments(created_by);

-- ---------- stages (1-3 per tournament, each fully independent) ----------
create table if not exists public.stages (
  id                    uuid primary key default gen_random_uuid(),
  tournament_id         uuid not null references public.tournaments(id) on delete cascade,
  position              smallint not null check (position between 1 and 3),
  name                  text not null check (char_length(btrim(name)) between 1 and 120),
  team_count            int  not null default 0 check (team_count between 0 and 512),
  setup_mode            text check (setup_mode in ('automatic','manual')),
  format                text check (format in ('points_table','knockout')),
  group_count           int  check (group_count is null or group_count between 1 and 64),
  teams_per_group       int  check (teams_per_group is null or teams_per_group between 2 and 512),
  match_mode            text check (match_mode in ('automatic','manual')),
  adjudicators_per_match smallint not null default 1 check (adjudicators_per_match between 1 and 3),
  status                text not null default 'configuring' check (status in ('configuring','ready','scheduled','completed')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (tournament_id, position)
);
create index if not exists stages_tournament_idx on public.stages(tournament_id);

-- ---------- teams ----------
create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  stage_id    uuid not null references public.stages(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  seed        int,
  created_at  timestamptz not null default now()
);
create unique index if not exists teams_stage_name_uq on public.teams(stage_id, lower(name));

-- ---------- groups + group_teams ----------
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  stage_id    uuid not null references public.stages(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  position    int not null default 1,
  created_at  timestamptz not null default now()
);
create unique index if not exists groups_stage_name_uq on public.groups(stage_id, lower(name));
create index if not exists groups_stage_idx on public.groups(stage_id, position);

create table if not exists public.group_teams (
  group_id    uuid not null references public.groups(id) on delete cascade,
  team_id     uuid not null references public.teams(id) on delete cascade,
  position    int not null default 1,
  primary key (group_id, team_id),
  unique (team_id)                      -- a team belongs to exactly one group
);
create index if not exists group_teams_group_idx on public.group_teams(group_id, position);

-- ---------- adjudicators + venues (per stage, never shared) ----------
create table if not exists public.adjudicators (
  id           uuid primary key default gen_random_uuid(),
  stage_id     uuid not null references public.stages(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  institution  text check (institution is null or char_length(institution) <= 160),
  contact      text check (contact is null or char_length(contact) <= 200),
  created_at   timestamptz not null default now()
);
create index if not exists adjudicators_stage_idx on public.adjudicators(stage_id);

create table if not exists public.venues (
  id          uuid primary key default gen_random_uuid(),
  stage_id    uuid not null references public.stages(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  created_at  timestamptz not null default now()
);
create unique index if not exists venues_stage_name_uq on public.venues(stage_id, lower(name));

-- ---------- rounds ----------
create table if not exists public.rounds (
  id          uuid primary key default gen_random_uuid(),
  stage_id    uuid not null references public.stages(id) on delete cascade,
  round_no    int  not null check (round_no >= 1),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  status      text not null default 'pending' check (status in ('pending','active','completed')),
  created_at  timestamptz not null default now(),
  unique (stage_id, round_no)
);

-- ---------- matches ----------
-- "session" splits a round into time slots when a round has more matches than venues.
-- Matches with the same (round, session) are simultaneous.
create table if not exists public.matches (
  id             uuid primary key default gen_random_uuid(),
  stage_id       uuid not null references public.stages(id) on delete cascade,
  round_id       uuid not null references public.rounds(id) on delete cascade,
  group_id       uuid references public.groups(id) on delete set null,
  session        smallint not null default 1 check (session >= 1),
  match_no       int,
  team_a_id      uuid references public.teams(id) on delete cascade,   -- null = still to be decided (knockout)
  team_b_id      uuid references public.teams(id) on delete cascade,
  is_bye         boolean not null default false,
  venue_id       uuid references public.venues(id) on delete set null,
  bracket_pos    int,
  next_match_id  uuid references public.matches(id) on delete set null,
  next_slot      text check (next_slot in ('a','b')),
  status         text not null default 'scheduled' check (status in ('scheduled','completed')),
  created_at     timestamptz not null default now(),
  constraint matches_distinct_teams check (team_a_id is null or team_b_id is null or team_a_id <> team_b_id),
  constraint matches_bye_shape check (not is_bye or team_b_id is null)
);
create unique index if not exists matches_stage_no_uq on public.matches(stage_id, match_no) where match_no is not null;
-- one venue cannot host two simultaneous matches
create unique index if not exists matches_venue_slot_uq on public.matches(round_id, session, venue_id) where venue_id is not null;
create index if not exists matches_round_idx on public.matches(round_id, session);
create index if not exists matches_stage_idx on public.matches(stage_id);
create index if not exists matches_group_idx on public.matches(group_id);
create index if not exists matches_team_a_idx on public.matches(team_a_id);
create index if not exists matches_team_b_idx on public.matches(team_b_id);
create index if not exists matches_venue_idx on public.matches(venue_id);
create index if not exists matches_next_idx on public.matches(next_match_id);

-- ---------- match_results ----------
create table if not exists public.match_results (
  match_id        uuid primary key references public.matches(id) on delete cascade,
  winner_team_id  uuid not null references public.teams(id) on delete cascade,
  team_a_score    numeric(7,2) check (team_a_score is null or team_a_score >= 0),
  team_b_score    numeric(7,2) check (team_b_score is null or team_b_score >= 0),
  submitted_by    uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists match_results_winner_idx on public.match_results(winner_team_id);

-- ---------- match_adjudicators ----------
create table if not exists public.match_adjudicators (
  match_id        uuid not null references public.matches(id) on delete cascade,
  adjudicator_id  uuid not null references public.adjudicators(id) on delete cascade,
  primary key (match_id, adjudicator_id)
);
create index if not exists match_adjudicators_adj_idx on public.match_adjudicators(adjudicator_id);

-- ---------- site_branding (single row: custom logo + theme) ----------
create table if not exists public.site_branding (
  id              int primary key default 1 check (id = 1),
  brand_name      text check (brand_name is null or char_length(brand_name) <= 120),
  tagline         text check (tagline is null or char_length(tagline) <= 200),
  display_title   text check (display_title is null or char_length(display_title) <= 120),
  logo_url        text check (logo_url is null or logo_url ~* '^https?://'),
  logo_light_url  text check (logo_light_url is null or logo_light_url ~* '^https?://'),
  theme           jsonb not null default '{}'::jsonb,
  updated_by      uuid references public.profiles(id) on delete set null,
  updated_at      timestamptz not null default now()
);
insert into public.site_branding (id) values (1) on conflict (id) do nothing;

-- =====================================================================
-- Triggers
-- =====================================================================
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_tournaments_updated on public.tournaments;
create trigger trg_tournaments_updated before update on public.tournaments for each row execute function public.set_updated_at();
drop trigger if exists trg_stages_updated on public.stages;
create trigger trg_stages_updated before update on public.stages for each row execute function public.set_updated_at();
drop trigger if exists trg_results_updated on public.match_results;
create trigger trg_results_updated before update on public.match_results for each row execute function public.set_updated_at();
drop trigger if exists trg_branding_updated on public.site_branding;
create trigger trg_branding_updated before update on public.site_branding for each row execute function public.set_updated_at();

-- New auth user -> profile. The very first user becomes the admin.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
          case when exists (select 1 from public.profiles where role = 'admin') then 'viewer' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- A team never plays twice in a round; teams / venue / round must belong to the match's own stage.
create or replace function public.check_match_conflicts() returns trigger language plpgsql as $$
declare clash int;
begin
  if (select stage_id from public.rounds where id = new.round_id) is distinct from new.stage_id then
    raise exception 'The round belongs to a different stage' using errcode = '23514';
  end if;
  if new.team_a_id is not null and (select stage_id from public.teams where id = new.team_a_id) is distinct from new.stage_id then
    raise exception 'Team A belongs to a different stage' using errcode = '23514';
  end if;
  if new.team_b_id is not null and (select stage_id from public.teams where id = new.team_b_id) is distinct from new.stage_id then
    raise exception 'Team B belongs to a different stage' using errcode = '23514';
  end if;
  if new.venue_id is not null and (select stage_id from public.venues where id = new.venue_id) is distinct from new.stage_id then
    raise exception 'The venue belongs to a different stage' using errcode = '23514';
  end if;
  if new.team_a_id is not null or new.team_b_id is not null then
    select count(*) into clash from public.matches m
     where m.round_id = new.round_id and m.id <> new.id
       and ( (new.team_a_id is not null and (m.team_a_id = new.team_a_id or m.team_b_id = new.team_a_id))
          or (new.team_b_id is not null and (m.team_a_id = new.team_b_id or m.team_b_id = new.team_b_id)) );
    if clash > 0 then
      raise exception 'A team cannot play two matches in the same round' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_match_conflicts on public.matches;
create trigger trg_match_conflicts before insert or update of round_id, stage_id, team_a_id, team_b_id, venue_id on public.matches
  for each row execute function public.check_match_conflicts();

-- An adjudicator must belong to the match's stage and cannot judge two simultaneous matches.
create or replace function public.check_match_adjudicator() returns trigger language plpgsql as $$
declare m record; a_stage uuid; clash int;
begin
  select stage_id, round_id, session into m from public.matches where id = new.match_id;
  select stage_id into a_stage from public.adjudicators where id = new.adjudicator_id;
  if a_stage is distinct from m.stage_id then
    raise exception 'The adjudicator belongs to a different stage' using errcode = '23514';
  end if;
  select count(*) into clash from public.match_adjudicators ma join public.matches x on x.id = ma.match_id
   where ma.adjudicator_id = new.adjudicator_id and x.id <> new.match_id and x.round_id = m.round_id and x.session = m.session;
  if clash > 0 then
    raise exception 'The adjudicator is already assigned to a simultaneous match' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trg_match_adjudicator on public.match_adjudicators;
create trigger trg_match_adjudicator before insert or update on public.match_adjudicators
  for each row execute function public.check_match_adjudicator();

-- The winner must be one of the two teams in the match.
create or replace function public.check_match_result() returns trigger language plpgsql as $$
declare a uuid; b uuid;
begin
  select team_a_id, team_b_id into a, b from public.matches where id = new.match_id;
  if new.winner_team_id is distinct from a and new.winner_team_id is distinct from b then
    raise exception 'The winner must be one of the two debating teams' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trg_match_result on public.match_results;
create trigger trg_match_result before insert or update on public.match_results
  for each row execute function public.check_match_result();
-- =====================================================================
-- DTM | 002_rls.sql  |  Row Level Security
--   * admins (profiles.role = 'admin') can do everything
--   * the public (anon) can only READ published data needed by the smartboard
--     (tournaments, stages, teams, groups, rounds, matches, results)
--   * adjudicators, venues and match_adjudicators are admin-only
-- The service_role key is never used by the website.
-- =====================================================================

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
create or replace function public.stage_is_public(sid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.stages s join public.tournaments t on t.id = s.tournament_id where s.id = sid and t.is_public);
$$;
create or replace function public.group_is_public(gid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.groups g where g.id = gid and public.stage_is_public(g.stage_id));
$$;
create or replace function public.match_is_public(mid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.matches m where m.id = mid and public.stage_is_public(m.stage_id));
$$;
revoke all on function public.is_admin(), public.stage_is_public(uuid), public.group_is_public(uuid), public.match_is_public(uuid) from public;
grant execute on function public.is_admin(), public.stage_is_public(uuid), public.group_is_public(uuid), public.match_is_public(uuid) to anon, authenticated;

alter table public.profiles           enable row level security;
alter table public.tournaments        enable row level security;
alter table public.stages             enable row level security;
alter table public.teams              enable row level security;
alter table public.groups             enable row level security;
alter table public.group_teams        enable row level security;
alter table public.adjudicators       enable row level security;
alter table public.venues             enable row level security;
alter table public.rounds             enable row level security;
alter table public.matches            enable row level security;
alter table public.match_results      enable row level security;
alter table public.match_adjudicators enable row level security;
alter table public.site_branding      enable row level security;

-- profiles: read your own row; admins read and manage everyone
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- tournaments
drop policy if exists tournaments_public_read on public.tournaments;
create policy tournaments_public_read on public.tournaments for select to anon, authenticated using (is_public or public.is_admin());
drop policy if exists tournaments_admin_write on public.tournaments;
create policy tournaments_admin_write on public.tournaments for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- stage-scoped tables readable by the public when the tournament is public
do $$
declare t text;
begin
  foreach t in array array['stages','teams','groups','rounds','matches'] loop
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    if t = 'stages' then
      execute format('create policy %I on public.%I for select to anon, authenticated using (public.stage_is_public(id) or public.is_admin())', t || '_public_read', t);
    else
      execute format('create policy %I on public.%I for select to anon, authenticated using (public.stage_is_public(stage_id) or public.is_admin())', t || '_public_read', t);
    end if;
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin_write', t);
  end loop;
end $$;

drop policy if exists group_teams_public_read on public.group_teams;
create policy group_teams_public_read on public.group_teams for select to anon, authenticated using (public.group_is_public(group_id) or public.is_admin());
drop policy if exists group_teams_admin_write on public.group_teams;
create policy group_teams_admin_write on public.group_teams for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists match_results_public_read on public.match_results;
create policy match_results_public_read on public.match_results for select to anon, authenticated using (public.match_is_public(match_id) or public.is_admin());
drop policy if exists match_results_admin_write on public.match_results;
create policy match_results_admin_write on public.match_results for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- admin-only tables
drop policy if exists adjudicators_admin_all on public.adjudicators;
create policy adjudicators_admin_all on public.adjudicators for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists venues_admin_all on public.venues;
create policy venues_admin_all on public.venues for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists match_adjudicators_admin_all on public.match_adjudicators;
create policy match_adjudicators_admin_all on public.match_adjudicators for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- branding: public read (logo + theme are shown on every page), admin write
drop policy if exists branding_public_read on public.site_branding;
create policy branding_public_read on public.site_branding for select to anon, authenticated using (true);
drop policy if exists branding_admin_write on public.site_branding;
create policy branding_admin_write on public.site_branding for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- table privileges (RLS above decides which rows)
grant usage on schema public to anon, authenticated;
grant select on public.tournaments, public.stages, public.teams, public.groups, public.group_teams,
                public.rounds, public.matches, public.match_results, public.site_branding to anon;
grant select, insert, update, delete on public.tournaments, public.stages, public.teams, public.groups, public.group_teams,
                public.adjudicators, public.venues, public.rounds, public.matches, public.match_results,
                public.match_adjudicators, public.site_branding to authenticated;
grant select, update on public.profiles to authenticated;
-- =====================================================================
-- DTM | 003_storage.sql  |  public bucket for the custom logo
-- Only admins can upload / replace / delete; everyone can read.
-- Only PNG / JPEG / WebP up to 2 MB (SVG is blocked on purpose).
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "branding public read" on storage.objects;
create policy "branding public read" on storage.objects for select to anon, authenticated using (bucket_id = 'branding');
drop policy if exists "branding admin insert" on storage.objects;
create policy "branding admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'branding' and public.is_admin());
drop policy if exists "branding admin update" on storage.objects;
create policy "branding admin update" on storage.objects for update to authenticated using (bucket_id = 'branding' and public.is_admin()) with check (bucket_id = 'branding' and public.is_admin());
drop policy if exists "branding admin delete" on storage.objects;
create policy "branding admin delete" on storage.objects for delete to authenticated using (bucket_id = 'branding' and public.is_admin());
-- =====================================================================
-- DTM | 004_realtime.sql  |  live updates for the public smartboard
-- (The smartboard also refreshes itself every 20 seconds as a fallback.)
-- =====================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['matches','match_results','rounds','teams','groups','group_teams','stages','tournaments','site_branding'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;
-- =====================================================================
-- DTM | 005_first_admin.sql
-- The FIRST account that signs up is made an admin automatically (see handle_new_user in 001).
-- To promote another person (or fix the role of an existing account), run this with their e-mail:
-- =====================================================================
-- update public.profiles set role = 'admin' where email = 'name@example.com';

-- Optional: if accounts were created BEFORE running 001, create their profiles now
-- (the earliest account becomes admin):
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, split_part(u.email, '@', 1),
       case when row_number() over (order by u.created_at) = 1
             and not exists (select 1 from public.profiles where role = 'admin') then 'admin' else 'viewer' end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
-- Sponsor logos and team owner names (public read, admin write via existing site_branding policies).
alter table public.site_branding
  add column if not exists sponsors jsonb not null default '[]'::jsonb,
  add column if not exists team_owners jsonb not null default '{}'::jsonb;
