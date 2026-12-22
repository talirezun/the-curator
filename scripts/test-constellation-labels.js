#!/usr/bin/env node
/**
 * test-constellation-labels.js — OFFLINE (T7, CN-18). Where the Map's
 * words go: shared/constellation/labels.js, proven ON GEOMETRY.
 *
 *   §1  the primitives against hand-checked answers (rect overlap, a segment
 *       through a rect — and one that only grazes an edge — distances)
 *   §2  200 seeded answers of four kinds (q1-like tight clusters, q2-like
 *       answers around much-linked pages with lines through the middle,
 *       q3-like paths, and the still drawing through viz.js) — ZERO
 *       label–label, label–badge, label–line and label–landmark
 *       intersections, every title within its leader distance; and the
 *       answer is not "hide everything": most titles are shown
 *   §3  a DUMB CROSS-CHECK: an independent brute-force sampler (points along
 *       every line, every rect's corners) finds no title it should not
 *   §4  badges: on their dot, moved to a ring spot only by another badge;
 *       domain names hidden wherever they would sit on the answer
 *   §5  stability: the same input with `prev` gives the same places; adding
 *       pages later does not move the earlier badges
 */
import { placeLabels, placementFaults, rectsOverlap, segmentHitsRect, pointRectDistance, MAX_LEADER_PX, BADGE_PX, edgePlace, boxClearOf, labelBudget, LABEL_BUDGET, badgeFaults, badgeSpots, edgeFlipRoom, EDGE_FLIP_PX, placeNames, nameSlide, NAME_GAP } from '../src/public/next/shared/constellation/labels.js';
import { constellationFlatLayout } from '../src/public/next/shared/viz.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const W = 904; const H = 900;
const PANELS = [{ x0: 0, y0: 0, x1: W, y1: 64 }, { x0: 16, y0: H - 72, x1: 560, y1: H - 14 }, { x0: W - 212, y0: H - 150, x1: W - 16, y1: H - 14 }];

console.log('§1 the primitives');
{
  const r = { x0: 10, y0: 10, x1: 20, y1: 20 };
  ok(rectsOverlap(r, { x0: 15, y0: 15, x1: 30, y1: 30 }) && !rectsOverlap(r, { x0: 20, y0: 10, x1: 30, y1: 20 }), 'rectsOverlap: overlap yes, touching edges no');
  ok(segmentHitsRect(0, 15, 30, 15, r), 'a line straight through the rect hits it');
  ok(!segmentHitsRect(0, 10, 30, 10, r), 'a line along the top edge only grazes it');
  ok(!segmentHitsRect(0, 0, 9, 30, r), 'a line passing beside it misses');
  ok(segmentHitsRect(12, 12, 14, 14, r), 'a segment wholly inside hits');
  ok(segmentHitsRect(0, 0, 30, 30, r), 'a diagonal through hits');
  ok(!segmentHitsRect(0, 30, 9, 21, r), 'a diagonal near a corner misses');
  ok(pointRectDistance(5, 15, r) === 5 && pointRectDistance(15, 15, r) === 0, 'pointRectDistance');
}

function scenario(kind, seed) {
  const R = rng(seed);
  const items = []; const lines = [];
  const word = () => { const n = 6 + Math.floor(R() * 26); return n * 6.8 + 10; };
  if (kind === 'q1') {
    const cx = 250 + R() * 400; const cy = 250 + R() * 350;
    const k = 5 + Math.floor(R() * 5);
    for (let i = 0; i < k; i++) items.push({ id: 'q' + i, x: cx + (R() - 0.5) * 260, y: cy + (R() - 0.5) * 200, w: word(), h: 20, badge: true });
    for (let i = 0; i < 4; i++) items.push({ id: 'v' + i, x: cx + (R() - 0.5) * 300, y: cy + (R() - 0.5) * 240, w: word() + 20, h: 20, badge: false });
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) if (R() < 0.3) lines.push([items[i].x, items[i].y, items[j].x, items[j].y]);
  } else if (kind === 'q2') {
    const hub = { x: 380 + R() * 140, y: 380 + R() * 140 };
    items.push({ id: 'q0', ...hub, w: word(), h: 20, badge: true });
    for (let i = 1; i < 8; i++) { const a = R() * Math.PI * 2; const d = 90 + R() * 280; items.push({ id: 'q' + i, x: hub.x + Math.cos(a) * d, y: hub.y + Math.sin(a) * d, w: word(), h: 20, badge: true }); lines.push([hub.x, hub.y, items[i].x, items[i].y]); }
    for (let i = 0; i < 6; i++) { const a = R() * Math.PI * 2; const d = 60 + R() * 300; items.push({ id: 'v' + i, x: hub.x + Math.cos(a) * d, y: hub.y + Math.sin(a) * d, w: word() + 20, h: 20, badge: false }); lines.push([hub.x, hub.y, items[items.length - 1].x, items[items.length - 1].y]); }
  } else {
    let x = 140 + R() * 120; let y = 160 + R() * 500;
    const k = 5 + Math.floor(R() * 5);
    for (let i = 0; i < k; i++) { items.push({ id: 'q' + i, x, y, w: word(), h: 20, badge: true }); const nx = x + 60 + R() * 70; const ny = Math.max(120, Math.min(780, y + (R() - 0.5) * 220)); if (i + 1 < k) lines.push([x, y, nx, ny]); x = nx; y = ny; }
  }
  for (const it of items) { it.x = Math.max(30, Math.min(W - 30, it.x)); it.y = Math.max(90, Math.min(H - 160, it.y)); }
  const landmarks = [];
  for (let i = 0; i < 4; i++) landmarks.push({ id: 'd' + i, x: 80 + R() * (W - 160), y: 100 + R() * (H - 260), w: 90 + R() * 60, h: 18 });
  return { items, lines, landmarks };
}

