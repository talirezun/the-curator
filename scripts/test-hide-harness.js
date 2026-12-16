#!/usr/bin/env node
/**
 * test-hide-harness.js — OFFLINE (v4.20.0, owner finding F35).
 *
 * "I don't use this one": an agent harness that is only FOUND on this computer
 * can be hidden here, and comes back by itself when it is connected, open, used
 * or given a task. The real overview route over invented facts.
 *
 *   §1 the rule (in-use.js mayHide), the owner's own case included: the Claude
 *      app's Code tab calls itself `claude-code`
 *   §2 the press: refused while it would hide something; kept on this computer only
 *   §3 hidden: no line, no item, no count, no word; Setup's model names it for the way back
 *   §4 the project page: no row and no need; for another computer's saves a row with its own word
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';

{
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s);}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const TMP = mkdtempSync(path.join(os.tmpdir(), 'hide-harness-'));
const UD = path.join(TMP, 'ud');
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_INSTALL_HOME: path.join(TMP, 'home'), CURATOR_TEST_SETUP_HOME: path.join(TMP, 'home'), CURATOR_TEST_LOG_DIR: path.join(UD, 'logs'), CURATOR_NO_OPEN: '1' });
for (const d of [UD, path.join(TMP, 'home'), path.join(TMP, 'domains')]) mkdirSync(d, { recursive: true });

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(path.join(TMP, 'domains'));
const IU = await import('../src/brain/in-use.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const SETUP = await import('../src/routes/setup.js');
const L = await import('../src/public/next/views/setup/left.js');
const AH = await import('../src/public/next/views/projects/agents-here.js');
const PM = await import('../src/public/next/views/projects/model.js');
const express = (await import('express')).default;

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')); } };
const section = (t) => console.log('\n' + t);
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-14T12:00:00.000Z');
const ses = (client, app, ago) => ({ client, app, calls: 1, firstAt: NOW - ago, lastAt: NOW - ago, saveAts: [], projects: [], touches: [], proofs: [] });

section('§1 the rule');
{
  const may = (o) => IU.mayHide('claude-code', { now: NOW, ...o });
  ok(may({}) === null, 'only found here: yes');
  ok(may({ hasEntry: true }) === 'connected' && may({ openNow: true }) === 'open' && may({ assigned: true }) === 'assigned', 'connected, open, a task: no');
  ok(may({ sessions: [ses('claude-code', 'terminal', 2 * DAY)] }) === 'used' && may({ sessions: [ses('claude-code', 'terminal', 15 * DAY)] }) === null, 'used from a terminal in the last 14 days: no; 15 days ago: yes');
  ok(may({ sessions: [ses('claude-code', 'claude-desktop', 1000)] }) === null, '★ the Claude app’s Code tab also calls itself claude-code: that is not a use of the terminal');
  const save = { harnessId: 'claude-code', at: NOW - DAY };
  ok(may({ saves: [save], sessions: [ses('claude-code', 'claude-desktop', DAY)], connected: ['claude-desktop'] }) === null, '★ and its saves are the Claude app’s');
  ok(may({ saves: [save], connected: ['claude-code'] }) === 'used', 'a save of its own: no');
}

const row = (id, label, state = 'none') => ({ id, label, bridge: { state }, files: [{ file: path.join(TMP, 'home', '.' + id), present: true, via: 'own', named: state === 'ok' }], skills: { installed: [{ name: 'my-curator' }] } });
const seam = (o = {}) => R.__setSetupDeps({
  usage: { used: {}, started: {} }, sessions: [], now: NOW, machineRows: [row('codex', 'Codex'), row('opencode', 'OpenCode')], envKey: true, platform: 'darwin',
  computer: { name: 'Mac mini', named: true, platform: 'darwin' }, backup: { configured: false }, projectUse: {}, projects: { projects: [] },
  needs: { ok: true, computing: false, projects: [] }, snoozes: [], sharedBrains: [], ...o });
seam();
const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/api/setup/connect`;
const overview = async () => (await fetch(base + '/overview')).json();
const hide = async (harness, hidden, body) => { const r = await fetch(base + '/hide', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(base).origin }, body: JSON.stringify(body || { harness, hidden }) }); return { status: r.status, ...(await r.json()) }; };

try {
  section('§2 the press');
  ok((await overview()).sections.find((s) => s.id === 'connect').items.every((i) => i.canHide === true), 'both may be hidden, and the server says so (canHide)');
  seam({ machineRows: [row('codex', 'Codex', 'ok'), row('opencode', 'OpenCode')] });
  const no = await hide('codex', true);
  ok(no.status === 409 && no.reason === 'hide_connected' && /Remove it/.test(no.words.simple), 'a connected one is refused, in words', no);
  seam({ open: ['codex'] });
  ok((await hide('codex', true)).reason === 'hide_open', 'one that is open now too');
  seam();
  ok((await hide(null, null, { harness: 'codex', hidden: true, more: 1 })).status === 400 && (await hide('no-such-harness', true)).status === 400, 'a stray field or an unknown name changes nothing');
  ok((await hide('codex', true)).ok === true && cfg.getHiddenHarnesses().join() === 'codex', 'hidden');
  ok(JSON.parse(readFileSync(path.join(UD, '.curator-config.json'), 'utf8')).hiddenHarnesses.join() === 'codex', 'kept in this computer’s settings file, never in the knowledge folder');

  section('§3 hidden');
  const ov = await overview();
  const left = L.leftModel(ov, {});
  ok(!/codex/i.test(JSON.stringify(ov.sections.map((s) => ({ ...s, hidden: null })))), '★ the answer of Setup names it nowhere else', JSON.stringify(ov.sections.find((s) => s.id === 'connect').items));
  ok(!left.agents.some((a) => a.harness === 'codex') && !left.items.some((a) => a.harness === 'codex') && left.agents.some((a) => a.harness === 'opencode' && a.canHide === true), 'no line and no item; the other one stays, and may be hidden');
  ok(JSON.stringify(left.hiddenAgents) === '[{"harness":"codex","title":"Codex"}]', '★ Setup’s model names it for the way back', left.hiddenAgents);
  ok(!/Codex/.test(JSON.stringify(AH.agentsHereModel(left))), 'the Agent harnesses page follows');
  seam({ sessions: [ses('codex', null, DAY)], usage: { used: { codex: new Date(NOW - DAY).toISOString() }, started: {} } });
  ok(L.leftModel(await overview(), {}).agents.some((a) => a.harness === 'codex'), '★ used again: shown again, with nothing pressed');
  seam({ machineRows: [row('codex', 'Codex', 'ok'), row('opencode', 'OpenCode')] });
  ok(L.leftModel(await overview(), {}).agents.some((a) => a.harness === 'codex'), 'connected: shown again');
  seam();
  ok((await hide('codex', false)).ok === true && cfg.getHiddenHarnesses().length === 0 && L.leftModel(await overview(), {}).agents.some((a) => a.harness === 'codex'), 'the way back brings it back');

  section('§4 the project page');
  const result = () => ({ tools: [{ id: 'codex', label: 'Codex', bridge: { state: 'none' }, use: {} }, { id: 'opencode', label: 'OpenCode', bridge: { state: 'none' }, use: {}, saved: { at: new Date(NOW).toISOString(), thisMachine: false } }], toFix: [{ tool: 'codex', kind: 'bridge' }, { tool: 'opencode', kind: 'bridge' }, { kind: 'marker-missing' }] });
  const facts = { sessions: [], connected: [] };
  const r = await SETUP.dropHidden({ domain: 'd', project: 'p', result: result(), facts, hidden: ['codex', 'opencode'], now: NOW });
  ok(r.tools.map((t) => t.id).join() === 'opencode' && r.toFix.map((f) => f.kind).join() === 'marker-missing', 'no row, no need; another computer’s row stays', r);
  ok(PM.harnessState(r.tools[0], { domain: 'd', project: 'p', tools: r.tools, toFix: r.toFix }).word === 'Hidden on this computer', '★ … and says Hidden on this computer, never “Not connected”', PM.harnessState(r.tools[0], { tools: r.tools, toFix: r.toFix }));
  const kept = await SETUP.dropHidden({ domain: 'd', project: 'p', result: result(), facts: { sessions: [ses('codex', null, DAY)], connected: [] }, hidden: ['codex'], now: NOW });
  ok(kept.tools.length === 2 && kept.toFix.length === 3, 'used again: the page shows it too');
} finally {
  server.close(); cfg.__setDomainsDirOverride(null); R.__setSetupDeps(null);
  rmSync(TMP, { recursive: true, force: true });
}
console.log(`\ntest-hide-harness: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
