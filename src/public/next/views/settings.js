// View: Settings — "configuration". Too much configuration for a modal,
// so this is a real view with its own sub-navigation in the sidebar.
//
// Five sections (design spec, screen 8): General, Providers & keys, MCP
// bridge, Health & scan limits, Knowledge base. Each is a landable
// destination (own sidebar row + its own main-column render), not a
// scroll-soup — only the active section's content is in the DOM.
//
// Backend used (all pre-existing — see src/routes/config.js, mcp.js,
// diagnostics.js, health.js):
//   GET/POST /api/config/api-keys (+/disconnect, +/active)
//   GET      /api/config                       (domains path)
//   GET/POST /api/config/default-domain         (MCP default write domain)
//   POST     /api/config/pick-folder            (native folder picker)
//   GET/POST /api/health/ai-settings            (scan cost ceilings)
//   GET      /api/mcp/config
//   POST     /api/mcp/self-test /reveal-config
//   GET      /api/diagnostics/quick
//   POST     /api/diagnostics/live              (cost-gated — see below)
//   GET      /api/version
//
// Honesty notes (see the task brief this view was built against):
//   - The tab AI model & keys is a file of its own (views/settings/ai-tab.js,
//     v4.24.0): this file hands it its state, its painters and the write gate.
//   - The live AI connectivity check costs a fraction of a cent
//     (see src/brain/diagnostics.js runLiveApiCheck — one ~16-token call).
//     It is never fired on click alone: clicking shows an inline cost
//     confirmation ("$0.0001 · one tiny API call") and only THAT second,
//     explicit click reaches the network. This mirrors the shipping app's
//     System Check gate, which is the product's trust mechanism — see
//     CLAUDE.md "The cost rule is a hard requirement."
//   - Updates. This was previously check-only: the banner told the user to
//     go and install it from "the shipping app's Settings tab" instead.
//     That was correct while /next was a PREVIEW shell sitting beside the
//     real app. Cutover made it false and user-hostile — /next IS the app
//     now, and the interface it pointed at is only reachable at /old, so
//     the honest reading of the old copy was "you cannot update from here".
//     The flow is now wired end to end against the SAME routes the shipping
//     frontend uses (GET /api/config/update-check + GET /api/version, then
//     POST /api/config/update -> POST /api/restart -> poll GET /api/health
//     -> reload), with the destructive step behind the shared confirm
//     dialog. Only the presentation is new; the contract is not.
//     The three shapes the shipping flow handles and this one must not
//     drop: `restartRequired` (files on disk are newer than the running
//     process — offer a restart, do not re-pull), `partial: true` (git
//     succeeded, npm install did not — surface `warning` and restart
//     anyway), and a plain failure. Plus one the shipping flow does NOT
//     handle and this one does: the route computes `updateAvailable` as
//     `latest !== current || commitsDiffer`, so a LOCAL version AHEAD of
//     the published one (a release committed but not yet pushed — the
//     maintainer's own state) reported "Update available: v3.9.0 -> v3.8.0"
//     and a button that would roll the checkout BACKWARDS. classifyUpdate()
//     below detects that and says so instead.
//
// The icon set this view needs lives in app.js's shared ICON_BODY — see
// icon() below — there is no view-local icon table. Two of this view's
// glyphs (lock, check, sparkles→star) are visually distinct from domains.js's
// versions of the "same" icon (different proportions/composition), so they
// were promoted under distinct names (lockAlt, checkAlt, star) rather than
// merged — see the merge-rule note on app.js's ICON_BODY.
//
// MEDIUM-3 fix (re-audit, second round): this view used to guard every
// async continuation with a hand-rolled `let mounted = false` boolean
// instead of the mount-token primitive chat.js/domains.js/sync.js use
// (isCurrentMount). A boolean can only say "is SOME mount of this view
// still current" — it can't distinguish "still mounted" from "REmounted"
// (leave Settings and come back is a fresh onEnter with a NEW token, but
// `mounted` just flips false-then-true-again, indistinguishable from never
// having left). Migrated to the same token discipline as the other three
// views. `state` here is REASSIGNED WHOLESALE on every onEnter
// (`state = freshState()`), same as sync.js — so every busy-flag reset
// below is GATED on isCurrentMount(token), never unconditional: a fresh
// mount already starts clean via freshState() regardless, and an ungated
// reset from a stale mount would instead reach through the `state` closure
// variable into whatever the CURRENT mount's state object is and wrongly
// clear ITS OWN genuinely-in-flight busy flag. (This is the opposite
// gating choice from domains.js's busyKey/H2 — that `state` object is a
// single persistent instance that never gets reassigned, so IT needs an
// unconditional reset or a busy flag can get stuck forever across mounts.
// Two different state-lifetime designs need two different gating rules;
// applying one file's rule to the other file is exactly the mistake this
// migration corrected mid-session — see sync.js's matching comment.)
//
// Cross-view write gate (this session's task): unlike sync.js's four
// actions, NONE of the mutations in this file are guarded by the backend's
// write-registry (`hasActiveWrites()` / `guardConcurrent()`, src/routes/
// sync.js + health.js) — grepping src/routes/config.js confirms the only
// route there wrapped in it is POST /api/config/update (git reset --hard +
// npm install against the live app, which this shell deliberately never
// wires — see the honesty note above), not any of api-keys / api-keys/
// disconnect / api-keys/active / default-domain / pick-folder / ai-settings.
// So gating here is NOT mirroring an existing backend refusal the way
// sync.js's gate does — it is the ONLY protection against two real
// correctness risks, both traced to actual per-call (never cached) reads
// elsewhere in the backend:
//   - "Choose folder" (Knowledge base) calls POST /api/config/pick-folder,
//     which calls setDomainsDir() IMMEDIATELY on selection (src/routes/
//     config.js). Per CLAUDE.md's paths.js invariant, every write resolves
//     getDomainsDir() FRESH, per call, specifically so it can never go
//     stale mid-process — which means changing it while an ingest/health/
//     sync write is between LLM calls or between page writes sends that
//     write's REMAINING work to a different folder than where it started,
//     silently scattering one source's pages across two knowledge bases.
//   - Provider key actions (Save/Disconnect/Set active — Providers & keys)
//     mutate .curator-config.json, and getProviderInfo() (src/brain/
//     llm.js) is called fresh on EVERY LLM call, not cached — confirmed by
//     reading it directly. Disconnecting the active provider's key, or
//     switching providers, between two calls of the SAME in-flight
//     multi-phase ingest can throw an auth error partway through, or
//     silently finish that ingest's remaining pages on a different model
//     than it started with.
// Both are gated on isAnyWriteBusy() (global, not one domain) for the same
// reason sync.js's gate is: neither action is domain-scoped, so a write on
// ANY domain is a real conflict. Not gated, and why: "Replace"/"Cancel"
// (open/close the key-input row — no network call), the default-domain
// picker (only changes the MCP server's OWN fallback for FUTURE tool
// calls missing a domain — never touches an in-flight app-initiated
// write), AI Health scan-limit Save (changes future scan cost ceilings,
// not anything currently running), MCP self-test / view-config /
// copy-snippet (read-only, or a self-contained short-lived test process),
// "Verify AI connection" / "Run system check" (read-only), "Check for
// updates" (read-only — see the honesty note above), the theme toggle
// (pure client-side UI state), and "Copy" path (clipboard only).
//
// FAIL-OPEN, not fail-closed: crossWriteBusy() below is wrapped in
// try/catch so a problem reading gate state leaves every control ENABLED
// rather than permanently disabled — there is no backend 409 acting as a
// second safety net here (see above), but a live-but-unprotected control
// the user can still retry is a far smaller failure than a Settings
// section that's silently unusable forever with no way out but a reload.
//
// Owns views/settings.css.

import { renderFoldRow, renderFoldRows } from '../shared/section.js';
import {
  registerView, setSidebar, setMain, escapeHtml, icon, isCurrentMount, reportAsyncMountFailure, reportAsyncActionFailure, isAnyWriteBusy, getDomainWriteLabel, onWriteGateChange, preserveMainScroll, resetMainScroll, currentFontScale, fontScaleOptions, setFontScale, consumeSettingsSection, refreshSyncBadge, onKeptDataDrop, navigate, openReader, closeReader, isCurrentReader,
} from '../app.js';
import { aiTab } from './settings/ai-tab.js';
import { readAskModel } from '../shared/ask-model.js';

import { button as kitButton } from '../shared/button.js';
import { row as kitRow } from '../shared/row.js';
// ── SETTINGS › TRASH (v3.76.0) ────────────────────────────────────────────
// The words, the one typed-confirmation predicate and the outcome sentences,
// in a DOM-free module so scripts/test-trash-restore.js imports the real
// builders; this file owns the state, the three requests and the listeners.
import {
  trashSectionHtml, trashPathsHtml, trashDeleteConfirmMatches, trashDeleteBody, trashRestorePlan,
  trashRestoreBody, trashRestoreOutcomeText, trashDeleteOutcomeText,
} from './trash-list.js';
import { renderListboxHtml, mountListbox, closeAllListboxes, isListboxOpen } from '../shared/listbox.js';
// v4.17.0 (owner A8): Settings opens Setup only where a door still asks for
// the retired Agents tab (`mcp`, `agents`) — Setup.
// NOTE: this view's teardown must NOT close the panel (a shell-level layer).
import { openSetupAt } from './setup/wire.js';
// The in-design replacement for window.confirm — see shared/confirm.js's
// header for why it takes the ACTION rather than returning a DECISION.
// Closed unconditionally by this view's teardown.
import { confirmThen, closeConfirmIfOpen } from '../shared/confirm.js';
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
import { renderRunsOn, aiActionDisabledAttrs } from '../shared/ai-run.js';
// The ONE text system in /next (shared/text.js). This view was the largest
// carrier of the defect renderViewHeader removes: ~3,620 characters of static
// prose, a paragraph of it directly under the <h1> of four of the five
// sections. The header component has no parameter that can put it back.
// `renderReadout` was ALSO imported here, for the tool map's two session
// readings; v3.65.0 moved those into the monitor below, so this file takes the
// header alone. The readout keeps its name, its contract and its nine other
// call sites — the monitor emits its own line rather than re-laying-out one,
// because `.tx-readout` is a COLUMN (label above value) and no stylesheet but
// shared/text.css may declare a `.tx-` rule to turn it into a row.
import { renderStatus, renderDescription } from '../shared/text.js';
// Plain-language errors (v3.99.2): a failure reads as a sentence, with its
// technical detail on a visible, muted line below it (shared/net.js).
import { plainError, errorDetailOf, errorDetailHtml, errorFromResponse, renderUserError, rememberErrorDetail } from '../shared/net.js';
// v3.87.1: "Waiting for Finder…" is a Mac word; other platforms say "folder picker".
import { browserPlatform } from '../shared/platform.js';
// G5 (v3.71.0, COPY.md §3): `general` was the one section with no entry in
// SECTION_INFO — Settings is where setup starts, and nothing said "begin in
// Providers & keys". Adds exactly that one entry; every other section keeps
// its own hand-written prose (P4 owns only SECTION_INFO.general).
import { explainerMark } from '../shared/explainer.js';
// ── THE SIDEBAR, AND IT IS THE DOMAINS SIDEBAR ───────────────────────────
// Settings had the app's third answer to "a title, some actions, and a list
// you select from": rows 48.8px tall against Domains' 63.8, no action in the
// head at all (Updates sat in the FOOTER, beside the version string), and a
// selection drawn as a 2px violet `::before` bar that nothing else in the app
// used. The maintainer's words: *"the same goes for the Settings sidebar:
// follow the Domains pattern — use the Updates button, put it on top in the
// same design as Domains ... we don't need this line, it is a completely other
// design which got in during development."*
//
// `alias: 'settings'` keeps `settings-nav-list` / `settings-nav-row` /
// `row-label` / `row-hint` on the SAME elements, because this file's own click
// binder (`wireGlobalListeners`) and four suites address them by name.

// ── THE DEPTH BAR'S IDENTITY TONE (v3.66.0) ───────────────────────────────
// The Vault folder's per-domain page bars take each domain's OWN colour, from
// the same palette and the same mapping as the identity dot beside them
// (design rule 5) — `depthIdentitySlotClass(slot)` and `identitySlotClass(slot)`
// both take the domain's RECORDED slot (v3.76.0), so there is no second
// mapping to drift.

// ── THE MONITOR, for every LIVE-STATE reading on this screen ─────────────
// The bridge's connection strip, its stale-bridge warning, the self-test
// outcome and the two session readings were four hand-built treatments of one
// idea — *"these cards show specific data, the data that is changing ... it's
// really hard to understand that this is like a monitor into the specific data
// and changing state ... we are looking for a unified design AND a
// distinguished design."* views/sync.js's status card was a fifth, and was a
// near-byte copy of the first. One component now, and `views/sync.js` makes
// the same call shape.

// v4.17.0: the Pro switch is the rail's alone (one control per action).
// ── THE PAGE ON THE KIT (v4.6.0, phase 5 release 1, CONTRACT-settings-v460) ──
// One object page with five tabs and no sidebar (P5-D1). What the page SAYS is
// views/settings/model.js; its markup is views/settings/page.js (kit parts
// only). This file gathers state into them and hosts today's blocks inside
// the tabs, Simple and Pro composed per the proposal's table (a).
import {
  SETTINGS_TABS_ID, landingTab, settingsTabItems, settingsStatusSentence, folderSentence, checksSimpleShows, installFactsLine, checkChipKind, updateStateLine,
} from './settings/model.js';
import { renderSettingsHeader, renderTabPanel, checksTableHtml, markWith } from './settings/page.js';
import { wireTabs, segmented } from '../shared/tabs.js';
import { statusChip, marker } from '../shared/status.js';

import { copyPress } from '../shared/copy.js';

// P5-D10: the typical-article price is Domain › Add's own words and constant,
// and Chat's range is Chat's own function over the same pricer formula.


import { withDatedPrices } from '../shared/answer-price.js';
// (v3.71.1: no direct docs-links import any more — every "Read more" on this
// screen is the guide card inside an explainer, keyed in shared/explainers.js.)
// The ONE age vocabulary and the ONE freshness scale (shared/age.js +
// shared/freshness.css). The tool map paints a dot and a WORD beside it, and
// the reason both come from here rather than from a table of this view's own
// is written at the top of age.js: a second threshold table is how a mark
// comes to say "today" while the words next to it say "1 week ago".
import { formatAge } from '../shared/age.js';

// The design system's own progress component. REUSED rather than replaced by a
// new linear bar: it refuses to fill a phase that reports nothing, it carries
// the liveness cue during a long download, and its reduced-motion behaviour is
// already the deliberate one (rotation dropped, a 2.6s breath substituted).
// See renderInAppUpdate() for the full argument.
import { progressRingHtml } from '../shared/progress-ring.js';
// Constellation (CN-10): General's "Map beside Ask" section, this computer only.
import { mapSettingBodyHtml, wireMapSetting } from './settings/map-setting.js';
// The update's phase vocabulary, ring mapping and byte formatting. Shared with
// `views/update-window.js` — the small window the menu-bar update path opens —
// so the two surfaces cannot word one operation differently. See that module's
// header for why it exists at all.
import {
  UPDATE_RING_STAGES, UPDATE_PHASE_COPY, UPDATE_PHASE_COPY_WIN32,
  updateRingPosition, updateProgressSublabel,
} from '../shared/update-phases.js';

/**
 * The sidebar's rows, IN ORDER — and the order is the whole content of this
 * array, so it is worth saying what it is ordered BY.
 *
 * ── REORDERED v3.49.0, on a power user's report ──────────────────────────
 * It ran General → Providers → MCP → Health → Knowledge base, which was the
 * order the sections happened to be built in. The complaint was that
 * Software update — the one thing a user comes back to Settings for again
 * and again — sat at the bottom of the screen. The rule now is HOW OFTEN a
 * person returns to it, with the two that are "set once and forget" last:
 *
 *   General          — the app itself, and Software update is its FIRST
 *                      block (see renderGeneral, which says why).
 *   Providers & keys — the AI, and the bill. Changed whenever a key or a
 *                      model changes.
 *   Knowledge base   — where the wiki lives. Read often when something looks
 *                      missing; moved UP from last for that reason.
 *   MCP bridge       — set up once per client, then left alone.
 *   Health & scan limits — cost ceilings, touched only when a scan refuses.
 *
 * THERE IS NO "Software update" ROW, and that is deliberate rather than an
 * omission: it is a multi-state panel with progress, errors, a restart and
 * its own recovery disclosure, it shares `state.version` and the install-mode
 * capability with the rest of General, and the sidebar footer's "Updates"
 * button already lands on it. Giving it a row would split General for a
 * panel that is already the first thing General shows.
 *
 * `freshState()` and onEnter's prefetch both read `SETTINGS_SECTIONS[0][0]`,
 * so the landing section follows this array and cannot drift from it —
 * pinned by scripts/test-next-settings-default-section.js.
 */
// v4.6.0 (P5-D1): the FIVE TABS of the one object page. The ids are the old
// section ids (every door in the app speaks them); the labels are
// views/settings/model.js SETTINGS_TABS (scripts/test-settings-page.js holds
// the two equal). `health` is no longer a place: Health & scan limits is AI
// model & keys › Spending limits (P5-D2), and the id still resolves there
// (model.js SECTION_ALIASES). A literal, because two suites cut it out of this
// file and execute it.
const SETTINGS_SECTIONS = [
  ['general',   'General',          'Updates, appearance, Pro, system check'],
  ['providers', 'AI model & keys',  'Keys, your AI model, what it costs'],
  ['storage',   'Knowledge folder', 'Where your domains live, GitHub token'],
  // v3.76.0: last, because it is the least often visited — a place you go
  // to after a delete, not a setting. See views/trash-list.js.
  ['trash',     'Trash',            'Deleted domains, projects, handoffs'],
];

const SECTION_TITLES = Object.fromEntries(SETTINGS_SECTIONS.map(([id, label]) => [id, label]));


// ── Updates: the decision, as pure functions ─────────────────────────────
// DOM-free and fetch-free on purpose, so scripts/test-next-confirm-dialog.js
// can execute them directly rather than asserting on the shape of the
// source that renders them.

/**
 * Compare two dotted version strings. Returns >0 if a is newer than b, <0
 * if older, 0 if equal OR UNCOMPARABLE.
 *
 * "Uncomparable collapses to 0" is the fail-safe direction, and it is the
 * whole reason this is not a one-liner: the only caller uses a positive
 * result to SUPPRESS the update button. Guessing "local is newer" from a
 * string it could not actually parse would hide a real, wanted update
 * behind a reassuring message. Guessing 0 merely falls through to the
 * route's own updateAvailable verdict, which is the pre-existing
 * behaviour.
 *
 * Only the numeric core is compared. A pre-release suffix (the retired
 * `3.0.1-beta.27` line) makes the cores equal and therefore returns 0 —
 * deliberately, per the paragraph above.
 */
