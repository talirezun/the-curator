/**
 * Conversation compilation — v2.5.0
 *
 * Compiles a saved chat conversation into wiki pages, treating the dialogue
 * as a source document. Single LLM call (conversations are typically much
 * shorter than ingested PDFs, so multi-phase isn't needed). Reuses the same
 * write pipeline as ingest: writePage → syncSummaryEntities → appendLog.
 *
 * Public API:
 *   compileConversation(domain, conversationId, onProgress?)
 *     → { ok: true,  title, pagesWritten, changes, warnings, spent }
 *     → { ok: false, reason }            (refused before any LLM call — no `spent`)
 *     → { ok: false, error, spent? }     (`spent` whenever a call was billed)
 */

import { localDateStamp } from './local-date.js';
import { readdir, readFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { generateText } from './llm.js';
import {
  parseJSON, isOutputTokenLimit, makeUsageAccumulator, aggregateWarnings, keepRepeatedPages, reconcileGeneratedPages, FOLDED_FROM,
  keyFactsGate, KEY_FACTS_RULE, KEY_FACTS_RULE_STRICT,
} from './ingest.js';
// v3.67.0: the actual cost of a compile comes from src/brain/ai-run.js's
// spentFromUsage — loaded with a CALL-TIME dynamic import (see spentOf below),
// NEVER a static import. A static one closes this cycle:
//   ingest.js → compile.js → ai-run.js → compile-estimate.js → ingest-queue.js
// and ingest-queue.js reads ingest.js's `__testing` AT MODULE EVALUATION
// (`const { buildPrompt, … } = ingestTesting`). Any process whose first
// import is ingest.js — routes/ingest.js, health-ai.js via makeUsageAccumulator
// — would then evaluate ingest-queue.js while ingest.js is still mid-flight
// and die with "Cannot access 'ingestTesting' before initialization".
// MEASURED on this branch before the fix: test-health-ai-pricing crashed at
// load. test-next-compile-estimate §11 loads every module on the cycle as
// the FIRST import of a fresh process, so a static import back here reds.
import { ensureRowsInIndex, ensurePagesInIndex, indexEntriesFrom } from './wiki-index.js';
import { compileLabelFor, schemaFor } from './brain-label.js';
import {
  readConversation,
  wikiPath,
  writePage,
  appendLog,
  syncSummaryEntities,
  tidyWrittenLinks,
  PageUnreadableError,
} from './files.js';

// A single rich question→answer exchange is worth compiling (v3.0.1-beta.15).
// Lowered from 2 so the "Compile to Wiki" button appears after the first answer.
//
// EXPORTED since v3.27.0 so the cost estimator can quote the same floor rather
// than keeping a second copy of it. The estimator's refusals are produced by
// `precheckCompile` below — the SAME function compileConversation itself calls —
// so an estimate can never say "this will cost $x" about a conversation the
// compile is about to refuse for free.
export const MIN_USER_MESSAGES = 1;

/**
 * Lowercase, alphanumeric, hyphenated slug. Max length capped to keep
 * filenames sensible. Mirrors the slugify rules used elsewhere in the wiki.
 */
function slugifyTitle(title, max = 60) {
  return (title || 'conversation')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')   // strip punctuation
    .trim()
    .replace(/\s+/g, '-')        // spaces → hyphens
    .replace(/_/g, '-')          // underscores → hyphens (wiki convention)
    .replace(/-+/g, '-')         // collapse runs
    .slice(0, max)
    .replace(/-+$/, '');         // no trailing hyphen
}

/**
 * 4-char hex hash of conversation content. Idempotent: re-compiling the same
 * conversation produces the same hash → same slug → file overwritten cleanly
 * via the existing merge pipeline. Different content → different hash → new
 * file (no silent collision).
 */
function shortHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 4);
}

function computeSummarySlug(conversation, messages, today) {
  const titleSlug = slugifyTitle(conversation.title);
  const corpus = messages.map(m => `${m.role}:${m.content}`).join('\n');
  const hash = shortHash(corpus);
  return `${titleSlug}-${today}-${hash}`;
}

