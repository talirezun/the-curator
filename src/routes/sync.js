import { Router } from 'express';
import { execFile } from 'child_process';
import {
  isConfigured, getStatus, getBackupReport, getPendingChanges, getRemoteStatus, remoteErrorMessage, setup, preflightSetup, syncRefusalOf,
  SETUP_MODES, push, pull, sync, disconnect, setAsideForeignSyncRepo, describeSyncError, remoteErrorCode, replaceToken, REPLACE_TOKEN_MESSAGES,
} from '../brain/sync.js';
import { noteRemoteStatus } from '../brain/tray-summary.js';
import { hasActiveWrites, conflictResponse } from '../brain/write-registry.js';
// v3.76.0: a pull can bring domains this Mac has never seen — record their
// identity colour (src/brain/domain-identity.js). Never throws.
import { recordDomainIdentities } from '../brain/domain-identity.js';
// v3.89.2: one sync at a time, and a record of it that outlives the request
// that started it — see src/brain/sync-job.js for the measured report.
import { runSyncJob, getSyncJob, SyncBusyError } from '../brain/sync-job.js';
import { noteWrite } from '../brain/git-limit.js';
// v4.2.1: the deletion guard's refusals and the confirmations that answer them.
import { isDeletionCode, confirmedTokens } from '../brain/sync-deletions.js';
// v4.13.0: the opt-in automatic backup (push only, off by default).
import { autoBackupStatus, autoBackupSummary, noteAutoBackupChanged } from '../brain/auto-backup.js';

const router = Router();

/**
 * v3.0.1-beta.8: refuse sync operations while any wiki write is in flight.
 * Sync runs git operations on the wiki repo — `git pull --no-rebase -X theirs`
 * can race writes in progress, and `git add -A` would snapshot a half-written
 * batch. Even with the atomic-write fix making torn files impossible, sync
 * pulling DURING an ingest produces nonsensical commit boundaries (half of a
 * source's pages on one side of the commit, half on the other).
 */
function guardConcurrent(action) {
  return (req, res, next) => {
    if (hasActiveWrites()) {
      const { status, body } = conflictResponse(action);
      return res.status(status).json(body);
    }
    next();
  };
}

// A second start while a sync is running is REFUSED, never run beside the
// first (two concurrent syncs race each other's refs, and the loser used to
// tell the user it "stopped early" — read as "cancelled").
function busyResponse(res, err) {
  return res.status(409).json({ error: err.message, code: err.code, running: err.running });
}
// Every failure answers in ONE shape, {error, detail?, code?} (2026-11-19):
// `error` a plain sentence, `detail` the sanitised git text for support (no
// credential, the home folder as ~), `code` a stable id the page can attach a
// control to. Before, an unrecognised failure answered with git's own text.
//
// The job record and the route's own answer come from the SAME call
// (v3.99.2 audit: the job used to upgrade an unrecognised failure through
// toUserError while the route answered sync-failed, so the page that started
// a run and the page following it showed two codes for one failure).
// describeSyncError does that upgrade itself now, for both.
const JOB_OPTS = { describeError: (err) => describeSyncError(err) };

// THE DELETION GUARD (v4.2.1). A push, pull or sync that would delete more
// than a page or two is refused by brain/sync.js before anything changes, and
// passes only with the `confirmDeletions` token(s) that refusal returned
// (a string or an array; anything else is dropped). A request without one —
// the Context page's Sync button, any API client — is always refused, and the
// refusal is recorded on the sync job, so the Sync page can show it. 409 with
// {error, code, details}: a question, not a crash.
function runOpts(req) {
  return { confirmDeletions: confirmedTokens(req.body && req.body.confirmDeletions) };
}
function syncFailure(res, err) {
  const refusal = syncRefusalOf(err);
  if (refusal && isDeletionCode(refusal.code)) {
    return res.status(409).json({ error: refusal.message, code: refusal.code, details: refusal.details });
  }
  return res.status(500).json(describeSyncError(err));
}
const CONNECT_JOB_OPTS = { describeError: (err) => describeSyncError(err, { context: 'connect' }) };
const DISCONNECT_JOB_OPTS = { describeError: (err) => describeSyncError(err, { context: 'disconnect' }) };

// The running job and the last finished one. Read by the Sync view when it
// mounts and while it waits on a run it did not start (a reload, another
// view's Sync button). Local and instant: no repository call.
router.get('/job', (req, res) => {
  res.json(getSyncJob());
});

