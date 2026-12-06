/**
 * shared/constellation/select.js — THE SELECTION (CN-24.1, CN-24.2, owner (a)).
 * PURE: plain numbers and arrays in, plain numbers and arrays out; no DOM, no
 * three.js, no import.
 *
 * ONE selection per map: a SET of pages (indices into the stage's page table),
 * shown as white rings, counted in the tool bar and the composer's chip. It is
 * not CN-23's focus (one page and its card) — the stage keeps both.
 *
 *   · pointInPolygon — the lasso's shape (free-form, concave allowed: even–odd);
 *   · lassoHits — the pages a lasso takes: inside the shape, in front of the
 *     camera, on screen, AND drawn above the dust level at this zoom (THE
 *     VISIBILITY RULE: a page behind the visible cloud, drawn as dust, is never
 *     taken unseen — the same rule the title pass uses: semantic zoom's
 *     allowance by rank, or a page lit or marked on the map);
 *   · countByDomain — the live count "23 pages · 19 in Fermentation · 4 in …";
 *   · applyChange — replace / add / remove / toggle, as a NEW set;
 *   · createUndo — the stack ⌘Z steps back through (one entry per change);
 *   · neighboursOf — "+ Select their links": every page one link away;
 *   · simplifyPath — the lasso's points, thinned while it is drawn;
 *   · lassoPolygon — a lasso drawn straight is a box (the rectangle a diagonal drag spans).
 *
 * scripts/test-constellation-select.js proves every rule on plain numbers
 * (T7: drop the visibility rule and a page under dust is taken).
 */

/** Is (x, y) inside the closed polygon poly = [[x, y], …]? Even–odd: a
 *  concave or self-crossing lasso takes what a person sees as inside. */
export function pointInPolygon(x, y, poly) {
  const n = poly ? poly.length : 0;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0]; const yi = poly[i][1]; const xj = poly[j][0]; const yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The polygon's bounding box (a cheap first test). */
export function polyBox(poly) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const p of poly || []) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0, y0, x1, y1 };
}

/** The lasso needs at least this much drawn (px of path) to count as a lasso;
 *  less is a click. */
export const LASSO_MIN_PX = 6;

/**
 * THE VISIBILITY RULE: is page g drawn above the dust level now?
 *   · it is lit (an answer's page, a read page, the focus and its links) or
 *     marked by a layer that is on, or already selected — always visible; else
 *   · its rank in its domain is within semantic zoom's allowance at its depth
 *     (navigate.js labelAllowance × the domain's size; the title pass's rule).
 * o = { lit(g) → bool, rank(g) → int, count(g) → domain size, allowance(g) → 0…1 }
 */
export function drawnAboveDust(g, o) {
  if (o.lit && o.lit(g)) return true;
  const a = o.allowance ? +o.allowance(g) || 0 : 0;
  if (a <= 0) return false;
  const n = Math.max(1, o.count ? +o.count(g) || 1 : 1);
  return o.rank(g) < Math.max(1, Math.ceil(a * n));
}

/**
 * lassoHits(o) → [g] in index order: the pages a lasso takes.
 * o = { poly, N, sx, sy, depth (typed arrays per page; depth ≤ 0 = behind the
 *   camera), width, height, visible(g) → bool (drawnAboveDust bound by the stage) }
 */
export function lassoHits(o) {
  const x = o || {};
  const poly = x.poly || [];
  if (poly.length < 3) return [];
  const b = polyBox(poly);
  const W = +x.width || Infinity; const H = +x.height || Infinity;
  const out = [];
  for (let g = 0; g < (x.N | 0); g++) {
    if (!(x.depth[g] > 0)) continue;                       // behind the camera
    const px = x.sx[g]; const py = x.sy[g];
    if (px < 0 || py < 0 || px > W || py > H) continue;   // off screen
    if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) continue;
    if (!pointInPolygon(px, py, poly)) continue;
    if (x.visible && !x.visible(g)) continue;              // under dust: never taken unseen
    out.push(g);
  }
  return out;
}

/** [{ k, count }] per domain index, in domain order (only domains with pages). */
export function countByDomain(gs, domOf) {
  const m = new Map();
  for (const g of gs || []) { const k = domOf(g); m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, count]) => ({ k, count }));
}

/** What a gesture does to the set. A NEW Set is returned; the input is untouched.
 *  mode 'replace' | 'add' | 'remove' | 'toggle' (toggle: each page flips). */
