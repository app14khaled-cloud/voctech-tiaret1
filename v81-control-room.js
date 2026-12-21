// VocTech Tiaret v81-PRO Control Room Controller
const STORAGE_KEY = "voctech_v81_roster";
const LOG_KEY = "voctech_v81_logs";
const CFG_KEY = "voctech_v81_cfg";
const OUTBOX_KEY = "voctech_v81_outbox";
const DB_NAME = "voctech_v81_vault";
const CHANNEL_NAME = "voctech_v81_sync";

const INSTITUTIONS = Array.from({ length: 36 }, (_, i) => {
  const code = i === 0 ? "TOK-1400" : `CFP-${1400 + i}`;
  return { code, name: i === 0 ? "معهد التكوين المهني تيارت (TOK-1400)" : `مؤسسة تكوين رقم ${i + 1} (${code})` };
});

const bc = ("BroadcastChannel" in window) ? new BroadcastChannel(CHANNEL_NAME) : null;

let state = {
  roster: loadJSON(STORAGE_KEY, [
    { id: "seed-1", name: "خالد بن خالد", portal: "TOK-1400", rank: "أستاذ متخصص", spec: "رياضيات", req: 18, done: 10, source: "إدارة" }
  ]),
  logs: loadJSON(LOG_KEY, []),
  outbox: loadJSON(OUTBOX_KEY, []),
  cfg: loadJSON(CFG_KEY, { webhookUrl: "", portalSecret: "TIARET-V81-HMAC-KEY", linkTtlHours: 72 }),
  pendingImport: [],
  chainVerified: true
};

