#!/usr/bin/env node
/**
 * test-constellation-path.js — the map beside Ask (Constellation, 2026-12-05):
 * Connect, src/brain/constellation-path.js (T9).
 *
 *   §1 The binary heap: pops in (cost, node) order over 5,000 random pushes.
 *   §2 Correct: on 1,000 random pairs over a 1,200-page, two-domain graph
 *      (hubs and bridges included) the heap Dijkstra's cost equals a reference
 *      O(n²) Dijkstra's, and every returned path is a real walk whose summed
 *      step costs equal that cost.
 *   §3 The hub penalty: a path goes around a hub when a non-hub way exists,
 *      and through it when it must; a hub at the END costs nothing extra.
 *   §4 Bridges: only same-name bridges cross domains (bridgesFromGraphs);
 *      bridgeAt marks the crossing step; no bridge → no path across.
 *   §5 Deterministic: the same query gives the same steps (ties broken by order).
 *   §6 Fast: 10,000 pages, the slowest of 40 queries < 50 ms (the spike's
 *      sort-per-pop took ~300 ms).
 *   §7 parsePageRef refuses malformed and traversal refs.
 *
 * Pure: no file system, no server.
 */
import { syntheticGraph, rand } from './fixtures/constellation/brain.mjs';

const P = await import('../src/brain/constellation-path.js');
const cg = await import('../src/brain/constellation-graph.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

/** A domain graph object (as constellation-graph.js builds) from a synthetic graph. */
function domainGraph(domain, n, seed, extraConcepts = []) {
  const s = syntheticGraph(n, { seed });
  const entries = s.nodes.map((nd) => ({ relPath: nd.path, title: nd.title, links: [] }));
  for (const [i, j] of s.edges) entries[i].links.push(s.nodes[j].path.replace(/\.md$/, ''));
  extraConcepts.forEach((c, k) => {
    entries.push({ relPath: `concepts/${c}.md`, title: c, links: [] });
    entries[(k * 13) % n].links.push(c);
  });
  const g = cg.graphFromEntries(entries);
  g.domain = domain;
  return g;
}

/** The reference: plain O(n²) Dijkstra over the same CSR, same cost function. */
function referenceCost(G, from, to) {
  const N = G.meta.length;
  const dist = new Array(N).fill(Infinity), done = new Array(N).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u === -1 || u === to) break;
    done[u] = true;
    for (let k = G.offsets[u]; k < G.offsets[u + 1]; k++) {
      const v = G.targets[k];
      const nd = dist[u] + P.stepCost(G, k, v, to);
      if (nd < dist[v]) dist[v] = nd;
    }
  }
  return dist[to];
}