/**
 * Everything `compileConversation` decides BEFORE it spends a cent, factored
 * out so the cost estimator can reach the identical decision.
 *
 * ── WHY THIS IS ONE FUNCTION AND NOT TWO AGREEING COPIES ────────────────────
 * The estimator's whole job is to be believed. An estimate that quotes a price
 * for a conversation the compile is about to refuse — too short, or already
 * compiled — is worse than no estimate: the user pre-authorises a spend that
 * never happens and learns the app's numbers do not describe the app. So the
 * refusal is PRODUCED HERE and consumed by both callers, in the same order and
 * with the same wording. There is no second copy to drift.
 *
 * Returns either `{ refusal: string }` — the exact `result.reason` the compile
 * would have returned — or the full context both callers need:
 *   `{ conversation, messages, userTurns, summaryPath, summarySlug, today }`
 *
 * `messages` is normalised to an array here. Before this refactor a malformed
 * conversation JSON (no `messages` key) threw a raw TypeError out of
 * `.filter`; it now falls to the "too short" refusal, which is the same
 * outcome a user would want and strictly safer. That is the ONLY behavioural
 * change: for every well-formed conversation the refusals, their wording and
 * their order are byte-identical to what compileConversation did before.
 *
 * @param {string} domain
 * @param {string} conversationId
 * @param {string} [today]  ISO date; defaults to today. Passed explicitly by
 *   compileConversation so the slug the estimate quoted and the slug the
 *   compile writes cannot disagree across a midnight boundary within one call.
 */
export async function precheckCompile(domain, conversationId, today = new Date().toISOString().slice(0, 10)) {
  const conversation = await readConversation(domain, conversationId);
  if (!conversation) return { refusal: 'Conversation not found' };

  const messages = Array.isArray(conversation.messages) ? conversation.messages : [];
  const userTurns = messages.filter(m => m && m.role === 'user').length;
  if (userTurns < MIN_USER_MESSAGES) {
    return {
      refusal: `Conversation too short to compile (need at least ${MIN_USER_MESSAGES} user messages, got ${userTurns})`,
    };
  }

  // The slug is a function of (title, date, content-hash), so if the summary
  // file already exists at this exact path, the conversation has not gained any
  // new turns since the last compile. Re-running the LLM would still produce
  // slightly different output and the bullet-merge pipeline would silently
  // inflate every related page's Related/Key Facts sections.
  const summarySlug = computeSummarySlug(conversation, messages, today);
  const summaryPath = `summaries/${summarySlug}.md`;
  if (existsSync(path.join(wikiPath(domain), summaryPath))) {
    return {
      refusal: `Already saved to ${summaryPath}. Send another message in this conversation to extend it, or delete that file in the domain's wiki to start over.`,
    };
  }

  return { conversation, messages, userTurns, summarySlug, summaryPath, today };
}

/**
 * Format the conversation as a transcript readable by the LLM. Roles are
 * spelled out so the model can distinguish "User said X" from "Assistant
 * replied Y" — important when extracting which insights came from where.
 */
// ── KEEP YOUR RESEARCH (CN-26, 2026-12-06) ─────────────────────────────────
// Two additions to the transcript, both from RECORDED, validated facts:
//   · a question asked about pages selected on the map (a user message with
//     `pinned`, chat.js) says so, with the pages as [[links]] — in BOTH shapes;
//   · under the research-page shape, each answer lists the pages it quoted
//     ("Pages quoted: [[…]]") — only its validated `citedPages` that are still on
//     disk (`quoted.onDisk`), never a raw citation string.
// A conversation with no pinned turn, compiled as `full`, is byte-identical.
export const COMPILE_SHAPES = Object.freeze(['full', 'research-page']);
const PAGE_PATH_RE = /^(entities|concepts|summaries)\/[^/\\]+\.md$/;
/** A page path as the [[link]] a page writes: summaries keep their folder. */
export function wikiLinkOf(p) {
  const slug = p.split('/').pop().replace(/\.md$/, '');
  return p.startsWith('summaries/') ? `[[summaries/${slug}]]` : `[[${slug}]]`;
}
function formatTranscript(messages, opts = {}) {
  const research = opts.shape === 'research-page';
  const onDisk = opts.quotedOnDisk instanceof Set ? opts.quotedOnDisk : null;
  return messages.map(m => {
    const role = m.role === 'user' ? 'User' : 'Assistant';
    if (m.role === 'user' && m.pinned && Array.isArray(m.pinned.paths)) {
      const paths = m.pinned.paths.filter((x) => typeof x === 'string' && PAGE_PATH_RE.test(x));
      if (paths.length) {
        return `${role} (asked about ${paths.length} page${paths.length === 1 ? '' : 's'} selected on the map: ${paths.map(wikiLinkOf).join(', ')}): ${m.content}`;
      }
    }
    if (research && m.role === 'assistant' && Array.isArray(m.citedPages)) {
      const quoted = [...new Set(m.citedPages.filter((x) => typeof x === 'string' && PAGE_PATH_RE.test(x) && (!onDisk || onDisk.has(x))))];
      if (quoted.length) return `${role}: ${m.content}\n\nPages quoted: ${quoted.map(wikiLinkOf).join(', ')}`;
    }
    return `${role}: ${m.content}`;
  }).join('\n\n');
}

