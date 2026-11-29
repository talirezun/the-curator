#!/usr/bin/env node
/**
 * test-settings-behaviour.js — OFFLINE. The Settings page's BEHAVIOUR through
 * the REAL views/settings.js (v4.6.0, phase 5 release 1, CONTRACT-settings-
 * v460), imported in Node by scripts/test-helpers/settings-harness.mjs (only
 * app.js, memory.js and onboarding.js are stood in for) and mounted the way
 * the shell mounts it, over fixture answers captured from an isolated demo
 * install (scripts/test-helpers/settings-fixtures.json, paths scrubbed).
 *
 *   §A every tab renders in BOTH modes; one header, one sentence, five tabs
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
import { world, mount, setPro, settle, lastMain, settingsModule } from './test-helpers/settings-world.mjs';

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
section('§A every tab, both modes: one header, one sentence, five tabs');
// ═══════════════════════════════════════════════════════════════════════════
const sentences = {};
for (const tab of M.SETTINGS_TAB_IDS) {
  for (const pro of [false, true]) {
    const html = await paint(tab, pro);
    const ok1 = selectedTab(html) === tab && (html.match(/role="tab"/g) || []).length === 5
      && /<h1 class="kit-op-title">Settings<\/h1>/.test(html) && panelOf(html).length > 200;
    ok(ok1, tab + ' in ' + (pro ? 'Pro' : 'Simple') + ': the header, five tabs, this tab selected, its panel drawn', words(html).slice(0, 300));
    const s = /<p class="kit-op-status">([^<]*)<\/p>/.exec(html);
    sentences[tab + pro] = s ? s[1] : '';
  }
}
ok(new Set(Object.values(sentences)).size === 1 && /Your wiki builds on Flash Lite 3\.5 \(Gemini\)\./.test(sentences.generalfalse)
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
    mutate: (s) => { s.quick = { checks: [{ label: 'AI key', status: 'fail', detail: 'No key was found.' }, { label: 'Git', status: 'ok', detail: 'git 2.47' }, { label: 'Agent bridge', status: 'warn', detail: 'Codex has no entry.' }], summary: { fail: 1, ok: 1, warn: 1 } }; } },
  { tab: 'general', name: 'Verify AI connection failing', words: 'provider said 401',
    mutate: (s) => { s.live = { ok: false, error: 'The provider said 401.' }; } },
  { tab: 'general', name: 'Verify AI connection\'s confirm, with its cost', words: 'one real API call',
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
  { tab: 'providers', name: 'a spending limit Save refused', words: 'whole number',
    mutate: (s) => { s.scanLimitsValidationError = 'Enter a whole number of tokens.'; } },
  { tab: 'storage', name: 'the folder refused while Sync is connected', words: 'while Sync is connected',
    mutate: (s) => { s.folderPickError = 'The folder can’t change while Sync is connected.'; s.folderPickReason = 'sync-connected'; } },
  { tab: 'storage', name: 'a typed folder refused', words: 'does not exist',
    mutate: (s) => { s.folderPickError = 'The folder picker did not open.'; s.typedFolderError = 'That folder does not exist.'; } },
  { tab: 'storage', name: 'a warning about the folder', words: 'inside iCloud',
    mutate: (s) => { s.folderWarning = 'This folder is inside iCloud Drive.'; } },
  { tab: 'storage', name: 'a saved GitHub token that failed its test', words: 'GitHub said 404',
    over: { '/api/config/github-read-token': { ok: true, present: true, last4: '7c2e', kind: 'fine-grained' } },
    mutate: (s) => { s.ghTokenTest = { ok: false, repo: 'owner/repo', message: 'GitHub said 404.' }; } },
  { tab: 'mcp', name: 'a connection test that failed', words: 'did not answer in 10 s',
    mutate: (s) => { s.mcpExerciseError = 'My Curator did not answer in 10 s'; } },
  // P5-D12 on Agents: Pro says the install surface's technical sentence, Simple
  // its twin (simpleWarnWords) — the parity check maps one to the other, so a
  // warning with no Simple twin on screen is red.
  { tab: 'mcp', name: 'an agent whose setup needs a fix', simpleWords: 'Its connection to The Curator needs attention: outdated',
    mutate: (s) => { s.mcpInstall.status.data.tools[0].setupFix = { word: 'outdated' }; } },
  { tab: 'mcp', name: 'an agent whose entry is out of date', simpleWords: 'Claude Desktop needs a fix',
    mutate: (s) => { Object.assign(s.mcpInstall.status.data.tools[0], { status: 'needs-update', installer: 'file', reason: { code: 'entry_outdated', message: 'Its MCP entry is out of date.' } }); } },
  { tab: 'mcp', name: 'the default domain not saved', words: 'refused the domain',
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
  const simpleF = await paint('storage', false, fixtures.find((x) => /Sync is connected/.test(x.name)).mutate);
  ok(/data-stg-act="open-sync"[^>]*>Open Sync</.test(simpleF), 'the folder refusal offers Open Sync beside it');
  const tokenFail = await paint('storage', false, fixtures.find((x) => /GitHub token/.test(x.name)).mutate);
  ok(/kit-notice-attention/.test(tokenFail) && /did not read that repository/.test(words(tokenFail)), 'a failing saved token is a needs-you notice in Simple');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§C every door lands, in both modes');
// ═══════════════════════════════════════════════════════════════════════════
for (const [door, tab, el] of [['general', 'general', null], ['updates', 'general', 'block-updates'], ['providers', 'providers', null],
  ['health', 'providers', 'stg-limits'], ['storage', 'storage', null], ['github-token', 'storage', 'stg-gh-token'],
  ['mcp', 'mcp', null], ['agents', 'mcp', null], ['trash', 'trash', null], ['bogus', 'general', null],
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
  ok(world.paints.main.length > n && !/id="stg-ai-ov"/.test(before) && /id="stg-ai-ov"/.test(after), 'turning Pro on paints Pro\'s figure strip with no other press');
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
  ok(/per 1M/.test(words(proHtml)) && /A <strong>local model<\/strong>/.test(proHtml), 'Pro keeps the rates and the footnote');

  const agents = await paint('mcp', false);
  const tools = FIX['/api/mcp/install/status'].tools.length;
  ok((agents.match(/class="kit-row"/g) || []).length === tools, 'one kit Row per agent on this computer (' + tools + ')');
  ok(/kit-notice-info[\s\S]*btn-primary[^>]*data-mcpi-act="to-projects"/.test(agents), 'Connect agents from a project, with Connect an agent as the primary');
  ok(!/id="btn-mcp-exercise"/.test(agents) && /id="btn-mcp-self-test"/.test(agents), 'Test connection in Simple; Test all tools is Pro\'s');
  ok(/data-lb-trigger="select-default-domain"|id="select-default-domain"/.test(agents) || /select-default-domain/.test(agents), 'the default domain for writes is a setting: its picker is in Simple');
  const proAgents = await paint('mcp', true);
  ok(/id="btn-mcp-exercise"/.test(proAgents) && /id="mcp-overview"/.test(proAgents), 'Pro adds Test all tools and the tile strip');

  const quiet = await paint('providers', false, null, { '/api/health/ai-settings': Object.assign(clone(FIX['/api/health/ai-settings']), { costCeilingTokens: 150000 }) });
  ok(/Duplicate scans stop at 150,000 tokens — your setting\./.test(words(quiet)), 'a non-default spending limit is said in Simple, in words');
  for (const tab of M.SETTINGS_TAB_IDS) {
    const h = await paint(tab, false);
    ok(/data-stg-act="pro-on"/.test(h) === true, tab + ': Simple ends with the quiet line and Turn on Pro ›');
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
  ok(/about \$0\.\d+–\$0\.\d+ an answer/.test(words(after)), (pro ? 'Pro' : 'Simple') + ': Chat\'s range, "about $x–$y an answer"');
  void html;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§G P5-D12: Projects says the server\'s Simple twin while Pro is off');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { toFixNotices, fixSpec } = await import('../src/public/next/views/projects/model.js');
  const data = { tools: [{ id: 'codex', label: 'Codex' }], toFix: [{ tool: 'codex', kind: 'bridge', text: 'Codex’s MCP entry: outdated.', detail: 'Open Settings › Agents to see each file it read.',
    simpleText: 'Codex’s connection to The Curator needs a fix.', simpleDetail: 'Open Settings › Agents to see what The Curator found.',
    fixes: [{ kind: 'copy-snippet', tool: 'codex', label: 'Copy MCP entry', simpleLabel: 'Copy the setup text' }] }] };
  const s = toFixNotices(data, false)[0];
  const p = toFixNotices(data, true)[0];
  ok(s.title === 'Codex’s connection to The Curator needs a fix.' && /what The Curator found/.test(s.line), 'Simple: the server\'s simpleText and simpleDetail', JSON.stringify(s));
  ok(/MCP entry/.test(p.title), 'Pro: the technical words', p.title);
  ok(s.actions[0].label === 'Copy the setup text' && p.actions[0].label === 'Copy MCP entry', 'the fix button says its simpleLabel in Simple');
  ok(fixSpec({ kind: 'settings', label: 'Open Settings › Agents' }, null, null, false).label === 'Open Settings › Agents', 'the settings door says Agents (P5-D3)');
  const old = toFixNotices({ tools: [], toFix: [{ kind: 'x', text: 'An older server line.', detail: 'Its detail.' }] }, false)[0];
  ok(old.title === 'An older server line.', 'an older server with no twin: its own words are said');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§H the GitHub read token on Knowledge folder: in Simple, as the orchestrator approved');
// ═══════════════════════════════════════════════════════════════════════════
{
  const saved = { '/api/config/github-read-token': { ok: true, present: true, last4: '7c2e', kind: 'fine-grained' } };
  const none = { '/api/config/github-read-token': { ok: true, present: false, last4: null, kind: null } };
  const sS = panelOf(await paint('storage', false, null, saved));
  const sP = panelOf(await paint('storage', true, null, saved));
  ok(/A GitHub read-only token is saved\./.test(words(sS)) && /A GitHub read-only token is saved\./.test(words(sP)), 'saved: said in a sentence, in both modes');
  ok(/id="gh-token-edit"[^>]*>Replace token</.test(sS) && /id="gh-token-test"/.test(sS) && /id="gh-token-disconnect"/.test(sS),
    'Simple: Replace token, Test and Disconnect (every token task finishes in Simple)');
  ok(!/ends in/.test(words(sS)) && /ends in …7c2e · fine-grained/.test(words(sP)), 'the token\'s detail line (ends in …, its kind) is Pro\'s', words(sS).slice(0, 300));
  const nS = panelOf(await paint('storage', false, null, none));
  ok(/No GitHub read-only token\./.test(words(nS)) && /id="gh-token-edit"[^>]*>Add token</.test(nS) && !/id="gh-token-test"/.test(nS),
    'not saved: the sentence and Add token (nothing to test yet)');
  const okTest = panelOf(await paint('storage', false, (st) => { st.ghTokenTest = { ok: true, repo: 'owner/repo', ref: 'main', sha: 'abcdef1234' }; }, saved));
  ok(/Token reads this repository/.test(words(okTest)) && !/kit-notice-attention/.test(okTest), 'a passing test: its result in Simple, and no needs-you notice');
  const classic = { '/api/config/github-read-token': { ok: true, present: true, last4: '9f9f', kind: 'classic' } };
  ok(/This is a classic token/.test(words(panelOf(await paint('storage', false, null, classic)))), 'a classic token\'s caution is a warning: said in Simple');
  // The Projects Documents door asks for "storage" today (views/memory.js is
  // nav-v451's; a request to ask for "github-token" is on file): the row is on
  // that tab in BOTH modes, and the named door lands on it.
  for (const pro of [false, true]) {
    answers(saved);
    await setPro(pro);
    const h = await mount({ section: 'storage' });
    ok(/id="stg-gh-token"/.test(h) && /data-gh-token-row/.test(h), (pro ? 'Pro' : 'Simple') + ': Projects\' "Add one in Settings" door (storage) shows the token row');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§I an install outcome (a Pro task) is said as a toast, so it survives Pro off');
// ═══════════════════════════════════════════════════════════════════════════
{
  const apply = (ok) => ({ '/api/mcp/install/apply': ok
    ? { ok: true, results: [{ tool: 'claude-desktop', ok: true, backup: '~/x.bak' }] }
    : (() => jsonErr()) });
  const jsonErr = () => ({ ok: false, status: 409, json: async () => ({ ok: false, code: 'stale', message: 'The file changed since the preview.' }), text: async () => '', headers: { get: () => 'application/json' } });
  for (const good of [true, false]) {
    await paint('mcp', true, (st) => { st.mcpInstall.plan = { token: 'plan-1', action: 'install', items: [{ tool: 'claude-desktop' }] }; st.stgInstallToast = undefined; }, apply(good));
    await T.applyInstall();
    await settle(10);
    const t = T.state.stgInstallToast;
    ok(t && (good ? (t.tone === 'success' && /^Set up for 1 agent$/.test(t.title) && /backup/.test(t.lines[0])) : (t.tone === 'attention' && /Nothing was changed/.test(t.title) && /changed since the preview/.test(t.lines[0]))),
      (good ? 'an Apply that worked' : 'an Apply that was refused') + ': its outcome is said as a toast (not only in Pro\'s install surface)', JSON.stringify(t));
  }
}

world.teardown && world.teardown();
console.log(`\n${fail ? '✗' : '✓'} test-settings-behaviour: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
