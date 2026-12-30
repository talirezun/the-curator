/**
 * A world for the suites of a start (v4.26.0, P4/P5): a fake home with agent apps on it, a knowledge folder, a list, and
 * the real Setup installer handed in as the route does. Invented data only. Import this BEFORE any src/ module.
 *
 * `child()` runs the press or Finish in a process of its own that kills itself (SIGKILL) at a named place: no `finally`
 * runs, no lock is given back, as after a power cut.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SELF = fileURLToPath(import.meta.url);
export const mod = (rel) => pathToFileURL(path.join(ROOT, rel)).href;

/** A new, empty world on the disk; no module is loaded. */
export function makeDirs(tag = 'start') {
  const { removeOnExit } = createRequire(import.meta.url)('./own-temp.cjs');
  const TMP = realpathSync(removeOnExit(mkdtempSync(path.join(os.tmpdir(), `curator-${tag}-`))));
  const w = { TMP, HOME: path.join(TMP, 'home'), UD: path.join(TMP, 'ud'), DOM: path.join(TMP, 'domains') };
  w.PARENT = path.join(w.HOME, 'Projects');
  for (const d of [w.HOME, w.UD, w.DOM, w.PARENT]) mkdirSync(d, { recursive: true });
  return w;
}

/** Point this process at a world (paths.js reads the variables at every call). */
export function enter(w) {
  Object.assign(process.env, {
    CURATOR_TEST_USER_DATA_DIR: w.UD, CURATOR_TEST_INSTALL_HOME: w.HOME, CURATOR_TEST_DOMAINS_DIR: w.DOM,
    CURATOR_TEST_LOG_DIR: path.join(w.UD, 'logs'), CURATOR_NO_OPEN: '1',
  });
}

export const LIST = Object.freeze({
  brain: 'yoga-studio', newBrain: true, project: 'yoga-booking', folder: 'yoga-booking', repository: true,
  goal: 'A page where people book a yoga class.', plans: 'claude-code', builds: ['codex'], checks: ['antigravity'],
  limits: { atOnce: 2, plannerMayStart: ['antigravity'] }, tasks: [{ title: 'Show the classes', by: 'codex' }],
  leftForYou: [{ kind: 'sign-in', harness: 'codex' }],
});

/** Load the modules and hand the installer in, over seams that find no real app and start no program. */
export async function load(w) {
  enter(w);
  const cfg = await import(mod('src/brain/config.js'));
  cfg.__setDomainsDirOverride(w.DOM);
  (await import(mod('src/brain/mcp-install.js'))).__setPlatformOverride('darwin');
  const SC = await import(mod('src/routes/setup-connect.js'));
  const SI = await import(mod('src/brain/setup-install/index.js'));
  const seams = (more = {}) => SC.__setSetupDeps({
    launch: { launch: { command: '/Applications/The Curator.app/Contents/Resources/mcp-launcher.sh', args: [], env: { ELECTRON_RUN_AS_NODE: '1' } }, launcherState: { required: false, present: true, message: null } },
    clis: { checked: true, byBin: {} }, detected: { codex: true, antigravity: true, opencode: true }, capability: {}, env: {},
    running: { 'claude-desktop': { checked: true, running: false } }, usage: { used: {}, started: {} }, ...more,
  });
  seams();
  const m = {
    cfg, SC, SI, seams, SL: await import(mod('src/brain/start-list.js')), RUNS: await import(mod('src/brain/start-runs.js')),
    CHECK: await import(mod('src/brain/start-check.js')), RUN: await import(mod('src/brain/start-run.js')), UNDO: await import(mod('src/brain/start-undo.js')), REC: await import(mod('src/brain/start-record.js')),
    WS: await import(mod('src/brain/working-state.js')), F: await import(mod('src/brain/files.js')), REG: await import(mod('src/brain/write-registry.js')),
  };
  m.RUNS.onUndoneBack(() => m.UNDO.keepUndone());   // as routes/start.js does
  m.installer = {
    buildSetupInput: SC.buildSetupInput, planSetup: SI.planSetup, fingerprintPlan: SC.fingerprintPlan, applySetup: SI.applySetup,
    planUndo: SI.planUndo, executeUndo: SI.executeUndo, undoCtx: SC.undoCtx, installerCtx: SC.installerCtx,
  };
  m.deps = (more = {}) => ({ installer: m.installer, heldByBackup: async () => 'no', sentBefore: async () => 'no', ticked: async () => false, phoneCopyAt: async () => null, usedElsewhere: async () => false, ...more });
  m.snapshotOf = async (id, { sentAs = 'claude-code', parent = w.PARENT, deps = m.deps() } = {}) => {
    const l = await m.SL.loadList(id);
    const check = await m.CHECK.checkStart({ list: l.list, sentAs, parent }, deps);
    const { basis, connect, instructions, connectFp, brainFacts } = check;
    return { check, snapshot: { id, basis, hash: l.hash, list: l.list, sentAs, parent, connect, instructions, connectFp, brainFacts } };
  };
  /** Send a list and look at it, as the page does. */
  m.send = async (list = LIST, o = {}) => {
    const sentAs = o.sentAs || 'claude-code';
    const saved = await m.SL.saveList({ sentAs, ready: true, list });
    if (!saved.ok) throw new Error(`the list was not saved: ${saved.reason} ${saved.line || ''}`);
    return { id: saved.listId, ...(await m.snapshotOf(saved.listId, { ...o, sentAs })) };
  };
  return m;
}

