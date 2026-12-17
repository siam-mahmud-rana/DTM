/* HTML renderers shared by the admin (Points Table) and the public smartboard: standings tables + knockout rounds. */
(function (root) {
  "use strict";
  const DTM = root.DTM = root.DTM || {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = root.DTMLogic;

  /** One group's points table: Position, Team, Played, Won, Lost, Points. */
  function standingsTable(group, opts) {
    const rows = group.rows.map(r => `<tr class="${r.position === 1 && r.played ? "top" : ""}"><td class="num pos">${r.position}</td><th scope="row" class="tm" title="${esc(r.name)}">${esc(r.name)}</th><td class="num">${r.played}</td><td class="num">${r.won}</td><td class="num">${r.lost}</td><td class="num pts">${r.points}</td></tr>`).join("");
    return `<section class="group-table"><h4 class="group-title">${esc(group.name)}</h4><div class="table-wrap"><table class="t st"><thead><tr><th class="num" title="Position">#</th><th>Team</th><th class="num" title="Played">P</th><th class="num" title="Won">W</th><th class="num" title="Lost">L</th><th class="num" title="Points">Pts</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted center">No teams</td></tr>`}</tbody></table></div></section>`;
  }
  /** Stage standings for a loaded bundle. Returns [{group_id,name,rows}] */
  function stageStandings(d, stage) {
    const scoring = { win: d.tournament.points_win, loss: d.tournament.points_loss };
    return L.computeStandings({ groups: d.groups.filter(g => g.stage_id === stage.id), teams: d.teams.filter(t => t.stage_id === stage.id), matches: d.matches.filter(m => m.stage_id === stage.id), results: d.results, scoring });
  }
  const teamName = (d, id) => { const t = d.teams.find(x => x.id === id); return t ? t.name : null; };
  /** Knockout bracket as readable round blocks (works for any team count). */
  function knockoutRounds(d, stage) {
    const rounds = d.rounds.filter(r => r.stage_id === stage.id).sort((a, b) => a.round_no - b.round_no);
    if (!rounds.length) return `<p class="muted center">Bracket not generated yet.</p>`;
    return `<div class="ko">${rounds.map(r => {
      const ms = d.matches.filter(m => m.round_id === r.id).sort((a, b) => (a.bracket_pos || a.match_no || 0) - (b.bracket_pos || b.match_no || 0));
      return `<div class="ko-round"><h4>${esc(r.name)}</h4><div class="ko-list">${ms.map(m => {
        const res = d.results.get(m.id), a = teamName(d, m.team_a_id), b = m.is_bye ? "BYE" : teamName(d, m.team_b_id);
        const side = (id, nm, sc) => `<div class="ko-side ${res && res.winner_team_id === id && id ? "win" : ""}"><span class="ko-name">${nm ? esc(nm) : "TBD"}</span><b>${res && sc != null ? esc(sc) : ""}</b></div>`;
        return `<div class="ko-match ${m.is_bye ? "bye" : ""}">${side(m.team_a_id, a, res && res.team_a_score)}${side(m.team_b_id, b, res && res.team_b_score)}</div>`;
      }).join("")}</div></div>`;
    }).join("")}</div>`;
  }
  /** Progress label like "Round 2 of 5" */
  function progressLabel(d, stage) {
    const rounds = d.rounds.filter(r => r.stage_id === stage.id).sort((a, b) => a.round_no - b.round_no); if (!rounds.length) return "";
    if (stage.status === "completed") return "Completed";
    const cur = rounds.find(r => r.status !== "completed") || rounds[rounds.length - 1]; return "Round " + cur.round_no + " of " + rounds.length;
  }
  DTM.render = { standingsTable, stageStandings, knockoutRounds, progressLabel, teamName };
})(window);
