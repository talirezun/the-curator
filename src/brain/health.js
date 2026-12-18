/**
 * src/brain/health.js
 *
 * Wiki Health — structural validation + repair.
 *
 * scanWiki(domain)  → pure scanner. Reads the wiki and returns a report of
 *                     structural issues: broken links, orphans, folder-prefix
 *                     violations, cross-folder duplicates, hyphen variants,
 *                     missing summary→entity backlinks, untidy summary link
 *                     sections (v3.84.0, summaryLinkSections).
 *
 * fixIssue(domain, type, issue?)  → applies a single repair, or all repairs
 *                                   of one type when issue is omitted.
 *
 * This module is the single source of truth used by both the /api/health
 * route and (in the future) the CLI repair scripts.
 */
import { readFile, writeFile, readdir, stat, lstat } from 'fs/promises';
// `rm` is health-undo's: a page is copied for Undo before it is deleted. Kept
// under the name `rm` so every delete site below still reads `await rm(`.
import { withHealthUndo, removeWikiFile as rm } from './health-undo.js';
import { existsSync } from 'fs';
import { createHash } from 'crypto';
import path from 'path';
import {
  wikiPath, injectSingleBacklink, injectRelatedLink, isDomainReadonly,
  tidySummaryLinkSections, dedupRewrittenBullets, fenceRuns,
  SUMMARY_ENTITIES_HEADING, SUMMARY_CONCEPTS_HEADING,
} from './files.js';
import { localDateStamp } from './local-date.js';
// v3.83.0: index.md as DATA. The pure work (parse, canonical-path coverage,
// rebuild composition, descriptions) lives in wiki-index.js; every filesystem
// touch for it stays HERE, behind wikiFile(), like every other Health path.
import {
  parseIndex, buildInventory, indexCoverage, rebuildIndexText, deriveDescription,
} from './wiki-index.js';
import { loadDismissed, filterDismissed } from './health-dismissed.js';
import { writeFileAtomic } from './atomic-write.js';
// The text of a merge that deletes a page. Pure; every read, write and delete stays here.
import { composeMergedPage, findLostLines } from './page-merge.js';
import { makeRetiredLinkRewriter, anchorResolves, withoutCode, replaceOutsideCode } from './health-links.js';
import {
  loadDuplicateChecks, pairKey, openingsHash, pageOpening,
  isSpellingVariant, isMergeableSlug, spellingVariantIndexPairs, acronymIndexPairs, nameRelation,
} from './duplicate-checks.js';
// Path chokepoint — see the comment above the fix handlers below. Imported,
// not re-implemented: this module and wiki-read.js each had their own copy,
// and only one of them ever got hardened (v3.2.0 audit finding H1).
import { resolveInsideWiki } from './wiki-read.js';
import { relPathOf } from './page-path.js';
import { registerIdleCache } from './idle-caches.js';
// The lexical-variant gate, IMPORTED rather than re-implemented (v3.9.1). It
// used to run only in the planner, so `applyBrokenLinkFixes` — which takes its
// plan from the client — applied whatever retarget it was handed. A second
// hand-maintained copy of a safety gate is the v3.2.0 CRITICAL, so this is the
// one implementation, reached from both sides. health-ai.js already imports
// this module, so the cycle is not new: wiki-read.js ↔ health.js has shipped
// the same shape for several releases. Nothing here runs at module scope, and
// `isLexicalVariant` is a hoisted function declaration, so neither entry order
// can observe a partially-initialised binding.
import { isLexicalVariant, buildLinkResolver } from './health-ai.js';

const ARTICLE_PREFIX_RE = /^(the|a|an)-/;
// Honorific prefixes — same set writePage's Pass A and the ingest validator
// recognise. Optional period covers the "dr.-tali-rezun" variant produced
// when the LLM preserves the dot from "Dr." (v3.0.1-beta.2). Stripping this
// in normKey lets the hyphen-variant Health pass detect `dr.-tali-rezun.md`
// and `tali-rezun.md` as the same logical entity and offer a merge.
const HONORIFIC_PREFIX_RE = /^(dr|mr|ms|mrs|prof|professor)\.?-/;

/**
 * `resolveInsideWiki(wikiDir, candidate)` — resolve a relative wiki path
 * against `wikiDir` and refuse anything that escapes that root, returning
 * the absolute path or null. It now lives in ./wiki-read.js and is IMPORTED
 * above; the implementation and its full rationale are documented there.
 *
 * Why it moved (v3.2.0): this module and wiki-read.js each carried an
 * identical, purely LEXICAL copy — `path.resolve` + `path.relative`, no
 * `realpath`, no `lstat`. Both refused a path whose STRING escaped; neither
 * checked what the path POINTED AT. That was reproduced as a read leak in
 * wiki-read.js, but the consequence HERE is strictly worse, because these
 * handlers are destructive: `fixCrossFolderDupe` calls `rm()` on
 * `issue.remove` and `fixHyphenVariant` calls `rm()` on each duplicate.
 * `rm` on a symlinked FILE only unlinks the link, but a symlinked
 * DIRECTORY inside wiki/ (e.g. wiki/concepts → /elsewhere) makes
 * `concepts/victim.md` resolve lexically in-bounds while the syscall lands
 * on a real outside file — deletion, not just disclosure. The same applies
 * to the `writeFileAtomic` calls: atomic-write.js lstats only the FINAL
 * component, so it refuses a symlinked target file but cannot see a
 * symlinked ancestor directory. Both shapes are now refused before any
 * handler touches the filesystem.
 *
 * Hardening context this replaces (v2.5.2+): the in-app Health UI feeds
 * fixIssue with scan-derived paths (always relative, always inside wiki/),
 * but the MCP fix_wiki_issue tool accepts an LLM-crafted issue object — a
 * confused or hostile model can pass `{keep: "...", remove:
 * "../../../tmp/victim"}`. Routing every issue path through this gate before
 * touching the filesystem is the requirement; only the implementation is now
 * shared instead of duplicated.
 *
 * ── WHY `wikiFile()` BELOW EXISTS, AND WHY YOU MUST USE IT ────────────────
 *
 * The sentence above used to read "Every fix handler routes its issue paths
 * through this gate". It was false when it was written, and it had been
 * false since v2.5.2. THREE destructive handlers built their paths with a
 * bare `path.join(wikiDir, folder, slug + '.md')` and never called the gate
 * at all — `fixSemanticDuplicate` (which `rm()`s a file), `fixOrphanLink`
 * and `applyOrphanRescue` (which both write into one). A fourth,
 * `previewSemanticDuplicateMerge`, took `keepFolder` straight from the
 * request body with no validation whatsoever, so a plain `"../../.."`
 * returned the contents of an arbitrary file to the caller — no symlink
 * required. All four were reproduced end-to-end before this fix.
 *
 * That is the lesson, not the four bugs: a rule enforced by "every handler
 * remembers to call the gate" decays silently, and a docblock asserting the
 * rule holds is what stops the next reviewer from checking. So the rule is
 * now structural instead of remembered:
 *
 *   `wikiFile(wikiDir, ...segments)` is the ONLY way this module turns a
 *   wiki-relative path into an absolute one. There is no remaining
 *   `path.join(wikiDir, …)` in this file.
 *
 * WHAT THE GUARD ENFORCES, AND WHAT IT DOES NOT
 *
 * Read the second list as carefully as the first. Two earlier drafts of this
 * comment overclaimed and were both falsified within a day: "every fix
 * handler routes its issue paths through this gate" (false for four years,
 * three handlers), then "a handler cannot now forget the gate" (defeated by
 * `const base = wikiDir;` + concatenation, and again by a bare reassignment
 * `if (!full) full = issue.sourceFile;`). A confident sentence here is what
 * stops the next reviewer from checking, which is the whole failure mode this
 * module's history is made of. So: limits are stated, not implied.
 *
 * ENFORCED — `scripts/test-wiki-page.js` §8c fails the build when health.js:
 *   • calls `resolveInsideWiki` anywhere but inside `wikiFile`;
 *   • gains a second `path.join`, or builds a path with `path.resolve`;
 *   • passes an inline expression to a filesystem call instead of a name;
 *   • BINDS a name that reaches a filesystem call to anything other than a
 *     complete `wikiFile()` / `wikiPath()` call — checked across every
 *     binding form: declaration, bare reassignment, compound assignment
 *     (`+=`, `||=`, `??=`), destructuring (declared or assigned), `for…of`,
 *     `catch` parameter and function parameter. A prefix is not enough:
 *     `wikiFile(…) || issue.path` and `cond ? wikiFile(…) : issue.path` are
 *     both rejected, because every branch must be a producer;
 *   • uses a binding shape the checker does not recognise — unknown shapes
 *     fail rather than being silently permitted, which is the property the
 *     two earlier drafts lacked;
 *   • binds a filesystem primitive to another name, or uses `import()`;
 *   • adds an export, or an AUTO_FIXABLE type, with no escape test.
 *
 * NOT ENFORCED — known, accepted limits:
 *   • It is NAME-SCOPED, not scope-aware: there is no JS parser in this
 *     repo's dependencies. It cannot distinguish a path named `x` from an
 *     unrelated local named `x` in another function. It is sound only because
 *     it refuses names that are bound to both — so the residual cost is a
 *     FALSE POSITIVE (a correctly-gated new handler that reuses an existing
 *     name fails the build and must rename), never a false negative. That is
 *     why the helper in `fixOrphanLink` binds `abs` and not `p`.
 *   • It is SYNTACTIC and covers ONE file. It cannot prove containment in
 *     general, and it says nothing about what another module does with a path
 *     it is handed — which is why calls into `files.js` (`injectRelatedLink`,
 *     `injectSingleBacklink`) are in the checked set: their ARGUMENT is
 *     verified here, their behaviour is not.
 *   • It cannot see through indirection it has not been told about. The
 *     allow-list permits exactly one helper (`at()`), whose body is pinned by
 *     a separate assertion so it cannot be widened by redefinition.
 *
 * Twenty-six bypass shapes were written against it and all twenty-six fail
 * the suite; the last two found (`|| fallback` and a ternary) came from
 * attacking the fix rather than re-running the one shape that was reported,
 * and one negative result should never be read as "the guard is tight".
 *
 * The independent proof is §8b, which is behavioural rather than syntactic:
 * real symlinks, real syscalls, and a byte-level snapshot of every file
 * outside the wiki across every export. §8b and §8c fail for entirely
 * different reasons, which is the property that actually matters.
 */

/**
 * Resolve `segments` (a wiki-relative path, one segment per argument)
 * against `wikiDir`, or return null if the result is not provably inside
 * the wiki — lexically OR physically. The single path constructor for this
 * module; see the block comment above.
 *
 * Returns null (never throws) so callers keep the "silent no-op on invalid
 * input" behaviour every fix handler already had.
 */
function wikiFile(wikiDir, ...segments) {
  for (const s of segments) {
    if (typeof s !== 'string' || s === '') return null;
  }
  return resolveInsideWiki(wikiDir, segments.join('/'));
}

// ── Shared helpers (mirror those in files.js / repair-wiki.js) ──────────────

function extractBulletsFromSection(content, sectionName) {
  const lines = content.split('\n');
  const bullets = [];
  let inSection = false;
  const re = new RegExp(`^##\\s+${sectionName}\\s*$`, 'i');
  for (const line of lines) {
    if (re.test(line))                 { inSection = true;  continue; }
    if (inSection && /^##/.test(line)) { inSection = false; }
    if (inSection && line.startsWith('- ')) bullets.push(line);
  }
  return bullets;
}

/**
 * The `.md` filenames directly inside `wiki/<folder>` — the scan's page
 * inventory for one canonical folder.
 *
 * Takes `(wikiDir, folder)` rather than a pre-joined directory so the only
 * path construction happens through `wikiFile` (see the block comment
 * above). If the folder itself is a symlink pointing outside the wiki, this
 * returns [] instead of listing whatever is over there.
 *
 * That last point is v3.2.0 audit finding M4, and it is why the app used to
 * contradict itself: with `wiki/summaries` symlinked out, `scanWiki` listed
 * the outside pages and reported issues about them, while `getWikiPage`
 * refused to open them and every Health fix silently no-opped
 * (`{fixed: 0, total: 0}`) because the fix handlers that DID call the gate
 * got null. The scan and the reader now agree on the same rule: a path that
 * is not provably inside the wiki is not a page of this wiki.
 *
 * An individual symlinked FILE is filtered the same way — allowed when it
 * points back inside the wiki (a legitimate in-wiki alias), refused when it
 * escapes or dangles.
 */
export async function listMd(wikiDir, folder) {
  const dir = wikiFile(wikiDir, folder);
  if (!dir) return [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const out = [];
    for (const e of entries) {
      if (!e.name.endsWith('.md')) continue;
      if (e.isDirectory()) continue;                  // a *directory* named x.md is not a page
      if (e.isSymbolicLink() && !wikiFile(wikiDir, folder, e.name)) continue;
      out.push(e.name);
    }
    return out;
  } catch { return []; }
}

/** One name in two folders, hyphens aside: the scan's test, and the fix's check of a claim. */
function crossFolderKey(file) {
  return file.replace(/-/g, '').toLowerCase();
}

// "Inside code" has ONE meaning for the scan, the repairs and a merge (health-links.js
// `codeSegments`: fences, indented blocks and inline spans): a link there is an
// example, so it is neither counted nor rewritten.
const withoutFences = withoutCode;
const replaceOutsideFences = replaceOutsideCode;

/** A scan row, or a request, naming a file under a dot-folder is not ours to edit. */
const inDotFolder = (rel) => typeof rel === 'string' && rel.split(/[\\/]/).some((seg) => seg.startsWith('.'));

function normKey(slug) {
  return slug
    .replace(HONORIFIC_PREFIX_RE, '')   // dr.-tali-rezun → tali-rezun
    .replace(ARTICLE_PREFIX_RE, '')      // the-curtain → curtain
    .replace(/-/g, '')                   // collapse remaining hyphens
    .toLowerCase();
}

/**
 * Every `.md` file under `rootDir` (or every file ending in `ext`: a merge also
 * walks `.canvas`), recursively — the working set for the
 * domain-wide link rewrites (`fixSemanticDuplicate`, `applyBrokenLinkFixes`)
 * and for the read-only counters.
 *
 * Two containment properties, both load-bearing because callers WRITE to
 * and DELETE the paths this returns:
 *
 *   • Directories are descended only when the dirent is a real directory.
 *     A symlinked directory is never followed, so every directory reached
 *     is physically inside `rootDir` and cycles are impossible. (This was
 *     already true — `Dirent.isDirectory()` is false for a symlink — but it
 *     was incidental; it is now the stated contract.)
 *
 *   • Because of that, the only entry that can escape is a symlinked LEAF,
 *     so only symlinked leaves pay for a containment check. A symlink
 *     resolving back inside the wiki is kept; one escaping or dangling is
 *     dropped, matching `listMd` and `getWikiPage`.
 *
 * `path.join(dir, e.name)` here is NOT a gate bypass: `dir` is already a
 * verified-contained absolute path (it came from `rootDir` or from a real
 * subdirectory of one), and the escaping shape — the symlinked leaf — is
 * the one explicitly checked.
 */
export async function walkMdFiles(rootDir, ext = '.md') {
  const out = [];
  async function walk(dir) {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      // A dot-folder (.obsidian, .trash, .git) belongs to another tool: not a page,
      // not scanned, and never rewritten by a repair or a merge.
      if (e.isDirectory()) { if (!e.name.startsWith('.')) await walk(full); continue; }
      if (!e.name.endsWith(ext)) continue;
      if (e.isSymbolicLink()) {
        const rel = path.relative(rootDir, full);
        if (!wikiFile(rootDir, ...rel.split(path.sep))) continue;
      }
      out.push(full);
    }
  }
  if (existsSync(rootDir)) await walk(rootDir);
  return out;
}

// ── Scan cache (v3.57.0) ─────────────────────────────────────────────────────
//
// WHY. Measured on an isolated copy of the maintainer's real 3,445-page
// `articles` wiki: `scanWiki` reads every page and took 733 ms. The Domains
// view re-runs it on every mount and every domain switch, so an UNCHANGED
// wiki was paying full price on every repeat visit.
//
// THE SHAPE IS logDateCache's (files.js), NOT A NEW ONE. That cache keys one
// file's parsed answer on its own mtime+size so a cache MISS is provably the
// exact original code path with nothing removed, and there is no
// invalidation logic to get wrong — a changed file changes its stat, which
// changes the signature, which misses. This is the same idea widened from
// one file to a whole tree: `computeWikiSignature` hashes `relpath:mtimeNs:
// size` for every file `scanWikiUncached` actually reads, sorted so file
// order never matters, and the hash IS the cache key's second half.
//
// WHAT THE SIGNATURE MUST COVER, AND WHY IT IS BUILT FROM TWO SOURCES.
// `scanWikiUncached`'s content-scan loop reads every file `walkMdFiles`
// returns (recursive, symlink-safe) except the two literal root files
// `index.md`/`log.md`, whose CONTENT is never read (see the `continue` in
// that loop) — so they cannot affect the report and are excluded here to
// avoid invalidating the cache on a change that could never change the
// answer. Separately, `counts.entities/concepts/summaries` come from
// `listMd('entities'|'concepts'|'summaries')`, which resolves each canonical
// folder through `wikiFile` and lists ITS resolved target — normally the
// same files `walkMdFiles` already found, but not when a canonical folder
// is itself a symlink: `walkMdFiles`'s `e.isDirectory()` check is false for
// a symlinked directory, so it never descends into one (the module-level
// comment above `walkMdFiles` states this is deliberate), while `listMd`
// resolves the symlink and lists what it points at. Skipping the `listMd`
// pass would silently miss changes behind a symlinked canonical folder — a
// stale cache HIT on a wiki that no longer matches its own report. Both
// passes are UNIONED into one absolute-path Set before stating, so the
// common (no-symlink) case stats each file exactly once.
//
// `.health-dismissed.jsonl` is read by `loadDismissed` and is not a `.md`
// file, so it is stated explicitly; its ABSENCE is itself a distinct,
// hashed value (not skipped) so the first dismissal ever written — which
// creates the file — is a signature change, not a silent hit.
//
// v3.83.0: `index.md` IS now read — the `indexDrift` check parses it — so it
// is stated explicitly too (absence hashed, like the dismissal store). Without
// it, an index rebuild (which writes ONLY index.md) would leave the cached
// "N pages missing" on screen and the fix would look broken. `log.md` is
// still never read by the scan and stays out.
//
// BOUND. `healthScanCache` holds at most HEALTH_SCAN_CACHE_MAX domains
// (keyed by resolved wiki directory, not domain name, so a renamed-then-
// recreated domain never reuses a stale slot by accident) with simple LRU:
// a hit moves its entry to the end (Map preserves insertion order), and an
// insert past the bound evicts the OLDEST (first-iterated) entry. This is a
// pure cache — nothing correctness-bearing depends on WHICH stale entry is
// evicted first, only that the bound holds.
//
// MUTATION SAFETY. Nothing in this codebase mutates a `scanWiki` report in
// place today (`fixIssue`'s bulk path reassigns `issues` to a NEW filtered
// array via `.filter`, never touching `report[type]`; the MCP tool spreads
// fields into a new object and `enforceSizeLimit` reassigns trimmed fields
// to new sliced arrays — verified by reading every call site). But a cache
// entry surviving across HTTP requests is exactly the kind of shared state
// where "nothing does today" is not a promise the code enforces, so a cache
// HIT returns `structuredClone(entry.result)` and a cache WRITE stores
// `structuredClone(report)` — the cache and every caller are always looking
// at their own copy, in both directions, regardless of what either does to
// it afterwards.
//
// CONCURRENCY. Two overlapping scans of the same domain race to `.set()` the
// same key with (presumably) the same signature and equal-by-value results;
// last-writer-wins on an immutable value is harmless, so no lock is taken.
const HEALTH_SCAN_CACHE_MAX = 8;
const healthScanCache = new Map(); // wikiDir → { signature, result }
// v4.20.0 (F67): released after 15 minutes without a scan (src/brain/idle-caches.js);
// a clear only makes the next scan read the wiki again.
const touchHealthScanCache = registerIdleCache('health-scan', {
  size: () => healthScanCache.size,
  clear: () => healthScanCache.clear(),
});

