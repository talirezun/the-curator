/**
 * Phone & web, work package 2 (v4.21.0): PUBLISH THE CLOUD INDEX AFTER BACKUP.
 *
 * WHEN. Only after a Backup push that sent something, and after a press that found the copy behind
 * (sync.js pushCore, startAfterBackup), and only when Phone & web is set up on THIS computer
 * (`cloudPublishRecord()`, read from the local record work package 4 keeps).
 * Never on a timer, never at idle, never on another path. With Phone & web off
 * the call starts no git child and writes nothing: Backup's git commands and
 * files are exactly those of v4.20.0 (scripts/test-cloud-publish.js §1).
 *
 * WHAT. The cloud index (cloud-index.js) of the ticked domains, `asOf` the time
 * of the backup commit (HEAD after the push), sent as one commit to the branch
 * `curator-cloud` of the Backup repository, force-pushed with a lease. Backup
 * fetches `main` only, so it never downloads or merges this branch.
 *
 * A SHORT CHAIN, NOT ONE COMMIT (measured, 3,500 pages): a parentless commit
 * made git send the WHOLE index at every publish (8.9 MB for a one-page edit),
 * because git leaves out only what is reachable from the parent of what it
 * sends, never from the branch tip it replaces. So a publish's commit has the
 * last published commit as its parent, and the chain is cut (a parentless
 * commit, the whole index sent once) after REROOT_AFTER_PUBLISHES publishes or
 * REROOT_AFTER_MS, so the branch holds at most that many versions and GitHub
 * drops the rest. The chain length and its start are trailers of the commit
 * (Curator-Cloud-Chain, Curator-Cloud-Rooted).
 *
 * HOW, IN GIT (all through sync.js's laneGit/laneFetch: argv only, the one
 * limiter, sanitized errors). A publish is six git children:
 *   1. `fetch`              the branch as GitHub holds it, into refs/curator-cloud/published
 *                           (nothing travels when this computer sent it last). While something
 *                           is recorded `main` too, into refs/curator-cloud/proof;
 *   2. `cat-file --batch`   HEAD (the backup's commit and time), that commit, its
 *                           manifest.json and each ticked domain's slugs.json (stable page IDs).
 *                           The copy of this very backup is there already: done;
 *   3. `ls-tree -r -z`      its tree (path → blob id), so an unchanged domain is reused by
 *                           blob id, never read, whichever computer built it (v4.22.0);
 *      the build            in a worker thread (cloud-index-worker.js), so the app goes on answering;
 *   4. `fast-import`        writes only the files whose blob is new, in one pack,
 *                           and the commit (refs/curator-cloud/built);
 *   5. `push --force-with-lease=refs/heads/curator-cloud:<what step 1 saw>`
 *                           sends only what GitHub lacks;
 *   6. `update-ref refs/curator-cloud/published`.
 * When the lease fails (another computer published in between), all of it runs once more on what that
 * computer sent. A copy made from a later backup that this computer does not hold is never replaced.
 *
 * BESIDE THE BACKUP, NEVER IN IT (v4.22.0, the owner's test T12). The backup is finished when the notes are on
 * GitHub, and says so; the copy is a job of its own (sync-job.js startPhoneJob) started by the same press. Every
 * error becomes one quiet line of that job: "Claude & ChatGPT index not updated: <reason>". The reasons are fixed
 * sentences (no path, no URL, no token). The record of what was published names the backup commit, so whatever a
 * failure, a stop or a closed app left undone is behind, and the next press sends it. One publish at a time.
 *
 * Never writes to stdout (sync.js is reachable from mcp/).
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { getDomainsDir } from './config.js';
import { getSyncJob, startPhoneJob } from './sync-job.js';
import { unfinishedStartPaths, unfinishedStarts } from './start-runs.js';

export const CLOUD_BRANCH = 'curator-cloud';
export const CLOUD_REF = `refs/heads/${CLOUD_BRANCH}`;
export const PUBLISHED_REF = 'refs/curator-cloud/published';
/** GitHub's `main` as this publish fetched it, while something is recorded: from it is read what stands there. */
export const PROOF_REF = 'refs/curator-cloud/proof';
export const BUILT_REF = 'refs/curator-cloud/built';
export const NOT_UPDATED = 'Claude & ChatGPT index not updated';
/** The chain on curator-cloud is cut (one parentless commit) after this many publishes or this long. */
export const REROOT_AFTER_PUBLISHES = 30;
export const REROOT_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
let _rerootAfter = REROOT_AFTER_PUBLISHES;
/** TEST-ONLY: cut the chain after `n` publishes (null restores). */
export function __setRerootAfterForTest(n) { _rerootAfter = Number.isInteger(n) && n >= 1 ? n : REROOT_AFTER_PUBLISHES; }

