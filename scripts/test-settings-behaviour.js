#!/usr/bin/env node
/**
 * test-settings-behaviour.js — OFFLINE. The Settings page's BEHAVIOUR through
 * the REAL views/settings.js (v4.6.0, phase 5 release 1, CONTRACT-settings-
 * v460), imported in Node by scripts/test-helpers/settings-harness.mjs (only
 * app.js, memory.js and onboarding.js are stood in for) and mounted the way
 * the shell mounts it, over fixture answers captured from an isolated demo
 * install (scripts/test-helpers/settings-fixtures.json, paths scrubbed).
 *
 *   §A every tab renders in BOTH modes; one header, one sentence, four tabs (v4.17.0: Agents is Setup's)
 *   §B NEVER-HIDE: the never-hide items of PROPOSAL-phase5 (b), each set as
 *      the press that makes it would leave it, rendered by the real page in
 *      both modes; pageParityFaults over the tab, and its words checked in
 *      Simple (a dumb cross-check beside the structural one)
 *   §C every door lands: old section ids and the new names, with the element
 *      a door names present in BOTH modes (Health's refusal → Spending limits)
 *   §D the Pro switch repaints the page at once (a press paint)
 *   §E Simple's rows: a provider's key row opens in place with Disconnect
 *      (every key task finishes in Simple); one row per agent, its fix the
 *      connect flow; Test all tools is Pro's; the quiet lines say every
 *      non-default spending limit
 *   §F P5-D10: the typical-article price is asked of the estimate route at
 *      Domain › Add's 20 KB and said in both modes; Chat's range in both
 *   §G P5-D12: Projects' to-fix notices say the server's Simple twin in
 *      Simple and the technical words in Pro
 *
 * Every guard here is proven by mutation (the build report, settings-v5).
 * The browser half — real pointer presses, focus, 375 px — is
 * scripts/e2e-settings.mjs (LIVE_LOCAL).
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
import { world, mount, setPro, settle, lastMain, settingsModule, view } from './test-helpers/settings-world.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = JSON.parse(readFileSync(join(ROOT, 'scripts/test-helpers/settings-fixtures.json'), 'utf8'));
const M = await import('../src/public/next/views/settings/model.js');
const T = settingsModule.__testing;

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1200) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const clone = (o) => JSON.parse(JSON.stringify(o));

function answers(over = {}) {
  world.answers = Object.assign(Object.create(null), clone(FIX), over);
}
/** The selected tab's panel (what is on screen under the header). */
function panelOf(html) {
  const i = html.indexOf('data-stg-panel=');
  return i < 0 ? '' : html.slice(html.lastIndexOf('<section', i));
}
function selectedTab(html) {
  const m = /aria-selected="true"[^>]*data-kit-tab="([a-z]+)"/.exec(html);
  return m ? m[1] : null;
}
/** Mount on `tab` in a mode, then leave state as a press would (`mutate`). */
async function paint(tab, pro, mutate, over) {
  answers(over || {});
  world.writeGate.busy = false;
  await setPro(pro);
  await mount({ section: tab });
  if (mutate) { mutate(T.state); T.repaint(); await settle(10); }
  return lastMain();
}

