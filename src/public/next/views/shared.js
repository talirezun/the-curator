// View: Shared Brain — "your team's brain". A collective wiki a cohort
// writes together.
//
// DESIGN DECISION (per the design handoff's ARCHITECTURE.md, relayed
// mid-session — read this before touching the enable control):
// the shipping app enables Shared Brain from a button in Settings, then
// OPERATES it from the Sync tab — one feature, two homes, with the enable
// button framing an entire product tier as a preference. In this shell
// Shared Brain is a rail peer between Domains and Agent memory because it
// IS the second tier (your brain → your team's brain → your agents' brain),
// so the enable control lives HERE, not in Settings. The governing rule:
// "You configure sharing in Shared Brain. You observe it in Sync." —
// sync.js already renders one reporting row (renderSharedBrainRow) that
// links back to this view via navigate('shared'); that file is untouched.
//
// Backend used (all pre-existing — see src/routes/sharedbrain.js,
// src/brain/sharedbrain.js, src/brain/sharedbrain-config.js):
//   GET  /api/sharedbrain/feature-flag                → {enabled}
//   POST /api/sharedbrain/enable-flag                 → {enabled}
//   GET  /api/sharedbrain/list                         → {connections} (masked; each carries pending_pages)
//   POST /api/sharedbrain/:id/push | /pull | /synthesize   → SSE stream
//   POST /api/sharedbrain/:id/unskip                    → {ok, unskipped, permanent_skip}
//   GET  /api/sharedbrain/:id/members                   → {members, self_fellow_id}
//   DELETE /api/sharedbrain/:id                          → {removed} ("Leave")
// Plus one read-only call, used only for the lazy "Cohort & sharing
// details" panel — see the honesty notes below:
//   GET  /api/domains/:domain/stats                     → real local page counts for the shared-<slug> mirror
//
// SCOPE: this file builds the CONNECTED state and the flag states. The
// five-step setup wizard itself — the highest-risk surface in this view,
// since it holds a GitHub PAT and a Shared Brain admin token — lives in
// its own module, views/shared-brain-wizard.js, ported verbatim from the
// shipping app's #sharedbrain-wizard (src/public/index.html + app.js) and
// only restyled here. See that file's own header for the full behaviour
// contract (link-population-on-entry, monotonic debounce guards, the
// admin-token-survives-regenerate rule, the credential-never-persisted-
// outside-module-state discipline, etc.) — every rule there is a real bug
// fixed in the shipping wizard and must not regress. This file's own job
// is limited to: opening the wizard from the two CTA entry points (below,
// "I have an invite token" / "Start a new Shared Brain", both on the
// empty state AND as "+ Join another" / "+ Set up another" once
// connections exist — mirroring the shipping app's sharedbrain-join-btn/
// -join-btn-2 and sharedbrain-create-btn/-create-btn-2 pattern), refreshing
// the connection list once the wizard reports a real save, and closing any
// open wizard when this view is torn down (closeSharedBrainWizardIfOpen in
// the onEnter teardown below) so navigating away can never leave a
// credential-holding overlay mounted behind the next view.
//
// HONESTY NOTES — every one of these was checked against the real backend
// before being rendered, per the "never render a fabricated value" rule.
// The design's connected-state wishlist (contributor count, shared page
// count, attribution share, synthesis schedule, per-domain opt-in toggles,
// a cost estimate on the pending-contribution notice, export, leave) was
// mapped item-by-item:
//   - Contributor count + your attribution share: REAL, computed from
//     GET /:id/members (groupMembers) — total submitters and this
//     connection's own fellow_id's share of total contributed pages.
//   - Shared page count: REAL, but only "as of your last pull" — sourced
//     from GET /api/domains/:domain/stats on the local shared-<slug>
//     mirror (the same page-count numbers Domains/Health already trust).
//     There is no endpoint that reports the live remote collective page
//     count without actually pulling, so a domain that has never been
//     pulled shows "not pulled yet", never a guessed number.
//   - Leave: REAL — DELETE /:id.
//   - Export: NOT AVAILABLE. Grepped every route in sharedbrain.js — there
//     is no export endpoint anywhere in this feature. Rendered as an
//     honest "not available yet" line, no button.
//   - Synthesis schedule: NOT AVAILABLE — there is no scheduler anywhere
//     in the codebase; synthesis is always admin-triggered. Rendered as
//     "no automatic schedule", never an invented cadence.
//   - Per-domain opt-in toggles: STRUCTURALLY BLOCKED, not merely
//     unbuilt. POST /save is a full-replace write, and
//     sharedbrain-config.js's validateConnection deliberately REFUSES a
//     PAT ending in the masking ellipsis — which is exactly what
//     GET /list returns. A client that reads the masked list and saves it
//     back cannot round-trip; the refusal is an intentional v3.0.5
//     credential defence, not a gap to work around. Rendered as a
//     read-only list with an explicit note — no editing UI, no attempt to
//     smuggle the real PAT through this shell (which doesn't handle
//     credentials outside the setup wizard on purpose).
//   - Cost estimate on the pending-contribution notice: NOT AVAILABLE —
//     grepped sharedbrain.js/sharedbrain.js routes for estimate/cost
//     helpers (the pattern ingest.js and Health's AI tools use); none
//     exist for Push or Synthesize. The pending count itself is real
//     (server-computed, mtime-based); the missing cost is stated
//     explicitly rather than silently absent.
//
// Push and Synthesize both call the local LLM (delta generation /
// conflict resolution) and so are genuinely token-spending — per the
// design rule "the sparkles mark is reserved for token-spending actions
// and nothing else", they get icon('sparkles'), and — because no cost
// figure exists to put in the button — an inline confirm before either
// runs that says exactly what will happen and that nothing has been sent
// yet (the design's cost-before-action trust mechanism, minus a dollar
// figure this backend cannot supply). Pull spends no tokens (writes are
// local file I/O only) — icon('refresh'), no confirm gate, matching how
// Health's own free/local operations are gated in domains.js.
//
// Invariants carried over from sync.js / ingest.js (see their own header
// comments for the bugs each one closes):
//   - Mount-token discipline throughout; `state` is reassigned wholesale
//     on every onEnter (state = freshState()), so per-connection async
//     work captures its own `card` object reference (from state.cards at
//     call time) rather than re-reading state.cards[id] after an await —
//     an abandoned mount's continuation then mutates a detached object
//     that no live render() ever reads, by construction, the same shape
//     ingest.js's runIngest relies on for its own module-level `state`.
//   - card.acting stops a SECOND click on the SAME mount only — it lives
//     in state.cards, which freshState() wipes on every onEnter, so it
//     cannot detect "this connection has an operation running that a
//     DIFFERENT (possibly abandoned) mount started". An earlier version
//     of this file argued Push and Synthesize didn't need the write gate
//     because neither writes to a LOCAL domain — that claim is true but
//     was the WRONG test: it is not the gate's criterion, and it left
//     card.acting as the only defence for those two actions, which an
//     adversarial audit reproduced as a real double-fire (push → navigate
//     away → back → push again → two concurrent POSTs, two real LLM delta
//     runs, last-writer-wins on last_push_at/pending_retry). The fix is
//     to register ALL THREE operations with the write gate, keyed
//     EXACTLY the way the backend's own registerWrite calls key them
//     (routes/sharedbrain.js): Push against every domain in
//     connection.local_domains (one release per domain, all released in
//     `finally`); Pull and Synthesize both against the local
//     shared-<slug> mirror domain (routes/sharedbrain.js's synthesize
//     handler registers there too, with an in-code comment explaining why
//     — "a restart/update mid-run would leave the collective
//     half-written with contributions consumed" — the same reasoning
//     applies to a second, concurrent client-side Synthesize). Client and
//     server then agree about what counts as busy, instead of the shell
//     inventing its own, narrower test. See domainsForAction() below —
//     it is the single place this key choice is made, so the mapping to
//     the backend can't drift between the click guard, the render-time
//     disabled state, and the acquire/release calls.
//   - Two independent guards close the race, deliberately: startAction()
//     checks isDomainWriteBusy() BEFORE calling runSseAction() (closes
//     the click), and runSseAction() checks it again as its own first
//     statement, before acquiring any handle (closes the async-gap
//     variant — two clicks arriving in the same tick, before either
//     handle exists yet). Losing either guard still leaves the other.
//   - Terminal status always beats a stale "in progress" read: card.acting
//     is cleared in the SAME synchronous block that sets the final
//     message (both happen before the single render() call in `finally`),
//     so there is no window where a render can show "still working" next
//     to an already-final result. The write-gate handles are released in
//     that same `finally`, unconditionally — success, error, or an
//     abandoned mount alike — so a failed operation can never leave a
//     domain permanently marked busy.
//   - GET /list stays cheap — no per-connection follow-up call rides on
//     it. The two supplementary reads (members, mirror stats) are fetched
//     lazily, only when a card's "Cohort & sharing details" panel is
//     opened, exactly mirroring domains.js's dismissed-records pattern
//     (state sentinel === null → "not loaded yet"; fetch on <details>
//     toggle, not on render).
//
// Owns views/shared.css.

import {
  registerView, setSidebar, setMain, eyebrow, emptyCard, escapeHtml, icon,
  isCurrentMount, reportAsyncMountFailure, reportAsyncActionFailure,
  beginDomainWrite, isDomainWriteBusy, getDomainWriteLabel, onWriteGateChange,
  // The shell's own reading-position primitive (settings.js's chokepoint,
  // same function, imported not copied). setMain() replaces #view-root
  // wholesale and `.main` is the scroll container, so EVERY render here —
  // and this view re-renders on every SSE frame of a push, a pull, a
  // synthesis and a revoke — sent the reader back to the top. On the
  // shown-once admin token that is not an annoyance but a data loss: the
  // token is displayed, the next render scrolls it off screen, and it can
  // never be displayed again.
  preserveMainScroll,
  // The door out of the domain page's SHARED BRAIN section and back to this
  // view (v3.64.0). Section mode renders no enable control and no wizard CTA
  // — both are install-level, and this is the one press that reaches them.
  navigate,
  // Team's brain (2026-12-02): a refresh is a morph, never a whole-pane
  // repaint (B-21), and its drawers are the shell's one reader.
  patchMain, openReader, closeReader, isCurrentReader,
} from '../app.js';
// Team's brain: its words (views/team/model.js) and its markup (page.js).
import * as TM from './team/model.js';
import * as TP from './team/page.js';
import { button, infoTip } from '../shared/button.js';
import { fmtCount, fmtPages, fmtAge } from '../shared/format.js';
import { goToChatScoped } from '../shared/chat-scope.js';
import { openSharedBrainWizard, closeSharedBrainWizardIfOpen, isSharedBrainWizardOpen } from './shared-brain-wizard.js';
// The app's own confirm dialog — never a native window.confirm (the /next
// rule test-next-confirm-dialog enforces). Used by the shown-once admin
// token's leave guard, below.
import { confirmThen } from '../shared/confirm.js';
import { showToast } from '../shared/toast.js';
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
// The ONE text system in /next (shared/text.js). The view header owns the
// eyebrow, the title and the info mark; it has NO parameter that renders a
// paragraph under the title, which is what this view used to do.
// renderDescription is the ONE description role (13px, --text-2, 68ch). The
// off-state's two CTA cards used a private `.sb-cta-desc` at 12px, four px
// under every other description in the app.
import { renderViewHeader, renderStatus, renderDescription } from '../shared/text.js';
// Plain-language errors (v3.99.2): the shared sentence + visible support detail.
import { userMessageFrom, renderErrorDetail, errorFromResponse, plainError, errorDetailOf, errorCodeOf, errorDetailHtml, rememberErrorDetail } from '../shared/net.js';

// SB (v3.71.0, COPY.md §3): the header's own hand-typed prose is REWRITTEN
// as this view's framing top ⓘ (second brain → Shared Brain → agent memory,
// "you are here" on shared-brain) — the same shape as Domains' D1/D2 and
// Chat's G2.
import { explainerHtml, explainerMark } from '../shared/explainer.js';
// The app's age ladder (shared/age.js) for every "N days ago" this view prints.
import { formatAge } from '../shared/age.js';
// v3.72.1 (F12): the app's ONE age clock. Every age this view prints carries
// `data-age-at`, and the shared ticker rewrites the words in place — no
// re-render, so a typed revoke confirmation or a shown-once token is never
// touched by it.
import { subscribeAgeTicker } from '../shared/age-ticker.js';
import { identitySlotClass } from '../shared/sidebar.js';
// v4.7.0: the Domain page's Shared Brain TAB is drawn from the shared kit by
// views/shared-brain/{model,page}.js (CONTRACT-sharedbrain-v470). This file
// keeps its state, its listeners and every action; it gathers that state into
// the model and writes the page's markup into the host element.
import * as SBM from './shared-brain/model.js';
import * as SBP from './shared-brain/page.js';
import { notice } from '../shared/notice.js';
import { statusChip } from '../shared/status.js';
import { writeClipboard, markCopied } from '../shared/copy.js';
import { isPro, onProChange, setPro } from '../shared/pro.js';

function freshState() {
  return {
    loading: true,        // still resolving feature-flag (+ connections, if enabled)
    enabled: false,
    flagError: null,
    enabling: false,
    enableError: null,

    connections: [],       // GET /list — masked; each carries pending_pages
    listError: null,

    cards: {},              // connection id -> ensureCard() shape, below
    expandedSkips: new Set(),
    expandedCohort: new Set(),
    expandedAdmin: new Set(),
    // The section's fold rows (v3.65.3), keyed `<connId>:<row>`. In memory
    // only and never persisted — "closed by default, not remembered" — but
    // held across a RENDER, because this view re-renders on every SSE frame
    // and a row that snapped shut under a press would be a row nobody could
    // use.
    expandedSecRows: new Set(),
    // v3.72.1 (F7): mirror page counts this panel re-read after its own pull,
    // by domain slug — kept for the mount, since the host's list is not
    // reloaded by a Shared Brain action.
    freshPages: {},

    // v4.7.0 (P5-D9): GET /api/sharedbrain/estimate per connection, keyed by
    // the pending count it was priced for: 'loading' | {...} | {error}.
    estimates: {},
    // v4.7.0: a Leave that finished, said on the tab in both modes (the
    // connection and its card are gone by then).
    leftOutcome: null,
    // v4.7.0 (P5-D8): Join / Start pressed on the tab while the install flag
    // is off — the same press turns it on, then opens the wizard.
    flagFlow: null,
    flowError: null,
  };
}

let state = freshState();

// Same discipline as sync.js/ingest.js — see the file-header comment above.
let myMountToken = 0;

// Delay-gated loading indicator for this view's entry load. Built in
// onEnter, cancelled in the teardown. See shared/loading-gate.js.
let loadGate = null;
let unsubscribeWriteGate = null;
let unsubscribeAgeTicker = null;

// ═══════════════════════════════════════════════════════════════════════
// THE HOST SEAM (v3.64.0) — ONE PANEL, TWO HOSTS
// ═══════════════════════════════════════════════════════════════════════
//
// v3.64.0 takes Shared Brain off the rail. The full-page view below stays
// registered and reachable (VIEW_META keeps its entry, navigate('shared')
// still works, the onboarding door still lands there); what is new is a
// SECOND host — the domain page's SHARED BRAIN section — which mounts this
// same panel into an element it owns.
//
// THE SEAM IS ADDITIVE, AND THAT IS A RULE RATHER THAN A STYLE. Four suites
// cut named functions out of this file BY BRACE-MATCH on its own source
// (test-next-sharedbrain-ui-parity.js, -admin.js, -wizard.js,
// test-next-invite-and-inert.js) and three of them EXECUTE what they cut in
// a `new Function` sandbox with an explicit list of injected identifiers.
// So: no function in this file moves, none is renamed, and no lifted
// function's body gains a free identifier the sandbox would not define —
// a refactor here does not fail softly, extractFunction throws.
//
// WHAT CHANGES INSIDE. One module-level `hostCtx` and one guarded write
// chokepoint (hostSetMain). In VIEW mode hostCtx is the shell and every
// render is byte-identical to v3.63.0's. In SECTION mode the panel writes
// `el.innerHTML` instead of calling setMain(), renders NO SIDEBAR at all
// (the domain page owns the sidebar), and renders the LENS rather than the
// install-wide view — see sharedLensFor() below.
//
// WHY `viewMounted` EXISTS, AND IT IS NOT DEFENSIVE. An SSE action started
// in section mode keeps running after the section unmounts, and its
// `finally` calls render(token) with a token that is STILL the current
// mount (the shell never changed view — only the section came down). With
// hostCtx back at the shell that render would have called setMain() and
// painted the Shared Brain view over the domain page. The flag says what
// isCurrentMount() cannot: whether the shell is actually showing THIS view.
const SHELL_HOST = Object.freeze({
  mode: 'view', el: null, domain: null, onBusyChange: null, onLensChange: null, describeDomain: null,
  onActionDone: null,
});
let hostCtx = SHELL_HOST;
// True only between registerView('shared')'s onEnter and its teardown.
let viewMounted = false;
// Last values handed to the host's callbacks, so an unchanged reading is not
// re-reported on every SSE frame (this view re-renders on every frame).
let lastReportedBusy = false;
let lastReportedLens = '';

function inSection() {
  return hostCtx.mode === 'section';
}

/**
 * The ONE place this view's main body reaches the DOM.
 *
 * View mode delegates to the shell's setMain() unchanged — including its
 * mount-token guard. Section mode writes the host's own element, after the
 * same token check, because the token the host handed us is the DOMAIN
 * page's mount token: when it stops being current the domain page is gone
 * and so is our element.
 */
let teamPaintedMount = null;
function hostSetMain(html, token) {
  if (!inSection() && teamPaintedMount !== token) {
    // A mount's FIRST paint is a whole-column write (integration fix,
    // 2026-12-02): a patch here morphed the LEAVING view's nodes into Team's
    // brain when no leaving layer had lifted them (reduced motion) — keeping
    // that view's elements and their listeners (e2e-navigation G6: no new
    // view in the DOM at all). Later paints patch.
    if (typeof isCurrentMount !== 'function' || isCurrentMount(token)) teamPaintedMount = token;
    setMain(html, token);
    return;
  }
  if (!inSection()) {
    // Team's brain (B-21): a repaint is a PATCH (shared/morph.js through the
    // shell's patchMain), so focus, a caret and the scroll stay, and a row
    // whose words did not change is not touched. A field holding a typed
    // admin token (`data-sb-secret`, the rotate confirm and the revoke panel)
    // that the person is not in keeps its value: read before, put back after,
    // in this one synchronous write — never into state or markup.
    const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
    const kept = [];
    try {
      if (root) for (const i of root.querySelectorAll('input[data-sb-secret]')) {
        if (typeof i.value === 'string' && i.value) kept.push([i.getAttribute('id'), i.value]);
      }
    } catch { /* nothing to keep */ }
    patchMain(html, token);
    if (kept.length && root) {
      try {
        for (const i of root.querySelectorAll('input[data-sb-secret]')) {
          const k = kept.find((x) => x[0] === i.getAttribute('id'));
          if (k && !i.value) i.value = k[1];
        }
      } catch { /* nothing to refill */ }
    }
    return;
  }
  if (!hostCtx.el || !isCurrentMount(token)) return;
  // A typed admin token is carried from the old field to the new one with
  // the same id (fix round, M3). The rotate confirm's and the revoke panel's
  // admin-token fields (`data-sb-secret`) keep their value in the DOM ONLY —
  // never in card state, a value attribute or storage — and this tab repaints
  // on the Pro switch, the estimate landing, the members load and every SSE
  // frame. The value is held in this local for the one synchronous write.
  const kept = [];
  try {
    for (const i of hostCtx.el.querySelectorAll('input[data-sb-secret]')) {
      if (typeof i.value === 'string' && i.value) kept.push([i.getAttribute('id'), i.value]);
    }
  } catch { /* a host without querySelectorAll keeps nothing */ }
  hostCtx.el.innerHTML = html;
  if (kept.length) {
    try {
      for (const i of hostCtx.el.querySelectorAll('input[data-sb-secret]')) {
        const k = kept.find((x) => x[0] === i.getAttribute('id'));
        if (k && !i.value) i.value = k[1];
      }
    } catch { /* nothing to refill */ }
  }
}

/** Everything the section's own renderers need out of the host. */
function sectionDomain() {
  return inSection() && typeof hostCtx.domain === 'string' ? hostCtx.domain : '';
}

/**
 * THE LENS — which connections belong to ONE domain page. (D-H.)
 *
 * A connection is NOT one-to-one with a domain, in either direction: it
 * carries `local_domains`, an ARRAY of contributing domains, and separately
 * a mirror domain DERIVED (never stored) as `shared-<shared_brain_slug>`.
 * One connection can span several contributing domains; one domain can
 * contribute to several connections. The full-page view is install-wide —
 * its onEnter takes no domain and GET /api/sharedbrain/list takes none
 * either — so a per-domain section needs this lens, which the code did not
 * have before v3.64.0.
 *
 * Pure, exported, and total: no DOM, no module state, no fetch, so the
 * suite executes it directly rather than asserting a source shape. The two
 * buckets are DISJOINT — a connection that both contributes to this domain
 * and mirrors into it (pathological, but nothing in the store forbids it)
 * is counted once, as contributing, so `kind` is deterministic.
 *
 * @param {Array} connections  GET /api/sharedbrain/list's `connections`
 * @param {string} domainSlug  the domain page's slug
 * @returns {{kind: 'contributing'|'mirror'|'none', contributing: Array, mirrors: Array}}
 */
export function sharedLensFor(connections, domainSlug) {
  const slug = typeof domainSlug === 'string' ? domainSlug : '';
  const list = Array.isArray(connections) ? connections : [];
  const contributing = [];
  const mirrors = [];
  if (slug) {
    for (const c of list) {
      if (!c || typeof c !== 'object') continue;
      const locals = Array.isArray(c.local_domains) ? c.local_domains : [];
      if (locals.includes(slug)) contributing.push(c);
      else if (mirrorDomainFor(c) === slug) mirrors.push(c);
    }
  }
  const kind = contributing.length ? 'contributing' : (mirrors.length ? 'mirror' : 'none');
  return { kind, contributing, mirrors };
}

/** The summary the host is told about — counts and one label, never
 *  connection objects. `label` (v3.65.3) is the first connection's own name,
 *  so the head reading can say WHICH brain ("contributes to Research_Group
 *  2026"); `error` says the flag or the list could not be read, so the host
 *  never renders "off" for "could not tell"; `orphan` is a `shared-*` domain
 *  no connection on this install produces (state E). */
function lensSummary() {
  const slug = sectionDomain();
  const lens = sharedLensFor(state.connections, slug);
  const first = lens.contributing[0] || lens.mirrors[0] || null;
  return {
    enabled: !!state.enabled,
    kind: lens.kind,
    contributingCount: lens.contributing.length,
    mirrorCount: lens.mirrors.length,
    label: first && typeof first.label === 'string' ? first.label : '',
    error: !!(state.flagError || state.listError),
    orphan: !!(state.enabled && lens.kind === 'none' && slug.startsWith('shared-')),
  };
}

/**
 * Tell the host what changed, at most once per real change.
 *
 * `onBusyChange` is what D-J's busy-quiesce rule runs on: while it reads
 * true the domain page PATCHES instead of replacing, because replacing
 * takes this section's DOM with it. `onLensChange` is what lets the page
 * decide whether its OVERVIEW deserves a SHARED jump tile without fetching
 * the connection list a second time.
 */
function notifyHost() {
  if (!inSection()) return;
  const busy = sharedSectionBusy();
  if (busy !== lastReportedBusy) {
    lastReportedBusy = busy;
    if (typeof hostCtx.onBusyChange === 'function') {
      try { hostCtx.onBusyChange(busy); } catch { /* a host callback must never break a render */ }
    }
  }
  // ── NO LENS WHILE LOADING (v3.65.3, D6) ──────────────────────────────
  // The first paint of every mount runs before the flag and the list have
  // arrived, and lensSummary() then reads `enabled: false` — which the host
  // rendered as "not connected" beside a card showing the connection. The
  // busy half above stays live (a load is never a reason to hide a held
  // operation); only the READING waits for something true to report.
  if (state.loading) return;
  const summary = lensSummary();
  const key = JSON.stringify(summary);
  if (key !== lastReportedLens) {
    lastReportedLens = key;
    if (typeof hostCtx.onLensChange === 'function') {
      try { hostCtx.onLensChange(summary); } catch { /* same */ }
    }
  }
}

/**
 * Is there anything in this section a host re-render would DESTROY? (D-J.)
 *
 * Not "is something happening" — "would replacing this DOM lose something
 * the user cannot get back". Four states qualify, and each is a real cost:
 *   · an operation in flight (card.acting) — an attached SSE stream whose
 *     progress lines and final result are rendered into this element;
 *   · a shown-once admin token (card.shownAdminToken) — the v3.0.5 rule is
 *     that it is displayed ONCE and never again, so losing the box loses
 *     the credential;
 *   · a displayed invite token — re-derivable, but not mid-copy;
 *   · a revoke gate with something typed — the confirmation and the
 *     "a token is present" boolean live in card state, but the ADMIN TOKEN
 *     itself lives only in the DOM input, by design.
 * Plus an open wizard, which holds a PAT and is closed by this section's
 * own teardown.
 *
 * Returns false whenever this module is not the domain page's section —
 * the flag is about the hosted panel, and the full-page view is not one.
 */
export function sharedSectionBusy() {
  if (!inSection()) return false;
  if (isSharedBrainWizardOpen()) return true;
  for (const id of Object.keys(state.cards)) {
    const c = state.cards[id];
    if (!c) continue;
    if (c.acting) return true;
    if (c.shownAdminToken) return true;
    if (c.inviteOpen && c.inviteToken) return true;
    if (c.revokeOpen && (c.revokeTyped || c.revokeTokenPresent)) return true;
  }
  return false;
}

/**
 * Mount this panel into an element the domain page owns.
 *
 * @param {HTMLElement} el   the container; the panel owns it from now on
 * @param {{domain: string, token: number,
 *          onBusyChange?: (busy: boolean) => void,
 *          onLensChange?: (summary: object) => void}} opts
 *
 * IDEMPOTENT ON THE SAME ELEMENT, and that is the answer to the one
 * conflict D-J creates: while the section is busy the host must not replace
 * its DOM, but the user can still switch domain underneath it. Calling this
 * again with the SAME element re-points the lens and re-renders — no
 * teardown, no reload, no state wipe, so an SSE stream and a shown-once
 * token both survive a domain switch. A DIFFERENT element is a real remount
 * (the shell replaced #view-root, so the old element is detached anyway).
 *
 * The connection list itself is install-wide, so nothing about it is stale
 * after a domain switch — only the lens applied to it at render time is.
 */
export function mountSharedSection(el, opts) {
  if (!el) return;
  const o = opts || {};
  const next = {
    mode: 'section',
    el,
    domain: typeof o.domain === 'string' ? o.domain : null,
    onBusyChange: typeof o.onBusyChange === 'function' ? o.onBusyChange : null,
    onLensChange: typeof o.onLensChange === 'function' ? o.onLensChange : null,
    // ADDITIVE (v3.65.3): `describeDomain(slug) → {slot, pages}`, read at
    // RENDER time so a domain switch or a pull is never stale. `slot` is the
    // domain's RECORDED identity slot (v3.76.0; was `index`, a position) —
    // the identity dot's key (rule 5); the section must not invent one.
    describeDomain: typeof o.describeDomain === 'function' ? o.describeDomain : null,
    // ADDITIVE (v3.72.1, F7): `onActionDone({action, connId})` — called after
    // a Pull finishes, so a host that shows page counts can reload its list.
    onActionDone: typeof o.onActionDone === 'function' ? o.onActionDone : null,
  };
  const sameElement = inSection() && hostCtx.el === el;
  // ── THE SAME MOUNT ON A NEW ELEMENT IS A RE-POINT TOO (v3.65.3) ────────
  // Found in the browser, driving ④ now that it is always mounted: a COLD
  // domain switch paints the page's loading branch (a different column
  // shape, so the shell replaces #view-root) and then the real column, with
  // a NEW host element — and a new element used to mean startShared(),
  // i.e. freshState(), which wiped a shown-once admin token off the screen
  // for good. The domain page's MOUNT TOKEN is what says whether this is
  // still the same page: while it is, the panel keeps its state and simply
  // paints into the element it is handed now. A new token is a real remount.
  const sameMount = inSection() && typeof o.token === 'number' && o.token === myMountToken;
  if (sameElement || sameMount) {
    hostCtx = next;
    // Re-report from scratch: the host may be a different caller with
    // different callbacks, and a cached "unchanged" would leave it blind.
    lastReportedBusy = false;
    lastReportedLens = '';
    render(o.token);
    return;
  }
  if (inSection()) stopShared();
  hostCtx = next;
  lastReportedBusy = false;
  lastReportedLens = '';
  startShared(o.token);
}

/**
 * Take the panel down. Runs the SAME teardown the full-page view runs —
 * including closeSharedBrainWizardIfOpen(), which is the load-bearing half:
 * it is what stops a PAT-holding overlay outliving its mount.
 */
export function unmountSharedSection() {
  if (!inSection()) return;
  const el = hostCtx.el;
  stopShared();
  hostCtx = SHELL_HOST;
  lastReportedBusy = false;
  lastReportedLens = '';
  // The host is about to reuse or discard this node; leaving a dead panel
  // painted in it would outlive every listener that made it work.
  if (el) el.innerHTML = '';
}

// ── The leave-page guard for a SHOWN-ONCE admin token (v3.65.3) ──────────
//
// A rotate shows the new admin token ONCE (v3.0.5) and it is displayed in a
// card box, in either host. Three gestures destroyed it with no word: a
// reload or a window close, and a rail click — navigate() tears this panel
// down, and the box with it. The in-panel paths (a repaint, a domain switch,
// a facet press) already keep it (preserveMainScroll, D-J's patch); this
// covers the two that leave the panel entirely.
//
// INSTALLED ONCE, AT MODULE LEVEL, and asked on every gesture, rather than
// added and removed per mount: startShared/stopShared are lifted by a suite
// that injects every identifier they touch, and the guard's own question —
// is a shown-once token on screen RIGHT NOW — already answers false whenever
// this panel is not mounted. The wizard guards its OWN token (it holds it,
// see shared-brain-wizard.js's onWizardBeforeUnload); this is the card's.
function shownOnceTokenOnScreen() {
  if (!viewMounted && !inSection()) return false;
  for (const id of Object.keys(state.cards)) {
    const c = state.cards[id];
    if (c && c.shownAdminToken) return true;
  }
  return false;
}

/** The browser shows its own generic prompt and ignores a page's text, so
 *  nothing about the token rides this event. */
function onSharedBeforeUnload(e) {
  if (!shownOnceTokenOnScreen()) return undefined;
  e.preventDefault();
  e.returnValue = '';
  return '';
}

const SHOWN_TOKEN_LEAVE_QUESTION =
  'A new admin code is on screen, and it can never be shown again. ' +
  'Copy it into your password manager first.';

/** Capture phase on the document, so it runs BEFORE the rail button's own
 *  navigate() listener and can stop it. Only a rail destination is asked
 *  about; every other click passes untouched. The question is the app's own
 *  dialog, which is asynchronous — so the click is ALWAYS stopped here, and
 *  a "Leave" performs the navigation it stopped. */
function onSharedRailClick(e) {
  if (!shownOnceTokenOnScreen()) return;
  const t = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('#rail [data-view]') : null;
  if (!t) return;
  const view = t.dataset && typeof t.dataset.view === 'string' ? t.dataset.view : '';
  e.preventDefault();
  e.stopImmediatePropagation();
  // RETURNED, never dropped (the confirm module's own rule): a caller that
  // wants to know the dialog settled can wait on it.
  return confirmThen({
    title: 'Leave with an admin code on screen?',
    message: SHOWN_TOKEN_LEAVE_QUESTION,
    confirmLabel: 'Leave',
    cancelLabel: 'Stay',
    tone: 'danger',
    onConfirm: () => { if (view) navigate(view); },
  });
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeunload', onSharedBeforeUnload);
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', onSharedRailClick, true);
}

// ── Lifecycle, shared by both hosts ──────────────────────────────────────
// Factored IN PLACE out of registerView('shared')'s onEnter and its
// teardown — same statements, same order, no behaviour moved.

function startShared(token, beforeFirstPaint) {
  state = freshState();
  myMountToken = token;
  if (typeof beforeFirstPaint === 'function') beforeFirstPaint();
  loadGate = createLoadingGate({
    onChange: () => { if (isCurrentMount(token)) render(token); },
  });
  loadGate.begin();
  render(token);
  loadAll(token).catch((err) => reportAsyncMountFailure(token, err));

  // Re-render on any cross-view write-gate change — this is what keeps a
  // Pull button's "busy" note live (e.g. an abandoned prior mount's pull
  // is still finishing server-side; see the file-header comment).
  unsubscribeWriteGate = onWriteGateChange(() => {
    if (isCurrentMount(token)) render(token);
  });
  // Reaudit minor 5: a "who sent" reading that turns 10 minutes old while the
  // page is open repaints it once (teamAgeTick), so "Nothing new to combine"
  // never outlives the reading it was said from.
  if (!unsubscribeAgeTicker) unsubscribeAgeTicker = subscribeAgeTicker({ onTick: (now) => teamAgeTick(now) });
}

