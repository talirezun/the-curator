import { Router } from 'express';
import {
  sendMessage,
  planMessage,
  saveConversationViews,
  listConversations,
  readConversation,
  deleteConversation,
  withConversationLock,
  isConversationHeld,
  citedPagesOnDisk,
  normalizePlanRecord,
  normalizePriced,
} from '../brain/chat.js';
import { assertKnownDomain, conversationsPath, isDomainReadonly, listAllConversations, wikiPath } from '../brain/files.js';
import { fileBasis } from '../brain/trash.js';
import { otherComputersFollow } from '../brain/delete-facts.js';
import { isUpdateInProgress, conflictResponse } from '../brain/write-registry.js';
import { readdir } from 'fs/promises';
import path from 'path';
import { validatePinned } from '../brain/chat-pinned.js';
import { validateLayersState } from '../brain/config.js';
// The app's one tokenizer model (characters per token): the constant compile's
// estimate hands llm.js estimateCallRates.
import { CHARS_PER_TOKEN } from '../brain/ingest-queue.js';
// IMPORTED, never re-implemented. isAbortError is llm.js's own classifier for
// "the caller stopped this" (it tags `curatorAborted`, and also matches a raw
// SDK `AbortError` we never got to translate). A second hand-written copy of a
// classifier is the shape that produced the v3.2.0 CRITICAL.
import { isAbortError } from '../brain/llm.js';
import { scrubPaths } from '../brain/scrub-paths.js';
import { toUserError } from '../brain/user-errors.js';
// THE STORE'S OWN VALIDATOR AND THE STORE'S OWN LISTING, imported rather
// than restated. `isSafeSegment` is the predicate the memory store uses to
// decide what it will address, so a project name this route accepts and the
// store then refuses cannot happen — the same rule routes/memory.js follows
// (`validProjectName`). A second copy of a validation rule is a second thing
// that can drift, and it is this repo's most reliably repeated defect.
import { isSafeSegment, listProjects } from '../brain/working-state.js';

const router = Router();

// Reserved one-segment names in the memory layer's own route table. Kept in
// step with routes/memory.js's RESERVED_PROJECT_NAMES — not imported, because
// that module's copy is a ROUTE concern there (`repo-scan` is reserved at the
// route only) and importing a router's constant into another router is a
// coupling neither file wants. Both lists are pinned against each other by
// scripts/test-chat-project-context.js §5.
const RESERVED_PROJECT_NAMES = new Set([
  'projects', 'repo-scan', 'project.md', 'journal.jsonl', 'foundations',
]);

// Conversation IDs are server-generated UUIDs. Reject non-conforming IDs
// before they reach the filesystem layer — defense in depth against
// path-traversal via crafted IDs.
const CONVERSATION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── EVERY ROUTE IN THIS FILE VALIDATES `:domain`. THREE OF FOUR DID NOT. ─────
//
// `:id` has been regex-validated since v2.5.0 and `:domain` never was on the
// read paths, so `domain` went straight into `conversationsPath(domain)` —
// `path.join(getDomainsDir(), domain, 'conversations')` — with no containment
// of any kind. Express decodes the path segment, so `..%2f<something>` arrives
// as `../<something>` and `path.join` resolves it OUT of the domains root.
// Reproduced against a running app: `GET /api/chat/..%2f<x>?q=…` read a
// conversations directory outside the tree.
//
// The traversal itself is pre-existing. What changed is its VALUE: `?q=`
// (added this cycle) turns the listing into an oracle over MESSAGE BODIES, so
// the same request now reports whether a string appears inside files it should
// never have reached, not merely that they exist.
//
// `assertKnownDomain` is IMPORTED from files.js, where `listDomains()` lives.
// It is an exact allow-list, which is strictly stronger than a path-shape test,
// and importing it is the point: a second hand-written copy of a containment
// guard is what produced the v3.2.0 CRITICAL. routes/health.js uses the same
// function, so the two cannot drift.
//
// It runs FIRST in every handler, before the id regex, so nothing derived from
// an unvalidated domain is ever built — not even a path we then throw away.
//
// `errorBody` exists so the JSON body and the SSE `error` frame cannot drift
// into two different disclosure policies. Two hand-maintained copies of a
// scrubber is the shape that produced the v3.2.0 CRITICAL, and the SSE siblings
// this route otherwise copies (ingest, compile) both emit RAW `err.message` —
// which is exactly what must NOT be copied here, because a chat turn's errors
// reach the same fs layer the JSON path was scrubbed for.
//
// v3.99.2: both now go through `errorBody`, which tries the plain-language
// catalogue first (`toUserError`, area 'ai': a bad key, no credit, offline, a
// raw fs error) and returns `{error, detail, code}`. On a miss — a deliberate
// sentence, an abort, anything unrecognised — it is exactly the old scrubbed
// text with no detail, so every deliberate refusal is byte-identical.
function errorBody(err) {
  return withSpent(errorBodyOf(err), err);
}
function errorBodyOf(err) {
  if (!isAbortError(err)) {
    const u = toUserError(err, { area: 'ai', surface: 'chat' });
    if (u) return u.detail ? u : { error: u.error, code: u.code };
  }
  if (err && err.curatorModelGone) return { error: scrubPaths(String(err.message)), code: 'MODEL_GONE' };
  return { error: scrubPaths(String((err && err.message) || 'Unexpected error')) };
}

/**
 * PLAN, THEN READ (2026-12-08): a turn that failed AFTER step 1 (the planner
 * call) completed was billed for it. sendMessage puts `err.spent = { plan:
 * priced }` on that error (chat.js); it rides on the error body and the SSE
 * error frame as `spent`, so the notice can say what step 1 cost. Absent when
 * nothing was billed. Nothing is persisted (the throw rule is unchanged).
 */