/**
 * A cheap signature for everything `scanWikiUncached(domain)` reads, so a
 * repeat scan of an unchanged wiki can be recognised as unchanged without
 * re-reading a single page. See the block comment above for what is covered
 * and why. Returns a sha1 hex digest — cache-key strength, not cryptographic
 * strength; sha1 is faster and this is never exposed or compared against
 * attacker-controlled input.
 *
 * WHY THIS IS TWO PLAIN LOOPS AND NOT A `Set` PIPED THROUGH `Promise.all`.
 * §8c below (H1, "the containment gate is unbypassable by construction")
 * requires that every path reaching `stat` be a bare identifier whose OWN
 * declaration is a direct `wikiFile(...)` / `wikiPath(...)` call, or a
 * `for (const NAME of walkMdFiles(...))` loop variable — a name bound as a
 * callback PARAMETER (e.g. `.map(async (abs) => stat(abs))`) is refused
 * regardless of where the value actually came from, because the guard is
 * syntactic, not a real dataflow analysis, and a bound parameter list is not
 * one of the shapes it trusts. So this stays sequential and uses exactly the
 * two shapes the rest of the module already uses for the same reason: a
 * `for...of` over `walkMdFiles(wikiDir)` (named `full`, like every other
 * such loop here), and a `wikiFile(wikiDir, folder, name)` call assigned
 * straight into a freshly-declared `abs` (like `fixOrphanLink`'s `at()`).
 * Measured cost of staying sequential is reported in the WP4 final report.
 */
async function computeWikiSignature(wikiDir) {
  // `seen` is bookkeeping only — never itself passed to a filesystem call —
  // so entities/concepts/summaries files that `walkMdFiles` already found
  // (the common, non-symlinked case) are stated once, not twice.
  const seen = new Map(); // absolute path → "relpath:mtimeNs:size"

  // Pass 1 — the exact file set `scanWikiUncached`'s content-scan loop reads.
  // `index.md`/`log.md` are excluded: that loop explicitly skips their
  // CONTENT (see the `continue` there), so a change to either can never
  // change the report, and hashing them would only cause cache misses that
  // buy nothing.
  //
  // Fired CONCURRENTLY (measured on the maintainer's real 3,447-page
  // `articles` wiki: sequential `stat` of every file cost ~150-180ms —
  // itself over this cache's own ~150ms worthwhile-it budget; concurrent
  // dispatch brought the SAME work down to ~25-36ms). Each iteration is a
  // no-argument async IIFE
  // closing over `full` rather than taking it as a parameter, specifically
  // so §8c's provenance check still sees `stat(full, …)` as using the SAME
  // `for (const full of walkMdFiles(...))`-bound name every other loop in
  // this module already uses — an arrow-function PARAMETER named `full`
  // would instead be a `param` binding, which the guard refuses unless the
  // parameter is literally named `wikiDir`/`rootDir`/`dir` (see the
  // docblock above this function). `seen.set(...)` from many settled
  // closures is safe without a lock: JS is single-threaded, so there is no
  // interleaving inside one `Map.set` call, only between them.
  const allFiles = await walkMdFiles(wikiDir);
  const pass1 = [];
  for (const full of allFiles) {
    pass1.push((async () => {
      const rel = relPathOf(wikiDir, full);
      if (rel === 'index.md' || rel === 'log.md') return;
      let st = null;
      try { st = await stat(full, { bigint: true }); } catch { st = null; }
      // A file gone between listing and stat is simply omitted — the NEXT
      // scan (uncached, since this listing is already stale) will see it
      // missing from `walkMdFiles`, and the report will already reflect
      // that.
      if (st) seen.set(full, `${rel}:${st.mtimeNs}:${st.size}`);
    })());
  }
  await Promise.all(pass1);

  // Pass 2 — `counts.entities/concepts/summaries` come from `listMd`, which
  // resolves each canonical folder through `wikiFile` and lists what THAT
  // resolves to. Identical to pass 1's files UNLESS a canonical folder is
  // itself a symlink: `walkMdFiles`'s `e.isDirectory()` check is false for a
  // symlinked directory (see the comment above `walkMdFiles`), so it never
  // descends into one, while `listMd` follows it. Skipping this pass
  // outright would silently miss changes behind a symlinked canonical
  // folder — a stale cache HIT on a wiki that no longer matches its own
  // report.
  //
  // But the FULL per-file `listMd` + `wikiFile` walk is expensive — each
  // `wikiFile` call re-derives `wikiDir`'s realpath from scratch
  // (`resolveInsideWiki` → `isPhysicallyInside`, both synchronous syscalls),
  // and measured at ~3,450 calls that cost ~107ms even though EVERY file
  // was already in `seen` from pass 1 on an ordinary (non-symlinked) wiki —
  // three quarters of this whole cache's cost, spent re-confirming files it
  // already knew about. So each folder gets ONE cheap `lstat` first: a real
  // directory is what `walkMdFiles` already handles (and handles MORE
  // thoroughly — it recurses into nested subfolders `listMd` does not), so
  // the expensive per-file path only runs for the folder that is ACTUALLY a
  // symlink, which on every wiki this cache has been measured against is
  // zero of the three.
  for (const folder of ['entities', 'concepts', 'summaries']) {
    const folderAbs = wikiFile(wikiDir, folder);
    let folderIsSymlink = false;
    if (folderAbs) {
      try { folderIsSymlink = (await lstat(folderAbs)).isSymbolicLink(); }
      catch { folderIsSymlink = false; }
    }
    if (!folderIsSymlink) continue;
    for (const name of await listMd(wikiDir, folder)) {
      const abs = wikiFile(wikiDir, folder, name);
      if (!abs || seen.has(abs)) continue;
      let st = null;
      try { st = await stat(abs, { bigint: true }); } catch { st = null; }
      if (st) {
        const rel = relPathOf(wikiDir, abs);
        seen.set(abs, `${rel}:${st.mtimeNs}:${st.size}`);
      }
    }
  }

  const lines = [...seen.values()];

  // `.health-dismissed.jsonl` is read by `loadDismissed` and is not a `.md`
  // file, so neither pass above sees it — stated explicitly. Its ABSENCE is
  // itself a distinct, hashed value (never just skipped), so the first
  // dismissal ever written — which creates the file — is a signature
  // change, not a silent hit.
  const dismissedAbs = wikiFile(wikiDir, '.health-dismissed.jsonl');
  let dSt = null;
  if (dismissedAbs) {
    try { dSt = await stat(dismissedAbs, { bigint: true }); } catch { dSt = null; }
  }
  lines.push(`.health-dismissed.jsonl:${dSt ? `${dSt.mtimeNs}:${dSt.size}` : 'absent'}`);

  // index.md — read by the scan's indexDrift check (v3.83.0). Pass 1 skips it
  // by name, so it is stated here, once. Absent and unreadable (a symlink out
  // of the wiki, refused by wikiFile) are distinct hashed values.
  const indexAbs = wikiFile(wikiDir, 'index.md');
  let iSt = null;
  if (indexAbs) {
    try { iSt = await stat(indexAbs, { bigint: true }); } catch { iSt = null; }
  }
  lines.push(`index.md:${!indexAbs ? 'unreadable' : iSt ? `${iSt.mtimeNs}:${iSt.size}` : 'absent'}`);

  lines.sort();
  return createHash('sha1').update(lines.join('\n')).digest('hex');
}

function cacheGet(wikiDir, signature) {
  touchHealthScanCache();
  const entry = healthScanCache.get(wikiDir);
  if (!entry || entry.signature !== signature) return null;
  // Touch for LRU: delete + re-set moves it to the end of Map's iteration
  // order, which is what `cacheSet`'s eviction reads as "oldest".
  healthScanCache.delete(wikiDir);
  healthScanCache.set(wikiDir, entry);
  return entry.result;
}

function cacheSet(wikiDir, signature, result) {
  touchHealthScanCache();
  if (!healthScanCache.has(wikiDir) && healthScanCache.size >= HEALTH_SCAN_CACHE_MAX) {
    const oldest = healthScanCache.keys().next().value;
    healthScanCache.delete(oldest);
  }
  healthScanCache.set(wikiDir, { signature, result: structuredClone(result) });
}

// No test-only export to clear this cache: unlike `logDateCache`
// (files.js), which several suites share a process with and therefore do
// need a reset, this cache is exercised only by
// scripts/test-health-scan-cache.js, and that suite gives every scenario
// its own never-before-scanned temp wiki directory — a fresh cache key by
// construction — rather than reusing one domain across cases and needing to
// clear it. Adding an export here would also mean adding it to
// scripts/test-wiki-page.js §8c's pinned export-surface enumeration, a file
// this change does not otherwise need to touch.

// ── Scanner ─────────────────────────────────────────────────────────────────

/**
 * The actual scan. Always fresh — no cache lookup here, so a direct call
 * (from a test, or from `scanWiki` on a miss) is never surprised by stale
 * data. `scanWiki` below is the cached, public entry point; everything in
 * this module and every other caller should use THAT, not this.
 */
async function scanWikiUncached(domain) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) {
    throw new Error(`No wiki found for domain: ${domain}`);
  }

  const entityFiles  = await listMd(wikiDir, 'entities');
  const conceptFiles = await listMd(wikiDir, 'concepts');
  const summaryFiles = await listMd(wikiDir, 'summaries');

  // v3.83.0 — does index.md list every page? (CONTRACT §3.2). One read + parse
  // of index.md; no page body is read for it.
  const indexCheck = await checkIndexDrift(wikiDir, entityFiles, conceptFiles, summaryFiles);

  // Slug sets (bare filename without .md)
  const entitySlugs  = new Set(entityFiles.map(f => f.slice(0, -3)));
  const conceptSlugs = new Set(conceptFiles.map(f => f.slice(0, -3)));
  const summarySlugs = new Set(summaryFiles.map(f => f.slice(0, -3)));

  // Prefix-tolerant lookup for broken-link suggestions
  const allSlugsMap = new Map(); // normKey → { folder: null|'summaries', slug }
  for (const f of entityFiles)  allSlugsMap.set(normKey(f.slice(0,-3)), { folder: null, slug: f.slice(0,-3) });
  for (const f of conceptFiles) {
    const k = normKey(f.slice(0,-3));
    if (!allSlugsMap.has(k))    allSlugsMap.set(k, { folder: null, slug: f.slice(0,-3) });
  }
  for (const f of summaryFiles) {
    const k = normKey(f.slice(0,-3));
    if (!allSlugsMap.has(k))    allSlugsMap.set(k, { folder: 'summaries', slug: f.slice(0,-3) });
  }

  // Incoming-link map: target slug → Set of source file paths (relative to wikiDir)
  const incomingLinks = new Map();

  const brokenLinks = [];
  const folderPrefixLinks = [];
  const summaryLinkSections = [];

  const allFiles = await walkMdFiles(wikiDir);

  for (const full of allFiles) {
    const relPath = relPathOf(wikiDir, full);
    if (relPath === 'index.md' || relPath === 'log.md') continue;

    const content = await readFile(full, 'utf8');
    const links = [...withoutFences(content).matchAll(/\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g)];

    // v3.84.0 — summaryLinkSections: would the deterministic tidy change this
    // summary's two link sections? Uses the content this loop already read and
    // the slug sets built above, so it costs no extra I/O. Top-level summaries
    // only (the folder listing's set), the same pages the fix can address.
    if (relPath.startsWith('summaries/') && relPath.indexOf('/', 10) === -1 && summarySlugs.has(relPath.slice(10, -3))) {
      const tidy = tidySummaryLinkSections(content, { entitySlugs, conceptSlugs });
      if (tidy.changed) {
        summaryLinkSections.push({
          summary: relPath,
          duplicateLines: tidy.stats.duplicateLines,
          conceptsToMove: tidy.stats.conceptsToMove,
          entitiesToMove: tidy.stats.entitiesToMove,
          sampleConcepts: tidy.stats.sampleConcepts,
          sampleEntities: tidy.stats.sampleEntities,
        });
      }
    }

    for (const m of links) {
      // In a table an alias is written `[[x\|alias]]`: the backslash belongs to the pipe.
      const raw = (m[2] ? m[1].replace(/\\$/, '') : m[1]).trim();

      // Folder-prefix violations (entities/ or concepts/ — summaries/ is intentional).
      // `concepts/x` beside an `entities/x` is not one: the bare name would reach the entity.
      if (raw.startsWith('entities/')
        || (raw.startsWith('concepts/') && !entitySlugs.has(raw.slice(9)))) {
        folderPrefixLinks.push({ sourceFile: relPath, linkText: raw });
      }

      // Resolve the link's target slug (for incoming-link tracking + broken detection)
      let targetSlug;
      let exists = false;

      if (raw.includes('/')) {
        // e.g. "summaries/foo" or "entities/bar"
        const [folder, slug] = raw.split('/');
        targetSlug = slug;
        if (folder === 'summaries' && summarySlugs.has(slug)) exists = true;
        else if (folder === 'entities' && entitySlugs.has(slug)) exists = true;
        else if (folder === 'concepts' && conceptSlugs.has(slug)) exists = true;
      } else {
        targetSlug = raw;
        if (entitySlugs.has(raw) || conceptSlugs.has(raw)) exists = true;
      }

      if (exists) {
        if (!incomingLinks.has(targetSlug)) incomingLinks.set(targetSlug, new Set());
        incomingLinks.get(targetSlug).add(relPath);
      } else {
        // Try suggestion via prefix-tolerant match
        const hit = allSlugsMap.get(normKey(raw.replace(/^[^/]+\//, '')));
        let suggestedTarget = null;
        if (hit) {
          suggestedTarget = hit.folder ? `${hit.folder}/${hit.slug}` : hit.slug;
          if (suggestedTarget === raw) suggestedTarget = null;
        }
        brokenLinks.push({ sourceFile: relPath, linkText: raw, suggestedTarget });
      }
    }
  }

  // Orphans: entity/concept pages with zero incoming links
  const orphans = [];
  for (const f of entityFiles) {
    const slug = f.slice(0, -3);
    if (!incomingLinks.has(slug)) orphans.push({ path: `entities/${f}`, type: 'entity', slug });
  }
  for (const f of conceptFiles) {
    const slug = f.slice(0, -3);
    if (!incomingLinks.has(slug)) orphans.push({ path: `concepts/${f}`, type: 'concept', slug });
  }

  // Cross-folder duplicates (concepts/X + entities/X where X matches hyphen-normalised)
  const entityNormMap = new Map();
  for (const f of entityFiles) entityNormMap.set(crossFolderKey(f), f);
  const crossFolderDupes = [];
  for (const cf of conceptFiles) {
    const norm = crossFolderKey(cf);
    const match = entityNormMap.get(norm);
    if (match) {
      crossFolderDupes.push({ keep: `entities/${match}`, remove: `concepts/${cf}` });
    }
  }

  // Hyphen variants within entities/ — groups slugs that normalise to the same
  // key. Uses the shared normKey() (v3.0.1-beta.2: strips honorific prefix too)
  // so "dr.-tali-rezun", "dr-tali-rezun", "talirezun", and "tali-rezun" all
  // collapse to "talirezun" and surface as one variant group.
  const hyphenVariants = [];
  // One pass, grouped by key: the old pairwise loop recomputed normKey for every
  // (i, j), O(n²) — 7.6 s of one uninterrupted block on 9,500 entities. Groups come
  // out in the order of their first member and members in file order, exactly as the
  // pairwise loop produced them (pinned by scripts/test-health-large-wiki.js).
  const variantGroups = new Map(); // normKey → stems, file order
  for (const f of entityFiles) {
    const stem = f.slice(0, -3);
    const key = normKey(stem);
    const group = variantGroups.get(key);
    if (group) group.push(stem); else variantGroups.set(key, [stem]);
  }
  for (const group of variantGroups.values()) {
    if (group.length > 1) {
      // Canonical selection (v3.0.1-beta.3): prefer slugs without an
      // honorific prefix (dr.-tali-rezun → tali-rezun); among the rest,
      // prefer the form with the most hyphens (wiki convention favors
      // readable "tali-rezun" over "talirezun"); then shortest.
      const canonical = group.slice().sort((a, b) => {
        const hasHon = (s) => HONORIFIC_PREFIX_RE.test(s) ? 1 : 0;
        const diffHon = hasHon(a) - hasHon(b);
        if (diffHon !== 0) return diffHon;       // no-honorific first
        const hy = (s) => (s.match(/-/g) || []).length;
        const diff = hy(b) - hy(a);
        return diff !== 0 ? diff : a.length - b.length;
      })[0];
      hyphenVariants.push({ files: group, suggestedSlug: canonical });
    }
  }

  // Missing backlinks: summary mentions entity X (in Entities Mentioned, or —
  // v3.84.0 — in Concepts Introduced or Referenced, which is where concept
  // pages now live and which injectSummaryBacklinks now reads too), but X's
  // Related section has no [[summaries/summarySlug]]
  const missingBacklinks = [];
  // The first file in listing order whose name, hyphens and case aside, is the key:
  // what the old per-bullet walk over every entity and concept found, in one lookup.
  const dashlessIndex = (files) => {
    const m = new Map();
    for (const f of files) { const k = f.replace(/-/g, '').toLowerCase(); if (!m.has(k)) m.set(k, f); }
    return m;
  };
  const entityDashless = dashlessIndex(entityFiles);
  const conceptDashless = dashlessIndex(conceptFiles);
  const relatedLinksOf = new Map(); // targetRel → Set of Related link texts, or null
  for (const sf of summaryFiles) {
    const summarySlug = sf.slice(0, -3);
    const summaryAbs = wikiFile(wikiDir, 'summaries', sf);
    if (!summaryAbs) continue;
    const summaryContent = await readFile(summaryAbs, 'utf8');
    const entityBullets = [
      ...extractBulletsFromSection(summaryContent, SUMMARY_ENTITIES_HEADING),
      ...extractBulletsFromSection(summaryContent, SUMMARY_CONCEPTS_HEADING),
    ];
    const seenTargets = new Set();
    for (const bullet of entityBullets) {
      const m = bullet.match(/\[\[([^\]]+)\]\]/);
      if (!m) continue;
      let name = m[1].trim();
      if (name.includes('/')) name = name.split('/').pop();

      // Resolve to a file (try entities/ first, then concepts/, hyphen-normalised)
      let targetRel = null;
      if (entitySlugs.has(name))      targetRel = `entities/${name}.md`;
      else if (conceptSlugs.has(name)) targetRel = `concepts/${name}.md`;
      else {
        const norm = name.replace(/-/g, '').toLowerCase() + '.md';
        if (entityDashless.has(norm)) targetRel = `entities/${entityDashless.get(norm)}`;
        else if (conceptDashless.has(norm)) targetRel = `concepts/${conceptDashless.get(norm)}`;
      }
      if (!targetRel) continue; // broken link — handled separately
      // One row per (summary, page) even when both sections list it.
      if (seenTargets.has(targetRel)) continue;
      seenTargets.add(targetRel);

      // Each page's Related links are read once per scan, not once per summary
      // naming it (a page named by 300 summaries was read 300 times).
      let relatedLinks = relatedLinksOf.get(targetRel);
      if (relatedLinks === undefined) {
        const targetAbs = wikiFile(wikiDir, targetRel);
        if (!targetAbs) { relatedLinksOf.set(targetRel, null); continue; }
        const targetContent = await readFile(targetAbs, 'utf8');
        relatedLinks = new Set();
        for (const b of extractBulletsFromSection(targetContent, 'Related')) {
          const lm = b.match(/\[\[([^\]]+)\]\]/);
          if (lm) relatedLinks.add(lm[1].trim());
        }
        relatedLinksOf.set(targetRel, relatedLinks);
      }
      if (relatedLinks === null) continue;
      const hasBacklink = relatedLinks.has(`summaries/${summarySlug}`);
      if (!hasBacklink) {
        missingBacklinks.push({ summary: `summaries/${sf}`, entity: targetRel, summarySlug });
      }
    }
  }

  // Apply persistent dismissals (v2.5.1+). Issues the user has previously
  // skipped don't re-surface in the scan. The total dismissed count surfaces
  // in `counts.dismissed` so the UI can show "12 dismissed".
  const { keys: dismissedKeys } = await loadDismissed(domain);

  const filterTypes = [
    ['brokenLinks',       brokenLinks],
    ['orphans',           orphans],
    ['folderPrefixLinks', folderPrefixLinks],
    ['crossFolderDupes',  crossFolderDupes],
    ['hyphenVariants',    hyphenVariants],
    ['missingBacklinks',  missingBacklinks],
  ];
  let totalDismissed = 0;
  const filtered = {};
  for (const [type, issues] of filterTypes) {
    const r = filterDismissed(issues, type, dismissedKeys);
    filtered[type] = r.kept;
    totalDismissed += r.dismissed;
  }

  return {
    domain,
    scannedAt: new Date().toISOString(),
    counts: {
      entities: entityFiles.length,
      concepts: conceptFiles.length,
      summaries: summaryFiles.length,
      dismissed: totalDismissed,
      ...indexCheck.counts,
    },
    brokenLinks:       filtered.brokenLinks,
    orphans:           filtered.orphans,
    folderPrefixLinks: filtered.folderPrefixLinks,
    crossFolderDupes:  filtered.crossFolderDupes,
    hyphenVariants:    filtered.hyphenVariants,
    missingBacklinks:  filtered.missingBacklinks,
    // NOT auto-fixable, NOT dismissible: one row, rebuilt by the user through
    // the plan/apply routes (planIndexRebuild / applyIndexRebuild below).
    indexDrift:        indexCheck.indexDrift,
    // v3.84.0 — AUTO-FIXABLE, NOT dismissible (a fix row, not review-only):
    // one row per summary whose link sections the tidy would change.
    summaryLinkSections,
  };
}