state.snaps = loadJSON("voctech_v81_snaps", []);
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtTime = t => { const d = new Date(t); return isNaN(d) ? String(t) : d.toLocaleString("ar-DZ", { hour12: false }); };
const safeEq = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
function dl(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
function normRec(rec) {
  const num = v => Math.max(0, Number(v) || 0);
  const txt = (v, d, n = 120) => (String(v ?? "").trim() || d).slice(0, n);
  const id = String(rec.id || "").replace(/[^\w-]/g, "") || `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return { id, name: txt(rec.name, ""), portal: txt(rec.portal, "TOK-1400", 20), rank: txt(rec.rank, "أستاذ متخصص"), spec: txt(rec.spec, "عام"), req: num(rec.req), done: num(rec.done), source: txt(rec.source, "إدارة", 60) };
}

// IndexedDB mirror for resilient browser storage
function idbPut(store, key, value) {
  if (!("indexedDB" in window)) return;
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => {
    if (!req.result.objectStoreNames.contains("vault")) req.result.createObjectStore("vault");
  };
  req.onsuccess = () => {
    const tx = req.result.transaction("vault", "readwrite");
    tx.objectStore("vault").put({ key, value, updatedAt: Date.now() }, key);
  };
}

async function sha256Hex(input) {
  const enc = new TextEncoder().encode(input);
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261;
  for (let i = 0; i < enc.length; i++) { h ^= enc[i]; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

async function hmacSha256Hex(secret, message) {
  if (crypto?.subtle) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
    return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  }
  return sha256Hex(`${secret}:${message}`);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.roster));
  localStorage.setItem(LOG_KEY, JSON.stringify(state.logs.slice(0, 120)));
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(state.outbox.slice(0, 200)));
  localStorage.setItem(CFG_KEY, JSON.stringify(state.cfg));
  idbPut("vault", "roster", state.roster);
  idbPut("vault", "logs", state.logs.slice(0, 120));
}

let logQueue = Promise.resolve();
function addLog(event, status = "ناجح") {
  logQueue = logQueue.then(async () => {
    const prevHash = state.logs[0]?.hash || "GENESIS-V81";
    const time = new Date().toISOString();
    const hash = await sha256Hex(`${prevHash}|${time}|${event}|${status}`);
    state.logs.unshift({ time, event, status, prevHash, hash });
    saveState();
    renderLogs();
  }).catch(() => {});
  return logQueue;
}

async function verifyAuditChain() {
  let ok = true;
  for (let i = 0; i < state.logs.length; i++) {
    const l = state.logs[i], older = state.logs[i + 1];
    if (await sha256Hex(`${l.prevHash}|${l.time}|${l.event}|${l.status}`) !== l.hash || (older && l.prevHash !== older.hash)) { ok = false; break; }
  }
  state.chainVerified = ok;
  const el = document.getElementById("chainBadge");
  if (el) {
    el.textContent = ok ? "سلسلة التدقيق SHA-256 سليمة" : "تنبيه: تم العبث بسجل التدقيق";
    el.className = `pill ${ok ? "ok" : "neg"}`;
  }
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.getElementById("toastWrap").appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function initPortals() {
  const opts = INSTITUTIONS.map(x => `<option value="${x.code}">${x.name}</option>`).join("");
  document.getElementById("portalSelect").innerHTML = opts;
  document.getElementById("fPortal").innerHTML = opts;
  document.getElementById("filterPortal").innerHTML = `<option value="all">كل المؤسسات</option>` + opts;
  document.getElementById("webhookUrl").value = state.cfg.webhookUrl || "";
  document.getElementById("portalSecret").value = state.cfg.portalSecret || "TIARET-V81-HMAC-KEY";
  document.getElementById("linkTtlHours").value = state.cfg.linkTtlHours || 72;
  document.getElementById("termEnd").value = state.cfg.termEnd || "";
  updatePortalLinkPreview();
}

async function updatePortalLinkPreview() {
  const code = document.getElementById("portalSelect").value || "TOK-1400";
  const exp = Date.now() + (Number(state.cfg.linkTtlHours) || 72) * 3600 * 1000;
  const sig = await hmacSha256Hex(state.cfg.portalSecret, `${code}.${exp}`);
  const base = `${location.origin}${location.pathname}`;
  document.getElementById("signedLinkBox").textContent = `${base}?portal=${encodeURIComponent(code)}&exp=${exp}&sig=${sig}`;
}

function copyPortalLink() {
  const txt = document.getElementById("signedLinkBox").textContent;
  navigator.clipboard?.writeText(txt);
  toast("تم نسخ الرابط الموقّع بـ HMAC-SHA256");
}

async function verifyUrlGuard() {
  const params = new URLSearchParams(location.search);
  const portal = params.get("portal");
  const exp = Number(params.get("exp") || 0);
  const sig = params.get("sig") || "";
  if (!portal && !sig && !exp) return;
  const expected = await hmacSha256Hex(state.cfg.portalSecret, `${portal || ""}.${exp}`);
  const expired = !exp || Date.now() > exp;
  const known = INSTITUTIONS.some(i => i.code === portal);
  if (!known || expired || !safeEq(sig, expected)) {
    document.body.classList.add("locked");
    document.getElementById("accessGuard").style.display = "block";
    addLog(`رفض رابط بوابة (${String(portal || "مفقود").slice(0, 20)} / ${expired ? "منتهي" : "توقيع أو مؤسسة غير صالحة"})`, "محظور");
  } else {
    document.body.classList.add("portal-mode");
    const sel = document.getElementById("portalSelect");
    sel.value = portal; sel.disabled = true;
    document.getElementById("sessionLabel").textContent = `وضع بوابة المؤسسة: ${portal} — إرسال البيانات فقط`;
    switchTab("portal");
    toast(`تم التحقق من بوابة ${portal} (HMAC صالح)`);
  }
}

function testTamperedLink() {
  document.getElementById("accessGuard").style.display = "block";
  addLog("اختبار رفض رابط معدل أو منتهي", "محظور");
  toast("تم تفعيل حارس الوصول HMAC");
}

function restoreAdminSession() {
  location.replace(location.pathname);
}

function switchTab(tab) {
  if (document.body.classList.contains("portal-mode") && tab !== "portal") return;
  document.body.classList.remove("locked");
  document.getElementById("accessGuard").style.display = "none";
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab").forEach(s => s.classList.toggle("active", s.id === `tab-${tab}`));
}
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

function upsertRecord(rec, broadcast = true) {
  const item = normRec(rec);
  if (!item.name) return false;
  const i = state.roster.findIndex(r => r.id === item.id);
  if (i >= 0) state.roster[i] = item; else state.roster.unshift(item);
  saveState();
  renderAll();
  addLog(`${i >= 0 ? "تحديث" : "إضافة"} ${item.name} (${item.portal})`, "محفوظ");
  if (broadcast && bc) bc.postMessage({ type: "UPSERT", item });
  enqueueOrSendWebhook(item);
  return true;
}

async function enqueueOrSendWebhook(payload) {
  const url = (state.cfg.webhookUrl || "").trim();
  if (!url) return;
  const entry = { id: `tx-${Date.now()}`, url, payload, createdAt: new Date().toISOString() };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ version: "v81-pro", ...entry })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    addLog(`Webhook POST (${res.status})`, "متزامن");
  } catch {
    state.outbox.unshift(entry);
    saveState();
    renderOutbox();
    addLog("أُضيف إلى صندوق الصادر (Outbox) لإعادة الإرسال", "مؤجل");
  }
}

async function flushOutbox() {
  const url = (state.cfg.webhookUrl || "").trim();
  if (!url) return toast("أدخل رابط Webhook أولاً");
  const remaining = [];
  let sent = 0;
  for (const item of state.outbox) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ version: "v81-pro", flush: true, ...item })
      });
      if (!res.ok) throw new Error("fail");
      sent++;
    } catch {
      remaining.push(item);
    }
  }
  state.outbox = remaining;
  saveState();
  renderOutbox();
  toast(`تم إرسال ${sent} عنصر من صندوق الصادر (المتبقي: ${remaining.length})`);
}

function syncNow() {
  if (bc) bc.postMessage({ type: "SYNC_REQUEST", count: state.roster.length });
  enqueueOrSendWebhook({ rosterCount: state.roster.length, roster: state.roster });
  flushOutbox();
  toast("تمت مزامنة السجل الرئيسي");
}

if (bc) {
  bc.onmessage = (e) => {
    if (e.data?.type === "UPSERT" && e.data.item) {
      state.roster = loadJSON(STORAGE_KEY, state.roster);
      renderAll();
      addLog(`استقبال بث مباشر: ${e.data.item.name}`, "مباشر");
      toast(`وصل تحديث جديد: ${e.data.item.name}`);
    }
  };
}

document.getElementById("quickForm").addEventListener("submit", (e) => {
  e.preventDefault();
  upsertRecord({
    name: fName.value, portal: fPortal.value, rank: fRank.value,
    spec: fSpec.value, req: fReq.value, done: fDone.value, source: "الواجهة الرئيسية"
  });
  e.target.reset();
  fRank.value = "أستاذ متخصص"; fReq.value = 18; fDone.value = 0;
  toast("تم إرسال البيانات إلى الواجهة الرئيسية");
});

document.getElementById("portalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const portal = document.getElementById("portalSelect").value;
  upsertRecord({
    name: pName.value, portal, rank: pRank.value,
    spec: pSpec.value, req: pReq.value, done: pDone.value, source: `بوابة ${portal}`
  });
  e.target.reset();
  pRank.value = "أستاذ متخصص"; pSpec.value = "رياضيات"; pReq.value = 18; pDone.value = 10;
  switchTab("dashboard");
  toast("تم إرسال بيانات الأستاذ إلى الإدارة وظهرت في الواجهة الرئيسية");
});

function renderOutbox() {
  const el = document.getElementById("outboxCount");
  if (el) el.textContent = `صندوق الصادر: ${state.outbox.length}`;
}

function renderLogs() {
  document.getElementById("logTable").innerHTML = state.logs.slice(0, 20).map(l =>
    `<tr><td>${esc(fmtTime(l.time))}</td><td>${esc(l.event)}</td><td><span class="pill info">${esc(l.status)}</span></td><td class="mono">${esc((l.hash || "").slice(0, 10))}…</td></tr>`
  ).join("") || `<tr><td colspan="4" style="color:var(--muted)">لا توجد سجلات بعد</td></tr>`;
  verifyAuditChain();
}

function renderAll() {
  const g = id => document.getElementById(id);
  const q = (g("searchStaff").value || "").trim().toLowerCase();
  const fp = g("filterPortal")?.value || "all";
  const sortBy = g("sortStaff")?.value || "recent";
  const net = r => (Number(r.done) || 0) - (Number(r.req) || 0);
  const ratio = r => (r.req > 0 ? r.done / r.req : 1);
  const filtered = state.roster.filter(r =>
    (fp === "all" || r.portal === fp) && (!q || [r.name, r.portal, r.rank, r.spec].some(v => String(v).toLowerCase().includes(q))));
  if (sortBy === "name") filtered.sort((a, b) => a.name.localeCompare(b.name, "ar"));
  else if (sortBy === "net") filtered.sort((a, b) => net(a) - net(b));
  else if (sortBy === "pct") filtered.sort((a, b) => ratio(a) - ratio(b));

  const totalReq = state.roster.reduce((a, b) => a + (Number(b.req) || 0), 0);
  const totalDone = state.roster.reduce((a, b) => a + (Number(b.done) || 0), 0);
  const pct = totalReq > 0 ? Math.min(100, Math.round((totalDone / totalReq) * 100)) : 0;
  g("kpiCount").textContent = state.roster.length;
  g("kpiDone").textContent = `${totalDone} س`;
  g("kpiReq").textContent = `${totalReq} س`;
  g("kpiNet").textContent = `${totalDone - totalReq} س`;
  g("completionBar").style.width = `${pct}%`;
  g("completionLabel").textContent = `${pct}%`;

  const rowHTML = (r, full) => {
    const diff = net(r);
    const action = full
      ? `<button class="btn secondary" onclick="editRec('${esc(r.id)}')">تعديل</button> <button class="btn danger" onclick="deleteRec('${esc(r.id)}')">حذف</button>`
      : `<button class="btn secondary" onclick="switchTab('staff')">فتح</button>`;
    return `<tr><td>${esc(r.name)}</td><td>${esc(r.portal)}</td><td>${esc(r.rank)}</td><td>${esc(r.spec)}</td>
      <td>${esc(r.req)}</td><td>${esc(r.done)}</td><td><span class="pill ${diff >= 0 ? "ok" : "neg"}">${diff} س</span></td><td>${esc(r.source)}</td><td>${action}</td></tr>`;
  };
  g("dashRoster").innerHTML = state.roster.slice(0, 10).map(r => rowHTML(r, false)).join("");
  g("fullRoster").innerHTML = filtered.map(r => rowHTML(r, true)).join("");

  const by = {};
  state.roster.forEach(r => { const o = (by[r.portal] ||= { req: 0, done: 0, n: 0 }); o.req += Number(r.req) || 0; o.done += Number(r.done) || 0; o.n++; });
  g("instMissing").textContent = `لم ترسل بعد: ${INSTITUTIONS.filter(i => !by[i.code]).length} من ${INSTITUTIONS.length}`;
  g("instChart").innerHTML = Object.entries(by)
    .map(([c, o]) => ({ c, o, p: o.req ? Math.min(100, Math.round(o.done / o.req * 100)) : 0 }))
    .sort((a, b) => a.p - b.p)
    .map(({ c, o, p }) => `<div style="margin-bottom:9px"><div style="display:flex;justify-content:space-between;font-size:12px"><span>${esc(c)} <small style="color:var(--muted)">(${o.n})</small></span><b>${p}%</b></div><div class="bar-wrap"><div class="bar-fill" style="width:${p}%"></div></div></div>`).join("")
    || `<p style="color:var(--muted);margin:0">لا توجد بيانات بعد.</p>`;
  const ent = Object.entries(by).map(([c, o]) => ({ c, p: o.req ? o.done / o.req * 100 : 0 }));
  const mean = ent.reduce((a, x) => a + x.p, 0) / (ent.length || 1);
  const sd = Math.sqrt(ent.reduce((a, x) => a + (x.p - mean) ** 2, 0) / (ent.length || 1));
  const al = [];
  ent.filter(x => sd > 0 && (x.p - mean) / sd < -1.5).forEach(x => al.push(["neg", `${x.c}: إنجاز ${Math.round(x.p)}% — أدنى بكثير من متوسط المؤسسات (${Math.round(mean)}%)`]));
  state.roster.filter(r => net(r) <= -10).slice(0, 5).forEach(r => al.push(["warn", `${r.name} (${r.portal}): عجز ${-net(r)} ساعة`]));
  const miss = INSTITUTIONS.filter(i => !by[i.code]).length;
  if (miss) al.push(["info", `${miss} مؤسسة لم ترسل بياناتها بعد`]);
  g("alerts").innerHTML = al.map(([k, t]) => `<li><span class="pill ${k}">●</span> ${esc(t)}</li>`).join("") || `<li>لا تنبيهات — المؤشرات سليمة</li>`;
  if (state.roster.length) {
    const day = new Date().toISOString().slice(0, 10), cur = { d: day, req: totalReq, done: totalDone, n: state.roster.length }, sn = state.snaps, last = sn[sn.length - 1];
    if (last?.d === day) { if (JSON.stringify(last) !== JSON.stringify(cur)) { sn[sn.length - 1] = cur; localStorage.setItem("voctech_v81_snaps", JSON.stringify(sn)); } }
    else { state.snaps = sn.concat(cur).slice(-90); localStorage.setItem("voctech_v81_snaps", JSON.stringify(state.snaps)); }
  }
  const pts = state.snaps.map(s => (s.req ? Math.min(100, s.done / s.req * 100) : 0));
  const line = pts.length > 1 ? `<polyline fill="none" stroke="var(--accent-2)" stroke-width="2" points="${pts.map((p, i) => `${(i / (pts.length - 1) * 280 + 10).toFixed(1)},${(70 - p * 0.6).toFixed(1)}`).join(" ")}"/>` : "";
  g("trend").innerHTML = `<svg viewBox="0 0 300 80" style="width:100%;height:90px"><line x1="10" y1="70" x2="290" y2="70" stroke="var(--border)"/>${line}</svg>` + (pts.length < 2 ? `<small style="color:var(--muted)">يتشكل المنحنى مع تراكم اللقطات اليومية.</small>` : `<small style="color:var(--muted)">تطور نسبة الإنجاز خلال ${pts.length} يوماً</small>`);
  g("donut").innerHTML = `<svg viewBox="0 0 90 90" width="96"><circle cx="45" cy="45" r="36" fill="none" stroke="var(--border)" stroke-width="10"/><circle cx="45" cy="45" r="36" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${pct * 2.262} 226.2" transform="rotate(-90 45 45)"/><text x="45" y="51" text-anchor="middle" fill="var(--text)" font-size="17" font-weight="800">${pct}%</text></svg>`;
  renderPredict();
  renderOutbox();
  renderLogs();
}

function deleteRec(id) {
  const r = state.roster.find(x => x.id === id);
  if (!r || !confirm(`حذف السجل «${r.name}»؟`)) return;
  snap();
  state.roster = state.roster.filter(x => x.id !== id);
  saveState();
  renderAll();
  addLog(`حذف ${r.name}`, "محذوف");
  toast("تم حذف السجل");
}
function clearRoster() {
  if (!state.roster.length || !confirm(`سيتم حذف ${state.roster.length} سجلاً نهائياً. يُنصح بتصدير نسخة احتياطية أولاً. متابعة؟`)) return;
  snap();
  state.roster = [];
  saveState();
  renderAll();
  addLog("تفريغ السجل الرئيسي", "محذوف");
  toast("تم تفريغ الملف");
}
function exportCSV() {
  const safe = v => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const header = ["الاسم", "المؤسسة", "الرتبة", "التخصص", "المطلوبة", "المنجزة", "المصدر"];
  const lines = [header.join(",")].concat(state.roster.map(r => [r.name, r.portal, r.rank, r.spec, r.req, r.done, r.source].map(safe).join(",")));
  dl(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" }), "voctech-tiaret-v81-pro.csv");
}
const b64 = u => { let s = ""; for (const x of new Uint8Array(u)) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pass, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function exportBackup() {
  let out = JSON.stringify({ version: "81.5", exportedAt: new Date().toISOString(), roster: state.roster, tasks: state.tasks });
  const pass = crypto?.subtle ? (prompt("كلمة مرور لتشفير النسخة (AES-256) — اتركها فارغة لنسخة غير مشفرة:") || "") : "";
  if (pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(pass, salt), new TextEncoder().encode(out));
    out = JSON.stringify({ enc: "AES-GCM-256/PBKDF2-250k", salt: b64(salt), iv: b64(iv), data: b64(ct) });
  }
  dl(new Blob([out], { type: "application/json" }), `voctech-backup-${new Date().toISOString().slice(0, 10)}${pass ? ".enc" : ""}.json`);
  addLog(pass ? "تصدير نسخة احتياطية مشفرة" : "تصدير نسخة احتياطية", "ناجح");
}
async function importBackup(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    let d = JSON.parse(await f.text());
    if (d.enc) {
      const pass = prompt("النسخة مشفرة — أدخل كلمة المرور:") || "";
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(d.iv) }, await deriveKey(pass, unb64(d.salt)), unb64(d.data)).catch(() => null);
      if (!pt) return toast("كلمة المرور خاطئة أو الملف تالف");
      d = JSON.parse(new TextDecoder().decode(pt));
    }
    if (!Array.isArray(d.roster)) throw new Error("bad");
    if (!confirm(`استبدال السجل الحالي بـ ${d.roster.length} سجلاً من النسخة الاحتياطية؟`)) return;
    snap();
    state.roster = d.roster.map(normRec).filter(r => r.name);
    if (Array.isArray(d.tasks)) { state.tasks = d.tasks.map(t => ({ ...t, id: String(t.id).replace(/[^\w-]/g, "") })).filter(t => t.title && COLS.some(c => c[0] === t.col)); saveTasks(); renderBoard(); }
    saveState(); renderAll();
    addLog(`استعادة نسخة احتياطية (${state.roster.length} سجل)`, "محفوظ");
    toast("تمت استعادة النسخة الاحتياطية");
  } catch { toast("ملف النسخة الاحتياطية غير صالح"); }
  finally { e.target.value = ""; }
}

