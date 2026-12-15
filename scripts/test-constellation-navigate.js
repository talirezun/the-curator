#!/usr/bin/env node
/**
 * test-constellation-navigate.js — MOVING AROUND THE MAP (CN-23), the pure
 * rules on plain numbers (shared/constellation/navigate.js, labels.js
 * placeNavLabels, model.js NAV words). The browser suite
 * (e2e-constellation-navigate.mjs) proves the stage follows them.
 *
 *   · zoom toward the cursor: the point under the cursor keeps its pixel
 *     (a real perspective projection, 500 seeded cameras, ±0.01 px); a
 *     dumb cross-check: zooming about the TARGET instead moves it;
 *   · damping spends the whole wheel amount, all at once under reduced motion;
 *   · semantic zoom: none zoomed out, more titles as a cloud grows, every
 *     visible page close up; the selection and its links always candidates;
 *   · titles never overlap (300 seeded scenes, brute force), never cover a
 *     reserved rect or another titled dot, stay inside the stage and the budget;
 *   · neighbourhood = exactly the pages one link away; the arrow keys; the
 *     breadcrumb; the card never under the cursor or on its own dot;
 *   · A SMALL BRAIN (v4.19.0, F22): the size rule's table, continuous, falling
 *     with the pages, and exactly the old drawing from 500 pages up;
 *   · a page's first line; every new word passes the screen-word guard.
 */
import { NAV, FEW, fewGain, fewShare, fewLift, fewDotPx, roomAllowance, zoomAbout, wheelAmount, dampStep, clampZoom, pxPerUnit, labelAllowance, titleBudget, rankWithin, semanticCandidates, neighbourhood, nextInDirection, whereAmI, breadcrumb, placeCard, firstLine, shortTitle } from '../src/public/next/shared/constellation/navigate.js';
import { placeNavLabels, navLabelFaults, rectsOverlap } from '../src/public/next/shared/constellation/labels.js';
import * as W from '../src/public/next/shared/constellation/model.js';

let pass = 0; let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { fail++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
function section(t) { console.log('\n' + t); }
let seed = 1234567;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// a perspective camera looking from pos at target (up = +y), fov 55°, w × h px
function project(pt, pos, target, w = 900, h = 700, fov = 55) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const f = norm(sub(target, pos)); const r = norm(cross(f, [0, 1, 0])); const u = cross(r, f);
  const v = sub(pt, pos); const z = dot(v, f);
  const t = Math.tan((fov * Math.PI) / 360);
  return [w / 2 + (dot(v, r) / (z * t)) * (h / 2), h / 2 - (dot(v, u) / (z * t)) * (h / 2), z];
}

section('1 · zoom toward the cursor');
{
  let worst = 0; let control = 0;
  for (let i = 0; i < 500; i++) {
    const target = [rnd() * 400 - 200, rnd() * 200 - 100, rnd() * 400 - 200];
    const pos = [target[0] + rnd() * 800 - 400, target[1] + 50 + rnd() * 500, target[2] + 300 + rnd() * 600];
    // a point somewhere in front of the camera
    const a = [target[0] + rnd() * 200 - 100, target[1] + rnd() * 100 - 50, target[2] + rnd() * 200 - 100];
    const before = project(a, pos, target);
    if (before[2] <= 0) continue;
    const s = Math.exp(rnd() * 1.6 - 0.8);
    const z = zoomAbout(pos, target, a, s);
    const after = project(a, z.pos, z.target);
    worst = Math.max(worst, Math.hypot(after[0] - before[0], after[1] - before[1]));
    // the dumb way (about the target) moves the point
    const zt = zoomAbout(pos, target, target, s);
    const at = project(a, zt.pos, zt.target);
    control = Math.max(control, Math.hypot(at[0] - before[0], at[1] - before[1]));
  }
  ok(worst < 0.01, 'the point under the cursor keeps its pixel over 500 seeded cameras (worst ' + worst.toExponential(2) + ' px)', worst);
  ok(control > 20, 'cross-check: zooming about the target instead moves that point (up to ' + Math.round(control) + ' px)', control);
  const z = zoomAbout([0, 0, 100], [0, 0, 0], [10, 0, 0], 0.5);
  ok(Math.abs(Math.hypot(...z.pos.map((v, k) => v - z.target[k])) - 50) < 1e-9, 's = 0.5 halves the distance to the target');
  ok(wheelAmount(100, 0, false) > 0 && wheelAmount(-100, 0, false) < 0, 'wheel pulled toward you zooms out, pushed away zooms in');
  ok(Math.abs(wheelAmount(1e6, 0, false)) <= 0.9 && Math.abs(wheelAmount(-3, 1, false) - (-3 * 16 * NAV.wheelPerPx)) < 1e-12, 'one wild event is capped; lines count as 16 px');
  ok(Math.abs(wheelAmount(-10, 0, true)) > Math.abs(wheelAmount(-10, 0, false)), 'a trackpad pinch (ctrlKey) zooms more per pixel');
  ok(clampZoom(10, 0.1, 4, 7000) === 0.4 && clampZoom(100, 100, 4, 7000) === 70, 'the zoom stops at the nearest and farthest distance');
  ok(Math.abs(pxPerUnit(100, 55, 700) * 2 * 100 * Math.tan(55 * Math.PI / 360) - 700) < 1e-9, 'pixels per world unit at a depth');
}

