/**
 * POST /api/compile/conversation — v2.5.0
 *
 * Compiles a saved conversation into wiki pages. Streams progress as
 * Server-Sent Events (mirrors the ingest route so the frontend can reuse
 * the same streaming primitive).
 *
 * Request body: { domain, conversationId }
 * Stream events:
 *   { type: 'progress', pct, message }
 *   { type: 'done', title, pagesWritten, changes, warnings, spent }
 *   { type: 'error', message, spent? } — `spent` only when a call was billed
 *
 * `spent` (v3.67.0) is src/brain/ai-run.js's spentFromUsage shape, summed
 * across every rung of the compile's fallback ladder.
 *   { type: 'refused', reason }        — short conversation, missing data, etc.
 */

import { Router } from 'express';
import { compileConversation } from '../brain/compile.js';
import { holdConversation } from '../brain/chat.js';
import { toUserError } from '../brain/user-errors.js';
import { scrubPaths } from '../brain/scrub-paths.js';
import { estimateCompileCost } from '../brain/compile-estimate.js';
import { describeRun } from '../brain/ai-run.js';
import { listDomains, domainPath, isDomainReadonly } from '../brain/files.js';
import {
  registerWrite,
  acquireFileLock,
  isUpdateInProgress,
  conflictResponse,
} from '../brain/write-registry.js';

// v3.99.2 plain-language errors: an SSE `error` frame never passes through the
// res.json wrapper, so it is translated here, at the exit. On a hit the frame
// carries the plain sentence as `message` plus `detail`/`code`; on a miss it
// is exactly today's text. `err.message` itself is never changed.
function errorFrame(err, fallbackMessage) {
  const u = toUserError(err, { area: 'ai', surface: 'compile' });
  // A miss keeps today's text, with absolute paths scrubbed (wave 3).
  if (!u) return { type: 'error', message: scrubPaths(String(fallbackMessage ?? '')) };
  return { type: 'error', message: u.error, ...(u.detail ? { detail: u.detail } : {}), code: u.code };
}

const router = Router();

// Conversation IDs are server-generated UUIDs (see brain/chat.js). Reject
// anything that doesn't match the canonical 8-4-4-4-12 hex shape — defends
// against path-traversal via crafted IDs reaching readConversation().
const CONVERSATION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The run line's shape for a compile estimate (v3.67.0, ADDITIVE: every
 * existing field of the estimate body is unchanged). Built from the
 * estimate's OWN token range, so the line under the button and the confirm's
 * figures describe the same arithmetic: describeRun prices low+low and
 * high+high exactly as estimateCompileCost does. A body with no estimate (a
 * refusal, a mirror) still carries `runsOn` — model and key state only — so
 * the no-key signal has one source (contract §1.13).
 */
export function compileRunsOn(body) {
  const E = body && body.estimate;
  if (E && typeof E === 'object') {
    return describeRun({
      job: 'compile',
      inputTokensLow: E.inputTokensLow,
      inputTokensHigh: E.inputTokensHigh,
      outputTokensLow: E.outputTokensLow,
      outputTokensHigh: E.outputTokensHigh,
    });
  }
  return describeRun({ job: 'compile' });
}

/**
 * The one terminal SSE event for a compileConversation result. Exported so a
 * suite can drive it with no LLM; the handler below emits exactly this.
 * Every pre-v3.67.0 field is unchanged; `spent` is additive and appears only
 * when the result carries it (a success always; a failure only when a call
 * was billed; a refusal never).
 */
