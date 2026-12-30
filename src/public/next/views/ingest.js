// View: Ingest — "the way material gets in". Drop a file (or several);
// each is decomposed into entity, concept and summary pages and merged
// into what's already there.
//
// PHASE 1 (shipped) — the SINGLE-FILE path: setFile/submitIngest, ported
// from src/public/app.js's single-file flow (roughly its lines 71–618).
// Unaffected by everything below: 1 file, picked for the first time with
// no batch already in progress, still goes straight through pickSingleFile
// -> runIngest exactly as before.
//
// PHASE 2 (this pass) — the BATCH QUEUE: 2+ files, ported from
// src/public/app.js's "BATCH INGEST QUEUE" section (its lines ~619–1716).
// Two different kinds of code came from that section, on purpose:
//   - 13 pure DATA/LOGIC helpers are IMPORTED, byte-identical, from
//     ../shared/ingest-queue-logic.js — never reimplemented here. A drift
//     tripwire test (scripts/test-next-ingest-logic-drift.js) string-
//     compares them against app.js's own copies. 11 of the 13 come from
//     app.js's contiguous 669–883 range; computeQueueStatusCounts (the
//     "no item can be lost" bucketing invariant) and computeQueueSpentLabel
//     (in-progress-zero vs terminal-zero) were added later from app.js's
//     SEPARATE ~970–1085 range — both were briefly REIMPLEMENTED here
//     instead of imported (the shared/reimplement boundary had been drawn
//     by app.js LINE RANGE rather than by NATURE), and computeQueueSpentLabel
//     had already drifted cosmetically (template literal vs string
//     concatenation) before that was caught and fixed. Do not reintroduce
//     local copies of either — see the shared module's own header comment.
//   - The remaining HTML-string builders (app.js 885–1135, minus the two
//     above) are REIMPLEMENTED below in this shell's own markup/classes —
//     they're presentation, and presentation is what legitimately differs
//     between the two frontends.
// The three real defects the maintainer found in production and their
// fixes are preserved exactly — see the functions named in each comment
// below: (1) selections ACCUMULATE across every picker/drop event, batch
// mode is sticky (handleSelectedFiles/addFilesToQueueSelection); (2)
// cancel gives immediate feedback, terminal status always beats a stale
// cancelRequested/pauseRequested flag (computeQueueInFlight); (3) a
// terminal batch is Dismiss-able without a page reload, UI-only
// (dismissQueuePanel).
//
// DELIBERATE DIVERGENCE from app.js, recorded so it isn't "fixed" back:
// app.js's drop zone/file input stay visible and clickable even while a
// batch is live or sitting terminal-but-undismissed (its static HTML never
// hides them; refreshIngestBtnAvailability() just disables the single-file
// Ingest button when the domain is busy). This shell instead hides the
// single-file form ENTIRELY whenever a batch exists (state.queueModeActive
// || state.queueJob — see renderMain) and shows only the queue UI. Chosen
// because this shell rebuilds the whole panel from scratch on every
// render (setMain/innerHTML replace), so there's no natural place for a
// second, independent form to coexist with the queue panel the way two
// always-present static HTML blocks can in app.js. The batch UI is
// self-explanatory while live, and v3.3.1's Dismiss button (ported here
// too — see #3 above) always gives a visible way back to the single-file
// form once terminal, so nothing is unreachable — but it IS a real
// interaction difference from the production-proven design, not a neutral
// implementation detail, and should be treated as reviewable if app.js's
// behaviour here ever turns out to matter for a reason this comment didn't
// anticipate.
//
// Backend used (all pre-existing):
//   GET  /api/domains/stats                        → {domains:[{slug,displayName,...}], readonlyDomains:[slug,...]}
//   -- single-file (src/routes/ingest.js) --
//   POST /api/ingest  (multipart: domain, file, overwrite?)
//     → plain JSON error/duplicate, or an SSE stream of {type:'progress'|
//       'wait', pct, message} events then one {type:'done', ...} or
//       {type:'error', message}.
//   -- batch queue (src/routes/ingest-queue.js, mounted at /api/ingest-queue) --
//   POST /estimate            {domain, files:[{name,size}]} → free cost estimate
//   POST /                    multipart {domain, files[], overwrite?, budgetUsd?} → {ok, jobId, job}
//   GET  /active               → {ok, job|null} — the ONE globally active (non-terminal) job, if any
//   GET  /:jobId                → {ok, job}
//   GET  /:jobId/stream          → SSE: {type:'job', job} on connect, then
//                                  {type:'item-progress', idx, pct, message} and
//                                  {type:'job', job} per change, {type:'done', job} at the end
//   POST /:jobId/start           → start or resume → {ok, job}
//   POST /:jobId/pause            → {ok, job}
//   POST /:jobId/cancel            → {ok, job}
//
// Cross-view write gate: EVERY real write registers with app.js's
// beginDomainWrite()/isDomainWriteBusy() — the CONTRACT (is a write
// genuinely in progress THIS INSTANT, not "an operation exists") lives in
// app.js's own docblock; which other views currently read the gate is
// deliberately not enumerated here — an earlier version of this comment
// named a specific caller count and an independent audit found it had
// already gone stale. Check with grep if it matters for what you're doing.
//   - Single-file: this mount's own ingest, AND any still running from an
//     abandoned earlier mount, since that fetch is deliberately never
//     aborted on navigate-away (no server-side "get status" endpoint
//     exists for it — nothing to reattach to, so aborting would just make
//     the gate lie). See runIngest's own comment.
//   - Batch: the OPPOSITE choice, and it's the right one BECAUSE the
//     backend genuinely supports reattachment here (GET /active, GET
//     /:jobId, GET /:jobId/stream all exist). Leaving Ingest calls
//     detachQueueStream() (aborts the SSE fetch, which releases the write
//     handle in its own `finally`); returning calls checkActiveQueueJob(),
//     which re-fetches the live snapshot and reattaches the stream if the
//     job is 'running' — resurrecting a REAL progress view, not a fake
//     one, because the server can actually hand one back. Ported from
//     src/public/app.js's own tab-switch handler + checkActiveQueueJob.
//     An independent audit found that detach's release ALSO used to be
//     the ONLY thing holding the gate busy for a batch — so leaving
//     Ingest mid-batch made the gate read false while the job kept
//     running server-side. Closed by app.js's active-job watcher
//     (reportPossibleActiveJob(), called from applyQueueJobSnapshot below)
//     — a SHELL-level handle sourced from server truth, independent of
//     this view's own mount state or stream.

import {
  registerView, setSidebar, setMain, eyebrow, emptyCard, escapeHtml, icon,
  isCurrentMount, reportAsyncMountFailure, reportAsyncActionFailure,
  beginDomainWrite, isDomainWriteBusy, getDomainWriteLabel, onWriteGateChange,
  reportPossibleActiveJob, navigate, requestSettingsSection, openReader,
} from '../app.js';

// The 13 pure data helpers — byte-identical copies of src/public/app.js's
// own, imported (never reimplemented) per the drift-tripwire contract
// documented in ../shared/ingest-queue-logic.js's own file header.
// computeQueueStatusCounts/computeQueueSpentLabel used to be reimplemented
// locally in THIS file — moved into the shared module after review found
// that the shared/reimplement boundary had been drawn by app.js LINE RANGE
// rather than by NATURE, and these two pure-logic functions (no markup
// returned) had fallen on the wrong side of it. Do not reintroduce local
// copies of these two — see the shared module's own header comment.
import {
  queueRowNote,
  queueBusyTransition, formatQueueBytes, formatTokenRange,
  duplicateCopy,
  pausedReasonCopy, statusPillMeta, resolveEstimateFileList, dedupeQueueFiles,
  extractConflictJobId, formatHealthCounts, sanitizeDisplayName,
  computeQueueStatusCounts,
} from '../shared/ingest-queue-logic.js';
import { sourceHasHardData } from '../shared/hard-data.js';
import { renderListboxHtml, mountListbox, closeAllListboxes } from '../shared/listbox.js';
// Context's one-shot "open this project on your next arrival" request (v3.65.2,
// I2) — the SAME export views/domains.js already imports, for the same reason
// and under the same constraint: it is a hoisted function declaration, so the
// import cycle through app.js is safe as long as it is only CALLED from a click
// handler, never at evaluation time.
import { requestProject } from './memory.js';
// The ONE text system in /next (shared/text.js). Imported, never re-implemented.
// This view rendered its cost ESTIMATE — the figure a user decides to spend on —
// in a bespoke label/value row, and its static "what this view does" sentence in
// `.view-body`, a class that also means "loading placeholder" and "empty state"
// elsewhere in the tree. renderReadout and renderDescription are those two roles.
// scripts/test-next-memory-ingest-text.js asserts these imports are present AND
// reached: a component that ships unused is the shape this repo keeps re-learning.
// renderInfoMark is the shared ⓘ + panel pair (v3.54.0). It is used HERE for
// exactly one thing: the estimator's 140-226-word `basis`, which used to render
// as the cost readout's provenance line. The ≤20-word `basisLede` — including
// the caveat that real spend can exceed the range — stays visible; see
// renderQueueEstimate for why that split is not negotiable on a money surface.
import {
  renderStatus, renderReadoutGroup, renderViewHeader, renderInfoMark,
  captureOpenInfoPanels, restoreOpenInfoPanels,
} from '../shared/text.js';

// The honest USD renderer. NOT one of the byte-pinned 13 above — it is a
// separate module precisely because those are frozen to app.js and this
// fixes a defect in how money is displayed. See ../shared/format-usd.js.
import { moneyWords, formatUsdHonest } from '../shared/format-usd.js';
// v4.4.0: the hosted Add tab's typical run line says its cost in plain words
import { fmtSize, fmtSizeDelta, fmtTokens, fmtTokenFigure } from '../shared/format.js';
// THE ADD TAB (2026-12-02, "Your brain" B-9): kit v2 parts only — see the
// block "THE ADD TAB" near the end of this file.
import { button, costText, infoTip } from '../shared/button.js';
import { row } from '../shared/row.js';
import { tag } from '../shared/labels.js';
import { marker, statusChip } from '../shared/status.js';
import { notice, said } from '../shared/notice.js';
import { PUT_AWAY } from '../shared/put-away.js';
import { writingWords } from '../shared/words.js';
import { icon as kitIcon } from '../shared/icons.js';
import { skeletonBar, skeletonBlock, skeletonRows } from '../shared/skeleton.js';
import { drawerContent, drawerSection, drawerFacts, drawerNote } from '../shared/drawer.js';
import { renderFoldRow } from '../shared/section.js';
// v3.71.1: the main header's ⓘ is the `ingest.page` explainer — the SAME
// entry the domain page's ① Ingest carries.
import { explainerHtml } from '../shared/explainer.js';

// The design system's two-layer progress ring, and the map from the pct
// src/brain/ingest.js actually sends onto its five REAL phases. Read that
// module's header before changing anything here: the outer ring is only
// ever allowed to move because a stage genuinely advanced, and the ingest
// map deliberately leaves Saving / Extracting / Planning at stageProgress
// 0 because those phases report nothing while they run. Planning is the
// one v3.0.17 was reported as "hung" on.
import {
  progressRingHtml, INGEST_STAGES, mapIngestPctToStage, ringAria,
} from '../shared/progress-ring.js';
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
// The ONE age vocabulary — see shared/age.js for why the day-resolution
// ladder is a separate function from the second-resolution one the memory
// rows and the tray speak, and why the dot and the words are cut on one set
// of bands.
import { formatDayAge, freshnessDotHtml, clockGlyph } from '../shared/age.js';
// CONTINUITY BY IDENTITY (v3.65.1). The ONE mapping from an install's domain
// index to its colour slot; the colours are shared/sidebar.css's
// `.cur-sb-dot-N`. This list is a SECOND implementation of the sidebar row's
// anatomy and stays one this release (re-pointing it at renderSidebarRow is a
// second adoption with its own suites) — but the dot it now carries is the
// kit's own glyph and the kit's own colour, so a destination row and that
// domain's row on the Domains rail cannot disagree.
import { identitySlotClass } from '../shared/sidebar.js';
// THE DEPTH BAR (design rule 6, v3.66.0). The batch panel is one of the four
// hosts OUTSIDE a monitor, so it imports the bar from its public address. See
// `queueBudgetFacts` for the one reading it draws: spend against the cap.
import { renderDepthCell } from '../shared/depth-bar.js';
// THE RUN LINE (v3.67.0) — the one line every AI action in the app carries:
// which model runs it, what it should cost, and one door to Providers & keys;
// after a run, what ran and what it cost. Ingest uses it three times: under the
// single-file Ingest button, beside the batch estimate's readouts, and in the
// single-file outcome. See shared/ai-run.js for its rules (human model label,
// `formatUsdHonest` only, no tone colour, disabled-never-hidden with no key).
import { modelNoticeHtml } from '../shared/model-notice.js';
import { MODEL_PICKED, renderRunsOn, renderSpent, aiActionDisabledAttrs, wireAiRunDoors } from '../shared/ai-run.js';
import { readDomainStats } from '../shared/domain-stats.js';
// v3.99.2 plain-language errors: one sentence a person can act on, and the raw
// text below it as "Technical detail (for support):", always visible.
import {
  userMessageFrom, errorFromResponse, renderUserError, renderErrorDetail,
  plainError, errorDetailOf, supportLineText,
} from '../shared/net.js';
import { SOURCE_EXTENSIONS, SOURCE_ACCEPT, SOURCE_TYPES_LINE, isTextSource, refusedSourceAdvice } from '../shared/source-types.js';

const ALLOWED_EXT = SOURCE_EXTENSIONS;
const QUEUE_API = '/api/ingest-queue';

function freshState() {
  return {
    loadingDomains: true,
    domainsError: null,
    domains: [],           // [{slug, displayName}] — readonly mirrors already filtered out
    domain: null,           // selected domain slug
    file: null,             // File | null
    fileError: null,        // string | null — bad extension on selection
    dragActive: false,
    submitting: false,      // an ingest THIS MOUNT started is in flight
    progress: null,         // {pct, label, waiting, phaseStartedAt} | null
    duplicate: null,        // {filename} | null
    result: null,           // {title, changes, warnings, truncated, wasOverwrite, tokenUsage, unchangedExpanded} | null
    errorMessage: null,
    // The SSE error frame's `code`, or null. Held beside the message rather than
    // folded into it: the sentence is what a user reads, the code is what
    // decides which block renders it, and collapsing the two is what made
    // every ingest failure land on one generic red wall with no action.
    errorCode: null,
    // v3.99.2: the technical detail behind `errorMessage` (the SSE frame's
    // `detail`, or the raw text an older server sent), shown below the plain
    // sentence. '' when there is none.
    errorDetail: '',

    // ── The single-file run line (v3.67.0) ────────────────────────────
    // POST /api/ingest-queue/estimate with ONE file answers `runsOn` for the
    // file on the form. Held as READY MARKUP, like Chat's compile state:
    // renderIngestForm runs on every render and is executed by suites that
    // bind `state` but nothing from shared/ai-run.js, so it gains no free
    // identifier. All '' / null until an answer for THIS file and THIS
    // destination lands (`singleRunsOnKey` says which one it is for).
    singleRunsOnKey: null,
    singleRunLineHtml: '',
    singleRunsOn: null,
    singleKeyAttrs: '',

    // ── Server-backed activity (v3.24.0) ─────────────────────────────
    // The record GET /api/ingest/activity holds for the SELECTED domain,
    // or null. This is what makes a single-file ingest survive navigating
    // away, a reload and a second tab: the events were always arriving and
    // always being dropped (see runIngest's setProgress comment), so the
    // fix is not to keep the fetch alive, it is to let the server remember.
    remote: null,               // wire record for state.domain, or null
    // `remote.phaseStartedAt` is on the SERVER's clock. This is the same
    // instant expressed on THIS machine's clock, computed once per fetch as
    // `Date.now() - (serverNow - phaseStartedAt)` — a subtraction of two
    // readings from the same clock, so machine-to-machine skew cancels and
    // is never reasoned about. Everything on screen ticks from this.
    remotePhaseStartedAtLocal: null,
    remoteError: null,          // a failed activity fetch; never blanks what is on screen
    remoteResultExpanded: false, // the restored result's unchanged-pages fold

    // Every domain the server says has a single-file ingest RUNNING, sorted.
    // Kept because `remote` above deliberately holds only the SELECTED
    // domain's record, and the sidebar has to be able to mark a row that is
    // not the selected one. See renderSidebar's live-marker block, and
    // adoptDestination for why one record being invisible was the whole bug.
    runningDomains: [],

    // Every SETTLED record the server still remembers, newest-finished first,
    // stored RAW — NOT filtered by this viewer's acknowledgements.
    //
    // THE ACK IS APPLIED AT READ TIME, DELIBERATELY, and that is the whole
    // reason this holds the raw set. `dismissSettledElsewhere` and
    // `dismissRemoteOutcome` both write the ack to localStorage and re-render
    // immediately; if the ack had been applied HERE, at fetch time, a dismissal
    // would not take effect until the next poll landed — up to 15 seconds of a
    // notice the user has already told us to remove. `pendingRemoteOutcome`
    // already reads `isActivityAcked` at call time for exactly this reason;
    // these two surfaces follow it rather than inventing a second convention.
    settledActivity: [],

    // Whether this mount still owes its one-and-only destination adoption.
    // Lives on `state` — NOT at module scope like `refreshingDomainStats` —
    // precisely because onEnter replaces `state` wholesale, and "has anyone
    // chosen a destination in THIS mount" is a per-mount question. It is
    // cleared by the first activity fetch to land and by selectDomain,
    // whichever comes first; see adoptDestination.
    destinationAdoptionPending: true,

    // ── Batch queue (Phase 2) ────────────────────────────────────────
    // Pre-job (confirm-gate) state — mirrors src/public/app.js's
    // selectedFiles/queueModeActive/queueEstimate.
    queueModeActive: false,     // sticky once true — see handleSelectedFiles
    selectedFiles: [],           // File[] accumulated, pre-job
    queueEstimate: null,         // last POST /estimate response, or null
    queueEstimateLoading: false,
    queueEstimateError: null,
    queueBudgetInput: '',        // budget-cap text field
    queueOverwriteInput: false,  // overwrite checkbox
    queueSubmitting: false,      // POST create+start round-trip in flight
    queueSubmitError: null,

    // Live/terminal job state — the server snapshot IS the state; this
    // view never derives its own. null when no job is being watched.
    queueJob: null,               // last wire-shape job snapshot, or null
    queueStreamError: null,       // banner text on a stream failure
    queueCancelConfirmOpen: false,
    queueActionBusy: null,        // 'pause' | 'resume' | 'cancel' | null — THIS click's own round-trip only; the authoritative post-response state always comes from queueJob.pauseRequested/cancelRequested/status
    // The user dropped files while a batch panel was on screen — i.e. onto a
    // surface with no drop zone, so nothing was added. Set by the
    // document-level drop guard, cleared the moment the advice it carries
    // stops applying (the panel is dismissed, or a new selection begins).
    // It exists because the alternative is SILENCE after a deliberate user
    // action, which is the exact complaint this release started from.
    queueDropIgnored: false,

    // ── The Add tab (2026-12-02, B-9) ────────────────────────────────
    stageRefused: [],            // names refused at staging (not a PDF / Markdown / text file)
    stagedPrev: null,            // {key, est}: the last estimate, kept while a new one is worked out
    queueEstimateFor: null,      // the addEstimateKey() the current estimate was asked for
    recent: null,                // GET /api/ingest/recent rows, or null before the first answer
    recentError: null,
    addOptionsOpen: false,       // the batch Options fold, kept across a repaint
    writingLeft: null,           // the summary whose pages not written are being written now
    writeLeftFailed: false,      // the error on screen is that run's
  };
}

let state = freshState();

// Same capture-before-first-await discipline as every other view with real
// async work (see app.js's isCurrentMount doc comment, and sync.js's
// file-header comment for the concrete failure this avoids).
let myMountToken = 0;
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener(PUT_AWAY, () => { if (myMountToken && isCurrentMount(myMountToken)) render(myMountToken); });

// Delay-gated loading indicator for this view's entry load. Built in
// onEnter, cancelled in the teardown. See shared/loading-gate.js.
let loadGate = null;

// Re-entrancy guard for refreshDomainStats. Module-scoped rather than on
// `state`, which onEnter replaces wholesale per mount: an in-flight refresh
// outlives that replacement, and a flag on the dead object would leave the new
// mount thinking nothing is running while a fetch is still landing. Cleared in
// a `finally`, so a thrown parse cannot wedge it true for the process lifetime.
let refreshingDomainStats = false;

// Closure state for the currently-running ingest's elapsed-time clock
// (v3.0.17 in the shipping app — ticks every second, resets only on a
// genuine new progress step, NOT on a `wait` sub-event, so a stalled phase
// visibly keeps counting instead of looking frozen). Scoped at module level
// because the ticking interval must keep running (and get cleaned up)
// regardless of which mount is currently active — see runIngest's own
// comment on why teardown does not abort the underlying fetch.
let elapsedTimerId = null;
let phaseStartedAt = null;

// Unsubscribe function for the write-gate subscription this mount installed
// (see onWriteGateChange in app.js) — released in teardown.
let unsubscribeWriteGate = null;

// ── Server-backed activity: polling + the reattached elapsed clock ───────
//
// Cadence is two-speed and the endpoint is why: GET /api/ingest/activity
// reads an in-memory Map and touches no filesystem and no network, unlike
// views/memory.js's index route (which stats every (scope, machine) pair
// across up to 200 domains and therefore had to derive its interval from
// measured cost). Measured here at well under a millisecond server-side, so
// a fixed pair of constants is honest rather than under-thought:
//   ACTIVE — a run is in flight and the phase label/ring must track it. The
//     elapsed clock ticks LOCALLY every second in between, so this only has
//     to be fast enough that the PHASE looks current, not the seconds.
//   IDLE — nothing is running for this domain. Still polled, because an
//     ingest can be started from another tab, and that tab is exactly the
//     case this whole feature exists for.
const ACTIVITY_POLL_ACTIVE_MS = 2000;
const ACTIVITY_POLL_IDLE_MS = 15000;

let activityPollTimer = null;
let activityWakeHandler = null;
let activityInFlight = false;
// The document-level drag guards' remover (see installDocumentDragGuards).
// Held at module scope for the same reason activityWakeHandler is: they are
// installed ONCE per mount in onEnter — never in wireListeners, which runs on
// every render and would stack a new set of listeners each time — and the
// teardown is the only thing that can take them off again.
let removeDocumentDragGuards = null;
// Separate from `elapsedTimerId`, which belongs to runIngest and is cleared
// in its `finally`. Merging the two would mean one teardown path deciding the
// lifetime of two clocks with different owners.
let remoteElapsedTimerId = null;
// What render() last painted for the activity panes. A poll that finds nothing
// new must not re-render — views/memory.js's screenSignature, same reason: a
// rebuild would disturb an open fold and the scroll position for no change.
let renderedActivitySignature = null;
// Ids of activity records last seen `running` (v3.72.1, truth audit F5). A
// record that was running on one poll and is settled on the next is a write
// this view learned about by polling — another tab, or a run this mount only
// watched — so the destination rows' page count and "x ago" are re-fetched.
// Reset per mount: the mount itself loads fresh stats.
let activityRunningIds = new Set();

// ── Batch queue module-level tracking (Phase 2) ───────────────────────────
// Deliberately module-level, NOT `state` fields — they track a live network
// resource (the SSE connection) and a busy-gate handle that must be torn
// down/reattached in lockstep with mount lifecycle itself (onExit/onEnter),
// not with any one mount's own render cycle. Mirrors src/public/app.js's
// own module-level queueJobId/queueStreamAbort/_queueLastStatus/
// _queueBusyDomain — same shape, adapted for this shell's release-handle
// gate (see applyQueueBusyForStatus below for the adaptation).
let queueJobId = null;          // the job this mount is currently watching, or null
let queueStreamAbort = null;    // AbortController for the live SSE fetch, or null
let _queueLastStatus = null;    // last status queueBusyTransition was told about
// The release handle from THIS specific beginDomainWrite() call — never a
// domain string to re-derive later. Same H2-proofing shape as the
// single-file path's `release` local in runIngest, just held across a
// longer lifetime (survives many snapshot updates within one job's run).
let _queueBusyRelease = null;

// ── THE HOST SEAM (v3.64.0) ══════════════════════════════════════════════
//
// ONE panel, TWO hosts. This view is still `registerView('ingest', …)` — the
// full-page host, reachable by navigate() and by a stored last view — and it
// is ALSO a SECTION of the domain page (ADD SOURCES), mounted by
// views/domains.js through the three exports at the bottom of this file.
//
// THE SEAM IS ADDITIVE, AND THAT IS A RULE RATHER THAN A STYLE. Six offline
// suites cut named functions out of THIS FILE by brace-matching its own
// source text (test-next-ingest-view.js, test-next-ingest-dropzone.js,
// test-next-cost-honesty.js, test-next-memory-ingest-text.js,
// test-next-sharedbrain-ui-parity.js, test-ingest-prompt-slimming.js). A
// refactor that relocates or renames one of them does not fail softly —
// extractFunction throws, or worse, a suite that was measuring the right
// thing starts measuring a stub. So NOTHING here moved file and NOTHING was
// renamed; two helpers were factored IN PLACE out of onEnter's own body
// (startIngest/stopIngest), and everything else is new.
//
// `hostCtx` is the ONE thing that tells the two modes apart:
//   null      — VIEW mode. setMain/setSidebar go to the shell, exactly as
//               they did before this seam existed. Byte-identical behaviour.
//   an object — SECTION mode: {el, domain, token, onBusyChange, lastBusy}.
//               The panel paints into `el` and renders NO SIDEBAR AT ALL,
//               because the domain page owns the sidebar.
//
// It is module-level, not on `state`: startIngest replaces `state` wholesale
// per mount, and "which host am I painting into" is a fact about the MOUNT,
// not about the state object it produced — the same reason
// removeDocumentDragGuards and activityWakeHandler live out here.
let hostCtx = null;

/**
 * setMain, routed through the host.
 *
 * In VIEW mode this is app.js's setMain, unchanged — including its stale-mount
 * guard. In SECTION mode it writes the host element's innerHTML instead, and
 * the staleness check is made HERE with the same isCurrentMount(token) test
 * setMain makes internally, so a paint from an abandoned mount cannot land in
 * a live domain page. Never `setMain` in section mode: that replaces
 * #view-root's innerHTML, i.e. the WHOLE domain page, of which this panel is
 * one section.
 */
function hostSetMain(html, token) {
  if (!hostCtx) { setMain(html, token); return; }
  if (!isCurrentMount(token)) return;
  const el = hostCtx.el;
  if (!el) return;
  el.innerHTML = '<div class="ing-section-inner">' + html + '</div>';
}

/**
 * Is anything in this panel in a state where the HOST re-rendering underneath
 * it would break something the user is doing?
 *
 * THIS PREDICATE IS THE WHOLE SAFETY ARGUMENT FOR HOSTING THE DROP ZONE
 * INSIDE A PAGE THAT RE-RENDERS ITSELF. v3.46.0's defect was that `dragover`
 * fired continuously, the first one re-rendered, setMain replaced
 * #view-root's innerHTML, and the drop target was destroyed mid-drag — so
 * drag-and-drop simply did not work in the Mac app. The rule that fixed it
 * lives inside this file ("while a drag is in progress this view MUTATES, it
 * never re-renders" — see wireListeners' drag block). views/domains.js has
 * three independent stale-while-revalidate layers ABOVE this panel, i.e. a
 * second, unrelated re-render source above that rule, so the rule has to
 * become something the host can ASK rather than a comment in a file the host
 * does not read.
 *
 * Four true things, and each one is a real case:
 *   dragActive          — a drag is over the zone RIGHT NOW. The v3.46.0 case.
 *   submitting          — a single-file ingest this mount started is in flight.
 *   a live batch        — a queue job exists and has not reached a terminal
 *                         status. A repaint would throw away the panel the
 *                         user is watching.
 *   an attached stream  — the SSE fetch is open. Held separately from the job
 *                         because the stream can be live in the window before
 *                         the first snapshot lands (checkActiveQueueJob →
 *                         attachQueueStream) and after a terminal snapshot but
 *                         before the reader closes.
 *
 * FALSE WHENEVER THE SECTION IS NOT MOUNTED, and that is load-bearing rather
 * than tidy: `state` is module-level and survives a teardown, so a drag that
 * was in progress when the panel came down would otherwise keep the host
 * quiesced for the life of the page.
 */
function ingestSectionBusyNow() {
  if (!hostCtx) return false;
  if (state.dragActive) return true;
  if (state.submitting) return true;
  if (queueStreamAbort) return true;
  if (state.queueJob && !isQueueTerminal(state.queueJob.status)) return true;
  return false;
}

/**
 * Tell the host when the answer to ingestSectionBusy() CHANGES.
 *
 * Optional — views/domains.js consults the predicate itself before it
 * re-renders, and that is the authoritative reading. This callback exists so a
 * host can drop a quiesced repaint the moment the panel goes idle rather than
 * waiting for its next revalidation, and it is edge-triggered (lastBusy) so a
 * host cannot be woken dozens of times a second by `dragover`.
 */
function notifyHostBusy() {
  if (!hostCtx || typeof hostCtx.onBusyChange !== 'function') return;
  const busy = ingestSectionBusyNow();
  if (busy === hostCtx.lastBusy) return;
  hostCtx.lastBusy = busy;
  try { hostCtx.onBusyChange(busy); } catch { /* a host's callback must never break this panel */ }
}

/** Did this event land inside the element the host handed us? Used ONLY in
 *  section mode — see installDocumentDragGuards for why the two halves of the
 *  document-level guard are scoped differently. */
function dropLandedInHost(target) {
  if (!hostCtx || !hostCtx.el || !target) return false;
  if (typeof hostCtx.el.contains !== 'function') return false;
  return hostCtx.el.contains(target);
}

registerView('ingest', {
  onEnter(mountToken) {
    startIngest(mountToken, null);
    return () => { stopIngest(); };
  },
});

/**
 * Everything the mount does, for BOTH hosts.
 *
 * Factored in place out of registerView('ingest')'s own onEnter body — not
 * moved, not renamed, not split by behaviour. `ctx` is null for the full-page
 * host and the section descriptor for the domain page; nothing else differs.
 */
function startIngest(mountToken, ctx) {
  // A MOUNT THAT FINDS A SECTION STILL STANDING TEARS IT DOWN FIRST. The
  // shell guarantees one view at a time and always runs a teardown before the
  // next onEnter, so the full-page host has never needed this; a SECTION does,
  // because its host re-renders on its own schedule and hands over a new
  // element each time. Without it a remount stacks a second set of
  // document-level drag guards (every drop handled twice), a second activity
  // poll and a second write-gate subscription — the exact accumulation
  // removeDocumentDragGuards' own comment says must not happen. It lives HERE
  // rather than in mountIngestSection so there is one place that decides it,
  // and so a host that forgets to unmount cannot leak a poll into the next
  // view either.
  if (hostCtx) stopIngest();
  hostCtx = ctx || null;
  state = freshState();
  activityRunningIds = new Set();
  myMountToken = mountToken;
  loadGate = createLoadingGate({
    onChange: () => { if (isCurrentMount(mountToken)) render(mountToken); },
  });
  loadGate.begin();
  render(mountToken);
  loadDomains(mountToken)
    .then(() => {
      // See the chaining note below: the activity record is keyed by domain,
      // so this must run AFTER a destination exists.
      if (isCurrentMount(mountToken)) refreshActivity(mountToken).catch(() => {});
      if (isCurrentMount(mountToken)) refreshTypicalEstimate(mountToken).catch(() => {});
      if (isCurrentMount(mountToken)) refreshRecent(mountToken).catch(() => {});
    })
    .catch((err) => reportAsyncMountFailure(mountToken, err));

  // Re-render whenever ANY domain's write-gate state changes — e.g.
  // another mount's abandoned ingest on the currently-selected domain
  // finishes, or a Sync/Shared-Brain write starts/ends on it. This view
  // only READS the gate to decide its own button/notice state; it never
  // begins a write on another view's behalf.
  unsubscribeWriteGate = onWriteGateChange(() => {
    if (isCurrentMount(mountToken)) render(mountToken);
  });

  // Batch resume-on-return (Phase 2): unlike single-file, the backend
  // genuinely supports reattachment (GET /active + /:jobId/stream), so
  // every mount checks for a live batch and reattaches to it — ported
  // from src/public/app.js's checkActiveQueueJob(), called the same way
  // (on every Ingest-view entry).
  checkActiveQueueJob(mountToken).catch((err) => reportAsyncMountFailure(mountToken, err));

  // SINGLE-FILE resume-on-return (v3.24.0). The comment at the top of this
  // file used to say there was "no server-side 'get status' endpoint" for
  // the single-file path and therefore "nothing to reattach to". There is
  // now: GET /api/ingest/activity. So this mount asks what the server knows
  // the moment it opens, exactly as checkActiveQueueJob does for a batch.
  //
  // Errors are swallowed rather than routed through reportAsyncMountFailure:
  // refreshActivity already treats a failure as "keep what is on screen and
  // try again next tick", and a view whose whole job is telling you what
  // happened must not itself fail to open because one poll did.
  // CHAINED ONTO loadDomains, NOT fired beside it. `state.domain` is null
  // until loadDomains resolves and picks a destination, and the record is
  // looked up BY DOMAIN — so an immediate call finds nothing and the view
  // then shows an empty form over a live ingest until the next IDLE poll,
  // up to 15 s later. Measured in a real browser: the server reported
  // `running, pct 12, "Phase 1: planning wiki structure…"` while the view
  // rendered a plain drop zone. Chaining costs nothing (loadDomains is
  // already awaited by the mount) and removes the window entirely.
  renderedActivitySignature = activitySignature();

  // REVALIDATE ON WAKE, for the reason views/memory.js gives for its own:
  // `focus` covers alt-tabbing back, `visibilitychange` covers a background
  // tab being brought forward (which fires no focus event). Both are free
  // while the user is elsewhere — which is exactly when an ingest they
  // started is still running.
  //
  // The mount token is CAPTURED rather than read from `myMountToken`: a
  // later mount overwrites that module-level variable, and a listener that
  // outlived its teardown would then hand isCurrentMount the wrong view's
  // token and be waved through.
  activityWakeHandler = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!isCurrentMount(mountToken)) return;
    refreshActivity(mountToken).catch(() => {});
  };
  if (typeof window !== 'undefined') window.addEventListener('focus', activityWakeHandler);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', activityWakeHandler);
  scheduleActivityPoll(mountToken);

  // Drop anywhere in the view, and refuse the browser's navigate-to-the-file
  // default everywhere else. Installed HERE and not in wireListeners for the
  // reason the variable's own comment gives: wireListeners runs on every
  // render, and document listeners added there would accumulate.
  if (removeDocumentDragGuards) { removeDocumentDragGuards(); removeDocumentDragGuards = null; }
  removeDocumentDragGuards = installDocumentDragGuards(mountToken);
  // The Add tab's controls: ONE delegated listener set on the host element,
  // installed once per mount (the panel's own nodes are repainted).
  if (hostCtx && hostCtx.domain) installAddTabListeners(hostCtx.el);
}

/**
 * Everything the teardown does, for BOTH hosts — in the same order, with the
 * same handles. Factored in place out of registerView('ingest')'s own
 * teardown closure; nothing here is new except the last line.
 *
 * The full-page host reaches this through navigate()'s teardown call; the
 * domain page reaches it through unmountIngestSection(). An armed poll timer,
 * a live SSE fetch, a document-level drag guard or a write-gate subscription
 * left behind by EITHER host would keep working — fetching, swallowing drops,
 * answering isCurrentMount with a dead token — for the life of the page.
 */
function stopIngest() {
  // Deliberately does NOT abort an in-flight SINGLE-FILE fetch. A
  // single-file ingest has no cancel semantics anywhere in this app
  // (that is a batch-queue-only feature — v3.4.0 in the shipping app,
  // and even there it only cancels BETWEEN LLM calls, never mid-call)
  // — the server has already started (or will finish) writing pages
  // regardless of whether this tab is still watching. Aborting our own
  // client-side fetch() would just make the write gate lie (report
  // "not busy" while the server is still writing), which is worse than
  // leaving it running: isDomainWriteBusy() stays accurate for every
  // OTHER view exactly because runIngest's own finally block — not
  // this teardown — is what releases the write handle, once the
  // request genuinely completes. See runIngest for that release.
  //
  // The BATCH queue is the opposite, on purpose (see this file's
  // header comment): detach the live SSE stream on the way out. Its
  // own `finally` (in attachQueueStream) releases the write-gate
  // handle exactly once, mirroring the shipping app's
  // "disconnect the live SSE stream when leaving the Ingest tab (this
  // also releases the busy gate)" comment. checkActiveQueueJob() above
  // is what resurrects a REAL (not fake) progress view on return,
  // because — unlike single-file — the backend can actually hand one
  // back.
  detachQueueStream();

  // Timer hygiene (load-bearing): an armed delay timer that survives
  // this teardown would paint a loader into whatever view comes next.
  if (loadGate) { loadGate.cancel(); loadGate = null; }

  // Activity poll + clock hygiene. An armed poll timer surviving this
  // teardown is worse than a stray delay timer: it would keep FETCHING for
  // a view nobody is looking at, for the life of the page. Verified at 0
  // requests after leaving the view.
  stopActivityPoll();
  stopRemoteElapsedTimer();
  if (activityWakeHandler) {
    if (typeof window !== 'undefined') window.removeEventListener('focus', activityWakeHandler);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', activityWakeHandler);
    activityWakeHandler = null;
  }
  // Document-level drag guards go with the view. Left behind, they would
  // keep swallowing file drops — and keep answering isCurrentMount with a
  // dead token — for the life of the page.
  if (removeDocumentDragGuards) { removeDocumentDragGuards(); removeDocumentDragGuards = null; }
  if (removeAddTabListeners) { removeAddTabListeners(); removeAddTabListeners = null; }
  renderedActivitySignature = null;
  activityRunningIds = new Set();

  // Write-gate subscription cleanup — a torn-down mount must stop
  // reacting to gate changes.
  if (unsubscribeWriteGate) { unsubscribeWriteGate(); unsubscribeWriteGate = null; }

  // The domain picker's menu is a <body> child, so a rail navigation
  // does not remove it with the view. navigate() closes the reader but
  // explicitly does NOT reach into view-owned popovers (see its
  // comment), so closing it is this view's job. The component also
  // self-closes when its trigger leaves the document; this is the
  // deliberate second layer.
  closeAllListboxes();

  // Back to VIEW mode. Last, deliberately: every line above is allowed to ask
  // which host it is tearing down from, and ingestSectionBusy() must answer
  // false from the instant this returns.
  hostCtx = null;
}