section('2 · damping');
{
  let rem = -0.7; let frames = 0;
  while (Math.abs(rem) > 1e-4 && frames < 500) { rem -= rem * dampStep(16, NAV.tauMs, false); frames++; }
  ok(frames > 3 && frames < 60, 'a wheel tick is spent over a few frames (' + frames + ' at 60 fps), not at once and not forever', frames);
  ok(dampStep(16, NAV.tauMs, true) === 1, 'reduced motion: all at once, no glide');
  ok(dampStep(0, 75, false) > 0 && dampStep(1000, 75, false) < 1, 'a frame of 0 ms still moves; a long frame never overshoots');
}

section('3 · semantic zoom');
{
  ok(labelAllowance(100) === 0 && labelAllowance(NAV.titlesFromPx - 1) === 0, 'zoomed out: no page titles (domain names only)');
  let prev = -1; let mono = true;
  for (let r = NAV.titlesFromPx; r <= NAV.everyTitlePx; r += 20) { const a = labelAllowance(r); if (a < prev) mono = false; prev = a; }
  ok(mono && labelAllowance(NAV.everyTitlePx) === 1 && labelAllowance(5000) === 1, 'the share of pages with a title grows with the cloud on screen, to every page close up');
  ok(titleBudget(904, 900) <= NAV.titlesMax && titleBudget(300, 300) === NAV.titlesMin, 'the title budget follows the stage size, within its bounds');
  // a domain of 2,000 pages scattered on a 900 × 700 stage
  const N = 2000; const sx = new Float32Array(N); const sy = new Float32Array(N); const depth = new Float32Array(N).fill(500);
  const dom = new Uint16Array(N); const score = new Float64Array(N);
  for (let g = 0; g < N; g++) { sx[g] = 20 + rnd() * 860; sy[g] = 20 + rnd() * 660; score[g] = Math.floor(rnd() * 200); }
  const rank = rankWithin(dom, score, N);
  ok(rank.reduce((m, v) => Math.max(m, v), 0) === N - 1 && score[rank.indexOf(0)] === Math.max(...score), 'rankWithin: 0 is the most linked-to page of its domain');
  const at = (pxR, extra) => semanticCandidates({ N, sx, sy, depth, rank, dom, count: [N], pxRadius: () => pxR, width: 900, height: 700, ...(extra || {}) });
  const counts = [200, 300, 600, 1000, 1500].map((r) => at(r).length);
  ok(counts[0] === 0 && counts.every((c, i) => i === 0 || c >= counts[i - 1]) && counts[4] === N, 'candidates grow with zoom: ' + counts.join(' → '), counts);
  const top = at(300);
  ok(top.length >= 1 && top.every((c) => rank[c.g] < Math.ceil(labelAllowance(300) * N)), 'mid zoom: only the most linked-to pages', top.length);
  const always = new Set([1500, 1501]);
  const withSel = at(100, { always });
  ok(withSel.length === 2 && withSel.every((c) => always.has(c.g)), 'the selection and its links are candidates even zoomed out');
  ok(at(1500, { skip: new Set([0, 1, 2]) }).every((c) => c.g > 2), 'pages with their own label (quoted, via) are skipped');
  // CN-25.5: ONE label budget — quoted (placed first, skipped here) > selected > focus/hover > most linked
  const pick = new Set([1700, 1701, 1702]);
  const ranked = at(1500, { selected: pick, always: new Set([1600]) });
  ok(ranked.slice(0, 3).every((c) => pick.has(c.g)) && ranked[3].g === 1600, '★ the order: the selection first, then the focus/hover, then by importance', ranked.slice(0, 5).map((c) => c.g));
  ok(at(100, { selected: pick }).length === 3, 'selected pages are candidates even zoomed out');
  const off = at(1500, { allowanceScale: 0, selected: pick, always: new Set([1600]) });
  ok(off.length === 4 && off.every((c) => pick.has(c.g) || c.g === 1600), 'Titles off (allowance × 0): only the selection\'s and the focus\'s titles', off.length);
  ok(at(600, { allowanceScale: 1.4 }).length > at(600).length, 'Everything view (× 1.4) puts more titles on a screen');
  const behind = new Float32Array(N).fill(-1);
  ok(semanticCandidates({ N, sx, sy, depth: behind, rank, dom, count: [N], pxRadius: () => 3000, width: 900, height: 700 }).length === 0, 'nothing behind the camera');
}

