/**
 * src/brain/lane.js — v4.18.0: THE FAST LANE (send and receive).
 *
 * Handoffs and save history (`state/[<project>/]<scope>/<machine>/` — and later
 * the Spec and task reports in the same per-computer folders) reach the
 * person's other computers in about two minutes while the app is open on both,
 * beside Backup and without touching it. Design: docs/multi-harness-architecture.md
 * §7; proof and audit: the 2026-12-12 fast-lane REPORT and AUDIT-FABLE-1.
 *
 * WHAT IT TOUCHES, AND NOTHING ELSE
 *   · GitHub: ONE branch per computer, `curator-state/<machine>`, holding only
 *     this computer's own state files, sent as PARENTED history with
 *     `--force-with-lease` (built in a TEMPORARY index in the lane folder).
 *   · The sync git folder: objects, `refs/curator-lane/<machine>` (what was
 *     received), `refs/curator-lane-sent/<machine>` (our last sent snapshot,
 *     so gc never takes the parent) and, because `git push` updates it,
 *     `refs/remotes/origin/curator-state/<machine>`. Never the work tree, the
 *     index, HEAD, `main`, `refs/remotes/origin/main` or FETCH_HEAD.
 *   · The lane folder (paths.js getStateLaneDir, OUTSIDE the knowledge folder
 *     and the git folder): the send record per repository, the lock, the
 *     status, this computer's deletion records, and the READ-ONLY cache.
 *
 * WHEN: only while the app is open, on a tick of LANE_INTERVAL_MS, and only
 * when this computer turned it on (config `laneOn`, OFF by default). Never
 * while a Backup run holds the gate.
 *
 * ONE TICK FOR EVERYTHING THAT TRAVELS (v4.19.0): the same timer then asks
 * sharedbrain-team.js for the Team projects, if this computer has any. With the
 * lane off and no Team project there is no timer at all (wakeTravel starts it).
 *
 * AN IDLE TICK WRITES NOTHING (v4.19.0): looking is done without the lock; the
 * lock, the send record and the status file are touched only when there is
 * something to send or fetch, or when a fact changed. When the lane last LOOKED
 * lives in memory; the status file keeps the time of its last change. Every git call goes through sync.js's
 * chokepoints (laneGit / laneFetch); no token, URL or path is kept in any
 * status — codes only.
 */
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import { readdir, lstat, readFile, writeFile, mkdir, rename, rm, open, utimes } from 'fs/promises';
import { existsSync, readFileSync, realpathSync } from 'fs';
import { getStateLaneDir } from './paths.js';
import { unfinishedStartPaths } from './start-runs.js';
import { getDomainsDir, getFastLane, setFastLane } from './config.js';
import { writeFileAtomic } from './atomic-write.js';
import { isCredentialPath } from './sync-safety.js';
import { getSyncJob } from './sync-job.js';
import { dayFileOf } from './handoff-format.js';
import {
  laneCacheDir, clearLaneCache, laneFolderRefusal, laneSafeSegment, readOwnDeletions, parseDeletionRecords,
  LANE_INDEX_FILE, LANE_INDEX_VERSION, STATUS_FILE, DELETIONS_MAX_BYTES, newestAt, __resetLaneViewForTest,
} from './lane-read.js';

export const BRANCH_PREFIX = 'refs/heads/curator-state/';
export const RECEIVED_PREFIX = 'refs/curator-lane/';
export const SENT_PREFIX = 'refs/curator-lane-sent/';
const PROBE_PREFIX = 'refs/curator-lane-probe/';
export const DELETIONS_TREE_PATH = '.curator-lane/deletions.jsonl';
export const LANE_MIN_GIT = Object.freeze([2, 29]);

export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export const MAX_FILES = 5000;
export const MAX_SNAPSHOT_BYTES = 64 * 1024 * 1024;
export const MAX_COMPUTERS = 64;
/** Parented history is re-rooted (one orphan snapshot) after this many sends or this long. */
export const REROOT_AFTER_SENDS = 200;
export const REROOT_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDINGS = 20;
const LOCK_STALE_MS = 10 * 60 * 1000;
const BACKOFF_MAX_MS = 30 * 60 * 1000;

export const LANE_INTERVAL_MS = 90 * 1000;
function intervalMs() {
  const t = Number(process.env.CURATOR_TEST_LANE_MS);
  return process.env.CURATOR_TEST_USER_DATA_DIR && Number.isInteger(t) && t >= 200 ? t : LANE_INTERVAL_MS;
}

/** The refusal and pause codes, with the ONE sentence a person reads for each. */
export const LANE_REASONS = Object.freeze({
  'lane-git-too-old': 'The fast lane needs git 2.29 or later on this computer. Backup still works.',
  'lane-split-repo': 'Another Backup folder also governs this knowledge folder. Backup now to see why; the fast lane waits.',
  'lane-folder-changed': 'The knowledge folder is not the one Backup was connected with. The fast lane waits until Backup can run again.',
  'lane-folder-missing': 'The knowledge folder could not be read. Nothing was sent.',
  'lane-folder-unusable': 'The fast lane’s own folder cannot sit inside the knowledge folder or the Backup folder.',
  'lane-identity-unavailable': 'This computer has no identity of its own yet, so the fast lane cannot name its branch.',
  'lane-identity-conflict': 'Another computer is sending as this one (a copied disk or a full restore). The fast lane stopped; nothing was overwritten.',
  'lane-token-refused': 'GitHub refused the token. The fast lane pauses until Back up now works again.',
});

// ── git through sync.js's chokepoints ────────────────────────────────────
let _sync = null;
async function S() { if (!_sync) _sync = await import('./sync.js'); return _sync; }
async function g(args, opts = {}) { return (await S()).laneGit(args, opts); }
async function gText(args, opts = {}) { return String((await g(args, opts)).stdout).trim(); }

let _gitOk = null; // { ok, version }
/** TEST-ONLY: pretend git says `version` (e.g. 'git version 2.28.0'); null restores. */
let _versionOverride = null;
export function __setGitVersionForTest(v) { _versionOverride = v; _gitOk = null; }
/** TEST-ONLY: what the version gate remembers (null = it will ask git again). */
export function __gitGateCacheForTest() { return _gitOk ? { ..._gitOk } : null; }
export function parseGitVersion(text) {
  const m = /git version (\d+)\.(\d+)/.exec(String(text || ''));
  return m ? [Number(m[1]), Number(m[2])] : null;
}
export function gitVersionOk(v) {
  return !!v && (v[0] > LANE_MIN_GIT[0] || (v[0] === LANE_MIN_GIT[0] && v[1] >= LANE_MIN_GIT[1]));
}
async function gitGate() {
  if (_gitOk) return _gitOk.ok;
  let text = _versionOverride;
  if (text === null) { try { text = await gText(['version']); } catch { text = ''; } }
  const v = parseGitVersion(text);
  const ok = gitVersionOk(v);
  // Only a PARSED version is remembered: a failed `git version` (a busy
  // machine, a timeout) is asked again on the next tick, never kept as
  // "too old" for the life of the process (v4.18.0 audit m7).
  if (v) _gitOk = { ok };
  return ok;
}

// ── the folder check, kept ──────────────────────────────────────────────
// v4.22.0: Backup's folder check asks git two `config` questions, and the lane
// asked them on every tick (80 processes an hour, also with no window). Its
// answer is made of git's config file and of where the knowledge folder is, so a
// PASS is kept while both are unchanged; a change to either (this app or anyone
// else) is asked again on the same tick. A refusal is never kept, and neither is
// a repository with no recorded folder (that check also reads the index).
let _folderOk = null;
function folderKey(gitDir, domainsDir) {
  try {
    const text = readFileSync(path.join(gitDir, 'config'), 'utf8');
    if (!/^[ \t]*worktree[ \t]*=/im.test(text)) return null;
    return JSON.stringify([gitDir, text, domainsDir, realpathSync.native(path.resolve(domainsDir))]);
  } catch { return null; }
}
async function folderCheckKept(gitDir, domainsDir) {
  const key = folderKey(gitDir, domainsDir);
  if (key !== null && key === _folderOk) return;
  _folderOk = null;
  await deps.folderCheck();
  _folderOk = key !== null && key === folderKey(gitDir, domainsDir) ? key : null;
}