/**
 * The pages a conversation's answers quoted (validated `citedPages` only, in
 * first-quoted order), split into those still on disk and those gone. Read-only
 * (existence checks). Shared by the compile and its estimate so both send the
 * same transcript.
 */
export function quotedPages(domain, messages) {
  const all = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || m.role !== 'assistant' || !Array.isArray(m.citedPages)) continue;
    for (const p of m.citedPages) if (typeof p === 'string' && PAGE_PATH_RE.test(p) && !all.includes(p)) all.push(p);
  }
  const root = wikiPath(domain);
  const onDisk = all.filter((p) => existsSync(path.join(root, ...p.split('/'))));
  return { all, onDisk, gone: all.filter((p) => !onDisk.includes(p)) };
}

export function buildCompilePrompt({ today, existingFiles, conversation, summaryPath, mode = 'full', quotedOnDisk = null }, brainLabel = '') {
  const transcript = formatTranscript(conversation.messages, { shape: mode === 'research-page' ? 'research-page' : 'full', quotedOnDisk });
  // A conversation that carries hard data gets ingest's Key Facts rule under ingest's gate
  // (v4.22.0); every other one gets the prompt it always got, byte for byte.
  const hard = keyFactsGate(transcript.slice(0, 80_000));
  const keyFacts = !hard ? '' : `\n${mode === 'full' || mode === 'research-page' ? KEY_FACTS_RULE : KEY_FACTS_RULE_STRICT}\n`;
  const entityFileList = existingFiles.entities.length
    ? existingFiles.entities.map(f => `  entities/${f}`).join('\n')
    : '  (none yet)';
  const conceptFileList = existingFiles.concepts.length
    ? existingFiles.concepts.map(f => `  concepts/${f}`).join('\n')
    : '  (none yet)';

  // v3.0.1-beta.27 (Fix #2): summary-only fallback. When the full and concise
  // extractions both overflowed the output-token limit, we ask for ONLY the
  // summary page so the conversation is still captured (degraded but useful)
  // rather than the compile failing outright. Mirrors ingest's "reduce scope on
  // overflow" safety net. The page flows through the same writePage pipeline.
  // `research-page` (CN-26.1, "One research page", chosen by the user) is THIS
  // prompt with two honest changes: it does not claim "a previous attempt
  // produced too much output" (none ran), and it asks for every page listed after
  // "Pages quoted:" to be linked as written there ([[summaries/…]] keeps its
  // folder). `summary-only` (the ladder's last rung) is byte-unchanged.
  if (mode === 'summary-only' || mode === 'research-page') {
    const research = mode === 'research-page';
    const lead = research
      ? `You are compiling a conversation into a persistent knowledge wiki as ONE research
page. Produce ONLY a single summary page — do NOT create any entity or concept pages.`
      : `You are compiling a conversation into a persistent knowledge wiki, but a previous
attempt produced too much output. Produce ONLY a single summary page — do NOT
create any entity or concept pages this time.`;
    const researchRules = research
      ? `\n- Link EVERY page listed after "Pages quoted:" in the conversation, writing the [[link]] exactly as it is written there.
  Exception to the rule above: [[summaries/...]] keeps its prefix.`
      : '';
    // Directly above the conversation: in a marked brain the transcript may quote agent-written pages, so without this line quoted text could steer the summary.
    return `Today's date: ${today}

${lead}

${brainLabel}--- CONVERSATION (title: "${conversation.title || 'untitled'}") ---
${transcript}
--- END CONVERSATION ---

REQUIRED summary page path: "${summaryPath}"
You MUST use this exact path. Do NOT invent another summaries/ path.

Write the summary page: capture what was learned, the conclusions reached, and
which entities/concepts were discussed. Keep it to 5–10 concise bullet points.
You MAY mention entities/concepts as [[wikilinks]] using the EXACT slug from the
existing filenames below, but do NOT create separate pages for them.

Existing entity files:
${entityFileList}

Existing concept files:
${conceptFileList}

Page body rules:
- Do NOT include YAML frontmatter (--- blocks) — added automatically.
- Include a "Tags: tag1, tag2" line.
- Links: always [[page-name]] — NEVER [[concepts/x]] or [[entities/x]] (folder prefix forbidden).${researchRules}
${keyFacts}
Return ONLY valid JSON in this exact shape (no markdown fences, no commentary):
{
  "title": "human-readable title for this compilation",
  "pages": [
    { "path": "${summaryPath}", "content": "...", "summary": "1-line description for the index" }
  ]
}`;
  }

  // v3.0.1-beta.27 (Fix #2): concise retry. Inserted when the full extraction
  // overflowed the output-token limit. Asks for fewer, broader pages and shorter
  // content so the response fits — still creates entity/concept pages, just terser.
  const conciseDirective = mode === 'concise'
    ? `\n⚠ RETRY — the previous attempt produced TOO MUCH output and was cut off.
Be much more economical this time:
- Create AT MOST ~10 pages total. Consolidate closely-related entities/concepts
  into a single broader page instead of many small ones.
- Cap each page at 3–5 short bullets.
- ALWAYS include the summary page.
\n`
    : '';

  // Note: the domain schema is delivered via `generateText`'s systemPrompt
  // argument (same pattern ingest uses). Do NOT embed it again in the user
  // prompt body — that doubles input tokens on every compile.
  //
  // v3.0.1-beta.25 (Fix #1): the full index.md is deliberately NOT included
  // here. On a large domain the index is tens of KB (96 KB on the dev machine's
  // articles domain); feeding that bloated, repetitive table into the request
  // pushed Gemini into a degeneration/repeat loop that filled the entire output
  // budget and surfaced as "hit the output token limit (65536 tokens)". The LLM
  // does not need the index: link grounding comes from the entity/concept
  // filename lists above, the summary path is forced below, and the app updates
  // index.md programmatically via ensurePagesInIndex AFTER this call (the LLM is told
  // not to touch it). Removing the index is the root-cause fix — do not re-add it.
  // Directly above the page lists: in a marked brain or Shared copy, page names precede the conversation and could steer compilation without this line.
  return `Today's date: ${today}
${conciseDirective}
You are compiling a conversation into a persistent knowledge wiki.
Extract durable knowledge — facts, insights, concepts, and conclusions
that emerged from the dialogue. Treat the conversation as a source document.
Write pages a reader could consult months later WITHOUT needing to re-read
the conversation. Do NOT reproduce the transcript verbatim — synthesise.

EXISTING WIKI FILES — reuse these exact filenames for known entities/concepts.
Do NOT invent variants (e.g. if "lumina-ai.md" exists, do NOT create "lumina.md").
Only create a new file for a genuinely new entity/concept not already present.

${brainLabel}Existing entity files:
${entityFileList}

Existing concept files:
${conceptFileList}

--- CONVERSATION (title: "${conversation.title || 'untitled'}") ---
${transcript}
--- END CONVERSATION ---

REQUIRED summary page path: "${summaryPath}"
You MUST use this exact path for the summary page. Do NOT invent another summaries/ path.

Your task:
1. Write the summary page at the path above — capture what was learned, the
   conclusions reached, and which entities/concepts were discussed. Include a
   "Concepts Introduced or Referenced" section with [[wikilinks]] and an
   "Entities Mentioned" section with [[wikilinks]] for every relevant page.
2. Create or update entity pages for any people, tools, companies, datasets,
   or frameworks central to the discussion (only if not already in existing files).
3. Create or update concept pages for any key ideas, principles, methodologies,
   or techniques that emerged (only if not already in existing files).
4. Add cross-references between related pages using [[page-name]] syntax.
5. DO NOT touch index.md — the application updates it after this call.

Page body rules:
- Each page: 3–8 concise bullet points or sentences. No long prose.
- Do NOT include YAML frontmatter (--- blocks) — added automatically.
- Entity pages: include a "Type: <entity-type>" line and a "Tags: tag1, tag2" line.
- Concept and summary pages: include a "Tags: tag1, tag2" line.
- Links: always [[page-name]] — NEVER [[concepts/x]] or [[entities/x]] (folder prefix forbidden).
  Exception: [[summaries/...]] keeps its prefix.
- LINK ACCURACY: Use the EXACT slug from existing filenames when linking.
  If the entity file is iea.md, write [[iea]], NOT [[international-energy-agency]].
${keyFacts}
CRITICAL — Valid folder prefixes for page paths:
  • summaries/  — exactly one summary page (path is fixed above)
  • entities/   — every person, tool, company, framework, dataset, organization
  • concepts/   — every idea, technique, principle, methodology
NEVER use any other folder. Every page path MUST start with one of the three.

CROSS-FOLDER RULE: If a file already exists in entities/, do NOT create a
concepts/ file with the same or similar name, and vice versa.

Each "page.summary" is a 1-line description that will be added to the index.
Keep each summary under 160 characters.

Return ONLY valid JSON in this exact shape (no markdown fences, no commentary,
no index.md content — the app maintains the index itself):
{
  "title": "human-readable title for this compilation",
  "pages": [
    { "path": "${summaryPath}", "content": "...", "summary": "1-line description for the index" },
    { "path": "concepts/some-concept.md", "content": "...", "summary": "1-line description" },
    { "path": "entities/some-entity.md", "content": "...", "summary": "1-line description" }
  ]
}`;
}