section('4 · titles never overlap (300 seeded scenes)');
{
  let faults = 0; let over = 0; let outside = 0; let brute = 0; let shown = 0; let farLeader = 0;
  for (let i = 0; i < 300; i++) {
    const W2 = 600 + Math.floor(rnd() * 600); const H2 = 400 + Math.floor(rnd() * 500);
    const n = 20 + Math.floor(rnd() * 400);
    const cands = Array.from({ length: n }, (_, k) => ({ id: k, x: rnd() * W2, y: rnd() * H2, w: 40 + Math.floor(rnd() * 160), h: 20 }));
    const reserved = Array.from({ length: Math.floor(rnd() * 8) }, () => { const x0 = rnd() * W2; const y0 = rnd() * H2; return { x0, y0, x1: x0 + 20 + rnd() * 200, y1: y0 + 20 + rnd() * 80 }; });
    const budget = 10 + Math.floor(rnd() * 60);
    const res = placeNavLabels({ cands, reserved, width: W2, height: H2, budget });
    faults += navLabelFaults(res.placed, reserved).length;
    if (res.placed.length > budget) over++;
    shown += res.placed.length;
    for (const p of res.placed) {
      if (p.bx < 0 || p.by < 0 || p.bx + p.w > W2 || p.by + p.h > H2) outside++;
      const L = Math.hypot(p.leader[2] - p.leader[0], p.leader[3] - p.leader[1]);
      if (L > 40) farLeader++;
    }
    // brute force: every pair of boxes
    for (let a = 0; a < res.placed.length; a++) for (let b = a + 1; b < res.placed.length; b++) {
      const A = res.placed[a]; const B = res.placed[b];
      if (A.bx < B.bx + B.w && A.bx + A.w > B.bx && A.by < B.by + B.h && A.by + A.h > B.by) brute++;
    }
  }
  ok(faults === 0, 'no title over a title, a titled dot or a reserved rect (navLabelFaults)', faults);
  ok(brute === 0, 'brute-force cross-check: no two boxes intersect', brute);
  ok(over === 0 && outside === 0, 'within the budget and inside the stage', { over, outside });
  ok(farLeader === 0 && shown > 3000, 'every box sits on a short leader from its dot (' + shown + ' titles placed)', farLeader);
  // stability: the same scene again keeps every spot
  const cands = Array.from({ length: 80 }, (_, k) => ({ id: k, x: 30 + (k % 10) * 80, y: 30 + Math.floor(k / 10) * 70, w: 70, h: 20 }));
  const r1 = placeNavLabels({ cands, width: 900, height: 700, budget: 80 });
  const moved = cands.map((c) => ({ ...c, x: c.x + 2 }));
  const r2 = placeNavLabels({ cands: moved, width: 900, height: 700, budget: 80, prev: r1.prev });
  ok(r2.placed.every((p) => r1.prev[p.id] === undefined || p.spot === r1.prev[p.id]), 'a title keeps its spot while the map moves a little');
  // a reserved line is never crossed
  const lineRes = placeNavLabels({ cands: [{ id: 1, x: 100, y: 100, w: 80, h: 20 }], lines: [[90, 80, 300, 80], [90, 120, 300, 120], [60, 0, 60, 300]], width: 400, height: 300, budget: 5 });
  ok(lineRes.placed.length === 0 || lineRes.placed.every((p) => p.by >= 80 && p.by + p.h <= 120 && p.bx > 60), 'a title never crosses a reserved line');
}