router.get('/status', async (req, res) => {
  try {
    // v4.13.0 (CONTRACT §1.7): the automatic backup's state rides the ONE
    // status reading the shell already polls (no second fetch).
    let auto = null;
    try { auto = await autoBackupSummary(); } catch { auto = null; }
    // v4.22.0: and the running backup with its steps, so an automatic one can be shown live, and when a
    // handoff last travelled by the fast lane (this computer's own files; no git, no request).
    // `phone`: the copy that follows an automatic backup too short to be seen going.
    const status = await getStatus();
    const { running: job, last, phone } = getSyncJob();
    // `lastTry`: a person's backup that failed, so that Home knows it after the page was loaded again (a kind, a code and a time).
    // Not the question before a deletion: only Backup asks that again, and Cancel there is not known here.
    const lastTry = last && last.state === 'failed' && (last.kind === 'sync' || last.kind === 'push') && !isDeletionCode(last.code)
      ? { kind: last.kind, ok: false, code: typeof last.code === 'string' && last.code ? last.code : null, at: last.finishedAt || null }
      : null;
    res.json({ ...status, auto, job, phone, lastHandoff: await lastHandoff(), lastTry });
  } catch (err) {
    res.status(500).json(describeSyncError(err));
  }
});

/** The fast lane's last handoff: { at, direction: 'in'|'out', from: computer's name|null } or null. Never throws. */
async function lastHandoff() {
  try {
    const st = await (await import('../brain/lane.js')).laneStatus();
    const t = (v) => Date.parse(v || '') || 0;
    if (!st.enabled || !(t(st.lastSentAt) || t(st.lastReceivedAt))) return null;
    if (t(st.lastSentAt) >= t(st.lastReceivedAt)) return { at: st.lastSentAt, direction: 'out', from: null };
    const newest = [...st.computers].sort((a, b) => t(b.receivedAt) - t(a.receivedAt))[0];
    return { at: st.lastReceivedAt, direction: 'in', from: (newest && newest.name) || null };
  } catch { return null; }
}

// ── v4.13.0 (N-5, CONTRACT §1.7): the opt-in automatic backup ───────────────
// GET → { ok, enabled, intervalMin, last:{at,outcome}|null, nextAt|null, paused }
// PUT { enabled: boolean } → the same. This computer only; off by default.
router.get('/auto', async (req, res) => {
  try {
    res.json({ ok: true, ...(await autoBackupStatus()) });
  } catch {
    res.status(500).json({ ok: false, code: 'auto-backup-failed', error: 'The automatic backup setting could not be read.' });
  }
});

// guardConcurrent like every mutating sibling (test-route-write-guards' single rule): switching it
// while pages are being written is refused with the same 409 and can be pressed again.
router.put('/auto', guardConcurrent('change automatic backup'), async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.enabled !== 'boolean') {
    return res.status(400).json({ ok: false, code: 'invalid-body', error: 'Send { "enabled": true } or { "enabled": false }.' });
  }
  if (body.enabled && !isConfigured()) {
    return res.status(409).json({ ok: false, code: 'sync-not-configured', error: 'Connect your backup on GitHub first — then it can back up automatically.' });
  }
  try {
    const { setAutoBackup } = await import('../brain/config.js');
    setAutoBackup(body.enabled);
  } catch (err) {
    if (err && err.code === 'config_unreadable') return res.status(409).json({ ok: false, code: 'config_unreadable', error: err.message });
    if (err && err.code === 'invalid-body') return res.status(400).json({ ok: false, code: 'invalid-body', error: err.message });
    return res.status(500).json({ ok: false, code: 'auto-backup-failed', error: 'The setting could not be saved.' });
  }
  await noteAutoBackupChanged(body.enabled);
  res.json({ ok: true, ...(await autoBackupStatus()) });
});

// ── v4.18.0: the fast lane (handoffs between this person's computers) ─────────
// CONTRACT-v4180 §6 (exact): GET → { ok, on, state: "off"|"ok"|"paused"|
// "identity-conflict"|"git-too-old"|"refused", lastSent, lastReceived,
// words: { simple, pro }, detail } — `detail` is additive (the full status).
// POST { on: boolean } → the same. Per-computer config key `laneOn`, OFF by
// default; the ONE explicit "Keep your computers in step?" press.
router.get('/lane', async (req, res) => {
  try {
    const { laneContractStatus } = await import('../brain/lane.js');
    res.json({ ok: true, ...(await laneContractStatus()) });
  } catch {
    res.status(500).json({ ok: false, code: 'lane-failed', error: 'The fast lane setting could not be read.' });
  }
});