// lines must follow clamped positions: rebuild from item pairs where needed
function fixLines(sc) {
  // the generator's lines use pre-clamp coordinates; clamp endpoints the same way (still valid lines on screen)
  sc.lines = sc.lines.map((l) => [Math.max(30, Math.min(W - 30, l[0])), Math.max(90, Math.min(H - 160, l[1])), Math.max(30, Math.min(W - 30, l[2])), Math.max(90, Math.min(H - 160, l[3]))]);
  return sc;
}

/** The independent sampler: points along each line, inside each shown title. */
function bruteFaults(res, lines) {
  const out = [];
  const shown = res.items.filter((i) => !i.hidden).map((i) => ({ id: i.id, x0: i.tx + 0.6, y0: i.ty + 0.6, x1: i.tx + i.w - 0.6, y1: i.ty + i.h - 0.6 }));
  const inside = (r, x, y) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
  const over = new Set(res.items.filter((i) => i.overLine).map((i) => i.id)); // round V: the last resort, said by the result
  for (const r of shown) {
    if (!over.has(r.id)) for (const l of lines) for (let t = 0; t <= 1.0001; t += 1 / 400) if (inside(r, l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t)) { out.push(['line', r.id]); break; }
    for (const s of shown) if (s !== r) for (const [x, y] of [[s.x0, s.y0], [s.x1, s.y0], [s.x0, s.y1], [s.x1, s.y1], [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2]]) if (inside(r, x, y)) { out.push(['label', r.id, s.id]); break; }
    for (const b of res.items) if (b.badge) for (const [x, y] of [[b.bx, b.by], [b.bx - 9, b.by - 9], [b.bx + 9, b.by + 9], [b.bx - 9, b.by + 9], [b.bx + 9, b.by - 9]]) if (inside(r, x, y)) { out.push(['badge', r.id, b.id]); break; }
    for (const m of res.landmarks) if (!m.hidden) for (const [x, y] of [[m.x0, m.y0], [m.x1, m.y1], [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2], [m.x0, m.y1], [m.x1, m.y0]]) if (inside(r, x, y)) { out.push(['landmark', r.id, m.id]); break; }
  }
  return out;
}