section('5 · selection, keys, where you are, the card');
{
  const adj = [[1, 2, 1], [0, 3], [0], [1], []];
  const nb = neighbourhood(0, adj);
  ok(nb.sel === 0 && JSON.stringify(nb.nbrs) === '[1,2]', 'neighbourhood: exactly the pages one link away, each once, never itself', nb);
  ok(neighbourhood(4, adj).nbrs.length === 0 && neighbourhood(9, adj).sel === null, 'a page with no links has none; an unknown page selects nothing');
  const ts = [{ id: 'a', x: 200, y: 100 }, { id: 'b', x: 100, y: 200 }, { id: 'c', x: 0, y: 100 }, { id: 'd', x: 100, y: 0 }, { id: 'e', x: 300, y: 300 }];
  const from = { x: 100, y: 100 };
  ok(nextInDirection(from, 'right', ts).id === 'a' && nextInDirection(from, 'left', ts).id === 'c' && nextInDirection(from, 'up', ts).id === 'd' && nextInDirection(from, 'down', ts).id === 'b', 'the arrow keys go to the nearest dot that way');
  ok(nextInDirection({ x: 250, y: 100 }, 'right', ts) && nextInDirection({ x: 250, y: 100 }, 'right', ts).id === 'e' && nextInDirection({ x: 400, y: 100 }, 'right', ts) === null, 'a wider cone when nothing is straight ahead; nothing beyond the last');
  const doms = [{ c: [0, 0, 0], r: 100 }, { c: [500, 0, 0], r: 100 }];
  ok(whereAmI({ target: [10, 0, 0], dist: 250, domains: doms }).level === 'domain' && whereAmI({ target: [10, 0, 0], dist: 250, domains: doms }).domain === 0, 'close to a cloud: in that domain');
  ok(whereAmI({ target: [250, 0, 0], dist: 1500, domains: doms }).level === 'brain', 'far out: the whole brain');
  ok(whereAmI({ target: [0, 0, 0], dist: 300, domains: [{ c: [0, 0, 0], r: 400 }], wideDist: 400 }).level === 'brain', 'a cloud as large as the brain never claims the wide view');
  ok(whereAmI({ target: [0, 0, 0], dist: 2000, domains: doms, page: { domain: 1 } }).level === 'page', 'a selected page: page level, in its own domain');
  const bc = breadcrumb({ domainLabel: 'Fermentation', pageTitle: 'Wild Miso' });
  ok(bc.map((c) => c.text).join(' › ') === 'Whole brain › Fermentation › Wild Miso' && bc[2].current && !bc[0].current, 'the breadcrumb: Whole brain › Domain › Page, the last one current');
  ok(breadcrumb({}).length === 1 && breadcrumb({}).at(0).current, 'zoomed out: Whole brain alone');
  let bad = 0; let ownDot = 0;
  for (let i = 0; i < 400; i++) {
    const dot = { x: 30 + rnd() * 840, y: 30 + rnd() * 640 };
    const ang = rnd() * Math.PI * 2; const dist = 8 + rnd() * 60;
    const cursor = { x: dot.x + Math.cos(ang) * dist, y: dot.y + Math.sin(ang) * dist };
    const c = placeCard({ dot, cursor, w: 268, h: 120, width: 900, height: 700, avoid: [] });
    const r = { x0: c.x, y0: c.y, x1: c.x + c.w, y1: c.y + c.h };
    if (!c.blocked && cursor.x > r.x0 && cursor.x < r.x1 && cursor.y > r.y0 && cursor.y < r.y1) bad++;
    if (!c.blocked && dot.x > r.x0 && dot.x < r.x1 && dot.y > r.y0 && dot.y < r.y1) ownDot++;
  }
  ok(bad === 0 && ownDot === 0, 'the card is never under the cursor, nor on its own dot (400 seeded hovers)', { bad, ownDot });
  const badge = { x0: 520, y0: 150, x1: 545, y1: 175 };
  const c2 = placeCard({ dot: { x: 500, y: 300 }, cursor: null, w: 200, h: 100, width: 900, height: 700, avoid: [badge] });
  ok(c2.covers === 0 && !rectsOverlap({ x0: c2.x, y0: c2.y, x1: c2.x + 200, y1: c2.y + 100 }, badge), 'the card goes where it covers no number');
  ok(c2.leader[0] === 500 && c2.leader[1] === 300, 'the card is joined to its dot by a leader');
}

