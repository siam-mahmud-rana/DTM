/* Admin shell: auth guard, navigation, tournament selection and view routing. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, toast } = DTM.ui, api = DTM.api, L = root.DTMLogic;
  DTM.sections = DTM.sections || {};
  const S = DTM.S = { tournaments: [], tid: null, data: null, profile: null, stageId: null, branding: null };

  const IC = {
    home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 5.5a3 3 0 0 1 0 5.5M18 15c1.7.6 2.7 2.2 3 5"/>',
    gavel: '<path d="M14 4l6 6-3 3-6-6zM11 7L4 14l3 3 7-7M3 21h9"/>', pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>', monitor: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.2.3-2.3 1.6-2.3H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'
  };
  const NAV = [
    { id: "dashboard", en: "Dashboard", bn: "ড্যাশবোর্ড", ic: "home" },
    { h: "Setup · সেটআপ" },
    { id: "wizard", en: "Create Tournament", bn: "নতুন টুর্নামেন্ট তৈরি", ic: "plus" },
    { id: "setup", en: "Competition Setup", bn: "প্রতিযোগিতা সেটআপ", ic: "sliders" },
    { id: "stages", en: "Stage Management", bn: "পর্যায় ব্যবস্থাপনা", ic: "layers" },
    { id: "teams", en: "Team Management", bn: "টিম ব্যবস্থাপনা", ic: "users" },
    { id: "adjudicators", en: "Adjudicator Management", bn: "বিচারক ব্যবস্থাপনা", ic: "gavel" },
    { id: "venues", en: "Venue Management", bn: "ভেন্যু ব্যবস্থাপনা", ic: "pin" },
    { h: "Run · পরিচালনা" },
    { id: "schedule", en: "Match Schedule", bn: "ম্যাচ সূচি", ic: "cal" },
    { id: "results", en: "Round Result Entry", bn: "রাউন্ড ফলাফল এন্ট্রি", ic: "clip" },
    { id: "points", en: "Points Table", bn: "পয়েন্ট টেবিল", ic: "table" },
    { id: "smartboard", en: "Public Smartboard", bn: "পাবলিক স্মার্টবোর্ড", ic: "monitor" },
    { h: "Site · সাইট" },
    { id: "branding", en: "Branding & Theme", bn: "লোগো ও থিম", ic: "palette" },
    { id: "sponsors", en: "Sponsors & Winner", bn: "স্পন্সর ও বিজয়ী", ic: "users" }
  ];
  const NO_TOUR = new Set(["dashboard", "wizard", "branding", "sponsors"]);
  const TITLES = Object.fromEntries(NAV.filter(n => n.id).map(n => [n.id, n]));

  function drawNav(cur) {
    $("#nav").innerHTML = NAV.map(n => n.h ? `<div class="nav-h">${esc(n.h)}</div>` : `<a href="#/${n.id}" data-nav="${n.id}" class="${n.id === cur ? "active" : ""}" ${n.id === cur ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${IC[n.ic]}</svg><span>${esc(n.en)}<small class="bn">${esc(n.bn)}</small></span></a>`).join("");
  }
  const route = () => { const h = (location.hash || "#/dashboard").replace(/^#\/?/, ""); return h.split("?")[0] || "dashboard"; };
  const go = id => { if (route() === id) render(); else location.hash = "#/" + id; };

  function drawTournamentSelect() {
    const sel = $("#tourSel");
    sel.innerHTML = S.tournaments.length ? S.tournaments.map(t => `<option value="${t.id}" ${t.id === S.tid ? "selected" : ""}>${esc(t.name)}${t.status === "setup" ? " (draft)" : ""}</option>`).join("") : '<option value="">— কোনো টুর্নামেন্ট নেই / No tournament —</option>';
    sel.disabled = !S.tournaments.length;
  }
  async function refreshList() { S.tournaments = await api.listTournaments(); if (!S.tournaments.some(t => t.id === S.tid)) S.tid = S.tournaments[0] ? S.tournaments[0].id : null; drawTournamentSelect(); }
  async function refreshData() {
    S.data = S.tid ? await api.load(S.tid) : null;
    if (S.data) { if (!S.data.stages.some(s => s.id === S.stageId)) S.stageId = S.data.stages[0] ? S.data.stages[0].id : null; try { localStorage.setItem("dtm-tid", S.tid); } catch (e) { /* ignore */ } }
  }
  async function selectTournament(id, { stay } = {}) { S.tid = id; drawTournamentSelect(); await refreshData(); if (!stay) go("dashboard"); else render(); }
  /** Re-fetch everything and redraw the current page. Sections call this after changing data. */
  async function reload() { await refreshList(); await refreshData(); await render(); }

  const ctx = { S, go, reload, refreshList, refreshData, selectTournament, render: () => render(),
    stageTabs(d, section) { if (!d || d.stages.length < 2) return ""; return `<div class="tabs" role="tablist" aria-label="Stages">${d.stages.map(s => `<button class="tab ${s.id === S.stageId ? "active" : ""}" role="tab" aria-selected="${s.id === S.stageId}" data-stage="${s.id}" type="button">${esc(s.name)}</button>`).join("")}</div>`; },
    bindTabs(rootEl) { rootEl.querySelectorAll("[data-stage]").forEach(b => b.addEventListener("click", () => { S.stageId = b.dataset.stage; render(); })); },
    stage() { return S.data && S.data.stages.find(s => s.id === S.stageId) || null; },
    head(id, extra) { const n = TITLES[id]; return `<div class="page-head"><span class="eyebrow">${esc(n.bn)}</span><h1>${esc(n.en)}</h1>${extra ? `<p>${extra}</p>` : ""}</div>`; },
    needTournament() { return `<div class="card empty"><h2>কোনো টুর্নামেন্ট নির্বাচিত নেই</h2><p class="muted">No tournament selected yet. Create one with the setup wizard.</p><a class="btn btn-primary" href="#/wizard">নতুন টুর্নামেন্ট তৈরি করুন / Create Tournament</a></div>`; },
    needSetup() { return `<div class="card empty"><h2>সেটআপ সম্পূর্ণ হয়নি</h2><p class="muted">This tournament is still a draft. Finish the setup wizard first.</p><a class="btn btn-primary" href="#/wizard">সেটআপ চালিয়ে যান / Continue setup</a></div>`; }
  };

  let token = 0;
  async function render() {
    const id = TITLES[route()] ? route() : "dashboard", my = ++token, view = $("#view");
    drawNav(id); $("#sidebar").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false");
    document.title = TITLES[id].en + " | " + (S.branding && S.branding.brand_name || "Debate Tournament Manager");
    const sec = DTM.sections[id];
    if (!sec) { view.innerHTML = '<div class="card">Section not available.</div>'; return; }
    if (!NO_TOUR.has(id) && !S.data) { view.innerHTML = ctx.head(id) + ctx.needTournament(); return; }
    try { await sec.render(view, ctx); }
    catch (e) { console.error(e); if (my === token) view.innerHTML = `${ctx.head(id)}<div class="alert err"><div><strong>Error:</strong> ${esc(e.message || e)}</div></div>`; }
    if (my === token) view.focus({ preventScroll: true });
  }

  function blocked(msg, withOut) { $("#boot").hidden = true; $("#boot").className = ""; document.body.insertAdjacentHTML("beforeend", `<div class="view"><div class="card" style="max-width:640px;margin:8vh auto" id="blockedCard"><h2>${msg.title}</h2><p>${msg.body}</p>${withOut ? '<button class="btn" id="blockedOut">সাইন আউট / Sign out</button>' : ""}</div></div>`); const b = $("#blockedOut"); if (b) b.addEventListener("click", async () => { await api.auth.signOut(); location.href = "index.html"; }); }

  async function start() {
    let r; try { r = await DTM.ready; } catch (e) { return blocked({ title: "Supabase লোড হয়নি", body: esc(e.message) }); }
    if (!r.configured) return blocked({ title: "Supabase সেট করা হয়নি / Supabase is not configured", body: "assets/js/config.js ফাইলে <code>SUPABASE_URL</code> ও <code>SUPABASE_ANON_KEY</code> বসান। Set them in <code>assets/js/config.js</code> (see docs/SETUP-BN.md)." });
    const session = await api.auth.session();
    if (!session) { location.replace("index.html"); return; }
    S.profile = await api.auth.profile();
    if (!S.profile || S.profile.role !== "admin") return blocked({ title: "অ্যাডমিন অনুমতি নেই / No admin access", body: "এই অ্যাকাউন্টে admin অনুমতি নেই। প্রথম সাইন-আপ করা অ্যাকাউন্টই admin হয়; অন্যকে admin করতে docs/SETUP-BN.md দেখুন। / This account is not an admin. The first account that signs up becomes admin; see docs/SETUP-BN.md to promote another one." }, true);
    try { S.branding = await api.getBranding(); DTMTheme.apply(Object.assign({}, S.branding)); } catch (e) { /* defaults */ }
    $("#who").innerHTML = `<b>${esc(S.profile.full_name || S.profile.email)}</b>${esc(S.profile.email || "")}`;
    try { S.tid = localStorage.getItem("dtm-tid"); } catch (e) { /* ignore */ }
    await refreshList(); await refreshData();
    $("#boot").hidden = true; $("#shell").hidden = false;
    $("#tourSel").addEventListener("change", e => selectTournament(e.target.value, { stay: true }));
    $("#signOut").addEventListener("click", async () => { await api.auth.signOut(); location.href = "index.html"; });
    $("#menuBtn").addEventListener("click", () => { const o = $("#sidebar").classList.toggle("open"); $("#menuBtn").setAttribute("aria-expanded", String(o)); });
    $("#nav").addEventListener("click", () => $("#sidebar").classList.remove("open"));
    window.addEventListener("hashchange", render);
    render();
  }
  DTM.admin = ctx;
  start();
})(window);