// ── index.md coverage and rebuild (v3.83.0) ─────────────────────────────────

const INDEX_SAMPLE_MAX = 10;

/**
 * Read index.md through the gate. `{ unreadable: true }` when wikiFile refuses
 * it (a symlink that leaves the wiki, or a dangling one) or it is not a
 * readable file; `{ text: null }` when it does not exist.
 */
async function readIndexFile(wikiDir) {
  const indexAbs = wikiFile(wikiDir, 'index.md');
  if (!indexAbs) return { unreadable: true, text: null };
  let text = null;
  try {
    text = await readFile(indexAbs, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return { unreadable: false, text: null };
    return { unreadable: true, text: null };
  }
  return { unreadable: false, text };
}

/** missing + stale + duplicates + repointable — the ONE predicate for drift,
 *  shared by the scan row and the plan's `nothingToDo` so they never disagree. */
function driftTotal(cov) {
  return cov.missing.length + cov.stale.length + cov.duplicates.length + cov.repointable.length;
}

/**
 * The scan's indexDrift row (CONTRACT §3.2), from the three listings the scan
 * already made. Type-cell-only differences never raise a row. The read-only
 * mirror override is applied in scanWiki (it depends on CLAUDE.md, which the
 * cache signature does not cover).
 */
async function checkIndexDrift(wikiDir, entityFiles, conceptFiles, summaryFiles) {
  const state = await readIndexFile(wikiDir);
  if (state.unreadable) return { indexDrift: [], counts: { indexCheck: 'unreadable' } };
  const inventory = buildInventory({ entities: entityFiles, concepts: conceptFiles, summaries: summaryFiles });
  const parsed = parseIndex(state.text ?? '');
  const cov = indexCoverage(parsed, inventory);
  const counts = { indexRows: parsed.rows.length };
  if (driftTotal(cov) === 0) return { indexDrift: [], counts };
  const missingByFolder = { entities: 0, concepts: 0, summaries: 0 };
  for (const p of cov.missing) missingByFolder[p.slice(0, p.indexOf('/'))]++;
  return {
    counts,
    indexDrift: [{
      missing: cov.missing.length,
      missingByFolder,
      stale: cov.stale.length,
      duplicates: cov.duplicates.length,
      repointable: cov.repointable.length,
      unlinkable: cov.unlinkable.length,
      unaddressable: cov.unaddressable.length,
      indexExists: state.text !== null,
      indexBytes: state.text === null ? 0 : Buffer.byteLength(state.text, 'utf8'),
      sampleMissing: cov.missing.slice(0, INDEX_SAMPLE_MAX),
      sampleStale: cov.stale.slice(0, INDEX_SAMPLE_MAX).map(r => '[[' + r.target + ']]'),
    }],
  };
}

/**
 * A read-only Shared Brain mirror's index.md is the creation stub and is never
 * maintained (pull writes only the three page folders), so the check would be
 * permanently red with no possible fix: it is skipped there.
 */
async function applyMirrorIndexCheck(domain, report) {
  let readonly = false;
  try { readonly = await isDomainReadonly(domain); } catch { readonly = false; }
  if (!readonly) return report;
  report.indexDrift = [];
  // v3.84.0: a mirror is read-only — nothing there can be tidied, so no row.
  report.summaryLinkSections = [];
  if (report.counts) {
    delete report.counts.indexRows;
    report.counts.indexCheck = 'mirror';
  }
  return report;
}

/** INDEX_UNREADABLE — thrown, never a silent fallback to an empty index. */
function indexUnreadableError() {
  const err = new Error('index.md cannot be read safely: it is a symlink that leaves the wiki, or not a readable file. Nothing was read or written. Replace it with a regular file inside the wiki, then try again.');
  err.code = 'INDEX_UNREADABLE';
  return err;
}

/**
 * Compose the rebuild from disk. READ-ONLY. Reads index.md, the three folder
 * listings, and the body of each MISSING page only (for its description). The
 * rebuilt text is returned for applyIndexRebuild; the plan never sends it.
 */
async function composeIndexRebuild(wikiDir, opts) {
  const state = await readIndexFile(wikiDir);
  if (state.unreadable) throw indexUnreadableError();
  const inventory = buildInventory({
    entities: await listMd(wikiDir, 'entities'),
    concepts: await listMd(wikiDir, 'concepts'),
    summaries: await listMd(wikiDir, 'summaries'),
  });
  const cov = indexCoverage(parseIndex(state.text ?? ''), inventory);
  const derived = new Map();
  for (const rel of cov.missing) {
    const folder = rel.slice(0, rel.indexOf('/'));
    const name = rel.slice(rel.indexOf('/') + 1);
    const pageAbs = wikiFile(wikiDir, folder, name);
    let content = null;
    if (pageAbs) {
      try { content = await readFile(pageAbs, 'utf8'); } catch { content = null; }
    }
    derived.set(rel, content === null ? '' : deriveDescription(content, rel));
  }
  const today = (opts && opts.today) || localDateStamp();
  const displayName = (opts && opts.displayName) || undefined;
  const rebuilt = rebuildIndexText(state.text, inventory, derived, { today, displayName });
  // basis: the index as it is NOW + the rebuild with its date blanked, so a
  // preview at 23:59 applied at 00:01 is not stale, but any page or index
  // change is.
  const dateless = rebuilt.text.replace(/^Last updated:.*$/m, 'Last updated:');
  const basis = createHash('sha256')
    .update(state.text === null ? 'absent' : 'present\n' + state.text)
    .update('\0')
    .update(dateless)
    .digest('hex');
  return {
    basis,
    nothingToDo: driftTotal(cov) === 0,
    summary: rebuilt.summary,
    samples: rebuilt.samples,
    text: rebuilt.text,
  };
}

/**
 * Plan an index.md rebuild (CONTRACT §3.3). READ-ONLY — writes nothing and
 * never calls an LLM. Throws {code:'INDEX_UNREADABLE'} when an existing
 * index.md is a symlink out of the wiki. opts: { displayName, today }
 * @returns {Promise<{ basis: string, nothingToDo: boolean, summary: object, samples: object }>}
 */
export async function planIndexRebuild(domain, opts = {}) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) throw new Error(`No wiki found for domain: ${domain}`);
  const plan = await composeIndexRebuild(wikiDir, opts);
  return { basis: plan.basis, nothingToDo: plan.nothingToDo, summary: plan.summary, samples: plan.samples };
}

/**
 * Apply an index.md rebuild. RE-PLANS from disk and writes only when the fresh
 * basis equals the caller's — the caller never supplies index text, so the
 * server only ever writes what it composed itself. Throws
 * {code:'INDEX_PLAN_STALE'} on a mismatch, with nothing written. The caller
 * holds the domain's write lock (the route does).
 * @returns {Promise<{ written: boolean, summary: object }>}
 */
export async function applyIndexRebuild(domain, basis, opts = {}) {
  return withHealthUndo(domain, { kind: 'indexRebuild', title: () => 'Rebuilt the page list (index.md)' },
    () => applyIndexRebuildNow(domain, basis, opts));
}

async function applyIndexRebuildNow(domain, basis, opts) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) throw new Error(`No wiki found for domain: ${domain}`);
  const plan = await composeIndexRebuild(wikiDir, opts);
  if (typeof basis !== 'string' || basis !== plan.basis) {
    const err = new Error('The wiki changed after this preview, so nothing was written. Preview the rebuild again.');
    err.code = 'INDEX_PLAN_STALE';
    throw err;
  }
  if (plan.nothingToDo) return { written: false, summary: plan.summary };
  const indexOut = wikiFile(wikiDir, 'index.md');
  if (!indexOut) throw indexUnreadableError();
  await writeFileAtomic(indexOut, plan.text, 'utf8');
  return { written: true, summary: plan.summary };
}

/**
 * Scan a domain's wiki and return a structured issue report. Pure — no
 * writes. This is the cached, public entry point (see the "Scan cache"
 * section above `scanWikiUncached`) — every caller in this codebase should
 * use this, not `scanWikiUncached` directly.
 *
 * `scannedAt` on the returned report is honest about WHEN the wiki was last
 * actually read: a cache hit returns the `scannedAt` of the scan that
 * produced it, not the time of this call, because the whole point of a hit
 * is that nothing has changed since. A cache miss stamps the current time,
 * same as before this cache existed.
 *
 * `opts.noCache` bypasses the cache in both directions — it neither reads
 * nor writes it — for a caller that needs a guaranteed-fresh read without
 * disturbing what a subsequent normal call would see. No caller in this
 * codebase currently needs it (every write path changes at least one file's
 * mtime, which changes the signature, which already forces a miss on the
 * next scan) — it exists because a future one may, and "the bypass didn't
 * exist yet" is a worse reason to add unsafe code than "add the bypass".
 */
export async function scanWiki(domain, opts = {}) {
  const { noCache = false } = opts;
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) {
    throw new Error(`No wiki found for domain: ${domain}`);
  }

  if (noCache) return applyMirrorIndexCheck(domain, await scanWikiUncached(domain));

  const signature = await computeWikiSignature(wikiDir);
  const hit = cacheGet(wikiDir, signature);
  if (hit) return applyMirrorIndexCheck(domain, structuredClone(hit));

  const report = await scanWikiUncached(domain);
  cacheSet(wikiDir, signature, report);
  // After cacheSet (which stores its own clone): the mirror override never
  // reaches the cache, so a readonly flag that flips is seen on the next scan.
  return applyMirrorIndexCheck(domain, report);
}

// ── Fix handlers ────────────────────────────────────────────────────────────

/**
 * Auto-fixable issue types. Orphans are always review-only. brokenLinks are
 * auto-fixable per-issue only when a `suggestedTarget` is present; issues
 * without a suggestion fall through as review-only in the UI.
 */
export const AUTO_FIXABLE = new Set([
  'brokenLinks',
  'folderPrefixLinks',
  'crossFolderDupes',
  'hyphenVariants',
  'missingBacklinks',
  // orphanLink is a pseudo-type (v2.4.4+) — never emitted by scanWiki; only
  // used to route a POST /fix that carries an AI orphan suggestion through
  // fixOrphanLink. Keeps the "only fixIssue() writes" invariant intact.
  'orphanLink',
  // semanticDupe is a pseudo-type (v2.4.5+) — never emitted by scanWiki;
  // routes AI-approved semantic-duplicate merges through fixSemanticDuplicate.
  // DESTRUCTIVE: merges + rewrites links across the domain + deletes a file.
  // Phase 3 scan is a separate opt-in flow; see scanSemanticDuplicates in
  // health-ai.js.
  'semanticDupe',
  // v3.84.0 — deterministic, free, link-preserving (hard-guarded) tidy of a
  // summary's two link sections. Same class as folderPrefixLinks: one page,
  // rewritten in place, reversible from version history, nothing deleted.
  'summaryLinkSections',
]);

/**
 * The on-disk page inventory, in the exact shapes a `[[wikilink]]` uses.
 *
 * `valid` is the set of legal link targets — a bare entity/concept slug, or
 * `summaries/<slug>`. The three raw slug lists come back too, because
 * `applyBrokenLinkFixes` also needs them to rebuild the deterministic resolver.
 *
 * Built from the gated `listMd`, and shared by `fixBrokenLink` and
 * `applyBrokenLinkFixes` so "does this page exist" has ONE definition. Both
 * used to derive it separately and only one of them checked at all.
 */
async function buildTargetInventory(wikiDir) {
  const listSlugs = async (folder) => (await listMd(wikiDir, folder)).map(f => f.slice(0, -3));
  const [ents, cons, sums] = await Promise.all([listSlugs('entities'), listSlugs('concepts'), listSlugs('summaries')]);
  return { ents, cons, sums, valid: new Set([...ents, ...cons, ...sums.map(s => `summaries/${s}`)]) };
}

/**
 * Retarget one broken `[[link]]` to `issue.suggestedTarget`.
 *
 * `issue` is NOT necessarily scan-emitted: the MCP `fix_wiki_issue` tool hands
 * this an object composed by an LLM. Until v3.9.1 the only check was
 * `if (!issue.suggestedTarget)` — a truthiness test — so a model could retarget
 * links wiki-wide to a page that does not exist, manufacturing the very defect
 * the tool exists to repair. The target must now name a real page.
 *
 * It deliberately does NOT run `isLexicalVariant`. A scan-emitted
 * `suggestedTarget` comes from the scanner's own hyphen/prefix normalisation,
 * which legitimately produces pairs the lexical gate refuses (`[[e-mail]]` →
 * `email` scores Jaccard 0 — no shared token). The gate guards the AI planner's
 * free-form guesses; this path's targets are already deterministic.
 *
 * `validTargets` is an optional prebuilt inventory so the fix-all loop does not
 * re-read the three folders once per issue.
 *
 * RETURNS `{ ok, reason }`, NOT a bare boolean — see the REFUSAL REASONS block
 * above `fixIssue`. The existence check this release added was correct and its
 * signal was not: `false` for "you invented a page that does not exist" was
 * indistinguishable from `false` for "there was nothing left to change", and
 * the MCP rendered both as "the issue may already have been resolved" — telling
 * a model the wiki was fine while the broken link was still on disk.
 */
