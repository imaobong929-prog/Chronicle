// Chronicle — background.js (MV3 service worker)
// Syncs captured signals, manual entries, and edits to the Chronicle API.
// chrome.storage.local is kept as an offline cache + a retry queue: when the
// network or API is unreachable, writes are stored locally and replayed later.

const API_DEFAULT = "https://chronicle.vercel.app";

const K_ENTRIES = "chronicle_entries"; // local cache / offline fallback
const K_USER = "chronicle_user";
const K_TODAY = "chronicle_today_count"; // { date, count }
const K_TOKEN = "chronicle_token"; // Chronicle API token
const K_API = "chronicle_api_url"; // API base URL
const K_QUEUE = "chronicle_sync_queue"; // pending ops while offline

// ---- Field mapping (camelCase <-> snake_case DB columns) -------------------
const TO_API = { aiSummary: "ai_summary", aiType: "ai_type", aiProject: "ai_project", aiRelevance: "ai_relevance" };
const FROM_API = { ai_summary: "aiSummary", ai_type: "aiType", ai_project: "aiProject", ai_relevance: "aiRelevance" };
const DROP = new Set(["user_id", "created_at", "createdAt", "userId"]);

function toApi(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (DROP.has(k)) continue;
    out[TO_API[k] || k] = v;
  }
  return out;
}
function fromApi(row) {
  const out = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (k === "user_id" || k === "created_at") continue;
    out[FROM_API[k] || k] = v;
  }
  if (!Array.isArray(out.images)) out.images = out.images || [];
  return out;
}

// ---- Credentials -----------------------------------------------------------
async function getCreds() {
  const d = await chrome.storage.local.get([K_TOKEN, K_API]);
  return {
    token: d[K_TOKEN] || null,
    apiUrl: (d[K_API] || API_DEFAULT).replace(/\/+$/, "")
  };
}

async function apiFetch(path, opts = {}, creds) {
  const c = creds || (await getCreds());
  if (!c.token) throw new Error("no-token");
  const res = await fetch(c.apiUrl + path, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + c.token,
      ...(opts.headers || {})
    }
  });
  if (!res.ok) throw new Error("http-" + res.status);
  return res.json();
}

// ---- Local cache helpers ---------------------------------------------------
async function getEntries() {
  try {
    const d = await chrome.storage.local.get(K_ENTRIES);
    return Array.isArray(d[K_ENTRIES]) ? d[K_ENTRIES] : [];
  } catch (e) {
    return [];
  }
}
async function setEntries(entries) {
  try {
    await chrome.storage.local.set({ [K_ENTRIES]: entries });
  } catch (e) {
    /* silent */
  }
}

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function bumpTodayCount() {
  try {
    const d = await chrome.storage.local.get(K_TODAY);
    const rec = d[K_TODAY] || {};
    const today = todayKey();
    const count = rec.date === today ? (rec.count || 0) + 1 : 1;
    await chrome.storage.local.set({ [K_TODAY]: { date: today, count } });
  } catch (e) {
    /* silent */
  }
}

function newEntry(partial) {
  return {
    id: crypto.randomUUID(),
    text: partial.text || "",
    context: null,
    source: partial.source || "Manual",
    url: partial.url || null,
    type: partial.type || "manual",
    project: partial.project || null,
    highlighted: false,
    timestamp: partial.timestamp || new Date().toISOString(),
    structured: false,
    aiSummary: null,
    aiType: null,
    aiProject: null,
    aiRelevance: null,
    images: []
  };
}

// ---- Offline retry queue ---------------------------------------------------
async function getQueue() {
  const d = await chrome.storage.local.get(K_QUEUE);
  return Array.isArray(d[K_QUEUE]) ? d[K_QUEUE] : [];
}
async function setQueue(q) {
  await chrome.storage.local.set({ [K_QUEUE]: q });
}
async function enqueue(op) {
  const q = await getQueue();
  q.push(op);
  await setQueue(q);
}
async function flushQueue() {
  const creds = await getCreds();
  if (!creds.token) return;
  const q = await getQueue();
  if (!q.length) return;
  const remaining = [];
  for (const op of q) {
    try {
      if (op.kind === "insert") {
        await apiFetch("/api/entries", { method: "POST", body: JSON.stringify(op.body) }, creds);
      } else if (op.kind === "update") {
        await apiFetch("/api/entries/" + op.id, { method: "PATCH", body: JSON.stringify(op.patch) }, creds);
      } else if (op.kind === "delete") {
        await apiFetch("/api/entries/" + op.id, { method: "DELETE" }, creds);
      }
    } catch (e) {
      remaining.push(op); // still offline / failing — keep for next attempt
    }
  }
  await setQueue(remaining);
}

// ---- Write paths (API-first, local fallback) -------------------------------
async function createEntry(entry) {
  // Always update local cache + today count immediately.
  const entries = await getEntries();
  entries.unshift(entry);
  await setEntries(entries);
  await bumpTodayCount();

  const creds = await getCreds();
  if (!creds.token) return entry;

  try {
    const { entry: row } = await apiFetch(
      "/api/entries",
      { method: "POST", body: JSON.stringify(toApi(entry)) },
      creds
    );
    if (row) {
      const merged = fromApi(row);
      const list = await getEntries();
      const i = list.findIndex((e) => e.id === entry.id);
      if (i >= 0) list[i] = merged;
      await setEntries(list);
      return merged;
    }
  } catch (e) {
    await enqueue({ kind: "insert", body: toApi(entry) });
  }
  return entry;
}

