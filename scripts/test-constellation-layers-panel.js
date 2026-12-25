#!/usr/bin/env node
/**
 * test-constellation-layers-panel.js — OFFLINE (Amendment 7, MAP-7…12, 16;
 * package K). The Layers panel's HTML (shared/constellation/layers-panel.js)
 * over the REAL layersPanelHtml, in BOTH modes, and the stylesheet's rules
 * that make it what the pictures (m1–m6) show.
 *
 *   §1  parity: Pro adds ONLY the per-row ⓘ (pageParityFaults + a dumb
 *       cross-check that strips every ⓘ and compares the two renders)
 *   §2  the frozen shape: rows in the frozen order, three fixed tabs and their
 *       line, the always-shown FACT (never a disabled switch), three groups,
 *       one-line rows, the pinned head and foot
 *   §3  ONE chip for every selecting count; type counts plain; "Only"
 *   §4  the ⓘ: Simple keeps orphans and recent, Pro adds the rest; each lead
 *       IS model.js LAYER_TIPS; the foot says the undated pages in Simple
 *   §5  no row grows (structure with the layer on and off; the stylesheet
 *       fixes the row's height)
 *   §6  the stylesheet: token scope on .cst-layers, no rule on a kit class,
 *       "Only" hidden by opacity never by display/visibility
 * The pixels (heights measured in a browser, contrast in both themes, the
 * Tab path to "Only") are scripts/e2e-constellation.mjs.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../src/public/next/shared/constellation/layers.js';
import * as W from '../src/public/next/shared/constellation/model.js';
import { layersPanelHtml, SIMPLE_TIPS } from '../src/public/next/shared/constellation/layers-panel.js';
import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CSS = readFileSync(join(ROOT, 'src/public/next/shared/constellation/constellation.css'), 'utf8');
const SRC = readFileSync(join(ROOT, 'src/public/next/shared/constellation/layers-panel.js'), 'utf8');

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
/** Every ⓘ (the span around each kit-tip) removed. */
const stripTips = (h) => String(h).replace(/<span class="cst-ly-tip[^"]*"><span class="kit-tip">[\s\S]*?<\/span><\/span><\/div><\/span>|<span class="cst-ly-tip[^"]*"><span class="kit-tip">[\s\S]*?<\/div><\/span><\/span>/g, '');
const rowsOf = (h) => [...String(h).matchAll(/data-cst-row="([a-zA-Z]+)"/g)].map((m) => m[1]);
const rowHtml = (h, key) => {
  const str = String(h); const i = str.indexOf('data-cst-row="' + key + '"'); if (i < 0) return '';
  const s0 = Math.max(str.lastIndexOf('<div', i), str.lastIndexOf('<p', i));
  const ends = ['data-cst-row="', 'data-cst-group="', 'class="cst-ly-foot"', 'class="cst-ly-gh"'].map((m) => str.indexOf(m, i + 12)).filter((n) => n > 0);
  return str.slice(s0, ends.length ? Math.min(...ends) : str.length);
};

const COUNTS = { read: 42, earlier: 8, mostLinked: 3, orphans: 37, recentWeek: 6, recentMonth: 20, types: { summary: 58, entity: 121, concept: 61, other: 3 } };
const FACTS = { state: 'ready', undated: 12 };
const STATES = [
  ['Research', L.RESEARCH], ['Everything', L.EVERYTHING], ['Concepts only', L.onlyType(L.RESEARCH, 'concept')],
  ['Custom, month, orphans', { ...L.RESEARCH, recent: 'month', orphans: true, types: true }], ['all types faint', { ...L.RESEARCH, summaries: false, entities: false, concepts: false, others: false }],
];
const call = (on, pro, extra) => layersPanelHtml({ on, counts: COUNTS, facts: FACTS, pro, scopeLabel: 'Early Computing', hasOthers: true, ...(extra || {}) });