function downloadTemplateCSV() {
  const csv = "\uFEFFالاسم,المؤسسة,الرتبة,التخصص,المطلوبة,المنجزة\r\nسعيد بن موسى,TOK-1400,أستاذ متخصص,إعلام آلي,18,18\r\n";
  dl(new Blob([csv], { type: "text/csv;charset=utf-8;" }), "template-voctech.csv");
}
let xlsxP;
function loadXLSX() {
  return (xlsxP ||= new Promise((ok, no) => {
    if (window.XLSX) return ok();
    const s = document.createElement("script");
    s.src = "./vendor/xlsx.full.min.js"; s.onload = ok;
    s.onerror = () => { xlsxP = null; no(new Error("xlsx")); };
    document.head.appendChild(s);
  }));
}
const toLatin = v => String(v ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776);
async function readTable(file) {
  if (/\.(xlsx|xls|xlsm|ods)$/i.test(file.name)) {
    await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
      .map(r => r.map(x => String(x).trim())).filter(r => r.some(Boolean));
  }
  const text = (await file.text()).replace(/^\uFEFF/, "");
  return parseCSV(text, detectSep(text.split(/\r?\n/, 1)[0]));
}
function parseCSV(text, sep) {
  const rows = []; let row = [], cur = "", q = false;
  const flush = () => { row.push(cur); cur = ""; if (row.some(x => x.trim())) rows.push(row.map(x => x.trim())); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; flush(); }
    else cur += c;
  }
  flush();
  return rows;
}
function detectSep(line) {
  const c = { ";": 0, ",": 0, "\t": 0 };
  for (const ch of line) if (ch in c) c[ch]++;
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
}

