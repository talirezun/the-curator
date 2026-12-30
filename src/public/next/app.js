// The Curator — Phase 1 UI redesign shell.
//
// This is a parallel, standalone shell served at /next. It shares nothing
// with src/public/app.js (the shipping app) — no imports, no globals, no
// shared state. Vanilla JS, ES modules (native in every evergreen browser
// — no build step), matching the constraint the design components (React,
// but hookless/stateless-beyond-props) were chosen under: port the
// PATTERN, not the framework.
//
// This file owns the shell infrastructure: a view registry + navigate()
// that enforces two hard rules from the design spec (README.md
// "Interactions & behaviour" + screen 7):
//   1. An overlay (the wiki reader) must never survive a view change.
//   2. Rail navigation always clears the reader AND closes the model
//      picker, unconditionally, before the new view mounts.
// Rule 1 is enforced directly, inline, in navigate() below — the reader is
// global shell state, so there's nothing else to coordinate with.
// Rule 2's other half — the composer's model/length picker — is OWNED by
// whichever view renders it (today: Chat), so navigate() can't reach in
// and close it directly. It's enforced instead via the teardown contract
// every view already gets (see registerView() below): navigate() runs the
// outgoing view's teardown before the next view mounts, and a view holding
// picker-like transient UI state MUST reset it there. See navigate()'s own
// comment for the pointer to where that actually happens today.
//
// Each of the 7 views lives in its own file under views/, imported below
// (see "View registration") for its side effect of calling registerView()
// at its own top level. That import is a real ES-module cycle — every
// views/*.js imports THIS module's exports, and this module imports every
// views/*.js — see the comment at the import block for how that cycle is
// kept safe.
//
// ── Exported shell API — import these from '../app.js' in a view file ──
//
//   registerView(name, { onEnter, onExit })
//     Registers a view under `name`. onEnter(mountToken) runs whenever
//     navigate(name) is called; it may return a teardown function, which
//     navigate() calls right before the NEXT view mounts (use this for
//     timers/listeners that would otherwise outlive one render — most
//     views don't need it). onExit() runs on navigating AWAY from this
//     view, after teardown. Both are optional — omit whichever you don't
//     need. onEnter receives one argument, `mountToken` — see
//     isCurrentMount() below; a view with no async work in onEnter (most
//     of them) can ignore the parameter entirely.
//     If onEnter THROWS, navigate() catches it, renders a visible error
//     card in place of that view (rather than leaving main/sidebar blank —
//     see navigate()'s own comment), and does NOT persist this view as the
//     saved one to restore on the next launch.
//   navigate(name)
//     Switches the active view. Never re-implement the reader/model-picker
//     close rules in a view — navigate() already enforces both before your
//     onEnter runs, unconditionally, for every view.
//   isCurrentMount(mountToken)
//     Returns true iff `mountToken` (the value your onEnter received) still
//     matches the currently mounted view. navigate() bumps the token on
//     EVERY call — including re-entering the same view by name — so a
//     view's async function (a fetch started in onEnter, or in a click
//     handler while the view is mounted) should capture the token ONCE, as
//     a local variable, at the point where it is still known-fresh (the top
//     of onEnter, or the top of a handler invoked synchronously by a real
//     user event — never by re-reading a view's own module-level "current
//     token" variable after an await, which is exactly the bug this
//     paragraph used to invite: that variable gets OVERWRITTEN by the next
//     mount, so a stale continuation that reads it late sees the NEW mount's
//     token and wrongly concludes it is still current. Re-audit finding H1,
//     reproduced in both Chat and Domains before this fix: mount A, navigate
//     to another view (bumping the token, re-running the same file's
//     module-level "myMountToken" to the new value), navigate back — a
//     still-pending fetch from mount A reads the module variable, sees the
//     value the LATEST mount just wrote, and paints A's stale result as if
//     it were current). Thread that captured local through to
//     setSidebar/setMain/openReader as their trailing `token` argument (see
//     below) rather than re-deriving it — those three functions now
//     independently refuse to touch the DOM for a stale token, so getting
//     the capture-and-thread discipline right at even ONE of the two
//     layers (the call site's own early-return, or the primitive's own
//     guard) is enough to stay correct; getting it right at both is what
//     this codebase actually does now, in all four views with real async
//     work. (Settings and Sync used to predate the token primitive and use
//     a hand-rolled `let mounted = false` module flag instead — a THIRD
//     re-audit round found this was not actually equivalent: a boolean can
//     say "is SOME mount of this view still current" but not "is THIS
//     mount still current", which is the entire distinction the token
//     exists to make. Demonstrated live: mount A's abandoned sync push/pull
//     result surfaced under mount B. Both views were migrated to the same
//     token discipline as Chat/Domains; there is no longer a second
//     mechanism anywhere in this shell.)
//   openReader(content, token) / closeReader()
//     Opens/closes the global reader overlay (covers the main column only;
//     rail + sidebar stay live). Any view may open it; only navigate()'s
//     hard rule, Esc, the scrim, and the close button ever close it.
//     `content` is a plain object — every field optional except `slug`:
//       slug              string   — header path chip; also the title
//                                    fallback if `title` is omitted.
//       title             string   — page heading shown in the body.
//       type              string   — 'entities'|'concepts'|'summaries'|null,
//                                    drives the colored type badge.
//       typeLabel         string   — badge text; falls back to `type`, then
//                                    'page'.
//       tags              string[] — plain tag chips rendered after the
//                                    type badge.
//       readonly          boolean  — shows the read-only banner.
//       readonlyNote      string   — that banner's sentence. Painted only
//                                    when `readonly` is set; defaults
//                                    byte-for-byte to "Read-only Shared
//                                    Brain mirror", which is what every
//                                    caller before v3.61.0 got. Agent
//                                    memory passes its own, because a tier-0
//                                    foundation is read-only for a different
//                                    reason from a Shared Brain page and was
//                                    being captioned with that other
//                                    feature's name.
//       loading           boolean  — renders a loading placeholder in place
//                                    of everything below (tags/body/
//                                    backlinks). Call openReader() again
//                                    with the real content once it arrives;
//                                    the scrim/header are patched in place,
//                                    not torn down.
//       error             string   — renders an error message instead of
//                                    content (mutually exclusive with a
//                                    normal render; `loading` wins if both
//                                    are set).
//       bodyHtml          string   — pre-rendered, already-sanitized HTML
//                                    for the page body. The caller owns
//                                    sanitization — this is inserted as-is.
//       backlinks         Array<{path, title, type}> — rendered as
//                                    clickable rows; `type` drives the same
//                                    color dot as the type badge.
//       hideBacklinks     boolean  — omit the BACKLINKS section entirely
//                                    (v3.78.0, additive; for a page that is
//                                    not a wiki page). Absent = printed.
//       onBacklinkClick   function(path, title) — called when a backlink
//                                    row is activated. The reader does not
//                                    navigate itself; the caller decides
//                                    (typically by calling openReader()
//                                    again for the new page).
//       returnFocusTo     string   — the id of the control that opened the
//                                    reader. When the USER dismisses the
//                                    overlay (Esc, the scrim, the ✕) focus
//                                    goes back to that element, so a
//                                    keyboard reader lands where they left
//                                    rather than at <body>. Added in
//                                    v3.56.0 for the Agent memory table,
//                                    whose rows open a handoff here instead
//                                    of printing it on the page. BY ID, not
//                                    by node: every view in this shell
//                                    repaints by innerHTML while the reader
//                                    is up, so the node that was pressed is
//                                    routinely gone by the time it closes.
//                                    Deliberately NOT honoured on the close
//                                    that navigate() performs — leaving the
//                                    view is not a dismissal, and pulling
//                                    focus into a pane that is about to be
//                                    replaced would take it off the rail
//                                    control the user just pressed. Absent
//                                    (every caller before this) means focus
//                                    is left exactly where it was, which is
//                                    the behaviour this field extends.
//       domain            string   — the domain this page belongs to. The
//                                    ONE fact the reader cannot derive for
//                                    itself, and the only thing an entry
//                                    point contributes to the RAW-source
//                                    bar (see "Reader RAW-source bar"
//                                    below — all of the behaviour lives
//                                    here, in the shell). Omit it and the
//                                    bar is simply not shown and no
//                                    request is made: degraded, never
//                                    wrong.
//   setSidebar(html, token) / setMain(html, token)
//     Replace the contextual sidebar / main column content for the view
//     currently mounting. Call once each from onEnter. html is raw markup
//     you build yourself — escape untrusted text with escapeHtml first.
//     `token` is the SAME mount-token contract as isCurrentMount() above:
//     pass the token your call site captured (at onEnter, or at the top of
//     the async function that's about to paint) and this function refuses
//     to touch the DOM if that token is no longer the current mount. This
//     is a second, independent guard layer — not a replacement for
//     checking isCurrentMount() yourself where you also need to skip WORK
//     (building a big HTML string, firing a further fetch) on a stale
//     continuation, only for the DOM write itself.
//
//     MEDIUM-3 fix (re-audit, second round): `token` used to be optional —
//     a call site that omitted it got the OLD, unguarded behaviour, which
//     is exactly how Settings/Sync silently opted out of protection (see
//     the isCurrentMount comment above). It is now REQUIRED and fails
//     CLOSED on omission (isCurrentMount(undefined) is always false, and a
//     console.warn names the offending call site) — every real view passes
//     the mountToken its onEnter received, shared.js / memory.js /
//     ingest.js included. (This comment used to call those three
//     "synchronous stub views ... which have no staleness window of their
//     own". They were, once. They are not now: each one awaits real fetches
//     and guards its own continuations with isCurrentMount, so they pass
//     the token because they need it, not as ceremony.) That parameter is
//     already sitting right there for free; there is no longer a way to opt
//     out by forgetting one argument.
//   eyebrow(text)
//     Small-caps label rendered above a view's <h1>. Escapes `text`.
//   emptyCard({ title, body, actionHtml? })
//     The standard "not wired up yet" placeholder card used by every view
//     stub. `title` is escaped here; `body`/`actionHtml` are raw HTML —
//     escape any interpolated text yourself before passing them in.
//   icon(name, size?)
//     Inline SVG for one of the names in ICON_BODY below (defaults to a
//     plain dot for an unknown name). size defaults to 19 (px).
//   escapeHtml(s)
//     HTML-escapes a string. Use before interpolating any data/user text
//     into html you pass to setSidebar/setMain/openReader.
//   beginDomainWrite(domain, opLabel?)
//     Registers one destructive write as in-flight against `domain` and
//     returns a RELEASE FUNCTION — call it exactly when the write finishes
//     (success or failure). There is no separate "end" call that takes a
//     domain string back; the returned function has already closed over
//     the right one, which is what makes the shipping app's H2 leak (see
//     the "Cross-view write gate" comment near the implementation, below
//     setSidebar/setMain) structurally impossible to reproduce here — a
//     caller has no second copy of the domain to let drift from the first.
//     Calling the handle twice is a safe no-op. `opLabel` is a short string
//     ('ingest', 'push', ...) surfaced by getDomainWriteLabel(); omit it
//     for a generic 'write'.
//   isDomainWriteBusy(domain) / isAnyWriteBusy()
//     THE CONTRACT: `true` iff a write is GENUINELY IN PROGRESS this
//     instant — not "an operation exists", not "something was started and
//     might resume later". For a batch ingest job specifically, "in
//     progress" means status === 'running' (see queueBusyTransition,
//     imported by both this file and views/ingest.js — ONE definition of
//     the predicate; a prior version of the shell's own watcher invented
//     a second, narrower one — "not terminal" — and got it wrong: a
//     'paused' job holds no backend write-registry entry either — see
//     src/brain/ingest-queue.js — so treating it as busy made the client
//     STRICTER than the server it is supposed to mirror). Genuinely
//     survives navigating away from and back to ANY view, or a hard page
//     reload — shell state, like the mount token — for every write kind,
//     including a batch job that outlives the view that started it: see
//     reportPossibleActiveJob() below.
//     WHO THIS IS FOR: any view guarding its OWN controls against a write
//     it cares about — either a write IT started (checking its own
//     domain, e.g. an intra-view cross-mount case) or, via isAnyWriteBusy,
//     a write ANY OTHER surface might be making, for a view (Sync,
//     Domains, Settings are the obvious candidates) that wants to disable
//     an action the backend's write-registry would otherwise 409. Which
//     views actually call this today is a fact about the rest of the
//     codebase on any given day — find out with grep, don't trust this
//     comment to have kept it current; it is exactly the kind of claim
//     that goes stale on someone else's unrelated commit.
//   getDomainWriteLabel(domain)
//     The opLabel of the oldest still-open write on `domain`, or null.
//   onWriteGateChange(fn)
//     Subscribe to any begin/release on the write gate (any domain). Returns
//     an unsubscribe function — call it from your view's teardown so a
//     torn-down view doesn't keep reacting to writes after the user has
//     navigated away. A subscriber re-renders its OWN view's controls
//     (setSidebar/setMain as usual); this primitive never touches DOM
//     itself.
//   reportPossibleActiveJob()
//     Tells the shell's active-job watcher (see its own comment near the
//     implementation, below onWriteGateChange) that a batch ingest job
//     might exist and be worth checking — the watcher re-derives truth
//     from GET /api/ingest-queue/active itself rather than trusting the
//     caller (and re-derives "is it BUSY" via queueBusyTransition, not a
//     bespoke check), so this is a cheap, safe-to-call-liberally signal,
//     not a data channel. Safe (a correct no-op) to call for a job that
//     turns out to be paused, pending, or gone. Called by views/ingest.js
//     (from applyQueueJobSnapshot, the one chokepoint every job snapshot
//     flows through, and from checkActiveQueueJob on mount) and once,
//     unconditionally, from boot() below. Never throws, never blocks.
//
// A view file must not import another view file, and must not reach into
// another view's DOM — the rail/sidebar/main/reader are the only shared
// surfaces, and all of them are reached only through the functions above.

// The shell itself is not a "view", so it is not bound by the rule just
// above — this import is FROM the shared logic module (never from a
// views/*.js file) and exists so the active-job watcher (below) answers
// "is this batch writing" with the exact same predicate views/ingest.js's
// own gate handling already uses, rather than a second one that can
// drift from it — see that section's own comment for the regression this
// closed. ../shared/ingest-queue-logic.js imports nothing itself, so this
// creates no cycle.
import { queueBusyTransition } from './shared/ingest-queue-logic.js';
import { docsUrl } from './shared/docs-links.js';
import { watchFront, visibleTimeout } from './shared/while-visible.js';
import { fmtSize } from './shared/format.js';
import { drawerMarkup, trapTab } from './shared/drawer.js';
import { createSidebarDrawer } from './shared/sidebar-drawer.js';
import { checkModelRetirement } from './shared/model-retirement.js';
import { checkSettingsFiles, armSettingsFileRecheck } from './shared/settings-file-banner.js';
// v3.89.2: the personal-sync run lives in the shell, so the RAIL shows it
// running and then its outcome wherever the user has gone. Neither module
// imports app.js, so this creates no cycle.
import { currentSyncRun, lastSyncOutcome, onSyncRunChange } from './shared/sync-run.js';
import { readSyncStatus, onSyncStatus } from './shared/sync-status.js';
import { showToast } from './shared/toast.js';
import { confirmThen } from './shared/confirm.js';
// navigate()'s question over a Shared Brain wizard that holds typing (v4.5.1
// final round). A live binding, read at call time: the wizard module imports
// app.js too, and nothing here runs before both have evaluated.
import { sharedBrainWizardHoldsTyping, sharedBrainWizardLeaveQuestion, returnFocusToSharedBrainWizard } from './views/shared-brain-wizard.js';
import { patchInPlace } from './shared/morph.js';
// The three-brain rail (B-19/B-26) draws each brain's glyph from the kit's set.
import { icon as kitIcon } from './shared/icons.js';
import { railFooter, RAIL_CONTROLS } from './shared/brains.js';
import { miniRingHtml } from './views/setup/page.js';
import { railName as setupRailName, railCaption as setupRailCaption, puckFigure } from './views/setup/model.js';
// v4.2 — the app-wide Pro switch. initPro() runs first in boot(); the rail
// draws the switch with proSwitchHtml(), which reads the current state.
import { initPro, proSwitchHtml, PRO_TOOLTIP } from './shared/pro.js';
// Plain-language errors (v3.99.2): boot() wraps window.fetch once so "Failed to
// fetch" (the app's own server not answering) reads as a sentence in every
// view. Aborts and Responses pass untouched. net.js imports no app.js: no cycle.
import { installFetchTranslation, errorDetailHtml } from './shared/net.js';
import { watchChanges, tellChanged } from './shared/changed.js';
import { wirePutAway, readPutAway, followBackup, PUT_AWAY } from './shared/put-away.js';

// ── Constants ──────────────────────────────────────────────────────────

const THEME_KEY = 'curator-next-theme';
const VIEW_KEY = 'curator-next-view';
const FONT_SCALE_KEY = 'curator-next-font-scale';

// ── RAIL ORDER (v3.49.0 → v3.64.0) ──────────────────────────────────────
// This used to read: "Rail order matches ARCHITECTURE.md's rail table
// exactly: your brain (Domains) -> your team's brain (Shared Brain) -> your
// agents' brain (Agent memory) -> the way material gets in (Ingest), with
// Chat as the way in to all three ahead of them, then the footer pair."
//
// That ordering is an ONTOLOGY (whose brain is this?) and it put Ingest —
// the way anything gets INTO the app at all — last, behind two surfaces a
// new user has neither joined nor populated. v3.49.0 replaced it with a
// FREQUENCY order over five entries and drew a divider after `domains` to
// mark the last two as "advanced":
//
//   chat -> ingest -> domains   | the everyday loop: ask, add, browse
//   ─────────────────────────── | RAIL_DIVIDER_AFTER drew the line here
//   shared -> memory            | advanced: a cohort you joined, agents
//
// ── THE RAIL IS THREE PLACES, NOT FIVE TABS (v3.64.0, D-A/B/C) ─────────
// Two things were wrong with the five-entry rail, and they are different
// problems that happen to have one fix.
//
//   1. INGEST AND SHARED BRAIN ARE NOT PLACES, THEY ARE THINGS YOU DO TO A
//      DOMAIN. Both are answers to "what about THIS domain" — get material
//      in, share it with a cohort — and both were reached by leaving the
//      domain you were looking at, choosing it again from a second view's
//      own picker, and acting there. They keep their views (below) and gain
//      a SECOND HOST as sections of the domain page, which is where the
//      question is actually asked.
//
//   2. THE DIVIDER SAID "ADVANCED: NOT FOR EVERYONE" ABOUT CONTEXT. Under a
//      positioning where both audiences are first-class — somebody building
//      a wiki, and somebody giving their agents memory — marking the second
//      audience's home surface as the advanced one is not merely redundant,
//      it is actively wrong. Three items also do not need a grouping rule.
//
// What is left reads as a sentence, not a toolbar:
//
//   chat -> domains -> memory   | ask · knowledge · context
//
// NAV_VIEWS is the RAIL. It is NOT the set of views that exist — see
// HOSTED_VIEWS and ALL_VIEWS below, which is the distinction that keeps a
// stored `curator-next-view` of 'ingest' restorable and keeps navigate()
// able to reach both.
// ── THE THREE-BRAIN RAIL (B-19/B-25/B-26, owner 2026-12-02) ──────────────
// Home · Your brain · Team's brain · Agents' brain. The view ids, routes and
// on-disk names are unchanged: Your brain is the `domains` view, Team's brain
// the `shared` view (rebuilt as the Shared Brains place, no sidebar),
// Agents' brain the `memory` view. Chat left the rail: "Ask" is a button in
// every brain's header (it opens this same chat view, scoped), so `chat`
// moved to HOSTED_VIEWS — still registered, restorable and reachable.
const NAV_VIEWS = ['home', 'domains', 'shared', 'memory'];

// ── HOSTED VIEWS (v3.64.0) ──────────────────────────────────────────────
// Registered, navigable, restorable — and NOT on the rail, because their
// everyday home is now a section of the domain page (views/domains.js
// mounts the same panel through the exported section entry points; one
// panel, two hosts). The name says the fact: reachable, and hosted
// elsewhere.
//
// THIS ARRAY IS LOAD-BEARING, in three separate ways, and dropping a name
// from NAV_VIEWS *without* adding it here is the silent-unreachability
// defect this release was most at risk of:
//   • ALL_VIEWS — pickStartView() restores only what ALL_VIEWS holds, so a
//     user who quit on Ingest would otherwise be sent to HOME_VIEW on the
//     next launch with no way to know why;
//   • VIEW_META — scripts/test-next-shell-rail.js asserts SET EQUALITY
//     between VIEW_META's keys and ALL_VIEWS, which is what stops a view
//     existing in one collection and not the other;
//   • navigate() — its gate is the registry, and both files still call
//     registerView(), so the onboarding door, the tray's rail-button clicks
//     and a stored last view all still land.
const HOSTED_VIEWS = ['chat', 'ingest'];

const FOOTER_VIEWS = ['sync', 'settings'];
const ALL_VIEWS = [...NAV_VIEWS, ...HOSTED_VIEWS, ...FOOTER_VIEWS];

// The thin rule separating the everyday group from the advanced group is
// drawn AFTER this view. Null / an unknown name = no divider.
//
// NULL SINCE v3.64.0 (D-C): three entries do not need a grouping rule, and
// the group the divider used to open — "advanced" — contained exactly the
// surface the second audience lives on. The constant stays rather than the
// mechanism being deleted: renderRail() asks per item, so re-drawing a line
// is one word here and nothing else, and scripts/test-next-shell-rail.js §4
// keeps a POSITIVE CONTROL that sets it to a real view name in its own
// sandbox and proves one divider still renders — otherwise "0 dividers"
// would be green for a renderRail() that had lost the ability to draw one.
const RAIL_DIVIDER_AFTER = null;

// The view the rail's own logo button goes to, and the view a FIRST launch
// lands on (see boot()). Domains is the overview — every domain, its page
// and conversation counts, and the project list — which is what "home"
// means in an app whose whole subject is a knowledge base. It is also
// answerable with no API key and no cohort, unlike Chat, which was the old
// default and greets a fresh install with a composer it cannot yet use.
// B-18 (2026-12-02): Home is its own place — "what needs me, anywhere" — and
// the logo and a first launch go there.
const HOME_VIEW = 'home';

// `caption` is the rail's own label, rendered UNDER the icon (v3.49.0).
// It is deliberately not `label` and not `title`:
//   title   — the tooltip and the aria-label. The FULL name, because a
//             screen reader and a hover both have room for it, and
//             "Shared" alone does not say what is shared.
//   label   — the long form used by other surfaces (view headers).
//   caption — ONE WORD, because it sits under a 19px icon in a 72px column
//             (--app-rail-w) and a two-word caption either wraps or gets
//             clipped at the app's Largest text size, where the widest
//             one-word caption already measures 53.27px of a 60px content
//             "Shared Brain" -> "Shared", "Project context" ->
//             "Context"; every other view's name is already one word.
//             NOT an abbreviation in either case — a shortening: the word
//             kept is a real word for the thing, which is why "Memory"
//             could become "Context" without the rail losing meaning.
// Keeping all three means widening the rail is a layout decision, never a
// truncation decision — nothing loses its real name to fit.
const VIEW_META = {
  // `brain` names the brain a place belongs to (shared/brains.js): the rail
  // draws its glyph and wears its accent when active. One label per brain
  // everywhere (B-26): the rail caption, the title and the page kicker agree.
  home:     { label: 'Home',             caption: 'Home',         icon: 'home',          title: 'Home', kit: true },
  chat:     { label: 'Ask',              caption: 'Ask',          icon: 'messageSquare', title: 'Ask' },
  domains:  { label: 'Your brain',       caption: 'Your brain',   icon: 'you',           title: 'Your brain', brain: 'you' },
  shared:   { label: 'Team’s brain',     caption: 'Team’s brain', icon: 'team',          title: 'Team’s brain', brain: 'team' },
  // Phase 2 (2026-11-27, owner decision D3): the rail word was Projects; since
  // B-26 the place is Agents' brain. The view id, URLs, API and on-disk names
  // are unchanged.
  memory:   { label: 'Agents’ brain',    caption: 'Agents’ brain', icon: 'agents',       title: 'Agents’ brain', brain: 'agents' },
  ingest:   { label: 'Add a source',           caption: 'Add a source',   icon: 'upload',        title: 'Add a source' },
  // B-25: "Sync" reads Backup on screen; routes and API unchanged.
  sync:     { label: 'Backup',           caption: 'Backup',   icon: 'refresh',       title: 'Backup' },
  settings: { label: 'Settings',         caption: 'Settings', icon: 'settings',      title: 'Settings' },
};

// ── Icons ──────────────────────────────────────────────────────────────
// Hand-drawn, Lucide-style (24x24 viewBox, round stroke caps/joins,
// currentColor, stroke-width 1.7) — no icon library dependency, no CDN.
// Each key stands in for a specific real Lucide icon (lucide.dev), named
// here so a later phase can swap in the real path data without having to
// re-derive intent from a hand-drawn approximation:
//   messageSquare -> message-square   grid    -> grid-2x2
//   users         -> users            cpu     -> cpu
//   refresh       -> refresh-cw       settings -> settings
//   upload        -> upload           sun      -> sun
//   moon          -> moon             close    -> x
//   book          -> book-open        layers   -> layers
//   dot           -> (not a Lucide icon; a plain filled circle used as a
//                     small status/marker glyph, e.g. the reader's
//                     "PREVIEW" note)
//
// SHELL GAP #3 fix (this set used to be incomplete — see the historical
// note at the bottom of this comment): every glyph below was independently
// hand-drawn by a view file (chat/domains/settings) in a local table before
// being promoted here. Two rules governed the merge, applied consistently
// rather than case-by-case:
//   - Two views' hand-drawn versions of "the same" icon are collapsed into
//     ONE shared entry only when their path coordinates differ by at most
//     ~0.5 of the 24-unit viewBox (i.e. sub-pixel at every size this app
//     renders icons — genuinely indistinguishable, not just "close enough
//     to eyeball"). That covers chevronDown (identical points, one view
//     had drawn it as a <polyline>, the other as an equivalent <path>) and
//     alertCircle (max coordinate delta 0.5 units between chat's and
//     domains' versions).
//   - Anywhere the delta is larger, or the icon is compositionally
//     different (a different number of sub-shapes), BOTH versions are kept
//     under distinct names so no view's rendered pixels change at all:
//     lock/lockAlt, check/checkAlt, sparkles/star.
//   paperclip     -> paperclip          send      -> send
//   search        -> search             plus      -> plus
//   trash         -> trash-2            chevronDown -> chevron-down
//   alertCircle   -> alert-circle       activity  -> activity
//   chevronRight  -> chevron-right      lock      -> lock (domains' version)
//   lockAlt       -> lock (settings' version, ~12% larger body)
//   check         -> check (domains' version)
//   checkAlt      -> check (settings' version)
//   sparkles      -> sparkles (domains' version — star + 2 mini sparkles)
//   star          -> sparkles, simplified (settings' version — star only)
//   folder        -> folder             x         -> x
//   alertTriangle -> triangle-alert     dotRing   -> (not a Lucide icon;
//                     a plain ring used as a neutral/idle status glyph)
//   copy          -> copy