function compareSemver(a, b) {
  const parse = (v) => {
    if (typeof v !== 'string') return null;
    const core = v.trim().split('-')[0].split('+')[0];
    const parts = core.split('.');
    if (parts.length === 0 || parts.length > 4) return null;
    const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
    return nums.some(Number.isNaN) ? null : nums;
  };
  const av = parse(a), bv = parse(b);
  if (!av || !bv) return 0;
  const len = Math.max(av.length, bv.length);
  for (let i = 0; i < len; i++) {
    const x = av[i] || 0, y = bv[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

/**
 * Turn the two read-only endpoints' payloads into exactly one thing to say.
 *
 *   check       GET /api/config/update-check  | { error } | null
 *   versionInfo GET /api/version              | null (non-critical; the
 *               shipping flow also treats a failed version read as absent)
 *
 * Order is load-bearing:
 *   1. error            — the check itself failed; nothing else is known.
 *   2. restart-required — files on disk are already newer than the running
 *                         process. Pulling AGAIN is not the fix; restarting
 *                         is. Same precedence the shipping app uses.
 *   3. local-ahead      — see this file's header. The route reports
 *                         updateAvailable for ANY version difference, in
 *                         either direction.
 *   4. current / available.
 */
function classifyUpdate(check, versionInfo) {
  if (!check) return { kind: 'idle' };
  if (check.error) return { kind: 'error', message: String(check.error), style: updateStyleOf(check) };

  if (versionInfo && versionInfo.restartRequired) {
    return { kind: 'restart-required', running: versionInfo.version, onDisk: versionInfo.onDiskVersion,
      style: updateStyleOf(check) };
  }

  // THE FORK. `download-installer` cannot reuse the arm below, and not for
  // cosmetic reasons: that arm's "available" verdict ends in a button that
  // POSTs /api/config/update, which a packaged build answers 501 to. Its
  // "local-ahead" copy tells the reader to push their unpushed work, which is
  // nonsense to someone who installed a DMG. Same question, different app.
  if (updateStyleOf(check) === 'download-installer') return classifyInstallerUpdate(check);

  const cmp = compareSemver(check.current, check.latest);
  if (cmp > 0) {
    return { kind: 'local-ahead', current: check.current, latest: check.latest, style: 'git-pull' };
  }
  if (!check.updateAvailable) {
    return { kind: 'current', current: check.current, style: 'git-pull' };
  }
  return {
    kind: 'available',
    style: 'git-pull',
    current: check.current,
    latest: check.latest,
    localCommit: check.localCommit || null,
    remoteCommit: check.remoteCommit || null,
    // false when the versions match and only the commits differ — the label
    // has to read "v3.9.0 (abc → def)", not "v3.9.0 → v3.9.0".
    versionsDiffer: cmp < 0,
  };
}

/**
 * Which update mechanism a payload describes.
 *
 * ABSENT MEANS `git-pull`, deliberately. The repo arm of
 * `GET /api/config/update-check` is byte-identical to what it has always
 * returned — no field was added to it — so a missing `updateStyle` is the
 * normal, unchanged, overwhelmingly common case rather than an unknown. The
 * install's real capability is separately observable on `GET /api/version`
 * (`capabilities.updateStyle`); this function reads only what the CHECK said,
 * so the verdict describes the payload in hand and can never disagree with it.
 */
function updateStyleOf(check) {
  return (check && check.updateStyle === 'download-installer') ? 'download-installer' : 'git-pull';
}

/**
 * The `download-installer` verdicts. FOUR outcomes, and none of them shares
 * wording with another — this repo's rule that a fact and its ABSENCE are
 * never the same value:
 *
 *   no-release        nothing installable has been published yet
 *   unknown-version   a build exists; its version cannot be compared with ours
 *   local-ahead       we are newer than anything published
 *   current           we are on the newest installable build
 *   available         a newer installable build exists — here is its page
 *
 * The server has already decided all of this (it is the only side that can:
 * it read the release list). This function does NOT recompute the comparison
 * from `current`/`latest`, because a second, independent verdict on the client
 * is how a UI comes to contradict its own API. The git arm above recomputes
 * because it historically had to — the route used to get local-ahead wrong.
 */
function classifyInstallerUpdate(check) {
  const base = {
    style: 'download-installer',
    current: check.current,
    latest: check.latest || null,
    releaseUrl: typeof check.releaseUrl === 'string' ? check.releaseUrl : null,
    releasesPageUrl: typeof check.releasesPageUrl === 'string' ? check.releasesPageUrl : null,
    releaseName: typeof check.releaseName === 'string' ? check.releaseName : null,
    prerelease: check.prerelease === true,
  };
  if (check.noInstallableRelease) return { ...base, kind: 'no-release' };
  if (check.comparable === false) return { ...base, kind: 'unknown-version' };
  if (check.localAhead) return { ...base, kind: 'local-ahead' };
  if (!check.updateAvailable) return { ...base, kind: 'current' };
  return { ...base, kind: 'available' };
}

// ── The in-app updater: the decisions, as pure functions ─────────────────
// DOM-free and fetch-free for the same reason classifyUpdate() above is —
// scripts/test-update-in-app.js executes these directly rather than asserting
// on the shape of the markup that renders them.
//
// ── WHAT THE UPDATER IS AND WHY THIS EXISTS ──────────────────────────────
// A packaged install used to be told an update exists and handed a link to
// the download page; the maintainer did that by hand once and called it
// "terrible". The engine that downloads, verifies, stages, swaps and
// relaunches lives in the desktop shell; `POST /api/config/update` streams its
// progress and `POST /api/config/update/apply` finishes the job. This half
// turns that stream into something a person can read.

/** The five phases, the ring's segment names, the per-phase sentences, the
 *  ring-position mapping and the byte formatting all MOVED to
 *  `shared/update-phases.js` in v3.41.0, and are imported at the top of this
 *  file. They were moved rather than copied because the menu-bar updater
 *  window now draws the same ring from the same job record: a second copy of
 *  this vocabulary is the two-surfaces drift v3.36.0 is a whole release about.
 *  `updatesAreBusy` below stays here — it reads this view's own state. */

/**
 * Is the Software-update block busy enough that "Check for updates" must be
 * disabled?
 *
 * A pure function of the two states rather than an expression inside
 * `renderGeneral`, so it can be driven directly — an expression buried in a
 * 100-line render function is only reachable by rendering the whole section,
 * which is how a call site comes to be untested. Found by mutation: replacing
 * the in-app half with `false` was invisible until this existed.
 *
 * The in-app half matters for the same reason the git half does: re-checking
 * mid-install races the very process being replaced, and a fresh verdict drawn
 * over a live progress ring is a UI contradicting itself. `staged` and
 * `install-failed` are deliberately NOT busy — both are resting states where
 * re-checking is a reasonable thing to want.
 */
function updatesAreBusy(s, inApp) {
  const st = s || {};
  const gitBusy = !!st.updateChecking || st.updatePhase === 'applying' || st.updatePhase === 'restarting';
  const appBusy = !!inApp && (inApp.phase === 'streaming' || inApp.phase === 'relaunching');
  return gitBusy || appBusy;
}


// ── Model lifecycle: the decision, as pure functions ─────────────────────
// DOM-free and fetch-free for the same reason classifyUpdate() above is —
// scripts/test-next-model-fallback.js executes these directly rather than
// asserting on the shape of the markup that renders them.
//
// WHY THIS EXISTS AT ALL. `GET /api/config/api-keys` returns
// `fallback: getFallbackStatus()` (src/routes/config.js) and
// `activeModel: getProviderInfo()?.model`. Until this was written, /next
// read NEITHER — `grep -rn "\.fallback\b" src/public/next/` returned zero
// hits — which is this project's named dead-data shape: a backend field
// computed, returned, and read by nobody.
//
// It is not cosmetic. The v2.4.0 model-lifecycle safety net exists because
// providers RETIRE models: when the pinned default 404s, llm.js walks
// FALLBACK_CHAINS onto the next live model and keeps working. That is a
// silent change to what the user is BILLED. v3.0.15 added the cost
// comparison precisely because every Gemini rung costs more than the
// default (2.5x input / 3.75x output on the first rung), and v3.6.0 found
// four of five Anthropic rungs dead — silently landing users on Sonnet at
// 3x Haiku's price, the exact inverse of the chain's documented promise to
// reach the cheapest still-working model. Without a surface, the user is
// billed more and sees nothing, anywhere.


// ── Module state ─────────────────────────────────────────────────────────
// One object, reset on every onEnter so a second visit never leaks stale
// in-flight state (e.g. a confirm panel left open) from a prior visit.
function freshState() {
  return {
    section: SETTINGS_SECTIONS[0][0], // the default IS whichever section is drawn first
    // (v4.6.0 final round: the one-shot `sectionJustChanged` reveal flag is
    // gone. A tab panel swaps in place, as the Domain page's do, and arriving
    // at Settings is the shell's cross-fade (app.js crossFadeMount, v4.5.1):
    // nothing in this view animates its own content.)

    // General
    version: null,          // { version, onDiskVersion, restartRequired }
    updateCheck: null,      // { current, latest, localCommit, remoteCommit, updateAvailable } | { error }
    updateChecking: false,
    // The apply half of the Updates flow. `updatePhase` is one of
    // 'idle' | 'applying' | 'restarting' | 'done' | 'failed'; it is
    // SEPARATE from updateChecking so a re-check can never silently wipe an
    // in-flight install's progress off the screen.
    updatePhase: 'idle',
    updateResult: null,     // POST /api/config/update body ({ from, to, partial?, warning? })
    updateError: null,      // string — apply/restart failure, rendered inline
    updateRestartHint: false, // the poll gave up; tell the user how to finish by hand
    quick: null,            // { checks, summary } | { error }
    quickLoading: false,
    liveConfirmOpen: false,
    live: null,             // result of /api/diagnostics/live | null
    liveLoading: false,

    // ── "Test this key" (v3.15.0, OpenRouter only) ────────────────────────
    // Which provider's key check is in flight, or null. Separate from
    // `keysBusy` on purpose: keysBusy gates the MUTATING controls (save,
    // disconnect, set-active) and a read-only key check must not disable
    // them, nor be disabled by the cross-view write gate. Nothing is written
    // by this request — not to config, not to the wiki — so there is nothing
    // for a concurrent ingest to be protected from.
    keyTestBusy: null,
    // The last verdict, keyed by provider: { <provider>: <route payload> }.
    // Held per provider rather than as one shared object so a result under
    // one provider cannot be read as belonging to another — the same reason
    // modelPickError is a map. Cleared on mount with the rest of state, so a
    // verdict never outlives the key it was about across a navigate-away.
    keyTest: {},
    keys: null,             // GET /api/config/api-keys response
    keysError: null,        // the section FAILED TO LOAD — renderProviders shows this INSTEAD of the list (state.keys is also null in this case, so there's nothing to show anyway)
    keysActionError: null,  // a save/disconnect/set-active ACTION failed — rendered INLINE, list stays visible (found live while verifying MEDIUM-1: reusing keysError here hid the entire provider list — including the Cancel button — behind a bare error message the instant a save failed)
    // The last save SUCCEEDED but the Active row did not move — the
    // classifyActivationOutcome() verdict, or null. Deliberately NOT reusing
    // keysActionError: this is not a failure, and rendering it in the danger
    // style would tell a user whose key saved fine that something broke.
    // Cleared at the START of every key action, so a notice can never outlive
    // the save it explains — and reset with the rest of state on every
    // onEnter, so it cannot survive a navigate-away either.
    keysActivationNotice: null,
    replacing: null,        // provider id currently showing an input row
    // MEDIUM-2 fix (this session): this field used to be declared and never
    // read or written — the input row rendered with no `value=` attribute
    // and nothing wrote keystrokes back into state, so it worked by
    // accident ONLY as long as nothing else ever re-rendered Settings while
    // a row was open. Subscribing this view to onWriteGateChange (below)
    // broke that: any write starting/finishing anywhere in the app now
    // re-renders Settings, and a bare re-render rebuilds the input from
    // this (previously always-empty) field — silently wiping a typed-but-
    // unsaved key. Reproduced live: paste a key mid-batch-ingest, watch it
    // vanish the instant the batch's gate event fires, cursor still in the
    // field. Fixed by making the field genuinely state-backed — see the
    // `input` listener + live `.value` restore in wireProviderListeners()
    // below, and the `focusReplaceInput`-adjacent restore on every render —
    // mirroring the pattern views/sync.js already uses for its own PAT
    // field (state.setupForm.token, never a `value=` HTML attribute).
    // Holds the value for WHICHEVER provider `state.replacing` currently
    // names — only one replace row can be open at a time, so one flat
    // field (not one per provider) is enough; it is reset to '' every time
    // a replace row opens (for a fresh provider or a re-open of the same
    // one) and every time it closes (Cancel, or a successful Save), so a
    // typed-but-unsaved secret never lingers in state longer than the
    // interaction that produced it, and never leaks a stale value across
    // providers if the user replaces one key then another. Never persisted
    // beyond this in-memory field — no localStorage/sessionStorage/URL.
    replaceValue: '',
    keysBusy: null,         // provider id currently mid-request (disables its row)


    // The agents' default domain for writes (General, v4.17.0).
    defaultDomainInfo: null, // { defaultDomain, domains }
    defaultDomainSaving: false,
    defaultDomainError: null,


    // Health & scan limits
    aiHealth: null,          // { costCeilingTokens, semanticDupeMaxPairs }
    checksOpen: false,
    aiHealthError: null,     // section FAILED TO LOAD — renderHealthLimits shows this INSTEAD of the form
    aiHealthSaving: false,
    scanLimitsValidationError: null, // client-side "fix your input" error — rendered INSIDE the (still-visible) form; deliberately a separate field from aiHealthError, which replaces the whole form

    // Knowledge base
    // NOTE: `config` is shared with General — GET /api/config carries the
    // domains path AND `backgroundMode`/`backgroundModes`. One endpoint, one
    // cache, so the two sections cannot render different values for it.
    config: null,            // { domainsPath, domainsPathSource, backgroundMode, backgroundModes }
    configError: null,
    // Knowledge base → Vault folder → "Domains in this folder" (v3.66.0).
    // GET /api/domains/stats, in listDomains() order — which IS the install's
    // domain index the identity dot keys on. Rides loadConfig.
    vaultDomains: null,      // [{slug, displayName, pageCount, index}]
    vaultDomainsError: null,
    pickingFolder: false,
    pathCopyFeedback: null,
    // v3.87.1: a folder picker that could not open or did not finish. Shown
    // INLINE under the path row, with the typed-path fallback, instead of
    // replacing the whole block through `configError`.
    folderPickError: null,
    folderPickReason: null,
    // The Windows app: what a folder route said about a folder it ACCEPTED
    // (`warnings[].message`, e.g. a long path). Shown under the path, never
    // instead of it; cleared by the next pick or typed path.
    folderWarning: null,
    typedFolderValue: '',
    typedFolderError: null,
    typedFolderBusy: false,

    // General → Menu bar. Kept apart from `configError` on purpose: that
    // field means "the section could not load"; these mean "this one save
    // failed", and the control stays on screen showing the mode still in
    // force rather than being replaced by an error.
    backgroundModeSaving: false,
    backgroundModeError: null,

    // Trash (v3.76.0). `trash` is GET /api/trash verbatim (null = not read
    // yet); `trashError` means the list could not be read. `trashAction` is
    // the one entry being acted on — { kind, id, mode: 'restore'|'delete',
    // confirmText, busy, error } — and `trashOutcome` the last result's
    // sentence, which stays until dismissed: it names where a restore went.
    trash: null,
    trashError: null,
    trashAction: null,
    trashOutcome: null,
  };
}

let state = freshState();

// ── THE LAST READ, KEPT ACROSS A VISIT (v4.6.0 final round 2) ────────────
// The re-audit measured Settings painting an empty tab on every warm return
// (e2e-navigation G4 at 375: 1/9–6/9 of the content points in the first
// frame), because onEnter starts from freshState() and every reading arrived
// after the paint — and a short first paint also lost the kept scroll at the
// bottom. The other places keep their last read since v4.5.1 (sync.js
// `lastRead`, memory.js `lastIndex`); Settings now does the same: the last
// good READINGS (version, config, keys, trash, the agents' readings, the
// scan limits, the token status, the folder's domains) are kept at module
// level, painted in the next mount's first frame, and every one is read
// again in the background (`state.staleReads`, read by sectionLoaderFor).
// Only READINGS are kept — never a typed key, a form, a confirm, a plan or
// an outcome: freshState() still starts every mount. A failed re-read keeps
// the last good reading on screen with its error. A knowledge-folder switch
// drops the kept read (app.js dropKeptData), and a mount that saw one keeps
// nothing at its teardown, so the next visit reads the new folder cold.
let keptRead = null;
let keptDroppedThisMount = false;
onKeptDataDrop(() => { keptRead = null; keptDroppedThisMount = true; });

/** The readings a fresh mount may paint before they are read again. */
export const KEPT_READINGS = ['version', 'config', 'keys', 'trash', 'defaultDomainInfo', 'aiHealth', 'vaultDomains'];

/** A copy of the readings in `st`; a reading `st` does not hold (null — not
 *  read yet, or its read failed) keeps the one in `prev`. PURE. */
export function snapshotSettingsReadings(st, prev) {
  const out = {};
  for (const k of KEPT_READINGS) {
    const v = st ? st[k] : null;
    out[k] = v !== null && v !== undefined ? v : (prev && prev[k] !== undefined ? prev[k] : null);
  }
  return out;
}

/** Paint a kept read into a fresh mount's state (PURE over `st`). Every
 *  seeded reading is marked stale, so its loader runs again. Returns `st`. */
export function seedSettingsFromKept(st, read) {
  st.staleReads = new Set();
  if (!read) return st;
  for (const k of KEPT_READINGS) {
    if (read[k] === null || read[k] === undefined) continue;
    st[k] = read[k];
    st.staleReads.add(k);
  }
  if (st.aiHealth && typeof st.aiHealth === 'object') {
    st.costCeilingInput = String(st.aiHealth.costCeilingTokens);
    st.maxPairsInput = String(st.aiHealth.semanticDupeMaxPairs);
  }
  return st;
}

/** A reading was read again (or its re-read failed): it is no longer stale. */
function markRead(key) {
  if (state && state.staleReads) state.staleReads.delete(key);
}

// Same discipline as chat.js/domains.js/sync.js — see the file-header
// comment above. Read fresh inside a handler invoked SYNCHRONOUSLY by a
// real click (safe: nothing can re-mount between the click firing and
// that line running); captured as a local BEFORE any await in every async
// function, and threaded through rather than re-derived afterward.
let myMountToken = 0;


// Delay-gated loading indicator for this view's section loads. Built in
// onEnter, cancelled in the teardown. See shared/loading-gate.js.
//
// SCOPE, stated rather than implied: this gate enforces the DELAY half
// only. The four section loaders below each commit their state AND call
// render() themselves (they are also called directly by the save flows,
// which must repaint immediately), so a result landing between 200 ms and
// 600 ms paints through the min-visible clamp rather than waiting it out.
//
// ── THE MEASUREMENT THAT USED TO STAND HERE WAS WRONG, AND IT MATTERED ───
// This paragraph read "all four section loads were measured at ~2.9 ms — two
// orders of magnitude under the 200 ms threshold — so the loader never
// appears here at all". Three of the four still are: `/api/config`, 2.9 ms;
// `/api/health/ai-settings`, 3.2 ms; `/api/mcp/config` + `/api/config/
// default-domain`, 4.9 ms (in a browser, isolated install). The fourth,
// `/api/config/api-keys`, is **277 ms** on an install with three saved keys
// and a synced OpenRouter catalogue — 181 KB of JSON composed from 198 offers
// — so on Providers & keys the loader DID appear, flashed for ~80 ms, and the
// clamp gap above WAS reached on every first visit. That is the maintainer's
// "especially Providers & keys comes with delay", measured.
//
// It is answered by warming the data before the click (prefetchOtherSections)
// rather than by tightening this gate: a loader shown for less time is still
// a loader, and the honest fix for 277 ms is on the server. The gap is still
// real and still untested; it is named in the NOT ENFORCED block of
// scripts/test-next-loading-gate.js — whose copy of the "~2-3 ms" claim
// carries the same error and is not this change's file to correct.
let loadGate = null;

// Unsubscribe function for this mount's write-gate subscription (see
// onWriteGateChange in app.js) — released in teardown. Same discipline as
// views/ingest.js and views/sync.js: a torn-down mount must stop reacting
// to gate changes.
let unsubscribeWriteGate = null;

// ── The in-app update, which OUTLIVES THE MOUNT ON PURPOSE ───────────────
//
// Everything else in this view lives in `state`, which is reassigned wholesale
// on every onEnter — leave Settings and come back and it is gone. That is the
// right rule for a typed key or an open confirm panel, and the WRONG rule for
// a 140 MB download.
//
// THE DECISION, stated so it is not "fixed" back into `state` later:
//
//   Navigating away does NOT cancel the download. The server keeps going (its
//   stream deliberately has no `req.on('close')` cancel — see the header block
//   in src/routes/config.js), and this object keeps reading it, so coming back
//   to Settings shows the live progress immediately rather than an idle panel
//   over a running job. Silently binning a nearly-finished download because
//   somebody clicked Chat is the outcome this shape exists to prevent.
//
//   A hidden download with no way back to it is the opposite failure, and is
//   prevented by the SERVER holding the job: `GET /api/config/update-progress`
//   re-finds it after a full page reload, when this object is gone too.
//
//   THE HONEST GAP, reported rather than papered over: while the user is on
//   another view there is no indicator anywhere, because a shell-level badge
//   would have to live in src/public/next/app.js, which this change does not
//   own. The download is findable in one click (Settings → General); it is not
//   ambient.
//
// Shape: null when idle, otherwise
//   { phase: 'streaming'|'staged'|'relaunching'|'install-failed',
//     job:   { phase, receivedBytes, totalBytes, percent } | null,
//     version: string|null,
//     failure: { reason, error, hint } | null,
//     restartHint: boolean }
let inAppUpdate = null;

// Whether a desktop updater engine is attached to the running server, and
// whether we have asked. `null` = not asked yet; it gates the difference
// between offering a button that installs and the link that has always opened
// the download page, so a build with no engine keeps EXACTLY the pre-existing
// behaviour rather than being offered an action that would 501.
let updaterAttached = null;
/** The last update check of this page load, so the Software update row can
 *  say "checked 2 min ago" on the next visit (state is fresh per mount). */
let lastUpdateCheck = null;

/** Re-render whichever mount is current, if any. The in-app update flow is
 *  mount-INDEPENDENT (above), so it cannot capture a token the way every other
 *  action here does; it asks the shell instead. When no Settings mount is
 *  showing, this is a no-op and the state it would have drawn is picked up by
 *  the next render. */
function renderIfSettingsMounted() {
  if (isCurrentMount(myMountToken)) render(myMountToken);
}

registerView('settings', {
  // P5-D1: one object page, no sidebar. The shell takes the column out of the
  // grid while Settings is mounted (app.js mountView, `data-no-sidebar`).
  noSidebar: true,
  onEnter(mountToken) {
    state = freshState();
    // The last read, painted at once and read again (see `keptRead`).
    // `typeof`: scripts/test-github-read-token.js lifts onEnter into a sandbox.
    if (typeof seedSettingsFromKept === 'function') seedSettingsFromKept(state, typeof keptRead === 'undefined' ? null : keptRead);
    if (typeof keptDroppedThisMount !== 'undefined') keptDroppedThisMount = false;
    myMountToken = mountToken;
    // `typeof`: scripts/test-github-read-token.js lifts onEnter into a sandbox.
    if (typeof lastUpdateCheck !== 'undefined' && lastUpdateCheck && lastUpdateCheck.check) state.updateCheck = lastUpdateCheck.check;
    // A door on another view asked to land on one section (v3.65.2 — the
    // Documents GitHub panel's "Add one in Settings"). Consumed ONCE, here,
    // before the first paint; an id this view does not know is ignored and
    // the default section stands. The request is self-clearing in app.js, so
    // the next plain visit to Settings lands where it always has.
    // v4.6.0: an old section id (providers, storage, mcp, health) and the new
    // door names (updates, limits, github-token, agents…) resolve to a TAB and
    // an element to bring into view (views/settings/model.js SECTION_ALIASES);
    // with no door, the tab this device remembers; else SETTINGS_SECTIONS[0].
    const askedSection = consumeSettingsSection();
    const landing = landingTab(askedSection, rememberedSettingsTab());
    // v4.17.0 (owner A8): a door that still asks for the retired Agents tab
    // (`mcp` / `agents`) lands on General and opens Setup › Connect your AI
    // agent — the one place that connects an agent harness or a chat app.
    // v4.20.0 (F66): `github-token` likewise opens Setup › GitHub access.
    if (landing.setup) { try { openSetupAt({ section: landing.setup }); } catch { /* Setup unavailable: General stands */ } }
    if (Object.prototype.hasOwnProperty.call(SECTION_TITLES, landing.tab)) state.section = landing.tab;
    state.landAnchor = landing.anchor;
    // Spending limits are inside the fold: a door that names them opens it.
    state.landTries = 0;
    // Focus on arrival goes to the door's element or the shown tab, never
    // body (audit M5); wireSettingsPage decides once the element exists.
    state.landFocusPending = true;
    // Per-mount caches, cleared HERE rather than in the teardown: a teardown
    // that has to run for the next mount to be correct is a teardown one
    // handleMountFailure away from being skipped. See each declaration.
    sectionLoads = new Map();
    lastSidebarHtml = null;
    lastMainHtml = null;
    loadGate = createLoadingGate({
      onChange: () => { if (isCurrentMount(mountToken)) renderIdle(mountToken); },
    });
    // ── THE TOOL MAP'S TWO TIMERS, ARMED HERE AND DISARMED IN THE TEARDOWN ──
    // ONE arm site and one disarm site each, which is the only shape a reader
    // can check at a glance (views/memory.js states the same rule about its
    // own clock). The age clock writes `textContent` into named nodes and is a
    // no-op on every section that carries none; the revalidate is a setTimeout
    // chain that ends itself the moment this mount stops being current.
    render(mountToken);
    // Background reads (renderIdle): a menu opened in the first second is
    // not closed by them landing. See ensureSectionData.
    loadVersion(mountToken, renderIdle).catch((err) => reportAsyncMountFailure(mountToken, err));  // the header sentence and General's update row
    ensureSectionData(SETTINGS_SECTIONS[0][0], mountToken)                                   // default section — fetched immediately
      .catch((err) => reportAsyncMountFailure(mountToken, err))
      // …and the other four warmed in idle time, so the first click on
      // Providers & keys does not pay its 277 ms fetch. Chained AFTER the
      // landing section's own load rather than started beside it, so the
      // section the user is looking at is never queued behind four it is not.
      // See prefetchOtherSections for the measurement this answers.
      .then(() => { if (isCurrentMount(mountToken)) prefetchOtherSections(mountToken); });
    // A REQUESTED section other than the default gets its own gated load, so
    // it does not wait for the idle prefetch. Joined by loader identity in
    // startSectionLoad, so Knowledge base (which shares General's loadConfig)
    // makes no second request.
    if (state.section !== SETTINGS_SECTIONS[0][0]) {
      ensureSectionData(state.section, myMountToken).catch((err) => reportAsyncMountFailure(mountToken, err));
    }

    // Re-render whenever ANY domain's write-gate state changes — e.g. an
    // ingest starts/finishes on some domain while the user is sitting on
    // Settings. This view only READS the gate to decide its own
    // button/notice state; it never begins a write itself.
    unsubscribeWriteGate = onWriteGateChange(() => {
      if (isCurrentMount(mountToken)) renderIdle(mountToken);
    });
    if (state.section === 'providers') ensureSectionData('health', mountToken).catch((err) => reportAsyncMountFailure(mountToken, err));

    return () => {
      // Keep this visit's readings for the next one (see `keptRead`) —
      // unless the knowledge folder changed while it was open.
      if (typeof snapshotSettingsReadings === 'function' && !keptDroppedThisMount) keptRead = snapshotSettingsReadings(state, keptRead);
      // MEDIUM-2 fix: don't let a typed-but-unsaved provider key sit in
      // state after the user leaves this view — same reasoning as sync.js's
      // L2 fix for its own PAT field's teardown. `onEnter` above already
      // reassigns `state = freshState()` on the NEXT mount regardless, so
      // this isn't required for correctness on re-entry — it's the
      // unconditional backstop that ends the secret's lifetime the moment
      // the interaction that produced it ends, rather than leaving it
      // sitting in memory for however long the user is on another view.
      state.replaceValue = '';
      // The picker menus are <body> children, so a rail navigation does not
      // remove them with the view. The component self-closes when its trigger
      // leaves the document (setMain replaces #view-root's child on the next
      // mount), so this is the deliberate SECOND layer — a teardown that
      // depends on a repaint happening is not a teardown.
      closeAllListboxes();
      if (unsubscribeWriteGate) { unsubscribeWriteGate(); unsubscribeWriteGate = null; }
      // Same unconditional rule for the shared confirm dialog — it mounts
      // on document.body, so without this an "Install this update?" left
      // open would sit over whatever view came next. Closing takes the
      // CANCEL path, so a teardown can never fire the destructive action.
      //
      // Timer hygiene (load-bearing): an armed delay timer that survives
      // this teardown would paint a loader into whatever view comes next.
      if (loadGate) { loadGate.cancel(); loadGate = null; }
      closeConfirmIfOpen();
      if (aiPart) { aiPart.stop(); aiPart = null; }
    };
  },
});

// ── Cross-view write gate (see this file's header comment) ────────────────

// FAIL-OPEN: if isAnyWriteBusy() itself throws, every gated control in this
// view stays enabled rather than becoming permanently stuck disabled.
function crossWriteBusy() {
  try {
    return isAnyWriteBusy();
  } catch (err) {
    console.error('[settings] isAnyWriteBusy() failed — failing OPEN (controls stay enabled)', err);
    return false;
  }
}

// Best-effort "what's busy" for a disabled control's tooltip. Unlike
// sync.js (which always has GET /api/domains loaded), this view only has a
// domain list once the MCP section has been visited (state.defaultDomainInfo
// .domains, from GET /api/config/default-domain) — falls back to a generic
// message when that hasn't happened yet. Either way crossWriteBusy() above
// is what actually gates the control; this only affects tooltip specificity.
function activeWriteInfo() {
  try {
    const domains = (state.defaultDomainInfo && state.defaultDomainInfo.domains) || [];
    for (const d of domains) {
      const label = getDomainWriteLabel(d);
      if (label) return { domain: d, label };
    }
  } catch (err) {
    console.error('[settings] getDomainWriteLabel() failed while building a tooltip', err);
  }
  return null;
}

// `consequence` names what's specifically at risk for THIS control (folder
// vs. provider/key) — see the file-header comment for why each is real.
function crossWriteTitle(consequence) {
  const info = activeWriteInfo();
  const who = info
    ? 'A write (' + info.label + ') is running for domain "' + info.domain + '"'
    : 'A write is running in another view';
  return who + ' — ' + consequence;
}

function renderCrossWriteBanner(consequence) {
  return crossWriteBusy()
    ? '<div class="settings-write-busy-note">' + icon('alertTriangle', 13) +
      '<span>' + escapeHtml(crossWriteTitle(consequence)) + '</span></div>'
    : '';
}

// v3.71.1: this view's local `infoMark` and its TX_INFO_GLYPH copy are
// GONE. Every ⓘ here is `explainerMark` (shared/explainer.js), which is
// shared/text.js's renderInfoMark — ONE mark, one glyph, one listener.

// The "Going back to an earlier version" mark renders `settings.update-recovery`
// (a git checkout) or `settings.update-recovery-installer` (a packaged
// install) — chosen by install mode in renderGeneral. v3.71.1 moved the
// measured caveats this file used to carry (a --depth 1 clone has no tags on
// disk, so the fetch step is required; not every build is tagged; the data
// is ignored by git) to the guide's "Going back to an earlier version".

/**
 * How THIS INSTALL receives updates, from the capability record that rides
 * along on `GET /api/version`. Used for the copy that has to be right BEFORE
 * any check has run; the verdict itself uses `updateStyleOf(check)`, which
 * describes the payload in hand.
 *
 * Unknown resolves to `git-pull` — the same fail-safe direction as the server's
 * own install-mode detection, and the case that covers every existing browser
 * user plus any moment before `/api/version` has answered.
 */
function installUpdateStyle() {
  const caps = state.version && state.version.capabilities;
  return (caps && caps.updateStyle === 'download-installer') ? 'download-installer' : 'git-pull';
}

// ── Data loading (fetch-on-first-visit-to-section, cached in state) ─────

/**
 * Which loader a section still needs, or `null` when its data is already in
 * `state`.
 *
 * ONE TABLE, READ BY BOTH THE CLICK PATH AND THE IDLE PREFETCH, because the
 * two must agree about what "already loaded" means. A second list written out
 * in the prefetch would be free to fall behind this one, and the failure would
 * be silent in the direction that matters: a section the prefetch thinks is
 * warm but the click path re-fetches.
 *
 * General reads the SAME `GET /api/config` Knowledge base does — one endpoint,
 * one cached `state.config`, so entering one section warms the other and
 * neither can render a value the other has already moved past.
 */
function sectionLoaderFor(section) {
  // A reading painted from the last visit (`keptRead`) is stale until it is
  // read again: its loader still runs, in the background.
  const need = (k) => state[k] === null || !!(state.staleReads && state.staleReads.has(k));
  if (section === 'providers') return need('keys') ? loadKeys : null;
  if (section === 'health') return need('aiHealth') ? loadAiHealth : null;
  if (section === 'storage') return need('config') ? loadConfig : null;
  if (section === 'general') return need('config') ? loadConfig : null;
  if (section === 'trash') return need('trash') ? loadTrash : null;
  return null;
}

/**
 * The in-flight load per section, so the click path and the idle prefetch
 * cannot both fire the same request.
 *
 * MEASURED, NOT HYPOTHETICAL. `GET /api/config/api-keys` answers in **277 ms**
 * on an install with three saved keys and a synced OpenRouter catalogue (198
 * offers, 181 KB of JSON) — see the header note on the prefetch below. That is
 * long enough for a user to reach Providers & keys while the prefetch started
 * on Settings entry is still in the air, and a second request would then pay
 * the whole 277 ms again AND race the first one's state write.
 *
 * Keyed by section rather than by loader so the map reads as "what is this
 * section waiting for"; two sections sharing `loadConfig` share the entry via
 * the loader identity check below.
 *
 * RESET ON EVERY onEnter. A promise created under a dead mount resolves into
 * `isCurrentMount` guards and writes nothing, so re-using it for a NEW mount
 * would leave that mount with no data and nothing in flight.
 */
let sectionLoads = new Map();

/**
 * Start (or join) the load a section needs. Returns a promise, or `null` when
 * there is nothing to load.
 *
 * DELIBERATELY NOT GATED. `gate.begin()` is the caller's business: the click
 * path wants the delay-gated loader, and a background prefetch must never be
 * able to paint a loader over the section the user is actually reading.
 */
function startSectionLoad(section, token, paint) {
  const loader = sectionLoaderFor(section);
  if (!loader) return null;
  // Joined by LOADER identity, not by section name: `general` and `storage`
  // share `loadConfig`, and two requests for one endpoint is the thing this
  // map exists to stop.
  for (const rec of sectionLoads.values()) {
    if (rec.loader === loader) return rec.promise;
  }
  // `paint`: how the loader paints what it read — renderIdle for a read
  // nobody pressed for (the entry's, the prefetch's), render (the default)
  // for one a press asked for. See renderIdle.
  const promise = loader(token, paint).finally(() => {
    // Read again (or tried): no longer painted from the last visit.
    if (isCurrentMount(token)) markRead(sectionReadingKey(section));
    const rec = sectionLoads.get(section);
    if (rec && rec.promise === promise) sectionLoads.delete(section);
  });
  sectionLoads.set(section, { loader, promise });
  return promise;
}

/** The reading a section draws, by its state key (null: none). PURE. */
function sectionReadingKey(section) {
  return section === 'providers' ? 'keys' : section === 'health' ? 'aiHealth'
    : (section === 'storage' || section === 'general') ? 'config' : section === 'trash' ? 'trash' : null;
}

async function ensureSectionData(section, token, opts) {
  // A PRESS'S READ PAINTS AT ONCE; THE ENTRY'S WAITS (v4.6.0 final round).
  // The reads onEnter starts are BACKGROUND paints: they land up to a second
  // after arrival, and a build-model menu opened in that second, or a field
  // being typed in, must not be closed or reset by them (renderIdle defers
  // while a listbox is open or a field has focus). A tab press passes
  // `{pressed: true}`: the paint it asked for is never deferred.
  const pressed = !!(opts && opts.pressed === true);
  const paint = pressed ? render : renderIdle;
  // A section painted from the last visit's reading is REVALIDATING, not
  // loading: no loader may be shown over it (see `keptRead`).
  const rk = sectionReadingKey(section);
  const seeded = !!(rk && state.staleReads && state.staleReads.has(rk) && state[rk] !== null && state[rk] !== undefined);
  const load = startSectionLoad(section, token, paint);
  if (!load) return;
  if (seeded) { await load; return; }

  // The ONE chokepoint every section's entry load passes through, which is
  // why the gate lives here rather than being repeated in four loaders.
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  if (gate) gate.begin();
  try {
    await load;
  } finally {
    settleGate(gate, () => { if (isCurrentMount(token)) paint(token); });
  }
}

/**
 * ── WARM THE OTHER FOUR SECTIONS IN IDLE TIME ──────────────────────────────
 *
 * THE COMPLAINT THIS ANSWERS, and the measurement behind it. The maintainer
 * reported that switching between the five Settings sections "comes with
 * delay — especially Providers & keys". Measured in a real browser against an
 * isolated install carrying three saved keys and a 197-entry OpenRouter
 * catalogue, a COLD click on Providers & keys painted:
 *
 *     t+0.5 ms    an empty section body (state.keys is still null)
 *     t+203 ms    the delay-gated loader appears (the gate's 200 ms threshold)
 *     t+283 ms    the real section, 251 KB of HTML, 217 table rows
 *
 * i.e. **283 ms of nothing, with an 80 ms loader flash in the middle**, on
 * every first visit. The WARM render of the very same section — the same 251
 * KB, the same 3,479 nodes — costs 9.7 ms of script and paints inside one
 * frame. So the delay was never the rendering. It was one fetch.
 *
 * THE FETCH IS NOT CHEAP, AND THE COMMENT THAT SAID IT WAS IS NOW CORRECTED.
 * `loadGate`'s declaration above used to state that "all four section loads
 * were measured at ~2.9 ms — two orders of magnitude under the 200 ms
 * threshold — so the loader never appears here at all". Three of the four
 * still are (2.9 / 3.2 / 4.9 ms, measured). `GET /api/config/api-keys` is
 * **277 ms**, because it composes 198 OpenRouter offers and asks llm.js about
 * each one. That measurement is why the loader DOES appear, and why it is
 * worth moving the wait somewhere the user is not watching.
 *
 * WHY PREFETCH RATHER THAN MAKE THE RENDER CHEAPER. The render is already
 * under a frame; there is nothing there to win. The honest fix for the 277 ms
 * is on the server (see this session's report — `isOfferableModel` rebuilds,
 * sorts and freezes the whole merged catalogue on every call, and the route
 * calls it ~600 times), and that file is not this one's to change. Warming the
 * data while the user reads the landing section removes the wait from the
 * click either way, and keeps working if the server is fixed.
 *
 * ── THE RULES THIS FOLLOWS ─────────────────────────────────────────────────
 *   · ONE SECTION AT A TIME, each in its own idle callback, so five requests
 *     never land as a burst against a single-threaded local server while the
 *     user is trying to interact with the section in front of them.
 *   · THE MOUNT TOKEN IS CHECKED BEFORE EVERY STEP. Leaving Settings stops the
 *     queue; it does not merely discard the results.
 *   · NO GATE. A background load must not be able to paint a loader.
 *   · IT SKIPS THE SECTION BEING SHOWN, whose own load onEnter already started
 *     through `ensureSectionData` — and joins it through `startSectionLoad`
 *     rather than racing it if the user has moved on in the meantime.
 *   · `requestIdleCallback` where it exists, `setTimeout` where it does not.
 *     Safari has shipped rIC only recently and Electron's version follows
 *     Chromium, so the fallback is not dead code on every platform.
 */
function prefetchOtherSections(token) {
  // v4.6.0: `health` is not a tab any more, but AI model & keys reads it
  // (Spending limits, the quiet line's non-default words), so it is warmed too.
  const queue = SETTINGS_SECTIONS.map(([id]) => id).concat(['health']).filter((id) => id !== state.section);
  const idle = (fn) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 2000 });
    else setTimeout(fn, 120);
  };
  const step = () => {
    if (!isCurrentMount(token)) return;
    while (queue.length) {
      const section = queue.shift();
      // A background read: its paint waits for an open menu or a focused
      // field (renderIdle), never closes them.
      const load = startSectionLoad(section, token, renderIdle);
      // Nothing to fetch for this one (another section's loader already
      // warmed it) — keep walking rather than burning an idle slot on it.
      if (!load) continue;
      load.then(() => { if (isCurrentMount(token)) idle(step); },
        () => { if (isCurrentMount(token)) idle(step); });
      return;
    }
  };
  idle(step);
}

