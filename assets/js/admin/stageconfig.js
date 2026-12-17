/* Reusable "configure one stage" component: total teams -> automatic/manual -> format -> editable groups/teams.
   Used by the Create Tournament wizard (once per stage) and by Competition Setup > Reconfigure. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, opts, errList } = DTM.ui, L = root.DTMLogic;

  function mount(host, { stage, onSave, onCancel, saveLabel }) {
    const st = { phase: "count", total: stage.team_count || "", mode: stage.setup_mode || "automatic", format: null, groupCount: "", perGroup: "", groups: [], errors: [], notice: "" };

    const sizeInfo = n => { let size = 1; while (size < n) size *= 2; return { size, byes: size - n, rounds: Math.log2(size) }; };
    const allocated = () => st.groups.reduce((n, g) => n + g.teams.length, 0);

    function draw() {
      host.innerHTML = st.phase === "count" ? countHTML() : st.phase === "format" ? formatHTML() : editorHTML();
      bind();
    }

    /* ---------- phase 1: total teams + mode ---------- */
    function countHTML() {
      return `<div class="card"><h2 class="q bn">আপনার মোট টিম কয়টি?</h2><p class="hint">How many teams take part in <b>${esc(stage.name)}</b>? Any number from 2 upwards is accepted.</p>
        <div class="field" style="max-width:260px;margin:14px 0 22px"><label for="scTotal">মোট টিম / Total teams</label><input id="scTotal" type="number" min="2" max="512" step="1" inputmode="numeric" value="${esc(st.total)}" placeholder="e.g. 12"></div>
        <h2 class="q bn">আপনি কীভাবে Tournament পরিচালনা করতে চান?</h2>
        <div class="choices" style="margin-top:12px">
          <label class="choice"><input type="radio" name="scMode" value="automatic" ${st.mode === "automatic" ? "checked" : ""}><div><strong>Automatic Setup <span class="bn">· স্বয়ংক্রিয়</span></strong><span class="d">System suggests the format, builds groups and allocates teams. You can still edit everything.</span></div></label>
          <label class="choice"><input type="radio" name="scMode" value="manual" ${st.mode === "manual" ? "checked" : ""}><div><strong>Manual Setup <span class="bn">· ম্যানুয়াল</span></strong><span class="d">You choose the format and type every team name yourself.</span></div></label>
        </div>
        <div id="scErr"></div>
        <div class="wiz-foot">${onCancel ? '<button class="btn" id="scCancel" type="button">বাতিল / Cancel</button>' : "<span></span>"}<button class="btn btn-primary" id="scNext" type="button">পরবর্তী / Next →</button></div></div>`;
    }

    /* ---------- phase 2: format + groups ---------- */
    function groupInputs(hintHTML) {
      const splits = L.evenSplits(st.total).filter(s => s.groups > 1 || true);
      return `<div class="row c2" style="max-width:520px;margin-top:12px"><div class="field"><label for="scGroups">কয়টি গ্রুপ? / Number of groups</label><input id="scGroups" type="number" min="1" max="64" value="${esc(st.groupCount)}"></div>
        <div class="field"><label for="scPer">প্রতি গ্রুপে কতটি টিম? / Teams per group</label><input id="scPer" type="number" min="2" max="512" value="${esc(st.perGroup)}"></div></div>
        ${hintHTML || ""}
        ${st.mode === "automatic" && splits.length ? `<div class="btn-row" style="margin-top:10px"><span class="hint">Even splits for ${st.total} teams:</span>${splits.map(s => `<button type="button" class="btn btn-sm" data-split="${s.groups}:${s.perGroup}">${s.groups} × ${s.perGroup}</button>`).join("")}</div>` : ""}`;
    }
    function formatHTML() {
      const auto = st.mode === "automatic", even = st.total % 2 === 0;
      let body = "";
      if (auto && !even) {
        body = `<div class="info bn">টিম সংখ্যা ${st.total} (বিজোড়) — তাই <b>Points Table</b> format স্বয়ংক্রিয়ভাবে নেওয়া হয়েছে। সব টিম একটি পয়েন্ট টেবিলে থাকবে (প্রতি রাউন্ডে একটি টিম Bye পাবে)।<br><span class="muted">Odd team count: Points Table was selected automatically. All ${st.total} teams are in one table; each team gets one bye.</span></div>`;
      } else {
        const fmts = auto ? [["points_table", "Group Format", "গ্রুপ ফরম্যাট — round-robin points table per group"], ["knockout", "Knockout Format", "নকআউট — bracket, losers are out"]] : [["points_table", "Points Table", "পয়েন্ট টেবিল — round-robin inside groups"], ["knockout", "Knockout", "নকআউট — bracket with byes when needed"]];
        body = `<div class="choices">${fmts.map(f => `<label class="choice"><input type="radio" name="scFmt" value="${f[0]}" ${st.format === f[0] ? "checked" : ""}><div><strong>${f[1]}</strong><span class="d">${f[2]}</span></div></label>`).join("")}</div>`;
        if (st.format === "points_table") body += `<div id="scGroupBox">${groupInputs(`<p class="hint" id="scSplitHint" style="margin-top:8px"></p>`)}</div>`;
        if (st.format === "knockout") { const k = sizeInfo(st.total); body += `<div class="info">Knockout bracket for ${st.total} teams: ${k.rounds} round${k.rounds > 1 ? "s" : ""}${k.byes ? `, ${k.byes} bye${k.byes > 1 ? "s" : ""} (top seeds advance automatically)` : ", no byes needed"}.</div>`; }
      }
      return `<div class="card"><h2 class="q bn">${auto ? "ফরম্যাট নির্বাচন করুন" : "প্রতিযোগিতার ফরম্যাট"}</h2><p class="hint">${esc(stage.name)} · ${st.total} teams · ${auto ? "Automatic" : "Manual"} setup</p><div style="margin-top:12px">${body}</div><div id="scErr"></div>
        <div class="wiz-foot"><button class="btn" id="scBack" type="button">← আগের ধাপ / Back</button><button class="btn btn-primary" id="scNext" type="button">${st.format === "knockout" || (auto && !even) ? "টিম তালিকা দেখুন / Continue" : "গ্রুপ তৈরি করুন / Create groups"} →</button></div></div>`;
    }

    /* ---------- phase 3: editor ---------- */
    function counterHTML() { const a = allocated(), ok = a === st.total; return `<span class="badge ${ok ? "ok" : "warn"}" id="scCount">Allocated ${a} / ${st.total}</span>`; }
    function editorHTML() {
      const auto = st.mode === "automatic";
      let body = "";
      if (st.format === "points_table") {
        body = `<div class="group-cards">${st.groups.map((g, gi) => `<div class="gcard" data-g="${gi}"><div class="gcard-head"><input type="text" data-gname="${gi}" value="${esc(g.name)}" aria-label="Group name" maxlength="60"><span class="badge">${g.teams.length}</span></div>
          ${g.teams.map((t, ti) => `<div class="trow ${st.groups.length > 1 ? "" : "nomove"}"><span class="n">${ti + 1}.</span><input type="text" data-tname="${gi}:${ti}" value="${esc(t)}" placeholder="Team name" maxlength="120" aria-label="Team ${ti + 1} of ${esc(g.name)}">
            ${st.groups.length > 1 ? `<select data-move="${gi}:${ti}" aria-label="Move to group">${opts(st.groups.map((x, i) => ({ value: i, label: x.name })), gi)}</select>` : ""}
            ${!auto ? `<button class="icon-btn danger" type="button" data-del="${gi}:${ti}" aria-label="Remove team" title="Remove">✕</button>` : '<span></span>'}</div>`).join("")}
          ${!auto ? `<button class="btn btn-sm btn-ghost" type="button" data-add="${gi}">+ টিম যোগ / Add team</button>` : ""}</div>`).join("")}</div>`;
      } else {
        const g = st.groups[0], k = sizeInfo(g.teams.length);
        body = `<div class="info">Seed order = list order. Seed 1 and 2 are placed in opposite halves of the bracket. ${k.byes ? `With ${g.teams.length} teams there will be ${k.byes} bye${k.byes > 1 ? "s" : ""}: the top ${k.byes} seed${k.byes > 1 ? "s" : ""} skip round 1.` : "No byes needed."}</div>
          <div class="gcard" style="max-width:640px">${g.teams.map((t, ti) => `<div class="trow" style="grid-template-columns:34px 1fr auto auto auto"><span class="n">#${ti + 1}</span><input type="text" data-tname="0:${ti}" value="${esc(t)}" placeholder="Team name" maxlength="120" aria-label="Seed ${ti + 1}">
            <button class="icon-btn" type="button" data-up="${ti}" aria-label="Move up" ${ti === 0 ? "disabled" : ""}>↑</button><button class="icon-btn" type="button" data-down="${ti}" aria-label="Move down" ${ti === g.teams.length - 1 ? "disabled" : ""}>↓</button>
            ${!auto ? `<button class="icon-btn danger" type="button" data-del="0:${ti}" aria-label="Remove team">✕</button>` : "<span></span>"}</div>`).join("")}
          ${!auto ? `<button class="btn btn-sm btn-ghost" type="button" data-add="0">+ টিম যোগ / Add team</button>` : ""}</div>`;
      }
      return `<div class="card"><div class="card-head"><div><h2 class="q bn">${auto ? "টিমের নাম ও গ্রুপ সম্পাদনা করুন" : "টিমের নাম লিখুন"}</h2><p class="hint" style="margin:0">${esc(stage.name)} · ${st.format === "knockout" ? "Knockout" : "Points Table"} · declared total ${st.total}</p></div>
        <div class="btn-row">${counterHTML()}${auto ? '<button class="btn btn-sm" type="button" id="scShuffle">🔀 Shuffle teams</button>' : ""}</div></div>
        ${st.notice ? `<div class="info">${esc(st.notice)}</div>` : ""}${body}<div id="scErr" style="margin-top:14px"></div>
        <div class="wiz-foot"><button class="btn" id="scBack" type="button">← আগের ধাপ / Back</button><button class="btn btn-primary" id="scSave" type="button">${esc(saveLabel || "সংরক্ষণ করে পরবর্তী / Save & continue")} →</button></div></div>`;
    }

    /* ---------- behaviour ---------- */
    const showErr = errs => { const b = $("#scErr", host); if (b) b.innerHTML = errs.length ? errList(errs) : ""; };
    function buildGroups() {
      const total = st.total, auto = st.mode === "automatic";
      if (st.format === "knockout") { st.groups = [{ name: "All Teams", teams: auto ? L.defaultTeamNames(total) : Array(total).fill("") }]; return; }
      if (auto && total % 2 === 1) { st.groups = [{ name: "All Teams", teams: L.defaultTeamNames(total) }]; return; }
      if (auto) st.groups = L.allocateGroups(L.defaultTeamNames(total), st.groupCount, st.perGroup);
      else st.groups = Array.from({ length: st.groupCount }, (_, i) => ({ name: L.groupName(i), teams: Array(st.perGroup).fill("") }));
      st.notice = !auto && st.groupCount * st.perGroup !== total ? `Groups × teams = ${st.groupCount * st.perGroup}, but you declared ${total}. Add or remove teams so that the total matches.` : "";
    }
    function bind() {
      const next = $("#scNext", host), back = $("#scBack", host);
      if (st.phase === "count") {
        $("#scTotal", host).addEventListener("input", e => { st.total = e.target.value === "" ? "" : Number(e.target.value); });
        $$("[name=scMode]", host).forEach(r => r.addEventListener("change", () => { st.mode = r.value; }));
        const c = $("#scCancel", host); if (c) c.addEventListener("click", onCancel);
        next.addEventListener("click", () => {
          const n = Number(st.total); if (!Number.isInteger(n) || n < 2 || n > 512) { showErr(["কমপক্ষে ২টি টিম দিন (সর্বোচ্চ ৫১২) / Enter a whole number of teams between 2 and 512."]); $("#scTotal", host).classList.add("invalid"); return; }
          st.total = n; st.format = null; st.groupCount = ""; st.perGroup = "";
          if (st.mode === "automatic" && n % 2 === 1) st.format = "points_table";
          st.phase = "format"; draw();
        });
      } else if (st.phase === "format") {
        back.addEventListener("click", () => { st.phase = "count"; draw(); });
        $$("[name=scFmt]", host).forEach(r => r.addEventListener("change", () => { st.format = r.value; if (r.value === "points_table" && st.mode === "automatic") { const sp = L.evenSplits(st.total); const pick = sp.find(s => s.groups === 2) || sp[0]; if (pick && !st.groupCount) { st.groupCount = pick.groups; st.perGroup = pick.perGroup; } } draw(); hintSplit(); }));
        const g = $("#scGroups", host), p = $("#scPer", host);
        if (g && p) {
          g.addEventListener("input", () => { st.groupCount = g.value === "" ? "" : Number(g.value); if (st.groupCount > 0 && st.total % st.groupCount === 0) { st.perGroup = st.total / st.groupCount; p.value = st.perGroup; } hintSplit(); });
          p.addEventListener("input", () => { st.perGroup = p.value === "" ? "" : Number(p.value); if (st.perGroup > 0 && st.total % st.perGroup === 0) { st.groupCount = st.total / st.perGroup; g.value = st.groupCount; } hintSplit(); });
          $$("[data-split]", host).forEach(b => b.addEventListener("click", () => { const [a, c] = b.dataset.split.split(":").map(Number); st.groupCount = a; st.perGroup = c; g.value = a; p.value = c; hintSplit(); }));
          hintSplit();
        }
        next.addEventListener("click", () => {
          if (!st.format) { showErr(["একটি ফরম্যাট বাছাই করুন / Choose a format."]); return; }
          if (st.format === "points_table" && !(st.mode === "automatic" && st.total % 2 === 1)) {
            const gc = Number(st.groupCount), pg = Number(st.perGroup), errs = [];
            if (!Number.isInteger(gc) || gc < 1 || gc > 64) errs.push("Enter the number of groups (1–64).");
            if (!Number.isInteger(pg) || pg < 2) errs.push("Each group needs at least 2 teams.");
            if (!errs.length && st.mode === "automatic" && gc * pg !== st.total) errs.push(`${gc} groups × ${pg} teams = ${gc * pg}, but the total is ${st.total}. Choose numbers whose product is ${st.total}.`);
            if (!errs.length && st.mode === "manual" && gc * pg > st.total + 40) errs.push("Too many team slots for the declared total.");
            if (errs.length) { showErr(errs); return; }
            st.groupCount = gc; st.perGroup = pg;
          }
          buildGroups(); st.phase = "editor"; draw();
        });
      } else {
        back.addEventListener("click", () => { st.phase = "format"; draw(); });
        const upd = () => { const c = $("#scCount", host); if (c) { const ok = allocated() === st.total; c.className = "badge " + (ok ? "ok" : "warn"); c.textContent = `Allocated ${allocated()} / ${st.total}`; } };
        $$("[data-tname]", host).forEach(i => i.addEventListener("input", () => { const [g, t] = i.dataset.tname.split(":").map(Number); st.groups[g].teams[t] = i.value; i.classList.remove("invalid"); }));
        $$("[data-gname]", host).forEach(i => i.addEventListener("input", () => { st.groups[Number(i.dataset.gname)].name = i.value; }));
        $$("[data-move]", host).forEach(s => s.addEventListener("change", () => { const [g, t] = s.dataset.move.split(":").map(Number), to = Number(s.value); const [name] = st.groups[g].teams.splice(t, 1); st.groups[to].teams.push(name); draw(); }));
        $$("[data-del]", host).forEach(b => b.addEventListener("click", () => { const [g, t] = b.dataset.del.split(":").map(Number); st.groups[g].teams.splice(t, 1); draw(); }));
        $$("[data-add]", host).forEach(b => b.addEventListener("click", () => { st.groups[Number(b.dataset.add)].teams.push(""); draw(); const ins = $$("[data-tname]", host); if (ins.length) ins[ins.length - 1].focus(); }));
        $$("[data-up]", host).forEach(b => b.addEventListener("click", () => { const i = Number(b.dataset.up), a = st.groups[0].teams;[a[i - 1], a[i]] = [a[i], a[i - 1]]; draw(); }));
        $$("[data-down]", host).forEach(b => b.addEventListener("click", () => { const i = Number(b.dataset.down), a = st.groups[0].teams;[a[i + 1], a[i]] = [a[i], a[i + 1]]; draw(); }));
        const sh = $("#scShuffle", host); if (sh) sh.addEventListener("click", () => {
          if (st.format === "knockout") st.groups[0].teams = L.shuffled(st.groups[0].teams);
          else { const sizes = st.groups.map(g => g.teams.length), all = L.shuffled(st.groups.flatMap(g => g.teams)); let k = 0; st.groups.forEach((g, i) => { g.teams = all.slice(k, k + sizes[i]); k += sizes[i]; }); }
          draw();
        });
        $("#scSave", host).addEventListener("click", async e => {
          const cfg = { team_count: st.total, setup_mode: st.mode, format: st.format, group_count: st.format === "points_table" ? st.groups.length : null, teams_per_group: st.format === "points_table" ? Number(st.perGroup) || null : null, groups: st.groups.map(g => ({ name: L.clean(g.name), teams: g.teams.map(L.clean) })) };
          const errs = L.validateStageTeams({ teamCount: st.total, format: st.format, groups: cfg.groups });
          showErr(errs); $$("[data-tname]", host).forEach(i => { if (!L.clean(i.value)) i.classList.add("invalid"); });
          if (errs.length) { upd(); return; }
          await DTM.ui.busy(e.currentTarget, () => onSave(cfg));
        });
      }
    }
    function hintSplit() {
      const h = $("#scSplitHint", host); if (!h) return; const g = Number(st.groupCount), p = Number(st.perGroup);
      if (!g || !p) { h.textContent = ""; return; }
      const prod = g * p; h.className = "hint"; h.style.color = prod === st.total || st.mode === "manual" ? "" : "var(--warn)";
      h.textContent = `${g} × ${p} = ${prod}` + (prod === st.total ? " ✓" : ` (total declared: ${st.total})`);
    }
    draw();
  }
  DTM.StageConfig = { mount };
})(window);
