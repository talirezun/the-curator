/**
 * shared/constellation/navigate.js — MOVING AROUND THE MAP (CN-23, owner
 * 2026-12-06: "the whole point is the navigation … zoom in to specific
 * nodes … get the data which node represents what"). PURE: plain numbers
 * and arrays in, plain numbers and arrays out; no DOM, no three.js, no import.
 *
 * The stage (stage.js) owns the camera and the pointer; every rule it moves
 * by is here, so scripts/test-constellation-navigate.js proves the rules on
 * plain numbers and the browser suite (e2e-constellation-navigate.mjs) proves
 * the stage follows them:
 *
 *   · zoomAbout — zoom TOWARD THE CURSOR: the camera and its target are scaled
 *     about the point under the cursor, so that point stays on the same pixel
 *     (exact for a perspective camera: the direction from the camera to the
 *     point and the view direction are both unchanged);
 *   · wheelAmount / dampStep — a wheel tick becomes a log-zoom amount that is
 *     spent over a few frames (damping), all at once under reduced motion;
 *   · labelAllowance / semanticCandidates — SEMANTIC ZOOM: zoomed out only the
 *     domain names; as a domain's cloud grows on screen its most linked pages
 *     get titles first; close up every visible page may carry one (the label
 *     pass in labels.js decides which fit without overlapping);
 *   · neighbourhood — one page and the pages one link away (the reader's link
 *     rule: the layout's edges, both directions);
 *   · nextInDirection — the arrow keys walk between the named dots on screen;
 *   · whereAmI / breadcrumb — "Whole brain › Domain › Page";
 *   · placeCard — the hover and selection card beside its dot, on a leader,
 *     never over the cursor's way to the dot, a number or a panel;
 *   · firstLine — a page's first line of text, for the card.
 *
 * CN-24 plugs in here: a selection is a SET (`neighbourhood` is the one-page
 * case), and nothing in this file knows about answers or their numbering.
 */

/** The navigation's numbers (the e2e reads them too). */
export const NAV = Object.freeze({
  /** log-zoom per wheel pixel (deltaMode 0); a trackpad pinch (ctrlKey) is finer-grained, so stronger */
  wheelPerPx: 0.0018,
  pinchPerPx: 0.012,
  /** the damping's time constant (ms): ~90% of a wheel tick is spent in 2.3 τ */
  tauMs: 75,
  /** closest the camera comes to the point it looks at, and farthest (× WORLD) */
  minDist: 4,
  maxDistWorld: 7,
  /** a dot is "under the cursor" within this many pixels */
  pickPx: 10,
  /** a press that moved more than this is a drag, not a click */
  clickPx: 5,
  /** a domain's cloud radius on screen (px) where page titles start, and where every page may carry one */
  titlesFromPx: 260,
  everyTitlePx: 1100,
  /** a domain name gives way to its pages' titles beyond this cloud radius on screen */
  nameUntilPx: 1400,
  /** at most one title per this many square pixels of the stage, within [min, max] */
  pxPerTitle: 9500,
  titlesMin: 12,
  titlesMax: 70,
  /** the longest title on a box before "…" (the card says it whole) */
  titleChars: 36,
});

/** Scale the camera (pos) and what it looks at (target) about `anchor` by s
 *  (s < 1 zooms in). Arrays [x, y, z]. The anchor's pixel does not move. */
export function zoomAbout(pos, target, anchor, s) {
  const k = +s;
  const f = (a, p) => [p[0] + (a[0] - p[0]) * k, p[1] + (a[1] - p[1]) * k, p[2] + (a[2] - p[2]) * k];
  return { pos: f(pos, anchor), target: f(target, anchor) };
}

/** The log-zoom amount of one wheel event: > 0 zooms OUT (deltaY > 0, the
 *  wheel pulled toward you), < 0 zooms in. deltaMode 1 = lines, 2 = pages. */
export function wheelAmount(deltaY, deltaMode, ctrlKey) {
  const dy = +deltaY || 0;
  const px = deltaMode === 1 ? dy * 16 : deltaMode === 2 ? dy * 400 : dy;
  const per = ctrlKey ? NAV.pinchPerPx : NAV.wheelPerPx;
  // one wild event never jumps more than ×2.5 at once
  return Math.max(-0.9, Math.min(0.9, px * per));
}

