/**
 * shared/constellation/labels.js — WHERE THE MAP'S WORDS GO (T7, CN-18).
 * PURE: plain numbers in, geometry out; no DOM, no import.
 *
 * The rules, proven on geometry by scripts/test-constellation-labels.js:
 *   · a badge sits on its page's dot; only when another badge is already
 *     there does it move to a ring spot, joined to its dot by a leader line;
 *   · every title is pinned to its own badge (or via dot): next to it when it
 *     fits, further out on a leader line when it does not, never further than
 *     `maxLeader` px from its badge;
 *   · a title never overlaps another title, a badge, a dot of the answer, a
 *     panel (obstacle), the window's edge, a link LINE between pages or
 *     another title's leader line (round 2's known failure was the lines);
 *   · when no place is free the title is HIDDEN (the badge and its number
 *     stay; Sources says the title) — never drawn over something;
 *   · domain names (landmarks) are placed LAST and hidden wherever they would
 *     sit on a quoted page, a badge, a title or a leader (CN-18);
 *   · stable: a title keeps the place it had (`prev`) while that place is
 *     still free, so the picture does not shuffle as more pages are quoted.
 */

export const BADGE_PX = 20;
export const DOT_PX = 8;
export const GAP_PX = 4;
export const MAX_LEADER_PX = 120;
/** The least width a quoted page's SHORTENED title is given (round V, item 1). */
export const MIN_TITLE_PX = 56;
/** The longest leader a quoted page's title may be given as a LAST RESORT (round V). */
export const FAR_LEADER_PX = 220;
/** NEAR THE RIGHT EDGE A TITLE FLIPS LEFT (Ask redesign, 2026-12-06: a title
 *  ran out of the canvas at the right edge). A title placed to the RIGHT of
 *  its badge must leave this much room before the window's edge — the larger
 *  of EDGE_FLIP_PX and EDGE_FLIP_SHARE of its own width, the slack a measured
 *  width can be short by — or the spots on the left are tried first. A right
 *  spot is still used when no other fits (never hidden for this rule alone). */
export const EDGE_FLIP_PX = 16;
export const EDGE_FLIP_SHARE = 0.15;
export function edgeFlipRoom(w) { return Math.max(EDGE_FLIP_PX, Math.round((+w || 0) * EDGE_FLIP_SHARE)); }

/** Two rects {x0,y0,x1,y1} overlap (touching edges do not count). */
export function rectsOverlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/** Does the segment (x1,y1)–(x2,y2) pass through the inside of rect r?
 *  Liang–Barsky clipping; a segment that only touches an edge does not count. */
export function segmentHitsRect(x1, y1, x2, y2, r) {
  const e = 0.5; // shrink a hair: a line grazing an edge is not "through" it
  const x0 = r.x0 + e; const xm = r.x1 - e; const y0 = r.y0 + e; const ym = r.y1 - e;
  if (xm <= x0 || ym <= y0) return false;
  const dx = x2 - x1; const dy = y2 - y1;
  let t0 = 0; let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - x0, xm - x1, y1 - y0, ym - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 < t1;
}

/** Distance from a point to the nearest point of a rect (0 inside). */
export function pointRectDistance(x, y, r) {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dy = Math.max(r.y0 - y, 0, y - r.y1);
  return Math.hypot(dx, dy);
}

/** The point of rect r nearest to (x, y). */
function nearestOnRect(x, y, r) {
  return [Math.min(Math.max(x, r.x0), r.x1), Math.min(Math.max(y, r.y0), r.y1)];
}

const sq = (x, y, s) => ({ x0: x - s / 2, y0: y - s / 2, x1: x + s / 2, y1: y + s / 2 });

/** Where a number may sit around its dot, nearest first: on the dot, the
 *  near ring (8 spots at 24, 40, 56 px), then a widening spiral out to
 *  BADGE_REACH_PX (about one spot every 22 px of each circle). Computed once. */
export const BADGE_REACH_PX = 640;
let SPOTS = null;
export function badgeSpots() {
  if (SPOTS) return SPOTS;
  const s = [[0, 0]];
  for (const R of [24, 40, 56]) for (let a = 0; a < 8; a++) s.push([Math.round(Math.cos(a * Math.PI / 4 - Math.PI / 2) * R), Math.round(Math.sin(a * Math.PI / 4 - Math.PI / 2) * R)]);
  for (let R = 72; R <= BADGE_REACH_PX; R += 16) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * R) / 22));
    for (let a = 0; a < n; a++) s.push([Math.round(Math.cos((a / n) * 2 * Math.PI - Math.PI / 2) * R), Math.round(Math.sin((a / n) * 2 * Math.PI - Math.PI / 2) * R)]);
  }
  SPOTS = s;
  return s;
}