// ── Server-backed activity ═══════════════════════════════════════════════
//
// THE DEFECT, and why the fix is server-side. Reported from real use: start a
// single-file ingest, navigate away, come back, and the view shows only the
// generic "Waiting on another write in this domain" note — no file, no phase,
// no progress — and when the ingest finishes, nothing at all.
//
// MEASURED: the events were never lost. This view deliberately does NOT abort
// its SSE fetch on navigate-away (see the teardown's comment, and runIngest's),
// so every `progress` event AND the `done` event still arrive — and are then
// DROPPED, because setProgress and the done handler are gated on
// isCurrentMount(token) and a returning mount has a brand-new `state`. Data
// received, no consumer reads it: this repo's dead-data shape.
//
// Keeping the fetch alive across mounts would not fix it either — a reload or
// a second tab has no fetch to keep. The only thing that survives all three is
// the SERVER remembering, which is what src/brain/ingest-activity.js does and
// what GET /api/ingest/activity hands back.

// Acknowledgement is PER VIEWER and lives in localStorage, deliberately.
//
// "I have seen this result" is a fact about one person looking at one browser,
// not about the ingest — a DIFFERENT browser, machine or profile has not seen
// it and should still be told. (Precisely: localStorage is per ORIGIN and per
// profile, so a second TAB in the same browser shares the dismissal. An
// earlier draft of this comment claimed a second tab would still be told,
// which is false, and was corrected after checking rather than left standing.)
// Making it server state would also
// mean a MUTATING endpoint, and a route that writes needs registerWrite, a
// file lock and a place in the write-guard class invariants; that is a real
// cost to buy a dismissed-ness flag.
//
// Every read AND write is wrapped: storage throws outright in some private
// modes, and the view must render correctly with no stored value. Failing to
// read means the result is shown again — the SAFE direction, matching the rule
// v3.8.0 set for its own dismissal (guidance reappearing is harmless; silently
// hiding an outcome has no visible symptom).
const ACTIVITY_ACK_KEY = 'curator-ingest-activity-ack-v1';
// Ids are UUIDs and only the most recent handful can ever still be live, so
// the list is trimmed rather than grown forever in a store with a size cap.
const ACTIVITY_ACK_MAX = 20;

function loadAckedActivityIds() {
  try {
    const raw = window.localStorage.getItem(ACTIVITY_ACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function isActivityAcked(id) {
  if (!id) return false;
  return loadAckedActivityIds().includes(id);
}

function ackActivityId(id) {
  if (!id) return;
  try {
    const next = [id, ...loadAckedActivityIds().filter((v) => v !== id)].slice(0, ACTIVITY_ACK_MAX);
    window.localStorage.setItem(ACTIVITY_ACK_KEY, JSON.stringify(next));
  } catch {
    /* private mode / storage disabled — the result simply shows again */
  }
}

/**
 * The activity request, and NOTHING else.
 *
 * Split out for the reason views/memory.js records for its own `fetchIndex`:
 * a revalidation that builds its own request is a second copy of the parse,
 * and two copies of a parse drift about what an error means. Returns a plain
 * result and writes NOTHING to `state`.
 */
async function fetchActivity() {
  try {
    const res = await fetch('/api/ingest/activity');
    if (!res.ok) return { error: 'Could not read what was added (' + res.status + ')' };
    const data = await res.json();
    if (!data || !Array.isArray(data.activity)) return { error: 'The reply about what was added was malformed' };
    return { activity: data.activity, serverNow: Number(data.serverNow) };
  } catch (err) {
    return { error: err && err.message ? err.message : 'Could not read what was added' };
  }
}

/**
 * What the activity panes currently show, as a comparable string.
 *
 * Built from the values that are actually PAINTED, so a poll that changed
 * nothing visible costs no render. `phaseStartedAt` is included because the
 * clock resetting IS a visible change; the ticking seconds are not, because
 * they are patched into #ing-remote-elapsed by textContent rather than by a
 * re-render (same split the live path already uses for #ing-elapsed).
 */
function activitySignature() {
  const r = state.remote;
  // The running set is folded in BEFORE the no-record fast path, and that
  // ordering was a real bug caught by its own assertion rather than by review.
  // `if (!r) return 'none'` is precisely the branch taken in the reported
  // scenario — selected domain `articles`, ingest running on `posts` — so a
  // set appended only to the array below would have been computed on every
  // poll and never painted. That is the dead-data shape this whole feature
  // exists to remove, reintroduced one level up inside its own fix.
  const running = (state.runningDomains || []).join(',');
  // THE SETTLED SET IS FOLDED IN THE SAME WAY, AND FOR THE SAME REASON.
  // It is the exact trap above, one release later: the FINISHED case the
  // maintainer reported — selected `articles`, a settled record on `posts` —
  // also takes the `!r` fast path, so a settled set appended only to the array
  // below would be recomputed on every poll and never painted. Both new
  // surfaces would silently never appear, which is the defect they exist to
  // remove. Computed here rather than inside the branch so both arms provably
  // read the SAME value.
  //
  // The ACK-FILTERED set is what goes in, because acknowledgement is what the
  // surfaces are gated on: dismissing a record must repaint. Status rides
  // along because it picks the WORD on the row (Ingested vs Failed), and the
  // id because it is what changes when one record replaces another.
  //
  // Deliberately NOT filtered to "elsewhere": that subset depends on
  // `state.domain`, and a selection change already repaints directly through
  // `selectDomain`. Keeping this selection-INDEPENDENT means the stored
  // signature cannot go stale the moment the destination moves.
  const settled = unackedSettledRecords()
    .map((s) => s.domain + ':' + s.status + ':' + s.id)
    .join(',');
  if (!r) return 'none|' + running + '|' + settled;
  return JSON.stringify([
    r.id, r.status, r.pct, r.message, r.waiting, r.phaseStartedAt,
    r.filename, r.error,
    r.result ? [r.result.title, r.result.changesTotal, r.result.warningsTotal] : null,
    isActivityAcked(r.id),
    state.remoteResultExpanded,
    // THE SIDEBAR MARKERS ARE A PANE THIS GUARD MUST BE ABLE TO SEE.
    // `state.remote` covers only the selected domain, so without this line a
    // poll that discovered an ingest running on a DIFFERENT domain would
    // change `state.runningDomains`, compare equal here, and never repaint —
    // leaving the marker off the row it exists for. That is memory.js's own
    // recorded failure verbatim: "a no-op guard that cannot see a pane is not
    // a guard for that pane."
    running,
    // Same argument, for the settled surfaces. Without this a poll that
    // discovered a run had FINISHED on another domain would leave the sidebar
    // unmarked and the main-pane line unpainted.
    settled,
  ]);
}

/**
 * Every SETTLED record the server still remembers, newest-FINISHED first.
 *
 * ── THE HALF OF THE REPORT THE RUNNING FIX DID NOT COVER ────────────────
 * The maintainer opened with "the process ended, but there's basically no way
 * I can know if this article was ingested or not." v3.24.1's `adoptDestination`
 * answers the RUNNING case — come back mid-ingest and the view adopts that
 * domain — and its own commit message records the rest as unfixed: a run that
 * FINISHES while you are elsewhere still surfaces nothing, because
 * `pendingRemoteOutcome` is keyed on `state.remote`, which holds the SELECTED
 * domain's record only. Ingest into `posts`, walk away, come back on
 * `articles`: nothing is running so no marker, and no outcome panel. On Flash
 * Lite an ingest can finish in ~9 s, so this is the COMMON path.
 *
 * ── WHY `finishedAt`, NOT `startedAt` ───────────────────────────────────
 * `src/brain/ingest-activity.js` stamps `finishedAt` when a record settles and
 * puts it on the wire through `wireNum` (so it is a finite number or null,
 * exactly like `startedAt`). It is the honest key for this question: the user
 * is asking WHICH ONE FINISHED, and a long run started first can finish last.
 * It is also fixed for the life of the record, so re-evaluating on every poll
 * cannot make the ordering ping-pong — the same stability argument
 * `pickAdoptableDestination` makes for `startedAt`.
 *
 * Ties break on domain ASCENDING so the order is TOTAL and the answer is
 * deterministic rather than dependent on the server's Map iteration order. A
 * record with no `finishedAt` sorts LAST rather than poisoning the comparator
 * with NaN — a record we cannot date must not outrank one we can. Both rules
 * are lifted verbatim from `pickAdoptableDestination`, deliberately: two
 * orderings over the same activity list that disagree would be a bug waiting
 * to be discovered by a user rather than by a test.
 *
 * `id` is carried because it is what the acknowledgement store is keyed on —
 * without it neither surface could be dismissed, and the ack is the ONLY thing
 * that clears them.
 */
function settledActivityRecords(activity) {
  const at = (r) => (Number.isFinite(r.finishedAt) ? r.finishedAt : -Infinity);
  return (activity || [])
    .filter((a) => a && (a.status === 'done' || a.status === 'error')
      && typeof a.domain === 'string' && a.domain
      && typeof a.id === 'string' && a.id)
    .map((a) => ({
      id: a.id,
      domain: a.domain,
      status: a.status,
      finishedAt: Number.isFinite(a.finishedAt) ? a.finishedAt : null,
      filename: typeof a.filename === 'string' ? a.filename : null,
    }))
    .sort((a, b) => {
      if (at(b) !== at(a)) return at(b) - at(a);                       // newest finished first
      return a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0;   // total order
    });
}

/**
 * The settled records THIS VIEWER has not dismissed.
 *
 * Reads `isActivityAcked` at CALL time, so a dismissal takes effect on the very
 * next render rather than on the next poll. Both new surfaces derive from this
 * one function, which is what makes the single existing acknowledgement clear
 * BOTH of them — there is deliberately no second dismissal store.
 */
function unackedSettledRecords() {
  return (state.settledActivity || []).filter((r) => !isActivityAcked(r.id));
}

/**
 * The unacknowledged settled records for domains that are NOT the selected one.
 *
 * Two filters, each load-bearing for a different reason.
 *
 * NOT THE SELECTED DOMAIN — because that case is already served, completely and
 * better, by `renderRemoteOutcome`: select the domain and the full panel appears
 * with the page list, the warnings and the token usage. A line saying "an ingest
 * finished here" directly above that panel would be the same instrument twice,
 * which is the shape v3.20.0 records deleting from Domains.
 *
 * IN `state.domains` — because the ONLY action this line offers is "select that
 * domain", and `selectDomain` on a slug the sidebar cannot draw would move the
 * form to a destination with no row and no stats. The running marker gets this
 * intersection for free at render time (a `Set.has` per row); the line has to
 * ask for it explicitly, so it does.
 */
function settledElsewhere() {
  const listed = new Set((state.domains || []).map((d) => d && d.slug));
  return unackedSettledRecords().filter(
    (r) => listed.has(r.domain) && r.domain !== state.domain
  );
}

/**
 * Which domains the server says are mid-ingest, sorted so the string built
 * from this in activitySignature() is stable under Map iteration order.
 *
 * Not intersected with `state.domains` here: the sidebar can only draw rows
 * for domains it lists, so the intersection happens for free at render time,
 * and keeping the raw set means this function answers exactly one question.
 */
/**
 * Pure: which records settled since the last poll. Returns `{ settled, running }`
 * — `settled` true when any id in `prevRunning` is now done/error (or gone from
 * the server's list: a record that settled and aged out between two polls also
 * moved the wiki), `running` the ids to remember for the next poll.
 */
function settledSinceLastPoll(prevRunning, activity) {
  const list = Array.isArray(activity) ? activity : [];
  const running = new Set();
  const byId = new Map();
  for (const a of list) {
    if (!a || typeof a.id !== 'string') continue;
    byId.set(a.id, a);
    if (a.status === 'running') running.add(a.id);
  }
  let settled = false;
  for (const id of (prevRunning || [])) {
    const now = byId.get(id);
    if (!now || now.status !== 'running') { settled = true; break; }
  }
  return { settled, running };
}

function runningActivityDomains(activity) {
  return (activity || [])
    .filter((a) => a && a.status === 'running' && typeof a.domain === 'string' && a.domain)
    .map((a) => a.domain)
    .sort();
}

/**
 * The destination a FRESH mount should adopt, or null to leave the selection
 * alone. Pure: takes the server's list, this mount's own domain list and the
 * current selection, and returns a slug.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 * Reported from real use: "I uploaded a document, ingested it, then switched
 * to the memory layer and returned, and everything was gone. No message, no
 * nothing." Then, minutes later, "now it works, I don't know why."
 *
 * MEASURED on the live server, and it is not intermittent. GET
 * /api/ingest/activity held TWO records — `posts`, started 94 s earlier, and
 * `articles`, started 27 s later with the SAME filename. That pair is the
 * signature of the whole sequence: ingest into `posts` -> return -> see
 * nothing -> re-ingest, which the second time lands on the default domain and
 * therefore shows. The feature worked; it was unreachable.
 *
 * The cause is two lines that were each correct alone. `loadDomains` does
 * `state.domain = list[0].slug` unconditionally, and `refreshActivity` looks
 * the record up with `find((a) => a.domain === state.domain)`. So a returning
 * mount can only ever find a record for the FIRST domain, and an ingest
 * running anywhere else is invisible however complete the server's memory is.
 *
 * ── THIS IS BATCH-PATH PARITY, NOT A NEW IDEA ───────────────────────────
 * `applyQueueJobSnapshot` and `checkActiveQueueJob` have always done
 * `if (job.domain && state.domains.some(d => d.slug === job.domain))
 *  state.domain = job.domain;` — adopt a live job's domain, guarded on it
 * being in this mount's own list. The single-file path simply never inherited
 * it. The `state.domains` guard is kept verbatim rather than reinvented.
 *
 * ── WHY THIS RUNS ONCE, AT MOUNT, AND NEVER AGAIN ───────────────────────
 * v3.23.1's rule, which this must not relax: a poll never swaps the document
 * under a reader, and a choice the user actually made is never taken away.
 * A fresh mount has made no choice yet — `list[0]` is the store's own default,
 * not an intention — so resolving it to the live run is right there and only
 * there. Fifteen seconds later the user IS reading a screen, and moving their
 * destination out from under them because a second tab started an ingest would
 * be the worse bug: the sidebar markers (part two of this fix) tell them
 * without touching what they selected.
 *
 * v3.23.1's own bug was reading the store's auto-resolution back as if it were
 * the user's choice, which pinned a control to a stale value forever. The
 * mirror-image mistake here would be treating `list[0]` as a choice and never
 * adopting at all — which is exactly the shipped defect. The distinction is
 * carried by `state.destinationAdoptionPending`, which only a real
 * `selectDomain` click or the one adoption attempt can clear.
 *
 * ── CHOOSING AMONG SEVERAL RUNNING RECORDS ──────────────────────────────
 * The maintainer genuinely had two, so "adopt the running one" is
 * under-specified and the rule has to be written down.
 *
 *  1. If the CURRENT selection already has a running record, return null.
 *     Nothing is hidden, so there is nothing to fix, and moving would be pure
 *     harm. This short-circuit means an adoption only ever fires when the
 *     screen would otherwise show nothing.
 *  2. Otherwise take the running record with the LATEST `startedAt`. It is the
 *     run the user most recently caused, which is the best available proxy for
 *     which one they came back to look at; it is stable, because `startedAt`
 *     is fixed for the life of a record, so re-evaluating cannot ping-pong;
 *     and where there is exactly one running record — the common case, and the
 *     only case in the report above — "latest" and "the one" coincide, so the
 *     rule adds no behaviour in the case that matters most.
 *  3. Ties break on slug, ascending, so the order is TOTAL and the answer is
 *     deterministic rather than dependent on Map insertion order. `startedAt`
 *     arrives through `wireNum`, which yields null for anything non-finite, so
 *     a missing stamp sorts LAST rather than poisoning the comparator with
 *     NaN — a record we cannot date must not outrank one we can.
 *
 * Refusing to adopt when ambiguous was considered and rejected: it reinstates
 * the blank screen in precisely the case the user is most confused by.
 */
function pickAdoptableDestination(activity, domains, currentDomain) {
  const listed = new Set((domains || []).map((d) => d && d.slug));
  const running = (activity || []).filter(
    (a) => a && a.status === 'running' && a.domain && listed.has(a.domain)
  );
  if (!running.length) return null;
  // Rule 1 — the selected domain is already showing its own run.
  if (currentDomain && running.some((a) => a.domain === currentDomain)) return null;
  const at = (a) => (Number.isFinite(a.startedAt) ? a.startedAt : -Infinity);
  const best = running.slice().sort((a, b) => {
    if (at(b) !== at(a)) return at(b) - at(a);           // rule 2 — latest first
    return a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0;  // rule 3 — total order
  })[0];
  return best.domain === currentDomain ? null : best.domain;
}

/**
 * Spend this mount's ONE destination adoption, if it is still owed.
 *
 * A named writer of `state.domain`, deliberately, rather than four lines
 * inline in refreshActivity: scripts/test-next-ingest-view.js §2 attributes
 * every `state.domain =` to its enclosing function and fails on anything not
 * allow-listed. Inline, the allow-list entry would have to be `refreshActivity`
 * — which would then wave through ANY future write anywhere in that function,
 * including a rogue one. Naming the writer keeps the guard as narrow as the
 * behaviour.
 *
 * The pending flag is cleared whether or not anything was adopted. Adoption is
 * a mount-time RECONCILIATION, not an ongoing behaviour: leaving it armed
 * would let a poll fifteen seconds later yank the destination out from under a
 * user who is by then reading the screen, because a second tab started an
 * ingest. That is the v3.23.1 harm, and the sidebar's live markers are how
 * that case is served instead. Returns whether the selection moved.
 */
function adoptDestination(activity) {
  if (!state.destinationAdoptionPending) return false;
  state.destinationAdoptionPending = false;
  // SECTION MODE spends the adoption and adopts NOTHING. Adoption exists to
  // reconcile a mount that had no choice made for it; the domain page has
  // made one, by being the page it is. Moving the destination to whichever
  // domain a second tab happens to be ingesting into would be the v3.23.1
  // harm — a deliberate choice taken away — with the added confusion of the
  // panel then naming a domain the page around it is not about. The sidebar's
  // live markers are how that case is served, and the domain page has its own.
  if (hostCtx) return false;
  const adopt = pickAdoptableDestination(activity, state.domains, state.domain);
  if (!adopt) return false;
  state.domain = adopt;
  return true;
}

/**
 * Re-ask the server what it knows, and reconcile ONE thing: the record for the
 * currently-selected domain.
 *
 * Deliberately narrow. It touches neither the selected file, nor the domain,
 * nor this mount's own in-flight ingest — a revalidation that moved any of
 * those would be a worse bug than the staleness it fixes (views/memory.js's
 * v3.17.3 rule, applied to a screen with the same "something else is writing
 * while you watch" premise).
 */
async function refreshActivity(token) {
  if (activityInFlight) return;
  activityInFlight = true;
  try {
    const got = await fetchActivity();
    if (!isCurrentMount(token)) return;

    // A failed revalidation must NOT blank a record that is on screen and
    // still broadly true. Keep what we have and try again next tick — the
    // opposite of an initial load, where an error IS the answer.
    if (got.error) {
      state.remoteError = got.error;
      return;
    }
    state.remoteError = null;

    // Called BEFORE the record lookup below, which is keyed on `state.domain`
    // — that ordering is the point: adopting after it would leave this pass
    // showing the old domain's (absent) record for one more tick.
    const adopted = adoptDestination(got.activity);

    // Every running domain, not just the selected one — this is what the
    // sidebar rows are marked from. Recomputed on every fetch, so a run
    // finishing clears its marker on the next poll.
    state.runningDomains = runningActivityDomains(got.activity);

    // A run finished since the last poll: the wiki moved, so the destination
    // rows' figures are stale. UI refreshes after every mutation — including
    // the ones this view only hears about by polling. Not awaited;
    // refreshDomainStats re-checks the mount and repaints only on change.
    const transition = settledSinceLastPoll(activityRunningIds, got.activity);
    activityRunningIds = transition.running;
    if (transition.settled) refreshDomainStats(token).catch(() => {});
    // …and Added recently, which lists that run (the Add tab).
    if (transition.settled && typeof refreshRecent === 'function') refreshRecent(token).catch(() => {});

    // Every settled record, RAW — the acknowledgement filter is applied at read
    // time (see settledActivity in freshState) so a dismissal repaints at once
    // instead of waiting for the next poll. Recomputed on every fetch, so a
    // record ageing out of the server's 30-minute TTL clears both of its
    // surfaces without any client-side expiry logic.
    state.settledActivity = settledActivityRecords(got.activity);

    const rec = state.domain
      ? got.activity.find((a) => a && a.domain === state.domain) || null
      : null;

    const before = renderedActivitySignature;
    state.remote = rec;
    // Server clock -> this machine's clock, by subtraction only. Both figures
    // come from the same server reading, so skew cancels; see listActivity's
    // own comment for why that makes this safe where a bare timestamp is not.
    state.remotePhaseStartedAtLocal =
      rec && Number.isFinite(rec.phaseStartedAt) && Number.isFinite(got.serverNow)
        ? Date.now() - (got.serverNow - rec.phaseStartedAt)
        : null;

    const after = activitySignature();
    // An adoption repaints UNCONDITIONALLY. The signature describes the
    // activity panes, not the selection, so it is not the right instrument for
    // "the destination itself moved" — the sidebar's active row and the form's
    // picker both changed and neither is in it. Relying on the record content
    // happening to differ would be true today and silently wrong the day a
    // field leaves the signature.
    //
    // HONESTLY: this arm is DEFENCE IN DEPTH and is not independently
    // load-bearing on any path reachable today. An adoption implies a running
    // record, and record ids are UUIDs, so the signature always differs from
    // the mount's own 'none|…' and the second arm would repaint anyway. Only
    // the source guard in §14e catches its removal — recorded as such rather
    // than claimed as tested (the v3.15.1 rule for a guard whose mutation
    // stays green because a second layer is doing the work).
    if (adopted || after !== before) {
      renderedActivitySignature = after;
      render(token);
    }
    syncRemoteElapsedTimer(token);
  } finally {
    activityInFlight = false;
  }
}

/**
 * True when the SERVER says an ingest is running on the selected domain and
 * this mount is not the one running it.
 *
 * The two halves matter separately. `state.submitting` means this mount owns
 * the run and is already painting its own live progress from the SSE stream —
 * rendering the server's copy alongside it would put the same ingest on screen
 * twice, on two update cadences.
 */
function isRemoteIngestRunning() {
  return !!(state.remote && state.remote.status === 'running' && !state.submitting && !state.progress);
}

/** A settled record this viewer has not dismissed, and is not already seeing. */
function pendingRemoteOutcome() {
  const r = state.remote;
  if (!r || r.status === 'running') return null;
  // This mount is already showing its OWN outcome for the same ingest —
  // the server's copy is the same event, not a second one.
  if (state.result || state.errorMessage || state.progress || state.submitting) return null;
  if (isActivityAcked(r.id)) return null;
  return r;
}

/**
 * The reattached elapsed clock.
 *
 * Runs ONLY while a remote run is on screen, and patches #ing-remote-elapsed
 * by textContent rather than re-rendering — the same targeted-DOM-write
 * exception the live path already makes for #ing-elapsed, and for the same
 * reason: a full panel rebuild every second while nothing else changed.
 */
function syncRemoteElapsedTimer(token) {
  const wanted = isRemoteIngestRunning() && state.remotePhaseStartedAtLocal != null;
  if (!wanted) { stopRemoteElapsedTimer(); return; }
  if (remoteElapsedTimerId != null) return;
  remoteElapsedTimerId = setInterval(() => {
    if (!isCurrentMount(token) || state.remotePhaseStartedAtLocal == null) return;
    const el = document.getElementById('ing-remote-elapsed');
    if (el) el.textContent = formatElapsedMs(Date.now() - state.remotePhaseStartedAtLocal);
  }, 1000);
}

function stopRemoteElapsedTimer() {
  if (remoteElapsedTimerId != null) { clearInterval(remoteElapsedTimerId); remoteElapsedTimerId = null; }
}

function stopActivityPoll() {
  if (activityPollTimer !== null) { clearTimeout(activityPollTimer); activityPollTimer = null; }
}

/**
 * A setTimeout CHAIN, re-armed only after the previous refresh settles.
 * setInterval would queue a second fetch on top of a slow first one; this
 * structurally cannot. A hidden tab reschedules WITHOUT fetching — nobody is
 * looking, and the wake handler refreshes the moment they are.
 */
function scheduleActivityPoll(token) {
  stopActivityPoll();
  const delay = isRemoteIngestRunning() || state.submitting
    ? ACTIVITY_POLL_ACTIVE_MS
    : ACTIVITY_POLL_IDLE_MS;
  activityPollTimer = setTimeout(() => {
    activityPollTimer = null;
    if (!isCurrentMount(token)) return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (hidden) { scheduleActivityPoll(token); return; }
    refreshActivity(token)
      .catch(() => { /* a failed poll keeps what is on screen; see refreshActivity */ })
      .finally(() => { if (isCurrentMount(token)) scheduleActivityPoll(token); });
  }, delay);
}

/**
 * Dismiss a settled record, for this viewer only.
 *
 * UI-only: no server call, and the record itself is untouched, so a second tab
 * still sees its outcome. Mirrors v3.3.1's batch Dismiss, which is also
 * client-side for the same reason.
 */
function dismissRemoteOutcome(token) {
  if (state.remote) ackActivityId(state.remote.id);
  renderedActivitySignature = activitySignature();
  render(token);
}

/**
 * Dismiss ONE settled record named by the main-pane line.
 *
 * Writes the SAME per-viewer acknowledgement `dismissRemoteOutcome` writes, so
 * the sidebar marker for that domain clears in the same render — there is one
 * dismissal store, not two that could disagree.
 *
 * Dismisses only the record it names. Clearing every settled record at once
 * would silence outcomes the user was never actually shown — the line names
 * one, so it may only speak for one. Where more remain, the count in the line
 * has already said so and the next takes its place on this very re-render.
 *
 * `renderedActivitySignature` is refreshed BEFORE `render` for the reason
 * `dismissRemoteOutcome` does the same: the signature is what the next poll
 * compares against, and leaving it stale would make that poll believe the
 * screen still needs the repaint it just did.
 */
function dismissSettledElsewhere(id, token) {
  if (!id) return;
  ackActivityId(id);
  renderedActivitySignature = activitySignature();
  render(token);
}

/**
 * Fetch + parse the destination list. ONE request shape, ONE parse, shared by
 * the initial load and by every revalidation.
 *
 * Factored out for the reason views/memory.js records for its own `fetchIndex`:
 * a revalidation that builds its own request is a second copy of the parse, and
 * two copies of a parse drift. Returns a plain result — `{ list }` or
 * `{ error }` — and writes NOTHING to `state`, so each caller decides what a
 * failure means for it. That difference is the whole point: on the initial load
 * an error IS the answer and must be shown; on a revalidation it is not, and
 * the right response is to keep what is already on screen.
 *
 * pageCount and lastIngestDate come from the SAME response
 * (GET /api/domains/stats returns them per domain — see getDomainStats in
 * src/brain/files.js). Both are optional on the wire as far as this view is
 * concerned — a missing value renders as "unknown", never as a fabricated
 * 0/date.
 */
async function fetchDomainStats() {
  try {
    // One read per arrival, shared with the domain page (shared/domain-stats.js,
    // fix round A); a suite's lifted copy without the helper reads on its own.
    const load = () => fetch('/api/domains/stats').then((r) => r.json());
    const data = typeof readDomainStats === 'function' ? await readDomainStats(load) : await load();
    const readonly = new Set(data.readonlyDomains || []);
    return {
      list: (data.domains || [])
        .filter((d) => d && d.slug && !readonly.has(d.slug))
        .map((d) => ({
          slug: d.slug,
          displayName: d.displayName || d.slug,
          // The domain's RECORDED identity colour slot (v3.76.0) — NOT its
          // position in this list, which filters the mirrors out and so was
          // never the install's position either.
          identitySlot: Number.isInteger(d.identitySlot) ? d.identitySlot : null,
          pageCount: Number.isFinite(d.pageCount) ? d.pageCount : null,
          lastIngestDate: typeof d.lastIngestDate === 'string' && d.lastIngestDate ? d.lastIngestDate : null,
          // WHAT the last write was, beside WHEN. Both are additive fields on
          // the same response (getDomainStats in src/brain/files.js), and both
          // are narrowed here the same way the two above are: an unrecognised
          // kind becomes null rather than reaching a renderer that would turn
          // it into a verb, and an empty title is null, not ''.
          lastIngestKind: (d.lastIngestKind === 'ingest' || d.lastIngestKind === 'compile') ? d.lastIngestKind : null,
          lastIngestTitle: typeof d.lastIngestTitle === 'string' && d.lastIngestTitle ? d.lastIngestTitle : null,
        })),
    };
  } catch (err) {
    // v3.99.2: the plain sentence (its detail is remembered beside it).
    return { error: plainError(err) };
  }
}

/**
 * The rendered identity of everything a destination-stats revalidation can
 * change. Compared before/after so a refresh that found nothing new costs no
 * render at all.
 *
 * ── WHY A SIGNATURE AND NOT JUST "RENDER AGAIN" ──────────────────────────
 * `render()` replaces BOTH panes wholesale and re-binds every listener, so an
 * unconditional re-render on every revalidation would drop the file the user
 * has staged mid-interaction out from under an open picker, and churn focus.
 * views/memory.js hit exactly this and its `screenSignature` is the pattern
 * copied here.
 *
 * ── IT IS BUILT FROM RENDERED TEXT, NOT RAW FIELDS ───────────────────────
 * `formatDestinationMeta(d)` is the string the row actually shows, so anything
 * that changes the row changes the signature and anything that does not, does
 * not. Comparing raw `pageCount` would be equivalent today and would silently
 * stop covering the row the moment the formatter learns to round or bucket.
 *
 * ── THE RECORDED FAILURE THIS AVOIDS ─────────────────────────────────────
 * memory.js: "OMITTING THIS WAS HALF THE BUG… A no-op guard that cannot see a
 * pane is not a guard for that pane." Every pane a stats revalidation can
 * change must appear here — that is the sidebar's destination rows and nothing
 * else, because `refreshDomainStats` writes only `state.domains`.
 */
function destinationsSignature() {
  return JSON.stringify(
    // BOTH rendered lines, not just the first. The row grew a second line (the
    // last EVENT — its verb and its title), and a signature that saw only the
    // first would let a compile land on a domain the same day as an ingest and
    // repaint nothing: same page count, same relative age, different event.
    // That is precisely the "a guard that cannot see a pane is not a guard for
    // that pane" finding this function's own docblock records, one line along.
    (state.domains || []).map((d) => [
      d.slug, d.displayName, d.identitySlot, formatDestinationMeta(d), formatDestinationEvent(d),
    ])
  );
}

/**
 * Re-ask for the destination stats and repaint ONLY if they moved.
 *
 * ── THE DEFECT, MEASURED ────────────────────────────────────────────────
 * The sidebar read "Business · 59 pages" while both disk and
 * /api/domains/stats said 96. `loadDomains` had exactly ONE call site — inside
 * `onEnter` — so `state.domains` was written once per mount and never again.
 * An ingest that wrote 37 pages could not move the number sitting beside the
 * button that started it. Navigating away and back fixed it, which is the tell
 * for a mount-only load.
 *
 * ── A CORRECTION TO THE BRIEF, WORTH RECORDING ──────────────────────────
 * This was reported as "the BATCH path refreshes and the single-file path does
 * not". Reading the code, that is not so: NEITHER path refreshed. Neither
 * `applyQueueJobSnapshot` nor `attachQueueStream` nor `dismissQueuePanel` ever
 * touched `state.domains`. The batch panel merely LOOKS correct because its own
 * summary is rendered from the job snapshot off the wire, so the main column is
 * fresh while the sidebar beside it is just as stale as after a single file.
 * Both completion paths are wired below; fixing only the reported one would
 * have left the identical bug live one panel away.
 *
 * ── WHY THIS IS NOT `loadDomains` CALLED AGAIN ──────────────────────────
 * `loadDomains` unconditionally does `state.domain = list[0].slug`. Re-running
 * it to refresh counts would SNAP THE USER'S CHOSEN DESTINATION BACK TO THE
 * FIRST DOMAIN — and silently, right as they are about to write to it. It would
 * also make it a fifth writer of `state.domain`, a set
 * scripts/test-next-ingest-view.js §2 pins deliberately. This function writes
 * `state.domains` and nothing else.
 *
 * ── FAILURE IS A NO-OP, NOT A BLANK ─────────────────────────────────────
 * `loadDomains`' catch clears the list and shows an error, which is right when
 * there is nothing on screen yet. Here there IS something on screen and it was
 * true a moment ago, so a failed refresh keeps it and tries again at the next
 * user action. Blanking a populated sidebar because one poll-adjacent fetch
 * failed would be a worse bug than the staleness.
 *
 * ── NOT A POLL, DELIBERATELY ────────────────────────────────────────────
 * Every trigger rides a moment the user has already caused: an ingest they ran
 * finishing, or a destination row they clicked (whose click re-renders anyway,
 * so the fetch is free at the interaction level). memory.js needs a timer
 * because something ELSE — an agent over MCP — writes while you watch. Nothing
 * writes a domain's page count except this app, so there is nothing to poll for
 * and a timer here would be cost with no reachable benefit.
 */
async function refreshDomainStats(token) {
  if (refreshingDomainStats) return;      // cleared in `finally`
  refreshingDomainStats = true;
  try {
    const got = await fetchDomainStats();
    if (!isCurrentMount(token)) return;
    if (got.error) return;                // keep what we have — see above
    const before = destinationsSignature();
    state.domains = got.list;
    // A destination that has since disappeared must not stay selected. This is
    // NOT the `loadDomains` snap-to-first: it only fires when the current
    // selection is genuinely gone from the server's own list.
    if (state.domain && !got.list.some((d) => d.slug === state.domain)) {
      state.domain = got.list.length ? got.list[0].slug : null;
      render(token);
      return;
    }
    if (destinationsSignature() !== before) render(token);
  } finally {
    refreshingDomainStats = false;
  }
}

async function loadDomains(token) {
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  try {
    const got = await fetchDomainStats();
    if (!isCurrentMount(token)) return;
    if (got.error) throw new Error(got.error);
    const list = got.list;
    state.domains = list;
    // SECTION MODE: the page the panel is mounted on IS the destination
    // choice, so snapping to list[0] would offer to write a user's file into
    // whichever domain happens to sort first — on a page whose whole subject
    // is another one. The write stays HERE rather than moving to the mount:
    // scripts/test-next-ingest-view.js §2 attributes every `state.domain =`
    // to its enclosing function and allow-lists the set, and a second writer
    // in startIngest would widen that set to buy nothing. Falls through to
    // the ordinary rule when the host names a domain this loader did not
    // return (a readonly mirror, or one deleted since the page painted).
    const hosted = hostCtx && hostCtx.domain &&
      list.some((d) => d && d.slug === hostCtx.domain) ? hostCtx.domain : null;
    state.domain = hosted || (list.length ? list[0].slug : null);
    state.domainsError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.domains = [];
    state.domain = null;
    state.domainsError = plainError(err);
  } finally {
    if (isCurrentMount(token)) {
      // Delay-gated: paints straight through when the load beat the 200 ms
      // threshold, which is the measured case here (~5.5 ms).
      settleGate(gate, () => {
        state.loadingDomains = false;
        render(token);
      });
    }
  }
}

// ── Render ───────────────────────────────────────────────────────────────

function render(token) {
  // SECTION MODE RENDERS NO SIDEBAR AT ALL — not an empty one, not a hidden
  // one. The domain page owns that column and is already painting its own
  // content into it, so a second writer would be the last one to run rather
  // than a designed outcome. Skipping the CALL, rather than guarding inside
  // renderSidebar, is also what keeps that function exactly what three other
  // suites lift out of this file by name and execute with their own
  // preamble — see §18 of scripts/test-next-ingest-view.js for why a rename
  // or a new free variable in one of those bodies is not a soft failure.
  // AN OPEN ⓘ SURVIVES THE REPAINT (v3.67.2). The activity poll re-renders
  // whenever a job moves, and without this every open explanation on the
  // page snapped shut under the reader — the sibling of Context's "blink".
  const openInfo = captureOpenInfoPanels();
  if (!hostCtx) renderSidebar(token);
  renderMain(token);
  restoreOpenInfoPanels(openInfo);
  wireListeners(token);
  restoreAddFocus();
  // Every render is a chance for the busy answer to have moved — a batch
  // reached a terminal status, an ingest settled, a stream closed. The DRAG
  // case is the one this cannot see, because a drag deliberately does not
  // render (see setDragActive); that call site notifies for itself.
  notifyHostBusy();
}

// The ONE place `state.domain` changes in response to a USER action. Both
// the in-form domain picker and the sidebar's destination rows call this, so the
// two controls cannot drift: there is one writer and the whole view
// re-renders from state. (Two further writers exist and are legitimate —
// applyQueueJobSnapshot and checkActiveQueueJob adopt a live job's domain,
// which is SERVER truth and must beat a local selection on a cross-mount
// reattach. scripts/test-next-ingest-view.js §2 pins the whole set.)
//
// The re-estimate branch is the behaviour ported from src/public/app.js's
// own domain-select listener and must stay attached to the WRITE, not to
// one of the controls — a domain change at the confirm gate means a
// different index size and therefore a different cost, whichever control
// the user reached for. It cannot fire once a job exists: by then
// renderQueueSection returns the panel, so neither control is on screen.
function selectDomain(slug) {
  if (!slug || slug === state.domain) return;
  state.domain = slug;
  // A real choice has now been made, so the mount's one adoption is forfeit.
  // Without this, a user who picks a destination before the first activity
  // fetch lands would have it moved out from under them by that fetch — the
  // v3.23.1 rule (a deliberate choice is never taken away) applied to the one
  // race this feature can actually lose.
  state.destinationAdoptionPending = false;
  // The activity record is PER DOMAIN, so the one on screen belongs to the
  // domain we just left. Clear it immediately — showing domain A's ingest
  // under domain B's name is a correctness bug, strictly worse than the brief
  // gap before the refetch lands (the same ordering domains.js settled on for
  // its health report in v3.11.0: KEEP on re-entry, CLEAR on a domain switch).
  state.remote = null;
  state.remotePhaseStartedAtLocal = null;
  // `state.runningDomains` is deliberately NOT cleared alongside it. `remote`
  // is mis-attributed by a domain switch — it would render under the new
  // domain's name — whereas each marker in runningDomains names its own row
  // and stays true. Clearing it would blink every marker off on each click.
  //
  // `state.settledActivity` is NOT cleared for exactly the same reason, and
  // the case is even clearer: every record in it carries its own `domain`, so
  // nothing in it can be mis-attributed by a selection change. Clearing it
  // would blank the sidebar's settled markers AND the main-pane line on every
  // click, and the line would then reappear a poll later — a flicker in the
  // one surface whose entire job is telling the user something happened.
  stopRemoteElapsedTimer();
  refreshActivity(myMountToken).catch(() => {});
  // The single-file run line is per destination; ask again for this one.
  if (state.file) refreshSingleEstimate(myMountToken).catch(() => {});
  if (state.queueModeActive && !state.queueJob) {
    startQueueSelection(myMountToken);
  } else {
    render(myMountToken);
  }
}

// Is the hidden multi-file <input> currently in the DOM AND enabled? It
// lives in the MAIN column (renderIngestForm / renderQueueConfirmGate both
// emit it via renderDropZoneHtml), so a sidebar button that opens the
// picker is only honest while one of those two is what's rendered.
function isFilePickerAvailable() {
  if (state.loadingDomains || state.domainsError || !state.domains.length) return false;
  if (state.queueJob || queueJobId) return false;
  // The input is rendered with `disabled` while a single-file ingest is in
  // flight (renderDropZoneHtml({ disabled: state.submitting })), and
  // .click() on a disabled input is a native NO-OP. Measured in a real
  // browser: without this line the sidebar button stayed enabled during a
  // live ingest and did nothing when pressed — a control that looks live
  // and isn't, which is a worse state than a disabled one.
  if (state.submitting) return false;
  return true;
}

// ── THE STATUS-ROW ANATOMY, line one ─────────────────────────────────────
//
// `name · key figure · freshness mark + relative age · last event` is one
// anatomy carried by both sidebars that list domains (this view's
// DESTINATION rows and views/domains.js's KNOWLEDGE rows). This function
// renders the middle of it as PLAIN TEXT; the row builder below wraps the
// same values in the markup that adds the dot and the clock glyph.
//
// WHY A RELATIVE AGE REPLACED THE ABSOLUTE DATE. `last write 2026-09-16` is
// a date the reader has to subtract from today before it means anything, and
// this is a glance surface — the whole point of the row is to answer "is this
// domain current?" without arithmetic. The absolute date is NOT discarded: it
// travels in the row's accessible name (see renderSidebar), because a reader
// who wants the exact day should not have to hover for it — and a `title=`
// would put it out of reach of keyboard and touch entirely, which is the
// class scripts/test-next-title-affordances.js exists for and the reason this
// view's ceiling there is ZERO.
//
// Neither figure is invented when absent. An unknown page count says so; an
// absent date reads "nothing written yet", never a fabricated day.
//
// "write", NOT "ingest": lastIngestDate is the most recent
// `## [YYYY-MM-DD]` heading in the domain's wiki/log.md, and appendLog is
// called by conversation COMPILE as well as by ingest (see
// src/brain/compile.js). Which of the two it was is now SAID OUTRIGHT on the
// event line below rather than left to a label that would be wrong half the
// time.
function formatDestinationMeta(d, now) {
  return destinationFigureText(d) + ' · ' + destinationAgeText(d, now);
}

// The two halves of that line, named, because the ROW needs them separately —
// the figure and the age are wrapped in different elements so the freshness
// dot and the clock glyph can sit between them. Splitting a formatted string
// back apart at its separator would be a second, silent parser of this
// function's own output; these are the same words either way, by
// construction.
//
// Locale-grouped, matching views/domains.js's rows: four digits of pages is
// the common case on a mature domain and `3445` reads as an id.
function destinationFigureText(d) {
  return Number.isFinite(d.pageCount)
    ? (d.pageCount.toLocaleString() + ' page' + (d.pageCount === 1 ? '' : 's'))
    : 'page count unknown';
}

function destinationAgeText(d, now) {
  return formatDayAge(d.lastIngestDate, now) || 'nothing written yet';
}

// ── THE STATUS-ROW ANATOMY, line two: WHAT the last write was ────────────
//
// Returns null when there is nothing to say, so a never-written domain gets
// ONE line and no empty second one.
//
// THE VERB COMES FROM THE LOG, NOT FROM THIS VIEW'S NAME. A domain that is
// only ever compiled into would have read "Ingested" if the verb were
// hardcoded here — the same small false statement the old "last ingest"
// label made, moved one line down. `lastIngestKind` is 'ingest' | 'compile'
// | null and the server never puts anything else on the wire (it refuses to
// pass through a word it does not recognise, rather than inventing a verb
// for it). A null kind therefore means the heading did not name one, and the
// honest rendering of that is the neutral "Last write" — not a guess.
function formatDestinationEvent(d) {
  if (!d.lastIngestDate) return null;
  const verb = d.lastIngestKind === 'compile' ? 'Saved to wiki'
    : d.lastIngestKind === 'ingest' ? 'Added'
    : 'Last write';
  return d.lastIngestTitle ? (verb + ' · ' + d.lastIngestTitle) : verb;
}

function renderSidebar(token) {
  const inQueueMode = state.queueModeActive || !!state.queueJob;
  // See renderIngestForm for why the server record is ORed in (the client gate
  // is blind after a reload) and why a known ingest gets a specific sentence
  // instead of "a write is already running".
  const remoteRunning = !inQueueMode && isRemoteIngestRunning();
  const crossBusy = !inQueueMode && state.domain && !state.submitting &&
    (isDomainWriteBusy(state.domain) || remoteRunning);
  const busyNote = !crossBusy
    ? ''
    : remoteRunning
      ? '<div class="ing-sidebar-busy">' + icon('alertTriangle', 13) +
        '<span>Adding ' +
        (state.remote.filename ? '<span class="ing-name">' + escapeHtml(state.remote.filename) + '</span>' : 'a file') +
        ' into <span class="ing-name">' + escapeHtml(state.domain) + '</span> — ' +
        escapeHtml(state.remote.message || 'working…') + '</span></div>'
      : '<div class="ing-sidebar-busy">' + icon('alertTriangle', 13) +
        '<span>A write (' + escapeHtml(getDomainWriteLabel(state.domain) || 'write') +
        ') is already running for <span class="ing-name">' + escapeHtml(state.domain) + '</span>.</span></div>';

  const pickerAvailable = isFilePickerAvailable();
  const pickBtn =
    '<button class="btn btn-primary ing-sidebar-pick-btn" id="ing-sidebar-pick-btn"' +
      (pickerAvailable ? '' : ' disabled') + '>' +
      icon('plus', 14) + ' Choose files' +
    '</button>';

  // The destination list. Every other /next view's sidebar carries a
  // primary action plus the navigable list of what the view operates on
  // (Domains: domains; Chat: conversations; Project context: projects).
  // Ingest's is the DESTINATION — which domain the next file lands in.
  //
  // Rows are LOCKED (not hidden) while this view is mid-write: switching
  // destination during a single-file ingest would point the form at one
  // domain while the request in flight writes to another, and once a batch
  // job exists the server already owns the domain. Disabling states that
  // plainly; hiding the list would make the sidebar blink empty at exactly
  // the moment there's most to look at.
  const rowsLocked = state.submitting || !!state.queueJob || !!queueJobId;
  // ── THE LIVE MARKER, AND WHY IT IS THE HALF THAT ACTUALLY CLOSES THIS ──
  // `state.remote` holds the record for the SELECTED domain only, so before
  // this an ingest running anywhere else was invisible no matter how complete
  // the server's memory was — the reported "everything was gone. No message,
  // no nothing." Adopting the destination on mount (see
  // pickAdoptableDestination) rescues the moment you walk back in; this
  // rescues every other moment, because a row that is not selected can now
  // still say what it is doing.
  //
  // With it, no running ingest can be invisible whatever is selected, which
  // makes the class structurally gone rather than handled at one entry point.
  //
  // Marked on the ACTIVE row too, not just the others. A marker that vanished
  // the moment you clicked the row would read as the ingest having stopped —
  // a small false statement, and this list's whole job is telling you the
  // truth about where material goes.
  //
  // It is TEXT, not a colour or a dot: the row is a <button>, so the word ends
  // up in its accessible name ("Business, 96 pages · 3 days ago (2026-09-14),
  // Ingested · The Curator — Product Overview, Ingesting")
  // and reaches a screen reader for free. v3.23.0's own finding — a health
  // count that lived on an empty span was unreachable by hover, keyboard AND
  // screen reader — is the reason that is not left to styling.
  const running = new Set(state.runningDomains || []);
  // ── THE SETTLED MARKER — the same idea, one state along ────────────────
  // A run that FINISHED while you were on another view surfaced nothing at
  // all: nothing is running, so no live marker, and `pendingRemoteOutcome` is
  // keyed on the SELECTED domain, so no outcome panel either. That is the
  // sentence the maintainer opened with — "the process ended, but there's
  // basically no way I can know if this article was ingested or not."
  //
  // ALL unacknowledged settled records are marked, not just the one the
  // main-pane line names. That is what stops this fix recreating the very
  // invisibility it removes: the line can only point at one domain, so if the
  // sidebar showed only that one, a second finished run would be exactly as
  // unfindable as before. Here the set is complete and dismissing one promotes
  // the next into the line.
  //
  // DONE AND FAILED ARE DIFFERENT WORDS, and that is not decoration. The
  // question being answered is literally "was this ingested or not", so a run
  // that FAILED must not be reported with the word a successful one uses. One
  // shared neutral label would make the marker answer a different question
  // from the one asked.
  //
  // Clicking the row selects that domain, at which point the EXISTING
  // `renderRemoteOutcome` panel renders the full result — page list, warnings,
  // token usage, Dismiss. No second outcome panel is built: this marker is a
  // POINTER to the one that already exists.
  //
  // Marked on the ACTIVE row too, for the reason the live marker records
  // directly above: a marker that vanished the instant you clicked would read
  // as the thing having gone away. Here the outcome panel appears in the same
  // beat, so the row and the panel agree until the user dismisses, which
  // clears both at once.
  //
  // TEXT, not a dot, so it reaches the row's accessible name — same v3.23.0
  // finding as above.
  const settledByDomain = new Map();
  for (const rec of unackedSettledRecords()) {
    // Newest-finished first (settledActivityRecords sorts), so the FIRST record
    // seen for a domain is the one to describe; a later, older one must not
    // overwrite it.
    if (!settledByDomain.has(rec.domain)) settledByDomain.set(rec.domain, rec);
  }
  // ONE clock for the whole list. Reading Date.now() per row would let two
  // rows rendered in the same paint land on different sides of midnight and
  // disagree about what "today" is — the v3.34.0 rule that an age has ONE
  // source, applied to the render rather than to the store.
  const now = Date.now();
  const rows = state.domains.map((d, i) => {
    const isActive = d.slug === state.domain;
    const isRunning = running.has(d.slug);
    // A domain that is running again is described as RUNNING, not as settled.
    // The live state is the more urgent truth and the newer one, and showing
    // both words on one row would make it say two things at once.
    const settledRec = isRunning ? null : settledByDomain.get(d.slug) || null;
    // The last EVENT, on its own line — null when the domain has never been
    // written to, so that row is one line and not one line plus a blank.
    const event = formatDestinationEvent(d);
    return (
      '<button type="button" class="ing-dest-row' + (isActive ? ' active' : '') + '"' +
        ' data-dest-slug="' + escapeHtml(d.slug) + '"' +
        (rowsLocked ? ' disabled' : '') +
        (isActive ? ' aria-current="true"' : '') + '>' +
        // THE IDENTITY DOT — the same glyph and the same palette slot this
        // domain carries on the Domains rail, on the Context rail and on its
        // Chat chip: `identitySlot`, the slot RECORDED for the domain
        // (v3.76.0), never its position in this list. It is aria-hidden by
        // omission of any text — the row's accessible name is the domain name
        // beside it, and a screen reader announcing a colour would add
        // nothing a sighted glance is not already getting for free.
        '<span class="cur-sb-dot ' + identitySlotClass(d.identitySlot) + '"></span>' +
        '<span class="ing-dest-main">' +
          '<span class="ing-dest-name">' + escapeHtml(d.displayName || d.slug) + '</span>' +
          // Line one: the key figure, then the freshness mark, the clock glyph
          // and the relative age. The dot and the glyph are aria-hidden — both
          // are redundant encodings of the words beside them, and a screen
          // reader that announced them would read the age twice.
          '<span class="ing-dest-meta">' +
            '<span class="ing-dest-figure">' + escapeHtml(destinationFigureText(d)) + '</span>' +
            '<span class="ing-dest-sep" aria-hidden="true">·</span>' +
            freshnessDotHtml(d.lastIngestDate, now) +
            clockGlyph(12) +
            '<span class="ing-dest-age">' + escapeHtml(destinationAgeText(d, now)) + '</span>' +
            // THE ABSOLUTE DATE, kept and REACHABLE. Visually hidden rather
            // than a `title=`: a tooltip is hover-only, so a keyboard or touch
            // user would lose the exact day altogether — this view's hover-only
            // ceiling in scripts/test-next-title-affordances.js is zero and
            // stays zero. `.visually-hidden` is shell.css's existing clip-rect
            // utility; no stylesheet change, and the row IS focusable, so the
            // text lands in a name a screen-reader user actually reaches.
            (d.lastIngestDate
              ? '<span class="visually-hidden"> (' + escapeHtml(d.lastIngestDate) + ')</span>'
              : '') +
          '</span>' +
          (event ? '<span class="ing-dest-event">' + escapeHtml(event) + '</span>' : '') +
        '</span>' +
        (isRunning ? '<span class="ing-dest-live">Adding</span>' : '') +
        (settledRec
          ? '<span class="ing-dest-settled' + (settledRec.status === 'error' ? ' failed' : '') + '">' +
              (settledRec.status === 'error' ? 'Failed' : 'Added') +
            '</span>'
          : '') +
        (isActive ? '<span class="ing-dest-mark" aria-hidden="true">' + icon('check', 13) + '</span>' : '') +
      '</button>'
    );
  }).join('');

  const listBlock = state.domains.length
    ? '<div class="cur-eyebrow" style="margin-top:10px">DESTINATION</div>' +
      '<div class="ing-dest-list">' + rows + '</div>'
    : '';

  // v3.71.1: NO ⓘ on a sidebar title (the standing rule). The sidebar's two
  // hint variants (failure isolation; a paused batch resumes) merged into the
  // MAIN header's `ingest.page` explainer, which the domain page's ① shares.
  setSidebar(
    renderViewHeader({ variant: 'sidebar', title: 'Add a source' }) +
    pickBtn +
    listBlock +
    busyNote,
    token
  );

  // setSidebar is a no-op on a stale mount, so binding after it would
  // otherwise attach a SECOND set of listeners to the sidebar DOM the
  // previous mount left standing. Same guard shape as
  // renderSidebarConversationsOnly in views/chat.js, for the same reason.
  if (!isCurrentMount(token)) return;

  const pickBtnEl = document.getElementById('ing-sidebar-pick-btn');
  if (pickBtnEl) {
    pickBtnEl.addEventListener('click', () => document.getElementById('ing-file-input')?.click());
  }
  document.querySelectorAll('.ing-dest-row[data-dest-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectDomain(btn.dataset.destSlug);
      // Revalidate on the action the user has already taken — views/memory.js's
      // `revalidateIndex` pattern. Picking a destination re-renders this pane
      // anyway, so the refresh costs the user nothing they can perceive, and it
      // is the moment they are most likely to be reading the page count they
      // are about to write into. Fired for EVERY click, including a re-click on
      // the already-selected row, because `selectDomain` early-returns on that
      // one and a user clicking the row again is plainly asking to see it
      // afresh. Never awaited: a click must not wait on the network.
      refreshDomainStats(myMountToken).catch(() => {});
    });
  });
}