async function fixBrokenLink(wikiDir, issue, validTargets = null) {
  if (!issue.suggestedTarget) return { ok: false, reason: 'no-suggested-target' };
  const known = validTargets || (await buildTargetInventory(wikiDir)).valid;
  const wanted = String(issue.suggestedTarget).replace(/^(entities|concepts)\//, '');
  if (!known.has(wanted)) return { ok: false, reason: 'target-not-found' };
  if (inDotFolder(issue.sourceFile)) return { ok: false, reason: 'source-file-not-found' };
  const full = wikiFile(wikiDir, issue.sourceFile);
  if (!full || !existsSync(full)) return { ok: false, reason: 'source-file-not-found' };
  const before = await readFile(full, 'utf8');
  const esc = issue.linkText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Allow whitespace inside [[ ... ]] — the scanner trims linkText but the source
  // file may have `[[ Cline]]` or `[[Cline ]]` with stray spaces from LLM output.
  const re = new RegExp(`\\[\\[\\s*${esc}\\s*(\\\\?\\|[^\\]]+)?\\]\\]`, 'g');
  const rewritten = replaceOutsideFences(before, re, (_m, alias) => `[[${issue.suggestedTarget}${alias || ''}]]`);
  // The ONE reason that genuinely means "already resolved": the target exists,
  // the source file exists, and the link is simply not in it any more.
  if (rewritten === before) return { ok: false, reason: 'link-not-present' };
  // v3.84.0: a retarget can turn `- [[old]]` into a copy of an existing
  // `- [[new]]` — drop only the line the rewrite turned into a copy.
  const after = dedupRewrittenBullets(before, rewritten);
  await writeFileAtomic(full, after, 'utf8');
  return { ok: true, reason: null };
}

async function fixFolderPrefixLink(wikiDir, issue) {
  if (inDotFolder(issue.sourceFile)) return false;
  const full = wikiFile(wikiDir, issue.sourceFile);
  if (!full || !existsSync(full)) return false;
  let content = await readFile(full, 'utf8');
  const before = content;
  // `[[concepts/x]]` stays when an entity x exists: the bare `[[x]]` would reach it.
  const entityNames = new Set((await listMd(wikiDir, 'entities')).map((f) => f.slice(0, -3)));
  content = replaceOutsideFences(content, /\[\[(entities|concepts)\/([^\]|#\n]+?)(\|[^\]]+)?\]\]/g,
    (m0, folder, slug, alias) => (folder === 'concepts' && entityNames.has(slug.trim()) ? m0 : `[[${slug}${alias || ''}]]`));
  // v3.84.0: `- [[concepts/rag]]` beside `- [[rag]]` becomes a copy — drop it.
  content = dedupRewrittenBullets(before, content);
  if (content !== before) await writeFileAtomic(full, content, 'utf8');
  return content !== before;
}

/**
 * Split a scan-emitted wiki reference (`entities/foo.md`) into its folder and
 * slug. Structural validation only — exactly two segments, a canonical
 * folder, a `.md` suffix, and a slug that cannot escape or corrupt a
 * generated regex.
 *
 * Deliberately NOT character-class validated: `entities/petar-urdešić.md` and
 * `entities/snežana-ilić.md` exist in real user wikis today, and an
 * ASCII-only slug rule here would silently refuse to repoint their links
 * while the merge still deleted the file — the exact failure this whole
 * change exists to remove. The slug never becomes a path in
 * `repointInboundLinks` (it is regex-escaped into a pattern), so character
 * restrictions would buy nothing; the caller still builds every real path
 * through `wikiFile()`.
 *
 * @returns {{folder: string, slug: string}|null}
 */
function splitWikiRef(rel) {
  if (typeof rel !== 'string') return null;
  const parts = rel.split('/');
  if (parts.length !== 2) return null;
  const folder = parts[0];
  const file = parts[1];
  if (folder !== 'entities' && folder !== 'concepts' && folder !== 'summaries') return null;
  if (!file.endsWith('.md')) return null;
  const slug = file.slice(0, -3);
  if (!slug || slug.length > 200) return null;
  if (slug === '.' || slug === '..' || slug.includes('\\')) return null;
  // A newline or a link delimiter could never appear in a real `[[wikilink]]`
  // and would produce a nonsense pattern.
  if (/[\r\n\[\]|]/.test(slug)) return null;
  return { folder, slug };
}

/**
 * Repoint every inbound `[[wikilink]]` that targets a page about to be
 * DELETED, so a merge never leaves a dangling link behind.
 *
 * ── WHY THIS IS SHARED, AND WHY THERE IS A TEST THAT COUNTS `rm(` SITES ──
 *
 * Three handlers in this module delete a page after merging it into another:
 * `fixCrossFolderDupe`, `fixHyphenVariant` and `fixSemanticDuplicate`. Until
 * this function existed, only the third repointed links — it carried its own
 * inline copy of this logic ("Step 3"), and the other two simply deleted the
 * file. Measured consequences on real fixtures (all via the real `scanWiki`):
 *
 *   • hyphen variant `dr-tali-rezun` → `tali-rezun`: every `[[dr-tali-rezun]]`
 *     dangled. Reported live by a user as Health going 5 issues → 50.
 *   • cross-folder `concepts/google` → `entities/google` (slug UNCHANGED):
 *     bare `[[google]]` still resolved, but `[[concepts/google]]` did not —
 *     2 new broken links.
 *   • cross-folder `concepts/e-mail` → `entities/email`: `crossFolderDupes`
 *     matches on the hyphen-NORMALISED key, so the slug can change too —
 *     3 new broken links, including the bare form.
 *
 * Both handlers are in `AUTO_FIXABLE` and in `fixAllSafe`'s TYPES, so the
 * "Fix N safe issues" button — labelled as free, local, structural repair —
 * was orphaning links.
 *
 * The defect is not three bugs, it is ONE SHAPE: a guard that lives inside
 * one of several siblings that all perform the same destructive act. That is
 * the shape that produced this module's v3.2.0 CRITICAL (four handlers, one
 * containment gate), and copying "Step 3" into the other two would have
 * reproduced it exactly — three hand-maintained copies instead of two.
 *
 * So the rule is enforced mechanically, not remembered:
 * `scripts/test-health-merge-links.js` enumerates EVERY `await rm(` in this
 * file by brace-matching its enclosing function, and fails the build unless
 * that function calls `repointInboundLinks(` at an earlier offset. A new
 * page-deleting handler that forgets to repoint cannot ship.
 *
 * LIMIT, stated rather than implied: this makes the omission unshippable, not
 * syntactically impossible. `rm` is still called by the handlers, not by this
 * function, because moving it here would mean passing an absolute path as a
 * parameter — and `test-wiki-page.js` §8c's provenance classifier only
 * accepts a path parameter named in its VERIFIED_PARAMS set. Trading a
 * working containment guard for a marginally stronger locality guard is a bad
 * exchange; the enumeration test covers the same ground.
 *
 * @param {string} wikiDir
 * @param {Array<{folder: string, slug: string}>} retired — pages being deleted
 * @param {string} keepSlug   — the surviving page's slug
 * @param {string} keepFolder — the surviving page's folder
 * @returns {Promise<number>} number of files rewritten
 */
async function repointInboundLinks(wikiDir, retired, keepSlug, keepFolder) {
  const none = { files: 0, links: 0, anchors: 0, anchorsUnresolved: 0 };
  const allFiles = await walkMdFiles(wikiDir);
  const existing = new Set(allFiles.map((x) => relPathOf(wikiDir, x)));
  const rewriter = retiredLinkRewriter(retired, keepSlug, keepFolder, { existing, wikiDir });
  if (!rewriter) return none;

  // Pages that are about to be unlinked are skipped: writing them would be an
  // atomic temp-file + rename immediately before an `rm`.
  const doomed = [];
  for (const r of retired) {
    if (!r || typeof r.folder !== 'string' || typeof r.slug !== 'string') continue;
    const doomedAbs = wikiFile(wikiDir, r.folder, `${r.slug}.md`);
    if (doomedAbs) doomed.push(doomedAbs);
  }

  const out = { ...none };
  const anchors = [];
  for (const full of allFiles) {
    const rel = relPathOf(wikiDir, full);
    if (rel === 'index.md' || rel === 'log.md') continue;
    if (doomed.some((d) => path.resolve(d) === path.resolve(full))) continue;
    const content = await readFile(full, 'utf8');
    const result = rewriter.apply(content, rel);
    out.links += result.links;
    anchors.push(...result.anchors);
    if (result.text !== content) {
      await writeFileAtomic(full, result.text, 'utf8');
      out.files++;
    }
  }
  // An Obsidian canvas names pages by path ("file": "entities/x.md") and its text
  // cards hold links: both would point at nothing once the page is gone.
  const canvasFiles = await walkMdFiles(wikiDir, '.canvas');
  for (const full of canvasFiles) {
    const content = await readFile(full, 'utf8');
    const result = rewriter.applyCanvas(content, relPathOf(wikiDir, full));
    out.links += result.links;
    anchors.push(...result.anchors);
    if (result.text !== content) {
      await writeFileAtomic(full, result.text, 'utf8');
      out.files++;
    }
  }
  // A heading or block on the deleted page is now under `## Merged from` on the kept
  // one; an anchor the kept page shows nothing for is counted, not guessed at.
  out.anchors = anchors.length;
  if (anchors.length) {
    const keptAbs = wikiFile(wikiDir, keepFolder, `${keepSlug}.md`);
    let keptText = '';
    try { keptText = keptAbs ? await readFile(keptAbs, 'utf8') : ''; } catch { keptText = ''; }
    out.anchorsUnresolved = anchors.filter((x) => !anchorResolves(keptText, x)).length;
  }
  return out;
}

/**
 * What a merge does to the text of every page that links to a retired page: the
 * one definition, used by `repointInboundLinks` on disk and by the preview on
 * the kept page, because the kept page goes through it too (a page often links
 * to its own duplicate). Null when there is nothing to rewrite.
 */
function retiredLinkRewriter(retired, keepSlug, keepFolder, ctx = {}) {
  // Which forms, and which links count as naming the deleted page: health-links.js.
  // A retired page whose slug equals the survivor's (concepts/google → entities/google)
  // still has its folder-prefixed and path forms repointed; a bare [[google]] already
  // reaches the kept page.
  //
  // ── WHY THE PADDING ALLOWANCE IS LOAD-BEARING, NOT TIDINESS ───────────
  // scanWiki's own link scan does `m[1].trim()` (see the brokenLinks loop),
  // so `[[ dr-tali-rezun ]]` is a LIVE inbound link as far as the user's
  // Health report is concerned. Without the padding the repoint simply did not
  // see it, and the page was deleted anyway: measured on the single-type
  // `hyphenVariants` path, broken links went 1 -> 2. health-links.js allows
  // whitespace EXCEPT a newline, precisely what the scanner can see.
  //
  // Wiki convention (CLAUDE.md): links carry no folder prefix EXCEPT
  // summaries, which live in a subfolder Obsidian needs for routing. Rewriting
  // `[[concepts/google]]` to bare `[[google]]` therefore also clears the
  // folder-prefix violation the old link carried.
  return makeRetiredLinkRewriter({
    retired, keepSlug, keepFolder,
    existing: ctx.existing || null,
    wikiDir: ctx.wikiDir,
    fenceRuns,
    // v3.84.0: after a merge, `- [[old]]` and `- [[keep]]` on one page become
    // two copies of `- [[keep]]` — the rewritten copy goes.
    dedup: dedupRewrittenBullets,
  });
}

/**
 * The kept page's text after a merge, with the cross-check's answer. Every
 * deleting merge and the preview go through this, so what the preview shows is
 * what Merge writes. `lost` non-empty means: do not delete anything.
 */
function composeMerge(keepContent, removeContent, keepRef, removeRef) {
  const sourceLabel = keepRef.slug === removeRef.slug
    ? `${removeRef.folder}/${removeRef.slug}`
    : removeRef.slug;
  const merged = composeMergedPage(keepContent, removeContent, { sourceLabel, keepFolder: keepRef.folder });
  return { merged, lost: findLostLines(keepContent, removeContent, merged) };
}

/**
 * Do these two names reach one file? On a case-insensitive disk `Foo.md` and
 * `foo.md` do, and a keep that is a link to the remove does too: deleting
 * "the duplicate" would then delete the only copy. `lstat` on the remove side
 * lets a link that merely points AT the kept page be removed as before, because
 * `rm` only unlinks it.
 */
async function isSameFile(wikiDir, keepRel, removeRel) {
  const keepAbs = wikiFile(wikiDir, keepRel);
  const removeAbs = wikiFile(wikiDir, removeRel);
  if (!keepAbs || !removeAbs) return false;
  const a = await stat(keepAbs);
  const b = await lstat(removeAbs);
  return a.ino === b.ino && a.dev === b.dev;
}

// Refusals, not failures: nothing was written and nothing was deleted.
const MERGE_WOULD_LOSE_TEXT = 'merge-would-lose-text';
const MERGE_SAME_FILE = 'merge-same-file';
const MERGE_PAGE_MISSING = 'merge-page-missing';
const MERGE_NAME_INVALID = 'merge-name-invalid';

/**
 * The request names pages the scan's own rule does not relate. These two types
 * carry no preview and no basis, and `issue` comes from a browser or a model, so
 * the relation is checked here, on every call, rather than trusted: the scan's
 * rule is the only thing that makes either delete safe to run unasked. Refused
 * before any file is read, so nothing is written or deleted.
 */
export const MERGE_NOT_RELATED = 'merge-not-related';
export const MERGE_NOT_RELATED_MESSAGE = 'These pages are not two spellings of one name, so nothing was merged or deleted. Run the check again and use what it lists.';

async function fixCrossFolderDupe(wikiDir, issue) {
  // Folder + slug are needed to repoint inbound links before the delete.
  // The scan always emits `entities/<file>.md` + `concepts/<file>.md`; either way
  // round is the same pair, and a summary is never one (summaries/openai is a page
  // about a source, not a second openai).
  const keepRef = splitWikiRef(issue && issue.keep);
  const removeRef = splitWikiRef(issue && issue.remove);
  if (!keepRef || !removeRef) return { ok: false, reason: MERGE_NOT_RELATED };
  const folders = [keepRef.folder, removeRef.folder].sort().join('+');
  if (folders !== 'concepts+entities'
    || crossFolderKey(`${keepRef.slug}.md`) !== crossFolderKey(`${removeRef.slug}.md`)) {
    return { ok: false, reason: MERGE_NOT_RELATED };
  }

  const keepPath = wikiFile(wikiDir, issue.keep);
  const removePath = wikiFile(wikiDir, issue.remove);
  if (!keepPath || !removePath) return { ok: false, reason: MERGE_NOT_RELATED };
  if (!existsSync(keepPath) || !existsSync(removePath)) return { ok: false, reason: MERGE_PAGE_MISSING };

  if (await isSameFile(wikiDir, issue.keep, issue.remove)) return { ok: false, reason: MERGE_SAME_FILE };

  const keepContent   = await readFile(keepPath, 'utf8');
  const removeContent = await readFile(removePath, 'utf8');

  // The kept page is the base and `type` follows its folder.
  const { merged, lost } = composeMerge(keepContent, removeContent, keepRef, removeRef);
  if (lost.length) return { ok: false, reason: MERGE_WOULD_LOSE_TEXT };

  // Persist the merged body FIRST: repointInboundLinks rewrites files on
  // disk, so a later write of in-memory content would clobber the kept page's
  // own repointed links.
  await writeFileAtomic(keepPath, merged, 'utf8');
  // The slug is often UNCHANGED here (concepts/google → entities/google), but
  // the folder-prefixed form `[[concepts/google]]` still dangles once the
  // concepts file is gone — measured, 2 broken links. And because
  // crossFolderDupes matches on the hyphen-NORMALISED key, the slug CAN
  // change (concepts/e-mail → entities/email), which breaks the bare form
  // too — measured, 3 broken links. Both cases are repointed here.
  const links = await repointInboundLinks(wikiDir, [removeRef], keepRef.slug, keepRef.folder);
  await rm(removePath);
  return { ok: true, links };
}

async function fixHyphenVariant(wikiDir, issue) {
  // Every name must be a variant of the kept one by the scan's own rule, checked
  // before anything is read: one stranger in the list refuses the whole request.
  // isMergeableSlug is the one test of a name that can merge (it used to be a private
  // regex here, so a group with `č` or `_` in a name reported fixed and did nothing);
  // `wikiFile` is the final chokepoint on the path.
  const canonical = issue && issue.suggestedSlug;
  const files = issue && issue.files;
  if (typeof canonical !== 'string' || !isMergeableSlug(canonical)
    || !Array.isArray(files) || files.length === 0
    || !files.every((s) => typeof s === 'string' && normKey(s) === normKey(canonical))) {
    return { ok: false, reason: MERGE_NOT_RELATED };
  }
  const canonPath = wikiFile(wikiDir, 'entities', `${canonical}.md`);
  if (!canonPath) return { ok: false, reason: MERGE_NOT_RELATED };
  if (!existsSync(canonPath)) return { ok: false, reason: MERGE_PAGE_MISSING };

  let canonContent = await readFile(canonPath, 'utf8');
  const retiredSlugs = [];
  const canonRef = { folder: 'entities', slug: canonical };
  const refused = [];
  for (const slug of new Set(files)) {
    if (slug === canonical) continue;
    if (!isMergeableSlug(slug)) { refused.push({ slug, reason: MERGE_NAME_INVALID }); continue; }
    const dupPath = wikiFile(wikiDir, 'entities', `${slug}.md`);
    if (!dupPath) { refused.push({ slug, reason: MERGE_NAME_INVALID }); continue; }
    if (!existsSync(dupPath)) continue;
    if (await isSameFile(wikiDir, `entities/${canonical}.md`, `entities/${slug}.md`)) { refused.push({ slug, reason: MERGE_SAME_FILE }); continue; }
    const dupContent = await readFile(dupPath, 'utf8');
    const { merged, lost } = composeMerge(canonContent, dupContent, canonRef, { folder: 'entities', slug });
    // A refused variant stays on disk and is offered again by the next scan.
    if (lost.length) { refused.push({ slug, reason: MERGE_WOULD_LOSE_TEXT }); continue; }
    canonContent = merged;
    retiredSlugs.push(slug);
  }
  if (retiredSlugs.length === 0) {
    return refused.length
      ? { ok: false, reason: refused[0].reason, refused }
      : { ok: false, reason: MERGE_PAGE_MISSING };
  }

  // Persist the merged canonical page BEFORE repointing. The merge folds the
  // duplicate's body in, and that body routinely contains links to the
  // duplicate's own slug — writing this after the repoint would reinstate
  // exactly the dangling links the repoint just removed.
  await writeFileAtomic(canonPath, canonContent, 'utf8');

  // This is the case reported live: merging `dr-tali-rezun` into
  // `tali-rezun` changes the slug, so every `[[dr-tali-rezun]]` in the domain
  // dangled — Health went from 5 issues to 50 on the user's wiki.
  const retired = retiredSlugs.map((s) => ({ folder: 'entities', slug: s }));
  const links = await repointInboundLinks(wikiDir, retired, canonical, 'entities');

  // Deleted only after the repoint, and re-derived through wikiFile() so the
  // path handed to `rm` has the same provenance as every other path in this
  // module (see the gate docblock at the top of the file).
  for (const slug of retiredSlugs) {
    const dupAbs = wikiFile(wikiDir, 'entities', `${slug}.md`);
    if (!dupAbs || !existsSync(dupAbs)) continue;
    await rm(dupAbs);
  }
  // Part of a group is not a fixed group. It stays on the next scan's list, so the
  // caller hears exactly what moved and what did not, rather than `fixed: 1`.
  if (refused.length) return { ok: false, partial: true, reason: refused[0].reason, merged: retiredSlugs, refused, links };
  return { ok: true, links };
}

/**
 * Apply an AI-proposed orphan-rescue suggestion (v2.4.4+).
 *
 * The issue carries the orphan's bare slug, the target page to link FROM,
 * and a short AI-written description for the bullet's prose. Writes
 *   `- [[orphanSlug]] — description`
 * into the target's Related section via `injectRelatedLink`.
 *
 * Defense in depth:
 *   1. `targetPath` must resolve inside wikiDir (no path traversal, and no
 *      symlink escape — the docblock claimed this before v3.2.0 while the
 *      code built the path with a bare `path.join`; see `wikiFile` above).
 *   2. The orphan slug must actually exist on disk in entities/ or concepts/.
 *   3. Target must be an entities/ or concepts/ file — never a summary
 *      (summaries are not valid orphan-rescue targets; see docs/ai-health.md).
 *
 * RETURNS `{ ok, reason }` for the same purpose as `fixBrokenLink`, and the
 * FIRST reason below is the one that matters most in practice. `scanWiki` emits
 * an orphan as `{path, type, slug}`; this handler needs `{orphanSlug,
 * targetSlug}`. A model that follows the general rule "pass the scan issue
 * through unchanged" therefore lands here with neither field, and used to get
 * `fixed: 0` rendered as "may already have been resolved" — so a whole run of
 * orphans reports clean while not one of them was touched.
 */
async function fixOrphanLink(wikiDir, issue) {
  if (!issue || !issue.orphanSlug || !issue.targetSlug) return { ok: false, reason: 'orphan-fields-missing' };

  const { orphanSlug, targetSlug } = issue;
  const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/i;
  if (!SLUG_RE.test(orphanSlug) || !SLUG_RE.test(targetSlug)) return { ok: false, reason: 'slug-shape-invalid' };

  // `abs`, not `p`: a name that reaches a syscall must be single-purpose in
  // this module. The §8c provenance guard is name-scoped, not scope-aware —
  // it cannot tell this `p` from the `p` used for a plan entry in
  // applyOrphanRescue or the `.map(p => …)` callback in
  // findSemanticCandidatePairs. Rather than teach the guard scoping (which
  // needs a parser this repo does not have), the ambiguity is removed here,
  // and §8c enforces that: any binding of a path-carrying name to a
  // non-path fails the build.
  const at = (folder, slug) => {
    const abs = wikiFile(wikiDir, folder, slug + '.md');
    return abs && existsSync(abs) ? abs : null;
  };

  // Defence 1: orphan must exist on disk (entity or concept)
  if (!at('entities', orphanSlug) && !at('concepts', orphanSlug)) return { ok: false, reason: 'orphan-not-found' };

  // Defence 2: target must exist and be an entity or concept (never a summary)
  const targetPath = at('entities', targetSlug) || at('concepts', targetSlug);
  if (!targetPath) return { ok: false, reason: 'target-not-found' };

  // Defence 3: don't link a page to itself
  if (orphanSlug === targetSlug) return { ok: false, reason: 'self-link' };

  const wrote = await injectRelatedLink(targetPath, orphanSlug, issue.description || '');
  // `injectRelatedLink` is dedup-aware, so a false here means the link was
  // already in the target's Related section — genuinely "already resolved".
  return wrote ? { ok: true, reason: null } : { ok: false, reason: 'link-already-present' };
}

async function fixMissingBacklink(wikiDir, issue) {
  // Use the entity path the scan already resolved, instead of re-running the
  // bulk injectSummaryBacklinks machinery. The bulk function re-resolves every
  // bullet in the summary's "Entities Mentioned" section and can land the
  // backlink in a hyphen-variant file (e.g. e-mail.md when the scan pointed
  // at email.md), leaving the flagged file unchanged and the issue unfixed.
  const entityPath = wikiFile(wikiDir, issue.entity);
  const summaryPath = wikiFile(wikiDir, issue.summary);
  if (!entityPath || !summaryPath) return false;
  if (!existsSync(entityPath) || !existsSync(summaryPath)) return false;

  const summaryContent = await readFile(summaryPath, 'utf8');
  const titleMatch = summaryContent.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : issue.summarySlug;

  await injectSingleBacklink(entityPath, issue.summarySlug, title);
  return true;
}

/**
 * Tidy one summary's two link sections (v3.84.0, `summaryLinkSections`).
 *
 * Deterministic and free: tidySummaryLinkSections (files.js) moves each bullet
 * to the section its page's folder names and drops repeated lines, and REFUSES
 * — returning `changed: false, refused` — unless the page's set of link
 * targets and every line outside the two sections are exactly unchanged. The
 * refusal is surfaced as `link-guard` and nothing is written.
 *
 * `issue` may be LLM-composed (MCP fix_wiki_issue), so `summary` is validated
 * structurally (splitWikiRef: `summaries/<file>.md`, one level) and resolved
 * through wikiFile like every other path here. `slugs` is an optional
 * prebuilt slug inventory so fix-all does not re-list the folders per page.
 *
 * RETURNS `{ ok, reason }`.
 */
async function fixSummaryLinkSections(wikiDir, issue, slugs = null) {
  const ref = splitWikiRef(issue && issue.summary);
  if (!ref || ref.folder !== 'summaries') return { ok: false, reason: 'summary-invalid' };
  const summaryFileAbs = wikiFile(wikiDir, 'summaries', `${ref.slug}.md`);
  if (!summaryFileAbs) return { ok: false, reason: 'summary-invalid' };
  if (!existsSync(summaryFileAbs)) return { ok: false, reason: 'summary-not-found' };
  const known = slugs || await buildEntityConceptSlugs(wikiDir);
  const before = await readFile(summaryFileAbs, 'utf8');
  const tidy = tidySummaryLinkSections(before, known);
  if (tidy.refused) return { ok: false, reason: 'link-guard' };
  if (!tidy.changed) return { ok: false, reason: 'already-tidy' };
  await writeFileAtomic(summaryFileAbs, tidy.content, 'utf8');
  return { ok: true, reason: null };
}

/** The entity/concept slug sets the tidy classifies against, from the gated listing. */
async function buildEntityConceptSlugs(wikiDir) {
  const { ents, cons } = await buildTargetInventory(wikiDir);
  return { entitySlugs: new Set(ents), conceptSlugs: new Set(cons) };
}

/**
 * REFUSAL REASONS — why `fixed: 0` is not one fact but several.
 *
 * The two handlers below that accept an LLM-COMPOSED issue object return
 * `{ok, reason}`; the handlers that only ever see a scan-emitted object keep
 * their bare boolean. That split is deliberate rather than half-done: a scanner
 * object is well-formed by construction, so "it did nothing" really does mean
 * "already resolved", whereas `fix_wiki_issue` hands `fixBrokenLink` a target a
 * model chose and `fixOrphanLink` a pair of slugs a model chose, and there
 * "already resolved" is one outcome among five.
 *
 * NOT ENFORCED: nothing stops a future handler being added to AUTO_FIXABLE with
 * a bare boolean and an LLM-composed issue shape. `normaliseFixOutcome` accepts
 * booleans precisely so that stays safe rather than throwing — the cost is that
 * such a handler reports `reason: null` and falls back to the generic message.
 *
 * @param {boolean|{ok: boolean, reason: string|null}} r
 */
/**
 * The plain words "Recent changes" shows for a recorded Health action. `s` is
 * what the action actually did to files ({deleted, created, changed}, wiki-
 * relative paths), so a count is what happened, never what was asked.
 */
function describeFixChange(type, issue, s) {
  const name = (rel) => String(rel).replace(/\.md$/i, '').replace(/^(entities|concepts|summaries)\//, '');
  const pages = (s.deleted.length + s.created.length + s.changed.filter((r) => r !== 'index.md' && r !== 'log.md').length);
  const inPages = pages === 1 ? '1 page' : `${pages} pages`;
  const deleted = s.deleted.map(name);
  switch (type) {
    case 'semanticDupe': {
      const keep = issue && typeof issue.keepSlug === 'string' ? issue.keepSlug : null;
      // Two pages of one name in two folders: the folders are what tell them apart.
      if (deleted.length === 1 && keep && deleted[0] === keep) return `Merged ${s.deleted[0].replace(/\.md$/i, '')} into ${issue.keepFolder}/${keep}`;
      if (deleted.length === 1 && keep) return `Merged ${deleted[0]} into ${keep}`;
      break;
    }
    case 'crossFolderDupes': {
      // The two pages share a name, so the folder is what tells them apart.
      const keep = issue ? splitWikiRef(issue.keep) : null;
      if (s.deleted.length === 1 && keep) return `Merged ${s.deleted[0].replace(/\.md$/i, '')} into ${keep.folder}/${keep.slug}`;
      // Fix all: the kept page is the changed one in the other folder with the same name.
      if (s.deleted.length === 1) {
        const [gone] = s.deleted;
        const kept = s.changed.find((c) => c.split('/')[0] !== gone.split('/')[0] && /^(entities|concepts)\//.test(c)
          && crossFolderKey(c.split('/')[1]) === crossFolderKey(gone.split('/')[1]));
        if (kept) return `Merged ${gone.replace(/\.md$/i, '')} into ${kept.replace(/\.md$/i, '')}`;
      }
      return `Merged ${deleted.length === 1 ? '1 page' : deleted.length + ' pages'} that had the same name in two folders`;
    }
    case 'hyphenVariants': {
      const keep = issue && typeof issue.suggestedSlug === 'string' ? issue.suggestedSlug : null;
      if (keep && deleted.length) return `Merged ${deleted.join(', ')} into ${keep}`;
      return `Merged ${deleted.length === 1 ? '1 page' : deleted.length + ' pages'} with nearly the same name`;
    }
    case 'semanticBatch': return `Merged ${deleted.length === 1 ? '1 spelling variant' : deleted.length + ' spelling variants'}`;
    case 'brokenLinks': return `Fixed broken links in ${inPages}`;
    case 'brokenLinksPlan': return `Fixed broken links with AI help in ${inPages}`;
    case 'folderPrefixLinks': return `Fixed links that named a folder in ${inPages}`;
    case 'missingBacklinks': return `Added missing links to summaries in ${inPages}`;
    case 'orphanLink': {
      if (issue && issue.orphanSlug && issue.targetSlug) return `Linked ${issue.orphanSlug} from ${issue.targetSlug}`;
      break;
    }
    case 'orphanRescue': return `Linked pages nothing linked to, in ${inPages}`;
    case 'summaryLinkSections': return `Tidied the link lists in ${inPages}`;
    case 'fixAllSafe': return `Ran the safe repairs on ${inPages}`;
    default: break;
  }
  if (deleted.length) return `Merged ${deleted.join(', ')} into another page`;
  return `Changed ${inPages}`;
}

function normaliseFixOutcome(r) {
  if (typeof r === 'boolean') return { ok: r, reason: null, missing: null, partial: false, merged: null, refused: null, links: null };
  // `missing` rides the same channel as `reason` and for the same purpose: a
  // refusal a caller can act on. It names the `folder/slug` that is gone on
  // the two semanticDupe staleness reasons, and is null everywhere else.
  return {
    ok: !!r?.ok, reason: r?.reason ?? null, missing: r?.missing ?? null,
    partial: !!r?.partial, merged: r?.merged ?? null, refused: r?.refused ?? null,
    // A merge's repoint: {files, links, anchors, anchorsUnresolved}. Null elsewhere.
    links: r?.links ?? null,
  };
}

/**
 * Apply one fix for a specific issue object, OR all fixes of a given type
 * when `issue` is not provided.
 *
 * @param {string} domain
 * @param {string} type       — one of AUTO_FIXABLE
 * @param {object|null} issue — if null, fix all issues of this type
 * @returns {{ fixed: number, total: number, reason?: string, missing?: string }}
 *   `reason` (and, on the two semanticDupe staleness reasons, `missing` —
 *   the `folder/slug` that is gone) is present only on the single-issue
 *   branch and only when nothing was written.
 *   It is ADDITIVE: every existing caller reads `fixed`/`total` and is
 *   unaffected (src/routes/health.js spreads the object into its JSON body,
 *   mcp/tools/health.js reads `fixed`, and the suites assert on `fixed`).
 */
export async function fixIssue(domain, type, issue = null) {
  if (!AUTO_FIXABLE.has(type)) {
    throw new Error(`Issue type "${type}" is review-only and cannot be auto-fixed.`);
  }
  // Every file this changes is copied first, for Wiki health's Undo.
  return withHealthUndo(domain, { kind: type, title: (s) => describeFixChange(type, issue, s) },
    () => fixIssueNow(domain, type, issue));
}

async function fixIssueNow(domain, type, issue) {
  const wikiDir = wikiPath(domain);

  // Fix one specific issue
  if (issue) {
    let raw = false;
    if (type === 'brokenLinks')       raw = await fixBrokenLink(wikiDir, issue);
    if (type === 'folderPrefixLinks') raw = await fixFolderPrefixLink(wikiDir, issue);
    if (type === 'crossFolderDupes')  raw = await fixCrossFolderDupe(wikiDir, issue);
    if (type === 'hyphenVariants')    raw = await fixHyphenVariant(wikiDir, issue);
    if (type === 'missingBacklinks')  raw = await fixMissingBacklink(wikiDir, issue);
    if (type === 'orphanLink')        raw = await fixOrphanLink(wikiDir, issue);
    if (type === 'semanticDupe')      raw = await fixSemanticDuplicate(wikiDir, issue);
    if (type === 'summaryLinkSections') raw = await fixSummaryLinkSections(wikiDir, issue);
    const { ok, reason, missing, partial, merged, refused, links } = normaliseFixOutcome(raw);
    return {
      fixed: ok ? 1 : 0,
      total: 1,
      // What the merge did to links in other pages: the outcome names anchors that
      // may no longer resolve (a heading or block the kept page does not show).
      ...(links ? { links } : {}),
      ...(ok || !reason ? {} : { reason }),
      ...(ok || !missing ? {} : { missing }),
      // Pages were merged and deleted, and `fixed` is 0: `partial` says so.
      ...(partial ? { partial: true, merged } : {}),
      ...(refused ? { refused } : {}),
    };
  }

  // Fix all of type: re-scan and apply each. For brokenLinks, only issues
  // with a suggestedTarget count toward the total — the rest are review-only.
  // `orphanLink` and `semanticDupe` have no scan-emitted issues; fix-all is
  // a no-op. Phase 3 deliberately rejects batch merges at any scale.
  if (type === 'orphanLink')   return { fixed: 0, total: 0 };
  if (type === 'semanticDupe') return { fixed: 0, total: 0 };

  const report = await scanWiki(domain);
  let issues = report[type] || [];
  if (type === 'brokenLinks') issues = issues.filter(i => i.suggestedTarget);
  // Built once for the whole loop rather than per issue — fixBrokenLink's
  // existence check would otherwise re-read three folders for every link, and
  // a mature domain reaches here with hundreds.
  const knownTargets = type === 'brokenLinks' ? (await buildTargetInventory(wikiDir)).valid : null;
  const knownSlugs = type === 'summaryLinkSections' ? await buildEntityConceptSlugs(wikiDir) : null;
  let fixed = 0;
  let partial = 0;
  for (const it of issues) {
    let raw = false;
    try {
      if (type === 'brokenLinks')       raw = await fixBrokenLink(wikiDir, it, knownTargets);
      if (type === 'folderPrefixLinks') raw = await fixFolderPrefixLink(wikiDir, it);
      if (type === 'crossFolderDupes')  raw = await fixCrossFolderDupe(wikiDir, it);
      if (type === 'hyphenVariants')    raw = await fixHyphenVariant(wikiDir, it);
      if (type === 'missingBacklinks')  raw = await fixMissingBacklink(wikiDir, it);
      if (type === 'summaryLinkSections') raw = await fixSummaryLinkSections(wikiDir, it, knownSlugs);
    } catch (err) {
      console.warn(`[fixIssue] ${type} failed:`, err.message);
    }
    // MUST go through normaliseFixOutcome. `fixBrokenLink` now returns an
    // OBJECT, and `{ok: false}` is truthy — a bare `if (raw)` here would count
    // every refused link as fixed and report a clean sweep over an untouched
    // wiki. That is the same class of defect this whole change is repairing,
    // so it is pinned behaviourally in test-mcp-e2e.js §9.
    const outcome = normaliseFixOutcome(raw);
    if (outcome.ok) fixed++;
    else if (outcome.partial) partial++;
  }
  // `total` counts occurrences, which is what the scan lists. `distinct` is how many
  // links those are: one fix rewrites every occurrence of a link in its page, so a page
  // writing it twice ends at fixed 1 of total 2 with nothing left undone.
  const repeatable = type === 'brokenLinks' || type === 'folderPrefixLinks';
  return {
    fixed,
    total: issues.length,
    distinct: repeatable ? new Set(issues.map((i) => i.sourceFile + '|' + i.linkText)).size : issues.length,
    ...(partial ? { partial } : {}),
  };
}

/**
 * The report as a person reads it: one row per link per page, with how many times the
 * page writes it. A dismissal and a fix both act on that pair, so listing each
 * occurrence showed two identical rows of which one Dismiss removed both. The scan
 * itself, and every agent reading it over the MCP, still lists occurrences.
 */
export function collapseRepeatedLinks(report) {
  if (!report || typeof report !== 'object') return report;
  const once = (list, count) => {
    if (!Array.isArray(list)) return list;
    const seen = new Map();
    const out = [];
    for (const it of list) {
      const key = it.sourceFile + '|' + it.linkText;
      const first = seen.get(key);
      if (first) { if (count) first.occurrences = (first.occurrences || 1) + 1; continue; }
      const row = { ...it };
      seen.set(key, row);
      out.push(row);
    }
    return out;
  };
  return { ...report, brokenLinks: once(report.brokenLinks, true), folderPrefixLinks: once(report.folderPrefixLinks, false) };
}

// ── Phase 3 (v2.4.5) — Semantic near-duplicate detection ────────────────────

/**
 * Hard limit on domain size before the semantic-duplicate scan refuses.
 * At 20k pages a token-index pre-filter runs in single-digit seconds and
 * produces a manageable candidate set. Above that we ask the user to split
 * the domain — the cost of a false-positive merge across 30k pages of links
 * is too high to invite.
 */
export const SEMANTIC_DUPE_MAX_DOMAIN_PAGES = 20000;

/**
 * Default candidate-pair cap sent to the LLM. User-overridable via config
 * (Settings → AI Health cost ceiling / candidate cap).
 */
export const SEMANTIC_DUPE_DEFAULT_CAP = 500;

/**
 * The most candidate pairs one pass keeps (2026-11-14). The maintainer's 3,500-page
 * domain has about 36,000; a generated 18,600-page domain where one word is in a third
 * of the names had millions, and the pass ran out of memory (1.6 GB) before it could
 * rank them. Past this the pass keeps the most alike, by the same ranking, and says
 * so (`capped`, `foundPairs`); under it, the list is exactly what it always was.
 */
const SEMANTIC_MAX_CANDIDATE_PAIRS = 100000;

/**
 * How many inner comparisons the candidate pre-filter may perform between
 * yields back to the event loop.
 *
 * WHY THIS EXISTS: `findSemanticCandidatePairs` is a synchronous O(N²)
 * character-similarity sweep. Measured on a real 3,288-page domain it ran for
 * **15.0 s as a single uninterrupted block**, during which a concurrent
 * `GET /api/version` — normally 1 ms — took 13.7 s. The whole app was dead:
 * rail, badges, every view, every other request. It is reachable in ONE click
 * from the shipping UI ("✨ Find duplicate pages"). v3.2.0 removed this scan
 * from automatic view-entry for exactly that reason but never made it
 * non-blocking, so the freeze stayed one deliberate click away.
 *
 * The scan is still allowed to take ~15 s of wall clock — that is honest work
 * and the UI reports it. What it may no longer do is monopolise the loop.
 *
 * VALUE DERIVED BY MEASUREMENT, NOT BY ARITHMETIC — and the arithmetic was
 * wrong. Per-comparison cost is ~2.75 µs (5,404,428 comparisons in 14.84 s),
 * which predicts 22 ms for an 8,000-unit slice. Measured, 8,000 gave a 70.7 ms
 * worst slice: the prediction ignored GC, and this pass allocates two boolean
 * arrays per comparison (~10.8 M allocations), so collection pauses land
 * inside slices and widen them. Observed worst slice / count over 50 ms, same
 * 3,288-page corpus:
 *
 *     32,000 → 199.9 ms   (135 slices over 50 ms)
 *     16,000 → 126.9 ms   (136)
 *      8,000 →  70.7 ms   (6)
 *      4,000 →  28.5 ms p99, one 1,257 ms GC outlier
 *      2,000 →  21.3 ms   (0 over 50 ms, 0 over 30 ms, 3 consecutive runs)
 *      1,000 →  14.2 ms   (0) — 2× the yields for no user-visible gain
 *
 * 2,000 is the largest budget that put NOTHING over the 50 ms Long-Tasks
 * threshold, with 3× headroom for a slower machine. It costs ~3,090 yields
 * and no measurable wall clock: 14,923 / 15,045 / 14,936 ms against a
 * 15,040 ms pre-change baseline — run-to-run noise is larger than the effect.
 *
 * THE BUDGET IS A SCHEDULE, NEVER A SEMANTIC. Changing it must not change
 * which pairs are found or their order — the loops read only local state that
 * nothing else can touch, so a yield cannot perturb them. That invariant is
 * pinned by assertion in scripts/test-semantic-scan-yield.js, which runs the
 * same corpus at several chunk sizes and requires byte-identical output.
 */
export const SEMANTIC_SCAN_YIELD_CHUNK = 2000;

/**
 * The token-overlap pass does strictly more work per unit than the pure-JW
 * pass (`candidatePairScore` = 2× tokenizeSlug + jaroWinkler + a filter, vs a
 * single jaroWinkler), so it gets a proportionally smaller budget. Measured
 * at ~4× the per-unit cost, hence the divisor.
 */
const SEMANTIC_SCAN_TOKEN_PASS_DIVISOR = 4;

/** Hand the event loop back so queued I/O and timers can run. */
const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve));

const STOPWORDS = new Set([
  'a','an','the','of','in','and','or','to','for','is','are','on','at',
  'by','with','from','as','it','this','that','be','was','were','has','have',
  'but','not','if','can','will','its','can','we','our','your','their',
]);

function tokenizeSlug(slug) {
  // Split on hyphen/underscore, drop tokens < 3 chars, drop stopwords, lowercase
  return slug
    .toLowerCase()
    .split(/[-_]+/)
    .filter(t => t.length >= 3 && !STOPWORDS.has(t));
}

/**
 * Jaro-Winkler similarity (0-1). Used by the pre-filter to rank candidates.
 * Inlined rather than adding a dep — the algorithm is small and stable.
 *
 * The match flags live in two buffers reused across calls (2026-11-14): the old
 * `new Array(n).fill(false)` pair per call was most of its cost, millions of times
 * per pass. Characters are compared as UTF-16 code units, as `a[i] !== b[j]` did,
 * and the arithmetic is the same expressions in the same order, so every value is
 * bit-identical (golden fingerprint, scripts/test-semantic-scan-yield.js).
 */
let jwFlagsA = new Uint8Array(256);
let jwFlagsB = new Uint8Array(256);
function jaroWinkler(a, b) {
  if (a === b) return 1;
  const la = a.length, lb = b.length;
  if (la === 0 || lb === 0) return 0;
  if (jwFlagsA.length < la) jwFlagsA = new Uint8Array(la * 2);
  if (jwFlagsB.length < lb) jwFlagsB = new Uint8Array(lb * 2);
  const aMatch = jwFlagsA, bMatch = jwFlagsB;
  aMatch.fill(0, 0, la);
  bMatch.fill(0, 0, lb);
  const matchDist = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1);
  let matches = 0;
  for (let i = 0; i < la; i++) {
    const start = Math.max(0, i - matchDist);
    const end = Math.min(lb, i + matchDist + 1);
    const ca = a.charCodeAt(i);
    for (let j = start; j < end; j++) {
      if (bMatch[j] || ca !== b.charCodeAt(j)) continue;
      aMatch[i] = 1; bMatch[j] = 1;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < la; i++) {
    if (!aMatch[i]) continue;
    while (!bMatch[k]) k++;
    if (a.charCodeAt(i) !== b.charCodeAt(k)) t++;
    k++;
  }
  const m = matches;
  const jaro = (m / la + m / lb + (m - t / 2) / m) / 3;
  // Winkler prefix bonus (up to 4 chars)
  let p = 0;
  const maxP = Math.min(4, la, lb);
  while (p < maxP && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

function candidatePairScore(slugA, slugB, sharedTokens, tokenCountA, tokenCountB) {
  // Multi-signal score (0-1).
  //   token overlap   — proportional to shared tokens
  //   JW similarity   — character-level
  //   length ratio    — penalises wildly different lengths
  // A caller holding tokenizeSlug's counts already passes them, the same numbers.
  const countA = tokenCountA === undefined ? tokenizeSlug(slugA).length : tokenCountA;
  const countB = tokenCountB === undefined ? tokenizeSlug(slugB).length : tokenCountB;
  const maxTokens = Math.max(countA, countB);
  const tokenOverlap = maxTokens > 0 ? sharedTokens / maxTokens : 0;
  const jw = jaroWinkler(slugA, slugB);
  const lenRatio = Math.min(slugA.length, slugB.length) / Math.max(slugA.length, slugB.length);
  return 0.5 * tokenOverlap + 0.35 * jw + 0.15 * lenRatio;
}

/**
 * An upper bound on jaroWinkler(a, b), cheap enough to run on every pair of names.
 *
 * jaroWinkler is jaro + p·0.1·(1 − jaro), with p the common prefix (at most 4), and
 * jaro = (m/|a| + m/|b| + (m − t/2)/m) / 3, where m, the matched characters, can never
 * exceed c, the characters the two names have in common counted with repeats. So
 * jaro ≤ (c/|a| + c/|b| + 1) / 3, and jaroWinkler ≥ T needs that bound to reach
 * Jn(p) = (T − 0.1p) / (1 − 0.1p) for a threshold T. c is counted over 64 buckets of UTF-16 code
 * units (the unit jaroWinkler compares); a bucket holding two different characters
 * can only make c larger, never smaller, so the bound stays above the true value.
 * A 1e-6 slack absorbs floating-point rounding: a pair is ruled out only when it
 * falls short by more than that, so a pair at exactly T is always scored.
 */
const JW_BUCKETS = 64;
function jwBucket(code) {
  if (code >= 97 && code <= 122) return code - 97;            // a-z
  if (code >= 48 && code <= 57) return 26 + (code - 48);      // 0-9
  if (code === 45) return 36;                                 // -
  return 37 + (code % (JW_BUCKETS - 37));                     // everything else, shared
}
function jwBoundTables(slugs) {
  const n = slugs.length;
  const counts = new Uint16Array(n * JW_BUCKETS);
  const lens = new Int32Array(n);
  const distinctStart = new Int32Array(n + 1);
  const distinct = [];
  for (let i = 0; i < n; i++) {
    const s = slugs[i];
    lens[i] = s.length;
    const base = i * JW_BUCKETS;
    for (let k = 0; k < s.length; k++) counts[base + jwBucket(s.charCodeAt(k))]++;
    distinctStart[i] = distinct.length;
    for (let b = 0; b < JW_BUCKETS; b++) if (counts[base + b]) distinct.push(b);
  }
  distinctStart[n] = distinct.length;
  return { counts, lens, distinctStart, distinct: Int32Array.from(distinct) };
}
function jwCannotReach(t, i, j, a, b, threshold) {
  const la = t.lens[i], lb = t.lens[j];
  if (la === 0 || lb === 0) return false;                     // jaroWinkler's own early answers
  const maxP = Math.min(4, la, lb);
  let p = 0;
  while (p < maxP && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  // c must reach `need`; the characters of a that b cannot match are the deficit.
  const jaroNeeded = (threshold - 0.1 * p) / (1 - 0.1 * p);
  const need = (3 * jaroNeeded - 1) * la * lb / (la + lb) - 1e-6;
  const allowed = la - need;
  if (allowed < 0) return true;
  if (allowed >= la) return false;
  const { counts, distinct } = t;
  const bi = i * JW_BUCKETS, bj = j * JW_BUCKETS;
  let deficit = 0;
  for (let k = t.distinctStart[i], end = t.distinctStart[i + 1]; k < end; k++) {
    const bucket = distinct[k];
    const d = counts[bi + bucket] - counts[bj + bucket];
    if (d > 0) { deficit += d; if (deficit > allowed) return true; }
  }
  return false;
}

/** The k-th largest value of `values` (1-based), by quickselect; reorders `values`. */
function kthLargest(values, k) {
  let lo = 0, hi = values.length - 1;
  const target = k - 1;
  while (lo < hi) {
    const pivot = values[(lo + hi) >> 1];
    let l = lo, r = hi;
    while (l <= r) {
      while (values[l] > pivot) l++;
      while (values[r] < pivot) r--;
      if (l <= r) { const x = values[l]; values[l] = values[r]; values[r] = x; l++; r--; }
    }
    if (target <= r) hi = r;
    else if (target >= l) lo = l;
    else break;
  }
  return values[target];
}

/**
 * Pre-filter: find slug pairs that *might* be semantic duplicates, using
 * token overlap + Jaro-Winkler. Scales to ~20k pages via an inverted
 * token-index (O(N·k) not O(N²)).
 *
 * Returns pairs ranked by score (highest first), capped at `maxPairs`.
 * Only pairs within entities/ or within concepts/, OR entity↔concept
 * cross-folder pairs, are considered. Summaries are excluded.
 *
 * Exact-match cross-folder duplicates (entities/X + concepts/X) are omitted
 * because they are already caught by scanWiki's crossFolderDupes branch.
 *
 * Both passes YIELD the event loop periodically (see
 * SEMANTIC_SCAN_YIELD_CHUNK). This is a scheduling change only: the pair set
 * and its ranking are byte-identical to the pre-yield implementation, because
 * every structure the loops touch (`pairMap`, `slugTokens`, `allSlugs`) is a
 * function-local that nothing outside this call can reach.
 *
 * @param {string} domain
 * @param {number} maxPairs — cap on output pairs (default 500)
 * @param {object} [opts] — TEST-ONLY seam. `opts.yieldChunk` overrides the
 *   scheduling budget so a suite can prove output is invariant across chunk
 *   sizes. Never set by production code; it cannot affect results by design,
 *   and the suite exists to keep that true.
 * @returns {Promise<{pageCount, pairs, truncated}>}
 */
export async function findSemanticCandidatePairs(domain, maxPairs = SEMANTIC_DUPE_DEFAULT_CAP, opts = {}) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) throw new Error(`No wiki found for domain: ${domain}`);

  const entityFiles  = await listMd(wikiDir, 'entities');
  const conceptFiles = await listMd(wikiDir, 'concepts');

  const pageCount = entityFiles.length + conceptFiles.length;
  if (pageCount > SEMANTIC_DUPE_MAX_DOMAIN_PAGES) {
    const err = new Error(
      `Semantic-duplicate scan is capped at ${SEMANTIC_DUPE_MAX_DOMAIN_PAGES} pages; ` +
      `this domain has ${pageCount}. Consider splitting the domain.`
    );
    err.code = 'DOMAIN_TOO_LARGE';
    throw err;
  }

  // Build slug list with folder metadata
  const allSlugs = [
    ...entityFiles.map(f => ({ slug: f.slice(0, -3), folder: 'entities' })),
    ...conceptFiles.map(f => ({ slug: f.slice(0, -3), folder: 'concepts' })),
  ].filter((p) => isMergeableSlug(p.slug));

  // Inverted token index: token → list of indices in allSlugs
  const tokenIndex = new Map();
  const slugTokens = new Array(allSlugs.length);
  for (let i = 0; i < allSlugs.length; i++) {
    const toks = tokenizeSlug(allSlugs[i].slug);
    slugTokens[i] = toks;
    for (const t of toks) {
      if (!tokenIndex.has(t)) tokenIndex.set(t, []);
      tokenIndex.get(t).push(i);
    }
  }

  // Generate candidate pairs through shared tokens (bounded per-slug).
  // Only keep pairs whose score > 0.5 — below that, false-positive rate is
  // too high to burn LLM tokens on.
  const MIN_SCORE = 0.5;
  const n = allSlugs.length;
  const names = allSlugs.map((s) => s.slug);
  const tokenCount = slugTokens.map((t) => t.length);
  const progress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const totalPairs = n > 1 ? (n * (n - 1)) / 2 : 0;
  let lastNote = 0;
  const note = (done) => {
    if (!progress) return;
    const now = Date.now();
    if (now - lastNote < 250 && done < totalPairs) return;
    lastNote = now;
    try { progress({ phase: 'names', done: Math.min(done, totalPairs), total: totalPairs, pages: n }); } catch { /* best-effort */ }
  };

  // ── What is kept, and in what order ────────────────────────────────────────
  // The ranking is: spelling variants (tier 0), then acronyms (tier 1), then every
  // other pair (tier 2) by score, highest first; equal scores in the order the
  // passes found them. Spelling and acronym pairs are found first here, by their
  // shape in linear time, so a pass that meets one of them only notes when (its
  // `seq`), which is where the old single Map put it. Every other pair goes to
  // `kept`, which holds at most SEMANTIC_MAX_CANDIDATE_PAIRS of them: past twice
  // that it keeps the best by (score, seq) and refuses anything not above the
  // worst score it kept, which can only rank below all of them. Under the limit
  // nothing is ever dropped and the list is exactly the old one.
  const special = new Map(); // i*n+j → { tier, order, seq }
  let order = 0;
  for (const [i, j] of acronymIndexPairs(names, STOPWORDS)) {
    if (names[i] === names[j]) continue;
    const key = i * n + j;
    if (!special.has(key)) special.set(key, { i, j, tier: 1, order: order++, seq: -1 });
  }
  for (const [i, j] of spellingVariantIndexPairs(names)) {
    const key = i * n + j;
    const s = special.get(key);
    if (s) s.tier = 0;
    else special.set(key, { i, j, tier: 0, order: order++, seq: -1 });
  }

  const cap = Math.max(1, Number(opts.maxCandidates) || SEMANTIC_MAX_CANDIDATE_PAIRS);
  const kept = { i: [], j: [], score: [], seq: [] };
  let floor = -Infinity;          // after a compaction: a score at or below this cannot rank
  let seq = 0;                    // the order the passes found pairs in
  let found = 0;                  // every pair found, kept or not
  const compact = (size) => {
    const scores = Float64Array.from(kept.score);
    const v = kthLargest(scores, size);
    let above = 0;
    for (let k = 0; k < kept.score.length; k++) if (kept.score[k] > v) above++;
    let atV = size - above;
    const next = { i: [], j: [], score: [], seq: [] };
    for (let k = 0; k < kept.score.length; k++) {
      const s = kept.score[k];
      if (s > v || (s === v && atV-- > 0)) {
        next.i.push(kept.i[k]); next.j.push(kept.j[k]); next.score.push(s); next.seq.push(kept.seq[k]);
      }
    }
    kept.i = next.i; kept.j = next.j; kept.score = next.score; kept.seq = next.seq;
    floor = v;
  };
  const add = (i, j, score) => {
    found++;
    const at = seq++;
    const s = special.get(i * n + j);
    if (s) { if (s.seq === -1) { s.seq = at; found--; } return; } // counted once, below
    if (score <= floor) return;
    kept.i.push(i); kept.j.push(j); kept.score.push(score); kept.seq.push(at);
    if (kept.score.length >= 2 * cap) compact(cap);
  };

  // Scheduling budget, shared across both passes so it is one continuous
  // allowance rather than two that can each individually starve the loop.
  const yieldChunk = Math.max(1, Number(opts.yieldChunk) || SEMANTIC_SCAN_YIELD_CHUNK);
  const tokenPassChunk = Math.max(1, Math.floor(yieldChunk / SEMANTIC_SCAN_TOKEN_PASS_DIVISOR));
  let work = 0;
  const bound = jwBoundTables(names);

  // The token pass. candidatePairScore's own value decides, as before; a pair whose
  // score cannot reach MIN_SCORE even at the highest jaroWinkler its characters allow
  // is not scored (on a domain where one word is in a third of the names, that was
  // most of 19 M pairs). `tokenPairScore` is the one statement of the test, so the
  // second pass can ask it about a pair rather than remember 19 M answers.
  const tokenPairScore = (i, j) => {
    const shared = slugTokens[i].filter(t => slugTokens[j].includes(t)).length;
    if (shared === 0) return -1;
    if (names[i] === names[j]) return -1;
    // 0.5·overlap + 0.35·jw + 0.15·lengthRatio, with jw at its bound: below 0.5, no pair.
    const maxTokens = Math.max(tokenCount[i], tokenCount[j]);
    const overlap = maxTokens > 0 ? shared / maxTokens : 0;
    const lenRatio = Math.min(names[i].length, names[j].length) / Math.max(names[i].length, names[j].length);
    const jwNeeded = (MIN_SCORE - 0.5 * overlap - 0.15 * lenRatio) / 0.35;
    if (jwCannotReach(bound, i, j, names[i], names[j], jwNeeded)) return -1;
    return candidatePairScore(names[i], names[j], shared, tokenCount[i], tokenCount[j]);
  };

  for (let i = 0; i < n; i++) {
    const toks = slugTokens[i];
    if (toks.length === 0) continue;
    const candIndices = new Set();
    for (const t of toks) {
      for (const j of tokenIndex.get(t)) {
        if (j > i) candIndices.add(j);
      }
    }
    for (const j of candIndices) {
      const score = tokenPairScore(i, j);
      if (score < MIN_SCORE) continue;
      add(i, j, score);
    }
    // Yield accounting sits OUTSIDE the inner loop, so one slug's whole
    // candidate set is processed atomically — the set is bounded by the
    // token index and is orders of magnitude smaller than the budget.
    work += candIndices.size;
    if (work >= tokenPassChunk) { work = 0; await yieldToEventLoop(); note(0); }
  }

  // Also add character-similar pairs that share no token, via JW only, as a
  // secondary pass. (Acronyms are NOT found here, despite what this comment
  // used to say: rag / retrieval-augmented-generation scores nowhere near the
  // threshold. See acronymIndexPairs below.)
  //
  // Every pair of names is still considered, in the same order, but most are ruled
  // out before jaroWinkler runs, by a bound that can only be ABOVE the true value
  // (`jwCannotReach`): 15 s on 3,288 pages and about 5 minutes on 18,600 were
  // jaroWinkler on pairs that could never reach 0.85. A pair the bound lets through
  // is scored by the same jaroWinkler as before, so the pairs found and their scores
  // are exactly the old ones (golden fingerprint, scripts/test-semantic-scan-yield.js;
  // cross-check over generated names, scripts/test-health-large-wiki.js). A pair the
  // token pass already took is skipped, as the old `pairMap.has` did.
  let pruned = 0;
  let sliceStart = Date.now();
  for (let i = 0; i < n; i++) {
    const slugI = names[i];
    let j = i + 1;
    while (j < n) {
      const stop = Math.min(n, j + Math.max(1, yieldChunk - work));
      let scored = 0;
      for (; j < stop; j++) {
        if (slugI === names[j]) continue;
        if (jwCannotReach(bound, i, j, slugI, names[j], 0.85)) {
          // A pair ruled out costs a few array reads, not a jaroWinkler: it is not
          // counted against the comparison budget, and the slice is cut by time.
          if (++pruned >= 8192) {
            pruned = 0;
            if (Date.now() - sliceStart >= 12) {
              await yieldToEventLoop();
              sliceStart = Date.now();
              note(i * n - (i * (i + 1)) / 2 + (j - i));
            }
          }
          continue;
        }
        scored++;
        const jw = jaroWinkler(slugI, names[j]);
        if (jw >= 0.85 && tokenPairScore(i, j) < MIN_SCORE) add(i, j, 0.5 * jw + 0.5); // bias up
      }
      work += scored;
      if (work >= yieldChunk) { work = 0; await yieldToEventLoop(); sliceStart = Date.now(); }
    }
  }
  note(totalPairs);

  // Spelling variants and acronyms are found by their shape, in linear time,
  // and outrank everything: neural-network / neural-networks scores 0.735 and
  // sat behind thousands of look-alikes (a JW pair's biased score starts at
  // 0.925), while rag / retrieval-augmented-generation was never a candidate at
  // all. Ranked by TIER rather than by a larger number so a score stays a score;
  // the tiers carry 1 so the list still reads in non-increasing score order.
  // One the passes never met comes after every pair they did, in the order found.
  found += special.size;
  const specials = [...special.values()]
    .map((s) => ({ ...s, at: s.seq === -1 ? seq + s.order : s.seq }))
    .sort((a, b) => (a.tier - b.tier) || (a.at - b.at));
  if (kept.score.length > cap) compact(cap);
  const regular = Array.from(kept.score.keys())
    .sort((a, b) => (kept.score[b] - kept.score[a]) || (kept.seq[a] - kept.seq[b]));
  const capped = found > cap;
  const ranked = specials.map((s) => ({ i: s.i, j: s.j, score: 1 }))
    .concat(regular.map((k) => ({ i: kept.i[k], j: kept.j[k], score: kept.score[k] })))
    .slice(0, cap);

  // Lift the ranked pairs into the public shape, then filter out any pairs the
  // user has previously dismissed (v2.5.1+). We filter BEFORE truncating so a
  // domain with many dismissals doesn't silently lose live pairs by pushing
  // them past `maxPairs`.
  const allPairs = ranked.map(p => ({
    slugA:   allSlugs[p.i].slug,
    folderA: allSlugs[p.i].folder,
    slugB:   allSlugs[p.j].slug,
    folderB: allSlugs[p.j].folder,
    score:   Number(p.score.toFixed(3)),
  }));

  const { keys: dismissedKeys } = await loadDismissed(domain);
  const filtered = filterDismissed(allPairs, 'semanticDupe', dismissedKeys);
  const livePairs = filtered.kept;
  const truncated = livePairs.length > maxPairs;
  const pairs = livePairs.slice(0, maxPairs);

  return {
    pageCount,
    pairs,
    truncated,
    totalCandidates: livePairs.length,
    dismissed: filtered.dismissed,
    // Only past SEMANTIC_MAX_CANDIDATE_PAIRS: the list is the most alike of `foundPairs`.
    ...(capped ? { capped: true, foundPairs: found } : {}),
    // Every ranked pair BEFORE dismissals: what liveCandidates keeps so a later
    // dismissal, or one dropped with a page, can be re-applied without a full pass.
    ...(opts.includeRanked ? { ranked: allPairs } : {}),
  };
}

/**
 * The candidate pairs that touch these pages, without the full pass: what an ingest
 * asks about the pages it just created. It costs (these pages x the domain's pages)
 * name comparisons rather than the triangle, so about 0.2 s for 20 new pages on 3,500
 * (at the 2.75 us per comparison measured above), where the full pass takes 15 s.
 *
 * THE SAME TEST AS findSemanticCandidatePairs, whose body stays as it is (its output
 * is pinned by a golden fingerprint). It can be asked about one page because a pair's
 * candidacy depends on those two names only. The lower index goes first, as in the
 * full pass: jaroWinkler and the shared-token count are not symmetric on every input.
 * scripts/test-recent-new-pages.js cross-checks the two over generated names.
 *
 * @param {string} domain
 * @param {string[]} pageKeys — 'concepts/slug' or 'entities/slug'
 * @returns {Promise<Array|null>} pairs in the scan's shape, dismissed ones removed, or
 *   null when the domain is over the scan's page limit (no comparison can run there).
 */
export async function candidatePairsTouching(domain, pageKeys) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) return null;
  const entityFiles = await listMd(wikiDir, 'entities');
  const conceptFiles = await listMd(wikiDir, 'concepts');
  if (entityFiles.length + conceptFiles.length > SEMANTIC_DUPE_MAX_DOMAIN_PAGES) return null;
  const allSlugs = [
    ...entityFiles.map((f) => ({ slug: f.slice(0, -3), folder: 'entities' })),
    ...conceptFiles.map((f) => ({ slug: f.slice(0, -3), folder: 'concepts' })),
  ].filter((p) => isMergeableSlug(p.slug));

  const wanted = new Set(pageKeys);
  const isWanted = allSlugs.map((p) => wanted.has(`${p.folder}/${p.slug}`));
  const names = allSlugs.map((p) => p.slug);
  const tokens = names.map(tokenizeSlug);
  const found = new Set();
  let work = 0;
  for (let t = 0; t < allSlugs.length; t++) {
    if (!isWanted[t]) continue;
    for (let o = 0; o < allSlugs.length; o++) {
      if (o === t || (isWanted[o] && o < t)) continue; // two wanted pages: once
      const i = Math.min(t, o);
      const j = Math.max(t, o);
      if (names[i] === names[j]) continue;
      const shared = tokens[i].filter((tok) => tokens[j].includes(tok)).length;
      const byTokens = shared > 0 && candidatePairScore(names[i], names[j], shared) >= 0.5;
      if (byTokens || jaroWinkler(names[i], names[j]) >= 0.85) found.add(`${i}|${j}`);
      if (++work >= SEMANTIC_SCAN_YIELD_CHUNK) { work = 0; await yieldToEventLoop(); }
    }
  }
  for (const [i, j] of [...acronymIndexPairs(names, STOPWORDS), ...spellingVariantIndexPairs(names)]) {
    if (names[i] !== names[j] && (isWanted[i] || isWanted[j])) found.add(`${i}|${j}`);
  }
  const pairs = [...found].map((key) => {
    const [i, j] = key.split('|').map(Number);
    return { slugA: names[i], folderA: allSlugs[i].folder, slugB: names[j], folderB: allSlugs[j].folder };
  });
  const { keys } = await loadDismissed(domain);
  return filterDismissed(pairs, 'semanticDupe', keys).kept;
}

/**
 * Count how many .md files in the domain contain `[[removeSlug]]` or
 * `[[folder/removeSlug]]` — used for the merge preview-diff ("14 links will
 * be rewritten"). Does not modify anything.
 */
/**
 * Validate a semanticDupe issue and resolve both pages to absolute paths, or
 * return null. Shared by `previewSemanticDuplicateMerge` and
 * `fixSemanticDuplicate`.
 *
 * It is shared BECAUSE it drifted (v3.2.0 audit): the two functions carried
 * two different ideas of what a valid pair was. `fixSemanticDuplicate` had
 * the slug regex and the entities/concepts folder allow-list;
 * `previewSemanticDuplicateMerge` had NEITHER — it checked only that the
 * four fields were truthy and then joined them straight onto wikiDir. Its
 * `issue` comes verbatim from the POST body of
 * `/api/health/:domain/semantic-dupes/preview`, so `keepFolder: "../../.."`
 * read an arbitrary file on disk and returned 4 KB of it to the caller as
 * `mergedPreview`. Reproduced before the fix; no symlink needed.
 *
 * Preview and apply must agree on what they are willing to touch, so there
 * is now exactly one definition of that.
 */
function resolveSemanticDupePair(wikiDir, issue) {
  if (!issue || typeof issue !== 'object') return null;
  const { keepSlug, keepFolder, removeSlug, removeFolder } = issue;

  // One rule with the candidate list, so a pair never shows a Merge it cannot
  // perform. It used to refuse an underscore here while the list offered it.
  if (!isMergeableSlug(keepSlug) || !isMergeableSlug(removeSlug)) return null;
  if (!['entities', 'concepts'].includes(keepFolder)) return null;   // never summaries
  if (!['entities', 'concepts'].includes(removeFolder)) return null;
  if (keepSlug === removeSlug && keepFolder === removeFolder) return null;

  const keepPath = wikiFile(wikiDir, keepFolder, keepSlug + '.md');
  const removePath = wikiFile(wikiDir, removeFolder, removeSlug + '.md');
  if (!keepPath || !removePath) return null;

  // THE TWO EXISTENCE CHECKS ARE TWO DIFFERENT FACTS, and collapsing them
  // into one boolean is the defect this release repairs.
  //
  // `findSemanticCandidatePairs` emits EVERY pair above threshold, so a
  // version family is a dense clique — 8 near-identical pages produce 28
  // pairs and every page appears in 7 of them. Merging one pair therefore
  // DELETES a page that up to N-2 other pairs still name, and every one of
  // those siblings is now unmergeable for a reason the user cannot act on.
  // Before this, both callers asked `existsSync(keep) && existsSync(remove)`
  // and reported "invalid pair" / "both pages must exist" — which reads as
  // "you did something wrong" for what is actually "this is already done".
  //
  // The REMOVE side is named first when both are gone: it is the side a
  // merge deletes, so it is the likelier casualty, and naming one page is
  // more useful than naming two. `wiki-missing` is kept SEPARATE from the
  // two page cases on purpose — a domain with no wiki folder at all is not
  // "already resolved", and the batch must keep reporting it as `skipped`.
  const removeMissing = !existsSync(removePath);
  const keepMissing = !existsSync(keepPath);
  let missingReason = null;
  let missingPage = null;
  if (removeMissing || keepMissing) {
    if (!existsSync(wikiDir)) {
      missingReason = 'wiki-missing';
    } else if (removeMissing) {
      missingReason = 'remove-page-missing';
      missingPage = removeFolder + '/' + removeSlug;
    } else {
      missingReason = 'keep-page-missing';
      missingPage = keepFolder + '/' + keepSlug;
    }
  }

  return { keepSlug, keepFolder, keepPath, removeSlug, removeFolder, removePath, missingReason, missingPage };
}

/**
 * The refusal a stale semantic-duplicate pair produces, in one place.
 *
 * `no longer exists` is a STABLE SUBSTRING and a contract: /next's
 * `semanticStaleFromError` keys on it to mark a pair resolved when the page
 * was deleted outside this session (Obsidian, the MCP, another Health fix),
 * and scripts/test-semantic-chained-merges.js pins both halves. The page is
 * NAMED because the whole point is that the user can see which one went and
 * why this pair needs nothing from them.
 */
function staleSemanticPairError(missingPage) {
  const err = new Error(
    `${missingPage} no longer exists — it was probably merged into another page earlier in ` +
    `this session, so this pair is already resolved.`
  );
  err.code = 'SEMANTIC_PAIR_STALE';
  err.status = 409;          // a refusal, not a failure — see src/routes/health.js
  err.missing = missingPage;
  return err;
}

// The reasons that mean "a page of this pair is gone", as opposed to "this
// pair never made sense". One definition rather than two copies of the same
// string list. Deliberately NOT exported: health.js's export surface is
// enumerated and pinned by test-wiki-page.js §8b/§8c, and neither this nor
// staleSemanticPairError above has a caller outside this module — the route
// branches on `err.code`, and the client on the error's stable substring.
const SEMANTIC_STALE_REASONS = new Set(['remove-page-missing', 'keep-page-missing']);

export async function countLinksToSlug(domain, slug) {
  const wikiDir = wikiPath(domain);
  const allFiles = await walkMdFiles(wikiDir);
  const escSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\[\\[(entities/|concepts/|summaries/)?${escSlug}(\\|[^\\]]+)?\\]\\]`, 'g');
  let files = 0;
  let links = 0;
  for (const full of allFiles) {
    const rel = relPathOf(wikiDir, full);
    if (rel === 'index.md' || rel === 'log.md') continue;
    const content = await readFile(full, 'utf8');
    const matches = content.match(re);
    if (matches) { files++; links += matches.length; }
  }
  return { files, links };
}

/**
 * Build a human-readable diff preview for a semantic-duplicate merge.
 * Shows:
 *   - which file will be deleted
 *   - how many other files will have their links rewritten
 *   - a list of those files (capped at 50 for UI sanity)
 *   - the merged Related/Key-Facts sections that will land in the kept page
 *
 * Runs no writes. Returns a structured object the UI renders.
 */
/**
 * How much of the merged page the preview carries, in UTF-16 CHARACTERS
 * (String#slice units) — not bytes. v3.72.1: the view labelled it "FIRST 4 KB"
 * and retyped 4000 for its own "…(truncated)" test; it now reads this number
 * off the response (`mergedPreviewCap`) and says "characters".
 */
export const MERGED_PREVIEW_CAP_CHARS = 4000;

/**
 * How much of EACH original page a comparison carries. Much larger than the merged
 * preview on purpose: this is the evidence for a decision that deletes a page, and
 * v3.91.1 recorded that a 4,000-character window can hide moved text. A longer page
 * says `truncated: true` and the view offers the whole page in the reader.
 */
const COMPARISON_TEXT_CAP_CHARS = 60000;

/**
 * What a comparison was of: both pages' whole current text, and which way round.
 * The names and the direction are hashed with the text, so a basis for keep A /
 * remove B never matches keep B / remove A, and the separator keeps
 * ("ab","c") and ("a","bc") apart. Not a secret: it proves nothing about who asked,
 * only that the pages are still the ones that were compared.
 */
function semanticBasisOf(resolved, keepContent, removeContent) {
  const hash = createHash('sha256');
  for (const part of [resolved.keepFolder, resolved.keepSlug, resolved.removeFolder, resolved.removeSlug, keepContent, removeContent]) {
    hash.update(String(part)).update('\0');
  }
  return hash.digest('hex');
}

/**
 * The basis of this pair as it is on disk NOW, or null when there is nothing to
 * compare: an invalid pair, or a page that is gone. Those are not this gate's to
 * answer, because fixSemanticDuplicate refuses them with their own reasons, and the
 * view relies on those reasons to mark a pair already resolved.
 */
export async function semanticMergeBasisNow(domain, issue) {
  const wikiDir = wikiPath(domain);
  const resolved = resolveSemanticDupePair(wikiDir, issue);
  if (!resolved || resolved.missingReason) return null;
  const { keepPath, removePath } = resolved;
  const [keepContent, removeContent] = await Promise.all([readFile(keepPath, 'utf8'), readFile(removePath, 'utf8')]);
  return semanticBasisOf(resolved, keepContent, removeContent);
}

/**
 * The preview. `opts.comparison` adds what a person decides from: both original
 * pages and the links pointing at each. Only the app's route asks for it; the MCP
 * does not, so a model's preview stays the size it was. `basis` and `nameRelation`
 * are always present.
 */
export async function previewSemanticDuplicateMerge(domain, issue, opts = {}) {
  const wikiDir = wikiPath(domain);
  const resolved = resolveSemanticDupePair(wikiDir, issue);
  if (!resolved) {
    throw new Error(
      'Invalid semanticDupe issue: keep/remove must each name an entities/ or ' +
      'concepts/ page by slug, inside this domain\'s wiki folder.'
    );
  }
  // Destructure EVERY field the body below uses. `removeSlug` drives the
  // link-rewrite count further down; omitting it made this function throw
  // ReferenceError on every VALID pair, while all five tests passed invalid
  // input and asserted a throw — which a ReferenceError satisfies. The
  // positive-path assertions in test-wiki-page.js §8d exist because of that.
  const { keepPath, keepSlug, keepFolder, removePath, removeSlug, removeFolder, missingReason, missingPage } = resolved;
  if (missingReason === 'wiki-missing') {
    throw new Error(`No wiki found for domain: ${domain}`);
  }
  // NAMES THE PAGE. This used to be the generic 'Both pages must exist to
  // preview a merge', rendered by /next as "Could not build a preview — …"
  // with Merge still gated behind "Preview required before Merge": a dead
  // end the user could only escape by re-running a PAID scan.
  if (missingReason) throw staleSemanticPairError(missingPage);

  const keepContent = await readFile(keepPath, 'utf8');
  const removeContent = await readFile(removePath, 'utf8');

  // The same composer and the same link rewrite Merge uses, in the same order,
  // so this is the page Merge will leave on disk, not a description of it.
  const { merged: composed, lost } = composeMerge(keepContent, removeContent,
    { folder: keepFolder, slug: keepSlug }, { folder: removeFolder, slug: removeSlug });
  if (lost.length) {
    const err = new Error(`This merge is refused because it would lose text from ${lost[0].page === 'kept' ? keepSlug : removeSlug}. Nothing was changed.`);
    err.code = MERGE_WOULD_LOSE_TEXT;
    err.status = 409;
    throw err;
  }
  const allFiles = await walkMdFiles(wikiDir);
  const existing = new Set(allFiles.map((x) => relPathOf(wikiDir, x)));
  const keepRel = relPathOf(wikiDir, keepPath);
  const removeRel = relPathOf(wikiDir, removePath);
  const rewriter = retiredLinkRewriter([{ folder: removeFolder, slug: removeSlug }], keepSlug, keepFolder, { existing, wikiDir });
  const merged = rewriter.apply(composed, keepRel).text;

  // Count affected files for the "N links will be rewritten" message, with the
  // rewrite itself: every form it repoints, canvases too, and none in code.
  const affectedFiles = [];
  // Links in, for the comparison, by the same rules. A page's link to itself is not a link in.
  const counter = (slug, folder) => retiredLinkRewriter([{ folder, slug }], slug, folder, { existing, wikiDir });
  const linksIn = { keep: { counter: counter(keepSlug, keepFolder), own: keepRel, files: [], links: 0 },
    remove: { counter: counter(removeSlug, removeFolder), own: removeRel, files: [], links: 0 } };
  for (const full of allFiles) {
    const rel = relPathOf(wikiDir, full);
    if (rel === 'index.md' || rel === 'log.md') continue;
    const content = await readFile(full, 'utf8');
    const linkCount = rel === removeRel ? 0 : rewriter.apply(content, rel).links;
    if (linkCount > 0) affectedFiles.push({ path: rel, linkCount });
    if (opts.comparison) {
      for (const side of [linksIn.keep, linksIn.remove]) {
        if (rel === side.own) continue;
        const found = side.counter.apply(content, rel).links;
        if (found) { side.files.push(rel); side.links += found; }
      }
    }
  }
  const canvasFiles = await walkMdFiles(wikiDir, '.canvas');
  for (const full of canvasFiles) {
    const rel = relPathOf(wikiDir, full);
    const linkCount = rewriter.applyCanvas(await readFile(full, 'utf8'), rel).links;
    if (linkCount > 0) affectedFiles.push({ path: rel, linkCount });
  }

  const comparison = !opts.comparison ? {} : (() => {
    const original = (text, side, slug, folder) => ({
      slug, folder,
      text: text.slice(0, COMPARISON_TEXT_CAP_CHARS),
      length: text.length,
      truncated: text.length > COMPARISON_TEXT_CAP_CHARS,
      linksIn: { files: side.files.length, links: side.links, from: side.files.slice(0, 20) },
    });
    const movedUnder = `Merged from ${keepSlug === removeSlug ? `${removeFolder}/${removeSlug}` : removeSlug}`;
    return {
      originals: {
        keep: original(keepContent, linksIn.keep, keepSlug, keepFolder),
        remove: original(removeContent, linksIn.remove, removeSlug, removeFolder),
      },
      // A merge that would lose a line never reaches this point (it is refused
      // above, by the same check the merge itself runs), so this states a checked
      // fact and is not an estimate. The removed page's created/updated dates are
      // the one thing that does not move: they belong to a file that is deleted.
      mergeOutcome: {
        lostLines: 0,
        movedUnder: merged.includes(`\n## ${movedUnder}`) ? movedUnder : null,
        mergedPreviewTruncated: merged.length > MERGED_PREVIEW_CAP_CHARS,
      },
    };
  })();

  return {
    basis: semanticBasisOf(resolved, keepContent, removeContent),
    nameRelation: nameRelation(keepSlug, removeSlug),
    ...comparison,
    keepPath: relPathOf(wikiDir, keepPath),
    removePath: relPathOf(wikiDir, removePath),
    mergedPreview: merged.slice(0, MERGED_PREVIEW_CAP_CHARS), // cap for UI
    mergedPreviewCap: MERGED_PREVIEW_CAP_CHARS,
    mergedLength: merged.length,
    affectedFiles: affectedFiles.slice(0, 50),
    affectedCount: affectedFiles.length,
    totalLinksRewritten: affectedFiles.reduce((s, f) => s + f.linkCount, 0),
  };
}