console.log('§2 200 seeded answers, zero forbidden intersections');
{
  const kinds = ['q1', 'q2', 'q3'];
  let faults = []; let brute = []; let titles = 0; let shown = 0; let far = 0;
  for (let s = 0; s < 150; s++) {
    const kind = kinds[s % 3];
    const sc = fixLines(scenario(kind, 1000 + s));
    const res = placeLabels({ items: sc.items, lines: sc.lines, obstacles: PANELS, landmarks: sc.landmarks, width: W, height: H });
    const f = placementFaults(res, sc.lines, PANELS);
    if (f.length) faults.push({ s, kind, f: f.slice(0, 3) });
    const b = bruteFaults(res, sc.lines);
    if (b.length) brute.push({ s, kind, b: b.slice(0, 3) });
    for (const it of res.items) { titles++; if (!it.hidden) { shown++; if (pointRectDistance(it.bx, it.by, { x0: it.tx, y0: it.ty, x1: it.tx + it.w, y1: it.ty + it.h }) > MAX_LEADER_PX) far++; } }
  }
  // the still drawing: 50 answers through viz.js's own layout
  for (let s = 0; s < 50; s++) {
    const R = rng(5000 + s);
    const nodes = []; const edges = [];
    const k = 4 + Math.floor(R() * 6);
    for (let i = 0; i < k; i++) nodes.push({ id: 'n' + i, x: R(), y: R(), kind: 'quoted', n: i + 1, title: 'Notes on page ' + 'x'.repeat(Math.floor(R() * 20)) + i, colour: '#B6D431', unlinked: R() < 0.2 });
    for (let i = 0; i < 3; i++) nodes.push({ id: 'v' + i, x: R(), y: R(), kind: 'via', title: 'via Brewery ' + i, colour: '#B6D431' });
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) if (R() < 0.3) edges.push(['n' + i, 'n' + j, 1]);
    for (let i = 0; i < 3; i++) edges.push(['n0', 'v' + i, 0.6]);
    const L = constellationFlatLayout({ width: W, height: H, view: 'answer', nodes, edges, box: { x0: 40, y0: 90, x1: W - 40, y1: H - 90 }, obstacles: PANELS, landmarks: [{ id: 'f', label: 'Fermentation', x: W / 2, y: H / 2, colour: '#B6D431' }] });
    const res = { items: L.placed.items, landmarks: L.marks.map((m) => ({ id: m.id, x0: m.x - m.w / 2, y0: m.y - m.h / 2, x1: m.x + m.w / 2, y1: m.y + m.h / 2, hidden: m.hidden })) };
    const f = placementFaults(res, L.lines, PANELS);
    if (f.length) faults.push({ s, kind: 'still', f: f.slice(0, 3) });
    const b = bruteFaults(res, L.lines);
    if (b.length) brute.push({ s, kind: 'still', b: b.slice(0, 3) });
    for (const it of res.items) { titles++; if (!it.hidden) shown++; }
  }
  ok(faults.length === 0, '200 answers (q1 clusters, q2 much-linked middles, q3 paths, the still drawing): no label–label, label–badge, label–line or label–landmark intersection', faults.slice(0, 3));
  ok(far === 0, 'every shown title within ' + MAX_LEADER_PX + ' px of its badge', far);
  ok(shown / titles >= 0.8, 'not "hide everything": ' + shown + ' of ' + titles + ' titles shown (' + Math.round(100 * shown / titles) + '%)', { shown, titles });
  ok(brute.length === 0, '§3 the independent brute-force sampler agrees: nothing over a line, a title, a badge or a shown domain name', brute.slice(0, 3));
}

console.log('§4 badges and domain names');
{
  const res = placeLabels({ items: [{ id: 'a', x: 300, y: 300, w: 80, h: 20, badge: true }, { id: 'b', x: 304, y: 302, w: 80, h: 20, badge: true }], width: W, height: H });
  const a = res.items[0]; const b = res.items[1];
  ok(a.bx === 300 && a.by === 300, 'the first badge sits on its dot');
  ok(Math.hypot(b.bx - 304, b.by - 302) > 0 && !rectsOverlap({ x0: a.bx - 10, y0: a.by - 10, x1: a.bx + 10, y1: a.by + 10 }, { x0: b.bx - 10, y0: b.by - 10, x1: b.bx + 10, y1: b.by + 10 }), 'a badge whose dot is taken moves to a ring spot, never on the other badge');
  ok(b.leaders.length >= 1 && b.leaders[0][0] === 304 && b.leaders[0][1] === 302, 'and is joined to its own dot by a leader line', b.leaders);
  const lm = placeLabels({ items: [{ id: 'a', x: 300, y: 300, w: 80, h: 20, badge: true }], landmarks: [{ id: 'over', x: 300, y: 300, w: 120, h: 18 }, { id: 'clear', x: 700, y: 700, w: 120, h: 18 }], width: W, height: H });
  ok(lm.landmarks.find((l) => l.id === 'over').hidden === true, 'a domain name over a quoted page is hidden (CN-18)');
  ok(lm.landmarks.find((l) => l.id === 'clear').hidden === false, 'a domain name clear of the answer stays');
  const crowd = placeLabels({ items: [{ id: 'a', x: 300, y: 300, w: 2000, h: 20, badge: true }], width: W, height: H });
  ok(crowd.items[0].hidden === false && crowd.items[0].short === true && crowd.items[0].w < 2000 && crowd.items[0].w <= W - 8, 'round V: a quoted title wider than the window is SHORTENED to the room (ellipsis), never left out', crowd.items[0]);
  const none = placeLabels({ items: [{ id: 'a', x: 300, y: 300, w: 2000, h: 20, badge: true }], obstacles: [{ x0: 0, y0: 0, x1: W, y1: H }], width: W, height: H });
  ok(none.items[0].hidden === true, 'a title with no free place at all is hidden — never drawn over a panel; the badge stays', none.items[0]);
  ok(BADGE_PX === 20, 'badge size 20 px');
}