function renderMain(token) {
  let body;
  if (state.loadingDomains) {
    body = gatedLoader(loadGate, 'Loading domains…');
  } else if (state.domainsError) {
    body = renderUserError({ error: state.domainsError, detail: errorDetailOf(state.domainsError) },
      { title: 'Could not load domains' });
  } else if (!state.domains.length) {
    body = emptyCard({
      title: 'No domains to add into yet',
      body: 'Create a domain from the Domains view first, then come back here to add a source to it.',
    });
  } else if (typeof isAddTab === 'function' && isAddTab()) {
    // Hosted on a domain's own page: the Add tab (B-9). See "THE ADD TAB".
    body = renderAddTab();
  } else if (state.queueModeActive || state.queueJob) {
    body = renderQueueSection();
  } else {
    body = renderIngestForm();
  }

  // CUT, not relocated. Every clause of the deleted sentence was already on
  // screen, simultaneously, in the drop zone directly beneath it: "Drop a
  // source here", an accepted-extension list built from the same ALLOWED_EXT
  // constant, and "2 or more files at once starts a batch". Relocating it
  // behind the info mark would have preserved a duplicate; the one clause not
  // restated below — that the wiki updates automatically — is what the Ingest
  // button does and is demonstrated by pressing it.
  //
  // The `acceptList` / `accepts` pair that built the extension list for that
  // sentence went WITH it. It had no other reader: renderDropZoneHtml derives
  // its own list from ALLOWED_EXT in its own body, which is what
  // scripts/test-next-ingest-view.js asserts. Leaving the pair here would have
  // been an unread computation over the very constant whose single-source-of-
  // truth the deleted comment was about.
  // ABOVE `body`, and OUTSIDE the branch that produced it — deliberately.
  // `body` is one of five things (loader, domains error, empty state, queue,
  // form), and a run finishing elsewhere is equally true in all of them. Put
  // inside renderIngestForm it would vanish the moment the user entered batch
  // mode, which is precisely a moment they are likely to be mid-workflow and
  // away from where the last file landed. It self-suppresses when there is
  // nothing to say, so the loading and error frames are unaffected.
  // The view header belongs to the FULL-PAGE host. In section mode the domain
  // page has already named this block (ADD SOURCES) and carries the screen's
  // one <h1>; a second title inside the section would be the same fact stated
  // twice, and an <h1> inside another view's page is a heading-order defect
  // rather than a cosmetic one. The notice above `body` stays in both modes —
  // "a run you started finished somewhere else" is equally true on either
  // host, and it self-suppresses when there is nothing to say.
  hostSetMain(
    (hostCtx ? '' : renderViewHeader({
      eyebrow: 'the way material gets in', title: 'Add a source',
      info: explainerHtml('ingest.page'), infoHtml: true,
    })) +
    renderSettledElsewhere() +
    body,
    token
  );
}

/**
 * The domain picker's whole description, in ONE place.
 *
 * ── WHY THIS IS A FUNCTION AND NOT TWO LITERALS ─────────────────────────
 * The same control is rendered by the single-file form AND by the batch
 * confirm gate. They previously carried two hand-written copies of the same
 * <option> loop; the copies happened to agree, which is the state every pair
 * of copies is in right up until one of them is edited. One builder, called
 * twice, and the two surfaces cannot describe different domains.
 *
 * ── READ-ONLY MIRRORS STAY OUT, AND THAT IS NOT DECORATION ──────────────
 * `state.domains` is already filtered upstream of this view (a Shared Brain
 * `shared-*` mirror is excluded from the ingest destination list, and the
 * route refuses one anyway). This builder does not re-derive that list — it
 * consumes it — so there is exactly one place the exclusion is decided and
 * this control cannot reintroduce a domain the loader deliberately dropped.
 *
 * `disabled` is passed in rather than read from state so the confirm gate,
 * which is never mid-submit, does not have to reason about a flag that
 * belongs to the other surface.
 */
function domainListboxCfg({ disabled = false } = {}) {
  return {
    id: 'ing-domain',
    ariaLabel: 'Domain',
    value: state.domain,
    disabled: !!disabled,
    rootClass: 'lb-block',
    triggerClass: 'lb-field',
    placeholder: 'Choose a domain…',
    options: state.domains.map((d) => ({ value: d.slug, label: d.displayName })),
    onChange: (value) => selectDomain(value),
  };
}

function renderIngestForm() {
  // TWO sources of "this domain is busy", and they are not redundant.
  //
  // isDomainWriteBusy is app.js's CLIENT-SIDE gate: accurate for anything this
  // browser tab started and still owns, and blind after a reload or in a
  // second tab, because it lives in a module variable that a page load resets.
  // The SERVER record is what survives all three. After F5 mid-ingest the gate
  // reads false while the write is genuinely still running, so without the OR
  // the Ingest button would look live, and pressing it would send a second
  // upload that the per-domain file lock refuses — an error the user has no
  // way to have predicted.
  //
  // Deliberately NOT done here: teaching app.js's gate about server truth.
  // That is a shell-level change affecting every view that reads the gate, and
  // this is one view's own button. The narrower fix is the honest one to make
  // from inside this file.
  const remoteRunning = isRemoteIngestRunning();
  const crossBusy = state.domain && !state.submitting && (isDomainWriteBusy(state.domain) || remoteRunning);
  const btnDisabled = !state.file || !!state.fileError || state.submitting || crossBusy || !state.domain;

  // ── WHY INGEST IS GREYED OUT IS VISIBLE TEXT, NOT A TOOLTIP ────────────
  // This was a `title=` on the Ingest button, set on exactly the condition
  // (`crossBusy`) that also sets `disabled`. A disabled button is not in the
  // tab order, so the sentence was unreachable by keyboard and, with no hover
  // on touch, did not exist there at all — and nothing else in this view says
  // it. Ingest is the app's most expensive action; "why can I not press this"
  // is not a detail to put behind a mouse.
  //
  // renderStatus, unfolded, directly above the button — the same treatment
  // settings.js gives the identical message (renderCrossWriteBanner) and the
  // same rule v3.22.0 applied when it refused to fold a data-loss warning
  // behind the header's info mark.
  //
  // WHEN WE KNOW WHAT IS RUNNING, WE SAY WHAT IS RUNNING. The generic sentence
  // below is the whole of what the reported screenshot showed — "A write
  // (ingest) is already running for domain 'articles'" — which names neither
  // the file, nor the phase, nor how long it has been going, on the one screen
  // whose premise is that something else is writing while you watch. When a
  // server record exists, renderRemoteProgress replaces this outright with the
  // real ring, the real phase and the real clock. The generic note remains for
  // the case it was actually written for: a write of some OTHER kind (a Sync
  // push, a Shared Brain pull) that this store knows nothing about.
  //
  // ONLY WHEN IT EXPLAINS SOMETHING. With no file chosen the button is greyed for
  // that reason, so the sentence explained nothing, and this section stands above
  // the rest of the Domain page: every Wiki health repair, however short, opened
  // this block for its few milliseconds and pushed the whole page down by 99 px.
  const crossBusyNote = (crossBusy && !remoteRunning && state.file)
    ? '<div class="ing-status-block">' +
        renderStatus({
          state: 'attention',
          title: 'Waiting on another write in this domain',
          detail: 'A write (' + (getDomainWriteLabel(state.domain) || 'write') +
            ') is already running for domain "' + state.domain +
            '" — wait for it to finish, or switch to a different domain.',
        }) +
      '</div>'
    : '';

  // ── THE SAME TWO COLUMNS AS THE BATCH GATE ────────────────────────────
  // LEFT is the form; RIGHT is everything the form produces — the ring, a
  // run that settled in another tab, the duplicate question, the failure and
  // the change report. Before this the output stacked BELOW a 480px strip, so
  // a finished ingest pushed the drop zone off the top of the screen on the
  // one screen whose next action is usually "and now the next file".
  //
  // WHEN THERE IS NOTHING ON THE RIGHT, THERE IS NO RIGHT. Every renderer
  // below self-suppresses, so before the first run this call hands
  // renderConfirmGrid a blank string and gets back ONE cell at the full column
  // (see its own note for the measurements that changed the earlier decision
  // to hold the track with an empty <div>). The form does then narrow when a
  // ring or a result arrives — accepted, and stated rather than hidden: that
  // is a state change with a cause on the screen, whereas the hole was
  // permanent. Measured: 970 -> 477 at a 1370px window, 1144 -> 564 at 2000.
  // PHASE 3 (the Domain page's Add tab): hosted on a domain's own page the
  // destination IS that page's domain, so the picker is not drawn there — a
  // second domain name beside the page's own read as a choice it is not.
  // Standalone (no host), the picker is drawn as before.
  // `typeof`: a suite lifts this function into a sandbox with no hostCtx.
  const hostedHere = typeof hostCtx !== 'undefined' && !!(hostCtx && hostCtx.domain);
  return renderConfirmGrid(
    (hostedHere ? '' :
    '<div class="ing-field">' +
      '<span class="ing-label" id="ing-domain-label">Domain</span>' +
      renderListboxHtml(domainListboxCfg({ disabled: state.submitting })) +
    '</div>') +
    '<div class="ing-field">' +
      // Hosted (REVIEW-screen-v440 item 3): the drop zone IS the field, so its
      // "File" label is kept for a screen reader but takes no line of its own.
      '<label class="ing-label' + (hostedHere ? ' ing-label-quiet' : '') + '" for="ing-file-input">File</label>' +
      renderDropZoneHtml({ disabled: state.submitting, multiHint: true }) +
      (state.file ? renderSelectedFileHtml(state.file) : '') +
      (state.fileError ? '<div class="ing-field-error">' + escapeHtml(state.fileError) + '</div>' : '') +
      verbatimPointerHtml(state.file) +
    '</div>' +
    // sparkles marks a token-spending action (design rule) — ingest always
    // calls an LLM. Since v3.67.0 the figure it pairs with is the run line
    // directly under the button (POST /api/ingest-queue/estimate with this one
    // file — see refreshSingleEstimate), not a figure in the label: one line,
    // the same words as every other AI action in the app.
    //
    // `btn-ai`, NOT `btn-primary`. This was an accent-FILLED button carrying
    // a sparkle, i.e. the one control on the screen that spends real money
    // was also the most inviting thing on it. shell.css's taxonomy puts that
    // the other way round: the consequence tier's TINT replaces tier 1
    // rather than decorating it. The button is still the only action in this
    // panel and still sits where the eye ends up — it just stops advertising.
    // The size stays --control-md: it stands directly in the section body,
    // not in a card or a row, and the container is what picks the size.
    crossBusyNote +
    // Hosted, the button and the line that prices it are ONE block, side by
    // side (wrapping under at narrow widths): REVIEW-screen-v440 item 3.
    (hostedHere ? '<div class="ing-act-row">' : '') +
    // NO KEY: disabled with aria-describedby naming the run line below it —
    // never hidden (contract Q3). The key attributes already carry `disabled`,
    // so they replace the plain one rather than doubling it.
    '<button type="button" class="btn btn-ai" id="ing-submit-btn"' +
      ((state.file && !state.submitting && state.singleKeyAttrs) ? state.singleKeyAttrs : (btnDisabled ? ' disabled' : '')) + '>' +
      icon('sparkles', 14) + ' ' + (state.submitting ? 'Adding…' : 'Add a source') +
    '</button>' +
    // ONE LINE DIRECTLY UNDER THE ACTION IT PRICES (Wiki health's anatomy, the
    // picture's region B): the model, ≈tokens and ≈cost of THIS file into THIS
    // domain — the single-file path's first cost-before, where v3.66.0 had
    // only the ✨. Shown while a file is chosen and nothing is running;
    // unfolded, because a cost never sits behind a chevron (v3.16.1).
    ((state.file && !state.submitting) ? (state.singleRunLineHtml || '')
      // Before a file is chosen, hosted: what a typical article would run on
      // and cost (the same free estimate, for a 20 KB text) — so the cost is
      // on screen before the drop, in both modes.
      : (!state.file && !state.submitting && hostedHere ? typicalRunLineHtml() : '')) +
    (hostedHere ? '</div>' : ''),
    // RIGHT — what the form produced. Every one of these self-suppresses when
    // there is nothing to say, so the cell is empty until a run exists.
    renderProgress() +
    renderRemoteProgress() +
    renderRemoteOutcome() +
    renderDuplicate() +
    renderIngestFailure(state.errorMessage, state.errorCode, state.errorDetail) +
    renderResult()
  );
}

/**
 * ── ONE FAILURE THAT IS NOT LIKE THE OTHERS ───────────────────────────────
 *
 * Every ingest failure used to render the same red wall: "Ingest failed" plus
 * whatever sentence came off the wire, and nothing to do about it. That is the
 * right shape for a 503 or a corrupt PDF — there is no action but "try again".
 * It is the WRONG shape for `MODEL_GONE`, where retrying is guaranteed to fail
 * in the same way every time, and the one thing that fixes it is two clicks
 * away on a screen this view can open.
 *
 * DISPATCHED ON THE CODE, never on the message text. A substring match on a
 * sentence is a guard that breaks the day somebody rewords the sentence, and
 * this repo has shipped that shape before (a bare `/\b429\b/` that also matched
 * ingest's own "yielded only 429 characters").
 *
 * PURE and exported-by-position for the suite: takes the message and the code
 * rather than reading `state`, so both arms can be driven offline.
 */
