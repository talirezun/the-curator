/**
 * /api/constellation — the map beside Ask (Constellation, 2026-12-05).
 * READ-ONLY routes; every one answers from what is already on disk.
 *
 *   GET /api/constellation/:domain/layout   one domain's arranged map
 *       200 { domain, ready: true, key, version, count, state, nodes:[{id,path,title,kind,
 *             degree,linksIn?,hub,x,y,z}], edges:[[i,j]], bridges:[{title,a,b}] }  (ETag = key; 304)
 *       202 { domain, ready: false, state: 'arranging'|'queued'|'failed'|'off', since,
 *             waitingFor? }   waitingFor (queued): what it waits for, constellation-jobs.js
 *             busyReason ('ingest', 'backup', 'update', 'wiki-write', …)
 *       ?again=1: Try again after 'failed' (the hour of rest ends; nothing is written by it)
 *       404 { code: 'unknown-domain' }
 *   GET /api/constellation/landmarks        every domain (mirrors too) on one ring
 *   GET /api/constellation/path?from=&to=   Connect (free, local, deterministic)
 *   GET /api/constellation/status           per-domain ready/arranging/queued/stale/off
 *
 * THE UI PATH NEVER AWAITS A LAYOUT: a missing or stale layout asks the
 * background job for one (constellation-jobs.js requestLayout — a nudge, not a
 * wait) and answers at once from the cache (202 while none exists, the last
 * arranged map while it is stale). ONE exception, v4.19.0 (F23): a domain of at most
 * TINY_PAGES pages is arranged on the spot (milliseconds; constellation-jobs.js
 * arrangeTiny), so a new, small brain never waits for its first map. Host/Origin guards apply as to every route.
 */
import { Router } from 'express';
import { readFile } from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { listDomains, assertKnownDomain, isDomainReadonly, domainPath, extractDomainDisplayName } from '../brain/files.js';
import { identityMap } from '../brain/domain-identity.js';
import { getConstellationSettings } from '../brain/config.js';
import { buildDomainGraph as buildDomainGraphNow, buildAllGraphs as buildAllGraphsNow, bridgesFromGraphs, compareCodeUnits } from '../brain/constellation-graph.js';
import { readLayoutCache } from '../brain/constellation-cache.js';
import { requestLayout, jobStateFor, layoutFailed, arrangeTiny, busyReason } from '../brain/constellation-jobs.js';
import { combineGraphs, connect, parsePageRef } from '../brain/constellation-path.js';
import { readWikiLinkIndex } from '../brain/wiki-read.js';
import { factsFromEntries } from '../brain/constellation-facts.js';
import { registerIdleCache } from '../brain/idle-caches.js';

const router = Router();

// ── A SHORT MEMO OF THE GRAPHS ───────────────────────
// Every graph read stats every page of the domain (the reader's cheap change
// signal); the map opens with one /landmarks and one /layout per domain, each
// of which needed every domain's graph for the bridges — 6 domains meant 36
// full reads in one burst. A graph is kept GRAPH_MEMO_MS: a burst shares one
// read, and a page written meanwhile is on the map at the next ask (the map is
// never a correctness path; the cache key is re-checked by the job itself).
export const GRAPH_MEMO_MS = 3000;
const graphMemo = new Map(); // domain | '*' → { at, p }
function memo(key, make) {
  const now = Date.now();
  const hit = graphMemo.get(key);
  if (hit && now - hit.at < GRAPH_MEMO_MS) return hit.p;
  const p = make();
  graphMemo.set(key, { at: now, p });
  p.catch(() => graphMemo.delete(key));
  // v4.20.0 (F67): an expired entry is DELETED, not only replaced at the next
  // ask; before, the last graph of every domain stayed reachable for the life
  // of the app. One unref'd timer per entry, never past GRAPH_MEMO_MS.
  const t = setTimeout(() => { if (graphMemo.get(key)?.p === p) graphMemo.delete(key); }, GRAPH_MEMO_MS);
  if (typeof t.unref === 'function') t.unref();
  return p;
}
// Named for /api/diagnostics/memory only: its own timers above release it, so
// the touch is never called.
registerIdleCache('map-graphs', { size: () => graphMemo.size, clear: () => graphMemo.clear() });
const buildDomainGraph = (d) => memo(d, () => buildDomainGraphNow(d));
const buildAllGraphs = () => memo('*', () => buildAllGraphsNow());
/** TEST-ONLY: forget the memo. */
export function __clearGraphMemoForTest() { graphMemo.clear(); }

const since = new Map();   // domain → ISO time the map first asked for a layout it lacked

