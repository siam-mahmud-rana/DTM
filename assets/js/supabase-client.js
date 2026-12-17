/* Creates the single Supabase client used by the whole site. supabase-js is loaded from a pinned CDN build
   (jsDelivr first, unpkg as fallback) because the project has no bundler.  Pages await DTM.ready. */
(function (root) {
  "use strict";
  const DTM = root.DTM = root.DTM || {};
  const cfg = root.DTM_CONFIG || {};
  DTM.configured = /^https?:\/\//.test(cfg.SUPABASE_URL || "") && String(cfg.SUPABASE_ANON_KEY || "").length > 20;
  const v = cfg.SUPABASE_JS_VERSION || "2.57.4";
  const sources = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@" + v + "/dist/umd/supabase.js", "https://unpkg.com/@supabase/supabase-js@" + v + "/dist/umd/supabase.js"];
  const load = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });
  DTM.ready = (async () => {
    if (!DTM.configured) return { configured: false, sb: null };
    if (!root.supabase) { for (const src of sources) { try { await load(src); if (root.supabase) break; } catch (e) { /* try next */ } } }
    if (!root.supabase) throw new Error("Could not load the Supabase library. Check your internet connection.");
    DTM.sb = root.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "dtm-auth" } });
    return { configured: true, sb: DTM.sb };
  })();
})(window);