/** How much of the remaining zoom to spend in a frame of dt ms (0…1):
 *  exponential damping with time constant tau; reduced motion spends all. */
export function dampStep(dt, tau, reduced) {
  if (reduced) return 1;
  const d = Math.max(1, Math.min(64, +dt || 16));
  return 1 - Math.exp(-d / Math.max(1, +tau || NAV.tauMs));
}

/** Clamp a zoom factor s so the camera's distance to its target stays in [lo, hi]. */
export function clampZoom(dist, s, lo, hi) {
  const d = Math.max(1e-6, +dist);
  return Math.min(Math.max(s, lo / d), hi / d);
}

/** Pixels per world unit at `depth` in front of a perspective camera. */
export function pxPerUnit(depth, fovDeg, heightPx) {
  return heightPx / (2 * Math.max(1e-6, depth) * Math.tan(((+fovDeg || 55) * Math.PI) / 360));
}

/** SEMANTIC ZOOM: the share of a domain's pages (0…1, by how linked-to they
 *  are) that may carry a title when that domain's cloud has `pxRadius` pixels
 *  of radius on screen. 0 when zoomed out (domain names only), growing as you
 *  come closer, 1 close up (every visible page). */
export function labelAllowance(pxRadius) {
  const r = +pxRadius || 0;
  if (r < NAV.titlesFromPx) return 0;
  if (r >= NAV.everyTitlePx) return 1;
  const x = (r - NAV.titlesFromPx) / (NAV.everyTitlePx - NAV.titlesFromPx);
  return Math.max(0.002, x * x);
}

/**
 * A SMALL BRAIN (v4.19.0, owner finding F22: 16 pages in full screen drew as
 * dots no larger than the background stars, the links as good as invisible).
 * A page's size, a link's light and the share of titles were tuned on brains
 * of hundreds of pages, where the SUM of many dots and links is the picture;
 * with few pages there is no sum. This is the opposite of the dense overview's
 * gain (stage.js DENSITY): fewer pages on the map, each one drawn larger.
 *   fewGain(n)  = √(pages / n), never under 1: the discs together cover the
 *                 share of the stage they cover at `pages` pages (a disc's area
 *                 grows with the square of its width). 1 from `pages` up, so a
 *                 brain of that size or more draws exactly as before;
 *                 continuous everywhere, no threshold a person could see.
 *   fewShare(n) = 1 − n / pages, never under 0: how far the opening view pulls
 *                 back to hold every page, and how much of the free room goes
 *                 to names.
 * n = the pages on the whole map, not one domain's: a small domain beside
 * large ones is drawn as it was.
 */
export const FEW = Object.freeze({
  pages: 500,
  /** the widest a resting page is drawn, px (the size it always stopped at, zoomed in) */
  capPx: 16,
  /** an answer's page is at least this much wider than its resting neighbours */
  lit: 0.6,
  /** the alpha a link is lifted to at most: at rest, and with Links = All */
  linkRest: 0.55,
  linkAll: 0.8,
  /** stage area a name needs to read calmly, px² (twice the title budget's) */
  pxPerName: 19000,
});
export function fewGain(n) { const k = +n || 0; return k > 0 ? Math.max(1, Math.sqrt(FEW.pages / k)) : 1; }
export function fewShare(n) { const k = +n || 0; return k > 0 ? Math.max(0, 1 - k / FEW.pages) : 0; }
/** How much brighter a link drawn at `alpha` is in a small brain: the gain,
 *  but never past `to` (past it the web outshines its pages). */
export function fewLift(gain, alpha, to) { return Math.max(1, Math.min(gain, to / alpha)); }
/** The width of a page on the canvas, px — the size rule the stage's shader
 *  computes (the same lines): px = its own resting size at this zoom, gain =
 *  fewGain, floor = the stage's smallest dot, ratio = canvas px per CSS px,
 *  lit = 0 at rest … 1 an answer's page, was = the size before this rule. At
 *  gain 1 the answer is `was` for every input. */
