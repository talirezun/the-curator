/**
 * src/brain/workers-file.js — read and write `workers.json` (v4.26.0, W2).
 *
 * File location:
 *   domains/<domain>/state/[<project>/]<scope>/<machine>/workers.json
 *
 * Reachable from both the app and `mcp/`:
 *   - NO stdout/console output anywhere in this file.
 *   - Writes go ONLY to the caller's own (domain, project, scope, machine),
 *     resolved through the same path functions and refusals as
 *     `src/brain/working-state.js` (read-only / `shared-*` copies refused;
 *     no path traversal; deleted/trashed projects never recreated; `current.md`
 *     must already exist in the scope on this computer).
 *   - Serialised across processes (two MCP windows) via a per-target lock file
 *     under `userDataPath('.workers-locks', ...)` (outside `domains/`, so
 *     Backup never stages a lock file), with read-modify-write inside the lock
 *     and atomic replacement via `writeFileAtomic`.
 *   - Reads inspect BOTH the knowledge-folder copy and the fast lane's copy
 *     of `workers.json` and pick the one with the later `saved` timestamp,
 *     without modifying `laneResolveRead`; a pair that `laneResolveRead`
 *     reports as hidden stays hidden.
 */

import { createHash } from 'node:crypto';
import { constants as FS } from 'node:fs';
import { copyFile, lstat, open, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

import { writeFileAtomic } from './atomic-write.js';
import { isDomainReadonly, listDomains } from './files.js';
import { normaliseHarness, KNOWN_HARNESS_IDS } from './harness-names.js';
import { HANDOFFS_DIRNAME } from './handoff-format.js';
import { holdsHandoffsOfItsOwn } from './handoff-files.js';
import { laneResolveRead, loadLaneView } from './lane-read.js';
import { userDataPath } from './paths.js';
import { nameIsGone } from './project-names.js';
import { scrubPaths } from './scrub-paths.js';
import { acquireLock } from './setup-install/lock.js';
import {
  AT_FUTURE_MAX_MS,
  WORKERS_FILENAME,
  MAX_WORKERS_FILE_BYTES,
  applyWorkersUpdate,
  parseIsoMs,
  pruneWorkers,
  validateWorkersFile,
} from './workers.js';
import {
  BRIEF_FILENAME,
  CURRENT_FILENAME,
  FOUNDATIONS_DIRNAME,
  PROJECT_META_FILENAME,
  STATE_DIRNAME,
  defaultScopeFor,
  isSafeSegment,
  listProjects,
  machineId,
  projectPrefix,
  resolveInsideState,
  slugSegment,
  stateRoot,
} from './working-state.js';

export const WORKERS_UNREADABLE_FILENAME = `${WORKERS_FILENAME}.unreadable`;

const RESERVED_SCOPE_NAMES = new Set([FOUNDATIONS_DIRNAME, BRIEF_FILENAME, PROJECT_META_FILENAME]);
const KNOWN_HARNESS_SET = new Set(KNOWN_HARNESS_IDS);
/** The Claude app and Claude Code draw on one plan: a reading named for either is the leader's own. */
const planFamily = (id) => (id === 'claude-desktop' ? 'claude-code' : id);
const DEFAULT_LOCK_WAIT_MS = 10_000;
const NOFOLLOW_FLAG = typeof FS.O_NOFOLLOW === 'number' ? FS.O_NOFOLLOW : 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isInside(outer, inner) {
  if (!outer || !inner) return false;
  const rel = path.relative(outer, inner);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Per-target lock file path under user-data (outside `domains/` so Backup
 * never stages it). Keyed by sha256 of the canonical target directory path.
 */
export function workersLockPath(dirAbs) {
  const key = createHash('sha256').update(String(dirAbs)).digest('hex').slice(0, 32);
  return userDataPath('.workers-locks', `${key}.lock`);
}

async function acquireWorkersLock(dirAbs, { lockWaitMs = DEFAULT_LOCK_WAIT_MS } = {}) {
  let canonicalDir = dirAbs;
  try { canonicalDir = await realpath(dirAbs); } catch { /* use dirAbs */ }
  let lockFile;
  try {
    lockFile = workersLockPath(canonicalDir);
  } catch (err) {
    return { ok: false, reason: 'io', message: `Could not resolve lock path: ${scrubPaths(String(err?.message ?? err))}` };
  }
  const waitMs = Number.isFinite(lockWaitMs) && lockWaitMs >= 0 ? lockWaitMs : DEFAULT_LOCK_WAIT_MS;
  const deadline = Date.now() + waitMs;
  while (true) {
    let res;
    try {
      res = acquireLock(lockFile);
    } catch (err) {
      return { ok: false, reason: 'io', message: `Could not acquire workers lock: ${scrubPaths(String(err?.message ?? err))}` };
    }
    if (res.ok) return res;
    if (Date.now() >= deadline) {
      return {
        ok: false,
        reason: 'locked',
        message: 'Another window is updating workers.json. Try again in a moment.',
      };
    }
    await sleep(10 + Math.floor(Math.random() * 20));
  }
}

/**
 * Read and validate one `workers.json` path without following symlinks.
 *
 * Returns one of:
 *   - `{ status: 'missing' }`
 *   - `{ status: 'symlink' }`
 *   - `{ status: 'unreadable', code }`   — exists but cannot be read (EACCES, cloud placeholder, non-file)
 *   - `{ status: 'damaged', reason, error }` — readable regular file that is >32 KB or invalid JSON/schema
 *   - `{ status: 'newer', v, error: 'written by a newer Curator' }`
 *   - `{ status: 'ok', file, notes }`
 */
async function readSingleWorkersFile(fileAbs) {
  if (!fileAbs) return { status: 'symlink' };
  let lst;
  try {
    lst = await lstat(fileAbs);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) return { status: 'missing' };
    return { status: 'unreadable', code: err?.code || 'io' };
  }
  if (lst.isSymbolicLink()) return { status: 'symlink' };
  if (!lst.isFile()) return { status: 'unreadable', code: 'EISDIR' };

  let fh = null;
  try {
    fh = await open(fileAbs, FS.O_RDONLY | NOFOLLOW_FLAG);
    const st = await fh.stat();
    if (!st.isFile()) return { status: 'unreadable', code: 'EISDIR' };
    if (st.size > MAX_WORKERS_FILE_BYTES) {
      return { status: 'damaged', reason: 'too-large', error: 'file exceeds 32 KB limit' };
    }
    // Read up to cap + 1 bytes to catch growth between stat and read.
    const maxRead = MAX_WORKERS_FILE_BYTES + 1;
    const buf = Buffer.alloc(Math.min(st.size + 1, maxRead));
    let off = 0;
    while (off < buf.length) {
      const { bytesRead } = await fh.read(buf, off, buf.length - off, off);
      if (!bytesRead) break;
      off += bytesRead;
    }
    if (off > MAX_WORKERS_FILE_BYTES) {
      return { status: 'damaged', reason: 'too-large', error: 'file exceeds 32 KB limit' };
    }
    const text = buf.subarray(0, off).toString('utf8');
    const v = validateWorkersFile(text);
    if (v.ok) return { status: 'ok', file: v.file, notes: v.notes };
    if (v.newer) return { status: 'newer', v: v.v, error: v.error };
    return { status: 'damaged', reason: 'damaged', error: v.error };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { status: 'missing' };
    if (err && (err.code === 'ELOOP' || err.code === 'EMLINK')) return { status: 'symlink' };
    return { status: 'unreadable', code: err?.code || 'io' };
  } finally {
    if (fh) { try { await fh.close(); } catch { /* ignore */ } }
  }
}

/**
 * Validate (domain, project) for a write, mirroring `working-state.js`'s
 * `checkProjectWritable` + `checkProjectTarget`. Never creates any folder.
 */
async function checkWriteTarget(domain, inputProject) {
  if (!isSafeSegment(domain)) {
    return { ok: false, reason: 'invalid-project', message: `"${domain}" is not a valid project name.` };
  }
  let domains;
  try { domains = await listDomains(); } catch { domains = []; }
  if (!domains.includes(domain)) {
    return {
      ok: false,
      reason: 'unknown-project',
      message:
        `"${domain}" is not a domain in this Curator. ` +
        `Known projects: ${domains.slice(0, 20).join(', ') || '(none)'}.`,
    };
  }
  if (domain.toLowerCase().startsWith('shared-') || await isDomainReadonly(domain)) {
    return {
      ok: false,
      reason: 'readonly',
      message:
        `"${domain}" is a read-only copy of a Shared Brain. Save working state on your own ` +
        `project instead; read-only copies are rebuilt from the shared wiki and local writes are lost.`,
    };
  }
  const prefix = projectPrefix(domain, inputProject);
  if (prefix === null) {
    return {
      ok: false,
      reason: 'invalid-state-project',
      message: `"${inputProject}" is not a usable project name.`,
    };
  }
  if (!prefix) {
    return { ok: true, prefix: '', project: domain, isDefault: true };
  }
  const dirAbs = resolveInsideState(domain, inputProject);
  let exists = false;
  try { exists = !!dirAbs && (await stat(dirAbs)).isDirectory(); } catch { exists = false; }
  if (!exists) {
    const gone = nameIsGone(domain, inputProject);
    const known = await listProjects(domain, { namesOnly: true });
    const names = (known.projects || []).map((p) => p.project);
    return {
      ok: false,
      reason: 'unknown-state-project',
      message: gone
        ? `"${inputProject}" was deleted in "${domain}" (it is in the Trash). Nothing was written.`
        : `"${inputProject}" is not a project in the "${domain}" domain, and nothing is created implicitly. `
          + `Projects in "${domain}": ${names.join(', ') || '(none yet)'}.`,
      candidates: names.slice(0, 10),
    };
  }
  return { ok: true, prefix, project: inputProject, isDefault: false };
}

async function hasRegularHandoff(currentAbs) {
  if (!currentAbs) return false;
  try {
    const st = await lstat(currentAbs);
    return !st.isSymbolicLink() && st.isFile();
  } catch {
    return false;
  }
}

function serialiseWorkersFile(file) {
  const pretty = JSON.stringify(file, null, 2) + '\n';
  if (Buffer.byteLength(pretty, 'utf8') <= MAX_WORKERS_FILE_BYTES) return pretty;
  const compactNl = JSON.stringify(file) + '\n';
  if (Buffer.byteLength(compactNl, 'utf8') <= MAX_WORKERS_FILE_BYTES) return compactNl;
  return JSON.stringify(file);
}

/**
 * Copy a damaged or oversize `workers.json` to `workers.json.unreadable`
 * before replacing it. Refuses if the destination resolves outside state,
 * is a symlink or non-file, or cannot be written.
 */
async function backupDamagedWorkersFile(domain, dirRel, workersAbs) {
  const unreadableAbs = resolveInsideState(domain, `${dirRel}/${WORKERS_UNREADABLE_FILENAME}`);
  if (!unreadableAbs) {
    return { ok: false, message: 'Could not back up damaged workers.json (unsafe path); nothing was overwritten.' };
  }
  try {
    const st = await lstat(unreadableAbs);
    if (st.isSymbolicLink() || !st.isFile()) {
      return {
        ok: false,
        message: `Could not back up damaged workers.json: ${WORKERS_UNREADABLE_FILENAME} is not a regular file. Nothing was overwritten.`,
      };
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      return {
        ok: false,
        message: `Could not inspect ${WORKERS_UNREADABLE_FILENAME} (${err?.code || 'io'}); nothing was overwritten.`,
      };
    }
  }
  try {
    await copyFile(workersAbs, unreadableAbs);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: `Could not copy damaged workers.json to ${WORKERS_UNREADABLE_FILENAME} (${scrubPaths(String(err?.message ?? err))}); nothing was overwritten.`,
    };
  }
}

