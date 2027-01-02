#!/usr/bin/env node
/**
 * test-workers-call.js — OFFLINE suite guarding W3 (v4.26.0):
 *   save_working_state `workers` and `plans` fields, small report, reply shape,
 *   3,800-byte definition ceiling, `small: true` in usage log, phone exclusion.
 *
 *   §1  Schema, §6 tool texts, 3,800 B ceiling, phone schema has neither field
 *   §2  Small report (empty & missing headline): only workers.json written;
 *       handoff, previous.md, kept handoffs, journal, write-audit byte-identical;
 *       room stamped; usage log gets `small: true`
 *   §3  Refusals on small report: missing handoff, other content fields,
 *       zero valid entries, unknown project, readonly, shared-*
 *   §4  Full save with workers/plans; failed workers.json never fails the save
 *   §5  Hostile arguments & unchanged behaviour of a normal save without workers/plans
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-workers-call-')));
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

const { registerTools } = await import(pathToFileURL(path.join(ROOT, 'mcp/tools/index.js')).href);
const { saveWorkingStateDefinition } = await import(pathToFileURL(path.join(ROOT, 'mcp/tools/working-state.js')).href);
const { createStorageAdapter } = await import(pathToFileURL(path.join(ROOT, 'mcp/storage/local.js')).href);
const { createProject, machineId, resolveInsideState } = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);
const { WORKERS_FILENAME } = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers.js')).href);
const usage = await import(pathToFileURL(path.join(ROOT, 'src/brain/mcp-usage.js')).href);
const { writerDefinitions } = await import(pathToFileURL(path.join(ROOT, 'scripts/build-cloud.mjs')).href);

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

function makeDomain(name, { readonly = false } = {}) {
  const dir = path.join(domainsDir, name);
  fs.mkdirSync(path.join(dir, 'wiki'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), readonly ? `---\nreadonly: true\n---\n# ${name}\n` : `# ${name}\n`, 'utf8');
  return dir;
}

function snapshotTree(dir) {
  const out = new Map();
  const walk = (cur) => {
    if (!fs.existsSync(cur)) return;
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const abs = path.join(cur, ent.name);
      const rel = path.relative(dir, abs);
      if (ent.isDirectory()) walk(abs);
      else if (ent.isFile()) {
        out.set(rel, createHash('sha256').update(fs.readFileSync(abs)).digest('hex'));
      }
    }
  };
  walk(dir);
  return out;
}

const LOG = paths.getMcpUsageLogPath();
const clearLog = () => {
  for (const f of [LOG, `${LOG}.1`]) { try { fs.rmSync(f, { force: true }); } catch { /* absent */ } }
  usage.__clearUsageCache();
};
const settle = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const readToolLines = () => {
  if (!fs.existsSync(LOG)) return [];
  return fs.readFileSync(LOG, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l))
    .filter((r) => r.ev !== 'session');
};

const storage = createStorageAdapter({ domainsPath: domainsDir });
const handlers = new Map();
registerTools({ setRequestHandler: (schema, fn) => handlers.set(schema, fn) }, storage);
const dispatch = handlers.get(CallToolRequestSchema);
async function callTool(name, args) {
  const res = await dispatch({ params: { name, arguments: args } });
  const text = res?.content?.[0]?.text || '';
  return { raw: res, json: JSON.parse(text) };
}

makeDomain('projects');
makeDomain('ro-domain', { readonly: true });
makeDomain('shared-team', { readonly: true });
await createProject('projects', 'alpha');
await createProject('projects', 'fresh');
const ownMachine = machineId();

// ═══════════════════════════════════════════════════════════════════════════
section('§1  Schema, §6 tool texts, 3,800 B ceiling & phone exclusion');
// ═══════════════════════════════════════════════════════════════════════════