function stopShared() {
  // Timer hygiene (load-bearing): an armed delay timer that survives
  // this teardown would paint a loader into whatever view comes next.
  if (loadGate) { loadGate.cancel(); loadGate = null; }
  if (unsubscribeWriteGate) { unsubscribeWriteGate(); unsubscribeWriteGate = null; }
  if (unsubscribeAgeTicker) { unsubscribeAgeTicker(); unsubscribeAgeTicker = null; }
  // Never leave a credential-holding overlay mounted behind the next
  // view — see the file-header comment above.
  closeSharedBrainWizardIfOpen();
  // Replace token (v3.99.2): a typed-but-unsent GitHub token must not sit in
  // memory after this mount. The unconditional backstop, as Sync has.
  if (state && state.cards) {
    for (const id of Object.keys(state.cards)) {
      const c = state.cards[id];
      if (c && c.tokenForm) c.tokenForm.token = '';
    }
  }
}

function ensureCard(id) {
  if (!state.cards[id]) {
    state.cards[id] = {
      acting: null,               // null | 'push' | 'pull' | 'synthesize' | 'unskip' | 'leave' | 'rotate' | 'revoke'
      message: null,
      error: false,
      pushConfirmOpen: false,
      synthesizeConfirmOpen: false,
      leaveConfirmOpen: false,
      cohort: null,                // null = not loaded | 'loading' | {members, selfFellowId, mirrorStats} | {error}

      // "Is the stored access token still good?" — see renderTokenCheck().
      // Never holds a token: only a verdict object {kind, message}.
      tokenChecking: false,
      tokenCheck: null,

      // Replace token (v3.99.2) — see renderReplaceToken(). `token` holds
      // keystrokes only until the submit reads them: cleared at that moment,
      // on Cancel, and in stopShared(); never written into markup.
      tokenForm: freshTokenForm(),

      // ── Admin controls (see the "Admin controls" section below) ────────
      // adminTokenProvisioned: a successful rotate makes the revoke
      // affordance appear WITHOUT re-reading GET /list. That is not a
      // convenience — it is the shown-once rule (CLAUDE.md v3.0.5: the
      // display "deliberately SKIPS the post-op list refresh … don't 'fix'
      // that by adding one"). In THIS architecture a refresh is worse than
      // in the shipping app's: loadConnections() can set state.listError,
      // and renderEnabled() then returns the error branch, which renders NO
      // CARDS AT ALL — the freshly-minted token would vanish from the
      // screen entirely. So the card learns "a token now exists" from this
      // local flag instead, and no refresh is issued.
      adminTokenProvisioned: false,
      // The one place a real admin token is ever held. Set only from the
      // rotate response, rendered only inside its own shown-once box,
      // cleared only when the admin explicitly presses Hide. Never written
      // to localStorage, a URL, or any other surface.
      shownAdminToken: null,
      rotateConfirmOpen: false,

      // ── Invite re-display (v3.0.5 §4.4) ───────────────────────────────
      // The invite token is NOT a credential — it is base64 of the
      // connection's own public metadata, deterministic, and designed to be
      // forwarded over Slack and email. It is held here purely so a
      // re-render redraws it instead of destroying it (same reason as
      // shownAdminToken, different reason for existing: that one is
      // shown-once because it is secret; this one is re-derivable at any
      // time and simply must not vanish mid-copy).
      inviteOpen: false,
      inviteToken: null,
      inviteLoading: false,
      inviteError: null,

      revokeOpen: false,
      revokeMembers: null,          // null = not loaded | 'loading' | {members, selfFellowId} | {error}
      revokeSelectedFellowId: null,
      revokeTyped: '',              // the typed confirmation — NOT a secret
      // BOOLEAN ONLY. The admin token itself lives in the password input in
      // the DOM and nowhere else; this records merely that something long
      // enough has been typed, so the unlock state survives a re-render.
      // runRevoke() re-reads the live input and refuses locally if it is
      // gone, so a stale `true` here can never produce a doomed request.
      revokeTokenPresent: false,
      revokeProgress: null,
      revokeOutcome: null,          // classifyRevokeOutcome() output
    };
  }
  return state.cards[id];
}

function findConnection(id) {
  return state.connections.find((c) => c.id === id) || null;
}

function mirrorDomainFor(conn) {
  return conn && typeof conn.shared_brain_slug === 'string' && conn.shared_brain_slug
    ? 'shared-' + conn.shared_brain_slug
    : null;
}

// The write-gate domain key(s) for one action on one connection — mirrors
// routes/sharedbrain.js's own registerWrite() calls exactly, so the
// client and server agree about what counts as busy (see the file-header
// comment). Push registers per CONTRIBUTING domain (routes/sharedbrain.js
// registers `d` for every domain in domainsToPush); Pull and Synthesize
// both register the local shared-<slug> mirror (routes/sharedbrain.js
// registers `shared-${slug}` for both — Synthesize's own in-code comment
// there explains why: a restart mid-run would strand the collective
// half-written with contributions already consumed). Always returns an
// array so every caller (acquire, release, the busy check) can treat
// Push and Pull/Synthesize identically without a branch of their own.
function domainsForAction(conn, action) {
  if (action === 'push') {
    return Array.isArray(conn && conn.local_domains) ? conn.local_domains.filter((d) => typeof d === 'string' && d) : [];
  }
  const mirror = mirrorDomainFor(conn);
  return mirror ? [mirror] : [];
}

registerView('shared', {
  // TEAM'S BRAIN has no sidebar (B-11): the place opens on the one list.
  noSidebar: true,
  onEnter(mountToken) {
    // The full-page host. Off the rail since v3.64.0, still registered and
    // still reachable — navigate('shared'), the onboarding door, and the
    // "Open Shared Brain" door on the domain page's section all land here,
    // and this is the ONLY place the install-level enable toggle and the
    // setup wizard's CTAs exist.
    hostCtx = SHELL_HOST;
    viewMounted = true;
    // Cache first (B-21): the kept list is put in place BEFORE startShared's
    // first paint, so a warm arrival's first frame is the last list, never
    // the skeleton (integration fix, 2026-12-02; e2e-navigation G4).
    startShared(mountToken, () => teamPrime(mountToken));
    teamOnEnter(mountToken);

    return () => {
      teamOnExit();
      viewMounted = false;
      stopShared();
    };
  },
});

// ── Loading ──────────────────────────────────────────────────────────────

async function loadAll(token) {
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  // Team's brain (B-21, T-S1): the flag and the list are asked TOGETHER, not
  // one after the other. A list asked while the flag is off answers 404,
  // which loadConnections already reads as "off" (state.enabled false, no
  // connections) — so the order of the two answers cannot matter.
  await Promise.all([loadFlag(token), loadConnections(token)]);
  if (!isCurrentMount(token)) return;
  if (!state.enabled) state.connections = [];
  if (!isCurrentMount(token)) return;
  settleGate(gate, () => {
    state.loading = false;
    render(token);
  });
}

async function loadFlag(token) {
  try {
    const res = await fetch('/api/sharedbrain/feature-flag');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.enabled = !!data.enabled;
    state.flagError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.enabled = false;
    state.flagError = plainError(err);
  }
}

// Deliberately does not render itself — every caller renders once it has
// finished whatever else it also needed (same convention as sync.js's
// loadStatus). GET /list stays cheap: no per-connection network follow-up
// happens here — see the file-header comment.
async function loadConnections(token) {
  try {
    const res = await fetch('/api/sharedbrain/list');
    if (res.status === 404) {
      // Flag flipped off between our flag-check and this call (another
      // tab, or a race) — fall back to the disabled state rather than
      // surfacing a confusing 404 as an error.
      if (isCurrentMount(token)) { state.enabled = false; state.connections = []; state.listError = null; }
      return;
    }
    const data = await res.json();
    if (!res.ok) throw errorFromResponse(res, data, 'Could not load Shared Brain connections.');
    if (!isCurrentMount(token)) return;
    const list = Array.isArray(data.connections) ? data.connections : [];
    const ids = new Set(list.map((c) => c.id));
    for (const id of Object.keys(state.cards)) if (!ids.has(id)) delete state.cards[id];
    for (const c of list) ensureCard(c.id);
    state.connections = list;
    state.listError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.listError = plainError(err);
  }
}

async function refreshConnections(token) {
  await loadConnections(token);
  if (isCurrentMount(token)) render(token);
}

// ── Render ───────────────────────────────────────────────────────────────

function render(token) {
  // Nothing to paint into: the shell is showing another view and this
  // module is not the domain page's section either. An in-flight SSE
  // action's `finally` reaches here in exactly that state — see the
  // `viewMounted` comment on the host seam above.
  if (!inSection() && !viewMounted) return;
  // ONE chokepoint, exactly as settings.js does it: ~30 call sites reach
  // this function and none of them should have to remember. wireListeners
  // is inside the wrapper because it runs against the markup this render
  // just wrote — moving it out would rebind against the previous DOM.
  preserveMainScroll(() => {
    // Section mode renders NO sidebar: the domain page owns it, and this
    // panel is one section inside that page's main column.
    if (!inSection()) renderSidebar(token);
    renderMain(token);
    wireListeners(token);
  });
  // Outside the wrapper on purpose: a host callback is not part of this
  // view's paint and must not be held inside its scroll/focus restore.
  notifyHost();
}

function renderSidebar(token) {
  // TEAM'S BRAIN HAS NO SIDEBAR (B-11, 2026-12-02): the view registers
  // `noSidebar`, so the column is out of the grid; it is emptied here so no
  // stale list stays in it for the next view's first frame.
  if (!inSection()) { setSidebar('', token); return; }
  let body;
  if (state.loading) {
    body = gatedLoader(loadGate, 'Loading…', 'sidebar-note');
  } else if (!state.enabled) {
    body = '<div class="sidebar-note">Not enabled in this copy of The Curator.</div>';
  } else if (state.connections.length === 0) {
    body = '<div class="sidebar-note">No Shared Brains connected yet.</div>';
  } else {
    body =
      '<div class="cur-eyebrow" style="margin-top:2px">YOUR SHARED BRAINS</div>' +
      '<div class="sb-conn-list">' +
      state.connections.map((c) => {
        const { pending } = pendingReading(c);
        const stateLabel = c.read_only ? 'read-only'
          : pending === null ? 'pending unknown'
          : (pending > 0 ? pending + ' pending' : 'up to date');
        return (
          '<div class="sb-conn-row">' +
            '<span class="sb-conn-dot' + (c.read_only ? ' sb-conn-dot-readonly' : '') + '"></span>' +
            '<span class="sb-conn-name">' + escapeHtml(c.label || '(unnamed)') + '</span>' +
            '<span class="sb-conn-state">' + escapeHtml(stateLabel) + '</span>' +
          '</div>'
        );
      }).join('') +
      '</div>';
  }

  // CUT, not relocated: "Cohorts this install writes to." labelled the list
  // directly beneath it, which either names the cohorts or says "Not enabled
  // on this install." — so the label restated what the list already showed.
  // Hiding 30 characters behind a click would be worse than either keeping
  // or deleting them. It also sat in `.sidebar-hint`, which AT THE TIME
  // painted --text-3 (4.27 dark / 4.14 light, under the 4.5 AA floor). That
  // half is now historical: shell.css paints both sidebar empty-state roles
  // --text-2, so the cut rests on the duplication reason alone. The three
  // `.sidebar-note` lines below are the functional empty states that fix
  // covers — measured 8.45 dark / 6.79 light against --surface-inset.
  setSidebar(
    '<div class="sidebar-title">Shared Brain<span class="sb-beta-pill">beta</span></div>' +
    body,
    token
  );
}

function renderMain(token) {
  // SECTION MODE: no view header (the domain page's own SHARED BRAIN
  // eyebrow names the block, and a block eyebrow carries no prose), no
  // install-wide CTAs, and the connection list LENSED to this one domain.
  if (inSection()) {
    hostSetMain(renderSharedTab(), token);
    return;
  }

  // TEAM'S BRAIN (2026-12-02): the list, or one Shared Brain's page.
  if (!inSection()) {
    hostSetMain(teamMainHtml(), token);
    return;
  }

  let body;
  if (state.loading) {
    body = gatedLoader(loadGate, 'Loading Shared Brain status…');
  } else if (state.flagError) {
    body = '<div class="settings-inline-error">Could not reach the Shared Brain feature flag: ' + escapeHtml(state.flagError) + '</div>' + errorDetailHtml(state.flagError);
  } else if (!state.enabled) {
    body = renderDisabled();
  } else {
    body = renderEnabled();
  }

  // RELOCATED, not cut: this is the only place the contribution model is
  // explained, and "Nothing else on your machine moves" is a privacy claim a
  // first-time reader needs once. It is not a warning and carries no cost or
  // irreversibility, so the fold is the right home for it.
  hostSetMain(
    renderViewHeader({
      eyebrow: 'your team’s brain',
      title: 'Shared Brain',
      info: explainerHtml('shared.page'),
      infoHtml: true,
    }) +
    body,
    token
  );
}

/**
 * ── THE OFF-STATE: ONE LINE, THEN THE ⓘ (v3.58.0) ─────────────────────────
 *
 * This card carried a 49-word `.settings-hint-text` doing a lede's job under a
 * title — the loose paragraph between a heading and its control that the text
 * rule exists to remove. What a reader needs before pressing the one button is
 * what pressing it DOES, which is thirteen words. The two reassurances it was
 * welded to — that enabling connects you to nothing, and that nothing leaves
 * this machine until you push — are an answer to "is this safe?", a question
 * about the MECHANISM, so they move under the mark rather than being cut. They
 * are not warnings, costs or outcomes, so the v3.16.1 never-fold list does not
 * reach them; the view header takes the same view of "Nothing else on your
 * machine moves" three functions above.
 */
function renderDisabled() {
  const why = explainerMark('sb-enable-info', 'shared.enable');
  return (
    '<div class="sb-enable-card">' +
      '<div class="sb-enable-title">Shared Brain is off in this copy of The Curator</div>' +
      '<p class="settings-hint-text">Unlocks this view, so you can join a group or set one up. ' +
      why.btn + '</p>' +
      why.panel +
      (state.enableError ? '<div class="settings-inline-error">' + escapeHtml(state.enableError) + '</div>' + errorDetailHtml(state.enableError) : '') +
      '<button type="button" class="btn btn-primary" id="btn-sb-enable"' + (state.enabling ? ' disabled' : '') + '>' +
        (state.enabling ? 'Enabling…' : 'Enable Shared Brain (beta)') +
      '</button>' +
    '</div>'
  );
}

function renderEnabled() {
  if (state.listError) {
    return (
      '<div class="settings-inline-error">Could not load your Shared Brain connections: ' + escapeHtml(state.listError) + '</div>' + errorDetailHtml(state.listError) +
      '<button type="button" class="btn btn-secondary" id="btn-sb-retry-list" style="margin-top:10px">Try again</button>'
    );
  }
  if (state.connections.length === 0) {
    // ── ONE PRIMARY, AND WHICH ONE IS AN ARGUMENT, NOT A COIN TOSS ────────
    // Both of these were `btn-primary` after v3.54.0's re-tiering, which the
    // taxonomy (the comment above `.btn` in shell.css) does not allow: at most
    // one primary per card, row or panel. Neither COMMITS anything — both open
    // the same wizard at different steps — so by the taxonomy they are both
    // tier 2, and the house precedent for a pair of routes is the Sync view's
    // decision panels, which mark ONE recommended route primary.
    //
    // Join is the primary because it is the one with a PRECONDITION already
    // satisfied: a user reading this card either holds an invite token or does
    // not, and the one who does is here to paste it. "Set up a new Shared
    // Brain" is the branch a user takes deliberately, having decided to run a
    // cohort; it does not need to be the inviting thing on the screen.
    //
    // The descriptions are renderDesc, not a private `.sb-cta-desc` at 12px:
    // every peer description in the app (`.tx-desc`, `.settings-job-lede`,
    // `.empty-body`) is 13px, and the 4px step between a 16px title and a 12px
    // line is what made these cards read as oversized — not the title, which
    // is `--type-h3`, the same size every block title takes.
    return (
      '<div class="sb-cta-row">' +
        '<div class="sb-cta-card">' +
          '<div class="sb-cta-content">' +
            '<h4 class="sb-cta-title">' + icon('users', 16) + ' I have an invite code</h4>' +
            renderDescription('From my group, team, or research group.') +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="btn-sb-join">Join →</button>' +
        '</div>' +
        '<div class="sb-cta-card">' +
          '<div class="sb-cta-content">' +
            '<h4 class="sb-cta-title">' + icon('sparkles', 16) + ' I’m starting a new Shared Brain</h4>' +
            renderDescription('Set one up for my group or team.') +
          '</div>' +
          '<button type="button" class="btn btn-secondary" id="btn-sb-create">Set up →</button>' +
        '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="sb-cards">' + state.connections.map(renderCard).join('') + '</div>' +
    '<div class="sb-add-more">' +
      '<button type="button" class="btn btn-secondary" id="btn-sb-join-2">+ Join another</button>' +
      '<button type="button" class="btn btn-secondary" id="btn-sb-create-2">+ Set up another</button>' +
    '</div>'
  );
}




// v3.72.1 (F12): the app-wide ladder (shared/age.js formatAge — weeks after
// 7 days, months after 5 weeks), not a hand-tuned second one that said
// "12 days ago" where every other monitor says "1 week ago". The word and
// the freshness dot beside it now come from the same module.
function formatRelativeTime(iso, neverLabel) {
  if (!iso) return neverLabel;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return neverLabel;
  const words = formatAge(Math.max(0, Math.round((Date.now() - t) / 1000)));
  return words === null ? neverLabel : words;
}

/** The attributes that let the shared ticker keep an age live ('' when the
 *  time is not a real one — a "never" does not tick). */
function ageTickAttrs(iso) {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isFinite(t) ? ' data-age-at="' + escapeHtml(String(iso)) + '" data-age-text' : '';
}


// ── The section's parts (v3.65.3) ────────────────────────────────────────

/** What the host knows about one domain: its RECORDED identity slot (v3.76.0,
 *  1-based) and page count, or null / null when the host did not say (the
 *  full view, a suite). Total. */
function sectionDomainFacts(slug) {
  const fn = hostCtx && typeof hostCtx.describeDomain === 'function' ? hostCtx.describeDomain : null;
  let facts = null;
  if (fn && slug) { try { facts = fn(slug); } catch { facts = null; } }
  const slot = facts && Number.isInteger(facts.slot) ? facts.slot : null;
  // v4.7.0: the display name, when the host gives one (the slug otherwise).
  const name = facts && typeof facts.name === 'string' && facts.name ? facts.name : (slug || '');
  let pages = facts && Number.isFinite(facts.pages) ? facts.pages : null;
  // v3.72.1 (F7): a count this section re-read after its own pull beats the
  // host's list until the host re-mounts us (mountSharedSection clears it).
  const fresh = state.freshPages && slug ? state.freshPages[slug] : undefined;
  if (Number.isFinite(fresh)) pages = fresh;
  return { slot, pages, name };
}




/** v3.72.1 (F10/F13): the pending reading. `pending_pages: null` = could not
 *  be counted — "unknown", never "up to date". `pending_retry_pages` is a
 *  SUBSET of the pending pages, so it is worded "of which", never added. */
function pendingReading(conn) {
  const pending = conn && typeof conn.pending_pages === 'number' && Number.isFinite(conn.pending_pages) ? conn.pending_pages : null;
  const retry = conn && typeof conn.pending_retry_pages === 'number' && Number.isFinite(conn.pending_retry_pages)
    ? Math.min(conn.pending_retry_pages, pending === null ? 0 : pending) : 0;
  return { pending, retry };
}

/**
 * v4.1.2 (integration, F3 follow-up): what Leave loses, said on the confirm
 * itself, never behind anything. Leave removes this computer's connection
 * record, so (a) a contributor's pages not yet pushed are never sent by it,
 * and (b) an admin's admin token goes with it — and an admin token can only
 * be added when a Shared Brain is created (routes/sharedbrain.js POST /save
 * refuses `no_admin_token`), so rejoining with an invite does not bring it
 * back. Read-only members push nothing; a known zero pending says nothing.
 * Returns escaped text ('' when there is nothing to add). Pure.
 */
export function leaveConsequences(conn) {
  const parts = [];
  const readOnly = !!(conn && conn.read_only === true);
  if (!readOnly) {
    const { pending } = pendingReading(conn);
    if (pending === null) parts.push('Pages you have not sent stay unsent: send them first if they belong in the Shared Brain.');
    else if (pending > 0) parts.push(pending + (pending === 1 ? ' page' : ' pages') + ' not yet sent stay' + (pending === 1 ? 's' : '') + ' unsent: send them first if they belong in the Shared Brain.');
  }
  if (conn && conn.has_admin_token === true) {
    parts.push('You are this Shared Brain\u2019s admin: your admin code is removed from this computer with the connection, ' +
      'and rejoining with an invite does not bring it back, so you could no longer revoke members or rotate the admin code from here.');
  }
  return parts.length ? ' ' + escapeHtml(parts.join(' ')) : '';
}

/** The repository cell — a link only for a real GitHub repo; local/other
 *  storage types show a plain (non-clickable) label. ONE function for both
 *  hosts (v3.65.3): renderCard calls it too. */
function sectionRepoCell(conn) {
  if (conn.storage_type === 'github' && conn.github_repo_owner && conn.github_repo_name) {
    const label = conn.github_repo_owner + '/' + conn.github_repo_name;
    return '<a class="sb-card-repo mono" href="' + escapeHtml('https://github.com/' + label) +
      '" target="_blank" rel="noopener">' + escapeHtml(label) + '</a>';
  }
  const label = conn.storage_type === 'github'
    ? conn.github_repo_owner + '/' + conn.github_repo_name
    : conn.storage_type === 'local' ? 'local: ' + (conn.local_storage_path || '') : (conn.storage_type || 'unknown storage');
  return '<span class="sb-card-repo mono">' + escapeHtml(label) + '</span>';
}



// v3.71.1: the one sentence the token-check ⓘ used to carry that is a
// CONSEQUENCE, not an explanation — so it renders on the page, unfolded.
const TOKEN_EXPIRY_NOTE = 'When the GitHub token expires, Send and Get updates stop working, and GitHub sends no warning.';

// ═══════════════════════════════════════════════════════════════════════
// THE DOMAIN PAGE'S SHARED BRAIN TAB (v4.7.0, CONTRACT-sharedbrain-v470)
// ═══════════════════════════════════════════════════════════════════════
//
// What the section draws, for ONE domain, from the shared kit: an identity
// row, ONE status sentence, the "Next steps" checklist for a new brain, then
// one kit Row per task — What leaves this computer · Send · Get updates ·
// Skipped pages · Access token · Leave — each with its confirm and its
// outcome under it. Pro adds the figure strip, the members table and the
// admin's tools (P5-D7). The words and decisions are
// views/shared-brain/model.js's; the markup is views/shared-brain/page.js's.
//
// REPLACES the v3.64–v4.6 section body (renderSection, renderSectionConnection,
// renderMirrorStrip, renderSectionEmpty, renderSectionDoor, sectionFoldRow,
// sectionAgeLine, sectionPushedLine, tokenVerdictLoud, TOKEN_CHECK_READING):
// the monitor block, the seven folds and the "fellow 3f9a…" Leave reading are
// gone. The FULL VIEW (registerView('shared'), renderEnabled/renderCard) is
// unchanged and still reachable from Pro's "Open the Shared Brain page".
//
// JOIN AND START ARE HERE NOW (P5-D8). The empty tab's Join with an invite…
// opens the wizard IN PLACE, and when the install flag is off the SAME press
// turns it on first (openSharedBrainFlow). That reverses D-G's "the section
// renders no enable control": the install-level toggle is still not drawn
// here — the press that asks to join is the consent to turn it on.
//
// NEVER-HIDE: every confirm, every outcome, the pages waiting and their price,
// skipped pages, the token's verdict, a write already running, Leave's
// consequences, the shown-once admin token, a revoke's outcome and the invite
// error are drawn in BOTH modes. An admin confirm or result opened in Pro is
// PINNED into Simple while it is open, running or has something to say, so
// switching Pro off never hides one (scripts/test-shared-brain-behaviour.js).

const SB_INVITED_KEY = 'curator-sb-invite-step:';
/** The checklist's "Invite your group" mark, per connection, this computer only. */
function invitedOnThisComputer(id) {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(SB_INVITED_KEY + id) === '1'; } catch { return false; }
}
function markInvited(id) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SB_INVITED_KEY + id, '1'); } catch { /* per-device convenience only */ }
}

/** A domain's display name (the slug when the host gives none). */
function sbName(slug) { return sectionDomainFacts(slug).name || slug; }

/** Display "cohort" as "group" in text the server or an older sentence wrote. */
function groupWords(text) {
  return String(text == null ? '' : text)
    .replace(/\bcohorts\b/g, 'groups').replace(/\bCohorts\b/g, 'Groups')
    .replace(/\bcohort\b/g, 'group').replace(/\bCohort\b/g, 'Group')
    // The server's wire sentences keep their old openings (this view parses
    // them); the person only ever reads the glossary words.
    .replace(/\bPull complete:/g, 'Updates received:').replace(/\bPush complete:\s*/g, '')
    .replace(/\bSynthesis complete:/g, 'Combined:');
}

// ── Focus: a press never leaves focus on <body> ─────────────────────────
// Every button on the tab carries `data-sb-key` ("<connId>:<what>"). The key
// of the focused button is read before a paint replaces the host, and focus
// goes back to the button with that key after it (or to the key a press asked
// for). A paint that did not take focus from this tab never moves it.
let sbFocusKey = null;
let sbFocusWant = null;
function sbKey(connId, what) { return String(connId || '') + ':' + what; }
function activeSbKey() {
  if (typeof document === 'undefined' || !hostCtx.el) return null;
  const a = document.activeElement;
  if (!a || a === document.body || typeof hostCtx.el.contains !== 'function' || !hostCtx.el.contains(a)) return null;
  return typeof a.getAttribute === 'function' ? a.getAttribute('data-sb-key') : null;
}
function restoreSbFocus() {
  // `sbFocusWant` may be a list of keys, tried in order (the first one drawn).
  const wants = [].concat(sbFocusWant || [], sbFocusKey || []).filter((k) => typeof k === 'string' && k);
  sbFocusWant = null;
  sbFocusKey = null;
  if (!wants.length || typeof document === 'undefined' || !hostCtx.el) return;
  const a = document.activeElement;
  // Focus is already on a control (preserveMainScroll's id restore, or the
  // user moved on): never take it.
  if (a && a !== document.body && a !== document.documentElement) return;
  const q = (sel) => { try { return hostCtx.el.querySelector(sel); } catch { return null; } };
  const esc = (v) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, ''));
  let el = null;
  for (const k of wants) { el = q('[data-sb-key="' + esc(k) + '"]'); if (el) break; }
  const want = wants[0];
  const conn = want.slice(0, want.lastIndexOf(':'));
  el = el
    || (conn ? q('.sb-card[data-conn-id="' + esc(conn) + '"] .kit-row-act') : null)
    || q('#sbp-join') || q('.kit-row-act')
    || document.getElementById('dmt-tab-shared');
  if (el && typeof el.focus === 'function') { try { el.focus(); } catch { /* not focusable */ } }
}

/** Is the tab on screen (its panel not hidden)? A Pro read that calls GitHub
 *  (the members) waits for it. */
function sbPanelShown() {
  const el = hostCtx.el;
  if (!el || typeof el.closest !== 'function') return false;
  return !el.closest('[hidden]');
}

/** GET /api/sharedbrain/estimate for one connection, once per pending count
 *  (local and free: no network, no LLM — src/brain/sharedbrain-estimate.js). */
function sbEstimate(conn) {
  const { pending } = pendingReading(conn);
  const key = pending === null ? 0 : pending;
  const st = state;
  const cur = st.estimates[conn.id];
  if (cur && cur.key === key) return cur.value;
  st.estimates[conn.id] = { key, value: 'loading' };
  const token = myMountToken;
  Promise.resolve().then(() => fetch('/api/sharedbrain/estimate?pages=' + encodeURIComponent(String(key))))
    .then((res) => res.json().catch(() => ({})).then((body) => ({ res, body })))
    .then(({ res, body }) => {
      if (st !== state || !st.estimates[conn.id] || st.estimates[conn.id].key !== key) return;
      st.estimates[conn.id] = { key, value: res.ok ? body : { error: plainError(errorFromResponse(res, body, 'Could not price a send.')) } };
      if (isCurrentMount(token) && inSection()) render(token);
    })
    .catch((err) => {
      if (st !== state || !st.estimates[conn.id] || st.estimates[conn.id].key !== key) return;
      st.estimates[conn.id] = { key, value: { error: plainError(err) } };
      if (isCurrentMount(token) && inSection()) render(token);
    });
  return 'loading';
}

/** Pro reads the members (GET /:id/members — one GitHub read) once the tab is
 *  on screen; Simple never does. */
function sbEnsureCohort(conn, card) {
  if (!isPro() || card.cohort !== null || !sbPanelShown()) return;
  const token = myMountToken;
  Promise.resolve().then(() => {
    if (isCurrentMount(token) && inSection() && card.cohort === null) loadCohortDetails(token, conn.id).catch(reportAsyncActionFailure);
  });
}

/** The domain page calls this after each paint while the Shared Brain tab is
 *  the one shown: Pro's members are read then, never for a hidden tab. */
export function sharedSectionShown() {
  if (!inSection() || state.loading || !isPro()) return;
  const lens = sharedLensFor(state.connections, sectionDomain());
  for (const c of lens.contributing.concat(lens.mirrors)) sbEnsureCohort(c, ensureCard(c.id));
}

/** Which row an outcome belongs under (card.lastAction → the row's key). */
const SB_OUTCOME_ROW = Object.freeze({
  push: 'send', pull: 'pull', unskip: 'skipped', leave: 'leave', 'token-check': 'token',
  synthesize: 'synth', rotate: 'rotate', invite: 'invite',
});
const SB_OUTCOME_TITLE = Object.freeze({
  push: ['Sent.', 'Send did not finish.'],
  pull: ['Updates received.', 'Get updates did not finish.'],
  synthesize: ['Combined.', 'Combine did not finish.'],
  unskip: ['Skipped pages re-queued.', 'Could not re-queue the skipped pages.'],
  leave: ['Left.', 'Could not leave.'],
  rotate: ['Admin code rotated.', 'The admin code was not rotated.'],
  invite: ['Done.', 'Could not copy the invite code.'],
});

/**
 * How many pages a push's final frame says were SENT, or null when it does
 * not say. The route's own `done` carries `results` (one per domain); an
 * older single-domain frame carries `pushed`.
 */
function sbPushedCount(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (Array.isArray(payload.results)) {
    let n = 0;
    for (const r of payload.results) if (r && r.ok !== false && typeof r.pushed === 'number' && Number.isFinite(r.pushed)) n += r.pushed;
    return n;
  }
  return typeof payload.pushed === 'number' && Number.isFinite(payload.pushed) ? payload.pushed : null;
}

/** The card's last message as a kit notice (or a working line while running). */
function sbOutcomeHtml(card) {
  if (!card.message) return '';
  const text = groupWords(card.message);
  if (card.acting) {
    return '<p class="sbp-quiet sbp-working" role="status">' + statusChip('working') + ' ' + escapeHtml(text) + '</p>';
  }
  const titles = SB_OUTCOME_TITLE[card.lastAction] || ['Done.', 'That did not finish.'];
  let title = card.error ? titles[1] : titles[0];
  let tone = card.error ? 'error' : 'info';
  // A push that finished but SENT nothing is never "Sent." (fix round, M1):
  // every page failed (they retry next time), or nothing had changed.
  // A push in which a whole DOMAIN failed says so in its title, attention-
  // toned, whatever the other domains sent (final round, N4).
  const domainsFailed = !card.error && card.lastAction === 'push' && typeof card.pushDomainsFailed === 'number' ? card.pushDomainsFailed : 0;
  if (domainsFailed > 0) {
    const dw = domainsFailed + ' domain' + (domainsFailed === 1 ? '' : 's') + ' failed.';
    title = card.pushedCount > 0 ? 'Sent, but ' + dw : 'Nothing was sent: ' + dw;
    tone = 'attention';
  } else if (!card.error && card.lastAction === 'push' && card.pushedCount === 0) {
    const failed = typeof card.pushSkipped === 'number' && card.pushSkipped > 0;
    title = failed ? 'Nothing was sent.' : 'Nothing new to send.';
    tone = failed ? 'attention' : 'info';
  }
  // The line never repeats the title ("Admin token rotated. Admin token
  // rotated. …" — minor 7).
  let line = text;
  if (line.startsWith(title)) line = line.slice(title.length).trim();
  return notice({ tone, title, line })
    + (card.error ? errorDetailHtml(card.message) : '');
}

/** One action, as kit-row attrs: data-sb-action + its focus key, and
 *  aria-disabled (focus stays on it) while it cannot run. */