export function fewDotPx({ px, gain, floor, ratio = 1, lit = 0, was }) {
  const r = Math.max(1, Math.min(ratio, gain));   // a sharp screen: the same width in CSS px, reached as the gain grows
  const cap = FEW.capPx * r;
  return Math.max(was, Math.min(px * gain, cap) * (1 + FEW.lit * lit), Math.min(floor * gain * r, cap));
}
/** The share of a domain's pages that may carry a name because there is ROOM:
 *  its cloud on screen (pxRadius) over the area its names need, × fewShare. */
export function roomAllowance(pxRadius, count, total) {
  const r = Math.max(0, +pxRadius || 0); const c = Math.max(1, +count || 1);
  return fewShare(total) * Math.min(1, (Math.PI * r * r) / (c * FEW.pxPerName));
}

/** The title budget for a stage of w × h px. */
export function titleBudget(w, h) {
  return Math.max(NAV.titlesMin, Math.min(NAV.titlesMax, Math.floor((w * h) / NAV.pxPerTitle)));
}

/**
 * rankWithin(domOf, score, N) → Int32Array: each page's place in its own
 * domain by score, most first (0 = the most linked-to page of its domain);
 * ties by index. Computed once per layout.
 */
export function rankWithin(domOf, score, N) {
  const byDom = new Map();
  for (let g = 0; g < N; g++) { const k = domOf[g]; if (!byDom.has(k)) byDom.set(k, []); byDom.get(k).push(g); }
  const rank = new Int32Array(N);
  for (const list of byDom.values()) {
    list.sort((a, b) => (score[b] - score[a]) || (a - b));
    list.forEach((g, i) => { rank[g] = i; });
  }
  return rank;
}

/**
 * semanticCandidates(o) → [{ g, x, y, pri }] — the pages that MAY carry a title now,
 * most important first. o = {
 *   N, sx, sy, depth (Float32Array per page: screen x, y and depth; depth ≤ 0 = behind),
 *   rank (rankWithin), dom (per page), count (per domain), pxRadius(k, depth) → px,
 *   width, height, margin, always: Set of pages that are candidates whatever the zoom
 *   (the focus and its neighbours, the hover), skip: Set (pages with their own label),
 *   selected: Set (CN-24's selection: candidates whatever the zoom, ahead of `always`),
 *   total: the pages on the whole map (roomAllowance: names where there is room),
 *   allowanceScale: × semantic zoom's allowance (Everything view puts more on a screen;
 *   0 = Titles off: only `selected` and `always`), limit }
 * A page is a candidate when it is on screen and its rank in its domain is
 * within labelAllowance × the domain's size (at least the first page once
 * titles start). THE ONE LABEL BUDGET'S ORDER (CN-25.5): quoted pages are
 * placed before this pass (labels.js placeLabels, reserved here), then
 * `selected`, then `always` (focus, its links, the hover), then importance
 * (rank share) with a bonus for being near the middle of the view — a layer
 * never steals a quoted page's title.
 */
export function semanticCandidates(o) {
  const x = o || {};
  const W = +x.width || 0; const H = +x.height || 0; const m = x.margin == null ? 8 : +x.margin;
  const always = x.always || new Set(); const skip = x.skip || new Set(); const selected = x.selected || new Set();
  const scale = x.allowanceScale == null ? 1 : Math.max(0, +x.allowanceScale || 0);
  const out = [];
  const cx = W / 2; const cy = H / 2; const diag = Math.hypot(cx, cy) || 1;
  for (let g = 0; g < x.N; g++) {
    if (skip.has(g)) continue;
    const d = x.depth[g];
    if (!(d > 0)) continue;
    const px = x.sx[g]; const py = x.sy[g];
    if (px < m || py < m || px > W - m || py > H - m) continue;
    const k = x.dom[g];
    const n = Math.max(1, x.count[k] || 1);
    const sel = selected.has(g);
    const forced = sel || always.has(g);
    if (!forced) {
      const r = x.pxRadius(k, d);
      const a = Math.min(1, Math.max(labelAllowance(r), x.total ? roomAllowance(r, n, x.total) : 0) * scale);
      if (a <= 0) continue;
      if (x.rank[g] >= Math.max(1, Math.ceil(a * n))) continue;
    }
    const imp = 1 - x.rank[g] / n;
    const central = 1 - Math.min(1, Math.hypot(px - cx, py - cy) / diag);
    out.push({ g, x: px, y: py, pri: (sel ? 20 : forced ? 10 : 0) + imp + 0.6 * central });
  }
  out.sort((a, b) => (b.pri - a.pri) || (a.g - b.g));
  return x.limit ? out.slice(0, x.limit) : out;
}

