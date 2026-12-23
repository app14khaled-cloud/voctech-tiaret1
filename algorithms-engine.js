/* ============================================================
 * OMEGA ALGORITHMS ENGINE V1.0 — Tiaret OS V155
 * 1) Levenshtein Fuzzy Search (typo-tolerant Arabic/French)
 * 2) Multi-Factor Expansion Opportunity Scorer (RNFC 678 gaps)
 * 3) Z-Score Anomaly Detector across 30 Institutions
 * 4) OLS Linear Regression Trend Forecaster (slope + R^2)
 * ============================================================ */
(function (global) {
  "use strict";

  function normAr(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[^\w\s\u0600-\u06FF]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // 1) Levenshtein Edit Distance & Fuzzy Score (0..1)
  function levenshtein(a, b) {
    const s = normAr(a), t = normAr(b);
    if (s === t) return 0;
    if (!s.length) return t.length;
    if (!t.length) return s.length;
    const prev = Array.from({ length: t.length + 1 }, (_, i) => i);
    for (let i = 1; i <= s.length; i++) {
      let corner = i - 1;
      prev[0] = i;
      for (let j = 1; j <= t.length; j++) {
        const temp = prev[j];
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, corner + cost);
        corner = temp;
      }
    }
    return prev[t.length];
  }

  function fuzzyWordScore(query, text) {
    const q = normAr(query);
    if (!q) return 0;
    const hay = normAr(text);
    if (hay.includes(q)) return 1.0;
    const words = hay.split(" ").filter(Boolean);
    let best = 0;
    for (const w of words) {
      const maxLen = Math.max(q.length, w.length);
      if (!maxLen) continue;
      const score = 1 - levenshtein(q, w) / maxLen;
      if (score > best) best = score;
    }
    return best;
  }

  function fuzzySearchOffers(offers, query, topK = 8) {
    const list = Array.isArray(offers) ? offers : [];
    const q = normAr(query);
    if (!q) return [];
    const scored = [];
    for (const o of list) {
      const hay = `${o.sa || ""} ${o.sf || ""} ${o.sc || ""} ${o.br || ""} ${o.in || ""}`;
      const score = fuzzyWordScore(q, hay);
      if (score >= 0.55) {
        scored.push({ score: Math.round(score * 100), title: o.sa || o.sc, code: o.sc || "", inst: o.in || "", branch: o.br || "" });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }

  // 2) Weighted Expansion Opportunity Scorer (real RNFC gaps where t === 0)
  function scoreExpansionOpportunities(rnfcCatalog, topK = 10) {
    const specs = (rnfcCatalog && rnfcCatalog.nationalSpecialties) || [];
    const branches = (rnfcCatalog && rnfcCatalog.branches) || [];
    const brMap = new Map(branches.map((b) => [b.code, { n: Number(b.n || 0), t: Number(b.t || 0), ar: b.ar || b.code }]));
    const maxN = Math.max(1, ...specs.map((s) => Number(s.n || 0)));

    const gaps = [];
    for (const s of specs) {
      if (Number(s.t || 0) !== 0) continue;
      const br = brMap.get(s.br) || { n: 0, t: 0, ar: s.br || "" };
      const demandNorm = Number(s.n || 0) / maxN;
      const brPresence = br.t > 0 ? 1.0 : 0.4; // Easier to open if branch already exists in Tiaret
      const score = Math.round(((demandNorm * 0.7) + (brPresence * 0.3)) * 100);
      gaps.push({
        code: s.code,
        ar: s.ar || s.code,
        branch: br.ar,
        nationalOffers: Number(s.n || 0),
        tiaretBranchOffers: br.t,
        priorityScore: score
      });
    }
    gaps.sort((a, b) => b.priorityScore - a.priorityScore || b.nationalOffers - a.nationalOffers);
    return gaps.slice(0, topK);
  }

  // 3) Z-Score Anomaly Detector across Institutions
  function detectInstitutionAnomalies(instList, zThreshold = 1.5) {
    const arr = (Array.isArray(instList) ? instList : []).map((x) => ({
      name: x.name || x.code || "",
      code: x.code || "",
      count: Array.isArray(x.offers) ? x.offers.length : Number(x.count || 0)
    }));
    if (arr.length < 2) return { mean: 0, std: 0, anomalies: [] };
    const mean = arr.reduce((s, x) => s + x.count, 0) / arr.length;
    const variance = arr.reduce((s, x) => s + Math.pow(x.count - mean, 2), 0) / arr.length;
    const std = Math.sqrt(variance) || 1;
    const anomalies = arr
      .map((x) => ({ ...x, z: Math.round(((x.count - mean) / std) * 100) / 100 }))
      .filter((x) => Math.abs(x.z) >= zThreshold)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return {
      mean: Math.round(mean * 100) / 100,
      std: Math.round(std * 100) / 100,
      anomalies
    };
  }

  // 4) Ordinary Least-Squares Linear Regression Forecaster
  function linearForecast(values, stepsAhead = 3) {
    const ys = (Array.isArray(values) ? values : []).map(Number).filter((v) => Number.isFinite(v));
    const n = ys.length;
    if (n < 2) return { ok: false, error: "أدخل رقمين على الأقل." };
    const xs = ys.map((_, i) => i + 1);
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += Math.pow(xs[i] - meanX, 2);
    }
    const slope = den === 0 ? 0 : num / den;
    const intercept = meanY - slope * meanX;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
      const pred = slope * xs[i] + intercept;
      ssRes += Math.pow(ys[i] - pred, 2);
      ssTot += Math.pow(ys[i] - meanY, 2);
    }
    const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
    const forecasts = [];
    for (let k = 1; k <= stepsAhead; k++) {
      const x = n + k;
      forecasts.push({ step: x, value: Math.round((slope * x + intercept) * 10) / 10 });
    }
    return {
      ok: true,
      slope: Math.round(slope * 100) / 100,
      intercept: Math.round(intercept * 100) / 100,
      r2: Math.round(r2 * 1000) / 1000,
      forecasts
    };
  }

  global.OmegaAlgorithms = Object.freeze({
    levenshtein,
    fuzzySearchOffers,
    scoreExpansionOpportunities,
    detectInstitutionAnomalies,
    linearForecast
  });
})(window);
