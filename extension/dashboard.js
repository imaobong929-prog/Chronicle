// Chronicle — dashboard.js
// Review, organise, and export. Light mode. Works offline; AI structuring runs
// only when an API key is present and the network is reachable.

const MODEL = "claude-sonnet-4-20250514";
const API_URL = "https://api.anthropic.com/v1/messages";

const $ = (id) => document.getElementById(id);
const main = () => $("main");

const state = {
  entries: [],
  user: null,
  view: "timeline",
  filter: "all",
  expandedMonths: new Set(),
  pendingDelete: new Set()
};

// ---- Messaging -------------------------------------------------------------
function send(msg) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (res) => { void chrome.runtime.lastError; resolve(res || { ok: false }); });
    } catch (e) { resolve({ ok: false }); }
  });
}

async function refresh() {
  const res = await send({ type: "GET_ENTRIES" });
  state.entries = (res && res.entries) || [];
}

// ---- Utils -----------------------------------------------------------------
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function effType(e) { return e.aiType || e.type || "manual"; }
function isPraise(e) { return effType(e) === "praise"; }
function isDecision(e) { return effType(e) === "decision"; }
function displayText(e) { return e.aiSummary || e.text; }

function fmtMonth(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function fmtDay(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2000);
}

function allProjects() {
  return [...new Set(state.entries.map((e) => e.project).filter(Boolean))].sort();
}

// ---- Boot ------------------------------------------------------------------
async function boot() {
  const res = await send({ type: "GET_USER" });
  state.user = (res && res.user) || null;
  if (!state.user || !state.user.name) showSetup();
  else showApp();
}

function showSetup() {
  $("setup").style.display = "flex";
  $("app").style.display = "none";
  if (state.user) {
    $("suName").value = state.user.name || "";
    $("suRole").value = state.user.role || "";
    $("suKey").value = state.user.apiKey || "";
  }
  $("suStart").onclick = async () => {
    const user = {
      name: $("suName").value.trim(),
      role: $("suRole").value.trim(),
      apiKey: $("suKey").value.trim()
    };
    if (!user.name) { $("suName").focus(); return; }
    await send({ type: "SAVE_USER", user });
    state.user = user;
    showApp();
  };
}

async function showApp() {
  $("setup").style.display = "none";
  $("app").style.display = "flex";

  await refresh();
  $("totalCount").textContent = state.entries.length;

  // Expand most-recent month by default.
  const months = monthOrder();
  state.expandedMonths = new Set(months.length ? [months[0]] : []);

  document.querySelectorAll(".nav__item").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".nav__item").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      state.view = btn.dataset.view;
      render();
    };
  });
  $("editProfile").onclick = () => { showSetup(); };

  render();
  structurePending();
}

