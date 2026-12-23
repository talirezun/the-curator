/**
 * Health write tools — v2.5.2 MCP
 *
 * Three tools that wrap the existing src/brain/health.js + health-ai.js
 * machinery via direct import:
 *   - scan_wiki_health           → src/brain/health.js scanWiki()
 *   - fix_wiki_issue             → src/brain/health.js fixIssue() (+ AUTO_FIXABLE gate)
 *   - scan_semantic_duplicates   → src/brain/health-ai.js (cost-gated, opt-in)
 *
 * The user's existing dismissals (v2.5.1+ JSONL store) automatically filter
 * scan results — Claude never sees issues the user already skipped on either
 * surface. Persistent dismissals are managed by the dismissed.js tools.
 *
 * Three-tier handling for Claude (encoded in tool descriptions, not code):
 *   - Auto-fixable types  → call fix_wiki_issue without asking
 *   - Review-only types   → confirm with user, then call
 *   - semanticDupe        → ALWAYS preview first, then confirm, then commit
 *
 * Destructive `semanticDupe` merges are gated at the tool level: the first
 * call MUST pass preview: true to receive a diff plan; only then is a second
 * call (with preview: false) allowed to apply.
 */

import { mcpWhy } from '../../src/brain/shell-keys.js';
import {
  scanWiki,
  fixIssue,
  AUTO_FIXABLE,
  previewSemanticDuplicateMerge,
  semanticMergeBasisNow,
} from '../../src/brain/health.js';
import {
  estimateSemanticDuplicateScan,
  scanSemanticDuplicates,
} from '../../src/brain/health-ai.js';
import { getAiHealthSettings, getDefaultDomain } from '../../src/brain/config.js';
import { domainPath } from '../../src/brain/files.js';
import { acquireFileLock } from '../../src/brain/write-registry.js';
import { invalidateGraph } from '../graph.js';
import { resolveDomainArg, refuseIfReadonly } from '../util.js';

// ── scan_wiki_health ─────────────────────────────────────────────────────────

export const scanWikiHealthDefinition = {
  name: 'scan_wiki_health',
  description:
    "Scan the user's second brain wiki for structural issues — broken links, pages nothing links to, duplicate entities, hyphenation drift, folder-prefix violations, missing backlinks, untidy summary link lists. " +
    "Use this when the user asks to 'check my wiki', 'find problems', 'clean up my wiki', 'audit my second brain', 'see what's broken'. " +
    "Returns categorized issue lists. Issues the user has already dismissed (via the in-app Health panel, in the Domains view, or a previous MCP session) are filtered out automatically — counts.dismissed reports how many. " +
    "Pair this with fix_wiki_issue to apply repairs. Auto-fixable types (folderPrefixLinks, missingBacklinks, summaryLinkSections, brokenLinks WITH a suggestedTarget) can be fixed without confirmation; crossFolderDupes and hyphenVariants delete a page, so tell the user which one first. " +
    "summaryLinkSections is one row per summary whose 'Entities Mentioned' / 'Concepts Introduced or Referenced' lists repeat a line or file a page under the wrong section ({ summary, duplicateLines, conceptsToMove, entitiesToMove, sampleConcepts, sampleEntities }); its fix is deterministic and keeps every link on the page. " +
    "Review-only types (orphans, brokenLinks WITHOUT a target) require human judgement — confirm with the user before fixing or dismissing. " +
    "indexDrift (index.md missing pages or carrying stale rows) is reported only: tell the user, never try to fix it — the user rebuilds index.md in the app, and until then get_index with view: \"pages\" lists every page from the files on disk.",
  inputSchema: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: "Target domain slug (e.g. 'articles'). If omitted, uses the configured default domain.",
      },
    },
    required: [],
  },
};

// TEST-ONLY seam: lets a suite feed scan_wiki_health a stubbed scan report
// (e.g. one carrying indexDrift before the producer exists). null restores
// the real scanWiki. Never set outside scripts/.
let scanWikiImpl = null;
export function __setScanWikiForTest(fn) { scanWikiImpl = typeof fn === 'function' ? fn : null; }