/** Every number under a panel or on another number, for tests: [{ kind, a, b }]. */
export function badgeFaults(items, obstacles) {
  const out = [];
  const bs = (items || []).filter((it) => it && it.badge).map((it) => ({ id: it.id, r: sq(it.bx, it.by, it.bs || BADGE_PX) }));
  for (let i = 0; i < bs.length; i++) {
    for (const o of obstacles || []) if (rectsOverlap(bs[i].r, o)) out.push({ kind: 'badge-panel', a: bs[i].id });
    for (let j = i + 1; j < bs.length; j++) if (rectsOverlap(bs[i].r, bs[j].r)) out.push({ kind: 'badge-badge', a: bs[i].id, b: bs[j].id });
  }
  return out;
}

/** The candidate offsets (from the badge centre to the label's top-left) for a label w × h. */
export function labelCandidates(w, h, bs, maxLeader) {
  const g = bs / 2 + GAP_PX;
  const c = [[g, -h / 2], [-g - w, -h / 2]];
  for (let st = 1; st <= 3; st++) {
    c.push([g, -h / 2 - st * (h + 2)], [g, -h / 2 + st * (h + 2)], [-g - w, -h / 2 - st * (h + 2)], [-g - w, -h / 2 + st * (h + 2)]);
  }
  c.push([-w / 2, -g - h], [-w / 2, g]); // straight above / below
  // Further out, on a leader line: eight directions at growing distances.
  const L = Math.max(24, maxLeader);
  for (const d of [28, 44, 64, 88, L]) {
    if (d > L) continue;
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const cx = Math.cos(ang) * d; const cy = Math.sin(ang) * d;
      // anchor the label so its nearest edge faces the badge
      const ox = cx >= 0.5 ? cx : cx <= -0.5 ? cx - w : cx - w / 2;
      const oy = cy >= 0.5 ? cy : cy <= -0.5 ? cy - h : cy - h / 2;
      c.push([ox, oy]);
    }
  }
  return c;
}

/**
 * placeLabels({ items, lines, obstacles, landmarks, width, height, prev, maxLeader, margin })
 *   items      [{ id, x, y, w, h, badge: bool, hide?: bool }] in PRIORITY order
 *              (quoted pages in Sources order, then via pages). (x, y) is the
 *              page's dot on screen; w × h the title's box (w 0 = no title).
 *   lines      [[x1, y1, x2, y2], …] the link lines on screen
 *   obstacles  [{x0,y0,x1,y1}] panels a title must not cover (head band, legend…)
 *   landmarks  [{ id, x, y, w, h }] domain names, centred on (x, y)
 *   prev       { [id]: candidateIndex } from the last placement (stability)
 * → { items: [{ id, x, y, bx, by, bs, tx, ty, w, h, hidden, cand, leaders: [[x1,y1,x2,y2]] }],
 *     landmarks: [{ id, x0, y0, x1, y1, hidden }], prev }
 */