function renderIngestFailure(message, code, detail) {
  if (!message) return '';
  if (code === 'MODEL_GONE') {
    return (
      '<div class="ing-status-block ing-model-gone" data-ingest-error-code="MODEL_GONE">' +
        '<div class="ing-model-gone-head">' +
          icon('alertTriangle', 15) +
          '<b>The build model is gone</b>' +
        '</div>' +
        '<p class="ing-model-gone-body">' + escapeHtml(message) + '</p>' +
        renderErrorDetail(detail) +
        '<p class="ing-model-gone-body">Nothing was written, and retrying will fail the same way ' +
          'until a different model is chosen. Adding sources, Wiki health and Save to wiki all run on that one ' +
          'model, so this is the same fix for all three.</p>' +
        '<div class="ing-model-gone-actions">' +
          '<button type="button" class="btn btn-secondary btn-xs" id="ing-model-gone-settings">' +
            'Open Settings › AI model &amp; keys</button>' +
        '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="ing-status-block">' +
      renderUserError({ error: message, detail: detail || '' }, { title: 'Adding the source failed' }) +
    '</div>'
  );
}

// The single-file counterpart to the batch list's per-row × (renderQueueFileListItem).
// Reported gap: after a pick or drop, there was no way to back out of a
// single-file selection short of picking a different file over it — the
// batch list has had a remove control beside every row since it shipped,
// and the single-file path never got one.
//
// The × REUSES `.ing-queue-file-remove` — the exact class the batch row's
// remove button carries (markup, 20px glyph, hover tint, the 28px hit
// target grown via a transparent ::before in ingest.css) — rather than a
// second, independently-styled lookalike. Two remove buttons that happen to
// agree today is this repo's most reliable way to end up with two that
// silently stop agreeing (the CLAUDE.md two-controls-one-value lesson,
// applied to a button instead of a piece of state).
//
// Withheld entirely while `state.submitting` — an ingest already reading
// this file must not let the user pull it out from under the request,
// matching renderDropZoneHtml's own `disabled: state.submitting` and the
// Ingest button's `btnDisabled`. Once the run finishes, `runIngest` already
// clears `state.file` on success (so this whole block stops rendering), and
// leaves it in place on failure (so the user can remove it and pick again).
function renderSelectedFileHtml(file) {
  const name = escapeHtml(file && file.name != null ? file.name : '');
  const removeBtn = state.submitting
    ? ''
    : '<button type="button" class="ing-queue-file-remove" id="ing-file-remove-btn" ' +
        'title="Remove this file" aria-label="Remove ' + name + '">' + icon('x', 12) + '</button>';
  return (
    '<div class="ing-file-selected">' +
      '<span class="ing-file-name">' + name + '</span>' +
      removeBtn +
    '</div>'
  );
}

/**
 * INGEST versus ADD — the fork this screen has never asked about (P2-7).
 *
 * ── THE SILENT WRONG OUTCOME ────────────────────────────────────────────
 * *Ingest* sends a source through the LLM, writes entity / concept / summary
 * pages, CHARGES for it, and files the original in gitignored `raw/` — the
 * original is never the product. *Add as a project document* keeps a file
 * verbatim, replaces it whole, never transforms it — the original IS the
 * product. This drop zone accepts `.txt`, `.md` and `.pdf` and asks only which
 * domain, so a coding user who drops `architecture.md` here gets the first
 * behaviour when they wanted the second, pays for it, and ends with no
 * verbatim copy anywhere an agent can read.
 *
 * ── WHAT THIS IS, AND WHAT IT IS NOT ────────────────────────────────────
 * ONE POINTER, and deliberately not the fork itself. The full fork — a
 * segmented control in the right column, the estimate and the `.btn-ai` chrome
 * suppressed on the arm that spends nothing, a project picker, N writes — is a
 * work package of its own on this file, which is the app's MONEY surface and
 * the one where the suite pins the cost path hardest. Bolting it onto a
 * release whose tier-0 write routes are still new is how a money screen gets a
 * regression. So this release converts the silent billed wrong outcome into a
 * VISIBLE CHOICE and leaves the choice's other arm one navigation away.
 *
 * ── THE CONDITION ───────────────────────────────────────────────────────
 * Only when a file is chosen AND its name ends `.md` or `.txt`: those are the
 * two extensions tier 0 will keep verbatim (the store's own `SOURCE_EXT_RE`),
 * so on a PDF the pointer would be advice that cannot be taken — a control
 * whose only outcome is a refusal, one tier down (v3.16.1). The extension is
 * read off the NAME, which is all this form has before a read.
 *
 * It is in flow, never folded: the consequence of ignoring it is a charge,
 * and a cost behind a chevron is not a cost that was disclosed.
 *
 * ── ONE DESIGNED CALLOUT (v3.65.2, I2) ──────────────────────────────────
 * The maintainer, on v3.65.1's version (a one-line `.tx-note` with a ghost
 * `btn-xs` beside it): *"'Open Project context' is just floating, not
 * designed as a button, I barely noticed it. This information plus the
 * button should be much better designed."* It is now ONE block across the
 * form's full width: the ⓘ and the sentence on the left, a real SECONDARY
 * button at the ordinary (md) rung on the right, on one row that wraps
 * below ~480px. Its anatomy is not new — it is Wiki health's Quick
 * maintenance empty state (`.dm-quick` + `.dm-quick-empty`: an accent-tint
 * panel, text left, a `btn btn-secondary` right), copied by value into
 * ingest.css because this stylesheet may not name another view's prefix.
 *
 * THE LABEL SAYS WHAT THE PRESS DOES. "Open Project context" named a place;
 * "Add as a project document" names the act the sentence recommends, and the
 * press really does land there: `requestProject` (views/memory.js's existing
 * one-shot request, the same one the Domains page's "Open in Project
 * context" uses) opens THIS domain's own project, whose step ① is Documents.
 * It is still a door and never a second write path — nothing is added until
 * the owner adds it there.
 *
 * `role="note"`: an aside about the control above it, not a live region —
 * it appears on a file choice the user just made, so announcing it again
 * would be noise.
 *
 * Pure over the file, so the suite drives both arms without a DOM.
 */
function verbatimPointerHtml(file) {
  const name = file && file.name != null ? String(file.name) : '';
  if (!/\.(md|txt)$/i.test(name)) return '';
  return (
    '<div class="ing-verbatim-note" role="note">' +
      '<div class="ing-verbatim-text">' + VERBATIM_INFO_GLYPH +
        '<span>Wanted this kept word for word? Add it as a project document instead.</span>' +
      '</div>' +
      '<button type="button" class="btn btn-secondary ing-verbatim-go" id="ing-open-memory">' +
        'Add as a project document</button>' +
    '</div>'
  );
}

/** The circled-i the callout above leads with. A COPY BY VALUE of
 *  shared/text.js's INFO_GLYPH (not exported — that module takes no imports
 *  and exports none of its glyphs) and of views/domains.js's `infoMark`
 *  glyph: same 24-unit viewBox, 1.7 stroke, currentColor, aria-hidden. app.js's
 *  icon() has no `info` entry, and `alertCircle` — what this note used to
 *  carry — reads as a WARNING ("!"), which this is not. */
const VERBATIM_INFO_GLYPH =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';

// Shared by the single-file idle form AND the batch confirm gate — both
// need an identically-behaved drop zone / hidden multi-file input; only
// the surrounding context differs. `multiHint` swaps the helper text to
// mention batching (shown only in the single-file idle state, where a
// user might not know dropping 2+ files does something different).
function renderDropZoneHtml({ disabled, multiHint }) {
  // ── BOTH SENTENCES ARE IN THE MARKUP AT ONCE, AND CSS PICKS ONE ────────
  //
  // Drag-over is a DIFFERENT sentence, not a restyle of the same one: the
  // idle copy tells you what this surface takes, the active copy tells you
  // what letting go will do. Both are one line; nothing reflows the panel.
  //
  // They used to be chosen HERE, off `state.dragActive`, which meant the
  // copy could only change by re-rendering — and re-rendering is what broke
  // drag-and-drop outright in the Mac app (see wireListeners' drag block for
  // the full account: setMain() replaces #view-root's innerHTML, so the very
  // node the pointer is holding a file over was destroyed on the first
  // dragover). Emitting both spans and letting `.ing-drop-zone-active` in
  // ingest.css decide which is visible means the ONLY thing a drag has to
  // change is one class on the zone's root element. Nothing under the cursor
  // is destroyed, replaced, or even mutated — and in particular the
  // `<label for="ing-file-input">` inside `.ing-drop-sub` survives, which an
  // innerHTML swap of that line would not have.
  //
  // `state.dragActive` still decides the ROOT CLASS, so a render that
  // happens for an unrelated reason mid-drag (a write-gate change, a poll)
  // repaints the zone in the state the drag is actually in rather than
  // snapping it back to idle.
  const idleHeadline = multiHint ? 'Drop a source here' : 'Drop more files here';

  // ALLOWED_EXT is the same array pickSingleFile validates against, so this
  // line cannot claim a format the picker would then refuse. Rendered from
  // the constant rather than typed out, for exactly that reason.
  const formats = ALLOWED_EXT
    .map((ext) => '<span class="mono">' + escapeHtml(ext) + '</span>')
    .join(' · ');

  const batchHint = multiHint
    ? '<div class="ing-drop-batch-hint">2 or more files at once starts a batch</div>'
    : '<div class="ing-drop-batch-hint">Dropping more files adds them to the batch you already started</div>';

  return (
    '<div class="ing-drop-zone' + (state.dragActive ? ' ing-drop-zone-active' : '') + '" id="ing-drop-zone"' +
      ' role="button" tabindex="0"' +
      // The accessible name follows the surface. At the confirm gate this
      // control ADDS to a batch that already exists, and announcing it as
      // "choose a file to ingest" there described a different control.
      ' aria-label="' + (multiHint
        ? 'Choose a file to add, or drop one here'
        : 'Choose more files to add to this batch, or drop them here') + '">' +
      '<span class="ing-drop-icon">' + icon('upload', 26) + '</span>' +
      '<div class="ing-drop-headline">' +
        '<span class="ing-drop-idle">' + escapeHtml(idleHeadline) + '</span>' +
        '<span class="ing-drop-hot">Release to add</span>' +
      '</div>' +
      '<div class="ing-drop-sub">' +
        'or <label for="ing-file-input" class="ing-browse-link">browse your files</label>' +
      '</div>' +
      '<div class="ing-drop-formats">Accepts ' + formats + '</div>' +
      batchHint +
      '<input type="file" id="ing-file-input" accept="' + SOURCE_ACCEPT + '" multiple hidden' + (disabled ? ' disabled' : '') + ' />' +
    '</div>'
  );
}

function renderProgress() {
  if (!state.progress) return '';
  const p = state.progress;
  const elapsedNow = p.phaseStartedAt ? formatElapsedMs(Date.now() - p.phaseStartedAt) : '';
  const pct = Number.isFinite(p.pct) ? Math.max(0, Math.min(100, p.pct)) : 0;
  // "Results are specific" (design principle): the terminal label is built
  // by formatIngestDoneLabelHtml from real counts + a byte delta — never
  // the literal word "Done!" — so it already carries its own <span
  // class="ing-num"> around every number. Every OTHER progress label is a
  // plain server-sent phase message (e.g. "AI is analyzing the
  // document…") with no numbers to mark up, so it stays plain escaped text.
  const labelContent = p.labelHtml ? p.labelHtml : escapeHtml(p.label || 'Working…');

  // The bar is gone; the ring takes over its visual role. NOTHING ELSE
  // moves: the pct readout, the elapsed clock (same #ing-elapsed id, still
  // patched by textContent from the interval — see runIngest), the amber
  // retry state and the "this isn't stuck" note are all still here, they
  // have just been rearranged around the ring.
  //
  // Stage/stageProgress come from mapIngestPctToStage and from nothing
  // else. During Planning — one LLM call, no sub-progress, the phase
  // v3.0.17 was reported as hung on — the map returns stageProgress 0, so
  // that segment sits EMPTY while the orbit keeps turning. That is the
  // whole point of the component and must not be "improved".
  const { stage, stageProgress } = mapIngestPctToStage(pct);
  const stageOrdinal = Math.min(stage + 1, INGEST_STAGES.length);

  // ── ONE QUANTITY, ONE NUMBER — THE THREE-FIGURE DEFECT ──────────────────
  // MEASURED: at one instant, on one single-file ingest, this block put THREE
  // disagreeing figures on screen together — a centre counter reading "2/5",
  // a ring reporting aria-valuenow=40, and this sublabel reading
  // "stage 3 of 5 · 15%". Sampled twice, 150 ms apart; not a race — the render
  // is a pure function of `state.progress.pct` and all three were derived from
  // the same 15. They disagreed because they were expressed on THREE DIFFERENT
  // SCALES:
  //
  //   "2/5"          completed stages           (ringCenterText)
  //   40             stage-space, (stage+frac)/n (ringAria, and the ring FILL)
  //   "stage 3 of 5" the IN-FLIGHT stage        (stage + 1, here)
  //   "15%"          the server's RAW pct        (here, unmapped)
  //
  // The last is the root cause. `mapIngestPctToStage` bands the pct axis
  // NON-UNIFORMLY (>=90 -> 4, >=20 -> 3, >=10 -> 2, >=8 -> 1) onto five EQUAL
  // ring segments, so raw pct and stage-space can only ever coincide at 0 and
  // 100. Printing the raw pct beside a ring drawn in stage-space was showing
  // two incompatible axes as if they were one measurement.
  //
  // THE FIX IS A SINGLE DERIVATION, NOT A RECONCILIATION. `stage` and
  // `stageProgress` are the one source of truth; the percentage is now taken
  // from `ringAria` — the SAME function `progressRingHtml` calls to stamp
  // `aria-valuenow`, given the same three fields — so the number a sighted user
  // reads and the number a screen reader announces are one computation, not two
  // that happen to agree. Recomputing `(stage+frac)/n*100` inline here would
  // have been a fourth copy of the arithmetic and is exactly how this started.
  //
  // AND THE STAGE IS STATED ONCE. The ring's centre glyph is suppressed
  // (`center: 'none'` below) because "2/5" is a THIRD framing of the same
  // quantity, and an ambiguous one: `ringCenterText` prints the completed count
  // while a stage sits at frac 0 but the in-flight count once frac > 0, so it
  // means different things at different moments. The sublabel's ordinal is
  // unambiguous (always the running stage, matching the phase name in the label
  // beside it), so that is the one kept. The segments and the orbit still carry
  // the whole visual; nothing about the ring's honesty changes.
  //
  // WHAT IS DELIBERATELY NOT DONE: the ring is NOT made to move more smoothly.
  // v3.9.0's rule stands — a live stage reporting stageProgress 0 shows an EMPTY
  // segment, and Planning (one LLM call, no sub-progress, the phase v3.0.17 was
  // reported as hung on) is exactly that. The figures now agree because they
  // share a derivation, not because motion was invented to make them line up.
  const shownPct = ringAria({ stages: INGEST_STAGES, stage, stageProgress }).valueNow;
  // TWO CLOCKS, EACH NAMED (v3.72.1, truth audit F11). The live figure is
  // the time since the last progress step — it restarts at every "batch N of
  // M" on purpose (a stalled step must LOOK stalled) — so it says "this step".
  // At "finished" the figure is the WHOLE run, from `startedAt`, frozen at
  // `finishedAt`; it was the last phase's few seconds, read as the total.
  // The finished figure carries no #ing-elapsed id, so the 1 s ticker (which
  // writes the phase clock into that id) cannot overwrite it.
  const totalMs = (Number.isFinite(p.startedAt) && Number.isFinite(p.finishedAt)) ? p.finishedAt - p.startedAt : null;
  const sublabelHtml =
    (pct >= 100
      ? 'finished' + (totalMs === null ? '' : ' in <span class="ing-num">' + escapeHtml(formatElapsedMs(totalMs)) + '</span>')
      : 'stage <span class="ing-num">' + stageOrdinal + '</span> of <span class="ing-num">' + INGEST_STAGES.length + '</span>' +
        ' · this step <span class="ing-num" id="ing-elapsed">' + escapeHtml(elapsedNow) + '</span>') +
    ' · <span class="ing-num">' + shownPct + '%</span>';

  return (
    '<div class="ing-progress">' +
      progressRingHtml({
        stages: INGEST_STAGES,
        stage,
        stageProgress,
        size: 48,
        // The stage is stated ONCE, in the sublabel — see the block above.
        // 'auto' would print a centre "2/5" here, a third framing of the same
        // quantity on a scale that matches neither the sublabel's ordinal nor
        // its percentage. `center: 'none'` is the component's own supported
        // option (domains.js:1916, and the queue panel at :2108 below).
        center: 'none',
        // waiting === a retry/backoff sub-event, which re-sends the SAME
        // pct — so the ring correctly does not advance, and amber says why.
        tone: pct >= 100 ? 'ok' : (p.waiting ? 'warn' : 'busy'),
        labelHtml: labelContent,
        sublabelHtml,
        className: 'ing-progress-ring',
      }) +
      '<div class="ing-progress-note">Large documents can take a minute or more per phase — especially planning. The timer keeps ticking while the AI works; it isn’t stuck.</div>' +
    '</div>'
  );
}

// "Results are specific" (design principle, verbatim): never "Done!" —
// `Wrote 7 new pages · updated 4 existing · +6.1 KB`. Built from the same
// `finalData.changes` the change-records panel below already uses, so the
// transient 100%-label and the full result panel can never disagree about
// what happened. Every number is wrapped in its own mono span — the design
// is explicit that numbers are always monospace and always exact, and this
// is prose with numbers embedded in it, not a table cell, so each number
// needs its own span rather than one blanket .mono on the whole line.
function formatIngestDoneLabelHtml(changes) {
  const list = Array.isArray(changes) ? changes : [];
  const created = list.filter((c) => c && c.status === 'created').length;
  const updated = list.filter((c) => c && c.status === 'updated').length;
  const deltaBytes = list.reduce((sum, c) => {
    if (!c) return sum;
    const before = Number.isFinite(c.bytesBefore) ? c.bytesBefore : 0;
    const after = Number.isFinite(c.bytesAfter) ? c.bytesAfter : 0;
    return sum + (after - before);
  }, 0);
  const mono = (n) => '<span class="ing-num">' + n + '</span>';
  const parts = [];
  if (created > 0) parts.push('Wrote ' + mono(created) + ' new ' + (created === 1 ? 'page' : 'pages'));
  if (updated > 0) parts.push('updated ' + mono(updated) + ' existing');
  if (!parts.length) parts.push('No pages changed');
  const deltaLabel = formatByteDeltaLabel(deltaBytes);
  if (deltaLabel) parts.push(mono(deltaLabel));
  return parts.join(' · ');
}

// +6.1 KB / −340 B / null (omitted entirely) when the byte total is
// genuinely unchanged — e.g. a re-ingest of byte-identical content — since
// "+0 B" reads as a claim that something happened when nothing did.
function formatByteDeltaLabel(n) {
  return fmtSizeDelta(n);
}

/**
 * The REATTACHED progress view: a run this mount is not watching, painted
 * from what the server remembers.
 *
 * Uses the SAME ring, the SAME stage map and the SAME elapsed format as the
 * live path — deliberately, because a user who navigates away and back is
 * looking at one ingest, not two, and a second visual vocabulary for it would
 * be a worse answer than the generic amber note it replaces. What differs is
 * only where the numbers come from (a poll rather than an SSE stream) and the
 * clock's anchor (`remotePhaseStartedAtLocal`, converted once per fetch).
 *
 * The file name is here and the old note had none: "an ingest is running" is
 * not the question a returning user has. "Is THIS article in?" is.
 */
function renderRemoteProgress() {
  if (!isRemoteIngestRunning()) return '';
  const r = state.remote;
  const pct = Number.isFinite(r.pct) ? Math.max(0, Math.min(100, r.pct)) : 0;
  const { stage, stageProgress } = mapIngestPctToStage(pct);
  const stageOrdinal = Math.min(stage + 1, INGEST_STAGES.length);
  const elapsedNow = state.remotePhaseStartedAtLocal != null
    ? formatElapsedMs(Date.now() - state.remotePhaseStartedAtLocal)
    : '';
  // ONE quantity, ONE number — the shownPct comes from ringAria, the same
  // function progressRingHtml calls to stamp aria-valuenow, exactly as the
  // live path does. Recomputing it here would be a second copy of the
  // arithmetic and is precisely how the three-figure defect started.
  const shownPct = ringAria({ stages: INGEST_STAGES, stage, stageProgress }).valueNow;
  const sublabelHtml =
    'stage <span class="ing-num">' + stageOrdinal + '</span> of <span class="ing-num">' + INGEST_STAGES.length + '</span>' +
    // The server's phase clock, like the live path's: "this step" (F11).
    ' · this step <span class="ing-num" id="ing-remote-elapsed">' + escapeHtml(elapsedNow) + '</span>' +
    ' · <span class="ing-num">' + shownPct + '%</span>';

  return (
    '<div class="ing-status-block">' +
      renderStatus({
        state: 'attention',
        title: 'A source is already being added in this domain',
        detail: 'Started here or in another tab. It keeps running whether or not this view is open — ' +
                'the result will appear below when it finishes.',
      }) +
    '</div>' +
    '<div class="ing-progress ing-progress-remote">' +
      (r.filename
        ? '<div class="ing-remote-file">Adding <strong class="ing-name">' + escapeHtml(r.filename) + '</strong> into <span class="ing-name">' + escapeHtml(r.domain) + '</span></div>'
        : '') +
      progressRingHtml({
        stages: INGEST_STAGES,
        stage,
        stageProgress,
        size: 48,
        center: 'none',
        // waiting === a retry/backoff sub-event, which re-sends the SAME pct —
        // so the ring correctly does not advance, and amber says why.
        tone: r.waiting ? 'warn' : 'busy',
        labelHtml: escapeHtml(r.message || 'Working…'),
        sublabelHtml,
        className: 'ing-progress-ring',
      }) +
      '<div class="ing-progress-note">Large documents can take a minute or more per phase — especially planning. The timer keeps ticking while the AI works; it isn’t stuck.</div>' +
    '</div>'
  );
}

/**
 * One line saying an ingest finished somewhere ELSE, with a control that takes
 * you there.
 *
 * ── WHY A LINE AND NOT ONLY A MARKER ────────────────────────────────────
 * The sidebar marker (see renderSidebar) is AMBIENT — it is true, it is
 * complete, and it is entirely dependent on the user happening to look left.
 * The complaint being answered is that NOTHING TOLD HIM. A marker he may not
 * look at is an improvement on silence; it is not an answer to it. This line
 * sits in the pane he is already reading, in the same column as the form he
 * just used, and names the domain in words.
 *
 * ── WHY THIS DOES NOT ADOPT THE DOMAIN ──────────────────────────────────
 * The obvious move — do what `adoptDestination` does, but for settled records
 * — was considered and REJECTED, and the reasoning is worth keeping because it
 * is not obvious. A terminal record lives for `TERMINAL_TTL_MS` (30 minutes,
 * `src/brain/ingest-activity.js`). Adoption fires once per mount, so within
 * that half hour EVERY visit to Ingest would yank the destination onto a run
 * that has already finished — including the visit where the user came to
 * ingest something else, into the domain the picker is already showing. The
 * running case does not have that problem: a running record means work is
 * happening NOW, and it ends when the work ends.
 *
 * So this OFFERS the move instead of making it. One click, the user's choice,
 * and `selectDomain` then does what it always does.
 *
 * ── CHOOSING AMONG SEVERAL, AND WHY NOTHING BECOMES UNREACHABLE ─────────
 * The maintainer genuinely ran two concurrent ingests, so "the finished one" is
 * under-specified. The line names the record with the LATEST `finishedAt`
 * (ties on domain ascending — see settledActivityRecords for why that ordering
 * is total and stable), and states how many others there are.
 *
 * That is safe ONLY because the sidebar marks every one of them. The line is a
 * rotating pointer over a set that is fully enumerated elsewhere: dismiss the
 * named one and the next takes its place, select it and its own panel opens.
 * A line that named one record while the others were invisible would be this
 * defect with a smaller blast radius, not a fix for it.
 *
 * ── DISMISSAL ──────────────────────────────────────────────────────────
 * The same per-viewer acknowledgement the outcome panel writes
 * (`ackActivityId`) — ONE store, so dismissing here also clears the sidebar
 * marker, and dismissing in the panel also clears this line. There is
 * deliberately no second dismissal state to keep in step.
 *
 * Dismiss is offered rather than forcing a visit, because the alternative is a
 * notice that can only be silenced by navigating somewhere the user may not
 * care about — a notice you cannot put down is the opposite failure to the one
 * being fixed.
 */
function renderSettledElsewhere() {
  const pending = settledElsewhere();
  if (!pending.length) return '';
  const top = pending[0];
  const others = pending.length - 1;
  const failed = top.status === 'error';

  const label = state.domains.find((d) => d && d.slug === top.domain);
  const shown = (label && label.displayName) || top.domain;

  return (
    '<div class="ing-settled-elsewhere' + (failed ? ' failed' : '') + '" role="status">' +
      '<span class="ing-settled-elsewhere-text">' +
        (failed ? 'Adding a source failed in ' : 'A source was added in ') +
        '<strong>' + escapeHtml(shown) + '</strong>' +
        (top.filename ? ' · <span class="ing-name">' + escapeHtml(top.filename) + '</span>' : '') +
        (others > 0
          ? ' <span class="ing-settled-elsewhere-more">and ' + others +
            ' more ' + (others === 1 ? 'domain' : 'domains') + '</span>'
          : '') +
      '</span>' +
      '<span class="ing-settled-elsewhere-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-settled-show="' +
          escapeHtml(top.domain) + '">Show me</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-settled-dismiss="' +
          escapeHtml(top.id) + '">Dismiss</button>' +
      '</span>' +
    '</div>'
  );
}

/**
 * The RESTORED outcome: an ingest that finished while nobody was watching.
 *
 * This is the half of the report that had nothing at all — "the process ended,
 * but there's basically no way I can know if this article was ingested or not."
 * Dismiss is per-viewer and client-side (see ackActivityId), so a second tab
 * still gets told.
 *
 * Covers the SELECTED domain only, deliberately — `renderSettledElsewhere`
 * handles every other domain by pointing back at this panel rather than
 * duplicating it.
 */
function renderRemoteOutcome() {
  const r = pendingRemoteOutcome();
  if (!r) return '';

  const header =
    '<div class="ing-remote-outcome-head">' +
      '<span class="ing-remote-outcome-when">Finished while you were away' +
        (r.filename ? ' · <span class="ing-name">' + escapeHtml(r.filename) + '</span>' : '') +
      '</span>' +
      '<button type="button" class="btn btn-ghost btn-xs" id="ing-remote-dismiss">Dismiss</button>' +
    '</div>';

  if (r.status === 'error') {
    return (
      '<div class="ing-remote-outcome">' + header +
        '<div class="ing-status-block">' +
          // v3.99.2: the activity record carries the raw text; it becomes the
          // plain sentence, with the raw text below it for support.
          renderUserError(r.error || 'Adding the source did not complete.', { title: 'Adding the source failed' }) +
        '</div>' +
      '</div>'
    );
  }

  // Same builder as the live panel — see renderResultBodyHtml.
  return (
    '<div class="ing-remote-outcome">' + header +
      renderResultBodyHtml(r.result || {}, state.remoteResultExpanded, 'ing-remote-unchanged-toggle') +
    '</div>'
  );
}

function duplicateText(dup) {
  return '<strong>' + escapeHtml(dup.filename) + '</strong> has already been added to this domain. ' +
    escapeHtml(duplicateCopy(dup.plan).sentence);
}

function renderDuplicate() {
  if (!state.duplicate) return '';
  const dupCopy = duplicateCopy(state.duplicate.plan);
  return (
    '<div class="ing-duplicate">' +
      icon('alertTriangle', 15) +
      '<div class="ing-duplicate-body">' +
        duplicateText(state.duplicate) +
        '<div class="ing-duplicate-actions">' +
          (dupCopy.action
            ? '<button type="button" class="btn btn-secondary btn-xs" id="ing-dup-overwrite">' + escapeHtml(dupCopy.action) + '</button>'
            : '') +
          '<button type="button" class="btn btn-ghost btn-xs" id="ing-dup-cancel">' + (dupCopy.action ? 'Cancel' : 'OK') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

function renderResult() {
  if (!state.result) return '';
  return renderResultBodyHtml(state.result, state.result.unchangedExpanded, 'ing-unchanged-toggle');
}

/**
 * The outcome panel's markup, from a result-shaped object.
 *
 * Factored out so the LIVE result (this mount watched the ingest finish) and
 * the RESTORED one (the server remembered it while nobody was watching) are
 * ONE builder rather than two. They describe the same event, and two
 * hand-maintained copies of one panel is this repo's named drift shape — the
 * copies agree right up until one of them is edited.
 *
 * The restored record carries `changesTotal` / `warningsTotal` alongside the
 * (capped) arrays. Where they disagree the panel SAYS SO rather than silently
 * rendering the shorter list: counts derived from a quietly-shortened array
 * under-state the user's own ingest, which is the dishonest direction.
 */
function renderResultBodyHtml(r, unchangedExpanded, toggleId) {
  const titlePrefix = r.wasOverwrite ? 'Added again:' : 'Added:';
  const warningsHtml = renderWarningsHtml(r.warnings);
  const changesHtml = renderChangeRecordsHtml(r.changes, titlePrefix + ' ' + (r.title || ''), unchangedExpanded, toggleId);
  const fallbackHtml = (!r.changes || !r.changes.length)
    ? '<ul class="ing-change-list-flat">' + (r.pagesWritten || []).map((p) => '<li class="ing-name">' + escapeHtml(p) + '</li>').join('') + '</ul>'
    : '';
  // AFTER THE RUN (v3.67.0): "Ran on <model> · N in / M out · $x" — the
  // single-file path's first dollar figure. When it is there it carries the
  // model and the in/out totals, so the token readout under it keeps only
  // what the line does not say (calls, and the cache split); without it the
  // readout is exactly what it was.
  const spentHtml = renderSpent(r.spent, r.estimate ? { estimate: r.estimate } : undefined);
  const tokenHtml = formatTokenUsageHtml(r.tokenUsage, { spentShown: !!spentHtml });
  const shownChanges = Array.isArray(r.changes) ? r.changes.length : 0;
  const truncNote = (Number.isFinite(r.changesTotal) && r.changesTotal > shownChanges)
    ? '<div class="ing-change-empty">Showing <span class="ing-num">' + shownChanges +
      '</span> of <span class="ing-num">' + r.changesTotal + '</span> changed pages — the rest were not kept in this summary.</div>'
    : '';
  return (
    '<div class="ing-result">' +
      warningsHtml +
      (r.changes && r.changes.length ? changesHtml : ('<h3 class="ing-result-title">' + escapeHtml(titlePrefix + ' ' + (r.title || '')) + '</h3>' + fallbackHtml)) +
      truncNote +
      renderNewPagesLine(r.newPagesToCompare) +
      spentHtml +
      tokenHtml +
    '</div>'
  );
}

/**
 * The one line that asks about new pages, after the fact. It names what the app knows
 * (their NAMES are close to other pages), not that anything is a duplicate, and it
 * asks for nothing: no question, no cost, and nothing until the user presses Compare.
 * Nothing to compare, no line. Its link is bound in the view's listener pass.
 */
function renderNewPagesLine(c) {
  const n = c && Number.isFinite(c.comparable) ? c.comparable : 0;
  if (n <= 0) return '';
  const total = Number.isFinite(c.newPages) && c.newPages > n ? c.newPages : n;
  const count = '<span class="ing-num">' + n + '</span>' +
    (total > n ? ' of <span class="ing-num">' + total + '</span> new pages ' : (n === 1 ? ' new page ' : ' new pages '));
  return '<div class="ing-new-pages-line">' + count + (n === 1 ? 'has a name' : 'have names') +
    ' close to other pages. Compare ' + (n === 1 ? 'it' : 'them') + ' under ' +
    '<button type="button" class="ing-browse-link" data-ing-wiki-health>Wiki health</button>.</div>';
}

/**
 * Bring the domain page's Wiki health section into view. On the full-page host there
 * is no such section on screen, so it goes to the Domains page instead.
 */
function goToWikiHealth() {
  const el = document.querySelector('.dm-health');
  if (!el || typeof el.scrollIntoView !== 'function') { navigate('domains'); return; }
  let reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { reduce = false; }
  el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}

// ── Change records (ported from src/public/app.js's renderChangeRecords —
//    same field contract, same created/updated/unchanged split with
//    unchanged collapsed by default; rebuilt as a pure string+toggle-state
//    function to match this shell's render-from-state convention instead
//    of app.js's DOM-mutation-in-place one). ─────────────────────────────

function formatBytesLocal(n) {
  return n == null ? '' : (fmtSize(n) || '');
}

// `toggleId` defaults to the live path's original literal, so that call site
// is byte-unchanged. The RESTORED result (see renderRemoteOutcome) needs its
// own id because it has its own fold state — two controls sharing one id is
// invalid HTML and, worse, would make a click on either flip whichever one
// getElementById happened to find first.
function renderChangeRecordsHtml(changes, title, unchangedExpanded, toggleId = 'ing-unchanged-toggle') {
  const created = changes.filter((c) => c.status === 'created');
  const updated = changes.filter((c) => c.status === 'updated');
  const unchanged = changes.filter((c) => c.status === 'unchanged');

  const formatRecord = (c) => {
    let detail = '';
    if (c.status === 'updated' && c.bulletsAdded > 0) {
      const sections = c.sectionsChanged && c.sectionsChanged.length
        ? ' in ' + c.sectionsChanged.map(escapeHtml).join(', ')
        : '';
      detail = '<span class="ing-change-detail">+<span class="ing-num">' + c.bulletsAdded + '</span> bullet' + (c.bulletsAdded === 1 ? '' : 's') + sections + '</span>';
    } else if (c.status === 'created') {
      detail = '<span class="ing-change-detail">' + formatBytesLocal(c.bytesAfter) + '</span>';
    } else if (c.status === 'updated') {
      detail = '<span class="ing-change-detail">' + formatBytesLocal(c.bytesBefore) + ' → ' + formatBytesLocal(c.bytesAfter) + '</span>';
    }
    return '<li><span class="ing-change-path">' + escapeHtml(c.canonPath) + '</span>' + detail + '</li>';
  };

  const headerRow = title ? '<h3 class="ing-change-title">' + escapeHtml(title) + '</h3>' : '';

  // No-emoji-in-the-chrome: the design's restraint section rules out ✨/✏️
  // here — replaced with the shell's own icon() (hand-drawn Lucide-style
  // strokes), not a sparkle: this is a data label reporting a past result,
  // not a control that spends API tokens, and the design reserves sparkles
  // for the latter only. `plus` reads as "new"; a page count is a number,
  // so it carries the mono treatment ("Numbers are always monospace and
  // always exact").
  const createdBlock = created.length ? (
    '<div class="ing-change-section ing-change-created">' +
      '<div class="ing-change-header">' + icon('plus', 13) + ' <span class="ing-num">' + created.length + '</span> new ' + (created.length === 1 ? 'page' : 'pages') + '</div>' +
      '<ul class="ing-change-list">' + created.map(formatRecord).join('') + '</ul>' +
    '</div>'
  ) : '';

  const updatedBlock = updated.length ? (
    '<div class="ing-change-section ing-change-updated">' +
      '<div class="ing-change-header">' + icon('activity', 13) + ' <span class="ing-num">' + updated.length + '</span> ' + (updated.length === 1 ? 'page' : 'pages') + ' updated</div>' +
      '<ul class="ing-change-list">' + updated.map(formatRecord).join('') + '</ul>' +
    '</div>'
  ) : '';

  const unchangedBlock = unchanged.length ? (
    '<div class="ing-change-section">' +
      '<button type="button" class="ing-change-toggle" id="' + toggleId + '">' +
        (unchangedExpanded ? 'Hide ' : 'Show ') + '<span class="ing-num">' + unchanged.length + '</span> unchanged ' + (unchanged.length === 1 ? 'page' : 'pages') +
      '</button>' +
      (unchangedExpanded ? '<ul class="ing-change-list">' + unchanged.map(formatRecord).join('') + '</ul>' : '') +
    '</div>'
  ) : '';

  const emptyBlock = (!created.length && !updated.length)
    ? '<div class="ing-change-empty">No changes — every page was already up to date.</div>'
    : '';

  return (
    '<div class="ing-change-summary">' +
      headerRow + createdBlock + updatedBlock + emptyBlock + unchangedBlock +
    '</div>'
  );
}

// v3.0.1-beta.12+ classifier, ported verbatim from src/public/app.js's
// classifyIngestEntry — SAME trigger strings, SAME bucket semantics (see
// that file's own comment for why: most "warnings" are safeguard
// SUCCESSES, not problems). Colors are re-pointed at this shell's
// theme-aware CSS custom properties instead of app.js's hardcoded hex —
// the shipping app is dark-only so a literal hex is safe there; this shell
// supports light + dark, so a literal hex would be wrong in one of them.
// If ingest.js's warning wording ever changes, update BOTH this copy and
// app.js's — see scripts/test-ingest-prompt-slimming.js's note about the
// "briefer than the rest" phrase for why that specific trigger is fragile.
function classifyIngestEntry(w) {
  const lc = String(w || '').toLowerCase();
  if (lc.includes('injected the trunk page') ||
      lc.includes('hub linkification') ||
      lc.includes('injected entities/') ||
      lc.includes('injected the canonical summary') ||
      lc.includes('redirected to canonical') ||
      lc.includes('redirected; bullets will merge') ||
      lc.includes('dropping') && lc.includes('content will merge')) {
    return { kind: 'fixed', iconName: 'checkAlt', color: 'var(--success-text)', label: 'Auto-fixed' };
  }
  if (lc.includes('keeping both') ||
      lc.includes('did not follow the summary layout') ||
      lc.includes("don't resolve") ||
      lc.includes('do not resolve') ||
      lc.includes('stub page') ||
      lc.includes('briefer than the rest')) {
    return { kind: 'review', iconName: 'alertCircle', color: 'var(--attention-text)', label: 'For review' };
  }
  if (lc.includes('truncated to')) {
    return { kind: 'attention', iconName: 'alertTriangle', color: 'var(--danger-text)', label: 'Attention' };
  }
  return { kind: 'info', iconName: 'dotRing', color: 'var(--accent-text)', label: 'Info' };
}

function renderWarningsHtml(warnings) {
  if (!Array.isArray(warnings) || !warnings.length) return '';

  const buckets = { fixed: 0, review: 0, attention: 0, info: 0 };
  const classified = warnings.map((w) => {
    const c = classifyIngestEntry(w);
    buckets[c.kind] += 1;
    return { msg: w, ...c };
  });

  // No-emoji-in-the-chrome: the four buckets stay distinguishable by
  // BOTH colour AND a distinct icon() SHAPE (check / circle / triangle /
  // ring — rising visual weight matches rising severity), not by emoji.
  // Deliberately NOT flattened to one shared treatment — most of these are
  // safeguard SUCCESSES, not problems, and losing the distinction is what
  // made the panel read as alarming to real users (see the file's own
  // classifyIngestEntry comment). Counts are numbers, so they carry mono.
  const summaryParts = [];
  if (buckets.fixed) summaryParts.push('<span style="color:var(--success-text)"><span class="ing-num">' + buckets.fixed + '</span> auto-fixed</span>');
  if (buckets.review) summaryParts.push('<span style="color:var(--attention-text)"><span class="ing-num">' + buckets.review + '</span> for review</span>');
  if (buckets.attention) summaryParts.push('<span style="color:var(--danger-text)"><span class="ing-num">' + buckets.attention + '</span> attention</span>');
  if (buckets.info) summaryParts.push('<span style="color:var(--accent-text)"><span class="ing-num">' + buckets.info + '</span> info</span>');
  const summaryLine = summaryParts.join(' · ');

  const items = classified.map((c) => (
    '<li><span class="ing-warn-icon" style="color:' + c.color + '">' + icon(c.iconName, 12) + '</span> <span style="color:' + c.color + ';font-weight:600">' + c.label + ':</span> ' + escapeHtml(c.msg) + '</li>'
  )).join('');

  const bucketClass = buckets.attention ? 'ing-warnings-attention'
    : buckets.review ? 'ing-warnings-review'
    : buckets.fixed ? 'ing-warnings-fixed'
    : 'ing-warnings-info';

  return (
    '<div class="ing-warnings ' + bucketClass + '">' +
      '<strong>Source added — <span class="ing-num">' + warnings.length + '</span> note' + (warnings.length === 1 ? '' : 's') + '</strong>' +
      (summaryLine ? '<div class="ing-warnings-summary">' + summaryLine + '</div>' : '') +
      '<ul class="ing-warnings-list">' + items + '</ul>' +
    '</div>'
  );
}

// Ported from src/public/app.js's formatTokenUsage — same defensive
// per-field contract (every field individually optional; renders nothing,
// never NaN/undefined text, on an absent/partial/empty payload).
//
// `opts.spentShown` (v3.67.0): the run line above already names the model and
// the in/out totals, so they are not printed a second time — and not in a
// second format, since the line's "in" counts cached tokens and this one does
// not. Calls and the cache split stay: the line says neither.
function formatTokenUsageHtml(u, opts) {
  if (!u || typeof u !== 'object') return '';
  const spentShown = !!(opts && opts.spentShown);
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const calls = isNum(u.calls) ? u.calls : null;
  const inputTokens = isNum(u.inputTokens) ? u.inputTokens : null;
  const outputTokens = isNum(u.outputTokens) ? u.outputTokens : null;
  const cachedReadTokens = isNum(u.cachedReadTokens) ? u.cachedReadTokens : 0;
  const cacheWriteTokens = isNum(u.cacheWriteTokens) ? u.cacheWriteTokens : 0;
  const provider = typeof u.provider === 'string' && u.provider ? u.provider : null;
  const model = typeof u.model === 'string' && u.model ? u.model : null;

  if (calls == null && inputTokens == null && outputTokens == null && !provider && !model) return '';

  const parts = [];
  if ((provider || model) && !spentShown) {
    const label = [provider, model].filter(Boolean).join(' · ');
    parts.push('<span class="ing-token-model">' + escapeHtml(label) + '</span>');
  }
  if (calls != null) parts.push('<span>' + calls + ' call' + (calls === 1 ? '' : 's') + '</span>');
  if ((inputTokens != null || outputTokens != null) && !spentShown) {
    const inStr = inputTokens != null ? inputTokens.toLocaleString() : '—';
    const outStr = outputTokens != null ? outputTokens.toLocaleString() : '—';
    parts.push('<span>' + inStr + ' in / ' + outStr + ' out</span>');
  }
  if (cachedReadTokens > 0 || cacheWriteTokens > 0) {
    const bits = [];
    if (cachedReadTokens > 0) bits.push(cachedReadTokens.toLocaleString() + ' cached read');
    if (cacheWriteTokens > 0) bits.push(cacheWriteTokens.toLocaleString() + ' cache write');
    parts.push('<span class="ing-token-cache">' + bits.join(' · ') + '</span>');
  }
  if (!parts.length) return '';
  return '<div class="ing-token-usage">' + parts.join('') + '</div>';
}

function formatElapsedMs(ms) {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSec = Math.floor(safeMs / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? (m + 'm ' + s + 's') : (s + 's');
}

// ── Listeners ─────────────────────────────────────────────────────────────
// Entered synchronously by real click/input/drop events — reading
// myMountToken fresh inside each handler body is safe (see sync.js's
// file-header comment for why: nothing can re-mount between a real user
// event firing and the very next line of JS running).

/**
 * The ONE writer of `state.dragActive`, and the only thing a live drag is
 * allowed to change on screen.
 *
 * It paints the LIVE node — `classList.toggle` on the zone's root — instead
 * of calling render(). That is the whole fix for the reported "drag and drop
 * does nothing" defect; wireListeners' drag block carries the full account of
 * why a render mid-drag destroys the drop target. Everything else the drag
 * state affects (the headline swap, the hidden "browse your files" line) is
 * expressed in ingest.css off this one class, so there is nothing else to
 * update and no child node to replace.
 *
 * The equality guard stays — not to make a render rare, but because
 * `dragover` fires dozens of times a second and there is no reason to touch
 * the DOM on frames where nothing changed.
 *
 * Looks the zone up by id rather than closing over a node: this is called
 * from the document-level guards and from handleSelectedFiles as well as
 * from the zone's own listeners, and in the queue-panel state there is no
 * zone at all — the state flag is still worth keeping straight so the next
 * render of a zone starts from the truth.
 */
function setDragActive(next) {
  const on = !!next;
  if (state.dragActive === on) return;
  state.dragActive = on;
  const zone = document.getElementById('ing-drop-zone');
  if (zone) zone.classList.toggle('ing-drop-zone-active', on);
  // THE ONE BUSY TRANSITION NO RENDER CAN CARRY. This function exists
  // precisely so a drag mutates one class instead of re-rendering, so the
  // host would never hear about the state that matters most to it — the one
  // where a repaint destroys the node under the cursor — if the notify were
  // left to render().
  notifyHostBusy();
}

/**
 * Does this drag carry FILES (as opposed to a text selection, a link being
 * dragged inside the app, or an editor's own drag)?
 *
 * `dataTransfer.types` is a DOMStringList in older engines and a frozen array
 * in current ones; both answer to Array.from. Reading `.files` here would be
 * useless — it is deliberately empty until `drop` — so the type list is the
 * only signal available during dragenter/dragover, which is exactly when the
 * document-level guard has to decide whether to intervene.
 */
function dragCarriesFiles(e) {
  const dt = e && e.dataTransfer;
  if (!dt) return false;
  let types = [];
  try { types = Array.from(dt.types || []); } catch { return false; }
  return types.indexOf('Files') !== -1;
}

/**
 * Document-level drag guards, installed ONCE per mount (onEnter) and removed
 * in the teardown — never from wireListeners, which runs on every render.
 *
 * TWO jobs, and the second is the one that matters most:
 *
 *  1. A file dropped anywhere in the Ingest view — the sidebar, the header,
 *     the gap beside the zone — is treated as a drop on the zone, provided a
 *     zone is actually on screen. Aiming a file at a 168px target is the
 *     kind of precision a desktop app should not ask for, and the answer to
 *     "did I hit it?" should never be "the app went blank".
 *
 *  2. A file dropped anywhere at all is REFUSED rather than left to the
 *     browser. The default action for a file dropped on a page is to
 *     navigate to it: in Electron that takes the window off the app with no
 *     error and no way back except relaunching. That is a hazard on EVERY
 *     view, not just this one — but this view is the only place a user has
 *     any reason to be dragging a file, so this is where it is closed, and
 *     desktop/main.js's will-navigate guard is the layer that covers the
 *     rest.
 *
 * Deliberately scoped to drags that carry files: a text selection dragged
 * inside a textarea must keep working, so a non-file drag is not touched.
 */
function installDocumentDragGuards(mountToken) {
  if (typeof document === 'undefined') return null;

  const overGuard = (e) => {
    if (!isCurrentMount(mountToken)) return;
    if (!dragCarriesFiles(e)) return;
    // Refusing the default is what stops the navigation, so it happens for
    // every file drag over this view whether or not a zone is on screen.
    e.preventDefault();
    try { if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; } catch { /* not settable here */ }
  };

  const dropGuard = (e) => {
    if (!isCurrentMount(mountToken)) return;
    if (!dragCarriesFiles(e)) return;
    e.preventDefault();
    setDragActive(false);
    // ── THE TWO HALVES OF THIS GUARD ARE SCOPED DIFFERENTLY IN SECTION MODE ──
    //
    // The REFUSAL half is everything above this line, and it stays
    // document-wide in BOTH modes. That is the v3.46.0 Mac-app fix (paired
    // with desktop/main.js's will-navigate guard): the browser's default for a
    // file dropped on a page is to NAVIGATE to it, which in Electron takes the
    // window off the app with no error and no way back. A file dropped over
    // WIKI HEALTH must still be refused.
    //
    // The CONVENIENCE half is everything below, and on the domain page it
    // belongs to the ADD SOURCES section alone. "A drop anywhere in the view
    // counts as a drop on the zone" was written when the view WAS the page;
    // inside a six-section page it would mean a file released over PROJECTS
    // silently entered a batch, and "you dropped outside the zone" would fire
    // for a drop the user aimed at something else entirely.
    if (hostCtx && !dropLandedInHost(e.target)) return;
    // Inside the zone the zone's own listener has already handled it — this
    // handler sees the same event on the way up. Doing the work twice would
    // add every dropped file to the batch twice.
    const zone = document.getElementById('ing-drop-zone');
    if (zone && e.target && typeof e.target.closest === 'function' && e.target.closest('#ing-drop-zone')) return;
    // No zone on screen (a batch is live or terminal-undismissed, or the
    // domain list failed to load) — the drop is not ACTED on. Silently
    // mutating a running batch's file list from a stray drop would be worse
    // than ignoring it, and the navigation is refused either way. But it is
    // not swallowed SILENTLY: a batch panel says so, because a user who has
    // just dragged three files onto the app is owed an answer.
    if (!zone) {
      if (state.queueJob && !state.queueDropIgnored) {
        state.queueDropIgnored = true;
        render(mountToken);
      }
      return;
    }
    handleSelectedFiles(mountToken, e.dataTransfer && e.dataTransfer.files);
  };

  // A drag that ends outside the window — released over Finder, or
  // cancelled with Escape — fires no dragleave at the zone in every engine.
  // Without this the zone can be left reading "Release to add" over a drag
  // that is already over.
  const endGuard = () => { if (isCurrentMount(mountToken)) setDragActive(false); };

  document.addEventListener('dragenter', overGuard);
  document.addEventListener('dragover', overGuard);
  document.addEventListener('drop', dropGuard);
  document.addEventListener('dragend', endGuard);
  if (typeof window !== 'undefined') window.addEventListener('blur', endGuard);

  return () => {
    document.removeEventListener('dragenter', overGuard);
    document.removeEventListener('dragover', overGuard);
    document.removeEventListener('drop', dropGuard);
    document.removeEventListener('dragend', endGuard);
    if (typeof window !== 'undefined') window.removeEventListener('blur', endGuard);
  };
}

function wireListeners() {
  // The domain picker. Hydrated from the SAME builder the markup came from
  // (domainListboxCfg), so the mounted control and the rendered one cannot
  // describe different options.
  //
  // No `disabled` is passed here, deliberately: the flag only ever affects
  // the RENDERED markup, and mountListbox reads the live `button.disabled`
  // off the DOM. A disabled <button> refuses the click at the platform
  // level — there is no CSS-only lookalike that still fires a handler
  // mid-write, which is the failure a hand-rolled menu invites.
  //
  // onChange routes through selectDomain — the single writer of state.domain,
  // shared with the sidebar's destination rows so the two controls cannot
  // drift. The re-estimate-at-the-confirm-gate behaviour ported from
  // src/public/app.js lives in there; see its comment.
  mountListbox(domainListboxCfg());

  const dropZone = document.getElementById('ing-drop-zone');
  const fileInput = document.getElementById('ing-file-input');
  if (dropZone) {
    // ── THE DROP TARGET MUST SURVIVE THE WHOLE DRAG SESSION ─────────────
    //
    // THE DEFECT (reported from the Mac app: "dragging files from Finder
    // onto the drop zone does nothing", while Choose files worked for one
    // file and for many). `dragover` fires CONTINUOUSLY while a file is held
    // over the zone. The first one called setDragActive(true), which called
    // render() — and render() goes renderMain -> setMain, which replaces
    // #view-root's innerHTML wholesale. So the element the pointer was
    // holding a file over was DESTROYED by the drag's own first event, and
    // rebuilt as a different node.
    //
    // The old comment here knew the shape of the hazard ("repainting the
    // very element the pointer is over ... is how a drag gets dropped on
    // the floor") and then answered it with a guard that only stops the
    // repaint from happening MANY times. Once is enough to break it. Worse,
    // it made the destruction self-sustaining: Chromium dispatches
    // `dragleave` at the old target when the drag target changes, that
    // listener flipped the flag back to false and rendered AGAIN, and the
    // next dragover flipped it true and rendered a third time. Every frame
    // of the drag replaced the node under the cursor, so the `drop` never
    // landed on an attached element and the browser fell through to its
    // default action — which, for a file dropped on a page, is to NAVIGATE
    // to it. In a browser tab that shows the file; in Electron it silently
    // takes the window off the app (hence "nothing happens").
    // desktop/main.js now refuses that navigation as well — belt and
    // braces, and see its will-navigate comment for why both halves exist.
    //
    // THE RULE, therefore: while a drag is in progress this view MUTATES,
    // it never re-renders. setDragActive toggles ONE class on the live zone
    // (the copy swap is CSS — see renderDropZoneHtml and ingest.css), and
    // nothing else in the subtree is touched.
    //
    // `dragenter` is registered and preventDefault'd rather than left out.
    // The HTML drag-and-drop model determines the current target element
    // from whether `dragenter` was cancelled; browsers are more forgiving
    // than the spec and usually accept a dragover-only zone, but a target
    // that answers only half the handshake is relying on that forgiveness,
    // and it costs one line not to. `dropEffect = 'copy'` is what makes the
    // OS draw a copy cursor instead of the "no entry" badge, which is the
    // feedback a user reads BEFORE letting go.
    //
    // Both handlers are gated on dragCarriesFiles(e) — the same check the
    // document-level drag guards (below in this file) use. Without it, a
    // drag with no files at all (a text selection, a link, an editor's own
    // drag — `dataTransfer.types` has no 'Files' entry) still activated the
    // zone: `dragenter`/`dragover` fire regardless of payload, so
    // accept()/setDragActive(true) ran unconditionally, cancelling a plain
    // text drag and flipping the zone to "Release to add" over a drag it can
    // never turn into a file. A non-file drag now falls through untouched —
    // no preventDefault, no dropEffect, no active state — leaving the
    // browser's own default handling (e.g. a text drop into a focused field)
    // intact. `drop` keeps handling every payload unconditionally:
    // handleSelectedFiles already treats an empty/absent FileList as "nothing
    // usable" (see §7's "carrying nothing" case), so gating it here would
    // only duplicate that check for no benefit.
    const accept = (e) => {
      e.preventDefault();
      // Read-only in some drag phases in some engines; never worth throwing.
      try { if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; } catch { /* not settable here */ }
    };
    dropZone.addEventListener('dragenter', (e) => {
      if (!dragCarriesFiles(e)) return;
      accept(e); setDragActive(true);
    });
    dropZone.addEventListener('dragover', (e) => {
      if (!dragCarriesFiles(e)) return;
      accept(e); setDragActive(true);
    });
    // The zone has CHILD elements (icon, headline, sub, formats line), and
    // dragleave fires when the pointer crosses from the zone onto any of
    // them. `relatedTarget` is the node being entered, so a move that stays
    // inside the zone is not a leave — without this the active state strobes
    // while the user is still holding the file over the target.
    dropZone.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && dropZone.contains(e.relatedTarget)) return;
      setDragActive(false);
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      // Through setDragActive, not a bare assignment: the flag and the class
      // on screen are one fact, and writing the flag alone is what left the
      // zone reading "Release to add" after a drop that carried no files.
      setDragActive(false);
      handleSelectedFiles(myMountToken, e.dataTransfer && e.dataTransfer.files);
    });
    dropZone.addEventListener('click', (e) => {
      if (e.target.closest('label')) return; // the <label for=...> already opens the picker natively
      if (fileInput) fileInput.click();
    });
    // The zone carries role="button" tabindex="0", so it MUST answer the
    // keys a button answers. A focusable element that announces itself as a
    // button and then ignores Enter/Space is worse than a plain div: it
    // puts a keyboard user in a stop with no exit. Space is preventDefault'd
    // so the page does not scroll underneath the picker.
    dropZone.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      if (e.target.closest('label')) return;
      e.preventDefault();
      if (fileInput) fileInput.click();
    });
  }
  if (fileInput) {
    fileInput.addEventListener('change', () => handleSelectedFiles(myMountToken, fileInput.files));
  }

  // The single-file remove control — absent from the DOM entirely while
  // submitting (renderSelectedFileHtml), so this is a plain query-and-wire
  // like every other button here, not a second disabled-state check.
  const fileRemoveBtn = document.getElementById('ing-file-remove-btn');
  if (fileRemoveBtn) fileRemoveBtn.addEventListener('click', () => clearSelectedFile(myMountToken));

  // ── THE VERBATIM POINTER (v3.61.0, P2-7) ────────────────────────────────
  // A POINTER, never a second write path: it leaves for the screen where a
  // project document is added, and nothing about the paid path moves. Present
  // only while a `.md`/`.txt` file is chosen, so a plain query-and-wire is
  // right here for the reason the control above states.
  //
  // v3.65.2: it LANDS on this domain's own project — the domain's own project
  // is named after the domain and lives at its state root — through
  // views/memory.js's existing one-shot `requestProject`, recorded BEFORE the
  // navigation because the destination consumes it during the mount
  // `navigate` starts synchronously (the Domains page's "Open in Project
  // context" does exactly this). Before, it opened whichever project Context
  // happened to pick by save recency. A domain with no project state yet
  // spends the request and falls back to that ordinary pick.
  const openMemoryBtn = document.getElementById('ing-open-memory');
  if (openMemoryBtn) {
    openMemoryBtn.addEventListener('click', () => {
      if (state.domain) requestProject(state.domain, state.domain);
      navigate('memory');
    });
  }

  const submitBtn = document.getElementById('ing-submit-btn');
  if (submitBtn) submitBtn.addEventListener('click', () => runIngest(myMountToken, false));

  const dupOverwrite = document.getElementById('ing-dup-overwrite');
  if (dupOverwrite) dupOverwrite.addEventListener('click', () => { state.duplicate = null; runIngest(myMountToken, true); });
  const dupCancel = document.getElementById('ing-dup-cancel');
  if (dupCancel) dupCancel.addEventListener('click', () => { state.duplicate = null; render(myMountToken); });

  const unchangedToggle = document.getElementById('ing-unchanged-toggle');
  if (unchangedToggle) {
    unchangedToggle.addEventListener('click', () => {
      if (state.result) state.result.unchangedExpanded = !state.result.unchangedExpanded;
      render(myMountToken);
    });
  }

  // ── Restored outcome (v3.24.0) ──────────────────────────────────────
  // Its own fold state and its own toggle id, because it can never share
  // either with the live panel (see renderChangeRecordsHtml's toggleId).
  const remoteToggle = document.getElementById('ing-remote-unchanged-toggle');
  if (remoteToggle) {
    remoteToggle.addEventListener('click', () => {
      state.remoteResultExpanded = !state.remoteResultExpanded;
      // Keep the no-op guard's idea of the screen in step with the render we
      // are about to do ourselves, or the next poll would compare against a
      // stale signature and repaint the fold shut.
      renderedActivitySignature = null;
      render(myMountToken);
      renderedActivitySignature = activitySignature();
    });
  }

  const remoteDismiss = document.getElementById('ing-remote-dismiss');
  if (remoteDismiss) remoteDismiss.addEventListener('click', () => dismissRemoteOutcome(myMountToken));

  // The way out of a retired build model. There is exactly one control for it
  // and it lives on Settings → Providers & keys; this view points at it rather
  // than growing a second picker, for the same reason chat does not have one.
  // v4.6.0: the door names its tab, so it lands on AI model & keys (not on
  // whichever Settings tab this device last showed).
  const toModel = () => { requestSettingsSection('model'); navigate('settings'); };
  document.getElementById('ing-model-gone-settings')?.addEventListener('click', toModel);
  document.getElementById('ing-queue-model-gone-settings')?.addEventListener('click', toModel);
  document.querySelectorAll('[data-ing-wiki-health]').forEach((btn) => btn.addEventListener('click', goToWikiHealth));

  // The main-pane settled line. "Show me" goes through `selectDomain` — the
  // SAME writer the sidebar rows use, and one of §2's allow-listed writers of
  // `state.domain`. It is deliberately not a new adoption path: this is the
  // user making a choice, so it must look exactly like every other choice,
  // including forfeiting the mount's pending adoption.
  const settledShow = document.querySelector('[data-settled-show]');
  if (settledShow) {
    settledShow.addEventListener('click', () => {
      selectDomain(settledShow.dataset.settledShow);
      // Same revalidation the destination rows fire, for the same reason: the
      // user is about to look at that domain's page count and last write.
      refreshDomainStats(myMountToken).catch(() => {});
    });
  }
  const settledDismiss = document.querySelector('[data-settled-dismiss]');
  if (settledDismiss) {
    settledDismiss.addEventListener('click', () =>
      dismissSettledElsewhere(settledDismiss.dataset.settledDismiss, myMountToken));
  }

  wireQueueListeners();
}