/**
 * Write (read-modify-write) `workers.json` for the caller's own
 * `(domain, project, scope, machine)`.
 *
 * Never throws; returns `{ ok: true, written, ... }` or `{ ok: false, reason, message }`.
 */
export async function writeWorkersFile(domain, input = {}, opts = {}) {
  const inp = input && typeof input === 'object' ? input : {};
  const check = await checkWriteTarget(domain, inp.project);
  if (!check.ok) return check;
  const { prefix, project: projectSlug } = check;

  const scopeSupplied = !(inp.scope === undefined || inp.scope === null || inp.scope === '');
  const scopeDefault = scopeSupplied ? null : defaultScopeFor(inp.harness);
  const scopeRaw = scopeSupplied ? String(inp.scope) : scopeDefault.scope;
  const scope = slugSegment(scopeRaw);
  if (!scope) {
    return { ok: false, reason: 'invalid-scope', message: `"${inp.scope}" is not a usable scope name.` };
  }
  if (scope === HANDOFFS_DIRNAME && !(await holdsHandoffsOfItsOwn(resolveInsideState(domain, `${prefix}${scope}`) || '\0'))) {
    return {
      ok: false,
      reason: 'reserved-scope',
      message: `"${scope}" is reserved: it is the name of the folder that keeps every handoff of this project in full. Choose another scope name.`,
    };
  }
  if (RESERVED_SCOPE_NAMES.has(scope)) {
    return {
      ok: false,
      reason: 'reserved-scope',
      message: `"${scope}" is reserved and cannot be used as a scope name.`,
    };
  }
  if (prefix === '' && nameIsGone(domain, scope)) {
    return {
      ok: false,
      reason: 'reserved-scope',
      message: `"${scope}" is the name of a project deleted on this computer (it is in the Trash). Choose another scope name, or restore the project first.`,
    };
  }

  const ownMachine = machineId();
  if (!ownMachine) {
    return { ok: false, reason: 'invalid-machine', message: 'Could not determine this computer\'s identity.' };
  }
  if (inp.machine !== undefined && inp.machine !== null && inp.machine !== '') {
    const requested = machineId(inp.machine);
    if (!requested) {
      return { ok: false, reason: 'invalid-machine', message: `"${inp.machine}" is not a usable computer name.` };
    }
    if (requested !== ownMachine) {
      return {
        ok: false,
        reason: 'not-own-machine',
        message: `Refusing to write workers.json for "${requested}": only this computer ("${ownMachine}") may write its own workers.json.`,
      };
    }
  }
  const machine = ownMachine;
  const dirRel = `${prefix}${scope}/${machine}`;

  const dirAbs = resolveInsideState(domain, dirRel);
  const currentAbs = resolveInsideState(domain, `${dirRel}/${CURRENT_FILENAME}`);
  const workersAbs = resolveInsideState(domain, `${dirRel}/${WORKERS_FILENAME}`);
  if (!dirAbs || !currentAbs || !workersAbs) {
    return { ok: false, reason: 'unsafe-path', message: 'Refusing to write outside the state folder.' };
  }

  // Ensure the scope/machine dir itself is a real directory (not a symlink) and has current.md.
  try {
    const dirSt = await lstat(dirAbs);
    if (dirSt.isSymbolicLink() || !dirSt.isDirectory()) {
      return { ok: false, reason: 'unsafe-path', message: 'Refusing to write through a symlinked state folder.' };
    }
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      return { ok: false, reason: 'missing-handoff', message: 'Save your handoff once, then report workers.' };
    }
    return { ok: false, reason: 'io', message: `Could not inspect state folder: ${scrubPaths(String(err?.message ?? err))}` };
  }

  if (!(await hasRegularHandoff(currentAbs))) {
    return { ok: false, reason: 'missing-handoff', message: 'Save your handoff once, then report workers.' };
  }

  const lock = await acquireWorkersLock(dirAbs, { lockWaitMs: opts.lockWaitMs });
  if (!lock.ok) return lock;

  try {
    // Re-check inside the lock so a project/scope deleted while waiting is never recreated.
    const reDirAbs = resolveInsideState(domain, dirRel);
    const reCurrentAbs = resolveInsideState(domain, `${dirRel}/${CURRENT_FILENAME}`);
    const reWorkersAbs = resolveInsideState(domain, `${dirRel}/${WORKERS_FILENAME}`);
    if (!reDirAbs || !reCurrentAbs || !reWorkersAbs) {
      return { ok: false, reason: 'unsafe-path', message: 'Refusing to write outside the state folder.' };
    }
    if (!(await hasRegularHandoff(reCurrentAbs))) {
      return { ok: false, reason: 'missing-handoff', message: 'Save your handoff once, then report workers.' };
    }

    const existing = await readSingleWorkersFile(reWorkersAbs);
    if (existing.status === 'symlink') {
      return { ok: false, reason: 'unsafe-path', message: 'Refusing to write through a symlink in place of workers.json.' };
    }
    if (existing.status === 'unreadable') {
      return {
        ok: false,
        reason: 'unreadable',
        code: existing.code,
        message: `Existing ${WORKERS_FILENAME} could not be read (${existing.code}); nothing was overwritten.`,
      };
    }
    if (existing.status === 'newer') {
      return {
        ok: false,
        reason: 'newer-format',
        v: existing.v,
        message: `${WORKERS_FILENAME} was written by a newer Curator (v${existing.v}) and was not overwritten.`,
      };
    }

    const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const baseFile = existing.status === 'ok' ? existing.file : null;
    const applied = applyWorkersUpdate(baseFile, {
      workers: inp.workers,
      plans: inp.plans,
      room: inp.room,
    }, nowMs);

    const relPath = `${STATE_DIRNAME}/${dirRel}/${WORKERS_FILENAME}`;
    if (!applied.write) {
      return {
        ok: true,
        written: false,
        domain,
        project: projectSlug,
        scope,
        machine,
        savedAt: baseFile ? baseFile.saved : null,
        path: relPath,
        workers_written: applied.workers_written,
        plans_written: applied.plans_written,
        notes: applied.notes,
      };
    }

    const notes = [...applied.notes];
    let backedUpUnreadable = false;
    if (existing.status === 'damaged') {
      const backup = await backupDamagedWorkersFile(domain, dirRel, reWorkersAbs);
      if (!backup.ok) {
        return { ok: false, reason: 'backup-failed', message: backup.message };
      }
      backedUpUnreadable = true;
      notes.unshift(`workers.json was unreadable (${existing.error}); copied to ${WORKERS_UNREADABLE_FILENAME} and started a new file`);
    }

    const body = serialiseWorkersFile(applied.file);
    try {
      await writeFileAtomic(reWorkersAbs, body, 'utf8');
    } catch (err) {
      return {
        ok: false,
        reason: 'io',
        message: `Could not write ${WORKERS_FILENAME}: ${scrubPaths(String(err?.message ?? err))}`,
      };
    }

    return {
      ok: true,
      written: true,
      domain,
      project: projectSlug,
      scope,
      machine,
      savedAt: applied.file.saved,
      path: relPath,
      workers_written: applied.workers_written,
      plans_written: applied.plans_written,
      notes,
      ...(backedUpUnreadable ? { backedUpUnreadable: true } : {}),
    };
  } finally {
    lock.release();
  }
}