export async function scanWikiHealthHandler(args, storage) {
  const domain = await resolveDomainArg(args, storage, getDefaultDomain);
  if (domain.error) return { ok: false, error: domain.error };

  const report = await (scanWikiImpl || scanWiki)(domain.value);
  // v3.83.0 — indexDrift: [] | [{ missing, stale, … }] (src/brain/health.js).
  // APP-ONLY: counted and reported, never auto-fixable, never dismissible.
  // Read defensively — a scan from a build without the field reports nothing.
  const indexDrift = Array.isArray(report.indexDrift) ? report.indexDrift : [];
  const appOnlyCount = indexDrift.length;
  // v3.84.0 — summaryLinkSections: auto-fixable, one row per summary. Read
  // defensively like indexDrift.
  const summaryLinkSections = Array.isArray(report.summaryLinkSections) ? report.summaryLinkSections : [];
  const total =
    report.brokenLinks.length +
    report.orphans.length +
    report.folderPrefixLinks.length +
    report.crossFolderDupes.length +
    report.hyphenVariants.length +
    report.missingBacklinks.length +
    summaryLinkSections.length +
    appOnlyCount;

  // Fixable count — broken links with a target are also auto-fixable.
  const autoFixableTypes = ['folderPrefixLinks', 'crossFolderDupes', 'hyphenVariants', 'missingBacklinks'];
  const autoFixableCount =
    report.brokenLinks.filter(b => b.suggestedTarget).length +
    autoFixableTypes.reduce((sum, t) => sum + (report[t]?.length || 0), 0) +
    summaryLinkSections.length;
  const reviewOnlyCount = total - autoFixableCount - appOnlyCount;
  const drift = indexDrift[0] || null;
  const driftSentence = drift ? indexDriftSentence(drift) : '';

  // Issues are placed at the top level (not nested under `issues`) so the
  // MCP response-size guard's progressive-trim logic can find and shrink them
  // by name on a very-large-domain scan. Same field names the in-app /api/health
  // endpoint returns, just lifted up by one level.
  return {
    ok: true,
    domain: domain.value,
    scanned_at: report.scannedAt,
    counts: {
      ...report.counts,
      total_issues:    total,
      auto_fixable:    autoFixableCount,
      review_only:     reviewOnlyCount,
      app_only:        appOnlyCount,
    },
    brokenLinks:       report.brokenLinks,
    orphans:           report.orphans,
    folderPrefixLinks: report.folderPrefixLinks,
    crossFolderDupes:  report.crossFolderDupes,
    hyphenVariants:    report.hyphenVariants,
    missingBacklinks:  report.missingBacklinks,
    summaryLinkSections,
    indexDrift,
    report:
      total === 0
        ? `Wiki '${domain.value}' is clean. No structural issues.${report.counts.dismissed ? ` (${report.counts.dismissed} previously dismissed.)` : ''}`
        : `Found ${total} issue${total === 1 ? '' : 's'} in '${domain.value}': ${autoFixableCount} auto-fixable, ${reviewOnlyCount} review-only${appOnlyCount ? `, ${appOnlyCount} app-only` : ''}${report.counts.dismissed ? `, ${report.counts.dismissed} previously dismissed` : ''}.${driftSentence}`,
  };
}

/** The scan report's indexDrift sentence. Numbers come from the scan row. */
function indexDriftSentence(drift) {
  const missing = Number.isFinite(drift.missing) ? drift.missing : 0;
  const stale = Number.isFinite(drift.stale) ? drift.stale : 0;
  const what = missing
    ? `index.md is missing ${missing} page${missing === 1 ? '' : 's'}${stale ? ` and has ${stale} row${stale === 1 ? '' : 's'} for pages that no longer exist` : ''}`
    : `index.md has ${stale} row${stale === 1 ? '' : 's'} for pages that no longer exist`;
  return ` ${what} — the user rebuilds it in the app (Your brain › the domain › Health › Rebuild index, previewed first); ` +
    `it cannot be fixed over MCP. Until then use get_index with view: "pages" for a complete page list.`;
}

/** The app-only refusal sentence, shared by error and report. */
const INDEX_DRIFT_APP_ONLY =
  'Rebuilding index.md is done by the user in the app (Your brain › the domain › Health › Rebuild index), which previews ' +
  'the change before writing. It is not fixable over MCP.';

// ── fix_wiki_issue ───────────────────────────────────────────────────────────

const FIXABLE_TYPES = new Set([
  'brokenLinks',
  'folderPrefixLinks',
  'crossFolderDupes',
  'hyphenVariants',
  'missingBacklinks',
  'summaryLinkSections', // v3.84.0 — deterministic summary link-list tidy
  'orphanLink',     // pseudo-type for AI orphan-rescue (Phase 2)
  'semanticDupe',   // pseudo-type for semantic-dupe merge (Phase 3, DESTRUCTIVE, gated)
]);