const DOMAIN_RE = /^[a-z0-9][a-z0-9_-]*$/i;

/** The reasons a person reads, by code. */
export const REASONS = Object.freeze({
  'token-refused': 'GitHub did not accept the token Backup uses.',
  offline: 'GitHub could not be reached. It is tried again at the next backup.',
  'push-refused': 'GitHub refused the index branch.',
  'build-failed': 'the index could not be built on this computer.',
  'git-failed': 'git could not write the index on this computer.',
  'bad-name': 'a file name in the index could not be written.',
  'brains-unreadable': 'a brain or a project could not be read on this computer just now, so your server was not told a list that is too short. It is tried again at the next backup.',
  'settings-unreadable': 'the settings of one of your computers could not be read, so it is not known what you ticked last, and your server was told nothing. It is tried again at the next backup.',
  'server-gone': 'your server did not answer, so the index branch was not made again. If Claude & ChatGPT was removed on another computer, Back up now there.',
});

// ── the local record (work package 4 owns it) ─────────────────────────────

let _recordForTest; // undefined: the real record
/** TEST-ONLY: the record to use (an object, null, or a function returning one); undefined restores. */
export function __setCloudRecordForTest(v) { _recordForTest = v; }

/**
 * Phone & web on this computer: `{ domains: [...] }` (the ticked domains) when
 * it is set up (cloud-config.js `cloudPublishEnabled()`, work package 4; the
 * domains from `readCloudSettings()`), else null. Files only: never throws,
 * starts no git child.
 */
export async function cloudPublishRecord() {
  let r = null;
  try {
    if (_recordForTest !== undefined) r = typeof _recordForTest === 'function' ? await _recordForTest() : _recordForTest;
    else {
      const cc = await import('./cloud-config.js');
      const set = cc.cloudPublishEnabled() ? cc.readCloudSettings() : null;
      r = set ? { domains: set.domains, address: set.address } : null;
    }
  } catch { r = null; }
  if (!r || typeof r !== 'object' || !Array.isArray(r.domains)) return null;
  return { domains: r.domains.filter((d) => typeof d === 'string' && DOMAIN_RE.test(d)), address: typeof r.address === 'string' ? r.address : null };
}

// ── does the server answer? (AUDIT421 I3) ──────────────────────────────────
//
// The branch `curator-cloud` is CREATED (a first publish from this computer, or
// the branch gone on GitHub) only while the server answers at its address: a
// computer the removal has not reached yet must never bring the index back
// after Remove deleted the server and the branch. One GET of the server's
// public protected-resource metadata, no secret, redirects off, 8 s. Updating
// a branch that exists asks nothing.

let _probeForTest; // undefined: the real request
/** TEST-ONLY: (address) => boolean | Promise<boolean>; undefined restores. */
export function __setServerProbeForTest(fn) { _probeForTest = fn; }
const ADDRESS_RE = /^https:\/\/curator-[a-f0-9]{6}\.[a-z0-9-]+\.workers\.dev\/mcp$/;