const ICON_BODY = {
  messageSquare: '<path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H9l-4.6 3.68A.5.5 0 0 1 3.6 20.3V17H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/>',
  grid: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.4"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.4"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.4"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.4"/>',
  users: '<circle cx="8.5" cy="8" r="3"/><path d="M2.5 20a6 6 0 0 1 12 0"/><circle cx="16.7" cy="9" r="2.4"/><path d="M15 12.2a5 5 0 0 1 6.5 4.8"/>',
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.6"/><rect x="10" y="10" width="4" height="4" rx="0.8"/><path d="M9 3v2.3M15 3v2.3M9 18.7V21M15 18.7V21M3 9h2.3M3 15h2.3M18.7 9H21M18.7 15H21"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4.5V9h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 19.5V15h-4.5"/>',
  // DEFECT 1 FIX (v3.7.x visual pass): this used to be a circle + 8 short
  // spoke lines with the actual gear-teeth outline hidden behind
  // `opacity="0"` — i.e. it rendered as a smaller, shorter-rayed copy of
  // the `sun` glyph directly below, which is exactly why the theme toggle
  // and the Settings rail button read as the same icon. Replaced with a
  // real cog: a ring + a smaller center hole + 8 short teeth that TOUCH
  // the ring (no gap), as opposed to sun's small dot with long rays that
  // float clear of it — the two are unambiguous at any size, including
  // the 18px the rail footer renders at. Deliberately simple (3 flat
  // primitives, no bezier teeth) rather than a literal Lucide-style cog —
  // an intricate gear turns to mush at 18px.
  settings: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/><path d="M19 12h2.2M17 17l1.5 1.5M12 19v2.2M7 17l-1.5 1.5M5 12h-2.2M7 7l-1.5-1.5M12 5v-2.2M17 7l1.5-1.5"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>',
  moon: '<path d="M20 13.6A8.5 8.5 0 1 1 10.4 4a6.6 6.6 0 0 0 9.6 9.6z"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  book: '<path d="M4 4.8A1.8 1.8 0 0 1 5.8 3H12v18H5.8A1.8 1.8 0 0 1 4 19.2z"/><path d="M20 4.8A1.8 1.8 0 0 0 18.2 3H12v18h6.2a1.8 1.8 0 0 0 1.8-1.8z"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5"/>',
  upload: '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 16v2.8A1.7 1.7 0 0 0 6.2 20.5h11.6a1.7 1.7 0 0 0 1.7-1.7V16"/>',
  dot: '<circle cx="12" cy="12" r="3.2"/>',

  // Promoted from views/chat.js's local table (defect 3):
  paperclip: '<path d="M8 12.5 15.5 5a3 3 0 1 1 4.24 4.24L11 17.99a5 5 0 1 1-7.07-7.07L12 2.85"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  send: '<path d="M4.5 19.5 20 12 4.5 4.5 4.5 10.2 14.5 12 4.5 13.8z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/>',
  plus: '<path d="M12 4.5v15M4.5 12h15"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.7M6.5 6.5l.7 12.4a1.5 1.5 0 0 0 1.5 1.4h6.6a1.5 1.5 0 0 0 1.5-1.4l.7-12.4"/>',
  alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',

  // Promoted from views/domains.js's local table (defect 3):
  activity: '<path d="M2 12h4l3-9 6 18 3-9h4"/>',
  sparkles: '<path d="M12 3l1.6 4.9L18.5 9l-4.9 1.6L12 15.5l-1.6-4.9L5.5 9l4.9-1.6z"/><path d="M19 3.2v3.1M20.6 4.75h-3.1"/><path d="M5 17v2.3M6.15 18.15H3.85"/>',
  chevronRight: '<path d="M9 5l7 7-7 7"/>',
  lock: '<rect x="5" y="10.4" width="14" height="9.1" rx="1.8"/><path d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8"/>',
  check: '<path d="M5 12.6l4.6 4.6L19 7.5"/>',

  // Promoted from views/settings.js's local table (defect 3). Kept
  // distinct from domains' lock/check/sparkles — see the merge-rule note
  // above.
  lockAlt: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  star: '<path d="m12 3-1.9 5.8L4 10.5l6.1 1.7L12 18l1.9-5.8L20 10.5l-6.1-1.7z"/>',
  checkAlt: '<path d="M20 6 9 17 4 12"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alertTriangle: '<path d="M12 9v3.6M12 16.6h.01"/><path d="M10.4 3.6 2.2 18a1.8 1.8 0 0 0 1.55 2.7h16.5A1.8 1.8 0 0 0 21.8 18L13.6 3.6a1.8 1.8 0 0 0-3.2 0z"/>',
  dotRing: '<circle cx="12" cy="12" r="8"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="1.6"/><path d="M4 16V5.6A1.6 1.6 0 0 1 5.6 4H16"/>',
  // v3.76.0 — the rail's Sidebar toggle, shown only in narrow-window drawer
  // mode. Lucide panel-left: a window with its left column drawn in.
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.8"/><path d="M9.5 4.5v15"/>',
  // Fix round A (gate #1): the phone top bar's menu button. Lucide menu.
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};

// DEFECT 1 FIX, the class-level half: `icon()` used to fall back to
// ICON_BODY.dot for any unrecognised name — a real, legitimate glyph used
// elsewhere as a status marker. That is how a broken/missing icon shipped
// unnoticed: the fallback looked like a plausible glyph instead of an
// obviously-wrong one. `dot` is a single small filled circle; nothing on
// screen would ever flag it as "the icon system failed here". A missing
// name now renders a dashed box with an X through it — a shape that does
// not resemble any real icon in ICON_BODY, so it cannot be silently
// mistaken for one — and logs loudly so it's caught in dev, not guessed
// at from a screenshot. See test-next-icons.js for the companion static
// assertion (every VIEW_META[*].icon name exists in ICON_BODY) that
// catches this class of bug BEFORE it ever reaches icon() at runtime.
const MISSING_ICON_BODY = '<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2"/><path d="M8 8l8 8M16 8l-8 8"/>';

export function icon(name, size) {
  const known = Object.prototype.hasOwnProperty.call(ICON_BODY, name);
  if (!known) {
    console.error('[icon] unknown icon name: "' + name + '" — rendering the missing-icon placeholder instead of guessing.');
  }
  const body = known ? ICON_BODY[name] : MISSING_ICON_BODY;
  const px = size || 19;
  return (
    '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + body + '</svg>'
  );
}

// ── State ──────────────────────────────────────────────────────────────

const state = {
  view: null,
  theme: 'dark',
  reader: null,          // { slug, title } or null — overlay open/closed
  fontScale: 'default',  // key into FONT_SCALES — see the Text scale section
};

// ── View registry ──────────────────────────────────────────────────────
//
// Each view registers { onEnter, onExit }. onEnter may return a teardown
// function; navigate() calls it before the next view mounts. This is the
// generic replacement for an `if (target === 'x') { ... } else if (...)`
// chain — views are self-contained and don't know about each other.
//
// `registry` is deliberately `var`, left WITHOUT a top-level initializer,
// and lazily created inside registerView()/navigate() — not
// `const registry = new Map()`. Reason: every views/*.js file imports this
// module AND is imported BY this module (see "View registration" below),
// a real ES-module cycle. Per the spec, a module's dependencies are fully
// evaluated before its OWN top-level statements run — so when the view
// files' top-level `registerView(...)` calls execute, none of THIS
// module's own top-level code (including a `const registry = new Map()`
// line) has run yet. A `const`/`let` binding is in its temporal dead zone
// until its declaration statement actually executes, so reading it that
// early throws; `var` avoids the TDZ (it's `undefined` from the start),
// and the `if (!registry)` guards below create the Map on first use,
// whichever caller reaches it first.
var registry;
var currentTeardown = null;

// ── Mount tracking (async-render guard — H2/H3 fix) ─────────────────────
// Bumped by navigate() on EVERY call, including re-entering the view that
// was already active. A view captures the token its onEnter received (or
// reads it fresh at the top of a click handler while it's the mounted
// view) and compares against isCurrentMount() after any await, before
// touching shared shell surfaces. Kept as a plain module-level counter,
// not `state.view`-keyed — comparing view NAMES would wrongly treat a
// leave-and-return to the same view as "still current" for an async
// operation that was actually abandoned when the user first navigated
// away (its response may itself be stale/superseded by then).
let mountToken = 0;

export function isCurrentMount(token) {
  return token === mountToken;
}

/** The current view's mount token, for a SHELL-level surface (the Setup
 *  panel) that opens a reader drawer over whichever view is mounted. */
export function currentMountToken() { return mountToken; }

export function registerView(name, def) {
  if (!registry) registry = new Map();
  registry.set(name, def || {});
}

// ── The view change: rail first, then a cross-fade (v4.5.1) ─────────────
//
// HISTORY, KEPT SHORT. v3.56.0's maintainer report was "switching views on
// the rail is not fluent": measured, the outgoing column was destroyed and
// the new one mounted in the same task, so there was no leaving gesture at
// all. v3.57.0 answered with an EXIT phase — both columns faded to opacity 0
// over 80 ms, then the mount, then a 180 ms fade-and-slide in. That gave a
// felt departure, and a gap: the 2026-11-29 navigation audit measured the
// main column AND the sidebar at opacity ≈0 for 2-3 frames on every press,
// nothing fully shown before ~230 ms, and the press itself waiting 80 ms
// before anything mounted (AUDIT-navigation-2026-11-29).
//
// THE DESIGN NOW. The departure is kept, the blank is not: the OLD screen
// stays on screen, fading out over `--dur-view-out` (90 ms), while the NEW
// one — already mounted, live and interactive — fades in under it over
// `--dur-view-in` (160 ms). No slide.
//
// WHY NOT THE VIEW TRANSITIONS API (which CONTRACT-nav-v451 asked for, and
// which was built and measured first). Two measured defects, both
// disqualifying on a rail people press quickly:
//   1. IT SWALLOWS INPUT. While a document transition runs (≈220 ms here:
//      capture, the mount, the 160 ms fade), Chromium hit-tests every point
//      to <html> — `::view-transition { pointer-events: none }` does not
//      change it. A rail press 25 ms after another landed on <html> and was
//      lost, and a click into the Chat composer 40 ms into the fade put focus
//      on <body> (HeadlessChrome 158, e2e-navigation's IN checks).
//   2. IT FREEZES THE SCREEN FOR THE MOUNT. Rendering is suppressed from the
//      snapshot until the update callback returns, so a heavy mount (Domains
//      on a 1,500-page wiki: ~200 ms at 4x CPU) holds the OLD frame — rail
//      highlight included — for its whole length.
// So the old columns are kept as DOM instead: their `-inner` elements are
// lifted out of the shell, after the new view has mounted, into two fixed,
// inert, aria-hidden layers over the columns' own boxes (the "leaving
// layers", `.cur-leaving`), which fade out and are removed. The new columns
// are the ordinary, live #view-root and #sidebar, faded in by an opacity-only
// animation (no transform: a transformed #view-root re-anchors fixed
// descendants). Nothing blocks input — the layers take no pointer events —
// and nothing freezes the screen.
//
// THE ORDER:
//   1. In the press's own task: the reader closes, `state.view` and the rail
//      highlight change (renderRailActive).
//   2. The mount, after the browser has PAINTED the rail (a rAF, then a
//      message-channel task): one frame, so no mount — and no re-layout of
//      the departing columns — ever holds the rail back. (Mounting quick
//      views in the press's task was built and measured: it saved one frame
//      of "new content visible" and cost the rail up to 136 ms at 4x CPU when
//      the departing page was heavy.)
//   3. Inside one task, so no frame can show an empty column: the old
//      `-inner` elements are detached, the new view mounts (its synchronous
//      queries see a clean document), and the old elements go into the
//      leaving layers, which are appended AFTER #app-shell (so an id lookup
//      always finds the new view's element first).
//
// WHEN THERE IS NO ANIMATION, the swap is instant and synchronous: the motion
// tokens resolve to 0 (reduced motion, through tokens/motion.css — see
// resolvedMotionMs), the document is hidden, it is the first navigate of the
// session, the view being entered is the one already mounted, or the engine
// has no Element.animate.
//
// LAST REQUESTED VIEW WINS, AND A PRESS NEVER WAITS FOR AN ANIMATION. A
// press before the mount has run retargets it (one mount, of the last
// name asked for). A press while a fade is playing finishes it at once (the
// layers go, the new column is at full opacity) and starts its own.
//
// `_mountedView` is what is ACTUALLY mounted, and it — never `state.view` —
// decides whose teardown and onExit run.
const VIEW_OUT_TOKEN = '--dur-view-out';
const VIEW_IN_TOKEN = '--dur-view-in';
const LEAVING_CLASS = 'cur-leaving';
let _mountedView = null;           // the view whose onEnter has run
let _pendingNav = null;            // { name } from a press until its deferred mount has run
let _fade = null;                  // { layers, anims, timer } while a cross-fade plays
let _afterMountQueue = [];         // callbacks waiting for the pending mount

/** The resolved value of a `--dur-*` token, in milliseconds. 0 means "do not
 *  animate", and every caller must treat it that way.
 *
 *  THIS IS HOW REDUCED MOTION IS READ, and it is deliberately not a
 *  `matchMedia('(prefers-reduced-motion: reduce)')` call. tokens/motion.css
 *  expresses reduced motion by ZEROING the `--dur-*` custom properties at
 *  `:root`, so the honest question is "what is this duration right now",
 *  which also covers a user agent, an embedding or a future rule that zeroes
 *  them for some other reason. One mechanism, one answer. (Three layers in
 *  all: this, the zeroed tokens, and shell.css's `animation: none` on the
 *  leaving layers under reduced motion.)
 *
 *  `document.hidden` returns 0 as well: a hidden document has no rendering
 *  opportunities, so an animation there could hold a column at partial
 *  opacity until the tab is looked at again. Nobody is looking; skip it.
 *
 *  Fails CLOSED (0) on anything unexpected — a shell that cannot read its own
 *  tokens navigates instantly.
 */
function resolvedMotionMs(token) {
  try {
    if (document.hidden === true) return 0;
    if (typeof getComputedStyle !== 'function') return 0;
    const raw = String(getComputedStyle(document.documentElement).getPropertyValue(token) || '').trim();
    if (!raw) return 0;
    const n = parseFloat(raw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return /\dms$/.test(raw) ? n : n * 1000;   // `120ms` | `0.12s`
  } catch {
    return 0;
  }
}

function easingToken(token, fallback) {
  try {
    const v = String(getComputedStyle(document.documentElement).getPropertyValue(token) || '').trim();
    return v || fallback;
  } catch { return fallback; }
}

/** Should this navigation cross-fade? */
function shouldCrossFade(name) {
  if (_mountedView === null || name === _mountedView) return false;
  if (typeof document === 'undefined' || typeof Element === 'undefined'
    || typeof Element.prototype.animate !== 'function') return false;
  return resolvedMotionMs(VIEW_OUT_TOKEN) > 0 && resolvedMotionMs(VIEW_IN_TOKEN) > 0;
}

/** Run `fn` once the frame now being prepared has been PAINTED: a rAF lands
 *  in that frame's rendering step, and a message-channel task posted from it
 *  runs after the frame (a setTimeout would be clamped in a throttled
 *  document; a message is not). Falls back to a plain task.
 *
 *  THE BACKSTOP (v4.5.1 fix round, audit minor 1). A document whose frames
 *  stop — a window that is occluded or minimised without becoming `hidden`,
 *  an embedder that pauses rendering — never runs the rAF, and the mount it
 *  holds would wait with the rail already showing the new place. A short
 *  timer races it, so `fn` runs exactly ONCE, whichever comes first.
 *  AFTER_PAINT_BACKSTOP_MS is far above a frame (16.7 ms) and far below a
 *  wait anyone would read as a dead press. */
const AFTER_PAINT_BACKSTOP_MS = 100;
function afterNextPaint(fn) {
  let done = false;
  let timer = null;
  const once = () => {
    if (done) return;
    done = true;
    if (timer !== null) { try { clearTimeout(timer); } catch { /* gone */ } }
    fn();
  };
  const post = () => {
    if (done) return;
    if (typeof MessageChannel === 'function') {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => { ch.port1.onmessage = null; once(); };
      ch.port2.postMessage(0);
    } else {
      setTimeout(once, 0);
    }
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(post);
    timer = setTimeout(once, AFTER_PAINT_BACKSTOP_MS);
  } else post();
}

/** End a playing cross-fade NOW: the leaving layers go, the new columns are
 *  at full opacity. Idempotent. */
function finishFade() {
  const f = _fade;
  if (!f) return;
  _fade = null;
  if (f.timer) clearTimeout(f.timer);
  for (const a of f.anims) { try { a.cancel(); } catch { /* gone */ } }
  for (const l of f.layers) { try { l.remove(); } catch { /* gone */ } }
}

/** Detach a column's live `-inner` element and measure where it is on
 *  screen, so it can be put back in a leaving layer exactly where it was.
 *  Returns null for a column that is not on screen (the sidebar drawer when
 *  closed) or empty. */
function detachLeaving(id) {
  const host = document.getElementById(id);
  const inner = host && host.firstElementChild;
  if (!inner) return null;
  const hr = host.getBoundingClientRect();
  if (hr.width < 1 || hr.height < 1 || hr.right <= 0 || hr.left >= innerWidth || hr.bottom <= 0 || hr.top >= innerHeight) return null;
  if (getComputedStyle(host).visibility === 'hidden') return null;
  const ir = inner.getBoundingClientRect();
  // The column's VISIBLE box: the scroll container for the sidebar, the
  // scroll container (#main) for the main column, whose content #view-root is.
  const box = id === 'view-root' ? document.getElementById('main') : host;
  const br = box.getBoundingClientRect();
  const rect = {
    left: br.left + box.clientLeft, top: br.top + box.clientTop,
    width: box.clientWidth, height: box.clientHeight,
  };
  inner.remove();
  return { inner, rect, at: { left: ir.left - rect.left, top: ir.top - rect.top, width: ir.width } };
}

/** Put a detached `-inner` back on screen in a leaving layer. */
function liftIntoLayer(d, after) {
  const layer = document.createElement('div');
  layer.className = LEAVING_CLASS;
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.style.left = d.rect.left + 'px';
  layer.style.top = d.rect.top + 'px';
  layer.style.width = d.rect.width + 'px';
  layer.style.height = d.rect.height + 'px';
  const wrap = document.createElement('div');
  wrap.className = LEAVING_CLASS + '-at';
  wrap.style.left = d.at.left + 'px';
  wrap.style.top = d.at.top + 'px';
  wrap.style.width = d.at.width + 'px';
  wrap.appendChild(d.inner);
  layer.appendChild(wrap);
  after.after(layer);
  return layer;
}

/** Put focus on #main, marked as PARKED until it moves (see
 *  `data-focus-parked`): never <body>, and an arrival may still take it. */
function parkFocus() {
  const main = document.getElementById('main');
  if (!main || typeof main.focus !== 'function') return;
  try { main.setAttribute('data-focus-parked', ''); main.focus({ preventScroll: true }); } catch { return; }
  const clear = () => { main.removeAttribute('data-focus-parked'); main.removeEventListener('blur', clear); };
  main.addEventListener('blur', clear);
}

/** The mount, with its departure: see "THE ORDER" above. */
function crossFadeMount(name) {
  finishFade();
  // The outgoing view is torn down (and its scroll remembered) BEFORE its
  // columns are lifted out: a teardown may read its own fields, and once the
  // column is empty #main's scrollTop has collapsed to 0.
  const active = document.activeElement;
  leaveMountedView();
  const shell = document.getElementById('app-shell');
  const leaving = [];
  for (const id of ['view-root', 'sidebar']) {
    const d = shell ? detachLeaving(id) : null;
    if (d) leaving.push(d);
  }
  // Focus that was inside a column being lifted out would otherwise fall to
  // <body> with the node; it is PARKED on #main instead (parkFocus).
  const focusWasLeaving = !!(active && active !== document.body && leaving.some((d) => d.inner.contains(active)));

  mountView(name);

  if (!leaving.length) return;
  const outMs = resolvedMotionMs(VIEW_OUT_TOKEN);
  const inMs = resolvedMotionMs(VIEW_IN_TOKEN);
  const layers = [];
  let anchor = shell;
  for (const d of leaving) { anchor = liftIntoLayer(d, anchor); layers.push(anchor); }
  // PARKED, NOT PLACED: the new view's own arrival may want the focus (the
  // Domains create form's name field after "+ New project"), and those
  // arrivals take it only from <body> or from a PARKED element. #main is a
  // landmark with tabindex -1 and no ring (shell.css). A rail press never
  // gets here: its focus is on the rail, which is not lifted.
  if (focusWasLeaving && !document.getElementById('view-root').contains(document.activeElement)) parkFocus();
  const anims = [];
  try {
    // Both on --ease-out (decelerating): the old picture starts leaving at
    // once, so the new one reads through it within a few frames.
    const ease = easingToken('--ease-out', 'ease-out');
    for (const l of layers) anims.push(l.animate([{ opacity: 1 }, { opacity: 0 }], { duration: outMs, easing: ease, fill: 'forwards' }));
    for (const id of ['view-root', 'sidebar']) {
      const el = document.getElementById(id);
      if (el) anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: inMs, easing: ease }));
    }
  } catch { /* an engine that refuses: the layers are removed by the timer below */ }
  const f = { layers, anims, timer: null };
  _fade = f;
  const done = () => { if (_fade === f) finishFade(); };
  // Ends with the longer of the two fades; the timer is the backstop for a
  // document whose timeline stalls (hidden mid-fade), and never leaves a
  // column at partial opacity for longer than it takes to fire.
  const last = anims.length ? anims[anims.length - 1] : null;
  if (last && last.finished && typeof last.finished.then === 'function') last.finished.then(done, () => {});
  f.timer = setTimeout(done, Math.max(outMs, inMs) + 400);
}

function runPendingNav() {
  if (!_pendingNav) return;
  const target = _pendingNav.name;
  _pendingNav = null;
  // Motion may have been turned off, or the document hidden, while waiting.
  if (shouldCrossFade(target)) crossFadeMount(target);
  else mountView(target);
}

export function navigate(name, opts) {
  // THE GATE IS THE REGISTRY, AND ITS FAILURE MODE WAS SILENCE (v3.64.0).
  // An unknown name returned here with nothing rendered, nothing logged and
  // no exception — so a rail button, a tray click or a restored last view
  // pointing at a view that had been renamed or dropped read as a DEAD APP.
  // That is not hypothetical: v3.64.0 took two names off the rail, and the
  // whole of HOSTED_VIEWS exists so those two stay registered. The refusal
  // itself is correct and stays (navigate() must never throw at a user), but
  // it now SAYS SO — a console line is the cheapest possible cure for a
  // failure whose entire cost was that nobody could see it.
  if (!registry || !registry.has(name)) {
    try {
      console.warn('[curator] navigate(): no view registered as ' + JSON.stringify(name)
        + ' — nothing happened. Views register themselves in views/<name>.js;'
        + ' see NAV_VIEWS / HOSTED_VIEWS in app.js.');
    } catch { /* a console that refuses must not become the failure */ }
    return;
  }

  // TYPED TEXT IN THE READER IS NOT THROWN AWAY BY A PRESS (v4.5.1). The
  // reader is closed below unconditionally, so a rail press with a harness
  // name or a folder path half-typed into it lost it with no word. It asks
  // first, and nothing moves (no rail highlight, no mount) until the person
  // answers: Keep editing leaves everything as it was; Discard and go makes
  // the same navigation again, with `discardReader`.
  if (!(opts && opts.discardReader === true) && readerHasTypedText()) {
    const asked = askBeforeClosingReader(name, opts);
    if (asked && typeof asked.catch === 'function') asked.catch((err) => console.error('[next] the reader question failed', err));
    return;
  }

  // THE SHARED BRAIN WIZARD IS NOT THROWN AWAY BY A NAVIGATION EITHER (v4.5.1
  // final round, re-audit open 2). Its host's teardown closes it
  // unconditionally (views/shared.js), and a minted admin token is shown
  // once. A real click cannot reach the rail through the wizard's scrim, but
  // the Mac app's ⌘, and its tray items click the rail button from the main
  // process (desktop/main.js), and every programmatic navigate() comes here:
  // while the wizard holds typed text, a checked token or a minted admin
  // token, the same question as the reader's, and nothing moves until it is
  // answered. Keep editing returns the focus into the wizard; only Discard
  // and go discards. A wizard holding nothing closes as before.
  if (!(opts && opts.discardWizard === true) && sharedBrainWizardHoldsTyping()) {
    const asked = askBeforeClosingWizard(name, opts);
    if (asked && typeof asked.catch === 'function') asked.catch((err) => console.error('[next] the wizard question failed', err));
    return;
  }

  // Hard rule (design spec, "Interactions & behaviour"): rail selection
  // clears the reader and closes the model picker. This runs on EVERY
  // navigation, unconditionally, before anything else — a view is never
  // given the chance to leave either open behind it.
  //
  // Reader: global shell state, closed directly, right here. Closed
  // INSTANTLY, not through dismissReader()'s animated path — the column it
  // sits over is about to be replaced, and an overlay outliving its own
  // backdrop is the "buggy" reading this release exists to remove.
  //
  // Model/length picker: NOT closed here. It's owned by whichever view
  // renders it (today: Chat's composer, views/chat.js) — this function has
  // no picker state to close. The guarantee instead comes from running the
  // outgoing view's teardown below, BEFORE the next view mounts: chat.js's
  // registerView('chat', ...) returns a teardown that resets its own
  // `state.openPicker` to null. If you're adding a new view with its own
  // popover/dropdown/inline-confirm, reset it in that view's teardown the
  // same way — this is the one place that guarantee is honoured, and nothing
  // here can do it for you.
  closeReader();

  // v4.20.0: the wide Setup covers the pages, so a page that opens makes it
  // step aside (narrow, beside the page, its place kept). HERE, at the one
  // gate every page opens through: the rail, "Open the project", any door.
  setupStepAside(name);

  // Acknowledge the click in this frame, before anything else.
  state.view = name;
  renderRailActive();

  // LAST REQUESTED VIEW WINS: a deferred mount not yet run is retargeted,
  // never doubled.
  if (_pendingNav) { _pendingNav.name = name; return; }

  // A fade still playing is finished at once — the press does not wait.
  finishFade();

  if (!shouldCrossFade(name)) { mountView(name); return; }

  // The mount waits for the rail to be PAINTED first (one frame, ≤ 16 ms):
  // a mount in this task would put the highlight in the same frame as the
  // new view's layout, the old columns' re-layout in their layers, and the
  // mount itself — measured at up to 136 ms at 4x CPU leaving Domains.
  _pendingNav = { name };
  afterNextPaint(runPendingNav);
}

/** The question a navigation asks when the reader holds typed text. Its
 *  tone keeps the focus on Keep editing, so Enter never discards; Keep
 *  editing puts the focus back in the field holding the text. */
function askBeforeClosingReader(name, opts) {
  const where = (VIEW_META[name] && VIEW_META[name].label) || 'another place';
  const field = readerTypedField();
  return confirmThen({
    title: 'Discard what you typed?',
    message: 'The reader holds text you typed that is not saved. Going to ' + where + ' closes it.',
    confirmLabel: 'Discard and go',
    cancelLabel: 'Keep editing',
    tone: 'danger',
    onCancel: () => { if (field && field.isConnected && typeof field.focus === 'function') { try { field.focus({ preventScroll: true }); } catch { /* gone */ } } },
    onConfirm: () => navigate(name, Object.assign({}, opts || {}, { discardReader: true })),
  });
}

/** The question a navigation asks when the Shared Brain wizard holds typing
 *  (the same shape as the reader's). */
function askBeforeClosingWizard(name, opts) {
  const where = (VIEW_META[name] && VIEW_META[name].label) || 'another place';
  const q = sharedBrainWizardLeaveQuestion(where);
  return confirmThen({
    title: q.title,
    message: q.message,
    detail: q.detail || undefined,
    confirmLabel: 'Discard and go',
    cancelLabel: 'Keep editing',
    tone: 'danger',
    onCancel: () => returnFocusToSharedBrainWizard(),
    onConfirm: () => navigate(name, Object.assign({}, opts || {}, { discardWizard: true })),
  });
}

/** Run `cb` once the view that navigate() was last asked for is mounted.
 *
 *  Immediate when nothing is pending, so it is always safe to wrap a
 *  post-navigation DOM read in it. Errors are contained: a throwing callback
 *  must never break a mount.
 */
export function afterViewMount(cb) {
  if (typeof cb !== 'function') return;
  if (!_pendingNav) { try { cb(); } catch (err) { console.error('[next] afterViewMount callback failed', err); } return; }
  _afterMountQueue.push(cb);
}

