// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Shared Brain — Push / Pull / Synthesis orchestration
 *
 * The brain layer for Shared Brain. The only module that combines:
 *   - filesystem reads from the contributor's wiki
 *   - the local LLM (via sharedbrain-delta)
 *   - the storage adapter (via sharedbrain-storage-factory)
 *   - persistent connection state (via sharedbrain-config)
 *
 * Phase 2B scope:
 *   - pushDomain()         — push one domain's deltas to the collective storage
 *   - findChangedPages()   — mtime + pending_retry union
 *   - getAllPagePaths()    — list page paths in a domain (for cross-domain
 *                            link filtering)
 *   - loadPriorContent()   — best-effort git lookup (returns null if .knowledge-git
 *                            isn't present — most users don't have it)
 *
 * Phase 2C will add pullCollective(); Phase 2E will add runLocalSynthesis().
 *
 * Decisions (binding per docs/shared-brain-design.md):
 *   - Decision 3: partial push on LLM failure, with pending_retry tracking.
 *     Pages that fail 3 consecutive times move to permanent_skip and the
 *     UI must surface them for manual review.
 *   - Decision 2: cross-domain links are stripped at delta-generation
 *     (the delta module handles this; we just pass `domainPagePaths`).
 *   - Spec Part 10 invariant 4: pushDomain refuses any domain not in
 *     `connection.local_domains`. Personal-domain isolation enforced
 *     before any LLM or storage call.
 *
 * Logging discipline:
 *   - All progress notifications via `onProgress(stage, message)` callback.
 *   - All diagnostics via console.error (this module is imported by mcp/*
 *     in Phase 4+; stdout reserved for MCP JSON-RPC stream).
 */

import { readFile, readdir, stat, mkdir, writeFile, lstat, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { randomUUID } from 'crypto';
import { getDomainsDir, __setDomainsDirOverride } from './config.js';
import { createStorageAdapter } from './sharedbrain-storage-factory.js';
import { generateDeltaSummary } from './sharedbrain-delta.js';
import { patchSharedBrain } from './sharedbrain-config.js';
import { writePage, syncSummaryEntities, appendLog } from './files.js';
import { getSyncGitDir } from './paths.js';
import { cloudMark } from './cloud-brain.js';
import { gitInvocation } from './subprocess-env.js';

// execFile — NOT exec. Page paths come from readdir over a folder the user
// (or, via pull, a remote shared brain) controls; exec would interpolate
// them into a shell string where backticks/$() execute (v3.0.2).
const execFileAsync = promisify(execFile);

/** Retry attempt threshold beyond which a page is moved to permanent_skip. */
export const MAX_RETRY_ATTEMPTS = 3;

/**
 * Transient-error markers (v3.0.2). A delta-generation failure whose
 * message matches one of these is a provider/network blip, NOT a problem with
 * the page — it must not count toward the MAX_RETRY_ATTEMPTS permanent-skip
 * strike counter. Matches the strings src/brain/llm.js surfaces (and the CI
 * flake detector in scripts/ci-flake.js).
 */
const TRANSIENT_ERROR_RE = /(503|429|temporarily overloaded|Service Unavailable|Too Many Requests|RESOURCE_EXHAUSTED|Premature close|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up|fetch failed|network)/i;

export function isTransientLlmError(message) {
  return typeof message === 'string' && TRANSIENT_ERROR_RE.test(message);
}

/** Folders within a domain's wiki/ that we consider for changed-page detection. */
const WIKI_FOLDERS = ['entities', 'concepts', 'summaries'];

// ── Retry / skip queue keys are DOMAIN-QUALIFIED (v3.43.0) ─────────────────
//
// `pending_retry` and `permanent_skip` live on the CONNECTION, and a connection
// may contribute from several local domains. Until v3.43.0 both were keyed on
// the page path alone — `entities/kestrel-array.md` — so two domains that each
// hold a page of that name shared one strike counter and one skip entry. Two
// distinct harms, and the second is silent data loss:
//
//   1. COLLISION. Domain A's failure marks domain B's identically-named page
//      as skipped, and B's page is then never contributed while the UI shows
//      one entry the user cannot attribute to either domain.
//   2. WHOLESALE ERASURE. pushDomain wrote `pending_retry` and
//      `permanent_skip` as complete REPLACEMENTS. In a multi-domain push the
//      route loaded the connection ONCE, so domain B's write — computed from
//      A's pre-push snapshot — deleted every entry A had just recorded. Those
//      pages then fell out of both sets while `last_push_at` had advanced, so
//      the NEXT push treated them as previously-contributed and DIFFED them:
//      their whole body arrived as PRIOR VERSION, routed to `stable_facts`,
//      which nothing reads. Content the user paid an LLM call for, gone with a
//      green "Push complete".
//
// The key is now `<domain>/<folder>/<file>.md`. Legacy 2-segment keys are
// migrated ON READ, and only into the domain currently being pushed, and only
// when that page actually exists there — a legacy key naming a page this
// domain does not have is left untouched for whichever domain owns it. That is
// the conservative direction: a legacy key wrongly LEFT behind costs one
// redundant contribution (absorbed by the collective's exact-string dedup),
// while one wrongly CLAIMED would silently suppress another domain's page.

/** True for a legacy, domain-unqualified queue key ("entities/foo.md"). */
export function isLegacyQueueKey(key) {
  if (typeof key !== 'string') return false;
  const parts = key.split('/');
  return parts.length === 2 && WIKI_FOLDERS.includes(parts[0]) && parts[1].endsWith('.md');
}

/**
 * The domain a qualified queue key belongs to ("d/entities/foo.md" → "d"),
 * or null when the key is legacy or unrecognised. Three segments with a wiki
 * folder in the MIDDLE is the discriminator, so a domain literally named
 * `entities` is still unambiguous: `entities/entities/foo.md` is qualified,
 * `entities/foo.md` is legacy.
 */
export function queueKeyDomain(key) {
  if (typeof key !== 'string') return null;
  const parts = key.split('/');
  if (parts.length === 3 && WIKI_FOLDERS.includes(parts[1]) && parts[2].endsWith('.md')) {
    return parts[0];
  }
  return null;
}

/**
 * Split a connection's queues into the part this domain owns (as bare page
 * paths, which is what every line of pushDomain below works in) and the part
 * belonging to other domains (as opaque keys, preserved verbatim).
 *
 * @param {object} connection
 * @param {string} domainSlug
 * @param {string} wikiDir       absolute path to this domain's wiki/ — used only
 *                               to decide whether a LEGACY key belongs here
 */
export function splitQueues(connection, domainSlug, wikiDir) {
  const ownRetry = {};
  const foreignRetry = {};
  const ownSkip = [];
  const foreignSkip = [];

  const claimsLegacy = (key) => existsSync(path.join(wikiDir, key));

  for (const [key, n] of Object.entries((connection && connection.pending_retry) || {})) {
    const d = queueKeyDomain(key);
    if (d === domainSlug) ownRetry[key.slice(domainSlug.length + 1)] = n;
    else if (d !== null) foreignRetry[key] = n;
    else if (isLegacyQueueKey(key) && claimsLegacy(key)) ownRetry[key] = n;
    else foreignRetry[key] = n;
  }
  for (const key of ((connection && connection.permanent_skip) || [])) {
    if (typeof key !== 'string') continue;
    const d = queueKeyDomain(key);
    if (d === domainSlug) ownSkip.push(key.slice(domainSlug.length + 1));
    else if (d !== null) foreignSkip.push(key);
    else if (isLegacyQueueKey(key) && claimsLegacy(key)) ownSkip.push(key);
    else foreignSkip.push(key);
  }
  return { ownRetry, ownSkip, foreignRetry, foreignSkip };
}

/**
 * The inverse: re-qualify this domain's queues and MERGE them back over the
 * entries other domains own. This is what makes a multi-domain push additive
 * instead of destructive — every patch this module writes goes through it.
 */
export function mergeQueues(foreign, domainSlug, ownRetry, ownSkip) {
  const pending_retry = { ...(foreign.foreignRetry || {}) };
  for (const [p, n] of Object.entries(ownRetry || {})) {
    pending_retry[`${domainSlug}/${p}`] = n;
  }
  const permanent_skip = [
    ...(foreign.foreignSkip || []),
    ...Array.from(ownSkip || []).map(p => `${domainSlug}/${p}`),
  ];
  return { pending_retry, permanent_skip };
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * List the paths of every .md file inside a domain's wiki/, relative to wiki/.
 * E.g. ["entities/foo.md", "concepts/bar.md", "summaries/baz.md"].
 *
 * Used by:
 *   - sharedbrain-delta's filterToDomainLinks (cross-domain link safety net)
 *   - findChangedPages
 */
export async function getAllPagePaths(wikiDir) {
  const out = [];
  for (const folder of WIKI_FOLDERS) {
    const folderPath = path.join(wikiDir, folder);
    if (!existsSync(folderPath)) continue;
    let entries;
    try { entries = await readdir(folderPath, { withFileTypes: true }); }
    catch { continue; }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith('.md')) continue;
      out.push(`${folder}/${entry.name}`);
    }
  }
  return out;
}

/**
 * Find pages that changed since the given timestamp, UNION with any pages in
 * pendingRetry. Returns deduplicated array of paths relative to wiki/.
 *
 * @param {string} wikiDir
 * @param {Date|null} sinceDate         null = treat all pages as changed (first push)
 * @param {object} pendingRetry         { [pagePath]: attemptCount }
 * @returns {Promise<string[]>}
 */
export async function findChangedPages(wikiDir, sinceDate, pendingRetry = {}) {
  const changed = new Set();

  // 1. mtime-based detection
  for (const folder of WIKI_FOLDERS) {
    const folderPath = path.join(wikiDir, folder);
    if (!existsSync(folderPath)) continue;
    let entries;
    try { entries = await readdir(folderPath, { withFileTypes: true }); }
    catch { continue; }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
      const pageAbs = path.join(folderPath, entry.name);
      try {
        const st = await stat(pageAbs);
        if (!sinceDate || st.mtime > sinceDate) {
          changed.add(`${folder}/${entry.name}`);
        }
      } catch { /* skip pages we can't stat */ }
    }
  }

  // 2. union with pending_retry — pages that failed last time
  for (const p of Object.keys(pendingRetry || {})) {
    // Only retry pages that still exist
    const pageAbs = path.join(wikiDir, p);
    if (existsSync(pageAbs)) {
      changed.add(p);
    }
  }

  return Array.from(changed);
}