function withSpent(body, err) {
  const sp = err && err.spent && typeof err.spent === 'object' ? err.spent : null;
  const plan = sp ? normalizePriced(sp.plan) : null;
  return plan ? { ...body, spent: { plan } } : body;
}

/** The `plan` SSE frame, field by field (chat.js sendMessage's onPlan argument). */
export function planFrame(p) {
  const r = normalizePlanRecord(p) || { how: 'fallback', by: null, chosen: [], cardsShown: null, cardsTotal: null, failed: null, priced: null };
  return { type: 'plan', how: r.how, by: r.by, chosen: r.chosen, failed: r.failed,
    cardsShown: r.cardsShown, cardsTotal: r.cardsTotal, priced: r.priced };
}

function sendError(res, err) {
  // Raw `fs` errors embed absolute paths, which on a real install is the user's
  // home directory and their cloud-storage layout. `scrubPaths` is the v3.3.0
  // scrubber, imported from its single home; it keeps the basename, which is
  // the half that helps.
  res.status(err && Number.isInteger(err.status) ? err.status : 500)
     .json(errorBody(err));
}

// List conversations for a domain.
//
// `?q=` is an OPTIONAL filter, matched against each conversation's title AND
// every message body (case-insensitive) — see matchConversation in
// src/brain/files.js for why the bodies are scanned server-side.
//
// DELIBERATELY NOT VALIDATED BEYOND "is it a string". There is no shape a
// query can take that is unsafe here: it never touches the filesystem (the
// directory is derived from `domain` alone), it is only ever used as the
// argument to String.prototype.includes, and its LENGTH is bounded inside
// listConversations, which is the one place that knows what the bound is for.
//
// The shape worth naming is `?q=a&q=b`, which express delivers as an ARRAY:
// an array reaching `.slice()` slices the array and the `.trim()` after it
// throws, turning a malformed URL into a 500.
//
// MEASURED, NOT ASSUMED: removing this typeof test on its own leaves the
// suite GREEN, because listConversations applies the same test to `opts.q`
// and is the layer that genuinely stops it (removing THAT one throws). So
// this line is DEFENCE IN DEPTH at the HTTP boundary — it normalises the one
// place where a non-string can be introduced by a URL rather than by a
// programming error — and is recorded as such rather than presented as the
// fix. Both are pinned, and the pair mutated together goes red.
// ── v3.72.0: ONE LIST ACROSS EVERY NON-MIRROR DOMAIN (maintainer decision M1) ──
//
// `GET /api/chat?q=&limit=&offset=` → `{ conversations, total, offset, limit,
// unreadable }`. Each row is exactly a per-domain row (listConversations) and
// so carries its `domain` — the folder it was read from — plus `updatedAt` and
// `lastProject` when those were recorded.
//
// SAME GUARDS AS THE ROUTES BELOW, applied to what this one returns rather
// than to a path segment it receives:
//   • `q` goes through the same typeof test as `/:domain` (an array from
//     `?q=a&q=b` is no filter, never a 500) and the same length cap inside
//     listConversations.
//   • A row whose id is not a UUID is DROPPED. Every other route refuses such
//     an id with a 400, so a row carrying one is a row the app could never
//     open or delete — listing it would offer an action that can only fail.
//     `total` counts what survives, so it is the number of rows a client can
//     actually page through.
//   • Mirrors are skipped by isDomainReadonly, the predicate every write
//     surface uses (see listAllConversations).
//
// PAGED, WITH THE TRUE TOTAL. The list reads every conversation file in every
// domain, but the payload is bounded: `limit` defaults to 200 and is capped at
// 500; `total` is the full count after filtering, so a client that shows 200
// can say "200 of 1,340" instead of implying the 200 are all there is.
// A `limit`/`offset` that is not a plain non-negative integer is a 400 — a
// guessed page is a page the user did not ask for.
const ALL_CONVERSATIONS_DEFAULT_LIMIT = 200;
const ALL_CONVERSATIONS_MAX_LIMIT = 500;

function pageParam(raw, fallback) {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^\d{1,6}$/.test(raw)) return null;
  return Number(raw);
}