function stripEtag(v) {
  return String(v || '').split(',').map((s) => s.trim().replace(/^W\//, '').replace(/^"|"$/g, ''));
}

/** Bridges touching `domain`, from every domain's graph. */
async function bridgesFor(domain) {
  try {
    const graphs = await buildAllGraphs();
    return bridgesFromGraphs(graphs)
      .filter((b) => b.a.startsWith(domain + ':') || b.b.startsWith(domain + ':'))
      .map(({ title, a, b }) => ({ title, a, b }));
  } catch {
    return [];
  }
}

/** One domain's layout as it can be drawn now: the kept one; a tiny domain's is brought up to date
 *  on the spot. A layout with no page for a domain that has some is no map: null. */
async function layoutNow(domain, off) {
  let cache = await readLayoutCache(domain);
  let graph = null;
  try { graph = await buildDomainGraph(domain); } catch { return { cache, key: null }; }
  if (!off && (!cache || cache.key !== graph.key)) {
    try { cache = (await arrangeTiny(domain, graph, cache)) || cache; } catch { /* the job's way */ }
  }
  if (cache && !cache.nodes.length && graph.nodes.length) cache = null;
  return { cache, key: graph.key, count: graph.nodes.length };
}

/** One domain's state for the map: 'ready' | 'stale' | 'arranging' | 'queued' | 'failed' | 'off'. */
async function domainState(domain) {
  const off = getConstellationSettings().mode === 'off';
  const { cache, key } = await layoutNow(domain, off);
  const running = jobStateFor(domain);
  let state;
  if (off) state = 'off';
  else if (cache && key && cache.key === key) state = 'ready';
  else if (running) state = 'arranging';
  else if (!cache && layoutFailed(domain)) state = 'failed';
  else if (cache) state = 'stale';
  else state = 'queued';
  return { domain, state, key: cache ? cache.key : null, updatedAt: cache ? cache.updatedAt : null, cache, currentKey: key };
}

router.get('/status', async (_req, res) => {
  try {
    const domains = [...await listDomains()].sort(compareCodeUnits);
    const out = [];
    for (const d of domains) {
      const s = await domainState(d);
      out.push({ domain: d, state: s.state, key: s.key, updatedAt: s.updatedAt });
    }
    res.json({ domains: out });
  } catch (err) {
    res.status(500).json({ error: 'The map status could not be read.' });
  }
});

/** Where each domain's cloud sits: one ring, by name; radius by page count. */
export function ringLayout(entries) {
  const radii = entries.map((e) => 0.6 + 0.4 * Math.cbrt(Math.max(1, e.count)));
  const n = entries.length;
  if (n === 0) return [];
  if (n === 1) return [{ centre: { x: 0, y: 0, z: 0 }, radius: round3(radii[0]) }];
  const circumference = radii.reduce((a, r) => a + 2 * r, 0) * 1.25;
  const R = Math.max(circumference / (2 * Math.PI), Math.max(...radii) * 1.6);
  return entries.map((_, i) => {
    const a = (i / n) * Math.PI * 2;
    return {
      centre: { x: round3(Math.cos(a) * R), y: round3((i % 2 ? 1 : -1) * R * 0.12), z: round3(Math.sin(a) * R) },
      radius: round3(radii[i]),
    };
  });
}
const round3 = (v) => Math.round(v * 1000) / 1000 + 0;

router.get('/landmarks', async (_req, res) => {
  try {
    const domains = [...await listDomains()].sort(compareCodeUnits);
    const identity = await identityMap(domains);
    const entries = [];
    const off = getConstellationSettings().mode === 'off';
    for (const d of domains) {
      let label = d;
      try { label = extractDomainDisplayName(await readFile(path.join(domainPath(d), 'CLAUDE.md'), 'utf8'), d); } catch { label = d; }
      let readonly = false;
      try { readonly = await isDomainReadonly(d); } catch { readonly = false; }
      const { cache, count = 0 } = await layoutNow(d, off);
      entries.push({ domain: d, label, identitySlot: identity[d] ?? null, mirror: d.startsWith('shared-') || readonly, count, ready: !!cache });
    }
    const ring = ringLayout(entries);
    res.json({ domains: entries.map((e, i) => ({ ...e, centre: ring[i].centre, radius: ring[i].radius })) });
  } catch (err) {
    res.status(500).json({ error: 'The map could not be read.' });
  }
});

// The combined graph for Connect, kept while no domain's graph changed.
// v4.20.0 (F67): released after 15 minutes without a Connect (idle-caches.js).
let _combined = { graphs: null, G: null };
const touchCombined = registerIdleCache('map-connect', {
  size: () => (_combined.graphs ? _combined.graphs.length : 0),
  clear: () => { _combined = { graphs: null, G: null }; },
});
async function combinedGraph() {
  touchCombined();
  const graphs = await buildAllGraphs();
  const same = _combined.graphs && _combined.graphs.length === graphs.length
    && _combined.graphs.every((g, i) => g === graphs[i]);
  if (same) return _combined.G;
  const G = combineGraphs(graphs, bridgesFromGraphs(graphs));
  _combined = { graphs, G };
  return G;
}

router.get('/path', async (req, res) => {
  const from = parsePageRef(req.query.from);
  const to = parsePageRef(req.query.to);
  if (!from || !to) {
    return res.status(400).json({ code: 'invalid-page-ref', error: 'Pass from and to as <domain>:<page path>.' });
  }
  try {
    const known = await listDomains();
    if (!known.includes(from.domain) || !known.includes(to.domain)) {
      return res.status(400).json({ code: 'unknown-domain', error: 'Unknown domain.' });
    }
    if (getConstellationSettings().mode === 'off') return res.json({ found: false, reason: 'not-ready' });
    const G = await combinedGraph();
    try {
      return res.json(connect(G, from.id, to.id));
    } catch (err) {
      if (err && err.code === 'unknown-page') return res.status(400).json({ code: 'unknown-page', error: err.message });
      throw err;
    }
  } catch (err) {
    res.status(500).json({ error: 'The path could not be worked out.' });
  }
});

router.get('/:domain/layout', async (req, res) => {
  const domain = req.params.domain;
  try {
    await assertKnownDomain(domain);
  } catch {
    return res.status(404).json({ code: 'unknown-domain', error: 'Unknown domain.' });
  }
  try {
    const s = await domainState(domain);
    if (s.state === 'off') return res.status(202).json({ domain, ready: false, state: 'off', since: null });
    if (!s.cache) {
      if (!since.has(domain)) since.set(domain, new Date().toISOString());
      const again = req.query.again === '1';
      if (s.state !== 'failed' || again) requestLayout(domain, { again });
      const state = s.state === 'arranging' || (s.state === 'failed' && !again) ? s.state : 'queued';
      const waitingFor = state === 'queued' ? await busyReason(domain) : null;
      return res.status(202).json({ domain, ready: false, state, since: since.get(domain), ...(waitingFor ? { waitingFor } : {}) });
    }
    since.delete(domain);
    if (s.state !== 'ready') requestLayout(domain);
    // The ETag is the layout's key plus a digest of the bridges, which depend on
    // OTHER domains' pages: a new same-name page elsewhere must not be hidden by
    // a 304 for an unchanged layout.
    const bridges = await bridgesFor(domain);
    const tag = s.cache.key + '.' + createHash('sha256').update(JSON.stringify(bridges)).digest('hex').slice(0, 12);
    res.setHeader('ETag', '"' + tag + '"');
    res.setHeader('Cache-Control', 'no-store');
    if (stripEtag(req.headers['if-none-match']).includes(tag)) return res.status(304).end();
    const c = s.cache;
    res.json({
      domain, ready: true, key: c.key, version: c.version, count: c.nodes.length,
      state: s.state, updatedAt: c.updatedAt,
      nodes: c.nodes.map((n, id) => ({ id, path: n.path, title: n.title, kind: n.kind, degree: n.degree,
        ...(Number.isInteger(n.linksIn) ? { linksIn: n.linksIn } : {}), hub: n.hub, x: n.x, y: n.y, z: n.z })),
      edges: c.edges,
      bridges,
    });
  } catch (err) {
    res.status(500).json({ error: 'The map could not be read.' });
  }
});

// ── Layers' facts (CN-25, 2026-12-06) ──────────────────────────────────────
//   GET /api/constellation/:domain/facts
//       200 { domain, key, created: { '<path>': 'YYYY-MM-DD' }, undated, malformed,
//             orphans: ['<path>'] }   (ETag = key; 304 on If-None-Match)
//       404 { code: 'unknown-domain' }
// `created` only from a front-matter `created:` that is a real date (never a
// file time); `orphans` by HEALTH's rule (constellation-facts.js, before any
// Health dismissal). From the reader's cached link index — no second read of
// the wiki; derived once per index rebuild. Fetched lazily by the stage, only
// when "Added recently" or "Nothing links here" is on.
const factsMemo = new WeakMap();   // index object → { key, facts }
router.get('/:domain/facts', async (req, res) => {
  const domain = req.params.domain;
  try {
    await assertKnownDomain(domain);
  } catch {
    return res.status(404).json({ code: 'unknown-domain', error: 'Unknown domain.' });
  }
  try {
    const idx = await readWikiLinkIndex(domain);
    let hit = factsMemo.get(idx);
    if (!hit) {
      const facts = factsFromEntries(idx.entries);
      const key = createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 16);
      hit = { key, facts };
      factsMemo.set(idx, hit);
    }
    res.setHeader('ETag', '"' + hit.key + '"');
    res.setHeader('Cache-Control', 'no-store');
    if (stripEtag(req.headers['if-none-match']).includes(hit.key)) return res.status(304).end();
    res.json({ domain, key: hit.key, ...hit.facts });
  } catch (err) {
    res.status(500).json({ error: 'The map\'s page facts could not be read.' });
  }
});

export default router;
