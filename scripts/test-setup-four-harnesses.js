#!/usr/bin/env node
/**
 * test-setup-four-harnesses.js — OFFLINE. v4.17.0 package I (owner A11,
 * contract §3.5.1, §4.1, §4.3): four agent harnesses are connected
 * automatically (the Claude app incl. its Code tab / Claude Code, Antigravity,
 * Codex, OpenCode); every other one is ONE "Custom agent harness" path, and
 * Cursor moves to custom.
 *
 *   §1 the plan per harness × OS (the REAL location table) × vendor command
 *      present / absent — the method each one gets, never a write where the
 *      OS is not verified
 *   §2 Cursor and any other harness → custom: the MCP entry is the prompt's
 *      part; skills (into ~/.agents/skills) and the instruction file are a press
 *   §3 /harnesses: automatic + group + bin (chosen by capability) + the
 *      Claude app's extension facts; the automatic first, Cursor listed as
 *      "Cursor (custom)" when found, the synthetic Custom entry last
 *   §4 a v4.16.1 run that wrote Cursor (a fixture runs row) still undoes
 *      under v4.17.0, all-or-nothing
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { shFake } from './test-helpers/fake-vendor-help.js';
import { mkdirSync, writeFileSync, readFileSync, chmodSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const W = makeWorld('four');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const { planSetup, AUTOMATIC_HARNESSES } = await import('../src/brain/setup-install/plan.js');
const I = await import('../src/brain/setup-install/index.js');
const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
const sha = (b) => createHash('sha256').update(b).digest('hex');

const fake = (name, kind) => { const p = path.join(W.BIN, name); writeFileSync(p, shFake(kind, '9.9.9')); chmodSync(p, 0o755); return p; };
const BIN = { claude: fake('claude', 'claude'), codex: fake('codex', 'codex'), agy: fake('agy', 'agy'), opencode: fake('opencode', 'opencode') };
const VENDOR_OF = { 'claude-code': 'claude', codex: 'codex', antigravity: 'agy', opencode: 'opencode' };

section('§1 the plan per harness × OS × vendor command');
{
  eq('the automatic five ids (the Claude app counts twice: chat and Claude Code)', [...AUTOMATIC_HARNESSES].sort(), ['antigravity', 'claude-code', 'claude-desktop', 'codex', 'opencode']);
  const homes = { darwin: W.HOME, linux: W.HOME, win32: 'C:\\Users\\dana' };
  const expect = {
    // [vendor present, vendor absent] → method/reason, per OS (real table; win32 vendor needs an .exe → absent only).
    'claude-code': { darwin: ['vendor-cli', 'refuse'], linux: ['vendor-cli', 'refuse'], win32: [null, 'refuse'] },
    // v4.17.1 (A4): Codex is always the TOML append; its command only checks.
    codex: { darwin: ['toml-append', 'toml-append'], linux: ['toml-append', 'toml-append'], win32: [null, 'toml-append'] },
    // v4.17.1 (A6): Antigravity on Windows is verified (owner report 2026-12-13); no `agy` there → merged directly.
    antigravity: { darwin: ['vendor-cli', 'json-merge'], linux: ['vendor-cli', 'json-merge'], win32: [null, 'json-merge'] },
    // v4.17.1 (A1): OpenCode is written directly, with or without its command.
    opencode: { darwin: ['opencode-merge', 'opencode-merge'], linux: ['opencode-merge', 'opencode-merge'], win32: [null, 'opencode-merge'] },
    'claude-desktop': { darwin: [null, 'json-merge'], linux: [null, 'json-merge'] },
  };
  for (const [h, byOs] of Object.entries(expect)) {
    for (const [os, [withV, without]] of Object.entries(byOs)) {
      const base = { harness: h, role: 'knowledge', parts: ['mcp'], platform: os, home: homes[os], env: {}, launch: LAUNCH, detected: { [h]: true } };
      const v = VENDOR_OF[h];
      if (withV && v) {
        const p = planSetup({ ...base, clis: { byBin: { [v]: BIN[v] } }, capability: { [h]: { chosen: BIN[v], version: '9.9.9', why: 'only-one' } } });
        eq(`${h} · ${os} · its command found and capable → ${withV}`, p.items[0].method, withV);
      }
      const p0 = planSetup({ ...base, clis: { byBin: {} }, capability: v ? { [h]: { chosen: null, version: null, why: 'none' } } : undefined });
      const got = without === 'refuse' || without === 'location_unverified' ? (without === 'refuse' ? p0.items[0].action : p0.items[0].reason) : p0.items[0].method;
      eq(`${h} · ${os} · no capable command → ${without}`, got, without);
    }
  }
  const qa = { harness: 'claude-desktop', role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: W.HOME, env: {}, launch: LAUNCH, detected: { 'claude-desktop': true } };
  const run = planSetup({ ...qa, running: { 'claude-desktop': { checked: true, running: true } } });
  eq('the Claude app RUNNING on macOS → its settings entry waits: refused claude_app_running (Setup never quits it)', [run.items[0].action, run.items[0].reason], ['refuse', 'claude_app_running']);
  ok('…the words say quit the app, not just its window (both layouts)', /not just its window/.test(run.items[0].words.simple) && /claude_app_running/.test(run.items[0].words.pro));
  eq('…once it has quit, the settings entry is written', planSetup({ ...qa, running: { 'claude-desktop': { checked: true, running: false } } }).items[0].action, 'add');
  const lin = planSetup({ harness: 'opencode', role: 'knowledge', parts: ['mcp'], platform: 'linux', home: W.HOME, env: {}, launch: LAUNCH, capability: { opencode: { chosen: null, version: null, why: 'none' } } });
  // v4.17.1 (A1): no command is needed — OpenCode's settings are written directly (R1: the app resolves it).
  eq('OpenCode with no capable command anywhere, not on this computer → no file is created', [lin.items[0].method, lin.items[0].reason], ['opencode-merge', 'not_detected']);
  const lin2 = planSetup({ harness: 'opencode', role: 'knowledge', parts: ['mcp'], platform: 'linux', home: W.HOME, env: {}, launch: LAUNCH, detected: { opencode: true }, capability: { opencode: { chosen: null, version: null, why: 'none' } } });
  eq('…found here, still no capable command → connected by the app all the same (R1)', [lin2.items[0].method, lin2.items[0].action], ['opencode-merge', 'add']);
}

section('§2 Cursor and every other harness are custom');
{
  for (const os of ['darwin', 'win32', 'linux']) {
    const p = planSetup({ harness: 'cursor', role: 'knowledge', parts: ['mcp'], platform: os, home: W.HOME, env: {}, launch: LAUNCH, detected: { cursor: true } });
    eq(`Cursor · ${os}: the MCP entry is the prompt's (no_writer), never a file write`, [p.items[0].method, p.items[0].action, p.items[0].reason, p.items[0].custom], ['manual', 'refuse', 'no_writer', true]);
  }
  const SRC = path.join(W.TMP, 'skills-src');
  mkdirSync(path.join(SRC, 'my-curator'), { recursive: true });
  writeFileSync(path.join(SRC, 'my-curator', 'SKILL.md'), '---\nname: my-curator\n---\nx\n');
  const cu = planSetup({ harness: 'custom', role: 'knowledge', parts: ['mcp', 'skills'], platform: 'darwin', home: W.HOME, env: {}, launch: LAUNCH, skillsSource: SRC });
  const sk = cu.items.find((i) => i.part === 'skills');
  eq('custom: skills by press into ~/.agents/skills', [sk.action, sk.display], ['add', '~/.agents/skills/my-curator']);
  const res = await I.applySetup({ harness: 'custom', role: 'knowledge', parts: ['mcp', 'skills'], platform: 'darwin', home: W.HOME, env: {}, launch: LAUNCH, skillsSource: SRC }, {}, { expectBasis: cu.basis });
  eq('…and written (the MCP part refused, the skill this source has created; the other has no source here)', res.results.map((r) => [r.part, r.outcome, r.reason || '']), [['mcp', 'refused', 'no_writer'], ['skills', 'created', ''], ['skills', 'refused', 'skills_source_missing']]);
  ok('custom: no settings file of any harness was touched', !existsSync(path.join(W.HOME, '.cursor')));
}

section('§3 /harnesses');
{
  // The route reads the INSTALL platform (process.platform on a CI runner); these checks are macOS's.
  const MI = await import('../src/brain/mcp-install.js');
  MI.__setPlatformOverride('darwin');
  const R = await import('../src/routes/setup-connect.js');
  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/setup/connect', R.default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/setup/connect`;
  try {
    R.__setSetupDeps({
      launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
      clis: { checked: true, byBin: { opencode: BIN.opencode, codex: BIN.codex } },
      detected: { opencode: true, codex: true, cursor: true }, running: {}, env: {}, presence: { here: [] }, usage: { used: {}, started: {} },
    });
    const r = await (await fetch(`${base}/harnesses`)).json();
    const by = (id) => r.harnesses.find((h) => h.id === id);
    eq('the five automatic ids are automatic on macOS', ['claude-desktop', 'claude-code', 'antigravity', 'codex', 'opencode'].map((id) => [by(id).automatic, by(id).group]), Array(5).fill([true, 'automatic']));
    eq('Cursor: custom, said so in its label', [by('cursor').automatic, by('cursor').group, by('cursor').label], [false, 'custom', 'Cursor (custom)']);
    const last = r.harnesses[r.harnesses.length - 1];
    eq('the list ends with the one Custom agent harness entry', [last.id, last.group, last.label], ['custom', 'custom', 'Custom agent harness']);
    const firstCustom = r.harnesses.findIndex((h) => h.group === 'custom');
    ok('every automatic one comes before every custom one', r.harnesses.slice(0, firstCustom).every((h) => h.group === 'automatic') && r.harnesses.slice(firstCustom).every((h) => h.group === 'custom'));
    eq('bin: chosen by capability (codex: the one found, capable)', [by('codex').bin.chosen, by('codex').bin.why], [BIN.codex, 'only-one']);
    eq('bin: nothing found → why none', [by('antigravity').bin.chosen, by('antigravity').bin.why], [null, 'none']);
    const ext = by('claude-desktop').extension;
    eq('the Claude app: extension facts (switch off on every OS until the owner\'s tests pass)', [ext.supported, ext.active], [false, 'none']);
    ok('no other harness carries extension facts', r.harnesses.filter((h) => h.extension).length === 1);
  } finally { R.__setSetupDeps(null); server.close(); MI.__setPlatformOverride(null); }
  const { isAutomatic } = await import('../src/routes/setup-connect.js');
  eq('the Claude app is not automatic on Linux (no official app)', [isAutomatic('claude-desktop', 'linux'), isAutomatic('claude-code', 'linux'), isAutomatic('cursor', 'darwin')], [false, true, false]);
}

section('§4 a v4.16.1 run that wrote Cursor still undoes');
{
  const FX = JSON.parse(readFileSync(new URL('./fixtures/setup-install/runs-v4161.json', import.meta.url), 'utf8'));
  const { getSetupRunsPath, getSetupBackupsDir } = await import('../src/brain/paths.js');
  const REPO = path.join(W.TMP, 'repo416');
  const at = new Date(Date.now() - 2 * 86400000).toISOString();
  const fill = (s) => s.split('<HOME>').join(W.HOME).split('<BACKUPS>').join(getSetupBackupsDir()).split('<REPO>').join(REPO).split('<AT>').join(at);
  const row = JSON.parse(fill(JSON.stringify(FX.row)));
  const cur = path.join(W.HOME, '.cursor', 'mcp.json');
  mkdirSync(path.dirname(cur), { recursive: true });
  writeFileSync(cur, FX.files.after);
  mkdirSync(REPO, { recursive: true });
  writeFileSync(path.join(REPO, 'AGENTS.md'), FX.files.agents);
  mkdirSync(path.dirname(row.items[0].backup), { recursive: true, mode: 0o700 });
  writeFileSync(row.items[0].backup, FX.files.before, { mode: 0o600 });
  eq('the fixture\'s bytes are the ones its row names', [sha(FX.files.before), sha(FX.files.after), sha(FX.files.agents)], [row.items[0].shaBefore, row.items[0].shaAfter, row.items[1].shaAfter]);
  mkdirSync(path.dirname(getSetupRunsPath()), { recursive: true });
  writeFileSync(getSetupRunsPath(), `${JSON.stringify(row)}\n`);
  const ctx = { platform: 'darwin', home: W.HOME, env: {} };
  const u = I.planUndo(row.runId, ctx);
  eq('planUndo of the v4.16.1 row: both items, all-or-nothing', [u.ok, u.items.map((x) => [x.id, x.action])], [true, [['instructions:AGENTS.md', 'remove'], ['mcp:cursor', 'restore']]]);
  const x = await I.executeUndo(row.runId, ctx, { expectBasis: u.basis });
  eq('executeUndo: complete', [x.ok, x.complete], [true, true]);
  eq('Cursor\'s file is back byte for byte; AGENTS.md (created by the run) is gone', [readFileSync(cur, 'utf8'), existsSync(path.join(REPO, 'AGENTS.md'))], [FX.files.before, false]);
  eq('listed as undone', I.listRuns().find((r) => r.runId === row.runId).undone, true);
}

section('§5 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-setup-four-harnesses');