/** → true only when the server at `address` answers as itself. Never throws. */
export async function serverAnswers(address) {
  try {
    if (_probeForTest !== undefined) return (await _probeForTest(address)) === true;
    if (typeof address !== 'string' || !ADDRESS_RE.test(address)) return false;
    const origin = new URL(address).origin;
    const res = await fetch(`${origin}/.well-known/oauth-protected-resource/mcp`, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
    if (res.status !== 200) return false;
    const j = await res.json();
    return !!j && j.resource === address;
  } catch { return false; }
}

/** Is Phone & web set up on this computer (so a Backup push publishes)? */
export async function cloudPublishEnabled() {
  return (await cloudPublishRecord()) !== null;
}

// ── git, through sync.js's chokepoints ────────────────────────────────────

let _sync = null;
async function S() { if (!_sync) _sync = await import('./sync.js'); return _sync; }
async function g(args, opts = {}) { return (await S()).laneGit(args, opts); }

class PublishError extends Error {
  constructor(code, detail = '') { super(code); this.code = code; this.detail = String(detail).slice(0, 300); }
}

/** git's blob id of a text (sha-1 repositories; a sha-256 one is told by the length of HEAD's id). */
export function blobId(buf, algo) {
  return createHash(algo).update(`blob ${buf.length}\u0000`).update(buf).digest('hex');
}

/** `cat-file --batch` output → [{ name, sha, type, body } | { name, missing: true }], in input order. */
export function parseBatch(buf, names) {
  const out = [];
  let at = 0;
  for (const name of names) {
    const nl = buf.indexOf(0x0a, at);
    if (nl < 0) throw new PublishError('git-failed', 'short batch');
    const head = buf.subarray(at, nl).toString('utf8');
    at = nl + 1;
    const m = /^([0-9a-f]{40,64}) (\w+) (\d+)$/.exec(head);
    if (!m) { out.push({ name, missing: true }); continue; }
    const size = Number(m[3]);
    out.push({ name, sha: m[1], type: m[2], body: buf.subarray(at, at + size) });
    at += size + 1;
  }
  return out;
}

/** The committer time of a commit object, as an ISO string. */
function committerTime(body) {
  const m = /^committer .* (\d+) [+-]\d{4}$/m.exec(body.toString('utf8'));
  return m ? new Date(Number(m[1]) * 1000).toISOString() : null;
}

function porcelainRefusal(out) {
  const t = String(out || '');
  if (/\[rejected\]\s*\(stale info\)/.test(t)) return 'stale';
  if (/\[remote rejected\]/.test(t)) return 'remote-rejected';
  if (/\[rejected\]/.test(t)) return 'rejected';
  return null;
}
function isAuthError(text) {
  return /\b(401|403)\b|authentication failed|could not read (username|password)|terminal prompts disabled|permission to .* denied|access denied|invalid username or (password|token)/i.test(String(text || ''));
}
function isNetworkError(text) {
  return /could not resolve host|failed to connect|connection (timed out|refused|reset)|network is unreachable|operation timed out|unable to access|early eof|the remote end hung up/i.test(String(text || ''));
}

// ── the publish ───────────────────────────────────────────────────────────

let _gate = Promise.resolve();

/**
 * Build the cloud index of `domains` and publish it to `curator-cloud`.
 * Throws a PublishError (code in REASONS) on failure. Used by
 * publishIfBehind(). `step(id, {n, of})` hears how far it is; `signal` stops it.
 *
 * @returns {Promise<{ ok: true, pushed: boolean, why?: string, commit: string|null,
 *   asOf: string|null, source: string, files: number, newBlobs: number,
 *   newBytes: number, reused: string[], leftOut: object[], problems: object[],
 *   gitCalls: number, ms: number }>}
 */
export function publishCloudIndex({ domains, address = null, step = () => {}, signal = null }) {
  const go = () => publishNow({ domains, address, step, signal });
  const run = _gate.then(go, go);
  _gate = run.then(() => {}, () => {});
  return run;
}

async function publishNow(o) {
  try { return await publishOnce(o); } catch (err) {
    // Another computer published between the look at GitHub and the push: look again, once, and build on what it sent.
    if (err instanceof PublishError && err.code === 'stale') {
      try { return await publishOnce(o); } catch (e) { throw e instanceof PublishError && e.code === 'stale' ? new PublishError('push-refused', 'stale') : e; }
    }
    throw err;
  }
}

async function publishOnce({ domains, address, step, signal }) {
  const t0 = Date.now();
  let gitCalls = 0;
  const git = (args, opts) => { gitCalls++; return g(args, opts); };
  const goOn = () => { if (signal && signal.aborted) throw new PublishError('stopped'); };
  const wanted = [...new Set((domains || []).filter((d) => typeof d === 'string' && DOMAIN_RE.test(d)))].sort();
  const { paths, CLOUD_INDEX_FORMAT } = await import('./cloud-index-read.js');
  // It is built from the folder, not from a commit: never while saves stand half made there. Asked again before the push.
  // A start that is half made waits alone (v4.26.0), as in Backup: the new brain, or the one project in a brain he had. The rest
  // of that brain and all others go. The first backup after Finish or Undo sends what waited.
  let half = null;
  const whole = async () => {
    if (await (await import('./cloud-backup.js')).halfMade()) throw new PublishError('brains-unreadable', 'saves stand half made');
    let now;
    try { now = unfinishedStartPaths().filter((p) => wanted.includes(p.split('/')[0])); } catch { throw new PublishError('brains-unreadable', 'the notes of the starts cannot be read'); }
    if (half && now.some((p) => !half.includes(p))) throw new PublishError('brains-unreadable', 'a start began while the copy was made');
    half = half || now;
  };
  await whole();
  const ticked = wanted.filter((d) => !half.includes(d));
  const hidden = half.filter((p) => p.includes('/')).map((p) => p.replace('/state/', '/'));
  step('phone', { n: 0, of: ticked.length });

  // 1. What GitHub holds now, whichever computer sent it. Its unchanged domains are reused, so a second
  // computer's first copy is not built from nothing.
  // While something is recorded GitHub's `main` comes with it, in the same call: what is told to the server is proven from that
  // commit. Which of the two GitHub does not have, git says one at a time.
  const recorded = await recordingSettings();
  let want = recorded ? [CLOUD_REF, 'refs/heads/main'] : [CLOUD_REF];
  while (want.length) {
    gitCalls++;
    try {
      await (await S()).laneFetch(want.map((ref) => `+${ref}:${ref === CLOUD_REF ? PUBLISHED_REF : PROOF_REF}`), { timeout: 120000 });
      break;
    } catch (err) {
      const said = String(err && err.message);
      const missing = /couldn't find remote ref ?(\S*)/i.exec(said);
      if (!missing) throw classifyFetch(said);
      const gone = want.find((ref) => missing[1] === ref) || want[0];
      want = want.filter((ref) => ref !== gone);
    }
  }
  const there = want.includes(CLOUD_REF);
  goOn();

  // 2. One batch read: the backup's commit, the copy's commit and its files we need as text.
  const names = ['HEAD', PUBLISHED_REF, `${PUBLISHED_REF}:${paths.manifest()}`, ...ticked.map((d) => `${PUBLISHED_REF}:${paths.slugs(d)}`)];
  let batch;
  try {
    batch = parseBatch((await git(['cat-file', '--batch'], { raw: true, input: names.join('\n') + '\n' })).stdout, names);
  } catch (err) {
    throw err instanceof PublishError ? err : new PublishError('git-failed', err && err.message);
  }
  const head = batch[0];
  if (head.missing || head.type !== 'commit') throw new PublishError('git-failed', 'no HEAD');
  const asOf = committerTime(head.body);
  const base = batch[1].missing ? null : batch[1].sha;
  const text = there && base ? batch[1].body.toString('utf8') : '';
  // Without this line an older version made the copy, with teammates' words, folder paths and names of brains without a tick:
  // it is made again although nothing else changed, and the branch begins anew, so its older commits go too (v4.25.0).
  const isOwnWordsOnly = /^Curator-Cloud-Holds: own$/m.test(text);
  if (there) {
    const m = manifestFacts(batch[2]);
    const nothing = async (why) => {
      await remember({ asOf: m.asOf, commit: base, computer: m.computer, domains: m.domains, source: m.source, own: isOwnWordsOnly });
      step('phone', { n: ticked.length, of: ticked.length });
      return { ok: true, pushed: false, why, asOf: m.asOf, source: m.source, commit: base, files: 0, newBlobs: 0, newBytes: 0, reused: ticked, leftOut: [], problems: [], gitCalls, ms: Date.now() - t0 };
    };
    // The copy of this very backup, with these domains: nothing to build or send.
    if (isOwnWordsOnly && m.asOf && m.format === CLOUD_INDEX_FORMAT && m.source === head.sha && m.domains.join('\n') === ticked.join('\n') && (m.hasCloud || !want.includes('refs/heads/main'))) return nothing('unchanged');
    // Made from a later backup that this computer does not hold yet: it stays. (A later clock alone is no
    // later backup: when ours includes theirs, ours is sent.)
    if (m.asOf && asOf && Date.parse(m.asOf) > Date.parse(asOf)) {
      const inOurs = m.source && (await git(['merge-base', '--is-ancestor', m.source, 'HEAD'], { okCodes: [1, 128] })).code === 0;
      if (!inOurs) return { ...await nothing('newer-elsewhere'), otherBrains: m.domains.join('\n') !== ticked.join('\n') };
    }
  // AUDIT421 I3: the branch is CREATED only while the server answers.
  } else if (!(await serverAnswers(address))) throw new PublishError('server-gone');

  // The chain the next commit continues, from the copy's trailers.
  const chain = Number((/^Curator-Cloud-Chain: (\d+)$/m.exec(text) || [])[1] || 0);
  const rootedAt = (/^Curator-Cloud-Rooted: (\S+)$/m.exec(text) || [])[1] || '';
  const span = Date.parse(asOf || '') - Date.parse(rootedAt);
  const continues = isOwnWordsOnly && chain >= 1 && chain < _rerootAfter && span >= 0 && span < REROOT_AFTER_MS;

  // 3. The copy's tree, by blob id (an unchanged domain is reused without reading it).
  let tree = null;
  if (base) {
    try { tree = String((await git(['ls-tree', '-r', '-z', '--full-tree', PUBLISHED_REF])).stdout); } catch (err) { throw new PublishError('git-failed', err && err.message); }
  }

  const cloud = want.includes('refs/heads/main') ? await cloudFacts(git, recorded, there ? batch[2] : null, half) : null;

  // The computer's name, as its own computer file says (no git).
  let computer = null;
  try {
    const { installId } = await import('./working-state.js');
    const { readOwnComputerFile } = await import('./computers.js');
    const own = await readOwnComputerFile(getDomainsDir(), installId());
    computer = own && own.data && typeof own.data.name === 'string' ? own.data.name : null;
  } catch { computer = null; }

  // 4. Build, in a thread of its own (cloud-index-worker.js): the app goes on answering.
  goOn();
  const when = Math.floor(Date.parse(asOf || '') / 1000) || 0;
  const nextChain = continues ? chain + 1 : 1;
  const msg = `Phone & web index\n\nCurator-Cloud-Format: ${CLOUD_INDEX_FORMAT}\nCurator-Cloud-Source: ${head.sha}\n`
    + `Curator-Cloud-Holds: own\nCurator-Cloud-Chain: ${nextChain}\nCurator-Cloud-Rooted: ${continues ? rootedAt : (asOf || new Date(0).toISOString())}\n`;
  const who = `The Curator <thecurator@local> ${when} +0000`;
  const built = await buildInWorker({
    root: getDomainsDir(), tree, algo: head.sha.length === 64 ? 'sha256' : 'sha1',
    texts: base ? batch.slice(2).filter((x) => !x.missing).map((x) => [x.name.slice(PUBLISHED_REF.length + 1), x.body.toString('utf8')]) : [],
    head: `feature done\nreset ${BUILT_REF}\ncommit ${BUILT_REF}\nmark :1\nauthor ${who}\ncommitter ${who}\ndata ${Buffer.byteLength(msg)}\n${msg}${continues ? `from ${base}\ndeleteall\n` : ''}`,   // else the files of a brain that went stay beside the new list
    tail: '\nget-mark :1\ndone\n',
    build: {
      domains: ticked, asOf, source: { commit: head.sha, computer },
      // The zone a pairing code sends from this computer (Setup's timeZoneHere()):
      // its "as of backup" words go in the manifest, so the Worker needs no Intl.
      timeZones: [(() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } })()].filter(Boolean),
      ...(cloud ? { cloud } : {}), ...(hidden.length ? { hidden } : {}),
    },
  }, { signal, onDomain: (n, of) => step('phone', { n, of }) });

  // 5. One pack with only what GitHub lacks, then a push with a lease on what GitHub held at step 1.
  goOn();
  step('phone-send');
  let commit;
  try {
    const r = await git(['fast-import', '--quiet', '--force'], { input: built.stream, timeout: 120000 });
    commit = (/([0-9a-f]{40,64})/.exec(String(r.stdout)) || [])[1];
  } catch (err) { throw new PublishError('git-failed', err && err.message); }
  if (!commit) throw new PublishError('git-failed', 'no commit');
  goOn();
  await whole();
  let r;
  try { r = await git(['push', '--porcelain', '--no-verify', `--force-with-lease=${CLOUD_REF}:${there ? base : ''}`, 'origin', `${commit}:${CLOUD_REF}`], { okCodes: [1, 128], timeout: 120000 }); } catch (err) { throw classifyPush(String(err && err.message)); }
  if (r.code !== 0) {
    const refusal = porcelainRefusal(r.stdout);
    throw refusal === 'stale' ? new PublishError('stale') : classifyPush(`${r.stdout}\n${r.stderr}`, refusal);
  }
  try { await git(['update-ref', PUBLISHED_REF, commit]); } catch { /* the next publish reads it from GitHub */ }
  await remember({ asOf, commit, computer, domains: ticked, source: head.sha, own: true });
  const { stream: _sent, ...facts } = built;
  return { ok: true, ...facts, pushed: true, asOf, source: head.sha, commit, chain: nextChain, gitCalls, ms: Date.now() - t0 };
}