// The ONE case that must behave exactly as before Phase 2: a completely
// fresh single-file pick, with no batch ever started, stays on the
// untouched single-file path (pickSingleFile). Everything else — 2+ files
// in one event, or a 2nd file arriving on top of an already-selected
// single file (picker OR drop, same code path for both — this is also
// what fixes "drop replaces the previous file") — enters or extends the
// batch. Ported verbatim in STRUCTURE from src/public/app.js's own
// handleSelectedFiles; see enterQueueMode/addFilesToQueueSelection for
// the accumulate behaviour itself.
function handleSelectedFiles(token, fileList) {
  const incoming = Array.from(fileList || []);
  if (incoming.length === 0) {
    // A drop can genuinely carry nothing this view can use — a folder on some
    // platforms, a dragged-out mail attachment that never materialises — and
    // a cancelled picker fires `change` with an empty list too. The early
    // return was correct; what was missing is that it left `state.dragActive`
    // wherever the drop had put it, so the zone sat on "Release to add" over
    // a drag that had already ended. setDragActive is a no-op when the flag
    // is already false, so the ordinary picker path costs nothing.
    setDragActive(false);
    return;
  }

  // The Add tab stages every file the same way, one or many (B-9).
  if (typeof isAddTab === 'function' && isAddTab()) { stageFiles(token, incoming); return; }

  if (!state.queueModeActive) {
    if (incoming.length === 1 && !state.file) {
      pickSingleFile(token, incoming);
      return;
    }
    const combined = state.file ? [state.file, ...incoming] : incoming;
    enterQueueMode(token, combined);
    return;
  }
  // Already accumulating: batch mode is STICKY (see the file-header
  // comment's defect #1) — even a removal that brings the total to 1 does
  // NOT fall back to the single-file path; only explicit Clear does.
  addFilesToQueueSelection(token, incoming);
}

function pickSingleFile(token, fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const file = files[0];
  const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();

  state.duplicate = null;
  state.result = null;
  state.errorMessage = null;
  state.errorCode = null;
  state.errorDetail = '';

  if (!ALLOWED_EXT.includes(ext)) {
    state.file = null;
    state.fileError = file.name + ': ' + refusedSourceAdvice(file.name);
    render(token);
    return;
  }

  state.file = file;
  state.fileError = null;
  render(token);
  refreshSingleEstimate(token).catch(() => {});
}

// The single-file counterpart to removeQueueFile — same effect (clear the
// selection, return the surface to idle) with no name/bytes disambiguation
// to do, because there is only ever one state.file on this path.
//
// Resetting the hidden <input>'s OWN .value is load-bearing, not cosmetic:
// a file input never fires `change` for the SAME file picked twice in a row
// unless its value is cleared first, so without this a user who removes a
// file and then re-drops or re-picks that identical file would see nothing
// happen — the picker would look broken on the very next attempt.
//
// Guarded on state.submitting even though the button that calls this is
// never rendered while submitting (renderSelectedFileHtml withholds it) —
// belt and braces against a stale click queued from before a render, the
// same defensive shape removeQueueFile applies via its own `if (state.queueJob) return;`.
function clearSelectedFile(token) {
  if (state.submitting) return;
  state.file = null;
  state.fileError = null;
  // The run line described the file that just left the form. Inline rather
  // than through clearSingleRunLine: this body is lifted by
  // test-next-ingest-view, whose sandbox binds `state` and not that helper.
  state.singleRunsOnKey = null;
  state.singleRunsOn = null;
  state.singleRunsOn = null;
  state.singleRunLineHtml = '';
  state.singleKeyAttrs = '';
  const fileInput = document.getElementById('ing-file-input');
  if (fileInput) fileInput.value = '';
  render(token);
}

// ── The single-file run line (v3.67.0) ───────────────────────────────────
const SINGLE_RUNLINE_ID = 'ing-runline';

function clearSingleRunLine() {
  state.singleRunsOnKey = null;
  state.singleRunsOn = null;
  state.singleRunLineHtml = '';
  state.singleKeyAttrs = '';
}

// Every run line's door ("Change model" / "Add one in AI model & keys") is
// ONE door: Settings › AI model & keys. Wired on #view-root — the shell's
// stable container, which also holds this panel when the Domains page hosts it
// — with the shell's two functions INJECTED (shared/ai-run.js's rule).
// Idempotent per root, so calling it from every place a line is produced adds
// one listener in total, and Chat wiring the same element adds none.
function ensureAiRunDoors() {
  wireAiRunDoors(document.getElementById('view-root'), { requestSettingsSection, navigate });
}

/**
 * Ask the free estimate what ingesting THIS file into THIS domain runs on.
 *
 * The batch gate's own route, with one file: `{domain, files: [{name, size}]}`
 * — metadata only, no bytes uploaded, no LLM call. Keyed on domain + name +
 * size, so re-rendering asks nothing and a destination change asks again (the
 * estimate reads that domain's index, so its figure is per destination).
 *
 * ABSENT IS NOT A FAULT. A failed request, a non-OK answer or a server that
 * sends no `runsOn` leaves the form exactly as it was — no line, button as the
 * form's own rules have it — rather than guessing "no key" and disabling a
 * working install. A failure clears the key so picking the file again retries.
 */
/** The size the "typical article" run line is estimated for (20 KB of text). */
const TYPICAL_ARTICLE_BYTES = 20 * 1024;

/** The typical run line: "Runs on <model> · about $0.04–$0.07 for a typical article". */
function typicalRunLineHtml() {
  const r = state.typicalRunsOn;
  if (!r) return '';
  return renderRunsOn(r, { id: 'ing-typical-runline', figuresNote: typicalCostWords(r) });
}

/** The cost clause for a typical article, in words (no tokens). */
function typicalCostWords(r) {
  if (r.needsKey === true) return '';
  if (r.free === true) return 'free for a typical article';
  if (r.costNote === 'price-not-published' || r.priceKnown === false) return 'price not published: your provider bills at its rate';
  const ok = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!ok(r.usdLow) || !ok(r.usdHigh)) return 'for a typical article';
  const a = formatUsdHonest(r.usdLow);
  const b = formatUsdHonest(r.usdHigh);
  return 'about ' + (a === b ? a : a + '–' + b) + ' for a typical article';
}

/**
 * PHASE 3: the hosted Add tab's run line before any file is chosen — the free
 * estimate route (metadata only, no LLM, no upload) asked about a 20 KB text,
 * once per destination. Absent on any failure, like the single-file line.
 */
async function refreshTypicalEstimate(token) {
  const domain = state.domain;
  if (!hostCtx || !hostCtx.domain || !domain || state.typicalRunsOnKey === domain) return;
  state.typicalRunsOnKey = domain;
  let body = null;
  try {
    const res = await fetch(QUEUE_API + '/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, files: [{ name: 'a-typical-article.md', size: TYPICAL_ARTICLE_BYTES }] }),
    });
    if (res.ok) body = await res.json();
  } catch { body = null; }
  if (state.typicalRunsOnKey !== domain) return;
  const runsOn = (body && body.runsOn && typeof body.runsOn === 'object') ? body.runsOn : null;
  if (!runsOn) { state.typicalRunsOnKey = null; return; }
  state.typicalRunsOn = runsOn;
  ensureAiRunDoors();
  if (isCurrentMount(token)) render(token);
}

async function refreshSingleEstimate(token) {
  const file = state.file;
  const domain = state.domain;
  if (!file || !domain) { clearSingleRunLine(); return; }
  const key = domain + '\n' + file.name + '\n' + file.size;
  if (state.singleRunsOnKey === key) return;
  clearSingleRunLine();
  state.singleRunsOnKey = key;
  let body = null;
  try {
    const res = await fetch(QUEUE_API + '/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, files: [await withHardData({ name: file.name, size: file.size }, file)] }),
    });
    if (res.ok) body = await res.json();
  } catch { body = null; }
  // `state` is replaced wholesale on every mount, so a stale answer finds a
  // different key (or none) here and is dropped — as is one for a file or a
  // destination the user has since changed.
  if (state.singleRunsOnKey !== key) return;
  const runsOn = (body && body.runsOn && typeof body.runsOn === 'object') ? body.runsOn : null;
  if (!runsOn) { if (!body) state.singleRunsOnKey = null; return; }
  state.singleRunLineHtml = renderRunsOn(runsOn, { id: SINGLE_RUNLINE_ID });
  state.singleRunsOn = runsOn;
  state.singleKeyAttrs = aiActionDisabledAttrs(runsOn, SINGLE_RUNLINE_ID);
  ensureAiRunDoors();
  if (isCurrentMount(token)) render(token);
}

// ── Ingest submission ──────────────────────────────────────────────────
// Ported from src/public/app.js's submitIngest — same SSE contract, same
// duplicate-file 409 handling, same elapsed-clock semantics (see the
// module-level phaseStartedAt/elapsedTimerId comment above). Structural
// difference from app.js: this rebuilds the whole panel from `state` on
// every progress event (this shell's render-from-state convention, same
// as every other view here) rather than mutating individual DOM nodes in
// place — except the elapsed-clock TICK itself, which updates #ing-elapsed
// directly via textContent, exactly like app.js's own tickProgressElapsed,
// to avoid a full-panel rebuild every second while nothing else changed.
//
// `writeLeft` (a summary's path) instead of a file: only the pages of that source the AI
// did not write before, from the original the server kept. Everything else is the same run.
async function runIngest(token, overwrite, writeLeft = null) {
  if ((!state.file && !writeLeft) || !state.domain || state.submitting) return;
  const domain = state.domain;
  const file = writeLeft ? null : state.file;
  const estimateAtPress = writeLeft ? null : state.singleRunsOn || null;

  state.submitting = true;
  state.writingLeft = writeLeft;
  state.writeLeftFailed = false;
  if (writeLeft) state.result = null;
  state.errorMessage = null;
  state.errorCode = null;
  state.errorDetail = '';
  state.duplicate = null;
  phaseStartedAt = Date.now();
  // The whole run's clock (v3.72.1, truth audit F11), separate from the
  // phase clock that restarts on every progress event. The sublabel labels
  // the phase figure "this step" and shows THIS one at "finished".
  const ingestStartedAt = phaseStartedAt;
  state.progress = { pct: 2, label: 'Starting…', waiting: false, phaseStartedAt, startedAt: ingestStartedAt };
  render(token);

  // Registers this write with the shell-wide gate so Sync/Domains/Settings
  // (once they subscribe — Phase 2/3 wiring) can refuse a conflicting
  // action, and so THIS view itself correctly reports "busy" if the user
  // navigates away and back before this finishes. `release` has already
  // closed over `domain` — nothing below ever needs to re-supply it.
  const release = beginDomainWrite(domain, 'ingest');

  if (elapsedTimerId != null) { clearInterval(elapsedTimerId); elapsedTimerId = null; }
  elapsedTimerId = setInterval(() => {
    if (!isCurrentMount(token) || phaseStartedAt == null) return;
    const el = document.getElementById('ing-elapsed');
    if (el) el.textContent = formatElapsedMs(Date.now() - phaseStartedAt);
  }, 1000);

  const setProgress = (pct, label, waiting) => {
    if (!waiting) phaseStartedAt = Date.now();
    // BUG FOUND DURING BROWSER VERIFICATION, fixed here: `state` is a
    // module-level `let`, reassigned WHOLESALE by each mount's onEnter
    // (`state = freshState()` above) — exactly the shape sync.js's onConnect/
    // onAction comments warn about ("this view's state is reassigned
    // wholesale on every onEnter... an ungated reset would reach through
    // the state closure variable into whatever the CURRENT mount's state
    // object is"). This function used to write `state.progress = {...}`
    // UNCONDITIONALLY and only gate the render() call after it — so an
    // ABANDONED mount's still-running SSE loop (this view deliberately does
    // NOT abort the fetch on navigate-away; see the teardown comment above)
    // kept mutating whatever object the module-level `state` variable
    // pointed to, which after a navigate-away-and-back is a LATER mount's
    // OWN fresh state object, even though its own render was correctly
    // suppressed. Reproduced live: drop a file, click Ingest, immediately
    // navigate away and back before it finishes — the fresh mount showed a
    // phantom, permanently-stuck "Done! 100%" progress bar (the elapsed
    // clock kept counting up correctly since renderProgress() computes it
    // from `phaseStartedAt` at render time — the corrupted STATE was real,
    // not a stale paint) even though it never itself called runIngest. The
    // assignment must be gated exactly like every other state mutation in
    // this file (and like every write in sync.js/domains.js) — never write
    // to `state` before checking isCurrentMount(token).
    if (!isCurrentMount(token)) return;
    state.progress = { pct, label, waiting: !!waiting, phaseStartedAt, startedAt: ingestStartedAt };
    // The Add tab: progress runs IN THE ROW — patch its cell, not the pane.
    if (typeof patchAddRowProgress === 'function' && patchAddRowProgress(token)) return;
    render(token);
  };

  const formData = new FormData();
  formData.append('domain', domain);
  if (writeLeft) {
    formData.append('unwritten', writeLeft);
    // The price on the pressed button: the run stops at 120% of it.
    const shown = (recentRows() || []).find((r) => r.unwritten && r.unwritten.summaryPath === writeLeft);
    if (shown && Number.isFinite(shown.unwritten.usdHigh)) formData.append('shownUsd', String(shown.unwritten.usdHigh));
  } else formData.append('file', file);
  if (overwrite) formData.append('overwrite', 'true');

  try {
    const res = await fetch('/api/ingest', { method: 'POST', body: formData });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.duplicate) {
        if (isCurrentMount(token)) {
          state.progress = null;
          state.duplicate = { filename: data.filename || file.name, plan: data.plan || null };
          render(token);
        }
        return;
      }
      throw errorFromResponse(res, data, 'Adding the source could not start.');
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let finalData = null;

    try {
      outer: for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          let ev;
          try { ev = JSON.parse(line.slice(6)); } catch { continue; }
          if (ev.type === 'progress') setProgress(ev.pct, ev.message, false);
          else if (ev.type === 'wait') setProgress(ev.pct, ev.message, true);
          else if (ev.type === 'done') { finalData = ev; break outer; }
          else if (ev.type === 'error') {
            // ── THE CODE TRAVELS WITH THE MESSAGE ──────────────────────────
            // `throw new Error(ev.message)` threw the SENTENCE away from its
            // CLASSIFICATION, so every failure — a provider 503, a retired
            // build model, a corrupt PDF — arrived at the same red wall with
            // the same "Ingest failed" heading and no action. The code is
            // carried on the Error and read in the catch, because that is the
            // one place both are still in scope.
            const e = new Error(ev.message || 'Adding the source did not complete.');
            if (typeof ev.code === 'string' && ev.code) e.curatorCode = ev.code;
            // v3.99.2: the frame's technical detail travels the same way.
            if (typeof ev.detail === 'string' && ev.detail) e.detail = ev.detail;
            throw e;
          }
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }

    if (!finalData) throw new Error('Adding the source did not complete successfully');

    if (isCurrentMount(token)) {
      // "Results are specific" — never the bare word "Done!" (design
      // principle). See formatIngestDoneLabelHtml's own comment.
      state.progress = {
        pct: 100,
        label: null,
        labelHtml: formatIngestDoneLabelHtml(finalData.changes),
        waiting: false,
        phaseStartedAt,
        startedAt: ingestStartedAt,
        finishedAt: Date.now(),
      };
      render(token);
    }
    await new Promise((r) => setTimeout(r, 400));

    if (isCurrentMount(token)) {
      state.progress = null;
      if (!writeLeft) state.file = null;
      // v3.72.1 (truth audit F10): the pre-ingest estimate was sized against
      // the wiki BEFORE this write (its index and page list). Keyed only on
      // domain + name + size, picking the same file again would have shown
      // it from cache. The mutation invalidates it.
      clearSingleRunLine();
      state.fileError = null;
      state.result = {
        title: finalData.title,
        changes: Array.isArray(finalData.changes) ? finalData.changes : [],
        pagesWritten: Array.isArray(finalData.pagesWritten) ? finalData.pagesWritten : [],
        warnings: Array.isArray(finalData.warnings) ? finalData.warnings : [],
        truncated: !!finalData.truncated,
        wasOverwrite: !!overwrite,
        tokenUsage: finalData.tokenUsage,
        // v3.67.0: what the run cost, from the route's spentFromUsage() over
        // this ingest's own token totals. Absent on an older server.
        spent: (finalData.spent && typeof finalData.spent === 'object') ? finalData.spent : null,
        // What the line before the run said, read against what the run cost.
        estimate: estimateAtPress,
        newPagesToCompare: finalData.newPagesToCompare || null,
        unwritten: finalData.unwritten || null,
        onlyUnwritten: finalData.onlyUnwritten === true && !!writeLeft,
        unchangedExpanded: false,
      };
      // The Add tab: the file leaves the staged list, and Added recently is
      // asked again (it shows this run first meanwhile, from this result).
      if (typeof unstageAfterRun === 'function' && file) unstageAfterRun(file);
      render(token);
      // The staged list (where pressAdd put focus) is gone with its last file:
      // focus goes to the outcome's words, else Choose files…, never <body>
      // (integration fix, 2026-12-02; e2e-domain ★).
      // Later paints (Added recently re-read, the page's figures) are covered
      // for a few seconds by render()'s restoreAddFocus.
      addFocusWantAt = Date.now();
      restoreAddFocus();
      if (typeof refreshRecent === 'function') refreshRecent(token).catch(() => {});
      // The write that just landed is exactly what makes the sidebar's page
      // count wrong — measured at 59 on screen against 96 on disk. Refresh it
      // now, on the one event that guarantees it moved. Deliberately AFTER the
      // result render, so the outcome panel paints immediately and the sidebar
      // number settles behind it rather than the user waiting on a second
      // round-trip to see what their ingest produced. Not awaited for the same
      // reason; `refreshDomainStats` re-checks the mount token itself and
      // repaints only if the numbers actually moved.
      refreshDomainStats(token).catch(() => {});
    }
  } catch (err) {
    if (isCurrentMount(token)) {
      state.progress = null;
      // v3.99.2: the plain sentence and its detail. A frame the server already
      // translated keeps its own words; an older server's raw text becomes a
      // sentence here, with the raw text as the detail.
      const u = userMessageFrom(err);
      state.errorMessage = u.error;
      state.errorDetail = u.detail;
      state.errorCode = (err && typeof err.curatorCode === 'string') ? err.curatorCode : null;
      state.writeLeftFailed = !!writeLeft;
      render(token);
    }
  } finally {
    if (elapsedTimerId != null) { clearInterval(elapsedTimerId); elapsedTimerId = null; }
    phaseStartedAt = null;
    // Always released — success, duplicate, error, or a stale mount. This
    // is the ONLY place a write handle for this ingest is ever released,
    // and it is the SAME function beginDomainWrite() handed back at the
    // top of this call — see app.js's write-gate comment for why that
    // shape makes the shipping app's H2 leak (enter keyed on one domain
    // value, exit keyed on a LATER, possibly-different one) impossible to
    // reproduce here.
    release();
    if (isCurrentMount(token)) {
      state.submitting = false;
      state.writingLeft = null;
      render(token);
      // THIS mount watched the run end and is already showing the outcome, so
      // the server's copy of it is the same event, not a second one. Mark it
      // seen, or navigating away and back would re-present a result the user
      // has already read — which is noise, and noise on this panel is what
      // makes a real one easy to walk past.
      //
      // The ack is deliberately INSIDE the mount check: an ABANDONED mount
      // reaching here means the user was not looking, so the record must stay
      // unacknowledged for whoever comes back. That is the entire feature.
      //
      // Acked by asking the server which record this was, rather than by
      // remembering an id locally: the id is minted server-side and the client
      // is never told it, and inventing a second channel to carry it would be
      // a protocol change to save one cheap request on an event that already
      // fires refreshDomainStats.
      ackOwnCompletedRun(token).catch(() => {});
    }
  }
}

/**
 * Mark the record for the run this mount just watched as seen.
 * Best-effort: a failure means the outcome shows once more. Harmless.
 */
async function ackOwnCompletedRun(token) {
  await refreshActivity(token);
  if (!isCurrentMount(token)) return;
  const r = state.remote;
  if (r && r.status !== 'running') {
    ackActivityId(r.id);
    renderedActivitySignature = activitySignature();
  }
}

// ── Batch queue (Phase 2) ═══════════════════════════════════════════════
//
// Structural rule, quoted from src/public/app.js's own section header
// (ported verbatim as policy, not just as a comment): the client NEVER
// derives or caches job state. Every render takes a FULL job snapshot
// from the server (an SSE 'job'/'done' event, a POST start/pause/cancel
// response, or a GET refresh) and rebuilds the panel from it — no
// incremental patching, no client-side "which item is running"
// bookkeeping. The ONE narrow, explicitly-scoped exception is
// updateQueueItemProgress(), which handles the item-progress SSE event
// ({idx, pct, message} only, never a full job) — same shape as the
// single-file path's own elapsed-clock tick, which also bypasses a full
// render for one cheap, targeted DOM write.
//
// applyQueueJobSnapshot() is the single chokepoint every job object flows
// through — SSE events, POST responses, GET refreshes — and the ONLY
// place that touches the write gate (via applyQueueBusyForStatus). No
// other function below calls beginDomainWrite/_queueBusyRelease directly
// or calls render() with job data that didn't come through here first.

function isQueueTerminal(status) {
  return status === 'done' || status === 'cancelled' || status === 'failed';
}

// ── Selection / confirm gate (pre-job) ────────────────────────────────
// Defect #1 fix, ported: EVERY selection event (picker OR drop) used to
// be treated as the WHOLE batch — pick 3 from one folder, then 2 from
// another, and the first 3 vanished; drop one file, drop another, and the
// second replaced the first. Real users assemble a batch incrementally.
// From here down, every add/remove path accumulates onto
// state.selectedFiles; only resetQueueSelection (Clear all) starts over.

function enterQueueMode(token, files) {
  state.queueModeActive = true;
  state.file = null;
  state.fileError = null;
  state.duplicate = null;
  state.selectedFiles = dedupeQueueFiles(files);
  startQueueSelection(token);
}

function addFilesToQueueSelection(token, incoming) {
  state.selectedFiles = dedupeQueueFiles([...state.selectedFiles, ...incoming]);
  startQueueSelection(token);
}

// Per-file remove — keyed on name+size (not array index), because the
// rendered list order is server-derived (largest-first) and does not
// match state.selectedFiles' insertion order. Removing the LAST file is
// an implicit Clear — a 0-file "batch" has nothing to confirm.
function removeQueueFile(token, name, bytesStr) {
  if (state.queueJob) return; // never once a job exists — the confirm gate is gone by then
  const hasBytes = bytesStr !== '' && bytesStr != null && Number.isFinite(Number(bytesStr));
  const bytes = hasBytes ? Number(bytesStr) : null;
  state.selectedFiles = state.selectedFiles.filter((f) => {
    if (!f || f.name !== name) return true;
    if (bytes == null) return false;
    return f.size !== bytes;
  });
  if (state.selectedFiles.length === 0) { resetQueueSelection(token); return; }
  startQueueSelection(token);
}

function resetQueueSelection(token) {
  state.queueModeActive = false;
  state.selectedFiles = [];
  state.queueEstimate = null;
  state.queueEstimateLoading = false;
  state.queueEstimateError = null;
  state.queueBudgetInput = '';
  state.queueOverwriteInput = false;
  state.queueSubmitError = null;
  state.queueDropIgnored = false;
  // Ported carve-out from app.js's own resetQueueSelection: never clear a
  // batch that's still genuinely LIVE — only a lingering TERMINAL one.
  // Not reachable today (Clear all only ever renders at the confirm gate,
  // before a job exists) but kept honest rather than assumed.
  const isLive = state.queueJob && !isQueueTerminal(state.queueJob.status);
  if (!isLive) {
    state.queueJob = null;
    queueJobId = null;
  }
  render(token);
}

// Does this file carry hard data? The server's own gate (shared/hard-data.js), on the
// same first 80,000 characters it will read. Only for text files: a PDF's text is not
// known here, so its estimate stays the upper bound. null when it cannot be told.
const queueFileHardData = new WeakMap();
async function fileHardData(file) {
  try {
    if (!file || typeof file.text !== 'function' || !isTextSource(file.name)) return null;
    if (queueFileHardData.has(file)) return queueFileHardData.get(file);
    const v = sourceHasHardData((await file.text()).slice(0, 80000));
    queueFileHardData.set(file, v);
    return v;
  } catch {
    return null;
  }
}

async function withHardData(entry, file) {
  const v = await fileHardData(file);
  return typeof v === 'boolean' ? { ...entry, hardData: v } : entry;
}

// A file's sha256 as lowercase hex, or null when it cannot be computed here (no Web
// Crypto, an unreadable file). Cached per File object, so a re-estimate does not re-read
// it. A null only means the file is priced, the safe direction.
const queueFileHashes = new WeakMap();
async function queueFileSha256(file) {
  try {
    if (!file || typeof file.arrayBuffer !== 'function' || !globalThis.crypto || !globalThis.crypto.subtle) return null;
    if (queueFileHashes.has(file)) return queueFileHashes.get(file);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    queueFileHashes.set(file, hex);
    return hex;
  } catch {
    return null;
  }
}

// Re-estimates against whatever state.selectedFiles CURRENTLY holds —
// every add/remove call site above updates it first, then calls this with
// no argument beyond the token, so the estimate shown always matches the
// live list.
async function startQueueSelection(token) {
  const files = state.selectedFiles;
  // The Add tab keeps the last answer while the next is worked out, so a price
  // already on a row stays there (it is that file's own, and per file).
  if (state.queueEstimate) state.stagedPrev = { key: state.queueEstimateFor, est: state.queueEstimate };
  const estimateFor = String(state.domain || '') + '|' + (state.queueOverwriteInput ? '1' : '0');
  state.queueEstimate = null;
  state.queueEstimateError = null;
  state.queueEstimateLoading = true;
  render(token);
  try {
    // Each file's sha256 (when the browser can hash it) and the overwrite choice, so the
    // server can price at $0 a file that will finish without an AI call.
    // One at a time: a large batch is never held in memory at once.
    const hashes = [];
    const hard = [];
    for (const f of files) { hashes.push(await queueFileSha256(f)); hard.push(await fileHardData(f)); }
    if (!isCurrentMount(token)) return;
    const body = {
      domain: state.domain,
      overwrite: !!state.queueOverwriteInput,
      files: files.map((f, i) => ({ name: f.name, size: f.size, ...(hashes[i] ? { sha256: hashes[i] } : {}), ...(typeof hard[i] === 'boolean' ? { hardData: hard[i] } : {}) })),
    };
    const res = await fetch(QUEUE_API + '/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!isCurrentMount(token)) return;
    if (!res.ok || !data.ok) throw errorFromResponse(res, data, 'The Curator could not estimate the cost of this batch.');
    state.queueEstimate = data;
    state.queueEstimateFor = estimateFor;
    state.queueEstimateLoading = false;
    // The estimate's run line carries a door; wire it before it paints.
    if (data.runsOn) ensureAiRunDoors();
    render(token);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.queueEstimate = null;
    state.queueEstimateLoading = false;
    state.queueEstimateError = plainError(err);
    render(token);
  }
}

async function beginQueueJob(token) {
  if (!state.selectedFiles.length) return;
  state.queueSubmitting = true;
  state.queueSubmitError = null;
  render(token);

  const domain = state.domain;
  const formData = new FormData();
  formData.append('domain', domain);
  if (state.queueOverwriteInput) formData.append('overwrite', 'true');
  const budgetNum = Number(state.queueBudgetInput);
  if (state.queueBudgetInput !== '' && state.queueBudgetInput != null && Number.isFinite(budgetNum)) {
    formData.append('budgetUsd', String(budgetNum));
  }
  for (const f of state.selectedFiles) formData.append('files', f);

  try {
    const res = await fetch(QUEUE_API, { method: 'POST', body: formData });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) {
      const activeId = extractConflictJobId(data);
      throw new Error(activeId
        ? ('A batch is already running (job ' + activeId + '). Wait for it to finish, or check the panel below.')
        : (data.error || 'A batch is already running on this domain.'));
    }
    if (!res.ok || !data.ok || !data.jobId) throw errorFromResponse(res, data, 'The batch could not start.');

    const startRes = await fetch(QUEUE_API + '/' + encodeURIComponent(data.jobId) + '/start', { method: 'POST' });
    const startData = await startRes.json().catch(() => ({}));
    if (!startRes.ok || !startData.ok) throw errorFromResponse(startRes, startData, 'The batch could not start.');

    if (!isCurrentMount(token)) return;
    // Uploaded + started — the confirm gate's job is done; everything
    // from here is driven by job snapshots (attachQueueStream's own first
    // frame calls applyQueueJobSnapshot — this function does not call it
    // directly, matching app.js's own beginQueueJob, which hands off to
    // attachQueueStream rather than double-applying the /start response).
    state.queueModeActive = false;
    state.selectedFiles = [];
    state.queueEstimate = null;
    state.queueSubmitting = false;
    queueJobId = data.jobId;
    render(token); // paints "Starting batch…" for the brief window before the stream's first snapshot lands
    attachQueueStream(data.jobId, token);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.queueSubmitError = plainError(err);
    state.queueSubmitting = false;
    render(token);
  }
}