/**
 * Resolve the fast-lane cache path for one `workers.json`, verifying
 * physical containment inside `view.cacheRoot`. Returns null if absent
 * or unsafe.
 */
async function resolveLaneWorkersPath(view, domain, relDir, machine) {
  if (!view || !view.cacheRoot) return null;
  const pairKey = `${domain}/state/${relDir}`;
  const info = view.pairs.get(pairKey);
  if (!info) return null;
  const candidate = path.resolve(view.cacheRoot, machine, domain, 'state', ...relDir.split('/'), WORKERS_FILENAME);
  if (!isInside(view.cacheRoot, candidate)) return null;
  try {
    const parentReal = await realpath(path.dirname(candidate));
    if (!isInside(view.cacheRoot, parentReal)) return null;
  } catch {
    return null;
  }
  return { abs: candidate, sentAt: info.sentAt || null };
}

async function fileExistsByLstat(fileAbs) {
  if (!fileAbs) return false;
  try {
    await lstat(fileAbs);
    return true;
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) return false;
    return true;
  }
}

/**
 * For ONE request that needs the same files twice (GET …/tasks: the pass report
 * and the check's signal): the first reading of a save answers the second.
 * Make it per request and drop it with it; nothing is kept beyond that.
 */
export function workersReadOnce() {
  const seen = new Map();
  return (domain, opts = {}) => {
    const key = JSON.stringify([domain, opts.project, opts.scope, opts.machine]);
    if (!seen.has(key)) seen.set(key, readWorkersFile(domain, opts));
    return seen.get(key);
  };
}

