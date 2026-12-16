// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Team projects — THE TRANSPORT (v4.19.0, CONTRACT-v4190 §4, §7, Amendment O1).
 *
 * How a Team project's files travel between different people, through the GitHub
 * repository of a Shared Brain, over GitHub's REST API. No git process, no clone.
 *
 *   refs/heads/curator-team/u<GitHub account number>/<computer>     one writer each
 *
 * WHAT IT TOUCHES, AND NOTHING ELSE
 *   · GitHub: this computer's OWN branch. The wiki's branch is never read or
 *     written, with one exception: an empty repository takes no direct write
 *     ("You are unable to create new references for empty repositories",
 *     docs.github.com/en/rest/git/refs), so it first gets a README file.
 *     Another person's branch is only ever read. Nothing deletes a branch.
 *   · `<user data>/.team/` (paths.js getTeamDir): index.json, the read-only copies,
 *     one send record per repository, the lock. Never under `domains/`.
 *
 * THE RULES
 *   1. WHAT IS SENT is buildTeamBranch()'s list of files, byte for byte. This file
 *      may hold one back (it looks like a password or key); it never adds a field.
 *   2. WHO WROTE IT is the branch's name, and only after GitHub's activity names
 *      that account for exactly that commit (sharedbrain-team-check.js). Until then
 *      the last confirmed copy stays in use, however long it takes.
 *   3. EVERYTHING RECEIVED IS HOSTILE until checked, in this order: the answer's
 *      size, the branch's name, who pushed, the file list (complete, known paths,
 *      plain files, sizes), the bytes against their own hash, their text and shape.
 *   4. The token is a header of a request to api.github.com and nothing else. Errors
 *      here are CODES; GitHub's own words are never kept, shown or logged.
 *   5. An idle check is one conditional request and writes nothing. GitHub answers
 *      304, which "does not count against your primary rate limit" (docs.github.com/
 *      en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).
 *
 * Reached from mcp/ (after a save): no stdout, and never team-record.js.
 */
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import { existsSync } from 'fs';
import { readFile, writeFile, mkdir, rename, rm, readdir, lstat } from 'fs/promises';
import { getTeamDir } from './paths.js';
import { getComputerName } from './config.js';
import { writeFileAtomic } from './atomic-write.js';
import { GITHUB_API, curatorVersion, githubReadHeaders, rateLimitReading } from './github-read-client.js';
import { sharedBrainGithubFetch } from './sharedbrain-storage-factory.js';
import { getGithubConnectionForRepo, getSharedBrainWithToken, keepGithubUser } from './sharedbrain-config.js';
import { githubTokenKind } from './sharedbrain-token.js';
import { whoPushed } from './sharedbrain-team-check.js';
import { scrubSecrets } from './logger.js';
import { withFileLock } from './lane.js';
import { defaultComputerName, cleanComputerName } from './computers.js';
import { parseSpec } from './spec.js';
import {
  TEAM_FORMAT, TEAM_LIMITS, isComputerId, isLogin, isPersonId, isProjectKey, matchTeamPath, newComputerId, ownerOfKey,
  parseAnswers, parseMember, parseTeamBranch, parseTeamRecord, teamRepoKey, vetTeamTree,
} from './team-view.js';
import { buildTeamBranch, listTeamProjects, noteTeamComputer, readTeam } from './working-state.js';

const REF = 'refs/heads/curator-team/';
const SHA_RE = /^[0-9a-f]{40}$/;
const USER_AGENT = () => `the-curator-sharedbrain/${curatorVersion()}`;
const MINUTE = 60 * 1000;
export const SEND_EVERY_MS = MINUTE;
const BACKOFF_MAX_MS = 30 * MINUTE;
const FRESH_MS = 5 * MINUTE;
const STOPPED_MS = 60 * MINUTE;
const LONG_WAIT_MS = 24 * 60 * MINUTE;
const GONE_KEEP_MS = 30 * 24 * 60 * MINUTE;
/** New or waiting branches asked about in one check; the rest follow on the next. */
const LOOKS_PER_CHECK = 24;
/** GitHub's page names no pages for the list of branches; if it ever answers in pages, at most this many are read. */
const LIST_PAGES = 20;
const COMPUTERS_PER_PERSON = 8;
const HEALS_PER_DAY = 3;
const REQUEST_MS = 20 * 1000;
/** "You may not" is believed after this many refused tries over this long, nothing good between. */
const SETTLE_TRIES = 3;
const SETTLE_MS = 4 * MINUTE;
const AGAIN_MS = 1500;
const ANSWER_CAP = 1024 * 1024;
const README = 'This repository belongs to a team that works with The Curator.\nThe Curator keeps the files here. Please do not change them by hand.\n';

/** One plain sentence per code. No name, no address, no token. */
export const TEAM_REASONS = Object.freeze({
  'team-no-connection': 'This computer has no GitHub token for the team’s folder. Add it in Setup, under Work with other people.',
  'team-token-refused': 'GitHub did not accept the token for the team’s folder. Replace the GitHub token.',
  'team-no-access': 'GitHub does not let you into the team’s folder. Accept the invitation, or ask the person who invited you.',
  'team-not-yet': 'GitHub does not answer for this project yet. The Curator tries again by itself.',
  'team-needs-write': 'You can read the team’s folder, but not write to it. Ask the person who invited you for the role “Write”.',
  'team-not-private': 'The team’s folder on GitHub is not private: everyone could read it. Nothing is sent. Make the repository private on GitHub.',
  'team-wrong-account': 'The GitHub token on this computer belongs to another GitHub account than the one that joined this project.',
  'team-rate-limited': 'GitHub asks The Curator to wait. It tries again by itself.',
  'team-offline': 'GitHub could not be reached. The Curator tries again by itself.',
  'team-github-trouble': 'GitHub answered with an error. The Curator tries again by itself.',
  'team-push-refused': 'GitHub did not take the change. A rule of the repository may not allow it.',
  'team-second-writer': 'Another computer is sending as this one. Nothing was overwritten. Give this computer a new number to go on.',
  'team-overwritten': 'Someone keeps changing your part of the team’s folder. Nothing more is sent today.',
  'team-waits-for-github': 'GitHub has not confirmed yet who changed your part. The Curator tries again by itself.',
  'team-too-many-branches': 'The team’s folder holds more than The Curator can read.',
  'team-index-newer': 'A newer version of The Curator wrote the team’s copies on this computer. Update The Curator.',
  'team-too-large': 'The team’s folder holds a file that is too large.',
  'team-busy': 'The Curator is already exchanging the team’s files. Try again in a moment.',
  'team-io': 'The team’s files could not be written on this computer.',
  'no-team-project': 'No Team project uses that repository on this computer.',
  'invalid-repo': 'That is not a GitHub repository.',
});
/** These end only by something a person does; the others are tried again. */
const HARD = new Set(['team-not-private', 'team-no-connection', 'team-token-refused', 'team-no-access', 'team-needs-write', 'team-wrong-account', 'team-second-writer', 'team-overwritten', 'team-index-newer', 'team-too-many-branches']);

class TeamError extends Error {
  constructor(code, { until = 0, sure = false } = {}) { super(code); this.code = code; this.until = until; this.sure = sure; }
}
const no = (reason, extra = {}) => ({ ok: false, reason, message: extra.message || TEAM_REASONS[reason] || 'The team’s files could not be exchanged.', ...extra });

let deps = { now: () => Date.now(), sleep: (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); }) };
const defaults = { ...deps };
/** TEST-ONLY: a clock and a sleep; null restores. */
export function __setTeamDepsForTest(o) { deps = o ? { ...defaults, ...o } : { ...defaults }; }
/** TEST-ONLY: forget what this process knows (as a restart does). */
export function __resetTeamForTest() { memory.clear(); flights.clear(); for (const t of later.values()) clearTimeout(t); later.clear(); }
const isoNow = () => new Date(deps.now()).toISOString();

// ── what this process knows about a repository (never written as such) ──────
const memory = new Map();
const flights = new Map();
const later = new Map();
const slot = () => ({ error: null, failures: 0, failingSince: 0, backoffUntil: 0, denials: 0, deniedSince: 0 });
function memOf(rk) {
  if (!memory.has(rk)) {
    memory.set(rk, {
      pages: null, tips: null, okAt: 0, limitedUntil: 0, stoppedFor: null, account: null, activity: new Map(), nextAsk: new Map(), ownGone: false, ownMoved: null,
      // Sending and reading fail on their own: a person who may not write still reads.
      send: slot(), check: slot(), find: slot(),
    });
  }
  return memory.get(rk);
}

