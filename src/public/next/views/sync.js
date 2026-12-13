// View: Sync — "where it all lives". A footer item rather than a rail
// peer: you need to know at a glance that changes are unpushed (the rail
// badge), but rarely need to come here on purpose.
//
// ── PHASE 5 (CONTRACT-sync-v480): THE PAGE ON THE KIT ──────────────────────
// One object page, NO SIDEBAR (registered `noSidebar: true`; the "Domains
// backed up" list is gone in both modes — Pro's Changes › By domain is its
// successor). views/sync/model.js holds the words and figures,
// views/sync/page.js draws them from the kit; this file gathers the readings
// and wires the presses. Simple: the header (kicker Sync, ONE sentence, Sync
// now, "···" with Replace token… and Disconnect…), the alerts (every
// question, error, form and outcome), the Up, Down and Shared Brain rows, the
// backup report, the no-undo line and "More in Pro". Pro adds the figure
// strip and the tabs Now · Changes · Connection (Push only and Pull only, By
// domain, Files, the repository, the bound folder, the token fact). The
// alerts sit ABOVE the tabs in both modes, so no tab ever hides a question.
// Everything v4.5.1 built (the kept connected read, the "— checking…" mark
// with its 150 ms hold, no gate on a seeded mount, freshState per visit) is
// unchanged; the mark now sits after the status sentence it qualifies.
//
// Backend used (see src/routes/sync.js, src/brain/sync.js):
//   GET    /api/sync/status                    → {configured, changesCount, uncommittedCount,
//                                                  unpushedCommits, lastSync, repoUrl,
//                                                  …, workTree, workTreeShown (phase 5)}
//   GET    /api/sync/remote-status             → {remoteChecked, behindFiles, checkedAt,
//                                                  byDomain (phase 5), …} — the Down
//                                                  count; the server's cached check
//   GET    /api/sync/pending                   → {up, down, heldBack} by domain and
//                                                  file (phase 5; local, read-only)
//   POST   /api/sync/setup {repoUrl, token, mode}
//   POST   /api/sync/push | /pull | /sync      (through shared/sync-run.js, v3.89.2)
//   GET    /api/sync/job                       → {running, last} — a run this page did not start
//   DELETE /api/sync/disconnect
//   POST   /api/sync/token {token}             → Replace token (2026-11-19)
// Every error answers {error, detail?, code?}: `error` is the sentence shown,
// `detail` is shown under it as "Technical detail (for support):", and the
// codes in tokenErrorCodes() open the Replace token panel beside the error.
// Plus two read-only calls used ONLY to render honest context, not owned
// by this view's write surface:
//   GET /api/domains                 → real domain names and identity slots (Pro's By domain)
//   GET /api/sharedbrain/feature-flag + /list → the one-line SB reporting row
//     (404s cleanly when the flag is off — treated as "not connected", not
//     an error)
//
// Honesty notes:
//   - There is NO commit-history/revert endpoint anywhere in the backend
//     (verified against src/brain/sync.js and src/routes/sync.js — push()
//     and pull() return only a same-call file-count/preview, not a
//     persisted log with revertable entries), and there never has been one —
//     CLAUDE.md v3.9.1 records finding a FALSE "revert it from the Sync tab"
//     claim at 8 sites app-wide. The design's original History section
//     rendered an honest "coming soon" card for it. Reported by the
//     maintainer (v3.24.0): that card reads as an unexplained roadmap note
//     on an operational panel — "why is this here?" — because it names a
//     feature nobody asked for, on a screen whose job is running syncs, not
//     announcing a backlog. Removed outright. The one fact worth keeping —
//     every sync IS a real git commit, so a git client pointed at the
//     knowledge-base folder can already revert by hand — is not a "coming
//     soon" tease, it is the actual recovery path today; it now lives
//     behind renderMain()'s info mark (see renderMain() below) rather than
//     in a dedicated card, per v3.22.0's rule that an EXPLANATION (as
//     opposed to a warning, a cost, or an irreversibility notice) belongs
//     behind the icon. The same fact is documented in full, with the exact
//     git commands, at docs/sync.md's "no revert control" callout.
//   - GET /api/sync/status returns a single TOTAL changesCount (v3.72.1:
//     files not on GitHub — uncommitted plus unpushed commits). Until phase 5
//     there was no per-file or per-domain endpoint, so the sidebar listed the
//     domain NAMES only (an earlier per-domain column that could only render
//     "—" was removed at cutover). Phase 5 added the local, read-only
//     GET /api/sync/pending, so per-domain and per-file counts are REAL now
//     (Pro's Changes tab), and the sidebar list is gone.
//
// MEDIUM-3 fix (re-audit, second round): this view used to guard its async
// work with a hand-rolled `let mounted = false` boolean instead of the
// mount-token primitive chat.js/domains.js use (isCurrentMount). That
// looked equivalent but wasn't: a boolean can only say "is SOME mount of
// this view still current", not "is THIS SPECIFIC mount still current" —
// it can't distinguish "still mounted" from "REmounted" (navigate away and
// back to Sync is a fresh onEnter with a NEW token, but `mounted` just
// flips false-then-true-again and reads identical to never having left).
// Demonstrated live: mount A's abandoned push/pull result surfaced under
// mount B. Migrated to the same token discipline as chat.js/domains.js —
// every async function captures `const token = myMountToken` (or receives
// one) before its first await and checks isCurrentMount(token) after.
// setSidebar/setMain in app.js now also REQUIRE a token (fail closed on
// omission) — this view could no longer opt out even if it tried to.
//
// Cross-view write gate (this session's task): Push / Pull / Back up now /
// Disconnect all run `git` against the SAME work-tree that ingests and
// Shared Brain pulls are writing wiki pages into — `git pull --no-rebase
// -X theirs` can race a write in progress, and `git add -A` would snapshot
// a half-written batch. The backend already knows this: every one of these
// four routes is wrapped in `guardConcurrent()` (src/routes/sync.js), which
// checks `hasActiveWrites()` (src/brain/write-registry.js — ANY domain, not
// a specific one, because sync's work-tree spans every domain) and refuses
// with a 409 mid-write. Until this change that 409 was the ONLY thing
// stopping the click — the user saw a raw failure with no warning
// beforehand. This view now reads the SAME signal the backend already acts
// on (app.js's isAnyWriteBusy(), the frontend mirror of hasActiveWrites())
// and disables the four buttons proactively, so the common case is a
// disabled control with an explanation instead of a failed request.
// `/api/sync/setup` (the "Connect" button on the unconfigured card) is
// deliberately NOT gated — it has no guardConcurrent() wrapper on the
// backend (a fresh repo connection can't conflict with an in-flight write
// the way a push/pull/sync/disconnect against an ALREADY-connected repo
// can), so gating it here would be inventing a restriction the backend
// doesn't itself enforce.
//
// FAIL-OPEN, not fail-closed (see crossWriteBusy() below): if reading gate
// state ever throws, every button stays ENABLED. The backend's 409 is the
// real safety net; a frontend read failure should degrade to "the user
// might see an honest error", never to "Sync is permanently unusable with
// no path forward but a page reload".

import {
  registerView, setSidebar, setMain, escapeHtml, icon, navigate, isCurrentMount,
  reportAsyncMountFailure, reportAsyncActionFailure,
  isAnyWriteBusy, getDomainWriteLabel, onWriteGateChange,
  refreshSyncBadge, refreshSyncRemoteBadge, openReader, closeReader, preserveMainScroll, onKeptDataDrop,
} from '../app.js';
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
// Phase 5: the page on the kit. The model and the markup are DOM-free modules
// (scripts/test-sync-page.js); they are used through these two namespaces so a
// suite that lifts a function below hands them in by name.
import * as SM from './sync/model.js';
import * as SP from './sync/page.js';
import { isPro, onProChange, setPro } from '../shared/pro.js';
import { wireTabs, wireSegmented, activeTab, tabs } from '../shared/tabs.js';
import { wireTable, nextSort } from '../shared/table.js';
import { isListboxOpen } from '../shared/listbox.js';
import { domainIdentityClass } from '../shared/sidebar.js';
// v3.89.2: a push/pull/sync run belongs to the SHELL, not to this mount —
// leaving the page used to drop it (see shared/sync-run.js for the measured
// report). This view only starts runs there and paints what it says.
import {
  SYNC_RUN_KINDS, currentSyncRun, lastSyncOutcome, markOutcomeSeen,
  onSyncRunChange, configureSyncRun, startSyncRun, adoptServerSyncJob,
  dismissDeletionQuestion,
} from '../shared/sync-run.js';
import { readSyncStatus, onSyncStatus } from '../shared/sync-status.js';
// v4.2.1: the deletion guard's question, as a card on this page.
import { deletionCardHtml, deletionListHtml } from '../shared/sync-deletion-card.js';
// The monitor (v3.65.0, M11) that drew the connection strip is gone with the
// rebuild (phase 5): the object page's ONE sentence says the repository and
// the last sync, Pro's Connection tab the rest.
import { backupReportHtml, backupWarningsHtml, connectNeedsReview, connectReviewHtml, reviewFolders } from './sync-backup.js';
// v4.12.0: the Backup page's parts — the this-computer line and name drawer
// (shared/computer-name.js), the garbled-names flow (views/sync/garbled.js),
// the drawer kit and the toast.
import { thisComputerLine, wireThisComputerLine } from '../shared/computer-name.js';
import { createGarbledFlow, garbledSectionHtml, wireGarbled, focusGarbled } from './sync/garbled.js';
import { drawerContent } from '../shared/drawer.js';
import { infoTip } from '../shared/button.js';
import { showToast } from '../shared/toast.js';
import { wireRows } from '../shared/row.js';
// v3.99.2: only a code a person can look up in the published catalogue is
// shown on the support line (the same test net.js's support line uses).
import { isCatalogueCode } from '../shared/user-errors.js';
// A caught error (a thrown sentence with .detail/.code, the fetch wrapper's
// server-unreachable, or a JSON parse failure on an HTML page) as {error,
// detail, code}: raw parser text never becomes the sentence.
import { userMessageFrom } from '../shared/net.js';
// v4.17.0 (P2, A8): the not-connected page's ONE door into Setup › Backup ›
// Connect — the press goes through the one document listener (idempotent).
import { wireSetupDoors } from './projects/door-wire.js';
wireSetupDoors();

function freshState() {
  return {
    loading: true,
    status: null,      // GET /api/sync/status response
    statusError: null,
    domains: [],        // GET /api/domains → domains[]
    identity: {},       // GET /api/domains → identity ({slug: slot}), for By domain's dots
    sb: null,           // { enabled, connections: [] | null(unreadable) } | null while loading
    // Phase 5 readings: GET /api/sync/remote-status (the Down count) and
    // GET /api/sync/pending (Pro's By domain and Files). null until read.
    remote: null,
    remoteLoading: false,
    pending: null,
    pendingState: 'idle',   // 'idle' | 'loading' | 'error'
    // v4.12.0 (the Backup page): GET /api/sync/overview, /api/sync/originals,
    // /api/computers. null until read, or when the route answers no (before
    // v4.12.0's server, or not connected): the page then falls back to
    // /status and /remote-status (model.backupFacts).
    overview: null,
    originals: null,
    computers: null,
    // The open drawer: 'originals' | 'connection' | 'changes' | 'report' | null.
    drawer: null,
    // The garbled-names flow inside the originals drawer (views/sync/garbled.js).
    garbled: null,
    pendingError: null,
    // Phase 5 page state (never a reading): the Pro tab, the Files table's
    // direction, filter, window and the two tables' sort.
    tab: 'now',
    filesDir: 'up',
    filesFilter: '',
    filesAll: false,
    domainsSort: null,
    filesSort: null,
    acting: null,       // 'sync' | 'push' | 'pull' | 'disconnect' | 'token' | null
    actionMessage: null,
    actionError: null,
    actionErrorDetail: null, // the route's `detail`: shown, smaller, under the error
    actionErrorCode: null,   // the route's `code`: a token code opens Replace token
    // v4.2.1: the deletion guard's question (the outcome it arrived on):
    // {kind, details, confirmed}. Shown as the confirm card instead of the error.
    deletionAsk: null,
    // The question whose heading already took the focus (audit m4).
    deletionFocusedToken: null,
    // Delete them was pressed: its button goes with the card, so when that
    // run settles the focus returns to the button of the action it answered
    // (audit m4: it was left on the page body).
    focusAfterConfirm: null,
    // Phase 5: the run button a press started a run from (see onAction).
    focusAfterRun: null,
    statusErrorDetail: null,
    statusErrorCode: null,
    // The status READ itself failed (sync fix round, audit M1): {error,
    // detail, code} or null. Never "Not connected" and never the connect
    // form: a read that failed is not a measured absence. A kept connected
    // read stays on screen under the error; Try again re-reads.
    statusReadFailed: null,
    statusRetrying: false,
    // Replace token (2026-11-19). `token` holds keystrokes only until the
    // submit reads them: it is cleared at that moment, on cancel, and in the
    // teardown, and never written into markup (see renderTokenPanel).
    tokenForm: { open: false, dismissed: false, token: '', submitting: false, error: null, detail: null, code: null, focusPending: false },
    disconnectConfirmOpen: false,
    // `decision` is the connect flow's second screen, and it exists because
    // of the v3.32.0 incident: a refusal that leaves only a destructive door
    // open is not a guard. Shapes: null (no decision pending),
    // {kind:'overwrite', count, sample, createCount}, {kind:'adopt', originUrl},
    // {kind:'foreign', originUrl}, {kind:'remote-empty'|'remote-not-empty'}.
    // Every one of them offers at least one NON-destructive way forward.
    setupForm: {
      repoUrl: '', token: '', mode: 'push', submitting: false, error: null, errorDetail: null, errorCode: null,
      checking: false, decision: null, asideOutcome: null,
      // "Use that repository instead" replaced what the person typed: kept
      // here, said on the adopt card and put back by its Cancel (audit 9 —
      // the typed address is never overwritten silently).
      typedRepoUrl: null,
      // v4.17.0 (P2, A8): the form is drawn only once the person chose to
      // connect HERE (the page's link) — otherwise the page's ONE connect
      // control is the door into Setup › Backup.
      manual: false,
    },
  };
}

let state = freshState();

// ── THE LAST READ, KEPT ACROSS A VISIT (v4.5.1) ─────────────────────────
// The navigation audit measured Sync painting a skeleton on EVERY visit for
// ~120 ms, then the page popping in: `freshState()` threw away what the last
// visit had read. The last complete read of the status, the domain list, the
// Shared Brain summary and the backup report is kept here, at module level,
// stamped with when it was read, and painted at once on the next entry while
// the same reads run again. Only READINGS are kept — never a form, a token,
// a question, a decision or an outcome: every mount starts from freshState()
// (pinned in test-nav-transition §2). The one thing a mount takes over from
// an earlier one is a sync RUN's unseen outcome, and that comes from
// shared/sync-run.js (seedFromSyncRun), never from this kept read.
//
// ONLY A CONNECTED READ IS PAINTED AHEAD OF ITS REFRESH (v4.5.1 fix round,
// audit M2). The not-connected page is the connect FORM: a token field drawn
// from an old read, on an install that has since connected, was on screen
// for up to 1.5 s and took typing that the refresh then threw away. A kept
// "not connected" read is not seeded; that page is the ~3 ms local read the
// delay-gated loader never shows a loader for.
//
// NEVER A STALE COUNT AS CURRENT: a page painted from a kept read carries
// " — checking…" in its pending note from its FIRST paint until the refresh
// lands (checkingNoteHtml), so no frame claims an old count is current. The
// note is held invisible for CHECKING_HOLD_MS (150 ms) and then shown — a
// step, not a fade, so reduced motion holds it the same way — so a normal
// refresh (~5-30 ms here) removes it before it is seen; a slow `git status`
// on a big repo shows it, and it stays shown until the refresh lands.
// NOTHING BLINKS (v4.5.1 final round, re-audit open 1): a seeded mount does
// not begin the loading gate (the gate's 200 ms onChange repainted the
// column, rebuilt the mark and restarted its CSS hold, so it showed, went
// and came back), and the hold is a STATE (`checkingShown`), drawn into the
// markup, not an animation a repaint restarts. An ordinary refresh keeps one
// mark node from the first paint until it is removed. An identical refresh
// removes the note in place and repaints nothing; a changed one repaints
// once. The kept
// read is replaced after EVERY successful status read (loadStatus): connect,
// disconnect, Replace token and a write finishing elsewhere included.
let lastRead = null;
// A knowledge-folder switch drops it (app.js dropKeptData).
onKeptDataDrop(() => { lastRead = null; asideKept = null; });