/**
 * Read `workers.json` for `(domain, project, scope, machine)`.
 *
 * Stats for the file (folder and lane copy) before calling `laneResolveRead`
 * so pairs without `workers.json` never read `journal.jsonl`. When a file
 * exists on either side, honours `laneResolveRead`'s hidden verdict without
 * modifying it, and takes the copy with the later `saved` timestamp.
 *
 * Never throws.
 */
export async function readWorkersFile(domain, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  if (!isSafeSegment(domain)) {
    return { ok: false, reason: 'invalid-project', message: `"${domain}" is not a valid domain name.` };
  }
  const prefix = projectPrefix(domain, o.project);
  if (prefix === null) {
    return { ok: false, reason: 'invalid-state-project', message: `"${o.project}" is not a usable project name.` };
  }
  const scope = typeof o.scope === 'string' && isSafeSegment(o.scope) ? o.scope : null;
  if (!scope) {
    return { ok: false, reason: 'invalid-scope', message: `"${o.scope}" is not a usable scope name.` };
  }
  const ownMachine = o.own !== undefined ? o.own : machineId();
  const machine = o.machine !== undefined && o.machine !== null && o.machine !== ''
    ? (typeof o.machine === 'string' && isSafeSegment(o.machine) ? o.machine : null)
    : ownMachine;
  if (!machine) {
    return { ok: false, reason: 'invalid-machine', message: `"${o.machine}" is not a usable computer name.` };
  }

  const projectSlug = prefix ? o.project : domain;
  const relDir = `${prefix}${scope}/${machine}`;
  const relFile = `${relDir}/${WORKERS_FILENAME}`;
  const relPath = `${STATE_DIRNAME}/${relFile}`;

  // Cost first (Home reads this for every pair that has a handoff, once a minute): one plain lstat.
  // Only a file that is there pays for the containment check; every segment above is a safe one.
  const plainAbs = path.join(stateRoot(domain), ...relFile.split('/'));
  const plainThere = await fileExistsByLstat(plainAbs);
  const localAbs = plainThere ? resolveInsideState(domain, relFile) : null;
  const localExists = localAbs ? await fileExistsByLstat(localAbs) : false;

  let view = o.view;
  if (view === undefined && (localExists || machine !== ownMachine)) {
    try { view = await loadLaneView(); } catch { view = null; }
  }

  let laneLoc = null;
  let laneExists = false;
  if (view && machine !== ownMachine) {
    laneLoc = await resolveLaneWorkersPath(view, domain, relDir, machine);
    if (laneLoc) laneExists = await fileExistsByLstat(laneLoc.abs);
  }

  // Cost first: if neither folder nor lane has workers.json, skip laneResolveRead (no journal read).
  if (!localExists && !laneExists) {
    return {
      ok: true,
      present: false,
      domain,
      project: projectSlug,
      scope,
      machine,
      path: relPath,
      file: null,
      source: null,
      ...(plainThere && !localAbs ? { unreadable: true } : {}),
    };
  }

  // Honour laneResolveRead's hidden verdict (explicit deletion record).
  const probeLocalAbs = localAbs || plainAbs;
  {
    let resolved = null;
    try {
      resolved = await laneResolveRead(domain, relFile, probeLocalAbs, ownMachine, { view });
    } catch {
      resolved = null;
    }
    if (resolved && resolved.hidden === true) {
      return {
        ok: true,
        present: false,
        hidden: true,
        domain,
        project: projectSlug,
        scope,
        machine,
        path: relPath,
        file: null,
        source: null,
      };
    }
  }

  const folderRead = localExists
    ? await readSingleWorkersFile(localAbs)
    : (localAbs || !plainThere ? { status: 'missing' } : { status: 'symlink' });

  let laneRead = { status: 'missing' };
  const laneMeta = laneExists ? laneLoc : null;
  if (laneMeta) {
    laneRead = await readSingleWorkersFile(laneMeta.abs);
  }

  // Never show older data when either copy reports a newer format version.
  if (folderRead.status === 'newer' || laneRead.status === 'newer') {
    const newerSide = laneRead.status === 'newer' && folderRead.status !== 'newer' ? laneRead : folderRead;
    const source = newerSide === laneRead ? 'lane' : 'folder';
    return {
      ok: true,
      present: false,
      newer: true,
      v: newerSide.v,
      error: newerSide.error,
      domain,
      project: projectSlug,
      scope,
      machine,
      path: relPath,
      file: null,
      source,
    };
  }

  if (folderRead.status === 'ok' && laneRead.status === 'ok') {
    const folderMs = parseIsoMs(folderRead.file.saved) ?? -Infinity;
    const laneMs = parseIsoMs(laneRead.file.saved) ?? -Infinity;
    if (laneMs > folderMs) {
      return {
        ok: true,
        present: true,
        domain,
        project: projectSlug,
        scope,
        machine,
        path: relPath,
        file: laneRead.file,
        notes: laneRead.notes,
        source: 'lane',
        from: machine,
        sentAt: laneMeta.sentAt,
      };
    }
    return {
      ok: true,
      present: true,
      domain,
      project: projectSlug,
      scope,
      machine,
      path: relPath,
      file: folderRead.file,
      notes: folderRead.notes,
      source: 'folder',
    };
  }

  if (laneRead.status === 'ok') {
    return {
      ok: true,
      present: true,
      domain,
      project: projectSlug,
      scope,
      machine,
      path: relPath,
      file: laneRead.file,
      notes: laneRead.notes,
      source: 'lane',
      from: machine,
      sentAt: laneMeta.sentAt,
    };
  }

  if (folderRead.status === 'ok') {
    return {
      ok: true,
      present: true,
      domain,
      project: projectSlug,
      scope,
      machine,
      path: relPath,
      file: folderRead.file,
      notes: folderRead.notes,
      source: 'folder',
    };
  }

  // Neither side is valid: damaged/oversize/unreadable/symlink are shown as nothing.
  const damaged = folderRead.status === 'damaged' || laneRead.status === 'damaged';
  const unreadable = folderRead.status === 'unreadable' || laneRead.status === 'unreadable'
    || folderRead.status === 'symlink' || laneRead.status === 'symlink';
  return {
    ok: true,
    present: false,
    domain,
    project: projectSlug,
    scope,
    machine,
    path: relPath,
    file: null,
    source: null,
    ...(damaged ? { damaged: true } : {}),
    ...(unreadable ? { unreadable: true } : {}),
  };
}