// ── names ────────────────────────────────────────────────────────────────
const LANE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
export function laneSafeName(m) {
  return typeof m === 'string' && LANE_NAME_RE.test(m) && !m.includes('..') && !m.endsWith('.lock') && !m.endsWith('.');
}
const WIN_DEVICE_RE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;
/** A segment the lane never carries (sender) and never accepts (receiver). */
export function reservedSegment(seg) {
  return seg === 'foundations' || WIN_DEVICE_RE.test(seg) || /[. ]$/.test(seg) || /\.lock$/i.test(seg) || seg.startsWith('.');
}
/** `<domain>/state/[<project>/]<scope>/<machine>/<file>` → parts, or null. */
export function parseLanePath(rel) {
  if (typeof rel !== 'string') return null;
  const p = rel.split('/');
  if (p.length !== 5 && p.length !== 6) return null;
  if (p[1] !== 'state') return null;
  if (!p.every(laneSafeSegment)) return null;
  if (p.some((s, i) => i !== 1 && reservedSegment(s))) return null;
  if (p[0].startsWith('shared-')) return null;
  if (dayFileOf(rel)) return null;   // a kept handoff's day file travels with Backup only (v4.24.1)
  if (p.length === 5) return { domain: p[0], prefix: '', scope: p[2], machine: p[3], file: p[4], dir: p.slice(0, 4).join('/') };
  return { domain: p[0], prefix: `${p[2]}/`, scope: p[3], machine: p[4], file: p[5], dir: p.slice(0, 5).join('/') };
}
/** The install id a lane machine name carries (`<host>-<installid>`), or null. */
export function installIdOf(machine) {
  const m = /-([0-9a-f]{4,16})$/.exec(String(machine || ''));
  return m ? m[1] : null;
}

// ── the lane folder: send record, status, lock ──────────────────────────
function laneDir() { return getStateLaneDir(); }
function sendStatePath(repoKey) { return path.join(laneDir(), `sent-${repoKey}.json`); }
function emptySendState(machine) {
  return { v: 1, machine, lastPushed: null, lastTree: null, pendings: [], fingerprint: null, refused: null, chain: 0, rootedAt: null, lastSeen: {} };
}
async function loadSendState(repoKey, machine) {
  try {
    const s = JSON.parse(await readFile(sendStatePath(repoKey), 'utf8'));
    if (!s || s.v !== 1 || s.machine !== machine) return emptySendState(machine);
    return { ...emptySendState(machine), ...s, pendings: Array.isArray(s.pendings) ? s.pendings.slice(-MAX_PENDINGS) : [], lastSeen: s.lastSeen && typeof s.lastSeen === 'object' ? s.lastSeen : {} };
  } catch { return emptySendState(machine); }
}
async function saveSendState(repoKey, st) {
  const text = JSON.stringify(st, null, 1);
  try { if (await readFile(sendStatePath(repoKey), 'utf8') === text) return; } catch { /* none yet */ }
  await mkdir(laneDir(), { recursive: true });
  await writeFileAtomic(sendStatePath(repoKey), text, { mode: 0o600 });
}

const status = {
  timer: null, nextAt: null, ticking: false,
  lastCheckedAt: null, lastSentAt: null, lastReceivedAt: null,
  lastOutcome: null, lastError: null, failures: 0, backoffUntil: null, sendBackoffUntil: null,
  paused: null, pausedAt: null, notSent: null, restored: false,
  // v4.19.0: the last check that WORKED, and since when none does.
  lastOkAt: null, failingSince: null, kept: null,
};
async function restoreStatus() {
  if (status.restored) return;
  status.restored = true;
  try {
    const s = JSON.parse(await readFile(path.join(laneDir(), STATUS_FILE), 'utf8'));
    if (s && s.v === 1) {
      for (const k of ['lastCheckedAt', 'lastSentAt', 'lastReceivedAt', 'lastOkAt']) if (typeof s[k] === 'string') status[k] = s[k];
      if (s.notSent && typeof s.notSent === 'object') status.notSent = Object.fromEntries(['overCap', 'noJournal', 'ignored', 'credential', 'symlink', 'nested'].map((k) => [k, Number.isInteger(s.notSent[k]) ? s.notSent[k] : 0]));
      if (typeof s.paused === 'string' && LANE_REASONS[s.paused]) { status.paused = s.paused; status.pausedAt = Number.isFinite(s.pausedAt) ? s.pausedAt : Date.now(); }
      status.kept = statusFacts(s);
    }
  } catch { /* none kept */ }
}
/** What makes a status worth writing: every kept fact except WHEN the lane last looked. */
function statusFacts(o) {
  return JSON.stringify([o.enabled === true, o.lastSentAt || null, o.lastReceivedAt || null, o.paused || null, o.lastError ? o.lastError.code : null, o.notSent || null]);
}
async function persistStatus() {
  try {
    const next = {
      v: 1, enabled: getFastLane(), lastCheckedAt: status.lastCheckedAt, lastOkAt: status.lastOkAt, lastSentAt: status.lastSentAt,
      lastReceivedAt: status.lastReceivedAt, paused: status.paused, pausedAt: status.pausedAt, lastError: status.lastError,
      notSent: status.notSent ? Object.fromEntries(['overCap', 'noJournal', 'ignored', 'credential', 'symlink', 'nested'].map((k) => [k, status.notSent[k] || 0])) : null,
    };
    const facts = statusFacts(next);
    const file = path.join(laneDir(), STATUS_FILE);
    if (facts === status.kept && existsSync(file)) return;
    await mkdir(laneDir(), { recursive: true });
    await writeFileAtomic(file, JSON.stringify(next), { mode: 0o600 });
    status.kept = facts;
  } catch { /* memory still holds it */ }
}
/** The MCP process sends too: take its newer times from the kept file. Reads only. */
async function absorbStatusFile() {
  try {
    const s = JSON.parse(await readFile(path.join(laneDir(), STATUS_FILE), 'utf8'));
    if (!s || s.v !== 1) return;
    for (const k of ['lastSentAt', 'lastReceivedAt', 'lastOkAt']) if (typeof s[k] === 'string' && Number.isFinite(Date.parse(s[k])) && (!status[k] || s[k] > status[k])) status[k] = s[k];
  } catch { /* none kept */ }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}
/** One lane run at a time per computer. */
function withLaneLock(fn, now = Date.now()) { return withFileLock(path.join(laneDir(), 'lane.lock'), fn, now); }
/**
 * `fn` under a lock FILE shared by every process of this computer, or
 * { skipped: 'lane-busy' }. A lock left by a dead process, or older than 10 min,
 * is taken over. The Team projects' transport uses the same one for its own file.
 */
export async function withFileLock(lockPath, fn, now = Date.now()) {
  await mkdir(path.dirname(lockPath), { recursive: true });
  let fh = null;
  for (let attempt = 0; attempt < 2 && !fh; attempt++) {
    try { fh = await open(lockPath, 'wx', 0o600); } catch (e) {
      if (!e || e.code !== 'EEXIST') throw e;
      let held = null;
      try { held = JSON.parse(await readFile(lockPath, 'utf8')); } catch { held = null; }
      const age = held && Number.isFinite(held.at) ? now - held.at : Infinity;
      const stale = !held || !pidAlive(held.pid) || age > LOCK_STALE_MS;
      if (!stale || attempt > 0) return { skipped: 'lane-busy' };
      await rm(lockPath, { force: true });
    }
  }
  try {
    await fh.writeFile(JSON.stringify({ pid: process.pid, at: now }));
    return await fn();
  } finally {
    await fh.close().catch(() => {});
    await rm(lockPath, { force: true }).catch(() => {});
  }
}

// ── SEND: what this computer would send ───────────────────────────────────

class LaneAbort extends Error { constructor(code) { super(code); this.code = code; } }

/**
 * Every file of THIS computer's own state folders, as Backup would stage it.
 * ANY error other than "this optional folder is not there" ABORTS (audit B1):
 * an unreadable tick never becomes a shrunken snapshot.
 */