// ── Stream lifecycle + the write-gate chokepoint ──────────────────────

function detachQueueStream() {
  if (queueStreamAbort) {
    queueStreamAbort.abort();
    queueStreamAbort = null;
  }
}

// `domain` is only ever consulted on ENTER. On EXIT, the handle captured
// at entry time (_queueBusyRelease) is used instead of re-deriving
// anything — this is the H2-proofing property; see the module-level
// _queueBusyRelease doc comment above (near onEnter) and app.js's
// beginDomainWrite doc comment for the shipping-app leak this closes.
function applyQueueBusyForStatus(nextStatus, domain) {
  const decision = queueBusyTransition(_queueLastStatus, nextStatus);
  if (decision === 'enter') {
    if (_queueBusyRelease) { _queueBusyRelease(); _queueBusyRelease = null; } // defensive — should never already be held
    _queueBusyRelease = beginDomainWrite(domain, 'batch add');
  } else if (decision === 'exit') {
    const release = _queueBusyRelease;
    _queueBusyRelease = null;
    if (release) release();
  }
  _queueLastStatus = nextStatus;
  // Returned so the caller can act on the busy->terminal edge. This is the
  // one place in the file that already knows a batch has STOPPED writing,
  // and it fires exactly once per transition rather than on every snapshot.
  return decision;
}

// THE single chokepoint every job snapshot flows through. Updates the
// busy gate (unconditionally — that bookkeeping reflects REAL server
// state and must stay correct even for a mount that's no longer current,
// exactly like the single-file path's release() in its own `finally`),
// then — gated by isCurrentMount, same discipline the Phase-1 bug fix
// established for every state write in this file — updates `state.queueJob`
// and re-renders.
function applyQueueJobSnapshot(job, token) {
  if (!job) return;
  queueJobId = job.jobId || queueJobId;
  const domain = job.domain || state.domain;
  const busyDecision = applyQueueBusyForStatus(job.status, domain);
  // HIGH-2 fix: kick the SHELL's own active-job watcher (app.js, near the
  // write gate) so the gate stays correct from server truth even after
  // THIS view's own handle (above) is released by a later teardown — see
  // that watcher's comment for why this view's own gate handling alone
  // was not enough. Cheap and safe to call on every snapshot, terminal or
  // not; the watcher re-derives truth itself rather than trusting `job`.
  reportPossibleActiveJob();
  if (isCurrentMount(token)) {
    state.queueJob = job;
    // Minor honesty deviation from app.js (flagged in the phase report):
    // reflect the job's REAL domain in the (disabled-while-non-terminal)
    // domain select, rather than leaving whatever the dropdown happened
    // to show before a cross-mount reattach. Only when that domain is
    // actually in this mount's own domains list.
    if (job.domain && state.domains.some((d) => d.slug === job.domain)) state.domain = job.domain;
    render(token);
    // A batch that has just STOPPED writing moved the same page counts a
    // single-file ingest does. Reported as "only the single-file path is
    // stale"; reading the code, NEITHER path refreshed — the batch panel only
    // looks right because its own summary comes off the job snapshot, while
    // the sidebar beside it is equally stale. Hooked to the busy->terminal
    // EDGE, not to the snapshot, so it fires once per batch instead of on
    // every progress frame.
    if (busyDecision === 'exit') refreshDomainStats(token).catch(() => {});
    // …and the Add tab's Added recently, which lists what the batch added.
    if (busyDecision === 'exit' && typeof refreshRecent === 'function') refreshRecent(token).catch(() => {});
  }
  // Structural guarantee, ported from app.js's own comment: a snapshot can
  // report 'running' from a source that never attaches a stream in THIS
  // mount (a GET refresh, a pause/resume POST response) — so whenever a
  // snapshot says running and nothing is attached, attach one now.
  // Guarantees every 'enter' this mount performs is paired with a stream
  // whose `finally` will eventually release it.
  if (isCurrentMount(token) && job.status === 'running' && !queueStreamAbort && job.jobId) {
    attachQueueStream(job.jobId, token);
  }
}

async function attachQueueStream(jobId, token) {
  detachQueueStream(); // tear down any prior connection first (also releases its busy state via its own finally)
  queueJobId = jobId;
  const controller = new AbortController();
  queueStreamAbort = controller;
  const domain = state.domain;
  try {
    const res = await fetch(QUEUE_API + '/' + encodeURIComponent(jobId) + '/stream', { signal: controller.signal });
    if (!res.body) throw new Error('Stream unavailable for this job');

    // Same reader-loop shape as runIngest's single-file SSE parsing.
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      outer: for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          let ev;
          try { ev = JSON.parse(line.slice(6)); } catch { continue; }
          if (ev.type === 'job' && ev.job) {
            applyQueueJobSnapshot(ev.job, token);
          } else if (ev.type === 'item-progress') {
            updateQueueItemProgress(ev.idx, ev.pct, ev.message);
          } else if (ev.type === 'done' && ev.job) {
            applyQueueJobSnapshot(ev.job, token);
            break outer;
          }
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return; // detached on purpose (nav-away / re-attach)
    if (isCurrentMount(token)) {
      state.queueStreamError = (err && err.message) ? plainError(err) : 'Lost connection to the batch.';
      render(token);
    }
  } finally {
    // Always release the busy gate here, exactly once, regardless of how
    // the stream ended (done event, thrown error, or abort) — mirrors
    // runIngest's own `finally`. `domain` (read from state when this
    // attach began) is only a same-tick fallback for the "somehow never
    // entered" edge case; the real release key is whatever
    // applyQueueBusyForStatus recorded at ENTER time (_queueBusyRelease).
    applyQueueBusyForStatus(null, domain);
    if (queueStreamAbort === controller) queueStreamAbort = null;
  }
}

// The ONE documented exception to "render from a snapshot" — {idx, pct,
// message} only, no full job. Targeted update of a single row's progress
// bar/message; every other part of the panel is still rebuilt wholesale
// by the next applyQueueJobSnapshot-driven render.
function updateQueueItemProgress(idx, pct, message) {
  if (!Number.isFinite(idx)) return;
  const row = document.querySelector('[data-queue-idx="' + idx + '"]');
  if (!row) return;
  const slot = row.querySelector('.ing-queue-item-progress');
  if (!slot) return;
  slot.classList.remove('ing-hidden');
  // Re-emitting the ring markup (rather than mutating a width) is the
  // honest move here: the segment set itself changes when a phase turns
  // over, so there is no single attribute to nudge. The orbit does not
  // visibly restart, because progressRingHtml stamps a negative
  // animation-delay derived from the clock — the new element picks the
  // cycle up where the destroyed one left off.
  const { stage, stageProgress } = mapIngestPctToStage(pct);
  slot.innerHTML = progressRingHtml({
    stages: INGEST_STAGES,
    stage,
    stageProgress,
    size: 20,
    label: typeof message === 'string' ? message : '',
    className: 'pring-sm ing-queue-item-ring',
  });
}

// Resume-on-return: called on every Ingest-view onEnter. If an active
// (non-terminal) job exists ANYWHERE (jobs are global, not per-domain —
// see src/brain/ingest-queue.js's getActiveJob), render it immediately
// from the GET snapshot, then reattach the live SSE stream only if it's
// actually running — a paused/pending job renders statically with its
// own Resume/Start button, which reattaches the stream when clicked.
async function checkActiveQueueJob(token) {
  try {
    const res = await fetch(QUEUE_API + '/active');
    const data = await res.json().catch(() => ({}));
    if (!isCurrentMount(token)) return;
    if (!res.ok || !data.ok || !data.job) {
      // BUG FOUND DURING BROWSER VERIFICATION, fixed here: `queueJobId` is
      // module-level so it survives remounts on purpose (that's what makes
      // reattachment work at all) — but that means a job started on an
      // EARLIER mount, which then finished terminal while the user was on
      // some OTHER view (so this mount never saw it and never got a
      // chance to Dismiss it), leaves `queueJobId` stuck non-null forever.
      // The very next time the user builds a FRESH batch on this same
      // mount, renderQueueSection()'s `if (queueJobId) return 'Starting
      // batch…'` fallback — meant only for the brief window between a
      // successful POST /start and the SSE stream's first snapshot —
      // wrongly fires immediately on selection, before Start was ever
      // clicked, with no Start button anywhere to click and no way out
      // short of a full page reload. Reproduced live: batch A finishes
      // while off-view, its jobId is never cleared; batch B's confirm
      // gate never renders, stuck permanently on "Starting batch…".
      // `/active` returning null is the authoritative "nothing to track"
      // signal — clear the stale pointers unconditionally on it. This can
      // never race a same-mount beginQueueJob() (which sets queueJobId
      // itself, later): checkActiveQueueJob only ever runs once, at the
      // top of onEnter, before any click on this fresh mount could have
      // reached beginQueueJob.
      queueJobId = null;
      _queueLastStatus = null;
      return;
    }
    const job = data.job;
    // Sync the SHELL's active-job watcher too, even for a non-'running'
    // job (paused/pending): reportPossibleActiveJob() is a safe no-op
    // when the job turns out not to be busy (queueBusyTransition-driven —
    // see app.js's own comment), so this keeps its bookkeeping current on
    // every mount that finds a job, not just the ones that go on to
    // attachQueueStream below.
    reportPossibleActiveJob();
    state.queueJob = job;
    if (job.domain && state.domains.some((d) => d.slug === job.domain)) state.domain = job.domain;
    queueJobId = job.jobId;
    render(token);
    if (job.status === 'running') {
      attachQueueStream(job.jobId, token);
    } else {
      _queueLastStatus = job.status; // keep busy-gate bookkeeping honest with no live stream attached
    }
  } catch { /* non-critical — the Ingest view just won't show a resumed batch */ }
}

// ── Job actions ────────────────────────────────────────────────────────

async function pauseQueueJob(token, jobId) {
  if (!jobId) return;
  state.queueActionBusy = 'pause';
  render(token);
  try {
    const res = await fetch(QUEUE_API + '/' + encodeURIComponent(jobId) + '/pause', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw errorFromResponse(res, data, 'The batch could not be paused.');
    if (isCurrentMount(token)) state.queueActionBusy = null;
    if (data.job) applyQueueJobSnapshot(data.job, token);
    else if (isCurrentMount(token)) render(token);
  } catch (err) {
    if (isCurrentMount(token)) {
      state.queueStreamError = plainError(err);
      state.queueActionBusy = null;
      render(token);
    }
  }
}

async function resumeQueueJob(token, jobId) {
  if (!jobId) return;
  state.queueActionBusy = 'resume';
  render(token);
  try {
    const res = await fetch(QUEUE_API + '/' + encodeURIComponent(jobId) + '/start', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw errorFromResponse(res, data, 'The batch could not be resumed.');
    if (isCurrentMount(token)) state.queueActionBusy = null;
    if (data.job) applyQueueJobSnapshot(data.job, token);
    // Guard against double-attaching, ported from app.js's own resumeQueueJob
    // comment: if the snapshot above already reported 'running',
    // applyQueueJobSnapshot's own auto-attach has ALREADY called
    // attachQueueStream. Only attach here if nothing is attached yet.
    if (!queueStreamAbort) attachQueueStream(jobId, token);
  } catch (err) {
    if (isCurrentMount(token)) {
      state.queueStreamError = plainError(err);
      state.queueActionBusy = null;
      render(token);
    }
  }
}

// Defect #2 fix, ported: cancel gives immediate feedback. The inline
// confirm (no window.confirm/alert anywhere in this codebase) is opened
// by wireQueueListeners' cancel-btn handler (sets
// state.queueCancelConfirmOpen = true); "Never mind" re-fetches the live
// snapshot rather than trusting anything local.
async function confirmCancelQueueJob(token, jobId) {
  if (!jobId) return;
  state.queueActionBusy = 'cancel';
  render(token);
  try {
    const res = await fetch(QUEUE_API + '/' + encodeURIComponent(jobId) + '/cancel', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw errorFromResponse(res, data, 'The batch could not be cancelled.');
    if (isCurrentMount(token)) {
      state.queueCancelConfirmOpen = false;
      state.queueActionBusy = null;
    }
    if (data.job) applyQueueJobSnapshot(data.job, token);
    else if (isCurrentMount(token)) render(token);
  } catch (err) {
    if (isCurrentMount(token)) {
      state.queueStreamError = plainError(err);
      state.queueActionBusy = null;
      render(token);
    }
  }
}

async function refreshQueueJob(token, jobId) {
  if (!jobId) return;
  try {
    const res = await fetch(QUEUE_API + '/' + encodeURIComponent(jobId));
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok && data.job) applyQueueJobSnapshot(data.job, token);
  } catch { /* leave the current panel as-is */ }
}

// Defect #3 fix, ported: a terminal batch is Dismiss-able without a page
// reload. UI-only — never touches the job server-side (no DELETE call;
// the job stays exactly as it finished, on disk). Only ever reachable via
// #ing-queue-dismiss-btn, which is only ever rendered when isQueueTerminal
// (see renderQueuePanel) — structurally cannot fire on a live job.
function dismissQueuePanel(token) {
  detachQueueStream(); // defensive — a terminal job should already hold no live stream
  queueJobId = null;
  _queueLastStatus = null;
  state.queueJob = null;
  state.queueCancelConfirmOpen = false;
  state.queueStreamError = null;
  // The advice in that note is "dismiss this and drop them again", which is
  // what just happened. Leaving it up would tell the user to do a thing they
  // have already done.
  state.queueDropIgnored = false;
  render(token);
}

// ── Rendering — confirm gate (pre-job) ────────────────────────────────
// Reimplemented in this shell's markup (see the file-header comment on
// why HTML builders are reimplemented, not copied, from app.js 885–1135).

function renderQueueSection() {
  if (state.queueJob) return renderQueuePanel(state.queueJob);
  // Brief window between a successful POST /start and the SSE stream's
  // first snapshot — honest loading text, never a fabricated panel.
  if (queueJobId) return '<p class="view-body">Starting batch…</p>';
  return renderQueueConfirmGate();
}

// ── THE CONFIRM GATE'S TWO COLUMNS, IN ONE PLACE ─────────────────────────
// Called by renderQueueConfirmGate for the loading / error / not-yet states
// and by renderQueueEstimate for the real one, so the gate cannot end up with
// two different layouts depending on which branch produced it. The grid's own
// behaviour (when it is one track, when it is two) lives entirely in
// views/ingest.css — this function decides only WHICH SIDE a thing is on.
//
// ── AN EMPTY SECOND CELL IS A HOLE, NOT A HELD TRACK ─────────────────────
// REPORTED: the single-file form sat in a narrow left pocket with nothing
// beside it. Measured on the shipped build, in the COMMON state (no file
// chosen, no result): the form 477px wide at a 1370px window and 564px at
// 2000px, with an EMPTY <div> holding an equal track to its right — 477 and
// 564px of nothing, on the screen a user meets first.
//
// The previous note here defended that on purpose: an empty cell keeps
// `auto-fit` from collapsing the track, so the form "does not change width
// when a result arrives". That trade is now refused. A permanent hole in the
// common state costs more than a one-off reflow in the state that has a
// visible cause, and the cause is the most legible one an app has — a panel
// appeared where there was none.
//
// So: a blank right side (empty, or whitespace from a run of renderers that
// all self-suppressed) emits ONE cell, and `auto-fit` gives it the whole
// column. Anything at all on the right emits the two-column shape unchanged.
// `.trim()` rather than a truthiness check, because every caller builds the
// right side by CONCATENATING self-suppressing renderers, and a stray newline
// between two empty strings is still "nothing to show".
function renderConfirmGrid(leftHtml, rightHtml) {
  const right = rightHtml == null ? '' : String(rightHtml);
  if (!right.trim()) {
    return (
      '<div class="ing-confirm-grid ing-confirm-grid-single">' +
        '<div class="ing-confirm-col ing-confirm-col-input">' + leftHtml + '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="ing-confirm-grid">' +
      '<div class="ing-confirm-col ing-confirm-col-input">' + leftHtml + '</div>' +
      '<div class="ing-confirm-col ing-confirm-col-decide">' + right + '</div>' +
    '</div>'
  );
}

// The destination and the drop zone — the left column's fixed head, above
// whatever file lists the estimate produces. A builder rather than a literal
// because renderQueueEstimate needs the same two fields above ITS lists, and
// two copies of a field pair is how the two domain pickers came to disagree
// (see domainListboxCfg's own header).
function renderQueueInputFields() {
  return (
    '<div class="ing-field">' +
      '<span class="ing-label" id="ing-domain-label">Domain</span>' +
      renderListboxHtml(domainListboxCfg({ disabled: false })) +
    '</div>' +
    '<div class="ing-field">' +
      renderDropZoneHtml({ disabled: false, multiHint: false }) +
    '</div>'
  );
}

function renderQueueConfirmGate() {
  const inputFields = renderQueueInputFields();
  const submitError = state.queueSubmitError
    ? '<div class="ing-status-block">' +
        renderUserError({ error: state.queueSubmitError, detail: errorDetailOf(state.queueSubmitError) },
          { title: 'Could not start this batch' }) +
      '</div>'
    : '';

  let estimateBody = '';
  if (state.queueEstimateLoading) {
    const n = state.selectedFiles.length;
    // ── THE SHAPE OF THE ANSWER, NOT A SPINNER ─────────────────────────────
    // The sentence stays: it names the file count, so the wait is attributable
    // and a user who picked the wrong pile can say so before spending. What is
    // ADDED is the shape the estimate will land in — a row per file plus the
    // three summary rows — so the panel does not jump from one line of prose
    // to a full block. `aria-hidden` on the placeholder and `aria-live` on the
    // sentence, so a screen reader gets the words and none of the scaffolding.
    // Rows are capped at six: past that the skeleton stops describing the
    // answer and starts being a wall.
    const rows = Math.max(1, Math.min(n, 6));
    estimateBody =
      '<p class="view-body" aria-live="polite">Estimating cost for <span class="ing-num">' + n + '</span> file' + (n === 1 ? '' : 's') + '…</p>' +
      '<div class="ing-queue-skeleton" aria-hidden="true">' +
        Array.from({ length: rows }, () =>
          '<div class="ing-queue-skeleton-row">' +
            '<span class="cur-skeleton ing-queue-skeleton-name"></span>' +
            '<span class="cur-skeleton ing-queue-skeleton-size"></span>' +
          '</div>').join('') +
        '<div class="ing-queue-skeleton-row ing-queue-skeleton-total">' +
          '<span class="cur-skeleton ing-queue-skeleton-name"></span>' +
          '<span class="cur-skeleton ing-queue-skeleton-size"></span>' +
        '</div>' +
      '</div>';
  } else if (state.queueEstimateError) {
    estimateBody = renderUserError(
      { error: state.queueEstimateError, detail: errorDetailOf(state.queueEstimateError) },
      { title: 'Could not estimate this batch' });
  } else if (state.queueEstimate) {
    // The estimate owns the whole gate once it exists: it has file lists for
    // the left column and a cost card for the right, so it builds the grid
    // itself rather than being handed a half-filled one.
    return renderQueueEstimate(state.queueEstimate, { inputFields, submitError });
  }

  return renderConfirmGrid(inputFields, submitError + estimateBody);
}

/**
 * The "Estimated cost" readout (v3.72.1, truth audit F2/F9). ONE quantity, ONE
 * set of words across the card:
 *   · free model            -> "free" (the run line and the warning say so too;
 *                              "cost unknown" beside them was a contradiction)
 *   · both ends priced      -> "≈$a – $b" through formatUsdHonest, the run
 *                              line's own formatter, so a sub-cent batch never
 *                              reads "$0.0000" here while the run line reads
 *                              "≈< $0.0001"
 *   · a model with no price -> "price not published", the single-file words
 *   · nothing to go on      -> "cost unknown for this model"
 * The byte-pinned formatUsdRange is no longer called from /next; its app.js
 * original is untouched.
 */
function estimateCostText(e, runsOn) {
  const ro = (runsOn && typeof runsOn === 'object') ? runsOn : {};
  if (ro.free === true) return 'free';
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const est = e || {};
  if (isNum(est.usdLow) && isNum(est.usdHigh)) {
    const lo = formatUsdHonest(est.usdLow);
    const hi = formatUsdHonest(est.usdHigh);
    return lo === hi ? '≈' + lo : '≈' + lo + ' – ' + hi;
  }
  if (ro.costNote === 'price-not-published' || ro.priceKnown === false) return 'price not published';
  return 'cost unknown for this model';
}

/**
 * @param {object} est   the /estimate payload
 * @param {{inputFields?: string, submitError?: string}} [opts]
 *   The left column's head and any start-failure box. DEFAULTED, and that is
 *   deliberate: scripts/test-next-memory-ingest-text.js executes this function
 *   with the estimate alone, and a required second argument would make the
 *   money assertions depend on a fixture for the domain picker.
 */
function renderQueueEstimate(est, opts) {
  const fileList = resolveEstimateFileList(est, state.selectedFiles);
  const rejected = Array.isArray(est.files && est.files.rejected) ? est.files.rejected : [];
  const keyFactsNames = new Set(Array.isArray(est.files && est.files.keyFactsReread) ? est.files.keyFactsReread : []);
  const noCallByName = new Map((Array.isArray(est.files && est.files.noCall) ? est.files.noCall : [])
    .filter((e) => e && typeof e.name === 'string').map((e) => [e.name, String(e.reason || '')]));
  const count = (est.files && Number.isFinite(est.files.count)) ? est.files.count : fileList.length;
  const totalBytes = est.files && est.files.totalBytes;
  // ONE SPELLING OF THE MODEL (v3.72.1, truth audit F15): the run line's own
  // labels when the server sent them, so the header, the run line and the ⓘ
  // basis name the same model the same way. The raw ids are the fallback for
  // a server that sends no `runsOn`.
  const ro = (est.runsOn && typeof est.runsOn === 'object') ? est.runsOn : {};
  const provider = escapeHtml(ro.providerLabel || est.provider || 'unknown provider');
  const model = escapeHtml(ro.modelLabel || est.model || 'unknown model');
  const est2 = est.estimate || {};
  const costRange = estimateCostText(est2, est.runsOn);
  const tokIn = formatTokenRange(est2.inputTokensLow, est2.inputTokensHigh);
  const tokOut = formatTokenRange(est2.outputTokensLow, est2.outputTokensHigh);
  const callsN = (typeof est2.calls === 'number' && Number.isFinite(est2.calls) && est2.calls >= 0) ? est2.calls : null;
  const tokensValue = tokIn + ' in / ' + tokOut + ' out' +
    (callsN === null ? '' : ' · ' + callsN.toLocaleString('en-US') + ' AI call' + (callsN === 1 ? '' : 's'));
  const warnings = Array.isArray(est.warnings) ? est.warnings : [];

  const rejectedHtml = rejected.length
    ? '<div class="ing-queue-section">' +
        '<div class="ing-queue-section-label">Won’t be included</div>' +
        '<ul class="ing-queue-file-list">' + rejected.map(renderQueueRejectedItem).join('') + '</ul>' +
      '</div>'
    : '';

  const fileListHtml =
    '<div class="ing-queue-section">' +
      '<div class="ing-queue-section-label">Will be added (largest first)</div>' +
      '<ul class="ing-queue-file-list" id="ing-queue-file-list">' +
        fileList.map((f) => renderQueueFileListItem(f, { removable: true, noCall: noCallByName.get(f && f.name) || null, keyFacts: keyFactsNames.has(f && f.name) })).join('') +
      '</ul>' +
    '</div>';

  // A WARNING ON A SPENDING SURFACE. renderStatus, unfolded and above the
  // Start button, never an explainer: v3.16.1's rule is that a warning behind
  // a click is not a warning, and this is the exact surface that rule was
  // learned on. The component makes hiding these structurally awkward — there
  // is no parameter that puts toned text inside a fold — and nothing here
  // works around that.
  //
  // The estimator can emit several; they are one finding about one batch, so
  // they are one box with the lines as its detail rather than N stacked boxes
  // competing with the Start button.
  const warningsHtml = warnings.length
    ? renderStatus({
        state: 'attention',
        title: warnings.length === 1 ? 'Before you start' : 'Before you start (' + warnings.length + ' notes)',
        detail: warnings.map((w) => String(w)).join(' · '),
      })
    : '';

  // ── THE FULL BASIS IS BEHIND THE ⓘ; THE SPEND CAVEAT IS NOT ──────────────
  // `basis` is 140-226 words and rendered as the readout's provenance line —
  // --text-2xs monospace, about sixteen lines of it — directly under the one
  // figure on this screen a user is deciding on. It is the v3.54.0 help
  // pattern's exact case: a ≤20-word lede in the role, the full account behind
  // the mark.
  //
  // WHAT DOES NOT FOLD. settings.js records the rule from v3.16.1 — warnings,
  // costs, spend figures and irreversibility never go in an info panel — so
  // `basisLede` carries the caveat that actual spend can land above the range,
  // and it is the visible provenance. The estimator's own warnings were
  // already unfoldable (renderStatus, above the Start button) and stay that
  // way. If the server sends no lede, the FULL basis goes back in the
  // provenance line: a long sentence is worse than a short one, and both are
  // better than a spending screen that says nothing about its own accuracy.
  const basisLede = typeof est2.basisLede === 'string' ? est2.basisLede.trim() : '';
  const basisFull = typeof est2.basis === 'string' ? est2.basis.trim() : '';
  const provenance = basisLede || basisFull || undefined;
  // ONE estimate card exists at a time (renderQueueSection returns the panel
  // instead of the gate the moment a job exists), so a fixed id is
  // document-unique by construction — which is what renderInfoMark's contract
  // asks for. A counter would make this renderer's output differ between two
  // calls with identical input, which is worse for no gain.
  const basisMark = (basisLede && basisFull)
    ? renderInfoMark('ing-estimate-basis', 'How this estimate was worked out', basisFull)
    : { btn: '', panel: '' };

  return (
    '<div class="ing-queue-confirm-head">' +
      '<h3 class="ing-queue-confirm-title">Batch add — <span class="ing-num">' + count + '</span> file' + (count === 1 ? '' : 's') + '</h3>' +
      '<div class="ing-queue-confirm-sub">' + formatQueueBytes(totalBytes) + ' total · ' + provider + ' · ' + model + '</div>' +
    '</div>' +
    renderConfirmGrid(
      // LEFT — what you are about to spend on.
      (opts && opts.inputFields ? opts.inputFields : '') +
      rejectedHtml +
      fileListHtml,
      // RIGHT — the decision.
      (opts && opts.submitError ? opts.submitError : '') +
    // THE TWO FIGURES THIS WHOLE GATE EXISTS FOR, as instruments. They were a
    // hand-built label/value row: the label in body prose, the figure bolded
    // mono — close to right, and one more private description of a role the
    // app now has a single definition of. renderReadout puts the figure in
    // mono at full --text and steps the label back by SIZE and FAMILY, so the
    // cost stops competing with the sentence above it.
    //
    // ABSENT IS NOT ZERO: estimateCostText returns "free", "price not
    // published" or "cost unknown for this model" rather than a fabricated
    // $0.00 (v3.72.1; test-next-ingest-view.js §23), and renderReadout drops a
    // provenance line that was never supplied rather than printing "—".
      '<div class="ing-queue-estimate">' +
        renderReadoutGroup([
          { label: 'Estimated cost', value: costRange, provenance },
          { label: 'Estimated tokens', value: tokensValue },
        ]) +
        // THE RUN LINE, BESIDE THE READOUTS (v3.67.0). It adds what the two
        // readouts do not say — the model by its human label, and the one
        // door to change it — in the same words as every other AI action. The
        // readouts above stay the batch's decision figures, byte for byte:
        // the cap, over-run and paused banners key on them, not on this line.
        // '' for a server that sends no `runsOn`.
        renderRunsOn(est.runsOn, { id: 'ing-queue-runline' }) +
        (basisMark.btn
          ? '<div class="ing-queue-estimate-more">' +
              '<span class="ing-queue-estimate-more-label">How this range was worked out</span>' +
              basisMark.btn +
            '</div>' + basisMark.panel
          : '') +
      '</div>' +
      warningsHtml +
      '<div class="ing-field ing-queue-budget-row">' +
        '<label class="ing-label" for="ing-queue-budget">Budget cap (optional)</label>' +
        '<input type="number" class="ing-select ing-queue-budget-input" id="ing-queue-budget" min="0" step="0.01" placeholder="No cap" value="' + escapeHtml(state.queueBudgetInput) + '">' +
      '</div>' +
      '<label class="ing-queue-overwrite-row"><input type="checkbox" class="cur-check" id="ing-queue-overwrite"' + (state.queueOverwriteInput ? ' checked' : '') + '> <span>Overwrite existing pages for files already added</span></label>' +
      '<div class="ing-queue-confirm-actions">' +
        // sparkles marks a token-spending action (design rule), paired here
        // with the real "Estimated cost" row already rendered above — the
        // pairing the design asks for, unlike the single-file Ingest button.
        // `btn-ai` for the same reason the single-file button takes it, and
        // with more force: this one has a priced estimate beside it, so the
        // tint and the figure say the same thing. Its two neighbours stay
        // --control-md so the row reads as one strip of controls.
        // No key: disabled — never hidden — and described by the run line
        // above, which says why and opens Providers & keys.
        '<button type="button" class="btn btn-ai" id="ing-queue-start-btn"' +
          (state.queueSubmitting ? ' disabled' : aiActionDisabledAttrs(est.runsOn, 'ing-queue-runline')) + '>' +
          icon('sparkles', 14) + ' ' + (state.queueSubmitting ? 'Uploading…' : 'Start batch') +
        '</button>' +
        '<button type="button" class="btn btn-secondary" id="ing-queue-addmore-btn">Add more files</button>' +
        '<button type="button" class="btn btn-ghost" id="ing-queue-clear-btn">Clear all</button>' +
      '</div>'
    )
  );
}

// `opts.removable` adds a per-row remove control, keyed on name+size (the
// same identity dedupeQueueFiles uses) via data attributes the delegated
// click handler in wireQueueListeners reads back.
function renderQueueFileListItem(entry, opts) {
  const name = escapeHtml(sanitizeDisplayName(entry && entry.name != null ? entry.name : ''));
  const size = formatQueueBytes(entry && entry.bytes);
  const removable = !!(opts && opts.removable);
  const rawName = entry && entry.name != null ? String(entry.name) : '';
  const rawBytes = entry && Number.isFinite(entry.bytes) ? String(entry.bytes) : '';
  const removeBtn = removable
    ? '<button type="button" class="ing-queue-file-remove" data-name="' + escapeHtml(rawName) + '" data-bytes="' + escapeHtml(rawBytes) + '" title="Remove this file" aria-label="Remove ' + name + '">' + icon('x', 12) + '</button>'
    : '';
  // A file the estimate priced at $0 because it will finish without an AI call says so
  // (the server's `files.noCall` reason, passed in by renderQueueEstimate).
  const note = queueRowNote(opts && opts.noCall, !!(opts && opts.keyFacts));
  const noteHtml = note ? '<span class="ing-queue-file-reason">' + escapeHtml(note) + '</span>' : '';
  return '<li class="ing-queue-file-item"><span class="ing-queue-file-name">' + name + '</span><span class="ing-queue-file-size">' + size + '</span>' + noteHtml + removeBtn + '</li>';
}

function renderQueueRejectedItem(entry) {
  const name = escapeHtml(sanitizeDisplayName(entry && entry.name != null ? entry.name : ''));
  const reason = escapeHtml(entry && entry.reason != null ? entry.reason : 'not supported');
  return '<li class="ing-queue-file-item ing-queue-file-rejected"><span class="ing-queue-file-name">' + name + '</span><span class="ing-queue-file-reason">' + reason + '</span></li>';
}

// ── Rendering — live/terminal job panel ────────────────────────────────
//
// computeQueueStatusCounts (the no-item-lost bucketing invariant) and
// computeQueueSpentLabel (in-progress-zero vs terminal-zero) are now
// IMPORTED from ../shared/ingest-queue-logic.js, not reimplemented here —
// see this file's own header comment and the shared module's for why
// (both are pure logic, no markup, so they belong on the byte-identical-
// copy contract with the other 11, not on this file's reimplement-the-
// markup side of the line).

/**
 * A paused batch — state, said without a sentence of our own.
 *
 * `pausedReasonCopy` (shared/ingest-queue-logic.js) stays the ONE source of
 * the words; only their TREATMENT moves to the shared status role. A pause is
 * `attention`, never `danger`: every reason in that table is recoverable and
 * says so ("Nothing was lost", "resume when ready"), and dressing a resumable
 * pause as a failure is the mistake shared/text.js's own status docblock
 * records its precedent avoiding.
 *
 * The rail carries the tone as a BORDER (floor 3:1, which --attention-text
 * clears in both themes) while the words stay at --text / --text-2, which
 * clear the 4.5:1 text floor — where the amber-on-tint TEXT this banner used
 * measures 3.21:1 in the light theme.
 *
 * `pausedMessage` is the server's own account of the pause and is appended to
 * the copy's body rather than dropped: it is the line that names WHICH file or
 * WHICH provider, and it is the one part a user can act on. Absent is not
 * zero — when the server sent none, nothing extra is rendered.
 */
// ── SPEND vs THE CAP (P5, v3.66.0) ─────────────────────────────────────
// The batch's one real budget: `budgetUsd`, the cap the user typed, forwarded
// by toWire (src/brain/ingest-queue.js). `createJob` REFUSES a cap it cannot
// price, so a non-null budget is always a real number — and a null one means
// there is NO denominator, so no bar (design rule 6: a bar against nothing is
// decoration).
//
// OVER-RUN IS REACHABLE. The cap is tested BETWEEN items, never mid-item, so
// the item that crosses it finishes and is charged. `spent > budget` is
// therefore a real outcome, and it is the ONLY one that turns the bar danger
// (renderDepthCell's own rule) — and then the same fact is said in words,
// unfolded, by `renderQueueOutcomeBanner` (v3.16.1).
//
// THE QUALIFIERS ARE THE DONE SUMMARY'S, WORD FOR WORD: `spendIsEstimated`
// renders "approx. " and wins over `spendIsLowerBound`'s "at least " (an
// estimate share can read ABOVE real spend, so it is never a floor). They sit
// OUTSIDE the depth cell as prose — this view's rule that the NUMBER is mono,
// not the sentence around it.
//
// Returns null when there is no cap, so every caller has one test for "no
// denominator".
/**
 * THE batch spend reading, for the panel's head line AND the done summary
 * (v3.72.1, truth audit F1 + F8). Before this the head line used the byte-
 * pinned computeQueueSpentLabel (`$0.0123 spent`, 4 dp, no qualifier) while
 * the summary under it said `approx. $0.01 spent` — one fact, two formats,
 * and only one of them honest. Now both read this.
 *
 * Returns `{ pending, text }` when there is no figure to show, else
 * `{ qualifier, figure, note }`:
 *   · `job.spendUnknown` and nothing measured -> "spend: price not published" — the
 *     single-file path's words. A billed batch on a model with no published
 *     price used to read "approx. $0.00 spent", i.e. free.
 *   · `job.spendUnknown` with a measured part -> "at least $X" + a note: the
 *     counted dollars were billed, the unpriced items' cost is missing.
 *   · otherwise the honest figure, "approx." for an estimate share, "at
 *     least" for a measured partial (estimated wins), exactly as before.
 *   · a zero on a RUNNING batch before any item has settled -> "spend so far:
 *     pending first file" (v3.3.1). Once an item HAS settled, a zero is a
 *     measured zero and is shown as one.
 */
function queueSpendReading(job, isTerminal) {
  const items = Array.isArray(job && job.items) ? job.items : [];
  const spent = (job && typeof job.spentUsd === 'number' && Number.isFinite(job.spentUsd)) ? job.spentUsd : null;
  const unknown = !!(job && job.spendUnknown === true);
  if (unknown && !(spent > 0)) return { pending: false, text: 'spend: price not published' };
  const anySettled = items.some((i) => i && (i.status === 'done' || i.status === 'failed' || i.status === 'cancelled'));
  if (!isTerminal && !anySettled && !(spent > 0)) return { pending: true, text: 'spend so far: pending first file' };
  if (spent === null) return { pending: false, text: '—' };
  const qualifier = unknown ? 'at least '
    : (job && job.spendIsEstimated === true) ? 'approx. '
    : (job && job.spendIsLowerBound === true) ? 'at least '
    : '';
  return {
    qualifier,
    figure: formatUsdHonest(spent),
    note: unknown ? 'some files ran on a model with no published price' : '',
  };
}

/** The reading as HTML: the qualifier and note are prose, the figure is mono. */
function queueSpendHtml(r) {
  if (r.text !== undefined) return escapeHtml(r.text);
  return escapeHtml(r.qualifier) + '<span class="ing-num">' + escapeHtml(r.figure) + '</span> spent' +
    (r.note ? ' (' + escapeHtml(r.note) + ')' : '');
}

function queueBudgetFacts(job) {
  const budget = (job && typeof job.budgetUsd === 'number' && Number.isFinite(job.budgetUsd) && job.budgetUsd > 0)
    ? job.budgetUsd : null;
  if (budget === null) return null;
  const spent = (job && typeof job.spentUsd === 'number' && Number.isFinite(job.spentUsd)) ? job.spentUsd : null;
  const qualifier = spent === null ? ''
    : (job.spendIsEstimated === true) ? 'approx. '
    : (job.spendIsLowerBound === true) ? 'at least '
    : '';
  return {
    budget,
    spent,
    qualifier,
    capText: formatUsdHonest(budget),
    spentText: spent === null ? null : formatUsdHonest(spent),
    over: spent !== null && spent > budget,
  };
}

// The head line's spend reading when a cap is set: qualifier (prose), the
// figure in a depth cell against the cap, then "spent of the $X cap". Before
// the first item has charged anything on a running batch, the bar is REFUSED
// (v3.3.1's "pending first file" stays — an empty bar there would read as a
// measured zero) and the cap is still named, so the denominator is never a
// secret.
function queueBudgetSpendHtml(facts, isTerminal, pendingLabel) {
  const cap = '<span class="ing-num">' + escapeHtml(facts.capText) + '</span>';
  // `pendingLabel` is queueSpendReading's pending text, or null once a file
  // has settled (a measured zero then draws as one).
  const charged = facts.spent !== null && (facts.spent > 0 || isTerminal || !pendingLabel);
  if (!charged) {
    return '<span class="ing-num">' + escapeHtml(pendingLabel) + '</span> · ' + cap + ' cap';
  }
  return escapeHtml(facts.qualifier) +
    '<span class="ing-queue-spend">' + renderDepthCell({
      value: facts.spentText,
      amount: facts.spent,
      budget: facts.budget,
      label: facts.qualifier + facts.spentText + ' spent of the ' + facts.capText + ' cap',
    }) + '</span>' +
    ' spent of the ' + cap + ' cap';
}

// THE OUTCOME, ONE BLOCK (v3.66.0, orchestrator screen review). A batch
// that stopped at its cap has ONE outcome block, not two: through the first
// cut of P5 an over-run painted a red "Over the spending cap" block AND the
// amber "Paused — budget cap reached" banner beneath it, carrying the same
// fact in two number formats (the server's 4-dp `pausedMessage` beside the
// honest formatter's 2-dp). Now:
//   · paused for the BUDGET, with a cap in hand -> this block REPLACES the
//     generic banner: danger when spend EXCEEDED the cap (an over-run, said in
//     words), attention when it merely reached it. Every figure goes through
//     `formatUsdHonest`; the server's 4-dp `pausedMessage` is not repeated.
//   · paused for any other reason -> the unchanged `renderQueuePausedBanner`
//     (every other pause is recoverable and stays attention).
//   · NOT paused but over (a finished batch whose last file crossed the cap)
//     -> the same sentence, danger, as the only outcome block.
// Full panel width in every arm: renderStatus is emitted bare, exactly as the
// paused banner always was, never inside the narrower `.ing-status-block`.
function queueCapSentence(facts) {
  const q = facts.qualifier;
  if (facts.over) {
    return q + facts.spentText + ' spent, ' + q + formatUsdHonest(facts.spent - facts.budget) +
      ' over the ' + facts.capText + ' cap. The cap is checked between files, so the file that crossed it finished and was charged.';
  }
  return q + (facts.spentText || '$0.00') + ' spent of the ' + facts.capText + ' cap.';
}

function renderQueueOutcomeBanner(job, facts) {
  const paused = job && job.status === 'paused';
  if (paused && job.pausedReason === 'budget' && facts) {
    const copy = pausedReasonCopy('budget');
    return renderStatus({
      state: facts.over ? 'danger' : 'attention',
      title: facts.over ? 'Paused — over the spending cap' : copy.title,
      detail: queueCapSentence(facts) + ' ' + copy.body,
    });
  }
  if (paused) return renderQueuePausedBanner(job);
  if (facts && facts.over) {
    return renderStatus({ state: 'danger', title: 'Over the spending cap', detail: queueCapSentence(facts) });
  }
  return '';
}

/**
 * pausedReasonCopy (byte-pinned to app.js) with ONE correction (v3.72.1,
 * truth audit F14): the consecutive-failure title's count comes from the
 * server's own CONSECUTIVE_FAILURE_LIMIT (`job.consecutiveFailureLimit`), not
 * the pinned literal "3" — which a change to the constant would have left
 * telling the user the old number. An older server sends no field and the
 * pinned copy stands.
 */
function queuePausedCopy(job) {
  const copy = pausedReasonCopy(job && job.pausedReason);
  const limit = job && job.consecutiveFailureLimit;
  if (job && job.pausedReason === 'price') return { title: 'Paused: the price changed', body: 'Files that are done stay done.' }; // the message carries both prices
  if (job && job.pausedReason === 'consecutive_failures' && typeof limit === 'number' && Number.isInteger(limit) && limit > 0) {
    return { title: 'Paused — ' + limit + ' files failed in a row', body: copy.body };
  }
  return copy;
}

// v3.99.2: the server translates `pausedMessage` / `failReason` at the wire
// (ingest-queue.js toWire) and sends the raw text beside it as the wire-only
// `pausedDetail` / `failDetail`, with `pausedCode` / `failCode`. The texts are
// shown as sent; the support line appears only when there is one.
function renderQueuePausedBanner(job) {
  const copy = queuePausedCopy(job);
  const extra = (job && typeof job.pausedMessage === 'string' && job.pausedMessage.trim())
    ? ' ' + job.pausedMessage.trim() : '';
  const support = (job && (job.pausedDetail || job.pausedCode))
    ? supportLineText(job.pausedDetail || '', job.pausedCode || '') : '';
  return renderStatus({
    state: 'attention',
    title: copy.title,
    detail: copy.body + extra,
    ...(support ? { support } : {}),
  });
}

function renderQueueDoneSummary(job) {
  const items = Array.isArray(job && job.items) ? job.items : [];
  const counts = computeQueueStatusCounts(items);
  const doneN = counts.known.done;
  const failedN = counts.known.failed;
  const skippedN = counts.known.skipped;
  const cancelledN = counts.known.cancelled;

  // A CANCELLED batch's untouched items are still sitting at 'pending' on
  // the server (cancel doesn't relabel them) — that's the batch behaving
  // exactly as asked, not an anomaly, so it must not render through the
  // amber unaccounted styling. A FAILED job's leftover pending items are
  // genuinely unexpected and keep it; only 'cancelled' is carved out.
  const isCancelled = job && job.status === 'cancelled';
  const notStartedN = isCancelled ? (counts.other.pending || 0) : 0;
  const otherSpans = Object.keys(counts.other)
    .filter((k) => !(isCancelled && k === 'pending'))
    .sort()
    .map((k) => '<span class="ing-queue-done-unaccounted"><span class="ing-num">' + counts.other[k] + '</span> ' + escapeHtml(k) + '</span>')
    .join('');
  const notStartedSpan = notStartedN > 0 ? '<span><span class="ing-num">' + notStartedN + '</span> not started</span>' : '';

  // PAGES WRITTEN MEANS CHANGED (v3.72.1, truth audit F13). The raw path
  // count included every page writePage reported `unchanged`, so a re-ingest
  // that changed nothing said "14 pages written" here while the same file
  // ingested alone said every page was already up to date.
  const pageTally = items.reduce((t, i) => {
    const c = queueItemPageCounts(i);
    if (c) { t.written += c.written; t.unchanged += c.unchanged; }
    return t;
  }, { written: 0, unchanged: 0 });
  const pages = pageTally.written;
  const unchangedSpan = pageTally.unchanged > 0
    ? '<span><span class="ing-num">' + pageTally.unchanged + '</span> unchanged</span>'
    : '';
  const ranOnLine = queueRanOnLine(items);
  const noCallN = items.filter((i) => i && i.status === 'done' && i.noCall === true).length;
  const noCallSpan = noCallN > 0
    ? '<span><span class="ing-num">' + noCallN + '</span> needed no AI call</span>'
    : '';
  const warningsN = items.reduce((sum, i) => sum + (i && i.result && Number.isFinite(i.result.warningCount) ? i.result.warningCount : 0), 0);
  // COST HONESTY, two changes on one line's worth of readout:
  //
  //  (1) `toFixed(4)` rendered any real charge under $0.00005 as `$0.0000`,
  //      i.e. a paid batch reported as free. formatUsdHonest renders
  //      `< $0.0001` instead; a genuine zero still reads `$0.00`.
  //
  //  (2) A batch containing a CANCELLED or FAILED item can no longer claim
  //      its total is exact. The queue now attributes the spend those items
  //      really incurred (see chargePartialSpend in src/brain/ingest-queue.js)
  //      but the provider call that was in flight at the moment of the abort
  //      never completed, so it is not in the totals — the figure is a
  //      measured LOWER BOUND, and the panel that read `Finished · $0.0094
  //      spent` after a mid-document cancel was stating a precise-looking
  //      number that was ~35-40% low.
  //
  //  (3) THERE ARE TWO WAYS TO BE INEXACT AND THEY NEED DIFFERENT WORDS.
  //      This line rendered "at least" from `spendIsEstimated`, which is the
  //      flag for the OTHER case: a model with no published price, charged a
  //      share of `estimate.usdHigh`. usdHigh is the no-caching end of an
  //      estimate, not a bound — measured at 66.8% of actual on Anthropic,
  //      i.e. the displayed figure can be ~50% ABOVE real spend. Prefixing
  //      THAT with "at least" asserts a floor that does not exist, which is
  //      the same class of error as the precise-looking figure in (2), just
  //      pointing the other way.
  //
  //      So: `spendIsLowerBound` (a MEASURED partial — every counted dollar
  //      was billed, only the in-flight call is missing) renders "at least ";
  //      `spendIsEstimated` (an ESTIMATE SHARE — could be high or low)
  //      renders "approx. ". Estimated WINS when both are set: the weaker
  //      claim is the true one, and "at least" over a possibly-inflated
  //      number is the reading we must never produce.
  //
  // The qualifier sits OUTSIDE the <span class="ing-num"> below: it is prose,
  // and this view's rule is that the NUMBER is monospace, not the sentence
  // around it (same reasoning as the per-count spans beside it).
  //
  // v3.72.1: the words now come from queueSpendReading, the SAME reading the
  // head line uses — including "price not published" for an unpriced batch.
  const spentHtml = queueSpendHtml(queueSpendReading(job, true));
  const capFacts = queueBudgetFacts(job);
  const capSpan = capFacts ? '<span>of the <span class="ing-num">' + escapeHtml(capFacts.capText) + '</span> cap</span>' : '';
  const healthStr = formatHealthCounts(job && job.health && job.health.counts);
  const healthLine = (job && job.health)
    ? '<div class="ing-queue-done-health">Health scan: ' + (healthStr ? escapeHtml(healthStr) : 'no issues found') + ' — see Health inside the <strong>Domains</strong> view.</div>'
    : '';
  // A job-level failure (domain deleted, renamed, or converted to a
  // read-only Shared Brain mirror while the batch sat paused) sets
  // job.failReason server-side and the whole batch stops.
  const failReasonLine = (job && job.status === 'failed' && typeof job.failReason === 'string' && job.failReason)
    ? '<div class="ing-queue-done-fail-reason"><strong>Batch failed:</strong> ' + escapeHtml(job.failReason) + '</div>' +
      ((job.failDetail || job.failCode) ? renderErrorDetail(job.failDetail || '', job.failCode || '') : '')
    : '';

  // Every count/dollar figure here is a number, so — per the design's
  // "numbers are always monospace and always exact" — each gets its own
  // <span class="ing-num">, not one blanket class on the whole row (these are
  // short "N label" phrases, same reasoning as formatIngestDoneLabelHtml).
  return (
    '<div class="ing-queue-done-summary">' +
      failReasonLine +
      '<div class="ing-queue-done-totals">' +
        '<span><span class="ing-num">' + doneN + '</span> done</span>' +
        noCallSpan +
        '<span><span class="ing-num">' + failedN + '</span> failed</span>' +
        '<span><span class="ing-num">' + skippedN + '</span> skipped</span>' +
        '<span><span class="ing-num">' + cancelledN + '</span> stopped</span>' +
        notStartedSpan +
        otherSpans +
        '<span><span class="ing-num">' + pages + '</span> page' + (pages === 1 ? '' : 's') + ' written</span>' +
        unchangedSpan +
        '<span><span class="ing-num">' + warningsN + '</span> warning' + (warningsN === 1 ? '' : 's') + '</span>' +
        '<span>' + spentHtml + '</span>' +
        // The cap, in WORDS, when one was set (P5). The BAR is drawn once, on
        // the panel's head line above this summary — one fact, one bar.
        capSpan +
      '</div>' +
      ranOnLine +
      healthLine +
      renderNewPagesLine(items.reduce((sum, i) => {
        const c = i && i.result && i.result.newPagesToCompare;
        return c ? { newPages: sum.newPages + (c.newPages || 0), comparable: sum.comparable + (c.comparable || 0) } : sum;
      }, { newPages: 0, comparable: 0 })) +
    '</div>'
  );
}

/**
 * One item's page counts from the writePage change records the queue already
 * summarised (`result.changeCounts`): written = created + updated. A manifest
 * from before changeCounts existed falls back to the raw `pagesWritten`,
 * which is all it knows. null for an item with no result.
 */
function queueItemPageCounts(item) {
  const r = item && item.result;
  if (!r || typeof r !== 'object') return null;
  const c = r.changeCounts;
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  if (c && typeof c === 'object') {
    return { created: n(c.created), updated: n(c.updated), written: n(c.created) + n(c.updated), unchanged: n(c.unchanged), exact: true };
  }
  const raw = n(r.pagesWritten);
  return { created: null, updated: null, written: raw, unchanged: 0, exact: false };
}

/**
 * "Ran on <model>" for the batch (v3.72.1, truth audit F12), from the model
 * each finished item ACTUALLY billed (`item.ranOn`), not the estimate-time
 * model in the confirm header. Every distinct model is named, and a fallback
 * says so in the single-file path's words. '' when no item recorded one.
 */
function queueRanOnLine(items) {
  const seen = new Set();
  let fellBack = false;
  for (const i of items) {
    const r = i && i.ranOn;
    if (!r || !r.model) continue;
    seen.add(r.modelLabel || r.model);
    if (r.fallbackFrom) fellBack = true;
  }
  if (!seen.size) return '';
  const names = [...seen].map((label) => '<span class="ing-name">' + escapeHtml(label) + '</span>');
  return '<div class="ing-queue-done-ranon">Ran on ' + names.join(', ') +
    (fellBack ? ' (your model was unavailable for some files)' : '') + '</div>';
}

// Defect #2 fix, ported: cancelRequested/pauseRequested are read straight
// off the job SNAPSHOT (never local click-state alone), so a second tab —
// or a page reload — sees the identical "Cancelling…"/"Pausing…"
// treatment. `state.queueActionBusy` only covers the narrow round-trip
// BEFORE the server has even acknowledged the request; the authoritative
// state afterward is always the snapshot's own flags. TERMINAL STATUS
// ALWAYS BEATS a stale flag: this function returns empty controls/notice
// the instant isQueueTerminal(job.status) is true, regardless of what
// cancelRequested/pauseRequested still say on that same wire frame (a
// real frame can carry status:'cancelled' AND cancelRequested:true
// simultaneously — see the file-header comment).
function computeQueueInFlight(job) {
  if (!job || isQueueTerminal(job.status)) return { noticeHtml: '', controlsHtml: '' };
  const cancelRequested = job.cancelRequested === true;
  const pauseRequested = job.pauseRequested === true;
  const actionBusy = state.queueActionBusy;
  const noticeHtml = (job.status === 'running' && (cancelRequested || pauseRequested))
    ? '<div class="ing-queue-inflight-notice">' +
        (cancelRequested ? 'Cancelling — stopping the current file now.' : 'Pausing after the current file…') +
      '</div>'
    : '';
  // A cancel in flight makes Pause moot too — clicking it while the
  // server is already tearing the job down would just race a pause
  // request against a cancel that's about to win. pauseRequested alone
  // must NOT block escalating straight to Cancel.
  const pauseDisabled = pauseRequested || cancelRequested || actionBusy === 'pause' || actionBusy === 'cancel';
  const cancelDisabled = cancelRequested || actionBusy === 'cancel';
  const primaryBtn = job.status === 'running'
    ? '<button type="button" class="btn btn-secondary" id="ing-queue-pause-btn"' + (pauseDisabled ? ' disabled' : '') + '>' +
        (pauseRequested || actionBusy === 'pause' ? 'Pausing…' : 'Pause') + '</button>'
    : '<button type="button" class="btn btn-primary" id="ing-queue-resume-btn"' + (actionBusy === 'resume' ? ' disabled' : '') + '>' +
        (actionBusy === 'resume' ? 'Starting…' : (job.status === 'pending' ? 'Start' : 'Resume')) + '</button>';
  const controlsHtml =
    '<div class="ing-queue-panel-controls">' +
      primaryBtn +
      '<button type="button" class="btn btn-ghost" id="ing-queue-cancel-btn"' + (cancelDisabled ? ' disabled' : '') + '>' +
        (cancelRequested || actionBusy === 'cancel' ? 'Cancelling…' : 'Cancel') +
      '</button>' +
    '</div>';
  return { noticeHtml, controlsHtml };
}

function renderQueueItemRow(item, opts) {
  const idx = item && Number.isFinite(item.idx) ? item.idx : 0;
  const name = escapeHtml(sanitizeDisplayName(item && item.name != null ? item.name : ''));
  const size = formatQueueBytes(item && item.bytes);
  const jobTerminal = !!(opts && opts.jobTerminal);
  const meta = statusPillMeta(item && item.status, jobTerminal);
  const isRunning = item && item.status === 'running';
  const isFailedItem = item && item.status === 'failed';
  const isCancelledItem = item && item.status === 'cancelled';
  // ── THE SAME FAILURE, THE SAME BLOCK, IN THE BATCH LIST ────────────────
  // A batch item that died of MODEL_GONE died of the thing no retry can fix,
  // and the row is where the user is looking. Dispatched on the CODE the wire
  // carries (`errorCode`), never on the message text — the same rule
  // renderIngestFailure states, and the reason the queue's own transient
  // classifier is a structured tag rather than a `/\b429\b/`. A build whose
  // backend does not send the field simply renders the ordinary error line,
  // which is the degrade-quietly direction.
  // v3.99.2: the wire's `error` is the plain sentence and `errorDetail` the
  // raw text behind it; an older server's raw `error` is translated here.
  const itemErr = (item && item.error)
    ? userMessageFrom({ error: item.error, detail: typeof item.errorDetail === 'string' ? item.errorDetail : '' })
    : { error: '', detail: '' };
  const errorLine = (isFailedItem && item.errorCode === 'MODEL_GONE' && item.error)
    ? '<div class="ing-queue-item-error ing-model-gone" data-ingest-error-code="MODEL_GONE">' +
        '<div class="ing-model-gone-head">' + icon('alertTriangle', 13) +
          '<b>The build model is gone</b></div>' +
        '<p class="ing-model-gone-body">' + escapeHtml(itemErr.error) + '</p>' +
        renderErrorDetail(itemErr.detail, item.errorCode) +
        '<div class="ing-model-gone-actions">' +
          '<button type="button" class="btn btn-secondary btn-xs" id="ing-queue-model-gone-settings">' +
            'Open Settings › AI model &amp; keys</button>' +
        '</div>' +
      '</div>'
    : ((isFailedItem || isCancelledItem) && item.error)
    ? '<div class="ing-queue-item-error' + (isCancelledItem ? ' ing-queue-item-stopped-msg' : '') + '">' + escapeHtml(itemErr.error) +
        renderErrorDetail(itemErr.detail, item.errorCode || itemErr.code) + '</div>'
    : '';
  // Per row, the SAME change counts as the summary (F13): new / updated /
  // unchanged, never one raw path count that includes untouched pages.
  const pc = queueItemPageCounts(item);
  let pagesHtml;
  if (pc && pc.exact) {
    const bits = [];
    if (pc.created) bits.push('<span class="ing-num">' + pc.created + '</span> new');
    if (pc.updated) bits.push('<span class="ing-num">' + pc.updated + '</span> updated');
    if (pc.unchanged) bits.push('<span class="ing-num">' + pc.unchanged + '</span> unchanged');
    pagesHtml = (pc.written === 0 && pc.unchanged > 0) ? 'no changes — every page was already up to date'
      : bits.length ? bits.join(' · ') : '<span class="ing-num">0</span> pages';
  } else {
    const w = pc ? pc.written : 0;
    pagesHtml = '<span class="ing-num">' + w + '</span> page' + (w === 1 ? '' : 's');
  }
  // NO AI CALL (2026-11-07): the server sets `noCall` from the measured call count, on a
  // done item only. Said plainly, instead of a bare "Done — 0 pages"; a page the run
  // repaired for free is still counted.
  if (item && item.status === 'done' && item.noCall === true) {
    const w = pc ? pc.written : 0;
    pagesHtml = 'No AI call was needed, so nothing was spent' +
      (w > 0 ? ' · <span class="ing-num">' + w + '</span> page' + (w === 1 ? '' : 's') + ' repaired' : '');
  }
  const resultLine = (item && item.status === 'done' && item.result)
    ? '<div class="ing-queue-item-result">' + escapeHtml(sanitizeDisplayName(item.result.title || item.name || '')) + ' — ' + pagesHtml + '</div>'
    : '';
  return (
    '<li class="ing-queue-item-row" data-queue-idx="' + idx + '">' +
      '<div class="ing-queue-item-head">' +
        '<span class="ing-queue-item-name">' + name + '</span>' +
        '<span class="ing-queue-item-size">' + size + '</span>' +
        '<span class="ing-queue-item-pill ' + meta.cls + '">' + escapeHtml(meta.label) + '</span>' +
      '</div>' +
      // The per-item ring. Rendered EMPTY on the initial snapshot even for
      // a running item: the SSE item-progress frame for it may not have
      // arrived yet, and inventing a stage here would be exactly the lie
      // the outer ring exists to prevent. updateQueueItemProgress fills it
      // the moment the server actually reports something.
      '<div class="ing-queue-item-progress' + (isRunning ? '' : ' ing-hidden') + '">' +
        (isRunning
          ? progressRingHtml({
            stages: INGEST_STAGES, stage: 0, stageProgress: 0, size: 20,
            label: '', className: 'pring-sm ing-queue-item-ring',
          })
          : '') +
      '</div>' +
      errorLine +
      resultLine +
    '</li>'
  );
}

// Defect #3 fix, ported: Dismiss only ever renders when isQueueTerminal —
// structurally cannot appear alongside the live Pause/Resume/Cancel
// controls above, since computeQueueInFlight independently returns empty
// controls for the same terminal check. Both booleans are derived from
// the SAME isQueueTerminal() helper (not two hand-duplicated status
// checks, unlike app.js's three separate inline checks) — a smaller
// drift surface for the same guarantee app.js's own audit comment
// describes as "weaker than one shared gate", without fully closing it.
function renderQueuePanel(job) {
  const isTerminal = isQueueTerminal(job.status);
  const items = Array.isArray(job.items) ? job.items : [];
  const settledCount = items.filter((i) => i && (i.status === 'done' || i.status === 'failed' || i.status === 'skipped' || i.status === 'cancelled')).length;
  const spendReading = queueSpendReading(job, isTerminal);
  const budgetFacts = queueBudgetFacts(job);

  const itemProgressText = isTerminal
    ? 'Finished'
    : ('Item <span class="ing-num">' + Math.min(settledCount + 1, items.length) + '</span> of <span class="ing-num">' + items.length + '</span>');
  // Overall batch progress is a PLAIN PERCENTAGE, not a staged ring: the
  // stages of a batch are its files, and settled/total is a real, exact
  // count the server already gives us. Before the first item settles it is
  // 0 — a real zero, not an unknown — so `value` is a number rather than
  // null, and the orbit is what says the batch is alive.
  //
  // The spend reading is queueSpendReading's (v3.72.1): an in-progress zero
  // before any file settles reads "spend so far: pending first file", never a
  // misleading $0.0000 (v3.3.1); an unpriced batch reads "price not
  // published", never $0.00. The ring sits BESIDE that line, it does not
  // replace it.
  const overallValue = items.length > 0 ? (settledCount / items.length) * 100 : 0;
  const headerHtml =
    '<div class="ing-queue-panel-head">' +
      progressRingHtml({
        value: overallValue,
        // A cancelled batch is terminal with items that never started, so
        // settled/total never reaches 100. The orbit must still stop: the
        // work is over. The count stays truthful; only the liveness layer
        // is told the job ended.
        complete: isTerminal,
        size: 32,
        tone: isTerminal ? 'ok' : 'busy',
        center: 'none',
        className: 'ing-queue-panel-ring',
      }) +
      '<div class="ing-queue-panel-headtext">' +
        '<div class="ing-queue-panel-title">Batch add — <span class="ing-name">' + escapeHtml(job.domain || '') + '</span></div>' +
        '<div class="ing-queue-panel-sub">' +
          itemProgressText +
          ' · ' + (budgetFacts
            ? queueBudgetSpendHtml(budgetFacts, isTerminal, spendReading.pending ? spendReading.text : null)
            : queueSpendHtml(spendReading)) +
        '</div>' +
      '</div>' +
    '</div>';

  const streamErrorHtml = state.queueStreamError
    ? '<div class="ing-status-block">' +
        renderUserError({ error: state.queueStreamError, detail: errorDetailOf(state.queueStreamError) },
          { title: 'Lost the live connection to this batch' }) +
      '</div>'
    : '';
  // Files were dropped onto this panel, which has no drop zone. Say what
  // happened and what to do instead, rather than leaving the drag to
  // disappear — the whole point of the guard that caught it. `isTerminal`
  // picks the recovery sentence, because the two states have different ones.
  const dropIgnoredHtml = state.queueDropIgnored
    ? '<div class="ing-status-block">' +
        renderStatus({
          state: 'attention',
          title: 'Those files were not added',
          detail: isTerminal
            ? 'This batch has finished. Dismiss it to get the drop zone back, then drop them again.'
            : 'A batch is already running, and files cannot be added to one once it has started. Wait for it to finish, then drop them into the new batch.',
        }) +
      '</div>'
    : '';
  const pausedHtml = renderQueueOutcomeBanner(job, budgetFacts);
  const doneHtml = isTerminal ? renderQueueDoneSummary(job) : '';
  const { noticeHtml, controlsHtml } = computeQueueInFlight(job);

  const cancelConfirmHtml = (!isTerminal && state.queueCancelConfirmOpen)
    ? '<div class="ing-queue-panel-controls ing-queue-cancel-confirm">' +
        '<span>Cancel this batch? Items already added stay in the wiki; anything not started yet is skipped.</span>' +
        '<button type="button" class="btn btn-secondary" id="ing-queue-cancel-yes-btn"' + (state.queueActionBusy === 'cancel' ? ' disabled' : '') + '>' +
          (state.queueActionBusy === 'cancel' ? 'Cancelling…' : 'Yes, cancel') +
        '</button>' +
        '<button type="button" class="btn btn-ghost" id="ing-queue-cancel-no-btn"' + (state.queueActionBusy === 'cancel' ? ' disabled' : '') + '>Never mind</button>' +
      '</div>'
    : controlsHtml;

  const dismissHtml = isTerminal
    ? '<div class="ing-queue-terminal-actions"><button type="button" class="btn btn-ghost" id="ing-queue-dismiss-btn">Dismiss</button></div>'
    : '';

  const listHtml = '<ul class="ing-queue-item-list">' + items.map((item) => renderQueueItemRow(item, { jobTerminal: isTerminal })).join('') + '</ul>';

  return headerHtml + streamErrorHtml + dropIgnoredHtml + pausedHtml + noticeHtml + doneHtml + dismissHtml + cancelConfirmHtml + listHtml;
}

// ── Listeners ─────────────────────────────────────────────────────────
// Same discipline as wireListeners above — entered synchronously by real
// click/input events, myMountToken read fresh inside each handler body.
// Text/number inputs update `state` WITHOUT calling render() (matches
// sync.js's own setup-form inputs) — a full DOM rebuild on every
// keystroke would steal focus out from under the user's cursor.

function wireQueueListeners() {
  // Confirm gate
  const startBtn = document.getElementById('ing-queue-start-btn');
  if (startBtn) startBtn.addEventListener('click', () => beginQueueJob(myMountToken));
  const addMoreBtn = document.getElementById('ing-queue-addmore-btn');
  if (addMoreBtn) addMoreBtn.addEventListener('click', () => document.getElementById('ing-file-input')?.click());
  const clearBtn = document.getElementById('ing-queue-clear-btn');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    resetQueueSelection(myMountToken);
    // The button is gone with the batch it cleared: focus goes to the drop
    // zone that replaces it, never to body (v4.4.0 audit, minor 4).
    const a = document.activeElement;
    if (!a || a === document.body || !a.isConnected) document.getElementById('ing-drop-zone')?.focus();
  });
  const budgetInput = document.getElementById('ing-queue-budget');
  if (budgetInput) budgetInput.addEventListener('input', (e) => { state.queueBudgetInput = e.target.value; });
  const overwriteInput = document.getElementById('ing-queue-overwrite');
  // Overwrite changes which files will be skipped, so it changes the estimate.
  if (overwriteInput) overwriteInput.addEventListener('change', (e) => {
    state.queueOverwriteInput = !!e.target.checked;
    if (state.selectedFiles.length) startQueueSelection(myMountToken);
  });
  const fileListEl = document.getElementById('ing-queue-file-list');
  if (fileListEl) {
    // One delegated listener for every per-row remove button, rather than
    // one per row — the list is rebuilt wholesale on every render anyway.
    fileListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.ing-queue-file-remove');
      if (!btn) return;
      removeQueueFile(myMountToken, btn.dataset.name || '', btn.dataset.bytes || '');
    });
  }

  // Live/terminal job panel
  const jobId = state.queueJob && state.queueJob.jobId;
  const pauseBtn = document.getElementById('ing-queue-pause-btn');
  if (pauseBtn) pauseBtn.addEventListener('click', () => pauseQueueJob(myMountToken, jobId));
  const resumeBtn = document.getElementById('ing-queue-resume-btn');
  if (resumeBtn) resumeBtn.addEventListener('click', () => resumeQueueJob(myMountToken, jobId));
  const cancelBtn = document.getElementById('ing-queue-cancel-btn');
  if (cancelBtn) cancelBtn.addEventListener('click', () => { state.queueCancelConfirmOpen = true; render(myMountToken); });
  const cancelYesBtn = document.getElementById('ing-queue-cancel-yes-btn');
  if (cancelYesBtn) cancelYesBtn.addEventListener('click', () => confirmCancelQueueJob(myMountToken, jobId));
  const cancelNoBtn = document.getElementById('ing-queue-cancel-no-btn');
  if (cancelNoBtn) {
    cancelNoBtn.addEventListener('click', () => {
      state.queueCancelConfirmOpen = false;
      render(myMountToken);
      refreshQueueJob(myMountToken, jobId);
    });
  }
  const dismissBtn = document.getElementById('ing-queue-dismiss-btn');
  if (dismissBtn) dismissBtn.addEventListener('click', () => dismissQueuePanel(myMountToken));
}

