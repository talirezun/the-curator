/**
 * Setup installer — the helpers every writer shares (the Setup release, S1).
 *
 * Read `plan.js`'s header first: it states the rules this folder keeps. This
 * file holds the parts that make those rules mechanical:
 *
 *   - `readExact`      one file, read EXACTLY or refused (symlink, not a
 *                      regular file, too large, unopenable; on Windows a
 *                      read-only file). Never throws.
 *   - `replaceFile`    THE write. Order, each step a precondition of the next:
 *                      re-read + compare-and-swap → the writer's own re-check →
 *                      BACKUP (exclusive create, 0600, into this run's folder in
 *                      user data) → re-read + compare-and-swap → atomic replace
 *                      (POSIX: temp + rename, mode kept, a new file 0600 unless
 *                      the writer says otherwise; Windows: temp + rename retried
 *                      on EPERM/EACCES/EBUSY with the compare-and-swap re-checked
 *                      before EVERY attempt, then `file_locked`) → read back.
 *   - `defaultIO`      the real disk; every suite injects its own or points
 *                      the real one at a temp folder.
 *
 * Nothing here writes to stdout; nothing under `mcp/` imports this folder.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync,
  unlinkSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { writeFileAtomicSync } from '../atomic-write.js';
import { isUnderHome, pathFor, displayFor, winRoots } from '../mcp-install.js';

export { isUnderHome, pathFor, displayFor, winRoots };

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const UNDO_DAYS = 30;
export const LOCK_CODES = Object.freeze(['EPERM', 'EACCES', 'EBUSY']);
export const WIN_RENAME_BACKOFF_MS = Object.freeze([50, 100, 200, 400, 800, 1200]);

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export const ABSENT = 'absent';

/** The path module for a target platform and home (path.win32 for a Windows home). */
export function P(platform, home) {
  if (platform === 'win32') return pathFor(typeof home === 'string' && home ? home : 'C:\\');
  return path;
}

let _tmpN = 0;

export function defaultIO() {
  return {
    lstat: (p) => lstatSync(p),
    readFile: (p) => readFileSync(p),
    exists: (p) => existsSync(p),
    readdir: (p) => readdirSync(p),
    realpath: (p) => realpathSync(p),
    realpathNative: (p) => realpathSync.native(p),
    mkdirp: (p, mode) => mkdirSync(p, { recursive: true, ...(mode ? { mode } : {}) }),
    // Exclusive create: a backup never overwrites anything.
    writeExclusive: (p, buf, mode) => {
      writeFileSync(p, buf, { flag: 'wx', mode });
      if (process.platform !== 'win32') chmodSync(p, mode);
    },
    writeAtomic: (p, buf, mode) => writeFileAtomicSync(p, buf, mode === undefined ? {} : { mode }),
    writeTemp: (target, data, mode) => {
      _tmpN = (_tmpN + 1) & 0xffffffff;
      const tmp = path.join(path.dirname(target), `.tmp-${path.basename(target)}-${process.pid}-${_tmpN}`);
      writeFileSync(tmp, data, { flag: 'wx', ...(mode ? { mode } : {}) });
      return tmp;
    },
    rename: (a, b) => renameSync(a, b),
    unlink: (p) => unlinkSync(p),
    rmdir: (p) => rmdirSync(p),
    chmod: (p, mode) => { if (process.platform !== 'win32') chmodSync(p, mode); },
    sleep: (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); },
    now: () => new Date(),
  };
}

/**
 * One file, read exactly. `{file, state: 'missing'|'ok'|'cant-read', reason?,
 * bytes, sha, mode}`; `sha` is 'absent' for a missing file, null when unread.
 */
