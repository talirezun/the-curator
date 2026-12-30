#!/usr/bin/env node
/**
 * test-workers-no-save.js — OFFLINE suite guarding W4 (v4.26.0):
 *   A small report is not a save and not a need, while still counting as a call.
 *
 *   §1  Stop hook (hook.js): still reminds after only a small report; stops after a real save
 *   §2  mcp-usage.js counting (both readUsage.sessions.lastSaveAt and summariseSessions):
 *       small report counts as a call, NOT as a save
 *   §3  in-use.js (sessionsFromUsage, inUseOf, presenceState):
 *       small report counts as a call ("In use now"), NOT in saveAts
 *   §4  sync.js savesWaitingFrom & setup-check.js incomingMachine / collectProjectSetup:
 *       workers.json alone shows no waiting save and no Needs-you row;
 *       a real save beside it still does
 *   §5  lane-arrived.js arrivedByLane:
 *       workers.json alone returns empty set; a differing workers.json beside a
 *       handoff that already arrived by lane does not block the handoff
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-workers-nosave-')));
const userDataDir = path.join(tmpBase, 'user-data');
const domainsDir = path.join(tmpBase, 'domains');
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(domainsDir, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = userDataDir;
process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;

const paths = await import(pathToFileURL(path.join(ROOT, 'src/brain/paths.js')).href);
const config = await import(pathToFileURL(path.join(ROOT, 'src/brain/config.js')).href);
paths.__setUserDataDirOverride(userDataDir);
config.__setDomainsDirOverride(domainsDir);

const hook = await import(pathToFileURL(path.join(ROOT, 'src/cli/hook.js')).href);
const usage = await import(pathToFileURL(path.join(ROOT, 'src/brain/mcp-usage.js')).href);
const inUse = await import(pathToFileURL(path.join(ROOT, 'src/brain/in-use.js')).href);
const sync = await import(pathToFileURL(path.join(ROOT, 'src/brain/sync.js')).href);
const setupCheck = await import(pathToFileURL(path.join(ROOT, 'src/brain/setup-check.js')).href);
const laneArrived = await import(pathToFileURL(path.join(ROOT, 'src/brain/lane-arrived.js')).href);
const laneRead = await import(pathToFileURL(path.join(ROOT, 'src/brain/lane-read.js')).href);
const { registerTools } = await import(pathToFileURL(path.join(ROOT, 'mcp/tools/index.js')).href);
const { createStorageAdapter } = await import(pathToFileURL(path.join(ROOT, 'mcp/storage/local.js')).href);
const { createProject } = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(actual, expected, label) {
  ok(actual === expected, `${label}${actual === expected ? '' : `\n        expected: ${JSON.stringify(expected)}\n        actual:   ${JSON.stringify(actual)}`}`);
}
function section(title) { console.log(`\n${title}`); }

const MIN = 60 * 1000;
const NOW = Date.parse('2026-12-29T11:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const LOG = paths.getMcpUsageLogPath();

// ═══════════════════════════════════════════════════════════════════════════
section('§1  Stop hook: still reminds after only a small report');
// ═══════════════════════════════════════════════════════════════════════════

{
  const since = NOW - 30 * MIN;
  const linesOnlySmall = [
    { ts: iso(NOW - 20 * MIN), tool: 'get_project_context', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 10, sid: '111111111111' },
    { ts: iso(NOW - 5 * MIN), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 8, sid: '111111111111', small: true },
  ];
  const tally1 = hook.tallyUsageLines(linesOnlySmall, { since, domain: 'projects', project: 'alpha' });
  eq(tally1.saves, 0, 'tallyUsageLines: small report is NOT counted as a save');
  eq(tally1.bootstraps, 1, 'tallyUsageLines: bootstrap counted');
  eq(tally1.anyCall, 2, 'tallyUsageLines: small report still counts as a call');

  const dec1 = hook.stopDecision({
    payload: {},
    entry: hook.HARNESS_HOOKS['claude-code'],
    marker: { startedAt: iso(since), askedAt: null },
    facts: { since, ...tally1 },
  });
  eq(dec1.act, 'ask', 'stopDecision STILL asks to save after only a small report');
  eq(dec1.rung, 5, 'stopDecision reaches rung 5');

  // Adding a real save makes the hook stand down at rung 3.
  const linesWithReal = [
    ...linesOnlySmall,
    { ts: iso(NOW - 1 * MIN), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 15, sid: '111111111111' },
  ];
  const tally2 = hook.tallyUsageLines(linesWithReal, { since, domain: 'projects', project: 'alpha' });
  eq(tally2.saves, 1, 'tallyUsageLines: real save beside small report counts as 1 save');
  const dec2 = hook.stopDecision({
    payload: {},
    entry: hook.HARNESS_HOOKS['claude-code'],
    marker: { startedAt: iso(since), askedAt: null },
    facts: { since, ...tally2 },
  });
  eq(dec2.act, 'exit', 'stopDecision exits once a real save landed');
  eq(dec2.rung, 3, 'stopDecision exits at rung 3');

  // End-to-end: real MCP small report -> usage log -> hook.readUsageLines -> tallyUsageLines.
  const domDir = path.join(domainsDir, 'projects');
  fs.mkdirSync(path.join(domDir, 'wiki'), { recursive: true });
  fs.writeFileSync(path.join(domDir, 'CLAUDE.md'), '# projects\n', 'utf8');
  await createProject('projects', 'alpha');

  const storage = createStorageAdapter({ domainsPath: domainsDir });
  const handlers = new Map();
  registerTools({ setRequestHandler: (schema, fn) => handlers.set(schema, fn) }, storage);
  const dispatch = handlers.get(CallToolRequestSchema);
  const callTool = async (name, args) => JSON.parse((await dispatch({ params: { name, arguments: args } })).content[0].text);

  // Seed one initial handoff, then clear log to simulate a new session that only bootstraps + small-reports.
  await callTool('save_working_state', { project: 'alpha', domain: 'projects', scope: 'claude-code', harness: 'claude-code', headline: 'Seed' });
  await new Promise((r) => setTimeout(r, 60));
  fs.rmSync(LOG, { force: true });
  usage.__clearUsageCache();

  const sessionStart = Date.now() - 1000;
  await callTool('get_project_context', { project: 'alpha', domain: 'projects' });
  const sr = await callTool('save_working_state', {
    project: 'alpha', domain: 'projects', scope: 'claude-code', harness: 'claude-code',
    headline: '', workers: [{ id: 'w-hook', state: 'started', where: 'here' }],
  });
  eq(sr.ok, true, 'e2e small report succeeded');
  await new Promise((r) => setTimeout(r, 60));
  const { lines } = await hook.readUsageLines();
  const e2eTally = hook.tallyUsageLines(lines, { since: sessionStart, domain: 'projects', project: 'alpha' });
  eq(e2eTally.saves, 0, 'e2e hook tally sees 0 saves after real MCP bootstrap + small report');
  eq(e2eTally.bootstraps, 1, 'e2e hook tally sees 1 bootstrap');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  mcp-usage.js: readUsage & summariseSessions (both places)');
// ═══════════════════════════════════════════════════════════════════════════

{
  fs.rmSync(LOG, { force: true });
  fs.rmSync(`${LOG}.1`, { force: true });
  usage.__clearUsageCache();

  const tBoot = iso(NOW - 20 * MIN);
  const tSmall = iso(NOW - 5 * MIN);
  const sid1 = 'aaaaaaaaaaaa';
  const rawRecords = [
    { ts: tBoot, ev: 'session', sid: sid1, client: 'claude-code' },
    { ts: tBoot, tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 12, sid: sid1, project: 'alpha' },
    { ts: tSmall, tool: 'save_working_state', domain: 'projects', ok: true, refused: false, ms: 7, sid: sid1, project: 'alpha', small: true },
  ];
  fs.writeFileSync(LOG, `${rawRecords.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');

  const agg1 = await usage.readUsage({ now: NOW, noCache: true });
  eq(agg1.byTool.save_working_state?.countTotal, 1, 'readUsage: small report counts in byTool.save_working_state.countTotal');
  eq(agg1.byTool.save_working_state?.count7dAgent, 1, 'readUsage: small report counts in count7dAgent');
  eq(agg1.byTool.save_working_state?.lastUsedAt, tSmall, 'readUsage: small report updates byTool.lastUsedAt');
  eq(agg1.sessions.lastBootstrapAt, tBoot, 'readUsage: lastBootstrapAt set');
  eq(agg1.sessions.lastSaveAt, null, 'readUsage: small report does NOT set sessions.lastSaveAt');

  const parsed1 = await usage.readUsageLines({ noCache: true });
  const sum1 = usage.summariseSessions(parsed1.records, { project: 'alpha' });
  eq(sum1.totals.sessions, 1, 'summariseSessions: 1 session');
  eq(sum1.totals.sessionsRead, 1, 'summariseSessions: 1 read');
  eq(sum1.totals.sessionsSaved, 0, 'summariseSessions: 0 saved after only small report');
  eq(sum1.totals.sessionsReadNotSaved, 1, 'summariseSessions: 1 read-not-saved');
  eq(sum1.sessions[0].calls, 2, 'summariseSessions: small report counted in session calls');
  eq(sum1.sessions[0].saved, false, 'summariseSessions: session.saved is false');

  const byProj1 = usage.summariseSessionsByProject(parsed1.records);
  eq(byProj1.totals.sessionsSaved, 0, 'summariseSessionsByProject: 0 saved');

  // Now add an EARLIER real save and confirm lastSaveAt points to the real save, not the later small report.
  const tReal = iso(NOW - 10 * MIN);
  rawRecords.push({ ts: tReal, tool: 'save_working_state', domain: 'projects', ok: true, refused: false, ms: 18, sid: sid1, project: 'alpha' });
  fs.writeFileSync(LOG, `${rawRecords.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');

  const agg2 = await usage.readUsage({ now: NOW, noCache: true });
  eq(agg2.sessions.lastSaveAt, tReal, 'readUsage: lastSaveAt picks the real save, ignoring the later small report');
  eq(agg2.byTool.save_working_state.countTotal, 2, 'readUsage: both calls counted in byTool');

  const parsed2 = await usage.readUsageLines({ noCache: true });
  const sum2 = usage.summariseSessions(parsed2.records, { project: 'alpha' });
  eq(sum2.totals.sessionsSaved, 1, 'summariseSessions: 1 saved once a real save exists');
  eq(sum2.sessions[0].saved, true, 'summariseSessions: session.saved is true');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  in-use.js: small report counts as a call (In use now), NOT in saveAts');
// ═══════════════════════════════════════════════════════════════════════════

{
  const tCall = NOW - 2 * MIN;
  const records = [
    { ts: iso(tCall), ev: 'session', sid: 'bbbbbbbbbbbb', client: 'claude-code' },
    { ts: iso(tCall), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 5, sid: 'bbbbbbbbbbbb', small: true },
  ];
  const sessions = inUse.sessionsFromUsage(records);
  eq(sessions.length, 1, 'sessionsFromUsage: 1 session from small report');
  eq(sessions[0].calls, 1, 'sessionsFromUsage: small report counts as a call');
  eq(sessions[0].saveAts.length, 0, 'sessionsFromUsage: small report is NOT pushed to saveAts');
  ok(sessions[0].projects.includes('alpha'), 'sessionsFromUsage: project recorded');

  const u = inUse.inUseOf({ harnessId: 'claude-code', project: { domain: 'projects', project: 'alpha' }, now: NOW, sessions });
  eq(u.inUse, true, 'inUseOf: harness is in use');
  eq(u.inUseNow, true, 'inUseOf: harness is inUseNow (In use now)');
  eq(u.why, 'used', 'inUseOf: why is used');
  eq(inUse.presenceState(u), 'in-use-now', 'presenceState: in-use-now');

  // An `other` client session with only a small report must NOT match a save via saveAts.
  const otherRecords = [
    { ts: iso(tCall), ev: 'session', sid: 'cccccccccccc', client: 'other' },
    { ts: iso(tCall), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 5, sid: 'cccccccccccc', small: true },
  ];
  const otherSessions = inUse.sessionsFromUsage(otherRecords);
  eq(otherSessions[0].saveAts.length, 0, 'other-client small report has empty saveAts');
  eq(inUse.harnessOfSession(otherSessions[0], [{ at: tCall, harnessId: 'antigravity' }]), null,
    'harnessOfSession does not match saveAts on a small report');

  // Control: a real save DOES land in saveAts.
  const realRecords = [
    { ts: iso(tCall), ev: 'session', sid: 'dddddddddddd', client: 'other' },
    { ts: iso(tCall), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 5, sid: 'dddddddddddd' },
  ];
  const realSessions = inUse.sessionsFromUsage(realRecords);
  eq(realSessions[0].saveAts.length, 1, 'real save IS pushed to saveAts');
  eq(inUse.harnessOfSession(realSessions[0], [{ at: tCall, harnessId: 'antigravity' }]), 'antigravity',
    'harnessOfSession still matches real save via saveAts');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  sync.js savesWaitingFrom & setup-check.js incomingMachine / collectProjectSetup');
// ═══════════════════════════════════════════════════════════════════════════

{
  const other = 'mac-mini-beef01';
  const isTheirs = (m) => m === other;

  // Named project & default project with ONLY workers.json* (including .unreadable, .kept-*): 0 waiting saves.
  const onlyWorkers = [
    { domain: 'projects', segs: ['alpha', 'claude-code', other, 'workers.json'] },
    { domain: 'projects', segs: ['alpha', 'claude-code', other, 'workers.json.unreadable'] },
    { domain: 'projects', segs: ['alpha', 'claude-code', other, 'workers.json.kept-mac-20261229T100000Z'] },
    { domain: 'projects', segs: ['alpha', 'claude-code', other, 'workers.json.kept-here-mac-20261229T100000Z'] },
    { domain: 'projects', segs: ['claude-code', other, 'workers.json'] },
    { domain: 'projects', segs: ['claude-code', other, 'workers.json.kept-mac-20261229T100000Z'] },
  ];
  eq(sync.savesWaitingFrom(onlyWorkers, isTheirs).length, 0,
    'savesWaitingFrom: workers.json* (kept, unreadable) produces 0 waiting saves');

  // A real save beside workers.json still shows as waiting.
  const withRealSave = [
    ...onlyWorkers,
    { domain: 'projects', segs: ['alpha', 'claude-code', other, 'current.md'] },
  ];
  const waiting = sync.savesWaitingFrom(withRealSave, isTheirs);
  eq(waiting.length, 1, 'savesWaitingFrom: real save beside workers.json still produces 1 waiting save');
  eq(waiting[0].project, 'alpha', 'waiting save names project alpha');
  eq(waiting[0].scope, 'claude-code', 'waiting save names scope claude-code');

  // setup-check.js incomingMachine & collectProjectSetup (feeds project page, Home, glance.js).
  eq(setupCheck.incomingMachine(`projects/state/alpha/claude-code/${other}/workers.json`, 'projects', 'alpha'), null,
    'incomingMachine ignores named-project workers.json');
  eq(setupCheck.incomingMachine(`projects/state/alpha/claude-code/${other}/workers.json.unreadable`, 'projects', 'alpha'), null,
    'incomingMachine ignores named-project workers.json.unreadable');
  eq(setupCheck.incomingMachine(`projects/state/alpha/claude-code/${other}/workers.json.kept-mac-20261229T100000Z`, 'projects', 'alpha'), null,
    'incomingMachine ignores named-project workers.json.kept-*');
  eq(setupCheck.incomingMachine(`projects/state/alpha/claude-code/${other}/workers.json.kept-here-mac-20261229T100000Z`, 'projects', 'alpha'), null,
    'incomingMachine ignores named-project workers.json.kept-here-*');
  eq(setupCheck.incomingMachine(`projects/state/claude-code/${other}/workers.json`, 'projects', 'projects'), null,
    'incomingMachine ignores default-project workers.json');
  eq(setupCheck.incomingMachine(`projects/state/claude-code/${other}/workers.json.kept-mac-20261229T100000Z`, 'projects', 'projects'), null,
    'incomingMachine ignores default-project workers.json.kept-*');
  eq(setupCheck.incomingMachine(`projects/state/alpha/claude-code/${other}/current.md`, 'projects', 'alpha'), other,
    'incomingMachine still recognises current.md');

  const baseSetup = {
    domain: 'projects',
    project: 'alpha',
    pairs: [],
    machine: { ids: ['this-mac-aaaa01'], installIds: ['aaaa01'] },
    machineRows: [],
    home: tmpBase,
    repo: null,
    marker: null,
    template: '',
    addedTools: [],
  };

  const setupOnlyWorkers = setupCheck.collectProjectSetup({
    ...baseSetup,
    sync: {
      configured: true,
      incoming: [`projects/state/alpha/claude-code/${other}/workers.json`],
      incomingHere: [],
    },
  });
  eq(setupOnlyWorkers.toFix.filter((f) => f.kind === 'sync-incoming').length, 0,
    'collectProjectSetup: workers.json alone creates NO sync-incoming need');

  const setupWithHandoff = setupCheck.collectProjectSetup({
    ...baseSetup,
    sync: {
      configured: true,
      incoming: [
        `projects/state/alpha/claude-code/${other}/workers.json`,
        `projects/state/alpha/claude-code/${other}/current.md`,
      ],
      incomingHere: [],
    },
  });
  eq(setupWithHandoff.toFix.filter((f) => f.kind === 'sync-incoming').length, 1,
    'collectProjectSetup: real handoff beside workers.json STILL creates sync-incoming need');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  lane-arrived.js arrivedByLane');
// ═══════════════════════════════════════════════════════════════════════════

{
  // Build an isolated bare remote + local sync git dir + lane cache for another computer.
  const gitBase = path.join(tmpBase, 'git-test');
  const bareDir = path.join(gitBase, 'origin.git');
  const workDir = path.join(gitBase, 'work');
  const syncGitDir = path.join(gitBase, 'sync.git');
  const syncConfigFile = path.join(gitBase, 'sync-config.json');
  fs.mkdirSync(bareDir, { recursive: true });
  fs.mkdirSync(workDir, { recursive: true });

  const gitRun = (cwd, args) => execFileSync('git', args, {
    cwd,
    env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@local', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@local' },
    stdio: 'pipe',
  });

  gitRun(bareDir, ['init', '--bare']);
  gitRun(workDir, ['init']);
  gitRun(workDir, ['checkout', '-b', 'main']);
  gitRun(workDir, ['remote', 'add', 'origin', bareDir]);

  const other = 'mac-mini-beef02';
  const relPair = `projects/state/alpha/claude-code/${other}`;
  const journalText = `${JSON.stringify({ ts: '2026-12-29T10:00:00.000Z', headline: 'From mini', harness: 'claude-code' })}\n`;
  const currentText = '# Working state — claude-code\n\n> From mini\n';
  const githubWorkersText = JSON.stringify({ v: 1, saved: '2026-12-29T10:05:00.000Z', workers: [{ id: 'gh-w', started: '2026-12-29T10:05:00.000Z', heard: '2026-12-29T10:05:00.000Z' }], plans: [] }) + '\n';
  const laneWorkersText = JSON.stringify({ v: 1, saved: '2026-12-29T10:02:00.000Z', workers: [], plans: [] }) + '\n';

  fs.mkdirSync(path.join(workDir, relPair), { recursive: true });
  fs.writeFileSync(path.join(workDir, relPair, 'journal.jsonl'), journalText, 'utf8');
  fs.writeFileSync(path.join(workDir, relPair, 'current.md'), currentText, 'utf8');
  fs.writeFileSync(path.join(workDir, relPair, 'workers.json'), githubWorkersText, 'utf8');
  gitRun(workDir, ['add', '-A']);
  gitRun(workDir, ['commit', '-m', 'remote save + workers']);
  gitRun(workDir, ['push', '-u', 'origin', 'main']);

  // Mirror bare remote into syncGitDir so origin/main exists locally.
  gitRun(gitBase, ['init', '--bare', syncGitDir]);
  gitRun(gitBase, ['--git-dir', syncGitDir, 'remote', 'add', 'origin', bareDir]);
  gitRun(gitBase, ['--git-dir', syncGitDir, 'fetch', 'origin', 'main:refs/remotes/origin/main']);
  fs.writeFileSync(syncConfigFile, JSON.stringify({ repoUrl: `file://${bareDir}`, token: 'local' }), 'utf8');
  sync.__setSyncTestOverrides({ gitDir: syncGitDir, configFile: syncConfigFile });

  // Populate the lane cache for `other` with identical current.md + journal.jsonl,
  // but a DIFFERENT workers.json.
  const cacheRoot = laneRead.laneCacheDir();
  const lanePairAbs = path.join(cacheRoot, other, relPair);
  fs.mkdirSync(lanePairAbs, { recursive: true });
  fs.writeFileSync(path.join(lanePairAbs, 'journal.jsonl'), journalText, 'utf8');
  fs.writeFileSync(path.join(lanePairAbs, 'current.md'), currentText, 'utf8');
  fs.writeFileSync(path.join(lanePairAbs, 'workers.json'), laneWorkersText, 'utf8');

  const domainsReal = fs.realpathSync.native(path.resolve(domainsDir));
  const indexObj = {
    v: laneRead.LANE_INDEX_VERSION,
    domainsReal,
    own: 'this-mac-aaaa01',
    receivedAt: '2026-12-29T10:06:00.000Z',
    machines: { [other]: { sentAt: '2026-12-29T10:06:00.000Z' } },
    pairs: {
      [relPair]: {
        machine: other,
        files: ['current.md', 'journal.jsonl', 'workers.json'],
        journalSize: Buffer.byteLength(journalText, 'utf8'),
        journalSha: null,
        lastAt: '2026-12-29T10:00:00.000Z',
      },
    },
    deletions: [],
  };
  fs.writeFileSync(path.join(cacheRoot, laneRead.LANE_INDEX_FILE), JSON.stringify(indexObj), 'utf8');
  laneRead.__resetLaneViewForTest();
  laneArrived.__resetLaneArrived();

  const pWorkers = `${relPair}/workers.json`;
  const pWorkersKept = `${relPair}/workers.json.kept-mac-20261229T100000Z`;
  const pWorkersUnreadable = `${relPair}/workers.json.unreadable`;
  const pCurrent = `${relPair}/current.md`;
  const pJournal = `${relPair}/journal.jsonl`;

  // 1. workers.json* alone -> empty set (not an arrived save).
  const alone = await laneArrived.arrivedByLane([pWorkers, pWorkersKept, pWorkersUnreadable]);
  eq(alone.size, 0, 'arrivedByLane: workers.json* alone returns empty set');

  // 2. Real handoff beside differing workers.json* -> handoff STILL counts as arrived,
  //    and every workers.json* is excluded rather than poisoning the pair.
  laneArrived.__resetLaneArrived();
  const together = await laneArrived.arrivedByLane([pCurrent, pJournal, pWorkers, pWorkersKept, pWorkersUnreadable]);
  ok(together.has(pCurrent) && together.has(pJournal),
    'arrivedByLane: handoff files count as arrived even when workers.json* differs');
  ok(!together.has(pWorkers) && !together.has(pWorkersKept) && !together.has(pWorkersUnreadable),
    'arrivedByLane: no workers.json* name is in the arrived-saves set');

  sync.__setSyncTestOverrides({});
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  sync.js: real git merge / settleMerge / reconnect for workers.json');
// ═══════════════════════════════════════════════════════════════════════════

{
  eq(sync.pairFileOf('projects/state/alpha/claude-code/mac-shared/workers.json')?.workers, true,
    'pairFileOf recognises named-project workers.json');
  eq(sync.pairFileOf('projects/state/claude-code/mac-shared/workers.json')?.workers, true,
    'pairFileOf recognises default-project workers.json');

  const prevNoComp = process.env.CURATOR_TEST_NO_COMPUTER_FILE;
  process.env.CURATOR_TEST_NO_COMPUTER_FILE = '1';

  const gitRun = (cwd, args) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], {
    cwd,
    env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@local', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@local' },
    stdio: 'pipe',
  });
  const initSyncGitDir = (gitDir) => {
    fs.mkdirSync(gitDir, { recursive: true });
    gitRun(tmpBase, ['--git-dir', gitDir, 'init', '-b', 'main']);
    gitRun(tmpBase, ['--git-dir', gitDir, 'config', 'commit.gpgsign', 'false']);
    gitRun(tmpBase, ['--git-dir', gitDir, 'config', 'tag.gpgsign', 'false']);
    gitRun(tmpBase, ['--git-dir', gitDir, 'config', 'core.autocrlf', 'false']);
    gitRun(tmpBase, ['--git-dir', gitDir, 'config', 'user.name', 'Test']);
    gitRun(tmpBase, ['--git-dir', gitDir, 'config', 'user.email', 't@local']);
  };
  const makeWorkersJson = (saved, workers, v = 1) => `${JSON.stringify({ v, saved, workers, plans: [] }, null, 2)}\n`;

  try {
    const mergeBase = path.join(tmpBase, 'merge-workers');
    const bareDir = path.join(mergeBase, 'origin.git');
    const mergeDomainsDir = path.join(mergeBase, 'domains');
    const syncGitDir = path.join(mergeBase, 'sync.git');
    const syncConfigFile = path.join(mergeBase, 'sync-config.json');
    const remoteWorkDir = path.join(mergeBase, 'remote-work');
    fs.mkdirSync(bareDir, { recursive: true });
    fs.mkdirSync(mergeDomainsDir, { recursive: true });
    gitRun(bareDir, ['init', '--bare', '-b', 'main']);
    initSyncGitDir(syncGitDir);

    const wRel = 'projects/state/alpha/claude-code/mac-shared/workers.json';
    const wAbs = path.join(mergeDomainsDir, wRel);
    const wDirAbs = path.dirname(wAbs);
    const keptFiles = (dir = wDirAbs) => fs.readdirSync(dir).filter((n) => n.startsWith('workers.json.kept-'));

    fs.mkdirSync(wDirAbs, { recursive: true });
    fs.writeFileSync(path.join(mergeDomainsDir, 'projects', 'CLAUDE.md'), '# projects\n', 'utf8');
    fs.writeFileSync(path.join(wDirAbs, 'current.md'), '# Working state — claude-code\n\n> Base\n', 'utf8');
    const baseBody = makeWorkersJson('2026-12-29T10:00:00.000Z', [
      { id: 'w-top', harness: 'claude-code', where: 'here', started: '2026-12-29T09:50:00.000Z', heard: '2026-12-29T10:00:00.000Z' },
      { id: 'w-bottom', harness: 'antigravity', where: 'cloud', started: '2026-12-29T09:55:00.000Z', heard: '2026-12-29T10:00:00.000Z' },
    ]);
    fs.writeFileSync(wAbs, baseBody, 'utf8');

    config.__setDomainsDirOverride(mergeDomainsDir);
    sync.__setSyncTestOverrides({ gitDir: syncGitDir, configFile: syncConfigFile });
    await sync.setup(`file://${bareDir}`, 'local', 'push');

    gitRun(mergeBase, ['clone', '-b', 'main', bareDir, remoteWorkDir]);
    gitRun(remoteWorkDir, ['config', 'user.name', 'Remote']);
    gitRun(remoteWorkDir, ['config', 'user.email', 'r@local']);
    gitRun(remoteWorkDir, ['config', 'commit.gpgsign', 'false']);
    gitRun(remoteWorkDir, ['config', 'tag.gpgsign', 'false']);

    const pushRemote = (msg) => {
      gitRun(remoteWorkDir, ['add', '-A']);
      gitRun(remoteWorkDir, ['commit', '-m', msg]);
      gitRun(remoteWorkDir, ['push', 'origin', 'main']);
    };
    const syncBoth = async () => {
      await sync.push();
      gitRun(remoteWorkDir, ['pull', '--ff-only', 'origin', 'main']);
    };

    // Case 1: Both sides change different lines (JSON splice trap); local has later `saved` -> local wins WHOLE, no .kept-* copy.
    const remoteBody1 = makeWorkersJson('2026-12-29T10:10:00.000Z', [
      { id: 'w-top', harness: 'claude-code', where: 'here', started: '2026-12-29T09:50:00.000Z', heard: '2026-12-29T10:10:00.000Z' },
      { id: 'w-bottom', harness: 'antigravity', where: 'cloud', started: '2026-12-29T09:55:00.000Z', heard: '2026-12-29T10:00:00.000Z' },
    ]);
    const localBody1 = makeWorkersJson('2026-12-29T10:20:00.000Z', [
      { id: 'w-top', harness: 'claude-code', where: 'here', started: '2026-12-29T09:50:00.000Z', heard: '2026-12-29T10:00:00.000Z' },
      { id: 'w-bottom', harness: 'antigravity', where: 'cloud', started: '2026-12-29T09:55:00.000Z', heard: '2026-12-29T10:20:00.000Z' },
    ]);
    fs.writeFileSync(path.join(remoteWorkDir, wRel), remoteBody1, 'utf8');
    pushRemote('remote earlier edit');
    fs.writeFileSync(wAbs, localBody1, 'utf8');
    const pull1 = await sync.pull();
    eq(pull1.pulled, true, 'Case 1 (both changed, local later): pull succeeded');
    eq(fs.readFileSync(wAbs, 'utf8'), localBody1, 'Case 1: later `saved` copy won WHOLE (not spliced)');
    eq(keptFiles().length, 0, 'Case 1: no workers.json.kept-* copy created');
    await syncBoth();

    // Case 2: Both sides change same lines; remote has later `saved` -> remote wins whole, no .kept-* copy.
    const remoteBody2 = makeWorkersJson('2026-12-29T10:30:00.000Z', [
      { id: 'w-remote', harness: 'codex', where: 'cloud', started: '2026-12-29T10:28:00.000Z', heard: '2026-12-29T10:30:00.000Z' },
    ]);
    const localBody2 = makeWorkersJson('2026-12-29T10:25:00.000Z', [
      { id: 'w-local', harness: 'antigravity', where: 'here', started: '2026-12-29T10:22:00.000Z', heard: '2026-12-29T10:25:00.000Z' },
    ]);
    fs.writeFileSync(path.join(remoteWorkDir, wRel), remoteBody2, 'utf8');
    pushRemote('remote later edit');
    fs.writeFileSync(wAbs, localBody2, 'utf8');
    const pull2 = await sync.pull();
    eq(pull2.pulled, true, 'Case 2 (both changed, remote later): pull succeeded');
    eq(fs.readFileSync(wAbs, 'utf8'), remoteBody2, 'Case 2: remote later `saved` won whole');
    eq(keptFiles().length, 0, 'Case 2: no workers.json.kept-* copy created');
    await syncBoth();

    // Case 3: Readable local vs damaged remote -> readable wins whole (despite -X theirs), no .kept-* copy.
    const localBody3 = makeWorkersJson('2026-12-29T10:35:00.000Z', [
      { id: 'w-good', harness: 'claude-code', where: 'here', started: '2026-12-29T10:34:00.000Z', heard: '2026-12-29T10:35:00.000Z' },
    ]);
    fs.writeFileSync(path.join(remoteWorkDir, wRel), '{not valid json\n', 'utf8');
    pushRemote('remote damaged workers.json');
    fs.writeFileSync(wAbs, localBody3, 'utf8');
    const pull3 = await sync.pull();
    eq(pull3.pulled, true, 'Case 3 (readable vs damaged): pull succeeded');
    eq(fs.readFileSync(wAbs, 'utf8'), localBody3, 'Case 3: readable copy won over damaged copy');
    eq(keptFiles().length, 0, 'Case 3: no workers.json.kept-* copy created');
    await syncBoth();

    // Case 4: Newer format v:2 (local, earlier saved) vs older v:1 (remote, later saved) -> newer v wins whole.
    const localV2Body = `${JSON.stringify({ v: 2, saved: '2026-12-29T10:40:00.000Z', workers: [], plans: [], extra: 'future' }, null, 2)}\n`;
    const remoteV1Body = makeWorkersJson('2026-12-29T11:00:00.000Z', [
      { id: 'w-v1', harness: 'claude-code', where: 'here', started: '2026-12-29T10:55:00.000Z', heard: '2026-12-29T11:00:00.000Z' },
    ], 1);
    fs.writeFileSync(path.join(remoteWorkDir, wRel), remoteV1Body, 'utf8');
    pushRemote('remote v1 later saved');
    fs.writeFileSync(wAbs, localV2Body, 'utf8');
    const pull4 = await sync.pull();
    eq(pull4.pulled, true, 'Case 4 (newer format v vs older v): pull succeeded');
    eq(fs.readFileSync(wAbs, 'utf8'), localV2Body, 'Case 4: newer format v:2 won over older v:1 even with earlier saved');
    eq(keptFiles().length, 0, 'Case 4: no workers.json.kept-* copy created');
    await syncBoth();

    // Case 5: Delete/change conflict (remote deletes workers.json, local modifies it) -> change wins, Backup does not stop.
    const localBody5 = makeWorkersJson('2026-12-29T11:10:00.000Z', [
      { id: 'w-survived', harness: 'claude-code', where: 'here', started: '2026-12-29T11:05:00.000Z', heard: '2026-12-29T11:10:00.000Z' },
    ]);
    fs.rmSync(path.join(remoteWorkDir, wRel));
    pushRemote('remote deleted workers.json');
    fs.writeFileSync(wAbs, localBody5, 'utf8');
    const pull5 = await sync.pull();
    eq(pull5.pulled, true, 'Case 5 (delete/change conflict): pull succeeded without stopping');
    ok(fs.existsSync(wAbs), 'Case 5: workers.json still exists (change wins over delete)');
    eq(fs.readFileSync(wAbs, 'utf8'), localBody5, 'Case 5: modified workers.json content preserved');
    eq(keptFiles().length, 0, 'Case 5: no workers.json.kept-* copy created');

    // Case 6: Reconnect (setup mode 'merge', unrelated histories, both sides added workers.json).
    const reconnBase = path.join(tmpBase, 'merge-workers-reconnect');
    const bareDir2 = path.join(reconnBase, 'origin.git');
    const remoteWorkDir2 = path.join(reconnBase, 'remote-work');
    const domainsDir2 = path.join(reconnBase, 'domains');
    const syncGitDir2 = path.join(reconnBase, 'sync.git');
    const syncConfigFile2 = path.join(reconnBase, 'sync-config.json');
    fs.mkdirSync(bareDir2, { recursive: true });
    fs.mkdirSync(remoteWorkDir2, { recursive: true });
    fs.mkdirSync(domainsDir2, { recursive: true });
    gitRun(bareDir2, ['init', '--bare', '-b', 'main']);
    gitRun(remoteWorkDir2, ['init', '-b', 'main']);
    gitRun(remoteWorkDir2, ['remote', 'add', 'origin', bareDir2]);

    const remoteReconnBody = makeWorkersJson('2026-12-29T12:00:00.000Z', [
      { id: 'w-reconn-remote', harness: 'codex', where: 'cloud', started: '2026-12-29T11:50:00.000Z', heard: '2026-12-29T12:00:00.000Z' },
    ]);
    const localReconnBody = makeWorkersJson('2026-12-29T11:30:00.000Z', [
      { id: 'w-reconn-local', harness: 'antigravity', where: 'here', started: '2026-12-29T11:20:00.000Z', heard: '2026-12-29T11:30:00.000Z' },
    ]);
    fs.mkdirSync(path.dirname(path.join(remoteWorkDir2, wRel)), { recursive: true });
    fs.writeFileSync(path.join(remoteWorkDir2, 'projects', 'CLAUDE.md'), '# projects\n', 'utf8');
    fs.writeFileSync(path.join(remoteWorkDir2, path.dirname(wRel), 'current.md'), '# Working state — claude-code\n\n> Remote\n', 'utf8');
    fs.writeFileSync(path.join(remoteWorkDir2, wRel), remoteReconnBody, 'utf8');
    gitRun(remoteWorkDir2, ['add', '-A']);
    gitRun(remoteWorkDir2, ['commit', '-m', 'remote initial']);
    gitRun(remoteWorkDir2, ['push', '-u', 'origin', 'main']);

    const wAbs2 = path.join(domainsDir2, wRel);
    fs.mkdirSync(path.dirname(wAbs2), { recursive: true });
    fs.writeFileSync(path.join(domainsDir2, 'projects', 'CLAUDE.md'), '# projects\n', 'utf8');
    fs.writeFileSync(path.join(path.dirname(wAbs2), 'current.md'), '# Working state — claude-code\n\n> Local\n', 'utf8');
    fs.writeFileSync(wAbs2, localReconnBody, 'utf8');

    initSyncGitDir(syncGitDir2);
    config.__setDomainsDirOverride(domainsDir2);
    sync.__setSyncTestOverrides({ gitDir: syncGitDir2, configFile: syncConfigFile2 });
    const reconn = await sync.setup(`file://${bareDir2}`, 'local', 'merge');
    eq(reconn.mode, 'merge', 'Case 6 (reconnect merge): setup succeeded without stopping');
    eq(fs.readFileSync(wAbs2, 'utf8'), remoteReconnBody, 'Case 6: later `saved` won whole over -X ours');
    eq(keptFiles(path.dirname(wAbs2)).length, 0, 'Case 6: no workers.json.kept-* copy created');
  } finally {
    if (prevNoComp === undefined) delete process.env.CURATOR_TEST_NO_COMPUTER_FILE;
    else process.env.CURATOR_TEST_NO_COMPUTER_FILE = prevNoComp;
    config.__setDomainsDirOverride(domainsDir);
    sync.__setSyncTestOverrides({});
  }
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ test-workers-no-save passed');
