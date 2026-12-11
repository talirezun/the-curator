/**
 * Setup installer — ONE apply in flight ACROSS PROCESSES (contract §3.5).
 *
 * The route's in-memory `busy` flag cannot see `my-curator setup` running in
 * a terminal, and two writers of one settings file would race each other's
 * compare-and-swap. So both take this lock: a file in user data
 * (`getSetupLockPath()`), created EXCLUSIVELY (`wx`), holding
 * `{pid, host, startedAt, token}`.
 *
 *   - HEARTBEAT: the holder touches the file every 15 s (unref'd timer), so a
 *     long run — a vendor command may take 20 s, an update runs two — is never
 *     mistaken for an abandoned one.
 *   - STALE: the lock is taken over only when its heartbeat is older than
 *     60 s, or when it names a process on THIS computer that is no longer
 *     running. The takeover renames the exact lock it judged stale to a
 *     unique name and re-reads it there: if it is not the lock it judged
 *     (another process took over first), it is put back and the answer is
 *     `busy`.
 *   - RELEASE removes the file only when it still holds this holder's token.
 */
import { randomBytes } from 'node:crypto';
import {
  closeSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, utimesSync, writeSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const LOCK_STALE_MS = 60_000;
export const LOCK_HEARTBEAT_MS = 15_000;

function readLock(file) {
  try {
    const text = readFileSync(file, 'utf8');
    const st = statSync(file);
    let j = null;
    try { j = JSON.parse(text); } catch { j = null; }
    return { text, mtimeMs: st.mtimeMs, holder: j && typeof j === 'object' ? j : null };
  } catch { return null; }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}

/** Is this lock abandoned? */
export function isStale(lock, { now = Date.now(), staleMs = LOCK_STALE_MS, host = os.hostname() } = {}) {
  if (!lock) return true;
  if (now - lock.mtimeMs > staleMs) return true;
  const h = lock.holder;
  if (!h) return now - lock.mtimeMs > 5_000; // unreadable content: give a writer 5 s to fill it
  if (h.host === host && !pidAlive(h.pid)) return true;
  return false;
}

/**
 * Take the lock. `{ok: true, release(), token}` or `{ok: false, reason:
 * 'busy', holder: {pid, startedAt}}`. Never throws for a held lock.
 */
export function acquireLock(file, { staleMs = LOCK_STALE_MS, heartbeatMs = LOCK_HEARTBEAT_MS, now = Date.now } = {}) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const token = randomBytes(12).toString('hex');
  const body = JSON.stringify({ pid: process.pid, host: os.hostname(), startedAt: new Date(now()).toISOString(), token });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = openSync(file, 'wx', 0o600);
      try { writeSync(fd, body); } finally { closeSync(fd); }
      const timer = setInterval(() => {
        try { const t = new Date(); utimesSync(file, t, t); } catch { /* gone */ }
      }, heartbeatMs);
      if (typeof timer.unref === 'function') timer.unref();
      let released = false;
      return {
        ok: true,
        token,
        release() {
          if (released) return;
          released = true;
          clearInterval(timer);
          const cur = readLock(file);
          if (cur && cur.holder && cur.holder.token === token) { try { unlinkSync(file); } catch { /* gone */ } }
        },
      };
    } catch (err) {
      if (!err || err.code !== 'EEXIST') throw err;
    }
    const cur = readLock(file);
    if (cur && !isStale(cur, { now: now(), staleMs })) {
      return { ok: false, reason: 'busy', holder: cur.holder ? { pid: cur.holder.pid, startedAt: cur.holder.startedAt } : null };
    }
    if (!cur) continue; // vanished between the two reads: try again
    // Take over: move exactly the lock judged stale out of the way, and check it.
    const tomb = `${file}.stale-${process.pid}-${randomBytes(4).toString('hex')}`;
    try { renameSync(file, tomb); } catch { continue; }
    let moved = null;
    try { moved = readFileSync(tomb, 'utf8'); } catch { moved = null; }
    if (moved !== cur.text) {
      // Not the lock we judged: another process took over first. Put it back.
      try { linkSync(tomb, file); } catch { /* a newer lock exists: theirs stands */ }
      try { unlinkSync(tomb); } catch { /* best effort */ }
      return { ok: false, reason: 'busy', holder: null };
    }
    try { unlinkSync(tomb); } catch { /* best effort */ }
  }
  return { ok: false, reason: 'busy', holder: null };
}

/** Run `fn` holding the lock; `{ok: false, reason: 'busy'}` when another run holds it. */
export async function withSetupLock(file, fn, opts) {
  const l = acquireLock(file, opts);
  if (!l.ok) return l;
  try { return await fn(); } finally { l.release(); }
}