{
  const props = saveWorkingStateDefinition.inputSchema.properties;
  ok('workers' in props, 'save_working_state schema has `workers`');
  ok('plans' in props, 'save_working_state schema has `plans`');
  ok(Array.isArray(saveWorkingStateDefinition.inputSchema.required)
    && saveWorkingStateDefinition.inputSchema.required.includes('headline'),
    '`headline` stays required in the schema');

  const expectedWorkersDesc =
    'Agents you handed work to: {id, state, harness, model?, where, task?, link?, at?, pass?}; state sent|started|working|finished|failed|stopped; pass? see skill; model? a model id; where here|cloud|a computer name. Tell each start and end. With headline "" only `workers` and `plans` are kept and the handoff stays as it is.';
  const expectedPlansDesc =
    'Percent LEFT of each plan, never used: {harness, plan?, five_hour_left?, week_left?, five_hour_reset?, week_reset?}, ISO times. Never estimate.';
  eq(props.workers.description, expectedWorkersDesc, '`workers` description matches §6');
  eq(props.plans.description, expectedPlansDesc, '`plans` description matches §6');
  ok(!/\bworks\b/i.test(props.workers.description) && !/\bworks\b/i.test(props.plans.description),
    'neither tool description promises a "works" word');

  const defBytes = Buffer.byteLength(JSON.stringify(saveWorkingStateDefinition), 'utf8');
  ok(defBytes > 3200 && defBytes < 3800,
    `save_working_state definition is ${defBytes} B (< 3,800 B ceiling)`);

  const cloudWriters = await writerDefinitions();
  const cloudSave = cloudWriters.find((d) => d.name === 'save_working_state');
  ok(!!cloudSave, 'phone server writerDefinitions includes save_working_state');
  ok(!('workers' in (cloudSave?.inputSchema?.properties || {})),
    'phone server save_working_state does NOT get `workers`');
  ok(!('plans' in (cloudSave?.inputSchema?.properties || {})),
    'phone server save_working_state does NOT get `plans`');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  Small report: empty & missing headline, byte-identical handoff, room, usage log');
// ═══════════════════════════════════════════════════════════════════════════

{
  // Before any handoff exists in scope: small report is refused.
  clearLog();
  const noHandoff = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: '',
    workers: [{ id: 'w-init', state: 'started', harness: 'antigravity', where: 'here' }],
  });
  eq(noHandoff.json.ok, false, 'small report before first handoff is refused');
  eq(noHandoff.json.reason, 'missing-handoff', 'refusal reason is missing-handoff');
  ok(/Save your handoff once, then report workers/i.test(noHandoff.json.error), 'refusal names the remedy');
  await settle();
  const logBefore = readToolLines();
  eq(logBefore.length, 1, 'refused small report logged once');
  eq(logBefore[0].refused, true, 'refused small report logged refused:true');
  ok(!('small' in logBefore[0]), 'refused small report does NOT carry `small`');

  // Make a real initial handoff save (normal behaviour unchanged).
  clearLog();
  const initial = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Initial alpha handoff',
    now_state: 'Ready to hand out workers.',
    next_steps: ['Launch diagram worker'],
  });
  eq(initial.json.ok, true, 'initial handoff save succeeded');
  ok(!('workers_written' in initial.json), 'normal save without workers/plans omits workers_written');
  ok(!('plans_written' in initial.json), 'normal save without workers/plans omits plans_written');
  ok(!('small_report' in initial.json), 'normal save omits small_report');
  await settle();
  const logInit = readToolLines();
  eq(logInit.length, 1, 'initial save logged');
  eq(logInit[0].ok, true, 'initial save ok:true');
  ok(!('small' in logInit[0]), 'normal save has no `small` key in usage log');

  // Snapshot every file in domains/projects before small reports.
  const domRoot = path.join(domainsDir, 'projects');
  const beforeSnap = snapshotTree(domRoot);
  const workersRel = path.join('state', 'alpha', 'claude-code', ownMachine, WORKERS_FILENAME);
  ok(!beforeSnap.has(workersRel), 'workers.json does not exist before first report');

  // Small report with empty headline: "".
  clearLog();
  const small1 = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: '',
    workers: [{
      id: 'home-diagram',
      state: 'started',
      harness: 'antigravity',
      model: 'gemini-4-neon-medium',
      where: 'here',
      task: 'T-004',
      link: 'https://claude.ai/code/session_abc123?utm=1#top',
    }],
    plans: [{ harness: 'claude-code', plan: 'Max', week_left: 42 }],
  });
  eq(small1.json.ok, true, 'small report with headline "" succeeded');
  eq(small1.json.small_report, true, 'reply marks small_report: true');
  eq(small1.json.written, true, 'reply marks written: true');
  eq(small1.json.workers_written?.started, 1, 'workers_written.started is 1');
  eq(small1.json.workers_written?.open, 1, 'workers_written.open is 1');
  eq(small1.json.plans_written, 1, 'plans_written is 1');
  ok(small1.json.report.includes('Your handoff was not changed.'),
    'small report reply says "Your handoff was not changed."');

  // Verify ONLY workers.json changed; every other file is byte-identical.
  const afterSnap1 = snapshotTree(domRoot);
  ok(afterSnap1.has(workersRel), 'workers.json was created');
  for (const [rel, hash] of beforeSnap) {
    eq(afterSnap1.get(rel), hash, `unchanged after small report: ${rel}`);
  }
  const newFiles = [...afterSnap1.keys()].filter((k) => !beforeSnap.has(k));
  eq(newFiles.join(','), workersRel, 'ONLY workers.json was added (no previous.md, no extra journal/handoff/audit)');

  // Inspect workers.json contents including stamped `room`.
  const wAbs = resolveInsideState('projects', `alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  const wData = JSON.parse(fs.readFileSync(wAbs, 'utf8'));
  eq(wData.v, 1, 'workers.json v is 1');
  eq(wData.workers.length, 1, 'workers.json holds 1 worker');
  eq(wData.workers[0].id, 'home-diagram', 'worker id stored');
  eq(wData.workers[0].link, 'https://claude.ai/code/session_abc123', 'link cleaned');
  eq(wData.plans.length, 1, 'workers.json holds 1 plan');
  eq(wData.plans[0].week_left, 42, 'plan week_left stored');
  ok(wData.room && Number.isInteger(wData.room.cores) && wData.room.cores >= 1 && wData.room.memGB > 0 && typeof wData.room.at === 'string',
    'MCP stamped `room` snapshot in the same write');

  // Check usage log for `small: true`.
  await settle();
  const logSmall1 = readToolLines();
  eq(logSmall1.length, 1, 'small report logged once');
  eq(logSmall1[0].tool, 'save_working_state', 'usage log tool is save_working_state');
  eq(logSmall1[0].ok, true, 'usage log ok:true');
  eq(logSmall1[0].refused, false, 'usage log refused:false');
  eq(logSmall1[0].small, true, 'usage log carries small:true');
  ok(Buffer.byteLength(JSON.stringify(logSmall1[0]), 'utf8') < usage.MAX_LINE_BYTES,
    'small report usage line is under MAX_LINE_BYTES');

  // Small report with MISSING headline (omitted key).
  clearLog();
  const small2 = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    workers: [{ id: 'home-diagram', state: 'finished' }],
  });
  eq(small2.json.ok, true, 'small report with missing headline succeeded');
  eq(small2.json.workers_written?.ended, 1, 'workers_written.ended is 1');
  eq(small2.json.workers_written?.open, 0, 'workers_written.open is 0');
  ok(small2.json.report.includes('Your handoff was not changed.'),
    'missing-headline small report says "Your handoff was not changed."');

  const afterSnap2 = snapshotTree(domRoot);
  for (const [rel, hash] of beforeSnap) {
    eq(afterSnap2.get(rel), hash, `still byte-identical after missing-headline small report: ${rel}`);
  }
  await settle();
  const logSmall2 = readToolLines();
  eq(logSmall2[0]?.small, true, 'missing-headline small report logs small:true');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Refusals on small report: other content, zero valid entries, project/readonly');
// ═══════════════════════════════════════════════════════════════════════════

{
  const wAbs = resolveInsideState('projects', `alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  const wBefore = fs.readFileSync(wAbs, 'utf8');

  const extraFields = [
    { now_state: 'Should be refused without headline' },
    { nowState: 'camelCase should also be refused without headline' },
    { next_steps: ['One step'] },
    { nextSteps: ['One camelCase step'] },
    { decisions: ['A decision'] },
    { traps: ['A trap'] },
    { open_questions: ['A question'] },
    { observations: [{ statement: 'An obs' }] },
    { tasks: [{ id: 'T-001', state: 'in-progress' }] },
    { foundations_read: { 'spec.md': 'abc' } },
    { replace: true },
    { repo_root: tmpBase },
  ];
  for (const extra of extraFields) {
    clearLog();
    const key = Object.keys(extra)[0];
    const r = await callTool('save_working_state', {
      project: 'alpha',
      domain: 'projects',
      scope: 'claude-code',
      harness: 'claude-code',
      headline: '',
      workers: [{ id: 'w-refused', state: 'started', where: 'here' }],
      ...extra,
    });
    eq(r.json.ok, false, `empty headline + ${key} is refused`);
    ok(/headline is required/i.test(r.json.error), `empty headline + ${key} says headline is required`);
    await settle();
    const lines = readToolLines();
    eq(lines[0]?.refused, true, `empty headline + ${key} logged as refused`);
    ok(!('small' in (lines[0] || {})), `empty headline + ${key} does NOT log small:true`);
  }

  // Zero valid entries with empty headline -> refused.
  for (const [label, payload] of [
    ['empty workers array', { workers: [] }],
    ['non-array workers', { workers: 'not-a-list' }],
    ['invalid worker entry', { workers: [{ id: 'BAD ID', state: 'started' }] }],
    ['invalid plan entry', { plans: [{ harness: 'not-a-harness', week_left: 50 }] }],
    ['plan without percentage', { plans: [{ harness: 'claude-code', plan: 'Max' }] }],
  ]) {
    clearLog();
    const r = await callTool('save_working_state', {
      project: 'alpha',
      domain: 'projects',
      scope: 'claude-code',
      harness: 'claude-code',
      headline: '',
      ...payload,
    });
    eq(r.json.ok, false, `empty headline + ${label} is refused`);
    await settle();
    ok(!('small' in (readToolLines()[0] || {})), `refused (${label}) does NOT log small:true`);
  }

  eq(fs.readFileSync(wAbs, 'utf8'), wBefore, 'none of the refused small reports changed workers.json');

  // Unknown project, readonly domain, shared-* mirror all refused on small report too.
  for (const [label, target] of [
    ['unknown project', { project: 'no-such-project', domain: 'projects' }],
    ['readonly domain', { project: 'ro-domain', domain: 'ro-domain' }],
    ['shared-* mirror', { project: 'shared-team', domain: 'shared-team' }],
  ]) {
    clearLog();
    const r = await callTool('save_working_state', {
      ...target,
      scope: 'claude-code',
      harness: 'claude-code',
      headline: '',
      workers: [{ id: 'w-x', state: 'started', where: 'here' }],
    });
    eq(r.json.ok, false, `small report to ${label} is refused`);
    await settle();
    ok(!('small' in (readToolLines()[0] || {})), `refused small report (${label}) does NOT log small:true`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  Full save with workers/plans & failed workers.json never fails the save');
// ═══════════════════════════════════════════════════════════════════════════

{
  clearLog();
  const full = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Second alpha handoff with worker update',
    now_state: 'Dispatched worker two.',
    workers: [{ id: 'worker-two', state: 'started', harness: 'codex', where: 'cloud' }],
    plans: [{ harness: 'codex', plan: 'Pro', five_hour_left: 75 }],
  });
  eq(full.json.ok, true, 'full save with workers/plans succeeded');
  ok(!('small_report' in full.json), 'full save omits small_report');
  eq(full.json.workers_written?.started, 1, 'full save returns workers_written');
  eq(full.json.plans_written, 1, 'full save returns plans_written');
  await settle();
  const lines = readToolLines();
  eq(lines.length, 1, 'full save logged once');
  eq(lines[0].ok, true, 'full save logged ok:true');
  ok(!('small' in lines[0]), 'full save with workers/plans does NOT log small:true');

  // Full save with clean handoff + dropped worker entry: notes_meaning & report reflect the drop truthfully.
  const droppedWorkerFull = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Clean handoff with dropped worker',
    now_state: 'Clean body.',
    workers: [
      { id: 'BAD ID', state: 'started', where: 'here' },
      { id: 'good-worker', state: 'started', where: 'here', link: 'https://evil.example/code/session_1' },
    ],
  });
  eq(droppedWorkerFull.json.ok, true, 'full save with dropped worker/link succeeded');
  eq(droppedWorkerFull.json.save_kind, 'trimmed', 'dropped worker/link sets save_kind to trimmed');
  ok(!/every field was stored exactly/i.test(droppedWorkerFull.json.notes_meaning)
    && !/nothing was dropped/i.test(droppedWorkerFull.json.notes_meaning),
    'dropped worker/link notes_meaning never claims nothing was dropped or stored exactly');
  ok(/DROPPED or TRUNCATED/i.test(droppedWorkerFull.json.notes_meaning),
    'dropped worker/link notes_meaning says workers/plans input was dropped or truncated');
  ok(!/nothing was dropped/i.test(droppedWorkerFull.json.report)
    && /dropped or truncated/i.test(droppedWorkerFull.json.report),
    'dropped worker/link report says workers/plans input was dropped or truncated');

  // Full save with clean handoff + non-loss worker normalisation (out-of-range `at`): truthful notes_meaning.
  const normWorkerFull = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Clean handoff with normalised worker time',
    now_state: 'Clean body.',
    workers: [{ id: 'good-worker', state: 'working', at: '2020-01-01T00:00:00.000Z' }],
  });
  eq(normWorkerFull.json.ok, true, 'full save with normalised worker time succeeded');
  eq(normWorkerFull.json.save_kind, 'noted', 'normalised worker time sets save_kind to noted');
  ok(!/every field was stored exactly/i.test(normWorkerFull.json.notes_meaning),
    'normalised worker time notes_meaning does not say every field was stored exactly');

  // Plant a newer-format workers.json (v: 99).
  const wAbs = resolveInsideState('projects', `alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  const newerBody = JSON.stringify({ v: 99, saved: '2026-12-29T12:00:00.000Z', workers: [], plans: [] }) + '\n';
  fs.writeFileSync(wAbs, newerBody, 'utf8');

  // Small report against v: 99 is refused and never overwrites.
  const newerSmall = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: '',
    workers: [{ id: 'w-new', state: 'started', where: 'here' }],
  });
  eq(newerSmall.json.ok, false, 'small report refuses newer-format workers.json');
  ok(/newer Curator/i.test(newerSmall.json.error), 'refusal says written by a newer Curator');
  eq(fs.readFileSync(wAbs, 'utf8'), newerBody, 'newer-format workers.json untouched after small report');

  // Full save against v: 99 STILL SUCCEEDS and reports the failed workers.json truthfully.
  const newerFull = await callTool('save_working_state', {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Third alpha handoff despite newer workers.json',
    now_state: 'Handoff must still save.',
    workers: [{ id: 'w-new', state: 'started', where: 'here' }],
  });
  eq(newerFull.json.ok, true, 'full save STILL succeeds when workers.json fails (newer format)');
  ok(newerFull.json.notes.some((n) => /newer Curator/i.test(n)),
    'failed workers.json is reported in `notes`');
  ok(!('workers_written' in newerFull.json), 'failed workers.json omits workers_written');
  eq(fs.readFileSync(wAbs, 'utf8'), newerBody, 'newer-format workers.json still untouched after full save');
  eq(newerFull.json.save_kind, 'trimmed', 'failed workers.json sets save_kind to trimmed (not complete)');
  ok(!/every field was stored exactly/i.test(newerFull.json.notes_meaning)
    && !/nothing was dropped/i.test(newerFull.json.notes_meaning),
    'failed workers.json notes_meaning does not claim everything was stored or nothing dropped');
  ok(/workers\.json was NOT updated/i.test(newerFull.json.notes_meaning),
    'failed workers.json notes_meaning says workers.json was NOT updated');
  ok(!/nothing was dropped/i.test(newerFull.json.report)
    && /workers\.json was not updated/i.test(newerFull.json.report),
    'failed workers.json report says workers.json was not updated and never claims nothing dropped');

  // Full save with 20 distinct handoff notes (filling MAX_NOTES) + failed workers.json: failure note is NOT cut off.
  const noisyHandoff = {
    project: 'alpha',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'A'.repeat(240),
    now_state: 'Filling handoff notes to MAX_NOTES.',
    next_steps: Array.from({ length: 10 }, (_, i) => `step-${i}-${'x'.repeat(605 + i)}`),
    decisions: Array.from({ length: 10 }, (_, i) => `dec-${i}-${'y'.repeat(605 + i)}`),
    traps: Array.from({ length: 10 }, (_, i) => `trap-${i}-${'z'.repeat(605 + i)}`),
  };
  const noisyFailed = await callTool('save_working_state', {
    ...noisyHandoff,
    workers: [{ id: 'w-under-max', state: 'started', where: 'here' }],
  });
  eq(noisyFailed.json.ok, true, 'noisy full save with failed workers.json still succeeds');
  ok(noisyFailed.json.notes.length > 20, 'noisy full save retains worker failure note beyond MAX_NOTES handoff cap');
  ok(noisyFailed.json.notes.some((n) => /workers\.json was not updated/i.test(n) && /newer Curator/i.test(n)),
    'failed workers.json note survives even when handoff notes fill MAX_NOTES');
  ok(/workers\.json was NOT updated/i.test(noisyFailed.json.notes_meaning),
    'noisy full save notes_meaning still discloses failed workers.json');
  ok(/workers\.json was not updated/i.test(noisyFailed.json.report),
    'noisy full save report still discloses failed workers.json');

  // Remove v: 99 so the next noisy full save tests >20 worker notes.
  fs.rmSync(wAbs, { force: true });

  // Full save with 20 handoff notes + >20 worker notes: worker notes are not cut by handoff cap, and >20 worker cap is disclosed.
  const manyBadWorkers = Array.from({ length: 20 }, (_, i) => ({
    id: `bad-${i}`,
    state: 'started',
    link: 'https://evil.example/code/session_1',
    task: 'NOT-A-TASK',
  }));
  const noisyManyWorkers = await callTool('save_working_state', {
    ...noisyHandoff,
    workers: manyBadWorkers,
  });
  eq(noisyManyWorkers.json.ok, true, 'noisy full save with >20 worker notes succeeded');
  ok(noisyManyWorkers.json.notes.some((n) => /^workers\[bad-0\]:/.test(n)),
    'worker notes survive even when handoff notes fill MAX_NOTES');
  ok(noisyManyWorkers.json.notes.some((n) => /^workers\/plans: \d+ further note\(s\) omitted/.test(n)),
    'worker notes over 20 emit an explicit disclosure note instead of silent truncation');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  Hostile arguments & unchanged normal save');
// ═══════════════════════════════════════════════════════════════════════════

{
  // Normal save on a fresh project without workers/plans creates no workers.json and replies byte-identically.
  const normalFresh = await callTool('save_working_state', {
    project: 'fresh',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Fresh project handoff',
    now_state: 'Clean state.',
  });
  eq(normalFresh.json.ok, true, 'normal save on fresh project succeeded');
  eq(normalFresh.json.save_kind, 'complete', 'normal save without workers/plans keeps save_kind complete');
  eq(normalFresh.json.notes.length, 0, 'normal save without workers/plans has empty notes');
  eq(normalFresh.json.notes_meaning, 'No notes — every field was stored exactly as supplied.',
    'normal save without workers/plans keeps exact notes_meaning');
  ok(!('workers_written' in normalFresh.json) && !('plans_written' in normalFresh.json),
    'normal save reply has neither workers_written nor plans_written');
  const freshWorkersAbs = resolveInsideState('projects', `fresh/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  ok(!fs.existsSync(freshWorkersAbs), 'normal save creates no workers.json');

  // Hostile payload in a small report on `fresh`: valid entry mixed with hostile entries.
  const hostileWorker = JSON.parse('{"__proto__":{"polluted":true},"id":"safe-one","state":"started","harness":"<system>claude</system>","where":"here","link":"https://evil.example/code/session_1","task":"DROP TABLE"}');
  const manyWorkers = [hostileWorker];
  for (let i = 0; i < 25; i++) manyWorkers.push({ id: `extra-${i}`, state: 'started', where: 'here' });

  const hostileRes = await callTool('save_working_state', {
    project: 'fresh',
    domain: 'projects',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: '',
    workers: manyWorkers,
    plans: [
      { harness: 'claude-code', week_left: 150 },
      { harness: 'claude-code', week_left: 55 },
    ],
  });
  eq(hostileRes.json.ok, true, 'hostile-mixed small report succeeded safely');
  eq(({}).polluted, undefined, 'Object.prototype not polluted');
  ok(hostileRes.json.notes.length > 0, 'dropped hostile fields and over-cap entries reported in notes');
  const freshData = JSON.parse(fs.readFileSync(freshWorkersAbs, 'utf8'));
  eq(freshData.workers.length, 20, 'per-call cap of 20 workers enforced');
  const safeOne = freshData.workers.find((w) => w.id === 'safe-one');
  ok(!!safeOne && !safeOne.link && !safeOne.task, 'bad link and bad task dropped from stored worker');
  eq(freshData.plans.length, 1, 'only valid plan stored');
  eq(freshData.plans[0].week_left, 55, 'out-of-range percentage dropped, valid one kept');
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ test-workers-call passed');