/**
 * Best-effort: fetch the version of a wiki page as it stood at `sinceDate`,
 * read out of the Personal Sync git repo (`.knowledge-git`).
 *
 * When this returns a string, `generateDeltaSummary` builds a PRIOR VERSION /
 * CURRENT VERSION diff prompt and the model extracts only what actually
 * changed. When it returns null the page is treated as brand new and its whole
 * body is contributed. Both outcomes are correct; null is merely redundant.
 *
 * Returns null when:
 *   - `sinceDate` is falsy (first push — everything is new by definition)
 *   - `.knowledge-git` doesn't exist (Personal Sync is optional; most users
 *     have never set it up, so null is the COMMON case, not an error case)
 *   - the page had no commit at or before `sinceDate` (it didn't exist yet)
 *   - any git invocation fails, for any reason
 *
 * ── PATHSPECS ARE WORK-TREE-RELATIVE — DO NOT ADD A `domains/` PREFIX ───────
 *
 * This is the bug this function shipped with from v2.7.0 until v3.1.x, during
 * which it returned null on 100% of calls and every Shared Brain delta was
 * generated as if the page were brand new.
 *
 * Personal Sync's work-tree IS the domains directory — `git()` in sync.js has
 * passed `--work-tree=getDomainsDir()` since the feature's first commit
 * (aceae3b, 2026-04-09) and no configuration has ever changed that; a custom
 * `domainsPath` moves the work-tree, it does not add a parent segment. So a
 * tracked wiki page is `<domain>/wiki/<folder>/<page>.md`, never
 * `domains/<domain>/...`. Verified on the maintainer's real repo: 5,249
 * tracked files, 0 with a `domains/` prefix.
 *
 * The regression guard for this lives in scripts/test-sharedbrain-push.js — it
 * commits a DECOY page under a literal `domains/` directory, so reintroducing
 * the prefix fails the suite with wrong content rather than a quiet null.
 *
 * ── WHY --literal-pathspecs ────────────────────────────────────────────────
 *
 * `pagePath` comes from a readdir walk of the user's wiki, so it can contain
 * any character a filesystem allows. Under git's DEFAULT pathspec parsing, `*`,
 * `?`, `[` and `]` are glob wildcards and a leading `:` introduces magic, so
 * the pathspec stops naming one file and starts naming a SET.
 *
 * Be precise about what that does and does not cost, because it is easy to
 * overstate. `git log -1` over a superset can only ever select a commit at or
 * AFTER the one that last touched the real page, and `git show <sha>:<path>` is
 * snapshot-based — so for a page that genuinely exists on disk (every page
 * reaching this function does), the returned CONTENT is provably the same
 * either way. Measured on git 2.48.1: a real page named `n[ab].md` resolves
 * correctly with or without the flag.
 *
 * What the flag changes is the sha `git log -1` selects: over a SET it can
 * land on a commit that touched some sibling rather than this page. It also
 * removes one source of an empty return (a glob-shaped pathspec whose literal
 * file is absent finds a sha, and `git show <sha>:<glob>` exits 0 with empty
 * stdout).
 *
 * BE PRECISE ABOUT ITS TEST STATUS, because it is easy to over-credit — this
 * docblock has already claimed too much for it twice. Since the falsy-content
 * guard below converts that empty stdout to `null` regardless, the flag now
 * has NO demonstrable effect on this function's return value, and therefore no
 * behavioural test. Constructing a divergence was attempted and failed: a
 * globbed `git log -1` only ever selects a commit at or after the one that
 * last touched the real page, and `git show <sha>:<path>` is snapshot-based,
 * so the CONTENT comes out identical — verified on git 2.48.1 across the
 * ordinary case and the delete-and-recreate case where the two shas do differ.
 *
 * It is kept as defence-in-depth: it removes an entire parsing mode from a
 * value that originates outside this module, and it makes the selected sha
 * actually correspond to this page, which matters for anyone who later reads
 * or reuses it. It is NOT sufficient on its own to guarantee a non-empty
 * return — see the next section, which is the guard that is tested.
 *
 * The shell-metacharacter rejection sync.js applies (`isSafePathSegment`) is
 * deliberately NOT replicated here: that guard exists because sync.js builds a
 * shell string for `exec`. This function uses `execFile` with an argv array, so
 * no shell ever sees these values, and rejecting `[` would refuse legitimate
 * filenames that git handles correctly.
 *
 * ── EMPTY IS NOT A PRIOR VERSION — `if (!content) return null` ──────────────
 *
 * This function's return value is a three-state signal, and `''` is not one of
 * the three. Two consumers disagree about it:
 *
 *   sharedbrain-delta.js:293   isNew = priorContent === null || undefined
 *   sharedbrain-delta.js:192   priorContent ? PRIOR/CURRENT : CONTENT(new page)
 *
 * An identity check and a truthiness check agree on `null` and on any real
 * body, and disagree on exactly one value. With `''` the model is told
 * `IS NEW PAGE: false`, shown the `CONTENT (new page):` block with no prior
 * version anywhere in the prompt, and instructed that `stable_facts` means
 * "facts UNCHANGED from prior (omit if new page)". Under that contradiction
 * anything the model routes into `stable_facts` is lost PERMANENTLY, because
 * synthesis reads `new_facts` and nothing else (`stable_facts` is written at
 * delta.js:350 and read by nothing).
 *
 * The two ways to get `''` are DIFFERENT PATHS:
 *
 *   1. glob-shaped pathspec, literal file absent  → also avoided upstream by
 *                                                   --literal-pathspecs
 *   2. the page is a genuinely 0-BYTE blob        → ONLY this guard closes it
 *
 * (2) contains no glob, so the flag never engages for it. It is also ordinary
 * input, not a corner case: Obsidian writes a 0-byte `.md` every time someone
 * makes a new note, and the documented vault root IS `domains/<domain>/wiki/`.
 * Create a note, let Personal Sync commit it while it is still empty, write the
 * body afterwards, and that page's entire content could silently never reach
 * the collective. There are 0-byte `.md` files in the maintainer's own domains
 * folder today.
 *
 * Whitespace-only content is deliberately left alone: it is truthy, so both
 * consumers already agree on it, and it is a real (if thin) prior version.
 * Collapsing it would be a behaviour change with no defect behind it.
 *
 * ── WATERMARK PRECISION ────────────────────────────────────────────────────
 *
 * `sinceDate` is the SHARED BRAIN watermark (`connection.last_push_at`); git
 * only knows about Personal Sync commit times. `--before` therefore lands on
 * the last Personal Sync commit at or before that watermark, which may be
 * older than what was actually contributed (e.g. the user hasn't synced in a
 * week). The error is always in the safe direction: an older prior yields a
 * LARGER delta, and the collective's exact-string dedup absorbs the overlap.
 * It can never yield content newer than the watermark, which would create a
 * gap.
 *
 * ── CONTRACT ───────────────────────────────────────────────────────────────
 *
 * Best-effort, never throws. It runs inside pushDomain's per-page loop; a
 * failure here must degrade to null (page treated as new), never abort a push.
 * Everything after the `sinceDate` guard is inside the try.
 */
export async function loadPriorContent(domainsDir, domain, pagePath, sinceDate) {
  if (!sinceDate) return null;
  try {
    // The git DIR comes from paths.js — the SAME resolver sync.js uses (v3.1.0).
    // It used to be derived as `<domainsDir>/..`, which missed the real repo for
    // anyone with a custom domainsPath, and would miss it again in a packaged
    // .app.
    const gitDir = getSyncGitDir();
    if (!existsSync(gitDir)) return null;

    // Work-tree-relative. See the docblock before touching this.
    const pathspec = `${domain}/wiki/${pagePath}`;
    const sinceIso = sinceDate.toISOString();

    // windowsHide (v4.1.2, audit W3): in the Windows app each git call would
    // otherwise flash a console window. A no-op on macOS and Linux.
    // The SAME git Sync runs (subprocess-env.js gitInvocation, audit M4): in
    // the Windows app the bundled one; everywhere else exactly the bare `git`
    // and options that were here.
    const logGit = gitInvocation(
      [`--git-dir=${gitDir}`, `--work-tree=${domainsDir}`, '--literal-pathspecs',
       'log', '--format=%H', `--before=${sinceIso}`, '-1', '--', pathspec]);
    const { stdout: shaOut } = await execFileAsync(
      logGit.file,
      logGit.args,
      { encoding: 'utf-8', windowsHide: true, ...(logGit.env ? { env: logGit.env } : {}) }
    );
    const sha = shaOut.trim();
    if (!sha) return null;

    // `<rev>:<path>` is an object name, not a pathspec, and the flag was
    // measured to make no difference here — it is kept only so both
    // invocations are obviously magic-free. If the page was DELETED in `sha`,
    // this throws and we correctly fall through to null.
    const showGit = gitInvocation([`--git-dir=${gitDir}`, '--literal-pathspecs', 'show', `${sha}:${pathspec}`]);
    const { stdout: content } = await execFileAsync(
      showGit.file,
      showGit.args,
      { encoding: 'utf-8', maxBuffer: 1024 * 1024 * 10, windowsHide: true, ...(showGit.env ? { env: showGit.env } : {}) }
    );

    // THE RETURN VALUE IS A THREE-STATE SIGNAL, AND '' IS NOT ONE OF THE
    // THREE. Only `null` (no prior) or a NON-EMPTY string (a prior) are
    // coherent downstream — see the "EMPTY IS NOT A PRIOR VERSION" section of
    // the docblock. `git show` legitimately exits 0 with empty stdout for a
    // 0-byte blob, which Obsidian creates every time someone makes a new note,
    // so this is an ordinary input, not an edge case.
    //
    // Whitespace-only content is deliberately NOT caught here: it is truthy,
    // so `isNew` and buildDeltaPrompt's branch already agree on it, and it is a
    // real (if thin) prior version. Only genuinely falsy content is collapsed.
    if (!content) return null;
    return content;
  } catch {
    return null;
  }
}