function monthOrder() {
  const set = new Map();
  for (const e of state.entries) {
    const key = fmtMonth(e.timestamp);
    if (!set.has(key)) set.set(key, new Date(e.timestamp).getTime());
  }
  return [...set.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

// ---- Render dispatch -------------------------------------------------------
function render() {
  $("totalCount").textContent = state.entries.length;
  if (state.view === "timeline") renderTimeline();
  else if (state.view === "project") renderProjects();
  else if (state.view === "brag") renderBrag();
}

// ---- Card ------------------------------------------------------------------
function projectOptions(selected) {
  let html = `<option value="">Untagged</option>`;
  for (const p of allProjects()) {
    html += `<option value="${esc(p)}" ${p === selected ? "selected" : ""}>${esc(p)}</option>`;
  }
  html += `<option value="__add__">Add project…</option>`;
  return html;
}

function cardHtml(e, withDot) {
  const t = effType(e);
  const structuring = e.structured === false && state.user && state.user.apiKey && navigator.onLine;

  let body = "";

  // Ribbon
  if (e.highlighted) body += `<div class="ribbon">★ Highlighted</div>`;

  body += `<div class="card__pad">`;

  // WHAT I DID / add context
  if (e.context) {
    body += `<div class="section-label">What I did</div><div class="context-text">${esc(e.context)}</div>`;
    body += `<hr class="divider-dashed" />`;
  } else {
    body += `<button class="add-context" data-addctx="${esc(e.id)}">+ Add context</button>`;
    body += `<div class="context-editor" data-editor="${esc(e.id)}" style="display:none;"></div>`;
    body += `<hr class="divider-dashed" />`;
  }

  // WHAT CAME OF IT
  body += `<div class="section-label">What came of it</div>`;
  if (structuring) {
    body += `<div class="skeleton"></div><div class="skeleton w70"></div>`;
  } else {
    body += `<div class="captured-text ${t}">${esc(displayText(e))}</div>`;
  }

  // Images
  const hasImages = e.images && e.images.length;
  if (hasImages || e.context) {
    body += `<div class="images">`;
    if (hasImages) {
      e.images.forEach((src, i) => {
        body += `<img src="${esc(src)}" data-img="${esc(e.id)}:${i}" alt="attachment" />`;
      });
    }
    body += `<button class="add-image" data-addimg="${esc(e.id)}">+ Add image</button></div>`;
  }

  body += `</div>`; // card__pad

  // Footer
  body += `<div class="card__foot">
    <span class="badge ${t}">${t}</span>
    <span class="src-text">${esc(e.source)}</span>
    <span class="time-text">${fmtTime(e.timestamp)}</span>
    ${e.aiRelevance === 3 ? `<span class="relevance-high">High signal</span>` : ""}
    <span class="foot-spacer"></span>
    <select class="proj-select" data-proj="${esc(e.id)}">${projectOptions(e.project)}</select>
    <button class="icon-btn star ${e.highlighted ? "on" : ""}" data-star="${esc(e.id)}" title="Highlight">${e.highlighted ? "★" : "☆"}</button>
    <button class="icon-btn del" data-del="${esc(e.id)}" title="Delete">✕</button>
  </div>`;

  const dot = withDot ? `<span class="card__dot ${t}"></span>` : "";
  return `<div class="card ${e.highlighted ? "highlighted" : ""}" data-id="${esc(e.id)}">${dot}${body}</div>`;
}

function wireCards(scope) {
  // Add context
  scope.querySelectorAll("[data-addctx]").forEach((btn) => {
    btn.onclick = () => openContextEditor(btn.dataset.addctx);
  });
  // Star
  scope.querySelectorAll("[data-star]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.star;
      const e = state.entries.find((x) => x.id === id);
      if (!e) return;
      e.highlighted = !e.highlighted;
      await send({ type: "UPDATE_ENTRY", id, patch: { highlighted: e.highlighted } });
      render();
    };
  });
  // Delete (inline confirm)
  scope.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.del;
      if (state.pendingDelete.has(id)) {
        state.pendingDelete.delete(id);
        await send({ type: "DELETE_ENTRY", id });
        await refresh();
        render();
      } else {
        state.pendingDelete.add(id);
        btn.textContent = "Sure?";
        btn.classList.add("confirm");
        setTimeout(() => {
          state.pendingDelete.delete(id);
          btn.textContent = "✕";
          btn.classList.remove("confirm");
        }, 2000);
      }
    };
  });
  // Project select
  scope.querySelectorAll("[data-proj]").forEach((sel) => {
    sel.onchange = async () => {
      const id = sel.dataset.proj;
      let val = sel.value;
      if (val === "__add__") {
        const name = (prompt("New project name:") || "").trim();
        if (!name) { render(); return; }
        val = name;
      }
      await send({ type: "UPDATE_ENTRY", id, patch: { project: val || null } });
      const e = state.entries.find((x) => x.id === id);
      if (e) e.project = val || null;
      render();
    };
  });
  // Image thumbnail open
  scope.querySelectorAll("[data-img]").forEach((img) => {
    img.onclick = () => openImage(img.getAttribute("src"));
  });
  // Add image
  scope.querySelectorAll("[data-addimg]").forEach((btn) => {
    btn.onclick = () => pickImage(btn.dataset.addimg);
  });
}

