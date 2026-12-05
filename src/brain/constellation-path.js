/**
 * src/brain/constellation-path.js — the map beside Ask (Constellation,
 * 2026-12-05): Connect, the path between two notes through your own links.
 * Free, local, deterministic (CN-6): no model call, no network.
 *
 * The graph is every domain's link graph (constellation-graph.js: the reader's
 * backlink rule), undirected, plus SAME-NAME BRIDGES between domains — the only
 * way a path crosses from one domain to another; nothing else ever joins two
 * domains (no invented link).
 *
 * Costs: a link step 1; a bridge step BRIDGE_COST; ENTERING a hub (a page
 * linked from many pages, constellation-graph.js hubThreshold) adds
 * HUB_PENALTY unless the hub is where the path ends — so a path goes through
 * the specific pages that connect two notes rather than through "Index"-like
 * pages every note links to. Shortest path by Dijkstra over a BINARY HEAP
 * (the spike's sort-per-pop took ~300 ms at 10k pages); ties broken by node
 * order (domain, then path), so the same question gives the same path.
 *
 * Never writes to stdout.
 */
import { compareCodeUnits } from './constellation-graph.js';

export const LINK_COST = 1;
export const BRIDGE_COST = 3;
export const HUB_PENALTY = 8;

/** A binary min-heap of (cost, node) pairs; ties by node index. */
export class MinHeap {
  constructor() { this.c = []; this.n = []; }
  get size() { return this.c.length; }
  push(cost, node) {
    const c = this.c, n = this.n;
    let i = c.length;
    c.push(cost); n.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (c[p] < cost || (c[p] === cost && n[p] <= node)) break;
      c[i] = c[p]; n[i] = n[p]; i = p;
    }
    c[i] = cost; n[i] = node;
  }
  pop() {
    const c = this.c, n = this.n;
    const topC = c[0], topN = n[0];
    const lastC = c.pop(), lastN = n.pop();
    const len = c.length;
    if (len > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mc = lastC, mn = lastN;
        if (l < len && (c[l] < mc || (c[l] === mc && n[l] < mn))) { m = l; mc = c[l]; mn = n[l]; }
        if (r < len && (c[r] < mc || (c[r] === mc && n[r] < mn))) { m = r; mc = c[r]; mn = n[r]; }
        if (m === i) break;
        c[i] = c[m]; n[i] = n[m]; i = m;
      }
      c[i] = lastC; n[i] = lastN;
    }
    return [topC, topN];
  }
}

/**
 * PURE: one combined, undirected graph from per-domain graphs and bridges.
 * graphs: [{ domain, nodes:[{path,title,kind}], edges:[[i,j]], hub:[bool] }]
 * bridges: [{ a: 'dom:path', b: 'dom:path' }]
 * Returns { ids: ['dom:path'], meta: [{domain,path,title,kind,hub}], index: Map,
 *           offsets, targets, weights (CSR), bridge: Uint8Array per CSR entry }.
 */
export function combineGraphs(graphs, bridges = []) {
  const sorted = [...graphs].sort((x, y) => compareCodeUnits(x.domain, y.domain));
  const meta = [];
  const index = new Map();
  const base = new Map();
  for (const g of sorted) {
    base.set(g.domain, meta.length);
    g.nodes.forEach((nd, i) => {
      const id = g.domain + ':' + nd.path;
      index.set(id, meta.length);
      meta.push({ domain: g.domain, path: nd.path, title: nd.title, kind: nd.kind, hub: !!(g.hub && g.hub[i]) });
    });
  }
  const N = meta.length;
  const adj = Array.from({ length: N }, () => []);
  for (const g of sorted) {
    const b = base.get(g.domain);
    for (const [i, j] of g.edges) {
      if (i === j) continue;
      adj[b + i].push([b + j, 0]); adj[b + j].push([b + i, 0]);
    }
  }
  for (const br of bridges) {
    const a = index.get(br.a), b = index.get(br.b);
    if (a === undefined || b === undefined || a === b) continue;
    if (meta[a].domain === meta[b].domain) continue;   // a bridge never joins one domain to itself
    adj[a].push([b, 1]); adj[b].push([a, 1]);
  }
  const offsets = new Int32Array(N + 1);
  for (let i = 0; i < N; i++) {
    adj[i].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    offsets[i + 1] = offsets[i] + adj[i].length;
  }
  const targets = new Int32Array(offsets[N]);
  const bridge = new Uint8Array(offsets[N]);
  for (let i = 0; i < N; i++) {
    let k = offsets[i];
    for (const [t, br] of adj[i]) { targets[k] = t; bridge[k] = br; k++; }
  }
  const hub = new Uint8Array(N);
  for (let i = 0; i < N; i++) hub[i] = meta[i].hub ? 1 : 0;
  return { ids: meta.map((m) => m.domain + ':' + m.path), meta, index, offsets, targets, bridge, hub };
}

