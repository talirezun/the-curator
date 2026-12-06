#!/usr/bin/env node
/**
 * test-constellation-layers.js — OFFLINE (CN-25 phase 1; T10, T11 pure part).
 * The layers' rules on plain data (shared/constellation/layers.js):
 *
 *   §1  the two views: Research (the default) and Everything, "Custom" when a
 *       switch differs; normalizeLayers drops unknown keys and repairs values
 *   §2  T10 ONE MASK: for every layer and both views, toggling a layer changes
 *       ONLY that layer's bits; the ALWAYS bits (quoted, selection, title only,
 *       new page) are in every mask (Research never clears the quoted bit)
 *   §3  the most-linked rule reads linksIn (never neighbours), per domain
 *   §4  Added recently from `created:` only: this week / this month windows,
 *       a date ahead of today or a malformed one is never marked
 *   §5  T11 the legend: every DRAWN mark has its line, nothing undrawn has one
 *   §6  per-zoom defaults: the four zooms, the title budget, the count line
 *   §7  the words: the panel, the head line's view, the domain counts
 *   §8  the Layers panel in BOTH modes (pageParityFaults over the REAL
 *       layersPanelHtml): every switch, count, refusal and the locked
 *       "Always shown" row are in Simple; Pro only ADDS where the data comes from
 */
import * as L from '../src/public/next/shared/constellation/layers.js';
import * as W from '../src/public/next/shared/constellation/model.js';
import { layersPanelHtml } from '../src/public/next/shared/constellation/layers-panel.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}

console.log('§1 the two views');
{
  ok(L.viewOf(L.RESEARCH) === 'research' && L.viewOf(L.EVERYTHING) === 'everything', 'Research and Everything are recognised');
  ok(L.viewOf({}) === 'research' && L.viewOf(null) === 'research', 'nothing remembered: the Research view (the default)');
  ok(L.viewOf({ ...L.RESEARCH, types: true }) === 'custom', 'one switch differs: Custom');
  const n = L.normalizeLayers({ on: { titles: 'yes', links: 'some', recent: 'year', bogus: 1, orphans: true } });
  ok(n.titles === true && n.links === 'answer' && n.recent === 'off' && n.orphans === true && !('bogus' in n), 'wrong values take Research\'s, unknown keys are dropped', n);
  ok(JSON.stringify(Object.keys(L.layersState(L.EVERYTHING))) === '["on"]', 'the stored shape is { on: { … } } (the view is derived, never stored)');
  ok(L.layersOnCount(L.RESEARCH) === 0 && L.layersOnCount({ ...L.RESEARCH, recent: 'week' }) === 1, '"Layers · 1 on" counts switches beyond Research');
  ok(L.RESEARCH.read === true && L.RESEARCH.links === 'answer' && L.RESEARCH.earlier === false && L.RESEARCH.types === false, 'Research: the answer, its links, read pages; no extra marks');
}

console.log('§2 T10 one mask, each toggle its own bits');
{
  for (const name of L.ALWAYS) ok(L.hasBit(L.maskOf(L.RESEARCH), name) && L.hasBit(L.maskOf(L.EVERYTHING), name) && L.hasBit(L.maskOf({ titles: false, read: false }), name), '★ "' + name + '" is drawn in every view (never-hide)');
  ok(['quoted', 'selected', 'titleOnly', 'newPage'].every((k) => L.ALWAYS.includes(k)), 'the ALWAYS list holds the quoted pages, the selection, title-only and the new page');
  const toggled = (on, k) => {
    const x = L.normalizeLayers(on);
    if (k === 'links') return { ...x, links: x.links === 'all' ? 'answer' : 'all' };
    if (k === 'recent') return { ...x, recent: x.recent === 'off' ? 'week' : 'off' };
    return { ...x, [k]: !x[k] };
  };
  let isolated = 0; const bad = [];
  for (const base of [L.RESEARCH, L.EVERYTHING]) {
    for (const k of L.LAYER_KEYS) {
      const a = L.maskOf(base); const b = L.maskOf(toggled(base, k));
      const diff = Object.keys(L.BIT).filter((nm) => L.hasBit(a, nm) !== L.hasBit(b, nm));
      if (diff.every((d) => L.LAYER_BITS[k].includes(d))) isolated++; else bad.push({ k, diff });
    }
  }
  ok(isolated === L.LAYER_KEYS.length * 2, '★ T10: every toggle in both views changes only its own bits (' + isolated + '/' + L.LAYER_KEYS.length * 2 + ')', bad);
  ok(L.maskOf({ ...L.RESEARCH, recent: 'month' }) !== L.maskOf({ ...L.RESEARCH, recent: 'week' }) && L.hasBit(L.maskOf({ ...L.RESEARCH, recent: 'month' }), 'recentMonth'), 'this week and this month are two bits');
  ok(L.hasBit(5, 'quoted') && L.hasBit(5, 'read') && !L.hasBit(5, 'selected'), 'hasBit reads a float bit field exactly');
  ok(L.kindCode('entity') === 0 && L.kindCode('concept') === 1 && L.kindCode('summary') === 2 && L.kindCode('x') === 3, 'the kind (shape) code');
}

