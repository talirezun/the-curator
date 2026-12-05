/**
 * src/brain/constellation-layout.js — the map beside Ask (Constellation,
 * 2026-12-05): a seeded, deterministic 3D force layout, and `placeNew` for the
 * pages an ingest adds.
 *
 * PURE: no file system, no clock, no Math.random. The same pages, links and
 * seed give the same numbers on every run (and, with the same JavaScript
 * engine, on every computer). Run off the UI path only — in the worker
 * (constellation-worker.js); a full layout of 10,000 pages takes seconds.
 *
 * The model is the spike's (d3-force-3d, measured), written out here without
 * the dependency: velocity Verlet with alpha cooling over a fixed number of
 * ticks; link springs whose rest length and strength depend on the smaller
 * end's degree (hubs pull weakly); Barnes–Hut many-body repulsion over an
 * octree (θ = 0.9, a maximum distance); a weak pull to the centre. Each page
 * starts at a point derived from a hash of its PATH, so adding a page does not
 * move where every other page starts.
 *
 * Output: positions in a unit cube centred on 0 (|x|,|y|,|z| ≤ 1), rounded to
 * 1e-4, as a plain array [x0, y0, z0, x1, …].
 */

export const DEFAULT_SEED = 0x5eed0001;
export const DEFAULT_TICKS = 220;
export const FULL_RELAYOUT_FRACTION = 0.2;

const CHARGE = -26;
const THETA2 = 0.81;
const DIST_MIN2 = 1;
const DIST_MAX2 = 260 * 260;
const CENTRE_STRENGTH = 0.035;
const VELOCITY_KEEP = 0.6;
const ALPHA_MIN = 0.001;

/** 32-bit FNV-1a of a string, mixed with a seed. */
export function hash32(str, seed = 0) {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // final avalanche (murmur3 fmix32)
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32: a small seeded generator in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A point in the unit ball, from a page's path and the seed (rejection sampling). */
export function pointInBall(path, seed) {
  const r = rng(hash32(path, seed));
  for (let k = 0; k < 64; k++) {
    const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
    if (x * x + y * y + z * z <= 1) return [x, y, z];
  }
  return [0, 0, 0];
}

/** A point on the unit sphere, from a path and the seed. */
export function pointOnSphere(path, seed) {
  const r = rng(hash32(path, seed ^ 0x9e3779b9));
  for (let k = 0; k < 64; k++) {
    const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
    const l2 = x * x + y * y + z * z;
    if (l2 > 1e-6 && l2 <= 1) { const l = Math.sqrt(l2); return [x / l, y / l, z / l]; }
  }
  return [1, 0, 0];
}

const round4 = (v) => Math.round(v * 1e4) / 1e4 + 0;   // + 0 turns -0 into 0

/** Centre on the mean and scale so the largest |coordinate| is 1; rounded. */
export function normalizePositions(pos) {
  const n = pos.length / 3;
  const out = new Array(pos.length).fill(0);
  if (!n) return out;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += pos[3 * i]; cy += pos[3 * i + 1]; cz += pos[3 * i + 2]; }
  cx /= n; cy /= n; cz /= n;
  let m = 0;
  for (let i = 0; i < n; i++) {
    m = Math.max(m, Math.abs(pos[3 * i] - cx), Math.abs(pos[3 * i + 1] - cy), Math.abs(pos[3 * i + 2] - cz));
  }
  if (!(m > 0)) return out;
  for (let i = 0; i < n; i++) {
    out[3 * i] = round4((pos[3 * i] - cx) / m);
    out[3 * i + 1] = round4((pos[3 * i + 1] - cy) / m);
    out[3 * i + 2] = round4((pos[3 * i + 2] - cz) / m);
  }
  return out;
}