router.post('/lane', guardConcurrent('change the fast lane'), async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.on !== 'boolean') {
    return res.status(400).json({ ok: false, code: 'invalid-body', error: 'Send { "on": true } or { "on": false }.' });
  }
  if (body.on && !isConfigured()) {
    return res.status(409).json({ ok: false, code: 'sync-not-configured', error: 'Connect your backup on GitHub first — then your computers can be kept in step.' });
  }
  try {
    const { setFastLaneEnabled, laneContractStatus } = await import('../brain/lane.js');
    await setFastLaneEnabled(body.on);
    // The presence answer is kept for 60 s and carries the lane: drop THAT (and only that) so Home shows the new state at once.
    try { (await import('./computers.js')).invalidatePresence(); } catch { /* the next read is at most a minute late */ }
    return res.json({ ok: true, ...(await laneContractStatus()) });
  } catch (err) {
    if (err && err.code === 'config_unreadable') return res.status(409).json({ ok: false, code: 'config_unreadable', error: err.message });
    return res.status(500).json({ ok: false, code: 'lane-failed', error: 'The setting could not be saved.' });
  }
});

// v4.18.0 audit M5: the way out of an identity conflict with ONE writer
// (user data restored from an older copy). GET previews: { ok, tip, safe } —
// `safe` only when GitHub's copy of this computer's branch holds nothing this
// computer lacks. POST { confirm: <the previewed tip or null> } adopts it as
// the lane's new start, re-checked under the lane's lock; a real second
// writer is refused `lane-identity-conflict` and nothing changes.
const RESTART_WORDS = Object.freeze({
  'lane-not-in-conflict': 'The fast lane is not stopped, so there is nothing to restart.',
  'lane-not-connected': 'Connect your backup on GitHub first.',
  'lane-identity-unavailable': 'This computer has no identity of its own yet.',
  'lane-identity-conflict': 'Another computer really is sending as this one: GitHub holds handoffs this computer does not have. Nothing was changed.',
  'lane-restart-moved': 'GitHub’s copy changed since the check. Check again.',
  'lane-busy': 'The fast lane is busy. Try again in a moment.',
});
router.get('/lane/restart', async (req, res) => {
  try {
    const { laneRestartPreview } = await import('../brain/lane.js');
    const r = await laneRestartPreview();
    if (!r.ok) return res.status(409).json({ ok: false, code: r.code, error: RESTART_WORDS[r.code] || 'It could not be checked just now.' });
    return res.json({ ok: true, tip: r.tip, safe: r.safe, ...(r.safe ? {} : { code: r.code, error: RESTART_WORDS[r.code] }) });
  } catch {
    return res.status(500).json({ ok: false, code: 'lane-failed', error: 'It could not be checked just now.' });
  }
});
router.post('/lane/restart', guardConcurrent('restart the fast lane'), async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || !('confirm' in body)
    || !(body.confirm === null || (typeof body.confirm === 'string' && /^[0-9a-f]{40,64}$/.test(body.confirm)))) {
    return res.status(400).json({ ok: false, code: 'invalid-body', error: 'Send { "confirm": <the checked snapshot> }.' });
  }
  try {
    const { laneRestart, laneContractStatus } = await import('../brain/lane.js');
    const r = await laneRestart({ confirm: body.confirm });
    if (!r.ok) return res.status(409).json({ ok: false, code: r.code, error: RESTART_WORDS[r.code] || 'It could not be restarted just now.' });
    return res.json({ ok: true, ...(await laneContractStatus()) });
  } catch {
    return res.status(500).json({ ok: false, code: 'lane-failed', error: 'It could not be restarted just now.' });
  }
});

