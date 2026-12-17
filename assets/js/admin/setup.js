/* Competition Setup: tournament name, visibility, scoring and per-stage format summary (+ reconfigure a stage). */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, confirmBox, busy, toast, opts } = DTM.ui, api = DTM.api, L = root.DTMLogic;

  DTM.sections.setup = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") { root.innerHTML = ctx.head("setup") + ctx.needSetup(); return; }
    const t = d.tournament;
    root.innerHTML = `${ctx.head("setup", "টুর্নামেন্টের নাম, স্কোরিং ও প্রতিটি পর্যায়ের ফরম্যাট। / Tournament name, scoring and the format of every stage.")}
      <form class="card" id="tForm" novalidate><h2>সাধারণ সেটিং / General</h2><div class="row c2" style="margin-top:12px"><div class="field"><label for="tName">টুর্নামেন্টের নাম / Name</label><input id="tName" type="text" maxlength="160" value="${esc(t.name)}" required></div>
        <div class="field"><label for="tPub">পাবলিক স্মার্টবোর্ড / Public smartboard</label><select id="tPub">${opts([{ value: "1", label: "Public — anyone with the link can view" }, { value: "0", label: "Private — only admins can view" }], t.is_public ? "1" : "0")}</select></div>
        <div class="field"><label for="tWin">জয়ের পয়েন্ট / Points for a win</label><input id="tWin" type="number" min="0" max="100" value="${t.points_win}"></div>
        <div class="field"><label for="tLoss">হারের পয়েন্ট / Points for a loss</label><input id="tLoss" type="number" min="0" max="100" value="${t.points_loss}"></div></div>
        <p class="hint">Default scoring is Win = 2, Loss = 0. Changing it recalculates every points table immediately.</p><div class="btn-row"><button class="btn btn-primary" type="submit">সংরক্ষণ / Save</button></div></form>
      <div class="card"><h2>পর্যায়ের ফরম্যাট / Stage formats</h2><div class="table-wrap" style="margin-top:12px"><table class="t"><thead><tr><th>Stage</th><th>Format</th><th>Setup</th><th class="num">Teams</th><th class="num">Groups</th><th>Matches</th><th></th></tr></thead><tbody>
      ${d.stages.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${s.format === "knockout" ? "Knockout" : s.format ? "Points Table" : "—"}</td><td>${esc(s.setup_mode || "—")}</td><td class="num">${s.team_count}</td><td class="num">${s.group_count || "—"}</td><td>${esc(s.match_mode || "—")} · ${d.rounds.filter(r => r.stage_id === s.id).length} rounds</td><td class="right"><button class="btn btn-sm btn-danger" type="button" data-reconf="${s.id}">Reconfigure…</button></td></tr>`).join("")}</tbody></table></div>
      <p class="hint" style="margin-top:10px">Reconfiguring replaces that stage's teams, groups, schedule and results. Adjudicators and venues are kept.</p></div><div id="reconf"></div>`;
    $("#tForm", root).addEventListener("submit", e => { e.preventDefault(); const btn = e.submitter; busy(btn, async () => {
      const name = L.clean($("#tName", root).value), win = Number($("#tWin", root).value), loss = Number($("#tLoss", root).value);
      if (!name) throw new Error("Name is required."); if (![win, loss].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) throw new Error("Points must be whole numbers between 0 and 100.");
      await api.updateTournament(t.id, { name, is_public: $("#tPub", root).value === "1", points_win: win, points_loss: loss }); toast("সংরক্ষিত / Saved", "ok"); await ctx.reload();
    }); });
    $$("[data-reconf]", root).forEach(b => b.addEventListener("click", async () => {
      const s = d.stages.find(x => x.id === b.dataset.reconf);
      const has = d.rounds.some(r => r.stage_id === s.id);
      if (has && !(await confirmBox(`<b>${esc(s.name)}</b> এর বিদ্যমান ম্যাচ ও ফলাফল মুছে যাবে। চালিয়ে যাবেন?<br>This stage already has a schedule/results. They will be deleted when you save the new configuration.`, { danger: true, ok: "চালিয়ে যান / Continue" }))) return;
      const host = $("#reconf", root); host.innerHTML = `<h2 style="margin:6px 0 12px">${esc(s.name)} — Reconfigure</h2><div id="rcHost"></div>`; host.scrollIntoView({ behavior: "smooth" });
      DTM.StageConfig.mount($("#rcHost", host), { stage: s, saveLabel: "Save new configuration", onCancel: () => { host.innerHTML = ""; }, onSave: async cfg => { await api.configureStage(s.id, cfg); toast("নতুন কনফিগারেশন সংরক্ষিত — এখন ম্যাচ তৈরি করুন / Saved — now generate the schedule", "ok"); await ctx.reload(); } });
    }));
  } };
})(window);