// ── Kept data is dropped when the knowledge folder changes (v4.5.1) ───────
// Four places keep their last READ across a visit (Domains' list, Sync's
// status, Chat's list and thread, Projects' index) and paint it at once on
// the next entry while it is read again. That read belongs to ONE knowledge
// folder: after a switch (Settings › Knowledge base, or Domains' "Open a
// different folder") the next visit must not paint the other folder's
// domains, counts or conversations, even for the length of a refresh (audit
// minor 5, v4.5.1 fix round). Each view registers what to drop
// (onKeptDataDrop); the switch is observed at the ONE place every client
// call passes, the fetch wrapper boot() installs (watchKnowledgeFolderSwitch),
// so a caller that forgets cannot reintroduce it.
// `var`, created on first use, for the same reason as `registry`: views
// register at module evaluation, which in the import cycle runs before this
// line has (a `const` here would be in its temporal dead zone).
var _keptDataDroppers;
/** Register what to drop on a knowledge-folder switch. Returns an
 *  unsubscribe. */
export function onKeptDataDrop(fn) {
  if (typeof fn !== 'function') return () => {};
  if (!_keptDataDroppers) _keptDataDroppers = new Set();
  _keptDataDroppers.add(fn);
  return () => { _keptDataDroppers.delete(fn); };
}
/** Drop every view's kept data now. A dropper that throws is logged and the
 *  others still run. */
export function dropKeptData() {
  for (const fn of Array.from(_keptDataDroppers || [])) {
    try { fn(); } catch (err) { console.error('[next] a kept-data dropper failed', err); }
  }
}
/** Is this request the one that switches the knowledge folder? PURE. */
export function isKnowledgeFolderSwitch(input, init) {
  try {
    const method = String((init && init.method) || (input && typeof input === 'object' && input.method) || 'GET').toUpperCase();
    if (method !== 'POST') return false;
    const raw = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : String(input || ''));
    const p = new URL(raw, 'http://x').pathname.replace(/\/+$/, '');
    return p === '/api/config/pick-folder' || p === '/api/config/domains-path';
  } catch { return false; }
}
/** Wrap `target.fetch` once so a successful folder switch drops the kept
 *  data. A cancelled pick also drops it: a re-read costs one refresh, a kept
 *  read from another folder costs the truth. */
function watchKnowledgeFolderSwitch(target) {
  const orig = target && target.fetch;
  if (typeof orig !== 'function' || orig.__curatorFolderWatch) return;
  const wrapped = function fetch(input, init) {
    const p = orig.call(target, input, init);
    if (!isKnowledgeFolderSwitch(input, init)) return p;
    return Promise.resolve(p).then((res) => { if (res && res.ok) dropKeptData(); return res; });
  };
  Object.defineProperty(wrapped, '__curatorFolderWatch', { value: true });
  target.fetch = wrapped;
}

// ── Scroll per place (v4.5.1) ────────────────────────────────────────────
// Each place's main-column scroll is remembered when it is left and given
// back when it is returned to — Home, Domains, Projects, Sync and Settings
// (Home since the integration, 2026-12-02: a return drew its top, not the
// list the person left; e2e-navigation G4 375). Chat is
// not on the list: it pins its own thread to the bottom. An arrival that
// carries a REQUEST (a domain, a fold, a Settings section, a chat scope) is
// going somewhere specific and starts at the top, as resetMainScroll says.
// Only scrollTop is written: a restore never moves focus.
const SCROLL_KEPT_VIEWS = new Set(['home', 'domains', 'memory', 'sync', 'settings']);
const _scrollByView = new Map();

function navigationRequestPending(name) {
  // A view that keeps its OWN arrival request (Projects' requestProject in
  // views/memory.js: "Open in Projects", Settings' "Connect an agent")
  // declares it on its registration as `hasPendingRequest()`; the shell's own
  // four slots are read here. (Audit M1, v4.5.1 fix round: only the four were
  // read, so a Projects arrival carrying a project request landed at the
  // remembered scroll instead of the top.) A throwing predicate counts as
  // "no request": scroll is a comfort, never a reason a mount fails.
  try {
    const def = name && registry ? registry.get(name) : null;
    if (def && typeof def.hasPendingRequest === 'function' && def.hasPendingRequest()) return true;
  } catch { /* fall through to the shell's own slots */ }
  // The four slots are declared further down this module; a read before
  // their declarations have run (the module cycle the registry comment
  // describes) is treated as "no request".
  try {
    return !!(_pendingDomainRequest || _pendingDomainFoldRequest || _pendingSettingsSectionRequest || _pendingChatScopeRequest);
  } catch { return false; }
}

/** Remember the mounted place's scroll, while its column still holds its
 *  content (an empty column reads 0, which is not where the user was). */
function rememberScroll() {
  const host = typeof document !== 'undefined' ? document.getElementById('main') : null;
  const vr = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  if (_mountedView && host && vr && vr.firstElementChild && SCROLL_KEPT_VIEWS.has(_mountedView)) {
    _scrollByView.set(_mountedView, host.scrollTop);
  }
}

/** The mounted view's teardown and onExit, run ONCE per mount, while its
 *  DOM is still in the document (crossFadeMount calls this before it lifts
 *  the columns out, so a teardown that reads its own fields still finds
 *  them; mountView calls it again and it is then a no-op). */
let _leftMount = -1;
function leaveMountedView() {
  if (_leftMount === mountToken) return;
  _leftMount = mountToken;
  rememberScroll();
  const prev = _mountedView;
  if (currentTeardown) {
    try { currentTeardown(); } catch (err) { console.error('[next] view teardown failed', err); }
    currentTeardown = null;
  }
  if (prev && registry.has(prev) && typeof registry.get(prev).onExit === 'function') {
    try { registry.get(prev).onExit(); } catch (err) { console.error('[next] onExit failed', err); }
  }
}

function mountView(name) {
  const host = typeof document !== 'undefined' ? document.getElementById('main') : null;
  const restoreTo = (SCROLL_KEPT_VIEWS.has(name) && !navigationRequestPending(name)) ? (_scrollByView.get(name) || 0) : null;
  leaveMountedView();

  state.view = name;
  _mountedView = name;
  mountToken += 1;
  const myToken = mountToken;

  renderRailActive();

  // Rail sync badge, refreshed on every view change. This is the /next
  // equivalent of the shipping app's "refresh on every tab click": the
  // common case is a user doing something that creates pending work (delete
  // a domain, ingest a file, compile a conversation) and then moving to
  // another screen — the badge is correct by the time they land. Never
  // awaited; the function cannot throw.
  refreshSyncBadge();

  const def = registry.get(name);
  // THE "THIS VIEW DRAWS NO SIDEBAR" FLAG (v4.6.0). A view registered with
  // `noSidebar: true` (Settings; Sync since v4.8.0 — each one object page whose tabs are its
  // navigation) takes the sidebar column out of the grid while it is
  // mounted: `data-no-sidebar` on <html>, read by shell.css (the column, the
  // drawer's scrim and the rail's Sidebar toggle go; --app-sidebar-col is 0,
  // so the reader and the guide follow). Set BEFORE onEnter, in the same task
  // as the view's first paint, so no frame lays the new view out beside an
  // empty column; cleared for every other view. (Until v4.6.0's final round
  // views/settings.css did this itself with `:root:has(#view-root .stg-head)`.)
  try {
    const de = typeof document !== 'undefined' ? document.documentElement : null;
    if (de) {
      if (def && def.noSidebar === true) de.setAttribute('data-no-sidebar', '');
      else de.removeAttribute('data-no-sidebar');
    }
  } catch { /* a document that refuses: the view still mounts */ }
  let result = null;
  let mountFailed = false;
  try {
    result = typeof def.onEnter === 'function' ? def.onEnter(myToken) : null;
  } catch (err) {
    // A throwing onEnter used to propagate straight out of navigate() —
    // state.view and VIEW_KEY (below) had ALREADY been set by the time it
    // threw, so the rail highlighted this view while main and sidebar
    // stayed exactly as the PREVIOUS view left them (or blank, if this was
    // the very first navigate() of the session). Reproduced by appending a
    // throw to a view's onEnter: the rail lit up, nothing else rendered,
    // and no error was visible anywhere in the UI. Catching here and
    // painting an explicit error card means a broken view degrades loudly
    // instead of silently, and — combined with deferring the VIEW_KEY
    // write below — a reload doesn't land back on the same broken view
    // forever.
    mountFailed = true;
    handleMountFailure(name, err);
  }
  if (typeof result === 'function') currentTeardown = result;

  // The place's scroll, given back after its first paint and in the same
  // task, so no frame shows the place at the top before it moves. A view
  // that paints only later is clamped here and re-asked once, a frame on.
  if (restoreTo !== null && host) {
    host.scrollTop = restoreTo;
    if (restoreTo > 0 && Math.abs(host.scrollTop - restoreTo) > 1 && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { if (isCurrentMount(myToken) && host.scrollTop === 0) host.scrollTop = restoreTo; });
    }
  }

  // Persist the view choice only once onEnter has actually succeeded —
  // see the mountFailed comment above. A failed mount leaves VIEW_KEY
  // pointing at whatever last mounted cleanly, so a reload has an escape
  // hatch instead of reproducing the crash on every launch.
  if (!mountFailed) {
    try { localStorage.setItem(VIEW_KEY, name); } catch { /* private mode etc. */ }
  }

  // Drained LAST, after onEnter has painted — that is the whole point of the
  // queue. Taken by value first so a callback that itself navigates (and so
  // queues another) cannot loop here.
  if (_afterMountQueue.length) {
    const queued = _afterMountQueue;
    _afterMountQueue = [];
    for (const cb of queued) {
      try { cb(); } catch (err) { console.error('[next] afterViewMount callback failed', err); }
    }
  }
}

// Shared by both failure paths below (the synchronous catch in navigate(),
// and the async reporter a view's own detached background work calls into).
// Renders the error card AND (re-audit finding L1) stops treating the
// broken view as the one to restore on the next launch — previously only a
// SYNCHRONOUS onEnter throw skipped the VIEW_KEY write (mountFailed, above);
// a view that mounted fine yesterday and starts throwing after an update
// (or throws only from its async half, see reportAsyncMountFailure) had
// already been persisted as VIEW_KEY on some earlier, still-good launch, and
// nothing here ever un-persisted it — so every subsequent reload landed
// straight back on the error card with no recovery path but manually
// clearing localStorage. Removing the key (rather than writing a view name
// directly) reuses boot()'s own existing default — HOME_VIEW since v3.49.0,
// 'chat' before it — so there is exactly one place that decides what "no
// saved view" means, and moving that default moves this recovery with it.
function handleMountFailure(name, err) {
  console.error('[next] onEnter failed for view "' + name + '"', err);
  renderMountErrorCard(name, err);
  try { localStorage.removeItem(VIEW_KEY); } catch { /* private mode etc. */ }
  // LOW-8 fix (third re-audit round): a view whose onEnter kicked off
  // MULTIPLE detached loads (or whose `mounted`-boolean predecessor state
  // is still "true") can have a SECOND one resolve after this one already
  // painted the error card — the card's own <div class="main-inner"> has
  // no reader/renderShell of its own to protect it, so that second loader's
  // ordinary render() call silently overwrites it with a half-good view,
  // and VIEW_KEY stays cleared while the card is gone — the failure
  // becomes invisible again. Bumping mountToken here invalidates the
  // failed mount's OWN token retroactively: any isCurrentMount(token)
  // check tied to it — sync or async, this call or a sibling one for the
  // same view — now reads false, same as if the user had already
  // navigated away. The next real navigate() bumps again regardless, so
  // this never collides with a legitimate future mount.
  mountToken += 1;
}

// M1 fix: navigate()'s try/catch above only wraps the SYNCHRONOUS call to
// def.onEnter(myToken) — Chat's boot() and Domains' loadDomainsList() do
// their real work in async functions invoked WITHOUT awaiting (onEnter
// itself is synchronous and returns before either settles), so a throw from
// deep inside one of them becomes a rejected promise that unwinds nowhere
// navigate()'s try/catch can see. Reproduced: appending a throw partway
// through boot() (after its first await) produced a bare console
// "Uncaught (in promise)" entry and otherwise silent UI — no error card,
// mountFailed never flipped, and VIEW_KEY was happily persisted as the
// broken view, so a reload reproduced the crash forever.
//
// A view whose onEnter kicks off detached async work MUST attach
// `.catch((err) => reportAsyncMountFailure(token, err))` to that work,
// passing the SAME token onEnter received (or one captured from it). The
// isCurrentMount() check below is what stops a failure from an ALREADY-
// abandoned mount (the user navigated away before the rejection arrived)
// from painting an error card over whatever view is on screen now — that
// failure genuinely doesn't matter anymore; nothing is showing it.
export function reportAsyncMountFailure(token, err) {
  if (!isCurrentMount(token)) return;
  handleMountFailure(state.view, err);
}

// LOW-7 fix: a user-triggered ACTION (send a message, select a conversation,
// delete one, switch a domain, rescan, run a fix…) that's kicked off
// detached (not awaited by its caller) can ALSO reject unexpectedly — but
// painting the full mount-error card over an otherwise-healthy, still-
// mounted view would be wrong: the view itself didn't fail, one action on
// it did. This is just a console-visible backstop so a genuine bug there
// shows up as a clearly-labelled error instead of a bare, unattributed
// "Uncaught (in promise)" — attach it with `.catch(reportAsyncActionFailure)`
// at any detached action call site that has no more specific handling.
export function reportAsyncActionFailure(err) {
  console.error('[next] action failed:', err);
}

// Rendered by navigate() in place of a view whose onEnter threw. Deliberately
// built here (not via a view's own render helpers, which is exactly what
// just failed) and touches #view-root and #sidebar directly — the same two
// elements setMain()/setSidebar() would have written.
function renderMountErrorCard(name, err) {
  const meta = VIEW_META[name];
  const title = meta ? meta.title : name;
  const detail = err && (err.stack || err.message) ? String(err.stack || err.message) : String(err);

  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.innerHTML = '';

  const root = document.getElementById('view-root');
  if (root) {
    root.innerHTML =
      '<div class="main-inner">' +
        '<div class="mount-error-card" role="alert">' +
          '<div class="mount-error-title">' + escapeHtml(title) + ' hit an error and could not open</div>' +
          '<div class="mount-error-body">Your knowledge files on disk are untouched — this is a display problem only. ' +
          'Pick another item in the rail, or reload the page.</div>' +
          '<pre class="mount-error-detail">' + escapeHtml(detail) + '</pre>' +
        '</div>' +
      '</div>';
  }
}

// ── Reader overlay (global — any view can open it) ─────────────────────

// Object.create(null): these are indexed by `p.type`/`b.type`, which comes
// from server-supplied page/backlink data — a page whose folder/type field
// were ever literally "__proto__" (or "constructor", "toString", ...) would
// otherwise resolve to a real Object.prototype member instead of `undefined`
// through a plain `{}`, and the `|| fallback` below wouldn't catch it
// because that member is truthy. A null-prototype object makes every such
// key a normal (missing) own-property lookup — NIT fix, app.js:454.
const READER_TYPE_CLASS = Object.assign(Object.create(null), {
  entities: 'reader-chip-entity',
  concepts: 'reader-chip-concept',
  summaries: 'reader-chip-summary',
});
const READER_TYPE_DOT = Object.assign(Object.create(null), {
  entities: 'background:var(--type-entity)',
  concepts: 'background:var(--type-concept)',
  summaries: 'background:var(--type-summary)',
});

// MEDIUM-3 fix (second re-audit round): `token` used to be OPTIONAL here —
// `if (token !== undefined && !isCurrentMount(token)) return;` — so a call
// site that omitted it entirely got the OLD, unguarded behaviour. That is
// exactly how settings.js and sync.js silently opted out: they kept their
// own hand-rolled `mounted` boolean and never passed a token to
// setSidebar/setMain at all, so the primitive's own guard never even ran
// for them. A boolean can't tell "still mounted" apart from "REmounted"
// (bump the token, re-enter the SAME view by name) — which is the entire
// reason the token exists (see isCurrentMount's doc comment) — so that
// boolean shape reintroduced the identical class of bug this whole
// mechanism exists to close, just in two files instead of none.
//
// Fixed by making the token REQUIRED, not advisory: every real caller now
// passes one, shared.js / memory.js / ingest.js included. Those three were
// once described here as "synchronous stub views ... with no staleness
// window of their own"; that stopped being true as each was built out. All
// three now await real fetches and guard their continuations with
// isCurrentMount, so the token they pass is load-bearing rather than
// ceremony — which is the stronger version of the same point.
// `guardMountToken` below fails CLOSED
// on omission (isCurrentMount(undefined) is always false — mountToken is a
// real number by the time any view can call this) — a forgotten token
// means nothing renders, a loud and immediately visible bug, not a quiet
// reintroduction of the staleness hole — and logs a console.warn naming
// the exact call site, so "make omission impossible" doesn't need a
// SECOND enforcement mechanism on top of the loud failure itself.
function guardMountToken(fnName, token) {
  if (isCurrentMount(token)) return true;
  if (token === undefined) {
    console.warn(
      '[next] ' + fnName + '() called without a mount token — refusing to render. ' +
      'Every caller must pass the token its onEnter received (or captured from it) as the trailing argument.'
    );
  }
  return false;
}

// MEDIUM-3 fix (third re-audit round): the mount token (isCurrentMount)
// only detects a VIEW change — navigate()'s hard rule already closes the
// reader on every one of those, and openWikiReader's captured `mount`
// already covers the case where a citation fetch resolves after the user
// left entirely. But pressing Esc, clicking the scrim, or the ✕ button
// closes the reader WITHOUT any navigation — nothing about the mount
// changes — so a citation click that was still mid-fetch when the user
// closed the reader used to resolve, find the mount still current, and
// call openReader() again, re-opening the overlay on top of whatever the
// user went back to look at. `readerEpoch` is a second, independent piece
// of shell state for exactly this: it bumps on EVERY call to openReader()
// (a new open, or a repaint of the current open — e.g. swapping a loading
// placeholder for fetched content) AND on every closeReader() call. A
// caller captures the value openReader() returns and, after any await,
// checks isCurrentReader(epoch) before painting again — same capture-by-
// value discipline as isCurrentMount, just for "is this reader session
// still the one on screen" rather than "is this view still mounted". This
// also incidentally closes a second race for free: two rapid, DIFFERENT
// citation clicks now correctly let only the later one paint, since the
// second openReader() call bumps past the first one's captured epoch.
let readerEpoch = 0;

// `epoch` must be a value a caller previously got back FROM openReader() —
// see its return-value contract immediately below. Comparing against a
// value from anywhere else (a stale closure variable, a guess) defeats the
// whole mechanism the same way re-reading myMountToken late defeats
// isCurrentMount.
export function isCurrentReader(epoch) {
  return epoch === readerEpoch;
}

export function openReader(content, token) {
  // LOW-2 fix (re-audit, third round): this used to `return readerEpoch`
  // on the guarded (stale-token) path — i.e. the CURRENT epoch, which
  // isCurrentReader() would then report as "yes, still current" to
  // whoever asked. chat.js happens to be safe only because openWikiReader
  // checks isCurrentMount(mount) on the line BEFORE isCurrentReader(epoch)
  // in both its success and catch branches, so a stale-token call here
  // never actually reaches the isCurrentReader check with this bogus
  // "current" value. That ordering is load-bearing and lives in a
  // DIFFERENT file — reorder those two lines, or add a second reader
  // caller that checks isCurrentReader alone, and the Esc race this
  // primitive exists to close comes back silently. Returning -1 instead
  // (readerEpoch only ever increments from 0 and is compared with `===`,
  // so it can never legitimately equal -1) makes a guarded call's return
  // value UNCONDITIONALLY stale, closing the gap without depending on any
  // caller's line order.
  if (!guardMountToken('openReader', token)) return -1;
  readerEpoch += 1;
  state.reader = content || null;
  renderReader();
  return readerEpoch;
}

export function closeReader() {
  readerEpoch += 1;
  if (state.reader === null) return;
  state.reader = null;
  renderReader();
}

// THE USER DISMISSING THE READER, as opposed to navigate() closing it on the
// way out of a view. Only this path honours `returnFocusTo` (see the payload
// contract above): after Esc, the scrim or the ✕ the user is still on the page
// they opened the reader from, so focus belongs on the control they pressed;
// after a navigation that control is about to be destroyed and the focus the
// user actually wants is the rail item they just activated.
//
// Only this path ANIMATES the close, for the same reason. closeReader() is
// still the instant one, so navigate() replaces the column with nothing
// hanging over it.
//
// HOW THE ANIMATED CLOSE STAYS HONEST. Shell state goes to "closed"
// immediately — `state.reader = null` and a bumped `readerEpoch`, exactly as
// closeReader() would — so nothing can paint into a reader that is on its way
// out, a second Esc is a no-op, and `isCurrentReader()` answers no. What
// lingers for the fade is a PURELY DECORATIVE node: it loses its `id`, its
// `role` and `aria-modal` (so assistive technology stops seeing a dialog the
// app considers closed), gains `aria-hidden` and `.reader-closing`, and the
// `.open` class it loses already turns off `pointer-events` in shell.css.
// renderReader() ignores anything carrying `.reader-closing`, so a reader
// re-opened mid-fade takes the first-open path — whose `innerHTML =` write
// removes the ghost outright, and whose `finish()` then finds no parent and
// no-ops. closeReader()'s `innerHTML = ''` clears it the same way. There is
// therefore no state in which two scrims can both answer to `#reader-scrim`
// or `#reader-source-bar`.
//
// Because the node is decorative and inert, focus moves IMMEDIATELY rather
// than after the fade — the old comment's rule (never focus behind a live
// aria-modal dialog) is satisfied by there no longer being one.
function dismissReader() {
  const back = state.reader && typeof state.reader.returnFocusTo === 'string'
    ? state.reader.returnFocusTo : null;
  // `afterDismiss` (release 6.1, m11): a reader opened from a page drawer
  // brings that drawer back when it closes; the view places focus. If it
  // cannot, focus falls back as below.
  const after = state.reader && typeof state.reader.afterDismiss === 'function'
    ? state.reader.afterDismiss : null;

  const scrim = liveReaderScrim();
  const ms = scrim ? resolvedMotionMs(READER_CLOSE_TOKEN) : 0;

  if (ms <= 0) {
    closeReader();
  } else {
    readerEpoch += 1;
    state.reader = null;
    detachReaderScrim(scrim, ms);
  }

  if (after) {
    let placed = false;
    try { placed = after() === true; } catch { placed = false; }
    if (placed) return;
  }
  if (!back) return;
  // F5 (audit 2026-12-01): the control to return to is gone (a repaint, a
  // tab switch): focus lands on the main column, never on body.
  const el = document.getElementById(back) || document.getElementById('main');
  if (!el || typeof el.focus !== 'function') return;
  // preventScroll: the row is where the user left it, and scrolling to it
  // would undo the reading position the page kept while the reader was up.
  try { el.focus({ preventScroll: true }); } catch { /* non-focusable in some engines */ }
}

/** Does the open reader hold text the user typed that a close would lose?
 *  A text field whose value is not blank and differs from the value it was
 *  drawn with (the harness name, the project folder, a folder path…). A
 *  pre-filled field left as drawn is not typing. */
export function readerHasTypedText() {
  return readerTypedField() !== null;
}

/** The first text field in the open reader holding typing (null if none). */
export function readerTypedField() {
  const scrim = liveReaderScrim();
  if (!scrim || typeof scrim.querySelectorAll !== 'function') return null;
  let fields = [];
  try {
    fields = scrim.querySelectorAll('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="password"]');
  } catch { return null; }
  for (const f of fields) {
    if (f.hasAttribute && f.hasAttribute('data-passing')) continue;   // a search: nothing is lost with it
    const v = typeof f.value === 'string' ? f.value : '';
    const d = typeof f.defaultValue === 'string' ? f.defaultValue : '';
    if (v.trim() !== '' && v !== d) return f;
  }
  return null;
}

// The scrim that IS the reader right now — never one already fading out.
function liveReaderScrim() {
  const root = document.getElementById('reader-root');
  if (!root || typeof root.querySelector !== 'function') return null;
  return root.querySelector('.reader-scrim:not(.reader-closing)');
}

/** Turn a live scrim into an inert fading ghost and remove it when it lands.
 *
 *  The removal is driven by `transitionend` with a timer as the floor, not by
 *  the timer alone: `transitionend` is the accurate signal, and the timer is
 *  what guarantees the node cannot outlive its animation if the event is
 *  dropped (an interrupted transition fires nothing at all). Whichever
 *  arrives first wins, and both go through the same idempotent `finish`.
 */
function detachReaderScrim(scrim, ms) {
  if (!scrim) return;
  try {
    scrim.classList.add('reader-closing');
    scrim.classList.remove('open');
    scrim.removeAttribute('id');
    scrim.setAttribute('aria-hidden', 'true');
    const panel = scrim.querySelector ? scrim.querySelector('.reader-panel') : null;
    if (panel) { panel.removeAttribute('role'); panel.removeAttribute('aria-modal'); }
  } catch { /* a shell without a real classList is a test harness; fall through */ }

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    try { scrim.removeEventListener('transitionend', onEnd); } catch { /* not a real node */ }
    try { if (scrim.parentNode) scrim.parentNode.removeChild(scrim); } catch { /* already gone */ }
  };
  const onEnd = (e) => { if (!e || e.target === scrim) finish(); };
  try { scrim.addEventListener('transitionend', onEnd); } catch { /* not a real node */ }
  setTimeout(finish, ms + READER_CLOSE_SLACK_MS);
}

// The reader's entrance and exit are both `transition: … var(--t-enter)`, so
// `--dur-mid` is the duration to wait on. Named here rather than spelled at
// the call site so the JS and the stylesheet cannot drift to two answers.
const READER_CLOSE_TOKEN = '--dur-mid';
// Enough for the transition to have started and finished under a frame or two
// of scheduling jitter. It is a FLOOR for the fallback removal, never the
// mechanism — `transitionend` normally gets there first.
const READER_CLOSE_SLACK_MS = 60;

// Renders the whole overlay (scrim + header + body) from `state.reader` on
// every call, including a call that only updates already-open content (e.g.
// a view swapping a loading placeholder for the fetched page, or following
// a backlink to a new page while the overlay stays open).
//
// THE ENTRANCE HAD NEVER PLAYED, and this is where it was lost. shell.css has
// written a slide-and-fade for `.reader-scrim` / `.reader-panel` since the
// overlay shipped, gated on the `.open` class — and this function put `.open`
// straight into the markup string, so the element entered the DOM ALREADY in
// its end state. A transition needs a start state that was computed and then
// changed; an element inserted already carrying its end-state class has never
// had one, so nothing transitions. MEASURED at the first animation frame
// after a wiki row click: scrim opacity 1, panel transform
// `matrix(1,0,0,1,0,0)` — the finished state, one frame in.
//
// So the FIRST open (nothing in #reader-root) inserts WITHOUT `.open`, forces
// a style flush by reading a computed value off the new node, then adds
// `.open` in the same task — the standard enter-transition idiom, and the
// reason it must be a read and not a bare statement is that the flush is the
// whole point.
//
// EVERY LATER CALL WHILE THE READER IS OPEN PATCHES IN PLACE, and that half
// is just as load-bearing. This function is called again within milliseconds
// of the first open (loading placeholder -> fetched page), then again by
// loadReaderSource(), then on every backlink. Re-writing `#reader-root`'s
// innerHTML destroys the panel mid-transition and rebuilds it at its end
// state, which cuts the entrance off at whatever fraction had played. The old
// comment's claim that a full re-paint "never restarts or skips an animation"
// was true only because there was no animation to skip. Patching the header
// path and the body keeps the running transition alive, and this function
// stays the single source of truth for reader markup either way — no view
// reaches into `.reader-body`.
// The reader's error: the sentence, then (v3.99.2) its support line when the
// view that opened the reader remembered one for it (net.js plainError /
// rememberErrorDetail): a foundation document or a replaced handoff that
// could not be read says what support needs, not only the sentence.
function readerErrorHtml(message) {
  return '<div class="reader-error">' + icon('alertCircle', 15) + ' ' + escapeHtml(message) + '</div>' +
    errorDetailHtml(message);
}