// ── v4.12.0 (C-9 · C-10 · C-11): the Backup page ─────────────────────────────
// The page's ONE read. Local: the remote check's cached result, never a fetch.
router.get('/overview', async (req, res) => {
  try {
    const { isConfigured: configured, getSyncOverview } = await import('../brain/sync.js');
    if (!configured()) {
      return res.status(409).json({ ok: false, code: 'sync-not-configured', error: 'Backup is not connected on this computer.' });
    }
    const o = await getSyncOverview();
    let others = [];
    let thisComputer = o.thisComputer;
    try {
      const { readComputers } = await import('./computers.js');
      const c = await readComputers();
      others = c.others.map((x) => ({ key: x.key, name: x.name, lastBackupAt: x.lastBackupAt, lastBackupKnown: x.lastBackupKnown,
        waitingForIt: Number.isInteger(x.waitingForIt) ? x.waitingForIt : null, savesWaiting: Array.isArray(x.savesWaiting) ? x.savesWaiting.length : 0 }));
      thisComputer = { key: c.thisComputer.key, name: c.thisComputer.name, ...o.thisComputer };
    } catch { /* names unknown: keys only */ }
    // v4.22.0: the phone's copy, as far as this computer knows it (cloud-publish.js phoneCopyState); null when off.
    const phone = await (await import('../brain/cloud-publish.js')).phoneCopyState();
    res.json({ ok: true, ...o, thisComputer, others, phone });
  } catch (err) {
    res.status(500).json(describeSyncError(err));
  }
});

// The original files that stay on this computer (raw/, git-ignored by design).
// Works connected or not; lstat only; the Time Machine line on macOS only.
router.get('/originals', async (req, res) => {
  try {
    const { getOriginals } = await import('../brain/sync.js');
    const { timeMachineState } = await import('../brain/time-machine.js');
    const { countGarbledNames } = await import('../brain/raw-names.js');
    const { getDomainsDir } = await import('../brain/config.js');
    const o = await getOriginals();
    let garbledCount = 0;
    const garbledDomains = [];
    for (const d of o.domains) {
      if (d.readonly) continue;
      const n = await countGarbledNames(d.domain);
      if (Number.isInteger(n) && n > 0) { garbledCount += n; garbledDomains.push(d.domain); }
    }
    let timeMachine = null;
    try { timeMachine = await timeMachineState(getDomainsDir()); } catch { timeMachine = null; }
    res.json({
      ok: true, count: o.count, bytes: o.bytes,
      domains: o.domains.map(({ readonly, ...rest }) => rest),
      list: o.list, listTruncated: o.listTruncated,
      garbled: { count: garbledCount, domains: garbledDomains },
      timeMachine,
      platform: process.platform,
    });
  } catch (err) {
    res.status(500).json({ ok: false, code: 'originals-failed', error: 'The Curator could not read the original files.' });
  }
});

/**
 * The command that SHOWS a folder (argv only). On a Mac it is `open -R`:
 * Finder reveals the folder in its parent and never launches it, even when
 * its name ends in .app (fix round 3). null where showing is not supported.
 */
export function revealCommand(platform, dir) {
  if (platform === 'darwin') return ['open', ['-R', dir]];
  if (platform === 'win32') return ['explorer.exe', [dir]];
  return null;
}
let revealOriginals = (dir, cb) => {
  const c = revealCommand(process.platform, dir);
  if (!c) return cb(Object.assign(new Error('unsupported'), { code: 'reveal-unsupported' }));
  if (process.platform === 'win32') return execFile(c[0], c[1], () => cb(null));
  return execFile(c[0], c[1], (err) => cb(err || null));
};
/** TEST-ONLY: replace the folder opener. */
export function __setOriginalsRevealerForTest(fn) { if (typeof fn === 'function') revealOriginals = fn; }
let revealPlatform = () => process.platform;
/** TEST-ONLY */
export function __setRevealPlatformForTest(fn) { revealPlatform = typeof fn === 'function' ? fn : () => process.platform; }