// ── THE SET-ASIDE OUTCOME, KEPT UNTIL THIS COMPUTER CONNECTS (fix round) ──
// "That connection is set aside" says where the other connection went and
// how to undo it: the one record of a rename the person may need to reverse.
// It is shown under the connect form until a status read says this install
// is CONNECTED — across Connect presses, a decision card and a visit
// elsewhere (audit 6: it was shown once and gone at the next press). It is
// an outcome, not a reading, so it is NOT in `lastRead` (test-nav-transition
// §2): onEnter puts it back into the fresh form from here.
let asideKept = null;
/** The kept set-aside outcome (a copy), or null. */
export function keptAsideOutcome() { return asideKept ? { ...asideKept } : null; }
/** Keep an outcome; a CONNECTED status read drops it (forgetAsideIfConnected). */
function keepAsideOutcome(o) { asideKept = o ? { ...o } : null; }
/** PURE over the status: a connected read ends the outcome's life. */
export function forgetAsideIfConnected(status) {
  if (status && status.configured === true) asideKept = null;
  return asideKept;
}

/** A copy of the readings in `st`, stamped. PURE. */
export function snapshotSyncReadings(st, now) {
  return {
    status: st.status, statusError: st.statusError, statusErrorDetail: st.statusErrorDetail, statusErrorCode: st.statusErrorCode,
    domains: Array.isArray(st.domains) ? st.domains.slice() : [], sb: st.sb, backup: st.backup === undefined ? undefined : st.backup,
    // Phase 5: the identity map, the Down count's reading and the pending
    // lists are readings too (each says when it was taken, or is re-read).
    identity: st.identity || {}, remote: st.remote || null, pending: st.pending || null,
    // v4.12.0: the Backup page's own readings (overview, originals, computers).
    overview: st.overview || null, originals: st.originals || null, computers: st.computers || null,
    readAt: now,
  };
}

/** Paint a kept read into a fresh mount's state (PURE over `st`). The page
 *  is then not loading; it is revalidating. Returns `st`. */
export function seedFromLastRead(st, read) {
  if (!read || !read.status || read.status.configured !== true) return st;
  st.status = read.status;
  st.statusError = read.statusError || null;
  st.statusErrorDetail = read.statusErrorDetail || null;
  st.statusErrorCode = read.statusErrorCode || null;
  st.domains = Array.isArray(read.domains) ? read.domains.slice() : [];
  st.sb = read.sb === undefined ? null : read.sb;
  if (read.backup !== undefined) st.backup = read.backup;
  st.identity = read.identity || {};
  st.remote = read.remote || null;
  st.pending = read.pending || null;
  st.overview = read.overview || null;
  st.originals = read.originals || null;
  st.computers = read.computers || null;
  st.loading = false;
  st.revalidating = true;
  st.checkingShown = false;
  st.readAt = read.readAt;
  return st;
}

/** The kept read, replaced by what this mount just read. */
function keepLastRead() { lastRead = snapshotSyncReadings(state, Date.now()); }

/** The pending note's revalidation mark: a page painted from a kept read
 *  says so from its first paint until the refresh lands (see `lastRead`).
 *  Drawn hidden until the hold has passed (`checkingShown`). PURE. */
export function checkingNoteHtml(st) {
  if (!st || st.revalidating !== true) return '';
  return '<span class="sync-checking' + (st.checkingShown === true ? ' is-shown' : '') + '"> \u2014 checking\u2026</span>';
}

/** The same mark on a FIGURE (a row's chip, a Pro tile): every count painted
 *  from the kept read says it is being checked, not only the sentence
 *  (sync fix round, audit 7). One class, so the hold, the in-place show and
 *  the removal (armCheckingMark, endRevalidation) reach every mark. PURE. */
export function checkingFigureHtml(st) {
  if (!st || st.revalidating !== true) return '';
  return '<span class="sync-checking sync-checking-figure' + (st.checkingShown === true ? ' is-shown' : '') + '">checking\u2026</span>';
}

/** How long the checking mark is held invisible (see `lastRead`). */
export const CHECKING_HOLD_MS = 150;
let checkingTimer = null;

function clearCheckingTimer() {
  if (checkingTimer !== null) { clearTimeout(checkingTimer); checkingTimer = null; }
}

/** The hold starts with the seeded paint. When it passes and the refresh is
 *  still out, the mark is shown IN PLACE (the same node; no repaint), and
 *  `checkingShown` keeps it shown in any repaint until the refresh lands. */
function armCheckingMark(token) {
  clearCheckingTimer();
  checkingTimer = setTimeout(() => {
    checkingTimer = null;
    if (!isCurrentMount(token) || !state || state.revalidating !== true) return;
    state.checkingShown = true;
    let marks = null;
    try { marks = document.querySelectorAll('.sync-checking'); } catch { marks = null; }
    if (marks) for (const m of marks) { try { m.classList.add('is-shown'); } catch { /* gone */ } }
  }, CHECKING_HOLD_MS);
}

/** A revalidation starts: remember what the page shows. */
function beginRevalidation() {
  return { key: readingsKey(state) };
}

/** A revalidation ends. A changed reading repaints once (scroll and focus
 *  kept); an identical one removes the "checking" mark in place and
 *  repaints nothing. */
function endRevalidation(r, token) {
  state.revalidating = false;
  state.checkingShown = false;
  clearCheckingTimer();
  // A changed reading is a BACKGROUND paint (phase 5): it waits while a menu
  // is open or a field has focus (paintIdle), never closing either.
  if (readingsKey(state) !== r.key) { paintIdle(token); return; }
  let marks = null;
  try { marks = document.querySelectorAll('.sync-checking'); } catch { marks = null; }
  if (!marks) { preserveMainScroll(() => render(token)); return; }
  for (const m of marks) { try { m.remove(); } catch { /* gone */ } }
}

// ── BACKGROUND PAINTS WAIT; A PRESSED PAINT NEVER DOES (phase 5) ──────────
// A reading that lands on its own (the revalidation, the Down count, the
// pending lists, a write settling elsewhere) repaints the column, and a
// repaint rebuilds an open "···" menu (closing it) and a focused field. So a
// background paint waits while a listbox is open or a text field on this page
// has focus, and tries again every IDLE_RETRY_MS. A paint a press asked for
// (a run's outcome, a form, the Pro switch) calls render() directly.
export const IDLE_RETRY_MS = 700;
let idleRetry = null;

/** Is the person in the middle of something a repaint would break? */
export function holdsInput(doc, listboxOpen) {
  if (listboxOpen) return true;
  const a = doc && doc.activeElement;
  if (!a || a === doc.body) return false;
  const tag = String(a.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
  return typeof a.closest === 'function' ? !!a.closest('.syn-page') : false;
}

function paintIdle(token) {
  if (!isCurrentMount(token)) return;
  let open = false;
  try { open = isListboxOpen(); } catch { open = false; }
  let hold = false;
  try { hold = holdsInput(document, open); } catch { hold = false; }
  if (hold) {
    if (idleRetry !== null) clearTimeout(idleRetry);
    idleRetry = setTimeout(() => { idleRetry = null; paintIdle(token); }, IDLE_RETRY_MS);
    return;
  }
  preserveMainScroll(() => render(token));
}

/** Did a refresh change anything the page shows? (So an identical refresh
 *  repaints nothing.) */
function readingsKey(r) {
  try {
    // statusReadFailed is a reading too (final round, N1): a re-read that FAILS
    // over a kept page must repaint, so its notice and Try again appear —
    // otherwise only the checking marks go and stale counts read as current.
    return JSON.stringify([r.status, r.statusError, r.statusErrorDetail, r.statusErrorCode, r.statusReadFailed, r.domains, r.sb, r.backup, r.identity, r.remote, r.pending, r.overview, r.originals, r.computers]);
  } catch { return String(Math.random()); }
}

// Same discipline as chat.js/domains.js — see the file-header comment
// above. Read fresh inside a handler invoked SYNCHRONOUSLY by a real click
// (safe: nothing can re-mount between the click firing and that line
// running); captured as a local BEFORE any await in every async function,
// and threaded through rather than re-derived afterward.
let myMountToken = 0;

// Delay-gated loading indicator for this view's entry load. Built in
// onEnter, cancelled in the teardown. See shared/loading-gate.js.
let loadGate = null;

// Unsubscribe function for this mount's write-gate subscription (see
// onWriteGateChange in app.js) — released in teardown, same discipline
// views/ingest.js already uses. A torn-down mount must stop reacting to
// gate changes; leaving this subscribed would re-render a view that no
// longer owns the sidebar/main DOM (setSidebar/setMain's own token guard
// would refuse the paint, but there is no reason to even try).
let unsubscribeWriteGate = null;

// This mount's subscription to the shell-level sync run (shared/sync-run.js).
let unsubscribeSyncRun = null;

// Module level, NOT per mount: these hooks run when a run settles, whichever
// view is on screen by then. `beforeSettle` is awaited BEFORE the run clears,
// so the remote badge's fetch finishes before any Sync button is live again.
configureSyncRun({
  beforeSettle: settleSyncBadges,
  // Re-audit F6: a renamed branch is said after the outcome (SM.withHealedLine).
  describe: (kind, data) => SM.withHealedLine((data && data.message) || describeResult(kind, data), data),
});

// Repaint the RAIL badge after a push/pull/sync — both halves become wrong at
// exactly that moment (the local count just dropped; a pull consumed what was
// waiting on GitHub). Awaited by the runner BEFORE it clears the run, and the
// ordering is the fix, not an aesthetic choice: refreshSyncRemoteBadge()
// issues a real `git fetch`, and a button handed back while it runs let the
// user's own pull race it (reproduced against real git, 11 failures in 12).
// brain/sync.js also serialises its fetches, so this is the second of two
// layers; a UI that hands back a button while it is still working is worth
// removing on its own merits. Awaiting is safe: refreshSyncRemoteBadge()
// never throws or rejects. Ungated on any mount token: the rail outlives
// every view.
async function settleSyncBadges() {
  refreshSyncBadge();
  await refreshSyncRemoteBadge();
}

// PURE over the state object it is handed: paint the shell-level run (or its
// outcome) into a mount's `state`. A running run shows as this view's own
// `acting`; a finished one clears that and shows its sentence — unless a
// mounted Sync page already showed it and the user then left (`seen`).
export function seedFromSyncRun(st, run, outcome) {
  if (run) {
    st.acting = run.kind;
    st.actionMessage = null;
    st.actionError = null;
    st.actionErrorDetail = null;
    st.actionErrorCode = null;
    st.deletionAsk = null;
    return st;
  }
  if (st.acting && SYNC_RUN_KINDS.indexOf(st.acting) !== -1) st.acting = null;
  if (outcome && !outcome.seen) {
    st.actionMessage = outcome.ok ? outcome.message : null;
    st.actionError = outcome.ok ? null : outcome.error;
    st.actionErrorDetail = outcome.ok ? null : (outcome.detail || null);
    st.actionErrorCode = outcome.ok ? null : (outcome.code || null);
    st.deletionAsk = !outcome.ok && outcome.details && typeof outcome.details.confirmToken === 'string' && typeof outcome.details.count === 'number'
      ? { kind: outcome.kind, details: outcome.details, confirmed: outcome.confirmed || [], outcome }
      : null;
  } else if (outcome && outcome.dismissed) {
    st.deletionAsk = null;
  }
  return st;
}

// The Pro tab this device last showed (a convenience, per browser; a failure
// to read or write it changes nothing). A Pro-only tab with Pro off falls back
// to Now (shared/tabs.js activeTab).
const TAB_KEY = 'curator-next-sync-tab';
function rememberedTab() {
  try { const v = localStorage.getItem(TAB_KEY); return v === 'changes' || v === 'connection' ? v : 'now'; } catch { return 'now'; }
}
function rememberTab(id) { try { localStorage.setItem(TAB_KEY, id); } catch { /* not kept */ } }

let unsubscribePro = null;
let unsubscribeStatus = null;
// Fix round 2 (re-audit R3): a reading someone else asked for that lands
// while this page's own reads are out is QUEUED (the newest only) and applied
// when they end — never painted mid-refresh (one checking mark), never lost.
let queuedStatus = null;
let ownStatusSeq = 0;

registerView('sync', {
  // Phase 5: one object page whose tabs are its navigation — the shell takes
  // the sidebar column out while Sync is mounted (app.js mountView).
  noSidebar: true,
  onEnter(mountToken) {
    state = freshState();
    state.tab = rememberedTab();
    myMountToken = mountToken;
    queuedStatus = null;
    ownStatusSeq = 0;
    // The last visit's readings, at once (see `lastRead`); the reads below
    // refresh them in place.
    seedFromLastRead(state, lastRead);
    // A run started on an earlier mount (or another view) is still going, or
    // finished while the user was elsewhere: show it, never an idle page.
    seedFromSyncRun(state, currentSyncRun(), lastSyncOutcome());
    // The set-aside outcome stays until this computer connects (asideKept).
    state.setupForm.asideOutcome = keptAsideOutcome();
    unsubscribeSyncRun = onSyncRunChange(() => onSyncRunChanged(mountToken));
    loadGate = createLoadingGate({
      onChange: () => { if (isCurrentMount(mountToken)) render(mountToken); },
    });
    // A page painted from the kept read is not loading: no gate (its 200 ms
    // repaint rebuilt the checking mark and made it blink; see `lastRead`).
    if (state.revalidating === true) armCheckingMark(mountToken);
    else loadGate.begin();
    render(mountToken);
    // A COLD LOAD (the app opened on Sync, nothing pressed) leaves the focus
    // on <body>: it is parked on #main, the landmark with tabindex -1 and no
    // ring, exactly as the shell parks it on a crossing (audit 12). A rail
    // press keeps its focus on the rail and is not touched.
    parkFocusIfBody();
    loadAll(mountToken).catch((err) => reportAsyncMountFailure(mountToken, err));

    // Re-render whenever ANY domain's write-gate state changes — e.g. an
    // ingest starts/finishes on some domain while the user is sitting on
    // Sync. This view only READS the gate to decide its own button/notice
    // state; it never begins a write itself.
    unsubscribeWriteGate = onWriteGateChange(() => onGateChange(mountToken));
    // The Pro switch is a press: its paint is never deferred.
    unsubscribePro = onProChange(() => { if (isCurrentMount(mountToken)) render(mountToken); });
    // v4.12.1 (owner F1): a status reading the rail's poll or Home asked for
    // lands here too — the page's count is the rail's count, never a second.
    unsubscribeStatus = onSyncStatus((r) => onBackupSyncStatus(mountToken, r));

    return () => {
      if (unsubscribePro) { unsubscribePro(); unsubscribePro = null; }
      if (unsubscribeStatus) { unsubscribeStatus(); unsubscribeStatus = null; }
      if (idleRetry !== null) { clearTimeout(idleRetry); idleRetry = null; }
      // L2 fix (re-audit finding): don't let a typed-but-unsubmitted (or
      // in-flight, later-abandoned) GitHub token sit in memory after the
      // user leaves this view. onConnect()'s success path already clears
      // state.setupForm.token, but that clear sits behind an early return
      // that skips it entirely if the connect happens to resolve after
      // the user has already navigated away — this is the unconditional
      // backstop.
      state.setupForm.token = '';
      // The same backstop for Replace token's field.
      if (state.tokenForm) state.tokenForm.token = '';

      // Timer hygiene (load-bearing): an armed delay timer that survives
      // this teardown would paint a loader into whatever view comes next.
      if (loadGate) { loadGate.cancel(); loadGate = null; }
      clearCheckingTimer();
      if (unsubscribeWriteGate) { unsubscribeWriteGate(); unsubscribeWriteGate = null; }
      // Leaving does NOT touch the run — it keeps going in the shell. Only
      // this mount stops listening; an outcome it already showed is spent.
      if (unsubscribeSyncRun) { unsubscribeSyncRun(); unsubscribeSyncRun = null; }
      // A DELETION QUESTION is not an outcome: it stays unseen until it is
      // answered (Cancel or Delete them), so a return re-seeds the same card
      // (seedFromSyncRun) instead of losing it (audit 8; also so on main).
      if ((state.actionMessage || state.actionError) && !state.deletionAsk) markOutcomeSeen(lastSyncOutcome());
    };
  },
});

// v4.17.0 (P2, contract §3.8): a Setup step finished (Backup connected,
// token replaced, …): re-read, so the page shows what Setup changed.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('curator:setup-changed', () => {
    const t = myMountToken;
    if (!isCurrentMount(t)) return;
    loadAll(t).then(() => { if (isCurrentMount(t)) render(t); }).catch(() => {});
  });
}

