/**
 * compile_to_wiki — v2.5.2 MCP write tool
 *
 * The primary write tool: turns conversation findings into permanent wiki
 * pages. Reuses the same writePage → syncSummaryEntities → ensurePagesInIndex
 * pipeline as the in-app Compile feature (v2.5.0). The MCP imports those
 * functions directly — no parallel write logic.
 *
 * What this tool does NOT do:
 *  - Write outside the user's domains folder (path-traversal guarded by
 *    isValidSlug + the storage adapter's resolveInsideBase).
 *  - Touch index.md / log.md / CLAUDE.md (refused below).
 *  - Run for free on a hallucinated 50-page output (per-call + per-page caps).
 *  - Re-run on the same content silently (the v2.5.0 file-existence guard
 *    inherits via shared module — same conversation/title/date is refused
 *    with a clear message).
 */

import path from 'node:path';
import crypto from 'node:crypto';
import { existsSync } from 'fs';
import { readdir, readFile } from 'fs/promises';
import {
  readSchema,
  wikiPath,
  domainPath,
  writePage,
  appendLog,
  syncSummaryEntities,
  tidyWrittenLinks,
  PageUnreadableError,
} from '../../src/brain/files.js';
import { generateText } from '../../src/brain/llm.js';
import { getDefaultDomain } from '../../src/brain/config.js';
import { resolveDomainArg, refuseIfReadonly } from '../util.js';
import { acquireFileLock, isFileLocked } from '../../src/brain/write-registry.js';
import { invalidateGraph } from '../graph.js';
import { checkAgainstSource } from '../../src/brain/source-check.js';
import { keepSourceText, sourcesPath, SOURCES_DIR } from '../../src/brain/source-text.js';
import { sourceTextStamp } from '../../src/brain/sync-deletions.js';
import { ensurePagesInIndex, deriveDescription, cellSafe } from '../../src/brain/wiki-index.js';

// Hard caps — defense against runaway LLM output. Generous enough to never
// bite a real compile; small enough that a confused or malicious model can't
// trash the wiki in one tool call.
const MAX_PAGE_BYTES   = 50 * 1024;  // 50 KB per page (generous; real pages are 1–10 KB)
const MAX_PAGES        = 10;          // total pages per compile_to_wiki call
const MAX_TITLE_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 60_000;    // generous; covers very rich research summaries

// Slugs we never let be overwritten via MCP — these are app-managed.
const REFUSED_SLUGS = new Set(['index', 'log']);

export const compileToWikiDefinition = {
  name: 'compile_to_wiki',
  description:
    "Save what the user has learned in this conversation to their second brain — the persistent markdown wiki managed by The Curator. " +
    "Use this when the user asks you to 'save what we discussed', 'add this to my wiki', 'update my second brain', 'compile our findings', " +
    "'store these notes', 'put this in my Curator', or any phrasing that means 'persist this knowledge'. " +
    "Writes a summary page plus any new entity/concept pages that emerged. " +
    "MERGE SEMANTICS: this tool only adds. NOTHING ON AN EXISTING PAGE IS REPLACED: the title, the opening and every line stay. " +
    "A list item, and any text in a section the page does not have, is added unless the page already has it word for word. In Related, Entities Mentioned and Concepts Introduced or Referenced a link is added once per target. " +
    "Prose in a section you repeat (Definition, Summary, Why It Matters, Overview, …) goes directly below the existing text ONLY if at least half its content words are new to the page or it holds a new number. What is left out is named in `warnings`. To correct existing prose, tell the user to edit the file. " +
    "HARD DATA: when the content carries prices, budgets, dates, thresholds, results, measurements or technical specifics (endpoints, ports, config defaults, versions, decisions with reasons), put it in a `## Key Facts` section on the summary right after Key Takeaways: one bullet per fact (max 40, no nesting), each figure exactly as stated with unit or currency, what it is, its condition and its period or version, identifiers in backticks; keep page-specific figures on the entity/concept page; never invent or round a figure. " +
    "SOURCE CHECK: when the pages come from a text (a document, an email, notes, results), also pass that text word for word as `source_text`, in the dry run too. `source_check` in the reply then lists the source's lines whose figures, dates or identifiers stand on none of your pages: add what matters, then commit. It compares values only: a lost minus sign, a changed unit or currency, or a figure under the wrong period is not seen, so check those yourself. The text is kept beside the summary, so a detail on no page can still be found, and goes to the user's GitHub with Backup: never pass a password or key in it. " +
    "So when updating an existing page, call get_node first and send only what is new: a reworded list item is added beside the old one. " +
    "Returns the list of created and updated pages with byte counts so you can show the user what changed. " +
    "Refuses with a clear message if the EXACT same title + content was already saved to the wiki today (the slug is a hash of title+content+date — same inputs map to the same file). Two compiles with the same title but different content on the same day produce different files; an unchanged re-compile is refused. " +
    "If the user did not specify a domain, call list_domains first OR check the configured default domain. " +
    "Pass dry_run: true on the first call to preview what will be written, present the plan to the user, then call again with dry_run: false to commit. " +
    "" +
    "GROUNDING WIKILINKS (v2.5.5+): every [[wikilink]] you write MUST reference either (a) an existing page in the wiki, or (b) a page you are creating in this same call's additional_pages. " +
    "Inventing links to pages that do not exist creates broken links the user has to fix later. Before composing the summary, call get_index with view: \"pages\" to see which slugs exist on disk (on a large wiki, verify your candidates in one call with slugs: [...] instead of paging the full list), then write [[slug]] links that reference those exact slugs. " +
    "If a concept comes up that does NOT have an existing page, your options are: (1) add it to additional_pages so it gets created, or (2) write the term as plain text without [[brackets]]. " +
    "The response includes a `links` field with `resolved`, `normalized` (variant slugs auto-fixed), and `broken` counts so you can verify your work and decide whether to retry. " +
    "Use broken_link_policy='refuse' on fresh / new domains to have the call fail loudly if any link is broken — you'll get a sample of valid slugs back to retry with.",
  inputSchema: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: "Target domain slug (e.g. 'articles', 'business'). If omitted, the configured default domain is used; if no default is set, an error is returned.",
      },
      title: {
        type: 'string',
        description: "Human-readable title for this compilation. Becomes the summary page slug (with date and short hash appended for uniqueness). Example: 'Brainstorm: AI in Enterprise'.",
      },
      summary_content: {
        type: 'string',
        description:
          "Full markdown content for the summary page. Should follow the wiki convention: '## Key Takeaways' (bullet list of conclusions), " +
          "'## Concepts Introduced or Referenced' (bullets with [[wikilinks]]), '## Entities Mentioned' (bullets with [[wikilinks]]), '## Notes' (free prose if needed). " +
          "Do NOT include YAML frontmatter — the app injects it automatically. Keep [[wikilinks]] to bare slugs (no folder prefix) except for [[summaries/...]].",
      },
      additional_pages: {
        type: 'array',
        description: "Optional. Entity or concept pages that emerged from the conversation and should be created or updated. Each must have path starting with 'entities/' or 'concepts/' and end in '.md'. On an existing page, nothing is replaced: list items and new sections are added unless the page already has them word for word; prose in a section it has is added only if mostly new (what is left out is named in `warnings`). Read the page with get_node first and send only what is new.",
        items: {
          type: 'object',
          properties: {
            path:    { type: 'string', description: "Relative path, e.g. 'concepts/llm-deployment-strategies.md'" },
            content: { type: 'string', description: "Full markdown content (no YAML frontmatter)" },
          },
          required: ['path', 'content'],
        },
      },
      source_text: {
        type: 'string',
        description: "Optional. The text, notes or figures the pages were made from, word for word. It is compared with your pages (the reply's `source_check` names the figures, dates and identifiers that are on none of them) and kept beside the summary; a dry run keeps nothing. No passwords or keys.",
      },
      dry_run: {
        type: 'boolean',
        description: "If true, validate the input and return the planned changes WITHOUT writing anything. Use this on the first call to preview, then call again with dry_run: false to commit.",
        default: false,
      },
      broken_link_policy: {
        type: 'string',
        enum: ['keep', 'strip', 'refuse'],
        default: 'keep',
        description:
          "How to handle [[wikilinks]] that don't resolve to any existing page (and aren't being created in this same call). " +
          "'keep' (default) writes the link as-is and reports it in the response so you can decide. " +
          "'strip' removes the [[brackets]] so the prose reads naturally and no broken link lands on disk (lossy — you lose the link intent). " +
          "'refuse' aborts the whole compile if ANY broken link is found, returning the broken list + a sample of valid slugs so you can retry. Recommended for fresh / empty domains.",
      },
    },
    required: ['title', 'summary_content'],
  },
};

