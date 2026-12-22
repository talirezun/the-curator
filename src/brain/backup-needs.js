/**
 * src/brain/backup-needs.js — v4.12.0 (C-10): when Backup says ◆ needs you.
 * Pure, rules as DATA. A need is something that will not fix itself; a state
 * (changes waiting to come in, another computer's old backup, originals that
 * stay on this computer by design) is never a need.
 *
 * Input `s`: { configured, lastBackupAt, lastRun:{ok,code}|null, token:
 * 'works'|'refused'|'unknown', mergeInProgress, pending, oldestPendingAt, now,
 * report:{secretsInRepo, nestedRepos}|null }.
 * `oldestPendingAt` unknown (null) ⇒ the stale rule never fires (never a guess).
 */

export const STALE_MS = 3 * 24 * 60 * 60 * 1000;

/** The existing describeSyncError codes for auth / push refused / merge stopped. */
export const FAILED_CODES = new Set([
  'sync-token-rejected', 'sync-token-no-access', 'sync-repo-not-found', 'sync-remote-ahead', 'sync-push-refused', 'sync-merge-conflict',
]);

export const BACKUP_NEED_RULES = Object.freeze([
  { id: 'never-backed-up', when: (s) => s.configured === true && !s.lastBackupAt, fix: 'back-up-now' },
  { id: 'last-run-failed', when: (s) => !!(s.lastRun && s.lastRun.ok === false && FAILED_CODES.has(s.lastRun.code)
      // v4.20.0: one trouble is one need. A run that failed on the token is the need below.
      && !(s.token === 'refused' && /^sync-token-/.test(s.lastRun.code))), fix: 'by-code' },
  { id: 'token-refused', when: (s) => s.token === 'refused', fix: 'replace-token' },
  { id: 'merge-stopped', when: (s) => s.mergeInProgress === true, fix: 'back-up-now' },
  { id: 'stale-changes', when: (s) => s.pending > 0 && typeof s.oldestPendingAt === 'string' && Number.isFinite(Date.parse(s.oldestPendingAt))
      && s.now - Date.parse(s.oldestPendingAt) >= STALE_MS, fix: 'back-up-now' },
  { id: 'secret-in-repo', when: (s) => !!(s.report && s.report.secretsInRepo > 0), fix: 'open-report' },
  { id: 'nested-repo', when: (s) => !!(s.report && Array.isArray(s.report.nestedRepos) && s.report.nestedRepos.length > 0), fix: 'open-report' },
]);

export const NOT_NEEDS = Object.freeze(['incoming-changes', 'other-computer-old-backup', 'originals']);

const DAY = 24 * 60 * 60 * 1000;

/** The needs for a state, in rule order. Never throws. */
export function backupNeeds(s) {
  if (!s || s.configured !== true) return [];
  const now = Number.isFinite(s.now) ? s.now : Date.now();
  const st = { ...s, now };
  const out = [];
  for (const r of BACKUP_NEED_RULES) {
    let hit = false;
    try { hit = !!r.when(st); } catch { hit = false; }
    if (!hit) continue;
    const need = { id: r.id, fix: r.fix };
    if (r.id === 'stale-changes') { need.days = Math.floor((now - Date.parse(st.oldestPendingAt)) / DAY); need.count = st.pending; }
    if (r.id === 'last-run-failed') need.code = st.lastRun.code;
    if (r.id === 'nested-repo') need.count = st.report.nestedRepos.length;
    if (r.id === 'secret-in-repo') need.count = st.report.secretsInRepo;
    out.push(need);
  }
  return out;
}

/** Back up now is the page's ONE primary only when there is something to send or a need. */
export function backupPrimary({ pending, needs }) {
  return (Number.isInteger(pending) && pending > 0) || (Array.isArray(needs) && needs.length > 0) ? 'back-up-now' : null;
}