// ── Barnes–Hut octree ──────────────────────────────────────────────────────
// Flat arrays; a cell holds either up to one body (leaf) or eight children.
function buildOctree(x, y, z, n) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i] < minX) minX = x[i]; if (x[i] > maxX) maxX = x[i];
    if (y[i] < minY) minY = y[i]; if (y[i] > maxY) maxY = y[i];
    if (z[i] < minZ) minZ = z[i]; if (z[i] > maxZ) maxZ = z[i];
  }
  const size = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-6) * 1.0001;
  const cap = Math.max(16, n * 4);
  const t = {
    ox: new Float64Array(cap), oy: new Float64Array(cap), oz: new Float64Array(cap), sz: new Float64Array(cap),
    mass: new Float64Array(cap), mx: new Float64Array(cap), my: new Float64Array(cap), mz: new Float64Array(cap),
    child: new Int32Array(cap * 8).fill(-1), body: new Int32Array(cap).fill(-1), next: new Int32Array(n).fill(-1),
    count: 1, cap,
  };
  t.ox[0] = minX; t.oy[0] = minY; t.oz[0] = minZ; t.sz[0] = size;
  const grow = () => {
    const ncap = t.cap * 2;
    for (const k of ['ox', 'oy', 'oz', 'sz', 'mass', 'mx', 'my', 'mz']) { const a = new Float64Array(ncap); a.set(t[k]); t[k] = a; }
    const c = new Int32Array(ncap * 8).fill(-1); c.set(t.child); t.child = c;
    const b = new Int32Array(ncap).fill(-1); b.set(t.body); t.body = b;
    t.cap = ncap;
  };
  const newCell = (ox, oy, oz, s) => {
    if (t.count >= t.cap) grow();
    const c = t.count++;
    t.ox[c] = ox; t.oy[c] = oy; t.oz[c] = oz; t.sz[c] = s; t.body[c] = -1;
    return c;
  };
  const octant = (c, i) => {
    const h = t.sz[c] / 2;
    return (x[i] >= t.ox[c] + h ? 1 : 0) | (y[i] >= t.oy[c] + h ? 2 : 0) | (z[i] >= t.oz[c] + h ? 4 : 0);
  };
  const childCell = (c, o) => {
    let k = t.child[c * 8 + o];
    if (k === -1) {
      const h = t.sz[c] / 2;
      k = newCell(t.ox[c] + (o & 1 ? h : 0), t.oy[c] + (o & 2 ? h : 0), t.oz[c] + (o & 4 ? h : 0), h);
      t.child[c * 8 + o] = k;
    }
    return k;
  };
  const isLeaf = (c) => { for (let o = 0; o < 8; o++) if (t.child[c * 8 + o] !== -1) return false; return true; };
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let depth = 0; ; depth++) {
      if (isLeaf(c)) {
        const b = t.body[c];
        if (b === -1) { t.body[c] = i; break; }
        // Coincident (or nearly): chain them in this leaf.
        if (depth > 40 || (x[b] === x[i] && y[b] === y[i] && z[b] === z[i])) {
          t.next[i] = t.next[b]; t.next[b] = i; break;
        }
        // Split: push the resident body (and its chain) down one level.
        t.body[c] = -1;
        let r = b;
        while (r !== -1) {
          const nr = t.next[r]; t.next[r] = -1;
          const k = childCell(c, octant(c, r));
          if (t.body[k] === -1) t.body[k] = r; else { t.next[r] = t.next[t.body[k]]; t.next[t.body[k]] = r; }
          r = nr;
        }
      }
      c = childCell(c, octant(c, i));
    }
  }
  // Masses, bottom-up (cells are created after their parents, so reverse order works).
  for (let c = t.count - 1; c >= 0; c--) {
    let m = 0, sx = 0, sy = 0, sz = 0;
    for (let b = t.body[c]; b !== -1; b = t.next[b]) { m += 1; sx += x[b]; sy += y[b]; sz += z[b]; }
    for (let o = 0; o < 8; o++) {
      const k = t.child[c * 8 + o];
      if (k === -1 || t.mass[k] === 0) continue;
      m += t.mass[k]; sx += t.mx[k] * t.mass[k]; sy += t.my[k] * t.mass[k]; sz += t.mz[k] * t.mass[k];
    }
    t.mass[c] = m;
    if (m > 0) { t.mx[c] = sx / m; t.my[c] = sy / m; t.mz[c] = sz / m; }
  }
  return t;
}

