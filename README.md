# Debate Tournament Manager (DTM)

Multi-stage debate tournament admin + public landscape smartboard. **HTML5 + CSS3 + vanilla JavaScript + Supabase** only — no framework, no bundler.

- Setup wizard (1–3 stages, automatic/manual, groups / points table / knockout with byes)
- Adjudicator & venue management with conflict prevention and fair auto-assignment
- Automatic round-robin / knockout scheduling, manual match builder with validation
- Round-by-round result entry with NEXT ROUND, live points table (Win 2 / Loss 0)
- Public smartboard (`display.html`) — 1/2/3 stages side by side, realtime
- **Branding & Theme** admin section — custom logo + colours/fonts/corners, applied everywhere
- Supabase schema, RLS and storage as separate SQL migrations

**Setup (Bangla): [docs/SETUP-BN.md](docs/SETUP-BN.md)**

Quick start: run `supabase/DTM-complete-migration.sql` in the Supabase SQL editor → put your project URL and **anon** key in `assets/js/config.js` (or Vercel env vars `SUPABASE_URL`, `SUPABASE_ANON_KEY`) → sign up (first account = admin) → deploy to Vercel.

Never use the `service_role` key in this project.

Tests: `npm test` (logic + theme), `python3 tests/e2e.py` (Playwright), `tests/sql_test.sql` (Postgres).