section('6 · the card\'s first line and the words');
{
  ok(firstLine('---\ntype: concept\ntags: [a]\n---\n# Wild Miso\n\n## Key Facts\n- Fermented for **two** years with [[koji]] and [[summaries/x|the batch]].\n') === 'Fermented for two years with koji and the batch.', 'front matter, headings and marks are skipped; links read as words');
  ok(firstLine('```\ncode\n```\n\n> quoted line') === 'quoted line' && firstLine('# Only a title\n') === '' && firstLine('') === '', 'code fences skipped; a page with no text says nothing');
  ok(firstLine('x'.repeat(400)).length === 160 && firstLine('x'.repeat(400)).endsWith('…'), 'at most 160 characters');
  ok(shortTitle('a'.repeat(50)).length === NAV.titleChars && shortTitle('short') === 'short', 'a long title is cut on its box (the card says it whole)');
  ok(W.cardFacts({ domain: 'Fermentation', kind: 'concept', linksIn: 12 }) === 'Fermentation · concept · linked from 12 pages', 'the card: domain · kind · linked from N pages (linksIn)');
  ok(W.cardFacts({ domain: 'X', kind: 'odd' }) === 'X · page', 'an unknown kind is a page; no count without linksIn');
  ok(W.linkedLit(1) === '1 linked page lit with it' && W.linkedLit(0) === 'no links to other pages', 'the selection says how many linked pages are lit');
  ok(/Wild Miso/.test(W.pageQuestion('Wild Miso')) && /“Wild Miso”/.test(W.pageQuestion('Wild Miso')), 'Ask about this page sends an ordinary question naming the page');
  ok(/Shift and the arrow keys turn/.test(W.VIEW_LABEL) && /Esc steps back/.test(W.VIEW_LABEL), 'the map\'s name says the keys (SR)');
  const words = W.allScreenWords();
  ok(words.includes(W.NAV.ask) && words.includes(W.NAV.wholeBrain) && words.includes(W.announceDomain('Fermentation', 1500)), 'the new words are in the guarded list');
  const bad = words.filter((t) => W.screenWordFaults(t).length);
  ok(bad.length === 0, 'no screen word says Constellation, Flat, hub or dimmed', bad);
}

