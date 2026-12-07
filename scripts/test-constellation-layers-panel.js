#!/usr/bin/env node
/**
 * test-constellation-layers-panel.js — OFFLINE (CN-25 §8; Amendment 7: owned
 * by package K, the panel, from J's first commit on). The Layers panel's HTML
 * (shared/constellation/layers-panel.js) in BOTH modes: pageParityFaults over
 * the REAL layersPanelHtml. Moved VERBATIM from test-constellation-layers.js
 * §8 (J's first commit, Amendment 7 §1); the panel's rewrite (MAP-7…12, 16)
 * changes it here.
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