/** The cost of the step u → v (CSR entry k), given the path's end `to`. */
export function stepCost(G, k, v, to) {
  return (G.bridge[k] ? BRIDGE_COST : LINK_COST) + (G.hub[v] && v !== to ? HUB_PENALTY : 0);
}

/**
 * Dijkstra from `from` to `to` (node indices) over a binary heap.
 * Returns { cost, nodes: [index…], bridgeSteps: [k…] } or null.
 */
export function shortestPath(G, from, to) {
  const N = G.meta.length;
  if (from < 0 || to < 0 || from >= N || to >= N) return null;
  if (from === to) return { cost: 0, nodes: [from] };
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const heap = new MinHeap();
  dist[from] = 0;
  heap.push(0, from);
  while (heap.size) {
    const [d, u] = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (u === to) break;
    for (let k = G.offsets[u]; k < G.offsets[u + 1]; k++) {
      const v = G.targets[k];
      if (done[v]) continue;
      const nd = d + stepCost(G, k, v, to);
      // Strictly better, or equal and from a lower-index predecessor: deterministic.
      if (nd < dist[v] || (nd === dist[v] && u < prev[v])) {
        dist[v] = nd; prev[v] = u;
        heap.push(nd, v);
      }
    }
  }
  if (!(dist[to] < Infinity)) return null;
  const nodes = [];
  for (let v = to; v !== -1; v = prev[v]) nodes.push(v);
  nodes.reverse();
  return { cost: dist[to], nodes };
}

/**
 * Connect two notes. from / to: 'domain:path' ids.
 * Returns { found: true, steps: [{domain,path,title,kind}], bridgeAt: [i…], hops }
 * or { found: false, reason: 'no-path' }. bridgeAt lists the index of each step
 * REACHED through a same-name bridge (steps[i-1] and steps[i] are in two domains).
 * Throws { code: 'unknown-page' } when an end is not on the map.
 */
export function connect(G, fromId, toId) {
  const a = G.index.get(fromId), b = G.index.get(toId);
  if (a === undefined || b === undefined) {
    const err = new Error('That page is not on the map.');
    err.code = 'unknown-page';
    throw err;
  }
  const r = shortestPath(G, a, b);
  if (!r) return { found: false, reason: 'no-path' };
  const steps = r.nodes.map((i) => {
    const m = G.meta[i];
    return { domain: m.domain, path: m.path, title: m.title, kind: m.kind };
  });
  const bridgeAt = [];
  for (let i = 1; i < steps.length; i++) if (steps[i].domain !== steps[i - 1].domain) bridgeAt.push(i);
  return { found: true, steps, bridgeAt, hops: steps.length - 1 };
}

/** Parse 'domain:path' (path relative to the wiki). Null when malformed. */
export function parsePageRef(s) {
  if (typeof s !== 'string' || s.length > 600) return null;
  const k = s.indexOf(':');
  if (k <= 0) return null;
  const domain = s.slice(0, k), p = s.slice(k + 1);
  if (!p || /[\u0000-\u001f\\]/.test(p) || p.startsWith('/') || p.split('/').some((seg) => seg === '..' || seg === '.' || seg === '')) return null;
  return { domain, path: p, id: domain + ':' + p };
}