console.log('§3 most linked');
{
  // domain 0: 200 pages, linksIn = index (0..199); domain 1: 10 pages, linksIn 0,1,2 (below the minimum)
  const N = 210; const dom = new Uint16Array(N); const li = new Int32Array(N);
  for (let g = 0; g < 200; g++) { dom[g] = 0; li[g] = g; }
  for (let g = 200; g < 210; g++) { dom[g] = 1; li[g] = (g - 200) % 3; }
  const s = L.mostLinkedSet(li, dom, N);
  ok(s.size === 2 && s.has(199) && s.has(198), 'the top 1% of a domain by linksIn (200 pages → 2)', [...s]);
  ok(![...s].some((g) => g >= 200), 'never a page with fewer than ' + L.MOST_LINKED.min + ' pages linking to it');
  const big = new Int32Array(5000).fill(50); const dbig = new Uint16Array(5000);
  ok(L.mostLinkedSet(big, dbig, 5000).size === L.MOST_LINKED.cap, 'at most ' + L.MOST_LINKED.cap + ' per domain');
}

console.log('§4 Added recently: from created: only');
{
  ok(L.recentOf('2026-12-06', '2026-12-06') === 'week' && L.recentOf('2026-11-30', '2026-12-06') === 'week' && L.recentOf('2026-11-29', '2026-12-06') === 'month', 'this week = the last 7 days, today included; the 8th day back is this month');
  ok(L.recentOf('2026-11-07', '2026-12-06') === 'month' && L.recentOf('2026-11-06', '2026-12-06') === null, 'this month = the last 30 days');
  ok(L.recentOf('2026-12-07', '2026-12-06') === null, 'a date ahead of today is not marked');
  ok(L.recentOf('2026-02-31', '2026-03-01') === null && L.recentOf('yesterday', '2026-12-06') === null && L.recentOf(null, '2026-12-06') === null, 'a malformed date is not marked');
  ok(L.daysBetween('2026-12-31', '2027-01-01') === 1 && L.daysBetween('2026-03-28', '2026-03-30') === 2, 'whole calendar days (across a year, across a clock change)');
  ok(/^\d{4}-\d{2}-\d{2}$/.test(L.todayOf(new Date(2026, 11, 6))) && L.todayOf(new Date(2026, 11, 6)) === '2026-12-06', 'today in the computer\'s own calendar');
}

console.log('§5 T11 the legend');
{
  const drawn = { selected: true, titleOnly: true, types: true, mostLinked: true, orphans: true, recentWeek: true, counts: true, allLinks: true, earlier: true };
  const e = L.legendEntries(drawn);
  ok(L.legendFaults(drawn, e).length === 0 && e.length === Object.keys(drawn).length, '★ every drawn mark has its line (' + e.length + ')');
  ok(L.legendFaults(drawn, e.filter((x) => x.key !== 'orphans')).join() === 'orphans', '★ the guard catches a drawn mark without its line');
  ok(L.legendEntries({}).length === 0 && L.legendEntries({ recentWeek: true }).map((x) => x.text).join() === W.LAYER_LEGEND.recentWeek, 'nothing undrawn has a line; the words are model.js\'s');
}