const SEMANTIC_DUPE_PREVIEWED = new Map(); // preview key → the basis that preview returned
function previewKey(issue) {
  if (!issue) return null;
  const a = `${issue.removeFolder || issue.folderA}/${issue.removeSlug || issue.slugA}`;
  const b = `${issue.keepFolder   || issue.folderB}/${issue.keepSlug   || issue.slugB}`;
  return [a, b].sort().join('||');
}

export const fixWikiIssueDefinition = {
  name: 'fix_wiki_issue',
  description:
    "Apply ONE fix to the user's second brain wiki. Use after scan_wiki_health to repair an issue you've decided to act on. " +
    "PASS BACK THE ISSUE OBJECT SCAN_WIKI_HEALTH GAVE YOU. Do not compose one, and do not substitute your own idea of the right target — the scanner's suggestions come from deterministic slug normalisation, yours would be a guess, and a wrong retarget writes a factually wrong link into every page that referenced it. " +
    "Safe to apply without asking, PROVIDED the issue object came from scan_wiki_health: folderPrefixLinks, missingBacklinks, summaryLinkSections, and brokenLinks that already carry a suggestedTarget. " +
    "summaryLinkSections rewrites ONE summary's two link lists only: a page listed twice keeps one line, a concept page filed under 'Entities Mentioned' moves to 'Concepts Introduced or Referenced' (and an entity page the other way); every link stays on the page and nothing else on it changes — the fix refuses to write otherwise (reason: 'link-guard'). Pass { summary } from the scan row. " +
    "brokenLinks WITHOUT a scanner suggestedTarget is not fixable here — say so and leave the link alone, or point the user at the AI broken-link fixer in the app's Health panel (Domains view), which previews the whole plan before writing. A suggestedTarget you invented is rejected unless it names a page that exists, and even then it is your guess, not the scanner's. " +
    "crossFolderDupes and hyphenVariants merge two pages and DELETE one of them (inbound links are repointed in every form: [[x]], [[x#heading]], ![[x]], [text](x.md), canvas cards; the page kept is the one named keep or suggestedSlug, however long the other is, and the deleted page's text moves onto it): tell the user which page disappears before you call them. " +
    "The server checks the claim: a request whose pages are not spellings of one name by the scan's own rule is refused (reason: 'merge-not-related') and nothing is deleted. A hyphenVariants group where only some pages could merge reports fixed: 0 with partial: true, merged and refused. " +
    "Review-only types require user confirmation in chat first: orphanLink (the AI-orphan-rescue pseudo-type — pass it the slug of the page nothing links to + target slug + bullet description), semanticDupe (the destructive merge pseudo-type). " +
    "semanticDupe is DESTRUCTIVE: it deletes the duplicate file and rewrites every [[old-slug]] link across the domain. " +
    "REQUIRED: call once with preview: true first to receive the diff plan; show the user what will change; then call again with preview: false to commit. " +
    "Without a preview having been performed in this MCP session, a preview: false call on semanticDupe is refused. " +
    "A preview covers exactly what it showed: the same page kept and the same text on both pages. If either changed, or you swap which page stays, the merge is refused (reason: 'preview-stale'), nothing is written, and you preview again. " +
    "indexDrift is app-only and is refused here (reason: 'app-only'): the user rebuilds index.md in the app's Wiki health. " +
    "UNDO: a fix that changes pages first saves a copy of each one on this computer, and the reply's undo field names the change. The user can undo it in the app (Wiki health, Recent changes) for 30 days, on this computer only: every page back or none, refused if a page changed since. There is no undo over the MCP; say where it is, never that the change is permanent.",
  inputSchema: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: "Target domain slug. If omitted, uses the configured default domain.",
      },
      type: {
        type: 'string',
        // DERIVED from AUTO_FIXABLE (src/brain/health.js) rather than re-typed
        // beside it — same pattern as DISMISSIBLE_TYPE_VALUES in
        // mcp/tools/dismissed.js. A client can validate before calling, and
        // the description sentence cannot list a value the runtime gate
        // (AUTO_FIXABLE.has(type), a few lines below) does not also accept.
        enum: [...AUTO_FIXABLE],
        description: `Issue type. One of: ${[...AUTO_FIXABLE].join(', ')}.`,
      },
      issue: {
        type: 'object',
        description:
          "The issue object as returned by scan_wiki_health. Field shape depends on type:\n" +
          " - brokenLinks: { sourceFile, linkText, suggestedTarget } — suggestedTarget must name a page that EXISTS (a bare entity/concept slug, or summaries/<slug>); anything else is refused\n" +
          " - folderPrefixLinks: { sourceFile, linkText }\n" +
          " - crossFolderDupes: { keep, remove }\n" +
          " - hyphenVariants: { files: [...], suggestedSlug }\n" +
          " - missingBacklinks: { summary, entity, summarySlug }\n" +
          " - summaryLinkSections: { summary } — e.g. 'summaries/foo.md'\n" +
          " - orphanLink: { orphanSlug, targetSlug, description }\n" +
          " - semanticDupe: { keepSlug, keepFolder, removeSlug, removeFolder, rationale }",
      },
      preview: {
        type: 'boolean',
        description:
          "REQUIRED for semanticDupe on the first call (returns the diff plan without applying). For other types, preview is ignored — they apply directly.",
        default: false,
      },
    },
    required: ['type', 'issue'],
  },
};

