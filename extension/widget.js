// Chronicle — widget.js
// Passive awareness widget. Exposes window.ChronicleWidget.show(); the content
// script calls it after the background worker confirms a capture. No buttons —
// the moment is already saved. Stacks up to 3, auto-dismisses after 3s.

(() => {
  "use strict";
  if (window.ChronicleWidget) return;

  const ROOT_ID = "chronicle-root";
  const MAX_VISIBLE = 3;
  const LIFETIME = 3000;

  function root() {
    let el = document.getElementById(ROOT_ID);
    if (!el) {
      el = document.createElement("div");
      el.id = ROOT_ID;
      (document.body || document.documentElement).appendChild(el);
    }
    return el;
  }

  function truncate(s, n) {
    s = (s || "").replace(/\s+/g, " ").trim();
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function show({ source, text }) {
    const container = root();
    while (container.children.length >= MAX_VISIBLE) container.firstElementChild.remove();

    const w = document.createElement("div");
    w.id = "chronicle-widget";
    w.className = "chr-widget";
    w.innerHTML = `
      <div class="chr-bar"></div>
      <div class="chr-inner">
        <div class="chr-logo">C</div>
        <div class="chr-body">
          <div class="chr-label">Captured · ${esc(source || "Web")}</div>
          <div class="chr-text">${esc(truncate(text, 60))}</div>
        </div>
      </div>`;
    container.appendChild(w);

    // Slide in.
    requestAnimationFrame(() => w.classList.add("chr-in"));
    // Animate progress bar 100% -> 0% over the lifetime.
    requestAnimationFrame(() => {
      const bar = w.querySelector(".chr-bar");
      if (bar) bar.style.width = "0%";
    });

    setTimeout(() => {
      w.classList.add("chr-out");
      setTimeout(() => w.remove(), 220);
    }, LIFETIME);
  }

  window.ChronicleWidget = { show };
})();