// ── GitHub ───────────────────────────────────────────────────────────────

/** The body as text, never more than `cap` bytes of it in memory. */
async function readCapped(res, cap) {
  if (Number(res.headers.get('content-length')) > cap) { try { await res.body.cancel(); } catch { /* closed */ } throw new TeamError('team-too-large'); }
  if (!res.body) return '';
  const chunks = []; let n = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > cap) { try { await reader.cancel(); } catch { /* closed */ } throw new TeamError('team-too-large'); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * One request. Answers { status, json, etag } for 2xx, 304 and the 4xx a caller
 * decides about; everything else is a TeamError with a code. GitHub's own text
 * goes no further than this function.
 */
async function github(pat, method, url, { body = null, etag = null, cap = ANSWER_CAP } = {}) {
  let res; let text;
  try {
    res = await sharedBrainGithubFetch()(`${GITHUB_API}${url}`, {
      method,
      headers: githubReadHeaders({ token: pat, userAgent: USER_AGENT(), extra: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(etag ? { 'If-None-Match': etag } : {}) } }),
      ...(body ? { body: JSON.stringify(body) } : {}),
      // A write is never sent on to another address.
      redirect: method === 'GET' ? 'follow' : 'manual',
      signal: AbortSignal.timeout(REQUEST_MS),
    });
    text = res.status === 304 || res.status === 204 ? '' : await readCapped(res, cap);
  } catch (err) { throw err instanceof TeamError ? err : new TeamError('team-offline'); }
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  const s = res.status;
  const rl = rateLimitReading(res);
  const retry = Number(res.headers.get('retry-after'));
  const says = json && typeof json.message === 'string' ? json.message : '';
  if (s === 429 || (s === 403 && (rl.exhausted || retry > 0 || /rate limit/i.test(says)))) {
    const reset = rl.exhausted && Number(rl.reset) > 0 ? Number(rl.reset) * 1000 : 0;
    const now = deps.now();
    throw new TeamError('team-rate-limited', { until: Math.min(now + 2 * 60 * MINUTE, Math.max(now + MINUTE, reset, retry > 0 ? now + retry * 1000 : 0)) });
  }
  if (s === 401) throw new TeamError('team-token-refused');
  if (s >= 500 || (s >= 300 && s < 400 && s !== 304)) throw new TeamError('team-github-trouble');
  if (s >= 200 && s < 300 && s !== 204 && json === null) throw new TeamError('team-github-trouble');
  return { status: s, json, etag: res.headers.get('etag'), link: res.headers.get('link') };
}
/**
 * A request about the repository of `cx`. 403 and 404 there mean "you may not", or
 * GitHub does not know yet that you may (measured 2026-12-15: a 404 for one write,
 * a second after others by the same token worked). So it is asked once more, ONE
 * time per run; what then remains is judged by settled(). Nothing was done by a
 * refused request, so asking again is safe for a write too.
 */
async function ask(cx, method, p, opts = {}) {
  const go = () => github(cx.conn.github_pat, method, `/repos/${encodeURIComponent(cx.conn.github_repo_owner)}/${encodeURIComponent(cx.conn.github_repo_name)}${p}`, opts);
  const refused = (x) => (x.status === 403 || x.status === 404) && !(opts.allow || []).includes(x.status);
  let r = await go();
  if (refused(r) && !cx.again) { cx.again = true; await deps.sleep(AGAIN_MS); r = await go(); }
  if (refused(r)) throw new TeamError(method === 'GET' ? 'team-no-access' : 'team-needs-write');
  return r;
}

async function accountOf(conn, m) {
  const kept = conn.github_user;
  if (kept && isPersonId(kept.id) && isLogin(kept.login)) return { id: kept.id, login: kept.login };
  if (m.account && m.account.pat === conn.github_pat) return m.account.who;
  const r = await github(conn.github_pat, 'GET', '/user');
  if (r.status !== 200 || !isPersonId(r.json.id) || !isLogin(r.json.login)) throw new TeamError('team-github-trouble');
  const who = { id: r.json.id, login: r.json.login };
  m.account = { pat: conn.github_pat, who };
  return who;
}

// ── the files on this computer ───────────────────────────────────────────
const indexFile = () => path.join(getTeamDir(), 'index.json');
const sentFile = (rk) => path.join(getTeamDir(), `sent-${rk}.json`);
const copyDir = (rk, b) => path.join(getTeamDir(), 'cache', rk, `u${b.person}`, b.computer);
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const locked = (fn) => withFileLock(path.join(getTeamDir(), 'team.lock'), fn, deps.now())
  .then((r) => { if (r && r.skipped) throw new TeamError('team-busy'); return r; });

/** A missing or damaged index is an empty one: every copy is then fetched and checked again. */
async function readIndex() {
  let o = null;
  try { o = JSON.parse(await readFile(indexFile(), 'utf8')); } catch { o = null; }
  if (plain(o) && Number.isInteger(o.v) && o.v > 1) throw new TeamError('team-index-newer');
  return plain(o) && o.v === 1 && plain(o.repos) ? o : { v: 1, repos: {} };
}
function repoIn(idx, rk, repo) {
  const r = idx.repos[rk];
  if (plain(r) && plain(r.branches)) return r;
  return (idx.repos[rk] = { repo, checkedAt: null, etag: null, branches: {} });
}
const withoutTimes = (idx) => JSON.stringify(idx, (k, v) => (k === 'checkedAt' ? undefined : v));
/** Written only when something other than the time of the check differs. */
async function writeIndex(idx, before, rk) {
  if (withoutTimes(idx) === before) return false;
  if (idx.repos[rk]) idx.repos[rk].checkedAt = isoNow();
  await mkdir(getTeamDir(), { recursive: true, mode: 0o700 });
  await writeFileAtomic(indexFile(), JSON.stringify(idx, null, 1), { mode: 0o600 });
  return true;
}
const freshSent = (person) => ({ v: 1, person, computer: null, lastSent: null, before: null, tree: null, digest: null, sentAt: null, pendings: [], refused: null, adoptedAt: null, heals: [], recreatedAt: null, erase: false, noted: [], notSent: [], closed: false });
async function readSent(rk, person) {
  let s = null;
  try { s = JSON.parse(await readFile(sentFile(rk), 'utf8')); } catch { s = null; }
  // The branch is named after the account: another account is another branch.
  const ok = plain(s) && s.v === 1 && isComputerId(s.computer) && (!s.person || !person || s.person === person);
  const fresh = freshSent(person || null);
  return ok ? { ...fresh, ...s, person: person || s.person, pendings: Array.isArray(s.pendings) ? s.pendings.filter((c) => SHA_RE.test(c)).slice(-20) : [] } : fresh;
}
async function writeSent(rk, s) {
  const text = JSON.stringify(s, null, 1);
  try { if (await readFile(sentFile(rk), 'utf8') === text) return; } catch { /* none yet */ }
  await mkdir(getTeamDir(), { recursive: true, mode: 0o700 });
  await writeFileAtomic(sentFile(rk), text, { mode: 0o600 });
}
/** A copy's files as { path: Buffer }, from the closed list only; no link is followed. */
async function readCopy(dir) {
  const out = new Map();
  const walk = async (abs, rel) => {
    let ents = [];
    try { ents = await readdir(abs, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && r.split('/').length < 4) await walk(path.join(abs, e.name), r);
      else if (e.isFile() && matchTeamPath(r)) {
        try { const a = path.join(abs, e.name); if ((await lstat(a)).size <= TEAM_LIMITS.specBytes + TEAM_LIMITS.jsonBytes) out.set(r, await readFile(a)); } catch { /* unreadable: fetched again */ }
      }
    }
  };
  await walk(dir, '');
  return out;
}
/** Replace one copy in two renames. `files`: [{ path, text }], every path already vetted. */
async function writeCopy(rk, b, files) {
  const root = path.join(getTeamDir(), 'cache', rk);
  const tmp = path.join(root, `.tmp-${randomBytes(4).toString('hex')}`);
  await mkdir(tmp, { recursive: true, mode: 0o700 });
  try {
    for (const f of files) {
      if (!matchTeamPath(f.path)) throw new TeamError('team-io');
      const abs = path.join(tmp, ...f.path.split('/'));
      await mkdir(path.dirname(abs), { recursive: true, mode: 0o700 });
      await writeFile(abs, f.text, { mode: 0o600, flag: 'wx' });
    }
    const dir = copyDir(rk, b);
    await mkdir(path.dirname(dir), { recursive: true, mode: 0o700 });
    const old = path.join(root, `.old-${randomBytes(4).toString('hex')}`);
    if (existsSync(dir)) await rename(dir, old);
    await rename(tmp, dir);
    await rm(old, { recursive: true, force: true });
  } catch (err) {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
    throw err instanceof TeamError ? err : new TeamError('team-io');
  }
}
/** What a run that died between two renames left behind. */
async function sweep(rk) {
  const root = path.join(getTeamDir(), 'cache', rk);
  let names = [];
  try { names = await readdir(root); } catch { return; }
  for (const n of names) if (/^\.(tmp|old)-[0-9a-f]{8}$/.test(n)) await rm(path.join(root, n), { recursive: true, force: true }).catch(() => {});
}

