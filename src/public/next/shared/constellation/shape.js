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
/** A via's relevance floor: at least this many of its links land among the two pages' other neighbours (fix round R4). */
export const VIA_MIN_OVERLAP = 3;
/** At most this many shared hubs stand as "via" in one answer, one per pair, only for a page that would stand alone (R4). */
export const MAX_HUB_VIA = 2;
/** A hub stands as via only when at least this share of its links land in the two pages' worlds (R4; the author's own page measured 0.037). */
export const HUB_VIA_MIN_SHARE = 0.05;
/** The brain's CENTRE (fix round R4): a page linked by more than this share of its domain's source pages. */
export const CENTRE_SHARE = 0.5;
/**
 * The pages linked by more than CENTRE_SHARE of their domain's SOURCE
 * (summary) pages — measured on a 3,500-page brain: the author's own page
 * (88 % of the sources) and a maker of the models (52 %), never a product the
 * person writes about (34 %). Such a page would join ANY two quoted pages, so
 * it is never a via. A domain with fewer than 4 sources has no centre. A page
 * with the same title as a centre page in its domain (a second page for the
 * author, measured) is the centre too.
 * count = pages; kindOf(i) → 'summary' | …; neighbours(i) → [j]; domOf(i) → a domain key; titleOf(i) → its title.
 */