export const LEAD_WORKERS_MAX = 10;

function workerActivityMs(w) {
  const s = parseIsoMs(w.started) ?? -Infinity;
  const h = parseIsoMs(w.heard) ?? s;
  const e = w.ended ? (parseIsoMs(w.ended.at) ?? -Infinity) : -Infinity;
  return Math.max(s, h, e);
}

function workerLastSignMs(w) {
  const s = parseIsoMs(w.started) ?? -Infinity;
  const h = parseIsoMs(w.heard) ?? s;
  return Math.max(s, h);
}

/**
 * Decide whether `cand` replaces `prev` when deduplicating one worker id across
 * computers for the lead's next session.
 *
 * When one copy is ended and the other is open, the ended copy wins unless the
 * open copy was STARTED after that end (beyond small clock skew, `AT_FUTURE_MAX_MS`),
 * meaning it is a new line rather than a stale open copy with a later `heard` or
 * a retroactive end `at`.
 */
function workerCandidateBeats(cand, prev) {
  if (!prev) return true;
  const candEnded = Boolean(cand.worker.ended);
  const prevEnded = Boolean(prev.worker.ended);
  if (candEnded !== prevEnded) {
    const open = candEnded ? prev : cand;
    const ended = candEnded ? cand : prev;
    const openStartedMs = parseIsoMs(open.worker.started) ?? -Infinity;
    const endedAtMs = parseIsoMs(ended.worker.ended.at) ?? -Infinity;
    const openWins = openStartedMs > endedAtMs + AT_FUTURE_MAX_MS;
    return candEnded ? !openWins : openWins;
  }
  if (candEnded && prevEnded) {
    const candEndMs = parseIsoMs(cand.worker.ended.at) ?? -Infinity;
    const prevEndMs = parseIsoMs(prev.worker.ended.at) ?? -Infinity;
    if (candEndMs !== prevEndMs) return candEndMs > prevEndMs;
  }
  if (cand.activityMs !== prev.activityMs) return cand.activityMs > prev.activityMs;
  return cand.fileSavedMs > prev.fileSavedMs;
}