// Show in Finder / Explorer for ONE domain's raw/ folder. The body names a
// domain only (checked against listDomains); the folder is realpath-contained
// in that domain. Never a path from the body.
router.post('/originals/reveal', guardConcurrent('show the original files'), async (req, res) => {
  const domain = req.body && typeof req.body.domain === 'string' ? req.body.domain : '';
  if (revealPlatform() !== 'darwin' && revealPlatform() !== 'win32') {
    return res.status(501).json({ ok: false, code: 'reveal-unsupported', error: 'Showing a folder is not available on this system.' });
  }
  try {
    const { listDomains, domainPath } = await import('../brain/files.js');
    if (!domain || !(await listDomains()).includes(domain)) {
      return res.status(404).json({ ok: false, code: 'no-originals', error: 'That domain has no original files here.' });
    }
    const { lstat, realpath } = await import('fs/promises');
    const pathMod = (await import('path')).default;
    const dom = domainPath(domain);
    const raw = pathMod.join(dom, 'raw');
    let ok = false;
    try {
      const st = await lstat(raw);
      if (st.isDirectory() && !st.isSymbolicLink()) {
        const [rr, rd] = await Promise.all([realpath(raw), realpath(dom)]);
        ok = rr === pathMod.join(rd, 'raw');
      }
    } catch { ok = false; }
    if (!ok) return res.status(404).json({ ok: false, code: 'no-originals', error: 'That domain has no original files here.' });
    revealOriginals(raw, (err) => {
      if (err) return res.status(500).json({ ok: false, code: 'reveal-failed', error: 'The folder could not be opened.' });
      res.json({ ok: true });
    });
  } catch {
    res.status(500).json({ ok: false, code: 'reveal-failed', error: 'The folder could not be opened.' });
  }
});

// v4.12.0 fix round 2 (H4): Show in Finder / Explorer for the knowledge
// folder itself — the page names no path in Simple. No body is read: the
// folder is this install's own (getDomainsDir), never a path from a request.
// Fix round 3: `stat`, not `lstat` — a knowledge folder that is a symlink
// to a folder is supported, so it is shown too.
router.post('/folder/reveal', guardConcurrent('show the knowledge folder'), async (req, res) => {
  if (revealPlatform() !== 'darwin' && revealPlatform() !== 'win32') {
    return res.status(501).json({ ok: false, code: 'reveal-unsupported', error: 'Showing a folder is not available on this system.' });
  }
  try {
    const { getDomainsDir } = await import('../brain/config.js');
    const { stat } = await import('fs/promises');
    const dir = getDomainsDir();
    let ok = false;
    try { ok = (await stat(dir)).isDirectory(); } catch { ok = false; }
    if (!ok) return res.status(404).json({ ok: false, code: 'no-folder', error: 'The knowledge folder is not there.' });
    revealOriginals(dir, (err) => {
      if (err) return res.status(500).json({ ok: false, code: 'reveal-failed', error: 'The folder could not be opened.' });
      res.json({ ok: true });
    });
  } catch {
    res.status(500).json({ ok: false, code: 'reveal-failed', error: 'The folder could not be opened.' });
  }
});

// What is and is not in the backup: read by the Sync page. Local (no fetch) and
// writes nothing, so it needs no guard, but it walks the folder, which is why it
// is its own route and not part of /status, which the rail badge polls.
router.get('/backup-report', async (req, res) => {
  try {
    res.json(await getBackupReport());
  } catch (err) {
    res.status(500).json(describeSyncError(err));
  }
});

// What the next sync sends and brings in, by domain and by file (phase 5,
// the Sync page's Pro Changes tab). LOCAL and read-only: brain/sync.js
// getPendingChanges() runs git reads only (argv-only git()), never a fetch,
// and writes nothing, so it needs no guard. Credential-shaped names are never
// listed (only counted, as `heldBack`); each list is capped
// (PENDING_LIST_CAP, with `truncated` and the true `total`). Not connected:
// 409 {error, code: 'sync-not-configured'}, the code Replace token answers with.
router.get('/pending', async (req, res) => {
  try {
    if (!isConfigured()) {
      return res.status(409).json({
        error: 'Backup is not connected on this computer, so nothing is pending. Connect a repository first.',
        code: 'sync-not-configured',
      });
    }
    res.json(await getPendingChanges());
  } catch (err) {
    res.status(500).json(describeSyncError(err));
  }
});

