/* DTM theme + branding engine (shared by every page).
   Turns a few admin choices (background colour, accent colour, font, corner style) into the full set of CSS variables,
   applies the custom logo / brand text, and caches everything in localStorage so pages never flash the default look.
   Works in the browser (window.DTMTheme) and in Node (module.exports) for tests. */
(function (root) {
  "use strict";
  const CACHE_KEY = "dtm-branding-v1";
  const DEFAULT_LOGO_DARK = "assets/img/hacdc-logo-on-dark.webp", DEFAULT_LOGO_LIGHT = "assets/img/hacdc-logo-on-light.webp";

  /* Look of the HACDC tournament page: deep navy + gold */
  const DEFAULT_THEME = { preset: "hacdc", bg: "#101b2d", accent: "#f0a92e", font: "manrope", radius: "rounded" };
  const PRESETS = [
    { id: "hacdc",   name: "HACDC Navy & Gold",  bn: "নেভি ও গোল্ড (ডিফল্ট)", bg: "#101b2d", accent: "#f0a92e" },
    { id: "royal",   name: "Royal Blue",         bn: "রয়্যাল ব্লু",           bg: "#0a1f44", accent: "#5eb0ff" },
    { id: "emerald", name: "Emerald",            bn: "এমারেল্ড",              bg: "#0c2a25", accent: "#3ddc97" },
    { id: "crimson", name: "Crimson & Gold",     bn: "ক্রিমসন",               bg: "#2a0f18", accent: "#e8b04a" },
    { id: "slate",   name: "Slate",              bn: "স্লেট",                 bg: "#1c2533", accent: "#38bdf8" },
    { id: "light",   name: "Light Classic",      bn: "লাইট",                  bg: "#f3f6fa", accent: "#b7791f" }
  ];
  const FONTS = {
    manrope:  { name: "Manrope (default)",  stack: "'Manrope','Hind Siliguri',system-ui,sans-serif" },
    dmsans:   { name: "DM Sans",            stack: "'DM Sans','Hind Siliguri',system-ui,sans-serif" },
    hind:     { name: "Hind Siliguri (Bangla friendly)", stack: "'Hind Siliguri','Manrope',system-ui,sans-serif" },
    playfair: { name: "Playfair Display (serif)", stack: "'Playfair Display','Hind Siliguri',Georgia,serif" }
  };
  const RADII = {
    rounded: { name: "Rounded (default)", card: "24px", sm: "12px", pill: "999px" },
    soft:    { name: "Soft",              card: "14px", sm: "10px", pill: "12px" },
    sharp:   { name: "Sharp",             card: "6px",  sm: "4px",  pill: "6px" }
  };
  const DEFAULT_BRAND = { brand_name: "Debate Tournament Manager", tagline: "", display_title: "DEBATE TOURNAMENT SMARTBOARD", logo_url: "", logo_light_url: "" };

  /* ---------------------------------------------------------------- colour maths */
  const HEX = /^#?([0-9a-f]{6})$/i;
  const validHex = s => HEX.test(String(s || "").trim());
  const norm = s => "#" + String(s).trim().replace("#", "").toLowerCase();
  const rgb = h => { const m = HEX.exec(h); const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const toHex = a => "#" + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const c = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const rgba = (h, a) => { const c = rgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; };
  const isDark = bg => lum(bg) < 0.4;
  /** push `c` towards white (dark UI) or black (light UI) until it reaches the wanted contrast against `bg` */
  function readable(c, bg, want) {
    const target = isDark(bg) ? "#ffffff" : "#000000"; let out = c;
    for (let i = 0; i < 12 && contrast(out, bg) < want; i++) out = mix(out, target, 0.15);
    return out;
  }

  function sanitize(t) {
    const d = DEFAULT_THEME, x = Object.assign({}, d, t || {});
    x.bg = validHex(x.bg) ? norm(x.bg) : d.bg; x.accent = validHex(x.accent) ? norm(x.accent) : d.accent;
    if (!FONTS[x.font]) x.font = d.font; if (!RADII[x.radius]) x.radius = d.radius;
    if (!PRESETS.some(p => p.id === x.preset) && x.preset !== "custom") x.preset = "custom";
    return x;
  }

  /** Full CSS-variable map for a theme. */
  function derive(theme) {
    const t = sanitize(theme), dark = isDark(t.bg), f = FONTS[t.font], r = RADII[t.radius];
    const white = "#ffffff", black = "#0a1322";
    const text = dark ? "#edf2f8" : "#101b2d";
    const muted = dark ? mix(t.bg, white, 0.68) : mix(t.bg, "#000000", 0.62);
    const accent = t.accent;
    const onAccent = contrast(accent, "#101b2d") >= contrast(accent, "#ffffff") ? "#101b2d" : "#ffffff";
    const v = {
      "--bg": t.bg,
      "--bg-2": dark ? mix(t.bg, white, 0.05) : mix(t.bg, white, 0.55),
      "--bg-3": dark ? mix(t.bg, white, 0.11) : mix(t.bg, "#000000", 0.05),
      "--bg-deep": dark ? mix(t.bg, "#000000", 0.35) : mix(t.bg, "#000000", 0.08),
      "--text": text, "--muted": readable(muted, t.bg, 4.5),
      "--accent": accent, "--accent-2": dark ? mix(accent, white, 0.35) : mix(accent, black, 0.12), "--on-accent": onAccent,
      "--accent-text": readable(accent, t.bg, 4.5),
      "--glass": dark ? "rgba(255,255,255,.075)" : "rgba(255,255,255,.82)",
      "--glass-strong": dark ? "rgba(255,255,255,.125)" : "#ffffff",
      "--line": dark ? "rgba(255,255,255,.13)" : "rgba(16,27,45,.15)",
      "--field": dark ? "rgba(255,255,255,.06)" : "#ffffff",
      "--hover": dark ? "rgba(255,255,255,.07)" : "rgba(16,27,45,.06)",
      "--accent-soft": rgba(accent, dark ? 0.16 : 0.14), "--accent-line": rgba(accent, 0.5),
      "--ok": dark ? "#5ddf9b" : "#16794a", "--warn": dark ? "#ffc861" : "#9a5b00", "--danger": dark ? "#ff8c7a" : "#b42318",
      "--shadow": dark ? "0 24px 80px rgba(0,0,0,.28)" : "0 18px 50px rgba(16,27,45,.12)",
      "--glow-1": rgba(accent, dark ? 0.13 : 0.14), "--glow-2": dark ? "rgba(45,109,142,.22)" : "rgba(45,109,142,.12)",
      "--font-head": f.stack, "--radius": r.card, "--radius-sm": r.sm, "--pill": r.pill,
      "color-scheme": dark ? "dark" : "light"
    };
    return { vars: v, dark };
  }

  /** Contrast checks the Branding page shows as warnings. */
  function checks(theme) {
    const t = sanitize(theme), d = derive(t).vars, out = [];
    if (contrast(d["--text"], t.bg) < 4.5) out.push("Text colour has low contrast on this background.");
    if (contrast(t.accent, t.bg) < 3) out.push("The accent colour is hard to see on this background — it will be lightened/darkened automatically for text, but buttons may look washed out.");
    return out;
  }

  /* ---------------------------------------------------------------- applying (browser only) */
  const hasDom = typeof document !== "undefined";
  function applyVars(vars, el) { el = el || (hasDom ? document.documentElement : null); if (!el) return; Object.keys(vars).forEach(k => k === "color-scheme" ? (el.style.colorScheme = vars[k]) : el.style.setProperty(k, vars[k])); }
  function logoFor(brand, theme) {
    const dark = isDark(sanitize(theme).bg), b = brand || {};
    if (dark) return b.logo_url || DEFAULT_LOGO_DARK;
    return b.logo_light_url || DEFAULT_LOGO_LIGHT;
  }
  function applyBrandText(brand, theme) {
    if (!hasDom) return; const b = Object.assign({}, DEFAULT_BRAND, brand || {});
    document.querySelectorAll("[data-brand-logo]").forEach(img => {
      const src = logoFor(b, theme); if (img.getAttribute("src") !== src) img.setAttribute("src", src);
      img.alt = b.brand_name || "Logo"; img.onerror = () => { img.onerror = null; img.setAttribute("src", isDark(sanitize(theme).bg) ? DEFAULT_LOGO_DARK : DEFAULT_LOGO_LIGHT); };
    });
    document.querySelectorAll("[data-brand-name]").forEach(n => { n.textContent = b.brand_name; });
    document.querySelectorAll("[data-brand-tagline]").forEach(n => { n.textContent = b.tagline || ""; n.hidden = !b.tagline; });
    document.querySelectorAll("[data-brand-title]").forEach(n => { n.textContent = b.display_title || DEFAULT_BRAND.display_title; });
    const link = document.querySelector("link[rel~=icon]"); if (link && b.logo_url) link.href = b.logo_url;
  }
  /** Apply a complete branding record ({...brand fields, theme}) to the whole page and cache it. */
  function apply(record, opts) {
    const rec = record || {}, theme = sanitize(rec.theme), d = derive(theme);
    applyVars(d.vars); if (hasDom) { document.documentElement.dataset.mode = d.dark ? "dark" : "light"; }
    const brand = {}; Object.keys(DEFAULT_BRAND).forEach(k => { brand[k] = rec[k] != null ? rec[k] : DEFAULT_BRAND[k]; });
    const go = () => applyBrandText(brand, theme);
    if (hasDom) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go, { once: true }); else go(); }
    if (!(opts && opts.nocache)) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.assign({}, brand, { theme }))); } catch (e) { /* private mode */ } }
    return { theme, brand };
  }
  function applyCached() { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c) return apply(c, { nocache: true }); } catch (e) { /* ignore */ } return apply({}, { nocache: true }); }

  const api = { DEFAULT_THEME, DEFAULT_BRAND, PRESETS, FONTS, RADII, DEFAULT_LOGO_DARK, DEFAULT_LOGO_LIGHT, validHex, norm, mix, lum, contrast, isDark, readable, sanitize, derive, checks, applyVars, apply, applyCached, applyBrandText, logoFor, CACHE_KEY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else { root.DTMTheme = api; applyCached(); }
})(typeof window !== "undefined" ? window : globalThis);
