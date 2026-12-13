/**
 * src/brain/config-backup-prune.js — v4.17.1 (package CPU, finding F4).
 *
 * The retired one-file installer (mcp-install.js, v3.85–v4.16) copied an
 * agent harness's settings file to `<file>.curator-backup-<UTC stamp>` beside
 * it before every write, and nothing ever removed them: the owner's Windows
 * machine had three beside the Claude app's settings (two older than the
 * manifest that names backups). Under the 30-day rule (Undo is offered for 30
 * days; setup-install/common.js UNDO_DAYS) a copy older than that is dead
 * weight in someone else's folder.
 *
 * WHAT IS REMOVED — all of these must hold:
 *   · the folder is one the retired installer wrote to (its target files for
 *     every tool it could write, and on Windows every Claude candidate);
 *   · the name is EXACTLY `<that target's own file name>.curator-backup-
 *     YYYYMMDDTHHMMSSZ` (the installer's own stamp; nothing else matches);
 *   · it is a regular file (never a link or a folder);
 *   · BOTH its stamp and its modification time are more than 30 days old;
 *   · it is not the copy the installer's manifest would restore from (the
 *     newest backed-up row for that file): that one way back is kept.
 * Nothing else is ever touched. A process with isolated user data and no fake
 * home gets no home (mcp-install.js installHome), so a test never reaches the
 * real folders. Never throws; writes nothing to stdout.
 */
import fs from 'node:fs';
import { logInfo } from './logger.js';
import {
  INSTALL_IDS, installHome, installPlatform, targetsFor, winCandidates, winRoots, pathFor, readManifest, defaultIO,
} from './mcp-install.js';

export const PRUNE_AFTER_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const STAMP_RE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

/** The stamp's time (ms) of `name` if it is exactly `<base>.curator-backup-<stamp>`, else null. Pure. */
export function backupStampOf(name, base) {
  const pre = base + '.curator-backup-';
  if (typeof name !== 'string' || !name.startsWith(pre)) return null;
  const m = STAMP_RE.exec(name.slice(pre.length));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isFinite(t) ? t : null;
}

/** The settings files the retired installer could have written here. */
function targetFiles(home, platform, io) {
  const out = new Set();
  for (const id of INSTALL_IDS) {
    try { for (const t of targetsFor(id, home, io, { platform })) if (t && t.file) out.add(t.file); } catch { /* none */ }
  }
  if (platform === 'win32') {
    try { for (const c of winCandidates(home, winRoots(home))) if (c && c.file) out.add(c.file); } catch { /* none */ }
  }
  return [...out];
}

/**
 * Remove the backups described above. → {removed: [display names], kept: n}.
 * `now` and `fsApi` are seams for tests.
 */
export function pruneOldConfigBackups({ now = Date.now(), fsApi = fs, home = installHome(), platform = installPlatform() } = {}) {
  const result = { removed: [], kept: 0 };
  if (!home) return result;
  const io = defaultIO();
  const P = pathFor(home);
  let restoreFrom = new Set();
  try {
    const m = readManifest(io);
    // A manifest that cannot be read: nothing can say which copy is the way back — remove nothing.
    if (!m || m.readable === false) return result;
    const newest = new Map();
    for (const r of Array.isArray(m.rows) ? m.rows : []) if (r && r.file && typeof r.backup === 'string' && r.backup) newest.set(r.file, r.backup);
    for (const b of newest.values()) { restoreFrom.add(b); restoreFrom.add(P.basename(b)); }
  } catch { return result; }
  const limit = PRUNE_AFTER_DAYS * DAY;
  for (const file of targetFiles(home, platform, io)) {
    const dir = P.dirname(file);
    const base = P.basename(file);
    let names = [];
    try { names = fsApi.readdirSync(dir); } catch { continue; }
    for (const name of names) {
      const t = backupStampOf(name, base);
      if (t === null) continue;
      const full = P.join(dir, name);
      try {
        const st = fsApi.lstatSync(full);
        if (!st.isFile() || st.isSymbolicLink()) { result.kept++; continue; }
        if (now - t <= limit || now - st.mtimeMs <= limit || restoreFrom.has(full) || restoreFrom.has(name)) { result.kept++; continue; }
        fsApi.unlinkSync(full);
        result.removed.push(name);
      } catch { result.kept++; }
    }
  }
  if (result.removed.length) {
    try { logInfo('setup', `removed ${result.removed.length} settings backup(s) older than ${PRUNE_AFTER_DAYS} days`); } catch { /* never */ }
  }
  return result;
}

let _timer = null;
/** Start the daily prune (first run a minute after start). Idempotent; never keeps the process alive. */
export function startConfigBackupPrune({ firstDelayMs = 60 * 1000, everyMs = DAY } = {}) {
  if (_timer) return;
  const run = () => { try { pruneOldConfigBackups(); } catch { /* never */ } };
  _timer = setTimeout(function tick() { run(); _timer = setTimeout(tick, everyMs); if (_timer.unref) _timer.unref(); }, firstDelayMs);
  if (_timer.unref) _timer.unref();
}