// ---- Context editor --------------------------------------------------------
function openContextEditor(id) {
  const editor = document.querySelector(`[data-editor="${CSS.escape(id)}"]`);
  const addBtn = document.querySelector(`[data-addctx="${CSS.escape(id)}"]`);
  if (!editor) return;
  if (addBtn) addBtn.style.display = "none";
  editor.style.display = "block";
  editor.innerHTML = `
    <div class="section-label">What I did</div>
    <textarea placeholder="What did you do here? Give this moment its backstory…"></textarea>
    <div class="context-editor__actions">
      <button class="mini-btn mini-btn--primary" data-save>Save</button>
      <button class="mini-btn" data-cancel>Cancel</button>
      <button class="mini-btn voicebtn" data-voice>● Voice</button>
    </div>`;
  const ta = editor.querySelector("textarea");
  ta.focus();

  editor.querySelector("[data-save]").onclick = async () => {
    const val = ta.value.trim();
    if (!val) { ta.focus(); return; }
    await send({ type: "UPDATE_ENTRY", id, patch: { context: val } });
    const e = state.entries.find((x) => x.id === id);
    if (e) e.context = val;
    render();
  };
  editor.querySelector("[data-cancel]").onclick = () => {
    editor.style.display = "none";
    editor.innerHTML = "";
    if (addBtn) addBtn.style.display = "inline-flex";
  };
  attachVoice(editor.querySelector("[data-voice]"), ta);
}

function attachVoice(btn, textarea) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (btn) btn.style.display = "none"; return; }
  const recog = new SR();
  recog.continuous = true; recog.interimResults = true; recog.lang = navigator.language || "en-US";
  let recording = false, base = "";
  btn.onclick = () => {
    if (recording) { recog.stop(); return; }
    base = textarea.value ? textarea.value.trim() + " " : "";
    try { recog.start(); } catch (e) { /* running */ }
  };
  recog.onstart = () => { recording = true; btn.classList.add("mini-btn--rec"); btn.textContent = "● Stop"; };
  recog.onresult = (ev) => {
    let t = "";
    for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
    textarea.value = base + t;
  };
  recog.onend = () => { recording = false; btn.classList.remove("mini-btn--rec"); btn.textContent = "● Voice"; };
  recog.onerror = () => { recording = false; btn.classList.remove("mini-btn--rec"); btn.textContent = "● Voice"; };
}

// ---- Images ----------------------------------------------------------------
let imageTargetId = null;
$("imgInput").addEventListener("change", async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!file || !imageTargetId) return;
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    const e = state.entries.find((x) => x.id === imageTargetId);
    if (!e) return;
    const images = Array.isArray(e.images) ? e.images.slice() : [];
    images.push(dataUrl);
    await send({ type: "UPDATE_ENTRY", id: imageTargetId, patch: { images } });
    e.images = images;
    render();
  } catch (err) {
    toast("Could not attach image.");
  }
});

function pickImage(id) {
  imageTargetId = id;
  $("imgInput").click();
}

function openImage(dataUrl) {
  try {
    const [meta, b64] = dataUrl.split(",");
    const mime = (meta.match(/data:(.*?);/) || [])[1] || "image/png";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    window.open(url, "_blank");
  } catch (e) {
    window.open(dataUrl, "_blank");
  }
}

// ---- Timeline view ---------------------------------------------------------
function filterEntries() {
  return state.entries.filter((e) => {
    if (state.filter === "all") return true;
    if (state.filter === "praise") return isPraise(e);
    if (state.filter === "decision") return isDecision(e);
    if (state.filter === "manual") return effType(e) === "manual";
    if (state.filter === "highlighted") return !!e.highlighted;
    return true;
  });
}