console.log('§6 per-zoom defaults');
{
  ok(L.zoomLevelOf('brain', 0) === 'brain' && L.zoomLevelOf('domain', 0.3) === 'domain' && L.zoomLevelOf('domain', 1) === 'neighbourhood' && L.zoomLevelOf('page', 1) === 'page', 'the four zooms');
  ok(L.titleBudgetFor(40, L.RESEARCH) === 40 && L.titleBudgetFor(40, L.EVERYTHING) === 56 && L.titleBudgetFor(40, { ...L.RESEARCH, titles: false }) === 0, 'Everything puts more titles on a screen; Titles off: none by zoom');
  ok(L.countsShown(L.RESEARCH, 'brain') && !L.countsShown(L.RESEARCH, 'domain') && L.countsShown({ ...L.RESEARCH, recent: 'week' }, 'domain') && !L.countsShown({ ...L.RESEARCH, domains: false }, 'brain'), 'domain counts at the wide view, or with Added recently on');
}

console.log('§7 the words');
{
  ok(W.viewSaid('research') === '' && W.viewSaid('everything') === 'Everything view' && W.viewSaid('custom') === 'Custom layers', 'a non-default view is said in the head line');
  ok(W.domainCounts({ pages: 900, recent: 'week', added: 6 }) === '900 pages · ✓ 6 added this week' && W.domainCounts({ pages: 500, recent: 'week', added: 0 }) === '500 pages · none added this week', 'the counts under a domain name (l2, l3)');
  ok(W.recentNote(212) === 'From each page’s “created” date · 212 pages have no date and are not marked', 'Added recently says how many pages have no date (l3)');
  ok(W.layersOn(1) === 'Layers · 1 on' && W.layersOn(0) === 'Layers', '"Layers · 1 on" (l3)');
  ok(L.LAYER_KEYS.every((k) => W.LAYER_WORDS[k] && W.LAYER_WORDS[k].name && W.LAYER_WORDS[k].line && W.LAYER_WORDS[k].source), 'every layer has a name, a line and (Pro) its source');
  ok(!/preset/i.test(JSON.stringify(W.LAYERS)) && W.LAYERS.research === 'Research view' && W.LAYERS.everything === 'Everything view', 'the word "preset" is never on screen');
}

console.log('§8 the Layers panel in both modes');
{
  const counts = { read: 26, earlier: 1, mostLinked: 12, orphans: 37, recentWeek: 14, recentMonth: 40 };
  for (const [name, on, facts] of [['Research', L.RESEARCH, { state: 'idle', undated: 0 }], ['Everything', L.EVERYTHING, { state: 'ready', undated: 212 }], ['Everything, facts failed', L.EVERYTHING, { state: 'failed', undated: 0 }], ['Custom', { ...L.RESEARCH, recent: 'month', orphans: true }, { state: 'ready', undated: 3 }]]) {
    const simple = layersPanelHtml({ on, counts, facts, pro: false });
    const pro = layersPanelHtml({ on, counts, facts, pro: true });
    const faults = pageParityFaults({ simpleTabs: { layers: simple }, proTabs: { layers: pro } });
    ok(faults.length === 0, '★ ' + name + ': Pro\'s panel holds nothing never-hide that Simple lacks', faults);
    const t = textOf(parseHtml(simple));
    ok(t.includes(W.LAYERS.always) && t.includes(W.LAYERS.alwaysLine) && /aria-checked="true"[^>]*disabled/.test(simple.replace(/\n/g, '')), name + ': the locked "Always shown" row is drawn (never-hide)');
    ok(L.LAYER_KEYS.filter((k) => k !== 'links').every((k) => simple.includes('data-cst-layer="' + k + '"')), name + ': every switch is in Simple');
    ok(!simple.includes('cst-ly-source') && pro.includes('cst-ly-source'), name + ': Pro adds the data sources, Simple does not draw them');
  }
  const everything = textOf(parseHtml(layersPanelHtml({ on: L.EVERYTHING, counts, facts: { state: 'ready', undated: 212 }, pro: false })));
  ok(everything.includes('12 in view') && everything.includes('14 this week') && everything.includes(W.recentNote(212)) && everything.includes(W.helperLayer(14)), 'the counts, the undated note and "Select the 14 pages" are in Simple (l1, l3)');
  ok(textOf(parseHtml(layersPanelHtml({ on: L.EVERYTHING, counts, facts: { state: 'failed', undated: 0 }, pro: false }))).includes(W.LAYERS.noFacts), 'a failed read of the facts is SAID, in Simple');
  ok(layersPanelHtml({ on: { ...L.RESEARCH, types: true }, counts, pro: false }).includes('data-kit-seg="custom"') && !layersPanelHtml({ on: L.RESEARCH, counts, pro: false }).includes('data-kit-seg="custom"'), '"Custom" appears only when a switch differs');
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
