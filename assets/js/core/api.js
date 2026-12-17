/* DTM data layer: every Supabase call lives here. Permissions are enforced by Row Level Security in the database;
   this code only talks to the public (anon/publishable) API. */
(function (root) {
  "use strict";
  const DTM = root.DTM = root.DTM || {};
  const L = root.DTMLogic;
  const sb = () => { if (!DTM.sb) throw new Error("Supabase is not configured."); return DTM.sb; };
  const T = name => sb().from(name);

  function friendly(e) {
    if (!e) return new Error("Unknown error");
    const code = e.code, m = String(e.message || e);
    if (code === "42501" || /row-level security|permission denied/i.test(m)) return new Error("আপনার এই কাজের অনুমতি নেই / You do not have permission to do that.");
    if (code === "23505") return new Error(/venue/i.test(m) ? "That venue is already used by another match at the same time." : "That name or value is already used. / ইতিমধ্যে ব্যবহৃত হয়েছে।");
    if (code === "23514") return new Error(m);
    if (code === "23503") return new Error("This record is still used by other data.");
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return new Error("সার্ভারে সংযোগ হয়নি / Cannot reach the server. Check your internet.");
    return new Error(m);
  }
  async function run(p) { const r = await p; if (r.error) throw friendly(r.error); return r.data; }
  const batch = async (table, rows, size) => { for (const part of L.chunk(rows, size || 400)) if (part.length) await run(T(table).insert(part)); };

  /* ------------------------------------------------------------ auth */
  const auth = {
    async session() { const { data } = await sb().auth.getSession(); return data && data.session; },
    async signIn(email, password) { const { data, error } = await sb().auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); return data; },
    async signUp(email, password, fullName) { const { data, error } = await sb().auth.signUp({ email, password, options: { data: { full_name: fullName || "" } } }); if (error) throw new Error(error.message); return data; },
    async signOut() { await sb().auth.signOut(); },
    async profile() { const s = await auth.session(); if (!s) return null; const { data } = await T("profiles").select("*").eq("id", s.user.id).maybeSingle(); return data ? Object.assign({ email: s.user.email }, data) : { id: s.user.id, email: s.user.email, role: "viewer" }; }
  };

  /* ------------------------------------------------------------ tournaments */
  async function listTournaments() { return run(T("tournaments").select("*").order("created_at", { ascending: false })); }
  async function createTournament(name) { const s = await auth.session(); const rows = await run(T("tournaments").insert({ name: L.clean(name), created_by: s ? s.user.id : null }).select()); return rows[0]; }
  const updateTournament = (id, patch) => run(T("tournaments").update(patch).eq("id", id));
  const deleteTournament = id => run(T("tournaments").delete().eq("id", id));

  /** Create/rename the stages (position 1..n). Extra stages are removed. */
  async function saveStages(tid, names) {
    const have = await run(T("stages").select("*").eq("tournament_id", tid).order("position", { ascending: true }));
    for (let i = 0; i < names.length; i++) {
      const ex = have.find(s => s.position === i + 1);
      if (ex) { if (ex.name !== names[i]) await run(T("stages").update({ name: names[i] }).eq("id", ex.id)); }
      else await run(T("stages").insert({ tournament_id: tid, position: i + 1, name: names[i] }));
    }
    for (const s of have.filter(s => s.position > names.length)) await run(T("stages").delete().eq("id", s.id));
  }
  const updateStage = (id, patch) => run(T("stages").update(patch).eq("id", id));

  /** Everything for a tournament in one object. publicOnly skips admin-only tables (adjudicators, venues, match_adjudicators). */
  async function load(tid, opts) {
    const pub = !!(opts && opts.publicOnly);
    const tr = await run(T("tournaments").select("*").eq("id", tid).maybeSingle()); if (!tr) return null;
    const stages = await run(T("stages").select("*").eq("tournament_id", tid).order("position", { ascending: true }));
    const sid = stages.map(s => s.id), none = !sid.length;
    const [teams, groupsRaw, rounds, matchesRaw, adjs, venues] = none ? [[], [], [], [], [], []] : await Promise.all([
      run(T("teams").select("*").in("stage_id", sid).order("seed", { ascending: true })),
      run(T("groups").select("*, group_teams(team_id, position)").in("stage_id", sid).order("position", { ascending: true })),
      run(T("rounds").select("*").in("stage_id", sid).order("round_no", { ascending: true })),
      run(T("matches").select(pub ? "*, match_results(*)" : "*, match_results(*), match_adjudicators(adjudicator_id)").in("stage_id", sid).order("match_no", { ascending: true })),
      pub ? [] : run(T("adjudicators").select("*").in("stage_id", sid).order("created_at", { ascending: true })),
      pub ? [] : run(T("venues").select("*").in("stage_id", sid).order("created_at", { ascending: true }))
    ]);
    const one = x => (Array.isArray(x) ? x[0] : x) || null;
    const groups = groupsRaw.map(g => ({ id: g.id, stage_id: g.stage_id, name: g.name, position: g.position, teamIds: (g.group_teams || []).slice().sort((a, b) => a.position - b.position).map(x => x.team_id) }));
    const results = new Map(); const matches = matchesRaw.map(m => { const r = one(m.match_results); if (r) results.set(m.id, r); const c = Object.assign({}, m); delete c.match_results; delete c.match_adjudicators; c.adjudicator_ids = (m.match_adjudicators || []).map(x => x.adjudicator_id); c.result = r; return c; });
    const roundNo = new Map(rounds.map(r => [r.id, r.round_no])); matches.forEach(m => { m.round_no = roundNo.get(m.round_id); });
    return { tournament: tr, stages, teams, groups, rounds, matches, results, adjudicators: adjs, venues };
  }

  /* ------------------------------------------------------------ stage configuration (teams + groups) */
  /** cfg = {team_count, setup_mode, format, group_count, teams_per_group, groups:[{name, teams:[names]}]}.
      Replaces teams/groups/schedule of the stage. Knockout stores teams in seed order without groups. */
  async function configureStage(stageId, cfg) {
    const errs = L.validateStageTeams({ teamCount: cfg.team_count, format: cfg.format, groups: cfg.groups }); if (errs.length) throw new Error(errs[0]);
    await run(T("rounds").delete().eq("stage_id", stageId));
    await run(T("groups").delete().eq("stage_id", stageId));
    await run(T("teams").delete().eq("stage_id", stageId));
    const teams = [], groups = [], gt = []; let seed = 0;
    cfg.groups.forEach((g, gi) => {
      const gid = L.uuid(); if (cfg.format === "points_table") groups.push({ id: gid, stage_id: stageId, name: L.clean(g.name), position: gi + 1 });
      g.teams.forEach((name, ti) => { const id = L.uuid(); teams.push({ id, stage_id: stageId, name: L.clean(name), seed: ++seed }); if (cfg.format === "points_table") gt.push({ group_id: gid, team_id: id, position: ti + 1 }); });
    });
    await batch("teams", teams); if (groups.length) { await batch("groups", groups); await batch("group_teams", gt); }
    await run(T("stages").update({ team_count: teams.length, setup_mode: cfg.setup_mode, format: cfg.format, group_count: cfg.format === "points_table" ? groups.length : null,
      teams_per_group: cfg.format === "points_table" ? (cfg.teams_per_group || null) : null, match_mode: null, status: "ready" }).eq("id", stageId));
  }
  const renameTeam = (id, name) => run(T("teams").update({ name: L.clean(name) }).eq("id", id));
  const renameGroup = (id, name) => run(T("groups").update({ name: L.clean(name) }).eq("id", id));
  /** Move a team to another group (only allowed before matches exist). */
  async function moveTeam(teamId, toGroupId, position) { await run(T("group_teams").delete().eq("team_id", teamId)); await run(T("group_teams").insert({ group_id: toGroupId, team_id: teamId, position: position || 99 })); }

  /* ------------------------------------------------------------ adjudicators + venues */
  async function syncList(table, stageId, rows, fields) {
    const have = await run(T(table).select("*").eq("stage_id", stageId));
    const keep = new Set(rows.filter(r => r.id).map(r => r.id));
    for (const h of have.filter(h => !keep.has(h.id))) await run(T(table).delete().eq("id", h.id));
    for (const r of rows) {
      const body = {}; fields.forEach(f => { body[f] = r[f] === "" || r[f] === undefined ? (f === "name" ? "" : null) : L.clean(r[f]); });
      if (r.id) await run(T(table).update(body).eq("id", r.id)); else await run(T(table).insert(Object.assign({ stage_id: stageId }, body)));
    }
  }
  const saveAdjudicators = (stageId, rows) => syncList("adjudicators", stageId, rows, ["name", "institution", "contact"]);
  const saveVenues = (stageId, rows) => syncList("venues", stageId, rows, ["name"]);
  const addAdjudicator = async (stageId, r) => (await run(T("adjudicators").insert({ stage_id: stageId, name: L.clean(r.name), institution: L.clean(r.institution) || null, contact: L.clean(r.contact) || null }).select()))[0];
  const updateAdjudicator = (id, r) => run(T("adjudicators").update({ name: L.clean(r.name), institution: L.clean(r.institution) || null, contact: L.clean(r.contact) || null }).eq("id", id));
  const deleteAdjudicator = id => run(T("adjudicators").delete().eq("id", id));
  const addVenue = async (stageId, name) => (await run(T("venues").insert({ stage_id: stageId, name: L.clean(name) }).select()))[0];
  const updateVenue = (id, name) => run(T("venues").update({ name: L.clean(name) }).eq("id", id));
  const deleteVenue = id => run(T("venues").delete().eq("id", id));

  /* ------------------------------------------------------------ schedule */
  async function clearSchedule(stageId) { await run(T("rounds").delete().eq("stage_id", stageId)); }

  /** Automatic generation: replaces the whole schedule of the stage. Returns {rounds, matches, warnings}. */
  async function generateSchedule(stageId) {
    const d = await load((await run(T("stages").select("tournament_id").eq("id", stageId).maybeSingle())).tournament_id);
    const stage = d.stages.find(s => s.id === stageId); if (!stage || !stage.format) throw new Error("Configure the stage teams first.");
    const venues = d.venues.filter(v => v.stage_id === stageId), adjs = d.adjudicators.filter(a => a.stage_id === stageId), teams = d.teams.filter(t => t.stage_id === stageId);
    if (!venues.length) throw new Error("কমপক্ষে একটি Venue যোগ করুন / Add at least one venue first.");
    let plan;
    if (stage.format === "knockout") plan = L.planKnockout(teams.slice().sort((a, b) => a.seed - b.seed).map(t => t.id), venues.length);
    else plan = L.planLeague(d.groups.filter(g => g.stage_id === stageId).map(g => ({ id: g.id, teamIds: g.teamIds })), venues.length);
    const { warnings } = L.assignResources(plan, { venueIds: venues.map(v => v.id), adjudicatorIds: adjs.map(a => a.id), perMatch: stage.adjudicators_per_match });
    await run(T("rounds").delete().eq("stage_id", stageId));
    const roundMap = new Map(); plan.forEach(m => { if (!roundMap.has(m.round_no)) roundMap.set(m.round_no, { id: L.uuid(), stage_id: stageId, round_no: m.round_no, name: m.round_name, status: m.round_no === 1 ? "active" : "pending" }); });
    await batch("rounds", [...roundMap.values()]);
    const rows = plan.map(m => ({ id: m.key, stage_id: stageId, round_id: roundMap.get(m.round_no).id, group_id: m.group_id, session: m.session, match_no: m.match_no, team_a_id: m.team_a_id, team_b_id: m.team_b_id,
      is_bye: m.is_bye, venue_id: m.venue_id || null, bracket_pos: m.bracket_pos, next_match_id: m.next_key, next_slot: m.next_slot, status: m.is_bye ? "completed" : "scheduled" }));
    await batch("matches", rows);
    await batch("match_adjudicators", plan.flatMap(m => (m.adjudicator_ids || []).map(a => ({ match_id: m.key, adjudicator_id: a }))));
    await run(T("stages").update({ match_mode: "automatic", status: "scheduled" }).eq("id", stageId));
    return { rounds: roundMap.size, matches: plan.filter(m => !m.is_bye).length, warnings };
  }
  /** Manual mode: empty schedule, matches are added one by one. */
  async function startManual(stageId) { await clearSchedule(stageId); await run(T("stages").update({ match_mode: "manual", status: "ready" }).eq("id", stageId)); }

  /** Re-balance venues + adjudicators over the EXISTING matches of a stage (teams and rounds stay). */
  async function autoAssign(stageId) {
    const d = await load((await run(T("stages").select("tournament_id").eq("id", stageId).maybeSingle())).tournament_id);
    const stage = d.stages.find(s => s.id === stageId); const venues = d.venues.filter(v => v.stage_id === stageId), adjs = d.adjudicators.filter(a => a.stage_id === stageId);
    if (!venues.length) throw new Error("Add at least one venue first.");
    const ms = d.matches.filter(m => m.stage_id === stageId);
    const plan = ms.map(m => ({ key: m.id, round_no: m.round_no, session: m.session, match_no: m.match_no, is_bye: m.is_bye }));
    const { warnings } = L.assignResources(plan, { venueIds: venues.map(v => v.id), adjudicatorIds: adjs.map(a => a.id), perMatch: stage.adjudicators_per_match });
    const ids = ms.map(m => m.id);
    if (ids.length) { await run(T("match_adjudicators").delete().in("match_id", ids)); await run(T("matches").update({ venue_id: null }).in("id", ids)); }
    for (const part of L.chunk(plan.filter(p => !p.is_bye), 10)) await Promise.all(part.map(p => run(T("matches").update({ venue_id: p.venue_id }).eq("id", p.key))));
    await batch("match_adjudicators", plan.flatMap(m => (m.adjudicator_ids || []).map(a => ({ match_id: m.key, adjudicator_id: a }))));
    return { warnings };
  }
  const setMatchVenue = (matchId, venueId) => run(T("matches").update({ venue_id: venueId || null }).eq("id", matchId));
  async function setMatchAdjudicators(matchId, adjIds) { await run(T("match_adjudicators").delete().eq("match_id", matchId)); if (adjIds.length) await run(T("match_adjudicators").insert(adjIds.map(a => ({ match_id: matchId, adjudicator_id: a })))); }

  /** Manual match creation (round is created when new). */
  async function addManualMatch(stageId, m) {
    const rounds = await run(T("rounds").select("*").eq("stage_id", stageId));
    let round = rounds.find(r => r.round_no === Number(m.round_no));
    if (!round) round = (await run(T("rounds").insert({ stage_id: stageId, round_no: Number(m.round_no), name: "Round " + Number(m.round_no), status: rounds.length ? "pending" : "active" }).select()))[0];
    const all = await run(T("matches").select("match_no").eq("stage_id", stageId));
    const no = Math.max(0, ...all.map(x => x.match_no || 0)) + 1;
    const row = { id: L.uuid(), stage_id: stageId, round_id: round.id, group_id: m.group_id || null, session: Number(m.session) || 1, match_no: no, team_a_id: m.team_a_id, team_b_id: m.team_b_id, venue_id: m.venue_id || null, is_bye: false, status: "scheduled" };
    await run(T("matches").insert(row));
    try { if (m.adjudicator_ids && m.adjudicator_ids.length) await run(T("match_adjudicators").insert(m.adjudicator_ids.map(a => ({ match_id: row.id, adjudicator_id: a })))); }
    catch (e) { await run(T("matches").delete().eq("id", row.id)); throw e; }
    await run(T("stages").update({ status: "scheduled" }).eq("id", stageId));
    return row;
  }
  const deleteMatch = id => run(T("matches").delete().eq("id", id));

  /* ------------------------------------------------------------ results */
  /** entries = [{match_id, winner, a, b}] for ONE round. Saves, advances knockout winners, updates round/stage status. */
  async function saveResults(stageId, roundId, entries) {
    const s = await auth.session();
    const ms = await run(T("matches").select("*").eq("stage_id", stageId));
    const byId = new Map(ms.map(m => [m.id, m]));
    // knockout safety: a winner may not change once the next match already has a result
    const nextIds = [...new Set(entries.map(e => (byId.get(e.match_id) || {}).next_match_id).filter(Boolean))];
    const nextRes = nextIds.length ? await run(T("match_results").select("match_id, winner_team_id").in("match_id", nextIds)) : [];
    const nextHas = new Set(nextRes.map(r => r.match_id));
    for (const e of entries) {
      const m = byId.get(e.match_id); if (!m) throw new Error("Match not found.");
      const old = await run(T("match_results").select("winner_team_id").eq("match_id", e.match_id).maybeSingle());
      if (m.next_match_id && nextHas.has(m.next_match_id) && old && old.winner_team_id !== e.winner) throw new Error("Match " + m.match_no + ": the winner cannot be changed because the next round's match already has a result.");
    }
    const rows = entries.map(e => ({ match_id: e.match_id, winner_team_id: e.winner, team_a_score: Number(e.a), team_b_score: Number(e.b), submitted_by: s ? s.user.id : null }));
    await run(T("match_results").upsert(rows, { onConflict: "match_id" }));
    await run(T("matches").update({ status: "completed" }).in("id", entries.map(e => e.match_id)));
    for (const e of entries) { const m = byId.get(e.match_id); if (m && m.next_match_id) await run(T("matches").update(m.next_slot === "a" ? { team_a_id: e.winner } : { team_b_id: e.winner }).eq("id", m.next_match_id)); }
    return refreshProgress(stageId);
  }
  /** Recompute round + stage status from the stored results. */
  async function refreshProgress(stageId) {
    const rounds = await run(T("rounds").select("*").eq("stage_id", stageId).order("round_no", { ascending: true }));
    const ms = await run(T("matches").select("*, match_results(match_id)").eq("stage_id", stageId));
    const done = m => { const r = Array.isArray(m.match_results) ? m.match_results[0] : m.match_results; return !!r; };
    let firstOpen = null;
    for (const r of rounds) {
      const play = ms.filter(m => m.round_id === r.id && !m.is_bye), complete = play.length > 0 && play.every(done);
      if (!complete && !firstOpen) firstOpen = r;
      const status = complete ? "completed" : (firstOpen && firstOpen.id === r.id ? "active" : "pending");
      if (status !== r.status) await run(T("rounds").update({ status }).eq("id", r.id));
    }
    const all = rounds.length > 0 && !firstOpen; await run(T("stages").update({ status: all ? "completed" : "scheduled" }).eq("id", stageId));
    return { stageCompleted: all };
  }

  /* ------------------------------------------------------------ branding (custom logo + theme) */
  async function getBranding() { const r = await run(T("site_branding").select("*").eq("id", 1).maybeSingle()); return r || { id: 1, theme: {} }; }
  async function saveBranding(patch) { const s = await auth.session(); await run(T("site_branding").upsert(Object.assign({ id: 1, updated_by: s ? s.user.id : null }, patch), { onConflict: "id" })); return getBranding(); }
  const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  function checkLogo(file) { if (!file) throw new Error("No file selected."); if (!EXT[file.type]) throw new Error("লোগো PNG, JPG বা WebP হতে হবে / Logo must be PNG, JPG or WebP."); if (file.size > 2 * 1024 * 1024) throw new Error("ফাইল ২ MB এর বেশি / The file is larger than 2 MB."); }
  async function uploadLogo(file, kind) {
    checkLogo(file); const path = "logo-" + kind + "-" + Date.now() + "." + EXT[file.type];
    const { error } = await sb().storage.from("branding").upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false }); if (error) throw friendly(error);
    return sb().storage.from("branding").getPublicUrl(path).data.publicUrl;
  }
  async function removeLogoFile(url) { const m = /\/branding\/([^/?#]+)$/.exec(url || ""); if (m) { try { await sb().storage.from("branding").remove([decodeURIComponent(m[1])]); } catch (e) { /* ignore */ } } }

  /* ------------------------------------------------------------ live updates for the smartboard */
  function subscribe(onChange) {
    let timer = null; const fire = () => { clearTimeout(timer); timer = setTimeout(onChange, 400); };
    try {
      const ch = sb().channel("dtm-live"); ["matches", "match_results", "rounds", "teams", "groups", "group_teams", "stages", "tournaments", "site_branding"].forEach(t => ch.on("postgres_changes", { event: "*", schema: "public", table: t }, fire));
      ch.subscribe(); return () => { try { sb().removeChannel(ch); } catch (e) { /* ignore */ } };
    } catch (e) { return () => {}; }
  }

  DTM.api = { friendly, auth, listTournaments, createTournament, updateTournament, deleteTournament, saveStages, updateStage, load, configureStage, renameTeam, renameGroup, moveTeam,
    saveAdjudicators, saveVenues, addAdjudicator, updateAdjudicator, deleteAdjudicator, addVenue, updateVenue, deleteVenue, clearSchedule, generateSchedule, startManual, autoAssign,
    setMatchVenue, setMatchAdjudicators, addManualMatch, deleteMatch, saveResults, refreshProgress, getBranding, saveBranding, uploadLogo, checkLogo, removeLogoFile, subscribe };
})(window);