async function loadVersion(token, paint) {
  try {
    const res = await fetch('/api/version');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.version = data;
    if (state.staleReads) state.staleReads.delete('version');
    (typeof paint === 'function' ? paint : render)(token);
    // Packaged installs only, and only once per mount. Two facts come back:
    // whether a desktop updater engine is attached (which decides whether the
    // "Update available" card offers a button or the download link), and any
    // job already in flight — which is how a page RELOADED mid-download finds
    // its way back to it. A browser install never issues this request.
    if (installUpdateStyle() === 'download-installer') {
      await probeInAppUpdate();
    }
  } catch { /* footer just shows nothing — not worth surfacing as an error */ }
}

async function loadKeys(token, paint) {
  try {
    const res = await fetch('/api/config/api-keys');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.keys = withDatedPrices(data);
    state.keysError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const words = plainError(err, { fallback: 'Could not load provider status.' });
    // A RE-read of a kept reading (final round 2): the last good list stays
    // on screen and the failure is said beside it, inline — keysError would
    // replace the whole list.
    if (state.keys) state.keysActionError = 'Could not check your keys again. ' + words;
    else state.keysError = words;
  }
  if (isCurrentMount(token)) (typeof paint === 'function' ? paint : render)(token);
}


async function loadAiHealth(token) {
  try {
    const res = await fetch('/api/health/ai-settings');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.aiHealth = data;
    // A value the user typed and has not saved is kept (audit M2): a late
    // read never puts the saved value back over it.
    state.aiHealthError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.aiHealthError = plainError(err, { fallback: 'Could not load scan limits.' });
  }
  if (isCurrentMount(token)) renderIdle(token);
}

// The sentence for a reply with no message and no list. It is read AFTER
// trash-list's own "Could not read the trash: " prefix, so it says why, never
// "Could not read the trash" a second time.
const TRASH_EMPTY_REPLY = 'The Curator sent back an empty reply. Open this page again to retry.';

/** GET /api/trash → state.trash. Never throws. */
async function loadTrash(token, paint) {
  try {
    const res = await fetch('/api/trash');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    if (!res.ok || !data || !Array.isArray(data.entries)) throw errorFromResponse(res, data, TRASH_EMPTY_REPLY);
    state.trash = data;
    state.trashError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.trashError = plainError(err, { fallback: TRASH_EMPTY_REPLY });
  }
  if (isCurrentMount(token)) (typeof paint === 'function' ? paint : render)(token);
}

async function loadConfig(token, paint) {
  // The Vault folder's "Domains in this folder" monitor (v3.66.0) rides THIS
  // load rather than a loader of its own: General and Knowledge base share
  // loadConfig by loader identity (see startSectionLoad). It is started in
  // parallel and can never fail this load; its failure is its own state.
  const domainsLoad = loadVaultDomains(token);
  // v4.17.0: the agents' default domain for writes is a PREFERENCE, so it
  // stays in Settings (General) now that the Agents tab is Setup's. It rides
  // this load the same way; its failure is its own state.
  const ddLoad = loadDefaultDomain(token);
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.config = data;
    state.configError = null;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.configError = plainError(err, { fallback: 'Could not load the knowledge folder path.' });
  }
  await domainsLoad;
  await ddLoad;
  if (isCurrentMount(token)) (typeof paint === 'function' ? paint : render)(token);
}

/** GET /api/config/default-domain → state.defaultDomainInfo. Never throws. */
async function loadDefaultDomain(token) {
  try {
    const res = await fetch('/api/config/default-domain');
    const dd = res.ok ? await res.json() : null;
    if (isCurrentMount(token) && dd && typeof dd === 'object') state.defaultDomainInfo = dd;
  } catch { /* the block says nothing it cannot know: no picker until it is read */ }
}

/**
 * GET /api/domains/stats → state.vaultDomains. Never throws.
 *
 * THE INDEX IS THE ROUTE'S ORDER, recorded BEFORE any sort as a tie-break.
 * The COLOUR is `identitySlot`, the domain's recorded slot (v3.76.0) — never
 * the index. A domain whose stats failed keeps its row with `pageCount: null`
 * (the route returns `{slug, error}`), because a reading that could not be
 * taken is not a zero.
 */
async function loadVaultDomains(token) {
  let rows = null, err = null;
  try {
    const res = await fetch('/api/domains/stats');
    const data = res.ok ? await res.json() : null;
    if (data && Array.isArray(data.domains)) {
      rows = data.domains.map((d, index) => ({
        slug: d && typeof d.slug === 'string' ? d.slug : null,
        displayName: d && typeof d.displayName === 'string' && d.displayName ? d.displayName : null,
        pageCount: d && Number.isInteger(d.pageCount) && d.pageCount >= 0 ? d.pageCount : null,
        identitySlot: d && Number.isInteger(d.identitySlot) ? d.identitySlot : null,
        index,
      })).filter((d) => d.slug);
    } else {
      err = 'Could not read the domains in this folder.';
    }
  } catch (e) {
    err = plainError(e, { fallback: 'Could not read the domains in this folder.' });
  }
  if (!isCurrentMount(token)) return;
  state.vaultDomains = rows;
  state.vaultDomainsError = rows ? null : err;
}

// v4.17.0: the theme is ONE control, the rail's Light/Dark pair (consistency
// audit §2, Theme ×2 on Settings › General). Settings no longer draws a copy.

// ── Render ───────────────────────────────────────────────────────────────

/**
 * THE ONE re-render chokepoint for this view — roughly forty call sites
 * reach it, from every section.
 *
 * IT PRESERVES READING POSITION, AND THE FIX IS HERE RATHER THAN AT THE TWO
 * HANDLERS THAT WERE REPORTED. The report was "Test on my knowledge throws me
 * back to the top, and so does Start". Those two handlers are not special:
 * setMain() replaces #view-root wholesale, `.main` is the scroll container,
 * so EVERY render() from a scrolled position did this — saving a key,
 * disconnecting a provider, activating one, expanding a model row, running
 * the system check, opening the live-cost confirm. Two of those are further
 * down the page than the qualify panel is. Patching the two reported
 * handlers would have closed the report and left the class open, which is
 * this repo's most-recorded failure shape, so this wraps the chokepoint.
 *
 * The counterpart is in wireGlobalListeners(): a SECTION CHANGE explicitly
 * resets to the top, because that is a new destination and preserving an
 * offset into it would drop the user into the middle of a page they have
 * not seen.
 *
 * The fold state was never the problem and is untouched — state.modelPickerOpen
 * already survived every one of these renders correctly. The section stayed
 * open the whole time; it was simply scrolled off the top of the viewport,
 * which is indistinguishable from having been closed.
 */
// ── The render -> wire handoff for shared listboxes ──────────────────────
// Every renderer that emits a listbox pushes the SAME cfg object it rendered
// from onto this array; wireGlobalListeners hydrates from it. Rebuilding the
// cfg at wiring time would be two descriptions of one control, free to
// disagree about its options — this repo's most reliable failure shape, and
// the reason there is a handoff at all rather than a second derivation.
//
// Cleared at the top of renderMain, so a section that emits no picker leaves
// nothing behind for the wiring pass to mount.
const pendingListboxes = [];

/**
 * ── A PAINT NOBODY PRESSED FOR WAITS (audit M2, v4.6.0 fix round) ─────────
 * A background paint — a reading that landed (the agents on this computer,
 * the install status, the typical price, the scan limits, the version), the
 * loading gate settling, another domain's write starting — replaces the
 * column by innerHTML. Since v4.6.0 the header's status sentence counts the
 * agents on EVERY tab, so such a read repainted AI model & keys under a user
 * who was typing a spending limit or a key (the node, the caret and the open
 * build-model menu went with it). While a listbox is open, or a text field in
 * the view has focus, a background paint is DEFERRED and retried every
 * 700 ms; it lands as soon as the user is done. A paint a PRESS asked for is
 * never deferred: those call render() directly. (The v4.5.0 M3 class;
 * views/memory.js keeps the same rule for Projects.)
 */
function settingsBusyForIdlePaint() {
  if (typeof document === 'undefined') return false;
  try { if (typeof isListboxOpen === 'function' && isListboxOpen()) return true; } catch { /* fail-open: paint */ }
  const a = document.activeElement;
  if (!a || a === document.body) return false;
  const tag = a.tagName ? String(a.tagName).toUpperCase() : '';
  const inView = typeof a.closest === 'function' && !!a.closest('#view-root');
  return inView && (tag === 'TEXTAREA' || tag === 'SELECT'
    || (tag === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range)$/i.test(String(a.type || ''))));
}
function renderIdle(token) {
  if (!isCurrentMount(token)) return;
  if (settingsBusyForIdlePaint()) {
    if (!state.idlePaintPending) {
      state.idlePaintPending = true;
      setTimeout(() => { state.idlePaintPending = false; renderIdle(token); }, 700);
    }
    return;
  }
  render(token);
}

/**
 * ── WHAT IS OPEN RIGHT NOW, READ OFF THE DOM ───────────────────────────────
 *
 * MEASURED IN THE REAL APP, not inferred from the report. The maintainer saw
 * three things close by themselves while a "Test on my knowledge" run streamed, and
 * they have TWO different causes — one deterministic, one a race — which is why
 * this is a capture/restore pair rather than another `state.somethingOpen`.
 *
 *   1. THE ⓘ FOLDS LOSE EVERY TIME, DETERMINISTICALLY. Their open state lives
 *      ONLY in the DOM: shared/text.js's one delegated listener flips
 *      `panel.hidden` and the button's `aria-expanded`, and writes nothing
 *      anywhere else. renderMain() re-emits every panel with `hidden` and every
 *      button with `aria-expanded="false"`, so a render CANNOT preserve them.
 *      Measured in the browser at 1280x900: fold open -> press "Test on my
 *      wiki" (one render) -> `aria-expanded` "true" -> "false", `hidden` false
 *      -> true. One render is enough; a run emits one per SSE frame plus one a
 *      second from the elapsed clock.
 *
 *   2. THE `<details>` ARE STATE-BACKED AND STILL LOSE A RACE. `open` is
 *      recorded by a `toggle` listener, and the HTML spec QUEUES that event
 *      rather than firing it synchronously. So a render landing in the gap
 *      between the click and the toggle task rebuilds the element from state
 *      that has not been written yet, and the disclosure snaps shut. Measured:
 *      click a `[data-model-row]` summary, force a render in the SAME task ->
 *      `open` false. It comes back on the NEXT render (the queued toggle does
 *      run, on the detached node), which is why this reads as flicker rather
 *      than as loss — and why it is only visible while something is
 *      re-rendering once a second.
 *
 * THE DOM IS THE MORE RECENT TRUTH, and that is the whole idea. The browser
 * applied the user's click synchronously; `state` is one queued task behind.
 * Capturing from the live DOM immediately before the swap therefore beats
 * reading the same state the renderer just read, and closes (2) as well as (1).
 *
 * RESTORE ONLY OPENS, NEVER CLOSES. Several renderers FORCE a disclosure open —
 * the build list while a refusal or a write belongs to a row inside it, a model
 * row while it is the one being measured — and a restore that also closed
 * things would fight them, re-creating the v3.9.x "confirm rendered inside a
 * collapsed disclosure" shape. A stray open disclosure is visible and one click
 * from being closed; a disclosure that snapped shut is the defect being fixed.
 *
 * KEYED ON THE `data-*` HOOKS THE ELEMENTS ALREADY CARRY, composed and sorted,
 * rather than on a hand-maintained list of attribute names. A list is a second
 * description of the page that is free to fall behind it: a `<details>` added
 * later and forgotten would silently go back to snapping shut, with nothing
 * failing. A `<details>` with no `data-` hook at all cannot be keyed and is
 * skipped — which is why `.catalogue-funnel` was given one.
 */
function render(token) {
  preserveMainScroll(() => {
    // ── EVERYTHING THIS NEEDS IS INLINE, AND THAT IS A CONSTRAINT ─────────
    // `render` is EXECUTED, not scanned, by scripts/test-next-settings-scroll-
    // and-scale.js: it is lifted out of this file with `extractFunction` and
    // called with four spies for `preserveMainScroll`, `renderSidebar`,
    // `renderMain` and `wireGlobalListeners`. In that sandbox any other free
    // identifier is a ReferenceError — a CRASH rather than a failing assertion,
    // the v3.11.0 FN_NAMES shape this file names twice elsewhere. So the
    // capture/restore lives here rather than in two module-level helpers, and
    // the `typeof document` guards are what let the same code run under Node
    // with no DOM at all. In a browser both are always taken.
    const doc = (typeof document === 'undefined') ? null : document;
    const foldKey = (el) => {
      const parts = [];
      for (const a of el.attributes) {
        if (a.name.indexOf('data-') === 0) parts.push(a.name + '=' + a.value);
      }
      if (!parts.length) return '';
      parts.sort();
      return parts.join('&');
    };

    // Taken BEFORE the swap, off the LIVE DOM. Setting `open` back on below
    // queues a `toggle`, and wireGlobalListeners runs in this same task, so the
    // listener is attached long before that task fires and DOES write `true`
    // into state. That is the repair, not a side effect: in race (2) above, the
    // state is the thing that was stale. An element the renderer already
    // emitted open is untouched — no attribute change, no event.
    const before = doc ? doc.getElementById('view-root') : null;
    const openFolds = new Set();
    const openInfos = new Set();
    if (before) {
      before.querySelectorAll('details[open]').forEach((el) => {
        const key = foldKey(el);
        if (key) openFolds.add(key);
      });
      before.querySelectorAll('[data-tx-info][aria-expanded="true"]').forEach((btn) => {
        const id = btn.getAttribute('data-tx-info');
        if (id) openInfos.add(id);
      });
    }

    // ── ONE PAINT, OR NONE ─────────────────────────────────────────────────
    // Both halves report whether they actually replaced their DOM (`false`
    // means "the HTML was byte-identical to what is already on screen, so
    // nothing was touched" — see renderSidebar/renderMain). Two rules follow,
    // and they are the whole of the change:
    //
    //   1. IF NEITHER PAINTED, RETURN. The capture/restore below exists to put
    //      back what an innerHTML replacement destroys; with no replacement
    //      there is nothing to put back, and the open folds, the open ⓘ
    //      panels, the caret, the focus ring and an open listbox menu are all
    //      still exactly where the user left them — kept rather than restored,
    //      which is strictly stronger. Re-wiring here would be a DEFECT, not a
    //      no-op: wireGlobalListeners calls addEventListener on whatever is in
    //      the document, and the nodes are the same ones it wired last time,
    //      so every handler would fire twice.
    //
    //   2. IF ONE PAINTED AND THE OTHER DID NOT, PAINT THE OTHER TOO. Same
    //      reason, from the other side: wireGlobalListeners wires the sidebar
    //      AND the section body in one pass, so a re-wire after replacing only
    //      one of them double-binds the other. Forcing the second write keeps
    //      "either both are fresh nodes or nothing moved" true, which is the
    //      property the wiring has always relied on. It costs one more string
    //      build of whichever half is smaller.
    //
    // WHY THIS EXISTS. `render()` has ~40 call sites and repaints the section
    // wholesale; on Providers & keys that is 251 KB of HTML and 3,479 nodes.
    // Measured in a browser: building the string costs 1.8 ms, and parsing it
    // plus re-wiring costs another 7.9 ms — so a render that changes NOTHING
    // was costing ~8 ms and a full loss of DOM state. Entering Settings fired
    // four renders (mount, version, config, gate settle), of which two painted
    // identical HTML; a cold Providers entry fired three renders of the same
    // 251 KB. This makes the redundant ones free.
    const sidebarPainted = renderSidebar(token) !== false;
    const mainPainted = renderMain(token, sidebarPainted) !== false;
    if (!sidebarPainted && !mainPainted) return;
    if (!sidebarPainted) renderSidebar(token, true);

    const after = doc ? doc.getElementById('view-root') : null;
    if (after && openFolds.size) {
      after.querySelectorAll('details').forEach((el) => {
        const key = foldKey(el);
        if (key && openFolds.has(key)) el.open = true;
      });
    }
    if (after && openInfos.size) {
      after.querySelectorAll('[data-tx-info]').forEach((btn) => {
        const id = btn.getAttribute('data-tx-info');
        if (!id || !openInfos.has(id)) return;
        const panel = doc.getElementById(id);
        // Both halves or neither: shared/text.js's delegated listener reads
        // `aria-expanded` to decide what the NEXT click does, so a panel shown
        // with its button still saying "false" would take two clicks to close.
        if (!panel) return;
        panel.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
      });
    }

    wireGlobalListeners();
  });
}