section('7 · a small brain (v4.19.0, F22): fewer pages, each one drawn larger');
{
  // the opening view of one domain on a 1250 px high stage: uScale / depth, a page of 4 links
  const k = (1250 * 0.9) / 2043; const world = 2.1 * (1 + 0.32 * Math.log2(5)) * 1.15; const px = world * k;
  const at = (n, o = {}) => fewDotPx({ px, gain: fewGain(n), floor: 1.6, ratio: 1, lit: 0, was: Math.min(Math.max(px, 1.6), 16), ...o });
  const table = [[1, 16], [5, 16], [16, 12.9], [50, 7.3], [150, 4.2], [499, 2.3], [500, 2.3], [3500, 2.3]];
  ok(table.every(([n, want]) => Math.abs(at(n) - want) < 0.06), 'the table: a page of 4 links at the opening view, px', table.map(([n]) => [n, Math.round(at(n) * 10) / 10]));
  ok(at(16) >= 5 * px, 'PRECONDITION of the finding: 16 pages draw ≥ 5 × the old fixed size (' + px.toFixed(1) + ' px)');
  let jump = 0; let rise = 0; let lift = 0;
  for (let n = 1; n < 1200; n++) { const a = at(n); const b = at(n + 1); if (b > a + 1e-9) rise++; if (n >= 20 && a / b > 1.03) jump++; if (fewLift(fewGain(n), 0.13, FEW.linkRest) / fewLift(fewGain(n + 1), 0.13, FEW.linkRest) > 1.03 && n >= 20) lift++; }
  ok(rise === 0 && jump === 0 && lift === 0, 'one page more never makes a disc larger, and (from 20 pages) never changes it or a link by more than 3 %', { rise, jump, lift });
  let same = 0; let all = 0;
  for (const n of [500, 501, 620, 3500, 20000]) for (const p of [0.2, 1.6, 2.3, 9, 16, 40, 300]) for (const lit of [0, 0.3, 0.75, 1]) for (const rest of [1, 1.6]) for (const ratio of [1, 1.5, 2]) {
    const was = Math.min(Math.max(p * (1.15 + lit * 1.6) / 1.15, 1.6 * rest), 16 + 74 * lit); all++;
    if (fewDotPx({ px: p, gain: fewGain(n), floor: 1.6, ratio, lit, was }) === was) same++;
  }
  ok(same === all && all === 840, 'from 500 pages up the size is exactly what it was, at every zoom, light and screen', { same, all });
  ok([500, 501, 9000].every((n) => fewGain(n) === 1 && fewShare(n) === 0 && fewLift(fewGain(n), 0.13, 0.55) === 1 && roomAllowance(900, 10, n) === 0), 'and so are the links, the names and the opening camera');
  ok(fewGain(0) === 1 && fewShare(0) === 0 && fewGain(undefined) === 1, 'an empty map asks for nothing');
  const rest = fewDotPx({ px: 7, gain: fewGain(16), floor: 1.6, ratio: 1, lit: 0, was: 7 }); const lit = fewDotPx({ px: 7, gain: fewGain(16), floor: 1.6, ratio: 1, lit: 1, was: 16.7 });
  ok(lit >= 1.5 * rest, 'an answer\'s page stays ≥ 1.5 × its resting neighbours', { rest, lit });
  ok(fewDotPx({ px, gain: fewGain(16), floor: 1.6, ratio: 2, was: px }) / 2 > 6, 'a sharp screen draws it as wide in CSS px as it needs (≥ 6)');
  let prev = 0; let shrink = 0; for (let z = 0.5; z < 60; z *= 1.05) { const v = fewDotPx({ px: z, gain: fewGain(16), floor: 1.6, was: Math.min(Math.max(z, 1.6), 16) }); if (v < prev - 1e-9 || (prev && v > prev * 1.0501)) shrink++; prev = v; }
  ok(shrink === 0, 'zooming in never shrinks a disc, nor grows it faster than the zoom', shrink);
  ok(roomAllowance(590, 16, 16) > 0.95 && roomAllowance(590, 150, 150) > 0.2 && roomAllowance(590, 150, 150) < 0.5 && roomAllowance(100, 60, 150) < 0.05, 'names follow the room: nearly all of 16, a part of 150, few in a small cloud');
  const grid = { N: 16, sx: Float32Array.from({ length: 16 }, (_, i) => 200 + (i % 4) * 300), sy: Float32Array.from({ length: 16 }, (_, i) => 200 + Math.floor(i / 4) * 200), depth: new Float32Array(16).fill(2000), rank: Int32Array.from({ length: 16 }, (_, i) => i), dom: new Uint16Array(16), count: [16], pxRadius: () => 590, width: 1400, height: 1000 };
  const cands = semanticCandidates({ ...grid, total: 16 }); const before = semanticCandidates(grid);
  ok(cands.length === 16 && before.length < 6, '16 pages may all carry their name at the opening view (they were ' + before.length + ')', cands.length);
  const pl = placeNavLabels({ cands: cands.map((c) => ({ id: c.g, x: c.x, y: c.y, w: 110, h: 20 })), reserved: [], width: 1400, height: 1000, budget: 70, prev: {} });
  ok(pl.placed.length === 16 && navLabelFaults(pl.placed, []).length === 0, 'and all 16 are placed without an overlap', pl.placed.length);
  ok(semanticCandidates({ ...grid, total: 16, allowanceScale: 0 }).length === 0, 'the Titles layer off, or an answer on the map: no other page\'s name');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);
