/* Points Table (admin view) + Public Smartboard link page. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, toast } = DTM.ui, L = root.DTMLogic;

  DTM.sections.points = { async render(root, ctx) {
    const d = ctx.S.data; if (d.tournament.status === "setup") { root.innerHTML = ctx.head("points") + ctx.needSetup(); return; }
    const s = ctx.stage(), t = d.tournament;
    let body;
    if (s.format === "knockout") {
      const champ = L.champion(d.matches.filter(m => m.stage_id === s.id), d.rounds.filter(r => r.stage_id === s.id), d.results, d.teams.filter(x => x.stage_id === s.id));
      body = `<div class="card"><div class="card-head"><h2>${esc(s.name)} — Knockout bracket</h2>${champ ? `<span class="badge gold">🏆 ${esc(champ.name)}</span>` : ""}</div>${DTM.render.knockoutRounds(d, s)}</div>`;
    } else {
      const st = DTM.render.stageStandings(d, s);
      body = `<div class="card"><div class="card-head"><h2>${esc(s.name)}</h2><span class="muted small">Win = ${t.points_win} pt · Loss = ${t.points_loss} pt · updates automatically</span></div><div class="groups-grid">${st.map(g => DTM.render.standingsTable(g)).join("")}</div></div>`;
    }
    root.innerHTML = ctx.head("points", "ফলাফল জমা বা সম্পাদনা করলে টেবিল নিজে থেকে হালনাগাদ হয়। / Standings recalculate whenever a result is saved or edited.") + ctx.stageTabs(d) + body; ctx.bindTabs(root);
  } };

  DTM.sections.smartboard = { async render(root, ctx) {
    const d = ctx.S.data, t = d.tournament, url = new URL("display.html?t=" + t.id, location.href).href;
    root.innerHTML = `${ctx.head("smartboard", "প্রজেক্টরের জন্য পূর্ণ-পর্দার ল্যান্ডস্কেপ ডিসপ্লে — ফলাফল সেভ হলেই নিজে থেকে হালনাগাদ। / A full-screen landscape display for the projector. It updates by itself when results change.")}
      ${t.is_public ? "" : `<div class="alert warn"><div>এই টুর্নামেন্ট <b>Private</b> — শুধু লগইন করা অ্যাডমিন দেখতে পাবে। Competition Setup এ Public করুন। / This tournament is private; switch it to Public in Competition Setup so the link works for everyone.</div></div>`}
      <div class="card"><h2>Public link</h2><div class="btn-row" style="margin-top:10px"><input id="sbUrl" type="text" readonly value="${esc(url)}" style="flex:1;min-width:260px" aria-label="Smartboard link"><button class="btn" id="copy" type="button">কপি / Copy</button><a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener">Open Smartboard ↗</a></div>
        <p class="hint" style="margin-top:10px">Open it on the projector computer and press <b>F11</b> (or the full-screen button on the page).</p></div>
      <div class="card"><h2>Live preview</h2><div style="position:relative;aspect-ratio:16/9;border:1px solid var(--line);border-radius:calc(var(--radius) * .6);overflow:hidden;margin-top:12px"><iframe title="Smartboard preview" src="${esc(url)}" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div></div>`;
    $("#copy", root).addEventListener("click", async () => { try { await navigator.clipboard.writeText(url); } catch (e) { $("#sbUrl", root).select(); document.execCommand("copy"); } toast("লিংক কপি হয়েছে / Link copied", "ok"); });
  } };
})(window);