function sbAct(connId, action, disabled) {
  const a = { 'data-sb-action': action, 'data-sb-key': sbKey(connId, action) };
  if (disabled) a['aria-disabled'] = 'true';
  return a;
}

function sbConfirm(connId, o) {
  return SBP.confirmHtml({
    question: o.question, line: o.line, extraHtml: o.extraHtml || '', danger: !!o.danger,
    go: { label: o.go, attrs: sbAct(connId, o.goAction, o.busy) },
    cancel: { label: 'Cancel', attrs: sbAct(connId, o.cancelAction, false) },
  });
}

/** The rotate confirm (proof of possession: the CURRENT token, typed into a
 *  password field the existing onRotateAdminToken reads by id). */
function sbRotateConfirm(conn, card, busy) {
  const id = String(conn.id || '');
  return sbConfirm(id, {
    question: 'Rotate the admin code?',
    line: 'The current admin code stops working at once, everywhere you stored it. The new one is shown once — have your password manager open.',
    extraHtml: '<input type="password" class="sbp-input" id="sb-rotate-token-' + escapeHtml(id) + '" data-sb-secret aria-label="The current admin code" '
      + 'placeholder="sbat_… (the current admin code)" autocomplete="off" spellcheck="false">'
      + '<p class="sbp-quiet">Read it from your password manager. A lost admin code can’t be reissued for this connection.</p>',
    go: card.acting === 'rotate' ? 'Rotating…' : 'Rotate admin code', goAction: 'rotate-confirm', cancelAction: 'rotate-cancel', busy,
  });
}

/** The invite helper's caution (a pre-v3.0.5 connection derives its token
 *  with the default terms): a warning, so it is drawn in both modes. */
function sbInviteCaution(conn, card) {
  return inviteAffordance(conn, card).cautionTerms
    ? notice({ tone: 'attention', title: 'This invite uses the default terms.', line: 'This connection was set up before the terms were recorded, so the code says contributors keep copyright. If this brain runs on the organisation-owns terms, share your original code instead.' })
    : '';
}

/** Simple's rows: the admin's Run synthesis and Invite someone right after
 *  Send (the order the checklist walks), any other admin item pinned open (a
 *  rotate) at the end. */
function sbSimpleRows(rows, adminItems) {
  const routine = adminItems.filter((x) => x.key === 'synth' || x.key === 'invite');
  const rest = adminItems.filter((x) => x.key !== 'synth' && x.key !== 'invite');
  const at = rows.findIndex((x) => x.key === 'send');
  const out = rows.slice();
  out.splice(at < 0 ? 0 : at + 1, 0, ...routine);
  return out.concat(rest);
}

/** One connection's block model. `kind` 'contributing' | 'mirror'. */
function sbBlock(conn, kind, pro) {
  const card = ensureCard(conn.id);
  const id = conn.id;
  const busy = !!card.acting;
  const readOnly = conn.read_only === true;
  const onMirror = kind === 'mirror';
  const mirror = mirrorDomainFor(conn);
  const mirrorPages = mirror ? sectionDomainFacts(mirror).pages : null;
  const role = SBM.roleOf(conn);
  const isAdmin = role === 'admin';
  const pushBusyDomain = !busy && !readOnly ? domainsForAction(conn, 'push').find((d) => isDomainWriteBusy(d)) : null;
  const mirrorBusy = !busy && !!mirror && isDomainWriteBusy(mirror);
  const { pending } = pendingReading(conn);
  const skips = Array.isArray(conn.permanent_skip) ? conn.permanent_skip.filter((p) => typeof p === 'string') : [];
  const est = (!readOnly || isAdmin) ? sbEstimate(conn) : null;
  const dotSlug = onMirror ? sectionDomain() : (mirror || '');
  const aff = adminAffordances(conn, card);
  const github = tokenCheckApplies(conn);

  const notices = [];
  const blocked = [];
  if (pushBusyDomain) blocked.push(pushBusyDomain);
  if (mirrorBusy) blocked.push(mirror);
  if (blocked.length) {
    notices.push(notice({ tone: 'attention', title: 'Another write is already running.',
      line: 'It is writing ' + SBM.listWords(blocked) + '. Send and Get updates come back on their own when it finishes.' }));
  }
  const verdict = card.tokenCheck;
  // v4.11.2 (A6): a token that can read but not send says so, in both modes.
  if (verdict && verdict.kind === 'read-only') {
    notices.push(notice({ tone: 'error', title: 'The stored GitHub token can read but not send.', line: groupWords(verdict.message) }));
  }
  if (verdict && (verdict.kind === 'rejected' || verdict.kind === 'unreachable')) {
    notices.push(notice({ tone: verdict.kind === 'rejected' ? 'error' : 'attention',
      title: verdict.kind === 'rejected' ? 'GitHub rejected the stored GitHub token.' : 'The GitHub token check could not run.',
      line: groupWords(verdict.message) }) + renderErrorDetail(verdict.detail, verdict.code));
  }

  // ── The rows (Simple; Pro draws the same) ────────────────────────────
  const rows = [];
  const drawn = new Set();
  const under = (key) => (card.message && SB_OUTCOME_ROW[card.lastAction] === key ? sbOutcomeHtml(card) : '');
  if (!onMirror && !readOnly) {
    const w = SBM.whatLeaves(conn, sbName);
    rows.push({ key: 'leaves', title: w.title, meta: w.meta, lineHtml: escapeHtml(w.line), neverPro: true });
    const sr = SBM.sendRow(conn, est, card.acting);
    rows.push({
      key: 'send', title: sr.title, meta: sr.meta,
      status: pending > 0 ? statusChip('needs-you', { count: pending, label: 'to send' }) : '',
      lineHtml: pending > 0 || pending === null ? escapeHtml(SBM.pushCostLine(est, pending)) : '',
      neverPro: true,
      // Nothing waiting (a counted 0): Send cannot run (fix round, minor 1).
      action: { label: sr.action, attrs: sbAct(id, 'push-open', busy || !!pushBusyDomain || pending === 0) },
      underHtml: (card.pushConfirmOpen
        ? sbConfirm(id, { ...SBM.pushConfirmWords({ conn, estimate: est, nameOf: sbName }), go: 'Send', goAction: 'push-confirm', cancelAction: 'push-cancel', busy: busy || !!pushBusyDomain })
        : '') + under('send'),
    });
    drawn.add('send');
  }
  const pr = SBM.pullRow(conn, mirror, mirrorPages, card.acting);
  rows.push({ key: 'pull', title: pr.title, meta: pr.meta, action: { label: pr.action, attrs: sbAct(id, 'pull', busy || mirrorBusy) }, underHtml: under('pull') });
  drawn.add('pull');
  const sk = SBM.skippedRow(skips);
  if (sk) {
    rows.push({ key: 'skipped', title: sk.title, meta: sk.meta, status: statusChip('needs-you'),
      action: { label: card.acting === 'unskip' ? 'Re-queuing…' : sk.action, attrs: sbAct(id, 'unskip', busy) }, underHtml: under('skipped') });
    drawn.add('skipped');
  }
  if (github) {
    const tr = SBM.tokenRow(verdict, card.tokenChecking);
    const verdictLine = verdict && (verdict.kind === 'ok' || verdict.kind === 'unknown') ? ' ' + escapeHtml(groupWords(verdict.message)) : '';
    const why = explainerMark('sb-tab-token-info-' + id, 'shared.token-check');
    rows.push({
      key: 'token', title: tr.title, meta: tr.meta,
      status: verdict && verdict.kind === 'rejected' ? statusChip('error') : (verdict && verdict.kind === 'ok' ? statusChip('ready') : ''),
      action: { label: tr.action, attrs: sbAct(id, 'token-check', !!card.tokenChecking) },
      lineHtml: escapeHtml(TOKEN_EXPIRY_NOTE) + verdictLine + ' ' + why.btn,
      neverPro: true,
      underHtml: why.panel + renderReplaceToken(conn, card, false)
        + (sbTokenPanelOpen(conn, card) ? '' : '<div class="sbp-acts">' + SBP.btn('Replace GitHub token', sbAct(id, 'token-replace-open', false)) + '</div>'),
    });
    drawn.add('token');
  }
  const lr = SBM.leaveRow();
  rows.push({
    key: 'leave', title: lr.title, meta: lr.meta, action: { label: lr.action, attrs: sbAct(id, 'leave-open', busy) },
    underHtml: (card.leaveConfirmOpen
      ? sbConfirm(id, {
        question: 'Leave ' + (conn.label || 'this Shared Brain') + '?',
        line: SBM.leaveConfirmWords(mirror),
        extraHtml: leaveConsequences(conn) ? '<p class="sbp-line sbp-strong">' + leaveConsequences(conn).trim() + '</p>' : '',
        go: card.acting === 'leave' ? 'Leaving…' : 'Leave', goAction: 'leave-confirm', cancelAction: 'leave-cancel', busy, danger: true,
      })
      : '') + under('leave'),
  });
  drawn.add('leave');

  // ── The admin's tools: Pro's card; PINNED into Simple while one is open,
  //    running or has something to say (never-hide). ──────────────────────
  const adminItems = [];
  if (isAdmin && !readOnly && !onMirror) {
    // Owner decision (2026-11-29): Run synthesis is the admin's routine task,
    // so it is a row in BOTH modes (Pro: in the Admin card; Simple: among the
    // rows, after Send), with its confirm, its per-pair price and every
    // outcome. The checklist's step 3 opens this SAME confirm.
    {
      adminItems.push({
        key: 'synth', title: 'Combine',
        meta: SBM.lastSynthesisMeta(conn),
        lineHtml: escapeHtml(SBM.synthCostWords(est)),
        action: { label: card.acting === 'synthesize' ? 'Combining…' : 'Combine…', attrs: sbAct(id, 'synthesize-open', busy || mirrorBusy) },
        underHtml: (card.synthesizeConfirmOpen
          ? sbConfirm(id, { question: 'Combine the new sends now?', line: 'It merges every pending send into the shared wiki. ' + SBM.synthCostWords(est) + ' Nothing has been written yet.',
            go: 'Combine', goAction: 'synthesize-confirm', cancelAction: 'synthesize-cancel', busy: busy || mirrorBusy })
          : '') + under('synth'),
      });
      drawn.add('synth');
    }
    // Owner decision (2026-11-30): inviting stays in Simple. "Invite someone"
    // is a permanent row in BOTH modes (Pro: in the Admin card; Simple: after
    // Run synthesis), and it opens the ONE invite helper, drawn under this
    // row whichever button opened it (the row's or the checklist's step 2).
    // The invite token is always viewable and copyable there; the ADMIN
    // token never is.
    const invite = inviteAffordance(conn, card);
    if (invite.show) {
      const ir = SBM.inviteRow();
      const helperErr = card.inviteError && !card.inviteHelperOpen
        ? notice({ tone: 'error', title: 'The invite code could not be made.', line: groupWords(card.inviteError) }) + errorDetailHtml(card.inviteError)
        : '';
      adminItems.push({
        key: 'invite', title: ir.title, meta: ir.meta,
        action: { label: ir.action, attrs: { 'data-sb-act': 'invite-helper', 'data-sb-key': sbKey(id, 'invite-row'), ...(card.inviteHelperOpen ? { 'aria-expanded': 'true' } : { 'aria-expanded': 'false' }) } },
        underHtml: (card.inviteHelperOpen
          ? SBP.inviteHelperHtml(SBM.inviteHelp(conn), {
            connId: id, inviteToken: card.inviteToken, inviteLoading: !!card.inviteLoading,
            inviteError: card.inviteError ? groupWords(card.inviteError) : '', inviteDetailHtml: card.inviteError ? errorDetailHtml(card.inviteError) : '',
            cautionHtml: sbInviteCaution(conn, card),
            keyCopy: sbKey(id, 'helper-copy'), keyClose: sbKey(id, 'helper-close'),
          })
          : helperErr) + under('invite'),
      });
      drawn.add('invite');
    }
    const rotOpen = card.rotateConfirmOpen || card.acting === 'rotate' || (card.message && card.lastAction === 'rotate');
    if (aff.showRotate && (pro || rotOpen)) {
      adminItems.push({
        key: 'rotate', title: 'Admin code', meta: 'Authorises removing a member. Rotate it if it leaked.',
        action: { label: 'Rotate admin code…', attrs: sbAct(id, 'rotate-open', busy || !!card.rotateConfirmOpen) },
        underHtml: (card.rotateConfirmOpen ? sbRotateConfirm(conn, card, busy) : '') + under('rotate'),
      });
      drawn.add('rotate');
    }
  }
  // An outcome whose row this mode does not draw goes to the top: never hidden.
  if (card.message && !drawn.has(SB_OUTCOME_ROW[card.lastAction])) notices.push(sbOutcomeHtml(card));
  // (The invite error is drawn by the Invite someone row — in the helper, or
  // under the row when the helper is closed — whenever an invite can be made;
  // the old fallback for "no invite row drawn" is gone with Pro's own row.)

  // ── The revoke panel and its outcome ────────────────────────────────
  const revokeOpen = aff.showRevoke && card.revokeOpen;
  const revokePanel = revokeOpen
    ? '<section class="sbp-frame" aria-label="Remove a member">'
      + '<header class="sbp-card-head"><h3 class="sbp-h">Remove a member — irreversible</h3>'
        + SBP.btn('Close', sbAct(id, 'revoke-close', card.acting === 'revoke'), 'ghost') + '</header>'
      + '<p class="sbp-quiet">GDPR Article 17: erases this member’s submissions and every shared page carrying them, then rebuilds the shared wiki from everyone else. It cannot be undone.</p>'
      + renderRevokePanel(conn, card, busy, mirrorBusy, {
        // A member by name; Pro adds the short id, Simple says none (minor 3).
        whoOf: (mem) => (typeof mem.display_name === 'string' && mem.display_name.trim() ? mem.display_name.trim() : 'Unnamed member')
          + (pro && typeof mem.short_id === 'string' && mem.short_id ? ' (' + mem.short_id + '…)' : ''),
      }) + '</section>'
    : '';

  // The invite step's mark (this computer): Copy invite token sets it; a
  // group of more than one, once Pro has read it, is remembered the same way,
  // so Simple and Pro always agree (fix round, minor 5).
  const groupSize = card.cohort && Array.isArray(card.cohort.members) ? card.cohort.members.length : 0;
  if (isAdmin && groupSize > 1 && !invitedOnThisComputer(id)) markInvited(id);
  const checklist = onMirror ? null : SBM.nextSteps({
    conn, pro, mirrorPages,
    invited: invitedOnThisComputer(id),
  });
  const b = {
    id, kind,
    name: conn.label || '(unnamed)',
    dotClass: identitySlotClass(sectionDomainFacts(dotSlug).slot),
    roleWords: SBM.ROLE_WORDS[role],
    toSend: onMirror || readOnly ? 0 : pending,
    readOnly, onMirror,
    repo: SBM.repoOf(conn),
    sentence: SBM.statusSentence({ conn, mirrorPages, onMirror }),
    shownTokenHtml: card.shownAdminToken ? SBP.shownTokenHtml({ value: card.shownAdminToken, brain: conn.label, keyCopy: sbKey(id, 'token-copy'), keyHide: sbKey(id, 'token-hide') }) : '',
    revokeOutcomeHtml: card.revokeOutcome ? renderRevokeOutcomeHtml(card.revokeOutcome) : '',
    notices,
    // The checklist's buttons cannot run while this connection is busy (or
    // its domains are), the same as their rows' (aria-disabled: focus stays).
    steps: checklist ? checklist.map((s) => (s.action ? { ...s, action: { label: s.action.label, attrs: {
      ...s.action.attrs, 'data-sb-key': sbKey(id, 'step-' + s.key),
      ...(((busy && s.key !== 'invite') || (s.key === 'send' && pushBusyDomain) || ((s.key === 'pull' || s.key === 'synth') && mirrorBusy)) ? { 'aria-disabled': 'true' } : {}),
    } } } : s)) : null,
    rows: pro ? rows : sbSimpleRows(rows, adminItems),
    adminSimpleLine: isAdmin && !onMirror ? SBM.ADMIN_SIMPLE_LINE : '',
  };
  if (!pro) {
    // A revoke opened in Pro stays on screen with Pro off (its typed confirm
    // and its outcome are never-hide).
    if (revokePanel) b.notices.push(revokePanel);
    return b;
  }
  sbEnsureCohort(conn, card);
  const c = card.cohort;
  const members = c && typeof c === 'object' && Array.isArray(c.members) ? c.members : null;
  b.pro = {
    tilesHtml: SBP.tilesHtml(SBM.figureTiles({ conn, cohort: c, mirrorPages }), 'sbp-ov-' + String(id).replace(/[^A-Za-z0-9_-]/g, '')),
    membersHtml: SBP.membersHtml({
      connId: id,
      state: c === null || c === 'loading' ? 'loading' : (c && c.error ? 'error' : 'ready'),
      error: c && c.error ? groupWords(c.error) : '',
      detailHtml: c && c.error ? errorDetailHtml(c.error) : '',
      rows: members ? SBM.memberRows(members, c.selfFellowId) : [],
      revoke: aff.showRevoke,
      panelHtml: revokePanel,
    }),
    adminHtml: adminItems.length ? SBP.adminCardHtml(adminItems) : '',
  };
  return b;
}

/** The whole tab (what hostSetMain writes into the domain page's host). */
function renderSharedTab() {
  sbFocusKey = activeSbKey();
  const pro = isPro();
  const m = { pro, blocks: [] };
  if (state.leftOutcome) {
    m.outcomeHtml = notice({ tone: 'info', title: 'You left ' + state.leftOutcome.label + '.',
      line: 'Your knowledge files stayed as they were; only the connection was removed from this computer.' });
  }
  const words = SBM.emptyWords({ enabled: state.enabled });
  m.words = SBM.emptyWords({ enabled: true });
  const flowErr = state.flowError
    ? notice({ tone: 'error', title: 'Shared Brain could not be turned on.', line: state.flowError }) + errorDetailHtml(state.flowError)
    : '';
  if (state.loading) {
    m.state = 'loading';
    m.loadingHtml = gatedLoader(loadGate, 'Loading Shared Brain status…') || ' ';
  } else if (state.flagError) {
    m.state = 'flag-error';
    m.errorHtml = notice({ tone: 'error', title: 'Could not tell whether Shared Brain is on.', line: state.flagError,
      actions: [{ label: 'Try again', attrs: { 'data-sb-act': 'retry-all', 'data-sb-key': ':retry-all' } }] }) + errorDetailHtml(state.flagError);
  } else if (!state.enabled) {
    m.state = 'empty';
    m.emptyWords = words;
    m.emptyOpts = { busy: !!state.flagFlow, error: flowErr };
  } else if (state.listError) {
    m.state = 'list-error';
    m.errorHtml = notice({ tone: 'error', title: 'Could not load your Shared Brain connections.', line: state.listError,
      actions: [{ label: 'Try again', attrs: { 'data-sb-act': 'retry-list', 'data-sb-key': ':retry-list' } }] }) + errorDetailHtml(state.listError);
  } else {
    const slug = sectionDomain();
    const lens = sharedLensFor(state.connections, slug);
    if (lens.kind === 'none') {
      if (slug.startsWith('shared-')) {
        m.state = 'orphan';
        m.orphanHtml = notice({ tone: 'attention', title: 'This read-only copy has no connection in this copy of The Curator.',
          line: 'Get updates can’t refresh it. Join the brain again to resume, or delete this domain.',
          actions: [{ label: 'Join with an invite…', attrs: { 'data-sb-act': 'join', 'data-sb-key': ':join' } }] }) + flowErr;
      } else {
        m.state = 'empty';
        m.emptyWords = words;
        const drawnDomains = [];
        for (const c of state.connections) for (const d of SBM.localsOf(c)) if (!drawnDomains.includes(d)) drawnDomains.push(d);
        m.emptyOpts = {
          busy: !!state.flagFlow, error: flowErr,
          drawnLine: drawnDomains.length
            ? 'Your Shared Brain' + (state.connections.length === 1 ? '' : 's') + ' draw' + (state.connections.length === 1 ? 's' : '') + ' on ' + SBM.listWords(drawnDomains.map(sbName))
              + '. A connection’s domains are fixed when you join.'
            : '',
        };
      }
    } else {
      m.state = 'ready';
      for (const c of lens.contributing) m.blocks.push(sbBlock(c, 'contributing', pro));
      for (const c of lens.mirrors) m.blocks.push(sbBlock(c, 'mirror', pro));
      if (flowErr) m.outcomeHtml = (m.outcomeHtml || '') + flowErr;
    }
    m.brains = state.connections.map((c) => {
      const p = pendingReading(c).pending;
      const role = SBM.ROLE_WORDS[SBM.roleOf(c)];
      return {
        id: c.id, name: c.label || '(unnamed)',
        meta: role + (SBM.localsOf(c).length ? ' · ' + SBM.listWords(SBM.localsOf(c).map(sbName)) : ''),
        status: c.read_only ? '' : (p > 0 ? statusChip('needs-you', { count: p, label: 'to send' }) : (p === 0 ? statusChip('ready') : statusChip('unknown'))),
      };
    });
  }
  return SBP.sharedTabHtml(m);
}

/**
 * Join or Start, from the tab or the domain page's "···" (P5-D8): opens the
 * wizard IN PLACE. With the install flag off, the same press turns it on
 * first (POST /enable-flag) and then opens the wizard; a refusal is said on
 * the tab. The wizard pre-ticks this domain (its D16 option).
 */
export function openSharedBrainFlow(kind, opts) {
  const mode = kind === 'create' ? 'create' : 'join';
  const token = myMountToken;
  // The domain to pre-tick: the one the caller names (the domain page's "···"
  // passes the domain ON SCREEN, which the hosted section may not be pointed
  // at yet in the same press), else the section's own.
  const named = opts && typeof opts.domain === 'string' && opts.domain ? opts.domain : '';
  const domain = named || sectionDomain();
  const open = () => openSharedBrainWizard(mode, {
    domain: domain || undefined,
    onSaved: () => { if (isCurrentMount(token)) refreshConnections(token).catch(reportAsyncActionFailure); },
  });
  if (!inSection()) { open(); return Promise.resolve(); }
  state.leftOutcome = null;
  if (state.enabled && !state.flagError) { open(); return Promise.resolve(); }
  if (state.flagFlow) return Promise.resolve();
  const st = state;
  st.flagFlow = mode;
  st.flowError = null;
  render(token);
  return fetch('/api/sharedbrain/enable-flag', { method: 'POST' })
    .then((res) => res.json().catch(() => ({})).then((body) => ({ res, body })))
    .then(async ({ res, body }) => {
      if (!res.ok || body.enabled !== true) throw errorFromResponse(res, body, 'Could not turn Shared Brain on.');
      if (st !== state) return;
      st.enabled = true;
      st.flagError = null;
      st.flagFlow = null;
      await loadConnections(token);
      if (isCurrentMount(token)) render(token);
      open();
    })
    .catch((err) => {
      if (st !== state) return;
      st.flagFlow = null;
      st.flowError = plainError(err);
      if (isCurrentMount(token)) render(token);
    });
}

/** The tab's own presses (`data-sb-act`): Join, Start, the checklist's
 *  invite helper, Turn on Pro, a member's Revoke…, the retries. */
function onTabAct(token, connId, act, el) {
  const card = connId ? ensureCard(connId) : null;
  switch (act) {
    case 'join': openSharedBrainFlow('join'); return;
    case 'start': openSharedBrainFlow('create'); return;
    case 'retry-all': loadAll(token).catch(reportAsyncActionFailure); return;
    case 'retry-list': refreshConnections(token).catch(reportAsyncActionFailure); return;
    case 'pro-on':
      setPro(true);
      sbFocusWant = null;
      try { const t = document.getElementById('dmt-tab-shared'); if (t) t.focus(); } catch { /* not focusable */ }
      return;
    case 'invite-helper': {
      if (!card) return;
      const from = el && typeof el.getAttribute === 'function' ? el.getAttribute('data-sb-key') : null;
      // The row's Invite… toggles the helper (aria-expanded); the checklist's
      // step only opens it. Opening does NOT tick step 2: Copy does (owner,
      // 2026-11-30).
      if (card.inviteHelperOpen && from === sbKey(connId, 'invite-row')) {
        card.inviteHelperOpen = false;
        sbFocusWant = from;
        render(token);
        return;
      }
      card.inviteHelperOpen = true;
      card.inviteOpenedFrom = from;
      sbFocusWant = sbKey(connId, 'helper-copy');
      // The token is derived locally (POST /generate-invite encodes the
      // connection's own metadata), so it is ready by the time it is copied.
      if (!card.inviteToken) { onShowInvite(token, connId).catch(reportAsyncActionFailure); }
      render(token);
      return;
    }
    case 'invite-helper-close':
      if (!card) return;
      card.inviteHelperOpen = false;
      // Back to the button that opened it; once step 2 is ticked its button
      // is gone, so the permanent row's Invite… (minor 2).
      sbFocusWant = [card.inviteOpenedFrom, sbKey(connId, 'invite-row')].filter(Boolean);
      card.inviteOpenedFrom = null;
      render(token);
      return;
    case 'invite-copy':
      if (!card) return;
      // Copy ticks the checklist's step 2 (owner, 2026-11-30) — once the
      // clipboard took the token (copyInviteToken; final round, N5): a refused
      // copy leaves the step open and says to copy it by hand.
      card.lastAction = 'invite';
      if (card.inviteToken) copyInviteToken(token, connId);
      else onShowInvite(token, connId).then(() => { if (card.inviteToken) copyInviteToken(token, connId); }).catch(reportAsyncActionFailure);
      return;
    case 'members-retry':
      if (!card) return;
      card.cohort = null;
      loadCohortDetails(token, connId).catch(reportAsyncActionFailure);
      return;
    case 'revoke-member': {
      if (!card) return;
      const fid = el && el.getAttribute ? el.getAttribute('data-sb-revoke-member') : '';
      card.revokeOpen = true;
      card.revokeOutcome = null;
      card.openedFrom = { action: 'revoke-open', key: el && el.getAttribute ? el.getAttribute('data-sb-key') : null };
      state.expandedAdmin.add(connId);
      selectRevokeMember(card, fid);
      // Focus lands IN the panel (fix round, M4): its Close, which exists
      // whether or not the member list has loaded yet (the token field does
      // not until it has). Never body.
      sbFocusWant = sbKey(connId, 'revoke-close');
      render(token);
      if (card.revokeMembers === null) loadRevokeMembers(token, connId).catch(reportAsyncActionFailure);
      return;
    }
    default: return;
  }
}

/** Which task a press belongs to (where its outcome is drawn). */
function sbLastActionOf(action) {
  const a = String(action || '');
  if (a === 'token-check') return 'token-check';
  if (a === 'token-copy') return 'rotate';
  // Opening or closing a confirm is not a task: the last outcome stays where it is.
  if (/-(open|cancel|hide|close)$/.test(a)) return null;
  const head = a.split('-')[0];
  return ['push', 'pull', 'synthesize', 'unskip', 'leave', 'rotate', 'invite'].includes(head) ? head : null;
}

/** What a press on a row's action asks the next paint to focus. */
function sbFocusAfter(connId, action) {
  const map = {
    'push-open': 'push-cancel', 'push-cancel': 'push-open', 'push-confirm': 'push-open',
    'synthesize-open': 'synthesize-cancel', 'synthesize-cancel': 'synthesize-open', 'synthesize-confirm': 'synthesize-open',
    'leave-open': 'leave-cancel', 'leave-cancel': 'leave-open', 'leave-confirm': 'leave-open',
    'rotate-cancel': 'rotate-open', 'invite-hide': 'invite-show', 'invite-show': 'invite-hide',
    // Rotate: while it runs, Rotate admin token… (aria-disabled); the result
    // moves focus to the shown-once box's Copy (onRotateAdminToken) — never
    // the first row (minor 2).
    'rotate-confirm': 'rotate-open',
    'rotate-open': 'rotate-cancel',
    // Revoke: while it runs and after, the panel's Close (aria-disabled while
    // it runs) — the run's own button leaves with the progress line.
    'revoke-run': 'revoke-close',
    'token-hide': 'rotate-open', 'revoke-close': 'rotate-open',
  };
  return map[action] ? sbKey(connId, map[action]) : null;
}

/**
 * sbFocusAfter, plus where the confirm was opened FROM (REVIEW-screen-v470
 * item 2): the checklist's Send… / Run synthesis… and the row's open the SAME
 * confirm under the row; Cancel gives focus back to the button that opened it.
 */
function sbFocusAfterPress(card, connId, action, key) {
  const a = String(action || '');
  if (/-open$/.test(a)) card.openedFrom = { action: a, key: typeof key === 'string' ? key : null };
  const m = /^(.*)-cancel$/.exec(a);
  if (m && card.openedFrom && card.openedFrom.action === m[1] + '-open' && card.openedFrom.key) {
    const k = card.openedFrom.key;
    card.openedFrom = null;
    return k;
  }
  // The revoke panel's Close: back to the member's Revoke… that opened it
  // (Pro), else Rotate admin token… (Pro), else Simple's Turn on Pro › — the
  // door to both (fix round, M4).
  if (a === 'revoke-close') {
    const k = card.openedFrom && card.openedFrom.action === 'revoke-open' ? card.openedFrom.key : null;
    card.openedFrom = null;
    return [k, sbKey(connId, 'rotate-open'), sbKey(connId, 'pro-on')].filter(Boolean);
  }
  return sbFocusAfter(connId, a);
}

/** Turn the Pro switch into a repaint of this tab (the domain page keeps the
 *  hosted panel mounted across a toggle, so the panel repaints itself). */
if (typeof onProChange === 'function') {
  onProChange(() => { if (inSection() && isCurrentMount(myMountToken)) render(myMountToken); });
}




// ── Is the stored access token still good? ───────────────────────────────
//
// WHY THIS EXISTS. A fine-grained GitHub token expires on a date chosen when
// it was created, and GitHub's own default is 30 days. Nothing in this app
// ever said so, and nothing anywhere told a member their token had died:
// pushes simply started failing, months after anyone remembered making one.
//
// WHY IT ASKS THE MEMBER DIRECTORY AND NOT /validate-pat. POST /validate-pat
// is the wizard's checker and takes the token IN THE REQUEST BODY. This
// screen does not have one and must not: GET /list masks every credential
// (routes/sharedbrain.js: "The full PAT is NEVER returned in any list/get
// response"), which is the property that makes the browser side of this
// feature safe. GET /:id/members is the one existing route that exercises
// the STORED token against the real repository — the same call the cohort
// panel already makes — so the check is a genuine end-to-end use of the
// credential rather than an assertion about it.
//
// WHAT THAT COSTS, STATED: the answer is not always conclusive, and the
// classifier says so rather than rounding up to "fine". GitHub answers 404
// for a repository a token cannot see, and the adapter reads a 404 tree as
// an EMPTY one — so "reached, zero contributions" cannot be told apart from
// "cannot see the repo at all". That is one honest verdict, not a green
// tick. It resolves itself the moment anyone in the cohort has pushed.
//
// HOW "REJECTED" IS DECIDED (v3.99.2). Since plain-language errors, the server
// answers a dead token with a plain `error`, `code: 'github-token-rejected'`
// and the raw GitHub text in `detail`. So `code` is read FIRST: that code is a
// rejection, and any OTHER code is the server's own diagnosis (a rate limit's
// 403 is `github-busy`, not a dead token) and is trusted. Only a body with NO
// code (an older server) falls back to the raw patterns, over error AND detail.
// Without this a dead token fell through to "a failure of the CHECK", a
// confidently wrong verdict.
/** v4.11.2 (A6): the token reads the repository but GitHub will not let it send. */
function readOnlyCheck(repoLabel) {
  const where = repoLabel ? String(repoLabel) : 'the repository';
  return { kind: 'read-only', message: 'GitHub lets the stored GitHub token read ' + where + ' but not send to it, so Send will fail. ' +
    'Give the GitHub token write access to its contents on GitHub, or paste a new one into Replace GitHub token below.' };
}