function renderTimeline() {
  const filtered = filterEntries();
  const monthName = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });

  let html = `<div class="view-head"><h1>Timeline</h1><div class="sub">${esc(monthName)} · ${state.entries.length} ${state.entries.length === 1 ? "entry" : "entries"}</div></div>`;

  const tabs = [
    ["all", "All"], ["praise", "Praise"], ["decision", "Decisions"], ["manual", "Manual"], ["highlighted", "★ Highlighted"]
  ];
  html += `<div class="tabs">${tabs.map(([k, label]) =>
    `<button class="tab ${state.filter === k ? "is-active" : ""}" data-filter="${k}">${label}</button>`).join("")}</div>`;

  if (!filtered.length) {
    html += emptyState("Nothing here yet.", "Chronicle is listening as you work.");
    main().innerHTML = html;
    main().querySelectorAll("[data-filter]").forEach(bindFilter);
    return;
  }

  // Group by month, preserving recency order.
  const groups = new Map();
  for (const e of filtered) {
    const key = fmtMonth(e.timestamp);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const ordered = [...groups.keys()].sort((a, b) =>
    new Date(groups.get(b)[0].timestamp) - new Date(groups.get(a)[0].timestamp));

  for (const month of ordered) {
    const items = groups.get(month).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const hl = items.filter((e) => e.highlighted).length;
    const expanded = state.expandedMonths.has(month);
    html += `<div class="month ${expanded ? "" : "collapsed"}" data-month="${esc(month)}">
      <div class="month__header" data-toggle="${esc(month)}">
        <span class="month__name">${esc(month)}</span>
        <span class="month__line"></span>
        <span class="month__stat">★ ${hl} highlighted · ${items.length} ${items.length === 1 ? "entry" : "entries"}</span>
        <span class="month__chev">▾</span>
      </div>
      <div class="month__collapsed-bar" data-toggle="${esc(month)}">${esc(month)} · ${items.length} entries — click to expand</div>
      <div class="month__body">${items.map((e) => cardHtml(e, true)).join("")}</div>
    </div>`;
  }

  main().innerHTML = html;
  main().querySelectorAll("[data-filter]").forEach(bindFilter);
  main().querySelectorAll("[data-toggle]").forEach((el) => {
    el.onclick = () => {
      const m = el.dataset.toggle;
      if (state.expandedMonths.has(m)) state.expandedMonths.delete(m);
      else state.expandedMonths.add(m);
      render();
    };
  });
  wireCards(main());
}

function bindFilter(btn) {
  btn.onclick = () => { state.filter = btn.dataset.filter; render(); };
}