document.getElementById("fileInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 15e6) return toast("الملف أكبر من 15 ميغابايت");
  let rows;
  try { rows = await readTable(file); } catch { return toast("تعذر قراءة الملف (تأكد من أنه Excel أو CSV سليم)"); }
  if (rows.length < 2) return toast("الملف فارغ أو غير صالح");
  const headers = rows[0];
  const idx = (names, def) => { const i = headers.findIndex(h => names.some(n => h.toLowerCase().includes(n))); return i >= 0 ? i : def; };
  const iName = idx(["اسم", "name"], 0), iPortal = idx(["مؤسس", "بوابة", "portal", "رمز"], 1), iRank = idx(["رتب", "rank"], 2);
  const iSpec = idx(["تخصص", "spec"], 3), iReq = idx(["مطلوب", "req"], 4), iDone = idx(["منجز", "done"], 5);
  const codes = new Set(INSTITUTIONS.map(i => i.code));
  const seen = new Set(state.roster.map(r => `${normalizeAr(r.name)}|${r.portal}`));
  state.pendingImport = rows.slice(1, 2001).map(cols => {
    const name = (cols[iName] || "").trim(), portal = (cols[iPortal] || "").trim();
    const rank = cols[iRank] || "أستاذ متخصص", spec = cols[iSpec] || "عام";
    const req = Number(toLatin(cols[iReq] || 0)), done = Number(toLatin(cols[iDone] || 0));
    let status = "صالح", note = "جاهز للدمج";
    if (!name) { status = "مرفوض"; note = "الاسم مفقود"; }
    else if (!codes.has(portal)) { status = "مرفوض"; note = "رمز المؤسسة غير معروف"; }
    else if (!(req >= 0) || !(done >= 0)) { status = "مرفوض"; note = "ساعات غير صالحة"; }
    else { const k = `${normalizeAr(name)}|${portal}`; if (seen.has(k)) { status = "مكرر"; note = "موجود مسبقاً أو مكرر في الملف"; } else seen.add(k); }
    return { name, portal, rank, spec, req, done, status, note };
  });
  const c = s => state.pendingImport.filter(x => x.status === s).length;
  document.getElementById("commitImportBtn").disabled = c("صالح") === 0;
  document.getElementById("importSummary").textContent = `تم فحص ${state.pendingImport.length} صفاً — صالح: ${c("صالح")} | مكرر: ${c("مكرر")} | مرفوض: ${c("مرفوض")}`;
  document.getElementById("importPreview").innerHTML = state.pendingImport.map(r =>
    `<tr><td><span class="pill ${r.status === "صالح" ? "ok" : r.status === "مكرر" ? "warn" : "neg"}">${esc(r.status)}</span></td><td>${esc(r.name)}</td><td>${esc(r.portal)}</td><td>${esc(r.rank)}</td><td>${esc(r.spec)}</td><td>${esc(r.req)}</td><td>${esc(r.done)}</td><td>${esc(r.note)}</td></tr>`).join("");
  e.target.value = "";
});

function commitImport() {
  const items = state.pendingImport.filter(x => x.status === "صالح").map(r => normRec({ ...r, source: "استيراد ملف" }));
  if (!items.length) return;
  snap();
  state.roster = items.concat(state.roster);
  saveState();
  renderAll();
  addLog(`استيراد ملف: دمج ${items.length} سجلاً`, "محفوظ");
  if (bc) bc.postMessage({ type: "SYNC_REQUEST" });
  enqueueOrSendWebhook({ imported: items.length, records: items });
  state.pendingImport = [];
  document.getElementById("commitImportBtn").disabled = true;
  document.getElementById("importPreview").innerHTML = "";
  document.getElementById("importSummary").textContent = "";
  switchTab("staff");
  toast(`تم دمج ${items.length} صفاً في ملف الأساتذة والعمال`);
}