function renderReader() {
  const root = document.getElementById('reader-root');
  if (!state.reader) {
    root.innerHTML = '';
    return;
  }
  const p = state.reader;
  const title = p.title || (p.slug ? String(p.slug).split('/').pop().replace(/\.md$/, '') : '');

  let bodyInner;
  if (p.loading) {
    bodyInner = '<div class="reader-loading">Loading…</div>';
  } else if (p.error) {
    bodyInner = readerErrorHtml(p.error);
  } else {
    const typeClass = READER_TYPE_CLASS[p.type] || 'reader-chip-plain';
    const typeDot = READER_TYPE_DOT[p.type] || 'background:var(--border-strong)';
    const typeLabel = p.typeLabel || p.type || 'page';
    const tags = Array.isArray(p.tags) ? p.tags : [];
    const backlinks = Array.isArray(p.backlinks) ? p.backlinks : [];

    const tagsHtml =
      '<div class="reader-tags">' +
        '<span class="reader-tag-chip ' + typeClass + '">' +
          '<span class="reader-type-dot" style="' + typeDot + '"></span>' + escapeHtml(typeLabel) +
        '</span>' +
        tags.map((t) => '<span class="reader-tag-chip reader-chip-plain">' + escapeHtml(t) + '</span>').join('') +
      '</div>';

    // RAW-source bar placeholder. Painted EMPTY and hidden here, then filled
    // in asynchronously by loadReaderSource() below — see that function's
    // header for why the fill is a targeted innerHTML write into this node
    // rather than another openReader() round-trip.

    const backlinksHtml = backlinks.length === 0
      ? '<div class="reader-empty-note">No other page links here yet.</div>'
      : backlinks.map((b, i) => (
          '<button class="reader-backlink-row" data-reader-backlink-index="' + i + '">' +
            '<span class="reader-type-dot" style="' + (READER_TYPE_DOT[b.type] || 'background:var(--border-strong)') + '"></span>' +
            '<span class="mono reader-backlink-slug">' + escapeHtml(b.title || b.path) + '</span>' +
          '</button>'
        )).join('');

    // ── A DRAWER (release 6.1, shared/drawer.js) ─────────────────────────
    // The one detail surface is THIS reader: a payload with a `drawer` part
    // draws the drawer's head (kicker, title + ⓘ, marker), the caller's kit
    // body and the footer instead of a wiki page's title, chip and backlinks.
    if (p.drawer && typeof p.drawer === 'object') bodyInner = drawerMarkup(p);
    else bodyInner =
      // ── THE READ-ONLY NOTE, AND WHOSE SENTENCE IT IS (v3.61.0) ─────────
      // `readonly` is a FLAG; the sentence beside it is the CALLER'S, because
      // there is more than one reason a document cannot be edited here. The
      // flag shipped in v3.2.0 for Shared Brain mirrors and hard-coded that
      // one reason — so when Agent memory started opening tier-0 foundations
      // in this reader (v3.59.0), every canonical document in the app was
      // captioned "Read-only Shared Brain mirror": a sentence about a
      // different feature, on a document that is usually neither shared nor a
      // mirror. Found by reading the shipped page.
      //
      // `p.readonlyNote` is the fix, and the DEFAULT is the old sentence
      // BYTE-FOR-BYTE: every existing caller passes no note and is therefore
      // unchanged, which is what makes this additive rather than a rename.
      // The note is only ever painted when `readonly` is set, so a caller
      // cannot use it to smuggle a caption onto an editable page.
      (p.readonly
        ? '<div class="reader-readonly-note">' + icon('alertCircle', 13) + ' ' +
          escapeHtml(typeof p.readonlyNote === 'string' && p.readonlyNote.trim()
            ? p.readonlyNote.trim()
            : 'Read-only copy of a Shared Brain') + '</div>'
        : '') +
      '<div class="reader-title">' + escapeHtml(title) + '</div>' +
      tagsHtml +
      '<div class="reader-source-bar" id="reader-source-bar" hidden></div>' +
      '<div class="reader-body-text">' + (p.bodyHtml || '') + '</div>' +
      // `hideBacklinks` (v3.78.0, additive): a page that is not a wiki page —
      // Context step 5's tool evidence — has no backlinks to count, and
      // "BACKLINKS · 0" under it would be a reading about nothing. Absent
      // (every caller before it) prints the section exactly as before.
      (p.hideBacklinks === true ? '' :
        '<div class="reader-backlinks-head">BACKLINKS · ' + backlinks.length + '</div>' +
        '<div class="reader-backlinks">' + backlinksHtml + '</div>');
  }

  const isDrawer = !!(p.drawer && typeof p.drawer === 'object' && !p.loading && !p.error);
  const open = liveReaderScrim();
  const firstOpen = !open;
  if (open) {
    const pnl = open.querySelector('.reader-panel');
    if (pnl && pnl.classList) {
      pnl.classList.toggle('kit-drawer-panel', isDrawer);
      pnl.classList.toggle('reader-panel-drawer', isDrawer);
      pnl.classList.toggle('reader-panel-day', isDrawer && p.drawer.view === 'day');
      pnl.setAttribute('aria-label', isDrawer ? title : 'Page reader');
    }
    // ALREADY OPEN — patch, never replace. See this function's header: a
    // replacement here is what would cut the entrance short, because the
    // loading -> content swap lands inside the 180 ms the panel is sliding.
    const pathEl = open.querySelector('.reader-path');
    if (pathEl) pathEl.textContent = isDrawer ? '' : (p.slug || '');
    const body = open.querySelector('.reader-body');
    if (body) {
      body.innerHTML = bodyInner;
      // A fresh element used to start at the top; following a backlink must
      // still land at the top of the new page rather than where the reader
      // was scrolled on the previous one.
      body.scrollTop = 0;
    }
    // The scrim and close button persist, so their listeners persist too —
    // re-binding here would fire dismissReader() once per repaint.
  } else {
    // FIRST OPEN — inserted WITHOUT `.open` so the transition has a start
    // state, flushed, then opened. Both halves are required; see the header.
    root.innerHTML =
      '<div class="reader-scrim" id="reader-scrim">' +
        '<div class="reader-panel' + (isDrawer ? ' kit-drawer-panel reader-panel-drawer' + (p.drawer.view === 'day' ? ' reader-panel-day' : '') : '') + '" role="dialog" aria-modal="true" aria-label="' + (isDrawer ? escapeHtml(title) : 'Page reader') + '">' +
          '<div class="reader-header">' +
            icon('book', 14) +
            // A drawer names itself in its own head: the bar shows no slug
            // ("health/changes" leaked an internal id — fix round A, gate #18).
            '<span class="reader-path mono">' + (isDrawer ? '' : escapeHtml(p.slug || '')) + '</span>' +
            '<span class="reader-keycap">esc</span>' +
            '<button class="reader-close" id="reader-close-btn" title="Close" aria-label="Close">' + icon('close', 15) + '</button>' +
          '</div>' +
          '<div class="reader-body">' + bodyInner + '</div>' +
        '</div>' +
      '</div>';

    const scrim = document.getElementById('reader-scrim');
    // THE FLUSH. Reading a computed value forces the style recalculation that
    // gives the freshly-inserted node a before-change style; without it the
    // engine coalesces insertion and class-add into one style change and no
    // transition runs — which is precisely the defect this replaced. The
    // value is discarded; the READ is the operation.
    try { void getComputedStyle(scrim).opacity; } catch { /* harness DOM */ }
    scrim.classList.add('open');

    scrim.addEventListener('click', (e) => {
      if (e.target !== scrim) return;
      // A click outside the panel never throws away text typed in it (v4.5.1,
      // the same rule as the Shared Brain wizard): a drag that selects text
      // and ends outside the panel lands its click here. Esc and × still close.
      if (readerHasTypedText()) {
        showToast({ key: 'reader-typed', tone: 'neutral', title: 'The reader is still open',
          lines: ['It holds text you typed. Press Esc or × to close it.'] });
        return;
      }
      dismissReader();
    });
    document.getElementById('reader-close-btn').addEventListener('click', dismissReader);
  }

  if (!p.loading && !p.error && typeof p.onBacklinkClick === 'function') {
    const backlinks = Array.isArray(p.backlinks) ? p.backlinks : [];
    // Scoped to the LIVE scrim, not to #reader-root: a closing ghost still
    // carries its own backlink rows for the length of the fade, and binding
    // a fresh handler onto one would make a dead overlay navigable.
    (liveReaderScrim() || root).querySelectorAll('[data-reader-backlink-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = backlinks[Number(btn.dataset.readerBacklinkIndex)];
        if (b) p.onBacklinkClick(b.path, b.title);
      });
    });
  }

  if (isDrawer) {
    const live = liveReaderScrim();
    if (live) {
      // Close, Cancel… in the footer close it the way Esc does (focus back
      // to the opener).
      live.querySelectorAll('[data-drawer-close]').forEach((b) => b.addEventListener('click', () => dismissReader()));
      // Focus moves INTO the drawer when it opens (the heading), unless the
      // opener already put it on a control inside.
      const act = document.activeElement;
      if (firstOpen && !(act && live.contains(act))) {
        const h = live.querySelector('#kit-drawer-title');
        if (h && typeof h.focus === 'function') { try { h.focus({ preventScroll: true }); } catch { h.focus(); } }
      }
    }
    return;
  }
  if (!p.loading && !p.error) loadReaderSource(p.domain, p.slug, readerEpoch);
}

// ── Reader RAW-source bar (v3.5.0 parity) ──────────────────────────────
//
// "Which original document was this summary built from, and is it still on
// this machine?" v3.5.0 shipped this end to end — a hardened resolver
// (src/brain/raw-store.js), two routes (src/routes/wiki.js), an MCP tool
// and a manifest — and the /next reader was fetching `page.frontmatter`
// and reading only `.tags`, dropping `frontmatter.source` on the floor.
// Cutover without this bar would silently DELETE an in-app feature.
//
// IT LIVES IN THE SHELL, NOT IN A VIEW, ON PURPOSE. The reader is opened
// from two places — a Domains browse row and a Chat citation chip — and a
// second copy of an escape-and-classify guard is the "two hand-maintained
// copies" shape that produced the v3.2.0 CRITICAL. The reader carries the
// whole behaviour; an entry point contributes only the one fact it alone
// knows, the DOMAIN (`content.domain` on the openReader payload). A caller
// that does not supply it gets no bar and no request — degraded, never
// wrong. views/chat.js does not supply it yet; that is one line in its
// paintReaderPage() and is REPORTED, not edited here (file ownership).
//
// describeRawSource() / renderReaderSourceHtml() / formatSourceBytes() are
// deliberately PURE — no DOM, no fetch — so scripts/test-next-raw-source.js
// can extract and execute them standalone. Keep them that way.

function formatSourceBytes(n) {
  return fmtSize(n) || '';
}

// Maps a GET /api/wiki/:domain/source response onto one of the display
// states argued out in v3.5.0, or null to render nothing at all.
//
//   found          — the file is here: name, size, Reveal.
//   missing        — THE NORMAL CASE, not damage. raw/ is gitignored and
//                    never syncs, so a second machine legitimately has the
//                    wiki and not the blobs. The copy has to say that.
//   external       — frontmatter.source is a URL. Classified, shown as
//                    INERT TEXT, never linked and never fetched.
//   no-source      — no `source:` recorded at all (a conversation-compiled
//                    summary, or one written before the field existed).
//                    Renders nothing; classified distinctly anyway so the
//                    suite can prove it was recognised, not fallen through.
//   unsafe         — resolvable name, unopenable target.
//
// Anything NOT explicitly recognised — 'not-a-summary', and any reason a
// future backend adds that this build has never heard of — degrades to
// null. A confidently-wrong bar is worse than no bar; that is the same
// principle raw-store.js applies server-side.
function describeRawSource(result) {
  if (!result || typeof result !== 'object') return null;

  if (result.found === true) {
    return {
      state: 'found',
      filename: typeof result.filename === 'string' ? result.filename : '',
      sizeText: formatSourceBytes(result.bytes),
    };
  }

  const reason = result.reason;

  if (reason === 'external-source') {
    const url = (typeof result.url === 'string' && result.url)
      ? result.url
      : (typeof result.declaredSource === 'string' ? result.declaredSource : '');
    if (!url) return null;
    return { state: 'external', url };
  }

  if (reason === 'missing') {
    const name = typeof result.declaredSource === 'string' ? result.declaredSource : '';
    return {
      state: 'missing',
      text: name
        ? '"' + name + '" isn’t on this computer — original files aren’t backed up.'
        : 'The original file isn’t on this computer — original files aren’t backed up.',
    };
  }

  if (reason === 'no-source-recorded') return { state: 'no-source' };

  if (reason === 'unsafe' || reason === 'not-a-file') {
    return { state: 'unsafe', text: 'The recorded source can’t be opened.' };
  }

  return null;
}

// Pure HTML-string builder. `info` is describeRawSource()'s output (or
// null). Every user-controlled string reaches the output ONLY through
// escapeHtml, and never inside an attribute.
//
// THE EXTERNAL CASE IS SECURITY, NOT STYLING. `frontmatter.source` is
// LLM-authored, hand-editable in Obsidian, and arrives over Personal Sync
// and Shared Brain mirrors from other people's machines. Rendering it as
// an <a href> hands a remote author a click-through in the user's app;
// fetching it to preview would make it an SSRF primitive outright. v3.5.0
// asserts that NO HTTP CLIENT EXISTS for this value in either module —
// keep it a plain <span>, and do not add one here either.
function renderReaderSourceHtml(info) {
  if (!info) return '';

  if (info.state === 'found') {
    // Labelled RAW — the maintainer's own call in v3.5.1. `raw/` is the
    // real folder name the code and the docs already use; inventing a
    // second word re-creates the confusion the label was added to fix. A
    // markdown source can produce a summary slug identical to its own
    // filename (the reported case), so without this label the bar looks
    // like it points at the page you are already reading.
    return (
      '<span class="reader-source-label">RAW</span>' +
      '<span class="reader-source-name mono">' + escapeHtml(info.filename) + '</span>' +
      (info.sizeText ? '<span class="reader-source-size">' + escapeHtml(info.sizeText) + '</span>' : '') +
      '<button type="button" class="reader-source-reveal" id="reader-source-reveal">Reveal in Finder</button>' +
      '<span class="reader-source-status" id="reader-source-status"></span>'
    );
  }

  if (info.state === 'external') {
    return (
      '<span class="reader-source-label">RAW</span>' +
      '<span class="reader-source-text">Built from a web page, not a local file:</span>' +
      '<span class="reader-source-url mono">' + escapeHtml(info.url) + '</span>'
    );
  }

  if (info.state === 'missing' || info.state === 'unsafe') {
    return (
      '<span class="reader-source-label">RAW</span>' +
      '<span class="reader-source-text">' + escapeHtml(info.text) + '</span>'
    );
  }

  // 'no-source' — recognised, and deliberately silent.
  return '';
}

// Sequence guard for the async fill. Two rapid opens (a backlink click, a
// second citation chip) must not let the FIRST response paint into the
// SECOND page's bar. `readerEpoch` alone is not enough on its own here
// because a repaint of the same page bumps it too — we check both.
let readerSourceSeq = 0;

// Fills #reader-source-bar in place. Deliberately NOT a re-openReader():
// that repaints the whole overlay, bumps readerEpoch, and would invalidate
// every in-flight caller's captured epoch — including the one that painted
// this page a moment ago.
async function loadReaderSource(domain, pagePath, epoch) {
  const seq = ++readerSourceSeq;
  // Only summary pages can ever record a source. Skipping the request for
  // everything else is not just an optimisation: it keeps the common case
  // (every entity and concept page) free of a round-trip that can only
  // ever come back 'not-a-summary'.
  if (!domain || typeof pagePath !== 'string' || !pagePath.startsWith('summaries/')) return;

  let data = null;
  try {
    const res = await fetch(
      '/api/wiki/' + encodeURIComponent(domain) + '/source?path=' + encodeURIComponent(pagePath)
    );
    data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok === false) return;
  } catch {
    // The bar sits on top of an already-rendered page. A network hiccup
    // here must not surface as an error over readable content.
    return;
  }

  if (seq !== readerSourceSeq) return;      // superseded by a later open
  if (!isCurrentReader(epoch)) return;      // closed, or repainted, since
  const bar = document.getElementById('reader-source-bar');
  if (!bar) return;

  const html = renderReaderSourceHtml(describeRawSource(data));
  if (!html) { bar.innerHTML = ''; bar.hidden = true; return; }
  bar.innerHTML = html;
  bar.hidden = false;

  const btn = document.getElementById('reader-source-reveal');
  if (btn) btn.addEventListener('click', () => revealReaderSource(domain, pagePath, btn));
}

// Reveal is macOS-only by construction: the route shells out to
// `open -R` and answers 501 everywhere else. Report that honestly in the
// bar rather than leaving a button that just errors.
async function revealReaderSource(domain, pagePath, btn) {
  const statusEl = document.getElementById('reader-source-status');
  const say = (cls, text) => {
    if (!statusEl) return;
    statusEl.className = 'reader-source-status ' + cls;
    statusEl.textContent = text;
  };
  if (btn) btn.disabled = true;
  say('', '');

  try {
    const res = await fetch(
      '/api/wiki/' + encodeURIComponent(domain) + '/source/reveal',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pagePath }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.status === 501) {
      say('is-error', data.error || 'Revealing a file is only supported on macOS.');
      if (btn) btn.remove();   // it can never work on this machine
      return;
    }
    if (!res.ok || !data.ok) { say('is-error', data.error || 'Could not reveal the file.'); return; }
    say('is-ok', 'Revealed in Finder');
  } catch {
    say('is-error', 'Could not reach the server.');
  } finally {
    if (btn && btn.isConnected) btn.disabled = false;
  }
}

// ── Text scale ─────────────────────────────────────────────────────────
//
// One user-adjustable knob that trades screen real estate against
// legibility across the WHOLE app, not per-view.
//
// HOW IT WORKS. tokens/typography.css's size ramp (--text-2xs .. --text-7xl)
// is now `calc(<base>px * var(--font-scale))`, and --font-scale is defined
// there as 1. Everything downstream — the composed roles (--type-body,
// --type-h1, ...) and every rule in the app that reads a ramp token — moves
// with it for free, because they were already expressed in terms of the
// ramp. This function only ever writes that one custom property on <html>.
//
// WHY DISCRETE PRESETS AND NOT A SLIDER.
//   1. A slider yields values like 1.037, i.e. 14.518px, which the browser
//      renders at sub-pixel sizes that differ per glyph and per platform.
//      Four presets are four layouts, and four layouts can actually be
//      LOOKED AT at both extremes — which is the acceptance criterion here.
//      "It does not break at any point on a continuum" is not checkable.
//   2. It matches what this app already does for presentation choices: the
//      theme control in Settings > General is a segmented control, and the
//      chat Length selector is three named options. A slider would be the
//      only one of its kind.
//   3. It stores as a short enum, so a corrupt value is detectable by
//      exact membership rather than by range-clamping a number.
//
// WHY THE STORED VALUE IS THE NAME AND NOT THE NUMBER. Re-tuning a preset
// later then applies to everyone who chose it, instead of stranding them on
// a numeric literal we no longer ship.
//
// WHY THE RANGE STOPS AT 1.18. Control heights are FIXED (--control-sm 28px
// / --control-md 32px, space.css) and deliberately not scaled — see the
// note there. At 1.18 the largest text that sits inside a 28px control is
// --text-xs 11px -> 12.98px, which at --leading-normal 1.45 is 18.8px and
// clears the box; past roughly 1.25 it does not. Growing the controls too
// would scale the whole chrome, which is browser zoom, not a text setting —
// and browser zoom is already available to anyone who wants it.
//
// WHAT IT DELIBERATELY DOES NOT MOVE. icon() takes a px size as a JS
// ARGUMENT and writes it to the SVG's width/height, and the progress ring
// carries its own geometry — neither reads the type ramp, so both are
// immune by construction rather than by an exception written here. That is
// the intended behaviour: a rail glyph and a ring are diagrams, and a
// diagram that grows with the body text stops lining up with its own row.
//
// KNOWN LIMIT, stated rather than implied away: 22 of the 350 font-size
// declarations under /next are hardcoded px rather than a ramp token (most
// of them in views/chat.css). Those do not scale. They degrade in the safe
// direction — they stay at today's size rather than breaking — and closing
// the gap means editing view CSS owned by other people.

const FONT_SCALES = {
  compact: 0.92,
  default: 1,
  large: 1.09,
  largest: 1.18,
};

const FONT_SCALE_DEFAULT = 'default';

// Presentation order + labels for the Settings control. Kept beside the
// numbers so a new preset cannot be added to one and forgotten in the other.
const FONT_SCALE_OPTIONS = [
  ['compact', 'Compact', 'More on screen'],
  ['default', 'Default', 'As designed'],
  ['large', 'Large', 'Easier to read'],
  ['largest', 'Largest', 'Largest that still fits'],
];

/**
 * Any input -> a scale name that is certainly one of ours.
 *
 * `Object.hasOwn`, NOT truthiness or `in`: FONT_SCALES is a plain object, so
 * `FONT_SCALES['constructor']` is a FUNCTION and `FONT_SCALES['__proto__']`
 * is an object — both truthy, both would sail through a `if (FONT_SCALES[id])`
 * guard and then be written into a CSS custom property as `[object Object]`
 * or the whole source of Object. This repo has shipped that exact bug once
 * (v3.0.9, normalizeResponseStyle) and pre-empted it twice since.
 */
function normalizeFontScale(id) {
  return (typeof id === 'string' && Object.hasOwn(FONT_SCALES, id)) ? id : FONT_SCALE_DEFAULT;
}

/**
 * Apply a scale immediately and remember it. Returns the name actually used,
 * which is not necessarily the one passed in.
 *
 * No reload: writing the custom property on the root element re-resolves
 * every calc() that reads it, in the same frame.
 */
function applyFontScale(id) {
  const chosen = normalizeFontScale(id);
  state.fontScale = chosen;
  document.documentElement.style.setProperty('--font-scale', String(FONT_SCALES[chosen]));
  // Same swallow as applyTheme: private mode / disabled storage must cost
  // the user the persistence, never the setting they just chose.
  try { localStorage.setItem(FONT_SCALE_KEY, chosen); } catch { /* ignore */ }
  return chosen;
}

/** The scale in force, by name. */
export function currentFontScale() {
  return state.fontScale;
}

/** The presets, for a view that renders the control. */
export function fontScaleOptions() {
  return FONT_SCALE_OPTIONS;
}

/**
 * Change the scale from a view. Exported rather than letting a view write
 * the custom property itself, so <html> stays a shell-owned surface (see
 * views/README.md rule 4) and there is one place that both applies and
 * persists — a view that did one without the other is the drift this avoids.
 */
export function setFontScale(id) {
  return applyFontScale(id);
}

// ── Theme ──────────────────────────────────────────────────────────────