export async function fixWikiIssueHandler(args, storage) {
  const domain = await resolveDomainArg(args, storage, getDefaultDomain);
  if (domain.error) return { ok: false, error: domain.error };

  // Decision 7 — refuse writes to Shared Brain mirror domains.
  const readonlyRefusal = await refuseIfReadonly(domain.value);
  if (readonlyRefusal) return readonlyRefusal;

  const { type, issue } = args || {};
  const preview = !!args?.preview;

  if (!type || typeof type !== 'string') return { ok: false, error: 'type is required' };
  // v3.83.0 — indexDrift is APP-ONLY (not in AUTO_FIXABLE, and never will be
  // from here): the app's rebuild previews the whole new index.md first.
  if (type === 'indexDrift') {
    return {
      ok: false,
      domain: domain.value,
      type,
      reason: 'app-only',
      error: INDEX_DRIFT_APP_ONLY,
      report: `REFUSED — nothing was written. ${INDEX_DRIFT_APP_ONLY} Tell the user, and use get_index with view: "pages" for a complete page list meanwhile.`,
    };
  }
  if (!FIXABLE_TYPES.has(type))            return { ok: false, error: `Type "${type}" cannot be fixed via this tool. Valid: ${[...FIXABLE_TYPES].join(', ')}` };
  if (!AUTO_FIXABLE.has(type))             return { ok: false, error: `Type "${type}" is not auto-fixable in this codebase` };
  if (!issue || typeof issue !== 'object') return { ok: false, error: 'issue is required and must be an object' };

  // ── semanticDupe: hard preview gate ──────────────────────────────────────
  let previewedBasis = null;
  if (type === 'semanticDupe') {
    const key = previewKey(issue);
    if (preview) {
      let planned;
      try {
        planned = await previewSemanticDuplicateMerge(domain.value, issue);
      } catch (err) {
        // A pair an earlier merge already consumed is ALREADY RESOLVED, not a
        // tool failure. Returned as a structured refusal with the missing page
        // named, so the model moves to the next pair instead of retrying this
        // one or re-running the paid scan. No preview token is issued — there
        // is nothing to confirm.
        if (err && err.code === 'SEMANTIC_PAIR_STALE') {
          return {
            ok: false,
            domain: domain.value,
            type,
            reason: 'pair-already-resolved',
            ...(err.missing ? { missing: err.missing } : {}),
            error: err.message,
            report: `ALREADY RESOLVED — ${err.missing || 'one page of this pair'} no longer exists, so there is nothing to preview or merge. The scan emits every pair above threshold, so one merge inside a family of near-identical pages resolves its siblings. Move on to the next pair.`,
          };
        }
        throw err;
      }
      if (key) SEMANTIC_DUPE_PREVIEWED.set(`${domain.value}|${key}`, planned.basis);
      return {
        ok: true,
        preview: true,
        domain: domain.value,
        type,
        plan: planned,
        report: `Preview: would merge '${planned.removePath}' into '${planned.keepPath}', rewriting links across ${planned.affectedCount} files. Confirm with the user, then call fix_wiki_issue again with preview: false.`,
      };
    }
    if (!key || !SEMANTIC_DUPE_PREVIEWED.has(`${domain.value}|${key}`)) {
      return {
        ok: false,
        error: 'semanticDupe merges require a preview first. Call this tool with preview: true to see the diff plan, present it to the user, then call again with preview: false.',
      };
    }
    // Consume the preview token so each merge requires a fresh preview.
    previewedBasis = SEMANTIC_DUPE_PREVIEWED.get(`${domain.value}|${key}`);
    SEMANTIC_DUPE_PREVIEWED.delete(`${domain.value}|${key}`);
  }

  // v3.0.1-beta.8: respect the cross-process file lock. fixIssue() is
  // destructive on AUTO_FIXABLE types (composeMergedPage + rm() on
  // crossFolderDupes / hyphenVariants / semanticDupe). Racing it against an
  // in-flight Curator-app ingest writing to the same files is a recipe for
  // confusing data loss.
  const releaseFileLock = await acquireFileLock(domainPath(domain.value), { op: 'mcp:fix_wiki_issue' });
  if (!releaseFileLock) {
    return {
      ok: false,
      error: `Another process is writing to "${domain.value}" right now (likely the Curator app). Wait a moment and retry. If you believe this is stale, delete <domains>/${domain.value}/.write-lock manually.`,
      conflict: 'file_lock',
    };
  }

  let result;
  try {
    // Under the lock, so what it compares is what the merge reads. The preview's key
    // above does not know which way round a pair was, and knows nothing of its text.
    // A gone page has no basis, and goes on to fixIssue's own refusal.
    if (previewedBasis) {
      const now = await semanticMergeBasisNow(domain.value, issue);
      if (now !== null && now !== previewedBasis) {
        return {
          ok: false,
          domain: domain.value,
          type,
          reason: 'preview-stale',
          error: 'One of these pages changed since the preview, or the page to keep is a different one now.',
          report: 'REFUSED — nothing was written. One of these pages changed since the preview, or the page to keep is a different one now. Call fix_wiki_issue with preview: true again, show the user the new plan, then commit that.',
        };
      }
    }
    result = await fixIssue(domain.value, type, issue);
  } finally {
    try { await releaseFileLock(); } catch { /* best-effort */ }

    // Drop mcp/graph.js's cached read of this domain — same reason as
    // compile_to_wiki, and more urgent here because fixIssue() DELETES files
    // on crossFolderDupes / hyphenVariants / semanticDupe. A stale graph would
    // keep serving a page that no longer exists, and keep reporting the
    // backlinks that were just rewritten. In `finally` because a fix that
    // threw partway can still have changed the wiki.
    try { invalidateGraph(domain.value); } catch { /* never let a cache drop fail a fix */ }
  }

  // Audit log (machine-private, gitignored)
  try {
    await storage.appendToWriteAudit(domain.value, {
      ts: new Date().toISOString(),
      tool: 'fix_wiki_issue',
      type,
      issue,
      result_summary: result?.fixed ? 'applied' : (result?.reason ? `no-op:${result.reason}` : 'no-op'),
    });
  } catch { /* best-effort */ }

  return {
    ok: true,
    domain: domain.value,
    type,
    fixed: result?.fixed || 0,
    ...(result?.partial ? { partial: true, merged: result.merged, refused: result.refused } : {}),
    // Machine-readable twin of the prose in `report`, so a caller can branch
    // without string-matching. Absent when the fix applied.
    ...(result?.reason ? { reason: result.reason } : {}),
    // The `folder/slug` that is gone, on the two semanticDupe staleness
    // reasons. Without it the model has to parse the page name back out of
    // an English sentence to know which side of the pair went — and on a
    // corpus where `claude-opus-5` and `claude-opus` are different pages,
    // a parsed-out guess is how the wrong page gets merged next.
    ...(result?.missing ? { missing: result.missing } : {}),
    // The change Wiki health's Recent changes lists, when files changed. Undone in the app only.
    ...(result?.undo ? { undo: { ...result.undo, where: 'The Curator app: Wiki health, Recent changes (this computer only)' } } : {}),
    details: result || null,
    report: result?.fixed
      ? `Fixed 1 ${type} issue in '${domain.value}'.${repointReport(result?.links)}`
      : result?.partial
        ? `PARTLY DONE — merged and deleted ${result.merged.join(', ')} into '${issue?.suggestedSlug}'; ${result.refused.map((r) => `${r.slug} (${r.reason})`).join(', ')} stayed, untouched. Tell the user which pages stayed; do not retry.`
        : noOpReport(type, result?.reason, domain.value, result?.missing),
  };
}

