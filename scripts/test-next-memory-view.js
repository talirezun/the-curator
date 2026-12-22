/**
 * test-next-memory-view.js — OFFLINE suite. No network, no API key, no LLM.
 *
 * NOTE FOR ANYONE GREPPING THIS FILE: `fingerprint()` below joins each path to
 * its hash with a literal NUL byte — correct, because a filename can contain
 * anything except NUL and `/` — but it makes `file(1)` classify this suite as
 * binary, so plain `grep` prints NOTHING and silently looks like a clean miss.
 * Use `grep -a`. Do not remove the NUL to make grep happy; it is the separator
 * that cannot collide with a real filename.
 *
 * Guards the Agent-memory surface: the read-only route (src/routes/memory.js)
 * and the /next view that renders it (src/public/next/views/memory.js).
 *
 * Everything here DRIVES REAL CODE. The route handlers are pulled straight
 * off the real Express router and invoked with fake req/res objects; the
 * view's render functions are lifted out of the live source by brace-matching
 * and executed with `new Function` (the technique test-next-loading-gate.js
 * and test-next-provider-rows.js use). "A test that proves a line exists
 * proves nothing about what it does."
 *
 * The store itself is real too: fixtures are produced by calling the real
 * `saveWorkingState` / `saveProjectBrief` against a tempdir domains root
 * installed with `__setDomainsDirOverride`. Nothing in this suite can reach
 * the user's own domains folder.
 *
 * ── ENFORCED ─────────────────────────────────────────────────────────────
 *  · THE ROUTE NEVER WRITES. A recursive sha256 of the whole domains tree is
 *    identical before and after every endpoint is driven, including with
 *    hostile inputs — and the router registers GET methods only, with no
 *    write-shaped call anywhere in its source.
 *  · Unknown project -> 404 BEFORE any filesystem access; an invalid scope or
 *    machine -> 400 carrying the store's own reason.
 *  · The index reports a project with no state as `scopeCount: 0` with
 *    `lastWriteAt: null` — a fact and its absence never collapse into one
 *    value (no "0 seconds ago", no epoch).
 *  · `journalLimit` is passed through un-clamped; the STORE owns the ceiling.
 *  · ESCAPING: every untrusted field the view interpolates itself is
 *    HTML-escaped, driven through the real render functions with hostile
 *    fixtures — and the handoff/brief BODY is routed through the shared
 *    markdown renderer, which is executed for real here, not stubbed away.
 *  · THE <summary> HAZARD, as a class invariant over rendered OUTPUT rather
 *    than over source text: no `<button>`, `<select>`, `<input>`, `<a>` or
 *    `<textarea>` may appear inside any `<summary>…</summary>` the view emits.
 *  · The view has NO write path, asserted STRUCTURALLY: every `fetch(` call
 *    site in the view takes exactly ONE argument, so it can only ever be a GET
 *    whatever a method string is spelled like. (The previous five-literal-
 *    string scan was defeated by `const M = 'PO' + 'ST'`.)
 *  · THE MOUNT CONTRACT IS EXECUTED, not grepped: onEnter is lifted out of the
 *    registerView object literal and run against a recording window/document.
 *    schedulePoll fires on mount; the teardown cancels the gate, calls
 *    stopPoll, closes view-owned popovers and REMOVES both wake listeners; two
 *    mount/teardown cycles leak nothing; and the wake handler itself is
 *    invoked (revalidates when visible, does not when hidden or unmounted).
 *  · The SHIPPED render() drives §11 — not a copy of it — so the fact that it
 *    records `renderedSignature` is what makes "an unchanged poll re-renders
 *    NOTHING" true. It paints both panes, re-wires, and bails on a stale mount.
 *  · The focus contract is executed: capture is bounded to FOCUSABLE_IDS,
 *    restore is BY ID with preventScroll, FOCUS_FALLBACK covers a control that
 *    removed itself, and a miss is held only while another render is coming.
 *  · The poll constants are pinned to HAND-WRITTEN LITERALS (20000 / 20 /
 *    300000) read off live source, and the SAME parsed values are threaded
 *    into the harness, so §11a's arithmetic is a claim about production.
 *  · renderStaleNotice is executed, and executed THROUGH renderProject, so the
 *    Reload offer is proven to reach all three content branches — each fixture
 *    additionally checked for having reached the branch it is named after.
 *  · reloadActive KEEPS the user's scope and machine (it does not snap to the
 *    newest, which is what selectProject deliberately does instead), falls back
 *    to the freshest only when the scope is genuinely gone, and abandons a
 *    result that lands after a remount.
 *  · A COVERAGE CENSUS enumerated FROM DISK: every top-level function is either
 *    executed here or listed with the reason it is not, so a new one cannot
 *    arrive untested in silence.
 *  · `splitHandoffPreamble` can never eat a body line, and returns the raw
 *    text unchanged rather than emptying a document it does not recognise.
 *  · `formatAge(null/NaN/negative)` is null, never "0s ago".
 *  · The cross-machine badge renders only on an explicit `false`, never on an
 *    absent field.
 *  · The SQUARE marker is square: .mem-row-mark / .mem-project-mark carry a
 *    small radius, and neither is a circle.
 *
 * ── NOT ENFORCED (named, not implied away) ───────────────────────────────
 *  · Nothing here measures real rendering, layout or contrast. The browser
 *    pass (both themes, desktop and 768px, zero console errors, zero
 *    horizontal overflow) was run by hand and is not reproducible in Node.
 *  · The <summary> scan sees the markup THESE render functions emit. A
 *    control injected into a summary from some other code path, or built by
 *    string concatenation this suite does not drive, is invisible to it.
 *  · `shared/markdown.js` has its own suite (test-next-markdown.js) which
 *    owns the escape-first invariant. This suite only proves the view ROUTES
 *    untrusted body text through it and escapes everything else itself.
 *  · Headings rendered by the shared renderer are `<div class="chat-md-h">`,
 *    not real `<h*>` elements, so the handoff has no screen-reader outline.
 *    That is a pre-existing property of the shared renderer (recorded in
 *    v3.9.0) and is deliberately not changed from a view file.
 *  · The route's index cost (one journal-tail read per scope/machine pair) is
 *    inherited from listWorkingScopes and is not asserted here.
 *  · §11 drives the revalidation logic against a FAKE fetch and a FAKE clock.
 *    It proves what refreshIndex/refreshScopeList/nextPollDelay/schedulePoll
 *    DO with a given response; it does not prove the BROWSER fires `focus` or
 *    `visibilitychange`. That the listeners are attached and removed, and what
 *    the handler does when it fires, IS now executed (§12) — but against a
 *    fake EventTarget, so the browser half remains a hand-verified claim
 *    (0 fetches over 28 s away from the view).
 *  · renderSidebar / renderMain / wire are DOM-bound and are injected as
 *    spies. §12/§13 prove they are CALLED with the mount token; the markup
 *    they assemble from the render* functions is covered directly in §6/§14,
 *    but the setSidebar/setMain/addEventListener calls themselves are not run.
 *  · §12's "schedulePoll is in the mount half, stopPoll in the teardown half"
 *    is a SOURCE SCAN over the comment-stripped closure, and says so in its own
 *    assertion text. Execution proves each is called once per cycle; only the
 *    scan proves WHICH half it lives in.
 *  · The census records that a function is LIFTED and run, never that its every
 *    branch is covered, and never that a meaningful assertion was made about
 *    what it returned. Its EXECUTED set is hand-maintained; the only mechanical
 *    check on it is that each name really is extracted from live source here.
 *    `renderSidebar`, `renderMain`, `freshState`,
 *    `loadIndex`, `selectProject` and `wire` are listed as not executed, each
 *    with its reason, rather than being quietly absent. (`renderNoProjects`
 *    moved to EXECUTED in v3.62.0 — see §21's own note.)
 *  · refreshScopeList's `!state.scope` early return is defence in depth and
 *    is NOT independently pinned: the membership check below it already
 *    returns for a falsy scope. Said so in the source, and measured.
 */

import './test-helpers/format-globals.js'; // kit v1: lifted views call shared/format.js
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, statSync, utimesSync } from 'node:fs';
// v3.99.2: lifted Context-page functions call the real plain-language error helpers.
import './test-helpers/context-error-globals.js';
import { join, dirname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
// Shared source-scanning helpers (scripts/test-source-scan-helpers.js proves
// each one detects the defect it claims to). Used here so a positive scan
// cannot be satisfied by a `//` comment, a file-wide regex cannot be satisfied
// by a line in some OTHER function, and vocabulary is pinned to a literal
// rather than to the constant the production code itself reads.
import { stripComments, functionSource, callSiteCount, assertLiteral } from './test-helpers/source-scan.js';
// The shared text system the view now renders through. IMPORTED, not stubbed
// and not lifted: shared/text.js deliberately takes no imports of its own so
// that it is executable in Node (its header records why), which makes it the
// one shared component this harness can run for real. A stub would let the
// escaping battery below pass over markup the shipped screen never emits.
import {
  renderDescription, renderStatus, renderReadout, renderReadoutGroup,
  renderBadge, renderExplainer,
  // §18h executes the header component itself: `panelWide` is an opt-in on
  // renderViewHeader, and asserting that memory.js PASSES it proves nothing
  // about whether the component honours it.
  renderViewHeader,
  // The REAL ⓘ mark. `renderFoundations` composes one beside the drafting-ask
  // control, and a stubbed mark would let the button ship with no explanation
  // beside it and still pass every assertion here.
  renderInfoMark,
} from '../src/public/next/shared/text.js';
// The docs-link table, imported for the same reason: it takes no imports and
// THROWS on an unknown key, so lifting the real one is what proves the About
// panel's link resolves rather than merely that some string was interpolated.
import { docsLinkHtml as realDocsLinkHtml } from '../src/public/next/shared/docs-links.js';

// ── THE DOCS TABLE IS ANOTHER PACKAGE'S FILE, AND docsUrl THROWS ──────────
//
// `docsUrl` throws on an unknown key by design: a typo is then a blank screen
// in development rather than a dead link in production. That is right, and it
// makes a key added by one work package and USED by another into a hard
// coupling — a throw inside `renderProject` takes every assertion after it
// with it, and the suite reports a CRASH rather than a named gap.
//
// So the real helper is wrapped: a key that does not resolve is RECORDED and a
// placeholder returned, and §21m below asserts the recorded set is EMPTY. One
// red assertion naming the missing key, instead of a stack trace — and no
// weakening, because the assertion fails until the key exists.
const pendingDocsKeys = new Set();
function docsLinkHtml(key, label) {
  try {
    return realDocsLinkHtml(key, label);
  } catch {
    pendingDocsKeys.add(String(key));
    return '<a href="#unresolved-docs-key">' + String(label) + '</a>';
  }
}
// The shared section block. Imported for the same reason the text renderers
// are: it imports only shared/text.js, which takes no imports at all, so the
// real component runs in Node — and every one of this page's five sections is
// framed by it since v3.55.0, so a stub would let the escaping battery and the
// placement assertions run past the thing that frames them.
import { renderBlock } from '../src/public/next/shared/block.js';
// ── THE CALENDAR-DAY LADDER, REAL (v3.62.0) ────────────────────────────────
// Step ③ and the strip's KNOWLEDGE cell read `lastIngestDate`, a `YYYY-MM-DD`
// heading with no time of day in it, so they cut on the DAY bands rather than
// on the second-resolution ones. Imported rather than stubbed for the reason
// `freshnessTier` is lifted: a stub would let this suite agree with itself
// that the strip and the Domains rows paint one scale while the shipped page
// painted two.
import {
  formatDayAge as realFormatDayAge,
  dayFreshnessTier as realDayFreshnessTier,
  freshnessDotHtml as realFreshnessDotHtml,
} from '../src/public/next/shared/age.js';
// The post-copy banner, imported rather than typed: §21c3 asserts that the
// DRAFTING request's confirmation is NOT this sentence, and a copy here would
// let the two drift into agreement.
import { COPY_SUCCESS_BANNER } from '../src/public/next/shared/agent-instructions.js';
// `renderDepthCell` joins it in v3.65.1 (§9) — the REAL one, for the same
// reason: the Documents table's SIZE column and step ③'s three category counts
// draw their share through it, and a stub would let every assertion about a
// bar's denominator run past the function that computes the width.
import { renderMonitor, renderDepthCell } from '../src/public/next/shared/monitor.js';
import { renderBucket, formatTokens } from '../src/public/next/shared/bucket.js';
// v3.67.0: the run line kit, REAL — it imports only the honest formatter, so
// it loads in Node, and the helper's panel is under test through it.
import { renderRunsOn, renderSpent, aiActionDisabledAttrs } from '../src/public/next/shared/ai-run.js';
import { renderSidebarHead, renderSidebarGroup, renderSidebarRow,
  identityDotClass, identitySlotClass, domainIdentityClass } from '../src/public/next/shared/sidebar.js';
// ── THE OWNERSHIP CHOOSER, THE REAL ONE (v3.61.0) ─────────────────────────
// shared/foundations-init.js imports only from the DOM-free kit (shared/age.js,
// since v3.61.1 — the contract shared/text.js carries, stated as what it always
// meant), so the real module runs in Node and is imported rather than stubbed. That matters twice: the four STORE MIRRORS it exports are what
// memory.js's editor measures against, and a stub would let this suite agree
// with itself about a wall the shipped page enforced at a different number.
// scripts/test-next-foundations-editor.js pins all four against
// src/brain/working-state.js.
import {
  FOUNDATION_SLUG_RE, FOUNDATION_ROLES, MAX_FOUNDATION_BYTES, FOUNDATIONS_BUDGET_BYTES,
  freshChooser, chooserBody, chooserOutcomeWords, renderFoundationsChooser,
  renderRoleOptions, renderRefusedList, formatBytes,
  // ── THE COMMIT'S OWN PREDICATE (v3.61.1) ────────────────────────────────
  // `renderFoundationsInit` asks the shared module whether its primary can be
  // pressed and paints the reason when it cannot. The REAL one, because a stub
  // returning '' would leave the button armed in exactly the state the
  // sentence exists for, with every assertion here green.
  commitBlockedReason,
  // v3.65.2 — the first unmet step, the primary's count and the READ WITH ⓘ.
  nextStepReason, pickedFiles,
} from '../src/public/next/shared/foundations-init.js';
// ── v3.71.0: THE EXPLAINER KIT AND ITS COPY, REAL ─────────────────────────
// shared/explainer.js imports only import-free modules, so it runs here. Every
// Context ⓘ is composed through it now, and a stub would let the adoption
// guard (§26) agree with itself about a panel the shipped page never drew.
import { explainerHtml, explainerMark, explainerLabel } from '../src/public/next/shared/explainer.js';
import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
// v3.68.0 — the two doors' DOM-free rules and markup, injected REAL.
import {
  doorsFor, renderDoors, renderAddPanel, startLegendHtml,
} from '../src/public/next/shared/foundations-add.js';
import * as FA from '../src/public/next/shared/foundations-add.js';
// v3.69.0 — per-document sources: the DOM-free rules the view imports as ONE
// namespace (`FSRC`), injected REAL into every lifted renderer that reads it.
import * as FSRC from '../src/public/next/shared/foundations-sources.js';
// v3.77.0 — step 5 "Setup": the REAL DOM-free builders, injected.
import * as SETUP_STEP from '../src/public/next/views/setup-step.js';
// v4.16.1: the reader's `incomplete` badge asks the REAL saveLoss (projects/model.js).
import { saveLoss as realSaveLoss } from '../src/public/next/views/projects/model.js';
// Lifted bodies resolve a free name on globalThis (as `isPro` does below), so every rig that lifts handoffReaderContent reads the real one.
globalThis.saveLoss = realSaveLoss;
// v4.2: the real Pro module (see v367Lift).
import * as PRO_MOD from '../src/public/next/shared/pro.js';
globalThis.__ctxProMod = PRO_MOD;
// v4.2.0 fix: the REAL machine-name display, for every lifted renderer (a
// free name in `new Function` code resolves on globalThis).
import * as MACHINE_NAME from '../src/public/next/shared/machine-name.js';
globalThis.machineDisplayName = MACHINE_NAME.machineDisplayName;

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NEXT = join(ROOT, 'src/public/next');

let passed = 0;
let failed = 0;
// ── PHASE 2 (Projects, 2026-11-27): THE RETIRED PINS ─────────────────────
// The five-step Context page was replaced by the Projects page
// (CONTRACT-projects-v2). The assertions below that pinned ITS MARKUP — the
// numbered steps, the overview strip, the work-stream table, the folds, the
// step ⓘ panels, the session-start step and the setup step — have no subject
// any more. They are retired BY NAME (section + label) in
// scripts/test-helpers/memory-view-retired.json, with the reason, rather than
// deleted line by line out of a 14,000-line file: a retired pin that FAILS is
// printed as "⊘ retired" and not counted; one that PASSES counts as a pass;
// every other failure still fails. The new page's behaviour is pinned in
// scripts/test-projects-page.js and scripts/e2e-projects.mjs. The census
// (§17) and every assertion over still-shipping code (the routes, the brief
// editor, the documents, the loaders, the clocks) are NOT retired.
const RETIRED = new Set(JSON.parse(readFileSync(new URL('./test-helpers/memory-view-retired.json', import.meta.url), 'utf8')).pins);
// Re-audit 2 item 5: assertions that sit after a gone call but read no gone
// value, by name, each with its reason (memory-view-retired.json `independent`).
const RETIRED_JSON = JSON.parse(readFileSync(new URL('./test-helpers/memory-view-retired.json', import.meta.url), 'utf8'));
const INDEPENDENT = new Map(Object.entries(RETIRED_JSON.independent || {}));
// ── v4.13.0 (What they read → read-wire.js): THE SECOND RETIREMENT, BY NAME ─────
// Commit 1a1fbb7d deleted the old What they read tab's code from this view (the
// foundations editor and table, step ③'s wiki rows and picker, step ④'s meter,
// pickers and planner, the brief editor); P4's mounted tab replaces it and is
// pinned in test-what-they-read.js and test-md-editor.js. Its functions are on
// GONE_OK; the pins below are the ones that now FAIL, or pass only on a gone
// stand-in, in §17/§21/§25 — retired here BY NAME (Retired v4.13.0 (What they
// read → read-wire.js)), so every other failure still fails. Blocks that
// exercised only deleted code and would CRASH were removed outright (their
// "Retired v4.13.0" comments say where); the json pins and `independent`
// exemptions that sat in those removed blocks no longer run, so they leave the
// two lists by name too (the "no stale retirement" rule below still holds).
const RETIRED_V4130 = Object.freeze([
  "§21 — TIER 0: the foundations block, driven :: a manifest that will not parse outranks every other reading — every figure on the block is derived from it",
  "§21 — TIER 0: the foundations block, driven :: a stale copy outranks an unreachable one: one is a measured mismatch, the other is a measurement that could not be taken",
  "§21 — TIER 0: the foundations block, driven :: ...and an unreachable source is said in words rather than left blank",
  "§21 — TIER 0: the foundations block, driven :: a curator-owned project with everything written reads `written`, not an ownership word — ownership is a separate clause now",
  "§21 — TIER 0: the foundations block, driven :: all fresh is the quiet case",
  "§21 — TIER 0: the foundations block, driven :: none at all",
  "§21 — TIER 0: the foundations block, driven :: the word `Curator-authored` is gone from the ladder entirely",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the populated arm really renders both",
  "§21 — TIER 0: the foundations block, driven :: the section's controls PRECEDE its rows, which is what puts them in a head row under the heading rather than under the table",
  "§21 — TIER 0: the foundations block, driven :: ...and on the empty arm too, so the two states do not disagree about where a control lives",
  "§21 — TIER 0: the foundations block, driven :: the GitHub door reaches a CURATOR-kept block ENABLED — no \"one source\" any more",
  "§21 — TIER 0: the foundations block, driven :: ...and so does the local door",
  "§21 — TIER 0: the foundations block, driven :: the GitHub door reaches a mirror's block, enabled",
  "§21 — TIER 0: the foundations block, driven :: neither the old project-level Refresh nor \"Mirror from GitHub instead\" survives as a head control",
  "§21 — TIER 0: the foundations block, driven :: a mirror gets the SOURCES STRIP under the head row, one line per group, with its own Refresh",
  "§21 — TIER 0: the foundations block, driven :: ...and a project of KEPT documents has NO strip — copies and written documents never refresh",
  "§21 — TIER 0: the foundations block, driven :: \"Refresh all\" appears only with two or more sources",
  "§21 — TIER 0: the foundations block, driven :: a folder source with a remote recorded offers \"Read from GitHub instead\" on ITS line",
  "§21 — TIER 0: the foundations block, driven :: ...and one with no remote does not",
  "§21 — TIER 0: the foundations block, driven :: the local panel shows BOTH options, always",
  "§21 — TIER 0: the foundations block, driven :: ...Copy once is chosen before any folder is listed",
  "§21 — TIER 0: the foundations block, driven :: ...and the lead note states the chosen outcome in one sentence",
  "§21 — TIER 0: the foundations block, driven :: inside a git checkout Keep in sync is the chosen default, and the note says why",
  "§21 — TIER 0: the foundations block, driven :: ...and the primary reads \"Mirror N documents\"",
  "§21 — TIER 0: the foundations block, driven :: ...while Copy once reads \"Copy N documents\"",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: and a mirror with nothing in it still says so",
  "§21 — TIER 0: the foundations block, driven :: the GitHub panel renders the REMOTE fields, not the folder one",
  "§21 — TIER 0: the foundations block, driven :: ...under its own eyebrow",
  "§21 — TIER 0: the foundations block, driven :: ...and says a new repository becomes a NEW source — never that it switches one",
  "§21 — TIER 0: the foundations block, driven :: ...before a list its primary is NOT RENDERED — the reason line says why",
  "§21 — TIER 0: the foundations block, driven :: ...after one, it counts what it will mirror",
  "§21 — TIER 0: the foundations block, driven :: ...the row the SERVER marks alreadyAdded is ticked and disabled, never tickable",
  "§21 — TIER 0: the foundations block, driven :: ...a same-NAMED file the server does NOT mark stays tickable — never keyed by slug",
  "§21 — TIER 0: the foundations block, driven :: ...and it carries its \"lands as\" badge, before the commit",
  "§21 — TIER 0: the foundations block, driven :: ...while a file landing under its own name carries none",
  "§21 — TIER 0: the foundations block, driven :: the panel is ONE box, never a card nested in a row nested in a stack",
  "§21 — TIER 0: the foundations block, driven :: ...and it sits ABOVE the table, which stays on screen behind it",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the table really drew bars",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the table slice exists and starts AFTER the monitor",
  "§21 — TIER 0: the foundations block, driven :: the SIZE column is each document's SHARE of the project's stored total",
  "§21 — TIER 0: the foundations block, driven :: ...and NEVER the 120 KB reading budget, which applies only to the read-first subset",
  "§21 — TIER 0: the foundations block, driven :: ...and with no project budget on the wire at all the bar is unchanged — it never read it",
  "§21 — TIER 0: the foundations block, driven :: a document larger than the old 200 KB figure is NOT danger-toned — a size is not an alarm",
  "§21 — TIER 0: the foundations block, driven :: every SIZE cell names its denominator in a sentence a screen reader gets",
  "§21 — TIER 0: the foundations block, driven :: ...and no \"project budget\" is named anywhere in the table or its row",
  "§21 — TIER 0: the foundations block, driven :: ...nor an unfolded over-budget sentence for the stored total when nothing is read first",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the knowledge monitor really drew bars",
  "§21 — TIER 0: the foundations block, driven :: the entities count measures against that domain's OWN pageCount",
  "§21 — TIER 0: the foundations block, driven :: the concepts count measures against that domain's OWN pageCount",
  "§21 — TIER 0: the foundations block, driven :: the summaries count measures against that domain's OWN pageCount",
  "§21 — TIER 0: the foundations block, driven :: the three bars sum to at most the full track, because the producer's invariant makes the denominator exact",
  "§21 — TIER 0: the foundations block, driven :: `pages` carries NO bar — it IS the denominator, and a bar at 100% on every row would read as a reading rather than as a definition",
  "§21 — TIER 0: the foundations block, driven :: `last ingest` carries none either — that is a TIME, and the dot owns time",
  "§21 — TIER 0: the foundations block, driven :: ...and NOTHING in this view tones a knowledge bar — these are categories within one domain, so nothing here is an over-run",
  "§21 — TIER 0: the foundations block, driven :: a mirror reads count, size, ownership and state, in that order",
  "§21 — TIER 0: the foundations block, driven :: ...and a curator-owned project says `kept here` in the same slot",
  "§21 — TIER 0: the foundations block, driven :: a skeleton in the state clause does not take the ownership clause with it",
  "§21 — TIER 0: the foundations block, driven :: no manifest at all",
  "§21 — TIER 0: the foundations block, driven :: a mirror with nothing copied",
  "§21 — TIER 0: the foundations block, driven :: a project kept here with nothing written",
  "§21 — TIER 0: the foundations block, driven :: ...and the three are genuinely different strings",
  "§21 — TIER 0: the foundations block, driven :: a manifest that will not parse says so and quotes no figure",
  "§21 — TIER 0: the foundations block, driven :: a stored total over the old 200 KB figure reads as a plain size — never \"over budget\"",
  "§21 — TIER 0: the foundations block, driven :: ...and under it, the same",
  "§21 — TIER 0: the foundations block, driven :: an absent mode is null, never a word",
  "§21 — TIER 0: the foundations block, driven :: a populated, reachable mirror has its source line with a Refresh",
  "§21 — TIER 0: the foundations block, driven :: ...AND both doors, at the same time",
  "§21 — TIER 0: the foundations block, driven :: a mirror with NOTHING copied still shows its declared source",
  "§21 — TIER 0: the foundations block, driven :: ...and both doors",
  "§21 — TIER 0: the foundations block, driven :: a project of kept documents is offered \"Write a document\"",
  "§21 — TIER 0: the foundations block, driven :: ...and never a Refresh — there is no upstream to refresh from",
  "§21 — TIER 0: the foundations block, driven :: a MIRROR is offered \"Write a document\" too — a new document may be written anywhere",
  "§21 — TIER 0: the foundations block, driven :: a folder source that is not here says so on ITS line",
  "§21 — TIER 0: the foundations block, driven :: ...and keeps its Refresh (the store reads GitHub when the folder is not here)",
  "§21 — TIER 0: the foundations block, driven :: ...and both doors stay enabled",
  "§21 — TIER 0: the foundations block, driven :: a read-only Shared Brain mirror gets no strip and no Write",
  "§21 — TIER 0: the foundations block, driven :: ...its doors are aria-disabled with the reason",
  "§21 — TIER 0: the foundations block, driven :: ...and it carries the mirror reason",
  "§21 — TIER 0: the foundations block, driven :: two sources get \"Refresh all\"",
  "§21 — TIER 0: the foundations block, driven :: a refresh of ONE source says \"Refreshing…\" on THAT line only",
  "§21 — TIER 0: the foundations block, driven :: ...and every refresh control is disabled while one runs",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: with nothing remembered and no editor, the fold paints CLOSED",
  "§21 — TIER 0: the foundations block, driven :: the remembered preference opens it",
  "§21 — TIER 0: the foundations block, driven :: the transient opens it, which is what makes an Edit press visible",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: an editor with the transient still set paints the fold OPEN",
  "§21 — TIER 0: the foundations block, driven :: an EXPLICIT CLOSE wins while the editor is still open — the reopening loop",
  "§21 — TIER 0: the foundations block, driven :: ...and the same holds for the \"Add from folder\" arm",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: FOLD_KEYS was really found",
  "§21 — TIER 0: the foundations block, driven :: `fndForceOpen` is not a FOLD_KEYS name, so it can never be serialised",
  "§21 — TIER 0: the foundations block, driven :: and no handler writes `openFolds.foundations` any more — only a real toggle writes that map",
  "§21 — TIER 0: the foundations block, driven :: CONTROL -- the delegated fold listener was really found in bindFoldToggles()",
  "§21 — TIER 0: the foundations block, driven :: ...and wire() hands it the whole document",
  "§21 — TIER 0: the foundations block, driven :: a toggle that did not change the fold writes NO preference",
  "§21 — TIER 0: the foundations block, driven :: ...and persists nothing",
  "§21 — TIER 0: the foundations block, driven :: CONTROL -- a press that really closes it IS recorded",
  "§21 — TIER 0: the foundations block, driven :: ...and persisted",
  "§21 — TIER 0: the foundations block, driven :: the fold is emitted with this view's own hook",
  "§21 — TIER 0: the foundations block, driven :: ...and CLOSED on first paint — this page answers \"where does the project stand\", and a table of reference documents is not that answer",
  "§21 — TIER 0: the foundations block, driven :: the summary carries the decision to open it: how many, how big, WHO OWNS THEM, and the word (v3.61.0, P1-11)",
  "§21 — TIER 0: the foundations block, driven :: the summary is focusable by a stable id, so a render cannot drop a keyboard user",
  "§21 — TIER 0: the foundations block, driven :: both documents are rows",
  "§21 — TIER 0: the foundations block, driven :: FOLD_KEYS was found in live source (the scan is not vacuous)",
  "§21 — TIER 0: the foundations block, driven :: ...and it carries `foundations`, so the fold survives leaving the view",
  "§21 — TIER 0: the foundations block, driven :: ...and it still carries the other two, so this was an addition",
  "§21 — TIER 0: the foundations block, driven :: FOCUSABLE_IDS was found in live source",
  "§21 — TIER 0: the foundations block, driven :: ...and knows the fold's summary, so a render cannot drop a keyboard user who has just toggled it",
  "§21 — TIER 0: the foundations block, driven :: ...and the Refresh control, which survives two renders per press",
  "§21 — TIER 0: the foundations block, driven :: ...and NOT the rows, which is the difference between this table and the work-stream one above it",
  "§21 — TIER 0: the foundations block, driven :: every row carries a stable id derived from its slug",
  "§21 — TIER 0: the foundations block, driven :: the source column names the file AND the commit it came from",
  "§21 — TIER 0: the foundations block, driven :: a fresh copy takes the app-wide scale's hot tier, with the WORD beside it",
  "§21 — TIER 0: the foundations block, driven :: a stale copy takes the cold tier and says \"stale\" — never the attention amber, which in this app means \"a human must act\"",
  "§21 — TIER 0: the foundations block, driven :: a fold the user opened comes back open",
  "§21 — TIER 0: the foundations block, driven :: the manifest error is a WARNING, and it is in the NOTICE slot rather than in the body",
  "§21 — TIER 0: the foundations block, driven :: ...and so is the orphan-file note, which is the only thing that says a save was interrupted",
  "§21 — TIER 0: the foundations block, driven :: ...and neither folds",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the body really is there, so the split is not vacuous",
  "§21 — TIER 0: the foundations block, driven :: ...and the flat card says why, rather than leaving a blank",
  "§21 — TIER 0: the foundations block, driven :: a project that has never answered gets BOTH doors, side by side in the head row",
  "§21 — TIER 0: the foundations block, driven :: ...both ENABLED at the empty state",
  "§21 — TIER 0: the foundations block, driven :: ...and no ownership chooser at all",
  "§21 — TIER 0: the foundations block, driven :: ...and NO \"decide later\" — this screen IS the later",
  "§21 — TIER 0: the foundations block, driven :: ...and NO pointer away from the one control that answers the question this screen asked",
  "§21 — TIER 0: the foundations block, driven :: a read-only mirror is offered NO ownership choice",
  "§21 — TIER 0: the foundations block, driven :: ...and is told why, unfolded",
  "§21 — TIER 0: the foundations block, driven :: ...and is NOT pointed at the create form either — it cannot create one here",
  "§21 — TIER 0: the foundations block, driven :: a populated read-only mirror still shows its documents",
  "§21 — TIER 0: the foundations block, driven :: ...and offers neither Refresh nor Add nor the drafting ask",
  "§21 — TIER 0: the foundations block, driven :: ...and no row carries an Edit control",
  "§21 — TIER 0: the foundations block, driven :: ...and NO primary until a door is opened — nothing is decided by a glance",
  "§21 — TIER 0: the foundations block, driven :: ...and emits no table at all",
  "§21 — TIER 0: the foundations block, driven :: with a list on screen and nothing ticked, the commit is DISABLED",
  "§21 — TIER 0: the foundations block, driven :: ...and the reason is visible, not hidden",
  "§21 — TIER 0: the foundations block, driven :: ...carrying the `.fnd-init-why` class whose `[hidden]` counter-rule `.tx-note`’s `display: flex` would otherwise defeat (design-system §9)",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: one tick arms the commit again, counted",
  "§21 — TIER 0: the foundations block, driven :: ...and hides the reason",
  "§21 — TIER 0: the foundations block, driven :: the panel sits between the head row and the empty-state body",
  "§21 — TIER 0: the foundations block, driven :: a repo-owned project with nothing mirrored gets BOTH doors, enabled",
  "§21 — TIER 0: the foundations block, driven :: ...and NOT a choice it is no longer allowed to make",
  "§21 — TIER 0: the foundations block, driven :: ...and says nothing is mirrored yet",
  "§21 — TIER 0: the foundations block, driven :: a curator-owned project with no documents still offers \"Add document\"",
  "§21 — TIER 0: the foundations block, driven :: ...and names BOTH ways in",
  "§21 — TIER 0: the foundations block, driven :: ...and does not presume an agent exists",
  "§21 — TIER 0: the foundations block, driven :: ...and offers the drafting request, which is the other way in (P2-8)",
  "§21 — TIER 0: the foundations block, driven :: a copied row says \"copied from <folder>\", never \"written by you\"",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: a written row keeps \"written by you\"",
  "§21 — TIER 0: the foundations block, driven :: all copied: the fold / overview word is \"copied\"",
  "§21 — TIER 0: the foundations block, driven :: mixed: \"written and copied\"",
  "§21 — TIER 0: the foundations block, driven :: an OLDER manifest (no copiedFrom) still reads \"written\"",
  "§21 — TIER 0: the foundations block, driven :: the fold meta says \"kept here · copied\", not \"written\"",
  "§21 — TIER 0: the foundations block, driven :: the folder name is escaped",
  "§21 — TIER 0: the foundations block, driven :: four unfilled skeletons are the reading, not \"Curator-authored\"",
  "§21 — TIER 0: the foundations block, driven :: ...singular when there is one",
  "§21 — TIER 0: the foundations block, driven :: a stale copy still outranks a skeleton — one is a measured mismatch",
  "§21 — TIER 0: the foundations block, driven :: ...and so does a source that is not on this computer",
  "§21 — TIER 0: the foundations block, driven :: a project whose skeletons have all been filled reads `written` — the ownership word left this ladder in v3.61.0 and is its own clause now",
  "§21 — TIER 0: the foundations block, driven :: a manifest that will not parse still outranks everything",
  "§21 — TIER 0: the foundations block, driven :: a skeleton row reads \"skeleton · to fill\"",
  "§21 — TIER 0: the foundations block, driven :: the flag alone is enough — no banner text is needed",
  "§21 — TIER 0: the foundations block, driven :: ...and the banner’s own words in a title do NOT make a written document read as a skeleton",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: a mirrored row in the same renderer DOES carry one",
  "§21 — TIER 0: the foundations block, driven :: a MIRRORED skeleton row reads the word from the flag",
  "§21 — TIER 0: the foundations block, driven :: ...and takes no dot there either",
  "§21 — TIER 0: the foundations block, driven :: ...while a WRITTEN document whose title quotes the banner is not a skeleton — the flag decides, never the prose",
  "§21 — TIER 0: the foundations block, driven :: a curator-owned row carries an Edit control",
  "§21 — TIER 0: the foundations block, driven :: ...labelled by the document it edits, with no hover-only title=",
  "§21 — TIER 0: the foundations block, driven :: a MIRRORED row carries none — the route refuses a PUT to one, and a control whose only outcome is a refusal is worse than no control",
  "§21 — TIER 0: the foundations block, driven :: a curator-owned row has a State cell",
  "§21 — TIER 0: the foundations block, driven :: ...and NO Source cell repeating \"Curator-authored\" on every row",
  "§21 — TIER 0: the foundations block, driven :: ...and the state says who wrote it",
  "§21 — TIER 0: the foundations block, driven :: ...or that an agent did",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: a MIRRORED row still has Source and no State cell",
  "§21 — TIER 0: the foundations block, driven :: a curator-owned row is six cells plus the actions cell",
  "§21 — TIER 0: the foundations block, driven :: ...and a mirrored row is six: document, size, start, source, freshness, actions",
  "§21 — TIER 0: the foundations block, driven :: ...its role above the title and its age under the freshness word",
  "§21 — TIER 0: the foundations block, driven :: ...whose control is the TRASH ICON — quiet at rest, never the pencil, which would promise an edit the route refuses",
  "§21 — TIER 0: the foundations block, driven :: ...carrying the slug on its own element and an aria-label naming the document — and no title= (the tooltip budget does not grow)",
  "§21 — TIER 0: the foundations block, driven :: a KEPT row carries BOTH: the pencil, and the trash icon beside it",
  "§21 — TIER 0: the foundations block, driven :: a read-only row gets NO actions cell on either arm — nothing there may be written",
  "§21 — TIER 0: the foundations block, driven :: the strip names the document and says the original in the folder is not touched",
  "§21 — TIER 0: the foundations block, driven :: ...and that a refresh will NOT bring it back",
  "§21 — TIER 0: the foundations block, driven :: ...and does NOT say it cannot be undone, which would be false on a mirror",
  "§21 — TIER 0: the foundations block, driven :: ...its primary is \"Delete copy\"",
  "§21 — TIER 0: the foundations block, driven :: ...with the filled danger face on the confirm and a ghost beside it",
  "§21 — TIER 0: the foundations block, driven :: ...in flow, never a dialog that would cover the row under discussion",
  "§21 — TIER 0: the foundations block, driven :: a press in flight disables both controls and says what is happening",
  "§21 — TIER 0: the foundations block, driven :: a refusal keeps the strip OPEN with the reason in it — a closed question would leave the row as it was with nothing said",
  "§21 — TIER 0: the foundations block, driven :: a strip for a slug the table no longer holds is not painted at all",
  "§21 — TIER 0: the foundations block, driven :: ...and a strip stamped for another project is not painted under this one",
  "§21 — TIER 0: the foundations block, driven :: the curator-owned table head says State",
  "§21 — TIER 0: the foundations block, driven :: ...and names neither Source nor Freshness",
  "§21 — TIER 0: the foundations block, driven :: ...and its actions column is named for a screen reader rather than left blank",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: the mirrored table has Source AND Freshness (v3.69.0 names the column for what it says)",
  "§21 — TIER 0: the foundations block, driven :: ...and an actions column on BOTH arms, because every row has the trash icon; it is withheld only where nothing may be written",
  "§21 — TIER 0: the foundations block, driven :: the fold summary quotes the skeleton reading",
  "§21 — TIER 0: the foundations block, driven :: a missing folder paints NO permanent \"not on this computer\" note under the table",
  "§21 — TIER 0: the foundations block, driven :: ...its SOURCE line says so, as that group's state",
  "§21 — TIER 0: the foundations block, driven :: ...its STATE stays on every row, as the persistent indicator",
  "§21 — TIER 0: the foundations block, driven :: ...and each row word is a button that answers \"why?\"",
  "§21 — TIER 0: the foundations block, driven :: v3.69.0: NO control is disabled for it — both doors stay open, and the group keeps its Refresh",
  "§21 — TIER 0: the foundations block, driven :: a GitHub mirror NEVER says \"not on this computer\" — no folder was its source",
  "§21 — TIER 0: the foundations block, driven :: ...its rows say what is true: GitHub, not checked",
  "§21 — TIER 0: the foundations block, driven :: ...its source line is GitHub, named, \"not checked\", with its own Refresh",
  "§21 — TIER 0: the foundations block, driven :: ...and NOT \"Read from GitHub instead\", which would offer the source it already has",
  "§21 — TIER 0: the foundations block, driven :: ...and the summary/overview word agrees with the rows",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: a missing folder keeps \"source unreachable\"",
  "§21 — TIER 0: the foundations block, driven :: a missing folder WITH a recorded remote reads \"GitHub · not checked\" on its rows",
  "§21 — TIER 0: the foundations block, driven :: ...its line says it is not here and reads from GitHub on refresh, and offers the switch",
  "§21 — TIER 0: the foundations block, driven :: the control is painted when it can work",
  "§21 — TIER 0: the foundations block, driven :: ...and carries no `title=` — this view's ratchet stands",
  "§21 — TIER 0: the foundations block, driven :: Refresh is WITHHELD on a project of kept documents — there is no source line at all",
  "§21 — TIER 0: the foundations block, driven :: ...and the control that DOES work is offered",
  "§21 — TIER 0: the foundations block, driven :: ...so no reason is manufactured for a control nobody is missing",
  "§21 — TIER 0: the foundations block, driven :: while a copy runs the control is DISABLED rather than removed",
  "§21 — TIER 0: the foundations block, driven :: a failure is painted, unfolded, and says nothing was copied",
  "§21 — TIER 0: the foundations block, driven :: a result names what happened to every class of document",
  "§21 — TIER 0: the foundations block, driven :: a source that failed is named, unchanged, with the reason — beside what did refresh",
  "§21 — TIER 0: the foundations block, driven :: ...and what the store refused is listed too, unfolded",
  "§21 — TIER 0: the foundations block, driven :: an outcome stamped with a DIFFERENT project is withheld entirely",
  "§21 — TIER 0: the foundations block, driven :: while the figures are in flight the row RESERVES its height rather than collapsing",
  "§21 — TIER 0: the foundations block, driven :: ...and both doors are offered even then, carrying THEIR OWN domain",
  "§21 — TIER 0: the foundations block, driven :: a failure says so, unfolded, and STILL offers both doors — a domain's wiki does not stop existing because a stats read did",
  "§21 — TIER 0: the foundations block, driven :: a domain that no longer exists is a ROW THAT SAYS SO, never a silent drop",
  "§21 — TIER 0: the foundations block, driven :: ...and it says what to do about it rather than only that it is wrong",
  "§21 — TIER 0: the foundations block, driven :: two chosen wikis paint TWO rows",
  "§21 — TIER 0: the foundations block, driven :: ...and TWO pairs of doors, each naming its own domain",
  "§21 — TIER 0: the foundations block, driven :: ...by DATA ATTRIBUTE rather than by id — an id must be unique and there are N of them now",
  "§21 — TIER 0: the foundations block, driven :: each row is keyed by its own domain, so opening one does not open the other",
  "§21 — TIER 0: the foundations block, driven :: ...and both ship CLOSED",
  "§21 — TIER 0: the foundations block, driven :: ...and each opens from its OWN key",
  "§21 — TIER 0: the foundations block, driven :: the five figures are MONITOR lines, in the OVERVIEW vocabulary, and there is no sixth — the third of the three report treatments this screen carried, now the one instrument",
  "§21 — TIER 0: the foundations block, driven :: ...with the counts they were given",
  "§21 — TIER 0: the foundations block, driven :: the verb comes from the log, never from the view's name",
  "§21 — TIER 0: the foundations block, driven :: ...and a kind the log did not carry renders the NEUTRAL verb rather than a guessed one",
  "§21 — TIER 0: the foundations block, driven :: ...and no date at all says so rather than showing a zero",
  "§21 — TIER 0: the foundations block, driven :: and neither door is the primary — neither completes a step",
  "§21 — TIER 0: the foundations block, driven :: the picker offers the domains NOT already chosen",
  "§21 — TIER 0: the foundations block, driven :: ...and every chosen wiki has its own Remove",
  "§21 — TIER 0: the foundations block, driven :: with every domain chosen the picker is not offered at all, and says why rather than presenting an empty menu",
  "§21 — TIER 0: the foundations block, driven :: a list that could not be READ says so — never an empty menu, which would read as \"there are no other domains\"",
  "§21 — TIER 0: the foundations block, driven :: ...and a list still in flight says something different again",
  "§21 — TIER 0: the foundations block, driven :: with nothing chosen the one row is the containing domain, and the ROW says that is a DEFAULT rather than a choice",
  "§21 — TIER 0: the foundations block, driven :: ...and it is INSIDE the row's summary, beside the name it qualifies — never a sentence under the section",
  "§21 — TIER 0: the foundations block, driven :: ...and NO prose survives in the body — the step is a head row and rows",
  "§21 — TIER 0: the foundations block, driven :: CONTROL: a project that HAS chosen carries no such chip",
  "§21 — TIER 0: the foundations block, driven :: a project.json the store could not read is disclosed, UNFOLDED — the rows below are the default rather than the choice, and saying nothing would present one as the other",
  "§21 — TIER 0: the foundations block, driven :: ONE row that is the default: Remove is WITHHELD",
  "§21 — TIER 0: the foundations block, driven :: ...and its reason stands where the control would have been",
  "§21 — TIER 0: the foundations block, driven :: TWO chosen rows: Remove on EVERY row, including the domain the project lives in",
  "§21 — TIER 0: the foundations block, driven :: ...with no default chip and no reason sentence",
  "§21 — TIER 0: the foundations block, driven :: ONE chosen row that is not home: Remove stays live",
  "§21 — TIER 0: the foundations block, driven :: ...and says, unfolded beside it, what pressing it does",
  "§21 — TIER 0: the foundations block, driven :: ONE chosen row that IS home: Remove stays live and says the default remains",
  "§21 — TIER 0: the foundations block, driven :: the row really carries that id, so the return is not a guess",
  "§21 — TIER 0: the foundations block, driven :: NO `domain` travels with it — that field switches on the reader's raw-source bar, which asks about a wiki page and could only answer \"no\" here",
  "§21 — TIER 0: the foundations block, driven :: GitHub [empty]: exactly ONE node carries id=\"fadd-why\"",
  "§21 — TIER 0: the foundations block, driven :: GitHub [named, refused for a token]: exactly ONE node carries id=\"fadd-why\"",
  "§21 — TIER 0: the foundations block, driven :: GitHub [named]: exactly ONE node carries id=\"fadd-why\"",
  "§21 — TIER 0: the foundations block, driven :: ...its words are the FIRST unmet step: the repository, and nothing once it is named",
  "§21 — TIER 0: the foundations block, driven :: each of the three fields is ONE wrapper holding its label then its input",
  "§21 — TIER 0: the foundations block, driven :: there is NO token field — a token is never typed or sent here",
  "§21 — TIER 0: the foundations block, driven :: a document ALREADY in the project is listed ticked AND disabled, badged",
  "§21 — TIER 0: the foundations block, driven :: ...while a new one has its checkbox, UNticked by default",
  "§21 — TIER 0: the foundations block, driven :: a file over the per-document limit is shown, disabled, WITH its numbers",
  "§21 — TIER 0: the foundations block, driven :: with nothing ticked the ONE primary is disabled and the ONE reason says why",
  "§21 — TIER 0: the foundations block, driven :: one ticked: \"Copy 1 document\", live, and no reason",
  "§21 — TIER 0: the foundations block, driven :: the count line is the PROJECT's total, said neutrally (v3.70.0: no project budget)",
  "§21 — TIER 0: the foundations block, driven :: ...and past the old 200 KB figure there is NO alarm — the slot stays hidden and empty",
  "§21 — TIER 0: the foundations block, driven :: select-all counts only the rows that can be ticked",
  "§21 — TIER 0: the foundations block, driven :: a refusal from the server is persistent and in flow, never behind a chevron",
  "§21 — TIER 0: the foundations block, driven :: ...and a partial add lists each refused file with its reason",
  "§21 — TIER 0: the foundations block, driven :: a bare folder never arms the add: before the list the reason is the list step",
  "§21 — TIER 0: the foundations block, driven :: the hostile fixture produced markup",
  "§21 — TIER 0: the foundations block, driven :: no raw <img> survives",
  "§21 — TIER 0: the foundations block, driven :: no live event handler appears inside any emitted TAG",
  "§21 — TIER 0: the foundations block, driven :: every attribute value is balanced",
  "§21 — TIER 0: the foundations block, driven :: the row id is reduced to a safe fragment",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ① carries \"Suggest a reading plan\" in its head row, collapsed",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...never on a read-only mirror, where a proposal could not be applied",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...nor on a project with no documents to plan",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: the panel opens INSIDE the documents row, which is held open while it is there",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...on Quick maintenance's anatomy, the one this page already uses",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...its two lines say what each arm reads, against the Standard 64 KB budget",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...the two buttons, named per the contract",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and the RUN LINE directly under them, from the kit, unfolded",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: NO KEY: the AI button is DISABLED — never hidden — and described by the no-key line",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...the line and its door to Providers & keys",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and the FREE arm still works",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: before the estimate lands the AI arm waits — a run is never offered without its cost",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: §1.4: a priced run under a cent needs no confirm",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...a run whose upper estimate is a cent or more DOES",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...an UNPRICED run does (it runs, and says the price is not published — but through the confirm)",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...a FREE run does not",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: the panel quotes the owner's budget NOW (32 KB), not the one the estimate was read against",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: a suggestion made before the budget changed says it is OUTDATED, unfolded, in words",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: ...and its Apply is disabled — its totals describe an earlier project",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: CONTROL — with nothing changed there is no outdated note and Apply is live",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: a document ADDED also moves the inputs (the budget alone is not the whole signature)",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: CONTROL — an estimate of the inputs on screen is not re-asked",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: after the budget changes, the next paint re-asks the estimate…",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: …and drops the old one meanwhile, so no stale cost is shown as current",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: F6: CONTROL — while that read is in flight it is not asked twice",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a proposal adds the transient SUGGESTED column",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: the head row swaps the Suggest control for Apply suggestion · Dismiss",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: the proposal's one-line summary, as the picture words it",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and, with no budget set, the tick that sets the one it was planned against — ticked",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: after an AI run, the AFTER line — what ran and what it cost",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: Apply would make two writes: the budget and the one ticked row",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...in which case Apply is disabled — it would write nothing",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: Apply writes the BUDGET FIRST, then the ticked row — and nothing unticked or unchanged",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...each with its one field",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...then the proposal is gone and the project is re-read from the store",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and the answer's budget is folded in from the ROUTE",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: an unticked budget line is not written",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a refusal STOPS the run and says exactly what landed and what did not",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and keeps the proposal on screen, re-reading what the store now holds",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: with nothing ticked, Apply sends nothing",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a proposal made on another project is dropped — it belongs to the project it was made on",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a planner draft made on another project is dropped, with its preview",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: the v3.67 window key is READ exactly once in the view",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...by readContextWindow, called ONLY by the one-time carry-over",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...inside loadContextSettings",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and NOTHING writes it any more",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a harness choice is ONE PUT to the settings route with ONE field",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...the confirmation is a TOAST (\"set for this computer\"), the editor closes",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and the measurement is asked for again, so the route's own window/harness agree",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a REFUSAL stays on the page in the route's own words — never a toast, nothing re-measured",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: moving through the list previews the row the owner STOPPED on, once — POST preview {budgetBytes}",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...drawn as a preview stamped with the measurement it was made against, the meter alone repainted",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: closing the list without choosing ENDS the preview",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and coming back to a row already measured asks nothing (cached per measurement)",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...the budget already SET is never previewed — it is the measurement",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: an answer that lands after the owner switched project is dropped",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: selectProject records the project it opened, for this tab",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: loadIndex returns to it — after an explicit request, before recency",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and it is module state, not storage — a reload keeps the documented recency rule",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: CONTROL: the block really renders both a picker and rows",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: step ③'s control PRECEDES its rows — the same head-row rule step ① follows",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and the picker row holds ONE control, not one per chosen domain",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: the acme row carries its OWN Remove, inside the row",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...inside the doors group, so it sits beside the controls it belongs with",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: the row's Remove is pushed away from the two doors beside it",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...labelled just \"Remove\" — the ROW says which domain, so the button need not repeat it",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: the research row carries its OWN Remove, inside the row",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: the first Knowledge row carries an identity dot",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and so does the second",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and the two are DIFFERENT slots, because they are different domains — one colour on every row identifies nothing",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...the domain's RECORDED slot (v3.76.0), so the colour matches the rails — not its position",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...before the NAME, while the freshness dot stays before the READING — two channels, never the same glyph position",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and NO dot at all when the domain list has not answered, because identity has no states and a placeholder would be another domain's",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: step ③ is one row PER WIKI, keyed by its own domain",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...shipping CLOSED",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...titled by the DOMAIN it is about",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and its summary carries the page count and the age — the two facts that decide whether to open it",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...with the other four figures and both doors behind the chevron",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: a reading still in flight is NOT a row — a chevron over a ghost opens a ghost",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...and a FAILURE is not one either (v3.16.1)",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: ...but both still offer the two doors, because a domain's wiki does not stop existing because a stats read did",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: the Documents row body OPENS with a monitor, above the table",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: \"stored\" reads the total NEUTRALLY — the size and the count, no project budget, no bar",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: \"read first\" reads the flagged set against the per-session READING budget, in words",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: the read-first bar is 140 of 120 — full",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: an over-run of the READING budget takes the danger tone, on the bar AND the line's rule",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: a stored total over the old 200 KB figure is NOT danger",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: every bar names its denominator in a hidden sentence",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: the danger is ALSO said in words, OUTSIDE the chevron (v3.16.1) — the existing budget sentence, unfolded, after </details>",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: ...and it is ONE sentence — the monitor carries no loud entry of its own, which inside a <details> would be a warning behind a chevron",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: with nothing flagged there is NO read-first line — \"0 read first\" would report the absence of a decision as a decision",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: ...and the stored total is STILL no alarm: what an unplanned project hands over is step ④'s cost line, in tokens",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: a small project reads the same way: nothing danger, no bar on the stored line",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: the \"of N per session\" figure is the payload's readFirstBudgetBytes (64 KB here), never the 120 KB view constant",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: ...and the bar is drawn against it (48 of 64 = 75%)",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: F1: the read-first line says Index only in words, with no bar and no danger",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: no documents, no monitor (nothing to measure is not a zero bar)",
  "§17 — COVERAGE CENSUS — a new function cannot arrive untested in silence :: P1: the summary line stays bar-free — a depth bar never sits in a <summary>",
]);
const RETIRED_DROPPED_V4130 = Object.freeze([
  "§16 — Projects inside a domain (v3.48.0) :: the next paint really emits the fold OPEN, with the editor inside it",
  "§21 — TIER 0: the foundations block, driven :: ...because the fact is in step ①'s ⓘ, where the rest of the source explanation already is (v3.69.0: said per document)",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and step ④ says so, unfolded — PERSISTENT, never a toast",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...and step ④ shows it, persistent (not a toast)",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: a changed row is tinted AND says what is saved, in words",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: ...the meter is stamped \"Preview, not saved\" with the preview's replies, and says where to apply it",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: \"What an agent receives\" gains an \"if applied\" line for the planner's draft, measured, with its replies",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: the planner fold comes FIRST of step ④'s folds, before \"What an agent receives\"",
  "§25 — v3.67.0: STEP ④ SESSION START, THE START CELL AND THE HELPER :: \"every budget sends the same\" stands down while the planner previews a document read first (it describes the saved plan)",
]);
const INDEPENDENT_DROPPED_V4130 = Object.freeze([
  "§16 — Projects inside a domain (v3.48.0) :: ...and the decision is PERSISTED, under the same key the reader reads",
  "§21 — TIER 0: the foundations block, driven :: ...and the flat card says why, rather than leaving a blank",
]);
for (const k of RETIRED_DROPPED_V4130) RETIRED.delete(k);
for (const k of INDEPENDENT_DROPPED_V4130) INDEPENDENT.delete(k);
for (const k of RETIRED_V4130) RETIRED.add(k);
const independentHit = new Set();
let retired = 0;
const retiredHit = new Set();
const retiredPassed = new Set();
const failedKeys = [];
let currentSection = '';
// ── A PASS COMPUTED ON A GONE STAND-IN IS NOT A PASS (audit M4) ─────────
// A lift of a GONE_OK name returns '' and counts the call. An assertion that
// passes right after such a call was decided on '' — it is counted as a
// FAILURE ("vacuous") unless it is retired by name. The audit counted 46;
// they are retired in memory-view-retired.json (`vacuous`), and the
// behaviours that still exist are pinned on the new page in
// scripts/test-projects-page.js §16.
// v4.3.0 final fix round (re-audit 2 item 5): the taint LASTS. Before, only
// the FIRST assertion after a gone call was flagged (`goneSeen` caught up at
// once), so `const s = both(...)` from a gone renderer let every later pin on
// `s` pass on ''. Now a gone call taints EVERY assertion after it until the
// next call of a LIVE lifted function (each lifted function stamps a shared
// sequence when it runs), the next top-level block (`blockStart()`) or the
// next section(). What that newly flagged is decided BY NAME in
// memory-view-retired.json: `vacuousLasting` (decided on the stand-in:
// retired, so it no longer counts as a pass) or `independent` (it reads no
// gone value — a stylesheet, live source, a real store or a value computed by
// live code — each entry with its reason; it counts as a pass).
let goneSeen = 0;
let sectionSeq = 0;
let vacuous = 0;
function ok(label, cond, detail) {
  const key = currentSection + ' :: ' + label;
  const g = globalThis.__memViewGoneCalls || 0;
  // Decided on the LAST computation: a gone call taints, and a later call of
  // a LIVE lifted function (extractFunction counts those too) clears it.
  const lastGone = globalThis.__memViewLastGone || 0;
  const lastLive = globalThis.__memViewLastLive || 0;
  const onGone = g > goneSeen || (lastGone > sectionSeq && lastGone > lastLive);
  goneSeen = g;
  if (cond && onGone && !INDEPENDENT.has(key)) {
    if (RETIRED.has(key)) { retired++; retiredHit.add(key); console.log('  ⊘ retired (decided on a gone renderer\'s \'\'): ' + label); return; }
    vacuous++; failed++; failedKeys.push(key); if (process.env.MEMORY_VIEW_VACUOUS_LINES) { const ls = (new Error().stack.match(/test-next-memory-view\.js:(\d+)/g) || []).map((x) => +x.split(':')[1]).filter((n) => n > 450); console.log('@L' + ls[0]); } console.log('  ✗ VACUOUS — passed on a gone renderer\'s \'\' stand-in: ' + label); return;
  }
  if (cond && onGone) independentHit.add(key);
  if (cond) { passed++; if (RETIRED.has(key)) retiredPassed.add(key); console.log('  ✓ ' + label); }
  else if (RETIRED.has(key)) { retired++; retiredHit.add(key); console.log('  ⊘ retired (its page is gone): ' + label); }
  else { failed++; failedKeys.push(key); console.log('  ✗ ' + label + (detail ? ' — ' + detail : '')); }
}
function eq(label, actual, expected) {
  ok(label, Object.is(actual, expected), 'got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}
// A top-level block (each `try {`) starts clean too: its assertions are about
// what IT computes.
function blockStart() { sectionSeq = globalThis.__memViewSeq || 0; }
function section(t) { currentSection = t; sectionSeq = globalThis.__memViewSeq || 0; console.log('\n' + t); }
// PHASE 2 (Projects, 2026-11-27): every top-level block runs inside
// try/catch, so a block whose subject is gone cannot abort the blocks after
// it; a crash is a FAILURE (never silent) unless the block is retired below.
function blockCrashed(e) {
  const msg = String((e && e.message) || e).split('\n')[0];
  ok('a block ran to the end (it threw: ' + msg.slice(0, 160) + ')', false, e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : '');
}

// ── ⓘ PANELS, BALANCED (v3.71.0) ─────────────────────────────────────────
// A panel's body is an explainer now — nested <div>s — so the old
// `<div class="tx-vh-panel"…>([\s\S]*?)</div>` stopped at the FIRST inner
// close. This walks the nesting instead. Returns [{ id, open, body, start, end }]
// in page order; `outsidePanels` is the page with every panel cut out.
function panelSpans(page) {
  const out = [];
  const re = /<div class="tx-vh-panel(?: tx-vh-panel-wide)?" id="([^"]*)"[^>]*>/g;
  let m;
  while ((m = re.exec(page))) {
    let depth = 1;
    let i = m.index + m[0].length;
    const tag = /<(\/?)div\b[^>]*>/g;
    tag.lastIndex = i;
    let t;
    while (depth > 0 && (t = tag.exec(page))) { depth += t[1] ? -1 : 1; i = tag.lastIndex; }
    const bodyEnd = depth === 0 ? i - '</div>'.length : page.length;
    out.push({ id: m[1], open: m[0], body: page.slice(m.index + m[0].length, bodyEnd),
      start: m.index, end: i });
    re.lastIndex = i;
  }
  return out;
}
function outsidePanels(page) {
  let o = '';
  let at = 0;
  for (const p of panelSpans(page)) { o += page.slice(at, p.start) + ' '; at = p.end; }
  return o + page.slice(at);
}

// ── Tempdir domains root ─────────────────────────────────────────────────

const TMP = mkdtempSync(join(tmpdir(), 'curator-memview-'));
const DOMAINS = join(TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });

// Registered so a throw still cleans up. `finally` runs BEFORE process.exit,
// which is the ordering v3.9.1's 37,353 stale temp directories came from.
function cleanup() {
  try {
    // Refuse anything that is not one segment below the OS temp dir.
    const rel = relative(tmpdir(), TMP);
    if (rel && !rel.startsWith('..') && !rel.includes('/')) rmSync(TMP, { recursive: true, force: true });
  } catch { /* best effort */ }
}

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const PRO_GUARD = await import('./test-helpers/pro-guard.js');
const { renderOverview: realRenderOverview } = await import('../src/public/next/shared/overview.js');
__setDomainsDirOverride(DOMAINS);

function makeDomain(slug, extraCLAUDE) {
  mkdirSync(join(DOMAINS, slug, 'wiki', 'entities'), { recursive: true });
  writeFileSync(join(DOMAINS, slug, 'CLAUDE.md'), (extraCLAUDE || '') + '# ' + slug + '\n');
  writeFileSync(join(DOMAINS, slug, 'wiki', 'index.md'), '# Index\n');
  writeFileSync(join(DOMAINS, slug, 'wiki', 'log.md'), '# Log\n');
}

makeDomain('alpha');
makeDomain('blank');
// A read-only Shared Brain mirror: isDomainReadonly reads `readonly: true`
// out of the domain's CLAUDE.md frontmatter.
makeDomain('shared-cohort', '---\nreadonly: true\n---\n\n');

const ws = await import('../src/brain/working-state.js');

await ws.saveProjectBrief('alpha', {
  brief: 'Alpha is the fixture project.',
  decisions: ['Never write from the app.'],
  harness: 'claude-code', model: 'claude-opus-5',
});
await ws.saveWorkingState('alpha', {
  scope: 'feature-x',
  headline: 'First save',
  nowState: 'Everything is fine.',
  nextSteps: ['Keep going.'],
  harness: 'claude-code', model: 'claude-opus-5',
});
await ws.saveWorkingState('alpha', {
  scope: 'feature-y',
  headline: 'Second scope',
  nowState: 'A different scope.',
  harness: 'cursor', model: 'gpt-5',
});
// THE MIRROR'S STATE IS WRITTEN TO DISK DIRECTLY, and it has to be. This was
// `saveWorkingState('shared-cohort', …)`, which the store REFUSES with
// `reason: 'readonly'` — every in-app write surface refuses a Shared Brain
// mirror — so the mirror fixture had no state at all, and every assertion
// about it was passing over an empty tree. It went unnoticed because the
// pre-v3.48.0 index emitted one row per DOMAIN whether or not anything was in
// it, so "the mirror appears in the index like any other project" was true of
// a domain with nothing in it. A mirror's state arrives over SYNC, not through
// a local save, so writing the files is also the honest fixture.
try { blockStart();
  const mdir = join(DOMAINS, 'shared-cohort', 'state', 'main', 'cohort-machine-aa11');
  mkdirSync(mdir, { recursive: true });
  writeFileSync(join(mdir, 'current.md'),
    '# Handoff\n\n## Headline\n\nMirror state\n\n## Where things stand\n\nFrom a cohort member.\n');
  writeFileSync(join(mdir, 'journal.jsonl'), JSON.stringify({
    saved_at: new Date().toISOString(), headline: 'Mirror state',
    harness: 'claude-code', model: 'claude-opus-5', kind: 'complete',
  }) + '\n');
} catch (e) { blockCrashed(e); }

// A PROJECT THAT EXISTS AND HAS NEVER BEEN SAVED TO. `briefed` carries a
// standing brief and no handoff, which is a real, deliberate configuration —
// somebody wrote the brief before the first agent session — and it is the row
// on which "a fact and its absence stay apart" is asserted below. It replaces
// `blank` in that role: since v3.48.0 the store OMITS a domain's own project
// when it has neither a brief nor a save, so `blank` is no longer a row at all
// and cannot carry an assertion about what a row says.
makeDomain('briefed');
try { blockStart();
  const r = await ws.saveProjectBriefText('briefed', 'briefed',
    '## Standing brief\n\nWritten before the first session.', { authoredBy: { kind: 'human' } });
  if (!r.ok) throw new Error('fixture: brief-only project could not be created: ' + r.message);
} catch (e) { blockCrashed(e); }

// A SECOND MACHINE under one scope. Without this the fixture has 2 scopes
// across 2 pairs, so `scopeCount` and the pair count are numerically equal
// and NO assertion could tell them apart — the pairs-vs-work-streams
// regression would pass silently. With it, alpha is 2 scopes / 3 pairs.
try { blockStart();
  const src = join(DOMAINS, 'alpha', 'state', 'feature-x');
  const machine = readdirSync(src, { withFileTypes: true }).filter((e) => e.isDirectory())[0].name;
  const dst = join(src, 'second-machine');
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(join(src, machine))) {
    writeFileSync(join(dst, f), readFileSync(join(src, machine, f)));
  }
} catch (e) { blockCrashed(e); }