export function placeLabels(o) {
  const opt = o || {};
  const W = +opt.width || 0; const H = +opt.height || 0; const m = opt.margin == null ? 4 : +opt.margin;
  const maxLeader = opt.maxLeader == null ? MAX_LEADER_PX : +opt.maxLeader;
  const items = (opt.items || []).filter((it) => it && isFinite(it.x) && isFinite(it.y));
  const lines = (opt.lines || []).filter((l) => Array.isArray(l) && l.length === 4 && l.every(isFinite));
  const obstacles = (opt.obstacles || []).slice();
  const prevIn = opt.prev || {};
  const outside = (r) => r.x0 < m || r.y0 < m || r.x1 > W - m || r.y1 > H - m;

  // 1 · badges (and via dots) on their dots; a clash moves a badge to a ring spot.
  const badges = []; // rects
  const dots = [];   // rects of every item's dot
  const leaders = []; // segments drawn
  const out = items.map((it) => ({ id: it.id, x: it.x, y: it.y, w: Math.max(0, +it.w || 0), h: Math.max(0, +it.h || 0), badge: !!it.badge, bs: it.badge ? BADGE_PX : DOT_PX, bx: it.x, by: it.y, hidden: false, cand: -1, leaders: [], tx: 0, ty: 0, wantHide: it.hide === true }));
  // A number is NEVER under a panel and never on another number (fix round 4,
  // F1/F9): the near ring first, then a widening spiral (badgeSpots), each
  // spot inside the window and clear of every panel and every number placed.
  for (const it of out) {
    dots.push(sq(it.x, it.y, DOT_PX));
    if (!it.badge) continue;
    let chosen = null;
    for (const [dx, dy] of badgeSpots()) {
      const r = sq(it.x + dx, it.y + dy, it.bs + 2);
      if (outside(r)) continue;
      if (obstacles.some((b) => rectsOverlap(r, b))) continue;
      if (badges.some((b) => rectsOverlap(r, b))) continue;
      chosen = [dx, dy, r]; break;
    }
    // no free spot at all (a window smaller than its panels): clear of the
    // panels at least, the nearest spot inside the window
    if (!chosen) {
      for (const [dx, dy] of badgeSpots()) {
        const r = sq(it.x + dx, it.y + dy, it.bs + 2);
        if (outside(r) || obstacles.some((b) => rectsOverlap(r, b))) continue;
        chosen = [dx, dy, r]; break;
      }
    }
    if (!chosen) { const r = sq(it.x, it.y, it.bs + 2); chosen = [0, 0, r]; }
    it.bx = it.x + chosen[0]; it.by = it.y + chosen[1];
    badges.push(chosen[2]);
    if (chosen[0] || chosen[1]) { const seg = [it.x, it.y, it.bx, it.by]; it.leaders.push(seg); leaders.push(seg); }
  }

  // 2 · titles, in priority order.
  const titles = [];
  const prev = {};
  for (let k = 0; k < out.length; k++) {
    const it = out[k];
    if (!it.w || !it.h || it.wantHide) { it.hidden = true; continue; }
    const fullW = it.w;
    const prevCi = prevIn[it.id];
    const attempt = (w, useLines, reach = maxLeader, crossOk = false) => {
      const cands = labelCandidates(w, it.h, it.bs, reach);
      const order = cands.map((_, i) => i);
      const p = prevCi;
      if (Number.isInteger(p) && p >= 0 && p < cands.length && w === fullW) { order.splice(order.indexOf(p), 1); order.unshift(p); }
      // near the right edge: the spots to the right of the badge go last
      const room = edgeFlipRoom(w);
      const tight = (ci) => cands[ci][0] >= 0 && it.bx + cands[ci][0] + w > W - m - room;
      const flipped = order.filter((ci) => !tight(ci)).concat(order.filter(tight));
      order.length = 0; order.push(...flipped);
      const ownBadge = it.badge ? sq(it.bx, it.by, it.bs + 2) : sq(it.x, it.y, DOT_PX);
      for (const ci of order) {
        const [dx, dy] = cands[ci];
        const r = { x0: it.bx + dx, y0: it.by + dy, x1: it.bx + dx + w, y1: it.by + dy + it.h };
        if (outside(r)) continue;
        if (pointRectDistance(it.bx, it.by, r) > reach) continue;
        if (obstacles.some((b) => rectsOverlap(r, b))) continue;
        if (titles.some((b) => rectsOverlap(r, b))) continue;
        if (badges.some((b) => rectsOverlap(r, b))) continue;
        if (dots.some((b) => rectsOverlap(r, b))) continue;
        if (useLines && lines.some((l) => segmentHitsRect(l[0], l[1], l[2], l[3], r))) continue;
        if (!crossOk && leaders.some((l) => segmentHitsRect(l[0], l[1], l[2], l[3], r))) continue;
        // A label away from its badge gets a leader; the leader must not run
        // through another title, badge or dot.
        const near = pointRectDistance(it.bx, it.by, r) > it.bs / 2 + GAP_PX + 2;
        let seg = null;
        if (near) {
          const [ex, ey] = nearestOnRect(it.bx, it.by, r);
          seg = [it.bx, it.by, ex, ey];
          const hitsOther = (b) => b !== ownBadge && segmentHitsRect(seg[0], seg[1], seg[2], seg[3], b);
          if (!crossOk && (titles.some(hitsOther) || badges.some((b) => !rectsOverlap(b, ownBadge) && hitsOther(b)))) continue;
        }
        return { r, ci, seg };
      }
      return null;
    };
    // Round V (item 1): a QUOTED page's title is never left out while a place
    // is free. In order: the whole title clear of every link line; then the
    // title SHORTENED with an ellipsis (3/4, 1/2, 1/3 of its width, never under
    // MIN_TITLE_PX) clear of the lines; then, last, over a link line (a faint
    // line under a title reads; a number with no words does not).
    let placed = attempt(fullW, true);
    if (!placed && it.badge) {
      const widths = [0.75, 0.5, 0.33, 0.22, 0.15].map((f) => Math.max(MIN_TITLE_PX, Math.round(fullW * f))).filter((w, i, a) => w < fullW && a.indexOf(w) === i);
      for (const w of widths) { placed = attempt(w, true); if (placed) { it.w = w; it.short = true; break; } }
      if (!placed) { for (const w of [fullW].concat(widths)) { placed = attempt(w, false); if (placed) { it.overLine = true; if (w < fullW) { it.w = w; it.short = true; } break; } } }
      // further out: a longer leader (never past FAR_LEADER_PX); the title is still clear of every title, badge, dot and panel
      if (!placed) { for (const reach of [Math.round(maxLeader * 1.5), FAR_LEADER_PX]) { for (const w of [fullW].concat(widths)) { placed = attempt(w, false, reach, reach > maxLeader * 1.5); if (placed) { it.overLine = true; if (reach > maxLeader) it.reach = reach; if (w < fullW) { it.w = w; it.short = true; } break; } } if (placed) break; } }
    }
    if (!placed) { it.hidden = true; continue; }
    it.cand = placed.ci; it.tx = placed.r.x0; it.ty = placed.r.y0;
    prev[it.id] = placed.ci;
    titles.push(placed.r);
    if (placed.seg) { it.leaders.push(placed.seg); leaders.push(placed.seg); }
  }

  // 3 · domain names, last: hidden wherever they would sit on the answer.
  const marks = (opt.landmarks || []).filter((l) => l && isFinite(l.x) && isFinite(l.y)).map((l) => {
    const w = Math.max(0, +l.w || 0); const h = Math.max(0, +l.h || 0);
    const r = { id: l.id, x0: l.x - w / 2, y0: l.y - h / 2, x1: l.x + w / 2, y1: l.y + h / 2, hidden: false };
    const blocked = titles.some((b) => rectsOverlap(r, b)) || badges.some((b) => rectsOverlap(r, b)) ||
      dots.some((b) => rectsOverlap(r, b)) || obstacles.some((b) => rectsOverlap(r, b)) ||
      leaders.some((s) => segmentHitsRect(s[0], s[1], s[2], s[3], r)) || outside(r);
    r.hidden = blocked;
    return r;
  });
  return { items: out.map(({ wantHide, ...rest }) => rest), landmarks: marks, prev, titles, badges, dots, leaders };
}