/**
 * The settings while something is recorded, else null: then not one git child more, and the list is what it was. An app that
 * was switched off again still has saves waiting, so the ledgers decide too.
 */
async function recordingSettings() {
  const { readCloudSettings, unreadableSettings } = await import('./cloud-config.js');
  const settings = readCloudSettings();
  if (!settings || !settings.on) return null;
  if (!Object.values(settings.recording || {}).includes(true) && !existsSync((await import('./paths.js')).cloudSavesDir(getDomainsDir()))) return null;
  // The rule of cloud-fold.js, by the same function: a door is open only when everything was read.
  const damaged = unreadableSettings();
  if (damaged) throw new PublishError('settings-unreadable', damaged);
  return settings;
}

/**
 * Up to which number each server has let go, as it said itself to Back up now (cloud-backup.js). In memory: it only rises
 * (another server has another name), so an older one is only lower.
 */
const settledOf = new Map();
export function noteSettled(server, n) { if (Number.isSafeInteger(n) && n > (settledOf.get(server) || 0)) settledOf.set(server, n); }

/**
 * The part `cloud` of the list (cloud-manifest.js), or null when GitHub has no `main`: the list goes without it, and the
 * server keeps what it knows. A `main` that is there and cannot be read fails the publish, and so it is said.
 * `item`: the list as step 1 fetched it, null when GitHub has none. The copy this computer remembers is still under
 * PUBLISHED_REF then, and must not be asked: the server never heard of it if the branch was taken away.
 */