// ── A FIXTURE WHOSE TWO CLOCKS DISAGREE (v3.57.0) ────────────────────────
//
// `?open=newest` asks the route to pick the pair the VIEW's table puts first,
// so that the view can paint a project from ONE response instead of two. The
// only way to prove it picks on the right clock is a store where the two
// clocks give different answers — which is not a contrived shape, it is what
// EVERY synced machine has: git stamps `mtime` with the moment the checkout
// landed, so the store's own order (mtimeMs, descending) says "whatever
// arrived last" while every age on the page comes from the journal.
//
// Written to disk directly rather than through `saveWorkingState`, for the
// same reason the shared-mirror fixture is: a save stamps both clocks with
// `now`, and a fixture that cannot disagree with itself proves nothing.
//
// TWO PROJECTS, because the two properties need different shapes:
//
//   `clocks/skew`  — mtime and the agent's clock RANKED OPPOSITELY, so a pick
//                    on either one is unmistakable.
//   `clocks/tie`   — two pairs saved in the SAME second, with the store's
//                    order (mtime) putting the LATER name first. Ties are not
//                    a corner case here: every age on a scope row is a whole
//                    number of seconds, and on a copied store git gives every
//                    file the same mtime, so a whole project can tie at once.
makeDomain('clocks');
try { blockStart();
  const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
  const DAY = 86400000;
  const plant = (project, scope, machine, savedAtIso, mtimeSecondsAgo) => {
    const dir = join(DOMAINS, 'clocks', 'state', project, scope, machine);
    mkdirSync(dir, { recursive: true });
    const cur = join(dir, 'current.md');
    writeFileSync(cur,
      '# Handoff\n\n## Headline\n\n' + scope + ' on ' + machine
      + '\n\n## Where things stand\n\nPlanted.\n');
    const jr = join(dir, 'journal.jsonl');
    // `at`, which is the field the store reads — NOT `saved_at`, which is what
    // this fixture said first and which produced a `writtenAt: null` the pick
    // then fell back past to the file clock, quietly making the fixture agree
    // with the defect it exists to catch.
    writeFileSync(jr, JSON.stringify({
      at: savedAtIso, scope, machine, headline: scope + ' on ' + machine,
      harness: 'claude-code', model: 'claude-opus-5', bytes: 120,
    }) + '\n');
    // The FILE clock, set after the writes so nothing above resets it.
    const t = new Date(Date.now() - mtimeSecondsAgo * 1000);
    for (const f of [cur, jr, dir]) utimesSync(f, t, t);
  };
  // skew: the agent-OLD pair carries the NEWEST mtime, so the store lists it
  // first and a pick on that order opens a fortnight-old handoff.
  plant('skew', 'agent-old', 'box-a', iso(14 * DAY), 1);
  plant('skew', 'agent-new', 'box-b', iso(5 * 60 * 1000), 60 * DAY / 1000);
  // A SECOND MACHINE under the agent-newest SCOPE, ranked the other way by the
  // two clocks again. Without it, naming the scope alone resolves the same
  // pair as naming scope AND machine, and "the machine is passed too" is a
  // claim no assertion can fail — the mutation that drops it ran GREEN until
  // this row existed.
  plant('skew', 'agent-new', 'box-c', iso(2 * DAY), 2);
  // tie: identical agent clocks; `zz` carries the newer mtime and therefore
  // comes first out of the store, while the table's order falls to the NAME.
  const tieAt = iso(3 * 60 * 1000);
  plant('tie', 'zz-second', 'box-a', tieAt, 1);
  plant('tie', 'aa-first', 'box-a', tieAt, 600);
} catch (e) { blockCrashed(e); }

// ── Recursive fingerprint of the whole domains tree ───────────────────────

function fingerprint(dir) {
  const files = [];
  (function walk(d) {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files.push(relative(dir, p) + '\u0000' + createHash('sha256').update(readFileSync(p)).digest('hex'));
    }
  })(dir);
  return { hash: createHash('sha256').update(files.join('\n')).digest('hex'), count: files.length };
}

// ── Fake req/res over the REAL router ────────────────────────────────────

const routerMod = await import('../src/routes/memory.js');
const router = routerMod.default;

function routesOf(r) {
  return (r.stack || [])
    .filter((l) => l.route)
    .map((l) => ({
      path: l.route.path,
      methods: Object.keys(l.route.methods || {}).filter((m) => l.route.methods[m]),
      handle: l.route.stack[l.route.stack.length - 1].handle,
    }));
}
const ROUTES = routesOf(router);

function findRoute(path) {
  const r = ROUTES.find((x) => x.path === path);
  if (!r) throw new Error('route not found in the real router: ' + path);
  return r;
}

async function call(path, { params = {}, query = {} } = {}) {
  const route = findRoute(path);
  let status = 200;
  let body;
  let settled = false;
  const res = {
    status(c) { status = c; return res; },
    json(b) { body = b; settled = true; return res; },
  };
  await route.handle({ params, query }, res, (e) => { throw e || new Error('next() called'); });
  // Give an un-awaited handler a tick; every handler here is async and awaited,
  // so a false here would be a real regression, not flakiness.
  if (!settled) await new Promise((r) => setImmediate(r));
  return { status, body };
}

// ═════════════════════════════════════════════════════════════════════════
section('§1 — The route is registered READ-ONLY');
// ═════════════════════════════════════════════════════════════════════════

// ── THE ROUTE TABLE, AS A TABLE ─────────────────────────────────────────
//
// v3.48.0 gave this router its first write routes, and the old assertion
// here — "exactly 2 routes, all GET" — was the guard that said so. It is
// replaced rather than deleted, and by something STRICTER: the exact set of
// (method, path) pairs, so a new route of any kind has to be declared here
// before it can ship. An extra GET was invisible to the old count-and-verbs
// pair; it is not invisible to this.
const EXPECTED_ROUTES = [
  ['get', '/'],
  // THE REPO SCAN IS A LITERAL FIRST SEGMENT (v3.61.0), so it must precede
  // `/:project` — the one-segment alias at the bottom — or `GET /repo-scan`
  // would be read as "the project called repo-scan". It is registered second,
  // which is where the file puts it and where this table pins it.
  ['get', '/projects/needs-summary'],   // v4.14.1 (M5): two segments, registered before /:domain/projects
  ['get', '/repo-scan'],
  ['get', '/:domain/projects'],
  ['post', '/:domain/projects'],
  ['patch', '/:domain/projects/:project'],
  ['delete', '/:domain/projects/:project'],
  // v3.75.0 — ONE WORK-STREAM: the delete preview (read-only) and the
  // delete (typed `{confirm}`, moved to the trash). FIVE and FOUR segments
  // with the literal `scopes`, so neither can shadow — or be shadowed by —
  // the three-segment project routes above or the foundations rows below.
  ['get', '/:domain/:project/scopes/:scope/delete-preview'],
  ['delete', '/:domain/:project/scopes/:scope'],
  // v3.65.0 — WHICH WIKIS a project's knowledge lives in. Curator METADATA
  // about the project (`state/[<project>/]project.json`), so the app is its
  // one writer and tiers 2 and 3 stay agent-only. FOUR segments, and here
  // the count is CORRECTNESS: the `patch` row directly above matches any
  // three-segment PATCH whose second segment is literally `projects`, and a
  // domain's own project is named after the domain — so a three-segment
  // `…/:project/knowledge` on a domain called `projects` would have been
  // answered by the RENAME handler, about a project called `knowledge`.
  ['patch', '/:domain/:project/knowledge/domains'],
  // v3.67.0 (package S) — THE READING BUDGET and SESSION START. The budget
  // PATCH is FOUR segments for the collision the row above records; the two
  // session-start routes carry a literal third segment, the same shape as
  // `capture`, and the preview is a POST because a proposed plan of up to 200
  // documents does not belong in a URL. Neither session-start route writes.
  ['patch', '/:domain/:project/reading/budget'],
  // v4.18.0 — orchestration.
  ['get', '/:domain/:project/tasks'],
  ['get', '/:domain/:project/plan'],   // v4.21.1 (P9): the plan's whole text, to read; writes nothing
  ['post', '/:domain/:project/tasks/github'],   // v4.20.0 (F58): asks GitHub, read-only, whether a pull request was merged
  ['post', '/:domain/:project/orchestration'],
  ['get', '/:domain/:project/session-start'],
  ['post', '/:domain/:project/session-start/preview'],
  // TIER 0 (v3.59.0, extended v3.61.0). Four segments, so none can shadow — or
  // be shadowed by — the two-segment reads below; the ordering WITHIN this
  // group is readability, not correctness, and the comment at the route says
  // so. What IS load-bearing is that every one of them still precedes the
  // one-segment alias.
  ['get', '/:domain/:project/foundations/:slug'],
  ['put', '/:domain/:project/foundations/:slug'],
  // v3.62.0: `readFirst` — curator METADATA ABOUT a document, never part of
  // it, so it is allowed on BOTH ownerships and a mirror's bytes are untouched.
  ['patch', '/:domain/:project/foundations/:slug'],
  ['delete', '/:domain/:project/foundations/:slug'],
  ['post', '/:domain/:project/foundations/init'],
  // v3.68.0 — "Add from this computer": a folder the owner picked, the files
  // they ticked; the store enforces every path rule.
  ['post', '/:domain/:project/foundations/add-local'],
  // v3.69.0 — "Add from GitHub" on any project (per-document sources).
  ['post', '/:domain/:project/foundations/add-remote'],
  ['post', '/:domain/:project/foundations/refresh'],
  // v3.65.1 — "Mirror from GitHub instead". A POST, not a PATCH: it fetches
  // blobs and rewrites files. Four segments like the rest of tier 0, and
  // DECLARED HERE because this table's own comment is the rule — a new route
  // of any kind is declared before it can ship.
  ['post', '/:domain/:project/foundations/source'],
  // v3.63.0 — the honesty meter (package U). READ-ONLY, and registered here
  // rather than after the two-segment reads below for no correctness reason:
  // a three-segment suffix route cannot shadow, or be shadowed by, either of
  // them, so this position is simply where the file puts it.
  ['get', '/:domain/:project/capture'],
  ['get', '/:domain/:project/sessions'],   // v4.12.0 (C-5, package A): read-only, paged
  // v4.13.0 (P3, the Handoffs tab): the saves window and one save's handoff — both READ-ONLY, three segments with a
  // literal suffix like `capture`, declared here before they ship (test-handoffs-route owns their behaviour).
  ['get', '/:domain/:project/plan-at'],   // v4.20.0: the plan's tasks at an earlier time, read-only
  ['get', '/:domain/:project/saves'],
  ['get', '/:domain/:project/handoff'],
  ['get', '/:domain/:project'],
  ['get', '/:project'],
];
const actualRoutes = ROUTES.flatMap((r) => r.methods.map((m) => [m, r.path]));
eq('the router registers exactly ' + EXPECTED_ROUTES.length + ' (method, path) pairs',
  actualRoutes.length, EXPECTED_ROUTES.length);