export function compileOutcomeEvent(result) {
  const r = result || {};
  const spent = (r.spent && typeof r.spent === 'object') ? { spent: r.spent } : {};
  if (!r.ok) {
    if (r.reason) return { type: 'refused', reason: r.reason };
    // v3.99.2: compile reports a failed LLM call as a RESULT
    // ("LLM call failed: <raw provider text>"), not a throw, so it is
    // translated here as well as in the catch below. A miss is today's frame.
    const u = typeof r.error === 'string' && r.error ? toUserError(r.error, { area: 'ai', surface: 'compile' }) : null;
    if (u) return { type: 'error', message: u.error, ...(u.detail ? { detail: u.detail } : {}), code: u.code, ...spent };
    return { type: 'error', message: r.error ? scrubPaths(String(r.error)) : 'Compilation failed', ...spent };
  }
  return {
    type: 'done',
    title: r.title,
    pagesWritten: r.pagesWritten,
    changes: r.changes,
    // Non-fatal notes (e.g. large conversation → concise/summary-only
    // fallback). Empty on a normal compile (v3.0.1-beta.27).
    warnings: r.warnings || [],
    ...spent,
    // Keep your research (CN-26.1): only on a research page.
    ...(r.research && typeof r.research === 'object' ? { research: r.research } : {}),
  };
}

/**
 * GET /api/compile/estimate?domain=<slug>&conversationId=<uuid>
 *
 * What one Compile to Wiki would cost, before spending anything. v3.27.0.
 *
 * ── A READ ROUTE, AND EVERY WORD OF THAT IS LOAD-BEARING ────────────────────
 * It writes nothing, so it is NOT registered with the write-registry, does NOT
 * take the domain's file lock, and is NOT refused while an update is in flight.
 * A user who is being told "an update is running" is exactly the user who wants
 * to know what the button below will cost, and a 409 here would buy nothing:
 * the POST still refuses, so no spend can slip through.
 *
 * It also makes NO LLM call. `estimateCompileCost` reads the conversation, the
 * schema and two directory listings and does arithmetic; there is no code path
 * from here to a provider. An offline suite asserts that behaviourally by
 * poisoning the LLM module's exports and requiring this to still answer.
 *
 * VALIDATION MIRRORS THE POST BELOW, in the same order and with the same
 * wording, so the estimate and the compile cannot disagree about what is even
 * addressable. The three refusals the COMPILE ITSELF owns — not found, too
 * short, already compiled — are not duplicated here at all: they come back as
 * `{compilable: false, refusal}` from the one `precheckCompile` both sides run.
 *
 * 200 body:
 *   { ok, compilable, refusal, provider, model,
 *     conversation: { title, userTurns, messageCount, transcriptChars, summaryPath },
 *     domainContext: { entityPages, conceptPages, promptChars },
 *     estimate: { inputTokensLow/High, outputTokensLow/High, usdLow, usdHigh,
 *                 priceKnown, costUnknown, tokenizerFactor, basis },
 *     warnings: [],
 *     runsOn }          ← v3.67.0, additive: describeRun({job:'compile', …})
 *
 * `usdLow`/`usdHigh` are NULL — never 0 — whenever `priceKnown` is false, and
 * `costUnknown` names WHICH of the three reasons applies
 * ('no-provider' | 'free-model' | 'no-price').
 */
// Keep your research (CN-26.1): `shape` on both routes — 'full' (the default,
// today's compile byte for byte) or 'research-page' (one page). Anything else 400.
const SHAPES = ['full', 'research-page'];
function shapeOf(v) {
  if (v === undefined || v === null || v === '') return 'full';
  return typeof v === 'string' && SHAPES.includes(v) ? v : null;
}

