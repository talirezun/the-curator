import { readdir, readFile, writeFile, mkdir, unlink, rm, rename as fsRename, stat } from 'fs/promises';
import { localDateStamp } from './local-date.js';
import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDomainsDir } from './config.js';
import { writeFileAtomic } from './atomic-write.js';
import { acquireFileLock } from './write-registry.js';
import { moveToTrash, countFiles } from './trash.js';
import { composeMergedPage, composeReusedPage, findLostLines, hasLeadingFrontmatter } from './page-merge.js';
import { isWindowsReservedName } from './reserved-names.js';
import { PUBLISHED_VALUE_RE } from './published-date.js';
import { relPathOf, readSavedAnswer } from './page-path.js';
import { cloudMark, withCloudMark } from './cloud-brain.js';

// v3.0.1-beta.8: every wiki write goes through writeFileAtomic so a
// process-kill mid-write (e.g. /api/restart killing the old process while
// an ingest is mid-flight) leaves either the old file or the new file
// intact — never a truncated zero-byte file. See src/brain/atomic-write.js
// for the rationale and the same-directory-tempfile invariant.

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function domainPath(domain) {
  return path.join(getDomainsDir(), domain);
}

export function wikiPath(domain) {
  return path.join(getDomainsDir(), domain, 'wiki');
}

export function rawPath(domain) {
  return path.join(getDomainsDir(), domain, 'raw');
}

/**
 * Every domain on disk.
 *
 * ── AN ABSENT FOLDER IS AN EMPTY LIST; AN UNREADABLE ONE IS AN ERROR ────────
 *
 * These two cases are NOT collapsed, and the distinction is the whole point of
 * the try/catch. "There is no domains folder" is a true and complete answer to
 * "what domains do you have?" — zero — and it is the state of every fresh
 * install. "There is a folder and I am not allowed to read it" is a fault, and
 * reporting THAT as an empty wiki would hide a real problem behind a screen
 * inviting the user to start over. So ONLY `ENOENT` returns []; `EACCES`,
 * `ENOTDIR` (a FILE sitting where the folder should be — a broken install),
 * `ELOOP` and everything else still throw and still reach the user as an error.
 *
 * ── Why this is fixed here and not only by creating the directory ──────────
 *
 * `ensureDefaultDomainsDir()` (config.js) provisions the DEFAULT location at
 * startup, which is what a packaged app's first run needs. It deliberately
 * does NOT create a user-configured `domainsPath` — that folder is the user's,
 * and its absence means something. This layer is what keeps THAT case from
 * rendering as a failure: an unmounted drive or a renamed folder shows an
 * empty wiki rather than a stack-trace string, and the app stays usable.
 *
 * Reported from a real v3.30.0 install: on a fresh packaged app the Domains
 * view rendered "Could not load domains: ENOENT … scandir '…/The Curator/
 * domains'" in BOTH the sidebar and the main pane, beside a Getting Started
 * panel telling the user to create their first domain. The app was not broken;
 * it was empty. The UI already had a correct empty state for zero domains — it
 * simply never got there, because the read threw.
 */
export async function listDomains() {
  const base = getDomainsDir();
  let entries;
  try {
    entries = await readdir(base, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  const candidates = entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .map(e => e.name);

  // A directory is only a "domain" if it has a CLAUDE.md schema. This protects
  // against ghost directories left behind after a sync deletion (git doesn't
  // track empty dirs, so `domains/<name>/wiki/` can stay on disk after the
  // remote deleted everything inside it).
  const real = [];
  for (const name of candidates) {
    const schemaPath = path.join(base, name, 'CLAUDE.md');
    try {
      const s = await stat(schemaPath);
      if (s.isFile()) real.push(name);
    } catch { /* no schema → not a real domain */ }
  }
  return real;
}

/**
 * Refuse a domain name that is not one of the real domains on disk.
 *
 * ── THIS IS AN ALLOW-LIST, AND IT IS THE ONLY CONTAINMENT CHECK ─────────────
 * `listDomains()` is the single authority on what a domain IS (a directory
 * under the domains root carrying a CLAUDE.md schema). Membership in its
 * result is therefore a stricter guarantee than any path-shape test could
 * give: `..%2fsomething`, an absolute path, a symlinked directory and a
 * ghost folder left by a sync deletion are all simply absent from the list.
 *
 * Deliberately NOT a second `resolveInside`-style check. Two hand-maintained
 * copies of a containment guard is what produced the v3.2.0 CRITICAL, so this
 * function exists so that the routes which need one can SHARE it rather than
 * each writing four lines of `listDomains().includes(...)` that can drift.
 *
 * `err.status = 404` because "no such domain" is a missing resource, matching
 * what routes/wiki.js, routes/domains.js and routes/memory.js already return.
 * The name is echoed back the way every one of those routes echoes it; it
 * reaches the client only inside a JSON string.
 */
export async function assertKnownDomain(domain) {
  const domains = await listDomains();
  if (!domains.includes(domain)) {
    const err = new Error(`Unknown domain: ${domain}`);
    err.status = 404;
    err.code = 'UNKNOWN_DOMAIN';
    throw err;
  }
}

/**
 * Returns true if the domain's CLAUDE.md declares `readonly: true` in its
 * YAML frontmatter. Used by Phase 4 MCP write tools (and the in-app Compile
 * + Health write paths) to refuse direct writes to Shared Brain mirror
 * domains (Decision 7 — docs/shared-brain-design.md).
 *
 * Returns false for:
 *   - personal domains (no readonly flag)
 *   - missing CLAUDE.md
 *   - empty / unparseable frontmatter
 *   - frontmatter where readonly is not strictly === true
 *
 * Deliberately conservative: any uncertainty defaults to "writable" so we
 * never block a legitimate write because of a parse glitch. Combined with
 * the readonly write being enforced by the MCP tools, this means a user
 * with a corrupted CLAUDE.md still has functional writes — at worst, the
 * readonly intent is temporarily lost until they fix the file.
 *
 * Tiny regex-based frontmatter parser — no YAML library dependency. We only
 * need to check a single boolean field, not parse arbitrary YAML.
 *
 * @param {string} domain  domain slug
 * @returns {Promise<boolean>}
 */
export async function isDomainReadonly(domain) {
  if (typeof domain !== 'string' || !domain) return false;
  const claudeMdPath = path.join(domainPath(domain), 'CLAUDE.md');
  let content;
  try {
    content = await readFile(claudeMdPath, 'utf8');
  } catch {
    return false; // no CLAUDE.md → not a domain we recognise → don't block
  }
  return parseReadonlyFlag(content);
}

/**
 * The readonly-frontmatter PARSER, split out of isDomainReadonly so that a
 * caller which has ALREADY read CLAUDE.md can reach the same verdict without
 * reading the file a second time — see getDomainStats, which needs both the
 * display name and this flag out of one read.
 *
 * It is a SPLIT, not a copy. Two hand-maintained copies of a predicate is the
 * v3.2.0 CRITICAL shape, and this one decides whether a Shared Brain mirror
 * accepts writes, so a drift between them would be a correctness bug and not
 * merely an inconsistency. isDomainReadonly is now `read the file, then call
 * this` and holds no parsing of its own; every behaviour documented on it —
 * missing/empty/unparseable frontmatter, and any value that is not literally
 * `true` — is decided here and nowhere else.
 *
 * Exported so scripts/test-domain-stats.js can drive the parser directly and
 * assert the two entry points cannot disagree.
 *
 * @param {string} content  raw CLAUDE.md text
 * @returns {boolean}
 */
export function parseReadonlyFlag(content) {
  if (typeof content !== 'string' || !content) return false;
  // Match opening "---\n", then capture everything up to the closing "\n---\n" or "\n---" at EOF.
  // Anchored at very start of file (no leading whitespace allowed in YAML frontmatter).
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  if (!fmMatch) return false;
  const fmBody = fmMatch[1];
  // Look for "readonly: true" — tolerant of indentation, quotes, and case.
  // Reject any value that's not literal true (so "readonly: false", "readonly: yes",
  // "readonly: 1", etc. don't accidentally enable readonly mode).
  const readonlyMatch = fmBody.match(/^[ \t]*readonly[ \t]*:[ \t]*(.+?)[ \t]*(#.*)?$/mi);
  if (!readonlyMatch) return false;
  const value = readonlyMatch[1].trim().toLowerCase();
  // Strip optional quotes
  const unquoted = value.replace(/^["']|["']$/g, '');
  return unquoted === 'true';
}

export async function readSchema(domain) {
  const schemaFile = path.join(getDomainsDir(), domain, 'CLAUDE.md');
  return readFile(schemaFile, 'utf8');
}

export async function readWikiPages(domain) {
  const wikiDir = wikiPath(domain);
  const pages = [];
  await collectMarkdown(wikiDir, wikiDir, pages);
  return pages;
}

async function collectMarkdown(baseDir, dir, pages) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectMarkdown(baseDir, full, pages);
    } else if (entry.name.endsWith('.md')) {
      const content = await readFile(full, 'utf8');
      // The page's identity: `/` on every system (page-path.js).
      pages.push({ path: relPathOf(baseDir, full), content });
    }
  }
}

/**
 * Inject YAML frontmatter into every wiki page before writing.
 *
 * Strategy:
 *   - LLM is instructed NOT to produce YAML (--- blocks) — it stays inside
 *     safe markdown territory so nothing can break the JSON response.
 *   - This function extracts any inline Tags:/Type:/Source: fields the LLM
 *     did write, builds a clean YAML block, prepends it, and removes the
 *     now-redundant inline fields from the body.
 *   - If the LLM somehow included a --- block anyway, we leave it as-is.
 */
/** Normalise a single tag to a valid Obsidian tag (no spaces, no special chars). */
function slugTag(t) {
  return t.trim().toLowerCase()
    .replace(/&/g, 'and')           // "r&d" → "rand" → then dedupe dashes → "rand"... actually better: "r-and-d"
    .replace(/\s+/g, '-')           // spaces → hyphens
    .replace(/[^a-z0-9\-_/]/g, '')  // strip anything else (keep / for type/concept)
    .replace(/-{2,}/g, '-')         // collapse double-hyphens
    .replace(/^-|-$/g, '');         // trim leading/trailing hyphens
}

/**
 * Normalise LLM-returned paths to the three canonical folders.
 * Any folder the LLM invents (people/, tools/, models/, companies/, etc.)
 * is redirected to entities/ since invented categories are almost always
 * entity-like. Root-level .md files (no subfolder) go to concepts/.
 */
const CANONICAL = new Set(['entities', 'concepts', 'summaries']);

function normalizePath(relativePath) {
  // Special-case the two app-managed root files — they are NOT pages and
  // must never be redirected into entities/ or concepts/. Without this guard
  // the second branch below treats their basename as an unknown folder and
  // returns 'entities/' (no filename), which the basename-guard in writePage
  // then rejects. Latent bug pre-v2.5.2 — fixed when MCP write tools landed
  // because the in-app pipeline used writeIndex() directly and silently lost
  // the LLM's index updates without anyone noticing.
  if (relativePath === 'index.md' || relativePath === 'log.md') {
    return relativePath;
  }
  // Root-level files (no slash) → concepts/
  if (!relativePath.includes('/')) {
    return 'concepts/' + relativePath;
  }
  // If the first path segment is not one of the three canonical folders → entities/
  const folder = relativePath.split('/')[0];
  if (!CANONICAL.has(folder)) {
    return 'entities/' + relativePath.slice(folder.length + 1);
  }
  return relativePath;
}

/** Extract bullet lines (starting with "- ") from a named ## section of a wiki page. */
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
 * Normalise a bullet line for deduplication.
 * For Related-style bullets that contain [[link]] targets, compare by link
 * target only — so "- [[foo]] — description A" and "- [[foo]] — description B"
 * are treated as duplicates and only one is kept.
 */
export function dedupKey(line) {
  // v3.84.0: a LINK-ONLY bullet (`- [[x]]`, `- [[x|Alias]]`) keys on its target
  // with the alias stripped, so the two spellings of one link are one bullet.
  // Bullets with prose keep the historical key (first link's inner text, alias
  // included) — widening that would merge prose bullets that merely share a link.
  const onlyLink = linkOnlyTarget(line);
  if (onlyLink !== null) return onlyLink.toLowerCase();
  const linkMatch = line.match(/\[\[([^\]]+)\]\]/);
  if (linkMatch) return linkMatch[1].toLowerCase().trim();
  return line.toLowerCase().trim();
}

/**
 * The dedup key of a bullet in a named section. In Key Facts every bullet keys on its
 * whole normalised line: facts that open with the same link (`- [[corvane]] Fleet
 * tier: €13,800`, `- [[auth-service]] must never log tokens`) are different facts, and
 * the first-link key dropped all but one, with no warning (an audit measured 5 → 2).
 * Every other section keeps dedupKey, so nothing else changes.
 */
export function sectionDedupKey(sectionName, line) {
  if (/^key facts$/i.test(String(sectionName).trim())) return line.trim().toLowerCase().replace(/\s+/g, ' ');
  return dedupKey(line);
}

/**
 * The target of a bullet that is ONLY a wikilink — `- [[x]]` or `- [[x|Alias]]`,
 * nothing else on the line but whitespace — with the alias stripped and the
 * target trimmed. Case preserved. null for anything else.
 */
function linkOnlyTarget(line) {
  const m = String(line).match(/^\s*-\s+\[\[([^\]\n]+?)\]\]\s*$/);
  if (!m) return null;
  const target = m[1].split('|')[0].trim();
  return target || null;
}

/** Every wikilink target in `text` (inner text before `|`, trimmed), in order. */
function wikilinkTargets(text) {
  const out = [];
  for (const m of String(text).matchAll(/\[\[([^\]\n]+?)\]\]/g)) {
    const t = m[1].split('|')[0].trim();
    if (t) out.push(t);
  }
  return out;
}

/** Inject extra bullet lines into a named ## section, skipping duplicates. */
function injectBulletsIntoSection(content, sectionName, extraBullets) {
  if (!extraBullets.length) return content;
  const re = new RegExp(`^##\\s+${sectionName}\\s*$`, 'i');
  const lines = content.split('\n');
  // Fenced lines are code, not headings or links: without this, a `##` in code splits the section,
  // a link in code suppresses the real backlink, and open code swallows lines written below it.
  const block = blockLineFlags(content);
  const blocks = [];
  fenceRuns(content, blocks);
  const openMarker = blocks.at(-1)?.end === null ? blocks.at(-1).marker : null;

  // Collect dedup keys for bullets already present outside code, and check whether the section exists.
  const seen = new Set();
  let inSection = false;
  let sectionExists = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!block[i] && re.test(line))                 { inSection = true; sectionExists = true; continue; }
    if (inSection && !block[i] && /^##/.test(line)) { inSection = false; }
    if (inSection && !block[i] && line.startsWith('- ')) seen.add(sectionDedupKey(sectionName, line));
  }
  const newBullets = extraBullets.filter(b => !seen.has(sectionDedupKey(sectionName, b)));
  if (!newBullets.length) return content;

  // If section doesn't exist outside code, close any unclosed fence first so the new section is not swallowed.
  if (!sectionExists) {
    const base = openMarker ? `${content.trimEnd()}\n${openMarker}` : content.trimEnd();
    return base + `\n\n## ${sectionName}\n` + newBullets.join('\n') + '\n';
  }

  // Re-scan and inject at end of section, before any trailing blank lines
  const result = [];
  inSection = false;
  let injected = false;
  let pendingBlanks = []; // hold blank lines so bullets land before them

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!block[i] && re.test(line)) { inSection = true; result.push(line); continue; }

    if (inSection) {
      if (line.trim() === '') {
        pendingBlanks.push(line); // defer — inject bullets before blank lines
        continue;
      }
      if (!block[i] && /^##/.test(line) && !injected) {
        // Flush: bullets first, then the deferred blanks, then the new heading
        result.push(...newBullets);
        result.push(...pendingBlanks);
        injected = true;
        inSection = false;
        pendingBlanks = [];
      } else {
        // Non-blank, non-heading content — flush deferred blanks normally
        result.push(...pendingBlanks);
        pendingBlanks = [];
      }
    }

    result.push(line);
  }

  // Section was the last section — close unclosed code here (not in later sections) so bullets land outside it.
  if (inSection && !injected) {
    if (openMarker) result.push(openMarker);
    result.push(...newBullets);
    result.push(...pendingBlanks);
  } else if (pendingBlanks.length) {
    result.push(...pendingBlanks);
  }

  return result.join('\n');
}

/**
 * Merge an existing wiki page with newly-generated content.
 * Strategy:
 *   - Bullet-accumulating sections (Key Facts, Related, etc.): union of bullets.
 *   - Prose sections (Summary, Definition, etc.): use incoming.
 * Since 2026-11-06 writePage uses this only to replace a stub page; a real page goes
 * through page-merge.js, which loses no line.
 *   - Sections only in existing: preserved via bullet injection logic above.
 */
/**
 * Parse all `## Section` headings in a markdown document and collect the
 * bullet lines under each. Returns a Map of section-name → array of bullet
 * lines (trimmed). Used by diffBulletSections() to compute change records.
 */
function parseAllBulletSections(content) {
  const sections = new Map();
  const lines = content.split('\n');
  let currentSection = null;
  for (const line of lines) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      currentSection = heading[1].trim();
      if (!sections.has(currentSection)) sections.set(currentSection, []);
      continue;
    }
    if (currentSection && /^\s*[-*]\s/.test(line)) {
      sections.get(currentSection).push(line.trim());
    }
  }
  return sections;
}

/**
 * Compare bullet sections between existing and final content.
 * Returns the section names whose bullet count grew, and the total bullet delta.
 * Bullet-count growth is a hint, not a deep diff — sufficient for the v2.5.0
 * "what changed" panel; a re-ordering or one-for-one swap won't be flagged
 * (status='updated' + bytesBefore≠bytesAfter still accurately signals change).
 */
function diffBulletSections(existing, final) {
  const existingSections = parseAllBulletSections(existing);
  const finalSections = parseAllBulletSections(final);
  const sectionsChanged = [];
  let bulletsAdded = 0;
  const allNames = new Set([...existingSections.keys(), ...finalSections.keys()]);
  for (const name of allNames) {
    const before = existingSections.get(name) || [];
    const after = finalSections.get(name) || [];
    if (after.length > before.length) {
      sectionsChanged.push(name);
      bulletsAdded += (after.length - before.length);
    }
  }
  return { sectionsChanged, bulletsAdded };
}

/**
 * The page cut into runs inside and outside code fences. A link in a fence is an
 * example, not a link: the scan does not count it and a repair does not edit it. An
 * unclosed fence runs to the end of the page, as a markdown reader treats it.
 * Shared by Health (health.js) and the ingest/compile link tidy (tidyWrittenLinks).
 * `blocks` receives each fence by its lines (`end`: the line after it, null when nobody closed it) for page-merge.js. It has no
 * reader of its own: text it placed "after" the code was code for the list tidy here, and came once more at every save.
 */
export function fenceRuns(content, blocks = []) {
  const runs = [];
  let open = null;
  for (const [i, line] of content.split(/(?<=\n)/).entries()) {
    const t = line.trimEnd();
    let fenced = open !== null;
    if (open !== null) {
      if (t.trim().length >= open.length && new RegExp(`^ {0,3}\\${open[0]}+$`).test(t)) { open = null; blocks.at(-1).end = i + 1; }
    } else {
      const m = t.match(/^ {0,3}(\x60{3,}|~{3,})/);
      if (m) { open = m[1]; fenced = true; blocks.push({ start: i, end: null, marker: open }); }
    }
    const last = runs[runs.length - 1];
    if (last && last.fenced === fenced) last.text += line;
    else runs.push({ text: line, fenced });
  }
  return runs;
}

