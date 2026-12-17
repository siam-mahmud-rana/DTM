-- Sponsor logos and team owner names (public read, admin write via existing site_branding policies).
alter table public.site_branding
  add column if not exists sponsors jsonb not null default '[]'::jsonb,
  add column if not exists team_owners jsonb not null default '{}'::jsonb;