/** One page and its one-step neighbours (unique, never itself), in the
 *  layout's link order. adj = [[neighbour, …], …] both directions. */
export function neighbourhood(g, adj) {
  if (!Number.isInteger(g) || !adj || !adj[g]) return { sel: null, nbrs: [] };
  const seen = new Set([g]); const nbrs = [];
  for (const h of adj[g]) if (!seen.has(h)) { seen.add(h); nbrs.push(h); }
  return { sel: g, nbrs };
}

/**
 * nextInDirection(from {x,y}, dir 'left'|'right'|'up'|'down', targets [{id,x,y}])
 * → the target the arrow key goes to: the nearest one inside a 45° cone that
 * way (distance plus twice the sideways offset), else inside a 90° cone,
 * else null. Never the target at `from` itself.
 */
export function nextInDirection(from, dir, targets) {
  const v = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
  if (!v || !from) return null;
  let best = null; let bestCost = Infinity;
  for (const pass of [1, 0]) { // tan 45° = 1 (narrow), then any forward target
    for (const t of targets || []) {
      const dx = t.x - from.x; const dy = t.y - from.y;
      const along = dx * v[0] + dy * v[1];
      const side = Math.abs(dx * v[1] - dy * v[0]);
      if (along <= 0.5) continue;
      if (pass === 1 && side > along) continue;
      const cost = along + 2 * side;
      if (cost < bestCost) { bestCost = cost; best = t; }
    }
    if (best) return best;
  }
  return null;
}

/**
 * whereAmI({ target, dist, domains: [{ c: [x,y,z], r }], page, wideDist }) → { level, domain }
 *   level 'page' when a page is selected or flown to (page given, its domain);
 *   'domain' when the camera looks into one cloud from close enough that it
 *   fills much of the view; else 'brain'.
 */
export function whereAmI(o) {
  const x = o || {};
  if (x.page && Number.isInteger(x.page.domain)) return { level: 'page', domain: x.page.domain };
  let best = null; let bd = Infinity;
  (x.domains || []).forEach((d, k) => {
    if (!d || !d.c) return;
    const dd = Math.hypot(x.target[0] - d.c[0], x.target[1] - d.c[1], x.target[2] - d.c[2]) / Math.max(1e-6, d.r);
    if (dd < bd) { bd = dd; best = k; }
  });
  // inside one cloud, close enough that it fills much of the view — and clearly
  // closer than the whole brain's wide view (a large cloud must not claim it)
  const wide = x.wideDist > 0 ? x.wideDist * 0.6 : Infinity;
  if (best != null && bd <= 1.25 && x.dist <= Math.min(x.domains[best].r * 3.4, wide)) return { level: 'domain', domain: best };
  return { level: 'brain', domain: null };
}

/** The breadcrumb: [{ key: 'brain'|'domain'|'page', text, current }]. */
export function breadcrumb(o) {
  const x = o || {};
  const out = [{ key: 'brain', text: String(x.wholeBrain || 'Whole brain') }];
  if (x.domainLabel) out.push({ key: 'domain', text: String(x.domainLabel) });
  if (x.domainLabel && x.pageTitle) out.push({ key: 'page', text: String(x.pageTitle) });
  out[out.length - 1].current = true;
  return out;
}

const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** Does segment (x1,y1)-(x2,y2) pass through rect r? (sampled; good enough for a card) */
function segThrough(x1, y1, x2, y2, r) {
  for (let i = 0; i <= 16; i++) {
    const t = i / 16; const px = x1 + (x2 - x1) * t; const py = y1 + (y2 - y1) * t;
    if (px > r.x0 && px < r.x1 && py > r.y0 && py < r.y1) return true;
  }
  return false;
}