async function cloudFacts(git, settings, item, half = []) {
  const { readRecords, stillStands, cloudPart } = await import('./cloud-manifest.js');
  let records, last = null;
  try { last = item && !item.missing ? JSON.parse(item.body.toString('utf8')).cloud : null; } catch { last = null; }
  try {
    records = await readRecords(git, PROOF_REF);
    if (records) last = await stillStands(git, last, records.commit);
  } catch (err) { throw new PublishError('git-failed', err && err.message); }
  if (!records) return null;
  let handoffs;
  try { handoffs = await (await import('./cloud-home-gate.js')).handoffProjects({ server: settings.worker, ticked: settings.domains }); } catch (err) { throw new PublishError('brains-unreadable', err && err.message); }
  const waits = (where) => half.some((p) => where === p.replace('/state/', '/') || where.startsWith(`${p}/`));   // a half-made start was never in it
  // A shorter list would tell the server that he took these off.
  const unread = handoffs.unread.filter((u) => !waits(u.where));
  if (unread.length) throw new PublishError('brains-unreadable', unread.map((u) => u.where).join(', '));
  return cloudPart({ records, server: settings.worker, settings, last, handoffs: handoffs.filter((x) => !waits(`${x.domain}/${x.project}`)), now: Date.now(), settled: settledOf.get(settings.worker) });
}