router.get('/estimate', async (req, res) => {
  const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
  const conversationId = typeof req.query.conversationId === 'string' ? req.query.conversationId : '';
  const shape = shapeOf(req.query.shape);
  if (!shape) return res.status(400).json({ error: 'shape must be full or research-page' });

  if (!domain) return res.status(400).json({ error: 'domain is required' });
  if (!conversationId) return res.status(400).json({ error: 'conversationId is required' });
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return res.status(400).json({ error: 'Invalid conversationId' });
  }

  const domains = await listDomains();
  if (!domains.includes(domain)) {
    return res.status(400).json({ error: `Unknown domain: ${domain}` });
  }

  // The mirror refusal is reported as a REFUSAL rather than an HTTP error, so
  // the caller renders the same "this cannot be compiled" surface it renders
  // for a too-short conversation instead of an exception. The POST still
  // answers 400 for the same case; that asymmetry is deliberate — one is a
  // question, the other is an attempt.
  if (await isDomainReadonly(domain)) {
    return res.json({
      ok: true,
      compilable: false,
      refusal:
        `Domain "${domain}" is a read-only copy of a Shared Brain. ` +
        `Save to your own opted-in domain instead, then press Send on that Shared Brain's page in Team's brain.`,
      provider: null, model: null, conversation: null, domainContext: null,
      estimate: null, warnings: [],
      runsOn: describeRun({ job: 'compile' }),
    });
  }

  try {
    const body = shape === 'full'
      ? await estimateCompileCost(domain, conversationId)
      : await estimateCompileCost(domain, conversationId, { shape });
    res.json({ ...body, runsOn: compileRunsOn(body) });
  } catch (err) {
    console.error('[compile] estimate error:', err);
    res.status(500).json({ error: 'Failed to estimate compile cost.' });
  }
});

router.post('/conversation', async (req, res) => {
  const { domain, conversationId } = req.body || {};
  const shape = shapeOf((req.body || {}).shape);
  if (!shape) return res.status(400).json({ error: 'shape must be full or research-page' });

  if (!domain) return res.status(400).json({ error: 'domain is required' });
  if (!conversationId) return res.status(400).json({ error: 'conversationId is required' });
  if (!CONVERSATION_ID_RE.test(conversationId)) {
    return res.status(400).json({ error: 'Invalid conversationId' });
  }

  const domains = await listDomains();
  if (!domains.includes(domain)) {
    return res.status(400).json({ error: `Unknown domain: ${domain}` });
  }

  // v3.0.2: refuse compiles into read-only Shared Brain mirrors —
  // matches the MCP compile_to_wiki guard (Decision 7). Direct writes to a
  // mirror don't propagate and are overwritten on the next Pull.
  if (await isDomainReadonly(domain)) {
    return res.status(400).json({
      error: `Domain "${domain}" is a read-only copy of a Shared Brain. ` +
             `Save to your own opted-in domain instead, then press Send on that Shared Brain's page in Team's brain.`,
    });
  }

  // v3.0.1-beta.8: refuse if the app updater is mid-flight (matches the
  // ingest-route guard).
  if (isUpdateInProgress()) {
    const { status, body } = conflictResponse('compile a conversation');
    return res.status(status).json(body);
  }

  // ── Switch to Server-Sent Events streaming ───────────────────────────────
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const emit = (data) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // v3.0.1-beta.8: same write-registry + file-lock dance as ingest. Compile
  // writes via the same writePage chokepoint, so it gets the same coverage
  // against concurrent sync/update/delete.
  const releaseRegistry = registerWrite(domain, 'compile');
  const releaseHold = holdConversation(domain, conversationId);
  const releaseFileLock = await acquireFileLock(domainPath(domain), { op: 'compile' });
  if (!releaseFileLock) {
    releaseHold();
    releaseRegistry();
    emit({
      type: 'error',
      message: `Another process is already writing to "${domain}" (file lock held). ` +
               `If this seems stuck, manually delete <domains>/${domain}/.write-lock and retry.`,
    });
    return res.end();
  }

  try {
    const result = await compileConversation(domain, conversationId, ({ pct, message }) => {
      emit({ type: 'progress', pct, message });
    }, shape === 'full' ? undefined : { shape });

    // Refusals (too-short conversation, not found) are not errors — they're
    // the normal "nothing to compile" outcome. Errors come from LLM failures.
    emit(compileOutcomeEvent(result));
  } catch (err) {
    console.error('Save to wiki error:', err);
    emit(errorFrame(err, err.message));
  } finally {
    try { await releaseFileLock(); } catch { /* best-effort */ }
    releaseHold();
    releaseRegistry();
    res.end();
  }
});

export default router;

// Wave 3: the catch path's frame builder, for the offline suite (a provider
// failure reaches compileOutcomeEvent as a RESULT; a throw here is rarer).
export const __errorFrameForTest = errorFrame;
