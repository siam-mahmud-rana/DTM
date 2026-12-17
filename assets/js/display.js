/* Public smartboard: standings of every stage side by side. Refreshes on database changes (Realtime) and every 20 s. */
(function () {
  "use strict";
  const DTM = window.DTM, { esc, $ } = DTM.ui, api = DTM.api;
  const board = $("#board"); let tid = new URLSearchParams(location.search).get("t"), data = null, failing = false;
  const msg = (t, b) => { board.className = "bd-grid"; board.innerHTML = `<div class="msg card"><h2>${t}</h2><p class="muted">${b}</p></div>`; };

  function draw() {
    if (!data) return; const d = data;
    $("#tName").textContent = d.tournament.name;
    const stages = d.stages.filter(s => s.format);
    if (!stages.length) return msg("টুর্নামেন্ট প্রস্তুত হচ্ছে…", "The tournament is still being set up.");
    board.className = "bd-grid cols-" + Math.min(3, stages.length);
    board.innerHTML = stages.map(s => {
      const prog = DTM.render.progressLabel(d, s), done = s.status === "completed";
      let inner;
      if (s.format === "knockout") inner = DTM.render.knockoutRounds(d, s);
      else inner = `<div class="groups-grid">${DTM.render.stageStandings(d, s).map(g => DTM.render.standingsTable(g)).join("")}</div>`;
      return `<section class="bd-stage" aria-label="${esc(s.name)}"><header><h2>${esc(s.name)}</h2>${prog ? `<span class="chip ${done ? "gold" : ""}">${esc(prog)}</span>` : ""}</header>${inner}</section>`;
    }).join("");
    document.title = d.tournament.name + " | Smartboard";
  }
  const stamp = ok => { const t = new Date(); $("#upd").textContent = ok ? t.toLocaleTimeString() : ""; $("#liveDot").classList.toggle("off", !ok); $("#liveTxt").textContent = ok ? "LIVE" : "RECONNECTING…"; };
  async function refresh() {
    try {
      if (!tid) { const list = await api.listTournaments(); const t = list.find(x => x.status === "active") || list[0]; if (!t) return msg("কোনো টুর্নামেন্ট নেই", "No public tournament yet."); tid = t.id; }
      const d = await api.load(tid, { publicOnly: true });
      if (!d) { stamp(false); return msg("টুর্নামেন্টটি পাওয়া যায়নি", "This tournament does not exist or is private."); }
      data = d; failing = false; draw(); stamp(true); await DTM.extras.update(d);
    } catch (e) { console.error(e); failing = true; stamp(false); if (!data) msg("লোড করা যায়নি", esc(e.message)); }
  }
  (async function start() {
    let r; try { r = await DTM.ready; } catch (e) { return msg("Supabase লোড হয়নি", esc(e.message)); }
    if (!r.configured) return msg("Supabase সেট করা হয়নি", "Set SUPABASE_URL and SUPABASE_ANON_KEY in assets/js/config.js.");
    try { const b = await api.getBranding(); DTMTheme.apply(b); } catch (e) { /* defaults */ }
    await refresh(); api.subscribe(refresh); setInterval(refresh, 20000);
    $("#fs").addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); });
    document.addEventListener("keydown", e => { if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey) $("#fs").click(); });
  })();
})();