async function patchEntry(id, patch) {
  const entries = await getEntries();
  const target = entries.find((e) => e.id === id);
  if (target) {
    Object.assign(target, patch);
    await setEntries(entries);
  }

  const creds = await getCreds();
  if (creds.token) {
    try {
      await apiFetch("/api/entries/" + id, { method: "PATCH", body: JSON.stringify(toApi(patch)) }, creds);
    } catch (e) {
      await enqueue({ kind: "update", id, patch: toApi(patch) });
    }
  }
  return target || null;
}

async function removeEntry(id) {
  const entries = await getEntries();
  await setEntries(entries.filter((e) => e.id !== id));

  const creds = await getCreds();
  if (creds.token) {
    try {
      await apiFetch("/api/entries/" + id, { method: "DELETE" }, creds);
    } catch (e) {
      await enqueue({ kind: "delete", id });
    }
  }
}

async function listEntries() {
  const creds = await getCreds();
  if (creds.token) {
    try {
      const { entries } = await apiFetch("/api/entries", { method: "GET" }, creds);
      if (Array.isArray(entries)) {
        const mapped = entries.map(fromApi);
        await setEntries(mapped); // refresh offline cache
        flushQueue(); // opportunistically drain any pending writes
        return mapped;
      }
    } catch (e) {
      /* fall through to local cache */
    }
  }
  return getEntries();
}

// ---- Message routing -------------------------------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  switch (msg.type) {
    case "SIGNAL_DETECTED": {
      (async () => {
        try {
          const entry = await createEntry(
            newEntry({
              text: msg.text,
              source: msg.source,
              url: msg.url,
              type: msg.signalType || "praise",
              timestamp: msg.timestamp
            })
          );
          if (sender.tab && sender.tab.id != null) {
            chrome.tabs.sendMessage(
              sender.tab.id,
              { type: "SHOW_WIDGET", source: entry.source, text: entry.text },
              () => void chrome.runtime.lastError
            );
          }
          sendResponse({ ok: true, entry });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "MANUAL_ENTRY": {
      (async () => {
        try {
          const entry = await createEntry(
            newEntry({ text: msg.text, source: "Manual", url: msg.url || null, type: "manual", project: msg.project || null })
          );
          sendResponse({ ok: true, entry });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "DELETE_ENTRY": {
      (async () => {
        try {
          await removeEntry(msg.id);
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "UPDATE_ENTRY": {
      (async () => {
        try {
          const entry = await patchEntry(msg.id, msg.patch && typeof msg.patch === "object" ? msg.patch : {});
          sendResponse({ ok: true, entry });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "GET_ENTRIES": {
      (async () => {
        sendResponse({ ok: true, entries: await listEntries() });
      })();
      return true;
    }

    case "GET_USER": {
      (async () => {
        try {
          const d = await chrome.storage.local.get(K_USER);
          sendResponse({ ok: true, user: d[K_USER] || null });
        } catch (e) {
          sendResponse({ ok: false, user: null });
        }
      })();
      return true;
    }

    case "SAVE_USER": {
      (async () => {
        try {
          await chrome.storage.local.set({ [K_USER]: msg.user || {} });
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "GET_CONNECTION": {
      (async () => {
        const { token, apiUrl } = await getCreds();
        sendResponse({ ok: true, connected: !!token, apiUrl });
      })();
      return true;
    }

    case "SET_CONNECTION": {
      (async () => {
        try {
          const set = {};
          if (typeof msg.token === "string") set[K_TOKEN] = msg.token.trim();
          if (typeof msg.apiUrl === "string" && msg.apiUrl.trim()) {
            set[K_API] = msg.apiUrl.trim().replace(/\/+$/, "");
          }
          await chrome.storage.local.set(set);
          await flushQueue();
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    case "DISCONNECT": {
      (async () => {
        await chrome.storage.local.remove(K_TOKEN);
        sendResponse({ ok: true });
      })();
      return true;
    }

    default:
      return false;
  }
});

// ---- Alarms: end-of-day review + periodic sync flush -----------------------
function getTodayAt6PM() {
  const now = new Date();
  const t = new Date();
  t.setHours(18, 0, 0, 0);
  if (t <= now) t.setDate(t.getDate() + 1);
  return t.getTime();
}

function ensureAlarms() {
  chrome.alarms.create("eod_review", { when: getTodayAt6PM(), periodInMinutes: 1440 });
  chrome.alarms.create("sync_flush", { periodInMinutes: 1 });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarms();
  flushQueue();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.get("eod_review", (a) => { if (!a) ensureAlarms(); });
  flushQueue();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "sync_flush") {
    flushQueue();
    return;
  }
  if (alarm.name !== "eod_review") return;
  try {
    const entries = await getEntries();
    const today = todayKey();
    const count = entries.filter((e) => todayKey(new Date(e.timestamp)) === today).length;
    if (count <= 0) return;

    chrome.notifications.create(`eod_${Date.now()}`, {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Chronicle · end of day",
      message: `You had ${count} moment${count === 1 ? "" : "s"} captured today. Ready to review?`,
      priority: 1
    });
  } catch (e) {
    /* silent */
  }
});

function openDashboard() {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
}

chrome.notifications.onClicked.addListener((id) => {
  if (id.startsWith("eod_")) {
    openDashboard();
    chrome.notifications.clear(id);
  }
});