// ── contributor name attribution gate (v3.6.2) ─────────────────────────────

/**
 * Decide whether this connection's contributor display name may be written to
 * SHARED storage, and return the value to write.
 *
 * WHY THIS EXISTS
 * ---------------
 * Both wizards ask the contributor "attribute my contributions by name?" and
 * their consent review screens print, as the LAST line before the contributor
 * agrees, either "show name" or "anonymous UUID (default)". The default is
 * `false`. Until v3.6.2 `attribute_by_name` had writers and ZERO readers, so
 * the default path told the contributor "anonymous UUID" and then wrote their
 * real name into shared storage on every push. This function is the reader.
 *
 * THE PREDICATE IS STRICT-EQUALS-TRUE, DELIBERATELY.
 * `validateConnection` did not constrain this field until v3.6.2, and
 * `POST /api/sharedbrain/save` only fills it in when it is `undefined` — so a
 * hand-edited or API-posted config can carry `null`, `0`, `1`, `"true"` or the
 * string `"false"`. A truthiness test (`if (conn.attribute_by_name)`) would
 * send the name for the STRING `"false"`, which is the precise inverse of what
 * that value means. There is no `default:`/else arm that can fall into the
 * permissive branch: the ONLY way to be attributed is an actual boolean
 * `true`. Absent, null, undefined, unparseable, or a non-object connection all
 * suppress. For a consent decision the safe direction is to withhold — the
 * same rule v3.6.0 applied to the AI-disclosure gate ("failing closed when
 * localStorage throws — for a consent, asking again is the safe direction").
 *
 * RETURN CONTRACT
 * `string` → the caller MAY write this to shared storage.
 * `null`   → the caller MUST NOT write any form of the name to shared storage.
 *
 * There is exactly ONE call of this function per push, and both consumers (the
 * delta payload and the contribution payload) read that single value. Two call
 * sites each re-deriving the decision is how these guards drift apart.
 *
 * NOT ENFORCED by this function:
 *   - Names written by pushes BEFORE v3.6.2 are still in shared storage. This
 *     is forward-looking only; there is no retroactive scrub. A contributor
 *     who wants past names removed uses the revoke path, which erases their
 *     contributions entirely (docs/shared-brain.md).
 *   - The synthesised collective wiki has never carried names (Provenance uses
 *     shortened UUIDs) and is unaffected either way.
 *
 * The parameter is deliberately named `conn`, not `connection`: it makes this
 * the ONLY place in the file where the expression `connection.fellow_display_name`
 * cannot appear, so a source guard can assert that no other read of that field
 * survives anywhere in sharedbrain.js. Renaming it back would silently disarm
 * that guard.
 *
 * @param {object} conn
 * @returns {string|null}
 */
export function contributorNameForStorage(conn) {
  if (!conn || typeof conn !== 'object') return null;
  if (conn.attribute_by_name !== true) return null;
  const name = conn.fellow_display_name;
  if (typeof name !== 'string' || !name.trim()) return null;
  return name;
}

// Why this brain may not go to a Shared Brain, in words, or null when it may. One started from Claude or ChatGPT holds
// words of AI agents that perhaps nobody has read. Without this check they reach teammates, and what a teammate has
// received cannot be taken back. So every doubt is a no: a damaged mark (`marked`, never `id`), and a CLAUDE.md that is
// there but cannot be read (`lstat` sees a dead link too, which reads as "missing"). Only a missing file is a yes.
export async function whyBrainStays(domain, domainsDir = getDomainsDir()) {
  const file = path.join(domainsDir, domain, 'CLAUDE.md');
  try {
    if (!cloudMark(await readFile(file, 'utf8')).marked) return null;
    return `The brain "${domain}" was started from Claude or ChatGPT and perhaps nobody has read its pages, so it is never sent to a Shared Brain.`;
  } catch {
    if (await lstat(file).then(() => false, (e) => e.code === 'ENOENT')) return null;
    return `The CLAUDE.md of the brain "${domain}" cannot be read, so nobody knows whether Claude or ChatGPT started it, and it is not sent to a Shared Brain.`;
  }
}

// ── pushDomain ─────────────────────────────────────────────────────────────

/**
 * Push one domain's deltas to the collective storage.
 *
 * Flow:
 *   1. Security gate: refuse if domainSlug is not in connection.local_domains.
 *   2. Find changed pages (mtime > last_push_at  ∪  pending_retry).
 *   3. List all page paths in the domain (for cross-domain link filtering).
 *   4. For each changed page:
 *        a. Read current content.
 *        b. Best-effort: read prior content via personal-sync git.
 *        c. Generate DeltaSummary via local LLM (sharedbrain-delta).
 *        d. On failure: increment pending_retry counter, or mark
 *           permanent_skip if attempts hit MAX_RETRY_ATTEMPTS.
 *   5. Build contribution payload, call adapter.storeContribution.
 *   6. Update connection state: last_push_at, pending_retry, permanent_skip.
 *
 * @param {object} connection                 Full connection object (with tokens)
 * @param {string} domainSlug                 Local domain to push (must be in connection.local_domains)
 * @param {object} [opts]
 * @param {Function} [opts.onProgress]        (stage, message, meta?) callback for SSE
 * @param {Function} [opts.llmFn]             Test injection — overrides generateText
 * @param {string}   [opts.domainsDir]        Override domains root (test injection)
 * @param {Function} [opts.patchFn]           Test injection — overrides patchSharedBrain
 * @param {Function} [opts.now]               Test injection — returns Date object
 * @param {string}   [opts.submissionId]      Test injection — pre-set submission UUID for determinism
 * @returns {Promise<{ ok, pushed, skipped, permanent_skip, domain, submission_id, error? }>}
 */