console.log('§4b round V (item 1): every quoted page carries its title when there is room');
{
  // a dense answer: 12 quoted pages in a tight cluster with long titles, a web of link lines between them
  const R = rng(4242);
  let missing = 0; let total = 0; let overLineOnly = 0;
  for (let s = 0; s < 60; s++) {
    const items = []; const lines = [];
    for (let i = 0; i < 12; i++) items.push({ id: 'q' + (i + 1), x: 380 + R() * 150, y: 330 + R() * 150, w: 70 + Math.floor(R() * 150), h: 20, badge: true });
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (R() < 0.35) lines.push([items[i].x, items[i].y, items[j].x, items[j].y]);
    const res = placeLabels({ items, lines, obstacles: PANELS, width: W, height: H });
    for (const it of res.items) { total++; if (it.hidden) missing++; if (it.overLine) overLineOnly++; }
    const f = placementFaults(res, lines, PANELS);
    ok(f.length === 0, 'dense answer ' + s + ': no forbidden overlap (label, badge, panel, far)', f.slice(0, 2));
    for (const it of res.items) if (!it.hidden) ok(it.w >= 56 - 1e-9 && it.w <= items.find((x) => x.id === it.id).w, 'dense ' + s + ' ' + it.id + ': a shown title is between MIN_TITLE_PX and its own width');
  }
  ok(missing === 0, 'dense worlds: ' + total + ' quoted titles, ' + missing + ' left out (' + overLineOnly + ' placed over a faint link as the last resort)', { missing, total });
}

console.log('§4c round V: with a link line through every free place, the title is drawn over a faint line (the last resort) — never left out');
{
  const lines = []; for (let y = 70; y < H - 80; y += 12) lines.push([0, y, W, y]);
  const res = placeLabels({ items: [{ id: 'q1', x: 450, y: 450, w: 120, h: 20, badge: true }], lines, obstacles: PANELS, width: W, height: H });
  ok(res.items[0].hidden === false && res.items[0].overLine === true, '★ a quoted title with no line-free place is drawn over a link (flagged overLine)', res.items[0]);
  const strict = placeLabels({ items: [{ id: 'q1', x: 450, y: 450, w: 120, h: 20, badge: true }], lines: [[0, 1000, 5, 1000]], obstacles: PANELS, width: W, height: H });
  ok(strict.items[0].overLine !== true && !strict.items[0].hidden, 'CONTROL: with room clear of the lines it is NOT drawn over one');
  const via = placeLabels({ items: [{ id: 'v1', x: 450, y: 450, w: 120, h: 20, badge: false }], lines, obstacles: PANELS, width: W, height: H });
  ok(via.items[0].hidden === true, 'a via page\'s words keep the strict rule (never over a line): only a QUOTED page is promised its title');
}

console.log('§5 stability');
{
  const sc = fixLines(scenario('q1', 77));
  const r1 = placeLabels({ items: sc.items, lines: sc.lines, obstacles: PANELS, landmarks: sc.landmarks, width: W, height: H });
  const r2 = placeLabels({ items: sc.items, lines: sc.lines, obstacles: PANELS, landmarks: sc.landmarks, width: W, height: H, prev: r1.prev });
  ok(JSON.stringify(r1.items) === JSON.stringify(r2.items), 'the same input with its prev gives the same places');
  const first = sc.items.slice(0, 4);
  const early = placeLabels({ items: first, lines: [], width: W, height: H });
  const later = placeLabels({ items: sc.items, lines: [], width: W, height: H, prev: early.prev });
  const moved = first.filter((it, k) => early.items[k].bx !== later.items[k].bx || early.items[k].by !== later.items[k].by);
  ok(moved.length === 0, 'quoting more pages later never moves the earlier badges (T7b)', moved);
}