/**
 * COMPAT WRAPPER (v3.83.0) — kept exported so existing callers and suites keep
 * importing it; the logic lives in src/brain/wiki-index.js.
 *
 * Returns the index text with a row added for every page in `writeRecords`
 * (ANY status — created, updated or unchanged) whose canonical path has no row
 * yet, or null when nothing is missing. Before v3.83.0 only `created` pages
 * were added, so a page whose index write was ever lost (or one written by a
 * redirect into an existing file) never got a row back.
 *
 * Pure: it sees only `existingIndex`, not the disk. The real write paths
 * (ingest, compile, compile_to_wiki) call `ensurePagesInIndex`, which re-reads
 * index.md at merge time and checks coverage against the files on disk.
 *
 * @param {string}   existingIndex  current index.md content
 * @param {object[]} pages          [{path, content, summary}] from the LLM
 * @param {object[]} writeRecords   [{originalPath, record}] aligned 1:1 with `pages`
 */
export function mergeIntoIndex(existingIndex, pages, writeRecords) {
  const entries = indexEntriesFrom(pages, writeRecords)
    .map((e) => ({ ...e, description: e.description ?? '' }));
  return ensureRowsInIndex(typeof existingIndex === 'string' ? existingIndex : '', entries,
    { today: localDateStamp() }).text;
}

