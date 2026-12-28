import { readFile, writeFile, mkdir, readdir } from 'fs/promises';
import { localDateStamp } from './local-date.js';
import path from 'path';
import { jsonrepair } from 'jsonrepair';
import { generateText, isAbortError, makeAbortError, isAboveTierCall, getProviderInfo, answeringModel, listOfferableModels, priceUsageUsd, priceUsageTotalsUsd } from './llm.js';
import {
  readIndex,
  rawPath,
  wikiPath,
  writePage,
  appendLog,
  syncSummaryEntities,
  tidyWrittenLinks,
  repairSummaryLayout,
  isUnwrittenPage,
  nothingNewWarning,
  withSourceLine,
} from './files.js';
import { labelFor, schemaFor } from './brain-label.js';
// v3.83.0: index.md is DATA — rows are ensured, never LLM-written, through the
// one shared module (ingest, compile and the MCP's compile_to_wiki all use it).
// Importing it here, not compile.js, also removes ingest.js → compile.js from
// the import graph (compile.js imports ingest.js; nothing here needed compile).
import { parseIndex, ensurePagesInIndex, indexEntriesFrom } from './wiki-index.js';
// The words the two prompt caps compare. The same tokeniser Ask ranks with, and
// NOT Team's brain's (sharedbrain-delta.js): that one changed in v4.22.0, and
// with it these caps would choose other slugs and index rows, so a prompt would
// no longer be byte-identical to v4.21.1's.
import { tokenize } from './chat-tokens.js';
import { existsSync } from 'node:fs';
import { writeFileAtomic } from './atomic-write.js';
import { isSpellingVariant } from './duplicate-checks.js';
import { recordRecentNewPages, createdPageKeys } from './recent-new-pages.js';
// Track 7 Part II. raw-store imports extractText from THIS module, but does so
// with a lazy dynamic import inside readRawSourceText, so there is no static
// import cycle here.
import { appendManifestRecord, findCompletedIngest, hashRawSource, readManifest } from './raw-store.js';
import { decodeTextBuffer, notUtf8Notice, strayBytesNotice, whyNotText } from './text-decode.js';
import { readPdf, unreadPagesNotice, rightToLeftNotice } from './pdf-text.js';
import { composeMergedPage } from './page-merge.js';
import { keepSourceText } from './source-text.js';
import { assertIngestCanWrite } from './ingest-preflight.js';
import { existingFactsFor, renderExistingFactsBlock, renderExistingFactsOutlineNote } from './existing-facts.js';
import {
  HARD_DATA_MIN_PER_1000, HARD_DATA_MIN_ITEMS, HARD_DATA_MIN_CODE_SPANS, HARD_DATA_MIN_CODE_PER_1000,
  HARD_DATA_MIN_TABLE_ROWS, HARD_DATA_MIN_TABLE_ROWS_PER_1000, hardDataDensity, sourceHasHardData,
} from '../public/next/shared/hard-data.js';
import { createHash } from 'crypto';
import { statedDateInSource } from './published-date.js';
import { listOtherInstances, describeOthers } from './instance-probe.js';

/**
 * v3.0.1-beta.1 — deterministic summary slug computed from the source filename.
 *
 * Re-ingesting the same source file MUST land on the same summaries/ path so
 * mergeWikiPage union-merges into the existing summary instead of creating a
 * second file. Previously the LLM picked the summary slug freely, so two
 * ingests of `report.pdf` could produce `summaries/report-2024.md` and
 * `summaries/report.md` — two files, fragmented backlinks.
 *
 * Mirrors the slug conventions used elsewhere: lowercase, alphanumeric +
 * hyphens, max 80 chars, no trailing hyphen. Always returns a non-empty slug.
 */
export function computeSummarySlugFromSource(originalName) {
  const base = (originalName || 'untitled').replace(/\.[^.]+$/, '');
  const slug = base
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')   // strip punctuation
    .trim()
    .replace(/\s+/g, '-')        // spaces → hyphens
    .replace(/_/g, '-')          // underscores → hyphens (wiki convention)
    .replace(/-+/g, '-')         // collapse runs
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');    // strip leading + trailing hyphens
  return slug || 'untitled';
}