function slugify(title) {
  return String(title || 'compilation')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60)
    .replace(/-+$/, '') || 'compilation';
}

function shortHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 4);
}

function ensureSummaryHeading(content, title) {
  const heading = String(title || '').trim().replace(/\s+/g, ' ');
  if (!heading) return content;
  const fm = content.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  const head = fm ? fm[0] : '';
  const body = fm ? content.slice(head.length) : content;
  if (/^# /m.test(body)) return content;
  return `${head}${head && !head.endsWith('\n') ? '\n' : ''}# ${heading}\n\n${body}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// Lightweight validator for additional_pages paths. Mirrors writePage's own
// folder normalisation but rejects malformed inputs at the tool boundary so
// errors are surfaced cleanly to Claude instead of silently rewritten.
function validateAdditionalPath(p) {
  if (typeof p !== 'string' || !p) return 'path must be a non-empty string';
  if (p.includes('..') || p.startsWith('/')) return 'path must be relative and inside the wiki';
  if (!p.endsWith('.md')) return 'path must end in .md';
  const parts = p.split('/');
  if (parts.length !== 2) return 'path must be exactly <folder>/<slug>.md';
  const [folder, file] = parts;
  if (folder !== 'entities' && folder !== 'concepts') {
    return "folder must be 'entities/' or 'concepts/' (summaries/ is reserved for the auto-generated summary page)";
  }
  const slug = file.slice(0, -3);
  if (REFUSED_SLUGS.has(slug)) return 'path targets a reserved file';
  if (!/^[a-z0-9][a-z0-9\-]*$/i.test(slug)) return `slug "${slug}" must be lowercase alphanumeric with hyphens`;
  return null;
}

// Build a human-readable one-line "report" Claude can render in chat without
// composing it from the structured changes array.
function buildReport(domain, changes, dryRun) {
  const created   = changes.filter(c => c.status === 'created').length;
  const updated   = changes.filter(c => c.status === 'updated').length;
  const unchanged = changes.filter(c => c.status === 'unchanged').length;
  const lead = dryRun ? 'Plan (dry run)' : 'Compiled';
  const parts = [];
  if (created)   parts.push(`${created} new page${created === 1 ? '' : 's'}`);
  if (updated)   parts.push(`${updated} updated`);
  if (unchanged) parts.push(`${unchanged} unchanged`);
  if (!parts.length) parts.push('no changes');
  return `${lead} → '${domain}': ${parts.join(', ')}.`;
}

// ── Link grounding (v2.5.5+) ────────────────────────────────────────────────
//
// compile_to_wiki gets called with content the LLM composed BLIND — it doesn't
// know which slugs already exist in the target domain. Without grounding,
// Claude invents `[[machine-learning-fundamentals]]` and similar speculative
// links that don't resolve, producing dozens of broken links per compile on
// fresh domains.
//
// We mirror the Pass A/B/C normalisation that writePage already runs at
// write-time (src/brain/files.js step 5c) — but apply it BEFORE writePage so
// we can also REPORT what couldn't be resolved (broken). writePage's own
// pass then runs on our pre-resolved content as a no-op.
//
// Why duplicate the logic instead of importing? writePage runs per-page and
// only knows the on-disk inventory. Our pre-pass also needs to know the
// paths being CREATED in the same compile (so internal cross-references work
// — e.g. the summary references concepts/foo.md while concepts/foo.md is
// being created in additional_pages). Pulling that into writePage would
// over-couple the in-app ingest path, which doesn't have this concern.

const TITLE_PREFIX_RE = /^(dr|mr|mrs|ms|prof|sir|lord|lady)-/;
const ARTICLE_PREFIX_RE = /^(the|a|an)-/;

/**
 * Read existing slugs from disk and union with the slugs being created in
 * THIS compile call. Returns sets and a prefix-tolerant lookup map suitable
 * for tryResolveLink().
 */
async function buildSlugInventory(wikiDir, newPages) {
  const list = async (dir) => {
    try { return (await readdir(dir)).filter(f => f.endsWith('.md')); }
    catch { return []; }
  };
  const entityFiles  = await list(path.join(wikiDir, 'entities'));
  const conceptFiles = await list(path.join(wikiDir, 'concepts'));
  const summaryFiles = await list(path.join(wikiDir, 'summaries'));

  const entitySlugs  = new Set(entityFiles.map(f => f.slice(0, -3)));
  const conceptSlugs = new Set(conceptFiles.map(f => f.slice(0, -3)));
  const summarySlugs = new Set(summaryFiles.map(f => f.slice(0, -3)));

  // Slugs being created in this compile — folder taken from the path's
  // first segment so cross-references work even when the file doesn't
  // exist on disk yet.
  for (const p of newPages || []) {
    if (typeof p?.path !== 'string') continue;
    const slug = path.basename(p.path, '.md');
    if (p.path.startsWith('entities/'))       entitySlugs.add(slug);
    else if (p.path.startsWith('concepts/'))  conceptSlugs.add(slug);
    else if (p.path.startsWith('summaries/')) summarySlugs.add(slug);
  }

  // Prefix-tolerant lookup (Pass C): article prefix stripped + hyphens removed
  const allSlugsMap = new Map();
  const addToMap = (slugs, summaryFolder) => {
    for (const s of slugs) {
      const key = s.replace(ARTICLE_PREFIX_RE, '').replace(/-/g, '').toLowerCase();
      if (!allSlugsMap.has(key)) {
        allSlugsMap.set(key, summaryFolder ? { folder: 'summaries', slug: s } : { folder: null, slug: s });
      }
    }
  };
  addToMap(entitySlugs, false);
  addToMap(conceptSlugs, false);
  addToMap(summarySlugs, true);

  return { entitySlugs, conceptSlugs, summarySlugs, allSlugsMap };
}

/**
 * Resolve a single bare slug (folder prefix already stripped by caller)
 * against the inventory. Returns:
 *   { action: 'kept',       canonical: <same slug> }       — slug exists as-is
 *   { action: 'normalized', canonical: <normalised>, reason } — variant matched
 *   { action: 'broken',     canonical: null }              — no match found
 */
function tryResolveLink(slug, inventory) {
  const { entitySlugs, conceptSlugs, allSlugsMap } = inventory;

  // Already canonical?
  if (entitySlugs.has(slug) || conceptSlugs.has(slug)) {
    return { action: 'kept', canonical: slug };
  }

  // Pass A: title-prefix strip
  const stripped = slug.replace(TITLE_PREFIX_RE, '');
  if (stripped !== slug && (entitySlugs.has(stripped) || conceptSlugs.has(stripped))) {
    return { action: 'normalized', canonical: stripped, reason: 'title-prefix' };
  }

  // Pass B: hyphen-normalised match against entities and concepts
  const norm = slug.replace(/-/g, '').toLowerCase();
  for (const s of entitySlugs) {
    if (s.replace(/-/g, '').toLowerCase() === norm) {
      return { action: 'normalized', canonical: s, reason: 'hyphen-variant' };
    }
  }
  for (const s of conceptSlugs) {
    if (s.replace(/-/g, '').toLowerCase() === norm) {
      return { action: 'normalized', canonical: s, reason: 'hyphen-variant' };
    }
  }

  // Pass C: prefix-tolerant lookup (article + hyphen stripped)
  const normKey = slug.replace(ARTICLE_PREFIX_RE, '').replace(/-/g, '').toLowerCase();
  const hit = allSlugsMap.get(normKey);
  if (hit) {
    const target = hit.folder ? `${hit.folder}/${hit.slug}` : hit.slug;
    return { action: 'normalized', canonical: target, reason: 'prefix-tolerant' };
  }

  return { action: 'broken', canonical: null };
}

/**
 * Walk every [[wikilink]] in `content` and resolve it against the inventory.
 *
 * Handles:
 *   [[bare-slug]], [[summaries/foo]] (folder-prefixed), [[slug|alias]],
 *   `[[ slug ]]` (whitespace inside brackets).
 *
 * Returns the (possibly-rewritten) content plus stats so the caller can build
 * the v2.5.5 `links` response field and decide on `broken_link_policy`.
 *
 * Policy options:
 *   'keep'    — write broken links as-is, surface in the response
 *   'strip'   — replace `[[X]]` with the human-readable text (hyphens → spaces)
 *               so the prose still reads naturally but no broken link lands on disk
 *   'refuse'  — caller checks broken.length > 0 and aborts the entire compile
 */
function resolveLinksInContent(content, inventory, policy) {
  const broken = [];
  const normalized = [];
  let kept = 0;

  const newContent = content.replace(/\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g, (match, rawTarget, alias) => {
    let target = rawTarget.trim();
    let folderPrefix = '';
    if (target.includes('/')) {
      const idx = target.indexOf('/');
      folderPrefix = target.slice(0, idx + 1);
      target = target.slice(idx + 1);
    }

    const r = tryResolveLink(target, inventory);

    if (r.action === 'kept') {
      kept++;
      // If the source link had a wrong folder prefix (e.g. [[summaries/foo]]
      // pointing at entities/foo), strip the wrong prefix so the link
      // actually resolves in Obsidian. Mirrors writePage step 5b's strip of
      // entities/ and concepts/ prefixes — but here we have folder context
      // from inventory, so we can also fix mismatched [[summaries/...]]
      // pointing at an entity or concept.
      if (folderPrefix && folderPrefix !== 'summaries/') {
        // Source had entities/ or concepts/ — writePage step 5b will strip
        // it downstream. We could pre-strip here, but leave it to writePage
        // to keep this module focused on resolution-not-rewrite.
        return match;
      }
      if (folderPrefix === 'summaries/') {
        // Source said [[summaries/X]] but X resolved to an entity or
        // concept (not a summary). Drop the wrong prefix.
        return `[[${r.canonical}${alias || ''}]]`;
      }
      return match;
    }
    if (r.action === 'normalized') {
      normalized.push({ from: rawTarget.trim(), to: r.canonical, reason: r.reason });
      // r.canonical may itself include a folder (Pass C summary hit). Otherwise
      // preserve whatever folder prefix the source link had.
      const newTarget = r.canonical.includes('/') ? r.canonical : (folderPrefix + r.canonical);
      return `[[${newTarget}${alias || ''}]]`;
    }

    // Broken
    broken.push(rawTarget.trim());
    if (policy === 'strip') {
      // Drop brackets, render the text human-readably (hyphens → spaces).
      // Aliased links keep their alias text instead of the slug for nicer prose.
      const fallback = (alias ? alias.slice(1).trim() : target).replace(/-/g, ' ');
      return fallback;
    }
    return match; // keep / refuse — leave the link literal in content
  });

  return { content: newContent, kept, normalized, broken };
}

/**
 * Deduplicate broken links across the per-page results so the response
 * doesn't list the same `[[X]]` 5 times if a page references it 5 times.
 * Preserves first-seen file location for context.
 */
function dedupeBroken(brokenList) {
  const seen = new Map();
  for (const b of brokenList) {
    if (!seen.has(b.link)) seen.set(b.link, b);
  }
  return [...seen.values()];
}

/**
 * Which calls come from the app: the argument object that compileForApp made → { day }. A map only this file can reach, so
 * nothing an agent sends and nothing more handed to the handler opens the app's way. Not a function that both call: suites
 * count the tools that write by the read-only check INSIDE each handler, and it stays there.
 */
const FROM_APP = new WeakMap();

/**
 * The app's own way into this tool (v4.25.0), for what Claude or ChatGPT saved on the person's server days ago
 * (cloud-make.js). In no list of tools: an agent could set any day with it and write over its own "Already saved".
 * → what the tool answers, and with `ok: true` also, from the knowledge folder on:
 *     written: [{ sent, written }]  the summary first (`sent: null`), then the pages in their order: the path as sent, and
 *                                   the one it went to. ONLY WHAT writePage WROTE: once the app says "made", the server
 *                                   deletes its copy, so a page named here that stands nowhere would be lost for good.
 *                                   Named as the FILE is called, capitals too (namesOnDisk): GitHub is asked for that name.
 *                                   It says where a page went, not that its lines stand there: of prose most of which the page
 *                                   has already the rest is left out, with a warning. The caller reads the files itself.
 *     source                        the file with the source text, or null, also when keeping it failed or the person has
 *                                   written in that file: his words stay
 *   `day` (YYYY-MM-DD) is the day of the save. It is part of the summary's name: with today, a stop around midnight would
 *     make two summaries of one save.
 *   No `domain`: it throws. The tool takes the default one then, a brain of the person's own.
 *   `dry_run` in the text is not heard: the person was told that it is saved, and a preview writes nothing.
 *   IT GOES ON: a summary that is there is no "Already saved", for a first try can have stopped right behind it, with the
 *     pages still missing. writePage leaves out a list item the page has word for word, and the log is looked into first.
 * WHAT ONLY THE CALLER CAN KEEP: the day is fixed at the first try and handed in again; and a half-made save is put back
 * first where it can be (cloud-unsent.js). Written a second time, a code block, a list in a list, and a list item whose
 * link the app spelled differently the first time ([[concepts/x]] → [[x]]) stand there twice, and a line the person corrected
 * in between comes back beside his correction. What of the save stands on no page after that
 * (prose, see `written`) only the caller's own look finds, and it keeps it.
 */
export async function compileForApp(args, storage, { day } = {}) {
  // There and back through Date: only a whole, real day comes out as it went in (30 February would be 2 March).
  if (typeof day !== 'string' || !(Date.parse(day) >= 0) || new Date(day).toISOString().slice(0, 10) !== day) throw new TypeError('compileForApp: day must be YYYY-MM-DD');
  if (typeof args?.domain !== 'string' || !args.domain.trim()) throw new TypeError('compileForApp: domain is missing');
  const own = { ...args, dry_run: false };
  FROM_APP.set(own, { day });
  return compileToWikiHandler(own, storage);
}

/**
 * The summary of a save from the app. ONE SOURCE TEXT IS KEPT FOR A SUMMARY: of two saves under one name the second would take
 * the first one's away. So the source is part of the name (an agent that saves once more with a better source sends the same
 * words), and where the four signs of the hash are still those of another save, whose text lies there, the name gets twelve.
 * Asked again it finds the same name, for that other text still lies there.
 */
async function summaryOfApp(domain, start, corpus, sourceText) {
  if (!sourceText) return `${start}-${shortHash(corpus)}`;
  const long = crypto.createHash('sha256').update(`${corpus}\nsource_text\n${sourceText}`).digest('hex');
  const slug = `${start}-${long.slice(0, 4)}`;
  let names = [];
  try { names = await readdir(sourcesPath(domain)); } catch { /* no folder: nothing lies there */ }
  const others = names.some((f) => f.startsWith(`${slug}.`) && /\.[0-9a-f]{8}\.txt$/.test(f) && f !== `${slug}.${sourceTextStamp(sourceText)}.txt`);
  return others ? `${start}-${long.slice(0, 12)}` : slug;
}

const corpusOf = (title, summary, extra) => `${title}\n${summary}\n` + extra.map((p) => `${p.path}\n${p.content}`).join('\n');
/** The file of the summary compileForApp() will write for these arguments, from the brain's `wiki` on. A guess for whoever wants its old text first: nothing depends on it. */
export async function summaryFileOf(domain, { title, summary_content: text, additional_pages: pages, source_text: source }, day) {
  return `summaries/${await summaryOfApp(domain, `${slugify(title)}-${day}`, corpusOf(title, text, Array.isArray(pages) ? pages : []), typeof source === 'string' && source.trim() ? source : null)}.md`;
}

/** Has the person written in the file that is to hold this text? Its name says what the app put into it. */
async function isEditedSource(domain, slug, text) {
  const stamp = sourceTextStamp(text);
  try { return sourceTextStamp(await readFile(path.join(sourcesPath(domain), `${slug}.${stamp}.txt`))) !== stamp; } catch (err) { if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false; throw err; }
}

/**
 * The paths as the folder has them: `concepts/refund.md` → `concepts/Refund.md`. A Mac and Windows open the one under the name
 * of the other, git and GitHub do not: named as it was sent, the page would never be found on GitHub, and the server
 * would keep this save and every later one for ever. A name that is there sign by sign comes first: elsewhere both can be.
 */
async function namesOnDisk(domain, paths) {
  const fold = (name) => name.normalize('NFC').toLowerCase();
  const seen = new Map();   // each folder is read once: `concepts` can hold thousands
  const namesIn = async (rel) => {
    if (!seen.has(rel)) seen.set(rel, await readdir(path.join(path.dirname(wikiPath(domain)), rel)).catch(() => []));
    return seen.get(rel);
  };
  const out = [];
  for (const p of paths) {
    let real = '';
    for (const part of p.split('/')) {
      const names = await namesIn(real);
      real = path.posix.join(real, names.includes(part) ? part : names.find((n) => fold(n) === fold(part)) ?? part);
    }
    out.push(`${domain}/${real}`);
  }
  return out;
}

export async function compileToWikiHandler(args, storage) {
  const app = FROM_APP.get(args);   // undefined for every call of an agent
  // ── 1. Validate inputs ─────────────────────────────────────────────────────
  const { title, summary_content, additional_pages } = args || {};
  const dry_run = !!args?.dry_run;
  // What the pages were made from. Never a reason to refuse, and without it the reply is
  // what it always was. Not part of the slug's hash.
  const sourceText = typeof args?.source_text === 'string' && args.source_text.trim() ? args.source_text : null;
  const sourceCheck = async (paths, composed = []) => {
    if (!sourceText) return {};
    try {
      // Without the frontmatter: its `created` day is the app's, not something a page says.
      const onDisk = await Promise.all(paths.map((p) => readFile(path.join(wikiPath(domain), p), 'utf8')
        .then((t) => t.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ''), () => '')));
      return { source_check: checkAgainstSource(sourceText, [...composed, ...onDisk]) };
    } catch (err) {
      console.error('[compile_to_wiki] source check failed:', err.message);
      return {};
    }
  };
  const sourceSuffix = ({ source_check: c } = {}) => (c && c.missing
    ? ` ${c.missing} of ${c.details} figures, dates and identifiers of source_text are on none of these pages (see \`source_check\`).` : '');
  const linkPolicy = args?.broken_link_policy || 'keep';
  if (!['keep', 'strip', 'refuse'].includes(linkPolicy)) {
    return { ok: false, error: `broken_link_policy must be 'keep', 'strip', or 'refuse'; got '${linkPolicy}'` };
  }

  const resolved = await resolveDomainArg(args, storage, getDefaultDomain);
  if (resolved.error) return { ok: false, error: resolved.error };
  const domain = resolved.value;

  // Decision 7 — refuse writes to Shared Brain mirror domains. The
  // contribution model requires writes to originate from the user's
  // personal opted-in domain, not the read-only collective mirror.
  const readonlyRefusal = await refuseIfReadonly(domain);
  if (readonlyRefusal) return readonlyRefusal;

  if (typeof title !== 'string' || !title.trim()) {
    return { ok: false, error: 'title is required and must be a non-empty string' };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `title exceeds max length (${MAX_TITLE_LENGTH})` };
  }
  if (typeof summary_content !== 'string' || !summary_content.trim()) {
    return { ok: false, error: 'summary_content is required and must be a non-empty string' };
  }
  if (Buffer.byteLength(summary_content, 'utf8') > MAX_PAGE_BYTES) {
    return { ok: false, error: `summary_content exceeds per-page cap (${MAX_PAGE_BYTES} bytes)` };
  }
  if (summary_content.length > MAX_SUMMARY_LENGTH) {
    return { ok: false, error: `summary_content exceeds max length (${MAX_SUMMARY_LENGTH} chars)` };
  }

  // additional_pages — optional, validated per-item
  const extra = Array.isArray(additional_pages) ? additional_pages : [];
  if (extra.length + 1 > MAX_PAGES) {
    // The refusal used to stop at the number, and the obvious next move is a
    // trap: splitting into two calls that REUSE THE TITLE produces TWO summary
    // pages for one source. The idempotency slug is
    // `<title>-<date>-<4hex(corpus)>` and the corpus includes additional_pages
    // (see the hash below), so a different page set is a different hash, a
    // different slug, and no collision to refuse — the guard that exists to
    // prevent a duplicate summary cannot see this case at all. Say so here,
    // because this is the one moment the caller is deciding what to do next.
    return {
      ok: false,
      error:
        `Too many pages: ${extra.length + 1} requested, max ${MAX_PAGES} per call. ` +
        `Split the material by TOPIC into separate compile_to_wiki calls, and give each call ` +
        `its own DISTINCT title. Do not reuse one title across the calls: the summary page is ` +
        `keyed on title + date + content, so a second call with the same title and a different ` +
        `page set writes a SECOND summary page for the same source rather than extending the ` +
        `first. Entity and concept pages are safe to spread across calls — they merge on write.`,
    };
  }
  for (let i = 0; i < extra.length; i++) {
    const p = extra[i];
    if (!p || typeof p !== 'object') return { ok: false, error: `additional_pages[${i}] must be an object` };
    const pathErr = validateAdditionalPath(p.path);
    if (pathErr) return { ok: false, error: `additional_pages[${i}].path: ${pathErr}` };
    if (typeof p.content !== 'string' || !p.content.trim()) {
      return { ok: false, error: `additional_pages[${i}].content must be a non-empty string` };
    }
    if (Buffer.byteLength(p.content, 'utf8') > MAX_PAGE_BYTES) {
      return { ok: false, error: `additional_pages[${i}].content exceeds per-page cap (${MAX_PAGE_BYTES} bytes)` };
    }
  }

  // ── 2. Compute deterministic summary slug (idempotent on re-compile) ──────
  const today = app ? app.day : todayISO();
  const corpus = corpusOf(title, summary_content, extra);
  const start = `${slugify(title)}-${today}`;
  const summarySlug = app ? await summaryOfApp(domain, start, corpus, sourceText) : `${start}-${shortHash(corpus)}`;
  const summaryPath = `summaries/${summarySlug}.md`;
  const wikiDir = wikiPath(domain);
  const summaryFullPath = path.join(wikiDir, summaryPath);

  if (!app && existsSync(summaryFullPath) && !dry_run) {
    return {
      ok: false,
      error: `Already saved to ${summaryPath}. Same content + title + date detected. Either change the title, extend the conversation with new findings, or delete that file in the wiki to start over.`,
    };
  }

  // ── 2.5. Pre-write link grounding (v2.5.5+) ──────────────────────────────
  //
  // Resolve every [[wikilink]] in the summary + each additional page against
  // the union of (existing slugs on disk, slugs being created in this call).
  // - kept       — link already points to a real slug
  // - normalized — variant slug matched a real one (e.g. dr-foo → foo)
  // - broken     — no match; will be reported / stripped / refused per policy
  //
  // We do this BEFORE writePage so writePage's own Pass A/B/C runs as a no-op
  // on the already-resolved content, AND so we can refuse / report the
  // unresolved cases. Without this pre-pass, fresh domains routinely
  // accumulate dozens of broken links per compile.
  const allInputPages = [
    { path: summaryPath, content: summary_content },
    ...extra,
  ];
  const inventory = await buildSlugInventory(wikiDir, allInputPages);

  const resolvedPages = [];
  let totalKept = 0;
  const allNormalized = [];
  const allBrokenRaw = [];
  for (const p of allInputPages) {
    const r = resolveLinksInContent(p.content, inventory, linkPolicy);
    resolvedPages.push({ path: p.path, content: p.path === summaryPath ? ensureSummaryHeading(r.content, title) : r.content });
    totalKept += r.kept;
    for (const n of r.normalized) allNormalized.push({ in: p.path, ...n });
    for (const link of r.broken) allBrokenRaw.push({ in: p.path, link });
  }
  const allBroken = dedupeBroken(allBrokenRaw);
  const linkStats = {
    total: totalKept + allNormalized.length + allBrokenRaw.length,
    resolved: totalKept,
    normalized: allNormalized.length,
    broken: allBroken,
    broken_count: allBroken.length,
    policy: linkPolicy,
  };

  // Refuse mode: bail BEFORE writing. Hand Claude a sample of valid slugs so
  // the retry loop is fast on big wikis.
  if (linkPolicy === 'refuse' && allBroken.length > 0) {
    const validSlugsSample = [
      ...[...inventory.entitySlugs].sort().slice(0, 30),
      ...[...inventory.conceptSlugs].sort().slice(0, 30),
    ];
    return {
      ok: false,
      error: `${allBroken.length} broken wikilink${allBroken.length === 1 ? '' : 's'} detected with broken_link_policy='refuse'. Either change those links to existing slugs, add the missing pages to additional_pages, or call again with broken_link_policy='keep'.`,
      links: linkStats,
      valid_slugs_sample: validSlugsSample,
    };
  }

  // ── 3. Dry-run: simulate the writes without touching disk ─────────────────
  if (dry_run) {
    const planned = resolvedPages.map(p => ({
      path: p.path,
      status: p.path === summaryPath
        ? 'created'
        : (existsSync(path.join(wikiDir, p.path)) ? 'updated' : 'created'),
      bytes: Buffer.byteLength(p.content, 'utf8'),
    }));
    const brokenSuffix = allBroken.length
      ? ` ⚠️ ${allBroken.length} broken link${allBroken.length === 1 ? '' : 's'} would land in the wiki (see \`links.broken\`).`
      : '';
    // An existing page that already holds a detail holds it: its text counts too.
    const checked = await sourceCheck(extra.map((p) => p.path), resolvedPages.map((p) => p.content));
    return {
      ok: true,
      dry_run: true,
      domain,
      title,
      summary_path: summaryPath,
      planned_pages: planned,
      links: linkStats,
      ...checked,
      report: `Plan (dry run) → '${domain}': would write ${planned.length} page${planned.length === 1 ? '' : 's'} (${planned.filter(p => p.status === 'created').length} new, ${planned.filter(p => p.status === 'updated').length} updated).${brokenSuffix}${sourceSuffix(checked)} Call again with dry_run: false to commit.`,
    };
  }

  // ── 4. Real write: pages → syncSummaryEntities → index → log → audit ──────
  // Use the link-resolved content (normalized variants applied; brokens
  // either preserved or stripped per policy).
  const resolvedSummary = resolvedPages.find(p => p.path === summaryPath)?.content ?? summary_content;
  const resolvedExtra = resolvedPages.filter(p => p.path !== summaryPath);

  // v3.0.1-beta.8: respect the file-based write lock used by the web-server
  // for ingest + compile + health-fix-all. The MCP server runs in a child
  // process spawned by Claude Desktop — separate from the Curator web app
  // process — so the in-memory write registry isn't visible. The file lock
  // under <domain>/.write-lock IS shared. Without this check, Claude Desktop
  // calling compile_to_wiki while the Curator UI is running an ingest on the
  // same domain would race writePage with itself, producing undefined merge
  // outcomes. With the check + 30-minute stale-lock TTL we hold a safe
  // boundary across processes.
  const releaseFileLock = await acquireFileLock(domainPath(domain), { op: 'mcp:compile_to_wiki' });
  if (!releaseFileLock) {
    return {
      ok: false,
      error: `Another process is writing to "${domain}" right now (likely the Curator app adding a source or saving to the wiki). Wait a moment and retry. If you believe this is stale, delete <domains>/${domain}/.write-lock manually.`,
      conflict: 'file_lock',
    };
  }

  let mcpResult;
  try {

  const writeRecords = [];

  // 4a. Summary page
  // A write that leaves wording out says so, here as in ingest's report.
  const writeWarnings = [];
  const onWarn = (w) => writeWarnings.push(w);
  // A page (or index.md) that cannot be read now is left as it is. An agent hears which one, and the others are written.
  // The app's own save is thrown on: it has to wait whole, for with a line "made" the server deletes the last copy.
  const saidUnread = (what) => (err) => {
    if (app || !(err instanceof PageUnreadableError)) throw err;
    onWarn(`${what} (${err.message})`);
    return null;
  };
  const summaryRecord = await writePage(domain, summaryPath, resolvedSummary, { onWarn, authored: true }).catch(saidUnread(`"${summaryPath}" was not saved`));
  if (summaryRecord) {
    writeRecords.push({
      originalPath: summaryPath,
      record: summaryRecord,
      summaryHint: title.slice(0, 160),
    });
  } else {
    return { ok: false, error: writeWarnings[writeWarnings.length - 1] || 'Failed to write summary page (writePage returned null)' };
  }

  // 4b. Additional pages
  for (const p of resolvedExtra) {
    const rec = await writePage(domain, p.path, p.content, { onWarn, authored: true }).catch(saidUnread(`"${p.path}" was not saved: send it again later, under another title`));
    if (rec) {
      writeRecords.push({
        originalPath: p.path,
        record: rec,
        // v3.83.0: the page's first body sentence, through the SAME
        // deriveDescription Health's rebuild uses — it skips every heading
        // (the old first-line heuristic kept `## Overview` text, which is how
        // rows like "Overview ARIA is…" got into index.md).
        summaryHint: deriveDescription(p.content, p.path),
      });
    }
  }

  // 4c. Sync summary backlinks (entities mentioned → backlink to summary)
  const canonicalPaths = writeRecords.map(w => w.record.canonPath);
  // A link to a page written later in this call can resolve now.
  await tidyWrittenLinks(domain, canonicalPaths);
  const summaryCanon = canonicalPaths.find(p => p.startsWith('summaries/'));
  if (summaryCanon) {
    await syncSummaryEntities(domain, summaryCanon, canonicalPaths);
  }

  // 4d. Programmatic index merge (no LLM call). v3.83.0: the SHARED helper
  //     (src/brain/wiki-index.js) the app's ingest and compile use — every
  //     page this call touched (any status) that has no row by canonical path
  //     gets one; index.md is re-read at merge time.
  const indexRecord = await ensurePagesInIndex(domain, writeRecords.map(w => ({
    canonPath: w.record.canonPath,
    description: w.summaryHint ? cellSafe(w.summaryHint) : null,
  }))).catch(saidUnread('The pages are saved, but not in index.md yet: Wiki health can add them'));
  const pagesWritten = writeRecords.map((w, i) => ({ sent: i ? w.originalPath : null, page: `wiki/${w.record.canonPath}` }));   // before index.md joins them
  if (indexRecord) writeRecords.push({ originalPath: 'index.md', record: indexRecord });

  let kept = null;   // the source text, below
  const appAnswer = async () => {
    const names = await namesOnDisk(domain, [...pagesWritten.map((w) => w.page), ...(kept ? [`${SOURCES_DIR}/${kept.name}`] : [])]);
    return { written: pagesWritten.map((w, i) => ({ sent: w.sent, written: names[i] })), source: kept ? names.at(-1) : null };
  };

  // 4e. Append to log
  const pageList = canonicalPaths.map(p => `  - ${p}`).join('\n');
  const logEntry = `## [${today}] mcp:compile_to_wiki | ${title}\nPages created or updated:\n${pageList}\n`;
  // The app may ask again. The entry is known by its summary's path: the same title on the same day can be another save.
  const isLogged = async () => (await readFile(path.join(wikiDir, 'log.md'), 'utf8').catch(() => '')).split(/\r?\n/).includes(`  - ${summaryRecord.canonPath}`);
  try { if (!app || !(await isLogged())) await appendLog(domain, logEntry); } catch (err) { console.error('[compile_to_wiki] appendLog failed:', err.message); }

  // 4f. Audit log (machine-private, gitignored). Includes link stats so the
  //     user can later trace which compiles introduced broken links.
  try {
    await storage.appendToWriteAudit(domain, {
      ts: new Date().toISOString(),
      tool: 'compile_to_wiki',
      title,
      summary_path: summaryCanon || summaryPath,
      paths: writeRecords.map(w => w.record.canonPath),
      bytes: writeRecords.reduce((sum, w) => sum + (w.record.bytesAfter || 0), 0),
      links: {
        resolved: linkStats.resolved,
        normalized: linkStats.normalized,
        broken: linkStats.broken_count,
        policy: linkPolicy,
      },
    });
  } catch { /* best-effort */ }

  // ── 5. Build response ─────────────────────────────────────────────────────
  const changes = writeRecords.map(w => ({
    canonPath:       w.record.canonPath,
    status:          w.record.status,
    bytesBefore:     w.record.bytesBefore,
    bytesAfter:      w.record.bytesAfter,
    sectionsChanged: w.record.sectionsChanged || [],
    bulletsAdded:    w.record.bulletsAdded || 0,
  }));

  // Link analysis is the most actionable signal in the response — make it
  // easy for Claude to spot broken links and propose follow-ups.
  const baseReport = buildReport(domain, changes, false);
  const linkSuffix =
    allBroken.length === 0
      ? (allNormalized.length ? ` All ${linkStats.total} wikilinks resolved (${allNormalized.length} auto-normalised from variants).` : '')
      : linkPolicy === 'strip'
        ? ` ${allBroken.length} broken link${allBroken.length === 1 ? '' : 's'} stripped (rendered as plain text). See \`links.broken\` for what was dropped.`
        : ` ⚠️ ${allBroken.length} broken link${allBroken.length === 1 ? '' : 's'} written as-is. See \`links.broken\` — consider adding those pages to additional_pages on a follow-up call, or use broken_link_policy='strip' / 'refuse'.`;

  // The text itself is kept beside the summary, as an added file's is (source-text.js).
  if (sourceText) {
    try {
      if (app && await isEditedSource(domain, path.posix.basename(summaryRecord.canonPath, '.md'), sourceText)) throw new Error('somebody wrote in its file, and that stays as it is');
      kept = await keepSourceText(domain, { summaryPath: summaryRecord.canonPath, text: sourceText });
    } catch (err) { writeWarnings.push(`The source text was not kept: ${String((err && err.message) || err).slice(0, 200)}. The pages were saved.`); }
  }
  // Read back off disk: a line the merge left out is not on the page.
  const checked = await sourceCheck(canonicalPaths);

  mcpResult = {
    ok: true,
    domain,
    title,
    summary_path: summaryCanon || summaryPath,
    pages_written: canonicalPaths,
    changes,
    links: linkStats,
    ...checked,
    ...(writeWarnings.length ? { warnings: writeWarnings } : {}),
    report: baseReport + linkSuffix + sourceSuffix(checked),
    next:
      allBroken.length > 0
        ? 'Review `links.broken`. To add the missing pages, call compile_to_wiki again with `additional_pages` covering those slugs.'
        : 'Use get_node or get_summary to read any of the pages back, or scan_wiki_health to check for any issues introduced.',
    ...(app ? await appAnswer() : {}),
  };

  } finally {
    // v3.0.1-beta.8: always release the cross-process file lock so a
    // crashed / errored compile doesn't leave a stale lock that blocks the
    // next call until the 30-minute TTL.
    try { await releaseFileLock(); } catch { /* best-effort */ }

    // Drop mcp/graph.js's cached read of this domain. Without it, the very
    // next get_node / search_wiki / get_backlinks in the SAME conversation
    // answers from a graph built before this compile and reports the page we
    // just wrote as absent — the cache's own file-count invalidation could
    // not fire inside its 10-minute TTL. Deliberately in `finally`, not on
    // the success path: a compile that threw after writePage() has changed
    // the wiki too, and a cache that is merely REBUILT is never wrong, only
    // slower.
    try { invalidateGraph(domain); } catch { /* never let a cache drop fail a write */ }
  }
  return mcpResult;
}