function classifyTokenCheck({ ok, error, detail, code, memberCount, repoLabel }) {
  const where = repoLabel ? String(repoLabel) : 'the repository';
  const text = typeof error === 'string' ? error : '';
  const raw = typeof detail === 'string' ? detail : '';
  const c = typeof code === 'string' ? code : '';
  if (ok === true) {
    const n = Number(memberCount);
    if (Number.isFinite(n) && n > 0) {
      return {
        kind: 'ok',
        message: 'The stored GitHub token reached ' + where + ' just now and read ' +
          n + ' member record' + (n === 1 ? '' : 's') + '. It has not expired.',
      };
    }
    return {
      kind: 'unknown',
      message: 'Reached GitHub, but this brain holds no contribution records yet — so this check cannot ' +
        'tell a working GitHub token from one that has lost access to ' + where + '. It becomes conclusive as ' +
        'soon as anyone in the group has sent.',
    };
  }
  // The adapter's own codes first, then the raw statuses they are built from,
  // so a message that carries only one of the two still classifies.
  // v4.11.2 (audit A7): a 404 is the token's access gone (GitHub hides a
  // private repository it cannot see), so it reads rejected, not "can't check".
  const rejected = c
    ? (c === 'github-token-rejected' || c === 'github-not-found')
    : /SHARED_BRAIN_AUTH|SHARED_BRAIN_FORBIDDEN|SHARED_BRAIN_NOT_FOUND|bad credentials|\b401\b|\b403\b|\b404\b/i.test(text + '\n' + raw);
  // The plain sentence and the support detail, whichever server answered.
  const u = userMessageFrom({ error: text, detail: raw, code: c });
  if (rejected) {
    return {
      kind: 'rejected',
      message: 'GitHub rejected the stored GitHub token. That is what an EXPIRED fine-grained token looks like; ' +
        'a revoked one, or one whose access to ' + where + ' was withdrawn, looks the same. Create a new ' +
        'GitHub token on GitHub, then paste it into Replace GitHub token below. You stay a member; nothing else changes.',
      detail: u.detail || (raw || (text && text !== u.error ? text : '')),
      code: 'github-token-rejected',
    };
  }
  const said = text ? u.error.replace(/\s*$/, '') : 'The request did not finish.';
  return {
    kind: 'unreachable',
    message: 'Could not run the check. ' + (/[.!?]$/.test(said) ? said : said + '.') +
      ' That is a failure of the CHECK, not a verdict on the GitHub token — try again in a moment.',
    detail: u.detail,
    code: u.code,
  };
}

// Shown for GitHub-backed connections only: a local-folder brain has no
// token, so a control asking about one would be answering a question the
// user never had.
function tokenCheckApplies(conn) {
  return !!(conn && conn.storage_type === 'github');
}

function renderTokenCheck(conn, card) {
  if (!tokenCheckApplies(conn)) return '';
  const verdict = card.tokenCheck;
  return (
    '<div class="sb-admin-block sb-token-check">' +
      '<div class="sb-admin-row">' +
        '<div class="sb-admin-row-text">' +
          '<div class="sb-admin-row-title">Your GitHub token</div>' +
          '<p class="sb-admin-hint">The GitHub token you pasted when you joined. Fine-grained tokens ' +
            'expire on the date you chose when you created one — when that day comes, Send and Get updates stop ' +
            'working and GitHub sends no warning. This reads the group’s contribution records with ' +
            'the stored GitHub token; it costs no AI credits.</p>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="token-check"' +
          (card.tokenChecking ? ' disabled' : '') + '>' +
          (card.tokenChecking ? 'Checking…' : 'Check now') +
        '</button>' +
      '</div>' +
      (verdict
        ? '<p class="sb-token-check-verdict sb-token-check-' + escapeHtml(verdict.kind) + '" aria-live="polite">' +
            escapeHtml(verdict.message) +
          '</p>' + renderErrorDetail(verdict.detail, verdict.code)
        : '') +
    '</div>'
  );
}

// ── Replace token (v3.99.2) ──────────────────────────────────────────────
//
// WHY. When GitHub rejects a connection's GitHub token (expired, revoked), the
// only advice used to be "Leave and re-join" for a member and "run the setup
// again" for an admin — and the app REFUSES a second membership of the same
// brain (connectionClash), so neither worked. POST /api/sharedbrain/:id/token
// checks a new token against this connection's own repository and saves it
// only if GitHub accepts it and it can do what this connection does (a
// contributor's or an admin's must be able to write); any refusal changes
// nothing. Admin and member get the same control. The admin token (sbat_…) is
// a different credential and is not touched.
//
// NEVER BEHIND A CHEVRON (v3.16.1): when this card shows a rejected token —
// the stored-token check's 'rejected' verdict, or an action's error with code
// github-token-rejected — the panel is OPEN right under the monitor and takes
// the focus once, and a NEW refusal (a later failed push, pull or revoke)
// opens it again even after a Cancel. Otherwise one quiet "Replace token"
// button sits beside Check now (a contributing card's Access token row),
// beside Pull updates (a mirror strip, which has no such row), or under the
// token check (the full view's card). Built from the rotate-confirm block's own parts (the inline
// confirm block, the password input, the hint, the confirm actions), so no
// class is new.

function freshTokenForm() {
  return { open: false, dismissedKey: '', focusedKey: '', focusPending: false, token: '', submitting: false, error: null, detail: null, code: null };
}

// A key naming the rejection this card shows now, or '' for none. Cancel
// remembers it, so the panel stays closed for THAT rejection and opens again
// for the next one.
function tokenRejectionKey(card) {
  if (!card) return '';
  if (card.tokenCheck && card.tokenCheck.kind === 'rejected') return 'check:' + (card.tokenCheck.message || '');
  if (card.error && typeof card.message === 'string' && card.message &&
      errorCodeOf(card.message) === 'github-token-rejected') return 'action:' + card.message;
  return '';
}

function sbTokenPanelOpen(conn, card) {
  if (!tokenCheckApplies(conn) || !card) return false;
  const f = card.tokenForm || freshTokenForm();
  if (f.open || f.submitting) return true;
  const key = tokenRejectionKey(card);
  return !!key && key !== f.dismissedKey;
}

// `withOpener`: where the panel is closed, render the quiet button instead
// (the token row). Elsewhere a closed panel renders nothing.
function renderReplaceToken(conn, card, withOpener) {
  if (!tokenCheckApplies(conn)) return '';
  const f = (card && card.tokenForm) || freshTokenForm();
  if (!sbTokenPanelOpen(conn, card)) {
    return withOpener
      ? '<button type="button" class="btn btn-secondary" data-sb-action="token-replace-open">Replace GitHub token</button>'
      : '';
  }
  const id = String(conn.id || '');
  const repo = String(conn.github_repo_owner || '') + '/' + String(conn.github_repo_name || '');
  const readOnly = conn.read_only === true;
  const isAdmin = conn.has_admin_token === true;
  const busy = !!f.submitting;
  return (
    '<div class="sb-confirm-inline sb-confirm-block" id="sb-token-replace-' + escapeHtml(id) + '">' +
      '<span><strong>Replace the GitHub token</strong> for ' + escapeHtml(repo) + '. ' +
        escapeHtml(readOnly
          ? 'This is a read-only membership, so a GitHub token that can read the repository (Contents: Read) is enough. '
          : 'The GitHub token needs Contents: Read and write on that repository. ') +
        escapeHtml('The Curator checks it with GitHub first and changes nothing unless GitHub accepts it. ' +
          'You stay a member under the same identity' + (isAdmin ? ', and your admin code stays as it is.' : '.')) +
      '</span>' +
      '<input type="password" class="sb-revoke-input" id="sb-token-input-' + escapeHtml(id) + '" ' +
        'data-sb-token-input="' + escapeHtml(id) + '" aria-label="New GitHub token" ' +
        'placeholder="ghp_… or github_pat_…" autocomplete="off" spellcheck="false"' + (busy ? ' disabled' : '') + '>' +
      '<p class="sb-admin-hint">Create it on GitHub under Settings › Developer settings › Personal access tokens, then paste the whole GitHub token here.</p>' +
      (f.error
        ? '<p class="sb-token-check-verdict sb-token-check-rejected" role="alert">' + escapeHtml(f.error) + '</p>' +
          renderErrorDetail(f.detail, f.code)
        : '') +
      '<div class="sb-confirm-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" data-sb-action="token-replace-save"' + (busy ? ' disabled' : '') + '>' +
          (busy ? 'Checking with GitHub…' : 'Check and save') + '</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="token-replace-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
      '</div>' +
    '</div>'
  );
}

function renderCard(conn) {
  const card = ensureCard(conn.id);
  const busy = !!card.acting;
  const readOnly = conn.read_only === true;
  const mirrorDomain = mirrorDomainFor(conn);

  // Cross-mount busy checks, one per action, keyed exactly like the
  // backend (domainsForAction() above). Pull and Synthesize share the
  // mirror-domain key on purpose — so does routes/sharedbrain.js — so
  // `mirrorBusy` legitimately gates both.
  const pushBusyDomain = !busy ? domainsForAction(conn, 'push').find((d) => isDomainWriteBusy(d)) : null;
  const mirrorBusy = !busy && !!mirrorDomain && isDomainWriteBusy(mirrorDomain);

  // Repo cell — link only for a real GitHub repo; local/other storage
  // types show a plain (non-clickable) label, matching the shipping app.
  // ONE function for both hosts since v3.65.3 (sectionRepoCell), so the
  // full card and the domain page's section cannot draw it two ways.
  const repoCell = sectionRepoCell(conn);

  const domainsLabel = Array.isArray(conn.local_domains) && conn.local_domains.length
    ? conn.local_domains.join(', ')
    : (readOnly ? '(none — read-only member)' : '(none configured)');

  const dataHandlingLabel = conn.data_handling_terms === 'organisational'
    ? 'Organisational — group owns the combined output'
    : 'You retain copyright in your own contributions';

  const { pending: pendingOrNull, retry: retryCount } = pendingReading(conn);
  const pendingCount = pendingOrNull === null ? 0 : pendingOrNull;
  const skips = Array.isArray(conn.permanent_skip) ? conn.permanent_skip.filter((p) => typeof p === 'string') : [];

  const fellowShort = (conn.fellow_id || '').slice(0, 8);

  return (
    '<div class="sb-card" data-conn-id="' + escapeHtml(conn.id) + '">' +
      '<div class="sb-card-header">' +
        '<h3 class="sb-card-title">' + escapeHtml(conn.label || '(unnamed)') +
          (readOnly ? '<span class="sb-pill-readonly">' + icon('lock', 11) + ' read-only member</span>' : '') +
        '</h3>' +
        repoCell +
      '</div>' +

      '<div class="sb-card-stats">' +
        (conn.last_contribution_at || !conn.last_push_at
          ? '<span><span class="sb-card-stat-label">Last sent</span><span class="sb-num"' + ageTickAttrs(conn.last_contribution_at) + '>' + escapeHtml(formatRelativeTime(conn.last_contribution_at, 'never')) + '</span></span>'
          : '<span><span class="sb-card-stat-label">Last sent</span><span class="sb-num">not recorded (last send ran ' + escapeHtml(formatRelativeTime(conn.last_push_at, 'never')) + ')</span></span>') +
        '<span><span class="sb-card-stat-label">Last updated</span><span class="sb-num"' + ageTickAttrs(conn.last_pull_at) + '>' + escapeHtml(formatRelativeTime(conn.last_pull_at, 'never')) + '</span></span>' +
        '<span><span class="sb-card-stat-label">Last combine</span><span class="sb-num"' + ageTickAttrs(conn.last_synthesis_at) + '>' + escapeHtml(formatRelativeTime(conn.last_synthesis_at, 'never — ask your admin to Combine')) + '</span></span>' +
        '<span><span class="sb-card-stat-label">Domains</span><span class="sb-name">' + escapeHtml(domainsLabel) + '</span></span>' +
        '<span><span class="sb-card-stat-label">Data handling</span><span>' + escapeHtml(dataHandlingLabel) + '</span></span>' +
      '</div>' +

      renderTokenCheck(conn, card) +
      // Replace token: open under the verdict when the token was rejected,
      // otherwise one quiet button (v3.99.2).
      renderReplaceToken(conn, card, true) +

      (!readOnly && pendingOrNull === null
        ? '<div class="sb-card-pending">' + icon('alertTriangle', 13) +
          '<span>Pending pages could not be counted.</span></div>'
        : '') +
      (!readOnly && pendingCount > 0
        ? '<div class="sb-card-pending">' + icon('alertTriangle', 13) +
          '<span>' +
            '<span class="sb-num">' + pendingCount + '</span> page' + (pendingCount === 1 ? '' : 's') + ' ready to send' +
            (retryCount > 0 ? ' (<span class="sb-num">' + retryCount + '</span> of them automatic retr' + (retryCount === 1 ? 'y' : 'ies') + ')' : '') +
          '</span>' +
          '<span class="sb-card-pending-note">(no cost estimate available for Shared Brain sends yet)</span>' +
        '</div>'
        : '') +

      (pushBusyDomain
        ? '<div class="sb-card-busy-note">' + icon('alertTriangle', 13) +
          '<span>A write (' + escapeHtml(getDomainWriteLabel(pushBusyDomain) || 'write') + ') is already running for <span class="sb-name">' +
          escapeHtml(pushBusyDomain) + '</span> — Send is disabled until it finishes.</span></div>'
        : '') +

      (mirrorBusy
        ? '<div class="sb-card-busy-note">' + icon('alertTriangle', 13) +
          '<span>A write (' + escapeHtml(getDomainWriteLabel(mirrorDomain) || 'write') + ') is already running for <span class="sb-name">' +
          escapeHtml(mirrorDomain) + '</span> — Get updates and Combine are disabled until it finishes.</span></div>'
        : '') +

      renderActions(conn, card, busy, readOnly, pushBusyDomain, mirrorBusy) +

      (skips.length > 0 ? renderSkips(conn, card) : '') +

      renderCohort(conn, card) +

      renderAdmin(conn, card, busy, mirrorBusy) +

      (card.message ? '<div class="sb-card-status' + (card.error ? ' error' : '') + '" aria-live="polite">' + escapeHtml(card.message) + '</div>' + (card.error ? errorDetailHtml(card.message) : '') : '') +

      // D11: there has been no "Domains tab" since v3.64.0.
      (mirrorDomain ? '<p class="sb-card-note">Pages you get land in the read-only copy <span class="sb-name">' + escapeHtml(mirrorDomain) + '</span>.</p>' : '') +

      '<div class="sb-card-footer">' +
        '<span class="sb-fellow-pill mono">fellow ' + escapeHtml(fellowShort) + '…</span>' +
        (card.leaveConfirmOpen
          ? '<div class="sb-confirm-inline">' +
              '<span>Leave this Shared Brain? Your local wiki files stay exactly as they are, including the read-only ' +
              (mirrorDomain ? '<span class="sb-name">' + escapeHtml(mirrorDomain) + '</span> read-only copy' : 'read-only copy') +
              ' — only the Backup connection is removed from this computer. This does not remove you as a GitHub ' +
              'collaborator on the repo; ask the admin for that. You can rejoin any time with a new invite code.' + leaveConsequences(conn) + '</span>' +
              '<div class="sb-confirm-actions">' +
                '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="leave-confirm"' + (busy ? ' disabled' : '') + '>' +
                  (card.acting === 'leave' ? 'Leaving…' : 'Leave') +
                '</button>' +
                '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="leave-cancel">Cancel</button>' +
              '</div>' +
            '</div>'
          : '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="leave-open"' + (busy ? ' disabled' : '') + '>Leave this Shared Brain</button>') +
      '</div>' +
    '</div>'
  );
}

// pushBusyDomain: the contributing domain (a string) another mount's Push
// is running against, or null. mirrorBusy: is the shared-<slug> mirror
// domain busy from another mount's Pull OR Synthesize — the two share a
// key on purpose, see domainsForAction()'s own comment.
function renderActions(conn, card, busy, readOnly, pushBusyDomain, mirrorBusy) {
  const pushDisabled = busy || !!pushBusyDomain;
  const pullSynthDisabled = busy || mirrorBusy;

  // ── WHY A CONTROL IS GREYED OUT IS NOW VISIBLE TEXT, NOT A TOOLTIP ─────
  // All three buttons below carried a `title=` explaining that another write
  // holds the domain — and each was set on exactly the condition that also
  // set `disabled`. A disabled button is removed from the tab order, so that
  // sentence could not be reached by keyboard at all, and on touch, where
  // there is no hover, it did not exist. It was also the ONLY place the
  // reason was written anywhere in this view: unlike settings.js, this card
  // has no equivalent of renderCrossWriteBanner.
  //
  // So it renders as a status box ABOVE the row, unfolded, for everyone.
  // That is the house rule this repo already applies to the same class of
  // message (settings.js's renderCrossWriteBanner) and the same rule
  // v3.22.0 used to keep a data-loss warning out from behind an info mark:
  // nothing that warns, costs money or is irreversible sits behind a
  // gesture. Push, Pull and Synthesize all spend tokens and write pages.
  //
  // ONE box, not three: the two conditions name different domains (a
  // contributing domain vs the shared-<slug> mirror — see domainsForAction),
  // so both are stated when both are true, but a card is one place and one
  // note there is easier to read than a note per button.
  const blocked = [];
  if (pushBusyDomain && !readOnly) blocked.push('a contributing domain');
  if (mirrorBusy) blocked.push('this Shared Brain’s read-only copy');
  const busyNote = blocked.length
    ? renderStatus({
        state: 'attention',
        title: 'Some actions are paused while another write finishes',
        detail: 'Another write is already running for ' + blocked.join(' and ') +
          '. The buttons below come back on their own when it finishes.',
      })
    : '';

  let html = busyNote + '<div class="sb-card-actions">';

  if (!readOnly) {
    if (card.pushConfirmOpen) {
      html += renderPushConfirm(conn, pushDisabled);
    } else {
      html += '<button type="button" class="btn btn-ai" data-sb-action="push-open"' + (pushDisabled ? ' disabled' : '') + '>' +
        icon('sparkles', 14) + ' ' + (card.acting === 'push' ? 'Sending…' : 'Send') + '</button>';
    }
  }

  html += '<button type="button" class="btn btn-secondary" data-sb-action="pull"' + (pullSynthDisabled ? ' disabled' : '') + '>' +
    icon('refresh', 14) + ' ' + (card.acting === 'pull' ? 'Getting updates…' : 'Get updates') + '</button>';

  if (!readOnly) {
    if (card.synthesizeConfirmOpen) {
      html += renderSynthesizeConfirm(pullSynthDisabled);
    } else {
      html += '<button type="button" class="btn btn-ai" data-sb-action="synthesize-open"' + (pullSynthDisabled ? ' disabled' : '') + '>' +
        // "(admin)" was a false label (D10): POST /:id/synthesize has no admin
        // gate, and every write member reaches it. The confirm says who
        // usually runs it instead.
        icon('sparkles', 14) + ' ' + (card.acting === 'synthesize' ? 'Combining…' : 'Combine') + '</button>';
    }
  }

  html += '</div>';
  return html;
}

function renderPushConfirm(conn, busy) {
  const domains = Array.isArray(conn.local_domains) && conn.local_domains.length ? conn.local_domains.join(', ') : '(no domains configured)';
  const pendingCount = typeof conn.pending_pages === 'number' ? conn.pending_pages : null;
  return (
    '<div class="sb-confirm-inline sb-confirm-block">' +
      '<span>Send will scan <span class="sb-name">' + escapeHtml(domains) + '</span> for pages changed since your last send ' +
      (pendingCount === null ? '(the pending count could not be taken)' : '(currently <span class="sb-num">' + pendingCount + '</span> pending)') + ', summarise each with your configured AI provider ' +
      '— this spends API credits, and Shared Brain sends don’t have a cost estimate yet — then send the summaries to the ' +
      'shared repository. Nothing has been sent yet.</span>' +
      '<div class="sb-confirm-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" data-sb-action="push-confirm"' + (busy ? ' disabled' : '') + '>Send</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="push-cancel">Cancel</button>' +
      '</div>' +
    '</div>'
  );
}

function renderSynthesizeConfirm(busy) {
  return (
    '<div class="sb-confirm-inline sb-confirm-block">' +
      '<span>Usually the admin runs this. Combine merges everything members have sent into the shared wiki, using your AI provider to ' +
      'resolve any conflicting facts — this spends API credits, and Combine doesn’t have a cost estimate ' +
      'yet. It’s usually run by the brain admin, weekly or after a batch of sends. Nothing has been written yet.</span>' +
      '<div class="sb-confirm-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" data-sb-action="synthesize-confirm"' + (busy ? ' disabled' : '') + '>Combine</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="synthesize-cancel">Cancel</button>' +
      '</div>' +
    '</div>'
  );
}

function renderSkips(conn, card) {
  const skips = conn.permanent_skip.filter((p) => typeof p === 'string');
  const open = state.expandedSkips.has(conn.id);
  const busy = !!card.acting;
  return (
    '<details class="sb-card-skips"' + (open ? ' open' : '') + ' data-sb-skips="' + escapeHtml(conn.id) + '">' +
      '<summary>' + icon('alertTriangle', 13) + ' <span class="sb-num">' + skips.length + '</span> page' + (skips.length === 1 ? '' : 's') + ' skipped after repeated failures</summary>' +
      '<ul class="sb-card-skips-list">' + skips.map((p) => '<li>' + escapeHtml(p) + '</li>').join('') + '</ul>' +
      '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="unskip"' + (busy ? ' disabled' : '') + '>' +
        (card.acting === 'unskip' ? 'Re-queuing…' : 'Retry these pages on next send') +
      '</button>' +
    '</details>'
  );
}

function renderCohort(conn, card) {
  const open = state.expandedCohort.has(conn.id);
  return (
    '<details class="sb-card-cohort"' + (open ? ' open' : '') + ' data-sb-cohort="' + escapeHtml(conn.id) + '">' +
      '<summary>Group &amp; sharing details</summary>' +
      '<div class="sb-card-cohort-body">' + renderCohortBody(conn, card) + '</div>' +
    '</details>'
  );
}

/** The cohort panel's BODY, shared by the full view's `<details>` above and
 *  the section's "Cohort & sharing" fold row (v3.65.3) — one body, two
 *  wrappers, so the two hosts cannot drift. */
function renderCohortBody(conn, card) {
  const c = card.cohort;

  let networkBody;
  if (c === null) {
    networkBody = '<div class="sb-card-cohort-row sb-card-cohort-note">Opens on first view…</div>';
  } else if (c === 'loading') {
    networkBody = '<div class="sb-card-cohort-row sb-card-cohort-note">Loading…</div>';
  } else if (c.error) {
    networkBody = '<div class="sb-card-cohort-row sb-card-cohort-note">Could not load: ' + escapeHtml(c.error) + '</div>' + errorDetailHtml(c.error);
  } else {
    const members = c.members || [];
    const total = members.reduce((n, m) => n + (m.pages || 0), 0);
    const self = c.selfFellowId ? members.find((m) => m.fellow_id === c.selfFellowId) : null;
    const selfPages = self ? (self.pages || 0) : 0;
    // v3.72.1 (F8): each contributor's DISTINCT pages, summed — a page two
    // contributors both touched counts once for each of them, which the
    // wording says ("contributed pages"), rather than implying a page total.
    const attributionText = total > 0
      ? '<span class="sb-num">' + selfPages + ' of ' + total + '</span> contributed pages (<span class="sb-num">' + Math.round((selfPages / total) * 100) + '%</span>)'
      : 'no contributions yet';

    let mirrorLine;
    if (conn.storage_type && !c.mirrorStats) {
      mirrorLine = 'no updates yet';
    } else if (c.mirrorStats === 'not-pulled') {
      mirrorLine = 'no updates yet';
    } else if (c.mirrorStats && typeof c.mirrorStats.pageCount === 'number') {
      mirrorLine = '<span class="sb-num">' + c.mirrorStats.pageCount + '</span> pages (as of your last Get updates)';
    } else {
      mirrorLine = 'not available';
    }

    networkBody =
      '<div class="sb-card-cohort-row"><span class="sb-card-stat-label">Members</span><span class="sb-num">' + members.length + '</span></div>' +
      '<div class="sb-card-cohort-row"><span class="sb-card-stat-label">Your attribution</span><span>' + attributionText + '</span></div>' +
      '<div class="sb-card-cohort-row"><span class="sb-card-stat-label">Shared pages</span><span>' + mirrorLine + '</span></div>';
  }

  return (
        networkBody +
        '<div class="sb-card-cohort-row sb-card-cohort-note">Which domains contribute is read-only here — changing it means re-entering your GitHub token, which only the setup wizard asks for. Use <b>Leave this Shared Brain</b> at the bottom of this card, then re-join with a fresh invite, to change the selection.</div>' +
        '<div class="sb-card-cohort-row sb-card-cohort-note">No automatic Combine schedule — it’s triggered manually, usually by the brain admin.</div>' +
        // NOT "coming soon" — this project has shipped enough dated
        // promises to know better, and the honest answer is more useful
        // than the promise: both halves of the data are already ordinary
        // markdown on this computer.
        '<div class="sb-card-cohort-row sb-card-cohort-note">There is no export button. There is also nothing locked up: what you contributed is the markdown in your own domains, and the shared wiki is your read-only copy — both are plain files in your knowledge folder.</div>'
  );
}

// ── Admin controls: admin token + contributor revocation (Art. 17) ────────
//
// WHY THIS EXISTS AT ALL. Before this, /next shipped GET /:id/members —
// which exists for exactly one reason, to let an admin discover a
// fellow_id so they can revoke — and not the revocation itself. Cutting
// over in that state would mean an admin could not serve a GDPR erasure
// request from the app at all. Revoke is the Article 17 path; it is
// IRREVERSIBLE; and its result is what an admin uses to certify to a data
// subject that their data is gone.
//
// FIVE RULES, each one a recorded bug in this repo's history:
//
//  1. The admin token is shown ONCE. No post-op list refresh — see
//     ensureCard()'s comment for why a refresh is *more* destructive in
//     this render-from-state architecture than in the shipping app's.
//  2. The admin types the SHORT form (REVOKE-<short_id>); the client
//     expands it to the full-UUID literal the API requires. The
//     confirmation field is NEVER prefilled — prefilling it would defeat
//     the entire accident gate, which is the only thing standing between a
//     mis-click and an irreversible erasure.
//  3. fellow_id comes from GET /:id/members, whose identity is derived
//     from the STORAGE PATH, never from a payload's self-declared
//     fellow_id — the same trust rule synthesis uses, so a spoofed payload
//     cannot impersonate or merge a fellow.
//  4. read_only connections get no admin section at all; a connection with
//     no admin token gets rotate (as the PROVISIONING path) but no revoke.
//  5. A non-clean outcome must NEVER read as success. v3.0.3 records the
//     pre-fix admin seeing "Revocation complete" over a gutted collective.
//
// THE FIELD-TO-PIXEL TRACE. This backend was reworked in v3.6.2 to be
// self-reporting, and v3.6.2's own changelog records TWO instances of
// "new fields, no consumer" shipping inside its own fixes. So every field
// consumed here is traced to something an admin actually sees:
//
//   summary            → outcome.summary        → rendered verbatim (it is
//                        server-built from a `problems[]` accumulator and
//                        honest by construction; the reassuring wording is
//                        emitted at exactly one site, inside
//                        `if (problems.length === 0)`, with no `else` and
//                        no `default:`. Preferred over any client-composed
//                        string — a client-composed one is how the old UI
//                        drifted into claiming success.)
//   erasure_complete   → outcome.tone + outcome.erasureLine
//   partial / ok       → outcome.tone + outcome.headline
//   marker_active      → outcome.marker  (the actionable one: is cohort
//                        synthesis blocked RIGHT NOW)
//   marker_cleared     → outcome.marker  (null = N/A, never "blocked")
//   contributions_failed[], pages_failed[], digest_failed,
//   pages_rebuild_failed, state_reset_failed, audit_failed
//                      → outcome.lines   → one rendered row each
//   audit_record       → outcome.audit   (and an ABORT, which writes NO
//                        audit line, must not be implied to have been
//                        logged)
//
// THE SSE TRAP, and why nothing here breaks on the first terminal frame.
// revokeContributor calls onProgress('done', msg) — which the route
// forwards as {type:'done', message} with NO result — and only THEN does
// the route emit its own {type:'done', result} once the await returns. The
// failure path is the same shape: onProgress('error', msg) first, then
// {type:'error', message, result}. A reader that breaks on the first
// terminal frame therefore gets the prose and NONE of the structured
// fields — the exact "the fields reach nobody" shape this release is
// guarding against. absorbRevokeFrame() below never stops absorption and
// never lets a later result-less frame clear a result already seen; the
// caller reads to stream end (the route's `finally` calls res.end(), so it
// terminates).

// The admin affordances for one connection. Rule 4 lives here, in one
// place, so the render, the click handlers and the tests cannot disagree
// about who may see what.
function adminAffordances(conn, card) {
  if (conn && conn.read_only === true) {
    return { show: false, showRotate: false, showRevoke: false, hasToken: false, rotateLabel: '' };
  }
  // v3.43.0: `has_admin_token` is the explicit boolean GET /list now carries.
  // It is read in preference to `admin_token` because that field is MASKED in
  // the listing — a card reasoning about whether a credential exists must not
  // depend on how it happens to be redacted. `admin_token` is kept as a
  // fallback for a caller holding a full record, and `adminTokenProvisioned`
  // for the window after a rotate, before any list refresh.
  const hasToken =
    (conn && conn.has_admin_token === true) ||
    !!(conn && typeof conn.admin_token === 'string' && conn.admin_token.length > 0) ||
    !!(card && card.adminTokenProvisioned);
  return {
    show: true,
    // v3.43.0: rotate is no longer the PROVISIONING path. POST
    // /:id/admin-token/rotate requires proof of possession of the CURRENT
    // token, so on a connection that stores none the button could only ever
    // 403 `no_admin_token` — and offering it to every non-read-only
    // connection is what let a plain contributor mint an admin token, read
    // every fellow_id and revoke the cohort admin (F-01). A connection with
    // no token has nothing to rotate; the wizard is its only path to one.
    showRotate: hasToken,
    showRevoke: hasToken,
    hasToken,
    rotateLabel: 'Rotate admin code',
  };
}

// ── Invite re-display (v3.0.5 §4.4) ───────────────────────────────────────
//
// WHY THIS EXISTS. Before this, /next minted an invite token in exactly one
// place — the setup wizard's step 2. An admin who closed that wizard and
// later needed to onboard someone had NO path back to the token except
// tearing the brain down and re-creating it. That is the precise defect
// v3.0.5 §4.4 shipped to fix in the shipping frontend, re-introduced by
// omission here; cutting over in that state would have regressed it.
//
// THE DERIVATION IS THE WHOLE FEATURE. The token is DETERMINISTIC:
// `encodeInviteToken` (src/routes/sharedbrain.js) builds a fixed payload
// object and base64url-encodes it, so re-sending the connection's stored
// metadata reproduces the ORIGINAL token byte-for-byte. It is not stored
// verbatim anywhere and must never be reconstructed by string surgery. The
// consequence of getting a field wrong is silent: a well-formed token that
// simply nobody in the cohort can redeem against the right brain.
//
// The route's defaults are mirrored here rather than left to the server so
// the body is explicit and testable: `branch || 'main'`, storage_type
// 'github', `data_handling_terms || 'contributor_retains'`.
//
// PRE-v3.0.5 CONNECTIONS. `data_handling_terms` was not persisted before
// v3.0.5, so a connection saved back then re-derives with the DEFAULT
// terms. If the brain was actually set up in the organisational (IP
// transfer) mode, that token shows a joining contributor the wrong consent
// text — a consent defect, not a cosmetic one. So the absence of the field
// is surfaced as an explicit caution rather than silently defaulted.
function inviteRequestBody(conn) {
  if (!conn) return null;
  return {
    repo: String(conn.github_repo_owner) + '/' + String(conn.github_repo_name),
    name: conn.label,
    shared_domain: conn.shared_domain,
    branch: conn.github_branch || 'main',
    storage_type: 'github',
    data_handling_terms: conn.data_handling_terms || 'contributor_retains',
  };
}

// Who may see the invite affordance. Deliberately STRICTER than the
// shipping app, which shows "Show invite token" to every connection
// including read-only members: minting an invitation to a brain is an
// administrative act, and a read-only member cannot add collaborators to
// the repo anyway — the token alone would strand whoever received it. So
// this reuses the same gate the rest of the admin surface uses (rule 4):
// no admin section for read-only members, and the invite block only where
// an admin token exists (or has just been provisioned this mount).
//
// storage_type is also gated: encodeInviteToken REFUSES a non-github
// storage_type at mint time, so offering the button on a local-folder
// brain would only ever produce a 400.
function inviteAffordance(conn, card) {
  const admin = adminAffordances(conn, card);
  if (!admin.show || !admin.hasToken) {
    return { show: false, reason: 'not-admin', cautionTerms: false };
  }
  if (!conn || conn.storage_type !== 'github') {
    return { show: false, reason: 'not-github', cautionTerms: false };
  }
  return {
    show: true,
    reason: null,
    // TRUE only when the stored value is genuinely absent. A stored
    // 'contributor_retains' is a real recorded choice and must NOT raise
    // the caution — that would train admins to ignore it.
    cautionTerms: !conn.data_handling_terms,
  };
}

// What the admin must TYPE — the short form, per rule 2. short_id is
// `fellow_id.replace(/-/g,'').slice(0,8)` (hyphens stripped) and is
// therefore NOT recoverable back into a UUID by string surgery, which is
// exactly why the expansion below reads the picked member's own fellow_id.
function revokeExpectedTyped(member) {
  return member && typeof member.short_id === 'string' && member.short_id
    ? 'REVOKE-' + member.short_id
    : null;
}

// What the API must RECEIVE — the full-UUID literal. Never shown, never
// prefilled, never derived from what was typed.
function revokeConfirmationFor(member) {
  return member && typeof member.fellow_id === 'string' && member.fellow_id
    ? 'REVOKE-' + member.fellow_id
    : null;
}