/**
 * The HTML each surface last WROTE, so a render that would write the same
 * string again can skip the write. See render()'s "ONE PAINT, OR NONE" block
 * for the argument and the measurements.
 *
 * NULLED ON EVERY onEnter, and that is what makes comparing a remembered
 * string to the live DOM sound: the only way `#view-root` can hold something
 * other than what this view last wrote is a different view having mounted, and
 * a different view mounting means a new mount token and a fresh onEnter. (Every
 * render here is already behind `isCurrentMount`, and `setMain`/`setSidebar`
 * refuse a stale token on top of that.)
 */
let lastSidebarHtml = null;
let lastMainHtml = null;

/**
 * @param {number} token  this mount's token
 * @param {boolean} [force]  write even when the HTML is unchanged — used by
 *   render() to keep the two surfaces painting as one. See its comment.
 * @returns {boolean} false when nothing was written.
 */
function renderSidebar(token, force) {
  // v4.6.0 (P5-D1): NO SIDEBAR. Settings is one object, so its tabs are the
  // navigation; the sidebar column is emptied, and views/settings.css takes
  // it out of the grid while this page is mounted (a request to nav-v451 is
  // on file for a shell-level "no sidebar" flag). The function stays: render()
  // paints the two surfaces as one, and the suites that spy on it still can.
  // The old sidebar of sections (rows, the Updates button, the version
  // footer) was removed in the fix round (audit minor 10); git keeps it.
  const empty = '<div class="settings-sidebar-shell stg-no-sidebar" aria-hidden="true"></div>';
  if (force !== true && empty === lastSidebarHtml) return false;
  lastSidebarHtml = empty;
  setSidebar(empty, token);
  return true;
}

/**
 * @param {number} token  this mount's token
 * @param {boolean} [force]  see renderSidebar
 * @returns {boolean} false when nothing was written.
 */
function renderMain(token, force) {
  // See pendingListboxes. Cleared BEFORE the section body is built, because
  // building it is what fills the array.
  pendingListboxes.length = 0;
  // v4.6.0 (P5-D1): ONE object page. The header (kicker, title, the ONE status
  // sentence, the tab strip) and the selected tab's panel. `state.onPage` tells
  // the hosted blocks that they are drawn on this page (no numbered sections).
  state.onPage = true;
  const tab = Object.prototype.hasOwnProperty.call(SECTION_TITLES, state.section) ? state.section : SETTINGS_SECTIONS[0][0];
  let body;
  if (tab === 'general') body = renderGeneralTab();
  else if (tab === 'providers') body = renderAiTab();
  else if (tab === 'trash') body = renderTrash();
  else body = renderFolderTab();

  const html =
    renderSettingsHeader({ sentence: settingsSentence(), items: settingsTabItemsNow(), tab, more: tab === 'trash' ? trashPathsHtml(state.trash) : '' }) +
    // ── THE SECTION BODY IS ITS OWN ELEMENT ─────────────────────────────────
    // A bare `display: block` wrapper (views/settings.css), so it changes
    // nothing about layout: the header keeps its own 22px bottom margin and
    // the blocks inside keep the `.settings-job-block + .settings-job-block`
    // adjacency that supplies the 24 | 1 | 24 rhythm — they are still siblings.
    // It is the root the age clock (tickMcpAges) and the Agents wiring query.
    // (It once also carried a section-change `content-reveal` animation; that
    // went in v4.6.0's final round: a tab switch swaps its panel in place, and
    // the only motion on arrival is the shell's cross-fade of #view-root.)
    '<div class="settings-view-body" id="settings-view-body">' + renderTabPanel(tab, body) + '</div>';

  if (force !== true && html === lastMainHtml) return false;
  lastMainHtml = html;
  setMain(html, token);
  return true;
}

// ══ THE OBJECT PAGE (v4.6.0, P5-D1) ═══════════════════════════════════════
//
// What follows composes each TAB from the blocks this file already draws, and
// wires the page around them: the tab strip, the landing anchor of a door.
//
// ONE VERSION (v4.23.0): every warning, cost, refusal, confirm and outcome is on
// the page; the full model list, the spending limits and the technical figures
// sit in folds.

/** This device remembers the last tab (as the Domain page does). */
const SETTINGS_TAB_KEY = 'curator-settings-tab-v1';
function rememberedSettingsTab() {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_TAB_KEY) : null; } catch { return null; }
}
function rememberSettingsTab(id) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_TAB_KEY, String(id)); } catch { /* private window */ }
}

/** The header's ONE status sentence, from what the page has read (model.js). */
function settingsSentence() {
  const k = state.keys;
  let model = null;
  if (k && !state.keysError) {
    const b = k.build && typeof k.build === 'object' ? k.build : null;
    if (!b || !b.model) model = { noKey: true };
    else {
      const nameOf = (id) => { const e = ((k.offerable && k.offerable[b.provider]) || []).find((x) => x && x.id === id); return (e && e.label) || (k.goneModels && k.goneModels[id] && k.goneModels[id].label) || id; };
      const maker = { gemini: 'Google', anthropic: 'Anthropic', openrouter: 'OpenRouter' }[b.provider] || '';
      model = b.source === 'fallback' && b.requestedModel ? { modelLabel: nameOf(b.requestedModel), providerName: maker, fellBackTo: nameOf(b.model) }
        : { modelLabel: nameOf(b.model), providerName: maker, gone: b.liveMissing === true };
    }
  }
  const trash = state.trash && Array.isArray(state.trash.entries) ? state.trash.entries.length : null;
  let verdict = null;
  try { verdict = classifyUpdate(state.updateCheck, state.version); } catch { verdict = null; }
  return settingsStatusSentence({
    update: { version: state.version && state.version.version, verdict },
    model,
    trashCount: trash,
  });
}

/** The tab strip's items now (Trash's count). */
function settingsTabItemsNow() {
  return settingsTabItems({
    trashCount: state.trash && Array.isArray(state.trash.entries) ? state.trash.entries.length : null,
  });
}

// ── GENERAL ────────────────────────────────────────────────────────────────

function renderGeneralTab() {
  let verdict = null;
  try { verdict = classifyUpdate(state.updateCheck, state.version); } catch { verdict = null; }
  const at = lastUpdateCheck && lastUpdateCheck.check === state.updateCheck ? lastUpdateCheck.at : null;
  const line = updateStateLine({ verdict, version: state.version && state.version.version,
    checking: !!state.updateChecking, checkedAgo: at ? (formatAge((Date.now() - at) / 1000) || '') : '' });
  // v4.21.0: ONE row. Its meta says where you are (this install's facts are in
  // its ⓘ); its marker says the state; an update that waits shows
  // its install button below and NO marker (owner, same rule as the harness tab).
  const facts = state.version ? installFactsLine({
    form: state.version && state.version.capabilities && state.version.capabilities.updateStyle === 'download-installer'
      ? ((typeof browserPlatform === 'function' && browserPlatform() === 'win32') ? 'Windows app' : 'Mac app') : 'Source install',
    version: state.version.version,
    onDisk: state.version.onDiskVersion,
    updateStyle: installUpdateStyle(),
  }) : '';
  state.updateRow = { words: line.words, kind: line.kind, waiting: !!verdict && (verdict.kind === 'available' || verdict.kind === 'restart-required'), facts };
  state.mapSettingHtml = '<div id="stg-map" class="stg-anchor" tabindex="-1"><div id="stg-map-host">'
    + mapSettingBodyHtml(mapSettingCache.setting, { loaded: mapSettingCache.loaded }) + '</div></div>';
  state.defaultDomainHtml = renderDefaultDomainBlock();
  return renderGeneral();
}

/** The marker an update line's kind draws (status.js words). */
const UPDATE_MARK = Object.freeze({
  ready: ['ready', 'Up to date'], 'needs-you': ['needs-you', 'Needs you'], error: ['error', 'Failed'],
  unknown: ['unknown', 'Unknown'], working: ['working', 'Checking…'],
});


/**
 * The agents' default domain for writes (was in Settings › Agents' bridge
 * card until v4.17.0; a preference, so it stays in Settings). The same shared
 * listbox, both modes; '' until the reading lands (never a guessed value).
 */
const MCP_DOMAIN_CONSEQUENCE = 'Leave it on “Ask every time” to make the agent name the domain.';

function renderDefaultDomainBlock() {
  if (!state.defaultDomainInfo) return '';
  const domains = Array.isArray(state.defaultDomainInfo.domains) ? state.defaultDomainInfo.domains : [];
  const defaultDomain = state.defaultDomainInfo.defaultDomain || null;
  const cfg = {
    id: 'select-default-domain',
    ariaLabel: 'Default domain for agents’ writes',
    value: defaultDomain || '',
    disabled: !!state.defaultDomainSaving,
    minWidth: 200,
    options: [{ value: '', label: 'Ask every time', typeahead: 'ask' }]
      .concat(domains.map((d) => ({ value: d, label: d }))),
    onChange: (value) => onSaveDefaultDomain(value, myMountToken),
  };
  pendingListboxes.push(cfg);
  return '<div data-stg-default-domain>' +
      kitRow({ title: 'Default domain for agents', meta: 'Where an agent saves when it names no domain',
        control: renderListboxHtml(cfg) }) +
      (state.defaultDomainSaving ? renderStatus({ state: 'neutral', title: 'Saving…' }) : '') +
      (state.defaultDomainError ? renderUserError({ error: state.defaultDomainError, detail: errorDetailOf(state.defaultDomainError) }, { title: 'Not saved' }) : '') +
    '</div>';
}

const mapSettingCache = { setting: { mode: 'auto' }, loaded: false };

// ── AI MODEL & KEYS ────────────────────────────────────────────────────────


function renderAiTab() { return ai().html(); }
let aiPart = null; // views/settings/ai-tab.js, one per visit
function ai() {
  if (!aiPart) aiPart = aiTab({
    app: { openReader, closeReader, isCurrentReader, navigate },
    state: () => state, token: () => myMountToken, current: isCurrentMount, paint: render, paintIdle: renderIdle,
    loadKeys, keysChanged: markSystemCheckStale, askPick: () => { const p = readAskModel(); return p ? p.provider + '|' + p.id : ''; },
    crossBusy: crossWriteBusy, crossTitle: crossWriteTitle, crossBanner: renderCrossWriteBanner,
    listbox: (cfg) => pendingListboxes.push(cfg), loader: (words) => gatedLoader(loadGate, words),
    verifyHtml: renderVerifyBlock, windows: () => typeof browserPlatform === 'function' && browserPlatform() === 'win32',
  });
  return aiPart;
}

/**
 * Verify AI connection (v4.21.0: moved from General's System check to the
 * keys, owner 2026-12-20 — it tells a wrong key from a provider that is down).
 * The same button, confirm, run line and result; one row in the keys card.
 */
function renderVerifyBlock() {
  const verifyRow = kitRow({
    title: 'AI connection',
    meta: 'One tiny paid call to your provider; it asks first, with the price',
    control: '<button type="button" class="btn btn-ai btn-xs" id="btn-verify-ai"' + (state.liveVerifyAttrs || '') + '>' +
      icon('star', 13) + ' Verify AI connection</button>',
  });
  return '<div class="settings-field-block stg-verify" data-stg-verify>' +
      '<div class="stg-card">' + verifyRow + '</div>' +
      (state.liveRunsOnHtml ? '<div class="settings-verify-runs-on">' + state.liveRunsOnHtml + '</div>' : '') +
      (state.liveConfirmOpen ? renderLiveConfirm() : '') +
      (state.live ? renderLiveResult() : '') +
    '</div>';
}


// ── KNOWLEDGE FOLDER ───────────────────────────────────────────────────────

function renderFolderTab() {
  // v4.21.0: the domain list left (Your brain lists
  // every domain with its pages); the count is the folder row's meta.
  const vaultErr = state.config && state.vaultDomainsError
    ? renderUserError({ error: state.vaultDomainsError, detail: errorDetailOf(state.vaultDomainsError) }, { title: 'Could not list your domains' }) : '';
  return renderStorage('') + vaultErr;
}

// ── AGENTS ─────────────────────────────────────────────────────────────────


// ── WIRING ─────────────────────────────────────────────────────────────────

/** Switch to a tab: remember it, paint it (a PRESS paint), focus its tab. */
function switchSettingsTab(id, opts) {
  if (!Object.prototype.hasOwnProperty.call(SECTION_TITLES, id)) return;
  const o = opts || {};
  if (state.section !== id) {
    state.section = id;
    // No reveal animation on a tab switch: a tab panel swaps in place (the
    // Domain page's tabs do the same; motion is nav-v451's to change).
    rememberSettingsTab(id);
    render(myMountToken);
    resetMainScroll();
  }
  ensureSectionData(id, myMountToken, { pressed: true }).catch(reportAsyncActionFailure);
  if (id === 'providers') ensureSectionData('health', myMountToken, { pressed: true }).catch(reportAsyncActionFailure);
  if (o.focus !== false) focusSettingsEl(SETTINGS_TABS_ID + '-tab-' + id, false);
}

/**
 * May an ARRIVAL put focus somewhere? Yes when focus is nowhere (body, none,
 * a removed node) or PARKED: v4.5.1's cross-fade lifts the departing view's
 * column out with the door that was pressed in it and parks focus on #main,
 * marked `data-focus-parked`, exactly so an arrival can still take it
 * (app.js parkFocus; views/domains.js reads the same mark). A control that
 * really holds focus — the rail's Settings button — keeps it.
 */
function arrivalFocusFree(a) {
  if (!a || (typeof document !== 'undefined' && a === document.body)) return true;
  if (a.isConnected === false) return true;
  // A tab of this page that is no longer the shown one (final round 2: the
  // update door pressed while Settings › Trash was open left focus on the
  // Trash tab, now unselected, while General showed).
  if (isUnshownSettingsTab(a)) return true;
  return typeof a.hasAttribute === 'function' && a.hasAttribute('data-focus-parked');
}

/** Is `a` one of Settings' tabs, other than the one shown? */
function isUnshownSettingsTab(a) {
  if (!a || typeof a.id !== 'string') return false;
  const pre = SETTINGS_TABS_ID + '-tab-';
  return a.id.indexOf(pre) === 0 && a.id !== pre + state.section;
}

/**
 * A selector that finds the PRESSED control again after a paint replaced
 * its node (final round 2: most of Settings' buttons carry no id, so focus
 * fell back to the tab). By id when it has one; else by its tag and its
 * data-* attributes, when those name exactly one element. '' when neither
 * does. Pure over the element's attributes.
 */
export function pressedSelector(el) {
  if (!el) return '';
  const q = (v) => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  if (typeof el.id === 'string' && el.id) return '[id=' + q(el.id) + ']';
  const attrs = el.attributes ? Array.from(el.attributes) : [];
  const data = attrs.filter((x) => x && /^data-/.test(x.name) && x.name !== 'data-focus-parked');
  if (!data.length) return '';
  return String(el.tagName || '').toLowerCase() + data.map((x) => '[' + x.name + '=' + q(x.value) + ']').join('');
}

/** The element a pressed selector names, when it names exactly one. */
function pressedElement(sel) {
  if (!sel || typeof document === 'undefined') return null;
  let all;
  try { all = document.querySelectorAll(sel); } catch { return null; }
  return all && all.length === 1 ? all[0] : null;
}

/** Focus an element; returns whether it took focus. */
function focusSettingsNode(el) {
  if (!el || typeof el.focus !== 'function') return false;
  try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  return document.activeElement === el;
}

/** Focus an element by id; returns whether it took focus. */
function focusSettingsEl(id, scroll) {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById(id);
  if (!el || typeof el.focus !== 'function') return false;
  try { el.focus({ preventScroll: !scroll }); } catch { el.focus(); }
  if (scroll && typeof el.scrollIntoView === 'function') { try { el.scrollIntoView({ block: 'center' }); } catch { /* old engine */ } }
  return document.activeElement === el;
}

/**
 * Wire the page around the tabs. Runs after every paint (wireGlobalListeners)
 * on fresh nodes, so nothing here is bound twice.
 */
function wireSettingsPage() {
  if (typeof document === 'undefined') return;
  const head = document.querySelector('.stg-head');
  if (head) wireTabs(head, (id) => switchSettingsTab(id));
  // The folds' open state survives a repaint (and the all-models fold draws its body only while open).
  document.querySelectorAll('details[data-fold-key="stg-checks"]').forEach((el) => {
    el.addEventListener('toggle', () => { state.checksOpen = !!el.open; });
  });
  // Open Sync, beside the refusal that names it.
  document.querySelectorAll('[data-stg-act="open-sync"]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('sync'));
  });
  // (The notice's own Connect an agent is wired by wireInstallListeners, which
  // runs on Agents in both modes.)
  // A provider's kit Row: open today's key row in place (Simple).
  // NEVER BODY, AND NEVER AN INVISIBLE PANEL (audit minor 1). A press that
  // repainted the column and took its control away — or disabled it while it
  // works (Check for updates, System check, Test connection, a token save) —
  // leaves focus on body. It goes, in order, to: the control the press named
  // next (`state.stgFocusNext`: a key row's kit button after Cancel/Save),
  // the pressed control again if it is back and enabled, else the shown tab
  // (a visible focus ring). The tabpanel (tabindex -1, no outline) is never
  // the target. A press is remembered for 20 s, so a paint that lands when a
  // slow check ends still finds it.
  const root = document.getElementById('view-root');
  if (root && !root.__stgPressWired) {
    root.__stgPressWired = true;
    const mark = (e) => {
      state.stgPressedAt = Date.now();
      const t = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('button, input, [role="tab"]') : null;
      state.stgPressedId = t ? (pressedSelector(t) || null) : null;
    };
    root.addEventListener('click', mark, true);
    root.addEventListener('keydown', (e) => { if (e && (e.key === 'Enter' || e.key === ' ')) mark(e); }, true);
  }
  const lostFocus = () => !document.activeElement || document.activeElement === document.body
    || (typeof document.activeElement.isConnected === 'boolean' && !document.activeElement.isConnected);
  // Focus the fallback put on the tab is still "ours" to move on: a later
  // paint may hand it to the control the press named, or back to the pressed
  // control once it is enabled again (a check that disabled its own button).
  // By ID: every paint replaces the tab's node (focus is restored onto the
  // new one by id), so a node reference would never match again.
  const onFallback = () => !!state.stgFallbackId && !!document.activeElement && document.activeElement.id === state.stgFallbackId;
  if (state.stgFocusNext) {
    // One paint's hint: used now or never (a later paint must not move focus).
    const sel = state.stgFocusNext;
    state.stgFocusNext = null;
    if (lostFocus() || onFallback()) {
      // AFTER the paint: render() runs inside preserveMainScroll, which puts
      // focus back by id (the tab's) once this wiring returns — a focus taken
      // here, synchronously, would be undone by it.
      const token = myMountToken;
      Promise.resolve().then(() => {
        if (!isCurrentMount(token)) return;
        const next = document.querySelector(sel);
        if (next && typeof next.focus === 'function' && !next.disabled && (lostFocus() || onFallback())) {
          try { next.focus({ preventScroll: true }); } catch { next.focus(); }
          state.stgFallbackId = null;
        }
      });
    }
  }
  if (state.stgPressedAt && Date.now() - state.stgPressedAt < 20000 && (lostFocus() || onFallback())) {
    // `stgPressedId` is a selector (pressedSelector): the pressed control is
    // found again by its id, or by its data-* attributes when it has no id.
    const sel = state.stgPressedId;
    const back = pressedElement(sel);
    if (back && !back.disabled && onFallback()) {
      // Back to the pressed control once it is enabled again — after the
      // paint, for the reason above.
      const token = myMountToken;
      Promise.resolve().then(() => { if (isCurrentMount(token) && onFallback() && focusSettingsNode(pressedElement(sel))) state.stgFallbackId = null; });
    } else if (back && !back.disabled) {
      // After the paint too: preserveMainScroll puts focus back by id once
      // this wiring returns, which would undo a focus taken here on a node
      // with no id.
      const token = myMountToken;
      focusSettingsNode(back);
      Promise.resolve().then(() => {
        if (!isCurrentMount(token)) return;
        const again = pressedElement(sel);
        if (again && !again.disabled && document.activeElement !== again && (lostFocus() || onFallback())) focusSettingsNode(again);
        state.stgFallbackId = null;
      });
    } else if (lostFocus() && focusSettingsEl(SETTINGS_TABS_ID + '-tab-' + state.section, false)) state.stgFallbackId = document.activeElement ? document.activeElement.id : null;
  }
  landDoor();
  // The typical-article price is read once per model and domain.
}

/**
 * A DOOR'S LANDING, after a paint (split out of wireSettingsPage in final
 * round 2 so scripts/test-settings-doors.js §8 can run it).
 */
function landDoor() {
  // A DOOR'S LANDING (audit M5, minor 3). Every door but the rail's own
  // press arrives from another view whose button went with it, so focus is
  // on body: it is put on the element the door names (an anchor, tabindex -1,
  // scrolled with its heading in view by its scroll-margin) or, with no
  // anchor, on the shown tab. A control that still holds focus (the rail's
  // Settings button) keeps it. The re-scroll that follows the reads landing
  // above the anchor stops the moment the user scrolls, presses or types.
  if (state.landFocusPending) {
    const a = document.activeElement;
    const lost = arrivalFocusFree(a);
    if (!state.landAnchor) {
      state.landFocusPending = false;
      if (lost) focusSettingsEl(SETTINGS_TABS_ID + '-tab-' + state.section, false);
      // The same reclaim as the anchor's (below), once the shell has painted.
      if (lost && typeof setTimeout === 'function') {
        const token = myMountToken;
        setTimeout(() => {
          if (isCurrentMount(token) && isUnshownSettingsTab(document.activeElement)) focusSettingsEl(SETTINGS_TABS_ID + '-tab-' + state.section, false);
        }, 0);
      }
    }
  }
  if (state.landAnchor) {
    const el = document.getElementById(state.landAnchor);
    if (el) {
      const id = state.landAnchor;
      const token = myMountToken;
      let userMoved = false;
      const stop = () => { userMoved = true; };
      const bring = () => {
        if (!isCurrentMount(token) || userMoved) return;
        const t = document.getElementById(id);
        if (t) { try { t.scrollIntoView({ block: 'start' }); } catch { /* old engine */ } }
        // The shell puts focus back by id after a paint, so a tab that was
        // focused before the door (Trash, while the door opened General) can
        // take it again: it is not this page's shown tab, so the door's
        // element takes it back (final round 2).
        if (t && isUnshownSettingsTab(document.activeElement)) { try { t.focus({ preventScroll: true }); } catch { t.focus(); } }
      };
      bring();
      const a = document.activeElement;
      if (state.landFocusPending && arrivalFocusFree(a)) {
        try { el.focus({ preventScroll: true }); } catch { el.focus(); }
      }
      state.landFocusPending = false;
      // The shell's arrival and the reads still landing above it (a banner,
      // the price) can move the column after this paint; the door is brought
      // into view again once they have settled — unless the user moved first.
      if (typeof setTimeout === 'function' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        const opts = { capture: true, once: true, passive: true };
        for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(ev, stop, opts);
        setTimeout(bring, 300);
        setTimeout(bring, 1000);
        setTimeout(() => { for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.removeEventListener(ev, stop, opts); }, 1100);
      }
      state.landAnchor = null;
    } else if (++state.landTries > 40) { state.landAnchor = null; state.landFocusPending = false; }
  }
}