function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  // Dark is the unconditional default at bare :root in color.css — there
  // is no [data-theme="dark"] block, so setting the attribute to "dark"
  // is harmless (nothing selects on it) and setting it to "light" is what
  // actually redefines every semantic token. We still set it explicitly
  // both ways so the attribute always reflects the real current state.
  document.documentElement.setAttribute('data-theme', state.theme);
  try { localStorage.setItem(THEME_KEY, state.theme); } catch { /* ignore */ }
  renderRail(); // mark swap is theme-dependent; renderRail() itself calls
  // renderThemeToggleIcon() at its own end (NIT fix — this used to call it
  // again right here, a pure duplicate of the same DOM write).
  // v4.15.1 (cold gate, UX1): a theme change is announced, so Settings ›
  // Appearance's segment follows a press on the rail's sun / moon (it used to
  // keep "Dark" highlighted on a light page).
  try { window.dispatchEvent(new CustomEvent('curator:theme', { detail: { theme: state.theme } })); } catch { /* no window (tests) */ }
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function renderThemeToggleIcon() {
  // The C2-final pair: the active half is checked. (The single toggle button
  // this function used to paint is gone; the name is kept for its callers.)
  document.querySelectorAll('#rail [data-theme-set]').forEach((b) => {
    const on = b.getAttribute('data-theme-set') === state.theme;
    b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
}

// ── The rail's bottom group, C2-final (owner §D, 2026-12-11) ─────────────
// ONE stroke weight (REVIEW S6): a 24-grid stroke compensated per size, so
// every glyph in the group renders at about 1.2 px.
const railStroke = (sz) => (sz <= 14 ? 2.0 : sz <= 16 ? 1.8 : sz <= 18 ? 1.6 : 1.5);
function railGlyph(body, sz) {
  return '<svg viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" fill="none" stroke="currentColor" stroke-width="' + railStroke(sz) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
}
const SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>';
const MOON = '<path d="M20 13.6A8.5 8.5 0 1 1 10.4 4a6.6 6.6 0 0 0 9.6 9.6z"/>';
const TABLE = '<rect x="3.5" y="4.5" width="17" height="15" rx="2.2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>';
const COG = '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>';

/** One half of the theme pair: a radio, the checked half filled; 28 px hit box (CSS). */
function themeHalf(which) {
  const T = RAIL_CONTROLS.theme;
  const on = state.theme === which;
  return '<button type="button" class="rail-theme-half" role="radio" data-theme-set="' + which + '" aria-checked="' + (on ? 'true' : 'false') + '"' +
    ' tabindex="' + (on ? '0' : '-1') + '" aria-label="' + escapeHtml(which === 'light' ? T.light : T.dark) + '" title="' + escapeHtml(which === 'light' ? T.lightTip : T.darkTip) + '">' +
    railGlyph(which === 'light' ? SUN : MOON, 14) + '</button>';
}
// Arrow keys move between the two halves (a radiogroup), choosing as they go.
function onThemeKey(e) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  const b = document.querySelector('#rail [data-theme-set="' + state.theme + '"]');
  if (b) b.focus();
}

/** The Pro tile: neutral frame in every state; ON = solid accent switch + accent glyph and word. */
function proTileHtml(o) {
  const html = proSwitchHtml({ id: o.id, className: 'rail-pro-tile' });
  // proSwitchHtml draws the one switch (role, data-pro-switch, aria-checked,
  // aria-label "Pro"); the tile puts the glyph, the track and the word inside it.
  return html.replace(/ title="[^"]*"/, ' title="' + escapeHtml(o.tip) + '"')
    .replace('<span class="cur-switch-knob"></span>', '<span class="rail-pro-row"><span class="rail-pro-glyph">' + railGlyph(TABLE, 16) + '</span>' +
      '<span class="rail-pro-track"><span class="rail-pro-knob"></span></span></span><span class="rail-pro-word" aria-hidden="true">' + escapeHtml(o.word) + '</span>')
    .replace('class="cur-switch rail-pro-tile"', 'class="rail-pro-tile"');
}

/** The Setup entry: the panel's ring (the SAME reading as its head), ◆ in its hollow, "N/M". */
function railSetupHtml() {
  let f = null;
  try { f = setupFigureNow(); } catch { f = null; }
  const name = setupRailNameLeft(f);
  return '<button type="button" class="rail-btn rail-btn-sm rail-setup" id="rail-setup" data-setup-toggle aria-expanded="false" aria-controls="setup-dock"' +
    ' aria-label="' + escapeHtml(name) + '" title="' + escapeHtml(name) + '">' + railSetupInner(f) + '</button>';
}
function railSetupInner(f) {
  // v4.17.1 (A31): the rail says the SAME number as Setup's head — "N left" (setup/left.js).
  let lf = null;
  try { lf = setupLeftFigure(); } catch { lf = null; }
  if (lf && lf.known) {
    const ring = miniRingHtml({ counted: 1, ready: lf.left || lf.checking ? 0 : 1, size: 24, className: 'rail-setup-mini' });
    return '<span class="rail-setup-ring" aria-hidden="true">' + ring + (lf.red ? '<span class="rail-setup-need"></span>' : '') + '</span>' +
      '<span class="rail-setup-cap" aria-hidden="true"><span class="rail-cap" aria-hidden="true">' + escapeHtml(railFooter('setup').rail) + '</span>' +
      (lf.left ? '<span class="rail-setup-sub" data-setup-left="' + lf.left + '">' + escapeHtml(String(lf.left)) + '</span>' : '') + '</span>';
  }
  const known = !!(f && f.known && f.counted > 0);
  // v4.17.0: ONE still ring in every state (the storyboard's s05 mini ring) —
  // before the first reading it is the same ring, one quiet segment, never the
  // v1 dashed circle.
  const ring = miniRingHtml({ counted: known ? f.counted : 0, ready: known ? f.ready : 0, size: 24, className: 'rail-setup-mini' });
  return '<span class="rail-setup-ring" aria-hidden="true">' + ring + (known && f.need ? '<span class="rail-setup-need"></span>' : '') + '</span>' +
    '<span class="rail-setup-cap" aria-hidden="true"><span class="rail-cap" aria-hidden="true">' + escapeHtml(railFooter('setup').rail) + '</span>' +
    (known ? '<span class="rail-setup-sub">' + escapeHtml(setupRailCaption(f)) + '</span>' : '') + '</span>';
}
/** "Setup on Mac mini — 7 left" (the head's words), else the v4.17.0 name. */
function setupRailNameLeft(f) {
  let lf = null;
  try { lf = setupLeftFigure(); } catch { lf = null; }
  if (!lf || !lf.known) return setupRailName(f);
  const where = f && f.computer ? ' on ' + f.computer : '';
  return 'Setup' + where + ' — ' + leftCount(lf) + (lf.red ? ', an agent can’t work' : '');
}
/** Set an attribute only when it says something else (null removes it): the rail is patched, never redrawn. */
function patchAttr(el, name, value) {
  if (value === null) { if (el.hasAttribute(name)) el.removeAttribute(name); } else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}
let _railSetupPainted = null;   // { el, html }: what the Setup entry shows
/** Repaint the Setup entry in place from the one reading (no rail rebuild), only when it shows something else. */
function paintRailSetup() {
  const b = typeof document !== 'undefined' ? document.getElementById('rail-setup') : null;
  if (!b) return;
  const f = setupFigureNow();
  const name = setupRailNameLeft(f);
  const html = railSetupInner(f);
  if (!_railSetupPainted || _railSetupPainted.el !== b || _railSetupPainted.html !== html) b.innerHTML = html;
  _railSetupPainted = { el: b, html };
  patchAttr(b, 'aria-label', name);
  patchAttr(b, 'title', name);
}

// ── Rail ───────────────────────────────────────────────────────────────

// ── THE NARROW-WINDOW SIDEBAR DRAWER (v3.76.0) ──────────────────────────
// Created on first use rather than in boot(): applyTheme() re-renders the
// rail before boot() reaches its own renderRail(), and the toggle has to be
// wired from the first paint. One instance for the life of the page — its
// document/scrim/sidebar listeners are bound once; only the toggle, which
// renderRail() replaces, is re-bound.
let _sidebarDrawer = null;
function sidebarDrawer() {
  if (_sidebarDrawer) return _sidebarDrawer;
  const sidebar = document.getElementById('sidebar');
  if (!sidebar || typeof window === 'undefined') return null;
  _sidebarDrawer = createSidebarDrawer({
    document,
    window,
    sidebar,
    scrim: document.getElementById('sidebar-scrim'),
    main: document.getElementById('main'),
  });
  return _sidebarDrawer;
}

function renderRail() {
  const rail = document.getElementById('rail');
  // ROOT-ABSOLUTE, and that is load-bearing (found live during the cutover).
  // This was the ONE bare-relative asset reference left in the /next tree, and
  // a relative src resolves against the DIRECTORY OF THE CURRENT URL. While
  // this shell only ever lived at "/next/", 'assets/…' happened to resolve to
  // '/next/assets/…' and looked correct. Post-cutover the same shell is served
  // at "/" and at every SPA path, where it resolved to '/assets/…' and
  // '/some/path/assets/…' — which the SPA catch-all answers with the shell's
  // own HTML at 200 text/html, so the <img> silently rendered broken
  // (measured: naturalWidth 0, and NO 404 to notice in the console).
  //
  // v3.6.1 root-absolutised all 18 references in next/index.html for exactly
  // this reason and pinned them with scripts/test-next-asset-paths.js — but
  // that suite scans index.html, so a ref built in JS was outside its reach.
  // scripts/test-cutover.js used to pin this one; v3.41.0 DELETED that file
  // along with the cutover notice it existed to test, and the assertion went
  // with it. scripts/test-next-shell-rail.js §7 picked it back up in
  // v3.49.0, by rendering the rail and requiring the src it produced to be
  // root-absolute AND to exist on disk.
  //
  const markSrc = state.theme === 'light' ? '/next/assets/mark-small-on-light.svg' : '/next/assets/mark-small-on-dark.svg';

  // ── THE CAPTION UNDER EVERY ICON (v3.49.0) ───────────────────────────
  // Reported by a power user on v3.48.1, in his own words: he could not
  // tell the people icon (Shared Brain) from the memory icon and waited for
  // the tooltip to arrive, and the upload arrow did not read as "Ingest".
  // A tooltip is not a label — it costs a hover and half a second EVERY
  // time, it is invisible to anyone navigating by keyboard, and it is
  // absent entirely on touch. `title` stays (it carries the FULL name, and
  // the caption is a one-word abbreviation for two of the seven), but the
  // name is now on screen.
  //
  // The caption is INSIDE the button, not a sibling under it. Three
  // consequences, all wanted: the hit target is one box covering icon AND
  // text rather than a 40px icon with an unclickable word beneath it; the
  // `.active` accent tint and border wrap both, so "which section am I in"
  // is one shape rather than two; and the focus ring — which this shell
  // draws on the button — surrounds the whole label.
  //
  // TEXT FACE, NOT MONO, and that is the v3.44.0 queued item this closes.
  // typography.css's own rule: mono is "everything the machine owns —
  // paths, slugs, wiki-links, counts, versions, eyebrow labels". A section
  // name is prose a human reads, so it takes --font-sans through the
  // --type-caption rung (added in tokens/typography.css for this).
  // scripts/test-next-shell-rail.js §8 resolves .rail-cap's font token one
  // level and asserts the FAMILY it lands on, with --type-eyebrow as a
  // paired control proving the resolver can tell the two faces apart — the
  // failure being guarded is a one-word token swap, not a missing line.
  const navBtns = NAV_VIEWS.map((id) => {
    const meta = VIEW_META[id];
    const divider = id === RAIL_DIVIDER_AFTER
      // aria-hidden + role=presentation: this is a grouping HINT, not a
      // landmark. A separator announced to a screen reader between two
      // buttons that already announce their own names is noise.
      ? '<div class="rail-divider" role="presentation" aria-hidden="true"></div>'
      : '';
    // THE THREE BRAINS (B-19/B-26): a brain's item draws its glyph from the
    // kit's icon set and carries data-brain, so its active state wears the
    // brain's accent (shell.css). A two-word caption ("Team's brain") is two
    // stacked words, each still nowrap — the overflow rule above holds per word.
    const glyph = meta.brain || meta.kit ? kitIcon(meta.icon, { size: 19 }) : icon(meta.icon, 19);
    const words = String(meta.caption).split(' ');
    const cap = words.length > 1
      ? '<span class="rail-cap rail-cap-2" aria-hidden="true">' + words.map((w) => '<span>' + escapeHtml(w) + '</span>').join('') + '</span>'
      : '<span class="rail-cap" aria-hidden="true">' + escapeHtml(meta.caption) + '</span>';
    return (
      '<button class="rail-btn" data-view="' + id + '"' + (meta.brain ? ' data-brain="' + meta.brain + '"' : '') +
        ' title="' + escapeHtml(meta.title) + '" aria-label="' + escapeHtml(meta.title) + (id === 'home' ? homeNeedsAria(_homeNeeds) : '') + '">' +
        glyph +
        // aria-hidden on the caption: the button already carries the FULL
        // name in aria-label, and an unhidden caption would make a screen
        // reader read the name twice.
        cap +
        (id === 'home' ? homeNeedsMarkup(_homeNeeds) : '') +
      '</button>' + divider
    );
  }).join('');

  const syncMeta = VIEW_META.sync;
  const settingsMeta = VIEW_META.settings;

  // ── THE LOGO IS A BUTTON (v3.49.0) ───────────────────────────────────
  // Same report: "the logo is not clickable and there is no home". Every
  // app whose chrome carries a mark in the top-left has trained the
  // expectation that clicking it goes somewhere; this one absorbed the
  // click and did nothing, which reads as a dead app rather than as a
  // decorative image.
  //
  // It goes to HOME_VIEW (Domains), which is also where a FIRST launch now
  // lands — one destination, named once, so the two can never disagree.
  // The <img> keeps `alt=""` and aria-hidden because the BUTTON now owns
  // the accessible name ("Home"); an alt of "The Curator" inside a button
  // labelled "Home" would be announced as both.
  rail.innerHTML =
    // Fix round A (gate #1, picture p1): below PHONE_MEDIA the rail is a top
    // bar — this menu button, the place's kicker, and the sidebar toggle; the
    // rest of the rail opens as a panel from the button. Above it both are
    // display:none (shell.css, THE PHONE TOP BAR).
    '<button type="button" class="rail-menu-toggle" id="rail-menu-toggle" aria-expanded="false" aria-controls="rail" ' +
      'title="Menu" aria-label="Show the menu">' + icon('menu', 18) + '</button>' +
    '<span class="rail-place" id="rail-place" aria-hidden="true"></span>' +
    '<button class="rail-home" id="rail-home" data-view="' + HOME_VIEW + '" ' +
      'title="Home — what needs you, across your three brains" aria-label="The Curator — Home">' +
      '<img class="rail-mark" src="' + markSrc + '" alt="" aria-hidden="true" width="26" height="26">' +
    '</button>' +
    // v3.76.0 — the drawer toggle. Below 800px the sidebar leaves the grid
    // (shell.css, RESPONSIVE SHELL) and this is how it comes back; above
    // that it is display:none. First after Home, so it sits where the
    // sidebar it opens begins. Its name and aria-expanded are painted by
    // shared/sidebar-drawer.js, which owns the state.
    '<button type="button" class="rail-btn rail-btn-sm rail-sidebar-toggle" id="rail-sidebar-toggle" ' +
      'aria-expanded="false" aria-controls="sidebar" title="Show sidebar" aria-label="Show sidebar">' +
      icon('sidebar', 18) +
      '<span class="rail-cap" aria-hidden="true">Sidebar</span>' +
    '</button>' +
    navBtns +
    '<div class="rail-spacer"></div>' +
    // ── THE BOTTOM GROUP (owner §C/§D, 2026-12-11: C2-final) ─────────────
    // divider · Setup (the panel's ring, ◆ when a required section needs the
    // person, "N/M"; one press toggles the panel) · Backup (glyph + the one
    // puck) · divider · the Pro tile (role="switch", a neutral frame in every
    // state — never the active view's tint) · the theme pair (sun | moon, one
    // press) · Settings (the toothed cog). Every word from shared/brains.js.
    '<div class="rail-foot-divider" role="presentation" aria-hidden="true"></div>' +
    railSetupHtml() +
    '<button class="rail-btn rail-btn-sm" data-view="sync" title="' + syncBadgeTitle(_syncPendingCount, undefined, undefined, _syncNeedsCount, _syncNeedsUnknown) + '" aria-label="' + syncMeta.title + '">' +
      '<span class="rail-ico">' + icon(syncMeta.icon, 18) + syncBadgeMarkup(_syncNeedsCount, _syncPendingCount) + '</span>' +
      '<span class="rail-cap" aria-hidden="true">' + escapeHtml(railFooter('sync').rail) + '</span>' +
    '</button>' +
    '<div class="rail-foot-divider" role="presentation" aria-hidden="true"></div>' +
    // v4.2's ONE Pro state, now drawn as the C2-final tile: the WHOLE tile is
    // the <button role="switch" data-pro-switch> (shared/pro.js delegates the
    // press and keeps aria-checked in step with Settings › General's switch).
    proTileHtml({ id: 'rail-pro-switch', tip: RAIL_CONTROLS.pro.tip, word: RAIL_CONTROLS.pro.word }) +
    '<div class="rail-theme" id="rail-theme" role="radiogroup" aria-label="' + escapeHtml(RAIL_CONTROLS.theme.group) + '">' +
      themeHalf('light') + themeHalf('dark') +
    '</div>' +
    '<button class="rail-btn rail-btn-sm" data-view="settings" title="' + settingsMeta.title + '" aria-label="' + settingsMeta.title + '">' +
      '<span class="rail-ico">' + railGlyph(COG, 18) + '</span>' +
      '<span class="rail-cap" aria-hidden="true">' + escapeHtml(railFooter('settings').rail) + '</span>' +
    '</button>';
  // v4.2: the decorative circle that ended the rail (.rail-avatar) is gone
  // (owner, 2026-11-26) — it was no one's avatar and did nothing.

  // ONE delegation point for every [data-view] in the rail — the seven nav
  // buttons AND the home button, which carries data-view="domains" for
  // exactly this reason rather than getting its own listener. It follows
  // that clicking the logo highlights Domains in the rail, which is
  // correct: it IS Domains, not a separate place.
  rail.querySelectorAll('[data-view]').forEach((btn) => {
    // A place chosen from the phone menu: the button that holds focus is hidden
    // with the menu, so focus moves to the bar's menu button in the same task —
    // never a frame on <body> (merge, e2e-navigation G7 375).
    btn.addEventListener('click', () => { railPlaceChosen(); navigate(btn.dataset.view); });
  });
  const menuBtn = document.getElementById('rail-menu-toggle');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => setRailMenuOpen(!railMenuOpen(), { focus: true }));
    if (typeof paintMenuNeeds === 'function') paintMenuNeeds();
  }
  rail.querySelectorAll('[data-theme-set]').forEach((b) => {
    b.addEventListener('click', () => { applyTheme(b.getAttribute('data-theme-set')); const again = document.querySelector('#rail [data-theme-set="' + state.theme + '"]'); if (again) again.focus(); });
    b.addEventListener('keydown', onThemeKey);
  });
  const setupBtn = document.getElementById('rail-setup');
  if (setupBtn) setupBtn.addEventListener('click', () => { railPlaceChosen(); toggleSetup('rail-setup'); });
  try { paintSetupToggles(); } catch { /* the panel is not mounted yet */ }
  // The rail was just rebuilt, so the drawer's toggle is a new node: hand it
  // over. Guarded — a test harness's recording DOM has no #sidebar to wire.
  try {
    const drawer = sidebarDrawer();
    if (drawer) drawer.bindToggle(document.getElementById('rail-sidebar-toggle'));
  } catch { /* no real DOM — the drawer is a narrow-window affordance only */ }
  renderThemeToggleIcon();
  renderRailActive();
  // The innerHTML above paints the LOCAL count only (syncBadgeMarkup takes
  // just that number). Repaint through the one function that knows about
  // both halves, so a rail rebuild never briefly drops the "waiting to
  // pull" part. Cheap and binds nothing — it touches one span and one
  // title attribute.
  applySyncBadge();
}

// ── THE HOME COUNT (B-18) ───────────────────────────────────────────────
// "◆ N" on Home: how many things need you across the three brains, from
// views/home.js's ONE aggregation (it calls setHomeNeedsCount after each
// reading). null = not read yet (no badge — never a guessed 0 or number).
let _homeNeeds = null;
let _homeTone = null;
function homeNeedsMarkup(n) {
  // v4.17.1 (A31): red + amber, in the worst level's colour — red (a square) when an agent can't work.
  const red = _homeTone === 'error';
  return Number.isInteger(n) && n > 0
    ? '<span class="rail-badge rail-need' + (red ? ' rail-need-broken' : '') + '" data-state="' + (red ? 'error' : 'needs-you') + '"><span class="rail-need-mark" aria-hidden="true"></span>' + puckFigure(n) + '</span>' : '';
}
function homeNeedsAria(n) {
  return Number.isInteger(n) && n > 0 ? ' — ' + n + (n === 1 ? ' thing needs' : ' things need') + ' you' : '';
}
export function setHomeNeedsCount(n, tone) {
  const next = Number.isInteger(n) && n >= 0 ? n : null;
  const t = tone === 'error' ? 'error' : null;
  if (next === _homeNeeds && t === _homeTone) return;
  _homeNeeds = next;
  _homeTone = t;
  try {
    const btn = document.querySelector('#rail .rail-btn[data-view="home"]');
    if (!btn) return;
    const old = btn.querySelector('.rail-need');
    if (old) old.remove();
    const html = homeNeedsMarkup(next);
    if (html) btn.insertAdjacentHTML('beforeend', html);
    btn.setAttribute('aria-label', VIEW_META.home.title + homeNeedsAria(next));
    paintMenuNeeds();
  } catch { /* no rail yet — the next renderRail() draws it */ }
}
export function homeNeedsCount() { return _homeNeeds; }
/**
 * The number before Home has been opened, from GET /api/glance (Home's own rows, read without a request or a
 * write). Home's later reading wins. Where the projects' setup check has not run yet it is started, and the
 * number read once more; no timer beyond that.
 */
export const HOME_NUMBER_AGAIN_MS = 15000;
async function homeNumberAtStart(again = false) {
  try {
    const r = await fetch('/api/glance');
    const j = r.ok ? await r.json() : null;
    // Home opened meanwhile: its own reading stands.
    if (!j || j.ok !== true || state.view === 'home' || (!again && _homeNeeds !== null)) return;
    setHomeNeedsCount(j.badge, j.tone);
    if (!again && j.setup && j.setup.known === false) {
      await fetch('/api/memory/projects/needs-summary');
      visibleTimeout(() => homeNumberAtStart(true), HOME_NUMBER_AGAIN_MS);
    }
  } catch { /* no number is better than a guessed one */ }
}
// On a phone the Home item lives inside the menu, so the menu button carries
// the same count (fix round A): its name says it, a small ◆ shows it.
function paintMenuNeeds() {
  const m = typeof document !== 'undefined' && document.getElementById ? document.getElementById('rail-menu-toggle') : null;
  if (!m) return;
  const n = _homeNeeds;
  if (Number.isInteger(n) && n > 0) m.setAttribute('data-needs', String(n)); else m.removeAttribute('data-needs');
  const open = m.getAttribute('aria-expanded') === 'true';
  m.setAttribute('aria-label', (open ? 'Hide the menu' : 'Show the menu') + homeNeedsAria(n));
}

function renderRailActive() {
  document.querySelectorAll('.rail-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });
  // The phone top bar's kicker names the place you are in (picture p1).
  const place = document.getElementById('rail-place');
  if (place) place.innerHTML = railPlaceHtml(state.view);
}

// ── THE PHONE TOP BAR (fix round A, gate #1) ───────────────────────────
// Below PHONE_MEDIA the rail is a 48 px top bar (shell.css). Its menu button
// opens the rest of the rail as a panel over the page; a choice, Escape, a
// press outside it or widening the window closes it.
// Reaudit minor 8: 600 px, the kit's own phone rules' breakpoint — at
// exactly 600 px the page and the top bar agree it is a phone.
export const PHONE_MEDIA = '(max-width: 600px)';
export function railPlaceHtml(view) {
  const meta = VIEW_META[view];
  if (!meta) return '';
  const glyph = meta.brain || meta.kit ? kitIcon(meta.icon, { size: 15 }) : icon(meta.icon, 15);
  return '<span class="rail-place-tile"' + (meta.brain ? ' data-brain="' + meta.brain + '"' : '') + '>' + glyph + '</span>' +
    '<span class="rail-place-name">' + escapeHtml(meta.label) + '</span>';
}
function railMenuOpen() {
  return typeof document !== 'undefined' && !!document.body && document.body.classList.contains('rail-open');
}
function setRailMenuOpen(open, opts) {
  if (typeof document === 'undefined' || !document.body) return;
  let phone = false;
  try { phone = !!(window.matchMedia && window.matchMedia(PHONE_MEDIA).matches); } catch { phone = false; }
  const next = !!open && phone;
  document.body.classList.toggle('rail-open', next);
  const btn = document.getElementById('rail-menu-toggle');
  if (btn) {
    btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    paintMenuNeeds();
  }
  if (opts && opts.focus && btn) {
    if (next) {
      const first = document.querySelector('#rail .rail-btn[data-view]');
      if (first) first.focus();
    } else btn.focus();
  }
}
/** A place chosen from the open phone menu closes it and hands focus to the
 *  menu button, never body (reaudit m20). Closed, it does nothing. */
function railPlaceChosen() {
  if (railMenuOpen()) setRailMenuOpen(false, { focus: true });
}
/** The menu's own controls that can take focus right now (shown ones only). */
function railMenuFocusables() {
  const rail = document.getElementById('rail');
  if (!rail) return [];
  return Array.from(rail.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter((el) => !el.disabled && el.getAttribute('aria-hidden') !== 'true'
      && (typeof el.getClientRects !== 'function' || el.getClientRects().length > 0));
}
/**
 * The open phone menu's keys: Escape closes it and returns focus to the menu
 * button (reaudit m22); Tab and Shift+Tab stay inside it, wrapping at either
 * end, so focus never reaches the page under the scrim (reaudit minor 1).
 * Returns true when it handled the key.
 */
function railMenuKeydown(e) {
  if (!railMenuOpen() || !e) return false;
  if (e.key === 'Escape') { e.stopPropagation(); setRailMenuOpen(false, { focus: true }); return true; }
  if (e.key !== 'Tab') return false;
  const els = railMenuFocusables();
  if (!els.length) return false;
  const first = els[0];
  const last = els[els.length - 1];
  const active = document.activeElement;
  const inside = els.includes(active);
  if (!inside || (e.shiftKey && active === first) || (!e.shiftKey && active === last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
    return true;
  }
  return false;
}
if (typeof document !== 'undefined' && typeof window !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', (e) => { railMenuKeydown(e); }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!railMenuOpen()) return;
    const rail = document.getElementById('rail');
    if (rail && e.target && !rail.contains(e.target)) setRailMenuOpen(false);
  }, true);
  try {
    const mq = window.matchMedia && window.matchMedia(PHONE_MEDIA);
    if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (!mq.matches) setRailMenuOpen(false); });
  } catch { /* no matchMedia — the bar is a narrow-window affordance only */ }
}

// ── Rail sync badge ─────────────────────────────────────────────────────
// The number of uncommitted local changes, visible from EVERY screen.
//
// This is not decoration. The shipping app grew this badge in
// v3.0.1-beta.5 for one reported failure: a user deleted a domain on one
// machine, assumed it had propagated, and it never had — nothing on any
// other screen told them there was unpushed work. Wiring it back is the
// point of restoring it; `const pendingCount = 0` (what stood here through
// the whole preview) rendered a badge that could only ever be absent, i.e.
// it silently asserted "you are fully synced" to every user, always.
//
// THREE rules, all of which the decision function below enforces and the
// offline suite drives directly:
//
//   1. NOT CONFIGURED ⇒ NO BADGE. A user who has never set up GitHub sync
//      has no "unpushed work" to have; a badge would be noise pointing at
//      a feature they do not use.
//   2. ZERO CHANGES ⇒ NO BADGE. Same shape as the shipping app's.
//   3. FAIL QUIET. Any failure — fetch rejects, non-200, unparseable body,
//      or `getStatus()`'s real `{configured:true, error}` shape (which
//      carries NO changesCount when the git call itself failed) — resolves
//      to 0, i.e. no badge. A badge that LIES about unpushed work is worse
//      than no badge: it is the same false "you are fine" the feature
//      exists to prevent, just with a number on it. Never render a guess.
//
// WHAT IT COUNTS (v3.72.1): files whose current version is not on GitHub —
// uncommitted files AND files in commits made here but never pushed ("Pull
// only" auto-commits; a failed push leaves its commit). Before v3.72.1 it
// was the porcelain line count alone, so the badge vanished after a Pull
// only over work GitHub did not have — the false "you are fine" rule 3
// forbids. brain/sync.js countNotOnGitHub() is the one formula.
//
// COST. One GET /api/sync/status, which is local git only (no fetch)
// — the same endpoint views/sync.js's own loadStatus() already calls, not a
// second source of truth. It is NOT polled on a tight loop: the refresh is
// event-driven off the same moments the shipping app used (a view change,
// which is this shell's "tab click"; app start; a batch ingest finishing),
// plus one slow 60s safety net for a user who lingers on one screen — the
// identical cadence src/public/app.js has run for many releases.
//
// SCOPE, stated rather than implied: this counts GIT pending changes only.
// The shipping app's badge also adds Shared Brain `pending_pages` from
// /api/sharedbrain/list. That is deliberately NOT carried over here yet —
// it doubles the request count on every refresh, and this defect was about
// the git number being hardcoded to zero. If Shared Brain is added later,
// add it INSIDE syncPendingFromStatus's caller, not as a second badge.
const SYNC_BADGE_REFRESH_MS = 60_000;
let _syncPendingCount = 0;
// v4.12.0 (C-10 · C-11, OQ-3): the rail's Backup badge is ◆ N NEEDS ONLY —
// GET /api/sync/status `needsCount` (the server's BACKUP_NEED_RULES). No
// badge at 0. The pending count is no longer a badge: it moved to the
// tooltip ("14 changes not backed up yet"), because ◆ means needs you and
// nothing else (V-1), and a pending change is a state, not a need.
let _syncNeedsCount = 0;
// Fix round 3 (R6): the server could not read the needs (needsUnknown) —
// the tooltip says "can't check now", like Home; never a quiet "Backup".
let _syncNeedsUnknown = false;
// PURE. The needs count from a status read: `needsCount` when it is a whole
// number, else the length of `needs`, else 0 (fail quiet — never a guess).
function syncNeedsFromStatus(status) {
  if (!status || status.configured !== true) return 0;
  const n = status.needsCount;
  if (Number.isInteger(n) && n > 0) return n;
  if (n === undefined && Array.isArray(status.needs)) return status.needs.length;
  return 0;
}

// ── The other half of the badge: what is waiting on GITHUB ──────────────
//
// The count above is `git status --porcelain` — this machine only. It
// cannot answer the two-machine question ("I pushed from the laptop; does
// the desktop know?"), because nothing local changes when someone else
// pushes. Answering that needs a `git fetch`, which is a network call.
//
// SO IT GETS ITS OWN, MUCH SLOWER CADENCE — this is the cost decision.
// refreshSyncBadge() above runs on a 60s timer AND on every view change;
// putting a GitHub round-trip on that path would mean a network call every
// time the user clicks anything in the rail. Instead:
//
//   - once at boot,
//   - every 10 minutes,
//   - immediately after a push/pull/sync completes (views/sync.js calls
//     the exported refresher, because those are the moments the answer is
//     known to have changed),
//   - and NOT on navigate().
//
// brain/sync.js adds a second, independent bound: a 5-minute server-side
// TTL cache, so a second tab or a future caller that ignores this cadence
// still cannot hammer GitHub.
//
// This is a genuinely separate endpoint, not a second poll of /api/sync/
// status — that route stays local-only and instant, and the guard in
// test-next-recovery-and-badge.js pinning exactly one fetch site for it
// remains true and remains meaningful.
const SYNC_REMOTE_REFRESH_MS = 10 * 60_000;

// Tri-state, matching syncBehindFromRemote(): undefined until the first
// check completes — NOT 0, which would assert "nothing waiting" before we
// have asked anyone.
let _syncBehindCount;
// remote-status's remoteErrorCode from the last check (null when it worked).
let _syncRemoteErrorCode = null;