/**
 * What a merge did to the links that named the deleted page: every form (a
 * [[link]], a heading or block link, an embed, a markdown link, a canvas card).
 * An anchor the kept page shows no heading or block for is named, so the agent
 * can tell the user rather than report a clean merge.
 */
function repointReport(links) {
  if (!links || !Number.isInteger(links.links) || links.links === 0) return '';
  const n = links.links;
  let out = ` Repointed ${n} ${n === 1 ? 'link' : 'links'} in ${links.files} ${links.files === 1 ? 'file' : 'files'} to the page kept.`;
  const u = links.anchorsUnresolved;
  if (Number.isInteger(u) && u > 0) {
    out += ` ${u} of them ${u === 1 ? 'names a heading or block' : 'name a heading or block'} the kept page does not show, so ${u === 1 ? 'it' : 'they'} may no longer open at that place: tell the user.`;
  }
  return out;
}

/**
 * `fixed: 0` is not one outcome, so it must not render as one sentence.
 *
 * This used to be the single line "No changes applied (the issue may already
 * have been resolved)." — which a model correctly reads as "nothing to do here"
 * and moves on. It was returned verbatim for a `suggestedTarget` naming a page
 * that does not exist, and for an orphan issue passed in the scanner's shape
 * that this tool cannot consume: in both cases the wiki was NOT fixed and the
 * report said it may as well have been. Repeated across a scan of 47 orphans
 * that is a clean-sweep report over an entirely untouched domain.
 *
 * Each branch therefore states what was refused AND the next action, because a
 * refusal without a next step leaves "retry with another guess" as the model's
 * most available move — and on a corpus where `claude-sonnet-4.5` and
 * `claude-sonnet-3.5` are different pages, a retried guess is how a wrong link
 * gets written into every page that referenced it.
 */