// The shell-level run started, or settled. Re-read the counts after a
// settle: the pending count, "last synced" and the domain list all changed.
// The render() AFTER the re-read is load-bearing (HIGH-1, third re-audit
// round): loadStatus() only mutates state, and without a paint the button
// stayed on "Pushing…" forever after a push that had succeeded on disk.
// The domain list is re-read too (v3.72.1, F4): a pull can bring a domain in
// or prune one, and the sidebar must not name a folder that is gone.
function onSyncRunChanged(mountToken) {
  if (!isCurrentMount(mountToken)) return;
  const wasActing = state.acting;
  const run = currentSyncRun();
  seedFromSyncRun(state, run, lastSyncOutcome());
  // A refused token: the panel opens beside the error and takes the focus once.
  if (!run && tokenPanelOpen(state)) state.tokenForm.focusPending = true;
  render(mountToken);
  if (!run && state.focusAfterConfirm) {
    // A new question (the set changed) takes the focus on its own heading.
    const btnId = state.deletionAsk ? null : state.focusAfterConfirm;
    state.focusAfterConfirm = null;
    let lost = false;
    try { lost = !document.activeElement || document.activeElement === document.body; } catch { lost = false; }
    // Push only / Pull only are Pro's (Changes); with Pro off the run's
    // button is Back up now (phase 5: never body).
    const btn = btnId && lost ? (document.getElementById(btnId) || document.getElementById('btn-sync-now')) : null;
    if (btn && typeof btn.focus === 'function') { try { btn.focus(); } catch { /* not focusable */ } }
  }
  if (!run && state.focusAfterRun) {
    const id = state.focusAfterRun;
    state.focusAfterRun = null;
    let lost = false;
    try { lost = !document.activeElement || document.activeElement === document.body; } catch { lost = false; }
    if (lost) focusFirst([id, 'btn-sync-now']);
  }
  if (!run && wasActing && SYNC_RUN_KINDS.indexOf(wasActing) !== -1) {
    Promise.all([loadStatus(mountToken), loadDomains(mountToken), loadBackup(mountToken)])
      .then(() => { if (isCurrentMount(mountToken)) { keepLastRead(); render(mountToken); refreshExtras(mountToken); } })
      .catch(reportAsyncActionFailure);
  }
}

// A write-gate change while this view is mounted (v3.72.1, F3). It always
// repaints (the buttons' busy state). When every write has settled it also
// re-reads /api/sync/status: a write that just FINISHED elsewhere (an ingest,
// a Shared Brain pull) changed the files this page counts, and the rail badge
// re-reads at this same moment (app.js), so without this the page and the
// rail showed one field with two values. Not mid-write: git status is
// repo-wide, and a count taken while a write is running is already stale.
function onGateChange(mountToken) {
  if (!isCurrentMount(mountToken)) return;
  // A write starting or ending elsewhere is not a press here: a background
  // paint (phase 5), which waits while a menu is open or a field has focus.
  paintIdle(mountToken);
  if (!crossWriteBusy()) {
    Promise.all([loadStatus(mountToken), loadBackup(mountToken)])
      .then(() => { if (isCurrentMount(mountToken)) { paintIdle(mountToken); refreshExtras(mountToken); } })
      .catch(reportAsyncActionFailure);
  }
}

// ── Cross-view write gate (see this file's header comment) ────────────────

// FAIL-OPEN: if isAnyWriteBusy() itself throws for any reason, every Sync
// button stays enabled rather than becoming permanently stuck disabled.
// The backend's guardConcurrent() 409 is the real safety net (see the
// header comment) — losing the proactive frontend signal just means the
// user occasionally sees that 409 instead of a disabled button, which is
// the pre-existing behaviour this change is layered on top of, not a new
// failure mode.
function crossWriteBusy() {
  try {
    return isAnyWriteBusy();
  } catch (err) {
    console.error('[sync] isAnyWriteBusy() failed — failing OPEN (Sync buttons stay enabled)', err);
    return false;
  }
}

// Best-effort "what's busy" for a disabled control's tooltip.
// isAnyWriteBusy() alone can't say which domain or what kind of write —
// app.js's write-gate is keyed per-domain (getDomainWriteLabel(domain)),
// so this asks it about every domain this view already knows about (from
// GET /api/domains, loaded into state.domains). A busy domain this view
// hasn't loaded — a race on first paint, or a Shared Brain mirror slug the
// domains list doesn't happen to include — still correctly counts toward
// crossWriteBusy() above (the buttons still disable); it only means the
// tooltip falls back to a generic message instead of naming the domain.
function activeWriteInfo() {
  try {
    for (const d of state.domains) {
      const label = getDomainWriteLabel(d);
      if (label) return { domain: d, label };
    }
  } catch (err) {
    console.error('[sync] getDomainWriteLabel() failed while building a tooltip', err);
  }
  return null;
}

function crossWriteTitle() {
  const info = activeWriteInfo();
  return info
    ? 'A write (' + info.label + ') is running for domain "' + info.domain +
      '" — wait for it to finish, or it may conflict with this backup.'
    : 'A write is running in another view — wait for it to finish, or it may conflict with this backup.';
}

async function loadAll(token) {
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  // v4.5.1, the kept read (see `lastRead`). No `typeof` guard: a suite that
  // lifts this function must give it the helpers, or it fails loudly (audit
  // M3: a guard here made deleting a helper a silent no-op).
  const reval = state.revalidating ? beginRevalidation() : null;
  // THE CONNECT FORM IS RELEASED ON /status ALONE (sync fix round, audit M2).
  // A return to a page last read as not connected paints an inert picture of
  // the card while the read lands; it used to stay inert until ALL FIVE reads
  // had landed (and the gate's clamp), so a slow Shared Brain list or backup
  // walk ate a click and the typing that followed. The moment the status says
  // "not connected" (cleanly), the live card is painted; the other readings
  // land later as a background paint, which waits while a field has focus.
  let released = false;
  const statusRead = loadStatus(token).then(() => {
    if (reval || !isCurrentMount(token) || !state.loading) return;
    if (!state.statusReadFailed && state.status && state.status.configured === false) {
      released = true;
      if (gate) gate.cancel();
      state.loading = false;
      render(token);
    }
  });
  await Promise.all([statusRead, loadDomains(token), loadSharedBrainSummary(token), loadJob(token), loadBackup(token)]);
  if (!isCurrentMount(token)) return;
  // Re-audit R3: a newer reading that landed meanwhile is the page's now.
  takeQueuedStatus(token);
  keepLastRead();
  // Phase 5: the Down count and the pending lists, read AFTER the page has
  // its status, never awaited here (the Down count may wait on GitHub).
  refreshExtras(token);
  if (reval) {
    // The gate was never begun for a seeded mount (onEnter), so there is
    // nothing to settle: the page was never loading.
    state.loading = false;
    endRevalidation(reval, token);
    return;
  }
  if (released) {
    // Already painted live on the status alone: the rest is a background
    // paint (the gate was cancelled, so settle() would never call back).
    paintIdle(token);
    return;
  }
  // Delay-gated: settle() paints immediately when no loader was ever shown
  // (the measured case here — this load lands in ~3 ms), and holds the
  // result back only long enough to honour the min-visible clamp when one
  // WAS shown. See shared/loading-gate.js.
  settleGate(gate, () => {
    state.loading = false;
    render(token);
  });
}

// Deliberately does NOT render itself — every caller (loadAll, and
// HIGH-1's onAction below) is responsible for rendering once it has
// finished awaiting whatever ELSE it also needed, so a caller with more
// work to do after this doesn't render twice for no reason. Do not add a
// render() call here without checking every call site.
async function loadStatus(token) {
  // v4.12.1 (owner F1): the ONE status reading (shared/sync-status.js) — the
  // rail and Home repaint from the same answer, so the three never disagree.
  const r = await readSyncStatus({ origin: 'backup' });
  if (r && (r.seq || 0) > ownStatusSeq) ownStatusSeq = r.seq || 0;
  applyStatusReading(token, r);
}

/** v4.12.1 (owner F1): a status reading the rail's poll or Home asked for
 *  lands on this page too — the page's count is the rail's count. */
function onBackupSyncStatus(mountToken, r) {
  if (!r || r.origin === 'backup' || !isCurrentMount(mountToken)) return;
  if (!(r.ok && r.data && typeof r.data.configured === 'boolean')) return;
  // While the page's own reads are out (loading, or revalidating a kept read)
  // the reading waits — the newest one — and lands when they end
  // (takeQueuedStatus), so the page paints once (one checking mark,
  // e2e-navigation SY) and still ends on the newest count (re-audit R3).
  if (state.loading || state.revalidating) {
    if (!queuedStatus || (r.seq || 0) > (queuedStatus.seq || 0)) queuedStatus = r;
    return;
  }
  applyStatusReading(mountToken, r);
  paintIdle(mountToken);
}

/** The queued reading, applied once the page's own reads have landed — only
 *  when it is newer than the page's own (newest wins). */
function takeQueuedStatus(token) {
  const q = queuedStatus;
  queuedStatus = null;
  if (q && (q.seq || 0) > ownStatusSeq) applyStatusReading(token, q);
}

/** One status reading → this page's state (loadStatus's, and every reading
 *  the shell's poll or Home asked for while this page is open). */
function applyStatusReading(token, r) {
  try {
    if (r && r.networkError) throw r.networkError;
    const res = { ok: !!(r && r.ok), status: r ? r.status : 0 };
    const data = r ? r.data : null;
    const parseErr = r ? r.parseError : null;
    if (!isCurrentMount(token)) return;
    // An unreadable body (an HTML page) goes to net.js as it came, so its
    // sentence and catalogue code (server-outdated) are net.js's, never the parser's.
    if (parseErr) throw parseErr;
    // A READ THAT FAILED IS NOT "NOT CONNECTED" (sync fix round, audit M1).
    // A 500, an unreadable body, or an answer with no `configured` at all is
    // a failed read: the page says so with Try again — never the connect form
    // on an install that is connected — and a kept read stays on screen.
    if (!res.ok || !data || typeof data.configured !== 'boolean') {
      const e = new Error((data && typeof data.error === 'string' && data.error) || 'The Curator could not read the Backup status.');
      e.detail = (data && typeof data.detail === 'string' && data.detail) || null;
      e.code = (data && typeof data.code === 'string' && data.code) || null;
      throw e;
    }
    state.statusReadFailed = null;
    forgetAsideIfConnected(data);
    state.status = data;
    state.statusError = data.error || null;
    state.statusErrorDetail = (data && typeof data.detail === 'string' && data.detail) || null;
    state.statusErrorCode = (data && typeof data.code === 'string' && data.code) || null;
    // EVERY successful status read replaces the kept read (audit M2): connect,
    // disconnect, Replace token and a write settling elsewhere all re-read
    // through here, and a visit after them must not paint the read before.
    keepLastRead();
  } catch (err) {
    if (!isCurrentMount(token)) return;
    // state.status is LEFT as it was: a kept connected read stays painted.
    const u = userMessageFrom(err);
    state.statusReadFailed = { error: u.error, detail: u.detail || null, code: u.code || null };
  }
}

/** Try again after a failed status read: every reading, then one paint a press asked for. */
async function retryStatus(token) {
  if (state.statusRetrying) return;
  state.statusRetrying = true;
  render(token);
  await Promise.all([loadStatus(token), loadDomains(token), loadBackup(token)]);
  if (!isCurrentMount(token)) return;
  state.statusRetrying = false;
  state.loading = false;
  if (!state.statusReadFailed) keepLastRead();
  render(token);
  // The Try again button goes with a good read: focus to the page's first control.
  const a = safeActive();
  if (!a || a === document.body) {
    if (!focusFirst(['btn-sync-now', 'setup-repo-url', 'syn-connect-door'])) {
      try { const b = document.querySelector('.syn-page [data-syn-act="status-retry"]'); if (b) b.focus(); } catch { /* not focusable */ }
    }
  }
  if (!state.statusReadFailed) refreshExtras(token);
}

/** The status-read failure, in full, with Try again (both modes). */
function statusReadFailedHtml() {
  const f = state.statusReadFailed;
  if (!f) return '';
  return SP.statusReadNotice(f.error, f.detail, f.code && isCatalogueCode(f.code) ? f.code : '', state.statusRetrying);
}

/** On a cold load nothing holds the focus: park it on #main (see onEnter). */
function parkFocusIfBody() {
  try {
    const a = document.activeElement;
    if (a && a !== document.body) return;
    const main = document.getElementById('main');
    if (!main || typeof main.focus !== 'function') return;
    main.setAttribute('data-focus-parked', '');
    main.focus({ preventScroll: true });
    const clear = () => { main.removeAttribute('data-focus-parked'); main.removeEventListener('blur', clear); };
    main.addEventListener('blur', clear);
  } catch { /* no document focus to set */ }
}

// A run this page did not start — a reload mid-sync, or the Context page's
// Sync button — is still the user's sync: follow it (shared/sync-run.js
// polls GET /api/sync/job until it ends). Read-only and local.
async function loadJob(token) {
  try {
    const res = await fetch('/api/sync/job');
    if (!res.ok) return;
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    adoptServerSyncJob(data);
  } catch { /* no job information — the page shows what it knows */ }
}

// What is not backed up. Local, no fetch. A failure here leaves the panel away
// rather than saying "nothing is left out", which would be a claim it cannot make.
async function loadBackup(token) {
  // v4.12.0: the Backup page's own readings travel with the report — one
  // call site everywhere the page re-reads what is backed up.
  const extras = Promise.all([loadOverview(token), loadOriginals(token), loadComputers(token)]);
  try {
    const res = await fetch('/api/sync/backup-report');
    const data = res.ok ? await res.json() : null;
    if (isCurrentMount(token)) state.backup = data;
  } catch {
    if (isCurrentMount(token)) state.backup = null;
  }
  await extras;
}

// ── v4.12.0: the Backup page's three local reads ────────────────────────────
// Each is a JSON read; any failure (a 404 before v4.12.0's server, 409 when not
// connected, an unreadable body) leaves it null and the page falls back to
// /status and /remote-status — never a guessed figure.
async function readJsonOrNull(url) {
  try {
    const res = await fetch(url);
    const data = await res.json();
    return res.ok && data && data.ok !== false ? data : null;
  } catch { return null; }
}
async function loadOverview(token) {
  const d = await readJsonOrNull('/api/sync/overview');
  if (isCurrentMount(token)) state.overview = d;
}
async function loadOriginals(token) {
  const d = await readJsonOrNull('/api/sync/originals');
  if (isCurrentMount(token)) state.originals = d;
}
async function loadComputers(token) {
  const d = await readJsonOrNull('/api/computers');
  if (isCurrentMount(token)) state.computers = d;
}

async function loadDomains(token) {
  try {
    const res = await fetch('/api/domains');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.domains = data.domains || [];
    state.identity = data.identity && typeof data.identity === 'object' ? data.identity : {};
  } catch {
    if (!isCurrentMount(token)) return;
    state.domains = [];
    state.identity = {};
  }
}

// ── Phase 5: the Down count and the pending lists ───────────────────────────
// GET /api/sync/remote-status is the server's CACHED check (5 min; a failure
// 1 min; one in flight at a time) — the same call the rail badge makes, so
// reading it here adds no fetch of its own beyond what that cache allows.
// GET /api/sync/pending is local and read-only. Neither failing is an error on
// this page: the Down row says "could not be checked", Pro's Files says the
// list could not be read and offers Try again.
async function loadRemote(token) {
  try {
    const res = await fetch('/api/sync/remote-status');
    const data = res.ok ? await res.json() : null;
    if (!isCurrentMount(token)) return;
    state.remote = data && data.configured !== false ? data : null;
  } catch {
    if (isCurrentMount(token)) state.remote = { remoteChecked: false, behindFiles: null, remoteError: 'Could not reach The Curator to check GitHub.' };
  }
}

async function loadPending(token) {
  try {
    const res = await fetch('/api/sync/pending');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    if (res.ok && data && data.configured === true) {
      state.pending = data;
      state.pendingState = 'idle';
      state.pendingError = null;
    } else if (res.status === 409) {
      state.pending = null;
      state.pendingState = 'idle';
    } else {
      state.pendingState = 'error';
      state.pendingError = (data && data.error) || 'The Curator could not list the files.';
    }
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.pendingState = 'error';
    state.pendingError = userMessageFrom(err).error;
  }
}

/** What the extras put on screen (the remote's loading only shows while there is no reading). */
function extrasKey(st) {
  return readingsKey(st) + '|' + st.pendingState + '|' + (st.remote ? '' : String(!!st.remoteLoading));
}

/**
 * Read the pending lists (local, fast), then the Down count (may wait on
 * GitHub), then the lists again when the Down count moved the remote ref.
 * Each landing is a BACKGROUND paint unless `pressed` (Try again).
 */