/**
 * Template headings a model sometimes runs into their first sentence:
 * `## Definition A baseline monetary floor…` on ONE line (measured on a Flash-Lite
 * ingest, 2026-11-14). Deliberately narrow (an audit found the first version split
 * real headings such as `## Related Work by J. Smith et al.`): only these names, only
 * `##`/`###`, the name followed directly (or after a colon) by a word that opens a
 * sentence (A, An, The, This, These, That, Those, It, Its, Each, Every, Our, Their),
 * at least five words, and the line's LAST character is a full stop or an
 * exclamation mark, not after an abbreviation (et al., e.g., vs., Dr., an initial).
 * `## Overview of Node.js vs. Deno`, `## Summary — What changed?` and
 * `## Key Facts (as of 1 Jan. 2027)` never split.
 */
const SWALLOW_HEADINGS = ['Definition', 'Overview', 'Summary', 'Key Points', 'Key Takeaways', 'Key Facts', 'Key Figures', 'Examples', 'Related', 'Notes'];
const SENTENCE_OPENERS = 'A|An|The|This|These|That|Those|It|Its|Each|Every|Our|Their';
const SWALLOW_RE = new RegExp(`^(#{2,3})[ \\t]+(${SWALLOW_HEADINGS.join('|')})(?:[ \\t]*:[ \\t]*|[ \\t]+)((?:${SENTENCE_OPENERS})[ \\t]+\\S.*)$`);
const ABBREVIATION_END_RE = /(?:\b(?:al|etc|e\.g|i\.e|vs|cf|Dr|Mr|Mrs|Ms|Prof|Jr|Sr|Inc|Ltd|Co|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)|\b[A-Z])\.$/;

function splitSwallowedLine(line) {
  const m = line.match(SWALLOW_RE);
  if (!m) return null;
  const rest = m[3].trimEnd();
  if (rest.split(/\s+/).filter(Boolean).length < 5) return null;
  if (!/[.!]$/.test(rest) || ABBREVIATION_END_RE.test(rest)) return null;
  return [`${m[1]} ${m[2]}`, '', rest];
}

/**
 * Split a known template heading from the sentence it swallowed (see SWALLOW_HEADINGS).
 * Deterministic; frontmatter and fenced code are never touched. writePage applies it
 * only when the CALLER says the content is fresh model output (`opts.splitHeadings`,
 * passed by ingest's page writes); content read from disk and written back (hub
 * linkify, a Shared Brain mirror pull, compile, the MCP) is never passed through it.
 */