/**
 * placeNames(list, { obstacles, width, height }): WHERE EACH DOMAIN'S NAME STANDS (S2, owner 2026-12-22): UNDER its own
 * cloud as a caption, never over it, never on another name. PURE.
 *   list  [{ x, low, high, w, h }] the name's middle, the lowest and highest page of its cloud on screen (px), its box
 *   → [y | null] the middle of each name's box, in the list's order; null: no free place (not drawn)
 * In order: under the cloud (below another name that is already there); the cloud reaches past the stage or down to a
 * panel: as low as there is room; above the cloud. Names whose clouds end higher are placed first (o.order: another order, the list's indices).
 */
export const NAME_GAP = 15;
const byLow = (list) => list.map((_, k) => k).sort((a, b) => list[a].low - list[b].low || a - b);
export function placeNames(list, o) {
  const H = +o.height || 0; const W = +o.width || 0; const obs = o.obstacles || [];
  const ys = list.map(() => null); const taken = [];
  const box = (n, y) => ({ x0: n.x - n.w / 2, y0: y - n.h / 2, x1: n.x + n.w / 2, y1: y + n.h / 2 });
  for (const i of o.order || byLow(list)) {
    const n = list[i];
    if (n.x - n.w / 2 < 0 || n.x + n.w / 2 > W) continue;
    // from y on, step past whatever is there: down (1) or up (-1), inside [min, max]
    const slide = (from, dir, min, max) => {
      let y = from;
      for (let k = 0; k < 12; k++) {
        if (y < min || y > max) return null;
        const b = box(n, y); const hit = taken.concat(obs).find((r) => rectsOverlap(b, r));
        if (!hit) return y;
        y = dir > 0 ? hit.y1 + n.h / 2 + 1 : hit.y0 - n.h / 2 - 1;
      }
      return null;
    };
    const top = n.h / 2 + 4; const bottom = H - n.h / 2 - 4; const under = n.low + NAME_GAP + n.h / 2;
    let y = slide(under, 1, top, bottom);
    if (y === null) y = slide(Math.min(under, bottom), -1, Math.max(top, n.high), bottom);
    if (y === null) y = slide(Math.min(n.high - NAME_GAP - n.h / 2, bottom), -1, top, bottom);
    if (y !== null) { ys[i] = y; taken.push(box(n, y)); }
  }
  return ys;
}