// ── one run: who, where, may I ─────────────────────────────────────────

async function projectsOf(rk, all = null) { return (all || await listTeamProjects()).filter((p) => p.repo && teamRepoKey(p.repo) === rk); }

async function open(repo, { force = false, kind = 'check', all = null } = {}) {
  const rk = teamRepoKey(repo);
  if (!rk) throw new TeamError('invalid-repo');
  const mine = await projectsOf(rk, all);
  if (!mine.length) throw new TeamError('no-team-project');
  const m = memOf(rk);
  const conn = getGithubConnectionForRepo(repo);
  if (!conn) throw new TeamError('team-no-connection');
  // A stop belongs to the token it happened with: a new token starts again.
  if (m.stoppedFor && m.stoppedFor !== conn.github_pat) { m.stoppedFor = null; m.send = slot(); m.check = slot(); }
  const now = deps.now();
  if (now < m.limitedUntil) throw new TeamError('team-rate-limited', { until: m.limitedUntil });
  if (force) { m.stoppedFor = null; m.send.backoffUntil = 0; m.check.backoffUntil = 0; m.nextAsk.clear(); }
  if (m.stoppedFor || now < m[kind].backoffUntil) { const e = new TeamError(m.stoppedFor ? 'team-token-refused' : m[kind].error || 'team-offline'); e.kept = true; throw e; }
  const me = await accountOf(conn, m);
  const own = mine.filter((p) => p.person === me.id);
  if (!own.length) throw new TeamError('team-wrong-account');
  return { rk, repo, conn, m, me, mine: own, active: own.filter((p) => p.state === 'active') };
}
/**
 * The code to show for a failure. One refused request proves nothing about a
 * person's access: until it has lasted, it is `team-not-yet`, which stops nothing.
 */
function settled(k, err) {
  if (err.sure || !['team-no-access', 'team-needs-write'].includes(err.code)) return err.code;
  const now = deps.now();
  if (!k.denials) k.deniedSince = now;
  k.denials++;
  return k.denials >= SETTLE_TRIES && now - k.deniedSince >= SETTLE_MS ? err.code : 'team-not-yet';
}
/** Known without asking GitHub, so there is nothing to wait for. */
const NO_BACKOFF = new Set(['team-no-connection', 'team-wrong-account', 'team-second-writer', 'team-index-newer']);
/** Remember a failure; answers the code a person is told. */
function failed(m, kind, err, conn) {
  if (err.kept || err.code === 'team-busy' || err.code === 'no-team-project') return err.code;
  const now = deps.now(); const k = m[kind];
  const code = k.error = settled(k, err);
  if (err.code === 'team-rate-limited') { m.limitedUntil = Math.max(m.limitedUntil, err.until); return code; }
  if (err.code === 'team-token-refused' && conn) { m.stoppedFor = conn.github_pat; return code; }
  if (!k.failingSince) k.failingSince = now;
  if (NO_BACKOFF.has(err.code)) return code;
  k.failures = Math.min(k.failures + 1, 8);
  k.backoffUntil = now + Math.min(BACKOFF_MAX_MS, 90 * 1000 * 2 ** (k.failures - 1));
  return code;
}
/** Run `fn(cx)`; a failure becomes a code and is remembered, a success forgets it. Never throws. */
async function run(repo, opts, fn) {
  const rk = teamRepoKey(repo); const kind = opts.kind || 'check';
  let cx = null;
  try {
    cx = await open(repo, opts);
    const r = await fn(cx);
    if (!opts.aside) { cx.m[kind] = slot(); if (kind === 'check') cx.m.okAt = deps.now(); }
    return r;
  } catch (e) {
    const err = e instanceof TeamError ? e : new TeamError('team-io');
    const code = rk ? failed(memOf(rk), kind, err, cx ? cx.conn : getGithubConnectionForRepo(repo)) : err.code;
    return no(code, err.built ? { message: err.built.message, domain: err.built.domain, project: err.built.project } : {});
  }
}

// ── SEND ─────────────────────────────────────────────────────────────────

const MORE_SECRETS = /\bAKIA[0-9A-Z]{12,}|\bxox[abprs]-[A-Za-z0-9-]{10,}|\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}|(?:pass(?:word|wd|phrase)|secret|api[ _-]?key|token)["'`]?\s*[:=]\s*["'`]?(?=[^\s"'`]*[0-9])[^\s"'`]{12,}/i;
/** Does this text hold something shaped like a password or key? Never says what. */
export function looksSecret(text, pat = null) {
  return scrubSecrets(text) !== text || MORE_SECRETS.test(text) || (!!pat && text.includes(pat));
}

/** The name the team sees: the one the person gave this computer, else a plain kind of computer. Never a hostname. */
function computerNameHere() {
  let set = null;
  try { set = cleanComputerName(getComputerName()); } catch { set = null; }
  return set || defaultComputerName({ platform: process.platform, osName: '' });
}

/** The files to send now, with the ones held back. A whole file is kept back; never a changed one sent. */
async function composeNow(cx, sent) {
  const b = await buildTeamBranch({ repo: cx.repo, person: cx.me.id, computer: { id: sent.computer, name: computerNameHere() }, appVersion: curatorVersion() });
  if (!b.ok) { const e = new TeamError(b.reason); e.kept = true; e.built = b; throw e; }
  const files = []; const notSent = [];
  let before = null;
  for (const f of b.files) {
    if (!looksSecret(f.text, cx.conn.github_pat)) { files.push({ path: f.path, text: f.text }); continue; }
    notSent.push({ path: f.path, reason: 'looks-secret' });
    if (matchTeamPath(f.path).kind === 'handoff') continue;
    // Without its Tasks or its record a branch would say something else, so the
    // others keep what was sent last time.
    before = before || await readCopy(copyDir(cx.rk, { person: cx.me.id, computer: sent.computer }));
    if (before.has(f.path)) files.push({ path: f.path, text: before.get(f.path).toString('utf8') });
  }
  return { files, notSent, digest: createHash('sha256').update(JSON.stringify(files)).digest('hex'), projects: b.projects };
}

async function writeTree(cx, files) {
  const body = { tree: files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.text })) };
  for (let i = 0; ; i++) {
    const r = await ask(cx, 'POST', '/git/trees', { body });
    if (r.status === 201 && SHA_RE.test(String(r.json.sha))) return r.json.sha;
    if (r.status !== 409 || i >= 3) throw new TeamError('team-push-refused');
    // "Git Repository is empty": the first file of all. Somebody else may be faster; that is fine.
    // Measured 2026-12-15: the direct write then works after about half a second.
    if (i === 0) await ask(cx, 'PUT', '/contents/README.md', { body: { message: 'The Curator: first file', content: Buffer.from(README).toString('base64') } });
    await deps.sleep(i === 0 ? 700 : 1500);
  }
}
async function writeCommit(cx, tree, parents) {
  const who = { name: 'The Curator', email: 'thecurator@local', date: isoNow() };
  const r = await ask(cx, 'POST', '/git/commits', { body: { message: 'curator-team', tree, parents, author: who, committer: who } });
  if (r.status !== 201 || !SHA_RE.test(String(r.json.sha))) throw new TeamError('team-push-refused');
  return r.json.sha;
}
const branchName = (b) => `u${b.person}/${b.computer}`;
const headPath = (b) => `heads/curator-team/${branchName(b)}`;
async function tipOf(cx, b) {
  const r = await ask(cx, 'GET', `/git/ref/${headPath(b)}`, { allow: [404] });
  if (r.status === 404 || r.status === 409) return null;
  const sha = r.status === 200 && r.json.ref === `refs/${headPath(b)}` && plain(r.json.object) ? r.json.object.sha : null;
  if (!SHA_RE.test(String(sha))) throw new TeamError('team-github-trouble');
  return sha;
}

