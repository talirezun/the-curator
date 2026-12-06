/**
 * scripts/fixtures/constellation/world.mjs — A SYNTHETIC BRAIN FOR THE MAP,
 * in the exact shapes of the layout routes' shapes (GET /api/constellation/landmarks,
 * /:domain/layout, /path). Used by the stage's tests and its browser suite
 * (scripts/e2e-constellation-render.mjs) while package A's routes are built,
 * and kept afterwards as the rendering suite's fixed world.
 *
 * BUILT FROM scripts/demo-domain.mjs, SCALED UP: the demo's two real-shaped
 * domains (early-computing, night-sky: their titles, kinds and [[links]] read
 * back off disk) plus four invented domains of the prototype's kind (syllable
 * names, subtopic clusters, a few pages linked from very many pages, a long
 * tail, same-named concepts in two domains = the cross-domain bridges).
 * DETERMINISTIC (one seed); invented words only; nothing personal.
 *
 *   const W = buildConstellationWorld({ scale: 1 })   // ≈ 5,000 pages
 *   W.landmarks · W.layout(domain) · W.path(from, to) · W.answer('koji') · W.domains
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeDemoDomains } from '../../demo-domain.mjs';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SYL = ['ha', 'lo', 'th', 'ze', 'lem', 'ma', 'ri', 'to', 'sil', 'un', 'gal', 'vik', 'tor', 'elle', 'que', 'ran', 'mi', 'so', 'ko', 'ji', 'na', 'ven', 'dra', 'bel', 'ost', 'cal'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const INVENTED = [
  { domain: 'fermentation', label: 'Fermentation', slot: 7, share: 0.30, words: ['Koji', 'Miso', 'Cider', 'Brewery', 'Culture', 'Cellar', 'Starter', 'Mash'], fixed: ['Notes on Wild Miso', 'Zelemma Field Notes on Miso (2024)', 'Wild Cider', 'Notes on Cold Miso', 'Haloth Field Notes on Koji (2003)', 'Lomesta Field Notes on Koji (2020)', 'Notes on Anaerobic Koji', 'Notes on Spontaneous Koji', 'Torelle Brewery', 'Galvik Brewery', 'Siluno Brewery', 'Istoth Cellar', 'Sililo Culture', 'Talunda Brewery', 'Acidity Index'] },
  { domain: 'ocean-science', label: 'Ocean Science', slot: 5, share: 0.22, words: ['Basin', 'Station', 'Survey', 'Reef', 'Current', 'Plankton', 'Krill', 'Vessel'], fixed: ['Marine Food Web', 'Climate Signal', 'Ocean Circulation', 'Quinunda Basin', 'Coastal Coral Pattern', 'Breelle Survey', 'Eskova Station', 'Fenesta Station', 'Acidity Index', 'Carbon Index', 'Korena Basin', 'Deep Plankton'] },
  { domain: 'urban-design', label: 'Urban Design', slot: 3, share: 0.15, words: ['Square', 'Street', 'Block', 'Market', 'Bridge', 'Garden', 'Plaza', 'Quarter'], fixed: [] },
  { domain: 'sound-studies', label: 'Sound Studies', slot: 6, share: 0.13, words: ['Tone', 'Echo', 'Choir', 'Drum', 'Organ', 'Score', 'Hall', 'Reed'], fixed: [] },
];

/** Read the demo's real pages (title, kind, links) back off disk. */
function readDemo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cst-demo-'));
  rmSync(dir, { recursive: true, force: true });
  writeDemoDomains(dir, { now: new Date('2026-12-01T09:00:00Z') });
  const out = [];
  for (const slug of ['early-computing', 'night-sky']) {
    const pages = [];
    for (const kind of ['entities', 'concepts', 'summaries']) {
      const d = path.join(dir, slug, 'wiki', kind);
      for (const f of readdirSync(d).filter((x) => x.endsWith('.md')).sort()) {
        const text = readFileSync(path.join(d, f), 'utf8');
        const title = (text.match(/^# (.+)$/m) || [null, f.replace(/\.md$/, '')])[1].trim();
        const links = [...text.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)].map((m) => m[1].trim().toLowerCase());
        pages.push({ path: kind + '/' + f, title, kind: kind === 'entities' ? 'entity' : kind === 'concepts' ? 'concept' : 'summary', links });
      }
    }
    out.push({ domain: slug, label: slug === 'early-computing' ? 'Early Computing' : 'Night Sky', pages });
  }
  rmSync(dir, { recursive: true, force: true });
  return out;
}