function revokeGateState({ member, typed, tokenPresent, busy }) {
  if (busy) return { unlocked: false, reason: 'An operation is already running on this connection.' };
  if (!member) return { unlocked: false, reason: 'Select the member to revoke.' };
  if (!tokenPresent) return { unlocked: false, reason: 'Paste the admin code from your password manager.' };
  const expected = revokeExpectedTyped(member);
  if (!expected) return { unlocked: false, reason: 'This member has no usable short id — it cannot be revoked from here.' };
  if (String(typed == null ? '' : typed).trim() !== expected) {
    return { unlocked: false, reason: 'Type ' + expected + ' exactly to unlock.' };
  }
  if (!revokeConfirmationFor(member)) {
    return { unlocked: false, reason: 'This member has no usable fellow id — it cannot be revoked from here.' };
  }
  return { unlocked: true, reason: null };
}

function freshRevokeAcc() {
  return { result: null, lastMessage: null, errorMessage: null, sawError: false, sawTerminal: false };
}

// See "THE SSE TRAP" above. Returns a NEW accumulator; a frame that
// carries no `result` can never clear one already absorbed.
function absorbRevokeFrame(acc, payload) {
  const next = {
    result: acc.result,
    lastMessage: acc.lastMessage,
    errorMessage: acc.errorMessage,
    sawError: acc.sawError,
    sawTerminal: acc.sawTerminal,
  };
  // v3.99.2: the error frame's catalogue code, so a revoke refused for a dead
  // GitHub token opens Replace token. Only present once an error carried one.
  if (acc.errorCode) next.errorCode = acc.errorCode;
  if (!payload || typeof payload !== 'object') return next;
  const hasResult = !!payload.result && typeof payload.result === 'object';
  const msg = typeof payload.message === 'string' && payload.message ? payload.message : null;

  if (payload.type === 'error') {
    next.sawError = true;
    next.sawTerminal = true;
    if (msg) next.errorMessage = msg;
    if (typeof payload.code === 'string' && payload.code) next.errorCode = payload.code;
    if (hasResult) next.result = payload.result;
    return next;
  }
  if (payload.type === 'done') {
    next.sawTerminal = true;
    if (hasResult) next.result = payload.result;
    else if (msg) next.lastMessage = msg;
    return next;
  }
  if (msg) next.lastMessage = msg;
  return next;
}

// The buffering half of "THE SSE TRAP", extracted so it is EXECUTED by the
// offline suite rather than grepped for. Feeds one decoded text chunk (what
// `dec.decode(value, { stream: true })` produces for one `reader.read()`)
// into a { acc, buf } state, absorbing every complete `data: …` frame it
// completes along the way — a partial frame straddling a chunk boundary
// stays in `buf` for the next call, exactly as the inline version runRevoke
// used to do. `onFrame(acc)` fires once per absorbed frame (not once per
// chunk) so a caller driving the real network stream gets the same
// per-frame progress granularity the old inline loop had.
function consumeRevokeChunk(consumeState, chunk, onFrame) {
  let acc = consumeState.acc;
  let buf = consumeState.buf + chunk;
  const events = buf.split('\n\n');
  buf = events.pop();
  for (const ev of events) {
    if (!ev.startsWith('data:')) continue;
    let payload;
    try { payload = JSON.parse(ev.slice(5).trim()); } catch { continue; }
    acc = absorbRevokeFrame(acc, payload);
    if (typeof onFrame === 'function') onFrame(acc);
  }
  return { acc, buf };
}

// MEDIUM-4 (audit): the whole-stream replay, callable from the offline
// suite with NO network/DOM. It contains the entire "keep going" decision
// for a revoke stream: there is no early exit here on `acc.sawTerminal` —
// every chunk in `chunks` is fed through consumeRevokeChunk unconditionally,
// so a fixture shaped [done-with-no-result, done-with-result] proves the
// SECOND terminal frame — the one carrying the real result — is never
// dropped. runRevoke's real reader loop delegates its "keep reading" test
// to `reader.read()`'s own `done` flag alone (see below) and has NO other
// early-exit path, so this function is not a parallel re-implementation of
// that decision — it IS that decision, lifted out of the network loop so it
// can be driven by a fixture. The audit's exact regression —
// `if (acc.sawTerminal) { streamDone = true; break; }` inserted into this
// loop — is exactly what a mutation test against this function must catch;
// a source regex checking for the literal string "break outer" or for
// `if (done) break;`'s presence could not, and did not.
function consumeRevokeStream(chunks) {
  let state = { acc: freshRevokeAcc(), buf: '' };
  for (const chunk of chunks) state = consumeRevokeChunk(state, chunk);
  return state.acc;
}

// Every per-category failure field the v3.6.2 backend can report, turned
// into rows. This function is the ONLY reason those fields are not dead
// data; renderRevokeOutcomeHtml() renders whatever it returns.
function revokeFailureLines(result) {
  const lines = [];
  if (!result || typeof result !== 'object') return lines;
  const detailOf = (o) => (o && typeof o.error === 'string' && o.error ? o.error : 'unknown error');

  const cf = Array.isArray(result.contributions_failed) ? result.contributions_failed : [];
  if (cf.length > 0) {
    lines.push({
      label: cf.length + ' contribution file' + (cf.length === 1 ? '' : 's') + ' could NOT be deleted — still in shared storage',
      detail: cf.map((f) => (f && f.submission_id ? String(f.submission_id).slice(0, 8) + '… — ' : '') + detailOf(f)).join(' · '),
    });
  }
  if (result.digest_failed) {
    lines.push({ label: 'The member’s digest cache could NOT be deleted', detail: detailOf(result.digest_failed) });
  }
  const pf = Array.isArray(result.pages_failed) ? result.pages_failed : [];
  if (pf.length > 0) {
    lines.push({
      label: pf.length + ' shared wiki page' + (pf.length === 1 ? '' : 's') + ' could NOT be checked or deleted — they may still carry this member’s content',
      detail: pf.map((f) => (f && f.path ? String(f.path) + ' — ' : '') + detailOf(f)).join(' · '),
    });
  }
  // rebuild_ok is deliberately read out of audit_record: it is NOT a
  // top-level result field (checked against sharedbrain-revoke.js's
  // baseResult and abortResult, and against the documented shape in
  // docs/shared-brain-admin.md) and inventing a top-level one here would
  // read as `undefined` forever — a row that could never fire.
  const rec = result.audit_record && typeof result.audit_record === 'object' ? result.audit_record : null;
  if (rec && rec.rebuild_ok === false) {
    lines.push({
      label: 'The rebuild FAILED',
      detail: 'The erasure ran, but the shared wiki is missing the deleted pages until a rebuild succeeds. Re-running this revocation is safe — every step is idempotent.',
    });
  }
  const prf = typeof result.pages_rebuild_failed === 'number' ? result.pages_rebuild_failed : 0;
  if (prf > 0) {
    lines.push({
      label: prf + ' page' + (prf === 1 ? '' : 's') + ' failed to write during the rebuild',
      detail: 'The erasure is unaffected, but the shared wiki is incomplete until a further Combine succeeds.',
    });
  }
  if (result.state_reset_failed) {
    lines.push({
      label: 'The Combine watermark could not be reset',
      detail: detailOf(result.state_reset_failed) + ' — reported for completeness; this is not an erasure failure.',
    });
  }
  if (result.audit_failed) {
    lines.push({
      label: 'The erasure was NOT written to the audit log',
      detail: detailOf(result.audit_failed) + ' — you have no permanent record of this revocation.',
    });
  }
  return lines;
}

// marker_active is the field to act on: is cohort synthesis blocked right
// now? marker_cleared is deliberately NOT reinterpreted here — a `null`
// means "no marker was ever written", and rendering that as "synthesis
// blocked" would raise a cohort-wide alarm for a request that failed input
// validation and touched nothing.
function revokeMarkerNotice(result) {
  if (!result || typeof result !== 'object') return null;
  if (result.marker_active === true) {
    return {
      tone: 'danger',
      text: 'Combine is BLOCKED right now — the revocation-in-progress marker is still set, so every member’s ordinary Combine is being refused. Re-run this revocation (safe — every step is idempotent) to clear it.',
    };
  }
  if (result.marker_active === null || result.marker_active === undefined) {
    return {
      tone: 'warning',
      text: 'Whether Combine is blocked is UNKNOWN — the in-progress marker write itself failed, so a partial commit cannot be ruled out. If members report Combine refusing, that is why.',
    };
  }
  return { tone: 'ok', text: 'Combine is not blocked (the in-progress marker is clear).' };
}

// An ABORT writes no audit line at all. Saying nothing would let an admin
// assume one exists, so the "no record" case is stated explicitly.
function revokeAuditNotice(result) {
  if (!result || typeof result !== 'object') return null;
  if (result.audit_failed) {
    return { tone: 'danger', text: 'No audit record: the erasure could not be written to state/revocations.jsonl.' };
  }
  if (result.audit_record) {
    return { tone: 'ok', text: 'Recorded in the revocation audit log (state/revocations.jsonl).' };
  }
  return { tone: 'warning', text: 'No audit record was written for this attempt — a run that aborts before the erasure steps writes no log line at all.' };
}

// THE CLASSIFIER. Success is a NARROW conjunction and everything else
// falls to the honest side. v3.6.1 records a `default:` arm that fell into
// the cheerful branch; the direction of the default is the whole lesson,
// so an unrecognised/absent shape here degrades to "not proven", never to
// "complete".
function classifyRevokeOutcome(acc) {
  const result = acc && acc.result && typeof acc.result === 'object' ? acc.result : null;
  const transport = acc && typeof acc.errorMessage === 'string' && acc.errorMessage ? acc.errorMessage : null;

  if (!result) {
    return {
      tone: 'danger',
      headline: 'Revocation did not report a result — treat this member’s data as NOT erased.',
      // L4 (audit): this is a fallback — transport error text, or whatever
      // progress message happened to be last (which can itself be
      // success-shaped prose, e.g. "Revocation complete" cut off before the
      // structured result that would have confirmed it). summaryFromServer
      // stays false on this whole branch so the render never labels it
      // quotable.
      summary: transport || (acc && acc.lastMessage) || 'The revocation stream ended without a result.',
      summaryFromServer: false,
      erasureLine: 'Erasure NOT confirmed. Do not certify this revocation. Re-running it is safe — every step is idempotent.',
      lines: [],
      marker: null,
      audit: null,
      certifiable: false,
      sawError: !!(acc && acc.sawError),
    };
  }

  const erasureComplete = result.erasure_complete === true;
  const erasureDenied = result.erasure_complete === false;
  const clean = result.ok === true && result.partial !== true;

  let tone, headline, erasureLine;
  if (erasureDenied) {
    tone = 'danger';
    headline = '⚠ ERASURE INCOMPLETE — this member’s data has NOT been fully removed.';
    erasureLine = 'Do NOT report this erasure as complete to the data subject. Resolve the problems below and re-run the revocation.';
  } else if (!erasureComplete) {
    // erasure_complete absent/null: the server did not assert completeness,
    // so neither do we.
    tone = 'warning';
    headline = 'Erasure completeness was NOT confirmed by the server.';
    erasureLine = 'Do not certify this revocation — the response carried no erasure_complete verdict. Re-running it is safe.';
  } else if (!clean) {
    tone = 'warning';
    headline = 'Erasure completed, but the revocation did NOT finish cleanly.';
    erasureLine = 'The member’s data IS gone, but do NOT certify this revocation until the problems below are resolved.';
  } else {
    tone = 'success';
    headline = 'Revocation complete.';
    erasureLine = 'The member’s data has been erased. Next: tell every member to press Get updates so their read-only copies drop the erased content, and remove the person as a GitHub collaborator so they cannot send again.';
  }

  const hasServerSummary = typeof result.summary === 'string' && !!result.summary;

  return {
    tone,
    headline,
    // The server owns this wording. Preferred outright over anything
    // composed here — see the field-to-pixel trace above.
    summary: hasServerSummary ? result.summary : (transport || 'No summary was returned.'),
    // L4 (audit): true ONLY when `summary` above is actually quoting
    // result.summary. The transport-error / "no summary" fallbacks are not
    // server-authored prose and must never be labelled quotable either.
    summaryFromServer: hasServerSummary,
    erasureLine,
    lines: revokeFailureLines(result),
    marker: revokeMarkerNotice(result),
    audit: revokeAuditNotice(result),
    certifiable: tone === 'success',
    // L5 (audit): recorded on freshRevokeAcc/absorbRevokeFrame but never
    // reached the outcome the UI reads — carried through so a stream that
    // reported an error frame partway through (even one recovered by a
    // later terminal `done` with a clean result) is visible to the admin,
    // not silently dropped.
    sawError: !!(acc && acc.sawError),
    counts: {
      contributionsDeleted: typeof result.contributions_deleted === 'number' ? result.contributions_deleted : null,
      pagesDeleted: typeof result.pages_deleted === 'number' ? result.pages_deleted : null,
      pagesRebuilt: typeof result.pages_rebuilt === 'number' ? result.pages_rebuilt : null,
    },
  };
}

// Pure string renderer — no DOM, so the suite can assert that a given
// backend field reaches the actual markup rather than trusting a source
// regex that a field is "consumed somewhere".
function renderRevokeOutcomeHtml(outcome) {
  if (!outcome) return '';
  const toneClass = outcome.tone === 'success' ? 'sb-outcome-ok'
    : outcome.tone === 'warning' ? 'sb-outcome-warn'
    : 'sb-outcome-danger';
  const glyph = outcome.tone === 'success' ? icon('check', 14) : icon('alertTriangle', 14);

  const c = outcome.counts || {};
  const countsRow = (c.contributionsDeleted !== null && c.contributionsDeleted !== undefined)
    ? '<div class="sb-outcome-counts">' +
        escapeHtml(c.contributionsDeleted + ' contribution' + (c.contributionsDeleted === 1 ? '' : 's') + ' deleted · ' +
          c.pagesDeleted + ' page' + (c.pagesDeleted === 1 ? '' : 's') + ' removed · ' + c.pagesRebuilt + ' rebuilt') +
      '</div>'
    : '';

  const linesHtml = outcome.lines && outcome.lines.length
    ? '<ul class="sb-outcome-lines">' + outcome.lines.map((l) =>
        '<li><span class="sb-outcome-line-label">' + escapeHtml(l.label) + '</span>' +
        (l.detail ? '<span class="sb-outcome-line-detail">' + escapeHtml(l.detail) + '</span>' : '') + '</li>'
      ).join('') + '</ul>'
    : '';

  const noticeHtml = (n) => n
    ? '<div class="sb-outcome-notice sb-outcome-notice-' + escapeHtml(n.tone) + '">' + escapeHtml(n.text) + '</div>'
    : '';

  // L5 (audit): certifiable and sawError render here — the only place that
  // reads them outside the test file.
  const certifyNotice = outcome.certifiable
    ? { tone: 'ok', text: 'Certifiable: this result is safe to certify to the data subject as a completed erasure.' }
    : null;
  const streamErrorNotice = outcome.sawError
    ? {
        tone: 'warning',
        text: outcome.tone === 'success'
          ? 'An error frame was reported partway through this stream, even though the run went on to report success above — re-check the details before certifying.'
          : 'An error frame was reported partway through this stream, consistent with the outcome above.',
      }
    : null;

  // L4 (audit): only label the quoted text "the wording to quote" when it
  // is genuinely result.summary from the server — never leftover progress
  // prose or a transport error, which can read as success-shaped even when
  // the tone above correctly says otherwise.
  const summaryLabel = outcome.summaryFromServer
    ? 'Server summary (the wording to quote)'
    : 'Last message received (not a confirmed result — do not quote this)';

  return (
    '<div class="sb-outcome ' + toneClass + '" role="status" aria-live="polite">' +
      '<div class="sb-outcome-headline">' + glyph + '<span>' + escapeHtml(outcome.headline) + '</span></div>' +
      '<div class="sb-outcome-erasure">' + escapeHtml(outcome.erasureLine) + '</div>' +
      noticeHtml(certifyNotice) +
      countsRow +
      linesHtml +
      noticeHtml(streamErrorNotice) +
      noticeHtml(outcome.marker) +
      noticeHtml(outcome.audit) +
      '<details class="sb-outcome-raw"><summary>' + escapeHtml(summaryLabel) + '</summary>' +
        '<p class="sb-outcome-summary">' + escapeHtml(outcome.summary) + '</p>' +
      '</details>' +
    '</div>'
  );
}

// Scrolls the just-rendered revoke outcome into view if it landed
// off-screen. A no-op when it's already fully in the viewport — same
// "already visible = don't yank the page" reasoning as domains.js's own
// revealMessage() (see that file's comment for the full origin story); not
// lifted into a shared helper on purpose, since one hand-maintained copy of
// a small DOM check drifting per view is a much smaller risk than the two
// hand-maintained copies of a SECURITY guard that produced the v3.2.0
// CRITICAL — this is not that shape.
//
// MEDIUM-3 (audit): runRevoke's finally block renders the outcome, then —
// when the panel is open — fires loadRevokeMembers(), whose OWN render
// re-expands the (now member-less, reloading) panel underneath the outcome
// that was just drawn, pushing it further down the page with no scroll
// adjustment. A revoke is a GDPR Article 17 erasure the admin must be able
// to see the result of, so this must be called AFTER every re-render that
// can move it — never right after the first render, which is provably too
// early.
function revealInCard(connId, selector) {
  const el = document.querySelector('.sb-card[data-conn-id="' + connId + '"] ' + selector);
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const r = el.getBoundingClientRect();
  if (r.height === 0 && r.width === 0) return false;
  if (r.top >= 0 && r.bottom <= window.innerHeight) return false; // already readable
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center' });
  return true;
}

function revealRevokeOutcome(connId) {
  return revealInCard(connId, '.sb-outcome');
}

// F-09. preserveMainScroll (see render()) keeps the reader where they were,
// which is the right default and is NOT sufficient here: the shown-once
// token appears inside a <details> that may have been collapsed, below a
// card that may be metres long. "Where you were" can be nowhere near the
// one thing that cannot be shown twice. This is the counterpart to that
// rule — the same argument app.js makes for revealInMain existing beside
// preserveMainScroll — and it does nothing when the box is already on
// screen, because moving a page the reader did not ask to move is its own
// defect.
function revealShownAdminToken(connId) {
  // The full view's box, or the Domain page tab's (.sbp-once).
  const moved = revealInCard(connId, '.sb-token-box') || revealInCard(connId, '.sbp-once');
  // The tab (v4.7.0 fix round, minor 2): the press that minted the token
  // moves focus to the box's Copy — the one thing to do next — not to the
  // first row of the tab.
  try {
    const copy = document.querySelector('.sb-card[data-conn-id="' + connId + '"] .sbp-once [data-sb-action="token-copy"]');
    if (copy && typeof copy.focus === 'function') copy.focus();
  } catch { /* not focusable right now */ }
  return moved;
}

// ── Admin controls: render ────────────────────────────────────────────────

function renderAdmin(conn, card, busy, mirrorBusy) {
  const aff = adminAffordances(conn, card);
  if (!aff.show) return '';   // rule 4: read-only members get no admin surface at all

  const open = state.expandedAdmin.has(conn.id);
  return (
    '<details class="sb-card-admin"' + (open ? ' open' : '') + ' data-sb-admin="' + escapeHtml(conn.id) + '">' +
      '<summary>' + icon('lock', 13) + ' Admin controls — admin code &amp; member revocation</summary>' +
      '<div class="sb-admin-body">' + renderAdminBody(conn, card, aff, busy, mirrorBusy) + '</div>' +
    '</details>'
  );
}

/** The admin panel's BODY, shared by the full view's `<details>` above and
 *  the section's "Admin controls" fold row (v3.65.3) — one body, two
 *  wrappers. Rule 4 is decided by the caller's `aff`, never here. */
function renderAdminBody(conn, card, aff, busy, mirrorBusy) {
  return (
    renderAdminToken(card, aff, busy, conn.id) +
    renderInvite(conn, card, busy) +
    (aff.showRevoke
      ? renderRevoke(conn, card, busy, mirrorBusy)
      : '<div class="sb-admin-note">' + icon('alertCircle', 13) +
        '<span>Revoking a member needs an admin code, and this connection has none stored. ' +
        'Only the group admin’s own connection stores one, made when the Shared Brain was created; The Curator ' +
        'can’t add one to an existing connection. Who can change the repository is still decided on GitHub, in the ' +
        'repository’s Settings › Collaborators.</span></div>')
  );
}

function renderAdminToken(card, aff, busy, connId) {
  let html = '<div class="sb-admin-block">';
  html +=
    '<div class="sb-admin-row">' +
      '<div class="sb-admin-row-text">' +
        '<div class="sb-admin-row-title">Admin code</div>' +
        '<p class="sb-admin-hint">' +
          (aff.hasToken
            ? 'Authorises member revocation on this connection. Rotate it if you think it leaked — the current code stops working immediately.'
            : 'Authorises member revocation (GDPR erasure). None is stored for this connection, so there is nothing to rotate: one is made only when a Shared Brain is created.') +
        '</p>' +
      '</div>' +
      (!aff.showRotate || card.rotateConfirmOpen
        ? ''
        : '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="rotate-open"' + (busy ? ' disabled' : '') + '>' +
            (card.acting === 'rotate' ? 'Working…' : escapeHtml(aff.rotateLabel)) +
          '</button>') +
    '</div>';

  if (aff.showRotate && card.rotateConfirmOpen) {
    // v3.43.0: proof of possession. The CURRENT token is typed into a password
    // field and sent in the request body — the same shape and the same
    // discipline as the revoke gate's own token field (read from a password
    // manager, sent once, never stored by this screen, never prefilled).
    html +=
      '<div class="sb-confirm-inline sb-confirm-block">' +
        '<span>' +
          'Rotate the admin code? The CURRENT code stops working immediately — anywhere you stored it becomes invalid, ' +
          'including any other computer you administer this brain from.' +
          ' The new one is shown <strong>once</strong> and never again — have your password manager open before you continue.' +
        '</span>' +
        '<input type="password" class="sb-revoke-input" id="sb-rotate-token-' + escapeHtml(connId || '') + '" ' +
          'placeholder="sbat_… (the current admin code)" autocomplete="off" spellcheck="false">' +
        '<p class="sb-admin-hint">Read the current code from your password manager. Rotation needs it, and a lost admin code can’t be reissued for this connection.</p>' +
        '<div class="sb-confirm-actions">' +
          '<button type="button" class="btn btn-primary btn-xs" data-sb-action="rotate-confirm"' + (busy ? ' disabled' : '') + '>' +
            'Rotate admin code' +
          '</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="rotate-cancel">Cancel</button>' +
        '</div>' +
      '</div>';
  }

  // The shown-once box. Rendered straight from card.shownAdminToken, so a
  // re-render REDRAWS it rather than destroying it — and nothing on this
  // path issues a list refresh (see ensureCard()'s comment). It is cleared
  // only by the admin's own Hide button.
  if (card.shownAdminToken) {
    html +=
      '<div class="sb-token-box">' +
        '<div class="sb-token-warn">' + icon('alertTriangle', 13) +
          // Browser-verified: the token survives every re-render WITHIN this
          // mount, and is discarded when you leave the view (state =
          // freshState() on re-entry — a credential must not outlive the
          // mount that minted it). That is the right behaviour and a silent
          // trap if unstated, so the copy states it.
          '<span>Your admin code — <strong>shown once</strong>. Store it in a password manager now; it authorises member ' +
          'revocation and cannot be displayed again. Leaving this view discards it — you would have to rotate, which invalidates this one.</span>' +
        '</div>' +
        '<code class="sb-token-value mono">' + escapeHtml(card.shownAdminToken) + '</code>' +
        '<div class="sb-token-actions">' +
          '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="token-copy">' + icon('copy', 12) + ' Copy</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="token-hide">I’ve stored it — hide</button>' +
        '</div>' +
      '</div>';
  }

  return html + '</div>';
}

// The invite block. Every class here already exists in views/shared.css
// (which this session does not own) — the neutral .sb-admin-block is used
// as the container rather than the amber .sb-token-box, because the amber
// box means "secret, shown once" and this token is neither.
function renderInvite(conn, card, busy) {
  const aff = inviteAffordance(conn, card);
  if (!aff.show) return '';

  let html = '<div class="sb-admin-block">';
  html +=
    '<div class="sb-admin-row">' +
      '<div class="sb-admin-row-text">' +
        '<div class="sb-admin-row-title">Invite code</div>' +
        '<p class="sb-admin-hint">Share this with anyone joining the brain — it carries the repository, branch and ' +
        'data-handling terms, and no credentials. It never expires and it is the same code everyone else already ' +
        'has, so re-showing it is safe. They still need a GitHub collaborator invitation and their own GitHub token.</p>' +
      '</div>' +
      (card.inviteOpen
        ? '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="invite-hide">Hide</button>'
        : '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="invite-show"' + (busy ? ' disabled' : '') + '>' +
            (card.inviteLoading ? 'Working…' : 'Show invite code') +
          '</button>') +
    '</div>';

  if (card.inviteOpen) {
    if (card.inviteError) {
      html +=
        '<div class="sb-admin-note sb-admin-note-danger" style="margin-top:10px">' + icon('alertCircle', 13) +
        '<span>' + escapeHtml(card.inviteError) + '</span></div>' + errorDetailHtml(card.inviteError);
    } else if (card.inviteLoading || !card.inviteToken) {
      html += '<p class="sb-admin-hint" style="margin-top:10px">Re-deriving the invite code…</p>';
    } else {
      html +=
        '<div style="margin-top:10px;display:flex;flex-direction:column;gap:9px">' +
          (aff.cautionTerms
            ? '<div class="sb-token-warn">' + icon('alertTriangle', 13) +
              '<span>This connection was set up before the data-handling choice was recorded, so the invite code above ' +
              'uses the default <strong>contributor retains copyright</strong> terms. If this brain actually runs on ' +
              'the organisational (IP transfer) terms, share your originally issued code instead — this one would ' +
              'show a joining member the wrong consent text.</span></div>'
            : '') +
          '<code class="sb-token-value mono">' + escapeHtml(card.inviteToken) + '</code>' +
          '<div class="sb-token-actions">' +
            '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="invite-copy">' + icon('copy', 12) + ' Copy</button>' +
          '</div>' +
        '</div>';
    }
  }

  return html + '</div>';
}

function renderRevoke(conn, card, busy, mirrorBusy) {
  let html = '<div class="sb-admin-block sb-admin-block-danger">';
  html +=
    '<div class="sb-admin-row">' +
      '<div class="sb-admin-row-text">' +
        '<div class="sb-admin-row-title">Revoke a member <span class="sb-irreversible-pill">irreversible</span></div>' +
        '<p class="sb-admin-hint">GDPR Article 17. Permanently erases this member’s submissions and every shared wiki page ' +
        'carrying their provenance, then rebuilds the shared wiki from the remaining members. This cannot be undone.</p>' +
      '</div>' +
      (card.revokeOpen
        ? '<button type="button" class="btn btn-ghost btn-xs" data-sb-action="revoke-close"' + (card.acting === 'revoke' ? ' disabled' : '') + '>Close</button>'
        : '<button type="button" class="btn btn-secondary btn-xs" data-sb-action="revoke-open"' + (busy || mirrorBusy ? ' disabled' : '') + '>Revoke a member…</button>') +
    '</div>';

  if (card.revokeOpen) html += renderRevokePanel(conn, card, busy, mirrorBusy);
  if (card.revokeOutcome) html += renderRevokeOutcomeHtml(card.revokeOutcome);

  return html + '</div>';
}

function selectedMemberOf(card) {
  const m = card.revokeMembers;
  if (!m || typeof m !== 'object' || m === 'loading' || !Array.isArray(m.members)) return null;
  return m.members.find((x) => x && x.fellow_id === card.revokeSelectedFellowId) || null;
}

// The ENTIRE state transition for picking a member in the revoke panel,
// factored out of its DOM `change` listener so it can be called directly.
//
// MEDIUM-5 (audit): the old guard was a whole-FILE regex for the literal
// string `card.revokeTyped = '';`, which occurs at three unrelated sites
// (here, revoke-close, and runRevoke's own post-run reset) — so a mutation
// that made member SELECTION prefill the confirmation (defeating the
// accident gate outright: with a token already pasted, one click would
// leave the irreversible button one click from firing) still matched the
// regex and stayed green. Calling this function and asserting its OUTPUT
// is what actually proves the invariant.
function selectRevokeMember(card, fellowId) {
  card.revokeSelectedFellowId = fellowId;
  // Deliberately does NOT prefill the confirmation — picking a member must
  // never fill in the phrase that unlocks an irreversible write.
  card.revokeTyped = '';
  return card;
}

function renderRevokePanel(conn, card, busy, mirrorBusy, opts) {
  const m = card.revokeMembers;
  if (m === null || m === 'loading') {
    return '<div class="sb-admin-note">Loading the member list from the shared repo…</div>';
  }
  if (m.error) {
    return '<div class="sb-admin-note sb-admin-note-danger">' + icon('alertTriangle', 13) +
      '<span>Could not load the member list: ' + escapeHtml(m.error) + '</span></div>' + errorDetailHtml(m.error);
  }
  const members = Array.isArray(m.members) ? m.members : [];
  if (members.length === 0) {
    return '<div class="sb-admin-note">No contributions have been made to this brain yet — there is nobody to revoke.</div>';
  }

  if (card.acting === 'revoke') {
    return '<div class="sb-admin-note">' + icon('alertTriangle', 13) +
      '<span>' + escapeHtml(card.revokeProgress || 'Revocation running — do not close the app.') + '</span></div>';
  }

  const selected = selectedMemberOf(card);
  const gate = revokeGateState({
    member: selected,
    typed: card.revokeTyped,
    tokenPresent: card.revokeTokenPresent,
    busy: busy || mirrorBusy,
  });
  const expected = revokeExpectedTyped(selected);

  const memberRows = members.map((mem) => {
    const isSelf = !!(m.selfFellowId && mem.fellow_id === m.selfFellowId);
    // The Domain page's tab names a member as a person reads them (v4.7.0 fix
    // round, minor 3: no id in Simple); the full view keeps its own words.
    const who = opts && typeof opts.whoOf === 'function' ? opts.whoOf(mem)
      : mem.display_name ? mem.display_name + ' (' + mem.short_id + '…)' : 'fellow ' + mem.short_id + '…';
    const subs = typeof mem.submissions === 'number' ? mem.submissions : 0;
    // v3.72.1 (F8): `pages` is DISTINCT pages (a page re-pushed three times
    // is one), and the date is the contributor's own app's claim, read from
    // the payload — worded as reported, since an admin reads it while
    // deciding a revocation.
    const pages = typeof mem.pages === 'number' ? mem.pages : 0;
    const meta = subs + ' submission' + (subs === 1 ? '' : 's') +
      ' · ' + pages + ' distinct page' + (pages === 1 ? '' : 's') +
      ' · ' + (mem.last_contributed_at ? 'last contribution dated ' + formatRelativeTime(mem.last_contributed_at, 'never') + ' (as reported)' : 'no contribution date reported');
    return (
      '<label class="sb-member-row' + (card.revokeSelectedFellowId === mem.fellow_id ? ' selected' : '') + '">' +
        '<input type="radio" name="sb-revoke-' + escapeHtml(conn.id) + '" value="' + escapeHtml(mem.fellow_id) + '"' +
          (card.revokeSelectedFellowId === mem.fellow_id ? ' checked' : '') + ' data-sb-member="' + escapeHtml(mem.fellow_id) + '">' +
        '<span class="sb-member-text">' +
          '<span class="sb-member-who">' + escapeHtml(who) + (isSelf ? '<span class="sb-member-self">YOU</span>' : '') + '</span>' +
          '<span class="sb-member-meta">' + escapeHtml(meta) + '</span>' +
        '</span>' +
      '</label>'
    );
  }).join('');

  return (
    '<div class="sb-revoke-panel">' +
      '<div class="sb-revoke-step">' +
        '<div class="sb-revoke-step-label">1 · Who</div>' +
        '<div class="sb-member-list">' + memberRows + '</div>' +
        '<p class="sb-admin-hint">Identity comes from the shared repo’s own storage paths, not from anything a member’s payload claims about itself.</p>' +
      '</div>' +
      '<div class="sb-revoke-step">' +
        '<div class="sb-revoke-step-label">2 · Admin code</div>' +
        '<input type="password" class="sb-revoke-input mono" id="sb-revoke-token-' + escapeHtml(conn.id) + '" data-sb-secret ' +
          'placeholder="sbat_…" autocomplete="off" spellcheck="false" data-sb-input="token">' +
        '<p class="sb-admin-hint">Read from your password manager. It is sent once, in the request body, and is never stored by this screen.</p>' +
      '</div>' +
      '<div class="sb-revoke-step">' +
        '<div class="sb-revoke-step-label">3 · Confirm</div>' +
        '<input type="text" class="sb-revoke-input mono" id="sb-revoke-confirm-' + escapeHtml(conn.id) + '" ' +
          'placeholder="' + escapeHtml(selected ? 'Type ' + expected : 'Select a member first') + '" ' +
          'value="' + escapeHtml(card.revokeTyped || '') + '" autocomplete="off" spellcheck="false" data-sb-input="confirm">' +
        '<p class="sb-admin-hint">' +
          (selected
            ? 'Type <span class="mono">' + escapeHtml(expected) + '</span> exactly. It is deliberately not filled in for you.'
            : 'Pick a member above and the exact phrase to type will appear here.') +
        '</p>' +
      '</div>' +
      '<div class="sb-revoke-go">' +
        '<button type="button" class="btn btn-danger-solid" data-sb-action="revoke-run"' + (gate.unlocked ? '' : ' disabled') + '>' +
          icon('trash', 14) + ' Permanently revoke this member' +
        '</button>' +
        (gate.reason ? '<span class="sb-revoke-gate-reason">' + escapeHtml(gate.reason) + '</span>' : '') +
      '</div>' +
    '</div>'
  );
}