/**
 * Apply a semantic-duplicate merge. DESTRUCTIVE.
 *
 * Steps (ordered so a mid-operation crash leaves the wiki recoverable):
 *   1. Validate both slugs exist, distinct, not summaries, slug-regex safe.
 *   2. Read both files and compose the merged page: the KEPT page is the base
 *      and whatever the removed page said that it lacks is added (page-merge.js).
 *      If the cross-check finds a line missing, refuse: nothing is written or deleted.
 *   3. Write the merged content to the kept file.
 *   4. Repoint every inbound link across the domain via the SHARED
 *      `repointInboundLinks` (summaries included — a summary linking to the
 *      old slug must point to the new canonical).
 *   5. Delete the removed file.
 *
 * Returns true on success, or `{ok: false, reason, missing}` on a refusal —
 * the `{ok, reason}` channel `normaliseFixOutcome` already understands, so
 * every existing caller (which reads `fixed`/`total`) is unaffected.
 *
 * `reason` matters here because "nothing was written" has three causes that
 * ask for three different things from the user: the pair never made sense
 * (`semantic-pair-invalid`), the domain has no wiki (`wiki-missing`), or a
 * page of the pair is GONE because an earlier merge in this same scan
 * deleted it (`remove-page-missing` / `keep-page-missing`, with `missing`
 * naming it). The last case is not a failure at all — it is the pair being
 * already resolved, and reporting it as a validation failure is what left
 * the reporter of this bug with a card they could neither preview nor merge.
 */
