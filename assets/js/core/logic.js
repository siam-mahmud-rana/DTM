/* DTM core logic: pure functions only (no DOM, no network), so they can be unit-tested in Node and reused by
   the admin panel and the public smartboard.  Exposed as window.DTMLogic (browser) or module.exports (Node). */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------------ helpers */
  const uuid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
  const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
  const clean = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  const isNum = v => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v));

  /** "Group A" … "Group Z", then "Group A2" … (up to 64 groups) */
  function groupName(i) { const L = String.fromCharCode(65 + (i % 26)); return "Group " + L + (i >= 26 ? Math.floor(i / 26) + 1 : ""); }
  const defaultTeamNames = n => Array.from({ length: n }, (_, i) => "Team " + (i + 1));

  /* ------------------------------------------------------------------ setup helpers */
  /** What the "automatic setup" offers for a team count: even -> group or knockout, odd -> single points table. */
  function autoOptions(teamCount) {
    const even = teamCount % 2 === 0;
    return { even, formats: even ? ["points_table", "knockout"] : ["points_table"], forced: even ? null : "points_table" };
  }
  /** Group-count choices that divide the team count evenly with >= 2 teams per group. */
  function evenSplits(total) {
    const out = [];
    for (let g = 1; g <= Math.floor(total / 2); g++) if (total % g === 0) out.push({ groups: g, perGroup: total / g });
    return out;
  }
  function shuffled(arr, rng) { const a = arr.slice(); const r = rng || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  /** Fill groups one after another with the given team names. Returns [{name, teams:[name]}]. */
  function allocateGroups(names, groupCount, perGroup, opts) {
    const list = opts && opts.shuffle ? shuffled(names, opts.rng) : names.slice();
    const groups = [];
    for (let g = 0; g < groupCount; g++) groups.push({ name: groupName(g), teams: list.slice(g * perGroup, (g + 1) * perGroup) });
    return groups;
  }
  /** Validate a stage's teams/groups before saving. groups = [{name, teams:[name]}]. Returns a list of error strings. */
  function validateStageTeams({ teamCount, format, groups }) {
    const errs = [];
    const names = [];
    (groups || []).forEach(g => (g.teams || []).forEach(t => names.push(clean(t))));
    if (names.some(n => !n)) errs.push("প্রতিটি টিমের নাম দিন / Every team needs a name.");
    const seen = new Set();
    names.filter(Boolean).forEach(n => { const k = n.toLowerCase(); if (seen.has(k)) errs.push('Duplicate team name: "' + n + '".'); seen.add(k); });
    if (names.length !== teamCount) errs.push("মোট টিম " + teamCount + " হতে হবে, কিন্তু " + names.length + " টি দেওয়া আছে / Allocated teams (" + names.length + ") must equal the declared total (" + teamCount + ").");
    if (!(teamCount >= 2)) errs.push("কমপক্ষে ২টি টিম লাগবে / At least 2 teams are required.");
    if (format === "points_table") {
      if (!groups || !groups.length) errs.push("At least one group is required.");
      (groups || []).forEach(g => { if ((g.teams || []).length < 2) errs.push(g.name + " needs at least 2 teams."); });
      const gn = new Set(); (groups || []).forEach(g => { const k = clean(g.name).toLowerCase(); if (!k) errs.push("Every group needs a name."); else if (gn.has(k)) errs.push('Duplicate group name: "' + g.name + '".'); gn.add(k); });
    }
    return [...new Set(errs)];
  }

  /* ------------------------------------------------------------------ round robin (circle method) */
  /** Every team plays every other exactly once. Odd count => one bye per round. */
  function roundRobin(ids) {
    const list = ids.slice(); if (list.length < 2) return [];
    if (list.length % 2) list.push(null);
    const n = list.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = []; let bye = null;
      for (let i = 0; i < n / 2; i++) {
        const a = list[i], b = list[n - 1 - i];
        if (a === null || b === null) bye = a === null ? b : a;
        else pairs.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push({ pairs, bye });
      list.splice(1, 0, list.pop());
    }
    return rounds;
  }

  /** Full league schedule. groups = [{id, teamIds}]. A round holds one round-robin round of EVERY group;
      when it has more matches than venues it is split into sessions (same round, later time slot). */
  function planLeague(groups, venueCount) {
    if (!(venueCount >= 1)) throw new Error("Add at least one venue first.");
    const rr = groups.map(g => ({ g, rounds: roundRobin(g.teamIds) }));
    const maxR = Math.max(0, ...rr.map(x => x.rounds.length));
    const out = []; let no = 0;
    for (let r = 0; r < maxR; r++) {
      const played = [], byes = [];
      rr.forEach(({ g, rounds }) => {
        const rd = rounds[r]; if (!rd) return;
        rd.pairs.forEach(p => played.push({ group_id: g.id, a: p[0], b: p[1] }));
        if (rd.bye) byes.push({ group_id: g.id, a: rd.bye });
      });
      chunk(played, venueCount).forEach((sess, si) => sess.forEach(m => out.push({
        key: uuid(), round_no: r + 1, round_name: "Round " + (r + 1), session: si + 1, group_id: m.group_id,
        team_a_id: m.a, team_b_id: m.b, is_bye: false, match_no: ++no, bracket_pos: null, next_key: null, next_slot: null })));
      byes.forEach(b => out.push({ key: uuid(), round_no: r + 1, round_name: "Round " + (r + 1), session: 1, group_id: b.group_id,
        team_a_id: b.a, team_b_id: null, is_bye: true, match_no: null, bracket_pos: null, next_key: null, next_slot: null }));
    }
    return out;
  }

  /* ------------------------------------------------------------------ knockout */
  const koRoundName = remaining => remaining === 2 ? "Final" : remaining === 4 ? "Semi Final" : remaining === 8 ? "Quarter Final" : "Round of " + remaining;
  /** Complete bracket for any team count >= 2. Teams are in seed order; the top seeds receive byes. */
  function planKnockout(teamIds, venueCount) {
    const n = teamIds.length; if (n < 2) throw new Error("A knockout needs at least 2 teams.");
    if (!(venueCount >= 1)) throw new Error("Add at least one venue first.");
    let size = 1; while (size < n) size *= 2;
    let order = [1];
    while (order.length < size) { const len = order.length * 2; order = order.flatMap(s => [s, len + 1 - s]); }
    const R = Math.log2(size), byRound = [];
    for (let r = 0; r < R; r++) {
      const count = size / Math.pow(2, r + 1), row = [];
      for (let p = 0; p < count; p++) row.push({ key: uuid(), round_no: r + 1, round_name: koRoundName(size / Math.pow(2, r)), session: 1, group_id: null,
        team_a_id: null, team_b_id: null, is_bye: false, match_no: null, bracket_pos: p + 1,
        next_key: null, next_slot: null });
      byRound.push(row);
    }
    byRound.forEach((row, r) => row.forEach((m, p) => { if (r < R - 1) { m.next_key = byRound[r + 1][Math.floor(p / 2)].key; m.next_slot = p % 2 === 0 ? "a" : "b"; } }));
    byRound[0].forEach((m, p) => {
      const sa = order[2 * p], sb = order[2 * p + 1];
      m.team_a_id = teamIds[sa - 1];
      if (sb <= n) m.team_b_id = teamIds[sb - 1];
      else { m.is_bye = true; const nx = byRound[1] && byRound[1][Math.floor(p / 2)]; if (nx) nx[m.next_slot === "a" ? "team_a_id" : "team_b_id"] = m.team_a_id; }
    });
    let no = 0; const out = [];
    byRound.forEach(row => {
      const real = row.filter(m => !m.is_bye);
      real.forEach((m, i) => { m.session = Math.floor(i / venueCount) + 1; m.match_no = ++no; });
      row.forEach(m => out.push(m));
    });
    return out;
  }

  /* ------------------------------------------------------------------ venue + adjudicator assignment */
  /** Assigns venues and adjudicators to a plan (mutates + returns). Never double-books inside a (round, session) slot;
      spreads judges by lowest load first. Returns {plan, warnings} where warnings lists matches missing adjudicators. */
  function assignResources(plan, { venueIds, adjudicatorIds, perMatch }) {
    const per = Math.max(1, perMatch || 1), load = new Map(adjudicatorIds.map(a => [a, 0])), last = new Map(adjudicatorIds.map(a => [a, -1]));
    let tick = 0, vc = 0; const warnings = [];
    const slots = new Map();
    plan.filter(m => !m.is_bye).forEach(m => { const k = m.round_no + "|" + m.session; if (!slots.has(k)) slots.set(k, []); slots.get(k).push(m); });
    [...slots.values()].sort((a, b) => a[0].round_no - b[0].round_no || a[0].session - b[0].session).forEach(list => {
      const used = new Set();
      list.sort((a, b) => (a.match_no || 0) - (b.match_no || 0)).forEach((m, i) => {
        m.venue_id = venueIds.length ? venueIds[(vc + i) % venueIds.length] : null;
        m.adjudicator_ids = [];
        for (let k = 0; k < per; k++) {
          const cands = adjudicatorIds.filter(a => !used.has(a)).sort((x, y) => load.get(x) - load.get(y) || last.get(x) - last.get(y));
          if (!cands.length) break;
          const a = cands[0]; used.add(a); load.set(a, load.get(a) + 1); last.set(a, tick++); m.adjudicator_ids.push(a);
        }
        if (m.adjudicator_ids.length < per) warnings.push({ round_no: m.round_no, session: m.session, match_no: m.match_no, key: m.key, needed: per, got: m.adjudicator_ids.length });
      });
      vc += list.length;
    });
    plan.filter(m => m.is_bye).forEach(m => { m.venue_id = null; m.adjudicator_ids = []; });
    return { plan, warnings };
  }

  /* ------------------------------------------------------------------ conflict checks (manual edits) */
  const sameSlot = (a, b) => a.round_id === b.round_id && Number(a.session) === Number(b.session);
  /** matches: [{id, round_id, session, venue_id, adjudicator_ids[], match_no, is_bye}] */
  function venueConflict(matches, m, venueId) {
    if (!venueId) return null;
    const o = matches.find(x => x.id !== m.id && !x.is_bye && sameSlot(x, m) && x.venue_id === venueId);
    return o ? "Venue is already used by Match " + (o.match_no || "?") + " in the same session." : null;
  }
  function adjudicatorConflict(matches, m, adjId) {
    const o = matches.find(x => x.id !== m.id && !x.is_bye && sameSlot(x, m) && (x.adjudicator_ids || []).includes(adjId));
    return o ? "This adjudicator already judges Match " + (o.match_no || "?") + " at the same time." : null;
  }
  /** Validate a manually created match. ctx = {matches, round_id, session, team_a_id, team_b_id, venue_id, adjudicator_ids,
      format, teamStage:Map teamId->stage_id, stage_id, venueStage:Map, adjStage:Map, groupOf:Map teamId->groupId} */
  function validateManualMatch(c) {
    const e = [];
    if (!c.team_a_id || !c.team_b_id) e.push("দুটি টিম নির্বাচন করুন / Select both teams.");
    else if (c.team_a_id === c.team_b_id) e.push("A team cannot debate itself.");
    [c.team_a_id, c.team_b_id].filter(Boolean).forEach(t => { if (c.teamStage.get(t) !== c.stage_id) e.push("A selected team belongs to another stage."); });
    if (c.team_a_id && c.team_b_id && c.team_a_id !== c.team_b_id) {
      const inRound = c.matches.filter(m => m.round_id === c.round_id);
      [c.team_a_id, c.team_b_id].forEach(t => { if (inRound.some(m => m.team_a_id === t || m.team_b_id === t)) e.push("A selected team already has a match in this round."); });
      if (c.format === "points_table") {
        const ga = c.groupOf.get(c.team_a_id), gb = c.groupOf.get(c.team_b_id);
        if (ga && gb && ga !== gb) e.push("In a points table both teams must be in the same group.");
        if (c.matches.some(m => !m.is_bye && ((m.team_a_id === c.team_a_id && m.team_b_id === c.team_b_id) || (m.team_a_id === c.team_b_id && m.team_b_id === c.team_a_id)))) e.push("These two teams already have a match scheduled.");
      }
    }
    const probe = { id: "__new__", round_id: c.round_id, session: c.session };
    if (c.venue_id) { if (c.venueStage.get(c.venue_id) !== c.stage_id) e.push("The venue belongs to another stage."); const v = venueConflict(c.matches, probe, c.venue_id); if (v) e.push(v); }
    const adjs = c.adjudicator_ids || [];
    if (new Set(adjs).size !== adjs.length) e.push("The same adjudicator was selected twice.");
    adjs.forEach(a => { if (c.adjStage.get(a) !== c.stage_id) e.push("An adjudicator belongs to another stage."); const x = adjudicatorConflict(c.matches, probe, a); if (x) e.push(x); });
    return [...new Set(e)];
  }

  /* ------------------------------------------------------------------ results + standings */
  /** entry = {winner, a, b} for a match {team_a_id, team_b_id}. Returns {error?, warn?} */
  function validateResult(match, entry) {
    if (!entry.winner) return { error: "বিজয়ী নির্বাচন করুন / Select the winner." };
    if (entry.winner !== match.team_a_id && entry.winner !== match.team_b_id) return { error: "Winner must be one of the two teams." };
    if (!isNum(entry.a) || !isNum(entry.b)) return { error: "দুই টিমেরই স্কোর দিন / Enter both scores." };
    const a = Number(entry.a), b = Number(entry.b);
    if (a < 0 || b < 0) return { error: "Scores cannot be negative." };
    if (a > 99999 || b > 99999) return { error: "Score is too large." };
    const wScore = entry.winner === match.team_a_id ? a : b, lScore = entry.winner === match.team_a_id ? b : a;
    if (wScore < lScore) return { warn: "বিজয়ী টিমের স্কোর কম / The winner's score is lower than the loser's." };
    if (wScore === lScore) return { warn: "স্কোর সমান / Both scores are equal." };
    return {};
  }

  /** Standings per group. groups=[{id,name,teamIds}], teams=[{id,name}], matches=[{id,team_a_id,team_b_id,is_bye}],
      results = Map|object matchId -> {winner_team_id, team_a_score, team_b_score}. */
  function computeStandings({ groups, teams, matches, results, scoring }) {
    const win = scoring && scoring.win != null ? Number(scoring.win) : 2, loss = scoring && scoring.loss != null ? Number(scoring.loss) : 0;
    const res = id => (results instanceof Map ? results.get(id) : results && results[id]);
    const tm = new Map(teams.map(t => [t.id, t]));
    const rows = new Map(); groups.forEach(g => g.teamIds.forEach(id => { if (tm.has(id)) rows.set(id, { team_id: id, name: tm.get(id).name, played: 0, won: 0, lost: 0, points: 0, pf: 0, pa: 0, diff: 0, group_id: g.id }); }));
    matches.forEach(m => {
      if (m.is_bye || !m.team_a_id || !m.team_b_id) return;
      const r = res(m.id); if (!r || !r.winner_team_id) return;
      const A = rows.get(m.team_a_id), B = rows.get(m.team_b_id);
      const aw = r.winner_team_id === m.team_a_id, sa = Number(r.team_a_score) || 0, sb = Number(r.team_b_score) || 0;
      if (A) { A.played++; A.pf += sa; A.pa += sb; if (aw) { A.won++; A.points += win; } else { A.lost++; A.points += loss; } }
      if (B) { B.played++; B.pf += sb; B.pa += sa; if (!aw) { B.won++; B.points += win; } else { B.lost++; B.points += loss; } }
    });
    return groups.map(g => {
      const list = g.teamIds.map(id => rows.get(id)).filter(Boolean);
      list.forEach(r => { r.diff = Math.round((r.pf - r.pa) * 100) / 100; });
      list.sort((x, y) => y.points - x.points || y.won - x.won || y.diff - x.diff || y.pf - x.pf || String(x.name).localeCompare(String(y.name)));
      list.forEach((r, i) => { r.position = i + 1; });
      return { group_id: g.id, name: g.name, rows: list };
    });
  }

  /* ------------------------------------------------------------------ rounds / knockout progression */
  /** matches of a round that need a result (byes and undecided slots excluded). */
  const playable = ms => ms.filter(m => !m.is_bye);
  const hasBothTeams = m => !!(m.team_a_id && m.team_b_id);
  function roundProgress(roundMatches, results) {
    const res = id => (results instanceof Map ? results.get(id) : results && results[id]);
    const p = playable(roundMatches);
    return { total: p.length, done: p.filter(m => res(m.id) && res(m.id).winner_team_id).length, ready: p.every(hasBothTeams) };
  }
  const roundComplete = (roundMatches, results) => { const p = roundProgress(roundMatches, results); return p.total > 0 && p.done === p.total; };
  /** The round the admin should work on: first incomplete one, else the last. rounds sorted by round_no. */
  function currentRound(rounds, matchesByRound, results) {
    const sorted = rounds.slice().sort((a, b) => a.round_no - b.round_no);
    return sorted.find(r => !roundComplete(matchesByRound.get(r.id) || [], results)) || sorted[sorted.length - 1] || null;
  }
  /** Knockout: patches to apply when `matchId` is won by `winnerId` => [{id, field, value}] */
  function advancePatch(matches, matchId, winnerId) {
    const m = matches.find(x => x.id === matchId); if (!m || !m.next_match_id) return [];
    return [{ id: m.next_match_id, field: m.next_slot === "a" ? "team_a_id" : "team_b_id", value: winnerId }];
  }
  /** Knockout: may the winner of matchId still change? (not if the next match already has a result) */
  function downstreamLocked(matches, results, matchId) {
    const m = matches.find(x => x.id === matchId); if (!m || !m.next_match_id) return false;
    const res = id => (results instanceof Map ? results.get(id) : results && results[id]);
    return !!(res(m.next_match_id) && res(m.next_match_id).winner_team_id);
  }
  /** Champion of an automatic knockout = winner of the last-round match that has no "next" match. */
  function champion(matches, rounds, results, teams) {
    const res = id => (results instanceof Map ? results.get(id) : results && results[id]);
    const no = new Map(rounds.map(r => [r.id, r.round_no]));
    const finals = matches.filter(m => !m.next_match_id && !m.is_bye && m.bracket_pos).sort((a, b) => (no.get(b.round_id) || 0) - (no.get(a.round_id) || 0));
    const f = finals[0]; if (!f) return null;
    const r = res(f.id); if (!r || !r.winner_team_id) return null;
    return (teams || []).find(t => t.id === r.winner_team_id) || null;
  }

  const api = { uuid, clean, isNum, groupName, defaultTeamNames, autoOptions, evenSplits, shuffled, allocateGroups, validateStageTeams, roundRobin, planLeague,
    planKnockout, koRoundName, assignResources, venueConflict, adjudicatorConflict, validateManualMatch, validateResult, computeStandings,
    roundProgress, roundComplete, currentRound, advancePatch, downstreamLocked, champion, chunk };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DTMLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