/**
 * nameSlide(): THE NAMES WHILE THE MAP TURNS. place(list, o, now) → placeNames' answer, calmed: two names that meet keep
 * the order they had while their clouds end within ORDER_PX of each other, and a name that has to give way slides to its
 * new place, unless that would lay its words over another name's (then it goes there at once). `sliding` says whether one
 * is still on its way. A name that only follows its cloud is never touched. Pure but for its own memory of the last frame.
 * The ORDER is remembered, never derived from where the names stood: a place comes from the order, so an order that came
 * from the place turned round every frame, for ever, and a standing Map drew without end. Two names change over only when
 * one cloud ends ORDER_PX above the other; standing still, the same order comes out of itself.
 */
const ORDER_PX = 24;
export function nameSlide() {
  let seen = new Map(); let sliding = false; let order = [];
  const ordered = (list, near) => {
    const at = new Map(list.map((n, i) => [n.id, i]));
    const known = order.filter((id) => at.has(id) && near(id)).map((id) => at.get(id));
    if (known.length < list.length) { // a name that was not there takes its place by where its cloud ends
      const has = new Set(known);
      for (const i of byLow(list)) if (!has.has(i)) { const k = known.findIndex((j) => list[j].low > list[i].low); known.splice(k < 0 ? known.length : k, 0, i); }
    }
    for (let i = 1; i < known.length; i++) for (let j = i; j > 0 && list[known[j - 1]].low - list[known[j]].low >= ORDER_PX; j--) [known[j - 1], known[j]] = [known[j], known[j - 1]];
    order = known.map((i) => list[i].id);
    return known;
  };
  return {
    /** Nothing is drawn now (the still view, a domain not arranged yet): no frame is asked for. */
    rest() { sliding = false; },
    place(list, o, now) {
      const near = (id) => { const p = seen.get(id); return p && now - p.t < 200 ? p : null; };
      const ys = placeNames(list, { ...o, order: ordered(list, near) });
      const next = new Map(); sliding = false;
      const at = list.map((n, i) => {
        const y = ys[i]; if (y === null) return null;
        const p = near(n.id); let off = 0;
        if (p && !o.still) { off = p.off * Math.exp(-(now - p.t) / 90); if (Math.abs(n.low - p.low) < 6 && Math.abs((y - p.y) - (n.low - p.low)) > 6) off += p.y - y; if (Math.abs(off) < 0.5) off = 0; }
        next.set(n.id, { y, low: n.low, off, t: now });
        return y + off;
      });
      const words = (i) => ({ x0: list[i].x - list[i].w / 2 + 7, x1: list[i].x + list[i].w / 2 - 7, y0: at[i] - list[i].h / 2, y1: at[i] + list[i].h / 2 });
      list.forEach((n, i) => { const m = next.get(n.id); if (!m || !m.off) return; if (list.some((_, j) => j !== i && at[j] !== null && rectsOverlap(words(i), words(j)))) { m.off = 0; at[i] = m.y; } else sliding = true; });
      seen = next;
      return at;
    },
    get sliding() { return sliding; },
  };
}

/** Every intersection the rules forbid, for tests and for a self-check:
 *  [{ kind, a, b }] — empty when the placement is clean. */