/** Does this branch on GitHub hold nothing newer than what this computer would send? Then it is our own, older. */
function oursAndOlder(theirs, mine) {
  const at = (v) => Date.parse(v || '') || 0;
  const J = (t) => { try { return JSON.parse(t); } catch { return null; } };
  for (const [p, text] of theirs) {
    const k = matchTeamPath(p);
    if (k.kind === 'format' || k.kind === 'member') continue;
    const own = mine.get(p);
    if (own === undefined) return false;
    if (own === text) continue;
    if (k.kind === 'team') { const a = parseTeamRecord(text, k.key); const b = parseTeamRecord(own, k.key); if (!a || !b || a.version >= b.version) return false; }
    if (k.kind === 'spec') { const a = parseSpec(text, { team: true }); const b = parseSpec(own, { team: true }); if (!a.front || !b.front || !(a.front.version < b.front.version)) return false; }
    if (k.kind === 'me') { const a = J(text); const b = J(own); if (!a || !b || at(a.joinedAt) > at(b.joinedAt) || at(a.leftAt) > at(b.leftAt)) return false; }
    if (k.kind === 'answers') { const b = parseAnswers(own); if (parseAnswers(text).some((x) => !b.some((y) => y.task === x.task && y.kind === x.kind && y.at >= x.at))) return false; }
    if (k.kind === 'reports') { const a = J(text); const b = J(own); if (!Array.isArray(a) || !Array.isArray(b) || a.some((x) => !b.some((y) => y.task === (x || {}).task && at(y.at) >= at((x || {}).at)))) return false; }
    if (k.kind === 'handoff') { const s = (t) => at((/^saved: (.*)$/m.exec(t) || [])[1]); if (s(text) > s(own)) return false; }
  }
  return true;
}

/**
 * The branch is not where we left it. Returns the commit to build on (null: it is
 * gone, start it again), or throws. NEVER a forced move: what lies there stays
 * in the history.
 */
async function whereToBuild(cx, b, sent, files) {
  const tip = await tipOf(cx, b);
  if (tip === null) return null;
  if (tip === sent.lastSent || sent.pendings.includes(tip)) return tip;      // a push of ours whose answer was lost
  const said = await activityOf(cx, b, tip);
  const now = deps.now();
  if (said.verdict === 'held') {
    sent.heals = sent.heals.filter((t) => now - Date.parse(t) < LONG_WAIT_MS);
    if (healsToday(sent) >= HEALS_PER_DAY) throw new TeamError('team-overwritten');
    sent.heals.push(isoNow());
    return tip;
  }
  if (said.verdict === 'waiting') throw new TeamError('team-waits-for-github');
  const there = await fetchBranch(cx, b, tip, new Map());
  const again = sent.adoptedAt && now - Date.parse(sent.adoptedAt) < LONG_WAIT_MS;
  if (again || !there.files || !oursAndOlder(new Map(there.files.map((f) => [f.path, f.text])), new Map(files.map((f) => [f.path, f.text])))) {
    sent.refused = { code: 'team-second-writer', at: isoNow() };
    throw new TeamError('team-second-writer');
  }
  sent.adoptedAt = isoNow();
  return tip;
}

const healsToday = (s) => s.heals.filter((t) => deps.now() - Date.parse(t) < LONG_WAIT_MS).length;
async function sendRepo(cx, o = {}) {
  const look = await readSent(cx.rk, cx.me.id);
  // "Delete it from GitHub" holds until it is done, however many tries that takes.
  const erase = o.erase === true || look.erase === true;
  if (look.refused) throw new TeamError(look.refused.code);
  if (!look.lastSent && !cx.active.length) return { ok: true, sent: false, queued: false, commit: null, notSent: [] };
  // Our branch was deleted on GitHub: make it again, at most once an hour, and not for someone who was removed.
  // Another account moved our branch (the last check saw GitHub name it): put it right although nothing changed here.
  // Never for our own account (a second computer with this number is whereToBuild's question), and HEALS_PER_DAY at most.
  const movedOn = (s) => !!s.lastSent && cx.active.length > 0 && !!cx.m.ownMoved && cx.m.ownMoved !== s.lastSent && !s.pendings.includes(cx.m.ownMoved);
  if (movedOn(look) && !erase && healsToday(look) >= HEALS_PER_DAY) throw new TeamError('team-overwritten');
  const lostOn = (s, c) => cx.m.ownGone && !!s.lastSent && c.projects.length > 0 && !(deps.now() - Date.parse(s.recreatedAt || '') < 60 * MINUTE);
  if (look.computer && look.lastSent && !look.pendings.length && !erase) {
    const c = await composeNow(cx, look);
    const gone = lostOn(look, c);
    const same = c.digest === look.digest && !movedOn(look);
    if (!gone && same && JSON.stringify(c.notSent) === JSON.stringify(look.notSent) && look.closed === !cx.active.length) return { ok: true, sent: false, queued: false, commit: look.lastSent, notSent: c.notSent };
    const wait = SEND_EVERY_MS - (deps.now() - Date.parse(look.sentAt));
    if (!gone && !same && wait > 0) return { ok: true, sent: false, queued: true, waitMs: wait, commit: look.lastSent, notSent: c.notSent };
  }
  if (cx.conn.read_only === true) throw new TeamError('team-needs-write', { sure: true });
  return locked(async () => {
    const sent = await readSent(cx.rk, cx.me.id);
    const result = (o) => ({ ok: true, sent: false, queued: false, commit: sent.lastSent, notSent: sent.notSent, ...o });
    try {
      if (!sent.computer) { sent.computer = newComputerId(); await writeSent(cx.rk, sent); }
      for (const p of cx.mine) {
        const id = `${p.domain}/${p.project}:${p.key}`;
        if (sent.noted.includes(id)) continue;
        const r = await noteTeamComputer(p.domain, p.project, { id: sent.computer });
        if (r.ok) sent.noted = [...sent.noted, id].slice(-200);
      }
      const c = await composeNow(cx, sent);
      sent.notSent = c.notSent;
      const b = { person: cx.me.id, computer: sent.computer };
      const gone = lostOn(sent, c);
      const moved = movedOn(sent);
      if (c.digest === sent.digest && sent.lastSent && !sent.pendings.length && !erase && !gone && !moved) { sent.closed = !cx.active.length; return result({}); }
      // Only plain, known, small files leave, whatever the store answered.
      const vet = vetTeamTree(c.files.map((f) => ({ path: f.path, size: Buffer.byteLength(f.text) })));
      if (!vet.ok) throw new TeamError(vet.reason);

      if (!sent.lastSent) {
        // Once, before anything of this person's leaves: private, and may I write?
        const repo = await ask(cx, 'GET', '');
        if (repo.status !== 200 || repo.json.private !== true) throw new TeamError(repo.status === 200 ? 'team-not-private' : 'team-github-trouble');
        if (!plain(repo.json.permissions) || repo.json.permissions.push !== true) throw new TeamError('team-needs-write');
      }
      const tree = await writeTree(cx, c.files);
      const at = sent.lastSent && (erase || moved) ? await whereToBuild(cx, b, sent, c.files) : sent.lastSent;
      let parent = erase || gone ? null : at;
      let create = !sent.lastSent || gone || at === null;      // no branch: nothing to move
      let commit = null;
      for (let i = 0; ; i++) {
        commit = await writeCommit(cx, tree, parent ? [parent] : []);
        sent.pendings = [...sent.pendings, commit].slice(-20);
        await writeSent(cx.rk, sent);
        const r = create
          ? await ask(cx, 'POST', '/git/refs', { body: { ref: `refs/${headPath(b)}`, sha: commit } })
          : await ask(cx, 'PATCH', `/git/refs/${headPath(b)}`, { body: { sha: commit, force: erase === true && !!sent.lastSent } });
        if (r.status === 200 || r.status === 201) break;
        // 422 (or 409): the branch is not where we thought. Look, once.
        if (i >= 1 || erase) throw new TeamError('team-push-refused');
        parent = await whereToBuild(cx, b, sent, c.files);
        if (parent === commit) break;
        if (parent !== null && parent === sent.lastSent && !create) throw new TeamError('team-push-refused');
        create = parent === null;
      }
      if (gone) sent.recreatedAt = isoNow();
      Object.assign(sent, { lastSent: commit, before: erase ? null : sent.lastSent, tree, digest: c.digest, sentAt: isoNow(), pendings: [], refused: null, erase: false, closed: !cx.active.length });
      cx.m.ownGone = false; cx.m.ownMoved = null;
      await writeSent(cx.rk, sent);
      await writeCopy(cx.rk, b, c.files);
      const idx = await readIndex(); const was = withoutTimes(idx);
      const rep = repoIn(idx, cx.rk, cx.repo);
      rep.branches[branchName(b)] = { commit, tip: commit, verified: true, everVerified: true, login: cx.me.login, sentAt: sent.sentAt, receivedAt: sent.sentAt, newer: false, held: null, waiting: null };
      rep.etag = null;
      if (cx.m.tips) { cx.m.tips.set(branchName(b), commit); cx.m.pages = null; }
      await writeIndex(idx, was, cx.rk);
      return result({ sent: true, commit });
    } finally { await writeSent(cx.rk, sent); }
  });
}