/**
 * "How much is waiting on GitHub" — the two-machine question that
 * /status structurally cannot answer, because `git status --porcelain` only
 * ever sees this machine.
 *
 * SEPARATE FROM /status ON PURPOSE, and the separation is the design:
 * /status is local-only and instant, and the rail badge polls it on a 60s
 * timer plus every view change. This route runs a real `git fetch` against
 * GitHub, so folding it into /status would have put a network round-trip on
 * that hot path. Callers opt into the cost by choosing this URL.
 *
 * Never guarded by guardConcurrent — unlike its mutating siblings below, a
 * fetch writes only remote-tracking refs inside the git dir and cannot touch
 * a file under the domains folder, so it has nothing to race an in-flight
 * INGEST for. getRemoteStatus() explains the rest, including why a failure
 * comes back as behindFiles:null and never as a reassuring 0.
 *
 * CORRECTION — the paragraph above used to continue "so the worst a
 * collision can do is degrade this badge to unknown". That was measured and
 * it was false, in the direction that mattered: writing a remote-tracking
 * ref DOES race a concurrent pull, because pull() writes the same ref, and
 * the loser was the USER'S PULL — it aborted before merging in 11 of 12
 * runs against real git. guardConcurrent was never the right instrument
 * (it guards wiki writes, not git-internal ref writes) and is still not
 * added here; the fix is in brain/sync.js, where gitFetch() serialises
 * every fetch this process issues and pull() no longer treats its own
 * reporting fetch as fatal. Recorded rather than quietly reworded, because
 * a comment asserting a safety property the code does not have is what
 * stopped this being found earlier.
 */
router.get('/remote-status', async (req, res) => {
  try {
    const payload = await getRemoteStatus();
    // Feed the menubar widget's observation cache from the check the sync
    // badge is ALREADY making. brain/sync.js exposes no non-fetching
    // accessor — getRemoteStatus() is "cache hit ? return : git fetch", and
    // maxAgeMs: 0 does not help because remoteCacheTtl returns 0 for a
    // successful payload, so the freshness test fails and it fetches. So the
    // tray does not read that cache; it renders whatever a completed check
    // last reported. This line is what keeps that observation warm, and it
    // adds NO fetch of its own — a second fetch site is the recorded
    // incident where the user's own pull aborted 11 times out of 12.
    noteRemoteStatus(payload);
    res.json(payload);
  } catch (err) {
    // getRemoteStatus() already converts a failed CHECK into a well-formed
    // "unknown" payload; reaching here means something outside that (e.g.
    // config unreadable). Answer in the same shape rather than a bare 500,
    // so a caller has exactly one contract to render.
    res.status(200).json({
      configured: true,
      remoteChecked: false,
      behindFiles: null,
      behindCommits: null,
      files: [],
      checkedAt: new Date().toISOString(),
      // Same rule as getRemoteStatus()'s own failure path, via the same
      // helper: map what is mappable, and never echo a raw git error on an
      // endpoint that is polled in the background — it embeds absolute paths
      // and, with a real remote, a credential-bearing URL. The sibling routes
      // below answer {error, detail, code} (describeSyncError) because their
      // errors reach a user who just clicked a button; no `detail` is sent
      // from this poll.
      remoteError: remoteErrorMessage(err),
      remoteErrorCode: remoteErrorCode(err),
    });
  }
});

/**
 * NON-DESTRUCTIVE preview of what connecting would do — the count that has
 * to reach the user BEFORE they click Connect.
 *
 * A POST, not a GET, and that is not a style choice: it carries a GitHub PAT
 * in the body. A GET would put the token in a URL, where it lands in the
 * server's own request handling, in browser history, and in anything that
 * logs a path. It is also POST so the cross-origin guard in server.js
 * applies — the guard covers mutating METHODS, and while this route mutates
 * nothing, a page in another tab must not be able to drive an authenticated
 * GitHub fetch on the user's token.
 *
 * Guarded on the same grounds as /setup: it reads the whole domains work-tree
 * to produce its number, so an ingest landing mid-assessment would make that
 * number describe a folder that no longer exists. A 409 the user can retry is
 * better than a wrong count on the screen that decides whether files are
 * overwritten.
 */
router.post('/preflight', guardConcurrent('check Backup'), async (req, res) => {
  try {
    const { repoUrl, token } = req.body;
    if (!repoUrl) return res.status(400).json({ error: 'repoUrl is required' });
    if (!token)   return res.status(400).json({ error: 'token is required' });
    res.json(await preflightSetup(repoUrl, token));
  } catch (err) {
    // A repository address or token Connect cannot use (v4.1.2, audit S6) is
    // the person's input, named by field: 400, not a server failure.
    const refusal = syncRefusalOf(err);
    if (refusal && (refusal.code === 'invalid-repo-url' || refusal.code === 'invalid-token')) {
      return res.status(400).json({ ok: false, error: refusal.message, code: refusal.code, details: refusal.details });
    }
    res.status(500).json({ ok: false, ...describeSyncError(err, { context: 'connect' }) });
  }
});