export async function pushDomain(connection, domainSlug, opts = {}) {
  const onProgress = opts.onProgress || (() => {});
  const domainsDir = opts.domainsDir || getDomainsDir();
  const patchFn    = opts.patchFn    || patchSharedBrain;
  const nowFn      = opts.now        || (() => new Date());
  const submissionId = opts.submissionId || randomUUID();

  // ── 1. Security gate ─────────────────────────────────────────────────────
  if (!connection || typeof connection !== 'object') {
    return { ok: false, error: 'pushDomain: connection object is required' };
  }
  if (!connection.enabled) {
    return { ok: false, error: 'pushDomain: connection is disabled' };
  }
  if (!Array.isArray(connection.local_domains) || !connection.local_domains.includes(domainSlug)) {
    return {
      ok: false,
      error: `pushDomain: domain "${domainSlug}" is not in this connection's contribution list. ` +
             `Add it to the connection's contributing domains before sending.`,
    };
  }
  // v3.0.2: the shared-* namespace is reserved for read-only mirror
  // domains. Contributing FROM a mirror would create a feedback loop (pulled
  // collective content re-contributed, conflict markers re-ingested as facts)
  // and lets remotely-chosen page names flow back into local git commands.
  // The UI already filters mirrors out of the wizard; this closes the
  // hand-edited-config path.
  if (domainSlug.startsWith('shared-')) {
    return {
      ok: false,
      error: `pushDomain: "${domainSlug}" is a read-only copy of a Shared Brain — it cannot be a contributing domain. ` +
             `Contribute from a personal domain instead.`,
    };
  }

  const stays = await whyBrainStays(domainSlug, domainsDir);
  if (stays) return { ok: false, error: stays };
  // Read from the pages: after a power cut one of them can be torn while saves of Claude and ChatGPT stand half made.
  try { await (await import('./sync.js')).refuseHalfMade(); } catch (err) { return { ok: false, error: err.message }; }
  const wikiDir = path.join(domainsDir, domainSlug, 'wiki');
  if (!existsSync(wikiDir)) {
    return { ok: false, error: `pushDomain: wiki folder not found at ${wikiDir}` };
  }

  // ── 1b. Contributor-name attribution gate (v3.6.2) ───────────────────────
  // Resolved ONCE, here, and consumed by BOTH writers below — the per-page
  // delta (delta.contributor_name) and the contribution payload
  // (payload.fellow_display_name). Those are the only two routes from
  // `connection.fellow_display_name` into shared storage; see the
  // contributorNameForStorage docblock. `null` means "suppress everywhere".
  const attributedName = contributorNameForStorage(connection);

  // ── 2. Find changed pages ────────────────────────────────────────────────
  const sinceDate = connection.last_push_at ? new Date(connection.last_push_at) : null;
  if (sinceDate && isNaN(sinceDate.getTime())) {
    return { ok: false, error: `pushDomain: connection.last_push_at is not a valid date: "${connection.last_push_at}"` };
  }

  // v3.0.3 (L2): capture the push timestamp BEFORE the change scan. When it
  // was captured after, a page edited during the scan window could carry an
  // mtime below the recorded timestamp and never be pushed. Overlap in the
  // other direction (re-pushing an already-pushed page) is safe — the
  // collective's exact-string dedup absorbs it; a gap is not.
  const pushTimestamp = nowFn().toISOString();

  // v3.43.0: the queues are domain-qualified on the connection and projected
  // down to bare page paths for the whole of this function. `queues` carries
  // the OTHER domains' entries untouched; every patchFn call below merges this
  // domain's result back over them rather than replacing the pair wholesale.
  const queues = splitQueues(connection, domainSlug, wikiDir);
  const queuePatch = (retry, skip) => mergeQueues(queues, domainSlug, retry, skip);

  const pendingRetry = { ...queues.ownRetry };
  const permanentSkip = new Set(queues.ownSkip);

  // Pages that are KNOWN never to have reached the collective: anything queued
  // for retry or permanently skipped as of this push. Read off the PROJECTED
  // queues and frozen here because both structures above are mutated by
  // the un-skip loop below, and step 4 needs the PRE-scan membership.
  // Used only by the prior-content guard — see the comment there.
  const neverContributedPages = new Set([
    ...Object.keys(queues.ownRetry),
    ...queues.ownSkip,
  ]);

  // v3.0.2: un-skip on edit. The permanent_skip warn message has
  // always told the user "re-edit the page; it will retry on next push" —
  // this is the code that makes that true. A skipped page whose mtime is
  // newer than the last push was edited by the user after it was skipped:
  // give it a fresh set of attempts.
  for (const p of [...permanentSkip]) {
    const pageAbs = path.join(wikiDir, p);
    if (!existsSync(pageAbs)) { permanentSkip.delete(p); continue; } // deleted → drop stale entry
    if (!sinceDate) { permanentSkip.delete(p); continue; }           // no baseline → let it retry
    try {
      const st = await stat(pageAbs);
      if (st.mtime > sinceDate) {
        permanentSkip.delete(p);
        delete pendingRetry[p]; // fresh strike counter
        onProgress('info', `${p}: edited since it was skipped — retrying.`);
      }
    } catch { /* can't stat → leave skipped */ }
  }

  let changedPages = await findChangedPages(wikiDir, sinceDate, pendingRetry);
  // Remove any pages still in permanent_skip — those need manual user attention.
  changedPages = changedPages.filter(p => !permanentSkip.has(p));

  if (changedPages.length === 0) {
    onProgress('info', 'No pages changed since the last send.');
    // Still update last_push_at so subsequent pushes don't re-scan everything.
    // Also persist the pruned permanent_skip / pending_retry (stale entries
    // for deleted pages are dropped above / here) — v3.0.2.
    const prunedRetry = {};
    for (const [p, n] of Object.entries(pendingRetry)) {
      if (existsSync(path.join(wikiDir, p))) prunedRetry[p] = n;
    }
    patchFn(connection.id, {
      last_push_at: pushTimestamp,
      ...queuePatch(prunedRetry, permanentSkip),
    });
    return {
      ok: true, pushed: 0, skipped: 0,
      // Qualified, for the same reason as the main return below.
      permanent_skip: Array.from(permanentSkip).map(p => `${domainSlug}/${p}`),
      domain: domainSlug, submission_id: null,
    };
  }

  onProgress('info', `Found ${changedPages.length} changed page(s). Pre-processing with local LLM...`);

  // ── 3. Build the cross-domain link filter set ───────────────────────────
  const domainPagePaths = await getAllPagePaths(wikiDir);

  // ── 4. Generate DeltaSummaries ──────────────────────────────────────────
  const deltas = [];
  const cut = [];
  const newPendingRetry = {};
  const newPermanentSkip = new Set(permanentSkip);
  let skippedCount = 0;

  for (let i = 0; i < changedPages.length; i++) {
    const pagePath = changedPages[i];
    onProgress('progress', `Processing ${pagePath} (${i + 1}/${changedPages.length})`, {
      current: i + 1, total: changedPages.length,
    });

    let currentContent;
    try {
      currentContent = await readFile(path.join(wikiDir, pagePath), 'utf-8');
    } catch (err) {
      // A read failure is an ENVIRONMENT problem, not the page's fault, so it
      // is queued exactly like a transient LLM error: `|| 0` re-queues WITHOUT
      // advancing the strike counter, so a bad mount can never push a page to
      // permanent_skip. Queueing is not optional bookkeeping — step 6 advances
      // `last_push_at` unconditionally, so a page skipped here and left out of
      // both sets would be treated as previously-contributed on the next push
      // and DIFFED. Everything it contains would then arrive as PRIOR VERSION,
      // route to `stable_facts`, and be dropped (nothing reads stable_facts).
      newPendingRetry[pagePath] = pendingRetry[pagePath] || 0;
      // console.error is not a user surface. A push that silently loses a page
      // while reporting success is exactly what CLAUDE.md forbids.
      onProgress('warn',
        `${pagePath}: could not be read (${err.code || err.message}) — skipped, will retry next send. ` +
        `If this page lives on iCloud Drive, Dropbox or a network mount, make sure it is ` +
        `downloaded locally rather than stored online-only.`
      );
      console.error(`[sharedbrain] Skipping ${pagePath} — read failed: ${err.message}`);
      skippedCount++;
      continue;
    }

    // Diff against a prior version ONLY for pages we have reason to believe
    // were successfully contributed before.
    //
    // A page that failed a previous push never reached the collective at all.
    // Diffing it would extract only what changed since that failure — and
    // synthesis consumes `new_facts` alone (`stable_facts` is written at
    // delta.js:350 and read by NOTHING), so the body that was never
    // contributed would arrive as PRIOR VERSION and be dropped on the floor,
    // silently and permanently. That would make Decision 3's retry path lossy,
    // which is the opposite of its purpose.
    //
    // THERE ARE THREE DOORS INTO "NEVER CONTRIBUTED". All three must leave a
    // trace in one of the two sets below, or this guard cannot see them:
    //
    //   1. LLM/parse failure         → newPendingRetry (strike counter +1)
    //   2. transient LLM failure     → newPendingRetry (counter unchanged)
    //   3. readFile failure          → newPendingRetry (counter unchanged)
    //
    // Door 3 was missed when this guard was first written: it used to `continue`
    // without queueing, so the page sat in NEITHER set while step 6 advanced
    // `last_push_at` anyway, and the next push diffed it. That is precisely the
    // harm this comment describes, arriving through the one path the
    // enumeration had left out.
    //
    // Also relevant, and deliberately NOT in these sets: the two storage-failure
    // exits in step 5 do not advance `last_push_at`, so their pages are
    // re-scanned against the SAME watermark next time and produce an identical
    // diff. They are safe for that reason, not because they are tracked here.
    // If you ever make a failure path advance the watermark, it MUST queue.
    //
    // The invariant to preserve: every page in `changedPages` ends up in
    // `deltas`, `newPendingRetry`, or `newPermanentSkip` — pinned by the
    // total-coverage assertion in scripts/test-sharedbrain-push.js §11c.
    //
    // The failure mode of the conservative branch is a redundant full
    // contribution, which the collective's exact-string dedup absorbs. A gap
    // is not recoverable. Prefer the redundancy.
    const priorContent = neverContributedPages.has(pagePath)
      ? null
      : await loadPriorContent(domainsDir, domainSlug, pagePath, sinceDate);

    const result = await generateDeltaSummary({
      pagePath, currentContent, priorContent,
      fellowId: connection.fellow_id,
      // v3.6.2: gated. generateDeltaSummary copies this straight into
      // `delta.contributor_name`, and every delta is written to shared storage
      // inside the contribution payload — so this is a REAL leak path, not a
      // local prompt input (buildDeltaPrompt never receives the name, so
      // suppressing it does not change one byte of any LLM prompt).
      // `''` rather than `null` because generateDeltaSummary hard-requires a
      // string and would fail EVERY page on a non-string, which would turn a
      // privacy default into a total push outage.
      fellowDisplayName: attributedName === null ? '' : attributedName,
      domainPagePaths,
      options: {
        llmFn: opts.llmFn,
        now: nowFn,
      },
    });

    if (result.ok) {
      deltas.push(result.delta);
      // v4.22.0: what a limit cut from this page's facts, said to the sender.
      for (const n of result.notes || []) { cut.push(`${pagePath}: ${n}`); onProgress('warn', `${pagePath}: ${n}.`); }
      // Don't re-queue this page — it succeeded.
    } else if (isTransientLlmError(result.error)) {
      // v3.0.2: a provider outage / rate limit is NOT the page's
      // fault — re-queue without advancing the strike counter, so a 503
      // window can never permanently exclude a page from the shared brain.
      newPendingRetry[pagePath] = pendingRetry[pagePath] || 0;
      onProgress('warn',
        `${pagePath}: AI provider temporarily unavailable — will retry next send (does not count against the retry limit).`
      );
      skippedCount++;
    } else {
      // LLM/parse failure. Track for retry per Decision 3.
      const prevCount = pendingRetry[pagePath] || 0;
      const newCount = prevCount + 1;
      if (newCount >= MAX_RETRY_ATTEMPTS) {
        newPermanentSkip.add(pagePath);
        onProgress('warn',
          `${pagePath}: failed ${newCount} times — marked permanent_skip. ` +
          `Edit the page (any change updates its timestamp) and it will retry on the next send.`
        );
      } else {
        newPendingRetry[pagePath] = newCount;
        onProgress('warn',
          `${pagePath}: LLM pre-processing failed (attempt ${newCount}/${MAX_RETRY_ATTEMPTS}). ` +
          `Will retry next send.`
        );
      }
      skippedCount++;
    }
  }

  // ── 5. Store contribution payload (if anything to push) ──────────────────
  let pushedSubmissionId = null;
  if (deltas.length > 0) {
    let adapter;
    try {
      adapter = createStorageAdapter(connection, { onWarn: (msg) => onProgress('warn', msg) });
    } catch (err) {
      // v3.0.3 (L3): persist this cycle's retry/skip bookkeeping even though
      // the push failed — do NOT advance last_push_at (the pages must
      // rescan next time).
      patchFn(connection.id, queuePatch(newPendingRetry, newPermanentSkip));
      return {
        ok: false,
        error: `pushDomain: storage adapter init failed: ${err.message}`,
        pushed: 0, skipped: skippedCount,
        domain: domainSlug,
      };
    }

    const payload = {
      submission_id: submissionId,
      fellow_id: connection.fellow_id,
      // v3.6.2: gated. The key is OMITTED (not written as null) when the
      // contributor did not opt into name attribution — a stored `null` would
      // still assert "there is a name field for this contributor", and omission
      // is what makes a byte-level search of the written file provably clean.
      // `groupMembers` initialises `display_name: null` and only overwrites on
      // a non-empty string, so the admin member directory degrades to the
      // short-ID label with no change needed there.
      ...(attributedName === null ? {} : { fellow_display_name: attributedName }),
      domain: connection.shared_domain,
      domain_display_name: connection.shared_domain_display_name || connection.shared_domain,
      contributed_at: pushTimestamp,
      consent: { share_with_brain: true },
      delta_since: sinceDate ? sinceDate.toISOString() : null,
      deltas,
    };

    onProgress('info', `Sending ${deltas.length} page summaries to shared storage...`);
    try {
      await adapter.storeContribution(connection.fellow_id, submissionId, payload);
      pushedSubmissionId = submissionId;
    } catch (err) {
      // v3.0.3 (L3): as above — keep the retry bookkeeping, don't advance
      // last_push_at, so both the failed deltas and the strike counters
      // survive to the next push.
      patchFn(connection.id, queuePatch(newPendingRetry, newPermanentSkip));
      return {
        ok: false,
        error: `pushDomain: storage write failed: ${err.message}`,
        pushed: 0, skipped: skippedCount,
        domain: domainSlug,
      };
    }
  } else {
    onProgress('info', 'All changed pages failed pre-processing — nothing to send this cycle.');
  }

  // ── 6. Update connection state ──────────────────────────────────────────
  patchFn(connection.id, {
    last_push_at: pushTimestamp,
    // v3.72.1 (F9): `last_push_at` is the SCAN WATERMARK — it advances on a
    // push that sent nothing ("No pages changed since last push.") so the
    // next scan starts from here. The "pushed" line the app shows is the
    // last time a contribution was actually WRITTEN to the collective, so
    // it has its own field, set only when storeContribution succeeded.
    ...(pushedSubmissionId ? { last_contribution_at: pushTimestamp } : {}),
    ...queuePatch(newPendingRetry, newPermanentSkip),
  });

  const summary = deltas.length === 0
    ? `Push complete: 0 sent, ${skippedCount} skipped.`
    : `Sent ${deltas.length} page${deltas.length !== 1 ? 's' : ''}.` +
      (skippedCount > 0 ? ` ${skippedCount} will retry next time.` : '') +
      (cut.length > 0 ? ` Not everything was sent: ${cut.slice(0, 3).join('; ')}${cut.length > 3 ? `; and ${cut.length - 3} more` : ''}.` : '');

  onProgress('done', summary, { pushed: deltas.length, skipped: skippedCount });

  // The two queue fields are returned in the CONNECTION's key space
  // (domain-qualified), not the bare page paths this function works in: they
  // name entries a caller may hand straight back to POST /:id/unskip, and an
  // unqualified key would silently match nothing there.
  const finalQueues = queuePatch(newPendingRetry, newPermanentSkip);
  return {
    ok: true,
    pushed: deltas.length,
    skipped: skippedCount,
    permanent_skip: finalQueues.permanent_skip.filter(k => k.startsWith(`${domainSlug}/`)),
    pending_retry: Object.fromEntries(
      Object.entries(finalQueues.pending_retry).filter(([k]) => k.startsWith(`${domainSlug}/`))
    ),
    domain: domainSlug,
    submission_id: pushedSubmissionId,
    ...(cut.length ? { cut } : {}),
  };
}

