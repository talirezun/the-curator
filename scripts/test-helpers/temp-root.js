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
 */
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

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