/**
 * Read open workers for the lead's own `(domain, project, scope)` across this
 * computer and any other known computers' copies of that same scope (W6).
 *
 * - Refuses read-only / `shared-*` domains (fail-safe).
 * - Deduplicates by worker `id` across computers BEFORE pruning ended workers,
 *   so an end reported on one computer is not resurrected by an older open
 *   record on another.
 * - Keeps open workers up to 7 days without news (`mode: 'lead'`).
 * - Returns at most `LEAD_WORKERS_MAX` (10) items, newest-first, through an
 *   explicit allow-list with NO `link` field.
 * - Never throws.
 */
export async function readScopeWorkersForLead(domain, opts = {}) {
  const empty = { ok: true, items: [], total: 0, truncated: false, latestPlanReadAt: null };
  const o = opts && typeof opts === 'object' ? opts : {};
  if (!isSafeSegment(domain)) {
    return { ok: false, reason: 'invalid-project', items: [], total: 0, truncated: false, latestPlanReadAt: null };
  }
  const prefix = projectPrefix(domain, o.project);
  if (prefix === null) {
    return { ok: false, reason: 'invalid-state-project', items: [], total: 0, truncated: false, latestPlanReadAt: null };
  }
  const scope = typeof o.scope === 'string' && isSafeSegment(o.scope) ? o.scope : null;
  if (!scope) {
    return { ok: false, reason: 'invalid-scope', items: [], total: 0, truncated: false, latestPlanReadAt: null };
  }
  // Never expose workers from a shared-* or read-only copy (fail-safe).
  if (domain.toLowerCase().startsWith('shared-')) return empty;
  try {
    if (await isDomainReadonly(domain)) return empty;
  } catch {
    return empty;
  }

  let view = o.view;
  if (view === undefined) {
    try { view = await loadLaneView(); } catch { view = null; }
  }
  const ownMachine = o.own !== undefined ? o.own : machineId();
  const machineSet = new Set();
  if (typeof ownMachine === 'string' && isSafeSegment(ownMachine)) machineSet.add(ownMachine);
  if (Array.isArray(o.machines)) {
    for (const m of o.machines) {
      if (typeof m === 'string' && isSafeSegment(m)) machineSet.add(m);
    }
  } else {
    const scopeDirAbs = resolveInsideState(domain, `${prefix}${scope}`);
    if (scopeDirAbs) {
      try {
        for (const ent of await readdir(scopeDirAbs, { withFileTypes: true })) {
          if (ent.isDirectory() && !ent.name.startsWith('.') && isSafeSegment(ent.name)) {
            machineSet.add(ent.name);
          }
        }
      } catch { /* absent or unreadable */ }
    }
  }
  if (view && view.pairs instanceof Map) {
    const pairPrefix = `${domain}/state/${prefix}${scope}/`;
    for (const pairKey of view.pairs.keys()) {
      if (!pairKey.startsWith(pairPrefix)) continue;
      const tail = pairKey.slice(pairPrefix.length);
      if (tail && !tail.includes('/') && isSafeSegment(tail)) machineSet.add(tail);
    }
  }

  if (machineSet.size === 0) return empty;
  const machines = [...machineSet];
  const results = await Promise.all(machines.map(async (machine) => {
    try {
      const res = await readWorkersFile(domain, {
        project: o.project,
        scope,
        machine,
        view,
        own: ownMachine,
      });
      return { machine, res };
    } catch {
      return { machine, res: null };
    }
  }));

  const nowMs = typeof o.nowMs === 'number' && Number.isFinite(o.nowMs) ? o.nowMs : Date.now();
  const normScope = normaliseHarness(scope);
  const scopeHarness = normScope && KNOWN_HARNESS_SET.has(normScope.id) ? normScope.id : null;
  let latestPlanReadMs = -Infinity;
  let latestPlanReadAt = null;

  const byId = new Map();
  for (const { machine, res } of results) {
    if (!res || !res.ok || !res.present || !res.file) continue;
    if (Array.isArray(res.file.plans)) {
      for (const p of res.file.plans) {
        if (!p || typeof p !== 'object') continue;
        if (scopeHarness && planFamily(p.harness) !== planFamily(scopeHarness)) continue;
        const ms = parseIsoMs(p.read_at);
        if (ms !== null && ms <= nowMs && ms > latestPlanReadMs) {
          latestPlanReadMs = ms;
          latestPlanReadAt = p.read_at;
        }
      }
    }
    if (!Array.isArray(res.file.workers)) continue;
    const fileSavedMs = parseIsoMs(res.file.saved) ?? -Infinity;
    for (const w of res.file.workers) {
      if (!w || typeof w !== 'object' || typeof w.id !== 'string') continue;
      const cand = { worker: w, machine, activityMs: workerActivityMs(w), fileSavedMs };
      if (workerCandidateBeats(cand, byId.get(w.id))) {
        byId.set(w.id, cand);
      }
    }
  }

  if (byId.size === 0) return { ok: true, items: [], total: 0, truncated: false, latestPlanReadAt };
  const open = pruneWorkers([...byId.values()].map((x) => x.worker), nowMs, { mode: 'lead' });
  if (open.length === 0) return { ok: true, items: [], total: 0, truncated: false, latestPlanReadAt };

  open.sort((a, b) => {
    const diff = workerLastSignMs(b) - workerLastSignMs(a);
    if (diff !== 0) return diff;
    const sDiff = (parseIsoMs(b.started) ?? -Infinity) - (parseIsoMs(a.started) ?? -Infinity);
    if (sDiff !== 0) return sDiff;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const cap = Number.isInteger(o.limit) && o.limit > 0 ? Math.min(o.limit, LEAD_WORKERS_MAX) : LEAD_WORKERS_MAX;
  const total = open.length;
  const truncated = total > cap;
  const items = open.slice(0, cap).map((w) => {
    const meta = byId.get(w.id);
    // Explicit allow-list: NEVER include `link` or `ended`.
    const item = { id: w.id };
    if (w.harness !== undefined) item.harness = w.harness;
    if (w.model !== undefined) item.model = w.model;
    if (w.where !== undefined) item.where = w.where;
    if (w.task !== undefined) item.task = w.task;
    // Copied by name: this file knows the project's settings file only as a reserved scope name and writes no start record
    // (test-start-merge looks for a writer of one in every file the MCP and the CLI can reach).
    for (const k of ['started', 'heard']) item[k] = w[k];
    if (meta && meta.machine && ownMachine && meta.machine !== ownMachine) {
      item.reported_on = meta.machine;
    }
    return item;
  });

  return { ok: true, items, total, truncated, latestPlanReadAt };
}