export function readExact(file, io, { platform, maxBytes = MAX_FILE_BYTES } = {}) {
  let st;
  try { st = io.lstat(file); } catch (err) {
    if (err && err.code === 'ENOENT') return { file, state: 'missing', exists: false, sha: ABSENT, bytes: null, mode: null };
    if (err && err.code === 'ENOTDIR') return { file, state: 'cant-read', exists: false, reason: 'not_regular', sha: null, bytes: null, mode: null };
    return { file, state: 'cant-read', exists: true, reason: 'unopenable', sha: null, bytes: null, mode: null };
  }
  const base = { file, exists: true, mode: st.mode & 0o7777 };
  if (st.isSymbolicLink()) return { ...base, state: 'cant-read', reason: 'symlink', sha: null, bytes: null };
  if (!st.isFile()) return { ...base, state: 'cant-read', reason: 'not_regular', sha: null, bytes: null };
  if (st.size > maxBytes) return { ...base, state: 'cant-read', reason: 'too_large', sha: null, bytes: null };
  let bytes;
  try { bytes = io.readFile(file); } catch { return { ...base, state: 'cant-read', reason: 'unopenable', sha: null, bytes: null }; }
  if (bytes.length > maxBytes) return { ...base, state: 'cant-read', reason: 'too_large', sha: null, bytes: null };
  const r = { ...base, state: 'ok', bytes, sha: sha256(bytes) };
  if (platform === 'win32' && Number.isInteger(r.mode) && (r.mode & 0o222) === 0) return { ...r, state: 'cant-read', reason: 'read_only' };
  return r;
}