/** Walk a returned path: every step must be a CSR edge; returns the summed cost or NaN. */
function walkCost(G, nodes, to) {
  let c = 0;
  for (let i = 1; i < nodes.length; i++) {
    const u = nodes[i - 1], v = nodes[i];
    let best = Infinity;
    for (let k = G.offsets[u]; k < G.offsets[u + 1]; k++) if (G.targets[k] === v) best = Math.min(best, P.stepCost(G, k, v, to));
    if (best === Infinity) return NaN;
    c += best;
  }
  return c;
}

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the binary heap');
{
  const h = new P.MinHeap();
  const r = rand(9);
  const items = [];
  for (let i = 0; i < 5000; i++) { const c = Math.floor(r() * 300); items.push([c, i]); h.push(c, i); }
  items.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out = [];
  while (h.size) out.push(h.pop());
  ok(JSON.stringify(out) === JSON.stringify(items), 'pops in (cost, node) order');
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the same costs as a reference Dijkstra on 1,000 random pairs');
const shared = ['tidal-salt', 'deep-rhythm', 'cold-brine'];
const gA = domainGraph('ocean', 700, 31, shared);
const gB = domainGraph('ferment', 500, 32, shared);
const G = P.combineGraphs([gA, gB], cg.bridgesFromGraphs([gA, gB]));
ok(G.hub.some(Boolean), 'PRECONDITION: the graph has hubs', G.hub.filter(Boolean).length);
ok(G.bridge.some(Boolean), 'PRECONDITION: the graph has bridges');
{
  const r = rand(77);
  const N = G.meta.length;
  let mismatches = 0, badWalks = 0, found = 0, first = '';
  for (let q = 0; q < 1000; q++) {
    const a = Math.floor(r() * N), b = Math.floor(r() * N);
    const got = P.shortestPath(G, a, b);
    const ref = referenceCost(G, a, b);
    const cost = got ? got.cost : Infinity;
    if (cost !== ref) { mismatches++; if (!first) first = `${a}->${b}: heap ${cost} ref ${ref}`; }
    if (got) {
      found++;
      if (got.nodes[0] !== a || got.nodes[got.nodes.length - 1] !== b || walkCost(G, got.nodes, b) !== got.cost) badWalks++;
    }
  }
  ok(mismatches === 0, 'every cost equals the reference Dijkstra\'s', `${mismatches} mismatches; ${first}`);
  ok(badWalks === 0, 'every path is a real walk from a to b whose step costs sum to the cost', badWalks);
  ok(found > 900, 'most pairs are connected (control: not vacuous)', found);
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the hub penalty');
{
  // a - H - b (through a hub), and a - x1 - x2 - x3 - b (four plain steps)
  const entries = [
    { relPath: 'entities/a.md', title: 'A', links: ['hub', 'x1'] },
    { relPath: 'entities/b.md', title: 'B', links: ['hub'] },
    { relPath: 'entities/x1.md', title: 'X1', links: ['x2'] },
    { relPath: 'entities/x2.md', title: 'X2', links: ['x3'] },
    { relPath: 'entities/x3.md', title: 'X3', links: ['b'] },
    { relPath: 'concepts/hub.md', title: 'Hub', links: [] },
  ];
  for (let i = 0; i < 60; i++) entries.push({ relPath: `entities/f${i}.md`, title: 'F' + i, links: ['hub'] });
  for (let i = 0; i < 400; i++) entries.push({ relPath: `entities/q${i}.md`, title: 'Q' + i, links: [`q${i + 1}`] });
  const g = cg.graphFromEntries(entries); g.domain = 'd';
  const H = P.combineGraphs([g]);
  ok(H.hub[H.index.get('d:concepts/hub.md')] === 1, 'PRECONDITION: the page linked from 62 pages is a hub');
  const r = P.connect(H, 'd:entities/a.md', 'd:entities/b.md');
  ok(r.found && r.steps.map((s) => s.path).join(',') === 'entities/a.md,entities/x1.md,entities/x2.md,entities/x3.md,entities/b.md',
    'a path goes the long way round rather than through a hub', r.steps && r.steps.map((s) => s.path).join(','));
  const toHub = P.connect(H, 'd:entities/f0.md', 'd:concepts/hub.md');
  ok(toHub.found && toHub.hops === 1, 'a hub at the END costs nothing extra (one hop)');
  const viaHub = P.connect(H, 'd:entities/f0.md', 'd:entities/f1.md');
  ok(viaHub.found && viaHub.hops === 2 && viaHub.steps[1].path === 'concepts/hub.md', 'through the hub when there is no other way');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 bridges: only the same name crosses');
{
  const mk = (domain, entries) => { const g = cg.graphFromEntries(entries); g.domain = domain; return g; };
  const o = mk('ocean', [
    { relPath: 'entities/plankton.md', title: 'Plankton', links: ['salt'] },
    { relPath: 'concepts/salt.md', title: 'Salt', links: [] },
  ]);
  const f = mk('ferment', [
    { relPath: 'entities/miso.md', title: 'Miso', links: ['salt'] },
    { relPath: 'concepts/salt.md', title: 'Salt', links: [] },
    { relPath: 'concepts/brine.md', title: 'Brine', links: ['miso'] },
  ]);
  const br = cg.bridgesFromGraphs([o, f]);
  ok(br.length === 1 && br[0].a.endsWith('concepts/salt.md') && br[0].b.endsWith('concepts/salt.md'), 'one bridge: salt ↔ salt', JSON.stringify(br));
  const Hb = P.combineGraphs([o, f], br);
  const r = P.connect(Hb, 'ocean:entities/plankton.md', 'ferment:concepts/brine.md');
  ok(r.found && r.steps.map((s) => s.domain + ':' + s.path).join(' > ') === 'ocean:entities/plankton.md > ocean:concepts/salt.md > ferment:concepts/salt.md > ferment:entities/miso.md > ferment:concepts/brine.md',
    'the path crosses at the same-named page', r.steps && r.steps.map((s) => s.path).join(' > '));
  ok(JSON.stringify(r.bridgeAt) === '[2]', 'bridgeAt marks the step reached through the bridge', JSON.stringify(r.bridgeAt));
  const none = P.combineGraphs([o, f], []);
  ok(P.connect(none, 'ocean:entities/plankton.md', 'ferment:entities/miso.md').found === false, 'no bridge: no path across domains');
  ok(P.connect(none, 'ocean:entities/plankton.md', 'ferment:entities/miso.md').reason === 'no-path', 'reason no-path');
  // A "bridge" handed in between two different names would join them: combineGraphs
  // trusts its input, so the guarantee lives in bridgesFromGraphs — proven here.
  const g3 = mk('third', [{ relPath: 'concepts/pepper.md', title: 'Pepper', links: [] }]);
  ok(cg.bridgesFromGraphs([o, f, g3]).every((b) => b.a.split('/').pop() === b.b.split('/').pop()), 'every bridge joins two pages of the same name');
  ok(!cg.bridgesFromGraphs([o, g3]).length, 'different names never bridge');
  let threw = null;
  try { P.connect(Hb, 'ocean:entities/nope.md', 'ferment:concepts/brine.md'); } catch (e) { threw = e.code; }
  ok(threw === 'unknown-page', 'a page not on the map is refused unknown-page');
  ok(JSON.stringify(P.connect(Hb, 'ocean:entities/plankton.md', 'ocean:entities/plankton.md')) === JSON.stringify({ found: true, steps: [{ domain: 'ocean', path: 'entities/plankton.md', title: 'Plankton', kind: 'entity' }], bridgeAt: [], hops: 0 }), 'from a page to itself: zero hops');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 deterministic');
{
  const G2 = P.combineGraphs([gB, gA], cg.bridgesFromGraphs([gB, gA]));
  let same = 0;
  const r = rand(5);
  for (let q = 0; q < 200; q++) {
    const a = G.ids[Math.floor(r() * G.ids.length)], b = G.ids[Math.floor(r() * G.ids.length)];
    const x = JSON.stringify(P.connect(G, a, b)), y = JSON.stringify(P.connect(G2, a, b)), z = JSON.stringify(P.connect(G, a, b));
    if (x === y && x === z) same++;
  }
  ok(same === 200, 'the same query gives the same steps, whatever order the graphs came in', same);
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 10,000 pages: every query < 50 ms');
{
  // 10,000 linked pages plus one page nothing links: a query TO it explores the
  // whole graph before it can answer "no path" — the worst case, 10 of the 40.
  const big = domainGraph('big', 10000, 44, ['zz-island']);
  big.edges = big.edges.filter(([i, j]) => big.nodes[i].path !== 'concepts/zz-island.md' && big.nodes[j].path !== 'concepts/zz-island.md');
  const Gb = P.combineGraphs([big]);
  const island = Gb.index.get('big:concepts/zz-island.md');
  const r = rand(123);
  const times = [];
  P.shortestPath(Gb, 0, 1);   // warm the JIT
  ok(P.shortestPath(Gb, 0, island) === null, 'PRECONDITION: the island page is unreachable (a full search)');
  for (let q = 0; q < 40; q++) {
    const a = Math.floor(r() * 10000), b = q < 10 ? island : Math.floor(r() * 10000);
    const t0 = process.hrtime.bigint();
    P.shortestPath(Gb, a, b);
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  times.sort((x, y) => x - y);
  ok(times[times.length - 1] < 50, 'the slowest of 40 queries on 10,000 pages is under 50 ms',
    `max ${times[times.length - 1].toFixed(1)} ms, median ${times[20].toFixed(1)} ms, ${big.edges.length} links`);
  console.log(`  (10k pages, ${big.edges.length} links: median ${times[20].toFixed(1)} ms, max ${times[times.length - 1].toFixed(1)} ms)`);
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 page refs');
{
  ok(JSON.stringify(P.parsePageRef('ocean:entities/plankton.md')) === JSON.stringify({ domain: 'ocean', path: 'entities/plankton.md', id: 'ocean:entities/plankton.md' }), 'domain:path parses');
  for (const bad of ['', 'nocolon', ':entities/x.md', 'd:', 'd:../x.md', 'd:entities/../x.md', 'd:/etc/x', 'd:entities\\x.md', 'd:a//b', 'd:a\u0000b', 42, null, 'd:' + 'x'.repeat(700)]) {
    ok(P.parsePageRef(bad) === null, `refused: ${JSON.stringify(bad).slice(0, 30)}`);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
