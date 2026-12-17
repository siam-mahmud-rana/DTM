/* Public board extras: sponsor strip (admin can upload) and the champion congratulation screen. */
(function () {
  "use strict";
  const DTM = window.DTM, { esc, $ } = DTM.ui, api = DTM.api;
  let branding = {}, champ = null, admin = null, sig = "", timers = [];

  /* Champion of the LAST stage: knockout final winner, or top of a completed single-group table. */
  function findChampion(d) {
    const s = d.stages.slice().sort((a, b) => b.position - a.position)[0];
    if (!s || !s.format) return null;
    let id = null, key = "";
    if (s.format === "knockout") {
      const last = d.rounds.filter(r => r.stage_id === s.id).sort((a, b) => b.round_no - a.round_no)[0];
      const ms = last ? d.matches.filter(m => m.round_id === last.id && !m.is_bye) : [];
      const res = ms.length === 1 && d.results.get(ms[0].id);
      if (res) { id = res.winner_team_id; key = ms[0].id; }
    } else if (s.status === "completed") {
      const g = DTM.render.stageStandings(d, s);
      const top = g.length === 1 && g[0].rows[0];
      const team = top && d.teams.find(t => t.stage_id === s.id && t.name === top.name);
      if (team) { id = team.id; key = s.id; }
    }
    const team = id && d.teams.find(t => t.id === id);
    return team ? { id, team: team.name, key: key + ":" + id } : null;
  }
  const sponsors = () => Array.isArray(branding.sponsors) ? branding.sponsors : [];
  const owner = () => champ ? ((branding.team_owners || {})[champ.id] || "") : "";
  const logos = list => list.map(s => `<img src="${esc(s.url)}" alt="${esc(s.name)}" title="${esc(s.name)}">`).join("");

  function draw() {
    const next = JSON.stringify([sponsors(), champ, owner(), admin]);
    if (next === sig) return; sig = next;
    const list = sponsors();
    const items = list.map((s, i) => `<figure><img src="${esc(s.url)}" alt="${esc(s.name)}"><figcaption>${esc(s.name)}</figcaption>${admin ? `<button type="button" data-del="${i}">Remove</button>` : ""}</figure>`).join("");
    const tools = !admin ? "" : `<div class="sp-tools">
      <label class="btn btn-primary">Upload sponsor logo<input id="spFile" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden></label>
      ${champ ? `<input id="ownName" type="text" maxlength="80" placeholder="Owner of ${esc(champ.team)}" value="${esc(owner())}" aria-label="Champion team owner name"><button type="button" class="btn" id="ownSave">Save owner name</button>` : ""}
      <span class="muted">PNG, JPG or WebP, up to 2 MB</span></div>`;
    const el = $("#sponsors");
    el.hidden = !admin && !list.length && !champ;
    el.innerHTML = `<header><h2>Our sponsors</h2>${champ ? `<button type="button" class="btn" id="cgOpen">Show congratulations</button>` : ""}</header>
      <div class="sp-list">${items || `<p class="muted">No sponsor logos yet.</p>`}</div>${tools}<p id="spMsg" role="status"></p>`;
  }

  function type(el, text, delay) {
    const chars = Array.from(new Intl.Segmenter().segment(text), x => x.segment); /* keeps Bangla conjuncts intact */
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = text; return 0; }
    el.textContent = "";
    chars.forEach((c, i) => timers.push(setTimeout(() => { el.textContent += c; }, delay + i * 90)));
    return delay + chars.length * 90 + 300;
  }
  function close() {
    timers.forEach(clearTimeout); timers = [];
    const o = $("#congrats"); o.hidden = true; o.querySelector("video").pause();
  }
  function open() {
    if (!champ) return; close();
    const o = $("#congrats"), v = o.querySelector("video"), list = sponsors(), half = Math.ceil(list.length / 2);
    o.hidden = false; v.currentTime = 0; v.play().catch(() => {});
    $("#cgLeft").innerHTML = logos(list.slice(0, half)); $("#cgRight").innerHTML = logos(list.slice(half));
    $("#cgOwner").textContent = ""; $("#cgTeam").textContent = "";
    let t = type($("#cgHead"), "Congratulations", 500);
    if (owner()) { t = type($("#cgOwner"), owner(), t); type($("#cgTeam"), "Owner of " + champ.team, t); }
    else type($("#cgOwner"), champ.team, t);
  }

  async function update(d) {
    try { branding = await api.getBranding(); } catch (e) { /* keep last */ }
    if (admin === null) { try { const p = await api.auth.profile(); admin = !!p && p.role === "admin"; } catch (e) { admin = false; } }
    const before = champ && champ.key; champ = findChampion(d); draw();
    if (!champ) return close();
    /* Opens by itself once per final result on each screen. */
    let seen = null; try { seen = localStorage.getItem("dtm-champ"); } catch (e) { /* ignore */ }
    if (champ.key !== before && champ.key !== seen) { open(); try { localStorage.setItem("dtm-champ", champ.key); } catch (e) { /* ignore */ } }
  }

  async function change(make) {
    try { $("#spMsg").textContent = "Saving…"; branding = await api.getBranding(); await make(); sig = ""; draw(); }
    catch (e) { $("#spMsg").textContent = e.message; }
  }
  document.addEventListener("change", e => {
    if (e.target.id !== "spFile") return; const files = Array.from(e.target.files);
    change(async () => {
      for (const f of files) {
        const url = await api.uploadLogo(f, "sponsor");
        branding = await api.saveBranding({ sponsors: sponsors().concat({ name: f.name.replace(/\.[^.]+$/, ""), url }) });
      }
    });
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "cgOpen") open();
    else if (b.id === "cgClose") close();
    else if (b.id === "ownSave") { const name = $("#ownName").value.trim(); change(async () => { branding = await api.saveBranding({ team_owners: Object.assign({}, branding.team_owners, { [champ.id]: name }) }); }); }
    else if (b.dataset.del !== undefined) {
      const s = sponsors()[+b.dataset.del];
      change(async () => { branding = await api.saveBranding({ sponsors: sponsors().filter(x => x.url !== s.url) }); await api.removeLogoFile(s.url); });
    }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#congrats").hidden) close(); });
  DTM.extras = { update };
})();