router.get('/', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = pageParam(req.query.limit, ALL_CONVERSATIONS_DEFAULT_LIMIT);
    const offset = pageParam(req.query.offset, 0);
    if (limit === null || limit < 1) {
      return res.status(400).json({ error: `limit must be a whole number from 1 to ${ALL_CONVERSATIONS_MAX_LIMIT}` });
    }
    if (offset === null) {
      return res.status(400).json({ error: 'offset must be a whole number, 0 or more' });
    }
    const effLimit = Math.min(limit, ALL_CONVERSATIONS_MAX_LIMIT);
    const { conversations, unreadable } = await listAllConversations({ q });
    const openable = conversations.filter(c => typeof c.id === 'string' && CONVERSATION_ID_RE.test(c.id));
    res.json({
      conversations: openable.slice(offset, offset + effLimit),
      total: openable.length,
      offset,
      limit: effLimit,
      unreadable,
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/:domain', async (req, res) => {
  try {
    await assertKnownDomain(req.params.domain);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const conversations = await listConversations(req.params.domain, { q });
    res.json({ conversations });
  } catch (err) {
    sendError(res, err);
  }
});

// Load a full conversation
router.get('/:domain/:id', async (req, res) => {
  try {
    await assertKnownDomain(req.params.domain);
    if (!CONVERSATION_ID_RE.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid conversationId' });
    }
    const conversation = await readConversation(req.params.domain, req.params.id);
    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
    // v3.76.0 (truth audit F9): an answer saved before `citedPages` existed is
    // given `citedPagesNow` — which of its citations are wiki pages on disk
    // NOW — so the Sources list counts pages, not every `[source: …]`. On the
    // response only; the conversation file is never rewritten.
    if (Array.isArray(conversation.messages)) {
      conversation.messages = conversation.messages.map((m) => (
        m && m.role === 'assistant' && !Array.isArray(m.citedPages) && Array.isArray(m.citations) && m.citations.length
          ? { ...m, citedPagesNow: citedPagesOnDisk(req.params.domain, m.citations) }
          : m));
    }
    res.json(conversation);
  } catch (err) {
    sendError(res, err);
  }
});

/**
 * THE SEND'S BODY, read and checked ONCE (Select and ask, CN-24.5: the free plan
 * goes through the SAME normaliser as the send, so the plan is the send). Every
 * refusal is returned as `{ refused: { status, body } }` and raised by the
 * caller ABOVE flushHeaders(); an unknown domain THROWS (assertKnownDomain's
 * 404), which the caller's catch turns into the same status as before.
 */
async function normalizeSendBody(domain, req) {
  const { message, conversationId, responseStyle, provider, model } = req.body;
  // READ SEPARATELY, NOT ADDED TO THE DESTRUCTURE ABOVE, and that is not a
  // style choice: test-chat-model.js:2206 pins that exact destructuring line
  // with a source regex (`/responseStyle, provider, model \} = req\.body/`),
  // so appending `, stream` to it reds a suite this change has no business
  // touching. Recorded rather than worked around silently — a source regex
  // that proves a line EXISTS proves nothing about what it renders (v3.0.17),
  // and this is what that coupling costs the next person to widen this body.
  const wantsStream = req.body.stream === true;
  // v3.64.0 — the pinned project and its work-stream, read on their OWN
  // lines for exactly the reason `stream` above is. Two fields, not one
  // object: the composer sends flat values and a nested body would be a
  // second shape for the same two facts.
  const wantsProject = typeof req.body.project === 'string' ? req.body.project.trim() : '';
  const wantsScope = typeof req.body.scope === 'string' ? req.body.scope.trim() : '';

  if (!message) return { refused: { status: 400, body: { error: 'message is required' } } };

  // Was an inline `listDomains().includes(domain)` returning 400. Now the
  // shared guard, so all four routes in this file refuse the same inputs with
  // the same status — an unknown domain is a missing resource (404), which is
  // what routes/wiki.js and routes/domains.js have always returned for it.
  await assertKnownDomain(domain);

  // responseStyle + provider + model are all optional; sendMessage normalises
  // each one (unknown responseStyle → 'balanced'; a provider without a SAVED
  // Settings key → the global active provider; a model that is not offerable
  // on that provider, or whose provider has no saved key → that provider's
  // default), so an absent or garbage value is always safe.
  //
  // DELIBERATELY NOT VALIDATED HERE. The model allow-list is applied at
  // getProviderInfo(), the single producer of the string both SDKs receive,
  // with normalizeChatModel as chat's own key gate in front of it. Adding a
  // check at this route would leave the other seven generateText entry points
  // open and create a second hand-maintained copy of the guard — the shape
  // that produced the v3.2.0 CRITICAL.
  // ── READ-ONLY DOMAINS DO NOT GET A CONVERSATION FILE (v3.43.0) ────────
  //
  // A Shared Brain mirror declares `readonly: true` in its own CLAUDE.md,
  // and every other write surface in the app honours it: ingest, compile,
  // Health and all five MCP mutators refuse it. Chat was the one hole, and
  // it wrote a real `conversations/<uuid>.json` into the mirror on the first
  // message — the app writing into a folder it tells its own MCP is not
  // writable. Found in the v3.42.0 live end-to-end run.
  //
  // Answering is still allowed, because asking the collective a question is
  // what a mirror is FOR. Only the WRITE is withheld; the transcript is kept
  // in the server's memory for the life of the process instead, so
  // multi-turn context survives and `persisted: false` comes back on the
  // wire (see sendMessage's ephemeral-store comment for the full argument).
  //
  // Resolved HERE, above flushHeaders, and read fresh per request: this is
  // the same policy question isDomainReadonly answers for the other write
  // surfaces, and a CLAUDE.md read that fails must still be able to reach
  // the client as a real status code rather than mid-stream.
  const persist = !(await isDomainReadonly(domain));

  // ── THE PINNED PROJECT IS RESOLVED HERE, ABOVE flushHeaders (v3.64.0) ──
  //
  // CHAT NEVER WRITES TO STATE. This block reads a NAME and checks that it
  // exists; every read of the project's actual content happens in
  // src/brain/chat.js, in-process, and nothing on this path opens a write
  // path into `state/`. The app is read-only over tiers 2 and 3 by
  // invariant and this route does not become the exception.
  //
  // A PROJECT THAT DOES NOT EXIST IS A 400, NOT A WIKI-ONLY ANSWER. The
  // alternative — quietly dropping the pin and answering from the wiki — is
  // the worst outcome available here: the answer still looks authoritative
  // and nothing tells the user their project was not consulted. So the
  // refusal happens while a real status code can still reach the client.
  //
  // SCOPE IS DELIBERATELY NOT VALIDATED. routes/memory.js passes `scope`
  // through verbatim for the reason recorded at its own pass-through: that
  // route used to resolve `latest` itself, and the duplicate resolution was
  // DELETED rather than fixed twice. The store refuses an invalid or
  // reserved scope, and it is the only thing that knows what `latest` means.
  if (wantsProject) {
    if (!isSafeSegment(wantsProject)) {
      return { refused: { status: 400, body: {
        ok: false, reason: 'invalid_project',
        error: `"${wantsProject.slice(0, 40)}" is not a usable project name. Use lowercase letters, digits, `
          + '"." "_" or "-", up to 64 characters.',
      } } };
    }
    if (RESERVED_PROJECT_NAMES.has(wantsProject)) {
      return { refused: { status: 400, body: {
        ok: false, reason: 'reserved_project',
        error: `"${wantsProject}" is reserved and cannot be a project name.`,
      } } };
    }
    // `namesOnly` because existence is the whole question — the per-project
    // summary this listing can also build costs a read per project and
    // nothing here looks at it.
    const listed = await listProjects(domain, { namesOnly: true });
    const known = listed && listed.ok !== false
      && (listed.projects || []).some(p => p.project === wantsProject);
    if (!known) {
      return { refused: { status: 400, body: {
        ok: false, reason: 'project_not_found',
        error: `"${domain}" has no project called "${wantsProject}". `
          + 'Pick another project in Ask, or create it in Agents’ brain.',
      } } };
    }
  }

  // ── SELECT AND ASK (CN-24.3): the pages the user selected on the map ────
  // Checked here, above flushHeaders, like every other refusal: 1..200 unique
  // page paths of THIS domain (chat-pinned.js validatePinned), each one a page
  // on disk now. Absent → the ordinary ask, byte for byte.
  let pinned = null;
  if (req.body.pinned !== undefined) {
    const v = validatePinned(domain, req.body.pinned, await pagePathSet(domain));
    if (!v.ok) {
      // The checked fields ride along: the free plan lists an unknown page as
      // `missing` instead of refusing, and plans the rest with them.
      return { refused: { status: 400, body: { code: v.code, error: v.error, ...(v.pages ? { pages: v.pages } : {}) } }, pinnedCheck: v,
        message, conversationId, responseStyle, provider, model, wantsStream, wantsProject, wantsScope, persist };
    }
    pinned = v.value;
  }
  return { message, conversationId, responseStyle, provider, model, wantsStream, wantsProject, wantsScope, persist, pinned };
}

/** This domain's page paths (`entities|concepts|summaries/<name>.md`), as readWikiPages finds them. */
async function pagePathSet(domain) {
  const set = new Set();
  for (const folder of ['entities', 'concepts', 'summaries']) {
    let names = [];
    try { names = await readdir(path.join(wikiPath(domain), folder), { withFileTypes: true }); } catch { names = []; }
    for (const e of names) if (!e.isDirectory() && e.name.endsWith('.md')) set.add(`${folder}/${e.name}`);
  }
  return set;
}

// Send a message (creates conversation if conversationId omitted)
router.post('/:domain', async (req, res) => {
  // ── CANCELLATION: WHAT COUNTS AS "THE CLIENT IS GONE" ───────────────────
  //
  // MEASURED, NOT ASSUMED (express 4.22.2 / node 22.14, 25 runs per case).
  // Three obvious candidates are all WRONG here, each for the same reason —
  // express.json() has already drained the request body before this handler
  // runs, so the readable side is finished on a perfectly healthy request:
  //
  //   req.destroyed        true on entry in 25/25 NORMAL requests.
  //   req.on('close')      fires on entry in 25/25 NORMAL requests.
  //   req.aborted          false in 25/25 ABORTED requests (legacy, unset).
  //
  // res.on('close') fires in BOTH cases too — on a normal request it simply
  // fires later, after we have written. So the event alone cannot discriminate
  // and `res.on('close', abort)` would cancel every successful turn.
  //
  // The discriminator is the RESPONSE's own write state at the moment close
  // fires. Over 25 aborted requests it was identical every time
  // (`writableEnded:false, writableFinished:false, headersSent:false,
  // destroyed:true`), and on a normal request res.end() sets writableEnded
  // synchronously BEFORE close is emitted. So:
  //
  //   close fired AND we have not written  <=>  the connection died under us.
  //
  // `writableEnded` (end() was called) rather than `writableFinished` (bytes
  // flushed) is the right test: it is the earliest point at which we have
  // committed a response, so it can never lag behind our own write.
  //
  // WHAT THIS DELIBERATELY DOES *NOT* CATCH: an open-but-idle connection. In
  // the SPA, navigating to another conversation or another section leaves the
  // fetch in flight and the socket open, so nothing fires here, the turn runs
  // to completion and sendMessage persists it. That is the required behaviour,
  // not a gap. The only things that reach this code are a genuinely closed
  // connection: the tab closing, or the browser aborting the fetch.
  //
  // CROSS-LAYER NOTE: this makes the FRONTEND the sole author of intent. If
  // views/chat.js ever aborts its in-flight fetch on view teardown, that will
  // read here as a cancel and the turn will stop. Only a Stop control should
  // abort the fetch; a view change must not.
  //
  // Registered before assertKnownDomain, which does not weaken the "nothing
  // derived from an unvalidated domain is ever built" invariant above: an
  // AbortController and a listener on `res` derive nothing from `:domain` and
  // touch no path. One listener on a per-request `res` object also cannot
  // accumulate — the keep-alive SOCKET is reused across requests, `res` is not.
  //
  // MEASURED HONESTLY, because three of the four lines below are DEFENCE IN
  // DEPTH rather than independently load-bearing, and saying otherwise would be
  // claiming coverage this does not have:
  //   • swapping res.on('close') for req.on('close') reds 19 assertions,
  //     including "a turn nobody is watching still persists". That one is the
  //     whole reason the measurement above was done instead of guessing.
  //   • deleting the `writableEnded` line ALONE leaves the suite 58/58 GREEN.
  //     It is a no-op today only because `clientGone` is never read after
  //     res.json() — so the handler is correct by COINCIDENCE without it, and
  //     one reordering (an await added before the write, a post-response hook)
  //     turns it into the 19-red mutation. It stays because it makes the
  //     invariant explicit; it is not claimed as tested behaviour.
  //   • both `if (clientGone) return` lines are green when deleted too. See
  //     each one's own note for why it is kept and what makes it redundant.
  //
  // ── ADDENDUM: THE SSE PATH, AND THE ONE MEASURED LINE THAT MOVES ────────
  //
  // The measurement above was taken against a handler that writes ONCE, at the
  // end. Under `stream: true` this handler flushes headers immediately and then
  // writes frames for the whole turn, so one observation in it is no longer
  // true and must not be relied on:
  //
  //   headersSent — `false` in 25/25 aborted requests as measured, because
  //                 nothing had been written yet. Under SSE it is TRUE from
  //                 flushHeaders() onward, for the entire turn, on a healthy
  //                 request and on an aborted one alike.
  //
  // SO `headersSent` IS NOT A DISCRIMINATOR AND THIS CHECK MUST NOT BE
  // "SIMPLIFIED" TO IT. It would read as "we have answered" from the first
  // millisecond of every streaming turn, so close would never be treated as a
  // disconnect and a streaming turn could never be cancelled at all.
  //
  // `writableEnded` still discriminates, unchanged, and for the same reason it
  // did before: ONLY `res.end()` sets it, and neither setHeader nor
  // flushHeaders nor res.write does. On the SSE path res.end() runs in the
  // handler's `finally`, i.e. strictly after every frame, so at the moment a
  // genuine disconnect fires close it is still false — exactly as measured.
  // The whole streaming change therefore rides on the discriminator that was
  // measured, and touches nothing about how it is derived.
  const controller = new AbortController();
  let clientGone = false;
  res.on('close', () => {
    if (res.writableEnded) return; // we already answered — a normal close
    clientGone = true;
    controller.abort();
  });

  // ── CONTENT-NEGOTIATED: STREAMING IS STRICTLY ADDITIVE (v3.23) ───────────
  //
  // Without `stream: true` in the body this route answers with `res.json(result)`
  // exactly as it always has — same object, same status, same everything. That
  // is not politeness, it is a hard requirement: the pre-redesign shell
  // (`/old`, `src/public/app.js`) used to POST here and read
  // `await res.json()` — that shell was deleted in v3.41.0 and `/old` now
  // just redirects to `/` — and scripts/test-chat-cancel.js still does the
  // same across ~40 assertions today. A route that only spoke SSE would blind
  // the suite that guards cancellation, and would break any other plain-JSON
  // caller the same way the old shell would have broken.
  //
  // `=== true` and nothing looser. A string `"true"`, a `1`, or a truthy object
  // does NOT stream. The strictness is the point: the JSON path is the safe
  // default, so anything ambiguous must land on it rather than on the branch
  // that changes the content type out from under a caller who did not ask.
  //
  // `streaming` (as opposed to `wantsStream`) means "SSE HEADERS ARE ALREADY
  // OUT". Everything downstream branches on THAT, never on the request flag,
  // because the only question that matters after a failure is whether we have
  // already committed to a 200 + text/event-stream. It flips at exactly one
  // place, immediately after flushHeaders().
  let streaming = false;
  const emit = (data) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { domain } = req.params;
    const n = await normalizeSendBody(domain, req);
    if (n.refused) return res.status(n.refused.status).json(n.refused.body);
    const { message, conversationId, responseStyle, provider, model, wantsStream, wantsProject, wantsScope, persist, pinned } = n;

    // ── EVERY REFUSAL HAPPENS ABOVE THIS LINE ─────────────────────────────
    //
    // flushHeaders() commits us to `200 text/event-stream` irrevocably: after
    // it, `res.status(400)` is a no-op and the client is parsing frames. So the
    // missing-message 400 and assertKnownDomain's 404 both run FIRST and reach
    // the client as real status codes with a JSON body, identically on both
    // paths. The ordering is the guarantee; there is no second in-band way to
    // say "your domain does not exist".
    //
    // Deliberately NO `event:` lines. This app carries two SSE dialects —
    // routes/health.js and routes/config.js write `event: <type>` before the
    // data line; routes/ingest.js, routes/compile.js, the ingest queue and
    // sharedbrain write a bare `data:` with a `type` KEY inside the payload.
    // Chat's sibling is compile (one long LLM call, progress then a terminal
    // frame), so it follows compile. Mixing the two would make an `onmessage`
    // handler silently receive nothing.
    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
      streaming = true;
    }

    const result = await sendMessage(domain, conversationId || null, message, {
      responseStyle, provider, model, signal: controller.signal, persist, tryOnce: req.body.tryOnce === true,
      // EMPTY STRING → undefined, so a body with no project takes a
      // byte-identical path to before: sendMessage branches on a non-empty
      // string, and `project: ''` would be falsy there anyway — passing
      // undefined says so at the boundary rather than relying on it.
      project: wantsProject || undefined,
      projectScope: wantsScope || undefined,
      // undefined on the JSON path, which generateText normalises to null — so
      // a non-streaming request takes a byte-identical path to before.
      //
      // The frame is CONSTRUCTED here rather than forwarded as `emit(d)`,
      // because the wire contract belongs to this file. llm.js's
      // makeDeltaEmitter already guarantees a non-empty `text` and a `type` of
      // exactly 'content' or 'reasoning' (an empty delta is dropped there, and
      // that drop is load-bearing upstream: an empty delta would COMMIT the
      // attempt and disable the retry ladder for no visible benefit). Naming
      // the two fields explicitly means a future field added to llm.js's
      // internal delta shape cannot leak onto the wire unreviewed.
      onDelta: wantsStream ? (d) => emit({ type: d.type, text: d.text }) : undefined,
      // Constellation (CN-7, 2026-12-05): ONE additive `read` frame, before the
      // model call, naming the pages already chosen for the prompt (domain-
      // relative paths). SSE only: undefined on the JSON path, which therefore
      // stays byte-identical. Constructed here, field by field, for onDelta's
      // reason: the wire contract belongs to this file.
      // Select and ask (CN-24): with a selection the frame adds `pinned: true`
      // and `titleOnly` (the selected pages sent by title only, drawn hollow);
      // without one those keys are absent.
      onRead: wantsStream ? (pages, extra) => emit({ type: 'read', domain, pages: pages.filter((p) => typeof p === 'string'),
        ...(extra && extra.pinned === true ? { pinned: true, titleOnly: (extra.titleOnly || []).filter((p) => typeof p === 'string') } : {}) }) : undefined,
      // PLAN, THEN READ (2026-12-08): two additive frames around step 1 (the
      // planner call), SSE only. `planning` when it starts; `plan` when it
      // returns — chosen pages and why, or the fallback and why it failed —
      // BEFORE the `read` frame. Constructed field by field (the wire contract
      // belongs to this file). A small wiki and a selection ask send neither.
      onPlanning: wantsStream ? () => emit({ type: 'planning' }) : undefined,
      onPlan: wantsStream ? (p) => emit(planFrame(p)) : undefined,
      ...(pinned ? { pinned } : {}),
    });
    // The client hung up while we were working. The turn still ran to
    // completion and sendMessage has already persisted it — see the
    // persistence rule at that write — so there is nothing to recover, only
    // nobody left to tell. Writing here is pointless rather than fatal:
    // measured over 25 aborted requests, res.json() on a destroyed socket
    // neither threw nor emitted 'error' (an unguarded second res.end() did not
    // either). We return anyway, because serialising a response for a socket
    // that is gone is work with no reader.
    //
    // Deleting this line alone leaves the suite GREEN (measured): res.json() on
    // a destroyed socket is inert, so skipping it saves work and changes no
    // observable behaviour. Hygiene, not a guarantee — recorded as such.
    if (clientGone) return;
    // The terminal frame carries the FULL sendMessage result, unchanged and
    // un-enumerated — the same object `res.json` sends on the other path, so
    // the two surfaces cannot disagree about what a turn produced. Enumerating
    // fields here is how `usage` would have become the app's next dead-data
    // field (v3.9.0 finding 7); the suite instead pins the frame's exact key
    // set, so a NEW field is a green change and a field named `type` — which
    // would clobber the frame's own discriminator and hang the consumer — is a
    // red one.
    if (streaming) return emit({ type: 'done', ...result });
    res.json(result);
  } catch (err) {
    // Same reason as above, one branch earlier: nothing can reach a closed
    // socket. A cancel is also NOT an incident — logging every user Stop as an
    // error is how a log stops being read, which is the rule the status check
    // below already encodes for a self-produced 404.
    //
    // Also GREEN when deleted alone, and the REASON is worth recording because
    // it is a dependency on another module: generateText normalises ANY error
    // raised once its signal has fired into a tagged abort error
    // (`isAbortError(err) || signal.aborted -> throw makeAbortError()`), so a
    // post-cancel failure arrives here already classified and is caught by the
    // isAbortError branch below instead. This line is what keeps that true for
    // a failure raised OUTSIDE generateText — a writeConversation EACCES after
    // the user left — which no offline fixture currently reaches.
    if (clientGone) return;
    // Headers are already out and the status is already 200, so there is no
    // status code left to send: on this path EVERY failure is an in-band frame.
    // That includes an abort with the connection still open (the SDK raising
    // its own AbortError) — the client is still parsing and would otherwise
    // wait forever for a `done` that never comes. llm.js's ABORT_MESSAGE is
    // already a finished, user-readable sentence, so it needs no dressing.
    //
    // SCRUBBED, and this is the one place this route deliberately DIVERGES
    // from the ingest/compile idiom it otherwise copies: both of those emit a
    // raw `err.message`. A chat turn reaches the same conversation-file fs
    // layer whose absolute paths the JSON branch has always scrubbed, so the
    // frame goes through the same `errorBody` the JSON branch uses.
    //
    // A refusal we produced ourselves cannot reach here — every one of them is
    // above flushHeaders — so a streaming error is always genuinely
    // unexpected, EXCEPT an abort, which is a user action and must not be
    // stack-traced (logging every Stop is how a log stops being read).
    if (streaming) {
      if (!isAbortError(err)) console.error('Ask stream error:', err);
      const b = errorBody(err);
      return emit({
        type: 'error', message: b.error,
        ...(b.detail ? { detail: b.detail } : {}),
        ...(b.code ? { code: b.code } : {}),
        ...(b.spent ? { spent: b.spent } : {}),
      });
    }
    // An abort with the connection still OPEN is not something this route can
    // cause — `controller` is per-request and only the close handler above ever
    // fires it. It would mean an SDK raised its own AbortError (e.g. an
    // internal timeout). The client is still waiting, so it must get an answer:
    // returning silently here would hang the browser forever. It is reported
    // without a stack trace because llm.js's ABORT_MESSAGE is already a
    // finished, user-readable sentence.
    if (isAbortError(err)) return sendError(res, err);
    // A refusal we produced ourselves (an unknown domain) carries a status and
    // is an ordinary 404, not an incident — stack-tracing it to stderr on every
    // probe is how a log stops being read. Anything without a status is genuinely
    // unexpected and still gets logged.
    if (!(err && Number.isInteger(err.status))) console.error('Ask error:', err);
    sendError(res, err);
  } finally {
    // GUARDED, not unconditional. On the JSON path res.json() has already
    // ended the response and an extra res.end() would be a no-op — but "a
    // no-op" is a claim about express internals, and the requirement here is
    // that the non-streaming path is UNCHANGED, not that a change happens to
    // be harmless. On the SSE path this is the only thing that ends the
    // response, and it must run on every exit including a disconnect, which is
    // why it is a finally rather than a line after each frame.
    if (streaming) res.end();
  }
});

