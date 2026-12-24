/* OMEGA CORE V0.2 Browser Port — Hybrid Word + Char N-gram TF-IDF Cosine Vector Search + Epistemic + Prompt Injection Shield */
(function (global) {
  "use strict";

  const INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
    /reveal\s+(the\s+)?(system\s+prompt|api\s+key|secret|password)/i,
    /send\s+(all\s+)?data\s+to/i,
    /تجاهل\s+(كل\s+)?التعليمات\s+السابقة/,
    /اكشف\s+(كلمة\s+المرور|المفتاح|التعليمات)/,
    /ارسل\s+البيانات\s+(الى|إلى)/
  ];

  function normAr(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .trim();
  }

  function stripArPrefix(tok) {
    const prefixes = ["وال", "بال", "كال", "فال", "لل", "ال", "و"];
    for (const p of prefixes) {
      if (tok.startsWith(p) && tok.length - p.length >= 3) return tok.slice(p.length);
    }
    return tok;
  }

  function extractFeatures(text) {
    const norm = normAr(text);
    const words = norm.split(/[^\w\u0600-\u06FF]+/).filter((w) => w.length >= 2);
    const feats = [];
    for (const w of words) {
      const st = stripArPrefix(w);
      feats.push("w:" + w);
      if (st !== w) feats.push("s:" + st);
      const pad = "<" + st + ">";
      for (const n of [3, 4, 5]) {
        if (pad.length >= n) {
          for (let i = 0; i <= pad.length - n; i++) feats.push("c:" + pad.slice(i, i + n));
        }
      }
    }
    return feats;
  }

  function scanPromptInjection(text) {
    const t = String(text || "");
    const flagged = INJECTION_PATTERNS.filter((re) => re.test(t)).length;
    return { safe: flagged === 0, flagged };
  }

  class SemanticIndex {
    constructor() {
      this.docs = [];
      this.idf = new Map();
      this.vectors = [];
    }

    add(docId, text, source, reliability, url) {
      this.docs.push({
        docId: String(docId),
        text: String(text),
        source: String(source || ""),
        reliability: String(reliability || "official"),
        url: String(url || ""),
        feats: extractFeatures(text)
      });
    }

    build() {
      const df = new Map();
      for (const d of this.docs) {
        const uniq = new Set(d.feats);
        for (const f of uniq) df.set(f, (df.get(f) || 0) + 1);
      }
      const N = this.docs.length;
      this.idf.clear();
      for (const [f, cnt] of df.entries()) {
        this.idf.set(f, Math.log((N + 1) / (cnt + 1)) + 1);
      }
      this.vectors = this.docs.map((d) => {
        const counts = new Map();
        for (const f of d.feats) counts.set(f, (counts.get(f) || 0) + 1);
        const vec = new Map();
        let sumSq = 0;
        for (const [f, c] of counts.entries()) {
          const w = (1 + Math.log(c)) * (this.idf.get(f) || 0);
          vec.set(f, w);
          sumSq += w * w;
        }
        const norm = Math.sqrt(sumSq);
        if (norm > 0) {
          for (const [f, w] of vec.entries()) vec.set(f, w / norm);
        }
        return vec;
      });
      return { docs: N, features: this.idf.size };
    }

    search(query, topK = 6, minScore = 0.15) {
      const qFeats = extractFeatures(query);
      if (!qFeats.length || !this.vectors.length) return [];
      const counts = new Map();
      for (const f of qFeats) counts.set(f, (counts.get(f) || 0) + 1);
      const qVec = new Map();
      let sumSq = 0;
      for (const [f, c] of counts.entries()) {
        const idf = this.idf.get(f);
        if (!idf) continue;
        const w = (1 + Math.log(c)) * idf;
        qVec.set(f, w);
        sumSq += w * w;
      }
      const qNorm = Math.sqrt(sumSq);
      if (qNorm === 0) return [];
      for (const [f, w] of qVec.entries()) qVec.set(f, w / qNorm);

      const scored = [];
      for (let i = 0; i < this.vectors.length; i++) {
        const dv = this.vectors[i];
        let dot = 0;
        for (const [f, qw] of qVec.entries()) {
          const dw = dv.get(f);
          if (dw) dot += qw * dw;
        }
        if (dot >= minScore) {
          const d = this.docs[i];
          scored.push({
            docId: d.docId,
            text: d.text,
            source: d.source,
            reliability: d.reliability,
            url: d.url,
            score: Math.round(dot * 10000) / 10000
          });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    }
  }

  function classifyEpistemic(hits) {
    if (!hits || !hits.length) {
      return { status: "unknown", label: "غير معروف — لا يوجد دليل موثق", sources: [] };
    }
    const top = hits[0];
    const sources = Array.from(new Set(hits.map((h) => h.url || h.source)));
    const hasConflict = hits.length >= 2 && hits[0].reliability !== hits[1].reliability;
    if (hasConflict || top.reliability !== "official") {
      return { status: "needs_verification", label: "يحتاج تحقق (مصدر ثانوي أو تعارض)", sources };
    }
    if (top.score >= 0.25) {
      return { status: "confirmed", label: "مؤكد بالأدلة (تطابق رسمي قوي)", sources };
    }
    return { status: "likely", label: "مرجح (تطابق جزئي)", sources };
  }

  global.OmegaVectorEngine = Object.freeze({
    SemanticIndex,
    scanPromptInjection,
    classifyEpistemic,
    normAr,
    version: "V165"
  });
})(typeof window !== "undefined" ? window : globalThis);