/** What a copy on GitHub says of itself. A manifest that cannot be read says nothing. */
function manifestFacts(item) {
  let m = null;
  try { m = item.missing ? null : JSON.parse(item.body.toString('utf8')); } catch { m = null; }
  const src = m && m.source && typeof m.source === 'object' ? m.source : {};
  const domains = m && m.list_domains && Array.isArray(m.list_domains.domains) ? m.list_domains.domains.filter((d) => typeof d === 'string').sort() : [];
  return { format: m ? m.format : null, asOf: m && Number.isFinite(Date.parse(m.asOf)) ? m.asOf : null, domains,
    source: /^[0-9a-f]{40,64}$/.test(String(src.commit)) ? src.commit : null, computer: typeof src.computer === 'string' ? src.computer : null, hasCloud: !!(m?.cloud && typeof m.cloud === 'object' && !Array.isArray(m.cloud)) };
}

/** cloud-index-worker.js, one run. A stop ends the thread at once. */
function buildInWorker(input, { signal, onDomain }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./cloud-index-worker.js', import.meta.url), { workerData: { job: 'cloud-index', ...input } });
    const end = (fn, v) => { if (signal) signal.removeEventListener('abort', stop); worker.terminate().catch(() => {}); fn(v); };
    const stop = () => end(reject, new PublishError('stopped'));
    if (signal) signal.addEventListener('abort', stop, { once: true });
    worker.on('message', (m) => {
      if (m && m.domain) { onDomain(m.domain.n, m.domain.of); return; }
      if (m && m.ok) { const { ok: _ok, stream, ...rest } = m; end(resolve, { ...rest, stream: Buffer.from(stream.buffer, stream.byteOffset, stream.byteLength) }); return; }
      end(reject, new PublishError(m && m.code === 'bad-name' ? 'bad-name' : 'build-failed', m && m.error));
    });
    worker.on('error', (err) => end(reject, new PublishError('build-failed', err && err.message)));
    worker.on('exit', () => end(reject, new PublishError('build-failed', 'the build ended early')));   // after an answer: nothing
  });
}

/**
 * Is the copy on GitHub, as far as this computer knows, of another backup or of other domains than now? True also
 * when none was sent or seen from here, and after a send that failed or was cut off (its commit was never recorded).
 */
async function behind(record) {
  let pub = null;
  try { pub = (await import('./cloud-config.js')).readPublished(); } catch { pub = null; }
  if (!pub || !pub.own || !pub.source || !pub.domains || pub.domains.join('\n') !== [...new Set(record.domains)].sort().join('\n')) return true;
  const { stdout } = await g(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1] });
  return stdout.trim() !== pub.source;
}

/**
 * Publish when the copy is behind (see behind()). Never by a timer.
 * → null (not set up, or nothing behind) | { ok: true, pushed, why?, asOf, files } | { ok: false, code, line }. Never throws.
 */
export async function publishIfBehind({ step, signal } = {}) {
  const record = await cloudPublishRecord();
  if (!record) return null;
  try {
    if (!(await behind(record))) return null;
    const r = await publishCloudIndex({ domains: record.domains, address: record.address, step, signal });
    return { ok: true, pushed: r.pushed, ...(r.why ? { why: r.why } : {}), ...(r.otherBrains ? { otherBrains: true } : {}), asOf: r.asOf, files: r.files };
  } catch (err) {
    const code = err instanceof PublishError && REASONS[err.code] ? err.code : 'build-failed';
    return { ok: false, code, line: `${NOT_UPDATED}: ${REASONS[code]}` };
  }
}

