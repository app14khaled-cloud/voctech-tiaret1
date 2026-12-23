"use strict";

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const SUPER_ADMIN_EMAIL = "app14khaled@gmail.com";
const VALID_ROLES = new Set(["admin", "manager", "inst_editor", "viewer"]);
const LAWS = [
  { id: "jo_2009_013", ref: "09-93", keywords: ["ترقيه", "توظيف", "رتبه", "اسلاك", "نقل"], title: "المرسوم التنفيذي 09-93 — القانون الأساسي الخاص بأسلاك التكوين والتعليم المهنيين" },
  { id: "jo_2016_067", ref: "16-282", keywords: ["تكوين اولي", "شهاده", "شهادات", "انماط", "تخصص"], title: "المرسوم التنفيذي 16-282 — نظام التكوين المهني الأولي والشهادات المتوجة له" },
  { id: "jo_2016_075", ref: "2016-75", keywords: ["فتح مؤسسه", "مؤسسات", "مواقع", "تصنيف"], title: "الجريدة الرسمية 75/2016 — مؤسسات ومواقع التكوين المهني" },
  { id: "jo_2018_036", ref: "18-162", keywords: ["خاصه", "اعتماد", "ترخيص"], title: "المرسوم التنفيذي 18-162 — المؤسسات الخاصة للتكوين المهني" },
  { id: "jo_2024_010", ref: "24-74", keywords: ["متواصل", "رسكله"], title: "المرسوم التنفيذي 24-74 — تنظيم وتتويج التكوين المهني المتواصل" },
];

function normalizeAr(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

function redactSecrets(s) {
  return String(s || "")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{20,}/gi, "[REDACTED]")
    .replace(/(password|pass|pin|secret|token|api[_-]?key)\s*[:=]\s*["']?[^"'\s,;]+/gi, "[REDACTED]");
}

function isSuperAdmin(auth) {
  return Boolean(
    auth &&
    auth.token &&
    auth.token.email_verified === true &&
    auth.token.email === SUPER_ADMIN_EMAIL
  );
}

async function getVerifiedProfile(auth) {
  if (!auth) throw new HttpsError("unauthenticated", "يجب تسجيل الدخول أولاً.");
  if (isSuperAdmin(auth)) {
    return { uid: auth.uid, email: auth.token.email, role: "admin", instCode: "", active: true };
  }
  const snap = await db.collection("users").doc(auth.uid).get();
  if (!snap.exists || snap.data().active !== true) {
    throw new HttpsError("permission-denied", "الحساب غير مفعّل أو موقوف.");
  }
  const d = snap.data();
  return { uid: auth.uid, email: auth.token.email || "", role: d.role || "viewer", instCode: d.instCode || "", active: true };
}

async function enforceRateLimit(uid, maxPerMinute = 20) {
  const ref = db.collection("rate_limits").doc(uid);
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : { count: 0, resetAt: now + 60000 };
    if (now > data.resetAt) {
      tx.set(ref, { count: 1, resetAt: now + 60000 });
      return;
    }
    if (data.count >= maxPerMinute) {
      throw new HttpsError("resource-exhausted", "تم تجاوز حد الطلبات في الدقيقة.");
    }
    tx.set(ref, { count: data.count + 1, resetAt: data.resetAt });
  });
}

async function writeAudit(profile, action, details) {
  await db.collection("audit_log").add({
    uid: profile.uid,
    email: profile.email,
    role: profile.role,
    action: String(action || "").slice(0, 80),
    details: redactSecrets(String(details || "")).slice(0, 300),
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });
}

// 1) Server-verified login logging (cannot be forged by clients)
exports.recordLogin = onCall(async (request) => {
  const profile = await getVerifiedProfile(request.auth);
  await enforceRateLimit(profile.uid, 10);
  const device = redactSecrets(String((request.data && request.data.device) || "")).slice(0, 120);
  await db.collection("login_logs").add({
    uid: profile.uid,
    email: profile.email,
    role: profile.role,
    instCode: profile.instCode,
    device,
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });
  await writeAudit(profile, "LOGIN", device || "web");
  return { ok: true, role: profile.role, instCode: profile.instCode };
});

// 2) Server-side Mini-Agent endpoint (RBAC + rate limit + Arabic law match + audit)
exports.agentQuery = onCall(async (request) => {
  const profile = await getVerifiedProfile(request.auth);
  await enforceRateLimit(profile.uid, 20);
  const rawQuery = String((request.data && request.data.query) || "").slice(0, 500);
  const qNorm = normalizeAr(rawQuery);
  if (!qNorm) throw new HttpsError("invalid-argument", "الاستعلام فارغ.");

  const matchedLaws = LAWS.filter((law) =>
    law.keywords.some((kw) => qNorm.includes(normalizeAr(kw)))
  ).map((l) => ({ id: l.id, ref: l.ref, title: l.title }));

  await writeAudit(profile, "AGENT_QUERY", rawQuery);
  return {
    ok: true,
    role: profile.role,
    query: redactSecrets(rawQuery),
    matchedLaws,
  };
});

// 3) Super Admin only: set role / instCode / active and revoke tokens when disabling
exports.adminSetUserRole = onCall(async (request) => {
  if (!isSuperAdmin(request.auth)) {
    throw new HttpsError("permission-denied", "هذه العملية مخصّصة للمشرف الأعلى فقط.");
  }
  const { targetUid, email, role, instCode, active, name } = request.data || {};
  if (!targetUid || typeof targetUid !== "string") {
    throw new HttpsError("invalid-argument", "targetUid مطلوب.");
  }
  if (!VALID_ROLES.has(role)) {
    throw new HttpsError("invalid-argument", "الدور غير صالح.");
  }
  const isActive = active !== false;
  await db.collection("users").doc(targetUid).set({
    name: redactSecrets(String(name || email || targetUid)).slice(0, 120),
    email: String(email || "").trim().toLowerCase().slice(0, 120),
    role,
    instCode: role === "inst_editor" ? String(instCode || "").trim().slice(0, 32) : "",
    active: isActive,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  // Immediately revoke existing sessions if deactivated
  if (!isActive) {
    await admin.auth().revokeRefreshTokens(targetUid);
  }
  const adminProfile = await getVerifiedProfile(request.auth);
  await writeAudit(adminProfile, "SET_USER_ROLE", `${targetUid} role=${role} active=${isActive}`);
  return { ok: true, targetUid, role, active: isActive };
});

// 4) Super Admin only: fetch latest immutable logs
exports.adminListLogs = onCall(async (request) => {
  if (!isSuperAdmin(request.auth)) {
    throw new HttpsError("permission-denied", "هذه العملية مخصّصة للمشرف الأعلى فقط.");
  }
  const colName = request.data && request.data.type === "audit" ? "audit_log" : "login_logs";
  const snap = await db.collection(colName).orderBy("timestamp", "desc").limit(50).get();
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return { ok: true, type: colName, count: rows.length, rows };
});