let recognition = null, voiceState = "IDLE", langIdx = 0;
const VOICE_LANGS = ["ar-DZ", "ar-SA", "ar-EG", "ar"];
const STATE_AR = { IDLE: "جاهز", REQUESTING: "طلب الإذن", LISTENING: "أستمع", PROCESSING: "معالجة", ERROR: "خطأ", FALLBACK: "نصي" };
function setVoiceState(next, msg) {
  voiceState = next;
  const pill = document.getElementById("voiceState");
  pill.textContent = STATE_AR[next] || next;
  pill.className = `pill ${next === "ERROR" ? "neg" : next === "LISTENING" ? "ok" : "info"}`;
  if (msg) document.getElementById("voiceMsg").textContent = msg;
}
function speak(t) {
  try {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices().find(x => /^ar/i.test(x.lang));
    u.lang = v ? v.lang : "ar-SA"; if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
}
function stopVoice() {
  try { recognition?.abort(); } catch {}
  recognition = null;
  setVoiceState("IDLE", "تم إيقاف الاستماع.");
}
function startVoice() {
  stopVoice();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return setVoiceState("FALLBACK", "متصفحك لا يدعم التعرف على الصوت (استخدم Chrome أو Edge)؛ اكتب الأمر في الحقل.");
  if (!isSecureContext) return setVoiceState("FALLBACK", "الميكروفون يتطلب اتصالاً آمناً HTTPS؛ اكتب الأمر في الحقل.");
  setVoiceState("REQUESTING", "جارٍ طلب إذن الميكروفون...");
  const r = recognition = new SR();
  r.lang = VOICE_LANGS[langIdx]; r.interimResults = false; r.maxAlternatives = 5;
  r.onstart = () => setVoiceState("LISTENING", `أستمع الآن (${r.lang}) — قل مثلاً: افتح الأساتذة`);
  r.onresult = ev => {
    const alts = Array.from(ev.results[0] || [], a => a.transcript);
    setVoiceState("PROCESSING", `سمعتُ: «${alts[0] || ""}»`);
    runVoiceCommand(alts);
  };
  r.onerror = ev => {
    if (ev.error === "language-not-supported" && langIdx < VOICE_LANGS.length - 1) { langIdx++; return setTimeout(startVoice, 150); }
    const m = { "not-allowed": "تم رفض إذن الميكروفون؛ فعّله من إعدادات الموقع.", "service-not-allowed": "المتصفح يمنع خدمة الصوت.", "no-speech": "لم أسمع شيئاً، حاول مجدداً.", "audio-capture": "لا يوجد ميكروفون متاح.", "network": "خدمة التعرف تحتاج اتصالاً بالإنترنت." }[ev.error] || `تعذر الاستماع (${ev.error})`;
    setVoiceState("ERROR", `${m} يمكنك كتابة الأمر في الحقل.`);
  };
  r.onend = () => { if (voiceState === "LISTENING") setVoiceState("IDLE", "انتهت الجلسة دون كلام."); };
  try { r.start(); } catch { setVoiceState("FALLBACK", "تعذر بدء الاستماع؛ استخدم الأمر النصي."); }
}

// تطبيع عربي: حذف التشكيل والتطويل، توحيد الهمزات والياء والتاء المربوطة، تحويل الأرقام الهندية، حذف الترقيم
function normalizeAr(s) {
  return String(s || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ئ/g, "ي")
    .replace(/ؤ/g, "و").replace(/ة/g, "ه").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776)
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
const stem = w => w.replace(/^(وال|بال|لل|ال)(?=.{3})/, "");
const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const INTENTS = Object.fromEntries(Object.entries({
  tasks: "مهام مهمه كانبان", staff: "استاذ اساتذه عمال عامل موظف موظفين", portal: "بوابه بوابات مؤسسه مؤسسات معهد", import: "استيراد اكسل اكسيل ايكسل ملف",
  settings: "اعدادات اعداد امان ربط ضبط", dashboard: "رئيسيه لوحه واجهه", export: "تصدير صدر نزل حمل", sync: "مزامنه زامن صادر",
  theme: "ليلي نهاري وضع ثيم مظهر", help: "مساعده اوامر ساعدني"
}).map(([k, v]) => [k, normalizeAr(v).split(" ")]));
const hit = (kws, t) => kws.some(k => t === k || (k.length >= 4 && lev(t, k) <= 1));
function detectIntent(raw) {
  const toks = normalizeAr(raw).split(" ").filter(Boolean).map(stem);
  if (!toks.length) return null;
  const rest = String(raw).trim().replace(/^\S+\s+/, "");
  if (toks.length > 2 && hit(["اضف", "اضافه"], toks[0]) && toks[1] === "مهمه") return { id: "addtask", arg: String(raw).trim().replace(/^\S+\s+\S+\s*/, "") };
  if (toks.length > 1 && hit(["اضف", "اضافه", "سجل"], toks[0])) return { id: "add", arg: rest };
  if (toks.length > 1 && hit(["ابحث", "بحث", "دور"], toks[0])) return { id: "search", arg: rest.replace(/^عن\s+/, "") };
  for (const [id, kws] of Object.entries(INTENTS)) if (toks.some(t => hit(kws, t))) return { id };
  return null;
}
const TAB_LABEL = { tasks: "لوحة المهام", staff: "الأساتذة والعمال", portal: "بوابة المؤسسات", import: "الاستيراد", settings: "الربط والأمان", dashboard: "الواجهة الرئيسية" };
function runVoiceCommand(input) {
  const list = (Array.isArray(input) ? input : [input]).map(s => String(s || "").trim()).filter(Boolean);
  let found = null, raw = list[0] || "";
  for (const t of list) { const i = detectIntent(t); if (i) { found = i; raw = t; break; } }
  if (!raw) return;
  let say = "";
  if (!found) { say = ask(raw); switchTab("dashboard"); }
  else if (found.id === "add") { upsertRecord({ name: found.arg, source: "مساعد صوتي", spec: "أمر صوتي" }); switchTab("dashboard"); say = `تمت إضافة ${found.arg}`; }
  else if (found.id === "addtask") { addTask({ title: found.arg }); switchTab("tasks"); say = `تمت إضافة مهمة: ${found.arg}`; }
  else if (found.id === "search") { switchTab("staff"); document.getElementById("searchStaff").value = found.arg; renderAll(); say = `نتائج البحث عن ${found.arg}`; }
  else if (TAB_LABEL[found.id]) { switchTab(found.id); say = `تم فتح ${TAB_LABEL[found.id]}`; }
  else if (found.id === "export") { exportCSV(); say = "جارٍ تصدير الملف"; }
  else if (found.id === "sync") { syncNow(); say = "تمت المزامنة"; }
  else if (found.id === "theme") { toggleTheme(); say = "تم تبديل المظهر"; }
  else say = "الأوامر: افتح الأساتذة، البوابات، الاستيراد، الإعدادات، مزامنة، تصدير، وضع ليلي، أضف اسم، ابحث عن اسم";
  toast(say); speak(say);
  setVoiceState("IDLE", found ? `نُفّذ: ${raw}` : say);
}

// ---------- المظهر + لوحة الأوامر (Ctrl+K) ----------
function toggleTheme() {
  const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = t;
  localStorage.setItem("voctech_v81_theme", t);
}
document.documentElement.dataset.theme = localStorage.getItem("voctech_v81_theme") || "dark";
const PAL_CMDS = () => [
  ["الواجهة الرئيسية", () => switchTab("dashboard")], ["الأساتذة والعمال", () => switchTab("staff")], ["بوابة المؤسسات", () => switchTab("portal")],
  ["استيراد Excel / CSV", () => switchTab("import")], ["المساعد الصوتي", () => switchTab("voice")], ["الربط والأمان", () => switchTab("settings")],
  ["مزامنة فورية", syncNow], ["تصدير CSV", exportCSV], ["نسخة احتياطية مشفرة", exportBackup], ["طباعة تقرير", () => print()], ["لوحة المهام", () => switchTab("tasks")], ["اسأل بياناتك", () => { switchTab("dashboard"); askInput.focus(); }], ["تقرير رسمي (PDF)", printReport], ["تراجع عن آخر تغيير", undo], ["قفل المنصة الآن", lockNow], ["تبديل المظهر ليلي/نهاري", toggleTheme]
];
let palSel = 0, palItems = [];
function openPalette() { if (document.body.classList.contains("portal-mode")) return; palette.classList.add("open"); palInput.value = ""; renderPalette(); palInput.focus(); }
function closePalette() { palette.classList.remove("open"); }
function renderPalette() {
  const q = normalizeAr(palInput.value), ok = t => !q || q.split(" ").every(w => normalizeAr(t).includes(w));
  palItems = PAL_CMDS().filter(([t]) => ok(t)).map(([t, f]) => ({ t: "⚡ " + t, f }))
    .concat(state.roster.filter(r => q && ok(`${r.name} ${r.portal} ${r.spec}`)).slice(0, 8)
      .map(r => ({ t: `👤 ${r.name} — ${r.portal}`, f: () => { switchTab("staff"); searchStaff.value = r.name; renderAll(); } })));
  if (q) palItems.push({ t: "❓ اسأل بياناتك: " + palInput.value, f: () => { switchTab("dashboard"); askInput.value = palInput.value; ask(); } });
  palSel = 0; paintPal();
}
function paintPal() { palList.innerHTML = palItems.map((x, i) => `<li class="${i === palSel ? "sel" : ""}" data-i="${i}">${esc(x.t)}</li>`).join("") || "<li>لا نتائج</li>"; }
palInput.addEventListener("input", renderPalette);
palInput.addEventListener("keydown", e => {
  if (e.key === "ArrowDown") { palSel = Math.min(palSel + 1, palItems.length - 1); paintPal(); e.preventDefault(); }
  else if (e.key === "ArrowUp") { palSel = Math.max(palSel - 1, 0); paintPal(); e.preventDefault(); }
  else if (e.key === "Enter") { const it = palItems[palSel]; closePalette(); it?.f(); }
  else if (e.key === "Escape") closePalette();
});
palList.addEventListener("click", e => { const li = e.target.closest("li[data-i]"); if (li) { const it = palItems[+li.dataset.i]; closePalette(); it.f(); } });
palette.addEventListener("click", e => { if (e.target === palette) closePalette(); });
addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); } });

