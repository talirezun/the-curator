/**
 * Phone & web, work package 2 (v4.21.0): PUBLISH THE CLOUD INDEX AFTER BACKUP.
 *
 * WHEN. Only right after a Backup push that sent something (sync.js pushCore,
 * one marked call), and only when Phone & web is set up on THIS computer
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
 * limiter, sanitized errors). A normal publish is five git children:
 *   1. `cat-file --batch`   HEAD (the backup's commit and time), the last
 *                           published commit, its manifest.json and each
 *                           ticked domain's slugs.json (stable page IDs);
 *   2. `ls-tree -r -z`      the last published tree (path → blob id), so an
 *                           unchanged domain is reused by blob id, never read;
 *   3. `fast-import`        writes only the files whose blob is new, in one pack,
 *                           and the commit (refs/curator-cloud/built);
 *   4. `push --force-with-lease=refs/heads/curator-cloud:<last published>`
 *                           sends only what GitHub lacks;
 *   5. `update-ref refs/curator-cloud/published`.
 * The first publish skips 2. When the lease fails (another computer published
 * since), the branch is fetched once (laneFetch, into refs/curator-cloud/remote):
 * if its backup is newer than ours nothing is sent; else ours is sent with the
 * lease on what was fetched.
 *
 * NEVER FAILS A BACKUP. Every error becomes one quiet line in Backup's result:
 * "Phone & web index not updated: <reason>". The reasons are fixed sentences
 * (no path, no URL, no token). The publish waits for its turn behind any other
 * publish in this process (one at a time).
 *
 * Never writes to stdout (sync.js is reachable from mcp/).
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getDomainsDir } from './config.js';

export const CLOUD_BRANCH = 'curator-cloud';
export const CLOUD_REF = `refs/heads/${CLOUD_BRANCH}`;
export const PUBLISHED_REF = 'refs/curator-cloud/published';
export const BUILT_REF = 'refs/curator-cloud/built';
export const FETCHED_REF = 'refs/curator-cloud/remote';
export const NOT_UPDATED = 'Claude & ChatGPT index not updated';
/** The chain on curator-cloud is cut (one parentless commit) after this many publishes or this long. */
export const REROOT_AFTER_PUBLISHES = 30;
export const REROOT_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
let _rerootAfter = REROOT_AFTER_PUBLISHES;
/** TEST-ONLY: cut the chain after `n` publishes (null restores). */
export function __setRerootAfterForTest(n) { _rerootAfter = Number.isInteger(n) && n >= 1 ? n : REROOT_AFTER_PUBLISHES; }