async function fixSemanticDuplicate(wikiDir, issue) {
  const resolved = resolveSemanticDupePair(wikiDir, issue);
  if (!resolved) return { ok: false, reason: 'semantic-pair-invalid' };
  const { keepSlug, keepFolder, keepPath, removeSlug, removeFolder, removePath, missingReason, missingPage } = resolved;
  if (missingReason) return { ok: false, reason: missingReason, ...(missingPage ? { missing: missingPage } : {}) };

  if (await isSameFile(wikiDir, `${keepFolder}/${keepSlug}.md`, `${removeFolder}/${removeSlug}.md`)) {
    return { ok: false, reason: MERGE_SAME_FILE };
  }

  // Step 2: compose the merged page. `type` follows the kept folder.
  const keepContent = await readFile(keepPath, 'utf8');
  const removeContent = await readFile(removePath, 'utf8');
  const { merged, lost } = composeMerge(keepContent, removeContent,
    { folder: keepFolder, slug: keepSlug }, { folder: removeFolder, slug: removeSlug });
  if (lost.length) return { ok: false, reason: MERGE_WOULD_LOSE_TEXT };

  // Step 3: persist the merged body. This happens BEFORE the repoint (it used
  // to be interleaved with it) because repointInboundLinks writes to disk, so
  // a later write of the in-memory `merged` would clobber the kept page's own
  // repointed links.
  await writeFileAtomic(keepPath, merged, 'utf8');

  // Step 4: repoint every inbound link across the domain. This used to be an
  // inline copy of this logic, unique to this handler — the two sibling
  // handlers that also delete a page had none, which is the defect this
  // shared helper exists to close. See its docblock.
  const links = await repointInboundLinks(
    wikiDir,
    [{ folder: removeFolder, slug: removeSlug }],
    keepSlug,
    keepFolder
  );

  // Step 5: delete the removed file
  await rm(removePath);
  return { ok: true, links };
}