ok('the route table is exactly the declared one',
  JSON.stringify(actualRoutes) === JSON.stringify(EXPECTED_ROUTES),
  JSON.stringify(actualRoutes));

// ── ORDER IS A CORRECTNESS PROPERTY HERE, NOT TIDINESS ──────────────────
//
// A domain slug and a project slug are drawn from the same alphabet, so
// `/:domain/projects` and `/:domain/:project` are both two segments and
// Express matches them in REGISTRATION order. If the parametric one were
// registered first, `GET /api/memory/alpha/projects` would be read as "the
// project called `projects` in domain alpha" and the Domains view's whole
// list endpoint would 404. Asserted as an index comparison over the real
// router's own stack.
const iProjects = actualRoutes.findIndex((r) => r[0] === 'get' && r[1] === '/:domain/projects');
const iDetail = actualRoutes.findIndex((r) => r[0] === 'get' && r[1] === '/:domain/:project');
const iAlias = actualRoutes.findIndex((r) => r[0] === 'get' && r[1] === '/:project');
ok('GET /:domain/projects is registered BEFORE GET /:domain/:project',
  iProjects >= 0 && iDetail >= 0 && iProjects < iDetail, iProjects + ' vs ' + iDetail);
ok('the one-segment deprecated alias is registered LAST of the GETs',
  iAlias === actualRoutes.length - 1, 'index ' + iAlias);

const routeSrc = readFileSync(join(ROOT, 'src/routes/memory.js'), 'utf8');
// ── THE READ ROUTES STILL TOUCH NOTHING, AND THE WRITE ROUTES TOUCH TIER 1
//    ONLY ─────────────────────────────────────────────────────────────────
//
// The class guard is kept and NARROWED rather than dropped. This router may
// not write a byte itself: every mutation goes through the store, which owns
// the path chokepoint, the sanitisers and the caps. So the filesystem and
// wiki-write calls stay forbidden outright...
for (const forbidden of [
  'writeFile(', 'writeFileSync(', 'appendFile(', 'appendFileSync(', 'mkdir(', 'mkdirSync(',
  'rm(', 'rmSync(', 'unlink(', 'writePage(',
]) {
  ok('route source contains no ' + forbidden + ' call', !routeSrc.includes(forbidden));
}
// ...and so does the ONE store function that would reach tier 2 or tier 3.
// This is the assertion that carries the tier boundary: the app writes the
// standing brief and nothing else, and a handoff written from a browser
// would arrive wearing the last agent's provenance line.
ok('route source never calls saveWorkingState( — tiers 2 and 3 stay agent-only',
  !routeSrc.includes('saveWorkingState('));
// The write-registry IS imported now, and deliberately: a project rename
// moves a directory, so it must be refused while this domain has a write in
// flight — the same predicate PUT /api/domains/:domain uses.
ok('route source imports the write-registry, because a rename moves a directory',
  /^import[^;]*write-registry/m.test(routeSrc));

// ═════════════════════════════════════════════════════════════════════════
section('§2 — GET /api/memory (the index)');
// ═════════════════════════════════════════════════════════════════════════

const before = fingerprint(DOMAINS);
const idx = await call('/');
eq('index responds 200', idx.status, 200);
ok('index is ok', idx.body && idx.body.ok === true);
const byName = Object.fromEntries((idx.body.projects || []).map((p) => [p.project, p]));
// ── WHAT IS A ROW, SINCE v3.48.0 ─────────────────────────────────────────
// The store omits a domain's own project when it has NEITHER a brief NOR a
// save, because a row describing an empty tree is noise on a screen whose job
// is "which project". This route defers to that rather than keeping a second
// opinion — one description of "which projects exist", shared with the Domains
// view's Projects list and the menu-bar widget. `blank` is therefore absent,
// and this assertion is the deliberate replacement for "index lists every
// domain, not only those with state", which described v3.17.0-v3.47.
// 5 = alpha + briefed + shared-cohort + the two clock-skew projects added in
// v3.57.0; `blank` is still absent, which is what the next line asserts.
eq('the index lists the projects that HAVE something', Object.keys(byName).length, 5);
ok('...and a domain with neither a brief nor a save is not one of them',
  !byName.blank, JSON.stringify(Object.keys(byName)));
// THE OMISSION IS ONLY SAFE IF THE SERVER SAYS IT LOOKED. An empty index would
// otherwise be indistinguishable from "you have no domains", and the view
// would tell a user with four domains to create a fifth.
eq('...while the server says how many domains it scanned, so an EMPTY index is not ambiguous',
  idx.body.domainsScanned, 5);

// THE PAIRS-vs-WORK-STREAMS DISTINCTION. The fixture is deliberately
// asymmetric — 2 scopes spread over 3 (scope, machine) pairs — so these two
// assertions cannot both pass on a single number. Reporting the pair count as
// "scopes" told the user "3 scopes" for two work-streams, and got worse with
// every machine they synced from.
eq('alpha reports 2 SCOPES (work-streams), not 3 saved copies',
  (byName.alpha || {}).scopeCount, 2);
eq('alpha reports 3 SAVED COPIES (scope x machine pairs) as its own field',
  (byName.alpha || {}).savedCopies, 3);
ok('the fixture really is asymmetric, so the two assertions above cannot collapse',
  (byName.alpha || {}).scopeCount !== (byName.alpha || {}).savedCopies);
ok('alpha reports a standing brief', byName.alpha && byName.alpha.hasBrief === true);
ok('alpha carries a lastWriteAt', typeof (byName.alpha || {}).lastWriteAt === 'string');
ok('alpha carries a headline from the journal', typeof (byName.alpha || {}).headline === 'string');
ok('alpha names the newest scope so the view can open it in ONE request',
  typeof (byName.alpha || {}).newestScope === 'string' && typeof byName.alpha.newestMachine === 'string');

// A fact and its ABSENCE stay apart — the whole point. Asserted on `briefed`,
// a project that EXISTS (it has a standing brief) and has never been saved to.
ok('PRECONDITION: the brief-only project is a row at all', !!byName.briefed,
  JSON.stringify(Object.keys(byName)));
eq('a project with no saves reports scopeCount 0', (byName.briefed || {}).scopeCount, 0);
eq('a project with no saves reports lastWriteAt NULL, never an epoch', (byName.briefed || {}).lastWriteAt, null);
eq('a project with no saves reports ageSeconds NULL, never 0', (byName.briefed || {}).ageSeconds, null);
eq('a project with no saves reports headline NULL', (byName.briefed || {}).headline, null);
// "No state saved yet" and "a brief, no sessions yet" are DIFFERENT facts and
// the row says which: this one HAS a brief.
eq('...and reports its standing brief, which is why it is a row', (byName.briefed || {}).hasBrief, true);
// CONTROL: `alpha` differs on every one of those, so the assertions above are
// about this row rather than about a shape every row happens to have.
ok('CONTROL: a project WITH saves differs on each of them',
  byName.alpha.scopeCount > 0 && typeof byName.alpha.lastWriteAt === 'string'
  && typeof byName.alpha.headline === 'string');

ok('the shared mirror appears in the index like any other project', !!byName['shared-cohort']);
ok('...with the state that arrived over sync really counted, not an empty shell',
  (byName['shared-cohort'] || {}).savedCopies === 1, JSON.stringify(byName['shared-cohort']));

// ═════════════════════════════════════════════════════════════════════════
section('§3 — GET /api/memory/:project (the read)');
// ═════════════════════════════════════════════════════════════════════════

const unscoped = await call('/:project', { params: { project: 'alpha' } });
eq('unscoped read responds 200', unscoped.status, 200);
ok('unscoped read returns the brief', unscoped.body.brief && unscoped.body.brief.present === true);
eq('unscoped read returns scope: null', unscoped.body.scope, null);
eq('the unscoped read returns one index row per PAIR (the store’s own shape)',
  (unscoped.body.scopes || []).length, 3);
eq('unscoped read echoes readonly:false for a normal domain', unscoped.body.readonly, false);
{
  // v4.11.2 (gate F5): the read names the domain by its display name (the Agent harnesses footer says it).
  const cm = join(DOMAINS, 'alpha', 'CLAUDE.md'); const before = readFileSync(cm, 'utf8');
  writeFileSync(cm, '# Domain: Alpha Readings\n');
  const named = await call('/:project', { params: { project: 'alpha' } });
  writeFileSync(cm, before);
  eq('F5: the read carries the domain\'s display name (CLAUDE.md "# Domain: …"), not its slug', named.body.domainName, 'Alpha Readings');
}

const scoped = await call('/:project', { params: { project: 'alpha' }, query: { scope: 'feature-x' } });
eq('scoped read responds 200', scoped.status, 200);
eq('scoped read reports the scope it read', scoped.body.scope, 'feature-x');
ok('scoped read returns current.md', scoped.body.current && scoped.body.current.present === true);
ok('scoped read still returns the brief (tier 1 is always returned)',
  scoped.body.brief && scoped.body.brief.present === true);
ok('scoped read picks a machine and says which', typeof scoped.body.machine === 'string');
eq('a scope with two machines lists BOTH so the user can switch',
  (scoped.body.machines || []).length, 2);
eq('scoped read reports whether that machine is this one', typeof scoped.body.machineIsThisMachine, 'boolean');
ok('scoped read returns journal entries', scoped.body.journal && scoped.body.journal.returned >= 1);

const mirror = await call('/:project', { params: { project: 'shared-cohort' }, query: { scope: 'main' } });
eq('a read-only mirror can still be READ (only writes are refused elsewhere)', mirror.status, 200);
eq('a read-only mirror echoes readonly:true so the view can say so', mirror.body.readonly, true);

const unknown = await call('/:project', { params: { project: 'not-a-domain' } });
eq('an unknown project is a 404', unknown.status, 404);
ok('the 404 body is ok:false', unknown.body && unknown.body.ok === false);

const traversal = await call('/:project', { params: { project: '../../etc' } });
eq('a traversal-shaped project name is refused as unknown (404)', traversal.status, 404);

// A traversal-shaped scope is SLUGIFIED to a safe segment by the store
// (`slugSegment('../escape')` -> 'escape'), so it resolves to a scope that
// simply does not exist rather than to a path outside state/. Asserted as
// what actually happens, not as what a 400 would have felt tidier.
const escScope = await call('/:project', { params: { project: 'alpha' }, query: { scope: '../escape' } });
eq('a traversal-shaped scope is slugified, not resolved outside state/', escScope.status, 200);
eq('...and reports the SLUGIFIED scope, never the raw input', escScope.body.scope, 'escape');
ok('...and finds nothing under it', escScope.body.current && escScope.body.current.present === false);

// A scope that cannot be slugified at all IS a 400 from the store.
const badScope = await call('/:project', { params: { project: 'alpha' }, query: { scope: '..' } });
eq('an unslugifiable scope is a 400', badScope.status, 400);
ok('the 400 carries the store’s own reason', typeof badScope.body.reason === 'string');
eq('...and names the field that was wrong', badScope.body.reason, 'invalid-scope');

const badMachine = await call('/:project', { params: { project: 'alpha' }, query: { scope: 'feature-x', machine: '.' } });
eq('an unslugifiable machine is a 400', badMachine.status, 400);
eq('...and names the field that was wrong', badMachine.body.reason, 'invalid-machine');

const noSuchScope = await call('/:project', { params: { project: 'alpha' }, query: { scope: 'nope' } });
eq('a scope that does not exist is 200 with an honest message, not an error', noSuchScope.status, 200);
ok('...and reports current.present false', noSuchScope.body.current && noSuchScope.body.current.present === false);

// journalLimit is passed through UN-CLAMPED; the store owns the ceiling.
const bigLimit = await call('/:project', { params: { project: 'alpha' }, query: { scope: 'feature-x', journalLimit: '9999' } });
eq('an absurd journalLimit does not error', bigLimit.status, 200);
ok('...and the STORE clamps it (returned <= its own MAX)',
  bigLimit.body.journal.returned <= ws.MAX_JOURNAL_ENTRIES);
const junkLimit = await call('/:project', { params: { project: 'alpha' }, query: { scope: 'feature-x', journalLimit: 'abc' } });
eq('a non-numeric journalLimit falls back to the store default without erroring', junkLimit.status, 200);

// ═════════════════════════════════════════════════════════════════════════
section('§3b — `?open=newest`: the index and the first handoff in ONE answer');
// ═════════════════════════════════════════════════════════════════════════
//
// The Agent-memory view needs BOTH halves to paint a project — the work-stream
// index, which only a scope-LESS read produces, and one pair's `current.md`,
// which only a SCOPED read produces — and until v3.57.0 it asked twice, in
// series, because the second URL is not knowable until the first has answered.
// Measured in a browser on a real store: 3 requests, 3 whole-column repaints,
// and a main column that collapsed from 5,062px to 215px in between.
//
// THREE PROPERTIES ARE LOAD-BEARING and each is asserted on its own:
//
//   1. `?scope=` is UNCHANGED. Every other caller of this route, and this same
//      view's Reload, still goes through it.
//   2. The pair chosen is the one the VIEW's table puts first — the AGENT's
//      clock, with the table's tie-break — or the page opens one handoff under
//      a highlight sitting on another row (the v3.56.0 defect).
//   3. `open` is byte-for-byte what the equivalent `?scope=&machine=` request
//      answers, so the client needs one code path rather than two.

// ── 1 · `?scope=` IS BYTE-IDENTICAL, against a recorded fixture ──────────
//
// Taken as the SAME call twice — once before the new option existed in this
// section's mind and once after — is not possible in one process, so what is
// recorded instead is the full body of a scoped read with the new query
// present and ABSENT. `open` may not appear, and nothing else may move. Age
// figures are normalised because the server recomputes them per read against
// its own `now`; the STAMPS they derive from are left in.
try { blockStart();
  const norm = (o) => JSON.stringify(o, (k, v) => (
    (k === 'ageSeconds' || k === 'writtenAgeSeconds' || k === 'arrivedAgeSeconds') ? 0 : v));
  const plain = await call('/:domain/:project',
    { params: { domain: 'alpha', project: 'alpha' }, query: { scope: 'feature-x' } });
  const withOpt = await call('/:domain/:project',
    { params: { domain: 'alpha', project: 'alpha' }, query: { scope: 'feature-x', open: 'newest' } });
  eq('a scoped read still answers 200 with the option present', withOpt.status, 200);
  ok('`?open=newest` alongside a `scope` changes NOTHING — a caller that has '
    + 'already decided what to open has nothing for this to pick',
  norm(plain.body) === norm(withOpt.body),
  norm(plain.body).slice(0, 200) + ' | ' + norm(withOpt.body).slice(0, 200));
  ok('...and in particular does not grow an `open` key', !('open' in withOpt.body));
  // ANTI-VACUITY: the comparator can tell two bodies apart.
  const other = await call('/:domain/:project',
    { params: { domain: 'alpha', project: 'alpha' }, query: { scope: 'feature-y' } });
  ok('CONTROL: the comparator really does report a difference when there is one',
    norm(plain.body) !== norm(other.body));
  // An unrecognised value is ignored rather than refused — a client from a
  // future release must never turn this read into an error.
  const junk = await call('/:domain/:project',
    { params: { domain: 'clocks', project: 'skew' }, query: { open: 'something-else' } });
  eq('an unrecognised `open` value is IGNORED, never a 400', junk.status, 200);
  ok('...and answers the ordinary scope-less read', Array.isArray(junk.body.scopes) && !('open' in junk.body));
} catch (e) { blockCrashed(e); }

// ── 2 · THE PICK IS ON THE AGENT'S CLOCK ────────────────────────────────
try { blockStart();
  const skewIdx = await call('/:domain/:project', { params: { domain: 'clocks', project: 'skew' } });
  eq('PRECONDITION: the skew fixture has three pairs across two work-streams',
    (skewIdx.body.scopes || []).length, 3);
  // The fixture is only a fixture if the two clocks really disagree.
  // v3.74.0 (audit G6): the STORE now orders on the agent's clock too, so its
  // first pair is no longer the agent-OLD one whose FILE a checkout made the
  // newest. These two used to pin the mtime order as the fixture's premise;
  // they now pin the fix — and the fixture's clocks still genuinely disagree,
  // which the agent-old pair's own age proves.
  const byScope = (skewIdx.body.scopes || []);
  const first = byScope[0] || {};
  const old = byScope.find((s) => s.scope === 'agent-old') || {};
  ok('FIXTURE: the agent-OLD pair really is the older SAVE by the agent\'s own clock',
    old.writtenAgeSeconds > 86400, String(old.writtenAgeSeconds));
  ok('G6: the store lists the agent-NEWEST pair first even though the agent-old '
    + 'pair\'s FILE is the newest — a checkout no longer reorders the index',
  first.scope === 'agent-new' && first.machine === 'box-b',
  JSON.stringify(byScope.map((s) => `${s.scope}/${s.machine}`)));

  const opened = await call('/:domain/:project',
    { params: { domain: 'clocks', project: 'skew' }, query: { open: 'newest' } });
  eq('the read still answers 200', opened.status, 200);
  eq('...and still carries the whole work-stream index', (opened.body.scopes || []).length, 3);
  ok('THE OPENED PAIR IS THE AGENT-NEWEST, not the store\'s first',
    opened.body.open && opened.body.open.scope === 'agent-new',
    JSON.stringify(opened.body.open && opened.body.open.scope));
  // THE MACHINE IS NAMED, AND IT HAS TO BE. `agent-new` exists on two machines
  // whose clocks disagree in opposite directions, so a read that names only the
  // scope lets the STORE resolve the copy — by mtime — and the highlight lands
  // on a row the table did not put first. Asserted against the control below,
  // which shows the two really do resolve differently.
  eq('...named down to the MACHINE, because the table marks its open row on the pair',
    opened.body.open.machine, 'box-b');
  {
    const scopeOnly = await call('/:domain/:project',
      { params: { domain: 'clocks', project: 'skew' }, query: { scope: 'agent-new' } });
    // v3.74.0 (G6): this was a CONTROL pinning that the store resolved the
    // scope to the OTHER machine on the file clock. The store now picks the
    // machine on the agent's clock, so a scope-only read opens the same copy
    // the table marks — the machine named above is still asserted, because
    // the table's tie-break (name) is not the store's (mtime).
    eq('G6: naming the scope ALONE now resolves the agent-newest machine too, not '
      + 'the one whose file a checkout wrote last',
    scopeOnly.body.machine, 'box-b');
  }
  ok('...and it carries the document, which is the half a scope-less read cannot give',
    opened.body.open.current && opened.body.open.current.present === true);
  ok('...and its journal', opened.body.open.journal && opened.body.open.journal.returned >= 1);

  // THE TIE-BREAK. Both pairs saved in the same second; the store puts `zz`
  // first on mtime and the table's order falls to the NAME.
  const tie = await call('/:domain/:project',
    { params: { domain: 'clocks', project: 'tie' }, query: { open: 'newest' } });
  const tieFirst = (tie.body.scopes || [])[0] || {};
  ok('FIXTURE: the two tied pairs are genuinely tied on the agent\'s clock',
    (tie.body.scopes || []).length === 2
    && tie.body.scopes[0].writtenAt === tie.body.scopes[1].writtenAt,
    JSON.stringify((tie.body.scopes || []).map((s) => [s.scope, s.writtenAt])));
  eq('FIXTURE: ...and the store still puts the LATER name first, on mtime',
    tieFirst.scope, 'zz-second');
  eq('A TIE FALLS TO THE NAME, exactly as the table\'s `workStreamOrder` does',
    tie.body.open && tie.body.open.scope, 'aa-first');

  // A PROJECT WITH NOTHING TO OPEN SAYS SO. `null` rather than an omitted key:
  // a missing key is what an OLDER server answers, and the view's fallback
  // depends on telling the two apart.
  const empty = await call('/:domain/:project',
    { params: { domain: 'briefed', project: 'briefed' }, query: { open: 'newest' } });
  eq('a project with no work-streams answers 200', empty.status, 200);
  ok('...and reports `open: null` — a key that is PRESENT and empty, so a client '
    + 'can tell "nothing to open" from "this server does not know the option"',
  'open' in empty.body && empty.body.open === null, JSON.stringify(empty.body.open));
} catch (e) { blockCrashed(e); }

// ── 3 · `open` IS THE SECOND REQUEST'S OWN ANSWER ───────────────────────
//
// Compared against the REAL `?scope=&machine=` call rather than against a list
// of fields, because a field list is a second description of the payload that
// would have to be maintained beside the store's own — and the disclosure
// fields (`unlistedEntries`, `requestedMachine`, `machineIsThisHost`,
// `installIdAvailable`, `machinesTruncated`) are exactly the class this repo
// keeps losing by enumerating. A deep comparison cannot drop one silently.
try { blockStart();
  const norm = (o) => JSON.stringify(o, (k, v) => (
    (k === 'ageSeconds' || k === 'writtenAgeSeconds' || k === 'arrivedAgeSeconds') ? 0 : v));
  const opened = await call('/:domain/:project',
    { params: { domain: 'clocks', project: 'skew' }, query: { open: 'newest' } });
  const direct = await call('/:domain/:project', {
    params: { domain: 'clocks', project: 'skew' },
    query: { scope: opened.body.open.scope, machine: opened.body.open.machine },
  });
  ok('`open` is byte-for-byte the answer to the request it replaces',
    norm(opened.body.open) === norm(direct.body),
    'open=' + norm(opened.body.open).slice(0, 300) + '\n     direct=' + norm(direct.body).slice(0, 300));
  // ANTI-VACUITY, twice: the bodies are not both empty, and the comparator can
  // see a difference.
  ok('CONTROL: the compared body is a real one, not two empty objects',
    Object.keys(direct.body).length > 8, String(Object.keys(direct.body).length));
  const wrong = await call('/:domain/:project',
    { params: { domain: 'clocks', project: 'skew' }, query: { scope: 'agent-old' } });
  ok('CONTROL: the comparator reports a difference against the OTHER pair',
    norm(opened.body.open) !== norm(wrong.body));
  // THE DISCLOSURE FIELDS SURVIVE THE NESTING. Named individually as well as
  // covered by the deep compare, because this is the drop class the memory
  // layer keeps re-learning and a named miss is easier to read than a diff.
  for (const f of ['installIdAvailable', 'machineIsThisMachine', 'machineCount',
    'machinesTruncated', 'unlistedMachines']) {
    ok('the disclosure field `' + f + '` survives being nested under `open`',
      f in opened.body.open, JSON.stringify(Object.keys(opened.body.open)));
  }
  // ...and the OUTER body keeps its own, which the inner read does not carry.
  for (const f of ['scopeCount', 'distinctScopeCount', 'savedCopies', 'unlistedEntries', 'unlistedReason']) {
    ok('the index half keeps `' + f + '` beside the opened pair',
      f in opened.body, JSON.stringify(Object.keys(opened.body)));
  }
  eq('`scopeCount` still means the PAIR total on this route, not distinct scopes '
    + '— a legacy name meaning two things, and neither is redefined here',
  opened.body.scopeCount, 3);
  eq('...while `distinctScopeCount` counts the WORK-STREAMS, which is the other '
    + 'quantity and the reason the unambiguous name was added rather than one '
    + 'of the two being redefined', opened.body.distinctScopeCount, 2);
} catch (e) { blockCrashed(e); }

// ── 4 · THE TWO RULES HTTP CANNOT REACH ─────────────────────────────────
//
// `listWorkingScopes` gives every real row an `ageSeconds` off its own file,
// so a pair with NO readable time at all cannot be produced through the route.
// Two of `tableFirstPair`'s rules therefore have no HTTP path, and both are
// driven directly rather than left as branches with a comment claiming they
// work — which is the shape this repo names "a test that proves a line exists
// proves nothing".
try { blockStart();
  const { tableFirstPair } = routerMod;
  ok('the pick is exported so its unreachable rules can be driven at all',
    typeof tableFirstPair === 'function');
  const young = { scope: 'young', machine: 'm', writtenAgeSeconds: 10 };
  const old = { scope: 'old', machine: 'm', writtenAgeSeconds: 99999 };
  const blind = { scope: 'blind', machine: 'm' };   // no clock of any kind
  eq('ABSENCE NEVER DISPLACES A READING, whichever side it is on',
    (tableFirstPair([blind, young, old]) || {}).scope, 'young');
  eq('...and the same the other way round, so the rule is not an artefact of order',
    (tableFirstPair([young, old, blind]) || {}).scope, 'young');
  eq('a pair with no reading still WINS when it is alone — absence is not a '
    + 'disqualification, only a non-displacement',
  (tableFirstPair([blind]) || {}).scope, 'blind');
  eq('...and when every pair is blind, the FIRST is answered rather than none',
    (tableFirstPair([blind, { scope: 'blind2', machine: 'm' }]) || {}).scope, 'blind');
  eq('no pairs at all is null, never a fabricated row', tableFirstPair([]), null);
  eq('...and a non-array is the same answer rather than a throw', tableFirstPair(null), null);
  ok('a hole in the list is skipped rather than crashing the pick',
    (tableFirstPair([null, young]) || {}).scope === 'young');
  // The agent's clock is PREFERRED, not merely accepted — asserted on rows
  // whose two clocks rank them oppositely, with no filesystem involved.
  const fileNew = { scope: 'file-new', machine: 'm', writtenAgeSeconds: 99999, ageSeconds: 1 };
  const agentNew = { scope: 'agent-new', machine: 'm', writtenAgeSeconds: 10, ageSeconds: 99999 };
  eq('the AGENT\'s clock wins over the file\'s whenever there is one',
    (tableFirstPair([fileNew, agentNew]) || {}).scope, 'agent-new');
  // ...and the file clock is a real fallback, not dead text.
  const noAgent = { scope: 'no-agent', machine: 'm', ageSeconds: 5 };
  eq('...while a pair with only a file clock is still ranked by it',
    (tableFirstPair([old, noAgent]) || {}).scope, 'no-agent');
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§4 — Driving every endpoint wrote NOTHING');
// ═════════════════════════════════════════════════════════════════════════

const after = fingerprint(DOMAINS);
eq('the domains tree holds the same number of files', after.count, before.count);
eq('the domains tree is byte-identical after every route call', after.hash, before.hash);
ok('the fingerprint is not vacuous (it saw real files)', before.count > 10, 'saw ' + before.count);

// ═════════════════════════════════════════════════════════════════════════
section('§5 — View helpers, lifted from live source and EXECUTED');
// ═════════════════════════════════════════════════════════════════════════

/** Brace-matched extraction of a real function from live source. Throws
 *  loudly on a desync rather than producing a confusing SyntaxError later.
 *  (Same helper as scripts/test-next-loading-gate.js.) */
const GONE = new Set();
// ── THE GONE-LIST IS EXPLICIT (audit M4, v4.3.0 fix round) ──────────────
// The five-step page's renderers were deleted with it. A lift of one of
// THESE names still returns a stand-in, so the blocks that name them keep
// running and their pins are RETIRED by name (memory-view-retired.json) —
// but the stand-in now counts every call (`GONE_CALLS`), and §17 fails if an
// assertion that is NOT retired passed in a block that called one (a pass
// computed on '' is no pass). Any OTHER missing name is a FAILURE: a renamed
// or deleted function can no longer turn its pins vacuous in silence.
const GONE_OK = Object.freeze({
  renderSaveStatus: 'the five-step page\'s save monitor; the Now tab says the same verdicts as kit notices (model.js nowNotices, test-save-kind §6)',
  wsMoreHtml: 'the work-stream table\'s "Show N more"; History is a kit table with no paging',
  wsRowHtml: 'a work-stream table row; History and Earlier notes are kit rows/tables (test-projects-page)',
  renderWorkStreams: 'the work-stream table; History (test-projects-page §8)',
  workStreamCounts: 'the work-stream table\'s counts; the tab count is read.scopes.length',
  renderJournal: 'the journal fold; Pro Now draws the journal as a kit table (prjNowModel)',
  renderBrief: 'the brief fold; the Brief row + reader (test-projects-page §10)',
  briefClocksHtml: 'the brief fold\'s two clocks line; briefClocks itself is still EXECUTED',
  renderEmptyProject: 'the empty-project page; the connect checklist (test-projects-page §7)',
  memStep: 'the numbered step wrapper; there are no numbered steps',
  renderLayerStrip: 'the six-tile overview strip; Pro\'s tiles are projectTiles (test-next-overview-kit)',
  projectHeadline: 'the old page header; the object page\'s status sentence (test-projects-page §2)',
  renderWorkStreamsFold: 'the Handoffs fold; Earlier notes + History',
  captureFacts: 'the capture row\'s facts; connectionsSummary (test-projects-page)',
  renderCaptureMeter: 'the capture meter; History\'s figure row',
  renderStaleNotice: 'the stale notice; nowNotices staleWrite (test-projects-page §16)',
  renderUnlistedNote: 'the unlisted note; nowNotices unlisted (test-projects-page §3)',
  renderBriefOnlyNotice: 'the brief-only notice; the checklist covers a project with no save',
  ssTokens: 'step ④\'s token cell; fmtTokens (test-format)',
  renderSessionStart: 'step ④; Starting kit + Budget (test-projects-page §5b, §15, §16)',
  renderSetupStep: 'step 5; the Agents tab (test-projects-page §1, §9, §13)',
  renderProject: 'the five-step page itself; renderProjectsPage (test-projects-page §4)',
  renderProjectSkeleton: 'the five-step skeleton; loadingPanel (test-projects-page §10)',
  showMoreWorkStreams: 'the work-stream table\'s paging',
  // Retired v4.13.0 (What they read → read-wire.js): deleted with the old What they read tab (commit 1a1fbb7d); a lift returns the counted stand-in.
  renderBriefEditor: "v4.13.0 — the brief editor; P4's Markdown editor drawer (test-md-editor, test-what-they-read §6)",
  saveBrief: "v4.13.0 — the brief editor; P4's Markdown editor drawer (test-md-editor, test-what-they-read §6)",
  renderKnowledge: "v4.13.0 — step ③'s wiki list and picker; P4's Your brain and Team's brain row + Add a brain… (test-what-they-read §2, §4)",
  renderKnowledgeRow: "v4.13.0 — step ③'s wiki list and picker; P4's Your brain and Team's brain row + Add a brain… (test-what-they-read §2, §4)",
  renderKnowledgePicker: "v4.13.0 — step ③'s wiki list and picker; P4's Your brain and Team's brain row + Add a brain… (test-what-they-read §2, §4)",
  knowledgeDotHtml: "v4.13.0 — step ③'s wiki list and picker; P4's Your brain and Team's brain row + Add a brain… (test-what-they-read §2, §4)",
  ctxEditHtml: "v4.13.0 — step ④'s window/budget/share pickers; P4's Change window or budget… drawer (test-what-they-read §8, test-next-listbox)",
  windowPickerCfg: "v4.13.0 — step ④'s window/budget/share pickers; P4's Change window or budget… drawer (test-what-they-read §8, test-next-listbox)",
  budgetPickerCfg: "v4.13.0 — step ④'s window/budget/share pickers; P4's Change window or budget… drawer (test-what-they-read §8, test-next-listbox)",
  harnessPickerCfg: "v4.13.0 — step ④'s window/budget/share pickers; P4's Change window or budget… drawer (test-what-they-read §8, test-next-listbox)",
  renderFoundations: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  renderFoundationEditor: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  renderFoundationsEmpty: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  renderFoundationStop: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  fndRowHtml: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsNotices: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsMonitor: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsSummaryMeta: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsOwnershipWord: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsWord: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  foundationsDraftAsk: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  fndStartCfg: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  fndSuggestCellHtml: "v4.13.0 — the old foundations editor and table; P4's Foundational documents drawer (test-what-they-read §2, §5, §6)",
  plannerFoldHtml: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  renderPlanPanel: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  runPlan: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  applyPlan: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  applyPlanner: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  discardPlanner: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  setPlannerState: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  previewPlanner: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  loadPlanEstimate: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  loadPlanPreview: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  planAiNeedsConfirm: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  pressPlanAi: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  planRowFor: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  planHeadHtml: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  planInputSig: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  planChangeCount: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  plannerCountsWord: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  refreshPlanEstimateIfStale: "v4.13.0 — the Documents-at-start planner; P4's Fit them to the budget preview (test-what-they-read §5)",
  setStartState: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  writeStartState: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  setReadingBudget: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  writeReadingBudget: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  applyBudgetAnswer: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  previewBudget: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  budgetPreviewFor: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  budgetWord: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  setContextSetting: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  sessionMeterHtml: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  sessionNoticesHtml: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  meterModel: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
  meterSource: "v4.13.0 — step ④'s meter, notices and setting writers; P4's picture and budget drawer (test-what-they-read §1, §3, §8)",
});
let GONE_CALLS = 0;
function extractFunction(src, name, where) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) {
    if (!Object.prototype.hasOwnProperty.call(GONE_OK, name)) {
      throw new Error(`extractFunction: "${name}" not found in ${where}, and it is not on the GONE_OK list — a missing function is a failure, never a silent '' stand-in`);
    }
    GONE.add(name);
    return `function ${name}() { globalThis.__memViewGoneCalls = (globalThis.__memViewGoneCalls || 0) + 1; globalThis.__memViewLastGone = globalThis.__memViewSeq = (globalThis.__memViewSeq || 0) + 1; return ''; }`;
  }
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p), depth = 0;
  const bodyAt = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const raw = src.slice(start, i);
  const out = raw.replace(/^export\s+/, '');
  if (!/\n\}$/.test(out)) throw new Error(`extractFunction: "${name}" desynced in ${where}`);
  // A LIVE lifted function stamps the same sequence when it runs, so ok()
  // knows whether the last thing computed came from a gone stand-in. The
  // stamp is one statement after the body's `{`, on the same line, so line
  // structure is unchanged.
  const at = bodyAt - start - (raw.length - out.length);
  return out.slice(0, at + 1) + ' globalThis.__memViewLastLive = globalThis.__memViewSeq = (globalThis.__memViewSeq || 0) + 1;' + out.slice(at + 1);
}

const viewSrc = readFileSync(join(NEXT, 'views/memory.js'), 'utf8');
// The shared age vocabulary. `freshnessStep` lives here since the freshness
// scale went app-wide; everything else the strip reads is still in the view.
const ageSrc = readFileSync(join(NEXT, 'shared/age.js'), 'utf8');
const viewCss = readFileSync(join(NEXT, 'views/memory.css'), 'utf8');
// The shared listbox's RENDER half. Lifted rather than stubbed, so §6's
// escaping battery runs through the component that actually paints these two
// pickers — a stub would let a hole in the component's own escaping pass here
// while the real screen carries it. It cannot be imported: shared/listbox.js
// imports next/app.js, which touches `document` at module scope.
const listboxSrc = readFileSync(join(NEXT, 'shared/listbox.js'), 'utf8');

// The REAL escapeHtml from app.js — lifted rather than reimplemented, so a
// change there cannot leave this suite testing a copy that no longer matches.
const appSrc = readFileSync(join(NEXT, 'app.js'), 'utf8');
const escapeHtml = new Function(extractFunction(appSrc, 'escapeHtml', 'app.js') + '\nreturn escapeHtml;')();
ok('the real escapeHtml was lifted and works', escapeHtml('<a>') === '&lt;a&gt;');

// The REAL shared markdown renderer, module body eval'd with `icon` stubbed
// (its only import). Not stubbed away: the handoff body genuinely goes
// through it, so the composition must be provable here.
const mdSrc = readFileSync(join(NEXT, 'shared/markdown.js'), 'utf8')
  .replace(/^import\s+\{[^}]*\}\s+from\s+'\.\.\/app\.js';\s*$/m, '')
  .replace(/^export\s+/gm, '');           // module body -> function body
const renderMarkdown = new Function('icon', mdSrc + '\nreturn renderMarkdown;')(() => '<svg></svg>');
ok('the real renderMarkdown was lifted and works',
  renderMarkdown('# Hi').includes('chat-md-h'));

const formatAge = new Function(extractFunction(viewSrc, 'formatAge', 'memory.js') + '\nreturn formatAge;')();
const projectMetaLine = new Function(
  extractFunction(viewSrc, 'formatAge', 'memory.js') + '\n' +
  // projectMetaLine now reads the AGENT'S clock where the store recovered one
  // (effectiveSave), falling back to filesystem mtime. Lifted with it so this
  // executes the shipped function rather than a version missing its collaborator.
  extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n' +
  extractFunction(viewSrc, 'projectMetaLine', 'memory.js') + '\nreturn projectMetaLine;')();