function applyCharge(t, x, y, z, vx, vy, vz, n, alpha, jiggle) {
  const stack = new Int32Array(Math.max(64, t.count));
  for (let i = 0; i < n; i++) {
    let sp = 0;
    stack[sp++] = 0;
    while (sp > 0) {
      const c = stack[--sp];
      if (t.mass[c] === 0) continue;
      let dx = t.mx[c] - x[i], dy = t.my[c] - y[i], dz = t.mz[c] - z[i];
      let l = dx * dx + dy * dy + dz * dz;
      const s = t.sz[c];
      const leaf = t.body[c] !== -1 || (t.child[c * 8] === -1 && t.child[c * 8 + 1] === -1 && t.child[c * 8 + 2] === -1
        && t.child[c * 8 + 3] === -1 && t.child[c * 8 + 4] === -1 && t.child[c * 8 + 5] === -1
        && t.child[c * 8 + 6] === -1 && t.child[c * 8 + 7] === -1);
      if (!leaf && (s * s) / THETA2 < l) {
        if (l < DIST_MAX2) {
          if (l < DIST_MIN2) l = Math.sqrt(DIST_MIN2 * l);
          const w = CHARGE * t.mass[c] * alpha / l;
          vx[i] += dx * w; vy[i] += dy * w; vz[i] += dz * w;
        }
        continue;
      }
      if (!leaf) {
        for (let o = 7; o >= 0; o--) { const k = t.child[c * 8 + o]; if (k !== -1) stack[sp++] = k; }
        continue;
      }
      for (let b = t.body[c]; b !== -1; b = t.next[b]) {
        if (b === i) continue;
        dx = x[b] - x[i]; dy = y[b] - y[i]; dz = z[b] - z[i];
        l = dx * dx + dy * dy + dz * dz;
        if (l >= DIST_MAX2) continue;
        if (dx === 0 && dy === 0 && dz === 0) { dx = jiggle(); dy = jiggle(); dz = jiggle(); l = dx * dx + dy * dy + dz * dz; }
        if (l < DIST_MIN2) l = Math.sqrt(DIST_MIN2 * l);
        const w = CHARGE * alpha / l;
        vx[i] += dx * w; vy[i] += dy * w; vz[i] += dz * w;
      }
    }
  }
}

/**
 * A full layout. graph: { nodes: [{path}], edges: [[i, j]] }.
 * opts: { seed, ticks }. Returns normalized positions (array, length 3n).
 */
export function computeLayout(graph, opts = {}) {
  const seed = Number.isInteger(opts.seed) ? opts.seed : DEFAULT_SEED;
  const ticks = Number.isInteger(opts.ticks) && opts.ticks > 0 ? opts.ticks : DEFAULT_TICKS;
  const nodes = graph.nodes || [];
  const n = nodes.length;
  if (n === 0) return [];
  const edges = (graph.edges || []).filter(([a, b]) => a !== b && a >= 0 && b >= 0 && a < n && b < n);
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
  const vx = new Float64Array(n), vy = new Float64Array(n), vz = new Float64Array(n);
  const R0 = 10 * Math.cbrt(n) + 10;
  for (let i = 0; i < n; i++) {
    const p = pointInBall(nodes[i].path, seed);
    x[i] = p[0] * R0; y[i] = p[1] * R0; z[i] = p[2] * R0;
  }
  const count = new Int32Array(n);
  for (const [a, b] of edges) { count[a]++; count[b]++; }
  const m = edges.length;
  const ls = new Int32Array(m), lt = new Int32Array(m);
  const dist = new Float64Array(m), str = new Float64Array(m), bias = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    const [a, b] = edges[k];
    ls[k] = a; lt[k] = b;
    const minDeg = Math.min(count[a], count[b]) || 1;
    dist[k] = 14 + Math.sqrt(minDeg) * 3;
    str[k] = 0.7 / minDeg;
    bias[k] = count[a] / (count[a] + count[b]);
  }
  const jr = rng(seed ^ 0x2545f491);
  const jiggle = () => (jr() - 0.5) * 1e-6;
  let alpha = 1;
  const decay = 1 - Math.pow(ALPHA_MIN, 1 / ticks);
  for (let tick = 0; tick < ticks; tick++) {
    alpha += (0 - alpha) * decay;
    // links
    for (let k = 0; k < m; k++) {
      const s = ls[k], t = lt[k];
      let dx = x[t] + vx[t] - x[s] - vx[s];
      let dy = y[t] + vy[t] - y[s] - vy[s];
      let dz = z[t] + vz[t] - z[s] - vz[s];
      if (dx === 0) dx = jiggle(); if (dy === 0) dy = jiggle(); if (dz === 0) dz = jiggle();
      let l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      l = (l - dist[k]) / l * alpha * str[k];
      dx *= l; dy *= l; dz *= l;
      const b = bias[k];
      vx[t] -= dx * b; vy[t] -= dy * b; vz[t] -= dz * b;
      vx[s] += dx * (1 - b); vy[s] += dy * (1 - b); vz[s] += dz * (1 - b);
    }
    // many-body
    const tree = buildOctree(x, y, z, n);
    applyCharge(tree, x, y, z, vx, vy, vz, n, alpha, jiggle);
    // centre
    for (let i = 0; i < n; i++) {
      vx[i] -= x[i] * CENTRE_STRENGTH * alpha;
      vy[i] -= y[i] * CENTRE_STRENGTH * alpha;
      vz[i] -= z[i] * CENTRE_STRENGTH * alpha;
    }
    for (let i = 0; i < n; i++) {
      vx[i] *= VELOCITY_KEEP; vy[i] *= VELOCITY_KEEP; vz[i] *= VELOCITY_KEEP;
      x[i] += vx[i]; y[i] += vy[i]; z[i] += vz[i];
    }
    if (typeof opts.onTick === 'function') opts.onTick(tick + 1, ticks);
  }
  const pos = new Array(3 * n);
  for (let i = 0; i < n; i++) { pos[3 * i] = x[i]; pos[3 * i + 1] = y[i]; pos[3 * i + 2] = z[i]; }
  return normalizePositions(pos);
}

