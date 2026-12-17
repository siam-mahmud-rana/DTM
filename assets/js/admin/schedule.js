/* Match Schedule: rounds -> sessions -> matches, with adjudicator/venue reassignment (conflicts are blocked) and the manual match builder. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, confirmBox, busy, toast, opts, errList, alertBox } = DTM.ui, api = DTM.api, L = root.DTMLogic;

  DTM.sections.schedule = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") { root.innerHTML = ctx.head("schedule") + ctx.needSetup(); return; }
    const s = ctx.stage(), rounds = d.rounds.filter(r => r.stage_id === s.id).sort((a, b) => a.round_no - b.round_no);
    const teams = d.teams.filter(t => t.stage_id === s.id), venues = d.venues.filter(v => v.stage_id === s.id), adjs = d.adjudicators.filter(a => a.stage_id === s.id);
    const groups = d.groups.filter(g => g.stage_id === s.id), per = s.adjudicators_per_match || 1;
    const matches = d.matches.filter(m => m.stage_id === s.id), real = matches.filter(m => !m.is_bye);
    const tname = id => { const t = teams.find(x => x.id === id); return t ? esc(t.name) : '<span class="muted">TBD</span>'; };
    const noJudge = real.filter(m => m.adjudicator_ids.length < per).length, noVenue = real.filter(m => !m.venue_id).length;
    const manual = s.match_mode === "manual", hasResults = real.some(m => d.results.has(m.id));

    let html = ctx.head("schedule", "রাউন্ড অনুযায়ী ম্যাচ, বিচারক ও ভেন্যু। বিচারক/ভেন্যু বদলালে সংঘাত আটকে দেওয়া হয়। / Matches by round. Changing an adjudicator or venue never allows a clash.") + ctx.stageTabs(d);
    html += `<div class="card"><div class="card-head"><div><h2>${esc(s.name)}</h2><span class="muted small">${s.format === "knockout" ? "Knockout" : "Points Table"} · ${s.team_count} teams · ${rounds.length} rounds · ${real.length} matches · ${esc(s.match_mode || "no schedule yet")}</span></div>
      <div class="btn-row">${rounds.length && real.length ? '<button class="btn btn-sm" id="aa" type="button">⚙ Auto assign venues &amp; adjudicators</button>' : ""}
      ${rounds.length || manual ? `<button class="btn btn-sm btn-danger" id="regen" type="button">↻ Regenerate automatically</button>${manual ? "" : '<button class="btn btn-sm btn-danger" id="tomanual" type="button">✎ Switch to manual</button>'}` : ""}</div></div>
      ${!rounds.length && !manual ? `<div class="empty"><h3 class="bn">আপনি কীভাবে Match সাজাতে চান?</h3><p class="muted">No matches yet for this stage.</p><div class="btn-row" style="justify-content:center"><button class="btn btn-primary btn-lg" id="gen" type="button">Automatic Match Generation</button><button class="btn btn-lg" id="tomanual2" type="button">Manual Match Generation</button></div></div>` : ""}
      ${noJudge ? alertBox(`⚠ <b>${noJudge}</b> match${noJudge > 1 ? "es" : ""} ${per > 1 ? "have too few" : "have no"} adjudicators (unassigned). Add adjudicators or choose them below.`, "warn") : ""}
      ${noVenue ? alertBox(`⚠ <b>${noVenue}</b> match${noVenue > 1 ? "es have" : " has"} no venue.`, "warn") : ""}</div>`;

    const slotUsed = (m, key) => matches.filter(x => x.id !== m.id && !x.is_bye && x.round_id === m.round_id && x.session === m.session);
    html += rounds.map(r => {
      const rm = matches.filter(m => m.round_id === r.id).sort((a, b) => a.session - b.session || (a.match_no || 999) - (b.match_no || 999));
      const sessions = [...new Set(rm.map(m => m.session))].sort((a, b) => a - b), multi = sessions.length > 1;
      return `<div class="card round-card"><h3>${esc(r.name)} <span class="badge ${r.status === "completed" ? "ok" : r.status === "active" ? "gold" : ""}">${esc(r.status)}</span></h3>
        ${sessions.map(sn => `${multi ? `<div class="session-h">Session ${sn} <span class="bn">(একই সময়ে)</span></div>` : ""}<div class="table-wrap"><table class="t"><thead><tr><th>Match</th><th>Teams</th>${groups.length > 1 ? "<th>Group</th>" : ""}<th>Adjudicator${per > 1 ? "s" : ""}</th><th>Venue</th>${manual ? "<th></th>" : ""}</tr></thead><tbody>
        ${rm.filter(m => m.session === sn).map(m => {
          if (m.is_bye) return `<tr><td>—</td><td>${tname(m.team_a_id)} <span class="bye-tag">BYE</span></td>${groups.length > 1 ? `<td>${esc((groups.find(g => g.id === m.group_id) || {}).name || "")}</td>` : ""}<td class="muted">—</td><td class="muted">—</td>${manual ? "<td></td>" : ""}</tr>`;
          const others = slotUsed(m), usedV = new Set(others.map(x => x.venue_id).filter(Boolean)), usedA = new Set(others.flatMap(x => x.adjudicator_ids));
          const selects = Array.from({ length: per }, (_, k) => { const cur = m.adjudicator_ids[k] || "", taken = new Set(m.adjudicator_ids.filter((_, i) => i !== k));
            return `<select data-adj="${m.id}" aria-label="Adjudicator ${k + 1} for match ${m.match_no}">${opts(adjs.map(a => ({ value: a.id, label: a.name + (usedA.has(a.id) || taken.has(a.id) ? " (busy)" : ""), disabled: (usedA.has(a.id) || taken.has(a.id)) && a.id !== cur })), cur, "— Unassigned —")}</select>`; }).join("");
          const done = d.results.has(m.id);
          return `<tr><td class="nowrap"><b>Match ${m.match_no}</b>${done ? ' <span class="badge ok">done</span>' : ""}</td><td>${tname(m.team_a_id)}<span class="vs">vs</span>${tname(m.team_b_id)}</td>${groups.length > 1 ? `<td>${esc((groups.find(g => g.id === m.group_id) || {}).name || "")}</td>` : ""}
            <td><div class="adj-cell ${m.adjudicator_ids.length < per ? "warn-text" : ""}">${selects}</div></td>
            <td><select data-venue="${m.id}" aria-label="Venue for match ${m.match_no}">${opts(venues.map(v => ({ value: v.id, label: v.name + (usedV.has(v.id) ? " (busy)" : ""), disabled: usedV.has(v.id) && v.id !== m.venue_id })), m.venue_id || "", "— No venue —")}</select></td>
            ${manual ? `<td class="right">${done ? "" : `<button class="icon-btn danger" type="button" data-delm="${m.id}" aria-label="Delete match">✕</button>`}</td>` : ""}</tr>`; }).join("")}</tbody></table></div>`).join("")}</div>`;
    }).join("");

    if (manual) {
      const maxNo = Math.max(0, ...rounds.map(r => r.round_no)), tOpts = teams.map(t => { const g = groups.find(x => x.teamIds.includes(t.id)); return { value: t.id, label: t.name + (g && groups.length > 1 ? " · " + g.name : "") }; });
      html += `<div class="card"><h2>নতুন ম্যাচ যোগ করুন / Add a match</h2><p class="hint">Round, teams, adjudicator and venue — every clash is checked before saving.</p>
        <form id="mm" class="row c3" style="margin-top:12px" novalidate>
          <div class="field"><label for="mmRound">Round</label><select id="mmRound">${opts(rounds.map(r => ({ value: r.round_no, label: r.name })).concat([{ value: maxNo + 1, label: "+ New Round " + (maxNo + 1) }]), rounds.length ? rounds[rounds.length - 1].round_no : 1)}</select></div>
          <div class="field"><label for="mmSess">Session (same time slot)</label><input id="mmSess" type="number" min="1" max="20" value="1"></div><div></div>
          <div class="field"><label for="mmA">First Team</label><select id="mmA">${opts(tOpts, "", "— Select —")}</select></div>
          <div class="field"><label for="mmB">Second Team</label><select id="mmB">${opts(tOpts, "", "— Select —")}</select></div><div></div>
          ${Array.from({ length: per }, (_, k) => `<div class="field"><label for="mmAdj${k}">Adjudicator${per > 1 ? " " + (k + 1) : ""}</label><select id="mmAdj${k}" data-mmadj>${opts(adjs.map(a => ({ value: a.id, label: a.name })), "", "— Unassigned —")}</select></div>`).join("")}
          <div class="field"><label for="mmVen">Venue</label><select id="mmVen">${opts(venues.map(v => ({ value: v.id, label: v.name })), "", "— No venue —")}</select></div>
          <div class="field" style="justify-content:end"><button class="btn btn-primary" type="submit">+ ম্যাচ যোগ / Add match</button></div></form><div id="mmErr" style="margin-top:12px"></div></div>`;
    }
    root.innerHTML = html; ctx.bindTabs(root);

    const after = async () => { await ctx.refreshData(); ctx.render(); };
    const g = $("#gen", root); if (g) g.addEventListener("click", () => busy(g, async () => { const r = await api.generateSchedule(s.id); toast(`${r.rounds} rounds, ${r.matches} matches generated` + (r.warnings.length ? ` — ${r.warnings.length} unassigned` : ""), r.warnings.length ? "" : "ok"); await after(); }));
    const toManual = async b => { if (rounds.length && !(await confirmBox("বিদ্যমান সূচি ও ফলাফল মুছে ম্যানুয়াল মোডে যাবে।<br>The current schedule and any results will be deleted. Switch to manual?", { danger: true, ok: "Switch" }))) return; await busy(b, async () => { await api.startManual(s.id); toast("Manual mode — add matches below", "ok"); await after(); }); };
    ["tomanual", "tomanual2"].forEach(id => { const b = $("#" + id, root); if (b) b.addEventListener("click", () => toManual(b)); });
    const rg = $("#regen", root); if (rg) rg.addEventListener("click", async () => {
      if ((rounds.length || manual) && !(await confirmBox(`পুরো সূচি নতুন করে তৈরি হবে${hasResults ? " এবং <b>সব ফলাফল মুছে যাবে</b>" : ""}।<br>The whole schedule will be regenerated${hasResults ? " and <b>all results will be deleted</b>" : ""}.`, { danger: true, ok: "Regenerate" }))) return;
      await busy(rg, async () => { const r = await api.generateSchedule(s.id); toast(`${r.rounds} rounds, ${r.matches} matches generated`, "ok"); await after(); });
    });
    const aa = $("#aa", root); if (aa) aa.addEventListener("click", () => busy(aa, async () => { const r = await api.autoAssign(s.id); toast(r.warnings.length ? `Done — ${r.warnings.length} match(es) still unassigned` : "Venues and adjudicators assigned", r.warnings.length ? "" : "ok"); await after(); }));

    /* manual reassignment (validated first, database triggers are the second safety net) */
    const toProbe = m => matches.map(x => x.id === m.id ? x : x);
    $$("[data-venue]", root).forEach(sel => sel.addEventListener("change", () => busy(null, async () => {
      const m = matches.find(x => x.id === sel.dataset.venue), err = L.venueConflict(matches, m, sel.value);
      if (err) { toast(err, "err"); return after(); } await api.setMatchVenue(m.id, sel.value); toast("Venue updated", "ok"); await after();
    }).catch(() => after())));
    $$("[data-adj]", root).forEach(sel => sel.addEventListener("change", () => busy(null, async () => {
      const m = matches.find(x => x.id === sel.dataset.adj), ids = $$(`[data-adj="${m.id}"]`, root).map(x => x.value).filter(Boolean), errs = [];
      if (new Set(ids).size !== ids.length) errs.push("The same adjudicator was chosen twice.");
      ids.forEach(a => { const e = L.adjudicatorConflict(matches, m, a); if (e) errs.push(e); });
      if (errs.length) { toast(errs[0], "err"); return after(); } await api.setMatchAdjudicators(m.id, ids); toast("Adjudicator updated", "ok"); await after();
    }).catch(() => after())));
    $$("[data-delm]", root).forEach(b => b.addEventListener("click", async () => { if (!(await confirmBox("এই ম্যাচটি মুছবেন? / Delete this match?", { danger: true, ok: "Delete" }))) return; await busy(b, async () => { await api.deleteMatch(b.dataset.delm); await after(); }); }));

    const mm = $("#mm", root);
    if (mm) mm.addEventListener("submit", e => { e.preventDefault(); busy(e.submitter, async () => {
      const A = $("#mmA", root).value, B = $("#mmB", root).value, round_no = Number($("#mmRound", root).value), session = Number($("#mmSess", root).value) || 1;
      const adjIds = $$("[data-mmadj]", root).map(x => x.value).filter(Boolean), venue = $("#mmVen", root).value;
      const ex = rounds.find(r => r.round_no === round_no);
      const errs = L.validateManualMatch({ matches: ex ? matches.filter(m => m.round_id === ex.id).concat(matches.filter(m => m.round_id !== ex.id)) : matches, round_id: ex ? ex.id : "__new__", session, team_a_id: A, team_b_id: B, venue_id: venue, adjudicator_ids: adjIds, format: s.format,
        stage_id: s.id, teamStage: new Map(teams.map(t => [t.id, t.stage_id])), venueStage: new Map(venues.map(v => [v.id, v.stage_id])), adjStage: new Map(adjs.map(a => [a.id, a.stage_id])), groupOf: new Map(groups.flatMap(gr => gr.teamIds.map(id => [id, gr.id]))) });
      if (errs.length) { $("#mmErr", root).innerHTML = errList(errs); return; }
      $("#mmErr", root).innerHTML = "";
      await api.addManualMatch(s.id, { round_no, session, team_a_id: A, team_b_id: B, venue_id: venue, adjudicator_ids: adjIds, group_id: s.format === "points_table" ? (groups.find(gr => gr.teamIds.includes(A)) || {}).id : null });
      toast("ম্যাচ যোগ হয়েছে / Match added", "ok"); await after();
    }); });
  } };
})(window);
