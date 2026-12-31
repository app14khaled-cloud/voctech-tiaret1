/* nexus_ai_worker.js — محلّل خلفي حقيقي (BM25 عربي + كشف التكرارات دون تجميد الواجهة) */
function normAr(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(s) {
  return normAr(s).split(' ').filter(t => t.length >= 2);
}

self.onmessage = function(ev) {
  const { cmd, records = [], query = '' } = ev.data || {};
  const t0 = performance.now();

  if (cmd === 'ANALYZE') {
    const byCat = {};
    const normMap = new Map();
    for (const r of records) {
      const cat = r.category || 'عام';
      byCat[cat] = (byCat[cat] || 0) + 1;
      const k = normAr(r.title);
      if (!k) continue;
      if (!normMap.has(k)) normMap.set(k, []);
      normMap.get(k).push(r);
    }
    const duplicates = [];
    for (const [key, list] of normMap.entries()) {
      if (list.length > 1) duplicates.push({ key, count: list.length, ids: list.map(x => x.id) });
    }
    duplicates.sort((a, b) => b.count - a.count);
    self.postMessage({
      cmd: 'ANALYZE_OK',
      total: records.length,
      byCat,
      duplicates,
      ms: +(performance.now() - t0).toFixed(2)
    });
  } else if (cmd === 'SEARCH') {
    const qTokens = tokenize(query);
    if (!qTokens.length) {
      return self.postMessage({ cmd: 'SEARCH_OK', results: records.slice(0, 50), ms: +(performance.now() - t0).toFixed(2) });
    }
    const N = Math.max(records.length, 1);
    const docs = records.map(r => ({ r, tok: tokenize(`${r.title} ${r.category} ${r.details}`) }));
    const avgdl = docs.reduce((a, d) => a + d.tok.length, 0) / N || 1;
    const df = {};
    for (const qt of new Set(qTokens)) {
      df[qt] = docs.reduce((c, d) => c + (d.tok.includes(qt) ? 1 : 0), 0);
    }
    const k1 = 1.5, b = 0.75;
    const scored = [];
    for (const d of docs) {
      let score = 0;
      const tf = {};
      for (const tok of d.tok) tf[tok] = (tf[tok] || 0) + 1;
      for (const qt of qTokens) {
        if (!tf[qt]) continue;
        const idf = Math.log(1 + (N - df[qt] + 0.5) / (df[qt] + 0.5));
        score += idf * ((tf[qt] * (k1 + 1)) / (tf[qt] + k1 * (1 - b + b * (d.tok.length / avgdl))));
      }
      if (score > 0) scored.push({ ...d.r, score: +score.toFixed(3) });
    }
    scored.sort((a, b) => b.score - a.score);
    self.postMessage({ cmd: 'SEARCH_OK', results: scored.slice(0, 60), ms: +(performance.now() - t0).toFixed(2) });
  }
};