/**
 * How much of the page list changed: (added + removed) / max(old, new).
 * Above FULL_RELAYOUT_FRACTION a full layout runs instead of placeNew.
 */
export function changedFraction(prevPaths, nextPaths) {
  const a = new Set(prevPaths), b = new Set(nextPaths);
  let added = 0, removed = 0;
  for (const p of b) if (!a.has(p)) added++;
  for (const p of a) if (!b.has(p)) removed++;
  const d = Math.max(a.size, b.size);
  return d === 0 ? 0 : (added + removed) / d;
}

const clamp1 = (v) => Math.max(-1, Math.min(1, v));

/**
 * Place the pages an ingest added without moving any page already on the map.
 * prev: { nodes: [{path, x, y, z}] } (a cached layout, normalized)
 * next: { nodes: [{path}], edges: [[i, j]] }
 * Returns { positions (3n, normalized space, rounded), kept, placed }.
 * A kept page keeps its exact coordinates. A new page starts at the mean of its
 * already-placed neighbours plus a small seeded offset (in rounds, so a chain of
 * new pages follows its anchor); a page with no placed neighbour starts on a
 * shell near the edge. Then a short local relax moves ONLY the new pages:
 * toward their neighbours at the typical link length, away from new pages
 * closer than that.
 */
export function placeNew(prev, next, opts = {}) {
  const seed = Number.isInteger(opts.seed) ? opts.seed : DEFAULT_SEED;
  const iterations = Number.isInteger(opts.iterations) ? opts.iterations : 30;
  const nodes = next.nodes || [];
  const n = nodes.length;
  const old = new Map();
  for (const p of (prev && prev.nodes) || []) {
    if (p && typeof p.path === 'string' && [p.x, p.y, p.z].every(Number.isFinite)) old.set(p.path, [p.x, p.y, p.z]);
  }
  const pos = new Float64Array(3 * n);
  const placed = new Uint8Array(n);
  const isNew = new Uint8Array(n);
  const adj = Array.from({ length: n }, () => []);
  for (const [a, b] of next.edges || []) {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) continue;
    adj[a].push(b); adj[b].push(a);
  }
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const o = old.get(nodes[i].path);
    if (o) { pos[3 * i] = o[0]; pos[3 * i + 1] = o[1]; pos[3 * i + 2] = o[2]; placed[i] = 1; kept++; }
    else isNew[i] = 1;
  }
  // Typical link length among kept pages (median), the scale of every offset.
  const lens = [];
  for (const [a, b] of next.edges || []) {
    if (a < n && b < n && placed[a] && placed[b] && a !== b) {
      const dx = pos[3 * a] - pos[3 * b], dy = pos[3 * a + 1] - pos[3 * b + 1], dz = pos[3 * a + 2] - pos[3 * b + 2];
      lens.push(Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
  }
  lens.sort((p, q) => p - q);
  const d0 = Math.min(0.2, Math.max(0.01, lens.length ? lens[Math.floor(lens.length / 2)] : 0.05));
  // Rounds: place every new page that has a placed neighbour.
  for (let progress = true; progress;) {
    progress = false;
    const batch = [];
    for (let i = 0; i < n; i++) {
      if (placed[i]) continue;
      let cx = 0, cy = 0, cz = 0, k = 0;
      for (const j of adj[i]) if (placed[j]) { cx += pos[3 * j]; cy += pos[3 * j + 1]; cz += pos[3 * j + 2]; k++; }
      if (k) batch.push([i, cx / k, cy / k, cz / k]);
    }
    for (const [i, cx, cy, cz] of batch) {
      const u = pointInBall(nodes[i].path, seed);
      pos[3 * i] = cx + u[0] * d0; pos[3 * i + 1] = cy + u[1] * d0; pos[3 * i + 2] = cz + u[2] * d0;
      placed[i] = 1; progress = true;
    }
  }
  for (let i = 0; i < n; i++) {
    if (placed[i]) continue;
    const s = pointOnSphere(nodes[i].path, seed);
    const r = 0.85 + 0.1 * pointInBall(nodes[i].path, seed ^ 7)[0];
    pos[3 * i] = s[0] * r; pos[3 * i + 1] = s[1] * r; pos[3 * i + 2] = s[2] * r;
    placed[i] = 1;
  }
  // Local relax: new pages only.
  const fresh = [];
  for (let i = 0; i < n; i++) if (isNew[i]) fresh.push(i);
  for (let it = 0; it < iterations && fresh.length; it++) {
    const step = 0.5 * (1 - it / iterations);
    const delta = new Float64Array(3 * n);
    for (const i of fresh) {
      for (const j of adj[i]) {
        const dx = pos[3 * j] - pos[3 * i], dy = pos[3 * j + 1] - pos[3 * i + 1], dz = pos[3 * j + 2] - pos[3 * i + 2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const f = (l - d0) / l / Math.max(1, adj[i].length);
        delta[3 * i] += dx * f; delta[3 * i + 1] += dy * f; delta[3 * i + 2] += dz * f;
      }
    }
    for (let a = 0; a < fresh.length; a++) {
      for (let b = a + 1; b < fresh.length; b++) {
        const i = fresh[a], j = fresh[b];
        let dx = pos[3 * i] - pos[3 * j], dy = pos[3 * i + 1] - pos[3 * j + 1], dz = pos[3 * i + 2] - pos[3 * j + 2];
        let l = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (l >= d0) continue;
        if (l < 1e-9) { const u = pointOnSphere(nodes[i].path + '|' + nodes[j].path, seed); dx = u[0]; dy = u[1]; dz = u[2]; l = 1; }
        const f = (d0 - l) / l * 0.5;
        delta[3 * i] += dx * f; delta[3 * i + 1] += dy * f; delta[3 * i + 2] += dz * f;
        delta[3 * j] -= dx * f; delta[3 * j + 1] -= dy * f; delta[3 * j + 2] -= dz * f;
      }
    }
    for (const i of fresh) {
      pos[3 * i] = clamp1(pos[3 * i] + delta[3 * i] * step);
      pos[3 * i + 1] = clamp1(pos[3 * i + 1] + delta[3 * i + 1] * step);
      pos[3 * i + 2] = clamp1(pos[3 * i + 2] + delta[3 * i + 2] * step);
    }
  }
  const out = new Array(3 * n);
  for (let i = 0; i < 3 * n; i++) out[i] = isNew[Math.floor(i / 3)] ? round4(clamp1(pos[i])) : pos[i];
  return { positions: out, kept, placed: n - kept };
}