// Typing must NOT trigger a full render(): setMain() replaces innerHTML
// wholesale, which would destroy the focused field mid-keystroke and empty
// the password input on every character. So the gate's two visible effects
// — the danger button's disabled state and the reason line — are patched in
// place from the SAME revokeGateState() the render uses, so the two can
// never disagree about whether the button should be live.
function updateRevokeGateUi(cardEl, connId) {
  const card = ensureCard(connId);
  const conn = findConnection(connId);
  const mirrorDomain = mirrorDomainFor(conn);
  const gate = revokeGateState({
    member: selectedMemberOf(card),
    typed: card.revokeTyped,
    tokenPresent: card.revokeTokenPresent,
    busy: !!card.acting || (!!mirrorDomain && isDomainWriteBusy(mirrorDomain)),
  });
  const btn = cardEl.querySelector('button[data-sb-action="revoke-run"]');
  if (btn) btn.disabled = !gate.unlocked;
  const reason = cardEl.querySelector('.sb-revoke-gate-reason');
  if (reason) reason.textContent = gate.reason || '';
}

// ── Admin controls: actions ───────────────────────────────────────────────

// The three 403 codes POST /:id/admin-token/rotate can answer with, as plain
// sentences. The route's own `error` strings are long-form guidance aimed at
// any consumer; the card says the one thing that happened. Keyed on `code`, so
// neither side's wording can drift the other's out from under it.
const ROTATE_403_COPY = {
  no_admin_token: 'This connection has no admin code.',
  admin_token_required: 'Enter the current admin code to rotate it.',
  admin_token_mismatch: 'That is not the current admin code.',
};

async function onRotateAdminToken(token, connId) {
  const card = ensureCard(connId);
  if (card.acting) {
    card.message = 'An operation is already running on this connection — wait for it to finish.';
    card.error = true;
    render(token);
    return;
  }
  const conn = findConnection(connId);
  const aff = adminAffordances(conn, card);
  if (!aff.showRotate) return;   // rule 4, enforced at the action too, not only in the render

  // v3.43.0: proof of possession. Read the live input rather than any cached
  // flag — the same re-read runRevoke() does, and for the same reason: an
  // unrelated re-render can empty the field, and a doomed request is better
  // refused here than turned into a confusing 403.
  const currentEl = document.getElementById('sb-rotate-token-' + connId);
  const currentToken = currentEl ? currentEl.value.trim() : '';
  if (!currentToken) {
    card.message = ROTATE_403_COPY.admin_token_required;
    card.error = true;
    render(token);
    return;
  }

  card.rotateConfirmOpen = false;
  card.acting = 'rotate';
  card.message = 'Rotating the admin code…';
  card.error = false;
  render(token);

  try {
    const res = await fetch('/api/sharedbrain/' + connId + '/admin-token/rotate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ admin_token: currentToken }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok !== true || typeof data.admin_token !== 'string' || !data.admin_token) {
      // The three 403 codes are rendered as plain sentences. The code is read,
      // never the server's prose — the prose is long-form guidance for the
      // route's own consumers, and a card that pattern-matched it would drift
      // the moment either side was reworded.
      const plain = data && ROTATE_403_COPY[data.code];
      throw plain ? new Error(plain) : errorFromResponse(res, data, 'The admin code could not be rotated.');
    }
    // Deliberately NOT gated on isCurrentMount: `card` is this mount's own
    // object and `state` is replaced wholesale on re-entry, so writing here
    // touches a detached object on an abandoned mount and nothing else. The
    // render call below IS gated.
    card.shownAdminToken = data.admin_token;
    card.adminTokenProvisioned = true;
    card.message = 'Admin code rotated. The previous code no longer works.';
    card.error = false;
  } catch (err) {
    card.message = plainError(err);
    card.error = true;
  } finally {
    card.acting = null;
    // NO refreshConnections() here, on purpose — see ensureCard()'s comment.
    // A list reload that errored would flip renderEnabled() to its error
    // branch, which renders no cards, taking the shown-once token off screen
    // before it could be copied.
    if (isCurrentMount(token)) {
      state.expandedAdmin.add(connId);
      render(token);
      // AFTER the render, so it measures the box that now exists.
      revealShownAdminToken(connId);
    }
  }
}

// ── A COPY CONFIRMATION IS A TOAST (v3.67.2) ──────────────────────────────
// The one app-wide pattern for a message that results from an action
// (shared/toast.js). The token itself stays on the card, exactly as before;
// only the sentence confirming the copy moves, so it goes away on its own
// instead of standing on the card until the next action. A FAILED copy still
// writes `card.message` — it tells the user to select the token by hand, and
// that instruction must stay beside the token for as long as they need it.
function copiedToast(token, card, connId, action) {
  card.message = null;
  card.error = false;
  if (isCurrentMount(token)) render(token);
  answerCopy(connId, action, true);
}

/** D10: the pressed copy control answers on itself (the card repaints first, so it is found again). */
function answerCopy(connId, action, ok) {
  try {
    const b = document.querySelector('.sb-card[data-conn-id="' + String(connId).replace(/["\\]/g, '') + '"] [data-sb-action="' + action + '"]');
    if (b) markCopied(b, ok);
  } catch { /* nothing to answer on */ }
}

// Copy must never be able to lose the token: the value is read from card
// state (not the DOM), and neither the success nor the failure path clears
// card.shownAdminToken or re-renders the box away. A failed clipboard write
// says so, and the token stays on screen to be selected by hand.
function copyShownAdminToken(token, connId) {
  const card = ensureCard(connId);
  const value = card.shownAdminToken;
  if (!value) return;
  const done = (msg, isError) => {
    card.message = msg;
    card.error = !!isError;
    if (isCurrentMount(token)) render(token);
  };
  writeClipboard(value).then((ok) => {
    if (ok) { copiedToast(token, card, connId, 'token-copy'); return; }
    done('Could not copy automatically — select the code below and copy it by hand.', true);
    answerCopy(connId, 'token-copy', false);
  });
}

// Deliberately does NOT take card.acting: this reads the collective's
// contribution records and writes nothing, so it must neither block a Push
// nor be blocked by one. Re-entry is refused on its own flag, exactly as
// onShowInvite does.
async function onCheckStoredToken(token, connId) {
  const card = ensureCard(connId);
  if (card.tokenChecking) return;
  const conn = findConnection(connId);
  if (!tokenCheckApplies(conn)) return;   // re-checked at the ACTION, not only in the render

  const repoLabel = conn.github_repo_owner + '/' + conn.github_repo_name;
  card.tokenChecking = true;
  card.tokenCheck = null;
  render(token);

  let outcome;
  try {
    const res = await fetch('/api/sharedbrain/' + connId + '/members');
    const data = await res.json().catch(() => ({}));
    // V-3 (a): the token check IS the members read, so its answer also
    // refreshes Team's brain's people reading and token verdict (one read).
    if (tb && tb.people) {
      const t = data && data.token && typeof data.token === 'object' && typeof data.token.verdict === 'string'
        ? TM.tokenForConnection(conn, { verdict: data.token.verdict, checked_at: typeof data.token.checked_at === 'string' ? data.token.checked_at : new Date().toISOString() }) : null;
      if (res.ok && Array.isArray(data.members)) {
        const v = { members: data.members, self: data.self_fellow_id || null, at: new Date().toISOString(), token: t };
        tb.people[connId] = v;
        teamCache.people[connId] = v;
      } else if (t && tb.people[connId] && typeof tb.people[connId] === 'object') {
        tb.people[connId] = { ...tb.people[connId], token: t };
      }
    }
    outcome = res.ok && data && data.token && data.token.verdict === 'read-only' && conn.read_only !== true
      ? readOnlyCheck(repoLabel)
      : res.ok
      ? classifyTokenCheck({ ok: true, memberCount: Array.isArray(data.members) ? data.members.length : 0, repoLabel })
      : classifyTokenCheck({ ok: false, error: data && data.error, detail: data && data.detail, code: data && data.code, repoLabel });
  } catch (err) {
    outcome = classifyTokenCheck({ ok: false, error: err.message, code: err.code, repoLabel });
  }
  card.tokenChecking = false;
  card.tokenCheck = outcome;
  card.tokenCheckAt = new Date().toISOString();
  if (isCurrentMount(token)) render(token);
}

// POST /api/sharedbrain/:id/token (v3.99.2). The token is read from the
// field and cleared from state and the field BEFORE the request, so only this
// call's own variable holds it while GitHub is asked; a refusal asks for it
// again rather than keeping it. Nothing in the answer carries it. Does not
// take card.acting (Push/Pull stay as they are); the server refuses while a
// push, pull, synthesis or revoke is running.
async function onReplaceSharedBrainToken(token, connId) {
  const card = ensureCard(connId);
  if (!card.tokenForm) card.tokenForm = freshTokenForm();
  if (card.tokenForm.submitting) return;
  const conn = findConnection(connId);
  if (!tokenCheckApplies(conn)) return;
  const input = document.getElementById('sb-token-input-' + connId);
  let pat = ((input ? input.value : card.tokenForm.token) || '').trim();
  card.tokenForm.token = '';
  if (input) input.value = '';
  if (!pat) {
    card.tokenForm = { ...card.tokenForm, open: true, focusPending: true,
      error: 'Paste the new GitHub token from GitHub first. Nothing was changed.', detail: null, code: null };
    render(token);
    return;
  }
  card.tokenForm = { ...card.tokenForm, open: true, submitting: true, error: null, detail: null, code: null };
  render(token);
  let res = null;
  let data = null;
  try {
    res = await fetch('/api/sharedbrain/' + encodeURIComponent(connId) + '/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: pat }),
    });
    data = await res.json().catch(() => null);
  } catch (err) {
    res = null;
    data = userMessageFrom(err);
  } finally {
    pat = '';
  }
  if (res && res.ok && data && data.replaced === true) {
    card.tokenForm = freshTokenForm();
    card.tokenCheck = null;
    card.message = 'GitHub token replaced. This Shared Brain uses the new GitHub token from now on; nothing else changed.';
    card.error = false;
    if (isCurrentMount(token)) render(token);
    return;
  }
  const u = res
    ? userMessageFrom(data, { status: res.status, fallback: 'The new GitHub token could not be saved. Nothing was changed.' })
    : data;
  card.tokenForm = { ...card.tokenForm, open: true, submitting: false, focusPending: true,
    error: u.error || 'The new GitHub token could not be saved. Nothing was changed.', detail: u.detail || null, code: u.code || null };
  if (isCurrentMount(token)) render(token);
}

// Re-derive and show the invite token.
//
// Deliberately does NOT set card.acting: this is a pure read that mutates
// nothing on the server (POST /generate-invite is an encoder, and its
// docblock says so), so it must not take the per-connection action lock and
// block a Push, nor be blocked by one. It carries its own inviteLoading
// flag instead, and re-entry is refused on that flag alone.
//
// The response ALSO carries a freshly-minted admin_token — the route mints
// one for the setup wizard's step 2. It is deliberately ignored here, the
// same way the shipping app ignores it: nothing persists it, so reading it
// would only put a live credential on screen that authorises nothing.
async function onShowInvite(token, connId) {
  const card = ensureCard(connId);
  if (card.inviteLoading) return;

  const conn = findConnection(connId);
  const aff = inviteAffordance(conn, card);
  if (!aff.show) return;   // enforced at the action too, not only in the render

  card.inviteOpen = true;
  card.inviteError = null;

  // Already derived on this mount — deterministic, so nothing can have
  // changed it. Show it again without a second round trip.
  if (card.inviteToken) { render(token); return; }

  card.inviteLoading = true;
  render(token);

  try {
    const res = await fetch('/api/sharedbrain/generate-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inviteRequestBody(conn)),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.token !== 'string' || !data.token) {
      throw errorFromResponse(res, data, 'The invite code could not be re-generated.');
    }
    card.inviteToken = data.token;
    card.inviteError = null;
  } catch (err) {
    card.inviteToken = null;
    card.inviteError = plainError(err);
  } finally {
    card.inviteLoading = false;
    if (isCurrentMount(token)) {
      state.expandedAdmin.add(connId);
      render(token);
    }
  }
}

function copyInviteToken(token, connId) {
  const card = ensureCard(connId);
  const value = card.inviteToken;
  if (!value) return;
  const done = (msg, isError) => {
    card.message = msg;
    card.error = !!isError;
    if (isCurrentMount(token)) render(token);
  };
  writeClipboard(value).then((ok) => {
    if (ok) {
      // Step 2 ticks only on a copy that succeeded (final round, N5).
      markInvited(connId);
      copiedToast(token, card, connId, 'invite-copy');
      return;
    }
    done('Could not copy automatically — select the invite code below and copy it by hand.', true);
    answerCopy(connId, 'invite-copy', false);
  });
}

async function loadRevokeMembers(token, connId) {
  const card = ensureCard(connId);
  if (card.revokeMembers === 'loading') return;
  card.revokeMembers = 'loading';
  render(token);
  try {
    // ?surface=admin: only an admin revokes, so a dead token is worded for the
    // admin (the route allow-lists it), not as "leave and re-join".
    const res = await fetch('/api/sharedbrain/' + connId + '/members?surface=admin');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw errorFromResponse(res, data, 'The request did not finish.');
    card.revokeMembers = {
      members: Array.isArray(data.members) ? data.members : [],
      selfFellowId: data.self_fellow_id || null,
    };
  } catch (err) {
    card.revokeMembers = { error: plainError(err) };
  } finally {
    if (isCurrentMount(token)) render(token);
  }
}

// The irreversible one. Guarded exactly like runSseAction(): card.acting
// for a second click on THIS mount, isDomainWriteBusy() for a click on a
// different (possibly abandoned) mount, re-checked here as well as at the
// click. The backend registers `shared-<slug>` for revoke, which is what
// domainsForAction() already returns for anything that is not a push — so
// client and server agree about what counts as busy.
async function runRevoke(token, connId) {
  const card = ensureCard(connId);
  // NIT (audit): siblings (startAction, onRotateAdminToken) surface a
  // message on this exact guard; this one used to be a silent no-op.
  if (card.acting) {
    card.message = 'An operation is already running on this connection — wait for it to finish.';
    card.error = true;
    render(token);
    return;
  }

  const conn = findConnection(connId);
  const aff = adminAffordances(conn, card);
  if (!aff.showRevoke) return;   // rule 4 at the action, not only in the render

  const member = selectedMemberOf(card);

  // Re-read the live inputs. card.revokeTokenPresent is only a boolean, and
  // an unrelated re-render (the cross-view write gate fires one) can empty
  // the password field while leaving that flag set — so the value that is
  // actually sent is read here, and a doomed request is refused locally
  // rather than turned into a confusing 403.
  const tokenEl = document.getElementById('sb-revoke-token-' + connId);
  const adminToken = tokenEl ? tokenEl.value.trim() : '';
  const confirmEl = document.getElementById('sb-revoke-confirm-' + connId);
  const typed = confirmEl ? confirmEl.value : card.revokeTyped;

  const busyDomain = domainsForAction(conn, 'revoke').find((d) => isDomainWriteBusy(d));
  const gate = revokeGateState({
    member,
    typed,
    tokenPresent: adminToken.length >= 16,
    busy: !!busyDomain,
  });
  if (!gate.unlocked) {
    card.revokeTyped = typed;
    card.revokeTokenPresent = adminToken.length >= 16;
    card.message = busyDomain
      ? 'A write (' + (getDomainWriteLabel(busyDomain) || 'write') + ') is already running for ' + busyDomain + ' — wait for it to finish.'
      : gate.reason;
    card.error = true;
    render(token);
    return;
  }

  // Rule 2: the admin typed REVOKE-<short_id>; the API requires the
  // full-UUID literal, built from the PICKED MEMBER's own fellow_id (short_id
  // has its hyphens stripped and cannot be expanded back).
  const confirmation = revokeConfirmationFor(member);
  const fellowId = member.fellow_id;

  card.acting = 'revoke';
  card.revokeOutcome = null;
  card.revokeProgress = 'Starting revocation…';
  card.message = 'Starting revocation…';
  card.error = false;
  state.expandedAdmin.add(connId);
  render(token);

  const releases = domainsForAction(conn, 'revoke').map((d) => beginDomainWrite(d, 'sharedbrain-revoke'));

  let acc = freshRevokeAcc();
  try {
    const res = await fetch('/api/sharedbrain/' + connId + '/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ admin_token: adminToken, fellow_id: fellowId, confirmation }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      // 403 / 400 / 409 land here. Never `(await res.json())` inside a throw —
      // a non-JSON body would surface as "Unexpected token '<'".
      const data = await res.json().catch(() => ({}));
      throw errorFromResponse(res, data, 'Revocation refused.');
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    // MEDIUM-4 (audit): the frame-buffering/absorption logic itself now
    // lives in consumeRevokeChunk/consumeRevokeStream (see their own
    // comments) so the offline suite can drive the exact same code this
    // loop runs. This loop's OWN and ONLY "keep going" decision is
    // `reader.read()`'s `done` flag, right below — there is no other
    // early-exit path here, on purpose.
    let consumeState = { acc, buf: '' };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        // Read to STREAM END — never break on a terminal frame; see
        // "THE SSE TRAP" above.
        if (done) break;
        consumeState = consumeRevokeChunk(consumeState, dec.decode(value, { stream: true }), (frameAcc) => {
          // Live progress line only. Once a terminal frame has been
          // absorbed, sawTerminal flips and this stops overwriting
          // card.message — the outcome rendered from `acc` after the loop
          // takes over instead (see "THE SSE TRAP" for why absorption
          // still continues past that point regardless).
          if (!frameAcc.sawTerminal && frameAcc.lastMessage) {
            card.revokeProgress = frameAcc.lastMessage;
            card.message = frameAcc.lastMessage;
            card.error = false;
            if (isCurrentMount(token)) render(token);
          }
        });
      }
    } finally {
      acc = consumeState.acc;
      reader.cancel().catch(() => {});
    }

    if (!acc.sawTerminal) {
      acc.errorMessage = 'The revocation stream ended without a result — treat this member’s data as NOT erased and re-run the revocation.';
    }
  } catch (err) {
    acc.errorMessage = plainError(err);
  } finally {
    releases.forEach((r) => r());
    const outcome = classifyRevokeOutcome(acc);
    card.revokeOutcome = outcome;
    card.revokeProgress = null;
    card.message = outcome.headline;
    card.error = outcome.tone !== 'success';
    // GitHub refused this computer's token: Replace token opens on this card.
    if (acc.errorCode === 'github-token-rejected') {
      card.tokenForm = { ...(card.tokenForm || freshTokenForm()), open: true, focusPending: true };
    }
    // Terminal beats pending: cleared in the SAME synchronous block that
    // set the final outcome, before the single render below.
    card.acting = null;
    // The token and confirmation are single-use — clear the gate so a second
    // irreversible run needs the whole ceremony again.
    card.revokeTyped = '';
    card.revokeTokenPresent = false;
    card.revokeSelectedFellowId = null;
    card.revokeMembers = null;
    if (isCurrentMount(token)) {
      state.expandedAdmin.add(connId);
      render(token);
      // The member directory was invalidated above, and NOTHING else reloads
      // it — loadRevokeMembers only runs on revoke-open. Found in browser
      // verification: after a refused run the panel sat on "Loading the
      // contributor list…" forever, with no way forward but closing and
      // re-opening it. The reset was right (a stale list after a successful
      // erasure would offer a contributor who no longer exists); leaving the
      // panel with no way to repopulate was the half that was broken.
      //
      // MEDIUM-3 (audit): both of these fire their OWN render() once they
      // resolve, and each of those re-renders can push .sb-outcome further
      // down the page (loadRevokeMembers re-expands the panel underneath
      // it; refreshConnections repaints the whole card list). Reveal the
      // outcome only after every render that can still move it has run —
      // scrolling right after the render above would be provably too early.
      const settling = [];
      if (card.revokeOpen) settling.push(loadRevokeMembers(token, connId).catch(reportAsyncActionFailure));
      // A completed revoke changes what /list reports. Refreshed only on the
      // SUCCESS path — a failed run's outcome panel is the thing the admin
      // must read, and a list error would flip the whole view to its error
      // branch, which renders no cards at all.
      if (outcome.tone === 'success') settling.push(refreshConnections(token).catch(reportAsyncActionFailure));
      // v3.72.1 (F6): a revoke (even a partial one) can erase a contributor —
      // the cohort panel's contributor count and attribution are re-read.
      invalidateCohort(token, connId);
      if (settling.length > 0) {
        Promise.all(settling).then(() => { if (isCurrentMount(token)) revealRevokeOutcome(connId); });
      } else {
        revealRevokeOutcome(connId);
      }
    }
  }
}

// ── Listeners ─────────────────────────────────────────────────────────────

function wireListeners(token) {
  // ONE LISTENER PER NODE (Team's brain, 2026-12-02): view mode repaints by
  // MORPH, which keeps a node that did not change — so a listener added on
  // every paint would stack, and one press would run its action twice. Each
  // binding below marks the node it bound (`bindOnce`); a node a paint
  // replaced is new and unmarked, so it is bound as before.
  const bindOnce = (el, type, fn) => {
    if (!el) return;
    const k = '__sbBound_' + type;
    if (el[k]) return;
    el[k] = true;
    el.addEventListener(type, fn);
  };
  bindOnce(document.getElementById('btn-sb-enable'), 'click', () => onEnableFlag(token));
  // Section mode only — the door to the full view. It NAVIGATES; it does not
  // enable anything, and it posts nowhere (D-G).
  bindOnce(document.getElementById('btn-sb-open-view'), 'click', () => navigate('shared'));
  bindOnce(document.getElementById('btn-sb-retry-list'), 'click', () => { refreshConnections(token); });

  // Wizard entry points — both the empty-state CTAs and the "+ Join
  // another" / "+ Set up another" row once connections exist. onSaved
  // refreshes the connection list the same way any other mutation here
  // does (refreshConnections re-checks isCurrentMount internally).
  const openJoin = () => openSharedBrainWizard('join', { onSaved: () => refreshConnections(token) });
  const openCreate = () => openSharedBrainWizard('create', { onSaved: () => refreshConnections(token) });
  bindOnce(document.getElementById('btn-sb-join'), 'click', openJoin);
  bindOnce(document.getElementById('btn-sb-create'), 'click', openCreate);
  bindOnce(document.getElementById('btn-sb-join-2'), 'click', openJoin);
  bindOnce(document.getElementById('btn-sb-create-2'), 'click', openCreate);

  document.querySelectorAll('.sb-card[data-conn-id]').forEach((cardEl) => {
    const connId = cardEl.dataset.connId;
    cardEl.querySelectorAll('button[data-sb-action]').forEach((btn) => {
      bindOnce(btn, 'click', () => {
        // v4.7.0: a control that cannot run right now is aria-disabled (focus
        // stays on it) rather than disabled; its press does nothing.
        if (btn.getAttribute('aria-disabled') === 'true') return;
        const action = btn.dataset.sbAction;
        const card = ensureCard(connId);
        const last = sbLastActionOf(action);
        if (last) card.lastAction = last;
        if (inSection()) sbFocusWant = sbFocusAfterPress(card, connId, action, btn.getAttribute('data-sb-key'));
        else { teamOneConfirm(action); teamWantFocus(btn, connId, action); }
        onCardButton(token, connId, action);
      });
    });
  });

  // v4.7.0: the Shared Brain tab's own presses (Join, Start, the checklist's
  // invite helper, Turn on Pro, a member's Revoke…, the retries).
  if (inSection() && hostCtx.el && typeof hostCtx.el.querySelectorAll === 'function') {
    hostCtx.el.querySelectorAll('button[data-sb-act], button[data-sb-revoke-member]').forEach((btn) => {
      bindOnce(btn, 'click', () => {
        if (btn.getAttribute('aria-disabled') === 'true') return;
        const root = typeof btn.closest === 'function' ? btn.closest('.sb-card[data-conn-id]') : null;
        const connId = root ? root.getAttribute('data-conn-id') : null;
        onTabAct(token, connId, btn.hasAttribute('data-sb-revoke-member') ? 'revoke-member' : btn.getAttribute('data-sb-act'), btn);
      });
    });
  }

  // Replace token's field (v3.99.2). What was typed is restored as a DOM
  // PROPERTY (never a value attribute) so a repaint does not lose it; the
  // panel takes the focus once per rejection it opened for, or when opened.
  document.querySelectorAll('input[data-sb-token-input]').forEach((input) => {
    const connId = input.dataset.sbTokenInput;
    const card = ensureCard(connId);
    input.value = (card.tokenForm && card.tokenForm.token) || '';
    bindOnce(input, 'input', () => { card.tokenForm.token = input.value; });
    bindOnce(input, 'keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); onReplaceSharedBrainToken(token, connId).catch(reportAsyncActionFailure); }
    });
    const f = card.tokenForm;
    const key = tokenRejectionKey(card);
    if (!input.disabled && (f.focusPending || (key && f.focusedKey !== key))) {
      f.focusPending = false;
      if (key) f.focusedKey = key;
      try { input.focus(); } catch { /* not focusable right now */ }
    }
  });

  document.querySelectorAll('.sb-card-skips[data-sb-skips]').forEach((el) => {
    bindOnce(el, 'toggle', () => {
      const id = el.dataset.sbSkips;
      if (el.open) state.expandedSkips.add(id); else state.expandedSkips.delete(id);
    });
  });

  document.querySelectorAll('.sb-card-admin[data-sb-admin]').forEach((el) => {
    bindOnce(el, 'toggle', () => {
      const id = el.dataset.sbAdmin;
      if (el.open) state.expandedAdmin.add(id); else state.expandedAdmin.delete(id);
    });
  });

  // Revoke gate inputs. The confirmation text is kept in card state (it is
  // not a secret) so a re-render preserves it; the admin token is NOT —
  // only the boolean "is something long enough typed" is recorded, and the
  // value itself never leaves the DOM until runRevoke() reads it for the
  // one request body. See runRevoke()'s own comment for the re-read.
  document.querySelectorAll('.sb-card[data-conn-id]').forEach((cardEl) => {
    const connId = cardEl.dataset.connId;
    const card = ensureCard(connId);
    cardEl.querySelectorAll('input[data-sb-input]').forEach((input) => {
      bindOnce(input, 'input', () => {
        if (input.dataset.sbInput === 'confirm') card.revokeTyped = input.value;
        else card.revokeTokenPresent = input.value.trim().length >= 16;
        updateRevokeGateUi(cardEl, connId);
      });
    });
    cardEl.querySelectorAll('input[data-sb-member]').forEach((radio) => {
      bindOnce(radio, 'change', () => {
        selectRevokeMember(card, radio.dataset.sbMember);
        render(token);
      });
    });
  });

  // The section's fold rows (v3.65.3). Held open across a render; the
  // Cohort row loads its details lazily on first open, exactly as the full
  // view's panel does; closing the Admin row also forgets the full view's
  // admin-open mark, so the two hosts agree about it.
  document.querySelectorAll('details[data-sb-sec-row]').forEach((el) => {
    bindOnce(el, 'toggle', () => {
      const k = el.dataset.sbSecRow || '';
      const cut = k.lastIndexOf(':');
      const id = cut > 0 ? k.slice(0, cut) : '';
      const row = cut > 0 ? k.slice(cut + 1) : '';
      if (el.open) {
        state.expandedSecRows.add(k);
        if (row === 'cohort' && id) {
          const card = ensureCard(id);
          if (card.cohort === null) loadCohortDetails(token, id).catch(reportAsyncActionFailure);
        }
      } else {
        state.expandedSecRows.delete(k);
        if (row === 'admin') state.expandedAdmin.delete(id);
      }
    });
  });

  document.querySelectorAll('.sb-card-cohort[data-sb-cohort]').forEach((el) => {
    bindOnce(el, 'toggle', () => {
      const id = el.dataset.sbCohort;
      if (el.open) {
        state.expandedCohort.add(id);
        const card = ensureCard(id);
        if (card.cohort === null) loadCohortDetails(token, id).catch(reportAsyncActionFailure);
      } else {
        state.expandedCohort.delete(id);
      }
    });
  });

  // v4.7.0: a press never leaves focus on <body> (the tab's focus keys).
  if (inSection()) restoreSbFocus();
  // Team's brain's own presses and its prefetch (view mode only).
  if (!inSection()) wireTeam(token);
}