/** True when the bytes start with the UTF-8 byte-order mark. */
export function hasBom(bytes) {
  return !!bytes && bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

/** Strict UTF-8 decode (no BOM), or null when the bytes are not UTF-8. */
export function decodeUtf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

/** Is any existing component from `home` (exclusive) down to `p` (inclusive) a symlink? */
export function symlinkOnPath(home, p, io, platform) {
  const PP = P(platform, home);
  const rel = PP.relative(PP.resolve(home), PP.resolve(p));
  if (!rel || rel.startsWith('..') || PP.isAbsolute(rel)) return false;
  let cur = PP.resolve(home);
  for (const seg of rel.split(PP.sep)) {
    cur = PP.join(cur, seg);
    let st;
    try { st = io.lstat(cur); } catch { return false; }
    if (st.isSymbolicLink()) return true;
  }
  return false;
}

/** A run id: UTC stamp + 6 random hex. Never a path. */
export const RUN_ID_RE = /^\d{8}T\d{6}Z-[0-9a-f]{6}$/;
export function newRunId(now = new Date()) {
  const s = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return `${s}-${randomBytes(3).toString('hex')}`;
}

/**
 * The backup step for one file: its bytes into `<runDir>/<slot>-<basename>`,
 * exclusive create, 0600, the run folder 0700. Returns the absolute backup
 * path, or throws (the caller writes nothing then).
 */
export function backupBytes(runDir, slot, file, bytes, io) {
  io.mkdirp(runDir, 0o700);
  try { io.chmod(runDir, 0o700); } catch { /* best effort */ }
  const name = `${String(slot).padStart(2, '0')}-${path.basename(String(file).replace(/\\/g, '/'))}`;
  const abs = path.join(runDir, name);
  io.writeExclusive(abs, bytes, 0o600);
  // Read back: a copy that is not the original bytes is no copy.
  const back = io.readFile(abs);
  if (!Buffer.isBuffer(back) || !back.equals(bytes)) throw Object.assign(new Error('backup mismatch'), { code: 'EBACKUP' });
  return abs;
}

/**
 * THE WRITE for one file (see the header for the order).
 *
 *   item     {file, display, basis (sha or 'absent')}
 *   next     Buffer — the whole new file — or `(cur) => Buffer`, built from
 *            the CURRENT bytes (the TOML append)
 *   recheck  (cur, nextBytes) → null | {reason} : the writer's own guarantee,
 *            asserted on the CURRENT bytes and the bytes about to be written,
 *            immediately before the backup (json structure, toml prefix,
 *            section bytes outside ours unchanged …)
 *   opts     {io, platform, runDir, slot, newMode (default 0o600), keepMode}
 *
 * Returns `{outcome: 'written'|'created', shaBefore, shaAfter, backup}` or
 * `{outcome: 'refused', reason, backup?}`.
 */
export function replaceFile(item, next, recheck, opts) {
  const { io, platform, runDir, slot } = opts;
  const win = platform === 'win32';
  const file = item.file;
  const cur = readExact(file, io, { platform });
  if (cur.state === 'cant-read') return { outcome: 'refused', reason: cur.reason || 'unopenable' };
  if (cur.sha !== item.basis) return { outcome: 'refused', reason: 'config_changed' };
  let bytes;
  try { bytes = typeof next === 'function' ? next(cur) : next; } catch { bytes = null; }
  if (!Buffer.isBuffer(bytes)) return { outcome: 'refused', reason: 'structure_changed' };
  const bad = recheck ? recheck(cur, bytes) : null;
  if (bad) return { outcome: 'refused', reason: bad.reason || 'structure_changed' };
  next = bytes;

  // BACKUP FIRST.
  let backup = null;
  if (cur.exists) {
    try { backup = backupBytes(runDir, slot, file, cur.bytes, io); } catch {
      return { outcome: 'refused', reason: 'backup_failed' };
    }
  } else {
    try { io.mkdirp(P(platform, file).dirname(file)); } catch { return { outcome: 'refused', reason: 'write_failed' }; }
  }

  // COMPARE-AND-SWAP, immediately before the replace.
  const again = readExact(file, io, { platform });
  if (again.state === 'cant-read') return { outcome: 'refused', reason: again.reason || 'unopenable', backup };
  if (again.sha !== item.basis) return { outcome: 'refused', reason: 'config_changed', backup };

  const mode = cur.exists && Number.isInteger(cur.mode) ? (cur.mode & 0o777) : (opts.newMode || 0o600);
  if (win) {
    let tmp;
    try { tmp = io.writeTemp(file, next); } catch { return { outcome: 'refused', reason: 'write_failed', backup }; }
    const cleanup = () => { try { io.unlink(tmp); } catch { /* best effort */ } };
    for (let attempt = 0; ; attempt++) {
      const now = readExact(file, io, { platform });
      if (now.state === 'cant-read' || now.sha !== item.basis) {
        cleanup();
        return { outcome: 'refused', reason: now.state === 'cant-read' ? (now.reason || 'unopenable') : 'config_changed', backup };
      }
      try { io.rename(tmp, file); break; } catch (err) {
        const code = err && err.code;
        if (!LOCK_CODES.includes(code) || attempt >= WIN_RENAME_BACKOFF_MS.length) {
          cleanup();
          return { outcome: 'refused', reason: LOCK_CODES.includes(code) ? 'file_locked' : 'write_failed', backup };
        }
        io.sleep(WIN_RENAME_BACKOFF_MS[attempt]);
      }
    }
  } else {
    try { io.writeAtomic(file, next, mode); } catch { return { outcome: 'refused', reason: 'write_failed', backup }; }
  }
  const shaAfter = sha256(next);
  const back = readExact(file, io, { platform });
  if (back.sha !== shaAfter) return { outcome: 'refused', reason: 'write_unverified', backup, shaBefore: cur.sha, shaAfter: back.sha };
  return { outcome: cur.exists ? 'written' : 'created', shaBefore: cur.sha, shaAfter, backup };
}

/**
 * Remove a file this app created, only while it is byte-for-byte what was
 * written (`expectSha`). Backup first like every other write.
 */
export function removeCreatedFile(item, expectSha, opts) {
  const { io, platform, runDir, slot } = opts;
  const cur = readExact(item.file, io, { platform });
  if (cur.state !== 'ok') return { outcome: 'refused', reason: cur.state === 'missing' ? 'changed_since' : (cur.reason || 'unopenable') };
  if (cur.sha !== expectSha) return { outcome: 'refused', reason: 'changed_since' };
  let backup;
  try { backup = backupBytes(runDir, slot, item.file, cur.bytes, io); } catch { return { outcome: 'refused', reason: 'backup_failed' }; }
  const again = readExact(item.file, io, { platform });
  if (again.sha !== expectSha) return { outcome: 'refused', reason: 'changed_since', backup };
  try { io.unlink(item.file); } catch { return { outcome: 'refused', reason: 'write_failed', backup }; }
  return { outcome: 'removed', shaBefore: cur.sha, shaAfter: ABSENT, backup };
}