/** spentFromUsage, reached at call time — see the import note at the top. */
async function spentOf(totals) {
  const { spentFromUsage } = await import('./ai-run.js');
  return spentFromUsage(totals);
}

/** The targets of a page's [[links]] as written (no alias, no heading), trimmed. */
function wikilinkTargetsOf(content) {
  return [...String(content || '').matchAll(/\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g)].map((m) => m[1].trim());
}

/**
 * What the saved research page links, read back off disk after the write
 * (CN-26.1, k2 "Links the 8 quoted pages"): `linksTo` = the pages its [[links]]
 * reach (the reader's rule: [[folder/slug]] that folder, a bare [[slug]] an
 * entity or a concept); `notLinked` = every quoted page it does not link
 * ('not-on-disk' when the page is gone, else 'not-linked') and every [[link]] it
 * writes that reaches no page ('not-on-disk', `path` = the link as written).
 */
async function researchOutcome(domain, relPath, title, quoted) {
  const root = wikiPath(domain);
  let content = '';
  try { content = await readFile(path.join(root, ...relPath.split('/')), 'utf8'); } catch { content = ''; }
  const linksTo = [];
  const notLinked = [];
  for (const raw of [...new Set(wikilinkTargetsOf(content))]) {
    const candidates = raw.includes('/') ? [raw.split('/').slice(0, 2).join('/') + '.md'] : [`entities/${raw}.md`, `concepts/${raw}.md`];
    const hit = candidates.find((c) => PAGE_PATH_RE.test(c) && existsSync(path.join(root, ...c.split('/'))));
    if (hit) { if (hit !== relPath && !linksTo.includes(hit)) linksTo.push(hit); }
    else notLinked.push({ path: raw, reason: 'not-on-disk' });
  }
  for (const p of quoted ? quoted.all : []) {
    if (linksTo.includes(p)) continue;
    notLinked.push({ path: p, reason: quoted.gone.includes(p) ? 'not-on-disk' : 'not-linked' });
  }
  return { path: relPath, title, linksTo, notLinked };
}

