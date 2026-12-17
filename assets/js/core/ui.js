/* Small UI toolkit shared by the admin panel and the smartboard: escaping, toasts, modal dialogs, button busy state. */
(function (root) {
  "use strict";
  const DTM = root.DTM = root.DTM || {};
  DTM.sections = DTM.sections || {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  function toast(msg, type) {
    let box = $(".toasts"); if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div"); t.className = "toast " + (type || ""); t.textContent = msg; box.appendChild(t);
    setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 320); }, type === "err" ? 7000 : 3200);
  }
  /** Modal dialog. Resolves with the value passed to close(). */
  function modal(html, { title, wide } = {}) {
    return new Promise(resolve => {
      const scrim = document.createElement("div"); scrim.className = "scrim";
      scrim.innerHTML = `<div class="modal" role="dialog" aria-modal="true" ${wide ? 'style="width:min(820px,100%)"' : ""}>${title ? `<h3>${esc(title)}</h3>` : ""}<div class="modal-body">${html}</div></div>`;
      document.body.appendChild(scrim);
      const close = v => { scrim.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
      const onKey = e => { if (e.key === "Escape") close(null); };
      document.addEventListener("keydown", onKey);
      scrim.addEventListener("mousedown", e => { if (e.target === scrim) close(null); });
      scrim.close = close; scrim.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => close(b.dataset.close === "ok" ? (b.dataset.value || true) : null)));
      const first = scrim.querySelector("[autofocus],input,select,button"); if (first) first.focus();
    });
  }
  const confirmBox = (message, { danger, ok, cancel, title } = {}) => modal(`<p>${message}</p><div class="btn-row"><button class="btn" data-close="x" type="button">${esc(cancel || "বাতিল / Cancel")}</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-close="ok" type="button">${esc(ok || "ঠিক আছে / OK")}</button></div>`, { title: title || (danger ? "নিশ্চিত করুন / Please confirm" : "Confirm") }).then(v => v === true);
  /** Disable a button while an async job runs; errors become toasts. */
  async function busy(btn, job) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span>'; }
    try { return await job(); } catch (e) { console.error(e); toast(e.message || String(e), "err"); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = btn.dataset.label; } }
  }
  const opts = (list, value, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : "") + list.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? "selected" : ""} ${o.disabled ? "disabled" : ""}>${esc(o.label)}</option>`).join("");
  const alertBox = (html, type) => `<div class="alert ${type || ""}" role="${type === "err" ? "alert" : "status"}"><div>${html}</div></div>`;
  const errList = errs => alertBox(`<strong>নিচের সমস্যাগুলো ঠিক করুন / Please fix:</strong><ul>${errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul>`, "err");
  DTM.ui = { esc, $, $$, toast, modal, confirmBox, busy, opts, alertBox, errList };
})(window);