async function refreshExtras(token, pressed) {
  if (!isCurrentMount(token) || !state.status || state.status.configured !== true) return;
  // A landing that changed nothing on screen paints nothing (the v4.5.1 rule:
  // an identical refresh repaints nothing, so nothing blinks).
  let shown = extrasKey(state);
  const paint = () => {
    if (!isCurrentMount(token)) return;
    keepLastRead();
    const now = extrasKey(state);
    if (now === shown && !pressed) return;
    shown = now;
    if (pressed) render(token); else paintIdle(token);
  };
  state.remoteLoading = true;
  if (!state.pending) state.pendingState = 'loading';
  await loadPending(token);
  paint();
  if (!isCurrentMount(token)) return;
  const before = state.remote ? state.remote.behindFiles : undefined;
  await loadRemote(token);
  if (!isCurrentMount(token)) return;
  state.remoteLoading = false;
  if (state.remote && state.remote.remoteChecked && state.remote.behindFiles !== before) await loadPending(token);
  paint();
}

// Read-only, best-effort — a 404 (flag off) or any failure just means
// "nothing to report", never surfaced as an error in this view.
async function loadSharedBrainSummary(token) {
  try {
    const flagRes = await fetch('/api/sharedbrain/feature-flag');
    const flag = await flagRes.json();
    if (!flag.enabled) { if (isCurrentMount(token)) state.sb = { enabled: false, connections: [] }; return; }
    const listRes = await fetch('/api/sharedbrain/list');
    // `connections: null` = the list could not be read. It is NOT rendered
    // as "Not connected" — a failed read is not a measured absence.
    if (!listRes.ok) { if (isCurrentMount(token)) state.sb = { enabled: true, connections: null }; return; }
    const list = await listRes.json();
    // v3.72.1 (F11): EVERY connection, not `connections[0]` — a user with
    // two Shared Brains was told only about the first.
    const connections = Array.isArray(list.connections) ? list.connections : null;
    if (isCurrentMount(token)) state.sb = { enabled: true, connections };
  } catch {
    if (isCurrentMount(token)) state.sb = { enabled: false, connections: [] };
  }
}

// ── Render ───────────────────────────────────────────────────────────────

function render(token) {
  // A repaint rebuilds the Replace token field; whoever was typing in it keeps
  // the focus (a write finishing elsewhere repaints this page).
  let refocus = false;
  try { refocus = !!document.activeElement && document.activeElement.id === 'sync-token-input'; } catch { refocus = false; }
  if (refocus && state.tokenForm) state.tokenForm.focusPending = true;
  // The same for the deletion card's heading (audit m4): a repaint after the
  // run settles (the counts re-read) rebuilds it, and the focus must stay.
  try {
    if (document.activeElement && document.activeElement.id === 'sync-deletion-title') state.deletionFocusedToken = null;
  } catch { /* no document focus to read */ }
  // And for any other control this page draws (phase 5): the three run
  // buttons (audit m4), a tab, the "···" trigger, the Files filter with its
  // caret, a row's action, Turn on Pro. A repaint puts focus back on the same
  // control when it would otherwise fall to the page body.
  const keep = focusKeyOf(safeActive());
  renderSidebar(token);
  renderMain(token);
  wireListeners();
  restoreFocusKey(keep);
}

function safeActive() {
  try { return document.activeElement; } catch { return null; }
}

/** What to put focus back on after a repaint: an id, or a data attribute. PURE over the element. */
export function focusKeyOf(a) {
  if (!a || (typeof document !== 'undefined' && a === document.body)) return null;
  const id = a.id || '';
  if (id === 'sync-token-input') return null; // the token form's own focusPending owns it
  if (id) {
    const caret = typeof a.selectionStart === 'number' ? { start: a.selectionStart, end: a.selectionEnd } : null;
    return { id, caret };
  }
  const attr = a.getAttribute && (a.getAttribute('data-syn-act') ? 'data-syn-act' : a.getAttribute('data-kit-seg') ? 'data-kit-seg' : null);
  return attr ? { attr, value: a.getAttribute(attr) } : null;
}