// ═══════════════════════════════════════════════════════════════════════════
section('§A every tab, both modes: one header, one sentence, four tabs');
// ═══════════════════════════════════════════════════════════════════════════
const sentences = {};
for (const tab of M.SETTINGS_TAB_IDS) {
  for (const pro of [false, true]) {
    const html = await paint(tab, pro);
    const ok1 = selectedTab(html) === tab && (html.match(/role="tab"/g) || []).length === 4
      && /<h1 class="kit-op-title">Settings<\/h1>/.test(html) && panelOf(html).length > 200;
    ok(ok1, tab + ' in ' + (pro ? 'Pro' : 'Simple') + ': the header, four tabs, this tab selected, its panel drawn', words(html).slice(0, 300));
    // v4.17.0 (owner A8 + consistency audit §2): no Show Setup, no second Pro switch, no second theme control.
    ok(!/Show Setup|stg-guide-btn|btn-show-setup-guide|settings-pro-switch|data-theme-choice/.test(html),
      tab + ' in ' + (pro ? 'Pro' : 'Simple') + ': no Show Setup, no Pro switch and no theme control of its own (the rail holds each, once)');
    const s = /<p class="kit-op-status">([^<]*)<\/p>/.exec(html);
    sentences[tab + pro] = s ? s[1] : '';
  }
}
ok(new Set(Object.values(sentences)).size === 1 && /Your knowledge builds on Flash Lite 3\.5 \(Gemini\)\./.test(sentences.generalfalse)
  && /3 things in the trash\./.test(sentences.generalfalse), 'the status sentence is the same on every tab and in both modes, from the readings', sentences.generalfalse);
{
  const simple = await paint('general', false);
  ok(!/settings-nav-row/.test(simple) && world.paints.sidebar.every((h) => !/settings-nav-row/.test(h)), 'no sidebar of sections (the tabs are the navigation)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§B never-hide: every warning, cost, refusal, confirm and outcome is in Simple');
// ═══════════════════════════════════════════════════════════════════════════
const fixtures = [
  { tab: 'general', name: 'an update that failed', words: 'network was down',
    mutate: (s) => { s.updatePhase = 'failed'; s.updateError = 'The update did not finish: the network was down.'; } },
  { tab: 'general', name: 'a restart needed', words: 'Restart',
    over: { '/api/version': Object.assign(clone(FIX['/api/version']), { restartRequired: true, onDiskVersion: '4.6.0' }) },
    mutate: (s) => { s.updateCheck = { current: '4.5.0', latest: '4.6.0', updateAvailable: true }; } },
  { tab: 'general', name: 'a System check that found a failure', words: 'No key was found',
    mutate: (s) => { s.quick = { checks: [{ label: 'API key', status: 'fail', detail: 'No key was found.' }, { label: 'Git', status: 'ok', detail: 'git 2.47' }, { label: 'Agent bridge', status: 'warn', detail: 'Codex has no entry.' }], summary: { fail: 1, ok: 1, warn: 1 } }; } },
  // v4.21.0 (owner, 2026-12-20): Verify AI connection lives beside the keys.
  { tab: 'providers', name: 'Verify AI connection failing', words: 'provider said 401',
    mutate: (s) => { s.live = { ok: false, error: 'The provider said 401.' }; } },
  { tab: 'providers', name: 'Verify AI connection\'s confirm, with its cost', words: 'one real API call',
    mutate: (s) => { s.liveConfirmOpen = true; s.liveRunsOn = null; } },
  { tab: 'providers', name: 'a fallback model (a silent change to the bill)', words: 'Using fallback model',
    mutate: (s) => { s.keys.fallback = { provider: 'gemini', requestedModel: 'gemini-3.5-flash-lite', usingModel: 'gemini-3.5-flash', costTier: 'costlier' }; } },
  { tab: 'providers', name: 'the build model gone from the provider', words: null,
    mutate: (s) => { s.keys.liveMissingByModel = { gemini: { 'gemini-3.5-flash-lite': true } }; } },
  { tab: 'providers', name: 'the cross-write gate', words: 'wait for it to finish',
    mutate: () => { world.writeGate.busy = true; } },
  { tab: 'providers', name: 'a build pick refused (owned by a row of the list Simple does not draw)', words: 'not measured for building',
    mutate: (s) => { s.modelPickError = { build: 'That model is not measured for building a wiki.' }; s.modelPickErrorAt = 'gemini::gemini-3.1-flash-lite'; } },
  { tab: 'providers', name: 'a key that could not be saved', words: 'disk is full',
    mutate: (s) => { s.keysActionError = 'Could not save the key: the disk is full.'; } },
  { tab: 'providers', name: 'a saved key that did not become active', words: 'did not become the active provider',
    mutate: (s) => { s.keysActivationNotice = { kind: 'unreported', provider: 'openrouter' }; } },
  // Audit M3: Test on your pages is started in Pro, but a PAID run outlives
  // the switch; its confirm with the cost, its progress and Stop, and its
  // error are drawn in Simple too.
  { tab: 'providers', name: 'Test on your pages, its confirm with the cost', words: 'About $0.12',
    mutate: (s) => { s.qualify = { modelId: 'gemini-3.1-flash-lite', phase: 'confirm', runs: [], estimate: { runs: 9, domain: 'work', promptChars: 1000, time: { fastestSeconds: 60, slowestSeconds: 300 }, cost: { kind: 'priced', usd: 0.12, note: 'for 9 runs' } } }; } },
  { tab: 'providers', name: 'Test on your pages, running (progress and Stop)', words: 'Stop',
    mutate: (s) => { s.qualify = { modelId: 'gemini-3.1-flash-lite', phase: 'running', runs: [], total: 9, startedAt: Date.now() }; } },
  { tab: 'providers', name: 'Test on your pages, failed', words: 'The test failed: quota',
    mutate: (s) => { s.qualify = { modelId: 'gemini-3.1-flash-lite', phase: 'error', runs: [], error: 'The test failed: quota.' }; } },
  { tab: 'providers', name: 'a spending limit Save refused', words: 'whole number',
    mutate: (s) => { s.scanLimitsValidationError = 'Enter a whole number of tokens.'; } },
  // Audit minor 5: three errors Pro said and Simple did not.
  { tab: 'storage', name: 'the domain list could not be read', words: 'The server did not answer.',
    mutate: (s) => { s.vaultDomainsError = 'The server did not answer.'; s.vaultDomains = null; } },
  { tab: 'providers', name: 'a model list check that failed', words: 'Gemini did not answer',
    mutate: (s) => { s.modelCheckError = { gemini: 'Gemini did not answer.' }; } },
  { tab: 'storage', name: 'the folder refused while Backup is connected', words: 'while Backup is connected',
    mutate: (s) => { s.folderPickError = 'The folder can’t change while Backup is connected.'; s.folderPickReason = 'sync-connected'; } },
  { tab: 'storage', name: 'a typed folder refused', words: 'does not exist',
    mutate: (s) => { s.folderPickError = 'The folder picker did not open.'; s.typedFolderError = 'That folder does not exist.'; } },
  { tab: 'storage', name: 'a warning about the folder', words: 'inside iCloud',
    mutate: (s) => { s.folderWarning = 'This folder is inside iCloud Drive.'; } },
  // v4.17.0: the agents' default domain for writes is a preference on General.
  { tab: 'general', name: 'the default domain not saved', words: 'refused the domain',
    mutate: (s) => { s.defaultDomainError = 'The server refused the domain.'; } },
  { tab: 'trash', name: 'a trash outcome', words: 'Restored handoff',
    mutate: (s) => { s.trashOutcome = { text: 'Restored handoff “test-run” to exhibit-site. It is back in Projects.' }; } },
];
// THE PRO-ONLY INSTRUMENTS that may hold protected-looking text, each named
// with why it holds no never-hide item (PROPOSAL-phase5 table (a) puts each in
// Pro): the model catalogue (All models) and the Change… list — per-MODEL
// notes about models the user has not picked ("captured fewer facts", a
// promotional price); Tool activity — a reading of past use ("21 tools not
// used this week"). A refusal a Change… row owns is said at the block in
// Simple; the fixture below checks its words in both modes.
const PRO_INSTRUMENTS = [
  ['class', /(^|\s)settings-block-all(\s|$)/, 'All models: the catalogue, browsed in Pro'],
  ['id', /^settings-build-list$/, 'the Change… list: every candidate model, in Pro'],
  ['id', /^mcp-card-use$/, 'Tool activity: a reading of the last 7 days, in Pro'],
];
const skip = (n) => PRO_INSTRUMENTS.some(([attr, re]) => re.test(String((n.attrs || {})[attr] || '')));
for (const f of fixtures) {
  const simple = await paint(f.tab, false, f.mutate, f.over);
  const pro = await paint(f.tab, true, f.mutate, f.over);
  const faults = pageParityFaults({ simpleTabs: { [f.tab]: panelOf(simple) }, proTabs: { [f.tab]: panelOf(pro) }, skip, map: M.simpleWarnWords });
  ok(faults.length === 0, f.tab + ' · ' + f.name + ': nothing Pro says is missing from Simple', faults.join('\n'));
  if (f.words) ok(words(simple).includes(f.words) && words(pro).includes(f.words), f.tab + ' · ' + f.name + ': "' + f.words + '" is on screen in both modes');
  if (f.simpleWords) {
    const notices = [...panelOf(simple).matchAll(/<div class="kit-notice kit-notice-attention"[\s\S]*?<\/div><\/div><\/div>/g)].map((m) => words(m[0])).join(' | ');
    ok(notices.includes(f.simpleWords) && !/\bMCP\b|JSON|snippet/.test(notices), f.tab + ' · ' + f.name + ': Simple says it as a notice ("' + f.simpleWords + '"), in the Simple words', notices);
  }
}
{
  const simple = await paint('providers', false, fixtures.find((x) => /refused \(owned/.test(x.name)).mutate);
  ok(/id="build-pick-error"/.test(simple), '#build-pick-error exists in Simple (revealInMain can reach the refusal)');
  const running = await paint('providers', false, (st) => { st.qualify = { modelId: 'gemini-3.1-flash-lite', phase: 'running', runs: [], total: 9, startedAt: Date.now() }; });
  ok(/id="qualify-stop"/.test(running) && (running.match(/id="browse-qualify-host"/g) || []).length === 1, 'Simple: a running test keeps its Stop, in ONE panel (unique ids)');
  const runningPro = await paint('providers', true, (st) => { st.qualify = { modelId: 'gemini-3.1-flash-lite', phase: 'running', runs: [], total: 9, startedAt: Date.now() }; });
  ok(/id="qualify-stop"/.test(runningPro) && !/data-stg-qualify/.test(runningPro), 'Pro: the catalogue hosts the panel; the Simple block is not drawn beside it');
  const simpleF = await paint('storage', false, fixtures.find((x) => /Backup is connected/.test(x.name)).mutate);
  ok(/data-stg-act="open-sync"[^>]*>Open Backup</.test(simpleF), 'the folder refusal offers Open Backup beside it');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§C every door lands, in both modes');
// ═══════════════════════════════════════════════════════════════════════════
for (const [door, tab, el] of [['general', 'general', null], ['updates', 'general', 'stg-updates'], ['providers', 'providers', null],
  ['health', 'providers', 'stg-limits'], ['storage', 'storage', null], ['github-token', 'storage', null],
  ['mcp', 'general', null], ['agents', 'general', null], ['trash', 'trash', null], ['bogus', 'general', null],
  ['model', 'providers', 'stg-model'], ['keys', 'providers', 'stg-keys'], ['limits', 'providers', 'stg-limits'],
  ['ai', 'providers', null], ['folder', 'storage', null], ['constructor', 'general', null]]) {
  for (const pro of [false, true]) {
    answers();
    await setPro(pro);
    const html = await mount({ section: door });
    ok(selectedTab(html) === tab && (!el || html.includes('id="' + el + '"')),
      'door "' + door + '" (' + (pro ? 'Pro' : 'Simple') + ') → ' + tab + (el ? ', #' + el + ' on screen' : ''), selectedTab(html));
  }
}
// Every alias the model declares, read from the model itself: its anchor is
// an element the REAL page draws on that tab, in both modes (a door whose
// anchor is missing lands at the top of the tab, silently).
for (const name of Object.keys(M.SECTION_ALIASES)) {
  const a = M.SECTION_ALIASES[name];
  for (const pro of [false, true]) {
    answers();
    await setPro(pro);
    const html = await mount({ section: name });
    ok(selectedTab(html) === a.tab && (!a.anchor || html.includes('id="' + a.anchor + '"')),
      'alias "' + name + '" (' + (pro ? 'Pro' : 'Simple') + ') → ' + a.tab + (a.anchor ? ' › #' + a.anchor + ' drawn' : ''));
  }
}
{
  answers();
  await setPro(false);
  await mount({ section: 'health' });
  ok(T.state.landAnchor === 'stg-limits' || T.state.landAnchor === null, 'the Health door asks for Spending limits to be brought into view');
  const simple = lastMain();
  ok(/id="stg-limits"[\s\S]*data-stg-focus="input-cost-ceiling"/.test(simple), 'Simple\'s Spending limits says the values and its Turn on Pro › lands on the inputs');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D the Pro switch repaints the page at once');
// ═══════════════════════════════════════════════════════════════════════════
{
  answers();
  await setPro(false);
  await mount({ section: 'providers' });
  const before = lastMain();
  const n = world.paints.main.length;
  await setPro(true);
  const after = lastMain();
  // v4.21.0 (owner-approved redesign): no figure strip in either mode — every
  // figure is on a row (retired by name: "turning Pro on paints Pro's figure
  // strip with no other press", "Pro's strip has the contract's Lists checked tile").
  ok(world.paints.main.length > n && !/id="stg-ai-ov"/.test(before) && !/id="stg-ai-ov"/.test(after), 'turning Pro on repaints at once, and draws no figure strip');
  ok(/All models/.test(words(after)) && !/All models/.test(words(panelOf(before))), 'and Pro\'s catalogue appears (it was not drawn in Simple)');
  await setPro(false);
  ok(!/id="stg-ai-ov"/.test(lastMain()), 'turning it off takes them away again');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E Simple\'s rows: tasks finish in Simple');
// ═══════════════════════════════════════════════════════════════════════════
{
  const simple = await paint('providers', false);
  const p = panelOf(simple);
  ok((p.match(/data-stg-key="/g) || []).length === 3 && !/data-disconnect=/.test(p), 'three provider rows, each a kit Row with one action');
  ok(!/A <strong>local model<\/strong>/.test(p), 'the local-model footnote is Pro\'s (it describes a feature that is not built)');
  ok(!/build-lb-price/.test(p) && !/per 1M/.test(words(p)), 'Simple says no per-1M rate (P5-D10)');
  const open = await paint('providers', false, (s) => { s.stgKeyOpen = 'gemini'; });
  ok(/data-disconnect="gemini"/.test(open) && /data-replace="gemini"/.test(open), 'Manage opens today\'s key row in place: Replace key and Disconnect (every key task in Simple)');
  const adding = await paint('providers', false, (s) => { s.stgKeyOpen = 'anthropic'; s.replacing = 'anthropic'; });
  ok(/id="replace-input-anthropic"/.test(adding) && /data-save-key="anthropic"/.test(adding), 'Add key opens the key field with Save');
  const proHtml = await paint('providers', true);
  // v4.21.0: the local-model footnote left (it described a feature that is not built); Pro's providers are Simple's rows.
  ok(/per 1M/.test(words(proHtml)) && !/A <strong>local model<\/strong>/.test(proHtml) && (panelOf(proHtml).match(/data-stg-key="/g) || []).length === 3,
    'Pro keeps the rates, draws the same three provider rows, and no local-model footnote');

  // v4.17.0 (owner A8): Settings keeps preferences only — the agents' default
  // domain for writes stays (General, both modes); connecting is Setup's.
  for (const pro of [false, true]) {
    const gen = await paint('general', pro);
    ok(/select-default-domain/.test(gen) && /Default domain for agents/.test(words(gen)), (pro ? 'Pro' : 'Simple') + ': the default domain for agents\' writes is a preference on General, its picker drawn');
    ok(!/data-mcpi-act|Connect an agent|Install for me/.test(gen), (pro ? 'Pro' : 'Simple') + ': General draws no connect or install control');
  }

  const quiet = await paint('providers', false, null, { '/api/health/ai-settings': Object.assign(clone(FIX['/api/health/ai-settings']), { costCeilingTokens: 150000 }) });
  ok(/Duplicate scans stop at 150,000 tokens \(your setting\)\./.test(words(quiet)), 'a non-default spending limit is said in Simple, in words, in its own row');
  // v4.21.0: no "More in Pro" quiet line on any tab (retired by name: "<tab>: Simple ends with the quiet line and Turn on Pro ›").
  for (const tab of M.SETTINGS_TAB_IDS) {
    const h = await paint(tab, false);
    ok(!/More in Pro/.test(words(h)) && !/class="stg-quiet"/.test(h), tab + ': Simple draws no quiet line');
  }
  // Audit M6: Trash's quiet line promised "a size and a deleted-on column",
  // which nothing drew. It now names what Pro adds — and Pro draws exactly
  // that: each item's folder and the trash folder (audit minor 9: those
  // `state/…` paths are Pro's precise text, not Simple's).
  {
    const tS = await paint('trash', false);
    const tP = await paint('trash', true);
    ok(!/state\//.test(words(panelOf(tS))) && !/Folder:/.test(words(panelOf(tS))) && /from domains\//.test(words(panelOf(tP))) && /Folder:/.test(words(panelOf(tP))),
      'Trash: Pro draws the folders the line promises; Simple says no folder path', words(panelOf(tP)).slice(0, 300));
    ok(/\bhandoffs?\b/.test(words(panelOf(tS))) && !/\bnotes\b/.test(words(panelOf(tS))), 'Trash (Simple): the rows say "handoffs", as the tab does', words(panelOf(tS)).slice(0, 1400));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E2 v4.21.0: one shape — kit rows, one control each; an update waiting shows only its button');
// ═══════════════════════════════════════════════════════════════════════════
{
  for (const pro of [false, true]) {
    const m = pro ? 'Pro' : 'Simple';
    // The owner's rule (2026-12-20, the harness tab's): while an update waits,
    // the row shows NO "Update available" marker and no Check button — the
    // install box under it holds the one button.
    const waiting = panelOf(await paint('general', pro, (s) => { s.updateCheck = { current: '4.5.0', latest: '4.6.0', updateAvailable: true }; }));
    const row = (waiting.match(/<div class="kit-row[^"]*">[\s\S]*?data-stg-update-state[\s\S]*?<\/div>/) || [''])[0];
    ok(row && !/kit-mk-update|Update available<\/span><\/span>/.test(row) && !/id="btn-check-updates"/.test(waiting) && /id="btn-apply-update"|data-upd-download|btn-installer/.test(waiting),
      m + ': an update waits — no marker and no Check button on the row; the install button is under it', words(row).slice(0, 200));
    const current = panelOf(await paint('general', pro, (s) => { s.updateCheck = { current: '4.5.0', latest: '4.5.0', updateAvailable: false }; }));
    ok(/id="btn-check-updates"/.test(current) && /kit-mk-ready/.test(current), m + ': up to date — the ✓ marker and Check for updates');
    // Text size and the map: the kit's segmented control, ONE look (the private fs-seg strip left).
    ok(!/fs-seg-btn/.test(current) && (current.match(/class="kit-seg"/g) || []).length >= 1 && /data-font-scale="default"[^>]*|data-kit-seg="default" data-font-scale="default"/.test(current),
      m + ': Text size is the kit segmented control, still wired by data-font-scale');
    // Knowledge folder: one row, no per-domain list.
    const folder = panelOf(await paint('storage', pro));
    ok(/data-stg-folder/.test(folder) && !/cur-mon-line|settings-vault-domains/.test(folder), m + ': the knowledge folder is one row and draws no domain list');
    // Verify AI connection is beside the keys, not on General.
    const ai = panelOf(await paint('providers', pro));
    ok(/id="btn-verify-ai"/.test(ai) && !/id="btn-verify-ai"/.test(current), m + ': Verify AI connection is on AI model & keys, not General');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§F P5-D10: the typical prices, in both modes');
// ═══════════════════════════════════════════════════════════════════════════
for (const pro of [false, true]) {
  world.requests.length = 0;
  const html = await paint('providers', pro);
  await settle(20);
  const after = lastMain();
  const asked = world.requests.find((r) => r.path === '/api/ingest-queue/estimate');
  const body = asked ? JSON.parse(asked.body) : null;
  ok(body && body.files && body.files[0].size === 20 * 1024, (pro ? 'Pro' : 'Simple') + ': the estimate route is asked about Domain › Add\'s 20 KB article', asked && asked.body);
  ok(/about \$0\.04–\$0\.07 for a typical article/.test(words(after)), (pro ? 'Pro' : 'Simple') + ': "about $0.04–$0.07 for a typical article" under Your AI model', words(panelOf(after)).slice(0, 600));
  ok(/about \$0\.\d+–\$0\.\d+ an answer/.test(words(after)), (pro ? 'Pro' : 'Simple') + ': Ask\'s range, "about $x–$y an answer"');
  void html;
}

{
  // Audit minor 6: with only Shared Brain mirrors the price is still worked
  // out (a mirror stands in); with no domain, or a failing estimate, the row
  // SAYS so — never a blank where a cost goes. In both modes.
  const vd = FIX['/api/vault/domains'] || FIX['/api/config/vault-domains'];
  const shapes = [
    ['only a read-only copy of a Shared Brain', (v) => v.map((x) => Object.assign({}, x, { slug: 'shared-' + x.slug })), null, /about \$0\.04–\$0\.07 for a typical article/],
    ['no domain at all', () => [], null, /shown once you have a domain/],
    ['a failing estimate', null, () => ({ ok: false, status: 500, json: async () => ({ error: 'boom' }), text: async () => '', headers: { get: () => 'application/json' } }), /could not be worked out just now/],
  ];
  for (const [name, mapDomains, estimate, want] of shapes) {
    for (const pro of [false, true]) {
      const over = {};
      if (estimate) over['/api/ingest-queue/estimate'] = estimate;
      await paint('providers', pro, null, over);
      if (mapDomains) { T.state.vaultDomains = mapDomains(T.state.vaultDomains || []); }
      T.state.buildTypicalKey = null;
      await T.refreshBuildTypical();
      await settle(10);
      ok(want.test(words(lastMain())), (pro ? 'Pro' : 'Simple') + ' · ' + name + ': the typical-article price says ' + want, (/typical article[^.]*/.exec(words(lastMain())) || [''])[0]);
    }
  }
  void vd;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§K the screen review (REVIEW-screen-v460) items, on the real page');
// ═══════════════════════════════════════════════════════════════════════════
{
  // 1. Your AI model in Simple: the provider and the typical price on ONE
  //    line INSIDE the card (role="status"), after the picker.
  await paint('providers', false);
  await settle(20);
  const card = (/<div class="build-current[^"]*" role="status">([\s\S]*?)<\/div>(?=<div class="build-cheapest|<\/div>|$)/.exec(lastMain()) || [])[0] || '';
  const top = (/<div class="build-current-top">([\s\S]*?)<\/span><\/div>/.exec(lastMain()) || [])[0] || '';
  ok(/build-current-provider">Gemini</.test(top) && /data-stg-typical>about \$0\.04–\$0\.07 for a typical article</.test(top),
    '1. Simple: "Gemini · about $0.04–$0.07 for a typical article" on the picker\'s line, inside the card', words(top) || words(card).slice(0, 300));
  ok(!/<p class="stg-typical"/.test(panelOf(lastMain())), '1. …and not as an orphan paragraph under the card');
  // 3. Software update states where you are, in both modes.
  for (const pro of [false, true]) {
    const g = await paint('general', pro);
    ok(/data-stg-update-state/.test(g) && /Not checked yet · running v4\.5\.0/.test(words(g)), '3. ' + (pro ? 'Pro' : 'Simple') + ': the update row says "Not checked yet · running v4.5.0" beside Check for updates');
    const c = await paint('general', pro, (st) => { st.updateCheck = { current: '4.5.0', latest: '4.5.0', updateAvailable: false }; });
    ok(/You’re up to date · running v4\.5\.0/.test(words(c)) && (words(c).match(/You’re up to date/g) || []).length === 1,
      '3. ' + (pro ? 'Pro' : 'Simple') + ': after a check, "You’re up to date · running v4.5.0" — said once (no second box)', words(c).slice(0, 300));
  }
  // 4. v4.17.0 (consistency audit §2: Pro ×3, Theme ×2 on one screen): the
  // Pro switch and the theme are the rail's, once each — General draws neither.
  const g = await paint('general', false);
  ok(!/nothing is removed/.test(words(g)) && !/block-pro-mode|settings-pro-switch/.test(g) && !/data-theme-choice/.test(g),
    '4. no Pro switch row and no theme control on General (the rail holds each, once)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§G P5-D12: Projects says the server\'s Simple twin while Pro is off');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { toFixNotices, fixSpec } = await import('../src/public/next/views/projects/model.js');
  const data = { tools: [{ id: 'codex', label: 'Codex', saved: { at: '2026-12-01T10:00:00Z', thisMachine: true } }], toFix: [{ tool: 'codex', kind: 'bridge', text: 'Codex’s MCP entry: outdated.', detail: 'Open Settings › Agents to see each file it read.',
    simpleText: 'Codex’s connection to The Curator needs a fix.', simpleDetail: 'Open Settings › Agents to see what The Curator found.',
    fixes: [{ kind: 'copy-snippet', tool: 'codex', label: 'Copy MCP entry', simpleLabel: 'Copy the setup text' }] }] };
  const s = toFixNotices(data, false)[0];
  const p = toFixNotices(data, true)[0];
  if (!s || !p) { ok(false, 'a Codex that saved this project still produces its fix notice in Simple and Pro (P5/P12: a harness that never saved is quiet)', JSON.stringify({ s: !!s, p: !!p })); throw new Error('§G needs a notice to assert on'); }
  ok(s.title === 'Codex’s connection to The Curator needs a fix.' && /what The Curator found/.test(s.line), 'Simple: the server\'s simpleText and simpleDetail', JSON.stringify(s));
  ok(/MCP entry/.test(p.title), 'Pro: the technical words', p.title);
  // Agents setup (owner, 2026-11-30: a fix appears ONCE): in Simple the fix
  // is on the agent's checklist line, so its words are read there; a notice
  // drawn without the cards (lines: false) still says the simpleLabel.
  const sl = toFixNotices(data, false, { lines: false })[0];
  ok(sl.actions[0].label === 'Copy the setup text' && p.actions[0].label === 'Copy MCP entry', 'the fix button says its simpleLabel in Simple');
  ok(s.actions.length === 0 && s.pointsTo && s.pointsTo.line === 'connect', 'Simple with the checklist cards: the notice points to the Connected line, with no button', JSON.stringify(s));
  ok(fixSpec({ kind: 'settings', label: 'Open Settings › Agents' }, null, null, false).label === 'Open Settings › Agents', 'the settings door says Agents (P5-D3)');
  const old = toFixNotices({ tools: [], toFix: [{ kind: 'x', text: 'An older server line.', detail: 'Its detail.' }] }, false)[0];
  ok(old.title === 'An older server line.', 'an older server with no twin: its own words are said');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§H no GitHub token in Settings (v4.20.0, F66)');
// ═══════════════════════════════════════════════════════════════════════════
{
  for (const pro of [false, true]) {
    const h = panelOf(await paint('storage', pro, null, {}));
    ok(!/GitHub token|read-only token|type="password"/i.test(h), (pro ? 'Pro' : 'Simple') + ': Knowledge folder is about the folder only; tokens are in Setup › GitHub access');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§J a background read waits while the user types or a menu is open (audit M2)');
// ═══════════════════════════════════════════════════════════════════════════
{
  // A field in the view has focus (the fake document's activeElement stands
  // for the browser's): a read landing must not repaint the column under it.
  const field = { tagName: 'INPUT', type: 'number', id: 'input-cost-ceiling', closest: (sel) => (/#view-root/.test(sel) ? {} : null) };
  await paint('providers', true);
  const n0 = world.paints.main.length;
  // Something the read changes on screen: the spending limit (v4.17.0: the
  // agents count left the header with the Agents tab).
  const before = lastMain();
  document.activeElement = field;
  world.answers['/api/health/ai-settings'] = Object.assign(clone(FIX['/api/health/ai-settings']), { costCeilingTokens: 175000 });
  await T.loadAiHealth();
  await settle(10);
  ok(world.paints.main.length === n0, 'a background read that lands while a field has focus paints nothing', world.paints.main.length - n0);
  await new Promise((r) => setTimeout(r, 800));
  ok(world.paints.main.length === n0, 'and still nothing 800 ms later while the field keeps focus');
  document.activeElement = null;
  await new Promise((r) => setTimeout(r, 800));
  ok(world.paints.main.length > n0 && lastMain() !== before, 'once the field lets go, the deferred paint lands (nothing is lost)');
  // (v4.17.0: the press-read case — Agents' Check again — left with the Agents tab;
  // a tab press's read is held by §L's `{pressed: true}` path.)
  // The late price and the scan limits read are background reads too.
  // (Each answer differs from what is on screen, so a paint WOULD change it.)
  // The price is first taken OFF the screen (a paint), so the late price
  // read would change what is drawn if it painted.
  T.state.buildTypicalKey = null;
  T.state.buildTypicalWords = '';
  document.activeElement = null; T.repaint(); document.activeElement = field;
  const n2 = world.paints.main.length;
  world.answers['/api/health/ai-settings'] = Object.assign(clone(FIX['/api/health/ai-settings']), { costCeilingTokens: 150000 });
  await T.refreshBuildTypical();
  await T.loadAiHealth();
  await settle(10);
  ok(world.paints.main.length === n2, 'the typical price and the scan limits read wait too');
  document.activeElement = null;
  await new Promise((r) => setTimeout(r, 800));
  ok(world.paints.main.length > n2 && /id="input-cost-ceiling" value="150000"/.test(lastMain()), 'and land once the field lets go');
}
{
  // STATE-BACKED: what was typed and not saved survives any repaint — the
  // late scan-limits read and the Pro switch off and on.
  await paint('providers', true);
  T.state.costCeilingInput = '123456';
  T.state.limitsDirty = true;
  await T.loadAiHealth();
  await settle(10);
  ok(/id="input-cost-ceiling" value="123456"/.test(lastMain()), 'a typed, unsaved spending limit is not reset by the late read', (/id="input-cost-ceiling" value="(\d*)"/.exec(lastMain()) || [])[1]);
  await setPro(false);
  await setPro(true);
  ok(/id="input-cost-ceiling" value="123456"/.test(lastMain()), 'nor by Pro off and on');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§L the entry\'s first reads wait for a menu opened in the first second (final round)');
// ═══════════════════════════════════════════════════════════════════════════
{
  // Every read the entry starts (the version, the landing tab's data, the
  // idle prefetch of the others) is held until `release`, so the first paint
  // is onEnter's own and everything after it is a read landing. A focused
  // field in the view stands for the open build-model menu: both are what
  // settingsBusyForIdlePaint asks about, and the browser half
  // (e2e-settings) opens the real menu.
  const { jsonResponse } = await import('./test-helpers/settings-harness.mjs');
  await setPro(true);
  answers({});
  let release;
  const gate = new Promise((r) => { release = r; });
  for (const p of Object.keys(FIX)) {
    const body = clone(FIX[p]);
    world.answers[p] = async () => { await gate; return jsonResponse(body); };
  }
  const field = { tagName: 'INPUT', type: 'search', id: 'build-model-search', closest: (sel) => (/#view-root/.test(sel) ? {} : null) };
  document.activeElement = null;
  // A COLD entry (no kept read — final round 2 keeps the last one; §N).
  if (world.teardown) { try { world.teardown(); } catch { /* ignore */ } world.teardown = null; }
  T.dropKeptRead();
  await mount({ section: 'providers', ticks: 3 });
  const n0 = world.paints.main.length;
  ok(n0 >= 1 && T.state.keys === null, 'CONTROL: the entry painted once and its reads are still out', n0);
  document.activeElement = field;          // the user opened the menu / is typing
  release();
  await settle(60);
  await new Promise((r) => setTimeout(r, 300));
  await settle(20);
  ok(T.state.keys !== null && T.state.version !== null, 'CONTROL: the reads have landed (keys and version are in state)');
  ok(world.paints.main.length === n0, 'no read the entry started repaints the column while the menu is open / the field has focus', world.paints.main.length - n0);
  document.activeElement = null;
  await new Promise((r) => setTimeout(r, 800));
  await settle(10);
  ok(world.paints.main.length > n0 && /data-stg-key=|id="stg-keys"/.test(lastMain()), 'once it closes, the deferred paint lands with what was read', world.paints.main.length - n0);

  // A TAB PRESS'S READ IS NEVER DEFERRED: the paint after its data lands
  // comes at once, field focused or not.
  T.state.trash = null;
  let releaseTrash;
  const trashGate = new Promise((r) => { releaseTrash = r; });
  const trashBody = clone(FIX['/api/trash']);
  world.answers['/api/trash'] = async () => { await trashGate; return jsonResponse(trashBody); };
  document.activeElement = field;
  const n1 = world.paints.main.length;
  T.switchTab('trash');
  ok(world.paints.main.length === n1 + 1, 'the press paints its tab at once', world.paints.main.length - n1);
  releaseTrash();
  await settle(30);
  ok(world.paints.main.length >= n1 + 2 && T.state.trash !== null, 'and the read it asked for paints at once too, with a field focused', world.paints.main.length - n1);
  document.activeElement = null;
}

section('§N a return paints the last read in its first frame, then reads again (final round 2, re-audit open 1)');
{
  const { jsonResponse } = await import('./test-helpers/settings-harness.mjs');
  await setPro(false);
  document.activeElement = null;
  // A visit that read everything…
  answers({});
  await mount({ section: 'providers' });
  ok(T.state.keys !== null && T.state.config !== null && T.state.trash !== null, 'CONTROL: the first visit read keys, config and trash');
  T.state.replaceValue = 'sk-typed-not-saved'; T.state.stgKeyOpen = 'anthropic'; T.state.liveConfirmOpen = true;
  // …then a return whose reads are all held.
  let release;
  const gate = new Promise((r) => { release = r; });
  answers({});
  const v2 = Object.assign(clone(FIX['/api/version']), { version: '9.9.9' });
  for (const p of Object.keys(FIX)) {
    const body = p === '/api/version' ? v2 : clone(FIX[p]);
    world.answers[p] = async () => { await gate; return jsonResponse(body); };
  }
  const r0 = world.requests.length;
  await mount({ section: 'providers', ticks: 3 });
  const first = world.paints.main[0] || '';
  ok(/data-stg-key="/.test(first) && !/Loading provider status/.test(first), 'the FIRST paint of the return draws the providers from the last read — no loader, no empty tab', words(first).slice(0, 200));
  ok(T.state.keys !== null && T.state.staleReads.has('keys') && T.state.staleReads.has('config'), '…and marks them stale: they are being read again');
  ok(T.state.replaceValue === '' && !T.state.stgKeyOpen && T.state.liveConfirmOpen === false, 'only READINGS are kept: a typed key, an open row and a confirm start fresh');
  for (const tab of M.SETTINGS_TAB_IDS) {
    T.switchTab(tab);
    ok(!/Loading|Checking your agents…/.test(panelOf(lastMain())) && panelOf(lastMain()).length > 200, 'the ' + tab + ' tab paints from the last read while its reads are out', words(panelOf(lastMain())).slice(0, 120));
  }
  T.switchTab('providers');
  release();
  await settle(60);
  await new Promise((r) => setTimeout(r, 300));
  await settle(30);
  const paths = world.requests.slice(r0).map((x) => x.path);
  ok(['/api/config/api-keys', '/api/config', '/api/trash', '/api/config/default-domain', '/api/version'].every((p) => paths.includes(p)), 'every kept reading is read again in the background', paths.join(' '));
  ok(T.state.staleReads.size === 0 || [...T.state.staleReads].every((k) => !['keys', 'config', 'trash', 'mcp', 'version'].includes(k)), '…and is no longer stale once read', [...T.state.staleReads].join());
  ok(T.state.version && T.state.version.version === '9.9.9', '…and what the new read says replaces the kept one', T.state.version && T.state.version.version);
  // A failed re-read keeps the last good reading on screen.
  answers({});
  world.answers['/api/config/api-keys'] = async () => { throw new Error('The Curator is not answering.'); };
  await mount({ section: 'providers' });
  ok(T.state.keys !== null && /data-stg-key="/.test(lastMain()) && /Could not check your keys again\. The Curator is not answering\./.test(words(lastMain())),
    'a re-read that fails keeps the last good reading on screen, and says the failure beside it', T.state.keysActionError);
  // A knowledge-folder switch drops it: the next visit is cold.
  T.dropKeptRead();
  if (world.teardown) { try { world.teardown(); } catch { /* ignore */ } world.teardown = null; }
  T.dropKeptRead();
  answers({});
  let rel2; const g2 = new Promise((r) => { rel2 = r; });
  for (const p of Object.keys(FIX)) { const body = clone(FIX[p]); world.answers[p] = async () => { await g2; return jsonResponse(body); }; }
  await mount({ section: 'providers', ticks: 3 });
  ok(T.state.keys === null && !/data-stg-key="/.test(world.paints.main[0] || ''), 'CONTROL: with the kept read dropped (a folder switch), the return is cold');
  rel2(); await settle(60);
  // The fallback banner's advice names no sidebar (Settings has none since
  // v4.6.0; final round 2 dropped "or the Updates button in the sidebar").
  for (const pro of [false, true]) {
    const html = await paint('providers', pro, (st) => { st.keys.fallback = { provider: 'gemini', requestedModel: 'gemini-3.5-flash-lite', usingModel: 'gemini-3.5-flash', costTier: 'costlier' }; });
    const w = words(html);
    ok(/Check for updates in General/.test(w) && !/sidebar/i.test(w), 'the fallback banner\'s advice: Check for updates in General, never a sidebar (' + (pro ? 'Pro' : 'Simple') + ')', (w.match(/[^.]*(Check for updates|sidebar)[^.]*\./gi) || []).join(' | '));
  }
  const SRC = readFileSync(join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
  ok(/onKeptDataDrop\(\(\) => \{ keptRead = null; keptDroppedThisMount = true; \}\);/.test(SRC), 'the kept read registers with the shell\'s folder-switch drop (app.js dropKeptData)');
}

section('§M the shell draws no sidebar for Settings (final round, nav request 6)');
ok(view().noSidebar === true, 'Settings registers with noSidebar: true (app.js mountView sets data-no-sidebar; test-nav-transition 1.28n–q drives the shell)');

world.teardown && world.teardown();
console.log(`\n${fail ? '✗' : '✓'} test-settings-behaviour: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