console.log('§ edgePlace — no quoted number is ever hidden or covered (integration)');
{
  const W0 = 900; const H0 = 900;
  const band = { x0: -4, y0: -4, x1: 904, y1: 80 };    // the host's head band across the top
  const legend = { x0: 4, y0: 840, x1: 572, y1: 898 }; // a wide legend along the bottom
  const inset = { x0: 700, y0: 766, x1: 900, y1: 898 }; // the whole-brain inset
  const obs = [band, legend, inset];
  ok(edgePlace({ x: 450, y: 400, vis: true }, W0, H0, obs) === null, 'a dot in view and under no panel keeps its number on it (null)');
  const far = edgePlace({ x: 1400, y: 400, vis: true }, W0, H0, obs);
  ok(far && far.x <= W0 - 30 && far.x >= W0 - 31 && Math.abs(far.y - 400) < 60, '★ a page off the right edge: its number on the right edge, toward it', far);
  ok(far && far.leader[2] > far.leader[0], 'its leader points on, outward', far && far.leader);
  const up = edgePlace({ x: 450, y: -300, vis: true }, W0, H0, obs);
  ok(up && up.y >= band.y1 + 14, '★ a page above the view: below the head band, never under it', up);
  const behind = edgePlace({ x: 800, y: 450, vis: false }, W0, H0, obs);
  ok(behind && behind.x < 450, 'behind the camera the direction is flipped', behind);
  const under = edgePlace({ x: 790, y: 830, vis: true }, W0, H0, obs);
  ok(under && under.y < inset.y0 && !rectsOverlap({ x0: under.x - 10, y0: under.y - 10, x1: under.x + 10, y1: under.y + 10 }, inset), '★ a dot under the inset: the number just above it, uncovered', under);
  const low = edgePlace({ x: 790, y: 1600, vis: true }, W0, H0, obs);
  ok(low && !rectsOverlap({ x0: low.x - 10, y0: low.y - 10, x1: low.x + 10, y1: low.y + 10 }, inset) && low.y < legend.y0, '★ a page below the view whose edge spot is under the inset: moved clear of it too', low);
  // a property over many points: whatever the projection, the number lands in the stage and under no panel
  let bad = 0;
  for (let i = 0; i < 2000; i++) {
    const pt = { x: -800 + ((i * 37) % 2600), y: -800 + ((i * 53) % 2600), vis: i % 7 !== 0 };
    const r = edgePlace(pt, W0, H0, obs);
    const at = r ? { x: r.x, y: r.y } : pt;
    const box = { x0: at.x - 10, y0: at.y - 10, x1: at.x + 10, y1: at.y + 10 };
    if (at.x < 0 || at.x > W0 || at.y < 0 || at.y > H0 || obs.some((o) => rectsOverlap(box, o))) bad++;
  }
  ok(bad === 0, '★ 2,000 projections: every number lands inside the stage and under no panel', bad);
}

console.log('§ boxClearOf — the still drawing keeps clear of an open popover');
{
  const box = { x0: 40, y0: 90, x1: 860, y1: 810 };
  const tip = { x0: 520, y0: 80, x1: 880, y1: 300 };   // the tier line's ⓘ, top right
  const b = boxClearOf(box, [tip]);
  ok(!rectsOverlap(b, tip), '★ the box no longer reaches under the open ⓘ', b);
  ok((b.x1 - b.x0) * (b.y1 - b.y0) >= 0.6 * (box.x1 - box.x0) * (box.y1 - box.y0), 'it gives up the cheaper side (most of the drawing stays)', b);
  ok(JSON.stringify(boxClearOf(box, [{ x0: 0, y0: 820, x1: 900, y1: 900 }])) === JSON.stringify(box), 'CONTROL: a panel outside the box changes nothing');
}

