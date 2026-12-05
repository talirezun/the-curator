#!/usr/bin/env node
/**
 * test-constellation-layout.js — the map beside Ask (Constellation, 2026-12-05):
 * src/brain/constellation-layout.js (pure, seeded).
 *
 *   §1 Deterministic: the same pages, links and seed give byte-identical
 *      positions; another seed gives another picture; no Math.random is read.
 *   §2 Inside the unit cube centred on 0, rounded to 1e-4; empty and one-page
 *      graphs; linked pages sit closer than random pairs (it IS a layout).
 *   §3 A page's start point depends only on its own path: adding a page does
 *      not move where the others start.
 *   §4 placeNew: every page already on the map keeps its EXACT coordinates; a
 *      new page lands near its links; an unlinked new page lands on the shell;
 *      deterministic; changedFraction.
 *
 * Pure: no file system, no server.
 */
import { syntheticGraph } from './fixtures/constellation/brain.mjs';

const L = await import('../src/brain/constellation-layout.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const dist = (p, i, j) => Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 deterministic');
const g = syntheticGraph(600, { seed: 3 });
const a = L.computeLayout(g, { seed: 42 });
const realRandom = Math.random;
let randomReads = 0;
Math.random = () => { randomReads++; return realRandom(); };
const b = L.computeLayout(g, { seed: 42 });
Math.random = realRandom;
ok(JSON.stringify(a) === JSON.stringify(b), 'the same graph and seed give byte-identical positions');
ok(randomReads === 0, 'Math.random is never read', randomReads);
const c = L.computeLayout(g, { seed: 43 });
ok(JSON.stringify(a) !== JSON.stringify(c), 'another seed gives another picture (control)');
ok(JSON.stringify(L.computeLayout(g)) === JSON.stringify(L.computeLayout(g)), 'the default seed is fixed');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the unit cube, and a real layout');
ok(a.length === 3 * g.nodes.length, 'three numbers per page');
ok(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), 'every coordinate is finite and within [-1, 1]');
ok(Math.max(...a.map(Math.abs)) === 1, 'the largest |coordinate| is exactly 1 (scaled to the cube)');
ok(a.every((v) => Math.round(v * 1e4) / 1e4 === v), 'rounded to 1e-4');
for (let axis = 0; axis < 3; axis++) {
  let m = 0; for (let i = 0; i < g.nodes.length; i++) m += a[3 * i + axis];
  ok(Math.abs(m / g.nodes.length) < 1e-3, `centred on 0 along axis ${axis}`, m / g.nodes.length);
}
let linked = 0; for (const [i, j] of g.edges) linked += dist(a, i, j); linked /= g.edges.length;
let random = 0; const n = g.nodes.length;
for (let k = 0; k < 3000; k++) random += dist(a, (k * 7919) % n, (k * 104729 + 3) % n); random /= 3000;
ok(linked < 0.6 * random, 'linked pages sit much closer than random pairs', `linked ${linked.toFixed(3)} random ${random.toFixed(3)}`);
ok(JSON.stringify(L.computeLayout({ nodes: [], edges: [] })) === '[]', 'an empty domain has no positions');
ok(JSON.stringify(L.computeLayout({ nodes: [{ path: 'entities/x.md' }], edges: [] })) === '[0,0,0]', 'one page sits at the centre');
ok(L.normalizePositions([0, 0, 0, 0, 0, 0]).every((v) => v === 0 && !Object.is(v, -0)), 'coincident pages normalise to 0 (never NaN, never -0)');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 a start point belongs to its page');
const p1 = L.pointInBall('entities/koji.md', L.DEFAULT_SEED);
const p2 = L.pointInBall('entities/koji.md', L.DEFAULT_SEED);
ok(JSON.stringify(p1) === JSON.stringify(p2) && Math.hypot(...p1) <= 1, 'the start point is a function of the path and the seed, inside the ball');
ok(JSON.stringify(L.pointInBall('entities/miso.md', L.DEFAULT_SEED)) !== JSON.stringify(p1), 'another path, another point');
const s = L.pointOnSphere('entities/koji.md', 1);
ok(Math.abs(Math.hypot(...s) - 1) < 1e-12, 'pointOnSphere is on the unit sphere');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 placeNew keeps every page already on the map');
{
  const prevNodes = g.nodes.map((nd, i) => ({ path: nd.path, x: a[3 * i], y: a[3 * i + 1], z: a[3 * i + 2] }));
  // Next: the same 600 pages plus 30 new ones linked into the graph, plus 2 unlinked.
  const next = { nodes: g.nodes.map((nd) => ({ path: nd.path })), edges: g.edges.map((e) => e.slice()) };
  const anchors = [];
  for (let k = 0; k < 30; k++) {
    next.nodes.push({ path: `entities/new-${k}.md` });
    const idx = next.nodes.length - 1;
    const anchor = (k * 37) % 600;
    anchors.push([idx, anchor]);
    next.edges.push([anchor, idx]);
    if (k > 0) next.edges.push([idx - 1, idx]);
  }
  next.nodes.push({ path: 'entities/lonely-1.md' }, { path: 'entities/lonely-2.md' });
  const r = L.placeNew({ nodes: prevNodes }, next);
  const r2 = L.placeNew({ nodes: prevNodes }, next);
  ok(r.kept === 600 && r.placed === 32, 'kept 600, placed 32', `${r.kept} ${r.placed}`);
  let moved = 0;
  for (let i = 0; i < 600; i++) if (r.positions[3 * i] !== a[3 * i] || r.positions[3 * i + 1] !== a[3 * i + 1] || r.positions[3 * i + 2] !== a[3 * i + 2]) moved++;
  ok(moved === 0, 'every page already on the map keeps its exact coordinates', moved);
  ok(JSON.stringify(r.positions) === JSON.stringify(r2.positions), 'placeNew is deterministic');
  ok(r.positions.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), 'new pages stay inside the cube');
  // Each new page links its anchor AND the previous new page (a chain), so it
  // sits between them: near its links, never out at random.
  const dA = anchors.map(([idx, anchor]) => dist(r.positions, idx, anchor)).sort((x, y) => x - y);
  ok(dA[Math.floor(dA.length / 2)] < random * 0.4, 'a new page lands near the page it links to (median)', `median ${dA[15].toFixed(3)} random ${random.toFixed(3)}`);
  ok(dA[dA.length - 1] < random, 'and none lands farther than a random pair', dA[dA.length - 1]);
  const lonely = [630, 631].map((i) => Math.hypot(r.positions[3 * i], r.positions[3 * i + 1], r.positions[3 * i + 2]));
  ok(lonely.every((d) => d > 0.7 && d <= Math.sqrt(3)), 'an unlinked new page lands on the outer shell', lonely);
  // A removed page simply drops out; the rest keep their places.
  const fewer = { nodes: g.nodes.slice(1).map((nd) => ({ path: nd.path })), edges: [] };
  const r3 = L.placeNew({ nodes: prevNodes }, fewer);
  ok(r3.kept === 599 && r3.positions[0] === a[3] && r3.positions[2] === a[5], 'a removed page drops out; the rest keep their places');
  ok(Math.abs(L.changedFraction(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'e']) - 0.5) < 1e-12, 'changedFraction counts added + removed over the larger list');
  ok(L.changedFraction([], []) === 0 && L.changedFraction(['a'], ['a']) === 0, 'no change is 0');
  ok(L.FULL_RELAYOUT_FRACTION === 0.2, 'a full re-layout above 20% changed (CN-11)');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