// Amendment 1 (the sync fix round): "Another install already syncs this
// folder" is no longer a dead end. This RENAMES the other connection's folder
// (`<parent>/.knowledge-git`) to `.knowledge-git-set-aside-<date>` beside it —
// never a delete — so the connect can go on. brain/sync.js
// setAsideForeignSyncRepo() holds every refusal (connected, a sync running,
// git's lock files, a live write lock, a link, the folder not the one the
// person confirmed) and re-checks afterwards; a second press answers
// `already: true`. Guarded like /setup: a page write in flight is refused;
// the brain runs the rename inside the sync job's one-at-a-time gate, so a
// sync, a connect or a second press cannot run beside it (409 sync_running).
// Body: {folder} — REQUIRED, the folder the confirm named, as it was shown.
// Without it (no body, an empty or non-string folder): 400
// `set-aside-folder-missing`, and nothing moves.
router.post('/set-aside-foreign', guardConcurrent('set the other connection aside'), async (req, res) => {
  const folder = req.body && typeof req.body.folder === 'string' && req.body.folder.trim() ? req.body.folder : null;
  if (folder === null) {
    return res.status(400).json({
      error: 'Say which folder to set aside: the request named none, so nothing was moved.',
      code: 'set-aside-folder-missing',
    });
  }
  try {
    res.json(await setAsideForeignSyncRepo({ expectFolder: folder }));
  } catch (err) {
    const refusal = syncRefusalOf(err);
    if (refusal) {
      return res.status(refusal.code === 'set-aside-folder-missing' ? 400 : 409)
        .json({ error: refusal.message, code: refusal.code, details: refusal.details });
    }
    res.status(500).json(describeSyncError(err));
  }
});

// Guarded on the same grounds as its four siblings below: setup() runs
// `git add -A` + commit + push across the domains work-tree, so running it
// mid-ingest snapshots a half-written document — "half of a source's pages on
// one side of the commit, half on the other", exactly as guardConcurrent's
// docblock above describes. It was the only mutating route in this file
// without the middleware.
router.post('/setup', guardConcurrent('set up Backup'), async (req, res) => {
  try {
    const { repoUrl, token, mode, confirmOverwrite, leaveOut } = req.body;
    if (!repoUrl) return res.status(400).json({ error: 'repoUrl is required' });
    if (!token)   return res.status(400).json({ error: 'token is required' });
    if (!SETUP_MODES.includes(mode))
      return res.status(400).json({ error: `mode must be one of ${SETUP_MODES.join(', ')}` });
    // Connected already (audit S9): a second connect would re-point this
    // install's history at another repository with no question asked.
    // Replace token changes the token; Disconnect then Connect changes the
    // repository, through the connect screen's own checks.
    if (isConfigured()) {
      return res.status(409).json({
        error: 'Backup is already connected on this computer. To use a different repository, choose ' +
               'Disconnect first, then connect again. To change only the GitHub token, open Setup › GitHub access.',
        code: 'already-connected', details: {},
      });
    }

    // `confirmOverwrite` is the ONLY way to reach setup()'s destructive
    // branch, and it is compared with === true rather than coerced. A
    // truthy-string check would let `"false"` through, which is exactly the
    // shape v3.30.0 refused for `safeToQuit`. A client that does not send
    // the field — curl, an older frontend, the pre-redesign shell that used
    // to be reachable at /old before it was deleted in v3.41.0 (/old now
    // just redirects to /) — therefore CANNOT overwrite anything; it gets
    // the refusal instead. That was always the point: a frozen connect form
    // that cannot be taught a new dialog means the safety has to live on
    // this side of the wire, and that still holds for any client today.
    const result = await runSyncJob('setup', async () => {
      const r = await setup(repoUrl, token, mode, { confirmOverwrite: confirmOverwrite === true, leaveOut });
      await recordDomainIdentities();
      return r;
    }, CONNECT_JOB_OPTS);
    // `success` is about the backup, not the connection: a folder that was left
    // out because it has its own git history was NOT backed up. Connected, and
    // said so, but never a plain success.
    // v4.17.1 (review M4): the reply's status is read AFTER the job's writes, never a reading kept from before them.
    noteWrite();
    res.json({ success: !result.partial, ...result, ...(await getStatus()) });
  } catch (err) {
    if (err instanceof SyncBusyError) return busyResponse(res, err);
    // A REFUSAL IS NOT A CRASH. setup()'s guards raise a written sentence
    // plus a machine-readable code and the numbers behind it; answering 409
    // with all three lets the UI render a decision panel instead of a red
    // error box, which is the difference between "you cannot do that" and
    // "here is what to do instead". 500 stays for everything unrecognised.
    const refusal = syncRefusalOf(err);
    if (refusal) return res.status(409).json({ error: refusal.message, ...refusal });
    res.status(500).json(describeSyncError(err, { context: 'connect' }));
  }
});