function pageName(rnd, words) {
  const a = cap(SYL[Math.floor(rnd() * SYL.length)] + SYL[Math.floor(rnd() * SYL.length)] + (rnd() < 0.5 ? SYL[Math.floor(rnd() * SYL.length)] : ''));
  const w = words[Math.floor(rnd() * words.length)];
  const r = rnd();
  if (r < 0.15) return 'Notes on ' + a + ' ' + w;
  if (r < 0.25) return a + ' Field Notes on ' + w + ' (' + (1990 + Math.floor(rnd() * 35)) + ')';
  return a + ' ' + w;
}

/** One domain's nodes + edges in the routes' shape, from pages with links. */
function layoutDomain(rnd, pages, edgesIn, clusters) {
  const n = pages.length;
  const adj = Array.from({ length: n }, () => new Set());
  for (const [a, b] of edgesIn) if (a !== b) { adj[a].add(b); adj[b].add(a); }
  const C = Array.from({ length: clusters }, () => { const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, r = 0.25 + rnd() * 0.45, q = Math.sqrt(1 - u * u); return [q * Math.cos(t) * r, u * r * 0.6, q * Math.sin(t) * r]; });
  const gauss = () => { let s = 0; for (let k = 0; k < 4; k++) s += rnd(); return (s - 2) / 1.15; };
  const P = pages.map((p) => { const c = C[p.cluster % clusters]; return [c[0] + gauss() * 0.11, c[1] + gauss() * 0.09, c[2] + gauss() * 0.11]; });
  for (let it = 0; it < 12; it++) {
    for (let i = 0; i < n; i++) {
      if (!adj[i].size || adj[i].size > 25) continue;
      let mx = 0, my = 0, mz = 0; for (const j of adj[i]) { mx += P[j][0]; my += P[j][1]; mz += P[j][2]; }
      const k = adj[i].size; P[i][0] += (mx / k - P[i][0]) * 0.08; P[i][1] += (my / k - P[i][1]) * 0.08; P[i][2] += (mz / k - P[i][2]) * 0.08;
    }
  }
  const deg = adj.map((s) => s.size);
  const sorted = deg.slice().sort((a, b) => a - b);
  const p99 = sorted[Math.floor(0.99 * (n - 1))] || 0;
  const HUB = Math.max(30, Math.round(1.4 * p99));
  const clamp = (v) => Math.max(-1, Math.min(1, Math.round(v * 10000) / 10000));
  const nodes = pages.map((p, i) => ({ id: i, path: p.path, title: p.title, kind: p.kind, degree: deg[i], hub: deg[i] >= HUB, x: clamp(P[i][0]), y: clamp(P[i][1]), z: clamp(P[i][2]) }));
  const edges = []; for (let i = 0; i < n; i++) for (const j of adj[i]) if (i < j) edges.push([i, j]);
  return { nodes, edges, hubLine: HUB };
}

/** The route's ETag shape (the routes' rules): "<key>.<12-hex digest of bridges>". */
export function etagOf(L) {
  let h = 0x811c9dc5; const t = JSON.stringify(L.bridges || []);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return '"' + L.key + '.' + (h.toString(16).padStart(8, '0') + '0000').slice(0, 12) + '"';
}