// ── RECEIVE ──────────────────────────────────────────────────────────────

/** Troubles that can be about ONE branch: that one waits, the others go on. */
const ONE_BRANCH = new Set(['team-github-trouble', 'team-too-large', 'team-no-access']);

/** GitHub's word on who pushed `tip`. One request, conditional when asked before. */
async function activityOf(cx, b, tip) {
  const name = branchName(b); const ref = REF + name;
  const was = cx.m.activity.get(name);
  let entries = null;
  try {
    const r = await ask(cx, 'GET', `/activity?ref=${encodeURIComponent(ref)}&per_page=5`, { etag: was ? was.etag : null, allow: [403, 404] });
    if (r.status === 304 && was) entries = was.entries;
    else if (r.status === 200) { entries = r.json; if (r.etag) cx.m.activity.set(name, { etag: r.etag, entries }); }
  } catch (err) { if (!ONE_BRANCH.has(err.code)) throw err; }
  return whoPushed({ entries, ref, tip, person: b.person });
}

/** Nesting of a JSON text, counted before it is parsed. */
export function jsonDepth(text) {
  let d = 0; let max = 0; let str = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '{' || c === '[') { d++; if (d > max) max = d; } else if (c === '}' || c === ']') d--;
  }
  return max;
}
const MAX_DEPTH = 8;
const jsonOk = (text) => { if (jsonDepth(text) > MAX_DEPTH) return null; try { const o = JSON.parse(text); return o && typeof o === 'object' ? o : null; } catch { return null; } };

/**
 * The files of one commit, checked: { files: [{path, text}] } · { newer: true } ·
 * { refused: reason }. `have`: the copy on disk; a file whose hash did not change
 * is not asked for again. Who pushed it is the caller's question, asked BEFORE.
 */
async function fetchBranch(cx, b, commit, have) {
  let t;
  try { t = await ask(cx, 'GET', `/git/trees/${commit}?recursive=1`); } catch (err) { if (err.code === 'team-too-large') return { refused: 'team-over-cap' }; throw err; }
  if (t.status !== 200 || !Array.isArray(t.json.tree)) throw new TeamError('team-github-trouble');
  if (t.json.truncated !== false) return { refused: 'team-truncated' };
  if (t.json.tree.length > TEAM_LIMITS.files * 3) return { refused: 'team-over-cap' };
  const list = [];
  for (const e of t.json.tree) {
    if (!plain(e)) return { refused: 'team-bad-path' };
    if (e.type === 'tree' && e.mode === '040000') continue;
    if (e.type !== 'blob' || e.mode !== '100644' || !SHA_RE.test(String(e.sha)) || typeof e.path !== 'string') return { refused: 'team-bad-path' };
    list.push(e);
  }
  const bytesOf = async (e) => {
    const old = have.get(e.path);
    if (old && gitSha(old) === e.sha) return old;
    let r;
    try { r = await ask(cx, 'GET', `/git/blobs/${e.sha}`, { cap: e.size * 2 + 16 * 1024 }); } catch (err) { if (err.code === 'team-too-large') return null; throw err; }
    if (r.status !== 200 || r.json.encoding !== 'base64' || typeof r.json.content !== 'string') throw new TeamError('team-github-trouble');
    const buf = Buffer.from(r.json.content, 'base64');
    return buf.length === e.size && gitSha(buf) === e.sha ? buf : null;
  };
  const textOf = (buf) => { try { const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf); return s.includes('\0') ? null : s; } catch { return null; } };
  // The format first: a newer one may use paths and sizes this version does not know.
  const fe = list.find((e) => e.path === 'format.json');
  if (!fe || !Number.isInteger(fe.size) || fe.size < 0 || fe.size > TEAM_LIMITS.jsonBytes) return { refused: 'team-bad-content' };
  const fb = await bytesOf(fe); const ft = fb ? textOf(fb) : null; const fo = ft === null ? null : jsonOk(ft);
  if (!fo || !Number.isInteger(fo.v) || fo.v < TEAM_FORMAT) return { refused: 'team-bad-content' };
  if (fo.v > TEAM_FORMAT) return { newer: true };
  const vet = vetTeamTree(list);
  if (!vet.ok) return { refused: vet.reason };
  const files = [];
  for (const e of list) {
    const buf = e === fe ? fb : await bytesOf(e);
    const text = buf ? textOf(buf) : null;
    if (text === null) return { refused: 'team-bad-content' };
    if (e.path.endsWith('.json') && !jsonOk(text)) return { refused: 'team-bad-content' };
    if (e.path.endsWith('.jsonl') && text.split('\n').some((l) => jsonDepth(l) > MAX_DEPTH)) return { refused: 'team-bad-content' };
    files.push({ path: e.path, text });
  }
  return { files };
}
const gitSha = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

/**
 * GitHub's list of the team's branches: Map name → commit. Conditional. When GitHub
 * names a next page it is read too, each page with its own mark: a change on the
 * second page does not change the first one's. Only the QUERY of GitHub's link is
 * used, so the token never follows an address from an answer.
 */
async function listTips(cx, rep) {
  const { m } = cx;
  const was = m.pages; const pages = []; let query = '';
  for (;;) {
    const kept = was && was[pages.length] && was[pages.length].query === query ? was[pages.length] : null;
    const atStart = !pages.length && !m.tips ? rep.etag : null;
    let r;
    try { r = await ask(cx, 'GET', `/git/matching-refs/heads/curator-team/${query}`, { etag: kept ? kept.etag : atStart }); } catch (err) { throw err.code === 'team-too-large' ? new TeamError('team-too-many-branches') : err; }
    if (r.status === 409 && !pages.length) { m.tips = new Map(); m.pages = null; return m.tips; }      // "Git Repository is empty"
    if (r.status === 304 && kept) pages.push(kept);
    else if (r.status === 304 && atStart) pages.push({ query, etag: atStart, next: null, tips: Object.entries(rep.branches).filter(([, e]) => !e.gone && SHA_RE.test(String(e.tip))).map(([n, e]) => [n, e.tip]) });
    else {
      if (r.status !== 200 || !Array.isArray(r.json)) throw new TeamError('team-github-trouble');
      const tips = [];
      for (const x of r.json) {
        if (!plain(x) || typeof x.ref !== 'string' || !x.ref.startsWith(REF) || !plain(x.object) || x.object.type !== 'commit' || !SHA_RE.test(String(x.object.sha))) continue;
        const name = x.ref.slice(REF.length);
        if (parseTeamBranch(name)) tips.push([name, x.object.sha]);
      }
      pages.push({ query, etag: r.etag || null, next: nextQuery(r.link), tips });
    }
    query = pages.at(-1).next;
    if (!query) break;
    if (pages.length >= LIST_PAGES) throw new TeamError('team-too-many-branches');
  }
  const tips = new Map(pages.flatMap((p) => p.tips));
  m.tips = tips; m.pages = pages;
  for (const map of [m.activity, m.nextAsk]) for (const n of map.keys()) if (!tips.has(n)) map.delete(n);
  return tips;
}
/** The query of the next page in a Link header, or null. */
function nextQuery(link) {
  const u = (/<([^<>]+)>\s*;\s*rel="next"/.exec(String(link || '')) || [])[1];
  try { return u ? new URL(u).search || null : null; } catch { return null; }
}
/**
 * Which branches count, at most 64 and eight of one person: this computer's, then
 * those GitHub confirmed before, then the owners of our projects, then the rest.
 * So nobody can push the others out by making branches.
 */
