/**
 * temp-root.js — ONE private temp root per test run (v4.18.2).
 *
 * MEASURED 2026-12-15: every full `npm test` left about 56,000 files in the OS temp
 * folder (curator-large-wiki 46,962, cn24-* 44,676, ...): 318 test files call
 * mkdtemp and 22 never remove anything. The fix is at the root: scripts/run-tests.js
 * makes one `curator-tests-XXXXXX` folder, hands it to every suite as TMPDIR, TMP and
 * TEMP, empties it after each suite ends, and removes it when the run ends (exit,
 * SIGINT, SIGTERM, SIGHUP). A run killed with SIGKILL cannot clean up; the NEXT run
 * sweeps any `curator-tests-*` whose owning pid (the `.owner-pid` file inside) is dead
 * and never touches a live run's root.
 *
 * Deliberate choices:
 *  - the root is NOT realpath'd: os.tmpdir() inside a suite returns exactly this string,
 *    as it returned the unresolved TMPDIR before (and a realpath on macOS /var ->
 *    /private/var would add 8 characters to every unix-socket path, limit 104).
 *  - the name is short for the same reason.
 *  - this file's own cleanup is best effort and never throws.
 *
 * PROCESSES (v4.19.1). A suite can also leave a process running (207 node processes were found
 * on 2026-12-16 after three full runs). Every process a suite starts carries this run's root in
 * its environment, and the root's name is unique, so `endLeftProcesses(root)` finds exactly the
 * run's own, whatever their parent is by then, ends them and names them. Never by name or port.
 */
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const ROOT_PREFIX = 'curator-tests-';
export const PID_FILE = '.owner-pid';
const NO_PID_GRACE_MS = 10 * 60 * 1000; // a root with no readable pid file is a crash between mkdtemp and write

function rmQuiet(p) {
  try { rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch { /* best effort */ }
}

export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; }
}

/** Remove `curator-tests-*` roots under `base` whose owner is dead. Returns the removed names. */
export function sweepDeadRoots(base = tmpdir(), { isAlive = pidAlive, now = Date.now() } = {}) {
  const removed = [];
  let names = [];
  try { names = readdirSync(base); } catch { return removed; }
  for (const name of names) {
    if (!name.startsWith(ROOT_PREFIX)) continue;
    const dir = path.join(base, name);
    try {
      let pid = NaN;
      try { pid = parseInt(readFileSync(path.join(dir, PID_FILE), 'utf8').trim(), 10); } catch { /* none */ }
      if (Number.isInteger(pid) && pid > 0) {
        if (isAlive(pid)) continue;
      } else {
        const age = now - statSync(dir).mtimeMs;
        if (!(age > NO_PID_GRACE_MS)) continue;
      }
      rmQuiet(dir);
      removed.push(name);
    } catch { /* best effort */ }
  }
  return removed;
}

/** Sweep dead roots, then make this run's root with its owner pid inside. */
export function createRunRoot(base = tmpdir()) {
  sweepDeadRoots(base);
  const root = mkdtempSync(path.join(base, ROOT_PREFIX));
  writeFileSync(path.join(root, PID_FILE), String(process.pid));
  return root;
}

/** The environment a suite gets: the private root as every spelling of the temp folder. */
export function suiteEnv(root, env = process.env) {
  return { ...env, TMPDIR: root, TMP: root, TEMP: root };
}

/** The processes whose environment or arguments hold `root`: [{ pid, command }]. [] where it cannot be read (Windows). */
export function processesOf(root, { except = [] } = {}) {
  if (!root || process.platform === 'win32') return [];
  const ps = (args) => String(spawnSync('ps', args, { encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024, env: { PATH: process.env.PATH || '/usr/bin:/bin', LC_ALL: 'C' } }).stdout || '');
  const pids = [];
  // BSD `e` (macOS and Linux both take it) adds the environment of this user's own processes.
  for (const line of ps(['axeww', '-o', 'pid=,command=']).split('\n')) {
    const pid = line.includes(root) ? parseInt(line, 10) : NaN;
    if (pid > 1 && pid !== process.pid && !except.includes(pid)) pids.push(pid);
  }
  if (!pids.length) return [];
  // Named WITHOUT the environment: a printed report must never show one.
  const out = [];
  for (const line of ps(['-ww', '-o', 'pid=,stat=,command=', '-p', pids.join(',')]).split('\n')) {
    const m = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
    if (m && !m[2].startsWith('Z')) out.push({ pid: Number(m[1]), command: m[3].slice(0, 160) });
  }
  return out;
}

/** After a suite ends: end every process it left and return them. One that is just closing gets `graceMs` first. */
export async function endLeftProcesses(root, { graceMs = 400, except = [] } = {}) {
  let left = processesOf(root, { except });
  if (left.length && graceMs) { await new Promise((r) => setTimeout(r, graceMs)); left = processesOf(root, { except }); }
  for (const p of left) { try { process.kill(p.pid, 'SIGKILL'); } catch { /* gone */ } }
  return left;
}

/** After a suite ends: delete everything it left, keep the root and its pid file. */
export function endSuite(root) {
  let names = [];
  try { names = readdirSync(root); } catch { return; }
  for (const name of names) if (name !== PID_FILE) rmQuiet(path.join(root, name));
}

export function removeRoot(root) { rmQuiet(root); }

/**
 * Remove the root when the process ends: normal exit, SIGINT, SIGTERM, SIGHUP.
 * `onSignal` runs first (the runner kills its running suite there).
 */
export function installRootCleanup(root, { onSignal } = {}) {
  process.on('exit', () => removeRoot(root));
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    try {
      process.on(sig, () => {
        try { if (onSignal) onSignal(sig); } catch { /* best effort */ }
        removeRoot(root);
        process.exit(code);
      });
    } catch { /* signal not supported on this platform */ }
  }
}