/**
 * Batch-merge a list of semantic-duplicate pairs (v3.0.1-beta.15).
 *
 * Runs `fixSemanticDuplicate` sequentially for each pair. Sequential — NOT
 * parallel — because each merge rewrites `[[links]]` and deletes a file across
 * the entire domain; concurrent merges would race on shared files.
 *
 * A pair whose keep/remove file was already consumed by an earlier merge in
 * the same batch is reported as **`stale`**, NOT as `skipped`. Those are two
 * different events and this docblock used to call them one: `skipped` is the
 * word the UI uses for the user's own Skip (dismiss this pair), so a merge
 * that never ran was being presented back to the user as a decision they
 * made. The batch is also the path that reaches this FIRST — it deletes many
 * pages in one pass, so within a version-family clique most of its own later
 * pairs go stale mid-run.
 *
 * Callers (the "Merge all high-confidence" button) pass an explicit, already-
 * filtered list of pairs. Each pair is still independently validated inside
 * `fixSemanticDuplicate` (slug regex, folder allowlist, existence) so a crafted
 * request cannot escape the wiki folder.
 *
 * ELIGIBILITY IS DECIDED HERE, ON THE SERVER, BEFORE THE FIRST MERGE. A batch
 * deletes pages with nobody reading a preview, and measured "high" answers
 * included transaction-costs-of-ai / transportation-sector-ai. So a pair runs
 * only if its names are spelling variants AND this machine remembers a `yes`,
 * high-confidence answer about the two openings on disk now. The list comes
 * from the client, so nothing it says about confidence is read. Anything else is
 * reported as `ineligible` and never run. Decided up front, because an earlier
 * merge in this batch legitimately rewrites a kept page's opening. Pairs that
 * cannot be resolved or whose page is gone pass through: fixSemanticDuplicate
 * refuses them with their own reasons and writes nothing. A Flip is honoured:
 * the answer is about the pair, in either direction.
 *
 * NOTE for anyone summing the counts: `merged + stale + skipped + ineligible +
 * errors === total`. `stale` was carved OUT of `skipped` in v3.53.0.
 *
 * @param {string}   domain
 * @param {object[]} pairs       [{keepSlug, keepFolder, removeSlug, removeFolder}]
 * @param {function} onProgress  ({done, total, pair, status, missing?}) => void
 * @returns {Promise<{merged:number, stale:number, skipped:number, ineligible:number, errors:number, total:number, results:object[]}>}
 */