/**
 * The one call Backup makes: after a push that sent something, and after a press that had nothing to send. The copy
 * is made in a job of its own beside the backup (sync-job.js startPhoneJob), which has its answer by then.
 * → was one started? With Claude & ChatGPT off it starts no git child and writes nothing.
 */
export async function startAfterBackup() {
  const record = await cloudPublishRecord();
  if (!record || !(await behind(record))) return false;
  startPhoneJob(publishIfBehind);
  return true;
}

/** What a half-made start keeps off the phone, in words; null when nothing does. Only what is there. */
function startsWaitLine(domains) {
  let half;
  try { half = [...unfinishedStarts()]; } catch { return null; }   // Backup itself says it
  const say = (end, why) => {
    const names = half.filter(([p, e]) => e === end && domains.includes(p.split('/')[0]) && existsSync(path.join(getDomainsDir(), p))).map(([p]) => p.split('/').pop());
    return names.length ? `Not on your phone yet: ${names.join(', ')}. ${why}` : '';
  };
  return [say('start', 'The start stopped halfway. Finish or undo it on this computer.'), say('undo', 'Undo stopped before it was through. Press Undo again.')].filter(Boolean).join(' ') || null;
}

/**
 * What this computer can say about the phone's copy: null when Claude & ChatGPT is off, else { asOf, state, domains, line }.
 *   'same'            it was made from the newest backup this computer knows of on GitHub, with today's domains
 *   'older'           this computer looked at it and could not renew it
 *   'sent-from-here'  neither is proven: another computer may have renewed it since
 *   'none'            this computer has not sent or seen one
 * The source is the copy's own manifest, read at every publish: it says whose backup it holds, whoever sent it. A note
 * in each backup commit could only say what a computer meant to send. Never throws.
 */
export async function phoneCopyState() {
  const record = await cloudPublishRecord();
  if (!record) return null;
  try {
    const cc = await import('./cloud-config.js'), pub = cc.readPublished(), w = await (await import('./cloud-home.js')).lastWaiting();
    const { phone } = getSyncJob();
    const failed = phone && phone.state === 'failed' ? phone : null;
    const rest = { domains: record.domains.length, line: [failed && failed.line, startsWaitLine(record.domains)].filter(Boolean).join(' ') || null, ...(w > 0 ? { waiting: w } : {}) };
    if (!pub) return { asOf: null, state: 'none', ...rest };
    if (failed) return { asOf: pub.asOf, state: ['offline', 'token-refused'].includes(failed.code) ? 'sent-from-here' : 'older', ...rest };
    const main = (await g(['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main'], { okCodes: [1] })).stdout.trim();
    const same = !!main && main === pub.source && !(await behind(record));
    return { asOf: pub.asOf, state: same ? 'same' : 'sent-from-here', ...rest };
  } catch { return null; }
}

// ── the settings, in the same press (v4.22.0, the owner's test T9) ─────────
//
// The index is sent by the backup of ANY computer, but only of one that knows
// the server. That it learns from `.curator/cloud/<install-id>.json`, which
// waited here for this computer's next backup: a second computer backed up
// meanwhile and the phone's copy stayed a day old, with no word to anyone.
// So the press that changes the settings (set-up, domains, update, remove)
// sends that ONE file: a commit on GitHub's own `main` that adds this file and
// nothing else, pushed without force. Nothing else of this computer leaves,
// no page and no change that waits for a backup, and Backup's rules for what
// it may send are not touched. When this computer stands exactly at GitHub's
// `main`, its own `main` takes the commit too; else the next backup meets the
// same file with the same bytes. The commit carries the time of the one before
// it as its commit time: "as of backup" is read from there, and no page was
// backed up by it.

const MAIN_REF = 'refs/heads/main';
const MAIN_SEEN_REF = 'refs/curator-cloud/main';
const SETTINGS_REF = 'refs/curator-cloud/settings';
const NOT_SENT = 'Your other computers do not know about this change yet';

/**
 * Send this computer's Claude & ChatGPT settings file to GitHub's `main`, alone.
 * → { ok: true, pushed } | { ok: false, code, line }. Never throws.
 */