function chosen(names, rep, cx, own) {
  const owners = new Set(cx.mine.map((p) => ownerOfKey(p.key)));
  const rank = (n) => { const e = rep.branches[n]; return n === own ? 0 : e && e.everVerified ? 1 : owners.has(parseTeamBranch(n).person) ? 2 : parseTeamBranch(n).person === cx.me.id ? 2 : 3; };
  const per = new Map(); const out = [];
  for (const n of [...names].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))) {
    const p = parseTeamBranch(n).person;
    if ((per.get(p) || 0) >= COMPUTERS_PER_PERSON || out.length >= TEAM_LIMITS.branches) continue;
    per.set(p, (per.get(p) || 0) + 1); out.push(n);
  }
  return out;
}
const justSent = (s) => deps.now() - Date.parse(s.sentAt || '') < MINUTE;
/** What differs between GitHub's list and what is kept here. Pure. */
function workOf(cx, rep, tips, sent, removed) {
  const now = deps.now();
  const own = sent.computer ? `u${cx.me.id}/${sent.computer}` : null;
  const out = { look: [], gone: [], drop: [], own };
  const names = chosen(tips.keys(), rep, cx, own);
  for (const n of names) {
    const e = rep.branches[n]; const tip = tips.get(n);
    // A push of ours whose answer was lost: the next send settles it. The one before
    // our last: GitHub's list is a moment behind.
    if (n === own && (sent.pendings.includes(tip) || (tip === sent.before && justSent(sent)))) continue;
    const due = e && e.waiting && now >= (cx.m.nextAsk.get(n) || 0);
    const lost = e && e.commit && !existsSync(copyDir(cx.rk, parseTeamBranch(n)));
    const back = e && e.frozen && !removed.has(parseTeamBranch(n).person);
    if (!e || e.tip !== tip || e.gone || due || lost || back) out.look.push(n);
  }
  for (const [n, e] of Object.entries(rep.branches)) {
    if (tips.has(n) ? names.includes(n) : n === own) continue;
    if (!parseTeamBranch(n) || !e.commit || tips.has(n)) out.drop.push(n);
    else if (!e.gone) out.gone.push(n);
    else if (now - Date.parse(e.gone) > GONE_KEEP_MS) out.drop.push(n);
  }
  return out;
}
/** Beyond the caps, copies whose branch is gone from GitHub go first: the store reads 64 entries at most. */
function surplus(branches, own) {
  const order = Object.entries(branches).sort(([a, x], [b, y]) => (b === own) - (a === own) || !!x.gone - !!y.gone || (a < b ? -1 : 1));
  const per = new Map(); let n = 0;
  return order.filter(([name]) => { const p = parseTeamBranch(name).person; per.set(p, (per.get(p) || 0) + 1); return ++n > TEAM_LIMITS.branches || per.get(p) > COMPUTERS_PER_PERSON; }).map(([name]) => name);
}
/** People removed from EVERY project of ours here: their copy stays as it is (S reads only the commit they were removed at). */
async function removedPeople(cx) {
  let all = null;
  for (const p of cx.active) {
    const t = await readTeam(p.domain, p.project);
    const gone = new Set(((t.view && t.view.people) || []).filter((x) => x.state === 'removed').map((x) => x.id));
    all = all === null ? gone : new Set([...all].filter((x) => gone.has(x)));
  }
  return all || new Set();
}
function askAgainAfter(since) {
  const age = deps.now() - Date.parse(since);
  return age < 10 * MINUTE ? 0 : age < LONG_WAIT_MS ? 10 * MINUTE : 60 * MINUTE;
}

async function checkRepo(cx) {
  let idx = await readIndex();
  let rep = plain(idx.repos[cx.rk]) && plain(idx.repos[cx.rk].branches) ? idx.repos[cx.rk] : { etag: null, branches: {} };
  let sent = await readSent(cx.rk, cx.me.id);
  const tips = await listTips(cx, rep);
  cx.m.ownGone = !!(sent.lastSent && sent.computer && !justSent(sent) && !tips.has(`u${cx.me.id}/${sent.computer}`));
  const idle = (w) => !w.look.length && !w.gone.length && !w.drop.length;
  const tally = (r) => ({ waiting: Object.values(r.branches).filter((e) => e.waiting).length, held: Object.values(r.branches).filter((e) => e.held).length });
  const frozen = (x) => Object.values(x.branches).some((e) => e.frozen);
  const first = workOf(cx, rep, tips, sent, frozen(rep) ? await removedPeople(cx) : new Set());
  noteMoved(cx, rep, tips, first.own);
  if (idle(first)) return { ok: true, changed: [], ...tally(rep) };
  return locked(async () => {
    idx = await readIndex(); const was = withoutTimes(idx);
    rep = repoIn(idx, cx.rk, cx.repo);
    sent = await readSent(cx.rk, cx.me.id);
    const removed = await removedPeople(cx);
    const work = workOf(cx, rep, tips, sent, removed);
    const changed = new Set();
    await sweep(cx.rk);
    for (const n of work.gone) { rep.branches[n].gone = isoNow(); rep.branches[n].waiting = null; }
    for (const n of work.drop) { const b = parseTeamBranch(n); if (b) await rm(copyDir(cx.rk, b), { recursive: true, force: true }); delete rep.branches[n]; changed.add(n); }
    let complete = work.look.length <= LOOKS_PER_CHECK;
    let trouble = null;
    for (const n of work.look.slice(0, LOOKS_PER_CHECK)) {
      const b = parseTeamBranch(n); const tip = tips.get(n);
      const e = { commit: null, tip: null, verified: false, everVerified: false, login: null, sentAt: null, receivedAt: null, newer: false, held: null, waiting: null, ...(rep.branches[n] || {}) };
      delete e.gone; delete e.frozen;
      try {
        if (removed.has(b.person) && n !== work.own) { Object.assign(e, { tip, waiting: null, frozen: true }); rep.branches[n] = e; continue; }
        if (await lookAt(cx, b, tip, e, n === work.own && tip !== sent.lastSent)) changed.add(n);
        rep.branches[n] = e;
      } catch (err) {
        if (!ONE_BRANCH.has(err.code)) { trouble = err; complete = false; break; }     // what was done stays; the rest is asked again
        // Nobody can stop the others by a branch GitHub cannot deliver.
        Object.assign(e, { tip, waiting: { commit: tip, since: e.waiting ? e.waiting.since : isoNow() } });
        cx.m.nextAsk.set(n, deps.now() + Math.max(10 * MINUTE, askAgainAfter(e.waiting.since)));
        rep.branches[n] = e;
      }
    }
    for (const n of surplus(rep.branches, work.own)) { await rm(copyDir(cx.rk, parseTeamBranch(n)), { recursive: true, force: true }); delete rep.branches[n]; }
    rep.etag = complete && cx.m.pages && cx.m.pages.length === 1 ? cx.m.pages[0].etag : null;
    noteMoved(cx, rep, tips, work.own);
    await writeIndex(idx, was, cx.rk);
    if (trouble) throw trouble;
    return { ok: true, changed: [...changed].sort(), ...tally(rep) };
  });
}

/** Did GitHub name another account for what lies on OUR branch now? The next send puts it right. */
function noteMoved(cx, rep, tips, own) {
  const e = own ? rep.branches[own] : null;
  cx.m.ownMoved = e && e.held && e.held.commit === tips.get(own) ? e.held.commit : null;
}

/** One branch that moved, or that still waits. Changes the index entry `e`; returns whether a person would see a difference. */
async function lookAt(cx, b, tip, e, own) {
  const name = branchName(b);
  const said = await activityOf(cx, b, tip);
  const before = JSON.stringify([e.commit, e.held, !!e.waiting, e.newer]);
  const seen = () => JSON.stringify([e.commit, e.held, !!e.waiting, e.newer]) !== before;
  e.tip = tip;
  if (said.verdict === 'waiting') {
    e.waiting = { commit: tip, since: e.waiting ? e.waiting.since : isoNow() };
    cx.m.nextAsk.set(name, deps.now() + askAgainAfter(e.waiting.since));
    if (!e.login) e.login = await loginOf(cx, b.person);
    return seen();
  }
  cx.m.nextAsk.delete(name);
  e.waiting = null;
  if (said.verdict === 'held') {
    if (tip !== e.commit) e.held = { commit: tip, at: said.at, by: said.by };
    return seen();
  }
  if (said.login) e.login = said.login;
  // Our own number, pushed by our own account, yet not by this computer: the next send finds out.
  if (own) return seen();
  if (tip !== e.commit || !existsSync(copyDir(cx.rk, b))) {
    const got = await fetchBranch(cx, b, tip, await readCopy(copyDir(cx.rk, b)));
    if (got.refused) { e.refused = { commit: tip, reason: got.refused }; return true; }
    if (got.newer) { e.newer = true; e.held = null; return true; }
    await writeCopy(cx.rk, b, got.files);
    Object.assign(e, { commit: tip, sentAt: said.at, receivedAt: isoNow() });
  }
  Object.assign(e, { verified: true, everVerified: true, newer: false, held: null });
  delete e.refused;
  return seen();
}
/** GitHub's name for an account number. Public, asked once per waiting branch. */
async function loginOf(cx, id) {
  try { const r = await github(cx.conn.github_pat, 'GET', `/user/${id}`); return r.status === 200 && r.json.id === id && isLogin(r.json.login) ? r.json.login : null; } catch (err) { if (ONE_BRANCH.has(err.code)) return null; throw err; }
}