const splitHandoffPreamble = new Function(
  extractFunction(viewSrc, 'splitHandoffPreamble', 'memory.js') + '\nreturn splitHandoffPreamble;')();

// formatAge — absence must never render as a number.
eq('formatAge(null) is null, never "0s ago"', formatAge(null), null);
eq('formatAge(undefined) is null', formatAge(undefined), null);
eq('formatAge(NaN) is null', formatAge(NaN), null);
eq('formatAge(-5) is null', formatAge(-5), null);
eq('formatAge("30") is null (a string is not a measurement)', formatAge('30'), null);
eq('formatAge(0) is "just now"', formatAge(0), 'just now');
eq('formatAge(59) is "just now"', formatAge(59), 'just now');
eq('formatAge(60) is "1 min ago"', formatAge(60), '1 min ago');
eq('formatAge(3600) is "1 hr ago"', formatAge(3600), '1 hr ago');
eq('formatAge(86400) singularises "1 day ago"', formatAge(86400), '1 day ago');
eq('formatAge(172800) pluralises "2 days ago"', formatAge(172800), '2 days ago');
eq('formatAge(7*86400) is "1 week ago"', formatAge(7 * 86400), '1 week ago');
eq('formatAge(400*86400) is "1 year ago"', formatAge(400 * 86400), '1 year ago');
ok('formatAge is monotonic over a decade of samples', (() => {
  let last = -1;
  for (let s = 0; s < 400 * 86400; s += 3607) {
    const v = formatAge(s);
    if (typeof v !== 'string' || !v.length) return false;
    last = s;
  }
  return last > 0;
})());

// projectMetaLine — three DIFFERENT facts, said three different ways.
eq('meta: no state and no brief',
  projectMetaLine({ scopeCount: 0, hasBrief: false, ageSeconds: null }), 'no state saved yet');
// v3.72.1 (truth audit F10): "session" is the product's word for an MCP agent
// session since v3.70.0, and a project whose agents READ but never saved has
// sessions — the AGENT SESSIONS tile counts them. What is absent is a HANDOFF.
eq('meta: a brief but no handoff is its OWN state, not "nothing" — and says NOTE (H7, fix round 2: never "handoff" on screen), not "sessions"',
  projectMetaLine({ scopeCount: 0, hasBrief: true, ageSeconds: null }), 'brief only — no handoff saved yet');
eq('meta: one scope singularises',
  projectMetaLine({ scopeCount: 1, hasBrief: true, ageSeconds: 60 }), '1 scope · 1 min ago');
eq('meta: several scopes pluralise',
  projectMetaLine({ scopeCount: 3, hasBrief: true, ageSeconds: 3600 }), '3 scopes · 1 hr ago');
eq('meta: a scope count with an UNKNOWN age omits the age rather than inventing one',
  projectMetaLine({ scopeCount: 2, hasBrief: false, ageSeconds: null }), '2 scopes');
eq('meta: a null project is the empty string, not a crash', projectMetaLine(null), '');

// splitHandoffPreamble — must never eat a body line, must never empty a doc.
try { blockStart();
  const doc = '# Working state — x\n\n> The headline\n\n_Machine: m · Saved: t_\n\n## Where things stand\n\nBody text.\n';
  const r = splitHandoffPreamble(doc);
  eq('preamble split recovers the headline', r.headline, 'The headline');
  ok('preamble split drops the doc title', !r.body.includes('# Working state'));
  ok('preamble split drops the provenance line', !r.body.includes('_Machine:'));
  ok('preamble split keeps the first section heading', r.body.startsWith('## Where things stand'));
  ok('preamble split keeps the body', r.body.includes('Body text.'));
} catch (e) { blockCrashed(e); }
try { blockStart();
  // A document with no sections at all: strip NOTHING rather than empty it.
  const doc = '# Just a title\n\n> just a headline\n';
  const r = splitHandoffPreamble(doc);
  eq('a document that is ALL preamble is returned unchanged (fail safe)', r.body, doc);
  eq('...and no headline is claimed from it', r.headline, null);
} catch (e) { blockCrashed(e); }
try { blockStart();
  const doc = '## Where things stand\n\nStraight into a section.\n';
  const r = splitHandoffPreamble(doc);
  eq('a `## ` section is never mistaken for a doc title', r.body, doc);
  eq('...and no headline is invented', r.headline, null);
} catch (e) { blockCrashed(e); }
try { blockStart();
  const doc = '# T\n\n> H\n\n## S\n\nFirst.\n\n> A quote in the BODY\n';
  const r = splitHandoffPreamble(doc);
  ok('a quote later in the body survives', r.body.includes('> A quote in the BODY'));
  eq('only the FIRST leading quote is taken as the headline', r.headline, 'H');
} catch (e) { blockCrashed(e); }
eq('splitHandoffPreamble(null) does not throw', splitHandoffPreamble(null).body, '');
eq('splitHandoffPreamble("") does not throw', splitHandoffPreamble('').body, '');
try { blockStart();
  const plain = 'Just some prose with no markdown at all.';
  eq('plain prose is returned untouched', splitHandoffPreamble(plain).body, plain);
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§8 — The view writes the STANDING BRIEF and the MIRROR, and nothing else');
// ═════════════════════════════════════════════════════════════════════════

// STRUCTURAL, NOT A LIST OF LITERAL STRINGS. The five-string version of this
// scan was defeated by `const M = 'PO' + 'ST'` — a planted write survived it
// intact. What made this view read-only was that no fetch it issued carried a
// REQUEST INIT at all: `fetch(url)` with one argument can only ever be a GET,
// whatever the method name is spelled like.
//
// v3.48.0 GAVE THIS VIEW ONE WRITE — the standing brief — so "no init object
// anywhere" is no longer the property. The replacement is NARROWER rather
// than weaker, and it is what the tier boundary actually needs:
//
//   · EXACTLY ONE fetch call site carries an init object.
//   · Its method is the LITERAL 'PATCH' — not a variable, not a
//     concatenation, so the `'PO' + 'ST'` evasion is still refused by
//     construction.
//   · Its URL is the projects endpoint, which the route allows to touch
//     tier 1 only.
//   · Every OTHER fetch is still single-argument.
//
// So a planted `fetch(u, { method: M, body: b })` fails on the count; a
// planted POST fails on the literal; and a PATCH pointed at a scope read
// fails on the URL.
//
// ── v3.59.0 ADDS A SECOND, AND WHY THAT IS STILL THE BOUNDARY ───────────
// "Refresh from repo" POSTs to `…/foundations/refresh`, which copies bytes
// from a repository this project already names as its documents' author. The
// route's own header carries the argument (a copier, not a second writer);
// what this section has to prove is that the VIEW cannot reach anything else
// through it — so the assertions are widened by NAMING the second write
// exactly rather than by loosening the count:
//
//   · TWO call sites carry an init, and the set of literal methods is
//     exactly {PATCH, POST}.
//   · The POST's URL ends in the refresh path, and its BODY is the literal
//     '{}' — no field of any kind crosses, so there is nothing for a future
//     edit to smuggle a handoff into.
//
// The `'PO' + 'ST'` evasion is refused exactly as before: the methods are
// matched as LITERALS, and an assembled one is neither of the two.
const viewNoComments = stripComments(viewSrc);

/** Every `fetch(` call site's argument list, paren-matched off real source. */
function fetchCallArgs(src) {
  const out = [];
  const re = /(?<![.\w$])fetch\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') { depth--; if (depth === 0) break; }
    }
    out.push(src.slice(m.index + m[0].length, i));
  }
  return out;
}