// ═════════════════════════════════════════════════════════════════════════
// THE ADD TAB — "Your brain" › a domain › Add (owner-approved 2026-12-02:
// B-9, PROPOSAL Y5 and Y-S6; acceptance picture y4-domain-add.png)
// ═════════════════════════════════════════════════════════════════════════
//
// Hosted on a domain's own page this panel is ONE card and ONE list:
//
//   ┌ Drop sources here · PDF · Markdown · text · add several at once  [Choose files…] ┐
//   │ ▤ turing-1936.pdf   58 KB                          ≈ $0.02–0.05   Remove │
//   │ ▤ babbage.md        22 KB                          ≈ $0.01–0.03   Remove │
//   │ [✦ Add 2 to the wiki | ≈ $0.03–0.08]  Clear              AI model: X ⓘ  │
//   └───────────────────────────────────────────────────────────────────────────┘
//   ADDED RECENTLY
//   ▤ On Computable Numbers   2 days ago · 9 new pages · 4 updated     [1 note] ›
//
// WHAT CHANGED, AND WHAT DID NOT.
//   · Each staged file shows its OWN price, worked out WHEN IT IS STAGED (the
//     free estimate route, metadata + sha256 only, no upload, no model call),
//     with a skeleton in the price cell meanwhile. The route answers per file
//     (`perFile`, read-only, src/brain/ingest-queue.js), so a row's figure is that
//     file's own, never a share of a batch total.
//   · ONE AI-paid button carries the total (the sum of the rows' lows and highs).
//     It is this tab's one primary, and only while something is staged.
//   · Y-S6: the press does not wait on an estimate — the price is already on the
//     button. One file goes through the single-file path (its duplicate question,
//     its full report), two or more through the batch queue (budget cap, PAUSED
//     recovery, nothing auto-starts spend) exactly as before. The press is refused
//     while the price is still being worked out, so nothing is spent unpriced.
//   · Progress runs IN THE ROW: the single-file path patches the row's own cell on
//     every progress event (patchAddRowProgress), never the whole pane; a batch
//     shows its existing panel, whose rows already carry their own progress.
//   · "Added recently" replaces the inline report: newest first, from GET
//     /api/ingest/recent (the domain's log.md, enriched by what this computer still
//     knows). A row opens its REPORT in the right-side drawer. A run's notes (the
//     pipeline's warnings: anything dropped, redirected or renamed) are a tag ON
//     THE ROW, so they are seen without opening it, in both modes.
//
// The full-page Ingest view (off the rail, still restorable) keeps the earlier
// form; everything below runs only when `isAddTab()` is true.

const RECENT_SHOWN = 8;
/** Cached rows per domain: the list paints from the last answer, then refreshes. */
const recentCache = new Map();
let recentSeq = 0;
/** The ONE delegated listener set on the host element (installed per mount). */
let removeAddTabListeners = null;

function isAddTab() {
  return typeof hostCtx !== 'undefined' && !!(hostCtx && hostCtx.domain);
}

/** Which estimate a staged price belongs to: destination + the overwrite choice. */
function addEstimateKey() {
  return String(state.domain || '') + '|' + (state.queueOverwriteInput ? '1' : '0');
}

/** Stage files on the Add tab: accumulate, refuse what is not a source, price. */
function stageFiles(token, incoming) {
  const ok = [];
  const refused = [];
  for (const f of incoming) {
    const name = String((f && f.name) || '');
    const ext = '.' + (name.split('.').pop() || '').toLowerCase();
    if (ALLOWED_EXT.includes(ext)) ok.push(f); else refused.push(name);
  }
  state.stageRefused = refused;
  // A new staging starts a new decision: the last outcome line steps aside
  // (its run stays first in Added recently, one press away).
  state.result = null;
  state.errorMessage = null;
  state.errorCode = null;
  state.errorDetail = '';
  state.duplicate = null;
  state.queueSubmitError = null;
  if (!ok.length) { render(token); return; }
  state.queueModeActive = true;
  state.selectedFiles = dedupeQueueFiles([...state.selectedFiles, ...ok]);
  startQueueSelection(token);
}

/** The staged files, each with what the estimate says about it. Pure over `state`. */
function stagedModel() {
  const est = state.queueEstimate;
  const key = addEstimateKey();
  const prev = state.stagedPrev && state.stagedPrev.key === key ? state.stagedPrev.est : null;
  const loading = !!state.queueEstimateLoading;
  const source = est || (loading ? prev : null);
  const per = new Map();
  for (const e of (source && Array.isArray(source.perFile) ? source.perFile : [])) {
    if (e && typeof e.name === 'string') per.set(e.name + '|' + e.bytes, e);
  }
  const files = est && est.files ? est.files : {};
  const rejected = new Map((Array.isArray(files.rejected) ? files.rejected : [])
    .filter((r) => r && typeof r.name === 'string').map((r) => [r.name, String(r.reason || 'not supported')]));
  const noCall = new Map((Array.isArray(files.noCall) ? files.noCall : [])
    .filter((r) => r && typeof r.name === 'string').map((r) => [r.name, String(r.reason || '')]));
  const keyFacts = new Set(Array.isArray(files.keyFactsReread) ? files.keyFactsReread : []);
  const rows = (state.selectedFiles || []).map((f) => {
    const name = String((f && f.name) || '');
    const bytes = f && Number.isFinite(f.size) ? f.size : null;
    return {
      file: f, name, bytes,
      entry: per.get(name + '|' + bytes) || null,
      rejected: est ? (rejected.get(name) || null) : null,
      note: est ? queueRowNote(noCall.get(name) || null, keyFacts.has(name)) : '',
    };
  });
  const accepted = rows.filter((r) => !r.rejected);
  const runsOn = (est && est.runsOn && typeof est.runsOn === 'object') ? est.runsOn
    : (source && source.runsOn && typeof source.runsOn === 'object') ? source.runsOn : null;
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  // THE TOTAL IS THE ROWS' SUM — the figure on the button is the sum of the
  // figures on the rows, so the two cannot disagree. A server too old to send
  // `perFile` falls back to its own batch total (and the rows say nothing).
  let lo = 0, hi = 0, priced = !!est && !loading && accepted.length > 0;
  if (priced && accepted.every((r) => r.entry)) {
    for (const r of accepted) {
      if (!isNum(r.entry.usdLow) || !isNum(r.entry.usdHigh)) { priced = false; break; }
      lo += r.entry.usdLow; hi += r.entry.usdHigh;
    }
  } else if (priced && est.estimate && isNum(est.estimate.usdLow) && isNum(est.estimate.usdHigh)) {
    lo = est.estimate.usdLow; hi = est.estimate.usdHigh;
  } else {
    priced = false;
  }
  return {
    est, rows, accepted, runsOn, loading,
    error: state.queueEstimateError || null,
    total: priced ? { low: Math.round(lo * 1e6) / 1e6, high: Math.round(hi * 1e6) / 1e6 } : null,
  };
}

/** One kit notice (shared/notice.js); `kind` is its tone: info · attention · error. */
function addNotice(kind, title, line, actions, done) {
  return notice({ tone: kind, title, line, actions, ...(done ? { ok: { matter: 'not-done', done: done } } : {}) });
}

/** A row's price in words: the same formatter as the button's cost segment. */
function stagedPriceText(r, runsOn) {
  const e = r.entry;
  if (r.rejected) return 'won’t be added';
  if (!e) return '';
  if (e.noCall) return '$0 · no AI call';
  if (runsOn && runsOn.free === true) return 'free';
  if (runsOn && runsOn.needsKey === true) return 'needs an API key';
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (isNum(e.usdLow) && isNum(e.usdHigh)) return costText({ low: e.usdLow, high: Math.max(e.usdLow, e.usdHigh) });
  return 'price not published';
}

/** Is the press allowed, and if not, why (the reason is said, never hidden). */
function addPressState(m) {
  const n = m.accepted.length;
  if (!n) return { ok: false, why: '' };
  if (state.submitting || state.queueSubmitting) return { ok: false, why: 'Adding…' };
  if (state.domain && (isDomainWriteBusy(state.domain) || isRemoteIngestRunning())) return { ok: false, why: 'busy' };
  // While a price is worked out the estimate is null (startQueueSelection clears
  // it first), so the `!m.est` line below is the one refusal for both cases.
  if (m.error) return n === 1 ? { ok: true, why: 'unpriced' } : { ok: false, why: 'error' };
  if (!m.est) return { ok: false, why: 'pricing' };
  if (m.runsOn && m.runsOn.needsKey === true) return { ok: false, why: 'key' };
  return { ok: true, why: '' };
}

/** The press. Nothing is awaited before the upload: the price is already shown. */
function pressAdd(token) {
  const m = stagedModel();
  if (!addPressState(m).ok) return;
  const files = m.accepted.map((r) => r.file);
  const budgetSet = String(state.queueBudgetInput == null ? '' : state.queueBudgetInput).trim() !== '';
  if (files.length === 1 && !budgetSet) {
    state.file = files[0];
    state.fileError = null;
    state.singleRunsOn = m.runsOn;
    runIngest(token, !!state.queueOverwriteInput);
  } else {
    state.selectedFiles = files;
    beginQueueJob(token);
  }
  // The pressed button is now disabled (its node replaced): focus goes to the
  // list where the progress is, never to <body>.
  const list = document.getElementById('ing-add-list');
  if (list && typeof list.focus === 'function') list.focus({ preventScroll: true });
}

/** After a run on the Add tab: focus that the run's repaints left on <body>
 *  goes to the outcome's words, else Choose files… (integration fix,
 *  2026-12-02). Active for ADD_FOCUS_MS after the run; never takes focus
 *  from a control the person moved to. */
let addFocusWantAt = 0;
const ADD_FOCUS_MS = 5000;
function restoreAddFocus() {
  if (!addFocusWantAt || typeof document === 'undefined') return;
  if (Date.now() - addFocusWantAt > ADD_FOCUS_MS) { addFocusWantAt = 0; return; }
  const a = document.activeElement;
  if (a && a !== document.body && a !== document.documentElement && a.isConnected) return;
  const o = document.querySelector('[data-dm-panel="add"] .ing-add-outcome') || document.getElementById('ing-add-choose');
  if (!o) return;
  if (!o.hasAttribute('tabindex') && o.tagName !== 'BUTTON') o.setAttribute('tabindex', '-1');
  try { o.focus({ preventScroll: true }); } catch { /* not focusable */ }
  if (typeof setTimeout === 'function') setTimeout(restoreAddFocus, 400);
}