console.log('§1 parity — Pro adds ONLY the per-row ⓘ (MAP-9)');
for (const [name, on] of STATES) {
  const simple = call(on, false); const pro = call(on, true);
  const faults = pageParityFaults({ simpleTabs: { layers: simple }, proTabs: { layers: pro } });
  ok(faults.length === 0, '★ ' + name + ': Pro\'s panel holds nothing never-hide that Simple lacks', faults);
  ok(stripTips(simple) === stripTips(pro), '★ ' + name + ': strip every ⓘ and the two panels are byte-identical (Pro adds only the ⓘ)', { simple: stripTips(simple).length, pro: stripTips(pro).length });
  ok(rowsOf(simple).join() === rowsOf(pro).join(), name + ': the same rows in both modes');
  ok((pro.match(/data-tx-info=/g) || []).length > (simple.match(/data-tx-info=/g) || []).length, name + ': Pro draws more ⓘ than Simple');
}

console.log('\n§2 the shape (MAP-7, 8, 11, 12)');
{
  const h = call(L.RESEARCH, false);
  ok(rowsOf(h).join() === 'views,always,read,earlier,links,summaries,entities,concepts,others,types,titles,domains,mostLinked,orphans,recent', '★ the rows, in the frozen order', rowsOf(h));
  ok(rowsOf(call(L.RESEARCH, false, { hasOthers: false })).join() === 'views,always,read,earlier,links,summaries,entities,concepts,types,titles,domains,mostLinked,orphans,recent', '"Other pages" is drawn only when the brain has such pages');
  for (const [name, on] of STATES) {
    const x = call(on, false);
    const segs = [...x.matchAll(/data-kit-seg="(research|everything|custom)"/g)].map((m) => m[1]);
    ok(segs.slice(0, 3).join() === 'research,everything,custom', '★ ' + name + ': three FIXED tabs — Research · Everything · Custom — always all three');
    const sw = L.stateWords(on, { hasOthers: true });
    const want = sw.key === 'only' ? 'custom' : sw.key;
    ok(new RegExp('data-kit-seg="' + want + '"[^>]*>').test(x) && /data-kit-segmented="cstview"/.test(x) && x.includes('aria-checked="true" tabindex="0" data-kit-seg="' + want + '"'), name + ': the active tab is ' + want);
    ok(words(x).includes(sw.tabLine), name + ': the line under the tabs is stateWords().tabLine ("' + sw.tabLine + '")');
  }
  const t = words(h);
  ok(t.includes(W.LAYER_PANEL.always) && h.includes('data-cst-row="always"'), '★ "Always shown: quoted pages and your selection" is a FACT line');
  const always = rowHtml(h, 'always');
  ok(always && !/role="switch"|<button|disabled|aria-disabled|cur-switch/.test(always), '★ MAP-8: the always-shown line is a fact — no switch, no disabled control', always.slice(0, 200));
  ok(!/aria-disabled|\sdisabled[\s>=]/.test(h.replace(/disabled="true"/g, '')) || /aria-disabled/.test(h) === false, 'no switch in the panel is disabled');
  ok(!h.includes('cst-ly-line') && !h.includes('cst-ly-source'), 'no grey line and no italic source line under a row (MAP-7)');
  ok(['This answer', 'Page types', 'On the map'].every((g) => t.includes(g)) && t.includes(W.LAYER_PANEL.typesNote), '★ three groups; the types group says "off = faint on the map, never gone"');
  ok(h.indexOf('data-cst-group="answer"') < h.indexOf('data-cst-group="types"') && h.indexOf('data-cst-group="types"') < h.indexOf('data-cst-group="map"'), 'the groups are in order');
  ok(/class="cst-ly-head"/.test(h) && /class="cst-ly-body"/.test(h) && /class="cst-ly-foot"/.test(h) && h.indexOf('cst-ly-head') < h.indexOf('cst-ly-body') && h.indexOf('cst-ly-body') < h.indexOf('cst-ly-foot'), 'MAP-11: a pinned head, a body, a pinned foot');
  ok(!h.slice(h.indexOf('cst-ly-body'), h.indexOf('cst-ly-foot')).includes('cst-ly-head') && h.slice(h.indexOf('cst-ly-head'), h.indexOf('cst-ly-body')).includes('data-cst-act="layers-close"'), 'the ✕ is in the pinned head, outside the scrolling body');
  ok(/data-tip-bound/.test(h.slice(0, 80)), 'the panel is a data-tip-bound box (an ⓘ opens INSIDE it)');
  ok(/data-cst-layer="(summaries|entities|concepts|types|titles|domains|mostLinked|orphans|read|earlier|recent)"/.test(h) && ['read', 'earlier', 'summaries', 'entities', 'concepts', 'types', 'titles', 'domains', 'mostLinked', 'orphans', 'recent'].every((k) => h.includes('data-cst-layer="' + k + '"')), 'every layer has its switch (role="switch" data-cst-layer)');
  ok([...call(L.RESEARCH, false, { hasOthers: false }).matchAll(/role="switch"/g)].length === 11 && !call(L.RESEARCH, false, { hasOthers: false }).includes('data-cst-layer="others"'), 'eleven switches without Other pages');
  ok(call(L.RESEARCH, false).includes('data-cst-layer="others"'), '… twelve with them');
  ok(h.includes('data-kit-segmented="cstlinks"'), 'Links is the kit segmented (The answer\'s · All)');
}