function noOpReport(type, reason, domainName, missing) {
  switch (reason) {
    case 'remove-page-missing':
    case 'keep-page-missing':
      return `ALREADY RESOLVED — nothing was written, and nothing needs to be. ${missing || 'One page of this pair'} no longer exists: an earlier merge in this session already consumed it. The semantic-duplicate scan emits EVERY pair above threshold, so a family of near-identical pages produces many overlapping pairs and merging one of them resolves its siblings. Do NOT retry this pair and do not re-run the paid scan to "refresh" it — move on to the next pair, and re-run scan_semantic_duplicates only when you have finished the list.`;
    case 'merge-would-lose-text':
      return `REFUSED — nothing was written and nothing was deleted. The merged page would have been missing text from one of the two pages, so The Curator kept both. Both pages are still there. Tell the user; do not retry.`;
    case 'merge-not-related':
      return `REFUSED — nothing was written and nothing was deleted. These pages are not spellings of one name by the scan's own rule, so this is not a duplicate The Curator will merge unasked. Pass the issue object exactly as scan_wiki_health returned it. If you believe two different names are one page, that is type="semanticDupe", with its preview.`;
    case 'merge-page-missing':
      return `No changes applied — a page in this request no longer exists in '${domainName}', so it may already have been merged. Re-run scan_wiki_health and act on what it lists now.`;
    case 'merge-name-invalid':
      return `REFUSED — nothing was written and nothing was deleted. A page in this group has a name that cannot be merged, because a [[wikilink]] could not carry it. Tell the user; rename it by hand.`;
    case 'merge-same-file':
      return `REFUSED — nothing was written and nothing was deleted. Both names reach the same file, so deleting one would delete the only copy. Tell the user.`;
    case 'wiki-missing':
      return `REFUSED — nothing was written. '${domainName}' has no wiki folder, so neither page of this pair could be read. Check the domain name with list_domains.`;
    case 'semantic-pair-invalid':
      return `REFUSED — nothing was written. keepSlug/removeSlug must each be a bare slug (no folder prefix, no ".md"), keepFolder/removeFolder must each be "entities" or "concepts" (never "summaries"), and the two sides must not name the same page. Pass the pair exactly as scan_semantic_duplicates returned it.`;
    case 'target-not-found':
      return `REFUSED — nothing was written. The suggestedTarget you supplied does not name a page that exists in '${domainName}', so retargeting to it would replace one broken link with another. Do NOT retry with a different guess: confirm the real slug with get_index or search_wiki, and if no page genuinely covers it, leave the link alone and tell the user (or point them at the app's bulk "Fix broken links" flow, which previews the whole plan). The broken link is still there.`;
    case 'no-suggested-target':
      return `REFUSED — nothing was written. This brokenLinks issue carries no suggestedTarget, and the scanner did not produce one because no deterministic match exists. Report it to the user as review-only rather than inventing a target. The broken link is still there.`;
    case 'source-file-not-found':
      return `REFUSED — nothing was written. sourceFile did not resolve to a page inside '${domainName}'. Pass the issue object exactly as scan_wiki_health returned it.`;
    case 'orphan-fields-missing':
      return `REFUSED — nothing was written. type="orphanLink" needs an issue of {orphanSlug, targetSlug, description}, which is NOT the shape scan_wiki_health emits for an orphan ({path, type, slug}). This is the one fixable type you must compose rather than pass through: orphanSlug is the orphan's slug, and targetSlug is an EXISTING entity or concept page that should link to it (never a summary). Choosing that target is your judgement, not the scanner's, so confirm it with the user first. The orphan is still unlinked.`;
    case 'slug-shape-invalid':
      return `REFUSED — nothing was written. orphanSlug and targetSlug must each be a bare slug (letters, digits, hyphens) with no folder prefix and no ".md". The orphan is still unlinked.`;
    case 'orphan-not-found':
      return `REFUSED — nothing was written. orphanSlug does not name a page in '${domainName}'. Use the "slug" field from the scan's orphan entry verbatim.`;
    case 'self-link':
      return `REFUSED — nothing was written. orphanSlug and targetSlug are the same page; a page cannot rescue itself. Pick a different existing page to link FROM.`;
    case 'link-already-present':
      return `No changes applied — the target page already links to that page, so this issue really was already resolved. Re-run scan_wiki_health to confirm it has cleared.`;
    case 'already-tidy':
      return `No changes applied — that summary's link lists are already tidy, so this issue really was already resolved. Re-run scan_wiki_health to confirm it has cleared.`;
    case 'summary-invalid':
      return `REFUSED — nothing was written. summaryLinkSections needs { summary: "summaries/<file>.md" } — a page directly inside summaries/. Pass the row exactly as scan_wiki_health returned it.`;
    case 'summary-not-found':
      return `REFUSED — nothing was written. That summary no longer exists in '${domainName}'. Re-run scan_wiki_health.`;
    case 'link-guard':
      return `REFUSED — nothing was written. The tidy would have changed the set of links on the page, or text outside its two link lists, so the guard stopped it. This should never happen: tell the user, and leave the page as it is.`;
    case 'link-not-present':
      return `No changes applied — the target exists and the source file exists, but that [[link]] is no longer in it, so this issue really was already resolved. Re-run scan_wiki_health to confirm it has cleared.`;
    default:
      // Reached only by handlers that still return a bare boolean (the
      // scanner-only ones). The wording stays cautious rather than cheerful:
      // v3.6.1 finding 5's lesson is that a default arm must not fall into the
      // reassuring branch.
      return `No changes applied, and the reason was not reported. Do not assume the issue is resolved — re-run scan_wiki_health and check whether it is still listed.`;
  }
}

