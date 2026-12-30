/**
 * test-workers-file.js — OFFLINE suite guarding src/brain/workers-file.js (v4.26.0, W2).
 *
 *   §1  Module hygiene (no stdout/console) & Backup / fast-lane path compatibility
 *   §2  Write/read round-trip (default & named project) and little writing
 *   §3  Refusals: missing handoff, shared-* / readonly, path traversal, other machine,
 *       reserved scopes, deleted/trashed project (never recreated)
 *   §4  Newer format (v > 1), damaged & oversize (>32 KB) files, backup failure,
 *       unreadable file (EACCES / non-file never overwritten)
 *   §5  Symlink defenses on read, write, and .unreadable backup (outside & inside state/)
 *   §6  Fast lane dual-source read: equal journal picks later `saved`, folder wins when newer,
 *       hidden pair stays hidden (laneResolveRead unchanged)
 *   §7  Project rename and trash take workers.json along
 *   §8  Two real child processes racing (two MCP windows, 15 rounds each = 30 workers, zero loss)
 */

import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-workers-file-')));
const userDataDir = path.join(tmpBase, 'user-data');
const domainsDir = path.join(tmpBase, 'domains');
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(domainsDir, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = userDataDir;
process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;

const { __setDomainsDirOverride } = await import(pathToFileURL(path.join(ROOT, 'src/brain/config.js')).href);
__setDomainsDirOverride(domainsDir);

const {
  readWorkersFile,
  writeWorkersFile,
  workersLockPath,
  WORKERS_UNREADABLE_FILENAME,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers-file.js')).href);

const {
  WORKERS_FILENAME,
  MAX_WORKERS_FILE_BYTES,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers.js')).href);

const {
  saveWorkingState,
  createProject,
  renameProject,
  deleteProject,
  machineId,
  resolveInsideState,
  CURRENT_FILENAME,
  JOURNAL_FILENAME,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);

const { parseLanePath } = await import(pathToFileURL(path.join(ROOT, 'src/brain/lane.js')).href);
const {
  laneResolveRead,
  laneCacheDir,
  LANE_INDEX_FILE,
  LANE_INDEX_VERSION,
  recordStateDeletion,
  __resetLaneViewForTest,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/lane-read.js')).href);
const { isCredentialPath, isMachineLocal, isKeptHere } = await import(pathToFileURL(path.join(ROOT, 'src/brain/sync-safety.js')).href);
const { settleFormerNames } = await import(pathToFileURL(path.join(ROOT, 'src/brain/project-names.js')).href);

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
  const content = readonly
    ? `---\nreadonly: true\n---\n# ${name}\n`
    : `# ${name}\n`;
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), content, 'utf8');
  return dir;
}

const MIN = 60 * 1000;
const T0 = Date.parse('2026-12-29T10:00:00.000Z');
const ownMachine = machineId();

// ═══════════════════════════════════════════════════════════════════════════
section('§1  Module hygiene & Backup / fast-lane path compatibility');
// ═══════════════════════════════════════════════════════════════════════════

{
  const src = fs.readFileSync(path.join(ROOT, 'src/brain/workers-file.js'), 'utf8');
  ok(!/\bconsole\.(?:log|warn|error|info|debug)\b/.test(src), 'workers-file.js has no console calls');
  ok(!/\bprocess\.stdout\b/.test(src), 'workers-file.js never touches process.stdout');

  const relNamed = `projects/state/alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`;
  const relDefault = `projects/state/claude-code/${ownMachine}/${WORKERS_FILENAME}`;
  const relShared = `shared-team/state/claude-code/${ownMachine}/${WORKERS_FILENAME}`;

  const pNamed = parseLanePath(relNamed);
  ok(pNamed !== null && pNamed.file === WORKERS_FILENAME && pNamed.prefix === 'alpha/', 'parseLanePath accepts named-project workers.json');
  const pDefault = parseLanePath(relDefault);
  ok(pDefault !== null && pDefault.file === WORKERS_FILENAME && pDefault.prefix === '', 'parseLanePath accepts default-project workers.json');
  eq(parseLanePath(relShared), null, 'parseLanePath rejects shared-* workers.json');

  eq(isCredentialPath(relNamed), false, 'Backup does not treat workers.json as a credential');
  eq(isMachineLocal(relNamed), false, 'Backup does not treat workers.json as machine-local');
  eq(isKeptHere(relNamed), false, 'Backup does not treat workers.json as kept-here');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  Write/read round-trip & little writing');
// ═══════════════════════════════════════════════════════════════════════════

makeDomain('projects');
const cpAlpha = await createProject('projects', 'alpha');
ok(cpAlpha.ok === true, 'created named project alpha');

const saveAlpha = await saveWorkingState('projects', {
  project: 'alpha',
  scope: 'claude-code',
  harness: 'claude-code',
  headline: 'Initial alpha handoff',
  nowState: 'Ready to dispatch workers.',
});
ok(saveAlpha.ok === true, 'saved handoff for alpha/claude-code');

const saveDefault = await saveWorkingState('projects', {
  scope: 'claude-code',
  harness: 'claude-code',
  headline: 'Initial default-project handoff',
  nowState: 'Ready on default project.',
});
ok(saveDefault.ok === true, 'saved handoff for default project');

{
  const w1 = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    workers: [
      { id: 'home-diagram', state: 'started', harness: 'antigravity', model: 'gemini-4-neon-medium', where: 'here', task: 'T-004' },
    ],
    plans: [
      { harness: 'claude-code', plan: 'Max', week_left: 42 },
    ],
    room: { cores: 14, memGB: 38, load: 2.8, memFreeGB: 18, at: new Date(T0).toISOString() },
  }, { nowMs: T0 });
  ok(w1.ok === true && w1.written === true, 'initial write succeeds');
  eq(w1.workers_written.started, 1, 'workers_written.started is 1');
  eq(w1.plans_written, 1, 'plans_written is 1');

  const r1 = await readWorkersFile('projects', { project: 'alpha', scope: 'claude-code' });
  ok(r1.ok === true && r1.present === true, 'readWorkersFile finds written file');
  eq(r1.source, 'folder', 'read source is folder');
  eq(r1.file.workers.length, 1, 'read back 1 worker');
  eq(r1.file.workers[0].id, 'home-diagram', 'worker id preserved');
  eq(r1.file.plans.length, 1, 'read back 1 plan');
  eq(r1.file.room.cores, 14, 'room snapshot preserved');

  // Little writing: `working` within 5 minutes with no new fields writes nothing.
  const fileAbs = resolveInsideState('projects', `alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  const beforeBytes = fs.readFileSync(fileAbs, 'utf8');
  const beforeStat = fs.statSync(fileAbs);
  const wQuiet = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    workers: [{ id: 'home-diagram', state: 'working' }],
  }, { nowMs: T0 + 2 * MIN });
  ok(wQuiet.ok === true && wQuiet.written === false, 'little writing returns ok:true, written:false');
  eq(fs.readFileSync(fileAbs, 'utf8'), beforeBytes, 'little writing leaves file bytes untouched');
  eq(fs.statSync(fileAbs).ino, beforeStat.ino, 'little writing does not replace file inode');

  // Default project write & read
  const wDef = await writeWorkersFile('projects', {
    scope: 'claude-code',
    workers: [{ id: 'def-w1', state: 'started', where: 'cloud' }],
  }, { nowMs: T0 });
  ok(wDef.ok === true && wDef.written === true, 'default-project write succeeds');
  const rDef = await readWorkersFile('projects', { scope: 'claude-code' });
  ok(rDef.ok === true && rDef.present === true && rDef.file.workers[0].id === 'def-w1', 'default-project read succeeds');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Refusals: missing handoff, shared-*, traversal, other machine, deleted project');
// ═══════════════════════════════════════════════════════════════════════════

{
  // Missing handoff
  const rMiss = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'no-handoff-yet',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rMiss.ok, false, 'missing handoff refused');
  eq(rMiss.reason, 'missing-handoff', 'missing handoff reason');
  eq(rMiss.message, 'Save your handoff once, then report workers.', 'exact missing-handoff sentence');
  ok(!fs.existsSync(path.join(domainsDir, 'projects', 'state', 'alpha', 'no-handoff-yet')), 'missing handoff creates no folder');

  // Read-only shared-* copy (with readonly: true)
  makeDomain('shared-team', { readonly: true });
  fs.mkdirSync(path.join(domainsDir, 'shared-team', 'state', 'main', ownMachine), { recursive: true });
  fs.writeFileSync(path.join(domainsDir, 'shared-team', 'state', 'main', ownMachine, CURRENT_FILENAME), '# handoff\n');
  const rRo = await writeWorkersFile('shared-team', {
    scope: 'main',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rRo.ok, false, 'readonly shared-* refused');
  eq(rRo.reason, 'readonly', 'readonly reason');

  // shared-* even without readonly frontmatter
  makeDomain('shared-plain', { readonly: false });
  fs.mkdirSync(path.join(domainsDir, 'shared-plain', 'state', 'main', ownMachine), { recursive: true });
  fs.writeFileSync(path.join(domainsDir, 'shared-plain', 'state', 'main', ownMachine, CURRENT_FILENAME), '# handoff\n');
  const rSharedPlain = await writeWorkersFile('shared-plain', {
    scope: 'main',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rSharedPlain.ok, false, 'shared-* prefix refused even without frontmatter');
  eq(rSharedPlain.reason, 'readonly', 'shared-* prefix returns readonly');

  // Path traversal
  for (const [label, fn] of [
    ['write traversal domain', () => writeWorkersFile('../escape', { scope: 'main', workers: [{ id: 'w1', state: 'started' }] })],
    ['write traversal project', () => writeWorkersFile('projects', { project: '../escape', scope: 'main', workers: [{ id: 'w1', state: 'started' }] })],
    ['read traversal domain', () => readWorkersFile('../escape', { scope: 'main' })],
    ['read traversal project', () => readWorkersFile('projects', { project: '../escape', scope: 'main' })],
    ['read traversal scope', () => readWorkersFile('projects', { scope: '../escape' })],
    ['read traversal machine', () => readWorkersFile('projects', { scope: 'main', machine: '../escape' })],
  ]) {
    const res = await fn();
    eq(res.ok, false, `${label} refused`);
  }

  // Other machine refused on write
  const rOther = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    machine: 'other-mac-999999',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rOther.ok, false, 'writing for another machine refused');
  eq(rOther.reason, 'not-own-machine', 'other machine reason');

  // Reserved scopes refused
  for (const badScope of ['foundations', 'project.md', 'project.json', 'handoffs']) {
    const rRes = await writeWorkersFile('projects', {
      project: 'alpha',
      scope: badScope,
      workers: [{ id: 'w1', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(rRes.ok, false, `reserved scope "${badScope}" refused`);
    eq(rRes.reason, 'reserved-scope', `reserved scope "${badScope}" reason`);
  }

  // Deleted / trashed project refused and NEVER recreated
  await createProject('projects', 'doomed');
  await saveWorkingState('projects', {
    project: 'doomed',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Before delete',
    nowState: 'About to be trashed.',
  });
  const delDoomed = await deleteProject('projects', 'doomed', { confirm: 'doomed' });
  ok(delDoomed.ok === true, 'trashed project doomed');

  const rTrashedProj = await writeWorkersFile('projects', {
    project: 'doomed',
    scope: 'claude-code',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rTrashedProj.ok, false, 'write to trashed project refused');
  eq(rTrashedProj.reason, 'unknown-state-project', 'trashed project reason');
  ok(!fs.existsSync(path.join(domainsDir, 'projects', 'state', 'doomed')), 'trashed project folder is NEVER recreated');

  const rTrashedScope = await writeWorkersFile('projects', {
    scope: 'doomed',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(rTrashedScope.ok, false, 'default-project scope named after trashed project refused');
  eq(rTrashedScope.reason, 'reserved-scope', 'trashed project name as default scope returns reserved-scope');
  ok(!fs.existsSync(path.join(domainsDir, 'projects', 'state', 'doomed')), 'trashed project folder still absent');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  Newer format, damaged & oversize files, backup failure, unreadable');
// ═══════════════════════════════════════════════════════════════════════════

{
  await createProject('projects', 'edge-cases');
  await saveWorkingState('projects', {
    project: 'edge-cases',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Edge cases handoff',
    nowState: 'Testing newer, damaged, oversize, unreadable.',
  });
  const pairDir = resolveInsideState('projects', `edge-cases/claude-code/${ownMachine}`);
  const workersAbs = path.join(pairDir, WORKERS_FILENAME);
  const unreadableAbs = path.join(pairDir, WORKERS_UNREADABLE_FILENAME);

  // 4a. Higher v (v: 2)
  const newerRaw = JSON.stringify({ v: 2, saved: new Date(T0).toISOString(), workers: [], plans: [] });
  fs.writeFileSync(workersAbs, newerRaw, 'utf8');
  const rNewer = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
  ok(rNewer.ok === true && rNewer.present === false && rNewer.newer === true && rNewer.file === null, 'read hides higher-v file and sets newer:true');
  const wNewer = await writeWorkersFile('projects', {
    project: 'edge-cases',
    scope: 'claude-code',
    workers: [{ id: 'w1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  eq(wNewer.ok, false, 'write refuses higher-v file');
  eq(wNewer.reason, 'newer-format', 'higher-v refusal reason');
  ok(wNewer.message.includes('written by a newer Curator'), 'higher-v message says "written by a newer Curator"');
  eq(fs.readFileSync(workersAbs, 'utf8'), newerRaw, 'higher-v file is NEVER overwritten');

  // 4b. Damaged JSON → shown as nothing; next write copies to workers.json.unreadable and starts new
  const damagedRaw = '{not valid json!!!';
  fs.writeFileSync(workersAbs, damagedRaw, 'utf8');
  const rDamaged = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
  ok(rDamaged.ok === true && rDamaged.present === false && rDamaged.damaged === true && rDamaged.file === null, 'damaged file is shown as nothing');
  const wDamaged = await writeWorkersFile('projects', {
    project: 'edge-cases',
    scope: 'claude-code',
    workers: [{ id: 'fresh-1', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  ok(wDamaged.ok === true && wDamaged.written === true && wDamaged.backedUpUnreadable === true, 'next write replaces damaged file after backup');
  eq(fs.readFileSync(unreadableAbs, 'utf8'), damagedRaw, 'damaged bytes copied verbatim to workers.json.unreadable');
  const rFresh = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
  ok(rFresh.present === true && rFresh.file.workers[0].id === 'fresh-1', 'new valid file readable');
  fs.rmSync(unreadableAbs, { force: true });

  // 4c. Oversize (> 32 KB) → shown as nothing; next write copies to workers.json.unreadable
  const bigRaw = JSON.stringify({ v: 1, saved: new Date(T0).toISOString(), workers: [], plans: [], pad: 'x'.repeat(MAX_WORKERS_FILE_BYTES + 1024) });
  fs.writeFileSync(workersAbs, bigRaw, 'utf8');
  const rBig = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
  ok(rBig.ok === true && rBig.present === false && rBig.damaged === true && rBig.file === null, 'oversize (>32 KB) file is shown as nothing');
  const wBig = await writeWorkersFile('projects', {
    project: 'edge-cases',
    scope: 'claude-code',
    workers: [{ id: 'after-big', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  ok(wBig.ok === true && wBig.written === true && wBig.backedUpUnreadable === true, 'next write replaces oversize file after backup');
  eq(fs.readFileSync(unreadableAbs, 'utf8'), bigRaw, 'oversize bytes copied to workers.json.unreadable');
  fs.rmSync(unreadableAbs, { force: true });

  // 4d. Backup cannot be made (directory blocking workers.json.unreadable) → do NOT overwrite!
  fs.writeFileSync(workersAbs, damagedRaw, 'utf8');
  fs.mkdirSync(unreadableAbs);
  try {
    const wNoBackup = await writeWorkersFile('projects', {
      project: 'edge-cases',
      scope: 'claude-code',
      workers: [{ id: 'should-not-write', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(wNoBackup.ok, false, 'write refused when workers.json.unreadable cannot be written');
    eq(wNoBackup.reason, 'backup-failed', 'backup failure reason');
    eq(fs.readFileSync(workersAbs, 'utf8'), damagedRaw, 'damaged workers.json NOT overwritten when backup fails');
  } finally {
    fs.rmSync(unreadableAbs, { recursive: true, force: true });
  }

  // 4e. Unreadable file (EACCES when non-root, plus directory-in-place) → NEVER overwritten
  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    const secretRaw = JSON.stringify({ v: 1, saved: new Date(T0).toISOString(), workers: [], plans: [] });
    fs.writeFileSync(workersAbs, secretRaw, 'utf8');
    fs.chmodSync(workersAbs, 0o000);
    try {
      const rEacces = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
      ok(rEacces.ok === true && rEacces.present === false && rEacces.unreadable === true && rEacces.file === null, 'EACCES file shown as nothing');
      const wEacces = await writeWorkersFile('projects', {
        project: 'edge-cases',
        scope: 'claude-code',
        workers: [{ id: 'nope', state: 'started', where: 'here' }],
      }, { nowMs: T0 });
      eq(wEacces.ok, false, 'EACCES file refused on write');
      eq(wEacces.reason, 'unreadable', 'EACCES refusal reason is unreadable');
      ok(!fs.existsSync(unreadableAbs), 'EACCES file is not copied to .unreadable');
    } finally {
      fs.chmodSync(workersAbs, 0o644);
    }
    eq(fs.readFileSync(workersAbs, 'utf8'), secretRaw, 'EACCES file bytes NEVER overwritten');
  }

  // Directory in place of workers.json (unreadable even as root)
  fs.rmSync(workersAbs, { force: true });
  fs.mkdirSync(workersAbs);
  try {
    const wDir = await writeWorkersFile('projects', {
      project: 'edge-cases',
      scope: 'claude-code',
      workers: [{ id: 'nope-dir', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(wDir.ok, false, 'directory in place of workers.json refused');
    eq(wDir.reason, 'unreadable', 'directory-in-place reason is unreadable');
    ok(fs.lstatSync(workersAbs).isDirectory(), 'directory in place of workers.json untouched');
  } finally {
    fs.rmSync(workersAbs, { recursive: true, force: true });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  Symlink defenses (outside & inside state/, and .unreadable)');
// ═══════════════════════════════════════════════════════════════════════════

{
  const pairDir = resolveInsideState('projects', `edge-cases/claude-code/${ownMachine}`);
  const workersAbs = path.join(pairDir, WORKERS_FILENAME);
  const unreadableAbs = path.join(pairDir, WORKERS_UNREADABLE_FILENAME);

  // 5a. Symlink pointing OUTSIDE domains/
  const outsideFile = path.join(tmpBase, 'outside-workers.json');
  const outsidePayload = JSON.stringify({
    v: 1,
    saved: new Date(T0).toISOString(),
    workers: [{ id: 'leaked', started: new Date(T0).toISOString(), heard: new Date(T0).toISOString(), where: 'here' }],
    plans: [],
  });
  fs.writeFileSync(outsideFile, outsidePayload, 'utf8');
  fs.symlinkSync(outsideFile, workersAbs);
  try {
    const rSymOut = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
    ok(rSymOut.ok === true && rSymOut.present === false && rSymOut.file === null, 'read refuses symlink leaving state/');
    const wSymOut = await writeWorkersFile('projects', {
      project: 'edge-cases',
      scope: 'claude-code',
      workers: [{ id: 'overwrite-attempt', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(wSymOut.ok, false, 'write refuses symlink leaving state/');
    eq(wSymOut.reason, 'unsafe-path', 'symlink outside state/ returns unsafe-path');
    eq(fs.readFileSync(outsideFile, 'utf8'), outsidePayload, 'outside symlink target untouched');
  } finally {
    fs.rmSync(workersAbs, { force: true });
  }

  // 5b. Symlink pointing to ANOTHER file INSIDE state/
  const insideTarget = path.join(pairDir, 'other-file.json');
  fs.writeFileSync(insideTarget, outsidePayload, 'utf8');
  fs.symlinkSync(insideTarget, workersAbs);
  try {
    const rSymIn = await readWorkersFile('projects', { project: 'edge-cases', scope: 'claude-code' });
    ok(rSymIn.ok === true && rSymIn.present === false && rSymIn.file === null, 'read refuses symlink inside state/');
    const wSymIn = await writeWorkersFile('projects', {
      project: 'edge-cases',
      scope: 'claude-code',
      workers: [{ id: 'overwrite-inside', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(wSymIn.ok, false, 'write refuses symlink inside state/');
    eq(wSymIn.reason, 'unsafe-path', 'symlink inside state/ returns unsafe-path');
    eq(fs.readFileSync(insideTarget, 'utf8'), outsidePayload, 'inside symlink target untouched');
  } finally {
    fs.rmSync(workersAbs, { force: true });
    fs.rmSync(insideTarget, { force: true });
  }

  // 5c. Symlink at workers.json.unreadable when workers.json is damaged
  fs.writeFileSync(workersAbs, '{broken', 'utf8');
  fs.symlinkSync(outsideFile, unreadableAbs);
  try {
    const wSymBk = await writeWorkersFile('projects', {
      project: 'edge-cases',
      scope: 'claude-code',
      workers: [{ id: 'bk-sym', state: 'started', where: 'here' }],
    }, { nowMs: T0 });
    eq(wSymBk.ok, false, 'write refuses when workers.json.unreadable is a symlink');
    eq(wSymBk.reason, 'backup-failed', 'symlink at .unreadable returns backup-failed');
    eq(fs.readFileSync(outsideFile, 'utf8'), outsidePayload, 'symlink target of .unreadable untouched');
    eq(fs.readFileSync(workersAbs, 'utf8'), '{broken', 'damaged workers.json untouched when .unreadable is a symlink');
  } finally {
    fs.rmSync(unreadableAbs, { force: true });
    fs.rmSync(workersAbs, { force: true });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  Fast lane dual-source read (equal journal, later saved, hidden)');
// ═══════════════════════════════════════════════════════════════════════════

{
  const remoteMachine = 'mac-mini-112233';
  const scope = 'claude-code';
  const pairRel = `alpha/${scope}/${remoteMachine}`;
  const localPairDir = path.join(domainsDir, 'projects', 'state', 'alpha', scope, remoteMachine);
  fs.mkdirSync(localPairDir, { recursive: true });

  const t0Iso = new Date(T0).toISOString();
  const t1Iso = new Date(T0 + 10 * MIN).toISOString();
  const t2Iso = new Date(T0 + 20 * MIN).toISOString();
  const journalLine = JSON.stringify({ at: t0Iso, scope, machine: remoteMachine, headline: 'Remote save' }) + '\n';
  const journalSha = createHash('sha256').update(journalLine).digest('hex');

  fs.writeFileSync(path.join(localPairDir, CURRENT_FILENAME), '# Remote handoff\n', 'utf8');
  fs.writeFileSync(path.join(localPairDir, JOURNAL_FILENAME), journalLine, 'utf8');

  const cacheRoot = laneCacheDir();
  const lanePairDir = path.join(cacheRoot, remoteMachine, 'projects', 'state', 'alpha', scope, remoteMachine);
  fs.mkdirSync(lanePairDir, { recursive: true });
  fs.writeFileSync(path.join(lanePairDir, CURRENT_FILENAME), '# Remote handoff\n', 'utf8');
  // IDENTICAL journal in both folder and lane!
  fs.writeFileSync(path.join(lanePairDir, JOURNAL_FILENAME), journalLine, 'utf8');

  const folderWorkersOlder = {
    v: 1,
    saved: t0Iso,
    workers: [{ id: 'from-folder', started: t0Iso, heard: t0Iso, where: 'here' }],
    plans: [],
  };
  const laneWorkersNewer = {
    v: 1,
    saved: t1Iso,
    workers: [{ id: 'from-lane', started: t0Iso, heard: t1Iso, where: 'cloud' }],
    plans: [],
  };

  fs.writeFileSync(path.join(localPairDir, WORKERS_FILENAME), JSON.stringify(folderWorkersOlder), 'utf8');
  fs.writeFileSync(path.join(lanePairDir, WORKERS_FILENAME), JSON.stringify(laneWorkersNewer), 'utf8');

  const indexObj = {
    v: LANE_INDEX_VERSION,
    domainsReal: fs.realpathSync.native(path.resolve(domainsDir)),
    own: ownMachine,
    receivedAt: t1Iso,
    machines: {
      [remoteMachine]: { sentAt: t1Iso, receivedAt: t1Iso },
    },
    pairs: {
      [`projects/state/${pairRel}`]: {
        machine: remoteMachine,
        files: [CURRENT_FILENAME, JOURNAL_FILENAME, WORKERS_FILENAME],
        journalSize: Buffer.byteLength(journalLine, 'utf8'),
        journalSha,
        lastAt: t0Iso,
      },
    },
    deletions: [],
  };
  fs.writeFileSync(path.join(cacheRoot, LANE_INDEX_FILE), JSON.stringify(indexObj), 'utf8');
  __resetLaneViewForTest();

  // Prove laneResolveRead itself stays unchanged (chooses folder when journals are equal).
  const localWorkersAbs = resolveInsideState('projects', `${pairRel}/${WORKERS_FILENAME}`);
  const lr = await laneResolveRead('projects', `${pairRel}/${WORKERS_FILENAME}`, localWorkersAbs, ownMachine);
  eq(lr.via, 'folder', 'laneResolveRead itself still chooses folder when journals are equal');

  // 6a. Equal journal + lane has later `saved` → readWorkersFile picks lane!
  const rLane = await readWorkersFile('projects', { project: 'alpha', scope, machine: remoteMachine });
  ok(rLane.ok === true && rLane.present === true, 'readWorkersFile succeeds on equal-journal pair');
  eq(rLane.source, 'lane', 'picks lane copy when lane saved > folder saved despite equal journal');
  eq(rLane.file.workers[0].id, 'from-lane', 'returns lane worker data');

  // 6b. No local workers.json yet, equal journal, lane has workers.json → picks lane!
  fs.rmSync(path.join(localPairDir, WORKERS_FILENAME), { force: true });
  const rLaneOnly = await readWorkersFile('projects', { project: 'alpha', scope, machine: remoteMachine });
  ok(rLaneOnly.ok === true && rLaneOnly.present === true && rLaneOnly.source === 'lane', 'picks lane copy when folder has no workers.json');

  // 6c. Folder has LATER `saved` than lane → picks folder!
  const folderWorkersNewer = {
    v: 1,
    saved: t2Iso,
    workers: [{ id: 'from-folder-newer', started: t0Iso, heard: t2Iso, where: 'here' }],
    plans: [],
  };
  fs.writeFileSync(path.join(localPairDir, WORKERS_FILENAME), JSON.stringify(folderWorkersNewer), 'utf8');
  const rFolder = await readWorkersFile('projects', { project: 'alpha', scope, machine: remoteMachine });
  ok(rFolder.ok === true && rFolder.present === true && rFolder.source === 'folder', 'picks folder copy when folder saved > lane saved');
  eq(rFolder.file.workers[0].id, 'from-folder-newer', 'returns newer folder worker data');

  // 6d. Explicit deletion record hides the pair → stays hidden!
  await recordStateDeletion({ op: 'delete', domain: 'projects', prefix: 'alpha/', scope, at: new Date(T0 + 30 * MIN) });
  __resetLaneViewForTest();
  const rHidden = await readWorkersFile('projects', { project: 'alpha', scope, machine: remoteMachine });
  ok(rHidden.ok === true && rHidden.present === false && rHidden.hidden === true && rHidden.file === null, 'pair hidden by laneResolveRead stays hidden');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  Project rename and trash take workers.json along');
// ═══════════════════════════════════════════════════════════════════════════

{
  await createProject('projects', 'movable');
  await saveWorkingState('projects', {
    project: 'movable',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Movable handoff',
    nowState: 'Testing rename and trash.',
  });
  const wMov = await writeWorkersFile('projects', {
    project: 'movable',
    scope: 'claude-code',
    workers: [{ id: 'carry-me', state: 'started', where: 'here' }],
  }, { nowMs: T0 });
  ok(wMov.ok === true && wMov.written === true, 'wrote workers.json in movable');

  const ren = await renameProject('projects', 'movable', 'moved');
  ok(ren.ok === true, 'renamed project movable -> moved');
  const rMoved = await readWorkersFile('projects', { project: 'moved', scope: 'claude-code' });
  ok(rMoved.ok === true && rMoved.present === true && rMoved.file.workers[0].id === 'carry-me', 'renameProject carried workers.json along');

  const del = await deleteProject('projects', 'moved', { confirm: 'moved' });
  ok(del.ok === true && typeof del.trashPath === 'string', 'deleteProject moved project to Trash');
  const trashedWorkers = path.join(del.trashPath, 'claude-code', ownMachine, WORKERS_FILENAME);
  ok(fs.existsSync(trashedWorkers), 'deleteProject carried workers.json into Trash');
  const parsedTrashed = JSON.parse(fs.readFileSync(trashedWorkers, 'utf8'));
  eq(parsedTrashed.workers[0].id, 'carry-me', 'trashed workers.json preserves worker data');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  Two real child processes racing (two MCP windows, 15 rounds each)');
// ═══════════════════════════════════════════════════════════════════════════

{
  await createProject('projects', 'race-proj');
  await saveWorkingState('projects', {
    project: 'race-proj',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Race test handoff',
    nowState: 'Two windows writing workers.json concurrently.',
  });

  const ROUNDS = 15;
  const workerModUrl = pathToFileURL(path.join(ROOT, 'src/brain/workers-file.js')).href;
  const childCode = `
    const { writeWorkersFile } = await import(${JSON.stringify(workerModUrl)});
    const tag = process.env.RACE_TAG;
    const rounds = Number(process.env.RACE_ROUNDS);
    const baseMs = Number(process.env.RACE_BASE_MS);
    const results = [];
    for (let i = 0; i < rounds; i++) {
      const r = await writeWorkersFile('projects', {
        project: 'race-proj',
        scope: 'claude-code',
        workers: [{ id: tag + '-' + i, state: 'started', harness: 'antigravity', where: 'here' }],
      }, { nowMs: baseMs + i * 1000 });
      results.push({ ok: r.ok, written: r.written, reason: r.reason || null });
    }
    process.stdout.write(JSON.stringify(results));
  `;

  function runChild(tag) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', childCode], {
        env: {
          ...process.env,
          CURATOR_TEST_USER_DATA_DIR: userDataDir,
          CURATOR_TEST_DOMAINS_DIR: domainsDir,
          RACE_TAG: tag,
          RACE_ROUNDS: String(ROUNDS),
          RACE_BASE_MS: String(T0),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) reject(new Error(`child ${tag} exited ${code}: ${err}`));
        else resolve(JSON.parse(out));
      });
    });
  }

  const [resA, resB] = await Promise.all([runChild('win-a'), runChild('win-b')]);
  ok(resA.length === ROUNDS && resA.every((r) => r.ok && r.written), `child A completed all ${ROUNDS} writes cleanly`);
  ok(resB.length === ROUNDS && resB.every((r) => r.ok && r.written), `child B completed all ${ROUNDS} writes cleanly`);

  const finalRead = await readWorkersFile('projects', { project: 'race-proj', scope: 'claude-code' });
  ok(finalRead.ok === true && finalRead.present === true, 'final workers.json is valid and readable after race');
  eq(finalRead.file.workers.length, ROUNDS * 2, `all ${ROUNDS * 2} workers survived concurrent two-process writes`);

  const ids = new Set(finalRead.file.workers.map((w) => w.id));
  let missing = 0;
  for (let i = 0; i < ROUNDS; i++) {
    if (!ids.has(`win-a-${i}`)) missing++;
    if (!ids.has(`win-b-${i}`)) missing++;
  }
  eq(missing, 0, 'zero worker ids lost between the two processes');

  const racePairDir = resolveInsideState('projects', `race-proj/claude-code/${ownMachine}`);
  const racePairReal = fs.realpathSync(racePairDir);
  eq(fs.existsSync(workersLockPath(racePairReal)), false, 'lock file cleaned up after writes');
  const leftoverTmps = fs.readdirSync(racePairDir).filter((n) => n.startsWith('.tmp-'));
  eq(leftoverTmps.length, 0, 'no leftover .tmp-* files in state folder');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  Former-name joinPair preserves later saved / newer-format / unreadable workers.json');
// ═══════════════════════════════════════════════════════════════════════════

{
  await createProject('projects', 'old-join');
  await saveWorkingState('projects', {
    project: 'old-join',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Before rename',
    nowState: 'Initial save before rename.',
  });
  const renJoin = await renameProject('projects', 'old-join', 'new-join');
  ok(renJoin.ok === true, 'renamed old-join -> new-join for joinPair tests');

  const joinMachine = 'join-mac-445566';
  const jLine1 = JSON.stringify({ at: new Date(T0).toISOString(), scope: 'claude-code', machine: joinMachine, headline: 'Save 1' }) + '\n';
  const jLine2 = JSON.stringify({ at: new Date(T0 + 5 * MIN).toISOString(), scope: 'claude-code', machine: joinMachine, headline: 'Save 2' }) + '\n';
  const srcPair = path.join(domainsDir, 'projects', 'state', 'old-join', 'claude-code', joinMachine);
  const dstPair = path.join(domainsDir, 'projects', 'state', 'new-join', 'claude-code', joinMachine);

  function seedJoinPair({ srcJournal, dstJournal, srcWorkersRaw, dstWorkersRaw }) {
    fs.rmSync(path.join(domainsDir, 'projects', 'state', 'old-join'), { recursive: true, force: true });
    fs.rmSync(dstPair, { recursive: true, force: true });
    fs.mkdirSync(srcPair, { recursive: true });
    fs.mkdirSync(dstPair, { recursive: true });
    fs.writeFileSync(path.join(srcPair, CURRENT_FILENAME), '# src handoff\n', 'utf8');
    fs.writeFileSync(path.join(dstPair, CURRENT_FILENAME), '# dst handoff\n', 'utf8');
    fs.writeFileSync(path.join(srcPair, JOURNAL_FILENAME), srcJournal, 'utf8');
    fs.writeFileSync(path.join(dstPair, JOURNAL_FILENAME), dstJournal, 'utf8');
    if (srcWorkersRaw !== undefined) fs.writeFileSync(path.join(srcPair, WORKERS_FILENAME), srcWorkersRaw, 'utf8');
    if (dstWorkersRaw !== undefined) fs.writeFileSync(path.join(dstPair, WORKERS_FILENAME), dstWorkersRaw, 'utf8');
  }

  const mkWorkers = (id, savedMs) => JSON.stringify({
    v: 1,
    saved: new Date(savedMs).toISOString(),
    workers: [{ id, started: new Date(T0).toISOString(), heard: new Date(savedMs).toISOString(), where: 'here' }],
    plans: [],
  });

  // 9a. Branch 1 (src journal longer): dst workers.json has LATER saved -> dst workers.json survives
  seedJoinPair({
    srcJournal: jLine1 + jLine2,
    dstJournal: jLine1,
    srcWorkersRaw: mkWorkers('src-older', T0 + 10 * MIN),
    dstWorkersRaw: mkWorkers('dst-newer', T0 + 20 * MIN),
  });
  await settleFormerNames();
  const after9a = JSON.parse(fs.readFileSync(path.join(dstPair, WORKERS_FILENAME), 'utf8'));
  eq(after9a.workers[0].id, 'dst-newer', 'joinPair (src journal longer): later saved in dst survives');

  // 9b. Branch 2 (dst journal longer, src folder deleted): src workers.json has LATER saved -> src workers.json survives
  seedJoinPair({
    srcJournal: jLine1,
    dstJournal: jLine1 + jLine2,
    srcWorkersRaw: mkWorkers('src-newer', T0 + 30 * MIN),
    dstWorkersRaw: mkWorkers('dst-older', T0 + 10 * MIN),
  });
  await settleFormerNames();
  const after9b = JSON.parse(fs.readFileSync(path.join(dstPair, WORKERS_FILENAME), 'utf8'));
  eq(after9b.workers[0].id, 'src-newer', 'joinPair (dst journal longer, src deleted): later saved in src survives');

  // 9c. Newer-format (v: 2) in src vs readable v: 1 in dst (dst journal longer) -> v: 2 never destroyed
  const v2Raw = JSON.stringify({ v: 2, saved: new Date(T0 + 5 * MIN).toISOString(), workers: [], plans: [] });
  seedJoinPair({
    srcJournal: jLine1,
    dstJournal: jLine1 + jLine2,
    srcWorkersRaw: v2Raw,
    dstWorkersRaw: mkWorkers('dst-v1', T0 + 30 * MIN),
  });
  await settleFormerNames();
  const files9c = fs.readdirSync(dstPair).filter((n) => n.startsWith('workers'));
  ok(files9c.some((n) => fs.readFileSync(path.join(dstPair, n), 'utf8') === v2Raw), 'joinPair: newer-format v:2 in src is never destroyed');
  eq(JSON.parse(fs.readFileSync(path.join(dstPair, WORKERS_FILENAME), 'utf8')).v, 2, 'joinPair: newer-format v:2 kept at workers.json');

  // 9d. Unreadable workers.json in src vs readable v: 1 in dst (dst journal longer) -> unreadable kept under another name
  const corruptSrc = '{unreadable-src-bytes';
  seedJoinPair({
    srcJournal: jLine1,
    dstJournal: jLine1 + jLine2,
    srcWorkersRaw: corruptSrc,
    dstWorkersRaw: mkWorkers('dst-valid', T0 + 20 * MIN),
  });
  await settleFormerNames();
  eq(JSON.parse(fs.readFileSync(path.join(dstPair, WORKERS_FILENAME), 'utf8')).workers[0].id, 'dst-valid', 'joinPair: readable dst stays at workers.json when src is unreadable');
  const files9d = fs.readdirSync(dstPair).filter((n) => n.startsWith('workers') && n !== WORKERS_FILENAME);
  ok(files9d.some((n) => fs.readFileSync(path.join(dstPair, n), 'utf8') === corruptSrc), 'joinPair: unreadable src file preserved under another name');

  // 9e. Unreadable workers.json in dst vs readable v: 1 in src (src journal longer) -> unreadable kept under another name
  const corruptDst = '{unreadable-dst-bytes';
  seedJoinPair({
    srcJournal: jLine1 + jLine2,
    dstJournal: jLine1,
    srcWorkersRaw: mkWorkers('src-valid', T0 + 20 * MIN),
    dstWorkersRaw: corruptDst,
  });
  await settleFormerNames();
  eq(JSON.parse(fs.readFileSync(path.join(dstPair, WORKERS_FILENAME), 'utf8')).workers[0].id, 'src-valid', 'joinPair: readable src moves to workers.json when dst is unreadable');
  const files9e = fs.readdirSync(dstPair).filter((n) => n.startsWith('workers') && n !== WORKERS_FILENAME);
  ok(files9e.some((n) => fs.readFileSync(path.join(dstPair, n), 'utf8') === corruptDst), 'joinPair: unreadable dst file preserved under another name');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 A pair without workers.json costs one lstat, no containment check (Home reads every pair each minute)');
// ═══════════════════════════════════════════════════════════════════════════

{
  // resolveInsideState proves containment with realpath(3): about 0.06 ms a call, measured. Home asks for every
  // pair that has a handoff, so a pair with no workers.json must not pay it. Counted, not timed.
  const scope = 'cost-scope';
  const machine = 'mac-mini-445566';
  const pairDir = path.join(domainsDir, 'projects', 'state', 'alpha', scope, machine);
  fs.mkdirSync(pairDir, { recursive: true });
  fs.writeFileSync(path.join(pairDir, CURRENT_FILENAME), '# A handoff\n', 'utf8');
  const native = fs.realpathSync.native;
  let calls = 0;
  fs.realpathSync.native = (...a) => { calls++; return native(...a); };
  let none; let there;
  try {
    none = await readWorkersFile('projects', { project: 'alpha', scope, machine, view: null, own: machineId() });
    const callsNone = calls;
    eq(callsNone, 0, 'no workers.json: no realpath is asked');
    fs.writeFileSync(path.join(pairDir, WORKERS_FILENAME), JSON.stringify({ v: 1, saved: new Date().toISOString(), workers: [], plans: [] }), 'utf8');
    there = await readWorkersFile('projects', { project: 'alpha', scope, machine, view: null, own: machineId() });
    ok(calls > callsNone, 'a workers.json that is there is still checked for containment before it is read');
  } finally {
    fs.realpathSync.native = native;
  }
  ok(none.ok && none.present === false && none.file === null && none.unreadable === undefined, 'no workers.json: present false, nothing else said');
  ok(there.ok && there.present === true && there.source === 'folder', 'the file that is there is read from the folder');
  // A pair folder that is a link to outside: its workers.json is still never read.
  const outside = path.join(tmpBase, 'outside-cost');
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, WORKERS_FILENAME), JSON.stringify({ v: 1, saved: new Date().toISOString(), workers: [{ id: 'leak', started: new Date().toISOString() }], plans: [] }), 'utf8');
  const linkScopeDir = path.join(domainsDir, 'projects', 'state', 'alpha', 'cost-link');
  fs.mkdirSync(linkScopeDir, { recursive: true });
  fs.symlinkSync(outside, path.join(linkScopeDir, machine));
  const viaLink = await readWorkersFile('projects', { project: 'alpha', scope: 'cost-link', machine, view: null, own: machineId() });
  ok(viaLink.ok && viaLink.present === false && viaLink.file === null && viaLink.unreadable === true, 'a pair folder linked to outside: not read, said as unreadable');
}

// ═══════════════════════════════════════════════════════════════════════════
console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ FAILURES');
  process.exit(1);
}
console.log('✅ ALL PASSED');