export async function sendCloudSettings() {
  try {
    const { installId } = await import('./working-state.js');
    const { cloudSettingsDir } = await import('./paths.js');
    const name = `${installId()}.json`;
    const file = `.curator/cloud/${name}`;
    let bytes;
    try { bytes = await readFile(path.join(cloudSettingsDir(getDomainsDir()), name)); } catch { return { ok: true, pushed: false }; }
    // No computer line (sync.js commitMessage): this is no backup, and the next one of this computer would read
    // a commit under its own name on GitHub as a second computer with its id.
    const msg = 'Claude & ChatGPT settings';
    for (let round = 0; round < 3; round++) {
      try { await (await S()).laneFetch([`+${MAIN_REF}:${MAIN_SEEN_REF}`]); } catch (err) { throw classifyPush(String(err && err.message)); }
      const [base, there, head] = parseBatch((await g(['cat-file', '--batch'], { raw: true, input: `${MAIN_SEEN_REF}\n${MAIN_SEEN_REF}:${file}\nHEAD\n` })).stdout, ['base', 'there', 'head']);
      if (base.missing) throw new PublishError('git-failed', 'no main');
      let behind = head.missing || head.sha !== base.sha;
      if (!there.missing && there.body.equals(bytes)) return { ok: true, pushed: false, behind };
      const who = (at) => `The Curator <thecurator@local> ${Math.floor(at / 1000)} +0000`;
      const now = Date.now();
      const r = await g(['fast-import', '--quiet', '--force'], { input: Buffer.concat([
        Buffer.from(`feature done\ncommit ${SETTINGS_REF}\nmark :1\nauthor ${who(now)}\ncommitter ${who(Date.parse(committerTime(base.body)) || now)}\ndata ${Buffer.byteLength(msg)}\n${msg}\nfrom ${base.sha}\nM 100644 inline ${file}\ndata ${bytes.length}\n`),
        bytes, Buffer.from('\nget-mark :1\ndone\n')]) });
      const commit = (/([0-9a-f]{40,64})/.exec(String(r.stdout)) || [])[1];
      if (!commit) throw new PublishError('git-failed', 'no commit');
      const sent = await g(['push', '--porcelain', '--no-verify', 'origin', `${commit}:${MAIN_REF}`], { okCodes: [1, 128], timeout: 120000 });
      if (sent.code === 0) {
        if (!behind) {
          try {
            await g(['update-index', '--add', '--cacheinfo', `100644,${blobId(bytes, base.sha.length === 64 ? 'sha256' : 'sha1')},${file}`]);
            await g(['update-ref', MAIN_REF, commit, base.sha]);
          } catch { behind = true; }
        }
        return { ok: true, pushed: true, behind };
      }
      // Another computer sent something between the look and the push: look again.
      if (porcelainRefusal(sent.stdout) !== 'rejected') throw classifyPush(`${sent.stdout}\n${sent.stderr}`, porcelainRefusal(sent.stdout));
    }
    throw new PublishError('push-refused');
  } catch (err) {
    const code = err instanceof PublishError && REASONS[err.code] ? err.code : 'git-failed';
    return { ok: false, code, line: `${NOT_SENT}: ${code === 'offline' ? 'GitHub could not be reached.' : code === 'push-refused' ? 'GitHub refused it.' : REASONS[code]} Press Back up now to send it.` };
  } finally {
    for (const ref of [MAIN_SEEN_REF, SETTINGS_REF]) await g(['update-ref', '-d', ref], { okCodes: [1] }).catch(() => {});
  }
}

/**
 * After a press that changed Claude & ChatGPT: the settings first (so every other computer's next backup sends the index
 * too), then the index when it is behind. → null (nothing to send) | { ok: true, … } | { ok: false, code, line }. Never throws.
 */
export async function sendAfterPress({ opened = false } = {}) {
  const settings = await sendCloudSettings();
  const index = await publishIfBehind();
  if (!settings.ok) return settings;
  if (opened && settings.behind && (!index || (index.ok && !index.pushed))) return { ok: false, code: 'behind', line: 'Press Back up now to open it.' };
  // The copy of a later backup stays (publishOnce). With other brains than those ticked now, one he unticked is still open there.
  return index?.otherBrains ? { ok: false, code: 'behind', line: `${NOT_UPDATED}. Press Back up now to send it.` } : index;
}

/** What the index on GitHub is as of (cloud-config.js recordPublished: Home's "as of backup"). Never throws. */
async function remember(rec) {
  try { (await import('./cloud-config.js')).recordPublished(rec); } catch { /* Home says less; the index is published */ }
}

function classifyFetch(text) {
  return isAuthError(text) ? new PublishError('token-refused') : new PublishError('offline');
}
function classifyPush(text, refusal = null) {
  if (isAuthError(text)) return new PublishError('token-refused');
  if (refusal) return new PublishError('push-refused', refusal);
  if (isNetworkError(text)) return new PublishError('offline');
  return new PublishError('push-refused', 'push failed');
}
