#!/usr/bin/env node
/**
 * test-ask-kit-controls.js — OFFLINE. "No control outside the kit" over Ask's
 * answer surfaces (CONTRACT Amendment 6 §3, package H), rendered in BOTH
 * modes by the REAL renderers: the Sources block (thread, folded, the
 * full-screen panel), the read row, the action row in every map state and on a
 * failed turn, and the "What this answer read" drawer (head, body, footer,
 * "Show all" open). The rule is test-helpers/kit-controls.js.
 *
 * INTEGRATION (package G): the head (Show the map · Save ▾ · the ⓘ), the
 * composer's Ask, the Save ▾ menu and the Ask again dialog are G's renderers;
 * each joins SURFACES below with one line when G's modules land (the rule and
 * its mutation proof are already here).
 */
import { loadAnswerModules } from './test-helpers/answer-modules.js';
import { kitControlFaults } from './test-helpers/kit-controls.js';

const { A, AM, AP, RD } = await loadAnswerModules();
const { drawerMarkup } = await import('../src/public/next/shared/drawer.js');
const { button, linkButton, infoTip } = await import('../src/public/next/shared/button.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);

const SRC = Array.from({ length: 15 }, (_, k) => ({ n: k + 1, path: (k % 2 ? 'concepts/' : 'entities/') + 'p' + k + '.md', type: k % 2 ? 'concept' : 'entity', title: 'Page ' + k }));
const READ = [...SRC.map((s) => s.path), 'entities/x1.md', 'entities/x2.md', 'concepts/x3.md', 'entities/x4.md', 'entities/x5.md', 'entities/x6.md', 'entities/x7.md'];
const M = {
  role: 'assistant', content: SRC.map((s) => '[source: ' + s.path + ']').join(' '),
  read: { intent: 'synthesis', pages: READ.length, pageChars: 9000, pageBudget: 60000, maxPages: 50, budgetLimited: true, cataloguePages: 40,
    catalogueChars: 4000, catalogueBudget: 12000, catalogueCut: false, budgetNotable: true, historyMessages: 2, historyMax: 20,
    leftOut: [{ path: 'entities/left.md' }], leftOutCount: 1 },
  readPaths: READ, priced: { free: false, inPerM: 0.1, outPerM: 0.4, costUsd: 0.002, at: '2026-12-06T10:00:00.000Z' },
  usage: { inputTokens: 1000, outputTokens: 100, cachedReadTokens: 0, cacheWriteTokens: 0 }, elapsedMs: 1200,
};
const fold = (p) => '<details class="cur-fold"><summary class="cur-fold-summary"><span class="cur-fold-label">' + p.label + '</span>' + (p.metaHtml || '') + '</summary><div class="cur-fold-body">' + p.bodyHtml + '</div></details>';

function surfaces(pro) {
  const rm = AM.readRowModel(M, READ, SRC.map((s) => s.path));
  const info = infoTip({ id: 'ans-src-info', key: 'chat.page' });
  const map = { unlinked: new Set([SRC[3].path]), linksIn: new Map([[SRC[0].path, 3]]), foldAfter: 12, fold, readRow: AP.readRowHtml(rm, { index: 1 }), info };
  const out = {
    'Sources (thread)': A.sourcesHtml(SRC, ['catalogue'], { detail: pro, map }),
    'Sources (map Off)': A.sourcesHtml(SRC.slice(0, 4), [], { detail: pro, map: { readRow: AP.readRowHtml(rm, { index: 1 }) } }),
    'Sources (full-screen panel)': A.sourcesHtml(SRC.slice(0, 8), [], { detail: pro, map: { panel: true, unlinked: map.unlinked, readRow: AP.readRowHtml(rm, { index: 1, panel: true }),
      headEnd: button({ kind: 'quiet', size: 'sm', label: 'Hide list', attrs: { 'data-panel-hide': '' } }), foot: '<span>Cost <span data-never-pro>$0.002</span></span>' } }),
  };
  for (const mp of ['show', 'on', 'off']) {
    out['action row (map ' + mp + ')'] = AP.answerActionsHtml({ index: 1, copy: true, reask: true, map: mp, costHtml: '$0.002', pro, modelLabel: 'Model', elapsedMs: 1200 });
  }
  out['action row (failed)'] = AP.answerActionsHtml({ index: 1, copy: true, reask: true, failed: true, pro });
  for (const showAll of [false, true]) {
    const { payload } = RD.readDrawerContent({ message: M, index: 1, question: 'Q?', questionNo: 1, pro, sources: SRC }, { showAll });
    out['drawer' + (showAll ? ' (Show all)' : '')] = drawerMarkup(payload);
  }
  return out;
}

section('§1 every control in the answer surfaces is the kit\'s, in both modes');
for (const pro of [false, true]) {
  const s = surfaces(pro);
  for (const [name, html] of Object.entries(s)) {
    ok(/<button/.test(html), (pro ? 'Pro' : 'Simple') + ' · ' + name + ': draws controls (precondition)');
    const f = kitControlFaults(html);
    ok(f.length === 0, (pro ? 'Pro' : 'Simple') + ' · ' + name + ': no control outside the kit', f.join(' | '));
  }
}

section('§2 the rule can fire (each retired face, a kit-link that acts, a bare button)');
{
  ok(kitControlFaults('<button type="button" class="btn-ai btn-xs chat-compile-pill">Save to wiki</button>').length === 1, 'the old Save to wiki pill (btn-ai) is a fault');
  ok(kitControlFaults('<button type="button" class="chat-copy-btn chat-copy-word" data-copy-msg="1">Copy</button>').length === 1, 'the old Copy (chat-copy-btn) is a fault');
  ok(kitControlFaults('<button type="button" class="chat-reask-btn" data-reask="1">Ask again</button>').length === 1, 'the old Ask again (chat-reask-btn) is a fault');
  ok(kitControlFaults('<button type="button" class="kit-link answer-map-show" data-map-show>Show on the map<span>›</span></button>').length === 1, 'the old "Show on the map" (a kit-link that ACTS) is a fault');
  ok(kitControlFaults('<button type="button">Go</button>').length === 1, 'a bare button is a fault');
  ok(kitControlFaults('<button type="button" class="page-chip page-chip-entity" data-source-n="1">x</button>').length === 1, 'the retired page chip is a fault');
  ok(kitControlFaults(button({ kind: 'secondary', label: 'Fine' }) + linkButton({ label: 'Open', href: '/x' }) + linkButton({ label: 'Route' })).length === 0,
    'CONTROL: the kit\'s button and both link forms are clean');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-ask-kit-controls: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