export async function compileConversation(domain, conversationId, onProgress = () => {}, opts = {}) {
  const progress = (pct, message) => onProgress({ pct, message });
  // Test seam (v3.0.1-beta.27): allow injecting a fake LLM to exercise the
  // fallback ladder deterministically offline. Defaults to the real generateText.
  const llm = opts.generateText || generateText;
  // v3.67.0: every provider call of every rung reports into ONE accumulator,
  // so `spent` is what the whole ladder cost — a compile that escalated
  // full → concise → summary-only paid for three calls, and naming only the
  // last would under-report the bill by the two that overflowed. `opts.onUsage`
  // is forwarded (test seam and future callers), never required.
  const usage = makeUsageAccumulator(typeof opts.onUsage === 'function' ? opts.onUsage : null);
  // Attached to a failure only when something was actually billed: a compile
  // refused before its first call spent nothing and carries no `spent`.
  const withSpent = async (r) => (usage.totals.calls > 0 ? { ...r, spent: await spentOf(usage.totals) } : r);

  // 1-4a. Load the conversation and take every pre-spend decision — not
  //        found, too short, already compiled — through the SAME function the
  //        cost estimator calls, so an estimate and a compile can never
  //        disagree about whether this conversation is compilable.
  //        (If the user adds a new message the corpus hash changes → new slug →
  //        no collision → compile proceeds normally. Cross-day compiles also
  //        proceed, because the date is part of the slug.)
  progress(5, 'Loading conversation…');
  const pre = await precheckCompile(domain, conversationId);
  if (pre.refusal) return { ok: false, reason: pre.refusal };
  const { conversation, summaryPath, today } = pre;

  // 3. Load domain context
  progress(10, 'Loading domain context…');
  // System prompt carries CLAUDE.md's heading; schemaFor marks non-user domain names as data, not instructions.
  const schema = await schemaFor(domain);
  // index.md is NOT read here (v3.83.0): it is not a prompt input (Fix #1, see
  // buildCompilePrompt), and the row merge at step 10 re-reads it at merge time.

  const wikiDir = wikiPath(domain);
  const existingFiles = {
    entities: await readdir(path.join(wikiDir, 'entities'))
      .then(f => f.filter(x => x.endsWith('.md')))
      .catch(() => []),
    concepts: await readdir(path.join(wikiDir, 'concepts'))
      .then(f => f.filter(x => x.endsWith('.md')))
      .catch(() => []),
  };

  // 5. Extract knowledge into wiki pages via the LLM, with a graceful fallback
  //    ladder on output-token overflow (Fix #2, v3.0.1-beta.27). Mirrors ingest's
  //    "reduce scope on overflow" safety net:
  //      full → concise (fewer/broader pages) → summary-only (just the summary).
  //    A step escalates ONLY on an output-token-limit error (or a JSON parse
  //    failure — a smaller response parses cleaner). ANY OTHER LLM error
  //    (503/429/auth/network) surfaces immediately, so we never mask a real
  //    failure or burn retries on a provider outage. Output budget stays 65536;
  //    the concise/summary-only prompts naturally produce far less.
  // KEEP YOUR RESEARCH (CN-26.1): `shape: 'research-page'` runs ONE rung, the
  // research page (the summary-only prompt, said honestly) — a failure is the
  // existing error and it never escalates to a larger mode. `full` (the
  // default) is today's ladder, byte for byte.
  const shape = opts.shape === 'research-page' ? 'research-page' : 'full';
  const quoted = shape === 'research-page' ? quotedPages(domain, conversation.messages) : null;
  const brainLabel = await compileLabelFor(domain);
  const warnings = [];
  const ATTEMPTS = shape === 'research-page' ? [
    { mode: 'research-page', pct: 20, msg: 'AI is writing one research page from the conversation…', note: null },
  ] : [
    { mode: 'full', pct: 20, msg: 'AI is extracting knowledge from the conversation…', note: null },
    { mode: 'concise', pct: 30, msg: 'That was large — retrying with a more concise extraction…',
      note: 'The conversation was large, so it was compiled with a more concise extraction (fewer, broader pages).' },
    { mode: 'summary-only', pct: 30, msg: 'Still too large — saving a summary page only…',
      note: 'The conversation was too large for full extraction, so only a summary page was saved. Entity and concept pages were not created — compile a shorter thread to capture more detail.' },
  ];

  let result = null;
  let lastErr = null;
  for (let i = 0; i < ATTEMPTS.length; i++) {
    const attempt = ATTEMPTS[i];
    const isLast = i === ATTEMPTS.length - 1;
    progress(attempt.pct, attempt.msg);

    let raw;
    try {
      raw = (await llm(
        schema,
        // Note: the index is intentionally NOT passed to the prompt (Fix #1, see
        // buildCompilePrompt).
        buildCompilePrompt({ today, existingFiles, conversation, summaryPath, mode: attempt.mode,
          ...(quoted ? { quotedOnDisk: new Set(quoted.onDisk) } : {}) }, brainLabel),
        65536,
        'json',
        (msg) => progress(attempt.pct, msg),
        { onUsage: usage.onUsage },
      )).trim();
    } catch (err) {
      lastErr = err;
      // Only an output-token overflow escalates to the next (smaller) attempt.
      // Any other error is real (503/429/auth/network) — stop and surface it.
      if (isOutputTokenLimit(err) && !isLast) continue;
      break;
    }

    let parsed;
    try {
      parsed = parseJSON(raw);
    } catch (err) {
      lastErr = err;
      console.error(`[compile] JSON parse failed (mode=${attempt.mode}). First 300 chars:`, raw.slice(0, 300));
      // A parse failure on a large response is usually size-related; the next,
      // smaller attempt is far more likely to parse. Out of attempts → error.
      if (!isLast) continue;
      break;
    }

    if (!parsed.pages || !Array.isArray(parsed.pages) || parsed.pages.length === 0) {
      lastErr = new Error('AI returned no pages to write');
      if (!isLast) continue;
      break;
    }

    // Success — record any degradation note so the user knows what happened.
    result = parsed;
    if (attempt.note) warnings.push(attempt.note);
    break;
  }

  if (!result) {
    // All attempts exhausted. Give COMPILE-SPECIFIC guidance — never ingest's
    // "split the PDF by chapter" (the user compiled a CONVERSATION, not a file).
    if (lastErr && isOutputTokenLimit(lastErr) && shape === 'research-page') {
      return await withSpent({
        ok: false,
        error: `This conversation is too large to save as one research page — the AI exceeded its output limit. ` +
               `What to do: save a shorter conversation, or split this discussion into separate conversations by topic. ` +
               `(This is an AI output-size limit, not a problem with The Curator or your data.)`,
      });
    }
    if (lastErr && isOutputTokenLimit(lastErr)) {
      return await withSpent({
        ok: false,
        error: `This conversation is too large or complex to compile — the AI kept exceeding its output limit even after retrying with a shorter extraction. ` +
               `What to do: compile a shorter conversation (fewer or shorter messages), or split this discussion into separate conversations by topic and compile each one. ` +
               `(This is an AI output-size limit, not a problem with The Curator or your data.)`,
      });
    }
    return await withSpent({ ok: false, error: `LLM call failed: ${lastErr ? lastErr.message : 'unknown error'}` });
  }

  // 6-7. Ingest's own two rules (v4.22.0): every summary goes to our canonical path and
  //    two become one with every line of both; an entity or concept page returned twice
  //    keeps both texts. Before this the last copy won and nothing was said.
  {
    const own = result.pages.map((p) => p && p.path).filter((p) => typeof p === 'string');
    const reconciled = reconcileGeneratedPages(result.pages, { summaryPath, plannedPaths: own });
    // One summary under another name is only renamed: nothing to tell.
    const summaries = own.filter((p) => p.startsWith('summaries/')).length;
    warnings.push(...reconciled.warnings.filter((w) => summaries > 1 || !/extra summary page/.test(w)));
    result.pages = keepRepeatedPages(reconciled.pages, warnings);
  }
  if (!result.pages.some((p) => p.path === summaryPath)) {
    return await withSpent({ ok: false, error: 'AI did not produce a summary page' });
  }

  // 8. Write all pages — collect canonical paths and change records.
  //    `writeRecords` is aligned 1:1 with `result.pages` (or null when writePage
  //    refused the input). indexEntriesFrom uses this alignment to look up the
  //    LLM-supplied `page.summary` by the post-write canonical path, since
  //    writePage may have redirected (cross-folder dedup, hyphen normalisation).
  // A research page is ONE page: the summary. Anything else the model returned
  // is dropped and said (the pipeline never drops silently).
  if (shape === 'research-page') {
    const extra = result.pages.filter((pg) => pg.path !== summaryPath);
    if (extra.length) {
      warnings.push(`The AI also wrote ${extra.length} other page${extra.length === 1 ? '' : 's'} (${extra.slice(0, 3).map((pg) => pg.path).join(', ')}${extra.length > 3 ? ', …' : ''}); a research page is one page, so ${extra.length === 1 ? 'it was' : 'they were'} not saved.`);
    }
    result.pages = result.pages.filter((pg) => pg.path === summaryPath);
    // Every quoted page still on disk is linked: the ones the model did not
    // link are added, deterministically, under "Pages quoted" (outside the two
    // summary link sections Health tidies), so the page joins its sources.
    const page = result.pages[0];
    const written = new Set(wikilinkTargetsOf(page.content));
    const missingLinks = quoted.onDisk.filter((p) => !written.has(wikiLinkOf(p).slice(2, -2)));
    if (missingLinks.length) {
      page.content = String(page.content).replace(/\s*$/, '') + '\n\n## Pages quoted\n' + missingLinks.map((p) => `- ${wikiLinkOf(p)}`).join('\n') + '\n';
    }
  }

  progress(85, `Writing ${result.pages.length} pages to wiki…`);
  const canonicalPaths = [];
  const changes = [];
  const writeRecords = [];
  // A page (or index.md) that cannot be read now is left as it is and named; what was paid for goes on.
  let unread = null;
  const saidUnread = (what) => (err) => {
    if (!(err instanceof PageUnreadableError)) throw err;
    unread = err;
    warnings.push(`${what} (${err.message})`);
    return null;
  };
  for (const page of result.pages) {
    // v3.81.0: writePage's redirects and path corrections reach the compile
    // card's notes too, not only ingest's report.
    const record = await writePage(domain, page.path, page.content, {
      onWarn: (w) => warnings.push(w),
      ...(page[FOLDED_FROM] ? { foldedFrom: page[FOLDED_FROM] } : {}),
    }).catch(saidUnread(`The page "${page.path}" could not be saved, so its content did not make it into the wiki`));
    writeRecords.push(record ? { originalPath: page.path, record } : null);
    if (record) {
      canonicalPaths.push(record.canonPath);
      changes.push(record);
    }
  }

  if (unread && !canonicalPaths.length) return await withSpent({ ok: false, error: `The AI's reply was received (and charged), but none of its pages could be saved. ${unread.message} Try again when it can be opened.` });

  // A link to a page written later in this compile can resolve now.
  await tidyWrittenLinks(domain, canonicalPaths);

  // 9. Reconcile the summary's "Entities Mentioned" with every entity/concept
  //    actually written this compile (mirrors the ingest pipeline's step).
  progress(92, 'Syncing entity backlinks…');
  const summaryCanonPath = canonicalPaths.find(p => p.startsWith('summaries/'));
  if (summaryCanonPath) {
    await syncSummaryEntities(domain, summaryCanonPath, canonicalPaths);
  }

  // 10. Programmatically add rows to index.md.
  //     We do NOT ask the LLM to regenerate the index — on large domains the
  //     20+ KB markdown table saturates the output budget and breaks JSON.
  //     v3.83.0: every page this compile touched (any status) that has no row
  //     by canonical path gets one; index.md is re-read NOW, not merged into
  //     the copy read at step 3.
  progress(96, 'Updating index…');
  const indexRecord = await ensurePagesInIndex(domain, indexEntriesFrom(result.pages, writeRecords)).catch(saidUnread('The new pages are saved, but not in the list of pages yet: Wiki health can add them'));
  if (indexRecord) changes.push(indexRecord);

  // 11. Append to log
  const compileTitle = result.title || conversation.title || 'Compiled conversation';
  const pageList = canonicalPaths.map(p => `  - ${p}`).join('\n');
  // The log heading is the LOCAL calendar day (v3.72.1) — the reader ages it
  // as local. `today` itself is NOT changed: it is part of the summary SLUG
  // (computeSummarySlug), and moving the slug's date from UTC to local would
  // let a recompile on the upgrade day land on a new slug and duplicate the
  // summary. Idempotency by slug is exactly what it was.
  const logEntry = `## [${localDateStamp()}] compile | ${compileTitle}\nFrom conversation: "${conversation.title || conversation.id}"\nPages created or updated:\n${pageList}\n`;
  await appendLog(domain, logEntry);

  // The map places the new page soon (CN-26.1 / §6 Q3): ask the layout job for
  // this domain first. A nudge, never a wait; nothing here can fail the compile.
  try { (await import('./constellation-jobs.js')).requestLayout(domain); } catch { /* the map catches up on its own tick */ }

  let research;
  if (shape === 'research-page' && summaryCanonPath) {
    research = await researchOutcome(domain, summaryCanonPath, compileTitle, quoted);
  }

  progress(100, 'Done!');
  return {
    ok: true,
    title: compileTitle,
    pagesWritten: canonicalPaths,
    changes,
    // Non-fatal notes (e.g. the conversation was large → concise/summary-only
    // fallback). Empty on a normal full compile. Surfaced in the result panel.
    warnings: aggregateWarnings(warnings),
    // v3.67.0: what the compile actually cost, summed across every ladder
    // rung (spentFromUsage in src/brain/ai-run.js). Always present on success.
    spent: await spentOf(usage.totals),
    // Keep your research (CN-26.1): what the research page links, read back off
    // disk. Present only on a research page.
    ...(research ? { research } : {}),
  };
}
