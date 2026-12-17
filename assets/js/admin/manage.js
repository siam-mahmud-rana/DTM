/* Stage Management, Team Management, Adjudicator Management, Venue Management. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, confirmBox, busy, toast, opts, errList, alertBox } = DTM.ui, api = DTM.api, L = root.DTMLogic;
  const noSetup = (root, ctx, id) => { root.innerHTML = ctx.head(id) + ctx.needSetup(); };

  /* ------------------------------------------------------------ Stage Management */
  DTM.sections.stages = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") return noSetup(root, ctx, "stages");
    root.innerHTML = ctx.head("stages", "প্রতিটি পর্যায় আলাদা — নিজস্ব টিম, বিচারক, ভেন্যু, ম্যাচ ও ফলাফল। / Every stage is separate: its own teams, adjudicators, venues, matches and results.") +
      d.stages.map(s => { const rounds = d.rounds.filter(r => r.stage_id === s.id), ms = d.matches.filter(m => m.stage_id === s.id && !m.is_bye), done = ms.filter(m => d.results.has(m.id)).length;
        return `<div class="card" data-stage-card="${s.id}"><div class="card-head"><h2><span class="badge gold">Stage ${s.position}</span> ${esc(s.name)}</h2><span class="badge ${s.status === "completed" ? "ok" : s.status === "scheduled" ? "gold" : ""}">${esc(s.status)}</span></div>
          <div class="stats"><div class="stat"><strong>${s.team_count}</strong><span>Teams</span></div><div class="stat"><strong>${d.adjudicators.filter(a => a.stage_id === s.id).length}</strong><span>Adjudicators</span></div><div class="stat"><strong>${d.venues.filter(v => v.stage_id === s.id).length}</strong><span>Venues</span></div><div class="stat"><strong>${rounds.length}</strong><span>Rounds</span></div><div class="stat"><strong>${done}/${ms.length}</strong><span>Results</span></div></div>
          <div class="row c3"><div class="field"><label for="sn-${s.id}">পর্যায়ের নাম / Stage name</label><input id="sn-${s.id}" type="text" maxlength="120" value="${esc(s.name)}"></div>
            <div class="field"><label for="sp-${s.id}">প্রতি ম্যাচে বিচারক / Judges per match</label><select id="sp-${s.id}">${opts([1, 2, 3].map(n => ({ value: n, label: n === 1 ? "1 (single)" : n + " (panel)" })), s.adjudicators_per_match)}</select></div>
            <div class="field"><label>&nbsp;</label><div class="btn-row"><button class="btn btn-primary" type="button" data-save="${s.id}">সংরক্ষণ / Save</button></div></div></div>
          <p class="hint" style="margin-top:8px">Judges-per-match applies to the next “Auto assign” or schedule generation.</p>
          <div class="btn-row" style="margin-top:12px"><button class="btn btn-sm btn-danger" type="button" data-reset="${s.id}" ${rounds.length ? "" : "disabled"}>Schedule ও ফলাফল মুছুন / Reset schedule &amp; results</button></div></div>`; }).join("");
    $$("[data-save]", root).forEach(b => b.addEventListener("click", () => busy(b, async () => {
      const id = b.dataset.save, name = L.clean($("#sn-" + id, root).value); if (!name) throw new Error("Stage name is required.");
      if (d.stages.some(s => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) throw new Error("Another stage already uses this name.");
      await api.updateStage(id, { name, adjudicators_per_match: Number($("#sp-" + id, root).value) }); toast("সংরক্ষিত / Saved", "ok"); await ctx.reload();
    })));
    $$("[data-reset]", root).forEach(b => b.addEventListener("click", async () => {
      if (!(await confirmBox("এই পর্যায়ের সব রাউন্ড, ম্যাচ ও ফলাফল মুছে যাবে। টিম অপরিবর্তিত থাকবে।<br>All rounds, matches and results of this stage will be deleted. Teams stay.", { danger: true, ok: "মুছুন / Reset" }))) return;
      await busy(b, async () => { await api.clearSchedule(b.dataset.reset); await api.updateStage(b.dataset.reset, { status: "ready", match_mode: null }); toast("Reset done", "ok"); await ctx.reload(); });
    }));
  } };

  /* ------------------------------------------------------------ Team Management */
  DTM.sections.teams = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") return noSetup(root, ctx, "teams");
    const s = ctx.stage(), teams = d.teams.filter(t => t.stage_id === s.id).sort((a, b) => a.seed - b.seed), groups = d.groups.filter(g => g.stage_id === s.id);
    const locked = d.rounds.some(r => r.stage_id === s.id);
    const row = (t, gi) => `<tr><td class="num">${t.seed}</td><td><input type="text" data-team="${t.id}" value="${esc(t.name)}" maxlength="120" aria-label="Team name"></td>${groups.length > 1 ? `<td><select data-move="${t.id}" ${locked ? "disabled title='Locked: matches exist'" : ""}>${opts(groups.map(g => ({ value: g.id, label: g.name })), gi)}</select></td>` : ""}</tr>`;
    root.innerHTML = `${ctx.head("teams", "টিমের নাম বদলান" + (locked ? "। ম্যাচ তৈরি হয়ে গেছে, তাই গ্রুপ বদল বন্ধ। / Rename teams. Groups are locked once matches exist." : " ও গ্রুপ পরিবর্তন করুন। / Rename teams and move them between groups."))}${ctx.stageTabs(d)}
      ${s.format === "knockout" ? `<div class="card"><h2>${esc(s.name)} — ${teams.length} teams <span class="badge">Knockout</span></h2><div class="table-wrap" style="margin-top:12px"><table class="t"><thead><tr><th class="num">Seed</th><th>Team name</th></tr></thead><tbody>${teams.map(t => row(t)).join("")}</tbody></table></div></div>`
      : groups.map(g => `<div class="card"><div class="card-head"><div class="field" style="min-width:240px"><label for="gn-${g.id}">গ্রুপের নাম / Group name</label><input id="gn-${g.id}" data-group="${g.id}" type="text" maxlength="60" value="${esc(g.name)}"></div><span class="badge">${g.teamIds.length} teams</span></div>
        <div class="table-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team name</th>${groups.length > 1 ? "<th>Group</th>" : ""}</tr></thead><tbody>${g.teamIds.map((id, i) => { const t = teams.find(x => x.id === id); return t ? row(Object.assign({}, t, { seed: i + 1 }), g.id) : ""; }).join("")}</tbody></table></div></div>`).join("")}
      <p class="hint">নাম লিখে বাইরে ক্লিক করুন বা Enter চাপুন — স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে। / Type a new name and press Enter or click away to save.</p>`;
    ctx.bindTabs(root);
    const saveName = (input, fn, current) => { const v = L.clean(input.value); if (v === current) return; if (!v) { input.value = current; toast("Name cannot be empty.", "err"); return; } busy(null, async () => { await fn(v); toast("সংরক্ষিত / Saved", "ok"); await ctx.refreshData(); }).then(() => ctx.render()); };
    $$("[data-team]", root).forEach(i => { const cur = teams.find(t => t.id === i.dataset.team).name; i.addEventListener("change", () => saveName(i, v => api.renameTeam(i.dataset.team, v), cur)); i.addEventListener("keydown", e => { if (e.key === "Enter") i.blur(); }); });
    $$("[data-group]", root).forEach(i => { const cur = groups.find(g => g.id === i.dataset.group).name; i.addEventListener("change", () => saveName(i, v => api.renameGroup(i.dataset.group, v), cur)); i.addEventListener("keydown", e => { if (e.key === "Enter") i.blur(); }); });
    $$("[data-move]", root).forEach(sel => sel.addEventListener("change", () => busy(null, async () => { const to = groups.find(g => g.id === sel.value); await api.moveTeam(sel.dataset.move, sel.value, to.teamIds.length + 1); toast("গ্রুপ পরিবর্তিত / Moved", "ok"); await ctx.refreshData(); }).then(() => ctx.render())));
  } };

  /* ------------------------------------------------------------ Adjudicators + Venues (same pattern) */
  function listPage(kind) {
    const isAdj = kind === "adjudicators", id = kind;
    return { async render(root, ctx) {
      const d = ctx.S.data; if (d.tournament.status === "setup") return noSetup(root, ctx, id);
      const s = ctx.stage(), items = (isAdj ? d.adjudicators : d.venues).filter(x => x.stage_id === s.id);
      const load = new Map(); d.matches.filter(m => m.stage_id === s.id && !m.is_bye).forEach(m => { const ids = isAdj ? m.adjudicator_ids : (m.venue_id ? [m.venue_id] : []); ids.forEach(x => load.set(x, (load.get(x) || 0) + 1)); });
      const real = d.matches.filter(m => m.stage_id === s.id && !m.is_bye), need = isAdj ? (s.adjudicators_per_match || 1) : 1, unassigned = real.filter(m => (isAdj ? m.adjudicator_ids.length : (m.venue_id ? 1 : 0)) < need).length;
      root.innerHTML = `${ctx.head(id, isAdj ? "প্রতিটি পর্যায়ের নিজস্ব বিচারক — অন্য পর্যায়ে ব্যবহার হয় না। / Adjudicators belong to one stage only." : "প্রতিটি পর্যায়ের নিজস্ব ভেন্যু। / Venues belong to one stage only.")}${ctx.stageTabs(d)}
        ${unassigned ? alertBox(`⚠ <b>${unassigned}</b> match${unassigned > 1 ? "es" : ""} ${isAdj ? "have no (or too few) adjudicators" : "have no venue"}. Add more ${isAdj ? "adjudicators" : "venues"} then press “Auto assign”.`, "warn") : ""}
        <div class="card"><div class="card-head"><h2>${esc(s.name)} <span class="badge">${items.length} ${isAdj ? "adjudicators" : "venues"}</span></h2>${real.length ? `<button class="btn btn-sm" id="autoAssign" type="button">⚙ Auto assign ${isAdj ? "adjudicators" : "venues"} &amp; ${isAdj ? "venues" : "adjudicators"}</button>` : ""}</div>
        <div class="table-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Name</th>${isAdj ? "<th>Institution</th><th>Contact</th>" : ""}<th class="num">Matches</th><th></th></tr></thead><tbody>
        ${items.map((x, i) => `<tr data-row="${x.id}"><td class="num">${i + 1}</td><td><input type="text" data-f="name" value="${esc(x.name)}" maxlength="120" aria-label="Name"></td>${isAdj ? `<td><input type="text" data-f="institution" value="${esc(x.institution || "")}" maxlength="160" aria-label="Institution"></td><td><input type="text" data-f="contact" value="${esc(x.contact || "")}" maxlength="200" aria-label="Contact"></td>` : ""}<td class="num">${load.get(x.id) || 0}</td><td class="right"><button class="icon-btn danger" type="button" data-del="${x.id}" aria-label="Delete">✕</button></td></tr>`).join("") || `<tr><td colspan="6" class="muted center">${isAdj ? "No adjudicators yet." : "No venues yet."}</td></tr>`}</tbody></table></div>
        <form id="addForm" class="row ${isAdj ? "c4" : "c2"}" style="margin-top:16px;align-items:end" novalidate><div class="field"><label for="newName">${isAdj ? "নতুন Adjudicator" : "নতুন Venue"} *</label><input id="newName" type="text" maxlength="120" placeholder="${isAdj ? "Adjudicator name" : "Venue name"}" required></div>
          ${isAdj ? '<div class="field"><label for="newInst">Institution (optional)</label><input id="newInst" type="text" maxlength="160"></div><div class="field"><label for="newContact">Contact (optional)</label><input id="newContact" type="text" maxlength="200"></div>' : ""}
          <div><button class="btn btn-primary" type="submit">+ ${isAdj ? "Add Adjudicator" : "Add Venue"}</button></div></form></div>`;
      ctx.bindTabs(root);
      const after = async () => { await ctx.refreshData(); ctx.render(); };
      $("#addForm", root).addEventListener("submit", e => { e.preventDefault(); busy(e.submitter, async () => {
        const name = L.clean($("#newName", root).value); if (!name) { $("#newName", root).classList.add("invalid"); throw new Error("Name is required."); }
        if (items.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error("This name already exists in the stage.");
        if (isAdj) await api.addAdjudicator(s.id, { name, institution: $("#newInst", root).value, contact: $("#newContact", root).value }); else await api.addVenue(s.id, name);
        toast("যোগ হয়েছে / Added", "ok"); await after();
      }); });
      $$("[data-row]", root).forEach(tr => { const x = items.find(i => i.id === tr.dataset.row); tr.querySelectorAll("input").forEach(inp => { inp.addEventListener("keydown", e => { if (e.key === "Enter") inp.blur(); }); inp.addEventListener("change", () => busy(null, async () => {
        const v = f => L.clean(tr.querySelector(`[data-f=${f}]`).value); if (!v("name")) { tr.querySelector("[data-f=name]").value = x.name; throw new Error("Name cannot be empty."); }
        if (items.some(o => o.id !== x.id && o.name.toLowerCase() === v("name").toLowerCase())) { tr.querySelector("[data-f=name]").value = x.name; throw new Error("This name already exists in the stage."); }
        if (isAdj) await api.updateAdjudicator(x.id, { name: v("name"), institution: v("institution"), contact: v("contact") }); else await api.updateVenue(x.id, v("name"));
        toast("সংরক্ষিত / Saved", "ok"); await ctx.refreshData();
      })); }); });
      $$("[data-del]", root).forEach(b => b.addEventListener("click", async () => {
        const x = items.find(i => i.id === b.dataset.del), n = load.get(x.id) || 0;
        if (!(await confirmBox(`<b>${esc(x.name)}</b> মুছবেন?${n ? ` এটি ${n}টি ম্যাচে ব্যবহৃত — ম্যাচগুলো unassigned হয়ে যাবে।<br>Used in ${n} match(es); they will become unassigned.` : ""}`, { danger: true, ok: "মুছুন / Delete" }))) return;
        await busy(b, async () => { await (isAdj ? api.deleteAdjudicator(x.id) : api.deleteVenue(x.id)); toast("মুছে ফেলা হয়েছে / Deleted", "ok"); await after(); });
      }));
      const aa = $("#autoAssign", root); if (aa) aa.addEventListener("click", () => busy(aa, async () => { const r = await api.autoAssign(s.id); toast(r.warnings.length ? `Assigned — ${r.warnings.length} match(es) still lack adjudicators` : "Auto assignment complete", r.warnings.length ? "" : "ok"); await after(); }));
    } };
  }
  DTM.sections.adjudicators = listPage("adjudicators"); DTM.sections.venues = listPage("venues");
})(window);
