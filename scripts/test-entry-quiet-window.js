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
const PM = await import('../src/public/next/views/projects/model.js');
const DOORS = await import('../src/public/next/views/projects/doors.js');
const SC = await import('../src/brain/setup-check.js');
const { TEMPLATE } = await import('../src/public/next/shared/agent-instructions.js');
const express = (await import('express')).default;

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const section = (t) => console.log('\n' + t);

const DAY = 24 * 60 * 60 * 1000;
const MIN5 = 5 * 60 * 1000;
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
  ok(q.line && q.line.word === 'Connected · entry not found' && q.line.markKind === 'unknown' && q.line.counted === false && !q.need && q.left.count === 0, 'quiet: Setup\'s line says "Connected · entry not found", not counted, count 0', { line: q.line, count: q.left.count });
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

  section('§5 the project page and Setup give ONE answer at 1, 3 and 4 days');
  {
    // The project page's world: Antigravity on this project, its entry NOT found here.
    const world = (use) => ({ ok: true, domain: 'software', project: 'harbor-api', checkedAt: iso(30_000),
      repo: { path: '/u/code/harbor-api', display: '~/code/harbor-api', exists: true },
      // v4.18.0 (P5): a harness ON this project (it saved it, here) — a never-saved one is "Not on this project" there.
      tools: [{ id: 'antigravity', label: 'Antigravity', status: 'steps', use,
        saved: { state: 'ok', at: iso(20 * DAY), scope: 'antigravity', machine: 'here', thisMachine: true },
        parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'ok', word: '2 of 2 current' }, block: { state: 'ok', word: 'current · at the top' }, hooks: { state: 'none', word: 'not wired, optional' } },
        reads: ['AGENTS.md'], block: { files: [{ name: 'AGENTS.md', present: true, hasBlock: true, current: true, atTop: true }] } }],
      physical: [], computers: [], toFix: [], addable: [] });
    const agRow = { id: 'antigravity', label: 'Antigravity', bridge: { state: 'none' }, files: [{ file: path.join(TMP, 'home', '.gemini', 'x.json'), present: true, via: 'own' }], skills: { installed: [{ name: 'my-curator' }] } };
    const DOOR = DOORS.harnessConnectTarget('antigravity');
    for (const [ago, what] of [[1 * DAY, '1 day'], [3 * DAY, 'exactly 3 days'], [4 * DAY, '4 days']]) {
      const stamps = { used: { antigravity: iso(ago) }, started: {} };
      // Setup (the live overview route) …
      seam({ usage: stamps, machineRows: [agRow] });
      const ov = await overview();
      const left = L.leftModel(ov, {});
      const line = left.agents.find((l) => l.key === 'harness:antigravity');
      const need = left.items.find((i) => i.key === 'harness:antigravity') || null;
      // … and the project page, from the server's own attachInUse over the SAME stamps.
      const result = { tools: [{ id: 'antigravity' }], toFix: [] };
      await SETUP.attachInUse({ project: 'harbor-api', pairs: [], machineIds: [], result, facts: { sessions: [], open: [], connected: [], stamps, ownFile: ['antigravity'] }, now: NOW });
      const d = world(result.tools[0].use);
      const t = d.tools[0];
      const st = PM.harnessState(t, d, { machineWord: 'computer' });
      const pick = PM.harnessPicks(d, { machineWord: 'computer' })[0];
      const lr = PM.harnessListRows(d, { machineWord: 'computer' })[0];
      const card = PM.agentChecklist(t, d, { machineWord: 'computer', simple: true });
      const ci = card.items.find((x) => x.key === 'connect');
      const all = JSON.stringify({ st, pick, lr, ci, reason: card.reason });
      if (ago <= 3 * DAY) {
        ok(line && line.word === 'Connected · entry not found' && !need && st.word === line.word && st.kind === line.markKind,
          `${what}: Setup and the project page both say "Connected · entry not found", neither counts it`, { line, need, st });
      } else {
        ok(need && need.verb === 'Reconnect' && line.sub === 'Lost its connection' && st.kind === 'needs-you' && st.word === 'Lost its connection' && st.lost === true,
          `${what}: Setup's need and the project page both say "Lost its connection"`, { line, need, st });
        ok(!/Not connected here|Not connected to The Curator/.test(all), `${what}: the project page never says "Not connected here"`, all.slice(0, 600));
        ok(ci && ci.action && ci.action.door === true && JSON.stringify(JSON.parse(ci.action.attrs['data-setup-door'])) === JSON.stringify(DOOR)
          && JSON.stringify(need.target) === JSON.stringify(DOOR) && /lost its connection/.test(ci.reason),
          `${what}: the project page's door is Setup's own — Setup › Connect › Antigravity's Connect flow`, { ci, target: need && need.target });
        ok(DOORS.validTarget(DOOR), '…a well-formed Setup target');
      }
    }
  }

  section('§5b calls with no name of their own (Antigravity reports "other"): ONE proof, in Setup and on the project page (v4.19.0, F17 and owner T1)');
  {
    const stamps = { used: { other: iso(MIN5) }, started: {} };
    const ses = (ago) => ({ sid: '5e5520000002', client: 'other', app: 'antigravity', firstAt: NOW - ago, lastAt: NOW - ago, projects: ['harbor-api'], saveAts: [], calls: 1 });
    const agRow = { id: 'antigravity', label: 'Antigravity', bridge: { state: 'none' }, files: [], skills: { installed: [] } };
    const page = async (facts, pairs = []) => {
      const result = { tools: [{ id: 'antigravity' }], toFix: [] };
      await SETUP.attachInUse({ project: 'harbor-api', pairs, machineIds: ['mac-a-111111'], result, facts: { open: [], connected: [], stamps, ownFile: [], ...facts }, now: NOW });
      return result.tools[0].use;
    };
    for (const [ago, want] of [[MIN5, true], [4 * DAY, false]]) {
      seam({ usage: stamps, sessions: [ses(ago)], machineRows: [agRow] });
      const it = ((await overview()).sections.find((s) => s.id === 'connect').items || []).find((i) => i.id === 'harness:antigravity');
      const u = await page({ sessions: [ses(ago)] });
      ok((!!it && it.entry === 'not-found') === want && u.callsHere === want && u.lost === false, `★ its session ${want ? '5 minutes' : '4 days'} ago: ${want ? 'both say "Connected · entry not found"' : 'neither says it, and neither makes a new need'}`, { it, u });
    }
    const pair = (ago) => [{ scope: 'antigravity', machine: 'mac-a-111111', harness: 'Antigravity', writtenAt: iso(ago), saveTimes: [NOW - ago], saveHarnesses: ['antigravity'] }];
    ok((await page({ sessions: [] }, pair(MIN5))).callsHere === true, '★ a save from here 5 minutes ago proves it, whatever its calls were named');
    ok((await page({ sessions: [] }, pair(4 * DAY))).callsHere === false, 'a save 4 days ago does not (A32)');
    ok((await page({ sessions: [] }, [{ ...pair(MIN5)[0], machine: 'mac-b-222222' }])).callsHere === false, 'another computer’s save never does');
    // Cursor: its connection is open (its bridge runs), it has not called for 4 days. Open on one screen is connected on all.
    const bridge = [{ harnessId: 'antigravity', startedAt: iso(4 * DAY) }];
    const connectRow = async () => ((await overview()).sections.find((s) => s.id === 'connect').items || []).find((i) => i.id === 'harness:antigravity');
    seam({ usage: stamps, sessions: [ses(4 * DAY)], machineRows: [agRow], open: ['antigravity'] });
    const openRow = await connectRow(); const openUse = await page({ sessions: [ses(4 * DAY)], open: bridge });
    ok(openUse.openNow === true && openUse.callsHere === true && STEP.connectionProvenHere({ use: openUse }) && openUse.lost === false && !!openRow && openRow.entry === 'not-found' && openRow.state === 'waiting', '★ open now proves the connection, however long ago the last call: the page and Setup say "Connected · entry not found", never "Not connected here"', { openRow, openUse });
    ok(/open now/.test(openRow.summary.pro) && !/last called/.test(openRow.summary.pro), 'Setup (Pro) says why: its connection is open now', openRow.summary);
    seam({ usage: stamps, sessions: [ses(4 * DAY)], machineRows: [agRow], open: [] });
    ok(!((await connectRow()) || {}).entry && (await page({ sessions: [ses(4 * DAY)], open: [{ harnessId: 'cursor', startedAt: iso(MIN5) }] })).callsHere === false, 'closed, or another harness’s connection: proves nothing');
  }

  section('§6 a save proves the bridge only while it still calls (setup-check)');
  {
    const SAVED = 5 * DAY;
    const pairs = [{ scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso(SAVED) }];
    // A real machine reading of an empty home: Claude Code has NO entry here.
    const emptyHome = path.join(TMP, 'emptyhome');
    mkdirSync(emptyHome, { recursive: true });
    const rows = SC.collectMachineSetup({ home: emptyHome, repo: '', skillsDir: null, domainsDir: DOM });
    ok(rows.find((r) => r.id === 'claude-code').bridge.state === 'none', 'fixture: Claude Code has no entry in this home');
    const at = (stamps) => SC.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] }, machineRows: rows,
      repo: null, template: TEMPLATE, usedHere: ['claude-code'], callStamps: stamps, now: NOW }).tools.find((x) => x.id === 'claude-code');
    const old = at({ used: { 'claude-code': iso(SAVED) }, started: {} });
    ok(old && old.bridge.state !== 'ok' && old.bridge.word !== 'working', 'an old save (5 days) with no call since does NOT read "working"', old && old.bridge);
    const none = at(undefined);
    ok(none && none.bridge.state !== 'ok', '…nor with no usage log at all', none && none.bridge);
    // v4.21.0 gate fix, case (b): no entry in EITHER file. Nothing says the Code tab made them (a project's own
    // entry or --mcp-config reaches either place), so the rule every harness has stands: the save proves it.
    const fresh = at({ used: { 'claude-code': iso(1 * DAY) }, started: {} });
    ok(fresh && fresh.bridge.state === 'ok' && fresh.bridge.word === 'working', 'case (b): no entry in either file, a claude-code save and a call 1 day ago: "working" (evidence first, as for Codex)', fresh && fresh.bridge);
    // v4.21.0 (WP8 W4), case (a), the owner's: ONLY the Claude app's file names my-curator (a real reading).
    // The same save and call are the Code tab's: the terminal never reads "working" from them.
    const appHome = path.join(TMP, 'apphome');
    const appDir = path.join(appHome, 'Library', 'Application Support', 'Claude');
    mkdirSync(appDir, { recursive: true });
    writeFileSync(path.join(appDir, 'claude_desktop_config.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: process.execPath, args: [path.join(process.cwd(), 'mcp', 'server.js')] } } }));
    const appRows = SC.collectMachineSetup({ home: appHome, repo: '', skillsDir: null, domainsDir: DOM, platform: 'darwin' });
    ok(appRows.find((r) => r.id === 'claude-code').bridge.appOnly === true && appRows.find((r) => r.id === 'claude-desktop').configured === true, 'fixture (a): only the Claude app names my-curator in this home');
    const freshA = SC.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] }, machineRows: appRows,
      repo: null, template: TEMPLATE, usedHere: ['claude-code'], callStamps: { used: { 'claude-code': iso(1 * DAY) }, started: {} }, now: NOW }).tools.find((x) => x.id === 'claude-code');
    ok(freshA && freshA.bridge.state !== 'ok' && freshA.bridge.word !== 'working', '★ W4 case (a): only the Claude app has an entry: the terminal never reads "working" from a claude-code save and call (the Code tab\'s)', freshA && freshA.bridge);
    // Every other harness keeps the rule: Codex, same save and call, no entry.
    const cxPairs = [{ scope: 'codex', machine: 'mac-a-111111', harness: 'Codex', writtenAt: iso(SAVED) }];
    const cx = (stamps) => SC.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: cxPairs, machine: { ids: ['mac-a-111111'] }, machineRows: rows,
      repo: null, template: TEMPLATE, usedHere: ['codex'], callStamps: stamps, now: NOW }).tools.find((x) => x.id === 'codex');
    ok(rows.find((r) => r.id === 'codex') && rows.find((r) => r.id === 'codex').bridge.state === 'none', 'fixture: Codex has no entry in this home either');
    const cfresh = cx({ used: { codex: iso(1 * DAY) }, started: {} });
    ok(cfresh && cfresh.bridge.state === 'ok' && cfresh.bridge.word === 'working', 'Codex: the same save with a call 1 day ago reads "working" (the save proves it)', cfresh && cfresh.bridge);
    const cedge = cx({ used: { codex: iso(3 * DAY) }, started: {} });
    ok(cedge && cedge.bridge.state === 'ok', '…and exactly 3 days still does (the boundary)', cedge && cedge.bridge);
    ok((cx({ used: { codex: iso(5 * DAY) }, started: {} }) || {}).bridge.state !== 'ok', '…and an old one does not (control)');
  }
  // v4.18.0 (P7): Claude Code in the TERMINAL, never used on this computer and
  // not connected, is no "when you have time" row; once used it is, named apart
  // from the Claude app's Code tab.
  {
    console.log('\nP7 Claude Code (terminal) — named apart, and never a row when never used here');
    const ccRow = { id: 'claude-code', label: 'Claude Code', bridge: { state: 'none' }, files: [{ file: path.join(TMP, 'home', '.claude.json'), present: true, via: 'own', named: false }], skills: { installed: [] } };
    const ccItem = (ov) => (ov.sections.find((s) => s.id === 'connect').items || []).find((i) => i.id === 'harness:claude-code') || null;
    seam({ usage: { used: {}, started: {} }, machineRows: [codexRow('ok'), ccRow] });
    const ov0 = await overview();
    const left0 = L.leftModel(ov0, {});
    ok(!ccItem(ov0) && !left0.items.some((i) => i.key === 'harness:claude-code'), 'P7: the terminal Claude Code, never used here and not connected: no item, no "when you have time" row', ccItem(ov0));
    // v4.21.0 (WP8 W4, live: "Claude Code (terminal) — Connected · entry not found" in a home with no terminal entry):
    // calls and saves named claude-code without a terminal entry are the Claude app's Code tab's. No row, no
    // "Connected", no "lost its connection", on Setup's tree, Home and the project page alike.
    const SAVE = [{ scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso(MIN5), saveTimes: [NOW - MIN5], saveHarnesses: ['claude-code'] }];
    // Case (a), the owner's: the Claude app has an entry (its file names my-curator), the terminal none.
    const ccAppOnly = { ...ccRow, bridge: { state: 'none', via: 'readAlso', appOnly: true } };
    const appRow = { id: 'claude-desktop', label: 'Claude app', configured: true, bridge: { state: 'ok' }, files: [{ file: path.join(TMP, 'home', 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'), present: true, via: 'own', named: true }], skills: { installed: [] } };
    for (const [ago, what] of [[1 * DAY, 'a call 1 day ago'], [MIN5, 'a call 5 minutes ago'], [5 * DAY, 'a call 5 days ago']]) {
      const stamps = { used: { 'claude-code': iso(ago) }, started: {} };
      seam({ usage: stamps, machineRows: [codexRow('ok'), ccAppOnly, appRow], saves: SAVE });
      const ov = await overview();
      const it = ccItem(ov);
      const left = L.leftModel(ov, {});
      const line = left.agents.find((l) => l.key === 'harness:claude-code') || null;
      const home = HM.homeLevels([], left);
      const words = JSON.stringify({ it, line });
      ok(!it && !line && !left.items.some((i) => i.key === 'harness:claude-code') && !home.amber.concat(home.grey, home.red).some((r) => /claude-code/.test(r.key)),
        `★ W4: terminal with no entry, ${what}: no row on Setup's tree, no need, no Home row`, { it, line });
      ok(!/Connected · entry not found|lost its connection/.test(words), `★ W4: …and never "Connected · entry not found" or "lost its connection" (${what})`, words.slice(0, 400));
      const result = { tools: [{ id: 'claude-code', bridge: { state: 'none', appOnly: true } }], toFix: [] };
      await SETUP.attachInUse({ project: 'p', pairs: [], machineIds: [], result, facts: { sessions: [], open: [], connected: ['claude-desktop'], stamps, ownFile: ['claude-code'] }, now: NOW });
      const u = result.tools[0].use;
      ok(u && u.callsHere === false && u.lost === false && STEP.connectionProvenHere(result.tools[0]) === false,
        `★ W4: the project page agrees (${what}): not proven, not lost`, u);
    }
    // ★ Gate fix, case (a) on the PROJECT PAGE: the work is the Claude app's. A claude-code session with no parent
    // app named and its save, the Claude app connected, the terminal not: the Claude app row is credited (in use,
    // calls here, saved), the terminal row is not; and the saves' row is the Claude app.
    {
      const sess = [{ sid: '5e5530000001', client: 'claude-code', app: null, firstAt: NOW - 30 * 60e3, lastAt: NOW - MIN5, projects: ['p'], saveAts: [NOW - MIN5], calls: 3, touches: [], proofs: [] }];
      const pairsA = [{ scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso(MIN5), saveTimes: [NOW - MIN5], saveHarnesses: ['claude-code'] }];
      const stampsA = { used: { 'claude-code': iso(MIN5) }, started: {} };
      const result = { tools: [{ id: 'claude-desktop', bridge: { state: 'ok' } }, { id: 'claude-code', bridge: { state: 'none', appOnly: true } }], toFix: [] };
      await SETUP.attachInUse({ project: 'p', pairs: pairsA, machineIds: ['mac-a-111111'], result, facts: { sessions: sess, open: [], connected: ['claude-desktop'], stamps: stampsA, ownFile: [] }, now: NOW });
      const [appT, ccT] = result.tools;
      ok(appT.use.inUse === true && appT.use.callsHere === true && !!appT.use.lastSavedAt && STEP.connectionProvenHere(appT) === true,
        '★ case (a): the project page credits the Claude app (in use, calls here, saved here)', appT.use);
      ok(ccT.use.inUse === false && ccT.use.callsHere === false && !ccT.use.lastSavedAt, '★ case (a): …and not the terminal', ccT.use);
      ok(IU.rowOfSave({ at: NOW - MIN5, harnessId: 'claude-code' }, { sessions: sess, connected: ['claude-desktop'] }) === 'claude-desktop'
        && SETUP.harnessesUsedHere({ sessions: sess, open: [], connected: ['claude-desktop'] }, 'p', NOW).has('claude-desktop'),
        '★ case (a): the save and the session are the Claude app row\'s');
      // Case (b): no entry in either file — the same session stays the row its name says, as before W4.
      ok(IU.rowOfSave({ at: NOW - MIN5, harnessId: 'claude-code' }, { sessions: sess, connected: [] }) === 'claude-code', 'case (b): no Claude entry here: the save keeps the journal\'s row');
      // Case (c): the terminal has its own entry: its calls are its own (both connected: the session is the terminal's).
      ok(IU.harnessOfClientApp('claude-code', null, ['claude-code']) === 'claude-code' && IU.harnessOfClientApp('claude-code', null, ['claude-code', 'claude-desktop']) === 'claude-code'
        && IU.harnessOfClientApp('claude-code', 'claude-desktop', ['claude-code']) === 'claude-desktop', 'case (c): with a terminal entry the unnamed calls are the terminal\'s; a named parent app still decides');
    }
    // ★ Gate fix, case (a) on HOME: a project's "in use" words name the Claude app, never the terminal.
    {
      const sessH = [{ sid: '5e5530000002', client: 'claude-code', app: null, firstAt: NOW - 30 * 60e3, lastAt: NOW - 60e3, projects: ['p'], lastProject: 'p', lastDomain: 'projects', saveAts: [], calls: 3, touches: [{ domain: 'projects', project: 'p', at: NOW - 60e3 }], proofs: [], mixed: false }];
      seam({ usage: { used: { 'claude-code': iso(60e3) }, started: {} }, sessions: sessH, machineRows: [codexRow('ok'), ccAppOnly, appRow],
        projects: { ok: true, projects: [{ domain: 'projects', project: 'p' }] }, projectUse: { 'projects/p': true } });
      const ov = await overview();
      const items = ov.sections.flatMap((x) => x.items || []).filter((i) => i.kind === 'project');
      const it = items.find((i) => i.id === 'project:projects/p');
      ok(it && it.use && /^Claude app, now$/.test(it.use.simple) && !/terminal/.test(JSON.stringify(it)), '★ case (a) on Home: the project reads "Claude app, now", never the terminal', it && it.use);
    }
    // Case (b) on Setup: no entry in either file, a call 1 day ago: the row every harness has ("Connected · entry not found").
    seam({ usage: { used: { 'claude-code': iso(1 * DAY) }, started: {} }, machineRows: [codexRow('ok'), ccRow], saves: SAVE });
    { const it = ccItem(await overview()); ok(it && it.entry === 'not-found', 'case (b): no entry in either file and a call 1 day ago: Setup says "Connected · entry not found", as for Codex', it); }
    // Its own entry: the same calls are its own again.
    const ccOk = { ...ccRow, bridge: { state: 'ok' }, files: [{ ...ccRow.files[0], named: true }] };
    seam({ usage: { used: { 'claude-code': iso(2 * DAY) }, started: {} }, machineRows: [codexRow('ok'), ccOk] });
    const ov1 = await overview();
    const it1 = ccItem(ov1);
    ok(it1 && /Claude Code \(terminal\)/.test(JSON.stringify(it1.title)), 'P7: connected here, its row says "Claude Code (terminal)" (never confused with the Claude app\'s Code tab)', it1 && it1.title);
    ok(it1 && it1.entry !== 'not-found' && it1.state !== 'off', '…and with its own entry it is connected, by its entry', it1 && { state: it1.state, summary: it1.summary });
    const cxCalls = await (async () => { seam({ usage: { used: { codex: iso(1 * DAY) }, started: {} }, machineRows: [codexRow('none')] }); return codexItem(await overview()); })();
    ok(cxCalls && cxCalls.entry === 'not-found', '(control) Codex with no entry and a call 1 day ago still reads "Connected · entry not found": only the terminal is set apart');
    const W = await import('../src/public/next/shared/words.js');
    ok(W.CLAUDE_CODE_TERMINAL === 'Claude Code (terminal)' && L.labelOfHarness('claude-code') === W.CLAUDE_CODE_TERMINAL, 'P7: one name, from shared/words.js, on Setup\'s list');
  }
} finally {
  server.close();
  R.__setSetupDeps({});
  try { rmSync(TMP, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