export function buildConstellationWorld({ scale = 1, seed = 11 } = {}) {
  const rnd = mulberry(seed);
  const total = Math.round(5000 * scale);
  const demo = readDemo();
  const doms = [];
  // the demo's two domains, scaled up with invented neighbours
  for (const d of demo) {
    const target = d.domain === 'early-computing' ? Math.round(total * 0.12) : Math.round(total * 0.08);
    const pages = d.pages.map((p) => ({ ...p, cluster: 0 }));
    const byName = new Map(pages.map((p, i) => [slugify(p.title), i]).concat(pages.map((p, i) => [p.path.split('/')[1].replace(/\.md$/, ''), i])));
    const edges = [];
    pages.forEach((p, i) => { for (const l of p.links) { const j = byName.get(slugify(l)); if (j != null && j !== i) edges.push([i, j]); } });
    const words = d.domain === 'early-computing' ? ['Engine', 'Loom', 'Relay', 'Tube', 'Tape', 'Card'] : ['Comet', 'Nebula', 'Orbit', 'Cluster', 'Eclipse'];
    while (pages.length < target) {
      const i = pages.length; const cl = 1 + Math.floor(rnd() * 5);
      const r = rnd(); const kind = r < 0.55 ? 'entity' : r < 0.85 ? 'concept' : 'summary';
      const title = pageName(rnd, words) + ' ' + i;
      pages.push({ path: (kind === 'entity' ? 'entities/' : kind === 'concept' ? 'concepts/' : 'summaries/') + slugify(title) + '.md', title, kind, cluster: cl });
      const k = 1 + Math.floor(rnd() * 3);
      for (let q = 0; q < k; q++) { const j = rnd() < 0.15 ? Math.floor(rnd() * d.pages.length) : Math.max(0, i - 1 - Math.floor(rnd() * Math.min(i, 40))); if (j !== i) edges.push([i, j]); }
    }
    doms.push({ domain: d.domain, label: d.label, slot: d.domain === 'early-computing' ? 1 : 4, pages, edges, clusters: 6 });
  }
  for (const spec of INVENTED) {
    const count = Math.round(total * spec.share);
    const pages = []; const edges = [];
    const clusters = 8;
    // the fixed pages first (the mockups' names), in cluster 0
    for (const t of spec.fixed) pages.push({ path: (/Field Notes|Notes on/.test(t) ? 'summaries/' : /Index|Signal|Circulation|Web|Pattern|Plankton|Culture/.test(t) ? 'concepts/' : 'entities/') + slugify(t) + '.md', title: t, kind: /Field Notes|Notes on/.test(t) ? 'summary' : /Index|Signal|Circulation|Web|Pattern|Plankton|Culture/.test(t) ? 'concept' : 'entity', cluster: 0 });
    // three overview pages linked from very many pages
    const hubs = [];
    for (let h = 0; h < 3; h++) { hubs.push(pages.length); pages.push({ path: 'concepts/' + slugify(spec.label + ' overview ' + (h + 1)) + '.md', title: spec.label + ' Overview ' + (h + 1), kind: 'concept', cluster: h % clusters }); }
    while (pages.length < count) {
      const i = pages.length; const r = rnd(); const kind = r < 0.55 ? 'entity' : r < 0.85 ? 'concept' : 'summary';
      const title = pageName(rnd, spec.words) + (rnd() < 0.5 ? '' : ' ' + i);
      pages.push({ path: (kind === 'entity' ? 'entities/' : kind === 'concept' ? 'concepts/' : 'summaries/') + slugify(title) + '-' + i + '.md', title, kind, cluster: 1 + Math.floor(rnd() * (clusters - 1)) });
    }
    // links: within the cluster, preferential to earlier pages; hubs collect many
    const byCluster = new Map();
    pages.forEach((p, i) => { if (!byCluster.has(p.cluster)) byCluster.set(p.cluster, []); byCluster.get(p.cluster).push(i); });
    pages.forEach((p, i) => {
      const mates = byCluster.get(p.cluster);
      const k = 1 + Math.floor(rnd() * 3);
      for (let q = 0; q < k; q++) { const j = mates[Math.floor(Math.pow(rnd(), 1.6) * mates.length)]; if (j !== i) edges.push([i, j]); }
      if (rnd() < 0.045) edges.push([i, hubs[Math.floor(rnd() * 3)]]);
    });
    // the mockups' answer shape (fermentation): 1-2-3-4 linked through "via"
    // pages, 6-7 linked through a via page, 5 linked to none of the others
    if (spec.domain === 'fermentation') {
      const at = (t) => pages.findIndex((p) => p.title === t);
      const L = (a, b) => edges.push([at(a), at(b)]);
      L('Notes on Wild Miso', 'Siluno Brewery'); L('Zelemma Field Notes on Miso (2024)', 'Siluno Brewery');
      L('Zelemma Field Notes on Miso (2024)', 'Notes on Cold Miso'); L('Wild Cider', 'Torelle Brewery'); L('Notes on Cold Miso', 'Torelle Brewery');
      L('Wild Cider', 'Galvik Brewery'); L('Zelemma Field Notes on Miso (2024)', 'Galvik Brewery'); L('Notes on Wild Miso', 'Istoth Cellar'); L('Notes on Spontaneous Koji', 'Istoth Cellar');
      L('Notes on Anaerobic Koji', 'Sililo Culture'); L('Lomesta Field Notes on Koji (2020)', 'Sililo Culture'); L('Notes on Spontaneous Koji', 'Zelemma Field Notes on Miso (2024)');
      L('Notes on Wild Miso', 'Talunda Brewery'); L('Talunda Brewery', 'Acidity Index');
      // a quoted page linked from very many pages (T8)
      for (let q = 0; q < 60; q++) edges.push([at('Lomesta Field Notes on Koji (2020)'), 20 + q * 7]);
    }
    if (spec.domain === 'ocean-science') {
      const at = (t) => pages.findIndex((p) => p.title === t);
      const L = (a, b) => edges.push([at(a), at(b)]);
      L('Acidity Index', 'Carbon Index'); L('Carbon Index', 'Korena Basin'); L('Korena Basin', 'Deep Plankton');
    }
    // drop the fixed cluster's incidental links into the "unlinked" page
    const lone = pages.findIndex((p) => p.title === 'Haloth Field Notes on Koji (2003)');
    const cleaned = lone < 0 ? edges : edges.filter(([a, b]) => a !== lone && b !== lone);
    if (lone >= 0) cleaned.push([lone, 200], [lone, 201]);
    doms.push({ domain: spec.domain, label: spec.label, slot: spec.slot, pages, edges: cleaned, clusters });
  }
  // layouts, landmarks on one ring (CN-4)
  const layouts = new Map(); const landmarks = [];
  doms.forEach((d, k) => {
    const L = layoutDomain(rnd, d.pages, d.edges, d.clusters);
    const key = 'fx-' + d.domain + '-' + d.pages.length + '-' + L.edges.length;
    layouts.set(d.domain, { domain: d.domain, ready: true, state: 'ready', updatedAt: '2026-12-01T09:00:00.000Z', key, version: 1, count: L.nodes.length, nodes: L.nodes, edges: L.edges, bridges: [] });
    const a = (2 * Math.PI * k) / doms.length;
    landmarks.push({ domain: d.domain, label: d.label, identitySlot: d.slot, mirror: false, count: L.nodes.length, centre: { x: Math.round(Math.cos(a) * 3 * 1000) / 1000, y: 0, z: Math.round(Math.sin(a) * 3 * 1000) / 1000 }, radius: 1.2 + Math.sqrt(L.nodes.length) / 120, ready: true });
  });
  // same-named pages in two domains = bridges (both layouts list them)
  const names = new Map();
  for (const d of doms) for (const p of d.pages) { const k = p.title.toLowerCase(); if (!names.has(k)) names.set(k, []); names.get(k).push({ domain: d.domain, path: p.path, title: p.title }); }
  for (const [, list] of names) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const b = { title: list[i].title, a: list[i].domain + ':' + list[i].path, b: list[j].domain + ':' + list[j].path };
      layouts.get(list[i].domain).bridges.push(b); layouts.get(list[j].domain).bridges.push(b);
    }
  }
  const find = (domain, title) => { const L = layouts.get(domain); const nd = L.nodes.find((x) => x.title === title); return nd ? { domain, path: nd.path, title: nd.title, kind: nd.kind } : null; };

  /** the layout routes' shapes path: BFS over links + same-name bridges (the fixture's stand-in for A's Dijkstra). */
  function pathBetween(from, to) {
    const key = (d, p) => d + ':' + p;
    const [fd, ...fp] = String(from).split(':'); const [td, ...tp] = String(to).split(':');
    const start = key(fd, fp.join(':')); const goal = key(td, tp.join(':'));
    const adj = new Map();
    const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); };
    for (const [d, L] of layouts) {
      for (const [i, j] of L.edges) { if (L.nodes[i].hub || L.nodes[j].hub) continue; link(key(d, L.nodes[i].path), key(d, L.nodes[j].path)); link(key(d, L.nodes[j].path), key(d, L.nodes[i].path)); }
      for (const b of L.bridges) { link(b.a, b.b); link(b.b, b.a); }
    }
    const prev = new Map([[start, null]]); const q = [start];
    while (q.length) { const u = q.shift(); if (u === goal) break; for (const v of adj.get(u) || []) if (!prev.has(v)) { prev.set(v, u); q.push(v); } }
    if (!prev.has(goal)) return { found: false, reason: 'no-path' };
    const chain = []; for (let u = goal; u; u = prev.get(u)) chain.unshift(u);
    const steps = chain.map((k2) => { const [d, ...p] = k2.split(':'); const L = layouts.get(d); const nd = L.nodes.find((x) => x.path === p.join(':')); return { domain: d, path: nd.path, title: nd.title, kind: nd.kind }; });
    const bridgeAt = []; for (let i = 1; i < steps.length; i++) if (steps[i].domain !== steps[i - 1].domain) bridgeAt.push(i);
    return { found: true, steps, bridgeAt, hops: steps.length - 1 };
  }

  /** The mockups' question: what the read frame and the final citations would say. */
  function answer() {
    const D = 'fermentation';
    const cited = ['Notes on Wild Miso', 'Zelemma Field Notes on Miso (2024)', 'Wild Cider', 'Notes on Cold Miso', 'Haloth Field Notes on Koji (2003)', 'Lomesta Field Notes on Koji (2020)', 'Notes on Anaerobic Koji', 'Notes on Spontaneous Koji'].map((t, k) => ({ n: k + 1, ref: { domain: D, path: find(D, t).path }, title: t }));
    const L = layouts.get(D);
    const readPaths = cited.map((c) => c.ref.path);
    // 42 more read pages: neighbours of the cited ones, then the same cluster
    const idx = new Map(L.nodes.map((nd, i) => [nd.path, i]));
    const nb = new Map(); for (const [i, j] of L.edges) { if (!nb.has(i)) nb.set(i, []); if (!nb.has(j)) nb.set(j, []); nb.get(i).push(j); nb.get(j).push(i); }
    for (const c of cited) for (const j of nb.get(idx.get(c.ref.path)) || []) { if (readPaths.length >= 50) break; const p = L.nodes[j].path; if (!readPaths.includes(p)) readPaths.push(p); }
    for (let i = 0; readPaths.length < 50 && i < L.nodes.length; i++) if (!readPaths.includes(L.nodes[i].path)) readPaths.push(L.nodes[i].path);
    // one read page that is linked from very many pages (a faint ring)
    const hubRead = L.nodes.find((nd) => nd.hub && !cited.some((c) => c.ref.path === nd.path));
    if (hubRead && !readPaths.includes(hubRead.path)) readPaths[49] = hubRead.path;
    return { domain: D, question: 'What do my notes say about wild koji and miso?', read: readPaths, cited };
  }

  /** A BIG answer (CN-20): `q` quoted pages and `r` read, from one domain's
   *  linked neighbourhood (the koji answer's pages first), deterministic. */
  function answerMany(q = 50, r = 400) {
    const D = 'fermentation';
    const L = layouts.get(D);
    const base = answer();
    const idx = new Map(L.nodes.map((nd, i) => [nd.path, i]));
    const nb = new Map(); for (const [i, j] of L.edges) { (nb.get(i) || nb.set(i, []).get(i)).push(j); (nb.get(j) || nb.set(j, []).get(j)).push(i); }
    const order = []; const seen = new Set();
    const queue = base.cited.map((c) => idx.get(c.ref.path)).filter((i) => i != null);
    while (queue.length && order.length < Math.max(q, r)) { const i = queue.shift(); if (seen.has(i)) continue; seen.add(i); order.push(i); for (const j of nb.get(i) || []) if (!seen.has(j)) queue.push(j); }
    for (let i = 0; order.length < Math.max(q, r) && i < L.nodes.length; i++) if (!seen.has(i)) { seen.add(i); order.push(i); }
    const cited = order.slice(0, q).map((i, k) => ({ n: k + 1, ref: { domain: D, path: L.nodes[i].path }, title: L.nodes[i].title }));
    const read = order.slice(0, r).map((i) => L.nodes[i].path);
    return { domain: D, question: 'Everything my notes say about koji, miso and their cellars', read, cited };
  }

  return {
    answerMany,
    domains: doms.map((d) => d.domain),
    landmarks: { domains: landmarks },
    layout: (d) => layouts.get(d) || null,
    path: pathBetween,
    answer,
    find,
    totalPages: [...layouts.values()].reduce((s, L) => s + L.count, 0),
  };
}