export async function collectOwnState(domainsDir, own) {
  const ls = async (abs, optional) => {
    try { return await readdir(abs, { withFileTypes: true }); } catch (e) {
      if (optional && e && e.code === 'ENOENT') return null;
      throw new LaneAbort('lane-folder-missing');
    }
  };
  const isLink = async (abs) => { try { return (await lstat(abs)).isSymbolicLink(); } catch (e) { if (e && e.code === 'ENOENT') return false; throw new LaneAbort('lane-folder-missing'); } };
  const exists = async (abs) => { try { await lstat(abs); return true; } catch (e) { if (e && e.code === 'ENOENT') return false; throw new LaneAbort('lane-folder-missing'); } };
  const top = await ls(domainsDir, false);
  const files = [];
  const counts = { overCap: 0, noJournal: 0, ignored: 0, credential: 0, symlink: 0, nested: 0, shape: 0 };
  for (const d of top) {
    if (!d.isDirectory() || d.name.startsWith('.') || d.name.startsWith('shared-') || !laneSafeSegment(d.name) || reservedSegment(d.name)) continue;
    const dAbs = path.join(domainsDir, d.name);
    if (!(await exists(path.join(dAbs, 'CLAUDE.md')))) continue;          // a domain has a schema
    // v4.26.0: a start that is half made waits (sync.js stageAll). Asked after the brain was seen: a run notes itself first.
    let held;
    try { held = unfinishedStartPaths(); } catch { throw new LaneAbort('lane-folder-missing'); }
    if (held.includes(d.name)) continue;
    if (await exists(path.join(dAbs, '.git'))) { counts.nested++; continue; } // Backup leaves a nested repository out
    const stateAbs = path.join(dAbs, 'state');
    let st;
    try { st = await lstat(stateAbs); } catch (e) { if (e && e.code === 'ENOENT') continue; throw new LaneAbort('lane-folder-missing'); }
    if (st.isSymbolicLink()) { counts.symlink++; continue; }
    if (!st.isDirectory()) continue;
    if (await exists(path.join(stateAbs, '.git'))) { counts.nested++; continue; }
    const machineDirs = [];
    for (const a of await ls(stateAbs, true) || []) {
      if (!a.isDirectory() || !laneSafeSegment(a.name) || reservedSegment(a.name)) continue;
      if (held.includes(`${d.name}/state/${a.name}`)) continue;
      const aAbs = path.join(stateAbs, a.name);
      for (const b of await ls(aAbs, true) || []) {
        if (!laneSafeSegment(b.name) || reservedSegment(b.name)) continue;
        if (b.isSymbolicLink() && b.name === own) { counts.symlink++; continue; }
        if (!b.isDirectory()) continue;
        if (b.name === own) machineDirs.push(`${d.name}/state/${a.name}/${b.name}`);
        const bAbs = path.join(aAbs, b.name);
        for (const c of await ls(bAbs, true) || []) {
          if (c.name !== own) continue;
          if (c.isSymbolicLink()) { counts.symlink++; continue; }
          if (c.isDirectory()) machineDirs.push(`${d.name}/state/${a.name}/${b.name}/${c.name}`);
        }
      }
    }
    for (const relDir of machineDirs) {
      const absDir = path.join(domainsDir, ...relDir.split('/'));
      if (await isLink(absDir)) { counts.symlink++; continue; }
      const pair = [];
      let tooBig = false;
      for (const f of await ls(absDir, true) || []) {
        const rel = `${relDir}/${f.name}`;
        if (f.isSymbolicLink()) { counts.symlink++; continue; }
        if (!f.isFile()) continue;                         // subfolders are not carried
        if (isCredentialPath(rel)) { counts.credential++; continue; }
        if (!parseLanePath(rel)) { counts.shape++; continue; }
        let s;
        try { s = await lstat(path.join(absDir, f.name)); } catch { throw new LaneAbort('lane-folder-missing'); }
        if (s.size > MAX_FILE_BYTES) { tooBig = true; break; }
        pair.push({ rel, abs: path.join(absDir, f.name), name: f.name, size: s.size, mtimeMs: s.mtimeMs, ino: s.ino });
      }
      // A pair over the cap is not sent AT ALL, and said (audit M1b: never a
      // current.md without the journal that orders it).
      if (tooBig) { counts.overCap++; continue; }
      const hasJournal = pair.some((x) => x.name === 'journal.jsonl');
      for (const x of pair) {
        if (!hasJournal && (x.name === 'current.md' || x.name === 'previous.md')) { counts.noJournal++; continue; }
        files.push(x);
      }
    }
  }
  files.sort((x, y) => (x.rel < y.rel ? -1 : x.rel > y.rel ? 1 : 0));
  return { files, counts };
}

/** Drop what Backup's own rules leave out (.gitignore, info/exclude): `git check-ignore`. */
async function dropIgnored(files, counts) {
  if (!files.length) return files;
  const r = await g(['check-ignore', '-z', '--stdin'], { input: files.map((f) => f.rel).join('\0') + '\0', okCodes: [1] });
  const ignored = new Set(String(r.stdout).split('\0').filter(Boolean));
  if (!ignored.size) return files;
  counts.ignored += ignored.size;
  return files.filter((f) => !ignored.has(f.rel));
}

function porcelainRefusal(out) {
  const t = String(out || '');
  if (/\[rejected\]\s*\(stale info\)/.test(t)) return 'stale';
  if (/\[remote rejected\]/.test(t)) return 'remote-rejected';
  if (/\[rejected\]/.test(t)) return 'rejected';
  return null;
}
function isAuthError(text) {
  return /\b(401|403)\b|authentication failed|could not read (username|password)|terminal prompts disabled|permission to .* denied|access denied|invalid username or password/i.test(String(text || ''));
}

async function remoteSha(ref) {
  const out = await gText(['ls-remote', 'origin', ref]);
  const line = out.split('\n').find((l) => l.endsWith(`\t${ref}`));
  return line ? line.split('\t')[0] : null;
}

/** May a remote snapshot of OUR branch be adopted? Only when it loses nothing: every journal it holds is a prefix of ours. */
async function remoteIsOurs(sha, own, domainsDir, { strict = false } = {}) {
  const probe = `${PROBE_PREFIX}${own}`;
  try {
    await (await S()).laneFetch([`+${BRANCH_PREFIX}${own}:${probe}`]);
    // strict (the restart): the snapshot judged must be the one the caller saw.
    if (strict && sha && (await gText(['rev-parse', `${probe}^{commit}`])) !== sha) return false;
    const tree = String((await g(['ls-tree', '-r', '-z', '-l', '--full-tree', probe])).stdout).split('\0').filter(Boolean);
    const journals = [];
    for (const rec of tree) {
      const [meta, rel] = rec.split('\t');
      if (rel === DELETIONS_TREE_PATH) {
        if (!strict) continue;
        // Every deletion record it carries must be one of ours, too.
        const text = String((await g(['cat-file', 'blob', meta.split(/\s+/)[2]], { raw: true })).stdout);
        const mine = new Set((await readOwnDeletions()).map((r) => JSON.stringify(r)));
        if (!parseDeletionRecords(text, { max: Infinity }).every((r) => mine.has(JSON.stringify(r)))) return false;
        continue;
      }
      const p = parseLanePath(rel);
      if (!p || p.machine !== own) return false;
      if (p.file === 'journal.jsonl') journals.push({ rel, sha: meta.split(/\s+/)[2], size: Number(meta.split(/\s+/)[3]) });
      // strict: every file it holds (a Spec, a handoff) exists here too, so the next send drops nothing.
      else if (strict && !existsSync(path.join(domainsDir, ...rel.split('/')))) return false;
    }
    for (const j of journals) {
      const abs = path.join(domainsDir, ...j.rel.split('/'));
      let buf;
      try { buf = await readFile(abs); } catch { return false; }
      if (buf.length < j.size) return false;
      const theirs = (await g(['cat-file', 'blob', j.sha], { raw: true })).stdout;
      if (!Buffer.isBuffer(theirs) || !buf.subarray(0, theirs.length).equals(theirs)) return false;
    }
    return true;
  } catch { return false; } finally {
    await g(['update-ref', '-d', probe], { okCodes: [1] }).catch(() => {});
  }
}

function fingerprintOf(files, delText) {
  return createHash('sha256').update(JSON.stringify([files.map((f) => [f.rel, f.size, f.mtimeMs, f.ino]), delText])).digest('hex');
}

/**
 * v4.19.0 — IS THERE ANYTHING TO DO? Looks at this computer's own state and at
 * GitHub's list of branches, without the lock and without writing. Returns the
 * idle result, or null when the locked run must decide (which then looks again
 * itself: nothing seen here is trusted there). An own branch that moved without
 * us is never "idle".
 */