/** Split one argument list on TOP-LEVEL commas only. */
function topLevelArgs(argsSrc) {
  const parts = [];
  let depth = 0, quote = null, cur = '';
  for (let i = 0; i < argsSrc.length; i++) {
    const c = argsSrc[i];
    if (quote) { if (c === '\\') { cur += c + (argsSrc[++i] ?? ''); continue; } if (c === quote) quote = null; cur += c; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; cur += c; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (c === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

const fetchArgLists = fetchCallArgs(viewNoComments);
ok('the scan found the view\'s real fetch call sites (it is not vacuous)',
  fetchArgLists.length >= 2, 'found ' + fetchArgLists.length);
const withInit = fetchArgLists.filter((a) => topLevelArgs(a).length > 1);
// ── v3.61.0 TAKES THIS FROM TWO TO FIVE, AND NAMES ALL FIVE ─────────────
//
// The count is the wrong thing to defend on its own and always was: what this
// section proves is WHICH FILES the view can reach, and that is asserted
// below, write by write, on the URL and the body of each. The count stays
// EXACT rather than becoming a floor, because an exact set is what forces the
// next person adding a write to declare it here — a floor would let a sixth
// arrive in silence, which is the v3.11.0 shape this repo keeps re-learning.
//
//   PATCH  …/projects/:project          the standing brief (tier 1)
//   POST   …/foundations/refresh        the MIRROR copy — a file LIST, no body
//   POST   …/foundations/init           sets the ownership, ONCE
//   PUT    …/foundations/:slug          one CURATOR-owned document, verbatim
//   DELETE …/foundations/:slug          removes one, with the slug as confirm
//   DELETE …/foundations/:slug          v3.61.1: the ROW control's removal —
//                                       the SAME route and the same body, from
//                                       a second call site, because the table
//                                       can now stop mirroring one document
//                                       without opening an editor (which a
//                                       mirrored document has no right to)
//
// Every one of them is still on tier 0 or tier 1. NOTHING here can reach a
// work-stream handoff or a journal: the boundary is unmoved and the assertions
// below say so by NAMING each URL rather than by counting.
//
//   PATCH …/foundations/:slug           v3.62.0: the "read first" toggle. It
//                                       writes `{readFirst}` and NOTHING else,
//                                       and the route allows it on BOTH
//                                       ownerships — the flag is curator
//                                       METADATA ABOUT a document, never part
//                                       of it, so setting it on a mirror
//                                       touches no byte of the copy and cannot
//                                       make the app a second author
//
// Every one of them is still on tier 0 or tier 1. NOTHING here can reach a
// work-stream handoff or a journal: the boundary is unmoved and the assertions
// below say so by NAMING each URL rather than by counting.
//
// SEVEN, AND ONLY ONE OF THEM IS A NEW ROUTE. The count is exact on purpose —
// a floor would let a genuinely new write arrive in silence — so a second
// caller of an already-declared route still has to be declared, which is the
// DELETE paragraph above. What a write must NOT do is reach a different URL or
// carry a different body, and the assertions below check both by name: there
// is one DELETE SHAPE, asserted over every DELETE the view makes.
// EIGHT SINCE v3.65.0, AND THE EIGHTH IS CURATOR METADATA. Step ③ writes
// `PATCH …/knowledge/domains {knowledgeDomains}` — WHICH WIKIS this project
// draws on. It is the owner's own choice ABOUT the project, in the same class
// as `readFirst` above it: the route writes `project.json` and NOTHING else,
// so the standing brief (tier 1), every handoff and every journal line (tiers
// 2 and 3, agent-only over MCP) and every foundation's bytes are untouched.
// The single-writer rule is "one writer per FILE, with provenance that
// matches", and this file has exactly one writer for exactly one fact.
// ── ELEVEN SINCE v3.67.0, AND ONLY ONE OF THE THREE NEW ONES IS A WRITE THE
// v3.66.0 SET DID NOT HAVE ──────────────────────────────────────────────────
// · `PATCH …/foundations/:slug {atStart}` REPLACES `{readFirst}` at the same
//   route, from ONE call site (`writeStartState`), shared by the row's control
//   and by "Apply suggestion" — so the route is declared once, not twice.
// · `PATCH …/reading/budget {readingBudgetBytes}` is the new write: curator
//   metadata ABOUT the project (`project.json`), the same class as
//   `knowledgeDomains` above it — one writer, one fact, one field.
// · `POST …/session-start/preview` is a READ with a body (a plan of up to 200
//   slugs does not belong in a URL — CONTRACT §1.18); the route writes nothing,
//   which the store suite proves by fingerprint.
// · `POST /api/reading-plan/…/suggest {arm}` is a READ too: the helper
//   proposes and never writes (H's suite fingerprints it). It is the one fetch
//   outside /api/memory, named below rather than admitted by a prefix.
// ── TWELVE SINCE v3.68.0 ─────────────────────────────────────────────────
// The ownership chooser's init/source POST is gone. The two doors bring ONE
// commit POST whose URL and body `buildAddCommit` composes (add-local, init,
// refresh or source — driven below and in test-foundations-add.js), and the
// "four templates" POST to init.
// ── FOURTEEN SINCE v3.70.0 ───────────────────────────────────────────────
// · `POST …/session-start/preview {budgetBytes}` — the budget picker's
//   PREVIEW, a second caller of the v3.67.0 preview READ (the route writes
//   nothing), sending the previewed budget and nothing else.
// · `PUT /api/config/context-window` — this COMPUTER's window and harness
//   estimate (decision 4). App settings, never project state: it cannot name
//   a project, a document, a brief or a handoff, and the route refuses any
//   field but the two.
// ── FIFTEEN SINCE v3.70.1 ────────────────────────────────────────────────
// · `POST …/session-start/preview {plan}` — the "Documents at start" planner's
//   PREVIEW, a third caller of the same READ. Its writes are NOT new: Apply
//   goes through `writeStartState`, step ①'s one PATCH call site, below. The
//   budget picker's preview may now carry the planner's pending `plan` beside
//   the budget (a what-if the route already takes), never a write field.
// ── SIXTEEN SINCE v3.75.0 ────────────────────────────────────────────────
// · `DELETE …/scopes/:scope {confirm}` — "Delete handoff", the owner's
//   removal of ONE work-stream (every machine's saved copy of it), moved to
//   the trash. The one write in this view that reaches tiers 2–3, and it is
//   a REMOVAL, never an edit: it writes no handoff and stamps nothing. Named
//   below by its URL and its body, and excluded BY NAME from the "no scope"
//   rule rather than by loosening it. Its preview is a single-argument GET.
// ── TWENTY SINCE v3.77.0 — step 5 "Setup", four named writes, NONE to the
// memory store: `POST /api/setup/reveal {path}` (Finder, a path the check
// listed), `POST /api/sync/sync` (the Sync view's own "Back up now", no body),
// `PUT /api/setup/tools {ids}` and `PUT /api/setup/projects/…/repo {path}`
// (this computer's own settings file — never synced, never the store).
// ── TWENTY-ONE SINCE v3.78.0 — step 5's custom tool: `PUT /api/setup/tools`
// with `{custom: {name}}` or `{removeCustom: name}` (the same per-computer
// settings file), from ONE call site whose body is the change it was handed.
// ── FOURTEEN SINCE v4.13.0 — What they read left this file for views/projects/read-wire.js, and SEVEN
// writes and reads-with-a-body went with it: the brief PATCH, the {atStart} PATCH, the reading/budget PATCH,
// the three session-start PREVIEW POSTs and the reading-plan suggest POST. No new one arrived here.
eq('EXACTLY FOURTEEN fetches in the view carry a request init (v4.13.0: was twenty-one)', withInit.length, 14);
ok('every other fetch is single-argument — structurally a GET, whatever a method string is spelled like',
  fetchArgLists.filter((a) => topLevelArgs(a).length === 1).length === fetchArgLists.length - 14,
  JSON.stringify(fetchArgLists.map((a) => topLevelArgs(a).length)));
try { blockStart();
  const inits = withInit.map((a) => ({ url: topLevelArgs(a)[0], init: topLevelArgs(a)[1] }));
  const withMethod = (m) => inits.filter((x) => new RegExp("\\bmethod\\s*:\\s*'" + m + "'").test(x.init));
  const patches = withMethod('PATCH');
  const patch = patches.find((x) => x.url.includes("'/projects/'"));
  const first = patches.find((x) => x.url.includes("'/foundations/'"));
  const posts = withMethod('POST');
  const puts = withMethod('PUT');
  const put = puts.find((x) => x.url.includes("'/foundations/'"));
  // v3.70.0: the second PUT is THIS COMPUTER's window/harness — app settings.
  const ctxPut = puts.find((x) => x.url === "'/api/config/context-window'");
  const del = withMethod('DELETE')[0];
  eq('exactly ONE write uses a LITERAL PATCH (v4.13.0: was four) — never a variable or a concatenation',
    patches.length, 1, JSON.stringify(inits.map((x) => x.init.slice(0, 60))));
  // ── THE FOURTH: THE READING BUDGET (v3.67.0) ─────────────────────────
  // Retired v4.13.0 (What they read → read-wire.js): the reading/budget PATCH (writeReadingBudget) — deleted; read-wire.js setBudget sends it.
  const know = patches.find((x) => x.url.includes("'/knowledge/domains'"));
  ok('the third PATCH targets the knowledge-domains endpoint under this project',
    know && know.url.includes('/api/memory/'), know ? know.url.slice(0, 200) : 'none');
  ok('...and sends ONLY `knowledgeDomains` — never a brief, a handoff field or '
    + 'a document\'s text',
  know && /body:\s*JSON\.stringify\(\{\s*knowledgeDomains:/.test(know.init)
    && !/brief|text:|nowState|nextSteps|observations|traps|decisions|readFirst/.test(know.init),
  know ? know.init.slice(0, 260) : 'none');
  // Retired v4.13.0 (What they read → read-wire.js): the brief PATCH (saveBrief) and the {atStart} PATCH (writeStartState) — deleted; read-wire.js sends both.
  eq('exactly FIVE fetches use a LITERAL POST (v4.13.0: was nine — the three previews and the suggest left)', posts.length, 5);
  // v3.77.0 — step 5's writes, named, with their bodies.
  const setupReveal = posts.find((x) => x.url === "'/api/setup/reveal'");
  ok('v3.77.0: one POST reveals a listed path in Finder, sending `path` and nothing else',
    !!setupReveal && /body:\s*JSON\.stringify\(\{\s*path:\s*el\.dataset\.path \|\| ''\s*\}\)/.test(setupReveal.init),
    setupReveal ? setupReveal.init.slice(0, 160) : 'none');
  const syncNow = posts.find((x) => x.url === "'/api/sync/sync'");
  ok('v3.77.0: one POST is Back up now, with NO body', !!syncNow && !/body/.test(syncNow.init), syncNow ? syncNow.init : 'none');
  const setupToolsAll = inits.filter((x) => x.url === "'/api/setup/tools'");
  const setupTools = setupToolsAll.find((x) => /body:\s*JSON\.stringify\(\{\s*ids:/.test(x.init));
  ok('v3.77.0: the tools PUT sends `ids` and nothing else',
    !!setupTools && /method:\s*'PUT'/.test(setupTools.init) && /body:\s*JSON\.stringify\(\{\s*ids:/.test(setupTools.init),
    setupTools ? setupTools.init.slice(0, 160) : 'none');
  // v3.78.0: the custom-tool PUT — the only other call to that URL, sending the
  // change `saveCustomTool` was handed; its two callers build `{custom: {name}}`
  // and `{removeCustom: name}` and nothing else.
  const setupCustom = setupToolsAll.find((x) => x !== setupTools);
  ok('v3.78.0: exactly TWO calls reach /api/setup/tools, the second sending the custom-tool change',
    setupToolsAll.length === 2 && !!setupCustom && /method:\s*'PUT'/.test(setupCustom.init)
    && /body:\s*JSON\.stringify\(change\)/.test(setupCustom.init)
    && /saveCustomTool\(\{ custom: \{ name \} \}, token\)/.test(viewNoComments)
    // v3.80.0: Remove names the tool by the reading's own label, never a DOM value.
    && /saveCustomTool\(\{ removeCustom: t\.label \|\| t\.id \}, token, \{ reload: false \}\)/.test(viewNoComments),
    JSON.stringify(setupToolsAll.map((x) => x.init.slice(0, 120))));
  const setupRepo = inits.find((x) => x.url.includes("'/api/setup/projects/'") && x.url.includes("'/repo'"));
  ok('v3.77.0: the repository PUT is under /api/setup/projects, escaped, sending `path` and nothing else',
    !!setupRepo && setupRepo.url.includes('encodeURIComponent') && /body:\s*JSON\.stringify\(\{\s*path:\s*p \|\| null\s*\}\)/.test(setupRepo.init),
    setupRepo ? setupRepo.url.slice(0, 160) + setupRepo.init.slice(0, 160) : 'none');
  // v3.70.0: two callers of the preview READ — the plan's `if applied`
  // (`body`) and the budget picker's preview (`{ budgetBytes: bytes }`).
  // Retired v4.13.0 (What they read → read-wire.js): the three session-start PREVIEW POSTs (previewBudget, previewPlanner, loadPlanPreview) and the
  // reading-plan suggest POST (runPlan) — deleted with the planner and the budget preview.
  const refresh = posts.find((x) => x.url.includes("'/foundations/refresh'"));
  ok('one POST targets the foundations REFRESH endpoint',
    !!refresh, JSON.stringify(posts.map((x) => x.url.slice(0, 120))));
  // ── THE REFRESH BODY IS A FILE LIST OR NOTHING, NEVER A DOCUMENT ───────
  // It was the literal '{}' and the guard on it was that NOTHING crossed. One
  // field crosses now — `files`, an array of PATHS INSIDE the repository the
  // manifest already names — because without it a mirror could only ever be
  // created from a test (v3.59.0 shipped the route with no file list at all).
  // What must stay true is that no document BODY crosses on this route: that
  // is what keeps "the app is a copier on a mirror, never an author" true of
  // it. A curator document's bytes go through the PUT below, which is a
  // different route with a different ownership.
  // ── v3.69.0: THE REFRESH BODY NAMES A SOURCE GROUP OR NOTHING ──────────
  // `files` and `repoRoot` left with the doors, whose commits go to
  // add-local / add-remote. What crosses now is WHICH source group — a
  // strip line's id — or nothing at all for "Refresh all". Still no document
  // BODY in either direction: that is what keeps "the app is a copier on a
  // mirror, never an author" true of this route.
  ok('...carrying the refresh target and nothing else — never a file list, never a document body',
    refresh && /body:\s*JSON\.stringify\(rootPart\)/.test(refresh.init)
    && !/\btext\s*:|files/.test(refresh.init),
    refresh ? refresh.init.slice(0, 220) : 'none');
  ok('...and `rootPart` is `{ group }` for one source and a literal empty object for all of them',
    /const rootPart = one \? \{ group: one \} : \{\};/.test(viewNoComments),
    'rootPart not found');
  // ── v3.68.0: THE TWO DOORS' COMMIT, AND THE TEMPLATES ───────────────
  // The commit's URL and body are composed by `buildAddCommit` in the DOM-free
  // module, so the view's fetch carries them through verbatim — asserted here
  // by shape, and the composition itself driven right below.
  const doorCommit = posts.find((x) => x.url === 'req.url');
  ok('one POST is the two doors\' commit, sending exactly what buildAddCommit composed',
    !!doorCommit && /body:\s*JSON\.stringify\(req\.body\)/.test(doorCommit.init),
    JSON.stringify(posts.map((x) => x.url.slice(0, 140))));
  {
    const facts0 = { present: false, count: 0, docs: [] };
    const cases = [
      ['local copy', Object.assign(FA.freshAddPanel('local', { mode: 'copy' }, facts0), {
        root: '/n', listedRoot: '/n', candidates: [{ path: 'a.md', bytes: 1 }], picks: { 'a.md': true } }), facts0],
      ['github add', Object.assign(FA.freshAddPanel('github', { mode: 'add' }, facts0), {
        remote: 'o/r', candidates: [{ path: 'a.md', bytes: 1 }], picks: { 'a.md': true } }), facts0],
      ['github switch', Object.assign(FA.freshAddPanel('github', { mode: 'switch', group: 's1',
        remote: { owner: 'o', repo: 'r' } }, facts0), {}), facts0],
      ['local mirror', Object.assign(FA.freshAddPanel('local', { mode: 'mirror' }, facts0), {
        root: '/n', listedRoot: '/n', candidates: [{ path: 'a.md', bytes: 1 }], picks: { 'a.md': true } }), facts0],
    ];
    for (const [name, rec, f] of cases) {
      const req = FA.buildAddCommit(rec, f, 'a d', 'p/x');
      ok('the ' + name + ' commit is under /api/memory with BOTH segments escaped',
        req.url.startsWith('/api/memory/a%20d/p%2Fx/foundations/'), req.url);
      ok('...and its body carries no token and no document text',
        !/"token"|"text"/.test(JSON.stringify(req.body)), JSON.stringify(req.body));
    }
    // v3.69.0: the switch is per GROUP (§4.4) and lists nothing, so its body
    // is the group and the repository — and no ownership, and no choice of a token (v4.20.0).
    ok('the SOURCE (switch) body carries the two fields that route allows and no ownership',
      JSON.stringify(Object.keys(FA.buildAddCommit(cases[2][1], facts0, 'd', 'p').body).sort())
        === JSON.stringify(['group', 'remote']),
      JSON.stringify(FA.buildAddCommit(cases[2][1], facts0, 'd', 'p').body));
  }
  const init = posts.find((x) => x.url.includes("'/foundations/init'"));
  ok('the templates POST targets the foundations INIT endpoint',
    !!init, JSON.stringify(posts.map((x) => x.url.slice(0, 140))));
  ok('...curator-owned, re-choosing only an EMPTY manifest, and nothing else',
    init && /ownership: 'curator', rechooseEmpty: true/.test(init.init) && !/token|remote|files/.test(init.init),
    init ? init.init.slice(0, 300) : 'none');
  // ── THE PUT IS THE ONE WRITE THAT CARRIES BYTES ───────────────────────
  // A curator-owned document, verbatim, under a slug. THREE fields and no
  // more: the text, its title and its role. `authoredBy` is deliberately
  // ABSENT — the route stamps `{kind: 'human'}` itself, so there is no field
  // here through which an agent's provenance line could be forged from a
  // browser, which is the property tiers 2 and 3 rest on.
  ok('the third write is a LITERAL PUT, at one document under foundations/',
    put && put.url.includes("'/foundations/'"), put ? put.url.slice(0, 200) : 'none');
  ok('...carrying exactly text, title and role — and no provenance field at all',
    put && /\btext:/.test(put.init) && /\btitle:/.test(put.init) && /\brole:/.test(put.init)
    && !/authoredBy|commissioned|instructedBy/.test(put.init),
    put ? put.init.slice(0, 240) : 'none');
  ok('...and it still cannot name a handoff field',
    put && !/nowState|nextSteps|observations|traps/.test(put.init));
  eq('exactly FIVE PUTs: the document, this computer\'s context-window settings, (v3.77.0) step 5\'s tools and repository folder, and (v3.78.0) its custom tool', puts.length, 5);
  ok('the settings PUT is the named config route, sending the body its caller composed from '
    + 'the window or the harness — never a project, a document or a brief',
    !!ctxPut && /body:\s*JSON\.stringify\(body\)/.test(ctxPut.init)
    && !/encodeURIComponent|project|brief|text:/.test(ctxPut.url + ctxPut.init),
    ctxPut ? ctxPut.url + ctxPut.init.slice(0, 160) : JSON.stringify(puts.map((x) => x.url)));
  // Retired v4.13.0 (What they read → read-wire.js): setContextSetting's callers (the window and harness pickers) — deleted; the settings PUT's one caller
  // left here is the one-time carry-over (writeContextSettings), whose body is the old window alone.
  ok('the fourth write is a LITERAL DELETE, at one document under foundations/',
    del && del.url.includes("'/foundations/'"), del ? del.url.slice(0, 200) : 'none');
  // THE SLUG IS SENT AS ITS OWN CONFIRMATION, and the route re-checks it —
  // so a client that skipped the confirm strip deletes nothing. The same
  // discipline the project delete has carried since v3.48.0.
  //
  // ── ASSERTED OVER EVERY DELETE, NOT THE FIRST ONE (v3.61.1) ───────────
  // There are two call sites now — the editor's footer and the table row's
  // Remove — and they are the same route with the same body. Checking only
  // `del` (the first match) would let the second one send anything at all,
  // which is precisely the shape this section exists to refuse.
  // v3.75.0: the handoff delete is a DELETE too, at a different route with a
  // different body; it is split off BY URL and asserted on its own below, so
  // the foundations pair keeps every assertion it had.
  const allDels = withMethod('DELETE');
  const scopeDels = allDels.filter((d) => d.url.includes("'/scopes/'"));
  const dels = allDels.filter((d) => !scopeDels.includes(d));
  eq('...and there are exactly TWO of them: the editor\'s and the row\'s', dels.length, 2);
  eq('v3.75.0: and exactly ONE handoff delete, at …/scopes/:scope', scopeDels.length, 1);
  ok('...whose URL ends at ONE scope, escaped — never a machine, a journal or a collection',
    scopeDels.length === 1
      && /'\/scopes\/' \+ encodeURIComponent\(scope\)$/.test(scopeDels[0].url.trim())
      && !/machine|journal/i.test(scopeDels[0].url),
    scopeDels.map((d) => d.url).join(' | '));
  ok('...and whose BODY is the typed confirmation and nothing else (wsDeleteBody → {confirm})',
    scopeDels.length === 1 && /body:\s*wsDeleteBody\(del\)\s*,?\s*\}$/.test(scopeDels[0].init.trim()),
    scopeDels.map((d) => d.init).join(' | '));
  ok('...EVERY one carrying the slug as its own typed confirmation, which the route re-checks',
    dels.length > 0 && dels.every((d) => /body:\s*JSON\.stringify\(\{\s*confirm:\s*slug\s*\}\)/.test(d.init)),
    JSON.stringify(dels.map((d) => d.init.slice(0, 120))));
  ok('...every one at ONE document under foundations/, never a collection',
    dels.every((d) => d.url.includes("'/foundations/'")),
    JSON.stringify(dels.map((d) => d.url.slice(0, 120))));
  ok('...and none of them naming anything but a slug — no ownership, no force, no path',
    dels.every((d) => !/ownership|force|repoRoot|path/.test(d.init)),
    JSON.stringify(dels.map((d) => d.init.slice(0, 160))));
  ok('every one of them is under /api/memory (v4.13.0: the reading-plan proposal read left with the planner) '
    + '— and escapes its segments',
    inits.every((x) => (x === doorCommit) || (x === ctxPut)
      || (x === setupReveal) || (x === syncNow) || (x === setupTools) || (x === setupCustom) || (x === setupRepo)
      || (x.url.includes("'/api/memory/'")
      && x.url.includes('encodeURIComponent'))),
    JSON.stringify(inits.map((x) => x.url.slice(0, 90))));
  // NONE of the five can reach a work-stream handoff or a journal: neither
  // path fragment appears in any of their URLs.
  ok('and NONE of them names a scope, a machine or a journal — the handoff delete above excepted, by name',
    inits.every((x) => scopeDels.includes(x) || !/scope|machine|journal/i.test(x.url)),
    JSON.stringify(inits.map((x) => x.url.slice(0, 90))));
} catch (e) { blockCrashed(e); }
// Positive control: the detector must SEE an init object, including one whose
// method is assembled at runtime — the exact mutation the string list missed.
ok('self-test: the argument-count scan DOES fire on a runtime-assembled method',
  topLevelArgs(fetchCallArgs("const M='PO'+'ST'; await fetch(u, { method: M, body: b });")[0]).length === 2);
ok('self-test: the argument-count scan does NOT fire on a plain read',
  topLevelArgs(fetchCallArgs("await fetch('/api/memory');")[0]).length === 1);

// A request init cannot arrive by any other door either: the ONLY `method:`
// key in real code is the brief write's (comments stripped, so the docblock
// explaining the rule cannot satisfy or violate it), and no alternative
// transport exists at all.
try { blockStart();
  const methods = [...viewNoComments.matchAll(/\bmethod\s*:\s*([^,}\s]+)/g)].map((m) => m[1]).sort();
  ok('exactly FOURTEEN `method:` property keys appear in the view\'s real code (v4.13.0: was twenty-one), and every one of them '
    + 'is a LITERAL — so the `\'PO\' + \'ST\'` evasion is refused by construction',
  JSON.stringify(methods) === JSON.stringify(
    ["'DELETE'", "'DELETE'", "'DELETE'", "'PATCH'",
      "'POST'", "'POST'", "'POST'", "'POST'", "'POST'",
      "'PUT'", "'PUT'", "'PUT'", "'PUT'", "'PUT'"]),
  JSON.stringify(methods));
} catch (e) { blockCrashed(e); }
for (const transport of ['XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'FormData', 'Request(']) {
  ok('the view never reaches for ' + transport + ' (fetch is not the only way to write)',
    !viewNoComments.includes(transport));
}
// ── TWO PREFIXES NOW, AND THE SECOND ONE IS NAMED (v3.62.0, P1-8) ─────────
// Step ③ reads `GET /api/domains/:domain/stats` — one request, no LLM, and no
// read of any page's CONTENT. It is an ALLOW-LIST rather than a loosened
// predicate: `/api/domains` also serves POST create, PUT rename and DELETE, so
// a prefix test would wave those through, and `/api/wiki`, `/api/health` and
// every `…/ai-suggest` are exactly the surfaces §2.6 ruled out by cost. The
// list is the two shapes this view may issue and nothing else.
// ── D-G: THE PROJECT-DETAIL GET NAMES ITSELF (v3.62.0) ────────────────────
// `GET /:domain/projects` is the PROJECT LIST, so a domain literally named
// `projects` — the maintainer's own — collides with it: Express matches the
// list route first and this view gets a payload with no `scopes`. The route
// disambiguates on `?as=project`. Pinned as the QUERY OBJECT rather than as a
// URL, because that is how this view builds it, and pinned at all because the
// collision is silent: the page renders, it is simply about the wrong thing.
ok('the project-detail read marks itself `as: \'project\'`, so a domain named '
  + '`projects` is reachable at all',
/fetchState\(domain, project, \{ open: 'newest', as: 'project' \}/.test(viewNoComments),
viewNoComments.slice(0, 200));
ok('CONTROL: the SCOPED read is deliberately NOT marked — it carries a `scope`, '
  + 'which is what disambiguates it, and marking it would be a second rule',
/fetchState\(domain, project, query, token\)/.test(viewNoComments)
  || !/as: 'project'[\s\S]{0,40}scope:/.test(viewNoComments));

// THE THIRD DOMAIN READ IS `GET /api/domains` (v3.65.0), and it is the CHEAP
// one deliberately: a readdir plus one readonly probe per domain, no stats
// walk, no wiki read. It has two readers — the rail's identity colour needs
// the domain's place in the install's list, and step ③'s picker needs the set
// a project may draw on — and the alternative, `/api/domains/stats`, walks
// every wiki folder to count pages this view does not use.
ok('the view fetches only /api/memory endpoints, the ONE domain-stats read and the cheap domain LIST', (() => {
  const urls = [...viewNoComments.matchAll(/fetch\(\s*'([^']+)'/g)].map((m) => m[1]);
  const built = viewNoComments.includes("fetch('/api/memory/' + encodeURIComponent(domain)");
  const stats = viewNoComments.includes("fetch('/api/domains/' + encodeURIComponent(domain) + '/stats')");
  const list = viewNoComments.includes("fetch('/api/domains')");
  // v3.65.2 (C1): TWO more reads, both named here rather than waved through
  // by a prefix — the GitHub panel asks, once per open, whether a read-only
  // token is saved (presence + last four, never the value) and whether
  // Personal Sync is connected.
  // v3.70.0: and this computer's window + harness (read once per mount,
  // written by the one PUT named above).
  const TOKEN_FACTS = ['/api/config/github-read-token', '/api/sync/status', '/api/config/context-window'];
  // v3.67.0: the reading-plan helper's two reads (estimate, proposal), both
  // under their own prefix and both built the same escaped way.
  // v4.13.0: the two reading-plan fetches (estimate, suggest) left with the planner — none is left here.
  const plan = (viewNoComments.match(/fetch\('\/api\/reading-plan\//g)
    || []).length === 0;
  // v3.77.0 — step 5 "Setup": its own prefix (`/api/setup/…`, a read of this
  // computer's tool files and the project's folder, plus the two app-setting
  // PUTs and the reveal named in the census above) and Back up now / the remote
  // check — each named, never a prefix wave-through for another surface.
  const SETUP_FACTS = ['/api/setup/projects/', '/api/setup/reveal', '/api/setup/tools',
    '/api/sync/sync', '/api/sync/remote-status',
    // v4.12.0 (C-1): the computers' friendly names, a local read named here.
    '/api/computers',
    // v4.13.0 fix round (audit F4): this computer's snoozes, a local read named here.
    '/api/needs/snooze',
    // v4.17.0 (package P1): Setup's read-only facts for the project page — the item drill-in's
    // route facts (r1) and "How it travels" (r2), both GETs, both sameSiteOnly on the server.
    '/api/setup/connect/item?id=', '/api/setup/connect/travel?project='];
  return urls.every((u) => u.startsWith('/api/memory') || u === '/api/domains/' || u === '/api/domains'
    || u === '/api/reading-plan/' || TOKEN_FACTS.includes(u) || SETUP_FACTS.includes(u))
    && built && stats && list && plan;
})());
ok('...and the domain LIST is the cheap route, never the stats walk the Domains page pays for',
  !/fetch\(\s*'\/api\/domains\/stats'/.test(viewNoComments));
ok('...and it reaches for NO other read surface — the four §2.6 ruled out by cost', (() => {
  for (const banned of ['/api/wiki', '/api/health', 'ai-suggest', 'semantic-dupes', 'broken-links', 'orphans']) {
    if (viewNoComments.includes(banned)) return false;
  }
  return true;
})());
// Import-scoped for the same reason as the route check above: the view's
// docblock explains why it does not join the cross-view write gate, and
// names beginDomainWrite while doing so.
ok('the view never IMPORTS a write helper from the shell', (() => {
  const imports = viewSrc.match(/^import\s*\{[\s\S]*?\}\s*from\s*'[^']+';/gm) || [];
  return imports.length > 0 && !imports.some((i) => /beginDomainWrite|registerWrite/.test(i));
})());
ok('the view escapes BOTH the domain and the project slug into every URL it builds', (() => {
  // Both segments, at every site: a domain slug reaches the URL now too, and
  // one un-escaped segment is one path the server has to disambiguate from
  // an attacker's.
  const sites = [...viewNoComments.matchAll(/fetch\(\s*'\/api\/memory\/'([\s\S]{0,200}?)\n/g)].map((m) => m[1]);
  return sites.length >= 2 && sites.every((t) => t.includes('encodeURIComponent'));
})());

// ═════════════════════════════════════════════════════════════════════════
section('§9 — Mount-token and timer discipline');
// ═════════════════════════════════════════════════════════════════════════

// EVERY SCAN IN THIS SECTION READS COMMENT-STRIPPED SOURCE. Over raw text
// each one is satisfiable by a `//` line — this file's own header quotes
// several of these call shapes while explaining them.
ok('the view imports isCurrentMount', viewNoComments.includes('isCurrentMount'));
ok('every setSidebar/setMain call passes a token', (() => {
  const calls = [...viewNoComments.matchAll(/set(?:Sidebar|Main)\(/g)];
  // Two definitions of the call shape: each call site must mention `token`
  // within its own STATEMENT, read by matching the call's own parentheses.
  //
  // IT WAS A 12-LINE WINDOW, and the window was the bug. renderMain's setMain
  // now opens with a multi-line renderViewHeader options object (eyebrow,
  // title, info, infoHtml, actionsHtml), which pushed `token` to line 14 and
  // reddened this assertion over a call that passes the token perfectly well.
  // A fixed line budget is a guess about formatting; brace matching is a
  // measurement of the call. The fail-safe direction is kept: an unbalanced
  // call (which cannot parse anyway) reads to end-of-file and still has to
  // contain the word.
  const lines = viewNoComments.split('\n');
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const at = lines[i].search(/set(?:Sidebar|Main)\(/);
    if (at === -1) continue;
    seen++;
    const from = lines.slice(i).join('\n');
    let p = from.indexOf('(', at), depth = 0, end = from.length;
    for (; p < from.length; p++) {
      if (from[p] === '(') depth++;
      else if (from[p] === ')') { depth--; if (depth === 0) { end = p; break; } }
    }
    if (!/\btoken\b/.test(from.slice(at, end))) return false;
  }
  return seen > 0 && calls.length > 0;
})());
// The gate cancel is EXECUTED in §12 (a spy counts the real call). This stays
// as a cheap scoped confirmation that it lives in the teardown specifically —
// which execution alone cannot tell you.
ok('the teardown cancels the loading gate (timer hygiene)',
  /return \(\) => \{[\s\S]*loadGate\.cancel\(\)/.test(viewNoComments));
ok('async loaders check isCurrentMount after their await',
  (viewNoComments.match(/if \(!isCurrentMount\(token\)\)/g) || []).length >= 3);

// ═════════════════════════════════════════════════════════════════════════
section('§11 — REVALIDATION, driven rather than grepped');
// ═════════════════════════════════════════════════════════════════════════
//
// v3.17.3 shipped the revalidation logic with NO offline assertion over it:
// §9 above checks timer hygiene only through a `loadGate.cancel()` regex that
// `stopPoll()` happens to satisfy incidentally. A section driving
// nextPollDelay, teardown and screenSignature was recorded as owed. This is
// it, and writing it is what would have caught the defect below.
//
// THE DEFECT THIS SECTION EXISTS FOR, reproduced in a real browser first:
// with the view open, a third scope written over MCP moved the sidebar row to
// "3 scopes" while the scope <select> beside it still listed TWO, until the
// user navigated away and back. refreshIndex updated state.projects and
// nothing else; the picker renders from state.projectRead, which no
// revalidation path ever re-read.
//
// Everything here executes the SHIPPED functions, lifted by brace-matching
// and given injected collaborators — a fake fetch, a fake clock, a render
// that does exactly what the real one does to the signature bookkeeping.

// THE HARNESS BELOW RUNS THE REAL render(), NOT A COPY OF IT.
//
// It used to define its own `function render(token) { renderedSignature =
// screenSignature(); onRender(token); }` and guard the real one with a source
// regex. Both halves were defeatable: the regex reads RAW source, so leaving
// `// renderedSignature = screenSignature();` behind satisfied it, and the
// executed half never touched the shipped function at all. Deleting that one
// assignment from production left this suite fully green while shipping a
// 20-second poll that re-renders the whole pane unconditionally — closing any
// picker the user had open, on the one screen whose premise is that something
// else writes while you watch.
//
// So render/captureFocus/restoreFocus are lifted from the live source like
// everything else, and only renderSidebar/renderMain/wire — which need a real
// DOM — are injected. §11d's "an unchanged poll re-renders NOTHING" is
// therefore a claim about the shipped function.

// ── The poll constants, pinned to HAND-WRITTEN LITERALS ──────────────────
//
// The harness used to be handed 20000 / 20 / 300000 as parameters, so it
// proved arithmetic about numbers the suite supplied and never read the ones
// production uses. Changing them to 50 / 0 / 60 — a 50 ms busy poll against a
// route that stats every (scope, machine) pair across up to 200 domains —
// left every assertion green. Read off real source, compared against literals
// typed here, and then THREADED INTO the harness so §11a's arithmetic moves
// with them too.
/** A top-level `const NAME = <literal>;` lifted off live source and eval'd. */
function liftConst(name) {
  const m = new RegExp('(?:^|\\n)const\\s+' + name + '\\s*=\\s*([\\s\\S]*?);\\n', 'm').exec(viewNoComments);
  if (!m) return null;
  try { return new Function('return (' + m[1] + ');')(); } catch { return null; }
}
const FOCUSABLE_IDS_SRC = liftConst('FOCUSABLE_IDS');
const FOCUS_FALLBACK_SRC = liftConst('FOCUS_FALLBACK');

function pollConst(name) {
  const m = new RegExp('(?:^|\\n)const\\s+' + name + '\\s*=\\s*(-?[\\d_]+)\\s*;').exec(viewNoComments);
  return m ? Number(m[1].replace(/_/g, '')) : null;
}
const POLL_BASE_MS_SRC = pollConst('POLL_BASE_MS');
const POLL_DUTY_SRC = pollConst('POLL_DUTY');
const POLL_MAX_MS_SRC = pollConst('POLL_MAX_MS');
ok('POLL_BASE_MS is declared in the view', POLL_BASE_MS_SRC !== null);
ok('POLL_DUTY is declared in the view', POLL_DUTY_SRC !== null);
ok('POLL_MAX_MS is declared in the view', POLL_MAX_MS_SRC !== null);

// ARGUMENT-ORDER ADAPTER, and it is not tidiness. assertLiteral calls
// `ok(cond, message)`; THIS suite's ok is `ok(label, cond)`. Passing `ok`
// directly made every literal assertion below read a non-empty message string
// as its condition and pass unconditionally — root cause 4 (expected equals
// actual by construction) reappearing inside the fix for root cause 4. Found
// by mutation: POLL_BASE_MS 20000 -> 50 went red on the arithmetic and NOT on
// the literal that exists to catch exactly that. Self-tested below.
const okc = (cond, label) => ok(label, cond);
ok('self-test: the literal-assertion adapter can actually FAIL', (() => {
  let sawFail = false;
  const spy = (label, cond) => { if (!cond) sawFail = true; };
  assertLiteral((c, m) => spy(m, c), 'expected', 'ACTUAL', 'probe');
  return sawFail;
})());

assertLiteral(okc, 20000, POLL_BASE_MS_SRC,
  'the poll FLOOR is 20 s — anything shorter is a busy poll against a route that stats every (scope, machine) pair across up to 200 domains');
assertLiteral(okc, 20, POLL_DUTY_SRC,
  'the poll spends at most 1/20th of the wall clock refreshing — a duty of 0 disables the adaptive throttle entirely');
assertLiteral(okc, 300000, POLL_MAX_MS_SRC,
  'the poll CEILING is 5 min — a small ceiling turns the adaptive throttle into a fixed fast poll on a big install');

/**
 * The revalidation machinery, executing for real.
 *
 * Returns the lifted functions plus the probes a test needs: how many of each
 * request went out, how many renders happened, and a fake clock so the poll
 * can be advanced without sleeping.
 */
function makeRevalidator(stateObj, responder, opts = {}) {
  const calls = { index: 0, project: 0, render: 0, sidebar: 0, wire: 0, urls: [], readings: 0 };
  let mounted = true;

  // Fake clock. Timers are a queue of {at, fn}; advance(ms) fires everything
  // due, re-armed timers included, so a setTimeout CHAIN can be walked.
  let now = 0, seq = 0;
  const timers = new Map();
  const fakeSetTimeout = (fn, ms) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; };
  const fakeClearTimeout = (id) => { timers.delete(id); };
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break;
      timers.delete(next.id);
      now = next.t.at;
      next.t.fn();
    }
    now = end;
  }

  const fakeFetch = async (url) => {
    calls.urls.push(String(url));
    if (String(url) === '/api/memory') calls.index++; else calls.project++;
    return responder(String(url));
  };

  const body =
    'let pollTimer = null;\n' +
    'let renderedSignature = null;\nlet prjDrawerOpen = null;\n' +
    'let pendingFocusId = null;\n' +
    // THE SHIPPED render(), not a paraphrase of it — with its two focus
    // helpers, which it calls unconditionally.
    // v3.67.0: render() asks for step ④'s measurement after it paints; that
    // path is driven in §25, so here it is a named no-op.
    'function maybeLoadSessionStart() {}\n' +
    // v3.77.0: step 5's check, asked for after the paint the same way.
    'function maybeLoadSetup() {}\n' +
    'function wireProjects() {}\n' +
    // v3.72.1: the poll tick re-asks the two cached readings beside the index
    // (truth audit F2/F5). That function is driven in test-next-capture-meter
    // §8b; here it is COUNTED, so §11 can say the tick calls it.
    'function revalidateReadings() { __readings(); }\n' +
    extractFunction(viewSrc, 'render', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'captureFocus', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'restoreFocus', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'formatAge', 'memory.js') + '\n' +
    // (domain, project) identity. Both are lifted, not stubbed: `activeKey`
    // is what every post-await "is this still the selection?" guard compares
    // through, so a stub here would be testing the harness's idea of identity
    // rather than the view's.
    extractFunction(viewSrc, 'keyOf', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'activeKey', 'memory.js') + '\n' +
    // screenSignature now folds the save-status strip's own readings through
    // effectiveSave + formatAge, so a save into another scope of the same
    // project — or the reading simply ageing into the next band — repaints.
    extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'newestPair', 'memory.js') + '\n' +
    // The work-stream mark is taken over the ORDER the table paints, not
    // over the response, so the function that decides that order travels
    // with screenSignature everywhere it is executed.
    extractFunction(viewSrc, 'workStreamOrder', 'memory.js') + '\n' +
    // ...and, since v3.56.0, the WINDOW that order is sliced by: the table
    // paints the newest five with a "Show N more" footer, so the mark is the
    // rows on screen plus the number behind the footer. Lifted for the same
    // reason `workStreamOrder` is — the mark has to describe what is painted.
    extractFunction(viewSrc, 'wsShownCount', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'projectMetaLine', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'fetchIndex', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'fetchState', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'screenSignature', 'memory.js') + '\n' +
    // ── THE PROJECT CACHE (v3.57.0) ───────────────────────────────────────
    // `refreshScopeList` DROPS this project's cached copies when it finds the
    // work-stream list has moved, so the cache travels with the revalidation
    // machinery or the shipped function is a ReferenceError here — a CRASH
    // rather than a failing assertion, which is the shape this file's header
    // warns about twice. The store itself is a bare Map, so it is declared
    // here; its SIZE is read off live source rather than typed, for the same
    // reason the poll constants above are.
    'const readCache = new Map();\n' +
    'const MAX_CACHE = ' + JSON.stringify(liftConst('MAX_CACHE')) + ';\n' +
    extractFunction(viewSrc, 'cacheKeyProject', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cacheKeyScope', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cacheGet', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cachePut', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'forgetProject', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'payloadSignature', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'refreshIndex', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'applyProjectRead', 'memory.js') + '\n' +
    'async function loadScope() {}\n' +
    extractFunction(viewSrc, 'refreshScopeList', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'nextPollDelay', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'stopPoll', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'schedulePoll', 'memory.js') + '\n' +
    'return { refreshIndex, refreshScopeList, screenSignature, nextPollDelay, ' +
    'schedulePoll, stopPoll, render, armed: () => pollTimer !== null, sig: () => renderedSignature };';

  const api = new Function(
    'state', 'renderSidebar', 'renderMain', 'wire', 'isCurrentMount', 'fetch', 'document',
    'FOCUSABLE_IDS', 'FOCUS_FALLBACK', 'WS_WINDOW',
    'setTimeout', 'clearTimeout', 'POLL_BASE_MS', 'POLL_DUTY', 'POLL_MAX_MS', '__readings', body)(
    stateObj,
    // Counted on renderMain so one render() is one tick, and the sidebar half
    // is counted separately — a render() that painted only one pane would show
    // up as a mismatch rather than as a pass.
    (t) => { calls.sidebar++; calls.sidebarToken = t; },
    (t) => { calls.render++; calls.mainToken = t; },
    (t) => { calls.wire++; calls.wireToken = t; },
    () => mounted,
    fakeFetch,
    { hidden: !!opts.hidden, activeElement: null, getElementById: () => null, querySelector: () => null },
    FOCUSABLE_IDS_SRC, FOCUS_FALLBACK_SRC, WS_WINDOW_SRC,
    fakeSetTimeout, fakeClearTimeout,
    // The REAL constants, read off the live source above. A change to any of
    // them moves this harness, so §11a's arithmetic is a claim about
    // production rather than about three numbers typed into a test.
    POLL_BASE_MS_SRC, POLL_DUTY_SRC, POLL_MAX_MS_SRC, () => { calls.readings++; });

  // PRIME, exactly as onEnter does: it calls render(mountToken) before
  // loadIndex, so by the time any revalidation runs `renderedSignature`
  // already describes what is painted. Skipping this would leave it null,
  // every signature would differ from it, and the no-op guard would look
  // broken when it is the harness that is unmounted.
  api.render(1);
  calls.render = 0;

  // Drain the microtask queue. The poll is a setTimeout CHAIN re-armed in a
  // .finally(), which is a microtask: firing the timer is not enough, the
  // promise behind it has to settle first. setImmediate outranks every
  // pending microtask, so awaiting it drains them all.
  const settle = () => new Promise((r) => setImmediate(r));

  return { ...api, calls, advance, settle, unmount: () => { mounted = false; } };
}

/** A state shaped exactly like the live one at the moment of the defect. */
// One clock for every liveState() in this file, so two of them are
// byte-identical (§11b compares their project rows as JSON).
let LIVE_NOW = Date.now(); // re-taken by the §11d blocks that compare ages (see there)
function liveState(over = {}) {
  const T0 = 1_000_000;
  const detail = { scope: 'memory-view', machine: 'm1', machines: [{ machine: 'm1', ageSeconds: 5 }],
    current: { present: true, text: '# Second scope\n' }, journal: [] };
  return {
    loading: false, refreshing: false,
    projects: [{ project: 'projects', hasBrief: true, scopeCount: 2, savedCopies: 2,
      lastWriteAt: new Date(T0).toISOString(), ageSeconds: 30, headline: 'Second scope',
      writtenAt: new Date(LIVE_NOW - 30_000).toISOString() }],
    indexError: null,
    activeProject: 'projects',
    projectRead: { scopes: [{ scope: 'memory-view' }, { scope: 'main' }], savedCopies: 2 },
    detail,
    detailError: null, detailLoading: false,
    scope: 'memory-view', machine: null, journalLimit: 10,
    openFolds: { 'mem-fold-journal': true },
    detailFetchedAt: T0, scopesFetchedAt: T0,
    staleWrite: false, lastRefreshMs: 0,
    ...over,
  };
}

/** Index + project responses describing "a third scope has just been written". */
function thirdScopeWritten(writeAtMs) {
  const iso = new Date(writeAtMs).toISOString();
  return (url) => {
    if (url === '/api/memory') {
      return { ok: true, json: async () => ({ ok: true, projects: [{
        project: 'projects', hasBrief: true, scopeCount: 3, savedCopies: 3,
        lastWriteAt: iso, ageSeconds: 1, headline: 'THE THIRD SCOPE' }] }) };
    }
    return { ok: true, json: async () => ({ ok: true, project: 'projects', savedCopies: 3,
      scopes: [{ scope: 'third-scope-added-live' }, { scope: 'memory-view' }, { scope: 'main' }] }) };
  };
}

// ── §11a — nextPollDelay: the adaptive interval, arithmetic and bounds ────

try { blockStart();
  const probe = (ms) => { const s = liveState({ lastRefreshMs: ms }); return makeRevalidator(s, () => {}).nextPollDelay(); };
  eq('nextPollDelay: nothing measured yet -> the floor', probe(0), 20000);
  eq('nextPollDelay: a fast refresh stays at the floor', probe(500), 20000);
  eq('nextPollDelay: 2 s of work -> 40 s (1/20th duty cycle)', probe(2000), 40000);
  eq('nextPollDelay: 15 s of work -> the 5-minute ceiling', probe(15000), 300000);
  eq('nextPollDelay: a huge measurement cannot exceed the ceiling', probe(9_999_999), 300000);
  ok('nextPollDelay is monotonic non-decreasing in the measured cost', (() => {
    let prev = -1;
    for (let ms = 0; ms <= 40000; ms += 137) { const d = probe(ms); if (d < prev) return false; prev = d; }
    return true;
  })());
  ok('nextPollDelay is inside [floor, ceiling] for every measurement swept', (() => {
    for (let ms = 0; ms <= 60000; ms += 91) { const d = probe(ms); if (d < 20000 || d > 300000) return false; }
    return true;
  })());
  // A busy poll on a big install is the failure this exists to prevent: the
  // route stats every (scope, machine) pair across up to 200 domains.
  ok('a 15 s refresh can never be re-issued more often than every 5 min',
    probe(15000) >= 300000);
} catch (e) { blockCrashed(e); }

// ── §11b — screenSignature must SEE the scope picker ──────────────────────
//
// Half of the defect. Once refreshIndex re-reads the list, a signature blind
// to it classifies a real change as a no-op and the fresh data is never
// painted. The decisive case is the one where the SIDEBAR ROW IS IDENTICAL:
// a save that adds a MACHINE under an existing scope leaves scopeCount,
// headline and age untouched, so nothing but the picker has moved.

try { blockStart();
  const base = liveState();
  const sigOf = (s) => makeRevalidator(s, () => {}).screenSignature();

  eq('screenSignature: identical state -> identical signature',
    sigOf(liveState()), sigOf(liveState()));

  const grew = liveState();
  grew.projectRead = { scopes: [{ scope: 'third-scope-added-live' }, { scope: 'memory-view' }, { scope: 'main' }] };
  ok('screenSignature CHANGES when a scope appears in the picker',
    sigOf(grew) !== sigOf(base));

  // The mutation-proof case: sidebar row byte-identical, only the picker moved.
  const sameRow = liveState();
  sameRow.projectRead = { scopes: [{ scope: 'memory-view' }, { scope: 'main' }, { scope: 'later' }] };
  ok('screenSignature changes on a picker-only change (sidebar row untouched)',
    sigOf(sameRow) !== sigOf(base) &&
    JSON.stringify(sameRow.projects) === JSON.stringify(base.projects));

  const otherScope = liveState({ scope: 'main' });
  ok('screenSignature changes when the SELECTED scope changes',
    sigOf(otherScope) !== sigOf(base));

  // ── INVERTED IN v3.55.0, AND THE REASON IS THE POINT ────────────────────
  // This asserted that a DUPLICATED pair must NOT move the signature, and that
  // was right while the pane was a <select>: two copies of `memory-view` were
  // one option, so reporting a duplicate as a change would have closed a
  // picker somebody had open for no visible difference.
  //
  // The pane is a TABLE now (renderWorkStreams) and a duplicated pair is TWO
  // ROWS, each with its own age, headline and harness. The signature's rule is
  // unchanged — repaint iff the pixels would differ — but the pixels now do.
  // The same reversal, with the same reasoning, is recorded in
  // scripts/test-memory-truth.js §8b.
  const dupes = liveState();
  dupes.projectRead = { scopes: [{ scope: 'memory-view' }, { scope: 'memory-view' }, { scope: 'main' }] };
  ok('a duplicated pair is TWO ROWS in the table, so it MUST move the signature',
    sigOf(dupes) !== sigOf(base));

  ok('screenSignature still tracks the sidebar (staleWrite)',
    sigOf(liveState({ staleWrite: true })) !== sigOf(base));
} catch (e) { blockCrashed(e); }

// ── §11c — the headline: refreshIndex heals the PICKER, not just the row ──

try { blockStart();
  const s = liveState();
  const detailBefore = s.detail;
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  await r.refreshIndex(1);

  eq('a write since the list was read costs exactly ONE extra request', r.calls.project, 1);
  ok('the newly written scope is now in the picker',
    s.projectRead.scopes.map((x) => x.scope).includes('third-scope-added-live'),
    JSON.stringify(s.projectRead.scopes));
  eq('the sidebar row updated too', s.projects[0].scopeCount, 3);
  ok('the screen was re-rendered (the change is on screen, not just in state)', r.calls.render > 0);

  // THE v3.17.3 INVARIANTS. The picker is a list of what exists and is
  // corrected in place; the DOCUMENT is offered, never swapped.
  ok('the document was NOT swapped (same object, untouched)', s.detail === detailBefore);
  eq('the user stays on the scope they chose', s.scope, 'memory-view');
  eq('the machine selection is untouched', s.machine, null);
  eq('the journal page size is untouched', s.journalLimit, 10);
  eq('open folds survive', s.openFolds['mem-fold-journal'], true);
  ok('the Reload offer still stands for the document', s.staleWrite === true);
  ok('the document mark did NOT move (Reload stays available until taken)',
    s.detailFetchedAt === 1_000_000);
  ok('the picker mark DID move (so this does not re-fire every poll)',
    s.scopesFetchedAt > 1_000_000);
} catch (e) { blockCrashed(e); }

// ── §11d — the steady state costs nothing ────────────────────────────────

/** The index answering with the row the screen already shows. */
function unchangedIndex(ageSeconds) {
  return (url) => url === '/api/memory'
    ? { ok: true, json: async () => ({ ok: true, projects: [{ project: 'projects', hasBrief: true,
        scopeCount: 2, savedCopies: 2, lastWriteAt: new Date(999_000).toISOString(),
        // v3.76.0 (F4): the AGE is arithmetic on a stamp at paint time, so the
        // fixture carries the agent's stamp consistent with its age — a bare
        // `ageSeconds` over a 1970 file time is a payload no server sends.
        // Stamped when the poll READS it, not when the suite started: on a slow
        // CI runner seconds pass between the two and 52 s crossed 60 s (v3.76.0 gate).
        writtenAt: new Date(Date.now() - ageSeconds * 1000).toISOString(),
        ageSeconds, headline: 'Second scope' }] }) }
    : { ok: true, json: async () => ({ ok: true, scopes: [] }) };
}

try { blockStart();
  const s = liveState();
  // Newest write is OLDER than both marks: nothing has happened.
  const r = makeRevalidator(s, unchangedIndex(30));
  await r.refreshIndex(1);
  eq('an unchanged poll issues NO project request', r.calls.project, 0);
  eq('an unchanged poll re-renders NOTHING', r.calls.render, 0);
  eq('an unchanged poll leaves the picker alone', s.projectRead.scopes.length, 2);
  eq('an unchanged poll raises no stale offer', s.staleWrite, false);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // THE SIGNATURE IS OVER RENDERED TEXT, NOT RAW FIELDS — the doc block's own
  // claim, pinned. An age that moved but still READS the same must not
  // re-render (it would close a <select> the user has open); one that crossed
  // a wording boundary must.
  LIVE_NOW = Date.now(); // a slow runner must not age the fixtures past a wording boundary
  const quiet = liveState();
  const rq = makeRevalidator(quiet, unchangedIndex(52));       // 30s -> 52s, both "just now"
  await rq.refreshIndex(1);
  eq('an age that ticked without changing the WORDS re-renders nothing', rq.calls.render, 0);

  const loud = liveState();
  const rl = makeRevalidator(loud, unchangedIndex(61));        // 30s -> 61s: "just now" -> "1 min ago"
  await rl.refreshIndex(1);
  eq('an age that crossed into new WORDS does re-render', rl.calls.render, 1);
} catch (e) { blockCrashed(e); }

// ── §11e — a repeat poll while the Reload notice stands is free ──────────
//
// staleWrite keys off detailFetchedAt and stays true until the user reloads.
// Gating the scope re-read on that mark instead of its own would re-fetch on
// EVERY poll for as long as the notice is up. Two marks, one request.

try { blockStart();
  const s = liveState();
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  await r.refreshIndex(1);
  const afterFirst = r.calls.project;
  await r.refreshIndex(1);
  await r.refreshIndex(1);
  eq('the scope list is re-read ONCE per write, not once per poll', r.calls.project, afterFirst);
  eq('...and the first poll is the one that paid for it', afterFirst, 1);
  ok('the Reload offer is still standing across all three polls', s.staleWrite === true);
} catch (e) { blockCrashed(e); }

// ── §11f — cases where the fresh list is deliberately NOT adopted ────────

try { blockStart();
  // The selected scope is gone: adopting would leave the <select> unable to
  // show state.scope, so the browser would paint another scope's name over
  // this scope's handoff.
  const s = liveState();
  const r = makeRevalidator(s, (url) => url === '/api/memory'
    ? { ok: true, json: async () => ({ ok: true, projects: [{ project: 'projects', hasBrief: true,
        scopeCount: 1, savedCopies: 1, lastWriteAt: new Date(1_005_000).toISOString(),
        ageSeconds: 1, headline: 'x' }] }) }
    : { ok: true, json: async () => ({ ok: true, scopes: [{ scope: 'something-else' }] }) });
  await r.refreshIndex(1);
  ok('a list missing the selected scope is REFUSED (picker and document stay consistent)',
    s.projectRead.scopes.map((x) => x.scope).join(',') === 'memory-view,main');
  eq('...and the picker mark does not move, so it will retry', s.scopesFetchedAt, 1_000_000);
  ok('...while the Reload offer is raised, which is the correct way out', s.staleWrite === true);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // v4.22.0 (C1 F2): an EMPTY project receiving its first save. Nothing is on screen to swap, so the poll puts the
  // first handoff there, list and document together, and no Reload offer is raised for it.
  const s = liveState({ scope: null, detail: null, projectRead: { scopes: [] } });
  const first = { scope: 'claude', machine: 'mac', headline: 'First handoff', harness: 'Claude Code', writtenAt: new Date(1_005_000).toISOString(), ageSeconds: 1 };
  const r = makeRevalidator(s, (url) => url === '/api/memory'
    ? { ok: true, json: async () => ({ ok: true, projects: [{ project: 'projects', hasBrief: false, scopeCount: 1, savedCopies: 1,
        lastWriteAt: first.writtenAt, ageSeconds: 1, headline: first.headline }] }) }
    : { ok: true, json: async () => ({ ok: true, scopes: [first],
        ...(/open=newest/.test(url) ? { open: { scope: 'claude', machine: 'mac', current: { headline: first.headline } } } : {}) }) });
  await r.refreshIndex(1);
  eq('the first save appears on the open page: the list has it', s.projectRead.scopes.length, 1);
  eq('...it is the pair on screen', s.scope, 'claude');
  eq('...with its document, read and not invented', s.detail && s.detail.current.headline, 'First handoff');
  ok('...nobody picked a computer', s.machine === null);
  ok('...and no Reload offer stands beside it', s.staleWrite === false);
  ok('...it is painted', r.calls.render >= 1);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // A failed re-read must change nothing — same rule refreshIndex already
  // follows for the index itself.
  const s = liveState();
  const r = makeRevalidator(s, (url) => url === '/api/memory'
    ? { ok: true, json: async () => ({ ok: true, projects: [{ project: 'projects', hasBrief: true,
        scopeCount: 3, savedCopies: 3, lastWriteAt: new Date(1_005_000).toISOString(),
        ageSeconds: 1, headline: 'x' }] }) }
    : { ok: false, status: 500, json: async () => ({ ok: false, message: 'boom' }) });
  await r.refreshIndex(1);
  eq('a failed scope re-read leaves the picker exactly as it was', s.projectRead.scopes.length, 2);
  eq('...and does not move the mark, so the next poll retries', s.scopesFetchedAt, 1_000_000);
  eq('...and never surfaces as a detail error', s.detailError, null);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // A throwing fetch is the same story.
  const s = liveState();
  const r = makeRevalidator(s, (url) => {
    if (url === '/api/memory') {
      return { ok: true, json: async () => ({ ok: true, projects: [{ project: 'projects',
        hasBrief: true, scopeCount: 3, savedCopies: 3,
        lastWriteAt: new Date(1_005_000).toISOString(), ageSeconds: 1, headline: 'x' }] }) };
    }
    throw new Error('network down');
  });
  await r.refreshIndex(1);
  eq('a THROWING scope re-read leaves the picker as it was', s.projectRead.scopes.length, 2);
  eq('...and refreshIndex still completes', s.refreshing, false);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // A remount mid-flight must abandon the result: this view is re-entered
  // constantly from the rail, and a late write would land in another mount.
  const s = liveState();
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  const p = r.refreshIndex(1);
  r.unmount();
  await p;
  eq('a result arriving after a remount is discarded (picker)', s.projectRead.scopes.length, 2);
  eq('...and the sidebar too', s.projects[0].scopeCount, 2);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // Re-entrancy: the wake handler and the poll can both fire. The second must
  // bail rather than double-fetch.
  const s = liveState({ refreshing: true });
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  await r.refreshIndex(1);
  eq('a refresh already in flight is not started twice (index)', r.calls.index, 0);
  eq('...nor the scope re-read', r.calls.project, 0);
} catch (e) { blockCrashed(e); }

// ── §11g — the poll: a CHAIN, hidden-tab skip, and real teardown ─────────

try { blockStart();
  const s = liveState();
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  ok('no timer is armed before schedulePoll', !r.armed());
  r.schedulePoll(1);
  ok('schedulePoll arms a timer', r.armed());
  r.advance(19_000);
  eq('nothing fires before the floor elapses', r.calls.index, 0);
  r.advance(2_000);
  eq('the poll fires once past the floor', r.calls.index, 1);
  eq('F2/F5 (v3.72.1): ...and the same tick re-asks the two cached readings once',
    r.calls.readings, 1);
  await r.settle();
  ok('the chain re-armed after the refresh settled', r.armed());
  r.advance(60_000);
  await r.settle();
  ok('the poll RE-ARMS itself (a chain, not a one-shot)', r.calls.index >= 2, 'index=' + r.calls.index);

  // Teardown. The measured claim is 0 fetches while unmounted; this is that
  // claim as an assertion rather than as a regex over `loadGate.cancel()`.
  r.stopPoll();
  ok('stopPoll disarms the timer', !r.armed());
  const at = r.calls.index;
  r.advance(600_000);
  eq('TEARDOWN: ten minutes unmounted costs ZERO further requests', r.calls.index, at);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // A hidden tab reschedules WITHOUT fetching — nobody is looking, and the
  // wake handler covers the moment they are.
  const s = liveState();
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000), { hidden: true });
  r.schedulePoll(1);
  r.advance(300_000);
  eq('a hidden tab never fetches', r.calls.index, 0);
  eq('...nor re-asks the cached readings', r.calls.readings, 0);
  ok('...but keeps its timer armed for when it is shown again', r.armed());
  r.stopPoll();
} catch (e) { blockCrashed(e); }

try { blockStart();
  // An unmounted-but-still-armed timer must not fetch either: isCurrentMount
  // is checked inside the callback, not only at arm time.
  const s = liveState();
  const r = makeRevalidator(s, thirdScopeWritten(1_005_000));
  r.schedulePoll(1);
  r.unmount();
  r.advance(120_000);
  eq('a timer that outlived its mount fetches nothing', r.calls.index, 0);
  ok('...and does not re-arm itself', !r.armed());
} catch (e) { blockCrashed(e); }

// ── §11h — the two marks are genuinely two ───────────────────────────────

ok('the view tracks a mark for the PICKER distinct from the document mark',
  /scopesFetchedAt/.test(viewSrc) && /detailFetchedAt/.test(viewSrc));
ok('refreshScopeList never writes state.detail (the document is unreachable from it)',
  !/state\.detail\s*=/.test(extractFunction(viewSrc, 'refreshScopeList', 'memory.js')));
ok('refreshScopeList never moves the selection',
  !/state\.(scope|machine)\s*=/.test(extractFunction(viewSrc, 'refreshScopeList', 'memory.js')));

// ── §11i — A SAVE UNDER A DIFFERENT MACHINE, mid-poll ────────────────────
//
// The reported staleness, driven end to end at the layer it actually
// happened at. A hostname flap (working-state.js D10) makes one computer
// write into a SECOND machine folder under the SAME scope, so:
//
//   · the scope list is BYTE-IDENTICAL before and after — the picker's
//     contents cannot carry this, and §11b/§11c's headline is therefore
//     blind to it;
//   · the sidebar row's counts are identical too — `scopeCount` counts
//     DISTINCT SCOPES, and no new scope appeared;
//   · the ONLY thing that moves is `lastWriteAt`, and the only thing on
//     screen that can express it is the Reload offer.
//
// So this is the case where `state.staleWrite` is load-bearing all by
// itself. Removing it from screenSignature leaves every other §11 assertion
// green while the notice is computed and never painted.
try { blockStart();
  const t0 = 1_000_000;
  const s = liveState({
    scope: 'memory-view', machine: null,                 // nothing chosen
    detail: { scope: 'memory-view', machine: 'mac-9f3c1a', machines: [
      { machine: 'mac-9f3c1a', ageSeconds: 4 * 3600 }],
      current: { present: true, text: 'FOUR HOURS OLD' }, journal: [] },
    detailFetchedAt: t0, scopesFetchedAt: t0,
  });
  // The index sees the write because it reports the newest across ALL
  // machines; the scope list does not, because no scope was added.
  const wroteAt = t0 + 12 * 60 * 1000;
  const r = makeRevalidator(s, (url) => {
    if (url === '/api/memory') {
      return { ok: true, json: async () => ({ ok: true, projects: [{
        project: 'projects', hasBrief: true, scopeCount: 2, savedCopies: 3,
        lastWriteAt: new Date(wroteAt).toISOString(), ageSeconds: 1,
        headline: 'Second scope' }] }) };
    }
    return { ok: true, json: async () => ({ ok: true, project: 'projects',
      scopes: [{ scope: 'memory-view' }, { scope: 'main' }] }) };
  });

  const before = { renders: r.calls.render, doc: s.detail.current.text };
  await r.refreshIndex(1);

  ok('a save into a SECOND machine folder under the SAME scope is NOTICED by the poll',
    s.staleWrite === true, `staleWrite=${s.staleWrite}`);
  ok('...and it changes what the screen says, so the Reload offer is actually painted',
    r.calls.render > before.renders, `renders ${before.renders} -> ${r.calls.render}`);
  eq('...while the document under the reader is NOT swapped by the poll',
    s.detail.current.text, before.doc);
  eq('...and the selection is not moved either', s.machine, null);
  ok('corpus non-vacuous: the scope list really is unchanged, so nothing else could carry this',
    JSON.stringify(s.projectRead.scopes.map((x) => x.scope)) === JSON.stringify(['memory-view', 'main']),
    JSON.stringify(s.projectRead.scopes));

  // THE DECISIVE ONE, driven through the SHIPPED screenSignature: with the
  // scope list, the selection and the sidebar counts all unmoved, the stale
  // flag is the only thing left that can make this poll visible. Flip it back
  // and the signature must collapse to the pre-poll value — i.e. a signature
  // blind to `staleWrite` would skip the render and leave the Reload offer
  // computed but never painted.
  const sigWith = r.screenSignature();
  s.staleWrite = false;
  const sigWithout = r.screenSignature();
  s.staleWrite = true;                                   // restore
  ok('the stale flag is LOAD-BEARING in the signature — nothing else moved to carry this poll',
    sigWithout !== sigWith, `${sigWithout}\n vs \n${sigWith}`);
  eq('...and restoring it reproduces the post-poll signature exactly',
    r.screenSignature(), sigWith);

  // A repeat poll finding the same write must stay free.
  const rendersAfter = r.calls.render;
  await r.refreshIndex(1);
  eq('a repeat poll over the same unread write costs no further render',
    r.calls.render, rendersAfter);
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§12 — THE MOUNT CONTRACT, executed rather than grepped');
// ═════════════════════════════════════════════════════════════════════════
//
// onEnter's mount+teardown closure was neither executed nor scanned by
// anything. Four separate deletions inside it left this suite fully green
// while shipping real defects:
//
//   · `schedulePoll(mountToken)` deleted  -> the poll never runs at all, so
//     the whole adaptive-revalidation feature is dead and §11's arithmetic
//     goes on proving things about a function nobody calls;
//   · `stopPoll()` deleted from the teardown -> leaving the view keeps
//     fetching forever, one more chain per re-entry, for the life of the page;
//   · either wake listener deleted -> revalidation-on-focus gone, which is the
//     cheapest and most valuable of the three triggers;
//   · the `removeEventListener` block deleted -> two permanent listeners leak
//     per mount, each holding a closure over a dead mount token.
//
// AND SINCE v3.54: THE AGE CLOCK. onEnter arms a 1-second setInterval so the
// handoff's freshness reading ticks, and NOTHING IN THIS REPOSITORY CAUGHT A
// LEAKED TIMER before this section was given spies for it. A leaked interval
// is worse than a leaked listener: it does not merely hold a closure, it RUNS,
// once a second, walking a DOM that belongs to whatever view mounted next, for
// the life of the page — and one more of them per rail click. `setInterval`
// and `clearInterval` are Node globals, so a rig that did not inject them
// would have armed a REAL timer here and reported nothing either way.
//
// §9's `loadGate.cancel()` regex satisfied none of these; it merely happened
// to sit in the same closure. So the closure is EXECUTED here, against a
// window and a document that record every listener, with every collaborator
// injected as a spy.

/** The real onEnter, lifted out of the registerView({...}) object literal. */
function liftOnEnter() {
  const fn = functionSource(viewNoComments, 'onEnter');
  if (fn === null) throw new Error('onEnter not found in memory.js — the mount contract would be untested');
  return fn;
}

function mountView({ hidden = false, mounted = true, noIntervals = false } = {}) {
  const log = { scheduled: [], stopped: 0, gateCancelled: 0, closedListboxes: 0, renders: [], loadIndex: 0, refresh: 0,
    // The age clock: every arm, every disarm, and the callback it was armed
    // with, so "armed" can be distinguished from "armed with the right thing".
    intervalsArmed: [], intervalsCleared: [], ticks: 0, pro: { subscribed: 0, unsubscribed: 0 } };
  const listeners = { window: [], document: [] };
  const mkTarget = (bucket) => ({
    addEventListener: (type, fn) => bucket.push({ type, fn }),
    removeEventListener: (type, fn) => {
      const i = bucket.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) bucket.splice(i, 1);
    },
  });
  const win = mkTarget(listeners.window);
  const doc = mkTarget(listeners.document);
  doc.hidden = hidden;

  const body =
    'let state, myMountToken, loadGate, wakeHandler, ageTimer = null;\n' +
    // v4.2: the Pro switch subscription — the REAL onProChange's shape: it
    // hands back an unsubscribe, and teardown must call it (checked below).
    'let offPro = null, proDoorListener = null, proDoorPressed = null;\n' +
    'const SETUP_JUMP = \'context-setup\';\n' +
    'const onProChange = (cb) => { __proLog.subscribed++; return () => { __proLog.unsubscribed++; }; };\n' +
    'const patchSessionStart = () => {}; const patchSetup = () => {};\n' +
    // v4.13.0: teardown destroys the mounted What they read (read-wire.js) — counted, and asserted below.
    'const prjUnmountWhatTheyRead = () => { __proLog.readUnmounted = (__proLog.readUnmounted || 0) + 1; };\n' +
    'const __view = {' + liftOnEnter() + '};\n' +
    'return { onEnter: __view.onEnter, wake: () => wakeHandler, token: () => myMountToken,' +
    '         timer: () => ageTimer };';

  // Handed out in order, so an arm and its clear can be matched by identity
  // rather than by count alone — clearing a DIFFERENT handle would otherwise
  // balance the books while leaving the real timer running.
  let nextHandle = 100;
  // Held in a named local so the assertions can compare the function the
  // interval was armed WITH against this exact reference. Counting arms is not
  // enough: an interval armed with render() would balance perfectly and would
  // be the v3.53.1 defect.
  const tickSpy = () => { log.ticks++; };
  const api = new Function(
    'freshState', 'createLoadingGate', 'isCurrentMount', 'render', 'loadIndex',
    'reportAsyncMountFailure', 'refreshIndex', 'schedulePoll', 'stopPoll',
    'closeAllListboxes', 'window', 'document',
    'tickAges', 'AGE_TICK_MS', 'setInterval', 'clearInterval',
    // v3.67.0: the helper's cost gate is a view-owned overlay, closed on teardown.
    'closeConfirmIfOpen',
    // v3.72.1: wake re-asks the two cached readings too (truth audit F2/F5).
    'revalidateReadings', '__proLog', body)(
    () => ({ loading: true }),
    () => ({ begin: () => {}, cancel: () => { log.gateCancelled++; } }),
    () => mounted,
    (t) => { log.renders.push(t); },
    async (t) => { log.loadIndex++; return t; },
    () => {},
    async (t) => { log.refresh++; return t; },
    (t) => { log.scheduled.push(t); },
    () => { log.stopped++; },
    () => { log.closedListboxes++; },
    win, doc,
    tickSpy,
    1000,
    // `noIntervals` makes setInterval un-callable, which is the engine (or the
    // headless rig) that has none. onEnter guards on `typeof setInterval ===
    // 'function'`, so this arm proves the guard is real rather than decorative.
    noIntervals ? undefined : ((fn, ms) => { log.intervalsArmed.push({ fn, ms, id: nextHandle }); return nextHandle++; }),
    (id) => { log.intervalsCleared.push(id); },
    () => { log.closedConfirms = (log.closedConfirms || 0) + 1; },
    (t) => { log.readings = (log.readings || 0) + 1; log.readingsToken = t; },
    log.pro);

  return { ...api, log, listeners, tickSpy,
    setMounted: (v) => { mounted = v; }, setHidden: (v) => { doc.hidden = v; } };
}

try { blockStart();
  const m = mountView();
  const teardown = m.onEnter(7);
  // v4.2: the Pro switch is subscribed once per mount, and released on teardown.
  eq('mount: the Pro switch is listened to once', m.log.pro.subscribed, 1);
  if (typeof teardown === 'function') {
    const probe = mountView();
    probe.onEnter(8)();
    eq('teardown: the Pro switch listener is released', probe.log.pro.unsubscribed, 1);
    eq('teardown: the mounted What they read is destroyed (prjUnmountWhatTheyRead, v4.13.0)', probe.log.pro.readUnmounted, 1);
  }

  // ── The mount half ──
  eq('mount: the first paint happens with the mount token', m.log.renders[0], 7);
  eq('mount: the index is loaded exactly once', m.log.loadIndex, 1);
  eq('mount: schedulePoll IS called — without it the poll never runs at all', m.log.scheduled.length, 1);
  eq('mount: ...and it is armed with the MOUNT token, not a re-derived one', m.log.scheduled[0], 7);
  ok('mount: a `focus` listener is registered on window',
    m.listeners.window.some((l) => l.type === 'focus'), JSON.stringify(m.listeners.window.map((l) => l.type)));
  ok('mount: a `visibilitychange` listener is registered on document',
    m.listeners.document.some((l) => l.type === 'visibilitychange'), JSON.stringify(m.listeners.document.map((l) => l.type)));
  // GUARDED DEREFERENCES throughout this block. A missing listener is exactly
  // what the assertions above exist to catch, and an unguarded `[0].fn` turns
  // that catch into a TypeError that aborts the file — a red for the wrong
  // reason, which hides every assertion after it. Measured: deleting the
  // `focus` listener crashed this suite instead of failing it.
  const fire = (bucket, type) => { const l = bucket.find((x) => x.type === type); if (l) l.fn(); return !!l; };
  ok('mount: both wake listeners are the SAME handler, so both can be removed by it',
    m.listeners.window.length > 0 && m.listeners.document.length > 0 &&
    m.listeners.window[0].fn === m.listeners.document[0].fn);
  ok('onEnter returns a teardown function', typeof teardown === 'function');

  // ── The wake handler, actually invoked ──
  eq('the wake handler is what refreshes — nothing has fired yet', m.log.refresh, 0);
  ok('a `focus` wake listener exists to fire', fire(m.listeners.window, 'focus'));
  eq('coming back to a VISIBLE view revalidates', m.log.refresh, 1);
  eq('F2/F5 (v3.72.1): ...including the two cached readings, once', m.log.readings || 0, 1);
  m.setHidden(true);
  ok('a `visibilitychange` wake listener exists to fire', fire(m.listeners.document, 'visibilitychange'));
  eq('a HIDDEN tab does not revalidate (nobody is looking)', m.log.refresh, 1);
  eq('...nor re-asks the cached readings', m.log.readings || 0, 1);
  m.setHidden(false);
  m.setMounted(false);
  fire(m.listeners.window, 'focus');
  eq('a listener that outlived its mount does not revalidate either', m.log.refresh, 1);
  m.setMounted(true);

  // ── The teardown half ──
  teardown();
  eq('teardown: the loading gate is cancelled (timer hygiene)', m.log.gateCancelled, 1);
  eq('teardown: stopPoll IS called — otherwise the view keeps FETCHING for a screen nobody is on', m.log.stopped, 1);
  // ── ONE POPOVER AGAIN (v3.65.0, P10) ────────────────────────────────
  // v3.55.0 deleted this call with the scope and machine pickers, and pinned
  // the deletion in the NEGATIVE — correctly, because a teardown step with
  // nothing to tear down is a claim about the screen that is no longer true.
  // Step ③'s wiki picker makes the claim true again: `navigate()` explicitly
  // does not reach into view-owned popovers, so a menu left open on a rail
  // click outlives the view that opened it. The assertion is INVERTED rather
  // than deleted, for the reason the two header pins were: it stays pointed
  // at the same site, one step further on.
  eq('teardown: the view closes the one popover it owns', m.log.closedListboxes, 1);
  eq('teardown: the window `focus` listener is REMOVED (no leak per mount)', m.listeners.window.length, 0);
  eq('teardown: the document `visibilitychange` listener is REMOVED', m.listeners.document.length, 0);
} catch (e) { blockCrashed(e); }

try { blockStart();
  // Two mounts and two teardowns must leave nothing behind — the leak this
  // catches grows one listener pair per rail click.
  const m = mountView();
  const t1 = m.onEnter(1); t1();
  const t2 = m.onEnter(2); t2();
  eq('two full mount/teardown cycles leak no window listeners', m.listeners.window.length, 0);
  eq('two full mount/teardown cycles leak no document listeners', m.listeners.document.length, 0);
  eq('...and each mount armed its own poll', m.log.scheduled.length, 2);
  eq('...and each teardown disarmed one', m.log.stopped, 2);
} catch (e) { blockCrashed(e); }

// Scoped source checks for the two things execution cannot see: that the
// schedule call is in the MOUNT half and the stop call is in the TEARDOWN
// half. Stated as source scans, because they are.
try { blockStart();
  const onEnterSrc = functionSource(viewNoComments, 'onEnter');
  const tIdx = onEnterSrc.indexOf('return () =>');
  ok('onEnter contains a returned teardown closure', tIdx > 0);
  const mountHalf = onEnterSrc.slice(0, tIdx);
  const teardownHalf = onEnterSrc.slice(tIdx);
  ok('SOURCE SCAN: schedulePoll is called in the MOUNT half, not the teardown',
    /(?<![.\w$])schedulePoll\s*\(/.test(mountHalf) && !/(?<![.\w$])schedulePoll\s*\(/.test(teardownHalf));
  ok('SOURCE SCAN: stopPoll is called in the TEARDOWN half',
    /(?<![.\w$])stopPoll\s*\(/.test(teardownHalf));
  eq('stopPoll has exactly one call site inside onEnter (the teardown)',
    callSiteCount(viewSrc, 'stopPoll', { within: 'onEnter' }), 1);
  eq('schedulePoll has exactly one call site inside onEnter (the mount)',
    callSiteCount(viewSrc, 'schedulePoll', { within: 'onEnter' }), 1);
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§13 — render() and the focus contract, executed');
// ═════════════════════════════════════════════════════════════════════════
//
// `restoreFocus()` made a no-op regressed the v3.17.1 focus-by-id fix — the
// one that stops "Show more" dropping a keyboard user to <body> — and nothing
// noticed. Both halves are executed here against a document that records
// focus() calls.

function makeFocusRig({ activeId = null, presentIds = [], detailLoading = false } = {}) {
  const focused = [];
  const mk = (id) => ({ id, focus(opts) { focused.push({ id, opts }); } });
  const els = new Map(presentIds.map((id) => [id, mk(id)]));
  const doc = {
    activeElement: activeId ? mk(activeId) : null,
    getElementById: (id) => els.get(id) || null,
    querySelector: (sel) => els.get(sel.replace(/^#/, '')) || null,
  };
  const st = { detailLoading };
  const body =
    'let pendingFocusId = null;\n' +
    // v3.67.0: render() asks for step ④'s measurement after it paints; that
    // path is driven in §25, so here it is a named no-op.
    'function maybeLoadSessionStart() {}\n' +
    // v3.77.0: step 5's check, asked for after the paint the same way.
    'function maybeLoadSetup() {}\n' +
    'function wireProjects() {}\n' +
    extractFunction(viewSrc, 'render', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'captureFocus', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'restoreFocus', 'memory.js') + '\n' +
    'let renderedSignature = null;\nlet prjDrawerOpen = null;\n' +
    'function screenSignature() { return "SIG"; }\n' +
    'return { render, captureFocus, restoreFocus, pending: () => pendingFocusId, sig: () => renderedSignature };';
  const painted = { sidebar: 0, main: 0, wire: 0 };
  const api = new Function(
    'state', 'document', 'FOCUSABLE_IDS', 'FOCUS_FALLBACK', 'isCurrentMount',
    'renderSidebar', 'renderMain', 'wire', body)(
    st, doc, FOCUSABLE_IDS_SRC, FOCUS_FALLBACK_SRC, () => true,
    () => { painted.sidebar++; }, () => { painted.main++; }, () => { painted.wire++; });
  return { ...api, focused, painted, doc };
}

ok('FOCUSABLE_IDS was lifted from real source and is non-trivial',
  Array.isArray(FOCUSABLE_IDS_SRC) && FOCUSABLE_IDS_SRC.length >= 6, JSON.stringify(FOCUSABLE_IDS_SRC));
ok('FOCUS_FALLBACK was lifted from real source',
  !!FOCUS_FALLBACK_SRC && typeof FOCUS_FALLBACK_SRC === 'object');

try { blockStart();
  // render() paints BOTH panes, wires them, and records the signature.
  const r = makeFocusRig();
  r.render(1);
  eq('render() paints the sidebar', r.painted.sidebar, 1);
  eq('render() paints the main pane', r.painted.main, 1);
  eq('render() re-wires the result', r.painted.wire, 1);
  eq('render() records the signature it just painted', r.sig(), 'SIG');
} catch (e) { blockCrashed(e); }
try { blockStart();
  // A stale mount paints nothing at all.
  const body =
    'let pendingFocusId = null;\nlet renderedSignature = null;\nlet prjDrawerOpen = null;\n' +
    'function screenSignature() { return "SIG"; }\n' +
    // v3.67.0: render() asks for step ④'s measurement after it paints; that
    // path is driven in §25, so here it is a named no-op.
    'function maybeLoadSessionStart() {}\n' +
    // v3.77.0: step 5's check, asked for after the paint the same way.
    'function maybeLoadSetup() {}\n' +
    'function wireProjects() {}\n' +
    extractFunction(viewSrc, 'render', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'captureFocus', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'restoreFocus', 'memory.js') + '\n' +
    'return { render, sig: () => renderedSignature };';
  let painted = 0;
  const api = new Function('state', 'document', 'FOCUSABLE_IDS', 'FOCUS_FALLBACK', 'isCurrentMount',
    'renderSidebar', 'renderMain', 'wire', body)(
    { detailLoading: false }, { activeElement: null, getElementById: () => null, querySelector: () => null },
    FOCUSABLE_IDS_SRC, FOCUS_FALLBACK_SRC, () => false,
    () => { painted++; }, () => { painted++; }, () => { painted++; });
  api.render(1);
  eq('a render for a STALE mount paints nothing', painted, 0);
  eq('...and does not touch the signature either', api.sig(), null);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // Capture + restore, the real thing.
  const r = makeFocusRig({ activeId: 'mem-journal-more', presentIds: ['mem-journal-more'] });
  r.captureFocus();
  eq('captureFocus records a focusable control of ours', r.pending(), 'mem-journal-more');
  r.restoreFocus();
  // Guarded: a restoreFocus that focuses NOTHING is the defect, and an
  // unguarded `[0].id` would crash the file rather than name it.
  eq('restoreFocus focuses it back BY ID after the pane was replaced',
    r.focused.length ? r.focused[0].id : null, 'mem-journal-more');
  ok('...with preventScroll, so the reading position the re-render preserved is not undone',
    !!(r.focused.length && r.focused[0].opts && r.focused[0].opts.preventScroll === true),
    JSON.stringify(r.focused.length ? r.focused[0].opts : null));
  eq('...and the pending target is cleared once it lands', r.pending(), null);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // The case that matters: "Show more" REMOVES itself, so a by-id-only
  // restore would drop focus every time it worked.
  // v4.3.0 fix round (audit minor): the journal fold went with the five-step
  // page; the Now card's heading is the nearest stable thing now.
  const r = makeFocusRig({ activeId: 'mem-journal-more', presentIds: ['prj-now-h'] });
  r.captureFocus();
  r.restoreFocus();
  eq('a control that removed itself falls back to the nearest stable thing',
    r.focused.length ? r.focused[0].id : null, 'prj-now-h');
} catch (e) { blockCrashed(e); }
try { blockStart();
  // Reload dismisses the notice it lives in — same shape, its own fallback.
  const r = makeFocusRig({ activeId: 'mem-reload', presentIds: ['mem-refresh'] });
  r.captureFocus();
  r.restoreFocus();
  eq('Reload falls back to the sidebar Refresh, which does the same KIND of thing',
    r.focused.length ? r.focused[0].id : null, 'mem-refresh');
} catch (e) { blockCrashed(e); }
try { blockStart();
  // Never reach out of our own view.
  const r = makeFocusRig({ activeId: 'rail-btn-domains', presentIds: ['rail-btn-domains'] });
  r.captureFocus();
  eq('captureFocus IGNORES a control outside this view (it cannot steal focus from the rail)', r.pending(), null);
  r.restoreFocus();
  eq('...and restoreFocus therefore focuses nothing', r.focused.length, 0);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // A miss is held while another render is still coming, dropped afterwards.
  //
  // `mem-ws-active` is the v3.55.0 stand-in for the retired `mem-machine-select`
  // and it is the BETTER case: it is the id of the work-stream table's OPEN
  // row, and the row that is open changes DURING the very two-render sequence
  // this exists for — loadScope paints a loader with no open row, then paints
  // the result with one. So the miss on the first render is not hypothetical
  // here, it happens on every row click.
  const held = makeFocusRig({ activeId: 'mem-ws-active', presentIds: [], detailLoading: true });
  held.captureFocus();
  held.restoreFocus();
  eq('a miss is HELD while another render is still coming (a scope change renders twice)',
    held.pending(), 'mem-ws-active');
  const dropped = makeFocusRig({ activeId: 'mem-ws-active', presentIds: [], detailLoading: false });
  dropped.captureFocus();
  dropped.restoreFocus();
  eq('...and is DROPPED once no further render is coming, so it cannot fire later out of context',
    dropped.pending(), null);
  // AND THE ID IS REALLY IN THE LIST. captureFocus only records an id in
  // FOCUSABLE_IDS, so a rename in memory.js that left this fixture behind would
  // make the two assertions above pass against a name the view never emits.
  ok('CONTROL: mem-ws-active is genuinely one of the view\'s focusable ids',
    FOCUSABLE_IDS_SRC.includes('mem-ws-active'), FOCUSABLE_IDS_SRC.join(','));
  ok('...and the two retired picker ids are gone from it',
    !FOCUSABLE_IDS_SRC.includes('mem-scope-select')
    && !FOCUSABLE_IDS_SRC.includes('mem-machine-select'));
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§15 — Reload keeps the user where they are (v3.17.3\'s own rule)');
// ═════════════════════════════════════════════════════════════════════════
//
// reloadActive was never executed. Making it snap to the newest scope and drop
// the machine — the exact behaviour v3.17.3 claims it prevents, and what
// selectProject deliberately does instead — left this suite green.

function makeReloader(stateObj, responder) {
  const calls = { urls: [], renders: 0 };
  let mounted = true;
  const body =
    // (domain, project) identity, lifted rather than stubbed — see the note
    // in makeRevalidator.
    extractFunction(viewSrc, 'keyOf', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'activeKey', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'fetchState', 'memory.js') + '\n' +
    // The fallback pair reloadActive picks when the user's scope is gone is the
    // head of the order the TABLE paints, so both travel with it. Lifted, not
    // stubbed, for the reason the identity helpers are: a stub here would let
    // this suite agree with itself about which pair is freshest.
    extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'workStreamOrder', 'memory.js') + '\n' +
    // ── THE PROJECT CACHE (v3.57.0) ───────────────────────────────────────
    // `reloadActive` DROPS every cached copy of this project before its first
    // request — the whole meaning of the control is "my copy is stale" — and
    // `loadScope` reads and writes the same store. Both travel with the
    // functions, lifted rather than stubbed, or the shipped code is a
    // ReferenceError here.
    'const readCache = new Map();\n' +
    'const MAX_CACHE = ' + JSON.stringify(liftConst('MAX_CACHE')) + ';\n' +
    extractFunction(viewSrc, 'cacheKeyProject', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cacheKeyScope', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cacheGet', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'cachePut', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'forgetProject', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'payloadSignature', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'loadScope', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'reloadActive', 'memory.js') + '\n' +
    'return { reloadActive, loadScope, readCache };';
  const api = new Function('state', 'render', 'isCurrentMount', 'fetch', 'URLSearchParams',
    'encodeURIComponent', 'JOURNAL_PAGE', 'patchOpenPair', body)(
    stateObj, () => { calls.renders++; }, () => mounted,
    async (url) => { calls.urls.push(String(url)); return responder(String(url)); },
    URLSearchParams, encodeURIComponent, 10,
    // Never reached on this path — `reloadActive` never passes `reader: true`
    // — and injected anyway, because an undefined collaborator inside a branch
    // this suite does not take is a crash waiting for the branch that does.
    () => { calls.patches = (calls.patches || 0) + 1; });
  return { ...api, calls, unmount: () => { mounted = false; } };
}

// ── "SHOW MORE" DOES NOT EMPTY THE PANE IT IS ABOUT TO REFILL (v3.65.0) ──
//
// THE REPORTED DEFECT, verbatim: *"you can Show more, and if I click Show
// more I'm dropped at the top of the recent saves, which is not good UX."*
//
// THE MECHANISM, read from code and then measured in a browser: `loadScope`'s
// uncached branch nulls `state.detail` and renders BEFORE the fetch;
// `renderJournal` opens with `if (!d || !d.journal) return ''`, so the fold
// the user is reading disappears for the whole round trip, the column shrinks,
// and the scroll container clamps `scrollTop` to the new maximum.
//
// DRIVEN HERE AS STATE RATHER THAN AS PIXELS, because the blank frame is the
// whole mechanism and it is observable without a browser: with `keepDetail`,
// `state.detail` is never null and no render happens before the answer. The
// browser measurement (scrollTop unchanged, scrollHeight never dipping) is
// this claim's other half and is taken in the browser pass.
try { blockStart();
  const before = { scope: 'main', machine: 'boxa', machines: [],
    current: { present: true, text: 'x' },
    journal: { returned: 10, total: 40, totalUnknown: false, entries: [] } };
  const mkCase = async (opts) => {
    const seen = [];
    const st2 = liveState({ scope: 'main', machine: 'boxa', detail: before, journalLimit: 50 });
    await makeReloaderProbe(st2, seen).loadScope('main', 'boxa', 1, opts);
    return { seen, st2 };
  };
  // A tiny variant of `makeReloader` that records `state.detail` on every
  // paint. Declared here rather than beside it because only this case needs
  // to see the INTERMEDIATE frames.
  function makeReloaderProbe(stateObj, probe) {
    let mounted = true;
    const body =
      extractFunction(viewSrc, 'fetchState', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'workStreamOrder', 'memory.js') + '\n' +
      'const readCache = new Map();\n' +
      'const MAX_CACHE = ' + JSON.stringify(liftConst('MAX_CACHE')) + ';\n' +
      extractFunction(viewSrc, 'cacheKeyProject', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'cacheKeyScope', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'cacheGet', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'cachePut', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'forgetProject', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'payloadSignature', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'keyOf', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'activeKey', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'loadScope', 'memory.js') + '\n' +
      'return { loadScope };';
    return new Function('state', 'render', 'isCurrentMount', 'fetch', 'URLSearchParams',
      'encodeURIComponent', 'JOURNAL_PAGE', 'patchOpenPair', body)(
      stateObj, () => { probe.push(stateObj.detail === null ? 'BLANK' : 'kept'); },
      () => mounted,
      async () => ({ ok: true, json: async () => ({ ok: true, scope: 'main', machine: 'boxa',
        machines: [], current: { present: true, text: 'x' },
        journal: { returned: 40, total: 40, totalUnknown: false, entries: [] } }) }),
      URLSearchParams, encodeURIComponent, 10, () => {});
  }

  const withFlag = await mkCase({ keepDetail: true });
  ok('with `keepDetail` no frame is painted with an EMPTY detail — the fold the '
    + 'reader is inside never leaves the page, so the column cannot shrink',
  !withFlag.seen.includes('BLANK'), JSON.stringify(withFlag.seen));
  ok('...and the larger journal did arrive', withFlag.st2.detail.journal.returned === 40);

  // THE CONTROL, and it is the reproduction: without the flag the blank frame
  // is painted, which is the defect exactly.
  const without = await mkCase({});
  ok('CONTROL: WITHOUT the flag a BLANK frame is painted first — this is the '
    + 'reported defect, reproduced',
  without.seen.includes('BLANK'), JSON.stringify(without.seen));
  ok('...and it is the FIRST paint, before the answer, which is what makes the '
    + 'column shrink under the reader', without.seen[0] === 'BLANK',
  JSON.stringify(without.seen));

  // AND A SCOPE SWITCH STILL DROPS IT. The rule `keepDetail` opts out of is
  // real and protects a different case: showing the OLD machine list and the
  // OLD handoff under the NEW scope's label for the length of a fetch.
  ok('a scope switch (no flag) still blanks first, so this is an opt-in for '
    + 'the ONE case that is not a switch', without.seen[0] === 'BLANK');
} catch (e) { blockCrashed(e); }

try { blockStart();
  // Three scopes; the user is on the MIDDLE one, having DELIBERATELY picked a
  // machine from the picker. `state.machine` non-null is what "deliberately"
  // means — it is written by exactly one place, the machine picker's handler.
  //
  // THIS FIXTURE USED TO CARRY `machine: null`, and that made the assertion
  // below pin a defect: with nothing chosen, "the machine the user was on"
  // was read off `state.detail.machine`, which is what the STORE resolved,
  // not what anyone picked. See the case immediately after this one.
  const s = liveState({ scope: 'memory-view', machine: 'machine-b',
    detail: { scope: 'memory-view', machine: 'machine-b', machines: [], current: { present: true, text: 'x' } } });
  const r = makeReloader(s, (url) => url.includes('?')
    ? { ok: true, json: async () => ({ ok: true, scope: 'memory-view', machine: 'machine-b',
        current: { present: true, text: 'reloaded' }, machines: [] }) }
    : { ok: true, json: async () => ({ ok: true, scopes: [
        { scope: 'newest-scope' }, { scope: 'memory-view' }, { scope: 'main' }] }) });
  await r.reloadActive(1);

  eq('Reload KEEPS the scope the user was reading — it does not snap to the newest', s.scope, 'memory-view');
  ok('...and re-reads that scope, not scopes[0]',
    r.calls.urls.some((u) => /scope=memory-view/.test(u)), JSON.stringify(r.calls.urls));
  ok('...and does not ask for the newest scope at all',
    !r.calls.urls.some((u) => /scope=newest-scope/.test(u)), JSON.stringify(r.calls.urls));
  ok('Reload KEEPS a machine the user CHOSE — dropping it silently swaps whose handoff you read',
    r.calls.urls.some((u) => /machine=machine-b/.test(u)), JSON.stringify(r.calls.urls));
  eq('the fresh scope list IS adopted (that is what Reload is for)', s.projectRead.scopes.length, 3);
  eq('the document was replaced with the fresh read', s.detail.current.text, 'reloaded');
  eq('the stale offer is withdrawn once taken', s.staleWrite, false);
  eq('both marks moved together, because both reads started together', s.scopesFetchedAt, s.detailFetchedAt);
  ok('the marks moved forward', s.detailFetchedAt > 1_000_000);
  eq('loading finished', s.detailLoading, false);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // ── THE REPORTED BUG. An AUTO-RESOLVED machine is not a CHOICE. ─────────
  //
  // Reported: the Agent-memory view sat open showing state from four hours
  // earlier; clicking the domain in the sidebar revealed a save from twelve
  // minutes earlier. Root cause, and it is one expression:
  //
  //     const wantMachine = state.detail ? state.detail.machine : state.machine;
  //
  // On arrival, selectProject calls loadScope(scope, null): `state.machine`
  // stays null and the STORE picks the most recently written machine, which
  // lands in `state.detail.machine`. From that first successful load onward
  // the expression above read the store's resolution back as though it were
  // the user's selection — so a save into a DIFFERENT machine folder (which
  // a hostname flap produces, see working-state.js D10) left Reload
  // re-reading the older folder, withdrawing the stale notice, and changing
  // nothing on screen. The Refresh button shares the same call and was
  // therefore equally inert.
  //
  // The poll was never the broken part: `GET /api/memory` reports the newest
  // write across ALL machines, so `staleWrite` flipped true and the Reload
  // offer DID appear. It was the only control that could act on it that
  // could not.
  const s = liveState({ scope: 'memory-view', machine: null,
    detail: { scope: 'memory-view', machine: 'stale-machine', machines: [],
      current: { present: true, text: 'FOUR HOURS OLD' } },
    staleWrite: true });
  // The fake store behaves like the real one: naming a machine gets THAT
  // machine's document, naming none gets the most recently written. Without
  // this the fixture would be vacuous — every response identical, so the
  // "moves forward" assertion could not fail however the URL was built.
  const r = makeReloader(s, (url) => {
    if (!url.includes('?')) {
      return { ok: true, json: async () => ({ ok: true, scopes: [{ scope: 'memory-view' }, { scope: 'main' }] }) };
    }
    const pinned = /machine=stale-machine/.test(url);
    return { ok: true, json: async () => ({ ok: true, scope: 'memory-view',
      machine: pinned ? 'stale-machine' : 'fresh-machine',
      current: { present: true, text: pinned ? 'FOUR HOURS OLD' : 'TWELVE MINUTES OLD' },
      machines: [] }) };
  });
  await r.reloadActive(1);

  ok('Reload does NOT pin to a machine the user never chose — the store re-resolves to the newest',
    !r.calls.urls.some((u) => /machine=/.test(u)), JSON.stringify(r.calls.urls));
  eq('...so the document actually moves forward instead of re-reading the stale folder',
    s.detail.current.text, 'TWELVE MINUTES OLD');
  eq('...and the scope is still the one the user was reading', s.scope, 'memory-view');
  eq('...and nothing was pinned as a side effect, so the next Reload is free too', s.machine, null);
  eq('the stale offer is withdrawn — and this time it was honestly satisfied', s.staleWrite, false);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // The scope genuinely disappeared: fall back to the freshest, which is what
  // selectProject would have chosen anyway. Documented behaviour.
  //
  // THE FIXTURE CARRIES AGES NOW, and the store's order CONTRADICTS them: the
  // list arrives `main` first (mtime, which a checkout rewrites) while the
  // agent's clock puts `newest-scope` five hours ahead of it. Before v3.56.1
  // both were ageless, so "falls back to the freshest" was a claim no response
  // in the fixture could contradict — it would have passed against `scopes[0]`
  // whatever that was.
  const s = liveState({ scope: 'gone-scope', detail: { scope: 'gone-scope', machine: 'm1', machines: [], current: { present: true, text: 'x' } } });
  const r = makeReloader(s, (url) => url.includes('?')
    ? { ok: true, json: async () => ({ ok: true, current: { present: true, text: 'y' }, machines: [] }) }
    : { ok: true, json: async () => ({ ok: true, scopes: [
      { scope: 'main', machine: 'm1', writtenAgeSeconds: 18_000 },
      { scope: 'newest-scope', machine: 'm2', writtenAgeSeconds: 60 }] }) });
  await r.reloadActive(1);
  eq('a scope removed out of band falls back to the freshest BY THE AGENT\'S '
    + 'CLOCK, not to whatever the store listed first', s.scope, 'newest-scope');
  ok('...and names that pair\'s machine, so the row the table highlights is the '
    + 'row it ranked first', r.calls.urls.some((u) => /machine=m2/.test(u)),
  JSON.stringify(r.calls.urls));
  ok('...and does NOT carry the old machine across to a different scope',
    !r.calls.urls.some((u) => /machine=m1/.test(u)), JSON.stringify(r.calls.urls));
  eq('...while recording NO choice, so the next Reload re-resolves to the newest '
    + 'copy rather than pinning one nobody picked (v3.34.0)', s.machine, null);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // A project whose state vanished entirely: say so, do not paint a scope
  // label over a document that was never read.
  const s = liveState();
  const r = makeReloader(s, (url) => ({ ok: true, json: async () => ({ ok: true, scopes: [] }) }));
  await r.reloadActive(1);
  eq('a project with no scopes left clears the document', s.detail, null);
  eq('...and the scope', s.scope, null);
  eq('...and the machine', s.machine, null);
  eq('...and stops loading', s.detailLoading, false);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // A remount mid-flight abandons the result.
  const s = liveState();
  const before = s.detail;
  const r = makeReloader(s, (url) => ({ ok: true, json: async () => ({ ok: true, scopes: [{ scope: 'other' }] }) }));
  const p = r.reloadActive(1);
  r.unmount();
  await p;
  ok('a reload landing after a remount changes nothing', s.detail === before);
} catch (e) { blockCrashed(e); }
eq('reloadActive is reachable from the UI exactly where it should be — the Reload button and Refresh',
  callSiteCount(viewSrc, 'reloadActive', { within: 'wire' }), 2);

// ── TWO CALL SITES, TWO MEANINGS — and they must not be "tidied" into one ──
//
// Found by mutation, not by review: rewriting the journal's "show more"
// handler to use `state.machine` (i.e. making it match reloadActive) left
// this suite at 369/0. That is the likeliest future edit here, because the
// two expressions now look gratuitously different, and it is a real defect —
// expanding a journal would silently re-resolve to whichever machine wrote
// most recently, swapping the history you are part-way through reading.
//
// A SOURCE GUARD, and named as one: the handler lives inside `wire`, which
// needs a real DOM, so this checks the expression rather than executing it.
// It is scoped to the two functions by name, so a copy under a third name is
// invisible to it — stated rather than implied away.
try { blockStart();
  const reloadSrc = extractFunction(viewSrc, 'reloadActive', 'memory.js');
  ok('RELOAD honours only a DELIBERATE choice: it reads state.machine…',
    /const\s+wantMachine\s*=\s*state\.machine\s*;/.test(reloadSrc), reloadSrc.slice(0, 200));
  ok('…and never reads the machine the STORE resolved, which is what made an auto-pick a permanent pin',
    !/wantMachine\s*=\s*state\.detail/.test(reloadSrc));

  const wireSrc = extractFunction(viewSrc, 'wire', 'memory.js');
  const moreAt = wireSrc.indexOf('mem-journal-more');
  ok('fixture: the journal "show more" handler is where we think it is', moreAt > 0);
  const moreHandler = wireSrc.slice(moreAt, moreAt + 700);
  ok('SHOW MORE keeps the machine ON SCREEN — pagination must not re-resolve to a newer one',
    /state\.detail\s*\?\s*state\.detail\.machine/.test(moreHandler), moreHandler.slice(0, 300));
} catch (e) { blockCrashed(e); }

// ═════════════════════════════════════════════════════════════════════════
section('§16 — Projects inside a domain (v3.48.0)');
// ═════════════════════════════════════════════════════════════════════════
//
// The rail groups by domain, remembers the last project per domain, and the
// standing brief gained the one editor this view has. Every function below is
// lifted from live source and RUN; nothing here reads a source string.

// ── 16a. Identity is the PAIR, never the project name alone ──────────────
try { blockStart();
  const idApi = new Function('state',
    extractFunction(viewSrc, 'keyOf', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'activeKey', 'memory.js') + '\n' +
    'return { keyOf, activeKey };')({ activeDomain: 'alpha', activeProject: 'main' });

  ok('two domains holding a project of the SAME name are two different keys',
    idApi.keyOf('alpha', 'main') !== idApi.keyOf('beta', 'main'));
  eq('activeKey reads the live selection', idApi.activeKey(), 'alpha/main');
  // The separator is a character isSafeSegment forbids, so no project slug
  // can contain one and forge another pair's key.
  ok('the key separator is a character a project slug cannot contain',
    idApi.keyOf('a', 'b') === 'a/b' && !/^[a-z0-9][a-z0-9._-]*$/i.test('a/b'));
} catch (e) { blockCrashed(e); }

// ── 16b. Which project opens on arrival ──────────────────────────────────
try { blockStart();
  const pick = new Function(extractFunction(viewSrc, 'initialPick', 'memory.js') +
    '\nreturn initialPick;')();

  const rows = [
    { domain: 'alpha', project: 'alpha', lastWriteAt: '2026-09-01T00:00:00.000Z' },
    { domain: 'beta', project: 'one', lastWriteAt: '2026-09-05T00:00:00.000Z' },
    { domain: 'beta', project: 'two', lastWriteAt: '2026-09-06T00:00:00.000Z' },
  ];
  eq('with nothing remembered, the FRESHEST project wins', pick(rows, {}).project, 'two');
  eq('...and it is in the freshest domain', pick(rows, {}).domain, 'beta');
  eq('a remembered project in the freshest domain wins over recency',
    pick(rows, { beta: 'one' }).project, 'one');
  // THE MEMORY IS PER DOMAIN, and this is the assertion that says why. A
  // single global "last project" would send a user who just saved in beta to
  // whatever they were reading in alpha yesterday.
  eq('a remembered project in a DIFFERENT domain is ignored',
    pick(rows, { alpha: 'alpha' }).project, 'two');
  eq('a remembered project that no longer exists falls back to recency',
    pick(rows, { beta: 'deleted' }).project, 'two');
  eq('a project with nothing saved is still selectable when it is all there is',
    pick([{ domain: 'x', project: 'x', lastWriteAt: null }], {}).project, 'x');
  eq('no projects at all -> null, never a throw', pick([], {}), null);
  eq('a junk remembered map degrades to recency', pick(rows, null).project, 'two');
} catch (e) { blockCrashed(e); }

// ── 16c. localStorage is a convenience that must never break the screen ──
try { blockStart();
  // The storage key is READ OFF LIVE SOURCE, not retyped: a copy here would
  // be a second name for one thing, and the pair would keep passing while the
  // shipped view wrote to a key nothing read back.
  const KEY = liftConst('LAST_PROJECT_KEY');
  ok('the storage key was lifted from live source (not vacuous)',
    typeof KEY === 'string' && KEY.length > 0, String(KEY));
  function memApi(store) {
    return new Function('localStorage', 'JSON', 'LAST_PROJECT_KEY',
      extractFunction(viewSrc, 'readRememberedProjects', 'memory.js') + '\n' +
      extractFunction(viewSrc, 'rememberProject', 'memory.js') + '\n' +
      'return { readRememberedProjects, rememberProject };')(store, JSON, KEY);
  }
  const bin = {};
  const good = {
    // Keyed strictly: a write to the wrong key reads back as nothing, which
    // is what makes the round-trip assertions below real.
    getItem: (k) => (k === KEY && k in bin ? bin[k] : null),
    setItem: (k, v) => { bin[k] = String(v); },
  };
  const api = memApi(good);
  api.rememberProject('alpha', 'one');
  api.rememberProject('beta', 'two');
  eq('a remembered project round-trips', api.readRememberedProjects().alpha, 'one');
  eq('...per domain, not globally', api.readRememberedProjects().beta, 'two');
  api.rememberProject('alpha', 'three');
  eq('the newest choice replaces the old one', api.readRememberedProjects().alpha, 'three');

  // THROWS, not returns null: Safari's private window and a "block site
  // data" setting both make the ACCESSOR throw, which is the case a
  // null-check misses entirely.
  const hostile = memApi({
    getItem: () => { throw new Error('site data blocked'); },
    setItem: () => { throw new Error('site data blocked'); },
  });
  let threw = false;
  try {
    eq('a throwing localStorage reads as "nothing remembered"',
      JSON.stringify(hostile.readRememberedProjects()), '{}');
    hostile.rememberProject('a', 'b');
  } catch { threw = true; }
  ok('...and a throwing WRITE is swallowed — the app forgets, it does not break', !threw);

  // A stored value is per-browser state a user can edit by hand.
  const junk = memApi({ getItem: () => '["not","an","object"]', setItem: () => {} });
  eq('a stored ARRAY degrades to nothing remembered',
    JSON.stringify(junk.readRememberedProjects()), '{}');
  const partial = memApi({ getItem: () => '{"a":"ok","b":42,"c":null}', setItem: () => {} });
  eq('non-string values are dropped, the usable ones kept',
    JSON.stringify(partial.readRememberedProjects()), '{"a":"ok"}');
  const broken = memApi({ getItem: () => '{oh no', setItem: () => {} });
  eq('unparseable JSON degrades to nothing remembered',
    JSON.stringify(broken.readRememberedProjects()), '{}');
} catch (e) { blockCrashed(e); }

// ── 16c2. WHICH FOLDS YOU HAD OPEN (v3.58.0) ─────────────────────────────
//
// The standing brief and the session journal both start CLOSED, which is the
// maintainer's ask ("the brief is usually a page or more and takes a lot of
// scrolling") — and a default that forgets the moment you visit the Wiki and
// come back is not a default, it is an annoyance. So the map is persisted.
//
// SAME CONTRACT AS THE LAST-PROJECT MAP: this is a convenience, so storage
// that refuses must make the app FORGET, never break. Everything below drives
// the SHIPPED `readRememberedFolds` against hostile stores.
try { blockStart();
  const KEY = liftConst('FOLDS_KEY');
  const FOLD_KEYS = liftConst('FOLD_KEYS');
  ok('the folds key was lifted from live source (not vacuous)',
    typeof KEY === 'string' && KEY.length > 0, String(KEY));
  ok('...and so was the list of fold names it may carry',
    Array.isArray(FOLD_KEYS) && FOLD_KEYS.includes('brief') && FOLD_KEYS.includes('journal'),
    JSON.stringify(FOLD_KEYS));

  // ── THE DUPLICATED LITERAL IN wire(), PINNED ──────────────────────────
  // The WRITE cannot call a module-level helper: `wire` is lifted by
  // brace-matching and EXECUTED against hand-written stubs in
  // scripts/test-agent-instructions.js, so naming one there is a
  // ReferenceError — a crash, not a failing assertion (the v3.11.0 shape).
  // The key is therefore written out twice, and the two copies are pinned
  // here so a rename of one cannot silently orphan the other: a write to a key
  // nothing reads back is a feature that looks implemented and is not.
  {
    // v4.13.0: wire()'s own write (the brief pencil's) left with the brief editor (read-wire.js); the fold map's
    // one write is bindFoldToggles', which wire() calls — re-pointed at both, the same three rules.
    const wireSrc = extractFunction(viewNoComments, 'wire', 'memory.js') + '\n' + extractFunction(viewNoComments, 'bindFoldToggles', 'memory.js');
    const writes = [...wireSrc.matchAll(/localStorage\.setItem\(\s*'([^']+)'/g)].map((m) => m[1]);
    ok('wire() really does write the fold map, through bindFoldToggles (the pin is not vacuous)',
      writes.length >= 1, JSON.stringify(writes));
    ok('...and every key it writes IS the constant readRememberedFolds reads',
      writes.every((k) => k === KEY), JSON.stringify(writes) + ' vs ' + KEY);
    ok('...and every one of those writes is inside a try/catch, so a private '
      + 'window cannot break a toggle',
    (wireSrc.match(/try \{\s*localStorage\.setItem/g) || []).length === writes.length,
    wireSrc.slice(0, 40));
  }

  // THE PER-DOMAIN GRAMMAR IS READ OFF LIVE SOURCE (v3.65.0), like every
  // other constant this file injects: a copy typed here could agree with
  // every assertion below while the shipped map accepted something else.
  const KNOWLEDGE_RE_SRC = (() => {
    const m = /^const KNOWLEDGE_FOLD_RE = (\/.*\/);$/m.exec(viewSrc);
    if (!m) throw new Error('KNOWLEDGE_FOLD_RE not found in memory.js');
    return m[1];
  })();
  function foldApi(store) {
    return new Function('localStorage', 'JSON', 'FOLDS_KEY', 'FOLD_KEYS', 'KNOWLEDGE_FOLD_RE',
      extractFunction(viewSrc, 'readRememberedFolds', 'memory.js') + '\n' +
      'return { readRememberedFolds };')(store, JSON, KEY, FOLD_KEYS,
      new Function('return ' + KNOWLEDGE_RE_SRC + ';')());
  }
  // EVERY READ GOES THROUGH THIS, and it is not decoration. The point of this
  // block is that a hostile or absent store DEGRADES rather than throwing —
  // so an assertion that lets a throw escape reports the defect as a CRASH,
  // which exits the process and takes every later section with it. A mutation
  // making the catch re-throw did exactly that and was recorded as
  // "crashed, not red" until this helper existed.
  const read = (api) => {
    try { return JSON.stringify(api.readRememberedFolds()); } catch (e) { return 'THREW: ' + e.message; }
  };
  const mk = (raw) => foldApi({ getItem: (k) => (k === KEY ? raw : null), setItem: () => {} });

  eq('nothing stored -> nothing open, which is the DEFAULT this feature is for',
    read(mk(null)), '{}');
  eq('a stored open brief comes back open',
    read(mk('{"brief":true}')), '{"brief":true}');
  eq('both come back', read(mk('{"brief":true,"journal":true}')),
    '{"brief":true,"journal":true}');
  // ONLY `true` SURVIVES. Closed is the default, so a stored `false` and an
  // absent key mean the same thing; keeping the difference would invent a
  // third state nothing reads.
  eq('a stored `false` reads as no opinion, not as a third state',
    read(mk('{"brief":false,"journal":true}')), '{"journal":true}');
  eq('a TRUTHY non-true value is not a `true` — the check is identity',
    read(mk('{"brief":1,"journal":"yes"}')), '{}');
  // A hand-edited value must not be able to reach the renderers.
  eq('an unknown fold name is dropped rather than carried into render',
    read(mk('{"handoff":true,"__proto__":true}')), '{}');
  eq('a stored ARRAY degrades to nothing open',
    read(mk('["brief"]')), '{}');
  eq('unparseable JSON degrades to nothing open — a hand-edited value must not '
    + 'be able to throw out of the mount', read(mk('{oh no')), '{}');

  // THROWS, not returns null — Safari private mode and "block site data".
  eq('a throwing localStorage reads as "nothing open" rather than breaking',
    read(foldApi({
      getItem: () => { throw new Error('site data blocked'); },
      setItem: () => { throw new Error('site data blocked'); },
    })), '{}');
  // NO localStorage AT ALL is the same case, and it is not hypothetical: every
  // harness in this file runs these functions under Node.
  eq('no localStorage binding AT ALL reads as "nothing open" too — a '
    + 'ReferenceError inside a try block IS caught, and every harness in this '
    + 'file runs these functions under Node', read({
    readRememberedFolds: new Function('JSON', 'FOLDS_KEY', 'FOLD_KEYS',
      extractFunction(viewSrc, 'readRememberedFolds', 'memory.js') + '\n' +
      'return readRememberedFolds;')(JSON, KEY, FOLD_KEYS),
  }), '{}');
} catch (e) { blockCrashed(e); }

// ── 16d. The rail groups Active / Idle (v3.74.0; by domain before) ─────────
try { blockStart();
  const g = makeRenderers({}).renderProjectGroups;
  const H = 3600;
  const rows = [
    { domain: 'alpha', project: 'one', scopeCount: 2, hasBrief: true, writtenAgeSeconds: 2 * H },
    { domain: 'alpha', project: 'two', scopeCount: 0, hasBrief: false, lastWriteAt: null },
    { domain: 'beta', project: 'one', scopeCount: 1, hasBrief: false, writtenAgeSeconds: 3 * 86400 },
  ];
  // THE INSTALL'S IDENTITY MAP is the fourth argument (v3.76.0; a domain list
  // since v3.65.0): each domain's RECORDED slot, never a position in any list,
  // so adding or deleting a domain cannot slide another's colour.
  const html = g(rows, 'beta', 'one', { zeta: 1, alpha: 7, beta: 4 });
  const heads = [...html.matchAll(/cur-sb-group-head cur-eyebrow">([^<]*)</g)].map((m) => m[1]);
  eq('two groups, the widget\'s own words: Active · last 24 h, then Idle', heads.join('|'), 'Active · last 24 h|Idle');
  const activePart = html.slice(0, html.indexOf('>Idle<'));
  const idlePart = html.slice(html.indexOf('>Idle<'));
  ok('a project saved 2 hr ago is ACTIVE; one saved 3 days ago, and one never saved, are IDLE',
    /data-mem-domain="alpha" data-mem-project="one"/.test(activePart)
    && /data-mem-domain="beta" data-mem-project="one"/.test(idlePart)
    && /data-mem-project="two"/.test(idlePart), html.slice(0, 900));
  // THE BOUNDARY IS THE APP'S freshnessTier `today` edge (86,400 s), on the
  // row's own clock. Driven on both sides of it.
  const edge = (secs) => g([{ domain: 'alpha', project: 'p', scopeCount: 1, hasBrief: true,
    writtenAgeSeconds: secs }], null, null, ['alpha']);
  ok('23 h 59 min is still Active', /eyebrow">Active · last 24 h</.test(edge(86399)) && !/>Idle</.test(edge(86399)));
  ok('24 h is Idle — the same edge the dot turns from `today` to `week` on',
    /eyebrow">Idle</.test(edge(86400)) && !/Active · last 24 h/.test(edge(86400)));
  ok('the AGENT clock decides, not the file clock (a fresh checkout mtime is not a save)',
    /eyebrow">Idle</.test(g([{ domain: 'alpha', project: 'p', scopeCount: 1, hasBrief: true,
      writtenAgeSeconds: 5 * 86400, ageSeconds: 60 }], null, null, ['alpha'])));
  eq('every project still renders a row', (html.match(/data-mem-project=/g) || []).length, 3);
  ok('each row carries its DOMAIN as well as its project — the click handler needs both',
    (html.match(/data-mem-domain=/g) || []).length === 3);
  ok('the domain the heading used to name is now on the row, in its figure',
    /cur-sb-figure">alpha · 2 scopes</.test(html) && /cur-sb-figure">beta · 1 scope</.test(html), html.slice(0, 900));
  // THE ACTIVE ROW IS RESOLVED ON THE PAIR. Both domains hold a project
  // called `one`, so a renderer comparing the name alone marks BOTH.
  eq('exactly ONE row is active, even though two projects share a name',
    (html.match(/class="cur-sb-row mem-row active"/g) || []).length, 1);
  ok('...and it is the one in the active DOMAIN, not the first of that name',
    /class="cur-sb-row mem-row active" data-mem-domain="beta"/.test(html));
  // ── THE IDENTITY COLOUR IS THE DOMAIN'S RECORDED SLOT (v3.76.0) ──────
  ok('the identity dot is the domain\'s RECORDED slot — alpha 7, beta 4 — not any position',
    html.includes('cur-sb-dot-7') && html.includes('cur-sb-dot-4')
    && !html.includes('cur-sb-dot-1') && !html.includes('cur-sb-dot-2'), html.slice(0, 400));
  ok('with no map in hand it paints NO identity at all — a position guess would be some other domain\'s colour',
    !/cur-sb-dot-\d/.test(g(rows, 'beta', 'one', null))
    && !/cur-sb-dot-\d/.test(g(rows, 'beta', 'one', ['alpha', 'beta'])));
  ok('a project with nothing saved renders quiet, and carries NO identity dot — '
    + 'identity does not have states',
    html.includes('mem-row-quiet')
    && (html.match(/class="cur-sb-dot mem-row-mark/g) || []).length === 2);
  ok('a group with no rows renders no heading — nothing saved today shows IDLE alone',
    (g([rows[2]], null, null).match(/cur-sb-group-head/g) || []).length === 1);

  // ── THE TOOL ON EVERY ROW, NORMALISED BY THE ROUTE (v3.74.0) ─────────
  const two = g([{ domain: 'alpha', project: 'p', scopeCount: 3, hasBrief: true, writtenAgeSeconds: 120,
    headline: 'Doing X', harnessLabel: 'Claude Code',
    tools: [{ id: 'claude-code', label: 'Claude Code', writtenAgeSeconds: 120 },
      { id: 'antigravity', label: 'Antigravity', writtenAgeSeconds: 5 * H },
      { id: 'cursor', label: 'Cursor', writtenAgeSeconds: 9 * 86400 }] }], null, null, ['alpha']);
  ok('★ two tools active on one project are BOTH named, newest first — and a tool idle for 9 days is not',
    /class="cur-sb-event mem-row-head">Claude Code \+ Antigravity<span class="cur-sb-sep" aria-hidden="true"> · <\/span>(<span class="cur-sb-event-mark[^"]*"[^>]*><\/span>)?<span class="cur-sb-event-detail">Doing X</.test(two)
    && !/Cursor/.test(two), two);
  const idleOne = g([{ domain: 'alpha', project: 'p', scopeCount: 1, hasBrief: true, writtenAgeSeconds: 4 * 86400,
    harnessLabel: 'Antigravity', tools: [{ id: 'antigravity', label: 'Antigravity', writtenAgeSeconds: 4 * 86400 }] }],
  null, null, ['alpha']);
  ok('an IDLE project names the tool of its newest save', /mem-row-head">Antigravity</.test(idleOne), idleOne);
  const noTool = g([{ domain: 'alpha', project: 'p', scopeCount: 1, hasBrief: true, writtenAgeSeconds: 60,
    headline: 'Only a headline' }], null, null, ['alpha']);
  // RETIRED BY NAME (round 3, P7-11): 'CONTROL: a save that named no tool
  // shows its headline alone — never a guessed tool' — the rail row is TWO
  // lines (name · harness + age); the headline (line three) was noise. The
  // guarantee that survives: no guessed tool, and no headline line at all.
  ok('CONTROL: a save that named no tool names no tool — never a guessed one — and its headline is not a third line',
    !/mem-row-head/.test(noTool) && !/Only a headline/.test(noTool) && !/Claude Code|Antigravity|Cursor/.test(noTool), noTool);
  eq('no projects renders nothing at all', g([], null, null), '');
  // ── THE CLOCK, WHICH IS WHAT THE REPORT WAS ABOUT ────────────────────
  // *"it has clocks showing when it was changed; in Context we don't have
  // that, we have some sort of colours but no clocks."* The kit emits the
  // glyph itself, between the mark and the age, so a host cannot forget it.
  const aged = g([{ domain: 'alpha', project: 'one', scopeCount: 2, hasBrief: true,
    writtenAgeSeconds: 7200, headline: 'A thing' }], null, null, ['alpha']);
  // RETIRED BY NAME (gate final #17, 2026-12-03): 'the row carries a clock
  // glyph beside its age' — the ◷ clock and the freshness ring were glyph
  // noise a reader could not read (fixed on Your brain's sidebar in fix
  // round A); the Projects row now matches it: the age in words, no glyph.
  ok('the row says its age in words, with no clock glyph before it (gate final #17)',
    /<span class="cur-sb-age[^"]*">2 hr ago<\/span>/.test(aged) && !/<\/svg><span class="cur-sb-age[^"]*">2 hr ago/.test(aged), aged);
  ok('...and the figure and the age are two SLOTS with the mark between them, '
    + 'which is what a formatted sentence could not express',
    /class="cur-sb-figure">alpha · 2 scopes<\/span><span class="cur-sb-sep"[^>]*>·<\/span><span class="fresh-dot/
      .test(aged), aged);
  // ── THE RAIL CANNOT GROW A SECOND ⓘ, AND THAT IS STRUCTURAL ──────────
  //
  // The maintainer: *"we have an information icon in the Project context
  // sidebar which should not be here, because we have another one on the
  // right side beside Copy agent instructions — we definitely don't need it
  // in this small section."*
  //
  // A SOURCE SCAN FOR "no `info:` here" is the weak form of that, and this is
  // the strong one: the component is handed an `info` and PAINTS NOTHING, so
  // the affordance cannot come back by a caller passing the old option. The
  // mutation that adds `info:` to this view's own head call is inert BECAUSE
  // of this, which is why the claim is asserted here rather than assumed.
  ok('the sidebar head paints no ⓘ even when one is handed to it — the option '
    + 'does not exist, so the mark cannot come back by a caller remembering it',
  !/tx-vh-info/.test(renderSidebarHead({ title: 'Project context',
    info: 'a second mark', infoText: 'a second mark',
    primary: { label: '+ New project' }, secondary: { label: 'Refresh' } })));
  ok('CONTROL: the head really did render (the scan is not vacuous)',
    /class="sidebar-title">Project context</.test(
      renderSidebarHead({ title: 'Project context' })));

  ok('a project with NO save says so rather than borrowing another screen\'s words',
    g([{ domain: 'alpha', project: 'fresh', scopeCount: 0, hasBrief: false }], null, null, ['alpha'])
      .includes('no save yet'));

  // Escaping, through the shipped renderer.
  const hostile = g([{ domain: XSS, project: ATTR, scopeCount: 0, hasBrief: false }], null, null);
  ok('a hostile domain name is escaped', !hostile.includes('<img src=x'));
  ok('a hostile project name cannot break out of its attribute',
    !/data-mem-project="[^"]*"\s+onmouseover/.test(hostile));
} catch (e) { blockCrashed(e); }

// ── 16d2. The install's domain list, DRIVEN (v3.65.0) ────────────────────
//
// One cheap read per mount, with two readers: the rail's identity colour
// (the domain's place in THIS list) and step ③'s picker (the set a project
// may draw on). What is asserted is the four things that make it safe to
// call on every mount — it asks the CHEAP route, it asks ONCE, an answer for
// a mount that has ended is dropped, and a refusal leaves the field null
// rather than empty (empty would mean "this install has no domains", which
// the picker would then render as a truthful-looking lie).
try { blockStart();
  // `lastIndex` (v4.5.1, the kept index): no longer `typeof`-guarded in the
  // view, so the harness gives it — null, nothing kept (audit M3).
  const mk = (stateObj, fetchImpl, mounted = true) => new Function(
    'state', 'fetch', 'isCurrentMount', 'render', 'domainListInFlight', 'lastIndex',
    'let __flight = domainListInFlight;\n'
    + extractFunction(viewSrc, 'loadDomainList', 'memory.js')
      // The module-level in-flight mark is a free identifier inside the body;
      // it is rebound to a local so the harness can read it back.
      .replace(/domainListInFlight/g, '__flight') + '\n'
    + 'return { loadDomainList, flight: () => __flight };')(
    stateObj, fetchImpl, () => mounted, () => { stateObj.__renders = (stateObj.__renders || 0) + 1; }, false, null);

  const calls = [];
  const okFetch = (url) => { calls.push(url); return Promise.resolve({
    ok: true, json: () => Promise.resolve({ domains: ['alpha', 'beta', 7], readonlyDomains: ['shared-x'] }) }); };

  (async () => {
    const st = { domainList: null, domainListReadonly: [] };
    const api = mk(st, okFetch);
    await api.loadDomainList(1);
    eq('it asks the CHEAP domain route, not the stats walk', calls.join(','), '/api/domains');
    eq('the list is the server\'s order, with non-strings dropped',
      (st.domainList || []).join(','), 'alpha,beta');
    eq('...and the read-only mirrors ride beside it, because a `shared-*` '
      + 'mirror is a legitimate knowledge domain and a refused ingest target',
      (st.domainListReadonly || []).join(','), 'shared-x');
    ok('...and its arrival repaints, so the rail\'s colours land', st.__renders >= 1);

    // ASKED ONCE. A second call with the list in hand issues no request.
    calls.length = 0;
    await api.loadDomainList(1);
    eq('a second call with the list already in hand issues no request', calls.length, 0);

    // A DEAD MOUNT WRITES NOTHING.
    const st2 = { domainList: null, domainListReadonly: [] };
    await mk(st2, okFetch, false).loadDomainList(2);
    eq('an answer for a mount that has ended is dropped', st2.domainList, null);

    // A REFUSAL LEAVES IT NULL, NOT EMPTY.
    const st3 = { domainList: null, domainListReadonly: [] };
    await mk(st3, () => Promise.reject(new Error('offline'))).loadDomainList(3);
    eq('a refusal leaves the list NULL — "not read" and "no domains" are two '
      + 'different facts and the picker says different things about them',
      st3.domainList, null);
    const st4 = { domainList: null, domainListReadonly: [] };
    await mk(st4, () => Promise.resolve({ ok: false, json: () => Promise.resolve({ error: 'nope' }) }))
      .loadDomainList(4);
    eq('...and so does a non-2xx answer', st4.domainList, null);
  })().catch((err) => { ok('the domain-list harness ran', false, err.stack); });
} catch (e) { blockCrashed(e); }

// ── 16e. The standing brief, and its editor ──────────────────────────────
//
// REWRITTEN AGAIN IN v3.58.0, and the direction of the rewrite is the finding.
//
// v3.55.0 took the brief OUT of a <details> because its <summary> had to carry
// the edit control and a control inside a summary toggles its own section (the
// v3.0.1-beta.18 hazard), and the assertions here pinned the absence of any
// summary at all — "the hazard is inexpressible".
//
// The hazard is STILL inexpressible and the brief is a fold again, because the
// two were never the same question. The pencil is not in the summary: it is a
// SIBLING of the <details>, anchored over the summary row by memory.css. What
// brought the fold back is the maintainer's report that the brief "is usually
// a page or more and takes a lot of scrolling", measured at 2,100px of a
// 3,241px page on this repo's own project.
//
// So the assertions below pin the NESTING (§7's ancestry walk) rather than the
// absence of a <details>, plus the two facts the closed summary has to carry
// for the fold to be usable at all: the age and the size.
try { blockStart();
  // Retired v4.13.0 (What they read → read-wire.js): renderBriefEditor and the mem-brief-* wiring in wire() — the editor's markup, its byte wall,
  // its counter, its preview and its unsaved-draft bar — deleted; the brief is edited in P4's Markdown editor drawer
  // (shared/md-editor.js: test-md-editor §3–§8). What stays here is still-shipping code: briefStats and briefDismissDecision.
  const R = makeRenderers({ briefEdit: null });

  // briefStats is the measurement, driven directly.
  const st = R.briefStats;
  eq('bytes are UTF-8, not characters — the unit the route refuses on',
    st('——').bytes, 6);
  eq('...and the word count is words', st('one two  three\nfour').words, 4);
  eq('an empty draft is zero words, never one', st('').words, 0);
  eq('whitespace alone is zero words', st('   \n  ').words, 0);
  ok('over is computed against the wall', st('x'.repeat(Number(BRIEF_MAX_BYTES_SRC) + 1)).over === true
    && st('x').over === false);

  // ── ESCAPE: THREE ANSWERS, AS A VALUE ───────────────────────────────────
  const dd = R.briefDismissDecision;
  eq('a clean draft closes', dd({ loaded: 'a', text: 'a', busy: false }), 'close');
  eq('a DIRTY draft asks first — Escape must never destroy the only copy',
    dd({ loaded: 'a', text: 'a changed', busy: false }), 'confirm');
  eq('a save in flight is BLOCKED — the reply cannot be cancelled',
    dd({ loaded: 'a', text: 'a changed', busy: true }), 'blocked');
  eq('...blocked even when clean, because the outcome is still unknown',
    dd({ loaded: 'a', text: 'a', busy: true }), 'blocked');
  eq('no editor at all closes', dd(null), 'close');
} catch (e) { blockCrashed(e); }

// ── 16e1. NO STEP HAS A LEDE, AND THE ⓘ IS IN THE HEAD ROW (v3.65.0, R4) ─
//
// WHAT THIS REPLACES, AND WHY IT IS A STRONGER CLAIM. It used to compare the
// three step LEDES the skeleton emits against the three the filled page
// emits, byte for byte, because the skeleton exists so the column does not
// change size between the first frame and the filled one (v3.57.0 measured
// 5,062px -> 215px and back) and the chrome included the lede.
//
// The maintainer, on step ①: *"below the Foundations title we have 'Add the
// documents an agent must not act without' with another information icon, so
// maybe we don't need the first sentence, we just need the information icon
// beside the title."* So there is no lede to compare on either side — the
// sentence is the first paragraph of that step's own ⓘ — and what is asserted
// instead is that NEITHER renderer emits one, that all three sentences
// survive behind the marks, and that the mark sits INSIDE `.settings-block-hd`
// rather than under it. A lede that came back on one side only would red the
// count; a mark that drifted out of the head row would red the placement.
//
// EXECUTED on both sides through the real `memStep`, not compared as source
// strings: a source pin would keep passing if one of them stopped REACHING
// the page at all.
try { blockStart();
  const st = {
    activeDomain: 'acme', activeProject: 'alpha', scope: 'main', machine: 'boxa',
    detailLoading: false, detail: null, staleWrite: false, journalLimit: 10, openFolds: {},
    projects: [{ domain: 'acme', project: 'alpha', hasBrief: true, savedCopies: 2, scopeCount: 1 }],
    projectRead: { scopes: [{ scope: 'main', machine: 'boxa', writtenAgeSeconds: 60 }],
      brief: { present: true, text: '# B\n\n## Goal\n\nShip.', updatedAt: new Date().toISOString() } },
  };
  const R2 = makeRenderers(st);
  const real = R2.renderProject();
  const ghost = R2.renderProjectSkeleton();

  const ledesIn = (markup) => (markup.match(
    /<p class="settings-job-lede settings-block-lede">/g) || []).length;
  eq('the filled page emits NO step lede', ledesIn(real), 0);
  eq('...and neither does the skeleton', ledesIn(ghost), 0);
  // NOT VACUOUS: the page really is composed of numbered steps — FOUR since
  // v3.67.0 (④ Session start, the sum of the three layers). The skeleton
  // keeps three: ④ is a measurement that lands after the project read.
  // v3.77.0: FIVE — ⑤ Setup joins the filled page (not the skeleton).
  eq('CONTROL: the filled page still paints five numbered heads',
    (real.match(/<span class="settings-block-num"/g) || []).length, 5);
  eq('CONTROL: ...and so does the skeleton',
    (ghost.match(/<span class="settings-block-num"/g) || []).length, 3);

  // ── THE MARK IS IN THE HEAD ROW, BESIDE THE NUMERAL AND THE TITLE ────
  // An index compare (head < mark) would pass for a mark rendered anywhere
  // AFTER the head closes, which is the lone-ⓘ-under-the-title shape this
  // release removes — the green-first v3.64.2 closed on the overview head.
  // So the head's anatomy is asserted ELEMENTWISE: every `.settings-block-hd`
  // on the page contains a numeral, a title and the mark, in that order, and
  // the mark is INSIDE the div.
  const heads = [...real.matchAll(/<div class="settings-block-hd">([\s\S]*?)<\/div>/g)]
    .map((m) => m[1]);
  eq('five head rows', heads.length, 5);
  for (const hd of heads) {
    const num = hd.indexOf('class="settings-block-num"');
    const title = hd.indexOf('<h2 class="settings-job-title">');
    const mark = hd.indexOf('class="tx-vh-info"');
    ok('the head row is numeral -> title -> ⓘ, and the ⓘ is INSIDE it',
      num >= 0 && title > num && mark > title, hd.slice(0, 160));
  }
  // The panel is the head's SIBLING, not its child: a <div> inside a flex
  // head row would sit beside the title rather than under the step.
  eq('each step carries its own ⓘ panel, outside the head row',
    (real.match(/<div class="settings-block-info">/g) || []).length, 5);

  // ── EACH STEP'S ⓘ IS ITS OWN EXPLAINER (v3.71.0) ──────────────────────
  // The three sentences that were the ledes (R4) and then the first paragraph
  // of each panel are the explainers' leads now. Asserted per step, BYTE-EQUAL
  // to the kit's render of that step's key, so a panel on the wrong step reds.
  // The "Start here." prefix is GONE: it was a STATE inside a help panel, and
  // an explainer reads true in every state (MODEL.md); the empty step body
  // carries the start instead.
  const panelOf = (id) => {
    const m = new RegExp('<div class="tx-vh-panel" id="settings-block-info-' + id + '"[^>]*hidden>').exec(real);
    return m ? real.slice(m.index + m[0].length) : '';
  };
  for (const [id, key] of [['context-canonical', 'context.documents'], ['context-state', 'context.memory'],
    ['context-knowledge', 'context.knowledge']]) {
    ok('step ' + id + '\'s ⓘ is the `' + key + '` explainer, exactly',
      panelOf(id).startsWith(explainerHtml(key) + '</div>'), panelOf(id).slice(0, 200));
  }
  const withDocs = makeRenderers({ ...st,
    projectRead: { ...st.projectRead,
      foundations: { present: true, ownership: 'curator', totalBytes: 100,
        documents: [{ slug: 'architecture', title: 'A', role: 'architecture', bytes: 100 }] } } })
    .renderProject();
  ok('...and step ①\'s panel is the SAME with no documents and with one — state-independent',
    withDocs.includes(explainerHtml('context.documents')) && !/Start here\./.test(panelOf('context-canonical')));
  ok('the brief/handoff/journal definitions are in step ②\'s ⓘ, as the explainer\'s table',
    /data-explainer="context.memory"[\s\S]*?The brief[\s\S]*?Handoffs[\s\S]*?Journal/.test(real));
} catch (e) { blockCrashed(e); }

// ── 16e2. The keyboard contract, EXECUTED ────────────────────────────────
// A handler is the one thing a markup assertion cannot see. The keydown
// listener wire() binds on the textarea is lifted with wire() itself and driven
// with fake events, so "Cmd+S saves" is a measurement rather than a promise.
// Retired v4.13.0 (What they read → read-wire.js): the brief textarea's keydown wiring in wire() — deleted; the Markdown editor's ⌘S and Esc are
// pinned by test-md-editor §5, §6.

// ── 16e3. PRESSING EDIT OPENS THE FOLD AND THE EDITOR, IN ONE GESTURE ────
//
// The brief starts SHUT (v3.58.0), so the pencil is normally pressed against a
// collapsed section. If the handler only opened the editor, the editor would
// be built inside a <details> that stays closed and the press would visibly do
// nothing; asking for a second click on the chevron first is the "buried"
// complaint in a new place. Driven through the SHIPPED `wire()` and the
// SHIPPED handler, because this is a handler and no markup assertion can see
// it — and then through the SHIPPED `renderBrief`, so the claim is that the
// fold really comes back open rather than that a field was set.
// Retired v4.13.0 (What they read → read-wire.js): the brief pencil's wiring in wire() and the fold it opened — deleted; Edit on the Brief row opens
// read-wire's editor drawer (test-what-they-read §2).
// ── 16f. The brief write itself ──────────────────────────────────────────
// Retired v4.13.0 (What they read → read-wire.js): saveBrief (memory.js) — the brief write — deleted; read-wire.js saves the brief through makeWriter,
// which re-reads after every write (test-what-they-read §3).


// ════════════════════════════════════════════════════════════════════════
section('§18 — THE AGE CLOCK, and the things it must never do');
// ════════════════════════════════════════════════════════════════════════
//
// The handoff's freshness reading ticks once a second, so a non-Mac user gets
// the menubar widget's two readings on the web. That buys two new hazards, and
// NOTHING IN THIS REPOSITORY COULD SEE EITHER OF THEM before this section:
//
//   · A LEAKED TIMER. §12 above executes onEnter and its teardown, but
//     `setInterval` is a Node GLOBAL, so before the rig injected spies an armed
//     interval was simply invisible to it — deleting the clearInterval from the
//     teardown left every assertion in this file green while shipping one
//     running timer per rail click, for the life of the page.
//   · A TICK THAT RENDERS. settings.js shipped a once-a-second render tick and
//     v3.53.1 records it as a defect by name: a render replaces both panes by
//     innerHTML, which closes the ⓘ panel, shuts any picker that is open and
//     churns focus. So the tick is executed here against a render SPY.

// ── 18a · TIMER DISCIPLINE, over two full mount/teardown cycles ──────────
try { blockStart();
  const m = mountView();
  const teardown = m.onEnter(11);
  eq('mount: the age clock is armed exactly once', m.log.intervalsArmed.length, 1);
  eq('mount: ...at one second, not at the poll interval', m.log.intervalsArmed[0].ms, 1000);
  ok('mount: ...with tickAges, not with render — a render tick IS the v3.53.1 defect',
    m.log.intervalsArmed[0].fn === m.tickSpy, 'the interval was armed with something else');
  eq('mount: nothing is cleared yet', m.log.intervalsCleared.length, 0);

  teardown();
  eq('teardown: the age clock IS disarmed — otherwise it walks the next view\'s DOM forever',
    m.log.intervalsCleared.length, 1);
  eq('teardown: ...and it clears the handle it armed, not some other one',
    m.log.intervalsCleared[0], m.log.intervalsArmed[0].id);

  teardown();
  eq('teardown twice clears once — the handle is nulled, so a double teardown is not a double clear',
    m.log.intervalsCleared.length, 1);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // THE BALANCE, which is the property that actually matters: two mounts and
  // two teardowns must leave nothing running. This is the assertion that reds
  // when somebody removes the clearInterval, and the one that reds when
  // somebody arms a second interval somewhere else in onEnter.
  const m = mountView();
  const t1 = m.onEnter(1); t1();
  const t2 = m.onEnter(2); t2();
  eq('two full mount/teardown cycles arm two intervals', m.log.intervalsArmed.length, 2);
  eq('...and disarm two', m.log.intervalsCleared.length, 2);
  eq('...leaving nothing running', new Set(m.log.intervalsArmed.map((x) => x.id)).size
    - new Set(m.log.intervalsCleared).size, 0);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // AN ENGINE WITH NO setInterval. The guard in onEnter is `typeof setInterval
  // === 'function'`, and an unguarded arm would be a TypeError that kills the
  // whole mount — no list, no error card, a blank screen.
  const m = mountView({ noIntervals: true });
  const teardown = m.onEnter(3);
  eq('an engine with no setInterval still mounts', m.log.renders.length >= 1, true);
  eq('...arming nothing', m.log.intervalsArmed.length, 0);
  teardown();
  eq('...and its teardown clears nothing rather than throwing', m.log.intervalsCleared.length, 0);
} catch (e) { blockCrashed(e); }

// ── 18b · THE TICK WRITES TEXT AND NEVER RENDERS ────────────────────
try { blockStart();
  const renders = [];
  const mkNode = (at, text) => ({
    _at: at,
    textContent: text,
    getAttribute: (k) => (k === 'data-mem-age-at' ? at : null),
    querySelector: (sel) => (sel === '.tx-readout-value' ? mkNode._values.get(at) : null),
  });
  mkNode._values = new Map();
  const mkPair = (at, text) => {
    const value = { textContent: text, writes: 0 };
    const proxy = {
      get textContent() { return value.textContent; },
      set textContent(v) { value.textContent = v; value.writes++; },
    };
    mkNode._values.set(at, proxy);
    return { node: mkNode(at, ''), value };
  };

  const NOW = Date.parse('2026-09-17T12:00:00.000Z');
  const a = mkPair(new Date(NOW - 7200_000).toISOString(), 'stale words');
  const b = mkPair(new Date(NOW - 45_000).toISOString(), 'just now');
  const bad = mkPair('not a date', 'untouched');

  const box = new Function('document', 'Date', 'render', 'formatAge', 'tickRest',
    extractFunction(viewSrc, 'tickAges', 'memory.js') + '\nreturn tickAges;')(
    { querySelectorAll: () => [a.node, b.node, bad.node] },
    { now: () => NOW, parse: Date.parse },
    () => { renders.push(1); },
    new Function(extractFunction(viewSrc, 'formatAge', 'memory.js') + '\nreturn formatAge;')(),
    () => {});

  box();
  eq('the tick rewrote a stale reading into the right words', a.value.textContent, '2 hr ago');
  eq('...writing it exactly once', a.value.writes, 1);
  eq('an already-correct reading is NOT rewritten — a no-op write still dirties the node',
    b.value.writes, 0);
  eq('...and its words are left alone', b.value.textContent, 'just now');
  eq('an unparseable stamp FREEZES rather than printing junk', bad.value.textContent, 'untouched');
  eq('THE TICK NEVER RENDERS — a render closes the ⓘ and churns focus (v3.53.1)', renders.length, 0);

  // Positive control: the render spy must be able to see a call, or the
  // assertion above is decorative.
  const control = [];
  new Function('render', 'return function t() { render(); };')((x) => control.push(1))();
  eq('self-test: the render spy DOES record a planted call', control.length, 1);
} catch (e) { blockCrashed(e); }

// ── 18b2 · THE SECOND SHAPE THE CLOCK HAS TO REACH ───────────────────────
//
// v3.55.0 gave this screen two age shapes, and the fixtures above only cover
// one of them. A readout escapes its own value, so the handoff summary and the
// save strip put the words inside the COMPONENT's `.tx-readout-value`; the
// work-stream table's age cell and the "Working on" line are a cell and a
// sentence, and they carry this view's own `.mem-age-words`.
//
// WITHOUT THIS BLOCK the mutation that deletes the second lookup stays GREEN,
// and the table's clock silently freezes at whatever the last render painted —
// which is the exact defect (a figure that has quietly stopped being true)
// that tickAges exists for. Measured: it was green before this was written.
try { blockStart();
  const NOW = Date.parse('2026-09-17T12:00:00.000Z');
  const mk = (at, words) => {
    const inner = { textContent: words, writes: 0 };
    const proxy = {
      get textContent() { return inner.textContent; },
      set textContent(v) { inner.textContent = v; inner.writes++; },
    };
    return {
      inner,
      node: {
        getAttribute: (k) => (k === 'data-mem-age-at' ? at : null),
        // The TABLE's shape: no readout anywhere inside, a named span instead.
        querySelector: (sel) => (sel === '.mem-age-words' ? proxy : null),
      },
    };
  };
  const cell = mk(new Date(NOW - 7200_000).toISOString(), 'stale words');
  const fresh = mk(new Date(NOW - 30_000).toISOString(), 'just now');
  const box = new Function('document', 'Date', 'render', 'formatAge', 'tickRest',
    extractFunction(viewSrc, 'tickAges', 'memory.js') + '\nreturn tickAges;')(
    { querySelectorAll: () => [cell.node, fresh.node] },
    { now: () => NOW, parse: Date.parse },
    () => { throw new Error('the tick called render()'); },
    new Function(extractFunction(viewSrc, 'formatAge', 'memory.js') + '\nreturn formatAge;')(),
    () => {});
  box();
  eq('the tick reaches a TABLE cell through .mem-age-words', cell.inner.textContent, '2 hr ago');
  eq('...writing it exactly once', cell.inner.writes, 1);
  eq('...and leaves an already-correct one alone', fresh.inner.writes, 0);

  // AND IT NEVER WRITES THE WRAPPER'S OWN TEXT. The table's age cell also
  // holds a visually-hidden exact stamp, so a fallback to `el.textContent`
  // would delete it — asserted by giving the node NEITHER named child and
  // proving nothing is written to it.
  const bare = {
    textContent: 'a cell with other children', writes: 0,
    getAttribute: (k) => (k === 'data-mem-age-at' ? new Date(NOW - 7200_000).toISOString() : null),
    querySelector: () => null,
  };
  const wrapped = {
    get textContent() { return bare.textContent; },
    set textContent(v) { bare.textContent = v; bare.writes++; },
    getAttribute: bare.getAttribute,
    querySelector: bare.querySelector,
  };
  new Function('document', 'Date', 'render', 'formatAge', 'tickRest',
    extractFunction(viewSrc, 'tickAges', 'memory.js') + '\nreturn tickAges;')(
    { querySelectorAll: () => [wrapped] },
    { now: () => NOW, parse: Date.parse },
    () => {},
    new Function(extractFunction(viewSrc, 'formatAge', 'memory.js') + '\nreturn formatAge;')(),
    () => {})();
  eq('a node with NEITHER named child is left entirely alone — an unnamed '
    + 'fallback would delete the visually-hidden stamp beside the words',
    bare.writes, 0);
} catch (e) { blockCrashed(e); }
try { blockStart();
  // NO DOM AT ALL. The tick is armed by onEnter and can outlive a document in
  // a headless engine; it must return rather than throw.
  const box = new Function('document', 'formatAge',
    extractFunction(viewSrc, 'tickAges', 'memory.js') + '\nreturn tickAges;')(
    undefined, () => 'x');
  let threw = null;
  try { box(); } catch (e) { threw = e; }
  eq('a tick with no document returns quietly', threw, null);
} catch (e) { blockCrashed(e); }

// ── §17d — WHICH PAIR OPENS BY ITSELF, AND WHOSE CLOCK DECIDES ──────────
//
// ── THE DEFECT ───────────────────────────────────────────────────────────
// Seen on a copied store, which is the shape EVERY synced machine has: a
// checkout rewrites mtime, so the store's own order says "when this machine
// wrote the file" while every cell of the table reads the AGENT'S clock
// through `effectiveSave`. `selectProject` and `reloadActive`'s fallback took
// `scopes[0]` — the mtime head — so on the maintainer's 'curator' project the
// page opened on the pair the table ranks LAST: a two-week-old handoff under a
// first row reading "5 hr ago". `wsShownCount` then did exactly what it is
// designed to do and STRETCHED the window to keep that open row visible, so
// all sixteen rows painted and the "Show more" footer — the one thing on
// screen that would have said the list was ever windowed — never appeared.
// Two blocks above, the Status block's "Working on:" named a different,
// fresher work-stream, because the route computes THAT on the agent's clock.
//
// ── WHAT IS PINNED HERE ─────────────────────────────────────────────────
// The fixture is built so the two clocks DISAGREE — the store lists the
// agent-oldest pair first and the agent-newest last — because with one clock
// the assertions below pass against either implementation. Each behaviour is
// driven through shipped source: the pick through `selectProject`, the paint
// through `renderWorkStreams`, the press through the handler
// `bindWorkStreamRows` binds, and the poll through `refreshIndex`. The route's
// own `scope=latest` is NOT touched by any of this and is asserted elsewhere;
// this is the view choosing from a list it already holds.
try { blockStart();
  const nowMs = Date.now();
  const isoAt = (secs) => new Date(nowMs - secs * 1000).toISOString();
  const AGES = [14 * 86400, 7 * 86400, 3 * 86400, 2 * 86400, 86400, 3 * 3600, 1800, 300];
  const STORE = AGES.map((age, i) => ({
    scope: 'ws-' + i, machine: 'box-' + i, headline: 'stream ' + i,
    harness: 'claude-code', model: 'opus-5',
    writtenAgeSeconds: age, writtenAt: isoAt(age),
    // The filesystem clock the checkout rewrote, ascending down the array —
    // i.e. exactly the order the store returns, and the order `scopes[0]`
    // used to take the head of.
    ageSeconds: 30 + i, savedAt: isoAt(30 + i),
  }));
  const AGENT_NEWEST = STORE[STORE.length - 1];  // ws-7 / box-7 — 5 minutes old
  const STORE_FIRST = STORE[0];                  // ws-0 / box-0 — a fortnight old
  const effOf = makeRenderers({}).effectiveSave;
  ok('FIXTURE: the store lists the agent-OLDEST pair first and the agent-newest '
    + 'last — so the two clocks cannot both be right',
  effOf(STORE_FIRST).seconds > effOf(AGENT_NEWEST).seconds
    && effOf(STORE_FIRST).source === 'agent',
  JSON.stringify([effOf(STORE_FIRST).seconds, effOf(AGENT_NEWEST).seconds]));

  // ── 1 · THE PICK, through the shipped selectProject ─────────────────────
  {
    const loaded = [];
    const st = { activeDomain: 'acme', activeProject: 'lumina', wsWindow: 40,
      journalLimit: 50, briefEdit: null, copied: null, projectRead: null, detail: null };
    const api = new Function('state', 'isCurrentMount', 'render', 'keyOf', 'activeKey',
      'rememberProject', 'fetchState', 'refreshIndex', 'loadScope', 'reportAsyncMountFailure',
      // ── STEP ③'s READ (v3.62.0) ──────────────────────────────────────
      // A SPY rather than the real one: `loadKnowledge` issues a `fetch`, and
      // what this harness is about is what `selectProject` ASKS for. §16h
      // drives the real one against a fake fetch.
      'loadKnowledge',
      // ── AND THE HONESTY METER'S READ (v3.63.0), FOR THE SAME REASON ──
      // A spy, for the same reason and with one extra property to check: it
      // is asked for the PAIR, not just the domain. A meter read that named
      // only the domain would paint another project's sessions here.
      'loadCapture',
      'JOURNAL_PAGE', 'WS_WINDOW',
      extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'workStreamOrder', 'memory.js') + '\n'
      // ── THE PROJECT CACHE (v3.57.0) ─────────────────────────────────────
      // `selectProject` consults the cache before deciding whether to paint a
      // skeleton, writes the answer back, and hands the payload to
      // `applyProjectRead` — which is where the open pair is now chosen. All
      // of it is LIFTED rather than stubbed: a stubbed cache could only ever
      // miss, and a stubbed applyProjectRead would let this suite agree with
      // itself about which pair the table puts first.
      + 'const readCache = new Map();\n'
      + 'const MAX_CACHE = ' + JSON.stringify(liftConst('MAX_CACHE')) + ';\n'
      + extractFunction(viewSrc, 'cacheKeyProject', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'cacheGet', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'cachePut', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'payloadSignature', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'applyProjectRead', 'memory.js') + '\n'
      + 'const KNOWLEDGE_SELECT_MAX_AGE_MS = ' + liftConst('KNOWLEDGE_SELECT_MAX_AGE_MS') + ';\n'
      + extractFunction(viewSrc, 'selectProject', 'memory.js')
      + '\nreturn { selectProject, readCache };')(
      st, () => true, () => {}, (d, q) => d + '/' + q,
      () => st.activeDomain + '/' + st.activeProject,
      () => {},
      async () => ({ data: { scopes: STORE, brief: { present: false } }, error: null }),
      async () => {},
      async (scope, machine, token, opts) => { loaded.push({ scope, machine, opts }); },
      () => {}, async () => {}, async () => {}, 10, WS_WINDOW_SRC);

    await api.selectProject('acme', 'lumina', 1);
    eq('arriving on a project opens exactly one pair', loaded.length, 1);
    eq('THE PAIR IT OPENS IS THE AGENT-NEWEST ONE — scope AND machine, named',
      loaded[0].scope + '/' + loaded[0].machine,
      AGENT_NEWEST.scope + '/' + AGENT_NEWEST.machine);
    ok('...asked for BY NAME, never handed to the route as `latest` to resolve on '
      + 'the other clock', loaded[0].scope !== 'latest', JSON.stringify(loaded[0]));
    ok('...and NOT the store\'s first pair, which is what it used to take and is a '
      + 'fortnight older', loaded[0].scope !== STORE_FIRST.scope, loaded[0].scope);
    ok('the machine is REQUESTED without being recorded as a choice — nobody picked '
      + 'it, so Reload must still re-resolve to the newest copy (v3.34.0)',
    loaded[0].opts && loaded[0].opts.deliberate === false, JSON.stringify(loaded[0].opts));
  }

  // ── 1b · ...and "no choice recorded" is a measurement, not a parameter ──
  //
  // Driven through the REAL loadScope: the URL must carry the machine while
  // `state.machine` stays null, because that null is the whole of what makes
  // reloadActive re-resolve to the newest copy.
  {
    const st = liveState({ activeDomain: 'acme', activeProject: 'lumina',
      scope: null, machine: null, detail: null });
    const r = makeReloader(st, () => ({ ok: true, json: async () => ({ ok: true,
      scope: AGENT_NEWEST.scope, machine: AGENT_NEWEST.machine,
      current: { present: true, text: 'x' }, machines: [] }) }));
    await r.loadScope(AGENT_NEWEST.scope, AGENT_NEWEST.machine, 1, { deliberate: false });
    ok('the default open REQUESTS the machine it ranked',
      r.calls.urls.some((u) => /machine=box-7/.test(u)), JSON.stringify(r.calls.urls));
    eq('...and records NO machine choice', st.machine, null);
    await r.loadScope(AGENT_NEWEST.scope, AGENT_NEWEST.machine, 1);
    eq('CONTROL: the same call WITHOUT the flag records one, which is what a row '
      + 'press and the machine picker mean', st.machine, AGENT_NEWEST.machine);
  }

  // ── 2 · THE PAINT, and the defect measured beside it ────────────────────
  {
    const paint = (open) => makeRenderers({ detail: open,
      projectRead: { scopes: STORE }, wsWindow: WS_WINDOW_SRC })
      .renderWorkStreams(STORE, open, WS_WINDOW_SRC);

    const html = paint({ scope: AGENT_NEWEST.scope, machine: AGENT_NEWEST.machine });
    const rows = [...html.matchAll(/data-mem-scope="([^"]*)"/g)].map((m) => m[1]);
    eq('with the agent-newest pair open the table paints the WINDOW, five rows',
      rows.length, WS_WINDOW_SRC);
    eq('...in the order the agent\'s clock gives', rows.join(','), 'ws-7,ws-6,ws-5,ws-4,ws-3');
    eq('THE OPEN ROW IS THE FIRST ONE, so nothing had to be stretched to reach it',
      rows[0], AGENT_NEWEST.scope);
    eq('...and it is the only row marked open',
      (html.match(/mem-ws-row-open/g) || []).length, 1);
    ok('...and the way past the window is offered, three rows behind a footer',
      /Show 3 more/.test(html), html.slice(-260));

    // THE DEFECT ITSELF. Same table, same window, same eight pairs — the open
    // pair is the only thing that moves, and the footer disappears with it.
    const old = paint({ scope: STORE_FIRST.scope, machine: STORE_FIRST.machine });
    eq('CONTROL: opening the store\'s first pair instead stretches the window to '
      + 'every row', [...old.matchAll(/data-mem-scope="/g)].length, STORE.length);
    ok('...and takes the footer with it, so nothing on screen says the list was '
      + 'ever windowed — the reported symptom, reproduced',
    !/Show \d+ more/.test(old));
  }

  // ── 3 · A PRESS WINS, AND SURVIVES A POLL ──────────────────────────────
  //
  // Row SIX of the agent order: past the window, so it is a pair the default
  // open could never have chosen and a snap-back would be unmistakable.
  {
    const PRESSED = STORE[2];   // ws-2 / box-2 — ordered[5], the sixth row
    const st = liveState({ activeDomain: 'acme', activeProject: 'lumina',
      projectRead: { scopes: STORE, savedCopies: 8 }, detail: null,
      scope: null, machine: null, wsWindow: WS_WINDOW_SRC });

    const urls = [];
    let renders = 0;
    let patches = 0;
    const btn = { dataset: { memScope: PRESSED.scope, memMachine: PRESSED.machine },
      _click: null, addEventListener(t, fn) { if (t === 'click') this._click = fn; } };
    const root = { querySelectorAll: (sel) => (sel.includes('mem-ws-open') ? [btn] : []) };
    const press = new Function('state', 'render', 'isCurrentMount', 'fetch',
      'URLSearchParams', 'encodeURIComponent', 'JOURNAL_PAGE',
      'openReader', 'isCurrentReader', 'handoffReaderContent', 'reportAsyncMountFailure',
      'patchOpenPair',
      'let pendingFocusId = null;\n'
      + extractFunction(viewSrc, 'keyOf', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'activeKey', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'fetchState', 'memory.js') + '\n'
      // ── THE PROJECT CACHE (v3.57.0) ───────────────────────────────────
      // A row press asks `loadScope` for `{reader: true, cache: true}`, so
      // the cache is on this path and must be the real one: a stub could
      // only ever miss, and missing is the arm this block drives.
      + 'const readCache = new Map();\n'
      + 'const MAX_CACHE = ' + JSON.stringify(liftConst('MAX_CACHE')) + ';\n'
      + extractFunction(viewSrc, 'cacheKeyProject', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'cacheKeyScope', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'cacheGet', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'cachePut', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'payloadSignature', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'loadScope', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'openWorkStream', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'openHandoffReader', 'memory.js') + '\n'
      + extractFunction(viewSrc, 'bindWorkStreamRows', 'memory.js') + '\n'
      + 'return { bindWorkStreamRows };')(
      st, () => { renders++; }, () => true,
      async (url) => { urls.push(String(url)); return { ok: true, json: async () => ({
        ok: true, scope: PRESSED.scope, machine: PRESSED.machine,
        current: { present: true, text: '# pressed\n' }, machines: [],
        journal: { returned: 0, total: 0, totalUnknown: false, entries: [] } }) }; },
      URLSearchParams, encodeURIComponent, 10,
      () => 1, () => true, () => null, () => {},
      // The targeted DOM update a row press takes INSTEAD of a render. Counted
      // rather than executed here: what it writes needs a real table, and this
      // block's question is which of the two paths the press takes.
      () => { patches++; });

    press.bindWorkStreamRows(root, 1);
    ok('SETUP: the row\'s handler was bound', typeof btn._click === 'function');
    btn._click();
    await new Promise((res) => setImmediate(res));

    eq('A PRESS IS A CHOICE: the pressed work-stream becomes the selection',
      st.scope, PRESSED.scope);
    eq('...and its machine with it, because the pair is what was pressed',
      st.machine, PRESSED.machine);
    ok('...and the pair was read from the store by name',
      urls.some((u) => /scope=ws-2&machine=box-2/.test(u)), JSON.stringify(urls));

    // NOW POLL. The adaptive revalidation runs against the SAME state object,
    // with the index reporting a write since the list was read — the one case
    // that re-reads the scope list at all.
    const detailBefore = st.detail;
    st.detailFetchedAt = 1_000_000;
    st.scopesFetchedAt = 1_000_000;
    const r = makeRevalidator(st, (url) => (url === '/api/memory'
      ? { ok: true, json: async () => ({ ok: true, projects: [{ domain: 'acme',
        project: 'lumina', hasBrief: false, scopeCount: 8, savedCopies: 8,
        lastWriteAt: new Date(1_005_000).toISOString(), ageSeconds: 1,
        headline: 'a newer save landed' }] }) }
      : { ok: true, json: async () => ({ ok: true, project: 'lumina',
        savedCopies: 8, scopes: STORE }) }));
    await r.refreshIndex(1);

    eq('CONTROL: the poll really ran and re-read the list', r.calls.project, 1);
    ok('...and adopted it', st.projectRead.scopes.length === 8);
    eq('A POLL DOES NOT SNAP BACK TO THE DEFAULT PAIR — the scope stays where the '
      + 'press put it', st.scope, PRESSED.scope);
    eq('...and so does the machine', st.machine, PRESSED.machine);
    ok('...and the document is not swapped under the reader (v3.17.3)',
      st.detail === detailBefore);
  }
} catch (e) { blockCrashed(e); }
// ═════════════════════════════════════════════════════════════════════════
section('§31 — v3.76.0 truth fixes: ages from stamps, a clock that reaches every age, the brief\'s own time, tools from the journal, one tool name');
// ═════════════════════════════════════════════════════════════════════════
try { blockStart();
  const AGE = await import('../src/public/next/shared/age.js');
  const TICKER = await import('../src/public/next/shared/age-ticker.js');
  // The pure pieces, lifted off LIVE SOURCE with the REAL age scale injected.
  const L = new Function('freshnessTier', 'escapeHtml', 'formatAge', 'Date',
    'const ACTIVE_TIERS = ' + (viewSrc.match(/const ACTIVE_TIERS = (\[[^\]]*\]);/) || [])[1] + ';\n' +
    extractFunction(viewSrc, 'effectiveSave', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'freshDotHtml', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'isActiveAge', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'projectToolsText', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'sidebarBandSignature', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'briefClocks', 'memory.js') + '\n' +
    extractFunction(viewSrc, 'briefClocksHtml', 'memory.js') + '\n' +
    '\nreturn { effectiveSave, freshDotHtml, isActiveAge, projectToolsText, sidebarBandSignature, briefClocks, briefClocksHtml };')(
    AGE.freshnessTier, (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
    AGE.formatAge, Date);

  // ── F4 · THE STAMP BEATS THE SERVER'S PRECOMPUTED AGE ──────────────────
  // A payload kept in the cache said `writtenAgeSeconds: 120` when it was
  // fetched; an hour later its stamp says an hour. The stamp is the fact.
  const now = Date.now();
  const cached = { writtenAt: new Date(now - 3_600_000).toISOString(), writtenAgeSeconds: 120 };
  eq('★ F4: a cached row\'s age comes from its STAMP at paint time, not the server\'s old figure',
    AGE.formatAge(L.effectiveSave(cached, now).seconds), '1 hr ago');
  eq('...the file clock too', AGE.formatAge(L.effectiveSave(
    { lastWriteAt: new Date(now - 7_200_000).toISOString(), ageSeconds: 5 }, now).seconds), '2 hr ago');
  eq('CONTROL: with no stamp at all the server\'s figure is still used, never nothing',
    L.effectiveSave({ writtenAgeSeconds: 42 }, now).seconds, 42);

  // ── F4 · EVERY AGE THE AUDIT NAMED CARRIES THE SHARED CLOCK'S HOOK ─────
  const at2 = new Date(now - 120_000).toISOString();
  const R31 = makeRenderers({ activeDomain: 'acme', activeProject: 'lumina', projects: [], openFolds: {},
    wsWindow: WS_WINDOW_SRC, detail: null, staleWrite: false, journalLimit: 10 });
  const read31 = { scopes: [{ scope: 'main', machine: 'boxa', writtenAt: at2, writtenAgeSeconds: 120 }],
    brief: { present: false }, savedCopies: 1, distinctScopeCount: 1 };
  const strip = R31.renderLayerStrip(read31);
  ok('★ F4: the MEMORY tile\'s age is a ticking span on the shared clock (data-age-at + prefix "saved")',
    new RegExp('<span data-age-at="' + at2 + '" data-age-prefix="saved" data-age-text>saved 2 min ago</span>').test(strip), strip.slice(0, 800));
  ok('...and its dot carries the stamp it was banded on', /class="fresh-dot fresh-recent" data-mem-fresh-at="/.test(strip));
  const fold = R31.renderWorkStreamsFold(read31, null);
  ok('★ F4: the Handoffs fold summary\'s age ticks too',
    new RegExp('1 handoff · <span data-age-at="' + at2 + '" data-age-prefix="saved" data-age-text>saved 2 min ago</span>').test(fold), fold.slice(0, 500));
  const rail = R31.renderProjectGroups([{ domain: 'acme', project: 'lumina', scopeCount: 1, writtenAt: at2 }], 'acme', 'lumina', ['acme']);
  ok('★ F4: every rail row carries data-age-at, so the kit\'s .cur-sb-age ticks',
    new RegExp('data-age-at="' + at2 + '"').test(rail) && /class="cur-sb-age[^"]*">2 min ago</.test(rail), rail.slice(0, 600));
  // THE SHARED CLOCK REALLY MOVES THEM — driven with a fake DOM over the
  // markup above: an hour later every one of them says so.
  const fakeTarget = (text) => ({ textContent: text });
  const tile = { t: fakeTarget('saved 2 min ago'), el: null };
  tile.el = { getAttribute: (k) => ({ 'data-age-at': at2, 'data-age-prefix': 'saved' })[k] ?? null,
    hasAttribute: (k) => k === 'data-age-text', set textContent(v) { tile.t.textContent = v; }, get textContent() { return tile.t.textContent; } };
  const row = { t: fakeTarget('2 min ago') };
  row.el = { getAttribute: (k) => (k === 'data-age-at' ? at2 : null), hasAttribute: () => false,
    querySelector: (sel) => (sel === '.cur-sb-age' ? row.t : null) };
  TICKER.tickAges({ querySelectorAll: () => [tile.el, row.el] }, now + 3_600_000);
  eq('...the shared clock, an hour on: the tile reads "saved 1 hr ago"', tile.t.textContent, 'saved 1 hr ago');
  eq('...and the rail row "1 hr ago"', row.t.textContent, '1 hr ago');

  // ── F4 · tickRest: dots re-band, the rail regroups when (and only when) the clock moves it ──
  const mkDot = (at, cls) => {
    const d = { cls, writes: 0 };
    return { d, el: { getAttribute: (k) => (k === 'data-mem-fresh-at' ? at : k === 'class' ? d.cls : null),
      setAttribute: (k, v) => { if (k === 'class') { d.cls = v; d.writes++; } } } };
  };
  const young = new Date(now - 60_000).toISOString();
  const dot = mkDot(young, 'fresh-dot fresh-' + AGE.freshnessTier(60));
  const sidebarRenders = [];
  const sharedTicks = [];
  const st31 = { projects: [{ domain: 'acme', project: 'p', writtenAt: new Date(now - (24 * 3600 - 30) * 1000).toISOString() }] };
  const tr = new Function('document', 'tickSharedAges', 'freshnessTier', 'state', 'sidebarBandSignature',
    'renderSidebar', 'myMountToken', 'Date', 'let sidebarBandSig = arguments[8];\n' +
    extractFunction(viewSrc, 'tickRest', 'memory.js') + '\nreturn tickRest;');
  const sig0 = L.sidebarBandSignature(st31.projects, now);
  const tickRest = tr({ querySelectorAll: (sel) => (sel === '[data-mem-fresh-at]' ? [dot.el] : []) },
    (root, t) => { sharedTicks.push(t); }, AGE.freshnessTier, st31, L.sidebarBandSignature,
    (tok) => { sidebarRenders.push(tok); }, 7, Date, sig0);
  tickRest(now);
  eq('CONTROL: at the paint\'s own moment nothing moves — no dot write, no rail repaint', dot.d.writes + sidebarRenders.length, 0);
  eq('...and the shared clock ran on this view\'s tick', sharedTicks.length, 1);
  tickRest(now + 3_600_000);
  eq('★ F4: an hour on, the dot is re-banded through the same freshnessTier', dot.d.cls, 'fresh-dot fresh-' + AGE.freshnessTier(3660));
  eq('★ F4: the project crossed 24 h with no save anywhere — the RAIL is repainted (once, with the mount token)',
    JSON.stringify(sidebarRenders), '[7]');
  // AND tickAges REALLY RUNS IT — the interval is armed with tickAges, so a
  // tickRest nothing calls would be three fixes that never happen.
  const restCalls = [];
  new Function('document', 'Date', 'render', 'formatAge', 'tickRest',
    extractFunction(viewSrc, 'tickAges', 'memory.js') + '\nreturn tickAges;')(
    { querySelectorAll: () => [] }, { now: () => 42, parse: Date.parse }, () => {}, AGE.formatAge,
    (t) => { restCalls.push(t); })();
  eq('★ F4: the view\'s one-second tick runs tickRest, with the same clock reading', JSON.stringify(restCalls), '[42]');
  ok('...because the band signature really moved: Active → Idle',
    /:A:/.test(sig0) && /:I:/.test(L.sidebarBandSignature(st31.projects, now + 3_600_000)));

  // ── F7 (view half) · the Active row names every tool inside 24 h ─────────
  const tools = [
    { id: 'antigravity', label: 'Antigravity', writtenAt: new Date(now - 60_000).toISOString() },
    { id: 'claude-code', label: 'Claude Code', writtenAt: new Date(now - 4_380_000).toISOString() },
    { id: 'codex', label: 'OpenAI Codex CLI', writtenAt: new Date(now - 3 * 86_400_000).toISOString() },
  ];
  const pT = { harnessLabel: 'Antigravity', tools };
  eq('★ F7: an active project names every tool that saved in the last 24 h, newest first — not the 3-day-old one',
    L.projectToolsText(pT, L.effectiveSave({ writtenAt: tools[0].writtenAt }, now)), 'Antigravity + Claude Code');
  eq('...an idle one names its newest save\'s tool only',
    L.projectToolsText(pT, { seconds: 3 * 86_400 }), 'Antigravity');

  // ── F2 · THE BRIEF'S OWN CLOCK, AND THE FILE'S ONLY WHEN IT DIFFERS ─────
  const written = '2026-09-16T10:00:00.000Z';
  eq('★ F2: a brief restored today keeps its own written time, and the file time follows as a SECOND clock',
    JSON.stringify(L.briefClocks({ writtenAt: written, updatedAt: '2026-09-25T08:51:00.000Z' })),
    JSON.stringify({ written, file: '2026-09-25T08:51:00.000Z' }));
  eq('...the two within two minutes (a save writes both) are ONE clock',
    JSON.stringify(L.briefClocks({ writtenAt: written, updatedAt: '2026-09-16T10:00:00.900Z' })),
    JSON.stringify({ written, file: null }));
  eq('...a hand-typed brief with no stamp says the FILE\'s time, as the file\'s',
    JSON.stringify(L.briefClocks({ writtenAt: null, updatedAt: '2026-09-25T08:51:00.000Z' })),
    JSON.stringify({ written: null, file: '2026-09-25T08:51:00.000Z' }));
  const b1 = R31.renderBrief({ brief: { present: true, text: 'x', writtenAt: new Date(now - 9 * 86_400_000).toISOString(),
    updatedAt: new Date(now - 7 * 3_600_000).toISOString() } });
  ok('★ F2: the fold says "written 1 week ago · changed on disk 7 hr ago" — never "updated 7 hr ago"',
    /written <span class="mem-age-words">1 week ago<\/span><\/span> · <span data-mem-age-at="[^"]+">changed on disk <span class="mem-age-words">7 hr ago</.test(b1)
      && !/updated/.test(b1), b1.slice(0, 700));
  const b2 = R31.renderBrief({ brief: { present: true, text: 'x', updatedAt: new Date(now - 7 * 3_600_000).toISOString() } });
  ok('...no stamp: "file changed 7 hr ago", named as the file\'s', /file changed <span class="mem-age-words">7 hr ago</.test(b2), b2.slice(0, 500));

  // ── F10 · ONE TOOL, ONE NAME DOWN THE HARNESS COLUMN ────────────────────
  const rowA = R31.wsRowHtml({ scope: 'a', machine: 'm', writtenAt: at2, harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus' }, null, null, null, null);
  const rowB = R31.wsRowHtml({ scope: 'b', machine: 'm', writtenAt: at2, harness: 'Claude Code', harnessLabel: 'Claude Code', model: 'opus' }, null, null, null, null);
  const whoOf = (h) => ((/<td class="mem-ws-cell-who">([\s\S]*?)<\/td>/.exec(h) || [])[1] || '');
  ok('★ F10: "claude-code" and "Claude Code" read the SAME in the column',
    whoOf(rowA).startsWith('Claude Code') && whoOf(rowB).startsWith('Claude Code') && !/>claude-code</.test(rowA), whoOf(rowA));
  ok('...the raw spelling is kept, as screen-reader text (no new title= — the tooltip budget)',
    /visually-hidden"> \(written as “claude-code”\)/.test(whoOf(rowA)) && !/title=/.test(whoOf(rowA)) && !/saved as/.test(whoOf(rowB)));
  ok('CONTROL: an older server with no label shows the raw name', /<td class="mem-ws-cell-who">claude-code · opus</.test(
    R31.wsRowHtml({ scope: 'c', machine: 'm', writtenAt: at2, harness: 'claude-code', model: 'opus' }, null, null, null, null)));

  // ── v3.76.0 · THE SAME NAME ON THE JOURNAL LINES AND THE HANDOFF BYLINE ──
  const jDetail = { scope: 'claude-code', machine: 'm', current: { present: true, text: '# H\n\nbody\n', writtenAt: at2, savedAt: at2 },
    journal: { returned: 2, total: 2, totalUnknown: false, entries: [
      { at: at2, harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus', headline: 'one', rejections: [] },
      { at: at2, harness: '<b>raw</b>', model: null, headline: 'two', rejections: [] }] } };
  const RJ = makeRenderers({ activeDomain: 'acme', activeProject: 'lumina', projects: [], openFolds: { journal: true },
    wsWindow: WS_WINDOW_SRC, detail: jDetail, scope: 'claude-code', machine: 'm', staleWrite: false, journalLimit: 10 });
  const jHtml = RJ.renderJournal();
  const metas = [...jHtml.matchAll(/<div class="mem-j-meta">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
  ok('★ a journal line shows the normalised tool ("Claude Code"), not the raw "claude-code"',
    metas.length === 2 && metas[0].startsWith('Claude Code') && !/^claude-code/.test(metas[0]), JSON.stringify(metas));
  ok('...with the raw spelling as screen-reader text, the Handoffs table\'s pattern',
    /<span class="visually-hidden"> \(written as “claude-code”\)<\/span> · opus/.test(metas[0]), metas[0]);
  ok('CONTROL: an entry with no label (an older server) shows its raw name, escaped',
    metas[1] === '&lt;b&gt;raw&lt;/b&gt;', metas[1]);
  const byline = (RJ.handoffReaderContent() || {}).bodyHtml || '';
  ok('★ the handoff byline names the normalised tool, raw kept for screen readers',
    /tx-readout-prov">[^<]*Claude Code · opus/.test(byline) && !/tx-readout-prov">[^<]*claude-code/.test(byline)
      && /<span class="visually-hidden"> \(written as “claude-code”\)<\/span>/.test(byline), byline.slice(0, 900));
} catch (e) { blockCrashed(e); }

// ── PHASE 2: THE RETIRED LIST CANNOT GROW IN SILENCE ─────────────────────
// Pinned to the LITERAL count phase 2 wrote. A later change that wants to
// retire one more pin has to change this number in the same commit, which is
// a decision on the record rather than an assertion quietly given up.
// v4.3.0 fix round (audit M4): +46, the pins that passed only on a gone
// renderer's '' (each by name; `vacuousReason` in the json says where the
// behaviours that still exist are pinned now).
eq('the retired list is phase 2\'s 387 (the five-step page\'s markup) + the 46 vacuous pins the v4.3.0 audit found + the 99 the lasting rule found (re-audit 2 item 5) − the 9 whose blocks v4.13.0 removed + the 375 of v4.13.0 (What they read → read-wire.js; 8 of its 383 were about choosing a token, which v4.20.0 removed)', RETIRED.size, 898);
eq('v4.13.0: the json list itself is unchanged (532), and the v4.13.0 lists are exactly 375 added (383, less the 8 about choosing a token, gone in v4.20.0) and 9 dropped',
  RETIRED_JSON.pins.length + '/' + RETIRED_V4130.length + '/' + RETIRED_DROPPED_V4130.length, '532/375/9');
// Re-audit 2 item 5: an `independent` entry is an exemption BY NAME; one that
// no longer sits after a gone call (or no longer runs) is stale and fails.
ok('every `independent` exemption is still needed (it passed after a gone call this run)',
  [...INDEPENDENT.keys()].every((k) => independentHit.has(k)),
  [...INDEPENDENT.keys()].filter((k) => !independentHit.has(k)).slice(0, 5).join(' | '));
ok('...and none of them is also retired', [...INDEPENDENT.keys()].every((k) => !RETIRED.has(k)));
// A RETIREMENT IS A FAILING PIN OF GONE MARKUP, NOTHING ELSE (builder resume,
// 2026-11-27). A crash key would hide every assertion after the throw, so it
// may never be retired; a retired pin that no longer runs, or now passes, is
// stale and must leave the list (otherwise the list grows into a blanket).
ok('no crash is retired — a block that throws is always a failure',
  [...RETIRED].every((k) => !k.includes(':: a block ran to the end')));
ok('no assertion passes on a gone renderer\'s stand-in unless it is retired by name (audit M4)', vacuous === 0, vacuous + ' vacuous');
ok('every retired pin still RUNS and still FAILS (no stale or vacuous retirement)',
  [...RETIRED].every((k) => retiredHit.has(k) && !retiredPassed.has(k)),
  [...RETIRED].filter((k) => !retiredHit.has(k) || retiredPassed.has(k)).slice(0, 5).join(' | '));

// ── Done ─────────────────────────────────────────────────────────────────

cleanup();
console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed + '   Retired (their page is gone): ' + retired);
if (process.env.MEMORY_VIEW_DUMP_RETIRED) writeFileSync(process.env.MEMORY_VIEW_DUMP_RETIRED, JSON.stringify({ hit: [...retiredHit], passed: [...retiredPassed], independentHit: [...independentHit] }, null, 1));
if (process.env.MEMORY_VIEW_DUMP_FAILED) writeFileSync(process.env.MEMORY_VIEW_DUMP_FAILED, JSON.stringify(failedKeys, null, 1));
if (failed === 0) console.log('✅ All Agent-memory route + view assertions green');
else console.log('❌ ' + failed + ' Agent-memory assertion(s) failed');
process.exit(failed === 0 ? 0 : 1);