// PURE. Given whatever GET /api/sync/status produced (or null, meaning the
// request did not usably complete), return the number to render. 0 = hide.
function syncPendingFromStatus(status) {
  if (!status || status.configured !== true) return 0;
  const n = status.changesCount;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

// PURE. Both of these are interpolated into an HTML string by renderRail(),
// so neither may ever emit a quote or an angle bracket. They cannot: the
// only variable part is a number that has already been through
// syncPendingFromStatus (finite, > 0, floored), and every other character
// is a literal in this file.
function syncBadgeMarkup(needs, pending) {
  // v4.12.1 (owner F1, 2026-12-05; supersedes OQ-3's "nothing at 0, whatever
  // is pending"): ◆ N AMBER for a real Backup need (C-10, the server's
  // needsCount) — the same markup as Home's needs count; else a GREY N while
  // changes wait and nothing is wrong (the kit's V-1 waiting mark ●, never
  // amber); else NOTHING. Both numbers have been through syncNeedsFromStatus /
  // syncPendingFromStatus (whole, ≥ 0), so no quote or bracket can reach the HTML.
  if (Number.isInteger(needs) && needs > 0) {
    return '<span class="rail-badge rail-need" data-state="needs-you"><span class="rail-need-mark" aria-hidden="true"></span>' + (needs > 99 ? '99+' : needs) + '</span>';
  }
  // The Setup release (owner §D, REVIEW S5): ONE badge system — the figure
  // caps at "99+"; the exact count stays in the button's name and tooltip.
  if (Number.isInteger(pending) && pending > 0) {
    return '<span class="rail-badge rail-wait" data-state="waiting"><span class="rail-wait-mark" aria-hidden="true"></span>' + (pending > 99 ? '99+' : pending) + '</span>';
  }
  return '';
}
// `behind` is TRI-STATE and every caller must respect all three, because
// collapsing them is the exact defect this feature exists not to have:
//
//   undefined — no remote information at all (never checked yet, or sync is
//               not configured). Say nothing about the remote.
//   null      — we TRIED and could not find out (offline, auth, rate limit,
//               a ref-lock collision). Say that, out loud.
//   a number  — a measured count. 0 is a real, measured "nothing waiting".
//
// A failed check must never render as 0. "We could not ask GitHub" and
// "GitHub has nothing for you" are different facts, and showing the first
// as the second is a confident all-clear we did not earn — the same shape
// as ringValueFromCounts(null, 10) returning 0 because Number(null) is 0.
//
// Called with ONE argument this is byte-identical to the pre-v3.9.1
// function, which is what keeps test-next-recovery-and-badge.js's exact
// string assertions (syncBadgeTitle(0) === 'Sync', and the singular/plural
// local sentences) true. It is also deliberately self-contained — that
// suite extracts this function's source and runs it in a sandbox holding
// only VIEW_META, so calling any helper from here would break it.
//
// `remoteCode` (v3.99.2 audit) is remote-status's `remoteErrorCode`. When the
// failed check was GitHub refusing the saved token, the tooltip says so and
// where to fix it (the rail button itself opens Sync), instead of the vague
// "could not check". Absent, the function is byte-identical to before.
function syncBadgeTitle(count, behind, remoteCode, needs, needsUnknown) {
  const parts = [];
  // Fix round 3 (R6): a needs read error is said, never a quiet "Backup".
  if (needsUnknown === true) parts.push('can\u2019t check now');
  // v4.12.0: the badge is ◆ needs; the tooltip says it first, then the
  // pending count that used to be the badge (OQ-3).
  if (Number.isInteger(needs) && needs > 0) parts.push(needs + (needs === 1 ? ' thing needs' : ' things need') + ' you');
  if (count > 0) {
    // Fix round A (gate: "52" on Backup read as errors): the badge counts
    // changes not backed up yet, and its name says so.
    // v4.12.1 fix round 1 (audit F6): the same unit as Home's chip and the
    // Backup page — CHANGES — so "◆ 1" (one need) and "15" read as two
    // figures with two units, never one number with two meanings.
    parts.push(count + ' change' + (count === 1 ? '' : 's') + ' not backed up yet');
  }
  if (typeof behind === 'number' && behind > 0) {
    parts.push(behind + ' file' + (behind === 1 ? '' : 's') + ' waiting to get changes from GitHub');
  } else if (behind === null && (remoteCode === 'sync-token-rejected' || remoteCode === 'sync-token-no-access')) {
    parts.push('GitHub did not accept the saved GitHub token: replace it in Setup › GitHub access');
  } else if (behind === null) {
    parts.push('could not check GitHub for incoming changes');
  }
  if (!parts.length) return VIEW_META.sync.title;
  return VIEW_META.sync.title + ' — ' + parts.join('; ');
}

// PURE. Turns whatever GET /api/sync/remote-status produced into the
// tri-state above. Distinguishing "not configured" (undefined — the user
// does not use sync, so there is nothing to warn about) from "check failed"
// (null — they do use it and we owe them the truth) is the whole job.
function syncBehindFromRemote(payload) {
  if (!payload || payload.configured !== true) return undefined;
  if (payload.remoteChecked !== true) return null;
  const n = payload.behindFiles;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

// RETIRED FROM THE RAIL in v4.12.0 (OQ-3: the badge is ◆ needs only). Kept
// byte-for-byte because scripts/test-sync-hygiene.js (not the Backup
// package's file) still pins it; nothing in the shell calls it. Delete it
// with that pin. PURE.
function syncBadgeLabel(local, behind) {
  const incoming = (typeof behind === 'number' && behind > 0) ? behind : 0;
  if (local > 0 && incoming > 0) return local + '↓' + incoming;
  if (local > 0) return String(local);
  if (incoming > 0) return '↓' + incoming;
  return '';
}

// Surgical DOM update — deliberately NOT a renderRail() call.
// renderRail() rebuilds rail.innerHTML and re-binds a click listener on
// every [data-view] button; driving a badge refresh through it would
// discard and re-create the whole rail on a 60s timer (and on every
// navigation), which is both wasteful and the classic way to end up with
// duplicate listeners if the rebuild is ever made incremental. This touches
// exactly one <span> and one title attribute, and binds nothing.
function applySyncBadge() {
  const btn = document.querySelector('#rail .rail-btn[data-view="sync"]');
  // Rail not rendered yet — nothing to do; the next renderRail() reads
  // _syncPendingCount for itself and paints the badge from it.
  if (!btn) return;
  const existing = btn.querySelector('.rail-badge');
  // v3.89.2: a running push/pull/sync spins the rail icon and owns the
  // title, on every view — leaving the Sync page never hides that it runs.
  const run = currentSyncRun();
  btn.classList.toggle('is-syncing', !!run);
  const title = run ? syncRunTitle(run.kind) : syncBadgeTitle(_syncPendingCount, _syncBehindCount, _syncRemoteErrorCode, _syncNeedsCount, _syncNeedsUnknown)
    + (_syncBadgeChecking ? ' \u2014 checking\u2026' : '');
  // The button's accessible name carries what the badge counts (fix round A).
  patchAttr(btn, 'aria-label', title);
  // Gate final #9: while the badge shows a count, its meaning is a VISIBLE
  // tooltip on hover and keyboard focus ("17 changes not backed up yet"), drawn
  // by shell.css from data-tip; the native title is dropped then, so the two
  // never show at once.
  const tip = !run && (_syncNeedsCount > 0 || _syncPendingCount > 0 || _syncNeedsUnknown);
  patchAttr(btn, 'data-tip', tip ? title : null);
  patchAttr(btn, 'title', tip ? null : title);
  // v4.12.1 (F1): ◆ N amber for a need, a grey N while changes wait, nothing
  // at 0 — syncBadgeMarkup's decision, painted in place (no innerHTML).
  const needs = _syncNeedsCount;
  const pending = _syncPendingCount;
  const kind = needs > 0 ? 'need' : pending > 0 ? 'wait' : '';
  const num = needs > 0 ? puckFigure(needs) : puckFigure(pending);
  if (existing && (!kind || !existing.classList.contains('rail-' + kind))) existing.remove();
  if (!kind) return;
  const cur = btn.querySelector('.rail-badge');
  if (cur) {
    const t = cur.lastChild;
    if (t && t.nodeType === 3) { if (t.textContent !== num) t.textContent = num; }
    else cur.appendChild(document.createTextNode(num));
    cur.classList.toggle('is-checking', _syncBadgeChecking);
    return;
  }
  const span = document.createElement('span');
  span.className = 'rail-badge rail-' + kind + (_syncBadgeChecking ? ' is-checking' : '');
  span.setAttribute('data-state', kind === 'need' ? 'needs-you' : 'waiting');
  const mark = document.createElement('span');
  mark.className = 'rail-' + kind + '-mark';
  mark.setAttribute('aria-hidden', 'true');
  span.appendChild(mark);
  span.appendChild(document.createTextNode(num));
  btn.appendChild(span);
}

// ── The rail while a sync runs (v3.89.2) ────────────────────────────────
//
// The owner's report: "If you press the Sync button and then move from Sync
// to another section, the sync gets cancelled." It never was — the server
// finished every time — but nothing outside the Sync page said so, and the
// page itself forgot the run on leaving. The run now lives in
// shared/sync-run.js; this is the rail's half: the icon spins while it runs
// (applySyncBadge above), and when it settles while the user is somewhere
// else a toast says how it ended. The full sentence also waits on the Sync
// page until it has been seen there (seedFromSyncRun in views/sync.js), so a
// failure is never ONLY a toast.
function syncRunTitle(kind) {
  if (kind === 'push') return 'Backup — sending this computer’s changes to GitHub now';
  if (kind === 'pull') return 'Backup — getting changes from GitHub now';
  return 'Backup — backing up now';
}

// The toast is shown OFF the Sync page, so a sentence that says "use Replace
// token on this page" would name a control that is not there (v3.99.2 audit).
// Per code, the off-page wording; it is sync.js describeSyncError's
// `context: 'elsewhere'` sentence, and test-sync-token-and-errors.js proves
// the two are the same text.
const SYNC_ERRORS_OFF_PAGE = {
  'sync-token-rejected': 'GitHub did not accept the GitHub token saved for Backup. It has most likely expired or been deleted. ' +
    'Nothing was lost: your changes are still on this computer. Replace it in ' +
    'Setup › GitHub access.',
};
function syncToastErrorLine(o) {
  if (o && o.code && Object.prototype.hasOwnProperty.call(SYNC_ERRORS_OFF_PAGE, o.code)) return SYNC_ERRORS_OFF_PAGE[o.code];
  return (o && o.error) || 'Open Backup for details.';
}

let _syncRunActive = false;
function onShellSyncRunChange() {
  const run = currentSyncRun();
  try { applySyncBadge(); } catch { /* rail missing/detached */ }
  if (_syncRunActive && !run && state.view !== 'sync') {
    const o = lastSyncOutcome();
    if (o && !o.seen) {
      try {
        showToast(o.ok
          ? { key: 'sync-run', tone: 'success', title: 'Backup finished', lines: [o.message || 'Backed up.'] }
          : { key: 'sync-run', tone: 'attention', title: 'The backup did not finish', lines: [syncToastErrorLine(o)] });
      } catch { /* no toast region — the Sync page still shows it */ }
    }
  }
  // v4.12.1 (F1): a run that just settled changed the count — re-read the
  // ONE status, wherever the user is (the rail, Home and Backup repaint).
  if (_syncRunActive && !run) { try { refreshSyncBadge({ stale: true }); } catch { /* never throws */ } }
  _syncRunActive = !!run;
}
onSyncRunChange(onShellSyncRunChange);

// Fire-and-forget. NEVER throws and never rejects — every call site below
// invokes it without awaiting, and one of them is inside boot(), where a
// throw would prevent markBooted() from running and paint index.html's
// full-page recovery panel for every user (see boot()'s own comment).
export async function refreshSyncBadge({ stale = false } = {}) {
  // A count KNOWN TO BE OLD (`stale`: a backup or a write just ended) is MARKED
  // while its re-read is out (sync fix round, audit 7). The poll, a focus and a
  // view change mark nothing (v4.22.0, the owner's test T12): on a slow answer
  // the badge went dim and back every time, with the same number. After the
  // Sync page's own 150 ms hold, the badge is drawn
  // `is-checking` (dimmed, "— checking…" in its title) until the read lands,
  // so the rail never shows a stale count as current. Only the newest read
  // clears it.
  // v4.12.1 (F1): the read goes through the ONE store (shared/sync-status.js);
  // the rail paints from its subscriber (applySyncStatusReading), so a
  // reading Home or Backup asked for repaints the rail too — one number.
  const mine = ++_syncBadgeReads;
  const hold = stale ? setTimeout(() => { if (mine === _syncBadgeReads) setSyncBadgeChecking(true); }, SYNC_BADGE_CHECKING_HOLD_MS) : null;
  try {
    await readSyncStatus({ origin: 'rail' });
  } catch {
    // The store never rejects; rule 3 all the same: fail quiet.
  }
  clearTimeout(hold);
  if (mine === _syncBadgeReads) _syncBadgeChecking = false;
  try { applySyncBadge(); } catch { /* rail missing/detached — nothing to show */ }
}

// v4.12.1 (F1): EVERY reading of GET /api/sync/status — the rail's poll,
// Home's open, the Backup page's reads — lands in shared/sync-status.js and
// is painted here, so the rail, Home and Backup never show two numbers.
// Fail quiet: a reading that did not usably complete is 0 (rule 3), unless a
// good one came before it: then its numbers stay and the tooltip says "can't
// check now" (v4.22.0: on a busy computer the badge went and came back).
let _syncReadOnce = false;
function applySyncStatusReading(r) {
  const st = r && r.ok && r.data ? r.data : null;
  const good = !!st && (st.configured === false || (st.configured === true && Number.isInteger(st.changesCount)));
  if (!good && _syncReadOnce) {
    _syncNeedsUnknown = true;
    try { applySyncBadge(); } catch { /* rail missing/detached — nothing to show */ }
    return;
  }
  _syncReadOnce = _syncReadOnce || good;
  _syncPendingCount = syncPendingFromStatus(st);
  _syncNeedsCount = syncNeedsFromStatus(st);
  _syncNeedsUnknown = !!st && st.configured === true && st.needsUnknown === true;
  try { applySyncBadge(); } catch { /* rail missing/detached — nothing to show */ }
}
onSyncStatus(applySyncStatusReading);
onSyncStatus((r) => { followBackup(r).catch(() => {}); });

const SYNC_BADGE_CHECKING_HOLD_MS = 150;
let _syncBadgeReads = 0;
let _syncBadgeChecking = false;
/** Mark the badge in place (no repaint): checking, or not. */
function setSyncBadgeChecking(on) {
  _syncBadgeChecking = !!on;
  try { applySyncBadge(); } catch { /* rail missing/detached */ }
}

// Fire-and-forget, and NEVER throws — same contract and same reason as
// refreshSyncBadge() above: boot() calls it without awaiting, and a throw
// there would stop markBooted() and paint the recovery panel for everyone.
//
// The catch resolves to null, not undefined: reaching it means the request
// itself failed, which is "we tried and could not find out" — the state the
// tooltip reports honestly — and not "we have not looked yet".
export async function refreshSyncRemoteBadge() {
  let next = null;
  let code = null;
  try {
    const res = await fetch('/api/sync/remote-status');
    if (res.ok) {
      const payload = await res.json();
      next = syncBehindFromRemote(payload);
      if (payload && typeof payload.remoteErrorCode === 'string') code = payload.remoteErrorCode;
    }
  } catch {
    next = null;
  }
  _syncBehindCount = next;
  _syncRemoteErrorCode = code;
  try { applySyncBadge(); } catch { /* rail missing/detached — nothing to show */ }
}

// ── Don't poll a window nobody is looking at ────────────────────────────
//
// Both badges above are SHELL-level timers — armed once in boot() for the
// life of the page, unlike a view's own poller, which has a mount/teardown
// to hang a document.hidden check off. In a browser tab that cost nothing,
// because people close tabs. The app now also ships as a window a user may
// leave running all day, so a timer that keeps firing at full cadence while
// that window is hidden is a standing cost paid for nobody: the local one is
// cheap, but refreshSyncRemoteBadge() is a `git fetch` to GitHub — otherwise
// a permanent background network call every 10 minutes for a window nobody
// is looking at.
//
// SKIP the tick, don't stop/restart the interval: SYNC_BADGE_REFRESH_MS and
// SYNC_REMOTE_REFRESH_MS stay exactly as documented above, and each tick
// just declines to fetch while document.hidden is true — the same shape
// views/ingest.js's scheduleActivityPoll() and views/memory.js's
// schedulePoll() already use for their own per-view pollers ("A hidden tab
// reschedules WITHOUT fetching"). Stopping and restarting the interval on
// every visibility flap would mean either re-deriving how long was left
// before the flap, or resetting the cadence outright — which is a change to
// the interval in effect even though the constant is untouched — for no
// benefit a plain skip does not already give.
function refreshSyncBadgeIfVisible() {
  if (typeof document !== 'undefined' && document.hidden) return;
  refreshSyncBadge();
}

function refreshSyncRemoteBadgeIfVisible() {
  if (typeof document !== 'undefined' && document.hidden) return;
  refreshSyncRemoteBadge();
}

// RESUME PROMPTLY ON WAKE, not "whenever the next tick happens to land" —
// same `focus` + `visibilitychange` wake-handler convention as
// views/ingest.js's activityWakeHandler and views/memory.js's wakeHandler
// ("REVALIDATE ON WAKE"). `focus` covers alt-tabbing back; `visibilitychange`
// covers a background tab (or, for the app window, an occluded/minimized
// window) being brought forward, which fires no focus event of its own.
//
// An IMMEDIATE refresh on every wake — not a debounced one — is deliberately
// safe for both calls here, including under someone alt-tabbing repeatedly:
//   - refreshSyncBadge() is a local `git status --porcelain`; cheap no
//     matter how often it's asked.
//   - refreshSyncRemoteBadge() calls GET /api/sync/remote-status, and
//     brain/sync.js already puts a 5-minute server-side TTL cache in front
//     of the actual GitHub network call specifically so "a second tab or a
//     future caller that ignores this [10-minute client] cadence still
//     cannot hammer GitHub" (see SYNC_REMOTE_REFRESH_MS's own comment
//     above). Repeated alt-tabbing re-asks the LOCAL server, not GitHub, so
//     it cannot turn into the network-hammering it looks like at a glance.
//
// Armed once, here, for the page's whole life — these are shell timers with
// no mount/teardown to hang a listener removal off, unlike the per-view wake
// handlers above.
function armSyncBadgeWakeHandler() {
  const wake = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    refreshSyncBadge();
    refreshSyncRemoteBadge();
  };
  if (typeof window !== 'undefined') window.addEventListener('focus', wake);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake);
}

// ── Sidebar + main render helpers shared by view stubs ─────────────────

export function setSidebar(html, token) {
  if (!guardMountToken('setSidebar', token)) return;
  document.getElementById('sidebar').innerHTML = '<div class="sidebar-inner">' + html + '</div>';
}

export function setMain(html, token) {
  if (!guardMountToken('setMain', token)) return;
  document.getElementById('view-root').innerHTML = '<div class="main-inner">' + html + '</div>';
}

// ── A REFRESH IS A PATCH, NOT A REPAINT (v4.5.1) ─────────────────────────
// setMain()/setSidebar() replace a whole column, which is right for a mount's
// FIRST paint and wrong for every paint after it: a replaced column cannot
// keep focus, a caret, a scroll position inside it, or a running transition,
// and the audit measured Projects rewriting its whole column 8-11 times per
// entry. patchMain()/patchSidebar() take the same composed markup and patch
// the column in place through shared/morph.js (the Wiki health and Domains
// patcher): unchanged nodes stay, so does focus, and #main's scroll cannot
// collapse because the content never empties. Same mount-token guard as
// setMain — a stale token paints nothing. A patch that cannot complete falls
// back to the whole replacement, which is what the page did before.
function patchColumn(id, html) {
  const host = document.getElementById(id);
  if (!host) return;
  const inner = id === 'sidebar' ? 'sidebar-inner' : 'main-inner';
  const live = host.firstElementChild;
  const markup = '<div class="' + inner + '">' + html + '</div>';
  if (!live || host.children.length !== 1 || !live.classList.contains(inner)) { host.innerHTML = markup; return; }
  const tpl = document.createElement('template');
  tpl.innerHTML = markup;
  const next = tpl.content.firstElementChild;
  let ok = false;
  try { ok = patchInPlace(live, next); } catch { ok = false; }
  if (!ok) host.innerHTML = markup;
}

export function patchMain(html, token) {
  if (!guardMountToken('patchMain', token)) return;
  patchColumn('view-root', html);
}

export function patchSidebar(html, token) {
  if (!guardMountToken('patchSidebar', token)) return;
  patchColumn('sidebar', html);
}

/**
 * Run a full re-render WITHOUT throwing the reader back to the top of the
 * page, and with focus returned to the control they were on.
 *
 * THE DEFECT. setMain() replaces #view-root's child wholesale. The scroll
 * container is its PARENT, `.main` (#main, `overflow-y: auto` —
 * shell.css), so the instant innerHTML is cleared the content height is 0,
 * the browser clamps scrollTop to 0, and the replacement content is
 * inserted under a viewport that is now at the top. Focus goes the same
 * way: the focused node no longer exists, document.activeElement falls back
 * to <body>, and the next Tab restarts from the rail.
 *
 * For a view that paints once on entry this is invisible — the user was at
 * the top anyway. For a view that re-renders on ACTION it is the whole
 * defect. Reported against Settings' "Test on my knowledge": that panel renders
 * inside an expanded model row a long way down the Providers section and
 * both of its handlers re-render, so pressing the button appeared to eject
 * the user, and pressing Start appeared to eject them again. Note what was
 * NOT wrong there — the fold state survived correctly, so the section was
 * still open the whole time; it was simply off-screen above.
 *
 * THIS IS OPT-IN, and deliberately not folded into setMain() itself.
 * setMain has callers across every view, and views/chat.js drives `.main`'s
 * scroll ITSELF (it pins the thread to the bottom on each new message and
 * scrolls a compile card into view) — a preserve wrapper inside setMain
 * would silently fight that, in someone else's file, with no test in this
 * change able to see it. A view adopts this when its own re-renders are
 * action-driven.
 *
 * It is also why a view does not read #main directly: views/README.md rule
 * 4 says the main column is reached only through the shell functions, and
 * this is that function.
 *
 * FOCUS IS RESTORED BY ID, not by node — the node cannot survive innerHTML
 * replacement. Unlike views/memory.js's version of this (v3.17.1) there is
 * no allow-list of ids, because the containment check below gives the same
 * guarantee structurally: an id is only ever captured if it was focused,
 * inside the two surfaces this shell owns, one turn ago. It can therefore
 * never reach out to the rail or to another view, and it cannot rot the way
 * a hand-listed set of ids does when a control is renamed. A control with
 * no id simply is not restored, which is the safe direction.
 */
export function preserveMainScroll(renderFn) {
  const host = typeof document !== 'undefined' ? document.getElementById('main') : null;
  const top = host ? host.scrollTop : 0;

  let focusId = null;
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (active && active.id && typeof active.closest === 'function' &&
      active.closest('#view-root, #sidebar')) {
    focusId = active.id;
  }

  try {
    renderFn();
  } finally {
    // In a `finally` so a throwing render still leaves the user where they
    // were rather than at the top of a half-painted page.
    if (host) {
      // Assigning past the new maximum is clamped by the browser, which is
      // the right degradation: land at the bottom of a page that shrank,
      // never somewhere past its end.
      host.scrollTop = top;
    }
    if (focusId) {
      const el = document.getElementById(focusId);
      // preventScroll: the position was just restored on the line above, and
      // letting the browser scroll the element into view would undo it.
      if (el && typeof el.focus === 'function') {
        try { el.focus({ preventScroll: true }); } catch { /* not focusable in this state */ }
      }
    }
  }
}

/**
 * Send the main column back to the top.
 *
 * The counterpart to preserveMainScroll, and it exists because "preserve"
 * is wrong exactly once: arriving at a DIFFERENT destination. Restoring a
 * scroll offset of 900px into a section the user has never seen lands them
 * in the middle of it with no idea what is above.
 */
export function resetMainScroll() {
  const host = typeof document !== 'undefined' ? document.getElementById('main') : null;
  if (host) host.scrollTop = 0;
}

/**
 * How far `.main` must scroll for [elTop, elBottom] to be fully on screen —
 * the pure decision behind revealInMain, split out so the truth table can be
 * driven exhaustively with no DOM.
 *
 * ZERO WHEN IT IS ALREADY VISIBLE, and that arm is the important one: moving a
 * page the reader did not ask to move is its own defect, so a message that is
 * already on screen must not jolt the view.
 *
 * TWO NON-ZERO ARMS, and they are not symmetric.
 *  · ABOVE the viewport, or TALLER than it — bring the TOP into view. Reading
 *    starts at the first line, and an element scrolled to its last line is
 *    unread even though `getBoundingClientRect` says it intersects.
 *  · BELOW — the SMALLEST move that puts its bottom on screen, so whatever the
 *    reader was looking at (on this screen, the control they just pressed)
 *    stays visible above it wherever the geometry allows.
 *
 * `pad` keeps the element off the exact edge, where a sticky header or a
 * rounded corner can clip the first line of text.
 */
export function mainRevealDelta(hostTop, hostBottom, elTop, elBottom, pad) {
  const nums = [hostTop, hostBottom, elTop, elBottom];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return 0;
  const p = (typeof pad === 'number' && Number.isFinite(pad)) ? pad : 0;
  const viewport = hostBottom - hostTop;
  const height = elBottom - elTop;
  if (elTop >= hostTop + p && elBottom <= hostBottom - p) return 0;
  if (elTop < hostTop + p || height > viewport - 2 * p) {
    return Math.round(elTop - hostTop - p);
  }
  return Math.round(elBottom - hostBottom + p);
}

/**
 * Scroll `.main` the minimum distance that makes `#<elementId>` visible.
 *
 * WHY THIS IS A SHELL FUNCTION. `.main` is the scroll container and
 * views/README.md rule 4 says a view reaches the main column only through
 * these helpers — the same reason preserveMainScroll lives here rather than in
 * the view that first needed it.
 *
 * WHY IT EXISTS AT ALL. A refusal rendered off-screen is not a refusal. v3.9.0
 * shipped one behind an overlay and the measured consequence was that the user
 * read the unchanged button as "my click didn't register" and clicked again —
 * on a write. Settings reproduced the same shape without an overlay: a build
 * model chosen from a row below the fold rendered its 409 at the top of the
 * block, measured 678px ABOVE the viewport, with nothing at the click site.
 *
 * Returns the applied delta (0 when nothing moved, or when either element is
 * missing) so a caller can be tested on what it actually did.
 */
export function revealInMain(elementId, pad) {
  if (typeof document === 'undefined') return 0;
  const host = document.getElementById('main');
  const el = typeof elementId === 'string' && elementId
    ? document.getElementById(elementId) : null;
  if (!host || !el || typeof el.getBoundingClientRect !== 'function' ||
      typeof host.getBoundingClientRect !== 'function') return 0;
  const h = host.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const delta = mainRevealDelta(h.top, h.bottom, r.top, r.bottom,
    (typeof pad === 'number' && Number.isFinite(pad)) ? pad : 12);
  if (delta !== 0) host.scrollTop += delta;
  return delta;
}

export function eyebrow(text) {
  return '<div class="view-eyebrow cur-eyebrow">' + escapeHtml(text) + '</div>';
}

