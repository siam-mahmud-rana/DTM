/* Create Tournament wizard:  1 Stages -> 2 Teams & format (each stage, one after another) -> 3 Adjudicators -> 4 Venues -> 5 Match generation. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, opts, errList, alertBox, confirmBox, busy, toast } = DTM.ui, api = DTM.api, L = root.DTMLogic;
  let W = fresh();
  function fresh() { return { tid: null, step: "stages", tname: "", multiple: false, count: 2, names: ["", "", ""], stageIdx: 0, adj: {}, ven: {}, mm: {}, summary: null, seen: false, choseNew: false }; }
  const STEPS = [["stages", "Stages", "পর্যায়"], ["stage_config", "Teams & Format", "টিম ও ফরম্যাট"], ["adjudicators", "Adjudicators", "বিচারক"], ["venues", "Venues", "ভেন্যু"], ["matches", "Matches", "ম্যাচ"]];

  function stepper() {
    const cur = STEPS.findIndex(s => s[0] === W.step), all = W.step === "done";
    return `<ol class="stepper" style="list-style:none;padding:0">${STEPS.map((s, i) => `<li class="step ${all || i < cur ? "done" : i === cur ? "cur" : ""}"><i>${all || i < cur ? "✓" : i + 1}</i>${s[1]} <span class="bn muted">${s[2]}</span></li>`).join("")}</ol>`;
  }
  async function setStep(ctx, step) { W.step = step; if (W.tid && step !== "done") await api.updateTournament(W.tid, { setup_step: step }); }

  /* ------------------------------------------------------------ step 1: stages */
  function stagesHTML() {
    const n = W.multiple ? W.count : 1;
    return `<div class="card"><div class="field" style="max-width:520px;margin-bottom:22px"><label for="wTname">টুর্নামেন্টের নাম / Tournament name</label><input id="wTname" type="text" maxlength="160" value="${esc(W.tname)}" placeholder="e.g. Inter-School Debate Championship 2026"></div>
      <h2 class="q bn">আপনার ডিবেট কয়টি পর্যায়ে বিভক্ত হবে?</h2>
      <label class="check" style="margin:12px 0"><input type="checkbox" id="wMulti" ${W.multiple ? "checked" : ""}><span class="bn">আমাদের একাধিক পর্যায় / Multiple Categories রয়েছে।</span></label>
      ${W.multiple ? `<div class="field" style="max-width:260px;margin-bottom:14px"><label for="wCount">কয়টি পর্যায়? / How many stages?</label><select id="wCount">${opts([{ value: 2, label: "2 stages" }, { value: 3, label: "3 stages" }], W.count)}</select></div>` : ""}
      <div style="max-width:620px">${Array.from({ length: n }, (_, i) => `<div class="stage-name-row"><b>${W.multiple ? "Stage " + (i + 1) : "Stage"}:</b><input type="text" data-sname="${i}" maxlength="120" value="${esc(W.names[i] || "")}" placeholder="${["School Level", "College Level", "University Level"][i]}" aria-label="Stage ${i + 1} name"></div>`).join("")}</div>
      <p class="hint">${W.multiple ? "প্রতিটি পর্যায় আলাদাভাবে সাজানো হবে — আলাদা টিম, গ্রুপ, বিচারক, ভেন্যু ও ফলাফল। / Each stage is configured and run separately." : "একটি পর্যায় তৈরি হবে। / One stage will be created."}</p>
      <div id="wErr"></div><div class="wiz-foot"><span></span><button class="btn btn-primary" id="wNext1" type="button">পরবর্তী / Next →</button></div></div>`;
  }
  function bindStages(root, ctx) {
    $("#wTname", root).addEventListener("input", e => { W.tname = e.target.value; });
    $("#wMulti", root).addEventListener("change", e => { W.multiple = e.target.checked; draw(root, ctx); });
    const c = $("#wCount", root); if (c) c.addEventListener("change", () => { W.count = Number(c.value); draw(root, ctx); });
    $$("[data-sname]", root).forEach(i => i.addEventListener("input", () => { W.names[Number(i.dataset.sname)] = i.value; i.classList.remove("invalid"); }));
    $("#wNext1", root).addEventListener("click", e => busy(e.currentTarget, async () => {
      const n = W.multiple ? W.count : 1, names = W.names.slice(0, n).map(L.clean), errs = [];
      if (!L.clean(W.tname)) errs.push("টুর্নামেন্টের নাম দিন / Enter the tournament name.");
      names.forEach((x, i) => { if (!x) errs.push("Stage " + (i + 1) + " এর নাম দিন / Enter a name for stage " + (i + 1) + "."); });
      if (new Set(names.map(x => x.toLowerCase())).size !== names.length) errs.push("Stage names must be different.");
      if (errs.length) { $("#wErr", root).innerHTML = errList(errs); return; }
      if (!W.tid) { const t = await api.createTournament(W.tname); W.tid = t.id; } else await api.updateTournament(W.tid, { name: L.clean(W.tname) });
      await api.saveStages(W.tid, names); await api.updateTournament(W.tid, { setup_step: "stage_config" });
      ctx.S.tid = W.tid; await ctx.refreshList(); await ctx.refreshData(); W.step = "stage_config";
      W.stageIdx = Math.max(0, ctx.S.data.stages.findIndex(s => !s.format)); draw(root, ctx);
    }));
  }

  /* ------------------------------------------------------------ step 2: each stage */
  function drawStageConfig(root, ctx) {
    const stages = ctx.S.data.stages, idx = Math.min(W.stageIdx, stages.length - 1), stage = stages[idx];
    root.innerHTML = `${stepper()}<div class="card" style="padding:14px 20px"><div class="card-head" style="margin:0"><div><span class="eyebrow">Stage ${idx + 1} of ${stages.length}</span><h2 style="margin-top:6px">${esc(stage.name)}</h2></div>
      <div class="btn-row">${stages.map((s, i) => `<span class="badge ${s.format ? "ok" : i === idx ? "gold" : ""}">${s.format ? "✓ " : ""}${esc(s.name)}</span>`).join("")}<button class="btn btn-sm" id="wBackStages" type="button">✎ Edit stage names</button></div></div></div><div id="scHost"></div>`;
    $("#wBackStages", root).addEventListener("click", () => { W.step = "stages"; W.names = ctx.S.data.stages.map(s => s.name).concat(["", "", ""]); W.multiple = stages.length > 1; W.count = Math.max(2, stages.length); draw(root, ctx); });
    DTM.StageConfig.mount($("#scHost", root), { stage, onSave: async cfg => {
      await api.configureStage(stage.id, cfg); await ctx.refreshData(); toast(`${stage.name} — সংরক্ষিত / saved`, "ok");
      if (idx + 1 < stages.length) { W.stageIdx = idx + 1; drawStageConfig(root, ctx); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else { await setStep(ctx, "adjudicators"); initLists(ctx); draw(root, ctx); }
    } });
  }

  /* ------------------------------------------------------------ steps 3 + 4: adjudicators, venues */
  function initLists(ctx) {
    const d = ctx.S.data; W.adj = {}; W.ven = {};
    d.stages.forEach(s => {
      const guess = Math.max(1, Math.min(8, Math.floor(s.team_count / 2)));
      const a = d.adjudicators.filter(x => x.stage_id === s.id), v = d.venues.filter(x => x.stage_id === s.id);
      W.adj[s.id] = { per: s.adjudicators_per_match || 1, rows: a.length ? a.map(x => ({ id: x.id, name: x.name, institution: x.institution || "", contact: x.contact || "" })) : Array.from({ length: guess }, (_, i) => ({ name: "Adjudicator " + (i + 1), institution: "", contact: "" })) };
      W.ven[s.id] = { rows: v.length ? v.map(x => ({ id: x.id, name: x.name })) : Array.from({ length: guess }, (_, i) => ({ name: "Venue " + (i + 1) })) };
    });
  }
  function listStep(kind, ctx) {
    const d = ctx.S.data, isAdj = kind === "adjudicators", store = isAdj ? W.adj : W.ven;
    return `<div class="card"><h2 class="q bn">${isAdj ? "প্রতিটি পর্যায়ে কতজন Adjudicator থাকবেন?" : "প্রতিটি পর্যায়ে কোন কোন Venue ব্যবহার হবে?"}</h2>
      <p class="hint">${isAdj ? "Each stage has its own adjudicators; they are never shared between stages. Institution and contact are optional." : "Enter the rooms/venues available for each stage. One venue can host only one match at a time."}</p></div>
      ${d.stages.map(s => { const o = store[s.id]; return `<div class="card stage-block" data-stage-block="${s.id}"><h3><span class="badge gold">Stage ${s.position}</span> ${esc(s.name)} <span class="muted small">· ${s.team_count} teams</span></h3>
        <div class="btn-row" style="margin-bottom:14px"><div class="field" style="width:200px"><label for="cnt-${s.id}">${isAdj ? "কতজন? / How many?" : "কয়টি Venue? / How many?"}</label><input id="cnt-${s.id}" data-count="${s.id}" type="number" min="${isAdj ? 0 : 1}" max="60" value="${o.rows.length}"></div>
        ${isAdj ? `<div class="field" style="width:260px"><label for="per-${s.id}">প্রতি ম্যাচে বিচারক / Judges per match</label><select id="per-${s.id}" data-per="${s.id}">${opts([1, 2, 3].map(n => ({ value: n, label: n === 1 ? "1 (single judge)" : n + " (panel)" })), o.per)}</select></div>` : ""}</div>
        <div data-rows="${s.id}">${rowsHTML(kind, s.id, o.rows)}</div>
        <button class="btn btn-sm" type="button" data-addrow="${s.id}">+ ${isAdj ? "Add Adjudicator" : "Add Venue"}</button></div>`; }).join("")}
      <div id="wErr"></div><div class="wiz-foot"><span></span><button class="btn btn-primary" id="wNextList" type="button">পরবর্তী / Next →</button></div>`;
  }
  const rowsHTML = (kind, sid, rows) => rows.map((r, i) => kind === "adjudicators"
    ? `<div class="list-row"><span class="n">${i + 1}.</span><input type="text" data-f="name" data-s="${sid}" data-i="${i}" value="${esc(r.name)}" placeholder="Adjudicator name *" maxlength="120" aria-label="Adjudicator ${i + 1} name"><input class="opt" type="text" data-f="institution" data-s="${sid}" data-i="${i}" value="${esc(r.institution)}" placeholder="Institution (optional)" maxlength="160" aria-label="Institution"><input class="opt" type="text" data-f="contact" data-s="${sid}" data-i="${i}" value="${esc(r.contact)}" placeholder="Contact (optional)" maxlength="200" aria-label="Contact"><button class="icon-btn danger" type="button" data-rm="${sid}:${i}" aria-label="Remove">✕</button></div>`
    : `<div class="list-row v"><span class="n">${i + 1}.</span><input type="text" data-f="name" data-s="${sid}" data-i="${i}" value="${esc(r.name)}" placeholder="Venue name *" maxlength="120" aria-label="Venue ${i + 1} name"><button class="icon-btn danger" type="button" data-rm="${sid}:${i}" aria-label="Remove">✕</button></div>`).join("");

  function bindList(root, ctx, kind) {
    const isAdj = kind === "adjudicators", store = isAdj ? W.adj : W.ven, label = isAdj ? "Adjudicator" : "Venue";
    const redraw = sid => { $(`[data-rows="${sid}"]`, root).innerHTML = rowsHTML(kind, sid, store[sid].rows); $(`[data-count="${sid}"]`, root).value = store[sid].rows.length; wire(); };
    function wire() {
      $$("[data-f]", root).forEach(i => { i.oninput = () => { store[i.dataset.s].rows[Number(i.dataset.i)][i.dataset.f] = i.value; i.classList.remove("invalid"); }; });
      $$("[data-rm]", root).forEach(b => { b.onclick = () => { const [s, i] = b.dataset.rm.split(":"); store[s].rows.splice(Number(i), 1); redraw(s); }; });
    }
    $$("[data-count]", root).forEach(c => c.addEventListener("change", () => { const sid = c.dataset.count, rows = store[sid].rows, n = Math.max(isAdj ? 0 : 1, Math.min(60, Number(c.value) || 0)); while (rows.length < n) rows.push(isAdj ? { name: label + " " + (rows.length + 1), institution: "", contact: "" } : { name: label + " " + (rows.length + 1) }); rows.length = Math.min(rows.length, n); redraw(sid); }));
    $$("[data-addrow]", root).forEach(b => b.addEventListener("click", () => { const sid = b.dataset.addrow, rows = store[sid].rows; rows.push(isAdj ? { name: "", institution: "", contact: "" } : { name: "" }); redraw(sid); const ins = $$(`[data-rows="${sid}"] [data-f=name]`, root); ins[ins.length - 1].focus(); }));
    $$("[data-per]", root).forEach(s => s.addEventListener("change", () => { store[s.dataset.per].per = Number(s.value); }));
    wire();
    $("#wNextList", root).addEventListener("click", e => busy(e.currentTarget, async () => {
      const errs = [], ds = ctx.S.data; let noJudges = [];
      ds.stages.forEach(s => {
        const rows = store[s.id].rows.filter(r => isAdj ? (L.clean(r.name) || L.clean(r.institution) || L.clean(r.contact)) : L.clean(r.name)); store[s.id].rows = rows;
        rows.forEach((r, i) => { if (!L.clean(r.name)) errs.push(`${s.name}: ${label} ${i + 1} needs a name.`); });
        const names = rows.map(r => L.clean(r.name).toLowerCase()).filter(Boolean); if (new Set(names).size !== names.length) errs.push(`${s.name}: duplicate ${label.toLowerCase()} names.`);
        if (!isAdj && rows.length < 1) errs.push(`${s.name}: কমপক্ষে একটি Venue লাগবে / at least one venue is required.`);
        if (isAdj && rows.length === 0) noJudges.push(s.name);
      });
      if (errs.length) { $("#wErr", root).innerHTML = errList(errs); ds.stages.forEach(s => redraw(s.id)); return; }
      if (noJudges.length && !(await confirmBox(`No adjudicators for: <b>${esc(noJudges.join(", "))}</b>. Matches will show an “unassigned” warning until you add some. Continue?`, { ok: "Continue" }))) return;
      for (const s of ds.stages) {
        if (isAdj) { await api.saveAdjudicators(s.id, store[s.id].rows); await api.updateStage(s.id, { adjudicators_per_match: store[s.id].per }); }
        else await api.saveVenues(s.id, store[s.id].rows);
      }
      await ctx.refreshData(); initLists(ctx);
      await setStep(ctx, isAdj ? "venues" : "matches"); draw(root, ctx); window.scrollTo({ top: 0, behavior: "smooth" });
    }));
  }

  /* ------------------------------------------------------------ step 5: match generation */
  function matchesHTML(ctx) {
    const d = ctx.S.data;
    return `<div class="card"><h2 class="q bn">আপনি কীভাবে Match সাজাতে চান?</h2><p class="hint">Choose for each stage. Automatic generation builds every round, match number, venue and adjudicator assignment for you.</p></div>
      ${d.stages.map(s => `<div class="card stage-block"><h3><span class="badge gold">Stage ${s.position}</span> ${esc(s.name)} <span class="muted small">· ${s.format === "knockout" ? "Knockout" : "Points Table"} · ${s.team_count} teams</span></h3>
        <div class="choices"><label class="choice"><input type="radio" name="mm-${s.id}" value="automatic" ${(W.mm[s.id] || "automatic") === "automatic" ? "checked" : ""}><div><strong>Automatic Match Generation <span class="bn">· স্বয়ংক্রিয়</span></strong><span class="d">${s.format === "knockout" ? "Complete bracket, byes and winner advancement." : "Round-robin inside each group, all rounds at once."}</span></div></label>
        <label class="choice"><input type="radio" name="mm-${s.id}" value="manual" ${W.mm[s.id] === "manual" ? "checked" : ""}><div><strong>Manual Match Generation <span class="bn">· ম্যানুয়াল</span></strong><span class="d">You pick round, teams, adjudicator and venue for every match (conflicts are checked).</span></div></label></div></div>`).join("")}
      <div id="wErr"></div><div class="wiz-foot"><span></span><button class="btn btn-primary btn-lg" id="wFinish" type="button">সেটআপ সম্পন্ন করুন / Finish setup ✓</button></div>`;
  }
  function bindMatches(root, ctx) {
    $$("input[type=radio]", root).forEach(r => r.addEventListener("change", () => { W.mm[r.name.replace("mm-", "")] = r.value; }));
    $("#wFinish", root).addEventListener("click", e => busy(e.currentTarget, async () => {
      const summary = [];
      for (const s of ctx.S.data.stages) {
        const mode = W.mm[s.id] || "automatic";
        if (mode === "automatic") { const r = await api.generateSchedule(s.id); summary.push({ stage: s.name, mode, rounds: r.rounds, matches: r.matches, warnings: r.warnings }); }
        else { await api.startManual(s.id); summary.push({ stage: s.name, mode, rounds: 0, matches: 0, warnings: [] }); }
      }
      await api.updateTournament(W.tid, { status: "active", setup_step: "done" });
      W.summary = summary; W.step = "done"; await ctx.refreshList(); await ctx.refreshData(); draw(root, ctx);
    }));
  }
  function doneHTML(ctx) {
    const url = new URL("display.html?t=" + W.tid, location.href).href;
    return `${alertBox("<strong>সেটআপ সম্পন্ন! / Setup complete.</strong> Everything is saved to Supabase.", "ok")}
      <div class="card"><h2>${esc(ctx.S.data.tournament.name)}</h2>${W.summary.map(s => `<div class="inner" style="margin-top:12px"><b>${esc(s.stage)}</b> — ${s.mode === "automatic" ? `${s.rounds} rounds · ${s.matches} matches generated` : "manual: add matches in Match Schedule"}
        ${s.warnings.length ? `<div class="alert warn" style="margin:10px 0 0"><div>⚠ <b>${s.warnings.length}</b> match${s.warnings.length > 1 ? "es have" : " has"} no (or too few) adjudicators — add adjudicators or assign manually in Match Schedule. <span class="muted">Unassigned: ${esc(s.warnings.slice(0, 8).map(w => "Match " + w.match_no).join(", "))}${s.warnings.length > 8 ? "…" : ""}</span></div></div>` : ""}</div>`).join("")}
        <div class="btn-row" style="margin-top:18px"><a class="btn btn-primary" href="#/schedule">ম্যাচ সূচি দেখুন / Match Schedule</a><a class="btn" href="#/results">ফলাফল এন্ট্রি / Result Entry</a><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">স্মার্টবোর্ড / Smartboard ↗</a></div></div>`;
  }

  /* ------------------------------------------------------------ router for the wizard */
  function draw(root, ctx) {
    if (W.step === "stages") { root.innerHTML = `${ctx.head("wizard", "ধাপে ধাপে নতুন টুর্নামেন্ট সাজান। / Set up a tournament step by step.")}${stepper()}${stagesHTML()}`; bindStages(root, ctx); return; }
    if (W.step === "stage_config") { root.innerHTML = ctx.head("wizard", "Configure each stage one after another."); const holder = document.createElement("div"); root.appendChild(holder); drawStageConfig(holder, ctx); return; }
    if (W.step === "adjudicators" || W.step === "venues") { root.innerHTML = `${ctx.head("wizard")}${stepper()}${listStep(W.step, ctx)}`; bindList(root, ctx, W.step); return; }
    if (W.step === "matches") { root.innerHTML = `${ctx.head("wizard")}${stepper()}${matchesHTML(ctx)}`; bindMatches(root, ctx); return; }
    root.innerHTML = `${ctx.head("wizard")}${stepper()}${doneHTML(ctx)}`; W.seen = true;
  }

  DTM.sections.wizard = { async render(root, ctx) {
    if (W.step === "done" && W.seen) W = fresh();
    const S = ctx.S;
    if (!W.tid && !W.choseNew) {
      const drafts = S.tournaments.filter(t => t.status === "setup");
      if (drafts.length) {
        root.innerHTML = `${ctx.head("wizard")}<div class="card"><h2>অসমাপ্ত টুর্নামেন্ট আছে / You have an unfinished tournament</h2><div class="t-list" style="margin:14px 0">${drafts.map(t => `<button class="t-pick" type="button" data-resume="${t.id}"><b>${esc(t.name)}</b><span class="muted small">Draft · created ${new Date(t.created_at).toLocaleDateString()}</span><span class="badge gold" style="align-self:flex-start">চালিয়ে যান / Continue</span></button>`).join("")}</div>
          <div class="btn-row"><button class="btn" id="wNew" type="button">+ নতুন শুরু করুন / Start a new one</button></div></div>`;
        $$("[data-resume]", root).forEach(b => b.addEventListener("click", async () => {
          S.tid = b.dataset.resume; await ctx.refreshData(); const d = S.data, t = d.tournament;
          W = fresh(); W.tid = t.id; W.tname = t.name; W.multiple = d.stages.length > 1; W.count = Math.max(2, d.stages.length); W.names = d.stages.map(s => s.name).concat(["", "", ""]);
          W.step = t.setup_step === "done" ? "matches" : t.setup_step; W.stageIdx = Math.max(0, d.stages.findIndex(s => !s.format));
          if (W.step === "stage_config" && d.stages.length && d.stages.every(s => s.format)) W.step = "adjudicators";
          if (["adjudicators", "venues"].includes(W.step)) initLists(ctx);
          if (!d.stages.length) W.step = "stages";
          draw(root, ctx);
        }));
        $("#wNew", root).addEventListener("click", () => { W = fresh(); W.choseNew = true; draw(root, ctx); });
        return;
      }
    }
    draw(root, ctx);
  } };
})(window);
