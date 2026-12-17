/* Admin: sponsor logos, and the manual winner appreciation shown on the public board. */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, toast } = DTM.ui, api = DTM.api;

  DTM.sections.sponsors = { async render(rootEl, ctx) {
    const b = await api.getBranding(), list = Array.isArray(b.sponsors) ? b.sponsors : [], c = b.champion;
    const d = ctx.S.data;
    const groups = !d ? "" : d.stages.slice().sort((x, y) => y.position - x.position).map(s => `<optgroup label="${esc(s.name)}">${d.teams.filter(t => t.stage_id === s.id).map(t => `<option value="${esc(t.name)}" ${c && c.team === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</optgroup>`).join("");

    rootEl.innerHTML = `${ctx.head("sponsors")}
      <div class="card"><h2>Winner appreciation</h2>
        <p class="hint">${c ? `Now showing on the public website: <b>${esc(c.team)}</b> ${esc(c.segment || "")}` : "Nothing is showing on the public website."}</p>
        <div class="field"><label for="winSeg">Segment</label><input id="winSeg" type="text" maxlength="60" list="segList" placeholder="School Level, College Level…" value="${esc(c && c.segment || "")}"><datalist id="segList"><option value="School Level"><option value="College Level"><option value="University Level"></datalist></div>
        <div class="field"><label for="winTeam">Winner team</label><select id="winTeam"><option value="">Select the winner</option>${groups}</select></div>
        <div class="field"><label for="winOwner">Team owner name</label><input id="winOwner" type="text" maxlength="80" value="${esc(c ? c.owner : "")}"></div>
        <p><button type="button" class="btn btn-primary" id="winShow">Show appreciation</button> <button type="button" class="btn" id="winHide" ${c ? "" : "disabled"}>Hide appreciation</button></p>
      </div>
      <div class="card" style="margin-top:16px"><h2>Sponsor logos</h2><p class="hint">PNG, JPG or WebP, up to 2 MB each.</p>
        <p><input id="spFile" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="Upload sponsor logos"></p>
        <div style="display:flex;flex-wrap:wrap;gap:16px">${list.map((s, i) => `<div class="center"><img src="${esc(s.url)}" alt="${esc(s.name)}" style="height:64px;max-width:160px;object-fit:contain;display:block;margin:0 auto 6px"><button type="button" class="btn btn-sm" data-del="${i}">Remove</button></div>`).join("") || `<p class="muted">No sponsor logos yet.</p>`}</div>
      </div>`;

    const save = async (make, done) => {
      try { await make(); toast(done, "ok"); await ctx.render(); }
      catch (e) { toast(e.message, "err"); }
    };
    $("#winShow").addEventListener("click", () => {
      const team = $("#winTeam").value, owner = $("#winOwner").value.trim(), segment = $("#winSeg").value.trim();
      if (!segment) return toast("Choose or type the segment first.", "err");
      if (!team) return toast("Select the winner team first.", "err");
      save(() => api.saveBranding({ champion: { segment, team, owner, shown_at: Date.now() } }), "Appreciation sent to the public website.");
    });
    $("#winHide").addEventListener("click", () => save(() => api.saveBranding({ champion: null }), "Appreciation hidden."));
    $("#spFile").addEventListener("change", e => {
      const files = Array.from(e.target.files);
      save(async () => {
        let all = list;
        for (const f of files) {
          all = all.concat({ name: f.name.replace(/\.[^.]+$/, ""), url: await api.uploadLogo(f, "sponsor") });
          await api.saveBranding({ sponsors: all });
        }
      }, "Sponsor logos uploaded.");
    });
    $$("[data-del]", rootEl).forEach(btn => btn.addEventListener("click", () => {
      const s = list[+btn.dataset.del];
      save(async () => { await api.saveBranding({ sponsors: list.filter(x => x !== s) }); await api.removeLogoFile(s.url); }, "Logo removed.");
    }));
  } };
})(window);
