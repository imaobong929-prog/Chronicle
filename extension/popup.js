// Chronicle — popup.js
const K_TODAY = "chronicle_today_count";
const $ = (id) => document.getElementById(id);

function send(msg) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (res) => { void chrome.runtime.lastError; resolve(res || { ok: false }); });
    } catch (e) { resolve({ ok: false }); }
  });
}

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtDate(d) {
  return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function truncate(s, n) { s = (s || "").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

async function load() {
  // Today count
  try {
    const d = await chrome.storage.local.get(K_TODAY);
    const rec = d[K_TODAY];
    $("todayCount").textContent = rec && rec.date === todayKey() ? rec.count : 0;
  } catch (e) { $("todayCount").textContent = "0"; }

  $("dateLabel").textContent = fmtDate(new Date());

  const res = await send({ type: "GET_ENTRIES" });
  const entries = (res && res.entries) || [];
  renderLast(entries[0]);
  populateProjects(entries);
}

function renderLast(entry) {
  const el = $("lastEntry");
  if (!entry) {
    el.className = "last__card last__card--empty";
    el.textContent = "Nothing captured yet.";
    return;
  }
  el.className = "last__card";
  el.innerHTML = "";
  const src = document.createElement("span");
  src.className = "last__src";
  src.textContent = entry.source || "Manual";
  const txt = document.createElement("div");
  txt.textContent = truncate(entry.text, 80);
  const time = document.createElement("div");
  time.className = "last__time";
  time.textContent = fmtTime(entry.timestamp);
  el.append(src, txt, time);
}

function populateProjects(entries) {
  const names = [...new Set(entries.map((e) => e.project).filter(Boolean))].sort();
  const sel = $("projectSelect");
  sel.innerHTML = "";
  sel.add(new Option("No project", ""));
  for (const n of names) sel.add(new Option(n, n));
  sel.add(new Option("Add project…", "__add__"));
}

$("projectSelect").addEventListener("change", (e) => {
  const np = $("newProject");
  if (e.target.value === "__add__") { np.style.display = "block"; np.focus(); }
  else np.style.display = "none";
});

function resolveProject() {
  const sel = $("projectSelect");
  if (sel.value === "__add__") {
    const name = $("newProject").value.trim();
    return name || null;
  }
  return sel.value || null;
}

let msgTimer = null;
function flash(text, ok = true) {
  const el = $("msg");
  el.textContent = text;
  el.style.color = ok ? "#2FA84F" : "#C0392B";
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { el.textContent = ""; }, 2600);
}

$("addBtn").addEventListener("click", async () => {
  const text = $("entryText").value.trim();
  if (!text) { flash("Type something first.", false); return; }
  $("addBtn").disabled = true;
  const project = resolveProject();
  const res = await send({ type: "MANUAL_ENTRY", text, project });
  $("addBtn").disabled = false;
  if (res && res.ok) {
    $("entryText").value = "";
    $("newProject").value = "";
    $("newProject").style.display = "none";
    flash("Added to Chronicle ✓");
    load();
  } else {
    flash("Could not save. Try again.", false);
  }
});

// Voice input
(function voice() {
  const btn = $("voiceBtn");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.style.display = "none"; return; }
  const recog = new SR();
  recog.continuous = true;
  recog.interimResults = true;
  recog.lang = navigator.language || "en-US";
  let recording = false, base = "";

  btn.addEventListener("click", () => {
    if (recording) { recog.stop(); return; }
    base = $("entryText").value ? $("entryText").value.trim() + " " : "";
    try { recog.start(); } catch (e) { /* already running */ }
  });
  recog.onstart = () => {
    recording = true;
    btn.classList.add("voice--rec");
    btn.querySelector(".voice__label").textContent = "Stop";
  };
  recog.onresult = (ev) => {
    let t = "";
    for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
    $("entryText").value = base + t;
  };
  recog.onerror = () => flash("Voice capture failed.", false);
  recog.onend = () => {
    recording = false;
    btn.classList.remove("voice--rec");
    btn.querySelector(".voice__label").textContent = "Record";
  };
})();

$("reviewBtn").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  window.close();
});

// ---- Connection (Chronicle API) --------------------------------------------
const DEFAULT_API_URL = "https://chronicle.vercel.app";

async function loadConnection() {
  const res = await send({ type: "GET_CONNECTION" });
  const connected = !!(res && res.connected);
  $("apiUrlInput").value = (res && res.apiUrl) || DEFAULT_API_URL;
  $("connConnected").style.display = connected ? "flex" : "none";
  $("connDisconnected").style.display = connected ? "none" : "flex";
}

function connFlash(text, ok = true) {
  const el = $("connMsg");
  el.textContent = text;
  el.style.color = ok ? "#2FA84F" : "#C0392B";
  setTimeout(() => { el.textContent = ""; }, 2600);
}

$("connectBtn").addEventListener("click", async () => {
  const token = $("tokenInput").value.trim();
  const apiUrl = $("apiUrlInput").value.trim() || DEFAULT_API_URL;
  if (!token) { connFlash("Paste your token first.", false); return; }
  const res = await send({ type: "SET_CONNECTION", token, apiUrl });
  if (res && res.ok) {
    $("tokenInput").value = "";
    connFlash("Connected ✓");
    await loadConnection();
    load();
  } else {
    connFlash("Could not connect. Try again.", false);
  }
});

$("disconnectLink").addEventListener("click", async (e) => {
  e.preventDefault();
  await send({ type: "DISCONNECT" });
  connFlash("Disconnected.");
  await loadConnection();
});

// Persist API URL edits even before connecting (useful for local testing).
$("apiUrlInput").addEventListener("change", () => {
  const apiUrl = $("apiUrlInput").value.trim() || DEFAULT_API_URL;
  send({ type: "SET_CONNECTION", apiUrl });
});

document.addEventListener("DOMContentLoaded", () => { load(); loadConnection(); });
load();
loadConnection();