export function emptyCard({ title, body, actionHtml }) {
  return (
    '<div class="empty-card">' +
      '<div class="empty-title">' + escapeHtml(title) + '</div>' +
      '<div class="empty-body">' + body + '</div>' +
      (actionHtml ? '<div class="empty-action">' + actionHtml + '</div>' : '') +
    '</div>'
  );
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// ── Chat scope handoff (Domains -> Chat) ──────────────────────────────────
//
// Two view files, neither owning the other, need to pass one shot of intent
// across a navigate() call: Domains' "Ask this domain" affordance wants the
// NEXT Chat mount to open pre-scoped to a specific domain. This is that
// handoff — MODULE state, deliberately NEVER localStorage. A value written
// to localStorage OUTLIVES the page that asked for it: a stale key from a
// session that clicked "Ask this domain" and then picked a different rail
// item (or reloaded, or just came back an hour later) would silently
// hijack the NEXT time Chat happens to mount, with no relationship to any
// click that actually just happened. Module state has exactly the lifetime
// this needs — gone the instant the tab closes, and (the load-bearing
// half) gone the instant Chat's onEnter actually consumes it.
//
//   requestChatScope(slug)
//     Call with a real domain slug to scope the NEXT Chat mount to that
//     domain. This function only RECORDS the intent — it does not
//     navigate; the caller (Domains) calls navigate('chat') itself
//     immediately after, same division of responsibility as every other
//     cross-view action in this shell.
//
//     Calling with no argument (or any falsy/non-string value) produces
//     firstRun: true on the consumed request instead of a slug — see
//     consumeChatScopeRequest()'s return shape below. NOTHING IN THIS
//     REPO CALLS IT THAT WAY TODAY: `grep -rn "requestChatScope(" src/
//     public/next/` finds exactly one non-definition call site
//     (views/domains.js's goToChatScoped), and it always passes a real
//     slug. Chat originally showed a create-domain panel when a no-slug
//     request arrived (Domains' "+ New domain" button had no domain-
//     creation UI of its own and punted to Chat for it); that panel is
//     gone — Domains creates domains directly now
//     (openLifecycle('create'), a real modal over POST /api/domains), so
//     there is nothing left to hand off. `firstRun` stays part of the
//     return shape rather than being deleted because deleting it would be
//     a breaking change to this function's contract for no present
//     benefit; reviving a Chat-side first-run affordance would mean
//     writing a new producer that calls requestChatScope() with no slug
//     AND a new consumer in chat.js that branches on it again — neither
//     exists today, and this comment is the record of why.
//
//   consumeChatScopeRequest()
//     Returns { slug, firstRun } and CLEARS the pending request in the SAME
//     call. THE INVARIANT THAT MATTERS: if a later, unrelated Chat mount
//     could read the same request again, EVERY subsequent Chat entry would
//     silently re-scope to a stale domain forever — clicking a rail item,
//     reloading, coming back an hour later, all would re-apply a request
//     from one click, long ago. Consume is therefore destructive by
//     construction: reading the pending value and resetting it to null
//     happen as one atomic pair of statements with no `await` between them
//     and no code path that reads without also clearing — there is exactly
//     one function that can observe a pending request, and calling it is
//     what makes it stop being pending. No request pending returns
//     { slug: null, firstRun: false } — the "nothing to apply, mount
//     normally" case, which is also what every SECOND call in a row
//     returns once the first call has consumed it.
//
//     Callers MUST consume synchronously, at the top of onEnter (before any
//     `await`) rather than from inside an async boot() — onEnter runs
//     exactly once per mount and nothing can intervene between navigate()
//     invoking it and the consume happening, whereas a value read after an
//     await could race a second, faster navigate() to the same view. See
//     views/chat.js's onEnter for the real call site.
let _pendingChatScopeRequest = null; // null = nothing pending; else { slug, firstRun }

/**
 * Ask Chat to scope itself to `slug` on its next mount.
 *
 * ── WIDENED ADDITIVELY IN v3.64.0 (§4.1) ────────────────────────────────
 * The second argument is optional, and every existing single-argument call
 * site (`shared/chat-scope.js`, reached from views/domains.js and
 * views/memory.js) is BYTE-UNCHANGED in what it produces. That is not a
 * politeness: `test-next-chat-compile.js` §1 pins the consumed object by
 * exact `JSON.stringify` on two of its paths, and those two paths are the
 * ones this widening must not move.
 *
 * ── THE SHAPE IS A HIERARCHY, AND THAT IS WHY A FIELD CAN BE ABSENT ─────
 * `slug` → `project` → `scope`. Each field is recorded only when the one
 * above it is, because without it the field NAMES NOTHING: a project inside
 * no domain is not a project, and a work-stream scope inside no project is
 * not a scope. So:
 *
 *   requestChatScope('demo')                    -> { slug, firstRun:false, project:null }
 *   requestChatScope('demo', {project:'p'})     -> { …, project:'p', scope:null }
 *   requestChatScope('demo', {project:'p', scope:'s'}) -> { …, scope:'s' }
 *   requestChatScope()  /  (null) / ('') / (42) -> { slug:null, firstRun:true }
 *
 * The two `slug: null` cases keep exactly the shape they had before this
 * release. A consumer reads `slug` first — with no slug there is nothing to
 * apply and nothing to pin — so `project` is present on every path where a
 * consumer could act on it, which is the contract package L needs.
 *
 * @param {string} slug a domain slug; anything falsy produces firstRun: true
 * @param {{project?: string, scope?: string, ask?: string, price?: object, conversation?: string, map?: {view: string, id?: string, brain?: string, label?: string, title?: string}}} [opts] optional, advisory
 * @returns {void}
 */
export function requestChatScope(slug, opts) {
  const clean = (typeof slug === 'string' && slug) ? slug : null;
  const req = { slug: clean, firstRun: !clean };
  if (clean) {
    // Trimmed and type-checked at the SINGLE WRITER — the requestDomain()
    // rule. A consumer must never have to ask whether a padded value or a
    // non-string arrived through a typo, and `null` is the one answer it
    // cannot accidentally read a project name out of.
    const o = (opts && typeof opts === 'object') ? opts : {};
    const project = (typeof o.project === 'string' && o.project.trim()) ? o.project.trim() : null;
    req.project = project;
    if (project) {
      const scope = (typeof o.scope === 'string' && o.scope.trim()) ? o.scope.trim() : null;
      req.scope = scope;
    }
    // v4.23.0 (Home): a question to ask there at once, in a NEW conversation; or the one conversation
    // to open. Present only when named, like `scope`.
    if (typeof o.ask === 'string' && o.ask.trim()) { req.ask = o.ask.trim(); if ('price' in o) req.price = o.price; }
    else if (typeof o.conversation === 'string' && o.conversation) req.conversation = o.conversation;
    // v4.24.1 (shared/map-door.js): the whole map of this domain, in a new conversation; where "Back to …" returns.
    else if (o.map && typeof o.map.view === 'string') req.map = { view: o.map.view, id: o.map.id || null, brain: o.map.brain || null, label: String(o.map.label || 'Back'), title: String(o.map.title || '') };
  }
  _pendingChatScopeRequest = req;
}

export function consumeChatScopeRequest() {
  const req = _pendingChatScopeRequest;
  _pendingChatScopeRequest = null;
  if (!req) return { slug: null, firstRun: false };
  return req;
}

// ── THE DOMAIN REQUEST (P1-9) ────────────────────────────────────────────
//
// The same shape as the chat-scope pair above, for the other direction: a
// view that wants Domains to open ONE NAMED DOMAIN rather than whichever one
// that view was last looking at.
//
// WHY IT IS NEEDED AT ALL. `navigate('domains')` takes a view name and
// nothing else, and views/domains.js resolves its active domain like this
// (loadDomainsList's commit, `domains.js`):
//
//     if (!state.activeSlug || !state.domains.some(d => d.slug === state.activeSlug))
//       state.activeSlug = state.domains.length ? state.domains[0].slug : null;
//
// `state` there is MODULE-SCOPED and deliberately survives leaving the view,
// so "Open in Domains" pressed from the Context view would land on whatever
// was selected last — and on a first visit in the session, on
// `state.domains[0]`, which is alphabetical and has no relationship to what
// the user pressed. A control that lands on the right thing MOST of the time
// is the worst property a navigation can have (the argument views/domains.js
// records at its own `requestProject` import), so the destination is NAMED
// rather than hoped for.
//
// WHY IT LIVES IN THE SHELL AND NOT IN views/domains.js. The chat-scope pair
// is here for a reason that applies identically: a view importing a NAMED
// export from a peer view is a hard module-load error in ESM if that export
// is missing, which takes the whole shell to a blank page. `requestProject`
// (memory.js) is imported by views/domains.js today and is the exception that
// proves the cost — it needed a paragraph of justification and a hoisted
// function declaration. Producers of THIS request are the Context view and
// (later) any other view; the shell is the one module all of them already
// import, so nobody has to reach across.
//
// THE LIFETIME IS ONE ARRIVAL, and that is the load-bearing half. This is a
// module variable, never localStorage: a key written by a click the user then
// abandoned survives a reload and silently hijacks the next Domains mount, an
// hour later, with no relationship to any click that just happened. The exact
// defect views/domains.js records having removed (`curator-next-chat-*`).
//
//   requestDomain(slug, opts)
//     Records the intent. Does NOT navigate — the caller calls
//     navigate('domains') itself, the same division of responsibility every
//     other cross-view action in this shell uses. A falsy or non-string slug
//     CLEARS any pending request rather than recording a blank one, because
//     the consumer's contract is "a slug or nothing" and a request naming no
//     domain is indistinguishable from no request at the point of use.
//
//     `opts.reason` is an ADVISORY string — why the request was made — and
//     the shell attaches no meaning to it. Exactly one value is understood
//     today, by views/domains.js and by nothing here: NEW_PROJECT_REASON
//     below. An unrecognised reason is carried through untouched and the
//     consumer ignores it, so a producer can never make an arrival FAIL by
//     naming a reason the consumer has not learned yet.
//
//   consumeDomainRequest()
//     Returns `{slug, reason}` and CLEARS in the SAME call, or `null` when
//     nothing is pending. Destructive by construction, for the reason
//     consumeChatScopeRequest states at length: if a later, unrelated Domains
//     mount could read the same request again, every subsequent Domains entry
//     would silently re-open a domain somebody asked for once, long ago.
//     Reading and clearing are one adjacent pair of statements with no
//     `await` between them, and there is no other way to observe the pending
//     value. The SECOND call in a row returns null.
//
//     Callers MUST consume synchronously at the top of onEnter, before any
//     await — see views/domains.js's onEnter for the real call site and for
//     why the slug has to be in place BEFORE loadDomainsList's commit runs.
//
// The return shape is `{slug, reason} | null` rather than the chat pair's
// always-an-object, deliberately: that pair has a SECOND meaning to express
// (`firstRun`), so an object with a null slug says something there. Here
// there is nothing to say about "no request" beyond its absence, and `null`
// is the answer a caller cannot accidentally read a slug out of.

/** null = nothing pending; else { slug, reason }. */
let _pendingDomainRequest = null;

/**
 * The one value `opts.reason` carries that any consumer acts on.
 *
 * Exported as a CONSTANT rather than left as a literal in two files, because
 * the producer and the consumer live in different packages and a string typed
 * twice is a string that can be typed twice differently — the failure being a
 * button that navigates correctly and then silently does nothing else.
 */
export const NEW_PROJECT_REASON = 'new-project';

/**
 * Ask the Domains view to open `slug` on its next mount.
 *
 * @param {string} slug a real domain slug; anything falsy clears the request
 * @param {{reason?: string, openCreate?: boolean}} [opts] advisory
 * @returns {void}
 */
export function requestDomain(slug, opts) {
  const clean = (typeof slug === 'string' && slug.trim()) ? slug.trim() : null;
  if (!clean) { _pendingDomainRequest = null; return; }
  const o = (opts && typeof opts === 'object') ? opts : {};
  // ONE NORMALISATION, HERE, AT THE SINGLE WRITER. The design pass sketched
  // this call as `requestDomain(domain, { openCreate: true })` while the
  // build contract fixed the option bag as `{reason?: string}`. Both shapes
  // reach the same consumer rather than the two packages having to agree at
  // merge time on which sketch won — and `reason` is the one that is stored,
  // so the consumer still reads exactly one field.
  const reason = (typeof o.reason === 'string' && o.reason)
    ? o.reason
    : (o.openCreate === true ? NEW_PROJECT_REASON : null);
  _pendingDomainRequest = { slug: clean, reason };
}

/**
 * The pending request, once.
 * @returns {{slug: string, reason: string|null}|null}
 */
export function consumeDomainRequest() {
  const req = _pendingDomainRequest;
  _pendingDomainRequest = null;
  return req;
}

// ── THE DOMAIN-FOLD REQUEST (v3.64.0) ────────────────────────────────────
//
// The third member of the same family, and the narrowest: "when the Domains
// view next mounts, OPEN this section of it."
//
// WHY IT IS A REQUEST AND NOT A CLICK. The house pattern for reaching into
// another view is goToDomainsCreate() — navigate, then, through
// afterViewMount, click the real button the real view already renders. That
// pattern is right for a button and WRONG for a <details> fold, for one
// reason that is not obvious: clicking a <summary> TOGGLES. The ADD SOURCES
// fold is closed on first paint but REMEMBERED per domain, so a user who had
// opened it and comes back through the onboarding step would have it clicked
// SHUT by the very affordance meant to open it — a 50/50 failure that
// depends on state the producer cannot see. "Open it" is idempotent; "click
// it" is not. (This repo already recorded the sibling trap in v3.61.0: a ref
// click inside a closed <details> misses silently.)
//
// SELF-CLEARING, for the same reason as the two pairs above: a fold request
// that outlived its consume would re-open a section on every later Domains
// mount, an hour after the one click that asked for it.
//
// DEGRADATION CONTRACT, inherited from onboarding.js:1119-1123 — *it can
// fail to help; it cannot break anything*. A consumer that does not exist
// yet, or a fold id it does not recognise, leaves the request unread and the
// user on the Domains page with the section in front of them, which is the
// outcome the request was trying to reach anyway.

/** null = nothing pending; else a fold id string. */
let _pendingDomainFoldRequest = null;

/**
 * The one fold id any producer outside views/domains.js names today.
 *
 * Exported as a CONSTANT for the NEW_PROJECT_REASON reason: the producer
 * (views/onboarding.js) and the consumer (views/domains.js) are different
 * packages, and a string typed twice is a string that can be typed twice
 * differently — the failure being a step that navigates correctly and then
 * silently does nothing else.
 */
export const ADD_SOURCES_FOLD = 'add-sources';
/** A domain's Health: where Home's "3 choices wait in Health · Review…" lands (v4.24.0; it stopped at the pages before). */
export const HEALTH_FOLD = 'health';

/**
 * Ask the Domains view to OPEN one of its folds on its next mount.
 *
 * @param {string} foldId a fold id the Domains view knows; anything falsy clears
 * @returns {void}
 */
export function requestDomainFold(foldId) {
  const clean = (typeof foldId === 'string' && foldId.trim()) ? foldId.trim() : null;
  _pendingDomainFoldRequest = clean;
}

/**
 * The pending fold request, once.
 * @returns {string|null}
 */
export function consumeDomainFoldRequest() {
  const id = _pendingDomainFoldRequest;
  _pendingDomainFoldRequest = null;
  return id;
}

// ── Settings section request (v3.65.2) ───────────────────────────────────
//
// The SAME shape as the fold pair above, for the same reasons: a door on
// another view ("Add one in Settings" beside the Documents GitHub panel) asks
// Settings to OPEN one of its sections on its next mount, and Settings
// consumes the request once. SELF-CLEARING, so a request that outlived its
// consume could not land a later, unrelated visit to Settings on the wrong
// section an hour after the one click that asked for it.
//
// DEGRADATION CONTRACT, inherited: a section id Settings does not recognise
// leaves the user on Settings' own default section — it can fail to help, it
// cannot break anything.

/** null = nothing pending; else a section id string. */
let _pendingSettingsSectionRequest = null;

/**
 * Ask the Settings view to open one of its sections on its next mount.
 * The caller navigates; this only records where to land.
 *
 * @param {string} sectionId a Settings section id; anything falsy clears
 * @returns {void}
 */
export function requestSettingsSection(sectionId) {
  const clean = (typeof sectionId === 'string' && sectionId.trim()) ? sectionId.trim() : null;
  _pendingSettingsSectionRequest = clean;
}

/**
 * The pending section request, once.
 * @returns {string|null}
 */
export function consumeSettingsSection() {
  const id = _pendingSettingsSectionRequest;
  _pendingSettingsSectionRequest = null;
  return id;
}

// ── Cross-view write gate ────────────────────────────────────────────────
//
// Shell-level replacement for the shipping app's window.__curatorIngestStart
// / __curatorIngestEnd pair (src/public/app.js, "Ingest-busy state" section)
// — a real destructive-write-in-progress signal INTENDED for OTHER views
// (Sync, Domains, Settings are the obvious candidates) to disable
// Push/Pull/Delete/Update while it's true, per the backend's own
// write-registry (src/brain/write-registry.js), which already 409s those
// endpoints mid-write. This section describes the PRIMITIVE and the exact
// guarantee it makes (see the top-of-file docblock's isDomainWriteBusy
// entry for the full contract statement) — which views actually consume
// it is a fact about the rest of the codebase on any given day, not a
// property of this primitive, and is deliberately NOT enumerated here:
// an earlier version of this comment named specific caller counts and an
// independent audit found it had already gone stale once; a docblock
// that promises to track other files' commits is a docblock that lies
// again the next time someone edits one of them without reading this one.
//
// The shipping app tracks the ingest case with two globals that ~8 call
// sites each have to remember to pair correctly — and got it wrong once,
// for real: its own `_queueBusyDomain` comment documents the H2 leak, where
// "enter" was keyed on job.domain but "exit" re-read whatever the
// #ingest-domain dropdown happened to hold at a LATER moment (often '' on a
// page-reload resume, since two un-awaited loads race the select being
// populated) — decrementing the WRONG domain's count and leaving the RIGHT
// one's buttons disabled forever. That bug is a direct consequence of the
// two-call convention: the domain is supplied TWICE, by two different call
// sites, at two different times, and nothing stops them from disagreeing.
//
// This shell's shape makes that specific bug impossible to write, not just
// easier to avoid: beginDomainWrite() does not hand back a domain string for
// a caller to re-supply later. It hands back a RELEASE FUNCTION that has
// already closed over the correct domain — there is no second call site with
// its own copy of the key to drift from the first. Calling the handle twice
// is a harmless no-op (guarded by a private `released` flag in the closure),
// not a double-decrement; losing the handle entirely just leaks that one
// write as permanently "busy" for its domain, which is loud (a button stays
// disabled — matches domains.js's inFlightWriteSlugs failure mode, see its
// MEDIUM-5 comment) rather than silent. An independent adversarial audit
// attacked this core directly — __proto__ as a domain key, a falsy domain,
// double/triple release, a throwing subscriber, refcount drift via equal
// label strings — and could not break it; what it found wrong was the
// guarantee being claimed elsewhere in this file, not this mechanism.
//
// Reference counts are keyed per-domain (a domain slug -> count of open
// handles), same rationale as the shipping app's Map: two concurrent writes
// on DIFFERENT domains must not block each other, and two on the SAME
// domain (a batch queue item + a manually-started single-file ingest, say)
// must both have to release before the domain reads as free.
//
// This state is SHELL state, not view state — declared here, not inside any
// views/*.js — and survives a view's own onEnter/onExit exactly like
// `mountToken` and the reader overlay do. A write started from Ingest and
// still running when the user navigates to Sync and back must still read as
// busy. HOW that holds differs by write kind, and one of the two ways used
// to be wrong: for a SINGLE-FILE ingest it falls out for free — the fetch is
// deliberately never aborted on teardown (views/ingest.js's runIngest has
// its own comment on why), so only ITS OWN `finally`, once the write
// genuinely finishes, ever releases the handle; mount state never enters
// into it. For a BATCH job, teardown deliberately DOES detach the live SSE
// stream on navigate-away (batch jobs are reattachable, unlike single-file,
// so this is the correct choice — see views/ingest.js's file-header
// comment) — and an independent audit found that detach's own `finally`
// was releasing the ONLY handle the batch write held, so the gate read
// false the moment the user left Ingest even though the job kept running.
// Measured live: busy went true -> false -> true across a navigate-away-
// and-back on a still-running batch. Closed by the ACTIVE BATCH-JOB WATCHER
// below (see its own comment), which holds an INDEPENDENT handle sourced
// directly from server truth (GET /api/ingest-queue/active) rather than
// from any one view's stream — the same cross-VIEW generalisation
// domains.js's own inFlightWriteSlugs deliberately does NOT attempt (it is
// module-private to that one file and only guards its own Health writes
// against ITSELF across re-mounts — it has no way to tell Sync or Settings,
// or even a torn-down Ingest, anything).
//
// `onWriteGateChange(fn)` lets a mounted view re-render its OWN controls
// when the gate changes — each view re-renders its own DOM via setSidebar/
// setMain as usual; this primitive never reaches into a view's markup
// itself, keeping the README's "never reach into another view's DOM" rule
// intact. A subscribing view must unsubscribe in its teardown (the function
// its onEnter returns) — same discipline as any other listener a view
// installs, per registerView's own doc comment above.
const _domainWrites = new Map(); // domain -> array of open handles' opLabel strings
const _writeGateSubscribers = new Set(); // Set<() => void>

function _notifyWriteGateSubscribers() {
  for (const fn of _writeGateSubscribers) {
    try { fn(); } catch (err) { console.error('[next] write-gate subscriber failed', err); }
  }
}

// ── The pending-change badge is INVALIDATED here, not discovered by a timer ─
//
// THE DEFECT THIS CLOSES, reported from the packaged app: ingest a file, and
// the rail badge kept reading the number it had computed BEFORE the ingest —
// "1" while 33 files were genuinely pending. The 33 appeared on navigating to
// Sync. Both numbers come from the SAME field (`changesCount` from GET
// /api/sync/status, `git status --porcelain`) and the Sync view renders that
// field directly, so a badge and a view disagreeing about it can only ever be
// STALENESS — the count was never wrong, it was late. Health's broken-link fix
// showed the same shape more mildly ("it took time"): the 60s tick eventually
// found it.
//
// The mechanism was a missing invalidation, not a slow interval. /next's
// refreshers ran on exactly four triggers — boot, every navigate(), the 60s
// timer, and the batch-queue 'exit' transition — and NOT ONE of them is "an
// operation that writes files just finished". So between finishing an ingest
// and touching the rail, the interval was doing all the work and the number
// was stale by construction, for up to a full minute. src/public/app.js has
// never had this gap: it calls refreshSyncPendingBadge() from the single
// ingest's own completion path (and from seven other post-write sites), which
// is exactly why the maintainer reported the browser app as more prompt.
//
// SHORTENING THE INTERVAL WOULD HAVE BEEN THE WRONG FIX — it trades CPU for a
// smaller stale window while leaving the window open, and this is a question
// with an exact answer available for free: the moment a write RELEASES is the
// moment the count is known to have changed. docs/roadmap-menubar-widget.md's
// measured recursive `fs.watch` (6.5 ms median, 1/70th the CPU of a 20 s poll)
// is the right instrument for a SERVER-side watcher feeding a push channel
// that does not exist yet; it is not needed to answer a question the client
// already knows the answer to.
//
// WHY THE LAST HANDLE, NOT EVERY HANDLE: `git status --porcelain` is
// repo-wide, so a batch releasing ten per-domain handles has exactly one
// answer to fetch, not ten. Waiting for the gate to fall completely idle
// coalesces them into a single refresh and — because a release is the LAST
// thing an operation does, after the server has finished writing — guarantees
// we never recompute mid-write and cache a half-landed number, which is the
// very defect being fixed.
//
// DELIBERATELY NOT GATED ON document.hidden, unlike the two shell TIMERS
// above. The v3.31.0 rule is that a window nobody is looking at must not POLL
// and must not `git fetch` GitHub on a schedule; this is neither. It is
// event-driven, fires at most once per completed operation, and is a local
// `git status` with no network in it — so a user who starts an ingest and
// alt-tabs away comes back to a correct badge without depending on the wake
// handler having fired. The REMOTE badge is deliberately NOT refreshed here:
// a local write changes nothing about what GitHub is holding, and that one IS
// a network call.
//
// Fire-and-forget, and it cannot break the release: refreshSyncBadge() is an
// `async function`, which can never throw synchronously, and its own contract
// is that it never rejects either. The try/catch is belt-and-braces for a
// future edit that makes it non-async, because a throw escaping from here
// would leave the write gate permanently busy and every guarded control
// disabled for the life of the page.
function _refreshSyncBadgeIfWritesSettled() {
  if (isAnyWriteBusy()) return;
  try { refreshSyncBadge({ stale: true }); } catch (err) { console.error('[next] post-write badge refresh failed', err); }
}

// Registers one open write against `domain` and returns a release function.
// `opLabel` is a short human string (e.g. 'ingest', 'push') surfaced by
// getDomainWriteLabel() below for a disabled control's tooltip — purely
// informational, defaults to 'write' if omitted.
export function beginDomainWrite(domain, opLabel) {
  if (!domain) {
    console.warn('[next] beginDomainWrite() called without a domain — refusing to register a write.');
    return () => {}; // still returns a callable no-op handle — never a falsy value a caller might skip calling
  }
  const label = (typeof opLabel === 'string' && opLabel) ? opLabel : 'write';
  const list = _domainWrites.get(domain) || [];
  list.push(label);
  _domainWrites.set(domain, list);
  _notifyWriteGateSubscribers();

  let released = false;
  return function release() {
    if (released) return; // idempotent — calling an already-released handle again is a no-op, never a double-decrement
    released = true;
    const cur = _domainWrites.get(domain);
    if (cur) {
      const i = cur.indexOf(label);
      if (i !== -1) cur.splice(i, 1);
      if (cur.length === 0) _domainWrites.delete(domain);
    }
    _notifyWriteGateSubscribers();
    // AFTER the subscribers, not before: a subscriber re-renders a view's
    // own controls off the gate, and that is the synchronous work the user
    // is waiting to see. The badge refresh is an un-awaited network call
    // whose result lands later regardless, so it goes second.
    _refreshSyncBadgeIfWritesSettled();
    // v4.22.0: these answer as they go, so the fetch rule cannot see their end (shared/changed.js).
    if (/^(?:ingest|batch|sharedbrain)/.test(label)) tellChanged();
  };
}

export function isDomainWriteBusy(domain) {
  const list = domain && _domainWrites.get(domain);
  return !!(list && list.length);
}

export function isAnyWriteBusy() {
  for (const list of _domainWrites.values()) if (list.length) return true;
  return false;
}

// The opLabel of the OLDEST still-open write on `domain`, or null if none —
// e.g. for a disabled button's title text ("An ingest is in progress…").
export function getDomainWriteLabel(domain) {
  const list = domain && _domainWrites.get(domain);
  return (list && list.length) ? list[0] : null;
}

// Subscribe to any change in the write gate (a begin or a release, on any
// domain). Returns an unsubscribe function — call it from your view's
// teardown. Deliberately fires on EVERY change rather than being scoped to
// one domain: the set of views that care (Sync/Domains/Settings today) each
// want to re-evaluate their own controls, which may span multiple domains
// (e.g. a domain list), so filtering here would just push the same
// domain-by-domain check back onto every subscriber anyway.
export function onWriteGateChange(fn) {
  _writeGateSubscribers.add(fn);
  return () => { _writeGateSubscribers.delete(fn); };
}

// ── Active batch-job watcher (HIGH-2 fix, then a regression fix inside it) ─
//
// An independent adversarial audit found the gate's own headline guarantee
// ("survives navigating away from and back to the view that started the
// write") was FALSE for the one write kind it matters most for: a batch
// ingest job. views/ingest.js's onEnter teardown calls detachQueueStream(),
// whose `finally` releases the write-gate handle the moment the user
// leaves the Ingest view — even though the batch keeps running
// server-side. Measured live: busy went true -> false -> true across a
// navigate-away-and-back while the batch was still genuinely running.
//
// The root cause was architectural, not a missed release call: a batch
// job is SERVER-owned and reattachable (GET /api/ingest-queue/active,
// /:jobId, /:jobId/stream all exist — see views/ingest.js's own
// checkActiveQueueJob/attachQueueStream, unchanged by this fix) — the
// server is the authority on whether it's running, not whichever view
// happens to be mounted. Coupling the gate's truth to view lifecycle was
// the same convention-not-structure trap beginDomainWrite's OWN shape
// exists to close, just one level up.
//
// Fix: a SHELL-level watcher (here, not in views/ingest.js, for the same
// reason the gate itself lives here) that holds its own INDEPENDENT
// write-gate handle sourced directly from server truth, alongside
// whatever handle views/ingest.js's own view-level code holds while it
// happens to be mounted. The two handles compose safely — beginDomainWrite
// is a plain per-domain refcount (see above); this watcher acquiring a
// SECOND handle for the same domain while Ingest is also holding one is
// not a conflict, it's exactly what makes the guarantee survive Ingest's
// own handle releasing on teardown. views/ingest.js's existing gate calls
// are UNCHANGED by this fix.
//
// REGRESSION FOUND INSIDE THIS FIX, by the same audit process, before
// ship: the first version's "is this job worth holding the gate for?"
// test was `status !== 'done' && status !== 'cancelled' && status !==
// 'failed'` — i.e. "not terminal". That is the WRONG question. A 'paused'
// or 'pending' job is not terminal but is also not WRITING anything —
// src/brain/ingest-queue.js only calls registerWrite() inside the actual
// per-item ingest call, so a paused job holds NO backend write-registry
// entry and the server would refuse nothing. Treating "not terminal" as
// "busy" made the client STRICTER than the server it exists to mirror,
// and combined with THREE separate real facts into a standing bug: (1)
// boot() below calls reportPossibleActiveJob() unconditionally, (2) a
// crashed job recovers to 'paused', never 'running', by deliberate
// v3.3.0 design ("never auto-start spend"), and (3) rate-limit pauses and
// the 3-strike circuit breaker both land on 'paused' too, routinely, not
// as an edge case. Net effect: pause a batch, or have it auto-pause, or
// crash-recover into 'paused' — and every subsequent page load acquires
// the gate and never lets go, because "not terminal" stays true forever
// for a job nobody is resuming.
//
// The fix is to stop inventing a second definition of "busy" and use the
// ONE that already exists: queueBusyTransition, imported below from
// ../shared/ingest-queue-logic.js — the same byte-identical-to-app.js
// module views/ingest.js's own applyQueueBusyForStatus already drives
// this exact gate from. Its own doc comment states the real predicate:
// "'running' is the only status where the batch is actually writing to
// the wiki — every other status (pending/paused/done/cancelled/failed,
// and the synthetic null meaning 'not attached') is not-busy." Importing
// it here means there is exactly one place that answers "is this batch
// writing", not two that can independently drift — which is what
// happened the first time.
//
// Event-driven, NOT perpetual polling — the loop is bounded and turns
// itself off, and now ALSO does not run at all for a paused/pending job:
//   - reportPossibleActiveJob() is a cheap, idempotent signal any view can
//     call when it learns a batch job might exist. views/ingest.js calls
//     it from applyQueueJobSnapshot (the one chokepoint every job
//     snapshot already flows through) AND from checkActiveQueueJob (so a
//     fresh mount that finds a paused job still gets its bookkeeping
//     synced, even though a paused job never causes an acquire). Calling
//     it never blocks and never throws.
//   - Every call does ONE fetch against GET /api/ingest-queue/active — the
//     same free, cheap, read-only endpoint views/ingest.js's own
//     checkActiveQueueJob already uses — and feeds the result through
//     queueBusyTransition against the LAST status this watcher itself
//     observed. Only an actual transition into/out of 'running' touches
//     the gate; a job sitting at 'paused' call after call is a no-op both
//     times, by construction, not because of a special case.
//   - The interval runs ONLY while the last-observed status is 'running'
//     — not "not terminal". A job going 'running' -> 'paused' stops the
//     interval in the SAME tick that releases the handle; there is no
//     window where the loop spins for a job that isn't writing.
//   - WHAT RE-ARMS A PAUSED JOB'S GATE ON RESUME: resuming can only
//     happen through views/ingest.js's resumeQueueJob (POST /:jobId/
//     start) — there is no other surface that can resume a job today
//     (see the "three doors" assessment in views/ingest.js's own file
//     header) — and resumeQueueJob already calls applyQueueJobSnapshot on
//     its response, which already calls reportPossibleActiveJob(). So the
//     watcher does not need to keep polling a paused job in the
//     background "just in case": the one path that can change a paused
//     job's status already announces the change. This was a deliberate
//     choice over "poll forever while paused" — polling an indefinitely-
//     paused job forever is the same class of waste the bounded-loop
//     design exists to avoid, and does not buy any correctness here.
//   - A job ID change the poll gap missed (the previous job went terminal
//     and a new one started 'running' between two ticks, so this watcher
//     never observed the old job's own exit) is handled by resetting the
//     transition bookkeeping to a clean slate whenever the observed
//     jobId changes, before computing the transition — so a missed exit
//     can never leave a handle open for a domain that is no longer
//     running anything.
//   - boot() below also calls reportPossibleActiveJob() once,
//     unconditionally, so a hard page reload landing mid-batch is covered
//     too — and, per the regression fix above, a reload landing on a
//     RECOVERED-PAUSED job now correctly acquires nothing.
//
// No server-side (or cross-tab) resource is held by this watcher — the
// gate, the release handle, and the interval are all plain in-memory JS
// state scoped to one page's lifetime, exactly like the rest of this
// module's state (mountToken, the reader, _domainWrites itself). Closing
// or reloading the tab destroys all of it at once (browsers cancel
// pending timers and in-flight fetches on unload) — there is nothing here
// that outlives the page for a closed tab to "leak". The real safety net
// against a truly abandoned write is unchanged and unaffected by any of
// this: the backend's own write-registry (src/brain/write-registry.js),
// which 409s a conflicting request regardless of what any client believes
// its own UI state is.
const ACTIVE_JOB_POLL_MS = 4000;
let _activeJobWatchTimer = null;
let _activeJobRelease = null;
let _activeJobId = null;
let _activeJobLastStatus = null; // feeds queueBusyTransition — the SAME predicate views/ingest.js's applyQueueBusyForStatus uses, not a second one
let _activeJobCheckInFlight = false; // collapses overlapping calls into one in-flight fetch

async function _checkActiveJobOnce() {
  if (_activeJobCheckInFlight) return;
  _activeJobCheckInFlight = true;
  let job = null;
  try {
    const res = await fetch('/api/ingest-queue/active');
    const data = await res.json();
    if (res.ok && data && data.ok && data.job) job = data.job;
  } catch {
    // Network hiccup — leave whatever the watcher already holds alone; the
    // next scheduled tick (if the loop is running) or the next
    // reportPossibleActiveJob() call will retry. Never throws out of here.
    _activeJobCheckInFlight = false;
    return;
  }
  _activeJobCheckInFlight = false;

  const nextStatus = job ? job.status : null;

  // A job swap this poll gap missed needs the same release-before-acquire
  // treatment a normal running -> not-running -> running sequence would
  // get across two separate ticks, collapsed into one: reset to a clean
  // slate before computing the transition below, so a stale handle can
  // never survive under a jobId that no longer exists.
  if (job && job.jobId !== _activeJobId && _activeJobRelease) {
    _activeJobRelease();
    _activeJobRelease = null;
    _activeJobLastStatus = null;
  }

  // THE fix: queueBusyTransition (imported below), not a hand-rolled
  // "not terminal" test — see this section's own comment for the
  // regression this closes. 'running' is the only busy status.
  const decision = queueBusyTransition(_activeJobLastStatus, nextStatus);
  if (decision === 'enter') {
    _activeJobId = job.jobId;
    _activeJobRelease = beginDomainWrite(job.domain, 'batch add');
  } else if (decision === 'exit') {
    if (_activeJobRelease) { _activeJobRelease(); _activeJobRelease = null; }
    _activeJobId = null;
    // A batch that just stopped writing has (usually) left new pages on
    // disk, so the pending-change count is stale the moment it exits. This
    // is the /next equivalent of the shipping app's post-ingest badge
    // refresh, hung off the ONE transition that already knows a batch
    // finished rather than a second watcher of its own.
    //
    // KEPT, and not redundant with the write-gate invalidation added to
    // release() above: the line directly above releases only THIS watcher's
    // handle, and a mounted Ingest view legitimately holds a SECOND handle
    // for the same batch (that composition is the whole point of the
    // watcher — see its own comment). When it does, the gate has not fallen
    // idle here and _refreshSyncBadgeIfWritesSettled() correctly declines,
    // so this call is the one that runs. When it has fallen idle, the two
    // coalesce into one extra local `git status` on a path that fires once
    // per finished batch.
    refreshSyncBadge();
  }
  _activeJobLastStatus = nextStatus;

  // Poll ONLY while genuinely running — see "WHAT RE-ARMS A PAUSED JOB'S
  // GATE ON RESUME" above for why this does not risk leaving the gate
  // permanently wrong for a job that later resumes.
  if (nextStatus === 'running') {
    if (_activeJobWatchTimer == null) {
      _activeJobWatchTimer = setInterval(_checkActiveJobOnce, ACTIVE_JOB_POLL_MS);
    }
  } else if (_activeJobWatchTimer != null) {
    clearInterval(_activeJobWatchTimer);
    _activeJobWatchTimer = null;
  }
}

export function reportPossibleActiveJob() {
  _checkActiveJobOnce();
}

// ── View registration ───────────────────────────────────────────────────
// Each import below runs a views/*.js file purely for its side effect: it
// calls registerView() at its own top level. Every one of these files
// also imports from this module ('../app.js'), which makes this a real
// ES-module import cycle. That's safe here ONLY because every shell
// function a view file can reach at its own top level (registerView, via
// the `var registry` above) tolerates being called before this module's
// own top-level code has run — see the comment on `registry` above. Every
// OTHER exported function (setSidebar, openReader, icon, ...) is only
// ever called from inside a view's onEnter/onExit, which runs later, from
// navigate() — by then this whole module has finished evaluating. Do not
// add a new top-level (call-at-import-time) shell call without checking
// it holds up under the same cyclic-evaluation-order constraint.
import './views/home.js';
import './views/chat.js';
import './views/domains.js';
import './views/shared.js';
import './views/memory.js';
import './views/ingest.js';
import './views/sync.js';
import './views/settings.js';

// NOT a view — it calls no registerView() and owns no rail slot. The
// first-run guidance panel is a SHELL-level layer (it must survive
// navigate(), because its entire job is to point at other views), so it is
// imported here for its export rather than for a registration side effect,
// and it is opened from boot() below rather than from any view's onEnter.
// Same cyclic-evaluation constraint as every import above: this module must
// not call any shell function at its own top level. It does not.
// The Setup release (S4): Setup REPLACES the old first-run panel
// (views/onboarding.js, deleted). Shell-level, opened from boot() and from the
// rail's Setup entry; the same cyclic-evaluation rule holds (no shell call at
// its top level).
import { leftCount } from './views/setup/left.js';
import { initSetup, toggleSetup, setupStepAside, paintSetupToggles, onSetupOverview, setupFigureNow, setupLeftFigure } from './views/setup/wire.js';
// v4.17.0 (contract §3.8): THE DOOR. Every page opens Setup through
// openSetupAt({section, item?, flow?, step?, args?, from?}); the
// `curator:open-setup` event (the tray's deep link, any page) is heard by
// views/setup/wire.js and lands in the same function.
export { openSetupAt, SETUP_CHANGED, OPEN_SETUP } from './views/setup/wire.js';

// ── Keyboard ─────────────────────────────────────────────────────────────
// Esc closes the reader — global shell state, handled directly here. The
// composer's model/length picker is view-owned; its own Escape handling
// lives in views/chat.js, wired up only while Chat is the mounted view.

// v4.11.2 (gate F4): the last input's kind, so a ring drawn after a MOUSE
// press (a tab re-rendered and re-focused by script) is not shown; a key
// press brings the rings back. CSS reads :root[data-input].
document.addEventListener('pointerdown', () => { document.documentElement.setAttribute('data-input', 'pointer'); }, true);
document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) document.documentElement.setAttribute('data-input', 'key'); }, true);