function saveSettings() {
  state.cfg.webhookUrl = document.getElementById("webhookUrl").value.trim();
  state.cfg.portalSecret = document.getElementById("portalSecret").value.trim() || "TIARET-V81-HMAC-KEY";
  state.cfg.linkTtlHours = Math.max(1, Number(document.getElementById("linkTtlHours").value) || 72);
  state.cfg.termEnd = /^\d{4}-\d{2}-\d{2}$/.test(termEnd.value) ? termEnd.value : "";
  saveState();
  updatePortalLinkPreview();
  addLog("تحديث إعدادات HMAC و TTL والربط", "محفوظ");
  toast("تم حفظ الإعدادات");
}
function resetDemoData() {
  if (!confirm("سيتم حذف السجل وسجل التدقيق والصادر من هذا المتصفح. متابعة؟")) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(LOG_KEY);
  localStorage.removeItem(OUTBOX_KEY);
  location.reload();
}

// ---------- تراجع (Undo) ----------
const undoStack = [];
function snap() { undoStack.push(JSON.stringify(state.roster)); if (undoStack.length > 20) undoStack.shift(); }
function undo() {
  if (!undoStack.length) return toast("لا يوجد ما يُتراجع عنه");
  state.roster = JSON.parse(undoStack.pop());
  saveState(); renderAll(); addLog("تراجع عن آخر تغيير", "محفوظ"); toast("تم التراجع");
}
addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); undo(); } });

// ---------- تعديل سجل ----------
function editRec(id) {
  const r = state.roster.find(x => x.id === id);
  if (!r) return;
  edId.value = r.id; edName.value = r.name; edPortal.innerHTML = fPortal.innerHTML; edPortal.value = r.portal;
  edRank.value = r.rank; edSpec.value = r.spec; edReq.value = r.req; edDone.value = r.done;
  editor.classList.add("open"); edName.focus();
}
editForm.addEventListener("submit", e => {
  e.preventDefault();
  const old = state.roster.find(x => x.id === edId.value);
  snap();
  upsertRecord({ id: edId.value, name: edName.value, portal: edPortal.value, rank: edRank.value, spec: edSpec.value, req: edReq.value, done: edDone.value, source: old?.source });
  editor.classList.remove("open"); toast("تم حفظ التعديل");
});
addEventListener("keydown", e => { if (e.key === "Escape") editor.classList.remove("open"); });

// ---------- قفل المنصة برمز (PBKDF2) + قفل تلقائي عند الخمول ----------
async function pinHash(pin, salt) {
  if (!crypto?.subtle) return sha256Hex(salt + pin);
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const b = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 150000, hash: "SHA-256" }, k, 256);
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, "0")).join("");
}
async function setPin() {
  if (state.cfg.pin) {
    const old = prompt("أدخل رمز القفل الحالي:") || "";
    if (!safeEq(await pinHash(old, state.cfg.pin.salt), state.cfg.pin.hash)) return toast("الرمز الحالي خاطئ");
  }
  const p = prompt("رمز قفل جديد (4 خانات على الأقل) — اتركه فارغاً لإلغاء القفل:") || "";
  if (!p) { delete state.cfg.pin; saveState(); addLog("إلغاء رمز القفل", "محفوظ"); return toast("أُلغي القفل"); }
  if (p.length < 4) return toast("الرمز قصير جداً");
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, "0")).join("");
  state.cfg.pin = { salt, hash: await pinHash(p, salt) };
  saveState(); addLog("تعيين رمز القفل", "محفوظ"); toast("تم تفعيل القفل (يُقفل تلقائياً بعد 10 دقائق خمول)");
}
function lockNow() {
  if (!state.cfg.pin || document.body.classList.contains("portal-mode")) return;
  lock.classList.add("open"); lockInput.value = ""; lockMsg.textContent = ""; lockInput.focus();
}
let lockFails = 0, lockUntil = 0;
async function unlock() {
  if (Date.now() < lockUntil) return (lockMsg.textContent = "انتظر قليلاً ثم أعد المحاولة");
  if (safeEq(await pinHash(lockInput.value, state.cfg.pin.salt), state.cfg.pin.hash)) { lockFails = 0; lock.classList.remove("open"); addLog("فتح القفل", "ناجح"); }
  else {
    lockMsg.textContent = "رمز خاطئ"; addLog("محاولة فتح قفل فاشلة", "محظور");
    if (++lockFails >= 5) { lockUntil = Date.now() + 30000; lockFails = 0; lockMsg.textContent = "محاولات كثيرة — انتظر 30 ثانية"; }
  }
  lockInput.value = "";
}
lockInput.addEventListener("keydown", e => { if (e.key === "Enter") unlock(); });
let idleT;
const bumpIdle = () => { clearTimeout(idleT); if (state.cfg.pin) idleT = setTimeout(lockNow, 10 * 60 * 1000); };
["pointerdown", "keydown", "scroll"].forEach(ev => addEventListener(ev, bumpIdle, { passive: true }));

