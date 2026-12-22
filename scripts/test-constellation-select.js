#!/usr/bin/env node
/**
 * test-constellation-select.js — OFFLINE (CN-24.1, CN-24.2, owner (a); T7).
 * The selection's rules on plain numbers (shared/constellation/select.js):
 *
 *   §1  the lasso's shape: inside / outside, a CONCAVE lasso (a "C") leaves
 *       its mouth out, a self-crossing one is read even–odd
 *   §2  T7 THE VISIBILITY RULE: a lasso takes a page only when it is in front
 *       of the camera, on screen, inside the shape AND drawn above the dust
 *       level at this zoom (lit / marked, or within semantic zoom's allowance
 *       by rank) — a page behind the visible cloud is never taken unseen;
 *       counts per domain for the live line
 *   §3  the gestures (owner (a)): the lasso's mode per tool and keys; a click
 *       per tool; an empty click (Move clears the focus only, Select clears
 *       nothing); Esc's one-step order, identical in both tools
 *   §4  set operations, the undo stack, "+ Select their links"
 *   §5  the words: the live line, the tool bar's count (always said, also at 0),
 *       one announcement per change
 */
import * as S from '../src/public/next/shared/constellation/select.js';
import * as W from '../src/public/next/shared/constellation/model.js';
import { labelAllowance, NAV } from '../src/public/next/shared/constellation/navigate.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}

console.log('§1 the lasso\'s shape');
{
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  ok(S.pointInPolygon(50, 50, sq) && !S.pointInPolygon(150, 50, sq) && !S.pointInPolygon(-1, 50, sq), 'a square: the middle in, outside out');
  // a "C": the mouth (x 40..100, y 30..70) is outside
  const C = [[0, 0], [100, 0], [100, 30], [40, 30], [40, 70], [100, 70], [100, 100], [0, 100]];
  ok(S.pointInPolygon(20, 50, C) && !S.pointInPolygon(70, 50, C) && S.pointInPolygon(70, 15, C), 'a concave "C": its mouth is outside, its arms inside');
  const bow = [[0, 0], [100, 100], [100, 0], [0, 100]]; // a bow tie: crosses itself at 50,50
  ok(S.pointInPolygon(90, 50, bow) && S.pointInPolygon(10, 50, bow) && !S.pointInPolygon(50, 10, bow), 'a self-crossing lasso is read even–odd');
  ok(!S.pointInPolygon(1, 1, [[0, 0], [5, 5]]), 'fewer than 3 points is no shape');
  const box = S.lassoPolygon([[10, 10], [60, 40], [110, 70]]);
  ok(box.length === 4 && S.pointInPolygon(100, 15, box) && S.pointInPolygon(15, 65, box), '"a lasso drawn straight is a box": a diagonal drag takes the rectangle it spans', box);
  const loop = [[0, 0], [100, 0], [100, 100], [0, 100]];
  ok(S.lassoPolygon(loop) === loop && S.polygonArea(loop) === 10000, 'a drawn loop stays the free-form shape');
  ok(S.pathLength([[0, 0], [3, 4], [6, 8]]) === 10 && S.LASSO_MIN_PX > 0, 'path length (a lasso shorter than LASSO_MIN_PX is a click)');
  const thin = S.simplifyPath([[0, 0], [1, 0], [2, 0], [5, 0], [5.5, 0]], 3);
  ok(thin.length === 3 && thin[1][0] === 5 && thin[2][0] === 5.5, 'the path is thinned while drawn, the last point kept', thin);
}

console.log('§2 T7 the visibility rule');
{
  // 6 pages in one domain of 100, all inside the lasso on screen:
  //  0 lit (an answer's page) · 1 rank 0 · 2 rank 50 · 3 behind the camera · 4 off screen · 5 rank 90 but selected-visible
  const N = 6;
  const sx = new Float32Array([50, 50, 50, 50, 500, 50]); const sy = new Float32Array([50, 50, 50, 50, 50, 50]);
  const depth = new Float32Array([10, 10, 10, -5, 10, 10]);
  const rank = [70, 0, 50, 0, 0, 90]; const lit = [true, false, false, false, false, false];
  const poly = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const vis = (allow) => (g) => S.drawnAboveDust(g, { lit: (h) => lit[h], rank: (h) => rank[h], count: () => 100, allowance: () => allow });
  const far = S.lassoHits({ poly, N, sx, sy, depth, width: 300, height: 300, visible: vis(0) });
  ok(far.join() === '0', '★ zoomed out (no titles yet): the lasso takes only the lit page, never the dust under it', far);
  const mid = S.lassoHits({ poly, N, sx, sy, depth, width: 300, height: 300, visible: vis(0.3) });
  ok(mid.join() === '0,1', '★ mid zoom (allowance 0.3): the lit page and the rank-0 page; rank 50 and 90 are dust here', mid);
  const close = S.lassoHits({ poly, N, sx, sy, depth, width: 300, height: 300, visible: vis(1) });
  ok(close.join() === '0,1,2,5', '★ close up (every page may carry a title): every on-screen page inside', close);
  ok(!close.includes(3) && !close.includes(4), 'never a page behind the camera, never one off screen');
  // the rule IS the title pass's rule: allowance from navigate.js at the same radius
  const r = (NAV.titlesFromPx + NAV.everyTitlePx) / 2;
  const a = labelAllowance(r);
  const cut = Math.ceil(a * 100);
  ok(S.drawnAboveDust(0, { rank: () => cut - 1, count: () => 100, allowance: () => a }) && !S.drawnAboveDust(0, { rank: () => cut, count: () => 100, allowance: () => a }), 'the cut is semantic zoom\'s: rank < ceil(allowance × domain size) (' + cut + ' of 100 at ' + r + ' px)');
  // per domain
  const byD = S.countByDomain([4, 1, 2, 7], (g) => (g < 3 ? 0 : 1));
  ok(JSON.stringify(byD) === JSON.stringify([{ k: 0, count: 2 }, { k: 1, count: 2 }]), 'counts per domain, in domain order', byD);
}