console.log('§ labelBudget — many quoted pages (CN-20)');
{
  const few = labelBudget([1, 2, 3].map((n) => ({ n, linksIn: 0 })));
  ok(few.size === 3, 'within the budget every quoted page carries its title');
  const list = Array.from({ length: 46 }, (_, i) => ({ n: i + 1, linksIn: i === 40 ? 500 : i === 30 ? 300 : i % 7 }));
  const t = labelBudget(list);
  ok(t.size === LABEL_BUDGET, '★ 46 quoted pages: exactly the budget carries titles (' + LABEL_BUDGET + ')', t.size);
  ok([1, 2, 3, 4, 5, 6, 7, 8].every((n) => t.has(n)), '★ the first-cited pages come first (the answer\'s own order)', [...t]);
  ok(t.has(41) && t.has(31), '★ then the most linked-to of the rest', [...t]);
  ok(JSON.stringify([...labelBudget(list.slice().reverse())].sort((a, b) => a - b)) === JSON.stringify([...t].sort((a, b) => a - b)), 'the same whatever order it is given');
  // no overlaps with many quoted pages: a 50-badge cluster placed with the budget
  const items = []; const seed = (k) => (Math.sin(k * 12.9898) * 43758.5453) % 1;
  const tb = labelBudget(Array.from({ length: 50 }, (_, i) => ({ n: i + 1, linksIn: i % 5 })));
  for (let i = 0; i < 50; i++) { const x = 300 + Math.abs(seed(i + 1)) * 400; const y = 200 + Math.abs(seed(i + 99)) * 400; const has = tb.has(i + 1); items.push({ id: 'q' + (i + 1), n: i + 1, x, y, w: has ? 140 : 0, h: 20, badge: true }); }
  const res = placeLabels({ items, lines: [], obstacles: [], landmarks: [], width: 1000, height: 800, prev: {} });
  const faults = placementFaults({ items: res.items, landmarks: res.landmarks }, [], []);
  ok(faults.length === 0, '★ 50 quoted pages with the budget: no title overlaps another title, a number or an edge', faults.slice(0, 3));
}

console.log('§6 numbers never under a panel, never on another number (fix round 4: F1, F9)');
{
  const inWin = (it, w, h) => it.bx - 11 >= 0 && it.by - 11 >= 0 && it.bx + 11 <= w && it.by + 11 <= h;
  // a dot clear of every panel keeps its number ON the dot (control)
  const clear = placeLabels({ items: [{ id: 'q1', x: 450, y: 400, w: 0, h: 20, badge: true }], obstacles: PANELS, width: W, height: H });
  ok(clear.items[0].bx === 450 && clear.items[0].by === 400, 'CONTROL: a number whose dot is under no panel sits on its dot');
  // a dot under the legend: the number moves off the panel, joined by a leader
  const under = placeLabels({ items: [{ id: 'q1', x: 200, y: H - 40, w: 0, h: 20, badge: true }], obstacles: PANELS, width: W, height: H });
  ok(badgeFaults(under.items, PANELS).length === 0 && under.items[0].leaders.length === 1, '★ a dot under the legend: its number beside the panel, never on it, with a leader to the dot', under.items[0]);
  // 60 dots on ONE spot (the whole brain far away): every number apart, all in the window
  const pile = Array.from({ length: 60 }, (_, i) => ({ id: 'q' + (i + 1), x: 452, y: 451, w: 0, h: 20, badge: true }));
  const pr = placeLabels({ items: pile, obstacles: PANELS, width: W, height: H });
  ok(badgeFaults(pr.items, PANELS).length === 0, '★ 60 numbers whose dots are on one spot: no number on another, none under a panel', badgeFaults(pr.items, PANELS).slice(0, 3));
  ok(pr.items.every((it) => inWin(it, W, H)), '★ and every one inside the window');
  // 2,000 seeded crowds against the panels, a band and a breadcrumb bar
  const R = rng(4242); let bad = 0; let outsideN = 0; let worst = null;
  const obs = PANELS.concat([{ x0: 12, y0: 70, x1: 380, y1: 104 }]);
  for (let s = 0; s < 2000; s++) {
    const k = 8 + Math.floor(R() * 52);
    const cx = R() * W; const cy = R() * H; const spread = 4 + R() * 400;
    const its = Array.from({ length: k }, (_, i) => ({ id: 'q' + (i + 1), x: cx + (R() - 0.5) * spread, y: cy + (R() - 0.5) * spread, w: 0, h: 20, badge: true }));
    const res = placeLabels({ items: its, obstacles: obs, width: W, height: H });
    const f = badgeFaults(res.items, obs);
    if (f.length) { bad++; worst = worst || { s, f: f.slice(0, 2) }; }
    outsideN += res.items.filter((it) => !inWin(it, W, H)).length;
  }
  ok(bad === 0, '★ 2,000 crowds of 8–60 numbers anywhere (under panels too): no number under a panel or on another number', worst);
  ok(outsideN === 0, '★ and every number inside the window', outsideN);
  ok(badgeSpots()[0][0] === 0 && badgeSpots()[0][1] === 0 && badgeSpots().length > 500, 'the spots: on the dot first, then outward');
}