export function applyChange(current, gs, mode) {
  const cur = current instanceof Set ? current : new Set(current || []);
  const list = Array.isArray(gs) ? gs : [...(gs || [])];
  if (mode === 'replace') return new Set(list);
  const next = new Set(cur);
  if (mode === 'add') for (const g of list) next.add(g);
  else if (mode === 'remove') for (const g of list) next.delete(g);
  else if (mode === 'toggle') for (const g of list) { if (next.has(g)) next.delete(g); else next.add(g); }
  return next;
}

/** Two sets hold the same pages. */
export function sameSet(a, b) {
  if (a.size !== b.size) return false;
  for (const g of a) if (!b.has(g)) return false;
  return true;
}

/** The lasso's mode from the tool and the keys held (owner (a), §1):
 *  Select tool: plain = replace, Shift = add, ⌥ = remove;
 *  Move tool:   Shift = add, ⌥ = remove (a plain drag turns the map: null). */
export function lassoMode(tool, keys) {
  const k = keys || {};
  if (k.alt) return 'remove';
  if (k.shift) return 'add';
  return tool === 'select' ? 'replace' : null;
}

/** What a click on a page does (owner (a), §1). → { select: mode|null, focus: bool }
 *  Move: click focuses; Shift-click toggles the page in the selection.
 *  Select: click toggles the page AND focuses it. */
export function clickAction(tool, keys) {
  const k = keys || {};
  if (tool === 'select') return { select: 'toggle', focus: true };
  if (k.shift) return { select: 'toggle', focus: false };
  return { select: null, focus: true };
}

/** What a click on EMPTY space does: Move clears the focus only; Select clears nothing. */
export function emptyClickAction(tool) {
  return tool === 'select' ? { clearFocus: false, clearSelection: false } : { clearFocus: true, clearSelection: false };
}

/**
 * ESC, ONE STEP PER PRESS, the same in both tools (§1):
 *   1 cancel a lasso in progress · 2 close an open panel · 3 clear the focus ·
 *   4 clear the selection (announced; ⌘Z brings it back) · 5 step out one level.
 * s = { lasso, panel, focus, selection } (booleans) → the step to take.
 */
export const ESC_ORDER = Object.freeze(['lasso', 'panel', 'focus', 'selection', 'out']);
export function escStep(s) {
  const x = s || {};
  for (const k of ESC_ORDER) if (k === 'out' || x[k]) return k;
  return 'out';
}

/** The undo stack: each change pushes the set it replaced; undo() returns the
 *  set to go back to (or null). Bounded (the oldest entries drop). */
export function createUndo(limit = 50) {
  const stack = [];
  return {
    push(set) { stack.push(new Set(set)); if (stack.length > limit) stack.shift(); },
    undo() { return stack.length ? stack.pop() : null; },
    get size() { return stack.length; },
    clear() { stack.length = 0; },
  };
}

/** "+ Select their links": every page one link away from the set that is not in it.
 *  adj = [[neighbour, …], …] (both directions). */
export function neighboursOf(set, adj) {
  const out = new Set();
  for (const g of set) for (const h of (adj && adj[g]) || []) if (!set.has(h)) out.add(h);
  return [...out].sort((a, b) => a - b);
}

/** Thin a lasso's path while it is drawn: keep a point only when it is at
 *  least `px` from the last kept one (the last point is always kept). */
export function simplifyPath(points, px = 3) {
  const out = [];
  for (const p of points || []) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= px) out.push([p[0], p[1]]);
  }
  const last = points && points[points.length - 1];
  if (last && out.length && (out[out.length - 1][0] !== last[0] || out[out.length - 1][1] !== last[1])) out.push([last[0], last[1]]);
  return out;
}

/** The area a closed path encloses (shoelace, absolute). */
export function polygonArea(poly) {
  let a = 0;
  for (let i = 0, j = (poly || []).length - 1; i < (poly || []).length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(a) / 2;
}
/** "A lasso drawn straight is a box" (CN-24.1): a path that encloses less than
 *  STRAIGHT_SHARE of its bounding box is read as that box (a diagonal drag
 *  takes the rectangle it spans); any other path is the free-form shape. */
export const STRAIGHT_SHARE = 0.15;
export function lassoPolygon(points) {
  const pts = points || [];
  if (pts.length < 2) return [];
  const b = polyBox(pts);
  const boxArea = (b.x1 - b.x0) * (b.y1 - b.y0);
  if (pts.length < 3 || polygonArea(pts) < STRAIGHT_SHARE * boxArea) return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  return pts;
}

/** The length of a path in px (a lasso shorter than LASSO_MIN_PX is a click). */
export function pathLength(points) {
  let L = 0;
  for (let i = 1; i < (points || []).length; i++) L += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return L;
}