export function splitSwallowedHeadings(text) {
  const src = String(text);
  if (!/^#{2,3}[ \t]+(Definition|Overview|Summary|Key|Examples|Related|Notes)/m.test(src)) return src;
  const fm = src.match(LEADING_FRONTMATTER_RE);
  const head = fm ? fm[0] : '';
  let changed = false;
  const body = fenceRuns(src.slice(head.length)).map((run) => {
    if (run.fenced) return run.text;
    return run.text.split('\n').map((line) => {
      const eol = line.endsWith('\r') ? '\r' : '';
      const parts = splitSwallowedLine(eol ? line.slice(0, -1) : line);
      if (!parts) return line;
      changed = true;
      return parts.map((p) => p + eol).join('\n');
    }).join('\n');
  }).join('');
  return changed ? head + body : src;
}

/**
 * Apply a text rewrite outside code only: fenced blocks and inline `code` spans pass
 * through byte-identical. A [[link]] written inside backticks is an identifier the
 * source spelled that way, not a link to tidy.
 */
export function outsideCode(fn) {
  return (text) => fenceRuns(String(text)).map((run) => {
    if (run.fenced) return run.text;
    // Split on inline code spans (same-length backtick runs, one line).
    return run.text.split(/((`+)[^`\n]+\2(?!`))/).map((seg, i) => {
      // String.split with two groups yields [text, span, ticks, text, span, ticks, …].
      const k = i % 3;
      if (k === 1) return seg;        // the code span itself
      if (k === 2) return '';         // the captured backtick run (already in the span)
      return fn(seg);
    }).join('');
  }).join('');
}

// A leading YAML block, as repairSummaryLayout reads it. Lazy `(?:...)?` stops at the
// nearest closing `---`, including empty `---\n---` (otherwise it spans to a later rule).
const LEADING_FRONTMATTER_RE = /^---\r?\n(?:[\s\S]*?\r?\n)??---[ \t]*(?:\r?\n|$)/;

/** One flag per `text.split('\n')` line: true for frontmatter and fenced lines. */
function blockLineFlags(text) {
  // Ask splitPage before masking the head: a leading `---` rule is body text, or a `## Related` above the next rule is missed.
  const fm = hasLeadingFrontmatter(text) ? text.match(LEADING_FRONTMATTER_RE) : null;
  const head = fm ? fm[0] : '';
  const flags = head ? head.replace(/\n$/, '').split('\n').map(() => true) : [];
  for (const run of fenceRuns(text.slice(head.length))) {
    const lines = run.text.replace(/\n$/, '').split('\n');
    for (const _ of lines) flags.push(run.fenced);
  }
  return flags;
}

/** True when `re` matches a line of `text` outside frontmatter and fenced code. */
export function hasFieldOutsideCode(text, re) {
  const s = String(text ?? '');
  const code = blockLineFlags(s);
  return s.split('\n').some((line, i) => !code[i] && re.test(line));
}

/**
 * A summary the model wrote without a `Source:` line gets one: at the end, or above
 * the page where the end is inside a code block nobody closed (it would stay there).
 */
export function withSourceLine(content, name) {
  const re = /^source:.*\S/i;
  if (hasFieldOutsideCode(content, re)) return content;
  const atEnd = content.replace(/\s*$/, '\n') + `Source: ${name}\n`;
  return hasFieldOutsideCode(atEnd, re) ? atEnd : `Source: ${name}\n${content}`;
}

/**
 * After a line-for-line link rewrite (`before` → `after`, same line count),
 * drop each bullet line the rewrite CHANGED that is now IDENTICAL to another
 * bullet in the same section (headings of any level delimit sections).
 *
 * Deliberately narrower than dedupBulletsKeepingText: Health's rewriters
 * (fix a broken link, apply an AI broken-link plan, repoint links after a
 * merge) are a SECOND write surface and must not apply writePage's first-link
 * key to prose bullets the user never asked them to touch. Only lines the
 * rewrite produced can be dropped, and only when a copy remains — so a
 * rewrite never leaves `- [[x]]` twice and never loses a line's content.
 * Returns `after` unchanged when the line counts differ (not a line rewrite).
 */
export function dedupRewrittenBullets(before, after) {
  const a = String(before).split('\n');
  const b = String(after).split('\n');
  if (a.length !== b.length || before === after) return after;
  // Frontmatter and fenced lines are not the page's sections or bullets: a `# comment`
  // in a fence is no heading, and a fenced `- [[x]]` holds no key, so neither drops a
  // body line.
  const block = blockLineFlags(String(before));
  // Section id per line; bullets grouped by section.
  const sectionOf = new Array(b.length);
  let sec = 0;
  for (let i = 0; i < b.length; i++) {
    if (!block[i] && /^#{1,6}\s/.test(b[i])) sec++;
    sectionOf[i] = sec;
  }
  const isBullet = (l, i) => !block[i] && l.startsWith('- ');
  // Identical text only (trimmed). `[[x]]` vs `[[x|Alias]]` is NOT merged
  // here: the rewriters preserve aliases verbatim, and dropping the aliased
  // line would lose the label a user wrote.
  const keyOf = (l) => l.trim();
  // Keys held by UNCHANGED bullets — a rewritten copy of one of those goes.
  const held = new Map(); // section → Set(keys)
  const hold = (s, k) => { if (!held.has(s)) held.set(s, new Set()); held.get(s).add(k); };
  for (let i = 0; i < b.length; i++) {
    if (isBullet(b[i], i) && a[i] === b[i]) hold(sectionOf[i], keyOf(b[i]));
  }
  const out = [];
  for (let i = 0; i < b.length; i++) {
    const line = b[i];
    if (isBullet(line, i) && a[i] !== line) {
      const k = keyOf(line);
      const s = sectionOf[i];
      if (held.has(s) && held.get(s).has(k)) continue; // a copy remains
      hold(s, k);                                       // first rewritten copy stays
    }
    out.push(line);
  }
  return out.join('\n');
}

// ── Summary link sections (v3.84.0) ─────────────────────────────────────────
//
// A summary lists its pages in two sections: `## Entities Mentioned` and
// `## Concepts Introduced or Referenced` (the canonical headings of the domain
// template in generateClaudemd and of compile's summary contract). Until
// v3.84.0 syncSummaryEntities put EVERY written page — entities AND concepts —
// under Entities Mentioned (measured on the maintainer's articles domain:
// 2,969 of 4,936 Entities-Mentioned links resolve to concepts), and link
// rewrites after the dedup left identical lines (200 across articles +
// projects). tidySummaryLinkSections is the one deterministic repair, used by
// syncSummaryEntities (every new write) and by Health's `summaryLinkSections`
// fix (existing wikis).

export const SUMMARY_ENTITIES_HEADING = 'Entities Mentioned';
export const SUMMARY_CONCEPTS_HEADING = 'Concepts Introduced or Referenced';

/** Which folder a link target resolves to — the Health rule. 'entity' | 'concept' | null. */
function classifyLinkTarget(target, entitySlugs, conceptSlugs) {
  let t = String(target).trim();
  if (t.startsWith('entities/')) return entitySlugs.has(t.slice(9)) ? 'entity' : null;
  if (t.startsWith('concepts/')) return conceptSlugs.has(t.slice(9)) ? 'concept' : null;
  if (t.includes('/')) return null;               // summaries/… or anything nested
  if (entitySlugs.has(t)) return 'entity';        // bare: entities/ first …
  if (conceptSlugs.has(t)) return 'concept';      // … then concepts/
  return null;                                    // broken — never moved
}

/** A bullet's class: every link in it resolves to the same folder, else null. */
function classifyBullet(line, entitySlugs, conceptSlugs) {
  const targets = wikilinkTargets(line);
  if (!targets.length) return null;
  let cls = null;
  for (const t of targets) {
    const c = classifyLinkTarget(t, entitySlugs, conceptSlugs);
    if (!c) return null;
    if (cls && cls !== c) return null;
    cls = c;
  }
  return cls;
}

/** [start, end) line ranges of the first `## Entities Mentioned` / concepts section. */
function findSummaryLinkSections(lines) {
  const eRe = new RegExp(`^##\\s+${SUMMARY_ENTITIES_HEADING}\\s*$`, 'i');
  const cRe = new RegExp(`^##\\s+${SUMMARY_CONCEPTS_HEADING}\\s*$`, 'i');
  const find = (re) => {
    const h = lines.findIndex(l => re.test(l));
    if (h < 0) return null;
    let end = lines.length;
    for (let i = h + 1; i < lines.length; i++) {
      if (/^#{1,6}\s/.test(lines[i])) { end = i; break; }
    }
    return { heading: h, start: h + 1, end };
  };
  return { E: find(eRe), C: find(cRe) };
}

/** Lines outside both sections, blank lines dropped — what the tidy may never change. */
function outsideSummaryLinkSections(content) {
  const lines = content.split('\n');
  const { E, C } = findSummaryLinkSections(lines);
  const inside = (i) => (E && i >= E.heading && i < E.end) || (C && i >= C.heading && i < C.end);
  return lines.filter((l, i) => !inside(i) && l.trim() !== '');
}

/**
 * The HARD GUARD for any summary-link tidy: the set of link targets on the
 * page and every non-blank line outside the two sections must be exactly the
 * same before and after. Returns null when `after` is safe to write, else the
 * reason. Exported so the guard is tested on its own, not only through a
 * tidy that (when correct) never trips it.
 */
export function summaryTidyGuard(before, after) {
  const setOf = (s) => [...new Set(wikilinkTargets(s))].sort().join('\n');
  if (setOf(before) !== setOf(after)) return 'link-set-changed';
  const ob = outsideSummaryLinkSections(before);
  const oa = outsideSummaryLinkSections(after);
  if (ob.length !== oa.length || ob.some((l, i) => l !== oa[i])) return 'outside-text-changed';
  return null;
}

// TEST-ONLY seam: replaces the tidy's composition step so a suite can prove
// the guard refuses a lossy result. Never set outside scripts/.
let summaryTidyComposeOverride = null;
export function __setSummaryTidyComposeForTest(fn) {
  summaryTidyComposeOverride = typeof fn === 'function' ? fn : null;
}

function composeSummaryTidy(content, entitySlugs, conceptSlugs) {
  const lines = content.split('\n');
  const { E, C } = findSummaryLinkSections(lines);
  const stats = { duplicateLines: 0, conceptsToMove: 0, entitiesToMove: 0, sampleConcepts: [], sampleEntities: [] };
  if (!E && !C) return { content, stats };

  // Items per destination section, in order: original bullets that stay, then
  // bullets moving in from the other section. `src` = original line index.
  const itemsFor = { E: [], C: [] };
  const moveIn = { E: [], C: [] };
  const sample = (arr, line) => {
    if (arr.length >= 5) return;
    const first = wikilinkTargets(line)[0];
    const t = first ? first.replace(/^(entities|concepts)\//, '') : '';
    if (t && !arr.includes(t)) arr.push(t);
  };
  for (const [name, range] of [['E', E], ['C', C]]) {
    if (!range) continue;
    for (let i = range.start; i < range.end; i++) {
      const line = lines[i];
      if (!line.startsWith('- ')) continue;
      const cls = classifyBullet(line, entitySlugs, conceptSlugs);
      if (name === 'E' && cls === 'concept') { moveIn.C.push({ src: i, line }); stats.conceptsToMove++; sample(stats.sampleConcepts, line); continue; }
      if (name === 'C' && cls === 'entity')  { moveIn.E.push({ src: i, line }); stats.entitiesToMove++; sample(stats.sampleEntities, line); continue; }
      itemsFor[name].push({ src: i, line });
    }
  }

  // Dedup each destination's final list. An identical line goes. A PLAIN
  // link-only line (`- [[x]]`) goes when the section already carries `x`
  // another way: as the FIRST link of a bullet with prose, as an aliased
  // `- [[x|Label]]`, or as an earlier plain `- [[x]]`. First links are what
  // backlinks are built from, so a link that is only a SECOND link elsewhere
  // keeps its own bullet; an aliased or prose line is never dropped for being
  // "the same link" — only a byte-identical copy of it is — so no label or
  // description is ever lost.
  const kept = { E: [], C: [] };
  const isPlain = (line) => /^\s*-\s+\[\[[^\]|\n]+\]\]\s*$/.test(line);
  for (const name of ['E', 'C']) {
    const all = [...itemsFor[name], ...moveIn[name]];
    const carriedElsewhere = new Set();
    for (const it of all) {
      if (isPlain(it.line)) continue;
      const f = wikilinkTargets(it.line)[0];
      if (f) carriedElsewhere.add(f);
    }
    const seenLines = new Set();
    const seenPlain = new Set();
    for (const it of all) {
      const tl = it.line.trim();
      if (seenLines.has(tl)) { stats.duplicateLines++; continue; }
      if (isPlain(it.line)) {
        const only = linkOnlyTarget(it.line);
        if (carriedElsewhere.has(only) || seenPlain.has(only)) { stats.duplicateLines++; continue; }
        seenPlain.add(only);
      }
      seenLines.add(tl);
      kept[name].push(it);
    }
  }

  if (!stats.duplicateLines && !stats.conceptsToMove && !stats.entitiesToMove) return { content, stats };

  // Rebuild. Original bullets stay in place (or are dropped); bullets moving
  // in land after the destination's last original bullet.
  const keepSrc = new Set();
  const insertAfter = new Map(); // line index → lines
  const created = { E: null, C: null };
  for (const name of ['E', 'C']) {
    const range = name === 'E' ? E : C;
    const incoming = [];
    for (const it of kept[name]) {
      if ((range && it.src >= range.start && it.src < range.end)) keepSrc.add(it.src);
      else incoming.push(it.line);
    }
    if (!incoming.length) continue;
    if (range) {
      let last = range.heading;
      for (let i = range.start; i < range.end; i++) if (lines[i].startsWith('- ')) last = i;
      insertAfter.set(last, [...(insertAfter.get(last) || []), ...incoming]);
    } else {
      created[name] = incoming;
    }
  }

  const out = [];
  const inRange = (r, i) => r && i >= r.start && i < r.end;
  for (let i = 0; i < lines.length; i++) {
    // A missing concepts section is created just above Entities Mentioned
    // (the template's order).
    if (created.C && E && i === E.heading) {
      out.push(`## ${SUMMARY_CONCEPTS_HEADING}`, ...created.C, '');
    }
    // A missing Entities section is created right after the concepts section.
    if (created.E && C && i === C.end) {
      if (out.length && out[out.length - 1].trim() !== '') out.push('');
      out.push(`## ${SUMMARY_ENTITIES_HEADING}`, ...created.E, '');
    }
    const line = lines[i];
    const isSectionBullet = (inRange(E, i) || inRange(C, i)) && line.startsWith('- ');
    if (!isSectionBullet || keepSrc.has(i)) out.push(line);
    if (insertAfter.has(i)) out.push(...insertAfter.get(i));
  }
  if (created.E && C && C.end === lines.length) {
    // Concepts section ran to end of file.
    while (out.length && out[out.length - 1] === '') out.pop();
    out.push('', `## ${SUMMARY_ENTITIES_HEADING}`, ...created.E, '');
  }
  return { content: out.join('\n'), stats };
}

/**
 * Tidy a summary's two link sections, deterministically: each bullet whose
 * links all resolve to concepts/ moves from Entities Mentioned to Concepts
 * Introduced or Referenced (and entity-only bullets the other way — a page's
 * FOLDER decides its section), then repeated lines go (identical, or a
 * link-only line whose target the section already lists). Nothing else on
 * the page is touched, and the result is refused by summaryTidyGuard unless
 * every link target and every line outside the two sections survive.
 *
 * @param {string} content
 * @param {{entitySlugs: Set<string>, conceptSlugs: Set<string>}} slugs
 * @returns {{content: string, changed: boolean, refused: string|null, stats: object}}
 */
export function tidySummaryLinkSections(content, { entitySlugs, conceptSlugs }) {
  const text = String(content);
  const composed = summaryTidyComposeOverride
    ? summaryTidyComposeOverride(text, entitySlugs, conceptSlugs)
    : composeSummaryTidy(text, entitySlugs, conceptSlugs);
  if (composed.content === text) return { content: text, changed: false, refused: null, stats: composed.stats };
  const refused = summaryTidyGuard(text, composed.content);
  if (refused) return { content: text, changed: false, refused, stats: composed.stats };
  return { content: composed.content, changed: true, refused: null, stats: composed.stats };
}

/** The entity/concept slug sets of a wiki, from disk. */
async function readEntityConceptSlugs(wikiDir) {
  const slugsIn = async (folder) => {
    try { return new Set((await readdir(path.join(wikiDir, folder))).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3))); }
    catch { return new Set(); }
  };
  return { entitySlugs: await slugsIn('entities'), conceptSlugs: await slugsIn('concepts') };
}

/**
 * Remove blank lines that appear inside bullet-list sections.
 * The LLM sometimes emits two groups of bullets separated by a blank line;
 * this causes the merge logic to place injected bullets after the gap.
 * Running this after every write keeps sections clean unconditionally.
 */
function stripBlanksInBulletSections(content) {
  const ACCUMULATE = new Set([
    'Key Facts', 'Key Ideas', 'Key Points', 'Related',
    'Key Takeaways', 'Entities Mentioned',
    'Concepts Introduced or Referenced', 'Applications', 'Examples',
  ]);
  const lines = content.split('\n');
  const block = blockLineFlags(content);
  const result = [];
  let inSection = false;
  let pendingBlanks = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (block[i]) {
      // Inside code, copy verbatim (blanks and `##` alike) so fences stay whole
      // and never start/end a list section; flush blanks waiting before the fence.
      if (pendingBlanks.length) { result.push(...pendingBlanks); pendingBlanks = []; }
      result.push(line);
      continue;
    }
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch && headingMatch[1] === '##') {
      if (inSection && pendingBlanks.length) {
        // Flush trailing blanks before next heading (keep one for spacing)
        result.push('');
        pendingBlanks = [];
      }
      inSection = ACCUMULATE.has(headingMatch[2].trim());
      result.push(line);
      continue;
    }

    if (inSection) {
      if (line.trim() === '') {
        pendingBlanks.push(line);
        continue;
      }
      if (line.startsWith('- ')) {
        // Drop blanks that appeared between bullets — they're LLM artifacts
        pendingBlanks = [];
      } else {
        result.push(...pendingBlanks);
        pendingBlanks = [];
      }
    }

    result.push(line);
  }

  result.push(...pendingBlanks);
  return result.join('\n');
}

/**
 * After a summary page is written, inject [[summaries/slug]] backlinks into
 * every entity page listed under "Entities Mentioned" in that summary.
 *
 * This creates bidirectional graph connections in Obsidian automatically —
 * every entity knows which summaries reference it, not just the other way around.
 * Safe to call on re-ingest: dedupKey() prevents duplicate backlinks.
 */
/**
 * After writing all pages for an ingest, reconcile the summary's
 * "Entities Mentioned" section with every entity page that was actually
 * written during the ingest.
 *
 * WHY THIS EXISTS:
 * The LLM consistently produces a truncated "Entities Mentioned" list —
 * it might list 5–7 entities while the ingest actually writes 20–30 entity
 * pages. This means most entity pages never receive a [[summaries/...]]
 * backlink unless we repair this. This function closes that gap automatically
 * after every ingest, for any domain and any text type.
 *
 * WHAT IT DOES:
 * 1. Derives entity slugs from the written entity file paths
 * 2. Reads the summary file
 * 3. Injects any missing entity slugs as [[slug]] bullets under
 *    "Entities Mentioned" (using existing dedup logic — safe to call twice)
 * 4. Writes the updated summary back to disk
 * 5. Re-runs injectSummaryBacklinks() so every entity page gets the
 *    [[summaries/slug]] backlink it was missing
 *
 * @param {string} domain          - domain slug (e.g. "articles")
 * @param {string} summaryPath     - relative path (e.g. "summaries/foo.md")
 * @param {string[]} writtenPaths  - all paths returned by writePage() for this ingest
 */
export async function syncSummaryEntities(domain, summaryPath, writtenPaths) {
  const wikiDir = wikiPath(domain);
  const summaryFile = path.join(wikiDir, summaryPath);

  let summaryContent;
  try {
    summaryContent = await readFile(summaryFile, 'utf8');
  } catch {
    console.warn(`[syncSummaryEntities] Could not read summary: ${summaryPath}`);
    return;
  }

  // Build [[slug]] bullets from every entity AND concept path written this ingest.
  //
  // v3.84.0: a page's FOLDER decides its section — entities/ pages under
  // "Entities Mentioned", concepts/ pages under "Concepts Introduced or
  // Referenced". Until v3.84.0 every page went under Entities Mentioned. The
  // reason (the LLM sometimes misclassifies an entity as a concept) is still
  // honoured: what the model CALLED a page never matters here, only where
  // writePage actually put it (writtenPaths are canonical paths, after the
  // cross-folder redirect), and injectSummaryBacklinks reads BOTH sections, so
  // a concept page still receives its backlink.
  const pages = writtenPaths.filter(p => p.startsWith('entities/') || p.startsWith('concepts/'));
  const entityBullets = pages.filter(p => p.startsWith('entities/')).map(p => `- [[${path.basename(p, '.md')}]]`);
  const conceptBullets = pages.filter(p => p.startsWith('concepts/')).map(p => `- [[${path.basename(p, '.md')}]]`);

  if (!pages.length) return;

  // Ignore headings inside code fences (`blockLineFlags`) so `## Notes` in code is never spliced into;
  // when no anchor exists outside code, injectBulletsIntoSection appends the section (closing open code first).
  const findHeading = (text, heading) => {
    const block = blockLineFlags(text), re = new RegExp(`^##\\s+${heading}\\s*$`, 'i');
    return text.split('\n').findIndex((l, i) => !block[i] && re.test(l));
  };
  const ensureSection = (heading, before) => {
    if (findHeading(summaryContent, heading) >= 0) return;
    console.warn(`[syncSummaryEntities] Summary has no "${heading}" section — adding it.`);
    const at = findHeading(summaryContent, before);
    if (at < 0) return;
    const lines = summaryContent.split('\n');
    lines.splice(at, 0, `## ${heading}`, '');
    summaryContent = lines.join('\n');
  };
  if (entityBullets.length) ensureSection(SUMMARY_ENTITIES_HEADING, 'Notes');
  if (conceptBullets.length) {
    const hasEntities = findHeading(summaryContent, SUMMARY_ENTITIES_HEADING) >= 0;
    ensureSection(SUMMARY_CONCEPTS_HEADING, hasEntities ? SUMMARY_ENTITIES_HEADING : 'Notes');
  }

  // Inject missing bullets (concepts first so appended sections keep concepts above entities)
  let updated = injectBulletsIntoSection(summaryContent, SUMMARY_CONCEPTS_HEADING, conceptBullets);
  updated = injectBulletsIntoSection(updated, SUMMARY_ENTITIES_HEADING, entityBullets);
  const stripped = stripBlanksInBulletSections(updated);
  let cleaned = dedupBulletsKeepingText(stripped);

  // Then the same deterministic tidy Health offers for existing wikis: bullets
  // the MODEL filed under the wrong section move to the one their page's folder
  // names, and repeated lines go. Link-preserving by construction AND by its
  // guard (a refused tidy leaves `cleaned` as it was).
  const tidy = tidySummaryLinkSections(cleaned, await readEntityConceptSlugs(wikiDir));
  if (tidy.changed) cleaned = tidy.content;

  await writeFileAtomic(summaryFile, cleaned, 'utf8');

  // Now re-run backlink injection with the complete lists (both sections)
  const summarySlug = path.basename(summaryPath, '.md');
  await injectSummaryBacklinks(summarySlug, cleaned, wikiDir);

  const injected = pages.length;
  // IMPORTANT: every diagnostic in this module MUST use console.error (stderr).
  // src/brain/files.js is imported directly by the MCP server (mcp/server.js)
  // which uses stdout exclusively for JSON-RPC. Any console.log here would
  // poison the JSON-RPC stream and break Claude Desktop with "Unexpected
  // token" parse errors. See v2.5.2 release notes.
  console.error(`[syncSummaryEntities] Synced ${injected} entity/concept slugs into ${summaryPath} and propagated backlinks.`);
}

export async function injectSummaryBacklinks(summarySlug, summaryContent, wikiDir) {
  // Extract the summary title from the # heading for use in the backlink description
  const titleMatch = summaryContent.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : summarySlug;

  // v3.84.0: BOTH link sections. Concept pages now live under "Concepts
  // Introduced or Referenced" (syncSummaryEntities files each page by its
  // folder), so reading Entities Mentioned alone would stop backlinking them.
  const entityBullets = [
    ...extractBulletsFromSection(summaryContent, SUMMARY_ENTITIES_HEADING),
    ...extractBulletsFromSection(summaryContent, SUMMARY_CONCEPTS_HEADING),
  ];
  if (!entityBullets.length) {
    // Summary is missing both link sections — the LLM produced a truncated
    // page. Log a warning so the issue is visible in the server console.
    console.warn(
      `[injectSummaryBacklinks] WARNING: summaries/${summarySlug}.md has no ` +
      `"Entities Mentioned" or "Concepts Introduced or Referenced" links — no backlinks were injected. ` +
      `Consider adding the source again or adding the section manually.`
    );
    return;
  }

  for (const bullet of entityBullets) {
    const linkMatch = bullet.match(/\[\[([^\]]+)\]\]/);
    if (!linkMatch) continue;
    let entityName = linkMatch[1].trim();

    // Strip folder prefix if the LLM included it (e.g. "entities/tali-rezun" → "tali-rezun")
    if (entityName.includes('/')) entityName = entityName.split('/').pop();

    // Pass A: strip title prefix (dr-, mr-, prof-, etc.)
    const stripped = entityName.replace(TITLE_PREFIX_RE, '');
    if (stripped !== entityName) {
      const canonFile = path.join(wikiDir, 'entities', `${stripped}.md`);
      if (existsSync(canonFile)) entityName = stripped;
    }

    // Pass B: resolve to the target file. Order:
    //   1. Exact match in entities/
    //   2. Exact match in concepts/    (matches the scan's resolution order)
    //   3. Hyphen-normalised match in entities/
    //   4. Hyphen-normalised match in concepts/
    //
    // The exact-match passes MUST come before hyphen-normalised fallbacks.
    // Without this, when both `concepts/email.md` and `concepts/e-mail.md` exist,
    // an `[[email]]` bullet would fuzzy-match `e-mail.md` (first alphabetical
    // hyphen-variant) and the backlink would silently land in the wrong file.
    let entityFile = null;
    const exactEntity  = path.join(wikiDir, 'entities', `${entityName}.md`);
    const exactConcept = path.join(wikiDir, 'concepts', `${entityName}.md`);
    if      (existsSync(exactEntity))  entityFile = exactEntity;
    else if (existsSync(exactConcept)) entityFile = exactConcept;
    else {
      const norm = entityName.replace(/-/g, '').toLowerCase();
      try {
        const existing = await readdir(path.join(wikiDir, 'entities'));
        const match = existing.find(f =>
          f.endsWith('.md') && f.replace(/-/g, '').toLowerCase() === norm + '.md'
        );
        if (match) entityFile = path.join(wikiDir, 'entities', match);
      } catch { /* dir may not exist */ }
      if (!entityFile) {
        try {
          const conceptFiles = await readdir(path.join(wikiDir, 'concepts'));
          const match = conceptFiles.find(f =>
            f.endsWith('.md') && f.replace(/-/g, '').toLowerCase() === norm + '.md'
          );
          if (match) entityFile = path.join(wikiDir, 'concepts', match);
        } catch { /* dir may not exist */ }
      }
      if (!entityFile) continue;
    }

    try {
      let entityContent = await readFile(entityFile, 'utf8');
      const backlink = `- [[summaries/${summarySlug}]] — ${title}`;
      entityContent = injectBulletsIntoSection(entityContent, 'Related', [backlink]);
      entityContent = stripBlanksInBulletSections(entityContent);
      await writeFileAtomic(entityFile, entityContent, 'utf8');
    } catch (err) {
      console.warn(`[injectSummaryBacklinks] Failed to update ${entityName}: ${err.message}`);
    }
  }
}

/**
 * Inject a single backlink into a specific entity/concept page's Related section.
 *
 * Unlike `injectSummaryBacklinks`, this function does NOT re-resolve slug names;
 * it trusts the caller's resolved `entityFilePath`. This matters for the Wiki
 * Health "Fix" action, where the scan has already resolved which file is missing
 * a backlink — re-resolving from the summary could hit hyphen-variant files
 * (e.g. writing to `concepts/e-mail.md` when the scan pointed at `concepts/email.md`).
 *
 * Returns true if the file was modified, false if the backlink already existed.
 */
export async function injectSingleBacklink(entityFilePath, summarySlug, summaryTitle) {
  if (!existsSync(entityFilePath)) return false;
  const backlink = `- [[summaries/${summarySlug}]] — ${summaryTitle}`;
  let content = await readFile(entityFilePath, 'utf8');
  const before = content;
  content = injectBulletsIntoSection(content, 'Related', [backlink]);
  content = stripBlanksInBulletSections(content);
  if (content === before) return false;
  await writeFileAtomic(entityFilePath, content, 'utf8');
  return true;
}

/**
 * Inject a generic wikilink bullet into a target file's "Related" section.
 *
 * Used by v2.4.4+ AI orphan rescue: adds `- [[linkSlug]] — description` to
 * the target's Related section, dedup-safe against existing bullets via the
 * existing `injectBulletsIntoSection` machinery.
 *
 * Unlike `injectSingleBacklink`, this helper does NOT enforce the
 * "summaries/" folder prefix — callers pass whatever slug syntax they need
 * (bare `rag`, folder-qualified `summaries/foo`, etc.). The link-target
 * dedup key comparison already handles both cases.
 *
 * @param {string} targetFilePath — absolute path to the target .md file
 * @param {string} linkSlug       — the slug inside `[[ ]]` (bare or folder-qualified)
 * @param {string} description    — prose after the em-dash
 * @returns {Promise<boolean>}    — true if the file changed
 */
export async function injectRelatedLink(targetFilePath, linkSlug, description) {
  if (!existsSync(targetFilePath)) return false;
  const cleanDesc = String(description || '').replace(/\s+/g, ' ').trim();
  const bullet = cleanDesc
    ? `- [[${linkSlug}]] — ${cleanDesc}`
    : `- [[${linkSlug}]]`;
  let content = await readFile(targetFilePath, 'utf8');
  const before = content;
  content = injectBulletsIntoSection(content, 'Related', [bullet]);
  content = stripBlanksInBulletSections(content);
  if (content === before) return false;
  await writeFileAtomic(targetFilePath, content, 'utf8');
  return true;
}

/**
 * Parse a markdown body into a Map of `## Heading` → full block text
 * (the heading line plus every line until the next `#`/`##` heading or EOF).
 * Frontmatter and the top-level `# Title` are ignored — we only key on
 * level-2 section headings, which is the convention for the wiki body.
 * Used by mergeWikiPage to detect prose sections the incoming page dropped.
 */
function extractSectionMap(content) {
  const lines = content.split('\n');
  const map = new Map();
  let currentName = null;
  let buffer = [];
  // Keys are lowercased so a heading that differs only in case between the
  // existing and incoming page (the LLM is not case-stable across ingests —
  // "## Definition" vs "## definition") is treated as the SAME section. Without
  // this, the prose-preservation pass would append the existing section as a
  // duplicate, and an ACCUMULATE section could be both bullet-injected AND
  // appended (double content). The bullet helpers already match case-insensitively
  // via the 'i' regex flag — this keeps the section logic consistent (audit fix).
  const flush = () => {
    if (currentName !== null) map.set(currentName.toLowerCase(), buffer.join('\n').replace(/\s+$/, ''));
  };
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    const h1 = /^#\s+/.test(line);
    if (h2) {
      flush();
      currentName = h2[1].trim();
      buffer = [line];
    } else if (h1) {
      // A level-1 heading ends the current level-2 section without starting one.
      flush();
      currentName = null;
      buffer = [];
    } else if (currentName !== null) {
      buffer.push(line);
    }
  }
  flush();
  return map;
}

export function mergeWikiPage(existingContent, incomingContent) {
  const ACCUMULATE = [
    'Related',
    'Key Facts', 'Key Ideas', 'Key Points',
    'Key Takeaways',
    'Entities Mentioned',
    'Concepts Introduced or Referenced',
    'Applications', 'Examples',
  ];
  let merged = incomingContent;
  for (const section of ACCUMULATE) {
    const existing = extractBulletsFromSection(existingContent, section);
    if (existing.length) merged = injectBulletsIntoSection(merged, section, existing);
  }

  // Prose-section preservation (v3.0.1-beta.15).
  //
  // The incoming page is the base, so any PROSE section (Definition, Summary,
  // Why It Matters, Overview, etc.) the incoming page omits would be lost —
  // exactly what happened when a minimal Compile/Curate edit shipped a thin
  // version of an existing rich page. We only preserve sections the incoming
  // page DROPPED ENTIRELY; if the incoming page includes the heading (even a
  // rewrite), the incoming version still wins — that keeps ingest's
  // "full-document-context rewrite" behaviour intact. Bullet-accumulating
  // sections are handled above (and re-created by injectBulletsIntoSection when
  // missing), so they are skipped here.
  // Lowercased accumulate names so the case-insensitive section keys match.
  const accumulateSet = new Set(ACCUMULATE.map(s => s.toLowerCase()));
  const existingSections = extractSectionMap(existingContent);
  const incomingSections = extractSectionMap(merged);
  const preserved = [];
  for (const [name, block] of existingSections) {
    if (accumulateSet.has(name)) continue;       // bullets handled separately
    if (incomingSections.has(name)) continue;    // incoming has it — incoming wins
    if (!block || !block.trim()) continue;       // nothing worth preserving
    preserved.push(block);
  }
  if (preserved.length) {
    merged = merged.replace(/\s+$/, '') + '\n\n' + preserved.join('\n\n') + '\n';
  }

  return merged;
}

function injectFrontmatter(content, relativePath, today, published = null) {
  const normed = normalizePath(relativePath);
  const type = normed.startsWith('summaries/') ? 'summary'
             : normed.startsWith('concepts/')  ? 'concept'
             : normed.startsWith('entities/')  ? 'entity'
             : null;

  if (!type) return content;  // index.md, log.md — skip

  // If YAML already present (e.g. user ingesting a pre-formatted .md file, or
  // the LLM mirroring the source's frontmatter), sanitize the tags line in
  // place AND ensure the required type/<type> tag is present. Pre-v3.0.1-
  // beta.9 this fast path only sanitised existing tags — if the existing
  // frontmatter had no `tags:` line or its tags didn't include `type/<type>`,
  // the resulting wiki page lacked the type tag entirely, breaking the
  // Obsidian graph-color contract (entities blue, concepts green, summaries
  // purple). Surfaced by the deep-test harness on a real ingest where the
  // source MD had its own frontmatter but no type/summary in tags.
  const typeTag = `type/${type}`;
  // Ask splitPage whether the opening `---` is real frontmatter; a leading horizontal rule must stay body text,
  // or its lines would be edited as YAML and gain a stray `tags: [...]` line.
  if (hasLeadingFrontmatter(content)) {
    // Match the existing frontmatter block — including empty `---\n---` (lazy `(?:...)?` stops
    // at the nearest closing rule instead of spanning to a later `---` or failing to match).
    const fmMatch = content.match(/^(---\r?\n)(?:([\s\S]*?)(\r?\n))??(---[ \t]*(?=\r?\n|$))/);
    if (!fmMatch) {
      // Defensive: looks like FM but doesn't parse — fall through to rebuild
    } else {
      const [, opening, body = '', sep, closing] = fmMatch;
      const eol = sep ?? (opening.endsWith('\r\n') ? '\r\n' : '\n');
      const tagsLineRe = /^(tags:\s*\[)(.*?)(\])/m;
      const tagsMatch = body.match(tagsLineRe);
      let patchedBody;
      if (tagsMatch) {
        // Tags line exists — sanitize + ensure typeTag present
        const inner = tagsMatch[2];
        const fixed = [...new Set(inner.split(',').map(slugTag).filter(Boolean))];
        if (!fixed.includes(typeTag)) fixed.push(typeTag);
        patchedBody = body.replace(tagsLineRe, (_, open, _inner, close) => open + fixed.join(', ') + close);
      } else {
        // No tags line — inject one with at least the type tag (for empty FM this leaves one blank line above it)
        patchedBody = body + (body.endsWith('\n') ? '' : '\n') + `tags: [${typeTag}]`;
      }
      return opening + patchedBody + eol + closing + content.slice(fmMatch[0].length);
    }
  }

  // Extract inline fields outside fenced code (by line index, never whole-text regex).
  const lines = content.split('\n');
  const code = blockLineFlags(content);
  // The whole line or nothing (no `m`): behind a lone CR or a U+2028 the field would take the text before it along.
  // The blanks: every kind that is no line end, a no-break space before the colon too.
  const bare = lines.map((line) => line.replace(/\r$/, ''));
  const find = (re) => bare.findIndex((line, i) => !code[i] && re.test(line));

  const TAGS_RE   = /^Tags:[^\S\r\n\u2028\u2029]*(.+)$/;
  const TYPE_RE   = /^Type:[^\S\r\n\u2028\u2029]*.+$/;
  const SOURCE_RE = /^\*{0,2}source\*{0,2}[^\S\r\n\u2028\u2029]*:[^\S\r\n\u2028\u2029]*(?:\*{2}[^\S\r\n\u2028\u2029]*)?(.+)$/i;
  const DATE_RE   = /^\*{0,2}date ingested\*{0,2}[^\S\r\n\u2028\u2029]*:[^\S\r\n\u2028\u2029]*(?:\*{2}[^\S\r\n\u2028\u2029]*)?(.+)$/i;

  const tagsIdx   = find(TAGS_RE);
  const typeIdx   = find(TYPE_RE);
  const sourceIdx = type === 'summary' ? find(SOURCE_RE) : -1;
  const dateIdx   = type === 'summary' ? find(DATE_RE)   : -1;

  const existing = tagsIdx >= 0
    ? bare[tagsIdx].match(TAGS_RE)[1].split(',').map(slugTag).filter(Boolean)
    : [];

  // Merge extracted tags with the mandatory type tag, deduplicate
  const tags = [...new Set([...existing, `type/${type}`])];

  // Build YAML block
  const yamlLines = ['---', `type: ${type}`];
  if (sourceIdx >= 0) {
    // Sanitise value: strip surrounding quotes the LLM may have added
    const src = bare[sourceIdx].match(SOURCE_RE)[1].trim().replace(/\*+$/, '').trim().replace(/^["']|["']$/g, '');
    yamlLines.push(`source: ${src}`);
  }
  if (dateIdx >= 0) yamlLines.push(`date: ${bare[dateIdx].match(DATE_RE)[1].trim().replace(/\*+$/, '').trim()}`);
  if (type === 'summary' && published) yamlLines.push(`published: ${published}`);
  yamlLines.push(`tags: [${tags.join(', ')}]`, `created: ${today}`, '---', '');

  // Strip the extracted fields by index. Type: goes only when it belongs to Tags:
  // (only blank or Type:/Source:/Date Ingested: lines between them); Source:/Date
  // Ingested: are never stripped from entity or concept pages.
  const drop = [];
  if (tagsIdx >= 0) drop.push(tagsIdx);
  if (typeIdx >= 0 && tagsIdx >= 0) {
    const lo = Math.min(typeIdx, tagsIdx) + 1;
    const hi = Math.max(typeIdx, tagsIdx);
    let belongs = true;
    for (let i = lo; i < hi; i++) {
      if (code[i] || (bare[i].trim() !== '' && !TYPE_RE.test(bare[i]) && !SOURCE_RE.test(bare[i]) && !DATE_RE.test(bare[i]))) {
        belongs = false;
        break;
      }
    }
    if (belongs) drop.push(typeIdx);
  }
  if (sourceIdx >= 0) drop.push(sourceIdx);
  if (dateIdx >= 0) drop.push(dateIdx);
  // A field on the last line leaves the line end before it, as it did before.
  for (const i of [...new Set(drop)].sort((a, b) => b - a)) {
    if (i === lines.length - 1) lines[i] = ''; else lines.splice(i, 1);
  }

  const body = lines.join('\n').trimStart();      // remove any leading blank lines left behind

  return yamlLines.join('\n') + body;
}

// Title prefixes the LLM adds that shouldn't create separate entity files
// Honorific / title prefixes the LLM sometimes attaches to entity slugs.
// Allows an OPTIONAL period after the honorific because the LLM occasionally
// preserves the dot from "Dr." when slugifying — producing "dr.-tali-rezun"
// instead of "dr-tali-rezun". Without the optional `\.?`, Pass A failed to
// strip the prefix and the canonical-slug dedup didn't fire, leaving two
// entity files on disk for the same person (v3.0.1-beta.2 fix).
const TITLE_PREFIX_RE = /^(dr|mr|ms|mrs|prof|professor|the)\.?-/;

/**
 * True when a page path can never be a legitimate wiki page: a NUL byte, a
 * Windows separator, an absolute path, or any `..` segment. Applied to both the
 * raw LLM-supplied path and the normalised one (v3.0.16).
 */
function isUnsafePagePath(p) {
  if (typeof p !== 'string') return true;
  return p.includes('\0') || p.includes('\\') || path.isAbsolute(p) || p.split('/').includes('..');
}

/** index.md, log.md or CLAUDE.md, by itself or in a folder the wiki does not have (`wiki/log.md`). */
function isAppFile(p) {
  const parts = p.trim().split('/').filter((x) => x && x !== '.');
  const name = parts[parts.length - 1] || '';
  return (/^(index|log)\.md$/i.test(name) || name === 'CLAUDE.md') && !CANONICAL.has(parts[0]);
}

// ── A fold: a page the model named differently lands on an existing page ─────
//
// The model wrote about `agents`, or `talirezun`, without reading the page it
// landed on. A fold composes with page-merge.js, the same composer every deleting
// Health merge uses: the existing page is the base and the proposed page's text
// moves over, under `## Merged from` where it has no matching section.
let __foldComposeForTest = null;
/** Test seam, same shape as __setSummaryTidyComposeForTest: prove the guard fires. */
export function __setFoldComposeForTest(fn) { __foldComposeForTest = fn; }

/**
 * Remove repeated bullets from the accumulating sections. Never text: a bullet goes
 * only if the same line is already in the section, or it is a bare `- [[x]]` and the
 * section already names x. (Until v4.22.0 a new page used a second function that
 * kept one bullet per first link: six facts opening with one link became one.)
 *
 * A bullet with lines of its own (a non-blank, non-bullet, non-heading next line,
 * or an indented line after blanks) is never dropped — doing so would orphan its
 * inner list or continuation under an earlier bullet — though its own line is still
 * remembered so a later plain repeat is dropped. Fenced code lines pass verbatim.
 *
 * `fresh`: the page is being written new, so a bare `- [[x]]` also goes when the
 * bullet that says something about x comes after it. On an existing page the order
 * stands, or adding the same source again would change bytes.
 */
function dedupBulletsKeepingText(content, { fresh = false } = {}) {
  const ACCUMULATE = new Set([
    'Key Facts', 'Key Ideas', 'Key Points', 'Related',
    'Key Takeaways', 'Entities Mentioned',
    'Concepts Introduced or Referenced', 'Applications', 'Examples',
  ]);
  const raw = content.split('\n');
  // Recompute flags on this function's own input: stripBlanksInBulletSections
  // removes lines before this runs, so earlier flags would not line up.
  const block = blockLineFlags(content);
  const result = [];
  let inSection = false;
  let lines = new Set();
  let keys = new Set();
  let bareAt = new Map();   // link -> where its bare bullet stands in `result`
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i];
    if (block[i]) {
      // Lines inside code fences are not bullets and must not seed `lines`/`keys`,
      // or a `- x` in code would drop a real bullet below (or be dropped itself).
      result.push(line);
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h && h[1] === '##') {
      inSection = ACCUMULATE.has(h[2].trim());
      lines = new Set();
      keys = new Set();
      bareAt = new Map();
    } else if (inSection && line.startsWith('- ')) {
      // Case kept: on a write that may not lose text, `- Foo` and `- foo` are two lines.
      const norm = line.trim();
      const key = dedupKey(line);
      const bare = linkOnlyTarget(line) !== null;
      let k = i + 1;
      while (k < raw.length && raw[k].trim() === '') k++;
      const hasOwn = k < raw.length && (k > i + 1 ? /^[ \t]/.test(raw[k]) : !raw[k].startsWith('- ') && !/^#{1,6}\s/.test(raw[k]));
      if (!hasOwn && (lines.has(norm) || (bare && keys.has(key)))) continue;
      if (fresh && bare && !hasOwn) bareAt.set(key, result.length);
      else if (!bare && bareAt.has(key)) { result[bareAt.get(key)] = null; bareAt.delete(key); }
      lines.add(norm);
      keys.add(key);
    }
    result.push(line);
  }
  return result.filter((l) => l !== null).join('\n');
}

// A page The Curator wrote because the AI failed: "Re-ingest to fix" must fix it,
// so a stub is the one existing page the incoming text replaces.
const STUB_MARK_RE = /^> ⚠ \*\*Stub (page|summary)\b/m;
/** The lines The Curator writes in a stub's banner, every version of them. `> Planned:` is v4.22.0's. */
const STUB_BANNER_RE = /^> (?:⚠ \*\*Stub (?:page|summary) — [^*]*\*\*|(?:The planned page summary is below\. )?(?:Add|Re-ingest) ".*" (?:again )?to fix(?: this)?[.,]|or delete this file and .* if you want the slug recomputed\.|Planned: .*)$/;
const STUB_OWN_LINE_RE = /^(?:Source: .*|Date Ingested: .*|Tags: stub, type\/\w+|\(no summary captured\))$/;
const plainWords = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Is this text NOTHING BUT a stub: our frontmatter, title, banner, and the links the app
 * adds itself? null when it holds anything else, such as a line a person or an agent typed
 * under the banner, or a banner that ended up in a page with text (v4.21.1 and before merged
 * it into existing pages). `line` is a plain line under the banner: before v4.22.0 the
 * plan's line stood there, where nothing tells it from a person's (isUnwrittenPage does).
 */
export function stubShape(text, slug = null) {
  let body = String(text ?? '').replace(/\r\n/g, '\n');
  if (!STUB_MARK_RE.test(body)) return null;
  const fm = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(body);
  if (fm) {
    for (const l of fm[1].split('\n')) {
      const tags = /^tags: \[(.*)\]$/.exec(l);
      if (tags ? !tags[1].split(',').every((t) => /^(?:stub|type\/\w+)$/.test(t.trim())) : !/^(?:type|created|updated|source|published): /.test(l)) return null;
    }
    body = body.slice(fm[0].length);
  }
  const out = { planned: '', line: '' };
  let section = null; let banner = false; let title = false;
  for (const raw of body.split('\n')) {
    const l = raw.trimEnd();
    if (!l.trim()) continue;
    const h = /^## (Related|Entities Mentioned|Concepts Introduced or Referenced)$/.exec(l);
    if (h) { section = h[1]; continue; }
    if (section) {
      if (!(section === 'Related' ? /^- \[\[summaries\/[^\]]+\]\](?: — .*)?$/ : /^- \[\[[^\]]+\]\]$/).test(l)) return null;
    } else if (/^# /.test(l) && !title && !banner) {
      if (slug !== null && plainWords(l) !== plainWords(slug)) return null;
      title = true;
    } else if (STUB_BANNER_RE.test(l)) {
      banner = true;
      if (l.startsWith('> Planned: ')) out.planned = l.slice(11).trim();
    } else if (!STUB_OWN_LINE_RE.test(l)) {
      if (out.line || out.planned || !banner) return null;
      out.line = l.trim();
    }
  }
  return banner ? out : null;
}

/**
 * THE one test for "this page is not written yet": what writePage replaces, what a source's
 * row counts and what its press asks for. Everything else is a page with text and never
 * loses a line. An older stub's plain line must be the one the plan gave the page, which
 * index.md still holds; any other line is somebody's text.
 * @returns {Promise<{planned: string}|null>}
 */
export async function isUnwrittenPage(domain, relPath, text) {
  const slug = path.basename(relPath, '.md');
  const shape = stubShape(text, slug);
  if (!shape) return null;
  if (!shape.line) return { planned: shape.planned === '(no summary captured)' ? '' : shape.planned };
  const { parseIndex } = await import('./wiki-index.js');
  const mine = plainWords(shape.line);
  const known = (parseIndex(await readIndex(domain)).rows || []).some((r) => {
    if (String(r.target || '').split('/').pop().toLowerCase() !== slug.toLowerCase()) return false;
    const said = plainWords(r.description);
    return said !== '' && (said === mine || (said.length >= 40 && mine.startsWith(said)));
  });
  return known ? { planned: shape.line } : null;
}

/**
 * The deterministic link tidy for one domain as it is on disk right now.
 *   Folder prefixes: the LLM writes [[concepts/rag]] or [[entities/x]]; [[summaries/x]]
 *     keeps its prefix, since Obsidian routes on it.
 *   `.md`: [[summaries/foo.md]] and [[llama-3.1.md]] lose it, alias kept (v3.0.1-beta.9;
 *     about 15-20% of broken-link reports on real output).
 *   Variant slugs, Pass A: title prefix. Pass B: hyphen-normalised against entities and
 *     concepts. Pass C: prefix-tolerant across all three folders (the-, a-, an-), which
 *     catches [[energy-and-water-footprint-of-generative-ai]] →
 *     [[summaries/the-energy-and-water-footprint-of-generative-ai]].
 */
async function linkRewriterFor(domain) {
  const wiki = wikiPath(domain);
  let entityFiles = [], conceptFiles = [], summaryFiles = [];
  try { entityFiles = (await readdir(path.join(wiki, 'entities'))).filter(f => f.endsWith('.md')); } catch {}
  try { conceptFiles = (await readdir(path.join(wiki, 'concepts'))).filter(f => f.endsWith('.md')); } catch {}
  try { summaryFiles = (await readdir(path.join(wiki, 'summaries'))).filter(f => f.endsWith('.md')); } catch {}

  const entitySlugs = new Set(entityFiles.map(f => f.slice(0, -3)));
  const conceptSlugs = new Set(conceptFiles.map(f => f.slice(0, -3)));

  // Pass C's lookup: key → { folder, slug }, keys hyphen- and article-stripped.
  const ARTICLE_PREFIX_RE = /^(the|a|an)-/;
  const allSlugsMap = new Map();
  for (const [files, folder] of [[entityFiles, null], [conceptFiles, null], [summaryFiles, 'summaries']]) {
    for (const f of files) {
      const s = f.slice(0, -3);
      const key = s.replace(ARTICLE_PREFIX_RE, '').replace(/-/g, '').toLowerCase();
      if (!allSlugsMap.has(key)) allSlugsMap.set(key, { folder, slug: s });
    }
  }

  const variants = (text) => text.replace(/\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g, (match, slug, alias) => {
    // Never touch summaries/ prefixed links or any link containing a sub-path
    if (slug.includes('/')) return match;
    // Already a known canonical entity or concept slug — nothing to do
    if (entitySlugs.has(slug) || conceptSlugs.has(slug)) return match;

    const stripped = slug.replace(TITLE_PREFIX_RE, '');
    if (stripped !== slug && (entitySlugs.has(stripped) || conceptSlugs.has(stripped))) {
      return `[[${stripped}${alias || ''}]]`;
    }

    const norm = slug.replace(/-/g, '').toLowerCase();
    for (const s of entitySlugs) {
      if (s.replace(/-/g, '').toLowerCase() === norm) return `[[${s}${alias || ''}]]`;
    }
    for (const s of conceptSlugs) {
      if (s.replace(/-/g, '').toLowerCase() === norm) return `[[${s}${alias || ''}]]`;
    }

    const hit = allSlugsMap.get(slug.replace(ARTICLE_PREFIX_RE, '').replace(/-/g, '').toLowerCase());
    if (hit) return `[[${hit.folder ? `${hit.folder}/${hit.slug}` : hit.slug}${alias || ''}]]`;
    return match;
  });

  // Never inside code (2026-11-14): a `[[x]]` in backticks or a fence is text the
  // source wrote, and an identifier must stay exactly as written.
  return outsideCode((text) => variants(
    text
      // `[[concepts/x]]` keeps its folder when an entity x exists: the bare name would
      // reach the entity (scan order), and Health writes it so on purpose (2026-11-15).
      .replace(/\[\[(entities|concepts)\/([^\]]+)\]\]/g, (m, folder, rest) =>
        (folder === 'concepts' && entitySlugs.has(rest.split(/[|#]/)[0].trim()) ? m : `[[${rest}]]`))
      .replace(/\[\[([^\]|#\n]+?)\.md(\|[^\]]+)?\]\]/g, '[[$1$2]]')
  ));
}

/**
 * Tidy the links of pages one write run just wrote, once ALL its pages are on disk.
 *
 * writePage's rewriter sees the wiki as it stands at that page's own write, so a link
 * to a page written later in the same run cannot resolve yet, and stays as the model
 * spelled it: `[[AgentLink]]` in a summary written before `entities/agentlink.md`. The
 * reply order decides it, which is why it looked random between runs (Gemini 3.1, 3 of 4
 * runs). A model that writes the page's NAME, `[[Model Context Protocol]]`, never
 * matched at all. Only a target whose letters and digits equal one real page's slug is
 * touched; an acronym or a guess stays as it is, and stays reported.
 *
 * In a sentence the reader keeps the model's wording, through an alias; a list row that
 * is only a link takes the bare slug, so two spellings of one link become one row; a
 * table row takes no alias, because the pipe would split the cell. Words are never
 * touched, only link targets. Frontmatter and code fences (backtick or tilde, indented
 * up to three spaces, unclosed to the end) are left byte-identical.
 *
 * @returns {Promise<number>} pages changed
 */
export async function tidyWrittenLinks(domain, relPaths) {
  const wiki = wikiPath(domain);
  const rewrite = await linkRewriterFor(domain);
  const known = new Map();
  const exact = new Set();
  for (const folder of ['entities', 'concepts']) {
    let files = [];
    try { files = await readdir(path.join(wiki, folder)); } catch { /* none yet */ }
    for (const f of files) {
      if (!f.endsWith('.md')) continue;
      const key = linkNameKey(f.slice(0, -3));
      exact.add(f.slice(0, -3));
      if (key && !known.has(key)) known.set(key, f.slice(0, -3));
    }
  }
  const byName = (line) => line.replace(/\[\[([^\]|#\n/]+?)\]\]/g, (match, target) => {
    if (exact.has(target)) return match;
    const hit = known.get(linkNameKey(target));
    if (!hit) return match;
    const onlyLink = /^\s*[-*+]\s+\[\[[^\]]+\]\]\s*$/.test(line);
    const inTable = line.trimStart().startsWith('|');
    return onlyLink || inTable ? `[[${hit}]]` : `[[${hit}|${target}]]`;
  });
  let changed = 0;
  for (const rel of new Set(relPaths)) {
    const full = path.join(wiki, rel);
    let before;
    try { before = await readFile(full, 'utf8'); } catch { continue; }
    // Frontmatter and code fences stay byte-identical: a fenced link is an example,
    // and frontmatter is metadata. Only the body outside fences is tidied.
    const fm = before.match(LEADING_FRONTMATTER_RE);
    const head = fm ? fm[0] : '';
    const body = fenceRuns(before.slice(head.length))
      .map((r) => (r.fenced ? r.text : rewrite(r.text.split('\n').map(byName).join('\n'))))
      .join('');
    const after = dedupRewrittenBullets(before, head + body);
    if (after === before) continue;
    await writeFileAtomic(full, after, 'utf8');
    changed++;
  }
  return changed;
}

/**
 * Give a summary the parts of its layout it lacks, without touching a line it has.
 *
 * Measured 2026-11-07: Gemini 3.1 left the `# title` off 22 of 24 summaries, Haiku 5.5 off
 * 4 of 6, and the warning told the user that re-ingesting "usually fixes it", which has
 * been false since the identical source stopped adding anything. A title and a source are
 * known without asking a model, so they cost nothing and need no re-ingest. Key Takeaways
 * is the model's own text: it comes from this run's reply when the reply has it.
 *
 * @param {object} parts
 * @param {string} [parts.title]    the source's title (validated by the caller)
 * @param {string} [parts.source]   the source's file name
 * @param {string} [parts.incoming] this run's reply for the page
 * @returns {Promise<string[]>} what was added: 'title', 'source', 'takeaways'
 */
export async function repairSummaryLayout(domain, relPath, { title, source, incoming } = {}) {
  const full = path.join(wikiPath(domain), relPath);
  let before;
  try { before = await readFile(full, 'utf8'); } catch { return []; }
  if (stubShape(before)) return [];
  const eol = /\r\n/.test(before) ? '\r\n' : '\n';
  const fm = before.match(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/);
  let head = fm ? fm[0] : '';
  let body = fm ? before.slice(fm[0].length) : before;
  const added = [];

  const hasTakeaways = (t) => /^#{2,6}[ \t]*key takeaways\b[^\n]*\r?\n(?:(?!^#{1,6}[ \t])[\s\S])*?^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\S/im.test(t);
  if (!hasTakeaways(body) && typeof incoming === 'string') {
    const inc = incoming.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '');
    const m = inc.match(/^#{2,6}[ \t]*key takeaways\b[^\n]*\r?\n(?:(?!^#{1,6}[ \t]).*(?:\r?\n|$))*/im);
    if (m && hasTakeaways(m[0]) && !/^#{2,6}[ \t]*key takeaways\b/im.test(body)) {
      body = `${body.replace(/\s*$/, '')}${eol}${eol}${m[0].trim().split(/\r?\n/).join(eol)}${eol}`;
      added.push('takeaways');
    }
  }
  const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  if (cleanTitle && !/^#[ \t]+\S/m.test(body)) {
    body = `# ${cleanTitle}${eol}${eol}${body.replace(/^\s+/, '')}`;
    added.push('title');
  }
  if (head && typeof source === 'string' && source && !/^source:[ \t]*\S/im.test(head)) {
    head = head.replace(/^---\r?\n/, (m) => `${m}source: ${source}${eol}`);
    added.push('source');
  }
  if (!added.length) return [];
  const after = head + body;
  if (findLostLines(before, '', after).length) return [];
  await writeFileAtomic(full, after, 'utf8');
  return added;
}

/** A link target or slug with case, spaces, hyphens and underscores gone. */
function linkNameKey(name) {
  return String(name).trim().toLowerCase().replace(/[\s_-]+/g, '');
}

/** Said when the AI wrote nothing for a page that already has text. ingest.js counts and folds these. */
export const nothingNewWarning = (page) => `Page "${page}" already has text, and the AI wrote nothing for it from this source, so it was left as it is.`;

/** writePage's no to a page that is there and cannot be read now. `code` and `path` as the disk gave them: the phone's fold goes by both. */
export class PageUnreadableError extends Error {
  constructor(page, file, err) {
    super(`The page "${page}" is there but cannot be read now (${err.code || 'unknown error'}). Nothing was changed on this page.`);
    this.name = 'PageUnreadableError';
    this.code = err.code || 'EIO';
    this.path = file;
  }
}

export async function writePage(domain, relativePath, content, opts = {}) {
  // opts.repeatSource: this same source was ingested into this domain before: the
  // existing page takes no new wording, and opts.onLeftOut(count) hears what went.
  // opts.authored: compile_to_wiki only. Text a person asked to save: composeReusedPage
  // leaves out a list item, or text in a new section, only when the page holds it word for word.
  // opts.keepLines: the caller read this page and rewrote it (hub linkification);
  // used with opts.replace, the dedup still may not drop a line.
  // opts.foldedFrom: the slug the model proposed, when ingest's spelling guard
  // already moved this page onto an existing one (see redirectSemanticDuplicates).
  // writePage's own redirects below set the same fold on themselves.
  // opts.onlyUnwritten: write this exact page and only if it is there and still a stub
  // (the person asked for the pages the AI had not written). No redirect, no backlinks.
  //
  // opts.onWarn (v3.0.16): optional callback(message) so a REFUSED or
  // auto-corrected page becomes visible to the user instead of dying in a
  // console line nobody reads. Contract mirrors the v3.0.4 adapter onWarn
  // rule — a throwing callback must never break the write. Diagnostics go to
  // stderr because this module is imported by the MCP child process (v2.5.2).
  const warn = (msg) => {
    console.warn(`[writePage] ${msg}`);
    if (typeof opts.onWarn === 'function') {
      try { opts.onWarn(msg); } catch { /* observability must not break a write */ }
    }
  };

  // Defensive: callers rely on writePage returning null for unusable input.
  if (typeof relativePath !== 'string' || !relativePath.trim()) {
    warn('Refused a page with a missing or non-string path — nothing was written.');
    return null;
  }

  // opts.replace (v3.0.3+): skip the union merge with the existing file —
  // the incoming content IS the page (replace semantics). Used by Shared
  // Brain mirror pulls so facts deleted from the collective (conflict
  // resolution, GDPR revocation) actually disappear locally instead of
  // being resurrected by the ACCUMULATE-section merge. Every other stage
  // (path normalisation, dedup passes, frontmatter, link normalisation,
  // backlinks) runs unchanged, so this stays the single write path.
  const today = localDateStamp(); // LOCAL calendar day — see ./local-date.js (v3.72.1)

  // 0. The files the app keeps itself are not pages. A model that returned "index.md" or
  //    "log.md" replaced that file whole, and the ingest log was gone (v4.22.0). Only a
  //    caller that maintains one of them says so (opts.appFile). `claude.md` in small
  //    letters is a page about Claude; `concepts/index.md` is a page like any other.
  if (!opts.appFile && isAppFile(relativePath)) {
    warn(`The AI returned "${relativePath}" as a page. The Curator keeps that file itself, so it was left as it is and this text was not saved.`);
    return null;
  }

  // 1. Redirect mis-filed paths to canonical folders
  let canonPath = normalizePath(relativePath);

  // 1a. Containment guard. This MUST run before ANY basename rewriting.
  //     Pre-v3.0.16 the blanket "basename must end in .md" rule was doing
  //     double duty as an accidental traversal defence — "../../etc/passwd"
  //     has no .md basename, so it was refused. Appending .md without an
  //     explicit check would have converted that accident into a real escape
  //     (`entities/../../etc/passwd.md` resolves outside the wiki folder).
  //
  //     Checked on BOTH the raw input and the normalised path: normalizePath
  //     rewrites an absolute path into `entities/<rest>` (contained, but a
  //     silent relocation of something that is unambiguously malformed), so an
  //     `isAbsolute` test on canonPath alone would never fire.
  if (isUnsafePagePath(relativePath) || isUnsafePagePath(canonPath)) {
    warn(`Refused an unsafe page path "${relativePath}" — it is not a valid wiki page path. Nothing was written.`);
    return null;
  }

  // 1b. A path that names a folder but no file (e.g. "entities/") is
  //     unusable — writing it would either crash with EISDIR or, once the
  //     extension is appended below, create a bogus "entities.md" at the root.
  if (canonPath.endsWith('/')) {
    warn(`Refused page path "${relativePath}" — it names a folder, not a page. Its content was not written; add the source again to recover it.`);
    return null;
  }

  // 1c. Normalise underscores → hyphens in the filename portion.
  //     The LLM sometimes mirrors the original PDF filename (e.g. two_worlds_of_code.pdf
  //     → two_worlds_of_code.md). Wiki convention is lowercase-hyphenated slugs.
  {
    const dir = path.dirname(canonPath);
    const base = path.basename(canonPath).replace(/_/g, '-');
    canonPath = dir === '.' ? base : `${dir}/${base}`;
  }

  // 2. Missing (or wrong-cased) .md extension → APPEND it and write the page.
  //     v3.0.16: the model occasionally returns "concepts/concurrency-control"
  //     with no extension. That page was planned, its content was generated
  //     and paid for, and writePage then discarded it with a console line and
  //     nothing in warnings[] — the user had no way to know. This is the same
  //     class of normalisation normalizePath already performs for underscores
  //     and non-canonical folders, so it belongs here rather than in a caller.
  {
    const dir = path.dirname(canonPath);
    let base = path.basename(canonPath);
    if (!/\.md$/i.test(base)) {
      base += '.md';
      warn(`Page path "${relativePath}" was missing the .md extension — wrote it as "${dir === '.' ? base : `${dir}/${base}`}".`);
    } else if (!base.endsWith('.md')) {
      base = base.slice(0, -3) + '.md';       // ".MD" → ".md"
    }
    canonPath = dir === '.' ? base : `${dir}/${base}`;
  }

  // 2a. FLATTEN nested paths to the wiki's one-folder-deep invariant.
  //
  //     The whole app assumes exactly `<canonical-folder>/<slug>.md`. EVERY
  //     consumer is non-recursive: ingest's existing-files scan and all three
  //     of health.js's scans use a flat `readdir` filtered on `.md`. So a page
  //     written at `entities/companies/openai.md` is real on disk and gets an
  //     index row, but is invisible to the existing-files inventory (the model
  //     re-invents it on the next ingest), invisible to the Health scanner, and
  //     every inbound [[openai]] link is reported BROKEN even though the file
  //     exists — while Obsidian, which resolves by basename, shows it as fine.
  //     The app and the vault end up disagreeing about reality.
  //
  //     FLATTEN rather than refuse, for three reasons: (1) it preserves content
  //     the user paid for, which is the whole point of the v3.0.16 writePage
  //     work — refusing would reintroduce the silent-discard failure mode at a
  //     different address; (2) `<folder>/<basename>` is exactly where the page
  //     belongs, so it becomes visible to every consumer; (3) it is the same
  //     move normalizePath already makes for invented folders (`people/` →
  //     `entities/`), so this is one rule applied consistently rather than a new
  //     policy. A collision with an existing page merges via mergeWikiPage,
  //     which is the desired outcome, not a duplicate.
  //
  //     Partly pre-existing — `entities/companies/openai.md` was already
  //     accepted — but 2 above widened it to the extension-less form, so it is
  //     fixed here rather than left for the next reader to trip over.
  {
    const segments = canonPath.split('/');
    if (segments.length > 2) {
      const flattened = `${segments[0]}/${segments[segments.length - 1]}`;
      warn(`Page path "${relativePath}" was nested more than one folder deep — wrote it as "${flattened}". The wiki is flat: pages live directly in entities/, concepts/ or summaries/.`);
      canonPath = flattened;
    }
  }

  // 2b. Final guard: a leading dot means a hidden file, not a page — covers a
  //     bare ".md" and the "..md" that a path of "." would otherwise produce.
  const basename = path.basename(canonPath);
  if (!basename || basename.startsWith('.')) {
    warn(`Refused page path "${relativePath}" — it has no usable filename. Its content was not written; add the source again to recover it.`);
    return null;
  }

  // 3. For entity paths, apply two deduplication passes so the LLM never
  //    creates a variant file when a canonical one already exists.
  //
  //    Pass A — title prefix stripping: "dr-tali-rezun.md" → "tali-rezun.md"
  //    Pass B — hyphen-normalised slug match: "talirezun.md" → "tali-rezun.md"
  //             Strips all hyphens from both the incoming slug and every existing
  //             entity filename; if they match, redirect to the existing file.
  //             This handles any author/entity whose name the LLM hyphenates
  //             differently on different ingests — not just tali-rezun.
  //
  //    v3.81.0: every redirect below (A, B and 3b) now tells the user through
  //    `warn` — "if the pipeline redirects or renames anything the model
  //    produced, a user-visible warning says so". Before, A and B were silent
  //    and 3b reached stderr only, so a page the model wrote as
  //    entities/trust-grader.md could land in concepts/ with nothing on the
  //    ingest report to say where it went. The wording keeps "redirected to
  //    canonical" (the result panel's Auto-fixed bucket) and is aggregated by
  //    ingest.js's AGGREGATABLE_WARNINGS ('variant-redirect', 'cross-folder').
  const requestedPath = canonPath;
  if (canonPath.startsWith('entities/') && !opts.onlyUnwritten) {
    const entitiesDir = path.join(wikiPath(domain), 'entities');
    let filename = canonPath.slice('entities/'.length);

    // Pass A: strip title prefix
    const stripped = filename.replace(TITLE_PREFIX_RE, '');
    if (stripped !== filename) {
      const canonFile = path.join(entitiesDir, stripped);
      if (existsSync(canonFile)) { filename = stripped; canonPath = 'entities/' + stripped; }
    }

    // Pass B: hyphen-normalised match against all existing entity files
    const incomingNorm = filename.replace(/-/g, '').toLowerCase();
    try {
      const existing = await readdir(entitiesDir);
      const match = existing.find(f =>
        f.endsWith('.md') && f.replace(/-/g, '').toLowerCase() === incomingNorm
      );
      if (match && match !== filename) {
        canonPath = 'entities/' + match;
      }
    } catch { /* entities dir may not exist yet on first ingest */ }

    if (canonPath !== requestedPath) {
      warn(`Page "${requestedPath}" is a spelling variant of the existing "${canonPath}" — redirected to canonical "${canonPath}"; its content was merged into that page.`);
    }
  }

  // 3b. Cross-folder dedup — prevent concepts/google.md when entities/google.md
  //     already exists (or vice versa). The LLM sometimes misclassifies entities
  //     as concepts; first-write wins so the existing file's folder is canonical.
  if (!opts.onlyUnwritten && (canonPath.startsWith('entities/') || canonPath.startsWith('concepts/'))) {
    const folder = canonPath.split('/')[0];
    const filename = path.basename(canonPath);
    const siblingFolder = folder === 'entities' ? 'concepts' : 'entities';
    const siblingDir = path.join(wikiPath(domain), siblingFolder);
    const norm = filename.replace(/-/g, '').toLowerCase();
    try {
      const siblingFiles = await readdir(siblingDir);
      const match = siblingFiles.find(f =>
        f.endsWith('.md') && f.replace(/-/g, '').toLowerCase() === norm
      );
      if (match) {
        const target = `${siblingFolder}/${match}`;
        warn(`Page "${canonPath}" already exists in the other folder as "${target}" — redirected to canonical "${target}" (the page that existed first keeps its folder); its content was merged into that page.`);
        canonPath = target;
      }
    } catch { /* sibling dir may not exist yet */ }
  }

  // opts.splitHeadings: the caller vouches this is fresh model output (see splitSwallowedHeadings).
  // opts.published (F4): the source's own publication date, read by ingest from
  // the source text. Recorded ONLY on a summary this write creates: an existing
  // page keeps its frontmatter byte-for-byte (Health's "Add publication dates"
  // is the one way to add it there, previewed and undoable).
  const publishedForNew = typeof opts.published === 'string' && PUBLISHED_VALUE_RE.test(opts.published)
    && canonPath.startsWith('summaries/') && !existsSync(path.join(wikiPath(domain), canonPath))
    ? opts.published : null;
  const framed = injectFrontmatter(content, canonPath, today, publishedForNew);
  const processed = opts.splitHeadings === true ? splitSwallowedHeadings(framed) : framed;
  const fullPath = path.join(wikiPath(domain), canonPath);
  const dir = path.dirname(fullPath);
  await mkdir(dir, { recursive: true });

  // Is this a fold? Only when the NAME moved: a page whose slug and folder are
  // what the model asked for is ordinary reuse, even if its path needed tidying
  // (`people/x.md`, `entities/a/x.md`, a missing `.md`). Never a summary: a
  // re-ingest of the same source merges into its summary by design.
  const canonSlug = path.basename(canonPath, '.md');
  const askedSlug = path.basename(relativePath).replace(/\.md$/i, '');
  const isPagePath = canonPath.startsWith('entities/') || canonPath.startsWith('concepts/');
  let foldLabel = null;
  if (isPagePath) {
    if (typeof opts.foldedFrom === 'string' && opts.foldedFrom) foldLabel = opts.foldedFrom;
    else if (requestedPath !== canonPath || askedSlug !== canonSlug) {
      const fromSlug = path.basename(requestedPath, '.md');
      foldLabel = fromSlug === canonSlug && askedSlug === canonSlug ? requestedPath.replace(/\.md$/, '') : askedSlug;
    }
  }

  // A name Windows keeps for a device is never created; a page already there stays
  // usable. stat, not existsSync: on Windows a device name "exists" in every folder.
  if (isWindowsReservedName(path.basename(canonPath, '.md'))
    && !(await stat(fullPath).then((s) => s.isFile(), () => false))) {
    warn(`Page "${canonPath}" was not written: Windows keeps the name "${path.basename(canonPath, '.md')}" for a device, so the file could not open on a Windows computer. Its content was not saved.`);
    return null;
  }

  // Capture pre-write state once — used both by the merge step below and by
  // the change-record computation after the write.
  //
  // Only "not there" makes a new page. A page that is there and cannot be read now (no right,
  // a fault of the disk, a file iCloud or OneDrive keeps in the cloud) is not written over: its
  // words would be gone without a copy. THROWN, not returned as null: null is "never", and the
  // phone's fold must ask again. `opts.replace` goes on: none of the old text would come into the
  // page anyway, and a Shared Brain's copy must let go of what its people took out.
  let existingContent = '';
  let existedBefore = true;
  try { existingContent = await readFile(fullPath, 'utf8'); }
  catch (err) {
    if (err.code === 'ENOENT') existedBefore = false;
    else if (opts.replace) existedBefore = existsSync(fullPath);
    else throw new PageUnreadableError(canonPath, fullPath, err);
  }

  // 4. Merge with existing content instead of overwriting — bullet-list
  //    sections (Key Facts, Related, etc.) accumulate across ingests.
  //
  //    Owner's decision, 2026-11-06: no write onto an existing page loses a line.
  //    A page that came under another name folds (composeMergedPage). A page the
  //    model named reuses (composeReusedPage). A stub is replaced. Both compose
  //    over link-tidied text, so a link the tidy rewrites is not "new wording".
  let final = processed;
  const skipMerge = canonPath === 'index.md' || canonPath === 'log.md';
  const rewriteLinks = skipMerge ? (t) => t : await linkRewriterFor(domain);
  const onExisting = !skipMerge && existedBefore && !opts.replace && existingContent.trim() !== '';
  const isStub = onExisting && (await isUnwrittenPage(domain, canonPath, existingContent)) !== null;
  if (opts.onlyUnwritten && !isStub) {
    warn(`Page "${canonPath}" was ${existedBefore ? 'written' : 'deleted'} meanwhile, so it was left as it is.`);
    return null;
  }
  // A stub is never written onto a page that is there: it would put "the AI failed to write
  // this" into somebody's text, and that text would then pass for a stub.
  if (onExisting && stubShape(processed)) {
    if (!isStub) warn(nothingNewWarning(canonPath));
    const bytes = Buffer.byteLength(existingContent, 'utf8');
    return { canonPath, status: 'unchanged', bytesBefore: bytes, bytesAfter: bytes, sectionsChanged: [], bulletsAdded: 0 };
  }
  const isFold = onExisting && !isStub && Boolean(foldLabel);
  const isReuse = onExisting && !isStub && !foldLabel;
  const guarded = isFold || isReuse;
  if (isFold && requestedPath === canonPath && askedSlug !== canonSlug && !opts.foldedFrom) {
    // Underscores become hyphens above with no word to the user; on an existing
    // page that is a redirect like any other, so it says so here.
    warn(`Page "${relativePath}" is a spelling variant of the existing "${canonPath}" — redirected to canonical "${canonPath}"; its content was merged into that page.`);
  }
  const leftOut = [];
  const repeats = [];
  if (guarded) {
    // A composer that throws must not fall through to a plain overwrite of the
    // page this exists to protect: it ends at the refusal below.
    try {
      const keepFolder = canonPath.split('/')[0];
      final = (isFold && !opts.repeatSource)
        ? (__foldComposeForTest || composeMergedPage)(rewriteLinks(existingContent), rewriteLinks(processed), { sourceLabel: foldLabel, keepFolder })
        : (__foldComposeForTest || composeReusedPage)(rewriteLinks(existingContent), rewriteLinks(processed), { keepFolder, dropped: leftOut, repeatSource: opts.repeatSource === true, authored: opts.authored === true, repeats });
    } catch {
      final = null;
    }
  } else if (onExisting) {
    try {
      final = mergeWikiPage(existingContent, processed);
      // The stub's links to its summaries, word for word: the merge keeps one line a link.
      for (const l of existingContent.split(/\r?\n/).filter((x) => isStub && /^- \[\[summaries\//.test(x))) {
        if (!final.split('\n').includes(l.trimEnd())) final = final.replace(/^## Related[ \t]*\n+/m, (m) => `${m}${l.trimEnd()}\n`);
      }
    } catch {
      // If merge fails, fall back to plain write — better than crashing
    }
  }
  const refuseWrite = () => {
    warn(`Page "${relativePath}" could not be merged into "${canonPath}" without losing text, so it was not written: "${canonPath}" is unchanged and this page's content did not reach the wiki. Add this source again to try again.`);
    return null;
  };
  if (final === null) return refuseWrite();

  // 5. Strip blank lines that appear inside bullet sections — the LLM sometimes
  //    emits two groups of bullets separated by a blank line. Remove those gaps
  //    so sections stay clean on both first-write and merge paths.
  if (!skipMerge) final = stripBlanksInBulletSections(final);

  // 5a. Remove duplicate bullets from all accumulating sections. Safety net for
  //     cases where the same page is written more than once in a multi-phase
  //     ingest (the LLM returns a page in multiple batches), causing mergeWikiPage
  //     to produce duplicate bullets before the regular dedup can catch them.
  const dedup = (text) => dedupBulletsKeepingText(text, { fresh: !guarded && !opts.keepLines });
  if (!skipMerge) final = dedup(final);

  // 5b-5c. The link tidy (linkRewriterFor). It also runs on the originals before
  //        composing; here it covers a first write and a replace.
  if (!skipMerge) {
    final = rewriteLinks(final);

    // 5d. Dedup AGAIN, after the rewrites (v3.84.0). 5a ran before 5b-5c, and
    //     those passes turn distinct lines into identical ones — `[[concepts/rag]]`
    //     and `[[rag]]`, `[[rag.md]]` and `[[rag]]`, `[[dr-x]]` and `[[x]]` all
    //     become `[[rag]]`/`[[x]]` AFTER the dedup had already let both through.
    //     Measured: 200 identical lines across the maintainer's articles and
    //     projects summaries. Same function, same key as 5a.
    final = dedup(final);

    // 5e. The guarantee, checked on the bytes about to be written. Every line of
    //     the existing page must be here, up to the link tidy (so that is applied
    //     to the original before comparing), and on a fold every line of the moved
    //     page too. A reuse may leave out wording that repeats the page, and says
    //     so below. findLostLines shares no tokenizer with the composers, so a shape
    //     of markdown nobody thought of costs one refused page, never the text of
    //     the page it landed on.
    if (guarded) {
      const moved = (isFold && !opts.repeatSource) ? rewriteLinks(processed) : '';
      if (findLostLines(rewriteLinks(existingContent), moved, final).length) return refuseWrite();
    }
  }

  // If the pipeline drops what the model produced, the report says so. One line per
  // page; aggregated across pages at the ingest chokepoint ('reworded').
  if (opts.repeatSource) {
    if (leftOut.length && typeof opts.onLeftOut === 'function') opts.onLeftOut(leftOut.length);
  } else if (leftOut.length) {
    const short = (x) => (x.length > 80 ? `${x.slice(0, 80)}…` : x);
    // An agent reads this reply and can act on each passage, so it gets more than one example.
    const sample = opts.authored === true ? leftOut.slice(0, 10).map(short).join('"; "') : short(leftOut[0]);
    warn(`Page "${canonPath}": ${leftOut.length} passage${leftOut.length === 1 ? '' : 's'} not added, because ${leftOut.length === 1 ? 'it' : 'they'} looked mostly like what the page already says (for example "${sample}"). A real new point can be among them: compare the source with the page.`);
  }
  if (repeats.length) {
    const named = repeats.slice(0, 10).map((x) => `"${x.length > 80 ? `${x.slice(0, 80)}…` : x}"`).join('; ');
    warn(`Page "${canonPath}": ${repeats.length} passage${repeats.length === 1 ? '' : 's'} not added, because the page already has ${repeats.length === 1 ? 'it' : 'them'} word for word (${named}${repeats.length > 10 ? `; and ${repeats.length - 10} more` : ''}).`);
  }

  await writeFileAtomic(fullPath, final, 'utf8');

  // 6. For summary pages, inject [[summaries/slug]] backlinks into every
  //    entity listed under "Entities Mentioned" — builds the full bidirectional
  //    graph automatically so Obsidian shows all connections.
  if (canonPath.startsWith('summaries/') && !opts.onlyUnwritten) {
    const summarySlug = path.basename(canonPath, '.md');
    await injectSummaryBacklinks(summarySlug, final, wikiPath(domain));
  }

  // Compute change record — what callers (ingest, compile, MCP) report to users.
  // canonPath is the actual path written to disk (may differ from input after
  // redirects by Pass A, Pass B, step 3b, or normalizePath()).
  const bytesBefore = Buffer.byteLength(existingContent, 'utf8');
  const bytesAfter = Buffer.byteLength(final, 'utf8');
  let status;
  if (!existedBefore) status = 'created';
  else if (existingContent === final) status = 'unchanged';
  else status = 'updated';

  const { sectionsChanged, bulletsAdded } = (existedBefore && !skipMerge && status === 'updated')
    ? diffBulletSections(existingContent, final)
    : { sectionsChanged: [], bulletsAdded: 0 };

  return {
    canonPath,
    status,
    bytesBefore,
    bytesAfter,
    sectionsChanged,
    bulletsAdded,
  };
}

export async function appendLog(domain, entry) {
  const logFile = path.join(wikiPath(domain), 'log.md');
  // A wiki built elsewhere (Obsidian, Logseq, a plain folder) often has no
  // log.md. It is created, with the heading a new domain gets, rather than
  // failing a write whose pages are already on disk (and, for an ingest, paid
  // for). Any other read error still throws.
  let existing;
  try {
    existing = await readFile(logFile, 'utf8');
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
    await mkdir(path.dirname(logFile), { recursive: true });
    existing = `# Ingest Log — ${domain}\n`;
  }
  await writeFileAtomic(logFile, existing + entry + '\n', 'utf8');
}

export async function readIndex(domain) {
  const indexFile = path.join(wikiPath(domain), 'index.md');
  try { return await readFile(indexFile, 'utf8'); } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw new PageUnreadableError('index.md', indexFile, err);
  }
}

export async function writeIndex(domain, content) {
  const indexFile = path.join(wikiPath(domain), 'index.md');
  await writeFileAtomic(indexFile, content, 'utf8');
}

// ── Conversations ─────────────────────────────────────────────────────────────

export function conversationsPath(domain) {
  return path.join(getDomainsDir(), domain, 'conversations');
}

// Longest search string this will act on. A query is a substring test run
// once per conversation body, so an unbounded one is a cheap way for a
// scripted client to make the server do real work per request; 200 is far
// past any real search and keeps the cap a fact rather than a guess. Over
// the cap the query is TRUNCATED, never refused: a truncated query still
// returns a superset of what the full one would (a prefix matches at least
// as much), so the failure direction is "too many rows", never a silent
// empty result that reads as "you have no such conversation".
export const CONVERSATION_SEARCH_MAX_CHARS = 200;

/**
 * Does this conversation match a search query, and WHERE?
 *
 * Returns null for no match, otherwise 'title' or 'message'. Title is
 * checked first because it is the cheap case and the one the UI already
 * shows — a conversation whose title matches never needs its bodies read.
 *
 * WHY THE BODIES ARE SCANNED AT ALL. A conversation's title is its first
 * user message truncated at 57 characters (src/brain/chat.js), so before
 * this, everything said after the opening line of a thread was unreachable
 * by search — the longer and more useful the conversation, the smaller the
 * fraction of it that could be found. Bodies are scanned HERE, on the
 * server, rather than shipped to the client, because listConversations
 * already parses every conversation file in its loop: the messages are
 * in memory at this exact moment and scanning them costs no extra I/O,
 * whereas sending them would multiply the sidebar payload by the whole
 * transcript of every thread in the domain.
 *
 * Case-insensitive: `needle` arrives already lowercased (normalised once by
 * the caller rather than per-conversation), and each haystack is lowercased
 * here. Exported for the offline suite.
 */
export function matchConversation(conv, needle) {
  if (!needle) return null;
  if (typeof conv?.title === 'string' && conv.title.toLowerCase().includes(needle)) return 'title';
  const messages = Array.isArray(conv?.messages) ? conv.messages : [];
  for (const m of messages) {
    if (typeof m?.content === 'string' && m.content.toLowerCase().includes(needle)) return 'message';
  }
  return null;
}

/**
 * List a domain's conversations, newest first — by `updatedAt ?? createdAt`
 * since v3.72.0 (see compareConversationRows).
 *
 * `opts.q` filters them. An absent, non-string, or whitespace-only query is
 * NO FILTER — the full list, byte-identical to the pre-search behaviour —
 * so every existing caller (and the route with no `q` parameter) is on
 * exactly the path it was on before.
 *
 * A filtered row carries `matchField` ('title' | 'message') so the sidebar
 * can say WHY a conversation matched when the reason is not visible in the
 * title it renders. Unfiltered rows carry no such field: there is no match
 * to explain, and adding `matchField: null` to every row would put a value
 * on the wire that means nothing.
 */
export async function listConversations(domain, opts = {}) {
  const dir = conversationsPath(domain);
  // ── A READ PATH CREATES NOTHING ───────────────────────────────────────────
  // This used to be `await mkdir(dir, {recursive: true})`. Cross-origin GETs
  // are exempt from the CSRF guard BY DESIGN (a GET is not the browser-driven
  // mutation vector), so `GET /api/chat/<anything>` was a directory-creation
  // primitive any web page in the user's browser could reach — recursive, so
  // it made every missing parent too. The route now refuses a domain that is
  // not on the allow-list, which closes the reachable half; this closes the
  // shape itself, so no future caller can reintroduce it.
  //
  // ENOENT reads as "no conversations", which is what an empty directory
  // already returned — so the ANSWER is unchanged for every legitimate caller,
  // only the side effect is gone. Any other error (EACCES, ENOTDIR) still
  // throws: "we could not look" must never be served as "there is nothing".
  let entries;
  try {
    entries = await readdir(dir);
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  const rawQuery = typeof opts.q === 'string' ? opts.q : '';
  const needle = rawQuery.slice(0, CONVERSATION_SEARCH_MAX_CHARS).trim().toLowerCase();
  const convs = [];
  for (const f of entries.filter(f => f.endsWith('.json'))) {
    try {
      const raw = await readFile(path.join(dir, f), 'utf8');
      const conv = JSON.parse(raw);
      // messageCount is read BEFORE any filtering decision so the number the
      // sidebar shows is the conversation's real length, never a count of
      // matching messages — those are two different facts and the row label
      // ("12 messages") claims the first one.
      const row = {
        id: conv.id,
        title: conv.title,
        createdAt: conv.createdAt,
        messageCount: conv.messages.length,
      };
      // ── v3.72.0: THREE ADDITIVE FACTS, EACH ONLY WHEN IT WAS RECORDED ──────
      // `domain` is the STORAGE PATH's answer, never the file's own `domain`
      // key: the folder a file sits in is where the app will read, write and
      // delete it, and a synced or hand-edited file can claim anything.
      row.domain = domain;
      // `updatedAt` is written by sendMessage on every persisted turn since
      // v3.72.0. A conversation written before that has none, and the row then
      // carries NO `updatedAt` — never a copy of createdAt, because "started"
      // and "last used" are two different facts and the list says which one it
      // is showing.
      const updatedAt = conversationStamp(conv.updatedAt);
      if (updatedAt) row.updatedAt = updatedAt;
      // `lastProject` is the project the LAST answer recorded: a name, or null
      // for "this turn had no project pinned". An answer written before v3.72.0
      // has no `project` key at all, and the row then carries no `lastProject`
      // — absent means "not recorded", which a view must render as nothing.
      const lastProject = lastRecordedProject(conv.messages);
      if (lastProject !== undefined) row.lastProject = lastProject;
      if (needle) {
        const matchField = matchConversation(conv, needle);
        if (!matchField) continue;
        row.matchField = matchField;
      }
      convs.push(row);
    } catch { /* skip malformed files */ }
  }
  return convs.sort(compareConversationRows);
}

/**
 * An ISO-shaped timestamp as recorded, or null. A string that does not parse
 * to a real instant is not a timestamp, and a row must not carry it as one.
 */
function conversationStamp(v) {
  return (typeof v === 'string' && v && Number.isFinite(Date.parse(v))) ? v : null;
}

// A project name as a row may carry it. Shape only — the list never opens the
// project, and the view escapes every string it renders — but a synced file is
// untrusted input, so anything that is not a short plain string is dropped
// rather than put on the wire.
const LAST_PROJECT_MAX_CHARS = 64;

/**
 * The project the conversation's LAST assistant message recorded:
 *   a string  — that turn had this project pinned;
 *   null      — that turn recorded "no project";
 *   undefined — that turn predates the record (or the record is malformed).
 * Only the last answer counts: an older turn's project says nothing about the
 * conversation as it stands now.
 */
function lastRecordedProject(messages) {
  if (!Array.isArray(messages)) return undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== 'assistant') continue;
    if (!Object.prototype.hasOwnProperty.call(m, 'project')) return undefined;
    const p = m.project;
    if (p === null) return null;
    if (typeof p === 'string' && p && p.length <= LAST_PROJECT_MAX_CHARS) return p;
    return undefined;
  }
  return undefined;
}

/**
 * Newest first, by LAST USE when it was recorded and by start otherwise
 * (`updatedAt ?? createdAt`). A conversation continued five minutes ago sorts
 * above one started yesterday. An unparseable stamp sorts last rather than
 * poisoning the comparator with NaN (a NaN comparison makes Array#sort's
 * order implementation-defined). Ties break on id so a listing that merges
 * several domains is stable across requests.
 */
export function conversationSortKey(row) {
  const t = Date.parse((row && (row.updatedAt || row.createdAt)) || '');
  return Number.isFinite(t) ? t : -Infinity;
}

function compareConversationRows(a, b) {
  const ka = conversationSortKey(a);
  const kb = conversationSortKey(b);
  if (ka !== kb) return kb > ka ? 1 : -1;
  const ia = String(a && a.id);
  const ib = String(b && b.id);
  return ia < ib ? -1 : ia > ib ? 1 : 0;
}

/**
 * Every conversation in every NON-MIRROR domain, newest first (v3.72.0).
 *
 * One list across domains is the maintainer's decision M1. A Shared Brain
 * mirror (`readonly: true`) is skipped by the SAME predicate every write
 * surface uses: chat never writes a conversation into a mirror (its threads are
 * ephemeral), so a mirror's folder can only hold files that arrived by sync,
 * and those are not this user's conversations.
 *
 * A domain whose folder cannot be read is NAMED in `unreadable`, never silently
 * dropped: "we could not look" must not be served as "there is nothing".
 *
 * @returns {Promise<{conversations: object[], unreadable: string[]}>}
 */
export async function listAllConversations(opts = {}) {
  const domains = await listDomains();
  const all = [];
  const unreadable = [];
  for (const d of domains) {
    if (await isDomainReadonly(d)) continue;
    try {
      const rows = await listConversations(d, { q: opts.q });
      for (const r of rows) all.push(r);
    } catch {
      unreadable.push(d);
    }
  }
  return { conversations: all.sort(compareConversationRows), unreadable };
}

export async function readConversation(domain, id) {
  const file = path.join(conversationsPath(domain), `${id}.json`);
  if (!existsSync(file)) return null;
  const conversation = JSON.parse(await readFile(file, 'utf8'));
  // An answer saved on Windows up to v4.18.1 holds `entities\x.md` (page-path.js).
  if (conversation && Array.isArray(conversation.messages)) conversation.messages = conversation.messages.map(readSavedAnswer);
  return conversation;
}

export async function writeConversation(domain, conversation) {
  const dir = conversationsPath(domain);
  await mkdir(dir, { recursive: true });
  await writeFileAtomic(
    path.join(dir, `${conversation.id}.json`),
    JSON.stringify(conversation, null, 2),
    'utf8'
  );
}

export async function deleteConversation(domain, id, { expect } = {}) {
  const file = path.join(conversationsPath(domain), `${id}.json`);
  if (!existsSync(file)) return { deleted: false, notFound: true };
  const trashPath = await moveToTrash(
    file, 'conversations', `${domain}--${id}`,
    { domain, conversation: id },
    { file: true, expect },
  );
  return { deleted: true, trashPath, trash: { kind: 'conversations', id: path.basename(trashPath) } };
}

// ── Domain Management ─────────────────────────────────────────────────────────

export function generateClaudemd(slug, displayName, description, template) {
  const today = localDateStamp(); // LOCAL calendar day — see ./local-date.js (v3.72.1)

  // v3.81.0: every template's entity wording names tools/products. This file
  // is the ingest SYSTEM prompt (readSchema), and the app's own user prompt
  // requires an entity page for an announced product — a schema that listed
  // only "person, item, or organization" contradicted it. New domains only:
  // an existing domain's CLAUDE.md belongs to its user and is never rewritten.
  // (`entityTypes` is not interpolated below; kept in step for readers.)
  const templateConfig = {
    tech: {
      scope: description || 'Artificial intelligence, machine learning, software engineering, developer tools, programming languages, research papers, open-source projects, and the people and companies behind them.',
      entityTypes: 'person | tool | company | dataset',
      entitiesDesc: 'One page per notable person, tool, framework, company, or dataset (e.g., `entities/andrej-karpathy.md`, `entities/langchain.md`).',
      entityKeyField: 'Key Facts',
      conceptMiddle: `## How It Works
Explanation with examples.

## Applications
- Use case 1
- Use case 2`,
      ingestEntity: 'Create or update entity pages for every person, tool, company, or dataset mentioned.',
      ingestConcept: 'Create or update concept pages for every key idea or technique.',
    },
    business: {
      scope: description || 'Startups, venture capital, investing, markets, macroeconomics, business strategy, company analysis, financial instruments, and the people and organizations shaping the business world.',
      entityTypes: 'person | company | product | fund | institution',
      entitiesDesc: 'One page per notable person, company, product or tool, fund, or institution (e.g., `entities/sam-altman.md`, `entities/sequoia.md`).',
      entityKeyField: 'Key Facts',
      conceptMiddle: `## Why It Matters
Business significance and applications.

## Examples
- Example 1
- Example 2`,
      ingestEntity: 'Create or update entity pages for every person, company, product or tool, fund, or institution mentioned.',
      ingestConcept: 'Create or update concept pages for every key business idea or financial concept.',
    },
    personal: {
      scope: description || 'Self-improvement, mental models, habits, learning techniques, decision-making, books, psychology, philosophy, productivity systems, and the thinkers behind them.',
      entityTypes: 'person | book | framework | tool',
      entitiesDesc: 'One page per notable person, book, framework, or tool or app (e.g., `entities/james-clear.md`, `entities/atomic-habits.md`).',
      entityKeyField: 'Key Ideas',
      conceptMiddle: `## Why It Matters
How this applies to personal growth.

## How to Apply It
Practical steps or examples.`,
      ingestEntity: 'Create or update entity pages for every person, book, notable framework, or tool or app mentioned.',
      ingestConcept: 'Create or update concept pages for every key idea, mental model, or principle.',
    },
    generic: {
      scope: description || 'A focused knowledge domain for collecting, connecting, and querying information on this topic.',
      entityTypes: 'person | item | tool | product | organization',
      entitiesDesc: 'One page per notable person, item, tool, product, or organization related to this domain.',
      entityKeyField: 'Key Points',
      conceptMiddle: `## Overview
Detailed explanation with context.

## Examples
- Example 1
- Example 2`,
      ingestEntity: 'Create or update entity pages for every person, item, tool, product, or organization mentioned.',
      ingestConcept: 'Create or update concept pages for every key idea, framework, or technique.',
    },
  };

  const cfg = templateConfig[template] || templateConfig.generic;

  return `# Domain: ${displayName}

This is a dedicated knowledge curator for ${displayName.toLowerCase()} topics.

## Scope
${cfg.scope}

## Wiki Conventions

### Page Types
- **entities/** — ${cfg.entitiesDesc}
- **concepts/** — One page per idea, technique, or framework concept.
- **summaries/** — One page per ingested source (e.g., \`summaries/article-title.md\`).

### Page Format

Every wiki page (entity, concept, summary) MUST begin with a YAML frontmatter block.
The \`tags\` array MUST include the type tag (\`type/entity\`, \`type/concept\`, or \`type/summary\`).

**Entity page:**
\`\`\`
---
type: entity
tags: [tag1, tag2, type/entity]
created: YYYY-MM-DD
---
# [Entity Name]

## Summary
One-paragraph description.

## ${cfg.entityKeyField}
- Bullet facts

## Related
- [[concept-name]] — why related
- [[other-entity]] — why related
\`\`\`

**Concept page:**
\`\`\`
---
type: concept
tags: [tag1, tag2, type/concept]
created: YYYY-MM-DD
---
# [Concept Name]

## Definition
Clear, concise definition.

${cfg.conceptMiddle}

## Related
- [[entity-or-concept]] — why related
\`\`\`

**Summary page:**
\`\`\`
---
type: summary
source: [filename or description]
date: YYYY-MM-DD
tags: [tag1, tag2, type/summary]
created: YYYY-MM-DD
---
# [Source Title]

## Key Takeaways
- Bullet list of main points

## Concepts Introduced or Referenced
- [[concept-name]]

## Entities Mentioned
- [[entity-name]]

## Notes
Any additional commentary.
\`\`\`

## Cross-Referencing Rules
- Always use \`[[page-name]]\` syntax for internal links — NEVER include folder prefixes (e.g., write \`[[rag]]\` not \`[[concepts/rag]]\`).
- When you create or update a summary, update the corresponding entity and concept pages to reference it.
- Every entity or concept mentioned in a source gets either a new page or an update to an existing page.

## index.md Format
\`\`\`
# Wiki Index — ${displayName}
Last updated: [YYYY-MM-DD]

| Page | Type | Summary |
|------|------|---------|
| [[page-name]] | concept/entity/summary | One-line description |
\`\`\`

## log.md Format
Append one entry per ingest:
\`\`\`
## [YYYY-MM-DD] ingest | [Source Title]
Pages created or updated: list them
\`\`\`

## Instructions for the AI
When ingesting a source:
1. Write a summary page under \`summaries/\`.
2. ${cfg.ingestEntity}
3. ${cfg.ingestConcept}
4. Add cross-references between all related pages.
5. Return the full list of pages to create/update as JSON.

When answering a query:
- Cite specific pages using \`[source: path/to/page.md]\`.
- Synthesize across multiple pages rather than quoting verbatim.
`;
}

/**
 * The folder name for a new (or renamed) domain: lower-case ASCII letters,
 * digits and hyphens, at most 32 characters, unique in the knowledge folder.
 *
 * ON WINDOWS (the Windows app, 2026-11-20) a reserved device name — `con`,
 * `nul`, `com1`, `lpt9` … — is treated as TAKEN, so "CON" becomes `con-2`.
 * Node's fs prefixes `\\?\`, which switches Windows' own check off: `mkdir
 * …\con` succeeds and leaves a folder File Explorer, Obsidian and git cannot
 * open or delete. Case clashes need no rule of their own: the name is always
 * lower case, and `existsSync` answers for `Notes` when asked about `notes`
 * on a case-insensitive disk (NTFS, APFS), so the new domain becomes
 * `notes-2` rather than writing into the existing folder. macOS and Linux are
 * unchanged. `deps` ({platform, existsSync}) is the test seam.
 */
async function generateUniqueSlug(displayName, excludeSlug = null, deps = {}) {
  const platform = deps.platform || process.platform;
  const exists = deps.existsSync || existsSync;
  let base = displayName
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, '-and-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // Truncate at 32 chars on a word boundary
  if (base.length > 32) {
    base = base.slice(0, 32).replace(/-[^-]*$/, '') || base.slice(0, 32).replace(/[^a-z0-9]/g, '');
  }

  if (!base) throw new Error('Could not generate a valid folder name from that display name');

  // Collision detection
  const candidate = async (slug) => {
    if (slug === excludeSlug) return slug; // renaming to same — caller handles this
    if (platform === 'win32' && isWindowsReservedName(slug)) return null; // see the docblock
    if (!exists(domainPath(slug))) return slug;
    return null;
  };

  const first = await candidate(base);
  if (first !== null) return first;

  for (let i = 2; i <= 9; i++) {
    const s = `${base.slice(0, 30)}-${i}`;
    const r = await candidate(s);
    if (r !== null) return r;
  }

  throw new Error('A domain with a very similar name already exists. Choose a more distinct name.');
}

/**
 * The `shared-` prefix is RESERVED for Shared Brain mirrors, and this is the
 * gate that makes that true rather than merely documented (v3.43.0).
 *
 * CLAUDE.md has called the namespace reserved since v3.0.2, and three places
 * enforced it — pushDomain refuses a `shared-*` contributing domain,
 * validateConnection refuses one in local_domains, and the MCP write tools
 * refuse a readonly mirror. Domain CREATION did not, so a user could own
 * `shared-articles` outright. A Shared Brain pull then computes its mirror
 * slug as `shared-<shared_brain_slug>` from an UNSIGNED invite token and,
 * before this release, adopted whatever it found there and pruned it.
 *
 * Both halves ship together: this stops the name being claimed, and
 * ensureSharedDomainExists stops a pull writing into a folder it did not make.
 * Either alone leaves a path in.
 *
 * The word "reserved" is load-bearing in the message — routes/domains.js maps
 * it to a 400 rather than a 500.
 */
export function assertNotReservedDomainSlug(slug) {
  if (typeof slug === 'string' && slug.toLowerCase().startsWith('shared-')) {
    throw new Error(
      'Domain names starting with "shared-" are reserved for read-only copies of Shared Brains, which the app ' +
      'creates and overwrites on its own. Choose a different name.'
    );
  }
}

/**
 * A new, empty brain. Two options for one that was started on the phone (v4.25.0, cloud-make.js); without them all is as ever.
 *   `cloudBrain`: its id. THE FIRST CLAUDE.md THAT IS WRITTEN CARRIES THE MARK ALREADY. Written first and marked afterwards,
 *     a stop in between would leave a brain that passes for the owner's own, and what agents wrote for his words.
 *   `goOn: true`: a folder without a CLAUDE.md is what a stopped try left; it is finished instead of refused. What stands in
 *     it is not written again, and it is not removed when this fails too: somebody may have put a file there since.
 * CLAUDE.md stays the last file: a folder becomes a brain only when the rest of it is there.
 */
export async function createDomain(slug, displayName, description, template, { cloudBrain, goOn } = {}) {
  // Security guard
  if (!slug || slug.includes('..') || slug.includes('/') || slug.includes('\\') || slug.startsWith('.')) {
    throw new Error('Invalid domain name');
  }
  assertNotReservedDomainSlug(slug);

  const base = domainPath(slug);
  const finish = goOn === true && existsSync(base);
  if (existsSync(finish ? path.join(base, 'CLAUDE.md') : base)) {
    throw new Error('Domain already exists');
  }
  const put = (file, text) => (finish && existsSync(file) ? null : writeFileAtomic(file, text, 'utf8'));

  try {
    const schema = generateClaudemd(slug, displayName, description, template);
    const marked = cloudBrain === undefined ? schema : withCloudMark(schema, cloudBrain);
    await mkdir(path.join(base, 'raw'), { recursive: true });
    await mkdir(path.join(base, 'wiki', 'entities'), { recursive: true });
    await mkdir(path.join(base, 'wiki', 'concepts'), { recursive: true });
    await mkdir(path.join(base, 'wiki', 'summaries'), { recursive: true });
    await mkdir(path.join(base, 'conversations'), { recursive: true });

    const today = localDateStamp(); // LOCAL calendar day — see ./local-date.js (v3.72.1)

    await put(
      path.join(base, 'wiki', 'index.md'),
      `# Wiki Index — ${displayName}\nLast updated: ${today}\n\n| Page | Type | Summary |\n|------|------|---------|`
    );
    await put(
      path.join(base, 'wiki', 'log.md'),
      `# Ingest Log — ${displayName}\n`
    );
    await writeFileAtomic(path.join(base, 'CLAUDE.md'), marked, 'utf8');
  } catch (err) {
    // Clean up partial directory
    if (!finish) { try { await rm(base, { recursive: true, force: true }); } catch {} }
    throw err;
  }
}

/**
 * Delete a domain — RECOVERABLY, and only with a typed confirmation (v3.73.0).
 *
 * On 2026-09-25 the maintainer lost the `projects` domain to one click: this
 * function was `rm -rf`, and its only confirmation lived in the view. Now:
 *
 *   · `opts.confirm` must equal the slug exactly — the same rule
 *     `deleteProject` has always had. It is checked HERE as well as at the
 *     route, so a caller that bypasses the route still cannot delete by
 *     accident. A thrown error carries `code: 'CONFIRM_REQUIRED'`.
 *   · The folder is MOVED to `<user data>/.curator-trash/domains/
 *     <slug>--<UTC stamp>/` (see trash.js and paths.js's getTrashDir), never
 *     removed. Returns `{ slug, trashPath }` so the caller can say where.
 *   · `opts.basis` (v4.26.0) is what the person was shown (trash.js folderBasis);
 *     a domain that changed since is refused with `code: 'CHANGED'`.
 *   · The cross-process file lock is taken first, so a write the MCP (a
 *     separate process) has in flight refuses the delete rather than racing
 *     it. A thrown error carries `code: 'LOCKED'`. The lock file travels with
 *     the folder and is removed from the trash copy afterwards, so a restored
 *     domain never arrives holding a lock.
 */
export async function deleteDomain(slug, opts = {}) {
  if (!slug || slug.includes('..') || slug.includes('/') || slug.includes('\\') || slug.startsWith('.')) {
    throw new Error('Invalid domain name');
  }
  if (!existsSync(domainPath(slug))) {
    throw new Error('Domain not found');
  }
  if (typeof opts.confirm !== 'string' || opts.confirm !== slug) {
    throw Object.assign(new Error(`Type the domain's folder name to confirm. Expected "${slug}".`),
      { code: 'CONFIRM_REQUIRED' });
  }
  const src = domainPath(slug);
  const release = await acquireFileLock(src, { op: 'delete-domain' });
  if (!release) {
    throw Object.assign(new Error(`Another write is in progress on "${slug}". Nothing was deleted.`),
      { code: 'LOCKED' });
  }
  let trashPath;
  try {
    trashPath = await moveToTrash(src, 'domains', slug, { domain: slug }, { expect: opts.basis });
  } finally {
    await release();   // a no-op once the lock has moved with the folder
  }
  try { await unlink(path.join(trashPath, '.write-lock')); } catch { /* best-effort */ }
  return { slug, trashPath };
}

/** Files under a domain's raw/ (dot-files skipped). For the Delete confirm:
 *  raw/ is gitignored, so it is the one part of a domain GitHub Sync never
 *  carried — the part the 2026-09-25 incident actually lost. */
export async function countRawSources(slug) {
  return countFiles(rawPath(slug));
}

export async function renameDomain(oldSlug, newSlug, newDisplayName) {
  for (const s of [oldSlug, newSlug]) {
    if (!s || s.includes('..') || s.includes('/') || s.includes('\\') || s.startsWith('.')) {
      throw new Error('Invalid domain name');
    }
  }
  // Renaming INTO the reserved namespace is the same claim createDomain
  // refuses, arriving by another door. Renaming a mirror OUT of it is fine and
  // deliberately unguarded — that is how a user recovers a folder the app
  // owns, and only `newSlug` is checked.
  if (oldSlug !== newSlug) assertNotReservedDomainSlug(newSlug);
  if (!existsSync(domainPath(oldSlug))) throw new Error('Domain not found');
  if (oldSlug !== newSlug && existsSync(domainPath(newSlug))) throw new Error('A domain with that name already exists');

  let undo = null, beforeShas = null;
  try {
    undo = await import('./health-undo.js');
    await undo.recoverHealthUndo(oldSlug);
    beforeShas = await undo.headerShas(oldSlug);
  } catch {}

  if (oldSlug !== newSlug) {
    await fsRename(domainPath(oldSlug), domainPath(newSlug));
  }

  // Update conversation domain fields
  const convDir = path.join(domainPath(newSlug), 'conversations');
  try {
    const files = await readdir(convDir);
    await Promise.all(
      files.filter(f => f.endsWith('.json')).map(async f => {
        const fullPath = path.join(convDir, f);
        try {
          const conv = JSON.parse(await readFile(fullPath, 'utf8'));
          conv.domain = newSlug;
          await writeFileAtomic(fullPath, JSON.stringify(conv, null, 2), 'utf8');
        } catch {}
      })
    );
  } catch {}

  // Update display name in CLAUDE.md
  const claudePath = path.join(domainPath(newSlug), 'CLAUDE.md');
  try {
    const content = await readFile(claudePath, 'utf8');
    const updated = content.replace(/^# Domain: .+$/m, `# Domain: ${newDisplayName}`);
    await writeFileAtomic(claudePath, updated, 'utf8');
  } catch {}

  // Update wiki/index.md header
  const indexPath = path.join(domainPath(newSlug), 'wiki', 'index.md');
  try {
    const content = await readFile(indexPath, 'utf8');
    const updated = content.replace(/^# Wiki Index — .+$/m, `# Wiki Index — ${newDisplayName}`);
    await writeFileAtomic(indexPath, updated, 'utf8');
  } catch {}

  // Update wiki/log.md header
  const logPath = path.join(domainPath(newSlug), 'wiki', 'log.md');
  try {
    const content = await readFile(logPath, 'utf8');
    const updated = content.replace(/^# Ingest Log — .+$/m, `# Ingest Log — ${newDisplayName}`);
    await writeFileAtomic(logPath, updated, 'utf8');
  } catch {}

  if (undo) try { await undo.moveHealthUndo(oldSlug, newSlug, newDisplayName, beforeShas); } catch {}
}

const CANONICAL_PAGE_FOLDERS = ['entities', 'concepts', 'summaries'];

/**
 * Count the pages under a domain's wiki/, broken down by canonical folder.
 *
 * Returns `{entities, concepts, summaries, other}` where a PAGE is a real
 * file at `<entities|concepts|summaries>/<name>.md` — exactly one level
 * deep, which is the only shape writePage can produce (it FLATTENS nested
 * paths, v3.0.16) and the only shape health.js can resolve a link to (its
 * slug sets come from a shallow readdir). `other` is every remaining .md
 * file anywhere under wiki/: a stray note at the wiki root, a nested file,
 * a symlink. index.md and log.md are excluded by name at any depth — they
 * are app-managed, not pages.
 *
 * Why one walk instead of "recursive total + three shallow readdirs"
 * (v3.2.0 audit finding M6): the two were computed by different code with
 * different rules, so the Domains card could contradict itself in a single
 * sentence — "A compounding wiki of 7 pages — 2 entities, 1 concept, 1
 * summary". `pageCount` recursed over the whole tree; the per-type counts
 * were three shallow readdirs with no isFile() check. Anything the two
 * disagreed about (a nested file, a directory literally named `x.md`, or —
 * the common one — the `Untitled.md` Obsidian drops at the vault root,
 * which the setup docs tell users to point AT the wiki dir) showed up as an
 * unexplained gap. Deriving all four numbers from ONE traversal with ONE
 * rule makes disagreement impossible by construction, and `other` keeps the
 * remainder visible instead of hiding it:
 *
 *     entities + concepts + summaries + other === pageCount
 *                                            === every `.md` file on disk
 *                                                under wiki/, except
 *                                                index.md and log.md.
 *
 * `.md` is matched case-sensitively here, exactly as health.js's `listMd` /
 * `walkMdFiles` and chat's `collectMarkdown` match it, so a `.MD` file is not
 * a page for the counter either. Aligning that was audit finding L1's tail:
 * a case-insensitive extension test paired with a case-sensitive
 * index.md/log.md exclusion made `INDEX.MD` count as a user page.
 *
 * `other` is the remainder, not a discard pile — see the invariant comment in
 * getDomainStats for why pageCount keeps counting it (audit finding L1: the
 * delete confirmation is built on that total, and a total that omits `other`
 * under-reports what the delete removes).
 *
 * Deliberately does NOT read file contents — readdir + dirent types only,
 * so this stays as cheap as the rest of getDomainStats (unlike scanWiki,
 * which is a full content scan and must never be called from this hot,
 * polled path). It is now cheaper than the code it replaces: one traversal
 * instead of a traversal plus three readdirs.
 *
 * Two deliberate divergences from health.js's `listMd`, both erring toward
 * "a page is a real file":
 *
 *   • `listMd` filters readdir NAMES, so it would count a *directory* named
 *     `foo.md` as a page. This uses dirent types and does not. (The
 *     extension test itself is identical — see above.)
 *
 *   • A SYMLINKED `.md` is counted here, but always as `other`, never as a
 *     typed page — even when it points back INSIDE the wiki, which health.js
 *     does accept as a real entity. So a domain with an in-wiki alias reports
 *     it under `other` while the Health tab treats it as a page. That is a
 *     known, narrow disagreement, called out because an earlier version of
 *     this comment justified only the ESCAPING case and left a reader to
 *     assume the in-wiki case matched. The stated invariant is unaffected
 *     (`entities + concepts + summaries + other === pageCount` holds
 *     exactly), and the direction is the safe one for the delete
 *     confirmation: the link is a real directory entry that `rm -r` removes,
 *     so counting it keeps the total honest.
 */
async function countWikiPages(wikiDir) {
  const counts = { entities: 0, concepts: 0, summaries: 0, other: 0 };
  async function walk(dir, relPrefix) {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
      if (e.isDirectory()) { await walk(path.join(dir, e.name), rel); continue; }
      // Case-SENSITIVE, deliberately, and symmetric with the exclusion below.
      // An earlier draft matched /\.md$/i while still excluding index.md/log.md
      // with ===, which counted `INDEX.MD` as a user page and reported a
      // `.MD` file as an entity that health.js (listMd, walkMdFiles) and chat
      // (collectMarkdown) both ignore — every one of them uses
      // endsWith('.md'). A page is what the rest of the app calls a page.
      if (!e.name.endsWith('.md')) continue;
      if (e.name === 'index.md' || e.name === 'log.md') continue;
      const parts = rel.split('/');
      if (e.isFile() && parts.length === 2 && CANONICAL_PAGE_FOLDERS.includes(parts[0])) {
        counts[parts[0]] += 1;
      } else {
        counts.other += 1;
      }
    }
  }
  await walk(wikiDir, '');
  return counts;
}

const MAX_DISPLAY_NAME_LENGTH = 120;

// Derive a domain's display name from its CLAUDE.md, tolerant of every shape
// a CLAUDE.md actually takes in this codebase — not just the one
// generateClaudemd() writes.
//
// Pre-v3.1.4 this was `content.split('\n')[0].replace(/^# Domain:\s*/, '')
// .trim() || slug` — a bare first-line heuristic that assumed every CLAUDE.md
// opens with "# Domain: X". That's true for domains created through the app
// (generateClaudemd(), below), but ensureSharedDomainExists() in
// sharedbrain.js (Decision 7) writes a Shared Brain mirror's CLAUDE.md
// starting with a YAML frontmatter block (`---\nreadonly: true\n...\n---`)
// so the MCP write tools can detect and refuse direct writes to it. For a
// mirror, "the first line" is the literal string "---", the regex doesn't
// match it, and '---'.trim() is TRUTHY — so the `|| slug` fallback never
// fires. Every Shared Brain mirror displayed as "---" in the Domains tab.
// A hand-written CLAUDE.md (users create domains by hand too) can look like
// neither shape at all.
//
// Fix: look past any leading frontmatter block for the first real heading,
// strip whichever conventional prefix this codebase actually writes
// ("Domain:" from generateClaudemd, "Shared Brain Mirror:" from
// ensureSharedDomainExists), and fall back to the slug whenever nothing
// sensible is found — rather than trusting "the first line, whatever it is".
/**
 * A domain's DISPLAY name ("Early Computing"), read from its CLAUDE.md; the
 * slug when that cannot be read. Never throws (v4.12.0 fix round: Backup and
 * the garbled-names outcome say names, never slugs).
 */
export async function domainDisplayName(slug) {
  try { return extractDomainDisplayName(await readSchema(slug), slug) || slug; } catch { return slug; }
}

export function extractDomainDisplayName(content, slug) {
  if (typeof content !== 'string' || content.trim() === '') return slug;

  const lines = content.split(/\r\n|\r|\n/);
  let i = 0;

  // Skip a leading YAML frontmatter block if present. Bounded to an actual
  // closing "---" line further down the file — an unterminated one (or a
  // lone "---" used as a hand-written horizontal rule with no matching
  // close) has nothing reliable to read past it, so fall back to the slug
  // rather than guess.
  if (lines[0] !== undefined && lines[0].trim() === '---') {
    let closeIdx = -1;
    for (let j = 1; j < lines.length; j++) {
      if (lines[j].trim() === '---') { closeIdx = j; break; }
    }
    if (closeIdx === -1) return slug;
    i = closeIdx + 1;
  }

  // First non-blank line after any frontmatter is, by convention, a "# ..."
  // heading. If it isn't — a hand-written CLAUDE.md with plain prose, or
  // nothing at all after the frontmatter — there's nothing sensible to show.
  while (i < lines.length && lines[i].trim() === '') i++;
  const heading = i < lines.length ? lines[i].trim() : '';

  const m = heading.match(/^#\s+(.*)$/);
  if (!m) return slug;

  let name = m[1].trim();

  // Closing ATX hashes: `# Domain: Articles ###` is the same heading as
  // `# Domain: Articles` in every markdown renderer, but the raw text was
  // being shown verbatim in the Domains tab (v3.2.0 audit finding L3).
  name = name.replace(/\s+#+\s*$/, '');

  // Emphasis around the conventional prefix. `# **Domain:** Articles` is a
  // shape people genuinely write (and one an LLM-written CLAUDE.md
  // produces), and it used to render as the literal string
  // "**Domain:** Articles" because the prefix regexes required the bare
  // word. The backreference keeps the opening and closing markers matched,
  // so `**Domain:**`, `*Domain*:` and plain `Domain:` all strip while a
  // name that merely CONTAINS an asterisk or underscore is left alone.
  name = name.replace(
    /^([*_]{1,3})?\s*(?:Domain|Shared Brain Mirror)\s*(?:\1)?\s*:\s*(?:\1)?\s*/i,
    ''
  );
  // Whatever emphasis run is left dangling at the end after the opener was
  // consumed (`# **Domain: Articles**` → "Articles**").
  name = name.replace(/[*_]{1,3}$/, '');
  name = name.trim();

  // Length bound. Nothing upstream constrains a heading's length, and this
  // string lands in a fixed-width card and a delete-confirmation dialog; a
  // 5,000-character "name" is a layout bug at best. 120 characters is far
  // past any real domain name.
  if (name.length > MAX_DISPLAY_NAME_LENGTH) {
    name = name.slice(0, MAX_DISPLAY_NAME_LENGTH - 1).trimEnd() + '…';
  }

  return name || slug;
}

// ── Last-ingest-date cache ───────────────────────────────────────────────
//
// WHY A CACHE AND NOT A CHEAPER READ. `lastIngestDate` is the newest
// `## [YYYY-MM-DD]` heading in wiki/log.md, and the way it is computed —
// read the WHOLE file, collect every heading, take the lexicographic max —
// is load-bearing rather than lazy. See the block inside getDomainStats:
// v3.0.1-beta.10 exists because a first-match read reported the OLDEST
// ingest as the newest, and the max-over-every-heading form is what makes
// the answer robust to a hand-reordered log. Reading only the TAIL would be
// cheaper and would quietly give that property back up — a log whose newest
// entry has been moved to the top would report an older date, which is the
// exact defect beta.10 fixed, in a new costume.
//
// So the READ is left byte-identical and only its FREQUENCY changes. This
// matters because /api/domains/stats is a POLLED endpoint (the first-run
// guide re-checks it while it is open) and on the maintainer's own tree the
// six log.md files total 565 KB — measured, and re-read in full on every
// single poll, with a regex scan over each. Log files only change when an
// ingest appends to them, i.e. rarely; polls are frequent. Keying the parsed
// answer on the file's own identity converts an O(polls) cost into an
// O(ingests) one and leaves the value provably unchanged, because a cache
// MISS runs the original code path with nothing removed.
//
// THE SIGNATURE IS mtime-IN-NANOSECONDS PLUS SIZE, both of which must match.
// `stat(..., { bigint: true })` is used specifically for mtimeNs: millisecond
// mtime has a real same-millisecond blind spot, and while `size` closes it in
// practice (appendLog only ever appends, so the size always grows), "in
// practice" is a hedge and nanosecond precision removes the need for one.
// A stat failure is NOT cached — a log.md that is missing today may exist
// after the next ingest, and caching `null` for it would outlive the fact.
const LOG_DATE_CACHE_MAX = 512;
const logDateCache = new Map();

// The newest `## [YYYY-MM-DD]` heading in a log, or null.
//
// ONE PARSER, NOT TWO. This used to carry its own matchAll-and-take-the-max
// loop, and readLogLatest below now carries the identical rule over a wider
// capture. Two hand-maintained copies of one selection rule is this repo's
// named drift shape (v3.2.0's CRITICAL came from exactly that), and the rule
// here is the one v3.0.1-beta.10 exists to protect — so it lives in one place
// and this is the narrow view of it. The RETURN TYPE is unchanged: a
// `YYYY-MM-DD` string or null, which is what every caller and every suite
// that pins this has always received.
function readLogDate(content) {
  const latest = readLogLatest(content);
  return latest ? latest.date : null;
}

// How long a log title may be once it reaches the wire. The heading is
// written from `result.title`, which an LLM produced, so nothing upstream
// bounds it; it lands in a fixed-width sidebar row. Same number, same
// reason, as MAX_DISPLAY_NAME_LENGTH above.
const MAX_LOG_TITLE_LENGTH = 120;

/**
 * THE NEWEST LOG ENTRY — its date, what KIND of write it was, and its title.
 *
 * ── WHY THIS IS A SECOND PARSER AND NOT A CHANGE TO readLogDate ──────────
 * `readLogDate` has a pinned return type (a `YYYY-MM-DD` string or null) and
 * suites that pin it — scripts/test-beta10-fixes.js and
 * scripts/test-domain-stats.js both read `stats.lastIngestDate` as a string.
 * Widening it would be a silent contract change on a published field, so the
 * richer answer gets its own function and `lastIngestDate` is left returning
 * exactly what it always returned.
 *
 * ── THE SAME beta.10 GUARANTEE, NOT A CHEAPER ONE ────────────────────────
 * The selection rule is IDENTICAL to readLogDate's: scan EVERY
 * `## [YYYY-MM-DD]` heading, take the maximum date. Reading only the last
 * heading would be cheaper and would hand back the exact defect v3.0.1-beta.10
 * fixed — a hand-reordered log reporting the wrong entry as the newest.
 * TIES GO TO THE LATER OCCURRENCE IN THE FILE, because appendLog only ever
 * appends: two entries on one day means the second one happened second.
 *
 * ── THE HEADING GRAMMAR, AND WHAT IS DELIBERATELY NOT MATCHED ────────────
 * `## [YYYY-MM-DD] <kind> | <title>` is written by exactly two call sites:
 * src/brain/ingest.js (`ingest`) and src/brain/compile.js (`compile`). A
 * Shared Brain pull ALSO calls appendLog, but writes `[YYYY-MM-DD] Shared
 * Brain pull from …` with NO `##` — so it never matched readLogDate either,
 * and this function inherits that unchanged rather than widening the grammar
 * in a release that is about rendering, not about counting.
 *
 * Anything that is not the literal word `ingest` or `compile` yields
 * `kind: null` rather than being passed through: the consumer turns the kind
 * into a user-facing verb ("Ingested" / "Compiled"), and inventing a verb for
 * a word we do not recognise is the fabrication this repo keeps banning.
 * A heading with no `| title` part yields `title: null` — an absent title is
 * rendered as absent, never as an empty string that reads as a blank name.
 *
 * Returns `{ date, kind, title }` or null when the log carries no entry.
 */
function readLogLatest(content) {
  const matches = [...content.matchAll(
    /^## \[(\d{4}-\d{2}-\d{2})\][ \t]*([^|\n]*?)[ \t]*(?:\|[ \t]*([^\n]*))?$/gm
  )];
  if (matches.length === 0) return null;
  let best = matches[0];
  // `>=` — a tie takes the LATER occurrence, which is the later write.
  for (const m of matches) if (m[1] >= best[1]) best = m;
  const rawKind = (best[2] || '').trim().toLowerCase();
  const kind = (rawKind === 'ingest' || rawKind === 'compile') ? rawKind : null;
  return { date: best[1], kind, title: sanitiseLogTitle(best[3]) };
}

/**
 * A log title, made safe to put on the wire.
 *
 * The string comes out of a file an LLM helped write, and this field is
 * additive on a POLLED endpoint that several surfaces render. So it is
 * narrowed HERE, at the producer, rather than at each renderer: control
 * characters (including the newline that would let one title impersonate two
 * rows) collapse to a space, `|` goes because it is the heading's own field
 * separator and a title carrying one would have already confused the parse,
 * `<` and `>` go because a title is rendered as text and never as markup —
 * every consumer escapes, and this is the second layer, not the first.
 * Length is capped, with an ellipsis so a truncation is visible rather than
 * silent. An empty result is null: absent renders as absent.
 */
function sanitiseLogTitle(raw) {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  let t = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[|<>]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length > MAX_LOG_TITLE_LENGTH) t = t.slice(0, MAX_LOG_TITLE_LENGTH - 1).trimEnd() + '\u2026';
  return t || null;
}

/**
 * The newest log entry, behind the SAME mtime+size cache as lastIngestDate.
 *
 * ── ONE CACHE, ONE READ, TWO ANSWERS ─────────────────────────────────────
 * `getDomainStats` needs the date AND the kind AND the title of the newest
 * entry. Computing them through two functions with two caches would be two
 * reads of one file per poll — and, worse, two reads of one file CAN
 * DISAGREE if an ingest appends between them, which is exactly the argument
 * the CLAUDE.md read one function down already records for reading it once.
 * So the cache VALUE grew from `{ sig, date }` to `{ sig, date, entry }`,
 * both getters share it, and the hot path is unchanged: one stat, and a read
 * only when the log actually moved.
 *
 * `lastIngestDate` still returns a `YYYY-MM-DD` string or null — that return
 * type is pinned by scripts/test-beta10-fixes.js and scripts/test-domain-
 * stats.js, and a published field does not change shape for a rendering
 * release.
 */
async function readLogEntry(logPath) {
  let sig = null;
  try {
    const st = await stat(logPath, { bigint: true });
    sig = `${st.mtimeNs}:${st.size}`;
    const hit = logDateCache.get(logPath);
    if (hit && hit.sig === sig) return hit;
  } catch {
    // No log.md (or an unreadable one). Same answer the pre-cache version
    // gave, and deliberately not remembered.
    logDateCache.delete(logPath);
    return null;
  }
  let entry;
  try {
    entry = readLogLatest(await readFile(logPath, 'utf8'));
  } catch {
    logDateCache.delete(logPath);
    return null;
  }
  const date = entry ? entry.date : null;
  // Bounded so a long-lived process that has seen many domains (renames,
  // creates, deletes) cannot grow this without limit. A wholesale clear
  // rather than an LRU eviction: the map is a pure cache, the next poll
  // refills exactly the entries still in use, and an eviction ORDER is one
  // more thing that can be subtly wrong for no benefit at this size.
  if (logDateCache.size >= LOG_DATE_CACHE_MAX) logDateCache.clear();
  const record = { sig, date, entry };
  logDateCache.set(logPath, record);
  return record;
}

async function lastIngestDate(logPath) {
  const rec = await readLogEntry(logPath);
  return rec ? rec.date : null;
}

async function lastIngestEntry(logPath) {
  const rec = await readLogEntry(logPath);
  return rec ? rec.entry : null;
}

// Test-only. The cache is keyed on the file's own mtime+size, so it is
// self-invalidating in production and nothing needs to clear it — but a suite
// that writes a log, reads it, rewrites it and reads again inside the same
// process wants to prove the FRESH path too, not only the cached one.
export function __clearLastIngestDateCache() {
  logDateCache.clear();
}

// Test-only exports for scripts/test-sidebar-status-rows.js. The parser is
// driven over fixture logs directly, and the CACHED getter is driven under a
// patched fs so "one read serves both getters, and a changed file is re-read"
// is measured rather than asserted from source. Neither is used by the app —
// getDomainStats reaches the same answers through getDomainStats itself.
export { readLogLatest as __readLogLatest };
export { lastIngestEntry as __lastIngestEntry };
export { lastIngestDate as __lastIngestDate };

export async function getDomainStats(slug, opts = {}) {
  // Defense in depth (v3.2.0 audit finding L1). Every HTTP caller now gates
  // on listDomains() first, but this function takes a raw slug and joins it
  // straight onto the domains dir, so a caller that forgets — as
  // GET /api/domains/:domain/stats did, where Express hands ".." through
  // from a %2e%2e URL — could read a CLAUDE.md outside the domains folder.
  // Same guard shape deleteDomain/renameDomain have used for releases.
  if (!slug || typeof slug !== 'string' || slug.includes('..') || slug.includes('/')
      || slug.includes('\\') || slug.startsWith('.')) {
    throw new Error('Invalid domain name');
  }

  const base = domainPath(slug);

  const [schema, pageCounts, conversationCount, ingestEntry] = await Promise.all([
    // ONE read of CLAUDE.md, TWO answers out of it: the display name (see
    // extractDomainDisplayName() above) and the readonly flag.
    //
    // It used to be one read here and a SECOND, independent one in
    // GET /api/domains/stats, which called isDomainReadonly(d) for every
    // domain alongside this — so the polled bulk endpoint opened and read
    // every CLAUDE.md in the install twice per request (measured: 32.6 KB
    // per poll across six domains, exactly half of it redundant). Both
    // answers come from the same bytes, so there is no reason for two reads
    // and one good reason against: two reads of one file can disagree if it
    // changes between them, and this pair is rendered side by side.
    //
    // parseReadonlyFlag is the SAME parser isDomainReadonly uses — split out
    // rather than copied, so the two entry points cannot drift.
    readFile(path.join(base, 'CLAUDE.md'), 'utf8')
      .then(content => ({
        displayName: extractDomainDisplayName(content, slug),
        readonly: parseReadonlyFlag(content),
        fromCloud: cloudMark(content).marked,
      }))
      // Same degradation isDomainReadonly has for a missing CLAUDE.md:
      // slug for the name, and NOT readonly (uncertainty must never block a
      // legitimate write).
      .catch(() => ({ displayName: slug, readonly: false, fromCloud: false })),

    // All four page numbers from ONE traversal — see countWikiPages() above
    // for why pageCount is no longer computed separately from the per-type
    // breakdown (they could disagree, and the Domains card showed both).
    countWikiPages(path.join(base, 'wiki')),

    // Conversation count
    readdir(path.join(base, 'conversations'))
      .then(files => files.filter(f => f.endsWith('.json')).length)
      .catch(() => 0),

    // Last ingest date from log.md — pick the MOST RECENT entry.
    //
    // Pre-v3.0.1-beta.10 this used `content.match(/.../m)` without the `g`
    // flag, which returns only the FIRST match in the file. But appendLog
    // APPENDS new entries to the end of log.md, so "first match" was actually
    // the OLDEST entry — every "Last ingest" date displayed in the Domains
    // tab showed the date of the FIRST-EVER ingest of that domain rather
    // than the most recent one. Confirmed empirically on a real domain log
    // with 25 entries spanning April–May 2026: the UI rendered the April
    // date even after a fresh May ingest.
    //
    // Fix: collect all `## [YYYY-MM-DD]` headings via matchAll, then return
    // the lexicographic max. ISO-8601 dates sort correctly as strings, so
    // this is both robust to manually-edited logs (a user reordering
    // entries doesn't lie about "most recent") and free of false positives
    // (only headings of the documented log-entry format match).
    //
    // That parse now lives in readLogDate() and runs behind a mtime+size
    // cache — see lastIngestDate() above for why the read was made RARER
    // rather than CHEAPER. The parse itself is unchanged: a cache miss still
    // reads the whole file and still takes the max over every heading, so
    // the beta.10 guarantee holds byte for byte.
    // ── ONE READ, THREE ANSWERS ────────────────────────────────────────
    // Not `lastIngestDate` any more but `lastIngestEntry`, which returns
    // `{ date, kind, title }` from the same cached parse. The date is taken
    // off that record below, so the file is still read at most once per
    // change and the two facts beside the date cannot disagree with it —
    // the same single-read argument the CLAUDE.md block above records.
    lastIngestEntry(path.join(base, 'wiki', 'log.md')),
  ]);
  const { displayName, readonly } = schema;
  let fromCloud;
  if (schema.fromCloud) {
    let reads = null;
    try {
      if (typeof opts.cloudSettings === 'function') {
        const c = opts.cloudSettings();
        if (c && !c.unreadable) reads = Boolean(c.settings?.on && Array.isArray(c.settings.domains) && c.settings.domains.includes(slug));
      } else {
        const { readCloudSettings, unreadableSettings } = await import('./cloud-config.js');
        if (!unreadableSettings()) { const s = readCloudSettings(); reads = Boolean(s?.on && Array.isArray(s.domains) && s.domains.includes(slug)); }
      }
    } catch { reads = null; }
    fromCloud = { reads };
  }

  // INVARIANT (v3.2.0): pageCount === entities + concepts + summaries + other,
  // always, on every wiki — because all five numbers come from the same
  // traversal. pageCount is EVERY `.md` file under wiki/ at any depth except
  // the two app-managed ones (index.md, log.md) — byte-for-byte the set the
  // pre-v3.2.0 recursive count produced, and the set the rest of the app
  // treats as pages. (Deleting the domain also removes non-`.md` files and
  // raw sources; the dialog counts PAGES, which is what it says.)
  //
  // It was briefly narrowed to entities + concepts + summaries, and that was
  // wrong (v3.2.0 audit finding L1). `pageCount` is a published field with
  // consumers that were not — and deliberately are not — being edited in this
  // release, and the highest-stakes of them is the delete confirmation in
  // src/public/app.js: on a wiki with a stray `Untitled.md`, a nested page and
  // a symlinked page it promised to delete 4 pages and then deleted 7.
  // Under-reporting how much a destructive confirm will destroy is a worse
  // failure than the inconsistency the narrowing set out to fix.
  //
  // The thing the narrowing was actually fixing — the Domains card saying
  // "7 pages — 2 entities, 1 concept, 1 summary" with an unexplained gap — is
  // fixed by the BREAKDOWN carrying `other`, not by shrinking the total. With
  // `other` present the four numbers reconcile exactly, so a renderer that
  // shows the breakdown alongside the total can no longer produce a gap; one
  // that shows only three of the four is now the bug, and a visible one.
  //
  // Callers wanting "real, resolvable, one-level-deep pages" have that: it is
  // pageCounts.entities + .concepts + .summaries, named and separate.
  const pageCount = pageCounts.entities + pageCounts.concepts
    + pageCounts.summaries + pageCounts.other;

  return {
    slug,
    displayName,
    pageCount,
    conversationCount,
    lastIngestDate: ingestEntry ? ingestEntry.date : null,
    // Additive: WHAT the newest log entry was, beside WHEN it was.
    //
    // A date alone answers half the question the sidebar rows are there to
    // answer — "3,445 pages, last write 2026-09-16" tells you a write
    // happened and not what it was, and on a domain that is both ingested
    // into and compiled into those are different events with different
    // verbs. `lastIngestKind` is 'ingest' | 'compile' | null; NEVER a word
    // we did not recognise, because the renderer turns it into a verb and
    // inventing one is a fabrication. `lastIngestTitle` is the entry's own
    // title, sanitised at this boundary (see sanitiseLogTitle) because it
    // originates in a file an LLM helped write, or null when the heading
    // carried none.
    //
    // Both are null whenever `lastIngestDate` is null, and a consumer must
    // treat a null as "not known" and render it as such — never as an empty
    // string, and never by guessing a verb from the date's existence.
    lastIngestKind: ingestEntry ? ingestEntry.kind : null,
    lastIngestTitle: ingestEntry ? ingestEntry.title : null,
    // Additive (v3.1.x): per-type breakdown for the redesigned Domains view.
    // `other` is additive in v3.2.0 — see the invariant above.
    pageCounts,
    // Additive: the same verdict isDomainReadonly() returns, from the single
    // CLAUDE.md read above. It is here so GET /api/domains/stats stops making
    // a second pass over every CLAUDE.md in the install on a POLLED endpoint.
    // It does not replace isDomainReadonly anywhere a WRITE is being gated —
    // those callers hold one domain, not the whole list, and reading one small
    // file at the moment of a write is not a cost worth engineering away.
    readonly,
    ...(fromCloud ? { fromCloud } : {}),
  };
}

export { generateUniqueSlug };