// Delete a conversation
// ── THE FREE PLAN OF A SELECTION ASK (CN-24.5) ─────────────────────────────
//
//   POST /api/chat/:domain/plan   body: the send's own fields (message,
//        conversationId, responseStyle, provider, model, project, scope, pinned)
//        → 200 { full, part, titleOnly, notSent, readPaths, titleOnlyPaths,
//                notSentPaths, missing, promptChars, inputTokens }
//
// THE PLAN IS THE SEND: the body goes through the send's normaliser and the
// counts come from the SAME buildPrompt call the send makes (chat.js
// planMessage → prepareTurn). No model call, no write, no retrieval. `pinned` is
// required (a plan prices a selection). A selected page that is no longer in the
// wiki is NOT a refusal here: it is listed in `missing` (and counted as not
// sent), so the chip can say so before the paid send — which refuses it.
// `inputTokens` = promptChars / CHARS_PER_TOKEN, the app's one tokenizer model.
// server.js exempts this exact route from the mutating-request lull counter
// (isChatPlanRequest): a plan fetched as the user types must not hold back the
// background Health scan or the map's layout job.
const PLAN_PATH_RE = /^\/chat\/[^/]+\/plan\/?$/;
export function isChatPlanRequest(method, pathUnderApi) {
  return method === 'POST' && typeof pathUnderApi === 'string' && PLAN_PATH_RE.test(pathUnderApi);
}