export function placementFaults(res, lines, obstacles, maxLeader) {
  const faults = [];
  const L = maxLeader == null ? MAX_LEADER_PX : maxLeader;
  const shown = res.items.filter((it) => !it.hidden).map((it) => ({ it, r: { x0: it.tx, y0: it.ty, x1: it.tx + it.w, y1: it.ty + it.h } }));
  for (let i = 0; i < shown.length; i++) {
    for (let j = i + 1; j < shown.length; j++) if (rectsOverlap(shown[i].r, shown[j].r)) faults.push({ kind: 'label-label', a: shown[i].it.id, b: shown[j].it.id });
    for (const it of res.items) {
      if (it.badge && rectsOverlap(shown[i].r, sq(it.bx, it.by, it.bs))) faults.push({ kind: 'label-badge', a: shown[i].it.id, b: it.id });
    }
    if (!shown[i].it.overLine) for (const l of lines || []) if (segmentHitsRect(l[0], l[1], l[2], l[3], shown[i].r)) faults.push({ kind: 'label-line', a: shown[i].it.id, b: l.join(',') });
    for (const lm of res.landmarks) if (!lm.hidden && rectsOverlap(shown[i].r, lm)) faults.push({ kind: 'label-landmark', a: shown[i].it.id, b: lm.id });
    for (const ob of obstacles || []) if (rectsOverlap(shown[i].r, ob)) faults.push({ kind: 'label-panel', a: shown[i].it.id });
    if (pointRectDistance(shown[i].it.bx, shown[i].it.by, shown[i].r) > Math.max(L, shown[i].it.reach || 0)) faults.push({ kind: 'label-too-far', a: shown[i].it.id });
  }
  for (const lm of res.landmarks) {
    if (lm.hidden) continue;
    for (const it of res.items) if ((it.badge && rectsOverlap(lm, sq(it.bx, it.by, it.bs))) || rectsOverlap(lm, sq(it.x, it.y, DOT_PX))) faults.push({ kind: 'landmark-answer', a: lm.id, b: it.id });
  }
  return faults;
}

/**
 * labelBudget(list, k) — WHICH QUOTED PAGES CARRY A TITLE ON THE MAP when an
 * answer quotes many (CN-20, 2026-12-06). PURE. list = [{ n, linksIn }] in any
 * order; k = how many titles. Two thirds of the budget go to the first-cited
 * pages (the answer's own order), the rest to the most linked-to of the
 * others (ties: the earlier number). Returns the Set of numbers that get a
 * title; every other number keeps its button and its number on hover or
 * focus, and every page is in Sources.
 */
export const LABEL_BUDGET = 12;
export function labelBudget(list, k = LABEL_BUDGET) {
  const all = (list || []).filter((x) => x && Number.isInteger(x.n)).slice().sort((a, b) => a.n - b.n);
  if (all.length <= k) return new Set(all.map((x) => x.n));
  const first = Math.ceil((k * 2) / 3);
  const out = new Set(all.slice(0, first).map((x) => x.n));
  const rest = all.slice(first).sort((a, b) => ((b.linksIn || 0) - (a.linksIn || 0)) || a.n - b.n);
  for (const x of rest) { if (out.size >= k) break; out.add(x.n); }
  return out;
}

/**
 * boxClearOf(box, obstacles) — THE STILL DRAWING'S BOX, CLEAR OF OPEN PANELS
 * PURE. For each panel that reaches into the box
 * (the tier line's ⓘ, a card, the inset), the box gives up the side that
 * costs it the least area: cut above, below, left or right of the panel.
 * A panel across the whole width or height is left to the box's own margins.
 */
export function boxClearOf(box, obs) {
  let b = { ...box };
  for (const o of obs || []) {
    if (!rectsOverlap(b, o)) continue;
    const cands = [
      { ...b, y0: Math.max(b.y0, o.y1 + 8) },
      { ...b, y1: Math.min(b.y1, o.y0 - 8) },
      { ...b, x0: Math.max(b.x0, o.x1 + 8) },
      { ...b, x1: Math.min(b.x1, o.x0 - 8) },
    ].filter((c) => c.x1 - c.x0 >= (box.x1 - box.x0) * 0.4 && c.y1 - c.y0 >= (box.y1 - box.y0) * 0.4);
    if (!cands.length) continue;
    cands.sort((p, q) => (q.x1 - q.x0) * (q.y1 - q.y0) - (p.x1 - p.x0) * (p.y1 - p.y0));
    b = cands[0];
  }
  return b;
}

