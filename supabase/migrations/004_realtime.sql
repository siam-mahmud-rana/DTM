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