// ---- Project view ----------------------------------------------------------
function renderProjects() {
  let html = `<div class="view-head"><h1>By project</h1></div>`;
  if (!state.entries.length) {
    html += emptyState("Nothing captured yet.", "Chronicle is listening as you work.");
    main().innerHTML = html;
    return;
  }

  const groups = new Map();
  for (const e of state.entries) {
    const key = e.project || "__untagged__";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const names = [...groups.keys()].sort((a, b) => {
    if (a === "__untagged__") return 1;
    if (b === "__untagged__") return -1;
    return a.localeCompare(b);
  });

  for (const key of names) {
    const items = groups.get(key).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const isUntagged = key === "__untagged__";
    const title = isUntagged ? "Untagged" : key;
    html += `<div class="proj-group">
      <div class="proj-group__title">
        <span class="${isUntagged ? "" : "editable"}" ${isUntagged ? "" : `data-rename="${esc(key)}"`}>${esc(title)}</span>
        <span class="proj-group__count">${items.length}</span>
      </div>
      ${items.map((e) => cardHtml(e, false)).join("")}
    </div>`;
  }

  main().innerHTML = html;
  wireCards(main());
  main().querySelectorAll("[data-rename]").forEach((el) => {
    el.onclick = async () => {
      const oldName = el.dataset.rename;
      const next = (prompt("Rename project:", oldName) || "").trim();
      if (!next || next === oldName) return;
      for (const e of state.entries.filter((x) => x.project === oldName)) {
        await send({ type: "UPDATE_ENTRY", id: e.id, patch: { project: next } });
        e.project = next;
      }
      render();
    };
  });
}

// ---- Empty state -----------------------------------------------------------
function emptyState(title, sub) {
  return `<div class="empty"><div class="empty__mark">C</div><div class="empty__title">${esc(title)}</div><div class="empty__sub">${esc(sub)}</div></div>`;
}

// ---- Brag file -------------------------------------------------------------
function renderBrag() {
  const u = state.user || {};
  const highlighted = state.entries.filter((e) => e.highlighted);
  const supporting = state.entries.filter((e) => !e.highlighted);

  const dates = state.entries.map((e) => new Date(e.timestamp)).sort((a, b) => a - b);
  const range = dates.length
    ? `${dates[0].toLocaleDateString(undefined, { month: "short", year: "numeric" })} – ${dates[dates.length - 1].toLocaleDateString(undefined, { month: "short", year: "numeric" })}`
    : "—";

  let html = `<div class="brag">`;
  html += `<div class="brag-actions">
    <button class="btn btn--primary" id="copyMd">Copy to clipboard</button>
    <button class="btn" id="downloadMd">Download .md</button>
  </div>`;

  html += `<div class="brag-doc">
    <div class="brag-doc__name">${esc(u.name || "Your Name")}</div>
    <div class="brag-doc__role">${esc(u.role || "")}</div>
    <div class="brag-doc__stats">
      <span>★ ${highlighted.length} highlighted</span>
      <span>${state.entries.length} entries</span>
      <span>${esc(range)}</span>
    </div>
  </div>`;

  // Highlighted section
  html += `<div class="brag-section">
    <div class="brag-section__head"><h2>★ Highlighted moments</h2><span class="count-badge">${highlighted.length}</span></div>`;
  if (!highlighted.length) {
    html += `<div class="brag-empty-hint">Star your strongest moments in the timeline to feature them here.</div>`;
  } else {
    html += renderProofGroups(highlighted);
  }
  html += `</div>`;

  // Supporting section
  if (supporting.length) {
    html += `<div class="brag-supporting"><h2>Supporting</h2>${renderProofGroups(supporting)}</div>`;
  }

  html += `</div>`;
  main().innerHTML = html;

  $("copyMd").onclick = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      toast("Copied!");
    } catch (e) { toast("Copy failed."); }
  };
  $("downloadMd").onclick = () => {
    const blob = new Blob([buildMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (u.name || "chronicle").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    a.href = url;
    a.download = `chronicle-${safeName}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };
}

function groupByProject(entries) {
  const groups = new Map();
  for (const e of entries) {
    const key = e.project || "Untagged";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups.entries()].sort((a, b) => {
    if (a[0] === "Untagged") return 1;
    if (b[0] === "Untagged") return -1;
    return a[0].localeCompare(b[0]);
  });
}

function renderProofGroups(entries) {
  let html = "";
  for (const [proj, items] of groupByProject(entries)) {
    html += `<div class="brag-proj"><div class="brag-proj__name">${esc(proj)}</div>`;
    for (const e of items.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))) {
      html += `<div class="proof">`;
      if (e.context) {
        html += `<div class="proof__did-label">What I did</div><div class="proof__did">${esc(e.context)}</div>`;
      }
      const meta = `${esc(e.source)} · ${fmtDay(e.timestamp)}`;
      if (isDecision(e)) {
        html += `<div class="proof__decision"><span class="check">✓</span>${esc(displayText(e))}<span class="proof__meta">— ${meta}</span></div>`;
      } else {
        html += `<div class="proof__praise">“${esc(displayText(e))}”<span class="proof__meta">— ${meta}</span></div>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
  }
  return html;
}

function buildMarkdown() {
  const u = state.user || {};
  const highlighted = state.entries.filter((e) => e.highlighted);
  const supporting = state.entries.filter((e) => !e.highlighted);
  const dates = state.entries.map((e) => new Date(e.timestamp)).sort((a, b) => a - b);
  const range = dates.length
    ? `${dates[0].toLocaleDateString(undefined, { month: "short", year: "numeric" })} – ${dates[dates.length - 1].toLocaleDateString(undefined, { month: "short", year: "numeric" })}`
    : "—";

  let md = `# ${u.name || "Career"} — Career Record\n${u.role ? u.role + " · " : ""}${range}\n\n`;

  md += `## ★ Highlighted Moments\n\n`;
  if (!highlighted.length) {
    md += `_No highlighted moments yet._\n\n`;
  } else {
    md += proofMarkdown(highlighted);
  }

  md += `---\n\n## Supporting\n\n`;
  md += supporting.length ? proofMarkdown(supporting) : `_None._\n\n`;

  md += `---\nGenerated by Chronicle · ${new Date().toLocaleDateString()} · ${state.entries.length} entries\n`;
  return md;
}

function proofMarkdown(entries) {
  let md = "";
  for (const [proj, items] of groupByProject(entries)) {
    md += `### ${proj}\n\n`;
    for (const e of items.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))) {
      if (e.context) md += `**What I did**\n${e.context}\n\n`;
      const meta = `${e.source} · ${fmtDay(e.timestamp)}`;
      if (isDecision(e)) {
        md += `✓ ${displayText(e)}\n  — ${meta}\n\n`;
      } else {
        md += `> "${displayText(e)}"\n> — ${meta}\n\n`;
      }
    }
  }
  return md;
}