console.log('§3 the gestures (owner (a))');
{
  ok(S.lassoMode('select', {}) === 'replace' && S.lassoMode('select', { shift: true }) === 'add' && S.lassoMode('select', { alt: true }) === 'remove', 'Select: a drag lassoes; Shift adds, ⌥ removes');
  ok(S.lassoMode('move', {}) === null && S.lassoMode('move', { shift: true }) === 'add' && S.lassoMode('move', { alt: true }) === 'remove', '★ Move: a plain drag turns (no lasso); Shift-drag lassoes and adds; ⌥-drag removes');
  ok(JSON.stringify(S.clickAction('move', {})) === JSON.stringify({ select: null, focus: true }), 'Move: a click focuses (the card), the selection untouched');
  ok(JSON.stringify(S.clickAction('move', { shift: true })) === JSON.stringify({ select: 'toggle', focus: false }), 'Move: Shift-click toggles the page in the selection');
  ok(JSON.stringify(S.clickAction('select', {})) === JSON.stringify({ select: 'toggle', focus: true }), 'Select: a click toggles the page and focuses it');
  const em = S.emptyClickAction('move'); const es = S.emptyClickAction('select');
  ok(em.clearFocus === true && em.clearSelection === false, '★ an empty click in Move clears the focus only');
  ok(es.clearFocus === false && es.clearSelection === false, '★ an empty click in Select clears nothing');
  ok(S.ESC_ORDER.join() === 'lasso,panel,focus,selection,out', 'Esc\'s order: lasso · panel · focus · selection · out');
  ok(S.escStep({ lasso: true, panel: true, focus: true, selection: true }) === 'lasso' && S.escStep({ panel: true, focus: true, selection: true }) === 'panel' && S.escStep({ focus: true, selection: true }) === 'focus' && S.escStep({ selection: true }) === 'selection' && S.escStep({}) === 'out', '★ Esc takes ONE step per press, first in that order');
}

console.log('§4 set operations, undo, their links');
{
  const a = new Set([1, 2, 3]);
  ok([...S.applyChange(a, [9], 'replace')].join() === '9' && [...a].join() === '1,2,3', 'replace makes a new set (the input is untouched)');
  ok([...S.applyChange(a, [3, 4], 'add')].sort().join() === '1,2,3,4', 'add');
  ok([...S.applyChange(a, [2, 7], 'remove')].sort().join() === '1,3', 'remove');
  ok([...S.applyChange(a, [3, 4], 'toggle')].sort().join() === '1,2,4', 'toggle flips each page');
  ok(S.sameSet(new Set([1, 2]), new Set([2, 1])) && !S.sameSet(new Set([1]), new Set([1, 2])), 'sameSet');
  const u = S.createUndo(3);
  u.push(new Set([1])); u.push(new Set([1, 2])); u.push(new Set()); u.push(new Set([5]));
  ok(u.size === 3 && [...u.undo()].join() === '5' && u.undo().size === 0 && [...u.undo()].join() === '1,2' && u.undo() === null, 'undo steps back newest first, bounded (the oldest drops)');
  const adj = [[1, 2], [0, 3], [0], [1], []];
  ok(S.neighboursOf(new Set([0]), adj).join() === '1,2' && S.neighboursOf(new Set([0, 1]), adj).join() === '2,3', '"+ Select their links": every page one link away not already in it');
}

console.log('§5 the words');
{
  ok(W.selectedCount(0) === 'Nothing selected' && W.selectedCount(1) === '1 selected' && W.selectedCount(1800) === '1,800 selected', 'the tool bar\'s count is ALWAYS words, "Nothing selected" at 0');
  ok(W.lassoLine({ count: 23, byDomain: [{ label: 'Fermentation', count: 19 }, { label: 'Ocean Science', count: 4 }] }) === '23 pages · 19 in Fermentation · 4 in Ocean Science', 'the live line names the other domains (nothing taken unseen)');
  ok(W.lassoLine({ count: 0 }) === 'No pages inside yet' && W.lassoLine({ count: 0, far: true }) === 'Zoom in to pick pages here', '★ a loop around dots too small to pick says to come closer, never "no pages" (E1 finding 8)');
  ok(W.lassoLine({ count: 18, byDomain: [{ label: 'Fermentation', count: 18 }] }) === '18 pages · all in Fermentation', '"18 pages · all in Fermentation" (s1)');
  ok(W.announceSelection({ count: 0, change: 'clear', undoKey: 'Ctrl+Z' }) === 'Selection cleared · Ctrl+Z brings it back', 'clearing is announced with its undo');
  ok(W.announceSelection({ count: 3, change: 'undo', byDomain: [{ label: 'Fermentation', count: 3 }] }) === 'Selection restored · 3 pages selected · all in Fermentation', 'undo is announced');
  ok(W.helperReadNotQuoted(42) === '+ Select the 42 read but not quoted' && W.helperLinks(31) === '+ Select their links · 31', 'the helpers are actions with their counts (s2)');
  ok(W.OUTSIDE_SELECTION_EARLIER === 'from the earlier answer, not in your selection' && W.OUTSIDE_SELECTION === 'not in your selection', 'CN-24.11 words');
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
