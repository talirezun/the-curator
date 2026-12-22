import { Router } from 'express';
import multer from 'multer';
import { MULTER_SHARED_OPTIONS } from '../brain/upload-options.js';
import path from 'path';
import { existsSync } from 'fs';
import { unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { isSourceFile, refusedSourceAdvice } from '../public/next/shared/source-types.js';
import { ingestFile, planRepeatIngest, sourceTextForGate } from '../brain/ingest.js';
import { hashRawSource, resolveRawSource } from '../brain/raw-store.js';
import { estimateIngestQueueCost } from '../brain/ingest-queue.js';
import { toUserError } from '../brain/user-errors.js';
import { scrubPaths } from '../brain/scrub-paths.js';
// v3.67.0: the actual cost of a single-file ingest, in the one shape every AI
// run reports. Static import is safe: this route is a leaf, and brain/ingest.js
// (imported just above) is fully evaluated before ai-run.js's graph starts.
import { spentFromUsage } from '../brain/ai-run.js';
// NAMESPACE import, the degradation contract this codebase uses for the model
// layer: a build shipped before the availability layer existed resolves these to
// `undefined`, the gate below is skipped, and ingest behaves exactly as it did.
import * as llmModule from '../brain/llm.js';
import { listDomains, rawPath, domainPath, isDomainReadonly } from '../brain/files.js';
import {
  registerWrite,
  acquireFileLock,
  isUpdateInProgress,
  conflictResponse,
} from '../brain/write-registry.js';
import {
  startActivity,
  observeActivity,
  settleAbandoned,
  listActivity,
} from '../brain/ingest-activity.js';
// ONE per-file cap for single-file and batch ingest, and the words that state it.
import { MAX_FILE_BYTES, MAX_FILE_MB } from '../brain/ingest-queue.js';
// "Added recently" on the Add tab (2026-12-02, B-9): read-only, see GET /recent.
import { listJobs, toWire } from '../brain/ingest-queue.js';
import { recentIngests, unwrittenOffer } from '../brain/ingest-recent.js';
import { ingestRunsOn } from './ingest-queue.js';

// v3.99.2 plain-language errors: an SSE `error` frame never passes through the
// res.json wrapper, so it is translated here, at the exit. On a hit the frame
// carries the plain sentence as `message` plus `detail`/`code`; on a miss it
// is today's text with absolute paths scrubbed (wave 3: a raw fs error the
// catalogue does not recognise carried the user's home folder to the screen).
// `err.message` itself is never changed.
function errorFrame(err, fallbackMessage) {
  const u = toUserError(err, { area: 'ai', surface: 'ingest' });
  if (!u) return { type: 'error', message: scrubPaths(String(fallbackMessage ?? '')) };
  return { type: 'error', message: u.error, ...(u.detail ? { detail: u.detail } : {}), code: u.code };
}

const router = Router();

/**
 * The `done` SSE event for a finished single-file ingest. Exported so a suite
 * can assert its shape with no LLM; the handler emits exactly this.
 *
 * Every pre-v3.67.0 field is unchanged, including `tokenUsage` passed through
 * as-is. `spent` (v3.67.0, additive) is spentFromUsage(result.tokenUsage):
 * the same totals, priced by the batch queue's own rule, so a single ingest
 * finally says what it cost in dollars. It is OMITTED — never a zero-filled
 * object — when the result carries no usage (an older/partial result shape).
 */
export function ingestDoneEvent(result, overwrite) {
  const r = result || {};
  const usage = (r.tokenUsage && typeof r.tokenUsage === 'object') ? r.tokenUsage : null;
  return {
    type: 'done',
    title: r.title,
    pagesWritten: r.pagesWritten,
    changes: r.changes,    // structured per-file change records (v2.5.0+)
    warnings: r.warnings || [],  // non-fatal issues (v3.0.1-beta.1)
    truncated: !!r.truncated,    // source-text was longer than 80k chars
    wasOverwrite: overwrite === 'true',
    // v3.0.16 added real per-call token/cache accounting on the result
    // ({calls, inputTokens, outputTokens, cachedReadTokens,
    // cacheWriteTokens, provider, model} — see makeUsageAccumulator in
    // src/brain/ingest.js), but this route used to pick fields
    // explicitly and never relayed it, so it never reached the UI.
    // Passed through as-is (possibly undefined on an older/partial
    // result shape) — the frontend degrades gracefully when absent.
    tokenUsage: r.tokenUsage,
    // The pages the AI did not write, and whether only such pages were asked for (v4.22.0).
    ...(Array.isArray(r.unwritten) && r.unwritten.length ? { unwritten: r.unwritten } : {}),
    ...(r.onlyUnwritten ? { onlyUnwritten: true } : {}),
    ...(r.newPagesToCompare ? { newPagesToCompare: r.newPagesToCompare } : {}),
    ...(usage ? { spent: spentFromUsage(usage) } : {}),
  };
}

/** What pressing "re-ingest" can change for this upload. Free; never throws. */
async function repeatPlanFor(domain, filePath, file = null) {
  const empty = { sameContent: false, kind: null, previous: null, model: null, gaps: [] };
  try {
    let model = null;
    try {
      const i = llmModule.getProviderInfo();
      model = typeof llmModule.answeringModel === 'function' ? llmModule.answeringModel(i.provider, i.model) : i.model;
    } catch { model = null; }
    const sha256 = await hashRawSource(filePath);
    // The gate reads the upload itself: the run reads the same bytes (2026-11-14).
    const plan = await planRepeatIngest(domain, sha256, model, file ? { sourceText: () => sourceTextForGate(filePath, file.originalname) } : {});
    // A Key Facts reading, or one that fills gaps, costs money: the plan carries the same
    // estimate the run line shows, so the dialog can say the price before the press.
    if ((plan.kind === 'key-facts' || plan.kind === 'gaps') && file && Number.isFinite(file.size)) {
      try {
        const e = (await estimateIngestQueueCost(domain, [{ name: file.originalname, size: file.size, sha256 }])).estimate || {};
        plan.estimate = { usdLow: e.usdLow ?? null, usdHigh: e.usdHigh ?? null };
      } catch { /* no estimate: the dialog says so */ }
    }
    return plan;
  } catch {
    return empty;
  }
}

function labelForPlan(modelId) {
  if (!modelId) return null;
  try {
    const provider = llmModule.getProviderInfo().provider;
    return llmModule.listOfferableModels(provider).find((m) => m.id === modelId)?.label || modelId;
  } catch {
    return modelId;
  }
}

const upload = multer({
  // v4.11.2 (G): UTF-8 file names, shared with every upload route.
  ...MULTER_SHARED_OPTIONS,
  dest: tmpdir(),
  // fieldNestingDepth is NOT redundant tidiness — do not delete it. multer
  // 2.2.0 patched GHSA-72gw-mp4g-v24j (DoS via deeply nested field names: a
  // crafted body like `a[b][c][d]...` forces append-field to allocate an
  // arbitrarily deep object), but the patch only ships the MECHANISM. The
  // check in multer/lib/make-middleware.js is gated behind
  // `hasOwnProperty(limits, 'fieldNestingDepth')` and the documented default
  // is Infinity — so upgrading ALONE silences `npm audit` while leaving the
  // DoS completely open. The advisory itself says to upgrade AND configure
  // this limit; the version bump on its own is a green scorecard over an
  // unchanged attack surface.
  //
  // Value: every submitter of this route sends FLAT field names. app.js's
  // ingest handler (the only caller in the app) appends `domain`, `file` and
  // `overwrite`; the documented contract in docs/api-reference.md is `domain`
  // + `file`. `file` is handled by busboy's file event and is never
  // depth-checked, so the measured requirement is depth 0 — 1 is a single
  // level of headroom, and depth 1 allocates exactly one nested object, which
  // cannot produce the unbounded growth the advisory describes. If a future
  // field needs nesting, add it FLAT rather than raising this; raising it is
  // what reopens the hole. Exceeding it raises a MulterError with code
  // LIMIT_FIELD_NESTING, which the error middleware below returns as a 400.
  //
  // fieldArrayIndexLimit is the SAME TRAP, one advisory later — do not delete
  // it either. multer 2.3.0 patched GHSA-535w-7cp7-47q4 (DoS via an oversized
  // array index in a field name: `items[4294967294]` makes append-field build
  // a maximum-length sparse array, and the process pays for it synchronously
  // the moment anything iterates or serialises req.body). The check is
  // `exceedsArrayIndexLimit` in multer/lib/make-middleware.js, gated behind
  // `hasOwnProperty(limits, 'fieldArrayIndexLimit')` with a documented default
  // of Infinity. The advisory's own remediation is "upgrade to 2.3.0 AND
  // configure limits.fieldArrayIndexLimit to the minimum array index your
  // application requires" — so the 2.2.0 -> 2.3.0 bump alone turns npm audit
  // green over an attack surface that has not moved. The other two HIGH
  // advisories in that bump (GHSA-wc9g-mqfw-jrwm, GHSA-qfvm-cv95-jqjf) ARE
  // closed by the version alone; this one is not.
  //
  // Value: 0, derived the same way as the depth above. Every submitter of this
  // route sends flat field names with no brackets at all — views/ingest.js
  // appends `domain`, `file` and `overwrite`, and docs/api-reference.md
  // documents `domain` + `file` — so the largest array index this route
  // requires is none, and 0 admits exactly `a[0]`, the single index that fits
  // inside the one level of nesting depth already allowed. Raising it is what
  // reopens the hole. Note 0 is FALSY and still works: the gate is
  // hasOwnProperty, not truthiness — a `limits.fieldArrayIndexLimit ||`
  // style check upstream would silently disarm this, so it is worth
  // re-reading that gate before bumping multer again. Exceeding it raises a
  // MulterError with code LIMIT_FIELD_ARRAY_INDEX, which the error middleware
  // below returns as a 400 like every other multer rejection.
  limits: {
    fileSize: MAX_FILE_BYTES,
    fieldNestingDepth: 1,
    fieldArrayIndexLimit: 0,
  },
  fileFilter(req, file, cb) {
    if (isSourceFile(file.originalname)) {
      cb(null, true);
    } else {
      // Plain-English, actionable message — caught and turned into a JSON
      // 400 by the error-handling middleware below (never let this reach
      // Express's default HTML error page). Tagged curatorUserFacing so the
      // middleware relays it verbatim; only errors we ourselves construct
      // and vet get that treatment (see the middleware for why).
      const err = new Error(`"${file.originalname}" was not added. ${refusedSourceAdvice(file.originalname)}`);
      err.curatorUserFacing = true;
      cb(err);
    }
  },
});

router.post('/', upload.single('file'), async (req, res) => {
  // multer({dest: tmpdir()}) writes every upload to the OS temp dir at
  // req.file.path. ingestFile() only ever reads that path once, at the very
  // top of its own body, into a buffer that it then copies into raw/ — the
  // temp file is pure garbage the moment ingestFile has returned or thrown
  // (or, on any of the early-return validation paths below, the moment we
  // decide not to call ingestFile at all). Previously nothing ever unlinked
  // it, so every upload — including every rejected/duplicate one — leaked a
  // file into the OS temp dir forever.
  //
  // A single outer try/finally covers every exit path: the 400s, the 409
  // duplicate-file return, the readonly-domain refusal, the write-registry/
  // file-lock 409, the success path, and the error path. Cleanup is
  // best-effort only — a failed unlink must never fail the request.
  try {
    const { domain, overwrite } = req.body;

    // ── Validation (plain JSON responses before switching to SSE) ────────────
    if (!domain) return res.status(400).json({ error: 'domain is required' });

    const domains = await listDomains();
    if (!domains.includes(domain)) {
      return res.status(400).json({ error: `Unknown domain: ${domain}` });
    }

    // v3.0.2: Shared Brain mirror domains are read-only (Decision 7).
    // Before this check only the MCP write tools refused — the app's own UI
    // would happily ingest into a mirror, and the next Pull silently
    // obliterated the pages.
    if (await isDomainReadonly(domain)) {
      return res.status(400).json({
        error: `Domain "${domain}" is a read-only copy of a Shared Brain — it is updated by ` +
               `"Get updates" on that Shared Brain's page in Team's brain, and direct writes would be overwritten ` +
               `on the next Get updates. Add the source to your personal opted-in domain instead, ` +
               `then press Send on that Shared Brain's page in Team's brain.`,
      });
    }

    // `unwritten: "summaries/x.md"` instead of a file: write the pages of that source the AI
    // did not write before, from the original kept in raw/, and nothing else. The press is
    // on the source's row under Added recently, which shows the number and the price.
    let source = req.file ? { path: req.file.path, name: req.file.originalname } : null;
    const onlyUnwritten = !req.file && typeof req.body.unwritten === 'string';
    if (onlyUnwritten) {
      const offer = await unwrittenOffer(domain, req.body.unwritten);
      if (!offer) return res.status(409).json({ error: 'Every page of this source is written. Nothing was sent to the AI.' });
      const raw = offer.filename ? await resolveRawSource(domain, offer.filename) : null;
      if (!raw || !raw.ok) return res.status(409).json({ error: `The original${offer.source ? ` "${offer.source}"` : ''} ${offer.otherVersion ? 'on this computer is another version' : 'is not on this computer'}. Add the file again to write these pages.` });
      source = { path: raw.absPath, name: raw.filename };
    }
    if (!source) return res.status(400).json({ error: 'file is required' });

    // ── Duplicate check ──────────────────────────────────────────────────────
    // Before any spend: the same bytes under ANY name, and what a press can really change.
    // A plan that cannot be read never blocks: the ingest itself decides again.
    const existingPath = path.join(rawPath(domain), source.name);
    if (overwrite !== 'true' && !onlyUnwritten) {
      const plan = await repeatPlanFor(domain, req.file.path, req.file);
      if (existsSync(existingPath) || plan.sameContent) {
        return res.status(409).json({
          duplicate: true,
          filename: req.file.originalname,
          message: `"${req.file.originalname}" has already been added to this domain.`,
          plan: { ...plan, modelLabel: labelForPlan(plan.model), previousModelLabel: labelForPlan(plan.previous?.model) },
        });
      }
    }

    // v3.0.1-beta.8: refuse to start a new ingest while the app updater is
    // running. The update flow does `git reset --hard` + `npm install` + a
    // process restart — none of which co-operates well with an in-flight ingest.
    if (isUpdateInProgress()) {
      const { status, body } = conflictResponse('add a source');
      return res.status(status).json(body);
    }

    // ── Switch to Server-Sent Events streaming ───────────────────────────────
    // All validation passed — from here on we stream progress events to the client.
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders(); // Send headers immediately so the client opens the stream

    // Assigned once the file lock is genuinely held (below), and NOT before.
    // Order is load-bearing: if the lock is already held, some OTHER ingest on
    // this domain owns the activity record, and starting one here would
    // clobber a live run's record with this request's refusal. Left null until
    // then, which makes every observeActivity call a no-op — so the lock-
    // refusal emit a few lines down correctly records nothing and the running
    // record stands. (startActivity refuses to displace a running record too;
    // this is the first of those two layers.)
    let activityId = null;

    // THE SINGLE INTEGRATION POINT. Every event this route produces —
    // progress, wait, done and error — already flows through this one closure,
    // so folding the activity record in here covers all four at once rather
    // than at four call sites that can each be forgotten separately.
    //
    // observeActivity never throws (it swallows internally); the try/catch is
    // the deliberate SECOND layer, because a bookkeeping side-channel must
    // never be able to fail the ingest it is describing (same rule as the
    // v3.5.0 raw-source manifest). The write to the client happens regardless
    // and is not downstream of it.
    const emit = (data) => {
      try { observeActivity(activityId, data); } catch { /* never fail an ingest */ }
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // v3.0.1-beta.8: register this ingest so concurrent /api/update,
    // /api/restart, /api/sync/*, and DELETE /api/domains/:slug can refuse
    // with 409 instead of racing the in-flight wiki writes. Wraps the call
    // in try/finally so the registry is released on EVERY exit path
    // (success, error, client disconnect — although the await completes
    // regardless of client state in the current architecture).
    //
    // Also takes a file-based write lock under <domain>/.write-lock so the
    // MCP child process (separate from this web-server process, spawned by
    // Claude Desktop) sees the in-flight state. The MCP's write tools
    // (compile_to_wiki, fix_wiki_issue) check isFileLocked() before writing.
    const releaseRegistry = registerWrite(domain, 'ingest');
    const releaseFileLock = await acquireFileLock(domainPath(domain), { op: 'ingest' });
    if (!releaseFileLock) {
      releaseRegistry();
      emit({
        type: 'error',
        message: `Another process is already writing to "${domain}" (file lock held). ` +
                 `If this seems stuck, manually delete <domains>/${domain}/.write-lock and retry.`,
      });
      return res.end();
    }

    // Lock held: this request is the one writing to this domain, so it owns
    // the activity record. Best-effort — a null id degrades to exactly the
    // pre-v3.24.0 behaviour (events stream to whoever is watching and are
    // remembered by nobody), never to a failed ingest.
    try { activityId = startActivity(domain, source.name); } catch { activityId = null; }

    // ── PRE-SPEND GATE: THE MODEL IS GONE, SO DO NOT START ──────────────────
    //
    // Runs AFTER the SSE stream is open (so the refusal reaches the user as a
    // frame rather than a JSON body the streaming client would not read) and
    // BEFORE `ingestFile`, which is the first thing that can make a paid call.
    //
    // A multi-phase ingest is one outline call plus one per content batch — 25+
    // calls on a large source — and every one of them would fail identically
    // against a model the provider has withdrawn, after llm.js had spent its
    // 429/503 retry ladder on each. What the user got before this gate was a raw
    // transport error, several minutes later, with no route forward.
    //
    // ONLY A POSITIVE `missing` VERDICT REFUSES. `catalogueAbsence` returns null
    // when nothing has been checked — the default state on a fresh process — and
    // null must never block an ingest. That is the fail-safe direction and it is
    // the only one acceptable here: a wrong refusal stops a user working with a
    // model that is fine, while a missed detection costs them the failure they
    // were already getting.
    //
    // It resolves the model through `getProviderInfo()`, the SAME call
    // `callProvider` makes per request, so the gate cannot be about a different
    // model from the one that would spend. A throw there (no key, no configured
    // model) is left alone deliberately — `ingestFile` raises its own, better
    // message for that, and this gate must not become a second error surface for
    // a condition it does not own.
    let goneCheck = null;
    try {
      const info = typeof llmModule.getProviderInfo === 'function' ? llmModule.getProviderInfo() : null;
      if (info && typeof llmModule.catalogueAbsence === 'function'
          && llmModule.catalogueAbsence(info.provider, info.model) === 'missing') {
        goneCheck = llmModule.makeModelGoneError(info.provider, info.model);
      }
    } catch { /* no provider / no model — ingestFile reports that far better */ }

    if (goneCheck) {
      emit({
        type: 'error',
        // The wire code, so a client can offer "refresh the model list" instead
        // of a generic retry. Additive beside `message`, which every existing
        // client already renders.
        code: 'MODEL_GONE',
        message: goneCheck.message,
      });
      try { settleAbandoned(activityId); } catch { /* never fail an ingest */ }
      try { await releaseFileLock(); } catch { /* best-effort */ }
      releaseRegistry();
      return res.end();
    }

    try {
      const result = await ingestFile(
        domain,
        source.path,
        source.name,
        overwrite === 'true' || onlyUnwritten,
        emit,  // onProgress callback → emits {type, pct, message} events
        onlyUnwritten ? { onlyUnwritten: req.body.unwritten, shownUsd: Number(req.body.shownUsd) } : {}
      );

      emit(ingestDoneEvent(result, overwrite));
    } catch (err) {
      console.error('Add a source error:', err);
      emit(errorFrame(err, err.message));
    } finally {
      // A record structurally cannot outlive its request. The catch above
      // already emits an `error` event on the normal failure path, so this is
      // a no-op almost always — it exists for a throw that never reaches
      // emit() at all, which would otherwise leave a record reading `running`
      // forever. That matters more than it sounds: the view treats a running
      // record as "this domain is busy", so a stuck record becomes a stuck
      // Ingest button until the app restarts.
      try { settleAbandoned(activityId); } catch { /* never fail an ingest */ }
      try { await releaseFileLock(); } catch { /* best-effort */ }
      releaseRegistry();
      res.end();
    }
  } finally {
    if (req.file && req.file.path) {
      try { await unlink(req.file.path); } catch { /* best-effort — temp dir cleanup only */ }
    }
  }
});

// ── GET /activity ────────────────────────────────────────────────────────────
//
// What the server currently knows about single-file ingests, so a view that
// was not watching when an ingest ran can still show its progress and its
// outcome. See src/brain/ingest-activity.js for the defect this closes.
//
// READ-ONLY and in-memory: it takes no lock, touches no filesystem, and
// mutates nothing, so it is deliberately NOT registered as a write and
// deliberately NOT guarded by isUpdateInProgress/guardConcurrent. Guarding it
// would be actively harmful for the same reason config.js records for
// /validate-key: a 409 here would fire precisely while an ingest is running,
// which is exactly the moment the user is asking "did my file get in?".
//
// NOTE for whoever extends this router: scripts/test-route-write-guards.js
// audits config.js, sync.js, domains.js and health.js from a HARDCODED list
// and does not classify this file at all, so its class invariants do not
// reach this route. That is a coverage gap in that suite, not a licence —
// a MUTATING route added here still needs registerWrite + a file lock, the
// way the POST above has them.
router.get('/activity', (req, res) => {
  // listActivity swallows its own errors and returns an empty list rather
  // than throwing, so this cannot 500 the one screen whose job is reporting
  // what happened. The try/catch is the second layer, matching the emit path.
  try {
    const { serverNow, activity } = listActivity();
    res.json({ ok: true, serverNow, activity });
  } catch (err) {
    console.error('[ingest] activity error:', err);
    res.json({ ok: true, serverNow: Date.now(), activity: [] });
  }
});

// GET /api/ingest/recent?domain=<slug> — "Added recently" (2026-12-02, B-9).
//
// READ-ONLY, like /activity above: no lock, no write, no model call, so it is not
// registered as a write and not guarded. The rows come from the domain's own
// log.md (every ingest appends an entry), enriched where this computer still knows
// more — a batch job's per-file counts, the last single-file run's full report —
// by src/brain/ingest-recent.js. The domain is checked against listDomains() before
// any path is built from it (the v3.2.0 L1 rule for a route param).
router.get('/recent', async (req, res) => {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
    if (!domain) return res.status(400).json({ error: 'domain is required' });
    const domains = await listDomains();
    if (!domains.includes(domain)) return res.status(404).json({ error: `Unknown domain: ${domain}` });
    let activity = [];
    try { activity = listActivity().activity; } catch { activity = []; }
    let jobs = [];
    try { jobs = (await listJobs()).filter((j) => j && j.domain === domain).map(toWire); } catch { jobs = []; }
    const recent = await recentIngests(domain, { activity, jobs });
    // A read-only copy of a Shared Brain is written by its updates alone: no press there.
    if (await isDomainReadonly(domain)) for (const row of recent) delete row.unwritten;
    // The estimate becomes its price and its run line, as the Add button has them.
    for (const row of recent) {
      if (!row.unwritten) continue;
      const { priced, ...offer } = row.unwritten;
      const e = (priced && priced.estimate) || {};
      row.unwritten = { ...offer, usdLow: e.usdLow ?? null, usdHigh: e.usdHigh ?? null, runsOn: priced ? ingestRunsOn(priced) : null };
    }
    res.json({ ok: true, recent });
  } catch (err) {
    console.error('[ingest] recent error:', err);
    res.status(500).json({ error: 'Could not read what was added recently.' });
  }
});

// ── Error-handling middleware ────────────────────────────────────────────────
// multer's own middleware (upload.single('file')) can reject a request BEFORE
// our route handler above ever runs — a fileFilter rejection (wrong
// extension) or a MulterError (e.g. LIMIT_FILE_SIZE, the 50MB cap) both call
// Express's next(err), which skips straight past the route handler to the
// nearest error-handling middleware. Without one registered, Express's
// DEFAULT handler renders an HTML page containing the raw error message and
// a full stack trace with absolute filesystem paths.
//
// That HTML then breaks the frontend outright: src/public/app.js's ingest
// flow does `const data = await res.json()` on the (non-streaming, since
// res.flushHeaders() is only called after validation passes — see above)
// response and throws on the malformed JSON, so the user sees a cryptic
// "Unexpected token '<'" instead of "unsupported file type" or "too large" —
// the same failure class already fixed once in v2.3.3 for a different route.
//
// Must be declared with all FOUR params (err, req, res, next) — that arity is
// how Express recognises an error-handling middleware — and registered AFTER
// the route so it only catches errors from this router's own stack.
router.use((err, req, res, next) => {
  // Full detail server-side only; the client only ever gets a friendly,
  // whitelisted message below — no stack trace, no absolute paths.
  console.error('Add a source upload error:', err);

  // v3.0.1-beta.8-style guardrail (see the ingest route above): if headers
  // were already flushed for an SSE response, we're mid-stream and MUST NOT
  // write a JSON body — that would corrupt the stream. In the current code
  // path multer errors always fire before flushHeaders() is called (upload
  // runs before any SSE setup), so this branch is defense-in-depth rather
  // than a path that's expected to trigger today.
  if (res.headersSent) {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: 'Upload failed unexpectedly.' })}\n\n`);
      res.end();
    }
    return;
  }

  const isMulterError = err instanceof multer.MulterError;

  // 413 Payload Too Large is the semantically correct status for the file
  // exceeding the 50MB cap; every other rejection here (unsupported
  // extension, or any other MulterError code) is a plain 400 — the request
  // itself was invalid, not a server fault.
  if (isMulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: `That file is too large (max ${MAX_FILE_MB} MB). Split it into smaller files and add each one.`,
    });
  }

  if (isMulterError) {
    // Any other multer-level rejection (unexpected field, too many files,
    // etc.) comes from multer's own fixed errorMessages table — hardcoded
    // strings, never a filesystem path — so relaying err.message is safe.
    // Still the client's request shape being wrong, not a 500.
    return res.status(400).json({ error: 'Upload rejected: ' + err.message });
  }

  // Not a MulterError. WHITELIST, don't relay: only an error WE constructed
  // and explicitly marked curatorUserFacing (currently just fileFilter's
  // "unsupported file type" above) is safe to show verbatim. Anything else
  // reaching here — most concretely multer's DiskStorage._handleFile
  // propagating a raw Node fs error on a full disk or unwritable temp dir,
  // e.g. `ENOSPC: no space left on device, open '/var/folders/.../T/3f2a1c'`
  // — is NOT a MulterError and would otherwise leak an absolute filesystem
  // path straight to the client. Only relay what we've vetted; everything
  // else gets one generic, still-actionable message (full detail is already
  // console.error'd above for debugging).
  if (err.curatorUserFacing === true) {
    return res.status(400).json({ error: err.message });
  }

  res.status(400).json({
    error: 'Upload failed — the file could not be saved. Check available disk space and try again.',
  });
});

export default router;

/** Test seam (v4.11.2, G): this route's own multer instance. */
export { upload as __upload };