// ── General ──────────────────────────────────────────────────────────────
//
// ── FOUR BLOCKS, AND NOT ONE OF THEM IS A STEP (v3.54.0) ─────────────────
//
// This section used to be four `.settings-field-block`s in a flex column,
// each opening with a paragraph of 29 to 58 words, sitting in a `gap: 24px`
// container with nothing between them but that gap. The maintainer's verdict
// on the same shape one screen over (Providers & keys, v3.53.0) was "a sea of
// information"; the remedy there was the block — a rule, a bold title, a lede
// of at most twenty visible words, and everything longer behind the ⓘ or
// deleted outright. This is that remedy applied here, through the SAME
// `settingsBlock` helper rather than a second look-alike.
//
// EVERY BLOCK PASSES `null` FOR THE NUMERAL. Providers & keys reads top to
// bottom as a sequence and its numerals are part of what it is saying.
// Software update, Appearance, System check and Setup guide are four
// unrelated facilities you visit in whatever order you need them; numbering
// them would claim an order this page does not have. `settingsBlock(null, …)`
// also zeroes the 32px indent that exists only to clear a numeral.
//
// THE CONCATENATION IS BARE, with no `.settings-section` wrapper. That
// wrapper was `display: flex; gap: 24px`, and the blocks now carry their own
// `24 | 1px | 24` rhythm through `.settings-job-block + .settings-job-block`
// — keeping both would have stacked a 24px flex gap on top of a 24px margin
// and produced 73px between blocks. `renderProviders` concatenates bare for
// exactly this reason; this now matches it.
//
// WHAT DID NOT MOVE BEHIND A FOLD. The menu bar's failure-mode paragraph
// ("If the icon does not appear…") stays visible whenever the icon is on, and
// so does the per-mode consequence line. v3.16.1's rule: a warning behind a
// click is not a warning, and this one exists precisely because macOS gives
// an app no way to tell the user WHICH of three things ate its icon.

function renderGeneral() {
  // Re-checking mid-install would race the very process being replaced.
  const updatesBusy = updatesAreBusy(state, inAppUpdate);
  const installerMode = installUpdateStyle() === 'download-installer';
  const mark = explainerMark('settings-update-recovery-info',
    installerMode ? 'settings.update-recovery-installer' : 'settings.update-recovery');
  const quick = state.quick;
  const summary = quick && !quick.error ? quick.summary : null;
  const u = (typeof state !== 'undefined' && state && state.updateRow) || { words: '', kind: null, waiting: false, facts: '' };

  // ── This app: ONE row (v4.21.0). The marker is the state; while an update
  // waits there is no marker and no Check button: the install box below holds
  // the one button (owner, 2026-12-20).
  const mk = !u.waiting ? (UPDATE_MARK[u.kind] ? marker(UPDATE_MARK[u.kind][0], { word: UPDATE_MARK[u.kind][1] }) : marker('off', { word: 'Not checked' })) : '';
  // This install's facts (kind, version on disk and running, where updates come from) end the ⓘ's panel: one press, no check to run first.
  const recovery = markWith(mark, u.facts ? '<p class="stg-sentence" data-stg-install-facts>' + escapeHtml(u.facts) + '</p>' : '');
  const checkBtn = u.waiting ? '' :
    '<button type="button" class="btn btn-secondary btn-xs" id="btn-check-updates"' + (updatesBusy ? ' disabled' : '') + '>' +
      (state.updateChecking ? 'Checking…' : 'Check for updates') + '</button>';
  const updateRow = kitRow({
    title: 'Software update', info: recovery.btn, wrapMeta: true,
    metaHtml: '<span data-stg-update-state>' + escapeHtml(u.words) + '</span>',
    status: mk, control: checkBtn,
  });
  const updates =
    '<div class="settings-field-block" id="block-updates">' +
      '<div class="stg-card">' + updateRow + '</div>' +
      recovery.panel +
      renderUpdateStatus() +
    '</div>';

  // ── Appearance: text size, the map, the menu bar icon — one card of rows.
  const appearance =
    '<div class="stg-card">' +
      renderTextSize() +
      ((typeof state !== 'undefined' && state && typeof state.mapSettingHtml === 'string') ? state.mapSettingHtml : '') +
      renderBackgroundMode() +
    '</div>' + renderBackgroundModeAfter();

  // ── Agents: the default domain.
  const agents = (typeof state !== 'undefined' && state && state.defaultDomainHtml)
    ? '<div class="stg-card">' + state.defaultDomainHtml + '</div>' + renderDescription(MCP_DOMAIN_CONSEQUENCE) : '';

  // ── System check: one row; its results (an outcome) under the card, both modes.
  const checkMk = summary ? (summary.fail ? marker('error', { word: 'Failed' }) : summary.warn ? marker('needs-you', { word: 'Needs you' }) : marker('ready', { word: 'Works' })) : '';
  const checkRow = kitRow({
    title: 'System check',
    meta: 'Free, instant, never reads your knowledge',
    status: checkMk,
    control: '<button type="button" class="btn btn-secondary btn-xs" id="btn-run-quick-check"' + (state.quickLoading ? ' disabled' : '') + '>' +
      (state.quickLoading ? 'Scanning…' : 'Run system check') + '</button>',
  });
  const checkBody =
    '<div class="settings-field-block">' +
      '<div class="stg-card">' + checkRow + '</div>' +
      (summary ? renderQuickSummary(quick) : '') +
      (quick && quick.error ? '<div class="settings-inline-error">' + escapeHtml(quick.error) + '</div>' + errorDetailHtml(quick.error) : '') +
    '</div>';

  return (
    '<div id="stg-updates" class="stg-anchor" tabindex="-1">' +
      settingsBlock(null, 'updates', 'This app', '', updates, 'settings.update') +
    '</div>' +
    settingsBlock(null, 'appearance', 'Appearance', '', appearance, 'settings.appearance') +
    (agents ? settingsBlock(null, 'default-domain', 'Agents', '', agents, null) : '') +
    settingsBlock(null, 'system-check', 'Checks', '', checkBody, 'settings.system-check')
  );
}

/**
 * Text size — one app-wide scale over the type ramp.
 *
 * The presets and their numbers live in app.js (fontScaleOptions), NOT here:
 * this view renders whatever the shell offers, so adding or re-tuning a
 * preset is one edit in one file and cannot leave a control listing an
 * option the shell does not know. The hint under each name is the trade
 * being made, in the user's terms — this setting exists to spend screen
 * space on legibility, and saying which direction each option goes is the
 * whole point of naming them rather than showing percentages.
 *
 * `currentFontScale()` is the shell's, not a local copy, so the active
 * marking is right on the first render after a reload with no extra load.
 */
function renderTextSize() {
  const active = currentFontScale();
  // v4.21.0: the kit's segmented control (it was a private `fs-seg-btn` strip
  // beside the kit one the map uses). `data-font-scale` keeps the one wiring.
  const seg = segmented({ id: 'stg-text-size', label: 'Text size', active,
    items: fontScaleOptions().map(([id, label]) => ({ id, label })) })
    .replace(/data-kit-seg="([a-z]+)"/g, 'data-kit-seg="$1" data-font-scale="$1"');
  return kitRow({ title: 'Text size', control: seg });
}

/**
 * Menu bar — the app's background mode.
 *
 * ── LABELLED AROUND THE USER'S QUESTION, NOT THE CONFIG KEY'S ─────────────
 * The stored field is `backgroundMode` and its values are `window` / `tray` /
 * `tray-only`, because that is what the desktop shell has to decide. The
 * thing the user is looking for in Settings is *"do I get a menu bar icon"*,
 * so the control says Off / On / On, and hide the Dock icon. Same field, and
 * the label answers the question that brought them here.
 *
 * ── THE OPTIONS COME FROM THE SERVER, THE LABELS FROM HERE ────────────────
 * `backgroundModes` rides along on `GET /api/config`, so this control offers
 * exactly what this build's `BACKGROUND_MODES` table defines and can never
 * present an option the POST would refuse. The labels are local because they
 * are copy, not data — and a mode this build has no copy for renders under
 * its own id rather than being dropped, so a newer server can never make an
 * option silently disappear from the picker.
 *
 * ── THE WARNING IS IN THE COPY DELIBERATELY ───────────────────────────────
 * There are three separate ways a new menu bar icon silently fails to appear
 * on a modern Mac — pushed off the edge behind the notch, filed away by a
 * menu bar organiser, or withheld by the OS menu-bar-items permission — and
 * macOS gives an app NO way to find out which happened. So the setting says
 * so itself. A feature that looks broken with no explanation is worse than
 * one that names its own failure mode up front.
 *
 * ── IT SAYS WHERE IT APPLIES, RATHER THAN HIDING ITSELF ───────────────────
 * A browser install has no menu bar presence at all. The control is still
 * rendered, and says so: gating it would mean picking a proxy signal for
 * "packaged" — `updateStyle` is the only one this view has — and using an
 * UPDATE capability to decide a MENU BAR question is a category error that
 * would read as fact to the next person. Honest copy costs one sentence.
 *
 * ── NO `title=` ON THE SEGMENTS, AND A RATCHET IS WHY ─────────────────────
 * The first draft put each option's consequence in a `title=` tooltip, the
 * same shape renderTextSize() uses. `scripts/test-next-title-affordances.js`
 * went red on it — settings.js was already AT its hover-only ceiling — and
 * the ratchet was right rather than merely in the way: a tooltip is hover-only
 * and reaches nobody on a keyboard or a touch screen, and the consequence
 * being described here ("The Curator leaves the Dock") is the one a user most
 * needs to read BEFORE clicking.
 *
 * So the ACTIVE mode's consequence is rendered as visible text under the
 * control instead. That is strictly better than the tooltip it replaced: it
 * is reachable by everyone, and it puts the sentence in front of the user at
 * the moment it applies to them rather than only when they hover the option
 * they have not chosen.
 */
const BACKGROUND_MODE_LABELS = {
  window:      ['Off',                    'No menu bar icon. The Dock icon and the window behave exactly as they do now.'],
  tray:        ['On',                     'A menu bar icon, alongside the Dock icon. It says what needs you, who is working where, and when your other computers and your team were last heard from.'],
  'tray-only': ['On, hide the Dock icon', 'Menu bar only. The Curator leaves the Dock — reopen the window from the menu bar icon.'],
};

// WINDOWS (2026-11-20): the same three modes in Windows' own words — the
// notification-area (tray) icon and the taskbar button, never the menu bar or
// the Dock. The config key and its values are unchanged; only the words differ.
// Whether 'tray-only' exists on Windows is the server's mode list's call (the
// desktop shell's); a list without it renders as the segmented fallback.
const BACKGROUND_MODE_LABELS_WIN32 = {
  window:      ['Off',                         'No tray icon. The taskbar button and the window behave exactly as they do now.'],
  tray:        ['On',                          'A tray icon, alongside the taskbar button. It says what needs you, who is working where, and when your other computers and your team were last heard from.'],
  'tray-only': ['On, hide the taskbar button', 'Tray only. The Curator leaves the taskbar — reopen the window from the tray icon.'],
};
const BACKGROUND_MODE_WORDS_WIN32 = {
  label: 'Tray icon',
  switchLabel: 'Show the tray icon',
  hideLabel: 'Hide the taskbar button while it is showing',
  hint: 'Shows what your agents just saved. Windows app only.',
  failNote: 'If the icon does not appear: Windows may have put it with the hidden icons. Click the ^ arrow beside ' +
    'the clock, and drag the icon onto the taskbar to keep it in view.',
};

function backgroundModeFacts() {
  const platform = typeof browserPlatform === 'function' ? browserPlatform() : 'darwin';
  const W = platform === 'win32' ? BACKGROUND_MODE_WORDS_WIN32 : null;
  const LABELS = W ? BACKGROUND_MODE_LABELS_WIN32 : BACKGROUND_MODE_LABELS;
  const cfg = state.config;
  const modes = (cfg && Array.isArray(cfg.backgroundModes) && cfg.backgroundModes.length)
    ? cfg.backgroundModes
    : null;
  const active = cfg && typeof cfg.backgroundMode === 'string' ? cfg.backgroundMode : null;
  // The switch + "hide the Dock icon" pair is drawn only when this build
  // offers EXACTLY the three known modes (or, on Windows, exactly window/tray);
  // anything else falls back to one segmented button per mode, so a newer
  // server can never make an option silently disappear.
  const PAIR_MODES = ['window', 'tray', 'tray-only'];
  const SWITCH_ONLY_MODES = ['window', 'tray'];
  const switchOnly = !!W && !!modes && modes.length === SWITCH_ONLY_MODES.length
    && SWITCH_ONLY_MODES.every((m) => modes.indexOf(m) !== -1);
  const usePair = switchOnly || (!!modes && modes.length === PAIR_MODES.length
    && PAIR_MODES.every((m) => modes.indexOf(m) !== -1));
  return { W, LABELS, modes, active, switchOnly, usePair };
}

const MENU_BAR_FAIL_NOTE = 'If the icon does not appear: look behind the notch, in a menu bar organiser such as Bartender or Ice, and under System Settings → Privacy & Security. macOS does not say which.';

function switchHtml(on, attrs) {
  return '<button type="button" role="switch" class="cur-switch" aria-checked="' + (on ? 'true' : 'false') + '"' + attrs +
    (state.backgroundModeSaving ? ' disabled' : '') + '><span class="cur-switch-knob"></span></button>';
}

/**
 * Menu bar icon — v4.21.0: kit rows in the Appearance card. The icon's switch
 * on its row; "Hide the Dock icon" a SWITCH on its own row under it (it was a
 * checkbox beside the switch). The fail note stays VISIBLE while the icon is
 * on (v3.16.1: a warning behind a click is not a warning), shortened, under
 * the card (renderBackgroundModeAfter).
 */
function renderBackgroundMode() {
  const { W, LABELS, modes, active, switchOnly, usePair } = backgroundModeFacts();
  const title = W ? W.label : 'Menu bar icon';
  const meta = W ? 'Shows what your agents just saved · Windows app only' : 'Shows what your agents just saved · Mac app only';
  const on = active !== null && active !== 'window';
  const hideDock = active === 'tray-only';
  let control = '';
  if (usePair && active !== null) {
    control = '<span class="visually-hidden" id="bgmode-switch-label">' + (W ? W.switchLabel : 'Show the menu bar icon') + '</span>' +
      switchHtml(on, ' aria-labelledby="bgmode-switch-label" data-background-mode="' + (on ? 'window' : 'tray') + '"');
  } else if (!usePair && modes) {
    control = '<div class="theme-segmented bgmode-segmented" role="group" aria-label="' + title + '">' + modes.map((id) => {
      const [label] = LABELS[id] || [id];
      const sel = id === active;
      return '<button type="button" class="theme-seg-btn bgmode-seg-btn' + (sel ? ' active' : '') + '"' +
        ' data-background-mode="' + escapeHtml(id) + '" aria-pressed="' + (sel ? 'true' : 'false') + '"' +
        (state.backgroundModeSaving ? ' disabled' : '') + '>' + escapeHtml(label) + '</button>';
    }).join('') + '</div>';
  }
  const dock = (usePair && active !== null && on && !switchOnly)
    ? '<div class="stg-indent">' + kitRow({
        title: W ? W.hideLabel : 'Hide the Dock icon while it is showing',
        control: '<span class="visually-hidden" id="bgmode-hide-label">' + (W ? W.hideLabel : 'Hide the Dock icon while it is showing') + '</span>' +
          switchHtml(hideDock, ' aria-labelledby="bgmode-hide-label" data-background-mode="' + (hideDock ? 'tray' : 'tray-only') + '"'),
      }) + '</div>'
    : '';
  return '<div id="block-background-mode">' + kitRow({ title, meta, control }) + dock + '</div>';
}

/** Under the Appearance card: the menu bar's error, the chosen mode's line
 *  (segmented fallback only) and, while the icon is on, its fail note. */
function renderBackgroundModeAfter() {
  const { W, LABELS, active, usePair } = backgroundModeFacts();
  const chosen = !usePair && active && LABELS[active] ? LABELS[active][1] : null;
  return (state.backgroundModeError
      ? '<div class="settings-inline-error">' + escapeHtml(state.backgroundModeError) + '</div>' + errorDetailHtml(state.backgroundModeError)
      : '') +
    (chosen ? '<p class="settings-hint-text">' + escapeHtml(chosen) + '</p>' : '') +
    (active && active !== 'window'
      ? '<p class="settings-hint-text settings-fail-note">' + escapeHtml(W ? W.failNote : MENU_BAR_FAIL_NOTE) + '</p>'
      : '');
}

function renderUpdateStatus() {
  // The in-app updater owns the panel outright while it is running, for the
  // same reason the git flow does below: a live install must never be redrawn
  // as a stale "Update available" banner underneath the process replacing
  // itself. It is checked FIRST because it is the only one of the two that can
  // still be running after a navigate-away and a return.
  if (inAppUpdate) return renderInAppUpdate();

  if (state.updatePhase === 'applying') {
    return box('', 'Installing…', 'Getting the published version and installing dependencies. This can take a minute. Don’t quit the app.');
  }
  if (state.updatePhase === 'restarting') {
    const r = state.updateResult || {};
    return box('',
      'Restarting…',
      'Update installed. Waiting for the app to come back, then this page reloads itself.' +
        (r.from && r.to ? '<span class="upd-detail upd-sha">' + escapeHtml(r.from) + ' → ' + escapeHtml(r.to) + '</span>' : ''),
      r.partial && r.warning ? r.warning : null,
      state.updateRestartHint
        ? ((typeof browserPlatform === 'function' && browserPlatform() === 'win32')
          // The Windows browser install has no Dock: its own shortcuts start and stop it.
          ? 'The app hasn’t answered yet. If it doesn’t come back on its own, use Stop The Curator on your desktop or in the Start menu, then open The Curator again.'
          : 'The app hasn’t answered yet. If it doesn’t come back on its own, right-click the Dock icon → Quit, then re-open The Curator.')
        : null);
  }
  if (state.updatePhase === 'failed') {
    return box('upd-bad', 'Update failed', escapeHtml(state.updateError || 'Unknown error.'),
      null, 'Nothing was restarted. You can try again, or update by hand from your checkout.', null,
      errorDetailHtml(state.updateError));
  }

  const v = classifyUpdate(state.updateCheck, state.version);

  if (v.kind === 'idle') return '';
  // v4.6.0: on the object page the row's state line already says "You’re up
  // to date · running …" (state.onPage is set only there); a suite that
  // lifts this function alone still gets its box.
  if (v.kind === 'current' && state.onPage === true) return '';
  if (v.kind === 'error') return box('upd-bad', 'Couldn’t check for updates', escapeHtml(v.message));

  if (v.kind === 'restart-required') {
    return box('upd-attention',
      'Restart needed',
      'The files on disk are already v' + escapeHtml(String(v.onDisk)) + ', but the running app is still v' +
        escapeHtml(String(v.running)) + '. There is nothing to download — it just needs to restart.',
      null, null,
      '<button type="button" class="btn btn-primary btn-xs" id="btn-update-restart">Restart now</button>');
  }

  if (v.style === 'download-installer') {
    // The two facts this function must NOT read for itself. It is extracted by
    // brace-matching and executed standalone by scripts/test-update-installer.js
    // §8c, so a module-level free variable inside it is a ReferenceError in the
    // suite rather than a wrong answer in the app — and, more importantly, a
    // render function that reaches outside its arguments for state is one that
    // cannot be reasoned about from its call site. Called with NO second
    // argument (the pre-existing suite's shape), both flags read false and the
    // function returns exactly what it returned before this change.
    return renderInstallerUpdateStatus(v, { canInstall: updaterAttached === true, busy: crossWriteBusy() });
  }

  if (v.kind === 'local-ahead') {
    // The maintainer's own state: a release committed locally and not yet
    // pushed. The route's updateAvailable is true here purely because the
    // versions DIFFER, so the naive banner offered to "update" the checkout
    // backwards onto the older published tree. Say what is actually true.
    return box('upd-good',
      'This copy is ahead of the published version',
      'You’re running v' + escapeHtml(String(v.current)) + '; the published version is v' + escapeHtml(String(v.latest)) +
        '. There is nothing to install — installing would replace your newer files with the older published ones.',
      null,
      'If this is your own unpushed work, push it; the check will agree once it’s published.');
  }

  if (v.kind === 'current') {
    return box('upd-good', 'You’re up to date', 'Running v' + escapeHtml(String(v.current)) + '.');
  }

  const label = v.versionsDiffer
    ? 'v' + escapeHtml(String(v.current)) + ' → v' + escapeHtml(String(v.latest))
    : 'v' + escapeHtml(String(v.current)) +
      (v.localCommit && v.remoteCommit
        ? ' <span class="upd-sha">' + escapeHtml(v.localCommit) + ' → ' + escapeHtml(v.remoteCommit) + '</span>'
        : ' (newer commits published)');
  // WHY THE REASON IS VISIBLE AND NOT A TOOLTIP. It used to be
  // `title="Wait for the running ingest or sync to finish"` on the button —
  // and the button is `disabled` at exactly the moment that string exists, so
  // it was removed from the tab order and the only way to read it was to hover
  // it with a mouse. box()'s `warningText` slot renders it as text, in the same
  // card, for everyone. Same rule as renderCrossWriteBanner directly above.
  const updBusy = crossWriteBusy();
  return box('upd-attention', 'Update available', label,
    updBusy ? 'Wait for the source being added, or the backup, to finish before installing.' : null,
    'Installing replaces the app’s program files and restarts it. Your knowledge folder, keys and Backup settings are untouched.',
    '<button type="button" class="btn btn-primary btn-xs" id="btn-apply-update"' + (updBusy ? ' disabled' : '') + '>Install update</button>');
}


/**
 * The whole in-app update flow, as one status box.
 *
 * FIVE STATES, and no two of them say the same thing:
 *
 *   streaming       the ring, one sentence per phase, real bytes while
 *                   downloading
 *   staged          downloaded and verified, NOTHING REPLACED YET, one
 *                   button to finish
 *   relaunching     the swap is happening; this page reloads itself
 *   install-failed  a named reason, what was NOT changed, and two ways out
 *
 * WHY THE RING AND NOT A LINEAR BAR. The linear bar this app used to have was
 * deliberately removed (see views/ingest.css) in favour of
 * shared/progress-ring.js, which is the design system's own progress
 * component. Reusing it buys three things that matter here and would each have
 * to be re-decided for a new bar: the outer ring refuses to fill for a phase
 * that reports nothing; the inner orbit is the liveness cue during the long
 * silent minutes of a download; and its `prefers-reduced-motion` behaviour is
 * already the deliberate one — it drops the ROTATION and substitutes a 2.6s
 * opacity breath, keeping a liveness signal rather than freezing the only
 * moving thing on screen. A download is exactly the class the ingest ring's
 * exception was written for, so it inherits the same answer, and this change
 * adds NO new animation anywhere.
 */
function renderInAppUpdate() {
  const u = inAppUpdate;
  // The releases page, from whatever the SERVER last said it was — the failure
  // body carries it, and so does the check. Never a literal in this file: a URL
  // hardcoded on the client is a second copy of a fact the route already owns,
  // and it would go on rendering a link to the wrong place after the route
  // moved. When neither source has one, no link is rendered rather than a
  // guessed one.
  const page = (u.failure && typeof u.failure.releasesPageUrl === 'string' && u.failure.releasesPageUrl)
    || (state.updateCheck && typeof state.updateCheck.releasesPageUrl === 'string' && state.updateCheck.releasesPageUrl)
    || null;
  const releasesLink = (label) => (page
    ? '<a class="btn btn-secondary btn-xs" href="' + escapeHtml(page) +
      '" target="_blank" rel="noopener noreferrer">' + escapeHtml(label) + '</a>'
    : '');

  if (u.phase === 'install-failed') {
    const f = u.failure || {};
    // `f.error` is the sentence the ENGINE wrote for this reason, relayed by
    // the route. The reason CODE is deliberately not rendered: a slug beside a
    // sentence is an internal identifier shown to a person, which is the
    // v3.31.0 defect this release exists to undo. It stays on the wire for
    // branching and for logs.
    return box('upd-bad', 'Update didn’t finish',
      escapeHtml(f.error || 'The update stopped before it finished, and nothing was replaced.'),
      null,
      f.hint || null,
      '<button type="button" class="btn btn-primary btn-xs" id="btn-inapp-retry">Try again</button>' +
      releasesLink('Open the download page'));
  }

  if (u.phase === 'staged') {
    // NOT "installed", and not "done". The bundle is verified and sitting
    // beside the running app; the swap has not happened. This state is
    // reachable two ways — the finish step was refused because a write was in
    // flight, or the page was reloaded mid-download — and in both cases the
    // honest sentence is the same one.
    const f = u.failure;
    // THE WINDOWS APP'S CHOICE (in-use-by-ai-app). An AI app such as Claude
    // Desktop keeps a copy of The Curator running as its connection, so the
    // installer cannot replace the app. The failure sentence already says to
    // quit that app; when the updater also offered to close the connection
    // itself, that is a second button in the same card, with what it does in
    // plain words beside it. Nothing behind a chevron.
    const canStop = !!(f && f.canStopConnections === true && Number.isInteger(f.connections) && f.connections > 0);
    const stopHint = canStop
      ? 'Or choose Close the connection and update: The Curator ends ' +
        (f.connections === 1 ? 'the agent harness’s connection to it' : 'the ' + f.connections + ' agent harness connections to it') +
        ', then installs. To use The Curator from that app again afterwards, quit the app and open it again. ' +
        'Your knowledge folder, API keys and Backup settings are untouched.'
      : 'Your knowledge folder, API keys and Backup settings are untouched.';
    return box('upd-attention',
      'Update ready to install',
      (u.version ? 'v' + escapeHtml(String(u.version)) + ' has been' : 'The update has been') +
        ' downloaded and checked. The Curator hasn’t changed yet — finishing takes a few seconds and restarts the app.' +
        (u.warning ? '<span class="upd-detail">' + escapeHtml(String(u.warning)) + '</span>' : ''),
      f ? f.error : null,
      stopHint,
      '<button type="button" class="btn btn-primary btn-xs" id="btn-inapp-finish">Restart and finish</button>' +
      (canStop ? '<button type="button" class="btn btn-secondary btn-xs" id="btn-inapp-finish-stop">Close the connection and update</button>' : ''));
  }

  if (u.phase === 'relaunching') {
    // "No warning to click through" is MEASURED, not hopeful: a DMG stamped by
    // a browser download yields a quarantined app, while the same DMG fetched
    // by the app's own `fetch()` yields an unquarantined one — so there is no
    // Gatekeeper prompt and no Privacy & Security detour. Saying it is worth a
    // line, because that detour is most of the difference from the manual
    // flow this release replaces.
    // WINDOWS: "no security warning" is measured on the Mac only (an in-app
    // download carries no Mark-of-the-Web, so SmartScreen SHOULD stay quiet,
    // but nobody has seen it on a PC yet), so the Windows sentence does not
    // claim it; and the app is reopened from the Start menu, not Applications.
    const winUpdate = (typeof browserPlatform === 'function' && browserPlatform() === 'win32');
    return box('', 'Restarting',
      winUpdate
        ? 'The new version is in place. Waiting for The Curator to come back, then this page reloads itself.'
        : 'The new version is in place. Waiting for The Curator to come back, then this page reloads itself — ' +
          'with no security warning to click through.',
      null,
      u.restartHint
        ? (winUpdate
          ? 'The app hasn’t answered yet. If it doesn’t come back on its own, open The Curator again from the Start menu.'
          : 'The app hasn’t answered yet. If it doesn’t come back on its own, open The Curator again from your Applications folder.')
        : null);
  }

  // streaming
  const job = u.job || { phase: 'resolving' };
  // WINDOWS: the phases whose Mac sentence is not true on a PC (nothing is
  // unpacked beside the app there). Guarded with typeof like every platform
  // read in this file, because suites lift this renderer without them.
  const winPhases = (typeof browserPlatform === 'function' && browserPlatform() === 'win32'
    && typeof UPDATE_PHASE_COPY_WIN32 === 'object') ? UPDATE_PHASE_COPY_WIN32 : null;
  const copy = (winPhases && Object.hasOwn(winPhases, job.phase) && winPhases[job.phase])
    || UPDATE_PHASE_COPY[job.phase] || UPDATE_PHASE_COPY.resolving;
  const pos = updateRingPosition(job);
  const sub = updateProgressSublabel(job);
  const ring = progressRingHtml({
    stages: UPDATE_RING_STAGES,
    stage: pos.stage,
    stageProgress: pos.stageProgress,
    size: 48,
    tone: 'accent',
    label: copy.headline + '…',
    sublabel: sub || '',
    // 'stage' rather than 'value': the centre says "2/5", which is the one
    // number a five-segment ring can carry without competing with the byte
    // figures on the sublabel line. Two different percentages on one control
    // is how a display comes to contradict itself.
    center: 'stage',
  });
  return box('',
    copy.headline,
    '<div class="upd-progress">' + ring + '</div>' +
      '<span class="upd-detail">' + escapeHtml(copy.body) + '</span>',
    null,
    'Don’t quit The Curator until it finishes.');
}