// ---- AI structuring --------------------------------------------------------
async function callAnthropic(apiKey, text, source) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 300,
      messages: [{
        role: "user",
        content: `Take this raw captured work signal and return ONLY valid JSON, no preamble, no markdown:
{
  "type": "praise" | "decision",
  "summary": "one clean sentence — what happened",
  "suggested_project": "infer a short project name or null",
  "relevance": 1 | 2 | 3
}

relevance guide: 1 = polite/generic, 2 = specific and useful, 3 = high-impact, career-defining

Text: "${text}"
Source: ${source}`
      }]
    })
  });
  if (!res.ok) throw new Error("API " + res.status);
  const data = await res.json();
  const block = (data.content || []).find((c) => c.type === "text");
  return block ? block.text : "";
}

function parseJson(s) {
  if (!s) return null;
  let t = s.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a !== -1 && b !== -1) t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch (e) { return null; }
}

let structuring = false;
async function structurePending() {
  if (structuring) return;
  const apiKey = state.user && state.user.apiKey;

  // Manual entries never need AI — mark them structured so they never skeleton.
  const manualPending = state.entries.filter((e) => e.structured === false && e.type === "manual");
  for (const e of manualPending) {
    await send({ type: "UPDATE_ENTRY", id: e.id, patch: { structured: true } });
    e.structured = true;
  }

  if (!apiKey || !navigator.onLine) { if (manualPending.length) render(); return; }

  const pending = state.entries.filter((e) => e.structured === false);
  if (!pending.length) { if (manualPending.length) render(); return; }

  structuring = true;
  try {
    for (let i = 0; i < pending.length; i += 5) {
      if (!navigator.onLine) break;
      const batch = pending.slice(i, i + 5);
      await Promise.all(batch.map((e) => structureOne(apiKey, e)));
      render();
      if (i + 5 < pending.length) await new Promise((r) => setTimeout(r, 500));
    }
  } catch (e) {
    /* silent */
  } finally {
    structuring = false;
  }
}

async function structureOne(apiKey, entry) {
  try {
    const raw = await callAnthropic(apiKey, entry.text, entry.source);
    const parsed = parseJson(raw);
    const patch = { structured: true };
    if (parsed) {
      if (parsed.type === "praise" || parsed.type === "decision") patch.aiType = parsed.type;
      if (parsed.summary) patch.aiSummary = parsed.summary;
      if (parsed.suggested_project && parsed.suggested_project !== "null") {
        patch.aiProject = parsed.suggested_project;
        if (!entry.project) patch.project = parsed.suggested_project;
      }
      if ([1, 2, 3].includes(parsed.relevance)) patch.aiRelevance = parsed.relevance;
    }
    await send({ type: "UPDATE_ENTRY", id: entry.id, patch });
    Object.assign(entry, patch);
  } catch (e) {
    // Mark structured to prevent infinite retry; keep original text.
    await send({ type: "UPDATE_ENTRY", id: entry.id, patch: { structured: true } });
    entry.structured = true;
  }
}

// ---- Online recovery -------------------------------------------------------
window.addEventListener("online", () => { structurePending(); });

// ---- Go --------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", boot);
boot();