console.log('\n§3 counts: ONE chip for every selecting count; type counts plain; "Only" (MAP-10, MAP-16)');
{
  for (const [name, on] of [['off', L.RESEARCH], ['on', L.EVERYTHING]]) {
    const h = call(on, false);
    for (const [key, n] of [['read', 42], ['earlier', 8], ['mostLinked', 3], ['orphans', 37], ['recent', 6]]) {
      const r = rowHtml(h, key);
      const say = W.chipLabel(n);
      ok(new RegExp('data-cst-act="layer-select"[^>]*data-cst-layer-sel="' + key + '"').test(r) && r.includes('aria-label="' + say + '"') && r.includes('title="' + say + '"') && r.includes('data-icon="lasso"') && />42<|>8<|>3<|>37<|>6</.test(r),
        '★ ' + key + ' (layers ' + name + '): the lasso chip "' + say + '" — same chip on and off', r.slice(0, 300));
    }
  }
  const h = call(L.RESEARCH, false);
  ok(!/Select the 58|Select the 121|Select the 61/.test(h) && ['summaries', 'entities', 'concepts'].every((k) => !/data-cst-act/.test(rowHtml(h, k).replace(/data-cst-only/g, ''))) && /cst-ly-ct">58</.test(h) && /cst-ly-ct">121</.test(h) && /cst-ly-ct">61</.test(h), '★ the three type counts INFORM: plain text, no chip');
  const nul = layersPanelHtml({ on: L.RESEARCH, counts: { read: null, earlier: null, mostLinked: null, orphans: null, recentWeek: null, recentMonth: null }, facts: { state: 'idle', undated: 0 }, pro: false, hasOthers: false });
  ok(!nul.includes('data-cst-act="layer-select"') && !nul.includes('class="cst-ly-ct"'), 'a count not known yet draws no chip and no number (null)');
  const zero = layersPanelHtml({ on: L.RESEARCH, counts: { ...COUNTS, orphans: 0 }, facts: FACTS, pro: false, hasOthers: false });
  ok(/<button[^>]*disabled[^>]*data-cst-layer-sel="orphans"|<button[^>]*data-cst-layer-sel="orphans"[^>]*disabled/.test(zero) || /disabled=""[^>]*aria-disabled/.test(rowHtml(zero, 'orphans')) || /aria-disabled="true"/.test(rowHtml(zero, 'orphans')), 'a count of 0 is the same chip, disabled (it would select nothing)', rowHtml(zero, 'orphans').slice(0, 300));
  const wk = layersPanelHtml({ on: { ...L.EVERYTHING, recent: 'month' }, counts: COUNTS, facts: FACTS, pro: false, hasOthers: false });
  ok(/data-cst-layer-sel="recent"[^>]*>[\s\S]*?<span>20</.test(rowHtml(wk, 'recent')) || rowHtml(wk, 'recent').includes('Select the 20 pages'), 'Added recently counts the month when the month is chosen', rowHtml(wk, 'recent').slice(0, 400));
  for (const kind of ['summary', 'entity', 'concept', 'other']) {
    const tk = L.TYPE_OF_KIND[kind];
    const r = rowHtml(h, tk);
    // pre-release consistency pass (2026-12-08): "Only" is the KIT's secondary sm button (data-kit-btn), no hand-drawn face
    const b = (/<button\b[^>]*data-cst-only="[a-z]+"[^>]*>[\s\S]*?<\/button>/.exec(r) || [''])[0];
    const at = (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(b) || [])[1];
    ok(!!b && at('data-cst-only') === kind && at('aria-label') === W.onlyLabel(kind) && at('title') === W.onlyLabel(kind) && !/tabindex="-1"/.test(b)
      && at('data-kit-btn') === 'secondary' && at('data-kit-size') === 'sm' && /\bcst-ly-only\b/.test(at('class') || '') && /<span>Only<\/span>/.test(b),
      '★ ' + tk + ': "Only" is a real button (Tab-reachable), the kit\'s secondary sm button, named "' + W.onlyLabel(kind) + '"', b.slice(0, 300));
  }
  ok(!/data-cst-only/.test(rowHtml(h, 'types')) && !/data-cst-only/.test(rowHtml(h, 'titles')), 'Shapes and the map layers have no "Only"');
  const shapes = rowHtml(h, 'types');
  ok(/data-cst-layer="types"/.test(shapes) && words(shapes).includes('Shapes') && words(shapes).includes('on each dot'), 'Shapes is its own switch with its phrase (MAP-3)');
  ok(h.includes('<span class="cst-ly-recent" data-cst-recent></span>') === false && call(L.EVERYTHING, false).includes('<span class="cst-ly-recent" data-cst-recent></span>'), '★ the Week ▾ slot (data-cst-recent, EMPTY) is drawn only while Added recently is on');
}

console.log('\n§4 the ⓘ (MAP-9) and the foot');
{
  const simple = call(L.RESEARCH, false); const pro = call(L.RESEARCH, true);
  const tipKeys = (h) => [...h.matchAll(/data-explainer="([^"]+)"/g)].map((m) => m[1]);
  const sk = tipKeys(simple); const pk = tipKeys(pro);
  ok(sk.includes('map.layers') && sk.includes('map.layer-orphans') && sk.includes('map.layer-recent') && sk.length === 3 && SIMPLE_TIPS.join() === 'orphans,recent', '★ Simple: the panel\'s own ⓘ, "Nothing links here" and "Added recently" — and no other', sk);
  ok(pk.length === 14 && new Set(pk).size === 14 && ['map.layer-shapes', 'map.layer-most-linked', 'map.type-concepts', 'map.type-others', 'map.layer-titles'].every((k) => pk.includes(k)), '★ Pro: an ⓘ on every row (14 with the panel\'s own and the four types)', pk);
  const keys = Object.keys(W.LAYER_TIPS);
  const KEY_OF = { layers: 'map.layers', titles: 'map.layer-titles', links: 'map.layer-links', read: 'map.layer-read', earlier: 'map.layer-earlier', domains: 'map.layer-domains', types: 'map.layer-shapes', mostLinked: 'map.layer-most-linked', orphans: 'map.layer-orphans', recent: 'map.layer-recent', summaries: 'map.type-summaries', entities: 'map.type-entities', concepts: 'map.type-concepts', others: 'map.type-others' };
  ok(keys.length === 14 && keys.every((k) => EXPLAINERS[KEY_OF[k]] && EXPLAINERS[KEY_OF[k]].lead === W.LAYER_TIPS[k]), '★ every explainer\'s lead IS model.js LAYER_TIPS[key], verbatim', keys.filter((k) => !EXPLAINERS[KEY_OF[k]] || EXPLAINERS[KEY_OF[k]].lead !== W.LAYER_TIPS[k]));
  ok(new Set(Object.values(KEY_OF).map((k) => EXPLAINERS[k].label)).size === 14, 'each ⓘ has its own name');
  ok(words(simple).includes(W.LAYER_TIPS.orphans), '★ the orphans ⓘ says, in Simple: "Pages no other page links to. Wiki health may list fewer: it skips the ones you dismissed."');
  ok(/data-cst-row="orphans"[\s\S]*?cst-ly-tip cst-ly-tip-up/.test(simple), 'a row near the foot opens its ⓘ upward (it stays inside the scrolling body)');
  // the foot
  const foot = (h) => /<div class="cst-ly-foot"[^>]*>([\s\S]*?)<\/div><\/div>$/.exec(h) || [];
  ok(/<div class="cst-ly-foot" data-never-pro>/.test(simple), '★ the foot carries data-never-pro');
  ok(words(foot(call(L.RESEARCH, false))[1] || '') === W.layersFoot('Early Computing') && words(layersPanelHtml({ on: L.RESEARCH, counts: COUNTS, facts: FACTS, pro: false, scopeLabel: null, hasOthers: false })).includes(W.layersFoot(null)), 'the foot says the scope: "Counts for Early Computing · remembered here" (null: your whole brain)', words(foot(simple)[1] || ''));
  const ev = call(L.EVERYTHING, false);
  ok(words(foot(ev)[1] || '').includes(W.undatedLine(12)), '★ Added recently on: the foot says "12 pages have no date and are not marked" (IN SIMPLE)', words(foot(ev)[1] || ''));
  ok(!words(foot(simple)[1] || '').includes('have no date') && !words(simple).includes('have no date'), 'Added recently off: the undated line is not drawn');
  ok(!words(ev.replace(/<div class="cst-ly-foot"[\s\S]*$/, '')).includes('have no date'), 'the undated line is never behind an ⓘ or in a row — only in the foot');
  ok(words(foot(layersPanelHtml({ on: L.EVERYTHING, counts: COUNTS, facts: { state: 'loading', undated: 0 }, pro: false, hasOthers: false }))[1] || '').includes(W.LAYER_PANEL.checking), 'facts being read: the foot says so');
  ok(words(foot(layersPanelHtml({ on: L.EVERYTHING, counts: COUNTS, facts: { state: 'failed', undated: 0 }, pro: false, hasOthers: false }))[1] || '').includes(W.LAYER_PANEL.noFacts), 'facts failed: the foot says so (a failure is never silent), in Simple');
  const pf = pageParityFaults({ simpleTabs: { p: call(L.EVERYTHING, false) }, proTabs: { p: call(L.EVERYTHING, true) } });
  ok(pf.length === 0, 'parity over the foot\'s notes', pf);
}

console.log('\n§5 no row grows (MAP-10)');
{
  // structure: with the layer on and off the row is the same element tree (only its state attribute and the Week slot differ)
  const norm = (h) => h.replace(/aria-checked="(true|false)"/g, 'aria-checked="X"').replace(/ is-off/g, '').replace(/<span class="cst-ly-recent" data-cst-recent><\/span>/g, '');
  for (const key of ['read', 'earlier', 'summaries', 'entities', 'concepts', 'types', 'titles', 'domains', 'mostLinked', 'orphans', 'recent']) {
    const keyOn = key === 'recent' ? 'week' : true;
    const base = { ...L.RESEARCH, summaries: true, entities: true, concepts: true, others: true };
    const on = { ...base, [key]: keyOn }; const off = { ...base, [key]: key === 'recent' ? 'off' : false };
    const a = norm(rowHtml(call(on, false), key)); const b = norm(rowHtml(call(off, false), key));
    ok(a === b && a.length > 100, '★ ' + key + ': the row is the same markup with the layer on and off (no second line, no note, no expander)', { a: a.length, b: b.length });
  }
  const h = call(L.EVERYTHING, true);
  const rows = [...h.matchAll(/<div class="cst-ly-row[^"]*" data-cst-row="([a-zA-Z]+)">([\s\S]*?)<\/div>(?=<div class="cst-ly-row|<\/div><div class="cst-ly-group|<\/div><div class="cst-ly-foot|<\/div><\/div>)/g)];
  ok(rows.length >= 11 && rows.every((m) => !/<p[ >]/.test(m[2]) && !/cst-ly-note/.test(m[2])), 'no row holds a paragraph or a note (notes go in the ⓘ or the foot)', rows.length);
  const rule = /\.cst-ly-row\s*\{[^}]*\}/.exec(CSS);
  ok(rule && /(^|[\s;{])height:\s*28px/.test(rule[0]) && !/min-height|(^|[\s;{])height:\s*auto/.test(rule[0]), '★ the stylesheet FIXES a row\'s height (28px, never auto): nothing inside can make it grow', rule && rule[0]);
}

console.log('\n§6 the stylesheet (MAP-14, 15)');
{
  const sel = [...CSS.matchAll(/([^{}]+)\{/g)].map((m) => m[1]).join('\n');
  ok(!/\.cur-switch|\.kit-[a-z]/.test(sel.replace(/\/\*[\s\S]*?\*\//g, '')), '★ no selector in constellation.css names a cur-switch or kit- class (the kit owns them; the panel restates TOKENS)');
  const scope = /\.cst-layers\s*\{[^}]*\}/.exec(CSS);
  ok(scope && ['--surface-sunken', '--control-edge-quiet', '--accent', '--text', '--text-2', '--text-3', '--border'].every((t) => scope[0].includes(t + ':')) && /color-scheme:\s*dark/.test(scope[0]), '★ MAP-15: the panel states the dark stage\'s ink by token scope on .cst-layers (an off switch\'s well and outline, the on track, the text ramp)');
  // RETIRED (LM-1, owner 2026-12-07): "… dark in both themes". The light stage's
  // panel is a white card: the light block gives every one of those tokens back.
  const lscope = /\[data-theme="light"\] \.cst-layers\s*\{[^}]*\}/.exec(CSS);
  ok(!!lscope && ['--accent', '--text', '--text-2', '--text-3', '--border'].every((t) => new RegExp(t + ':\\s*inherit;').test(lscope[0])) && /--surface-sunken:\s*var\(--ink-300\)/.test(lscope[0]) && /--control-edge-quiet:\s*var\(--ink-400\)/.test(lscope[0]) && /color-scheme:\s*light/.test(lscope[0]) && /--cst-ly-bg:\s*var\(--surface-raised\)/.test(lscope[0]), '★ MAP-15 (LM-1): on the light stage the panel is a white card with the light theme\'s ink, and an OFF switch a grey well with a dark edge (measured ≥ 3:1 in e2e-layers-k k6)', lscope && lscope[0]);
  const only = /\.cst-ly-only\s*\{[^}]*\}/.exec(CSS);
  ok(only && /opacity:\s*0\b/.test(only[0]) && !/display:\s*none|visibility:\s*hidden/.test(only[0]) && /\.cst-ly-row:has\(:focus-visible\) \.cst-ly-only/.test(CSS) && /\.cst-ly-row:hover \.cst-ly-only/.test(CSS), '★ MAP-16: "Only" is hidden by OPACITY (still Tab-reachable), shown on row hover and on keyboard focus anywhere in the row');
  ok(/\.cst-ly-body\s*\{[^}]*overflow-y:\s*auto/.test(CSS) && /\.cst-ly-foot\s*\{[^}]*flex:\s*none/.test(CSS) && /\.cst-ly-head\s*\{[^}]*flex:\s*none/.test(CSS), 'MAP-11: the body scrolls; the head and foot are fixed (flex: none)');
  // v4.24.1 (owner's yes to the drawing, 2026-12-24): the filled violet face became the tab bar's plate, a pale violet with a violet
  // LINE. The rule stays: violet, never grey; what stands out ≥ 3:1 is the line (measured in e2e-map-menus §7 and e2e-constellation-navigate).
  const line = /\.cst-tools, \.cst-layers\s*\{[^}]*--accent-border:\s*([^;]+);/.exec(CSS);
  ok(line && /var\(--accent\) (8[5-9]|9\d)%/.test(line[1]), '★ MAP-14: the chosen one\'s line is the accent, strong enough over the map', line && line[1]);
  const lb = /\.cst-tools \[data-cst-act="layers"\]\[aria-expanded="true"\]\s*\{[^}]*\}/.exec(CSS);
  ok(lb && /--accent-tint/.test(lb[0]) && /--accent-border/.test(lb[0]) && !/--ink-|grey|gray/.test(lb[0]) && ['cstview', 'cstlinks'].every((k) => new RegExp('class="kit-seg kit-seg-plate"[^>]*data-kit-segmented="' + k + '"').test(call(L.RESEARCH, false))), '★ MAP-14: the open Layers button wears the same tint and line, the panel\'s own choices the plate', lb && lb[0]);
  ok(/\.cst-legend:has\(> \.cst-lg-row\)\s*\{[^}]*flex-direction:\s*column/.test(CSS) && /\.cst-lg-row\s*\{[^}]*white-space:\s*nowrap/.test(CSS) && /\.cst-lg-row > \.cst-lg-item\s*\{[^}]*flex:\s*none/.test(CSS), 'the legend is a column of two nowrap lines whose entries are drawn whole (flex: none)');
  ok(/\.cst-lg-faint\b/.test(CSS) && /\.cst-dlabel-filter\b/.test(CSS), 'the classes the stage emits are styled: cst-lg-faint, cst-dlabel-filter');
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