function restoreFocusKey(k) {
  if (!k) return;
  try {
    const a = document.activeElement;
    if (a && a !== document.body) return; // something took the focus on purpose
    const el = k.id ? document.getElementById(k.id) : document.querySelector('.syn-page [' + k.attr + '="' + String(k.value).replace(/"/g, '') + '"]');
    if (!el || typeof el.focus !== 'function') return;
    el.focus();
    if (k.caret && typeof el.setSelectionRange === 'function') { try { el.setSelectionRange(k.caret.start, k.caret.end); } catch { /* not a text field */ } }
  } catch { /* not focusable right now */ }
}

// Phase 5: Sync draws no sidebar (registered noSidebar: true, so the shell
// takes the column out). The column is still written empty for this mount,
// so nothing of the view before it lingers in the hidden column. The old
// "Domains backed up" list is gone in both modes; Pro's Changes › By domain
// is the per-domain reading now, with real counts.
function renderSidebar(token) {
  setSidebar('', token);
}

/** The kept read says this install was not connected, and read cleanly. */
function keptNotConnected() {
  return !!(lastRead && lastRead.status && lastRead.status.configured === false && !lastRead.statusError);
}

function renderMain(token) {
  const s = state.status;
  if (state.loading) {
    // A RETURN to a page last read as not connected (phase 5, e2e-navigation
    // G4 at 375 px: with no sidebar, the column was the header alone until the
    // ~3 ms read landed). The kept read is still NOT seeded (v4.5.1 audit M2,
    // test-nav-transition 2.8): this is a picture of the card, `inert` — no
    // field takes focus or typing, no button presses — drawn from a fresh form
    // (never a kept value), and replaced by the live card, or the connected
    // page, the moment the status read lands.
    if (keptNotConnected()) {
      // VISIBLY held (audit M2): the card is drawn dimmed with the busy
      // cursor (`.syn-held`), so it never reads as a live form; it is replaced
      // the moment the status read lands (loadAll's release). No word is added
      // to the sentence: at 375 px a shown mark wrapped it onto one more line
      // and moved the card under the first frame (e2e-navigation G4, cov 7/10).
      setMain('<div class="syn-page" data-syn-placeholder aria-busy="true">' + SP.syncHeader({ pro: isPro(), sentence: SM.NOT_CONNECTED_SENTENCE, connected: false })
        + '<div class="syn-held" inert aria-hidden="true">' + renderUnconfigured() + '</div></div>', token);
      return;
    }
    setMain('<div class="syn-page">' + SP.syncHeader({ pro: false, sentence: 'Reading the Backup status…', connected: false })
      + gatedLoader(loadGate, 'Loading Backup status…') + '</div>', token);
    return;
  }
  if (state.statusReadFailed && !(s && s.configured === true)) {
    // The status could not be read and there is no connected read to keep
    // on screen (audit M1): the failure, Try again — and no connect form.
    setMain('<div class="syn-page">' + SP.syncHeader({ pro: isPro(), sentence: SM.STATUS_UNREAD_SENTENCE, connected: false })
      + SP.alertsChild([statusReadFailedHtml()]) + '</div>', token);
    return;
  }
  if (!s || !s.configured) {
    // Not connected: today's connect card and decision cards, unchanged, in
    // both modes. A status read that FAILED is said in full above it (it
    // was not shown at all before phase 5).
    setMain('<div class="syn-page">' + SP.syncHeader({ pro: isPro(), sentence: SM.NOT_CONNECTED_SENTENCE, connected: false })
      + SP.alertsChild([state.statusError ? errorHtml(state.statusError, state.statusErrorDetail, state.statusErrorCode, 'sync-status-error') : ''])
      + renderUnconfigured() + '</div>', token);
    return;
  }
  setMain(renderConfigured(s), token);
}

/** An error in full, the support line naming only a catalogue code (v3.99.2). */
function errorHtml(message, detail, code, id) {
  return SP.errorNotice(message, detail, code && isCatalogueCode(code) ? code : '', id);
}

/** v4.17.0 (P2, A8): the connect form is on screen only when the person chose
 *  to connect here, or a connect is under way / answered here (a decision, an
 *  error, a set-aside outcome — each must stay visible). */
function connectFormOpen(f) {
  return !!(f && (f.manual || f.decision || f.error || f.asideOutcome || f.submitting || f.checking));
}

function renderUnconfigured() {
  const f = state.setupForm;
  if (!connectFormOpen(f)) return SP.notConnectedHtml();
  return (
    '<div class="sync-setup-card">' +
      '<div class="sync-setup-title">Connect a GitHub repository</div>' +
      '<p class="settings-hint-text">Paste an empty private repo and a GitHub token with Contents: Read and write access. ' +
      '“Send this computer’s folder” sends it up first; “Start from GitHub’s copy” starts from what’s already in the repo.</p>' +
      '<div class="sync-setup-field">' +
        '<span class="sync-setup-label">Repository URL</span>' +
        '<input type="text" class="mono sync-setup-input" id="setup-repo-url" placeholder="https://github.com/you/your-wiki" value="' + escapeHtml(f.repoUrl) + '">' +
      '</div>' +
      '<div class="sync-setup-field">' +
        '<span class="sync-setup-label">GitHub token</span>' +
        // L2 fix (re-audit finding): no `value="..."` attribute here — a
        // GitHub PAT serialized into markup is readable in DevTools'
        // Elements panel and in any copied outerHTML, which a live
        // type="password" field's actual VALUE is not normally exposed
        // through. wireListeners() sets `.value` as a DOM property right
        // after this markup is inserted, so the previously-typed token is
        // still restored across re-renders — it just never touches HTML.
        '<input type="password" class="mono sync-setup-input" id="setup-token" autocomplete="off" spellcheck="false" placeholder="ghp_… or a fine-grained token">' +
      '</div>' +
      '<div class="sync-setup-field">' +
        '<span class="sync-setup-label">Starting direction</span>' +
        '<div class="theme-segmented">' +
          '<button type="button" class="theme-seg-btn' + (f.mode === 'push' ? ' active' : '') + '" data-mode="push">Send this computer’s folder</button>' +
          // THE THIRD OPTION IS THE POINT OF THIS RELEASE. Before it there
          // were exactly two doors out of a first connect — send this folder
          // up, or check the repository out over this folder — and when the
          // first was refused (the repository already had commits) the second
          // was the only one left, and it destroyed four hours of work. Merge
          // is the door that was missing.
          '<button type="button" class="theme-seg-btn' + (f.mode === 'merge' ? ' active' : '') + '" data-mode="merge">Merge — keep both</button>' +
          '<button type="button" class="theme-seg-btn' + (f.mode === 'pull' ? ' active' : '') + '" data-mode="pull">Start from GitHub’s copy</button>' +
        '</div>' +
        '<p class="settings-hint-text sync-mode-hint">' + escapeHtml(MODE_HINTS[f.mode] || '') + '</p>' +
      '</div>' +
      (f.error ? syncErrorHtml(f.error, f.errorDetail, '', f.errorCode) : '') +
      // The set-aside outcome stays until this computer connects (asideKept),
      // above any decision card too: it holds the only record of how to undo.
      asideOutcomeHtml(f.asideOutcome) +
      renderSetupDecision(f) +
      (f.decision ? '' :
        SP.kitButton({ kind: 'primary', id: 'btn-sync-connect', disabled: !!(f.submitting || f.checking), label: f.checking ? 'Checking…' : f.submitting ? 'Connecting…' : 'Connect' })) +
    '</div>'
  );
}

// One sentence per mode, shown under the toggle. The destructive one says
// what it does in the plainest words available; "Pull an existing wiki" on
// its own reads like a download.
const MODE_HINTS = {
  push:  'Sends this computer\u2019s knowledge folder up as the first version. Nothing here is changed.',
  merge: 'Combines what is in this folder with what is in the repository. Nothing here is deleted, and files you deleted locally may come back.',
  pull:  'Replaces the contents of this folder with the repository\u2019s version. Local-only files are kept; files that exist in both are overwritten.',
};

/**
 * The decision panel — the connect flow's answer to "the guard fired and the
 * user still lost data".
 *
 * EVERY BRANCH OFFERS A NON-DESTRUCTIVE ROUTE, and the destructive one is
 * never the primary button, never preselected, and never rendered without a
 * COUNT and a sample of the actual paths beside it. That last part is the
 * difference between a warning and a fact: "this may overwrite files" is
 * something people click through; "this replaces these 4 files, here they
 * are" is not.
 */
function renderSetupDecision(f) {
  const d = f.decision;
  if (!d) return '';
  const busy = f.submitting;

  if (d.kind === 'adopt') {
    return (
      '<div class="sync-decision sync-decision-info">' +
        '<div class="sync-decision-title">This folder is already backed up</div>' +
        '<p class="sync-decision-body">Another copy of The Curator on this computer already backs up this knowledge folder ' +
        'to the same repository. This copy will use that same backup history instead of starting a second ' +
        'one \u2014 nothing in your folder is changed.</p>' +
        // Reached by "Use that repository instead": what was typed is said and
        // Cancel puts it back (never overwritten silently, audit 9).
        (d.typedRepoUrl
          ? '<p class="sync-decision-body" data-sync-typed>You typed <code>' + escapeHtml(d.typedRepoUrl) + '</code>. Connect uses <code>' +
            escapeHtml(d.repoUrl || state.setupForm.repoUrl || '') + '</code> instead; Cancel puts your address back.</p>'
          : '') +
        '<div class="sync-decision-actions">' +
          SP.kitButton({ kind: 'primary', id: 'btn-decide-go', disabled: !!busy, label: busy ? 'Connecting\u2026' : 'Connect' }) +
          SP.kitButton({ kind: 'quiet', id: 'btn-decide-cancel', label: 'Cancel' }) +
        '</div>' +
      '</div>'
    );
  }

  if (d.kind === 'foreign') return foreignDecisionHtml(d);

  if (d.kind === 'overwrite') {
    const n = d.count;
    return (
      '<div class="sync-decision sync-decision-danger">' +
        '<div class="sync-decision-title">Starting from GitHub’s copy would overwrite ' + n + ' file' + (n === 1 ? '' : 's') + '</div>' +
        '<p class="sync-decision-body">These files are in your knowledge folder with different content from the ' +
        'repository\u2019s version. Starting from GitHub’s copy replaces them, and the version currently on this computer is not ' +
        'recoverable afterwards.</p>' +
        (d.sample && d.sample.length
          ? '<ul class="sync-decision-files">' +
              d.sample.map((x) => '<li>' + escapeHtml(x) + '</li>').join('') +
              (n > d.sample.length ? '<li class="sync-decision-more">\u2026and ' + (n - d.sample.length) + ' more</li>' : '') +
            '</ul>'
          : '') +
        '<div class="sync-decision-actions">' +
          SP.kitButton({ kind: 'primary', id: 'btn-decide-merge', disabled: !!busy, label: busy && f.mode === 'merge' ? 'Merging\u2026' : 'Merge \u2014 keep both' }) +
          SP.kitButton({ kind: 'destructive', id: 'btn-decide-overwrite', disabled: !!busy, label: busy && f.mode === 'pull' ? 'Overwriting\u2026' : 'Overwrite my local files' }) +
          SP.kitButton({ kind: 'quiet', id: 'btn-decide-cancel', label: 'Cancel' }) +
        '</div>' +
      '</div>'
    );
  }

  if (d.kind === 'review') return connectReviewHtml(d.backup, { busy, leavingOut: !!f.leaveOut });

  // remote-empty / remote-not-empty and anything else setup() refuses with a
  // written sentence. Rendered as text plus a way back, never as a dead end.
  return (
    '<div class="sync-decision sync-decision-warn">' +
      '<div class="sync-decision-title">Cannot connect that way</div>' +
      '<p class="sync-decision-body">' + escapeHtml(d.message || '') + '</p>' +
      '<div class="sync-decision-actions">' +
        SP.kitButton({ kind: 'secondary', id: 'btn-decide-cancel', label: 'OK' }) +
      '</div>' +
    '</div>'
  );
}

/**
 * "Another install already syncs this folder" (Amendment 1): never a dead end.
 * It names the folder that holds the other connection and the repository it
 * points at, and offers the two ways out: USE that repository (the connect
 * joins its history; nothing in the folder changes), or SET that connection
 * ASIDE (a confirm, then the folder is renamed beside the knowledge folder —
 * never deleted — and the outcome says how to undo). Both modes: the
 * not-connected page reads no mode.
 */
function foreignDecisionHtml(d) {
  const folder = d.folder ? escapeHtml(d.folder) : 'a folder beside your knowledge folder';
  // The CLEAN address (no credential, not the masked https://***@… form), on
  // its own line so it never wraps mid-sentence (screen review 2, audit 11).
  const repoText = d.repoUrl || d.originUrl || '';
  const repo = repoText ? '<code class="sync-decision-repo">' + escapeHtml(repoText) + '</code>' : 'a repository The Curator could not read';
  const aside = d.aside || {};
  const busy = !!aside.busy;
  const err = aside.error ? syncErrorHtml(aside.error, aside.detail || '', '', aside.code || '') : '';
  if (aside.confirm) {
    const toName = escapeHtml(d.asideName || '.knowledge-git-set-aside-‹date›');
    return (
      '<div class="sync-decision sync-decision-warn" data-sync-decision="foreign-aside">' +
        '<div class="sync-decision-title" id="sync-aside-title" tabindex="-1">Set that connection aside?</div>' +
        '<p class="sync-decision-body">The Curator will rename the folder ' + folder + ' to ' + toName + ', in the same place. Nothing is deleted, and your knowledge folder is not touched. ' +
        'The other copy of The Curator stops backing up this folder until that folder is renamed back. ' +
        'Then this computer can connect to the repository you typed.</p>' +
        err +
        '<div class="sync-decision-actions">' +
          SP.kitButton({ kind: 'primary', id: 'btn-aside-go', disabled: !!busy, label: busy ? 'Setting it aside…' : 'Set it aside' }) +
          SP.kitButton({ kind: 'quiet', id: 'btn-aside-keep', disabled: !!busy, label: 'Keep it' }) +
        '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="sync-decision sync-decision-warn" data-sync-decision="foreign">' +
      '<div class="sync-decision-title" id="sync-foreign-title" tabindex="-1">Another copy of The Curator already backs up this folder</div>' +
      '<p class="sync-decision-body">Another copy of The Curator (often an older one, run from the folder above your knowledge folder) ' +
      'keeps its Backup connection in ' + folder + '. It backs this knowledge folder up to a different repository from the one you typed:</p>' +
      '<p class="sync-decision-body sync-decision-repo-line">' + repo + '</p>' +
      '<p class="sync-decision-body">Connecting this one too would put two ' +
      'independent backup histories over the same files, which is how pages get silently replaced.</p>' +
      '<p class="sync-decision-body">Use that repository instead: this computer joins its history, and your files stay as they are. ' +
      'Or set that connection aside: its folder is renamed, never deleted, and you can rename it back.</p>' +
      err +
      '<div class="sync-decision-actions">' +
        (d.repoUrl ? SP.kitButton({ kind: 'primary', id: 'btn-foreign-use', label: 'Use that repository instead' }) : '') +
        SP.kitButton({ kind: 'secondary', id: 'btn-foreign-aside', label: 'Set that connection aside…' }) +
        SP.kitButton({ kind: 'quiet', id: 'btn-decide-cancel', label: 'Cancel' }) +
      '</div>' +
    '</div>'
  );
}

/** The set-aside outcome, under the connect form until the next connect press. */
function asideOutcomeHtml(o) {
  if (!o) return '';
  const body = o.already
    ? 'The other connection was already set aside' + (o.to ? ': it is ' + o.to + '.' : '.')
    : o.from + ' is now ' + o.to + '.';
  return '<div class="sync-decision sync-decision-info" data-sync-aside-outcome role="status">' +
    '<div class="sync-decision-title">That connection is set aside</div>' +
    '<p class="sync-decision-body">' + escapeHtml(body) + ' Nothing was deleted. ' + (o.undo ? escapeHtml(o.undo) + ' ' : '') +
    'Press Connect to go on.</p>' +
  '</div>';
}

// The words of the split install (v3.32.0), kept: Disconnect is in Connection (the drawer; Pro's tab).
const SPLIT_TITLE = 'Two backup histories over one folder';
function splitDetail() {
  return 'Another copy of The Curator on this computer also backs up this knowledge folder, through its own ' +
    'separate backup history. Both send to the same repository, so each one’s changes ' +
    'arrive at the other as a merge — which can silently replace edited pages. ' +
    'To fix it: open Connection and choose Disconnect, then Connect again with the same repository. The ' +
    'reconnect will join the existing history instead of starting a second one, and ' +
    'nothing in your folder is changed.';
}

/** Back up now: the header's one primary action, its icon spinning while a sync runs. */
function syncNowButtonHtml(acting, disabled) {
  // The icon SPINS only while `acting === 'sync'` (this button's own run —
  // never `push`/`pull`, which are their own buttons with their own labels).
  // Wrapped in its own span rather than animating the <svg> selected off the
  // button, at curator-spin's ONE 1.15s cadence (views/sync.css).
  return '<button type="button" class="btn btn-primary" id="btn-sync-now"' + (disabled ? ' disabled' : '') + '>' +
    '<span class="sync-now-icon' + (acting === 'sync' ? ' is-spinning' : '') + '">' + icon('refresh', 14) + '</span>' +
    ' ' + (acting === 'sync' ? 'Backing up…' : SM_BACK_UP_NOW) +
  '</button>';
}
const SM_BACK_UP_NOW = 'Back up now';

/** Send only / Get only — Pro's (Changes; proposal (c)1: Back up now does both, and the deletion guard still asks). */
function runButtonsHtml(acting, disabled) {
  return SP.kitButton({ kind: 'secondary', id: 'btn-sync-push', disabled: !!disabled, label: acting === 'push' ? 'Sending…' : 'Send only' }) +
    SP.kitButton({ kind: 'secondary', id: 'btn-sync-pull', disabled: !!disabled, label: acting === 'pull' ? 'Getting…' : 'Get only' });
}

/** The "···" menu's config (shared/listbox.js). */

/**
 * The connected page (v4.12.0, the Backup page): the header, the alerts
 * (every never-hide item, in both modes), and Simple's glance → needs → rows,
 * or Pro's tabs Now · Changes · Connection. Returns the whole column.
 */
function renderConfigured(s) {
  const acting = state.acting;
  const pro = isPro();
  const now = Date.now();
  // Cross-view write gate (see this file's header comment). `acting` is
  // THIS view's own in-flight action — that already disables the buttons and
  // labels them, and is NOT a conflict with itself, so the cross-write notice
  // applies only when something ELSE is busy and this view is idle.
  const crossBusy = !acting && crossWriteBusy();
  const disabled = !!(acting || crossBusy);

  // v4.12.0 — THE BACKUP PAGE (C-9 · C-10 · C-11; pictures b1 b2 b3 p3). One
  // facts object from every reading that has landed (views/sync/model.js).
  const f = SM.backupFacts({ status: s, remote: state.remote, overview: state.overview, originals: state.originals, computers: state.computers });
  const needs = SM.needItems(f);
  const place = SM.backUpNowPlace(f, needs);
  const items = SM.backupTabItems(f);
  const tab = activeTab(items, state.tab, pro);

  // ── THE ALERTS: never Pro-only, never behind a tab ───────────────────────
  // NOT a `title=` on a disabled button (the v3.18.0 class): a refusal reason
  // explaining why every primary action is dead has to be VISIBLE.
  const alerts = [];
  // A failed re-read over a kept connected read: said first, with Try again.
  if (state.statusReadFailed) alerts.push(statusReadFailedHtml());
  if (state.statusError) alerts.push(errorHtml(state.statusError, state.statusErrorDetail, state.statusErrorCode, 'sync-status-error'));
  // THE ALREADY-SPLIT INSTALL (v3.32.0): said, never self-healed; an adopted
  // install shares the other install's repo by design and is not split.
  if (s.splitSyncRepo && !s.adoptedSyncRepo) alerts.push(SP.attentionNotice(SPLIT_TITLE, splitDetail(), 'sync-split'));
  if (crossBusy) alerts.push(SP.attentionNotice('Waiting on another write', crossWriteTitle(), 'sync-busy'));
  // THE DELETION GUARD'S QUESTION (v4.2.1) replaces the error line: the
  // count and domains on the card, the list in the reader, never folded.
  if (state.deletionAsk) {
    alerts.push('<div class="syn-alert">' + deletionCardHtml(state.deletionAsk.details, { disabled: crossBusy }) + '</div>');
  } else if (state.actionError) {
    alerts.push(errorHtml(state.actionError, state.actionErrorDetail, state.actionErrorCode, 'sync-action-error'));
  }
  // Replace token: OPEN right under the error when GitHub refused the token
  // (never behind a chevron, v3.16.1), or when "Replace token…" was chosen.
  alerts.push(renderTokenPanel(s, disabled));
  alerts.push(renderDisconnect());
  // AN OUTCOME STAYS ON THE PAGE (v3.71.1).
  if (state.actionMessage) alerts.push(SP.outcomeNotice(state.actionMessage));
  // Before the server says `needs` (GET /api/sync/overview absent), the
  // report's WARNINGS (a secret in the repository, a folder with its own
  // history) stay on the page as they were — never-hide; with the overview
  // they are needs, and the report is behind their fix.
  if (!state.overview && state.backup) {
    const w = backupWarningsHtml(state.backup);
    if (w) alerts.push('<div class="syn-alert" data-never-pro>' + w + '</div>');
  }

  // A question or a form in the alerts (the deletion card, Replace token, Try
  // again) carries its own primary: Back up now and the needs' fixes step
  // down to secondary, so the view still has ONE primary (P7-10).
  const alertsHtml = SP.alertsChild(alerts);
  const asks = SP.primaryCount(alertsHtml) > 0;
  const glance = SP.glanceHtml(SM.glanceModel(f, now, { pro: isPro() }), checkingFigureHtml(state));
  const needsHtml = SP.backupNeedsHtml(needs, disabled, asks);
  const rowsHtml = SP.backupRowsHtml(SM.backupRows(f, now, { pro: isPro(), auto: SM.autoBackupModel(state.auto || (state.status && state.status.auto)) }));

  let panels = '';
  if (pro) {
    panels = SP.backupNowPanel({ active: tab === 'now', glanceHtml: glance, needsHtml, rowsHtml });
    if (items.some((it) => it.id === 'changes')) {
      const fr = SM.fileRows({ pending: state.pending, dir: state.filesDir, filter: state.filesFilter, all: state.filesAll });
      panels += SP.changesPanel({
        active: tab === 'changes',
        runButtonsHtml: runButtonsHtml(acting, disabled),
        domainRows: SM.byDomainRows({ domains: state.domains, pending: state.pending, remote: state.remote }),
        dotOf: (d) => domainIdentityClass(state.identity, d),
        domainsSort: state.domainsSort,
        filesState: state.pendingState,
        filesError: state.pendingError,
        filter: state.filesFilter,
        dir: state.filesDir,
        upTotal: state.pending && state.pending.up ? state.pending.up.total : null,
        downTotal: state.pending && state.pending.down ? state.pending.down.total : null,
        filesHtml: filesRegionHtml(fr),
      });
    }
    panels += SP.connectionPanel({
      active: tab === 'connection',
      repo: SM.repoShown(s.repoUrl),
      folder: s.workTreeShown || s.workTree || null,
      busy: disabled,
    });
  }

  return '<div class="syn-page syn-v412" data-syn-mode="' + (pro ? 'pro' : 'simple') + '">' + SP.backupPage({
    pro,
    headline: SM.backupHeadline(f),
    // A page painted from a kept read says it is checking (see `lastRead`),
    // right after the sentence it qualifies.
    statusMark: checkingNoteHtml(state),
    thisLineHtml: thisComputerLine({ computers: state.computers, idPrefix: 'syn', showCount: 'back up to ' + f.repo }),
    backUpHtml: SP.backUpNowButton(asks && place === 'primary' ? 'secondary' : place, acting, disabled),
    alertsHtml,
    glanceHtml: glance,
    needsHtml,
    rowsHtml,
    tabsHtml: pro ? tabs({ id: SM.SYNC_TABS_ID, label: 'Backup', items, active: tab, pro: true }) : '',
    panelsHtml: panels,
  }) + '</div>';
}

// ── v4.12.0: the Backup page's drawers (b4 originals, b5 connection, the
// changes and the report). One right-side drawer at a time (app.js
// openReader); Esc and Close hand the focus back to the row that opened it.
// ── v4.13.0 (N-5, CONTRACT §1.7, §6-4): THE AUTOMATIC-BACKUP SWITCH ─────
// One place — the Connection drawer, both modes. GET /api/sync/auto when the
// drawer opens (the status reading's `auto` draws it at once), PUT on a press.
let pendingDrawer = null;
/** Home's "automatic backup …" words open Backup with this drawer up. */
// It waits (≤ 5 s) for THIS view's mount and its status reading, then opens
// the drawer once — onEnter and loadAll are untouched.
export function requestBackupDrawer(kind) {
  pendingDrawer = kind === 'connection' || kind === 'auto' ? kind : null;
  if (pendingDrawer) setTimeout(() => openPendingDrawer(0), 50);
}
function openPendingDrawer(tries) {
  if (!pendingDrawer) return;
  const ready = state && myMountToken && isCurrentMount(myMountToken) && !state.loading && state.status;
  if (!ready) { if (tries < 100) setTimeout(() => openPendingDrawer(tries + 1), 50); else pendingDrawer = null; return; }
  const kind = pendingDrawer;
  pendingDrawer = null;
  if (state.status.configured === true) {
    if (kind === 'auto') openAutoSwitch(myMountToken);
    else openBackupDrawer(kind, myMountToken, 'syn-open-' + kind);
  }
}
/** The connection drawer, with focus on its automatic-backup switch (gate 3). */
function openAutoSwitch(token) {
  openBackupDrawer('connection', token, 'syn-open-auto');
  setTimeout(() => { const sw = document.getElementById('syn-auto-switch'); if (sw) { try { sw.focus({ preventScroll: false }); } catch { sw.focus(); } } }, 120);
}
async function readAuto(token) {
  try {
    const r = await fetch('/api/sync/auto');
    const d = r.ok ? await r.json() : null;
    if (d && d.ok === true && typeof d.enabled === 'boolean') state.auto = d;
  } catch { /* the status reading's `auto` stays */ }
  if (isCurrentMount(token) && state.drawer === 'connection') openBackupDrawer('connection', token, 'syn-open-connection', false, true);
}
async function toggleAutoBackup(token, btn) {
  if (!btn || btn.getAttribute('aria-disabled') === 'true') return;
  const want = btn.getAttribute('aria-checked') !== 'true';
  let d = null;
  let ok = false;
  try {
    const r = await fetch('/api/sync/auto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: want }) });
    try { d = await r.json(); } catch { d = null; }
    ok = r.ok && d && d.ok === true && typeof d.enabled === 'boolean';
  } catch { ok = false; }
  if (ok) state.auto = d;
  else showToast({ key: 'syn-auto', tone: 'attention', title: 'Automatic backup was not changed', lines: [(d && d.error) || 'Nothing was changed.'] });
  if (!isCurrentMount(token)) return;
  if (state.drawer === 'connection') openBackupDrawer('connection', token, 'syn-open-connection', false, true);
  const sw = document.getElementById('syn-auto-switch');
  if (sw) sw.focus();
  // The rail, Home's chip and this page read the ONE status store.
  readSyncStatus({ origin: 'sync-auto' }).catch(() => {});
}

function openBackupDrawer(kind, token, returnFocusTo, keepFlow, noAutoRead) {
  const s = state.status;
  if (!s || s.configured !== true) return;
  state.drawer = kind;
  if (kind === 'connection' && !noAutoRead) readAuto(token);
  const f = SM.backupFacts({ status: s, remote: state.remote, overview: state.overview, originals: state.originals, computers: state.computers });
  const back = returnFocusTo || ('syn-open-' + kind);
  let content = null;
  if (kind === 'originals') {
    const d = SM.originalsDrawerModel(state.originals, { thisName: f.thisName });
    // A fresh open after a finished fix starts a new flow; the flow's OWN
    // repaint (keepFlow) keeps it, or its outcome would be lost the moment it
    // lands (integration, e2e-backup: "Fixed 1 file name." never drawn).
    if (!state.garbled || (!keepFlow && state.garbled.state.phase === 'done')) {
      state.garbled = createGarbledFlow({ domain: null, count: d ? d.garbled : 0, onChange: () => {
        if (!isCurrentMount(token) || state.drawer !== 'originals') return;
        openBackupDrawer('originals', token, back, true);
        focusGarbled(state.garbled.state);
        if (state.garbled.state.phase === 'done') loadBackup(token).then(() => { if (isCurrentMount(token)) paintIdle(token); });
      } });
    }
    content = drawerContent({
      kicker: 'Backup · not in the backup',
      title: 'Original files on this computer only',
      infoHtml: infoTip({ id: 'syn-dr-originals-info', key: 'backup.originals' }),
      line: d ? d.verdict : 'The original files could not be counted.',
      // H9 (fix round 2): "Fix garbled names" is Health's only (the domain's
      // quiet row, OQ-5) — never in the backup drawer.
      body: d ? SP.originalsDrawerBody(d, '')
        : '<p class="kit-drawer-lede">The Curator could not read the folder of original files. Nothing was changed.</p>',
      footer: d && d.list ? { end: [{ kind: 'secondary', label: SM.BACKUP_VERBS.COPY_THE_LIST, id: 'syn-copy-list', attrs: { 'data-syn-dr': 'copy-list' } }] } : undefined,
      returnFocusTo: back,
    });
  } else if (kind === 'connection') {
    const t = SM.tokenMark(f, Date.now());
    content = drawerContent({
      kicker: 'Backup · connection',
      title: 'Connected to ' + f.repo,
      marker: { kind: t.kind === 'unknown' ? 'unknown' : t.kind, word: t.kind === 'ready' ? 'Works' : t.kind === 'error' ? 'Refused' : 'Unknown' },
      line: t.word + (t.when ? ' · ' + t.when : ''),
      body: SP.connectionDrawerBody(SM.connectionFacts(f, { pro: isPro() }), !!(state.acting || crossWriteBusy()), revealFolderWord(), SM.autoBackupModel(state.auto || s.auto)),
      footer: { start: [{ kind: 'destructive', label: 'Disconnect', asks: true, id: 'syn-dr-disconnect', attrs: { 'data-syn-dr': 'disconnect' } }] },
      returnFocusTo: back,
    });
  } else if (kind === 'changes') {
    content = drawerContent({
      kicker: 'Backup · changes',
      title: f.pending === 1 ? '1 change here' : (f.pending || 0) + ' changes here',
      line: 'Back up now sends them to GitHub and brings in what waits there.',
      body: SP.changesDrawerBody(f),
      returnFocusTo: back,
    });
  } else if (kind === 'report') {
    content = drawerContent({
      kicker: 'Backup · not backed up',
      title: 'What is not backed up',
      body: backupReportHtml(state.backup) || '<p class="kit-drawer-lede">Nothing to report.</p>',
      returnFocusTo: back,
    });
  }
  if (!content) return;
  const epoch = openReader(content, token);
  if (epoch === -1) return;
  wireBackupDrawer(kind, token, back);
}

function wireBackupDrawer(kind, token, back) {
  const root = document.getElementById('reader-root');
  if (!root) return;
  if (kind === 'originals' && state.garbled) wireGarbled(root, state.garbled);
  root.querySelectorAll('[data-syn-act="reveal"]').forEach((b) => b.addEventListener('click', () => revealDomain(b.getAttribute('data-domain'), b)));
  root.querySelectorAll('[data-syn-act="reveal-folder"]').forEach((b) => b.addEventListener('click', () => revealFolder(b)));
  root.querySelectorAll('[data-syn-dr="copy-list"]').forEach((b) => b.addEventListener('click', () => copyOriginalsList()));
  root.querySelectorAll('[data-syn-act="token-open"]').forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    state.drawer = null; closeReader(); openTokenPanel(token);
  }));
  root.querySelectorAll('[data-syn-act="auto-toggle"]').forEach((b) => b.addEventListener('click', () => toggleAutoBackup(token, b)));
  root.querySelectorAll('[data-syn-dr="disconnect"]').forEach((b) => b.addEventListener('click', () => {
    state.drawer = null; closeReader(); openDisconnect(token);
  }));
  void back;
}