/**
 * edgePlace(p, w, h, obstacles) — WHERE A QUOTED PAGE'S NUMBER GOES WHEN ITS
 * DOT CANNOT CARRY IT (integration, 2026-12-05). PURE.
 *   p = { x, y, vis } the page projected into the stage (vis false: behind
 *   the camera). Returns null when the dot is in view and under no panel —
 *   the number sits on its dot as ever — else { x, y, leader: [x1,y1,x2,y2] }:
 *   · outside the view (a far page the camera did not frame): on the edge,
 *     toward where the page is (flipped behind the camera), clear of a band
 *     across the top or bottom (the host's head, a wide legend), with a short
 *     leader pointing on;
 *   · under a panel (the inset, the legend, a card): just outside the panel,
 *     on the side facing the middle, a leader pointing in under it.
 * So no quoted number is ever hidden or covered, and a far page never pulls
 * the camera (the frame stays on the answer).
 */
export function edgePlace(p, w, h, obs) {
  const M = 30;
  let top = M; let bottom = h - M;
  for (const o of obs || []) {
    if (o.y0 <= 2 && o.x1 - o.x0 > w * 0.5) top = Math.max(top, o.y1 + 14); // a band across the top
    if (o.y1 >= h - 2 && o.x1 - o.x0 > w * 0.5) bottom = Math.min(bottom, o.y0 - 14);
  }
  const inside = p.vis && p.x >= M && p.x <= w - M && p.y >= top && p.y <= bottom;
  let x = p.x; let y = p.y; let leader = null;
  if (!inside) {
    const cx = w / 2; const cy = (top + bottom) / 2;
    let dx = p.x - cx; let dy = p.y - cy;
    if (!p.vis) { dx = -dx; dy = -dy; }
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = -1;
    const hx = (w / 2 - M) / Math.max(1e-6, Math.abs(dx)); const hy = ((bottom - top) / 2) / Math.max(1e-6, Math.abs(dy));
    const k = Math.min(hx, hy);
    x = cx + dx * k; y = cy + dy * k;
    const len = Math.hypot(dx, dy); const ux = dx / len; const uy = dy / len;
    leader = [x + ux * 12, y + uy * 12, x + ux * 26, y + uy * 26];
  }
  // under a panel (the inset, the legend, a card): just outside it, on the
  // side facing the middle, a leader pointing in under it
  const o = (obs || []).find((r) => r.x1 - r.x0 <= w * 0.5 && x >= r.x0 - 12 && x <= r.x1 + 12 && y >= r.y0 - 12 && y <= r.y1 + 12);
  if (o) {
    const up = (o.y0 + o.y1) / 2 > h / 2;
    y = up ? o.y0 - 18 : o.y1 + 18;
    x = Math.min(Math.max(x, M), w - M);
    const dir = up ? 1 : -1;
    leader = [x, y + dir * 12, x, y + dir * 24];
  }
  return leader ? { x, y, leader } : null;
}

/**
 * placeNavLabels(o) — THE TITLES OF SEMANTIC ZOOM (CN-23, 2026-12-06). PURE.
 * Each title is a small box joined to its dot by a leader line, placed in one
 * of eight spots around the dot (right, left, the four diagonals, above,
 * below; the previous spot first, so titles do not shuffle while the map
 * moves). A box never overlaps another box, a reserved rect (the answer's
 * numbers and titles, the domain names, the panels), any other titled dot,
 * the window's edge, or a reserved line (the answer's links); its leader
 * never runs through another box. A title with no free spot is simply not
 * drawn (its dot stays; the card says the title on hover or focus). At most
 * `budget` titles. A uniform grid keeps it linear in practice.
 *   o = { cands: [{ id, x, y, w, h }] in PRIORITY order, reserved: [rects],
 *         lines: [[x1,y1,x2,y2]], width, height, budget, prev: { [id]: spot }, margin }
 * → { placed: [{ id, x, y, bx, by, w, h, spot, leader: [x1,y1,x2,y2] }], prev, skipped }
 */