// Release 6.1: Tab stays inside an open DRAWER (shared/drawer.js trapTab).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !state.reader || !state.reader.drawer) return;
  const live = liveReaderScrim();
  const panel = live ? live.querySelector('.reader-panel') : null;
  if (panel) trapTab(e, panel, document);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  // An Escape something on top already answered (the confirm that asks
  // before a press throws away the reader's typed text) is not also a close.
  if (e.defaultPrevented) return;
  if (state.reader) { dismissReader(); return; }
});

// ── "Another Curator is running over this same folder" ──────────────────
//
// THE REPORT. The maintainer ran the repo checkout (`npm start`, port 3333)
// and the packaged Mac app at the same time, both pointed at ONE domains
// folder. One ingest failed outright and the next took close to an hour, and
// nothing in either window said the two were sharing a folder. Until
// desktop/lib/port.js started picking an ephemeral port, a port collision had
// been preventing this BY ACCIDENT; that file's own docblock calls the change
// "a REDUCTION in protection" and asks for a deliberate replacement. This is
// the user-facing half of it (src/brain/instance-probe.js is the mechanism).
//
// IT IS A BANNER, NOT A REFUSAL — the maintainer's explicit choice. Running
// both is legitimate while both installs exist; what was missing was knowing.
//
// SHELL-LEVEL, not a view's. It must survive navigate(), so it is written
// into #main ABOVE #view-root rather than through setMain(), whose target
// #view-root is replaced wholesale on every navigation.
//
// ONE FETCH PER PAGE LOAD, from boot(). Deliberately no timer: the condition
// it reports is "you launched two apps", which does not change second by
// second, and this shell already carries two interval pollers whose cost was
// argued line by line. A checkout started AFTER the window is open is
// therefore not seen until the next reload — stated rather than glossed.
//
// WHY INLINE STYLES RATHER THAN A CLASS. Every colour here is an existing
// design token (--attention / --attention-tint / --attention-text), so the
// banner is theme-aware in both directions and scripts/test-css-tokens.js
// scans these var() references in this file exactly as it scans the views'.
// The reason it is not a rule in shell.css is ownership: this change does not
// own that stylesheet. Promoting it to a class is a clean follow-up for the
// chrome pass and changes nothing about the markup.
const INSTANCE_BANNER_ID = 'instance-banner';
const INSTANCE_BANNER_DISMISS_KEY = 'curator-next-instance-banner-dismissed-v1';
// Through shared/docs-links.js rather than typed here: a heading rename in
// docs/user-guide.md silently turns a hand-typed anchor into a link that
// lands at the top of the page, and nothing in the repo could see it. The
// resolved string is byte-identical to the literal this replaced, pinned by
// scripts/test-docs-links.js.
const INSTANCE_DOCS_URL = docsUrl('app.two-installs');

// sessionStorage, not localStorage: "dismissed for this session" is exactly
// what sessionStorage means, and a permanent dismissal would silence the
// warning for every future double-launch too. Every access is wrapped —
// private mode and a blocked storage partition both throw on ACCESS, not just
// on write, and this must never be able to stop boot().
function instanceBannerDismissed() {
  try { return sessionStorage.getItem(INSTANCE_BANNER_DISMISS_KEY) === '1'; }
  catch { return false; }   // fail towards SHOWING: the warning is the point
}

function dismissInstanceBanner() {
  try { sessionStorage.setItem(INSTANCE_BANNER_DISMISS_KEY, '1'); } catch { /* nothing to persist */ }
  const el = document.getElementById(INSTANCE_BANNER_ID);
  if (el) el.remove();
}

/**
 * Render (or remove) the banner. Pure w.r.t. the DOM it is handed a list for —
 * exported so a suite can drive it with a canned server answer rather than
 * asserting on the shape of the source that renders it.
 */
export function renderInstanceBanner(others) {
  const existing = document.getElementById(INSTANCE_BANNER_ID);
  if (existing) existing.remove();

  const list = Array.isArray(others) ? others : [];
  if (list.length === 0) return;
  if (instanceBannerDismissed()) return;

  const main = document.getElementById('main');
  const viewRoot = document.getElementById('view-root');
  if (!main || !viewRoot) return;

  // Same sentence the server writes to the log and the same sentence an
  // ingest error appends, built from the same fields — three surfaces
  // describing one situation must never word it differently.
  const who = list
    .map(o => (o && o.port ? String(o.kind) + ' on port ' + o.port : String(o.kind || 'another Curator')))
    .join(', and ');

  const wrap = document.createElement('div');
  wrap.id = INSTANCE_BANNER_ID;
  wrap.className = 'main-inner above-page';
  wrap.style.paddingBottom = '0';
  wrap.innerHTML =
    '<div role="status" style="display:flex;gap:var(--space-4);align-items:flex-start;' +
      'padding:var(--space-6) var(--space-8);border-radius:var(--radius-lg);' +
      'border:1px solid var(--attention);background:var(--attention-tint)">' +
      '<span style="color:var(--attention-text);flex:none;line-height:0;margin-top:2px">' +
        icon('alertTriangle', 14) + '</span>' +
      '<div style="flex:1;min-width:0;font:var(--type-body-sm);color:var(--text-2)">' +
        '<div style="color:var(--attention-text);font-weight:600">' +
          'Another Curator is running over this same knowledge folder (' + escapeHtml(who) + ').' +
        '</div>' +
        'Two apps writing at once can corrupt a source being added — quit one before adding a source. ' +
        '<a href="' + INSTANCE_DOCS_URL + '" target="_blank" rel="noopener" ' +
          'style="color:var(--accent-text)">Two copies of The Curator, one knowledge folder</a>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost" id="instance-banner-dismiss">Dismiss</button>' +
    '</div>';

  main.insertBefore(wrap, viewRoot);
  const btn = document.getElementById('instance-banner-dismiss');
  if (btn) btn.addEventListener('click', dismissInstanceBanner);
}

/**
 * Ask the server once. Fire-and-forget, and NEVER throws or rejects — the same
 * contract (and the same reason) as refreshSyncBadge above: boot() calls it
 * without awaiting, and a throw there would stop markBooted() and paint
 * index.html's full-page recovery panel for every user.
 */
export async function checkOtherInstances() {
  let others = [];
  try {
    const res = await fetch('/api/config/instances');
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.others)) others = data.others;
    }
  } catch {
    others = [];   // could not find out — say nothing rather than guess
  }
  try { renderInstanceBanner(others); } catch { /* shell missing/detached */ }
}

// ── Boot ───────────────────────────────────────────────────────────────

// Which view a launch opens, decided from the raw stored value and nothing
// else. Pulled out of boot() in v3.49.0 so the rule is testable by RUNNING
// it rather than by reading boot()'s source: boot() also touches theme,
// font scale, four timers, three fetches and the onboarding panel, none of
// which an offline suite can stand up, and a source regex asserting the
// presence of a line proves nothing about what that line does (this repo's
// own recorded lesson, v3.0.17).
//
// TWO rules, and the ORDER of them is the whole behaviour:
//   1. A stored view is restored — that is the feature, and it predates
//      this release.
//   2. It is restored ONLY if this build still has it. `stored` comes from
//      localStorage, which outlives the build that wrote it: a view renamed
//      or removed by an update would otherwise be handed to navigate(),
//      which would fail to find it in the registry. ALL_VIEWS, not
//      NAV_VIEWS — 'sync' and 'settings' are footer views and are perfectly
//      legitimate things to have been on when you quit.
// Anything else — never set, storage disabled, hand-edited junk, a name
// from an older build — falls to HOME_VIEW.
function pickStartView(stored) {
  return (stored && ALL_VIEWS.includes(stored)) ? stored : HOME_VIEW;
}

function boot() {
  installFetchTranslation();
  try { watchKnowledgeFolderSwitch(window); } catch (err) { console.error('[next] folder-switch watch failed', err); }
  // v4.22.0: the ONE place that notices a press that changed something (shared/changed.js).
  // OK and Not now of every warning: one listener, one reading; the page on screen draws itself when it is there.
  try { wirePutAway(); readPutAway().then((k) => { if (k) document.dispatchEvent(new CustomEvent(PUT_AWAY)); }); } catch (err) { console.error('[next] put away failed', err); }
  try { watchChanges(window); } catch (err) { console.error('[next] change watch failed', err); }
  // v4.2 — Pro mode, FIRST, before anything paints: initPro()'s synchronous
  // prologue sets <html data-pro> from its mirror, so the first frame already
  // shows the right detail; then it reconciles with the server. Not awaited,
  // for the markBooted() reason documented below (and an async function can
  // only reject, never throw here); the try/catch contains anything else.
  try { initPro(); } catch (err) { console.error('[next] Pro mode init failed', err); }
  // v4.6.0 — the desktop shell's door into Settings. The Mac/Windows update
  // dialog's "Open Settings" runs desktop/lib/menu.js settingsClickJs('updates')
  // in this page: it calls this hook, then clicks the rail's Settings button,
  // so the page lands on General with Software update in view (the
  // `updates` door, views/settings/model.js SECTION_ALIASES). A plain ⌘,
  // does not call it and lands on the tab Settings remembers.
  try { window.__curatorSettingsDoor = (id) => requestSettingsSection(id); } catch { /* a window that refuses: ⌘, still opens Settings */ }
  let savedTheme = 'dark';
  // ── FIRST LAUNCH LANDS ON DOMAINS, NOT CHAT (v3.49.0) ────────────────
  // This was 'chat'. A first launch therefore opened a composer against a
  // knowledge base the user has not created yet, with no API key saved —
  // the one screen in the app that cannot answer anything until two other
  // screens have been visited. HOME_VIEW (Domains) is the overview: the
  // domains that exist, their page and conversation counts, their
  // projects, and the buttons that create the first one. It is also where
  // the rail's logo button goes, so "home" is one place, named once.
  //
  // This is the DEFAULT ONLY. Restoring the view the user left is
  // unchanged and still wins — the line below overwrites this the moment
  // VIEW_KEY holds a view that still exists. So a returning user notices
  // nothing; only a fresh install, a cleared storage, or a stored value
  // naming a view this build no longer has (validated against ALL_VIEWS,
  // which is the whole point of that check) lands here.
  let savedView = HOME_VIEW;
  let savedFontScale = FONT_SCALE_DEFAULT;
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') savedTheme = t;
    // ONE try/catch for all three reads, unchanged: if localStorage itself
    // throws, every one of them falls to its default together, which is
    // why pickStartView takes the already-read value rather than doing its
    // own read.
    savedView = pickStartView(localStorage.getItem(VIEW_KEY));
    // normalizeFontScale absorbs null (never set), a value from an older
    // build, and anything hand-edited into storage — all three land on the
    // default rather than writing junk into a CSS custom property.
    savedFontScale = normalizeFontScale(localStorage.getItem(FONT_SCALE_KEY));
  } catch { /* private mode / disabled storage — defaults are fine */ }

  // BEFORE renderRail()/navigate(), so the first painted text is already at
  // the chosen size. Nothing textual exists at this point — #view-root and
  // #sidebar are empty and the rail has not been built — so there is no
  // frame in which the app is visible at the wrong scale.
  applyFontScale(savedFontScale);
  applyTheme(savedTheme);
  renderRail();

  // THE APP'S OWN NOTICES ARE ASKED FOR BEFORE THE FIRST VIEW (v4.19.0). They sit above the view, so one that lands after
  // it pushes the page down ~115 px under the person's hand (v4.17.1 item 5 cured this for Home only). The browser sends six requests at a time; asked after the view's own they waited behind
  // them. Asked first, they are answered before the view has anything to draw.
  //
  // Retired-model migration (2026-10-08): move this browser's remembered chat
  // pick forward if it names a retired model, and show the one-time note for
  // that and for any build pick the server moved. Fire-and-forget: async, never throws, not awaited.
  checkModelRetirement();

  // v4.1.2: a damaged settings file (never overwritten; every save to it is
  // refused) gets a persistent banner naming the file and its kept copy, with
  // Start fresh. Same fire-and-forget shape: async, never throws, not awaited.
  checkSettingsFiles();
  armSettingsFileRecheck();

  navigate(savedView);
  // v4.22.0 (B2 F10): the app reopens on the last page, so Home's number is read once even when Home is not it.
  if (state.view !== 'home') homeNumberAtStart();

  // HIGH-2 fix: cover a hard page reload landing mid-batch, not just an
  // in-app navigate-away-and-back — see the active-job watcher's own
  // comment above. Fire-and-forget; the function never throws.
  reportPossibleActiveJob();

  // Rail sync badge: one fetch at start (navigate() above has already fired
  // one, so this is really the slow safety net being armed), plus a 60s
  // refresh for a user who lingers on a single screen without navigating —
  // the same cadence src/public/app.js has used since v3.0.1-beta.5. Both
  // are fire-and-forget for the same markBooted() reason documented below.
  // The interval calls the *IfVisible wrapper (see its own comment above
  // refreshSyncRemoteBadgeIfVisible) so a hidden window skips the fetch.
  setInterval(refreshSyncBadgeIfVisible, SYNC_BADGE_REFRESH_MS);

  // The remote half of the badge — one check now, then every 10 minutes.
  // Deliberately NOT wired into navigate(): see SYNC_REMOTE_REFRESH_MS for
  // why this one is not allowed on the hot path. Fire-and-forget, and the
  // function never throws, for the markBooted() reason documented below.
  // Same *IfVisible wrapper as above, for the same reason — see the comment
  // on refreshSyncBadgeIfVisible/refreshSyncRemoteBadgeIfVisible.
  refreshSyncRemoteBadge();
  setInterval(refreshSyncRemoteBadgeIfVisible, SYNC_REMOTE_REFRESH_MS);

  // Resume promptly on wake rather than waiting out the rest of a skipped
  // interval — see armSyncBadgeWakeHandler's own comment for why an
  // immediate refresh on every wake is safe here.
  armSyncBadgeWakeHandler();
  watchFront();

  // "Another Curator is running over this same knowledge folder." ONE fetch,
  // no timer — see the section above boot() for why a poll was not added.
  // Fire-and-forget for the markBooted() reason documented below: the
  // function is async and never throws, and it is not awaited.
  checkOtherInstances();

  // First-run guidance (ARCHITECTURE.md R7). Same fire-and-forget shape as
  // the line above, and for a much sharper reason: markBooted() runs
  // IMMEDIATELY after boot() returns, and index.html's <head> guard treats
  // an unset window.__curatorBooted at DOMContentLoaded as proof this
  // module died — it then paints a full-page blank-page recovery panel to
  // EVERY user. So this call must never be able to stop markBooted() from
  // running.
  //
  // Three independent reasons it cannot, none of which relies on the
  // others being remembered:
  //   1. It is NOT awaited, and boot() is NOT async. An `await` here would
  //      require making boot() async, which changes when markBooted() runs
  //      relative to the rest of startup.
  //   2. initSetup() is declared `async`, so its body — including
  //      its synchronous prologue — can only ever produce a rejected
  //      promise, never a synchronous throw at this call site. (An
  //      unhandled rejection arriving later is harmless: __curatorBooted is
  //      already true by then, so the head guard logs it and moves on.)
  //   3. This try/catch, which contains anything the first two miss.
  // scripts/test-setup-panel-model.js §12 pins reasons 1 and 3 mechanically.
  //
  // ── ONE first-load surface, since v3.41.0 ────────────────────────────
  // This was a two-link CHAIN: the v3.9.0 cutover notice ran first and the
  // guidance check only ran when the notice had NOT been shown, because the
  // two bars must never share the screen. The notice existed to tell a
  // pre-cutover user that "/" had changed and that the old interface was
  // still at "/old"; v3.41.0 deleted that interface, so a bar whose only
  // action is a link to it can no longer tell the truth, and the module is
  // gone with it. The mutual-exclusion machinery goes with it too — there
  // is nothing left to be mutually exclusive WITH.
  //
  // The Setup release: the same shape for initSetup() — not awaited, boot()
  // not async, a one-line try/catch at the call site
  // (scripts/test-setup-panel-model.js §12 pins it).
  onSetupOverview(() => paintRailSetup());
  try { initSetup(); } catch (err) { console.error('[next] setup check failed', err); }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { boot(); markBooted(); });
} else {
  boot();
  markBooted();
}

// ── Boot sentinel (M2 fix) ───────────────────────────────────────────────
// index.html's inline <head> boot guard (ported from src/public/index.html
// — see it for the full rationale) treats "window.__curatorBooted is still
// false at DOMContentLoaded" as proof this module never finished
// evaluating — a syntax error in any views/*.js, or a missing file in the
// import cycle at the bottom of this file, throws before a single line of
// UI renders, and previously left the whole page (rail, sidebar, main —
// EVERY element in #app-shell) at zero bytes with no visible text and no
// recovery path. Reproduced by appending a syntax error to views/settings.js
// and serving it.
//
// Deliberately set AFTER boot(), not as an unconditional last statement —
// unlike the shipping app's index.html (which has no comparable
// readyState branch), this file's `if (document.readyState === 'loading')`
// branch defers boot() to a later event. In every real browser this branch
// is dead (a deferred module script, which this is, only ever runs once
// parsing has finished, so readyState can never observe 'loading' here) —
// kept anyway as defensive symmetry so the sentinel is correctly ordered
// AFTER boot() regardless. A throwing boot() (e.g. applyTheme/renderRail
// touching a missing element — genuinely fatal, unlike a single view's
// onEnter, which navigate() already contains above) still prevents
// markBooted() from running, which is exactly the "module did not finish"
// signal the head guard is watching for.
function markBooted() {
  window.__curatorBooted = true;
}