/** H4: "Show in Finder" (macOS) / "Show in Explorer" (Windows); '' elsewhere. */
function revealFolderWord() {
  const p = typeof navigator !== 'undefined' ? String(navigator.platform || navigator.userAgent || '') : '';
  if (/Mac/i.test(p)) return SM.BACKUP_VERBS.SHOW_IN_FINDER;
  if (/Win/i.test(p)) return SM.BACKUP_VERBS.SHOW_IN_EXPLORER;
  return '';
}

/** H4: opens the knowledge folder (POST /api/sync/folder/reveal — no path in the body). */
async function revealFolder(btn) {
  let data = null;
  let ok = false;
  try {
    const res = await fetch('/api/sync/folder/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    try { data = await res.json(); } catch { data = null; }
    ok = res.ok && data && data.ok === true;
  } catch { ok = false; }
  if (!ok) showToast({ key: 'syn-reveal', tone: 'attention', title: 'The folder could not be opened', lines: [(data && data.error) || 'Nothing was changed.'] });
  if (btn && typeof btn.focus === 'function') btn.focus();
}

async function revealDomain(domain, btn) {
  if (!domain) return;
  let data = null;
  let ok = false;
  try {
    const res = await fetch('/api/sync/originals/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain }) });
    try { data = await res.json(); } catch { data = null; }
    ok = res.ok && data && data.ok === true;
  } catch { ok = false; }
  if (!ok) {
    showToast({ key: 'syn-reveal', tone: 'attention', title: 'The folder could not be opened', lines: [(data && data.error) || 'Nothing was changed.'] });
  }
  if (btn && typeof btn.focus === 'function') btn.focus();
}

async function copyOriginalsList() {
  const d = SM.originalsDrawerModel(state.originals);
  const text = d ? d.list : '';
  try {
    await navigator.clipboard.writeText(text);
    showToast({ key: 'syn-copy', tone: 'success', title: 'The list is copied', lines: [d && d.listTruncated ? 'The first 2,000 files; the rest are in the domains’ folders.' : 'Every original file, one per line.'] });
  } catch {
    showToast({ key: 'syn-copy', tone: 'attention', title: 'Could not copy', lines: ['Show in Finder opens each domain’s folder instead.'] });
  }
}

/** The Files region's markup for the current state. */
function filesRegionHtml(fr) {
  const st = state.pendingState === 'loading' && !state.pending ? 'loading' : state.pendingState === 'error' && !state.pending ? 'error' : 'ready';
  return SP.filesRegion(fr, st === 'ready' ? SM.filesShownLine(fr, state.filesFilter) : '', state.filesSort, st);
}

// The error sentence, and under it the technical detail for support: visible,
// smaller, muted, selectable (the error contract). Both escaped; the detail is
// in a <code> so it reads as quoted text, not as the app's own words.
// v3.99.2: the catalogue code goes on the same line, as net.js's support line
// writes it ("<detail> (code: sync-offline)", or "code: sync-offline" alone),
// so support can look the code up. A code outside the catalogue is not shown.
function syncErrorHtml(message, detail, style, code) {
  const c = code && isCatalogueCode(code) ? code : '';
  const body = detail
    ? '<code>' + escapeHtml(detail) + '</code>' + (c ? ' (code: ' + escapeHtml(c) + ')' : '')
    : (c ? 'code: ' + escapeHtml(c) : '');
  return '<div class="settings-inline-error"' + (style ? ' style="' + style + '"' : '') + '>' + escapeHtml(message) + '</div>' +
    (body ? '<div class="sync-error-detail">Technical detail (for support): ' + body + '</div>' : '');
}

// The codes that mean "GitHub refused the token Sync has": the panel opens.
function tokenErrorCodes() {
  return ['sync-token-rejected', 'sync-token-no-access'];
}

export function tokenPanelOpen(st) {
  const f = st.tokenForm || {};
  if (f.open) return true;
  return !f.dismissed && !!st.actionError && tokenErrorCodes().indexOf(st.actionErrorCode) !== -1;
}

// Replace token (2026-11-19), built from the connect form's own parts: the
// decision panel, the setup field, label and input, and the app's buttons.
// The input carries NO value attribute (the L2 rule on the connect form): what
// was typed is restored as a DOM property in wireListeners and cleared on submit.
function renderTokenPanel(s, disabled) {
  const f = state.tokenForm;
  // Closed: nothing here. "Replace token…" is in "···" (both modes) and on
  // Pro's Connection tab (phase 5; it was a quiet button under the actions).
  if (!tokenPanelOpen(state)) return '';
  const busy = f.submitting || state.acting === 'token';
  return (
    '<div class="sync-decision sync-decision-info syn-alert" id="sync-token-panel" data-never-pro>' +
      '<div class="sync-decision-title">Replace the GitHub token</div>' +
      '<p class="sync-decision-body">Paste a new GitHub token for ' + escapeHtml(s.repoUrl || 'this repository') +
      ' with Contents: Read and write. The Curator checks it with GitHub first and changes nothing unless ' +
      'GitHub accepts it. Your backup history stays as it is.</p>' +
      '<div class="sync-setup-field">' +
        '<label class="sync-setup-label" for="sync-token-input">New GitHub token</label>' +
        '<input type="password" class="sync-setup-input" id="sync-token-input" autocomplete="off" spellcheck="false" placeholder="ghp_… or a fine-grained token"' + (busy ? ' disabled' : '') + '>' +
      '</div>' +
      (f.error ? syncErrorHtml(f.error, f.detail, '', f.code) : '') +
      '<div class="sync-decision-actions">' +
        SP.kitButton({ kind: 'primary', id: 'btn-token-save', disabled: !!(busy || disabled), label: busy ? 'Checking with GitHub…' : 'Check and save' }) +
        SP.kitButton({ kind: 'quiet', id: 'btn-token-cancel', disabled: !!busy, label: 'Cancel' }) +
      '</div>' +
    '</div>'
  );
}

// One line per Shared Brain connection (v3.72.1, F11). The time is the last
// push that actually SENT a contribution (`last_contribution_at`, F9) — a
// push that found nothing to send advances `last_push_at` (the scan
// watermark) and is not a contribution. A connection that predates the
// field and has only the watermark says so rather than borrowing it.
export function sharedBrainRowLines(sb, nowMs) {
  if (!sb) return ['Checking Shared Brain…'];
  if (sb.connections === null) return ['Shared Brain list could not be read'];
  const list = Array.isArray(sb.connections) ? sb.connections : [];
  if (!list.length) return ['Not connected to any Shared Brain'];
  return list.map((c) => {
    const name = (c && c.label) || 'Shared Brain';
    let when;
    if (c && c.last_contribution_at) when = 'sent ' + formatSyncTime(c.last_contribution_at, nowMs);
    else if (c && c.last_push_at) when = 'last send ran ' + formatSyncTime(c.last_push_at, nowMs) + ', nothing recorded as sent';
    else when = 'nothing sent yet';
    return name + ' · ' + when;
  });
}

// renderSharedBrainRow() is gone (phase 5): the Shared Brain row is a kit row
// on the Now panel (views/sync/model.js sharedBrainRow), its lines from
// sharedBrainRowLines() above, its Open action `data-syn-act="open-shared"`.

function renderDisconnect() {
  // Same cross-write gate as the three main action buttons above — the
  // backend's guardConcurrent('disconnect sync') 409s this exact request
  // while any write is in flight (see this file's header comment), so
  // there is no case where enabling this and letting it fail is better
  // than explaining upfront.
  const acting = state.acting;
  const crossBusy = !acting && crossWriteBusy();
  const disabled = acting || crossBusy;
  // No second copy of the cross-write note: renderDisconnect() is rendered
  // from inside renderConfigured()'s own return, so the one visible status box
  // above is already on screen explaining why this button is disabled too.

  if (state.disconnectConfirmOpen) {
    return (
      '<div class="sync-disconnect-confirm syn-alert" id="sync-disconnect-confirm" data-never-pro>' +
        '<span>Disconnect this repository? Your local wiki files stay exactly as they are — only the Backup ' +
        'connection is removed. You can reconnect any time.</span>' +
        '<div class="sync-disconnect-actions">' +
          // SIMPLIFY #24: the confirm's answer is the kit's solid destructive face.
          SP.kitButton({ kind: 'destructive', size: 'sm', solid: true, inConfirm: true, id: 'btn-disconnect-confirm', disabled: !!disabled, label: acting === 'disconnect' ? 'Disconnecting…' : 'Disconnect' }) +
          // Cancel never hits the network — always enabled, even mid cross-write, so there is always a way out of the confirm panel.
          SP.kitButton({ kind: 'quiet', size: 'sm', id: 'btn-disconnect-cancel', label: 'Cancel' }) +
        '</div>' +
      '</div>'
    );
  }
  // Closed: nothing here. "Disconnect…" is in "···" (both modes) and on Pro's
  // Connection tab (phase 5).
  return '';
}

// ── Formatting ────────────────────────────────────────────────────────────

// Absolute, so it cannot go stale on a page left open. v3.72.1 (F14): the
// year is shown whenever it is not this year — "Sep 3 09:10" for a sync more
// than a year old read as this September.
export function formatSyncTime(iso, nowMs) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date(typeof nowMs === 'number' ? nowMs : Date.now());
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return 'today ' + time;
  const opts = d.getFullYear() === now.getFullYear()
    ? { month: 'short', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  return d.toLocaleDateString(undefined, opts) + ' ' + time;
}

// pendingNoteText() is gone (phase 5): the local count is the Up row and the
// status sentence (views/sync/model.js upRow, statusSentence), which keep its
// two rules — the committed-but-not-pushed part is named, and a count that
// could not be taken is said, never drawn as 0 (scripts/test-sync-page.js §1-§2).

// ── Listeners ─────────────────────────────────────────────────────────────
// Entered synchronously by real click/input events — reading myMountToken
// fresh inside each handler body is safe (see the file-header comment).

function wireListeners() {
  if (!state.status || !state.status.configured) {
    // The page's own delegated presses (Try again after a failed read).
    wirePage(myMountToken);
    // M7 fix: renderUnconfigured() sets each input's `value` attribute from
    // state.setupForm.{repoUrl,token} — but nothing ever wrote the user's
    // keystrokes BACK into that state, so any re-render (the mode toggle
    // below, or a failed-connect error render in onConnect's catch) wiped
    // both fields, since it rebuilt them from the still-empty defaults.
    // Reproduced: type a repo URL + token, click "Pull only" — both fields
    // came back blank. Keeping state.setupForm live-synced here means every
    // future render (including the error-path one) reflects what's
    // actually been typed.
    const repoInput = document.getElementById('setup-repo-url');
    if (repoInput) repoInput.addEventListener('input', (e) => { state.setupForm.repoUrl = e.target.value; });
    const tokenInput = document.getElementById('setup-token');
    if (tokenInput) {
      // L2 fix: restore a previously-typed token as a live DOM property
      // (never an HTML attribute — see renderUnconfigured's comment) now
      // that the markup no longer carries `value="..."`.
      tokenInput.value = state.setupForm.token || '';
      tokenInput.addEventListener('input', (e) => { state.setupForm.token = e.target.value; });
    }

    document.querySelectorAll('.sync-setup-field .theme-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.setupForm.mode = btn.dataset.mode; render(myMountToken); });
    });
    const connectBtn = document.getElementById('btn-sync-connect');
    if (connectBtn) connectBtn.addEventListener('click', () => onConnect(myMountToken));

    // Decision-panel buttons. `confirmOverwrite` is passed as a literal
    // `true` from exactly ONE of them and nowhere else in this file — the
    // one the user reaches only after seeing the count and the file list.
    const dMerge = document.getElementById('btn-decide-merge');
    if (dMerge) dMerge.addEventListener('click', () => runSetup('merge', false, myMountToken));
    const dOver = document.getElementById('btn-decide-overwrite');
    if (dOver) dOver.addEventListener('click', () => runSetup('pull', true, myMountToken));
    const dGo = document.getElementById('btn-decide-go');
    if (dGo) dGo.addEventListener('click', () => { state.setupForm.leaveOut = null; runSetup(state.setupForm.mode, false, myMountToken); });
    const dLeave = document.getElementById('btn-decide-leave-out');
    if (dLeave) dLeave.addEventListener('click', () => {
      state.setupForm.leaveOut = reviewFolders(state.setupForm.decision.backup);
      runSetup(state.setupForm.mode, false, myMountToken);
    });
    const fUse = document.getElementById('btn-foreign-use');
    if (fUse) fUse.addEventListener('click', () => onForeignUse(myMountToken));
    const fAside = document.getElementById('btn-foreign-aside');
    if (fAside) fAside.addEventListener('click', () => onForeignAsideAsk(myMountToken, true));
    const aKeep = document.getElementById('btn-aside-keep');
    if (aKeep) aKeep.addEventListener('click', () => onForeignAsideAsk(myMountToken, false));
    const aGo = document.getElementById('btn-aside-go');
    if (aGo) aGo.addEventListener('click', () => onForeignAsideGo(myMountToken));
    const dCancel = document.getElementById('btn-decide-cancel');
    if (dCancel) dCancel.addEventListener('click', () => {
      // "Use that repository instead" replaced the typed address: Cancel puts it back.
      if (state.setupForm.typedRepoUrl) {
        state.setupForm.repoUrl = state.setupForm.typedRepoUrl;
        state.setupForm.typedRepoUrl = null;
      }
      state.setupForm.decision = null;
      state.setupForm.error = null;
      state.setupForm.errorDetail = null;
      state.setupForm.errorCode = null;
      render(myMountToken);
      focusFirst(['btn-sync-connect', 'setup-repo-url']);
    });
    return;
  }

  const nowBtn = document.getElementById('btn-sync-now');
  if (nowBtn) nowBtn.addEventListener('click', () => onAction('sync', myMountToken));
  const pushBtn = document.getElementById('btn-sync-push');
  if (pushBtn) pushBtn.addEventListener('click', () => onAction('push', myMountToken));
  const pullBtn = document.getElementById('btn-sync-pull');
  if (pullBtn) pullBtn.addEventListener('click', () => onAction('pull', myMountToken));
  wirePage(myMountToken);
  const discCancel = document.getElementById('btn-disconnect-cancel');
  if (discCancel) discCancel.addEventListener('click', () => {
    state.disconnectConfirmOpen = false;
    render(myMountToken);
    focusFirst(['sync-more', 'btn-sync-now']);
  });
  const discConfirm = document.getElementById('btn-disconnect-confirm');
  if (discConfirm) discConfirm.addEventListener('click', () => onDisconnect(myMountToken));

  // The deletion guard's card (v4.2.1).
  const delCancel = document.getElementById('btn-deletions-cancel');
  if (delCancel) delCancel.addEventListener('click', () => {
    const ask = state.deletionAsk;
    if (!ask) return;
    dismissDeletionQuestion(ask.outcome);
    state.deletionAsk = null;
    state.actionError = null;
    state.actionErrorCode = null;
    // An incoming question cancelled: this computer still has the pages
    // GitHub no longer does, and every later sync asks again (audit m2). Say
    // the way that puts them back (measured: Disconnect, then Merge).
    state.actionMessage = 'Cancelled. Nothing was changed: no file was deleted here or on GitHub.' +
      (ask.details && ask.details.direction === 'in'
        ? ' To put these pages back on GitHub, open Connection and choose Disconnect, then connect to the same repository again and choose Merge \u2014 keep both, then press Back up now.'
        : '');
    render(myMountToken);
    const now = document.getElementById('btn-sync-now');
    if (now && typeof now.focus === 'function') { try { now.focus(); } catch { /* not focusable */ } }
  });
  const delShow = document.getElementById('btn-deletions-show');
  if (delShow) delShow.addEventListener('click', () => {
    const ask = state.deletionAsk;
    if (!ask) return;
    openReader({
      slug: 'sync/deletions',
      title: ask.details.direction === 'in' ? 'What this backup would delete on this computer' : 'What this backup would delete from GitHub',
      bodyHtml: deletionListHtml(ask.details),
      hideBacklinks: true,
      returnFocusTo: 'btn-deletions-show',
    }, myMountToken);
  });
  const delConfirm = document.getElementById('btn-deletions-confirm');
  if (delConfirm) delConfirm.addEventListener('click', () => {
    const ask = state.deletionAsk;
    if (!ask || currentSyncRun()) return;
    const tokens = ask.confirmed.concat([ask.details.confirmToken]);
    state.deletionAsk = null;
    state.focusAfterConfirm = ask.kind === 'push' ? 'btn-sync-push' : ask.kind === 'pull' ? 'btn-sync-pull' : 'btn-sync-now';
    onAction(ask.kind, myMountToken, { confirmDeletions: tokens });
  });
  // When a question appears (a new one: each token once), the focus goes to
  // its heading, so a keyboard user starts at the card, not at the top of the
  // page (audit m4). A repaint of the same question leaves the focus alone.
  const delTitle = document.getElementById('sync-deletion-title');
  if (delTitle && state.deletionAsk && state.deletionFocusedToken !== state.deletionAsk.details.confirmToken) {
    state.deletionFocusedToken = state.deletionAsk.details.confirmToken;
    try { delTitle.focus(); } catch { /* not focusable right now */ }
  }

  const tokInput = document.getElementById('sync-token-input');
  if (tokInput) {
    tokInput.value = state.tokenForm.token || '';
    tokInput.addEventListener('input', (e) => { state.tokenForm.token = e.target.value; });
    tokInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); onReplaceToken(myMountToken); } });
    if (state.tokenForm.focusPending) {
      state.tokenForm.focusPending = false;
      try { tokInput.focus(); } catch { /* not focusable right now */ }
    }
  }
  const tokCancel = document.getElementById('btn-token-cancel');
  if (tokCancel) tokCancel.addEventListener('click', () => {
    state.tokenForm = { ...freshState().tokenForm, dismissed: true };
    render(myMountToken);
    focusFirst(['sync-more', 'btn-sync-now']);
  });
  const tokSave = document.getElementById('btn-token-save');
  if (tokSave) tokSave.addEventListener('click', () => onReplaceToken(myMountToken));
}