// ── scan_semantic_duplicates ─────────────────────────────────────────────────

/** No key at all, because the only one was the environment's: said as it is here (this server never reads `.env`). */
export function noKeyWords(err, why = mcpWhy()) {
  return why && /^No LLM API key found\./.test(String(err && err.message)) ? `No API key. ${why}` : err.message;
}

export const scanSemanticDuplicatesDefinition = {
  name: 'scan_semantic_duplicates',
  description:
    "Find pages in the user's second brain that describe the same concept under different slugs — like [[email]] vs [[e-mail]], or [[rag]] vs [[retrieval-augmented-generation]]. " +
    "OPT-IN AND COSTED: this calls the LLM and has a small cost ($0.005–$0.03 typical on Gemini Flash Lite). Only run when the user explicitly asks. " +
    "A large domain takes several runs: each checks only the next max_pairs pairs and remembers its answers on this computer, so a repeat run sends only pairs not checked yet and lists earlier finds again for free. Report total_pairs, checked_pairs and left_pairs to the user; left_pairs 0 means no call and no spend. " +
    "Returns candidate duplicate pairs with confidence scores. Merging them goes through fix_wiki_issue with type=semanticDupe (which has its own preview/confirm gate). " +
    "Use the estimate_only: true flag first to show the user the cost before paying it.",
  inputSchema: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: "Target domain slug. If omitted, uses the configured default domain.",
      },
      max_pairs: {
        type: 'integer',
        // 500 is the DEFAULT (config.js semanticDupeMaxPairs), not the ceiling.
        // Describing it as the range trained the model away from legal values
        // the schema and the handler both accept — a description contradicting
        // its own schema is worse on a MODEL-READ surface than one that is
        // merely vague, because the model believes it.
        description: "Cap candidate pairs. Lower = cheaper. Default 500 (from the user's AI Health settings); range 10–2000.",
        minimum: 10,
        maximum: 2000,
      },
      estimate_only: {
        type: 'boolean',
        description: "If true, return only the cost/page estimate without running the scan. Use this to preview cost before committing.",
        default: false,
      },
    },
    required: [],
  },
};