/**
 * The `download-installer` half of the status box.
 *
 * ── WHY A LINK AND NOT A BUTTON ────────────────────────────────────────────
 *
 * There is no button here that starts anything, because the app cannot start
 * anything: it has no signed updater, so it can only say what exists and open
 * the page. An `<a target="_blank" rel="noopener noreferrer">` is the honest
 * control for that — it looks like what it does, the middle-click and
 * copy-link affordances a user expects from a link keep working, and in the
 * packaged app `desktop/main.js`'s `setWindowOpenHandler` turns it into
 * `shell.openExternal`, i.e. the user's own browser rather than a second
 * Electron window with no chrome.
 *
 * ── WHY THE PRE-RELEASE FLAG IS SHOWN AND NOT HIDDEN ───────────────────────
 *
 * The server picks the newest release that actually carries an installer,
 * pre-release or not — measured, because the ONLY release carrying a DMG today
 * is flagged pre-release, so filtering them out makes the whole feature answer
 * "you are ahead of the published version" forever. Offering a pre-release
 * without saying so would be the dishonest half of that trade, so it is said.
 *
 * No new CSS variant, no new modal, no new tone: this reuses `box()` and the
 * same three `.upd-status` variants the git arm uses.
 */
function renderInstallerUpdateStatus(v, ui) {
  const ver = (s) => 'v' + escapeHtml(String(s));
  const page = v.releaseUrl || v.releasesPageUrl;
  const link = (label, cls) => (page
    ? '<a class="btn ' + cls + ' btn-xs" href="' + escapeHtml(page) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(label) + '</a>'
    : null);

  if (v.kind === 'no-release') {
    // NOT "up to date" and NOT "we couldn't check" — a third fact, with its
    // own sentence, because collapsing it into either would be a lie.
    return box('', 'No installable release published yet',
      'You’re running ' + ver(v.current) + '. There is no downloadable build on the releases page to compare it with.',
      null, null, link('Open the releases page', 'btn-secondary'));
  }

  if (v.kind === 'unknown-version') {
    return box('upd-attention', 'Couldn’t compare versions',
      'You’re running ' + ver(v.current) + '. The published build is tagged ' +
        escapeHtml(String(v.latest || 'something this app can’t read')) +
        ', which isn’t a version number this app can compare — so it can’t tell you whether it’s newer.',
      null, 'Open the release page and compare by hand.',
      link('Open the release page', 'btn-secondary'));
  }

  if (v.kind === 'local-ahead') {
    return box('upd-good', 'This copy is newer than the published one',
      'You’re running ' + ver(v.current) + '; the newest downloadable build is ' + ver(v.latest) +
        '. There is nothing to install.',
      null, null, link('Open the release page', 'btn-secondary'));
  }

  if (v.kind === 'current') {
    return box('upd-good', 'You’re up to date',
      'Running ' + ver(v.current) + ' — the newest downloadable build.' +
        (v.prerelease ? ' It is published as a pre-release.' : ''));
  }

  // available — and this is the ONE arm that forks on whether a desktop
  // updater engine is attached to the running server.
  //
  // WHY THE FORK IS ON A MEASURED FACT AND NOT ON HOPE. `updaterAttached`
  // comes from GET /api/config/update-progress, which asks the hook registry
  // live. Without it the only way to find out would be to show the button,
  // POST, and read a 501 back — i.e. advertise an action this build cannot
  // perform, which is precisely the defect v3.31.0 was written to fix wearing
  // the opposite hat. `null` (not asked yet, or the probe failed) takes the
  // LINK arm: that is the behaviour every packaged build has shipped with, so
  // the unknown case degrades to the one that has always worked.
  const canInstallHere = !!(ui && ui.canInstall);
  const busyNow = !!(ui && ui.busy);
  const versions = ver(v.current) + ' → ' + ver(v.latest) +
    (v.releaseName ? '<span class="upd-detail">' + escapeHtml(v.releaseName) + '</span>' : '');
  const pre = v.prerelease
    ? 'This build is published as a pre-release. It is the newest one with an installer.'
    : null;

  if (!canInstallHere) {
    return box('upd-attention', 'Update available', versions, pre,
      'The Curator can’t install this for itself. The release page has the download — open it, ' +
        'run the installer, and it replaces this copy. Your knowledge folder, keys and Backup settings are untouched.',
      link('Open the download page', 'btn-primary'));
  }

  // The reason is rendered as TEXT and not as a `title=` on the disabled
  // button: a disabled control is out of the tab order, so a tooltip on it is
  // reachable only by hovering with a mouse. Same rule the git arm records
  // directly above.
  return box('upd-attention', 'Update available', versions,
    busyNow
      ? 'Wait for the source being added, or the backup, to finish before installing.'
      : pre,
    'The Curator downloads this itself, checks it, and restarts into the new version. ' +
      'Your knowledge folder, API keys and Backup settings are untouched.',
    '<button type="button" class="btn btn-primary btn-xs" id="btn-inapp-install"' +
      (busyNow ? ' disabled' : '') + '>Download and install</button>' +
    link('Open the download page', 'btn-secondary'));
}

// Small local builder — everything interpolated is either escaped at the
// call site or a server-authored string that is escaped here.
//
// `supportHtml` (wave 3): an error's support line (errorDetailHtml, a block
// <div>). It used to be concatenated into bodyHtml, which put a <div> inside
// the body's <span> (invalid HTML). With it, the body's wrapper is a <div>
// holding the text and then the line: the same boxes as before (an
// unstyled inline span holding a block already rendered as a block), and no
// element precedes the line inside it, so its spacing is unchanged too.
function box(cls, headline, bodyHtml, warningText, detailText, actionsHtml, supportHtml) {
  return (
    '<div class="upd-status' + (cls ? ' ' + cls : '') + '" role="status">' +
      '<span class="upd-headline">' + escapeHtml(headline) + '</span>' +
      (supportHtml
        ? '<div>' + (bodyHtml || '') + supportHtml + '</div>'
        : '<span>' + (bodyHtml || '') + '</span>') +
      (detailText ? '<span class="upd-detail">' + escapeHtml(detailText) + '</span>' : '') +
      (warningText ? '<span class="upd-warning">' + escapeHtml(warningText) + '</span>' : '') +
      (actionsHtml ? '<div class="upd-actions">' + actionsHtml + '</div>' : '') +
    '</div>'
  );
}

function renderQuickSummary(quick) {
  const s = quick.summary;
  const parts = [];
  if (s.fail) parts.push(s.fail + ' failed');
  if (s.warn) parts.push(s.warn + ' need attention');
  if (s.ok) parts.push(s.ok + ' ok');
  if (s.info) parts.push(s.info + ' info');
  // v3.72.1 (truth audit F8): the rows are a snapshot. They say WHEN, and
  // once a key, the active provider or the build model changes they say that
  // they predate it, instead of naming the old model as if it were current.
  const t = Number.isFinite(quick.checkedAtMs) ? new Date(quick.checkedAtMs) : null;
  const two = (n) => (n < 10 ? '0' + n : String(n));
  if (t) parts.push('checked ' + two(t.getHours()) + ':' + two(t.getMinutes()));
  const staleHtml = quick.stale === true
    ? '<div class="check-summary-line">Checked before your last provider, key or model change — run the check again for current results.</div>'
    : '';
  // v4.23.0: one line, every check that FAILED or NEEDS YOU as a row (never
  // hidden), and every check with its detail in a fold.
  const loud = new Set(checksSimpleShows(quick.checks));
  const body = quick.checks.filter((c) => loud.has(c)).map((c) => {
    const glyph = c.status === 'fail' ? icon('x', 13) : icon('alertTriangle', 13);
    return '<div class="check-row check-' + c.status + '"><span class="check-glyph">' + glyph + '</span>'
      + '<span class="check-label">' + escapeHtml(c.label) + '</span>' + statusChip(checkChipKind(c.status))
      + '<span class="check-detail">' + escapeHtml(c.detail) + '</span></div>';
  }).join('');
  const all = renderFoldRows(renderFoldRow({ key: 'stg-checks', label: 'Every check', open: state.checksOpen === true,
    bodyHtml: checksTableHtml(quick.checks) }));
  return (
    '<div class="settings-check-results">' +
      '<div class="check-summary-line mono">' + escapeHtml(parts.join(' · ') || 'No checks ran.') + '</div>' +
      staleHtml +
      body +
      all +
    '</div>'
  );
}

/**
 * The System check's confirm. v3.67.0: its FIRST line is the shared run line
 * (the model, the tokens, the cost, from the server), replacing the hardcoded
 * "$0.0001" — a price typed into the view was a second opinion about a money
 * fact, and it stayed "$0.0001" whatever model the call actually ran on.
 *
 * Until the run line has been read (`state.liveRunsOn === undefined`) the
 * confirm says so and its button waits: a spend gate whose price is still in
 * flight is not yet a gate. A server that answers with no run line at all
 * (`null`, a pre-v3.67.0 backend) leaves the button live with the sentence
 * that makes no price claim. With no key, the button is disabled.
 */
function renderLiveConfirm() {
  const ro = state.liveRunsOn;
  const pending = ro === undefined;
  const line = ro ? renderRunsOn(ro, { inSettings: true, id: 'settings-verify-confirm-runs-on' }) : '';
  const blocked = !!(ro && ro.needsKey === true);
  return (
    '<div class="cost-confirm" role="group" aria-label="Confirm AI connection test">' +
      icon('alertTriangle', 14) +
      // A <div>, not the <span> it was: the run line is a block (<p>), and a
      // paragraph inside a span is not valid markup.
      '<div class="cost-confirm-text">' + line +
      (pending ? 'Reading which model runs this check… ' : '') +
      'This makes one real API call to your active provider to confirm it responds. ' +
      'Nothing else is read or written.</div>' +
      '<div class="cost-confirm-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" id="btn-verify-ai-confirm"' +
          (state.liveLoading || pending ? ' disabled' : (blocked ? aiActionDisabledAttrs(ro, 'settings-verify-confirm-runs-on') : '')) + '>' +
          (state.liveLoading ? 'Verifying…' : 'Confirm — run it') +
        '</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="btn-verify-ai-cancel"' + (state.liveLoading ? ' disabled' : '') + '>Cancel</button>' +
      '</div>' +
    '</div>'
  );
}

function renderLiveResult() {
  const r = state.live;
  // v3.99.2: the route's {error, detail, code} (or an older server's raw text)
  // as one plain sentence; its detail is remembered beside it for the line below.
  const liveFail = r.ok ? null : { error: plainError(r.error || r.detail ? r : null, { fallback: 'The check did not finish.' }) };
  if (r.ok) {
    return (
      '<div class="settings-check-results">' +
        '<div class="check-row check-ok">' +
          '<span class="check-glyph">' + icon('checkAlt', 13) + '</span>' +
          '<span class="check-label">Works</span>' +
          '<span class="check-detail mono">' + escapeHtml(r.provider) + ' · ' + escapeHtml(r.model) + ' · ' + escapeHtml(String(r.latencyMs)) + ' ms' +
            (r.sample ? ' · replied "' + escapeHtml(r.sample) + '"' : '') +
          '</span>' +
        '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="settings-check-results">' +
      '<div class="check-row check-fail">' +
        '<span class="check-glyph">' + icon('x', 13) + '</span>' +
        '<span class="check-label">Failed</span>' +
        '<span class="check-detail">' + escapeHtml(liveFail.error) + '</span>' +
      '</div>' +
      errorDetailHtml(liveFail.error) +
    '</div>'
  );
}

// ── Providers & keys ──────────────────────────────────────────────────────
//
// ── THE SCREEN IS ORGANISED BY JOB, NOT BY PROVIDER ─────────────────────────
//
// THE REPORT. "I don't know how to add additional models to the chat… it's
// really hard to distinguish between model families… it is truly hard to get
// your head around which model does what, which is appropriate for what, how to
// set the models. This is truly complicated."
//
// THE DIAGNOSIS. There are genuinely TWO JOBS here and, until this change, the
// screen never named either of them:
//
//   BUILDING THE WIKI — ingest, Health scans and Compile. ONE model does all
//     three; there is no second knob (see renderModelPickerScope's docblock for
//     why an override on the other two is not merely unused but INEXPRESSIBLE).
//     It has to be a model somebody measured against the real ingest prompt,
//     because a model that quietly emits JSON the parser cannot repair writes
//     broken pages while looking fine.
//   ANSWERING QUESTIONS — chat. Any model can do it. Nothing is at risk but the
//     cost of one answer, and the choice is per message, in the composer.
//
// EVERY CONFUSING ARTEFACT ON THE OLD SCREEN FOLLOWED FROM THAT SPLIT BEING
// INVISIBLE. The `chat only — not for ingest` badge, `never measured here`,
// "Test on my knowledge", the two admission standards — each of them was CORRECT and
// each of them explained a piece of MACHINERY instead of stating the CHOICE. So
// the machinery is not deleted; it is put underneath a sentence that says what
// the user is actually deciding.
//
// THE ORDER IS THE ARGUMENT, and it is deliberately not the old one:
//
//   1. THE BUILD MODEL — one choice, one list, across every connected provider.
//      Provider is a LABEL on a row here, not the structure of the page.
//   2. CHAT — a statement and a pointer, never a second picker. Duplicating the
//      composer's control here would recreate exactly the "which one of these
//      am I setting?" question this change exists to remove.
//   3. CONNECTIONS — the keys. Below the two jobs, because a key is plumbing:
//      you touch it once and then you are choosing models for the rest of the
//      product's life.
//   4. EVERY MODEL, BY PROVIDER — the reference shelf. The full catalogue with
//      search, and the one path from "nobody has measured this" into the build
//      list. Folded, because it answers a question most users never ask.
//
// WHAT IS DELIBERATELY NOT HIDDEN. Nothing is removed from the catalogue and no
// measured warning moves behind a click. A model's ABSENCE from the build list
// is now the message that it cannot build a wiki — which is why the per-row
// `chat only — not for ingest` badge could go: it was true of 194 of ~199 rows,
// and a flag on 97% of a list carries no information (the finding v3.16.1
// recorded about the caution flag, one level up).


/**
 * ── ONE NUMBERED BLOCK ─────────────────────────────────────────────────────
 *
 * The page is FOUR blocks read top to bottom, and the number is part of the
 * argument rather than decoration: block 1 is the only one that can do anything
 * on a fresh install, and every block below it is present and honestly empty
 * until it can. Hiding an empty block would silently lose a step and the page
 * would stop reading as a sequence — which is exactly what the old order
 * (build → chat → Connections → shelf) asked a user to do: choose a model
 * before they own a key.
 *
 * The heading stays `<h2 class="settings-job-title">`: the sidebar's own
 * `<h1>` names the section, so a second `h1` here would be a competing document
 * title, and scripts/test-next-model-picker.js indexes the page order off this
 * exact markup.
 *
 * ── THE LEDE IS ONE SENTENCE, AND THE REST IS BEHIND THE ⓘ ─────────────────
 * The maintainer's verdict on this page was "a sea of information": four
 * ledes totalling ~130 words, read before a single control. So each block now
 * states ONE sentence — the fact a reader needs to know what the block is for
 * — and folds the argument behind the shared `[data-tx-info]` mark that
 * domains.js's section headers already use (v3.50.0). ONE mark per block, and
 * its panel is a SIBLING of the lede INSIDE this wrapper, so the fold and the
 * thing it explains cannot be separated by a repaint or by a later edit that
 * moves one of them.
 *
 * `infoKey` is a key into shared/explainers.js (v3.71.1), rendered by the
 * shared explainer kit; null renders no mark at all. The panel therefore
 * never contains a control but the guide link, and never carries a warning,
 * a cost or an outcome — those stay in the block's own body, unfolded.
 *
 * `num` MAY BE null, and a null is a statement rather than a missing value.
 * The numerals on Providers & keys are an argument: that page reads top to
 * bottom as a sequence. A section that is merely a section — General's
 * Software update, Appearance, System check — is not step 1 of anything, and
 * a numeral there would claim an order the page does not have. A null renders
 * no `.settings-block-num` AND adds `settings-block-unnumbered`, which zeroes
 * the 32px indent that exists only to clear a numeral; without that the prose
 * would hang inside a heading with nothing to its left. Every caller that
 * passes a number is byte-identical to before.
 *
 * `noticeHtml` is rendered ABOVE the heading and INSIDE this wrapper. Block 2
 * is the only caller: a banner about the build model belongs to block 2 and to
 * nothing else, and putting it BETWEEN two blocks would belong to neither AND
 * break the `.settings-job-block + .settings-job-block` adjacency that is now
 * the page's only source of block-to-block spacing.
 */
function settingsBlock(num, id, title, ledeHtml, bodyHtml, infoKey, noticeHtml) {
  // v3.71.1: the 6th argument is an EXPLAINER KEY (shared/explainers.js) or
  // null — never prose — so no block can carry a panel that is not an
  // explainer. The panel id is unchanged: `settings-block-info-<id>`.
  const info = infoKey
    ? explainerMark('settings-block-info-' + id, infoKey)
    : { btn: '', panel: '' };
  // `== null` on purpose — undefined from a 6-argument call and an explicit
  // null both mean "this block is not a step". A falsy test would swallow 0,
  // and while no block is numbered 0 today, a numbering scheme silently
  // losing one of its values is the kind of thing nobody finds twice.
  // v4.6.0 (owner D2): the object page has NO numbered sections — a tab holds
  // blocks, never steps. The numeral is dropped whenever the page has said
  // it is drawing (state.onPage); a suite that lifts this
  // helper alone still gets the numbered block it pins.
  const onPage = typeof state !== 'undefined' && !!state && state.onPage === true;
  const numbered = num != null;
  const showNum = numbered && !onPage;
  return (
    '<div class="settings-job-block settings-block settings-block-' + escapeHtml(id) + '' +
      (showNum ? '' : ' settings-block-unnumbered') + '">' +
      (noticeHtml || '') +
      '<div class="settings-block-hd">' +
        (showNum
          ? '<span class="settings-block-num" aria-hidden="true">' + escapeHtml(String(num)) + '</span>'
          : '') +
        '<h2 class="settings-job-title">' + escapeHtml(title) + '</h2>' +
        // v4.21.0: a block with no lede carries its ⓘ beside the heading (the
        // section head of the harness tab); its panel opens under it. Mirrored
        // in shared/block.js renderBlock (test-shared-block).
        (!ledeHtml ? info.btn : '') +
      '</div>' +
      (!ledeHtml && info.panel ? '<div class="settings-block-info">' + info.panel + '</div>' : '') +
      (ledeHtml
        ? '<p class="settings-job-lede settings-block-lede">' + ledeHtml + info.btn + '</p>' +
          (info.panel ? '<div class="settings-block-info">' + info.panel + '</div>' : '')
        : '') +
      '<div class="settings-block-body">' + bodyHtml + '</div>' +
    '</div>'
  );
}


// ── The per-provider MODEL LIST ─────────────────────────────────────────────
//
// WHY THIS EXISTS. Until v3.12.0 The Curator ran exactly one model per
// provider — the cheapest tier — and a user who wanted more capability out of
// a large wiki, on their own key, had no way to ask and no way to see what
// asking would cost. `GET /api/config/api-keys` now carries an `offerable`
// catalogue: every model probed live against this repo's REAL ingest outline
// prompt, ordered cheapest-first, each entry carrying the MEASURED reason
// behind its verdict. This renders that catalogue.
//
// THE SPAN IS 50x ON INPUT AND 62x ON OUTPUT across the two catalogues, so a
// user choosing blind can multiply their bill without noticing. Every row
// therefore carries its own price, and the price is the LIVE `input`/`output`
// the route resolved — never `standardInput`/`standardOutput`, which are the
// post-promotion figures and are NOT what anyone is billed today. Two of the
// Gemini models are on a promotion that doubles on 2027-01-01; a promo shown
// as if it were permanent is the exact trap the backend's promotional-price
// table was built to avoid, so the rise is rendered beside the price.
//
// NOTES ARE SHOWN VERBATIM, NOT PARAPHRASED. `note` is the measured finding
// (JSON reliability, outline coverage, hidden reasoning spend, tokenizer
// premium) written upstream to be read by a user. Rewriting it into marketing
// copy would delete the only thing that makes an honest choice possible. Nor
// is any model hidden: `chat-only`, `caution` and `dominated` entries are all
// listed and LABELLED, because hiding a working model decides for someone what
// they may spend their own key on — see OFFERABLE_MODELS' docblock in llm.js.
//
// ── IT IS NOW A CONTROL, AND THE WRITE IS NEVER OPTIMISTIC ────────────────
// v3.13.0 landed the missing half of this feature: POST
// /api/config/api-keys/model persists a per-provider model pick (server-side,
// read by resolveProviderDefault on every LLM call — INGEST and HEALTH SCANS
// included, both of which the server starts on its own with no browser in the
// loop), and every non-selected row below renders a real "Use this" button
// (`data-pick-model` / `data-pick-provider`, wired to `onPickModel`).
// `renderModelPickerScope()` still carries the honesty line this section was
// built around, because the underlying hazard it guards against did not go
// away when the endpoint arrived — it only moved from "there is no control"
// to "the control must never lie while a write is in flight":
//   · `onPickModel` never writes an optimistic selection into `state.keys`.
//     The rendered "your choice" / "in use" badges move ONLY after the POST
//     resolves and `loadKeys()` has re-read the server's own answer — which
//     is not necessarily the id just sent, since a stored pick that stops
//     being offerable falls back server-side and the header must say so.
//   · A picker showing "selected: Opus 5" while the wire still confirms
//     Haiku 4.5 is billing is exactly the dead-data shape this repo keeps
//     re-finding under a new name (v3.6.1 finding 5, v3.9.0 finding 7,
//     v3.9.1 finding 9) — a selection nobody's server obeys, with no symptom
//     to notice. The two-source display (`models[p.id]` = what actually
//     runs, `selectedModels[p.id]` = what the user asked for, straight off
//     the wire) is what keeps that claim honest now that it can be acted on.
// See `renderModelPicker()` and `onPickModel()` below for the mechanics.
//
// ── `MODEL_SUITABILITY_BADGES` IS GONE, AND IT IS A DELETION, NOT A MOVE ───
// It held two labels and both have stopped being labels:
//
//   'chat-only' -> 'chat only — not for ingest'. True of 194 of ~199 rows once
//     the live catalogue landed. A flag on 97% of a list carries no
//     information — the finding v3.16.1 recorded about the caution flag, one
//     level up. What replaced it is STRUCTURAL: a model's absence from the
//     build list is the claim, and the shelf's lane heading states it once for
//     the group instead of ~194 times per screen.
//   'caution' -> 'caution'. It printed the WORD beside a line that already
//     opened with the REASON: `cautionReason` is the first clause of
//     `formatModelSummary`, unfolded, and `defineOfferableModel` REFUSES to
//     build a flagged entry without one. The badge was a label for text sitting
//     directly beneath it. The visual signal it bought is kept by styling that
//     line (`model-row-derived-warn`), which is strictly more information.
//
// The underlying `suitability` FIELD is untouched: it is enforced at two layers
// server-side, it is what `modelLaneOf` reads, and suites pin it. Only these
// two display strings are gone, and the const with them — a table nothing reads
// is the dead-data shape this file's own comments keep naming.


/**
 * The list body: one flat `<ul>`, or two lane-labelled groups.
 *
 * ── WHY GROUP AT ALL ─────────────────────────────────────────────────────
 * A provider whose catalogue is fetched at runtime can list ~190 models, of
 * which a handful build the wiki and the rest are chat only. Flat, the three
 * that answer "what runs my ingest?" are lost among the ones that cannot, and
 * the question this whole screen exists to answer becomes the hardest one on
 * it. Grouping puts the lane — the fact that decides what a model may be used
 * FOR — above the rows instead of on each of them.
 *
 * ── THE RULE IS DERIVED, NOT KEYED ON A PROVIDER ─────────────────────────
 * Group when the list contains BOTH lanes; render flat when it contains only
 * one. So a catalogue of seven build-lane models renders exactly as it did
 * before this function existed (no headings, one <ul>), and a provider id
 * appears nowhere in the decision. `suitability === 'chat-only'` is the same
 * field `isBuildLaneAllowed` reads server-side, so the two cannot disagree
 * about which group a model belongs in.
 *
 * ── THE INDEX PASSED DOWN IS THE ORIGINAL ONE, AND IS NO LONGER LOAD-BEARING
 * It used to be: `renderModelOption` badged `index === 0` as the cheapest, so
 * re-numbering per group would have produced two "cheapest" markers, one of
 * them false. That badge is now decided by IDENTITY against `ctx.cheapestId`,
 * computed from the delivered list before any filter or sort — because
 * position-in-the-rendered-list was ALSO wrong under "Most expensive first",
 * which no amount of careful index-passing could fix. The original position is
 * still carried rather than renumbered, so nothing downstream that reads it
 * silently changes meaning; no badge depends on it.
 *
 * ── AND THE COLLAPSE IS ABOUT LENGTH, NOT ABOUT LANE ─────────────────────
 * The chat group folds into a <details> only when it is long enough to bury
 * what follows it. Below the threshold it renders open, because a disclosure
 * hiding four rows costs a click and buys nothing. The build group is NEVER
 * folded: it is the shortest and the most consequential.
 */
/**
 * ── THE FILTER: a pure decision core, and the reason it is pure ────────────
 *
 * A synced OpenRouter catalogue is ~190 models. Grouping alone does not answer
 * "I know I want Kimi" — the maintainer asked for a filter, and the honest
 * answer is mostly SEARCH.
 *
 * These three functions decide WHAT is shown and IN WHAT ORDER, and nothing
 * else: no DOM, no state, no fetch. That is the v3.11.0 loading-gate shape
 * (`shouldShowLoader` / `settleDelayMs`) and it exists so the two rules below
 * can be driven exhaustively offline rather than inspected through markup.
 */


// ── MCP bridge ────────────────────────────────────────────────────────────


// ══ BLOCK ③ — THE TOOL MAP ═══════════════════════════════════════════════
//
// ── WHY A MAP AND NOT A LOG ───────────────────────────────────────────────
//
// The bridge is the app's most powerful surface and its least visible: 22-odd
// tools, all of them used from another window, and until now this screen said
// nothing whatever about them. A LOG — "get_node 12:04, search_wiki 12:04,
// save_working_state 12:41" — would answer a question nobody has. What a
// person actually wants to know is a SHAPE: did the session start by reading
// the project's context, did it save before it stopped, what has ever written
// anything, and which of these tools has this install never touched at all.
// So the surface is a map of the whole catalogue with a freshness reading on
// each tile, not a tail of the file.
//
// ── NEVER SAY "NEVER" ─────────────────────────────────────────────────────
//
// A tool with no line in the log has not "never been used". The log began at
// some point — it is rotated, and it did not exist before this release — so
// the only true statement is "not used since this log began", with the log's
// own age printed beside it so the reader can weigh it. This is the same rule
// working-state.js applies to an absent age: a fact and its ABSENCE must never
// share a presentation.


/**
 * What the map PAINTS, as one comparable string.
 *
 * Named fields rather than `JSON.stringify(data)`: the envelope carries
 * `logBytes`, which moves on every single call, and a byte count nothing on
 * screen displays must not be able to cost a repaint. The signature is
 * therefore exactly the fields a tile, the group counts and the session strip
 * read — change one of those and the block repaints; change anything else and
 * it does not.
 */


// v4.21.0: "Domains in this folder" (renderVaultDomains, v3.66.0) was removed:
// Your brain lists every domain with its pages; the folder row says how many.


// ── Health & scan limits ──────────────────────────────────────────────────


// ── Trash (v3.76.0) ───────────────────────────────────────────────────────
//
// ONE UNNUMBERED BLOCK: the list of what a delete moved into The Curator's
// trash, newest first, with Restore and Delete forever on each row. The
// words live in views/trash-list.js; see its header for what each row says.

function trashEntryOf(kind, id) {
  const list = state.trash && Array.isArray(state.trash.entries) ? state.trash.entries : [];
  return list.find((e) => e.kind === kind && e.id === id) || null;
}

function renderTrash() {
  const body = trashSectionHtml(
    { data: state.trash, error: state.trashError, action: state.trashAction, outcome: state.trashOutcome },
    {
      nowMs: Date.now(),
      trashIconHtml: icon('trash', 13),
      loadingHtml: gatedLoader(loadGate, 'Loading…'),
      writeBusy: (domain) => {
        try { return getDomainWriteLabel(domain); } catch { return null; }
      },
    });
  // v4.21.0: the tab's ⓘ says what the trash is; the section says it once.
  const lede = '';
  return settingsBlock(null, 'trash', 'In the trash', lede, body, null, '');
}

/**
 * RESTORE one entry. One press, no confirmation: the server never
 * overwrites, so the worst outcome is a refusal that says why. On success
 * the list is re-read (the entry is gone from it) and the Sync badge is
 * re-asked, since the domains folder just changed. Every other view reads
 * its own data when it is next opened, so the restored domain, project or
 * handoff is there on the next visit with nothing cached to invalidate.
 */
async function runTrashRestore(kind, id, token) {
  const e = trashEntryOf(kind, id);
  const plan = trashRestorePlan(e);
  if (!e || !plan || (state.trashAction && state.trashAction.busy)) return;
  const action = { kind, id, mode: 'restore', confirmText: '', busy: true, error: null };
  state.trashAction = action;
  state.trashOutcome = null;
  render(token);
  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/trash/' + encodeURIComponent(kind) + '/' + encodeURIComponent(id) + '/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: trashRestoreBody(plan),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    if (!res.ok || !data || data.ok !== true) error = plainError(data, { status: res.status });
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token) || state.trashAction !== action) return;
  action.busy = false;
  if (error) {
    action.error = String(error);
    // The list may be stale (the name got taken, the parent went): re-read
    // it so the row's own status line says so, and keep the reason above.
    await loadTrash(token);
    return;
  }
  state.trashAction = null;
  state.trashOutcome = { text: trashRestoreOutcomeText(data) };
  await loadTrash(token);
  refreshSyncBadge().catch(() => {});
}