async function batchRefusals(wikiDir, domain, list) {
  const refusals = new Map();
  const checks = await loadDuplicateChecks(domain);
  for (let i = 0; i < list.length; i++) {
    const resolved = resolveSemanticDupePair(wikiDir, list[i]);
    if (!resolved || resolved.missingReason) continue; // refused later, with its own reason
    if (!isSpellingVariant(resolved.keepSlug, resolved.removeSlug)) { refusals.set(i, 'names-differ'); continue; }
    const rec = checks.get(pairKey(resolved.keepFolder, resolved.keepSlug, resolved.removeFolder, resolved.removeSlug));
    if (!rec || rec.verdict !== 'yes' || rec.confidence !== 'high') { refusals.set(i, 'not-high-confidence'); continue; }
    const { keepPath, removePath } = resolved;
    const [keepText, removeText] = await Promise.all([readFile(keepPath, 'utf8'), readFile(removePath, 'utf8')]);
    const now = openingsHash(resolved.keepFolder, resolved.keepSlug, pageOpening(keepText),
      resolved.removeFolder, resolved.removeSlug, pageOpening(removeText));
    if (rec.openings !== now) refusals.set(i, 'page-changed');
  }
  return refusals;
}

export async function fixSemanticDuplicatesBatch(domain, pairs, onProgress = () => {}) {
  return withHealthUndo(domain, { kind: 'semanticBatch', title: (s) => describeFixChange('semanticBatch', null, s) },
    () => fixSemanticDuplicatesBatchNow(domain, pairs, onProgress));
}

async function fixSemanticDuplicatesBatchNow(domain, pairs, onProgress) {
  const wikiDir = wikiPath(domain);
  const list = Array.isArray(pairs) ? pairs : [];
  const total = list.length;
  const results = [];
  let merged = 0, stale = 0, skipped = 0, ineligible = 0, errors = 0;
  const refusals = await batchRefusals(wikiDir, domain, list);

  for (let i = 0; i < total; i++) {
    const pair = list[i] || {};
    if (refusals.has(i)) {
      const reason = refusals.get(i);
      ineligible++;
      results.push({ keepSlug: pair.keepSlug, removeSlug: pair.removeSlug, status: 'ineligible', reason });
      try { onProgress({ done: i + 1, total, pair, status: 'ineligible', reason }); } catch { /* best-effort */ }
      continue;
    }
    let status = 'skipped';
    let reason = null;
    let missing = null;
    try {
      // MUST go through normaliseFixOutcome. fixSemanticDuplicate returns an
      // OBJECT on a refusal now, and `{ok: false}` is TRUTHY — a bare
      // `const ok = await …` here would report every refused pair as merged.
      // That is v3.0.17's recorded lesson (`{"pages": []}` is truthy) and the
      // same shape fixIssue's own loop carries a comment about.
      const outcome = normaliseFixOutcome(await fixSemanticDuplicate(wikiDir, pair));
      reason = outcome.reason;
      missing = outcome.missing;
      status = outcome.ok
        ? 'merged'
        : (SEMANTIC_STALE_REASONS.has(outcome.reason) ? 'stale' : 'skipped');
    } catch (err) {
      status = 'error';
      console.error(`[health] Batch merge failed for "${pair.removeSlug}" → "${pair.keepSlug}": ${err.message}`);
    }
    if (status === 'merged') merged++;
    else if (status === 'error') errors++;
    else if (status === 'stale') stale++;
    else skipped++;
    results.push({
      keepSlug: pair.keepSlug,
      removeSlug: pair.removeSlug,
      status,
      ...(status === 'merged' || !reason ? {} : { reason }),
      ...(missing ? { missing } : {}),
    });
    try {
      onProgress({ done: i + 1, total, pair, status, ...(missing ? { missing } : {}) });
    } catch { /* progress is best-effort */ }
  }

  return { merged, stale, ineligible, skipped, errors, total, results };
}

/**
 * Apply a bulk broken-link fix plan (v3.0.1-beta.16). DESTRUCTIVE.
 *
 * `plan` is the array produced by `planBrokenLinkFixes` (health-ai.js):
 *   [{ linkText, action: 'retarget'|'strip', target?: slug }]
 *
 * For each entry, every `[[linkText]]` / `[[linkText|alias]]` occurrence across
 * the domain is either:
 *   • retarget → `[[target]]` / `[[target|alias]]`   (target re-validated on disk)
 *   • strip    → the link's display text without brackets (alias label if present,
 *                otherwise the link text) — the user's chosen behaviour for links
 *                that point at no real page.
 *
 * Walks every page ONCE and parses its wikilinks with the SAME regex the scanner
 * uses, so the keys line up exactly. `index.md` / `log.md` are skipped to match
 * the scanner (and to avoid mangling the generated index table). The plan arrives
 * from the client, so every retarget target is re-checked against the on-disk
 * slug inventory — an unknown target is dropped (no-op) rather than written.
 *
 * @returns {Promise<{retargeted, stripped, filesChanged, occurrencesReplaced, totalActions, downgraded}>}
 */
export async function applyBrokenLinkFixes(domain, plan, onProgress = () => {}) {
  return withHealthUndo(domain, { kind: 'brokenLinksPlan', title: (s) => describeFixChange('brokenLinksPlan', null, s) },
    () => applyBrokenLinkFixesNow(domain, plan, onProgress));
}

async function applyBrokenLinkFixesNow(domain, plan, onProgress) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) throw new Error(`No wiki found for domain: ${domain}`);

  // Reuses the gated `listMd` rather than its own readdir: the two used to be
  // written out separately, and only one of them was containment-checked.
  const { ents, cons, sums, valid } = await buildTargetInventory(wikiDir);
  // The deterministic (free) tier's own resolver, rebuilt from the SAME
  // inventory. Its output is re-derived here rather than trusted from the
  // plan's `source` field, which arrives in the request body and can say
  // anything. See the exemption note in the loop below.
  const resolveDeterministic = buildLinkResolver(ents, cons, sums);

  // linkText → { action, target } — last entry wins on duplicate linkText.
  const actions = new Map();
  let downgraded = 0;
  for (const p of (Array.isArray(plan) ? plan : [])) {
    if (!p || typeof p !== 'object' || !p.linkText) continue;
    if (p.action === 'retarget') {
      const target = String(p.target || '').replace(/^(entities|concepts)\//, '');
      if (!target || !valid.has(target)) continue;   // drop unknown / hallucinated targets
      // Re-run the lexical-variant gate SERVER-SIDE (v3.9.1). It used to run
      // only inside planBrokenLinkFixes, and this function's plan arrives in a
      // POST body: the preview the user approved is client-side and is not the
      // thing being applied. A refused pair is DOWNGRADED to strip — never
      // silently applied, and never silently dropped, because dropping it
      // leaves a broken link the report claimed was handled.
      //
      // EXEMPTION, and it is load-bearing: the gate judges the AI's free-form
      // guesses, and it is WRONG for the deterministic tier's output. Pure
      // formatting repairs share no whole token with their target and score
      // Jaccard 0 — `[[r-a-g]]` → `rag`, `[[e-mail]]` → `email` — so gating
      // them blindly downgrades every free fix to `strip`. The first cut of
      // this change did exactly that and section 8d of test-wiki-page.js
      // caught it. The exemption is safe because it is RE-DERIVED, not
      // asserted: a client can only reach it by naming the target the
      // resolver itself produces, which is by construction the right one.
      if (resolveDeterministic(p.linkText) !== target && !isLexicalVariant(p.linkText, target)) {
        actions.set(p.linkText, { action: 'strip' });
        downgraded++;
        continue;
      }
      actions.set(p.linkText, { action: 'retarget', target });
    } else if (p.action === 'strip') {
      actions.set(p.linkText, { action: 'strip' });
    }
  }

  const totalActions = actions.size;
  if (totalActions === 0) {
    return { retargeted: 0, stripped: 0, filesChanged: 0, occurrencesReplaced: 0, totalActions: 0, downgraded };
  }

  const linkRe = /\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g;
  const allFiles = await walkMdFiles(wikiDir);
  let retargeted = 0, stripped = 0, filesChanged = 0, occurrencesReplaced = 0, processed = 0;

  for (const full of allFiles) {
    const rel = relPathOf(wikiDir, full);
    if (rel === 'index.md' || rel === 'log.md') { processed++; continue; }
    const before = await readFile(full, 'utf8');
    let changedHere = 0;
    const replaced = replaceOutsideFences(before, linkRe, (m0, rawInner, alias) => {
      // A table's `[[x\|alias]]`: the backslash belongs to the pipe, as in the scan.
      const inner = alias ? rawInner.replace(/\\$/, '') : rawInner;
      const act = actions.get(inner.trim());
      if (!act) return m0;
      changedHere++;
      if (act.action === 'retarget') { retargeted++; return `[[${act.target}${alias && inner !== rawInner ? '\\' : ''}${alias || ''}]]`; }
      stripped++;
      // Keep readable text: the alias label if the link had one, else the link text.
      return alias ? alias.slice(1).trim() : inner.trim();
    });
    // v3.84.0: a retarget or strip can turn a line into a copy of its
    // neighbour in the same section — drop only the rewritten copy.
    const after = dedupRewrittenBullets(before, replaced);
    if (changedHere > 0 && after !== before) {
      await writeFileAtomic(full, after, 'utf8');
      filesChanged++;
      occurrencesReplaced += changedHere;
    }
    processed++;
    if (processed % 100 === 0) { try { onProgress({ done: processed, total: allFiles.length }); } catch { /* best-effort */ } }
  }
  try { onProgress({ done: allFiles.length, total: allFiles.length }); } catch { /* best-effort */ }

  return { retargeted, stripped, filesChanged, occurrencesReplaced, totalActions, downgraded };
}

/**
 * Apply a bulk orphan-rescue plan (v3.0.1-beta.17). DESTRUCTIVE (additive).
 *
 * `plan` is from `planOrphanRescue` (health-ai.js):
 *   [{ orphanSlug, target, description }]
 *
 * For each entry, injects `- [[orphanSlug]] — description` into the target
 * page's `## Related` section (via injectRelatedLink, which is dedup-safe and
 * creates the section if missing). The target is re-validated against the
 * on-disk entity/concept inventory; self-links and unknown targets are skipped.
 *
 * @returns {Promise<{rescued, skipped, total}>}
 */
export async function applyOrphanRescue(domain, plan, onProgress = () => {}) {
  return withHealthUndo(domain, { kind: 'orphanRescue', title: (s) => describeFixChange('orphanRescue', null, s) },
    () => applyOrphanRescueNow(domain, plan, onProgress));
}

async function applyOrphanRescueNow(domain, plan, onProgress) {
  const wikiDir = wikiPath(domain);
  if (!existsSync(wikiDir)) throw new Error(`No wiki found for domain: ${domain}`);

  // Reuses the gated `listMd` rather than its own readdir: the two used to be
  // written out separately, and only one of them was containment-checked.
  const listSlugs = async (d) => (await listMd(wikiDir, d)).map(f => f.slice(0, -3));
  const [ents, cons] = await Promise.all([listSlugs('entities'), listSlugs('concepts')]);
  const validEnt = new Set(ents), validCon = new Set(cons);

  // The plan arrives from the client, so EVERY field is validated before it
  // touches a page (audit H1/M2): orphanSlug must be a real on-disk slug (it
  // goes inside `[[ ]]`, so a crafted value could otherwise inject a wikilink or
  // markdown), the target must exist, and the description is stripped of
  // bracket sequences that could fabricate extra links.
  const SLUG_RE = /^[a-z0-9][a-z0-9.\-]*$/i;
  const safeSlug = (s) => typeof s === 'string' && SLUG_RE.test(s) && !s.includes('..') && !s.includes('/') && !s.includes('\\');
  const orphanExists = (slug) => validEnt.has(slug) || validCon.has(slug);

  const list = Array.isArray(plan) ? plan : [];
  const total = list.length;
  const seen = new Set();            // dedup (target, orphan) pairs — one write per pair (M1)
  let rescued = 0, skipped = 0, processed = 0;

  for (const p of list) {
    processed++;
    const target = String((p && p.target) || '').replace(/^(entities|concepts)\//, '');
    const orphanSlug = p && p.orphanSlug;
    const dedupKey = `${target}::${orphanSlug}`;
    let ok = false;
    if (
      target && orphanSlug && target !== orphanSlug &&
      safeSlug(target) && safeSlug(orphanSlug) &&
      (validEnt.has(target) || validCon.has(target)) &&   // target exists
      orphanExists(orphanSlug) &&                          // orphan exists (no phantom rescue)
      !seen.has(dedupKey)
    ) {
      seen.add(dedupKey);
      const folder = validEnt.has(target) ? 'entities' : 'concepts';
      const targetPath = wikiFile(wikiDir, folder, target + '.md');
      // Sanitise the description: collapse whitespace and remove `[[`/`]]` so it
      // can never fabricate a wikilink inside the injected bullet.
      const desc = String((p && p.description) || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (targetPath) {
        try { ok = await injectRelatedLink(targetPath, orphanSlug, desc); }
        catch { ok = false; }
      }
    }
    if (ok) rescued++; else skipped++;
    if (processed % 25 === 0) { try { onProgress({ done: processed, total }); } catch { /* */ } }
  }
  try { onProgress({ done: total, total }); } catch { /* */ }

  return { rescued, skipped, total };
}

/**
 * Run every deterministic (auto-fixable) structural fix type in one locked pass
 * (v3.0.1-beta.17). Powers the "Fix N safe issues" one-click button so users
 * don't have to click fix-all per type. Returns per-type and total counts.
 * Reuses fixIssue(domain, type, null) — the same chokepoint as fix-all.
 */
export async function fixAllSafe(domain) {
  return withHealthUndo(domain, { kind: 'fixAllSafe', title: (s) => describeFixChange('fixAllSafe', null, s) },
    () => fixAllSafeNow(domain));
}

async function fixAllSafeNow(domain) {
  // summaryLinkSections runs LAST: the types before it merge pages and rewrite
  // links, which changes which folder a summary's links resolve to.
  const TYPES = ['crossFolderDupes', 'hyphenVariants', 'folderPrefixLinks', 'missingBacklinks', 'brokenLinks', 'summaryLinkSections'];
  const byType = {};
  let fixed = 0, total = 0, distinct = 0;
  for (const type of TYPES) {
    try {
      const r = await fixIssue(domain, type, null);  // brokenLinks fix-all only touches suggestedTarget rows
      byType[type] = r;
      fixed += r.fixed || 0;
      total += r.total || 0;
      distinct += Number.isInteger(r.distinct) ? r.distinct : (r.total || 0);
    } catch (err) {
      byType[type] = { fixed: 0, total: 0, error: err.message };
    }
  }
  return { fixed, total, distinct, byType };
}