// ── pullCollective ─────────────────────────────────────────────────────────

/**
 * Resolves `relative` against `base` and refuses if the result escapes `base`.
 * Used to guard every write path during pull, including paths that came from
 * remote shared-brain storage. Matches the chokepoint semantics used in
 * sharedbrain-local-adapter and mcp/storage/local.js.
 */
function resolveInsideBase(base, relative) {
  if (relative === null || relative === undefined) return null;
  if (typeof relative !== 'string') return null;
  if (path.isAbsolute(relative)) return null;
  const resolved = path.resolve(base, relative);
  const baseResolved = path.resolve(base);
  if (resolved !== baseResolved && !resolved.startsWith(baseResolved + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * True only for a CLAUDE.md this module itself wrote for a mirror: frontmatter
 * carrying BOTH `readonly: true` and `source: shared-brain`.
 *
 * Deliberately not `parseReadonlyFlag` from files.js alone — that answers
 * "may the app write here", which several things could set. The question here
 * is narrower and destructive: "is this a folder whose contents a remote
 * collective owns, such that pruning it is correct?"
 */
export function isSharedBrainMirrorClaudeMd(content) {
  if (typeof content !== 'string' || !content) return false;
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  if (!fm) return false;
  const body = fm[1];
  const readonly = /^[ \t]*readonly[ \t]*:[ \t]*["']?true["']?[ \t]*$/mi.test(body);
  const source   = /^[ \t]*source[ \t]*:[ \t]*["']?shared-brain["']?[ \t]*$/mi.test(body);
  return readonly && source;
}

/**
 * The repository a mirror belongs to, as one stable string — `github:owner/name`
 * case-folded (GitHub names are case-insensitive). Null for any other storage
 * type: a local-folder path can carry characters a one-line frontmatter value
 * should not, and nothing in the mismatch check needs it to be complete.
 */
export function mirrorRepoKey(connection) {
  if (!connection || connection.storage_type !== 'github') return null;
  const owner = typeof connection.github_repo_owner === 'string' ? connection.github_repo_owner.toLowerCase() : '';
  const name = typeof connection.github_repo_name === 'string' ? connection.github_repo_name.toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9-]{0,38}$/.test(owner) || !/^[a-z0-9._-]{1,100}$/.test(name)) return null;
  return `github:${owner}/${name}`;
}

/**
 * Does a mirror's CLAUDE.md name a DIFFERENT brain than `connection`?
 * Returns a short human description of the first field that disagrees, or
 * null. A field the marker does not carry (or carries as `unknown`, which
 * ensureSharedDomainExists writes when the connection lacked it) is skipped:
 * absent means "cannot tell", and refusing on it would lock every mirror
 * written before the field existed.
 */
export function mirrorOwnerMismatch(content, connection) {
  if (typeof content !== 'string' || !connection) return null;
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  if (!fm) return null;
  const read = (key) => {
    const m = fm[1].match(new RegExp('^[ \\t]*' + key + '[ \\t]*:[ \\t]*["\']?([^"\'\\r\\n]*?)["\']?[ \\t]*$', 'mi'));
    const v = m ? m[1].trim() : '';
    return v && v !== 'unknown' ? v : '';
  };
  const folder = read('shared_domain');
  if (folder && typeof connection.shared_domain === 'string' && connection.shared_domain
      && folder.toLowerCase() !== connection.shared_domain.toLowerCase()) {
    return `the repository folder "${folder}", not "${connection.shared_domain}"`;
  }
  const repo = read('shared_repo');
  const mine = mirrorRepoKey(connection);
  if (repo && mine && repo.toLowerCase() !== mine) {
    return `the repository ${repo.replace(/^github:/, '')}, not ${mine.replace(/^github:/, '')}`;
  }
  return null;
}

// Files an operating system drops into any folder it shows. They are never a
// person's work, so they do not make a folder "someone's".
const OS_LITTER = new Set(['.ds_store', 'thumbs.db', 'desktop.ini', '.localized']);
const APP_OWN_TOP_LEVEL = new Set(['.write-lock', '.curator-identity.json']);

/**
 * The first file anywhere under `dir` (relative path, forward slashes), or
 * null when it holds only directories, OS litter and the app's own top-level
 * bookkeeping files (APP_OWN_TOP_LEVEL). A symlink counts as a
 * file (it is never followed). An unreadable directory counts as content:
 * "cannot tell" must refuse, never adopt. Stops at the first hit.
 */
async function firstFileInside(dir, rel = '') {
  let entries;
  try { entries = await readdir(path.join(dir, rel), { withFileTypes: true }); }
  catch { return rel || '.'; }
  for (const entry of entries) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const inner = await firstFileInside(dir, childRel);
      if (inner) return inner;
      continue;
    }
    if (entry.isFile() && OS_LITTER.has(entry.name.toLowerCase())) continue;
    // The Pull route takes the mirror's `.write-lock` (write-registry.js)
    // BEFORE this check runs, so the first Pull always finds it; and
    // `.curator-identity.json` (domain-identity.js) can outlive a domain whose
    // files a Sync removed. Both are the app's own, never a person's.
    if (!rel && entry.isFile() && APP_OWN_TOP_LEVEL.has(entry.name)) continue;
    return childRel;
  }
  return null;
}

/**
 * Ensure the local shared-brain mirror domain exists on disk.
 *
 * Creates the standard Curator domain layout (entities/, concepts/, summaries/,
 * conversations/, raw/, index.md, log.md) with a special CLAUDE.md that:
 *   - Carries YAML frontmatter `readonly: true` (Decision 7) — used by
 *     Phase 4 MCP write tools to refuse direct writes to this domain.
 *   - States clearly in the body that this is a synced shared-brain mirror
 *     and must not be ingested into manually.
 *
 * Idempotent: if CLAUDE.md already exists, returns without modification.
 *
 * @param {string} localDomain     e.g. "shared-cohort"
 * @param {object} connection
 * @param {string} domainsDir      absolute path to domains/ folder
 */
export async function ensureSharedDomainExists(localDomain, connection, domainsDir) {
  // Slug safety
  if (typeof localDomain !== 'string' ||
      !localDomain ||
      localDomain.includes('..') ||
      localDomain.includes('/') ||
      localDomain.includes('\\') ||
      localDomain.startsWith('.')) {
    throw new Error(`ensureSharedDomainExists: invalid local domain slug "${localDomain}"`);
  }

  const base = path.join(domainsDir, localDomain);
  const claudeMdPath = path.join(base, 'CLAUDE.md');
  if (existsSync(claudeMdPath)) {
    // ── ADOPTION IS REFUSED (v3.43.0) ────────────────────────────────────
    //
    // This used to be a bare `return` — "already initialised" — and it was
    // the last gate in front of a DESTRUCTIVE operation. pullCollective's
    // step 7b prunes every .md under entities/, concepts/ and summaries/
    // that the collective did not send, so adopting a domain that is not a
    // mirror empties that user's wiki.
    //
    // The path to it is short and needs no filesystem access: the mirror slug
    // is `shared-<shared_brain_slug>`, and `shared_brain_slug` comes out of an
    // UNSIGNED, base64url invite token that anyone can craft. Send someone an
    // invite naming `shared_brain_slug: "articles"`, wait for their first
    // Pull, and `domains/shared-articles/` is emptied. (Reserving the
    // `shared-` prefix at domain creation — done in this release too — closes
    // the case where the victim owns the name legitimately; this closes the
    // case where they own it because a previous, unrelated brain created it,
    // and the case of any hand-made folder that happens to match.)
    //
    // The marker is the pair this function itself writes: `readonly: true`
    // AND `source: shared-brain` in the frontmatter. Both are required —
    // `readonly` alone is a flag other features may reasonably adopt, and
    // `source` alone does not assert the domain is safe to overwrite.
    let head = '';
    try { head = await readFile(claudeMdPath, 'utf8'); } catch { head = ''; }
    if (!isSharedBrainMirrorClaudeMd(head)) {
      throw new Error(
        `Refusing to get updates into "${localDomain}": that domain already exists on this computer and is ` +
        `NOT a read-only copy of a Shared Brain (its CLAUDE.md carries no "source: shared-brain" + "readonly: true" ` +
        `marker). Getting updates would delete every page in it that the shared wiki does not have. If this really ` +
        `is your own domain, rename it — or ask the brain's admin for an invite whose name does not ` +
        `collide with it.`
      );
    }
    // ── A MIRROR, BUT WHOSE? (v3.65.3) ─────────────────────────────────
    // The marker proves the folder is SOME Shared Brain's mirror, not that
    // it is THIS one's. The mirror name comes from the brain's NAME, so two
    // unrelated cohorts with the same name land on the same folder, and
    // every Pull of one would prune the other's pages and relabel the domain.
    // saveSharedBrain now refuses a second connection with the same slug
    // (connectionClash); this is the other half, for a folder left behind by
    // a brain this install has since left and a different one it joined.
    // Compared ONLY on the fields the marker actually carries — a mirror
    // written before v3.65.3 has no `shared_repo`, and a missing field is
    // "cannot tell", never "mismatch".
    const mismatch = mirrorOwnerMismatch(head, connection);
    if (mismatch) {
      throw new Error(
        `Refusing to get updates into "${localDomain}": that domain is the read-only copy of a DIFFERENT Shared Brain ` +
        `(its CLAUDE.md names ${mismatch}). Getting updates would replace that brain's pages with this one's. ` +
        `Leave the other brain and delete its read-only copy first, or ask this brain's admin for an ` +
        `invite with a different name.`
      );
    }
    return; // a genuine mirror of THIS brain — already initialised
  }

  // ── A FOLDER WITHOUT CLAUDE.md IS NOT AN EMPTY MIRROR (v4.1.2, audit B1) ──
  //
  // The refusal above only ran when CLAUDE.md existed, and the comment there
  // claimed hand-made folders were covered. They were not: a folder named
  // `shared-<slug>` with the user's own pages and NO CLAUDE.md fell through to
  // the creation below, which wrote the mirror marker into it, and step 7b of
  // that same Pull then pruned every page the collective did not send. Proven
  // with a local store: "Pull complete: 1 new … 2 removed", both of the user's
  // pages gone, no trash. The slug still comes from an unsigned invite, and
  // folders adopted from other tools are a stated use case.
  //
  // The only folder this function may initialise is one that holds nothing:
  // absent, or empty directories alone (what an interrupted first creation
  // leaves, because CLAUDE.md is the first FILE written below). Any file —
  // a page, an index.md, a note, anything but OS litter — means the folder is
  // someone's, and a Pull would delete or overwrite it.
  if (existsSync(base)) {
    const found = await firstFileInside(base);
    if (found) {
      throw new Error(
        `Refusing to get updates into "${localDomain}": a folder with that name already exists on this computer ` +
        `and holds files (for example ${found}), but it is not a read-only copy of a Shared Brain (it has no CLAUDE.md). ` +
        `Getting updates would delete or overwrite them. Nothing was changed. If these are your own pages, rename ` +
        `or move that folder, or ask the brain's admin for an invite whose name does not collide with it.`
      );
    }
  }

  await mkdir(path.join(base, 'wiki', 'entities'),  { recursive: true });
  await mkdir(path.join(base, 'wiki', 'concepts'),  { recursive: true });
  await mkdir(path.join(base, 'wiki', 'summaries'), { recursive: true });
  await mkdir(path.join(base, 'conversations'),     { recursive: true });
  await mkdir(path.join(base, 'raw'),               { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  const labelText = (connection.label || localDomain).replace(/\r?\n/g, ' ');

  // CLAUDE.md with readonly frontmatter (Decision 7). MCP write tools in
  // Phase 4 will read this marker and refuse to write to this domain
  // directly. Contributions must originate from the contributor's personal
  // opted-in domain (e.g. connection.local_domains[0]) → DeltaSummary push →
  // synthesis → pull.
  const claudeMd = [
    '---',
    'readonly: true',
    'source: shared-brain',
    `shared_brain_slug: ${connection.shared_brain_slug || 'unknown'}`,
    `shared_domain: ${connection.shared_domain || 'unknown'}`,
    // v3.65.3: which repository this mirror belongs to, so a later Pull can
    // tell this brain's mirror from another brain's (mirrorOwnerMismatch).
    ...(mirrorRepoKey(connection) ? [`shared_repo: ${mirrorRepoKey(connection)}`] : []),
    '---',
    '',
    `# Shared Brain Mirror: ${labelText}`,
    '',
    'This domain is the local read-only copy of a Shared Brain. It is updated by',
    '**Get updates** on this Shared Brain\'s page in the app\'s Team\'s brain — never by adding sources by hand.',
    '',
    '## How to contribute',
    '',
    'To add knowledge to this Shared Brain, edit pages in your **personal opted-in',
    `domain** (configured under this connection: \`${(connection.local_domains || []).join(', ') || '(none yet)'}\`). Then click`,
    '**Send** on this Shared Brain\'s page in Team\'s brain. After the next Combine, your',
    'contributions will appear here on the next Get updates.',
    '',
    'Direct edits to pages in this domain will be **overwritten** on the next update.',
    '',
    '## What lives here',
    '',
    '- `entities/` — named things shared by everyone in this Shared Brain.',
    '- `concepts/` — ideas and frameworks accumulated from all members.',
    '- `summaries/` — per-source summaries with cross-member provenance.',
    '- `index.md`  — catalog of all pages.',
    '- `log.md`    — chronological update history.',
    '',
    `_Created: ${today}._`,
    '',
  ].join('\n');

  await writeFile(claudeMdPath, claudeMd, 'utf8');

  await writeFile(
    path.join(base, 'wiki', 'index.md'),
    `# Wiki Index — ${labelText} (Shared Brain Mirror)\nLast updated: ${today}\n\n| Page | Type | Summary |\n|------|------|---------|`,
    'utf8'
  );
  await writeFile(
    path.join(base, 'wiki', 'log.md'),
    `# Pull Log — ${labelText} (Shared Brain Mirror)\n`,
    'utf8'
  );
}

/**
 * Pull the full collective wiki snapshot for a connection's shared domain
 * into a local read-only mirror.
 *
 * Flow:
 *   1. Validate connection.
 *   2. Compute local mirror domain slug (e.g. "shared-cohort").
 *   3. Ensure the local mirror exists (creates with readonly frontmatter).
 *   4. List all pages in collective/<shared_domain>/wiki/ via adapter.
 *   5. For each page:
 *        - resolveInsideBase() guard against path-traversal in remote paths.
 *        - writePage(localDomain, path, content)  ← reuses existing pipeline:
 *          merge, dedup, frontmatter, link normalisation, backlink injection.
 *   6. For each summary page written: syncSummaryEntities() to ensure
 *      cross-page backlinks are wired.
 *   7. appendLog() with pull stats.
 *   8. patchSharedBrain() to update last_pull_at.
 *
 * @param {object} connection
 * @param {object} [opts]
 * @param {Function} [opts.onProgress]  (stage, message, meta?) => void
 * @param {string}   [opts.domainsDir]  Override domains root (test injection).
 *                                      When set, temporarily overrides
 *                                      process.env.DOMAINS_PATH for the
 *                                      duration of this call so writePage()
 *                                      and friends see the override.
 * @param {Function} [opts.patchFn]     Test injection — overrides patchSharedBrain.
 * @param {Function} [opts.now]         Test injection — returns Date.
 * @returns {Promise<{ ok, created, updated, skipped, local_domain, error? }>}
 */
export async function pullCollective(connection, opts = {}) {
  const onProgress = opts.onProgress || (() => {});
  const patchFn    = opts.patchFn    || patchSharedBrain;
  const nowFn      = opts.now        || (() => new Date());

  // ── 1. Validate connection ─────────────────────────────────────────────
  if (!connection || typeof connection !== 'object') {
    return { ok: false, error: 'pullCollective: connection object is required' };
  }
  if (!connection.enabled) {
    return { ok: false, error: 'pullCollective: connection is disabled' };
  }
  if (typeof connection.shared_brain_slug !== 'string' || !connection.shared_brain_slug) {
    return { ok: false, error: 'pullCollective: connection.shared_brain_slug is required' };
  }
  if (typeof connection.shared_domain !== 'string' || !connection.shared_domain) {
    return { ok: false, error: 'pullCollective: connection.shared_domain is required' };
  }

  // ── 2. Compute local mirror slug ───────────────────────────────────────
  const localDomain = `shared-${connection.shared_brain_slug}`;

  // ── 3. Temporarily override the domains dir if a test wants it ─────────
  // writePage / syncSummaryEntities / appendLog all read getDomainsDir()
  // internally. To support per-fellow test isolation without rewriting those
  // functions, we redirect getDomainsDir for the duration of this call.
  // We use __setDomainsDirOverride (checked BEFORE config) rather than the
  // DOMAINS_PATH env var, because the env var loses to .curator-config.json's
  // domainsPath — which a real install almost always has — so the env-var
  // form was a silent no-op on any configured machine (and broke the tests
  // that relied on it). Production never passes opts.domainsDir, so this stays
  // a no-op there.
  if (opts.domainsDir) {
    __setDomainsDirOverride(opts.domainsDir);
  }

  try {
    const domainsDir = opts.domainsDir || getDomainsDir();

    // ── 4. Ensure mirror domain exists ──────────────────────────────────
    // v3.43.0: this now REFUSES an existing non-mirror domain rather than
    // adopting it (see its docblock). Converted to the {ok:false} shape every
    // other early exit in this function uses, so callers do not have to know
    // that one step throws and the rest return.
    try {
      await ensureSharedDomainExists(localDomain, connection, domainsDir);
    } catch (err) {
      onProgress('warn', err.message);
      return { ok: false, error: err.message, created: 0, updated: 0, skipped: 0, local_domain: localDomain };
    }

    // ── 5. Read all collective pages ────────────────────────────────────
    let adapter;
    try {
      adapter = createStorageAdapter(connection, { onWarn: (msg) => onProgress('warn', msg) });
    } catch (err) {
      return { ok: false, error: `pullCollective: storage adapter init failed: ${err.message}` };
    }

    onProgress('info', 'Fetching the shared wiki’s page list...');
    let pagePaths;
    try {
      pagePaths = await adapter.listPages(connection.shared_domain);
    } catch (err) {
      return { ok: false, error: `pullCollective: listPages failed: ${err.message}` };
    }

    // v3.0.4 (M16): learn when the collective was last synthesised so the
    // connection card can show it ("Pull pulls 0 pages" almost always means
    // "no synthesis has run yet" — invisible to contributors before this).
    // Best-effort: one extra meta read; a failure changes nothing.
    let lastSynthesisAt;
    try {
      const synthState = await adapter.readMeta('state.last-synthesis');
      if (synthState && typeof synthState.at === 'string') {
        lastSynthesisAt = synthState.at;
      }
    } catch { /* no synthesis yet, or meta unreadable — leave undefined */ }
    const synthPatch = lastSynthesisAt !== undefined ? { last_synthesis_at: lastSynthesisAt } : {};

    if (!Array.isArray(pagePaths) || pagePaths.length === 0) {
      onProgress('info', 'The shared wiki is empty — nothing to get. ' +
        (lastSynthesisAt ? '' : 'Nothing has been combined yet — ask your admin to combine after members send.'));
      const pulledAt = nowFn().toISOString();
      patchFn(connection.id, { last_pull_at: pulledAt, ...synthPatch });
      return { ok: true, created: 0, updated: 0, skipped: 0, local_domain: localDomain, last_synthesis_at: lastSynthesisAt || null };
    }

    onProgress('info', `Getting ${pagePaths.length} page${pagePaths.length !== 1 ? 's' : ''}...`);

    // ── 6. Write each page locally ──────────────────────────────────────
    const wikiBase = path.join(domainsDir, localDomain, 'wiki');
    let created = 0;
    let updated = 0;
    let unchanged = 0;
    let skipped = 0;
    const writtenSummaryPaths = [];
    const writtenPaths = [];

    for (let i = 0; i < pagePaths.length; i++) {
      const remotePath = pagePaths[i];
      onProgress('progress', `${remotePath} (${i + 1}/${pagePaths.length})`, {
        current: i + 1, total: pagePaths.length,
      });

      // ── 6a. Security guard — path traversal ─────────────────────────
      // A malicious shared brain could include a page path like
      // "../../etc/passwd" or "../other-domain/wiki/x.md" to escape.
      const safePath = resolveInsideBase(wikiBase, remotePath);
      if (!safePath) {
        console.error(`[pullCollective] SECURITY: refused path "${remotePath}" from shared brain (would escape wiki/)`);
        onProgress('warn', `Skipped suspicious path: ${remotePath}`);
        skipped++;
        continue;
      }

      // ── 6a.2 Security guard — symlink defense ───────────────────────
      // resolveInsideBase rejects ".." but does NOT follow symlinks. So a
      // pre-existing symlink at safePath (planted by another process or
      // a hostile user with filesystem access) could redirect writeFile
      // to a legitimate user file — overwriting e.g. domains/articles/
      // wiki/entities/anthropic.md from the mirror.
      //
      // Use lstat (not stat) to detect the symlink without following it.
      // If safePath exists and IS a symlink, refuse the write. We can do
      // this cheaply because the path is guaranteed inside our domain.
      try {
        const stats = await lstat(safePath);
        if (stats.isSymbolicLink()) {
          console.error(`[pullCollective] SECURITY: refused symlinked path "${remotePath}" — target is a symlink, would follow to an unsafe location`);
          onProgress('warn', `Skipped symlink: ${remotePath}`);
          skipped++;
          continue;
        }
      } catch (err) {
        // ENOENT is fine — file doesn't exist yet, that's the normal "new page" case.
        if (err.code !== 'ENOENT') {
          console.error(`[pullCollective] lstat unexpected error for "${remotePath}": ${err.message}`);
          skipped++;
          continue;
        }
      }

      // ── 6b. Read content ────────────────────────────────────────────
      let content;
      try {
        content = await adapter.readPage(connection.shared_domain, remotePath);
      } catch (err) {
        console.error(`[pullCollective] readPage failed for "${remotePath}": ${err.message}`);
        skipped++;
        continue;
      }
      if (content === null || content === undefined) {
        skipped++;
        continue;
      }

      // ── 6c. Run through the existing writePage pipeline ─────────────
      // This is where v2.5.5 link grounding, Pass A/B/C link normalisation,
      // frontmatter injection, and backlink injection all run. v3.0.3:
      // `replace: true` — the mirror is a MIRROR, not a merge target. The
      // union merge used to resurrect facts the collective had removed
      // (conflict resolution, GDPR revocation) from the stale local copy on
      // every pull, forever. The returned result.status is authoritative
      // ("created"|"updated"|"unchanged") — more accurate than our own
      // existsSync check because writePage may redirect the path via
      // cross-folder dedup.
      let result;
      try {
        result = await writePage(localDomain, remotePath, content, { replace: true, appFile: true });
      } catch (err) {
        console.error(`[pullCollective] writePage failed for "${remotePath}": ${err.message}`);
        skipped++;
        continue;
      }
      if (!result) {
        // writePage returned null (invalid path / no filename)
        skipped++;
        continue;
      }

      if (result.status === 'created') created++;
      else if (result.status === 'updated') updated++;
      else if (result.status === 'unchanged') unchanged++;
      else skipped++;

      writtenPaths.push(result.canonPath);
      if (result.canonPath.startsWith('summaries/')) {
        writtenSummaryPaths.push(result.canonPath);
      }
    }

    // ── 7. syncSummaryEntities for any summary pages ───────────────────
    for (const summaryPath of writtenSummaryPaths) {
      try {
        await syncSummaryEntities(localDomain, summaryPath, writtenPaths);
      } catch (err) {
        console.error(`[pullCollective] syncSummaryEntities failed for "${summaryPath}": ${err.message}`);
      }
    }

    // ── 7b. Prune local pages deleted from the collective (v3.0.3, H8) ──
    // The mirror must not retain pages the collective no longer has — most
    // importantly after a GDPR revocation, where "the revoked content stays
    // on every contributor's machine forever" was a real erasure gap.
    // Guards:
    //   - Only when this pull processed EVERY remote page (skipped === 0):
    //     a page skipped over a read error is still remote — pruning by an
    //     incomplete written-set would delete live content.
    //   - Only .md files inside the three canonical wiki folders; index.md,
    //     log.md and dot-files (e.g. .health-dismissed.jsonl) are untouched.
    //   - The empty-collective case never reaches here (early return above),
    //     so a transient empty listing can't wipe the mirror.
    let pruned = 0;
    if (skipped === 0) {
      const writtenSet = new Set(writtenPaths);
      for (const folder of WIKI_FOLDERS) {
        const folderAbs = path.join(wikiBase, folder);
        if (!existsSync(folderAbs)) continue;
        let entries;
        try { entries = await readdir(folderAbs, { withFileTypes: true }); }
        catch { continue; }
        for (const entry of entries) {
          if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
          const rel = `${folder}/${entry.name}`;
          if (writtenSet.has(rel)) continue;
          try {
            await unlink(path.join(folderAbs, entry.name));
            pruned++;
            onProgress('info', `Removed ${rel} — no longer in the shared wiki.`);
          } catch (err) {
            console.error(`[pullCollective] prune failed for "${rel}": ${err.message}`);
          }
        }
      }
    } else {
      onProgress('warn', `${skipped} page(s) could not be processed this update — skipping stale-page cleanup to be safe.`);
    }

    // ── 8. appendLog ─────────────────────────────────────────────────────
    const today = nowFn().toISOString().slice(0, 10);
    const logMsg = `[${today}] Shared Brain pull from "${connection.label}": ${created} new, ${updated} updated, ${unchanged} unchanged${pruned > 0 ? `, ${pruned} removed` : ''}${skipped > 0 ? `, ${skipped} skipped` : ''}.`;
    try { await appendLog(localDomain, logMsg); }
    catch (err) { console.error(`[pullCollective] appendLog failed: ${err.message}`); }

    // ── 9. Update connection state ───────────────────────────────────────
    const pulledAt = nowFn().toISOString();
    patchFn(connection.id, { last_pull_at: pulledAt, ...synthPatch });

    const summary = `Pull complete: ${created} new, ${updated} updated, ${unchanged} unchanged${pruned > 0 ? `, ${pruned} removed` : ''}${skipped > 0 ? `, ${skipped} skipped` : ''}. Local domain: ${localDomain}`;
    onProgress('done', summary, { created, updated, unchanged, pruned, skipped, local_domain: localDomain });

    return {
      ok: true,
      created,
      updated,
      unchanged,
      pruned,
      skipped,
      local_domain: localDomain,
      last_synthesis_at: lastSynthesisAt || null,
    };

  } finally {
    // Clear the override regardless of success.
    if (opts.domainsDir) {
      __setDomainsDirOverride(null);
    }
  }
}

// ── computePendingPages ────────────────────────────────────────────────────

/**
 * Cheap local count of pages that would be pushed if the user clicked
 * "Push contributions" right now — the same detection pushDomain uses
 * (mtime > last_push_at ∪ pending_retry, minus permanent_skip), but
 * read-only: no LLM, no network, no state change. Powers the navbar
 * pending badge and the connection card (v3.0.4, M14).
 *
 * Read-only connections always return 0 (they cannot push).
 *
 * @param {object} connection   Masked or full connection — no tokens needed.
 * @param {string} [domainsDir] Override for tests; defaults to getDomainsDir().
 * @returns {Promise<number|null>}  null = could not be counted (v3.72.1), never 0
 */
export async function computePendingPages(connection, domainsDir) {
  return (await computePendingBreakdown(connection, domainsDir)).pages;
}

/**
 * v3.72.1: the pending count AND how many of those pages are automatic
 * retries, from ONE pass — `{pages, retry}`.
 *
 * `retry` is a SUBSET of `pages` (F13): findChangedPages already unions the
 * retry queue into the changed set, so a UI that printed "5 ready · 2
 * retrying" was double-counting. It counts only this connection's own
 * domains' retry entries whose page still exists and is not skipped — the
 * pages the push would actually retry — never raw queue keys (a deleted
 * page's stale entry, another domain's key).
 *
 * UNKNOWN IS NOT ZERO (F10). An unreadable `last_push_at` or a domain whose
 * scan throws answers `{pages: null, retry: null}`; the route passes that
 * through and the UI renders "unknown", never "up to date".
 */
export async function computePendingBreakdown(connection, domainsDir) {
  if (!connection || typeof connection !== 'object') return { pages: 0, retry: 0 };
  if (connection.enabled === false) return { pages: 0, retry: 0 };
  if (connection.read_only === true) return { pages: 0, retry: 0 };
  const root = domainsDir || getDomainsDir();
  const sinceDate = connection.last_push_at ? new Date(connection.last_push_at) : null;
  if (sinceDate && isNaN(sinceDate.getTime())) return { pages: null, retry: null };
  let total = 0;
  let retry = 0;
  for (const d of (Array.isArray(connection.local_domains) ? connection.local_domains : [])) {
    if (typeof d !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(d)) continue;
    if (d.toLowerCase().startsWith('shared-')) continue;
    const wikiDir = path.join(root, d, 'wiki');
    if (!existsSync(wikiDir)) continue;
    if (await whyBrainStays(d, root)) continue; // the push refuses it: promise no page of it
    try {
      // v3.43.0: project the connection's domain-qualified queues down to THIS
      // domain's bare page paths — exactly what pushDomain does — so the badge
      // counts the same pages the push would actually attempt. Reading the raw
      // qualified maps here would union another domain's keys into this
      // domain's retry set (they never exist on disk, so findChangedPages drops
      // them) and would stop the skip set matching anything at all, which is
      // the direction that OVER-counts: the badge would promise pages the push
      // then refuses.
      const { ownRetry, ownSkip } = splitQueues(connection, d, wikiDir);
      const skip = new Set(ownSkip);
      const changed = (await findChangedPages(wikiDir, sinceDate, ownRetry)).filter(p => !skip.has(p));
      total += changed.length;
      const changedSet = new Set(changed);
      retry += Object.keys(ownRetry).filter(p => changedSet.has(p)).length;
    } catch {
      // v3.72.1 (F10): was "contribute 0" — a count that could not be taken
      // then read as a measured all-clear.
      return { pages: null, retry: null };
    }
  }
  return { pages: total, retry };
}

// ── listMembers (v3.0.5, Phase 4.3) ────────────────────────────────────────

/**
 * Pure grouping core: turn a contribution listing (as returned by
 * adapter.listContributionsSince) into a per-fellow member summary.
 * Identity comes from the storage-path-derived fellowId (the same trust
 * decision as synthesis, v3.0.3) — payload fields are informational only.
 *
 * @param {Array<{fellowId, submissionId, payload}>} listed
 * @returns {Array<{fellow_id, short_id, submissions, first_contributed_at,
 *                  last_contributed_at, display_name, pages, page_updates}>}
 *   `pages` = distinct delta paths; `page_updates` = every delta. The two
 *   `*_contributed_at` are the payload's own `contributed_at` — what the
 *   contributor's app REPORTED, not a storage-side time; the UI says so.
 */
export function groupMembers(listed) {
  const byFellow = new Map();
  for (const c of (Array.isArray(listed) ? listed : [])) {
    if (!c || typeof c.fellowId !== 'string' || !c.fellowId) continue;
    let m = byFellow.get(c.fellowId);
    if (!m) {
      m = {
        fellow_id: c.fellowId,
        short_id: c.fellowId.replace(/-/g, '').slice(0, 8),
        submissions: 0,
        first_contributed_at: null,
        last_contributed_at: null,
        display_name: null,
        pages: 0,
        page_updates: 0,
        _paths: new Set(),
      };
      byFellow.set(c.fellowId, m);
    }
    m.submissions++;
    const payload = c.payload && typeof c.payload === 'object' ? c.payload : {};
    const t = typeof payload.contributed_at === 'string' ? Date.parse(payload.contributed_at) : NaN;
    if (Number.isFinite(t)) {
      const iso = new Date(t).toISOString();
      if (!m.first_contributed_at || iso < m.first_contributed_at) m.first_contributed_at = iso;
      if (!m.last_contributed_at || iso > m.last_contributed_at) m.last_contributed_at = iso;
    }
    if (typeof payload.fellow_display_name === 'string' && payload.fellow_display_name.trim()) {
      // Informational only (single-line, capped) — the admin can read the raw
      // payloads in the repo anyway; never treat this as identity.
      m.display_name = payload.fellow_display_name.replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
    }
    // v3.72.1 (F8): `pages` is DISTINCT pages — a page re-pushed in three
    // submissions is one page, not three. The raw sum is kept, named for
    // what it is (`page_updates`). A delta with no usable path counts as an
    // update but cannot be deduplicated, so it adds nothing to `pages`.
    const deltas = Array.isArray(payload.deltas) ? payload.deltas : [];
    m.page_updates += deltas.length;
    for (const d of deltas) {
      if (d && typeof d.path === 'string' && d.path) m._paths.add(d.path);
    }
    m.pages = m._paths.size;
  }
  for (const m of byFellow.values()) delete m._paths;
  return [...byFellow.values()].sort((a, b) =>
    String(b.last_contributed_at || '').localeCompare(String(a.last_contributed_at || '')));
}

/**
 * List everyone who has ever contributed to this connection's shared brain —
 * the member directory the admin needs for revocation (a fellow_id was
 * previously undiscoverable from the UI). Read-only; one listing pass over
 * contributions/ (on GitHub this reads each contribution payload — fine at
 * cohort scale, documented in shared-brain-admin.md).
 *
 * @param {object} connection  Full connection (with tokens).
 * @param {object} [opts]      {onWarn} forwarded to the adapter.
 * @returns {Promise<{ok, members?, error?}>}
 */
export async function listMembers(connection, opts = {}) {
  if (!connection || typeof connection !== 'object') {
    return { ok: false, error: 'listMembers: connection object is required' };
  }
  let adapter;
  try {
    adapter = createStorageAdapter(connection, { onWarn: opts.onWarn });
  } catch (err) {
    return { ok: false, error: `listMembers: storage adapter init failed: ${err.message}` };
  }
  let listed;
  try {
    listed = await adapter.listContributionsSince(null);
  } catch (err) {
    return { ok: false, error: `listMembers: could not list contributions: ${err.message}` };
  }
  return { ok: true, members: groupMembers(listed) };
}

// Exposed for testing only
export const __testing = { resolveInsideBase };