// ── Phase 5: the page's own presses ──────────────────────────────────────────
// One delegated listener on the column's root (`.syn-page`, a new node on
// every paint, so listeners never stack), the "···" menu, the tab strip, the
// Files filter, its direction and the two tables' sort.

/** Focus the first of these ids that is on the page (never leave it on body). */
function focusFirst(ids) {
  try {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && typeof el.focus === 'function' && !el.disabled) { el.focus(); return true; }
    }
  } catch { /* not focusable right now */ }
  return false;
}

/** Replace token… — from "···" or the Connection tab. */
function openTokenPanel(token) {
  if (state.acting || crossWriteBusy()) return;
  state.tokenForm = { ...state.tokenForm, open: true, dismissed: false, error: null, detail: null, code: null, focusPending: true };
  render(token);
}

/** Disconnect… — today's confirm, with focus on its safe answer. */
function openDisconnect(token) {
  if (state.acting || crossWriteBusy()) return;
  state.disconnectConfirmOpen = true;
  render(token);
  focusFirst(['btn-disconnect-cancel']);
}

/** Show a tab: the panels are all on the page, so nothing repaints. */
function switchTab(id) {
  state.tab = id;
  rememberTab(id);
  try {
    for (const p of document.querySelectorAll('.syn-page [data-syn-panel]')) p.hidden = p.getAttribute('data-syn-panel') !== id;
  } catch { /* the next paint draws it */ }
}

/** Repaint the Files region alone (the filter keeps its caret). */
function paintFilesRegion() {
  try {
    const region = document.getElementById('syn-files-region');
    if (!region) return;
    const fr = SM.fileRows({ pending: state.pending, dir: state.filesDir, filter: state.filesFilter, all: state.filesAll });
    region.innerHTML = filesRegionHtml(fr);
  } catch { /* the next paint draws it */ }
}

function wirePage(token) {
  let root = null;
  try { root = document.querySelector('.syn-page'); } catch { root = null; }
  if (!root) return;
  root.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('[data-syn-act]') : null;
    if (!t || !root.contains(t)) return;
    const act = t.getAttribute('data-syn-act');
    if (t.getAttribute('aria-disabled') === 'true') return;
    if (act === 'open-shared') navigate('shared');
    else if (act === 'connect-here') {
      state.setupForm.manual = true;
      render(token);
      focusFirst(['setup-repo-url']);
    }
    // v4.12.0: a need's fix (the Back up now one carries #btn-sync-now and is
    // wired by id in wireListeners), a row's link, the report.
    else if (act === 'need-replace-token') openTokenPanel(token);
    else if (act === 'need-open-report') openBackupDrawer('report', token, t.id || null);
    else if (act === 'need-back-up-now') { if (t.id !== 'btn-sync-now') onAction('sync', token); }
    else if (act === 'open-originals' || act === 'open-changes' || act === 'open-connection') openBackupDrawer(act.slice(5), token, 'syn-open-' + act.slice(5));
    else if (act === 'token-open') openTokenPanel(token);
    else if (act === 'disconnect-open') openDisconnect(token);
    else if (act === 'pending-retry') { state.pendingState = 'loading'; render(token); refreshExtras(token, true); }
    else if (act === 'status-retry') retryStatus(token);
    else if (act === 'files-all') {
      state.filesAll = true;
      paintFilesRegion();
      focusFirst(['syn-files-filter']);
    } else if (act === 'pro-on') {
      // The line leaves with Pro on; focus goes to the shown tab, never body.
      Promise.resolve(setPro(true)).then(() => {
        if (!isCurrentMount(token)) return;
        focusFirst([SM.SYNC_TABS_ID + '-tab-' + activeTab(SM.SYNC_TAB_ITEMS, state.tab, true), 'btn-sync-now']);
      }).catch(() => {});
    }
  });
  // v4.12.0: each row opens its drawer; "This computer: … · Rename" opens the
  // name drawer (shared/computer-name.js), and a saved name is re-read here.
  const rows = root.querySelector('[data-syn-list]');
  // Cold gate 3: the Automatic backup row opens the connection drawer on its switch.
  if (rows) wireRows(rows, (id) => (id === 'auto' ? openAutoSwitch(token) : openBackupDrawer(id, token, 'syn-open-' + id)));
  wireThisComputerLine(root, {
    token,
    computers: state.computers,
    onSaved: () => { Promise.all([loadBackup(token), loadStatus(token)]).then(() => { if (isCurrentMount(token)) render(token); }); },
  });
  const head = root.querySelector('.syn-head');
  if (head) wireTabs(head, (id) => switchTab(id));
  const changes = root.querySelector('[data-syn-panel="changes"]');
  if (changes) {
    wireSegmented(changes, (id) => {
      state.filesDir = id === 'down' ? 'down' : 'up';
      state.filesAll = false;
      paintFilesRegion();
    });
    const filter = document.getElementById('syn-files-filter');
    if (filter) {
      filter.addEventListener('input', () => {
        state.filesFilter = filter.value;
        state.filesAll = false;
        paintFilesRegion();
      });
    }
    wireTable(changes, {
      onSort: (col, tableId) => {
        if (tableId === 'syn-domains') state.domainsSort = nextSort(state.domainsSort, col, SP.DOMAIN_COLUMNS);
        else if (tableId === 'syn-files') state.filesSort = nextSort(state.filesSort, col, SP.FILE_COLUMNS);
        render(token);
        try {
          const b = document.querySelector('.syn-page [data-kit-table="' + tableId + '"] [data-kit-sort="' + col + '"]');
          if (b) b.focus();
        } catch { /* not focusable */ }
      },
    });
  }
}

// POST /api/sync/token. The token is read from the field and cleared from
// state and the field BEFORE the request, so it is held only by this call's
// own variable while the check runs; a failure asks for it again rather than
// keeping it. Nothing in the answer carries it.
async function onReplaceToken(token) {
  if (state.tokenForm.submitting || state.acting) return;
  const input = document.getElementById('sync-token-input');
  let pat = ((input ? input.value : state.tokenForm.token) || '').trim();
  state.tokenForm.token = '';
  if (input) input.value = '';
  if (!pat) {
    state.tokenForm.error = 'Paste the new GitHub token from GitHub first. Nothing was changed.';
    state.tokenForm.detail = null;
    state.tokenForm.code = null;
    state.tokenForm.focusPending = true;
    render(token);
    return;
  }
  state.tokenForm.submitting = true;
  state.tokenForm.error = null;
  state.tokenForm.detail = null;
  state.tokenForm.code = null;
  state.acting = 'token';
  render(token);
  let res = null;
  let data = {};
  try {
    res = await fetch('/api/sync/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: pat }),
    });
    try { data = await res.json(); } catch { data = {}; }
  } catch {
    res = null;
  } finally {
    pat = '';
  }
  if (!isCurrentMount(token)) return;
  state.acting = null;
  if (res && res.ok) {
    state.tokenForm = freshState().tokenForm;
    // The earlier "token rejected" is answered: it must not come back on a re-seed.
    markOutcomeSeen(lastSyncOutcome());
    state.actionError = null;
    state.actionErrorDetail = null;
    state.actionErrorCode = null;
    state.actionMessage = 'GitHub token replaced. Backup uses the new GitHub token from now on.';
    // The form and its (focused) button go with the success, and the reads below
    // repaint the page: paint now and hand the focus to "···" BEFORE any await,
    // so it is never on body, not even between the repaints.
    render(token);
    focusFirst(['sync-more', 'btn-sync-now']);
    await Promise.all([loadStatus(token), loadBackup(token)]);
    if (!isCurrentMount(token)) return;
    render(token);
    // The form and its button went with the success: focus to "···" (never body).
    const a = safeActive();
    if (!a || a === document.body) focusFirst(['sync-more', 'btn-sync-now']);
    await refreshSyncRemoteBadge();
    refreshExtras(token);
    return;
  }
  state.tokenForm.submitting = false;
  state.tokenForm.open = true;
  state.tokenForm.focusPending = true;
  state.tokenForm.error = res
    ? ((data && data.error) || 'The new GitHub token could not be saved. Nothing was changed.')
    : 'The Curator could not be reached, so the GitHub token was not changed. Try again.';
  state.tokenForm.detail = (data && typeof data.detail === 'string' && data.detail) || null;
  state.tokenForm.code = (data && typeof data.code === 'string' && data.code) || null;
  render(token);
}

// ── Actions ───────────────────────────────────────────────────────────────

/** The foreign-install decision from the preflight's or the refusal's facts. */
function foreignDecision(f) {
  const x = f || {};
  return {
    kind: 'foreign',
    originUrl: x.originUrl || null,
    repoUrl: typeof x.repoUrl === 'string' && x.repoUrl ? x.repoUrl : null,
    folder: typeof x.folder === 'string' && x.folder ? x.folder : null,
    asideName: (typeof x.folder === 'string' && x.folder ? x.folder.split(/[\\/]/).pop() : '.knowledge-git') + '-set-aside-' + todayStamp(),
    aside: null,
  };
}
function todayStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/**
 * Paint a decision card and put focus on its first action: the press that
 * asked (Connect) is gone from the page with the card in its place, so focus
 * would otherwise fall to body.
 */
function showDecision(token) {
  render(token);
  try {
    const a = document.activeElement;
    if (a && a !== document.body && document.contains(a)) return;
    const first = document.querySelector('.sync-decision .sync-decision-actions button:not([disabled])');
    if (first) first.focus();
  } catch { /* nothing to focus */ }
}

/** "Use that repository instead": the connect form takes that address and checks again. */
function onForeignUse(token) {
  const d = state.setupForm.decision;
  if (!d || d.kind !== 'foreign' || !d.repoUrl) return;
  const typed = (state.setupForm.repoUrl || '').trim();
  if (typed && typed !== d.repoUrl) state.setupForm.typedRepoUrl = typed;
  state.setupForm.repoUrl = d.repoUrl;
  state.setupForm.decision = null;
  render(token);
  const input = document.getElementById('setup-repo-url');
  if (input) input.value = d.repoUrl;
  onConnect(token);
}

/** "Set that connection aside…" → the confirm; "Keep it" ← back. */
function onForeignAsideAsk(token, open) {
  const d = state.setupForm.decision;
  if (!d || d.kind !== 'foreign') return;
  d.aside = open ? { confirm: true } : null;
  render(token);
  focusFirst(open ? ['btn-aside-keep', 'btn-aside-go'] : ['btn-foreign-aside', 'btn-decide-cancel']);
}

/** Set it aside: POST /api/sync/set-aside-foreign, then the outcome and the Connect button. */
async function onForeignAsideGo(token) {
  const d = state.setupForm.decision;
  if (!d || d.kind !== 'foreign' || (d.aside && d.aside.busy)) return;
  d.aside = { confirm: true, busy: true };
  render(token);
  focusFirst(['sync-aside-title']);
  let res = null;
  let data = null;
  try {
    res = await fetch('/api/sync/set-aside-foreign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: d.folder || undefined }),
    });
    data = await res.json().catch(() => null);
  } catch { res = null; }
  if (!isCurrentMount(token)) return;
  if (res && res.ok && data && data.ok) {
    state.setupForm.decision = null;
    state.setupForm.asideOutcome = { from: data.from, to: data.to, undo: data.undo, already: !!data.already };
    keepAsideOutcome(state.setupForm.asideOutcome);
    render(token);
    focusFirst(['btn-sync-connect', 'setup-repo-url']);
    return;
  }
  d.aside = {
    confirm: true, busy: false,
    error: (data && data.error) || 'The Curator could not be reached, so nothing was moved. Try again.',
    detail: (data && typeof data.detail === 'string' && data.detail) || '',
    code: (data && typeof data.code === 'string' && data.code) || '',
  };
  render(token);
  focusFirst(['btn-aside-go', 'btn-aside-keep']);
}