router.post('/:domain/plan', async (req, res) => {
  try {
    const { domain } = req.params;
    await assertKnownDomain(domain);   // an unknown domain is a 404 before anything in the body is read
    if (!req.body || req.body.pinned === undefined) {
      return res.status(400).json({ code: 'invalid-pinned', error: 'A plan needs the selection: pinned: { pages, origin }.' });
    }
    const n = await normalizeSendBody(domain, req);
    let pinned = n.pinned;
    let missing = [];
    if (n.refused) {
      const v = n.pinnedCheck;
      if (!(v && v.code === 'pinned-unknown-page')) return res.status(n.refused.status).json(n.refused.body);
      missing = v.pages || [];
      pinned = { pages: v.known || [], origin: v.value.origin };
    }
    let plan;
    if (pinned.pages.length === 0) {
      plan = { full: 0, part: 0, titleOnly: 0, notSent: 0, readPaths: [], titleOnlyPaths: [], notSentPaths: [], missing: [], promptChars: 0 };
    } else {
      plan = await planMessage(domain, n.conversationId || null, n.message, {
        responseStyle: n.responseStyle, provider: n.provider, model: n.model, persist: n.persist,
        project: n.wantsProject || undefined, projectScope: n.wantsScope || undefined, pinned,
      });
    }
    const allMissing = [...missing, ...plan.missing.filter((p) => !missing.includes(p))];
    const notSentPaths = [...plan.notSentPaths.filter((p) => !allMissing.includes(p)), ...allMissing];
    res.json({
      full: plan.full, part: plan.part, titleOnly: plan.titleOnly, notSent: notSentPaths.length,
      readPaths: plan.readPaths, titleOnlyPaths: plan.titleOnlyPaths, notSentPaths,
      missing: allMissing,
      promptChars: plan.promptChars,
      inputTokens: Math.round(plan.promptChars / CHARS_PER_TOKEN),
    });
  } catch (err) {
    if (!(err && Number.isInteger(err.status))) console.error('Ask plan error:', err);
    sendError(res, err);
  }
});

