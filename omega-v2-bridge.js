/* =====================================================================
 * OMEGA V2.0 Isolated Bridge — VOCTECH V133
 * Opens ./omega-v2.html inside a sandboxed full-screen modal with ZERO
 * CSS/JS collision with the host app. Strictly hidden before login.
 * ===================================================================== */
(function () {
  "use strict";

  const V2_URL = "./omega-v2.html?v=133";
  let modalEl = null;
  let frameEl = null;
  let fabEl = null;

  function isLocked() {
    return document.documentElement.getAttribute("data-v121-lock") === "1";
  }

  function ensureModal() {
    if (modalEl) return modalEl;

    modalEl = document.createElement("div");
    modalEl.id = "omega-v2-modal";
    modalEl.setAttribute("dir", "rtl");
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-label", "OMEGA V2.0 — النظام السيادي");

    const bar = document.createElement("div");
    bar.className = "omega-v2-bar";

    const title = document.createElement("span");
    title.textContent = "Ω OMEGA V2.0 · مختبر السيادة المعزول محلياً";

    const actions = document.createElement("div");
    actions.className = "actions";

    const ext = document.createElement("a");
    ext.href = V2_URL;
    ext.target = "_blank";
    ext.rel = "noopener noreferrer";
    ext.textContent = "↗ فتح مستقل";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "إغلاق ×";
    closeBtn.addEventListener("click", close);

    actions.appendChild(ext);
    actions.appendChild(closeBtn);
    bar.appendChild(title);
    bar.appendChild(actions);

    frameEl = document.createElement("iframe");
    frameEl.id = "omega-v2-frame";
    frameEl.title = "OMEGA V2.0 Sovereign Vault";
    frameEl.setAttribute("sandbox", "allow-scripts allow-downloads allow-modals");
    frameEl.setAttribute("referrerpolicy", "no-referrer");

    modalEl.appendChild(bar);
    modalEl.appendChild(frameEl);
    document.body.appendChild(modalEl);

    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modalEl.classList.contains("open")) close();
    });

    return modalEl;
  }

  function open() {
    if (isLocked()) return;
    ensureModal();
    if (!frameEl.src || !frameEl.src.includes("omega-v2.html")) {
      frameEl.src = V2_URL;
    }
    modalEl.classList.add("open");
  }

  function close() {
    if (modalEl) modalEl.classList.remove("open");
  }

  function mountFab() {
    if (fabEl || document.getElementById("omega-v2-fab")) return;
    fabEl = document.createElement("button");
    fabEl.id = "omega-v2-fab";
    fabEl.type = "button";
    fabEl.title = "فتح OMEGA V2.0";

    const glyph = document.createElement("span");
    glyph.className = "om-glyph";
    glyph.textContent = "Ω";

    const label = document.createElement("span");
    label.textContent = "OMEGA V2.0";

    fabEl.appendChild(glyph);
    fabEl.appendChild(label);
    fabEl.addEventListener("click", open);
    document.body.appendChild(fabEl);
  }

  function injectIntoConsole() {
    const head = document.querySelector("#omega-security-console .omega-head");
    if (!head || document.getElementById("omega-v2-open-from-console")) return;
    const btn = document.createElement("button");
    btn.id = "omega-v2-open-from-console";
    btn.type = "button";
    btn.textContent = "Ω فتح OMEGA V2.0 الكامل";
    btn.style.cssText = "background:linear-gradient(135deg,#f5d694,#c99237);color:#0b0f18;border:0;border-radius:10px;padding:7px 12px;font-weight:800;font-size:11px;cursor:pointer;white-space:nowrap;";
    btn.addEventListener("click", () => {
      const closeOld = document.getElementById("omega-close");
      if (closeOld) closeOld.click();
      open();
    });
    head.insertBefore(btn, head.lastElementChild || null);
  }

  function init() {
    mountFab();
    injectIntoConsole();
    if (typeof MutationObserver !== "undefined" && document.body) {
      let _t = 0; const obs = new MutationObserver(() => { if (_t) return; _t = setTimeout(() => { _t = 0; injectIntoConsole(); }, 300); });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.omegaV2Bridge = { open, close };
})();
