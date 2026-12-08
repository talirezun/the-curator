/**
 * shared/constellation/shape.js — WHAT AN ANSWER LIGHTS, AND WHERE THE CAMERA
 * LOOKS (CN-8, CN-16, CN-18, T8). PURE: indices and adjacency in, plain data
 * out; no DOM, no three.js.
 *
 *   answerShape   the links between quoted pages, plus one-step "via" pages
 *                 (a page that links two quoted pages that do not link each
 *                 other), and the quoted pages linked to none of the others
 *                 (drawn with a dashed ring, said in words in Sources).
 *   litLevels     how bright each page is: a QUOTED page is fully lit and
 *                 numbered even when very many pages link to it (the round-1
 *                 bug was a quoted hub drawn faintly); only a page that was
 *                 READ and not quoted, and is linked from very many pages,
 *                 gets the faint ring.
 *   cameraSet     the pages the camera frames: never a much-linked page
 *                 (hubs never steer the camera), never a far outlier.
 *   frameOf       the centre and radius of that set.
 */

/** Links between quoted pages + via pages + the unlinked quoted pages.
 *  quoted: [i] in Sources order; neighbours(i) → [j]; isHub(i) → bool. */
export const MAX_VIA = 3;
/** The degree at or below which a page is "specific" (fix round V, item 2):
 *  the p-th percentile of a list of link counts. A page above it is a hub of
 *  the brain (OpenAI, a business school) and never a "via" connector. */
export function degreePercentile(lengths, p = 0.9) {
  const v = (lengths || []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return Infinity;
  return v[Math.min(v.length - 1, Math.floor(v.length * p))];
}
export function answerShape({ quoted, neighbours, isHub, isPath = false, maxVia = MAX_VIA, viaMaxDegree = Infinity }) {
  const q = (quoted || []).filter((i) => Number.isInteger(i) && i >= 0);
  const set = new Set(q);
  const edges = []; const seen = new Set(); const via = [];
  const nb = new Map(q.map((i) => [i, new Set(neighbours(i) || [])]));
  const add = (a, b, w, order) => { const k = a < b ? a + ',' + b : b + ',' + a; if (seen.has(k)) return; seen.add(k); edges.push([a, b, w, order]); };
  if (isPath) {
    for (let k = 0; k + 1 < q.length; k++) add(q[k], q[k + 1], 1, k);
    return { edges, via: [], unlinked: [] };
  }
  const touched = new Set();
  q.forEach((a, ka) => {
    for (const b of nb.get(a)) if (set.has(b) && b !== a) { add(a, b, 1, Math.max(ka, q.indexOf(b))); touched.add(a); touched.add(b); }
  });
  // Round V (item 2): per unlinked pair the MOST SPECIFIC common neighbour (the
  // fewest links of its own), never a hub nor a page above the degree cap; then
  // the most specific few overall (MAX_VIA), so a hub never stands as "via"
  // while a specific link exists.
  const degs = new Map();
  const degOf = (j) => { if (!degs.has(j)) degs.set(j, (neighbours(j) || []).length); return degs.get(j); };
  const picks = [];
  for (let x = 0; x < q.length; x++) {
    for (let y = x + 1; y < q.length; y++) {
      const a = q[x]; const b = q[y];
      if (nb.get(a).has(b) || nb.get(b).has(a)) continue;
      let v = null;
      for (const j of nb.get(b)) {
        if (!nb.get(a).has(j) || set.has(j) || isHub(j) || degOf(j) > viaMaxDegree) continue;
        if (v === null || degOf(j) < degOf(v) || (degOf(j) === degOf(v) && j < v)) v = j;
      }
      if (v !== null) picks.push({ a, b, v, y });
    }
  }
  const uses = new Map(); for (const p of picks) uses.set(p.v, (uses.get(p.v) || 0) + 1);
  const keep = [...uses.keys()].sort((m, n) => degOf(m) - degOf(n) || uses.get(n) - uses.get(m) || m - n).slice(0, Math.max(0, maxVia));
  for (const v of keep) via.push(v);
  const ok = new Set(keep);
  for (const p of picks) {
    if (!ok.has(p.v)) continue;
    add(p.a, p.v, 0.6, p.y); add(p.v, p.b, 0.6, p.y); touched.add(p.a); touched.add(p.b);
  }
  const unlinked = q.length > 1 ? q.filter((i) => !touched.has(i)) : [];
  return { edges, via, unlinked };
}

/** Brightness per page and the faint rings. Returns { lit: Map<i, level>, rings: [i] }. */
export const LIT = Object.freeze({ quoted: 1, via: 0.55, read: 0.16, readMuchLinked: 0.06 });
export function litLevels({ read, quoted, via, isHub }) {
  const lit = new Map(); const rings = [];
  for (const i of read || []) {
    if (isHub(i)) { lit.set(i, LIT.readMuchLinked); rings.push(i); } else lit.set(i, LIT.read);
  }
  for (const i of via || []) lit.set(i, LIT.via);
  for (const i of quoted || []) { lit.set(i, LIT.quoted); const k = rings.indexOf(i); if (k >= 0) rings.splice(k, 1); }
  return { lit, rings };
}

/** The pages the camera frames: quoted (else read) pages that are not much-
 *  linked, without far outliers. pos(i) → [x, y, z]. Falls back to all of
 *  them when every page is much-linked (a frame must exist). */
export function cameraSet({ quoted, read, isHub, pos }) {
  const base = (quoted && quoted.length ? quoted : read || []).slice();
  let set = base.filter((i) => !isHub(i));
  if (!set.length) set = base;
  if (set.length < 4) return set;
  const pts = set.map(pos);
  const med = [0, 1, 2].map((k) => { const v = pts.map((p) => p[k]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const d = pts.map((p) => Math.hypot(p[0] - med[0], p[1] - med[1], p[2] - med[2]));
  const md = d.slice().sort((a, b) => a - b)[d.length >> 1] || 0;
  const keep = set.filter((_, k) => md === 0 || d[k] <= md * 2.5);
  return keep.length ? keep : set;
}

/** Centre and radius of a set of points. */
export function frameOf(points) {
  if (!points.length) return { c: [0, 0, 0], r: 1 };
  const mn = [Infinity, Infinity, Infinity]; const mx = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  const c = [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2);
  const r = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2;
  return { c, r };
}

/** THE TRACE'S TIMING (fix round 4, F9): each lit link is drawn in its turn,
 *  `step` seconds after the one before, then a second to finish — but the
 *  whole trace never takes more than TRACE_MAX_S however many pages an answer
 *  quotes (it was 0.18 s per link + 1 s: about 12 s at 60 quoted pages).
 *  orders = each link's turn (shape edges' 4th field). → { step, totalMs } */
export const TRACE_STEP_S = 0.18;
export const TRACE_TAIL_S = 1;
export const TRACE_MAX_S = 3;
export function traceTiming(orders) {
  let last = 0;
  for (const o of orders || []) if (Number.isFinite(o) && o > last) last = o;
  const room = TRACE_MAX_S - TRACE_TAIL_S;
  const step = last > 0 ? Math.min(TRACE_STEP_S, room / last) : TRACE_STEP_S;
  return { step, totalMs: Math.round((last * step + TRACE_TAIL_S) * 1000) };
}