/** DELETE FOREVER one entry, with the typed word SENT as `{confirm}`. */
async function runTrashDelete(token) {
  const action = state.trashAction;
  if (!action || action.mode !== 'delete' || action.busy) return;
  const e = trashEntryOf(action.kind, action.id);
  if (!e || !trashDeleteConfirmMatches(action, e)) return;
  action.busy = true;
  action.error = null;
  render(token);
  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/trash/' + encodeURIComponent(action.kind) + '/' + encodeURIComponent(action.id), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: trashDeleteBody(action),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    if (!res.ok || !data || data.ok !== true) error = plainError(data, { status: res.status });
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token) || state.trashAction !== action) return;
  action.busy = false;
  if (error) {
    action.error = String(error);
    render(token);
    return;
  }
  state.trashAction = null;
  state.trashOutcome = { text: trashDeleteOutcomeText(data) };
  await loadTrash(token);
}

function wireTrashListeners() {
  const token = myMountToken;
  document.querySelectorAll('.trash-row').forEach((row) => {
    const kind = row.getAttribute('data-trash-kind');
    const id = row.getAttribute('data-trash-id');
    const restore = row.querySelector('[data-trash-restore]');
    if (restore) restore.addEventListener('click', () => {
      runTrashRestore(kind, id, token).catch(reportAsyncActionFailure);
    });
    const del = row.querySelector('[data-trash-delete]');
    if (del) del.addEventListener('click', () => {
      if (state.trashAction && state.trashAction.busy) return;
      state.trashAction = { kind, id, mode: 'delete', confirmText: '', busy: false, error: null };
      render(token);
      const input = document.getElementById('trash-del-input');
      if (input && typeof input.focus === 'function') input.focus();
    });
  });
  const input = document.getElementById('trash-del-input');
  if (input) {
    // A keystroke never re-renders (the input would lose focus); it updates
    // the state and the button's `disabled`, through the ONE predicate.
    input.addEventListener('input', (ev) => {
      const a = state.trashAction;
      if (!a) return;
      a.confirmText = ev.target.value;
      const go = document.getElementById('trash-del-go');
      if (go) go.disabled = !!a.busy || !trashDeleteConfirmMatches(a, trashEntryOf(a.kind, a.id));
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); runTrashDelete(token).catch(reportAsyncActionFailure); }
      else if (ev.key === 'Escape') { ev.preventDefault(); state.trashAction = null; render(token); }
    });
  }
  const go = document.getElementById('trash-del-go');
  if (go) go.addEventListener('click', () => runTrashDelete(token).catch(reportAsyncActionFailure));
  const no = document.getElementById('trash-del-no');
  if (no) no.addEventListener('click', () => { state.trashAction = null; render(token); });
  const okBtn = document.getElementById('trash-outcome-ok');
  if (okBtn) okBtn.addEventListener('click', () => { state.trashOutcome = null; render(token); });
}

// ── Knowledge base ────────────────────────────────────────────────────────

/**
 * ── ONE UNNUMBERED BLOCK ───────────────────────────────────────────────────
 *
 * The cross-write banner goes in `settingsBlock`'s NOTICE slot, which renders
 * above the heading and outside the ⓘ entirely — the same slot block 2 of
 * Providers uses for the retired-model banner, and for the same reason. It is
 * a data warning: changing this folder mid-write sends that write's remaining
 * pages into the new folder, since every write resolves the path fresh, per
 * call, and nothing caches it. A warning is never foldable.
 *
 * The one-line note under the path row is the opposite case — it is the
 * reassurance that makes the primary button safe to press, so it stays
 * visible, one line, directly under the thing it is about.
 */
function renderStorage(domainsMonitorHtml) {
  if (state.configError) {
    return '<div class="settings-inline-error">' + escapeHtml(state.configError) + '</div>' + errorDetailHtml(state.configError);
  }
  if (!state.config) {
    return gatedLoader(loadGate, 'Loading…');
  }
  // Cross-view write gate (see file-header comment): changing the folder
  // mid-write sends that write's REMAINING pages to a different folder,
  // since every write resolves it fresh, per call, never cached.
  const crossBusy = crossWriteBusy();
  const chooseDisabled = state.pickingFolder || crossBusy;
  const chooseTitle = (crossBusy && !state.pickingFolder)
    ? ' title="' + escapeHtml(crossWriteTitle('changing the knowledge folder mid-write can scatter its remaining pages into the new folder instead.')) + '"'
    : '';

  // v4.21.0: ONE kit row — the folder's path, how much is in it, and its
  // two buttons. "Moving loses nothing" is the heading's ⓘ; the Backup
  // refusal stays visible (a refusal is never behind a click).
  const count = Array.isArray(state.vaultDomains) ? folderSentence(state.vaultDomains) : '';
  const folderRow = kitRow({
    icon: 'domain', wrap: true, wrapMeta: true,
    title: state.config.domainsPath,
    meta: (count ? count + ', listed in Your brain · ' : '') + 'open this folder in Obsidian as a vault',
    control:
      // "Copy" is a clipboard-only read — deliberately not gated (see file-header comment).
      kitButton({ kind: 'secondary', size: 'sm', icon: 'copy', id: 'btn-copy-path', label: 'Copy' }) +
      kitButton({ kind: 'secondary', size: 'sm', id: 'btn-choose-folder', disabled: !!chooseDisabled,
        title: chooseTitle ? crossWriteTitle('changing the knowledge folder mid-write can scatter its remaining pages into the new folder instead.') : undefined,
        label: state.pickingFolder ? (browserPlatform() === 'darwin' ? 'Waiting for Finder…' : 'Waiting for the folder picker…') : 'Choose folder' }),
  });
  const body =
    '<div class="stg-card" data-stg-folder>' + folderRow + '</div>' +
    '<p class="settings-hint-text">While Backup is connected the folder can\u2019t change: disconnect Backup first.</p>' +
    (state.folderWarning ? renderStatus({ state: 'attention', title: 'Worth knowing about this folder', detail: state.folderWarning }) : '') +
    renderTypedFolderFallback() +
    (typeof domainsMonitorHtml === 'string' ? domainsMonitorHtml : '');

  return settingsBlock(null, 'storage-folder', 'Knowledge folder', '', body, 'settings.vault-folder',
    renderCrossWriteBanner('wait for it to finish before changing the knowledge folder.'));
}

/**
 * v3.87.1 — the typed-path fallback, shown only after the folder picker could
 * not open or did not finish. The field is the provider row's replace row
 * (`.provider-replace-row` / `.provider-replace-input`), the hint `.settings-hint-text`, the button a plain
 * primary `.btn`, the error the block's own `.settings-inline-error`. The path
 * goes to the EXISTING POST /api/config/domains-path, which validates it.
 */
function renderTypedFolderFallback() {
  if (!state.folderPickError) return '';
  // v4.1.2 (E2E D3): a pick refused because Sync is connected offers no path
  // field — the typed path is held to the same rule (src/routes/config.js),
  // so a field here only led to a second refusal. One honest line instead.
  if (state.folderPickReason === 'sync-connected') {
    return '<div class="settings-inline-error">' + escapeHtml(state.folderPickError) + '</div>' + errorDetailHtml(state.folderPickError) +
      '<p class="settings-hint-text">A pasted path follows the same rule, so there is no path field here while Backup is connected.</p>' +
      // v4.6.0: the way out, beside the refusal that names it.
      '<div class="settings-btn-row"><button type="button" class="btn btn-secondary btn-xs" data-stg-act="open-sync">Open Backup</button></div>';
  }
  const busy = state.typedFolderBusy || state.pickingFolder || crossWriteBusy();
  return '<div class="settings-inline-error">' + escapeHtml(state.folderPickError) + '</div>' + errorDetailHtml(state.folderPickError) +
    '<div class="provider-replace-row">' +
      '<input type="text" class="provider-replace-input mono" id="typed-folder-input"' +
        ' placeholder="Paste the folder\u2019s full path" autocomplete="off" spellcheck="false"' +
        ' aria-label="The knowledge folder\u2019s full path" value="' + escapeHtml(state.typedFolderValue || '') + '"' +
        (busy ? ' disabled' : '') + '>' +
      '<button type="button" class="btn btn-primary btn-xs" id="typed-folder-use"' + (busy ? ' disabled' : '') + '>' +
        (state.typedFolderBusy ? 'Checking\u2026' : 'Use this folder') + '</button>' +
    '</div>' +
    '<p class="settings-hint-text">File Explorer\u2019s address bar (or Finder\u2019s Get Info) shows a folder\u2019s full path.</p>' +
    (state.typedFolderError ? '<div class="settings-inline-error">' + escapeHtml(state.typedFolderError) + '</div>' + errorDetailHtml(state.typedFolderError) : '');
}

// ── Listeners ─────────────────────────────────────────────────────────────
// Re-wired after every render() since setSidebar/setMain replace the DOM
// wholesale each call (same pattern as every other view in this shell).
// Entered synchronously by real click/change events — reading myMountToken
// fresh inside each handler body is safe (see the file-header comment).

function wireGlobalListeners() {
  // (The sidebar's section rows and its Updates button went with the sidebar
  // in v4.6.0; the tab strip is wired by wireSettingsPage below.)
  // v4.6.0: the object page's own wiring (tabs, Turn on Pro, the guide, the
  // landing anchor). `typeof`: a suite lifts this function into a sandbox.
  if (typeof wireSettingsPage === 'function') wireSettingsPage();

  // Hydrate every listbox this render emitted, from the cfg objects that
  // produced the markup. Runs BEFORE the per-section wiring so a section
  // handler can rely on the control being live.
  //
  // Settings re-renders WHOLESALE (setMain replaces innerHTML), so the
  // previous mount's trigger elements are already gone by the time this
  // runs. The component's menu is a <body> child and would therefore
  // OUTLIVE that repaint as a detached-trigger orphan — its own rAF loop
  // closes it within a frame of the trigger leaving the document, and
  // closeAllListboxes() below is the belt to that's braces.
  closeAllListboxes();
  for (const cfg of pendingListboxes) mountListbox(cfg);

  if (state.section === 'general') wireGeneralListeners();
  // v4.6.0: Spending limits (was Health & scan limits) lives on AI model & keys.
  else if (state.section === 'providers') { ai().wire(document.getElementById('view-root') || document); wireVerifyListeners(); }
  else if (state.section === 'storage') wireStorageListeners();
  else if (state.section === 'trash') wireTrashListeners();
}

/** Verify AI connection lives on the AI model & keys tab (v4.21.0): its three presses are bound there. */
function wireVerifyListeners() {
  const verifyBtn = document.getElementById('btn-verify-ai');
  if (verifyBtn) verifyBtn.addEventListener('click', () => { openLiveConfirm(myMountToken); });
  const confirmBtn = document.getElementById('btn-verify-ai-confirm');
  if (confirmBtn) confirmBtn.addEventListener('click', () => onVerifyAiConfirm(myMountToken));
  const cancelBtn = document.getElementById('btn-verify-ai-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', () => { state.liveConfirmOpen = false; render(myMountToken); });
}

function wireGeneralListeners() {
  // Constellation: "Map beside Ask" reads its setting once and saves a press.
  wireMapSetting(document.getElementById('view-root') || document, mapSettingCache);
  // Text size. setFontScale applies AND persists, and normalises anything
  // it does not recognise, so a hand-edited data attribute cannot get a
  // junk value into the CSS custom property. render() afterwards re-marks
  // the active button — and because render() preserves scroll position,
  // choosing a size does not move the page out from under the control that
  // was just clicked, which at the largest setting it otherwise would.
  document.querySelectorAll('[data-font-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setFontScale(btn.dataset.fontScale);
      render(myMountToken);
    });
  });
  // Menu bar. Scoped by the presence of data-background-mode for the same
  // reason the two above are: these buttons reuse .theme-seg-btn for its look.
  document.querySelectorAll('[data-background-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSetBackgroundMode(btn.dataset.backgroundMode, myMountToken).catch(reportAsyncActionFailure);
    });
  });

  const runBtn = document.getElementById('btn-run-quick-check');
  if (runBtn) runBtn.addEventListener('click', () => onRunQuickCheck(myMountToken));

  // Updates. Every one of these three is re-bound on each render on a
  // freshly-created node, like every other binding in this file.
  const checkBtn = document.getElementById('btn-check-updates');
  if (checkBtn) checkBtn.addEventListener('click', () => onCheckForUpdates(myMountToken));
  const applyBtn = document.getElementById('btn-apply-update');
  if (applyBtn) applyBtn.addEventListener('click', () => onApplyUpdate(myMountToken).catch(reportAsyncActionFailure));
  const restartBtn = document.getElementById('btn-update-restart');
  if (restartBtn) restartBtn.addEventListener('click', () => onRestartOnly(myMountToken).catch(reportAsyncActionFailure));

  // The in-app updater's three. NO MOUNT TOKEN is passed, and that is not an
  // oversight — see the `inAppUpdate` declaration: the work outlives the mount
  // on purpose, so a captured token would be the wrong thing to gate it on.
  const inappBtn = document.getElementById('btn-inapp-install');
  if (inappBtn) inappBtn.addEventListener('click', () => onInstallInApp().catch(reportAsyncActionFailure));
  const finishBtn = document.getElementById('btn-inapp-finish');
  if (finishBtn) finishBtn.addEventListener('click', () => finishInAppUpdate().catch(reportAsyncActionFailure));
  const finishStopBtn = document.getElementById('btn-inapp-finish-stop');
  if (finishStopBtn) finishStopBtn.addEventListener('click', () => finishInAppUpdate({ stopConnections: true }).catch(reportAsyncActionFailure));
  const retryBtn = document.getElementById('btn-inapp-retry');
  if (retryBtn) retryBtn.addEventListener('click', () => onRetryInApp().catch(reportAsyncActionFailure));
}


function wireStorageListeners() {
  const chooseBtn = document.getElementById('btn-choose-folder');
  if (chooseBtn) chooseBtn.addEventListener('click', () => onChooseFolder(myMountToken));
  const copyBtn = document.getElementById('btn-copy-path');
  if (copyBtn) copyBtn.addEventListener('click', () => onCopyPath(myMountToken, copyBtn));
  // v3.87.1: the typed-path fallback (rendered only after a picker failure).
  const typedInput = document.getElementById('typed-folder-input');
  const typedUse = document.getElementById('typed-folder-use');
  const submitTyped = () => onUseTypedFolder(typedInput ? typedInput.value : '', myMountToken);
  if (typedUse) typedUse.addEventListener('click', submitTyped);
  if (typedInput) {
    typedInput.addEventListener('input', () => { state.typedFolderValue = typedInput.value; });
    typedInput.addEventListener('keydown', (e) => { if (e && e.key === 'Enter') submitTyped(); });
  }

}

// ── Actions ───────────────────────────────────────────────────────────────
// Every action below follows the SAME gating rule (see the file-header
// comment): `state` is reassigned wholesale on every mount, so busy-flag
// resets are GATED on isCurrentMount(token), never unconditional — a
// fresh mount already starts clean via freshState(), and an ungated reset
// would instead reach into the CURRENT mount's own state object.

// The verdict is rendered INLINE in the General section's "Software
// update" block (renderUpdateStatus). It used to be a window.alert, which
// is the browser's own chrome and — worse — meant `state.updateCheck` was
// written and then read by nothing at all: dismiss the alert and the
// answer was gone.
async function onCheckForUpdates(token) {
  state.updateChecking = true;
  state.updateError = null;
  // A fresh check supersedes a finished/failed install banner, but never an
  // in-flight one (the button is disabled while applying/restarting).
  if (state.updatePhase === 'failed' || state.updatePhase === 'done') state.updatePhase = 'idle';
  state.section = 'general'; // the Software update row (General) is where a check is read
  render(token);
  try {
    const res = await fetch('/api/config/update-check');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.updateCheck = data.error ? { error: plainError(data) } : data;
    lastUpdateCheck = { check: state.updateCheck, at: Date.now() };

    // Re-read the running-vs-on-disk version, exactly as the shipping flow
    // does: it takes precedence over any remote comparison (see
    // classifyUpdate), and the cached copy from onEnter can be stale by now.
    // A failure here is non-critical — classifyUpdate treats an absent
    // versionInfo as "nothing known", which is the pre-existing behaviour.
    try {
      const vr = await fetch('/api/version');
      const vd = await vr.json();
      if (!isCurrentMount(token)) return;
      if (vd && typeof vd === 'object' && !vd.error) state.version = vd;
    } catch { /* non-critical */ }
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.updateCheck = { error: plainError(err) };
    lastUpdateCheck = { check: state.updateCheck, at: Date.now() };
  } finally {
    if (isCurrentMount(token)) { state.updateChecking = false; render(token); }
  }
}

// ── Applying an update ───────────────────────────────────────────────────
// Destructive: POST /api/config/update runs `git fetch` + `git reset --hard
// origin/main` + `npm install` against the live checkout, and the restart
// that follows kills this server process. It therefore goes through the
// shared confirm dialog — and, structurally, the work below can only ever
// be reached from that dialog's confirm button (see shared/confirm.js).

