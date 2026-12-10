const STORE_KEY = "shyamal_master_os_cfg_v1";

function logMsg(msg) {
  const box = document.getElementById("logBox");
  const ts = new Date().toLocaleTimeString();
  box.textContent = `[${ts}] ${msg}\n` + box.textContent;
}

function updateNetBadge() {
  const el = document.getElementById("netBadge");
  el.textContent = navigator.onLine ? "ONLINE 24x7" : "OFFLINE CACHE";
  el.style.background = navigator.onLine ? "#064e3b" : "#78350f";
  el.style.color = navigator.onLine ? "#6ee7b7" : "#fde68a";
}

function loadSettings() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    document.getElementById("cfgSupaUrl").value = data.supaUrl || "";
    document.getElementById("cfgSupaAnon").value = data.supaAnon || "";
    document.getElementById("cfgGhPat").value = data.ghPat || "";
    if (document.getElementById("cfgGemKey")) {
      document.getElementById("cfgGemKey").value = data.gemKey || "";
    }
    if (data.cachedStats) {
      document.getElementById("cntVault").textContent = data.cachedStats.vault ?? "-";
      document.getElementById("cntQuiz").textContent = data.cachedStats.quiz ?? "-";
      document.getElementById("cntStock").textContent = data.cachedStats.stock ?? "-";
    }
    return data;
  } catch {
    return {};
  }
}

function saveSettings() {
  const cur = loadSettings();
  cur.supaUrl = document.getElementById("cfgSupaUrl").value.trim().replace(/\/+$/, "");
  cur.supaAnon = document.getElementById("cfgSupaAnon").value.trim();
  cur.ghPat = document.getElementById("cfgGhPat").value.trim();
  if (document.getElementById("cfgGemKey")) {
    cur.gemKey = document.getElementById("cfgGemKey").value.trim();
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(cur));
  logMsg("Credentials saved safely inside browser localStorage only.");
}

async function runBrowserGemini() {
  saveSettings();
  const cfg = loadSettings();
  const q = (document.getElementById("gemPrompt").value || "").trim();
  const outEl = document.getElementById("gemReply");
  if (!cfg.gemKey || !q) {
    outEl.textContent = "Enter your Free Gemini API Key + prompt first.";
    return;
  }
  outEl.textContent = "Thinking via gemini-2.5-flash...";
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.gemKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: q }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1024 } }),
    });
    const data = await res.json();
    const txt = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    outEl.textContent = txt || JSON.stringify(data).slice(0, 300);
  } catch (err) {
    outEl.textContent = "Error: " + err.message;
  }
}

function clearSettings() {
  localStorage.removeItem(STORE_KEY);
  document.getElementById("cfgSupaUrl").value = "";
  document.getElementById("cfgSupaAnon").value = "";
  document.getElementById("cfgGhPat").value = "";
  logMsg("Cleared local device credentials.");
}

async function countTable(supaUrl, anonKey, table) {
  const res = await fetch(`${supaUrl}/rest/v1/${table}?select=id`, {
    method: "HEAD",
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Prefer: "count=exact" },
  });
  if (!res.ok) throw new Error(`${table} HTTP ${res.status}`);
  const cr = res.headers.get("content-range") || "*/0";
  return cr.split("/")[1] || "0";
}

async function refreshStats() {
  const cfg = loadSettings();
  if (!cfg.supaUrl || !cfg.supaAnon) {
    logMsg("Set Supabase URL & Anon Key first.");
    return;
  }
  try {
    const [vault, quiz, stock] = await Promise.all([
      countTable(cfg.supaUrl, cfg.supaAnon, "sharanya_vault_clone"),
      countTable(cfg.supaUrl, cfg.supaAnon, "quiz_bank_clone"),
      countTable(cfg.supaUrl, cfg.supaAnon, "stockbani_market_clone"),
    ]);
    document.getElementById("cntVault").textContent = vault;
    document.getElementById("cntQuiz").textContent = quiz;
    document.getElementById("cntStock").textContent = stock;
    cfg.cachedStats = { vault, quiz, stock };
    localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
    logMsg(`Synced live counts -> Vault:${vault}, Quiz:${quiz}, Stock:${stock}`);
  } catch (err) {
    logMsg(`Sync error (showing cached stats): ${err.message}`);
  }
}

async function dispatchWorkflow(repo, workflowFile, inputs) {
  const cfg = loadSettings();
  if (!cfg.ghPat) {
    logMsg("Enter GitHub PAT in Local Device Settings first.");
    return;
  }
  try {
    const payload = Object.keys(inputs || {}).length ? { ref: "main", inputs } : { ref: "main" };
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.ghPat}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 204) {
      logMsg(`Dispatched ${repo} -> ${workflowFile} cleanly.`);
    } else {
      const txt = await res.text();
      logMsg(`Dispatch HTTP ${res.status}: ${txt.slice(0, 120)}`);
    }
  } catch (err) {
    logMsg(`Dispatch failed: ${err.message}`);
  }
}

window.addEventListener("online", updateNetBadge);
window.addEventListener("offline", updateNetBadge);
updateNetBadge();
loadSettings();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