/**
 * placeCard({ dot {x,y}, cursor {x,y}|null, w, h, width, height, avoid: [rects], gap })
 * → { x, y, leader: [x1,y1,x2,y2], covers }
 * The card goes beside its dot on a short leader: never under the cursor nor
 * across the cursor's way to the dot (a 22 px band around that path), inside
 * the stage, and on the spot covering the fewest `avoid` rects (numbers,
 * panels, the other card). `covers` = how many it still covers (0 normally).
 */
export function placeCard(o) {
  const x = o || {};
  const { dot } = x; const w = +x.w || 240; const h = +x.h || 100;
  const W = +x.width || 0; const H = +x.height || 0; const g = x.gap == null ? 22 : +x.gap;
  const spots = [
    [dot.x + g, dot.y - h - g * 0.4], [dot.x + g, dot.y + g * 0.6], [dot.x - g - w, dot.y - h - g * 0.4], [dot.x - g - w, dot.y + g * 0.6],
    [dot.x - w / 2, dot.y - h - g * 1.4], [dot.x - w / 2, dot.y + g * 1.4],
    [dot.x + g * 2.2, dot.y - h / 2], [dot.x - g * 2.2 - w, dot.y - h / 2],
  ].map(([x0, y0]) => [Math.min(Math.max(8, x0), Math.max(8, W - w - 8)), Math.min(Math.max(8, y0), Math.max(8, H - h - 8))]);
  const avoid = x.avoid || [];
  const cur = x.cursor;
  let best = null; let bestCost = Infinity;
  spots.forEach(([x0, y0], i) => {
    const r = { x0, y0, x1: x0 + w, y1: y0 + h };
    let cost = i * 0.01;
    if (cur) {
      const band = 22;
      if (cur.x > r.x0 - band && cur.x < r.x1 + band && cur.y > r.y0 - band && cur.y < r.y1 + band) cost += 1000;
      else if (segThrough(cur.x, cur.y, dot.x, dot.y, { x0: r.x0 - band, y0: r.y0 - band, x1: r.x1 + band, y1: r.y1 + band })) cost += 1000;
    }
    // the card never sits on its own dot
    if (dot.x > r.x0 - 6 && dot.x < r.x1 + 6 && dot.y > r.y0 - 6 && dot.y < r.y1 + 6) cost += 500;
    const covers = avoid.filter((a) => overlaps(r, a)).length;
    cost += covers * 10;
    if (cost < bestCost) { bestCost = cost; best = { x: x0, y: y0, covers, blocked: cost >= 500 }; }
  });
  const r = { x0: best.x, y0: best.y, x1: best.x + w, y1: best.y + h };
  const ex = Math.min(Math.max(dot.x, r.x0), r.x1); const ey = Math.min(Math.max(dot.y, r.y0), r.y1);
  return { x: best.x, y: best.y, w, h, covers: best.covers, blocked: best.blocked, leader: [dot.x, dot.y, ex, ey] };
}

/** A page's first line of text, for the card: front matter, headings, blank
 *  lines and table/rule lines skipped; list marks, emphasis and wikilink
 *  brackets removed ([[a|b]] → b, [[a]] → a); at most `max` characters. */
export function firstLine(markdown, max = 160) {
  let t = String(markdown == null ? '' : markdown).replace(/\r\n?/g, '\n');
  if (t.startsWith('---\n')) { const end = t.indexOf('\n---', 4); if (end > 0) t = t.slice(t.indexOf('\n', end + 1) + 1); }
  let inFence = false;
  for (const raw of t.split('\n')) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence || !line || /^#{1,6}\s/.test(line) || /^(\||-{3,}|\*{3,}|_{3,}|<!--|>?\s*\[!)/.test(line)) continue;
    let s = line.replace(/^>\s*/, '').replace(/^([-*+]|\d+[.)])\s+/, '').replace(/^\[[ xX]\]\s+/, '');
    s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (m0, a) => a.split('/').pop())
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|\*|_|`)/g, '').replace(/\s+/g, ' ').trim();
    if (!s) continue;
    return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
  }
  return '';
}

/** A title cut for a box ("…" past `max` characters). */
export function shortTitle(t, max = NAV.titleChars) {
  const s = String(t == null ? '' : t);
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}