function onApplyUpdate(token) {
  const v = classifyUpdate(state.updateCheck, state.version);
  if (v.kind !== 'available') return Promise.resolve(); // the button only renders in this state
  // A second, independent refusal for the installer path. The `#btn-apply-update`
  // element is never emitted there (renderInstallerUpdateStatus emits an <a>),
  // so this is unreachable through the UI — which is exactly why it is here:
  // the work below POSTs /api/config/update, a packaged build answers that
  // 501, and the user would see "Update failed" with a capability string in it
  // for having clicked something that should not have existed.
  if (v.style !== 'git-pull') return Promise.resolve();
  const label = v.versionsDiffer ? 'v' + v.current + ' → v' + v.latest : 'v' + v.current + ' (newer commits)';
  return confirmThen({
    title: 'Install this update?',
    message: label,
    detail: 'The Curator will replace its own program files with the published version, reinstall dependencies and ' +
      'restart. Your knowledge folder, API keys and Backup settings are untouched. Don’t quit until it finishes.',
    confirmLabel: 'Install and restart',
    cancelLabel: 'Not now',
    tone: 'danger',
    onConfirm: () => runUpdate(token),
  });
}

async function runUpdate(token) {
  if (!isCurrentMount(token)) return;
  state.updatePhase = 'applying';
  state.updateError = null;
  state.updateResult = null;
  state.updateRestartHint = false;
  render(token);

  let data = null;
  try {
    const res = await fetch('/api/config/update', { method: 'POST' });
    data = await res.json();
    // A 409 from the write-registry guard arrives here as { error, conflict }
    // — the same shape every other refusal in this app uses.
    if (!res.ok) throw errorFromResponse(res, data);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.updatePhase = 'failed';
    state.updateError = plainError(err, { fallback: 'Unknown error' });
    render(token);
    return;
  }

  if (!isCurrentMount(token)) return;
  // `partial: true` means git succeeded and `npm install` did not — the
  // documented shape for the "npm isn't on the running app's PATH" case,
  // which the pulled update itself fixes. Restarting is the right move;
  // the warning explains why to anyone reading it. Dropping this branch
  // would present a half-applied update as a clean one.
  state.updateResult = data;
  state.updatePhase = 'restarting';
  render(token);

  try { await fetch('/api/restart', { method: 'POST' }); } catch { /* the process is going away; a dropped response is expected */ }
  pollForRestart(token);
}

// Deliberately NOT awaited by runUpdate: the server is being replaced, so
// this outlives the request that started it. It reloads the page on
// success rather than touching state, so it does not need a mount guard
// for correctness — only for the "gave up" hint it renders.
function pollForRestart(token, onGiveUp) {
  const started = Date.now();
  const timer = setInterval(async () => {
    if (Date.now() - started > 30000) {
      clearInterval(timer);
      // The in-app updater passes its own give-up handler because its banner
      // is mount-INDEPENDENT and must not be gated on `isCurrentMount` — the
      // relaunch can legitimately be running while the user sits on another
      // view. The default arm below is the git flow's, byte-for-byte.
      if (typeof onGiveUp === 'function') { onGiveUp(); return; }
      if (!isCurrentMount(token)) return;
      state.updateRestartHint = true;
      render(token);
      return;
    }
    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      if (r.ok) {
        clearInterval(timer);
        setTimeout(() => location.reload(), 500);
      }
    } catch { /* still down — keep polling */ }
  }, 1200);
}


// ── The in-app updater: the actions ──────────────────────────────────────
//
// EVERY FUNCTION BELOW IS MOUNT-INDEPENDENT. None of them takes a mount token
// and none of them calls `isCurrentMount` to decide whether to keep working —
// only whether to repaint. That is the whole navigate-away decision, expressed
// in code: the work is the server's, the panel is a view of it, and leaving the
// view stops the drawing and nothing else. See `inAppUpdate`'s declaration for
// the argument and for the honest gap it leaves.

/**
 * Ask the server what the updater is doing. Cheap: in-memory, no lock, no
 * filesystem, no network on the server side.
 *
 * Called once per Settings mount on a packaged install — which is how a FULL
 * PAGE RELOAD mid-download finds its way back to the running job, since
 * `inAppUpdate` died with the page. A browser install never calls it at all.
 */
async function probeInAppUpdate() {
  try {
    const res = await fetch('/api/config/update-progress');
    const data = await res.json();
    if (!data || data.ok !== true) return;
    updaterAttached = data.updaterAttached === true;
    const job = data.job;
    // Adopt the server's job ONLY when this page is not already tracking one.
    // A live stream in this tab is strictly better information than a
    // snapshot, and overwriting it with one would make the ring jump
    // backwards on every re-entry.
    if (!inAppUpdate && job) {
      if (job.state === 'running' || job.state === 'applying') {
        // Running, but NOT streamed to this page — this tab has no reader for
        // it (it was reloaded). Show it, and let the poll below pick up the
        // ending. Deliberately does NOT start a second POST: that would be a
        // second download.
        inAppUpdate = { phase: 'streaming', job, version: job.version || null, failure: null, restartHint: false };
        pollInAppUpdate();
      } else if (job.state === 'staged') {
        inAppUpdate = {
          phase: 'staged', job: null, version: job.version || null, warning: job.warning || null,
          failure: job.error ? { reason: job.reason, error: job.error, hint: job.hint } : null,
          restartHint: false,
        };
      } else if (job.state === 'failed') {
        inAppUpdate = {
          phase: 'install-failed', job: null, version: null,
          failure: { reason: job.reason, error: job.error, hint: job.hint },
          restartHint: false,
        };
      }
    }
    renderIfSettingsMounted();
  } catch { /* the panel simply shows the ordinary check result — not worth an error box */ }
}

/**
 * The re-attached case: this page is watching a download it did not start (it
 * was reloaded mid-flight), so it has no stream. Poll the same read-only
 * endpoint the mount probe uses.
 *
 * 1.5 s, matching the restart poller's order of magnitude. It stops on any
 * terminal state and on any error, so it cannot outlive what it describes.
 */
function pollInAppUpdate() {
  const timer = setInterval(async () => {
    if (!inAppUpdate || inAppUpdate.phase !== 'streaming') { clearInterval(timer); return; }
    try {
      const res = await fetch('/api/config/update-progress', { cache: 'no-store' });
      const data = await res.json();
      const job = data && data.job;
      if (!job) { clearInterval(timer); inAppUpdate = null; renderIfSettingsMounted(); return; }
      if (job.state === 'running' || job.state === 'applying') {
        inAppUpdate.job = job;
      } else if (job.state === 'staged') {
        clearInterval(timer);
        inAppUpdate = { phase: 'staged', job: null, version: job.version || null, warning: job.warning || null, failure: null, restartHint: false };
      } else {
        clearInterval(timer);
        inAppUpdate = {
          phase: 'install-failed', job: null, version: null,
          failure: { reason: job.reason, error: job.error, hint: job.hint }, restartHint: false,
        };
      }
      renderIfSettingsMounted();
    } catch {
      clearInterval(timer);
    }
  }, 1500);
}

/**
 * The button. One confirm, then the whole thing runs to a restart.
 *
 * The dialog is `shared/confirm.js` — the same five-modal set the rest of the
 * app uses, not a sixth shape. Tone is `danger` for the same reason the git
 * flow's is: it ends in the app restarting under the user.
 *
 * WHAT THE DIALOG DELIBERATELY DOES NOT SAY is a download size. Nobody knows it
 * until the server has asked; quoting one here would be a number invented for
 * reassurance, which is the failure this project names as a fact and its
 * absence sharing a presentation. The real size appears the moment it is
 * measured, on the progress line.
 */
function onInstallInApp() {
  const v = classifyUpdate(state.updateCheck, state.version);
  if (v.kind !== 'available' || v.style !== 'download-installer') return Promise.resolve();
  if (updaterAttached !== true) return Promise.resolve();
  return confirmThen({
    title: 'Download and install this update?',
    message: 'v' + v.current + ' → v' + v.latest,
    detail: 'The Curator downloads the new version, checks it arrived complete and unaltered, then restarts ' +
      'into it — with no security warning to click through. Nothing is replaced until that check passes, so ' +
      'a failed download leaves this copy working. Your knowledge folder, API keys and Backup settings are untouched.',
    confirmLabel: 'Download and install',
    cancelLabel: 'Not now',
    tone: 'danger',
    onConfirm: () => runInAppUpdate(),
  });
}

/**
 * Stream `POST /api/config/update` and, when it reaches `staged`, finish.
 *
 * ── WHY IT AUTO-CONTINUES TO THE RESTART ─────────────────────────────────
 *
 * Because that is what the user asked for at the confirm dialog — "and then
 * the app restarts and that's it" — and because stopping to ask again after
 * the only long part is over is ceremony, not consent.
 *
 * It is safe to do so even if they have wandered off, and the safety is the
 * SERVER'S, not a guess made here: `POST /update/apply` re-checks
 * `hasActiveWrites()` at the moment of the swap. So an ingest started during
 * the download is not truncated — the finish is refused, this lands in the
 * `staged` state, and the panel says the update is downloaded and one button
 * away. That is the entire disagreement between "restart under them" and
 * "leave it hanging", resolved by the one participant that can actually see
 * whether a write is in flight.
 */
async function runInAppUpdate() {
  inAppUpdate = { phase: 'streaming', job: { phase: 'resolving' }, version: null, failure: null, restartHint: false };
  renderIfSettingsMounted();

  let res;
  try {
    res = await fetch('/api/config/update', { method: 'POST' });
  } catch (err) {
    return failInApp({ reason: 'offline', error: 'The Curator couldn’t reach its own server to start the update. Nothing was replaced.' });
  }

  if (!res.ok || !res.body) {
    // Every refusal on this route is plain JSON sent BEFORE any SSE header, so
    // it is readable here in full — the 409s (a write in flight, an update
    // already running) and the 501 (no updater engine attached) all land here
    // with a `reason` and a sentence already written for a person.
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return failInApp({
      reason: (data && data.reason) || 'unknown',
      error: plainError(data, { status: res.status, fallback: 'The update could not start.' }),
      hint: data && data.hint,
      releasesPageUrl: data && data.releasesPageUrl,
    });
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let staged = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let type = 'message';
        let payload = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) type = line.slice(6).trim();
          else if (line.startsWith('data:')) payload += line.slice(5).trim();
        }
        if (!payload) continue;
        let ev = null;
        try { ev = JSON.parse(payload); } catch { continue; }
        if (type === 'progress') {
          if (inAppUpdate && inAppUpdate.phase === 'streaming') {
            inAppUpdate.job = {
              phase: ev.phase, receivedBytes: ev.receivedBytes,
              totalBytes: ev.totalBytes, percent: ev.percent,
            };
            renderIfSettingsMounted();
          }
        } else if (type === 'staged') {
          staged = true;
          inAppUpdate = { phase: 'staged', job: null, version: ev.version || null, warning: ev.warning || null, failure: null, restartHint: false };
          renderIfSettingsMounted();
        } else if (type === 'error') {
          return failInApp(ev);
        }
      }
    }
  } catch (err) {
    return failInApp({ reason: 'interrupted' });
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }

  // The stream ended with no `staged` and no `error`: the server hung up
  // mid-download. Reported as its own thing rather than left on a ring that
  // will never move again — a progress display frozen forever is the exact
  // "my click didn't register" shape this app has already been reported for.
  if (!staged) {
    return failInApp({ reason: 'interrupted' });
  }
  await finishInAppUpdate();
}

/**
 * Swap the staged bundle in and restart. Also the `#btn-inapp-finish` button's
 * handler, so the manual and the automatic paths are literally the same code.
 */
async function finishInAppUpdate(opts) {
  if (!inAppUpdate || inAppUpdate.phase !== 'staged') return;
  // Only the "Close the connection and update" button sends a body; every
  // other finish is the bare POST it has always been.
  const stopConnections = !!(opts && opts.stopConnections === true);
  const version = inAppUpdate.version;
  const warning = inAppUpdate.warning || null;
  inAppUpdate = { phase: 'relaunching', job: null, version, warning, failure: null, restartHint: false };
  renderIfSettingsMounted();

  let res = null;
  try {
    res = await fetch('/api/config/update/apply', stopConnections
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stopConnections: true }) }
      : { method: 'POST' });
  } catch {
    // The process going away mid-request is the SUCCESS case here — the swap
    // happened and the server relaunched under us. `/api/restart` is treated
    // the same way by the git flow, and for the same reason. Fall through to
    // the poller, which is the thing that can actually tell the difference:
    // the app comes back, or it does not and the hint appears.
    pollForRestart(0, () => {
      if (inAppUpdate && inAppUpdate.phase === 'relaunching') {
        inAppUpdate.restartHint = true;
        renderIfSettingsMounted();
      }
    });
    return;
  }

  if (!res.ok) {
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    // Back to `staged`, NOT to a dead end: the verified bundle is still on
    // disk, so the honest state is "downloaded, not yet installed" and the
    // button that finishes it is still the right one to offer. The server
    // holds the same view — its own job record goes back to `staged` too.
    inAppUpdate = {
      phase: 'staged', job: null, version, warning,
      failure: {
        reason: (data && data.reason) || 'install-failed',
        error: plainError(data, { status: res.status, fallback: 'The update could not be installed.' }),
        hint: data && data.hint,
        releasesPageUrl: data && data.releasesPageUrl,
        // The Windows app: the server's offer to close the AI app connections
        // that hold the app (config.js connectionFacts — a count and a flag).
        ...(data && data.canStopConnections === true && Number.isInteger(data.connections)
          ? { connections: data.connections, canStopConnections: true } : {}),
      },
      restartHint: false,
    };
    renderIfSettingsMounted();
    return;
  }

  pollForRestart(0, () => {
    if (inAppUpdate && inAppUpdate.phase === 'relaunching') {
      inAppUpdate.restartHint = true;
      renderIfSettingsMounted();
    }
  });
}

/** One place that turns any named failure into the failed panel, so no arm can
 *  invent its own wording or forget the reason code. */
function failInApp(ev) {
  inAppUpdate = {
    phase: 'install-failed', job: null, version: null,
    failure: {
      reason: (ev && ev.reason) || 'unknown',
      error: (ev && ev.error) || 'The update stopped before it finished, and nothing was replaced — this copy of The Curator still works.',
      hint: ev && ev.hint,
      releasesPageUrl: ev && ev.releasesPageUrl,
    },
    restartHint: false,
  };
  renderIfSettingsMounted();
}

/** "Try again" on the failed panel. Clears the failure and re-runs from the
 *  top — no second confirm, because the user has already agreed to this exact
 *  operation and the button they just pressed says what it does. */
function onRetryInApp() {
  inAppUpdate = null;
  return runInAppUpdate();
}

// The `restartRequired` branch: the files on disk are ALREADY newer than
// the running process (a manual `git reset --hard`, or an update whose
// restart didn't take). Re-pulling would be pointless work against the
// live checkout — this only restarts.
function onRestartOnly(token) {
  return confirmThen({
    title: 'Restart The Curator?',
    message: 'The app will stop and start again to pick up the newer files already on disk.',
    detail: 'Anything mid-flight — adding a source, a backup — is interrupted. Nothing is downloaded or overwritten.',
    confirmLabel: 'Restart now',
    cancelLabel: 'Not now',
    tone: 'danger',
    onConfirm: async () => {
      if (!isCurrentMount(token)) return;
      state.updatePhase = 'restarting';
      state.updateResult = null;
      state.updateRestartHint = false;
      render(token);
      try { await fetch('/api/restart', { method: 'POST' }); } catch { /* expected */ }
      pollForRestart(token);
    },
  });
}

/**
 * Record the System check's run line (v3.67.0) from a /api/diagnostics/quick
 * answer's `liveCheck.runsOn`. `null` means "the server sent none" (an older
 * backend), which is distinct from `undefined`, "not read yet". The HTML and
 * the button's attributes are composed HERE, outside renderGeneral, because
 * that renderer is lifted by two suites (see its button's comment).
 */
/**
 * v3.72.1 (truth audit F8): a key save, a disconnect, an active-provider
 * switch or a build-model pick changes what the System check would report and
 * which model the Verify confirm names. Called on the success path of each, so
 * the next confirm re-reads and the old result rows say they predate it.
 */
function markSystemCheckStale() {
  state.liveRunsOn = undefined;
  state.liveRunsOnHtml = '';
  state.liveVerifyAttrs = '';
  if (state.quick && !state.quick.error) state.quick = Object.assign({}, state.quick, { stale: true });
}

function setLiveRunsOn(data) {
  const ro = (data && data.liveCheck && data.liveCheck.runsOn && typeof data.liveCheck.runsOn === 'object')
    ? data.liveCheck.runsOn : null;
  state.liveRunsOn = ro;
  state.liveRunsOnHtml = ro ? renderRunsOn(ro, { inSettings: true, id: 'settings-verify-runs-on' }) : '';
  state.liveVerifyAttrs = ro ? aiActionDisabledAttrs(ro, 'settings-verify-runs-on') : '';
}

/**
 * The Verify button. Opens the confirm at once, and — the first time — reads
 * the run line from the free, local /api/diagnostics/quick (the same answer a
 * system check gets), so the confirm states the model and the cost before
 * anything is spent. The system check's own results are NOT shown by this
 * read: only its `liveCheck` is kept.
 */
async function openLiveConfirm(token) {
  state.liveConfirmOpen = true;
  state.live = null;
  // v3.72.1 (truth audit F8): ALWAYS re-read. The line was fetched once per
  // mount and Settings stays one mount across sections, so after a build-model
  // switch in Providers the confirm named the OLD model and price. The read is
  // free and local; `undefined` renders the not-yet-read state meanwhile.
  state.liveRunsOn = undefined;
  state.liveRunsOnHtml = '';
  state.liveVerifyAttrs = '';
  render(token);
  try {
    const res = await fetch('/api/diagnostics/quick');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    setLiveRunsOn(data);
  } catch {
    if (!isCurrentMount(token)) return;
    setLiveRunsOn(null);
  }
  render(token);
}

async function onRunQuickCheck(token) {
  state.quickLoading = true;
  render(token);
  try {
    const res = await fetch('/api/diagnostics/quick');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.quick = data.error ? { error: plainError(data) } : Object.assign({}, data, { checkedAtMs: Date.now(), stale: false });
    if (!data.error) setLiveRunsOn(data);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.quick = { error: plainError(err) };
  } finally {
    if (isCurrentMount(token)) { state.quickLoading = false; render(token); }
  }
}

async function onVerifyAiConfirm(token) {
  state.liveLoading = true;
  render(token);
  try {
    const res = await fetch('/api/diagnostics/live', { method: 'POST' });
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    state.live = data;
    state.liveConfirmOpen = false;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.live = { ok: false, error: plainError(err) };
    state.liveConfirmOpen = false;
  } finally {
    if (isCurrentMount(token)) { state.liveLoading = false; render(token); }
  }
}


/**
 * Menu bar — record the mode.
 *
 * THE STATE ALWAYS COMES BACK FROM THE SERVER, never from the button that was
 * clicked. The server is the only thing that knows what is in the file, and
 * `setBackgroundMode()` REFUSES an unrecognised value rather than coercing it
 * — so optimistically marking the clicked button active would be exactly how
 * this screen comes to assert something false about the user's own choice.
 * On both the success and the refusal path the body carries the mode still in
 * force, and that is what gets rendered.
 */
async function onSetBackgroundMode(mode, token) {
  const cfg = state.config;
  if (!cfg || cfg.backgroundMode === mode) return;   // already there — nothing to save
  state.backgroundModeSaving = true;
  state.backgroundModeError = null;
  render(token);
  try {
    const res = await fetch('/api/config/background-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backgroundMode: mode }),
    });
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    // Present on BOTH the 200 and the 400, deliberately (see the route).
    if (state.config && typeof data.backgroundMode === 'string') {
      state.config.backgroundMode = data.backgroundMode;
      if (Array.isArray(data.backgroundModes)) state.config.backgroundModes = data.backgroundModes;
    }
    if (!res.ok) state.backgroundModeError = plainError(data, { status: res.status, fallback: (typeof browserPlatform === 'function' && browserPlatform() === 'win32') ? 'Could not change the tray icon setting.' : 'Could not change the menu bar setting.' });
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.backgroundModeError = plainError(err, { fallback: (typeof browserPlatform === 'function' && browserPlatform() === 'win32') ? 'Could not change the tray icon setting.' : 'Could not change the menu bar setting.' });
  }
  if (!isCurrentMount(token)) return;
  state.backgroundModeSaving = false;
  render(token);
}


async function onSaveDefaultDomain(value, token) {
  state.defaultDomainSaving = true;
  render(token);
  try {
    const res = await fetch('/api/config/default-domain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultDomain: value || null }),
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!isCurrentMount(token)) return;
    if (res.ok && data && Object.hasOwn(data, 'defaultDomain')) {
      if (state.defaultDomainInfo) state.defaultDomainInfo.defaultDomain = data.defaultDomain;
      state.defaultDomainError = null;
    } else {
      // v3.72.1 (truth audit F11): this wrote `data.defaultDomain` — undefined
      // on a 400 — into the selector, which then read "unset" while the server
      // kept the previous value. Now the old value stays, the refusal is shown,
      // and the domain list is re-read (the likely cause is a domain renamed or
      // deleted since the list loaded).
      state.defaultDomainError = plainError(data, { status: res.status, fallback: 'The default domain was not saved.' });
      try {
        const again = await fetch('/api/config/default-domain');
        const dd = again.ok ? await again.json() : null;
        if (isCurrentMount(token) && dd && typeof dd === 'object') state.defaultDomainInfo = dd;
      } catch { /* keep what is on screen */ }
    }
  } catch (err) {
    if (isCurrentMount(token)) state.defaultDomainError = plainError(err, { fallback: 'The default domain was not saved.' });
  } finally {
    if (isCurrentMount(token)) { state.defaultDomainSaving = false; render(token); }
  }
}


/** PURE. A folder route's `warnings: [{code, message}]` as one sentence run, or null. */
function folderWarningText(body) {
  const list = body && Array.isArray(body.warnings) ? body.warnings : [];
  const words = list.map((w) => (w && typeof w.message === 'string' ? w.message.trim() : '')).filter(Boolean).slice(0, 5);
  return words.length ? words.join(' ') : null;
}

async function onChooseFolder(token) {
  // Opens a native, BLOCKING Finder dialog via osascript on the server's
  // machine. Deliberately not exercised by automated browser verification
  // for this view (see this session's report) — it's a real OS-level
  // picker, not something a headless click can drive or safely dismiss.
  state.pickingFolder = true;
  render(token);
  try {
    const res = await fetch('/api/config/pick-folder', { method: 'POST' });
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    if (data.cancelled) { /* user hit Cancel in Finder — nothing to do */ }
    // v3.87.1: a picker failure is shown INLINE with the typed-path fallback
    // (renderTypedFolderFallback), never by replacing the block — the old
    // `configError` route hid the path row and every control with it.
    else if (data.error) {
      state.folderPickError = [plainError(data), data.hint].filter((x) => typeof x === 'string' && x.trim()).join(' ');
      state.folderPickReason = typeof data.reason === 'string' ? data.reason : null;
      rememberErrorDetail(state.folderPickError, errorDetailOf(plainError(data)));
      state.typedFolderError = null;
    }
    else { state.folderPickError = null; state.folderPickReason = null; state.folderWarning = folderWarningText(data); await loadConfig(token); }
  } catch (err) {
    if (isCurrentMount(token)) { state.folderPickError = plainError(err); state.folderPickReason = null; state.typedFolderError = null; }
  } finally {
    if (isCurrentMount(token)) { state.pickingFolder = false; render(token); }
  }
}

/** v3.87.1 — use a typed folder path, through the EXISTING POST /api/config/domains-path. */
async function onUseTypedFolder(typed, token) {
  if (state.typedFolderBusy) return;
  const value = typeof typed === 'string' ? typed : '';
  state.typedFolderValue = value;
  if (!value.trim()) {
    state.typedFolderError = 'Paste the full path of your knowledge folder first.';
    render(token);
    return;
  }
  state.typedFolderBusy = true;
  state.typedFolderError = null;
  render(token);
  try {
    const res = await fetch('/api/config/domains-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: value }),
    });
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    if (!isCurrentMount(token)) return;
    if (!res.ok) {
      state.typedFolderError = plainError(data, { status: res.status });
      return;
    }
    state.folderPickError = null;
    state.folderPickReason = null;
    state.folderWarning = folderWarningText(data);
    state.typedFolderValue = '';
    await loadConfig(token);
  } catch (err) {
    if (isCurrentMount(token)) state.typedFolderError = plainError(err);
  } finally {
    if (isCurrentMount(token)) { state.typedFolderBusy = false; render(token); }
  }
}

async function onCopyPath(token, btn) {
  if (!state.config) return;
  // D10: the pressed button answers ("Copied ✓" / "Couldn’t copy"), no repaint.
  await copyPress(btn, state.config.domainsPath);
}

// ── TEST SEAM (v4.6.0) ─────────────────────────────────────────────────────
// scripts/test-settings-behaviour.js imports this module in Node and mounts
// it over fixtures; outcomes a press would leave (a refusal, a failed update,
// a trash outcome) are set through here, then the REAL render paints them.
// Nothing in the app reads it.
export const __testing = Object.freeze({
  get state() { return state; },
  // The kept read (final round 2): what a knowledge-folder switch does.
  dropKeptRead() { keptRead = null; },
  get keptRead() { return keptRead; },
  repaint() { render(myMountToken); },
  switchTab(id) { switchSettingsTab(id, { focus: false }); },
  loadAiHealth() { return loadAiHealth(myMountToken); },
  get ai() { return ai(); },
});