async function onConnect(token) {
  // L3 fix (re-audit finding): prefer the LIVE DOM value over state — a
  // password manager or browser autofill can assign an input's `.value`
  // directly without dispatching an `input` event, so state.setupForm
  // (which only updates via the 'input' listeners in wireListeners) can
  // lag behind what's actually sitting in the field. Falling back to state
  // covers the input somehow not being in the DOM at all (shouldn't
  // happen on this branch, but cheap to keep). Re-sync state from
  // whichever source won, so a subsequent render (the error path below)
  // reflects reality either way.
  const repoInput = document.getElementById('setup-repo-url');
  const tokenInput = document.getElementById('setup-token');
  const repoUrl = (repoInput ? repoInput.value : state.setupForm.repoUrl) || '';
  const pat = (tokenInput ? tokenInput.value : state.setupForm.token) || '';
  state.setupForm.repoUrl = repoUrl;
  state.setupForm.token = pat;
  if (!repoUrl.trim() || !pat.trim()) {
    state.setupForm.error = 'Both the repository URL and a GitHub token are required.';
    state.setupForm.errorDetail = null;  // not an earlier failure's support line
    state.setupForm.errorCode = null;
    render(token);
    return;
  }
  // ── PREFLIGHT FIRST, ALWAYS ──────────────────────────────────────────
  // The whole defect this replaces is that Connect went straight to an
  // operation that could replace files, with no number in front of it. The
  // preflight writes nothing outside a tempdir (see preflightSetup in
  // brain/sync.js) and its only cost is one fetch, paid once per install.
  //
  // A preflight that FAILS does not block the connect: it is an
  // improvement to the information, not a new gate, and a user whose
  // preflight failed for a transient reason must still be able to connect.
  // The server-side refusal in setup() is the real guard, and it cannot be
  // skipped — this is the half that turns that refusal into a choice.
  state.setupForm.checking = true;
  state.setupForm.error = null;
  state.setupForm.errorDetail = null;
  state.setupForm.errorCode = null;
  state.setupForm.decision = null;
  render(token);
  let pre = null;
  try {
    const res = await fetch('/api/sync/preflight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: repoUrl.trim(), token: pat.trim() }),
    });
    const data = await res.json();
    if (res.ok && data && data.ok) pre = data;
    else if (!res.ok) {
      if (!isCurrentMount(token)) return;
      state.setupForm.checking = false;
      state.setupForm.error = data && data.error ? data.error : 'Could not reach that repository.';
      state.setupForm.errorDetail = (data && typeof data.detail === 'string' && data.detail) || null;
      state.setupForm.errorCode = (data && typeof data.code === 'string' && data.code) || null;
      render(token);
      return;
    }
  } catch { /* transient — fall through to the connect, which has its own guard */ }
  if (!isCurrentMount(token)) return;
  state.setupForm.checking = false;

  if (pre) {
    if (pre.foreignSyncRepo && !pre.foreignSyncRepo.matchesRequestedRepo) {
      state.setupForm.decision = foreignDecision(pre.foreignSyncRepo);
      showDecision(token);
      return;
    }
    if (pre.foreignSyncRepo) {
      state.setupForm.decision = {
        kind: 'adopt', originUrl: pre.foreignSyncRepo.originUrl,
        typedRepoUrl: state.setupForm.typedRepoUrl, repoUrl: state.setupForm.repoUrl,
      };
      showDecision(token);
      return;
    }
    if (state.setupForm.mode === 'pull' && pre.overwriteCount > 0) {
      state.setupForm.decision = {
        kind: 'overwrite',
        count: pre.overwriteCount,
        sample: pre.overwriteSample || [],
        createCount: pre.createCount || 0,
      };
      showDecision(token);
      return;
    }
    // Before anything goes up: what is not a domain, and what stays behind.
    if (state.setupForm.mode !== 'pull' && connectNeedsReview(pre.backup)) {
      state.setupForm.decision = { kind: 'review', backup: pre.backup };
      showDecision(token);
      return;
    }
  }

  await runSetup(state.setupForm.mode, false, token);
}

/**
 * POST /api/sync/setup and render whatever comes back.
 *
 * `confirmOverwrite` is threaded explicitly rather than read off state, so
 * that grepping this file for the literal `true` at its call sites shows
 * every path that can authorise an overwrite. There is one.
 */
async function runSetup(mode, confirmOverwrite, token) {
  let connected = false;
  const repoUrl = (state.setupForm.repoUrl || '').trim();
  const pat = (state.setupForm.token || '').trim();
  state.setupForm.mode = mode;
  state.setupForm.submitting = true;
  state.setupForm.error = null;
  state.setupForm.errorDetail = null;
  state.setupForm.errorCode = null;
  render(token);
  try {
    const res = await fetch('/api/sync/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl, token: pat, mode, confirmOverwrite: confirmOverwrite === true, leaveOut: state.setupForm.leaveOut || undefined }),
    });
    const data = await res.json();
    if (!res.ok) {
      // A 409 carries setup()'s own refusal code and numbers. Render it as
      // the same decision panel the preflight would have produced — so the
      // route's guard is not merely an error, it is the same offer of a
      // non-destructive route. This is the path a client that skipped the
      // preflight lands on, which is why it must render a CHOICE and not a
      // red box.
      if (!isCurrentMount(token)) return;
      if (res.status === 409 && data && data.code === 'pull-would-overwrite') {
        const det = data.details || {};
        state.setupForm.decision = {
          kind: 'overwrite',
          count: det.overwriteCount || 0,
          sample: det.overwriteSample || [],
          createCount: det.createCount || 0,
        };
      } else if (res.status === 409 && data && data.code === 'foreign-sync-repo') {
        const det = data.details || {};
        state.setupForm.decision = foreignDecision({ originUrl: det.otherOriginUrl, repoUrl: det.otherRepoUrl, folder: det.otherFolder });
      } else if (res.status === 409 && data && data.code) {
        state.setupForm.decision = { kind: data.code, message: data.error };
      } else {
        const e = new Error(data.error || 'Could not connect.');
        e.detail = (data && typeof data.detail === 'string' && data.detail) || null;
        e.code = (data && typeof data.code === 'string' && data.code) || null;
        throw e;
      }
      state.setupForm.submitting = false;
      showDecision(token);
      return;
    }
    if (!isCurrentMount(token)) return;
    // v3.72.1 (F4): a pull-mode connect brings domains in — the sidebar's
    // list is re-read with the status, not left at the pre-connect set.
    await Promise.all([loadStatus(token), loadDomains(token), loadBackup(token)]);
    if (!isCurrentMount(token)) return;
    state.setupForm = freshState().setupForm;
    connected = true;
    // The Down count and the lists belong to the connection just made
    // (phase 5): read them now, or the Down row would have nothing to say.
    refreshExtras(token);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.setupForm.decision = null;
    const u = userMessageFrom(err);
    state.setupForm.error = u.error;
    state.setupForm.errorDetail = u.detail || null;
    state.setupForm.errorCode = u.code || null;
  } finally {
    // Unlike domains.js's busyKey (a SINGLE persistent `state` object that
    // survives across mounts, where an ungated reset is required — see H2),
    // this view's `state` is REASSIGNED WHOLESALE on every onEnter
    // (`state = freshState()`). A fresh mount therefore already starts with
    // `submitting: false` regardless of what a stale mount's finally does —
    // so gating here isn't just safe, it's REQUIRED: an ungated reset would
    // reach through the `state` closure variable into whatever the CURRENT
    // (possibly already-mid-connect) mount's state object is and wrongly
    // clear ITS OWN in-flight submitting flag.
    // `checking` is cleared here too: onConnect sets it, and a throw
    // between that and runSetup's own reset would otherwise leave the
    // Connect button reading "Checking…" and disabled with nothing running.
    if (isCurrentMount(token)) {
      state.setupForm.submitting = false;
      state.setupForm.checking = false;
      render(token);
    }
  }
  // THE PRESS'S CONTROL WENT WITH THE FORM (audit M3): after a successful
  // connect (normal or adopt) the focus fell to <body>. It goes to Back up now,
  // the connected page's one primary action.
  if (connected && isCurrentMount(token)) {
    const a = safeActive();
    let lost = true;
    try { lost = !a || a === document.body || !document.contains(a); } catch { lost = true; }
    if (lost) focusFirst(['btn-sync-now']);
  }
}

async function onAction(kind, token, opts) {
  // ONE sync at a time. A run started on an earlier mount, or by another
  // view, is still running in the shell; this click must not start a second
  // one beside it (that second run used to die with "Another sync check was
  // running at the same time" — what the owner read as "cancelled").
  if (currentSyncRun()) return;
  // The button pressed is disabled while the run goes, so the browser drops
  // its focus to the body; the settle puts it back (phase 5, never body).
  if (!state.focusAfterConfirm) state.focusAfterRun = kind === 'push' ? 'btn-sync-push' : kind === 'pull' ? 'btn-sync-pull' : 'btn-sync-now';
  state.actionMessage = null;
  state.actionError = null;
  state.acting = kind;
  render(token);
  // The run belongs to the SHELL (shared/sync-run.js), not to this mount:
  // the request is never aborted, and its result is NOT dropped when the
  // user navigates away. Whichever mount is current when it settles paints
  // it through onSyncRunChanged() — this one, a later one, or none (the
  // rail and a toast show it then). The runner awaits settleSyncBadges()
  // BEFORE it clears the run, so every button comes back only after both
  // badge halves are re-read; onSyncRunChanged() then clears `acting`,
  // shows the sentence and re-reads the status and the domain list.
  //
  // Before v3.89.2 this function awaited the request itself and dropped the
  // result on a stale mount token, so a sync that finished while the user
  // was on another page left the Sync page idle, enabled and unchanged.
  await startSyncRun(kind, opts);
}

// ── Result copy ─────────────────────────────────────────────────────────
//
// PARITY, and this is the reason it is written out rather than shortened.
// "Back up now" is the primary action on this screen, and until v3.9.1 the
// bidirectional branch returned the bare string 'Sync complete.' — no
// counts, no direction, nothing. Push-only and pull-only each reported
// their number, so the ONE action the design makes prominent was the one
// that told the user least.
//
// The data was never missing. POST /api/sync/sync returns
// `{pullResult, pushResult}` — brain/sync.js's sync() awaits pull() then
// push() and returns both, and routes/sync.js passes that through
// untouched. Both counts were arriving on the wire and being discarded
// here. (Worth stating plainly, because the opposite shape — a plausible
// sentence rendered over data that never arrives — is this codebase's
// named dead-data defect, and the fix for that one would have been in the
// backend. This one genuinely was the string.)
//
// The shipping app has rendered all of this since v2.3.7
// (src/public/app.js, the #sync-both-btn handler): both directions, and
// the pruned-domain list that tells you a delete propagated from another
// machine. v2.3.7 exists because push once claimed "6 files synced" when
// ~200 had moved, so under-reporting here is a regression twice over.
//
// Every string below is rendered through escapeHtml() by renderConfigured.

function fileCount(n) {
  return n + ' file' + (n === 1 ? '' : 's');
}

// The v2.3.4 sync-delete signal: another machine deleted a domain, the pull
// removed its files, and pruneGhostDomainDirs() cleaned up the empty shell
// git left behind. Silence here reads as "nothing happened" for what is
// actually the most consequential thing a pull can do.
//
// THE WORDING IS PART OF THE DEFECT THIS FIXES. "removed N deleted domains"
// was printed for whatever the prune had deleted — and until v3.33.0 that
// included any top-level folder without a CLAUDE.md, so the one sentence
// the user got about a recursive delete could be false about the single
// fact that mattered: what was destroyed was not a domain at all. The
// backend is now narrow enough that a stray folder cannot reach here, but
// the sentence still says only what is provable: this folder's contents
// were deleted on another machine and that deletion has now arrived. It
// does not claim the folder was a domain.
//
// Named list capped at 5 — the shipping app joins all of them, which is
// fine for the realistic 1-2 but would build an unbounded sentence from
// remote-controlled names. Cap, then say how many more.
const PRUNED_NAMES_SHOWN = 5;

function nameList(names) {
  const shown = names.slice(0, PRUNED_NAMES_SHOWN);
  const rest = names.length - shown.length;
  return shown.join(', ') + (rest > 0 ? ', and ' + rest + ' more' : '');
}

function describePruned(pruned) {
  if (!pruned || !pruned.length) return null;
  return 'removed ' + pruned.length + ' folder'
    + (pruned.length === 1 ? '' : 's') + ' deleted on another computer ('
    + nameList(pruned) + ')';
}

// The other half of the same event, and the one that needs saying out loud:
// the pull found a folder whose synced content is gone, but it still holds
// a file the user has never pushed, so nothing was deleted. Without this
// line the user's only signal is silence, and the folder looks like it
// simply survived by luck.
function describePruneKept(kept) {
  if (!kept || !kept.length) return null;
  return 'kept ' + kept.length + ' folder' + (kept.length === 1 ? '' : 's')
    + ' that still ' + (kept.length === 1 ? 'holds' : 'hold')
    + ' local files (' + nameList(kept) + ')';
}

function describeResult(kind, data) {
  // H6 (fix round 2): the Backup page counts CHANGES (one per changed file)
  // before and after a backup — one unit; the file list is Pro's.
  const changeCount = (n) => n + ' change' + (n === 1 ? '' : 's');
  // What was not backed up goes in the same sentence as what was. A "Sync
  // complete" alone over a folder that never reached GitHub was the defect.
  const warning = kind === 'sync' ? (data.pushResult || {}).warning : data.warning;
  const said = (text) => (warning ? text + ' ' + warning : text);
  if (kind === 'push') {
    if (data.pushed === false) return said(data.message || 'Everything is already up to date.');
    // V-4 / D2: the backup's own words, never "Sync complete" or "pushed".
    return said('Backed up — sent ' + changeCount(data.filesChanged || 0) + ' to GitHub.');
  }

  if (kind === 'pull') {
    const n = data.filesChanged || 0;
    const pruned = describePruned(data.pruned);
    const kept = describePruneKept(data.prunedKept);
    if (n === 0 && !pruned && !kept) return said('Already up to date — nothing new on GitHub.');
    const parts = [];
    if (n > 0) parts.push('Brought in ' + changeCount(n) + ' from GitHub');
    if (pruned) parts.push(pruned);
    if (kept) parts.push(kept);
    return said(parts.join(', ') + '.');
  }

  // Bidirectional. sync() runs pull() FIRST, then push(), and both results
  // are reported in that order so the sentence matches what happened.
  const pullResult = data.pullResult || {};
  const pushResult = data.pushResult || {};
  const pulled = pullResult.filesChanged || 0;
  const pushed = pushResult.filesChanged || 0;

  const parts = [];
  // V-4 (D2): what was SENT first ("Backed up — sent 1 file to GitHub"),
  // then what was brought in.
  if (pushResult.pushed && pushed > 0) parts.push('sent ' + changeCount(pushed) + ' to GitHub');
  if (pulled > 0) parts.push('brought in ' + changeCount(pulled) + ' from GitHub');
  // `pushed === true` is checked as well as the count: push() reports
  // filesChanged 0 with pushed:false when there was nothing to send, and
  // claiming a push that never ran is the same class of dishonesty as the
  // count that is missing entirely.
  const pruned = describePruned(pullResult.pruned);
  if (pruned) parts.push(pruned);
  const kept = describePruneKept(pullResult.prunedKept);
  if (kept) parts.push(kept);

  if (!parts.length) {
    return warning ? 'Nothing new to back up. ' + warning : 'Backed up — everything was already up to date.';
  }
  return warning
    ? 'Backed up, with a gap: ' + parts.join(', ') + '. ' + warning
    : 'Backed up — ' + parts.join(', ') + '.';
}

async function onDisconnect(token) {
  state.acting = 'disconnect';
  render(token);
  try {
    const res = await fetch('/api/sync/disconnect', { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      const e = new Error(data.error || 'Could not disconnect.');
      e.detail = (data && typeof data.detail === 'string' && data.detail) || null;
      e.code = (data && typeof data.code === 'string' && data.code) || null;
      throw e;
    }
    if (!isCurrentMount(token)) return;
    const tab = state.tab;
    state = freshState();
    state.tab = tab;
    render(token);
    // LOW-7 fix (re-audit): this fire-and-forget call had no `.catch` —
    // an unexpected throw deep inside loadAll() would have become a bare,
    // unattributed "Uncaught (in promise)". This is a user-triggered
    // ACTION (not a mount), so it gets the lighter action-failure logger,
    // not the full mount-error card.
    // The press's control went with the connection: focus goes to the
    // connect form's first field once it is drawn (never body).
    loadAll(token).then(() => {
      if (!isCurrentMount(token)) return;
      const a = safeActive();
      if (!a || a === document.body) focusFirst(['setup-repo-url', 'syn-connect-door']);
    }).catch(reportAsyncActionFailure);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const u = userMessageFrom(err);
    state.actionError = u.error;
    state.actionErrorDetail = u.detail || null;
    // v3.99.2: kept for the support line (it was dropped before).
    state.actionErrorCode = u.code || null;
    state.acting = null;
    state.disconnectConfirmOpen = false;
    render(token);
  }
}