async function lookForWork({ own, st, domainsDir, maySend }) {
  if (st.refused) return null;
  const { files, counts } = await collectOwnState(domainsDir, own);
  const deletions = await readOwnDeletions();
  const delText = deletions.length ? deletions.map((r) => JSON.stringify(r)).join('\n') + '\n' : '';
  const none = !files.length && !delText && !st.lastPushed;
  ownSeen = fingerprintOf(files, delText);
  const same = none || (st.lastPushed && !st.pendings.length && st.fingerprint === ownSeen);
  if (maySend && !same) return null;
  const plan = await remotePlan({ own, st, domainsDir });
  if (plan.ownMoved || plan.changed.length || plan.gone.length || !existsSync(path.join(laneCacheDir(), LANE_INDEX_FILE))) return null;
  // What git's ignore rules left out was counted by the last real send.
  status.notSent = { ...counts, ignored: (status.notSent && status.notSent.ignored) || 0 };
  return {
    outcome: 'nothing', sent: maySend ? { outcome: 'nothing', counts, gitCalls: 0 } : null,
    received: { fetched: [], dropped: [], rejected: 0, ignoredNames: plan.ignoredNames, overCap: [], idle: true },
  };
}

/**
 * SEND one snapshot of this computer's own state, if anything changed.
 * Returns { outcome: 'sent'|'nothing', counts } or throws LaneAbort / a git error.
 */
async function sendOnce({ ctx, own, st, domainsDir, now }) {
  const { files: all, counts } = await collectOwnState(domainsDir, own);
  const deletions = await readOwnDeletions();
  const delText = deletions.length ? deletions.map((r) => JSON.stringify(r)).join('\n') + '\n' : '';
  if (Buffer.byteLength(delText) > DELETIONS_MAX_BYTES) throw new LaneAbort('lane-over-cap');
  const total = all.reduce((n, f) => n + f.size, 0);
  if (all.length > MAX_FILES || total > MAX_SNAPSHOT_BYTES) { counts.overCap++; status.notSent = counts; return { outcome: 'nothing', counts, overCap: true }; }
  // Nothing of ours has ever been sent and there is nothing to send: no branch.
  if (!all.length && !delText && !st.lastPushed) { status.notSent = counts; return { outcome: 'nothing', counts }; }
  const fp = fingerprintOf(all, delText);
  if (st.fingerprint === fp && st.lastPushed && !st.pendings.length) { status.notSent = counts; return { outcome: 'nothing', counts, gitCalls: 0 }; }
  const files = await dropIgnored(all, counts);
  status.notSent = counts;

  const idx = path.join(laneDir(), `send-${process.pid}-${randomBytes(4).toString('hex')}.index`);
  const env = { GIT_INDEX_FILE: idx };
  try {
    await g(['read-tree', '--empty'], { env });
    let lines = '';
    if (files.length) {
      const shas = String((await g(['hash-object', '-w', '--no-filters', '--stdin-paths'], { input: files.map((f) => f.abs).join('\n') + '\n' })).stdout).trim().split('\n');
      if (shas.length !== files.length) throw new LaneAbort('lane-folder-missing');
      lines = files.map((f, i) => `100644 blob ${shas[i]}\t${f.rel}\n`).join('');
    }
    if (delText) {
      const dsha = String((await g(['hash-object', '-w', '--no-filters', '--stdin'], { input: delText })).stdout).trim();
      lines += `100644 blob ${dsha}\t${DELETIONS_TREE_PATH}\n`;
    }
    if (lines) await g(['update-index', '--add', '--index-info'], { env, input: lines });
    const tree = await gText(['write-tree'], { env });
    if (tree === st.lastTree && st.lastPushed && !st.pendings.length) {
      st.fingerprint = fp; await saveSendState(ctx.repoKey, st);
      return { outcome: 'nothing', counts };
    }
    const reroot = !st.lastPushed || st.chain >= REROOT_AFTER_SENDS || !st.rootedAt || (now - Date.parse(st.rootedAt)) > REROOT_AFTER_MS;
    const haveParent = !reroot && (await g(['cat-file', '-e', `${st.lastPushed}^{commit}`], { okCodes: [1, 128] })).code === 0;
    const iso = new Date(now).toISOString();
    const msg = `curator-state ${own}\n\nCurator-Lane: 1\nCurator-Machine: ${own}\nCurator-Files: ${files.length}\nCurator-Sent-At: ${iso}\n`;
    const commit = await gText(['commit-tree', tree, ...(haveParent ? ['-p', st.lastPushed] : [])], {
      input: msg,
      env: {
        GIT_AUTHOR_NAME: 'The Curator', GIT_AUTHOR_EMAIL: 'thecurator@local', GIT_AUTHOR_DATE: iso,
        GIT_COMMITTER_NAME: 'The Curator', GIT_COMMITTER_EMAIL: 'thecurator@local', GIT_COMMITTER_DATE: iso,
      },
    });
    const ref = BRANCH_PREFIX + own;
    st.pendings = [...st.pendings, commit].slice(-MAX_PENDINGS);
    await saveSendState(ctx.repoKey, st);
    const push = (expected) => g(['push', '--porcelain', '--no-verify', `--force-with-lease=${ref}:${expected || ''}`, 'origin', `${commit}:${ref}`], { okCodes: [1, 128], timeout: 120000 });
    let r = await push(st.lastPushed);
    let refusal = r.code === 0 ? null : porcelainRefusal(r.stdout);
    if (r.code !== 0 && refusal === 'stale') {
      // Lease failed: who moved our branch? Our own earlier push that landed
      // unacknowledged (any pending), or — with no record at all — a snapshot
      // that loses nothing of ours: adopt it and send once more. Anything else
      // is another writer with this identity. NEVER re-minted automatically.
      const tip = await remoteSha(ref);
      const ours = tip && (st.pendings.includes(tip) || (!st.lastPushed && await remoteIsOurs(tip, own, domainsDir)));
      if (ours) { r = await push(tip); refusal = r.code === 0 ? null : porcelainRefusal(r.stdout); }
      if (r.code !== 0 && refusal === 'stale') {
        st.pendings = st.pendings.filter((c) => c !== commit);
        st.refused = { code: 'lane-identity-conflict', at: iso };
        await saveSendState(ctx.repoKey, st);
        throw new LaneAbort('lane-identity-conflict');
      }
    }
    if (r.code !== 0) {
      const text = `${r.stdout}\n${r.stderr}`;
      if (isAuthError(text)) throw new LaneAbort('lane-token-refused');
      throw new LaneAbort(refusal === 'remote-rejected' || refusal === 'rejected' ? 'lane-push-refused' : 'lane-offline');
    }
    st.lastPushed = commit; st.lastTree = tree; st.pendings = []; st.fingerprint = fp; st.refused = null;
    st.chain = haveParent ? (st.chain || 0) + 1 : 1;
    if (!haveParent) st.rootedAt = iso;
    await saveSendState(ctx.repoKey, st);
    await g(['update-ref', SENT_PREFIX + own, commit]).catch(() => {});
    status.lastSentAt = iso;
    return { outcome: 'sent', counts, commit, parented: haveParent, files: files.length };
  } finally {
    await rm(idx, { force: true }).catch(() => {});
    await rm(idx + '.lock', { force: true }).catch(() => {});
  }
}

// ── RECEIVE ───────────────────────────────────────────────────────────────

async function knownInstallIds(domainsDir) {
  const { readComputerFiles } = await import('./computers.js');
  return new Set((await readComputerFiles(domainsDir)).map((c) => c.id));
}
async function computerNames(domainsDir) {
  try {
    const { readComputerFiles } = await import('./computers.js');
    return new Map((await readComputerFiles(domainsDir)).map((c) => [c.id, c.name]));
  } catch { return new Map(); }
}

async function readMeta(dir) {
  try { const m = JSON.parse(await readFile(path.join(dir, '.lane-meta.json'), 'utf8')); return m && m.v === 1 ? m : null; } catch { return null; }
}

/**
 * Validate a lane branch's tree (ls-tree -l) for machine `name`. Every
 * accepted path is this machine's own state file, a regular blob, within the
 * caps, with no reserved, Windows-special or case-duplicate name.
 */