// ---------- تقرير رسمي للطباعة / حفظ PDF ----------
function printReport() {
  const day = new Date().toLocaleDateString("ar-DZ", { year: "numeric", month: "long", day: "numeric" });
  const by = {};
  state.roster.forEach(r => { const o = (by[r.portal] ||= { n: 0, req: 0, done: 0 }); o.n++; o.req += Number(r.req) || 0; o.done += Number(r.done) || 0; });
  const rows = INSTITUTIONS.filter(i => by[i.code]).map(i => { const o = by[i.code], p = o.req ? Math.round(o.done / o.req * 100) : 0; return `<tr><td>${esc(i.name)}</td><td>${o.n}</td><td>${o.req}</td><td>${o.done}</td><td>${o.done - o.req}</td><td>${p}%</td></tr>`; }).join("");
  const tr = state.roster.reduce((a, r) => a + r.req, 0), td = state.roster.reduce((a, r) => a + r.done, 0);
  const deficit = state.roster.filter(r => r.done < r.req).sort((a, b) => (a.done - a.req) - (b.done - b.req)).slice(0, 15)
    .map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.portal)}</td><td>${esc(r.spec)}</td><td>${r.req}</td><td>${r.done}</td><td>${r.done - r.req}</td></tr>`).join("");
  reportView.innerHTML = `<div class="rep-head"><div>الجمهورية الجزائرية الديمقراطية الشعبية<br>وزارة التكوين والتعليم المهنيين<br><b>مديرية التكوين والتعليم المهنيين لولاية تيارت</b></div><div>تيارت في: ${esc(day)}</div></div>
    <h1>تقرير الساعات المنجزة للأساتذة والعمال</h1>
    <p>عدد الأساتذة والعمال: <b>${state.roster.length}</b> — الساعات المطلوبة: <b>${tr}</b> — المنجزة: <b>${td}</b> — نسبة الإنجاز: <b>${tr ? Math.round(td / tr * 100) : 0}%</b></p>
    <h2>الحصيلة حسب المؤسسة</h2><table><thead><tr><th>المؤسسة</th><th>العدد</th><th>المطلوبة</th><th>المنجزة</th><th>الصافي</th><th>الإنجاز</th></tr></thead><tbody>${rows || "<tr><td colspan=6>لا بيانات</td></tr>"}</tbody></table>
    <h2>أكبر حالات العجز (15)</h2><table><thead><tr><th>الاسم</th><th>المؤسسة</th><th>التخصص</th><th>المطلوبة</th><th>المنجزة</th><th>الصافي</th></tr></thead><tbody>${deficit || "<tr><td colspan=6>لا عجز</td></tr>"}</tbody></table>
    <div class="rep-sign"><div>إعداد المصلحة</div><div>مدير التكوين والتعليم المهنيين<br>(الختم والإمضاء)</div></div>
    <p class="rep-foot">بصمة سجل التدقيق: ${esc((state.logs[0]?.hash || "—").slice(0, 24))} • النسخة ${esc("81.4.0-PRO")}</p>`;
  document.body.classList.add("printing-report");
  print();
}
addEventListener("afterprint", () => document.body.classList.remove("printing-report"));

// ---------- لوحة المهام (Kanban) ----------
const TASK_KEY = "voctech_v81_tasks";
const COLS = [["todo", "جديدة"], ["doing", "قيد التنفيذ"], ["review", "مراجعة"], ["done", "منجزة"]];
state.tasks = loadJSON(TASK_KEY, []);
const saveTasks = () => localStorage.setItem(TASK_KEY, JSON.stringify(state.tasks.slice(0, 500)));
function addTask(t) {
  const title = String(t.title || "").trim().slice(0, 140);
  if (!title) return false;
  state.tasks.unshift({ id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title, portal: String(t.portal || "عام").slice(0, 20), prio: ["high", "mid", "low"].includes(t.prio) ? t.prio : "mid", due: /^\d{4}-\d{2}-\d{2}$/.test(t.due || "") ? t.due : "", col: "todo" });
  saveTasks(); renderBoard(); addLog(`مهمة جديدة: ${title}`, "محفوظ");
  return true;
}
function moveTask(id, col) {
  const t = state.tasks.find(x => x.id === id);
  if (!t || t.col === col) return;
  t.col = col; saveTasks(); renderBoard();
  addLog(`نقل مهمة «${t.title}» إلى ${COLS.find(c => c[0] === col)[1]}`, "محفوظ");
}
function delTask(id) {
  if (!confirm("حذف المهمة؟")) return;
  state.tasks = state.tasks.filter(x => x.id !== id); saveTasks(); renderBoard();
}
// أتمتة: مهام تلقائية من البيانات (بدون تكرار المهام المفتوحة)
function autoTasks() {
  const open = new Set(state.tasks.filter(t => t.col !== "done").map(t => t.title));
  const want = state.roster.filter(r => r.done - r.req <= -10).sort((a, b) => (a.done - a.req) - (b.done - b.req)).slice(0, 10)
    .map(r => ({ title: `معالجة عجز ${r.name} (${r.req - r.done} س)`, portal: r.portal, prio: "high" }));
  const miss = INSTITUTIONS.filter(i => !state.roster.some(r => r.portal === i.code)).length;
  if (miss) want.push({ title: `تذكير ${miss} مؤسسة لم ترسل بياناتها`, portal: "عام", prio: "mid" });
  const fresh = want.filter(w => !open.has(w.title));
  fresh.forEach(addTask);
  toast(fresh.length ? `أُنشئت ${fresh.length} مهمة تلقائية` : "لا مهام جديدة مطلوبة");
}
function renderBoard() {
  const today = new Date().toISOString().slice(0, 10);
  board.innerHTML = COLS.map(([k, l], ci) => {
    const list = state.tasks.filter(t => t.col === k), next = COLS[(ci + 1) % COLS.length][0];
    return `<div class="col" data-col="${k}"><h3>${l} <span class="pill info">${list.length}</span></h3>${list.map(t =>
      `<div class="task prio-${esc(t.prio)}" draggable="true" data-id="${esc(t.id)}"><div>${esc(t.title)}</div><small>${esc(t.portal)}${t.due ? ` • ${t.due < today && k !== "done" ? "⚠ متأخرة " : ""}${esc(t.due)}` : ""}</small><button class="x" title="حذف" onclick="delTask('${esc(t.id)}')">×</button><button class="x nx" title="نقل للمرحلة التالية" onclick="moveTask('${esc(t.id)}','${next}')">‹</button></div>`).join("")}</div>`;
  }).join("");
}
board.addEventListener("dragstart", e => { const c = e.target.closest(".task"); if (c) e.dataTransfer.setData("text/plain", c.dataset.id); });
board.addEventListener("dragover", e => { const c = e.target.closest(".col"); if (c) { e.preventDefault(); c.classList.add("over"); } });
board.addEventListener("dragleave", e => e.target.closest(".col")?.classList.remove("over"));
board.addEventListener("drop", e => { const c = e.target.closest(".col"); if (!c) return; e.preventDefault(); c.classList.remove("over"); moveTask(e.dataTransfer.getData("text/plain"), c.dataset.col); });
taskForm.addEventListener("submit", e => {
  e.preventDefault();
  addTask({ title: tTitle.value, portal: tPortal.value, prio: tPrio.value, due: tDue.value });
  tTitle.value = ""; tDue.value = "";
});

// ---------- المحرك التنبؤي: توقع الإنجاز + درجة خطر لكل مؤسسة + سيناريو «ماذا لو» ----------
function forecast() {
  const sn = state.snaps, last = sn[sn.length - 1];
  if (!last || !last.req) return { msg: "لا توجد بيانات كافية للتوقع بعد." };
  if (last.done >= last.req) return { msg: "تم بلوغ الهدف: الساعات المنجزة تغطي المطلوبة." };
  if (sn.length < 3) return { msg: "يحتاج التوقع إلى 3 لقطات يومية على الأقل (تتراكم تلقائياً كل يوم تفتح فيه المنصة)." };
  const t0 = new Date(sn[0].d).getTime(), xs = sn.map(s => (new Date(s.d).getTime() - t0) / 864e5), ys = sn.map(s => s.done);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  const slope = sxx ? sxy / sxx : 0;
  if (slope <= 0) return { msg: "وتيرة الإنجاز متوقفة أو متراجعة — لا يمكن التنبؤ ببلوغ الهدف." };
  const eta = new Date(Date.now() + (last.req - last.done) / slope * 864e5);
  let msg = `بالوتيرة الحالية (${slope.toFixed(1)} ساعة/يوم) يكتمل الهدف تقريباً في ${eta.toLocaleDateString("ar-DZ")}`;
  const end = state.cfg.termEnd;
  if (end) { const left = Math.max(0, (new Date(end) - Date.now()) / 864e5); msg += ` — والمتوقع عند ${end}: ${Math.min(100, Math.round((last.done + slope * left) / last.req * 100))}%`; }
  return { msg: msg + " (تقدير خطي من اللقطات اليومية؛ يقل ثقة مع قلة البيانات أو القفزات الكبيرة بعد الاستيراد)." };
}
function risk() {
  const today = new Date().toISOString().slice(0, 10);
  return INSTITUTIONS.map(i => {
    const a = state.roster.filter(r => r.portal === i.code);
    if (!a.length) return { c: i.code, s: 100, why: "لم ترسل بياناتها" };
    const rq = a.reduce((s, r) => s + r.req, 0), dn = a.reduce((s, r) => s + r.done, 0);
    const gap = rq ? 1 - Math.min(1, dn / rq) : 0, share = a.filter(r => r.done < r.req).length / a.length;
    const od = state.tasks.filter(t => t.portal === i.code && t.col !== "done" && t.due && t.due < today).length;
    return { c: i.code, s: Math.round(Math.min(100, gap * 60 + share * 30 + Math.min(od, 3) * 3.3)), why: `فجوة ${Math.round(gap * 100)}% • ${Math.round(share * 100)}% متأخرون • ${od} مهام متأخرة` };
  });
}
function renderPredict() {
  forecastTxt.textContent = forecast().msg;
  riskMap.innerHTML = risk().map(x => `<div class="rk" style="background:hsl(${Math.round(125 - x.s * 1.25)} 60% 38%)" title="${esc(x.c)}: ${x.s}/100 — ${esc(x.why)}" onclick="askInput.value='ما حصيلة ${esc(x.c)}؟';ask()">${esc(x.c.slice(-4))}</div>`).join("");
  const h = Number(whatIf.value) || 0; whatIfVal.textContent = h;
  const rq = state.roster.reduce((s, r) => s + r.req, 0), now = state.roster.reduce((s, r) => s + r.done, 0);
  const nd = state.roster.reduce((s, r) => s + Math.max(r.done, Math.min(r.req, r.done + h)), 0);
  const p0 = rq ? Math.round(now / rq * 100) : 0, p1 = rq ? Math.round(nd / rq * 100) : 0;
  whatIfOut.textContent = rq ? `الإنجاز ${p0}% ← ${p1}% (+${p1 - p0} نقطة) • يُسدّ ${nd - now} ساعة من العجز` : "";
}

// ---------- اسأل بياناتك: إجابات مبنية على السجلات فقط مع ذكر المصدر ----------
function ask(q) {
  q = q ?? askInput.value;
  const t = normalizeAr(toLatin(q)), m = t.match(/(tok|cfp)\s?(\d{4})/i), code = m ? `${m[1].toUpperCase()}-${m[2]}` : null;
  const has = (...w) => w.some(x => t.includes(normalizeAr(x)));
  const rows = code ? state.roster.filter(r => r.portal === code) : state.roster;
  const net = r => r.done - r.req;
  const pctOf = a => { const rq = a.reduce((s, r) => s + r.req, 0); return rq ? Math.round(a.reduce((s, r) => s + r.done, 0) / rq * 100) : 0; };
  const insts = Object.entries(state.roster.reduce((o, r) => ((o[r.portal] ||= []).push(r), o), {})).map(([c, a]) => ({ c, a, p: pctOf(a) }));
  let ans = "", src = [];
  if (!state.roster.length) ans = "لا توجد بيانات في السجل بعد.";
  else if (has("لم ترسل", "لم يرسل", "غائب")) {
    const miss = INSTITUTIONS.filter(i => !insts.some(x => x.c === i.code));
    ans = miss.length ? `${miss.length} مؤسسة لم ترسل بعد: ${miss.map(i => i.code).join("، ")}` : "كل المؤسسات أرسلت بياناتها.";
  }
  else if (has("خطر", "خطوره", "مخاطر")) { const l = risk().sort((a, b) => b.s - a.s).slice(0, 5); ans = "أعلى المؤسسات خطورة: " + l.map(x => `${x.c} (${x.s}/100 — ${x.why})`).join("؛ "); }
  else if (has("توقع", "متوقع", "سيبلغ", "اكتمال")) ans = forecast().msg;
  else if (has("مؤسس") && has("افضل", "اعلي", "احسن", "عجز", "اضعف", "متاخر", "اقل")) {
    const best = has("افضل", "اعلي", "احسن"), l = insts.sort((a, b) => best ? b.p - a.p : a.p - b.p).slice(0, 5);
    ans = `${best ? "أعلى المؤسسات إنجازاً" : "أكثر المؤسسات تأخراً"}: ${l.map(x => `${x.c} (${x.p}%)`).join("، ")}`;
    src = l.flatMap(x => x.a).slice(0, 5);
  }
  else if (has("عجز", "متاخر", "اضعف")) {
    src = rows.filter(r => net(r) < 0).sort((a, b) => net(a) - net(b)).slice(0, 5);
    ans = src.length ? `أكبر حالات العجز${code ? ` في ${code}` : ""}:` : "لا توجد حالات عجز.";
  }
  else if (code) {
    ans = rows.length ? `${code}: ${rows.length} أستاذ/عامل — مطلوب ${rows.reduce((s, r) => s + r.req, 0)} س، منجز ${rows.reduce((s, r) => s + r.done, 0)} س (${pctOf(rows)}%)` : `لا سجلات للمؤسسة ${code}.`;
    src = rows.slice(0, 5);
  }
  else if (has("نسبه", "انجاز", "حصيله", "ملخص", "اجمال", "كم")) {
    ans = `الإجمالي: ${state.roster.length} أستاذ/عامل من ${insts.length} مؤسسة — إنجاز ${pctOf(state.roster)}%`;
  }
  else {
    const toks = t.split(" ").filter(w => w.length > 2), l = state.roster.filter(r => toks.some(w => normalizeAr(r.name).includes(w)));
    if (l.length && l.length <= 5) { ans = `وجدتُ ${l.length} سجلاً مطابقاً:`; src = l; }
    else ans = "لم أجد جواباً موثّقاً في البيانات. جرّب: من أكثر الأساتذة عجزاً؟ • ما حصيلة CFP-1401؟ • أي المؤسسات لم ترسل؟";
  }
  askOut.innerHTML = `<b>${esc(ans)}</b>` + (src.length ? `<ul class="alerts" style="margin-top:8px">${src.map(r => `<li>📄 ${esc(r.name)} — ${esc(r.portal)} — مطلوب ${r.req} / منجز ${r.done} (${net(r)} س)</li>`).join("")}</ul><small style="color:var(--muted)">المصدر: ${src.length} سجل من ملف الأساتذة والعمال</small>` : "");
  return ans;
}
askInput.addEventListener("keydown", e => { if (e.key === "Enter") ask(); });

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

initPortals();
verifyUrlGuard();
renderAll();
if (state.cfg.pin && !/[?&]portal=/.test(location.search)) lockNow();
bumpIdle();
tPortal.innerHTML = `<option value="عام">عام</option>` + fPortal.innerHTML;
renderBoard();
