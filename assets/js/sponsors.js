/* Public board extras: sponsor logos and the appreciation screen. Controlled from the admin panel. */
(function () {
  "use strict";
  const DTM = window.DTM, { esc, $ } = DTM.ui, api = DTM.api;
  let branding = {}, champ = null, shown = null, sig = "", timers = [];
  const sponsors = () => Array.isArray(branding.sponsors) ? branding.sponsors : [];
  const logos = list => list.map(s => `<img src="${esc(s.url)}" alt="${esc(s.name)}" title="${esc(s.name)}">`).join("");

  function draw() {
    const list = sponsors(), next = JSON.stringify(list);
    if (next === sig) return; sig = next;
    const el = $("#sponsors"); el.hidden = !list.length;
    el.innerHTML = `<header><h2>Our sponsors</h2></header><div class="sp-list">${logos(list)}</div>`;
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
    close();
    const o = $("#congrats"), v = o.querySelector("video"), list = sponsors(), half = Math.ceil(list.length / 2);
    o.hidden = false; v.currentTime = 0; v.play().catch(() => {});
    $("#cgLeft").innerHTML = logos(list.slice(0, half)); $("#cgRight").innerHTML = logos(list.slice(half));
    ["#cgOwner", "#cgTeam", "#cgSeg"].forEach(id => { $(id).textContent = ""; });
    let t = type($("#cgSeg"), champ.segment ? champ.segment + " Result" : "", 500);
    t = type($("#cgHead"), "Congratulations", t);
    if (champ.owner) { t = type($("#cgOwner"), champ.owner, t); type($("#cgTeam"), "Owner of " + champ.team, t); }
    else type($("#cgOwner"), champ.team, t);
  }

  async function update() {
    try { branding = await api.getBranding(); } catch (e) { return; }
    draw(); champ = branding.champion || null;
    if (!champ) { shown = null; return close(); }
    if (champ.shown_at !== shown) { shown = champ.shown_at; open(); }
  }

  document.addEventListener("click", e => { if (e.target.closest("#cgClose")) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#congrats").hidden) close(); });
  DTM.extras = { update };
})();
