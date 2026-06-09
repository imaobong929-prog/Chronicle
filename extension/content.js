// Chronicle — content.js
// Passive signal detection + awareness widget injection. Watches platform-
// specific message containers for praise / decision language, reports matches
// to the background worker, and shows the passive widget on confirmed capture.
// Zero user input required.

(() => {
  "use strict";

  // ---- Signal vocabularies -------------------------------------------------
  const PRAISE_SIGNALS = [
    "good job", "great work", "well done", "excellent", "impressive",
    "nailed it", "loved it", "perfect", "brilliant", "exactly what we needed",
    "really impressed", "nice work", "incredible", "outstanding", "kudos",
    "props to", "shoutout", "well executed", "great thinking", "this is great",
    "love this", "amazing work", "beautifully done", "spot on", "great call",
    "you nailed", "well thought", "fantastic work", "exceptional"
  ];

  const DECISION_SIGNALS = [
    "going with", "we're using", "approved", "let's go with", "decided to",
    "agreed on", "signed off", "we'll use", "green light", "ship it",
    "locking in", "confirmed", "we've decided"
  ];

  const MAX_CONTEXT = 280;
  const DEBOUNCE_MS = 60 * 1000;

  // ---- Platform configuration ----------------------------------------------
  function platformConfig() {
    const host = location.hostname;
    if (host.includes("slack.com")) {
      return { source: "Slack", selector: ".c-message__body", skip: (el) => !!(el.closest && el.closest(".c-message--from_self")) };
    }
    if (host.includes("mail.google.com")) {
      return { source: "Gmail", selector: ".a3s.aiL", skip: () => /\/sent/i.test(location.href) };
    }
    if (host.includes("web.whatsapp.com")) {
      // Scoped to incoming messages only.
      return { source: "WhatsApp", selector: ".message-in .selectable-text", skip: () => false };
    }
    if (host.includes("notion.so")) {
      return { source: "Notion", selector: ".notion-page-content", skip: () => false };
    }
    if (host.includes("meet.google.com")) {
      return { source: "Meet", selector: ".a4cQT", skip: () => false };
    }
    if (host.includes("figma.com")) {
      return { source: "Figma", selector: ".comment-annotation-text", skip: () => false };
    }
    if (host.includes("linear.app")) {
      return { source: "Linear", selector: ".comment-body", skip: () => false };
    }
    return null;
  }

  const CONFIG = platformConfig();
  if (!CONFIG) return;

  // ---- Detection -----------------------------------------------------------
  function findSignal(text) {
    const lower = text.toLowerCase();
    for (const phrase of PRAISE_SIGNALS) {
      const idx = lower.indexOf(phrase);
      if (idx !== -1) return { type: "praise", phrase, idx };
    }
    for (const phrase of DECISION_SIGNALS) {
      const idx = lower.indexOf(phrase);
      if (idx !== -1) return { type: "decision", phrase, idx };
    }
    return null;
  }

  function extractContext(text, idx, phraseLen) {
    const before = text.slice(0, idx);
    const after = text.slice(idx + phraseLen);
    const startMatch = before.search(/[^.!?\n]*$/);
    const start = startMatch === -1 ? 0 : startMatch;
    const afterMatch = after.search(/[.!?\n]/);
    const end = afterMatch === -1 ? text.length : idx + phraseLen + afterMatch + 1;
    let context = text.slice(start, end).trim();
    if (context.length > MAX_CONTEXT) context = context.slice(0, MAX_CONTEXT - 1).trim() + "…";
    return context;
  }

  // ---- Debounce ------------------------------------------------------------
  const recentlyFired = new Map();
  function debounced(text) {
    const key = text.toLowerCase().slice(0, 140);
    const now = Date.now();
    const last = recentlyFired.get(key);
    if (last && now - last < DEBOUNCE_MS) return true;
    recentlyFired.set(key, now);
    if (recentlyFired.size > 250) {
      for (const [k, t] of recentlyFired) if (now - t > DEBOUNCE_MS) recentlyFired.delete(k);
    }
    return false;
  }

  // ---- Reporting -----------------------------------------------------------
  function report(text, type) {
    if (debounced(text)) return;
    const payload = {
      type: "SIGNAL_DETECTED",
      text,
      source: CONFIG.source,
      url: location.href,
      signalType: type,
      timestamp: new Date().toISOString()
    };
    try {
      chrome.runtime.sendMessage(payload, () => void chrome.runtime.lastError);
    } catch (e) {
      // Service worker asleep or context invalidated — ignore.
    }
  }

  function processElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
    if (CONFIG.skip(el)) return;
    const raw = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    if (raw.length < 3 || raw.length > 4000) return;
    const match = findSignal(raw);
    if (!match) return;
    const context = extractContext(raw, match.idx, match.phrase.length);
    if (context) report(context, match.type);
  }

  function handleNode(node) {
    if (!node) return;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches && node.matches(CONFIG.selector)) processElement(node);
    const ancestor = node.closest && node.closest(CONFIG.selector);
    if (ancestor) processElement(ancestor);
    if (node.querySelectorAll) node.querySelectorAll(CONFIG.selector).forEach(processElement);
  }

  // ---- Observe (detection runs in requestIdleCallback) ---------------------
  const pending = [];
  let queued = false;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));

  function flush() {
    queued = false;
    const nodes = pending.splice(0, pending.length);
    for (const n of nodes) handleNode(n);
  }
  function schedule() {
    if (queued || !pending.length) return;
    queued = true;
    idle(flush, { timeout: 1200 });
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "characterData") pending.push(m.target);
      else if (m.type === "childList") m.addedNodes.forEach((n) => pending.push(n));
    }
    schedule();
  });

  function start() {
    const root = document.body || document.documentElement;
    if (!root) { setTimeout(start, 500); return; }
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    try { document.querySelectorAll(CONFIG.selector).forEach(processElement); } catch (e) { /* ignore */ }
  }
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });

  // ---- Awareness widget (self-contained) -----------------------------------
  const ROOT_ID = "chronicle-root";
  const MAX_VISIBLE = 3;
  const LIFETIME = 3000;

  function widgetRoot() {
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
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function showWidget(source, text) {
    const container = widgetRoot();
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

    requestAnimationFrame(() => w.classList.add("chr-in"));
    requestAnimationFrame(() => {
      const bar = w.querySelector(".chr-bar");
      if (bar) bar.style.width = "0%";
    });
    setTimeout(() => {
      w.classList.add("chr-out");
      setTimeout(() => w.remove(), 220);
    }, LIFETIME);
  }

  // Background confirms capture, then asks this tab to surface the widget.
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "SHOW_WIDGET") showWidget(msg.source, msg.text);
  });
})();
