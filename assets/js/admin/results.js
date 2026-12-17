/* Round Result Entry: one round at a time. Pick the winner, type the two scores, Save, then NEXT ROUND. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, confirmBox, busy, toast, errList, alertBox } = DTM.ui, api = DTM.api, L = root.DTMLogic;
  const picked = {};   // stageId -> roundId currently shown

  DTM.sections.results = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") { root.innerHTML = ctx.head("results") + ctx.needSetup(); return; }
    const s = ctx.stage(), rounds = d.rounds.filter(r => r.stage_id === s.id).sort((a, b) => a.round_no - b.round_no);
    let html = ctx.head("results", "বিজয়ী বাছুন, স্কোর লিখুন, Save চাপুন — তারপর NEXT ROUND। / Select the winner, enter the scores, save — then NEXT ROUND.") + ctx.stageTabs(d);
    if (!rounds.length) { root.innerHTML = html + `<div class="card empty"><h2>${esc(s.name)}: কোনো ম্যাচ নেই / no matches yet</h2><p class="muted">Generate or add matches first.</p><a class="btn btn-primary" href="#/schedule">Match Schedule →</a></div>`; ctx.bindTabs(root); return; }

    const byRound = new Map(rounds.map(r => [r.id, d.matches.filter(m => m.round_id === r.id)]));
    const auto = L.currentRound(rounds, byRound, d.results);
    let round = rounds.find(r => r.id === picked[s.id]) || auto; picked[s.id] = round.id;
    const idx = rounds.indexOf(round), rm = byRound.get(round.id).slice().sort((a, b) => a.session - b.session || (a.match_no || 999) - (b.match_no || 999));
    const prog = L.roundProgress(rm, d.results), complete = L.roundComplete(rm, d.results), nextRound = rounds[idx + 1], last = idx === rounds.length - 1;
    const tm = id => { const t = d.teams.find(x => x.id === id); return t ? t.name : null; };
    const teamsKnown = prog.ready;

    html += `<div class="rbar" role="tablist" aria-label="Rounds">${rounds.map(r => { const c = L.roundComplete(byRound.get(r.id), d.results); return `<button class="rpill ${r.id === round.id ? "active" : ""} ${c ? "done" : ""} ${!L.roundProgress(byRound.get(r.id), d.results).ready ? "lock" : ""}" data-round="${r.id}" type="button" role="tab" aria-selected="${r.id === round.id}">${esc(r.name)}</button>`; }).join("")}</div>`;
    if (s.status === "completed") {
      const champ = s.format === "knockout" ? L.champion(d.matches.filter(m => m.stage_id === s.id), rounds, d.results, d.teams.filter(t => t.stage_id === s.id)) : null;
      html += alertBox(`🏆 <b>${esc(s.name)}</b> সম্পন্ন / completed.${champ ? ` Champion: <b>${esc(champ.name)}</b>` : ""} Results can still be edited below.`, "ok");
    }
    html += `<div class="card"><div class="res-title"><h2>${esc(round.name).toUpperCase()} — RESULT ENTRY</h2><span class="badge ${complete ? "ok" : "gold"}" id="progBadge">${prog.done} / ${prog.total} entered</span></div>`;
    if (!teamsKnown) {
      html += `<div class="alert warn"><div>এই রাউন্ডের টিম এখনো নির্ধারিত হয়নি — আগের রাউন্ডের ফলাফল দিন। / The teams of this round are not decided yet. Enter the previous round's results first.</div></div></div>`;
    } else {
      const real = rm.filter(m => !m.is_bye), byes = rm.filter(m => m.is_bye), sessions = [...new Set(real.map(m => m.session))], multi = sessions.length > 1;
      html += `<div class="table-wrap"><table class="t" id="resTable"><thead><tr><th>Match</th><th>Debate Teams</th><th>Winner</th><th>Score</th></tr></thead><tbody>
      ${sessions.map(sn => (multi ? `<tr><td colspan="4" class="session-h" style="background:var(--hover)">Session ${sn}</td></tr>` : "") + real.filter(m => m.session === sn).map(m => {
        const r = d.results.get(m.id), A = tm(m.team_a_id), B = tm(m.team_b_id), w = r ? r.winner_team_id : "";
        return `<tr data-m="${m.id}" data-a="${m.team_a_id}" data-b="${m.team_b_id}" data-winner="${w || ""}" class="${r ? "rowdone" : ""}"><td class="nowrap"><b>Match ${m.match_no}</b></td><td>${esc(A)}<span class="vs">vs</span>${esc(B)}</td>
          <td><div class="seg" role="group" aria-label="Winner of match ${m.match_no}"><button type="button" data-pick="${m.team_a_id}" aria-pressed="${w === m.team_a_id}" title="${esc(A)}">${esc(A)}</button><button type="button" data-pick="${m.team_b_id}" aria-pressed="${w === m.team_b_id}" title="${esc(B)}">${esc(B)}</button></div></td>
          <td><div class="score-in"><input type="number" inputmode="decimal" min="0" step="any" data-sa value="${r && r.team_a_score != null ? r.team_a_score : ""}" aria-label="Score of ${esc(A)}" placeholder="${esc(A.slice(0, 6))}"><b>–</b><input type="number" inputmode="decimal" min="0" step="any" data-sb value="${r && r.team_b_score != null ? r.team_b_score : ""}" aria-label="Score of ${esc(B)}" placeholder="${esc(B.slice(0, 6))}"></div></td></tr>`; }).join("")).join("")}
      ${byes.map(m => `<tr><td>—</td><td>${esc(tm(m.team_a_id))} <span class="bye-tag">BYE</span></td><td class="muted" colspan="2">${s.format === "knockout" ? "advances automatically" : "no match this round"}</td></tr>`).join("")}</tbody></table></div>
      <p class="hint" style="margin-top:8px">টিপ: দুই টিমের স্কোর লিখলে বেশি স্কোরের টিম নিজে থেকে বিজয়ী হিসেবে নির্বাচিত হয় (বদলানো যাবে)। / Tip: typing both scores pre-selects the higher scorer as winner (you can change it).</p><div id="resErr" style="margin-top:12px"></div>`;
      html += `</div><div class="next-bar"><div class="btn-row">${idx > 0 ? '<button class="btn" id="prevRound" type="button">← Previous Round</button>' : ""}<button class="btn btn-primary btn-lg" id="saveRes" type="button">✔ Submit / Save Results</button></div>
        <div class="btn-row">${complete ? '<span class="badge ok">Round completed ✓</span>' : `<span class="muted small">${prog.total - prog.done} result(s) left</span>`}
        ${last ? `<a class="btn btn-lg ${complete ? "btn-primary" : "disabled"}" id="finalBtn" href="#/points">${s.format === "knockout" ? "🏆 Stage complete" : "Points Table →"}</a>`
              : `<button class="btn btn-lg ${complete ? "btn-primary btn-next" : ""}" id="nextRound" type="button" ${complete ? "" : "disabled"}>NEXT ROUND → ${nextRound ? esc(nextRound.name) : ""}</button>`}</div></div>`;
      if (s.format === "points_table") html += `<details class="card" open style="margin-top:20px"><summary style="cursor:pointer;font-weight:800">পয়েন্ট টেবিল / Live points table</summary><div class="groups-grid" style="margin-top:14px">${DTM.render.stageStandings(d, s).map(g => DTM.render.standingsTable(g)).join("")}</div></details>`;
    }
    if (!teamsKnown) html += "";
    root.innerHTML = html; ctx.bindTabs(root);
    $$("[data-round]", root).forEach(b => b.addEventListener("click", () => { picked[s.id] = b.dataset.round; ctx.render(); }));
    if (!teamsKnown) return;

    const rows = () => $$("#resTable tr[data-m]", root);
    rows().forEach(tr => {
      const sa = $("[data-sa]", tr), sb = $("[data-sb]", tr), btns = $$("[data-pick]", tr);
      const setW = w => { tr.dataset.winner = w || ""; btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.pick === w))); tr.classList.remove("rowerr"); };
      btns.forEach(b => b.addEventListener("click", () => setW(tr.dataset.winner === b.dataset.pick ? "" : b.dataset.pick)));
      const suggest = () => { tr.classList.remove("rowerr"); if (tr.dataset.winner || sa.value === "" || sb.value === "") return; const a = Number(sa.value), b = Number(sb.value); if (a !== b) setW(a > b ? tr.dataset.a : tr.dataset.b); };
      sa.addEventListener("input", suggest); sb.addEventListener("input", suggest);
      [sa, sb].forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const all = $$("#resTable input", root), n = all[all.indexOf(i) + 1]; if (n) n.focus(); else $("#saveRes", root).focus(); } }));
    });
    const pr = $("#prevRound", root); if (pr) pr.addEventListener("click", () => { picked[s.id] = rounds[idx - 1].id; ctx.render(); });
    const nx = $("#nextRound", root); if (nx) nx.addEventListener("click", () => { picked[s.id] = nextRound.id; ctx.render(); window.scrollTo({ top: 0, behavior: "smooth" }); });

    $("#saveRes", root).addEventListener("click", e => busy(e.currentTarget, async () => {
      const errs = [], warns = [], entries = [];
      rows().forEach(tr => {
        tr.classList.remove("rowerr"); const m = rm.find(x => x.id === tr.dataset.m), w = tr.dataset.winner, a = $("[data-sa]", tr).value, b = $("[data-sb]", tr).value, label = "Match " + m.match_no;
        if (!w && a === "" && b === "") return;                                  // untouched row
        const v = L.validateResult(m, { winner: w, a, b });
        if (v.error) { errs.push(label + ": " + v.error); tr.classList.add("rowerr"); return; }
        if (v.warn) warns.push(label + ": " + v.warn);
        const old = d.results.get(m.id);
        if (old && old.winner_team_id === w && Number(old.team_a_score) === Number(a) && Number(old.team_b_score) === Number(b)) return;   // unchanged
        entries.push({ match_id: m.id, winner: w, a, b });
      });
      if (errs.length) { $("#resErr", root).innerHTML = errList(errs); return; }
      $("#resErr", root).innerHTML = "";
      if (!entries.length) { toast(prog.done === prog.total ? "কোনো পরিবর্তন নেই / Nothing changed." : "কোনো ফলাফল লেখা হয়নি / Nothing to save yet.", ""); return; }
      if (warns.length && !(await confirmBox(`<ul style="margin:0 0 8px;padding-left:18px">${warns.map(w => `<li>${esc(w)}</li>`).join("")}</ul>তবুও সংরক্ষণ করবেন? / Save anyway?`, { ok: "Save anyway" }))) return;
      const r = await api.saveResults(s.id, round.id, entries);
      await ctx.refreshData(); toast(`${entries.length} ফলাফল সংরক্ষিত / result(s) saved` + (r.stageCompleted ? " — stage completed 🏆" : ""), "ok"); ctx.render();
    }));
  } };
})(window);