console.log('\n§9 near the right edge a title flips left (Ask redesign, 2026-12-06)');
{
  const one = (x, w, obstacles) => placeLabels({ items: [{ id: 'q1', x, y: 400, w, h: 20, badge: true }], obstacles: obstacles || [], width: W, height: H }).items[0];
  // 160 px of title; right of the badge needs bx + 14 + 160 ≤ W − 4 − room
  const w = 160; const room = edgeFlipRoom(w);
  ok(room === Math.max(EDGE_FLIP_PX, 24), 'the room is the larger of 16 px and 15% of the title', room);
  const far = one(300, w);
  ok(!far.hidden && far.tx > far.bx, 'CONTROL: away from the edge the title sits to the right of its number', far);
  // it would FIT on the right (inside the window) but with less than `room` to spare
  const x = W - 4 - 14 - w - Math.floor(room / 2);
  const near = one(x, w);
  ok(x + 14 + w <= W - 4, 'CONTROL: the right spot is inside the window (the old rule took it)');
  ok(!near.hidden && near.tx + near.w <= near.bx, '★ within the room of the right edge, the title flips to the left of its number', near);
  ok(near.tx + near.w <= W - 4 - room, '★ and the flipped title ends a full room clear of the edge', near.tx + near.w);
  // the left side is blocked: the right spot is still used (never hidden for this rule alone)
  const blocked = one(x, w, [{ x0: 0, y0: 0, x1: x - 12, y1: H }]);
  ok(!blocked.hidden && blocked.tx > blocked.bx && blocked.tx + blocked.w <= W - 4, '★ left blocked: the right spot inside the window is still used, not hidden', blocked);
  // the 200 seeded answers of §2 stay clean with the rule (no new fault from the reordering)
  const R = rng(99); let faults = 0; let rightTight = 0;
  for (let s = 0; s < 200; s++) {
    const its = Array.from({ length: 6 + Math.floor(R() * 8) }, (_, i) => ({ id: 'q' + i, x: W - 40 - R() * 260, y: 90 + R() * (H - 260), w: 60 + Math.floor(R() * 160), h: 20, badge: true }));
    const res = placeLabels({ items: its, obstacles: PANELS, width: W, height: H });
    faults += placementFaults(res, [], PANELS).length;
    for (const it of res.items) if (!it.hidden && it.tx > it.bx && it.tx + it.w > W - 4 - edgeFlipRoom(it.w)) rightTight++;
  }
  ok(faults === 0, '★ 200 crowds by the right edge: no placement fault', faults);
  ok(rightTight < 20, 'and a title tight on the right edge is the exception (left was full)', rightTight);
}