function onCardButton(token, connId, action) {
  const card = ensureCard(connId);
  switch (action) {
    case 'push-open': card.pushConfirmOpen = true; render(token); return;
    case 'push-cancel': card.pushConfirmOpen = false; render(token); return;
    case 'push-confirm': card.pushConfirmOpen = false; startAction(token, connId, 'push'); return;
    case 'pull': startAction(token, connId, 'pull'); return;
    case 'synthesize-open': card.synthesizeConfirmOpen = true; render(token); return;
    case 'synthesize-cancel': card.synthesizeConfirmOpen = false; render(token); return;
    case 'synthesize-confirm': card.synthesizeConfirmOpen = false; startAction(token, connId, 'synthesize'); return;
    case 'unskip': onUnskip(token, connId); return;
    case 'token-check': onCheckStoredToken(token, connId).catch(reportAsyncActionFailure); return;
    case 'token-replace-open':
      card.tokenForm = { ...freshTokenForm(), open: true, focusPending: true, dismissedKey: card.tokenForm ? card.tokenForm.dismissedKey : '' };
      render(token);
      return;
    case 'token-replace-cancel':
      card.tokenForm = { ...freshTokenForm(), dismissedKey: tokenRejectionKey(card), focusedKey: tokenRejectionKey(card) };
      render(token);
      // The focus goes back to the opener that now stands where the panel
      // was, never to the page body.
      try {
        const opener = document.querySelector('.sb-card[data-conn-id="' + String(connId).replace(/["\\]/g, '') + '"] [data-sb-action="token-replace-open"]');
        if (opener && typeof opener.focus === 'function') opener.focus();
      } catch { /* not focusable right now */ }
      return;
    case 'token-replace-save': onReplaceSharedBrainToken(token, connId).catch(reportAsyncActionFailure); return;
    case 'leave-open': card.leaveConfirmOpen = true; render(token); return;
    case 'leave-cancel': card.leaveConfirmOpen = false; render(token); return;
    case 'leave-confirm': onLeave(token, connId); return;

    // ── Admin controls ──────────────────────────────────────────────────
    case 'rotate-open': card.rotateConfirmOpen = true; render(token); return;
    case 'rotate-cancel': card.rotateConfirmOpen = false; render(token); return;
    case 'rotate-confirm': onRotateAdminToken(token, connId).catch(reportAsyncActionFailure); return;
    case 'token-hide': card.shownAdminToken = null; render(token); return;
    case 'token-copy': copyShownAdminToken(token, connId); return;
    case 'invite-show': onShowInvite(token, connId).catch(reportAsyncActionFailure); return;
    case 'invite-hide':
      card.inviteOpen = false;
      card.inviteError = null;
      // card.inviteToken is deliberately KEPT — it is public metadata, not
      // a secret, so re-showing it should not re-hit the network.
      render(token);
      return;
    case 'invite-copy': copyInviteToken(token, connId); return;
    case 'revoke-open':
      card.revokeOpen = true;
      card.revokeOutcome = null;
      state.expandedAdmin.add(connId);
      render(token);
      if (card.revokeMembers === null) loadRevokeMembers(token, connId).catch(reportAsyncActionFailure);
      return;
    case 'revoke-close':
      card.revokeOpen = false;
      // Single-use ceremony: closing the panel drops the typed
      // confirmation and the token-present flag, so re-opening it cannot
      // start already half-unlocked.
      card.revokeTyped = '';
      card.revokeTokenPresent = false;
      card.revokeSelectedFellowId = null;
      card.revokeMembers = null;
      render(token);
      return;
    case 'revoke-run': runRevoke(token, connId).catch(reportAsyncActionFailure); return;

    default: return;
  }
}

// ── Actions ───────────────────────────────────────────────────────────────

// First of two independent guards against a double-run — see the
// file-header comment. This one closes the click: card.acting catches a
// second click on THIS mount; the isDomainWriteBusy check catches a
// click on a DIFFERENT (possibly abandoned) mount whose own operation is
// still running against the same backend-keyed domain(s). The second
// guard, inside runSseAction itself, closes the remaining gap where two
// clicks race through this function before either has acquired a handle.
function startAction(token, connId, kind) {
  const card = ensureCard(connId);
  if (card.acting) {
    card.message = 'An operation is already running on this connection — wait for it to finish.';
    card.error = true;
    render(token);
    return;
  }
  const conn = findConnection(connId);
  const busyDomain = domainsForAction(conn, kind).find((d) => isDomainWriteBusy(d));
  if (busyDomain) {
    card.message = 'A write (' + (getDomainWriteLabel(busyDomain) || 'write') + ') is already running for ' + busyDomain + ' — wait for it to finish.';
    card.error = true;
    render(token);
    return;
  }
  runSseAction(token, connId, kind).catch(reportAsyncActionFailure);
}

function composeDoneMessage(action, payload, lastMessage) {
  if (payload && typeof payload.message === 'string' && payload.message) return payload.message;
  const r = payload && payload.result;
  if (r && typeof r === 'object') {
    if (typeof r.message === 'string' && r.message) return r.message;
    if (action === 'pull' && 'created' in r) {
      return 'Updates received: ' + r.created + ' new, ' + r.updated + ' updated' +
        ('unchanged' in r ? ', ' + r.unchanged + ' unchanged' : '') +
        (r.pruned > 0 ? ', ' + r.pruned + ' removed' : '') +
        (r.skipped > 0 ? ', ' + r.skipped + ' skipped' : '') + '.';
    }
    if (action === 'synthesize' && 'pages_written' in r) {
      let m = 'Combined: ' + r.pages_written + ' page' + (r.pages_written === 1 ? '' : 's') + ' written' +
        ('processed_contributions' in r ? ' from ' + r.processed_contributions + ' contribution' + (r.processed_contributions === 1 ? '' : 's') : '');
      if (r.conflicts > 0) {
        m += ', ' + r.conflicts + ' conflict' + (r.conflicts === 1 ? '' : 's') + ' flagged';
        if (Array.isArray(r.conflict_pages) && r.conflict_pages.length > 0) {
          m += ' in ' + r.conflict_pages.slice(0, 5).join(', ') + (r.conflict_pages.length > 5 ? ' (+' + (r.conflict_pages.length - 5) + ' more)' : '');
        }
      }
      if (r.pages_failed > 0) m += ', ' + r.pages_failed + ' page' + (r.pages_failed === 1 ? '' : 's') + ' failed';
      return m + '.';
    }
  }
  return lastMessage || (action + ' completed.');
}

// Runs push/pull/synthesize as an SSE-streamed action against ONE
// connection. See the file-header comment for the mount/card-object-
// identity reasoning and the terminal-status-beats-pending invariant this
// is built to satisfy by construction.
async function runSseAction(token, connId, action) {
  const card = ensureCard(connId);
  if (card.acting) return; // defense in depth — see startAction's own guard

  const conn = findConnection(connId);
  const domains = domainsForAction(conn, action);
  // Second guard — see startAction's comment. Re-checked here (not just
  // trusted from the caller) because two clicks can both pass
  // startAction's check before either has reached this line and acquired
  // a handle; only ONE of them may proceed past this point.
  const busyDomain = domains.find((d) => isDomainWriteBusy(d));
  if (busyDomain) {
    card.message = 'A write (' + (getDomainWriteLabel(busyDomain) || 'write') + ') is already running for ' + busyDomain + ' — try again shortly.';
    card.error = true;
    render(token);
    return;
  }

  card.acting = action;
  card.message = 'Starting ' + action + '…';
  card.error = false;
  card.pushedCount = null;
  card.pushSkipped = null;
  card.pushDomainsFailed = null;
  render(token);

  // Acquired for ALL THREE actions, keyed exactly like the backend's own
  // registerWrite calls (domainsForAction — see the file-header comment
  // for why this criterion, not "does it write locally", is the right
  // one). Push can touch several domains at once; every handle it took
  // is released below regardless of outcome.
  const releases = domains.map((d) => beginDomainWrite(d, 'sharedbrain-' + action));

  let hadError = false;
  // Set by THIS run's own rejection, so a second failed Pull after a Cancel
  // opens Replace token again: the message is word-for-word the same, so a
  // dismissal keyed on the text alone kept the panel shut (second audit).
  let tokenRejected = false;
  try {
    const res = await fetch('/api/sharedbrain/' + connId + '/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const data = await res.json().catch(() => ({}));
      throw errorFromResponse(res, data, action + ' failed.');
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let finalPayload = null;
    let sawDomainDone = null;
    let lastMessage = card.message;

    try {
      outer: for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop();
        for (const ev of events) {
          if (!ev.startsWith('data:')) continue;
          let payload;
          try { payload = JSON.parse(ev.slice(5).trim()); } catch { continue; }
          if (payload.type === 'error') {
            hadError = true;
            const said = plainError(payload);
            card.message = 'Error: ' + said;
            rememberErrorDetail(card.message, errorDetailOf(said), errorCodeOf(said));
            if (errorCodeOf(said) === 'github-token-rejected') tokenRejected = true;
            card.error = true;
            if (isCurrentMount(token)) render(token);
          } else if (payload.type === 'done' && action === 'push' && !Array.isArray(payload.results) && !('result' in payload)) {
            // A push's PER-DOMAIN 'done' (pushDomain's onProgress stage, with
            // {pushed, skipped}): the route's own 'done' (with `results`)
            // follows once every domain has run. Ending here reported only
            // the first domain of a multi-domain push (fix round, M1).
            lastMessage = typeof payload.message === 'string' && payload.message ? payload.message : lastMessage;
            sawDomainDone = payload;
            card.message = lastMessage;
            card.error = false;
            if (isCurrentMount(token)) render(token);
          } else if (payload.type === 'done') {
            finalPayload = payload;
            break outer;
          } else if (payload.message) {
            lastMessage = payload.message;
            card.message = lastMessage;
            card.error = false;
            if (isCurrentMount(token)) render(token);
          }
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }

    // An older server ends a single-domain push on the per-domain frame.
    if (!finalPayload && !hadError && sawDomainDone) finalPayload = sawDomainDone;
    if (finalPayload) {
      card.message = composeDoneMessage(action, finalPayload, lastMessage);
      card.error = false;
      if (action === 'push') {
        card.pushedCount = sbPushedCount(finalPayload);
        const res = Array.isArray(finalPayload.results) ? finalPayload.results : [finalPayload];
        card.pushSkipped = res.reduce((n, r) => n + (r && typeof r.skipped === 'number' ? r.skipped : 0), 0);
        // A domain whose push failed (the route's results carry ok:false,
        // and sbPushedCount leaves it out) must never read as "Nothing new
        // to send." or a plain "Sent." (final round, N4).
        card.pushDomainsFailed = res.filter((r) => r && r.ok === false).length;
      }
    } else if (!hadError) {
      // Stream ended with neither a 'done' nor an 'error' frame — do not
      // report success for an outcome we never actually confirmed.
      hadError = true;
      card.message = action + ' ended unexpectedly with no result.';
      card.error = true;
    }
  } catch (err) {
    hadError = true;
    card.message = plainError(err);
    card.error = true;
    if (errorCodeOf(card.message) === 'github-token-rejected') tokenRejected = true;
  } finally {
    // GitHub refused this connection's token on THIS run: Replace token opens
    // (and takes the focus) whatever was dismissed before, as revoke does.
    if (tokenRejected) {
      card.tokenForm = { ...(card.tokenForm || freshTokenForm()), open: true, focusPending: true };
    }
    // Released unconditionally, every handle this call took — a
    // write-gate handle must not outlive the request just because this
    // mount was abandoned, or a domain would stay marked busy forever;
    // see the file-header comment (and ingest.js's identical reasoning).
    releases.forEach((r) => r());
    // card.message/card.error are already final at this point (set above,
    // in the same synchronous continuation) — clearing `acting` here means
    // the next render can never show "still working" beside a final
    // result (the "terminal beats pending" invariant, satisfied by
    // ordering rather than by a second flag to keep in sync).
    card.acting = null;
    if (isCurrentMount(token)) {
      render(token);
      // v3.72.1 (F5): refreshed on EVERY outcome, not only a clean one. A
      // push that failed on one domain has already advanced `last_push_at`
      // and the queues for the domains that succeeded (the route sends an
      // `error` frame per failed domain, then `done`), so gating on
      // `!hadError` left "pending 14 pages" and "pushed 3 days ago" beside a
      // "12 pages pushed" result. A wholly failed action changed nothing, and
      // re-reading an unchanged list costs one local call.
      refreshConnections(token).catch(reportAsyncActionFailure);
      // v3.72.1 (F6): the cohort panel's numbers (your attribution after a
      // push, the mirror's page count after a pull — labelled "as of your
      // last pull") are re-read, not kept from the first open.
      invalidateCohort(token, connId);
      // v3.72.1 (F7): a pull rewrote the mirror's pages, and the page count
      // this section shows comes from its host's domain list.
      if (action === 'pull') refreshMirrorPages(token, connId);
    }
  }
}

/** v3.72.1 (F6): drop the cached cohort details; re-load them now if the
 *  panel is open (either host's wrapper), else on the next open. */
function invalidateCohort(token, connId) {
  const card = state.cards[connId];
  if (!card || card.cohort === 'loading') return;
  card.cohort = null;
  const open = state.expandedCohort.has(connId) || state.expandedSecRows.has(connId + ':cohort');
  if (open) loadCohortDetails(token, connId).catch(reportAsyncActionFailure);
}

/** v3.72.1 (F7): the mirror strip's "pages" line reads the host's domain
 *  list, which nothing reloads after a Shared Brain pull. The host may pass
 *  `onActionDone` to reload its own list (the domain page's own counts);
 *  until the host re-describes the domain, this section re-reads the one
 *  count it shows from the same route the cohort panel uses. */
function refreshMirrorPages(token, connId) {
  if (typeof hostCtx.onActionDone === 'function') {
    try { hostCtx.onActionDone({ action: 'pull', connId }); } catch { /* a host callback must never break a render */ }
  }
  const slug = mirrorDomainFor(findConnection(connId));
  if (!slug) return;
  fetch('/api/domains/' + encodeURIComponent(slug) + '/stats')
    .then((r) => (r.ok ? r.json() : null))
    .then((st) => {
      if (!isCurrentMount(token) || !st || typeof st.pageCount !== 'number') return;
      state.freshPages[slug] = st.pageCount;
      render(token);
    })
    .catch(() => { /* the host's figure stays; nothing invented */ });
}

async function onUnskip(token, connId) {
  const card = ensureCard(connId);
  if (card.acting) {
    card.message = 'An operation is already running on this connection — wait for it to finish.';
    card.error = true;
    render(token);
    return;
  }
  card.acting = 'unskip';
  card.message = 'Re-queuing skipped pages…';
  card.error = false;
  render(token);
  try {
    const res = await fetch('/api/sharedbrain/' + connId + '/unskip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok !== true) throw errorFromResponse(res, data, 'Could not re-queue skipped pages.');
    card.message = data.unskipped + ' page' + (data.unskipped === 1 ? '' : 's') + ' re-queued — they will be retried on the next send.';
    card.error = false;
  } catch (err) {
    card.message = plainError(err);
    card.error = true;
  } finally {
    card.acting = null;
    if (isCurrentMount(token)) {
      render(token);
      refreshConnections(token).catch(reportAsyncActionFailure);
    }
  }
}

async function onLeave(token, connId) {
  const card = ensureCard(connId);
  if (card.acting) return;
  card.acting = 'leave';
  render(token);
  try {
    const res = await fetch('/api/sharedbrain/' + connId, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw errorFromResponse(res, data, 'Could not leave this Shared Brain.');
    const gone = state.connections.find((c) => c && c.id === connId);
    delete state.cards[connId];
    state.connections = state.connections.filter((c) => c.id !== connId);
    // v4.7.0: the outcome, said on the tab in both modes — the connection's
    // own block (where a message would sit) is gone with it.
    state.leftOutcome = { label: (gone && typeof gone.label === 'string' && gone.label) || 'the Shared Brain' };
    if (isCurrentMount(token)) render(token);
  } catch (err) {
    card.acting = null;
    card.leaveConfirmOpen = false;
    card.message = plainError(err);
    card.error = true;
    if (isCurrentMount(token)) render(token);
  }
}

async function loadCohortDetails(token, connId) {
  const card = ensureCard(connId);
  if (card.cohort === 'loading') return;
  card.cohort = 'loading';
  render(token);

  const conn = findConnection(connId);
  const mirrorDomain = mirrorDomainFor(conn);

  try {
    const [membersRes, statsRes] = await Promise.all([
      fetch('/api/sharedbrain/' + connId + '/members'),
      mirrorDomain ? fetch('/api/domains/' + encodeURIComponent(mirrorDomain) + '/stats') : Promise.resolve(null),
    ]);
    const membersData = await membersRes.json().catch(() => ({}));
    if (!membersRes.ok) throw errorFromResponse(membersRes, membersData, 'Could not load the member list.');

    let mirrorStats = 'not-pulled';
    if (statsRes) {
      if (statsRes.status === 404) mirrorStats = 'not-pulled';
      else if (statsRes.ok) mirrorStats = await statsRes.json().catch(() => 'not-pulled');
    }

    if (!isCurrentMount(token)) return;
    card.cohort = {
      members: Array.isArray(membersData.members) ? membersData.members : [],
      selfFellowId: membersData.self_fellow_id || null,
      mirrorStats,
    };
  } catch (err) {
    if (!isCurrentMount(token)) return;
    card.cohort = { error: plainError(err) };
  } finally {
    if (isCurrentMount(token)) render(token);
  }
}

async function onEnableFlag(token) {
  if (state.enabling) return;
  state.enabling = true;
  state.enableError = null;
  render(token);
  try {
    const res = await fetch('/api/sharedbrain/enable-flag', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw errorFromResponse(res, data, 'Could not enable Shared Brain.');
    if (!isCurrentMount(token)) return;
    state.enabled = !!data.enabled;
    if (state.enabled) await loadConnections(token);
  } catch (err) {
    if (isCurrentMount(token)) state.enableError = plainError(err);
  } finally {
    if (isCurrentMount(token)) { state.enabling = false; render(token); }
  }
}


// ═══════════════════════════════════════════════════════════════════════
// TEAM'S BRAIN — the full-page host, rebuilt (B-11…B-17, B-21…B-24, B-27;
// owner-approved 2026-12-02; acceptance pictures t1–t6)
// ═══════════════════════════════════════════════════════════════════════
//
// registerView('shared') is Team's brain: no sidebar, the Shared Brains list
// (one two-way table), and one Shared Brain page a breadcrumb below it. The
// view id `shared` is the STABLE ROUTE: navigate('shared') opens the list;
// goToTeamBrain(connId) opens one Shared Brain's page (the "Goes to" links of
// Your brain call it). The old card view (renderEnabled/renderCard) is no
// longer drawn; its functions stay where they are because the safety flows
// it shares with this page (the Replace token panel, the rotate confirm, the
// shown-once admin token, the revoke panel and its outcome) live in them and
// are pinned by their own suites.
//
// WHAT THIS BLOCK OWNS: the page model it gathers (views/team/model.js
// decides the words), the drawers (views/team/page.js draws them), the
// cached reads (the list, the domains' names and page counts, and the people
// who sent — `?cached=1`, dated), and the presses with `data-tb-act`. Every
// action that writes (Send, Get updates, Combine, Retry, Leave, Rotate,
// Replace token, Remove) goes through the SAME handlers the card used
// (onCardButton → startAction/runSseAction, onLeave, onRotateAdminToken,
// onReplaceSharedBrainToken, runRevoke), with their confirms in the page.
//
// MOTION AND LOADING (B-21): the first paint is a skeleton shaped like the
// table; a revisit draws the last list at once (cache first) and revalidates;
// every later paint is a morph (patchMain), never a whole-pane repaint; the
// people who sent are prefetched per Shared Brain from the server's cache.

/** Kept across mounts (memory only): the last list, names and people read. */
const teamCache = { connections: null, enabled: null, names: null, people: {}, projects: {} };
/** This mount's Team's brain state. */
let tb = freshTeam();
function freshTeam() {
  return { openId: null, drawer: null, stats: null, statsLoading: false, people: {}, acting: {}, flowBusy: false, flowError: null };
}
/** A pending "open this Shared Brain" from another view (goToTeamBrain). */
let tbPendingOpen = null;

/**
 * THE STABLE ROUTE into Team's brain: open one Shared Brain's page (or the
 * list when `connId` is falsy). Callers: Your brain's "Goes to" line, Home.
 */
export function goToTeamBrain(connId, opts) {
  tbPendingOpen = typeof connId === 'string' && connId ? connId : null;
  // Home's "Send N": the page opens with Send's priced CONFIRM open — the
  // confirm is the safety step and is never skipped.
  tbPendingConfirm = tbPendingOpen && opts && opts.confirm === 'push' ? tbPendingOpen : null;
  // Your brain's "···" › Join / Start (integration, 2026-12-02): the list
  // opens with its Start or join drawer on the door the item named.
  tbPendingDrawer = !tbPendingOpen && opts && opts.drawer === 'start-join'
    ? { kind: 'start-join', chosen: opts.chosen === 'start' ? 'start' : 'join',
      // Fix round A (D16, e2e restored): opened from a domain's "···", that
      // domain is carried to the wizard and pre-ticked as the contributor.
      domain: typeof opts.domain === 'string' && opts.domain ? opts.domain : null } : null;
  navigate('shared');
}
let tbPendingConfirm = null;
let tbPendingDrawer = null;

/** The kept reads, in place before the first paint (called by startShared
 *  right after the fresh state, so the first frame draws them). */
function teamPrime() {
  tb = freshTeam();
  if (tbPendingOpen) { tb.openId = tbPendingOpen; tbPendingOpen = null; }
  for (const id of Object.keys(teamCache.people)) tb.people[id] = teamCache.people[id];
  tb.projects = { ...teamCache.projects };
  // Cache first: a revisit draws the last list at once; loadAll revalidates.
  if (Array.isArray(teamCache.connections) && teamCache.enabled === true && state.loading) {
    state.connections = teamCache.connections;
    for (const c of state.connections) ensureCard(c.id);
    state.enabled = true;
    state.loading = false;
  } else if (teamCache.enabled === false && state.loading) {
    // Shared Brain was off at the last read: a return draws that (its doors),
    // never the skeleton; loadAll revalidates (integration fix, 2026-12-02).
    state.enabled = false;
    state.loading = false;
  }
  if (teamCache.names) tb.stats = teamCache.names;
}

function teamOnEnter(token) {
  loadTeamStats(token);
  render(token);
  if (tbPendingDrawer) { const d = tbPendingDrawer; tbPendingDrawer = null; openTeamDrawer(token, d); }
}

function teamOnExit() {
  if (tb.drawer) { try { closeReader(); } catch { /* the shell closes it on navigate anyway */ } }
  tb.drawer = null;
}

/** GET /api/domains/stats once per mount: each domain's display name and page
 *  count (local, no network). The list keeps its last reading meanwhile. */
function loadTeamStats(token) {
  if (tb.statsLoading) return;
  tb.statsLoading = true;
  const mine = tb;
  fetch('/api/domains/stats').then((r) => (r.ok ? r.json() : null)).then((data) => {
    if (mine !== tb) return;
    mine.statsLoading = false;
    const map = {};
    for (const d of (data && Array.isArray(data.domains) ? data.domains : [])) {
      if (d && typeof d.slug === 'string') map[d.slug] = { name: typeof d.displayName === 'string' && d.displayName ? d.displayName : d.slug, pages: Number.isFinite(d.pageCount) ? d.pageCount : null };
    }
    mine.stats = map;
    teamCache.names = map;
    if (isCurrentMount(token) && viewMounted) render(token);
  }).catch(() => { if (mine === tb) mine.statsLoading = false; });
}

/** The people who sent, for one Shared Brain: the server's cached reading
 *  (`?cached=1`, dated `cached_at`), or a fresh read when asked. */
function loadTeamPeople(token, connId, fresh, background) {
  const cur = tb.people[connId];
  if (cur === 'loading') return;
  const mine = tb;
  // Fix round A (audit M1): a mount draws the kept reading at once and asks
  // again behind it — the kept list stays on screen (dated "as of ‹age›")
  // while the new one is read; only a first read shows the skeleton.
  if (background && cur && typeof cur === 'object' && Array.isArray(cur.members)) {
    if (mine.peopleReading && mine.peopleReading.has(connId)) return;
    (mine.peopleReading || (mine.peopleReading = new Set())).add(connId);
  } else {
    tb.people[connId] = 'loading';
    if (isCurrentMount(token) && viewMounted && cur === undefined) { /* the skeleton is already drawn */ } else if (isCurrentMount(token) && viewMounted) render(token);
  }
  // V-3 (a): the SAME read answers for the GitHub token (`body.token`, the
  // server's verdict under the same cache and TTL); a read that could not
  // reach the server at all says "Can't check now" for a GitHub brain.
  let verdict = null;
  fetch('/api/sharedbrain/' + encodeURIComponent(connId) + '/members' + (fresh ? '' : '?cached=1'))
    .then((res) => res.json().catch(() => ({})).then((body) => ({ res, body })))
    .then(({ res, body }) => {
      if (mine !== tb) return;
      verdict = teamTokenFromReply(connId, body);
      if (!res.ok) throw errorFromResponse(res, body, 'Could not read who wrote it.');
      // v4.11.2 (audit A3): an older verdict never replaces a newer one.
      const kept = cur && typeof cur === 'object' ? cur.token : null;
      const v = { members: Array.isArray(body.members) ? body.members : [], self: body.self_fellow_id || null, at: typeof body.cached_at === 'string' ? body.cached_at : new Date().toISOString(), token: TM.newerToken(kept, verdict) };
      mine.people[connId] = v;
      teamCache.people[connId] = v;
    })
    // A background re-read that fails keeps the kept reading (it stays dated)
    // but takes the new token verdict.
    .catch((err) => {
      if (mine !== tb) return;
      if (!verdict && tokenCheckApplies(findConnection(connId))) verdict = { verdict: 'unreachable', checked_at: new Date().toISOString() };
      if (background && cur && Array.isArray(cur.members)) { mine.people[connId] = { ...cur, token: TM.newerToken(cur.token, verdict) || null }; return; }
      mine.people[connId] = { error: plainError(err), token: verdict };
    })
    .finally(() => {
      if (mine.peopleReading) mine.peopleReading.delete(connId);
      if (mine === tb && isCurrentMount(token) && viewMounted) render(token);
    });
}

/** The token verdict a members reply carries (V-3 a), or null. A REJECTED
 *  verdict also opens the page's "GitHub rejected the stored token" notice
 *  (never-hide: the person learns it on open, not only after Check now). */
function teamTokenFromReply(connId, body) {
  const t = body && body.token && typeof body.token === 'object' ? body.token : null;
  if (!t || ['works', 'inconclusive', 'rejected', 'unreachable', 'read-only'].indexOf(t.verdict) === -1) return null;
  const conn = findConnection(connId);
  const v = TM.tokenForConnection(conn, { verdict: t.verdict, checked_at: typeof t.checked_at === 'string' ? t.checked_at : new Date().toISOString() });
  const card = conn ? ensureCard(connId) : null;
  if (card && !card.tokenChecking) {
    if (v.verdict === 'read-only') {
      card.tokenCheck = readOnlyCheck(conn.github_repo_owner + '/' + conn.github_repo_name);
      card.tokenCheckAt = v.checked_at;
    } else if (v.verdict === 'rejected') {
      card.tokenCheck = classifyTokenCheck({ ok: false, error: body.error, detail: body.detail, code: body.code || 'github-token-rejected',
        repoLabel: conn.github_repo_owner + '/' + conn.github_repo_name });
      card.tokenCheckAt = v.checked_at;
    } else if (v.verdict === 'works' && card.tokenCheck && (card.tokenCheck.kind === 'rejected' || card.tokenCheck.kind === 'read-only')
      // v4.11.2 (audit A3, S6): only a works read AFTER the rejection clears it.
      && TM.newerToken({ verdict: 'rejected', checked_at: card.tokenCheckAt }, v) === v) {
      card.tokenCheck = null;
      card.tokenCheckAt = null;
    }
  }
  return v;
}

/** Prefetch (B-21): the people for every connection on screen. A reading
 *  kept from an earlier mount is drawn at once and asked again ONCE per mount
 *  in the background (fix round A, audit M1): cache first, then refresh. */
function teamEnsurePeople(token) {
  if (!viewMounted || state.loading || !state.enabled) return;
  const ids = tb.openId ? [tb.openId] : state.connections.map((c) => c.id);
  const asked = tb.peopleAsked || (tb.peopleAsked = new Set());
  for (const id of ids) {
    if (asked.has(id)) continue;
    const cur = tb.people[id];
    if (cur === 'loading') continue;
    asked.add(id);
    if (cur === undefined) loadTeamPeople(token, id, false);
    else if (cur && Array.isArray(cur.members)) loadTeamPeople(token, id, false, true);
  }
}

/**
 * v4.19.0: which projects use the open Shared Brain, and the Team projects in
 * its repository. ONE ask per opening of its page and one after Get updates
 * (`tb.projectsAsked` is cleared there); never on a timer, never for a brain
 * that is not open. POST /api/team/find asks GitHub; the rest is local, read
 * one project at a time. The last answer stays on screen until the new one,
 * and stays when an ask fails (the page's own token line says why).
 */
function teamAskProjects(token) {
  const id = tb.openId;
  if (!id || !viewMounted || state.loading || tb.projectsAsked === id) return;
  const conn = findConnection(id);
  if (!conn) return;
  tb.projectsAsked = id;
  const mine = tb;
  const put = (part) => {
    if (mine !== tb) return;
    const next = { ...((tb.projects || {})[id] || {}), ...part };
    tb.projects = { ...(tb.projects || {}), [id]: next };
    teamCache.projects[id] = next;
    if (isCurrentMount(token) && viewMounted) render(token);
  };
  const json = (url, o) => fetch(url, o).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (conn.storage_type === 'github') {
    json('/api/team/find', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ connection: id }) })
      .then((j) => { if (j && j.ok === true && Array.isArray(j.projects)) put({ found: j.projects }); });
  }
  const mirror = mirrorDomainFor(conn);
  if (!mirror) return;
  json('/api/memory').then(async (j) => {
    if (!j || !Array.isArray(j.projects)) return;
    const readers = [];
    for (const p of j.projects.slice(0, 60)) {
      if (mine !== tb || tb.openId !== id) return;
      const d = await json('/api/memory/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project));
      if (d && d.knowledgeDomainsDefaulted !== true && Array.isArray(d.knowledgeDomains) && d.knowledgeDomains.includes(mirror)) readers.push(p.project);
    }
    put({ readers });
  });
}

/** Your copy by NAME (gate-3 #10): the mirror domain's display name once the
 *  domains are read, else the Shared Brain's own name — never the slug
 *  (e2e on 9f569ee2: a first paint said "Your copy shared-lab-notes"). */
function teamCopyName(conn) {
  const slug = mirrorDomainFor(conn);
  const s = slug && tb.stats && tb.stats[slug];
  return s && s.name && s.name !== slug ? s.name : (conn && conn.label) || '';
}
function teamName(slug) {
  const s = tb.stats && tb.stats[slug];
  return s && s.name ? s.name : slug;
}
function teamMirrorPages(conn) {
  const slug = mirrorDomainFor(conn);
  if (!slug) return null;
  const fresh = state.freshPages ? state.freshPages[slug] : undefined;
  if (Number.isFinite(fresh)) return fresh;
  const s = tb.stats && tb.stats[slug];
  return s && Number.isFinite(s.pages) ? s.pages : null;
}
function teamMirrorHere(conn) {
  const slug = mirrorDomainFor(conn);
  return !!(slug && tb.stats && tb.stats[slug]);
}
function teamPeopleOf(id) {
  const p = tb.people[id];
  return p && typeof p === 'object' && Array.isArray(p.members) ? p : null;
}

/** Is a flow with its own primary open on this card (a confirm, the Replace
 *  token panel, the revoke panel or the shown-once admin token)? */
function teamFlowOpen(card, conn) {
  return !!(card && (card.pushConfirmOpen || card.synthesizeConfirmOpen || card.rotateConfirmOpen || card.shownAdminToken
    || card.revokeOpen || (card.tokenForm && card.tokenForm.open) || (conn && sbTokenPanelOpen(conn, card))));
}
/** One simple confirm at a time on Team's brain: opening Send's or Combine's
 *  confirm closes the other one (on every Shared Brain). Confirms that hold a
 *  typed value (rotate, Replace token, revoke) are never closed by this. */
function teamOneConfirm(action) {
  if (action !== 'push-open' && action !== 'synthesize-open') return;
  for (const id of Object.keys(state.cards)) {
    const c = state.cards[id];
    if (!c) continue;
    c.pushConfirmOpen = false;
    c.synthesizeConfirmOpen = false;
  }
}

/** A busy action's words, said on its own button. */
const TB_BUSY = Object.freeze({ push: 'Sending…', pull: 'Getting updates…', synthesize: 'Combining…', unskip: 'Re-queuing…', leave: 'Leaving…', rotate: 'Rotating…', revoke: 'Removing…' });

/** The words an outcome is titled with on this page (Combine, not synthesis). */
function teamOutcome(card) {
  // A pull says what it got in plain words, the same in both modes (fix
  // round A, t6): "Got the group’s updates." / "Got 23 new pages, 1 updated…".
  if (card && card.lastAction === 'pull' && !card.error && !card.acting && typeof card.message === 'string') {
    return notice({ tone: 'info', title: 'Got the group’s updates.', line: TM.pullOutcomeWords(groupWords(card.message)) });
  }
  const html = sbOutcomeHtml(card);
  return html.replace(/Synthesis finished\./g, 'Combined.').replace(/Synthesis did not finish\./g, 'Combine did not finish.')
    .replace(/Synthesis complete:/g, 'Combined:');
}

/** The push confirm, as the card asked it (price, from where, nothing sent yet). */
function teamPushConfirm(conn, card, blocked) {
  return sbConfirm(conn.id, { ...SBM.pushConfirmWords({ conn, estimate: conn.estimate || null, nameOf: teamName }), go: 'Send', goAction: 'push-confirm', cancelAction: 'push-cancel', busy: !!card.acting || blocked });
}

/** THE LIST (t1). */
function teamListModel() {
  const pro = isPro();
  const m = { pro, rows: [] };
  if (state.leftOutcome) {
    m.outcomeHtml = notice({ tone: 'info', title: 'You left ' + state.leftOutcome.label + '.',
      line: 'Your knowledge files stayed as they were; only the connection was removed from this computer.' });
  }
  const flowErr = tb.flowError || state.flowError;
  m.flowErrorHtml = flowErr ? notice({ tone: 'error', title: 'Shared Brain could not be turned on.', line: flowErr }) + errorDetailHtml(flowErr) : '';
  m.flowBusy = !!(tb.flowBusy || state.flagFlow);
  if (state.loading) { m.state = 'loading'; return m; }
  if (state.flagError) {
    m.state = 'flag-error';
    m.errorHtml = notice({ tone: 'error', title: 'Could not tell whether Shared Brain is on.', line: state.flagError,
      actions: [{ label: 'Try again', attrs: { 'data-tb-act': 'retry' } }] }) + errorDetailHtml(state.flagError);
    return m;
  }
  if (!state.enabled) { m.state = 'off'; return m; }
  if (state.listError) {
    m.state = 'list-error';
    m.errorHtml = notice({ tone: 'error', title: 'Could not load your Shared Brain connections.', line: state.listError,
      actions: [{ label: 'Try again', attrs: { 'data-tb-act': 'retry' } }] }) + errorDetailHtml(state.listError);
    return m;
  }
  if (!state.connections.length) { m.state = 'empty'; return m; }
  m.state = 'ready';
  m.rows = TM.listRows(state.connections, {
    nameOf: teamName,
    // ONE figure for the list and the page (fix round A, gate #10).
    peopleOf: (id) => TM.peopleCount(findConnection(id), teamPeopleOf(id)),
    mirrorPagesOf: teamMirrorPages,
  });
  m.rowBusy = {};
  // An open confirm (or a shown-once token) owns the view's one primary: the
  // row's Send steps down while it is on screen.
  if (state.connections.some((c) => teamFlowOpen(ensureCard(c.id), c))) for (const r of m.rows) if (r.action) r.action.primary = false;
  for (const r of m.rows) {
    const conn = findConnection(r.id);
    const card = ensureCard(r.id);
    r.paid = TM.sendPaid(conn);
    if (card.acting && TB_BUSY[card.acting]) m.rowBusy[r.id] = TB_BUSY[card.acting];
    const blocked = domainsForAction(conn, 'push').some((d) => isDomainWriteBusy(d));
    r.underHtml = (card.pushConfirmOpen ? teamPushConfirm(conn, card, blocked) : '') + (card.message ? teamOutcome(card) : '');
  }
  m.sentence = TM.listSentence(m.rows);
  m.needsYou = TM.listNeedsYou(m.rows);
  const asks = state.connections.filter((c) => teamMirrorHere(c)).map((c) => mirrorDomainFor(c));
  m.askDomain = asks[0] || '';
  return m;
}

/** ONE SHARED BRAIN (t2, t3, t6). */
function teamBrainModel(conn) {
  const pro = isPro();
  const id = conn.id;
  const card = ensureCard(id);
  const busy = !!card.acting;
  const role = SBM.roleOf(conn);
  const readOnly = role === 'read-only';
  const isAdmin = role === 'admin';
  const mirror = mirrorDomainFor(conn);
  const pages = teamMirrorPages(conn);
  const pushBusyDomain = !busy && !readOnly ? domainsForAction(conn, 'push').find((d) => isDomainWriteBusy(d)) : null;
  const mirrorBusy = !busy && !!mirror && isDomainWriteBusy(mirror);
  const people = teamPeopleOf(id);
  // What this paint says about the reading's age (teamAgeTick compares).
  (tb.drawnStale || (tb.drawnStale = {}))[id] = people ? TM.peopleStale(conn, people.at, Date.now()) : null;
  const send = TM.sendState(conn);
  const pull = TM.pullState(conn);
  const skips = Array.isArray(conn.permanent_skip) ? conn.permanent_skip.filter((p) => typeof p === 'string') : [];
  const aff = adminAffordances(conn, card);
  const github = tokenCheckApplies(conn);
  const drawn = new Set();
  const under = (key) => (card.message && SB_OUTCOME_ROW[card.lastAction] === key ? teamOutcome(card) : '');
  const actId = (what) => 'tb-act-' + String(id).replace(/[^A-Za-z0-9_-]/g, '') + '-' + what;

  const notices = [];
  const blocked = [];
  if (pushBusyDomain) blocked.push(pushBusyDomain);
  if (mirrorBusy) blocked.push(mirror);
  if (blocked.length) {
    notices.push(notice({ tone: 'attention', title: 'Another write is already running.',
      line: 'It is writing ' + SBM.listWords(blocked) + '. Send and Get updates come back on their own when it finishes.' }));
  }
  const verdict = card.tokenCheck;
  if (verdict && (verdict.kind === 'rejected' || verdict.kind === 'unreachable')) {
    notices.push(notice({ tone: verdict.kind === 'rejected' ? 'error' : 'attention',
      title: verdict.kind === 'rejected' ? 'GitHub rejected the stored GitHub token.' : 'The GitHub token check could not run.',
      line: groupWords(verdict.message) }) + renderErrorDetail(verdict.detail, verdict.code));
  }

  // ── The Send row: amber and above everything when pages wait ─────────
  let sendRow = null;
  // The page's one primary: Send while pages wait — unless a confirm, a
  // token panel or a shown-once token is open, which owns it then.
  const sendPrimary = send.kind === 'needs-you' && !teamFlowOpen(card, conn);
  if (!readOnly) {
    const w = TM.sendRowWords(conn, { nameOf: teamName, people });
    const paid = TM.sendPaid(conn);
    const note = TM.sendPriceNote(conn);
    const canSend = send.kind === 'needs-you' || send.kind === 'unknown';
    const label = card.acting === 'push' ? 'Sending…' : (send.kind === 'needs-you' ? 'Send ' + send.count : 'Send…');
    const reasonTip = infoTip({ id: 'tb-send-info-' + String(id).replace(/[^A-Za-z0-9_-]/g, ''), key: 'team.send' });
    sendRow = {
      title: w.title,
      lineHtml: escapeHtml(w.line) + (note ? ' · ' + escapeHtml(note) : '') + ' ' + reasonTip,
      need: send.kind === 'needs-you',
      stateHtml: send.kind === 'ready' ? TP.stateMark('ready', 'All sent' + (send.sub ? ' · ' + send.sub : ''))
        : send.kind === 'off' ? TP.stateMark('off', send.text) : '',
      actionHtml: canSend ? button({ kind: sendPrimary ? 'primary' : 'secondary', size: 'sm', label, paid: paid || undefined, id: actId('push'),
        attrs: { 'data-sb-action': 'push-open', 'data-sb-key': sbKey(id, 'push-open'), ...((busy || !!pushBusyDomain) ? { 'aria-disabled': 'true' } : {}) } }) : '',
      open: { act: 'row', id: 'send', label: 'What Send does', target: 'tb-row-send' },
      underHtml: (card.pushConfirmOpen ? teamPushConfirm(conn, card, !!pushBusyDomain) : '') + under('send'),
    };
    drawn.add('send');
  }

  const rows = [];
  if (sendRow && !sendRow.need) { rows.push({ ...sendRow, key: 'send', icon: 'send' }); }
  // ── Get the group's updates: a state, never a need (B-24) ─────────────
  // An empty shared wiki (nobody has sent, nothing combined) has nothing to
  // get: "○ Nothing to get yet" and no button (picture t3).
  const got = TM.getState(conn, people);
  rows.push({
    key: 'pull', icon: 'pull', title: 'Get the group’s updates',
    line: 'into your read-only copy on this computer' + (Number.isFinite(pages) ? ' · ' + fmtPages(pages) : ''),
    stateHtml: TP.stateMark(got.kind, got.text),
    actionHtml: got.empty && card.acting !== 'pull' ? '' : button({ kind: 'secondary', size: 'sm', label: card.acting === 'pull' ? 'Getting updates…' : 'Get updates', icon: 'pull', id: actId('pull'),
      attrs: { 'data-sb-action': 'pull', 'data-sb-key': sbKey(id, 'pull'), ...((busy || mirrorBusy) ? { 'aria-disabled': 'true' } : {}) } }),
    open: { act: 'row', id: 'pull', label: 'What Get updates does', target: 'tb-row-pull' },
    underHtml: under('pull'),
  });
  drawn.add('pull');
  // ── Combine (admin, B-16/B-27): what waits, honestly; per-difference price ──
  if (isAdmin && !readOnly) {
    const cs = TM.combineState(conn, people ? people.members : null, people ? people.self : null, { at: people ? people.at : null });
    const paid = TM.combinePaid(conn);
    rows.push({
      key: 'synth', icon: 'merge', title: 'Combine what people sent',
      titleInfo: ' ' + infoTip({ id: 'tb-combine-info-' + String(id).replace(/[^A-Za-z0-9_-]/g, ''), key: 'team.combine' }),
      line: TM.combineLine(conn, cs),
      stateHtml: TP.combineMark(cs),
      actionHtml: cs.canRun ? button({ kind: 'secondary', size: 'sm', label: card.acting === 'synthesize' ? 'Combining…' : 'Combine', paid: paid || undefined, icon: paid ? undefined : 'merge', id: actId('combine'),
        attrs: { 'data-sb-action': 'synthesize-open', 'data-sb-key': sbKey(id, 'synthesize-open'), ...((busy || mirrorBusy) ? { 'aria-disabled': 'true' } : {}) } }) : '',
      open: { act: 'row', id: 'synth', label: 'What Combine does', target: 'tb-row-synth' },
      underHtml: (card.synthesizeConfirmOpen
        ? sbConfirm(id, { question: 'Combine the new sends now?', line: 'It merges every new send into the shared wiki. ' + SBM.synthCostWords(conn.estimate || null) + ' Nothing has been written yet.',
          go: 'Combine', goAction: 'synthesize-confirm', cancelAction: 'synthesize-cancel', busy: busy || mirrorBusy })
        : '') + under('synth'),
    });
    drawn.add('synth');
  }
  // ── Skipped pages: a warning row in BOTH modes (never-hide) ───────────
  const sk = SBM.skippedRow(skips);
  if (sk) {
    rows.push({
      key: 'skipped', icon: 'repair', title: fmtCount(skips.length) + (skips.length === 1 ? ' page failed to send' : ' pages failed to send'), need: true,
      line: sk.meta,
      actionHtml: button({ kind: 'secondary', size: 'sm', label: card.acting === 'unskip' ? 'Re-queuing…' : 'Retry on next send', id: actId('unskip'),
        attrs: { 'data-sb-action': 'unskip', 'data-sb-key': sbKey(id, 'unskip'), ...(busy ? { 'aria-disabled': 'true' } : {}) } }),
      underHtml: under('skipped'),
    });
    drawn.add('skipped');
  }

  // ── The people who sent ─────────────────────────────────────────────
  const p = tb.people[id];
  const peopleM = p === undefined || p === 'loading' ? { state: 'loading' }
    : p && p.error ? { state: 'error', errorHtml: notice({ tone: 'error', title: 'Who wrote it could not be read.', line: groupWords(p.error),
      actions: [{ label: 'Try again', attrs: { 'data-tb-act': 'people-refresh' } }] }) + errorDetailHtml(p.error) }
      : { state: 'ready', rows: TM.peopleRows(p.members, p.self), asOf: 'As of ' + (fmtAge(p.at) || 'just now') };

  // ── This connection: one row (Pro: its facts) → the drawer ─────────
  const facts = TM.connectionFacts(conn, { copyName: teamCopyName(conn) });
  // V-3 (a): the token is checked when the page opens, in the SAME read as
  // the people list (GET /:id/members' `token`), kept with it for 10 min.
  const tokenState = teamTokenState(conn, card);
  // The safety flows, placed under This connection (never in a drawer).
  const panels = [];
  const repl = renderReplaceToken(conn, card, false);
  if (repl) panels.push(repl + under('token'));
  if (card.rotateConfirmOpen) panels.push(sbRotateConfirm(conn, card, busy));
  if (card.message && (card.lastAction === 'rotate' || card.lastAction === 'leave' || card.lastAction === 'token-check')) panels.push(teamOutcome(card));
  drawn.add('rotate'); drawn.add('leave'); drawn.add('token');
  if (card.message && !drawn.has(SB_OUTCOME_ROW[card.lastAction])) notices.push(teamOutcome(card));

  const revokeOpen = aff.showRevoke && card.revokeOpen;
  const revokeHtml = (revokeOpen
    ? '<section class="sbp-frame tb-revoke" aria-label="Remove someone">'
      + '<header class="sbp-card-head"><h3 class="sbp-h">Remove someone — irreversible</h3>'
        + SBP.btn('Close', sbAct(id, 'revoke-close', card.acting === 'revoke'), 'ghost') + '</header>'
      + '<p class="sbp-quiet">GDPR Article 17: erases this person’s sends and every shared page carrying them, then rebuilds the shared wiki from everyone else. It cannot be undone.</p>'
      + renderRevokePanel(conn, card, busy, mirrorBusy, {
        whoOf: (mem) => (typeof mem.display_name === 'string' && mem.display_name.trim() ? mem.display_name.trim() : 'Unnamed person')
          + (pro && typeof mem.short_id === 'string' && mem.short_id ? ' (' + mem.short_id + '…)' : ''),
      }) + '</section>'
    : '') + (card.revokeOutcome ? renderRevokeOutcomeHtml(card.revokeOutcome) : '');

  const others = people ? people.members.filter((mm) => mm && mm.fellow_id !== people.self).map((mm) => SBM.memberName(mm, people.self)) : null;
  const repo = SBM.repoOf(conn);
  return {
    pro, id, name: conn.label || '(unnamed)',
    roleWord: role === 'read-only' ? 'reads only' : role,
    facts: TM.brainFacts({ people: TM.peopleCount(conn, people), pages }) || ' ',
    // "N to send" is said in the header and on the Send row, and nowhere
    // else on the page (gate-3 #6): the flow's edge says "to send".
    needWord: send.kind === 'needs-you' ? send.text : '',
    flow: TM.flowModel(conn, { nameOf: teamName, otherNames: others, pages, empty: got.empty }),
    sendRow: sendRow && sendRow.need ? sendRow : null,
    rows,
    people: peopleM,
    revokeHtml,
    connection: { stateHtml: tokenState, facts },
    noticesHtml: notices.join(''),
    panelsHtml: panels.length ? '<div class="tb-panels">' + panels.join('') + '</div>' : '',
    shownTokenHtml: card.shownAdminToken ? SBP.shownTokenHtml({ value: card.shownAdminToken, brain: conn.label, keyCopy: sbKey(id, 'token-copy'), keyHide: sbKey(id, 'token-hide') }) : '',
    askDomain: teamMirrorHere(conn) ? mirror : '',
    canInvite: isAdmin && !readOnly && inviteAffordance(conn, card).show,
    projects: TM.projectRows(id, tb.projects && tb.projects[id]),
    repoLine: (repo.url ? repo.url.replace(/^https:\/\//, '') : repo.label) + ' · plain markdown in a repository the group owns',
  };
}

/** The token's mark on This connection (V-3 a): "✓ Token works · checked
 *  ‹age›", "○ Can't check now", "✕ Token rejected", "○ Can't tell yet", or
 *  "Checking…" while the read runs. '' for a brain with no GitHub token. */
function teamTokenState(conn, card) {
  if (!tokenCheckApplies(conn)) return '';
  const p = tb.people[conn.id];
  const reading = p === undefined || p === 'loading';
  const t = p && typeof p === 'object' ? p.token : null;
  const mk = TM.tokenMark(t, { checking: !!card.tokenChecking, reading });
  if (!mk) return TP.stateMark('off', 'Can’t check now');
  return TP.stateMark(mk.kind, mk.text, mk.checkedAt ? { asOfAt: mk.checkedAt, asOf: mk.checked, agePrefix: 'checked' } : undefined);
}

/** Has the open brain's people reading crossed PEOPLE_FRESH_MS (or back)
 *  since it was drawn? `tb.drawnStale` is what the last paint said. */
function teamReadingTurned(now) {
  if (!tb || !tb.openId || !tb.drawnStale || !Object.prototype.hasOwnProperty.call(tb.drawnStale, tb.openId)) return false;
  const conn = findConnection(tb.openId);
  const p = teamPeopleOf(tb.openId);
  if (!conn || !p) return false;
  return TM.peopleStale(conn, p.at, now) !== tb.drawnStale[tb.openId];
}
/** The clock's pass (shared/age-ticker.js onTick): ONE repaint when the
 *  reading turns stale — "Nothing new" becomes "None seen · as of ‹age›" and
 *  Combine keeps its button. Never while a confirm, a token panel or a
 *  shown-once token is open (it repaints with the next action instead). */
function teamAgeTick(now) {
  if (inSection() || !viewMounted || !isCurrentMount(myMountToken) || !teamReadingTurned(now)) return false;
  const conn = findConnection(tb.openId);
  if (teamFlowOpen(ensureCard(conn.id), conn)) return false;
  render(myMountToken);
  return true;
}

/** The whole main column in view mode. */
function teamMainHtml() {
  const open = tb.openId ? findConnection(tb.openId) : null;
  if (tb.openId && !open && !state.loading) tb.openId = null;
  if (open && tbPendingConfirm === open.id) {
    tbPendingConfirm = null;
    const p = SBM.pendingOf(open).pending;
    if (p === null || p > 0) ensureCard(open.id).pushConfirmOpen = true;
  }
  if (open && !state.loading) return TP.brainPageHtml(teamBrainModel(open));
  return TP.teamListHtml(teamListModel());
}

// ── Drawers ──────────────────────────────────────────────────────────────

function teamDrawerContent(d) {
  const conn = d.connId ? findConnection(d.connId) : null;
  if (d.kind === 'start-join') return TP.startJoinDrawer({ chosen: d.chosen, errorHtml: '', invite: d.invite || null });
  if (!conn) return null;
  const card = ensureCard(conn.id);
  if (d.kind === 'invite') {
    const repo = SBM.repoOf(conn);
    return TP.inviteDrawer({
      name: conn.label || 'this Shared Brain', collaboratorsUrl: repo.collaboratorsUrl, repoPath: repo.label,
      code: card.inviteToken || '', loading: !!card.inviteLoading, copied: !!d.copied,
      errorHtml: card.inviteError ? notice({ tone: 'error', title: 'The invite code could not be made.', line: groupWords(card.inviteError) }) + errorDetailHtml(card.inviteError) : '',
      cautionHtml: sbInviteCaution(conn, card),
    });
  }
  if (d.kind === 'connection') {
    const verdict = card.tokenCheck;
    const github = tokenCheckApplies(conn);
    const role = SBM.roleOf(conn);
    const skips = Array.isArray(conn.permanent_skip) ? conn.permanent_skip.filter((p) => typeof p === 'string') : [];
    const sk = SBM.skippedRow(skips);
    return TP.connectionDrawer({
      name: conn.label || 'this Shared Brain', github, checking: !!card.tokenChecking,
      tokenLine: TOKEN_EXPIRY_NOTE + (verdict && verdict.message ? ' ' + groupWords(verdict.message) : ''),
      tokenKind: card.tokenChecking ? 'working' : verdict ? (verdict.kind === 'ok' ? 'ready' : verdict.kind === 'rejected' ? 'error' : 'unknown') : undefined,
      // The same mark the page draws (one reading, V-3 a).
      tokenStateHtml: teamTokenState(conn, card),
      tokenNoticeHtml: verdict && verdict.kind === 'rejected' ? renderErrorDetail(verdict.detail, verdict.code) : '',
      leavesLine: SBM.whatLeaves(conn, teamName).line,
      admin: role === 'admin' && adminAffordances(conn, card).showRotate,
      facts: TM.connectionFacts(conn, { copyName: teamCopyName(conn) }),
      skipsHtml: sk ? '<p class="tb-quiet">' + escapeHtml(sk.meta) + '</p>' : '',
      leaveAsk: !!d.leaveAsk, leaving: card.acting === 'leave',
      leaveWords: SBM.leaveConfirmWords(mirrorDomainFor(conn)),
      leaveExtra: leaveConsequences(conn) ? leaveConsequences(conn).trim().replace(/&#39;/g, '’').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : '',
    });
  }
  if (d.kind === 'person') {
    const p = teamPeopleOf(conn.id);
    const rows = p ? TM.peopleRows(p.members, p.self) : [];
    const person = rows.find((r) => r.id === d.personId);
    if (!person) return null;
    return TP.personDrawer({ person, canRemove: adminAffordances(conn, card).showRevoke });
  }
  if (d.kind === 'row') {
    const name = conn.label || 'this Shared Brain';
    if (d.rowKey === 'send') {
      return TP.rowDrawer({ name, title: 'Send your pages', back: 'tb-row-send', paras: [
        SBM.whatLeaves(conn, teamName).line,
        SBM.pushCostLine(conn.estimate || null, SBM.pendingOf(conn).pending),
        'Send asks first, with the price; nothing leaves this computer until you confirm.',
      ] });
    }
    if (d.rowKey === 'pull') {
      return TP.rowDrawer({ name, title: 'Get the group’s updates', back: 'tb-row-pull', paras: [
        'Get updates brings the shared wiki onto this computer as ' + (mirrorDomainFor(conn) || 'a copy') + ', read-only. It costs nothing.',
        'The Curator cannot know what the group has written since your last Get updates without asking GitHub, so it says when you last updated — never “in step”.',
      ] });
    }
    if (d.rowKey === 'synth') {
      return TP.rowDrawer({ name, title: 'Combine new sends', back: 'tb-row-synth', paras: [
        'Combine merges every new send into the shared wiki. The AI is called only where two people state a fact differently.',
        SBM.synthCostWords(conn.estimate || null),
        'How many differences a run meets is only known while it runs, so the price is per difference, never a total. The outcome says what it spent.',
      ] });
    }
  }
  return null;
}

function openTeamDrawer(token, d) {
  const content = teamDrawerContent(d);
  if (!content) return;
  tb.drawer = d;
  d.epoch = openReader(content, token);
  bindTeamDrawer(token);
}
function refreshTeamDrawer(token) {
  const d = tb.drawer;
  if (!d || !isCurrentReader(d.epoch)) { tb.drawer = null; return; }
  openTeamDrawer(token, d);
  // The drawer re-drawn (the invite code arrived): focus that was in it —
  // now on body — lands on the control pressed or the drawer's heading.
  tbFocus = tbFocus || { want: [], at: Date.now() };
  teamRestoreFocus();
}
function bindTeamDrawer(token) {
  const root = typeof document !== 'undefined' ? document.getElementById('reader-root') : null;
  if (!root) return;
  root.querySelectorAll('[data-tb-act]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.getAttribute('aria-disabled') === 'true') { e.preventDefault(); return; }
      teamWantFocus(el, '', el.getAttribute('data-tb-act'));
      teamDrawerAct(token, el.getAttribute('data-tb-act'), el);
    });
  });
  // Join, step 1 (V-2 a): the invite code is read ON PASTE (and on every
  // edit), in the page, with no request — the field is never repainted, so
  // the caret stays where it is; only the status line and Continue change.
  const field = root.querySelector('#tb-invite-code');
  if (field) field.addEventListener('input', () => teamInviteInput(field.value, root));
}

/** The invite code was pasted or edited: read it (TM.decodeInvite, no
 *  network) and say so under the field; Continue lights up once it reads. */
function teamInviteInput(text, root) {
  const d = tb && tb.drawer;
  if (!d || d.kind !== 'start-join') return null;
  const r = TM.decodeInvite(text);
  d.invite = { text: String(text || ''), ok: !!r.ok, metadata: r.ok ? r.metadata : null, error: r.ok ? '' : r.error };
  if (root && typeof root.querySelector === 'function') {
    const status = root.querySelector('#tb-invite-status');
    if (status) status.innerHTML = TP.inviteStatusHtml(d.invite);
    const go = root.querySelector('#tb-continue');
    if (go) { if (d.invite.ok) go.removeAttribute('aria-disabled'); else go.setAttribute('aria-disabled', 'true'); }
  }
  return d.invite;
}

function focusSoon(id) {
  Promise.resolve().then(() => {
    try { const el = document.getElementById(id); if (el && typeof el.focus === 'function') el.focus(); } catch { /* not focusable */ }
  });
}

function teamDrawerAct(token, act, el) {
  const d = tb.drawer;
  const connId = d && d.connId;
  const card = connId ? ensureCard(connId) : null;
  switch (act) {
    case 'door-join': case 'door-start':
      if (d) { d.chosen = act === 'door-join' ? 'join' : 'start'; refreshTeamDrawer(token); }
      return;
    case 'continue': {
      const kind = el.getAttribute('data-door') === 'start' ? 'create' : 'join';
      const fromDomain = d && d.domain ? d.domain : null;
      // Join: the invite read in the drawer goes WITH the press, so the page's
      // wizard opens at the token step with it (V-2 a). Without a read invite
      // Continue is aria-disabled and nothing happens.
      const invite = kind === 'join' && d && d.invite && d.invite.ok ? { token: d.invite.text.trim(), metadata: d.invite.metadata } : null;
      if (kind === 'join' && !invite) return;
      closeReader(); tb.drawer = null;
      teamFlow(token, kind, fromDomain, invite);
      return;
    }
    case 'invite-copy': {
      if (!card || !card.inviteToken) return;
      // Feedback first (T-S7): the button says Copied at once; a refusal
      // rolls it back with a toast.
      d.copied = true;
      refreshTeamDrawer(token);
      const value = card.inviteToken;
      writeClipboard(value).then((ok) => {
        if (ok) { markInvited(connId); return; }
        if (tb.drawer === d) { d.copied = false; refreshTeamDrawer(token); }
        showToast({ tone: 'error', title: 'Could not copy the invite code', line: 'Your browser refused the clipboard. Try again.' });
      });
      return;
    }
    case 'token-check':
      if (!connId) return;
      onCheckStoredToken(token, connId).then(() => refreshTeamDrawer(token)).catch(reportAsyncActionFailure);
      refreshTeamDrawer(token);
      return;
    case 'token-replace':
      closeReader(); tb.drawer = null;
      onCardButton(token, connId, 'token-replace-open');
      return;
    case 'rotate':
      closeReader(); tb.drawer = null;
      card.lastAction = 'rotate';
      onCardButton(token, connId, 'rotate-open');
      focusSoon('sb-rotate-token-' + connId);
      return;
    case 'leave':
      d.leaveAsk = true; refreshTeamDrawer(token);
      return;
    case 'leave-cancel':
      d.leaveAsk = false; refreshTeamDrawer(token);
      return;
    case 'leave-confirm':
      closeReader(); tb.drawer = null;
      card.lastAction = 'leave';
      onLeave(token, connId).then(() => { if (!findConnection(connId)) { tb.openId = null; render(token); focusSoon('tb-start-join'); } });
      return;
    case 'remove': {
      const fellow = el.getAttribute('data-fellow') || '';
      closeReader(); tb.drawer = null;
      if (fellow) selectRevokeMember(card, fellow);
      onCardButton(token, connId, 'revoke-open');
      return;
    }
    default: return;
  }
}

/** Join or Start from Team's brain: with Shared Brain off, the same press
 *  turns it on first (the press that asks to join is the consent), then
 *  opens the wizard; a refusal is said on the page. */
function teamFlow(token, kind, domain, invite) {
  const mode = kind === 'create' ? 'create' : 'join';
  const open = () => openSharedBrainWizard(mode, { ...(domain ? { domain } : {}), ...(mode === 'join' && invite ? { invite } : {}),
    onSaved: () => { if (isCurrentMount(token)) refreshConnections(token).catch(reportAsyncActionFailure); } });
  state.leftOutcome = null;
  if (state.enabled && !state.flagError) { open(); return; }
  if (tb.flowBusy) return;
  tb.flowBusy = true;
  tb.flowError = null;
  render(token);
  const mine = tb;
  fetch('/api/sharedbrain/enable-flag', { method: 'POST' })
    .then((res) => res.json().catch(() => ({})).then((body) => ({ res, body })))
    .then(async ({ res, body }) => {
      if (!res.ok || body.enabled !== true) throw errorFromResponse(res, body, 'Could not turn Shared Brain on.');
      if (mine !== tb) return;
      state.enabled = true; state.flagError = null;
      await loadConnections(token);
      mine.flowBusy = false;
      if (isCurrentMount(token)) render(token);
      open();
    })
    .catch((err) => {
      if (mine !== tb) return;
      mine.flowBusy = false;
      mine.flowError = plainError(err);
      if (isCurrentMount(token)) render(token);
    });
}

/** The page's own presses (`data-tb-act`). */
function teamPageAct(token, act, el) {
  const id = el.getAttribute('data-tb-id') || '';
  switch (act) {
    case 'list': {
      const was = tb.openId;
      tb.openId = null;
      tb.projectsAsked = null;
      render(token);
      try { const m = document.getElementById('main'); if (m) m.scrollTop = 0; } catch { /* no column */ }
      if (was) focusSoon('tb-open-' + was);
      return;
    }
    case 'open':
      if (!findConnection(id)) return;
      tb.openId = id;
      render(token);
      try { const m = document.getElementById('main'); if (m) m.scrollTop = 0; } catch { /* no column */ }
      focusSoon('tb-crumb-list');
      return;
    case 'ask': {
      const dom = el.getAttribute('data-domain') || '';
      if (dom) goToChatScoped(dom);
      return;
    }
    case 'start-join': openTeamDrawer(token, { kind: 'start-join', chosen: 'join' }); return;
    case 'door-join': teamFlow(token, 'join'); return;
    case 'door-start': teamFlow(token, 'create'); return;
    case 'invite': {
      const conn = findConnection(tb.openId);
      if (!conn) return;
      const card = ensureCard(conn.id);
      openTeamDrawer(token, { kind: 'invite', connId: conn.id });
      if (!card.inviteToken && !card.inviteLoading) {
        // The invite is static per connection: made once per mount, kept.
        onShowInvite(token, conn.id).then(() => refreshTeamDrawer(token)).catch(reportAsyncActionFailure);
        refreshTeamDrawer(token);
      }
      return;
    }
    case 'connection': if (tb.openId) openTeamDrawer(token, { kind: 'connection', connId: tb.openId }); return;
    case 'person': if (tb.openId) openTeamDrawer(token, { kind: 'person', connId: tb.openId, personId: id }); return;
    case 'row': if (tb.openId) openTeamDrawer(token, { kind: 'row', connId: tb.openId, rowKey: id }); return;
    case 'people-refresh': if (tb.openId) loadTeamPeople(token, tb.openId, true); return;
    case 'pro-on': setPro(true); return;
    case 'retry': loadAll(token).catch(reportAsyncActionFailure); return;
    default: return;
  }
}

/** Bound after every view-mode paint (wireListeners calls it). A morph keeps
 *  nodes, so a node already bound is skipped. */
function wireTeam(token) {
  const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  if (!root) return;
  root.querySelectorAll('[data-tb-act]').forEach((el) => {
    if (el.__tbBound) return;
    el.__tbBound = true;
    el.addEventListener('click', () => {
      if (el.getAttribute('aria-disabled') === 'true') return;
      teamWantFocus(el, el.getAttribute('data-tb-id') || '', el.getAttribute('data-tb-act'));
      teamPageAct(token, el.getAttribute('data-tb-act'), el);
    });
  });
  // The connections are read: remember them for the next visit, and fetch
  // the people who sent for the ones on screen.
  if (!state.loading && state.enabled && !state.listError) {
    teamCache.connections = state.connections;
    teamCache.enabled = true;
  } else if (!state.loading && !state.enabled && !state.flagError) {
    teamCache.connections = null; teamCache.enabled = false;
  }
  // An action that can change who sent (Send, Get updates, Combine, Remove)
  // just finished: the people are read again (the server's cache is keyed by
  // the connection's timestamps, so this read is a fresh one when they moved).
  for (const id of Object.keys(state.cards)) {
    const c = state.cards[id];
    const was = tb.acting[id] || null;
    const now = c ? c.acting || null : null;
    if (was && !now && (was === 'push' || was === 'pull' || was === 'synthesize' || was === 'revoke')) {
      delete tb.people[id];
      // …and it is asked again (the once-per-mount guard must not hold it back).
      if (tb.peopleAsked) tb.peopleAsked.delete(id);
      if (was === 'pull' && tb.projectsAsked === id) tb.projectsAsked = null;
    }
    tb.acting[id] = now;
  }
  teamEnsurePeople(token);
  teamAskProjects(token);
  teamRestoreFocus();
}

// ── Focus on Team's brain (integration fix, 2026-12-02) ──────────────────
// The old Shared Brain tab put focus back after a repaint (sbFocusWant /
// restoreSbFocus) only when it was HOSTED; Team's brain had no such step, so
// a press whose control a repaint removed (Send's Cancel and Send, Combine,
// Turn on Pro, "I've stored it — hide", Remove ‹member›, a finished revoke,
// the Invite drawer re-opened when its code loads, the wizard closing) left
// focus on <body>. The press records where focus should go; after each paint
// that finds focus on body (or the document), the first of those that is
// drawn takes it: the same control, a confirm's Cancel, the control that
// opens what was just closed, then the drawer's or the page's heading.
// It never takes focus from a control the person moved to. The request is
// kept until the next press or TB_FOCUS_MS, so an action's later paints are
// covered too.
let tbFocus = null;
const TB_FOCUS_MS = 120000;
function teamWantFocus(el, connId, action) {
  const a = String(action || '');
  const want = [];
  if (el && typeof el.getAttribute === 'function') {
    if (el.id) want.push('#' + el.id);
    const k = el.getAttribute('data-sb-key');
    if (k) want.push('[data-sb-key="' + k.replace(/["\\]/g, '') + '"]');
  }
  want.push('.sbp-confirm [data-sb-action$="-cancel"]');
  const open = a.replace(/-(confirm|cancel|close)$/, '-open');
  if (open !== a) {
    const scope = connId ? '.sb-card[data-conn-id="' + String(connId).replace(/["\\]/g, '') + '"] ' : '';
    want.push(scope + '[data-sb-action="' + open + '"]', '[data-sb-action="' + open + '"]');
  }
  tbFocus = { want, at: Date.now() };
}
function teamRestoreFocus() {
  if (typeof document === 'undefined' || !tbFocus) return;
  if (Date.now() - tbFocus.at > TB_FOCUS_MS) { tbFocus = null; return; }
  const a = document.activeElement;
  if (a && a !== document.body && a !== document.documentElement) return;
  const reader = document.getElementById('reader-root');
  const readerOpen = !!(reader && reader.querySelector && reader.querySelector('#kit-drawer-title'));
  const view = document.getElementById('view-root');
  const q = (root, sel) => { try { return root ? root.querySelector(sel) : null; } catch { return null; } };
  const visible = (el) => !!el && typeof el.getClientRects === 'function' && el.getClientRects().length > 0;
  const roots = readerOpen ? [reader] : [view];
  let el = null;
  for (const sel of tbFocus.want) {
    for (const r of roots) { const c = q(r, sel); if (visible(c)) { el = c; break; } }
    if (el) break;
  }
  el = el || (readerOpen ? q(reader, '#kit-drawer-title')
    : (q(view, '#tb-crumb-list') || q(view, '#tb-start-join') || q(view, '.kit-op-title, h1')));
  if (!el || typeof el.focus !== 'function') return;
  if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('tabindex', '-1');
  try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch { /* not focusable */ } }
  // Kept (until the next press or its expiry): an action's later paints —
  // Sending… then its outcome — can replace the control focus went to.
}

if (typeof onProChange === 'function') {
  onProChange(() => { if (!inSection() && viewMounted && isCurrentMount(myMountToken)) render(myMountToken); });
}

// v4.19.0: a Team project joined in Setup (the panel beside this page) while its
// Join… is on screen: that press asks once more, so the row never offers it again.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('curator:setup-changed', () => {
    const shown = tb.openId && tb.projects && tb.projects[tb.openId];
    if (inSection() || !viewMounted || !isCurrentMount(myMountToken) || !shown || !(shown.found || []).some((p) => p && p.joined !== true)) return;
    tb.projectsAsked = null;
    teamAskProjects(myMountToken);
  });
}