/** The `source:` value of a page's leading YAML frontmatter, or null. */
function frontmatterSource(content) {
  if (typeof content !== 'string') return null;
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return null;
  const m = fm[1].match(/^source:\s*(.+)$/im);
  if (!m) return null;
  const v = m[1].trim().replace(/^["']|["']$/g, '').trim();
  return v || null;
}

const sameName = (a, b) => typeof a === 'string' && typeof b === 'string'
  && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * One user-visible warning when a WRITTEN summary lacks the shape the domain
 * schema prescribes (v3.84.0): a `# Title`, a recorded `source:`, and a
 * `## Key Takeaways` section with at least one bullet. Models (Flash-Lite in a
 * user's report) sometimes write labels ("Key Takeaways:") instead of headings,
 * or no title — the page then reads as broken and nothing said so.
 * Stubs are skipped (they already carry their own warning). Pure.
 *
 * @returns {string|null}
 */
export function summaryShapeWarning(summaryPath, content, originalName) {
  if (typeof content !== 'string') return null;
  if (/Stub (page|summary) —/.test(content)) return null;
  const fm = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  const body = fm ? content.slice(fm[0].length) : content;
  const missing = [];
  if (!/^#[ \t]+\S/m.test(body)) missing.push('a title (# heading)');
  if (!frontmatterSource(content)) missing.push('a source');
  const kt = body.match(/^#{2,6}[ \t]*key takeaways\b[^\n]*(?:\n|$)([\s\S]*?)(?=^#{1,6}[ \t]|(?![\s\S]))/im);
  if (!kt || !/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\S/m.test(kt[1])) missing.push('a Key Takeaways section');
  if (!missing.length) return null;
  const list = missing.length === 1 ? missing[0]
    : missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1];
  return `The summary "${summaryPath}" is missing ${list} — the AI did not follow the summary layout. ` +
    `Open it in the Wiki tab. Adding "${originalName}" again adds what is missing if the model writes it; ` +
    `nothing already on the page changes.`;
}

/**
 * ── WHAT A PRESS OF "RE-INGEST" CAN REALLY CHANGE, KNOWN BEFORE ANY CALL ───
 *
 * Measured 2026-11-07 on two real sources, a re-reading through the add-only-new composer:
 *   same model again:  Gemini 3.1 +1,089 and +581 characters, 0 of 12 hand-picked facts;
 *                      Haiku 5.5 +2,337 and +1,605, 1 fact; on the other source +1,785, 2.
 *   another model:     3.1 > Haiku 5.5, 8 facts of 12; 3.1 > Sonnet 5.5, 7; Haiku > Sonnet, 5;
 *                      on the other source 3.1 > Haiku 5.5, 5 of 11.
 * So the owner's rule of 2026-11-06 holds where it was measured: the same model reading the
 * same bytes rewords, never converges, and finds little. What it gave up is real, though:
 * a user who built a domain on a cheap model and presses re-ingest on a stronger one wants
 * exactly what the matrix shows it can deliver. Hence, by (these bytes, this model):
 *
 *   'nothing'      this model has read these bytes and no gap is known: NO CALL, NO COST.
 *   'gaps'         same model, but a page is a stub, or the summary has no Key Takeaways,
 *                  or that run warned that it fell short: a call, once, and new pages and
 *                  stubs only. Existing text takes no new wording. When stubs of this
 *                  source are there, `fill` names them and the run writes exactly those
 *                  (v4.22.0: a fresh plan named only some of them, and left the rest).
 *   'other-model'  this model has not read these bytes: a real reading, under add-only-new.
 *                  Each (bytes, model) reads once, so growth is bounded by the models a
 *                  user pays for, and old text is never overwritten.
 *   'unknown'      the current model cannot be told: behaves as gaps, the old behaviour.
 *
 *   'key-facts'    (owner's decision, 2026-11-14) this model read these bytes, but before
 *                  Key Facts existed (the latest completed record has no `keyFacts`
 *                  marker), and the source passes the hard-data gate: ONE fresh reading,
 *                  under add-only-new (not repeatSource), so the figures earlier versions
 *                  dropped can reach the wiki. The cost is shown first, as for any priced
 *                  run. Its record carries the marker, so the next press is 'nothing'.
 *
 * REPEAT_READ_BY_OTHER_MODEL = false restores "the identical source adds nothing" for every
 * model, should the owner prefer it.
 *
 * Reads only. Never throws for a bookkeeping reason: on any doubt it answers 'unknown'.
 *
 * @returns {Promise<{sameContent:boolean, kind:string|null, previous:object|null,
 *   model:string|null, gaps:string[], fill?:{path:string, summary:string}[]}>}
 */
export const REPEAT_READ_BY_OTHER_MODEL = true;

/**
 * The Key Facts version a completed ingest ran with, recorded on its manifest line from
 * 2026-11-14 on. A record without it ran before Key Facts existed.
 */
export const KEY_FACTS_VERSION = 1;

/**
 * The same marker for a PDF: 2 since v4.22.0, when the PDF reader began to keep the
 * figures of a table apart (pdf-text.js). Before that "Team | 12 | 500" reached the model
 * as "Team12500", so a PDF with such a line, read earlier, earns the one fresh reading
 * 'key-facts' gives: the bytes are the same, but what the model is shown is not.
 */
const PDF_KEY_FACTS_VERSION = 2;
const isPdfName = (name) => /\.pdf$/i.test(String(name));
export const keyFactsVersionFor = (name) => (isPdfName(name) ? PDF_KEY_FACTS_VERSION : KEY_FACTS_VERSION);
/**
 * How many calls one source may make for single pages: pages the AI left out of its
 * replies, and pages of a batch whose reply could not be used (a second, shorter try
 * counts too). What is left after them becomes a visible stub. A
 * fixed number, not a share of the plan: a good model leaves out one to three, a model
 * that leaves out more will not do better one page at a time, and a fixed number is a
 * price that can be shown before the start (ingest-queue.js adds it to the upper figure).
 * Without it a plan of 41 pages cost 74 calls (audit F1, 2026-12-22), and 94 when no batch
 * reply could be used (audit F2).
 */
export const LEFT_OUT_MAX_CALLS = 5;
/** A line where the reader put a cell mark beside a figure. */
const FIGURES_WERE_JOINED_RE = /[\d%)] \| |\| [-–−+(€$£]{0,3}\d/;


/**
 * The text the gate reads from bytes in hand (an upload, a staged queue file), whatever
 * the file is called on disk: the ORIGINAL name decides PDF or text. null when unreadable.
 */
export async function sourceTextForGate(filePath, originalName) {
  try {
    // The same reading as extractText, so the gate reads what the model will read.
    return (await textFromBuffer(await readFile(filePath), originalName || filePath)).text.slice(0, 80_000);
  } catch { return null; }
}

/** The source's text as the gate reads it, from the copy kept in raw/. null when unknown. */
async function rawSourceText(domain, filename) {
  try { return (await extractText(path.join(rawPath(domain), filename))).slice(0, 80_000); } catch { return null; }
}

// The warnings that tell the user a reading fell short: a page the model did not write, or
// a page plan it never returned. Their promise is a new reading, so they count as a gap.
const FELL_SHORT_RE = /wrote a stub|Stub page created|stub pages were created|did not make it into the wiki|almost certainly incomplete|no content from the AI/i;

/**
 * The pages one source was to write and that are still stubs: linked from its summary (a
 * run lists every page it wrote there), and naming this source in their own text. The
 * summary itself comes first when it is one. Reads the disk, so a page written since, or
 * deleted, is not in it. `summary` is the one line the plan gave the page.
 * @returns {Promise<{path:string, summary:string}[]>}
 */
export async function unwrittenPages(domain, summaryPath) {
  if (typeof summaryPath !== 'string' || !/^summaries\/[^/\\]+\.md$/.test(summaryPath)) return [];
  const wikiDir = wikiPath(domain);
  let summary;
  try { summary = await readFile(path.join(wikiDir, summaryPath), 'utf8'); } catch { return []; }
  const names = new Set();
  for (const r of await readManifest(domain)) {
    if (r.summaryPath !== summaryPath) continue;
    for (const n of [r.filename, r.renamedFrom]) if (typeof n === 'string' && n) names.add(`"${n}"`);
  }
  const out = [];
  const add = async (page, text) => {
    if (![...names].some((n) => text.includes(n))) return;
    const stub = await isUnwrittenPage(domain, page, text);
    if (stub) out.push({ path: page, summary: stub.planned });
  };
  await add(summaryPath, summary);
  for (const slug of new Set([...summary.matchAll(/\[\[([^\]|#\n/\\]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1].trim()))) {
    for (const folder of ['entities', 'concepts']) {
      try { await add(`${folder}/${slug}.md`, await readFile(path.join(wikiDir, folder, `${slug}.md`), 'utf8')); } catch { /* no such page */ }
    }
  }
  return out;
}

/**
 * May the pages this summary still lacks be written from a source with these bytes? Only
 * when every run that left pages unwritten read exactly these: another document added under
 * the same name shares the summary, and must never fill the first one's pages. A press that
 * wrote the last of them settles what was before it. Records from before `gaps` was kept
 * decide by their bytes alone. When two documents both left pages, nobody can tell whose
 * page is whose, so none is offered.
 */
export function leftByThisSource(records, summaryPath, sha256) {
  const runs = records.filter((r) => r.summaryPath === summaryPath && r.completed !== false && typeof r.sha256 === 'string');
  let left = new Set();
  for (const r of runs) {
    if (r.gaps > 0) left.add(r.sha256);
    else if (r.fill) left = new Set();
  }
  if (!runs.some((r) => r.gaps > 0)) left = new Set(runs.map((r) => r.sha256));
  return left.size === 1 && left.has(sha256);
}

/**
 * The limit of a run that writes the pages left over: 120% of the upper price the person
 * was shown, or of the estimate now if that is lower or none was sent. null when the model
 * is free or has no published price. Dynamic: ingest-queue.js imports this module.
 */
async function spendLimitFor(domain, { model, text, pages, shownUsd, totals }) {
  const { estimateIngestQueueCost, spendLimit } = await import('./ingest-queue.js');
  const now = (await estimateIngestQueueCost(domain, [{ name: 'source.md', size: Buffer.byteLength(text) }], { onlyUnwritten: pages })).estimate.usdHigh;
  const shown = Number.isFinite(shownUsd) && shownUsd > 0 ? shownUsd : Infinity;
  return spendLimit({ model, shownUsd: now > 0 ? Math.min(shown, now) : null, spentUsd: () => (totals.calls ? priceUsageTotalsUsd(totals) : 0) });
}

export async function planRepeatIngest(domain, sha256, model, opts = {}) {
  const wikiDir = wikiPath(domain);
  const none = { sameContent: false, kind: null, previous: null, model: model || null, gaps: [] };
  let records;
  try { records = await readManifest(domain); } catch { return none; }
  const exists = (p) => existsSync(path.join(wikiDir, p));
  if (!findCompletedIngest(records, sha256, exists)) return none;
  const readings = records.filter((r) => r.sha256 === sha256 && r.completed !== false
    && typeof r.summaryPath === 'string' && exists(r.summaryPath));
  const latest = readings[readings.length - 1];
  // The date and model shown to the user come from the latest record that made a reading;
  // a no-call press writes a record too (the gate's answer), which is not a reading.
  const lastRead = readings.filter((r) => !r.noCall).pop() || latest;
  const previous = { filename: lastRead.filename, ingestedAt: lastRead.ingestedAt, model: lastRead.model || null, summaryPath: lastRead.summaryPath, keyFacts: latest.keyFacts };
  const out = { sameContent: true, kind: 'nothing', previous, model: model || null, gaps: [] };
  if (!model) { out.kind = 'unknown'; return out; }
  if (REPEAT_READ_BY_OTHER_MODEL && !readings.some((r) => r.model === model)) { out.kind = 'other-model'; return out; }
  // Read before Key Facts existed, and a data source: one fresh reading (owner, 2026-11-14).
  // A summary that already has a Key Facts section counts as marked: Sync can drop this
  // computer's manifest lines (a pre-existing defect of the pull's `-X theirs`), while
  // the page itself arrives, so a lost marker does not buy a second reading.
  let summaryHasKeyFacts = false;
  try { summaryHasKeyFacts = /^##[ \t]+Key Facts[ \t]*$/m.test(await readFile(path.join(wikiDir, latest.summaryPath), 'utf8')); } catch { summaryHasKeyFacts = false; }
  const marker = Number(latest.keyFacts) || 0;
  const hadKeyFacts = summaryHasKeyFacts || marker >= KEY_FACTS_VERSION;
  const oldPdfReader = isPdfName(latest.filename) && marker < PDF_KEY_FACTS_VERSION;
  if (!hadKeyFacts || oldPdfReader) {
    // The gate reads the BYTES IN HAND when the caller has them (`opts.sourceText`: the
    // upload in the 409 plan, the file in ingestFile), so the plan and the run decide on
    // the same text. raw/ is not synced, so on a second computer it is often empty, and
    // the upload is the only copy. Without bytes (the batch estimate gets names, sizes
    // and hashes), the copy in raw/ is the same bytes when present; when it is missing,
    // the gate cannot be read, and the plan says so (`gateUnknown`): the estimate prices
    // the reading, and the run, which has the bytes, may only make it cheaper.
    let text = null;
    let known = false;
    if (opts && typeof opts.sourceText === 'function') {
      text = await opts.sourceText();
      known = typeof text === 'string';
    } else {
      // Only a raw copy whose bytes ARE the incoming bytes: the name may have been reused
      // for a newer version (an audit measured "$0.000, no AI call", then a $0.0150 bill).
      let same = false;
      try { same = (await hashRawSource(path.join(rawPath(domain), latest.filename))) === sha256; } catch { same = false; }
      text = same ? await rawSourceText(domain, latest.filename) : null;
      known = typeof text === 'string';
    }
    if (known && sourceHasHardData(text) && (!hadKeyFacts || FIGURES_WERE_JOINED_RE.test(text))) {
      out.kind = 'key-facts';
      out.reason = hadKeyFacts
        ? 'This PDF holds tables whose figures ran together when earlier versions read it; reading it again keeps them apart.'
        : 'This source holds figures that earlier versions did not keep; reading it again keeps them.';
      return out;
    }
    if (known) out.gateCheckedFalse = true;   // ingestFile records it: the next estimate is exact
    if (!known) {
      out.kind = 'key-facts';
      out.gateUnknown = true;
      out.reason = 'This source may hold figures that earlier versions did not keep; if it does, reading it again keeps them.';
      return out;
    }
  }

  // Which gaps a reading could still fill. Read off the disk, and off what that run said.
  try {
    const summary = await readFile(path.join(wikiDir, latest.summaryPath), 'utf8');
    if (await isUnwrittenPage(domain, latest.summaryPath, summary)) out.gaps.push('the summary is a stub');
    else if (/Key Takeaways/.test(summaryShapeWarning(latest.summaryPath, summary, latest.filename) || '')) out.gaps.push('the summary has no Key Takeaways');
    let stubs = 0;
    for (const m of summary.matchAll(/\[\[([^\]|#\n/]+)(?:\|[^\]]*)?\]\]/g)) {
      for (const folder of ['entities', 'concepts']) {
        const page = `${folder}/${m[1].trim()}.md`;
        try { if (await isUnwrittenPage(domain, page, await readFile(path.join(wikiDir, page), 'utf8'))) stubs++; } catch { /* no such page */ }
      }
    }
    if (stubs) out.gaps.push(`${stubs} stub page${stubs === 1 ? '' : 's'}`);
  } catch { /* an unreadable summary: nothing to judge */ }
  if (latest.gaps > 0) out.gaps.push('the last reading warned that it fell short');
  // A gap earns this model ONE more reading. A model that leaves the same gap twice would
  // otherwise bill every press for ever, the very thing this plan exists to stop.
  const byThisModel = readings.filter((r) => r.model === model && !r.noCall).length;
  if (out.gaps.length && byThisModel < 2) {
    out.kind = 'gaps';
    const stubs = leftByThisSource(records, latest.summaryPath, sha256) ? await unwrittenPages(domain, latest.summaryPath) : [];
    if (stubs.length) out.fill = stubs;
  }
  return out;
}

/**
 * The summary path for a source, refusing to merge two DIFFERENT sources into
 * one summary (v3.84.0).
 *
 * computeSummarySlugFromSource is lossy, so `a-very-long-title…-part-1.pdf` and
 * `…-part-2.pdf` (differing after char 80), `report.pdf` and `report.txt`, or
 * any two all-non-Latin names (both `untitled`) used to share one summary and
 * union-merge silently. Re-ingesting the SAME file must still land on the same
 * summary (that idempotency is the slug's whole purpose), so a different slug
 * is chosen only on POSITIVE evidence that the existing summary is another
 * source's:
 *   • the raw manifest records this summary path for another filename and
 *     never for this one; or, with no manifest record either way,
 *   • its frontmatter `source:` is a filename (has an extension) that maps to
 *     the same slug and is not this filename.
 * A `source:` that is a title rather than a filename (the model writes what it
 * likes there), or no source at all, is NOT evidence — those summaries keep
 * today's merge, because a false "different source" would split every
 * re-ingest of a pre-manifest summary into a duplicate.
 *
 * The disambiguated slug is `<slug>-<first 6 hex of sha256(filename)>`, stable
 * per filename, so a re-ingest of the second file finds its own summary again.
 * Never throws: any read failure falls back to the plain slug (today's
 * behaviour).
 *
 * @returns {Promise<{summarySlug: string, summaryPath: string, warning: string|null}>}
 */
export async function resolveSummaryPath(domain, originalName) {
  const base = computeSummarySlugFromSource(originalName);
  const plain = { summarySlug: base, summaryPath: `summaries/${base}.md`, warning: null };
  try {
    let existing;
    try {
      existing = await readFile(path.join(wikiPath(domain), 'summaries', `${base}.md`), 'utf8');
    } catch { return plain; }                       // no summary there → no collision

    let otherName = null;
    let sameByManifest = false;
    const records = await readManifest(domain);
    for (const rec of records) {
      if (!rec || rec.summaryPath !== plain.summaryPath || typeof rec.filename !== 'string') continue;
      if (sameName(rec.filename, originalName)) sameByManifest = true;
      else if (!otherName) otherName = rec.filename;
    }
    if (sameByManifest) return plain;
    if (!otherName) {
      const recorded = frontmatterSource(existing);
      if (recorded && /\.[A-Za-z0-9]{1,8}$/.test(recorded) && !sameName(recorded, originalName)
          && computeSummarySlugFromSource(recorded) === base) {
        otherName = recorded;
      }
    }
    if (!otherName) return plain;

    const hash = createHash('sha256').update(String(originalName), 'utf8').digest('hex').slice(0, 6);
    const slug = `${base}-${hash}`;
    return {
      summarySlug: slug,
      summaryPath: `summaries/${slug}.md`,
      warning:
        `Two different sources map to the same summary name "summaries/${base}.md" ("${otherName}" and ` +
        `"${originalName}") — keeping both: this source's summary was written to "summaries/${slug}.md" ` +
        `instead of being merged into the other one.`,
    };
  } catch {
    return plain;
  }
}

// ── Slug-inventory safety valve (v3.0.16) ───────────────────────────────────
//
// Every ingest prompt embeds the domain's existing entity/concept filenames so
// the model reuses `lumina-ai.md` instead of inventing `lumina.md`, and so it
// can ground [[wikilinks]] in slugs that actually exist. On a mature domain that
// inventory is large: on the real `articles` domain, 600 entity files render to
// ~16,100 chars and 2,651 concept files to ~112,200.
//
// ⚠ THIS IS A SAFETY VALVE, NOT A COST OPTIMISATION. READ BEFORE TUNING. ⚠
//
// It shipped as a cost measure with a 24,000-char budget and a controlled A/B on
// the real articles domain measured a REGRESSION, so the intent was changed:
//
//   Anthropic (claude-haiku-4-5), broken-wikilink rate, n=2 per arm:
//     full inventory ................ 4.3%   (2.4%, 6.1%)
//     capped at 24,000 chars ........ 9.2%   (5.4%, 13.0%)   ← 2.2x WORSE
//     uncapped, index removed ....... 4.0%   (back to baseline)
//
// Haiku leans on the full slug list to ground its links. Starving it to 562 of
// 2,651 concepts did not make it link more carefully — it made it invent slugs.
// Gemini's link quality was unharmed in every arm, so this is provider-specific,
// and the provider it harms is one we ship as a default.
//
// The cost win this release actually ships comes from dropping index.md from the
// prompt (~-39%) plus Anthropic prompt caching — the inventory was never where
// most of the money was. So: DO NOT lower this constant to save tokens. If you
// are here to reduce prompt size, remove something the model does not use;
// the slug list is load-bearing for link grounding on at least one provider.
//
// What the valve still protects against: a pathological domain (tens of
// thousands of pages in one folder) whose inventory alone would overflow the
// provider context window and hard-fail every ingest. Truncating with a visible
// warning strictly beats a failed ingest. Ranking is by token overlap with the
// source so the zero-overlap tail — pages the model was never going to name,
// because none of their words appear in the document — is what gets dropped.
//
// Residual risk when it DOES fire is the same one the A/B measured, which is
// exactly why the budget is set where nothing real reaches it. The post-answer
// safety net still applies either way: writePage's Pass A/B/C dedup, cross-folder
// dedup, and redirectSemanticDuplicates on spelling variants — which deliberately
// keeps scanning the FULL on-disk list, never the capped one.

/**
 * Character budget for ONE rendered slug list (entities, concepts).
 *
 * ⚠ The arithmetic below was FIRST derived assuming index.md had been removed
 * from the outline / single-pass prompts. That removal was deferred (see the
 * note on buildOutlinePrompt), so the index — an unbounded term with no valve of
 * its own — is back in the prompt and the margin is tighter than originally
 * written. Corrected here rather than left stale.
 *
 * Tightest window we ship against is claude-haiku-4-5 at 200,000 tokens. The
 * largest output reservation on that path is the 64,000-token clamp used by
 * single-pass, which pairs with a sub-15,000-char source (~5,000 tok) and
 * ~1,000 tok of instructions.
 *
 * CHARS/TOKEN ASSUMED: 2.5 for slug lists, 3 for the index. Slug lists are the
 * pessimistic case — a hyphenated slug fragments into several tokens, so they
 * run well below the ~4 chars/token of English prose. An earlier version of this
 * comment assumed 3 for slugs and reported the symmetric case as "11% under the
 * window"; at the defensible 2.5 it is clearly OVER. Recomputed honestly:
 *
 *   REALISTIC pathological case — one dominant list at the cap (today's real
 *   ratio is 4.4:1 concepts:entities), index at today's ~121,000 chars:
 *     64,000 (inventory) + 40,300 (index) + 5,000 + 1,000 + 64,000 = 174,300  ✓
 *
 *   SYMMETRIC worst case — BOTH lists at the cap (~3,780 entities AND ~3,780
 *   concepts, a shape no real domain has):
 *     128,000 + 40,300 + 5,000 + 1,000 + 64,000 = 238,300  ✗ over the window
 *
 * So this valve BOUNDS THE LARGEST CONTROLLABLE TERM; it does not on its own
 * guarantee the request fits. Until v3.83.0 it could not: index.md grows with
 * the domain too and had no cap. v3.83.0 bounded it — the index is the term
 * that was "next to bound", not this one — with INDEX_PROMPT_BUDGET_CHARS
 * (150,000 chars ≈ 50,000 tok at 3 c/t; see indexForPrompt below). With both
 * valves the REALISTIC case is now bounded whatever the index grows to:
 *
 *     64,000 (one list at the cap) + 50,000 (index at its cap) + 5,000
 *       + 1,000 + 64,000 = 184,000  ✓ < 200,000
 *
 * (The SYMMETRIC worst case stays over — 128,000 + 50,000 + … = 248,000 — and
 * stays a shape no real domain has.) Lowering THIS budget still re-enters the
 * measured-regression zone described above; the index cap is where prompt
 * size is bounded now.
 *
 * It does NOT fire on anything real today: the largest list we have anywhere is
 * the articles domain's 2,651 concepts at ~112,200 chars — 70% of the budget,
 * with entities at 10%. It starts truncating at roughly 3,780 pages in a single
 * folder (today's ~42.3 chars/entry average), i.e. ~1.4x the largest real list.
 */
export const SLUG_INVENTORY_BUDGET_CHARS = 160_000;

/**
 * Rendered cost, in characters, of one filename in a prompt's slug inventory.
 *
 * Measured against the outline / single-pass rendering, `"  entities/x.md\n"`:
 * 2 (indent) + 9 (`entities/` or `concepts/`, both 9 chars) + name + 1 (\n).
 * The batch prompt renders the same inventory more densely (comma-separated,
 * `.md` stripped), so budgeting with the LINE cost is conservative there —
 * deliberately, because it means BOTH prompts are built from the SAME kept set:
 * a slug the outline saw stays visible to the batch that writes the page, and
 * the batch prompt's cacheable prefix stays byte-stable across batches.
 */
function slugLineCost(filename) { return filename.length + 12; }

/**
 * Cap one slug list to a character budget, keeping the entries most relevant to
 * the source document.
 *
 * SAFETY VALVE — see the block comment on SLUG_INVENTORY_BUDGET_CHARS before
 * changing anything here or calling this with a smaller budget. At the default
 * budget this is a NO-OP on every real domain we have; it exists so a
 * pathological wiki degrades with a warning instead of hard-failing on a context
 * overflow. Capping measurably HURT Anthropic link quality (2.2x the
 * broken-wikilink rate at a 24,000-char budget), so firing it is a last resort,
 * not an optimisation.
 *
 * DETERMINISTIC by construction (no clock, no randomness, total ordering with
 * the original index as the final tie-break), so it is unit-testable and two
 * ingests of the same source produce the same prompt.
 *
 * When everything fits — which is the expected case — the input array is
 * returned UNCHANGED and in its original order, so the rendered prompt is
 * byte-identical to what it would be with no cap at all.
 *
 * @param {string[]} files        filenames, e.g. ['tali-rezun.md', ...]
 * @param {Set<string>} sourceTokens  tokenize()d source document, built once
 * @returns {{files: string[], kept: number, omitted: number, total: number}}
 */
export function capSlugInventory(files, sourceTokens, budgetChars = SLUG_INVENTORY_BUDGET_CHARS) {
  const list = Array.isArray(files) ? files.filter(f => typeof f === 'string' && f) : [];
  let total = 0;
  for (const f of list) total += slugLineCost(f);
  if (total <= budgetChars) return { files: list, kept: list.length, omitted: 0, total };

  const tokens = sourceTokens instanceof Set ? sourceTokens : new Set();
  const scored = list.map((f, i) => {
    // Slugs are hyphen-joined, and tokenize() splits on whitespace only — so
    // "tali-rezun.md" must become "tali rezun" first, or it scores as one
    // unmatched token.
    const slugTokens = tokenize(f.replace(/\.md$/i, '').replace(/[-_]+/g, ' '));
    let matched = 0;
    for (const t of slugTokens) if (tokens.has(t)) matched++;
    return {
      f, i, matched,
      // Coverage, not raw overlap: a 2-word slug fully present in the source is
      // a stronger signal than one word of a 5-word slug matching by accident.
      coverage: slugTokens.length ? matched / slugTokens.length : 0,
    };
  });
  scored.sort((a, b) =>
    (b.coverage - a.coverage) ||
    (b.matched - a.matched) ||
    (slugLineCost(a.f) - slugLineCost(b.f)) ||
    (a.i - b.i));

  const keptIdx = [];
  let used = 0;
  for (const s of scored) {
    const cost = slugLineCost(s.f);
    // `continue`, not `break`: once a long entry no longer fits, shorter
    // lower-ranked ones still can. Still fully deterministic.
    if (used + cost > budgetChars) continue;
    used += cost;
    keptIdx.push(s.i);
  }
  keptIdx.sort((a, b) => a - b);   // restore on-disk order for a stable render
  const kept = keptIdx.map(i => list[i]);
  return { files: kept, kept: kept.length, omitted: list.length - kept.length, total };
}

/**
 * Apply the slug-inventory safety valve to BOTH lists for prompt embedding.
 *
 * Expected outcome on every real domain today: no truncation, no warnings, and
 * the same arrays back. It only does anything on a domain large enough that the
 * inventory alone would threaten the provider context window — see the block
 * comment on SLUG_INVENTORY_BUDGET_CHARS for why the budget sits where it does
 * and why lowering it is a measured regression, not a saving.
 *
 * If it ever does fire, that must not be silent: every omission is reported
 * through the same `warnings[]` array the ingest result already carries and the
 * UI already renders, because a dropped slug is a slug the model may then
 * re-invent as a duplicate page.
 *
 * The returned object is for PROMPTS ONLY. The full, uncapped list must keep
 * flowing to redirectSemanticDuplicates — capping the dedup guard's input would
 * weaken the very safety net that covers a truncation.
 */
export function capExistingFilesForPrompt(existingFiles, sourceText, budgetChars = SLUG_INVENTORY_BUDGET_CHARS) {
  const sourceTokens = new Set(tokenize(typeof sourceText === 'string' ? sourceText : ''));
  const warnings = [];
  const files = { entities: [], concepts: [] };
  for (const kind of ['entities', 'concepts']) {
    const r = capSlugInventory(existingFiles?.[kind], sourceTokens, budgetChars);
    files[kind] = r.files;
    if (r.omitted > 0) {
      const noun = kind === 'entities' ? 'entity' : 'concept';
      warnings.push(
        `This domain has grown large enough that the AI request had to be trimmed: ${r.omitted} of ` +
        `${r.kept + r.omitted} ${noun} pages were left out, keeping the ${r.kept} most relevant to this ` +
        `source. Without trimming, the request would exceed what the AI can read at once. Watch for ` +
        `near-duplicate pages after adding this source and merge them from the Health tab.`
      );
    }
  }
  return { files, warnings };
}

// ── index.md in the outline / single-pass prompts (v3.83.0) ─────────────────
//
// Health's index rebuild and the drift prevention below (every touched page is
// ensured into index.md) make index.md COMPLETE — on articles that is ~3,500
// rows, ~614 KB, ≈ 205k tokens at the 3 chars/token budgeted above. Pasted
// verbatim it would overflow Haiku 4.5's 200k window on every articles ingest.
// So the index embedded in a prompt is capped. The full slug inventory stays
// uncapped and is what grounds links (see SLUG_INVENTORY_BUDGET_CHARS); what
// the cap drops is the DESCRIPTIONS of the pages least related to the source.
//
// 150,000 sits just above today's largest index (projects, 146,744 chars), so
// NO domain's prompt changes until its index grows past it or is rebuilt: at
// or under the budget the index string is returned UNCHANGED (same string) and
// every prompt is byte-identical to v3.82.1. No user-visible warning when it
// fires — nothing the MODEL produced is dropped (the warn-on-drop rule is about
// model output) and it would fire on every large-domain ingest — one stderr
// line per ingest instead (ingestFile).

/** Character budget for the index.md text embedded in the outline / single-pass prompts. */
export const INDEX_PROMPT_BUDGET_CHARS = 150_000;

/**
 * The index as the prompt sees it. PURE, deterministic (no clock, no
 * randomness; original line order is the final tie-break).
 *
 * index.length <= budget → `text` is `index` itself — byte-identical prompts.
 * Over budget → every non-row line (title, Last updated, prose, section
 * headings, table header/separator lines) is kept; page rows are ranked by
 * token overlap of (slug words + description) with tokenize(sourceText) —
 * coverage first, then raw match count, then ORIGINAL LINE ORDER — and the top
 * rows that fit are kept, rendered in their ORIGINAL order (a subsequence of
 * the index), then one trailing notice line. The whole result, notice
 * included, is ≤ budgetChars.
 *
 * @returns {{ text: string, kept: number, total: number, truncated: boolean }}
 */
export function indexForPrompt(index, sourceText, budgetChars = INDEX_PROMPT_BUDGET_CHARS) {
  if (typeof index !== 'string') return { text: '', kept: 0, total: 0, truncated: false };
  const parsed = parseIndex(index);
  const total = parsed.rows.length;
  if (index.length <= budgetChars) return { text: index, kept: total, total, truncated: false };
  const lines = index.split('\n');
  const rowLines = new Set(parsed.rows.map((r) => r.line));
  const sourceTokens = new Set(tokenize(typeof sourceText === 'string' ? sourceText : ''));

  const noticeFor = (kept) =>
    `(Index shortened for this prompt: ${kept} of ${total} pages, those most related to ` +
    `this source. Every existing entity and concept filename is listed above.)`;
  // Reserve room for the notice at its LONGEST (kept === total digits).
  const noticeCost = noticeFor(total).length + 1; // + the '\n' before it

  const keep = new Uint8Array(lines.length);
  let used = noticeCost;
  // 1. Non-row lines first, in order, while they fit (a pathological prose-only
  //    index still respects the budget).
  for (let i = 0; i < lines.length; i++) {
    if (rowLines.has(i)) continue;
    const cost = lines[i].length + 1;
    if (used + cost > budgetChars) continue;
    used += cost;
    keep[i] = 1;
  }
  // 2. Rows by relevance.
  const scored = parsed.rows.map((r) => {
    const slugWords = r.target.split('/').pop();
    const words = [...new Set(tokenize(`${slugWords} ${r.description || ''}`.replace(/[-_]+/g, ' ')))];
    let matched = 0;
    for (const t of words) if (sourceTokens.has(t)) matched++;
    return { line: r.line, matched, coverage: words.length ? matched / words.length : 0 };
  });
  scored.sort((a, b) => (b.coverage - a.coverage) || (b.matched - a.matched) || (a.line - b.line));
  let kept = 0;
  for (const s of scored) {
    const cost = lines[s.line].length + 1;
    // `continue`, not `break`: a shorter lower-ranked row may still fit.
    if (used + cost > budgetChars) continue;
    used += cost;
    keep[s.line] = 1;
    kept++;
  }
  const out = [];
  for (let i = 0; i < lines.length; i++) if (keep[i]) out.push(lines[i]);
  // Drop trailing blank lines so the notice sits right under the last row.
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  out.push(noticeFor(kept));
  return { text: out.join('\n'), kept, total, truncated: true };
}

/**
 * Exported (Track 7 Part II) so raw-source retrieval reads an original
 * document through the SAME extractor the wiki was built from — one
 * implementation, so what a reader sees can never disagree with what the
 * LLM saw at ingest time. Callers outside ingest must cap and binary-check
 * the result themselves (see readRawSourceText in raw-store.js): this
 * function decodes any non-PDF as text (decodeTextBuffer), and binary input
 * gets the old lossy utf8 read, which substitutes U+FFFD rather than failing.
 */
export async function extractText(filePath) {
  return (await extractTextWithEncoding(filePath)).text;
}

/**
 * extractText, plus how a text source was decoded (see src/brain/text-decode.js):
 * `{ text, encoding, converted, label, notUtf8?, strayBytes? }`. Every text file
 * reads exactly as the old `readFile(p, 'utf8')` did, except UTF-16 with a BOM;
 * a file that is not UTF-8 is flagged, never converted by guess. A PDF is never
 * flagged; it carries `pdf` instead, the reader's answer with the pages it could
 * not read (pdf-text.js).
 */
export async function extractTextWithEncoding(filePath) {
  return textFromBuffer(await readFile(filePath), filePath);
}

/** The same, from bytes in hand. `name` decides PDF or text (`.PDF` too). */
async function textFromBuffer(buffer, name) {
  if (!isPdfName(name)) return decodeTextBuffer(buffer);
  const pdf = await readPdf(buffer);
  return { text: pdf.text, encoding: 'pdf', converted: false, label: 'PDF', pdf };
}

/**
 * Attempt to parse JSON from the LLM response.
 * Handles multiple failure modes in order:
 *   1. Valid JSON as-is                       → fast path
 *   2. Markdown-fenced JSON (```json … ```)   → strip fences and retry
 *   3. Bare { … } block somewhere in output  → extract and retry
 *   4. Malformed JSON (unescaped quotes etc.) → jsonrepair and retry
 */
/**
 * ── ADVICE THAT MATCHES THE SOURCE THE USER ACTUALLY UPLOADED ────────────────
 *
 * Both refusals in `ingestFile` used to give PDF/OCR advice UNCONDITIONALLY,
 * so a user whose empty `.md` was refused was told "this usually means the PDF
 * is image-only". The Curator ingests the types in
 * src/public/next/shared/source-types.js, and only .pdf goes through the PDF reader (pdf-text.js) —
 * for the other two `extractText` decodes the bytes as text (text-decode.js), so there is no
 * OCR path and none of that advice can ever apply.
 *
 * This keeps the v3.0.1-beta.4 property the whole error surface rests on: a
 * message must make clear whether the problem is in The Curator, in the user's
 * input, or upstream — AND what to do next. Instructions for a file format the
 * user did not upload fail the second half, and worse, they undermine the
 * first: being told to OCR a Markdown file reads as the app being confused
 * about its own input rather than as a fact about the file.
 *
 * Classified from the ORIGINAL filename, which is what the user recognises,
 * not from the on-disk staged path. Unknown extensions take the text branch:
 * the fileFilter admits only these three, so 'other' is unreachable through
 * the UI, and if it ever became reachable the text advice is the one that does
 * not assert a format.
 */
function sourceKind(originalName) {
  const name = typeof originalName === 'string' ? originalName.toLowerCase() : '';
  if (name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'md';
  if (name.endsWith('.txt')) return 'txt';
  if (name.endsWith('.csv')) return 'csv';
  return 'other';
}

/** Advice for "extractText threw" — a read/parse failure. */
function extractionFailureAdvice(kind) {
  if (kind === 'pdf') {
    return 'This is usually caused by an encrypted PDF, a scanned / image-only PDF ' +
      'that needs OCR first, or a malformed file. Try: opening the PDF and ' +
      're-saving without encryption; running text recognition (OCR) on it; ' +
      'or converting to .md / .txt first.';
  }
  return 'This is usually caused by a file that is not valid UTF-8 text — for example ' +
    'a binary file given a text extension — or by a file The Curator could not read ' +
    'from disk. Try: opening it in a text editor, confirming it shows readable text, ' +
    'and re-saving it as UTF-8.';
}

/** Advice for "the file read fine but there is almost nothing in it". */
function emptySourceAdvice(kind) {
  if (kind === 'pdf') {
    return 'This usually means the PDF is image-only (scanned, no embedded text layer) ' +
      'and needs OCR (text recognition) before it is added. Try: a scanner app or PDF program that has OCR, ' +
      'or paste the article text into a .md file and add that instead.';
  }
  const label = kind === 'md' ? 'Markdown' : 'text';
  return `This usually means the ${label} file is empty or nearly empty. Try: opening it ` +
    'and confirming the text you expect is actually saved there, then re-uploading. ' +
    'If you meant to add a PDF, upload the .pdf itself so The Curator can extract its text.';
}

export function parseJSON(raw) {
  // 1. Fast path — valid as-is
  try { return JSON.parse(raw); } catch { /* fall through */ }

  // 2. Strip markdown fences (```json ... ```)
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    try { return JSON.parse(fenceMatch[1].trim()); } catch { /* fall through */ }
  }

  // 3. Find the outermost { ... } block
  const braceMatch = raw.match(/\{[\s\S]*\}/);
  const candidate = braceMatch ? braceMatch[0] : raw;
  if (braceMatch) {
    try { return JSON.parse(candidate); } catch { /* fall through */ }
  }

  // 4. jsonrepair — handles unescaped quotes, trailing commas, and other
  //    common LLM JSON mistakes (e.g. they "read" the entire source)
  try {
    return JSON.parse(jsonrepair(candidate));
  } catch (repairErr) {
    console.error('[ingest] jsonrepair also failed:', repairErr.message.slice(0, 200));
    console.error('[ingest] Response first 300 chars:', raw.slice(0, 300));
    console.error('[ingest] Response last  300 chars:', raw.slice(-300));
    throw new Error(
      `Could not parse JSON response. Response length: ${raw.length} chars. ` +
      `Last 200 chars: ${raw.slice(-200)}`
    );
  }
}

// ── Phase 1: outline ──────────────────────────────────────────────────────────

/**
 * Phase 1 outline prompt.
 *
 * NOTE ON index.md (v3.0.16): dropping the full index from this prompt was
 * implemented, measured, and then DEFERRED. It saved ~16% of the canonical
 * request on its own, but it is the only part of the prompt-slimming work that
 * changes WHAT THE MODEL SEES rather than merely the order it sees it in, and a
 * paired live A/B (n=3 per arm on Gemini) could not resolve its effect on
 * broken-wikilink rate or page count in either direction — the arms overlapped.
 * The caching + reorder work is worth roughly twice as much (~30%) and changes
 * only ordering, so that shipped and this did not. If you pick this back up,
 * the blocker is measurement power, not implementation: you need enough paired
 * runs to separate an effect from the run-to-run variance.
 */
// ── The announced-product rule (v3.81.0) ─────────────────────────────────────
//
// Appended to REQUIRED COVERAGE item 2 in BOTH prompts that decide which pages
// exist — the outline (multi-phase) and the single-pass prompt — through this
// one constant so the two cannot drift. Measured on a short article announcing
// a tool ("Trust Grader"): without it, Haiku 4.5 on a seeded domain omitted the
// tool's entity page 1 in 12 runs and Gemini 2.5 Flash-Lite filed the tool as a
// CONCEPT 7 in 8; with it, 6/6 and 6/6 as an entity. The originator rule above
// names people and companies only, and item 3 lists tools as ordinary
// "substantive" entities — so a product that IS the article's subject was
// competing with its own feature concepts and losing.
//
// NOT in the Phase 2 batch prompt (buildBatchPromptParts), on purpose: which
// pages exist is decided ONCE, by the outline; a batch writes EXACTLY the pages
// it was handed ("no others"). A coverage rule there would ask EVERY batch to
// add the product page — N unplanned copies of one page, each let through by
// reconcileGeneratedPages with an "unplanned" warning — and would bypass
// validateOutline. The batch prefix is therefore unchanged by this rule, and
// stays byte-identical across batches (the caching invariant).
const ANNOUNCED_PRODUCT_RULE =
`   If the source introduces, announces, launches or reviews a named product,
   tool, app, service or project, that product is ALSO a primary subject: give
   it its own entities/ page (e.g. entities/<product-name>.md — never concepts/),
   even when concept pages cover its features or method. NEVER omit it.`;

/**
 * KEY FACTS — the rule that keeps a source's hard data (owner request, 2026-11-14).
 *
 * WHY. Not every source is an article. A 7 KB pricing document became 3 summary
 * bullets: most of its prices, its tables and its deadlines were gone, so chat could
 * not calculate from them. Every page prompt asked for "3 to 8 concise bullet points"
 * and nothing asked for numbers.
 * The same holds for a technical document, whose hard data is names, endpoints, ports,
 * config keys and the reasons behind decisions.
 *
 * WHAT. One block of text, identical on every path that writes a page (single pass,
 * every Phase 2 batch, the page-by-page fallback): the summary gets a `## Key Facts`
 * section, entity and concept pages keep the figures that belong to them, each fact
 * carries its period or version, identifiers go in backticks, and a source whose
 * numbers are incidental (an essay, an opinion piece) gets no section at all.
 * `## Key Facts` is the name entity pages already use in the tech and business
 * templates, and an accumulating section everywhere in files.js.
 *
 * THE CAP: 40 bullets, a table at most 15 rows. Measured: at that size the section is
 * at most about 2,500 output tokens, so a Phase 2 batch of four pages stays well under
 * MULTI_PHASE_BATCH_TOKENS (16,384) and a single page under 8,192. The strict and
 * concise retries keep the section at 15 bullets, a table at 8 rows.
 *
 * ADDITIVE BY CONSTRUCTION. Sent only when `sourceHasHardData` (below); otherwise the
 * prompt is the shipped one byte for byte. When sent, each prompt is the shipped prompt
 * plus this block in one place; `scripts/test-ingest-key-facts.js` removes the block and checks the rest is
 * byte-identical to the pinned digests. It goes in the batch PREFIX (stable, so every
 * batch of one ingest still shares a byte-identical, cacheable prefix).
 */
export const KEY_FACTS_RULE =
`HARD DATA — apply only when the source's value lies in specific data (a plan, budget, price list, specification, contract, report, results, or a technical or architecture document). An essay, article or opinion piece whose numbers are incidental gets none of this.
- The summary page gets a "## Key Facts" section, directly after "## Key Takeaways". It lists the specific facts the source states: amounts, prices, percentages, counts, dates and deadlines, thresholds, limits, rates, durations, measurements, versions, named options or tiers and the rules or decisions attached to them; for a technical document also each component or service and what it owns, ports, API endpoints (method and path), data models and field names, configuration keys and their defaults, dependencies, data flows (A calls B over X), invariants ("never", "must") and decisions with their reasons.
- State each figure EXACTLY as the source does, with its unit or currency, what it is, its condition, and its period or as-of date or version when the source gives one (e.g. "Q3 2025 revenue: €3.8M", "as of v2.1, \`search-api\` listens on port 9310"). Never a bare number.
- Write identifiers (endpoint paths, configuration keys, file names, field names, version strings) in \`backticks\`, exactly as the source writes them. Never put a [[link]] inside backticks.
- A source table that carries data may stay a markdown table of at most 15 rows; for a longer table keep the rows the source stresses (totals, decisions, limits) and add "(N more rows in the source)".
- The bullet limit above does not apply to Key Facts; it has its own limit of 40 bullets, table rows included, and no nested bullets (one fact per line). If there are more, keep decisions, totals and limits first.
- Entity and concept pages keep the specific figures that belong to them, with the same period or version and source context (e.g. "Minimum order for the 2028 price list: 50 units"), not only a general definition.
- Never write an empty Key Facts section and never invent a figure.`;

/** The strict single-pass retry: shorter prose, but the hard data stays, at a smaller cap. */
export const KEY_FACTS_RULE_STRICT =
`HARD DATA — if the source's value lies in specific data (a plan, budget, price list, specification, contract, report, results, or a technical document), the summary page still gets a "## Key Facts" section after "## Key Takeaways": at most 15 bullets (a table at most 8 rows), each figure or identifier exactly as the source writes it, with its unit, meaning and period or version; identifiers in \`backticks\`. Otherwise no Key Facts section.`;

/** Appended to the page-by-page concise retry (the SUFFIX, never the prefix). */
export const KEY_FACTS_CONCISE =
`
5. If the page has a "## Key Facts" section, keep it, at most 15 bullets (a table at most 8 rows), every figure exactly as the source writes it.`;

/**
 * WHEN THE RULE IS SENT: only for a source that measurably carries hard data.
 *
 * Sent to every source, the block gave ordinary articles a Key Facts section too
 * (measured 2026-11-14: 3 of 3 runs on a 17 KB prose fixture with every model, the
 * summary +0.8 to +3.8 KB, and on a 3 KB article Gemini 3.5 Flash Lite wrote 11 pages
 * instead of 6), although the block told it not to. The owner's rule is that this is
 * strictly additive, so the decision is made here, deterministically, and a source
 * below the line gets the shipped prompt byte for byte.
 *
 * The measure, re-tuned after an audit on 122 real sources (labelled by hand: 66 data
 * or technical, 78 prose, with the synthetic and fixture sources). The first version,
 * numbers only at 8 per 1,000 characters, caught 25 of 66 data sources: technical
 * documents carry identifiers and tables more than numbers. A source passes with at
 * least 6 data items and ANY of:
 *   - 7 or more data items per 1,000 characters (a number that is not a bare year, a
 *     year range or a single digit; an inline code span; a table data row);
 *   - 20 or more inline code spans, at least 1 per 1,000 characters;
 *   - 8 or more table rows, at least 0.5 per 1,000 characters.
 * Measured: 57 of 66 data sources pass (the misses are syllabi and progress reports
 * written as prose), 10 of 78 prose sources pass (mostly social-media campaign plans
 * laid out in tables), and none of the live suite's prose fixtures. Missing a strategy
 * document's numbers is the larger harm, so the line errs towards passing.
 * Known: a technical document written as plain prose stays below it and is ingested
 * exactly as before; a prose article dense with statistics passes it.
 */
// The gate itself lives in the SERVED tree, so the browser runs the same function on a
// .md/.txt file it has in hand (src/public/next/shared/hard-data.js; the same pattern as
// shared/ai-jobs.js). Re-exported here for every server-side caller.
export {
  HARD_DATA_MIN_PER_1000, HARD_DATA_MIN_ITEMS, HARD_DATA_MIN_CODE_SPANS, HARD_DATA_MIN_CODE_PER_1000,
  HARD_DATA_MIN_TABLE_ROWS, HARD_DATA_MIN_TABLE_ROWS_PER_1000, hardDataDensity, sourceHasHardData,
};

/**
 * A table-heavy source cannot be kept whole: Key Facts holds at most 40 bullets and a
 * table at most 15 rows, so past 40 table data rows the wiki keeps a selection BY
 * CONSTRUCTION. Measured by an audit: a 22 KB spec with 296 table rows kept 28% of its
 * figures and no table on Gemini 3.5 Flash Lite, with nothing said. The user is told
 * once, and where the full tables are (the original file is kept in raw/).
 */
export const KEY_FACTS_TABLE_WARN_ROWS = 40;
export function tableDataWarning(text) {
  if (!keyFactsGate(text)) return null;
  const rows = (String(text || '').match(/^\|.*\|[ \t]*$/gm) || []).filter((r) => !/^\|[\s|:-]+\|[ \t]*$/.test(r)).length;
  if (rows <= KEY_FACTS_TABLE_WARN_ROWS) return null;
  return `This source has ${rows} table rows. The wiki keeps a selection of the table data (its most important figures, and short tables of at most 15 rows), not every row. The original file, with the full tables, is kept in this domain's raw/ folder.`;
}

let keyFactsGateOverride = null;
/** Test seam: force the gate (true/false) or restore it (null). */
export function __setKeyFactsGateForTest(v) { keyFactsGateOverride = v; }
export function keyFactsGate(text) {
  return keyFactsGateOverride === null ? sourceHasHardData(text) : keyFactsGateOverride;
}

function buildOutlinePrompt(today, index, existingFiles, originalName, text, isOverwrite, summaryPath, updatesNote = '') {
  const overwriteNote = isOverwrite
    ? 'NOTE: This document has been ingested before. Update existing pages rather than duplicating content.'
    : '';

  const label = existingFiles?.label || '';
  const entityFileList = existingFiles.entities.length
    ? existingFiles.entities.map(f => `  entities/${f}`).join('\n')
    : '  (none yet)';
  const conceptFileList = existingFiles.concepts.length
    ? existingFiles.concepts.map(f => `  concepts/${f}`).join('\n')
    : '  (none yet)';

  // Label sits directly above the brain's page lists and index (below our instructions, above brain data) so agent-written names/summaries cannot steer the outline.
  return `Today's date: ${today}
${overwriteNote ? '\n' + overwriteNote : ''}
EXISTING WIKI FILES — reuse these exact filenames for known entities/concepts.
Do NOT invent variants (e.g. if "lumina-ai.md" exists, do NOT create "lumina.md" or "lumina-ai-platform.md").
Only create a new file for a genuinely new entity/concept not already in these lists.

${label}Existing entity files:
${entityFileList}

Existing concept files:
${conceptFileList}
${updatesNote ? `\n${updatesNote}\n` : ''}
Current wiki index:
${indexForPrompt(index, text).text || '(empty — this is the first ingest)'}

--- SOURCE DOCUMENT: ${originalName} ---
${text}
--- END SOURCE DOCUMENT ---

Your task: Plan which wiki pages to create or update for this source.
Produce ONLY a JSON outline — do NOT write any page content yet.

REQUIRED COVERAGE — your outline MUST include ALL of the following:

1. EXACTLY ONE summary page at this exact path: "${summaryPath}"
   Do NOT invent a different summaries/ path. This is the canonical slug for
   this source — re-ingesting the same file must land on the same summary.

2. ORIGINATOR entity page(s) for the author(s), speaker(s), creator(s), or
   primary subject(s) of this source. If the source is an article, the author
   is an entity. If it's a talk, the speaker is an entity. If it's a company
   announcement, the company is an entity. NEVER omit the originator.
${ANNOUNCED_PRODUCT_RULE}

3. SUBSTANTIVE entities — people, tools, companies, frameworks, datasets,
   projects, countries, or organizations that the source discusses with
   enough substance to deserve their own page. Skip names that are only
   mentioned in passing (e.g. one-off URL, fleeting reference).

4. SUBSTANTIVE concepts — key ideas, techniques, principles, or methodologies
   the source actually develops or argues about. Skip ideas that are only
   name-dropped.

5. CONSOLIDATION RULE: when the source presents 3 or more closely related
   sub-ideas under one umbrella topic, create ONE parent concept page that
   covers the umbrella (with bullets summarising each sub-idea), rather than
   creating 3+ sibling concept pages. Sibling pages should only exist when
   each sub-idea is independently substantial and deserves its own page.

6. BUDGET: for a single source, plan around 5–30 pages total (summary +
   entities + concepts). Going above 40 indicates the page list is too
   fine-grained — apply the consolidation rule.
   Example: prefer one "prompt-engineering.md" page over separate
   "few-shot-prompting.md" + "chain-of-thought-prompting.md" +
   "role-prompting.md" pages UNLESS each is treated in depth.

CRITICAL — Valid folder prefixes for page paths:
  • summaries/  — exactly one summary page (path is fixed above)
  • entities/   — every person, tool, company, framework, dataset, project, country, organization
  • concepts/   — every idea, technique, principle, methodology
NEVER use any other folder (e.g. "people/", "tools/", "frameworks/" are INVALID).
Every path MUST start with one of the three prefixes above.

CROSS-FOLDER RULE: If a file already exists in entities/, do NOT create a concepts/ file with the same or similar name, and vice versa. Companies (Google, Microsoft), organizations (IEA), and countries (Chile, Japan) are ALWAYS entities, never concepts.

Return ONLY valid JSON in this exact shape (no markdown fences, no commentary):
{
  "title": "human-readable title of this source",
  "pages": [
    { "path": "${summaryPath}", "summary": "one-line description of the source" },
    { "path": "entities/some-author.md", "summary": "one-line description" },
    { "path": "concepts/some-concept.md", "summary": "one-line description" }
  ]
}`;
}

// ── Progress helper ───────────────────────────────────────────────────────────

/**
 * Wraps a raw progress emitter into a typed progress call.
 * onProgress signature: ({ type, pct, message }) => void
 */
function makeProgress(onProgress) {
  return (pct, message, type = 'progress') => {
    onProgress?.({ type, pct, message });
  };
}

/**
 * `m:ss` (or `h:mm:ss` past an hour) for a duration in milliseconds.
 *
 * A REAL ingest reached ~an hour on the maintainer's machine — MAX_RETRIES=4
 * with a Retry-After clamped to 60s is up to ~180s of sleeping per LLM call,
 * a batch can make up to three calls (batch → per-page → concise), and an
 * 80,000-char source is 25+ batches. Nothing bounds that, and nothing narrated
 * it, so it presented as a hang. The hour is still possible; this is what
 * makes it legible while it happens.
 */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * The trailing "· 12:07 elapsed · 41 AI calls" fragment appended to long-run
 * progress messages.
 *
 * `narrate` is `{ startedAt, calls }` — `calls` is a FUNCTION, not a number,
 * because it is read at emission time from the usage accumulator that every
 * provider call (retries and fallback-chain rungs included) already feeds. A
 * snapshotted number would report the count as of whenever the closure was
 * built, which on a batch loop is always stale.
 *
 * Returns '' for a null narrate, so every call site is safe to write
 * unconditionally and nothing in the pipeline has to branch.
 */
function progressTail(narrate) {
  if (!narrate || typeof narrate !== 'object') return '';
  let calls = null;
  try { calls = typeof narrate.calls === 'function' ? narrate.calls() : null; } catch { calls = null; }
  const parts = [];
  if (Number.isFinite(narrate.startedAt)) {
    parts.push(`${formatElapsed(Date.now() - narrate.startedAt)} elapsed`);
  }
  if (Number.isFinite(calls)) parts.push(`${calls} AI call${calls === 1 ? '' : 's'}`);
  return parts.length ? ` · ${parts.join(' · ')}` : '';
}

// ── Phase 2: page content (batched) ──────────────────────────────────────────

/**
 * Phase 2 batch prompt, split into a STABLE PREFIX and a VOLATILE SUFFIX.
 *
 * Within one ingest, every Phase 2 call shares `today`, `originalName`, the
 * source text, the existing-files inventory and the outline page list. The ONLY
 * thing that differs between batch 1..N is `pageBatch`. Pre-v3.0.16 the batch
 * page list sat near the TOP (immediately after the source), so the shared
 * prefix ended after the source and everything downstream re-processed on every
 * call. Moving the page list to the END makes the entire instruction +
 * inventory + source block one reusable prefix:
 *
 *   • Anthropic — the caller can place a `cache_control` breakpoint at
 *     prefix.length (see generateText's opts.cachePrefixChars). Cache reads are
 *     ~0.1x base input; writes are 1.25x, so break-even is 2 calls — which is
 *     why the caller only enables it when the ingest will actually make >= 2
 *     calls against the same prefix.
 *   • Gemini — 2.5-family models do implicit prefix caching automatically, with
 *     no API change; a longer stable prefix is simply worth more.
 *
 * The reorder is deliberately MINIMAL: the source document stays where it has
 * always been (early), and only the page list moves. That yields the identical
 * cacheable prefix while keeping the shipped prompt's behaviour as close to
 * unchanged as possible, and it lands on the canonical long-context shape —
 * document, then instructions, then the specific ask, then the output format.
 *
 * @returns {{prefix: string, suffix: string}}  prefix + suffix === the prompt
 */
function buildBatchPromptParts(today, originalName, text, pageBatch, existingFiles = { entities: [], concepts: [] }, allOutlinePages = [], existingFacts = '') {
  const pageList = pageBatch
    .map(p => `  { "path": "${p.path}", "summary": "${p.summary}" }`)
    .join(',\n');

  // v3.0.1-beta.11: build the "pages being created in THIS ingest" block
  // so a batch writing a hub page can wikilink to items being created in
  // other batches. Pre-beta.11 the LLM only saw the current batch's slugs
  // plus the pre-ingest existing-files snapshot — it had no way to know
  // what slugs sibling batches would produce, so hub pages defaulted to
  // plain-text item names instead of [[wikilinks]] (Root Cause 1 + 4
  // from the community bug report).
  //
  // Format split by folder so the LLM uses the right link syntax:
  //   entities/concepts → [[slug]]
  //   summaries → [[summaries/slug]]
  const inThisIngest = { entities: [], concepts: [], summaries: [] };
  for (const p of allOutlinePages) {
    if (!p || typeof p.path !== 'string') continue;
    const slug = p.path.replace(/\.md$/, '');
    if (slug.startsWith('entities/'))  inThisIngest.entities.push(slug.slice('entities/'.length));
    else if (slug.startsWith('concepts/'))  inThisIngest.concepts.push(slug.slice('concepts/'.length));
    else if (slug.startsWith('summaries/')) inThisIngest.summaries.push(slug);
  }

  // ── STABLE across every batch of this ingest ──────────────────────────────
  // Label stays in the cached prefix directly above existingFacts and Existing entities (below our rules) so agent-written text cannot steer batches and the prefix stays byte-stable.
  const label = existingFiles?.label || '';
  const prefix = `Today's date: ${today}

--- SOURCE DOCUMENT: ${originalName} ---
${text}
--- END SOURCE DOCUMENT ---

Guidelines:
- Each page: 3–8 concise bullet points or sentences. No long prose.
- Do NOT include YAML frontmatter (--- blocks) — it is added automatically after generation.
- Entity pages: include a line "Type: <type>" and a line "Tags: tag1, tag2" in the body.
- Concept and summary pages: include a line "Tags: tag1, tag2" in the body.
- Links: always use [[page-name]] — NEVER include folder prefix (write [[rag]] not [[concepts/rag]]).
- LINK ACCURACY: Use the EXACT slug from existing filenames when linking. If the entity file is iea.md, write [[iea]], NOT [[international-energy-agency]]. If the summary is the-energy-and-water-footprint-of-generative-ai.md, link as [[summaries/the-energy-and-water-footprint-of-generative-ai]], not a shortened form.
- HUB-PAGE RULE: if your page enumerates many sibling concepts (e.g. a "library", "taxonomy", or "comparison" page), you MUST wikilink to each item using the exact slugs listed below. Plain-text item names without brackets leave the hub disconnected from the items in the graph.
${keyFactsGate(text) ? `\n${KEY_FACTS_RULE}\n` : ''}${existingFacts ? `\n${label}${existingFacts}\n` : ''}
EXISTING WIKI FILES — when writing content for these pages, use [[page-name]] links that match existing filenames exactly.
${label}Existing entities: ${existingFiles.entities.map(f => f.replace('.md', '')).join(', ')}
Existing concepts: ${existingFiles.concepts.map(f => f.replace('.md', '')).join(', ')}

PAGES BEING CREATED IN THIS SAME INGEST — even if a slug below is not in the batch you're writing right now, OTHER batches will write it, so you MUST link to it by the exact slug listed (no guesses).
Entities being created:  ${inThisIngest.entities.join(', ') || '(none)'}
Concepts being created:  ${inThisIngest.concepts.join(', ') || '(none)'}
Summaries being created: ${inThisIngest.summaries.join(', ') || '(none)'}

CRITICAL — Valid folder prefixes for page paths:
  • summaries/  — one summary page per source document
  • entities/   — every person, tool, company, framework, dataset, project, country, organization
  • concepts/   — every idea, technique, principle, methodology
NEVER use any other folder (e.g. "people/", "tools/", "frameworks/" are INVALID).
Every path MUST start with one of the three prefixes above.

CROSS-FOLDER RULE: If a file already exists in entities/, do NOT create a concepts/ file with the same or similar name, and vice versa. Companies (Google, Microsoft), organizations (IEA), and countries (Chile, Japan) are ALWAYS entities, never concepts.

Each "page.summary" is a 1-line description that will be added to the wiki
index. Keep each under 160 characters. Where a page listed BELOW already comes
with a summary, you may reuse that summary text verbatim.`;

  // ── VARIES per batch — must stay AFTER the cache breakpoint ───────────────
  // v3.84.0: the SUFFIX states the page count and that every other page (the
  // summary included) is written in a separate request, and its JSON example
  // is this batch's own first path — the old example started with
  // "summaries/example-source.md" in EVERY batch. Measured live on Flash-Lite
  // 2.5 (40,939-char source, n=1 per arm): batches answering with pages they
  // were not asked for 5/6 → 0/7, Phase 1+2 output tokens 30,564 → 10,489.
  // filterBatchReply still enforces the rule whatever the model does. All of
  // this is after the cache breakpoint; the prefix is untouched (pinned in
  // test-ingest-coverage-v381.js to its v3.80.0 digest).
  const n = pageBatch.length;
  const firstPath = pageBatch[0] && pageBatch[0].path ? pageBatch[0].path : 'concepts/some-concept.md';
  const suffix = `

Write the full markdown content for EXACTLY these wiki pages (no others):
[
${pageList}
]

Your reply must contain exactly ${n} page${n === 1 ? '' : 's'} — the ${n === 1 ? 'one' : n} listed above. Every other page of this ingest (including the summary, unless it is listed above) is written in a separate request; do not write it here.

Return ONLY valid JSON in this exact shape (no markdown fences, no commentary):
{
  "pages": [
    { "path": "${firstPath}", "content": "...", "summary": "1-line description for the index" }
  ]
}`;

  return { prefix, suffix };
}

/** The assembled Phase 2 batch prompt. Kept for callers/tests that want the string. */
function buildBatchPrompt(today, originalName, text, pageBatch, existingFiles = { entities: [], concepts: [] }, allOutlinePages = [], existingFacts = '') {
  const { prefix, suffix } = buildBatchPromptParts(today, originalName, text, pageBatch, existingFiles, allOutlinePages, existingFacts);
  return prefix + suffix;
}

// ── Phase 3 (REMOVED in v3.0.1-beta.1) ────────────────────────────────────────
//
// The LLM-driven index regeneration that previously lived here was replaced by
// a programmatic merge (v3.83.0: ensurePagesInIndex, src/brain/wiki-index.js). On large
// domains the 20+ KB markdown table saturated the output budget; pages could
// land on disk but vanish from the index. The same bug was already fixed in
// the compile pipeline (v2.5.0). Multi-phase ingest now uses the same primitive.

// ── Originator detection (v3.0.1-beta.1) ──────────────────────────────────────

/**
 * Extract likely originator names (authors, speakers) from the raw source text
 * using high-precision regex patterns. Used as a defensive layer: even with
 * the REQUIRED COVERAGE rule in the prompt, the LLM sometimes focuses on the
 * technical content of an article and silently omits the author entity. This
 * function spots explicit author markers and tells the validator "make sure
 * an entity page exists for THIS name."
 *
 * Patterns recognised (in order of confidence):
 *   1. YAML frontmatter `author: "Name"` or `author: [[Name]]`
 *   2. Inline "by Dr. Name", "by Name Surname"
 *   3. "Author: Name" / "Authors: Name"
 *
 * Returns an array of name strings (best-effort, may be empty). No LLM call.
 */
export function extractAuthorHints(text) {
  const hints = new Set();
  if (typeof text !== 'string' || !text) return [];

  // Cap to the first + last 5000 chars — bylines + bios live at edges, not
  // in the middle, and scanning the whole source is wasteful for long PDFs.
  const head = text.slice(0, 5000);
  const tail = text.length > 10000 ? text.slice(-5000) : '';
  const scan = head + '\n' + tail;

  // 1. YAML frontmatter author field — common in Obsidian-formatted MD
  //    Forms: `author: Dr Tali Rezun`, `author: "Dr Tali Rezun"`,
  //           `author:\n  - "[[Dr. Tali Rezun]]"`
  //    CAREFUL: use `[ \t]*` after the colon (NOT `\s*`) so we don't
  //    accidentally chew through `\n` and capture the multi-line list item.
  const yamlBlock = scan.match(/^---\r?\n([\s\S]{0,2000}?)\r?\n---/);
  if (yamlBlock) {
    const fm = yamlBlock[1];
    const authorLine = fm.match(/^author[s]?[ \t]*:[ \t]*(.+)$/mi);
    if (authorLine) {
      let v = authorLine[1].trim();
      if (v) {
        // Strip surrounding quotes
        v = v.replace(/^["']|["']$/g, '');
        // Strip [[wikilink]] syntax if present
        v = v.replace(/^\[\[|\]\]$/g, '');
        if (v && v.length > 1 && v.length < 80) hints.add(v);
      }
    }
    // Multi-line author list (bare `author:` key, value on following lines)
    const listMatch = fm.match(/^author[s]?[ \t]*:[ \t]*\n((?:[ \t]*-[^\n]+\n?)+)/mi);
    if (listMatch) {
      for (const line of listMatch[1].split('\n')) {
        let v = line.replace(/^[ \t]*-\s*/, '').trim();
        v = v.replace(/^["']|["']$/g, '');
        v = v.replace(/^\[\[|\]\]$/g, '');
        if (v && v.length > 1 && v.length < 80) hints.add(v);
      }
    }
  }

  // 2. "By Dr. Name" / "by Name Surname" — common in article bylines / PDFs.
  //    Restrict to lines with reasonable name shape: 2-4 capitalised words,
  //    optional honorific. Stops at line break or comma (often "by X | publication").
  const byRe = /(?:^|\n)\s*(?:By|by|BY)\s+((?:Dr\.?|Mr\.?|Mrs\.?|Ms\.?|Prof\.?|Professor)?\s*(?:[A-Z][a-zA-ZéèžčšćŠČŽĐ.\-']+\.?\s+){1,3}[A-Z][a-zA-ZéèžčšćŠČŽĐ.\-']+)\s*(?:[,\n|]|\s+(?:on|in|at|for|—|–|-))/g;
  let m;
  while ((m = byRe.exec(scan)) !== null) {
    const name = m[1].trim().replace(/\s+/g, ' ');
    if (name.length > 3 && name.length < 80) hints.add(name);
  }

  // 3. "Author: Name" / "Authors: Name" — same-line value only.
  //    Uses horizontal whitespace [ \t]* (NOT \s*) after the colon so we
  //    don't accidentally chew through a newline and capture the next
  //    YAML list item — a bare YAML `author:` key with the value on the
  //    next line should be handled by the multi-line listMatch above.
  const authorRe = /(?:^|\n)[ \t]*Authors?[ \t]*:[ \t]*([^\n,]+)/gi;
  while ((m = authorRe.exec(scan)) !== null) {
    let v = m[1].trim();
    if (!v) continue;  // bare `author:` with no same-line value
    v = v.replace(/^["']|["']$/g, '');
    v = v.replace(/^\[\[|\]\]$/g, '');
    if (v && v.length > 1 && v.length < 80 && !v.includes('http')) hints.add(v);
  }

  return [...hints];
}

/**
 * Slugify a human name into a wiki filename slug. Mirrors the lowercase-
 * hyphenated convention enforced elsewhere. Used to translate originator
 * hints into entity slugs we can check against the outline.
 *
 * "Dr. Tali Režun" → "tali-rezun"
 * "Mr. John Q. Smith" → "john-q-smith"
 *
 * The honorific prefix is stripped because writePage's Pass A would strip
 * it anyway after writing; we use the post-strip form as the canonical key.
 */
export function slugifyName(name) {
  if (!name) return '';
  return name
    .normalize('NFKD').replace(/\p{Diacritic}/gu, '') // strip diacritics
    .replace(/^(dr|mr|mrs|ms|prof|professor)\.?\s+/i, '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ── Outline validator (v3.0.1-beta.1) ─────────────────────────────────────────

/**
 * Validate and patch a Phase-1 outline so it satisfies the required-coverage
 * contract. The new prompt already states the rules, but model compliance is
 * never 100% — this is the belt-and-braces guarantee.
 *
 * Currently enforces ONE invariant:
 *   - Exactly one page at `summaryPath`. If missing, inject it.
 *     If present at a different summaries/ path, redirect it.
 *
 * Entity/concept coverage is *strongly* requested by the prompt but cannot be
 * machine-validated without a second LLM call (which would defeat the purpose).
 * We rely on the prompt + the LLM's compliance to handle those.
 *
 * @returns {{ outline: object, warnings: string[] }}  patched outline + any warnings
 */
export function validateOutline(outline, summaryPath, originalName, originatorHints = [], opts = {}) {
  // v3.84.0 options (both optional; omitted → the pre-v3.84.0 behaviour):
  //   existingFiles {entities, concepts} — on-disk filenames; a trunk page that
  //     already exists on disk is never injected (its links already resolve).
  //   singlePass — the pages already carry their content and no further AI
  //     call follows, so an injected trunk page could only ever be an empty
  //     stub. It is reported instead of injected.
  const onDisk = new Set();
  const ef = opts && opts.existingFiles;
  for (const folder of ['entities', 'concepts']) {
    for (const f of (ef && Array.isArray(ef[folder]) ? ef[folder] : [])) {
      if (typeof f === 'string') onDisk.add(f.replace(/\.md$/, ''));
    }
  }
  const singlePass = !!(opts && opts.singlePass);
  const warnings = [];
  const pages = Array.isArray(outline?.pages) ? [...outline.pages] : [];

  // v3.0.1-beta.8: drop entries that aren't well-formed page records BEFORE
  // any structural check fires. Defends against the LLM occasionally returning
  // a malformed entry (null, missing path, non-string path) inside an otherwise
  // valid outline — without this guard the structural checks below could
  // throw on a `.startsWith` against undefined.
  for (let i = pages.length - 1; i >= 0; i--) {
    const p = pages[i];
    if (!p || typeof p.path !== 'string' || !p.path) {
      warnings.push('Outline contained a malformed page entry without a path — dropped.');
      pages.splice(i, 1);
    }
  }

  const summaryEntries = pages.filter(p =>
    p && typeof p.path === 'string' && p.path.startsWith('summaries/')
  );

  if (summaryEntries.length === 0) {
    // No summary at all — inject one at the canonical path
    warnings.push(`Outline missing summary page — injected "${summaryPath}".`);
    pages.unshift({
      path: summaryPath,
      summary: `Summary of ${originalName}`,
    });
  } else {
    // One or more summaries; redirect the first to the canonical path, drop any others
    const canonical = summaryEntries.find(p => p.path === summaryPath);
    if (!canonical) {
      const first = summaryEntries[0];
      warnings.push(`Outline used non-canonical summary path "${first.path}" — redirected to "${summaryPath}".`);
      first.path = summaryPath;
    }
    // Drop any extra summaries beyond the first
    if (summaryEntries.length > 1) {
      const keep = summaryEntries[0];
      const extras = summaryEntries.slice(1).map(p => p.path);
      warnings.push(`Outline had ${summaryEntries.length} summary pages — kept "${keep.path}", dropped ${extras.join(', ')}.`);
      for (const extra of summaryEntries.slice(1)) {
        const idx = pages.indexOf(extra);
        if (idx >= 0) pages.splice(idx, 1);
      }
    }
  }

  // Originator-hint check (v3.0.1+): even with the REQUIRED COVERAGE rule
  // in the prompt, the LLM sometimes focuses on the technical content of an
  // article and silently omits the author entity. When the source text contains
  // explicit author markers (YAML `author:`, "by Dr X", "Author: X"), make sure
  // an entity page exists for that name. If the outline already has a variant
  // (honorific included, or hyphen drop), REDIRECT it to the canonical slug
  // rather than creating a duplicate.
  if (Array.isArray(originatorHints) && originatorHints.length > 0) {
    // Mirror writePage's Pass A regex — strip leading "dr-", "mr-", "prof-"
    // etc., AND the same patterns with an optional period ("dr.-tali-rezun"
    // produced when the LLM preserves the dot from "Dr."). Keep this in sync
    // with TITLE_PREFIX_RE in files.js — they MUST stay aligned or the
    // validator and writePage disagree on what counts as the same entity.
    const HONORIFIC_RE = /^(dr|mr|ms|mrs|prof|professor|the)\.?-/;
    // Normalisation that mirrors what writePage's Pass A + Pass B do at write
    // time: strip honorific prefix, then strip all hyphens, lowercase. Two
    // slugs that produce the same normKey are write-time equivalent.
    const normKey = (slug) => slug.replace(HONORIFIC_RE, '').replace(/-/g, '').toLowerCase();

    // Build a map from normKey → first entity page entry already in outline
    const entityByNormKey = new Map();
    for (const p of pages) {
      if (p && typeof p.path === 'string' && p.path.startsWith('entities/')) {
        const slug = p.path.replace(/^entities\//, '').replace(/\.md$/, '');
        const k = normKey(slug);
        if (!entityByNormKey.has(k)) entityByNormKey.set(k, p);
      }
    }

    for (const hint of originatorHints) {
      const canonSlug = slugifyName(hint);
      if (!canonSlug) continue;
      const canonKey = normKey(canonSlug);

      const existingEntry = entityByNormKey.get(canonKey);
      if (existingEntry) {
        // Outline has a variant (e.g. "dr-tali-rezun") that resolves to our
        // canonical slug. Rewrite it in place so Phase 2 generates content
        // for the canonical path. writePage's Pass A would have done this at
        // write time, but doing it here keeps the slug used in cross-page
        // [[wikilinks]] consistent.
        if (existingEntry.path !== `entities/${canonSlug}.md`) {
          warnings.push(`Outline used originator slug "${existingEntry.path}" — redirected to canonical "entities/${canonSlug}.md".`);
          existingEntry.path = `entities/${canonSlug}.md`;
        }
        continue;
      }

      // Truly missing — inject at the FRONT (after summary) so it's written
      // first; any later LLM-generated honorific variant will then redirect
      // into this canonical file via writePage's Pass A.
      warnings.push(`Outline omitted originator "${hint}" — injected entities/${canonSlug}.md (detected from source byline/frontmatter).`);
      const summaryIdx = pages.findIndex(p =>
        p && typeof p.path === 'string' && p.path.startsWith('summaries/')
      );
      const insertAt = summaryIdx >= 0 ? summaryIdx + 1 : 0;
      const newEntry = {
        path: `entities/${canonSlug}.md`,
        summary: `${hint} — originator of "${originalName}".`,
        injectedBy: 'originator',
      };
      pages.splice(insertAt, 0, newEntry);
      entityByNormKey.set(canonKey, newEntry);
    }
  }

  // v3.0.1-beta.8: TRUNK-PAGE DETECTOR — the granularity-inversion fix.
  //
  // The LLM (especially Anthropic Haiku, which lacks JSON-mode rails) tends
  // to create many specific sub-concept pages (`taste-as-moat.md`,
  // `taste-as-judgment.md`, `taste-development-formula.md`) while skipping
  // the obvious parent — just `taste.md`. The downstream consequence: pages
  // link to `[[taste]]` and the link is broken because no trunk page exists.
  //
  // Detection: scan the outline for clusters of ≥3 concept pages sharing a
  // common first segment (`<prefix>-...`). If the trunk page for that prefix
  // is missing AND wasn't already injected, add it. Phase 2 (or single-pass)
  // will generate content for it using the same source text.
  //
  // Why concept-only: the consolidation rule applies to concept-clusters
  // (umbrella idea + sub-ideas). Entity clusters (e.g. `openai-gpt-4`,
  // `openai-gpt-5`) are sometimes legitimate sub-pages but more often
  // mis-classifications writePage's cross-folder dedup will catch later.
  // Restricting to concepts/ keeps the detector conservative.
  {
    const CLUSTER_THRESHOLD = 3;
    const conceptByPrefix = new Map();
    for (const p of pages) {
      if (typeof p.path !== 'string' || !p.path.startsWith('concepts/')) continue;
      const slug = p.path.replace(/^concepts\//, '').replace(/\.md$/, '');
      const m = slug.match(/^([a-z0-9]+(?:[a-z0-9])*)-/);  // first segment before a hyphen
      if (!m) continue;
      const prefix = m[1];
      if (prefix.length < 2) continue;  // skip single-char prefixes ("a-foo", "i-foo")
      if (!conceptByPrefix.has(prefix)) conceptByPrefix.set(prefix, []);
      conceptByPrefix.get(prefix).push(p);
    }

    // Build the set of concept slugs already in the outline (for fast lookup)
    const conceptSlugsInOutline = new Set();
    for (const p of pages) {
      if (typeof p.path === 'string' && p.path.startsWith('concepts/')) {
        conceptSlugsInOutline.add(p.path.replace(/^concepts\//, '').replace(/\.md$/, ''));
      }
    }

    for (const [prefix, cluster] of conceptByPrefix) {
      if (cluster.length < CLUSTER_THRESHOLD) continue;
      // Trunk page is just `concepts/<prefix>.md` — does it already exist
      // in the outline? If yes, the LLM did the right thing; skip.
      if (conceptSlugsInOutline.has(prefix)) continue;

      // v3.84.0: already on disk (as a concept, or as an entity writePage's
      // cross-folder rule would redirect to) → [[prefix]] resolves; nothing to
      // inject and nothing to warn about.
      if (onDisk.has(prefix)) continue;

      const trunkPath = `concepts/${prefix}.md`;
      const subPaths = cluster.map(p => p.path).slice(0, 5);
      const subList = subPaths.length === cluster.length
        ? subPaths.join(', ')
        : subPaths.join(', ') + `, … (+${cluster.length - subPaths.length} more)`;

      if (singlePass) {
        // Not injected: this ingest's pages are already written by the AI and
        // no further call follows, so an injected page would be an empty stub
        // (the pre-v3.84.0 behaviour, mislabelled as the originator check).
        warnings.push(
          `This source has ${cluster.length} "${prefix}-*" pages without a parent "${trunkPath}". ` +
          `It was not created: a source this short is written in one AI pass, which cannot add a page ` +
          `afterwards. Sub-pages: ${subList}.`
        );
        conceptSlugsInOutline.add(prefix);
        continue;
      }

      warnings.push(
        `Outline had ${cluster.length} "${prefix}-*" pages without a parent "${trunkPath}" — ` +
        `injected the trunk page (granularity-inversion fix). Sub-pages: ${subList}.`
      );

      // Insert the trunk page AFTER the summary so Phase 2 writes it before
      // any of its children — that way the children can link back to it.
      const trunkEntry = {
        path: trunkPath,
        summary: `Umbrella concept that the ${prefix}-* pages elaborate on.`,
        injectedBy: 'trunk',
      };
      const summaryIdx = pages.findIndex(p =>
        p && typeof p.path === 'string' && p.path.startsWith('summaries/')
      );
      const insertAt = summaryIdx >= 0 ? summaryIdx + 1 : 0;
      pages.splice(insertAt, 0, trunkEntry);
      conceptSlugsInOutline.add(prefix);
    }
  }

  // v3.0.1-beta.8: STRUCTURAL CHECKS — cheap, deterministic, mostly advisory.
  //
  // These don't reject the outline (the user is mid-ingest; we never throw
  // here), but they do surface warnings the user can see in the result panel.
  // The goal is to catch outlines that are obviously off-spec before they hit
  // disk so the user knows whether to re-ingest.
  {
    // Duplicate paths in the outline — multi-phase batches each generate
    // independent content, so two identical paths in the outline would write
    // the same file twice (the second overwriting/merging into the first).
    // writePage's merge handles this safely but it's wasted work.
    const seenPaths = new Map();
    for (const p of pages) {
      if (typeof p?.path !== 'string') continue;
      seenPaths.set(p.path, (seenPaths.get(p.path) || 0) + 1);
    }
    const dups = [...seenPaths.entries()].filter(([, n]) => n > 1);
    if (dups.length > 0) {
      warnings.push(
        `Outline had duplicate paths: ${dups.map(([p, n]) => `${p} (×${n})`).join(', ')} — ` +
        `each will be written once via mergeWikiPage.`
      );
    }

    // Coverage: entity + concept folder presence. If the outline has only a
    // summary and no entities, that's a strong signal something went wrong
    // (no author entity, no extracted concepts).
    const hasEntity = pages.some(p => typeof p?.path === 'string' && p.path.startsWith('entities/'));
    const hasConcept = pages.some(p => typeof p?.path === 'string' && p.path.startsWith('concepts/'));
    if (!hasEntity) {
      warnings.push('Outline contained no entities/ pages. Check the source — every document should have at least one originator entity (author/speaker/company).');
    }
    if (!hasConcept) {
      warnings.push('Outline contained no concepts/ pages. Check the source — most substantive sources develop at least one concept worth its own page.');
    }

    // Minimum page count — a real ingest should produce at least the summary
    // plus a handful of entities/concepts. Outlines under 3 pages are a
    // strong signal that the LLM gave up early or hit a budget.
    if (pages.length < 3) {
      warnings.push(`Outline planned only ${pages.length} pages — very short. The source may have been short, or the AI may have given up early. Inspect the result.`);
    }
  }

  return { outline: { ...outline, pages }, warnings };
}

// ── The spelling guard and the near-duplicate notice ─────────────────────────
//
// Two different jobs, on CONCEPT pages only. Entities are usually proper nouns
// (`jones` / `jone`, `windows` / `window`), and writePage's Pass A/B already
// handles their separators, case and honorifics.
//
// 1. A proposed page whose NAME is a spelling variant of a page already there
//    (`isSpellingVariant`: separators, case, a narrow final plural) is written to
//    that page. Nothing else folds. It used to be Jaccard >= 0.85 on stemmed word
//    SETS, which on the short slugs this wiki has means an identical set, so it
//    also folded reorderings: `domain-knowledge` onto `knowledge-domains`,
//    `security-in-ai` onto `ai-in-security`. And it dropped one-character tokens,
//    so `phase-2-build` scored 1.00 against `phase-1-build`, as did `plan-a` and
//    `plan-b`. A wrong fold has no in-app undo; a missed one costs one Health merge.
//    The cost is deliberate and known: `experts-roundup-format` (the plural is not
//    on the last word) no longer folds onto `expert-roundup-format`. It warns.
//
// 2. Every other pair at Jaccard >= 0.5 keeps both pages and says so: a name for
//    the user to look at, never an action. Every token counts now, digits and
//    single letters included, and a token holding a digit is not stemmed, so the
//    score on `1990s` / `1990` and `plan-a` / `plan-b` is honest.
//
// A fold is carried on the entry under a Symbol, which a model's JSON cannot
// set, and reaches writePage as opts.foldedFrom. The page landing on the existing
// one then composes through page-merge.js so the kept text stays, instead of the
// incoming page replacing it as ordinary reuse does.

export const FOLDED_FROM = Symbol('foldedFrom');

const SEMANTIC_DUPE_WARN_THRESHOLD = 0.5;
// Within one outline only the pairs that used to be dropped get a notice: the
// wider band would name most of a plan's related concepts.
const SEMANTIC_DUPE_WITHIN_NOTICE = 0.85;

function singularStem(token) {
  // Lightweight singular/plural stem: drop trailing 's' if the remainder is
  // at least 3 chars long. Catches "collections" → "collection",
  // "roundups" → "roundup" without harming words that legitimately end in s
  // ("is", "as", "css"). Doesn't try to be a real stemmer.
  if (typeof token !== 'string' || token.length < 4) return token;
  if (/\d/.test(token)) return token;      // 1990s is not 1990
  if (!token.endsWith('s')) return token;
  return token.slice(0, -1);
}

function slugToStemmedTokens(slug) {
  // Split on hyphens (slug convention) then stem each token. Drop empties only:
  // a one-character token is often the whole difference (phase-2, plan-a).
  if (typeof slug !== 'string') return new Set();
  return new Set(
    slug.split('-')
      .map(t => t.trim().toLowerCase())
      .filter(Boolean)
      .map(singularStem)
  );
}

function jaccardOnSets(a, b) {
  if (a.size === 0 && b.size === 0) return 1.0;
  if (a.size === 0 || b.size === 0) return 0.0;
  let intersect = 0;
  for (const t of a) if (b.has(t)) intersect++;
  return intersect / (a.size + b.size - intersect);
}

/**
 * The spelling guard: fold a proposed CONCEPT page onto the page it is a spelling
 * variant of, and warn on any other close name. See the block above.
 *
 * Works on an outline (plan entries, no content) and on a single-pass reply
 * (entries carry the page body). The difference matters within one outline: a
 * plan entry can simply go, because no text exists yet, while a single-pass entry
 * IS the text, so it stays in the list and folds at write time.
 *
 * Mutates `outline.pages` when a fold fires. Returns `{ warnings, redirects }`.
 * Exported for unit testing.
 */
export function redirectSemanticDuplicates(outline, existingFiles) {
  const warnings = [];
  const redirects = [];
  if (!outline || !Array.isArray(outline.pages)) return { warnings, redirects };

  const hasContent = (p) => typeof p.content === 'string' && p.content.trim() !== '';
  const existingSlugs = (existingFiles?.concepts || [])
    .map(f => f.replace(/\.md$/, ''))
    .filter(Boolean)
    .sort();
  const existingSet = new Set(existingSlugs);
  const existingTokenSets = existingSlugs.map(s => ({ slug: s, tokens: slugToStemmedTokens(s) }));
  // writePage turns `_` into `-` in a file name, so a name with an underscore
  // is not a place a page can be redirected to: the write would create a new page.
  const foldTargets = existingSlugs.filter(s => !s.includes('_'));

  const newPaths = [];
  const seenSlugsInOutline = [];

  for (const p of outline.pages) {
    if (!p || typeof p.path !== 'string') continue;
    if (!p.path.startsWith('concepts/')) {
      newPaths.push(p);
      continue;
    }
    const slug = p.path.replace(/^concepts\//, '').replace(/\.md$/, '');
    const tokens = slugToStemmedTokens(slug);

    if (!existingSet.has(slug)) {
      const target = foldTargets.find(s => isSpellingVariant(slug, s));
      if (target) {
        const to = `concepts/${target}.md`;
        warnings.push(
          `Page "${p.path}" is a spelling variant of the existing "${to}" — ` +
          `redirected to canonical "${to}"; its content was merged into that page.`
        );
        redirects.push({ from: slug, to: target, scope: 'existing' });
        p.path = to;
        p[FOLDED_FROM] = slug;
        newPaths.push(p);
        continue;
      }

      let bestExisting = null;
      let bestExistingScore = 0;
      for (const { slug: exSlug, tokens: exTokens } of existingTokenSets) {
        const score = jaccardOnSets(tokens, exTokens);
        if (score > bestExistingScore) {
          bestExisting = exSlug;
          bestExistingScore = score;
        }
      }
      if (bestExistingScore >= SEMANTIC_DUPE_WARN_THRESHOLD) {
        warnings.push(
          `Outline proposed "concepts/${slug}.md" — possible semantic near-duplicate ` +
          `(Jaccard ${bestExistingScore.toFixed(2)}) of existing "concepts/${bestExisting}.md". ` +
          `Keeping both; review via Wiki Health → Scan for semantic duplicates if they're truly the same concept.`
        );
      }
    }

    // OTHER slugs already kept in THIS outline: one ingest planning both
    // `neural-network` and `neural-networks`. A slug that is already a page on
    // disk is that page, and stays itself even with a twin in the plan.
    const twin = existingSet.has(slug) ? null : seenSlugsInOutline.find(seen => !seen.slug.includes('_') && isSpellingVariant(slug, seen.slug));
    if (twin) {
      const to = `concepts/${twin.slug}.md`;
      redirects.push({ from: slug, to: twin.slug, scope: 'within' });
      if (hasContent(p)) {
        warnings.push(
          `Page "${p.path}" is a spelling variant of "${to}", in the same AI reply — ` +
          `redirected to canonical "${to}"; its content was merged into that page.`
        );
        p.path = to;
        p[FOLDED_FROM] = slug;
        newPaths.push(p);
      } else {
        warnings.push(
          `Page "${p.path}" is a spelling variant of "${to}", planned in the same run — ` +
          `redirected to canonical "${to}", so it is written once.`
        );
      }
      continue;
    }
    let bestWithin = null;
    let bestWithinScore = 0;
    for (const seen of seenSlugsInOutline) {
      if (seen.slug === slug) continue;
      const score = jaccardOnSets(tokens, seen.tokens);
      if (score > bestWithinScore) {
        bestWithin = seen;
        bestWithinScore = score;
      }
    }
    if (bestWithinScore >= SEMANTIC_DUPE_WITHIN_NOTICE) {
      warnings.push(
        `Outline planned two near-duplicate concept slugs: "${slug}" and ` +
        `"${bestWithin.slug}" (Jaccard ${bestWithinScore.toFixed(2)}). ` +
        `Keeping both; review via Wiki Health → Scan for semantic duplicates if they're truly the same concept.`
      );
    }

    newPaths.push(p);
    seenSlugsInOutline.push({ slug, tokens });
  }

  // A plan entry that folded onto a page the plan also names has no text of its
  // own yet: one entry, and if the model chose that page itself, it is ordinary
  // reuse. A single-pass entry holds text, so it stays and is written separately.
  const byPath = new Map();
  outline.pages = newPaths.filter((p) => {
    if (typeof p?.path !== 'string' || hasContent(p) || !p.path.startsWith('concepts/')) return true;
    const first = byPath.get(p.path);
    if (!first) { byPath.set(p.path, p); return true; }
    if (!p[FOLDED_FROM] && first[FOLDED_FROM]) { delete first[FOLDED_FROM]; return false; }
    if (!p[FOLDED_FROM] && !first[FOLDED_FROM]) return true;  // the model's own repeat: validateOutline warned
    return false;
  });
  return { warnings, redirects };
}

/**
 * The `.md`-normalised form of a page path.
 *
 * The model returns a planned page WITHOUT its extension often enough that any
 * identity comparison on the raw string is wrong: writePage appends the
 * extension (v3.0.16), so "concepts/x" and "concepts/x.md" are the SAME FILE.
 * Comparing raw strings mis-reports a planned page as unplanned, mis-classifies
 * a canonical summary returned without ".md" as an invented one, and lets both
 * spellings survive a de-duplication pass so one file gets written twice.
 */
function withMdExtension(p) {
  if (typeof p !== 'string' || !p) return p;
  return /\.md$/i.test(p) ? p.slice(0, -3) + '.md' : p + '.md';
}

const SUMMARY_FIELD_RE = /^\*{0,2}(tags|type|source|date ingested)\*{0,2}\s*:/i;
/**
 * Two summaries of one source as one text, with every line of both. The second one's
 * title and the fields the first already states are not text and are left out.
 */
function joinSummaryCopies(base, other, label) {
  const field = (l) => ((l.match(SUMMARY_FIELD_RE) || [])[1] || '').toLowerCase();
  const stated = new Set(base.split('\n').map(field).filter(Boolean));
  let titled = false;
  const rest = other.split('\n').filter((l) => {
    if (!titled && /^#[ \t]+\S/.test(l)) { titled = true; return false; }
    return !stated.has(field(l));
  }).join('\n');
  try { return composeMergedPage(base, rest, { sourceLabel: label }); }
  catch { return `${base.trimEnd()}\n\n${rest.trim()}\n`; }
}

/**
 * The same page twice in one reply. Ingest (every mode) and compile share this rule.
 *
 * Both texts are kept: the last copy is written, and the earlier one folds on after it
 * (writePage's no-lost-line merge). Equal copies are one. A page the spelling guard
 * folded is not a repeat of the page it landed on: it holds its own text, so it has its
 * own key. Keyed on the .md-normalised path, since writePage appends a missing extension.
 */
export function keepRepeatedPages(pages, warnings) {
  const seen = new Map();
  const earlier = [];
  const hasText = (p) => typeof p.content === 'string' && p.content.trim() !== '';
  for (const page of pages) {
    const key = withMdExtension(page.path) + (page[FOLDED_FROM] ? `\0${page[FOLDED_FROM]}` : '');
    const prev = seen.get(key);
    if (prev && !page.path.startsWith('summaries/') && hasText(prev) && hasText(page)
        && prev.content.trim() !== page.content.trim()) {
      const slug = path.basename(withMdExtension(page.path), '.md');
      if (!prev[FOLDED_FROM]) prev[FOLDED_FROM] = slug;
      earlier.push(prev);
      warnings.push(
        `The AI returned "${page.path}" more than once with different text. Both are kept on that page: ` +
        `the earlier copy is under "Merged from ${slug}".`
      );
    }
    seen.set(key, prev && hasText(prev) && !hasText(page) ? prev : page);
  }
  return [...seen.values(), ...earlier];
}

/**
 * Enforce the outline's structural guarantees on what Phase 2 actually RETURNED.
 *
 * THE HOLE THIS CLOSES (found in live testing, pre-existing since multi-phase
 * shipped): Phase 2 pushed `batchResult.pages` straight into the result, trusting
 * whatever `path` the model put in its batch JSON. `validateOutline` runs on the
 * OUTLINE, so its guarantees — exactly one summary, at the canonical path — were
 * enforced on the plan and then trivially bypassed by the content phase. A real
 * run produced BOTH `summaries/ingestion-pipeline.md` (canonical) and
 * `summaries/the-ingestion-pipeline-technical-deep-dive.md` (invented), with no
 * warning anywhere, because the outline had been clean.
 *
 * Why a stray summary is worse than a stray file: the deterministic summary slug
 * exists so re-ingesting the same source MERGES into the same summary instead of
 * duplicating it. One stray summary permanently breaks idempotency for that
 * source — every later re-ingest merges into the canonical page while the stray
 * lingers with divergent content.
 *
 * Handling, by case:
 *   • summaries/<other> → REDIRECTED to the canonical summaryPath, never written
 *     as a second file. If an entry already occupies that path, the two are
 *     merged rather than one overwriting the other (see below) — content is
 *     never dropped, and the caller ends up with exactly ONE entry per path, so
 *     nothing double-writes.
 *   • a non-summary path that is not in the outline at all → ALLOWED, with a
 *     warning. Rationale: writePage already normalises folders, dedups against
 *     existing slugs and enforces canonical prefixes, so a renamed or
 *     spontaneously-added entity/concept is usually still useful content the
 *     user paid for — refusing it would be the silent-drop failure mode this
 *     very fix exists to remove. The warning makes it visible, and Wiki Health
 *     surfaces it if it turns out to be junk.
 *   • a path that IS in the outline but belongs to a different batch → allowed
 *     silently. That is benign cross-batch chatter (the page is planned, and the
 *     owning batch writes it); the caller's existing keep-last-occurrence dedup
 *     already collapses it, and warning on it would bury the real signals.
 *     (v3.84.0: in multi-phase such copies no longer reach this function —
 *     filterBatchReply sets them aside per batch, so the owning batch's copy is
 *     the one written. Single-pass has no batches, so the case does not arise.)
 *
 * Two summaries become one through page-merge.js's composer (joinSummaryCopies): the
 * AUTHORITATIVE entry (the one the model returned at the canonical path) is the base;
 * the other's bullets join its sections and the rest of its text stands under
 * `## Merged from`. Until v4.22.0 a table or prose in a section both had was lost while
 * the warning said "merged". If no authoritative entry exists, the first redirected
 * entry becomes the base.
 *
 * Pure and deterministic — no I/O, no clock. Exported for offline testing.
 *
 * @returns {{pages: Array, warnings: string[]}}
 */
export function reconcileGeneratedPages(pages, { summaryPath, plannedPaths = [] } = {}) {
  const list = Array.isArray(pages) ? pages : [];
  // Without a canonical summary path there is nothing to reconcile TO. Returning
  // the pages untouched is the only safe answer: the redirect below would
  // otherwise rewrite every summary entry's path to `undefined`/null, writePage
  // would refuse it, and the content would be destroyed. `ingestFile` always
  // supplies one, so this is defensive — but the function is exported and pure,
  // and a pure function must not destroy data on a degenerate input.
  if (typeof summaryPath !== 'string' || !summaryPath) {
    return { pages: list, warnings: [] };
  }
  const warnings = [];
  const planned = new Set((plannedPaths || []).filter(Boolean).map(withMdExtension));
  const canonicalSummary = withMdExtension(summaryPath);
  const out = [];
  let summaryIdx = -1;              // index in `out` of the canonical summary
  let summaryIsAuthoritative = false;
  const redirected = [];
  const unplanned = [];

  for (const page of list) {
    if (!page || typeof page.path !== 'string' || !page.path) {
      warnings.push('The AI returned a page with no path — it could not be written.');
      continue;
    }

    if (page.path.startsWith('summaries/')) {
      const authoritative = withMdExtension(page.path) === canonicalSummary;
      if (!authoritative) {
        redirected.push(page.path);
      }
      // Always pin to the exact canonical string — including the extension-less
      // spelling of the canonical path itself — so there can only ever be ONE
      // entry for this file and nothing double-writes.
      page.path = summaryPath;
      if (summaryIdx === -1) {
        summaryIdx = out.length;
        summaryIsAuthoritative = authoritative;
        out.push(page);
        continue;
      }
      // Collision: fold the two into ONE entry so the caller never double-writes.
      const held = out[summaryIdx];
      const base = (authoritative && !summaryIsAuthoritative) ? page : held;
      const other = base === page ? held : page;
      const merged = base.content && other.content
        ? joinSummaryCopies(base.content, other.content, path.basename(canonicalSummary, '.md'))
        : base.content || other.content;
      out[summaryIdx] = {
        ...base,
        path: summaryPath,
        content: merged,
        summary: base.summary || other.summary,
      };
      if (authoritative) summaryIsAuthoritative = true;
      continue;
    }

    if (!planned.has(withMdExtension(page.path))) unplanned.push(page.path);
    out.push(page);
  }

  if (redirected.length) {
    warnings.push(
      `The AI invented ${redirected.length} extra summary page${redirected.length > 1 ? 's' : ''} ` +
      `(${redirected.join(', ')}) — merged into the canonical summary "${summaryPath}" instead of ` +
      `creating duplicates, so adding this source again still updates the same page.`
    );
  }
  if (unplanned.length) {
    const shown = unplanned.slice(0, 5).join(', ');
    warnings.push(
      `The AI wrote ${unplanned.length} page${unplanned.length > 1 ? 's' : ''} that ` +
      `${unplanned.length > 1 ? 'were' : 'was'} not in its own plan ` +
      `(${shown}${unplanned.length > 5 ? ', …' : ''}). They were kept — check them in the Wiki tab and ` +
      `merge or delete any that duplicate an existing page.`
    );
  }
  return { pages: out, warnings };
}

/**
 * Keep only the pages a Phase 2 batch was ASKED for (v3.84.0).
 *
 * THE DEFECT THIS CLOSES (a user's Flash-Lite 2.5 ingest, reproduced live on
 * a 40,939-char source): every batch prompt lists ALL planned pages (the
 * "PAGES BEING CREATED IN THIS SAME INGEST" block, which must stay in the
 * byte-stable prefix), and the model answered 4 of 5 batches with EVERY
 * planned page — the summary included — although the suffix says "EXACTLY
 * these wiki pages (no others)". Nothing filtered the reply, so
 * reconcileGeneratedPages folded five independently written summaries into
 * one and mergeWikiPage unioned their Key Takeaways: 33 bullets for ~6 real
 * points, and on a real wiki 935 takeaways from ONE ingest. Every other page
 * was paid for up to five times and all but the last copy thrown away.
 *
 * Rules, per returned page:
 *   • requested by THIS batch                       → kept.
 *   • a summaries/ page, this batch was asked for
 *     the summary                                   → kept (reconcile pins a
 *                                                     stray path to canonical).
 *   • a summaries/ page, this batch was NOT asked   → deferred.
 *   • planned for ANOTHER batch                     → deferred (its own batch
 *                                                     writes it).
 *   • in NO batch (unplanned) or malformed          → kept, unchanged: today's
 *                                                     handling (reconcile warns).
 *
 * "Deferred" is not "discarded": the caller holds the first usable deferred
 * copy per path as a RESERVE and uses it only if the owning batch produced
 * nothing for that page, or only a stub — so the filter can never turn "page
 * written from a stray copy" into "page missing".
 *
 * NO USER-VISIBLE WARNING for deferred copies, deliberately. The warn-on-drop
 * rule (CLAUDE.md, Ingest) is about losing what the model produced; a deferred
 * copy is an unrequested REWRITE of a page that IS written (by the batch that
 * was asked), and keeping it is precisely the pile-up defect. Before this fix
 * the same cross-batch copies of entity/concept pages were already discarded
 * silently by ingestFile's keep-last dedup (reconcileGeneratedPages documents
 * why warning on that chatter would bury real signals). The user cannot act on
 * "the model wrote pages it was not asked for", so it goes to stderr only.
 *
 * Pure and deterministic. Paths compare .md-normalised (withMdExtension).
 *
 * @returns {{kept: Array, deferred: Array<{key: string, page: object}>}}
 */
export function filterBatchReply(pages, { requestedPaths = [], plannedPaths = [], summaryPath = null } = {}) {
  const list = Array.isArray(pages) ? pages : [];
  const requested = new Set((requestedPaths || []).filter(p => typeof p === 'string' && p).map(withMdExtension));
  const planned = new Set((plannedPaths || []).filter(p => typeof p === 'string' && p).map(withMdExtension));
  const canonicalSummary = typeof summaryPath === 'string' && summaryPath ? withMdExtension(summaryPath) : null;
  const askedForSummary = [...requested].some(p => p.startsWith('summaries/'));
  const kept = [];
  const deferred = [];
  for (const page of list) {
    if (!page || typeof page !== 'object' || typeof page.path !== 'string' || !page.path) {
      kept.push(page);            // reconcile reports "no path" — unchanged
      continue;
    }
    const norm = withMdExtension(page.path);
    if (requested.has(norm)) { kept.push(page); continue; }
    if (norm.startsWith('summaries/')) {
      if (askedForSummary) kept.push(page);
      else deferred.push({ key: canonicalSummary || norm, page });
      continue;
    }
    if (planned.has(norm)) { deferred.push({ key: norm, page }); continue; }
    kept.push(page);              // unplanned — reconcile keeps it, with a warning
  }
  return { kept, deferred };
}

// ── Single-pass prompt (small documents) ─────────────────────────────────────

/**
 * Single-pass prompt (documents under MULTI_PHASE_INPUT_THRESHOLD).
 *
 * See the note on buildOutlinePrompt: removing index.md from this prompt was
 * implemented and then deferred for the same reason. Byte-identical to v3.0.15.
 */
function buildPrompt(today, index, existingFiles, originalName, text, strict, isOverwrite = false, summaryPath = null, existingFacts = '') {
  const conciseness = strict
    ? 'CRITICAL: Maximum 3 bullet points per page. No prose. The shorter the better.'
    : 'Keep each page concise — 3 to 8 bullet points or sentences max. No long prose.';

  const overwriteNote = isOverwrite
    ? 'NOTE: This document has been ingested before. Update any existing wiki pages with new or changed information rather than duplicating content. Merge carefully.'
    : '';

  const label = existingFiles?.label || '';
  const entityFileList = existingFiles.entities.length
    ? existingFiles.entities.map(f => `  entities/${f}`).join('\n')
    : '  (none yet)';
  const conceptFileList = existingFiles.concepts.length
    ? existingFiles.concepts.map(f => `  concepts/${f}`).join('\n')
    : '  (none yet)';

  // Label sits directly above the brain's page lists/index and above existingFacts (below our instructions, never on the user's source) so agent-written text cannot steer page writing.
  return `Today's date: ${today}
${overwriteNote ? '\n' + overwriteNote : ''}
EXISTING WIKI FILES — reuse these exact filenames for known entities/concepts.
Do NOT invent variants (e.g. if "lumina-ai.md" exists, do NOT create "lumina.md" or "lumina-ai-platform.md").
Only create a new file for a genuinely new entity/concept not already in these lists.

${label}Existing entity files:
${entityFileList}

Existing concept files:
${conceptFileList}

Current wiki index:
${indexForPrompt(index, text).text || '(empty — this is the first ingest)'}

--- SOURCE DOCUMENT: ${originalName} ---
${text}
--- END SOURCE DOCUMENT ---

Your task:

REQUIRED COVERAGE — your output MUST include ALL of the following:

1. EXACTLY ONE summary page at this exact path: "${summaryPath}"
   Do NOT invent a different summaries/ path. This is the canonical slug for
   this source — re-ingesting the same file must land on the same summary.

2. ORIGINATOR entity page(s) for the author(s), speaker(s), creator(s), or
   primary subject(s) of this source. If the source is an article, the author
   is an entity. If it's a talk, the speaker is an entity. If it's a company
   announcement, the company is an entity. NEVER omit the originator.
${ANNOUNCED_PRODUCT_RULE}

3. SUBSTANTIVE entities — people, tools, companies, frameworks, datasets,
   projects, countries, or organizations that the source discusses with
   enough substance to deserve their own page. Skip names that are only
   mentioned in passing (e.g. one-off URL, fleeting reference).

4. SUBSTANTIVE concepts — key ideas, techniques, principles, or methodologies
   the source actually develops or argues about. Skip ideas that are only
   name-dropped.

5. CONSOLIDATION RULE: when the source presents 3 or more closely related
   sub-ideas under one umbrella topic, create ONE parent concept page that
   covers the umbrella (with bullets summarising each sub-idea), rather than
   creating 3+ sibling concept pages. Sibling pages should only exist when
   each sub-idea is independently substantial and deserves its own page.

6. BUDGET: for a single source, plan around 5–30 pages total (summary +
   entities + concepts). Going above 40 indicates the page list is too
   fine-grained — apply the consolidation rule.

7. Add cross-references between related pages using [[page-name]] syntax.
   Link ONLY to a page you return in this reply or a file listed under EXISTING
   WIKI FILES above. A sub-idea you consolidated into a parent page (rule 5) has
   no page of its own: write its name as plain text, never as a [[link]].

8. DO NOT touch index.md — the application maintains it after this call.

${conciseness}
${keyFactsGate(text) ? `\n${strict ? KEY_FACTS_RULE_STRICT : KEY_FACTS_RULE}\n` : ''}${existingFacts ? `\n${label}${existingFacts}\n` : ''}
Page body rules:
- Do NOT include YAML frontmatter (--- blocks) — it is added automatically after generation.
- Entity pages: include a "Type: <entity-type>" line and a "Tags: tag1, tag2" line in the body.
- Concept and summary pages: include a "Tags: tag1, tag2" line in the body.
- Links: always write [[page-name]] — NEVER use folder prefix (write [[rag]] not [[concepts/rag]]).
- LINK ACCURACY: Use the EXACT slug from existing filenames when linking. If the entity file is iea.md, write [[iea]], NOT [[international-energy-agency]]. If the summary is the-energy-and-water-footprint-of-generative-ai.md, link as [[summaries/the-energy-and-water-footprint-of-generative-ai]], not a shortened form.

CRITICAL — Valid folder prefixes for page paths:
  • summaries/  — exactly one summary page (path is fixed above)
  • entities/   — every person, tool, company, framework, dataset, project, country, organization
  • concepts/   — every idea, technique, principle, methodology
NEVER use any other folder (e.g. "people/", "tools/", "frameworks/" are INVALID).
Every path MUST start with one of the three prefixes above.

CROSS-FOLDER RULE: If a file already exists in entities/, do NOT create a concepts/ file with the same or similar name, and vice versa. Companies (Google, Microsoft), organizations (IEA), and countries (Chile, Japan) are ALWAYS entities, never concepts.

Each "page.summary" is a 1-line description that will be added to the index.
Keep each summary under 160 characters.

Return ONLY valid JSON in this exact shape (no markdown fences, no commentary,
no index.md content — the app maintains the index itself):
{
  "title": "human-readable title of this source",
  "pages": [
    { "path": "${summaryPath}", "content": "...", "summary": "1-line description for the index" },
    { "path": "entities/some-author.md", "content": "...", "summary": "1-line description" },
    { "path": "concepts/some-concept.md", "content": "...", "summary": "1-line description" }
  ]
}`;
}

/**
 * Collapse repeated same-class warnings into one counted entry (v3.0.17).
 *
 * WHY THIS EXISTS. A live re-run on a mature articles-scale domain produced 75
 * warnings, 58 of which were the SAME sentence with a different page path:
 * `Page path "X" was missing the .md extension — wrote it as "X.md"`. That is
 * 77% of the report saying one thing, and it buried the entries that actually
 * needed attention — one stub page, one stray summary, five rewritten pages.
 *
 * Note what it is NOT: those 58 pages were being SILENTLY DROPPED before
 * v3.0.16. The fix is doing enormous work and stays exactly as it is. This is
 * purely about how it is reported.
 *
 * WHY AT EMISSION, NOT AT RENDER. `warnings[]` feeds three consumers — the
 * result panel, the SSE `done` payload, and the domain's log.md. Collapsing it
 * in the frontend would leave the permanent log just as noisy, and the log is
 * where anyone diagnosing a past ingest looks first. So it happens here, once,
 * before any consumer sees the array.
 *
 * THRESHOLD = 3, deliberately. At one or two occurrences the specific path IS
 * the most useful thing and costs at most two lines; from three the class
 * starts to drown the report while the individual paths add little, because
 * they are all the same class and the per-page detail already exists in the
 * change records. Three is also the house notion of "this is a pattern, not an
 * incident" — validateOutline's trunk-page detector fires at >= 3 siblings for
 * the same reason.
 *
 * WHAT IS AGGREGATED. Only classes that scale PER PAGE or PER BATCH, i.e. the
 * ones that can reach dozens on one ingest. Deliberately NOT aggregated:
 * "Keeping both" near-duplicate notices and trunk-page injections. Each of those
 * names a specific pair or cluster the user has to make a decision about, they
 * are pre-existing wordings the maintainer reads regularly, and neither was
 * part of the reported problem — collapsing them would trade real signal for
 * tidiness.
 *
 * BUCKET PRESERVATION. classifyIngestEntry in src/public/app.js buckets by
 * substring, so each aggregate below deliberately keeps (or deliberately
 * avoids) the trigger its members carried: the stub aggregate keeps "stub
 * page", the rewritten-pages aggregate keeps "briefer than the rest", and the
 * .md aggregate carries none of them because nothing was lost and there is
 * nothing for the user to do. Guarded in test-ingest-prompt-slimming.js.
 *
 * Pure and order-stable: an aggregate replaces its group AT THE POSITION OF THE
 * FIRST MEMBER, so the report keeps its chronological shape. Non-string and
 * unmatched entries pass through untouched.
 */
export const WARNING_AGGREGATION_THRESHOLD = 3;

const MAX_WARNING_EXAMPLES = 3;

/** A page by its name alone, so another folder or spelling of it is the same page. A source has one summary. */
const pageNameKey = (p) => (p.startsWith('summaries/') ? 'summaries/'
  : path.basename(withMdExtension(p)).toLowerCase().replace(/[\s_-]+/g, ''));

/** `a, b, c, …and 55 more` — never an unbounded list. */
function renderExamples(items, max = MAX_WARNING_EXAMPLES) {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  return shown.join(', ') + (rest > 0 ? `, …and ${rest} more` : '');
}

/**
 * One entry per aggregatable class. `match` must capture the per-occurrence
 * detail used as an example in group 1 (or capture nothing, for classes whose
 * text is identical every time).
 */
const AGGREGATABLE_WARNINGS = [
  {
    id: 'missing-md',
    // Emitted by writePage in files.js and surfaced through its onWarn.
    match: /^Page path "(.+?)" was missing the \.md extension/,
    render: (n, ex) =>
      `${n} page paths came back from the AI without the ".md" extension and were written correctly ` +
      `(${renderExamples(ex)}). This is an AI formatting slip, not a problem with your knowledge — ` +
      `nothing was lost, and every page is listed in the change list above.`,
  },
  {
    id: 'concise-rewrite',
    match: /^The AI's first attempt at "(.+?)" came back unusable/,
    render: (n, ex) =>
      `${n} pages had to be rewritten more briefly: the AI's first attempt at each came back unusable, ` +
      `so The Curator asked for a shorter version and saved that instead (${renderExamples(ex)}). ` +
      `These are real content, but they are briefer than the rest — open them in the Wiki tab and ` +
      `add to any that reads too thin.`,
  },
  {
    id: 'stub-page',
    match: /^Stub page created for "(.+?)"/,
    render: (n, ex) =>
      `${n} stub pages were created because the AI could not generate content for them ` +
      `(${renderExamples(ex)}). These are placeholders, not real pages — adding this source again fills them in.`,
  },
  {
    id: 'nothing-new',
    match: /^Page "(.+?)" already has text, and the AI wrote nothing for it/,
    render: (n, ex) =>
      `${n} pages that already have text got nothing new from this source, because the AI wrote nothing for them ` +
      `(${renderExamples(ex)}). They were left as they are. Another AI model may add what this one did not.`,
  },
  {
    id: 'batch-overflow',
    match: /^Batch \d+ of \d+ was too large for the AI's output limit/,
    render: (n) =>
      `${n} content batches were too large for the AI's output limit — those pages were written one at a ` +
      `time instead. Nothing was lost; adding the source just took longer than usual.`,
  },
  {
    id: 'variant-redirect',
    // Emitted by writePage (files.js) Pass A/B through its onWarn (v3.81.0).
    // The aggregate keeps "redirected to canonical" → the Auto-fixed bucket.
    match: /^Page "(.+?)" is a spelling variant of (?:the existing )?"/,
    render: (n, ex) =>
      `${n} pages came back under a spelling variant of a page you already have (${renderExamples(ex)}) — ` +
      `each was redirected to canonical: the existing page, where its content merged. Nothing was lost.`,
  },
  {
    id: 'cross-folder',
    // Emitted by writePage (files.js) step 3b through its onWarn (v3.81.0).
    match: /^Page "(.+?)" already exists in the other folder as "/,
    render: (n, ex) =>
      `${n} pages were written to entities/ or concepts/ while a page of the same name already existed in ` +
      `the other folder (${renderExamples(ex)}) — each was redirected to canonical: the existing page, which keeps ` +
      `its folder, and its content merged there. Nothing was lost; if one belongs in the other folder, move it by hand.`,
  },
  {
    id: 'reworded',
    // Emitted by writePage on exact-name reuse: new wording that repeats the page.
    match: /^Page "(.+?)": \d+ passages? not added, because (?:it|they) looked mostly like/,
    render: (n, ex) =>
      `On ${n} pages (${renderExamples(ex)}), some new wording was not added because it looked mostly like what the page ` +
      `already says. What each page held is untouched. A real new point can be among what was left out: compare the source with the page.`,
  },
  {
    id: 'no-path',
    match: /^The AI returned a page with no path/,
    render: (n) =>
      `${n} pages came back from the AI with no file path, so they could not be written. That content ` +
      `did not make it into the wiki — add this source again, and check the result for gaps.`,
  },
];

/**
 * @param {string[]} warnings
 * @param {number} [threshold]
 * @returns {string[]} a new array; the input is never mutated.
 */
export function aggregateWarnings(warnings, threshold = WARNING_AGGREGATION_THRESHOLD) {
  const list = Array.isArray(warnings) ? warnings : [];
  const min = Number.isFinite(threshold) && threshold > 1 ? threshold : WARNING_AGGREGATION_THRESHOLD;

  // Pass 1 — classify every entry and collect each class's examples.
  const classOf = new Array(list.length).fill(null);
  const groups = new Map();   // id → {rule, examples: string[], count: number}
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    if (typeof w !== 'string') continue;
    for (const rule of AGGREGATABLE_WARNINGS) {
      const m = rule.match.exec(w);
      if (!m) continue;
      classOf[i] = rule.id;
      let g = groups.get(rule.id);
      if (!g) { g = { rule, examples: [], count: 0 }; groups.set(rule.id, g); }
      g.count++;
      if (m[1]) g.examples.push(m[1]);
      break;
    }
  }

  // Pass 2 — emit, replacing each over-threshold group at its first member.
  const out = [];
  const emitted = new Set();
  for (let i = 0; i < list.length; i++) {
    const id = classOf[i];
    const g = id ? groups.get(id) : null;
    if (!g || g.count < min) { out.push(list[i]); continue; }
    if (emitted.has(id)) continue;                 // fold away the rest
    emitted.add(id);
    try { out.push(g.rule.render(g.count, g.examples)); }
    catch { out.push(list[i]); }                   // a broken renderer must never eat the warning
  }
  return out;
}

// ── Multi-phase ingest (large documents) ─────────────────────────────────────

// Smaller batches produce shorter JSON responses, dramatically reducing parse
// failures from accumulated unescaped quotes in dense documents.
const BATCH_SIZE = 4;

// Output-token budgets for the multi-phase calls.
// All three stay well under Claude Haiku's 64000 cap AND under the ~21333
// streaming-guard threshold concerns for the smaller ones. The page-by-page
// fallback budget was raised from 4096 → 8192 (v3.0.1-beta.15) so a dense
// single page is far less likely to truncate into a stub.
//
// ⚠ DO NOT LOWER MULTI_PHASE_OUTLINE_TOKENS ON A PROXY MEASUREMENT. ⚠
//
// v3.0.17 investigated the "Phase 1 hangs, then warns about the output limit"
// report and established one thing firmly and one thing NOT firmly. Both are
// recorded here because the second is what stopped this constant from moving.
//
// ESTABLISHED — the overflow is RUNAWAY GENERATION, not legitimate volume.
// Measured over 180 real ingest log entries in this repo's own domains:
//
//   the outlines that actually OVERFLOWED 24576 ... 44 and 53 pages
//                                                    ≈ 7,700 / 8,800 chars
//                                                    ≈ 9–10% of this budget
//   outlines that SUCCEEDED under the same cap ..... 370, 328, 316, 304, 297,
//                                                    283, 269, 265 pages
//
// Read that twice. A 44-page outline blew a cap that a 370-page outline cleared.
// Overflow correlates with page count not at all, with index size not at all
// (the domain with the LARGEST index had ZERO overflows in 15 ingests), and with
// source length not at all. It correlates with SOURCE CHARACTER: 6 of 7
// overflows in one domain are highly repetitive "engagement session" logs — the
// classic degeneration trigger, the same mechanism documented for compile.js in
// v3.0.1-beta.25. So RAISING this budget is also pointless: it would let the
// runaway burn longer for no benefit, and Anthropic would clamp it anyway at
// ANTHROPIC_MAX_OUTPUT_TOKENS.
//
// NOT ESTABLISHED — how big the largest LEGITIMATE outline actually is.
// A first pass at this lowered the budget to 16384. That was WRONG, and the
// error is worth recording so it is not repeated. It sized entries at ~73 chars
// by joining the page paths in log.md to the descriptions in index.md — but the
// index.md row is `| Page | Type | Summary |` and the parser captured the TYPE
// column, so every entry was measured as `"summary": "entity"`. Corrected
// against the real Summary column (n=2,047: mean 112.5 chars, median 113,
// p90 160, p99 191), an outline entry is ~176 chars, not ~73.
//
// Re-derived, the largest real outline — 370 pages — is 65,001 chars, and the
// token count depends entirely on a chars/token ratio we cannot measure offline:
//
//   @2.5 c/tok → 26,000 tok      @3.5 c/tok → 18,572 tok
//   @3.0 c/tok → 21,667 tok      @4.0 c/tok → 16,250 tok
//
// Two bounds pin it. (a) That ingest SUCCEEDED under a 24576 cap, so its true
// size is ≤ 24,576, which forces the effective ratio ≥ 2.64 for this payload.
// (b) 4.0 is an optimistic ceiling — it is the ratio for plain English, and an
// outline is ~1/3 hyphenated slug, which BPE fragments far more finely. A
// component estimate (JSON punctuation ~3.4, slug path ~2.5, prose summary ~4.0,
// weighted by their real char shares) gives ~3.53 c/tok ⇒ ≈18,400 tokens.
//
// So the largest real outline sits somewhere in 16,250–24,576 tokens, best
// estimate ~18,400. A 16384 budget is at the BOTTOM of that interval; 20480
// clears the point estimate by only 1.11x and cannot be shown to clear the
// interval at all. The upside of lowering — a shorter stall on the ~6% of
// ingests that run away — is not worth converting the largest, most expensive
// ingests a user runs into a forced double call, which is the exact harm this
// release exists to remove.
//
// 24576 is therefore kept, because it is the only value the data actually
// supports: it is the one budget the largest observed outline is KNOWN to fit
// under. To move it, stop using proxies — reportOutlineUsage() below now logs
// Phase 1's REAL output-token count against the budget on every ingest (v3.0.16
// gave us opts.onUsage; this is the first use of it for sizing). Collect that
// across a few large ingests on both providers and size this from measurement.
//
// The other two budgets are correctly sized and were deliberately LEFT ALONE.
// Over the 5,019 pages on disk, a batch of 4 at the p99 page size is ≈7.8k
// output tokens against 16384 (~2x headroom) and a single page at p99 is ≈2.0k
// against 8192 (~4x). Unlike Phase 1 those are content calls whose output
// legitimately scales with the source.
const MULTI_PHASE_OUTLINE_TOKENS     = 24576;
const MULTI_PHASE_BATCH_TOKENS       = 16384;
const MULTI_PHASE_SINGLE_PAGE_TOKENS = 8192;

/**
 * Brevity directive appended to a Phase 2 SINGLE-PAGE prompt after that page has
 * already failed once (v3.0.17).
 *
 * Before this, a single page that overflowed its 8,192-token budget — or came
 * back unparseable — went straight to `stubPageContent`: a visible placeholder
 * the user must notice and re-ingest to fix. But a page that overruns 8,192
 * tokens for a body the prompt asks to be "3–8 concise bullet points" has not
 * failed for lack of capability; it over-generated. Telling it to be brief
 * targets that directly, at the cost of ONE extra call on a path that was
 * already about to ship a defect.
 *
 * DESIGN CONSTRAINTS, all load-bearing:
 *   • It is appended to the prompt's SUFFIX, never the prefix, so the
 *     cache breakpoint set by buildBatchPromptParts stays byte-stable.
 *   • It fires only after a recoverable failure (output-token-limit or parse).
 *     A fatal generateText error still re-throws before this is reached, so an
 *     outage cannot be burned on retries or degraded into stubs.
 *   • If it fails too, the stub is written exactly as before.
 *
 * ONE narrow regression, accepted knowingly: this adds a provider call, and a
 * non-token-limit error on it re-throws (required — see the gate above). So a
 * 429/503 that lands in the window between the first attempt and this retry now
 * aborts an ingest that previously would have finished with a stub page. That is
 * the correct trade under the standing invariant — an outage must surface as an
 * outage rather than as a wiki full of placeholders — but the outcome is NOT
 * unconditionally "never worse", and the earlier version of this comment was
 * wrong to say so.
 */
const CONCISE_PAGE_DIRECTIVE = `

IMPORTANT — BE BRIEF. A previous attempt at this page ran past the response length limit.
1. Write a SHORT page: at most 8 bullet points and at most 150 words of body text in total.
2. Keep the "summary" value under 160 characters.
3. Do not repeat yourself. Do not restate the source document.
4. Return ONLY the JSON object — no markdown fences, no commentary before or after.`;

/**
 * True when an LLM error is an output-token-limit (the model truncated its
 * response). These are RECOVERABLE by re-running the work at a smaller scope
 * (page-by-page / a more concise outline). Every OTHER generateText error —
 * rate limit (429), service overload (503), auth, network — is fatal here:
 * llm.js has already exhausted its own retry/backoff before throwing, so
 * re-issuing the same call page-by-page would just fail again and silently
 * degrade real content into stub pages. Those must propagate so the user sees
 * the genuine error instead of a wiki full of stubs. (v3.0.1-beta.15 audit fix.)
 */
export function isOutputTokenLimit(err) {
  return /output token limit/i.test((err && err.message) || '');
}

/**
 * ── CANCELLATION AND THE THREE RECOVERY LADDERS (v3.3.x) ─────────────────────
 *
 * This module contains three ladders that deliberately CATCH an LLM error and
 * degrade instead of failing:
 *
 *   1. Phase 1 outline  — retry once with a stricter/shorter-plan prompt
 *   2. Phase 2          — batch -> page-by-page -> concise retry -> STUB PAGE
 *   3. single-pass      — fall through to multi-phase
 *
 * Every one of them issues MORE LLM calls. So if a user's cancellation were
 * caught by any of them it would be "recovered": the ingest would keep
 * spending the user's API budget and would end up writing stub pages — the
 * exact opposite of cancelling. That is the trap this guard exists for, and it
 * is the same shape as the v3.0.1-beta.15 audit fix, which had to stop a
 * genuine 503/auth/network error from silently degrading into stubs.
 *
 * RULE: every catch in this file that can see an LLM error re-throws an abort
 * FIRST, before any recovery logic runs. The `isOutputTokenLimit` gate already
 * happens to let an abort through (the message shares no substring with it) —
 * the explicit check is here so the property survives a reworded abort message
 * or a widened recovery gate, both of which are one edit away.
 */
function throwIfCancelled(signal) {
  if (signal && signal.aborted) throw makeAbortError();
}

/**
 * Accumulate real token usage across every LLM call an ingest makes.
 *
 * `generateText` returns a bare string (18 call sites depend on that), so spend
 * arrives out-of-band through `opts.onUsage` — fired once per COMPLETED provider
 * call, retries and fallback-chain rungs included. That means the totals here
 * are what was actually BILLED, not just what the successful call cost.
 *
 * The callback never throws (llm.js also guards it) and never affects the
 * ingest's outcome.
 *
 * `forward` (optional, additive) is a CALLER-SUPPLIED observer that receives
 * the same per-call payload. It exists because `ingestFile`'s totals are only
 * READABLE ON THE SUCCESS RETURN: when an ingest is cancelled or throws, every
 * completed provider call it already paid for is lost with the accumulator, so
 * the batch queue attributed $0 to a cancelled item while reporting the batch
 * total as MEASURED. A caller that needs partial spend has to watch the calls
 * as they land, not wait for a return value that will never come.
 *
 * Guarded the same way llm.js guards `onUsage`: a throwing observer is logged
 * and swallowed. Bookkeeping must never be able to fail an ingest.
 */
export function makeUsageAccumulator(forward = null) {
  // Field semantics are the provider-neutral convention documented on
  // normalizeGeminiUsage in llm.js: inputTokens EXCLUDES cached tokens on BOTH
  // providers, so `inputTokens + cachedReadTokens + cacheWriteTokens` is the
  // total prompt size and a cost calculation never branches on provider.
  //
  // `aboveTier` (2026-10-08) is the TIER SPLIT a tiered-price model needs: the
  // tokens of the calls whose OWN prompt crossed their model's price threshold
  // (llm.js isAboveTierCall), classified one call at a time as they land —
  // the only moment a call's prompt size is still known. The four totals above
  // it are unchanged and still hold EVERYTHING; `priceUsageUsd` prices
  // `totals − aboveTier` at the lower tier and `aboveTier` at the upper one.
  // A total WITHOUT this field is priced entirely at the upper tier, so a
  // future accumulator that forgets it over-states the bill, never under.
  const totals = {
    calls: 0, inputTokens: 0, outputTokens: 0,
    cachedReadTokens: 0, cacheWriteTokens: 0,
    provider: null, model: null,
    aboveTier: { calls: 0, inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cacheWriteTokens: 0 },
  };
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    totals,
    onUsage(u) {
      const r = u && typeof u === 'object' ? u : {};
      totals.calls++;
      totals.inputTokens      += num(r.inputTokens);
      totals.outputTokens     += num(r.outputTokens);
      totals.cachedReadTokens += num(r.cachedReadTokens);
      totals.cacheWriteTokens += num(r.cacheWriteTokens);
      let crossed = false;
      try { crossed = isAboveTierCall(r.model, r); } catch { crossed = false; }
      if (crossed) {
        const a = totals.aboveTier;
        a.calls++;
        a.inputTokens      += num(r.inputTokens);
        a.outputTokens     += num(r.outputTokens);
        a.cachedReadTokens += num(r.cachedReadTokens);
        a.cacheWriteTokens += num(r.cacheWriteTokens);
      }
      if (r.provider) totals.provider = r.provider;
      if (r.model)    totals.model = r.model;
      // Per-model subtotals: when more than one model answered (a fallback rung, or
      // the follow-up retry on another model), `priceUsageTotalsUsd` prices each
      // model's tokens at that model's own rates instead of all at the last one's.
      if (r.model) {
        if (!totals.byModel) totals.byModel = {};
        const m = totals.byModel[r.model] || (totals.byModel[r.model] = {
          provider: r.provider || null, calls: 0, inputTokens: 0, outputTokens: 0,
          cachedReadTokens: 0, cacheWriteTokens: 0,
          aboveTier: { calls: 0, inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cacheWriteTokens: 0 },
        });
        m.calls++;
        m.inputTokens      += num(r.inputTokens);
        m.outputTokens     += num(r.outputTokens);
        m.cachedReadTokens += num(r.cachedReadTokens);
        m.cacheWriteTokens += num(r.cacheWriteTokens);
        if (crossed) {
          m.aboveTier.calls++;
          m.aboveTier.inputTokens      += num(r.inputTokens);
          m.aboveTier.outputTokens     += num(r.outputTokens);
          m.aboveTier.cachedReadTokens += num(r.cachedReadTokens);
          m.aboveTier.cacheWriteTokens += num(r.cacheWriteTokens);
        }
      }
      if (typeof forward === 'function') {
        try { forward(u); }
        catch (err) { console.error(`[ingest] usage forward callback threw (ignored): ${err && err.message}`); }
      }
    },
  };
}

/**
 * Parse one Phase 2 page-generation response into a usable `pages` array, or
 * null if there is nothing usable in it (v3.0.17). Never throws.
 *
 * "Usable" is deliberately strict — a NON-EMPTY ARRAY, nothing else:
 *
 *   • `null` raw (the call threw a recoverable error) → null.
 *   • unparseable JSON → null.
 *   • `pages` missing / not an array → null. The previous code accepted any
 *     truthy value and then did `push(...pages)`, which throws a TypeError on a
 *     non-iterable object and takes the entire ingest down with it.
 *   • `pages: []` → null. This is the important one: an empty array is truthy,
 *     so it used to be accepted as success and the planned page was written
 *     nowhere, with no warning — a silent drop of content the user paid for.
 *     reconcileGeneratedPages cannot catch it either; it reconciles the pages
 *     that ARE returned and has no notion of one that never arrived. Returning
 *     null routes it to the concise retry and, failing that, to a stub the user
 *     can actually see.
 *   • an array with NO usable entry — `[1, 2, 3]`, `[{content: '…'}]`, `[null]`
 *     → null. A non-empty check alone let these through, and downstream they hit
 *     reconcileGeneratedPages' generic "The AI returned a page with no path"
 *     warning, which drops the content, names no page, and renders as blue ℹ
 *     Info. That is a silent-ish drop wearing a different hat. One usable entry
 *     is enough to proceed (the rest still get that warning, which is the
 *     correct partial-failure behaviour); zero usable entries means the response
 *     is junk, so it goes to the retry and then to a stub the user can see.
 *
 * Exported for offline testing via __testing.
 */
function extractPageArray(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let parsed;
  try { parsed = parseJSON(raw); }
  catch { return null; }
  return usablePageArray(parsed);
}

/**
 * The shape gate itself, over an ALREADY-PARSED response (v3.0.17).
 *
 * Split out of extractPageArray because Phase 1 needs the same judgement on a
 * value it parsed itself. Returns the `pages` array, or null if the response
 * cannot be used.
 *
 * The "at least one entry with a path" rule matters because `parseJSON` is
 * lenient by design — it falls back to jsonrepair, which happily turns the bare
 * text `not json at all` into the STRING "not json at all". That is truthy, so
 * a plain `if (!parsed)` check treats total garbage as a successful response.
 * Arrays are NOT filtered here: partial junk is reported entry by entry
 * downstream, and this gate only rejects a wholly unusable response.
 */
function usablePageArray(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  const pages = parsed.pages;
  if (!Array.isArray(pages) || pages.length === 0) return null;
  const usable = pages.some(p => p && typeof p === 'object' && !Array.isArray(p)
    && typeof p.path === 'string' && p.path.trim() !== '');
  return usable ? pages : null;
}

/**
 * Wrap an ingest-wide `onUsage` so ONE call's spend can also be observed
 * separately, without perturbing the running total (v3.0.17).
 *
 * This exists to end an argument with evidence. The Phase 1 output budget
 * (MULTI_PHASE_OUTLINE_TOKENS) has only ever been sized from proxies — page
 * counts in log.md, description lengths in index.md — and the first attempt at
 * re-sizing it from those proxies was wrong by 2.4x because one of them was
 * being read from the wrong table column. v3.0.16 added real per-call token
 * reporting; this is the first use of it for sizing, so the NEXT person to
 * touch that constant can read the actual number off a real ingest instead of
 * estimating it.
 *
 * `generateText` may make several provider calls for one logical call (retries,
 * fallback-chain rungs), and onUsage fires once per COMPLETED call, so the
 * totals here are what was BILLED for this step — which is the number that
 * matters for both sizing and cost.
 *
 * Contract, inherited from the v3.0.4 onWarn rule: observability must never
 * affect correctness. The wrapper forwards to the outer callback first and
 * cannot throw, so a broken probe can never fail an ingest.
 */
function makeCallUsageProbe(outerOnUsage) {
  const totals = { calls: 0, inputTokens: 0, outputTokens: 0 };
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    totals,
    onUsage(u) {
      // Forward FIRST: the ingest-wide accumulator is the billing record and
      // must be fed even if this probe's own bookkeeping somehow fails.
      if (typeof outerOnUsage === 'function') {
        try { outerOnUsage(u); } catch { /* llm.js also guards; never propagate */ }
      }
      try {
        const r = u && typeof u === 'object' ? u : {};
        totals.calls++;
        totals.inputTokens  += num(r.inputTokens);
        totals.outputTokens += num(r.outputTokens);
      } catch { /* unreachable, but observability must not throw */ }
    },
  };
}

/**
 * Log what Phase 1 actually cost against its budget. stderr only — this module
 * is imported by the MCP child process, which reserves stdout for JSON-RPC
 * frames (v2.5.2).
 *
 * On a healthy ingest this reads like `370 pages, 18,412 output tokens of
 * 24,576 (74.9% of budget)`. On a runaway it reads ~100% of budget for a
 * handful of pages — which is the whole "overflow is generation, not volume"
 * claim, stated as a measurement rather than an inference.
 */
function reportOutlineUsage(label, totals, pageCount) {
  const t = totals || {};
  const out = typeof t.outputTokens === 'number' ? t.outputTokens : 0;
  const pct = MULTI_PHASE_OUTLINE_TOKENS > 0
    ? ((out / MULTI_PHASE_OUTLINE_TOKENS) * 100).toFixed(1)
    : '?';
  const pages = typeof pageCount === 'number' ? `${pageCount} pages, ` : '';
  console.error(
    `[ingest] Phase 1 ${label}: ${pages}${out.toLocaleString()} output tokens ` +
    `of ${MULTI_PHASE_OUTLINE_TOKENS.toLocaleString()} (${pct}% of budget), ` +
    `${(t.inputTokens || 0).toLocaleString()} input, ${t.calls || 0} provider call(s).`
  );
}

/**
 * Build a clearly-marked stub page body used as a last-resort fallback when
 * the LLM cannot produce content for a planned page. The stub is rendered as
 * a visible warning so the user knows the page is a placeholder rather than
 * silently shipping near-empty content (v3.0.1-beta.1).
 */
function stubPageContent(pagePath, summary, originalName) {
  const slug = pagePath.replace(/^.*\//, '').replace(/\.md$/, '');
  // v3.84.0: a summary stub was tagged `type/concept` and carried no Source
  // line, so its frontmatter had no `source:` — the reader could not find the
  // original document, and the summary-shape check could not tell whose it was.
  const isSummary = pagePath.startsWith('summaries/');
  const type = pagePath.startsWith('entities/') ? 'entity' : isSummary ? 'summary' : 'concept';
  const sourceLine = isSummary ? `Source: ${originalName}\n` : '';
  return `# ${slug}

> ⚠ **Stub page — AI failed to write this on add.**
> The planned page summary is below. Add "${originalName}" again to fix this,
> or delete this file and add the source again if you want the slug recomputed.
> Planned: ${String(summary || '').replace(/\s+/g, ' ').trim() || '(no summary captured)'}

${sourceLine}Tags: stub, type/${type}
`;
}

/**
 * @param {object} existingFiles  FULL on-disk entity/concept filename lists —
 *   used by redirectSemanticDuplicates, which must never see a capped list.
 * @param {object} promptFiles    the same lists after capExistingFilesForPrompt,
 *   i.e. what is safe to embed in a prompt. On a small domain these are the
 *   same arrays and the rendered prompts are byte-identical to pre-v3.0.16.
 * @param {function|null} onUsage token-usage callback threaded to every call.
 */
/**
 * @param {function} llm  TEST-ONLY SEAM (v3.0.17), defaulting to the real
 *   generateText. Same pattern and same rationale as compile.js's
 *   `opts.generateText`: Phase 1's retry ladder and Phase 2's fallback ladder are
 *   pure orchestration over LLM responses, and both had defects that only show
 *   on the failure paths — a dead `acceptedOutlineUsage` assignment that made the
 *   sizing instrument report the FAILED attempt, and an unguarded batch response
 *   that could silently drop four planned pages. Neither is reachable from a
 *   source-level assertion, and neither should need a paid API call to test.
 *   This function touches no filesystem, so injecting the LLM makes the whole
 *   multi-phase orchestration testable offline. Production callers pass nothing.
 */
async function ingestMultiPhase(...args) {
  const { outline, usage } = await planPages(...args);
  return writePlannedPages(outline, usage, ...args);
}

/** Phase 1 of a multi-phase ingest: the page plan. Same arguments as ingestMultiPhase. */
async function planPages(schema, today, index, existingFiles, originalName, text, isOverwrite, progress, summaryPath, warnings, originatorHints = [], promptFiles = existingFiles, onUsage = null, llm = generateText, signal = null, narrate = null, updates = null) {
  // `narrate` is `{ startedAt, calls, otherInstances }` — see progressTail().
  // `updates` is `{ selection, block, note }` (existing-facts.js), only for a hard-data
  // source that updates existing pages; null leaves every prompt as it was.
  const factsNote = updates && updates.note ? updates.note : '';
  // Optional and defaulted, so every existing caller (including
  // scripts/test-ingest-prompt-slimming.js, which calls this positionally
  // through __testing) is byte-identical in behaviour without it.
  const tail = () => progressTail(narrate);
  // Cancellation checkpoints are placed immediately BEFORE each LLM call and at
  // the top of each batch, so a cancel costs at most one in-flight call rather
  // than the remaining 10-40 of a large multi-phase ingest.
  throwIfCancelled(signal);

  // Phase 1: outline
  // Diagnostics use console.error so this module is safe to import from the
  // MCP child process (which reserves stdout for JSON-RPC) — see v2.5.2.
  console.error('[ingest] Large document — using multi-phase mode. Phase 1: outline...');
  progress(12, 'Phase 1: planning wiki structure…');

  // v3.0.1-beta.7 + beta.15: retry once with a stricter, more concise prompt if
  // the first outline attempt FAILS for ANY reason. beta.7 only caught malformed
  // JSON (a parse error); but a max_tokens error throws from generateText BEFORE
  // parseJSON runs, so it used to escape uncaught and kill the ingest. Now the
  // generateText call is inside the try, so both failure modes recover the same
  // way. The retry adds a "plan FEWER, broader pages" instruction so a document
  // that planned too many pages produces a smaller outline that fits the budget.
  // The outline call and its parse are handled separately so a FATAL
  // generateText error (rate limit / overload / auth / network) propagates with
  // its real message instead of being re-cast as the misleading "malformed JSON
  // twice" error after a futile retry (v3.0.1-beta.15 audit fix). Only an
  // output-token-limit or a JSON parse failure triggers the stricter retry.
  let outline = null;
  let outlineRaw = null;
  let firstFailedOnTokenLimit = false;
  // v3.0.17: measure THIS call's real output tokens so MULTI_PHASE_OUTLINE_TOKENS
  // can be sized from data next release instead of from proxies. See the block
  // comment on that constant for why proxies were not good enough.
  const outlineProbe = makeCallUsageProbe(onUsage);
  try {
    outlineRaw = (await llm(
      schema,
      buildOutlinePrompt(today, index, promptFiles, originalName, text, isOverwrite, summaryPath, factsNote),
      MULTI_PHASE_OUTLINE_TOKENS,
      'json',
      // A retry wait is narrated with WHICH phase is waiting and for how long
      // the whole ingest has been running. llm.js's own text ("rate limited —
      // retrying in 60s… (attempt 2/3)") says nothing about where in the
      // ingest you are, which on a 25-batch run is the only thing that tells
      // a user whether to wait or cancel.
      (msg) => progress(12, `Phase 1 (page plan) — ${msg}${tail()}`, 'wait'),
      { onUsage: outlineProbe.onUsage, signal }
    )).trim();
  } catch (genErr) {
    if (isAbortError(genErr)) throw genErr;          // cancelled — never recover
    if (!isOutputTokenLimit(genErr)) throw genErr;   // fatal — surface it
    firstFailedOnTokenLimit = true;
  }
  // Reported unconditionally — the OVERFLOW case is the interesting one, and it
  // is reached via the catch above, so this must sit outside the try.
  reportOutlineUsage(firstFailedOnTokenLimit ? 'outline attempt 1 (OVERFLOWED)' : 'outline',
    outlineProbe.totals, null);
  // Tracks WHICH attempt produced the outline we actually use, so the
  // pages-vs-tokens datapoint below is paired with the right call.
  let acceptedOutlineUsage = outlineProbe.totals;
  // A response that parses but carries no usable page list must be treated as a
  // FAILURE, not a success (v3.0.17 — found by the fake-LLM suite).
  //
  // parseJSON is deliberately lenient: it falls back to jsonrepair, which turns
  // the bare text `not json at all` into the STRING "not json at all". That is
  // truthy, so the old `if (!outline)` check accepted it and skipped the retry
  // entirely. validateOutline then degraded it to a summary-only plan — so an
  // 80,000-character source could produce a wiki containing ONE page, when a
  // single retry would very likely have produced the real plan.
  //
  // `degenerateOutline` keeps whatever we got so the outcome can never be WORSE
  // than before: if the retry also fails to produce a usable plan, we fall back
  // to it at the end rather than failing the ingest outright.
  let degenerateOutline = null;
  if (outlineRaw !== null) {
    try { outline = parseJSON(outlineRaw); }
    catch { /* malformed JSON → stricter retry below */ }
    if (outline && !usablePageArray(outline)) { degenerateOutline = outline; outline = null; }
  }

  if (!outline) {
    console.warn(`[ingest] Phase 1 outline failed (${firstFailedOnTokenLimit ? 'output token limit' : 'parse'}). Retrying with stricter prompt...`);
    // NOTE: the user-facing warning is pushed AFTER the retry succeeds, not here.
    // It has to be, for two reasons: it reports the REAL number of provider calls
    // (retries and fallback-chain rungs mean "one extra call" is a guess), and if
    // the retry fails we throw, so a warning pushed here would never be seen.
    progress(13, `Phase 1 (page plan): retrying with a stricter prompt…${tail()}`, 'wait');
    throwIfCancelled(signal);

    const strictPrompt = buildOutlinePrompt(today, index, promptFiles, originalName, text, isOverwrite, summaryPath, factsNote)
      + '\n\nIMPORTANT — STRICT JSON REQUIREMENTS:\n'
      + '1. Return ONLY the JSON object. No markdown fences, no "```json" wrapper, no commentary before or after.\n'
      + '2. Inside "summary" string values: do NOT use double quotes. Use single quotes if you need quotation marks. Avoid backslashes and special characters.\n'
      + '3. Keep each "summary" under 120 characters to reduce the chance of malformed strings.\n'
      + '4. Plan FEWER, broader pages — prefer one parent concept over many tiny sibling pages — so the outline stays concise.\n'
      + '5. The response must parse with native JSON.parse on the first try.';

    let outlineRaw2 = null;
    const retryProbe = makeCallUsageProbe(onUsage);
    try {
      outlineRaw2 = (await llm(
        schema, strictPrompt, MULTI_PHASE_OUTLINE_TOKENS, 'json',
        (msg) => progress(13, `Phase 1 (page plan, retry) — ${msg}${tail()}`, 'wait'),
        { onUsage: retryProbe.onUsage, signal }
      )).trim();
    } catch (genErr2) {
      if (isAbortError(genErr2)) throw genErr2;          // cancelled — never recover
      if (!isOutputTokenLimit(genErr2)) throw genErr2;   // fatal — surface it
      // token-limit on the retry too → fall through to the actionable error
    }
    // The pair of numbers that settles the "runaway vs volume" question: attempt
    // 1 at ~100% of budget followed by a recovery at ~10% is generation running
    // away, not an outline that legitimately needed more room.
    reportOutlineUsage('outline retry', retryProbe.totals, null);
    if (outlineRaw2 !== null) {
      // The try wraps the PARSE and nothing else. Anything wider and a bug in
      // the bookkeeping below would be silently re-cast as "the model returned
      // malformed JSON", sending the user an error about their AI provider.
      try { outline = parseJSON(outlineRaw2); }
      catch { /* still malformed → actionable error below */ }
      if (outline && !usablePageArray(outline)) {
        degenerateOutline = degenerateOutline || outline;
        outline = null;
      }
    }
    // Captured BEFORE the salvage below, so the "retry recovered" warning is
    // only claimed when the retry genuinely produced a usable plan.
    const retrySucceeded = !!outline;

    // Last resort before failing: a degenerate-but-parsed outline still beats no
    // ingest at all, and validateOutline will rescue a canonical summary page
    // from it with loud warnings. This keeps the change strictly-no-worse.
    if (!outline && degenerateOutline) {
      outline = degenerateOutline;
      warnings.push(
        'The AI never returned a usable page plan for this source, even after a retry. ' +
        'The Curator salvaged what it could, so this run is almost certainly incomplete — ' +
        'add this source again, and consider splitting it into smaller parts first.'
      );
    }
    if (retrySucceeded) {
      console.error('[ingest] Phase 1 stricter retry succeeded.');

      // Point the "accepted outline" measurement at the RETRY, which is the
      // attempt that produced the outline we are about to use.
      //
      // This assignment used to sit above, guarded by `if (outline)` — inside
      // the `if (!outline)` block and BEFORE this parse, so `outline` was
      // provably falsy and it never ran. The effect was worse than a no-op:
      // on exactly the runaway ingest this instrumentation exists to measure,
      // the "accepted outline" line reported the FAILED attempt's ~100%-of-
      // budget burn against the recovered outline's page count, implying a
      // per-page cost ~10x the truth and arguing for RAISING the budget — the
      // one conclusion the block comment on MULTI_PHASE_OUTLINE_TOKENS exists
      // to rule out. An instrument that lies only in the case it was built for
      // is worse than no instrument.
      acceptedOutlineUsage = retryProbe.totals;

      // Now, and only now, is the honest warning available: the retry
      // SUCCEEDED, and both probes know how many provider calls it really took.
      //
      // The previous wording said the recovered "plan below is complete". That
      // asserted the exact property the retry trades away: item 4 of the strict
      // prompt above literally asks for "FEWER, broader pages", so a source
      // that first planned 44 pages can come back with 20, and pages the user
      // expected simply will not exist. It also claimed "one extra AI call"
      // while llm.js may make several (429/503 backoff, fallback-chain rungs),
      // and said nothing about the source document being re-sent — which
      // roughly doubles Phase 1's INPUT spend, the larger cost on a mature
      // domain. All three are now taken from measurement or stated plainly.
      //
      // Deliberately contains none of the substrings classifyIngestEntry in
      // src/public/app.js keys on for its amber/red buckets, so this stays
      // ℹ Info: it explains a completed recovery, it is not a to-do.
      const planningCalls = (outlineProbe.totals.calls || 0) + (retryProbe.totals.calls || 0);
      warnings.push(
        (firstFailedOnTokenLimit
          ? 'While planning the page list, the AI ran past its response length limit — it generated far more than a plan needs. '
          : 'The AI\'s first page plan came back as malformed JSON. ')
        + 'The Curator asked again for a shorter plan and that succeeded, so adding the source completed. '
        + 'Note that the retry explicitly asks for FEWER, broader pages, so the page list below is coarser than a '
        + 'first-attempt plan would have been — some detail is grouped under a parent page instead of getting its own. '
        + `Planning took ${planningCalls} AI calls instead of 1, and your source document was sent to the AI twice.`
      );
    }

    if (!outline) {
      // Both attempts failed (parse and/or token-limit) — throw a clean,
      // actionable error the UI can show.
      //
      // ── WHY THE CAUSES ARE IN THIS ORDER, AND NOT THE OLD ONE ────────────
      //
      // This message used to lead with "usually a transient AI-provider
      // issue" and put the outline overflow second. That reading is not
      // supported by anything measured here, and it sends the user to the
      // remedy least likely to work (press Ingest again) first.
      //
      // What the code actually does: this arm is reachable ONLY when both
      // attempts failed with an output-token limit, a JSON parse failure, or
      // a response carrying no usable page array. A 429 / 503 / auth /
      // network error is re-thrown UNCHANGED further up (`if
      // (!isOutputTokenLimit(genErr)) throw genErr`) with the provider's own
      // rate-limit or outage wording, and never reaches this sentence. So the
      // one cause a transient provider blip could produce here is a truncated
      // response that failed to parse — real, but strictly the minority arm.
      //
      // And MULTI_PHASE_OUTLINE_TOKENS' own block comment records the
      // measurement: over 180 real ingests, overflow correlates with SOURCE
      // CHARACTER (repetitive, dense text triggering runaway generation), not
      // with page count, index size or source length. Leading with that is
      // leading with what was measured; the remedies are reordered to match,
      // so the FIRST thing offered is the one that addresses the FIRST cause.
      let msg =
        `⚠ The AI could not produce a usable plan for this source after two attempts. ` +
        `The most likely cause is that the planning step ran past the model's response-length ` +
        `limit on a dense source — a limit of the model, not a problem with The Curator or ` +
        `your file. (A malformed response from a momentary provider hiccup is the less likely ` +
        `alternative; a genuine outage or rate limit would have been reported in its own words.) ` +
        `What to do: (1) split the source into smaller parts (e.g. by chapter) and add each ` +
        `separately, or convert the PDF to a .md file first with cleaner text; (2) try adding the source ` +
        `again — LLM output is non-deterministic, so a second attempt sometimes succeeds on the ` +
        `same file; (3) temporarily switch to a different AI provider in Settings ` +
        `(Anthropic Claude often handles edge cases differently from Gemini).`;
      // Named LAST and separately, because it is a CONTRIBUTING condition and
      // not the cause — saying "another app was running" first would send the
      // user to quit an app when the source is what needs splitting. It is
      // still worth one sentence: two instances share one API key and
      // therefore one rate-limit quota, so the retries this ingest just spent
      // were competing with the other copy's.
      const who = describeOthers(narrate && narrate.otherInstances);
      if (who) {
        msg += ` Note: another Curator (${who}) was running over this same knowledge folder ` +
               `while adding this source. Two copies share one API key and one rate-limit quota, and ` +
               `two sources being added at once can interfere — quit one and try again.`;
      }
      throw new Error(msg);
    }
  }

  // v3.0.1-beta.1: validate outline against required-coverage contract.
  // Injects the summary page if the LLM omitted it; redirects non-canonical
  // summary paths to the deterministic slug; injects any originator entities
  // that the LLM omitted but the source text plainly identifies.
  const validated = validateOutline(outline, summaryPath, originalName, originatorHints, { existingFiles });
  outline = validated.outline;
  for (const w of validated.warnings) {
    console.warn(`[ingest] Outline validator: ${w}`);
    warnings.push(w);
  }

  // The spelling guard: a concept named as a spelling variant of an existing or
  // planned page goes there; other close names keep both, with a notice. It runs
  // before allPages exists, so the batch prefix only ever sees the final plan.
  const semDupe = redirectSemanticDuplicates(outline, existingFiles);
  for (const w of semDupe.warnings) {
    console.warn(`[ingest] Semantic-dupe guard: ${w}`);
    warnings.push(w);
  }

  // A STRONG existing page this source updates (existing-facts.js: named twice, or two
  // shared identifiers) that the outline left out is planned anyway, marked
  // `existingUpdate`, so its new or changed facts have a batch to be written in. The block
  // tells the model to leave out a page the source does not change, so for such a page
  // an empty or missing reply MEANS "unchanged": the page-by-page fallback below skips
  // it (no retry, no stub, no write), and the merge keeps every line it already has.
  // At most EXISTING_FACTS_MAX_PAGES pages, so at most 2 more batches, which the
  // estimate prices (ingest-queue.js).
  if (updates && Array.isArray(updates.selection) && updates.selection.length) {
    const planned = new Set(outline.pages.map((p) => p && typeof p.path === 'string' ? withMdExtension(p.path) : null));
    const described = new Map();
    try {
      for (const r of parseIndex(index).rows || []) {
        if (r && typeof r.target === 'string' && r.description) described.set(r.target.split('/').pop().toLowerCase(), r.description);
      }
    } catch { /* no index: the neutral line below */ }
    const added = [];
    for (const u of updates.selection) {
      if (!u.strong || planned.has(u.path)) continue;
      const slug = path.basename(u.path, '.md').toLowerCase();
      outline.pages.push({ path: u.path, existingUpdate: true, summary: String(described.get(slug) || 'An existing page this source updates').replace(/"/g, "'").slice(0, 160) });
      planned.add(u.path);
      added.push(u.path);
    }
    if (added.length) console.error(`[ingest] existing pages this source updates, added to the plan: ${added.join(', ')}`);
  }
  return { outline, usage: acceptedOutlineUsage };
}

/**
 * Phase 2: the text of every page of a plan. The plan is Phase 1's, or, when only the
 * pages an earlier run could not write are asked for, those pages (`outlineUsage` null).
 * The rest of the arguments are ingestMultiPhase's, and one object at the end:
 *   hasText(path)  is there a page with text already? Then no stub is written for it.
 *   spend          room(chars, maxTokens, pages): how long a reply may be so that the run
 *                  stays within what the person was shown, 0 for "do not ask" (ingest-queue.js).
 */
async function writePlannedPages(outline, outlineUsage, schema, today, index, existingFiles, originalName, text, isOverwrite, progress, summaryPath, warnings, originatorHints = [], promptFiles = existingFiles, onUsage = null, llm = generateText, signal = null, narrate = null, updates = null, { hasText = async () => false, spend = null } = {}) {
  const factsBlock = updates && updates.block ? updates.block : '';
  const only = !outlineUsage;   // these pages and nothing else
  const tail = () => progressTail(narrate);
  const allPages = outline.pages; // [{path, summary}]
  const totalBatches = Math.ceil(allPages.length / BATCH_SIZE);

  // v3.0.16 — prompt caching, enabled ONLY where it can pay for itself.
  //
  // An Anthropic cache WRITE costs 1.25x the base input rate; a READ costs
  // ~0.1x. So a breakpoint on a prefix used exactly once makes the call 25%
  // MORE expensive, and break-even is two calls (1.25 + 0.1 = 1.35 vs 2.0).
  // Every Phase 2 batch of this ingest shares the identical prefix, so >= 2
  // batches means >= 2 uses. Single-pass ingest is ONE call and never gets a
  // breakpoint (it does not go through this path at all). llm.js additionally
  // refuses to mark a prefix shorter than ANTHROPIC_CACHE_MIN_PREFIX_CHARS,
  // because Anthropic silently declines to cache below the model's minimum
  // (4096 tokens on claude-haiku-4-5, the Curator's Anthropic default).
  // Gemini ignores the hint entirely — 2.5-family models cache prefixes
  // implicitly, so the reordering above is the whole benefit there.
  const cacheAcrossBatches = totalBatches >= 2;
  // THE sizing datapoint: how many output tokens a real outline of a known
  // page count actually costs. Collect this across a few large ingests on both
  // providers before anyone touches MULTI_PHASE_OUTLINE_TOKENS again.
  if (outlineUsage) reportOutlineUsage('complete (accepted outline)', outlineUsage, allPages.length);

  // Phase 2: batched content  (20% → 78%)
  const writtenPages = []; // [{path, content, summary?}]
  // v3.84.0 — see filterBatchReply. `reserve` holds the first usable copy of a
  // page returned by a batch that was NOT asked for it; `stubEntries` the
  // placeholder pages the page-by-page fallback created.
  const reserve = new Map();
  const stubEntries = new Set();
  // Existing pages planned for an update whose batch reply could not be read (cut off,
  // not JSON): NOT "unchanged", so the user is told (re-audit 2026-11-15).
  const unreadExisting = [];
  let deferredCount = 0;
  let deferredSummaryCount = 0;

  // One planned page, asked for by itself: once in full, once shorter, then a visible stub.
  // Two callers: a batch whose reply could not be used, and a page its batch left out. Both
  // draw on the same few calls (LEFT_OUT_MAX_CALLS); after them a page is a stub at once.
  // `retry: false`: one call only (a page left out of a reply).
  let callsLeft = LEFT_OUT_MAX_CALLS;
  const notAsked = new Set();   // the stubs of pages no call was left for
  const room = (parts, max, pages) => (spend ? spend.room(schema.length + parts.prefix.length + parts.suffix.length, max, pages) : max);
  // Only the pages asked for: a page that came back under another spelling of its name is
  // that page, and one nobody asked for is left out (it could be a page the person deleted).
  const unasked = new Set();
  const byName = new Map(allPages.map((p) => [pageNameKey(p.path), p.path]));
  const onlyAsked = (list) => list.filter((p) => {
    if (!only || !p || typeof p.path !== 'string') return true;
    if (byName.has(pageNameKey(p.path))) { p.path = byName.get(pageNameKey(p.path)); return true; }
    unasked.add(withMdExtension(p.path));
    return false;
  });
  const stubOf = (page) => {
    const stub = { path: page.path, content: stubPageContent(page.path, page.summary, originalName), summary: page.summary };
    stubEntries.add(stub);
    return stub;
  };
  const writeOnePage = async (singlePage, into, { pct, label, cache, retry = true }) => {
    // The fallback is itself one LLM call per page — a cancel must stop it
    // between pages, not only between batches.
    throwIfCancelled(signal);
    const singleParts = buildBatchPromptParts(today, originalName, text, [singlePage], promptFiles, allPages, factsBlock);
    let max = callsLeft > 0 ? room(singleParts, MULTI_PHASE_SINGLE_PAGE_TOKENS, 1) : 0;
    if (!max) {
      const stub = stubOf(singlePage);
      notAsked.add(stub);
      into.push(stub);
      return;
    }
    callsLeft--;
    let singleRaw = null;
    try {
      singleRaw = (await llm(
        schema,
        singleParts.prefix + singleParts.suffix,
        max,
        'json',
        (msg) => progress(pct, `${label}, page ${singlePage.path} — ${msg}${tail()}`, 'wait'),
        { onUsage, cachePrefixChars: cache ? singleParts.prefix.length : 0, signal }
      )).trim();
    } catch (singleGenErr) {
      if (isAbortError(singleGenErr)) throw singleGenErr;         // cancelled — never recover
      if (!isOutputTokenLimit(singleGenErr)) throw singleGenErr;  // fatal — surface it
      // token-limit on a single page → fall through to a stub below
    }
    // Accept ONLY a non-empty array. Previously any truthy `.pages` was
    // spread straight into batchResult, which meant an empty array silently
    // produced no page at all for a path the outline had planned — the
    // silent-content-loss shape v3.0.16 removed elsewhere — and a non-array
    // object made `push(...)` throw and kill the whole ingest. Both now fall
    // through to the concise retry and, failing that, to a VISIBLE stub.
    let singlePages = extractPageArray(singleRaw);

    // v3.0.17: one concise retry before giving up. Same budget, same prefix
    // (so the cache still hits), plus a brevity directive on the suffix.
    if (!singlePages && retry && callsLeft > 0 && (max = room(singleParts, MULTI_PHASE_SINGLE_PAGE_TOKENS, 1))) {
      callsLeft--;
      console.warn(`[ingest]   ↻ ${singlePage.path} — retrying with a brevity directive...`);
      throwIfCancelled(signal);
      let conciseRaw = null;
      try {
        conciseRaw = (await llm(
          schema,
          singleParts.prefix + singleParts.suffix + CONCISE_PAGE_DIRECTIVE + (keyFactsGate(text) ? KEY_FACTS_CONCISE : ''),
          max,
          'json',
          (msg) => progress(pct, `${label}, page ${singlePage.path} (shorter retry) — ${msg}${tail()}`, 'wait'),
          { onUsage, cachePrefixChars: cache ? singleParts.prefix.length : 0, signal }
        )).trim();
      } catch (conciseErr) {
        if (isAbortError(conciseErr)) throw conciseErr;         // cancelled — never recover
        if (!isOutputTokenLimit(conciseErr)) throw conciseErr;  // fatal — surface it
        // token-limit again → fall through to a stub below
      }
      singlePages = extractPageArray(conciseRaw);
      if (singlePages) {
        // CAUSE-NEUTRAL BY DESIGN. The retry fires whenever extractPageArray
        // returns null, which is FOUR different failures: an output-token
        // limit, unparseable JSON, `pages: []`, and a non-array `pages`.
        // The first wording named only the token limit, so a page that
        // failed to parse was told it "overran the AI's response limit" —
        // the same wrong-cause messaging the Phase 1 warning was just fixed
        // for. Say what is certainly true (the first attempt was unusable)
        // and what the user can act on (this page is briefer than the rest).
        //
        // ⚠ CLASSIFIER COUPLING, deliberate — KEEP the phrase "briefer than
        // the rest". classifyIngestEntry in src/public/app.js buckets by
        // SUBSTRING, and that phrase is its dedicated ⚠ For review trigger
        // for this warning: the message ends in an instruction to go and
        // look at the page, so amber is correct, not the quiet blue Info.
        // (An earlier version reached amber only by ACCIDENT — the trigger
        // 'stub page' matching inside the negation "not a stub page", which
        // is semantically backwards and one reword away from silently going
        // blue. That negation is gone now the trigger is first-class.)
        // The aggregate form in AGGREGATABLE_WARNINGS keeps the same phrase.
        warnings.push(
          `The AI's first attempt at "${singlePage.path}" came back unusable, so The Curator asked ` +
          `for a shorter version and saved that instead. This is real content, but it is ` +
          `briefer than the rest — open it in the Wiki tab; if it reads too thin, add the source again with another model.`
        );
      }
    }

    if (singlePages) {
      into.push(...singlePages);
      console.error(`[ingest]   ✓ ${singlePage.path}`);
    } else {
      // Absolute last resort — create a clearly-marked stub page so the
      // ingest completes; the user can see and re-ingest to fix.
      // v3.84.0: the warning is pushed AFTER the loop, and only if no
      // sibling batch returned real content for this page (see below).
      console.warn(`[ingest]   ✗ ${singlePage.path} — stub created.`);
      into.push(stubOf(singlePage));
    }
  };

  for (let i = 0; i < allPages.length; i += BATCH_SIZE) {
    // THE checkpoint that makes cancel feel instant on a real ingest: a large
    // document is dozens of batches, so at most one is in flight when the user
    // clicks Cancel.
    throwIfCancelled(signal);
    const batch = allPages.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const batchPct = Math.round(20 + (batchNum / totalBatches) * 58);
    console.error(`[ingest] Phase 2 — batch ${batchNum}/${totalBatches} (${batch.length} pages)...`);
    progress(batchPct, `Phase 2: writing content, batch ${batchNum} of ${totalBatches}…${tail()}`);

    // The batch LLM call and its JSON parse are handled separately so the two
    // recoverable failures (output-token-limit, malformed JSON) fall back to
    // page-by-page, while a FATAL generateText error (rate limit / overload /
    // auth / network) propagates instead of silently degrading to stub pages
    // (v3.0.1-beta.15 + audit fix). Before beta.15 the generateText call sat
    // outside the try, so a max_tokens error killed the whole ingest; now it
    // recovers, but only for token-limit/parse — not for genuine outages.
    let batchResult = null;
    // A reply that parsed and holds a page list, empty or not: the model answered. For a
    // planned existing page only such an answer means "unchanged" when it is left out.
    let batchWellFormed = false;
    let batchRaw = null;
    // prefix is byte-identical across every batch; only `suffix` carries the
    // per-batch page list — that split is what makes the prefix cacheable.
    const batchParts = buildBatchPromptParts(today, originalName, text, batch, promptFiles, allPages, factsBlock);
    const batchMax = room(batchParts, MULTI_PHASE_BATCH_TOKENS, batch.length);
    if (!batchMax) {
      for (const p of batch) { const stub = stubOf(p); notAsked.add(stub); writtenPages.push(stub); }
      continue;
    }
    try {
      batchRaw = (await llm(
        schema,
        batchParts.prefix + batchParts.suffix,
        batchMax,
        'json',
        (msg) => progress(batchPct, `Batch ${batchNum} of ${totalBatches} — ${msg}${tail()}`, 'wait'),
        { onUsage, cachePrefixChars: cacheAcrossBatches ? batchParts.prefix.length : 0, signal }
      )).trim();
    } catch (genErr) {
      if (isAbortError(genErr)) throw genErr;          // cancelled — never recover
      if (!isOutputTokenLimit(genErr)) throw genErr;   // fatal — surface it
      console.warn(`[ingest] Batch ${batchNum} hit the output token limit — retrying page-by-page...`);
      warnings.push(`Batch ${batchNum} of ${totalBatches} was too large for the AI's output limit — wrote those pages individually instead.`);
    }
    if (batchRaw !== null) {
      // Routed through the SAME strict gate as the page-by-page fallback.
      //
      // This was `batchResult = parseJSON(batchRaw)` and then a bare truthiness
      // check, which left the COMMON path — every batch of every multi-phase
      // ingest, attempted before any fallback — open to the two shapes the
      // single-page path was hardened against:
      //   • `{"pages": []}`  → truthy, so the page-by-page fallback never fired
      //     and all 4 planned pages VANISHED: no file, no stub, no warning, and
      //     a green result panel. reconcileGeneratedPages cannot catch this —
      //     its plannedPaths set only flags pages that were NOT planned; nothing
      //     in this module detects a planned page that never arrived.
      //   • `{"pages": {…}}` / `{"pages": null}` / a bare array / `{"title":"x"}`
      //     → truthy, then `push(...batchResult.pages)` throws
      //     "batchResult.pages is not iterable", which escapes ingestMultiPhase
      //     uncaught and kills the whole ingest with a raw JS error in the UI.
      //
      // extractPageArray returns null for every one of those, so they now land
      // in the page-by-page fallback below — which already handles them
      // correctly, page by page, and ends in a VISIBLE stub if nothing works.
      // That also makes the `batchResult.pages` reads further down safe by
      // construction: the only two ways batchResult becomes non-null are this
      // gate and the fallback's own `{ pages: [] }`.
      const batchPages = extractPageArray(batchRaw);
      try { const j = parseJSON(batchRaw); batchWellFormed = Boolean(j && Array.isArray(j.pages)); } catch { batchWellFormed = false; }
      if (batchPages) batchResult = { pages: batchPages };
      else console.warn(`[ingest] Batch ${batchNum} returned no usable pages (${batchRaw.length} chars) — retrying page-by-page...`);
    }

    if (!batchResult) {
      // Fall back to one page at a time. A single-page response is small enough
      // to (a) stay under any model's output cap and (b) be essentially
      // impossible to fail parsing.
      batchResult = { pages: [] };
      // The single-page prompts reuse the SAME prefix as the batch call above
      // (only the page list differs), so the cache set up by the batch attempt
      // is read back here. Worth a breakpoint whenever >= 2 calls will share
      // it: either this batch writes >= 2 pages, or other batches follow.
      const cacheSinglePages = cacheAcrossBatches || batch.length >= 2;
      for (const singlePage of batch) {
        // An existing page planned only because this source might update it: no reply
        // for it means the source changes nothing there. Never retried, never stubbed.
        if (singlePage && singlePage.existingUpdate) {
          if (batchWellFormed) console.error(`[ingest]   = ${singlePage.path} — existing page, nothing new from this source`);
          else { unreadExisting.push(singlePage.path); console.warn(`[ingest]   ? ${singlePage.path} — existing page, the batch reply could not be read`); }
          continue;
        }
        await writeOnePage(singlePage, batchResult.pages, { pct: batchPct, label: `Batch ${batchNum} of ${totalBatches}`, cache: cacheSinglePages });
      }
    }

    // v3.84.0: keep only what THIS batch was asked for (filterBatchReply).
    // Applied after BOTH the batch path and the page-by-page fallback, since a
    // single-page reply can carry extra pages too.
    {
      const filtered = filterBatchReply(onlyAsked(batchResult.pages), {
        requestedPaths: batch.map(b => b && b.path),
        plannedPaths: allPages.map(p => p && p.path),
        summaryPath,
      });
      batchResult.pages = filtered.kept;
      for (const { key, page } of filtered.deferred) {
        deferredCount++;
        if (key.startsWith('summaries/')) deferredSummaryCount++;
        const usable = page && typeof page.content === 'string' && page.content.trim();
        if (usable && !reserve.has(key)) reserve.set(key, { ...page, path: key.startsWith('summaries/') ? summaryPath : page.path });
      }
    }

    // Preserve the outline-planned summary on each page if the batch response
    // didn't include one (some models omit the field even when prompted).
    for (const p of batchResult.pages) {
      if (p && !p.summary) {
        const planned = batch.find(b => b.path === p.path);
        if (planned && planned.summary) p.summary = planned.summary;
      }
    }
    writtenPages.push(...batchResult.pages);
  }

  // v4.22.0: a page the plan promised and no reply holds. Before this it was gone without
  // a word, the summary included: only a reply with NO page at all was asked again. It
  // goes through the same one-page step, which ends in a visible stub if nothing works.
  // Not asked for: a page another batch's reply holds (the reserve, below), and an
  // existing page this source might have updated (no reply for it means "unchanged").
  {
    // Compared by name only, so a page that came back as `concepts/x` for `entities/x`,
    // or spelled `air-flow` for `airflow`, is not paid for twice.
    const nameKey = pageNameKey;
    const hasText = (p) => p && typeof p.path === 'string' && typeof p.content === 'string' && p.content.trim() !== '';
    const held = new Set([...writtenPages, ...reserve.values()].filter(hasText).map((p) => nameKey(p.path)));
    const missing = allPages.filter((p) => p && typeof p.path === 'string' && !p.existingUpdate && !held.has(nameKey(p.path)));
    if (missing.length) {
      console.warn(`[ingest] Phase 2 — ${missing.length} planned page(s) in no reply: ${missing.map((p) => p.path).join(', ')}`);
      const names = new Set(missing.map((p) => nameKey(p.path)));
      // An empty copy of such a page is what made it missing.
      for (let k = writtenPages.length - 1; k >= 0; k--) {
        const p = writtenPages[k];
        if (p && typeof p.path === 'string' && names.has(nameKey(p.path))) writtenPages.splice(k, 1);
      }
      // In the plan's order: the summary stands first there.
      for (const page of missing) {
        if (callsLeft > 0) progress(78, `The AI left out "${page.path}", asking for it by itself…${tail()}`);
        const got = [];
        await writeOnePage(page, got, { pct: 78, label: 'A page the AI left out', cache: cacheAcrossBatches || missing.length >= 2, retry: false });
        const own = got.filter((p) => hasText(p) && nameKey(p.path) === nameKey(page.path));
        if (!own.length) own.push(stubOf(page));   // it answered, but about other pages
        for (const p of own) { if (!p.summary && page.summary) p.summary = page.summary; if (only) p.path = page.path; }
        writtenPages.push(...own);
      }
    }
  }

  // v3.84.0: the reserve. A deferred copy is used only where the owning batch
  // left a hole — nothing at all for a planned page, or only a stub. Real
  // content from a sibling batch beats a placeholder, and the filter must
  // never turn "written from a stray copy" into "missing".
  if (deferredCount > 0) {
    console.error(
      `[ingest] Phase 2: ignored ${deferredCount} page cop${deferredCount === 1 ? 'y' : 'ies'} returned by batches ` +
      `that were not asked for them (${deferredSummaryCount} of the summary); each page is written by its own batch.`
    );
  }
  {
    const isStub = (p) => stubEntries.has(p);
    const realByPath = new Map();     // norm path → last NON-stub entry
    for (const p of writtenPages) {
      if (p && typeof p.path === 'string' && !isStub(p)) {
        realByPath.set(p.path.startsWith('summaries/') ? withMdExtension(summaryPath) : withMdExtension(p.path), p);
      }
    }
    for (let k = 0; k < writtenPages.length; k++) {
      const p = writtenPages[k];
      if (!isStub(p)) continue;
      const key = p.path.startsWith('summaries/') ? withMdExtension(summaryPath) : withMdExtension(p.path);
      const replacement = realByPath.get(key) || reserve.get(key);
      if (replacement) {
        console.error(`[ingest]   ↺ ${p.path} — stub replaced by content another batch returned.`);
        writtenPages[k] = { ...replacement, path: p.path, summary: replacement.summary || p.summary };
        stubEntries.delete(p);
      }
    }
    // A page that has text gets no stub: it is there, and only this source's part is missing.
    for (const p of [...stubEntries]) {
      if (!(await hasText(p.path))) continue;
      stubEntries.delete(p);
      if (p.path.startsWith('summaries/')) continue;   // stays in the run's list; writePage leaves it as it is and says so
      writtenPages.splice(writtenPages.indexOf(p), 1);
      warnings.push(nothingNewWarning(p.path));
    }
    if (unasked.size) warnings.push(`The AI also sent ${unasked.size} page${unasked.size === 1 ? '' : 's'} nobody asked for (${renderExamples([...unasked])}), which ${unasked.size === 1 ? 'was' : 'were'} left out.`);
    if (spend && spend.stopped) warnings.push(spend.reason());
    const never = only ? 0 : [...notAsked].filter((p) => stubEntries.has(p)).length;
    if (never) {
      warnings.push(`The AI planned ${allPages.length} pages, and its replies did not hold all of them. The Curator asked for missing pages one by one, with at most ${LEFT_OUT_MAX_CALLS} extra calls for a source, `
        + `and wrote a stub for the other ${never}. "Write them" beside this source under Added recently asks for those pages only; another model may do better.`);
    }
    for (const p of only ? [] : stubEntries) {
      warnings.push(`Stub page created for "${p.path}" — LLM could not generate content. Add the source again to fix.`);
    }
    const present = new Set(writtenPages
      .filter(p => p && typeof p.path === 'string')
      .map(p => p.path.startsWith('summaries/') ? withMdExtension(summaryPath) : withMdExtension(p.path)));
    for (const planned of allPages) {
      if (!planned || typeof planned.path !== 'string') continue;
      const key = planned.path.startsWith('summaries/') ? withMdExtension(summaryPath) : withMdExtension(planned.path);
      if (present.has(key) || !reserve.has(key)) continue;
      const copy = reserve.get(key);
      console.error(`[ingest]   ↺ ${planned.path} — its own batch omitted it; using the copy another batch returned.`);
      writtenPages.push({ ...copy, path: planned.path, summary: copy.summary || planned.summary });
      present.add(key);
    }
  }

  // v3.0.16: enforce the outline's structural guarantees on what Phase 2 actually
  // returned. Covers BOTH the batch path and the page-by-page fallback, since
  // both feed writtenPages.
  const reconciled = reconcileGeneratedPages(writtenPages, {
    summaryPath,
    plannedPaths: allPages.map(p => p && p.path).filter(Boolean),
  });
  for (const w of reconciled.warnings) {
    console.warn(`[ingest] Phase 2 path check: ${w}`);
    warnings.push(w);
  }

  // Said after the reserve: a page another batch wrote after all is not "not updated".
  {
    const written = new Set(reconciled.pages.filter((p) => p && typeof p.content === 'string' && p.content.trim() && !stubEntries.has(p)).map((p) => withMdExtension(p.path)));
    const unread = unreadExisting.filter((p) => !written.has(withMdExtension(p)));
    if (unread.length) {
      const n = unread.length;
      const w = `The Curator could not read the AI's reply for ${n} existing page${n === 1 ? '' : 's'} this source may update (${unread.join(', ')}), so ${n === 1 ? 'it was' : 'they were'} not updated with this source's facts. ${n === 1 ? 'Its' : 'Their'} text is unchanged.`;
      console.warn(`[ingest] ${w}`);
      warnings.push(w);
    }
  }

  // No Phase 3 — index is merged programmatically by the caller.
  return {
    title: outline.title,
    pages: reconciled.pages,
    // outlinePages carries the LLM's per-page `summary` strings so the
    // programmatic index merge can populate the description column even if a
    // page-content response omitted the summary field.
    outlinePages: allPages,
  };
}

// ── Entry point ───────────────────────────────────────────────────────────────

// If the single-pass response exceeds this size AND parsing fails, skip the
// strict-brevity retry (which would produce a similarly long, similarly broken
// response) and go straight to multi-phase.  Empirically, responses > 8 000
// chars contain enough quoted terms and special characters that even jsonrepair
// cannot reliably reconstruct them.
const SINGLE_PASS_RESPONSE_LIMIT = 8_000;
/**
 * The same limit for a source that gets the Key Facts rule (2026-11-14). Its replies
 * are longer by design: measured on 18 single-pass data ingests per model, Haiku 5.5's
 * median reply rose from 2,050 to 2,795 output tokens (about 10 KB) and its largest to
 * 5,920 (about 21 KB), so at 8,000 characters a parse failure skipped the strict retry
 * (and with it KEY_FACTS_RULE_STRICT) and paid for multi-phase instead. 24,000 covers
 * the largest measured reply; every other source keeps 8,000.
 */
const SINGLE_PASS_RESPONSE_LIMIT_KEY_FACTS = 24_000;

// Skip single-pass entirely for medium-to-large input documents.
// Single-pass for a 20 k+ char source produces 10 000–20 000 chars of JSON —
// enough for accumulated unescaped quotes to break parsing. Multi-phase keeps
// each batch to ~10 pages / ~3 000 chars of JSON, which is far more reliable.
const MULTI_PHASE_INPUT_THRESHOLD = 15_000;

/**
 * ── A FOLLOW-UP SOURCE THAT CAME BACK AS A SUMMARY ONLY (owner decision 2026-11-07) ──
 *
 * Measured 2026-11-07 on the SYN-10 fixture (a second article on a topic the wiki
 * already has a page for), single-pass, same prompt on both code versions:
 * gemini-3.5-flash-lite replied with the summary and NO entity or concept page in
 * 5 of 11 runs on v3.97.0 and 4 of 9 on v3.96.1 code (valid JSON, about 270 output
 * tokens, nothing filtered by us); gemini-3.1-flash-lite did so 0 of 6 times. A first
 * ingest into an empty domain wrote entity or concept pages 16 of 16 times. So the
 * ladder below runs only for a FOLLOW-UP: the reply has no entity/concept page, the
 * domain already has some, and the source CLEARLY COVERS at least one of them.
 *
 * "Clearly covers", deterministic and free: an existing entity/concept page whose name
 * (its slug's words, each singularised, so "Experts Roundups" matches expert-roundup)
 * occurs at least FOLLOWUP_MIN_MENTIONS times as a whole-word run in a source of at
 * least FOLLOWUP_MIN_CHARS characters. Measured on the suite's fixtures against the
 * pages their sibling runs wrote: 09b covers expert-roundup (8 mentions); none of the
 * other fixtures covers a SYN-10 page or 09b a SYN-2 page. A re-reading of the same
 * bytes never triggers it (planRepeatIngest owns that case).
 *
 * The ladder, never a loop: (1) the same model once more, told which existing pages
 * the source develops; (2) if that is still summary-only and the provider is Gemini,
 * the same step on FOLLOWUP_RETRY_MODEL, after asserting it resolves to that id. A
 * reply is taken only when it parses and has an entity or concept page; otherwise the
 * first reply stands. Every call goes through the ingest's usage accumulator, so the
 * cost readout includes it, priced per model; one plain line tells the user what ran
 * and what it cost.
 */
export const FOLLOWUP_MIN_CHARS = 800;
export const FOLLOWUP_MIN_MENTIONS = 2;
export const FOLLOWUP_RETRY_MODEL = 'gemini-3.1-flash-lite';

const singularToken = (t) => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t);
function topicTokens(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter(Boolean).map(singularToken);
}

/** Existing entity/concept pages the source clearly covers, most-mentioned first. */
export function coveredExistingTopics(text, existingFiles) {
  if (typeof text !== 'string' || text.length < FOLLOWUP_MIN_CHARS) return [];
  const src = topicTokens(text);
  const at = new Map();
  src.forEach((t, i) => { if (!at.has(t)) at.set(t, []); at.get(t).push(i); });
  const out = [];
  for (const folder of ['entities', 'concepts']) {
    const files = existingFiles && Array.isArray(existingFiles[folder]) ? existingFiles[folder] : [];
    for (const f of files) {
      if (typeof f !== 'string') continue;
      const slug = f.replace(/\.md$/, '');
      const name = topicTokens(slug);
      if (!name.length || name.join('').length < 4) continue;
      let n = 0;
      for (const i of at.get(name[0]) || []) {
        let ok = true;
        for (let j = 1; j < name.length; j++) if (src[i + j] !== name[j]) { ok = false; break; }
        if (ok) n++;
      }
      if (n >= FOLLOWUP_MIN_MENTIONS) out.push({ path: `${folder}/${slug}.md`, mentions: n });
    }
  }
  return out.sort((a, b) => b.mentions - a.mentions || a.path.localeCompare(b.path));
}

const nodePageCount = (r) => (r && Array.isArray(r.pages)
  ? r.pages.filter((p) => p && typeof p.path === 'string' && /^(entities|concepts)\//.test(p.path)).length : 0);

function modelLabel(provider, model) {
  try {
    for (const e of listOfferableModels(provider)) if (e && e.id === model && e.label) return e.label;
  } catch { /* the id is the label */ }
  return model || 'the model';
}

/**
 * Runs the follow-up ladder. Returns the reply to use (the first one when no rung
 * produced an entity or concept page), the notice for the user, and the record.
 * An abort is rethrown; any other error ends the ladder and keeps what there is.
 */
async function followupRetry({ llm, schema, prompt, first, covered, usage, signal, progress, buildModel }) {
  let provider = null; let model = buildModel || null;
  try { const i = getProviderInfo(); provider = i.provider; model = model || answeringModel(i.provider, i.model); } catch { /* the test seam, or no key */ }
  const names = covered.slice(0, 3).map((c) => c.path.replace(/^(entities|concepts)\//, '').replace(/\.md$/, ''));
  const note = `\n\nNOTE: your previous reply returned only the summary page. This source develops topics ` +
    `that already have pages in this wiki: ${covered.slice(0, 8).map((c) => c.path).join(', ')}. Return those ` +
    `pages too, with what this source adds to them, and any new entity or concept page it introduces.`;
  const record = { covered: covered.map((c) => c.path), attempts: [], accepted: null };
  let extraUsd = 0; let priced = true;
  const attempt = async (rungModel) => {
    const calls = [];
    const tap = (u) => { calls.push(u); usage.onUsage(u); };
    const opts = { onUsage: tap, signal };
    if (rungModel) opts.model = rungModel;
    let reply = null; let error = null;
    try {
      const raw = String(await llm(schema, prompt + note, 65536, 'json', (msg) => progress(15, msg, 'wait'), opts)).trim();
      reply = parseJSON(raw);
      if (!reply || !Array.isArray(reply.pages)) reply = null;
    } catch (err) {
      if (isAbortError(err)) throw err;
      error = String(err && err.message || err).slice(0, 160);
      reply = null;
    }
    for (const u of calls) {
      const usd = priceUsageUsd(u && u.model, u);
      if (typeof usd === 'number' && Number.isFinite(usd)) extraUsd += usd; else priced = false;
    }
    const answered = calls.length ? calls[calls.length - 1].model || rungModel || model : (rungModel || model);
    const nodes = nodePageCount(reply);
    record.attempts.push({ model: answered, nodes, ...(error ? { error } : {}) });
    return { reply: nodes > 0 ? reply : null, answered };
  };

  throwIfCancelled(signal);
  progress(15, 'The reply had no topic pages — asking once more…');
  let got = await attempt(null);
  let rung2 = null;
  if (!got.reply && provider === 'gemini' && model !== FOLLOWUP_RETRY_MODEL) {
    // Assert the override resolves to exactly that id before paying for it.
    let resolved = null;
    try { resolved = getProviderInfo(null, FOLLOWUP_RETRY_MODEL).model; } catch { resolved = null; }
    if (resolved === FOLLOWUP_RETRY_MODEL) {
      throwIfCancelled(signal);
      progress(15, `Still no topic pages — trying ${modelLabel(provider, FOLLOWUP_RETRY_MODEL)}…`);
      rung2 = await attempt(FOLLOWUP_RETRY_MODEL);
      if (rung2.reply) got = rung2;
    } else {
      console.error(`[ingest] follow-up retry: ${FOLLOWUP_RETRY_MODEL} resolved to ${resolved}; that rung was not run.`);
    }
  }
  const first_ = modelLabel(provider, model);
  const cost = priced ? `$${extraUsd.toFixed(4)}` : 'price not published for one of the models';
  const topics = names.join(', ');
  let notice;
  if (got.reply && !rung2) {
    record.accepted = got.answered;
    notice = `${first_} planned no entity or concept pages for this source, though it covers existing topics (${topics}), so it was asked once more and wrote ${nodePageCount(got.reply)}. Extra cost: ${cost}.`;
  } else if (got.reply) {
    record.accepted = got.answered;
    notice = `${first_} twice planned no entity or concept pages for this source, though it covers existing topics (${topics}), so that step ran on ${modelLabel(provider, got.answered)}, which wrote ${nodePageCount(got.reply)}. Extra cost: ${cost}.`;
  } else {
    const tried = rung2 ? `${first_} twice and ${modelLabel(provider, rung2.answered)} once` : `${first_} twice`;
    notice = `This source covers existing topics (${topics}), but ${tried} planned no entity or concept pages, so only the summary was written. Extra cost: ${cost}.`;
  }
  record.extraUsd = priced ? extraUsd : null;
  return { result: got.reply || first, notice, record };
}

/**
 * @param {{signal?: AbortSignal}} [opts]  v3.3.x — optional cancellation.
 *   When the batch-ingest queue's per-item AbortController fires, the ingest
 *   stops at the NEXT LLM call boundary and throws a `curatorAborted` error,
 *   instead of running the remaining phases of a document that can take
 *   minutes and dozens of paid calls to finish.
 *
 *   DELIBERATELY NOT CANCELLABLE: the post-LLM section (writePage loop,
 *   syncSummaryEntities, index merge, log). It is local, fast and free, and
 *   every LLM call is already behind us at that point — stopping there would
 *   only trade a few milliseconds of work for a wiki left in a genuinely
 *   half-written state (pages on disk with no index rows or backlinks).
 *
 *   With no `opts.signal`, every branch behaves exactly as it did before.
 */
// localDateStamp lives in ./local-date.js (the one calendar-stamp writer);
// re-exported here because the suite and earlier callers import it from ingest.js.
export { localDateStamp };

export async function ingestFile(domain, filePath, originalName, isOverwrite = false, onProgress = null, opts = {}) {
  // What could not be read (`unread`, set below) stays on the line up to the end of the
  // first paid step: said for a moment before it, nobody would see it in time to cancel.
  let unread = '';
  const say = makeProgress(onProgress);
  const progress = (pct, message, type) => say(pct, unread && pct > 5 && pct <= 15 ? `${message} ${unread}` : message, type);
  const signal = (opts && opts.signal && typeof opts.signal.aborted === 'boolean') ? opts.signal : null;
  // Wall-clock zero for every "N:SS elapsed" the pipeline reports. Taken here,
  // at the true start of the user's ingest, NOT at the start of multi-phase —
  // the number a user compares against their own patience is how long since
  // they pressed the button.
  const ingestStartedAt = Date.now();
  // TEST-ONLY LLM SEAM, the same pattern and the same rationale as
  // compile.js's `opts.generateText` and ingestMultiPhase's trailing `llm`
  // param: it lets a suite drive the REAL orchestration — including the
  // pre-flight size check that must fire BEFORE the first paid call — offline
  // and for free. Production callers pass nothing, so this is `generateText`
  // and every path is byte-identical to before.
  const llm = (opts && typeof opts.llm === 'function') ? opts.llm : generateText;
  // Cancelled before we started (the user clicked Cancel in the window between
  // the worker selecting this item and the ingest beginning).
  throwIfCancelled(signal);

  // Warnings accumulated across the pipeline (surfaced to the UI + result panel)
  const warnings = [];

  // v3.0.1-beta.1: deterministic summary slug from source filename. Re-ingesting
  // the same file always lands on the same summary path → mergeWikiPage union-
  // merges into the existing summary instead of creating a duplicate file.
  //
  // v3.84.0: …unless that slug already belongs to a DIFFERENT source. The slug
  // is lossy (80-char cut, non-ASCII dropped, extension stripped), so two
  // different files could land on one summary and merge silently. See
  // resolveSummaryPath for what counts as evidence of a different source.
  const resolvedSummary = await resolveSummaryPath(domain, originalName);
  const summarySlug = resolvedSummary.summarySlug;
  let summaryPath = resolvedSummary.summaryPath;
  if (resolvedSummary.warning) {
    console.warn(`[ingest] ${resolvedSummary.warning}`);
    warnings.push(resolvedSummary.warning);
  }

  // Before anything is saved or spent: can this ingest finish writing? A wiki
  // built elsewhere may have a file where a folder should be, a log.md that is
  // a folder or a link, or a read-only folder. Each would otherwise fail AFTER
  // every paid call (see ingest-preflight.js). A missing log.md, index.md or
  // page folder is not a problem: those are created.
  await assertIngestCanWrite(domain, summaryPath);

  // Read the source's text before anything is saved or spent. What cannot be read is
  // refused here: a damaged or picture-only PDF, a Word file or a photo renamed .txt, a
  // file with next to nothing in it (the model would write pages from the file name
  // alone). raw/ is untouched, so an earlier original of the same name stays (until
  // v4.22.0 the bad file replaced it first and was then deleted).
  progress(4, 'Extracting text from document…');
  const buffer = await readFile(filePath);
  const MIN_TEXT_LEN = 200;          // empirical: useful sources are far longer
  let extracted;
  try {
    extracted = await textFromBuffer(buffer, originalName);
  } catch (err) {
    throw new Error(
      `Could not extract text from "${originalName}". ` +
      `${extractionFailureAdvice(sourceKind(originalName))} ` +
      `(Underlying error: ${String((err && err.message) || err).slice(0, 200)})`
    );
  }
  const fullText = extracted.text;
  const notText = extracted.pdf ? null : whyNotText(fullText, { otherEncoding: extracted.notUtf8 === true });
  if (notText) throw new Error(`"${originalName}" ${notText} Nothing was sent to the AI and nothing was charged.`);
  if (!fullText || fullText.trim().length < MIN_TEXT_LEN) {
    const got = fullText ? fullText.trim().length : 0;
    throw new Error(
      `"${originalName}" yielded only ${got} characters of text — too little to ` +
      `produce meaningful wiki pages. ${emptySourceAdvice(sourceKind(originalName))} ` +
      `Nothing was saved, so you can add it again after fixing it.`
    );
  }
  {
    const notes = extracted.notUtf8 ? [notUtf8Notice(originalName)]
      : extracted.strayBytes ? [strayBytesNotice(originalName, extracted.strayBytes)]
        : extracted.pdf ? [unreadPagesNotice(originalName, extracted.pdf), rightToLeftNotice(originalName, extracted.pdf)] : [];
    for (const note of notes.filter(Boolean)) {
      console.warn(`[ingest] ${note}`);
      warnings.push(note);
      progress(5, note);
      unread = `${unread} ${note}`.trim();
    }
  }

  // Save to raw/
  progress(6, 'Saving source file…');
  const rawDir = rawPath(domain);
  await mkdir(rawDir, { recursive: true });
  const destPath = path.join(rawDir, originalName);
  // v3.0.1-beta.8: atomic raw save so a kill mid-write doesn't leave a
  // half-saved PDF in raw/ that the duplicate-check (routes/ingest.js)
  // then blocks future retries on.
  await writeFileAtomic(destPath, buffer);

  // Track 7 Part II: index this ingest in the raw manifest.
  //
  // BEST-EFFORT, and that contract is load-bearing — same rule as the MCP
  // audit log and the `onWarn` channel. An ingest whose pages are on disk
  // must NEVER be reported as failed because a bookkeeping line did not
  // append; appendManifestRecord swallows its own errors and returns false.
  // Deliberately fire-and-forget on the hash too: hashing a 126 MB PDF is
  // not worth delaying the user's ingest for, so the record carries the
  // bytes/mtime immediately and the sha256 when it lands.
  //
  // The manifest lives inside wiki/ and therefore SYNCS, while the blob in
  // raw/ stays local (gitignored). That is the point: a second machine can
  // then say "this summary came from report.pdf, 2.4 MB, ingested 12 March
  // — not on this machine" instead of having no idea it ever existed.
  //
  // The manifest is read BEFORE this ingest adds its own line, to tell whether these
  // exact bytes were ingested here before (findCompletedIngest). If so, existing pages
  // take no new wording: a model rewords and finds new vocabulary on every reading, so
  // otherwise an identical source grows the wiki for ever. Nothing is blocked and no
  // call is skipped. The hash is awaited for this, about a second on a 126 MB file.
  const sourceHash = await hashRawSource(destPath);
  // Which model this run will use. The test seam names its own; a provider failure here
  // is reported properly by the first call, so it only means "cannot tell" for now.
  let plannedModel = typeof opts?.buildModel === 'string' ? opts.buildModel : null;
  if (!plannedModel && !(opts && typeof opts.llm === 'function')) {
    try { const i = getProviderInfo(); plannedModel = answeringModel(i.provider, i.model); } catch { plannedModel = null; }
  }
  // The WHOLE text, past what the model reads, stays beside the summary (source-text.js).
  // A failure costs the person nothing they had: it is said, and the pages stand.
  const keepText = async (summary) => {
    try { await keepSourceText(domain, { summaryPath: summary, text: fullText }); return []; }
    catch (err) { return [`The full text of "${originalName}" was not kept: ${String((err && err.message) || err).slice(0, 200)}. Its pages were saved.`]; }
  };
  const repeatPlan = await planRepeatIngest(domain, sourceHash, plannedModel, { sourceText: () => fullText.slice(0, 80_000) });
  // The person asked for the pages an earlier run could not write, and nothing else (the
  // press on the source's row, which shows its price): the same work a 'gaps' reading does.
  const onlyUnwritten = opts && typeof opts.onlyUnwritten === 'string' ? opts.onlyUnwritten : null;
  if (onlyUnwritten) {
    const mine = repeatPlan.sameContent && leftByThisSource(await readManifest(domain), onlyUnwritten, sourceHash);
    const left = mine ? await unwrittenPages(domain, onlyUnwritten) : [];
    if (!left.length) throw new Error(`No page of "${originalName}" is waiting to be written. Nothing was sent to the AI and nothing was charged.`);
    repeatPlan.kind = 'gaps';
    repeatPlan.fill = left;
  }
  const fill = repeatPlan.kind === 'gaps' ? repeatPlan.fill || null : null;
  // They belong to the summary that names them, whatever this copy of the file is called.
  if (fill) summaryPath = onlyUnwritten || repeatPlan.previous.summaryPath;
  // See planRepeatIngest: only another model's reading may bring in new wording.
  const repeatSource = repeatPlan.sameContent && repeatPlan.kind !== 'other-model' && repeatPlan.kind !== 'key-facts';
  if (repeatPlan.kind === 'nothing') {
    // No call, no cost. What is known without a model is still put right.
    const summaryRel = repeatPlan.previous.summaryPath;
    const fixed = await repairSummaryLayout(domain, summaryRel, {
      title: path.basename(repeatPlan.previous.filename, path.extname(repeatPlan.previous.filename)),
      source: repeatPlan.previous.filename,
    });
    const notice = fixed.length
      ? `This source's content has not changed and this model has already read it, so no AI call was made. The summary gained its missing ${fixed.join(' and ')}, at no cost.`
      : `This source's content has not changed and this model has already read it, so no AI call was made and nothing was charged. Pick another model to read it again.`;
    const notKept = await keepText(summaryRel);
    if (fixed.length) await appendLog(domain, `## [${localDateStamp()}] repair | ${originalName}\nThe summary gained its missing ${fixed.join(' and ')}. No AI call.\n`);
    // The gate was read on these bytes and said no: record it, so a batch estimate without
    // the bytes stops pricing "one more reading (at most)" for this source (no call made).
    if (repeatPlan.gateCheckedFalse) {
      await appendManifestRecord(domain, {
        filename: repeatPlan.previous.filename, sha256: sourceHash, bytes: buffer.length, summaryPath: summaryRel,
        ingestedAt: new Date().toISOString(), completed: true, model: repeatPlan.previous.model || plannedModel || undefined,
        keyFacts: keyFactsVersionFor(originalName), noCall: true,
      });
    }
    progress(100, 'Nothing to do');
    return {
      title: originalName,
      pagesWritten: fixed.length ? [summaryRel] : [],
      changes: [],
      warnings: [notice, ...notKept],
      truncated: false,
      tokenUsage: { calls: 0, inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cacheWriteTokens: 0, provider: null, model: null },
      newPagesToCompare: null,
      nothingToChange: true,
    };
  }
  const manifestRecord = {
    filename: originalName,
    sha256: sourceHash,
    bytes: buffer.length,
    summaryPath,
  };
  appendManifestRecord(domain, { ...manifestRecord, ingestedAt: new Date().toISOString(), completed: false })
    .catch(() => { /* best-effort: never surfaces to the user */ });

  const TEXT_CAP = 80_000;
  const truncated = fullText.length > TEXT_CAP;
  const text = fullText.slice(0, TEXT_CAP);
  if (truncated) {
    const msg = `Source was ${fullText.length.toLocaleString()} chars; only the first ${TEXT_CAP.toLocaleString()} were processed. Information past that point was not seen by the AI.`;
    console.warn(`[ingest] ⚠ ${msg}`);
    warnings.push(msg);
    progress(8, `⚠ Source truncated to ${TEXT_CAP.toLocaleString()} chars — see warnings.`);
  }
  {
    const tableWarning = tableDataWarning(text);
    if (tableWarning) { console.warn(`[ingest] ${tableWarning}`); warnings.push(tableWarning); }
  }

  // ── PRE-FLIGHT: say it BEFORE the money is spent ──────────────────────────
  //
  // The maintainer's failed ingest was a ~98 KB source capped to 80,000 chars,
  // and the only thing the app said before spending anything was "Saving
  // source file…". The failure then arrived after the planning call, phrased
  // as though the provider had hiccupped.
  //
  // This is the ONE fact worth having before the first paid call: a source at
  // the cap is the size class where the page-planning step is most likely to
  // run past the model's response limit, and the remedy (split it) is far
  // cheaper to apply BEFORE an ingest than after a failed one. It is a
  // heads-up, not a refusal — the ingest proceeds exactly as before.
  //
  // THRESHOLD is the cap minus 10%, so a source that is merely NEAR the cap
  // is covered too; a source over the cap is covered by definition (it is
  // also already warned about by the truncation entry above, which says a
  // different thing — what was DROPPED, rather than what may FAIL).
  //
  // It goes through the standard `warnings[]` contract (CLAUDE.md: "if the
  // pipeline drops, redirects, renames, or flattens something ... it MUST push
  // a user-visible entry into warnings[]" — the same channel, used here for a
  // risk rather than an edit) AND through `progress`, because a run that
  // THROWS never returns its warnings array and the progress stream is the
  // only surface that survives a failure.
  const PREFLIGHT_WARN_CHARS = Math.round(TEXT_CAP * 0.9);
  if (fullText.length >= PREFLIGHT_WARN_CHARS) {
    const atOrOver = truncated ? 'over' : 'close to';
    const preflight =
      `This source is ${fullText.length.toLocaleString()} characters — ${atOrOver} the ` +
      `${TEXT_CAP.toLocaleString()}-character limit The Curator sends to the AI. Sources this ` +
      `size are where the page-planning step is most likely to run past the model's ` +
      `response-length limit. If adding this source fails while planning, split the source into ` +
      `smaller parts (e.g. by chapter) and add each separately.`;
    console.warn(`[ingest] ⚠ ${preflight}`);
    warnings.push(preflight);
    progress(9, preflight);
  }

  // Is a SECOND Curator serving this same knowledge folder right now? Read
  // once, here, before any paid call, for two consumers: the outline-failure
  // message (which names it as a contributing condition) and nothing else.
  //
  // Deliberately NOT a refusal and deliberately not a warning of its own —
  // the shell's banner is where the user is told to quit one; repeating it in
  // every ingest's warnings list would make an ordinary, deliberate
  // configuration look like a per-ingest defect. Never throws.
  let otherInstances = [];
  try { otherInstances = await listOtherInstances(); } catch { otherInstances = []; }

  // v3.0.1-beta.1: scan the source for explicit author markers. The LLM's
  // REQUIRED COVERAGE rule asks it to include the originator, but real LLM
  // runs sometimes omit the author when the source is heavily technical and
  // the byline is buried in YAML frontmatter or a bio paragraph. This
  // heuristic-based fallback runs against the raw text + the original
  // filename and ensures the validator can inject any missing originator
  // entity pages. Best-effort: empty array if nothing detected.
  const originatorHints = extractAuthorHints(fullText);
  if (originatorHints.length > 0) {
    console.error(`[ingest] Detected originator hints: ${originatorHints.join(', ')}`);
  }

  // Load schema and current index; schemaFor marks non-user domain headings in CLAUDE.md as data, not system instructions.
  const schema = await schemaFor(domain);
  const index = await readIndex(domain);
  const today = new Date().toISOString().slice(0, 10);

  // Read existing entity/concept filenames — passed to LLM prompts so it reuses
  // existing pages rather than creating near-duplicate files on every ingest.
  const wikiDir = wikiPath(domain);
  const existingFiles = {
    entities: await readdir(path.join(wikiDir, 'entities')).then(f => f.filter(x => x.endsWith('.md'))).catch(() => []),
    concepts:  await readdir(path.join(wikiDir, 'concepts')).then(f => f.filter(x => x.endsWith('.md'))).catch(() => []),
  };

  // v3.0.16: the inventory embedded in PROMPTS is capped and ranked by
  // relevance to this source (see capExistingFilesForPrompt). `existingFiles`
  // itself stays FULL — redirectSemanticDuplicates below must keep scanning
  // every on-disk slug, since it is the safety net that covers anything the cap
  // drops. On a domain small enough to fit the budget, promptFiles holds the
  // same arrays and every rendered prompt is byte-identical to pre-v3.0.16.
  const capped = capExistingFilesForPrompt(existingFiles, text);
  // Carry the brain's label on promptFiles so every builder marks brain-sourced blocks without changing signatures or ordinary prompts.
  const promptFiles = { ...capped.files, label: await labelFor(domain) };
  for (const w of capped.warnings) {
    console.warn(`[ingest] ${w}`);
    warnings.push(w);
  }
  // v3.83.0: the builders cap the embedded index themselves (indexForPrompt);
  // this only reports it, once per ingest, on stderr — no user-visible
  // warning (see the block comment above INDEX_PROMPT_BUDGET_CHARS).
  const indexView = indexForPrompt(index, text);
  if (indexView.truncated) {
    console.error(`[ingest] index shortened for prompt: ${indexView.kept}/${indexView.total}`);
  }

  // A hard-data source that updates pages the wiki already has: what those pages say
  // now, so the page-writing step can add the new or changed facts with their version
  // or period beside the old ones (existing-facts.js). Free and deterministic. Never for
  // a prose source (keyFactsGate), an empty domain, or a reading of bytes already
  // ingested (planRepeatIngest owns that), so those prompts stay byte-identical.
  let factsSelection = [];
  if (keyFactsGate(text) && !repeatPlan.sameContent && (existingFiles.entities.length || existingFiles.concepts.length)) {
    factsSelection = await existingFactsFor(wikiDir, existingFiles, text);
  }
  const existingFacts = renderExistingFactsBlock(factsSelection, originalName);
  const updates = existingFacts
    ? { selection: factsSelection, block: existingFacts, note: renderExistingFactsOutlineNote(factsSelection) }
    : null;
  if (updates) console.error(`[ingest] existing pages this source updates: ${factsSelection.map((s) => s.path).join(', ')} (${existingFacts.length} chars)`);

  // v3.0.16: real token spend, gathered out-of-band from every LLM call this
  // ingest makes (including retries and model-fallback rungs).
  //
  // `opts.onUsage` (additive) mirrors each call to the caller AS IT LANDS.
  // `result.tokenUsage` below is only reachable when the ingest RETURNS, so a
  // cancelled or failed ingest would otherwise take every call it already paid
  // for with it — which is exactly how the batch queue came to report a
  // cancelled item as having cost $0.
  const usage = makeUsageAccumulator(
    (opts && typeof opts.onUsage === 'function') ? opts.onUsage : null
  );

  let result;
  // Is there a page with text at this path already? Then the AI's silence about it is no stub.
  const hasText = async (page) => {
    const rel = withMdExtension(page);
    let there;
    try { there = await readFile(path.join(wikiDir, rel), 'utf8'); } catch { return false; }
    return there.trim() !== '' && (await isUnwrittenPage(domain, rel, there)) === null;
  };

  // ── Single-pass attempt (works for most documents) ─────────────────────────
  let usedMultiPhase = false;
  let spend = null;   // only a run that writes the pages left over has a limit
  let singlePassFailed = false;

  // Large inputs reliably overflow the output token window in single-pass.
  // Skip straight to multi-phase to avoid two wasted API calls.
  if (fill) {
    singlePassFailed = true;
  } else if (text.length > MULTI_PHASE_INPUT_THRESHOLD) {
    console.error(`[ingest] Input text ${text.length} chars — skipping single-pass, going straight to multi-phase.`);
    singlePassFailed = true;
  }

  if (!singlePassFailed) try {
    throwIfCancelled(signal);
    progress(15, 'AI is analyzing the document…');
    const raw = (await llm(
      schema,
      buildPrompt(today, index, promptFiles, originalName, text, false, isOverwrite, summaryPath, existingFacts),
      65536,
      'json',
      (msg) => progress(15, msg, 'wait'),
      // No cache breakpoint here: single-pass is ONE call, and an Anthropic
      // cache write costs 1.25x the base input rate — marking a prefix that is
      // used exactly once would make this call MORE expensive, not less.
      { onUsage: usage.onUsage, signal }
    )).trim();

    try {
      result = parseJSON(raw);
    } catch (firstErr) {
      console.warn(`[ingest] First parse failed — response ${raw.length} chars. ${firstErr.message.slice(0, 120)}`);

      // If the response is already large, a strict-brevity retry will produce a
      // similarly large (and similarly broken) response — skip it and go straight
      // to multi-phase, which handles content in small, reliable batches.
      const responseLimit = keyFactsGate(text) ? SINGLE_PASS_RESPONSE_LIMIT_KEY_FACTS : SINGLE_PASS_RESPONSE_LIMIT;
      if (raw.length > responseLimit) {
        console.warn(`[ingest] Response ${raw.length} chars > ${responseLimit} limit — skipping retry, switching to multi-phase.`);
        singlePassFailed = true;
      } else {
        // Short response that failed to parse — retry with maximum brevity
        console.warn(`[ingest] Retrying with strict brevity…`);
        throwIfCancelled(signal);
        progress(15, 'Retrying with brevity constraints…');

        const raw2 = (await llm(
          schema,
          buildPrompt(today, index, promptFiles, originalName, text, true, isOverwrite, summaryPath, existingFacts),
          65536,
          'json',
          (msg) => progress(15, msg, 'wait'),
          { onUsage: usage.onUsage, signal }
        )).trim();

        try {
          result = parseJSON(raw2);
        } catch (secondErr) {
          console.warn(`[ingest] Both single-pass attempts failed. Switching to multi-phase...`);
          singlePassFailed = true;
        }
      }
    }
  } catch (err) {
    // A cancel must NEVER fall through to multi-phase: that ladder is the most
    // expensive one in the file (an outline call plus one call per batch), so
    // "recovering" a cancellation here would spend more than doing nothing at
    // all. Checked first, before the token-limit gate.
    if (isAbortError(err)) throw err;
    // v3.0.1-beta.15: an output-token-limit error on the single-pass call is
    // recoverable — multi-phase splits the work into small batches that each
    // stay well under the cap. Fall through to it instead of failing the whole
    // ingest. All other errors (rate limits, network, auth) are genuinely fatal
    // and re-thrown unchanged.
    if (/output token limit/i.test(err.message || '')) {
      console.warn('[ingest] Single-pass hit the output token limit — switching to multi-phase.');
      warnings.push('The document was too large for a single AI pass — switched to the chunked (multi-phase) importer automatically.');
      singlePassFailed = true;
    } else {
      throw err;
    }
  }

  // ── A follow-up that came back as the summary only (see followupRetry) ──────
  let followup = null;
  let replyNodePages = null;
  if (!singlePassFailed && result) {
    replyNodePages = nodePageCount(result);
    // An empty domain has nothing to cover, so a first ingest never reaches a retry.
    if (replyNodePages === 0 && !repeatPlan.sameContent) {
      const covered = coveredExistingTopics(text, existingFiles);
      // A STRONG page this source updates counts as covered too (named in the prompt
      // above), in a source long enough for the original trigger (FOLLOWUP_MIN_CHARS):
      // one shared identifier in a short note is not a follow-up (audit 2026-11-14).
      if (text.length >= FOLLOWUP_MIN_CHARS) {
        for (const u of factsSelection) if (u.strong && !covered.some((c) => c.path === u.path)) covered.push({ path: u.path, mentions: 0 });
      }
      if (covered.length) {
        const out = await followupRetry({
          llm, schema, first: result, covered, usage, signal, progress,
          prompt: buildPrompt(today, index, promptFiles, originalName, text, false, isOverwrite, summaryPath, existingFacts),
          buildModel: plannedModel,
        });
        result = out.result;
        followup = out.record;
        replyNodePages = nodePageCount(result);
        console.warn(`[ingest] Follow-up retry: ${out.notice}`);
        warnings.push(out.notice);
      }
    }
  }

  // ── Multi-phase fallback ───────────────────────────────────────────────────
  if (singlePassFailed) {
    usedMultiPhase = true;
    let outline = null;
    if (fill) {
      const one = fill.length === 1;
      progress(10, `Writing ${one ? 'the page' : `the ${fill.length} pages`} the AI did not write before…`);
      let title = '';
      try { title = (/^#[ \t]+(\S.*)$/m.exec(await readFile(path.join(wikiDir, summaryPath), 'utf8')) || [])[1] || ''; } catch { title = ''; }
      outline = { title: title && fill[0].path !== summaryPath ? title.trim() : path.basename(originalName, path.extname(originalName)), pages: fill };
    } else if (!result) {
      progress(10, 'Large source — switching to multi-phase mode…');
    }
    throwIfCancelled(signal);
    if (fill) spend = await spendLimitFor(domain, { model: plannedModel, text: fullText, pages: fill.length, shownUsd: opts && opts.shownUsd, totals: usage.totals });
    const writeAll = outline ? writePlannedPages.bind(null, outline, null) : ingestMultiPhase;
    result = await writeAll(
      schema, today, index, existingFiles, originalName, text, isOverwrite, progress, summaryPath,
      warnings, originatorHints, promptFiles, usage.onUsage, llm, signal,
      // The narration context. `calls` is a function so every emission reads
      // the LIVE count from the accumulator every provider call already feeds.
      { startedAt: ingestStartedAt, calls: () => usage.totals.calls, otherInstances },
      updates, { hasText, spend },
    );
  } else {
    // v3.0.1-beta.1: single-pass also runs through the outline validator so a
    // missing/non-canonical summary page is patched the same way as multi-phase.
    // Originator hints are passed in so an omitted author entity is injected
    // before write.
    // The single-pass response shape is {title, pages:[{path, content, summary?}]}.
    //
    // v3.0.16: run the Phase-2-style path reconciliation FIRST. Single-pass hits
    // the same class of defect (the model returning a second, invented summary),
    // and validateOutline's remedy there is to DROP the extra — which discards
    // content the user paid for, because unlike an outline entry a single-pass
    // entry carries the page body. Reconciling first merges the stray into the
    // canonical summary, after which validateOutline sees exactly one canonical
    // summary and is a no-op for that check. plannedPaths is the response's own
    // path set, since in single-pass the pages ARE the plan — so the
    // "not in the plan" warning can never fire spuriously here.
    {
      const rec = reconcileGeneratedPages(result.pages, {
        summaryPath,
        plannedPaths: (result.pages || []).map(p => p && p.path).filter(Boolean),
      });
      result.pages = rec.pages;
      for (const w of rec.warnings) {
        console.warn(`[ingest] Single-pass path check: ${w}`);
        warnings.push(w);
      }
    }

    const validated = validateOutline(result, summaryPath, originalName, originatorHints, { existingFiles, singlePass: true });
    result = validated.outline;
    for (const w of validated.warnings) {
      console.warn(`[ingest] Outline validator: ${w}`);
      warnings.push(w);
    }

    // Same spelling guard as multi-phase. Here each entry carries its page body,
    // so a fold stays in the list and composes at write time.
    const semDupe = redirectSemanticDuplicates(result, existingFiles);
    for (const w of semDupe.warnings) {
      console.warn(`[ingest] Semantic-dupe guard: ${w}`);
      warnings.push(w);
    }
  }

  result.pages = keepRepeatedPages(result.pages, warnings);

  // v3.0.1-beta.1: if the validator injected pages in single-pass mode that
  // never got content (the LLM emits {path, content}; the validator emits
  // {path, summary} as plan-only entries), fill them with a stub so the file
  // isn't empty. Multi-phase doesn't hit this path because Phase 2 generates
  // content for every validator-injected page before this point.
  //
  // v3.84.0: a content-less entity/concept whose file ALREADY EXISTS on disk is
  // left out of the write instead — merging a placeholder into a real page only
  // pollutes it, and the existing page already makes its [[links]] resolve.
  // The warning now names the check that actually added the page (it blamed
  // the originator-hint validator for trunk pages too).
  {
    const keep = [];
    for (const page of result.pages) {
      if (page && (!page.content || !page.content.trim())) {
        if (page.path === summaryPath) {
          console.warn('[ingest] Summary page had no content — generating stub.');
          if (!(await hasText(summaryPath))) warnings.push(`Summary page "${summaryPath}" had no content from the AI — wrote a stub. Add the source again to fix.`);
          page.content = `# ${summarySlug}\n\n> ⚠ **Stub summary — AI did not produce content for this page.**\n> Add "${originalName}" again to fix.\n\nSource: ${originalName}\nDate Ingested: ${today}\nTags: stub, type/summary\n`;
        } else if (page.path.startsWith('entities/') || page.path.startsWith('concepts/')) {
          let exists = false;
          try { await readFile(path.join(wikiDir, withMdExtension(page.path)), 'utf8'); exists = true; } catch { /* absent */ }
          if (exists) {
            console.error(`[ingest] Plan-only page already exists on disk — left as is: ${page.path}`);
            continue;
          }
          const by = page.injectedBy === 'trunk'
            ? 'by the trunk-page check (a parent for several related pages)'
            : page.injectedBy === 'originator'
              ? `by the originator check (an author or speaker named in the source)`
              : 'to the plan by The Curator';
          console.warn(`[ingest] Plan-only page had no content — generating stub: ${page.path}`);
          warnings.push(`Page "${page.path}" was added ${by} but the AI wrote no content for it — wrote a stub page. Add the source again to populate.`);
          page.content = stubPageContent(page.path, page.summary, originalName);
        }
      }
      keep.push(page);
    }
    result.pages = keep;
  }

  // v3.84.0: the summary's `source:` frontmatter is built from an inline
  // `Source:` line (injectFrontmatter). When the model wrote none at all, the
  // uploaded filename IS the source, so supply it — otherwise the reader cannot
  // find the original and resolveSummaryPath cannot tell whose summary it is.
  // Any `source:` line already present (any case) is left to the model.
  for (const page of result.pages) {
    if (!page || typeof page.path !== 'string' || !page.path.startsWith('summaries/')) continue;
    if (typeof page.content !== 'string' || !page.content.trim()) continue;
    if (/^---\r?\n/.test(page.content)) continue;           // frontmatter supplied — not ours to edit
    page.content = withSourceLine(page.content, originalName);
  }

  // F4 (2026-12-07): the source's OWN publication date, when the source states
  // it (frontmatter, a "Published:"/"Date:" line or a byline at its top) —
  // read deterministically from the source text, never asked of the model
  // (the prompts and the batch prefix are unchanged), never the ingest day.
  // It reaches the summary's frontmatter as `published:` only when this
  // ingest CREATES the summary (writePage ignores it on an existing page).
  const statedPublished = statedDateInSource(fullText, { today: localDateStamp() });
  if (statedPublished) console.error(`[ingest] publication date stated by the source (${statedPublished.how}): ${statedPublished.date}`);

  // Write all wiki pages — collect canonical paths (writePage may redirect
  // dr-tali-rezun.md → tali-rezun.md, concepts/google.md → entities/google.md, etc.)
  // Each writePage now returns a change record {canonPath, status, bytesBefore,
  // bytesAfter, sectionsChanged, bulletsAdded} — collected for the result panel.
  // v3.0.1-beta.1: writeRecords[i] is aligned 1:1 with result.pages[i] (or null
  // when writePage refused the input) so indexEntriesFrom can look up the LLM's
  // per-page `summary` text by post-write canonical path.
  progress(90, `Writing ${result.pages.length} wiki pages to disk…`);
  const canonicalPaths = [];
  const changes = [];
  const writeRecords = [];
  const writeFailures = [];
  let repeatLeftOut = 0;
  const plannedFolds = new Map(
    (Array.isArray(result.outlinePages) ? result.outlinePages : [])
      .filter(p => p && p[FOLDED_FROM])
      .map(p => [withMdExtension(p.path), p[FOLDED_FROM]])
  );
  for (const page of result.pages) {
    // v3.0.16: writePage refusals and path auto-corrections now surface to the
    // user instead of dying in a console line — a discarded page means content
    // the user paid for silently vanished.
    // A fold is on the entry itself (single-pass) or on its plan entry
    // (multi-phase: the batch reply is a new object naming the redirected path).
    const foldedFrom = page[FOLDED_FROM] || plannedFolds.get(withMdExtension(page.path));
    // One page that cannot be written (a page file that is a link or a folder,
    // a disk error) must not throw away every other page this run paid for:
    // it is named in a warning and the rest are written. Only when NOT ONE page
    // could be written does the ingest fail, below.
    let record;
    try {
      record = await writePage(domain, page.path, page.content, {
        onWarn: (w) => warnings.push(w),
        splitHeadings: true,   // fresh model output: a swallowed template heading may be split
        ...(statedPublished && page.path === summaryPath ? { published: statedPublished.date } : {}),
        ...(foldedFrom ? { foldedFrom } : {}),
        ...(fill ? { onlyUnwritten: true } : {}),
        ...(repeatSource ? { repeatSource: true, onLeftOut: (n) => { repeatLeftOut += n; } } : {}),
      });
    } catch (err) {
      record = null;
      writeFailures.push({ path: page.path, message: String(err && err.message || err).slice(0, 200) });
      const msg = `The page "${page.path}" could not be saved, so its content did not make it into the wiki (${String(err && err.message || err).slice(0, 200)}).`;
      console.warn(`[ingest] ${msg}`);
      warnings.push(msg);
    }
    writeRecords.push(record ? { originalPath: page.path, record } : null);
    if (record) {
      canonicalPaths.push(record.canonPath);
      // Two entries landing on one page are one row in the change list.
      const sameIngest = page[FOLDED_FROM] ? changes.find(c => c.canonPath === record.canonPath) : null;
      if (sameIngest) {
        sameIngest.status = sameIngest.status === 'created' ? 'created' : record.status === 'unchanged' ? sameIngest.status : 'updated';
        sameIngest.bytesAfter = record.bytesAfter;
        sameIngest.bulletsAdded += record.bulletsAdded;
        sameIngest.sectionsChanged = [...new Set([...sameIngest.sectionsChanged, ...record.sectionsChanged])];
      } else {
        changes.push(record);
      }
    }
  }

  if (writeFailures.length > 0 && canonicalPaths.length === 0) {
    throw new Error(
      `The AI's reply was received (and charged), but not one of its ${writeFailures.length} page(s) could be saved: ` +
      `${writeFailures[0].message}. Check that the domain's wiki folder is writable, then add the source again.`
    );
  }

  // Which pages this ingest created, beside the wiki rather than in it, so the next
  // duplicate scan compares them first. Written here because the pages are on disk
  // now, whatever happens below. Never fails an ingest.
  const createdPages = createdPageKeys(changes);
  await recordRecentNewPages(domain, createdPages, wikiDir);

  // Every page of this ingest is on disk now, so a link to one written later can
  // resolve. Before the backlink sync below, which reads these lists.
  // From here on the pages are on disk and the calls are paid for. A step below
  // that fails (a file changed under us, a disk error) is said in a warning and
  // the ingest goes on: it never throws the paid result away.
  const afterWrite = async (what, fn, sink = warnings) => {
    try { return await fn(); } catch (err) {
      const msg = `${what} did not finish (${String(err && err.message || err).slice(0, 200)}). The pages above were saved; run Wiki health to tidy what is left.`;
      console.warn(`[ingest] ${msg}`);
      sink.push(msg);
      return null;
    }
  };
  await afterWrite('Tidying the new pages\' links', () => tidyWrittenLinks(domain, canonicalPaths));

  let fillResult = null;
  let gapsLeft = null;
  if (repeatPlan.kind === 'key-facts') {
    // Said as it is: the reading is recorded whatever it wrote, so the promise holds.
    let wroteKeyFacts = false;
    try { wroteKeyFacts = /^##[ \t]+Key Facts[ \t]*$/m.test(await readFile(path.join(wikiPath(domain), summaryPath), 'utf8')); } catch { wroteKeyFacts = false; }
    warnings.push(wroteKeyFacts
      ? `This source's content has not changed, and this model read it before the wiki kept a source's figures. ` +
        `This one extra reading added its Key Facts, new pages and what was mostly new to a page; no existing text changed. ` +
        `Adding the source again with this model makes no AI call.`
      : `This source's content has not changed, and this model read it before the wiki kept a source's figures. ` +
        `This one extra reading found no figures to add to a Key Facts section; it added only what was mostly new to a page, and no existing text changed. ` +
        `Adding the source again with this model makes no AI call.`);
  }
  if (repeatPlan.kind === 'other-model') {
    warnings.push(
      `This source's content has not changed, and ${repeatPlan.previous.model || 'an earlier model'} read it before. ` +
      `This reading added new pages and what was mostly new to a page; no existing text changed.`
    );
  }
  if (fill) {
    const written = changes.filter((c) => c.status === 'updated').length;
    const still = (await unwrittenPages(domain, summaryPath)).length;
    fillResult = { written, stopped: Boolean(spend && spend.stopped) };
    gapsLeft = still;
    warnings.push(
      `The AI was asked again only for the ${fill.length} page${fill.length === 1 ? '' : 's'} it had not written: ${written} written, ${still} still not. ` +
      `No other page changed.${still && !fillResult.stopped ? ' Another AI model may do better.' : ''}`
    );
  } else if (repeatSource) {
    warnings.push(
      `This source was already added to this domain (same content), so existing pages kept their text and took ` +
      `no new wording (${repeatLeftOut} passage${repeatLeftOut === 1 ? '' : 's'} left out), including any page reported ` +
      `as merged above. New pages were still created. To change a page, edit it or change the source.`
    );
  }

  // Post-write: reconcile the summary's "Entities Mentioned" with every entity
  // page actually written this ingest. Uses canonical paths so redirected slugs
  // (dr-tali-rezun → tali-rezun) appear correctly in the summary and backlinks.
  progress(93, 'Syncing entity backlinks…');
  // Only the pages left over were asked for: the summary lists them already, and every link
  // back to it is in the stubs they replace, so no other page, and not the index, is touched.
  const summaryCanonPath = fill ? undefined : canonicalPaths.find(p => p.startsWith('summaries/'));
  if (summaryCanonPath) await afterWrite('Updating the summary\'s page lists', async () => {
    await syncSummaryEntities(domain, summaryCanonPath, canonicalPaths);
    // What the model left off, added without touching a line it wrote. A title and a
    // source are known without asking, and Key Takeaways come from this run's reply.
    const replySummary = result.pages.find((p) => p && p.path === summaryPath);
    const parsedTitle = typeof result.title === 'string' ? result.title : null;
    await repairSummaryLayout(domain, summaryCanonPath, {
      title: parsedTitle || path.basename(originalName, path.extname(originalName)),
      source: originalName,
      incoming: replySummary && typeof replySummary.content === 'string' ? replySummary.content : undefined,
    });
    // v3.84.0: say so when the summary ON DISK lacks the layout every reader
    // of it assumes. Read back after the write, so it judges what was saved.
    try {
      const saved = await readFile(path.join(wikiDir, summaryCanonPath), 'utf8');
      const w = summaryShapeWarning(summaryCanonPath, saved, originalName);
      if (w) { console.warn(`[ingest] ${w}`); warnings.push(w); }
    } catch { /* unreadable → nothing to judge; never fails an ingest */ }
  });

  // v3.0.1-beta.1: programmatic index merge replaces the old LLM-driven
  // Phase-3 index regeneration. v3.83.0: EVERY page this ingest touched —
  // created, updated or unchanged — that has no row in index.md (by canonical
  // path) gets one; a page already listed is never edited. index.md is
  // RE-READ at merge time (ensurePagesInIndex), not merged into the copy read
  // at the start of this ingest (`index` above is the PROMPT input only), so
  // a row written by anything else during this ingest survives.
  progress(96, 'Updating index…');
  // indexEntriesFrom looks up per-page summary text via writeRecords[i] →
  // pages[i].summary. Multi-phase's batched responses sometimes omit `summary`
  // even though we ask for it; fall back to the outline's planned summary.
  if (Array.isArray(result.outlinePages)) {
    const plannedByPath = new Map(result.outlinePages.map(p => [p.path, p.summary]));
    for (const page of result.pages) {
      if (page && !page.summary && plannedByPath.has(page.path)) {
        page.summary = plannedByPath.get(page.path);
      }
    }
  }
  const indexRecord = fill ? null : await afterWrite('Adding the new pages to index.md', () => ensurePagesInIndex(domain, indexEntriesFrom(result.pages, writeRecords)));
  if (indexRecord) changes.push(indexRecord);

  // v3.0.1-beta.11: post-batch hub-page linkification.
  //
  // After all pages are on disk, scan each concept page just written for
  // "hub" shape — many sibling list items + few existing wikilinks. For each
  // such hub, find plain-text occurrences of OTHER pages' titles/slugs from
  // this same ingest and wrap them in [[brackets]]. Fixes the systematic
  // Haiku failure mode where hub pages list 25 sibling items as plain text
  // because the LLM didn't know their slugs at write time. With this pass
  // running after every batch completes, the slugs are now all on disk and
  // can be linked deterministically.
  //
  // Non-fatal: if anything goes wrong, the warning is logged and the ingest
  // continues — the audit pass below will still report any phantom links.
  try {
    const linkifyReport = await linkifyHubPages(domain, canonicalPaths);
    if (linkifyReport.linksAdded > 0) {
      warnings.push(
        `Hub linkification: added ${linkifyReport.linksAdded} wikilinks across ` +
        `${linkifyReport.hubsModified} hub-shaped concept page(s) to connect them to ` +
        `siblings created in this same run.`
      );
    }
  } catch (linkifyErr) {
    console.warn(`[ingest] Hub linkification failed (non-fatal): ${linkifyErr.message}`);
  }

  // v3.0.1-beta.9: post-write broken-link audit. Surfaces the count of
  // wikilinks that don't resolve to a file on disk, as a warning that flows
  // into the ingest result panel + log entry. This is the actionable signal
  // the user gets WITHOUT needing to run a separate Health scan after every
  // ingest. Surfaced by the deep-test harness which showed ~14-20% broken
  // wikilinks on real Gemini Flash output (mostly LLM mentioning entities
  // in Phase 2 batches that weren't on the page plan in Phase 1).
  //
  // Doesn't FAIL the ingest — it's informational. The broken links remain
  // in the pages; the user can run Health scan → Ask AI to triage them.
  try {
    const brokenAudit = await auditBrokenWikilinks(domain, canonicalPaths);
    if (brokenAudit.brokenCount > 0) {
      const pct = ((brokenAudit.brokenCount / brokenAudit.totalCount) * 100).toFixed(1);
      const samples = brokenAudit.samples.slice(0, 3).map(s => `${s.target}`).join(', ');
      const msg = `${brokenAudit.brokenCount} of ${brokenAudit.totalCount} wikilinks (${pct}%) don't resolve to an existing page. Examples: ${samples}${brokenAudit.samples.length > 3 ? '…' : ''}. Run Wiki Health → Ask AI to fix or strip them.`;
      warnings.push(msg);
    }
  } catch (auditErr) {
    // Non-fatal — broken-link audit is informational only.
    console.warn(`[ingest] Broken-link audit failed (non-fatal): ${auditErr.message}`);
  }

  const writtenSummary = fill ? undefined : canonicalPaths.find((p) => p.startsWith('summaries/'));
  if (writtenSummary) warnings.push(...await keepText(writtenSummary));

  // v3.0.17: collapse repeated same-class warnings BEFORE any consumer sees the
  // array. This is the single chokepoint — the log entry below and the returned
  // `warnings` (which becomes the SSE `done` payload and the result panel) both
  // read from it, so the permanent log gets the same readable report the user
  // sees. See aggregateWarnings for the threshold and what is deliberately
  // left un-aggregated.
  const reportWarnings = aggregateWarnings(warnings);

  // Append to log — use canonical paths for accurate reporting
  const pageList = canonicalPaths.map(p => `  - ${p}`).join('\n');
  const warningSection = reportWarnings.length
    ? `\nWarnings:\n${reportWarnings.map(w => `  - ${w}`).join('\n')}`
    : '';
  // The heading's date is the LOCAL calendar day the write finished (v3.72.1,
  // truth audit F6), not `today` — which is the UTC date the prompts carry.
  // The reader (shared/age.js dayDelta, the sidebar's "x ago" and freshness
  // dot) reads this date as a local calendar day, so a UTC stamp made an
  // ingest at 00:30 in UTC+2 read "yesterday", and an evening ingest west of
  // Greenwich read "dated ahead". `today` itself is left alone: it is inside
  // the batch prompt's byte-stable prefix.
  const logEntry = `## [${localDateStamp()}] ingest | ${result.title}\nPages created or updated:\n${pageList}${warningSection}\n`;
  await afterWrite('Adding this source to log.md', () => appendLog(domain, logEntry), reportWarnings);
  // The pages are on disk: only now does this source count as ingested.
  // Writing only the pages an earlier run missed is no reading of the source: the record
  // keeps that run's model and Key Facts marker, so another model still earns its own.
  await appendManifestRecord(domain, {
    ...manifestRecord,
    ingestedAt: new Date().toISOString(),
    completed: true,
    model: onlyUnwritten ? repeatPlan.previous.model || undefined : usage.totals.model || plannedModel,
    gaps: gapsLeft === null ? warnings.filter((w) => FELL_SHORT_RE.test(w)).length : gapsLeft,
    ...(fillResult ? { fill: fillResult } : {}),
    keyFacts: onlyUnwritten ? repeatPlan.previous.keyFacts : keyFactsVersionFor(originalName),   // one Key Facts reading, whatever it wrote (owner)
    ...(onlyUnwritten ? { noCall: true } : {}),
  });

  // v3.0.16: real token spend for this ingest. stderr, never stdout — this
  // module is imported by the MCP child process (v2.5.2).
  {
    const t = usage.totals;
    console.error(
      `[ingest] Token usage — ${t.calls} call(s) via ${t.provider || 'unknown'}/${t.model || 'unknown'}: ` +
      `${t.inputTokens} in, ${t.outputTokens} out, ` +
      `${t.cachedReadTokens} cached-read, ${t.cacheWriteTokens} cache-write.`
    );
  }

  // How many of the new pages have a pair to compare, for the one line in the result.
  // Dynamic because health-ai.js imports this module. No model call, no wiki write.
  let toCompare = null;
  try {
    const { newPagesToCompare } = await import('./health-ai.js');
    toCompare = await newPagesToCompare(domain, createdPages);
  } catch (err) {
    console.error(`[ingest] Could not count new pages to compare (non-fatal): ${err.message}`);
  }

  // What this source still lacks, said by the outcome line beside what was written.
  const unwritten = fill || warnings.some((w) => /\bstub\b/i.test(w)) ? (await unwrittenPages(domain, summaryPath)).map((p) => p.path) : [];

  progress(100, 'Done!');
  return {
    title: result.title,
    ...(unwritten.length ? { unwritten } : {}),
    ...(fill ? { onlyUnwritten: true } : {}),
    pagesWritten: canonicalPaths,
    changes,    // structured per-file change records (v2.5.0+)
    // user-visible non-fatal issues (v3.0.1-beta.1), same-class-aggregated
    // (v3.0.17) so one repeated slip cannot drown the entries that need action.
    warnings: reportWarnings,
    truncated,  // boolean — was the source longer than TEXT_CAP?
    // Additive (v3.0.16): measured spend across every LLM call this ingest
    // made. The SSE route picks fields explicitly, so this is invisible to
    // existing clients; it exists for measurement + future cost metering.
    //
    // {calls, inputTokens, outputTokens, cachedReadTokens, cacheWriteTokens,
    //  provider, model}. inputTokens EXCLUDES cached tokens on BOTH providers
    // (normalised — see normalizeGeminiUsage in llm.js), so total prompt size is
    // inputTokens + cachedReadTokens + cacheWriteTokens and a cost calculation
    // never has to branch on which provider ran.
    tokenUsage: usage.totals,
    // Additive: entity/concept pages in the single-pass reply the pipeline worked from
    // (null on multi-phase), and the follow-up ladder's record when it ran (else null).
    // Lets a live suite tell the model's choice from a page this code dropped.
    replyNodePages,
    followupRetry: followup,
    // The existing pages whose current facts were shown to the model (existing-facts.js).
    existingFactsShown: updates ? { pages: factsSelection.map((s) => s.path), chars: existingFacts.length } : null,
    // {newPages, comparable, pairs}, or null when no page was created or no comparison could run.
    newPagesToCompare: toCompare,
  };
}

/**
 * Audit broken wikilinks across the wiki after an ingest. Returns the count
 * + first few samples so the caller can surface them as a warning. Reads
 * every page in the wiki once; cheap on small/medium domains.
 *
 * v3.0.1-beta.9 — surfaces a quality signal the user previously had to run
 * Wiki Health to discover. Implementation lives in the ingest module because
 * the timing matters: we want the audit to reflect THIS ingest's writes
 * (which is why we run it AFTER all writePage calls + after the index merge,
 * but BEFORE the log entry — so the count goes into the log entry too).
 *
 * Doesn't dedupe — if `[[bitcoin-mining]]` appears in 5 pages, it counts as 5.
 * That's deliberate: high count = high impact = more reason to investigate.
 */
/**
 * Post-batch hub-page linkification (v3.0.1-beta.11).
 *
 * Some concept pages are inherently HUBS — their job is to enumerate other
 * concepts in the domain (a "curation format library" listing 25 formats,
 * a "memory taxonomy" listing 5 memory types, etc.). The LLM writes these
 * with the item names as plain text (often bold or numbered) instead of
 * `[[wikilinks]]` because, at the moment of writing the hub, it doesn't
 * know the exact slugs that sibling batches will produce. The result is
 * a hub that looks rich in prose but has zero outgoing graph edges to the
 * items it's supposed to organize.
 *
 * This pass runs AFTER every batch has written, when every sibling slug
 * is now on disk. For each "hub-shaped" concept page just written, we
 * scan its body for plain-text mentions of other pages' titles/slugs from
 * this same ingest and wrap them in `[[brackets]]`.
 *
 * Conservative matching (avoid false positives):
 *   - Only operates on CONCEPT pages with ≥5 list items AND ≤2 existing
 *     wikilinks ("hub" pattern — enumerates many things, links to few)
 *   - Matches the page's `# title` (Title Case), else its slug in words — these
 *     are the anchors the LLM uses to refer to sibling pages
 *   - Skips frontmatter, headings, code blocks, inline code, and content
 *     already inside `[[]]`
 *   - Skips self-references (a hub page doesn't link to itself)
 *   - Uses `[[slug|Display Title]]` so the user-visible text stays the
 *     same as the LLM wrote — purely additive change
 */
async function linkifyHubPages(domain, canonicalPaths) {
  const wikiDir = wikiPath(domain);

  // Step 1: build the slug → display title map by reading each page's first
  // heading. The display title is the natural-language form the LLM most
  // likely used when mentioning the page in another page's body.
  const slugToTitle = new Map();
  for (const relPath of canonicalPaths) {
    if (!relPath.startsWith('concepts/') && !relPath.startsWith('entities/')) continue;
    const slug = relPath.split('/').pop().replace(/\.md$/, '');
    try {
      const content = await readFile(path.join(wikiDir, relPath), 'utf8');
      // The # title only. A page the model wrote without one opens on a SECTION
      // heading: taking "Related" or "How It Works" as its name wrapped that word
      // in every hub ("## [[the-curator-team|Related]]"), which also broke the
      // hub's own Related section (Health then reports missing backlinks).
      const titleMatch = content.replace(/```[\s\S]*?```/g, '').match(/^#\s+(.+)$/m);
      const title = titleMatch ? titleMatch[1].trim() : slug.replace(/-/g, ' ');
      slugToTitle.set(slug, title);
    } catch {
      slugToTitle.set(slug, slug.replace(/-/g, ' '));
    }
  }

  let hubsModified = 0;
  let linksAdded = 0;

  for (const relPath of canonicalPaths) {
    if (!relPath.startsWith('concepts/')) continue;  // hub pattern lives on concepts/

    const fullPath = path.join(wikiDir, relPath);
    let content;
    try { content = await readFile(fullPath, 'utf8'); } catch { continue; }

    // Step 2: detect "hub-shaped" pages.
    const listItemCount = (content.match(/^\s*(?:\d+\.|[-*])\s+/gm) || []).length;
    const existingLinkCount = (content.match(/\[\[/g) || []).length;
    if (listItemCount < 5) continue;          // not enough enumeration
    if (existingLinkCount > 2) continue;      // already well-linked

    const selfSlug = relPath.split('/').pop().replace(/\.md$/, '');

    // Critical: we MUST re-split the content between every candidate so a
    // freshly-wrapped `[[slug|Title]]` becomes a protected segment in the
    // NEXT iteration. Otherwise a second candidate's case-insensitive
    // regex matches the lowercase slug INSIDE the wrap we just produced,
    // producing nested malformed brackets (`[[[[microsoft]]` etc.).
    // Discovered during the v3.0.1-beta.11 deep test on the live REAL-1
    // ingest where 30 broken `[[[[X]]` patterns appeared on a single page.
    // Frontmatter stays out of it: a tag is not a mention of a page.
    const frontmatter = (content.match(/^---\n[\s\S]*?\n---\n?/) || [''])[0];
    let modified = content.slice(frontmatter.length);
    let pageLinks = 0;

    for (const [slug, title] of slugToTitle.entries()) {
      if (slug === selfSlug) continue;
      if (!title || title.length < 4) continue;  // skip 1-3 char titles (too noisy)

      // Build the set of display candidates we'll search for. Both the
      // human-readable title and the slug-with-spaces form catch different
      // LLM phrasings.
      const candidates = new Set();
      candidates.add(title);
      candidates.add(slug.replace(/-/g, ' '));

      for (const candidate of candidates) {
        if (!candidate || candidate.length < 4) continue;
        const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Whole-word, case-insensitive. Require a word boundary on each side
        // so "Tools" doesn't match inside "ToolsDirectory" and "RAG" doesn't
        // match inside "DRAGON".
        const re = new RegExp(`\\b${escaped}\\b`, 'gi');

        // Re-split on every candidate iteration. Performance is fine
        // because hubs are small (few KB) and the candidate count is
        // bounded by the number of slugs in this ingest.
        // A heading is protected too: `## [[slug|Related]]` is no longer the
        // section `## Related` that every reader of the page looks for.
        // A table row is protected too (2026-11-14): `[[slug|Title]]` puts a pipe in a cell
        // and splits it, and a Key Facts table is data, not prose to link.
        const segments = modified.split(/(```[\s\S]*?```|`[^`]*`|\[\[[^\]]*\]\]|^#{1,6}[ \t][^\n]*$|^[ \t]*\|[^\n]*$)/gm);
        let candidateLinks = 0;
        for (let i = 0; i < segments.length; i++) {
          if (i % 2 === 1) continue;
          const before = segments[i];
          if (!re.test(before)) continue;
          re.lastIndex = 0;
          segments[i] = before.replace(re, (match) => {
            candidateLinks++;
            return `[[${slug}|${match}]]`;
          });
        }
        if (candidateLinks > 0) {
          modified = segments.join('');
          pageLinks += candidateLinks;
        }
      }
    }

    if (pageLinks > 0) {
      // Write back via writePage so all the safeguards (atomic write,
      // bullet dedup, variant-link normalisation Pass A/B/C) still apply.
      // replace: `modified` is this page with links added, so it IS the page. A
      // reuse would read each linked line as new wording and add it again.
      await writePage(domain, relPath, frontmatter + modified, { replace: true, keepLines: true });
      hubsModified++;
      linksAdded += pageLinks;
    }
  }

  return { hubsModified, linksAdded };
}

async function auditBrokenWikilinks(domain, recentlyWrittenPaths) {
  const wikiDir = wikiPath(domain);
  // Build the slug inventory once
  const entitiesDir = path.join(wikiDir, 'entities');
  const conceptsDir = path.join(wikiDir, 'concepts');
  const summariesDir = path.join(wikiDir, 'summaries');
  const [entityFiles, conceptFiles, summaryFiles] = await Promise.all([
    readdir(entitiesDir).then(f => f.filter(x => x.endsWith('.md'))).catch(() => []),
    readdir(conceptsDir).then(f => f.filter(x => x.endsWith('.md'))).catch(() => []),
    readdir(summariesDir).then(f => f.filter(x => x.endsWith('.md'))).catch(() => []),
  ]);
  const entitySlugs = new Set(entityFiles.map(f => f.slice(0, -3)));
  const conceptSlugs = new Set(conceptFiles.map(f => f.slice(0, -3)));
  const summarySlugs = new Set(summaryFiles.map(f => f.slice(0, -3)));

  // Scan ONLY the pages we just wrote (recentlyWrittenPaths) — keeps the
  // audit narrow to the current ingest's output, not the whole domain.
  let totalCount = 0;
  let brokenCount = 0;
  const samples = [];
  for (const relPath of recentlyWrittenPaths) {
    const full = path.join(wikiDir, relPath);
    let content;
    try { content = await readFile(full, 'utf8'); }
    catch { continue; }
    // Strip code blocks so [[X]] inside ``` isn't counted
    const stripped = content
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`]*`/g, '');
    const linkRe = /\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g;
    let m;
    while ((m = linkRe.exec(stripped)) !== null) {
      totalCount++;
      const target = m[1].trim();
      let resolved;
      if (target.includes('/')) {
        const [folder, slug] = target.split('/', 2);
        if (folder === 'summaries') resolved = summarySlugs.has(slug);
        else if (folder === 'entities') resolved = entitySlugs.has(slug);
        else if (folder === 'concepts') resolved = conceptSlugs.has(slug);
        else resolved = false;
      } else {
        resolved = entitySlugs.has(target) || conceptSlugs.has(target);
      }
      if (!resolved) {
        brokenCount++;
        if (samples.length < 10) samples.push({ source: relPath, target });
      }
    }
  }
  return { totalCount, brokenCount, samples };
}

// Internal helpers exposed for battle-testing (v3.0.1-beta.1).
// Not part of the public API — callers should use ingestFile() instead.
export const __testing = {
  FOLDED_FROM,
  linkifyHubPages,
  buildOutlinePrompt,
  buildPrompt,
  buildBatchPrompt,
  buildBatchPromptParts,
  ANNOUNCED_PRODUCT_RULE,
  slugLineCost,
  stubPageContent,
  isOutputTokenLimit,
  // Source-type-aware refusal advice. Exposed so a suite can execute the
  // classifier and both advice builders for every accepted extension, rather
  // than reaching them only through a full ingest (which needs a provider).
  sourceKind,
  extractionFailureAdvice,
  emptySourceAdvice,
  extractPageArray,
  usablePageArray,
  ingestMultiPhase,
  makeCallUsageProbe,
  reportOutlineUsage,
  CONCISE_PAGE_DIRECTIVE,
  MULTI_PHASE_OUTLINE_TOKENS,
  MULTI_PHASE_BATCH_TOKENS,
  MULTI_PHASE_SINGLE_PAGE_TOKENS,
  BATCH_SIZE,
  TEXT_CAP: 80_000,
};