// ── SAVED VIEWS (Keep your research, CN-26.2) ──────────────────────────────
//
//   PUT /api/chat/:domain/:id/views  body { views: [view, …] } (the WHOLE list)
//        → 200 { views } | 400 invalid-views | views-too-many | 404 | 409 read-only
//
// A view = { id: uuid, name: 1..80 chars, answerIndex: int|null,
// selection: ['<domain>:<path>' ≤ 200, each ≤ 400 chars], layers: LayersState
// (config.js validateLayersState, the setting's own validator),
// camera?: { key ≤ 512 chars, pos: [3 finite], target: [3 finite] }, savedAt: ISO }.
// At most 20. Stored as `conversation.views` (synced with the conversation, by
// design) through chat.js saveConversationViews, inside the conversation's lock,
// so a send finishing meanwhile keeps it. Unknown keys of a view are dropped.
// A mirror's conversations are never written: 409.
export const VIEWS_MAX = 20;
export const VIEW_SELECTION_MAX = 200;
const UUID_RE = CONVERSATION_ID_RE;
const finite3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x));
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001F\u007F]/;
export function validateViews(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.views)) return { code: 'invalid-views', error: 'Send { views: [ … ] }.' };
  if (body.views.length > VIEWS_MAX) return { code: 'views-too-many', error: `At most ${VIEWS_MAX} saved views per conversation.` };
  const out = [];
  const ids = new Set();
  for (const v of body.views) {
    const bad = (why) => ({ code: 'invalid-views', error: `A saved view is not valid: ${why}.` });
    if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('not an object');
    if (typeof v.id !== 'string' || !UUID_RE.test(v.id) || ids.has(v.id)) return bad('id');
    ids.add(v.id);
    if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > 80 || CONTROL_RE.test(v.name)) return bad('name');
    if (!(v.answerIndex === null || (Number.isInteger(v.answerIndex) && v.answerIndex >= 0 && v.answerIndex < 10000))) return bad('answerIndex');
    if (!Array.isArray(v.selection)) return bad('selection');
    if (v.selection.length > VIEW_SELECTION_MAX) return { code: 'views-too-many', error: `A saved view holds at most ${VIEW_SELECTION_MAX} pages.` };
    const sel = new Set();
    for (const r of v.selection) {
      if (typeof r !== 'string' || r.length > 400 || CONTROL_RE.test(r) || !/^[^:\s][^:]*:(entities|concepts|summaries)\/[^/\\]+\.md$/.test(r)) return bad('selection');
      sel.add(r);
    }
    const layers = validateLayersState(v.layers);
    if (!layers) return bad('layers');
    let camera;
    if (v.camera !== undefined) {
      const c = v.camera;
      if (!c || typeof c !== 'object' || typeof c.key !== 'string' || !c.key || c.key.length > 512 || !finite3(c.pos) || !finite3(c.target)) return bad('camera');
      camera = { key: c.key, pos: c.pos.slice(), target: c.target.slice() };
    }
    if (typeof v.savedAt !== 'string' || v.savedAt.length > 40 || !Number.isFinite(Date.parse(v.savedAt))) return bad('savedAt');
    out.push({ id: v.id, name: v.name, answerIndex: v.answerIndex, selection: [...sel], layers, ...(camera ? { camera } : {}), savedAt: v.savedAt });
  }
  return { views: out };
}

