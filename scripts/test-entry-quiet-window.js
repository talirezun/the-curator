#!/usr/bin/env node
/**
 * test-entry-quiet-window.js — OFFLINE. v4.17.1, owner decision A32
 * (2026-12-14): an agent harness whose my-curator entry is NOT found stays
 * quiet ("Connected · entry not found", never counted) ONLY while it still
 * calls The Curator from this computer — its last usage-log line within
 * 3 days (src/brain/in-use.js ENTRY_QUIET_MS, decided by stillCallsHere).
 * After that it is a Setup need: "<Agent> lost its connection" with
 * Reconnect, which opens that harness's Connect flow (R1). Replaces the
 * 14-day rule for this state only.
 *
 *   §1 the pure rule: the window, the boundary at exactly 3 days, the last
 *      call over every client label of the harness.
 *   §2 Setup's overview over the live route (seamed usage stamps and machine
 *      rows): entry missing + a call 1 day ago → quiet, not counted, no
 *      button; last call 4 days ago → a need with Reconnect into Connect;
 *      exactly 3 days → quiet; the entry present → unaffected.
 *   §3 the SAME answer everywhere: Setup's left list and count, Home's rows
 *      (Fix in Setup → Setup › Connect › that harness), the card's title and
 *      verb; a harness Setup cannot connect by itself is never that need.
 *   §4 the project page reads the same decision (attachInUse → use.callsHere
 *      → connectionProvenHere) from the same stamps.
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}

const TMP = mkdtempSync(path.join(os.tmpdir(), 'entry-quiet-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_LOG_DIR = path.join(TMP, 'ud', 'logs');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
// One domain with a page, so nothing but the agent can be left on this computer.
mkdirSync(path.join(DOM, 'notes', 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOM, 'notes', 'CLAUDE.md'), '# notes\n');
writeFileSync(path.join(DOM, 'notes', 'wiki', 'index.md'), '# Index\n');
writeFileSync(path.join(DOM, 'notes', 'wiki', 'entities', 'page.md'), '# Page\n');

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const IU = await import('../src/brain/in-use.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const SETUP = await import('../src/routes/setup.js');
const L = await import('../src/public/next/views/setup/left.js');
const HM = await import('../src/public/next/views/home/model.js');
const STEP = await import('../src/public/next/views/setup-step.js');
const express = (await import('express')).default;

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const section = (t) => console.log('\n' + t);

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-14T12:00:00.000Z');
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();

// ─────────────────────────────────────────────────────────────────────────
section('§1 the pure rule');
ok(IU.ENTRY_QUIET_MS === 3 * DAY, 'the window is 3 days (ONE exported constant, server-side)', IU.ENTRY_QUIET_MS);
ok(IU.stillCallsHere(NOW - 1 * DAY, NOW) === true, 'a call 1 day ago: still calls');
ok(IU.stillCallsHere(NOW - 3 * DAY, NOW) === true, 'a call exactly 3 days ago: still calls (the boundary is in)');
ok(IU.stillCallsHere(NOW - 3 * DAY - 1, NOW) === false, '3 days and 1 ms: no longer');
ok(IU.stillCallsHere(NOW - 4 * DAY, NOW) === false, 'a call 4 days ago: no longer');
ok(IU.stillCallsHere(null, NOW) === false && IU.stillCallsHere(NaN, NOW) === false, 'never called: never "still calls"');
// Dumb cross-check: the window is not the 14-day "used here" window.
ok(IU.stillCallsHere(NOW - 10 * DAY, NOW) === false && NOW - 10 * DAY >= NOW - IU.USED_WINDOW_MS, 'a call 10 days ago is still "used here" (14 days) but no longer quiet for a missing entry');
{
  const st = { used: { codex: iso(4 * DAY) }, started: { codex: iso(1 * DAY) } };
  ok(IU.lastCallMsOf(st, 'codex') === NOW - 1 * DAY, 'the last line wins (a session start after the last call)');
  ok(IU.lastCallMsOf({ used: { copilot: iso(2 * DAY) }, started: {} }, 'copilot-cli') === NOW - 2 * DAY, 'a client label that maps to the harness counts (copilot → copilot-cli)');
  ok(IU.lastCallMsOf({ used: {}, started: {} }, 'codex') === null && IU.lastCallMsOf(null, 'codex') === null, 'no line: null');
}

// ─────────────────────────────────────────────────────────────────────────
// The live overview route, seamed: Codex has its own settings file here and
// NO my-curator entry in it; its last call varies.
const codexRow = (bridgeState) => ({
  id: 'codex', label: 'Codex', bridge: { state: bridgeState }, files: [{ file: path.join(TMP, 'home', '.codex', 'config.toml'), present: true, via: 'own', named: bridgeState === 'ok' }],
  skills: { installed: [{ name: 'my-curator' }] },
});
function seam(o = {}) {
  R.__setSetupDeps({
    usage: { used: {}, started: {} }, sessions: [], now: NOW, machineRows: [codexRow('none')], envKey: true, platform: 'darwin',
    computer: { name: 'Mac mini', named: true, platform: 'darwin' },
    backup: { configured: false }, projectUse: {}, needs: { ok: true, computing: false, projects: [] }, snoozes: [], sharedBrains: [],
    ...o,
  });
}
seam();
const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
async function overview() {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/overview`);
  return res.json();
}
const codexItem = (ov) => (ov.sections.find((s) => s.id === 'connect').items || []).find((i) => i.id === 'harness:codex') || null;
async function at(msAgo, rowState = 'none') {
  seam({ usage: { used: msAgo === null ? {} : { codex: iso(msAgo) }, started: {} }, machineRows: [codexRow(rowState)] });
  const ov = await overview();
  const it = codexItem(ov);
  const left = L.leftModel(ov, {});
  return { ov, it, left, line: left.agents.find((l) => l.key === 'harness:codex') || null, need: left.items.find((i) => i.key === 'harness:codex') || null };
}

try {
  section('§2 Setup\'s overview decides (the live route)');
  const q = await at(1 * DAY);
  ok(q.it && q.it.entry === 'not-found' && q.it.lost !== true && q.it.state !== 'needs-you', 'entry missing + a call 1 day ago → "entry not found", not a need', q.it);
  ok(q.it && q.it.act === null && q.it.summary.simple === 'Connected · entry not found', '…no button (no second Connect) and its own words', q.it && { act: q.it.act, summary: q.it.summary });

  const lost = await at(4 * DAY);
  ok(lost.it && lost.it.lost === true && lost.it.state === 'needs-you' && lost.it.entry !== 'not-found', 'entry missing + last call 4 days ago → lost its connection, a need', lost.it);
  ok(lost.it && lost.it.summary.simple === 'Codex lost its connection', '…said "<Agent> lost its connection"', lost.it && lost.it.summary);
  ok(lost.it && lost.it.act && lost.it.act.words.simple === 'Reconnect' && lost.it.act.target.section === 'connect' && lost.it.act.target.item === 'harness:codex' && lost.it.act.target.flow === 'harness' && lost.it.act.target.args.harness === 'codex',
    '…its button is Reconnect and opens Setup › Connect › Codex\'s Connect flow (R1)', lost.it && lost.it.act);

  const edge = await at(3 * DAY);
  ok(edge.it && edge.it.entry === 'not-found' && edge.it.lost !== true, 'last call exactly 3 days ago → still quiet (the boundary)', edge.it);
  const past = await at(3 * DAY + 60_000);
  ok(past.it && past.it.lost === true, 'a minute past 3 days → lost', past.it);

  const present = await at(4 * DAY, 'ok');
  ok(present.it && present.it.lost !== true && present.it.entry !== 'not-found' && present.it.state !== 'needs-you', 'the entry present (a call 4 days ago) → unaffected: never lost, never "entry not found"', present.it);
  ok(present.line && present.line.word !== 'Needs you' && !present.left.items.some((i) => i.key === 'harness:codex' && i.lost), '…and Setup\'s list has no lost-connection need for it', present.line);

  const never = await at(null);
  ok(never.it && never.it.lost !== true && never.it.entry !== 'not-found' && never.it.state === 'off', 'never called here (its own file, no entry) → "not connected" as before, never "lost"', never.it);

  section('§3 one answer: Setup\'s list, its count, Home, the card');
  ok(q.line && q.line.word === 'Connected' && q.line.sub === 'entry not found' && q.line.counted === false && !q.need && q.left.count === 0, 'quiet: Setup\'s line says "Connected · entry not found", not counted, count 0', { line: q.line, count: q.left.count });
  ok(lost.need && lost.need.level === 'amber' && lost.need.word === 'Needs you' && lost.need.verb === 'Reconnect' && lost.need.group === 'connect' && lost.need.flow === 'harness' && lost.left.count === 1,
    'lost: ONE amber "Needs you" item, verb Reconnect, the Connect group and flow, counted (1 left)', { need: lost.need, count: lost.left.count });
  ok(lost.line && lost.line.counted === true && lost.line.sub === 'Lost its connection', '…its line says "Lost its connection"', lost.line);
  const card = L.nextCard(lost.left);
  ok(card && card.title === 'Codex lost its connection' && card.verb === 'Reconnect', 'the card: "Codex lost its connection" · Reconnect', card && { title: card.title, verb: card.verb });
  ok(lost.need && lost.need.target && lost.need.target.section === 'connect' && lost.need.target.item === 'harness:codex' && lost.need.target.flow === 'harness' && lost.need.target.args.harness === 'codex', 'the item\'s own target is that harness\'s Connect flow', lost.need);
  const homeLost = HM.homeLevels([], lost.left);
  const row = homeLost.amber.find((r) => r.key === 'left:harness:codex');
  ok(row && row.fix && row.fix.kind === 'door' && row.fix.door.section === 'connect' && row.fix.door.item === 'harness:codex' && homeLost.badge === 1 && homeLost.setupRows === lost.left.count,
    'Home: one amber row whose Fix in Setup opens Setup › Connect › Codex; badge and Setup rows agree with Setup\'s count', { row, badge: homeLost.badge, setupRows: homeLost.setupRows });
  const homeQuiet = HM.homeLevels([], q.left);
  ok(homeQuiet.badge === 0 && !homeQuiet.amber.concat(homeQuiet.grey, homeQuiet.red).some((r) => /codex/.test(r.key)), 'Home, quiet: no row, no badge');
  {
    // A harness Setup cannot connect by itself (Cursor: the custom group) is never a need it could not resolve.
    seam({ usage: { used: { cursor: iso(5 * DAY) }, started: {} }, machineRows: [{ ...codexRow('none'), id: 'cursor', label: 'Cursor' }] });
    const ov = await overview();
    const it = (ov.sections.find((s) => s.id === 'connect').items || []).find((i) => i.id === 'harness:cursor');
    const m = L.leftModel(ov, {});
    ok(it && it.lost !== true && it.manual === true && !m.items.some((i) => i.key === 'harness:cursor'), 'a harness Setup cannot connect by itself (Cursor) is never a lost-connection need (R1)', { it, items: m.items });
  }

  section('§4 the project page reads the same decision');
  for (const [ago, want, what] of [[1 * DAY, true, '1 day'], [3 * DAY, true, 'exactly 3 days'], [4 * DAY, false, '4 days']]) {
    const result = { tools: [{ id: 'codex' }], toFix: [] };
    await SETUP.attachInUse({ project: 'p', pairs: [], machineIds: [], result, facts: { sessions: [], open: [], connected: [], stamps: { used: { codex: iso(ago) }, started: {} } }, now: NOW });
    const t = result.tools[0];
    ok(t.use && t.use.callsHere === want && STEP.connectionProvenHere(t) === want, `last call ${what} ago → the project page ${want ? 'says "Connected · entry not found"' : 'no longer proves the connection'}`, t.use);
  }
  ok(STEP.connectionProvenHere({ use: { inUse: true, why: 'used', inUseNow: false, lastUsedAt: iso(10 * DAY) } }) === false, 'the old 14-day "used" reading alone no longer proves it (only the server\'s callsHere)');
} finally {
  server.close();
  R.__setSetupDeps({});
  try { rmSync(TMP, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