const DOMAIN_RE = /^[a-z0-9][a-z0-9_-]*$/i;
// A path fast-import takes as it is (no quoting): no control character, no quote, no backslash.
const PLAIN_PATH_RE = /^[^\u0000-\u001f"\\][^\u0000-\u001f\\]*$/;

/** The reasons a person reads, by code. */
export const REASONS = Object.freeze({
  'token-refused': 'GitHub did not accept the token Backup uses.',
  offline: 'GitHub could not be reached. It is tried again at the next backup.',
  'push-refused': 'GitHub refused the index branch.',
  'build-failed': 'the index could not be built on this computer.',
  'git-failed': 'git could not write the index on this computer.',
  'bad-name': 'a file name in the index could not be written.',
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
function blobId(buf, algo) {
  return createHash(algo).update(`blob ${buf.length}\u0000`).update(buf).digest('hex');
}

/** `cat-file --batch` output → [{ name, sha, type, body } | { name, missing: true }], in input order. */
function parseBatch(buf, names) {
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
 * publishAfterBackup() and by work package 4 (the first publish at set-up).
 *
 * @returns {Promise<{ ok: true, pushed: boolean, why?: string, commit: string|null,
 *   asOf: string|null, source: string, files: number, newBlobs: number,
 *   newBytes: number, reused: string[], leftOut: object[], problems: object[],
 *   gitCalls: number, ms: number }>}
 */
export function publishCloudIndex({ domains, address = null }) {
  const run = _gate.then(() => publishNow({ domains, address }), () => publishNow({ domains, address }));
  _gate = run.then(() => {}, () => {});
  return run;
}

async function publishNow({ domains, address }) {
  const t0 = Date.now();
  let gitCalls = 0;
  const git = (args, opts) => { gitCalls++; return g(args, opts); };
  const ticked = [...new Set((domains || []).filter((d) => typeof d === 'string' && DOMAIN_RE.test(d)))].sort();
  const { paths } = await import('./cloud-index-read.js');

  // 1. One batch read: the backup's commit, the last published commit and its files we need as text.
  const names = ['HEAD', PUBLISHED_REF, `${PUBLISHED_REF}:${paths.manifest()}`, ...ticked.map((d) => `${PUBLISHED_REF}:${paths.slugs(d)}`)];
  let batch;
  try {
    const r = await git(['cat-file', '--batch'], { raw: true, input: names.join('\n') + '\n' });
    batch = parseBatch(r.stdout, names);
  } catch (err) {
    throw err instanceof PublishError ? err : new PublishError('git-failed', err && err.message);
  }
  const head = batch[0];
  if (head.missing || head.type !== 'commit') throw new PublishError('git-failed', 'no HEAD');
  const algo = head.sha.length === 64 ? 'sha256' : 'sha1';
  const asOf = committerTime(head.body);
  const published = batch[1].missing ? null : batch[1].sha;
  // AUDIT421 I3: a first publish from this computer may CREATE the branch: only while the server answers.
  if (!published && !(await serverAnswers(address))) throw new PublishError('server-gone');
  // The chain the next commit continues, from the last published commit's trailers.
  let chain = 0, rooted = null;
  if (published && batch[1].type === 'commit') {
    const text = batch[1].body.toString('utf8');
    const c = /^Curator-Cloud-Chain: (\d+)$/m.exec(text);
    const r = /^Curator-Cloud-Rooted: (\S+)$/m.exec(text);
    chain = c ? Number(c[1]) : 0;
    rooted = r && Number.isFinite(Date.parse(r[1])) ? r[1] : null;
  }

  // 2. The last published tree, by blob id (an unchanged domain is reused without reading it).
  const prevFiles = new Map();
  const prevSha = new Map();
  if (published) {
    try {
      const r = await git(['ls-tree', '-r', '-z', '--full-tree', PUBLISHED_REF]);
      for (const rec of String(r.stdout).split('\u0000')) {
        const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/s.exec(rec);
        if (m) { prevFiles.set(m[2], { blob: m[1] }); prevSha.set(m[2], m[1]); }
      }
    } catch (err) { throw new PublishError('git-failed', err && err.message); }
    for (const item of batch.slice(2)) {
      if (item.missing) continue;
      const p = item.name.slice(PUBLISHED_REF.length + 1);
      prevFiles.set(p, item.body.toString('utf8'));
    }
  }

  // The computer's name, as its own computer file says (no git).
  let computer = null;
  try {
    const { installId } = await import('./working-state.js');
    const { readOwnComputerFile } = await import('./computers.js');
    const own = await readOwnComputerFile(getDomainsDir(), installId());
    computer = own && own.data && typeof own.data.name === 'string' ? own.data.name : null;
  } catch { computer = null; }

  // 3. Build (the graph is released after each domain, inside the builder).
  let built;
  try {
    const { buildCloudIndex } = await import('./cloud-index.js');
    built = await buildCloudIndex({
      domains: ticked, asOf, source: { commit: head.sha, computer },
      // The zone a pairing code sends from this computer (Setup's timeZoneHere()):
      // its "as of backup" words go in the manifest, so the Worker needs no Intl.
      timeZones: [(() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } })()].filter(Boolean),
      previous: published ? { files: prevFiles } : null,
    });
  } catch (err) { throw new PublishError('build-failed', err && err.message); }

  // 4. The tree: blob ids for what exists, data for what is new.
  const known = new Set(prevSha.values());
  const parts = [];
  let newBlobs = 0, newBytes = 0, sameTree = !!published && built.files.size === prevSha.size;
  for (const [p, v] of built.files) {
    if (!PLAIN_PATH_RE.test(p)) throw new PublishError('bad-name');
    let sha;
    if (typeof v === 'string') {
      const buf = Buffer.from(v, 'utf8');
      sha = blobId(buf, algo);
      if (!known.has(sha)) {
        known.add(sha);
        newBlobs++; newBytes += buf.length;
        parts.push(Buffer.from(`M 100644 inline ${p}\ndata ${buf.length}\n`), buf, Buffer.from('\n'));
        sameTree = false;
        continue;
      }
    } else if (v && typeof v.blob === 'string') sha = v.blob;
    else throw new PublishError('build-failed', 'no content for a file');
    if (prevSha.get(p) !== sha) sameTree = false;
    parts.push(Buffer.from(`M 100644 ${sha} ${p}\n`));
  }
  const summary = {
    ok: true, asOf: built.manifest.asOf, source: head.sha, files: built.files.size, newBlobs, newBytes,
    reused: built.reused, leftOut: built.leftOut, problems: built.problems,
  };
  if (sameTree) {
    // The index on GitHub already holds exactly these domains: say so in the record (publishIfBehind).
    await remember({ asOf: built.manifest.asOf || asOf, commit: published, computer, domains: ticked });
    return { ...summary, pushed: false, why: 'unchanged', commit: published, gitCalls, ms: Date.now() - t0 };
  }

  const when = Math.floor(Date.parse(asOf || '') / 1000) || 0;
  const continues = !!published && chain >= 1 && chain < _rerootAfter && !!rooted
    && Date.parse(asOf || '') - Date.parse(rooted) < REROOT_AFTER_MS && Date.parse(asOf || '') >= Date.parse(rooted);
  const nextChain = continues ? chain + 1 : 1;
  const nextRooted = continues ? rooted : (asOf || new Date(0).toISOString());
  const msg = `Phone & web index\n\nCurator-Cloud-Format: ${built.manifest.format}\nCurator-Cloud-Source: ${head.sha}\n`
    + `Curator-Cloud-Chain: ${nextChain}\nCurator-Cloud-Rooted: ${nextRooted}\n`;
  const who = `The Curator <thecurator@local> ${when} +0000`;
  const stream = Buffer.concat([
    Buffer.from(`feature done\nreset ${BUILT_REF}\ncommit ${BUILT_REF}\nmark :1\nauthor ${who}\ncommitter ${who}\ndata ${Buffer.byteLength(msg)}\n${msg}${continues ? `from ${published}\n` : ''}`),
    ...parts,
    Buffer.from(`\nget-mark :1\ndone\n`),
  ]);
  let commit;
  try {
    const r = await git(['fast-import', '--quiet', '--force'], { input: stream, timeout: 120000 });
    commit = (/([0-9a-f]{40,64})/.exec(String(r.stdout)) || [])[1];
  } catch (err) { throw new PublishError('git-failed', err && err.message); }
  if (!commit) throw new PublishError('git-failed', 'no commit');

  // 5. Push with a lease on what this computer last published.
  const push = (expected) => git(['push', '--porcelain', '--no-verify', `--force-with-lease=${CLOUD_REF}:${expected || ''}`, 'origin', `${commit}:${CLOUD_REF}`], { okCodes: [1, 128], timeout: 120000 });
  let r;
  try { r = await push(published); } catch (err) { throw classifyPush(String(err && err.message)); }
  if (r.code !== 0 && porcelainRefusal(r.stdout) === 'stale') {
    // Another computer published since. Fetch its commit; a newer backup wins.
    let theirs = null;
    try {
      gitCalls++;
      try { await (await S()).laneFetch([`+${CLOUD_REF}:${FETCHED_REF}`]); } catch (err) {
        // The branch is gone (removed on GitHub): send ours as the first one.
        if (!/couldn't find remote ref/i.test(String(err && err.message))) throw err;
        await git(['update-ref', '-d', FETCHED_REF], { okCodes: [1] }).catch(() => {});
      }
      const names2 = [FETCHED_REF, `${FETCHED_REF}:${paths.manifest()}`];
      const b = parseBatch((await git(['cat-file', '--batch'], { raw: true, input: names2.join('\n') + '\n' })).stdout, names2);
      if (!b[0].missing) {
        let theirAsOf = null;
        try { theirAsOf = b[1].missing ? null : JSON.parse(b[1].body.toString('utf8')).asOf; } catch { theirAsOf = null; }
        theirs = { sha: b[0].sha, asOf: theirAsOf };
      }
    } catch (err) { throw classifyPush(String(err && err.message)); }
    if (theirs && theirs.asOf && asOf && Date.parse(theirs.asOf) > Date.parse(asOf)) {
      await git(['update-ref', PUBLISHED_REF, theirs.sha]).catch(() => {});
      await remember({ asOf: theirs.asOf, commit: theirs.sha, computer: null });
      await git(['update-ref', '-d', FETCHED_REF], { okCodes: [1] }).catch(() => {});
      return { ...summary, pushed: false, why: 'newer-elsewhere', commit: theirs.sha, gitCalls, ms: Date.now() - t0 };
    }
    // AUDIT421 I3: the branch is gone on GitHub (Remove on another computer, whose record has not
    // reached this one yet): it is made again only while the server answers at its address.
    if (!theirs && !(await serverAnswers(address))) {
      await git(['update-ref', '-d', FETCHED_REF], { okCodes: [1] }).catch(() => {});
      throw new PublishError('server-gone');
    }
    try { r = await push(theirs ? theirs.sha : ''); } catch (err) { throw classifyPush(String(err && err.message)); }
    await git(['update-ref', '-d', FETCHED_REF], { okCodes: [1] }).catch(() => {});
  }
  if (r.code !== 0) throw classifyPush(`${r.stdout}\n${r.stderr}`, porcelainRefusal(r.stdout));
  try { await git(['update-ref', PUBLISHED_REF, commit]); } catch { /* the next publish's lease fails once and recovers */ }
  await remember({ asOf: built.manifest.asOf || asOf, commit, computer, domains: ticked });
  return { ...summary, pushed: true, commit, chain: nextChain, gitCalls, ms: Date.now() - t0 };
}

/**
 * v4.21.0: publish when the index is BEHIND what is ticked here, although Backup had nothing new to
 * send: none was published from this computer yet (just set up), or it holds other domains than the
 * ticked ones (the person changed them), or the last publish failed (offline, for example). Called only by a press (Back up now, the set-up press, Save
 * domains), never by a timer or by automatic Backup. Files only when nothing is behind: no git child.
 * → null (not set up, or nothing behind) | publishAfterBackup()'s answer. Never throws.
 */
export async function publishIfBehind() {
  const record = await cloudPublishRecord();
  if (!record) return null;
  let pub = null;
  try { pub = (await import('./cloud-config.js')).readPublished(); } catch { pub = null; }
  const want = [...new Set(record.domains)].sort();
  if (pub && Array.isArray(pub.domains) && pub.domains.length === want.length && pub.domains.every((d, i) => d === want[i])) return null;
  return publishAfterBackup();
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
    const { commitMessage } = await S();
    const msg = commitMessage('Claude & ChatGPT settings');
    for (let round = 0; round < 3; round++) {
      try { await (await S()).laneFetch([`+${MAIN_REF}:${MAIN_SEEN_REF}`]); } catch (err) { throw classifyPush(String(err && err.message)); }
      const [base, there, head] = parseBatch((await g(['cat-file', '--batch'], { raw: true, input: `${MAIN_SEEN_REF}\n${MAIN_SEEN_REF}:${file}\nHEAD\n` })).stdout, ['base', 'there', 'head']);
      if (base.missing) throw new PublishError('git-failed', 'no main');
      if (!there.missing && there.body.equals(bytes)) return { ok: true, pushed: false };
      const who = (at) => `The Curator <thecurator@local> ${Math.floor(at / 1000)} +0000`;
      const now = Date.now();
      const r = await g(['fast-import', '--quiet', '--force'], { input: Buffer.concat([
        Buffer.from(`feature done\ncommit ${SETTINGS_REF}\nmark :1\nauthor ${who(now)}\ncommitter ${who(Date.parse(committerTime(base.body)) || now)}\ndata ${Buffer.byteLength(msg)}\n${msg}\nfrom ${base.sha}\nM 100644 inline ${file}\ndata ${bytes.length}\n`),
        bytes, Buffer.from('\nget-mark :1\ndone\n')]) });
      const commit = (/([0-9a-f]{40,64})/.exec(String(r.stdout)) || [])[1];
      if (!commit) throw new PublishError('git-failed', 'no commit');
      const sent = await g(['push', '--porcelain', '--no-verify', 'origin', `${commit}:${MAIN_REF}`], { okCodes: [1, 128], timeout: 120000 });
      if (sent.code === 0) {
        if (!head.missing && head.sha === base.sha) {
          try {
            await g(['update-index', '--add', '--cacheinfo', `100644,${blobId(bytes, base.sha.length === 64 ? 'sha256' : 'sha1')},${file}`]);
            await g(['update-ref', MAIN_REF, commit, base.sha]);
          } catch { /* the next backup takes it from GitHub */ }
        }
        return { ok: true, pushed: true };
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
export async function sendAfterPress() {
  const settings = await sendCloudSettings();
  const index = await publishIfBehind();
  return settings.ok ? index : settings;
}

/** What the index on GitHub is as of (cloud-config.js recordPublished: Home's "as of backup"). Never throws. */
async function remember(rec) {
  try { (await import('./cloud-config.js')).recordPublished(rec); } catch { /* Home says less; the index is published */ }
}

function classifyPush(text, refusal = null) {
  if (isAuthError(text)) return new PublishError('token-refused');
  if (refusal) return new PublishError('push-refused', refusal);
  if (isNetworkError(text)) return new PublishError('offline');
  return new PublishError('push-refused', 'push failed');
}

/**
 * The one call Backup makes after a push that sent something. Returns null
 * when Phone & web is not set up here (and then started nothing), else a
 * small result for Backup's answer: `{ ok: true, pushed, asOf, files }` or
 * `{ ok: false, code, line }`. Never throws.
 */
export async function publishAfterBackup() {
  const record = await cloudPublishRecord();
  if (!record) return null;
  try {
    const r = await publishCloudIndex({ domains: record.domains, address: record.address });
    return { ok: true, pushed: r.pushed, asOf: r.asOf, files: r.files };
  } catch (err) {
    const code = err instanceof PublishError && REASONS[err.code] ? err.code : 'build-failed';
    // Remember that GitHub lacks this backup's index, so the next press sends it even when Backup has nothing new.
    try { const cc = await import('./cloud-config.js'); const was = cc.readPublished(); if (was) cc.recordPublished({ ...was, domains: null }); } catch { /* the next backup sends it */ }
    return { ok: false, code, line: `${NOT_UPDATED}: ${REASONS[code]}` };
  }
}
