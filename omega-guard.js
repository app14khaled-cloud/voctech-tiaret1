/* ============================================================
 * OMEGA GUARD V1.0 — Tiaret OS V152 Security & Governance Layer
 * Zero dependencies · Frozen API · SHA-256 chained audit trail
 * ============================================================ */
(function (global) {
  "use strict";

  const SECRET_PATTERNS = [
    /AIza[0-9A-Za-z_-]{20,}/g,
    /Bearer\s+[A-Za-z0-9._-]{20,}/gi,
    /(password|pass|pin|secret|token)\s*[:=]\s*["']?[^"'\s,;]+/gi
  ];

  function redactSecrets(text) {
    let out = String(text ?? "");
    for (const pat of SECRET_PATTERNS) {
      out = out.replace(pat, "[REDACTED]");
    }
    return out;
  }

  function sanitizeText(val, maxLen = 500) {
    return String(val ?? "")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function isSafeHttpsUrl(rawUrl) {
    try {
      const u = new URL(String(rawUrl));
      return u.protocol === "https:";
    } catch (_) {
      return false;
    }
  }

  function csvSafeCell(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }

  const POLICY = {
    admin:       ["*"],
    manager:     ["read:all", "write:ops", "write:eval", "export:csv"],
    inst_editor: ["read:own_inst", "write:own_inst"],
    viewer:      ["read:public"]
  };

  function can(user, action, resource = {}) {
    if (!user || user.active === false) return false;
    const perms = POLICY[user.role] || [];
    if (perms.includes("*")) return true;
    if (!perms.includes(action)) return false;
    if (action.endsWith(":own_inst")) {
      return Boolean(user.instCode && resource.instCode === user.instCode);
    }
    return true;
  }

  const buckets = new Map();

  function checkRateLimit(key, maxAttempts = 5, windowMs = 60000) {
    const now = Date.now();
    const entry = buckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    buckets.set(key, entry);
    return {
      allowed: entry.count <= maxAttempts,
      remaining: Math.max(0, maxAttempts - entry.count),
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000)
    };
  }

  const auditTrail = [];

  async function sha256Hex(text) {
    const buf = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  async function logAudit(actor, action, details = "") {
    const prevHash = auditTrail.length
      ? auditTrail[auditTrail.length - 1].hash
      : "GENESIS";
    const safeDetails = redactSecrets(sanitizeText(details, 300));
    const entry = {
      ts: new Date().toISOString(),
      actor: sanitizeText(actor && (actor.email || actor.id) ? (actor.email || actor.id) : "local", 120),
      role: sanitizeText(actor && actor.role ? actor.role : "none", 32),
      action: sanitizeText(action, 80),
      details: safeDetails,
      prevHash
    };
    entry.hash = await sha256Hex(JSON.stringify(entry));
    auditTrail.push(Object.freeze(entry));
    return entry;
  }

  async function verifyAuditIntegrity() {
    for (let i = 0; i < auditTrail.length; i++) {
      const { hash, ...body } = auditTrail[i];
      const expectedPrev = i === 0 ? "GENESIS" : auditTrail[i - 1].hash;
      if (body.prevHash !== expectedPrev) return { ok: false, brokenAt: i };
      const calc = await sha256Hex(JSON.stringify(body));
      if (calc !== hash) return { ok: false, brokenAt: i };
    }
    return { ok: true, count: auditTrail.length };
  }

  async function runGuarded(actor, action, fn, resource = {}) {
    if (!can(actor, action, resource)) {
      await logAudit(actor, "DENIED:" + action, "صلاحية غير كافية");
      return { ok: false, error: "ليست لديك صلاحية لتنفيذ هذا الإجراء." };
    }
    const rl = checkRateLimit(`${(actor && actor.id) || "anon"}:${action}`, 10, 60000);
    if (!rl.allowed) {
      await logAudit(actor, "RATE_LIMIT:" + action, `retry=${rl.retryAfterSec}s`);
      return { ok: false, error: `تم تجاوز الحد المسموح. حاول بعد ${rl.retryAfterSec} ثانية.` };
    }
    try {
      const data = await fn();
      await logAudit(actor, "OK:" + action, "تم بنجاح");
      return { ok: true, data };
    } catch (err) {
      await logAudit(actor, "ERROR:" + action, (err && err.message) || "unknown");
      return { ok: false, error: "تعذّر إتمام العملية حالياً. تحقق من المدخلات." };
    }
  }

  global.OmegaGuard = Object.freeze({
    redactSecrets,
    sanitizeText,
    isSafeHttpsUrl,
    csvSafeCell,
    can,
    checkRateLimit,
    logAudit,
    verifyAuditIntegrity,
    runGuarded,
    getAuditLog: () => auditTrail.slice()
  });
})(window);