export function vetLaneTree(lines, name) {
  const keep = [];
  let rejected = 0;
  let total = 0;
  let deletions = null;
  for (const rec of lines) {
    const tab = rec.indexOf('\t');
    if (tab < 0) { rejected++; continue; }
    const meta = rec.slice(0, tab).split(/\s+/);
    const rel = rec.slice(tab + 1);
    const [mode, type, sha, sizeText] = meta;
    const size = Number(sizeText);
    if (type !== 'blob' || (mode !== '100644' && mode !== '100755') || !/^[0-9a-f]{40,64}$/.test(sha || '') || !Number.isInteger(size)) { rejected++; continue; }
    if (rel === DELETIONS_TREE_PATH) {
      if (size > DELETIONS_MAX_BYTES) { rejected++; continue; }
      deletions = { rel, sha, size };
      continue;
    }
    const p = parseLanePath(rel);
    if (!p || p.machine !== name || isCredentialPath(rel) || size > MAX_FILE_BYTES) { rejected++; continue; }
    keep.push({ rel, sha, size, dir: p.dir, file: p.file });
  }
  // Names that differ ONLY BY CASE (a folder or a file) would collide on a
  // case-insensitive disk (macOS, Windows): every spelling is refused, since
  // which one is real cannot be told.
  const spellings = new Map();
  for (const k of keep) {
    const segs = k.rel.split('/');
    for (let i = 1; i <= segs.length; i++) {
      const prefix = segs.slice(0, i).join('/');
      const low = prefix.toLowerCase();
      if (!spellings.has(low)) spellings.set(low, new Set());
      spellings.get(low).add(prefix);
    }
  }
  const clashes = (rel) => {
    const segs = rel.split('/');
    for (let i = 1; i <= segs.length; i++) if (spellings.get(segs.slice(0, i).join('/').toLowerCase()).size > 1) return true;
    return false;
  };
  const kept = [];
  for (const k of keep) { if (clashes(k.rel)) rejected++; else { kept.push(k); total += k.size; } }
  keep.length = 0; keep.push(...kept);
  const overCap = keep.length > MAX_FILES || total > MAX_SNAPSHOT_BYTES;
  return { keep: overCap ? [] : keep, rejected, overCap, deletions, total };
}

function parseBatch(buf) {
  const blobs = new Map();
  let off = 0;
  while (off < buf.length) {
    const nl = buf.indexOf(10, off);
    if (nl < 0) break;
    const head = buf.subarray(off, nl).toString('utf8').split(' ');
    if (head[1] === 'missing') { off = nl + 1; continue; }
    const n = Number(head[2]);
    blobs.set(head[0], buf.subarray(nl + 1, nl + 1 + n));
    off = nl + 1 + n + 1;
  }
  return blobs;
}

/** The time of the newest save in a journal: from its end, from all of it when the end alone does not say (lane-read.js). */
function lastAtOf(buf) {
  const end = newestAt(buf.subarray(Math.max(0, buf.length - 65536)).toString('utf8'));
  return (end.sure || buf.length <= 65536 ? end : newestAt(buf.toString('utf8'))).at;
}