// ── the public functions ─────────────────────────────────────────────────

/** One at a time per repository and kind in this process; a second caller gets the same answer. */
function flight(key, fn) {
  if (flights.has(key)) return flights.get(key);
  const p = fn().finally(() => flights.delete(key));
  flights.set(key, p);
  return p;
}

/** `all`: listTeamProjects() of this very tick, when the caller has it. */
export function teamSend(repo, { erase = false, all = null } = {}) {
  return flight(`send ${teamRepoKey(repo)} ${erase}`, async () => { if (erase) await wishErase(repo); return run(repo, { kind: 'send', all }, (cx) => sendRepo(cx, { erase })); });
}
/** Written before GitHub is asked, so that a refused or lost try does not forget it. */
async function wishErase(repo) {
  const rk = teamRepoKey(repo);
  try { if (rk) await locked(async () => { const s = await readSent(rk, null); if (s.lastSent && !s.erase) await writeSent(rk, { ...s, erase: true }); }); } catch { /* busy: this try still carries it */ }
}
export function teamCheck(repo, { force = false, all = null } = {}) {
  return flight(`check ${teamRepoKey(repo)} ${force}`, () => run(repo, { force, all }, checkRepo));
}

/** Does this computer have anything to exchange with a team? Reads only. A project left or stopped counts until its end was sent. */
export async function hasTeamProjects() { return (await teamProjectsToCarry()) !== null; }
/** The same question with the list it was answered from, so one tick reads it once. Null: nothing to carry. */
export async function teamProjectsToCarry() {
  const all = await listTeamProjects();
  for (const p of all) {
    if (p.state === 'active') return all;
    if (p.repo && (p.state === 'left' || p.state === 'stopped')) { const s = await readSent(teamRepoKey(p.repo), p.person); if (s.lastSent && !s.closed) return all; }
  }
  return null;
}

/** The team half of the travel tick: every repository once, send then check, one after the other. */
export async function teamTick({ projects = null } = {}) {
  const all = (projects || await listTeamProjects()).filter((p) => p.repo);
  const repos = new Map();
  for (const p of all) { const rk = teamRepoKey(p.repo); if (!repos.has(rk)) repos.set(rk, []); repos.get(rk).push(p); }
  const out = { changed: [], repos: [] };
  for (const [rk, ps] of repos) {
    const repo = ps[0].repo;
    const s = await teamSend(repo, { all });
    if (!ps.some((p) => p.state === 'active')) { if (s.ok && !s.queued) await forget(rk); continue; }
    const c = await teamCheck(repo, { all });
    out.repos.push({ repo, sent: !!s.sent, reason: (!s.ok && s.reason) || (!c.ok && c.reason) || null });
    if (c.ok && c.changed.length) for (const p of ps) if (p.state === 'active') out.changed.push({ domain: p.domain, project: p.project });
  }
  return out;
}
/** Every project of this repository was left or stopped here, and the end is sent: the others' copies go. */
async function forget(rk) {
  const dir = path.join(getTeamDir(), 'cache', rk);
  try {
    const look = await readIndex();
    if (!look.repos[rk] && !existsSync(dir)) return;
    await locked(async () => { const idx = await readIndex(); const was = withoutTimes(idx); delete idx.repos[rk]; await rm(dir, { recursive: true, force: true }); await writeIndex(idx, was, rk); });
    memory.delete(rk);
  } catch { /* the next tick */ }
}

/**
 * After an agent's save (the MCP process, The Curator may be closed): send. A send
 * that must wait for its minute is done once, later, if this process still lives.
 */
export async function teamSendAfterSave() {
  for (const repo of new Map((await listTeamProjects()).filter((p) => p.repo && p.state === 'active').map((p) => [teamRepoKey(p.repo), p.repo])).values()) {
    const r = await teamSend(repo);
    const rk = teamRepoKey(repo);
    if (r.ok && r.queued && !later.has(rk)) {
      const t = setTimeout(() => { later.delete(rk); teamSend(repo).catch(() => {}); }, r.waitMs + 50);
      if (t.unref) t.unref();
      later.set(rk, t);
    }
  }
}

/** Before an agent reads the project: bring the copies up to date, waiting `waitMs` at most. Never fails the read. */
export async function teamFresh(domain, project, { maxAgeMs = 2 * MINUTE, waitMs = 1500 } = {}) {
  try {
    const p = (await listTeamProjects()).find((x) => x.domain === domain && x.project === (project || domain) && x.state === 'active');
    if (!p) return { ok: true, fresh: true };
    const rk = teamRepoKey(p.repo);
    const idx = await readIndex();
    const at = Math.max(memOf(rk).okAt, Date.parse((idx.repos[rk] || {}).checkedAt || '') || 0);
    if (deps.now() - at <= maxAgeMs) return { ok: true, fresh: true };
    let t = null;
    const r = await Promise.race([teamCheck(p.repo), new Promise((res) => { t = setTimeout(() => res(null), waitMs); if (t.unref) t.unref(); })]);
    clearTimeout(t);
    return { ok: true, fresh: !!(r && r.ok) };
  } catch { return { ok: true, fresh: false }; }
}

/** Whose token is it? GitHub is asked once per token; the answer is kept beside the connection. */
export async function teamAccount(connectionId) {
  const conn = getSharedBrainWithToken(connectionId);
  if (!conn || conn.storage_type !== 'github') return no('team-no-connection');
  try {
    const who = await accountOf(conn, { account: null });
    if (!conn.github_user) { try { keepGithubUser(conn.id, conn.github_pat, who); } catch { /* a damaged file is never overwritten; asked again next time */ } }
    return { ok: true, ...who, tokenKind: githubTokenKind(conn.github_pat) };
  } catch (err) { return no(err instanceof TeamError ? err.code : 'team-io'); }
}

/** This computer's number for a repository (made once) and the name the team will see. */
export async function teamComputer(repo) {
  const rk = teamRepoKey(repo);
  if (!rk) return no('invalid-repo');
  try {
    let s = await readSent(rk, null);
    if (!s.computer) s = await locked(async () => { const x = await readSent(rk, null); if (!x.computer) { x.computer = newComputerId(); await writeSent(rk, x); } return x; });
    return { ok: true, id: s.computer, name: computerNameHere() };
  } catch (err) { return no(err instanceof TeamError ? err.code : 'team-io'); }
}
/** The way out of `team-second-writer`: a new number, so a new branch. The old one stays as it is. */
export async function restartTeamComputer(repo) {
  const rk = teamRepoKey(repo);
  if (!rk) return no('invalid-repo');
  try {
    return await locked(async () => {
      const s = await readSent(rk, null);
      if (!s.refused) return no('team-busy', { reason: 'no-change', message: 'This computer is not stopped.' });
      const next = { ...freshSent(s.person), computer: newComputerId() };
      await writeSent(rk, next);
      memOf(rk).send = slot();
      return { ok: true, id: next.computer };
    });
  } catch (err) { return no(err instanceof TeamError ? err.code : 'team-io'); }
}