/** After a single-file run succeeds: its file leaves the staged list. */
function unstageAfterRun(file) {
  if (!isAddTab()) return;
  state.selectedFiles = (state.selectedFiles || []).filter((f) => f !== file);
  if (!state.selectedFiles.length) {
    state.queueModeActive = false;
    state.queueEstimate = null;
    state.stagedPrev = null;
  }
}

/** The row's progress cell for the single-file run (ring + phase + this step's clock). */
function renderAddRowProgress() {
  const p = state.progress;
  if (!p) return marker('working', { word: 'Writing…' });
  const pct = Number.isFinite(p.pct) ? Math.max(0, Math.min(100, p.pct)) : 0;
  const { stage, stageProgress } = mapIngestPctToStage(pct);
  const elapsed = p.phaseStartedAt ? formatElapsedMs(Date.now() - p.phaseStartedAt) : '';
  const label = pct >= 100 ? 'Finishing' : (p.label || 'Working…');
  return progressRingHtml({
    stages: INGEST_STAGES, stage, stageProgress, size: 22, center: 'none',
    tone: pct >= 100 ? 'ok' : (p.waiting ? 'warn' : 'busy'),
    labelHtml: escapeHtml(label),
    sublabelHtml: pct >= 100 ? '' : 'this step <span class="ing-num" id="ing-elapsed">' + escapeHtml(elapsed) + '</span>',
    className: 'ing-add-ring',
  });
}

/**
 * PROGRESS IN THE ROW (P7-12, B-21): a progress event patches the running row's
 * own cell and nothing else. Returns false when there is no such cell (another
 * host, or the row is not on screen), and the caller paints as it always did.
 */
function patchAddRowProgress(token) {
  if (!isAddTab() || !isCurrentMount(token)) return false;
  const cell = document.getElementById('ing-add-progress');
  if (!cell) return false;
  cell.innerHTML = renderAddRowProgress();
  return true;
}

/** The one cell patchAddRowProgress patches: in the staged file's row, or the source's own. */
function addProgressCell() {
  return '<span class="ing-add-progress" id="ing-add-progress" role="status">' + renderAddRowProgress() + '</span>';
}

function stagedRowHtml(r, i, m) {
  const running = state.submitting && state.file === r.file;
  const uploading = state.queueSubmitting;
  const meta = [fmtSize(r.bytes) || ''];
  if (r.note) meta.push(r.note);
  let status;
  if (running) status = addProgressCell();
  else if (uploading) status = marker('working', { word: 'Saving…' });
  else if (r.rejected) status = tag({ label: 'Won’t be added' });
  else if (!r.entry && (m.loading || !m.est) && !m.error) status = '<span class="ing-add-price" aria-label="Working out the price">' + skeletonBar(84, 12) + '</span>';
  else status = '<span class="ing-add-price">' + escapeHtml(stagedPriceText(r, m.runsOn)) + '</span>';
  const busy = state.submitting || state.queueSubmitting;
  return row({
    id: 'staged:' + i,
    icon: 'source',
    title: r.name || 'Untitled file',
    meta: meta.filter(Boolean).join(' · '),
    status,
    action: busy ? null : { label: 'Remove', attrs: { 'data-ing-unstage': '1', 'data-name': r.name, 'data-bytes': r.bytes == null ? '' : String(r.bytes), 'aria-label': 'Remove ' + r.name } },
  });
}

const ADD_CHANGE_MODEL = '<span class="ing-add-sep" aria-hidden="true">·</span><button type="button" class="ai-run-door" data-ai-run-door="model">Change</button>';

/** What the staged files' estimate counts: "About 52k tokens in 7 AI calls." ('' when it counts none). */
function addTokensText(rows) {
  let tok = 0; let calls = 0;
  for (const r of rows || []) {
    const e = r && r.entry;
    if (!e || e.noCall || !Number.isFinite(e.inputTokens)) continue;
    tok += (e.inputTokens || 0) + (e.outputTokens || 0);
    if (Number.isFinite(e.calls)) calls += e.calls;
  }
  return tok ? 'About ' + String(fmtTokens(tok)).replace(/^≈\s*/, '') + ' tokens' + (calls ? ' in ' + calls + ' AI call' + (calls === 1 ? '' : 's') : '') + '.' : '';
}

/** "AI model: <name> ⓘ · Change". The tokens are behind the estimate's ⓘ (addTokensText). */
function addModelLineHtml(runsOn) {
  if (!runsOn) return '';
  if (runsOn.needsKey === true) return renderRunsOn(runsOn, { id: 'ing-add-runline' });
  const label = runsOn.modelLabel || runsOn.model;
  if (!label) return '';
  const parts = [];
  if (runsOn.costNote === 'price-not-published' || runsOn.priceKnown === false) parts.push('price not published: your provider bills at its rate');
  // A <div> (see addTypicalLineHtml): a <p> ends at the ⓘ, and Change fell out of the line, alone at the right edge.
  return '<div class="ing-add-model" id="ing-add-runline">' +
    '<span>AI model: <span class="ing-add-model-name">' + escapeHtml(label) + (runsOn.free === true && !/\(free\)\s*$/i.test(String(label)) ? ' (free)' : '') + '</span></span>' +
    infoTip({ id: 'ing-add-model-info', key: 'settings.build' }) +
    parts.map((t) => '<span class="ing-add-sep" aria-hidden="true">·</span><span>' + escapeHtml(t) + '</span>').join('') +
    ADD_CHANGE_MODEL +
  '</div>';
}

/** The drop field: the one card's head. The whole field takes a drop or a press. */
function addDropHtml() {
  const disabled = !!state.submitting;
  return (
    '<div class="ing-drop-zone ing-add-drop' + (state.dragActive ? ' ing-drop-zone-active' : '') + '" id="ing-drop-zone">' +
      '<span class="ing-add-drop-ic" aria-hidden="true">' + kitIcon('source', { size: 18 }) + '</span>' +
      '<span class="ing-add-drop-text">' +
        '<span class="ing-drop-headline"><span class="ing-drop-idle">Drop sources here</span><span class="ing-drop-hot">Release to add</span></span>' +
        '<span class="ing-add-drop-sub">' + SOURCE_TYPES_LINE + ' · add several at once</span>' +
        '<span class="ing-add-drop-sub">The full text is kept beside the pages and goes to your GitHub with Backup.</span>' +
      '</span>' +
      button({ kind: 'secondary', label: 'Choose files…', id: 'ing-add-choose', disabled }) +
      '<input type="file" id="ing-file-input" accept="' + SOURCE_ACCEPT + '" multiple hidden' + (disabled ? ' disabled' : '') + ' aria-label="Choose sources to add" />' +
    '</div>'
  );
}

function addFailureHtml() {
  return renderIngestFailure(state.errorMessage, state.errorCode, state.errorDetail);
}

function addStagedHtml(m) {
  if (!m.rows.length) return '';
  const press = addPressState(m);
  const n = m.accepted.length;
  const label = (state.submitting && !state.writingLeft) || state.queueSubmitting ? 'Adding ' + n + ' to the wiki' : 'Add ' + n + ' to the wiki';
  const paid = m.total && !(m.runsOn && m.runsOn.free === true) ? { low: m.total.low, high: m.total.high } : null;
  const addBtn = n
    ? (paid
      ? button({ kind: 'primary', label, paid, id: 'ing-add-btn', disabled: !press.ok, attrs: press.why === 'key' ? { 'aria-describedby': 'ing-add-runline' } : undefined })
      : '<span class="ing-add-pricing">' + button({ kind: 'primary', label, id: 'ing-add-btn', disabled: !press.ok }) +
          ((m.loading || (!m.est && !m.error)) ? skeletonBar(96, 28) : '') + '</span>')
    : '';
  const clearBtn = (state.submitting || state.queueSubmitting) ? '' : button({ kind: 'quiet', label: 'Clear', id: 'ing-queue-clear-btn' });

  const notes = [];
  // What must be said about the model that builds, before the press that pays it (shared/model-notice.js).
  const model = m.runsOn && m.runsOn.needsKey !== true ? modelNoticeHtml(m.runsOn.notice) : '';
  if (model) notes.push(model);
  const refusedHere = Array.isArray(state.stageRefused) ? state.stageRefused : [];
  const refusedThere = m.rows.filter((r) => r.rejected);
  if (refusedHere.length || refusedThere.length) {
    const words = refusedHere.map((nm) => nm + ' (' + refusedSourceAdvice(nm) + ')')
      .concat(refusedThere.map((r) => r.name + ' (' + r.rejected + ')'));
    notes.push(addNotice('attention', words.length === 1 ? 'One file won’t be added' : words.length + ' files won’t be added', words.join(' · ')));
  }
  const warnings = m.est && Array.isArray(m.est.warnings) ? m.est.warnings : [];
  if (warnings.length) notes.push(addNotice('attention', warnings.length === 1 ? 'Before you add' : 'Before you add (' + warnings.length + ' notes)', warnings.map(String).join(' · ')));
  if (m.error) {
    notes.push(addNotice('error', 'The price could not be worked out',
      (n === 1 ? 'You can still add it; its cost will show in the report. ' : 'Try again before adding these files. ') + String(m.error),
      [{ label: 'Try again', attrs: { 'data-ing-reprice': '1' } }]));
  }
  if (press.why === 'busy' && !isRemoteIngestRunning()) {
    notes.push(said({ busy: true, words: writingWords(getDomainWriteLabel(state.domain), state.domain) + '. Add works again after it.' }));
  }
  if (state.queueSubmitError) {
    notes.push(addNotice('error', 'These files could not be added', String(state.queueSubmitError), undefined, () => { state.queueSubmitError = null; }));
  }

  // The cost caveat stays visible (a cost is never behind a
  // chevron); the full account of the range is behind its ⓘ.
  const e2 = m.est && m.est.estimate ? m.est.estimate : {};
  const lede = typeof e2.basisLede === 'string' ? e2.basisLede.trim() : '';
  const basis = typeof e2.basis === 'string' ? e2.basis.trim() : '';
  // The SAME panel as the batch gate's (one id, one title): the estimate's own
  // basis, the one prose ⓘ this view has (test-explainer-adoption §1).
  // v4.11.1 (gate #13): the server's lede spoke of "the range" beside a
  // single figure. The VISIBLE note is now short and true of any estimate —
  // never behind a chevron (data-never-pro) — and the
  // estimate's own account (its lede and basis) is behind the ⓘ.
  const account = [lede, basis, addTokensText(m.accepted)].filter(Boolean).join('\n\n');
  const mark = account
    ? renderInfoMark('ing-estimate-basis', 'How this estimate was worked out', account)
    : { btn: '', panel: '' };
  const ledeHtml = (lede || basis) ? '<p class="ing-add-lede" data-never-pro>' + escapeHtml(ADD_COST_NOTE) + mark.btn + '</p>' + mark.panel : '';

  // THE BATCH'S OPTIONS: a spending cap and "re-read files already added". Shown
  // whenever more than one file is staged (the batch path reads them) or either
  // is set — and the summary says what they are set to, so a set cap is never
  // folded away unsaid.
  const budget = String(state.queueBudgetInput == null ? '' : state.queueBudgetInput).trim();
  const optionsShown = n > 1 || budget !== '' || state.queueOverwriteInput;
  const options = optionsShown && !(state.submitting || state.queueSubmitting)
    ? renderFoldRow({
        key: 'ing-add-options',
        label: 'Options',
        meta: (budget !== '' ? 'stop at $' + budget : 'no spending cap') + ' · ' + (state.queueOverwriteInput ? 're-read files already added' : 'skip files already added'),
        open: !!state.addOptionsOpen,
        hostClass: 'ing-add-options',
        bodyHtml:
          '<div class="ing-field ing-queue-budget-row">' +
            '<label class="ing-label" for="ing-queue-budget">Stop when the batch has spent (optional, in US dollars)</label>' +
            '<input type="number" class="ing-add-budget ing-queue-budget-input" id="ing-queue-budget" min="0" step="0.01" placeholder="No cap" value="' + escapeHtml(state.queueBudgetInput) + '">' +
          '</div>' +
          '<label class="ing-queue-overwrite-row"><input type="checkbox" class="cur-check" id="ing-queue-overwrite"' + (state.queueOverwriteInput ? ' checked' : '') + '> <span>Re-read files already added to this domain</span></label>',
      })
    : '';

  return (
    '<div class="ing-add-list" id="ing-add-list" tabindex="-1" aria-label="Files to add"' + (m.loading ? ' aria-busy="true"' : '') + '>' +
      m.rows.map((r, i) => stagedRowHtml(r, i, m)).join('') +
    '</div>' +
    notes.join('') +
    renderDuplicate() +
    (state.writeLeftFailed ? '' : addFailureHtml()) +
    '<div class="ing-add-actions">' +
      '<span class="ing-add-buttons">' + addBtn + clearBtn + '</span>' +
      addModelLineHtml(m.runsOn) +
    '</div>' +
    ledeHtml +
    options
  );
}

/** The Add tab's short cost note, under the price (v4.11.1, gate #13): VISIBLE. */
const ADD_COST_NOTE = 'An estimate; the actual spend can be a little higher.';

/** One word-count phrase: "9 new pages · 4 updated", "13 pages written", or
 *  "nothing new written" (v4.11.1, gate #13: never "0 pages written"). */
function recentCountsText(r) {
  const n = (v) => (Number.isFinite(v) ? v : null);
  // A page the AI did not write is a placeholder: never counted as a page written.
  const left = new Set(r.unwritten ? r.unwritten.pages : []);
  const real = (v, status) => (v === null || !left.size ? v : Math.max(0, v - (Array.isArray(r.changes)
    ? r.changes.filter((c) => c && c.status === status && left.has(c.canonPath)).length
    : status === 'updated' ? 0 : (r.pages || []).filter((p) => left.has(p)).length)));
  const created = real(n(r.created), 'created'), updated = real(n(r.updated), 'updated');
  if (created !== null || updated !== null) {
    const parts = [];
    if (created) parts.push(created + ' new ' + (created === 1 ? 'page' : 'pages'));
    if (updated) parts.push(updated + ' updated');
    return parts.length ? parts.join(' · ') : 'nothing new written';
  }
  const w = real(n(r.pagesWritten) || 0, 'written');
  if (!w) return 'nothing new written';
  return w + (w === 1 ? ' page written' : ' pages written');
}

/** "35 pages not written": how many of this source's pages are still placeholders. 0 when none. */
function unwrittenCount(r) {
  return r && r.unwritten && Number.isFinite(r.unwritten.count) ? r.unwritten.count : 0;
}

/**
 * The one press that asks for those pages, and only them, with its price on it, or the
 * reason there is none here. { control, why }: a cost or a reason is never left out.
 */
function writeLeftParts(r) {
  const u = r.unwritten;
  const n = unwrittenCount(r);
  if (!n || u.filename === undefined) return { control: '', why: '' };   // the list is not read yet
  const label = n === 1 ? 'Write it' : 'Write them';
  const file = u.source ? '“' + u.source + '”' : 'the source';
  if (!u.filename) return { control: '', why: (u.otherVersion ? 'the original here is another version' : 'the original is not on this computer') + ': add ' + file + ' again to write ' + (n === 1 ? 'it' : 'them') };
  const ro = u.runsOn || {};
  if (ro.needsKey === true) return { control: '', why: 'writing ' + (n === 1 ? 'it' : 'them') + ' needs an API key' };
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const paid = ro.free !== true && isNum(u.usdLow) && isNum(u.usdHigh) ? { low: u.usdLow, high: Math.max(u.usdLow, u.usdHigh) } : null;
  const busy = state.submitting || state.queueSubmitting || !!(state.queueJob || queueJobId) || (state.domain && (isDomainWriteBusy(state.domain) || isRemoteIngestRunning()));
  return {
    control: button({ kind: 'secondary', size: 'sm', label, paid, disabled: !!busy,
      attrs: { 'data-ing-write-left': u.summaryPath, 'aria-label': (n === 1 ? 'Write the page' : 'Write the ' + n + ' pages') + ' not written from ' + (r.title || 'this source') + (paid ? ', ' + costText(paid) : '') } }),
    why: [paid ? '' : ro.free === true ? 'the AI model is free' : 'price not published',
      !u.lastTry ? '' : u.lastTry.stopped ? 'the last try stopped at its spending limit' : u.lastTry.written === 0 ? 'the last try wrote none: another AI model may do better' : ''].filter(Boolean).join(' · '),
  };
}

/** The source's own file name, when it is known and says more than the title. */
function recentSourceName(r) {
  const f = typeof r.source === 'string' ? r.source.trim() : '';
  if (!f) return '';
  const t = String(r.title || '').trim().toLowerCase();
  return f.toLowerCase() === t ? '' : f;
}

function recentAgeText(r) {
  const day = r.date || (r.finishedAt ? String(r.finishedAt).slice(0, 10) : null);
  return (day && formatDayAge(day)) || 'date unknown';
}

/** A row built from the run this mount just watched, until the list's answer lands. */
function recentFromResult(res) {
  if (!res || !res.title) return null;
  const changes = Array.isArray(res.changes) ? res.changes : [];
  const c = { created: 0, updated: 0, unchanged: 0 };
  for (const x of changes) if (x && Object.prototype.hasOwnProperty.call(c, x.status)) c[x.status]++;
  const warnings = Array.isArray(res.warnings) ? res.warnings : [];
  return {
    id: 'just-now', title: res.title, date: localDayString(new Date()), finishedAt: new Date().toISOString(),
    source: null, pagesWritten: Array.isArray(res.pagesWritten) ? res.pagesWritten.length : changes.length,
    pages: Array.isArray(res.pagesWritten) ? res.pagesWritten : [], created: c.created, updated: c.updated, unchanged: c.unchanged,
    changes: changes.map((x) => ({ canonPath: x.canonPath, status: x.status })), notes: warnings, notesTotal: warnings.length,
    spent: res.spent || null, tokenUsage: res.tokenUsage || null, ranIn: 'single', batch: null, fullReport: true,
    // The price and the press come with the list (GET /recent); until then, the number.
    unwritten: Array.isArray(res.unwritten) && res.unwritten.length ? { pages: res.unwritten, count: res.unwritten.length } : null,
    onlyUnwritten: res.onlyUnwritten === true,
  };
}

function localDayString(d) {
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** The rows shown: the just-finished run first, then the server's list. */
function recentRows() {
  const list = Array.isArray(state.recent) ? state.recent.slice() : (recentCache.get(state.domain) || null);
  const fresh = recentFromResult(state.result);
  if (!list) return fresh ? [fresh] : null;
  // Pages written later belong to the source's own row, which the list re-reads.
  if (fresh && fresh.onlyUnwritten) return shownRows(list);
  // The run just watched is the log's newest entry once the list is re-read:
  // one row for it, carrying the fuller of the two reports.
  if (fresh && list[0] && list[0].title === fresh.title) { if (!list[0].fullReport) list[0] = fresh; }
  else if (fresh) list.unshift(fresh);
  return shownRows(list);
}

/** The newest few, and any older source that still has pages not written. */
function shownRows(list) {
  return list.filter((r, i) => i < RECENT_SHOWN || unwrittenCount(r));
}

function notesCount(r) {
  return Math.max(Number.isFinite(r.notesTotal) ? r.notesTotal : 0, Array.isArray(r.notes) ? r.notes.length : 0);
}

const unwrittenText = (r) => {
  const n = unwrittenCount(r);
  return n ? ' · ' + n + (n === 1 ? ' page' : ' pages') + ' not written' : '';
};
const outcomeMark = (r) => (unwrittenCount(r) ? marker('needs-you') : marker('ready', { word: 'Done' }));

/** The outcome, announced — the just-finished run, or one that finished while away. */
function addOutcomeHtml() {
  const fresh = recentFromResult(state.result);
  if (fresh) {
    const notes = notesCount(fresh);
    return '<div class="ing-add-outcome" role="status" data-never-pro>' + outcomeMark(fresh) +
      '<span class="ing-add-outcome-text">' + (fresh.onlyUnwritten ? 'Pages of “' : 'Added “') + escapeHtml(fresh.title) + '”' + (fresh.onlyUnwritten ? ' that were missing: ' : ': ') + escapeHtml(fresh.onlyUnwritten ? (fresh.updated || 0) + ' written' : recentCountsText(fresh)) + escapeHtml(unwrittenText(fresh)) +
        (notes ? ' · ' + notes + (notes === 1 ? ' note' : ' notes') : '') +
        (recentSpentText(fresh) ? ' · ' + escapeHtml(recentSpentText(fresh)) : '') + '.</span>' +
      button({ kind: 'quiet', size: 'sm', label: 'Open the report', attrs: { 'data-ing-report': 'just-now' } }) +
    '</div>';
  }
  const r = pendingRemoteOutcome();
  if (r && r.status === 'error') return renderRemoteOutcome();
  if (r && r.result) {
    const notes = Array.isArray(r.result.warnings) ? r.result.warnings.length : 0;
    const res = recentFromResult(r.result);
    const listed = res && (Array.isArray(state.recent) ? state.recent : []).find((x) => x.title === res.title && unwrittenCount(x));
    if (listed) res.unwritten = listed.unwritten;
    return '<div class="ing-add-outcome" role="status" data-never-pro>' + outcomeMark(res) +
      '<span class="ing-add-outcome-text">Added while you were away: “' + escapeHtml(r.result.title || r.filename || 'a source') + '”' +
        (res ? ': ' + escapeHtml(recentCountsText(res) + unwrittenText(res)) : '') + (notes ? ' · ' + notes + (notes === 1 ? ' note' : ' notes') : '') + '.</span>' +
      button({ kind: 'quiet', size: 'sm', label: 'Dismiss', id: 'ing-remote-dismiss' }) +
    '</div>';
  }
  return '';
}

/** What a finished ingest spent, in words for its row (fix round A, audit
 *  minor 1: a cost never sits behind a press — the drawer has the detail,
 *  the row and the outcome line say the figure). '' when not recorded. */
function recentSpentText(r) {
  if (r && r.spent && typeof r.spent === 'object') {
    const usd = typeof r.spent.usd === 'number' && Number.isFinite(r.spent.usd) ? r.spent.usd : null;
    return usd === null ? 'price not published' : 'spent ' + (r.spent.estimated ? '≈ ' : '') + formatUsdHonest(usd);
  }
  if (r && r.batch && Number.isFinite(r.batch.spentUsd) && !r.batch.spendUnknown) {
    return 'a batch of ' + r.batch.files + ' that spent ' + (r.batch.spendIsEstimated ? '≈ ' : '') + formatUsdHonest(r.batch.spentUsd);
  }
  return '';
}

function addRecentHtml() {
  const rows = recentRows();
  let body;
  if (rows === null) {
    body = state.recentError ? '' : skeletonBlock(skeletonRows(3), 'Reading what was added recently…');
  } else if (!rows.length) {
    body = '<p class="ing-add-empty">Nothing added yet. What you add appears here, newest first.</p>';
  } else {
    body = '<div class="ing-add-recent-list">' + rows.map((r, i) => {
      const notes = notesCount(r);
      // v4.11.1 (gate #13): the SOURCE'S NAME (its file, when this computer
      // knows it) and the pages it wrote, in both modes.
      const file = recentSourceName(r);
      const meta = [file || null, recentAgeText(r), recentCountsText(r)].filter(Boolean);
      const spent = recentSpentText(r);
      if (spent) meta.push(spent);
      const left = unwrittenCount(r);
      const write = writeLeftParts(r);
      if (write.why) meta.push(write.why);
      const running = left && state.submitting && state.writingLeft === r.unwritten.summaryPath;
      return row({
        id: 'recent:' + i,
        icon: 'source',
        title: r.title || r.source || 'Untitled source',
        meta: meta.join(' · '),
        // THE NOTES ARE ON THE ROW (never-hide): a run whose pipeline dropped,
        // redirected or renamed something says so here, in both modes.
        status: running ? addProgressCell()
          : (left ? statusChip('needs-you', { count: left, label: left === 1 ? 'page not written' : 'pages not written' }) + ' ' : '') +
            (notes ? tag({ label: notes + (notes === 1 ? ' note' : ' notes') }) : ''),
        control: running ? '' : write.control,
        wrapMeta: left > 0,
        opens: true,
        targetId: 'ing-recent-open-' + i,
      });
    }).join('') + '</div>';
  }
  return (
    '<section class="ing-add-recent" aria-labelledby="ing-add-recent-h">' +
      '<h2 class="ing-add-eyebrow" id="ing-add-recent-h">Added recently</h2>' +
      addOutcomeHtml() +
      // A staged file shows a failure under its own row; this press has no staged file.
      (state.writeLeftFailed ? addFailureHtml() : '') +
      (state.recentError ? addNotice('error', 'Could not read what was added recently', String(state.recentError)) : '') +
      body +
    '</section>'
  );
}

/** The Add tab, whole. Replaces the form and the confirm gate when hosted. */
function renderAddTab() {
  const batch = !!(state.queueJob || queueJobId);
  const m = stagedModel();
  const card = batch
    ? '<div class="ing-add-card ing-add-card-batch">' + renderQueueSection() + '</div>'
    : '<div class="ing-add-card">' + addDropHtml() + addStagedHtml(m) +
        (m.rows.length ? '' : addTypicalLineHtml()) + '</div>';
  return '<div class="ing-add" data-ing-add>' + renderRemoteProgress() + card + addRecentHtml() + '</div>';
}

/** Before anything is staged: the model and a typical article's price, in words. */
function addTypicalLineHtml() {
  const r = state.typicalRunsOn;
  if (!r) return '';
  if (r.needsKey === true) return '<div class="ing-add-typical">' + renderRunsOn(r, { id: 'ing-typical-runline' }) + '</div>';
  const label = r.modelLabel || r.model;
  if (!label) return '';
  const said = modelNoticeHtml(r.notice);
  // A <div>, never a <p>: the ⓘ toggletip carries block content, and a <p>
  // is closed by the parser at it — the price after it fell OUT of the line
  // (integration fix, 2026-12-02: e2e-domain read "AI model: ‹name›" only).
  return '<div class="ing-add-typical ing-add-model" id="ing-typical-runline">' +
    '<span>AI model: <span class="ing-add-model-name">' + escapeHtml(label) + '</span></span>' +
    infoTip({ id: 'ing-add-model-info', key: 'settings.build' }) +
    '<span class="ing-add-sep" aria-hidden="true">·</span><span>' + escapeHtml(typeof r.usdHigh === 'number' && r.free !== true ? 'up to ' + moneyWords(r.usdHigh) + ' an article' : typicalCostWords(r)) + '</span>' +
    ADD_CHANGE_MODEL +
  '</div>' + (said ? '<div class="ing-add-typical">' + said + '</div>' : '');
}

// ── The report drawer ─────────────────────────────────────────────────────

function pageTypeOf(p) {
  const s = String(p || '');
  if (s.startsWith('entities/')) return 'entity';
  if (s.startsWith('concepts/')) return 'concept';
  if (s.startsWith('summaries/')) return 'summary';
  return null;
}
function pageNameOf(p) {
  return String(p || '').replace(/^.*\//, '').replace(/\.md$/i, '');
}
function reportListHtml(paths) {
  const list = Array.isArray(paths) ? paths : [];
  const shown = list.slice(0, 60);
  return '<ul class="ing-rep-list">' + shown.map((p) => {
    const t = pageTypeOf(p);
    return '<li>' + (t ? tag({ label: t, type: t }) : '') + '<span class="ing-rep-name">' + escapeHtml(pageNameOf(p)) + '</span></li>';
  }).join('') + (list.length > shown.length ? '<li class="ing-rep-more">…and ' + (list.length - shown.length) + ' more</li>' : '') + '</ul>';
}

/** The REPORT of one run, as a drawer payload (P7-13). Pure over the row. */
function recentReportDrawer(r, returnFocusTo) {
  const secs = [];
  const left = new Set(r.unwritten ? r.unwritten.pages : []);
  if (left.size) secs.push(drawerSection({ label: 'Not written · ' + unwrittenCount(r), body: reportListHtml([...left]) }));
  if (Array.isArray(r.changes) && r.changes.length) {
    const created = r.changes.filter((c) => c && c.status === 'created' && !left.has(c.canonPath)).map((c) => c.canonPath);
    const updated = r.changes.filter((c) => c && c.status === 'updated' && !left.has(c.canonPath)).map((c) => c.canonPath);
    const unchanged = r.changes.filter((c) => c && c.status === 'unchanged' && !left.has(c.canonPath)).map((c) => c.canonPath);
    if (created.length) secs.push(drawerSection({ label: 'New pages · ' + created.length, body: reportListHtml(created) }));
    if (updated.length) secs.push(drawerSection({ label: 'Updated · ' + updated.length, body: reportListHtml(updated) }));
    if (unchanged.length) secs.push(drawerSection({ label: 'Already up to date · ' + unchanged.length, body: reportListHtml(unchanged) }));
    if (!created.length && !updated.length) secs.push(drawerNote('No pages changed: every page was already up to date.'));
  } else {
    if ((Number.isFinite(r.created) || Number.isFinite(r.updated)) && !left.size) {
      secs.push(drawerFacts([
        { k: 'New pages', v: String(Number.isFinite(r.created) ? r.created : 0) },
        { k: 'Updated', v: String(Number.isFinite(r.updated) ? r.updated : 0) },
      ]));
    }
    const pages = (Array.isArray(r.pages) ? r.pages : []).filter((p) => !left.has(p));
    if (pages.length) secs.push(drawerSection({ label: 'Pages written · ' + (r.pagesWritten - (r.pages.length - pages.length)), body: reportListHtml(pages) }));
  }
  const notes = Array.isArray(r.notes) ? r.notes : [];
  const nTotal = notesCount(r);
  if (nTotal) {
    secs.push(drawerSection({
      label: 'Notes · ' + nTotal,
      body: '<ul class="ing-rep-notes">' + notes.map((w) => {
        const c = classifyIngestEntry(w);
        return '<li><span class="ing-rep-note-kind">' + escapeHtml(c.label) + '</span> ' + escapeHtml(w) + '</li>';
      }).join('') + (nTotal > notes.length ? '<li class="ing-rep-more">…and ' + (nTotal - notes.length) + ' more, not kept here</li>' : '') + '</ul>',
    }));
  }
  const facts = [];
  if (r.spent && typeof r.spent === 'object') {
    const usd = typeof r.spent.usd === 'number' && Number.isFinite(r.spent.usd) ? r.spent.usd : null;
    facts.push({ k: 'Spent', v: usd === null ? 'price not published' : (r.spent.estimated ? '≈ ' : '') + formatUsdHonest(usd) });
    if (r.spent.modelLabel || r.spent.model) facts.push({ k: 'AI model', v: r.spent.modelLabel || r.spent.model });
  } else if (r.batch) {
    const b = r.batch;
    facts.push({ k: 'Spent', v: b.spendUnknown ? 'part of a batch of ' + b.files + ' files; price not published'
      : (b.spentUsd === null ? 'part of a batch of ' + b.files + ' files'
        : 'part of a batch of ' + b.files + ' files that spent ' + (b.spendIsEstimated ? '≈ ' : '') + formatUsdHonest(b.spentUsd)) });
    if (b.ranOn && (b.ranOn.modelLabel || b.ranOn.model)) facts.push({ k: 'AI model', v: b.ranOn.modelLabel || b.ranOn.model });
  } else {
    facts.push({ k: 'Spent', v: 'not recorded on this computer' });
  }
  if (r.source) facts.push({ k: 'Source file', v: r.source });
  if (r.tokenUsage && typeof r.tokenUsage === 'object') {
    const u = r.tokenUsage;
    if (Number.isFinite(u.inputTokens) || Number.isFinite(u.outputTokens)) {
      facts.push({ k: 'Tokens', v: fmtTokenFigure(u.inputTokens || 0) + ' in · ' + fmtTokenFigure(u.outputTokens || 0) + ' out' + (Number.isFinite(u.calls) ? ' · ' + u.calls + ' AI call' + (u.calls === 1 ? '' : 's') : '') });
    }
  }
  secs.push(drawerSection({ label: 'What it cost', body: drawerFacts(facts) }));
  if (!r.fullReport && !r.batch) {
    secs.push(drawerNote('This comes from the domain’s log, which records the pages written and the notes. Which pages were new, and the cost, are kept only for recent runs on this computer.'));
  }
  return drawerContent({
    brain: 'you',
    kicker: 'Your brain · Add',
    title: r.title || r.source || 'Untitled source',
    marker: left.size ? { kind: 'needs-you' } : { kind: 'ready', word: 'Done' },
    line: 'Added ' + recentAgeText(r) + ' · ' + recentCountsText(r) + unwrittenText(r) + (nTotal ? ' · ' + nTotal + (nTotal === 1 ? ' note' : ' notes') : ''),
    body: secs.join(''),
    returnFocusTo,
  });
}

function openRecentReport(key, focusId) {
  let r = null;
  if (key === 'just-now') r = recentFromResult(state.result);
  else {
    const i = Number(String(key).replace(/^recent:/, ''));
    const rows = recentRows() || [];
    r = Number.isInteger(i) ? rows[i] || null : null;
  }
  if (!r) return;
  openReader(recentReportDrawer(r, focusId || undefined), myMountToken);
}

// ── Data ─────────────────────────────────────────────────────────────────

async function refreshRecent(token) {
  if (!isAddTab()) return;
  const domain = state.domain || (hostCtx && hostCtx.domain);
  if (!domain) return;
  const seq = ++recentSeq;
  let rows = null;
  let error = null;
  try {
    const res = await fetch('/api/ingest/recent?domain=' + encodeURIComponent(domain));
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok || !Array.isArray(body.recent)) throw errorFromResponse(res, body, 'The list could not be read.');
    rows = body.recent;
  } catch (err) {
    error = plainError(err);
  }
  if (seq !== recentSeq || !isCurrentMount(token) || state.domain !== domain) return;
  if (rows) {
    recentCache.set(domain, rows);
    state.recent = rows;
    state.recentError = null;
    // The list now carries the run this mount watched (its full report, from the
    // server's activity record): the provisional row steps aside.
  } else {
    state.recentError = state.recent || recentCache.has(domain) ? null : error;
  }
  render(token);
}

/** ONE delegated listener set on the host element, for every Add-tab control. */
function installAddTabListeners(el) {
  if (removeAddTabListeners) { removeAddTabListeners(); removeAddTabListeners = null; }
  if (!el || typeof el.addEventListener !== 'function') return;
  const click = (e) => {
    const t = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
    if (!t) return;
    if (t.closest('#ing-add-btn')) { pressAdd(myMountToken); return; }
    const rm = t.closest('[data-ing-unstage]');
    if (rm) {
      removeQueueFile(myMountToken, rm.getAttribute('data-name') || '', rm.getAttribute('data-bytes') || '');
      const a = document.activeElement;
      if (!a || a === document.body || !a.isConnected) document.getElementById('ing-add-choose')?.focus();
      return;
    }
    if (t.closest('[data-ing-reprice]')) { startQueueSelection(myMountToken); return; }
    const w = t.closest('[data-ing-write-left]');
    if (w) { if (!w.disabled) runIngest(myMountToken, false, w.getAttribute('data-ing-write-left')); return; }
    const rep = t.closest('[data-ing-report]');
    if (rep) { openRecentReport(rep.getAttribute('data-ing-report'), null); return; }
    const open = t.closest('[data-kit-row-open]');
    if (open && /^recent:\d+$/.test(open.getAttribute('data-kit-row-open') || '')) {
      openRecentReport(open.getAttribute('data-kit-row-open'), open.id || null);
    }
  };
  // A <details> 'toggle' does not bubble; caught on the way down instead.
  const toggle = (e) => {
    const d = e && e.target;
    if (d && d.getAttribute && d.getAttribute('data-fold-key') === 'ing-add-options') state.addOptionsOpen = !!d.open;
  };
  el.addEventListener('click', click);
  el.addEventListener('toggle', toggle, true);
  // v4.24.0: another model was chosen in the list this page opened: its prices are worked out again.
  const picked = () => { state.typicalRunsOnKey = null; if ((state.selectedFiles || []).length) startQueueSelection(myMountToken); refreshTypicalEstimate(myMountToken); };
  document.addEventListener(MODEL_PICKED, picked);
  removeAddTabListeners = () => { document.removeEventListener(MODEL_PICKED, picked); el.removeEventListener('click', click); el.removeEventListener('toggle', toggle, true); };
}

// ═════════════════════════════════════════════════════════════════════════
// THE SECTION HOST — the three exports views/domains.js calls (v3.64.0)
// ═════════════════════════════════════════════════════════════════════════
//
// These are the ONLY exports this file has, and they are the whole of the
// contract. Everything above is unchanged and unmoved (see the hostCtx
// docblock near registerView for why that is a rule and not a preference).
//
//   mountIngestSection(el, opts) -> void
//     el   : the container the host owns and will not write into again.
//     opts : { domain: string, token: number, onBusyChange?: (busy) => void }
//            `token` is the HOST's mount token — this panel is part of that
//            mount, not a mount of its own, so every stale-paint guard in
//            this file keeps answering about the screen the user is looking
//            at. `domain` is the destination; see loadDomains for how it is
//            honoured and when it is not.
//   unmountIngestSection() -> void
//     Idempotent. Runs the FULL teardown — the same stopIngest() the
//     full-page host runs, in the same order.
//   ingestSectionBusy() -> boolean
//     drag active | a single-file ingest in flight | a live batch | an
//     attached SSE stream. False whenever the section is not mounted. The
//     host must consult this BEFORE it re-renders; see the predicate's own
//     docblock for the v3.46.0 defect that makes it necessary.

/**
 * Mount this panel as a section of another view's page.
 *
 * REMOUNTING IS SAFE AND IS THE EXPECTED CASE — the domain page re-renders
 * when the user switches domain, and each render hands over a NEW element
 * (the old one went with the innerHTML write). startIngest is what makes that
 * safe: it tears any standing mount down first, so a remount cannot stack a
 * second set of document-level drag guards, a second activity poll and a
 * second write-gate subscription on top of the first.
 */
export function mountIngestSection(el, opts) {
  if (!el) return;
  const o = opts || {};
  startIngest(o.token, {
    el,
    domain: typeof o.domain === 'string' && o.domain ? o.domain : null,
    token: o.token,
    onBusyChange: typeof o.onBusyChange === 'function' ? o.onBusyChange : null,
    // Seeded to the answer a host would get if it asked right now, so the
    // first edge it is told about is a real change rather than the panel
    // announcing its own idleness one tick after mounting.
    lastBusy: false,
  });
}

/** Tear the section down. A no-op when nothing is mounted — a host's own
 *  teardown runs on every exit and cannot know whether this section was ever
 *  reached (a `shared-*` mirror never renders one at all). */
export function unmountIngestSection() {
  if (!hostCtx) return;
  stopIngest();
}

/** THE QUIESCE PREDICATE. See ingestSectionBusyNow's docblock — this is the
 *  exported name and that is the reasoning; they are one function split in
 *  two only because every other caller in this file is above the export
 *  block and this file keeps its exports together at the bottom. */
export function ingestSectionBusy() {
  return ingestSectionBusyNow();
}

// v4.6.0 (P5-D10): Settings › AI model & keys says the SAME typical-article
// price this run line says — the same words, from the same constant.
export { typicalCostWords, TYPICAL_ARTICLE_BYTES };
