/**
 * STELLAR V2 Cloudflare Worker Edge API (V15.1)
 * Deploy on Cloudflare Workers (Free Tier).
 * Configure optional env vars in Worker settings:
 *   - ALLOWED_ORIGIN (e.g. https://yourusername.github.io)
 *   - SIGNING_SECRET (for HMAC-SHA256 run signatures; never put secrets in frontend)
 */
const ARCHES = [
  { id: 'local', name: 'محلي مستقل', deploy: 'جهاز/شبكة داخلية', db: 'SQLite', cost: 95, offline: 98, scale: 42, complexity: 25, privacy: 94 },
  { id: 'cloud', name: 'سحابي مركزي', deploy: 'خادم مركزي مُدار', db: 'PostgreSQL', cost: 48, offline: 25, scale: 94, complexity: 58, privacy: 66 },
  { id: 'hybrid', name: 'هجين متزامن', deploy: 'عميل محلي + خادم مركزي', db: 'SQLite محلياً + PostgreSQL مركزياً', cost: 70, offline: 91, scale: 85, complexity: 78, privacy: 82 },
  { id: 'edge', name: 'Edge موزع', deploy: 'عقد محلية ضمن شبكة مؤسسات', db: 'PostgreSQL لكل عقدة + سجل مزامنة', cost: 55, offline: 88, scale: 88, complexity: 91, privacy: 85 }
];

const clamp = (x, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(x)));

function scoreArch(a, c, w) {
  const scaleNeed = ({ small: 35, medium: 65, large: 95 })[c.users] || 65;
  const costNeed = ({ tight: 95, balanced: 65, flexible: 35 })[c.budget] || 65;
  const offlineNeed = ({ no: 15, sometimes: 60, yes: 95 })[c.offline] || 60;
  const privacyNeed = ({ normal: 45, high: 75, critical: 95 })[c.sensitivity] || 75;
  const metrics = {
    performance: clamp(100 - Math.abs(a.scale - scaleNeed) * 0.45 - a.complexity * 0.08),
    offline: clamp(100 - Math.abs(a.offline - offlineNeed) * 0.65),
    security: clamp(100 - Math.abs(a.privacy - privacyNeed) * 0.55 + ((a.id === 'hybrid' || a.id === 'edge') ? 7 : 0)),
    cost: clamp(100 - Math.abs(a.cost - costNeed) * 0.65),
    maintainability: clamp(100 - a.complexity * 0.62 + ((a.id === 'local' || a.id === 'cloud') ? 8 : 0))
  };
  const total = Object.keys(metrics).reduce((s, k) => s + metrics[k] * (w[k] || 0) / 100, 0);
  return { metrics, score: clamp(total) };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function evolve(c, w, seed = 41) {
  const rng = mulberry32(seed);
  let pop = ARCHES.map(a => ({ arch: { ...a }, fitness: scoreArch(a, c, w).score }));
  const trace = [];
  for (let gen = 1; gen <= 6; gen++) {
    pop.sort((x, y) => y.fitness - x.fitness);
    const elites = pop.slice(0, 3);
    const nextPop = elites.slice();
    while (nextPop.length < 12) {
      const p1 = elites[Math.floor(rng() * elites.length)];
      const p2 = elites[(Math.floor(rng() * (elites.length - 1)) + 1) % elites.length];
      const child = { ...p1.arch, id: 'explore', name: `تصميم مستكشف ${gen}.${nextPop.length + 1}` };
      for (const k of ['cost', 'offline', 'scale', 'complexity', 'privacy']) {
        if (rng() < 0.55) {
          child[k] = clamp((p1.arch[k] + p2.arch[k]) / 2 + (Math.floor(rng() * 25) - 12), 10, 100);
        }
      }
      nextPop.push({ arch: child, fitness: scoreArch(child, c, w).score });
    }
    pop = nextPop;
    trace.push({ generation: gen, best_score: Math.max(...pop.map(x => x.fitness)), population: pop.length });
  }
  const candidates = ARCHES.map(a => ({ id: a.id, name: a.name, architecture: { deploy: a.deploy, db: a.db }, ...scoreArch(a, c, w) }))
    .sort((x, y) => y.score - x.score);
  const frontier = candidates.filter(x => !candidates.some(y =>
    y !== x &&
    Object.keys(x.metrics).every(k => y.metrics[k] >= x.metrics[k]) &&
    Object.keys(x.metrics).some(k => y.metrics[k] > x.metrics[k])
  )).map(x => x.id);
  return { candidates, trace, frontier };
}

async function hmacHex(secret, message) {
  if (!secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json; charset=utf-8'
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = corsHeaders(env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return new Response(JSON.stringify({ status: 'ok', version: 'STELLAR V2 Edge Worker V15.1', runtime: 'cloudflare-workers' }), { headers });
    }

    if (url.pathname === '/api/evaluate' && request.method === 'POST') {
      try {
        const body = await request.json();
        const idea = String(body.idea || '').trim();
        if (!idea) return new Response(JSON.stringify({ error: 'idea is required' }), { status: 400, headers });
        const weights = body.weights || { performance: 20, offline: 20, security: 25, cost: 15, maintainability: 20 };
        const sum = Object.values(weights).reduce((a, b) => a + Number(b), 0);
        if (sum !== 100) return new Response(JSON.stringify({ error: 'weights must sum to 100' }), { status: 400, headers });
        const c = { users: body.users || 'medium', offline: body.offline || 'sometimes', sensitivity: body.sensitivity || 'high', budget: body.budget || 'balanced' };
        const seed = Number(body.seed || 41);
        const { candidates, trace, frontier } = evolve(c, weights, seed);
        const runId = crypto.randomUUID();
        const signature = await hmacHex(env.SIGNING_SECRET, `${runId}|${candidates[0].id}|${candidates[0].score}`);
        return new Response(JSON.stringify({
          run_id: runId,
          version: 'STELLAR V2 Edge Worker V15.1',
          idea, constraints: c, weights, seed,
          candidates, evolution_trace: trace, pareto_frontier: frontier,
          signature_hmac_sha256: signature,
          runtime_benchmark: { scope: 'Edge Worker serverless runtime (no SQLite disk).' }
        }), { headers });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), { status: 400, headers });
      }
    }

    return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
  }
};