export function centrePages({ count, kindOf, neighbours, domOf = () => 0, titleOf = null, share = CENTRE_SHARE }) {
  const sources = new Map();
  const isSource = (i) => kindOf(i) === 'summary';
  for (let i = 0; i < count; i++) if (isSource(i)) sources.set(domOf(i), (sources.get(domOf(i)) || 0) + 1);
  const out = new Set();
  for (let i = 0; i < count; i++) {
    const total = sources.get(domOf(i)) || 0;
    if (total < 4) continue;
    let n = 0; for (const j of new Set(neighbours(i) || [])) if (isSource(j)) n++;
    if (n > total * share) out.add(i);
  }
  if (typeof titleOf === 'function' && out.size) {
    const key = (i) => domOf(i) + '\u0000' + String(titleOf(i) || '').trim().toLowerCase();
    const names = new Set([...out].map(key).filter((k) => !k.endsWith('\u0000')));
    for (let i = 0; i < count; i++) if (!out.has(i) && names.has(key(i))) out.add(i);
  }
  return out;
}
export function answerShape({ quoted, neighbours, isHub, isPath = false, maxVia = MAX_VIA, viaMaxDegree = Infinity, maxHubVia = MAX_HUB_VIA, isCentre = () => false }) {
  const q = (quoted || []).filter((i) => Number.isInteger(i) && i >= 0);
  const set = new Set(q);
  const edges = []; const seen = new Set(); const via = [];
  const nb = new Map(q.map((i) => [i, new Set(neighbours(i) || [])]));
  const add = (a, b, w, order) => { const k = a < b ? a + ',' + b : b + ',' + a; if (seen.has(k)) return; seen.add(k); edges.push([a, b, w, order]); };
  if (isPath) {
    for (let k = 0; k + 1 < q.length; k++) add(q[k], q[k + 1], 1, k);
    return { edges, via: [], unlinked: [], hubVia: [] };
  }
  const touched = new Set();
  q.forEach((a, ka) => {
    for (const b of nb.get(a)) if (set.has(b) && b !== a) { add(a, b, 1, Math.max(ka, q.indexOf(b))); touched.add(a); touched.add(b); }
  });
  // WHICH PAGE STANDS AS "VIA" (round V item 2, fix round R4). Measured on a
  // 3,500-page brain (run 4): with every page above the p90 degree cap barred,
  // five articles that share AgentLink / The Curator were drawn as isolated
  // dots, and the vias that remained were often incidental ("via Touch Id",
  // "via Speed": a page linked by the two quoted pages and by little else of
  // their worlds). A via is now ranked by its RELEVANCE TO BOTH pages: `ov` =
  // how many of its own links land among the two pages' other neighbours.
  //   1. SPECIFIC and relevant (not a hub, degree ≤ the cap, ov ≥ VIA_MIN_OVERLAP),
  //      best ov / log2(2 + degree) — at most MAX_VIA in all;
  //   2. a quoted page still ALONE: its pair's most relevant SHARED HUB (a hub or
  //      a page above the cap) — share = ov / degree ≥ HUB_VIA_MIN_SHARE, and,
  //      with three or more quoted pages, never one that links every quoted
  //      page — at most
  //      MAX_HUB_VIA, one per pair;
  //   never the brain's CENTRE (centrePages: the author's own page) at any step;
  //   3. a page still alone: an incidental specific page (ov below the floor),
  //      the most relevant, then the fewest links (the round-V rule), within MAX_VIA.
  const degs = new Map();
  const degOf = (j) => { if (!degs.has(j)) degs.set(j, (neighbours(j) || []).length); return degs.get(j); };
  const nbOf = new Map();
  const setOf = (j) => { if (!nbOf.has(j)) nbOf.set(j, new Set(neighbours(j) || [])); return nbOf.get(j); };
  const pairs = [];
  for (let x = 0; x < q.length; x++) {
    for (let y = x + 1; y < q.length; y++) {
      const a = q[x]; const b = q[y];
      if (nb.get(a).has(b) || nb.get(b).has(a)) continue;
      const common = [...nb.get(b)].filter((j) => nb.get(a).has(j) && !set.has(j) && j !== a && j !== b && !isCentre(j));
      if (!common.length) continue;
      const world = new Set([...nb.get(a), ...nb.get(b)]);
      const cands = common.map((j) => {
        let ov = 0; for (const k of setOf(j)) if (k !== a && k !== b && world.has(k)) ov++;
        const d = Math.max(1, degOf(j));
        const specific = !isHub(j) && degOf(j) <= viaMaxDegree;
        const coversAll = q.length >= 3 && q.every((i) => setOf(j).has(i) || nb.get(i).has(j));
        return { j, ov, d, specific, coversAll, r: ov / Math.log2(2 + d), share: ov / d };
      });
      pairs.push({ a, b, y, cands });
    }
  }
  const byR = (m, n) => n.r - m.r || m.d - n.d || m.j - n.j;
  const viaSet = new Set();
  const connect = (p, v) => { add(p.a, v, 0.6, p.y); add(v, p.b, 0.6, p.y); touched.add(p.a); touched.add(p.b); };
  // keep the best `room` connectors among the pairs' picks (rank by the best relevance, then how many pairs use it)
  const keepBest = (picks, room) => {
    const best = new Map(); const uses = new Map();
    for (const p of picks) { uses.set(p.c.j, (uses.get(p.c.j) || 0) + 1); const e = best.get(p.c.j); if (!e || byR(p.c, e) < 0) best.set(p.c.j, p.c); }
    return [...best.values()].sort((m, n) => byR(m, n) || uses.get(n.j) - uses.get(m.j)).slice(0, Math.max(0, room)).map((c) => c.j);
  };
  // 1. specific and relevant
  const p1 = pairs.map((p) => ({ p, c: p.cands.filter((c) => c.specific && c.ov >= VIA_MIN_OVERLAP).sort(byR)[0] })).filter((x) => x.c);
  for (const v of keepBest(p1, maxVia)) { via.push(v); viaSet.add(v); }
  for (const x of p1) if (viaSet.has(x.c.j)) connect(x.p, x.c.j);
  // 2. a page still alone: the pair's most relevant shared hub
  const alone = (p) => !touched.has(p.a) || !touched.has(p.b);
  const byShare = (m, n) => n.share - m.share || m.d - n.d || m.j - n.j;
  const p2 = pairs.filter(alone).map((p) => ({ p, c: p.cands.filter((c) => !c.specific && !c.coversAll && c.ov > 0 && c.share >= HUB_VIA_MIN_SHARE).sort(byShare)[0] })).filter((x) => x.c);
  const hubBest = new Map(); const hubUses = new Map();
  for (const x of p2) { hubUses.set(x.c.j, (hubUses.get(x.c.j) || 0) + 1); const e = hubBest.get(x.c.j); if (!e || byShare(x.c, e) < 0) hubBest.set(x.c.j, x.c); }
  const hubs = [...hubBest.values()].sort((m, n) => hubUses.get(n.j) - hubUses.get(m.j) || byShare(m, n)).slice(0, Math.max(0, maxHubVia)).map((c) => c.j);
  const hubVia = [];
  for (const h of hubs) {
    let used = false;
    for (const x of p2) if (x.c.j === h && alone(x.p)) { connect(x.p, h); used = true; }
    if (used) { hubVia.push(h); via.push(h); viaSet.add(h); }
  }
  // 3. a page still alone: an incidental specific page (the round-V rule: the fewest links), within MAX_VIA
  const p3 = pairs.filter(alone).map((p) => ({ p, c: p.cands.filter((c) => c.specific && !viaSet.has(c.j)).sort(byR)[0] })).filter((x) => x.c);
  const room3 = maxVia - via.filter((v) => !hubVia.includes(v)).length;
  for (const v of keepBest(p3, room3)) { via.push(v); viaSet.add(v); for (const x of p3) if (x.c.j === v && alone(x.p)) connect(x.p, v); }
  const unlinked = q.length > 1 ? q.filter((i) => !touched.has(i)) : [];
  return { edges, via, unlinked, hubVia };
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