/** What every screen needs to know, from this computer alone. No request, no write. */
export async function teamStatus(only = null) {
  const now = deps.now();
  const repos = new Map();
  for (const p of await listTeamProjects()) if (p.repo && p.state === 'active' && (!only || teamRepoKey(only) === teamRepoKey(p.repo))) repos.set(teamRepoKey(p.repo), p);
  let idx = { repos: {} }; let broken = null;
  try { idx = await readIndex(); } catch (err) { broken = err.code; }
  const out = [];
  for (const [rk, p] of repos) {
    const m = memOf(rk); const s = await readSent(rk, p.person);
    const rep = plain(idx.repos[rk]) && plain(idx.repos[rk].branches) ? idx.repos[rk] : { branches: {} };
    const checkedMs = Math.max(m.okAt, Date.parse(rep.checkedAt || '') || 0);
    const conn = getGithubConnectionForRepo(p.repo);
    const reason = broken || (!conn ? 'team-no-connection' : m.check.error || (s.refused ? s.refused.code : m.send.error));
    const since = Math.min(...[m.check.failingSince, m.send.failingSince].filter(Boolean), Infinity);
    const stopped = !!reason && (HARD.has(reason) || now - since >= STOPPED_MS);
    const rows = Object.entries(rep.branches).map(([n, e]) => ({ b: parseTeamBranch(n), e })).filter((x) => x.b);
    out.push({
      repo: p.repo, state: stopped ? 'stopped' : !checkedMs ? 'starting' : now - checkedMs > FRESH_MS ? 'quiet' : 'ok',
      reason: reason || null, message: reason ? TEAM_REASONS[reason] || null : null,
      account: conn && conn.github_user ? { id: conn.github_user.id, login: conn.github_user.login } : m.account ? { ...m.account.who } : null,
      checkedAt: checkedMs ? new Date(checkedMs).toISOString() : null, sentAt: s.sentAt,
      receivedAt: rows.filter((x) => x.b.person !== p.person).map((x) => x.e.receivedAt).filter(Boolean).sort().pop() || null,
      waiting: rows.filter((x) => x.e.waiting).map((x) => ({ ...x.b, login: x.e.login || null, since: x.e.waiting.since, long: now - Date.parse(x.e.waiting.since) >= LONG_WAIT_MS })),
      held: rows.filter((x) => x.e.held).map((x) => ({ ...x.b, at: x.e.held.at, by: x.e.held.by, commit: x.e.held.commit, ignored: x.e.held.ignored === true })),
      unreadable: rows.filter((x) => x.e.refused).map((x) => ({ ...x.b, login: x.e.login || null, reason: x.e.refused.reason })),
      notSent: s.notSent, secondWriter: !!(s.refused && s.refused.code === 'team-second-writer'),
    });
  }
  return { ok: true, repos: out };
}

/** The text last sent for one project, word for word. */
export async function teamSent(domain, project) {
  const p = (await listTeamProjects()).find((x) => x.domain === domain && x.project === (project || domain) && x.repo);
  if (!p) return no('no-team-project');
  const rk = teamRepoKey(p.repo); const s = await readSent(rk, p.person);
  if (!s.lastSent) return { ok: true, sentAt: null, files: [] };
  const files = await readCopy(copyDir(rk, { person: p.person, computer: s.computer }));
  return { ok: true, sentAt: s.sentAt, files: [...files].filter(([f]) => f === 'member.json' || f.startsWith(`projects/${p.key}/`)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, b]) => ({ path: f, text: b.toString('utf8') })) };
}

/** The Team projects other people work on in this repository, confirmed ones only. For somebody who may not have joined: nothing is kept. */
export async function findTeamProjects(connectionId) {
  const conn = getSharedBrainWithToken(connectionId);
  if (!conn || conn.storage_type !== 'github') return no('team-no-connection');
  const repo = `${conn.github_repo_owner}/${conn.github_repo_name}`; const rk = teamRepoKey(repo);
  return flight(`find ${rk}`, async () => {
    try {
      const m = { pages: null, tips: null, account: null, activity: new Map(), nextAsk: new Map() };
      if (deps.now() < memOf(rk).limitedUntil) throw new TeamError('team-rate-limited');
      const me = await accountOf(conn, m);
      const here = new Set((await projectsOf(rk)).filter((p) => p.state === 'active').map((p) => p.key));
      const cx = { rk, repo, conn, m, me, mine: [], active: [] };
      const idx = await readIndex(); const kept = plain(idx.repos[rk]) && plain(idx.repos[rk].branches) ? idx.repos[rk].branches : {};
      const tips = await listTips(cx, { etag: null, branches: {} });
      memOf(rk).find = slot();
      const found = new Map();
      for (const n of chosen(tips.keys(), { branches: kept }, cx, null).slice(0, LOOKS_PER_CHECK)) {
        const b = parseTeamBranch(n); const e = kept[n];
        let files;
        if (e && e.verified && e.commit === tips.get(n)) files = [...await readCopy(copyDir(rk, b))].map(([p, t]) => ({ path: p, text: t.toString('utf8') }));
        else {
          const said = await activityOf(cx, b, tips.get(n));
          if (said.verdict !== 'confirmed') continue;
          files = (await fetchBranch(cx, b, tips.get(n), new Map())).files || [];
          b.login = said.login;
        }
        const name = parseMember((files.find((f) => f.path === 'member.json') || {}).text).name;
        for (const f of files) {
          const k = matchTeamPath(f.path);
          // A record counts only in the branch of the person its key names.
          if (!k || k.kind !== 'team' || ownerOfKey(k.key) !== b.person) continue;
          const r = parseTeamRecord(f.text, k.key);
          if (!r || r.stopped || (found.has(k.key) && found.get(k.key).version >= r.version)) continue;
          if (r.removed.some((x) => x.person === me.id)) { found.set(k.key, { version: r.version, hide: true }); continue; }
          found.set(k.key, { version: r.version, row: { key: k.key, name: scrubName(r.name), owner: { id: b.person, login: b.login || (e && e.login) || null, name }, joined: here.has(k.key) } });
        }
      }
      return { ok: true, projects: [...found.values()].filter((x) => !x.hide).map((x) => x.row) };
    } catch (err) {
      if (err instanceof TeamError && err.code === 'team-rate-limited') memOf(rk).limitedUntil = Math.max(memOf(rk).limitedUntil, err.until);
      const code = err instanceof TeamError ? settled(memOf(rk).find, err) : 'team-io';
      return no(code, code === 'team-not-yet' ? { message: 'GitHub does not answer for this project yet. Try again in a moment.' } : {});
    }
  });
}
/** Controls, direction marks and line breaks become a space. */
const scrubName = (s) => [...String(s).replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim()].slice(0, TEAM_LIMITS.projectNameChars).join('');

function heldEntry(idx, rk, b) {
  const rep = idx.repos[rk];
  const e = plain(rep) && plain(rep.branches) ? rep.branches[branchName(b)] : null;
  return e && e.held && SHA_RE.test(String(e.held.commit)) ? e : null;
}
/** What the other account changed, beside the copy in use. Fetched for this one look; nothing is kept. */
export function heldChange({ repo, person, computer } = {}) {
  return run(repo, { aside: true }, async (cx) => {
    const b = parseTeamBranch(`u${person}/${computer}`);
    const e = b && heldEntry(await readIndex(), cx.rk, b);
    if (!e) return no('no-change', { message: 'There is no such change any more.' });
    const have = await readCopy(copyDir(cx.rk, b));
    const got = await fetchBranch(cx, b, e.held.commit, have);
    if (!got.files) return no(got.refused || 'team-newer', { message: 'This change cannot be shown.' });
    const now = new Map(got.files.map((f) => [f.path, f.text]));
    const files = [...new Set([...have.keys(), ...now.keys()])].sort()
      .map((p) => ({ path: p, before: have.has(p) ? have.get(p).toString('utf8') : null, after: now.has(p) ? now.get(p) : null })).filter((f) => f.before !== f.after);
    return { ok: true, commit: e.held.commit, at: e.held.at, by: e.held.by, files };
  });
}
/** A PERSON decided about exactly the change they were shown. Used once: the next change is checked like any other. */
export function decideHeld({ repo, person, computer, commit, use } = {}) {
  return run(repo, { aside: true }, (cx) => locked(async () => {
    const b = parseTeamBranch(`u${person}/${computer}`);
    const idx = await readIndex(); const was = withoutTimes(idx);
    const e = b && heldEntry(idx, cx.rk, b);
    if (!e || e.held.commit !== commit) return no('moved', { message: 'This changed while you were looking. Look again.' });
    const s = await readSent(cx.rk, cx.me.id);
    if (use === true && b.person === cx.me.id && b.computer === s.computer) return no('own-branch', { message: 'This is your own part on this computer. Your next change replaces it.' });
    if (use === true) {
      const got = await fetchBranch(cx, b, commit, await readCopy(copyDir(cx.rk, b)));
      if (!got.files) return no(got.refused || 'team-newer', { message: 'This change cannot be used.' });
      await writeCopy(cx.rk, b, got.files);
      // `verified` stays false: GitHub did not confirm it, a person chose it.
      Object.assign(e, { commit, verified: false, sentAt: e.held.at, receivedAt: isoNow(), held: null });
    } else e.held.ignored = true;
    await writeIndex(idx, was, cx.rk);
    return { ok: true };
  }));
}