router.post('/push', guardConcurrent('send this computer\'s folder'), async (req, res) => {
  try {
    if (!isConfigured()) return res.status(400).json({ error: 'Backup is not connected' });
    const opts = runOpts(req);
    res.json(await runSyncJob('push', () => push(opts), JOB_OPTS));
  } catch (err) {
    if (err instanceof SyncBusyError) return busyResponse(res, err);
    syncFailure(res, err);
  }
});

router.post('/pull', guardConcurrent('start from GitHub\'s copy'), async (req, res) => {
  try {
    if (!isConfigured()) return res.status(400).json({ error: 'Backup is not connected' });
    const opts = runOpts(req);
    const pulled = await runSyncJob('pull', async () => {
      const r = await pull(opts);
      await recordDomainIdentities();
      return r;
    }, JOB_OPTS);
    res.json(pulled);
  } catch (err) {
    if (err instanceof SyncBusyError) return busyResponse(res, err);
    syncFailure(res, err);
  }
});

router.post('/sync', guardConcurrent('back up'), async (req, res) => {
  try {
    if (!isConfigured()) return res.status(400).json({ error: 'Backup is not connected' });
    const opts = runOpts(req);
    const synced = await runSyncJob('sync', async () => {
      const r = await sync(opts);
      await recordDomainIdentities();
      return r;
    }, JOB_OPTS);
    res.json(synced);
  } catch (err) {
    if (err instanceof SyncBusyError) return busyResponse(res, err);
    syncFailure(res, err);
  }
});

router.delete('/disconnect', guardConcurrent('disconnect Backup'), async (req, res) => {
  try {
    await runSyncJob('disconnect', () => disconnect(), DISCONNECT_JOB_OPTS);
    res.json({ success: true });
  } catch (err) {
    if (err instanceof SyncBusyError) return busyResponse(res, err);
    res.status(500).json(describeSyncError(err, { context: 'disconnect' }));
  }
});

/**
 * Replace token (2026-11-19): give a CONNECTED Sync a new GitHub token
 * without disconnecting (Disconnect deletes this install's sync history
 * folder). replaceToken() checks the new token against the configured
 * repository first and writes nothing unless GitHub answers; see its docblock.
 *
 * POST, so the cross-origin guard in server.js applies, and the token travels
 * in the body, never in a URL. guardConcurrent and the sync job, like every
 * route here that changes the sync repository: a token swapped in the middle
 * of a push would change the address that push is using.
 *
 * The token is never echoed: not in a success, not in an error (replaceToken
 * scrubs it from every text), and this handler logs nothing.
 */
router.post('/token', guardConcurrent('replace the GitHub token for Backup'), async (req, res) => {
  const out = await replaceBackupToken(req.body && typeof req.body.token === 'string' ? req.body.token : '');
  res.status(out.status).json(out.body);
});
/** The same press from Setup › GitHub access (v4.20.0, routes/github-access.js), which holds the same guard. → { status, body } */
export async function replaceBackupToken(token) {
  try {
    if (!token.trim()) {
      return { status: 400, body: {
        error: REPLACE_TOKEN_MESSAGES['sync-token-missing'],
        code: 'sync-token-missing',
      } };
    }
    const result = await runSyncJob('token', () => replaceToken(token), JOB_OPTS);
    noteWrite();   // review M4: a status from after the token was replaced, never one kept from before
    return { status: 200, body: { success: true, ...result, ...(await getStatus()) } };
  } catch (err) {
    if (err instanceof SyncBusyError) return { status: 409, body: { error: err.message, code: err.code, running: err.running } };
    const refusal = syncRefusalOf(err);
    if (refusal) {
      const body = { error: refusal.message, code: refusal.code };
      if (refusal.detail) body.detail = refusal.detail;
      return { status: refusal.code === 'sync-not-configured' ? 409 : 400, body };
    }
    return { status: 500, body: describeSyncError(err) };
  }
}

export default router;