router.put('/:domain/:id/views', async (req, res) => {
  try {
    const { domain, id } = req.params;
    await assertKnownDomain(domain);
    if (!CONVERSATION_ID_RE.test(id)) return res.status(400).json({ error: 'Invalid conversationId' });
    if (await isDomainReadonly(domain)) {
      return res.status(409).json({ code: 'read-only', error: 'This brain is read-only here, so its conversations are not saved and views cannot be saved here.' });
    }
    const v = validateViews(req.body);
    if (v.code) return res.status(400).json(v);
    const r = await saveConversationViews(domain, id, v.views);
    if (!r.ok) return res.status(404).json({ error: 'Conversation not found' });
    res.json({ views: r.views });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/:domain/:id/delete-preview', async (req, res) => {
  try {
    const { domain, id } = req.params;
    await assertKnownDomain(domain);
    if (!CONVERSATION_ID_RE.test(id)) return res.status(400).json({ error: 'Invalid conversationId' });
    const file = path.join(conversationsPath(domain), `${id}.json`);
    // The basis is taken BEFORE the read: a message written in between refuses the press, never slips under it.
    let basis = null;
    try { basis = await fileBasis(file); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
    const conv = basis ? await readConversation(domain, id) : null;
    if (!conv) return res.status(404).json({ ok: false, error: 'Conversation not found' });
    const othersFollow = await otherComputersFollow();
    res.json({
      ok: true, id, domain,
      title: typeof conv.title === 'string' && conv.title.trim() ? conv.title.trim() : 'Untitled',
      messages: Array.isArray(conv.messages) ? conv.messages.length : 0,
      lastAt: conv.updatedAt || conv.createdAt || null,
      basis, othersFollow,
    });
  } catch (err) {
    if (err && err.code === 'ENOENT') return res.status(404).json({ ok: false, error: 'Conversation not found' });
    sendError(res, err);
  }
});

router.delete('/:domain/:id', async (req, res) => {
  try {
    const { domain, id } = req.params;
    await assertKnownDomain(domain);
    if (!CONVERSATION_ID_RE.test(id)) return res.status(400).json({ error: 'Invalid conversationId' });
    if (isUpdateInProgress()) {
      const { status, body } = conflictResponse('delete a conversation');
      return res.status(status).json(body);
    }
    const basis = req.body && typeof req.body.basis === 'string' ? req.body.basis.trim() : '';
    if (!basis) {
      return res.status(400).json({ ok: false, reason: 'basis_required', error: 'Preview the conversation before deleting it.' });
    }
    const out = await withConversationLock(domain, id, async () => {
      if (isConversationHeld(domain, id)) {
        return {
          status: 409,
          body: {
            ok: false, reason: 'busy', conflict: 'write_in_progress',
            error: 'This conversation is being answered or saved right now. Delete it when that is done.',
          },
        };
      }
      try {
        const r = await deleteConversation(domain, id, { expect: basis });
        if (r && r.notFound) return { status: 404, body: { ok: false, error: 'Conversation not found' } };
        return { status: 200, body: { ok: true, success: true, trash: r.trash } };
      } catch (err) {
        if (err && err.code === 'CHANGED') return { status: 409, body: { ok: false, reason: 'changed', error: err.message } };
        if (err && err.code === 'LEFT_BEHIND') return { status: 500, body: { ok: false, reason: 'left-behind', error: err.message } };
        throw err;
      }
    });
    res.status(out.status).json(out.body);
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
