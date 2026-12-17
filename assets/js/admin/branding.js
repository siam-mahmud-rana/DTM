/* NEW SECTION — Branding & Theme: custom logo upload, brand text, preset themes and custom colours/fonts/corners.
   Saved in the site_branding table (+ the 'branding' storage bucket) and applied to every page (admin, login, smartboard). */
(function (root) {
  "use strict";
  const DTM = root.DTM, { esc, $, $$, confirmBox, busy, toast, opts, alertBox } = DTM.ui, api = DTM.api, T = root.DTMTheme;

  DTM.sections.branding = { async render(rootEl, ctx) {
    const S = ctx.S; const rec = S.branding || await api.getBranding();
    const B = { brand_name: rec.brand_name || "", tagline: rec.tagline || "", display_title: rec.display_title || "", logo_url: rec.logo_url || "", logo_light_url: rec.logo_light_url || "", theme: T.sanitize(rec.theme) };
    const pend = { dark: null, light: null, rmDark: false, rmLight: false, darkUrl: "", lightUrl: "" };
    const revoke = () => { [pend.darkUrl, pend.lightUrl].forEach(u => u && URL.revokeObjectURL(u)); };

    rootEl.innerHTML = `${ctx.head("branding", "নিজের লোগো যোগ করুন এবং রং, ফন্ট ও কোণের ধরন বদলে পুরো সাইট (অ্যাডমিন, লগইন, স্মার্টবোর্ড) নিজের মতো সাজান। / Add your own logo and restyle the whole site — admin panel, sign-in and public smartboard.")}
      <div class="brand-grid"><div>
        <div class="card"><h2>১. লোগো / Logo</h2><p class="hint">PNG, JPG বা WebP · সর্বোচ্চ 2 MB · স্বচ্ছ ব্যাকগ্রাউন্ডের PNG সবচেয়ে ভালো। / PNG, JPG or WebP, up to 2 MB. A transparent PNG looks best.</p>
          <div style="display:grid;gap:22px;margin-top:16px">
            ${["dark", "light"].map(k => `<div class="logo-drop" data-kind="${k}"><div class="logo-prev ${k}" data-drop="${k}" tabindex="0" aria-label="Drop a ${k} background logo here"><img id="lp-${k}" alt="" src="${k === "dark" ? T.DEFAULT_LOGO_DARK : T.DEFAULT_LOGO_LIGHT}"></div>
              <div><b>${k === "dark" ? "গাঢ় ব্যাকগ্রাউন্ডের লোগো / Logo for dark backgrounds" : "হালকা ব্যাকগ্রাউন্ডের লোগো (ঐচ্ছিক) / Logo for light backgrounds (optional)"}</b>
              <p class="hint" style="margin:2px 0 10px">${k === "dark" ? "Used in the header, sidebar and smartboard of dark themes." : "Used only when you choose a light theme."}</p>
              <div class="btn-row"><label class="btn btn-sm btn-primary" style="cursor:pointer">আপলোড / Choose file<input type="file" data-file="${k}" accept="image/png,image/jpeg,image/webp" class="sr-only"></label><button class="btn btn-sm btn-danger" type="button" data-rm="${k}">ডিফল্ট লোগো / Use default</button><span class="small muted" id="fn-${k}"></span></div></div></div>`).join("")}
          </div></div>
        <div class="card"><h2>২. নাম ও শিরোনাম / Brand text</h2><div class="row" style="margin-top:12px">
          <div class="field"><label for="bName">প্রতিষ্ঠান/ব্র্যান্ডের নাম / Brand name</label><input id="bName" type="text" maxlength="120" value="${esc(B.brand_name)}" placeholder="${esc(T.DEFAULT_BRAND.brand_name)}"></div>
          <div class="field"><label for="bTag">ট্যাগলাইন / Tagline (optional)</label><input id="bTag" type="text" maxlength="200" value="${esc(B.tagline)}" placeholder="e.g. Hatem Ali College Debating Club"></div>
          <div class="field"><label for="bTitle">স্মার্টবোর্ডের শিরোনাম / Smartboard title</label><input id="bTitle" type="text" maxlength="120" value="${esc(B.display_title)}" placeholder="${esc(T.DEFAULT_BRAND.display_title)}"></div></div></div>
        <div class="card"><h2>৩. থিম / Theme</h2><p class="hint">একটি প্রিসেট বাছুন, অথবা নিজের রং দিন। টেক্সট ও কার্ডের রং নিজে থেকে মানিয়ে নেওয়া হয়। / Pick a preset or choose your own colours — text and card colours adapt automatically.</p>
          <div class="presets" id="presets" style="margin:14px 0">${T.PRESETS.map(p => `<button type="button" class="preset" data-preset="${p.id}" aria-pressed="false"><div class="sw"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i></div><b>${esc(p.name)}</b><small class="bn">${esc(p.bn)}</small></button>`).join("")}</div>
          <div class="row c2">
            <div class="field"><label for="cBg">ব্যাকগ্রাউন্ডের রং / Background colour</label><div class="colorfield"><input type="color" id="cBgPick" aria-label="Pick background colour"><input type="text" id="cBg" maxlength="7" spellcheck="false" aria-label="Background hex"></div></div>
            <div class="field"><label for="cAc">অ্যাকসেন্ট রং / Accent colour (buttons, highlights)</label><div class="colorfield"><input type="color" id="cAcPick" aria-label="Pick accent colour"><input type="text" id="cAc" maxlength="7" spellcheck="false" aria-label="Accent hex"></div></div>
            <div class="field"><label for="cFont">হেডিং ফন্ট / Heading font</label><select id="cFont">${opts(Object.keys(T.FONTS).map(k => ({ value: k, label: T.FONTS[k].name })), B.theme.font)}</select></div>
            <div class="field"><label for="cRad">কোণের ধরন / Corner style</label><select id="cRad">${opts(Object.keys(T.RADII).map(k => ({ value: k, label: T.RADII[k].name })), B.theme.radius)}</select></div></div>
          <div id="warns" style="margin-top:12px"></div></div>
        <div class="btn-row"><button class="btn btn-primary btn-lg" id="saveBrand" type="button">💾 সংরক্ষণ করুন / Save branding</button><button class="btn" id="resetTheme" type="button">থিম রিসেট / Reset theme</button><button class="btn btn-danger" id="resetAll" type="button">সব ডিফল্টে ফিরুন / Reset everything</button></div>
      </div>
      <div class="preview-col"><span class="eyebrow">লাইভ প্রিভিউ / Live preview</span><div class="pv" id="pv" style="margin-top:10px">
        <div class="pv-head"><img id="pvLogo" alt="" src="${T.DEFAULT_LOGO_DARK}"><div><b id="pvName"></b><small id="pvTag"></small></div></div>
        <div class="pv-body"><div class="eyebrow" id="pvTitle"></div>
          <div class="card"><h3 style="margin-bottom:10px">Group A</h3><div class="table-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team</th><th class="num">P</th><th class="num">W</th><th class="num">L</th><th class="num">Pts</th></tr></thead><tbody>
            <tr class="top"><td class="num">1</td><th scope="row" style="font-weight:700">Team Alpha</th><td class="num">3</td><td class="num">3</td><td class="num">0</td><td class="num" style="font-weight:800;color:var(--accent-text)">6</td></tr>
            <tr><td class="num">2</td><th scope="row" style="font-weight:700">Team Bravo</th><td class="num">3</td><td class="num">2</td><td class="num">1</td><td class="num" style="font-weight:800;color:var(--accent-text)">4</td></tr></tbody></table></div></div>
          <div class="btn-row"><span class="btn btn-primary btn-sm">Primary</span><span class="btn btn-sm">Secondary</span><span class="badge gold">LIVE</span><span class="badge ok">Completed</span></div>
          <input type="text" value="Input field" aria-label="Preview input" tabindex="-1" readonly></div></div>
        <p class="hint" style="margin-top:10px">Save করলে এই রূপ পুরো সাইটে প্রযোজ্য হবে। / Changes apply to the whole site once saved.</p></div></div>`;

    /* ---------- live preview ---------- */
    const pv = $("#pv", rootEl);
    function refresh() {
      const th = T.sanitize(B.theme), dark = T.isDark(th.bg);
      T.applyVars(T.derive(th).vars, pv); pv.dataset.mode = dark ? "dark" : "light";
      const url = dark ? (pend.darkUrl || (pend.rmDark ? "" : B.logo_url)) : (pend.lightUrl || (pend.rmLight ? "" : B.logo_light_url));
      $("#pvLogo", rootEl).src = url || (dark ? T.DEFAULT_LOGO_DARK : T.DEFAULT_LOGO_LIGHT);
      $("#pvName", rootEl).textContent = B.brand_name || T.DEFAULT_BRAND.brand_name; $("#pvTag", rootEl).textContent = B.tagline || ""; $("#pvTag", rootEl).hidden = !B.tagline;
      $("#pvTitle", rootEl).textContent = B.display_title || T.DEFAULT_BRAND.display_title;
      ["dark", "light"].forEach(k => { const u = k === "dark" ? (pend.darkUrl || (pend.rmDark ? "" : B.logo_url)) : (pend.lightUrl || (pend.rmLight ? "" : B.logo_light_url)); $("#lp-" + k, rootEl).src = u || (k === "dark" ? T.DEFAULT_LOGO_DARK : T.DEFAULT_LOGO_LIGHT); });
      $$("[data-preset]", rootEl).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.preset === th.preset)));
      const bgOk = T.validHex($("#cBg", rootEl).value), acOk = T.validHex($("#cAc", rootEl).value);
      if (document.activeElement !== $("#cBg", rootEl)) $("#cBg", rootEl).value = th.bg; if (document.activeElement !== $("#cAc", rootEl)) $("#cAc", rootEl).value = th.accent;
      $("#cBgPick", rootEl).value = th.bg; $("#cAcPick", rootEl).value = th.accent; $("#cBg", rootEl).classList.toggle("invalid", !bgOk); $("#cAc", rootEl).classList.toggle("invalid", !acOk);
      $("#warns", rootEl).innerHTML = T.checks(th).map(w => alertBox("⚠ " + esc(w), "warn")).join("");
    }
    const setTheme = patch => { B.theme = T.sanitize(Object.assign({}, B.theme, patch)); refresh(); };
    $$("[data-preset]", rootEl).forEach(b => b.addEventListener("click", () => { const p = T.PRESETS.find(x => x.id === b.dataset.preset); setTheme({ preset: p.id, bg: p.bg, accent: p.accent }); }));
    [["cBg", "bg"], ["cAc", "accent"]].forEach(([id, key]) => {
      $("#" + id, rootEl).addEventListener("input", e => { const v = e.target.value.trim(); const h = v.startsWith("#") ? v : "#" + v; e.target.classList.toggle("invalid", !T.validHex(h)); if (T.validHex(h)) { B.theme = T.sanitize(Object.assign({}, B.theme, { [key]: h, preset: "custom" })); refreshKeepInputs(); } });
      $("#" + id + "Pick", rootEl).addEventListener("input", e => setTheme({ [key]: e.target.value, preset: "custom" }));
    });
    function refreshKeepInputs() { const a = document.activeElement; refresh(); if (a && a.id) { const el = document.getElementById(a.id); if (el) el.focus(); } }
    $("#cFont", rootEl).addEventListener("change", e => setTheme({ font: e.target.value, preset: B.theme.preset }));
    $("#cRad", rootEl).addEventListener("change", e => setTheme({ radius: e.target.value, preset: B.theme.preset }));
    [["bName", "brand_name"], ["bTag", "tagline"], ["bTitle", "display_title"]].forEach(([id, k]) => $("#" + id, rootEl).addEventListener("input", e => { B[k] = e.target.value; refresh(); }));

    /* ---------- logo files ---------- */
    function pick(kind, file) {
      try { api.checkLogo(file); } catch (e) { toast(e.message, "err"); return; }
      const key = kind === "dark" ? "darkUrl" : "lightUrl"; if (pend[key]) URL.revokeObjectURL(pend[key]);
      pend[kind] = file; pend[key] = URL.createObjectURL(file); pend[kind === "dark" ? "rmDark" : "rmLight"] = false; $("#fn-" + kind, rootEl).textContent = file.name; refresh();
    }
    $$("[data-file]", rootEl).forEach(inp => inp.addEventListener("change", () => { if (inp.files[0]) pick(inp.dataset.file, inp.files[0]); inp.value = ""; }));
    $$("[data-drop]", rootEl).forEach(z => { ["dragover", "dragenter"].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.style.borderColor = "var(--accent)"; })); ["dragleave", "drop"].forEach(ev => z.addEventListener(ev, () => { z.style.borderColor = ""; })); z.addEventListener("drop", e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) pick(z.dataset.drop, f); }); });
    $$("[data-rm]", rootEl).forEach(b => b.addEventListener("click", () => { const k = b.dataset.rm; if (pend[k === "dark" ? "darkUrl" : "lightUrl"]) URL.revokeObjectURL(pend[k === "dark" ? "darkUrl" : "lightUrl"]); pend[k] = null; pend[k === "dark" ? "darkUrl" : "lightUrl"] = ""; pend[k === "dark" ? "rmDark" : "rmLight"] = true; $("#fn-" + k, rootEl).textContent = ""; refresh(); }));

    /* ---------- save / reset ---------- */
    $("#resetTheme", rootEl).addEventListener("click", () => { B.theme = T.sanitize(T.DEFAULT_THEME); refresh(); toast("থিম ডিফল্টে ফিরেছে — Save করুন / Theme reset — press Save", ""); });
    $("#saveBrand", rootEl).addEventListener("click", e => busy(e.currentTarget, async () => {
      if (!T.validHex($("#cBg", rootEl).value) || !T.validHex($("#cAc", rootEl).value)) throw new Error("রঙের কোড ঠিক নয় (যেমন #101b2d) / Invalid colour code, e.g. #101b2d.");
      let logo_url = B.logo_url || null, logo_light_url = B.logo_light_url || null; const del = [], made = [];
      try {
        if (pend.dark) { const u = await api.uploadLogo(pend.dark, "dark"); made.push(u); if (logo_url) del.push(logo_url); logo_url = u; } else if (pend.rmDark) { if (logo_url) del.push(logo_url); logo_url = null; }
        if (pend.light) { const u = await api.uploadLogo(pend.light, "light"); made.push(u); if (logo_light_url) del.push(logo_light_url); logo_light_url = u; } else if (pend.rmLight) { if (logo_light_url) del.push(logo_light_url); logo_light_url = null; }
        const saved = await api.saveBranding({ brand_name: B.brand_name.trim() || null, tagline: B.tagline.trim() || null, display_title: B.display_title.trim() || null, logo_url, logo_light_url, theme: B.theme });
        S.branding = saved; DTMTheme.apply(saved); del.forEach(u => api.removeLogoFile(u)); revoke();
        toast("ব্র্যান্ডিং সংরক্ষিত হয়েছে / Branding saved — applied to the whole site", "ok"); await ctx.render();
      } catch (err) { made.forEach(u => api.removeLogoFile(u)); throw err; }
    }));
    $("#resetAll", rootEl).addEventListener("click", async () => {
      if (!(await confirmBox("কাস্টম লোগো, নাম ও থিম মুছে ডিফল্টে ফিরবেন? / Remove the custom logo, texts and theme and go back to the defaults?", { danger: true, ok: "Reset" }))) return;
      await busy($("#resetAll", rootEl), async () => { const old = [B.logo_url, B.logo_light_url].filter(Boolean); const saved = await api.saveBranding({ brand_name: null, tagline: null, display_title: null, logo_url: null, logo_light_url: null, theme: {} }); old.forEach(u => api.removeLogoFile(u)); S.branding = saved; DTMTheme.apply(saved); toast("Defaults restored", "ok"); revoke(); await ctx.render(); });
    });
    refresh();
  } };
})(window);
