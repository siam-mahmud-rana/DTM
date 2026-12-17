/* Dashboard: tournament list, overall progress and the next action for every stage. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $$, confirmBox, busy, toast } = DTM.ui, api = DTM.api, L = root.DTMLogic;
  const statusBadge = s => ({ setup: '<span class="badge warn">Draft</span>', active: '<span class="badge gold">Live</span>', completed: '<span class="badge ok">Completed</span>' }[s] || "");

  function nextAction(d, s) {
    if (!s.format) return { text: "টিম ও ফরম্যাট সেট করুন / Finish team setup", href: "#/wizard" };
    const ms = d.matches.filter(m => m.stage_id === s.id && !m.is_bye);
    if (!d.rounds.some(r => r.stage_id === s.id)) return { text: s.match_mode === "manual" ? "ম্যাচ যোগ করুন / Add matches" : "ম্যাচ তৈরি করুন / Generate schedule", href: "#/schedule" };
    if (s.status === "completed") return { text: "পয়েন্ট টেবিল দেখুন / View final table", href: "#/points" };
    const open = d.rounds.filter(r => r.stage_id === s.id).sort((a, b) => a.round_no - b.round_no).find(r => r.status !== "completed");
    return { text: `${open ? open.name : "Round"} এর ফলাফল দিন / Enter ${open ? open.name : ""} results`, href: "#/results", done: ms.filter(m => d.results.has(m.id)).length, total: ms.length };
  }

  DTM.sections.dashboard = { async render(root, ctx) {
    const S = ctx.S, d = S.data;
    let html = ctx.head("dashboard", "আপনার টুর্নামেন্টের সারসংক্ষেপ ও পরবর্তী কাজ। / Overview of your tournaments and what to do next.");
    if (d && d.tournament.status !== "setup") {
      const real = d.matches.filter(m => !m.is_bye), done = real.filter(m => d.results.has(m.id)).length, url = new URL("display.html?t=" + d.tournament.id, location.href).href;
      html += `<div class="card"><div class="card-head"><div><span class="eyebrow">${statusBadge(d.tournament.status).replace(/<[^>]+>/g, "")}</span><h2 style="margin-top:6px">${esc(d.tournament.name)}</h2></div><div class="btn-row"><a class="btn btn-primary" href="#/results">Round Result Entry</a><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Public Smartboard ↗</a></div></div>
        <div class="stats"><div class="stat"><strong>${d.stages.length}</strong><span>Stages</span></div><div class="stat"><strong>${d.teams.length}</strong><span>Teams</span></div><div class="stat"><strong>${d.adjudicators.length}</strong><span>Adjudicators</span></div><div class="stat"><strong>${d.venues.length}</strong><span>Venues</span></div><div class="stat"><strong>${done}/${real.length}</strong><span>Results entered</span></div></div>
        <div class="t-list">${d.stages.map(s => { const a = nextAction(d, s); return `<div class="t-pick" style="cursor:default"><div class="btn-row" style="justify-content:space-between"><b>${esc(s.name)}</b><span class="badge ${s.status === "completed" ? "ok" : s.status === "scheduled" ? "gold" : ""}">${esc(s.status)}</span></div>
          <span class="muted small">${s.format === "knockout" ? "Knockout" : s.format ? "Points Table" : "Not configured"} · ${s.team_count} teams · ${DTM.render.progressLabel(d, s) || "no rounds yet"}</span><a class="btn btn-sm" href="${a.href}" style="align-self:flex-start;margin-top:4px">${esc(a.text)} →</a></div>`; }).join("")}</div></div>`;
    } else if (d && d.tournament.status === "setup") {
      html += `<div class="alert warn"><div><b>${esc(d.tournament.name)}</b> এর সেটআপ অসমাপ্ত / is still a draft. <a href="#/wizard">সেটআপ চালিয়ে যান / Continue setup →</a></div></div>`;
    }
    html += `<div class="card"><div class="card-head"><h2>সব টুর্নামেন্ট / All tournaments</h2><a class="btn btn-primary btn-sm" href="#/wizard">+ Create Tournament</a></div>`;
    html += S.tournaments.length ? `<div class="t-list">${S.tournaments.map(t => `<div class="t-pick ${t.id === S.tid ? "active" : ""}"><div class="btn-row" style="justify-content:space-between">${statusBadge(t.status)}<span class="muted small">${new Date(t.created_at).toLocaleDateString()}</span></div><b>${esc(t.name)}</b>
      <div class="btn-row"><button class="btn btn-sm" type="button" data-open="${t.id}">${t.id === S.tid ? "✓ নির্বাচিত / Selected" : "নির্বাচন / Open"}</button><button class="btn btn-sm btn-danger" type="button" data-del="${t.id}" data-name="${esc(t.name)}">মুছুন / Delete</button></div></div>`).join("")}</div>`
      : `<div class="empty"><p class="muted">এখনো কোনো টুর্নামেন্ট নেই। / No tournaments yet.</p><a class="btn btn-primary" href="#/wizard">প্রথম টুর্নামেন্ট তৈরি করুন / Create your first tournament</a></div>`;
    html += "</div>"; root.innerHTML = html;
    $$("[data-open]", root).forEach(b => b.addEventListener("click", () => ctx.selectTournament(b.dataset.open, { stay: true })));
    $$("[data-del]", root).forEach(b => b.addEventListener("click", async () => {
      if (!(await confirmBox(`<b>${esc(b.dataset.name)}</b> এবং এর সব টিম, ম্যাচ ও ফলাফল স্থায়ীভাবে মুছে যাবে।<br>Permanently delete this tournament with all its teams, matches and results?`, { danger: true, ok: "হ্যাঁ, মুছুন / Delete" }))) return;
      await busy(b, async () => { await api.deleteTournament(b.dataset.del); toast("মুছে ফেলা হয়েছে / Deleted", "ok"); await ctx.reload(); });
    }));
  } };
})(window);