export async function scanSemanticDuplicatesHandler(args, storage) {
  const domain = await resolveDomainArg(args, storage, getDefaultDomain);
  if (domain.error) return { ok: false, error: domain.error };
  const { estimate_only } = args || {};
  const settings = getAiHealthSettings();
  const maxPairs = Math.max(10, Math.min(2000, args?.max_pairs ?? settings.semanticDupeMaxPairs));

  if (estimate_only) {
    try {
      const est = await estimateSemanticDuplicateScan(domain.value, maxPairs);
      // Build this line from fields the PRODUCER actually returns. The previous
      // version read `est.batches`, `est.estimatedInputTokens` and
      // `est.estimatedOutputTokens` — health-ai.js has never emitted any of the
      // three — so `.toLocaleString()` on undefined THREW and `estimate_only`
      // was 100% broken over MCP from v3.9.1 until v3.17.1. What hid it is that
      // `estimatedUsd?.` on the same line WAS optional-chained while its three
      // siblings were not: one guarded field reads as a guarded line.
      // It matters more than a cosmetic string, because the tool description
      // tells the caller to run `estimate_only` FIRST to see the cost before
      // paying it — so the documented cost gate failed, and the natural
      // recovery (call again without the flag) is to spend the money unseen.
      const n = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : 'unknown');
      // A fact and its ABSENCE stay distinguishable: `estimatedUsd: null` means
      // EITHER a free model OR no published price, and `costNote` is the field
      // that says which. Collapsing both to "$?" would report a free scan as an
      // unknown cost — the shape v3.15.0 removed from eight other places.
      const cost = est.costNote
        ? est.costNote
        : (typeof est.estimatedUsd === 'number' ? `~$${est.estimatedUsd.toFixed(4)}` : 'cost unknown');
      const scope = est.truncated
        ? `the next ${n(est.candidatePairs)} of ${n(est.leftPairs)} pairs not checked yet`
        : `${n(est.candidatePairs)} pairs not checked yet`;
      return {
        ok: true,
        domain: domain.value,
        estimate_only: true,
        estimate: est,
        total_pairs: est.totalPairs,
        checked_pairs: est.checkedPairs,
        left_pairs: est.leftPairs,
        recent_new_pages: est.recentNewPages,
        report: `Estimate for '${domain.value}': ${scope} across ${n(est.pageCount)} pages `
          + `(${n(est.checkedPairs)} of ${n(est.totalPairs)} possible pairs already checked). `
          + `Approx ${n(est.estimatedTokens)} tokens on ${est.model || 'the configured model'}. ${cost}`,
      };
    } catch (err) {
      return { ok: false, error: `Estimate failed: ${noKeyWords(err)}` };
    }
  }

  // Real scan — collect events into a single response since MCP doesn't stream.
  const pairs = [];
  let lastEvent = null;
  try {
    await scanSemanticDuplicates(
      domain.value,
      { maxPairs, costCeilingTokens: settings.costCeilingTokens },
      (event) => {
        if (event.type === 'pair') pairs.push(event.pair);
        else lastEvent = event;
      },
    );
  } catch (err) {
    return { ok: false, error: `Scan failed: ${noKeyWords(err)}` };
  }

  const total = lastEvent?.totalPairs ?? 0;
  const checked = lastEvent?.checkedPairs ?? 0;
  const left = lastEvent?.leftPairs ?? 0;
  const failed = lastEvent?.failedPairs ?? 0;
  const coverage = `Checked ${checked} of ${total} possible pairs, ${left} still to check.`
    + (failed > 0 ? ` ${failed} could not be checked this run because the AI call failed.` : '');
  return {
    ok: true,
    domain: domain.value,
    pairs,
    cost: lastEvent?.cost || null,
    total_pairs: total,
    checked_pairs: checked,
    left_pairs: left,
    remembered_pairs: lastEvent?.rememberedPairs ?? 0,
    failed_pairs: failed,
    report: (pairs.length === 0
      ? `No semantic duplicates found in '${domain.value}' so far.`
      : `Found ${pairs.length} candidate duplicate pair${pairs.length === 1 ? '' : 's'} in '${domain.value}'. Use fix_wiki_issue with type=semanticDupe (preview required first) to merge.`)
      + ' ' + coverage,
  };
}

// (resolveDomainArg lives in mcp/util.js — shared with dismissed.js so the
// default-domain fallback rule is implemented once.)