const sha = (b) => createHash('sha256').update(b).digest('hex');
/** Every entry under `dir`: rel → 'dir' or its hash and time. `strip`: what differs between two runs of the same thing. */
export function tree(dir, { times = false, strip = (_rel, text) => text, skip = () => false } = {}) {
  const out = {};
  const walk = (d, rel) => {
    for (const n of readdirSync(d).sort()) {
      const r = rel ? `${rel}/${n}` : n; const abs = path.join(d, n); const st = lstatSync(abs);
      if (skip(r)) continue;
      if (st.isDirectory()) { out[r] = 'dir'; walk(abs, r); } else out[r] = `${sha(strip(r, readFileSync(abs)))}${times ? ` ${st.mtimeMs}` : ''}`;
    }
  };
  if (existsSync(dir)) walk(dir, '');
  return out;
}

/** Press or finish in a process of its own. `at`: kill it there. → {code, signal, out} */
export function child(w, { act, snapshot = null, runId = null, at = null, twice = false }) {
  const job = path.join(w.TMP, `job-${Math.random().toString(16).slice(2)}.json`);
  writeFileSync(job, JSON.stringify({ w, act, snapshot, runId, at, twice }));
  const r = spawnSync(process.execPath, [SELF, '--child', job], { env: process.env, encoding: 'utf8', timeout: 60_000 });
  rmSync(job, { force: true });
  let out = null;
  try { out = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* killed */ }
  return { code: r.status, signal: r.signal, out, err: r.stderr };
}
/** Make every file in a folder old, so a write over the same bytes shows in its time. */
export function age(dir) {
  const old = new Date('2026-01-02T03:04:05Z');
  for (const [rel, v] of Object.entries(tree(dir))) if (v !== 'dir') utimesSync(path.join(dir, rel), old, old);
}

if (process.argv[2] === '--child') {
  const { w, act, snapshot, runId, at, twice } = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  const m = await load(w);
  const deps = m.deps({ afterStep: async (name) => { if (name === at) process.kill(process.pid, 'SIGKILL'); } });
  const go = () => (act === 'undo' ? m.UNDO.undoRun(runId, deps) : act === 'start' ? m.RUN.startRun(snapshot, deps) : m.RUN.finishRun(runId, deps));
  const answers = await Promise.all(twice ? [go(), go()] : [go()]);
  for (const a of answers) if (a.ok && a.runId) await m.RUN.startSettled(a.runId);
  process.stdout.write(`${JSON.stringify(answers)}\n`);
  process.exit(0);
}