async function materialise(name, commit, domainsReal) {
  const lines = String((await g(['ls-tree', '-r', '-z', '-l', '--full-tree', commit])).stdout).split('\0').filter(Boolean);
  const vet = vetLaneTree(lines, name);
  if (vet.overCap) return { rejected: vet.rejected, overCap: true };
  const want = [...vet.keep.map((e) => e.sha), ...(vet.deletions ? [vet.deletions.sha] : [])];
  const blobs = want.length ? parseBatch((await g(['cat-file', '--batch'], { input: want.join('\n') + '\n', raw: true, timeout: 120000 })).stdout) : new Map();
  const body = String((await g(['cat-file', 'commit', commit])).stdout);
  const sentTrailer = /^Curator-Sent-At: (\S+)$/m.exec(body);
  const sentAt = sentTrailer && Number.isFinite(Date.parse(sentTrailer[1])) ? new Date(Date.parse(sentTrailer[1])).toISOString() : null;
  const root = laneCacheDir();
  await mkdir(root, { recursive: true, mode: 0o700 });
  const tmp = path.join(root, `.${name}.tmp-${randomBytes(4).toString('hex')}`);
  await mkdir(tmp, { recursive: true, mode: 0o700 });
  const pairs = {};
  const sentDate = sentAt ? new Date(sentAt) : null;
  try {
    for (const e of vet.keep) {
      const b = blobs.get(e.sha);
      if (!b) continue;
      const abs = path.join(tmp, ...e.rel.split('/'));
      await mkdir(path.dirname(abs), { recursive: true, mode: 0o700 });
      await writeFile(abs, b, { mode: 0o600, flag: 'wx' });
      if (sentDate) await utimes(abs, sentDate, sentDate).catch(() => {});
      const pr = pairs[e.dir] || (pairs[e.dir] = { machine: name, files: [], journalSize: 0, journalSha: null, lastAt: null });
      pr.files.push(e.file);
      if (e.file === 'journal.jsonl') {
        pr.journalSize = b.length;
        pr.journalSha = createHash('sha256').update(b).digest('hex');
        pr.lastAt = lastAtOf(b);
      }
    }
    let deletions = [];
    if (vet.deletions && blobs.get(vet.deletions.sha)) deletions = parseDeletionRecords(blobs.get(vet.deletions.sha).toString('utf8'));
    await writeFile(path.join(tmp, '.lane-meta.json'), JSON.stringify({ v: 1, machine: name, commit, sentAt, receivedAt: new Date().toISOString(), domainsReal, pairs, deletions, rejected: vet.rejected }), { mode: 0o600 });
    const final = path.join(root, name);
    const old = path.join(root, `.${name}.old-${randomBytes(4).toString('hex')}`);
    if (existsSync(final)) await rename(final, old);
    await rename(tmp, final);
    await rm(old, { recursive: true, force: true });
  } catch (err) {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
  return { rejected: vet.rejected, overCap: false };
}

/** Rebuild the cache's index from every machine's meta (one atomic write the readers memoise on). */
async function rebuildIndex(own, domainsReal) {
  const root = laneCacheDir();
  const idx = { v: LANE_INDEX_VERSION, own, domainsReal, receivedAt: new Date().toISOString(), machines: {}, pairs: {}, deletions: [] };
  let names = [];
  try { names = (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name); } catch { names = []; }
  for (const n of names) {
    const m = await readMeta(path.join(root, n));
    if (!m || m.machine !== n || m.domainsReal !== domainsReal) continue;
    idx.machines[n] = { commit: m.commit, sentAt: m.sentAt, receivedAt: m.receivedAt, pairs: Object.keys(m.pairs || {}).length };
    for (const [dir, info] of Object.entries(m.pairs || {})) idx.pairs[dir] = info;
    for (const r of m.deletions || []) idx.deletions.push(r);
  }
  await mkdir(root, { recursive: true, mode: 0o700 });
  await writeFileAtomic(path.join(root, LANE_INDEX_FILE), JSON.stringify(idx), { mode: 0o600 });
  __resetLaneViewForTest();
  return idx;
}

/** Leftover temporary folders from a run that died mid-swap (audit m5). */
async function sweepCache() {
  const root = laneCacheDir();
  let ents = [];
  try { ents = await readdir(root, { withFileTypes: true }); } catch { return; }
  for (const e of ents) if (/^\.[^/]+\.(tmp|old)-[0-9a-f]+$/.test(e.name)) await rm(path.join(root, e.name), { recursive: true, force: true }).catch(() => {});
}

/** What GitHub's branches ask of this computer, against the send record. Reads only. */
async function remotePlan({ own, st, domainsDir }) {
  const ls = String((await g(['ls-remote', '--heads', 'origin', `${BRANCH_PREFIX}*`], { timeout: 60000 })).stdout);
  const remote = {};
  let ignoredNames = 0;
  for (const line of ls.split('\n').filter(Boolean)) {
    const [sha, ref] = line.split('\t');
    if (!ref || !ref.startsWith(BRANCH_PREFIX) || !/^[0-9a-f]{40,64}$/.test(sha)) continue;
    const name = ref.slice(BRANCH_PREFIX.length);
    if (!laneSafeName(name)) { ignoredNames++; continue; }
    remote[name] = sha;
  }
  // Our OWN branch moved without us: another writer uses this identity.
  const ownMoved = !!(remote[own] && st.lastPushed && remote[own] !== st.lastPushed && !st.pendings.includes(remote[own]));
  delete remote[own];
  const known = await knownInstallIds(domainsDir);
  const accepted = {};
  for (const [n, sha] of Object.entries(remote)) {
    const id = installIdOf(n);
    if (!id || !known.has(id)) { ignoredNames++; continue; }
    if (Object.keys(accepted).length >= MAX_COMPUTERS) { ignoredNames++; continue; }
    accepted[n] = sha;
  }
  const root = laneCacheDir();
  const changed = Object.entries(accepted).filter(([n, sha]) => st.lastSeen[n] !== sha || !existsSync(path.join(root, n)));
  const gone = Object.keys(st.lastSeen).filter((n) => !(n in accepted));
  // Cached folders the record no longer names (an unregistered computer, a reset record).
  let cachedNames = [];
  try { cachedNames = (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name); } catch { cachedNames = []; }
  for (const n of cachedNames) if (!(n in accepted) && !gone.includes(n)) gone.push(n);
  return { changed, gone, ownMoved, ignoredNames };
}

async function receiveOnce({ own, st, domainsDir, domainsReal, now }) {
  await sweepCache();
  const { changed, gone, ownMoved, ignoredNames } = await remotePlan({ own, st, domainsDir });
  if (ownMoved) st.refused = { code: 'lane-identity-conflict', at: new Date(now).toISOString() };
  const root = laneCacheDir();
  const out = { fetched: [], dropped: [], rejected: 0, ignoredNames, overCap: [] };
  if (!changed.length && !gone.length && existsSync(path.join(root, LANE_INDEX_FILE))) { out.idle = true; return out; }
  if (changed.length) {
    await (await S()).laneFetch(changed.map(([n]) => `+${BRANCH_PREFIX}${n}:${RECEIVED_PREFIX}${n}`), { timeout: 120000 });
  }
  for (const [n] of changed) {
    const sha = await gText(['rev-parse', '--verify', `${RECEIVED_PREFIX}${n}^{commit}`]);
    const r = await materialise(n, sha, domainsReal);
    out.rejected += r.rejected;
    if (r.overCap) { out.overCap.push(n); continue; }
    st.lastSeen[n] = sha;
    out.fetched.push(n);
  }
  for (const n of gone) {
    if (!laneSafeName(n)) continue;
    await rm(path.join(root, n), { recursive: true, force: true });
    await g(['update-ref', '-d', `${RECEIVED_PREFIX}${n}`], { okCodes: [1] }).catch(() => {});
    delete st.lastSeen[n];
    out.dropped.push(n);
  }
  await rebuildIndex(own, domainsReal);
  if (out.fetched.length || out.dropped.length) status.lastReceivedAt = new Date(now).toISOString();
  return out;
}

// ── ONE TICK ──────────────────────────────────────────────────────────────

let deps = {
  now: () => Date.now(),
  enabled: () => getFastLane(),
  context: async () => (await S()).laneContext(),
  folderCheck: async () => (await S()).laneFolderCheck(),
  identity: async () => {
    const ws = await import('./working-state.js');
    const own = ws.machineId();
    const id = ws.installIdAvailable() ? ws.installId() : null;
    return { own, ok: !!id && laneSafeName(own) && own.endsWith(`-${id}`) };
  },
  pressedSince: (ms) => {
    const { last } = getSyncJob();
    if (!last || !['push', 'pull', 'sync'].includes(last.kind) || last.state !== 'done') return false;
    const t = Date.parse(last.finishedAt);
    return Number.isFinite(t) && t >= ms;
  },
};
const defaultDeps = { ...deps };
/** TEST-ONLY: replace some dependencies; null restores all. */
export function __setLaneDepsForTest(o) { deps = o ? { ...defaultDeps, ...o } : { ...defaultDeps }; _folderOk = null; }
/** TEST-ONLY: forget every in-memory fact. */
export function __resetLaneForTest() {
  stopFastLane();
  Object.assign(status, { nextAt: null, ticking: false, lastCheckedAt: null, lastSentAt: null, lastReceivedAt: null, lastOutcome: null, lastError: null, failures: 0, backoffUntil: null, sendBackoffUntil: null, paused: null, pausedAt: null, notSent: null, restored: false, lastOkAt: null, failingSince: null, kept: null });
  travel.started = false; travel.team = false; travel.hook = null; travel.since = 0;
  _gitOk = null; _folderOk = null;
}

function record(outcome, code = null) {
  const at = new Date(deps.now()).toISOString();
  status.lastOutcome = { at, outcome };
  if (code) status.lastError = { code, at };
  return { outcome, code, at };
}

/** F44: Home's kept needs hear that a handoff arrived, or that the lane's copies are gone. Not awaited. */
function laneChanged(o) { import('./needs-summary.js').then((m) => m.noteLaneChanged(o)).catch(() => {}); }

/**
 * ONE lane tick: send this computer's own state if it changed, then receive
 * the other computers' branches that moved. Returns { outcome, code } — or
 * null when the lane is off. Never throws.
 */
export async function runLaneOnce() {
  if (status.ticking) return record('skipped-busy');
  status.ticking = true;
  try {
    await restoreStatus();
    if (!deps.enabled()) return null;
    const now = deps.now();
    const ctx = await deps.context();
    if (!ctx.configured) return record('not-connected');
    if (ctx.syncRunning) return record('skipped-busy');
    // A token pause ends when a person's Back up now finished since.
    if (status.paused === 'lane-token-refused' && deps.pressedSince(status.pausedAt)) { status.paused = null; status.pausedAt = null; }
    if (status.paused) return record('paused', status.paused);
    if (status.backoffUntil && now < status.backoffUntil) return record('waiting', status.lastError && status.lastError.code);
    const refuse = (code) => { status.lastCheckedAt = new Date(now).toISOString(); return record('unavailable', code); };
    if (!(await gitGate())) return refuse('lane-git-too-old');
    if (ctx.splitRepo) return refuse('lane-split-repo');
    if (!ctx.repoKey) return refuse('lane-folder-unusable');
    const domainsDir = getDomainsDir();
    const folderRefusal = laneFolderRefusal({ domainsDir, gitDir: ctx.gitDir });
    if (folderRefusal) return refuse('lane-folder-unusable');
    try { await folderCheckKept(ctx.gitDir, domainsDir); } catch (err) {
      return refuse(err && (err.code === 'folder-changed' || (err.refusal && err.refusal.code === 'folder-changed')) ? 'lane-folder-changed' : 'lane-folder-changed');
    }
    const id = await deps.identity();
    if (!id.ok) return refuse('lane-identity-unavailable');
    let domainsReal;
    try { domainsReal = (await import('fs')).realpathSync.native(path.resolve(domainsDir)); } catch { return refuse('lane-folder-missing'); }

    const maySend = !status.sendBackoffUntil || now >= status.sendBackoffUntil;
    const idle = await lookForWork({ own: id.own, st: await loadSendState(ctx.repoKey, id.own), domainsDir, maySend });
    const result = idle || await withLaneLock(async () => {
      const st = await loadSendState(ctx.repoKey, id.own);
      if (st.refused) return { outcome: 'paused', code: st.refused.code, st };
      let sent = null; let received = null; let sendErr = null;
      try {
        // A send GitHub refuses for a reason that is not the network (a
        // ruleset, push protection, a hook) is not retried for a while, and
        // never stops this computer RECEIVING (audit M2c: never an identity
        // conflict either).
        if (maySend) {
          try { sent = await sendOnce({ ctx, own: id.own, st, domainsDir, now }); } catch (err) {
            const code = err instanceof LaneAbort ? err.code : null;
            if (code !== 'lane-push-refused' && code !== 'lane-folder-missing' && code !== 'lane-over-cap') throw err;
            sendErr = err;
            if (code === 'lane-push-refused') status.sendBackoffUntil = now + BACKOFF_MAX_MS;
          }
        }
        received = await receiveOnce({ own: id.own, st, domainsDir, domainsReal, now });
      } finally {
        await saveSendState(ctx.repoKey, st).catch(() => {});
      }
      if (st.refused) return { outcome: 'paused', code: st.refused.code, st };
      if (sendErr) return { outcome: 'failed', code: sendErr.code, sent, received };
      return { outcome: sent && sent.outcome === 'sent' ? 'sent' : (received && received.fetched.length ? 'received' : 'nothing'), sent, received };
    }, now);
    status.lastCheckedAt = new Date(now).toISOString();
    if (result && result.skipped) return record('skipped-busy');
    status.failures = 0; status.backoffUntil = null;
    if (result.outcome !== 'paused') { status.lastOkAt = new Date(now).toISOString(); status.failingSince = null; }
    const got = result.received;
    if (got && (got.fetched.length || got.dropped.length)) laneChanged({ lost: got.dropped.length > 0 });
    if (result.outcome === 'paused') { status.paused = result.code; status.pausedAt = now; const rec = record('paused', result.code); await persistStatus(); return rec; }
    if (result.outcome === 'failed') { const rec = record('failed', result.code); await persistStatus(); return { ...rec, sent: result.sent, received: result.received }; }
    // While a send GitHub refused still waits, the reason stays on the status: a
    // tick that only received did not make it right.
    if (maySend) { status.lastError = null; status.sendBackoffUntil = null; }
    await persistStatus();
    return { ...record(result.outcome), sent: result.sent, received: result.received };
  } catch (err) {
    const code = err && err instanceof LaneAbort ? err.code : (isAuthError(err && err.message) ? 'lane-token-refused' : 'lane-offline');
    status.lastCheckedAt = new Date(deps.now()).toISOString();
    if (code === 'lane-token-refused' || code === 'lane-identity-conflict') {
      status.paused = code; status.pausedAt = deps.now();
      const rec = record('paused', code);
      await persistStatus();
      return rec;
    } else {
      if (!status.failingSince) status.failingSince = deps.now();
      status.failures = Math.min(status.failures + 1, 10);
      status.backoffUntil = deps.now() + Math.min(BACKOFF_MAX_MS, intervalMs() * 2 ** (status.failures - 1));
    }
    const rec = record('failed', code);
    await persistStatus();
    return rec;
  } finally {
    status.ticking = false;
  }
}

// ── THE ONE TICK FOR EVERYTHING THAT TRAVELS (v4.19.0) ─────────────────────

/** `team`: this computer has a Team project, as the last look said. `hook`: the app's, after each tick. */
const travel = { started: false, team: false, hook: null, wantsOwn: null, since: 0 };
/** The fingerprint of this computer's own saves, from the walk this tick made anyway (names, sizes, times; memory only). */
let ownSeen = null;
let teamModule = () => import('./sharedbrain-team.js');
/** TEST-ONLY: replace the Team projects' transport; null restores it. */
export function __setTeamModuleForTest(fn) { teamModule = fn || (() => import('./sharedbrain-team.js')); }
/** TEST-ONLY */
export const __travel = travel;

/** Is there a Team project on this computer? Reads only; asks GitHub nothing. */
async function lookForTeam() {
  let projects = null;
  try { projects = await (await teamModule()).teamProjectsToCarry(); } catch { projects = null; }
  travel.team = projects !== null;
  return projects;
}

/** One tick: the fast lane if it is on, then the Team projects if there are any. Never throws. */
export async function runTravelOnce() {
  const out = { lane: null, team: null, own: null };
  ownSeen = null;
  try { if (deps.enabled()) out.lane = await runLaneOnce(); } catch { /* runLaneOnce never throws */ }
  const projects = await lookForTeam();
  if (projects) {
    try { out.team = await (await teamModule()).teamTick({ projects }); } catch { out.team = null; }
  }
  // An agent's own process may have sent its save already, so the app compares what it
  // last SAW here, not what it sent. With the lane off a Team project's tick looks once
  // itself, and only while somebody asks: no git, no write, no request.
  if (!ownSeen && projects && travel.hook && travel.wantsOwn && travel.wantsOwn()) ownSeen = await lookAtOwn();
  out.own = ownSeen;
  if (travel.hook) { try { await travel.hook(out); } catch { /* the app's own */ } }
  return out;
}
async function lookAtOwn() {
  try {
    const id = await deps.identity();
    if (!id.ok) return null;
    const { files } = await collectOwnState(getDomainsDir(), id.own);
    const deletions = await readOwnDeletions();
    return fingerprintOf(files, deletions.length ? deletions.map((r) => JSON.stringify(r)).join('\n') + '\n' : '');
  } catch { return null; }
}
/**
 * The app registers ONE function here; it runs after each tick with { lane, team, own }.
 * `own` changes when an agent on this computer saved; null when nothing looked.
 * `wantsOwn()`: does anyone need it when only a Team project travels? The MCP process never registers.
 */
export function onTravel(fn, { wantsOwn = null } = {}) { travel.hook = typeof fn === 'function' ? fn : null; travel.wantsOwn = travel.hook ? wantsOwn : null; }

function schedule() {
  if (status.timer) clearTimeout(status.timer);
  status.nextAt = deps.now() + intervalMs();
  status.timer = setTimeout(async () => {
    status.timer = null;
    try { await runTravelOnce(); } catch { /* never surfaces */ }
    if (!travel.started || status.timer) return;
    if (deps.enabled() || travel.team) schedule(); else status.nextAt = null;
  }, intervalMs());
  if (status.timer && typeof status.timer.unref === 'function') status.timer.unref();
}
/**
 * Start (server.js, after listen). The timer exists only while there is something
 * to carry: the lane is on, or this computer has a Team project. Not in a test
 * world unless CURATOR_LANE_TIMER=1.
 */
export function startFastLane() {
  if (travel.started) return Promise.resolve(!!status.timer);
  if (process.env.CURATOR_TEST_USER_DATA_DIR && process.env.CURATOR_LANE_TIMER !== '1') return Promise.resolve(false);
  travel.started = true;
  travel.since = deps.now();
  return wakeTravel();
}
/**
 * Look again whether there is something to carry, and start the timer if so.
 * Called after the presses that can change it (the lane's switch, a Team
 * project's start, join, leave or stop) and after Backup or Get updates brought
 * files. Never sends or fetches itself.
 */
export async function wakeTravel() {
  if (!travel.started) return false;
  if (status.timer) return true;
  const on = deps.enabled() || (await lookForTeam()) !== null;
  if (on && travel.started && !status.timer) schedule();
  return on;
}
export function stopFastLane() {
  travel.started = false;
  if (status.timer) clearTimeout(status.timer);
  status.timer = null; status.nextAt = null;
}

/**
 * Turn the lane on or off on THIS computer (the one explicit choice). On:
 * clears a pause and a refusal (a person decided), keeps the send record so
 * the lease still holds. Off: clears the cache, so no lane copy outlives it.
 */
export async function setFastLaneEnabled(enabled) {
  setFastLane(enabled);
  status.paused = null; status.pausedAt = null; status.failures = 0; status.backoffUntil = null; status.sendBackoffUntil = null; status.lastError = null; status.failingSince = null;
  if (enabled) {
    _gitOk = null; _folderOk = null;   // a person's press asks git again (it may have been updated)
    try {
      const ctx = await deps.context();
      const id = await deps.identity();
      if (ctx.repoKey && id.own) {
        const st = await loadSendState(ctx.repoKey, id.own);
        if (st.refused) { st.refused = null; await saveSendState(ctx.repoKey, st); }
      }
    } catch { /* nothing kept to clear */ }
    if (travel.started) schedule();
  } else {
    await clearLaneCache().catch(() => {});
    laneChanged({ lost: true });
  }
  await persistStatus();
  return laneStatus();
}

/**
 * v4.18.0 audit M5 — THE WAY OUT OF AN IDENTITY CONFLICT WITH ONE WRITER.
 * After this computer's user data was restored from an older copy (Time
 * Machine, Migration Assistant), its send record names an older snapshot than
 * its own branch on GitHub, so every send's lease fails and the lane stops as
 * `lane-identity-conflict`. Turning it off and on keeps that record, so the
 * conflict comes straight back.
 *
 * The preview reads GitHub's copy of this computer's branch and says whether
 * this computer may adopt it as the lane's new start: ONLY when every journal
 * that copy holds is a prefix of this computer's own (every save on GitHub is
 * already here) and every deletion record it holds is ours. Then no other
 * computer has written under this name, and nothing anyone sent is lost. A
 * copy that holds anything this computer lacks is a REAL second writer: the
 * restart is refused and the conflict stays. The press re-checks the same tip
 * (`confirm`, compare-and-swap) under the lane's lock, so a send that landed
 * between the preview and the press is judged again, never adopted blind.
 */
async function restartCheck() {
  const ctx = await deps.context();
  if (!ctx.configured || !ctx.repoKey) return { ok: false, code: 'lane-not-connected' };
  const id = await deps.identity();
  if (!id.ok || !id.own) return { ok: false, code: 'lane-identity-unavailable' };
  return { ok: true, ctx, own: id.own };
}
function inConflict(st) {
  return status.paused === 'lane-identity-conflict' || !!(st && st.refused && st.refused.code === 'lane-identity-conflict');
}
export async function laneRestartPreview() {
  await restoreStatus();
  const c = await restartCheck();
  if (!c.ok) return c;
  const st = await loadSendState(c.ctx.repoKey, c.own);
  if (!inConflict(st)) return { ok: false, code: 'lane-not-in-conflict' };
  const tip = await remoteSha(BRANCH_PREFIX + c.own);
  const safe = !tip || await remoteIsOurs(tip, c.own, getDomainsDir(), { strict: true });
  return { ok: true, tip: tip || null, safe, code: safe ? null : 'lane-identity-conflict' };
}
export async function laneRestart({ confirm } = {}) {
  await restoreStatus();
  const c = await restartCheck();
  if (!c.ok) return c;
  const r = await withLaneLock(async () => {
    const st = await loadSendState(c.ctx.repoKey, c.own);
    if (!inConflict(st)) return { ok: false, code: 'lane-not-in-conflict' };
    const tip = await remoteSha(BRANCH_PREFIX + c.own);
    if ((tip || null) !== (confirm || null)) return { ok: false, code: 'lane-restart-moved' };
    if (tip && !(await remoteIsOurs(tip, c.own, getDomainsDir(), { strict: true }))) return { ok: false, code: 'lane-identity-conflict' };
    st.lastPushed = tip || null; st.lastTree = null; st.fingerprint = null; st.pendings = []; st.refused = null;
    if (!tip) { st.chain = 0; st.rootedAt = null; }
    await saveSendState(c.ctx.repoKey, st);
    return { ok: true };
  });
  if (r && r.skipped) return { ok: false, code: 'lane-busy' };
  if (r.ok) { status.paused = null; status.pausedAt = null; status.lastError = null; status.failures = 0; status.backoffUntil = null; await persistStatus(); }
  return r;
}

/** GET /api/sync/lane's body (without `ok`). Codes only: no URL, token or path. */
export async function laneStatus() {
  await restoreStatus();
  await absorbStatusFile();
  const enabled = deps.enabled();
  let ctx = { configured: false };
  try { ctx = await deps.context(); } catch { ctx = { configured: false }; }
  const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
  let reason = null;
  let state = 'off';
  if (enabled) {
    if (!ctx.configured) state = 'not-connected';
    else if (status.paused) { state = 'paused'; reason = status.paused; } else if (status.lastOutcome && status.lastOutcome.outcome === 'unavailable') { state = 'unavailable'; reason = status.lastError ? status.lastError.code : null; } else state = 'on';
  }
  const computers = [];
  try {
    const names = await computerNames(getDomainsDir());
    const root = laneCacheDir();
    const idx = JSON.parse(await readFile(path.join(root, LANE_INDEX_FILE), 'utf8'));
    for (const [m, info] of Object.entries(idx.machines || {})) {
      computers.push({ machine: m, name: names.get(installIdOf(m)) || null, sentAt: info.sentAt || null, receivedAt: info.receivedAt || null, pairs: Number.isInteger(info.pairs) ? info.pairs : 0 });
    }
  } catch { /* no cache */ }
  computers.sort((a, b) => (a.machine < b.machine ? -1 : 1));
  return {
    enabled,
    state,
    reason,
    why: reason ? LANE_REASONS[reason] || null : null,
    intervalSec: Math.round(intervalMs() / 1000),
    lastCheckedAt: status.lastCheckedAt,
    lastSentAt: status.lastSentAt,
    lastReceivedAt: status.lastReceivedAt,
    nextAt: enabled && status.timer && !status.paused ? iso(status.nextAt) : null,
    lastOutcome: status.lastOutcome ? { ...status.lastOutcome } : null,
    lastError: status.lastError ? { ...status.lastError } : null,
    backoffUntil: status.backoffUntil ? iso(status.backoffUntil) : null,
    computers,
    notSent: status.notSent ? { overCap: status.notSent.overCap, noJournal: status.notSent.noJournal, ignored: status.notSent.ignored, credential: status.notSent.credential, symlink: status.notSent.symlink, nested: status.notSent.nested } : null,
  };
}

/**
 * R10 (CONTRACT-v4180 §5): one lane run soon after a save from the MCP
 * (save_working_state / save_spec), so a handoff saved with the app closed on
 * this computer still goes out. Best-effort, never throws, never awaited by
 * the save, coalesced (one in flight per process), and only when this
 * computer turned the lane on. Same lock and same chokepoints as the tick.
 */
let _soon = null;
export function laneSendAfterSave() {
  try {
    const on = deps.enabled();
    if (_soon) return _soon;
    // v4.19.0: the Team projects ride the same send. With the lane off nothing
    // changes for the caller (null), and without a Team project nothing is sent.
    const lane = on ? Promise.resolve().then(() => runLaneOnce()).catch(() => null) : Promise.resolve(null);
    const run = lane.then(async (r) => {
      try { const t = await teamModule(); if (await t.hasTeamProjects()) await t.teamSendAfterSave(); } catch { /* best-effort */ }
      return r;
    }).finally(() => { _soon = null; });
    _soon = run;
    return on ? run : null;
  } catch { return null; }
}

export { laneStateFor } from './lane-read.js';

/** The contract's state word (CONTRACT-v4180 §6) for a status. */
function contractState(st) {
  if (!st.enabled) return 'off';
  if (st.reason === 'lane-identity-conflict') return 'identity-conflict';
  if (st.reason === 'lane-git-too-old') return 'git-too-old';
  if (st.state === 'paused' || (st.lastError && st.lastError.code === 'lane-offline')) return 'paused';
  if (st.state === 'unavailable' || st.state === 'not-connected' || (st.lastError && st.lastError.code === 'lane-push-refused')) return 'refused';
  return 'ok';
}
export const LANE_FRESH_MS = 5 * 60 * 1000;
export const LANE_STOPPED_MS = 60 * 60 * 1000;
/**
 * v4.19.0 (CONTRACT-v4190 §9.1): THE CONNECTION, for a screen that wants to say
 * "kept in step". Pure. `state` above says only whether something is WRONG, so it
 * is `ok` before anything was ever sent; this never is.
 *   off · starting (on, nothing sent yet) · waiting (sent, nothing has arrived yet)
 *   ok (a check that worked ≤ 5 min ago, and something has arrived at least once)
 *   quiet (the last good check is older: the computer slept, or GitHub is slow)
 *   stopped (paused, refused, or no good check for an hour while it tried)
 * `checkedAt` is the last check that WORKED, never the last attempt.
 */
export function laneConnection(st, { state, lastOkAt = null, failingSince = null, now = Date.now() } = {}) {
  const arrivedAt = [st.lastReceivedAt, ...(st.computers || []).map((c) => c.receivedAt)].filter(Boolean).sort().pop() || null;
  const out = (word) => ({ state: word, checkedAt: lastOkAt, sentAt: st.lastSentAt || null, arrivedAt });
  if (!st.enabled) return out('off');
  if (state !== 'ok' && !(st.lastError && st.lastError.code === 'lane-offline')) return out('stopped');
  if (failingSince && now - failingSince >= LANE_STOPPED_MS) return out('stopped');
  if (!st.lastSentAt) return out('starting');
  if (!arrivedAt) return out('waiting');
  return out(lastOkAt && now - Date.parse(lastOkAt) <= LANE_FRESH_MS ? 'ok' : 'quiet');
}

/**
 * GET /api/sync/lane's body (CONTRACT-v4180 §6): { on, state, lastSent,
 * lastReceived, words: { simple, pro } }, plus `detail` (the full status,
 * additive). Codes and times only: no URL, token or path.
 */
export async function laneContractStatus() {
  const st = await laneStatus();
  const state = contractState(st);
  const why = st.why || (st.lastError && LANE_REASONS[st.lastError.code]) || null;
  const words = {
    off: { simple: 'Not kept in step', pro: 'fast lane: off on this computer' },
    ok: { simple: st.lastSentAt && st.lastReceivedAt ? 'Kept in step' : st.lastSentAt ? 'On · nothing has arrived yet' : 'On · nothing sent yet', pro: `fast lane: on · last sent ${st.lastSentAt || 'never'} · last received ${st.lastReceivedAt || 'never'}` },
    paused: { simple: 'Kept in step · paused', pro: `fast lane: paused${st.lastError ? ' (' + st.lastError.code + ')' : ''}${why ? ' · ' + why : ''}` },
    'identity-conflict': { simple: 'Stopped: another computer uses this one’s name', pro: `fast lane: identity conflict · ${LANE_REASONS['lane-identity-conflict']}` },
    'git-too-old': { simple: 'Needs a newer git', pro: `fast lane: ${LANE_REASONS['lane-git-too-old']}` },
    refused: { simple: 'Kept in step · waiting', pro: `fast lane: waiting${st.reason ? ' (' + st.reason + ')' : st.lastError ? ' (' + st.lastError.code + ')' : ''}${why ? ' · ' + why : ''}` },
  }[state];
  return {
    on: st.enabled, state, lastSent: st.lastSentAt, lastReceived: st.lastReceivedAt, words, detail: st,
    connection: laneConnection(st, { state, lastOkAt: status.lastOkAt, failingSince: status.failingSince, now: deps.now() }),
  };
}

/** TEST-ONLY seams for the send/receive halves. */
export const __lane = { collectOwnState, vetLaneTree, sendOnce, receiveOnce, loadSendState, sendStatePath, withLaneLock, gitGate };
