/**
 * last-failure.js — THE LAST BACKUP FAILED, ALSO AFTER A RESTART (v4.26.0). sync-job.js keeps a run in memory only, so a
 * restart forgot a failed one until the next try failed too. Here is that one fact, kept until a backup really worked.
 *
 * THIS COMPUTER ONLY: `<user data>/last-backup-failed.json` (0600, atomic), never under domains/, never synced. It holds
 * a kind, a code and a time, each from a closed list or a date: never a sentence, an address or a token. A file that is
 * damaged, or says anything else, reads as nothing.
 *
 * What ends it: knowledge that reached GitHub (sync-job.js `worked`), Disconnect, and, when it failed on the token or the
 * repository, any run in which GitHub accepted them (Replace token). NOT the time of the last backup: a failed run that
 * could fetch moves that too.
 */
import { readFileSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { getLastBackupFailurePath } from './paths.js';
import { writeFileAtomicSync } from './atomic-write.js';
import { FAILED_CODES } from './backup-needs.js';
import { onRunEnded } from './sync-job.js';

const KINDS = new Set(['sync', 'push', 'pull', 'setup', 'token', 'auto-push']);
const ACCESS = new Set(['sync-token-rejected', 'sync-token-no-access', 'sync-repo-not-found']);
let kept;   // undefined = not read yet

const clean = (r) => (r && typeof r === 'object' && KINDS.has(r.kind) && FAILED_CODES.has(r.code) && Number.isFinite(Date.parse(r.at))
  ? { kind: r.kind, code: r.code, at: new Date(Date.parse(r.at)).toISOString() } : null);

/** { kind, code, at } of the failed run no backup made good yet, or null. Never throws. */
export function lastFailure() {
  if (kept === undefined) { try { kept = clean(JSON.parse(readFileSync(getLastBackupFailurePath(), 'utf8'))); } catch { kept = null; } }
  return kept ? { ...kept } : null;
}
/** One run ended: { kind, ok, worked, recorded, code, at }. The page's answer never waits on this file: a write that fails is only forgotten at the next start. */
export function noteRunEnded(r) {
  const was = lastFailure();
  if (r.ok) {
    if (!was) return;
    // "Get only" proves that GitHub lets this token read, not that it may write: it ends only what a "Get only" met.
    const accessOk = ACCESS.has(was.code) && r.kind !== 'setup' && !(was.code === 'sync-token-no-access' && r.kind === 'pull' && was.kind !== 'pull');
    if (!(r.worked || (r.recorded && (r.kind === 'disconnect' || accessOk)))) return;
    kept = null;
    try { rmSync(getLastBackupFailurePath(), { force: true }); } catch { /* read again after a restart; the next backup ends it */ }
    return;
  }
  const now = r.recorded ? clean(r) : null;   // an automatic try is no run of a person's (auto-backup.js)
  if (!now) return;
  kept = now;
  try {
    const file = getLastBackupFailurePath();
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomicSync(file, JSON.stringify({ v: 1, ...now }) + '\n', { encoding: 'utf8', mode: 0o600 });
  } catch { /* in memory it stands */ }
}
onRunEnded(noteRunEnded);

/** TEST-ONLY: as after a restart. */
export function __forgetLastFailureForTest() { kept = undefined; }