console.log('§names (S2, owner 2026-12-22): a domain\'s name under its cloud, never on another name');
{
  const W = 868; const H = 808; const PAN = [{ x0: 0, y0: 0, x1: 868, y1: 100 }, { x0: 660, y0: 630, x1: 868, y1: 760 }, { x0: 5, y0: 770, x1: 780, y1: 808 }];
  const boxOf = (n, y) => ({ x0: n.x - n.w / 2, y0: y - n.h / 2, x1: n.x + n.w / 2, y1: y + n.h / 2 });
  const one = placeNames([{ x: 300, low: 400, high: 200, w: 100, h: 34 }], { width: W, height: H, obstacles: PAN });
  ok(one[0] - 17 === 400 + NAME_GAP, 'one cloud: the name\'s box starts ' + NAME_GAP + ' px under its lowest page', one);
  const two = placeNames([{ x: 300, low: 400, high: 200, w: 100, h: 34 }, { x: 330, low: 405, high: 260, w: 90, h: 34 }], { width: W, height: H, obstacles: PAN });
  ok(two[1] - 17 >= two[0] + 17, '★ two clouds one over the other (NIGHT SKY was hidden under OCEAN SCIENCE): both names, one below the other', two);
  const deep = placeNames([{ x: 300, low: 5000, high: -900, w: 100, h: 18 }], { width: W, height: H, obstacles: PAN });
  ok(deep[0] !== null && deep[0] + 9 <= 770, 'inside a cloud larger than the stage: the name stands at the foot of the stage, clear of the legend', deep);
  const up = placeNames([{ x: 760, low: 600, high: 400, w: 100, h: 34 }], { width: W, height: H, obstacles: PAN });
  ok(up[0] !== null && up[0] + 17 <= 630, 'a panel right under the cloud: the name gives way upwards, never under the panel', up);
  {
    const O = { width: W, height: H, obstacles: [] }; const n = (id, x, low) => ({ id, x, low, high: low - 100, w: 100, h: 34 });
    const run = (frames, f) => { const s = nameSlide(); let most = 0; let over = 0; let last = null; let end = null; let i = 0; for (let k = 0; k < frames; k++) { const list = f(k); const ys = s.place(list, O, k * 16); const lows = list.map((q) => q.low); if (last) ys.forEach((y, m) => { most = Math.max(most, Math.abs((y - last.ys[m]) - (lows[m] - last.lows[m]))); }); for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) if (Math.abs(list[a].x - list[b].x) < 86 && Math.abs(ys[a] - ys[b]) < 34) over++; last = { ys, lows }; end = { ys, want: placeNames(list, O), sliding: s.sliding }; i++; } return { most, over, end }; };
    const meet = run(160, (k) => [n('a', 300, 300), n('b', 460 - Math.min(k, 90), 302)]);
    ok(meet.most < 8 && meet.over === 0 && !meet.end.sliding && meet.end.ys.join() === meet.end.want.join(), '★ two clouds drift over each other: the lower name slides away (most ' + meet.most.toFixed(1) + ' px a frame), their words never meet, and then no frame is asked for', meet);
    const swap = run(80, (k) => [n('a', 300, 300 + k * 0.25), n('b', 310, 310)]);
    ok(swap.most < 1 && swap.over === 0, '★ two clouds whose lower edges pass each other by a few pixels: the names keep their order', swap);
    const follow = run(40, (k) => [n('a', 300, 100 + k * k * 0.3)]);
    ok(follow.most < 1e-9 && !follow.end.sliding, 'a name that follows its cloud, however fast, is where its cloud is', follow);
  }
  {
    // Release audit of v4.22.0: two names whose clouds end close together changed places every frame, for ever, and a
    // standing Map drew without end. Nothing moves here, so within two seconds no frame may be asked for, and what stands is
    // what stood in the first picture.
    const R2 = rng(11); let awake = 0; let moved = 0; let first = null;
    for (let s = 0; s < 6000; s++) {
      const list = Array.from({ length: 3 + Math.floor(R2() * 6) }, (_, i) => { const cy = 100 + R2() * 640; const r = 20 + R2() * 260; return { id: 'd' + i, x: 90 + R2() * 680, low: cy + r, high: cy - r, w: 60 + Math.floor(R2() * 80), h: 34 }; });
      const O2 = { width: W, height: H, obstacles: PAN }; const sl = nameSlide(); let ys = null; const was = sl.place(list, O2, 0);
      for (let k = 1; k <= 125; k++) ys = sl.place(list, O2, k * 16);
      if (sl.sliding) { awake++; first = first || list; }
      if (ys.join() !== was.join()) moved++;
    }
    ok(awake === 0, '★ 6,000 standing maps: every one comes to rest', { awake, first });
    ok(moved === 0, 'and shows what its first picture showed', moved);
    const sl = nameSlide(); const b = { id: 'b', x: 300, low: 304, high: 200, w: 100, h: 34 };
    sl.place([b], { width: W, height: H }, 0); sl.place([{ ...b, id: 'a', x: 208, low: 300 }, b], { width: W, height: H }, 16);
    const was = sl.sliding; sl.rest();
    ok(was === true && sl.sliding === false, 'and a Map that shows its still view asks for no frame of the names');
  }
  const R = rng(7); let faults = 0; let placed = 0; let all = 0; let over = 0;
  for (let s = 0; s < 400; s++) {
    const list = Array.from({ length: 2 + Math.floor(R() * 8) }, () => { const cy = 160 + R() * 480; const r = 20 + R() * 140; return { x: 90 + R() * 680, low: cy + r, high: cy - r, w: 60 + Math.floor(R() * 80), h: R() < 0.5 ? 34 : 18 }; });
    const ys = placeNames(list, { width: W, height: H, obstacles: PAN });
    list.forEach((n, i) => { all++; if (ys[i] === null) return; placed++; const b = boxOf(n, ys[i]);
      if (b.y0 < 0 || b.y1 > H || PAN.some((q) => rectsOverlap(b, q))) faults++;
      for (let j = i + 1; j < list.length; j++) if (ys[j] !== null && rectsOverlap(b, boxOf(list[j], ys[j]))) faults++;
      if (b.y0 < n.low && b.y1 > n.high && n.low + NAME_GAP + n.h < 620) over++; });
  }
  ok(faults === 0, '★ 400 crowded skies: no name on another name, on a panel or outside the stage', faults);
  ok(placed / all > 0.97, 'and hardly any name is left out (' + placed + ' of ' + all + ')');
  ok(over / all < 0.03, 'a name stands over its own cloud only where no room is left under it', over);
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
