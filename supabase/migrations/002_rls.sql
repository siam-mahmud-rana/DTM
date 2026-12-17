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