export const NAV_LEADER_PX = 12;
export function placeNavLabels(o) {
  const opt = o || {};
  const W = +opt.width || 0; const H = +opt.height || 0; const m = opt.margin == null ? 4 : +opt.margin;
  const budget = Number.isInteger(opt.budget) ? opt.budget : 40;
  const lines = (opt.lines || []).filter((l) => Array.isArray(l) && l.length === 4);
  const prevIn = opt.prev || {};
  const CELL = 64;
  const grid = new Map();
  const key = (cx, cy) => cx + ',' + cy;
  const add = (r) => {
    for (let cx = Math.floor(r.x0 / CELL); cx <= Math.floor(r.x1 / CELL); cx++) for (let cy = Math.floor(r.y0 / CELL); cy <= Math.floor(r.y1 / CELL); cy++) {
      const k = key(cx, cy); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r);
    }
  };
  const hits = (r) => {
    for (let cx = Math.floor(r.x0 / CELL); cx <= Math.floor(r.x1 / CELL); cx++) for (let cy = Math.floor(r.y0 / CELL); cy <= Math.floor(r.y1 / CELL); cy++) {
      const list = grid.get(key(cx, cy)); if (!list) continue;
      for (const b of list) if (rectsOverlap(r, b)) return true;
    }
    return false;
  };
  for (const r of opt.reserved || []) if (r && isFinite(r.x0)) add(r);
  const cands = (opt.cands || []).filter((c) => c && isFinite(c.x) && isFinite(c.y) && c.w > 0 && c.h > 0);
  // every candidate's dot is kept clear of other titles once it is titled
  const placed = []; const boxes = []; const prev = {}; let skipped = 0;
  const L = NAV_LEADER_PX;
  for (const c of cands) {
    if (placed.length >= budget) { skipped++; continue; }
    const { w, h } = c;
    const spots = [
      [c.x + L, c.y - h / 2], [c.x - L - w, c.y - h / 2],
      [c.x + L * 0.7, c.y - L * 0.7 - h], [c.x + L * 0.7, c.y + L * 0.7], [c.x - L * 0.7 - w, c.y - L * 0.7 - h], [c.x - L * 0.7 - w, c.y + L * 0.7],
      [c.x - w / 2, c.y - L - h], [c.x - w / 2, c.y + L],
    ];
    const order = spots.map((_, i) => i);
    const p = prevIn[c.id];
    if (Number.isInteger(p) && p >= 0 && p < spots.length) { order.splice(order.indexOf(p), 1); order.unshift(p); }
    const dot = sq(c.x, c.y, DOT_PX);
    if (hits(dot)) { skipped++; continue; } // its dot is under another title or a reserved mark
    let got = null;
    for (const si of order) {
      const [x0, y0] = spots[si];
      const r = { x0, y0, x1: x0 + w, y1: y0 + h };
      if (r.x0 < m || r.y0 < m || r.x1 > W - m || r.y1 > H - m) continue;
      if (hits(r)) continue;
      if (lines.some((l) => segmentHitsRect(l[0], l[1], l[2], l[3], r))) continue;
      const [ex, ey] = nearestOnRect(c.x, c.y, r);
      if (boxes.some((b) => segmentHitsRect(c.x, c.y, ex, ey, b))) continue;
      got = { r, si, leader: [c.x, c.y, ex, ey] };
      break;
    }
    if (!got) { skipped++; continue; }
    add(got.r); add(dot); boxes.push(got.r);
    prev[c.id] = got.si;
    placed.push({ id: c.id, x: c.x, y: c.y, bx: got.r.x0, by: got.r.y0, w, h, spot: got.si, leader: got.leader });
  }
  return { placed, prev, skipped };
}

/** Every overlap the nav labels must never have, for tests: [{ kind, a, b }]. */
export function navLabelFaults(placed, reserved) {
  const out = [];
  const box = (p) => ({ x0: p.bx, y0: p.by, x1: p.bx + p.w, y1: p.by + p.h });
  for (let i = 0; i < placed.length; i++) {
    const a = box(placed[i]);
    for (let j = i + 1; j < placed.length; j++) {
      if (rectsOverlap(a, box(placed[j]))) out.push({ kind: 'title-title', a: placed[i].id, b: placed[j].id });
      if (rectsOverlap(a, sq(placed[j].x, placed[j].y, DOT_PX))) out.push({ kind: 'title-dot', a: placed[i].id, b: placed[j].id });
      if (rectsOverlap(box(placed[j]), sq(placed[i].x, placed[i].y, DOT_PX))) out.push({ kind: 'title-dot', a: placed[j].id, b: placed[i].id });
    }
    for (const r of reserved || []) if (rectsOverlap(a, r)) out.push({ kind: 'title-reserved', a: placed[i].id });
  }
  return out;
}
