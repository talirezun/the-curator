// View: Domains — "your brain". Lists the compounding wikis and hosts the
// Health panel for whichever domain is selected (design spec screens 2 + 3).
//
// Owns views/domains.css. Backend is 100% pre-existing (see the module's
// own fetch helpers below for the exact endpoints) — this file adds no new
// server-side capability, only wiring + presentation.
//
// Data flow: onEnter -> fetchDomainsStats() -> renderSidebar() (rows) and,
// for whichever domain is active, loadHealth(slug) -> scanWiki report ->
// renderMain() (stat cards + health card). The brokenLinks/orphans AI cost
// estimates are fetched (free — they never call an LLM) alongside the
// scan, but ONLY when the scan already found that category's issues, so
// the Quick maintenance buttons can show their cost inline, per the
// design's hard cost-before-action rule.
//
// The semantic-duplicate estimate is the one exception, fetched ON DEMAND
// instead (see confirmSemanticScan) — it costs no tokens either, but
// unlike the other two it can't be gated on a known issue count (nothing
// short of running it knows how many candidate pairs exist), so computing
// it means a real pairwise-similarity pass over every page in the domain.
// Measured on a 3,251-page domain: ~14.9s of UNBROKEN event-loop block —
// every other request, any in-flight ingest SSE stream, and MCP write-
// registry coordination froze for that long. Auto-firing it here (as it
// used to) meant that ~15s hit on every Domains open and every domain
// switch; it now only runs when the user actually opens that specific
// quick-maintenance action.

import {
  registerView, setSidebar, setMain as shellSetMain, eyebrow, emptyCard, icon, escapeHtml, navigate, isCurrentMount,
  reportAsyncMountFailure, reportAsyncActionFailure, isCurrentReader, openReader,
  beginDomainWrite, consumeDomainRequest, requestSettingsSection,
  onKeptDataDrop,
} from '../app.js';
// ── THE RUN LINE (v3.67.0) ───────────────────────────────────────────────
// Wiki health's three AI actions describe the model they run on with the ONE
// line every AI action in the app uses (shared/ai-run.js): under the action
// bar before a run, as the first line of each confirm, and — after a plan or a
// scan — what actually ran and what it cost. With no provider key the three
// buttons stay VISIBLE and disabled, described by the no-key line, whose door
// lands on Settings › Providers & keys (it used to land on General).
import { renderRunsOn, renderSpent, aiActionDisabledAttrs, wireAiRunDoors } from '../shared/ai-run.js';
import { readDomainStats } from '../shared/domain-stats.js';
import { patchInPlace } from '../shared/morph.js';
// v3.99.2 — plain-language errors. Every failure this view shows is the plain
// sentence (deliberate server prose passes through unchanged), with the
// technical text, when there is any, on a visible "Technical detail (for
// support):" line under it.
import {
  userMessageFrom, errorFromResponse, plainError, errorDetailOf, errorDetailHtml, renderErrorDetail, DETAIL_PREFIX,
} from '../shared/net.js';
import { createReviewDesk } from './health-review.js';
import { restoreWalks } from './health-family.js';
import { createCompareAll } from './health-compare.js';
// Your brain › Health (B-4 … B-8): what it says (DOM-free) and how it is drawn.
import { HEALTH_CHECKS, healthTally, ringLegend, freeRows, choiceRows, freeRepairScope, healthPrimary, affectsText, lastTimeOf, pagesOf } from './domain/health-model.js';
import { ringCard, healthRow, lane, nothingCard, quietRows, proTable, NONE_HERE } from './domain/health-page.js';
import { marker, markerShape } from '../shared/status.js';
import { drawerContent, drawerSection, drawerChecks, drawerNote, drawerMarkup } from '../shared/drawer.js';
import { infoTip, button as kitButton } from '../shared/button.js';
import { holdLeavingRows, startRowMotion, releaseHeldRows, createScrollFloor } from '../shared/row-motion.js';

// Second import of the SAME module, as a namespace. It was added for one
// thing — the chat-scope handoff — and the reason it is a NAMESPACE import is
// worth keeping even now that the handoff has moved to
// shared/chat-scope.js: a static named import of an export that does not
// exist is a HARD MODULE-LOAD ERROR in ESM, and it takes the entire /next
// shell down to a blank page, which is the precise failure class v3.1.0's
// boot guard exists for. So anything reached through `shell.` here is
// something this view can survive the ABSENCE of, and the two survivors both
// are: `shell.isAnyWriteBusy()` is called inside a try/catch that fails OPEN
// to the server's own guard, and `shell.navigate('memory')` sits beside a
// `requestProject` that has already been recorded. The module is evaluated
// once regardless of how many times it is imported.
import * as shell from '../app.js';
import { openGarbledDrawer } from './sync/garbled.js';
import { openPublishedDrawer } from './domain/published-dates.js';

// The paste-into-your-entry-file block, and the banner that confirms it was
// copied. ONE text, shared with the Agent-memory view, the docs suite and any
// future CLI — see that module's header for why it is frozen and what was
// measured. The view's job here is the button and the clipboard, nothing else:
// composing the words in two places is how two model-read instruction sets
// start disagreeing.
import {
  composeAgentInstructions, composeAgentInstructionsFull, composeProjectSection,
  COPY_SUCCESS_TITLE, COPY_SUCCESS_LINES,
} from '../shared/agent-instructions.js';
// v3.67.2: the ONE "message that results from an action" (a copy confirmation).
import { showToast } from '../shared/toast.js';
// ── THE HANDOFF INTO PROJECT CONTEXT (P1-10) ─────────────────────────────
//
// `navigate()` takes a view name and nothing else, and the memory view's
// arrival path picks the domain by SAVE RECENCY — so a project created a
// second ago, which has no saves at all, is not reached even with the
// remembered-project map written. Rather than ship a control that lands on the
// right project most of the time (the worst property a navigation can have),
// the destination view exports a one-shot request: a module variable it clears
// on read, consulted by `loadIndex` BEFORE `initialPick`, with no storage key
// and no lifetime past one arrival.
//
// A VIEW IMPORTING A PEER VIEW is new here, and it is safe for the reason
// app.js's own registration block states: this file's import of `../app.js` is
// already a cycle, and the constraint is only that nothing may CALL a shell
// function at import time. `requestProject` is a function declaration — so it
// is hoisted and available whichever of the two views evaluates first — and it
// is called from a click handler, long after both have finished evaluating.
import { requestProject } from './memory.js';
// v4.11: Your brain › Connect a chat app (owner D2).
import { takeConnectChatRequest } from './connect-chat.js';
import { cachedCatalogue, loadCatalogue, onCatalogue } from './harness-catalogue.js';
// v4.17.0 (owner A8, contract §3.8): the doors into Setup. A door is a kit
// button carrying `data-setup-door` (views/projects/doors.js); ONE document
// listener hands its press to openSetupAt (views/projects/door-wire.js).
import { wireSetupDoors, openSetupAt } from './projects/door-wire.js';
import { setupDoor } from './projects/doors.js';
import { teamBeforeDeleteHtml } from './projects/team.js';
import { DELETE_TEAM, projectRow as projectRowTitle } from '../shared/words.js';
wireSetupDoors();
// v4.19.0: a Team project left or stopped in Setup while the Delete form waits for it: the form reads again.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('curator:setup-changed', () => {
    const f = state && state.lifecycle;
    if (f && f.mode === 'delete' && Array.isArray(f.teams) && f.teams.length) readDeleteTeams(f.slug, myMountToken);
  });
}
import { chatFootLine } from './connect-chat-model.js';

// ── THE TWO PANELS THIS PAGE HOSTS (v3.64.0) ─────────────────────────────
//
// ONE PANEL, TWO HOSTS. `views/ingest.js` and `views/shared.js` are still
// registered views reachable by navigate() and by a stored last view; they
// are ALSO sections of this page, mounted through the fixed exports below.
// Nothing in either file moved or was renamed for this — six offline suites
// brace-match named functions out of those two files, so the seam is
// additive by rule (see each file's own host-seam header).
//
// The BUSY PREDICATES are the whole safety argument for hosting a drop zone
// inside a page with three independent stale-while-revalidate layers; see
// hostedSectionsBusy() and setMain() below.
import { mountIngestSection, unmountIngestSection, ingestSectionBusy } from './ingest.js';
import {
  unmountSharedSection, sharedSectionBusy,
  // Your brain → Team's brain (integration, 2026-12-02): "Goes to", the
  // "···" Shared Brain items and Join / Start open Team's brain's pages.
  goToTeamBrain,
} from './shared.js';

// The ONE /next Markdown renderer (next/shared/markdown.js). This view and
// views/chat.js are both callers of the same copy — see that module's header
// for the escape-first cardinal rule and for why a wiki page body, which
// arrives over Personal Sync and Shared Brain mirrors, is treated as hostile
// input. Do not add a local renderer here, ever: scripts/test-next-markdown.js
// §0 WALKS the whole src/public/next tree and fails on a second declaration in
// any module it finds, in any form. (That claim used to be false — §0 tested
// a hardcoded three-file list, so a copy pasted into a fourth view passed
// unnoticed. It is a tree walk now, and mutation-proven.)
import { goToChatScoped } from '../shared/chat-scope.js';
// ── THE OVERVIEW CARD (v3.64.2) ────────────────────────────────────────────
// This page's OVERVIEW is the app's reference design for "the readings ABOUT
// a screen", and the Project-context view now renders the SAME component —
// so the markup moved to shared/overview.js and this view calls it. Nothing
// it emits moved: every `dm-` token this file's listeners, its column patch
// and four suites address by name is still on the same element, as an alias.
//
// IT IS A NEW FREE IDENTIFIER INSIDE `renderStatCards`, which four offline
// suites lift by brace-matching and execute inside `new Function` against a
// fixed stub list — so those four sandboxes inject it, and they inject the
// REAL function rather than a stub, which is what makes their assertions
// about this card assertions about the shipped component.
import { renderOverview } from '../shared/overview.js';
// ── THE SECTION KIT (v3.89.0) ──────────────────────────────────────────────
// This page's section head, card, fold rows and tinted action card moved
// into shared/section.js + shared/section.css UNCHANGED (a before/after pixel
// comparison of this page measured the move as invisible), so Settings ›
// MCP bridge can draw the same objects. `alias: 'dm'` keeps this page's
// historical class names on the same elements — its listeners and its
// context rules address them. Like renderOverview, these are free
// identifiers inside functions several suites lift by brace-matching, so
// those sandboxes inject the REAL functions.
import { renderSectionHead, renderSectionTitle, renderCard, renderControlRow,
  renderFoldRows, renderFoldRow, renderFoldItem, actionChip } from '../shared/section.js';
// ── THE SIDEBAR (v3.65.0) ──────────────────────────────────────────────────
// THIS view's sidebar is the reference design — the maintainer's own words,
// against the Context one: *"I suggest we go with the Domains design, which is
// more polished"* — so what moved into the kit is what this file already
// shipped, unchanged in value, and Context and Settings adopt it from there.
// What THIS file gains is nothing visible at all, which is the acceptance
// test: the rendered sidebar is byte-identical to v3.64.2's modulo exactly two
// normalisations — the `cur-sb-*` tokens added beside each `dm-` one, and
// `type="button"` — plus the KNOWLEDGE eyebrow's inline `style="margin-top:
// 10px"`, the one thing in this sidebar no stylesheet could reach, becoming
// `.cur-sb-group-head`. All three are asserted INERT by
// scripts/test-sidebar-status-rows.js §8b rather than claimed.
//
// THEY ARE NEW FREE IDENTIFIERS INSIDE `renderSidebar`, which five offline
// suites lift by brace-matching and execute inside `new Function` against a
// fixed stub list — so those five sandboxes inject them, and they inject the
// REAL kit functions rather than stubs, which is what makes their assertions
// about this sidebar assertions about the shipped component.
import { renderSidebarHead, renderSidebarGroup, renderSidebarRow,
  identitySlotClass } from '../shared/sidebar.js';
import { renderMarkdown } from '../shared/markdown.js';
import { formatUsdHonest, formatUsdTypical } from '../shared/format-usd.js';
import { fmtSize, fmtCount } from '../shared/format.js';

// The design system's two-layer progress ring. Health's long AI operations
// (broken-link planning, orphan rescue, the duplicate scan, the batch
// merge, the deterministic fix-all) all run for tens of seconds behind a
// button whose only signal today is the word "…". Three of them ALREADY
// stream a real {processed,total} / {done,total} count over SSE that this
// view was throwing away — so the outer ring here is fed by genuine server
// counts, and is `null` (activity only, orbit alone) for exactly as long as
// the server has reported nothing.
import { progressRingHtml } from '../shared/progress-ring.js';
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
import { loadUiState, durableStorage } from '../shared/ui-state.js';

// The shared TEXT system — the five roles in shared/text.js. This view is the
// first adopter, because it is where the defect that motivated the module was
// reported: `renderHealthPanel` welded an action report, a generated readout
// and a static description into ONE <div class="dm-health-body">, and the
// maintainer's own words were that it "doesn't look like a report — it looks
// like a clarification".
//
// TWO AA FAILURES ARE FIXED BY CONSTRUCTION HERE — measured from
// tokens/color.css with var() chains resolved and rgba tints composited over
// their surface, in both themes (the tool is the one in
// test-next-text-system.js §7), and re-measured through getComputedStyle in a
// real browser on both themes, where the two agreed to the second decimal:
//
//   .dm-health-meta      --text-3 on --surface         4.27 dark / 4.14 light
//   .dm-quick-note-busy  --attention-text over
//                        --accent-tint on --surface    9.75 dark / 3.16 light
//
// against a 4.5 floor for normal text. The first is a MEASUREMENT — the scan's
// own entity/concept/summary/dismissed counts — rendered below the readable
// floor. The second is a WARNING sitting directly above the buttons that
// delete pages: FINDING 2 in text.js's header, live in this view and worse
// than the header's own example because of the accent tint underneath.
// Neither is fixed by a colour edit: the roles carry --text and --text-2
// (measured 6.42-18.27 in the browser across both themes), and renderStatus
// puts the status colour on the RAIL, where the floor is 3:1 and attention
// clears it at 10.70 / 3.58.
//
// WHAT IS *NOT* A CONTRAST FIX, stated because the first draft of this block
// claimed it was. The three runtime errors moved here — the sidebar's, the
// health scan's and the browse listing's — all carried `.dm-error-text`, and
// that rule WON the cascade, so they rendered at --danger-text and measured
// 7.80 dark / 5.41 light. They PASSED. Reproducing the original cascade in
// the browser (re-injecting the deleted rule, in a sheet appended last) gives
// rgb(195,51,69) at 5.41 — not the 4.14 an earlier version of this comment
// asserted, which was `.sidebar-hint` WITHOUT the override and therefore a
// measurement of a different element. Moving them to renderStatus is a
// SEMANTIC fix — a failure and a hint stopped being one class plus a colour —
// and it is not sold as an accessibility one.
//
// Do NOT re-grow a local -desc/-hint/-note class in this file.
// scripts/test-next-domains-text.js asserts the import AND executes the real
// render functions; a hand-rolled replacement goes red naming the site.
import {
  renderReadoutGroup, renderDescription, renderStatus, renderViewHeader, renderBadge,
} from '../shared/text.js';
// The ONE age vocabulary, shared with the Ingest sidebar's destination rows —
// see shared/age.js. The KNOWLEDGE rows and the DESTINATION rows list the same
// domains and answer the same question about them, so they say it in the same
// words rather than in two.
import { formatDayAge, freshnessDotHtml, clockGlyph, freshnessTier, formatAge } from '../shared/age.js';
import { subscribeAgeTicker, tickAgesNow } from '../shared/age-ticker.js';
// ── THE MONITOR (v3.65.0) ────────────────────────────────────────────────
// The ONE treatment for a live-state reading anywhere in the app. The
// maintainer found four of them wearing four designs — the bridge's
// Connected strip, Context's Last saved and CAPTURE blocks, and THIS
// section's five readouts — and his words were: *"it's really hard to
// understand that this is like a monitor into the specific data and changing
// state ... we are looking for a unified design AND a distinguished design"*.
// This view's one adopter is M6, the wiki-health scan's own report.
import { renderMonitor } from '../shared/monitor.js';
// v3.71.0: the shared explainer kit — one shape for every ⓘ (MODEL.md). D1/D2
// rewrite the list and detail headers as the view's framing top ⓘ; G3 and G4
// are the two gap ⓘ this release adds (Pages, Wiki health).
import { explainerHtml, explainerMark, explainerLabel } from '../shared/explainer.js';
// ── THE OWNERSHIP CHOOSER, SHARED WITH THE AGENT-MEMORY VIEW (v3.61.0) ────
//
// "Where do this project's canonical documents come from" is asked here, on
// the create form, and again in Project context's Foundations block for a project
// that has not answered it. The store sets that ownership ONCE and refuses a
// mismatch on every later write, so two copies of the question would be two
// descriptions of WHICH WRITER OWNS A FILE — and a project created with one
// answer and initialised with the other is a refusal the user cannot act on.
// Imported, never re-implemented: shared/foundations-init.js owns the markup,
// the state shape, the request body and the outcome words.
import {
  freshChooser, chooserBody, chooserOutcomeWords, renderFoundationsChooser,
  bindFoundationsChooser, renderRefusedList, SKELETON_SLUGS,
  // `pickedFiles` COUNTS THE SAME THING THE REQUEST WILL SEND. The create
  // card's consequence line (P2-5) quotes how many documents pressing the
  // primary will copy, and deriving that from anything other than the function
  // that builds the wire's own file list is how a sentence comes to promise
  // four and send three.
  pickedFiles,
} from '../shared/foundations-init.js';
// ── THE DOMAIN PAGE ON THE KIT (phase 3, 2026-11-28) ────────────────────────
// The page's words are decided in views/domain/model.js and drawn from the
// shared kit in views/domain/page.js; this view gathers its state into them.
import * as SNOOZE_RULE from '../shared/needs-snooze-rule.js';
import {
  DOMAIN_TABS_ID, DOMAIN_TAB_IDS, DETAIL_IDS, domainTabItems, resolveDomainTab, domainStateLine, healthMark, goesToModel,
  filterPages, filterProjectFiles, pageRowModel, sortPagesForList, proPageRow, proProjectFileRow, showingLine, fileRows,
  projectRowModel, totalBytes, PAGE_COLUMNS, FILE_COLUMNS, sidebarFigure, otherFilesLine,
  kindCounts, holdsParts, weekBuckets, sourcesLine,
} from './domain/model.js';
import {
  renderDomainHeader, domainMenuOptions, moreInProLine, pagesPanel, projectsPanel, asPanel, panelAttrs, detailAttrs, detailBackRow,
  lede as tabLede,
  newProjectTarget,
} from './domain/page.js';
// "Your brain" (B-10, 2026-12-02): the sidebar's foot — the "Connect a chat
// app" door. Another build owns the drawer; this hook is its slot.
import { yourBrainSidebarFootHtml, bindYourBrainSidebarFoot, setYourBrainSidebarFoot, sidebarFootRowHtml, CHAT_APP_TARGET, CHAT_APP_DOOR_ID } from './domain/sidebar-foot.js';
import { wireTabs, wireSegmented } from '../shared/tabs.js';
import { wireRows } from '../shared/row.js';
import { wireTable, nextSort, sortRows } from '../shared/table.js';
import { notice } from '../shared/notice.js';
import { writeClipboard, markCopied } from '../shared/copy.js';
import { whileVisible } from '../shared/while-visible.js';
import { isPro, onProChange, setPro } from '../shared/pro.js';
import { renderListboxHtml, mountListbox, closeAllListboxes, isListboxOpen } from '../shared/listbox.js';

// The icon set this view needs (activity, sparkles, chevron-right,
// alert-circle, lock, check) lives in app.js's shared ICON_BODY — see
// icon() below — there is no view-local icon table.

// ── Domain identity colour ────────────────────────────────────────────────
// Domains aren't typed like pages (no entity/concept/summary triad), but
// the design still gives each one a stable colour dot wherever it is named.
// No backend field carries a per-domain colour, so it is a small fixed
// palette assigned by stable list position. Deliberately excludes brand
// violet (reserved for identity/action per the design's "violet means action
// and nothing else" rule).
//
// THIS VIEW NO LONGER OWNS EITHER HALF OF IT (v3.65.1). It had
// `domainDotClass(i) -> 'dm-row-dot-N'`, a second copy of the kit's own
// arithmetic under a second family of names, and views/domains.css held the
// only copy of the twelve colour rules — which views/memory.css then declared
// a second time, byte for byte, because CSS has no per-view scope. Both are
// now ONE thing in the kit: `identitySlotClass(slot)` in shared/sidebar.js and
// the `.cur-sb-dot-N` block in shared/sidebar.css. That is what makes the
// same domain the same colour on this rail, on the Context rail and
// breadcrumb, on Chat's domain chips and on Ingest's destination rows —
// CONTINUITY BY IDENTITY, one palette and one mapping.
//
// `dm-row-dot-N` is still EMITTED, by the kit's `ALIASES.dm.dotSlot`, and
// resolves no background; scripts/test-next-domain-dots.js reads the slots by
// running identitySlotClass and the rules out of shared/sidebar.css, and
// asserts the alias paints nothing.

// ── The KNOWLEDGE row's second line: WHAT the last write was ─────────────
//
// Returns null when the domain has never been written to, so a fresh domain
// gets ONE line of meta rather than one plus a blank.
//
// THE VERB COMES FROM THE LOG. `lastIngestKind` is 'ingest' | 'compile' |
// null on the wire (getDomainStats refuses to pass through a word it does
// not recognise rather than inventing a verb for it), and it is re-narrowed
// HERE as well, because this view renders the stats rows RAW — it keeps
// whatever `GET /api/domains/stats` returned, unlike views/ingest.js which
// re-maps every field through `fetchDomainStats`. A neutral "Last write" is
// the honest rendering of a kind we do not have; guessing "Ingested" on a
// domain that is only ever compiled into is the small false statement this
// whole anatomy exists to stop making.
function domainLastEventText(d) {
  if (!d || !d.lastIngestDate) return null;
  const kind = (d.lastIngestKind === 'ingest' || d.lastIngestKind === 'compile')
    ? d.lastIngestKind : null;
  const verb = kind === 'compile' ? 'Saved to wiki' : kind === 'ingest' ? 'Added' : 'Last write';
  const title = (typeof d.lastIngestTitle === 'string' && d.lastIngestTitle) ? d.lastIngestTitle : null;
  return title ? (verb + ' · ' + title) : verb;
}

/**
 * ① Ingest's head reading and the OVERVIEW's SOURCES tile, from ONE place
 * (v3.72.1, F2 + F3). Pure: `d` is a stats row, `now` a millisecond clock.
 *
 * DAY PRECISION, because that is all the data has (F2). `lastIngestDate` is
 * a bare `YYYY-MM-DD` off a log.md heading. It was fed to relTime, which
 * parses it as UTC midnight and answered in HOURS — "23 hours ago" a moment
 * after an evening ingest — while the sidebar row, reading the same field
 * through formatDayAge, said "today". Both now use formatDayAge.
 *
 * THE VERB IS THE LOG'S (F3). The date is the newest entry of kind ingest OR
 * compile, so after a chat was compiled in, ① read "last ingest …" about a
 * compile. The meta now says what the entry was; the SOURCES tile shows an
 * age only when the newest entry IS an ingest, because on a compile the last
 * ingest's date is not in this row and a dash is the honest reading.
 */
function lastWriteReading(d, now) {
  const date = d && d.lastIngestDate;
  const age = date ? formatDayAge(date, now) : null;
  if (!age) {
    return { meta: 'nothing added yet', tile: 'nothing yet',
      tileName: 'Sources \u2014 nothing added yet \u2014 open the Add tab' };
  }
  const kind = d.lastIngestKind === 'ingest' || d.lastIngestKind === 'compile' ? d.lastIngestKind : null;
  if (kind === 'ingest') {
    return { meta: 'last added ' + age, tile: age,
      tileName: 'Sources, last added ' + age + ' \u2014 open the Add tab' };
  }
  const what = kind === 'compile' ? 'compile' : 'write';
  return { meta: 'last ' + what + ' ' + age, tile: '\u2014',
    tileName: 'Sources \u2014 the newest entry in the log is a ' + what + ' (' + age +
      '), so the last added date is not shown \u2014 open the Add tab' };
}

// ── Health category definitions ───────────────────────────────────────────
// The order the issue ROWS below the scan take. The per-category monitor in
// the Scan row sorts its own lines largest-first (ties in this order), since
// it is a column of peers compared by size. The old `violet: true` flag went
// with the chip row it coloured (v3.66.0): a category is neither an outcome
// (tone) nor a selection (accent), so it takes neither colour.
const HEALTH_CATEGORIES = [
  { key: 'brokenLinks', label: 'Broken links' },
  { key: 'orphans', label: 'Orphan pages' },
  { key: 'crossFolderDupes', label: 'Cross-folder duplicates' },
  { key: 'hyphenVariants', label: 'Hyphen variants' },
  { key: 'folderPrefixLinks', label: 'Folder-prefix links' },
  { key: 'missingBacklinks', label: 'Missing backlinks' },
  // v3.84.0 — summaries that list a page twice or file it under the wrong
  // heading. Free, local, auto-fixable; one row per summary; never dismissible.
  { key: 'summaryLinkSections', label: 'Summary link lists' },
  // v3.83.0 — index.md vs the files on disk. NOT in AUTO_FIX_TYPES (its fix is
  // a previewed rebuild, never "Fix all") and never dismissible. One row at
  // most: the scan sends [] or a single summary object.
  { key: 'indexDrift', label: 'Index gaps' },
];
// Auto-fixable types (mirrors src/brain/health.js AUTO_FIXABLE minus the
// pseudo-types orphanLink/semanticDupe, which scanWiki never emits).
const AUTO_FIX_TYPES = new Set(['brokenLinks', 'folderPrefixLinks', 'crossFolderDupes', 'hyphenVariants', 'missingBacklinks', 'summaryLinkSections']);
// Per the shipping app's invariant, Dismiss appears ONLY on review-only
// rows — auto-fixable issues get "Fix", never "skip". renderIssueRow's
// `dismissible` flag is set true only for orphans and for brokenLinks rows
// that have no suggestedTarget (the only two review-only shapes scanWiki
// emits); every other type stays un-dismissible by construction.

// ── Recovery copy (v3.9.1) ─────────────────────────────────────────────────
//
// Every one of these surfaces used to promise the change was "revertable from
// Sync". THAT CONTROL DOES NOT EXIST AND NEVER HAS. The backend exposes exactly
// status / setup / push / pull / sync / disconnect (src/routes/sync.js) — no
// revert, no discard, no restore — and neither frontend has such a button. Up
// through v3.23.x the Sync view said so two clicks away, in a "Commit history &
// revert are coming soon" card — which the maintainer flagged (v3.24.0) as
// unexplained roadmap noise on an operational panel and which is now gone; the
// same underlying fact (a git client can revert directly, because every sync is
// a real commit) lives behind that view's header info mark instead. Either way,
// the app has never offered — and does not now offer — an in-app revert on the
// panel that launches its most destructive operations.
//
// What IS true is the part underneath: the wiki folder is a git working tree, so
// the change is genuinely recoverable — from a git client, not from the app. But
// only if Personal Sync is configured, because `.knowledge-git` is created by
// sync setup and by nothing else; a user who has never set it up has no history
// to go back to. The copy is therefore CONDITIONAL, not merely softened.
//
// Two variants, because the honest thing to say differs by stakes:
//   NOTE — informational surfaces (an action bar hint, a non-deleting confirm).
//   WARN — confirms for operations that DELETE a page. There, "otherwise this
//          cannot be undone" is the load-bearing half of the sentence.
// Single-sourced so the two cannot drift into disagreeing about what recovery
// exists, and so the next person to add a Health action inherits the true
// wording instead of copying the old promise from a neighbouring string.
// Kept consistent with docs/ai-health.md's "How to actually undo a Health fix".
//
// SINCE 2026-11-07 THERE IS AN UNDO (owner's decision, src/brain/health-undo.js):
// every Health action saves a copy of each file it changes, on this computer,
// and "Recent changes" at the end of Wiki health puts them back. The two
// sentences now say exactly what that covers and no more: 30 days, this
// computer only, and only while the pages are as the change left them.
const GIT_UNDO_NOTE = 'Every change here can be undone in Recent changes for 30 days, on this computer, while its pages stay unchanged.';
const GIT_UNDO_WARN = 'You can undo this in Recent changes for 30 days, on this computer only, while none of these pages has changed since.';

// ── What a domain IS, said once ────────────────────────────────────────────
// Static prose: identical for every user, read once, and therefore the
// DESCRIPTION role. Single-sourced for the same reason GIT_UNDO_NOTE is —
// the empty state and the domain header both said it, and two hand-written
// copies of one sentence is how they end up disagreeing.
//
// WHAT THIS REPLACED, AND WHY IT IS NOT A READOUT. The domain header used to
// render a GENERATED sentence through `.view-body dm-scope-desc`:
//
//   "A compounding wiki of 379 pages — 41 entities, 331 concepts, 7 summaries."
//
// A live figure in the same class as static copy is the defect text.js was
// written for, so the obvious move was renderReadoutGroup. It was not taken,
// and the reason is measurable rather than aesthetic: that sentence is built
// from `pages, counts.entities, counts.concepts, counts.summaries, otherCount`
// and renderStatCards twelve lines below renders THE SAME FIVE VARIABLES.
// There is no figure in the sentence that the cards do not already show, so a
// readout group here would be the same instrument twice — and it would be the
// WORSE copy, because the cards carry --type-entity/-concept/-summary, the
// graph colours that tie a count to its node type in Obsidian, which
// .tx-readout-value (correctly, deliberately) does not.
//
// So the figures were not restyled, they were DE-DUPLICATED: the cards are the
// instrument, and what is left of the sentence is what it always actually was
// — an explanation of what a domain is. That is this constant.
//
// v3.71.0 (D1/D2, COPY.md §3): rewritten as the view's FRAMING top ⓘ — the
// one-sentence chain (second brain → Shared Brain → agent memory, "you are
// here" on second-brain) every top ⓘ in the app now opens with. The prose
// itself moved into shared/explainers.js's `domains.page` entry; this stays
// a module constant, computed once, so every call site and every existing
// pin on the NAME keeps working — only what the name now HOLDS changed, from
// a plain sentence to the explainer's HTML.
const DOMAIN_BLURB = explainerHtml('domains.page');
// MIRROR_BLURB IS NOT A DESCRIPTION AND MUST NOT GO BEHIND THE INFO MARK.
// Its second half — "changes made here are overwritten on the next Pull" —
// is a data-loss notice about the wiki the user is looking at, and
// v3.16.1's rule is that a warning behind a click is not a warning. It is
// therefore split: the sentence that EXPLAINS what a mirror is joins
// DOMAIN_BLURB behind the mark, and the sentence that WARNS renders as an
// unfolded renderStatus box in the body. renderViewHeader has no tone and
// no warning field, so this split is the only shape it can take.
//
// v3.71.0: also a framing top ⓘ, `domains.page-mirror` — its own lead (the
// mirror is not a domain a user typed, so it keeps a lead that says so) with
// "you are here" on shared-brain rather than second-brain.

// ── ① INGEST'S OWN SENTENCE (v3.65.0, R4) ────────────────────────────────
// It was the first line of the fold's BODY, rendered as a description above
// the drop zone. The rule for every numbered section on both pages is now the
// one the maintainer asked for — *"maybe we don't need the first sentence, we
// just need the information icon beside the title"* — so it lives behind the
// mark on the head, closed, and the body is the panel and nothing else.
// A CONSTANT rather than an inline literal, because `renderMain` is lifted by
// brace-matching and executed by four offline suites: a long string in there
// is a string they all have to carry, and this one is quoted by
// scripts/test-next-domains-text.js.
//
// v3.71.1: the ⓘ is the `ingest.page` explainer — the SAME entry the
// standalone Ingest view's header carries, so ① and that view explain the one
// thing with one text. `{btn, panel}`, composed once.
const MIRROR_PROJECTS_NOTE = 'This read-only copy cannot be changed here. Its projects cannot be created, renamed or deleted: work in your own domain instead.';
const READONLY_SERVER_PROJECTS_NOTE = 'This server can list projects but not change them. Update The Curator to create, rename or delete a project from here.';
const MIRROR_WARNING = 'Repair issues in your own domain instead; changes made here are overwritten on the next Get updates.';

// ── Module state ───────────────────────────────────────────────────────────
// Kept at module scope (not reset on every onEnter) so switching away to
// another view and back preserves which domain was open — matches how
// app.js's own `state` persists across navigate() calls.
const state = {
  loaded: false,
  loadError: null,
  domains: [],            // raw stats rows from /api/domains/stats, in list order
  readonlySet: new Set(),
  activeSlug: null,

  health: null,           // scanWiki() report for activeSlug, or null
  healthLoading: false,
  // Which domain state.health was scanned FOR. Load-bearing, not
  // bookkeeping: `state` is module-scoped and survives remounts, so
  // without it a cached report could be rendered under a DIFFERENT
  // domain's heading — a correctness bug strictly worse than the flicker
  // the stale-while-revalidate below exists to remove.
  healthSlug: null,
  // True while a cached report is on screen and a rescan is running behind
  // it. Purely a label; it never gates an action.
  healthStale: false,
  healthError: null,
  // slug -> { count, scannedAt, stale? } — the total open issue count and WHEN
  // the scan that produced it read the wiki, populated as each domain is
  // scanned AND (v3.77) seeded from the server's persisted last scan on every
  // stats read (seedHealthSummaries), `stale` when the wiki changed after it
  // (the sidebar's health mark — see domainHealthBadgeHtml). NO ENTRY means
  // NOT CHECKED, which the row now says (v3.76.0) rather than showing nothing,
  // which read exactly like "no issues". A bare number is still read as a
  // count with no known time.
  healthSummary: {},

  aiAvailable: false,
  aiProvider: null,
  aiModel: null,
  // v3.67.0: the model Wiki health's AI actions run on, as the server's own
  // `runsOn` (describeRun, from GET /api/health/ai-available). `{needsKey:true}`
  // is the no-key state; null until the probe lands.
  aiRunsOn: null,
  // v3.67.0: what the last AI plan or scan on a domain actually ran on and
  // cost — `{slug, spent}` from the run's own done frame. Keyed by slug so a
  // domain switch never shows another domain's bill.
  aiSpent: null,
  // F4 B (2026-12-08): the last "Add publication dates" outcome, { slug, added },
  // kept on its quiet row (never Pro-only) until the count comes back.
  publishedDone: null,
  estimates: {},          // 'brokenLinks' | 'orphans' | 'semanticDupes' -> result object | 'loading' | 'error'

  expandedGroups: new Set(),   // category keys (+ 'dismissed') currently expanded
  dismissedRecords: null,      // lazily loaded full dismissal list for the active domain
  changeRecords: null,         // lazily loaded "Recent changes" for the active domain (Undo)

  confirm: null,          // { title, body, confirmLabel, run }
  busyKey: null,          // action key currently in flight, or null
  progressText: null,     // present-participle status line while busy
  // Live SSE counts for the operation named by busyKey, or null.
  //   { key, processed, total }
  // `key` is stamped so a frame arriving late from an operation the user
  // has already moved on from cannot drive the ring of a DIFFERENT one —
  // the same slug-stamp discipline semanticScan uses, for the same reason.
  aiProgress: null,
  banner: null,           // { tone: 'success'|'error'|'info', text }: the page's own notices, drawn above ⑤, never in it
  // THE PRESS RULE (Wiki health): see the block of that name below morphHealthSection.
  rowNote: null,          // the outcome an action just produced; render() files it on its row
  drawerAnswered: null,   // a question answered in the Health drawer, drawn answered for a moment
  rowOutcomes: {},        // row key -> the outcome on that row
  rowNoteFrom: null,      // { slug, token }: the domain and mount that note came from
  rowAway: {},            // domain -> outcomes waiting for it to be on screen again
  rowLines: {},           // anchor -> the outcome line under that row (derived in render)
  rowBusy: new Set(),     // rows with a small save running (Dismiss, Restore)
  pressAnchor: null,      // the row whose press opened what is open
  pressOpener: null,      // that press's control, to give focus back to
  pressLocks: {},         // control -> width at the press, so its label cannot move it
  ringAnchor: null,       // where the progress ring draws (derived in render)
  review: null,           // the review desk, while it is open (views/health-review.js)
  compareArrivals: null,  // { slug, count, frame }: pairs Compare all found with no row to tick yet
  busyAway: {},           // slug -> what is running on a domain that is off screen
  healthTrace: null,      // { slug, text, lane, at }: the last thing done, in its lane's head
  leftRows: {},           // rowKey -> a row left as is this round: it keeps its place, with Undo
  rowArming: {},          // rowKey -> a row just brought back: its button arms a moment later
  groupVisible: {},       // group -> how many of its rows are shown
  laneRun: null,          // { i, n }: Repair all, while it runs
  semanticQuote: null,    // { slug, est, stale? }: the figures the Compare button wears
  semanticQuoteLoading: false,
  healthLive: '',         // what the section's one live region says

  pendingPlan: null,      // { kind: 'brokenLinks'|'orphans', plan, summary }

  // Semantic-duplicate scan result. STAMPED WITH THE SLUG IT WAS SCANNED
  // FOR — see activeSemanticScan() for why that stamp is load-bearing and
  // not merely tidy.
  //   { slug, pairs: [{keepFolder, keepSlug, removeFolder, removeSlug,
  //                    confidence, rationale, status}],
  //     cost, previewed: Set<pairKey>, preview: {key, data|error}|null }
  semanticScan: null,

  // Domain create/rename/delete form state (one at a time).
  //   { mode: 'create'|'rename'|'delete', slug?, displayName, description,
  //     template, busy, error, refusal }
  lifecycle: null,
  // v3.73.0: the outcome of a domain delete — where it went and how to
  // restore it — shown where the confirm card stood, at the top of the
  // column. Cleared by the next lifecycle form or a domain switch.
  lifecycleOutcome: null,

  // Wiki page browser for the active domain. Stamped with its slug for the
  // same reason semanticScan is — see activeBrowse().
  //   { slug, loading, error, entries, truncated, total, filter, folder }
  browse: null,

  // ── Knowledge folder (GET /api/config) ─────────────────────────────────
  // { domainsPath, domainsPathSource } or null before the first read. Read
  // here, in the view an EXISTING user lands on, rather than only in
  // Settings — see the "Where is my knowledge base" section below.
  kb: null,
  kbBusy: false,          // a picker is open, or a switch is being applied
  // The outcome of the LAST folder switch this session, or null.
  //   { state: 'success'|'attention'|'danger', title, detail,
  //     undoPath?: string }
  // `undoPath` is the folder we were pointed at BEFORE the switch, present
  // only when there is somewhere to go back to and going back is useful.
  kbNotice: null,
  // v3.87.1: the typed-path fallback shown under a picker refusal or failure
  // (`kbNotice.typedPath`). The last refusal of a typed path, or null, and
  // the text the person typed, kept across re-renders.
  kbTypedError: null,
  kbTypedValue: '',

  // ── Projects inside the active domain (v3.48.0) ────────────────────────
  //
  // A DOMAIN is where knowledge lives; a PROJECT is a thing you build inside
  // it, and it is what agent memory is kept per. Loaded from
  // GET /api/memory/:domain/projects.
  //
  // STAMPED WITH ITS SLUG, for exactly the reason state.semanticScan and
  // state.browse are: `state` here is module-scoped and survives leaving the
  // view, so an unstamped list could be rendered under a DIFFERENT domain's
  // heading — and this list carries a Delete button, so the consequence is
  // not a cosmetic one.
  //   { slug, loading, error, rows, truncated, canWrite, readonly }
  projects: null,

  // Project create/rename/delete/brief form state, one at a time. Mirrors
  // state.lifecycle exactly (same card shape, same busy/error fields, same
  // "read state, never the DOM" rule) rather than inventing a second
  // vocabulary for the same job.
  //   { mode: 'create'|'rename'|'delete'|'brief', slug, project?, name,
  //     brief, confirmText, busy, error, refusal }
  projectLc: null,

  // The last copy outcome from a project row, or null:
  //   { kind: 'marker'|'agent', project, ok, text }
  // Cleared on the next render that changes anything else, because a copy
  // confirmation that outlives the click reads as a state rather than as an
  // acknowledgement.
  //
  // ONE SLOT FOR BOTH ACTIONS, not two. They are mutually exclusive by
  // construction — a click replaces whatever the last one left — so a second
  // field could only ever hold a stale confirmation for the button you did
  // NOT just press, sitting under the one you did. `kind` says which, and
  // `text` is what actually reached the clipboard, which is what the refusal
  // path has to show.
  copied: null,

  // ── THE PER-DOMAIN SESSION CACHE (stale-while-revalidate) ──────────────
  //
  // THE REPORTED DEFECT, measured on the maintainer's 3,445-page `articles`
  // wiki before any of this existed (CDP, 1440x900, a rAF sampler on
  // `.dm-browse-card.getBoundingClientRect().height` plus a MutationObserver
  // on `#view-root`):
  //
  //   ENTERING the view   the card painted FULL at 16 ms from the state this
  //                       module had kept, sat there for eight tenths of a
  //                       second, and then collapsed 585 px -> 26 px at
  //                       834 ms and re-expanded at 844 ms. That late blink
  //                       is the reported one, and its cause was ORDERING:
  //                       loadBrowse ran after `await loadHealth`, i.e. after
  //                       a 750 ms whole-tree scan, and threw away a list it
  //                       was about to re-fetch identically.
  //   SWITCHING domain    26 px for ~60 ms (browse) and 89 px for 380-800 ms
  //                       (health), i.e. a 521-559 px collapse and re-expand,
  //                       seven `#view-root` replacements per switch.
  //
  // So the list and the project rows for a domain are KEPT, per slug, for the
  // session, and a switch back to one paints them immediately while a
  // revalidation runs behind it. `at` is the wall clock of the last
  // successful fill; nothing branches on it today, and it is recorded because
  // a cache with no age is a cache nobody can reason about later.
  //
  //   cache[slug] = { browse: {entries, memory, memoryTruncated, truncated,
  //                            total, window}, projects: {rows, truncated,
  //                            canWrite, readonly}, at }
  //
  // CORRECTNESS. This is a THIRD copy of data that is already slug-stamped
  // twice, so it is deliberately the WEAKEST of the three: it is keyed by
  // slug, it is only ever read for the slug it is keyed under, and what it
  // seeds is re-stamped with that same slug — so activeBrowse() and
  // activeProjects(), the existing LAYER 2, still independently refuse to
  // paint it under any other domain. A cache entry can therefore make the
  // screen STALE (bounded by the revalidation that always follows it); it
  // cannot make the screen WRONG.
  //
  // WHAT IS DELIBERATELY NOT CACHED. The health report — `selectDomain`
  // passes no keep flag to loadHealth and must not, because
  // scripts/test-next-loading-gate.js §7b pins "a domain SWITCH takes the
  // clearing path" as a safety property. The health panel's contribution to
  // the blink is closed by RESERVING ITS HEIGHT instead (see state.reserve),
  // which removes the jump without ever showing a figure that is not the one
  // this domain's own last completed scan produced.
  cache: Object.create(null),

  // The height, in CSS pixels, of the browse card and the health card as they
  // were LAST PAINTED WITH CONTENT. A placeholder that replaces one of them
  // reserves that height instead of collapsing to its own intrinsic size.
  //
  // MEASURED FROM THE DOM rather than hardcoded, because the right number is
  // a property of the domain you are leaving and the one you are arriving at,
  // and those differ: articles' browse card measured 585 px against projects'
  // 547, and their health cards 452 against 333. A fixed reserve would be
  // wrong for one of every two domains. Captured in render(), which runs
  // BEFORE setMain replaces the column, and never from a card that is itself
  // reserving (that would ratchet the number down to the placeholder's own
  // height on the second switch).
  //   { browse: number, health: number }
  reserve: null,

  // ONE-SHOT ENTER-ANIMATION TOKEN. `{ key, used }` — a block whose content
  // lands AFTER the shell's arrival fade (app.js crossFadeMount, 160 ms) has
  // already ended (a first, uncached
  // page list; a health report after a 750 ms scan) fades itself in on that
  // FILL ONLY. Written by the loader that produced the fill, consumed by the
  // first render that paints it, so a later re-render of the same content
  // does not fade again — a block that re-animates on every repaint is the
  // flicker this release is removing, wearing a nicer coat.
  reveal: null,

  // ── THE DOMAIN PAGE'S READING PREFERENCES (v3.64.0; INSTALL-WIDE v3.64.1)
  // `{ sources?: bool, shared?: bool, lens?: 'wiki'|'context'|'all' }` — ONE
  // row, not one per domain: which folds a domain page opens with, and which
  // lens its page list is showing. Read once at module load (below) and
  // written on every toggle; an ABSENT field is the designed default, never a
  // fallback: INGEST opens on a domain that has never been ingested into and
  // is closed once it has, and the lens starts on the wiki. See
  // SECTION_PREFS_KEY for why this stopped being keyed by domain.
  sectionPrefs: null,

  // The last lens reading views/shared.js reported for the domain on screen
  // — `{enabled, kind, contributingCount, mirrorCount}` or null before the
  // panel has loaded. It decides ONE thing: whether OVERVIEW's SHARED jump
  // is warranted. Never a connection object; the panel owns those.
  sharedLens: null,

  // That reading, derived once by sharedJumpReading() — `{show, value}`. The
  // markup and the no-repaint reveal both read THIS, so the tile the paint
  // draws and the tile the panel reveals cannot disagree.
  sharedJump: null,

  // ④'s head reading (v3.65.3), derived once by sharedHeadReading() from the
  // same report — '' until the panel has reported, and never a guess. The
  // markup reads THIS and the no-repaint write in onSharedLensChange() writes
  // the same string, so the next patch finds the two byte-equal.
  sharedReading: '',
  sharedLensSlug: null,   // the domain the Shared Brain panel last reported about

  // ── PHASE 3: the tabbed page ─────────────────────────────────────────
  tab: null,              // the selected tab (remembered install-wide, DOMAIN_TAB_KEY)
  openedTabs: {},         // (retired by "Your brain"; kept so a stale reader finds an object)
  // "Your brain" (B-3, 2026-12-02): a DETAIL panel shown in place of the tab
  // panels — { slug, id: 'shared' | 'projects' } — or null. Cleared by a tab
  // press, the back line and a domain switch.
  detail: null,
  // The Shared Brain connections this install has (GET /api/sharedbrain/list,
  // a local mtime scan, no network) — the "Goes to" line's names and their
  // "pages to send". null = not read (or Shared Brain off): no chips.
  sbList: null,
  pagesSort: { id: 'page', dir: 'asc' },
  pagesHidden: (() => { try { const v = JSON.parse(localStorage.getItem('curator-domain-columns-v1') || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } })(),
  files: null,            // { slug, loading, error, listing } — the Files tab (Pro)
  filesSort: null,
  projManage: null,       // the project whose manage strip is open
};


// `state` above is DELIBERATELY module-scoped and NOT reset on every
// onEnter (so leaving Domains and coming back preserves which domain was
// open), which means none of the "did the user switch domain?" checks
// already in this file (the `slug !== state.activeSlug` guards below) catch
// the case that actually broke: the user leaves the DOMAINS VIEW entirely
// for another view while a fetch is in flight. `state.activeSlug` doesn't
// change just because the view unmounted, so those existing guards stayed
// satisfied and a stale response clobbered whatever the new view had
// already painted — reproduced by opening Domains, immediately clicking
// Chat, and watching the health scan (or the ~15s semantic-dupe estimate,
// see H4) land on top of Chat a moment later.
//
// H1 re-audit fix: this variable is `myMountToken` and every guard in this
// file used to read it LIVE (`isCurrentMount(myMountToken)`), including
// from inside functions resuming after an await — which is exactly the bug
// this comment used to claim was closed and wasn't. `myMountToken` gets
// OVERWRITTEN by the next mount (including a re-entry into Domains itself),
// so a function that reads it late, after its own await, sees whatever the
// LATEST mount wrote, not the mount it actually started under. Every async
// function below now captures its own token as a local variable at entry
// (before any await) — from onEnter's parameter for the top-level
// loadDomainsList(), or from this variable for anything invoked
// SYNCHRONOUSLY by a real click (safe: nothing can re-mount between a click
// firing and the very next line of JS running) — and threads that local
// through to every render call and nested async call it makes, rather than
// re-deriving it later. Every other same-view raciness guard in this file
// (slug comparisons, `state.dismissedRecords = null` resets, etc.) is
// unrelated and stays exactly as it was.
let myMountToken = 0;

// A knowledge-folder switch drops the kept list (app.js dropKeptData, v4.5.1):
// the next visit starts from the loading state instead of painting the other
// folder's domains. A mounted Domains page re-reads through its own switch
// flow (applySwitchedFolder), so it is left alone. A NAMED import, called
// unguarded (v4.5.1 final round, re-audit open 6): it ships in the same
// app.js as registerView, and a `typeof` guard here made its absence a
// silent no-op — a kept list painted from the other folder, with no word.
onKeptDataDrop(() => {
  if (isCurrentMount(myMountToken)) return;
  state.loaded = false;
  state.domains = [];
});

// Delay-gated loading indicators for this view. Built in onEnter, cancelled
// in the teardown. See shared/loading-gate.js.
let loadGate = null;

// MEDIUM-5 fix (re-audit): tracks domains with a destructive WRITE
// genuinely in flight against the real backend. Deliberately survives this
// view's teardown — `busyKey` is reset there (see the M2 fix on
// registerView below) so a fresh mount's buttons aren't stuck disabled
// just because the user navigated away mid-action, but the underlying
// fetch/SSE stream doesn't stop just because the UI stopped watching it.
// Without this, navigating away during "Fix all safe" and back rendered
// every quick-maintenance button on that domain fully enabled while the
// original write was still hitting disk — a second click started a
// genuinely concurrent SECOND write (the backend's write-registry 409s
// it, so nothing corrupts, but the user just sees a confusing error
// instead of "one is already running, please wait"). Keyed by domain slug
// so a write in flight on domain A never disables domain B's own actions.
const inFlightWriteSlugs = new Set();

// MEDIUM-1 fix (this session): the five destructive write flows below —
// runFixSafe, fixAllOfType, applyPendingPlan (both broken-links AND
// orphans), and runMergeSemanticDuplicates — now ALSO register with the
// shell-wide write gate via beginDomainWrite() (app.js), acquired right
// after the operation starts and released unconditionally in each
// function's own `finally`. This is a DIFFERENT mechanism from
// inFlightWriteSlugs above, and this view needs BOTH — deleting either
// on the assumption it's now redundant would reopen a real bug:
//   - inFlightWriteSlugs (this view's own module-level Set) is what keeps
//     THIS view's own quick-maintenance buttons disabled across a remount
//     of THIS view (Domains -> another view -> back to Domains, mid-write)
//     — see the MEDIUM-5 comment above for why a fresh mount's `busyKey`
//     alone can't do that (busyKey resets on teardown; the real backend
//     write doesn't stop just because nobody's watching it).
//   - beginDomainWrite()'s shell-wide gate is what lets OTHER views (Sync,
//     Settings) know a write is running on THIS domain and disable THEIR
//     OWN controls accordingly. Before this fix, Sync's Push/Pull/Sync-now/
//     Disconnect buttons stayed fully enabled for the whole duration of a
//     Health write, and the user got a raw backend 409 (from routes/
//     sync.js's guardConcurrent() -> hasActiveWrites()) instead of a
//     disabled button with an explanation — reproduced live with a hung
//     fix-all-safe: all four Sync buttons [ENABLED] while the shell gate
//     reported { any: false }.
// Domain key: the PLAIN slug string (the `slug` parameter every one of
// these functions already takes), matching exactly what src/routes/
// health.js's own registerWrite(domain, ...) calls key on — `domain` is
// `req.params.domain`, i.e. the same plain slug, in every mutating handler
// in that file: POST /:domain/fix, /broken-links/apply, /orphans/apply,
// /fix-all-safe, /semantic-dupes/merge-batch, /fix-all. Cited by route,
// not by line number — line numbers rot, which is exactly what put a
// false claim here (see below). Never a composite key, so client and
// server can never disagree about which domain is busy.
// CORRECTED (MEDIUM-2, this session): a prior version of this comment
// claimed POST /:domain/fix — the route fixAllOfType below actually
// calls — had "NO registerWrite() of its own" and was unprotected against
// a concurrent sync/update. Re-verified directly against the current
// src/routes/health.js: that route checks isUpdateInProgress(), calls
// registerWrite(domain, 'health-fix'), and acquires the per-domain file
// lock before doing any work — identically to its five siblings above.
// There is no discrepancy and nothing to decide; the prior text sent
// whoever read it to re-open a hole that was already closed. See
// fixAllOfType's own comment below, corrected alongside this one.


// ═══════════════════════════════════════════════════════════════════════════
// THE HOSTED SECTIONS — INGEST and SHARED BRAIN, inside this page (v3.64.0)
// ═══════════════════════════════════════════════════════════════════════════
//
// ── WHY EVERY NEW IDENTIFIER IS REACHED FROM HERE AND NOT FROM renderMain ─
// THREE offline suites lift this file's `renderMain` (and one lifts `render`)
// by brace-matching the source and EXECUTING it inside `new Function` against
// a hand-written list of stubs — scripts/test-next-domain-card-order.js,
// scripts/test-next-domain-pages.js and scripts/test-next-domains-swr.js. A
// new free identifier inside either function is a ReferenceError in those
// sandboxes, i.e. a suite that CRASHES instead of asserting. Two of those
// three are not this package's to edit.
//
// So the seam is placed where every sandbox already stubs it: `setMain`. The
// shell's own setMain is imported under its real name (`shellSetMain`) and
// the name `setMain` is this module's own wrapper — so `renderMain` still
// calls `setMain(html, token)`, exactly as it did, its identifier set is
// byte-for-byte unchanged, and every existing sandbox keeps intercepting the
// paint at the same place. The fold shells themselves are written INLINE in
// renderMain for the same reason, and say so there.
//
// ── THE SAFETY RULE (D-J) ────────────────────────────────────────────────
// v3.46.0's defect: `dragover` fires continuously, the first one re-rendered,
// setMain replaced #view-root's innerHTML, and THE DROP TARGET WAS DESTROYED
// MID-DRAG — drag-and-drop simply did not work in the Mac app. The rule that
// fixed it lives inside views/ingest.js ("while a drag is in progress this
// view MUTATES, it never re-renders"). This page puts that zone under a
// SECOND, unrelated re-render source, so the rule has to become something
// this host obeys rather than a comment in a file it does not read.
//
// EVERY PATH THAT CAN REACH renderMain WHILE A HOSTED PANEL IS LIVE, enumerated
// (the record surveyed them; this is the list):
//   1. loadDomainsList's commit + its gate settle        (:868, :933)
//   2. loadKnowledgeBase / onChooseKnowledgeFolder / applySwitchedFolder /
//      onUndoKnowledgeFolder                             (:1145-:1243)
//   3. loadHealth — entry, revalidation and its settle    (:1374, :1405)
//   4. loadEstimates                                      (:1429, :1439)
//   5. loadProjects — entry and revalidation              (:2460, :2503)
//   6. loadBrowse — entry, revalidation and its settle    (:3884, :3964-5)
//   7. selectDomain (a domain switch)                     (:2345)
//   8. the domain/project lifecycle forms and their runs  (:1629-:1764, :4503-:4775)
//   9. the page-list filter box, facet chips and OVERVIEW tiles (:4925, :4974)
//  10. every health action, AI plan, SSE progress frame and semantic-scan
//      step                                              (:5910-:7012)
//  11. the loading gate's own onChange, on every mount    (:7184)
//  12. app.js's cross-view write gate is NOT one: this view does not
//      subscribe to it (views/ingest.js does).
// All twelve go through render() -> renderMain() -> setMain(), which is why
// ONE wrapper covers all of them.
//
// While either panel is busy this page PATCHES: it replaces the main column's
// changed children one by one and NEVER TOUCHES the two host sections, so the
// drop target keeps its node identity. It never SKIPS a paint — a quiesce
// that skipped would leave the loading gate's placeholder on screen over a
// card that has already loaded (SCENARIOS' "Domains 3"), which is why the
// fallback when a patch cannot map is a full repaint rather than nothing.

/** The one localStorage key this view owns: which of the two hosted folds are
 *  open, and which lens the page list is showing. Validated on read; a blocked
 *  or hostile store degrades to the designed defaults.
 *
 *  ── INSTALL-WIDE SINCE v3.64.1, AND THAT IS THE DEFECT IT CLOSES ─────────
 *  v3.64.0 remembered all three PER DOMAIN, and the maintainer reported the
 *  consequence on the first day: he opened INGEST, switched domain, and it was
 *  shut again — because a preference keyed by domain is not a preference, it
 *  is twelve of them, and a person who wants the ingest drop zone in front of
 *  them wants it in front of them everywhere. The same holds for SHARED BRAIN
 *  and for the PAGES lens: each is a statement about how this person reads a
 *  domain page, not about any one domain.
 *
 *  THE KEY DID NOT MOVE, and the SHAPE did not either — a row is still
 *  `{sources?, shared?, lens?}` under a key, and the key is now the literal
 *  `*`. That keeps `readSectionPrefs`'s validation and every storage-census
 *  entry true, and it is what lets the OLD per-domain shape be read rather
 *  than discarded: a stored file written by v3.64.0 is folded into the one row
 *  on the next read and superseded by the next write.
 *
 *  ① INGEST LEFT THIS KEY IN v3.65.2. It is no longer a fold — always open,
 *  no chevron — so there is nothing to remember about it, and the derived
 *  "open on a never-ingested domain" default went with the fold. The row is
 *  now `{shared?, lens?}`; a stored `sources` from an older copy is ignored
 *  on read and falls out of the file on the next write.
 *
 *  THE WRITE IS DUPLICATED AS A LITERAL in selectBrowseFacet, and that is
 *  deliberate, for the reason views/memory.js records for its own fold key:
 *  that function is LIFTED by brace-matching into a suite sandbox, so a call
 *  to a module-level helper there would be a ReferenceError — a crash rather
 *  than a failing assertion. The literal is pinned against this constant by
 *  scripts/test-next-domain-sections.js. */
const SECTION_PREFS_KEY = 'curator-domain-sections-v1';
const SECTION_LENSES = ['wiki', 'context', 'all'];
/** The one row's key. A literal that no domain slug can collide with:
 *  `isValidDomain` admits letters, digits, hyphens and underscores, never an
 *  asterisk — so a v3.64.0 file's rows and this one can never be confused for
 *  each other, which is what makes the migration below readable at a glance. */
const SECTION_PREFS_ROW = '*';
/** The ids the fold shells carry. The HOST elements are what the panels own;
 *  the FOLD elements are what the patch refuses to touch. */
const SOURCES_FOLD_ID = 'dm-sources-fold';
const SOURCES_HOST_ID = 'dm-sources-host';
const SHARED_FOLD_ID = 'dm-shared-fold';
const SHARED_HOST_ID = 'dm-shared-host';

/**
 * The stored file → ONE row, `{sources?, shared?, lens?}`.
 *
 * ── IT READS BOTH SHAPES, AND THE OLD ONE IS FOLDED RATHER THAN DROPPED ───
 * Every installed copy of v3.64.0 wrote one row per domain. Discarding them
 * would mean the release that makes the preference stick starts by forgetting
 * it, which is the opposite of the complaint. So every row is read in stored
 * order and each of the three fields takes the LAST value that names it.
 *
 * LAST, not first, not a majority, and the honest reason is that the old shape
 * carries NO RECENCY — there is no stamp in it, and key order is insertion
 * order (the order the domains were first touched), not the order they were
 * decided. Any fold of many rows into one has to pick; this one picks
 * deterministically, states that it is a one-time best effort, and is
 * superseded by the very next toggle the user makes. It runs at most once per
 * install: the first write after it replaces the file with the single row.
 *
 * VALIDATION IS UNCHANGED and applies to both shapes: only the literal true or
 * false under a known fold name, only one of three known lens values.
 * Everything else degrades to the designed default rather than to a guess.
 */
function readSectionPrefs() {
  try {
    const raw = localStorage.getItem(SECTION_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const row = {};
    for (const key of Object.keys(parsed)) {
      const v = parsed[key];
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      // `sources` IS NO LONGER READ (v3.65.2, I1). ① Ingest stopped being a
      // fold, so a stored `sources: true|false` from v3.64.x–v3.65.1 means
      // nothing any more. It is dropped HERE, on read, rather than carried:
      // the row this returns is what the next write stores, so the retired
      // field leaves the file on the next toggle of anything else, and until
      // then it is simply never consulted. No migration write — see below.
      // `shared` IS NO LONGER READ EITHER (v3.65.3). ④ Shared Brain went
      // the way ① did: always open, no fold, nothing to remember. Dropped on
      // read, gone from the file on the next write, no migration write.
      if (SECTION_LENSES.includes(v.lens)) row.lens = v.lens;
    }
    // THE MIGRATED FILE IS NOT WRITTEN HERE. This runs at module load, before
    // anything on screen; writing from a read would mean an install that only
    // ever LOOKS at the domain page rewrites its own storage, and a read that
    // writes is the shape nobody expects to find. The next toggle writes it.
    return row;
  } catch {
    // localStorage THROWS rather than returning null in a private window.
    return {};
  }
}

// ── READ ONCE, AND *HERE*, WHICH IS A CORRECTNESS RULE ────────────────────
// This line lived immediately under the `state` literal in the first cut, a
// few hundred lines ABOVE `SECTION_PREFS_KEY`. `readSectionPrefs` is a
// hoisted function declaration so it was callable — but the `const` it reads
// was still in its TEMPORAL DEAD ZONE, so the call threw, the try/catch that
// exists for a private window swallowed the ReferenceError, and every domain
// read back "no preference at all". FOUND IN THE BROWSER: the fold state was
// written to localStorage correctly and then ignored on the next load, in
// silence, with nothing on screen or in the console to say so. It sits after
// the declarations it depends on, and scripts/test-next-domain-sections.js
// pins that order — a dead zone is a fact about source order, so the guard
// is one too, with the swallow itself driven as its control.
state.sectionPrefs = readSectionPrefs();

/** Write the one row back under the one key, which is also what completes the
 *  migration: whatever per-domain rows the file held are replaced by this. */
function writeSectionPrefs() {
  try {
    localStorage.setItem(SECTION_PREFS_KEY,
      JSON.stringify({ [SECTION_PREFS_ROW]: state.sectionPrefs || {} }));
  } catch { /* private window, blocked site data, quota — the app forgets */ }
}


// Which element each panel is mounted into, and for which domain. Module
// level, not `state`: this is a fact about the live DOM, and `state`
// deliberately survives a teardown while the DOM does not.
let mountedSourcesEl = null;
let mountedSourcesDomain = null;
let mountedSharedEl = null;
let mountedSharedDomain = null;
// True once a paint has been patched around a busy panel, so the page can
// rebuild itself once, cleanly, the moment the panel goes idle.
let quiescedWhileBusy = false;
// ── FOLD TOGGLES THIS PAGE CAUSED ITSELF (v3.64.1) ────────────────────────
// A `<details>` fires `toggle` for a programmatic `open` change exactly as it
// does for a click, and the listener that hears it writes the user's
// preference. So a page that carries its own DERIVED default across a domain
// switch would record that default as an explicit choice — the same shape as
// the Context view's self-reopening documents fold, found the same day.
//
// A QUEUE, not a boolean and not a timer. The event is fired in a task of its
// own, so a flag cleared synchronously after the assignment would already be
// gone by the time the listener ran; and two folds can be written in one
// paint, so a single flag would suppress one write and leak the other. One
// entry is pushed per programmatic write and one is taken per event, in
// order, which is exactly the arithmetic the DOM guarantees.

/**
 * Would replacing the main column destroy something a hosted panel is in the
 * middle of? (D-J.)
 *
 * The two predicates are the AUTHORITATIVE reading — each panel answers about
 * its own state and each returns false whenever it is not mounted here, so a
 * drag that was in progress when a panel came down cannot quiesce this page
 * for the life of the mount. `onBusyChange` is an edge notification, never
 * the answer.
 */
function hostedSectionsBusy() {
  try {
    return ingestSectionBusy() || sharedSectionBusy();
  } catch {
    // A panel that throws from its own predicate must not take this page
    // down; the fail-safe direction is "not busy", which repaints — the
    // behaviour this page had before the panels existed.
    return false;
  }
}

/**
 * Replace the main column's CHANGED children and leave every unchanged one
 * exactly where it is — same nodes, same listeners, same scroll positions,
 * same drop target.
 *
 * ── IT RUNS ON EVERY PAINT NOW, NOT ONLY WHILE A PANEL IS BUSY (v3.64.1) ──
 * MEASURED ON MAIN, in a browser against a three-domain copy of the real
 * store, counting `#view-root` child replacements per switch: a CACHED switch
 * replaced the whole column 3–4 times and a COLD one SEVEN times. Each of
 * those is `innerHTML =` on the column — every section destroyed and rebuilt,
 * every enter animation replayed, every list scrolled back to the top —
 * because the domain page paints once on the switch and again as each of
 * health, projects and the page list lands. That is the "switching domains
 * flickers, pages and other data visibly repaint" the maintainer reported;
 * the DATA was already right, it was being redrawn three more times than it
 * moved.
 *
 * With the patch on every paint, a landing load replaces only the section it
 * changed. The first paint of a new domain still replaces the column — every
 * section's content genuinely differs — and the three that follow it replace
 * one child each.
 *
 * ── THE BUSY RULE IS UNCHANGED AND STILL ABSOLUTE (D-J) ──────────────────
 * While a hosted panel is busy — a drag held over the INGEST drop zone, a
 * running batch, a Shared Brain push — that fold is SKIPPED entirely, so its
 * node identity survives the paint. While nothing is busy the fold is an
 * ordinary child and is replaced when its markup moved, which is what keeps
 * its summary ("last ingest 3 days ago") honest across a domain switch;
 * `mountHostedSections` re-points the panel afterwards, which its own contract
 * already covers ("A NEW ELEMENT is a real remount").
 *
 * ── AND IT NEVER WRITES A LOADER OVER LOADED CONTENT ─────────────────────
 * Only while a panel is busy, where replacing real content with a ghost
 * mid-drag would be a worse flicker than the one being removed. Outside that,
 * a section going from content to its own loading state IS the honest paint:
 * on a domain switch the content that is there belongs to the domain being
 * left, and this file's oldest invariant is that domain A's rows never appear
 * under domain B's heading.
 *
 * Returns true when the paint has been delivered this way, false when the
 * column's SHAPE moved (a different branch of renderMain, a knowledge notice
 * appearing, a domain that vanished) and a positional patch would therefore
 * put a section in the wrong place. A false answer is a full repaint, never a
 * dropped one — and every check happens BEFORE the first write, so a refused
 * patch never leaves half a column behind.
 */
function patchMainAroundHosts(html, token) {
  if (typeof document === 'undefined' || !document.getElementById || !document.createElement) return false;
  // A paint from an abandoned mount is dropped here exactly as setMain drops
  // it — reporting it as "patched" is correct: nothing should reach the DOM.
  if (!isCurrentMount(token)) return true;
  const root = document.getElementById('view-root');
  const live = root && root.firstElementChild;
  if (!live || !live.classList || !live.classList.contains('main-inner')) return false;
  const next = document.createElement('div');
  next.innerHTML = html;
  // ── THE INCOMING CHILDREN ARE SNAPSHOT INTO AN ARRAY, AND THAT IS A
  // CORRECTNESS RULE RATHER THAN A STYLE ──────────────────────────────────
  // `next.children` is a LIVE HTMLCollection, and `replaceChild` below MOVES
  // a node out of it into the live column — so reading it by index while
  // replacing from it walks a list that is shrinking under the loop. Every
  // index after the first replacement points one element too far, which is
  // how a patch comes to compare the page list against Projects and the
  // INGEST fold against the section above it. FOUND IN THE BROWSER, by the
  // mandatory drag measurement: with only the last section changed the bug
  // is invisible (nothing is removed before the host), and pressing an
  // OVERVIEW figure — which repaints the stat cards, i.e. the FIRST section
  // that differs — shifted every later index by one, the id check refused,
  // and the whole column repainted with a drag held over it. `live.children`
  // is also live but never changes LENGTH here, so it is read directly.
  const incoming = Array.prototype.slice.call(next.children);
  if (incoming.length !== live.children.length) return false;
  // ── THE SHAPE IS CHECKED IN FULL BEFORE ANYTHING IS WRITTEN ─────────────
  // A patch that refused halfway would leave the column half old and half
  // new, which is worse than either. The only refusal reason is a host fold
  // that moved, so this pass looks for exactly that.
  for (let i = 0; i < incoming.length; i++) {
    const before = live.children[i];
    const after = incoming[i];
    const hosted = before.id === SOURCES_FOLD_ID || before.id === SHARED_FOLD_ID
      || after.id === SOURCES_FOLD_ID || after.id === SHARED_FOLD_ID;
    // The one rule. If the two trees disagree about WHICH host sits here, the
    // shape moved and this patch would be a lie.
    if (hosted && before.id !== after.id) return false;
  }
  // `protect` is taken ONCE, before the write, so a panel that goes idle
  // between two children cannot leave one fold skipped and the other
  // replaced. D-J's rule in one variable.
  const protect = hostedSectionsBusy();
  for (let i = 0; i < incoming.length; i++) {
    const before = live.children[i];
    const after = incoming[i];
    const hosted = before.id === SOURCES_FOLD_ID || before.id === SHARED_FOLD_ID
      || after.id === SOURCES_FOLD_ID || after.id === SHARED_FOLD_ID;
    if (hosted) {
      // ── A HOSTED FOLD IS NEVER REPLACED, BUSY OR IDLE ──────────────────
      // While a panel is busy this is D-J: the drop target has to be the same
      // node object it was before the paint. While it is IDLE the reason is
      // different and just as binding — the fold's BODY belongs to the panel,
      // which has written its own markup into the host since this page last
      // composed it, so the freshly-composed fold (an empty host) can never
      // be byte-equal to the live one. Comparing them replaces the fold on
      // every single paint, which remounts the panel on every single paint.
      // MEASURED before this branch existed: on a cached domain switch both
      // folds were replaced twice and on a cold one four times each.
      //
      // So the ownership is split where it actually lies: the panel owns the
      // body, and this page owns the SUMMARY — the numeral, the title and the
      // meta reading ("last ingest 3 days ago"), which belong to the domain
      // and must not go stale across a switch. Only that child is patched.
      // ── WHICH TAB IS SHOWN IS CARRIED, BUSY OR IDLE (phase 3) ───────────
      // The fold is a tab panel now: the page owns only its `hidden` (the
      // selected tab), and that is carried even while the panel is busy — a
      // tab switch during a running batch must show the tab that was pressed,
      // and toggling `hidden` never touches the panel's nodes.
      if (typeof after.hasAttribute === 'function' && before.hidden !== after.hasAttribute('hidden')) {
        before.hidden = after.hasAttribute('hidden');
      }
      continue;
    }
    // `data-lb-wired` is the listbox's own hydration mark (shared/listbox.js),
    // written after this page composed the markup: it is not a difference, and
    // counting it would replace the header — and close its open menu — on
    // every paint.
    if (before.outerHTML.replace(/ data-lb-wired="1"/g, '') === after.outerHTML) continue;
    // Wiki health keeps its nodes across a paint; see morphHealthSection. A
    // refusal or a failed patch lands on the line below it, the whole-section
    // replacement every other section gets. `typeof` because a suite lifts this
    // function into a sandbox that has no morphHealthSection.
    if (typeof morphHealthSection === 'function' && morphHealthSection(before, after)) continue;
    live.replaceChild(after, before);
  }
  return true;
}

/**
 * THIS MODULE'S setMain. Every branch of renderMain still calls it by that
 * name (see the header above for why the seam is here).
 *
 * View-mode behaviour is unchanged: the shell's setMain, with its own mount
 * token guard. The two additions are the busy-quiesce and the mount pass,
 * which has to run AFTER the column exists and therefore cannot live in
 * renderMain's own body ahead of the paint.
 */
function setMain(html, token) {
  // THE PATCH IS TRIED FIRST, ALWAYS (v3.64.1) — see patchMainAroundHosts for
  // the measurement. `shellSetMain` is the fallback for a column whose SHAPE
  // moved, and it is still what paints the first frame of a view (there is no
  // `.main-inner` to patch yet, so the patch declines).
  const busy = hostedSectionsBusy();
  if (patchMainAroundHosts(html, token)) {
    // The one clean rebuild once the panel is idle is owed only if a BUSY
    // paint was patched — an ordinary patched paint is complete on its own.
    if (busy) quiescedWhileBusy = true;
  } else {
    shellSetMain(html, token);
  }
  mountHostedSections(token);
}

/** A panel's busy edge. The page consults the predicate itself before every
 *  paint, so the only thing this buys is the ONE clean rebuild once the panel
 *  is idle again — a column that was patched around a drop zone catches up
 *  the moment the drag ends. */
function onHostedBusyChange(busy) {
  if (busy || !quiescedWhileBusy) return;
  quiescedWhileBusy = false;
  if (isCurrentMount(myMountToken)) render(myMountToken);
}


/**
 * What the Shared Brain panel knows about THIS domain: whether it is in one
 * decides whether Simple draws the Shared Brain tab.
 */
function onSharedLensChange(summary) {
  const before = state.activeSlug ? domainInShared(state.activeSlug, false) : false;
  state.sharedLens = summary && typeof summary === 'object' ? summary : null;
  state.sharedLensSlug = mountedSharedDomain;
  state.sharedReading = sharedHeadReading(state.sharedLens);
  // The Shared Brain TAB appears in Simple only when the domain is in one, so a
  // report that changes that answer repaints. Safe from the old loop: the
  // column patch never replaces the hosted fold, so the panel is not
  // remounted and does not report again.
  const after = state.activeSlug ? domainInShared(state.activeSlug, false) : false;
  if (before !== after && isCurrentMount(myMountToken)) render(myMountToken, 'idle');
  // "Goes to" (B-3): the panel's report means its list changed (a join, a
  // leave, a send); the line re-reads the connections and their counts.
  // `typeof` guarded: suites lift this function into sandboxes without it.
  if (typeof loadSharedList === 'function' && isCurrentMount(myMountToken)) {
    loadSharedList(myMountToken, true).catch(reportAsyncActionFailure);
  }
}

/**
 * ④'s head reading, from the panel's report (v3.65.3).
 *
 * '' while nothing has been reported, and '' when the flag or the list could
 * not be read — "could not tell" must never render as "off" or "not part of
 * any". That was the v3.65.2 defect (D6): the section read "not connected"
 * beside a card showing the connection, because the panel reported its
 * loading state as `enabled: false`.
 */
function sharedHeadReading(summary) {
  if (!summary || typeof summary !== 'object' || summary.error) return '';
  if (summary.enabled !== true) return 'off in this copy of The Curator';
  const label = typeof summary.label === 'string' ? summary.label : '';
  const contributing = summary.contributingCount || 0;
  if (summary.kind === 'contributing' && contributing > 0) {
    return contributing === 1 && label ? 'contributes to ' + label : 'contributes to ' + contributing;
  }
  if (summary.kind === 'mirror' && (summary.mirrorCount || 0) > 0) {
    return label ? 'read-only copy of ' + label : 'mirror';
  }
  if (summary.orphan) return 'no connection';
  return 'not part of any';
}


/**
 * Mount, re-point or take down the two panels, and bind the folds.
 *
 * Called from setMain (after the column exists) and from the fold toggle.
 * Idempotent: it does the minimum each panel's own contract asks for.
 *
 *   · A NEW ELEMENT is a real remount — the old one went with the innerHTML.
 *   · A DOMAIN SWITCH on the SAME element re-points the Shared Brain panel
 *     without tearing it down (its mount is idempotent on one element, so a
 *     push in flight and a shown-once admin token both survive), and remounts
 *     Ingest, whose destination is what changed.
 *   · ① INGEST IS ALWAYS WANTED when its section exists (v3.65.2 — it is
 *     no longer a fold). What follows about a CLOSED fold is ④'s alone.
 *   · A CLOSED fold takes its panel down — the same contract as leaving the
 *     view: a live batch is server-backed and is re-adopted, paused, when the
 *     fold is opened again. It is NOT taken down while the panel is busy,
 *     because a fold can only be closed by a click and a busy panel is one
 *     holding something a click should not destroy; the rebuild in
 *     onHostedBusyChange collects it the moment it is idle.
 *   · A `shared-*` MIRROR renders no INGEST section at all (views/ingest.js
 *     refuses a mirror as a destination), so there is nothing to mount and
 *     anything standing is taken down.
 */
function mountHostedSections(token) {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const slug = state.activeSlug;
  const srcFold = document.getElementById(SOURCES_FOLD_ID);
  const srcHost = document.getElementById(SOURCES_HOST_ID);


  // ── THE ONBOARDING DEEP LINK (package A's requestDomainFold) ───────────
  // Read through the namespace import, never as a named one: a static named
  // import of an export that does not exist is a HARD module-load error in
  // ESM and takes the whole shell to a blank page, and this consumer and its
  // producer land in different packages. The shell's own degradation
  // contract covers the miss — "it can fail to help; it cannot break
  // anything": an unread request leaves the user on Domains with the section
  // in front of them, which is where the request was trying to put them.
  //
  // ① IS ALWAYS OPEN SINCE v3.65.2, so the request no longer OPENS anything:
  // it LANDS the user on the section — its head scrolled into view and focus
  // on its title, so a keyboard or screen-reader user arrives where a
  // sighted one does. Still consumed only once the section exists (a
  // loading-branch paint leaves it pending for the next paint), and still
  // self-clearing, so it fires once.
  if (srcFold && typeof shell.consumeDomainFoldRequest === 'function') {
    const asked = shell.consumeDomainFoldRequest();
    if (asked && asked === (shell.ADD_SOURCES_FOLD || 'add-sources')) {
      // Phase 3: the Add TAB is selected and takes focus.
      switchDomainTab('add');
    }
  }

  // ── INGEST ────────────────────────────────────────────────────────────
  // Wanted whenever the section exists: there is no closed state to honour.
  const srcWanted = !!(srcFold && srcHost);
  if (!srcWanted) {
    if (mountedSourcesEl && !(mountedSourcesEl === srcHost && ingestSectionBusy())) {
      unmountIngestSection();
      mountedSourcesEl = null;
      mountedSourcesDomain = null;
    }
  } else if (srcHost !== mountedSourcesEl || mountedSourcesDomain !== slug) {
    mountIngestSection(srcHost, { domain: slug, token, onBusyChange: onHostedBusyChange });
    mountedSourcesEl = srcHost;
    mountedSourcesDomain = slug;
  }

  // ── SHARED BRAIN ──────────────────────────────────────────────────────
  // Retired from the domain page (integration of Your brain + Team's brain,
  // 2026-12-02): a domain's Shared Brains are Team's brain's pages, reached
  // from "Goes to" and "···" (goToTeamBrain). The page no longer draws the
  // hosted fold, so nothing mounts here; a panel a previous paint left busy
  // is taken down only once it is idle (the view's teardown does it always).
  if (mountedSharedEl && !sharedSectionBusy()) {
    unmountSharedSection();
    mountedSharedEl = null;
    mountedSharedDomain = null;
  }
}

/** What ④ needs to know about a domain it names (v3.65.3): the install's
 *  own domain index — the identity dot's key (design rule 5), the SAME order
 *  the sidebar rows are painted in — and its page count. Read at render
 *  time, so it is never stale after a switch or a pull. */
function describeDomainForShared(slug) {
  const list = Array.isArray(state.domains) ? state.domains : [];
  const d = list.find((x) => x && x.slug === slug) || null;
  // `slot` is the domain's RECORDED identity slot (v3.76.0), never a position.
  // `name` (v4.7.0): the domain's display name, for the Shared Brain tab's
  // sentences ("in Early Computing", never the slug when a name exists).
  return { slot: d ? d.identitySlot : null, pages: d && typeof d.pageCount === 'number' ? d.pageCount : null,
    name: d && typeof d.displayName === 'string' && d.displayName ? d.displayName : null };
}


// ── Fetch helpers ──────────────────────────────────────────────────────────

async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON error page etc. */ }
  if (!res.ok) {
    // The plain sentence (deliberate server prose unchanged, so the 409 and
    // ` no longer exists` readers below still see the server's own words),
    // with the technical text kept on err.detail for the line under it.
    const err = errorFromResponse(res, body);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

// Minimal SSE-over-POST reader. The server writes `event: <type>\ndata:
// <json>\n\n` frames (see src/routes/health.js); this parses the raw
// stream without any library. onEvent(type, payload) fires per frame.
async function streamSSE(url, body, onEvent) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok || !res.body) {
    let parsedBody = null;
    try { parsedBody = await res.json(); } catch { /* ignore */ }
    // L1 fix (this session): mirror fetchJSON's shape (err.status / err.body)
    // on this pre-stream failure path. Without it, classifyDomainError's
    // 409-detection (`err.status === 409 || err.body.conflict`) could never
    // fire for a caller fed by streamSSE, because a bare `new Error(msg)`
    // carries neither field — verified live: a real write-registry 409 on
    // /semantic-dupes/merge-batch (the route refuses BEFORE the SSE stream
    // starts — see routes/health.js's isUpdateInProgress()/registerWrite()
    // check ahead of `res.setHeader('Content-Type', 'text/event-stream')`)
    // rendered as the generic "Could not merge duplicates — …" error banner
    // instead of the dedicated refusal banner, on the single most
    // destructive flow this file has. This branch is genuinely reachable
    // for a 409: only a mid-stream failure (the `type === 'error'` frame
    // handlers in each caller's onEvent) is a plain processing error with
    // no conflict shape, because the backend's write-registry/file-lock
    // refusals all happen before it ever calls res.flushHeaders() — so
    // those throws are deliberately left as bare Errors.
    const err = errorFromResponse(res, parsedBody);
    err.status = res.status;
    err.body = parsedBody;
    throw err;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  // NIT fix (re-audit, third round): every caller's `onEvent` deliberately
  // throws on an `error` frame (`if (type === 'error') throw new Error(...)`)
  // to signal a failure back to streamSSE's own caller — but that throw
  // used to propagate straight out of this function with the reader
  // neither cancelled nor released, leaving the stream lock (and, until
  // GC, the underlying connection) held open longer than necessary.
  // `try/finally` covers BOTH exit paths — the throw, and normal
  // completion via `done` — with one `cancel()` call; cancelling an
  // already-closed reader is a harmless no-op per spec.
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let type = 'message';
        let data = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) type = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data) continue;
        let parsed;
        try { parsed = JSON.parse(data); } catch { continue; }
        onEvent(parsed.type || type, parsed);
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

// ── Formatting helpers ─────────────────────────────────────────────────────

// COST HONESTY: this used to be `n < 0.01 ? n.toFixed(4) : n.toFixed(2)`,
// which rendered every charge below $0.00005 as the literal string
// `$0.0000` — a PAID action (the quick-maintenance badge sits on buttons
// that make real AI calls) labelled as free, on the one surface whose
// entire purpose is to state the cost before the user commits to it.
// Delegated to the shared formatter so the rule "a non-zero cost never
// renders as zero" has exactly one implementation; see format-usd.js for
// why it is imported rather than copied, and for the two byte-pinned
// siblings in ingest-queue-logic.js that could not be fixed with it.
function formatUsd(n) {
  return formatUsdHonest(n);
}

// Cost-readout helper for Health AI estimate/plan payloads (health-ai.js's
// costFields(): {estimatedUsd, priceKnown, costNote}). A known price keeps
// its exact prior rendering via formatUsd(). An UNPRICED model (reachable
// today via the documented LLM_MODEL= override, or a fallback rung with no
// entry in llm.js's price table) used to render as no cost text at all
// (the quick-action badge simply never appeared) or a bare 'unknown' — this
// surfaces the server's own costNote instead, so the wording has one
// source of truth. `compact: true` (the per-button badge, where a full
// sentence would break the pill layout) uses a short 'cost unknown' instead
// of the longer server sentence. Returns null only when there's no
// estimate to report (matching every existing caller's prior null-check).
function costReadout(est, { compact = false } = {}) {
  if (!est || est.error) return null;
  // THE BADGE SAYS IT IS AN ESTIMATE (v3.72.1, F10). Every token figure
  // behind it is a heuristic (health-ai.js's per-pair / per-page budgets), and
  // a bare "$0.03" on a button reads as a price. The full sentence already
  // says "Estimated cost …", so only the compact badge gains the "≈".
  // A zero is a free model's exact cost, and "< $0.0001" is already a bound,
  // so neither gains the mark.
  if (typeof est.estimatedUsd === 'number') {
    // v4.11.2 (O11 D1): a price ON a button or a confirm (compact) is the kit's
    // ONE format (formatUsdTypical, as button({paid}) writes it: 1 significant
    // figure under a cent, 2 from a cent); the full sentence keeps its figure.
    const usd = compact && est.estimatedUsd > 0 ? (formatUsdTypical(est.estimatedUsd) || formatUsd(est.estimatedUsd)) : formatUsd(est.estimatedUsd);
    return compact && est.estimatedUsd > 0 && usd.charAt(0) !== '<' ? '\u2248 ' + usd : usd;
  }
  // A FREE model's cost is KNOWN and it is zero — `priceKnown: true` with a null
  // `estimatedUsd`. Before this, the compact branch returned before ever reading
  // the note, so the spend button read "cost unknown" on the ONE model whose cost
  // is certain, directly beneath copy promising every AI action shows its cost
  // first. Eighth instance in v3.15.0 of a fact and its ABSENCE collapsed into one
  // value. Never render `$0.00` here: `estimatedUsd: 0` makes the frozen /old
  // renderer print `$0.0000`, which is what format-usd.js exists to prevent.
  if (compact) return est.priceKnown ? 'free' : 'cost unknown';
  return (typeof est.costNote === 'string' && est.costNote) || 'cost unknown';
}

// For a full ISO TIMESTAMP only — never a bare `YYYY-MM-DD` (that is
// formatDayAge's; see lastWriteReading). v3.72.1 (F12): the words are the app
// clock's own (shared/age.js formatAge, which shared/age-ticker.js writes on
// every tick), so an age painted here and the same age a second later from
// the ticker are one vocabulary, not "4 minutes ago" turning into "4 min ago".
function relTime(iso) {
  if (!iso) return 'never';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 'never';
  return formatAge(Math.max(0, Math.round((Date.now() - t) / 1000))) || 'never';
}

/**
 * THE HEALTH MARK ON A DOMAIN ROW (v3.76.0) — three states, never two.
 *
 * Until v3.76.0 a row showed the attention dot for open issues and NOTHING
 * otherwise, so a domain nobody had scanned looked exactly like a clean one:
 * "no mark" meant both "no issues" and "we do not know". Now:
 *
 *   · NOT CHECKED (no scan result on this machine — v3.77 persists them
 *     across restarts) — a HOLLOW ring,
 *     `.dm-row-unscanned-dot`, and the row's accessible name says "Health not
 *     checked yet — open this domain to run a scan" (opening a domain runs its
 *     scan). While that scan is running on the open domain it says so.
 *   · ISSUES — the filled attention dot, `.dm-row-attn`, and "N open health
 *     issues, checked <age>".
 *   · CLEAN — no glyph (the calm state stays quiet), and "No open health
 *     issues, checked <age>" in the accessible name. Said only with a scan
 *     result in hand: never "no issues" without one.
 *
 * The words ride as `.visually-hidden` text inside the row's own button — the
 * same reason the RO badge does (a `title=` is hover-only, and a <button>
 * cannot hold the info-mark button). The ring's meaning for a sighted user is
 * in the Domains ⓘ (`domains.page`).
 *
 *   · STALE (v3.77) — a persisted scan from before the wiki last changed:
 *     the hollow ring again, never its count, and "Health checked <age>,
 *     before the wiki last changed — open this domain to rescan".
 *
 * `entry` is healthSummary's value: `{count, scannedAt, stale?}`, or a bare count
 * (older state), or undefined. PURE — `now` is passed in. Returns TRUSTED
 * host markup (an integer and fixed words; the age is formatAge's words).
 */
function domainHealthBadgeHtml(entry, now, scanning, snoozedUntil) {
  // Fix round A (audit M2, gate #9/#14): the row's mark counts CHOICES — the
  // rows of Health's "Your choices", the same figure as the domain header,
  // the Health tab and Home — never the raw issue total. Free repairs alone
  // are not a need (a hollow ring, said in words). A summary kept before
  // choices were recorded is "not checked".
  const e = typeof entry === 'number' ? { choices: entry, scannedAt: null }
    : (entry && typeof entry === 'object' ? entry : null);
  const count = e && Number.isInteger(e.choices) && e.choices >= 0 ? e.choices : null;
  const free = e && Number.isInteger(e.free) && e.free > 0 ? e.free : 0;
  const t = e && e.scannedAt ? Date.parse(e.scannedAt) : NaN;
  const age = Number.isFinite(t) && Number.isFinite(now)
    ? formatAge(Math.max(0, Math.round((now - t) / 1000))) : null;
  if (count === null) {
    return '<span class="dm-row-unscanned-dot" aria-hidden="true"></span>' +
      '<span class="visually-hidden">' +
      (scanning ? 'Health check running' : 'Health not checked yet \u2014 open this domain to run a scan') +
      '</span>';
  }
  // v3.77 — STALE: a scan from before the wiki last changed (served by
  // GET /api/domains/stats from the persisted summary). Its count is about a
  // wiki that no longer exists, so it is never shown as a count: the same
  // hollow ring as "not checked", with the truth in words.
  if (e.stale === true) {
    return '<span class="dm-row-unscanned-dot" aria-hidden="true"></span>' +
      '<span class="visually-hidden">' +
      (scanning ? 'Health check running'
        : 'Health checked' + (age ? ' ' + age : '') + ', before the wiki last changed \u2014 open this domain to rescan') +
      '</span>';
  }
  const when = age ? ', checked ' + age : '';
  // Audit F4: snoozed on Home → the same count, grey (out of the ◆, still said).
  if (count > 0 && typeof snoozedUntil === 'string' && snoozedUntil) {
    return '<span class="dm-row-health" data-state="off" aria-hidden="true">' + markerShape('off', 10) + count + '</span>' +
      '<span class="visually-hidden">' + count + (count === 1 ? ' choice waits' : ' choices wait') + ', snoozed' + when + '</span>';
  }
  if (count > 0) {
    return '<span class="dm-row-health" data-state="needs-you" aria-hidden="true">' + markerShape('needs-you', 10) + count + '</span>' +
      '<span class="visually-hidden">' + count + (count === 1 ? ' choice waits' : ' choices wait') + when + '</span>';
  }
  if (free > 0) {
    return '<span class="dm-row-unscanned-dot" aria-hidden="true"></span>' +
      '<span class="visually-hidden">' + free + (free === 1 ? ' free repair' : ' free repairs') + when + '</span>';
  }
  return '<span class="dm-row-health" data-state="ready" aria-hidden="true">' + markerShape('ready', 10) + '</span>' +
    '<span class="visually-hidden">Healthy' + when + '</span>';
}

function pluralize(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

function countSafeFixable(report) {
  if (!report) return 0;
  const suggested = (report.brokenLinks || []).filter((i) => i.suggestedTarget).length;
  return suggested
    + (report.crossFolderDupes || []).length
    + (report.hyphenVariants || []).length
    + (report.folderPrefixLinks || []).length
    + (report.missingBacklinks || []).length
    + (Array.isArray(report.summaryLinkSections) ? report.summaryLinkSections.length : 0);
}

// v3.83.0 — whole numbers with thousands separators, and a size. Kit v1
// (2026-11-27): both go through shared/format.js, the ONE figure formatter —
// the size divisor is 1024 there (it was 1000 here), so this card and every
// other size in the app agree. Plain functions so the suites that lift one
// view function can lift these beside it (they inject fmtSize/fmtCount).
function fmtInt(n) { return fmtCount(Number(n) || 0); }
function fmtKB(bytes) { return fmtSize(Number(bytes) || 0); }
function countOf(n, one, many) { const v = Number(n) || 0; return fmtInt(v) + ' ' + (v === 1 ? one : many); }

function totalOpenIssues(report) {
  if (!report) return 0;
  let n = 0;
  for (const cat of HEALTH_CATEGORIES) n += (report[cat.key] || []).length;
  return n;
}

// ── Data loading ───────────────────────────────────────────────────────────

// ── THE ARRIVAL REQUEST, HELD ACROSS ONE await (P1-9) ────────────────
//
// `onEnter` consumes app.js's domain request SYNCHRONOUSLY and writes the
// slug straight into `state.activeSlug` (see the call site for why it has to
// happen before `loadDomainsList` runs). What it cannot do there is CHECK the
// slug: the domain list has not been read yet, and the whole point of the
// early write is that it happens before that read.
//
// So the request's two halves separate. The slug is applied immediately and
// VERIFIED in `loadDomainsList`'s commit, where the list finally exists. This
// variable is what carries it across, and it is cleared at the verification
// whether the slug was found or not — a request is spent when it has been
// ACTED ON, not when it has been granted.
let arrivalRequest = null;

async function loadDomainsList(token) {
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  // ── A RETURN PAINTS WHAT IT ALREADY HAS (v4.5.1) ──────────────────────
  // `state` outlives the view, so a return to Domains already holds the
  // domain list and the open domain's data. Blanking it here (`loaded =
  // false`) painted the head-only branch — a bare heading and an empty
  // sidebar — on every visit while the same list was read again (the
  // navigation audit, 2026-11-29). With a list in hand the page paints it at
  // once and the read below revalidates it in place (the stale-while-
  // revalidate rules: every cached figure is slug-stamped and re-checked at
  // render time, so nothing is shown under the wrong domain). Only the FIRST
  // visit, or one after a failed read, starts from the loading state.
  // (Inline, not a helper: suites lift this function by brace-matching, and a
  // new free identifier in its body would be a ReferenceError there.)
  const cached = state.loaded === true && !state.loadError && Array.isArray(state.domains) && state.domains.length > 0;
  if (!cached) {
    state.loaded = false;
    state.loadError = null;
  }
  render(token);

  // ── THE AI PROBE RIDES ALONGSIDE THE STATS READ, NOT BEHIND IT ─────────
  //
  // GET /api/health/ai-available is free, local and has no network in it
  // (measured 0.8-2.5 ms), and it depends on nothing this function has yet
  // read. It used to sit between the stats read and the health scan purely
  // because that is the order the lines were written in, which made a serial
  // chain out of two independent reads.
  //
  // .catch HERE, AT CREATION, not at the await below: a promise that rejects
  // before anything is awaiting it is an unhandled rejection, and the
  // fail-safe answer to "can this install call an LLM" is no.
  const aiProbe = fetchJSON('/api/health/ai-available')
    .then((info) => {
      if (!isCurrentMount(token)) return;
      state.aiAvailable = !!info.available;
      state.aiProvider = info.provider || null;
      state.aiModel = info.model || null;
      // v3.67.0: the run line's source. The route's own `runsOn` when it
      // sends one; otherwise (a backend without it) the same fact rebuilt
      // from the two fields it always sent — `available: false` is exactly
      // getProviderInfo() throwing, which is exactly describeRun's needsKey.
      state.aiRunsOn = (info.runsOn && typeof info.runsOn === 'object') ? info.runsOn
        : (info.available ? { job: 'wiki-health', needsKey: false, provider: info.provider || null,
            model: info.model || null } : { job: 'wiki-health', needsKey: true });
    })
    .catch(() => { if (isCurrentMount(token)) { state.aiAvailable = false; state.aiRunsOn = null; } });

  // The state commit is captured rather than applied, so `state.loaded`
  // flips at the moment we PAINT rather than the moment the response
  // lands. That is what lets the min-visible clamp actually hold a loader
  // that has been shown — flipping `loaded` early would let the very next
  // render (this function continues on to loadHealth) paint through it.
  let commit;
  try {
    // One read per arrival, shared with the hosted Add panel (fix round A).
    const data = typeof readDomainStats === 'function'
      ? await readDomainStats(() => fetchJSON('/api/domains/stats')) : await fetchJSON('/api/domains/stats');
    if (!isCurrentMount(token)) return; // H1 fix
    commit = () => {
      const nextRows = Array.isArray(data.domains) ? data.domains : [];
      // F9 (v3.72.1): a sidebar dot scanned earlier this session is dropped
      // for every domain whose stats moved since — an ingest elsewhere, a
      // sync, an MCP compile. See staleHealthSlugs.
      for (const s of staleHealthSlugs(state.domains, nextRows)) delete state.healthSummary[s];
      // v3.77: …and then re-seeded from the server's persisted summary, which
      // says honestly whether that scan predates the wiki's last change.
      seedHealthSummaries(state.healthSummary, nextRows);
      state.domains = nextRows;
      state.readonlySet = new Set(data.readonlyDomains || []);
      // ── THE REQUESTED DOMAIN IS CHECKED HERE, AND ONLY HERE (P1-9) ────
      //
      // `onEnter` has already written the requested slug into
      // `state.activeSlug`, so the ORDINARY fallback below is also the
      // request's fallback: a slug this install does not have fails
      // `state.domains.some(...)` and is replaced by the first row, which is
      // exactly what an unrequested arrival does. Nothing new can go wrong.
      //
      // But it must not go wrong SILENTLY. A miss is disclosed on the console
      // rather than rendered as a screen about a domain the user did not ask
      // for, with nothing saying so. Never a throw: landing somewhere real is
      // a worse answer than the one that was asked for and a much better one
      // than a broken screen — the argument views/memory.js's
      // `takePendingProject` records for the same shape, one view over.
      const want = arrivalRequest;
      arrivalRequest = null;
      // e2e M2: which create form this arrival must land on ('project' | 'domain').
      if (want && want.reason === 'new-domain') state.pendingCreateFocus = 'domain';
      if (!state.activeSlug || !state.domains.some((d) => d.slug === state.activeSlug)) {
        if (want && want.slug && want.slug !== '*') {
          console.warn('[next/domains] requestDomain("' + want.slug + '") named a domain this '
            + 'install does not have — opening '
            + (state.domains.length ? state.domains[0].slug : 'nothing') + ' instead.'
            + (want.reason ? ' (reason: ' + want.reason + ')' : ''));
        }
        state.activeSlug = state.domains.length ? state.domains[0].slug : null;
      } else if (want && want.reason === 'new-domain') {
        // e2e M2: Projects' "+ New project" with no domain at all.
        state.pendingCreateFocus = 'domain';
      }
      // v4.17.0 (owner A8): the NEW_PROJECT_REASON pointer (a project create
      // FORM opened here) is gone — New project is Setup's one flow.
      state.loaded = true;
      // Measured: the domain card painted at ~15 ms and the health panel's
      // loading state at ~18 ms, from TWO renders ~2 ms apart — a 113 px
      // intermediate step in the entry staircase for no reason at all,
      // since loadHealth() below runs synchronously up to its first await
      // and would have set this a moment later anyway. Declaring the scan
      // here folds both into a single paint. Harmless if loadHealth never
      // runs (no active slug): renderHealthPanel is only reached from a
      // selected domain's body.
      if (state.activeSlug) state.healthLoading = true;
    };
  } catch (err) {
    if (!isCurrentMount(token)) return;
    commit = () => { state.loadError = plainError(err); state.loaded = true; };
  }

  // Measured at ~6 ms, so in practice this resolves in the same task and
  // nothing is delayed. A torn-down gate never calls back at all, which
  // deliberately abandons the rest of this function — the same outcome as
  // the `if (!isCurrentMount(token)) return;` guards around it.
  await new Promise((resolve) => {
    settleGate(gate, () => { commit(); render(token); resolve(); });
  });
  if (!isCurrentMount(token)) return;
  // e2e M2 (v4.3.0 fix round): "+ New project" lands ON the form — scrolled
  // into view, focus in its name field — never at the top of the page with
  // focus on <body>. The form paints with the project card, which may land a
  // moment after this paint, so it is looked for a few times, then given up.
  if (state.pendingCreateFocus) {
    const which = state.pendingCreateFocus;
    state.pendingCreateFocus = null;
    // The page's own later reads (the project list, the page list, the
    // health report) repaint the card and drop focus to <body>, so for two
    // seconds focus is put back whenever it fell there — never taken from
    // anything the user moved it to.
    let tries = 0;
    let scrolled = false;
    let opened = false;
    const reveal = () => {
      if (!isCurrentMount(token)) return;
      // re-audit 2 item 2: the New domain form opens ONCE, and focus goes into
      // its Name field like the project form's (it was left on <body>).
      if (which === 'domain' && !opened && !document.getElementById('dm-lc-name')) {
        const b = document.getElementById('dm-new-domain-btn');
        if (b) { b.click(); opened = true; }
      }
      const el = document.getElementById(which === 'project' ? 'dm-proj-name' : 'dm-lc-name');
      const a = document.activeElement;
      // `data-focus-parked`: the shell's cross-fade parks focus on #main when
      // the pressed control left with its column (app.js parkFocus).
      if (el && a !== el && (!a || a === document.body || (a.hasAttribute && a.hasAttribute('data-focus-parked')))) {
        try { el.focus({ preventScroll: true }); } catch { el.focus(); }
      }
      // Kept in view while the page settles (a repaint above it moves it).
      if (el && document.activeElement === el && typeof el.scrollIntoView === 'function') {
        const r = el.getBoundingClientRect();
        if (!scrolled || r.top < 0 || r.bottom > window.innerHeight) { el.scrollIntoView({ block: 'center' }); scrolled = true; }
      }
      if (++tries < 40) setTimeout(reveal, 50);
    };
    reveal();
  }

  if (state.activeSlug) {
    // ── THE TWO CHEAP READS START NOW, NOT AFTER THE SCAN ────────────────
    //
    // THE ORDERING WAS THE REPORTED DEFECT. These two calls used to sit
    // AFTER `await loadHealth(...)`, and GET /api/health/:domain is a
    // whole-tree scan with no cache — measured 753-788 ms on the 3,445-page
    // `articles` wiki, three consecutive calls, so it is not a cold-start
    // artefact. The page list is a readdir: 18 ms for the same domain. So
    // the one thing the user came to see was held behind the housekeeping
    // report for three quarters of a second, and because loadBrowse used to
    // blank the card on the way in, what the user actually saw was a fully
    // painted screen that blinked 834 ms after it settled. Measured, before:
    // the browse card at 585 px from 16 ms, 26 px at 834 ms, 585 px again at
    // 844 ms. That late collapse is exactly "it loads like it's having a
    // problem loading".
    //
    // Neither read depends on the scan or on the AI probe, and neither is
    // awaited: each paints itself when it lands, and with the
    // stale-while-revalidate in both of them a re-entry now paints nothing
    // at all unless the answer changed.
    //
    // The project list is a cheap read (one stat walk of state/, no LLM and
    // no network) and it is not paid for, so unlike the semantic scan there
    // is nothing to preserve across a re-entry: re-ask, always.
    loadProjects(state.activeSlug, token).catch(reportAsyncActionFailure);
    // Same again for the page list on a re-entry. Unlike the semantic scan
    // there is nothing paid to preserve, and unlike the health report there
    // is no stale-while-revalidate to arrange in the CALLER: loadBrowse
    // re-stamps its own state with the slug it was called for, keeps a list
    // already painted for that same slug, and activeBrowse() refuses any
    // other — so re-asking is both cheap and the safe direction.
    loadBrowse(state.activeSlug, token).catch(reportAsyncActionFailure);

    // AWAITED, not raced. It resolves in single-digit milliseconds and has
    // almost certainly landed already, but loadHealth's decision to fetch the
    // AI cost estimates reads state.aiAvailable — and "almost certainly" is
    // how a cost figure comes to be missing on a slow machine and present on
    // a fast one, for the same install.
    await aiProbe;
    if (!isCurrentMount(token)) return;

    // Cost honesty: a completed, PAID semantic-duplicate scan for THIS same
    // domain survives the remount instead of being thrown away and charged
    // for again. Its destructive-action gate was already re-armed by the
    // teardown (see disarmSemanticScan) — this only decides whether the
    // pair list itself is kept.
    await loadHealth(state.activeSlug, token, {
      keepSemanticScan: shouldKeepSemanticScanOnReload(state.semanticScan, state.activeSlug),
      // Same shape, same evaluation point, opposite subject. NOTE the
      // asymmetry, which is deliberate: the semantic scan is cleared on
      // every scan / switch / flip because it authorises a DESTRUCTIVE
      // merge, while the health report is read-only and is kept across a
      // same-domain re-entry. Both are slug-gated; only the health one is
      // ever kept.
      keepHealth: shouldKeepHealthOnReload(state.health, state.healthSlug, state.activeSlug),
    });
  } else {
    // No domain to load anything for — but the AI probe is still in flight
    // and still writes state, so it is awaited here too rather than left to
    // land on a torn-down mount.
    await aiProbe;
    render(token);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// "WHERE IS MY KNOWLEDGE BASE?" — the existing user's route into this view
// ═══════════════════════════════════════════════════════════════════════════
//
// ── THE DEFECT, reported from a real packaged-app install ─────────────────
// In bundle mode getDomainsDir() resolves under ~/Library/Application Support,
// and the app now CREATES that folder on first launch. So a long-time user
// with six domains somewhere else opens the app to a correctly-working,
// genuinely empty install: nothing broken, nothing lost, and NO VISIBLE ROUTE
// from the screen they are standing on to the folder they already have. The
// maintainer's words were "there is no way to open existing domains", and the
// conclusion an ordinary user reaches from an empty Domains screen is not
// "wrong folder" — it is "my knowledge base is gone".
//
// ── THIS ADDS NO SERVER CAPABILITY, AND THAT IS THE POINT ─────────────────
// Both endpoints predate this change and are UNMODIFIED:
//   POST /api/config/pick-folder  — opens a folder picker AND, if a path
//                                   comes back, calls setDomainsDir() itself.
//                                   It is a mutation, not a query; there is
//                                   no second call to "apply" the choice.
//   POST /api/config/domains-path — sets a path directly. Used ONLY by the
//                                   undo below.
// This was a discoverability gap, not a capability gap, so the fix is a
// route to an existing control — not a new one, and not a weaker one.
//
// ── WHY A SECOND CALL SITE FOR pick-folder IS NOT THE "TWO COPIES" TRAP ───
// views/settings.js already calls it. That looked, at first, like the shape
// this project has a standing allergy to — the duplicate-create-path
// collision v3.7.0 deleted, which is why views/domains.js holds the ONLY
// `POST /api/domains` call site in the tree. It is not the same shape. That
// rule exists because domain CREATION carries client-side FORM STATE —
// validation, a template list, a slug the server generates — so a second
// caller is a second copy of rules that then drift. `pick-folder` takes NO
// body and returns a settled outcome: every rule (existence, the concurrency
// re-check, the mutation itself) lives server-side, in ONE closure that the
// route's own docblock calls "the ONE set of post-pick rules". A second
// caller of a no-argument endpoint cannot hold a diverging copy of anything,
// because it holds nothing.
//
// ── WHAT IS AND IS NOT MEASURED HERE ─────────────────────────────────────
// MEASURED, not assumed (see scripts/test-next-existing-knowledge-folder.js
// §1, which drives the REAL src/brain/config.js and src/brain/files.js):
// setDomainsDir() takes effect IMMEDIATELY, in the same process, with no
// restart and no reload. getDomainsDir() re-reads .curator-config.json on
// every call, listDomains() calls it on every call, and a tree-wide scan
// found NO module-level capture of either. So the correct client behaviour
// after a successful pick is simply to re-fetch the list.
//
// ALSO MEASURED, and it is the reason describeSwitchOutcome() exists: a
// folder with no domains and a folder that is not a knowledge base AT ALL
// (someone's Pictures folder) both return exactly `[]`, indistinguishably,
// and so does a folder that has been unmounted. The read layer is right to
// collapse them — an absent collection is empty, not broken — but a UI that
// merely repaints an empty list after a pick tells the user NOTHING, and is
// strictly worse than before the pick, because now they have also moved
// their config and believe the feature is broken. So the outcome is
// REPORTED, with the path in it and a way back.

/**
 * PURE. What POST /api/config/pick-folder just told us.
 *
 * CANCELLED IS CHECKED FIRST, and that ordering is a contract with the route
 * rather than a preference: its `accept()` closure notes that a refusal "must
 * never carry that field" precisely because the shipping frontend reads
 * `cancelled` before `res.ok`. Mirroring that order here means the two sides
 * agree about which reply is a cancel, and a future refusal that wrongly grew
 * a `cancelled` field would be a route bug rather than a silent divergence.
 *
 * 409 and 501 are separated from the generic error case because they are the
 * two the user can DO something about, and because 501 is the honest-
 * difference case: a packaged app whose desktop host exposes no picker hook
 * refuses rather than falling back, and carries its own `hint` naming the
 * typed-path route. Surfacing that hint is what keeps the first-run task
 * completable instead of dead-ended.
 *
 * @param {number} status  HTTP status
 * @param {object|null} body  parsed JSON body, or null
 * @returns {{kind:'cancelled'|'switched'|'refused'|'unsupported'|'error',
 *            path?:string, title?:string, detail?:string}}
 */
/** The title of a folder change refused because Sync is connected (picker and typed path alike). */
const SYNC_CONNECTED_FOLDER_TITLE = 'Disconnect Backup before you change the folder';

function classifyPickResponse(status, body) {
  const b = (body && typeof body === 'object') ? body : {};
  // See the docblock: FIRST, unconditionally.
  if (b.cancelled === true) return { kind: 'cancelled' };

  // The server's sentence, through the plain-language layer: deliberate prose
  // is unchanged; raw machine text becomes a sentence, its text the `support` line.
  const plain = (typeof b.error === 'string' && b.error.trim()) ? userMessageFrom(b) : null;
  const serverMsg = plain ? plain.error.trim() : '';
  const support = plain ? plain.detail : '';
  const hint = (typeof b.hint === 'string' && b.hint.trim()) ? b.hint.trim() : '';

  if (status === 409) {
    return {
      kind: 'refused',
      title: 'Something is still writing',
      // The server's OWN sentence, never a paraphrase — it names the domain
      // and the operation, which our copy cannot.
      detail: serverMsg || 'A write is in progress. Wait for it to finish, then try again.',
      support,
    };
  }
  if (status === 501) {
    return {
      kind: 'unsupported',
      title: 'This build cannot open a folder picker',
      detail: [serverMsg, hint].filter(Boolean).join(' ') ||
        'Set the folder in Settings › Knowledge folder instead.',
      support,
    };
  }
  // v4.1.2: Sync is connected, so NO folder change is accepted (routes/config.js
  // refuses it before the dialog opens; the next Sync would have removed the old
  // folder's pages from GitHub). The folder is not the problem, so the title
  // names what to do; the server's sentence says why and how.
  if (status === 400 && b.reason === 'sync-connected' && serverMsg) {
    return { kind: 'error', title: SYNC_CONNECTED_FOLDER_TITLE, detail: serverMsg, support };
  }
  // The Windows app: the picker DID finish, and the folder was refused by the
  // same rules a typed path meets (400 with a `reason`: the program folder, a
  // whole drive, a reserved name, a folder Windows will not let the app write
  // to). Titled for what happened, the typed-path refusal's own title. Only
  // the Windows routes send a `reason` here, so the Mac's titles are unchanged.
  if (status === 400 && typeof b.reason === 'string' && b.reason && serverMsg) {
    return {
      kind: 'error',
      title: 'That folder cannot be used',
      detail: [serverMsg, hint].filter(Boolean).join(' '),
      support,
    };
  }
  if (status >= 400 || serverMsg) {
    return {
      kind: 'error',
      title: 'The folder picker did not finish',
      detail: [serverMsg, hint].filter(Boolean).join(' ') || 'The picker stopped without saying why. Try again, or paste the folder\'s path below.',
      support: support || (status >= 400 ? 'HTTP ' + status : ''),
    };
  }
  if (typeof b.path === 'string' && b.path.trim()) {
    const warnings = folderWarnings(b);
    return warnings.length ? { kind: 'switched', path: b.path.trim(), warnings } : { kind: 'switched', path: b.path.trim() };
  }
  // A 200 carrying neither a path nor a cancel. Nothing was changed, but we
  // cannot claim success either — saying so is better than a blank screen.
  return {
    kind: 'error',
    title: 'The folder picker did not finish',
    detail: 'The picker returned no folder and no reason.',
  };
}

/**
 * PURE. The sentences of a folder route's `warnings: [{code, message}]` (the
 * Windows app: a folder accepted with something worth knowing, such as a long
 * path). Strings only, empty ones dropped; [] when there are none.
 */
function folderWarnings(body) {
  const list = body && Array.isArray(body.warnings) ? body.warnings : [];
  return list
    .map((w) => (w && typeof w.message === 'string' ? w.message.trim() : ''))
    .filter(Boolean)
    .slice(0, 5);
}

/**
 * PURE. What the user is told AFTER the folder has already been switched.
 *
 * The switch has HAPPENED by the time this runs — pick-folder mutates before
 * it replies — so this is a report, never a question. The zero case is
 * therefore `attention` rather than `danger`: nothing failed, and dressing a
 * successful-but-empty pick as an error would be the mirror of the defect
 * this whole section fixes (an empty install reported as a broken one).
 *
 * The detail names WHAT WAS LOOKED FOR, because the read layer cannot tell an
 * empty knowledge folder from a folder of holiday photos and neither can we.
 * Naming the shape ("a folder per domain, each with a CLAUDE.md") is the only
 * honest way to let the user decide which of the two they just did — and it
 * covers the likeliest mistake by far, picking one domain instead of the
 * folder that contains them.
 *
 * @param {string} path      the folder now in use
 * @param {number} count     how many domains were found in it
 * @param {string|null} previousPath  where we were pointed before
 */
function describeSwitchOutcome(path, count, previousPath) {
  const n = Number(count);
  const where = (typeof path === 'string' && path.trim()) ? path.trim() : 'that folder';
  if (Number.isFinite(n) && n > 0) {
    return {
      state: 'success',
      title: 'Opened ' + pluralize(n, 'domain'),
      detail: 'The Curator is now reading ' + where + '. Nothing was copied or converted — ' +
              'your pages, links and history are exactly as they were.',
      undoPath: null,
    };
  }
  // A folder we can no longer distinguish from any other empty folder.
  const back = (typeof previousPath === 'string' && previousPath.trim() && previousPath.trim() !== where)
    ? previousPath.trim() : null;
  return {
    state: 'attention',
    title: 'No domains found there',
    detail: 'The Curator is now reading ' + where + ' and found nothing in it. A knowledge folder ' +
            'holds one folder per domain, each containing a CLAUDE.md file — so pick the folder ' +
            'that CONTAINS your domains, not one of the domains itself.',
    undoPath: back,
  };
}

/** Load the current knowledge-folder path. Free, local, no LLM, no network. */
async function loadKnowledgeBase(token) {
  try {
    const cfg = await fetchJSON('/api/config');
    if (!isCurrentMount(token)) return;
    state.kb = { domainsPath: cfg.domainsPath || '', domainsPathSource: cfg.domainsPathSource || '' };
  } catch {
    // Non-fatal by design. This read only makes the copy MORE specific (it
    // supplies the path we say we looked in); every control below works
    // without it, so a failure here must not block or blank the view.
    if (!isCurrentMount(token)) return;
    state.kb = null;
  }
}

/**
 * Open the folder picker, then report what actually happened.
 *
 * Entered synchronously from a click, so reading myMountToken at the call
 * site is safe; the token is captured ONCE here and threaded through every
 * resumption, per this file's H1 discipline.
 */
async function onChooseKnowledgeFolder(token) {
  if (state.kbBusy) return;
  // Fail OPEN if the shell gate itself throws — the server carries the real
  // guard (guardConcurrent) and will 409, which classifyPickResponse renders
  // as a visible refusal. A broken client-side predicate must not be able to
  // lock a user out of the one action that makes their wiki visible.
  let busyElsewhere = false;
  try { busyElsewhere = shell.isAnyWriteBusy(); }
  catch (err) { console.warn('[domains] isAnyWriteBusy() failed — deferring to the server guard', err); }
  if (busyElsewhere) {
    state.kbNotice = {
      state: 'attention',
      title: 'Something is still writing',
      detail: 'Changing the knowledge folder while pages are being written can scatter that ' +
              'write’s remaining pages into the new folder. Wait for it to finish, then try again.',
      undoPath: null,
    };
    render(token);
    return;
  }

  const previousPath = (state.kb && state.kb.domainsPath) || null;
  state.kbBusy = true;
  state.kbNotice = null;
  render(token);
  try {
    const res = await fetch('/api/config/pick-folder', { method: 'POST' });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON error page */ }
    if (!isCurrentMount(token)) return;
    const verdict = classifyPickResponse(res.status, body);
    if (verdict.kind === 'cancelled') return;      // the user changed their mind
    if (verdict.kind !== 'switched') {
      state.kbNotice = {
        state: verdict.kind === 'refused' ? 'attention' : 'danger',
        title: verdict.title,
        detail: verdict.detail,
        support: verdict.support || '',
        undoPath: null,
        // v3.87.1: when the picker itself could not run, the person can still
        // paste the path. Not for `refused` (a write is in progress — the
        // typed route would be refused for the same reason).
        typedPath: verdict.kind === 'unsupported' || verdict.kind === 'error',
      };
      state.kbTypedError = null;
      return;
    }
    // SWITCHED. The mutation already happened server-side; from here we are
    // only re-reading and reporting.
    await applySwitchedFolder(verdict.path, previousPath, token, verdict.warnings);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const u = userMessageFrom(err);
    state.kbNotice = { state: 'danger', title: 'The folder picker did not finish', detail: u.error, support: u.detail, undoPath: null, typedPath: true };
    state.kbTypedError = null;
  } finally {
    if (isCurrentMount(token)) { state.kbBusy = false; render(token); }
  }
}

/**
 * v3.87.1 — THE TYPED-PATH FALLBACK. Use the folder whose full path the person
 * pasted, through the EXISTING POST /api/config/domains-path — the route the
 * undo below uses, which now validates a typed path (absolute, exists, a
 * folder, readable, not inside the app's own files) and answers with the
 * normalised path it applied. Nothing is validated here: the server's
 * sentence is shown as-is, beside the field, so the person can correct it.
 */
async function onTypedKnowledgeFolder(typed, token) {
  if (state.kbBusy) return;
  const value = typeof typed === 'string' ? typed : '';
  state.kbTypedValue = value;
  if (!value.trim()) {
    state.kbTypedError = 'Paste the full path of your knowledge folder first.';
    state.kbTypedErrorTitle = null;
    render(token);
    return;
  }
  const previousPath = (state.kb && state.kb.domainsPath) || null;
  state.kbBusy = true;
  state.kbTypedError = null;
  state.kbTypedErrorTitle = null;
  render(token);
  try {
    const res = await fetch('/api/config/domains-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: value }),
    });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON error page */ }
    if (!isCurrentMount(token)) return;
    if (!res.ok) {
      state.kbTypedError = plainError(body, { status: res.status, fallback: 'That folder could not be set. Try again.' });
      state.kbTypedErrorTitle = body && body.reason === 'sync-connected' ? SYNC_CONNECTED_FOLDER_TITLE : null;
      return;
    }
    state.kbTypedValue = '';
    await applySwitchedFolder((body && body.domainsPath) || value.trim(), previousPath, token, folderWarnings(body));
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.kbTypedError = plainError(err);
  } finally {
    if (isCurrentMount(token)) { state.kbBusy = false; render(token); }
  }
}

/**
 * Re-read everything the folder decides, then report the outcome.
 *
 * The full loadDomainsList() is deliberately re-run rather than a narrower
 * refresh: the folder switch invalidates the domain list, the active slug,
 * every health report and every per-domain cache in this module's state at
 * once, and that function is the ONE place that rebuilds all of them
 * consistently. It also re-points state.activeSlug at a domain that exists in
 * the NEW folder (or null), which is what stops the main pane rendering a
 * heading for a domain that is no longer there.
 */
async function applySwitchedFolder(newPath, previousPath, token, warnings) {
  state.kb = { domainsPath: newPath, domainsPathSource: 'ui' };
  // A report, a scan and a browse listing from the OLD folder are all
  // meaningless now, and two of them are stamped with a slug that may exist
  // in BOTH folders — which is precisely how a stale report gets rendered
  // under a heading it was never scanned for.
  state.health = null;
  state.healthSlug = null;
  state.healthSummary = {};
  state.semanticScan = null;
  state.browse = null;
  state.activeSlug = null;
  await loadDomainsList(token);
  if (!isCurrentMount(token)) return;
  const found = state.loadError ? 0 : state.domains.length;
  state.kbNotice = state.loadError
    ? { state: 'danger', title: 'That folder could not be read', detail: state.loadError, support: errorDetailOf(state.loadError), undoPath: previousPath || null }
    : describeSwitchOutcome(newPath, found, previousPath);
  // The route accepted the folder with something worth knowing (the Windows
  // app: a long path). Shown under the outcome, never instead of it.
  if (Array.isArray(warnings) && warnings.length) state.kbNotice.warnings = warnings.slice();
}

/**
 * Go back to the folder we were pointed at before the last switch.
 *
 * Uses POST /api/config/domains-path — which REFUSES a path that does not
 * exist, and that refusal is kept rather than pre-empted client-side: the
 * previous folder can genuinely have gone away (an ejected drive is the whole
 * reason someone lands here), and the server's sentence names it.
 */
async function onUndoKnowledgeFolder(targetPath, token) {
  if (state.kbBusy || !targetPath) return;
  const cameFrom = (state.kb && state.kb.domainsPath) || null;
  state.kbBusy = true;
  render(token);
  try {
    const res = await fetch('/api/config/domains-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: targetPath }),
    });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON error page */ }
    if (!isCurrentMount(token)) return;
    if (!res.ok) {
      const u = userMessageFrom(body, { status: res.status, fallback: 'The previous folder could not be set again. Try again.' });
      state.kbNotice = { state: 'danger', title: 'Could not go back to that folder', detail: u.error, support: u.detail, undoPath: null };
      return;
    }
    await applySwitchedFolder((body && body.domainsPath) || targetPath, cameFrom, token);
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const u = userMessageFrom(err);
    state.kbNotice = { state: 'danger', title: 'Could not go back to that folder', detail: u.error, support: u.detail, undoPath: null };
  } finally {
    if (isCurrentMount(token)) { state.kbBusy = false; render(token); }
  }
}

// LAYER 1 of the two-layer domain-scoping guard (LAYER 2 is
// activeSemanticScan()/activeBrowse()). Pulled out of loadHealth() as a
// plain synchronous function for one reason: it is the ONLY place any of
// these four per-domain caches is cleared, so it is the thing a test has
// to be able to drive directly to prove "switching domains really does
// empty the previewed-merge gate" — rather than proving only that some
// second check happens to refuse afterwards. Both layers are asserted
// separately, and each is mutation-proven on its own, because two guards
// that mask each other are two guards nobody is testing (v3.4.0's recorded
// lesson: a mutation that stays green because a second layer covers it is
// not coverage, it is a blind spot with a passing test in front of it).
//
// `keepSemanticScan` is opt-in and used by exactly the two per-pair
// semantic actions (merge one, skip one), which refresh the health report
// while the scan that produced the pair list is still meaningful. Without
// it, merging pair 1 of 8 would wipe the whole list and the user would
// have to RE-RUN a paid LLM scan to reach pair 2 — the fine-grained path
// would cost money per pair. THE BATCH MERGE SETS IT TOO (it has since the
// v3.7.0 paid-scan-survival fix, which stopped the batch destroying the
// medium/low-confidence pairs it never touched); this comment claimed the
// opposite for three releases. A domain switch, a plain rescan and every
// other fix do NOT set it — those invalidate the scan for real.
//
// Keeping the scan is a cost decision, never a claim that every surviving
// pair is still mergeable: a merge deletes a page that sibling pairs may
// name, and those are marked `resolved` by resolvePairsTouching.
function resetDomainScopedHealthState(opts) {
  // A QUIET READING KEEPS WHAT IS ON SCREEN (press rule). After a repair, the two
  // AI chips kept flipping to a disabled "…" while their costs were re-read, and
  // an open Dismissed list went to a loader nothing refilled. The figures are
  // replaced when the new ones land. The duplicate estimate is not kept: it is
  // fetched when asked for, and a merge changes what it would quote.
  const quietReading = !!(opts && (opts.silent || opts.keepHealth));
  if (quietReading) {
    const kept = {};
    for (const k of ['brokenLinks', 'orphans']) {
      const e = state.estimates[k];
      if (e && e !== 'loading' && !e.error) kept[k] = e;
    }
    state.estimates = kept;
  } else {
    state.estimates = {};
  }
  if (!(opts && opts.silent)) { state.dismissedRecords = null; state.changeRecords = null; }
  state.pendingPlan = null;
  if (state.semanticQuote) {
    if (quietReading) state.semanticQuote.stale = true;
    else state.semanticQuote = null;
  }
  if (!quietReading) { state.leftRows = {}; state.groupVisible = {}; }
  // A QUIET READING KEEPS THE PAIR LIST TOO. Clearing it here and getting it back
  // from the status route a moment later took a whole card out from above the row
  // that was pressed, and put it back. The list stays, and the merge gate is re-armed
  // in its place, because a repair may have changed the pages a preview showed.
  // Re-previewing is free. A pair whose page has gone settles when it is touched.
  const keepList = !!(opts && opts.keepSemanticScan);
  const quiet = !!(opts && (opts.silent || opts.keepHealth));
  if (!keepList) {
    if (quiet && state.semanticScan && state.semanticScan.slug === state.activeSlug) {
      if (state.semanticScan.previewed && typeof state.semanticScan.previewed.clear === 'function') state.semanticScan.previewed.clear();
      state.semanticScan.preview = null;
    } else {
      // A DOMAIN SWITCH TAKES THE LIST OFF SCREEN, NOT OUT OF EXISTENCE. It stays with its own
      // domain, disarmed, so coming back shows Possible duplicates at once (measured: the row
      // was absent for about 8 s while the server was busy with the reading) and a merge still
      // in flight can record what it did on the right list.
      const leaving = state.semanticScan;
      if (leaving && leaving.slug && state.cache) {
        if (leaving.previewed && typeof leaving.previewed.clear === 'function') leaving.previewed.clear();
        leaving.preview = null;
        (state.cache[leaving.slug] || (state.cache[leaving.slug] = {})).scan = leaving;
      }
      state.semanticScan = null;
    }
  }
}

// ── Paid-scan survival across a view change (cost honesty) ─────────────────
//
// THE DEFECT: a semantic-duplicate scan is the only LLM-billed READ in this
// view — a real measured run produced 8 pairs for $0.0040. Clicking any
// rail item and coming back destroyed the result and forced the user to
// re-scan and RE-PAY. Two places did it: this view's unmount teardown
// (`state.semanticScan = null`) and, on the way back in, loadDomainsList ->
// loadHealth -> resetDomainScopedHealthState with no keepSemanticScan.
//
// THE INVARIANT THAT MUST SURVIVE THE FIX (v3.7.0, recorded): a previewed
// set that outlives a navigate-away can authorise a destructive merge on a
// DIFFERENT domain's pair. So this fix is deliberately asymmetric:
//
//   • THE PAID DATA survives — `pairs`, `cost` and the `slug` stamp. It is
//     inert plain data (no closure over a scan run, unlike `confirm.run`
//     and `pendingPlan`, which the teardown still discards), and LAYER 2
//     (activeSemanticScan) refuses it outright on a different slug.
//
//   • THE DESTRUCTIVE-ACTION GATE IS RE-ARMED — `previewed` is emptied and
//     any open `preview` dropped. Re-previewing is FREE; re-scanning costs
//     money. So the safe direction here costs the user nothing, which is
//     why it is taken even though the domain stamp alone would arguably
//     suffice. After a navigate-away the raw previewed set is EMPTY, not
//     merely refused by a later check — the same standard §2 of
//     test-next-semantic-gate.js already holds the other three clearing
//     paths (new scan, domain switch, flip) to.
//
// Mutating in place rather than rebuilding the object keeps any field this
// function does not know about; the two it does know about are the two
// that arm a file deletion.
function disarmSemanticScan(scan) {
  if (!scan || typeof scan !== 'object') return null;
  if (scan.previewed && typeof scan.previewed.clear === 'function') scan.previewed.clear();
  else scan.previewed = new Set();
  scan.preview = null;
  return scan;
}

// Re-entry half of the same fix. Keeps the scan ONLY when the domain about
// to be loaded is the very domain it was scanned for — evaluated at the
// call site, AFTER loadDomainsList has resolved state.activeSlug (which it
// can change, e.g. when the previously active domain no longer exists), so
// a vanished or switched domain re-takes the clearing path.
function shouldKeepSemanticScanOnReload(scan, slug) {
  return !!(scan && typeof scan === 'object' && slug && scan.slug === slug);
}

/** Stale-while-revalidate for the health report — LAYER 1 (re-entry).
 *
 *  Measured defect this fixes: `state` is module-scoped, so returning to
 *  Domains still had a full health report in memory — and loadHealth threw
 *  it away, collapsing the panel 540 px -> 89 px ("Scanning…") and
 *  re-expanding it ~650 ms later. Two of the four jumps in the entry
 *  staircase, for data we already had.
 *
 *  THE SLUG EQUALITY IS THE WHOLE POINT, not a detail. Showing domain A's
 *  issue counts under domain B's heading is a correctness bug, strictly
 *  worse than the flicker: the user would act on it. So the report is kept
 *  ONLY when it was scanned for this exact domain — evaluated at the call
 *  site, AFTER loadDomainsList has resolved state.activeSlug (which it can
 *  change when the previously active domain no longer exists), exactly as
 *  shouldKeepSemanticScanOnReload above is. LAYER 2 lives in
 *  renderHealthPanel, which independently refuses to paint a report whose
 *  recorded slug is not the domain it is rendering — the same two-layer
 *  shape as the semantic gate, and for the same reason: neither layer may
 *  depend on the other having been remembered.
 */
function shouldKeepHealthOnReload(report, reportSlug, slug) {
  return !!(report && typeof report === 'object' && slug && reportSlug === slug);
}

async function loadHealth(slug, token, opts) {
  const silent = !!(opts && opts.silent);
  // A write on a domain the user has left: this page is showing another one, whose
  // open plan and figures this must not touch. That domain is read when it is opened.
  if (silent && slug !== state.activeSlug) {
    // Its outcome is filed now, against its own domain, by the paint.
    if (isCurrentMount(token)) render(token);
    return;
  }
  // Stale-while-revalidate — LAYER 1. The decision is made BY THE CALLER
  // and handed in, exactly as `keepSemanticScan` above it is, and for the
  // same two reasons: it must be evaluated after state.activeSlug has
  // settled, and the DEFAULT must be the safe one. An absent flag clears,
  // so any call site that has not thought about it — including
  // selectDomain, i.e. every domain SWITCH — takes the clearing path.
  //
  // It is a plain boolean rather than a call to the shared predicate on
  // purpose: scripts/test-next-semantic-gate.js executes this function in
  // a sandbox built from a fixed list of lifted functions, so a new
  // free identifier here makes loadHealth throw mid-clear and silently
  // defeats the destructive-merge gate's own test. That suite's FNS list
  // already carries a comment about the last time this happened.
  let keepStale = !!(opts && opts.keepHealth);
  // COMING BACK SHOWS WHAT WAS KNOWN, AT ONCE, under this domain's own heading (the cache is
  // keyed by it), with the head saying "Checking…"; the answer replaces it in place. Measured:
  // 13 to 27 s of "Scanning…" on a real wiki during a recount. Only a first visit says that.
  const known = !silent && !keepStale && state.cache && state.cache[slug] && state.cache[slug].health ? state.cache[slug] : null;
  if (!silent) {
    state.healthLoading = true;
    state.healthError = null;
    if (!keepStale) { state.health = null; state.healthSlug = null; }
    state.healthStale = keepStale;
  }
  resetDomainScopedHealthState(opts);
  if (known) {
    keepStale = true;
    state.health = known.health;
    state.healthSlug = slug;
    state.healthStale = true;
    if (known.estimates) state.estimates = Object.assign({}, known.estimates);
    if (known.quote) state.semanticQuote = Object.assign({}, known.quote, { stale: true });
    // The list this domain had, on screen now; syncSemanticScan refreshes it behind that.
    if (known.scan) {
      state.semanticScan = known.scan;
      known.scan.restored = true;
      delete known.scan;
    }
    if (state.aiAvailable) syncSemanticScan(slug, token, true);
  }
  render(token);
  // Y-S2 (B-21): THE PRICES DO NOT WAIT FOR THE SCAN. With this domain's last report
  // on screen, its paid buttons' estimates are read now, beside the re-check (each
  // estimate route reuses the server's scan by signature), so a price is on its
  // button as soon as the list is. A figure still kept from before is not re-read.
  const earlyEstimates = !!(known && state.aiAvailable);
  if (earlyEstimates) loadEstimates(slug, token, { onlyMissing: true }).catch(reportAsyncActionFailure);

  try {
    const report = await fetchJSON('/api/health/' + encodeURIComponent(slug));
    if (slug !== state.activeSlug || !isCurrentMount(token)) return; // user switched domains, or left the view, mid-fetch
    // A report that REPLACES the "Scanning…" placeholder has missed the
    // shell's arrival fade by more than half a second, so it fades in on
    // this fill only. A revalidation behind a report already on screen
    // (`keepStale`) does not: that block is already there, and fading an
    // in-place update is how a repaint reads as a flicker. One-shot token,
    // consumed by the render that paints it — see renderHealthPanel.
    if (!keepStale && !silent) state.reveal = { key: slug + ':health', used: false };
    state.health = report;
    state.healthSlug = slug;
    state.healthStale = false;
    // A new change since the list was read: an open list reads it again, a shut one forgets it.
    // An open list that a full reading emptied is read again too, or it would say Loading… for ever.
    const changesStale = Array.isArray(state.changeRecords) && Number.isInteger(report.recentChanges) && report.recentChanges !== state.changeRecords.length;
    // Pro's Last time column (y7) reads the same records, so Pro reads them as the open list does.
    if (changeRecordsWanted() && (changesStale || state.changeRecords === null)) loadChangeRecords(slug).catch(reportAsyncActionFailure);
    else if (changesStale) state.changeRecords = null;
    if (state.cache) (state.cache[slug] || (state.cache[slug] = {})).health = report;
    state.healthSummary[slug] = {
      count: totalOpenIssues(report),
      // Fix round A (audit M2): the row's ◆ is the page's own choices count.
      choices: choiceRows(report, healthChoiceInputs(!!(state.readonlySet && state.readonlySet.has(slug)))).length,
      free: freeRows(report).length,
      scannedAt: typeof report.scannedAt === 'string' ? report.scannedAt : null,
    };
  } catch (err) {
    if (slug !== state.activeSlug || !isCurrentMount(token)) return;
    state.healthError = plainError(err);
    // A stale report must never sit under a failed rescan implying it is
    // current — renderHealthPanel shows the error card instead.
    state.healthStale = false;
  } finally {
    // LOW-6 fix (re-audit): unlike busyKey, `healthLoading` IS keyed to a
    // specific domain+mount's own scan — a stale response (wrong slug, or
    // this mount already abandoned) must not clear it, because a genuinely
    // in-flight CURRENT scan could still be running and relying on it
    // staying true until ITS OWN finally runs. An ungated reset here let an
    // old, abandoned loadHealth call silently turn off the "Scanning…"
    // indicator for a brand-new, still-running scan.
    if (slug === state.activeSlug && isCurrentMount(token)) state.healthLoading = false;
    render(token);
  }

  if (state.aiAvailable && state.health && slug === state.activeSlug && isCurrentMount(token)) {
    // After an early read (Y-S2) only a type that appeared with the new report is asked for.
    loadEstimates(slug, token, earlyEstimates ? { onlyMissing: true } : undefined).catch(reportAsyncActionFailure);
    // Opening asks the server to settle a filtered list once (`?reconcile=1`); after a
    // merge the quiet reading is exact and costs no pass.
    if (!known) syncSemanticScan(slug, token, !silent);
  }
}

async function loadEstimates(slug, token, opts) {
  let jobs = [];
  if ((state.health.brokenLinks || []).length > 0) {
    jobs.push(['brokenLinks', '/api/health/' + encodeURIComponent(slug) + '/broken-links/estimate']);
  }
  if ((state.health.orphans || []).length > 0) {
    jobs.push(['orphans', '/api/health/' + encodeURIComponent(slug) + '/orphans/estimate']);
  }
  // `onlyMissing` (Y-S2): a figure already in hand, or already being read, is not asked again.
  if (opts && opts.onlyMissing) jobs = jobs.filter(([key]) => !state.estimates[key] || (state.estimates[key] && state.estimates[key].error));
  // H4 fix: the semantic-duplicate estimate used to be pushed here
  // unconditionally on every domain open/switch — see the file-header
  // comment above for why that's the expensive one. It's now fetched only
  // from confirmSemanticScan(), on demand, the first time the user opens
  // that specific quick-maintenance action.
  if (jobs.length === 0) return;

  let anyLoading = false;
  for (const [key] of jobs) {
    if (!state.estimates[key]) { state.estimates[key] = 'loading'; anyLoading = true; }
  }
  if (anyLoading) render(token);

  await Promise.all(jobs.map(async ([key, url]) => {
    try {
      const est = await fetchJSON(url);
      if (slug === state.activeSlug && isCurrentMount(token)) state.estimates[key] = est;
      if (state.cache && !est.error) { const c = state.cache[slug] || (state.cache[slug] = {}); (c.estimates || (c.estimates = {}))[key] = est; }
    } catch (err) {
      if (slug === state.activeSlug && isCurrentMount(token)) state.estimates[key] = { error: plainError(err) };
    }
  }));
  if (slug === state.activeSlug && isCurrentMount(token)) render(token);
}

// ── Chat handoff ─────────────────────────────────────────────────────────
//
// "Ask this domain" hands the selected domain to Chat, which owns scope
// selection. This used to write two localStorage keys
// ('curator-next-chat-scope-request', 'curator-next-chat-first-run-request')
// that NOTHING read — dead on arrival, and worse than dead: localStorage
// survives a reload, so a key written by a click the user then abandoned
// sat there until some future Chat entry silently picked it up and scoped
// the conversation to a domain the user had not asked about. Both keys, and
// both writers, are gone; the handoff goes through the shell's own in-memory
// request/consume pair (app.js), which is cleared on read.
//
// THE WRAPPER ITSELF NOW LIVES IN shared/chat-scope.js (v3.62.0, P1-10). It
// was written here, and it stayed here for as long as this view was the only
// producer; the Context view's step ③ gained the same door, and two hand-
// written copies of a three-rule ritual (record, then navigate; exactly one
// navigate; a real slug) is what v3.7.0 deleted. The function is imported
// unchanged in every respect that this view can observe — same degradation
// contract, same single navigate() — with the no-slug hazard app.js names at
// the definition of `requestChatScope` now guarded once, inside it, for every
// producer rather than by each caller happening to hold a real slug.

// ── Domain lifecycle: create / rename / delete ─────────────────────────────
//
// Before this, every /api/domains call in /next was a bare GET: there was no
// way to create, rename or delete a domain at all. The three routes have
// existed since v2.x (src/routes/domains.js) — this is wiring, not new
// server capability — but three of their semantics are easy to get wrong and
// each was verified against that file rather than assumed:
//
//  1. POST returns **201**, not 200. `res.ok` covers both, so nothing here
//     tests the number; it is called out so nobody "fixes" a 201 later.
//  2. The slug is **server-generated** (generateUniqueSlug). The client never
//     sends one. The shipping onboarding wizard does compute and send a
//     `slug` field, which the server silently ignores — a client-computed
//     slug that disagrees with the server's is a bug waiting for the first
//     name collision, so it is deliberately not copied.
//  3. On rename, **newSlug can EQUAL oldSlug** — the display-name-only
//     branch of PUT /api/domains/:domain (routes/domains.js; cited by
//     route, not line number, which rots) returns `{oldSlug, newSlug:
//     oldSlug, …, syncWarning: false}`. Every piece of state re-keying below reads
//     the RESPONSE, never an assumption that the slug moved; assuming it
//     changed makes every subsequent call 404 on the domain that in fact
//     still exists under its old name. Both branches are tested.
//
// PUT and DELETE also 409 when the domain has an active write
// (isDomainActive). That refusal is rendered as its own message inside the
// form card the user is looking at — see the LIFECYCLE REFUSAL note on
// renderLifecycleCard.

const DOMAIN_TEMPLATES = [
  { value: 'generic', label: 'Generic', hint: 'A balanced starting schema. Good default.' },
  { value: 'tech', label: 'Tech', hint: 'Tools, frameworks, architectures, engineering practice.' },
  { value: 'business', label: 'Business', hint: 'Companies, markets, strategy, operations.' },
  { value: 'personal', label: 'Personal', hint: 'Notes, people, ideas from your own life.' },
];
const DOMAIN_TEMPLATE_VALUES = DOMAIN_TEMPLATES.map((t) => t.value);

// Client-side mirror of the server's two 400s (missing displayName, invalid
// template) so the user is told before a round trip. Deliberately NOT a
// slug validator — the server owns slug generation entirely.
function validateDomainForm(form) {
  const name = (form && typeof form.displayName === 'string') ? form.displayName.trim() : '';
  if (!name) return { ok: false, error: 'Give the domain a name.' };
  if (name.length > 120) return { ok: false, error: 'That name is too long — keep it under 120 characters.' };
  const template = (form && form.template) || 'generic';
  if (!DOMAIN_TEMPLATE_VALUES.includes(template)) return { ok: false, error: 'Pick one of the listed templates.' };
  return { ok: true, error: null };
}

// The exact POST body. No `slug` key — see semantic (2) above; a test
// asserts its absence, because "we accidentally started sending one again"
// is invisible until a collision renames someone's domain.
function createRequestBody(form) {
  return {
    displayName: (form.displayName || '').trim(),
    description: (form.description || '').trim(),
    template: form.template || 'generic',
  };
}

// Re-keys every piece of per-domain state off the rename RESPONSE.
// Returns { slugChanged, slug, message } — `slug` is the slug to keep
// using from here on, whichever branch fired.
function applyRenameResult(result) {
  const oldSlug = result.oldSlug;
  const newSlug = result.newSlug;
  const slugChanged = newSlug !== oldSlug;

  if (slugChanged) {
    // Move, don't duplicate: a stale healthSummary entry under the old slug
    // would keep painting an attention dot for a row that no longer exists.
    if (Object.prototype.hasOwnProperty.call(state.healthSummary, oldSlug)) {
      state.healthSummary[newSlug] = state.healthSummary[oldSlug];
      delete state.healthSummary[oldSlug];
    }
    if (state.readonlySet.has(oldSlug)) {
      state.readonlySet.delete(oldSlug);
      state.readonlySet.add(newSlug);
    }
    // Anything stamped with the OLD slug is now unreachable through the
    // active-* accessors anyway, but drop it explicitly rather than relying
    // on that: a scan of the pages under a name that no longer exists is
    // not something to keep offering merges from.
    if (state.semanticScan && state.semanticScan.slug === oldSlug) state.semanticScan = null;
    if (state.browse && state.browse.slug === oldSlug) state.browse = null;
    if (state.activeSlug === oldSlug) state.activeSlug = newSlug;
  }

  const name = result.displayName;
  const message = slugChanged
    ? ('Renamed to “' + name + '” — the folder moved from domains/' + oldSlug + '/ to domains/' + newSlug + '/.')
    : ('Renamed to “' + name + '” — the folder stays at domains/' + oldSlug + '/.');
  return { slugChanged, slug: slugChanged ? newSlug : oldSlug, message };
}

// Drops a deleted domain from every piece of state that references it, and
// picks a surviving domain to show (or none).
function applyDeleteResult(slug) {
  state.domains = state.domains.filter((d) => d.slug !== slug);
  state.readonlySet.delete(slug);
  delete state.healthSummary[slug];
  if (state.semanticScan && state.semanticScan.slug === slug) state.semanticScan = null;
  if (state.browse && state.browse.slug === slug) state.browse = null;
  if (state.activeSlug === slug) {
    state.activeSlug = state.domains.length ? state.domains[0].slug : null;
    state.health = null;
    state.healthError = null;
  }
  return { nextSlug: state.activeSlug };
}

// Turns a thrown fetchJSON error into { refusal, error }: a 409 from the
// write-registry is a REFUSAL (the operation did not happen, the server
// already explains why in a full sentence, and retrying later will work) —
// not a failure, and never a generic "something went wrong". v3.6.0's
// finding 7 is what this exists for: a refused destructive write that
// rendered nothing at all, so the user read the button snapping back as
// "my click didn't register" and clicked the destructive action again.
function classifyDomainError(err) {
  const conflict = err && (err.status === 409 || (err.body && err.body.conflict));
  if (conflict) return { refusal: plainError(err), error: null };
  return { refusal: null, error: err ? plainError(err) : 'Something went wrong inside The Curator. Try again.' };
}

// Scrolls a just-rendered refusal/error into view if it landed off-screen.
//
// FOUND IN BROWSER VERIFICATION of this very change, which is the point of
// doing it: a 409 on a per-pair merge rendered correctly, on the pair the
// user clicked, with NO overlay anywhere on the page — and at y=1067 in an
// 892px viewport. The user clicks Merge near the top of a long scan list,
// the button re-enables, and the explanation is 175px below the fold. That
// is v3.6.0 finding 7's user experience reached by a different mechanism
// (scroll position rather than a scrim), and "we rendered it" is not the
// same claim as "they can see it" — which is exactly the distinction that
// finding was about. Same lesson as v3.0.14's scrollCardIntoView.
//
// Deliberately a no-op when the element is already fully in view: yanking
// the page around under someone who can already read the message is its own
// small hostility.
function revealMessage(selector) {
  const el = document.querySelector(selector);
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const r = el.getBoundingClientRect();
  if (r.height === 0 && r.width === 0) return false;
  if (r.top >= 0 && r.bottom <= window.innerHeight) return false; // already readable
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center' });
  return true;
}

function openLifecycle(mode, domain) {
  state.banner = null;
  state.lifecycleOutcome = null;
  state.confirm = null;
  if (mode === 'create') {
    state.lifecycle = { mode: 'create', slug: null, displayName: '', description: '', template: 'generic', busy: false, error: null, refusal: null };
  } else {
    state.lifecycle = {
      mode,
      slug: domain.slug,
      displayName: domain.displayName || domain.slug,
      description: '',
      template: 'generic',
      busy: false,
      error: null,
      refusal: null,
      // THE DELETE CONFIRM'S PAGE COUNT IS READ WHEN IT OPENS (v3.72.1, F1).
      // It used to quote the list's row, which could be as old as the page
      // mount — an ingest or a merge later, "all 4 pages" over a domain of
      // 7, the v3.2.0 class. `undefined` = still counting (no number shown),
      // `null` = could not be read (no number shown), a number = fresh.
      pages: undefined,
      // v3.73.0: the TYPED confirmation. The Delete button stays disabled
      // until this equals the slug exactly, and it is SENT — the route
      // refuses a DELETE whose body does not carry it (400 confirm_required).
      confirmText: '',
      // v3.73.0: the rest of what a delete takes — projects, conversations,
      // raw sources — plus where it goes and whether Sync propagates it,
      // read from GET …/delete-preview when the form opens. Same three
      // states as `pages`: undefined = still reading, null = unreadable
      // (no figure quoted), an object = fresh.
      preview: undefined,
      // v4.19.0: the live Team projects in it ({ project, role }), from the same
      // preview. `undefined` = still reading (Delete waits); a list = each is left
      // or stopped first; `null` = could not be checked: the card warns, and the
      // person ticks that they read it (`teamsOk`). The route enforces all three.
      teams: undefined, teamsOk: false,
    };
  }
  render(myMountToken);
  // New domain's form takes focus in its Name field, as Rename's does
  // (v4.4.0 re-audit, item 3: the sidebar's New domain left it on <body>).
  if (mode === 'create') focusId('dm-lc-name', { scroll: true });
  if (mode === 'delete') {
    const token = myMountToken;
    const slug = domain.slug;
    const stillOpen = () => {
      const f = state.lifecycle;
      return isCurrentMount(token) && f && f.mode === 'delete' && f.slug === slug ? f : null;
    };
    refreshDomainFigures(slug, token).then((fresh) => {
      const f = stillOpen();
      if (!f) return;
      f.pages = fresh && typeof fresh.pageCount === 'number' ? fresh.pageCount : null;
      render(token);
    }).catch(reportAsyncActionFailure);
    loadDeletePreview(slug).then((preview) => {
      const f = stillOpen();
      if (!f) return;
      f.preview = preview && typeof preview === 'object' && preview.slug === slug ? preview : null;
      f.teams = teamsOfPreview(f.preview);
      render(token);
    }).catch(reportAsyncActionFailure);
  }
}

/** A preview's Team projects: a list, or null when they could not be checked (no preview is no check). */
function teamsOfPreview(p) {
  return !p || p.teams === null ? null : Array.isArray(p.teams) ? p.teams : [];
}
/** A step in Setup is done while the Delete form waits for it: the form reads again. */
function readDeleteTeams(slug, token) {
  return loadDeletePreview(slug).then((preview) => {
    const f = state.lifecycle;
    if (!isCurrentMount(token) || !f || f.mode !== 'delete' || f.slug !== slug || f.busy) return;
    f.teams = teamsOfPreview(preview && preview.slug === slug ? preview : null);
    render(token);
  }).catch(reportAsyncActionFailure);
}

/** GET …/delete-preview, or null when it cannot be read: fewer figures are quoted,
 *  and (v4.19.0) the card warns that the Team projects could not be checked. */
async function loadDeletePreview(slug) {
  try {
    return await fetchJSON('/api/domains/' + encodeURIComponent(slug) + '/delete-preview');
  } catch {
    return null;
  }
}

/** The ONE predicate for "the typed confirmation matches" — used by the card's
 *  render, by the input handler that flips the button live, and by
 *  runDeleteDomain, so the three cannot disagree. Exact: no trim, no case. */
function deleteConfirmMatches(f) {
  // v4.19.0: never before the Team projects are read, and never over a live one.
  if (!f || f.teams === undefined || (Array.isArray(f.teams) && f.teams.length) || (f.teams === null && f.teamsOk !== true)) return false;
  return typeof f.confirmText === 'string' && f.confirmText === f.slug;
}

function closeLifecycle() {
  state.lifecycle = null;
  render(myMountToken);
  focusOffBody(['#dm-more']);
}

async function runCreateDomain() {
  const token = myMountToken;
  const form = state.lifecycle;
  if (!form || form.mode !== 'create' || form.busy) return;
  const v = validateDomainForm(form);
  if (!v.ok) { form.error = v.error; form.refusal = null; render(token); return; }

  form.busy = true; form.error = null; form.refusal = null;
  render(token);
  let succeeded = false;
  try {
    // 201 Created. `res.ok` in fetchJSON covers 2xx, so the status number
    // is not special-cased — see semantic (1) in the section comment.
    const result = await fetchJSON('/api/domains', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createRequestBody(form)),
    });
    if (!isCurrentMount(token)) return;
    state.lifecycle = null;
    // Select the domain the SERVER named, never a slug guessed here.
    state.activeSlug = result.slug;
    state.banner = { tone: 'success', text: 'Created “' + result.displayName + '” at domains/' + result.slug + '/.' };
    succeeded = true;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const c = classifyDomainError(err);
    if (state.lifecycle) { state.lifecycle.error = c.error; state.lifecycle.refusal = c.refusal; }
  } finally {
    if (state.lifecycle) state.lifecycle.busy = false;
  }
  if (!isCurrentMount(token)) return;
  // The reload is deliberately OUTSIDE the try: it runs AFTER the write has
  // already happened, so a failure in it is a stale-list problem, not a
  // failed create/rename/delete. Reporting it through the catch above would
  // tell the user their domain was not created when it was — the same
  // shape as reporting a refusal as a success, in the other direction.
  if (succeeded) await reloadAfterLifecycleChange(token);
  else { render(token); revealMessage('.dm-lc-refusal, .dm-lc-error'); }
}

async function runRenameDomain() {
  const token = myMountToken;
  const form = state.lifecycle;
  if (!form || form.mode !== 'rename' || form.busy) return;
  const v = validateDomainForm({ displayName: form.displayName, template: 'generic' });
  if (!v.ok) { form.error = v.error; form.refusal = null; render(token); return; }

  // Target the slug the FORM was opened for, never state.activeSlug — see
  // the note in selectDomain(). Second layer; the form is also cleared on
  // any domain switch.
  const target = form.slug;
  form.busy = true; form.error = null; form.refusal = null;
  render(token);
  let succeeded = false;
  const releaseGate = beginDomainWrite(target, 'rename-domain');
  try {
    const result = await fetchJSON('/api/domains/' + encodeURIComponent(target), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: form.displayName.trim() }),
    });
    if (!isCurrentMount(token)) return;
    const applied = applyRenameResult(result);
    state.lifecycle = null;
    state.banner = {
      tone: 'success',
      text: applied.message + (result.syncWarning ? ' This change will propagate to GitHub on your next backup.' : ''),
    };
    succeeded = true;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const c = classifyDomainError(err);
    if (state.lifecycle) { state.lifecycle.error = c.error; state.lifecycle.refusal = c.refusal; }
  } finally {
    releaseGate(); // unconditional — a stale mount must not leak a shell-wide write gate
    if (state.lifecycle) state.lifecycle.busy = false;
  }
  if (!isCurrentMount(token)) return;
  if (succeeded) await reloadAfterLifecycleChange(token); // outside the try — see runCreateDomain
  else { render(token); revealMessage('.dm-lc-refusal, .dm-lc-error'); }
}

async function runDeleteDomain() {
  const token = myMountToken;
  const form = state.lifecycle;
  if (!form || form.mode !== 'delete' || form.busy) return;
  if (!deleteConfirmMatches(form)) return;
  const target = form.slug;
  form.busy = true; form.error = null; form.refusal = null;
  render(token);
  let succeeded = false;
  const releaseGate = beginDomainWrite(target, 'delete-domain');
  try {
    // THE TYPED CONFIRMATION IS SENT, not merely checked here (v3.73.0). The
    // route refuses unless it matches, so a client that skipped the box
    // still cannot delete anything.
    const result = await fetchJSON('/api/domains/' + encodeURIComponent(target), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: form.confirmText, ...(form.teams === null && form.teamsOk === true ? { teamsUnchecked: true } : {}) }),
    });
    if (!isCurrentMount(token)) return;
    applyDeleteResult(target);
    state.lifecycle = null;
    // v3.73.0: its OWN slot, at the top of the column where the confirm
    // card stood — not state.banner, which renders inside the next domain's
    // Health section (measured: 3,800px below the fold on a 425px pane), so
    // the one message saying where the domain went was never on screen.
    state.banner = null;
    state.lifecycleOutcome = { tone: 'success', text: deleteDomainOutcome(form, result) };
    succeeded = true;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const c = classifyDomainError(err);
    if (state.lifecycle) {
      state.lifecycle.error = c.error; state.lifecycle.refusal = c.refusal;
      // v4.19.0: the server found a Team project (or could not look) after this card was drawn: the card becomes that one.
      if (err.body && err.body.reason === 'team-live' && Array.isArray(err.body.projects)) state.lifecycle.teams = err.body.projects;
      if (err.body && err.body.reason === 'team-unchecked') { state.lifecycle.teams = null; state.lifecycle.teamsOk = false; }
    }
  } finally {
    releaseGate(); // unconditional
    if (state.lifecycle) state.lifecycle.busy = false;
  }
  if (!isCurrentMount(token)) return;
  if (succeeded) await reloadAfterLifecycleChange(token); // outside the try — see runCreateDomain
  else { render(token); revealMessage('.dm-lc-refusal, .dm-lc-error'); }
}

/**
 * The success banner after a domain delete (v3.73.0): what happened, WHERE it
 * went, how to bring it back, and — when Sync is configured — that the
 * deletion still reaches GitHub. An outcome, so it is never behind a chevron.
 */
function deleteDomainOutcome(form, result) {
  const name = form.displayName || form.slug;
  const where = result && typeof result.trashPath === 'string' && result.trashPath ? result.trashPath : null;
  return 'Deleted “' + name + '”.' +
    (where
      ? ' It was moved to The Curator’s trash, at ' + where + '. To restore it, open Settings › Trash and press Restore — or move that folder back into ' +
        'your knowledge folder and rename it ' + form.slug + '.'
      : '') +
    (result && result.syncWarning
      ? ' The deletion propagates to GitHub on your next backup, and from there to your other computers — ' +
        'the trash copy exists only on this one.'
      : '');
}

// ── THE PAGE'S FIGURES FOLLOW EVERY WRITE MADE ON IT (v3.72.1, F1) ─────────
//
// THE DEFECT. `GET /api/domains/stats` was read on entry, on a folder switch
// and after create/rename/delete — and nowhere else. An ingest in ① on this
// same page, "Fix all N hyphen variants", "Merge and delete", a semantic
// merge: each changed the wiki and left the OVERVIEW tiles, the sidebar row
// (pages, age, "Ingested · title"), ① "last ingest" and ② Pages as they were
// before the write — deleted pages still listed, opening one failing. And the
// Delete-domain confirm quoted "all N pages in it" from that same stale row,
// the v3.2.0 "promise 4, delete 7" class brought back by staleness rather
// than by a narrowed formula.
//
// THE FIX IS STRUCTURAL, NOT A CALL AT EACH SITE. Every write this page (or a
// panel it hosts) makes holds the shell's write gate, `beginDomainWrite`, and
// releases it when the write is over. So the page watches the gate: when a
// domain goes from busy to idle, its stats row is re-read, and for the domain
// on screen the page list is revalidated (signature-diffed — an identical
// answer repaints nothing). A write path added tomorrow is covered the day it
// takes the gate, which it must do anyway.
//
// WHO RESCANS HEALTH. The Health write paths already reload the report
// themselves once their write lands (each ends in `loadHealth`), so a second
// scan would only repaint twice. Every OTHER write — an ingest, a batch, a
// Shared Brain pull or revoke — changes pages Health knows nothing about, so
// for those the report is rescanned too. Rename/delete reload the whole list
// themselves (reloadAfterLifecycleChange) and are left to it.
const WRITES_THAT_RESCAN_THEMSELVES = new Set([
  'health-fix', 'broken-links-apply', 'orphan-rescue-apply',
  'semantic-dupe-merge', 'semantic-dupes-merge-batch', 'index-rebuild-apply',
]);
const WRITES_THAT_RELOAD_THE_LIST = new Set(['rename-domain', 'delete-domain']);
// slug -> Set of write labels seen while that domain's gate was held. Module
// scoped like the mount bookkeeping above it; cleared on teardown.
const writesInFlight = new Map();

/** Did anything a reader can see change between two stats rows? */
function statsRowChanged(prev, next) {
  if (!prev || !next) return true;
  const pc = (r) => JSON.stringify(r.pageCounts || null);
  return prev.pageCount !== next.pageCount || pc(prev) !== pc(next)
    || prev.lastIngestDate !== next.lastIngestDate || prev.lastIngestKind !== next.lastIngestKind
    || prev.lastIngestTitle !== next.lastIngestTitle || prev.displayName !== next.displayName
    || prev.conversationCount !== next.conversationCount;
}

/**
 * The slugs whose sidebar health dot is no longer about the wiki on disk
 * (v3.72.1, F9). `state.healthSummary` is a count from whenever that domain
 * was last SCANNED this session; once its stats have moved (pages, the newest
 * log entry) the count is about a wiki that no longer exists, and an absent
 * entry — no dot, "not checked" — is the honest reading until it is rescanned.
 */
/**
 * v3.77 — THE PERSISTED SCAN SUMMARY, SEEDED INTO THE SESSION'S MAP.
 * GET /api/domains/stats (and the one-domain stats route) carries each
 * domain's last scan as `row.health` = `{count, scannedAt, stale}` or null,
 * read from src/brain/health-summary.js, so a restart no longer turns every
 * unopened domain into "not checked". The server records EVERY scan this app
 * runs, so its entry wins unless the session holds a strictly newer one (a
 * scan whose response landed before this stats read). Mutates `summary`.
 */
function seedHealthSummaries(summary, rows) {
  if (!summary || typeof summary !== 'object') return;
  for (const r of rows || []) {
    const h = r && r.health;
    if (!r || !r.slug || !h || typeof h !== 'object') continue;
    if (!Number.isInteger(h.count) || h.count < 0 || typeof h.scannedAt !== 'string') continue;
    const cur = summary[r.slug];
    const curAt = cur && typeof cur === 'object' && cur.scannedAt ? Date.parse(cur.scannedAt) : NaN;
    if (Number.isFinite(curAt) && curAt > Date.parse(h.scannedAt)) continue;
    summary[r.slug] = { count: h.count, choices: Number.isInteger(h.choices) ? h.choices : null,
      free: Number.isInteger(h.free) ? h.free : null, scannedAt: h.scannedAt, stale: h.stale === true };
  }
}

function staleHealthSlugs(prevRows, nextRows) {
  const before = new Map();
  for (const r of prevRows || []) if (r && r.slug) before.set(r.slug, r);
  const out = [];
  for (const r of nextRows || []) {
    if (!r || !r.slug) continue;
    const p = before.get(r.slug);
    if (p && statsRowChanged(p, r)) out.push(r.slug);
  }
  return out;
}

/**
 * Re-read ONE domain's stats row and patch it into the list; for the domain
 * on screen, revalidate the page list and (when `rescan`) the Health report.
 * Returns the fresh row, or null when it could not be read — a caller that
 * quotes a figure from it (the Delete confirm) must then quote none.
 */
async function refreshDomainFigures(slug, token, opts) {
  const rescanHealth = !!(opts && opts.rescan);
  let fresh = null;
  try {
    fresh = await fetchJSON('/api/domains/' + encodeURIComponent(slug) + '/stats');
  } catch {
    fresh = null;
  }
  if (!isCurrentMount(token)) return null;
  if (!fresh || typeof fresh !== 'object' || fresh.slug !== slug) return null;
  const i = state.domains.findIndex((d) => d && d.slug === slug);
  if (i === -1) return fresh; // the domain left the list meanwhile (a delete); nothing to patch
  const changed = statsRowChanged(state.domains[i], fresh);
  if (changed) {
    const next = state.domains.slice();
    next[i] = fresh;
    state.domains = next;
    // A dot for a domain NOT on screen is dropped rather than recomputed:
    // only a scan can say what its count is now (F9). The active domain's is
    // rewritten by the rescan below or by its own Health path's loadHealth.
    if (slug !== state.activeSlug) {
      delete state.healthSummary[slug];
      // v3.77: the server's persisted summary is the honest replacement — it
      // arrives marked stale when the change postdates the scan.
      seedHealthSummaries(state.healthSummary, [fresh]);
    }
    render(token);
  }
  if (slug === state.activeSlug) {
    loadBrowse(slug, token).catch(reportAsyncActionFailure);
    // The Files list is re-read after a write (an ingest adds a raw source and
    // rewrites index.md and log.md): dropped here, read again by the next
    // paint when Files is the shown tab, or the next time it is shown.
    if (state.files && state.files.slug === slug) {
      state.files = null;
      render(token, 'idle');
    }
    if (rescanHealth && changed) rescan(slug);
  }
  return fresh;
}

/**
 * The hosted Shared Brain section's `onActionDone({action, connId})` (v3.72.1).
 * A pull writes a `shared-*` mirror the section knows and this page does not
 * map from `connId`, so every row is re-read in ONE bulk call: a new or
 * vanished domain reloads the whole list (reloadAfterLifecycleChange); an
 * existing one is patched through the same one-row path the gate uses.
 */
function onSharedActionDone(ev) {
  if (!ev || ev.action !== 'pull') return;
  const token = myMountToken;
  fetchJSON('/api/domains/stats').then((data) => {
    if (!isCurrentMount(token)) return;
    const rows = Array.isArray(data && data.domains) ? data.domains : [];
    const have = state.domains.map((d) => d && d.slug).sort().join('\n');
    const now = rows.map((d) => d && d.slug).sort().join('\n');
    if (have !== now) return reloadAfterLifecycleChange(token);
    for (const slug of staleHealthSlugs(state.domains, rows)) {
      refreshDomainFigures(slug, token, { rescan: true }).catch(reportAsyncActionFailure);
    }
  }).catch(reportAsyncActionFailure);
}

/** The write-gate watcher. Called on EVERY gate change (any domain). */
function onWriteGateEdge(token) {
  if (!isCurrentMount(token)) return;
  const busyNow = (s) => { try { return !!shell.isDomainWriteBusy(s); } catch { return false; } };
  const labelNow = (s) => { try { return shell.getDomainWriteLabel(s); } catch { return null; } };
  for (const d of state.domains) {
    const slug = d && d.slug;
    if (!slug) continue;
    if (busyNow(slug)) {
      const seen = writesInFlight.get(slug) || new Set();
      const label = labelNow(slug);
      seen.add(typeof label === 'string' && label ? label : 'write');
      writesInFlight.set(slug, seen);
      continue;
    }
    const seen = writesInFlight.get(slug);
    if (!seen) continue;
    writesInFlight.delete(slug);
    const labels = [...seen];
    if (labels.every((l) => WRITES_THAT_RELOAD_THE_LIST.has(l))) continue;
    const rescanToo = !labels.every((l) => WRITES_THAT_RESCAN_THEMSELVES.has(l) || WRITES_THAT_RELOAD_THE_LIST.has(l));
    refreshDomainFigures(slug, token, { rescan: rescanToo }).catch(reportAsyncActionFailure);
  }
}

// Shared tail for all three: re-fetch the list (page counts, display names
// and readonly flags all come from the server) and rescan whichever domain
// is now active. Never assumes the local list is already correct.
async function reloadAfterLifecycleChange(token) {
  const keepBanner = state.banner;
  const keepOutcome = state.lifecycleOutcome;
  await loadDomainsList(token);
  if (!isCurrentMount(token)) return;
  state.lifecycleOutcome = keepOutcome;
  // loadDomainsList -> loadHealth renders several times; re-assert the
  // outcome banner afterwards so the result of a destructive action is not
  // scrolled off or repainted away before the user reads it.
  state.banner = keepBanner;
  render(token);
  // The form that held focus is gone: the outcome takes it (minor 1).
  focusOffBody(['.dm-banner']);
}

// ── Semantic-duplicate pair gate ───────────────────────────────────────────
//
// WHY THIS SECTION EXISTS AT ALL. The shipping app offers TWO ways to act on
// a semantic-duplicate pair: a per-pair path where Merge is DISABLED until
// the comparison for that exact pair has been on screen for 500 ms (and the handler
// hard-refuses without it), and a batch "Merge all N high-confidence" path
// behind a text confirm. /next shipped only the batch path — so the only
// available action on an LLM's duplicate judgement was "merge all of them,
// sight unseen". That merge DELETES a file and rewrites every [[link]] to it
// across the whole domain. Without Flip there was no way to correct a
// high-confidence pair pointing the wrong way (keep the stub, delete the
// rich page); without Skip the same false positive returned on every future
// scan, forever.
//
// TWO INVARIANTS, both with precedent, both of which have already been real
// bugs in this project:
//
//  1. THE PREVIEWED SET IS CLEARED ON: a new scan, a domain switch, and a
//     Flip. `state` in this file is module-scoped and survives leaving the
//     view, so a set that is never cleared can outlive the scan it belongs
//     to and authorise a merge on a DIFFERENT domain's pair. It is defended
//     twice, and the two layers are deliberately independent:
//       LAYER 1 — the set lives INSIDE state.semanticScan, and
//         resetDomainScopedHealthState() nulls that object. Structural: a
//         new scan cannot inherit an old set, because the set is part of the
//         object being replaced. There is no second place holding a copy.
//       LAYER 2 — the scan is STAMPED with the slug it was scanned for, and
//         activeSemanticScan() returns it only while that stamp still
//         matches state.activeSlug. Every reader and every action goes
//         through that accessor.
//     Layer 2 does not depend on anyone remembering layer 1, and the tests
//     assert each SEPARATELY (a mutation that only one layer catches is a
//     blind spot with a passing test in front of it — v3.4.0's lesson).
//
//  2. THE BATCH RUNNER DERIVES ITS PAIR LIST FROM LIVE STATE AT CLICK TIME,
//     never from the array the scan returned. This is not a nicety: the
//     shipping app fixed exactly this in a v3.0.1-beta.15 audit — "a user's
//     Flip / Skip / individual-Merge before clicking 'Merge all' could merge
//     the WRONG direction or re-merge a dismissed pair". It reads the live
//     DOM cards because there the cards ARE the state; here the pairs array
//     IS the state, so liveBatchPairs() reads it at call time and
//     runMergeSemanticDuplicates() re-derives once more at execution, after
//     the confirm dialog the user may have left open while flipping things.
//     Adding Flip/Skip on top of a frozen array would have re-created a bug
//     this project has already paid for once.

function semanticPairKey(pair) {
  return pair.keepFolder + '/' + pair.keepSlug + '||' + pair.removeFolder + '/' + pair.removeSlug;
}

// A FAMILY WALK'S PAIRS ARE NOT THE AI'S. Each is the page that stays against one other page,
// whether the AI compared them or not, so most are in no scan and must never count as found.
// They live on `scan.walkPairs` (marked `walk`), go through this one gate like any other, and
// the cascade below never touches them: a page whose match was merged away stays in the walk.
function semanticListOf(scan, pair) {
  return pair && pair.walk ? (scan.walkPairs || []) : scan.pairs;
}

// LAYER 2. The ONLY way any renderer or action reaches the scan.
function activeSemanticScan() {
  const s = state.semanticScan;
  if (!s) return null;
  if (s.slug !== state.activeSlug) return null;
  return s;
}

// Test/observability accessor for LAYER 1: what the previewed set actually
// holds, unfiltered by the slug stamp. Asserting on this is what makes
// "the set is EMPTY after a scan / domain switch / Flip" a real claim
// rather than "some later check happens to refuse".
function rawPreviewedKeys() {
  const s = state.semanticScan;
  if (!s || !s.previewed) return [];
  return [...s.previewed];
}

function markSemanticPreviewed(pair) {
  const s = activeSemanticScan();
  if (!s) return false;
  s.previewed.add(semanticPairKey(pair));
  return true;
}

function isSemanticPreviewed(pair) {
  const s = activeSemanticScan();
  if (!s) return false;
  return s.previewed.has(semanticPairKey(pair));
}

// ── CHAINED MERGES: one merge can resolve several pairs ───────────────────
//
// `findSemanticCandidatePairs` emits EVERY pair above threshold, so a family
// of near-identical pages is a dense CLIQUE — 8 versions of one page produce
// 28 pairs, and every page appears in 7 of them. Merging one pair deletes a
// page that up to N-2 other pairs still name, and before this those siblings
// stayed on screen as ordinary action cards: Preview failed ("Both pages must
// exist"), Merge stayed gated behind a preview that could not succeed, and the
// only way out was to re-run a PAID scan.
//
// So when a page goes, every OPEN pair that names it — on either side — is
// marked `resolved`, with the sentence that explains it. Local, deterministic
// and free: the pair list the user paid an LLM for is preserved (this is NOT
// a reason to drop the scan), and nothing is sent anywhere.
//
// Called from BOTH paths, and the batch is the one that matters most: it
// deletes many pages in a single pass, so most of a clique's later pairs go
// stale mid-run. Fixing only the single-pair path would have left the path
// that runs FIRST, and runs over the most pages, still broken — v3.0.17's
// recorded lesson, where a response-shape fix landed on the fallback while
// the batch path that runs for every ingest kept the original bug.
//
// `byPair` supplies the sentence, so the user reads WHY the card changed
// rather than finding a row that silently rewrote itself. Returns the number
// of pairs it resolved, which is what makes it assertable on its own.
function resolvePairsTouching(scan, gone, byPair) {
  if (!scan || !Array.isArray(scan.pairs) || !gone || !gone.slug || !gone.folder) return 0;
  const goneKey = gone.folder + '/' + gone.slug;
  const by = byPair && byPair.removeSlug && byPair.keepSlug
    ? byPair.removeSlug + ' was merged into ' + byPair.keepSlug
    : 'an earlier merge';
  let resolved = 0;
  for (let i = 0; i < scan.pairs.length; i++) {
    const p = scan.pairs[i];
    if (!p || p.status !== 'open') continue;
    const names = (p.keepFolder + '/' + p.keepSlug) === goneKey ||
                  (p.removeFolder + '/' + p.removeSlug) === goneKey;
    if (!names) continue;
    scan.pairs[i] = Object.assign({}, p, {
      status: 'resolved',
      resolvedBy: by,
      resolvedMissing: goneKey,
      refusal: null,
      error: null,
    });
    // Same defense-in-depth as markSemanticPairStatus: a resolved pair is
    // already refused by the status check, but leaving a previewed key for a
    // page that no longer exists is a stale authorisation, and this costs a
    // delete.
    if (scan.previewed) scan.previewed.delete(semanticPairKey(p));
    if (scan.preview && scan.preview.key === semanticPairKey(p)) scan.preview = null;
    resolved++;
  }
  return resolved;
}

// Marks ONE pair resolved — the pair the server itself just told us is stale
// (a `stale` batch frame, a stale preview, or a merge refused because a page
// is gone). Its siblings are handled by resolvePairsTouching above.
function markSemanticPairResolved(pair, opts, onScan) {
  const s = onScan || activeSemanticScan();
  if (!s) return false;
  const key = semanticPairKey(pair);
  const list = semanticListOf(s, pair);
  const idx = list.findIndex((p) => semanticPairKey(p) === key);
  if (idx === -1) return false;
  list[idx] = Object.assign({}, list[idx], {
    status: 'resolved',
    resolvedBy: (opts && opts.by) || 'the page is gone',
    resolvedMissing: (opts && opts.missing) || null,
    refusal: null,
    error: null,
  });
  s.previewed.delete(key);
  if (s.preview && s.preview.key === key) s.preview = null;
  return true;
}

// DEFENCE IN DEPTH for a page deleted OUTSIDE this session — in Obsidian, by
// the MCP, by another Health fix on another tab. The server's refusal keeps a
// stable `no longer exists` substring (staleSemanticPairError in
// src/brain/health.js) precisely so this can recognise it without the client
// re-deriving what "gone" means. Returns { missing } or null.
function semanticStaleFromError(err) {
  const msg = err && err.message ? String(err.message) : '';
  if (!/ no longer exists/.test(msg)) return null;
  const m = /^\s*((?:entities|concepts)\/[^\s]+) no longer exists/.exec(msg);
  return { missing: m ? m[1] : null };
}

// The gate itself. Returns { allowed, reason } so a refusal always has
// something to SAY — a silently-disabled button is how a user concludes
// their click did not register.
function canMergeSemanticPair(pair) {
  const s = activeSemanticScan();
  if (!s) return { allowed: false, reason: 'That scan belongs to a different domain — run a new scan here first.' };
  const list = semanticListOf(s, pair);
  const idx = list.indexOf(pair);
  const known = idx !== -1 ? list[idx] : list.find((p) => semanticPairKey(p) === semanticPairKey(pair));
  if (!known) return { allowed: false, reason: 'That pair is no longer part of the current scan.' };
  // `resolved` is its own answer, ahead of the generic "already been handled".
  // The user did not handle this pair — a merge they made elsewhere in the
  // same scan did, and the refusal has to say which page went or it reads as
  // the app losing track.
  if (known.status === 'resolved') {
    return {
      allowed: false,
      reason: 'Already resolved by an earlier merge — ' +
        (known.resolvedMissing ? known.resolvedMissing + ' no longer exists.' : 'one of its pages no longer exists.'),
    };
  }
  if (known.status !== 'open') return { allowed: false, reason: 'That pair has already been handled.' };
  if (!s.previewed.has(semanticPairKey(known))) return { allowed: false, reason: 'Read the comparison for this pair before merging it.' };
  return { allowed: true, reason: null };
}

// Swaps which side of the pair survives, and CLEARS THE WHOLE PREVIEWED SET.
//
// Clearing the whole set (rather than just this pair's key) is deliberate
// and is the fail-closed direction. The shipping app relies on the flipped
// pair getting a different identity key, so the old key simply stops
// matching — correct today, and silently wrong the day anyone makes the key
// direction-insensitive. Clearing outright does not depend on the key
// derivation being right. The cost is that other pairs must be previewed
// again; the preview is a free, local, read-only call (no LLM), so re-doing
// it costs the user nothing but a click, while the failure it prevents is
// deleting a file in the direction the user did not choose.
function flipSemanticPair(pair) {
  const s = activeSemanticScan();
  if (!s) return false;
  const idx = s.pairs.findIndex((p) => semanticPairKey(p) === semanticPairKey(pair));
  if (idx === -1) return false;
  const p = s.pairs[idx];
  s.pairs[idx] = {
    keepFolder: p.removeFolder, keepSlug: p.removeSlug,
    removeFolder: p.keepFolder, removeSlug: p.keepSlug,
    confidence: p.confidence, rationale: p.rationale, status: p.status,
    spellingVariant: p.spellingVariant, remembered: p.remembered, nameRelation: p.nameRelation,
  };
  s.previewed.clear();
  s.preview = null;
  return true;
}

// INVARIANT 2. Read at call time, never captured. The server decides whether a
// pair's names are spelling variants (`spellingVariant`) and enforces the same
// test again in fixSemanticDuplicatesBatch: there is no second copy of the rule.
function liveBatchPairs() {
  const s = activeSemanticScan();
  if (!s) return [];
  return s.pairs.filter((p) => p.status === 'open' && p.confidence === 'high' && p.spellingVariant === true);
}

// Coverage from any server frame that carries it (scan done, estimate, status).
function semanticCoverageFrom(ev) {
  if (!ev || ![ev.totalPairs, ev.checkedPairs, ev.leftPairs, ev.nextPairs].every(Number.isInteger)) return null;
  return { total: ev.totalPairs, checked: ev.checkedPairs, left: ev.leftPairs, next: ev.nextPairs };
}

// A NEW SCAN GETS A NEW OBJECT, so the previewed set is empty by construction —
// there is no set from the previous scan to forget to clear (LAYER 1,
// structural). The slug stamp is LAYER 2.
// Ordered high first (stable, so what the server ranked stays ranked inside each). Off the
// screen, confidence still decides what comes up first.
function newSemanticScan(slug, frame) {
  const rank = (p) => (p.confidence === 'high' ? 0 : p.confidence === 'medium' ? 1 : 2);
  return {
    slug,
    pairs: (frame.pairs || []).slice().sort((a, b) => rank(a) - rank(b)).map((p) => ({
      keepFolder: p.keepFolder, keepSlug: p.keepSlug,
      removeFolder: p.removeFolder, removeSlug: p.removeSlug,
      confidence: p.confidence, rationale: p.rationale,
      spellingVariant: p.spellingVariant === true, remembered: p.remembered === true,
      nameRelation: p.nameRelation,
      status: 'open',
    })),
    cost: frame.cost,
    coverage: semanticCoverageFrom(frame),
    failedPairs: Number.isInteger(frame.failedPairs) ? frame.failedPairs : 0,
    failedAll: Number.isInteger(frame.failedPairs) && frame.failedPairs > 0 && frame.failedPairs === frame.candidatePairsSent,
    counting: false,
    previewed: new Set(),
    preview: null,
  };
}

// After any Health reload. A paid scan's list on screen keeps its pairs and gets
// true figures (a merge or a Skip moves them, and only the server can say how);
// with none on screen, what this computer remembers comes back, so leaving the
// page or reloading never costs the user a found pair or their progress. The
// pairs come first, from a call with no candidate pass; the figures follow, and
// the line says "Counting the pairs…" until they land, because that pass takes
// ~15 s on a large domain. Nothing here is awaited. A mirror has no scan to resume.
function syncSemanticScan(slug, token, opening) {
  if (!state.aiAvailable || slug !== state.activeSlug) return;
  if (state.readonlySet.has(slug)) return;
  compareAll.sync(slug);
  releaseArrivals(slug);
  const held = activeSemanticScan();
  if (held) held.holdSpelling = false;
  if (held && !held.restored) { countSemanticPairs(held, slug, token, opening); return; }
  if (held) {
    // Come back to from another domain: what was remembered is on screen, and a job or
    // another computer may have moved it on. Replaced in place, and not under an open desk.
    held.restored = false;
    fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/status?quick=1').then((q) => {
      if (!q || activeSemanticScan() !== held || !isCurrentMount(token) || (state.review && state.review.scan === held)) return;
      held.pairs = newSemanticScan(slug, q).pairs;
      render(token);
    }).catch(() => { /* free and optional: the list on screen stands */ });
    countSemanticPairs(held, slug, token, opening);
    return;
  }
  fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/status?quick=1').then((q) => {
    if (!q || !q.hasChecks || activeSemanticScan() || slug !== state.activeSlug || !isCurrentMount(token)) return;
    state.semanticScan = newSemanticScan(slug, q);
    restoreWalks(state.semanticScan, loadFamilyWalks(slug));
    state.compareArrivals = null; // this read holds them all
    state.semanticScan.lastQuote = q.quote || null;
    // The last count's figures and what they would cost, with no pass over the page names:
    // the row can be pressed at once and says "About" until the real count lands.
    if (q.quote && !activeSemanticQuote()) state.semanticQuote = { slug, est: q.quote, forNext: q.quote.nextPairs, stale: true };
    if (q.allQuote) compareAll.noteQuote(slug, q.allQuote);
    countSemanticPairs(state.semanticScan, slug, token, opening);
  }).catch(() => { /* free and optional: the panel is whole without it */ });
}

function countSemanticPairs(scan, slug, token, opening) {
  if (scan.counting) { scan.countAgain = true; return; }
  scan.counting = true;
  if (isCurrentMount(token)) render(token);
  fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/status' + (opening ? '?reconcile=1' : '')).then((st) => {
    const c = semanticCoverageFrom(st);
    if (c) scan.coverage = c;
  }).catch(() => { /* the figures already shown stay until a count succeeds */ }).finally(() => {
    scan.counting = false;
    if (scan.countAgain) { scan.countAgain = false; countSemanticPairs(scan, slug, token); return; }
    if (activeSemanticScan() === scan && isCurrentMount(token)) render(token);
  });
}

function markSemanticPairStatus(pair, status, onScan) {
  const s = onScan || activeSemanticScan();
  if (!s) return false;
  const key = semanticPairKey(pair);
  const list = semanticListOf(s, pair);
  const idx = list.findIndex((p) => semanticPairKey(p) === key);
  if (idx === -1) return false;
  list[idx] = Object.assign({}, list[idx], { status });
  // Defense in depth, not redundancy: canMergeSemanticPair's own
  // `status !== 'open'` check already refuses a merged/skipped pair, so
  // this line's effect is invisible to any assertion that only goes
  // THROUGH the gate. Covered independently in
  // scripts/test-next-semantic-gate.js §2d via rawPreviewedKeys(), the
  // same raw-read escape hatch §2a-§2c use to test LAYER 1 on its own —
  // otherwise a docblock elsewhere in this file claiming "the tests assert
  // each layer separately" would be true of the previewed-set-clearing
  // invariant in general but silently false of this one line.
  s.previewed.delete(key);
  if (s.preview && s.preview.key === key) s.preview = null;
  return true;
}

// The wire shape fixSemanticDuplicate() resolves (keep*/remove*), with no
// client-side extras. `status` is view-local bookkeeping and must never be
// sent — the batch route validates each pair through the same resolver.
function toWirePair(p) {
  return {
    keepFolder: p.keepFolder, keepSlug: p.keepSlug,
    removeFolder: p.removeFolder, removeSlug: p.removeSlug,
    confidence: p.confidence,
  };
}

// ── Sidebar ────────────────────────────────────────────────────────────────

/**
 * The durable route to an existing knowledge base.
 *
 * Until v4.17.0 it lived in the sidebar on every state, so an existing user
 * who first pressed "New domain" (which destroys the empty card) still had a
 * route to their real folder. v4.17.0 (owner A8, "pages show, Setup does"):
 * that durable route is Setup › Get started › Knowledge folder — the rail's
 * Setup entry, on every page and every state — and this page keeps ONE
 * route of its own, on the card that needs it: the first-run card and the
 * load-error card ("your configured folder cannot be read").
 */
function knowledgeFolderBtn(id, kind) {
  // v4.17.0: drawn by the kit, in the card that needs it (the first-run card's
  // primary, the load-error card's secondary). Until v4.17.0 this returned the
  // sidebar head's DESCRIPTOR, which the load-error card printed as
  // "[object Object]"; the sidebar no longer draws it (owner A8).
  return kitButton({ kind: kind || 'secondary', id: id || 'dm-kb-choose-btn', disabled: !!state.kbBusy,
    label: state.kbBusy ? 'Waiting for the folder picker…' : 'Use existing folder' });
}

/**
 * The outcome of the last switch, rendered wherever the user is looking.
 *
 * v3.6.0's finding 7 is the reason this is never silent: a refused action
 * that renders NOTHING reads as "my click didn't register", and the user
 * repeats it. Every non-cancel outcome — success, empty folder, refusal,
 * capability refusal, transport failure — reaches a visible surface.
 */
function renderKnowledgeNotice() {
  const n = state.kbNotice;
  if (!n) return '';
  const undo = n.undoPath
    ? '<div class="dm-kb-undo">' +
        '<button class="btn btn-secondary" id="dm-kb-undo-btn"' + (state.kbBusy ? ' disabled' : '') + '>' +
          'Go back to the previous folder' +
        '</button>' +
        '<code class="mono dm-kb-path">' + escapeHtml(n.undoPath) + '</code>' +
      '</div>'
    : '';
  return '<div class="dm-kb-notice">' +
    renderStatus({ state: n.state, title: n.title, detail: n.detail, support: n.support ? DETAIL_PREFIX + n.support : '' }) +
    (Array.isArray(n.warnings) && n.warnings.length
      ? renderStatus({ state: 'attention', title: 'Worth knowing about this folder', detail: n.warnings.join(' ') })
      : '') +
    undo +
    (n.typedPath ? renderTypedKnowledgePath() : '') +
  '</div>';
}

/**
 * v3.87.1 — the typed-path fallback, under a picker that could not open or
 * did not finish. Built only from parts this view already uses: the
 * lifecycle form's `.dm-lc-input`, a plain primary `.btn`, the renderDescription
 * line, and renderStatus for a refusal (a refusal is never behind a chevron).
 */
function renderTypedKnowledgePath() {
  const busy = state.kbBusy;
  return '<div class="dm-kb-typed">' +
    '<div class="dm-kb-typed-row">' +
      '<input class="dm-lc-input mono" id="dm-kb-typed-input" type="text" autocomplete="off" spellcheck="false"' +
        ' placeholder="Paste the folder\u2019s full path" aria-label="The knowledge folder\u2019s full path"' +
        ' value="' + escapeHtml(state.kbTypedValue || '') + '"' + (busy ? ' disabled' : '') + ' />' +
      '<button class="btn btn-primary" id="dm-kb-typed-btn"' + (busy ? ' disabled' : '') + '>Use this folder</button>' +
    '</div>' +
    renderDescription('File Explorer\u2019s address bar (or Finder\u2019s Get Info) shows a folder\u2019s full path \u2014 ' +
      'use the folder that contains your domains.') +
    (state.kbTypedError
      ? renderStatus({ state: 'danger', title: state.kbTypedErrorTitle || 'That folder cannot be used', detail: state.kbTypedError, support: errorDetailOf(state.kbTypedError) ? DETAIL_PREFIX + errorDetailOf(state.kbTypedError) : '' })
      : '') +
  '</div>';
}

/**
 * "We looked here." One line, and it is the most useful line on an empty
 * screen — it converts "my knowledge base is gone" into "wrong folder",
 * which is a problem a person can act on. Renders nothing when the config
 * read failed, because an invented path would be worse than none.
 */
function renderLookedInLine() {
  const p = state.kb && state.kb.domainsPath;
  if (!p) return '';
  return '<div class="dm-kb-lookedin">Looking in <code class="mono dm-kb-path">' +
    escapeHtml(p) + '</code></div>';
}

// Wired after every render that emits either control, for the same reason
// every other binder in this file is: setSidebar/setMain replace the DOM
// wholesale, so a listener attached last time is attached to a node that no
// longer exists.
function bindKnowledgeListeners() {
  // ── BOUND ONCE PER NODE (v3.64.1) — see bindStatCardListeners. This one is
  // guarded on the TARGETS rather than on a section, because its two buttons
  // live in DIFFERENT branches of renderMain (the knowledge notice, and the
  // empty card's own action row) and a single section selector would be right
  // in one branch and absent in the other.
  // The first-run card's and the load-error card's ONE route to a folder
  // elsewhere (v4.17.0: the sidebar no longer draws a second one).
  for (const id of ['dm-empty-kb-btn', 'dm-kb-choose-btn']) {
    const kb = document.getElementById(id);
    if (kb && !kb.__dmBound) {
      kb.__dmBound = true;
      kb.addEventListener('click', () => onChooseKnowledgeFolder(myMountToken).catch(reportAsyncActionFailure));
    }
  }
  const undo = document.getElementById('dm-kb-undo-btn');
  if (undo && !undo.__dmBound && state.kbNotice && state.kbNotice.undoPath) {
    undo.__dmBound = true;
    // The target is captured HERE, from the notice that produced this button,
    // rather than read out of state when the click lands. state.kbNotice is
    // replaced by every subsequent outcome, and an undo that resolves its own
    // destination late would send the user to whichever folder the LATEST
    // notice happens to name — the same stale-target class as the compile
    // card's captured conversation id.
    const target = state.kbNotice.undoPath;
    undo.addEventListener('click', () => onUndoKnowledgeFolder(target, myMountToken).catch(reportAsyncActionFailure));
  }
  // v3.87.1: the typed-path fallback. The value is read from the field when
  // the click lands — it is what the person typed, not a captured target.
  const typedBtn = document.getElementById('dm-kb-typed-btn');
  const typedInput = document.getElementById('dm-kb-typed-input');
  const submitTyped = () => onTypedKnowledgeFolder(typedInput ? typedInput.value : '', myMountToken)
    .catch(reportAsyncActionFailure);
  if (typedBtn && !typedBtn.__dmBound) {
    typedBtn.__dmBound = true;
    typedBtn.addEventListener('click', submitTyped);
  }
  if (typedInput && !typedInput.__dmBound) {
    typedInput.__dmBound = true;
    typedInput.addEventListener('keydown', (e) => { if (e && e.key === 'Enter') submitTyped(); });
    typedInput.addEventListener('input', () => { state.kbTypedValue = typedInput.value; });
  }
}

function renderSidebar(token) {
  if (!isCurrentMount(token)) return;
  // THE TITLE AND THE TWO ACTIONS, THROUGH THE KIT. The primary slot is
  // "create the kind of thing this list holds" and the secondary is the one
  // alternative route; see shared/sidebar.js's head for why those two slots
  // are the whole vocabulary and why there is no ⓘ option on a sidebar title.
  const newBtn = renderSidebarHead({
    title: 'Domains',
    // Fix round A (audit, gate #14; pictures y2/y4): a SECONDARY face — the
    // page beside it owns the view's one primary (as New project already is).
    primary: {
      label: 'New domain', id: 'dm-new-domain-btn', kind: 'secondary',
      className: 'dm-new-btn', iconHtml: icon('grid', 13),
    },
    // v4.17.0 (owner A8, SIMPLIFY #10): no "Use existing folder" here. The
    // knowledge folder is set up in Setup › Get started (and Settings ›
    // Knowledge folder); the first-run card below keeps its one route for the
    // person who opens a fresh install with a folder elsewhere.
  });

  // THE GROUP HEAD WITH NO GROUP UNDER IT. renderSidebarGroup refuses to
  // render an eyebrow over no rows — "a caption for an empty box reads as a
  // failure" — and it is right, but these three branches are not that case:
  // the eyebrow names the list that IS about to exist, above a loader, an
  // error or the sentence that says why it is empty. So the head is written
  // here, with the kit's own class rather than the inline
  // `style="margin-top:10px"` it carried through v3.64.2 (an inline style is
  // the one declaration no stylesheet and no [data-theme] block can reach).
  const groupHead = '<div class="cur-sb-group-head cur-eyebrow">KNOWLEDGE</div>';

  if (!state.loaded) {
    setSidebar(newBtn + gatedLoader(loadGate, 'Loading…', 'sidebar-hint'), token);
    bindSidebarButtons();
    return;
  }
  if (state.loadError) {
    setSidebar(
      // A RUNTIME ERROR, not a hint. `.sidebar-hint` renders a marketing
      // sentence in sync.js and rendered this failure too, separated only by
      // a colour modifier — one class, two meanings, which is the defect.
      //
      // THIS IS A SEMANTIC FIX, NOT A CONTRAST ONE, and the distinction is
      // measured rather than assumed: `.dm-error-text` won the cascade here,
      // so the old line rendered at --danger-text and measured 7.80 dark /
      // 5.41 light — it PASSED AA. What changes is that a failure is now a
      // STATE with its own shape (rail measured 5.41:1 against its box,
      // above the 3:1 non-text floor) rather than a hint wearing red, and
      // that the server's own message is the DETAIL, so the headline stays
      // constant and the cause is not glued onto the end of our sentence.
      // `.sidebar-hint` still carries the LOADING placeholder above, which is
      // loading-gate.js's role and deliberately not converted to a status.
      // (Its COLOUR is no longer --text-3: this comment used to record 4.27 /
      // 4.14, under AA, as an accepted gap. shell.css now paints both sidebar
      // empty-state roles --text-2 — 8.34 / 7.26 measured — for the reason
      // written at that rule. The semantic point above is unchanged; only the
      // colour claim was corrected, because it had stopped being true.)
      // Wrapped only to carry this view's spacing: text.css owns the type,
      // domains.css owns where it sits.
      newBtn +
      '<div class="dm-sidebar-status">' +
        renderStatus({ state: 'danger', title: 'Could not load domains', detail: state.loadError, support: errorDetailOf(state.loadError) ? DETAIL_PREFIX + errorDetailOf(state.loadError) : '' }) +
      '</div>',
      token
    );
    bindSidebarButtons();
    return;
  }
  if (state.domains.length === 0) {
    setSidebar(
      newBtn + groupHead +
      '<div class="sidebar-note">No domains yet. A domain is one compounding wiki — create your first one above.</div>',
      token
    );
    bindSidebarButtons();
    return;
  }

  // ONE clock for the whole list — see the identical line in views/ingest.js.
  // Reading Date.now() per row lets two rows painted together land on
  // different sides of midnight and disagree about what "today" is.
  const now = Date.now();
  const pro = isPro();
  const rows = state.domains.map((d, i) => {
    const readonly = state.readonlySet.has(d.slug);
    const active = d.slug === state.activeSlug;
    const scanningNow = active && state.healthLoading === true;
    // NIT fix: this used to always append the literal word " pages", so a
    // freshly-created domain with exactly one page read "1 pages" — Chat
    // gets this right everywhere else ("1 page in scope").
    const pagesText = sidebarFigure(d.pageCount);
    // ── THE STATUS-ROW ANATOMY, NOW THE KIT'S ────────────────────────────
    // name · key figure · freshness mark + clock glyph + relative age · last
    // event. Every slot is optional and the ORDER is fixed by the component,
    // which is the point: the Context rail had the same facts in a different
    // order with no clock at all, and a component that emits the glyph is one
    // a host cannot forget to pass (*"it has clocks showing when it was
    // changed; in Context we don't have that"*).
    //
    // The IDENTITY dot (`.dm-row-dot`, six palette colours) and the ATTENTION
    // dot (`.dm-row-attn`, open health issues) are untouched: three marks,
    // three separate facts, and folding any of them into the others would
    // make one dot answer questions it cannot. The identity COLOUR is the
    // KIT's now (v3.65.1) — `identitySlotClass` and shared/sidebar.css's
    // `.cur-sb-dot-N` — so this row, a Context project row, a Chat chip and
    // an Ingest destination row all take the same colour from the same place.
    //
    // THE SLOT IS THE DOMAIN'S OWN (v3.76.0), `identitySlot` on its stats
    // row, recorded in its folder (src/brain/domain-identity.js). It is NOT
    // `i`: a position moves when another domain is added or deleted, and a
    // colour that moved with it is the defect v3.76.0 removed.
    return renderSidebarRow({
      alias: 'dm',
      name: d.displayName || d.slug,
      dotClass: identitySlotClass(d.identitySlot),
      figure: pagesText,
      // Fix round A (gate #14): no ○ ring and no ◷ clock on the line — a
      // reader could not tell what they meant. The age is said in words; the
      // row's one state is its health mark at the right end (✓ / ◆ N / ○).
      markHtml: '',
      clock: false,
      age: formatDayAge(d.lastIngestDate, now),
      ageFallback: 'nothing written yet',
      // The absolute date, kept and REACHABLE — visually hidden rather than a
      // `title=`, which is hover-only and therefore invisible to keyboard and
      // touch. This file's hover-only ceiling in
      // scripts/test-next-title-affordances.js is ONE (the Flip button), and
      // this must not raise it.
      ageExact: d.lastIngestDate || '',
      // Phase 3: the last-event line and the health mark are Pro's (the page's
      // own status sentence and Health tab say the count in both modes).
      event: pro ? (domainLastEventText(d) || '') : '',
      active,
      data: { 'domain-slug': d.slug },
      // ── TWO BADGES WHOSE MEANING WAS HOVER-ONLY ───────────────────
      // `RO` was a <span title="Read-only Shared Brain mirror">, and the
      // attention badge was an EMPTY <span> whose entire content was its
      // tooltip — the purest form of the defect: a keyboard user reached
      // nothing, and on touch, where there is no hover, the issue count did
      // not exist.
      //
      // WHY NOT THE INFO-MARK BUTTON USED IN settings.js: both spans are
      // INSIDE the row's own `<button>`, and a <button> inside a <button> is
      // invalid HTML — the browser closes the outer one and the row stops
      // being a single control. So the meaning goes into the row button's own
      // ACCESSIBLE NAME instead, which is reachable precisely because that row
      // IS focusable. `.visually-hidden` is shell.css's existing clip-rect
      // utility; no stylesheet change.
      //
      // STATED RATHER THAN IMPLIED AWAY: this fixes keyboard and screen
      // reader, not sighted-touch, which still sees a glyph. For a sighted
      // user both facts are one tap away on the domain's own detail view —
      // the read-only mirror status box and the `Open issues N` readout —
      // so neither is information that exists nowhere else for them.
      //
      // THEY RIDE `badgesHtml`, which the kit names as TRUSTED: this is host
      // markup by construction, composed here from an escaped slug-free
      // literal and an integer.
      badgesHtml:
        (readonly
          ? '<span class="dm-row-mirror">RO</span>' +
            '<span class="visually-hidden">Read-only copy of a Shared Brain</span>'
          : '') +
        // "Your brain" (y1): the health mark ends the row in BOTH modes — ◆ N
        // or ✓ — drawn by Wiki health's own badge (its content is Health's).
        domainHealthBadgeHtml(state.healthSummary[d.slug], now, scanningNow,
          typeof snoozedUntilFor === 'function' && state.healthSummary[d.slug] ? snoozedUntilFor(d, state.healthSummary[d.slug].choices) : undefined),
    });
  }).join('');

  setSidebar(
    newBtn + renderSidebarGroup({ eyebrow: 'KNOWLEDGE', alias: 'dm', rowsHtml: rows })
      + yourBrainSidebarFootHtml(sidebarFootCtx()),
    token
  );

  bindSidebarButtons();
  bindSidebarFoot();
  document.querySelectorAll('.dm-row[data-domain-slug]').forEach((btn) => {
    btn.addEventListener('click', () => selectDomain(btn.dataset.domainSlug));
  });
}

// Both sidebar actions, in one place, because both are emitted by all four
// of renderSidebar's branches and a binder that covered only one of them
// would leave a live-looking button dead in three of them.
/** The sidebar foot's context (views/domain/sidebar-foot.js): none since
 *  v4.17.0 — the foot's one control is a Setup door (data-setup-door). */
function sidebarFootCtx() {
  return {};
}

// B-10 (integration, 2026-12-02): the foot of Your brain's sidebar shows
// whether a chat app reaches this brain; v4.17.0 (owner A8): its one control
// is a door into Setup › Connect your AI agent (the chat-app flow), handled
// by the one document listener (views/projects/door-wire.js).
// v4.11.2 (screen compare E11): the row's line is the state once the install
// status has been read (the same reading and rule as the drawer's state
// line); before it, the default line. ONE read per session (the catalogue is
// cached), and the line is patched in place when it lands.
// v4.11.2 fix round (audit L7): the line follows every new reading (a
// connect or a disconnect in the chat drawer re-reads), patched on the foot
// painted last; a FAILED first read is tried once more on the next paint.
const footState = { el: null, reads: 0, pending: false, failed: false, subscribed: false };
setYourBrainSidebarFoot({
  render: () => sidebarFootRowHtml(chatFootLine(cachedCatalogue(), { machineWord: 'computer' })),
  bind(el) {
    const b = el && el.querySelector ? el.querySelector('[data-yb-foot-open]') : null;
    if (!b) return;
    footState.el = el;
    const patch = (catalogue) => {
      const e = footState.el;
      const line = catalogue ? chatFootLine(catalogue, { machineWord: 'computer' }) : null;
      const l = line && e && e.isConnected && e.querySelector ? e.querySelector('[data-yb-foot-line]') : null;
      if (l) l.textContent = line;
    };
    if (!footState.subscribed) { footState.subscribed = true; onCatalogue(patch); }
    if (!cachedCatalogue() && !footState.pending && (footState.reads === 0 || (footState.failed && footState.reads < 2))) {
      footState.reads++; footState.pending = true; footState.failed = false;
      loadCatalogue().then((r) => {
        footState.pending = false;
        if (r && r.ok) patch(r.catalogue); else footState.failed = true;
      }).catch(() => { footState.pending = false; footState.failed = true; });
    }
  },
});
function bindSidebarFoot() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  bindYourBrainSidebarFoot(document.getElementById('sidebar'), sidebarFootCtx());
}

function bindSidebarButtons() {
  const btn = document.getElementById('dm-new-domain-btn');
  if (btn) btn.addEventListener('click', () => openLifecycle('create'));
}

// Entered synchronously by a click handler — reading myMountToken here is
// safe (see the doc comment on it above).
// WHAT IS RUNNING BELONGS TO ITS DOMAIN. `state.busyKey` always speaks for the domain on
// screen; another domain's running action waits here, and comes back with it. An action
// ending on a domain that is off screen clears its own entry and touches nothing else.
function parkHealthBusy(from, to) {
  const away = state.busyAway || (state.busyAway = {});
  if (state.busyKey && from) away[from] = state.busyKey;
  state.busyKey = away[to] || null;
  delete away[to];
  state.aiProgress = null;
}

function selectDomain(slug) {
  if (slug === state.activeSlug) return;
  if (typeof parkHealthBusy === 'function') parkHealthBusy(state.activeSlug, slug);
  state.activeSlug = slug;
  state.confirm = null;
  state.banner = null;
  // `typeof` guarded: suites lift this function into sandboxes without it.
  if (typeof resetHealthPressRule === 'function') resetHealthPressRule();
  state.lifecycleOutcome = null;
  state.expandedGroups = new Set();
  // A create/rename/delete form opened for the PREVIOUS domain must not
  // survive a domain switch. Rename and delete both carry a target slug, so
  // a form left standing across a switch is a destructive action pointing
  // at one domain while the whole screen around it describes another. (The
  // action functions independently target `lifecycle.slug` rather than
  // `state.activeSlug`, so even a form that somehow survived could not act
  // on the wrong domain — same two-layer shape as the semantic gate.)
  state.lifecycle = null;
  state.browse = null;
  // Same rule, same reason, for the project surface: a Delete form left
  // standing across a domain switch is a destructive action pointing at one
  // domain while the screen around it describes another. Both layers are
  // kept here too — the form carries its own `slug`, and the list is stamped
  // (see activeProjects()) — so neither depends on the other being
  // remembered.
  state.projectLc = null;
  state.projects = null;
  state.copied = null;
  state.projManage = null;
  // A detail panel (Shared Brain, Projects) belongs to the domain it opened on.
  state.detail = null;

  // ── AND THEN THIS DOMAIN'S OWN LAST-SEEN LISTS COME BACK ───────────────
  //
  // THE CLEARING ABOVE IS UNCONDITIONAL AND STAYS THAT WAY. What is restored
  // here is never the domain we are leaving — it is the slug we are arriving
  // at, read out of a cache keyed by that slug, and re-stamped with it. So
  // the property those two lines exist for ("the previous domain's list was
  // dropped before the ask, never rendered under the new heading") is
  // untouched: there is no arrangement of this code in which domain A's rows
  // can appear under domain B's name, and activeBrowse()/activeProjects()
  // still independently refuse a mismatched stamp at RENDER time.
  //
  // IT HAPPENS HERE, BEFORE THE render() BELOW, AND THAT IS THE WHOLE POINT.
  // Everything in this function runs in one synchronous task, so the browser
  // paints once, at the end of it. Seeding before that single paint is what
  // makes the 26 px collapsed card unobservable rather than merely brief —
  // it was measured on screen for ~60 ms per switch, a 521-559 px jump down
  // and back up.
  //
  // A MISS IS THE STATUS QUO. `state.cache[slug]` is absent on the first
  // visit to a domain in a session, and both fields simply stay null, which
  // is exactly what this function did before.
  const cached = state.cache ? state.cache[slug] : null;
  if (cached && cached.browse) {
    state.browse = {
      slug, loading: false, error: null,
      entries: cached.browse.entries, memory: cached.browse.memory,
      memoryTruncated: cached.browse.memoryTruncated, truncated: cached.browse.truncated,
      total: cached.browse.total,
      // The picture's record and the rows' figures came with the list.
      activity: cached.browse.activity || null, hasStats: cached.browse.hasStats === true,
      // The filter, the facet and the window are a statement about what the
      // user was doing on the LAST visit, not about the domain. They reset,
      // so a switch lands on the whole list the way it always has.
      filter: '', folder: 'all', window: cached.browse.window,
      // THE LENS DOES NOT RESET WITH THEM, and the difference is real: it is
      // a preference the user set and that survives a restart on disk, not a
      // position inside one visit's list. Resetting it here would make a
      // cached switch disagree with the cold one loadBrowse seeds from the
      // same record. INSTALL-WIDE since v3.64.1 — it says which KIND of
      // document this person reads a domain page for, which is not a fact
      // about any one domain.
      lens: (state.sectionPrefs && state.sectionPrefs.lens) || 'wiki',
    };
  }
  if (cached && cached.projects) {
    state.projects = {
      slug, loading: false, error: null,
      rows: cached.projects.rows, truncated: cached.projects.truncated,
      canWrite: cached.projects.canWrite, readonly: cached.projects.readonly,
      total: cached.projects.total,
    };
  }
  // The scan is DECLARED here rather than a moment later inside loadHealth,
  // for the reason loadDomainsList already records at its own copy of this
  // line: loadHealth runs synchronously up to its first await and would set
  // it anyway, so declaring it now folds two states into the single paint
  // this task produces instead of leaving an intermediate one in which the
  // health section has vanished entirely.
  state.healthLoading = true;
  render(myMountToken);
  loadHealth(slug, myMountToken).catch(reportAsyncActionFailure);
  loadProjects(slug, myMountToken).catch(reportAsyncActionFailure);
  // The page list loads WITH the domain (v3.49.0), for the same reason the
  // project list does and on the same terms: it is a readdir, it costs
  // nothing, and it is the one thing on this screen the user actually came
  // to see. Not awaited and not ordered against the two above — each paints
  // itself when it lands.
  loadBrowse(slug, myMountToken).catch(reportAsyncActionFailure);
  // The Files list (Pro) is read by the paint above when Files is the shown
  // tab (ensureFilesShown), so it is not asked for a second time here.
}

// ── Projects inside a domain (v3.48.0) ─────────────────────────────────────
//
// WHY THIS LIVES ON THE DOMAIN CARD AND NOT IN AGENT MEMORY. Creating,
// renaming and deleting a project is domain ADMINISTRATION — the same kind
// of act as creating a domain, and it belongs beside it. Agent memory is
// where you READ what the agents left; it edits the one thing that is yours
// (the standing brief) and nothing else.
//
// WHAT A PROJECT COSTS TO DELETE, stated because the button is right here:
// its standing brief, every work-stream handoff under it and every journal
// line. Those are frequently the only record of decisions that were never
// written down anywhere else. There is no in-app undo, but since v3.73.0 the
// folder is MOVED to The Curator's trash rather than erased, and the outcome
// says where. Delete still takes a TYPED confirmation, and the route
// enforces the same confirmation independently: a confirmation that lives
// only in a view is a confirmation every other client skips.

/**
 * The starting brief offered by "Create project", and by the brief editor
 * when there is nothing to edit yet.
 *
 * The four headings are the ones the store renders and every agent read
 * returns. The closing line is load-bearing rather than decorative: a real
 * brief carries whatever headings its owner wants (the maintainer's own has
 * "Roadmap" and "How I want you to work"), and nothing in the store rewrites
 * a brief into these four. Saying so here is what stops the template reading
 * as a schema.
 */
// ── "Read before you…" (v3.62.0) ───────────────────────────────
//
// Tier 0 can now be ROUTED: a foundation flagged `readFirst` is handed to
// every session, and everything else rides as an index the agent opens BY
// NAME. What the flag cannot express is WHICH document for WHICH KIND OF
// WORK — that is a sentence, not a boolean, and it belongs to the owner.
// This heading is where it goes, and the agent-instructions block tells an
// agent to consult it.
//
// THIS IS A SECOND COPY, and it is a knowingly imperfect one. The store has
// its own `briefTemplate(project)` (src/brain/working-state.js) used by the
// MCP path; this array is the one the create FORM seeds, and the two have
// never been byte-equal — the store's headings carry italic prompts and a
// `# <project>` title this form does not want, because the form's field is
// edited in a textarea next to a name the user has just typed. Folding them
// into one is a real piece of work and it is not this release's; what IS
// this release's is that the heading a new project needs in order to use the
// reading plan is present in BOTH, so an owner who starts from either sees
// the place to write the routing table down.
const PROJECT_BRIEF_TEMPLATE = [
  '## Brief',
  '',
  'What this project is, and what "done" looks like.',
  '',
  '## Read before you…',
  '',
  'Which foundation to open for which kind of work. Foundations marked',
  '"Always read" arrive with every session; name the rest here and an agent opens',
  'them by name.',
  '',
  '- …change how anything is built: architecture.md',
  '- …re-open a settled question: decisions.md',
  '',
  '## Firm decisions — do not re-litigate',
  '',
  '- ',
  '',
  '## Working model',
  '',
  'How the pieces fit together, in a paragraph.',
  '',
  '## Pointers to depth',
  '',
  '- ',
  '',
  '<!-- Add any headings you like — these five are a starting point, not a schema. -->',
  '',
].join('\n');

/** LAYER 2 of the project list's domain scoping. The ONLY reader of state.projects. */
function activeProjects() {
  const p = state.projects;
  if (!p || !state.activeSlug || p.slug !== state.activeSlug) return null;
  return p;
}

async function loadProjects(slug, token) {
  // ── STALE-WHILE-REVALIDATE, the same three states as loadBrowse ────────
  // `painted` = a filled, non-errored list for THIS slug is already on
  // screen, either because this module's state survived leaving the view or
  // because selectDomain seeded it from the session cache a moment ago. Then
  // nothing is blanked and nothing is rendered on the way in; the skeleton
  // rows below are for a genuinely cold first sight of a domain only.
  //
  // WRITTEN INLINE, deliberately, rather than through a shared helper. This
  // function is LIFTED and EXECUTED by scripts/test-next-domain-projects.js
  // inside a sandbox whose collaborators are a fixed hand-written list, so a
  // new free identifier here does not make that suite go red — it makes it
  // CRASH with a ReferenceError, which reads like a passing run in a summary
  // line. That is the v3.11.0 shape this repo has recorded twice. `state` is
  // supplied by every such sandbox, so reaching the cache through it is the
  // one spelling that stays executable in all of them.
  const painted = !!(state.projects && state.projects.slug === slug &&
                     !state.projects.loading && !state.projects.error);
  if (!painted) {
    state.projects = { slug, loading: true, error: null, rows: [], truncated: false, canWrite: false, readonly: false };
    render(token);
  }
  try {
    // fetchJSON THROWS on a non-2xx and returns the parsed body otherwise —
    // it is this file's one fetch shape and is not re-implemented here.
    const body = await fetchJSON('/api/memory/' + encodeURIComponent(slug) + '/projects');
    if (!isCurrentMount(token) || state.activeSlug !== slug) return;
    const next = {
      slug,
      loading: false,
      error: null,
      rows: Array.isArray(body && body.projects) ? body.projects : [],
      truncated: !!(body && body.truncated === true),
      // THE STORE'S COUNT, taken before the route's 200 cap (v3.72.1, F7).
      // It was dropped here, so projectCount() fell back to `rows.length`
      // and the PROJECTS tile read 200 on a domain with 240. A missing or
      // junk figure stays null, and projectCount() then falls back as before.
      total: (body && Number.isInteger(body.total) && body.total >= 0) ? body.total : null,
      // The SERVER says whether it can write, and the controls render from
      // that rather than from a version string: a capability is a fact about
      // the server that answered.
      canWrite: !!(body && body.canWrite === true),
      readonly: !!(body && body.readonly === true),
    };
    // The whole answer, serialised — not a digest of the fields someone
    // thought the renderer reads. See browseSignature for why.
    const sig = JSON.stringify([next.rows, next.truncated, next.canWrite, next.readonly, next.total]);
    const slot = (state.cache && (state.cache[slug] || (state.cache[slug] = {}))) || {};
    // An identical revalidation repaints nothing: setMain() rebuilds the
    // whole column, and a column that comes back identical is pure cost.
    if (painted && slot.projectsSig === sig) return;
    state.projects = next;
    slot.projects = {
      rows: next.rows, truncated: next.truncated, canWrite: next.canWrite, readonly: next.readonly,
      total: next.total,
    };
    slot.projectsSig = sig;
  } catch (err) {
    if (!isCurrentMount(token) || state.activeSlug !== slug) return;
    // A FAILED BACKGROUND RE-ASK NEVER REPLACES A GOOD LIST WITH AN ERROR.
    // The rows on screen came from a successful read of this same domain and
    // the user did not ask for the re-ask; blanking them would be strictly
    // worse than saying nothing.
    if (painted) return;
    state.projects = {
      slug, loading: false, rows: [], truncated: false, canWrite: false, readonly: false,
      error: plainError(err),
    };
  }
  render(token);
}

// ── Main column ────────────────────────────────────────────────────────────

/**
 * The list-view header, in ONE place.
 *
 * Four branches of renderMain used to concatenate `eyebrow(...) + '<h1 ...>'`
 * by hand, which is four hand-maintained copies of one header and four places
 * a paragraph could be appended under a title. One builder, four callers, and
 * DOMAIN_BLURB reaches the fold on every branch instead of only the empty one.
 */
function domainsHeader() {
  return renderViewHeader({ eyebrow: 'your brain', title: 'Domains', info: DOMAIN_BLURB, infoHtml: true });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE DOMAIN PAGE ON THE KIT (phase 3, CONTRACT-domain-v3, 2026-11-28)
// ═══════════════════════════════════════════════════════════════════════════
//
// One object page: header (kicker, name, ONE status sentence, Ask this domain,
// "···"), Pro's figure strip, a tab strip, then the tab panels. The words are
// decided in views/domain/model.js and drawn from the kit in
// views/domain/page.js; this block gathers this view's state into them.
//
// EVERY PANEL IS ALWAYS IN THE COLUMN, the selected one shown and the rest
// `hidden`. That keeps the column's SHAPE the same on every tab and in both
// modes, so patchMainAroundHosts never falls back to a full repaint on a tab
// switch or a Pro toggle, and the two hosted panels (Ingest's drop zone and
// running batch, Shared Brain's push and shown-once token) are never
// remounted by either. The Shared Brain host is mounted even when its tab is
// not drawn: it is how this page learns whether the domain is in one.

// v2 ("Your brain", B-1): Pages now opens first; the v1 key remembered Add
// for most installs (it was the first tab), so it is not carried over.
const DOMAIN_TAB_KEY = 'curator-domain-tab-v2';

function readDomainTab() {
  try {
    const v = localStorage.getItem(DOMAIN_TAB_KEY);
    return DOMAIN_TAB_IDS.includes(v) ? v : null;
  } catch { return null; }
}
function rememberDomainTab(id) {
  try { localStorage.setItem(DOMAIN_TAB_KEY, id); } catch { /* private window — the app forgets */ }
}

// v4.13.0 (N-8): this computer's snoozed needs (GET /api/needs/snooze), read
// once per mount. A Health-choices snooze shows on the domain header as the
// grey "· snoozed until ‹day›" line (domain/model.js healthMark) — decided by
// the ONE rule (shared/needs-snooze-rule.js) over the SAME item Home snoozed
// ({ key, count }: home/model.js snoozeItemOf), so a changed count is back.
let domainSnoozes = null;
async function loadDomainSnoozes(token) {
  try {
    const r = await fetch('/api/needs/snooze');
    const d = await r.json();
    domainSnoozes = r.ok && d && d.ok === true && Array.isArray(d.items) ? d.items : null;
  } catch { domainSnoozes = null; }
  if (domainSnoozes && domainSnoozes.length && isCurrentMount(token)) render(token);
}
/** The snooze's `until` when this domain's Health choices are snoozed now. */
function snoozedUntilFor(domain, n) {
  if (!Array.isArray(domainSnoozes) || !Number.isInteger(n) || n <= 0) return undefined;
  const item = { key: SNOOZE_RULE.healthChoicesKey(domain.slug), count: n };
  const entry = domainSnoozes.find((x) => x && x.key === item.key);
  return entry && SNOOZE_RULE.isSnoozed(item, entry, Date.now()) ? entry.until : undefined;
}

/** Health's "choices waiting" for the domain, and its free repairs. */
function healthCountFor(domain) {
  // YOUR BRAIN › HEALTH (B-5, F1; fix round A, audit M2): ONE count per domain
  // everywhere — the CHOICES that wait, the rows of Your choices ◆K. With this
  // domain's own report in hand it is that report's; otherwise the server's
  // summary keeps the same figure (health-summary.js `choices`, from the page's
  // own choiceRows). A summary with no choices count is "not checked", never
  // the issue total. `free` is said in neutral words, never as ◆.
  if (state.health && state.healthSlug === domain.slug && state.activeSlug === domain.slug && typeof choiceRows === 'function') {
    const readonly = !!(state.readonlySet && state.readonlySet.has(domain.slug));
    return { n: choiceRows(state.health, healthChoiceInputs(readonly)).length, free: freeRows(state.health).length, stale: false, choices: true };
  }
  const e = (state.healthSummary && state.healthSummary[domain.slug]) || domain.health || null;
  if (e && Number.isInteger(e.choices) && e.choices >= 0) {
    return { n: e.choices, free: Number.isInteger(e.free) && e.free > 0 ? e.free : 0, stale: e.stale === true, choices: true };
  }
  return { n: null, free: 0, stale: false };
}

/** Is the domain on screen part of a Shared Brain (as the panel reported)? */
function domainInShared(slug, readonly) {
  if (readonly) return true;
  const l = state.sharedLens;
  if (!l || state.sharedLensSlug !== slug || l.enabled !== true) return false;
  return (l.kind === 'contributing' && (l.contributingCount || 0) > 0)
    || (l.kind === 'mirror' && (l.mirrorCount || 0) > 0);
}

function domainPageItems(domain, readonly) {
  return domainTabItems({
    readonly,
    counts: {
      pages: typeof domain.pageCount === 'number' ? domain.pageCount : null,
      // Health's ◆ N: the "choices waiting" figure Wiki health owns
      // (healthCountFor); null or 0 draws no badge.
      choices: healthCountFor(domain).n,
      // Audit F4: snoozed on Home → the tab's count is grey, not ◆.
      choicesSnoozed: typeof snoozedUntilFor === 'function' && !!snoozedUntilFor(domain, healthCountFor(domain).n),
    },
  });
}

/** Whether the domain has no pages (B-1: Add opens first then). */
function domainIsEmpty(domain) {
  return typeof domain.pageCount === 'number' && domain.pageCount === 0;
}

/** The tab drawn now (B-1): the remembered one when drawn; Add for an empty
 *  domain; else Pages. */
function domainTabFor(items) {
  if (!state.tab) state.tab = readDomainTab();
  const d = (state.domains || []).find((x) => x.slug === state.activeSlug);
  return resolveDomainTab(items, state.tab, { empty: !!(d && domainIsEmpty(d)) }) || 'pages';
}

/** The detail panel shown now (B-3), or null. */
function domainDetailNow() {
  const d = state.detail;
  return d && d.slug === state.activeSlug && DETAIL_IDS.includes(d.id) ? d.id : null;
}

function domainMenuCfg(domain, readonly, items) {
  void items; void domain;
  const options = domainMenuOptions({ mirror: readonly });
  return {
    id: 'dm-more',
    triggerText: '···',
    ariaLabel: 'More actions for this domain',
    triggerClass: 'btn btn-secondary',
    actionValues: options.map((o) => o.value),
    options,
  };
}

// ── "GOES TO" (B-3) ──────────────────────────────────────────────────────
// The Shared Brains a domain goes to come from GET /api/sharedbrain/list —
// the install's connections and each one's LOCAL "pages to send" count (an
// mtime scan; no network, no LLM). Read once per mount and after the hosted
// panel reports a change; a failure, or Shared Brain off, draws no chips.

/** The connections this domain contributes to: [{ id, name, pending }]. */
function goesToBrains(slug) {
  const list = Array.isArray(state.sbList) ? state.sbList : [];
  return list.filter((c) => c && Array.isArray(c.local_domains) && c.local_domains.includes(slug))
    .map((c) => ({ id: String(c.id || ''), name: String(c.label || c.shared_brain_slug || 'Shared Brain'),
      pending: Number.isInteger(c.pending_pages) && c.pending_pages >= 0 ? c.pending_pages : null }));
}

/** A mirror's Shared Brain ({ id, name }), or null when no connection makes it. */
function goesFromBrain(slug) {
  const list = Array.isArray(state.sbList) ? state.sbList : [];
  const c = list.find((x) => x && typeof x.shared_brain_slug === 'string' && 'shared-' + x.shared_brain_slug === slug);
  return c ? { id: String(c.id || ''), name: String(c.label || c.shared_brain_slug) } : null;
}

/** Read the connection list (Goes to). `force` re-reads a list already held. */
async function loadSharedList(token, force) {
  if (state.sbList && !force) return;
  if (state.sbLoading) return;
  state.sbLoading = true;
  let next = null;
  try {
    const body = await fetchJSON('/api/sharedbrain/list');
    next = Array.isArray(body && body.connections) ? body.connections : [];
  } catch {
    next = [];   // Shared Brain off (the route refuses) or unreadable: no chips
  } finally {
    state.sbLoading = false;
  }
  if (!isCurrentMount(token)) return;
  const before = JSON.stringify(state.sbList);
  state.sbList = next;
  if (JSON.stringify(next) !== before) render(token, 'idle');
}

function domainHeaderHtml(domain, readonly, items, tab) {
  const counts = domain.pageCounts || { entities: 0, concepts: 0, summaries: 0, other: 0 };
  const pages = typeof domain.pageCount === 'number'
    ? domain.pageCount : (counts.entities + counts.concepts + counts.summaries + (counts.other || 0));
  const now = Date.now();
  return renderDomainHeader({
    pro: isPro(),
    title: domain.displayName || domain.slug,
    identityDot: identitySlotClass(domain.identitySlot),
    readonly,
    stateLine: domainStateLine({ pages, sources: counts.summaries, lastAdded: domain.lastIngestDate, mirror: readonly }, now),
    // `typeof`: suites lift renderMain with stubs; the snooze is v4.13.0's (N-8).
    health: ((hc) => healthMark({ ...hc, snoozedUntil: typeof snoozedUntilFor === 'function' ? snoozedUntilFor(domain, hc.n) : undefined }))(healthCountFor(domain)),
    goesTo: goesToModel({
      readonly,
      brains: goesToBrains(domain.slug),
      from: readonly ? goesFromBrain(domain.slug) : null,
      projects: projectCount(),
    }),
    menuHtml: renderListboxHtml(domainMenuCfg(domain, readonly, items)),
    items, tab, detail: domainDetailNow(),
  });
}

// ── PAGES ─────────────────────────────────────────────────────────────────

/** The rows the Pages tab lists in this mode, filtered and (Pro) sorted. */
function pagesRowsNow(b) {
  const pro = isPro();
  const lens = pro ? (b.lens === 'context' || b.lens === 'all' ? b.lens : 'wiki') : 'wiki';
  // The kind chip (B-2). 'files' (Pro's Domain files) lists no pages here.
  const type = b.folder && b.folder !== 'memory' && b.folder !== 'files' ? b.folder : 'all';
  const wiki = lens === 'context' ? [] : filterPages(b.entries, b.filter, type);
  const files = lens === 'wiki' ? [] : filterProjectFiles(b.memory || [], b.filter);
  if (!pro) {
    // Newest first when the first read carried each page's clock (it does:
    // the stats ride the list, Y-S5), else by title — one collator per sort.
    const now = Date.now();
    const sorted = sortPagesForList(wiki);
    return { lens, type, all: sorted, rows: sorted.map((e) => pageRowModel(e, now)) };
  }
  const now = Date.now();
  const rows = wiki.map((e) => proPageRow(e, now)).concat(files.map((r) => proProjectFileRow(r, now)));
  return { lens, type, all: rows, rows: sortRows(rows, PAGE_COLUMNS, state.pagesSort) };
}

/** The domain on screen's count of .md files outside the three page folders. */
function otherCountNow() {
  const d = (state.domains || []).find((x) => x.slug === state.activeSlug);
  return d && d.pageCounts && typeof d.pageCounts.other === 'number' ? d.pageCounts.other : 0;
}

function columnsCfg() {
  const hidden = new Set(state.pagesHidden || []);
  const cols = PAGE_COLUMNS.filter((c) => !c.fixed);
  return {
    id: 'dm-cols',
    triggerText: 'Columns',
    ariaLabel: 'Choose the table’s columns',
    triggerClass: 'btn btn-secondary btn-xs',
    actionValues: cols.map((c) => c.id),
    options: cols.map((c) => ({ value: c.id, label: c.label, detail: hidden.has(c.id) ? 'hidden' : 'shown', action: true })),
  };
}

function pagesPanelHtml(active) {
  const pro = isPro();
  const b = activeBrowse();
  if (!b || b.loading) return pagesPanel({ pro, state: 'loading', active });
  if (b.error) return pagesPanel({ pro, state: 'error', error: b.error, active });
  const r = pagesRowsNow(b);
  const win = browseWindow(b);
  const shown = r.rows.slice(0, win);
  const left = r.rows.length - shown.length;
  const now = Date.now();
  const d = (state.domains || []).find((x) => x.slug === state.activeSlug) || {};
  const pc = d.pageCounts || {};
  // The picture (B-2): what it holds, from the domain's own counts, and the
  // sources added per week, from the list payload's log.md activity.
  const buckets = weekBuckets(b.activity && Array.isArray(b.activity.ingestDays) ? b.activity.ingestDays : null, now);
  const bytes = pro && b.hasStats ? totalBytes(b.entries) : null;
  return pagesPanel({
    pro, state: 'ready', active,
    picture: {
      parts: holdsParts(pc),
      buckets,
      barsLine: sourcesLine(buckets, d.lastIngestDate, now),
      sizeLine: bytes === null ? null : fmtSize(bytes) + ' of pages',
    },
    counts: kindCounts(b.entries),
    kind: pro && b.folder === 'files' ? 'files' : r.type,
    files: pro && b.folder === 'files' ? domainFilesModel() : null,
    filter: b.filter, type: r.type, lens: r.lens,
    rows: shown,
    shownLine: showingLine(shown.length, r.rows.length),
    more: left > 0 ? fmtCount(Math.min(BROWSE_RENDER_CAP, left)) : null,
    truncated: !!b.truncated,
    otherLine: otherFilesLine(otherCountNow()),
    sortBy: pro ? state.pagesSort : null,
    hiddenColumns: state.pagesHidden || [],
    columnsMenuHtml: pro ? renderListboxHtml(columnsCfg()) : '',
    emptyWords: (b.entries || []).length === 0 && r.lens !== 'context'
      ? 'No pages yet. Add a source and its pages appear here.'
      : (r.lens === 'context' ? 'No project files match that search.' : 'No pages match that search.'),
  });
}

/** Pro's table needs each page's size, clock and links; Simple never asks. */
async function ensureBrowseStats(token) {
  const b = activeBrowse();
  if (!isPro() || !b || b.loading || b.error || b.hasStats || b.statsLoading || b.statsFailed) return;
  const slug = b.slug;
  b.statsLoading = true;
  try {
    const data = await fetchJSON('/api/wiki/' + encodeURIComponent(slug) + '/list?include=stats');
    if (!isCurrentMount(token)) return;
    const now = activeBrowse();
    if (!now || now.slug !== slug) return;
    const byPath = new Map((Array.isArray(data.entries) ? data.entries : []).map((e) => [e.path, e]));
    for (const e of now.entries) {
      const s = byPath.get(e.path);
      if (s) { e.bytes = s.bytes; e.changedAt = s.changedAt; e.linksIn = s.linksIn; e.linksOut = s.linksOut; }
    }
    now.hasStats = true;
    render(token, 'idle');
  } catch (err) {
    // The table says "—" for a figure it could not read; nothing else changes,
    // and it is not asked again for this list (no retry loop on every paint).
    void err;
    const now = activeBrowse();
    if (now && now.slug === slug) now.statsFailed = true;
  } finally {
    const now = activeBrowse();
    if (now && now.slug === slug) now.statsLoading = false;
  }
}

function openPageRow(id) {
  const s = String(id || '');
  const b = activeBrowse();
  if (!b) return;
  if (s.startsWith('page:')) {
    const path = s.slice(5);
    const e = (b.entries || []).find((x) => x.path === path);
    Promise.resolve().then(() => openWikiPageFromBrowse(path, e ? (e.title || e.slug) : path)).catch(reportAsyncActionFailure);
  } else if (s.startsWith('file:')) {
    const path = s.slice(5);
    const row = (b.memory || []).find((x) => x.path === path);
    if (row) Promise.resolve().then(() => openMemoryPageFromBrowse(row)).catch(reportAsyncActionFailure);
  }
}

// ── FILES (Pro) ───────────────────────────────────────────────────────────

function activeFiles() {
  const f = state.files;
  return f && f.slug === state.activeSlug ? f : null;
}

/**
 * Read the Files tab's list. `opts.paint === false` when the call comes from
 * inside a paint (ensureFilesShown): the loading state is drawn by that same
 * paint, so a second, nested paint is not asked for.
 */
async function loadFiles(slug, token, opts) {
  const entry = { slug, loading: true, error: null, listing: null };
  state.files = entry;
  if (!opts || opts.paint !== false) render(token);
  // A read that lands after its mount was left (the user went to Chat and
  // came back) drops its own entry rather than leave it "being read" for
  // ever: the next paint with Files shown reads the list again
  // (v4.4.0 re-audit, item 1: "Reading the files…" never recovered).
  const dropIfStale = () => {
    if (isCurrentMount(token)) return false;
    if (state.files === entry) state.files = null;
    return true;
  };
  try {
    const listing = await fetchJSON('/api/wiki/' + encodeURIComponent(slug) + '/files');
    if (dropIfStale()) return;
    const f = activeFiles();
    if (!f || f.slug !== slug) return;
    f.listing = listing;
    f.loading = false;
  } catch (err) {
    if (dropIfStale()) return;
    const f = activeFiles();
    if (!f || f.slug !== slug) return;
    f.loading = false;
    f.error = plainError(err);
  }
  render(token, 'idle');
}

/**
 * M1 (v4.4.0 audit): the Files list loads WHENEVER Files becomes the shown
 * tab, not only on a press — a cold boot with Files remembered, Pro turned on
 * with Files remembered, a domain switch, and the re-read after a write
 * (refreshDomainFigures drops the stale list). Called at the end of every
 * domain paint; a list already read (or being read) for this domain is left.
 */
function ensureFilesShown(token, tab) {
  // "Your brain" (B-2): the Files tab is Pages' Domain files chip (Pro).
  const b = activeBrowse();
  const shown = tab === 'pages' && !domainDetailNow() && !!(b && b.folder === 'files');
  if (!shown || !isPro() || !state.activeSlug || activeFiles()) return;
  loadFiles(state.activeSlug, token, { paint: false }).catch(reportAsyncActionFailure);
}

/**
 * A Columns pick: show or hide that column, remember it, repaint, and keep
 * the menu open for the next pick ON the row just chosen (minor 4: it closed
 * after each pick). Named, not inline, so scripts/test-domain-behaviour.js
 * drives it.
 */
function onColumnsPick(token, v) {
  const hidden = new Set(state.pagesHidden || []);
  if (hidden.has(v)) hidden.delete(v); else hidden.add(v);
  state.pagesHidden = [...hidden];
  try { localStorage.setItem('curator-domain-columns-v1', JSON.stringify(state.pagesHidden)); } catch { /* the app forgets */ }
  render(token);
  focusId('dm-cols');
  // Reopened after this click has finished bubbling, so the click cannot
  // count as one outside the new menu.
  setTimeout(() => reopenColumns(token, v), 0);
}

/**
 * Reopen Columns on row `v` — only while Pages is still the shown tab and
 * its trigger is VISIBLE: a trigger merely in the document may sit in a
 * hidden panel, and the menu (a <body> child) would then open over another
 * tab (v4.4.0 re-audit, item 4: a pick followed at once by a tab press).
 */
function reopenColumns(token, v) {
  if (!isCurrentMount(token) || !colsListbox || !isPro()) return false;
  if (domainTabFor(currentItemsForFocus()) !== 'pages') return false;
  const t = colsListbox.trigger;
  if (!t || t.isConnected === false) return false;
  if (typeof document !== 'undefined' && document.contains && !document.contains(t)) return false;
  if (typeof t.getClientRects === 'function' && t.getClientRects().length === 0) return false;
  if (typeof t.closest === 'function' && t.closest('[hidden]')) return false;
  colsListbox.open({ activeValue: v });
  return true;
}

/**
 * Files › Try again. The paint that says "Reading the files…" removes the
 * button that was pressed, so focus goes to the Files tab rather than to
 * <body> (v4.4.0 re-audit, item 3); a control the user moved to is left.
 */
function retryFiles(token) {
  if (!state.activeSlug) return;
  loadFiles(state.activeSlug, token).catch(reportAsyncActionFailure);
  focusOffBody(['[data-dm-act="files-retry"]']);
}

/** Pages › Domain files (Pro; was the Files tab, B-2): the list's model. The
 *  paint that shows it starts the read (ensureFilesShown). */
function domainFilesModel() {
  const f = activeFiles();
  if (!f || f.loading) return { state: 'loading' };
  if (f.error) return { state: 'error', error: f.error };
  const l = f.listing || {};
  const notes = ['Original files stay on the computer that added them; they are not backed up.'];
  if (l.rawTruncated || l.otherTruncated) notes.push('This list is incomplete: the folder holds more files than it shows.');
  return { state: 'ready', rows: fileRows(l, Date.now()), sortBy: state.filesSort, notes };
}

async function openFileRow(id) {
  const s = String(id || '');
  const i = s.indexOf(':');
  if (i < 0) return;
  const area = s.slice(0, i);
  const name = s.slice(i + 1);
  const mount = myMountToken;
  const slug = state.activeSlug;
  const title = area === 'raw' ? name : area === 'schema' ? name : 'wiki/' + name;
  const epoch = openReader({ slug: title, title, loading: true }, mount);
  try {
    const data = await fetchJSON('/api/wiki/' + encodeURIComponent(slug) + '/file?area=' + encodeURIComponent(area) + '&name=' + encodeURIComponent(name));
    if (!isCurrentMount(mount) || !isCurrentReader(epoch)) return;
    const text = typeof data.text === 'string' ? data.text : '';
    const md = /\.md$/i.test(name);
    openReader({
      slug: title, title, type: 'file',
      typeLabel: area === 'raw' ? 'original source' : area === 'schema' ? 'domain schema' : 'file',
      tags: [data.truncated ? 'truncated at the read cap' : null].filter(Boolean),
      readonly: true,
      readonlyNote: 'Read-only here.',
      bodyHtml: md ? renderMarkdown(text) : '<pre class="mono">' + escapeHtml(text) + '</pre>',
      backlinks: [],
      hideBacklinks: true,
    }, mount);
  } catch (err) {
    if (!isCurrentMount(mount) || !isCurrentReader(epoch)) return;
    openReader({ slug: title, title, error: plainError(err) }, mount);
  }
}

// ── PROJECTS ──────────────────────────────────────────────────────────────

/** One project's manage strip: today's copy, rename and delete controls. */
function projectManageHtml(r, canWrite) {
  const name = String(r.project == null ? '' : r.project);
  const markerInfo = explainerMark('dm-proj-marker-info', 'domains.marker-line');
  const agentInfo = explainerMark('dm-proj-agent-info', 'domains.agent-instructions');
  return '<button type="button" class="btn btn-secondary btn-xs" data-proj-marker="' + escapeHtml(name) + '">Copy marker line</button>' + markerInfo.btn
    + '<button type="button" class="btn btn-secondary btn-xs" data-proj-agent="' + escapeHtml(name) + '">Copy agent instructions</button>' + agentInfo.btn
    + (canWrite && !r.isDefaultProject
      ? '<button type="button" class="btn btn-secondary btn-xs" data-proj-rename="' + escapeHtml(name) + '">Rename</button>'
        + '<button type="button" class="btn btn-secondary btn-xs" data-proj-delete="' + escapeHtml(name) + '">Delete</button>'
      : '')
    + (r.isDefaultProject ? '<span class="dmp-more">The domain’s own project cannot be renamed or deleted.</span>' : '')
    + markerInfo.panel + agentInfo.panel;
}

function projectsPanelHtml(readonly, active) {
  const p = activeProjects();
  const canWrite = !!(p && p.canWrite) && !readonly;
  const notes = [];
  // Today's full sentences (v4.3.0 wording; the v4.4.0 audit, minor 2, found
  // the second half of each dropped).
  if (readonly) notes.push(MIRROR_PROJECTS_NOTE);
  else if (p && !p.loading && !p.error && !p.canWrite) notes.push(READONLY_SERVER_PROJECTS_NOTE);
  const now = Date.now();
  const rows = p && Array.isArray(p.rows) ? p.rows.map((r, i) => ({ ...projectRowModel(r, now), index: i })) : [];
  const open = rows.find((r) => r.title === state.projManage);
  const raw = open && p ? p.rows[open.index] : null;
  return projectsPanel({
    slug: state.activeSlug,
    state: !p || p.loading ? 'loading' : (p.error ? 'error' : 'ready'),
    error: p && p.error,
    rows,
    canWrite,
    manageFor: open ? open.title : null,
    manageHtml: raw ? projectManageHtml(raw, canWrite) : '',
    truncatedLine: p && p.truncated ? 'Showing the newest ' + fmtCount(rows.length) + '. Older projects are on disk and still readable by your agents.' : null,
    notes,
    formHtml: renderProjectLifecycleCard(),
    outcomeHtml: renderCopyOutcome(),
    active,
    backTo: tabLabelFor(domainTabFor(currentItemsForFocus())),
  });
}

/** A tab's label, for a detail panel's back line. */
function tabLabelFor(id) {
  return id === 'add' ? 'Add' : id === 'health' ? 'Health' : 'Pages';
}

// ── THE TAB SWITCH, THE MENU, THE WIRING ──────────────────────────────────

function focusId(id, opts) {
  if (typeof document === 'undefined' || !document.getElementById) return false;
  const el = document.getElementById(id);
  if (!el || typeof el.focus !== 'function') return false;
  try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  // A control focused off screen is brought into view (minor 1: "Turn on
  // Pro ›" focused a tab 193 px above the top of the pane).
  if (opts && opts.scroll && typeof el.scrollIntoView === 'function') {
    try { el.scrollIntoView({ block: 'nearest' }); } catch { /* old engines */ }
  }
  return true;
}

/**
 * FOCUS NEVER STAYS ON BODY AFTER A PRESS THAT REMOVED ITS CONTROL (v4.4.0
 * audit, minor 1: a successful Rename, a domain delete, New domain › Create,
 * a project Create, a project form's Cancel). Only when focus is lost — a
 * control the user (or the press) moved focus to is left alone — the first
 * of `selectors` on the page takes it (the outcome first), else the shown tab.
 */
function focusOffBody(selectors) {
  if (typeof document === 'undefined' || !document.querySelector) return false;
  const a = document.activeElement;
  if (a && a !== document.body && a.isConnected !== false) return false;
  for (const sel of selectors || []) {
    let el = null;
    try { el = document.querySelector('#view-root ' + sel); } catch { el = null; }
    if (el && typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch { el.focus(); }
      if (typeof el.scrollIntoView === 'function') { try { el.scrollIntoView({ block: 'nearest' }); } catch { /* old engines */ } }
      return true;
    }
  }
  return focusId(DOMAIN_TABS_ID + '-tab-' + (domainTabFor(currentItemsForFocus()) || 'pages'), { scroll: true });
}

/** Select a tab: remember it, fetch what it needs, paint, keep focus on it. */
function switchDomainTab(id, opts) {
  if (!DOMAIN_TAB_IDS.includes(id)) return;
  state.tab = id;
  // A tab press closes a detail panel (B-3): the strip is the way back too.
  state.detail = null;
  rememberDomainTab(id);
  closeAllListboxes();
  const token = myMountToken;
  // The Domain files list is read by the paint below (ensureFilesShown), as on
  // every paint that shows it — a press, a cold boot, the Pro switch.
  if (id === 'pages') ensureBrowseStats(token).catch(reportAsyncActionFailure);
  render(token);
  if (!opts || opts.focus !== false) focusId(DOMAIN_TABS_ID + '-tab-' + id);
}

/**
 * Show a DETAIL panel (B-3: Shared Brain, Projects) in place of the tab
 * panels. The panel is already in the column (hidden), so this paints only
 * the `hidden` flags; the hosted Shared Brain panel is never remounted.
 * Focus goes to the panel's back line, never body.
 */
function openDomainDetail(id, opts) {
  const slug = state.activeSlug;
  if (!slug || !DETAIL_IDS.includes(id)) return;
  state.detail = { slug, id };
  closeAllListboxes();
  render(myMountToken);
  if (!opts || opts.focus !== false) {
    const panel = typeof document !== 'undefined' && document.querySelector
      ? document.querySelector('[data-dm-backline="' + id + '"] [data-dm-act="detail-back"]') : null;
    if (panel && typeof panel.focus === 'function') { try { panel.focus({ preventScroll: true }); } catch { panel.focus(); } }
  }
}

/** The back line: close the detail panel, focus the tab it returns to. */
function closeDomainDetail() {
  state.detail = null;
  render(myMountToken);
  focusId(DOMAIN_TABS_ID + '-tab-' + (domainTabFor(currentItemsForFocus()) || 'pages'), { scroll: true });
}

/** Kept for a caller that still names the old door: a detail id opens its
 *  panel, a tab id selects the tab. */
function openDomainTab(id) {
  if (DETAIL_IDS.includes(id)) { openDomainDetail(id, { focus: false }); return; }
  switchDomainTab(id, { focus: false });
}

function onDomainMenu(value, domain) {
  if (value === 'rename') { openLifecycle('rename', domain); focusId('dm-lc-name'); return; }
  if (value === 'delete') { openLifecycle('delete', domain); return; }
  if (value === 'projects') { openDomainDetail('projects'); return; }
  if (value === 'shared') { goToTeamBrain(sharedBrainOfDomain(domain)); return; }
  // v4.17.0 (owner A8: one flow, two doors): New project opens Setup's New
  // project flow with this domain chosen — the one New project flow.
  if (value === 'project-new') {
    openSetupAt({ ...newProjectTarget(domain && domain.slug), from: 'dm-more' });
    return;
  }
  // Join / Start (integration, 2026-12-02): Team's brain's Start or join
  // drawer, opened on the door the item named. It turns Shared Brain on first
  // when it is off (teamFlow), as the old in-place wizard did.
  if (value === 'join-shared' || value === 'start-shared') {
    goToTeamBrain(null, { drawer: 'start-join', chosen: value === 'start-shared' ? 'start' : 'join', domain: (domain && domain.slug) || null });
    return;
  }
}


/** The one Shared Brain a domain goes to (or comes from), else null — the
 *  "···" › Shared Brain… item opens it, or the list when there are 0 or 2+. */
function sharedBrainOfDomain(domain) {
  const slug = domain && domain.slug;
  if (!slug) return null;
  if (state.readonlySet.has(slug)) { const f = goesFromBrain(slug); return f && f.id ? f.id : null; }
  const to = goesToBrains(slug);
  return to.length === 1 && to[0].id ? to[0].id : null;
}

/** A "Goes to" link (B-3): a Shared Brain opens its page in Team's brain; "N
 *  projects" goes to the Agents' brain place (Projects). */
function onGoesTo(kind, el) {
  if (kind === 'shared') {
    // Team's brain (integration, 2026-12-02): the chip's Shared Brain page;
    // with pages waiting, Send's priced confirm opens there (never skipped).
    const id = el && el.getAttribute ? el.getAttribute('data-dm-brain') || '' : '';
    const pending = el && el.getAttribute ? Number(el.getAttribute('data-dm-pending')) : NaN;
    goToTeamBrain(id || null, pending > 0 && !state.readonlySet.has(state.activeSlug) ? { confirm: 'push' } : undefined);
    return;
  }
  if (kind === 'projects') {
    const p = activeProjects();
    const first = p && Array.isArray(p.rows) && p.rows.length ? p.rows[0] : null;
    if (first && state.activeSlug) requestProject(state.activeSlug, String(first.project));
    shell.navigate('memory');
  }
}

/** The tab items for the domain on screen (for a focus decision outside a paint). */
function currentItemsForFocus() {
  const d = state.domains.find((x) => x.slug === state.activeSlug);
  return d ? domainPageItems(d, state.readonlySet.has(d.slug)) : [];
}

function wireOnce(el, key) {
  if (!el) return false;
  if (el[key]) return false;
  el[key] = true;
  return true;
}

function wireDomainPage(domain, readonly, token) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  const head = document.querySelector('.dmp-head');
  if (wireOnce(head, '__dmWired')) {
    wireTabs(head, (id) => switchDomainTab(id));
    const cfg = domainMenuCfg(domain, readonly, domainPageItems(domain, readonly));
    cfg.onChange = (v) => onDomainMenu(v, domain);
    mountListbox(cfg);
    // "Goes to" (B-3): delegated, so a repaint of the line keeps working.
    head.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-dm-goes]') : null;
      if (t) onGoesTo(t.getAttribute('data-dm-goes'), t);
    });
  }
  // A detail panel's back line (B-3). Each line is wired once; a line a paint
  // replaced is a new node and is wired again.
  for (const el of document.querySelectorAll('[data-dm-backline]')) {
    if (wireOnce(el, '__dmBackWired')) el.addEventListener('click', () => closeDomainDetail());
  }
  const pages = document.querySelector('[data-dm-panel="pages"]');
  if (wireOnce(pages, '__dmWired')) {
    // DELEGATED on the panel (it is wired once and outlives its contents: the
    // field is not in the panel while the list is still being read).
    pages.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || el.id !== 'dm-browse-filter') return;
      const b = activeBrowse();
      if (!b) return;
      b.filter = el.value;
      b.window = BROWSE_RENDER_CAP;
      render(token);
    });
    // The kind chips (B-2): All · People & things · Ideas · Sources, and Pro's
    // Domain files. The pressed chip keeps focus.
    pages.addEventListener('click', (e) => {
      const chip = e.target && e.target.closest ? e.target.closest('[data-kit-filter]') : null;
      if (!chip) return;
      const b = activeBrowse();
      if (!b) return;
      const id = chip.getAttribute('data-kit-filter');
      b.folder = id === 'files' && !isPro() ? 'all' : id;
      b.window = BROWSE_RENDER_CAP;
      render(token);
      const again = document.querySelector('[data-dm-panel="pages"] [data-kit-filter="' + id + '"]');
      if (again && typeof again.focus === 'function') again.focus();
    });
    wireSegmented(pages, (id, btn, group) => {
      const b = activeBrowse();
      if (!b) return;
      const which = group && group.getAttribute('data-kit-segmented');
      if (which === 'dm-lens') {
        b.lens = id;
        if (!state.sectionPrefs || typeof state.sectionPrefs !== 'object') state.sectionPrefs = {};
        state.sectionPrefs.lens = id;
        writeSectionPrefs();
      } else {
        b.folder = id;
      }
      b.window = BROWSE_RENDER_CAP;
      render(token);
      const again = document.querySelector('[data-kit-segmented="' + which + '"] [data-kit-seg="' + id + '"]');
      if (again && typeof again.focus === 'function') again.focus();
    });
    wireRows(pages, (id) => openPageRow(id));
    wireTable(pages, {
      onSort: (col, which) => {
        if (which === 'dm-files') {
          state.filesSort = nextSort(state.filesSort, col, FILE_COLUMNS);
        } else {
          state.pagesSort = nextSort(state.pagesSort, col, PAGE_COLUMNS);
        }
        render(token);
        const again = document.querySelector('[data-kit-table="' + (which || 'dm-pages') + '"] [data-kit-sort="' + col + '"]');
        if (again && typeof again.focus === 'function') again.focus();
      },
      // Pages › Domain files rows ("raw:", "schema:", "wiki:", "other:") open
      // the read-only file reader the Files tab used; pages open the page.
      onOpen: (id) => {
        if (/^(page|file):/.test(String(id || ''))) openPageRow(id);
        else openFileRow(id).catch(reportAsyncActionFailure);
      },
    });
    pages.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-dm-act]') : null;
      if (!t) return;
      const act = t.getAttribute('data-dm-act');
      if (act === 'files-retry' && state.activeSlug) { retryFiles(token); return; }
      if (act === 'pages-retry' && state.activeSlug) loadBrowse(state.activeSlug, token).catch(reportAsyncActionFailure);
      if (act === 'pages-more') {
        const b = activeBrowse();
        if (!b) return;
        const before = browseWindow(b);
        b.window = before + BROWSE_RENDER_CAP;
        render(token);
        // Focus stays on the button while there is more; else on the first new row.
        if (!focusId('dm-browse-more')) {
          const opens = document.querySelectorAll('[data-dm-panel="pages"] [data-kit-row-open]');
          const first = opens[before] || opens[opens.length - 1];
          if (first && typeof first.focus === 'function') first.focus();
        }
      }
    });
    const cols = columnsCfg();
    cols.onChange = (v) => onColumnsPick(token, v);
    const api = mountListbox(cols);
    if (api) colsListbox = api;
  }
  // (The Files tab's own wiring is gone: Domain files is a chip on Pages, B-2,
  // and its table and Try again are wired with the Pages panel above.)
  const projects = document.querySelector('[data-dm-panel="projects"]');
  if (projects && !projects.__dmWiredRows) {
    projects.__dmWiredRows = true;
    wireRows(projects, (id) => {
      const name = String(id || '').replace(/^project:/, '');
      if (!name || !state.activeSlug) return;
      requestProject(state.activeSlug, name);
      shell.navigate('memory');
    });
    projects.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-dm-act="project-manage"]') : null;
      if (!t) return;
      const name = t.getAttribute('data-dm-project');
      state.projManage = state.projManage === name ? null : name;
      render(token);
      const again = document.querySelector('[data-dm-act="project-manage"][data-dm-project="' + (window.CSS && CSS.escape ? CSS.escape(name) : name) + '"]');
      if (again && typeof again.focus === 'function') again.focus();
    });
  }
  const quiet = document.querySelector('.dmp-quiet');
  if (wireOnce(quiet, '__dmWired')) {
    quiet.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-dm-act="pro-on"]') : null;
      if (!t) return;
      setPro(true);
      // The line leaves with Pro on; focus goes to the shown tab, in view,
      // never body.
      focusId(DOMAIN_TABS_ID + '-tab-' + (domainTabFor(currentItemsForFocus()) || 'pages'), { scroll: true });
    });
  }
}

function renderMain(token) {
  if (!isCurrentMount(token)) return;
  if (!state.loaded) {
    // Chrome (eyebrow + title) is known before the fetch and paints
    // immediately, so the column never blanks; only the BODY waits, and
    // only shows a loader if the gate fires.
    setMain(domainsHeader() + gatedLoader(loadGate, 'Loading…'), token);
    return;
  }
  if (state.loadError) {
    setMain(
      domainsHeader() +
      renderKnowledgeNotice() +
      emptyCard({
        title: 'Could not load domains',
        // The path is part of the diagnosis, not decoration: this branch is
        // reached by EACCES, ENOTDIR and an unmounted volume, and every one
        // of those is a statement about a specific folder.
        body: escapeHtml(state.loadError) + errorDetailHtml(state.loadError) + renderLookedInLine(),
        actionHtml: knowledgeFolderBtn(),
      }),
      token
    );
    bindKnowledgeListeners();
    return;
  }
  if (state.domains.length === 0) {
    setMain(
      domainsHeader() +
      renderKnowledgeNotice() +
      renderLifecycleCard() +
      // v3.73.0: deleting the LAST domain lands here, and this branch used to
      // drop state.banner — so the one outcome that names where the deleted
      // domain went, and how to restore it, was never shown.
      (state.banner ? renderBanner() : '') +
      (state.lifecycleOutcome ? renderBanner(state.lifecycleOutcome) : '') +
      emptyCard({
        title: 'No domains here yet',
        // ── WHY THE EXISTING USER IS ADDRESSED FIRST ──────────────────────
        // The two readers of this screen are a brand-new user and a
        // long-time user whose wiki is in another folder, and NOTHING on
        // this screen can tell them apart — the read layer returns the same
        // empty list for a fresh install, an unmounted drive and someone's
        // Pictures folder (measured; see the section header above). So the
        // choice is made on the COST OF BEING WRONG, and it is wildly
        // asymmetric: the new user who reads one extra sentence loses a few
        // seconds, while the existing user who does not see this sentence
        // concludes that years of work are gone. That is the failure this
        // release exists to close, so it is the one the copy is aimed at.
        //
        // Both routes are present and neither is hidden behind a
        // disclosure. "Use existing folder" takes the card's primary
        // styling; "New domain" keeps a primary-styled button of its own in
        // the sidebar, three inches away and visible in this exact state, so
        // the create path is not demoted anywhere on the screen — it simply
        // stops being the only thing the eye lands on.
        body:
          '<div class="dm-empty-lines">' +
            '<div>Already have a knowledge folder? If you have used The Curator before — on this computer, ' +
            'another computer, or a backed-up folder — point it at that folder and every domain, page and ' +
            'link comes back exactly as it was. Nothing is copied, moved or converted.</div>' +
            '<div>Starting fresh? Press New domain: name it, pick a starting schema, and it is ready to ' +
            'add sources into. Nothing is written until you confirm.</div>' +
          '</div>' + renderLookedInLine(),
        actionHtml:
          '<div class="dm-empty-actions">' +
            knowledgeFolderBtn('dm-empty-kb-btn', 'primary') +
          '</div>',
      }),
      token
    );
    bindKnowledgeListeners();
    bindLifecycleListeners();
    return;
  }

  const domain = state.domains.find((d) => d.slug === state.activeSlug);
  if (!domain) { setMain(domainsHeader(), token); return; }

  const readonly = state.readonlySet.has(domain.slug);
  const pro = isPro();
  const items = domainPageItems(domain, readonly);
  const tab = domainTabFor(items);
  // B-3: a DETAIL panel (Shared Brain, Projects) shows in place of the tabs.
  const detail = domainDetailNow();
  const on = (id) => !detail && tab === id;
  // Wiki health, hosted unchanged: its section keeps its own markup, morph and
  // press rule; only its opening tag gains the tab-panel marker.
  const healthHtml = (typeof renderReviewPanel === 'function' && !readonly && reviewDesk.isOpen())
    ? renderReviewPanel() : renderHealthPanel(domain, readonly);
  const html =
    renderKnowledgeNotice() +
    domainHeaderHtml(domain, readonly, items, tab) +
    // UNFOLDED, ALWAYS, in both modes: a data-loss notice about this domain.
    (readonly ? notice({ tone: 'attention', title: 'Edits here are not kept', line: MIRROR_WARNING }) : '') +
    renderLifecycleCard() +
    (state.lifecycleOutcome ? renderBanner(state.lifecycleOutcome) : '') +
    // The page's own outcomes (Health's included) sit above the tabs, so no
    // tab can hide one.
    (state.banner ? renderBanner() : '') +
    // ADD — Ingest, hosted unchanged. The id is the one the column patch and
    // mountHostedSections recognise the host by; it never moves.
    (readonly ? '' :
      '<section class="dm-fold dm-sources" id="dm-sources-fold"' + panelAttrs('add', on('add')) + '>' +
        tabLede('add') +
        '<div class="dm-fold-body"><div class="dm-host" id="dm-sources-host"></div></div>' +
      '</section>') +
    pagesPanelHtml(on('pages')) +
    (healthHtml
      ? asPanel(healthHtml, 'health', on('health'))
      : '<section class="dmp-panel"' + panelAttrs('health', on('health')) + '><p class="dmp-wait" aria-busy="true">Checking this wiki…</p></section>') +
    // PROJECTS and SHARED BRAIN are DETAIL panels since "Your brain" (B-3):
    // always in the column, shown only when opened from "Goes to" or "···".
    projectsPanelHtml(readonly, detail === 'projects') +
    // Always a child (hidden in Pro), so the column keeps its shape.
    (pro ? '<div class="dmp-quiet" hidden></div>' : moreInProLine(false));

  setMain(html, token);
  const askBtn = document.getElementById('dm-ask-btn');
  if (askBtn && !askBtn.__dmBound) {
    askBtn.__dmBound = true;
    askBtn.addEventListener('click', () => goToChatScoped(domain.slug));
  }
  wireDomainPage(domain, readonly, token);
  // Pro's Pages table: the figures ride the first list read (Y-S5); this
  // asks again only for a list from an older server that sent none.
  if (pro) ensureBrowseStats(token).catch(reportAsyncActionFailure);
  ensureFilesShown(token, tab);
  // "Goes to" (B-3): the install's Shared Brain connections, once per mount.
  if (!state.sbList) loadSharedList(token).catch(reportAsyncActionFailure);
  bindLifecycleListeners();
  bindProjectListeners();
  bindKnowledgeListeners();
  bindHealthListeners(domain, readonly);
}


// ── WHAT THE TWO COPY CONTROLS ACTUALLY DO (v3.71.1) ─────────────────────
//
// Each copy control carries its own ⓘ, and both now render the shared
// explainers `domains.marker-line` and `domains.agent-instructions`
// (shared/explainers.js). The FILE NAMES an agent loads (CLAUDE.md,
// AGENTS.md, GEMINI.md, Cursor rules) are no longer quoted here: they live in
// the user guide's "Making sure your agent actually does it", and the
// post-copy banner (shared/agent-instructions.js COPY_SUCCESS_BANNER) still
// names them at the moment they are needed. The section ⓘ above is
// `domains.projects`, which no longer repeats the two buttons' text.

// ── The Projects sub-section ───────────────────────────────────────────────



/**
 * The whole sub-section: caption, rows, and the create control.
 *
 * AN INSET GROUPED LIST (`.cur-group`), not a stack of cards. shell.css's own
 * block says why: a rounded card whose rows are separated by a hairline inset
 * to the label's x-offset is a macOS settings group, and a gap between
 * bordered cards is a web form. These rows belong to each other.
 *
 * EVERY STATE RENDERS SOMETHING. Loading, failed, empty and read-only each
 * say what they are, because a section that vanishes when it has nothing to
 * show is indistinguishable from a section that failed.
 */
/**
 * The confirmation (or the refusal) for whichever of the two copy buttons was
 * pressed last. Pure apart from reading `state`, and lifted out of this
 * file by the suite, which drives it rather than scanning it.
 *
 * THE REFUSAL PATH PRINTS WHAT DID NOT REACH THE CLIPBOARD, in both cases.
 * `navigator.clipboard` is unavailable on a non-secure origin and can be
 * refused outright, and a button that silently did nothing is the worst
 * possible outcome for a user who is about to go and paste. The marker is one
 * line, so it fits in the status text; the agent block is a paragraph, so it
 * gets a selectable mono block underneath instead of being crammed into a
 * sentence.
 */
function renderCopyOutcome() {
  const c = state.copied;
  if (!c) return '';
  const agent = c.kind === 'agent';
  // A SUCCESS IS A TOAST NOW (v3.67.2), raised by copyForProject itself and
  // gone on its own; nothing records one any more, and an `ok` record from
  // anywhere else paints nothing rather than a permanent second copy of it.
  if (c.ok) return '';
  return renderStatus({
    state: 'attention',
    title: 'Could not copy',
    detail: agent
      ? 'Your browser refused clipboard access. Select the block below and copy it by hand.'
      : 'Your browser refused clipboard access. The line is ' + c.text + '.',
  }) + (agent
    ? '<pre class="dm-proj-copy-fallback">' + escapeHtml(c.text) + '</pre>'
    : '');
}


/**
 * Create / rename / delete / brief, in the SAME card shape as the domain
 * lifecycle above it — deliberately, not incidentally. Two forms doing the
 * same job in two visual languages on one screen is how a user learns that
 * one of them is more dangerous than it is.
 *
 * DELETE TAKES A TYPED CONFIRMATION, and since v3.73.0 so does domain
 * delete. The old asymmetry — "a domain quotes a page count the user can
 * weigh" — was the reasoning that let one click delete the maintainer's
 * largest domain on 2026-09-25: a count is information, not a brake. The
 * route enforces the same typed confirmation, and both deletes now MOVE the
 * folder to The Curator's trash rather than erasing it.
 */
function renderProjectLifecycleCard() {
  const f = state.projectLc;
  if (!f) return '';
  const busy = !!f.busy;

  const messages =
    (f.refusal
      ? '<div class="dm-lc-refusal">' + icon('alertCircle', 14) +
        '<span><strong>Not done — the server refused this.</strong> ' + escapeHtml(f.refusal) + errorDetailHtml(f.refusal) + '</span></div>'
      : '') +
    (f.error ? '<div class="dm-lc-error">' + icon('alertCircle', 14) + '<span>' + escapeHtml(f.error) + errorDetailHtml(f.error) + '</span></div>' : '');

  if (f.mode === 'delete' && f.teamRole) {
    // v4.19.0: the server found a live Team project (409 `team-live`): Leave or Stop comes first, in Setup. One door, no typed word.
    return '<div class="dm-lc-card dm-lc-danger" data-dm-team="1">' +
      '<div class="dm-lc-title">Delete project “' + escapeHtml(f.project) + '”?</div>' +
      teamBeforeDeleteHtml(f.slug, f.project, f.teamRole) +
      '<div class="dm-lc-actions">' + kitButton({ kind: 'quiet', label: 'Cancel', id: 'dm-proj-cancel' }) + '</div></div>';
  }
  if (f.mode === 'delete') {
    return (
      '<div class="dm-lc-card dm-lc-danger">' +
        '<div class="dm-lc-title">Delete project “' + escapeHtml(f.project) + '”?</div>' +
        '<div class="dm-lc-body">This removes the brief, every Handoff under it, and ' +
          'every Save history line — the handoffs your agents left for each other. Those are often the only record ' +
          'of decisions nobody wrote down anywhere else. The wiki in this domain is NOT touched. ' +
          'The project’s folder is moved to The Curator’s trash, not erased, and can be restored by ' +
          'moving it back. With Backup on, your next backup still removes it from GitHub.' +
        '</div>' +
        '<label class="dm-lc-label" for="dm-proj-confirm">Type <span class="mono">' + escapeHtml(f.project) +
          '</span> to confirm</label>' +
        '<input class="dm-lc-input mono" id="dm-proj-confirm" type="text" autocomplete="off" value="' +
          escapeHtml(f.confirmText || '') + '"' + (busy ? ' disabled' : '') + ' />' +
        messages +
        '<div class="dm-lc-actions">' +
          '<button class="btn btn-danger-solid" id="dm-proj-submit"' +
            (busy || f.confirmText !== f.project ? ' disabled' : '') + '>' +
            (busy ? 'Deleting…' : 'Delete project') + '</button>' +
          '<button class="btn btn-ghost" id="dm-proj-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
        '</div>' +
      '</div>'
    );
  }

  if (f.mode === 'rename') {
    return (
      '<div class="dm-lc-card">' +
        '<div class="dm-lc-title">Rename project “' + escapeHtml(f.project) + '”</div>' +
        '<div class="dm-lc-body">The folder moves with the name, and everything in it comes along. ' +
          'Anything that names the old project — a <span class="mono">.curator-project</span> marker in a ' +
          'repository, or a saved prompt — has to be updated by hand.</div>' +
        '<label class="dm-lc-label" for="dm-proj-name">New name</label>' +
        '<input class="dm-lc-input mono" id="dm-proj-name" type="text" value="' + escapeHtml(f.name) + '"' +
          (busy ? ' disabled' : '') + ' />' +
        messages +
        '<div class="dm-lc-actions">' +
          '<button class="btn btn-primary" id="dm-proj-submit"' + (busy ? ' disabled' : '') + '>' +
            (busy ? 'Renaming…' : 'Rename') + '</button>' +
          '<button class="btn btn-ghost" id="dm-proj-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
        '</div>' +
      '</div>'
    );
  }

  if (f.mode === 'created') return renderProjectCreated(f);

  // ── ONE LEDE, AT MOST THIRTEEN WORDS, AND THE REST BEHIND THE ⓘ (P2-2) ──
  // It was three sentences between the title and the first field: where the
  // folder goes, which characters are legal, and how the brief's save
  // semantics work. Two of those are MECHANISM and one is a CONDITION, and the
  // design system's §3 rule splits them — an eyebrow names the block, a lede
  // is optional and carries an instruction or a condition the reader needs
  // BEFORE acting, and a definition or a mechanism goes behind the mark.
  // "Saving replaces the whole document" is deliberately NOT moved: it
  // qualifies the control it sits above, which is the one place it earns its
  // line (the same refusal `renderBriefEditor` records).
  const cardInfo = explainerMark('dm-proj-new-info', 'domains.new-project');
  return (
    '<div class="dm-lc-card">' +
      '<div class="dm-lc-title dm-proj-new-head">' +
        '<span>New project</span>' + cardInfo.btn +
      '</div>' +
      renderDescription('Use a lowercase name. The brief and the documents can wait.') +
      cardInfo.panel +
      '<label class="dm-lc-label" for="dm-proj-name">Name</label>' +
      '<input class="dm-lc-input mono" id="dm-proj-name" type="text" placeholder="e.g. lumina" value="' +
        escapeHtml(f.name) + '"' + (busy ? ' disabled' : '') + ' />' +
      // "Saving replaces the whole document" is ON THE FORM, not in the ⓘ: it
      // qualifies the control it sits above (v3.71.1 — it had drifted into
      // the old create-card ⓘ prose only).
      '<label class="dm-lc-label" for="dm-proj-brief">The brief <span class="dm-lc-optional">' +
        '(optional — you can write it later; saving replaces the whole document)</span></label>' +
      '<textarea class="dm-lc-textarea mono" id="dm-proj-brief" rows="14"' + (busy ? ' disabled' : '') + '>' +
        escapeHtml(f.brief || '') + '</textarea>' +
      // ── WHERE THE PROJECT'S CANONICAL DOCUMENTS COME FROM (v3.61.0) ─────
      //
      // BELOW THE BRIEF, and the order is the argument: the brief is what YOU
      // tell an agent, the foundations are what the PROJECT tells it. Reading
      // top to bottom is then the same order a session start reads in, which
      // is the order the Project context page already puts its blocks in.
      //
      // The sentence above the chooser is an INSTRUCTION at eight visible
      // words. What a canonical document IS, that the answer cannot be
      // changed afterwards, and that a plain folder with no version control in
      // it works perfectly well as a mirror source are all DEFINITION or
      // MECHANISM, so they are behind the ⓘ beside it — the design system's
      // §3 rule, and the reason this label carries a mark rather than a
      // second paragraph.
      foundationsField(f, busy) +
      messages +
      // ── WHAT THE PRIMARY WILL WRITE, IN ONE LINE (P2-5) ─────────────────
      // Derived from the chosen arm, ABOVE the action row, rather than folded
      // into the button's own label. A label that changes width as the form is
      // answered moves the control the person is aiming at — and a consequence
      // is a reading, not a name.
      '<div class="tx-note">' + icon('alertCircle', 13) + '<span>' +
        escapeHtml(createConsequence(f)) + '</span></div>' +
      '<div class="dm-lc-actions">' +
        '<button class="btn btn-primary" id="dm-proj-submit"' + (busy ? ' disabled' : '') + '>' +
          (busy ? 'Creating…' : 'Create project') + '</button>' +
        '<button class="btn btn-ghost" id="dm-proj-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
      '</div>' +
    '</div>'
  );
}

/**
 * PHASE 2 — THE OUTCOME, IN THE SLOT THE FORM WAS IN.
 *
 * ── WHY IT IS NOT A BANNER, AND WHY THE OTHER TWO ACTIONS STILL ARE ─────
 * Rename and delete produce a FACT and nothing to do about it, which is what a
 * view-level banner is for. A create produces a fact AND two pieces of work
 * that happen somewhere else: a marker line to save in a repository, and an
 * instructions block to paste into the file the harness loads. Those controls
 * belong beside the outcome, and a banner cannot hold controls.
 *
 * ── NO PRIMARY, DELIBERATELY ────────────────────────────────────────────
 * Nothing on this panel commits anything: two copies, one navigation, one
 * dismissal. Inventing a primary would be the tier-1 slot used dishonestly —
 * the taxonomy's rule is that the primary is *the one action that completes
 * the step in front of the user*, and the step is complete.
 *
 * ── THE TWO COPY CONTROLS ARE THE ROW'S OWN ─────────────────────────────
 * Same `data-proj-marker` / `data-proj-agent` hooks the project rows carry, so
 * `bindProjectListeners` binds them with no new handler, `copyForProject`
 * composes with no new text, and the two ⓘ panels are the same two constants.
 * A second implementation of "copy the marker line" is exactly the
 * template-per-surface defect this release keeps refusing.
 *
 * ── AND A TIER-0 FAILURE IS A SECOND FACT, NOT A SUFFIX ─────────────────
 * The route answers `ok: true` with `foundationsError` when the project and
 * its brief were written and the documents were not. Two facts, so two boxes:
 * a success and an attention, both unfolded (v3.16.1).
 */
function renderProjectCreated(f) {
  const name = String(f.project == null ? '' : f.project);
  const outcome = renderStatus({
    state: 'success',
    title: 'Created ' + name,
    detail: f.outcomeDetail || 'The project and its brief are saved.',
  });
  const refused = f.outcomeRefusal
    ? renderStatus({
      state: 'attention',
      title: 'No documents were set up',
      detail: f.outcomeRefusal,
    })
    : '';
  // Rendered through the SAME component the Agent-memory block uses, so a
  // refusal reads identically wherever it lands, and unfolded, beside the
  // outcome: the path the person typed and the store's own reason for not
  // copying it belong next to the count that does not include it.
  const notCopied = renderRefusedList(f.outcomeRefused);
  return (
    '<div class="dm-lc-card">' +
      outcome +
      refused +
      notCopied +
      // v4.3.0 fix round (e2e M6): ONE connect flow. This card used to hand
      // out two pastes of its own; it now opens the Projects page's flow,
      // which sets the agent up where it can and shows exactly what to paste
      // otherwise — the marker line and the instructions among its steps.
      '<div class="dm-lc-title">Connect your agent</div>' +
      renderDescription('Sets your agent up where it can; otherwise shows exactly what to paste.') +
      // NO PRIMARY: nothing here commits anything (two navigations, one
      // dismissal) — the v3.62.0 rule this card has always kept.
      '<div class="dm-lc-actions">' +
        '<button class="btn btn-secondary btn-xs" id="dm-proj-connect">Connect an agent harness</button>' +
        '<button class="btn btn-ghost btn-xs" id="dm-proj-open-memory">' +
          'Open in Projects</button>' +
        '<button class="btn btn-ghost btn-xs" id="dm-proj-cancel">Done</button>' +
      '</div>' +
    '</div>'
  );
}

// The create card's ⓘ is the `domains.new-project` explainer (v3.71.1). The
// old text's third paragraph — "a project is all mirrored or all kept here,
// never a mix" — has been false since per-document sources (v3.69.0) and is
// gone with it. "Saving replaces the whole brief" stays VISIBLE, on the form.

/**
 * WHAT WAS WRITTEN, IN ONE SENTENCE — from the SERVER'S answer (P1-10).
 *
 * ── WHY NOT `chooserOutcomeWords` ───────────────────────────────────────
 * That function composes a BANNER SUFFIX — a ` · `-joined clause list that
 * appends to "Created project “x”" — and phase 2's box already carries the
 * name in its title, so the suffix would render as a headless fragment
 * ("· 4 skeletons seeded"). Same source, different shape.
 *
 * ── AND WHY NOT THE REQUEST ─────────────────────────────────────────────
 * A create that asked for four skeletons and got three is a fact the owner
 * needs. Everything here is read off `body`; the only thing taken from this
 * side is the import count, because each import is a SEPARATE PUT this view
 * made itself and the create response cannot know about them.
 *
 * ── THE SENTENCE NAMES THE OWNER FIRST (P1-12) ──────────────────────────
 * "Fill them here, or ask an agent to" — a person can start a project with no
 * agent and no repository, so the arm that presumes one is the second one.
 */
function createdOutcomeDetail(body, imported) {
  const b = body && typeof body === 'object' ? body : {};
  const said = [];
  const seeded = Array.isArray(b.seeded) ? b.seeded.length : 0;
  if (seeded) {
    said.push(seeded + ' skeleton document' + (seeded === 1 ? '' : 's')
      + ' seeded. Fill them here, or ask an agent to.');
  }
  const ref = b.refresh && typeof b.refresh === 'object' ? b.refresh : null;
  const copied = ref
    ? (Array.isArray(ref.added) ? ref.added.length : 0)
      + (Array.isArray(ref.refreshed) ? ref.refreshed.length : 0)
    : 0;
  if (copied) {
    said.push(copied + ' document' + (copied === 1 ? '' : 's')
      + ' copied from that folder, byte for byte.');
  }
  const got = Array.isArray(imported) ? imported.length : 0;
  if (got) said.push(got + ' file' + (got === 1 ? '' : 's') + ' you chose was saved.');
  if (!said.length) return 'The project and its brief are saved.';
  return said.join(' ');
}

/**
 * THE CONSEQUENCE OF PRESSING CREATE, IN ONE LINE (P2-5).
 *
 * Read off the chosen arm, and it counts what the request will ASK FOR — the
 * skeletons, the ticked files, the imports — never what came back, because
 * nothing has come back yet. What came BACK is `chooserOutcomeWords`, which
 * reads the server's answer, and the two are deliberately different functions:
 * a sentence built from the request and printed as an outcome is how a create
 * that asked for four and got three reports four.
 *
 * Pure over the form record, so the suite drives it rather than scanning for
 * it.
 */
function createConsequence(f) {
  const c = f && f.foundations;
  if (!c || c.ownership === 'later') return 'Creates the project. You can add documents any time.';
  if (c.ownership === 'curator') {
    const imports = Array.isArray(c.imports) ? c.imports.filter((i) => i && !i.error).length : 0;
    const seeds = c.seed === false ? 0 : SKELETON_SLUGS.length;
    if (!seeds && !imports) return 'Creates the project with no documents yet.';
    const parts = [];
    if (seeds) parts.push('writes ' + seeds + ' skeleton document' + (seeds === 1 ? '' : 's'));
    if (imports) parts.push('saves ' + imports + ' file' + (imports === 1 ? '' : 's') + ' you chose');
    return 'Creates the project and ' + parts.join(' and ') + '.';
  }
  const files = pickedFiles(c).length;
  if (!files) return 'Creates the project. Nothing is copied until you choose files.';
  return 'Creates the project and copies ' + files + ' document' + (files === 1 ? '' : 's')
    + ' from that folder.';
}

// ── THE THREE-LAYER LEGEND ──────────────────────────────────────────────
// The OVERVIEW's ⓘ is the `domains.overview` explainer (v3.71.1): its table
// names Knowledge · Memory · Documents, exactly Context's three step titles,
// so the panel that explains the three layers and the page that shows them
// say the same three words.

// ── THE ⓘ BESIDE THE DOCUMENTS FIELD ─────────────────────────────────────
// The `domains.new-project-documents` explainer (v3.71.1). It lives as long
// as this chooser does; when the form drops the chooser, the entry goes too.

/**
 * THE DOCUMENTS FIELD ON THE CREATE FORM — a label, a mark, and the chooser.
 *
 * Pure apart from the form record, and lifted by the suite rather than scanned:
 * the assertions that matter here are that the choice reaches the request body
 * and that the ⓘ carries the definition, and a scan of source cannot tell the
 * difference between a mark that opens something and a mark that opens nothing.
 */
function foundationsField(f, busy) {
  const choice = f.foundations;
  if (!choice) return '';
  const info = explainerMark('dm-proj-fnd-info', 'domains.new-project-documents');
  return (
    '<div class="dm-lc-label dm-proj-fnd-head">' +
      '<span>Foundations</span>' + info.btn +
    '</div>' +
    info.panel +
    // ── THE FIELD'S OWN STACK, SO THE RHYTHM IS ONE RULE (v3.61.1) ────────
    // The same 0px gaps the Agent-memory host had, from the same cause: a
    // `<p>` in a form body carries no bottom margin and a `.tx-note` carries
    // no bottom margin either, so the description touched the note and the
    // note touched the option cards. One flex column with one gap, for the
    // reason design-system §2 gives the Settings block — and a wrapper class
    // rather than `.tx-note + .fnd-init`, because shared/text.css owns the
    // `tx-` prefix outright and this stylesheet may not declare a rule on one.
    '<div class="dm-proj-fnd-stack">' +
    renderDescription('Where this project keeps the foundations agents always read.') +
    // v3.71.1: the "Set once — never both" note is GONE. It was false since
    // per-document sources (v3.69.0): a project can hold documents written
    // here, copied, and mirrored from folders and GitHub, in any mix.
    renderFoundationsChooser({ id: 'dm-proj-fnd', choice, busy: !!busy }) +
    '</div>'
  );
}

/**
 * How many projects this domain holds — the fifth overview figure.
 *
 * TAKEN FROM THE LIST THAT IS ALREADY ON SCREEN, never from a second fetch.
 * The Projects section below renders `activeProjects()`, so deriving the count
 * from anything else would put two answers to one question on one card, free
 * to disagree — which is the shape this view has already paid for twice
 * (`activeBrowse`/`activeProjects` both exist precisely to stop a list
 * rendering under the wrong domain).
 *
 * `total` IS THE STORE'S COUNT, taken before its own cap, and `rows.length`
 * would report a CAP as a measurement on a domain with more than
 * MAX_PROJECTS_PER_DOMAIN projects — the same mistake `distinctScopeCount`
 * exists to stop one layer down.
 *
 * A FACT AND ITS ABSENCE STAY APART. While the list is loading, or if it
 * failed, this returns `null` and the card renders an em dash — never `0`,
 * which is a real and different answer ("this domain has no projects").
 */
function projectCount() {
  const p = activeProjects();
  if (!p || p.loading || p.error) return null;
  if (typeof p.total === 'number' && Number.isFinite(p.total)) return p.total;
  return Array.isArray(p.rows) ? p.rows.length : null;
}


// ── Wiki browse panel ──────────────────────────────────────────────────────
//
// /next had no way to see what is IN a domain — the only route to a page was
// clicking a citation in Chat, so a page nothing had cited was unreachable.
// Shipping's Wiki tab lists every page; this is that capability, inside the
// domain where the design puts it.
//
// Backed by GET /api/wiki/:domain/list (readdir only; no file bodies), which
// returns { entries: [{slug, folder, path, title}], truncated }. The whole
// list is fetched once and filtered IN MEMORY — ~3,300 entries is ~300 KB in
// one call, versus a request per keystroke.
//
// ACCEPTED TRADE-OFF, stated so nobody "fixes" it: `title` is derived from
// the SLUG, not from the page's frontmatter, because a real title needs the
// file body — the 14 MB whole-domain read this endpoint exists to avoid. A
// page whose frontmatter title differs shows a slightly-off label in this
// list and its correct title the instant it is opened.

// How many rows are painted at ONE TIME, and the size of each further step.
//
// ── THE DEAD END THIS REPLACES ─────────────────────────────────────────
// The note under the list used to read "Showing the first 150 of 3,421
// matches — narrow the filter to see the rest", and there was no other way
// to see the rest: a user who did not know what to type could not reach page
// 151 of his own wiki at all. The cap is still here, because painting 3,300
// rows costs more than it tells anyone — but it is now a WINDOW that a
// footer row extends, not a wall.
const BROWSE_RENDER_CAP = 150;

// LAYER 2 for the browse list, same shape as activeSemanticScan(): a list
// fetched for domain A must never render under domain B, even if the
// clearing in selectDomain() were ever removed.
function activeBrowse() {
  const b = state.browse;
  if (!b) return null;
  if (b.slug !== state.activeSlug) return null;
  return b;
}



/** How many rows are painted right now. Never below one step, never a NaN. */
function browseWindow(b) {
  const w = Number(b && b.window);
  return Number.isFinite(w) && w >= BROWSE_RENDER_CAP ? w : BROWSE_RENDER_CAP;
}

/**
 * The page list's per-domain signature, for the revalidation compare.
 *
 * A FULL STRUCTURAL SERIALISATION, not a hand-picked digest of "the fields
 * that matter". A digest is a second, silently-drifting statement about which
 * fields the renderer reads, and this repo's recorded failure shape is exactly
 * that: a check that stopped reaching the thing it protects. JSON.stringify
 * cannot miss a field the renderer uses, so a revalidation that returns
 * anything different at all repaints.
 *
 * MEASURED before choosing it, on the real 3,445-entry `articles` payload in
 * the browser (see the release notes for the figure): the cost is a small
 * fraction of one frame, and it is paid ONCE per revalidation in exchange for
 * not rebuilding the entire main column — which is the far larger bill, and
 * the one the user actually sees.
 */
function browseSignature(entries, memory, truncated, memoryTruncated) {
  return JSON.stringify([entries, memory, !!truncated, !!memoryTruncated]);
}

async function loadBrowse(slug, token) {
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;

  // ── STALE-WHILE-REVALIDATE: is there anything to blank? ────────────────
  //
  // `painted` means a filled, non-errored list for THIS EXACT SLUG is already
  // in `state.browse` — which happens in two ways, and both are the reported
  // defect:
  //
  //   RE-ENTRY   this module's `state` deliberately survives leaving the
  //              view, so returning to Domains finds the list already there.
  //              The old code discarded it and re-fetched the same bytes,
  //              and because that fetch ran AFTER `await loadHealth` it did
  //              so 834 ms in — long after the screen had settled, which is
  //              what made the blink so visible.
  //   A SWITCH   selectDomain has already seeded this slug's cached list, in
  //              the same synchronous task, so the collapsed card never
  //              reaches a frame.
  //
  // When it is painted we take no gate, blank nothing, and render nothing on
  // the way in: the revalidation below is invisible unless it finds a
  // difference. Only a COLD first sight of a domain shows a placeholder, and
  // even that one reserves the outgoing card's height (renderBrowsePanel).
  const painted = !!(state.browse && state.browse.slug === slug &&
                     !state.browse.loading && !state.browse.error);
  // THE GATE IS BEGUN ONLY IF WE BLANKED. `begin()`/`settle()` are counted,
  // so settling a gate we never began decrements somebody else's outstanding
  // load and hides a loader that is legitimately up — the very hazard the
  // captured-gate comment above exists for.
  const began = !painted;
  let repaint = false;

  if (!painted) {
    state.browse = {
      slug, loading: true, error: null, entries: [], memory: [], memoryTruncated: false,
      truncated: false, total: 0, filter: '', folder: 'all', window: BROWSE_RENDER_CAP,
      // THE LENS IS REMEMBERED INSTALL-WIDE (v3.64.1; it was per domain in
      // v3.64.0 — see SECTION_PREFS_KEY for the defect that changed). Read
      // inline rather than through a helper, for this file's standing reason:
      // this function is lifted into a suite sandbox and executed there.
      lens: (state.sectionPrefs && state.sectionPrefs.lens) || 'wiki',
    };
    if (gate) gate.begin();
    render(token);
  }
  try {
    // `include=memory` is opt-in ON THE SERVER (see src/routes/wiki.js) and
    // this is the caller that wants it: the memory facet needs the list, and
    // its COUNT has to be right on the very first paint or the facet would
    // read "Memory 0" until something else happened to refresh it.
    // "Your brain" (2026-12-02): the per-page figures (`stats`: links, the
    // clock, a Source's original file) and the sources-added record
    // (`activity`) ride the SAME read — the Pages rows and picture need them in
    // both modes, and Pro's table no longer pays a second full read (Y-S5).
    const data = await fetchJSON('/api/wiki/' + encodeURIComponent(slug) + '/list?include=memory,stats,activity');
    if (!isCurrentMount(token)) return;
    const b = state.browse;
    if (!b || b.slug !== slug) return; // domain switched mid-fetch
    const entries = Array.isArray(data.entries) ? data.entries : [];
    // AN OLDER SERVER ANSWERS WITHOUT IT. A browser tab can be running this
    // shell against a server that predates the flag (the same case the
    // deprecated memory alias exists for), and the honest degradation is an
    // empty facet, never a thrown render.
    const memory = Array.isArray(data.memory) ? data.memory : [];
    const activity = data.activity && typeof data.activity === 'object' ? data.activity : null;
    const sig = browseSignature(entries, memory, data.truncated, data.memoryTruncated) + JSON.stringify(activity);
    // NULL-SAFE, like loadProjects's copy: a state object without a `cache`
    // gets a throwaway slot rather than a TypeError. Every sandbox in the tree
    // supplies `state` as a bare object, and a crash there reads like a pass
    // in a summary line.
    const slot = (state.cache && (state.cache[slug] || (state.cache[slug] = {}))) || {};

    // ── AN IDENTICAL ANSWER COSTS NOTHING ───────────────────────────────
    // A revalidation that finds the same list must not repaint: setMain()
    // replaces the whole main column, which destroys focus, resets the
    // scroll position of a 3,445-row list and re-runs every binder — for a
    // screen that would come back pixel-identical. The signature is the
    // whole response, so "same" here means genuinely same.
    if (painted && slot.browseSig === sig) { slot.at = Date.now(); return; }

    b.entries = entries;
    // The figures belong to the list they were read for: a server that sent
    // them (every entry carries `linksIn`) needs no second read.
    b.hasStats = entries.length > 0 && entries.every((e) => e && typeof e.linksIn === 'number');
    b.activity = activity;
    b.memory = memory;
    b.memoryTruncated = !!data.memoryTruncated;
    b.truncated = !!data.truncated;
    b.total = b.entries.length;
    b.loading = false;
    // The window is a statement about a match set. A revalidation that
    // CHANGED the list has changed the match set, so it resets — carrying
    // 600 across would make "Showing 600 of 12" expressible, which is the
    // same reasoning the filter and facet handlers already apply.
    if (painted) b.window = BROWSE_RENDER_CAP;
    repaint = true;

    slot.browse = {
      entries, memory, memoryTruncated: b.memoryTruncated, truncated: b.truncated, total: b.total,
      activity, hasStats: b.hasStats,
      // The WINDOW travels with the cached list rather than being re-derived
      // at the seed site: selectDomain must not name BROWSE_RENDER_CAP, which
      // is this view's constant and not part of what a switch knows about.
      window: BROWSE_RENDER_CAP,
    };
    slot.browseSig = sig;
    slot.at = Date.now();

    // A COLD fill lands after the shell's arrival fade has already ended, so
    // it fades itself in ONCE rather than appearing. A revalidation that
    // replaced the list does not: the block is already on screen, and fading
    // an update is how a repaint reads as a flicker.
    if (!painted) state.reveal = { key: slug + ':browse', used: false };
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const b = state.browse;
    if (!b || b.slug !== slug) return;
    // A FAILED REVALIDATION NEVER DESTROYS A GOOD LIST. The pages on screen
    // came from a successful read of this same domain; replacing them with
    // an error card because a background re-ask timed out would be strictly
    // worse than saying nothing, and the user did not ask for the re-ask.
    if (painted) return;
    b.loading = false;
    b.error = plainError(err);
    repaint = true;
  } finally {
    // MUST be a finally: the two `b.slug !== slug` early returns above
    // (domain switched mid-fetch) would otherwise skip settle and leave
    // the gate pending forever — a loader that appears at 200 ms and never
    // leaves, which is worse than the flash this whole change removes.
    //
    // ONLY IF WE BEGAN IT. See `began` above: settling a gate this call
    // never began is what decrements another in-flight load's counter.
    if (began) settleGate(gate, () => render(token));
    else if (repaint) render(token);
  }
}

// The eyebrow every branch of this panel renders.
//
// IT WAS `PAGES · THE WIKI` UNTIL v3.64.0, and the second half is gone
// because it stopped being true. v3.49.0 added "· THE WIKI" for a good
// reason — the stat cards directly above carry their own `PAGES` eyebrow
// over a COUNT, so a bare `PAGES` read as a second heading for the same
// number, and "wiki" was the word the reporting user could not find
// anywhere on the screen. This list now holds the domain's CONTEXT
// documents as well (briefs, handoffs and, this release, foundations), so
// an eyebrow promising the wiki would name one of its three lenses. What
// distinguishes the count from the index is now the LENS ROW directly under
// this eyebrow, which says in three words what the list can show.
// ── THE FIVE SECTIONS ARE NUMBERED (v3.64.1) ──────────────────────────────
//
// THE COMPLAINT, and the measurement behind it. The maintainer's words were
// that the domain page's sections "are not distinguishable". They were not:
// this column named its regions SIX different ways — a bare eyebrow
// (PROJECTS, WIKI HEALTH), a SECOND eyebrow class for the same role (PAGES),
// an eyebrow in a flex head row (OVERVIEW), two fold summaries (INGEST,
// SHARED BRAIN) and a card title bar (the health card) — and every one of
// them was the quietest rung in the type standard, 11px/500. The Context view
// next door reads as a sequence because its steps are numbered and titled at
// 16px/600. Nothing here was broken; there was simply no hierarchy to see.
//
// So the five SECTIONS take a numeral and the block-title face — ① INGEST
// ② PAGES ③ PROJECTS IN THIS DOMAIN ④ SHARED BRAIN ⑤ WIKI HEALTH — and
// OVERVIEW stays unnumbered above them, because it is a reading ABOUT the
// screen rather than a step in it (the same argument the Context view's own
// three-cell strip makes for sitting outside its numbering).
//
// IT IS NOT `renderBlock`, AND THAT IS A CONSTRAINT RATHER THAN A CHOICE.
// The shared numbered-block component lives in shared/block.js and the
// Context view composes all three of its steps through it. Three suites lift
// `renderMain` out of this file by brace-matching and EXECUTE it against
// fixed stub lists, so naming a new import inside it is a ReferenceError —
// a suite that CRASHES rather than one that fails — and two of the three
// belong to other packages. The classes below are this file's own and MATCH
// the component visually (domains.css copies its sizes and colours); moving
// the domain page onto the component itself, with the stub lists edited in
// the same commit, is v3.65.0's.
//
// THE TITLE ELEMENT KEPT ITS CLASSES. `.cur-group-title.dm-section-eyebrow`
// is pinned BY NAME in three suites, two of which are not this package's, so
// the numeral and the larger face are added AROUND it rather than by
// replacing it. `.dm-recent-eyebrow` survives on PAGES for the same reason —
// scripts/test-next-domain-pages.js asserts a CSS rule by that selector — but
// it stops being a second TREATMENT: one rule, `.dm-section-hd
// .dm-section-eyebrow`, now paints every section title.
// THE NUMERAL IS WRITTEN OUT AT EVERY SITE, and a helper was tried and
// REMOVED: `renderMain`, `healthSection` and `renderProjectsPanel` are each
// lifted by brace-matching and executed by at least one suite, so a shared
// `sectionNum()` would be an undefined identifier in all of them. Five
// literals that cannot crash beat one function that can. Each is
// `aria-hidden`, because a numeral is an ordering cue and not a name — a
// screen reader reads "INGEST", not "1 INGEST", which is the same call
// shared/block.js makes about its own.
// G3 (v3.71.0, COPY.md §3): the only numbered domain section with no ⓘ —
// what a page IS, and the Wiki · Context · All lens above it, were
// unexplained. `PAGES_INFO` is computed once, like `BROWSE_EYEBROW` itself,
// and its panel is appended as BROWSE_EYEBROW's own sibling at every one of
// its three call sites (loading, error, loaded) so the mark and its panel
// always travel together.






// Opens a page in the shell reader.
//
// The body is rendered as RICH MARKDOWN through next/shared/markdown.js —
// the same single renderer views/chat.js uses for chat answers and for its
// own citation reader. This view previously showed the page's escaped
// Markdown SOURCE in a <pre>, because the renderer only existed inside
// views/chat.js and copying an escape-first security guard into a second
// file is the "two hand-maintained copies of a guard" shape that produced
// the v3.2.0 CRITICAL. Lifting the renderer into next/shared/ removed the
// dilemma rather than picking a side of it.
//
// `page.body` is UNTRUSTED. It is LLM-authored, hand-editable in Obsidian,
// and delivered over Personal Sync and Shared Brain mirrors from other
// machines and other people — so it is handed to renderMarkdown(), which
// escapes the whole string before inserting any tag, and never to innerHTML
// directly. `page.body` also excludes the YAML frontmatter (wiki-read.js's
// parseFrontmatter strips it), so rendering it as Markdown cannot resurrect
// the v3.5.1 "frontmatter rendered as body prose" defect.
async function openWikiPageFromBrowse(path, titleHint) {
  const mount = myMountToken;
  const slug = state.activeSlug;
  const epoch = openReader({ slug: path, title: titleHint || path, loading: true }, mount);
  try {
    const page = await fetchJSON('/api/wiki/' + encodeURIComponent(slug) + '/page?path=' + encodeURIComponent(path));
    if (!isCurrentMount(mount)) return;
    if (!isCurrentReader(epoch)) return; // Esc / scrim / ✕ closed it while we fetched
    const tags = Array.isArray(page.frontmatter && page.frontmatter.tags) ? page.frontmatter.tags : [];
    const plainTags = tags.map((t) => String(t).replace(/^"+|"+$/g, '')).filter((t) => !/^type\//.test(t));
    openReader({
      slug: page.path || path,
      title: page.title || titleHint || path,
      // The one fact the shell reader cannot derive for itself. It drives
      // the RAW-source bar (app.js, "Reader RAW-source bar") — which
      // original document this summary was built from, and whether it is
      // still on this machine. `slug` here is the DOMAIN slug (this view's
      // state.activeSlug), captured before the await; `path` is the page.
      domain: slug,
      type: page.folder,
      typeLabel: page.type,
      tags: plainTags,
      readonly: !!page.readonly,
      bodyHtml: renderMarkdown(page.body || ''),
      backlinks: Array.isArray(page.backlinks)
        ? page.backlinks.map((bl) => ({ path: bl.path, title: bl.title || bl.slug, type: bl.folder }))
        : [],
      onBacklinkClick: (bp, bt) => openWikiPageFromBrowse(bp, bt),
    }, mount);
  } catch (err) {
    if (!isCurrentMount(mount)) return;
    if (!isCurrentReader(epoch)) return;
    openReader({ slug: path, title: titleHint || path, error: plainError(err) }, mount);
  }
}

/**
 * Opens a MEMORY page in the shell reader.
 *
 * ── WHY NOT GET /api/wiki/:domain/page, WHICH THE ROW ABOVE USES ─────────
 * MEASURED, not assumed — scripts/test-wiki-list-memory.js §6 drives the real
 * route against three real `state/` paths. It answers **400**, with the words
 * `"state/project.md" must be inside entities/, concepts/, or summaries/`:
 * `getWikiPage` gates on a FOLDER ALLOW-LIST before it even reaches
 * `resolveInsideWiki`, and `state/` is `wiki/`'s SIBLING, not its child. Both
 * refusals are deliberate and load-bearing (the containment half is the v3.2.0
 * CRITICAL's fix), so the answer is to use the route that owns memory rather
 * than to widen the one that owns the wiki.
 *
 * GET /api/memory/:domain/:project is that route. It already reads, byte-caps
 * and SANITISES both tiers — `neutraliseProtocol` on read, the duplicate-
 * heading check, the read-sanitisation note — and it addresses a handoff by
 * (project, scope, machine), which is exactly the three facts the row carries.
 *
 * ── NO `domain` ON THE READER PAYLOAD, DELIBERATELY ──────────────────────
 * `content.domain` is the one fact that switches on the reader's RAW-source
 * bar (app.js), which asks GET /api/wiki/:domain/source about a wiki page. A
 * memory page has no ingested source document and is not a wiki page at all,
 * so supplying it would buy a request that can only ever answer "no". Omitted
 * is the documented degradation: no bar, no request.
 *
 * The body is UNTRUSTED — agent-written, hand-editable, and arriving over
 * Personal Sync from other machines — so it goes through renderMarkdown(),
 * which escapes the whole string before inserting any tag. Same renderer, same
 * rule, as the wiki row beside it.
 */
async function openMemoryPageFromBrowse(row) {
  const mount = myMountToken;
  const slug = state.activeSlug;
  const title = row.title || row.path;
  const epoch = openReader({ slug: row.path, title, loading: true }, mount);
  try {
    // ── THREE KINDS, TWO ROUTES (v3.64.0) ──────────────────────────────
    // A brief and a handoff are two halves of ONE project read; a foundation
    // is its own document with its own route. The row carries which it is,
    // so nothing here parses a path back apart — the same reason this
    // function was given project/scope/machine rather than the path in
    // v3.50.0.
    let url = '/api/memory/' + encodeURIComponent(slug) + '/' + encodeURIComponent(row.project);
    if (row.kind === 'foundation') {
      url += '/foundations/' + encodeURIComponent(row.slug || '');
    } else if (row.kind === 'handoff') {
      url += '?scope=' + encodeURIComponent(row.scope) + '&machine=' + encodeURIComponent(row.machine);
    }
    const data = await fetchJSON(url);
    if (!isCurrentMount(mount)) return;
    if (!isCurrentReader(epoch)) return; // Esc / scrim / ✕ closed it while we fetched

    if (row.kind === 'foundation') {
      // ── A DELIBERATELY SMALLER COMPOSITION THAN views/memory.js's ──────
      // That view's `foundationReaderContent` is not exported and is not
      // lifted here: it carries an age readout, a commit provenance line and
      // five notes built for the surface that OWNS tier 0, where a reader
      // arrives having chosen a project. This is a page LIST, and what a
      // reader needs from it is the document, what kind it is, and the two
      // readings that change how the text should be read — a skeleton's
      // body is a set of QUESTIONS, and a stale mirror's is behind its
      // source. Both come from the payload's own flags, never from matching
      // the text. The fuller panel stays one click away in Project context.
      const body = typeof data.text === 'string' ? data.text : '';
      const notes = [];
      if (data.skeleton) notes.push('A skeleton — the prompts below are questions, not facts.');
      if (data.freshness === 'stale') {
        notes.push('This copy no longer matches the file it was copied from.');
      }
      if (data.freshness === 'unreachable') {
        notes.push('The folder this was copied from is not on this computer, so the copy '
          + 'could not be compared against it.');
      }
      openReader({
        slug: row.path, title, type: 'memory', typeLabel: 'foundation',
        tags: [
          data.role ? 'role: ' + data.role : null,
          data.source && data.source.kind === 'repo' && data.source.path
            ? 'source: ' + data.source.path : 'written for this project',
          data.readFirst ? 'Always read' : null,
          data.truncated ? 'truncated at the read cap' : null,
          data.sanitisedOnRead ? 'sanitised on read' : null,
        ].filter(Boolean),
        readonly: true,
        // ── THE NOTE IS PAYLOAD-DRIVEN, AND IT HAS TO BE ─────────────────
        // The shell's DEFAULT readonly caption is "Read-only Shared Brain
        // mirror" — a sentence about a different feature — and v3.61.0 added
        // `readonlyNote` precisely because tier 0 opened in this reader and
        // every canonical document in the app was captioned with it. SEEN
        // AGAIN HERE in the browser on the first cut of this branch: a
        // curator-authored foundation opened from the page list read
        // "Read-only Shared Brain mirror". Which sentence is right depends
        // on where the document is CHANGED, which is the per-document
        // `source.kind`, never the manifest's `ownership` — a field this
        // route does not send (the other half of the same v3.61.0 defect).
        readonlyNote: (data.source && data.source.kind === 'repo')
          ? 'Mirrored from the folder — edit it there, then refresh.'
          : 'Edit this in Projects, under What they read › Foundations.',
        bodyHtml: (notes.length ? notes.map((n) => renderDescription(n)).join('') : '')
          + renderMarkdown(body),
        backlinks: [],
      }, mount);
      return;
    }

    const part = row.kind === 'handoff' ? (data && data.current) : (data && data.brief);
    const present = !!(part && part.present);
    const body = present && typeof part.text === 'string' ? part.text : '';

    openReader({
      slug: row.path,
      title,
      type: 'memory',
      typeLabel: row.kind === 'handoff' ? 'handoff' : 'brief',
      // The store's own honesty fields, forwarded rather than dropped — this
      // module's recorded dominant defect class is a consumer silently losing
      // a field the store computed. Each renders as a tag chip.
      tags: [
        row.kind === 'handoff' && row.scope ? 'scope: ' + row.scope : null,
        row.kind === 'handoff' && row.machine ? 'computer: ' + row.machine : null,
        part && part.truncated ? 'truncated at the read cap' : null,
        part && part.sanitisedOnRead ? 'sanitised on read' : null,
        part && part.headingsSuspect ? 'repeated headings' : null,
      ].filter(Boolean),
      readonly: !!(data && data.readonly),
      // AN ABSENT FILE IS SAID, NOT RENDERED AS AN EMPTY PAGE. The listing is
      // a snapshot; an agent can move or replace a file between the list and
      // the click, and a blank reader would read as "this handoff is empty".
      bodyHtml: present
        ? renderMarkdown(body)
        : renderDescription('This file is not there any more. The list was read when this domain '
          + 'was opened; an agent may have saved over it or a backup may have moved it since.'),
      backlinks: [],
    }, mount);
  } catch (err) {
    if (!isCurrentMount(mount)) return;
    if (!isCurrentReader(epoch)) return;
    openReader({ slug: row.path, title, error: plainError(err) }, mount);
  }
}

// ── Domain lifecycle card ──────────────────────────────────────────────────
//
// LIFECYCLE REFUSAL (v3.6.0 finding 7). PUT and DELETE both 409 when the
// domain has an active write. That refusal renders as its OWN message,
// visually distinct from an error, inside this card — the surface the user
// is already looking at and the one they cannot scroll away from while the
// form is open. The failure being designed against is not "we forgot to
// handle 409"; it is "we handled it and the user never saw it", after which
// they clicked the destructive action again.
function renderLifecycleCard() {
  const f = state.lifecycle;
  if (!f) return '';
  const busy = !!f.busy;

  const messages =
    (f.refusal
      ? '<div class="dm-lc-refusal">' + icon('alertCircle', 14) +
        '<span><strong>Not done — the server refused this.</strong> ' + escapeHtml(f.refusal) + errorDetailHtml(f.refusal) + '</span></div>'
      : '') +
    (f.error ? '<div class="dm-lc-error">' + icon('alertCircle', 14) + '<span>' + escapeHtml(f.error) + errorDetailHtml(f.error) + '</span></div>' : '');

  if (f.mode === 'delete') {
    // pageCount is the RECURSIVE total (files.js's stated invariant:
    // entities + concepts + summaries + other). v3.2.0 recorded that
    // narrowing it made the shipping delete dialog promise 4 pages and then
    // delete 7 — so the number quoted here is deliberately that one, and
    // (v3.72.1, F1) it is the one read when this form OPENED, never the list
    // row, which can predate a write made on this page. Until that read
    // lands — or if it fails — no number is quoted at all.
    //
    // v3.73.0: the card now says EVERYTHING the delete takes, from the
    // preview read at open (projects with working state, conversations, raw
    // sources — raw/ singled out because GitHub Sync never carries it, which
    // is what the 2026-09-25 incident actually lost), says it is RECOVERABLE
    // and from where, and takes a TYPED confirmation. The button is disabled
    // until the input equals the slug exactly (deleteConfirmMatches), and the
    // route re-checks it. The slug and not the display name is typed because
    // it is the folder that goes, and it is printed right beside the input.
    const pages = typeof f.pages === 'number' ? f.pages : null;
    const pv = f.preview && typeof f.preview === 'object' ? f.preview : null;
    const readonly = state.readonlySet.has(f.slug);
    const num = (k) => (pv && typeof pv[k] === 'number' ? pv[k] : null);
    const rest = [];
    const projects = num('projects');
    if (projects) rest.push('the project context of ' + pluralize(projects, 'project') + ' (briefs, Handoffs and Save history)');
    const convs = num('conversationCount');
    if (convs) rest.push(pluralize(convs, 'saved conversation'));
    const raw = num('rawSources');
    if (raw) rest.push(pluralize(raw, 'original file'));
    const joined = rest.length > 1 ? rest.slice(0, -1).join(', ') + ' and ' + rest[rest.length - 1] : (rest[0] || '');
    const tail = pv
      ? (joined ? ', together with ' + joined : '')
      : ', together with its projects’ context, its saved conversations and its original files';
    const trashDir = pv && typeof pv.trashDir === 'string' && pv.trashDir ? pv.trashDir : null;
    const matches = deleteConfirmMatches(f);
    // v4.19.0: a live Team project is left or stopped FIRST (the server's rule for one project, memory.js
    // `team-live`): deleted as it is, the others would see this person go silent with their tasks still on them.
    if (Array.isArray(f.teams) && f.teams.length) {
      return '<div class="dm-lc-card dm-lc-danger" data-dm-team="1">' +
        '<div class="dm-lc-title">Delete the domain “' + escapeHtml(f.displayName || f.slug) + '”?</div>' +
        '<ul class="dm-lc-teams">' + f.teams.map((t) => {
          const owner = t.role === 'owner';
          return '<li><span><strong>' + escapeHtml(projectRowTitle(t.project)) + '</strong><span>' + escapeHtml(owner ? DELETE_TEAM.stop : DELETE_TEAM.leave) + '</span></span>' +
            setupDoor({ section: 'agents-brain', item: 'project:' + f.slug + '/' + t.project, flow: 'team-leave', step: 1, args: { domain: f.slug, project: t.project } },
              { id: 'dm-lc-team-' + t.project, label: owner ? DELETE_TEAM.stopDoor : DELETE_TEAM.leaveDoor }) + '</li>';
        }).join('') + '</ul>' + messages +
        '<div class="dm-lc-actions">' + kitButton({ kind: 'quiet', label: 'Cancel', id: 'dm-lc-cancel' }) + '</div></div>';
    }
    return (
      '<div class="dm-lc-card dm-lc-danger">' +
        '<div class="dm-lc-title">Delete the domain “' + escapeHtml(f.displayName || f.slug) + '”?</div>' +
        '<div class="dm-lc-body">This removes <span class="mono">domains/' + escapeHtml(f.slug) + '/</span>' +
          (pages === null ? ' and every page in it' : ' and all ' + pluralize(pages, 'page') + ' in it') +
          escapeHtml(tail) + '.' +
          (raw ? ' Original files are never sent to Backup, so the trash holds their only copy.' : '') +
        '</div>' +
        '<div class="dm-lc-body">It is moved to The Curator’s trash' +
          (trashDir ? ', <span class="mono">' + escapeHtml(trashDir) + '/domains/</span>' : '') +
          ', not erased — you can restore it from Settings › Trash. ' +
          'Nothing empties the trash automatically.' +
          (pv && pv.syncConfigured
            ? ' Backup is on: your next backup removes it from GitHub and from your other computers.'
            : '') +
          (readonly ? ' This is a read-only copy of a Shared Brain — deleting it removes only your copy, and a future Get updates recreates it.' : '') +
        '</div>' +
        (f.teams === null ? '<div class="dm-lc-body" data-dm-team="unread">' + escapeHtml(DELETE_TEAM.unread) + '</div>' +
          '<label class="dm-lc-ack"><input type="checkbox" class="cur-check" id="dm-lc-teams-ok"' + (f.teamsOk ? ' checked' : '') + (busy ? ' disabled' : '') + '> ' + escapeHtml(DELETE_TEAM.unreadOk) + '</label>' : '') +
        '<label class="dm-lc-label" for="dm-lc-confirm">Type <span class="mono">' + escapeHtml(f.slug) +
          '</span> to confirm</label>' +
        '<input class="dm-lc-input mono" id="dm-lc-confirm" type="text" autocomplete="off" spellcheck="false" value="' +
          escapeHtml(f.confirmText || '') + '"' + (busy ? ' disabled' : '') + ' />' +
        messages +
        '<div class="dm-lc-actions">' +
          '<button class="btn btn-danger-solid" id="dm-lc-submit"' + (busy || !matches ? ' disabled' : '') + '>' +
            (busy ? 'Deleting…' : 'Delete domain') + '</button>' +
          '<button class="btn btn-ghost" id="dm-lc-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
        '</div>' +
      '</div>'
    );
  }

  if (f.mode === 'rename') {
    // A mirror's slug IS its contract: pullCollective writes to
    // shared-<slug>, and both validateConnection and pushDomain refuse a
    // `shared-*` domain as a contributing domain. Renaming one away from
    // that prefix would leave a domain that the next Pull recreates
    // alongside it AND that those two refusals no longer recognise — so it
    // could be pushed as a contributor. The backend does not block this;
    // this refusal is deliberate UI policy, stated rather than silent.
    if (state.readonlySet.has(f.slug)) {
      return (
        '<div class="dm-lc-card">' +
          '<div class="dm-lc-title">Read-only copies cannot be renamed</div>' +
          '<div class="dm-lc-body">' + escapeHtml(f.displayName || f.slug) + ' is a read-only copy of a Shared Brain. Its folder name ' +
            '(<span class="mono">' + escapeHtml(f.slug) + '</span>) is what marks it as a read-only copy — renaming it would make the ' +
            // ── THE OLD SENTENCE POINTED AT A CONTROL THAT DOES NOT EXIST
            // (corrected v3.64.0). It read "Rename the brain from the Shared
            // Brain view instead." There is no rename there, and there never
            // was: nothing in views/shared.js matches /rename/i, and the
            // only PATCH the server makes to a connection is the one an
            // operation writes for itself. The name comes from the cohort
            // that created the Shared Brain, so that is what this says now.
            'next Get updates create a second copy alongside it. The name comes from the Shared Brain ' +
            'this is a copy of — it is not yours to change from here.</div>' +
          '<div class="dm-lc-actions"><button class="btn btn-ghost" id="dm-lc-cancel">Close</button></div>' +
        '</div>'
      );
    }
    return (
      '<div class="dm-lc-card">' +
        '<div class="dm-lc-title">Rename “' + escapeHtml(f.slug) + '”</div>' +
        '<div class="dm-lc-body">The display name changes immediately. The folder name is chosen by the server and only ' +
          'changes if the new name produces a different one — either way, nothing here assumes which.</div>' +
        '<label class="dm-lc-label" for="dm-lc-name">Display name</label>' +
        '<input class="dm-lc-input" id="dm-lc-name" type="text" value="' + escapeHtml(f.displayName) + '"' + (busy ? ' disabled' : '') + ' />' +
        messages +
        '<div class="dm-lc-actions">' +
          '<button class="btn btn-primary" id="dm-lc-submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Renaming…' : 'Rename') + '</button>' +
          '<button class="btn btn-ghost" id="dm-lc-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
        '</div>' +
      '</div>'
    );
  }

  const templates = DOMAIN_TEMPLATES.map((t) => (
    '<button class="dm-lc-template' + (f.template === t.value ? ' active' : '') + '" data-template="' + t.value + '"' + (busy ? ' disabled' : '') + '>' +
      '<span class="dm-lc-template-label">' + escapeHtml(t.label) + '</span>' +
      '<span class="dm-lc-template-hint">' + escapeHtml(t.hint) + '</span>' +
    '</button>'
  )).join('');

  return (
    '<div class="dm-lc-card">' +
      '<div class="dm-lc-title">New domain</div>' +
      '<div class="dm-lc-body">A domain is one compounding wiki. The template picks the starting schema that tells the ' +
        'AI how to categorise what you add — you can edit it later.</div>' +
      '<label class="dm-lc-label" for="dm-lc-name">Name</label>' +
      '<input class="dm-lc-input" id="dm-lc-name" type="text" placeholder="e.g. Articles" value="' + escapeHtml(f.displayName) + '"' + (busy ? ' disabled' : '') + ' />' +
      '<label class="dm-lc-label" for="dm-lc-desc">Description <span class="dm-lc-optional">(optional)</span></label>' +
      '<input class="dm-lc-input" id="dm-lc-desc" type="text" placeholder="What goes in here?" value="' + escapeHtml(f.description) + '"' + (busy ? ' disabled' : '') + ' />' +
      '<div class="dm-lc-label">Template</div>' +
      '<div class="dm-lc-templates">' + templates + '</div>' +
      messages +
      '<div class="dm-lc-actions">' +
        '<button class="btn btn-primary" id="dm-lc-submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Creating…' : 'Create domain') + '</button>' +
        '<button class="btn btn-ghost" id="dm-lc-cancel"' + (busy ? ' disabled' : '') + '>Cancel</button>' +
      '</div>' +
    '</div>'
  );
}


// ── Project actions ────────────────────────────────────────────────────────
//
// Each one targets `form.slug` / `form.project`, never `state.activeSlug` —
// the same two-layer discipline the domain lifecycle uses. A form that
// somehow survived a domain switch still could not act on the wrong domain.

/**
 * THE FORM, WITHOUT THE RENDER (extracted v3.62.0, P1-9).
 *
 * `openProjectLifecycle` below is this plus `state.copied = null` plus a
 * render — which is right for a click, and wrong for the ONE other caller:
 * `loadDomainsList`'s commit, which runs inside a single settled paint and
 * would otherwise paint the card twice. Extracted rather than copied, because
 * a second hand-built form object is a second place the ownership chooser's
 * shape can drift from `shared/foundations-init.js`'s.
 */
function freshProjectLifecycle(mode, project) {
  return {
    mode,
    slug: state.activeSlug,
    project: project || null,
    name: mode === 'rename' ? (project || '') : '',
    brief: mode === 'create' ? PROJECT_BRIEF_TEMPLATE : '',
    confirmText: '',
    busy: false,
    error: null,
    refusal: null,
    // ── WHERE THIS PROJECT'S CANONICAL DOCUMENTS WILL LIVE (v3.61.0) ─────
    //
    // Asked on CREATE and nowhere else, because the store sets an ownership
    // ONCE and refuses a mismatch on every later write — so the question has
    // exactly one right moment, and this is it. A rename or a delete has no
    // business restating it.
    //
    // The state shape is shared/foundations-init.js's own; this view never
    // reads inside it except to hand it back to that module, so the Memory
    // view's copy of this question and this one cannot describe two different
    // choices. `allowLater: true` adds the third answer that only makes sense
    // here: on the create form the choice is one field of a bigger form and
    // postponing it costs nothing, while the Foundations block in Project context
    // IS the surface somebody opened in order to answer it.
    foundations: mode === 'create' ? freshChooser({ allowLater: true }) : null,
  };
}

function openProjectLifecycle(mode, project) {
  state.copied = null;
  state.projectLc = freshProjectLifecycle(mode, project);
  render(myMountToken);
  // The form takes focus in its name field, as Rename's does: the press that
  // opened it repainted its own button away (v4.4.0 re-audit, item 3).
  if (mode === 'create' || mode === 'rename') focusId('dm-proj-name', { scroll: true });
}

function closeProjectLifecycle() {
  const was = state.projectLc;
  state.projectLc = null;
  render(myMountToken);
  // Cancel puts focus back where the form was opened from (minor 1).
  const name = was && was.project ? String(was.project) : '';
  focusOffBody([
    name ? '[data-dm-act="project-manage"][data-dm-project="' + name.replace(/["\\]/g, '\\$&') + '"]' : '#dm-proj-new-btn',
    '#dm-proj-new-btn',
  ]);
}

/**
 * Turn a fetchJSON rejection into { error, refusal }.
 *
 * A 4xx the SERVER decided (an invalid or reserved name, a missing typed
 * confirmation, a mirror, a project that already exists, a store too old) is
 * a REFUSAL — the request was understood and declined, and the user can act
 * on the reason. Anything else is an error. The distinction is the same one
 * classifyDomainError makes, and it is rendered in the same two styles, so a
 * refusal never reads as a crash.
 */
function classifyProjectError(err) {
  const status = err && typeof err.status === 'number' ? err.status : 0;
  const msg = err ? plainError(err) : 'Something went wrong inside The Curator. Try again.';
  if (status >= 400 && status < 500) return { error: null, refusal: msg };
  return { error: msg, refusal: null };
}

async function runProjectAction() {
  const token = myMountToken;
  const f = state.projectLc;
  if (!f || f.busy) return;

  const slug = f.slug;
  let url = '/api/memory/' + encodeURIComponent(slug) + '/projects';
  let opts;
  let successText;

  if (f.mode === 'create') {
    const name = (f.name || '').trim();
    if (!name) { f.error = 'Give the project a name.'; render(token); return; }
    // An empty brief is sent as ABSENT, not as an empty string: an empty
    // string is a brief the user wrote nothing in, and the store would
    // create the file.
    const payload = (f.brief || '').trim() ? { project: name, brief: f.brief } : { project: name };
    // ── THE DOCUMENTS CHOICE RIDES WITH THE CREATE (v3.61.0) ─────────────
    //
    // `chooserBody` returns NULL for "decide later", and the key is then
    // absent from the body rather than present saying "later": the route's
    // body is an allow-list, a project with no manifest is the state the
    // Agent-memory chooser exists to resolve, and `{ownership: 'later'}` would
    // be a fourth ownership the store has never heard of.
    //
    // A tier-0 failure AFTER the brief is written is DISCLOSED, never a 5xx
    // and never a rollback — the project exists and half-deleting it would
    // lose a brief the person just wrote. The route answers `ok: true` with
    // `foundationsError`, and the banner below carries it on its own line.
    const fndBody = chooserBody(f.foundations);
    if (fndBody) payload.foundations = fndBody;
    opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    };
    successText = 'Created project “' + name + '”';
  } else if (f.mode === 'rename') {
    const name = (f.name || '').trim();
    if (!name) { f.error = 'Give the project a name.'; render(token); return; }
    if (name === f.project) { closeProjectLifecycle(); return; }
    url += '/' + encodeURIComponent(f.project);
    opts = {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rename: name }),
    };
    successText = 'Renamed “' + f.project + '” to “' + name + '”.';
  } else {
    // THE TYPED CONFIRMATION IS SENT, not merely checked here. The route
    // refuses unless it matches, so a client that skipped this box still
    // cannot delete anything.
    url += '/' + encodeURIComponent(f.project);
    opts = {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: f.confirmText }),
    };
    successText = 'Deleted project “' + f.project + '”.';
  }

  f.busy = true; f.error = null; f.refusal = null;
  render(token);

  let succeeded = false;
  // The shell-wide write gate, for the same reason the domain lifecycle
  // takes it: a rename MOVES a directory inside this domain, and Sync's
  // buttons must be able to say "something is writing here" rather than
  // handing the user a raw 409.
  const releaseGate = beginDomainWrite(slug, 'project-' + f.mode);
  try {
    const body = await fetchJSON(url, opts);
    if (!isCurrentMount(token)) return;
    // ── THE FILES THE OWNER PICKED, ONE PUT EACH (D18) ──────────────────
    //
    // AFTER the create, because they are documents IN a project that has to
    // exist first, and one at a time rather than in one request because each
    // is a whole-document write the store performs atomically and reports on
    // separately. Nothing was uploaded until now: the text has been sitting in
    // this form since the owner picked the file, which is what let them see it
    // before agreeing to save it.
    //
    // A FAILED IMPORT NEVER FAILS THE CREATE. The project exists and its brief
    // is written; a document that did not land is reported by name on the
    // banner's second line, and the owner can add it again from Project context.
    // Refusing the whole outcome for it would be the v3.32.0 shape — a guard
    // routed around by its own error handler — one level up.
    const imported = [];
    const failed = [];
    const replaced = [];
    if (f.mode === 'create' && f.foundations && Array.isArray(f.foundations.imports)) {
      const seeded = f.foundations.ownership === 'curator' && f.foundations.seed !== false;
      for (const file of f.foundations.imports) {
        if (!file || file.error || !file.slug) continue;
        try {
          await fetchJSON('/api/memory/' + encodeURIComponent(slug) + '/' +
            encodeURIComponent((f.name || '').trim()) + '/foundations/' +
            encodeURIComponent(file.slug), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: file.text, title: file.title, role: file.role }),
          });
          imported.push(file.slug);
          if (seeded && SKELETON_SLUGS.includes(file.slug)) replaced.push(file.slug);
        } catch (err) {
          failed.push(file.slug + ' — ' + (err ? plainError(err) : 'refused'));
        }
      }
    }
    // ── WHAT HAPPENED, FROM THE SERVER'S ANSWER ─────────────────────────
    // Never from the choice that was SENT: a create that asked for four
    // skeletons and got three is a fact the owner needs, and a sentence built
    // from the request would report the ask as the outcome.
    const words = chooserOutcomeWords({
      ...(body && typeof body === 'object' ? body : {}),
      imported, replacedSkeletons: replaced,
    }, f.foundations);
    const fndErr = body && body.foundationsError && typeof body.foundationsError === 'object'
      ? body.foundationsError : null;
    const detailParts = [];
    if (fndErr) {
      detailParts.push('The project was created, but its Foundations were not set up: ' +
        (fndErr.message || fndErr.reason || 'the server refused it') +
        '. Choose again from Projects › What they read › Foundations.');
    }
    if (failed.length) {
      detailParts.push(failed.length + ' file' + (failed.length === 1 ? '' : 's') +
        ' could not be saved: ' + failed.join(' · '));
    }
    // v3.73.0: a deleted project is MOVED to the trash; the outcome says
    // where and how to put it back, from the SERVER's answer.
    if (f.mode === 'delete' && body && typeof body.trashPath === 'string' && body.trashPath) {
      detailParts.push('It was moved to The Curator’s trash, at ' + body.trashPath +
        '. To restore it, open Settings › Trash and press Restore — or move that folder back to domains/' + slug + '/state/ and rename it ' + f.project + '.');
    }
    if (f.mode === 'create') {
      // ── PHASE 2 TAKES THE SLOT (P1-10) ──────────────────────────────────
      // The form is replaced by its own outcome rather than dismissed in
      // favour of a banner at the top of the page, because the create is the
      // one action of the three that leaves WORK beside its fact: a marker
      // line and an instructions block, both pasted somewhere else, and a
      // navigation to the screen where the documents are added. A banner
      // cannot hold a control.
      //
      // `outcomeDetail` reads the SERVER'S answer (`chooserOutcomeWords`),
      // never the request, so a create that asked for four skeletons and got
      // three says three.
      state.projectLc = {
        mode: 'created', slug, project: (f.name || '').trim(),
        outcomeDetail: createdOutcomeDetail(body, imported),
        outcomeRefusal: detailParts.length ? detailParts.join(' ') : null,
        // WHAT THE STORE WOULD NOT COPY, carried through verbatim. Read off
        // the SERVER'S answer — it is the only place the reason exists — and
        // never assembled here from the request, which knows what was asked
        // and nothing about why one item was declined.
        outcomeRefused: body && body.refresh && Array.isArray(body.refresh.refused)
          ? body.refresh.refused : [],
        busy: false, error: null, refusal: null, foundations: null,
      };
      state.banner = null;
    } else {
      state.projectLc = null;
      state.banner = {
        tone: (fndErr || failed.length) ? 'info' : 'success',
        // The trailing stop is added ONCE, here, after the outcome clause: the
        // three `successText` literals above are sentences, and appending a
        // clause to a finished sentence is how "Renamed “a” to “b”.." ships.
        text: successText.replace(/\.$/, '') + words + '.',
        // NEVER FOLDED, and on its own line rather than appended to the
        // sentence: a refusal is not a suffix to a success (v3.16.1).
        detail: detailParts.length ? detailParts.join(' ') : null,
      };
    }
    succeeded = true;
  } catch (err) {
    if (!isCurrentMount(token)) return;
    const c = classifyProjectError(err);
    if (state.projectLc) {
      state.projectLc.error = c.error; state.projectLc.refusal = c.refusal;
      // v4.19.0: the server's refusal of a live Team project becomes its own card, with the one door (team.js `teamBeforeDeleteHtml`).
      if (err && err.body && err.body.reason === 'team-live') { state.projectLc.teamRole = err.body.role === 'owner' ? 'owner' : 'member'; state.projectLc.error = null; state.projectLc.refusal = null; }
    }
  } finally {
    releaseGate();   // unconditional — a stale mount must not leak the gate
    if (state.projectLc) state.projectLc.busy = false;
  }

  if (!isCurrentMount(token)) return;
  if (succeeded) {
    // Re-read rather than patching the row in place: rename and delete both
    // change what the store reports about every remaining project's
    // ordering, and a hand-patched list is a second description of the same
    // data, free to disagree with the server's.
    await loadProjects(slug, token);
    if (isCurrentMount(token)) focusOffBody(['.dm-banner', '[data-dm-panel="projects"] .dm-lc button', '#dm-proj-new-btn']);
  } else {
    render(token);
    revealMessage('.dm-lc-refusal, .dm-lc-error');
  }
}

/**
 * Copy `domain/project` for a `.curator-project` marker file.
 *
 * WHAT THE MARKER IS FOR: an agent starting in a repository reads it and
 * knows which project to resume, instead of guessing or asking. It is a
 * SKILL-level convention — no server code reads this file — so the only
 * thing the app owes it is the exact line, which is why this copies rather
 * than explains.
 *
 * `navigator.clipboard` is unavailable on a non-secure origin and can be
 * refused outright, so the failure path prints the line instead of leaving
 * the user with a button that silently did nothing.
 */
async function copyProjectMarker(project) {
  return copyForProject(project, 'marker');
}

/**
 * Copy the harness-neutral working-state block for `project`.
 *
 * WHAT IT IS FOR, and why it is not the marker: measured on 2026-09-10, an
 * agent on Claude Code with the `curator-continuity` skill installed and
 * listed activated it in 0 of 4 headless runs and therefore never read state
 * and never saved; with this block in the file that harness loads every
 * session, 3 of 4 runs read at start and saved before stopping. On opencode,
 * which activates the skill natively, the block changed nothing (4/4 either
 * way). So this button exists for the harnesses that do not self-activate —
 * and the block, unlike a skill, is just text in a file every one of them
 * already reads. N=4, one task, one model: a shape, not a rate.
 *
 * The TEXT is not composed here — see shared/agent-instructions.js.
 */
async function copyProjectAgentInstructions(project) {
  return copyForProject(project, 'agent');
}

/**
 * The shared body of both copy actions.
 *
 * `state.activeSlug` is read ONCE, before the await, and the composed text is
 * captured with it: everything after the await re-checks the mount, so a
 * domain switch mid-copy cannot label another domain's confirmation with this
 * project's name.
 */
async function copyForProject(project, kind) {
  const domain = state.activeSlug;
  // v4.10.1: the row says when the project's name is in more than one domain
  // (`domainNeeded`, the store's rule); the block then names the domain too.
  const rows = state.projects && state.projects.slug === domain && Array.isArray(state.projects.rows) ? state.projects.rows : [];
  const domainNeeded = rows.some((r) => r && r.project === project && r.domainNeeded === true);
  const text = kind === 'agent'
    ? composeProjectSection({ domain, project, domainNeeded })
    : domain + '/' + project;
  const token = myMountToken;
  // FEEDBACK FIRST (Y-S7, P7-12): the pressed control says "Copied" before
  // the clipboard is awaited; a refusal rolls it back and says so.
  // `state.copyPressed`, not a module variable: suites lift this function
  // into sandboxes that supply `state` and nothing else of this file's.
  const pressed = state.copyPressed;
  state.copyPressed = null;
  const btn = pressed && pressed.isConnected !== false && typeof pressed.setAttribute === 'function' ? pressed : null;
  // D10: the pressed control answers on itself ("Copied ✓" for ~2 s, or
  // "Couldn’t copy"); the guidance toast below says what to do with the text.
  const ok = await writeClipboard(text);
  if (btn) markCopied(btn, ok);
  if (btn && !ok) {
    showToast({ key: 'copy-refused', tone: 'attention', title: 'Could not copy',
      lines: ['Your browser refused clipboard access. The text is shown on the page to copy by hand.'] });
  }
  if (!isCurrentMount(token)) return;
  // ── A SUCCESS IS A TOAST; ONLY A REFUSAL STAYS ON THE PAGE (v3.67.2) ───
  // The one app-wide pattern for a message that results from an action
  // (shared/toast.js): it goes away on its own after 30 s, pauses while
  // hovered, and pressing Copy again brings it back. A refusal is not a
  // confirmation — it prints the text to be copied by hand — so only a
  // refusal is recorded for renderCopyOutcome to paint in flow.
  if (ok) {
    state.copied = null;
    const agent = kind === 'agent';
    showToast(agent
      ? { key: 'copy-agent-instructions', tone: 'success',
        title: COPY_SUCCESS_TITLE, lines: COPY_SUCCESS_LINES }
      : { key: 'copy-marker-line', tone: 'success', title: 'Marker line copied',
        lines: ['Paste it into a file called .curator-project at the root of that project\u2019s repository.',
          'An agent that finds it knows which project to resume without being told.'] });
  } else {
    state.copied = { kind, project, ok, text };
  }
  render(token);
  // The paint may have replaced the pressed node: answer on the one now on screen.
  if (btn && btn.isConnected === false && typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    try {
      const sel = kind === 'agent' ? '[data-proj-agent="' : '[data-proj-marker="';
      const again = document.querySelector(sel + String(project).replace(/["\\]/g, '') + '"]');
      if (again) markCopied(again, ok);
    } catch { /* nothing to answer on */ }
  }
}

function bindProjectListeners() {
  // ── BOUND ONCE PER NODE (v3.64.1) ──────────────────────────────────────
  // setMain patches the column now: a section whose markup did not move keeps
  // its NODE, and therefore keeps the listeners bound to it on an earlier
  // paint. This pass runs after every paint, so without this guard a cold
  // domain switch — one paint on the switch and one as each of health,
  // projects and the page list lands — would leave FOUR click listeners on
  // every control that did not move. Most are idempotent; `Show more` and
  // `Rescan` are not, and four rescans is four HTTP requests.
  //
  // THE MARK IS AN EXPANDO, NEVER AN ATTRIBUTE, and that is load-bearing: a
  // `data-*` mark would show up in the live node's `outerHTML` and never in
  // the freshly-composed one, so the patch's byte comparison would find every
  // marked section different and replace it on every paint — the guard would
  // silently re-create the defect it exists to prevent.
  //
  // THE INVARIANT THIS GUARD RESTS ON: every element this function binds
  // lives inside `.dm-projects`, which is a top-level child of the column and is
  // therefore replaced whole or not at all. A listener added here for a
  // target OUTSIDE that section would be skipped once the section stopped
  // moving. scripts/test-next-domain-sections.js drives a patched repaint and
  // asserts each control fires exactly once, which is the property rather
  // than the rule.
  // `typeof` GUARDED, and that is not defensive dressing: three suites lift
  // these functions and execute them against a hand-written `document` that
  // has getElementById and querySelectorAll and NO querySelector, so an
  // unguarded call is a CRASH in a suite rather than a failing assertion —
  // the shape this file warns about. A stand-in with no querySelector simply
  // binds every time, which is what it did before this guard existed.
  // Phase 3: the scope is the Projects tab panel (the old `.dm-projects`
  // section is gone — without this the guard found nothing and every paint
  // bound the copy, rename and delete controls again).
  const boundScope = typeof document.querySelector === 'function'
    ? document.querySelector('[data-dm-panel="projects"]') : null;
  if (boundScope) {
    if (boundScope.__dmBound) return;
    boundScope.__dmBound = true;
  }
  // v4.17.0: #dm-proj-new-btn is a Setup door (data-setup-door); the one
  // document listener (views/projects/door-wire.js) opens Setup's flow.

  document.querySelectorAll('[data-proj-rename]').forEach((btn) => {
    btn.addEventListener('click', () => openProjectLifecycle('rename', btn.dataset.projRename));
  });
  document.querySelectorAll('[data-proj-delete]').forEach((btn) => {
    btn.addEventListener('click', () => openProjectLifecycle('delete', btn.dataset.projDelete));
  });
  document.querySelectorAll('[data-proj-marker]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.copyPressed = btn;
      copyProjectMarker(btn.dataset.projMarker).catch(reportAsyncActionFailure);
    });
  });
  document.querySelectorAll('[data-proj-agent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.copyPressed = btn;
      copyProjectAgentInstructions(btn.dataset.projAgent).catch(reportAsyncActionFailure);
    });
  });

  const f = state.projectLc;
  if (!f) return;
  document.getElementById('dm-proj-cancel')?.addEventListener('click', closeProjectLifecycle);

  // ── "Open in Project context" (P1-10) ──────────────────────────────────
  // The request is recorded BEFORE the navigation, because the destination
  // consumes it during its own mount — which `navigate` starts synchronously.
  // Both are one gesture and neither is a write.
  document.getElementById('dm-proj-open-memory')?.addEventListener('click', () => {
    requestProject(f.slug, f.project);
    state.projectLc = null;
    shell.navigate('memory');
  });
  // e2e M6: the ONE connect flow, on the project just created.
  document.getElementById('dm-proj-connect')?.addEventListener('click', () => {
    requestProject(f.slug, f.project, { connect: true });
    state.projectLc = null;
    shell.navigate('memory');
  });

  // Written straight into state on every keystroke, WITHOUT a re-render, so
  // the caret survives — the same rule bindLifecycleListeners follows. That
  // includes the delete confirmation, and the exception this block used to
  // carve out for it was the defect:
  //
  // ── THE TYPED CONFIRMATION COULD NOT BE TYPED ────────────────────────────
  // It called render() on every keystroke because its value GATES the submit
  // button. render() replaces `#view-root`'s innerHTML, so the input the user
  // was typing into was destroyed by the FIRST character; `document
  // .activeElement` fell back to <body> and every later keystroke went
  // nowhere. The button therefore never enabled and the project could not be
  // deleted from the app at all — found by driving the real Electron app.
  //
  // The repaint was never needed. The ONLY thing this field changes on screen
  // is that one button's disabled state, so this sets exactly that, on the
  // LIVE node, and the input is never rebuilt. (`#dm-browse-filter` genuinely
  // must repaint — it filters a list — and pays for it with the focus/caret
  // restore this field no longer needs.)
  const nameEl = document.getElementById('dm-proj-name');
  nameEl?.addEventListener('input', () => { f.name = nameEl.value; });
  const briefEl = document.getElementById('dm-proj-brief');
  briefEl?.addEventListener('input', () => { f.brief = briefEl.value; });
  const confirmEl = document.getElementById('dm-proj-confirm');
  confirmEl?.addEventListener('input', () => {
    f.confirmText = confirmEl.value;
    const gated = document.getElementById('dm-proj-submit');
    // The SAME predicate renderProjectLifecycleCard uses, so a repaint from
    // any other cause agrees with what this handler last painted.
    if (gated) gated.disabled = !!f.busy || f.confirmText !== f.project;
  });

  // ── THE DOCUMENTS CHOOSER (v3.61.0) ─────────────────────────────────────
  // The shared module owns the markup and every control's behaviour; this view
  // owns only WHERE the state lives and WHEN to repaint. `f.foundations` is
  // the same object `chooserBody` reads at submit time, so what is on screen
  // and what crosses the wire cannot describe two different choices.
  if (f.foundations) {
    bindFoundationsChooser({
      doc: document,
      id: 'dm-proj-fnd',
      choice: f.foundations,
      // v3.65.3: READ WITH names the saved token (last four) and its state.
      loadTokenFacts: true,
      onChange: () => render(myMountToken),
      onFailure: reportAsyncActionFailure,
    });
  }

  const submit = document.getElementById('dm-proj-submit');
  submit?.addEventListener('click', () => {
    Promise.resolve().then(() => runProjectAction()).catch(reportAsyncActionFailure);
  });
  // Enter submits the two text forms. Delete deliberately has no keyboard
  // shortcut — it is the action with no undo, and the typed confirmation
  // exists precisely to make it slower.
  if (f.mode !== 'delete') {
    nameEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submit?.click(); }
    });
  }
}

function bindLifecycleListeners() {
  const f = state.lifecycle;
  if (!f) return;
  // ── BOUND ONCE PER NODE (v3.64.1) — see bindStatCardListeners. The card is
  // a top-level child of the column under `.dm-lc-card`, so its survival is
  // exactly the condition under which its listeners are still attached. The
  // submit handlers here POST, so a duplicate is a duplicate create/rename/
  // delete request.
  // `typeof` GUARDED, and that is not defensive dressing: three suites lift
  // these functions and execute them against a hand-written `document` that
  // has getElementById and querySelectorAll and NO querySelector, so an
  // unguarded call is a CRASH in a suite rather than a failing assertion —
  // the shape this file warns about. A stand-in with no querySelector simply
  // binds every time, which is what it did before this guard existed.
  const boundScope = typeof document.querySelector === 'function'
    ? document.querySelector('.dm-lc-card') : null;
  if (boundScope) {
    if (boundScope.__dmBound) return;
    boundScope.__dmBound = true;
  }
  // Cancel hands focus back to the "···" menu that opened the card (never body).
  document.getElementById('dm-lc-cancel')?.addEventListener('click', () => {
    closeLifecycle();
    if (typeof focusId === 'function' && !focusId('dm-more')) focusId('dm-new-domain-btn');
  });

  const nameEl = document.getElementById('dm-lc-name');
  // Written straight into state on every keystroke, WITHOUT a re-render —
  // re-rendering here would rebuild the input and lose the caret. The
  // submit handlers read state, never the DOM, so the two cannot disagree.
  nameEl?.addEventListener('input', () => { f.displayName = nameEl.value; });
  const descEl = document.getElementById('dm-lc-desc');
  descEl?.addEventListener('input', () => { f.description = descEl.value; });
  // v3.73.0: the Delete confirmation. Same pattern as the project delete's
  // (bindProjectLifecycleListeners): write into state, flip ONLY the button's
  // disabled state on the live node, never repaint — a repaint would rebuild
  // the input and lose the caret.
  const confirmEl = document.getElementById('dm-lc-confirm');
  confirmEl?.addEventListener('input', () => {
    f.confirmText = confirmEl.value;
    const gated = document.getElementById('dm-lc-submit');
    if (gated) gated.disabled = !!f.busy || !deleteConfirmMatches(f);
  });

  const teamsOkEl = document.getElementById('dm-lc-teams-ok');
  teamsOkEl?.addEventListener('change', () => {
    f.teamsOk = teamsOkEl.checked === true;
    const gated = document.getElementById('dm-lc-submit');
    if (gated) gated.disabled = !!f.busy || !deleteConfirmMatches(f);
  });

  document.querySelectorAll('.dm-lc-template[data-template]').forEach((btn) => {
    btn.addEventListener('click', () => { f.template = btn.dataset.template; render(myMountToken); });
  });

  const submit = document.getElementById('dm-lc-submit');
  submit?.addEventListener('click', () => {
    const run = f.mode === 'create' ? runCreateDomain : (f.mode === 'rename' ? runRenameDomain : runDeleteDomain);
    Promise.resolve().then(() => run()).catch(reportAsyncActionFailure);
  });
  // Enter submits the two text forms. Delete deliberately has no keyboard
  // shortcut — it is the one action with no undo.
  if (f.mode !== 'delete') {
    nameEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submit?.click(); }
    });
  }
}


// ── Health panel ───────────────────────────────────────────────────────────

/**
 * The health header's action, labelled by whether there is a scan to RE-do.
 *
 * ── THE DEFECT, reported by a power user ─────────────────────────────────
 * The button said "Rescan" in every state, including the one where nothing
 * had ever been scanned — a word that asks the reader to remember a scan
 * that never happened, on the screen where they are trying to work out what
 * this panel even is.
 *
 * ── WHERE IT IS ACTUALLY REACHABLE, stated so this is not read as wider
 * than it is ─────────────────────────────────────────────────────────────
 * Entering the view and switching domains both run a scan on their own
 * (loadDomainsList -> loadHealth, and selectDomain -> loadHealth), and
 * GET /api/health/:domain really scans rather than returning a cached
 * report — so by the time the READOUT branch paints, a scan for this domain
 * genuinely has completed and "Rescan" was already the true word there. The
 * branch that was lying is the FAILURE one: a first scan that errors leaves
 * no result at all, and the button under the error offered to redo it.
 *
 * So the label is derived from the one fact that separates the two, in one
 * place, for both branches — rather than being right in one of them by
 * accident. A failure that follows a SUCCESSFUL scan of the same domain
 * still reads "Rescan", because in that case a result does exist; the panel
 * is simply showing the error instead of it.
 *
 * Pure, and lifted by the suite.
 */
function healthScanLabel(hasResult) {
  return hasResult ? 'Check again' : 'Check this wiki';
}

/**
 * The Wiki health section's wrapper — a `.dm-section` with its own eyebrow,
 * like the three above it.
 *
 * ── WHY THE WORD APPEARS TWICE, and why that is the right call ──────────
 * The card keeps its own head (`Wiki health` beside the activity icon and the
 * Rescan button) because that head is the card's TITLE BAR: it carries the
 * action, and the two belong to each other. The eyebrow above it names the
 * SECTION, which is what makes the four sections on this card scannable as
 * four. That is the same decision v3.49.0 recorded for the stat cards' `PAGES`
 * eyebrow sitting above the list's `PAGES · THE WIKI` — naming both is what
 * makes the summary and the thing itself distinguishable at a glance.
 *
 * An EMPTY body renders nothing at all, eyebrow included: renderHealthPanel
 * returns '' when there is no report, and a section heading over nothing is a
 * gap that looks like a failure.
 */
// G4 (v3.71.0, COPY.md §3): no ⓘ said what a scan finds, what is free and
// what an AI action costs (the cost itself stays on the page, unfolded —
// v3.16.1). Computed once: this function's own body has no per-call state.
const HEALTH_INFO = explainerMark('dm-health-info', 'domains.health');

function healthSection(inner, reading, quietTitle) {
  if (!inner) return '';
  // Some suites lift this function with no `state` in reach.
  const st = typeof state === 'undefined' ? {} : state;
  // YOUR BRAIN › HEALTH (B-4, P7-5): the tab names the place and the ring card
  // says when it was checked, so the drawn report keeps its heading for a screen
  // reader only (one fact, said once) and its ⓘ sits on the ring card.
  return (
    '<section class="dm-section dm-health' + (quietTitle ? ' dm-health-yb' : '') + '">' +
      (quietTitle
        ? '<div class="visually-hidden">' + renderSectionTitle({ title: 'Wiki health', alias: 'dm',
            infoBtnHtml: '<span class="dm-health-reading">' + (reading || '') + '</span>' }) + '</div>'
        : renderSectionTitle({ title: 'Wiki health', alias: 'dm',
        // The section's one reading. The slot is always there, empty or not: at phone
        // width it is its own line, and one that appeared later would push everything
        // under it down. It is trusted markup: the caller escapes what it puts in.
        infoBtnHtml: HEALTH_INFO.btn + '<span class="dm-health-reading">' + (reading || '') + '</span>' }) +
      HEALTH_INFO.panel) +
      inner +
      // ONE polite live region, for progress and outcome. It is here in every
      // state of the section, because a region that arrives with its first
      // sentence is not announced.
      '<div class="visually-hidden dm-health-live" role="status" aria-live="polite" aria-atomic="true">' +
        (st.healthLive ? escapeHtml(st.healthLive) : '') + '</div>' +
    '</section>'
  );
}

// ── WIKI HEALTH KEEPS ITS NODES ACROSS A PAINT ─────────────────────────────
// See shared/morph.js for what this fixes and what the patch promises.
//
// A SECTION NEVER SURVIVES A DOMAIN SWITCH, and that is the safety property
// here. `bindHealthListeners` stamps the domain on the node, and a stamp that is
// not the active domain's refuses the patch, so the switch replaces the section
// whole, as it always did. Domain A's nodes are never reused under domain B.
//
// Anything but a clean result falls back: patchInPlace leaves `after` intact,
// so the caller's replaceChild still has a complete section to put in.
function morphHealthSection(before, after) {
  if (!before.classList || !before.classList.contains('dm-health')) return false;
  if (!after.classList || !after.classList.contains('dm-health')) return false;
  if (!before.__dmHealthDomain || before.__dmHealthDomain.slug !== state.activeSlug) return false;
  // Rows the next paint dropped go back into it (shared/row-motion.js); the
  // focus and scroll position are read before anything can move them.
  let held = null;
  try {
    const focus = readHealthFocus(before);
    // Lanes ↔ desk: every row "leaves" at once, and none of them should wait to say so.
    const hasDesk = (n) => typeof n.querySelector === 'function' && !!n.querySelector('.hr-desk');
    if (hasDesk(before) !== hasDesk(after)) {
      if (patchInPlace(before, after, { keyOf: healthMorphKey })) return true;
      console.warn('Wiki health: the patch did not match; replacing the section.');
      return false;
    }
    const top = healthFloor.position();
    held = holdLeavingRows(before, after, {
      selector: HEALTH_ROW, keyOf: healthRowKey, holdFor: healthRowHold, decorate: decorateLeavingRow,
    });
    if (patchInPlace(before, after, { keyOf: healthMorphKey })) {
      healthFloor.hold(top);
      keepHealthFocus(before, focus);
      startRowMotion(before, {
        selector: HEALTH_ROW, keyOf: healthRowKey,
        beforeCollapse: onHealthRowCollapse, afterRemove: onHealthRowRemoved, onOpen: onHealthRowOpen,
        waitToOpen: (el, h) => healthPressY !== null && pageY(el) + h < healthPressY && /^(issue|group|lane):/.test(healthRowKey(el) || ''),
      });
      scheduleHealthSettle(before);
      return true;
    }
    console.warn('Wiki health: the patch did not match; replacing the section.');
  } catch (err) {
    console.warn('Wiki health: the patch failed; replacing the section.', err);
  }
  if (held) held.undo();
  return false;
}

// ── THE PRESS RULE ─────────────────────────────────────────────────────────
// Whatever Wiki health does, it answers where you pressed. Measured on v3.91.0:
// a press could change nothing at all, its question opened 641 px away, its
// outcome could land off-screen at y=-68 with another category's Fix all under
// the pointer, and focus ended on <body> after 22 of 22 actions.
//
//   1. THE PRESSED CONTROL ANSWERS in its own label, within a frame, at the width
//      it had (`pressLocks`, re-applied after each paint in applyPressLocks,
//      because a patch strips a style the composed markup lacks). It is
//      aria-disabled rather than disabled, so it keeps focus while it works.
//   2. A QUESTION OPENS UNDER THE ROW. Confirm, plan, ring and outcome line all
//      draw in one stack (renderAnchorStack) under the row that opened them.
//   3. AN OUTCOME IS FILED ON THE ROW. An action sets `state.rowNote`, a plain
//      field, and render() files it (takeHealthNote). That keeps every action
//      free of new identifiers: suites lift them into sandboxes, and one of those
//      sandboxes is the proof of the merge gate.
//   4. ROWS OPEN AND LEAVE (shared/row-motion.js): held, then collapsed. Nothing
//      above the pressed row moves, whatever the paint.
//   5. FOCUS GOES TO A NAMED TARGET, never <body>; the scroll position holds even
//      at the page's end (healthFloor).
//   6. A FAILURE STAYS, on the row, with Try again, until it is acted on.
//
// WHAT IS NOT HERE: the review desk, which is a later stage.
const HEALTH_HOLD_MS = 1000;
const HEALTH_EMPTY_ROW_MS = 1500;
const HEALTH_SETTLE_MS = 3000;
let healthSettleTimer = null;
let healthPressY = null;        // where the last press was, in page coordinates

function pageY(el) {
  const main = document.getElementById('main');
  return el.getBoundingClientRect().top + (main ? main.scrollTop : 0) + window.scrollY;
}
const HEALTH_ROW = '[data-row-key], .dm-group[data-group-key]';

const healthFloor = createScrollFloor(() => {
  if (typeof document === 'undefined') return null;
  const main = document.getElementById('main');
  if (main && main.scrollHeight > main.clientHeight) return main;
  return document.scrollingElement || main;
}, '--dm-health-floor', () => {
  // The user has moved on: what was waiting not to disturb them can go now.
  const section = document.querySelector('.dm-health');
  if (section) releaseHeldRows(section, () => true, healthRowKey);
});

// A ROW WAITING ABOVE THE PRESS WAITS A MOMENT, NOT FOR EVER. Measured on a real wiki: 150 s
// of "Resolved" and a row reading 0, because nobody scrolled. They settle in one frame, and
// the scroll position takes up the difference, so what was pressed stays exactly where it is.
function scheduleHealthSettle(section) {
  if (healthSettleTimer || !section.querySelector('[data-row-deferred], [data-row-waiting]')) return;
  healthSettleTimer = setTimeout(() => {
    healthSettleTimer = null;
    settleHealthRows();
  }, HEALTH_SETTLE_MS);
}

function settleHealthRows() {
  const section = document.querySelector('.dm-health');
  if (!section) return;
  // Your brain's rows and lane heads (.yh-, B-5) are what stays now; the .dm- pair is the
  // markup before it. With neither found there was no anchor, and a settle moved the page.
  const stays = Array.from(section.querySelectorAll('.dm-group, .dm-lane-head, .yh-row, .yh-lane-head')).filter((el) => !el.closest('[data-row-leaving]') && !el.hasAttribute('data-row-waiting') && el.getClientRects().length > 0);
  const anchor = stays.find((el) => healthPressY === null || pageY(el) + el.getBoundingClientRect().height >= healthPressY) || stays[stays.length - 1];
  const was = anchor ? anchor.getBoundingClientRect().top : 0;
  const top = healthFloor.position();
  releaseHeldRows(section, () => true, healthRowKey, { instant: true });
  if (anchor && anchor.isConnected) healthFloor.hold(top + anchor.getBoundingClientRect().top - was);
}

function healthRowCollapseMs() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--dur-slow').trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 240;
  return /ms$/.test(raw) ? n : n * 1000;
}


function healthRowKey(el) {
  const a = el.getAttribute('data-row-key');
  if (a) return a;
  const g = el.getAttribute('data-group-key');
  if (g) return 'group:' + g;
  return null;
}

function heldOutcome(key) {
  const o = state.rowOutcomes[key];
  return o && o.held && o.slug === state.activeSlug ? o : null;
}

// A row carrying an outcome is held long enough to read it. A pair another
// merge settled is held with it, so the two leave together rather than the
// settled one moving the row you are reading.
function healthRowHold(key, row) {
  const o = heldOutcome(key);
  if (o) return o.at + HEALTH_HOLD_MS + (o.lingerMs || 0) - Date.now();
  // NOTHING ABOVE THE PRESSED ROW MOVES. A repair can change the rows above it (a
  // new backlink rescues an orphan), and the reading that says so must not move
  // what you are looking at. Such a row stays, marked, until a press above it or
  // its own fold is touched: releaseHealthRowsBelow.
  if (healthPressY !== null && /^(issue|group|lane):/.test(key) &&
      pageY(row) + row.getBoundingClientRect().height < healthPressY) return Infinity;
  return 0;
}

// What a leaving row says while it is held, in the place of what you pressed.
function decorateLeavingRow(clone, key, row) {
  const o = heldOutcome(key);
  let text = o ? (o.short || o.text) : '';
  if (!o && clone.hasAttribute('data-row-deferred')) text = 'Resolved';
  if (!text) return;
  const done = clone.ownerDocument.createElement('span');
  done.className = 'dm-row-done';
  done.setAttribute('tabindex', '-1');
  done.innerHTML = icon('check', 13) + '<span>' + escapeHtml(text) + '</span>';
  const SLOT = '.dm-plan-actions, .dm-confirm-actions, .dm-group-fixall-btn, .dm-dismiss-btn, .dm-restore-btn, .dm-quick-btn, #dm-semantic-merge-btn';
  const slot = clone.querySelector(SLOT);
  if (slot) {
    // It takes exactly the room of what it replaces, so saying so moves nothing.
    const was = row.querySelector(SLOT);
    if (was) done.style.minHeight = was.getBoundingClientRect().height + 'px';
    slot.replaceWith(done);
    return;
  }
  // Your brain's one row shape (B-5) has no such slot on a free row: the sentence takes
  // the reason line's place, at the reason line's height. Appended to the row instead,
  // it opened a new grid row and the held row grew (measured: 32 px, pushing the rows
  // under it down while the press waited below them).
  const reason = clone.querySelector('.yh-text .yh-reason');
  const wasReason = row.querySelector('.yh-text .yh-reason');
  if (reason && wasReason) {
    done.style.minHeight = '0';
    done.style.height = wasReason.getBoundingClientRect().height + 'px';
    done.style.marginLeft = '0';
    done.style.marginTop = getComputedStyle(wasReason).marginTop;
    done.style.display = 'flex';
    reason.replaceWith(done);
    return;
  }
  (clone.querySelector('summary') || clone).appendChild(done);
}

// ── Focus ─────────────────────────────────────────────────────────────────
function healthFocusables(section) {
  return Array.from(section.querySelectorAll('button:not([disabled]), summary')).filter((el) => {
    if (el.getClientRects().length === 0 || el.closest('[data-row-leaving]')) return false;
    // Inside a closed fold is not on screen, whatever its box says; the fold's own
    // summary is. A focus sent there silently goes nowhere.
    const closed = el.closest('details:not([open])');
    return !closed || (el.tagName === 'SUMMARY' && el.parentElement === closed);
  });
}

function readHealthFocus(section) {
  const active = section.ownerDocument.activeElement;
  if (!active || active === section || !section.contains(active)) return null;
  const list = healthFocusables(section);
  return { active, row: active.closest(HEALTH_ROW), list, index: list.indexOf(active) };
}

function focusFirstAlive(candidates) {
  for (const el of candidates) {
    if (el && el.isConnected && !el.disabled && el.getClientRects().length > 0 && !el.closest('[data-row-leaving]')) {
      el.focus({ preventScroll: true });
      if (el.ownerDocument.activeElement === el) return true;
    }
  }
  return false;
}

// The pressed control can leave under the keyboard. Its row's outcome takes the
// focus first, so a screen reader is on the sentence; failing that, the next
// control in reading order, then the one before it, then Rescan. Never <body>.
function keepHealthFocus(section, focus) {
  if (!focus) return;
  const doc = section.ownerDocument;
  const now = doc.activeElement;
  const body = !now || now === doc.body;
  const stranded = now === focus.active && !!now.closest('[data-row-leaving]');
  if (!body && !stranded) return;
  // A control that is only waiting keeps its place (shared/morph.js gives it
  // focus back the moment it is enabled again).
  const waiting = section.__morphWaiting;
  if (waiting && waiting.isConnected && !waiting.closest('[data-row-leaving]')) return;
  section.__morphWaiting = null;
  const done = focus.row && focus.row.isConnected ? focus.row.querySelector('.dm-row-done') : null;
  if (done) { done.focus({ preventScroll: true }); return; }
  // A question or plan that closed with nothing to say hands back to what opened it.
  if (focus.row && /^(confirm|plan)$/.test(focus.row.getAttribute('data-row-key') || '') && focusHealthOpener(section)) return;
  const unpaid = (el) => !healthIsPaid(el);
  const after = (focus.index >= 0 ? focus.list.slice(focus.index + 1) : focus.list).filter(unpaid);
  const before = (focus.index >= 0 ? focus.list.slice(0, focus.index).reverse() : []).filter(unpaid);
  if (!focusFirstAlive(after.concat(before))) focusFirstAlive(healthNextTargets(section));
}

// A button that spends money: the AI chip, or the first choice's paid primary.
function healthIsPaid(el) {
  return !!(el && el.classList && (el.classList.contains('btn-ai') || el.classList.contains('kit-btn-paid')));
}

function onHealthRowCollapse(el) {
  // The whole space it gives back: its margins and the column's gap as well.
  const cs = getComputedStyle(el);
  const parentGap = el.parentElement ? parseFloat(getComputedStyle(el.parentElement).rowGap) || 0 : 0;
  healthFloor.reserve(el.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0) + parentGap);
  const doc = el.ownerDocument;
  if (!el.contains(doc.activeElement)) return;
  const section = el.closest('.dm-health');
  if (!section) return;
  // A question or a plan closing gives focus back to what opened it.
  if (/^(confirm|plan)$/.test(el.getAttribute('data-row-key') || '') && focusHealthOpener(section)) return;
  const list = healthFocusables(section);
  const unpaid = (c) => !healthIsPaid(c);
  const following = list.filter((c) => unpaid(c) && el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
  const preceding = list.filter((c) => unpaid(c) && el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING).reverse();
  focusFirstAlive(following.concat(preceding));
}

// What opened it; if that has gone, the first of the section's own actions. Never a
// door out of the section, such as Change model.
function focusHealthOpener(section) {
  return focusFirstAlive([
    findHealthControl(section, state.pressOpener),
    ...healthNextTargets(section),
  ]);
}

// WHERE FOCUS GOES WHEN WHAT YOU PRESSED HAS GONE: the next thing in the lane you were in,
// then the other free-of-charge lane, then Check again. Never a button that spends money.
function healthNextTargets(section) {
  const free = /^(group:(missingBacklinks|folderPrefixLinks|summaryLinkSections|brokenLinks|indexDrift)|lane:free)$/.test(state.pressAnchor || '');
  const lanes = free ? ['lane:free', 'lane:decision'] : ['lane:decision', 'lane:free'];
  const inLane = (l) => Array.from(section.querySelectorAll('.dm-lane[data-row-key="' + l + '"] button, .yh-lane[data-row-key="' + l + '"] button'));
  return [...inLane(lanes[0]), ...inLane(lanes[1]), section.querySelector('#dm-rescan-btn')];
}

function onHealthRowRemoved() {
  healthFloor.release();
}

// A question the user cannot see is the v3.91.0 defect again, so this is the one
// place the page may scroll by itself, and only when almost none of it shows.
function onHealthRowOpen(el, height) {
  const key = el.getAttribute('data-row-key') || '';
  if (key !== 'confirm' && key !== 'plan' && key.indexOf('outcome:') !== 0) return;
  const top = el.getBoundingClientRect().top;
  // A row leaving above it is about to give that space back.
  let shown = top;
  for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
    if (s.hasAttribute('data-row-leaving') || s.getAttribute('data-row-key') === 'confirm') shown -= s.getBoundingClientRect().height;
  }
  if (shown < window.innerHeight - 96) return;
  const scroller = document.getElementById('main');
  if (scroller && scroller.scrollHeight > scroller.clientHeight) scroller.scrollTop += Math.min(height, top + height - window.innerHeight + 16);
}

// ── Filing an outcome ─────────────────────────────────────────────────────
const HEALTH_FREE_GROUPS = new Set(['missingBacklinks', 'folderPrefixLinks', 'summaryLinkSections', 'brokenLinks', 'indexDrift']);

// Does this row still stand? The lanes draw exactly what this says.
function healthGroupAlive(key) {
  const r = state.health;
  if (key === 'compare') return true;
  if (key === 'aiOrphans') return (r.orphans || []).length > 0;
  if (key === 'aiBroken') return (r.brokenLinks || []).length > 0;
  if (key === 'spelling') return liveBatchPairs().length > 0 || state.busyKey === 'semanticMerge';
  if (key === 'duplicates') { const s = activeSemanticScan(); return !!s && (s.walkWaiting > 0 || s.pairs.some((p) => p.status === 'open')); }
  if (key === 'dismissed') return Number(r.dismissedRecords) > 0;
  if (key === 'changes') return recentChangeCount() > 0;
  if (key === 'brokenLinks') return (r.brokenLinks || []).some((i) => i.suggestedTarget);
  if (key === 'brokenLinksOpen') return (r.brokenLinks || []).some((i) => !i.suggestedTarget);
  return Array.isArray(r[key]) && r[key].length > 0;
}

// Where something opened by, or filed on, a row now lives. When the row has gone, its
// lane's head, which stays for as long as it has something to say.
function healthStackHome(anchor) {
  const a = anchor || 'quick';
  if (a === 'quick' || !state.health) return 'quick';
  if (a.indexOf('lane') === 0) return a;
  if (a.indexOf('issue:') === 0) {
    const cut = a.indexOf(':', 6);
    const list = state.health[a.slice(6, cut)];
    const want = a.slice(cut + 1);
    // Its row is drawn only in the open Health drawer: with that drawer shut, what it
    // has to say goes to the end of Your choices, where it can be read.
    const type = a.slice(6, cut);
    const shown = typeof healthDrawer !== 'undefined' && !!healthDrawer && isCurrentReader(healthDrawer.epoch) && (healthDrawer.key === type || (type === 'brokenLinks' && healthDrawer.key === 'brokenLinksOpen'));
    return shown && ((Array.isArray(list) && list.some((i) => JSON.stringify(i) === want)) || (state.leftRows && state.leftRows[a])) ? a : 'lane-end:decision';
  }
  if (a.indexOf('change:') === 0) {
    const id = a.slice(7);
    return Array.isArray(state.changeRecords) && state.expandedGroups.has('changes') &&
      state.changeRecords.some((c) => c.id === id) ? a : 'quick';
  }
  if (a.indexOf('restore:') === 0) {
    const want = a.slice(8);
    // Brought back, it has left the Left as is list: what it says stays in that list's
    // drawer while it is open, else under the Left as is row (never hidden).
    if (!state.expandedGroups.has('dismissed')) return 'quiet:left';
    return Array.isArray(state.dismissedRecords) && state.dismissedRecords.some((r) => JSON.stringify(r) === want) ? a : 'drawer:left';
  }
  if (a.indexOf('group:') === 0) {
    const key = a.slice(6);
    if (key === 'spelling' || healthGroupAlive(key)) return a;
    return key.indexOf('ai') === 0 ? 'group:compare' : (HEALTH_FREE_GROUPS.has(key) ? 'lane-end:free' : 'lane-end:decision');
  }
  return 'quick';
}

// Applied the moment the server said so: figures tick and the row leaves now,
// rather than after a whole-tree rescan that takes 18 s on a large domain. The
// rescan that follows is the truth and overwrites this.
function dropIssuesLocally(drop) {
  const report = state.health;
  if (!report || !drop) return;
  if (drop.type) {
    const list = report[drop.type];
    if (Array.isArray(list)) {
      if (drop.issue) {
        const want = JSON.stringify(drop.issue);
        report[drop.type] = list.filter((i) => JSON.stringify(i) !== want);
      } else if (drop.type === 'brokenLinks') report[drop.type] = list.filter((i) => !i.suggestedTarget);
      else report[drop.type] = [];
    }
  }
  if (drop.dismissed) {
    if (report.counts && Number.isInteger(report.counts.dismissed)) report.counts.dismissed += 1;
    if (Number.isInteger(report.dismissedRecords)) report.dismissedRecords += 1;
  }
  if (drop.undoLeft) {
    const l = drop.undoLeft;
    if (Array.isArray(report[l.type])) report[l.type].splice(Math.min(l.absIndex, report[l.type].length), 0, l.issue);
    if (report.counts && Number.isInteger(report.counts.dismissed)) report.counts.dismissed = Math.max(0, report.counts.dismissed - 1);
    if (Number.isInteger(report.dismissedRecords)) report.dismissedRecords = Math.max(0, report.dismissedRecords - 1);
    if (state.leftRows) delete state.leftRows[l.key];
    state.dismissedRecords = state.expandedGroups.has('dismissed') ? state.dismissedRecords : null;
  }
  if (drop.restored) {
    if (Number.isInteger(report.dismissedRecords)) report.dismissedRecords = Math.max(0, report.dismissedRecords - 1);
    if (Array.isArray(state.dismissedRecords)) {
      const want = JSON.stringify(drop.restored);
      state.dismissedRecords = state.dismissedRecords.filter((r) => JSON.stringify(r) !== want);
    }
  }
}

// The trace is one line in its lane's head. Only what an action names for it goes
// there; the whole sentence is on the row or the line it belongs to.
function noteHealthTrace(note, owner) {
  if (note.tone === 'error' || !note.trace) return;
  state.healthTrace = { slug: owner, text: note.trace, lane: note.lane || 'free', at: new Date().toISOString() };
}

function takeHealthNote(token) {
  const note = state.rowNote;
  if (!note) return;
  state.rowNote = null;
  // AN OUTCOME BELONGS TO THE DOMAIN IT RAN ON. The user can be on another one by now,
  // or have left and come back, and then there is no row to hold it on: it waits as a
  // line for when that domain is on screen. Nothing of it touches the report on screen.
  const from = state.rowNoteFrom || {};
  state.rowNoteFrom = null;
  const owner = from.slug || state.activeSlug;
  if (owner !== state.activeSlug || (from.token !== undefined && from.token !== token)) {
    const line = Object.assign({}, note, { key: 'quick', slug: owner, at: Date.now(), held: false, drop: null });
    if (owner === state.activeSlug) noteHealthTrace(note, owner);
    if (owner === state.activeSlug) { state.rowOutcomes.quick = line; state.healthLive = note.text; }
    else (state.rowAway[owner] || (state.rowAway[owner] = {})).quick = line;
    return;
  }
  const key = note.key || state.pressAnchor || 'quick';
  // Left as is, this moment: the row keeps its place and says so.
  if (note.left) {
    state.leftRows[key] = Object.assign({ slug: owner, key, arming: true }, note.left);
    // The last one in its row: nothing is left to walk down, and a row reading 0 is not a
    // row. It stays while its outcome is read, then goes. Left as is has it from here.
    if (note.left.lastInGroup) {
      setTimeout(() => {
        for (const k of Object.keys(state.leftRows)) {
          if (state.leftRows[k].group === note.left.group) delete state.leftRows[k];
        }
        if (isCurrentMount(token)) render(token);
      }, HEALTH_EMPTY_ROW_MS);
    }
    // A second press of a double click lands where Undo now stands. It arms a moment later.
    setTimeout(() => {
      const l = state.leftRows[key];
      if (l && l.arming) { l.arming = false; if (isCurrentMount(token)) render(token); }
    }, 500);
    state.healthLive = note.text;
    if (note.drop) dropIssuesLocally(note.drop);
    return;
  }
  if (note.drop && note.drop.undoLeft) {
    state.rowArming[key] = true;
    setTimeout(() => { delete state.rowArming[key]; if (isCurrentMount(token)) render(token); }, 500);
  }
  const outcome = Object.assign({}, note, { key, slug: owner, at: Date.now(), held: note.held === true });
  // AN ANSWER IS ANSWERED WHERE IT WAS GIVEN. Whoever pressed Apply or the yes of
  // a question has their pointer on that card, and either can be hundreds of
  // pixels tall at phone width, so the row or line it belongs to may be off-screen.
  // The card says so, is held, and leaves; a line takes over as it goes, and stays.
  const answered = planLeaving ? 'plan' : (state.confirm && state.confirm.busy ? 'confirm' : null);
  planLeaving = false;
  // A question answered in the Health drawer (Undo a change): nothing there holds a
  // leaving card (row-motion runs on the page), so the card itself is drawn answered —
  // its sentence where its buttons were, under the pointer — for the same moment, then
  // the line takes over. Without it the drawer said nothing for a second.
  const inDrawer = answered === 'confirm' && typeof document !== 'undefined' && typeof document.querySelector === 'function' &&
    !!document.querySelector('#reader-root .kit-drawer #dm-confirm-yes');
  if (inDrawer && note.tone !== 'error') {
    const card = { anchor: state.confirm.anchor, title: state.confirm.title, body: state.confirm.body, warn: state.confirm.warn, text: note.text };
    state.drawerAnswered = card;
    if (!outcome.held) outcome.notBefore = outcome.at + HEALTH_HOLD_MS;
    setTimeout(() => {
      if (state.drawerAnswered === card) state.drawerAnswered = null;
      if (isCurrentMount(token)) render(token);
    }, HEALTH_HOLD_MS);
  }
  if (answered && note.tone !== 'error' && !inDrawer) {
    const onCard = { key: answered, slug: state.activeSlug, at: outcome.at, held: true, tone: note.tone, text: note.text };
    state.rowOutcomes[answered] = onCard;
    if (!outcome.held) outcome.notBefore = outcome.at + HEALTH_HOLD_MS;
    // The card goes first, then the row it belongs to: otherwise the row above it
    // closes under the pointer while the answer is still being read.
    else outcome.lingerMs = healthRowCollapseMs();
    setTimeout(() => {
      if (state.rowOutcomes[answered] === onCard) delete state.rowOutcomes[answered];
      if (isCurrentMount(token)) render(token);
    }, HEALTH_HOLD_MS);
  }
  state.rowOutcomes[key] = outcome;
  state.healthLive = note.text;
  noteHealthTrace(note, owner);
  if (state.confirm && state.confirm.busy) state.confirm = null;
  if (note.drop) dropIssuesLocally(note.drop);
  if (outcome.held) {
    setTimeout(() => {
      if (state.rowOutcomes[key] !== outcome) return;
      delete state.rowOutcomes[key];
      if (isCurrentMount(token)) render(token);
    }, HEALTH_HOLD_MS);
  }
}

// Which outcome draws under which row, and where a question opened by a row that
// has since gone now lives. Derived on every paint, so nothing can be stranded.
function placeHealthStack() {
  if (state.confirm) state.confirm.anchor = healthStackHome(state.confirm.anchor || state.pressAnchor);
  if (state.pendingPlan) state.pendingPlan.anchor = healthStackHome(state.pendingPlan.anchor || state.pressAnchor);
  const lines = {};
  for (const key of Object.keys(state.rowOutcomes)) {
    const o = state.rowOutcomes[key];
    if (o.slug !== state.activeSlug) {
      if (!o.held) (state.rowAway[o.slug] || (state.rowAway[o.slug] = {}))[key] = o;
      delete state.rowOutcomes[key];
      continue;
    }
    if (o.held || (o.notBefore && o.notBefore > Date.now())) continue;
    lines[healthStackHome(key)] = o;
  }
  state.rowLines = lines;
}

// ── After the paint ───────────────────────────────────────────────────────
let confirmOnScreen = null;
// A QUESTION HAS TO BE SEEN BEFORE IT CAN BE ANSWERED. It opens under the pressed row and the page
// may scroll to show it, so a double tap on the row can land on Yes, which spends or deletes. A
// press in its first moments is that accident, never an answer: nobody reads it that fast.
const CONFIRM_ANSWER_AFTER_MS = 350;
let confirmOpenedAt = 0;
function questionJustOpened() { return Date.now() - confirmOpenedAt < CONFIRM_ANSWER_AFTER_MS; }
let planLeaving = false;

function findHealthControl(section, key) {
  if (!key) return null;
  if (key.charAt(0) === '#') return section.querySelector(key);
  return Array.from(section.querySelectorAll('button')).find((b) => healthMorphKey(b) === key) || null;
}

// A question takes focus when it opens, on Cancel: holding Enter must not answer
// it. When it closes, focus returns to what opened it.
function moveHealthFocusForQuestion() {
  const section = document.querySelector('.dm-health');
  const c = state.confirm;
  if (c === confirmOnScreen) return;
  const was = confirmOnScreen;
  confirmOnScreen = c;
  confirmOpenedAt = c && !c.busy ? Date.now() : 0;
  if (!section) return;
  if (c && !c.busy) {
    // A question asked inside the Health drawer (Undo a change) is answered there.
    const cancel = section.querySelector('#dm-confirm-no') || document.querySelector('#reader-root #dm-confirm-no');
    if (cancel) cancel.focus({ preventScroll: true });
    state.healthLive = 'A question appeared: ' + c.title;
    return;
  }
  if (!c && was) {
    const opener = findHealthControl(section, state.pressOpener);
    if (opener && !opener.disabled) opener.focus({ preventScroll: true });
  }
}

function applyPressLocks() {
  if (!state.busyKey && !state.healthLoading && state.rowBusy.size === 0 && !(state.confirm && state.confirm.busy)) { state.pressLocks = {}; return; }
  const section = document.querySelector('.dm-health');
  if (!section) return;
  // A press in the Health drawer (Undo's question, Leave as is) holds its width there too.
  const drawer = document.querySelector('#reader-root .kit-drawer');
  for (const key of Object.keys(state.pressLocks)) {
    if (key.indexOf('@reason:') === 0) {
      const r = section.querySelector('.yh-row[data-group-key="' + key.slice(8) + '"] .yh-text .yh-reason');
      if (r) r.style.minHeight = state.pressLocks[key] + 'px';
      continue;
    }
    const btn = findHealthControl(section, key) || (drawer ? findHealthControl(drawer, key) : null);
    // min-width as well: in a row's end at phone width (B-5, flex 0 1 auto) the width
    // alone was shrunk back to the shorter busy label's (measured 175 → 133 px).
    if (btn && btn.getAttribute('aria-disabled') === 'true') { btn.style.width = state.pressLocks[key] + 'px'; btn.style.minWidth = state.pressLocks[key] + 'px'; }
  }
}

// A running action is announced when it starts, and a finished one that filed no
// outcome (a scan: its result is its card) when it ends.
let busyAnnounced = null;
function announceHealthBusy() {
  const key = state.busyKey;
  if (key === busyAnnounced) return;
  if (key) state.healthLive = busyRingLabel(key);
  // Only what is true: a plan is ready, or the running label comes down. "Finished"
  // said nothing, and it was said of a plan just thrown away.
  else if (state.healthLive === busyRingLabel(busyAnnounced)) state.healthLive = state.pendingPlan ? 'Nothing is written yet.' : '';
  busyAnnounced = key;
}

// While its question is open, the control that asked stays visibly pressed. Set
// after the paint, like the width lock: the markup is the same either way.
function markHealthOpener() {
  const section = document.querySelector('.dm-health');
  if (!section) return;
  const asking = (state.confirm && !state.confirm.busy) || state.pendingPlan;
  const opener = asking ? findHealthControl(section, state.pressOpener) : null;
  if (opener && !opener.disabled) opener.setAttribute('aria-expanded', 'true');
}

function beforeHealthPaint(token) {
  // What happened while this domain was off screen, or the view was left.
  const away = state.rowAway[state.activeSlug];
  if (away) {
    delete state.rowAway[state.activeSlug];
    state.rowOutcomes = Object.assign({}, away, state.rowOutcomes);
  }
  takeHealthNote(token);
  placeHealthStack();
}

// The duplicate quote is read when its row is on screen: see activeSemanticQuote.
let compareObserver = null;
let compareWatched = null;
function quoteWhenVisible() {
  if (typeof document === 'undefined' || !state.aiAvailable || state.busyKey || compareAll.running(state.activeSlug)) return;
  const el = document.querySelector('.dm-health [data-group-key="compare"]');
  if (!el) return;
  const q = activeSemanticQuote();
  const scan = activeSemanticScan();
  if (state.semanticQuoteLoading || (scan && scan.counting)) return;
  // Figures that have moved under the quote want a new one; a quote that failed is not retried by itself.
  const moved = q && scan && scan.coverage && q.forNext !== scan.coverage.next && !(q.est && q.est.error);
  if (q && !q.stale && !moved) return;
  const r = el.getBoundingClientRect();
  if (r.bottom > 0 && r.top < window.innerHeight && r.height > 0) {
    if (compareObserver) { compareObserver.disconnect(); compareWatched = null; }
    Promise.resolve().then(() => loadSemanticQuote(state.activeSlug, myMountToken)).catch(reportAsyncActionFailure);
    return;
  }
  if (typeof IntersectionObserver === 'undefined' || compareWatched === el) return;
  if (compareObserver) compareObserver.disconnect();
  compareObserver = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) quoteWhenVisible();
  });
  compareObserver.observe(el);
  compareWatched = el;
}

async function loadSemanticQuote(slug, token) {
  if (state.semanticQuoteLoading || slug !== state.activeSlug) return;
  state.semanticQuoteLoading = true;
  render(token);
  try {
    const asked = activeSemanticScan() && activeSemanticScan().coverage ? activeSemanticScan().coverage.next : null;
    const est = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/estimate');
    if (slug === state.activeSlug) state.semanticQuote = { slug, est, forNext: asked === null ? est.nextPairs : asked };
    if (state.cache) (state.cache[slug] || (state.cache[slug] = {})).quote = { slug, est, forNext: asked === null ? est.nextPairs : asked };
  } catch (err) {
    if (slug === state.activeSlug) state.semanticQuote = { slug, est: { error: plainError(err) } };
  } finally {
    state.semanticQuoteLoading = false;
  }
  if (isCurrentMount(token)) render(token);
}

/**
 * While the duplicate row is working out the cost, ask the server once a second how
 * far its pass over the page names is (GET semantic-dupes/progress: free, starts
 * nothing). Stops by itself when the row no longer waits.
 */
let countProgressTimer = null;
function watchCountProgress() {
  const s = activeSemanticScan();
  const waiting = state.busyKey === 'semanticDupesEstimate' || (!!state.semanticQuoteLoading) || !!(s && s.counting);
  const slug = state.activeSlug;
  if (!waiting || !slug) {
    if (countProgressTimer) { clearInterval(countProgressTimer); countProgressTimer = null; }
    if (state.countProgress) state.countProgress = null;
    return;
  }
  if (countProgressTimer) return;
  const token = myMountToken;
  countProgressTimer = setInterval(whileVisible(() => {
    if (!isCurrentMount(token) || slug !== state.activeSlug) { clearInterval(countProgressTimer); countProgressTimer = null; return; }
    fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/progress').then((p) => {
      if (!p || !p.counting || slug !== state.activeSlug || !countProgressTimer) return;
      const before = state.countProgress && state.countProgress.percent;
      state.countProgress = { slug, percent: Number(p.percent) || 0 };
      if (before !== state.countProgress.percent) render(token);
    }).catch(() => { /* progress is optional */ });
  }), 1000);
}

function afterHealthPaint() {
  // First: a question the drawer holds must be in it before focus looks for it.
  refreshHealthDrawer();
  watchCountProgress();
  reviewDesk.afterPaint();
  compareAll.afterPaint(activeSemanticScan() && activeSemanticScan().coverage);
  quoteWhenVisible();
  applyPressLocks();
  markHealthOpener();
  moveHealthFocusForQuestion();
  announceHealthBusy();
  paintHealthLive();
  keepHealthDrawerFocus();
}

// FOCUS NEVER LANDS ON BODY INSIDE THE DRAWER EITHER. A question answered there
// (Undo a change) closes, and its control is replaced: focus goes to that row's
// own control if it is still there, else to the drawer's title.
function keepHealthDrawerFocus() {
  if (!healthDrawer || !isCurrentReader(healthDrawer.epoch) || typeof document === 'undefined') return;
  const act = document.activeElement;
  // Parked on the title only while the pressed row's control was still arming.
  const parked = !!(act && act.id === 'kit-drawer-title' && healthDrawer.pressedRow);
  if (act && act !== document.body && !parked) return;
  const root = document.getElementById('reader-root');
  if (!root) return;
  const id = state.pressOpener && state.pressOpener.indexOf('change:') === 0 ? state.pressOpener.slice(7) : null;
  let back = null;
  if (id) for (const b of root.querySelectorAll('[data-change-id]')) if (b.getAttribute('data-change-id') === id && !b.disabled) back = b;
  if (!back && healthDrawer.pressedRow) {
    for (const r of root.querySelectorAll('[data-row-key]')) {
      if (r.getAttribute('data-row-key') !== healthDrawer.pressedRow) continue;
      back = r.querySelector('button:not([disabled])');
      if (back) break;
    }
    if (back) healthDrawer.pressedRow = null;
  }
  if (!back && parked) return;
  if (!back) back = root.querySelector('#kit-drawer-title');
  if (back) back.focus({ preventScroll: true });
}

function paintHealthLive() {
  const live = document.querySelector('.dm-health-live');
  if (live && live.textContent !== (state.healthLive || '')) live.textContent = state.healthLive || '';
}

// One press: the width it had, the row it belongs to, and the old outcomes it
// makes stale. A failure stays until something is done at its own row.
function noteHealthPress(btn) {
  const key = healthMorphKey(btn);
  if (key && typeof btn.getBoundingClientRect === 'function') state.pressLocks[key] = btn.getBoundingClientRect().width;
  // The pressed row's reason line keeps its height while it works: at phone width a
  // shorter reading ("Comparing…") took two lines out from above the question under it.
  const hostRow = typeof btn.closest === 'function' ? btn.closest('.yh-row[data-group-key]') : null;
  const reason = hostRow && hostRow.querySelector('.yh-text .yh-reason');
  if (reason && typeof reason.getBoundingClientRect === 'function') state.pressLocks['@reason:' + hostRow.getAttribute('data-group-key')] = reason.getBoundingClientRect().height;
  let anchor = null;
  const fold = typeof btn.closest === 'function' ? btn.closest('[data-group-key]') : null;
  if (btn.id === 'dm-repair-all-btn') anchor = 'lane:free';
  else if (fold && (btn.classList.contains('dm-group-fixall-btn') || btn.classList.contains('dm-quick-btn') ||
      btn.id === 'dm-semantic-merge-btn' || btn.id === 'dm-semantic-reset-btn')) anchor = 'group:' + fold.dataset.groupKey;
  if (anchor) { state.pressAnchor = anchor; state.pressOpener = key; }
  // Check again is the end of this round: what was left as is has been said.
  if (btn.id === 'dm-rescan-btn') { state.leftRows = {}; state.healthTrace = null; }
  if (typeof btn.getBoundingClientRect === 'function') {
    healthPressY = pageY(btn);
    const section = btn.closest('.dm-health');
    if (section) releaseHeldRows(section, (el) => pageY(el) > healthPressY, healthRowKey);
  }
  for (const k of Object.keys(state.rowOutcomes)) {
    const o = state.rowOutcomes[k];
    if (o.held) continue;
    if (o.tone !== 'error' || k === anchor) delete state.rowOutcomes[k];
  }
}

function resetHealthPressRule() {
  // Not the outcomes: a failure stays until acted on, and a line says what happened.
  // Each waits with its own domain. A pending note stays too: its action is still running.
  for (const k of Object.keys(state.rowOutcomes)) {
    const o = state.rowOutcomes[k];
    if (!o.held && o.slug) (state.rowAway[o.slug] || (state.rowAway[o.slug] = {}))[k] = o;
  }
  state.rowOutcomes = {};
  state.rowLines = {};
  state.drawerAnswered = null;
  state.rowBusy = new Set();
  state.pressAnchor = null;
  state.pressOpener = null;
  state.pressLocks = {};
  state.leftRows = {};
  state.healthTrace = null;
  state.healthLive = '';
  healthPressY = null;
  confirmOnScreen = null;
  planLeaving = false;
  healthFloor.reset();
  if (healthSettleTimer) { clearTimeout(healthSettleTimer); healthSettleTimer = null; }
}

// Everything that can sit under a row, in one order: the question, then the plan,
// then what happened. Each of them is below the pressed control, so none of them
// can move it. What is running says so on the control itself.
function renderAnchorStack(anchor, crossMountBusy) {
  const here = (o) => o && o.anchor === anchor;
  return (here(state.confirm) ? renderConfirmCard() : here(state.drawerAnswered) ? renderAnsweredCard(state.drawerAnswered) : '') +
    (here(state.pendingPlan) ? renderPendingPlan(crossMountBusy) : '') +
    (state.rowLines[anchor] ? renderOutcomeLine(state.rowLines[anchor]) : '');
}

function renderOutcomeLine(o) {
  const failed = o.tone === 'error';
  const cls = failed ? 'dm-outcome-failed' : (o.tone === 'info' ? 'dm-outcome-info' : 'dm-outcome-done');
  return '<div class="dm-outcome ' + cls + '" data-row-key="outcome:' + escapeHtml(o.key) + '">' +
      icon(failed ? 'alertCircle' : 'check', 14) +
      '<span class="dm-outcome-text">' + escapeHtml(o.text) + (failed ? renderErrorDetail(o.detail) : '') + '</span>' +
      (o.retry ? '<button class="btn btn-secondary btn-xs dm-outcome-retry" data-outcome-key="' + escapeHtml(o.key) + '">Try again</button>' : '') +
    '</div>';
}

// Identity for everything in the section that has one. A pair's key names its
// two pages in keep-then-delete order, so Flip reverses it: sorted here, a
// flipped pair is the same card with the same buttons, and focus stays on Flip.
function healthMorphKey(el) {
  if (el.id) return '#' + el.id;
  const a = (name) => el.getAttribute(name);
  if (a('data-row-key')) return 'row:' + a('data-row-key');
  if (a('data-group-key')) return 'group:' + a('data-group-key');
  if (a('data-action')) return 'action:' + a('data-action');
  if (a('data-fixall')) return 'fixall:' + a('data-fixall');
  if (a('data-dismiss-issue')) return 'dismiss:' + a('data-dismiss-type') + ':' + a('data-dismiss-issue');
  if (a('data-restore-key')) return 'restore:' + a('data-restore-key');
  if (a('data-change-id')) return 'change:' + a('data-change-id');
  if (a('data-outcome-key')) return 'retry:' + a('data-outcome-key');
  if (a('data-review')) return 'review';
  if (a('data-review-jump')) return 'review-jump:' + a('data-review-jump');
  if (a('data-review-key')) return 'review-panes';
  if (a('data-more-group')) return 'more:' + a('data-more-group');
  if (a('data-left-key')) return 'undo:' + a('data-left-key');
  return null;
}

function renderHealthPanel(domain, readonly) {
  // Stale-while-revalidate — LAYER 2, independent of LAYER 1 in
  // shouldKeepHealthOnReload. A report is usable here ONLY if it was
  // scanned for the domain being rendered; anything else is treated as if
  // there were no report at all. This layer is what makes it impossible to
  // paint one domain's issue counts under another's heading, and it must
  // keep working even if LAYER 1 is ever changed or forgotten.
  const usable = shouldKeepHealthOnReload(state.health, state.healthSlug, domain.slug);
  const revalidating = state.healthLoading && usable;

  // Only collapse to "Scanning…" when there is genuinely nothing to show.
  // A rescan behind a report we already have keeps that report on screen.
  if (state.healthLoading && !usable) {
    // ── THE SCAN'S PLACEHOLDER HOLDS THE CARD'S HEIGHT ──────────────────
    //
    // WHY THIS PANEL GETS A RESERVE AND NOT A CACHE, stated because the page
    // list beside it got the opposite treatment. `selectDomain` passes NO
    // keep flag to loadHealth, so a domain switch always clears the report —
    // and that is a SAFETY PROPERTY with a guard of its own
    // (scripts/test-next-loading-gate.js §7b), not an oversight: showing one
    // domain's issue counts under another's heading is a correctness bug,
    // and the figures here are ones a user acts on. So the report is genuinely
    // re-scanned on every switch, honestly says "Scanning…" while it is, and
    // what is removed is only the LAYOUT JUMP — measured at 89 px against a
    // filled card of 452 px (articles) and 333 px (projects), held for
    // 380-800 ms because GET /api/health/:domain is a whole-tree scan with no
    // cache (measured 753-788 ms on 3,445 pages, three consecutive calls).
    //
    // The `.dm-health-body` line itself is byte-pinned by that same suite as a
    // measured exemption from the delay-gate rule. Only the card around it
    // gains the reserved height.
    const reserve = state.reserve && state.reserve.health;
    return healthSection(renderCard(
        // ── THE CARD NO LONGER TITLES ITSELF (v3.64.2) ──────────────────
        // "⑤ Wiki health" is written directly above this card by
        // `healthSection`, at the same x and in the same face as the other
        // four section headings. A second "Wiki health" inside the card was
        // the same words twice, eight pixels apart. This branch has no
        // control in its head row either, so the row goes with the title.
        '<div class="dm-health-body">Scanning…</div>',
      { alias: 'dm', busy: true, minHeight: reserve }), 'Checking…');
  }
  if (state.healthError) {
    return healthSection(renderCard(
        // The title is the SECTION's (see the loading branch); this row
        // exists for its one control.
        // `usable` is the same predicate the readout branch uses: it is
        // true only when a report for THIS domain is in hand. A first
        // scan that failed leaves none, and this is the branch where the
        // old always-"Rescan" label was actually wrong.
        renderControlRow('<button class="btn btn-secondary" id="dm-rescan-btn">' + healthScanLabel(usable) + '</button>',
          { alias: 'dm' }) +
        // Third meaning of `.dm-health-body`, after the loading placeholder
        // above and the readout below: a runtime error. It is a STATE, so it
        // is renderStatus, and the server's message is the DETAIL rather than
        // being glued onto the end of our sentence with an em dash.
        renderStatus({ state: 'danger', title: 'Could not check this wiki', detail: state.healthError, support: errorDetailOf(state.healthError) ? DETAIL_PREFIX + errorDetailOf(state.healthError) : '' }),
      { alias: 'dm' }), 'Not checked yet');
  }
  const report = usable ? state.health : null;
  if (!report) return '';

  const total = totalOpenIssues(report);
  // MEDIUM-5 fix: a write against THIS domain started by an earlier,
  // already-abandoned mount that hasn't actually finished on disk yet.
  // Distinct from `state.busyKey` (this mount's OWN action, reset on unmount) —
  // this one tracks the real backend operation and survives remounts.
  const crossMountBusy = inFlightWriteSlugs.has(domain.slug);

  // WHEN IT WAS LOOKED AT, which is what a person asks. An unchanged wiki answers from
  // the scan cache with the older `scannedAt`, so a check used to go on saying "13 min
  // ago" straight after it had checked. `checkedAt` is the server's time of this answer.
  const lookedAt = report.checkedAt || report.scannedAt;
  const ageSpan = lookedAt
    ? '<span data-age-at="' + escapeHtml(lookedAt) + '" data-age-text>' + escapeHtml(relTime(lookedAt)) + '</span>' : '';
  // Scan details (the monitor in a fold, v3.65.0) is gone with the folds (B-5, B-7):
  // its page counts are the ring's total, its "checked" is the ring card's, and its
  // "left as is" is the Left as is row's count.

  // Same one-shot token as the page list's, same reason: a report that lands
  // after a 750 ms scan has missed the shell's arrival fade entirely, so it
  // fades in on the fill that replaced the placeholder — and only that one.
  const healthRevealKey = domain.slug + ':health';
  let healthRevealCls = '';
  if (state.reveal && state.reveal.key === healthRevealKey && !state.reveal.used) {
    state.reveal.used = true;
    healthRevealCls = ' content-reveal';
  }

  // What the section's one reading counts: every row with something to look at.
  const openPairs = (activeSemanticScan() ? activeSemanticScan().pairs : []).filter((p) => p.status === 'open').length + ((activeSemanticScan() || {}).walkWaiting || 0);
  const toLook = total + openPairs + (state.compareArrivals && state.compareArrivals.slug === domain.slug ? state.compareArrivals.count : 0);
  const reading = revalidating ? 'Checking…'
    : (lookedAt ? 'Checked ' + ageSpan + ' · ' : '') +
      (toLook === 0 ? 'nothing to look at' : (toLook === 1 ? '1 to look at' : toLook.toLocaleString('en-US') + ' to look at'));

  // ── YOUR BRAIN › HEALTH (B-4 … B-8): the ring, then ONE list ──────────────
  // The ring card, then Free repairs, Your choices, Not checked yet, and the two
  // quiet rows. views/domain/health-model.js decides what each says and which
  // button is the ONE primary; health-page.js draws it; every control keeps the
  // classes and ids this file's press rule and dispatch already answer to.
  return healthSection(renderYourBrainHealth(domain, report, readonly, crossMountBusy, revalidating, ageSpan, lookedAt, healthRevealCls,
    healthRescanButton(!!report, revalidating)), reading, true);
}

// Check again, on the ring card. aria-disabled while it runs, not disabled: a
// disabled control drops focus.
function healthRescanButton(hasReport, revalidating) {
  return '<button type="button" class="btn btn-secondary btn-xs" id="dm-rescan-btn"' +
    (revalidating ? ' aria-busy="true" aria-disabled="true"' : (state.busyKey ? ' disabled' : '')) + '>' +
    (revalidating ? buttonRingHtml() + ' Checking…' : healthScanLabel(hasReport)) + '</button>';
}

// The open pairs, the walk's waiting pages and the spelling batch: what the
// model needs from the semantic scan, read through LAYER 2 only.
function healthChoiceInputs(readonly) {
  const scan = activeSemanticScan();
  return {
    pairs: scan ? scan.pairs.filter((p) => p.status === 'open') : [],
    walkWaiting: (scan && scan.walkWaiting) || 0,
    batch: readonly || (scan && scan.holdSpelling) ? [] : liveBatchPairs(),
  };
}

// A control on a row while the report revalidates (Y-S1): drawn, never pressable.
const HOLD_ATTRS = ' disabled';

// Every button's state the same way: running (aria-busy, keeps focus), else
// disabled while anything else runs or the report is being re-read.
function stateAttrs(running, blocked) {
  return running ? ' aria-busy="true" aria-disabled="true"' : (blocked ? ' disabled' : '');
}

// The paid button on a choice (Suggest links / Find targets): the existing chip,
// its price ON it (a "…" skeleton while the estimate is read, Y-S2). As the view's
// ONE primary it wears the kit's paid-primary face, and focus still never moves
// onto it by itself (keepHealthFocus skips a paid button, healthIsPaid).
function healthPaidButton(row, primary, crossMountBusy, runsOn, hold) {
  let html = quickAiButton(row.action, row.aiLabel, state.busyKey || (hold ? 'hold' : null), crossMountBusy, runsOn);
  if (state.estimates[row.action] === 'loading') html = html.replace('<span class="cur-action-cost dm-quick-cost">…</span>', '<span class="cur-action-cost dm-quick-cost yh-cost-sk" aria-label="working out the cost"><span class="yh-sk-bar" aria-hidden="true"></span></span>');
  // The primary face is the kit's paid primary (`kit-btn-paid`), never a restyled
  // btn-ai; focus logic treats both as paid (healthIsPaid).
  // v4.11.2 (audit A5): ONE AI-paid construction — with a known price the
  // primary is the kit's own `button({paid})` (its label and cost segments,
  // the kit's price format), carrying the row's action and its states; only
  // the running ring and the "…" skeleton keep the chip's own markup.
  const est = state.estimates[row.action];
  const running = state.busyKey === row.action + 'Plan' || state.busyKey === row.action + 'Scan' || state.busyKey === row.action + 'Estimate';
  if (primary && !running && est && est !== 'loading' && !est.error && typeof est.estimatedUsd === 'number' && est.estimatedUsd >= 0) {
    const off = !!(state.busyKey || hold || crossMountBusy);
    const noKey = aiActionDisabledAttrs(runsOn, 'dm-quick-runs-on');
    const kit = kitButton({ kind: 'primary', size: 'sm', label: row.aiLabel, paid: { usd: est.estimatedUsd }, disabled: off, attrs: { 'data-action': row.action } });
    // The row's behaviour class (the click handler and focus slots read it) and
    // the no-key description, added to the kit's markup, never a new face.
    return kit.replace('class="btn btn-primary btn-xs kit-btn kit-btn-paid"', 'class="btn btn-primary btn-xs kit-btn kit-btn-paid dm-quick-btn"')
      .replace('<button type="button"', '<button type="button"' + (off ? '' : noKey));
  }
  return primary ? html.replace('class="btn btn-ai ', 'class="btn btn-primary kit-btn-paid ') : html;
}

function healthReviewButton(row, primary, hold, crossMountBusy) {
  const face = primary ? 'btn-primary btn-xs' : 'btn-secondary btn-xs';
  const blocked = hold || !!state.busyKey || (row.kind !== 'pairs' && crossMountBusy);
  if (row.kind === 'pairs') {
    return '<button type="button" class="btn ' + face + ' dm-review-btn" data-review="1"' + stateAttrs(false, blocked) + '>Review…</button>';
  }
  const running = row.key === 'spelling' ? state.busyKey === 'semanticMerge' : state.busyKey === 'group:' + row.key;
  return '<button type="button" class="btn ' + face + ' yh-review-btn" data-health-open="' + row.key + '"' + stateAttrs(running, blocked && !running) + '>' +
    (running ? buttonRingHtml() + ' Merging…' : 'Review…') + '</button>';
}

// Who reads the Recent changes: the open list, and Pro's Last time column (y7),
// which drew "—" on every row while the list stayed shut (it was never read).
function changeRecordsWanted() {
  return state.expandedGroups.has('changes') || isPro();
}

// Pro's Last time cell: the newest Recent change of that check on THIS computer.
function lastTimeHtml(key) {
  const last = lastTimeOf(key, state.changeRecords);
  if (!last) return NONE_HERE;
  return escapeHtml(last.verb) + ' <span data-age-at="' + escapeHtml(last.at) + '" data-age-text>' + escapeHtml(relTime(last.at)) + '</span>';
}

// The checks Pro lists as "Clear" when nothing is open (y7), by lane.
const PRO_CLEAR_FREE = [
  ['missingBacklinks', 'Pages missing a link back'], ['folderPrefixLinks', 'Links written with a folder name'],
  ['summaryLinkSections', 'Summaries with untidy link lists'], ['brokenLinks', 'Broken links with a known target'],
  ['indexDrift', 'The page list is out of date'],
];
const PRO_CLEAR_CHOICE = [
  ['duplicates', 'Two pages may be the same'], ['crossFolderDupes', 'Same name in two folders'],
  ['hyphenVariants', 'Nearly the same name'], ['orphans', 'Pages nothing links to'], ['brokenLinksOpen', 'Links to pages that don’t exist'],
];

function renderYourBrainHealth(domain, report, readonly, crossMountBusy, revalidating, ageSpan, lookedAt, revealCls, rescan) {
  const pro = isPro();
  const hold = !!revalidating;
  const inputs = healthChoiceInputs(readonly);
  const tally = healthTally(report, inputs);
  const free = freeRows(report);
  const choices = choiceRows(report, inputs);
  const scope = freeRepairScope(report);
  const primary = healthPrimary({ readonly, choiceRows: choices, repairPages: scope.types.length ? scope.pages : 0 });
  const runsOn = state.aiRunsOn || (state.aiAvailable ? null : { job: 'wiki-health', needsKey: true });

  // ── The ring card (B-4) ──
  const checked = revalidating ? 'checking…' : (lookedAt ? 'checked ' + ageSpan : '');
  const html = [ringCard({
    tally, legend: ringLegend(tally), revalidating,
    checkedHtml: HEALTH_INFO.btn + checked,
    // Pro adds what the app knows about the run: how many checks. The time a scan
    // took is not in the report, so it is not claimed (y7 shows "· 0.7 s").
    proLine: pro ? HEALTH_CHECKS.length + ' checks' : '',
    rescanHtml: rescan,
  }) + HEALTH_INFO.panel];

  html.push(renderAnchorHere('quick', crossMountBusy));
  if (crossMountBusy && !state.busyKey) html.push(renderStatus({ state: 'attention', title: 'An earlier fix on this domain is still running. Wait for it to finish before starting another.' }));
  if (readonly) html.push(renderMirrorNote());

  const proCells = (row) => (pro ? { affects: affectsText(row), lastHtml: lastTimeHtml(row.key) } : null);
  const clearRow = (key, title) => healthRow({ key: 'clear-' + key, icon: 'page', title, clear: true, pro: { affects: '', lastHtml: lastTimeHtml(key) } });
  const nothing = free.length === 0 && choices.length === 0;
  // Simple: each lane is its own card. Pro (y7): ONE table, every lane a sub-head.
  const lanes = [];

  // ── Free repairs (B-5a) ──
  if (!nothing || pro || state.healthTrace) {
    const rows = free.map((r) => { const rowHtml = healthRow({
      key: r.key, icon: r.icon, title: r.title, reason: r.reason, pro: proCells(r),
      buttonHtml: r.preview && !readonly ? actionChip({
        action: 'indexPlan', alias: 'dm',
        attrs: stateAttrs(state.busyKey === 'indexRebuildPlan', hold || !!state.busyKey || crossMountBusy),
        leadHtml: state.busyKey === 'indexRebuildPlan' ? buttonRingHtml() : '',
        label: state.busyKey === 'indexRebuildPlan' ? 'Working it out…' : 'Preview the rebuild',
      }) : '',
      open: { key: r.key, label: 'Show what ' + r.title.toLowerCase() + ' lists' },
      afterHtml: renderAnchorHere('group:' + r.key, crossMountBusy),
    });
    // A free type repaired from its drawer (the drawer closes on the press, B-8): its row
    // answers at once and stays at work until the outcome lands on it (the press rule).
    // The row is aria-busy and its icon is the working ring, in the icon's own 28 px box,
    // so the answer takes no room: a button there grew the row by 28 px at phone width.
    return state.busyKey !== 'group:' + r.key ? rowHtml : rowHtml.replace('<li class="yh-row', '<li aria-busy="true" class="yh-row')
      .replace(/<span class="yh-ic">[\s\S]*?<\/span>/, '<span class="yh-ic">' + buttonRingHtml() + '<span class="visually-hidden">Repairing…</span></span>'); });
    if (pro) for (const [k, t] of PRO_CLEAR_FREE) if (!free.some((r) => r.key === k)) rows.push(clearRow(k, t));
    const here = renderAnchorHere('lane:free', crossMountBusy);
    const end = renderAnchorHere('lane-end:free', crossMountBusy);
    const trace = renderLaneTrace('free');
    if (rows.length || here || end || trace) {
      const running = state.busyKey === 'laneFree';
      const run = state.laneRun;
      const repair = readonly || !scope.types.length ? ''
        : '<button type="button" class="btn ' + (primary === 'repair' ? 'btn-primary' : 'btn-secondary') + ' btn-xs dm-lane-btn" id="dm-repair-all-btn"' +
            stateAttrs(running, hold || !!state.busyKey || crossMountBusy) + '>' +
            (running ? buttonRingHtml() + (run ? ' Repairing ' + n0(run.i) + ' of ' + n0(run.n) + '…' : ' Repairing…')
              : 'Repair ' + n0(scope.pages) + (scope.pages === 1 ? ' page' : ' pages') + ' · free') + '</button>';
      lanes.push(lane({ kind: 'free', pro, count: free.length, note: readonly || (!free.length && pro) ? '' : 'no AI · nothing deleted',
        // The trace's place is always drawn (empty when there is none): at phone width it
        // is its own reserved line, so a trace arriving or moving lanes moves nothing.
        actionHtml: '<span class="yh-trace">' + trace + '</span>' + repair,
        hereHtml: here, rowsHtml: rows.join(''), endHtml: end }));
    }
  }

  // ── Your choices ◆K (B-5b): the approved needs surface, amber ──
  {
    const rows = choices.map((r, i) => {
      const isPrimary = primary === 'choice:' + r.key && i === 0;
      let button = '';
      if (!readonly) {
        button = r.button === 'ai' ? healthPaidButton(r, isPrimary, crossMountBusy, runsOn, hold)
          : healthReviewButton(r, isPrimary, hold, crossMountBusy);
      }
      return healthRow({
        key: r.key, icon: r.icon, title: r.title, reason: r.reason, deletes: r.deletes, need: true, pro: proCells(r),
        buttonHtml: button,
        open: r.kind === 'pairs' ? null : { key: r.key, label: 'Show the ' + n0(r.units) + ' on this list' },
        afterHtml: renderAnchorHere('group:' + r.key, crossMountBusy),
      });
    });
    // Gate final #2 (y7 vs y2): "Two pages may be the same" is Clear only once
    // the AI has compared every pair; until then Pro, like Simple, says so in
    // Not checked yet (the compare row, its price on its button) — never Clear.
    if (pro) for (const [k, t] of PRO_CLEAR_CHOICE) if (!choices.some((r) => r.key === k) && (k !== 'duplicates' || compareCoverageDone())) rows.push(clearRow(k, t));
    const end = renderAnchorHere('lane-end:decision', crossMountBusy);
    const trace = renderLaneTrace('decision');
    const aside = '<span class="yh-trace">' + trace + '</span>';
    if (choices.length || pro) {
      lanes.push(lane({ kind: 'choices', pro, count: choices.length, rowsHtml: rows.join(''), endHtml: end, asideHtml: aside }));
    } else if (end || trace) {
      lanes.push('<div class="yh-lane-end-only" data-row-key="lane:decision">' + (trace ? '<p class="yh-trace">' + trace + '</p>' : '') + end + '</div>');
    }
  }

  // ── Not checked yet (B-5c): an offer, not a need ──
  // Fix round A (gate #7/#8): it is ALWAYS its own card under the list, never
  // inside "Nothing to look at" (which would contradict it). The model line
  // folds into the lane: its name as the note, the rest behind its ⓘ (with
  // Change model); the WARNING "Needs an AI provider key" stays on screen.
  const compare = renderCompareRowV2(runsOn, state.busyKey, crossMountBusy, hold, readonly);
  // The one warning this line carries is "Needs an AI provider key" (a price
  // that is not published is said on each priced button).
  const runWarns = !!(runsOn && runsOn.needsKey === true);
  const quiet = !readonly && !runWarns && runsOn && (runsOn.modelLabel || runsOn.model);
  // The same in both modes (never-hide): the model's name as the lane's note,
  // the rest of the old line ("each AI action shows its cost · Change model")
  // behind its ⓘ.
  const aiNote = quiet ? 'runs on ' + String(runsOn.modelLabel || runsOn.model) : '';
  const aiInfo = quiet ? infoTip({ id: 'yh-ai-info', key: 'domains.health-ai', more: { label: 'Change model', attrs: { 'data-ai-run-door': 'model' } } }) : '';
  if (pro) {
    lanes.push(lane({ kind: 'unchecked', pro, count: 1, rowsHtml: compare, note: aiNote, actionHtml: aiInfo }));
    html.push(proTable(lanes.join('')));
  } else if (nothing && !state.healthTrace) {
    html.push(nothingCard({ checks: HEALTH_CHECKS.length }) + lane({ kind: 'unchecked', count: 1, rowsHtml: compare, note: aiNote, actionHtml: aiInfo }));
  } else {
    html.push(lanes.join('') + lane({ kind: 'unchecked', count: 1, rowsHtml: compare, note: aiNote, actionHtml: aiInfo }));
  }
  if (!readonly) {
    // The no-key WARNING stays its own line in both modes; the spend of the
    // last run is an outcome, always shown.
    const runLine = runWarns ? renderRunsOn(runsOn, { id: 'dm-quick-runs-on', figuresNote: 'each AI action shows its cost' }) : '';
    const spent = state.aiSpent && domain && state.aiSpent.slug === domain.slug
      ? renderSpent(state.aiSpent.spent, { id: 'dm-quick-spent', lastRun: true }) : '';
    // The slot is ALWAYS drawn, a line tall when empty (fix round A): when the
    // model line folded into the AI card, the page lost the line under the
    // lanes, and at phone width a run that ends near the bottom then clamped
    // the scroll — every row above the press moved 229 px (e2e-wiki-health
    // big-375, measured; 11 px with the line, as before).
    html.push('<div class="dm-lane-run yh-run' + (runLine || spent ? '' : ' yh-run-empty') + '">' + runLine + spent + '</div>');
  }

  // ── The two quiet rows (B-7) ──
  const left = Number.isInteger(report.dismissedRecords) ? report.dismissedRecords : (report.counts.dismissed || 0);
  html.push(quietRows({
    changes: readonly ? null : recentChangeCount(), left,
    // C-12 (v4.12.0): the quiet garbled-names row (never on a mirror).
    garbled: readonly ? null : report.garbledSourceNames,
    // F4 B (2026-12-08): the quiet "Add publication dates" row (never on a
    // mirror), and its outcome after a fill ran here.
    published: readonly ? null : report.statedPublicationDates,
    publishedOutcome: readonly || !domain || !state.publishedDone || state.publishedDone.slug !== domain.slug ? null : state.publishedDone,
    after: { changes: renderAnchorHere('quiet:changes', crossMountBusy), left: renderAnchorHere('quiet:left', crossMountBusy) },
  }));
  // Fix round A (gate #8): no closing prose — undo is the Recent changes row.
  return '<div class="yh' + (pro ? ' yh-pro' : '') + (revealCls || '') + '" data-yh-mode="' + (pro ? 'pro' : 'simple') + '">' + html.join('') + '</div>';
}

// THE NOT-CHECKED ROW: Possible duplicates, an AI-paid offer (B-5c, F1). The same
// reading, quote, job and gate as the Compare row before it; drawn in the one row
// shape. "○ Not checked" until a comparison ran; "✓ Checked" once every pair was.
/** Every candidate pair compared (or none to compare) — the compare row's own
 *  "Checked" rule, for Pro's duplicates row (gate final #2). */
function compareCoverageDone() {
  const s = activeSemanticScan();
  const q = activeSemanticQuote();
  const est = q && q.est && !q.est.error ? q.est : null;
  const c = (s && s.coverage) || (est ? semanticCoverageFrom(est) : null);
  return !!(c && (c.total === 0 || c.left === 0));
}

function renderCompareRowV2(runsOn, busy, crossMountBusy, hold, readonly) {
  const s = activeSemanticScan();
  const q = activeSemanticQuote();
  const est = q && q.est && !q.est.error ? q.est : null;
  const c = (s && s.coverage) || (est ? semanticCoverageFrom(est) : null);
  const estimating = state.busyKey === 'semanticDupesEstimate';
  const running = state.busyKey === 'semanticDupesScan';
  const quoting = !!state.semanticQuoteLoading && !est;
  const counting = !!(s && s.counting && !c);
  const p = state.aiProgress && state.aiProgress.key === 'semanticDupesScan' ? state.aiProgress : null;
  let reading = compareAll.reading(state.activeSlug);
  if (reading) { /* the job says where it is */ }
  else if (running) reading = p ? 'Comparing ' + n0(p.processed) + ' of ' + n0(p.total) + '…' : 'Comparing…';
  else if (estimating || quoting || counting) {
    const cp = state.countProgress && state.countProgress.slug === state.activeSlug ? state.countProgress.percent : 0;
    reading = cp > 0 ? 'Working out the cost… ' + cp + '%' : 'Working out the cost…';
  }
  else if (!c) reading = 'names differ · not compared yet';
  else if (c.total === 0) reading = 'No two page names look alike';
  else if (c.left === 0) reading = c.total === 1 ? 'The 1 pair was compared · none left' : 'All ' + n0(c.total) + ' pairs compared · none left';
  else if (c.checked === 0) reading = n0(c.total) + (c.total === 1 ? ' pair' : ' pairs') + ' with names that differ · not compared yet';
  else reading = (s && s.counting ? 'About ' : '') + n0(c.checked) + ' of ' + n0(c.total) + (c.total === 1 ? ' pair compared' : ' pairs compared');
  const done = !!(c && (c.total === 0 || c.left === 0));
  const mark = done ? marker('ready', { word: 'Checked' }) : marker('off', { word: 'Not checked' });
  let actions = '';
  if (!readonly) {
    const noKeyAttrs = aiActionDisabledAttrs(runsOn, 'dm-quick-runs-on');
    const fits = est && c && (q.forNext === c.next || est.candidatePairs === c.next);
    const scaled = est && c && !fits && est.candidatePairs > 0 && typeof est.estimatedUsd === 'number'
      ? Object.assign({}, est, { estimatedUsd: est.estimatedUsd * (c.next / est.candidatePairs) }) : est;
    const cost = est && c ? (costReadout(scaled, { compact: true }) || '') : '';
    const quoteFailed = !!(q && q.est && q.est.error);
    const label = c && c.next > 0 && !estimating && !quoting ? 'Compare ' + n0(c.next) + (c.next === 1 ? ' pair' : ' pairs') : 'Compare…';
    const button = done ? '' : actionChip({
      tier: 'ai', action: 'semanticDupes', alias: 'dm',
      attrs: estimating ? ' aria-busy="true" aria-disabled="true"' : (noKeyAttrs || ((busy || crossMountBusy || hold || quoting || counting || (!cost && !quoteFailed)) ? ' disabled' : '')),
      leadHtml: estimating ? buttonRingHtml() : icon('sparkles', 12),
      label,
      // The price skeleton while the quote is read (Y-S2): the button never claims a figure it has not got.
      cost: estimating ? '' : (cost || (quoting || counting ? '…' : '')),
    });
    actions = compareAll.actions(state.activeSlug, button, c, { noKeyAttrs, disabled: !!(busy || crossMountBusy || hold) });
  }
  const failed = s && s.failedPairs > 0 && !s.failedAll
    ? '<div class="dm-lane-note" data-row-key="compare-failed">' + n0(s.failedPairs) + (s.failedPairs === 1 ? ' pair' : ' pairs') + ' could not be compared because the AI call failed. They will be tried again next time.</div>'
    : '';
  const arrivals = state.compareArrivals && state.compareArrivals.slug === state.activeSlug ? state.compareArrivals.count : 0;
  const total = c ? c.total : null;
  return healthRow({
    key: 'compare', icon: 'merge', title: 'Possible duplicates', reason: reading,
    markerHtml: mark, buttonHtml: actions,
    pro: isPro() ? { affects: total === null ? '—' : n0(c.checked) + ' of ' + n0(total) + (total === 1 ? ' pair compared' : ' pairs compared'), lastHtml: lastTimeHtml('duplicates') } : null,
    open: c && c.checked > 0 && !readonly ? { key: 'compare', label: 'Show the comparisons' } : null,
    afterHtml: renderAnchorHere('group:compare', crossMountBusy) + failed + compareAll.line(state.activeSlug, arrivals),
  }).replace('<span class="yh-reason">', '<span class="yh-reason dm-compare-reading" data-compare-reading>');
}

// ── THE HEALTH DRAWER (B-7, B-8; P7-13, one drawer pattern) ────────────────
// A row's › (and Review… on a merge choice, Recent changes, Left as is) opens the
// shell's reader as a kit drawer: kicker "Your brain · Health" → title + ⓘ →
// marker + one line → the list, each item with its own outcome-named action →
// footer. The drawer is a VIEW of this file's state: it is composed by
// healthDrawerContent on every paint while it is open (refreshHealthDrawer), and
// its buttons are answered by the SAME onHealthClick as the page's, so every
// action, question, outcome and safety check is the page's own, unchanged.
//
// What asks first (a merge that deletes, a free repair of one type, the page-list
// preview, forgetting the comparisons) closes the drawer and asks ON ITS ROW on the
// page, exactly where the press rule has always put a question: the drawer never
// holds a deleting yes of its own.
//
// The duplicate-PAIR review stays the review desk on the page (Review… opens it
// in place of the list, both pages side by side) — its 500 ms seen-gate watches
// the panes with an IntersectionObserver and its focus and fit code read the
// page; hosting it in the reader was not proven safe for that gate, so the desk
// keeps its home (a recorded departure from y5).
const HEALTH_DRAWER_TITLES = {
  missingBacklinks: 'Pages missing a link back', folderPrefixLinks: 'Links written with a folder name',
  summaryLinkSections: 'Summaries with untidy link lists', brokenLinks: 'Broken links with a known target',
  indexDrift: 'The page list is out of date', spelling: 'Spelling variants',
  crossFolderDupes: 'Same name in two folders', hyphenVariants: 'Nearly the same name',
  orphans: 'Pages nothing links to', brokenLinksOpen: 'Links to pages that don’t exist',
  compare: 'Possible duplicates', changes: 'Recent changes', left: 'Left as is',
};
const HEALTH_DRAWER_INFO = infoTip({ id: 'yh-drawer-info', key: 'domains.health' });

// The issue rows a drawer lists, as the page drew them (Leave as is, Undo).
function drawerIssueRows(key, type, issues, readonly) {
  const visible = (state.groupVisible && state.groupVisible[key]) || ISSUE_PAGE;
  const left = state.leftRows || {};
  const merged = issues.slice();
  for (const k of Object.keys(left)) {
    const l = left[k];
    if (l.group !== key || l.slug !== state.activeSlug) continue;
    if (issues.some((i) => JSON.stringify(i) === JSON.stringify(l.issue))) continue;
    merged.splice(Math.min(l.index, merged.length), 0, l.issue);
  }
  return '<div class="yh-drawer-list cur-fold-body">' + merged.slice(0, visible).map((issue) => {
    const rowKey = 'issue:' + type + ':' + JSON.stringify(issue);
    return renderIssueRow(type, issue, readonly, {
      saving: !!(state.rowBusy && state.rowBusy.has(rowKey)),
      left: !!left[rowKey] && !issues.some((i) => JSON.stringify(i) === JSON.stringify(issue)),
      arming: !!(left[rowKey] && left[rowKey].arming) || !!(state.rowArming && state.rowArming[rowKey]),
      afterHtml: state.rowLines && state.rowLines[rowKey] ? renderOutcomeLine(state.rowLines[rowKey]) : '',
    });
  }).join('') + renderShowMore(key, merged.length - visible) + '</div>';
}

function healthDrawerContent(key) {
  const report = state.health;
  const domain = state.domains.find((d) => d.slug === state.activeSlug);
  if (!report || !domain || state.healthSlug !== domain.slug) return null;
  const readonly = state.readonlySet.has(domain.slug);
  const crossMountBusy = inFlightWriteSlugs.has(domain.slug);
  const blocked = !!state.busyKey || crossMountBusy || !!state.healthLoading;
  const title = HEALTH_DRAWER_TITLES[key];
  if (!title) return null;
  const base = { kicker: 'Health', brain: 'you', title, infoHtml: HEALTH_DRAWER_INFO, slug: 'health/' + key, returnFocusTo: 'yh-open-' + key };
  // v4.11.1 (gate #14): the domain's DISPLAY name ("Early Computing"), never
  // its slug — `domain.name` was never set, so every drawer line said the slug.
  const name = domain.displayName || domain.slug;
  const act = (kind, label, attrs, o) => Object.assign({ kind, label, attrs: Object.assign({ 'data-health-act': '1' }, attrs || {}) }, o || {});
  const lock = blocked ? { 'aria-disabled': 'true' } : {};

  if (key === 'changes') {
    const list = Array.isArray(state.changeRecords) ? state.changeRecords : null;
    const body = list === null ? '<p class="yh-drawer-wait" aria-busy="true">Reading the changes…</p>'
      : !list.length ? drawerNote('Nothing was changed here in the last 30 days.')
      : '<div class="yh-drawer-list cur-fold-body">' + list.map((c) => {
        const rowKey = 'change:' + c.id;
        const busy = !!(state.rowBusy && state.rowBusy.has(rowKey));
        const action = c.status === 'ready'
          ? '<button class="btn btn-secondary dm-change-undo-btn" data-change-id="' + escapeHtml(c.id) + '"' +
              (busy ? ' aria-busy="true" aria-disabled="true"' : ((state.busyKey || crossMountBusy) ? ' disabled' : '')) + '>' + (busy ? 'Checking…' : 'Undo') + '</button>'
          : c.status === 'undone' ? '<span class="dm-change-done">' + icon('check', 13) + '<span>Undone</span></span>' : '';
        return renderFoldItem({ alias: 'dm', rowKey, main: c.title, metaHtml: changeMeta(c), actionHtml: action, afterHtml: renderAnchorStack(rowKey, crossMountBusy) });
      }).join('') + '</div>';
    return drawerContent(Object.assign(base, {
      line: (list ? n0(list.length) + (list.length === 1 ? ' change' : ' changes') : 'Changes') + ' · ' + name,
      body: drawerSection({ label: 'Undo for 30 days, on this computer', body }) +
        drawerNote('Undo puts back every page of a change exactly as it was, or none: it refuses if any of them has changed since, and never reaches other computers.'),
    }));
  }
  if (key === 'left') {
    const list = Array.isArray(state.dismissedRecords) ? state.dismissedRecords : null;
    const body = list === null ? '<p class="yh-drawer-wait" aria-busy="true">Reading the list…</p>'
      : !list.length ? drawerNote('Nothing is left as is.')
      : '<div class="yh-drawer-list cur-fold-body">' + list.map((r) => {
        const rowKey = 'restore:' + JSON.stringify(r);
        const saving = !!(state.rowBusy && state.rowBusy.has(rowKey));
        return renderFoldItem({
          alias: 'dm', main: describeDismissed(r), meta: r.type === 'semanticDupe' ? 'kept both' : undefined, rowKey,
          actionHtml: '<button class="btn btn-secondary dm-restore-btn" data-restore-key=\'' + escapeHtml(JSON.stringify(r)) + '\'' +
            (saving ? ' aria-busy="true" aria-disabled="true"' : '') + '>' + (saving ? 'Saving…' : 'Bring back') + '</button>',
          afterHtml: state.rowLines && state.rowLines[rowKey] ? renderOutcomeLine(state.rowLines[rowKey]) : '',
        });
      }).join('') + '</div>';
    return drawerContent(Object.assign(base, {
      line: (list ? n0(list.length) : n0(report.dismissedRecords || 0)) + ' left as is · ' + name,
      body: drawerSection({ label: 'What you chose to leave', body: renderAnchorHere('drawer:left', crossMountBusy) + body }) +
        drawerNote('Bring back puts an item on its list again. What you leave as is stays left on every computer on this Backup.'),
    }));
  }
  if (key === 'compare') {
    const s = activeSemanticScan();
    const c = s && s.coverage;
    return drawerContent(Object.assign(base, {
      line: (c ? n0(c.checked) + ' of ' + n0(c.total) + ' pairs compared' : 'Not compared yet') + ' · ' + name,
      body: drawerSection({ label: 'What was compared', body: drawerNote('The AI read pairs of pages whose names differ. Its answers are kept, so a pair is never paid for twice.') }),
      footer: readonly ? undefined : { start: [act('destructive', 'Forget all comparisons', Object.assign({ 'data-health-do': 'forget' }, lock), { asks: true })] },
    }));
  }
  if (key === 'spelling') {
    const batch = readonly ? [] : liveBatchPairs();
    return drawerContent(Object.assign(base, {
      marker: { kind: 'needs-you' }, line: 'Merging deletes ' + n0(batch.length) + (batch.length === 1 ? ' page' : ' pages') + ' · ' + name,
      body: drawerSection({ label: 'The pages that go, and where', body: '<div class="yh-drawer-list cur-fold-body">' + batch.slice(0, 200).map((p) => renderFoldItem({ alias: 'dm', rowKey: 'spelling:' + semanticPairKey(p), main: p.removeSlug + ' → ' + p.keepSlug })).join('') + '</div>' }) +
        drawerSection({ label: 'What the merge does', body: drawerChecks([
          { kind: 'ready', label: 'Each page’s lines move into the page that stays, under “Merged from ‹page›”' },
          { kind: 'ready', label: 'Links to a page that goes are pointed at the page that stays' },
          { kind: 'ready', label: 'No line is lost — checked before anything is deleted' },
        ]) }) + drawerNote('You can undo it in Recent changes for 30 days, on this computer.'),
      footer: readonly || !batch.length ? undefined : { start: [act('destructive', 'Merge ' + n0(batch.length) + ' · deletes ' + n0(batch.length) + (batch.length === 1 ? ' page' : ' pages'), Object.assign({ 'data-health-do': 'merge-spelling' }, lock), { asks: true })] },
    }));
  }
  const typeOf = { brokenLinksOpen: 'brokenLinks' };
  const type = typeOf[key] || key;
  if (key === 'indexDrift') {
    const d = Array.isArray(report.indexDrift) ? report.indexDrift[0] : null;
    if (!d) return null;
    const sample = Array.isArray(d.sampleMissing) ? d.sampleMissing : [];
    const more = Math.max(0, (Number(d.missing) || 0) - sample.length);
    return drawerContent(Object.assign(base, {
      line: n0(d.missing || 0) + ' pages missing from the page list · ' + name,
      body: drawerSection({ label: 'Pages missing from it', body: sample.length
        ? '<div class="yh-drawer-list cur-fold-body">' + sample.map((p) => renderFoldItem({ alias: 'dm', main: p })).join('') + '</div>' +
          (more ? drawerNote('And ' + n0(more) + ' more: the scan names the first ' + n0(sample.length) + '.') : '')
        : drawerNote('No page is missing; ' + n0(d.stale || 0) + ' rows point to pages that are gone.') }) +
        drawerNote('Rebuilt on its own, with no AI and no cost, after you see a preview of every change.'),
      footer: readonly ? undefined : { end: [act('secondary', 'Preview the rebuild', Object.assign({ 'data-health-do': 'index-plan' }, lock))] },
    }));
  }
  const all = Array.isArray(report[type]) ? report[type] : [];
  const issues = type === 'brokenLinks' ? all.filter((i) => (key === 'brokenLinks' ? !!i.suggestedTarget : !i.suggestedTarget)) : all;
  const free = FREE_REPAIR_TYPES_SET.has(key);
  const deleting = DESTRUCTIVE_FIX_TYPES.has(type);
  const pageCount = new Set(issues.flatMap((i) => pagesOf(type, i))).size;
  let line = n0(issues.length) + ' on the list · ' + name;
  let mk;
  let footer;
  if (free) {
    line = 'No AI · nothing deleted · ' + name;
    footer = readonly || !issues.length ? undefined : { end: [act('secondary', 'Repair ' + n0(pageCount) + (pageCount === 1 ? ' page' : ' pages') + ' · free', Object.assign({ 'data-health-do': 'repair-type', 'data-type': type }, lock))] };
  } else if (deleting) {
    const goes = deletedPageCount(type, issues);
    // The destructive button NAMES what it deletes (B-8): the page itself when it is
    // one, else how many.
    const one = goes === 1 ? healthPageThatGoes(type, issues[0]) : '';
    mk = { kind: 'needs-you' };
    line = 'Merging deletes ' + n0(goes) + (goes === 1 ? ' page' : ' pages') + ' · ' + name;
    footer = readonly || !issues.length ? undefined : { start: [act('destructive', 'Merge · deletes ' + (one || n0(goes) + (goes === 1 ? ' page' : ' pages')), Object.assign({ 'data-health-do': 'merge-type', 'data-type': type }, lock), { asks: true })] };
  } else {
    mk = { kind: 'needs-you' };
  }
  const checks = deleting ? drawerSection({ label: 'What the merge does', body: drawerChecks([
    { kind: 'ready', label: 'The page that goes moves into the page that stays, under “Merged from ‹page›”' },
    { kind: 'ready', label: 'Links to the page that goes are pointed at the page that stays' },
    { kind: 'ready', label: 'No line is lost — checked before anything is deleted' },
  ]) }) + drawerNote('You can undo it in Recent changes for 30 days, on this computer.') : '';
  return drawerContent(Object.assign(base, {
    marker: mk, line,
    // The last one just left as is is still drawn, saying so with its Undo, until it goes
    // (takeHealthNote's lastInGroup): an empty list would have dropped its outcome.
    body: drawerSection({ label: issues.length === 1 ? 'The 1 on this list' : 'The ' + n0(issues.length) + ' on this list', body: issues.length || Object.keys(state.leftRows || {}).some((k) => state.leftRows[k].group === key && state.leftRows[k].slug === state.activeSlug) ? drawerIssueRows(key, type, issues, readonly) : drawerNote('Nothing is left on this list.') }) + checks +
      (key === 'orphans' || key === 'brokenLinksOpen' ? drawerNote('Leave as is takes one off the list on every computer on this Backup; Left as is brings it back.') : ''),
    footer,
  }));
}
const FREE_REPAIR_TYPES_SET = new Set(['missingBacklinks', 'folderPrefixLinks', 'summaryLinkSections', 'brokenLinks']);

// The page a one-page merge deletes, by name: a same-name pair's `remove`; a
// nearly-same-name group of two, the page that is not the suggested name.
function healthPageThatGoes(type, issue) {
  if (!issue) return '';
  if (type === 'crossFolderDupes') return String(issue.remove || '').replace(/\.md$/, '');
  if (type === 'hyphenVariants' && Array.isArray(issue.files)) {
    const gone = issue.files.filter((f) => f !== issue.suggestedSlug);
    return gone.length === 1 ? String(gone[0]) : '';
  }
  return '';
}

let healthDrawer = null; // { key, epoch }

function openHealthDrawer(key) {
  const content = healthDrawerContent(key);
  if (!content) return;
  if (key === 'changes') { state.expandedGroups.add('changes'); if (state.changeRecords === null) loadChangeRecords(state.activeSlug).catch(reportAsyncActionFailure); }
  if (key === 'left') { state.expandedGroups.add('dismissed'); if (state.dismissedRecords === null) loadDismissedRecords(state.activeSlug).catch(reportAsyncActionFailure); }
  const epoch = openReader(content, myMountToken);
  healthDrawer = { key, epoch, lastBody: content.bodyHtml, lastFoot: content.drawer.footHtml, slug: state.activeSlug };
  bindHealthDrawer();
}

function closeHealthDrawerState() {
  if (!healthDrawer) return;
  if (healthDrawer.key === 'changes') state.expandedGroups.delete('changes');
  if (healthDrawer.key === 'left') state.expandedGroups.delete('dismissed');
  healthDrawer = null;
}

// Every paint while it is open: the drawer says what the page now knows. Closed by
// the user (Esc, ✕, scrim) or by another reader, it lets go of its lists.
function refreshHealthDrawer() {
  if (!healthDrawer) return;
  if (!isCurrentReader(healthDrawer.epoch) || healthDrawer.slug !== state.activeSlug) { closeHealthDrawerState(); return; }
  const next = healthDrawerContent(healthDrawer.key);
  if (!next) { shell.closeReader(); closeHealthDrawerState(); return; }
  if (next.bodyHtml === healthDrawer.lastBody && next.drawer.footHtml === healthDrawer.lastFoot) return;
  const root = document.getElementById('reader-root');
  const live = root && root.querySelector('.kit-drawer');
  if (!live) return;
  // Patched in place, never replaced: focus and the scroll position stay (P7-12).
  const tmp = document.createElement('div');
  tmp.innerHTML = drawerMarkup(next);
  const fresh = tmp.firstElementChild;
  if (!fresh || !patchInPlace(live, fresh, { keyOf: healthMorphKey })) {
    // v4.11.2 (A4): a drawer scrolls in its own `.kit-drawer-scroll`.
    const scroller = () => root.querySelector('.kit-drawer-scroll') || root.querySelector('.reader-body');
    const body = scroller();
    const top = body ? body.scrollTop : 0;
    healthDrawer.epoch = openReader(next, myMountToken);
    const body2 = scroller();
    if (body2) body2.scrollTop = top;
  }
  healthDrawer.lastBody = next.bodyHtml;
  healthDrawer.lastFoot = next.drawer.footHtml;
}

// ONE listener on the reader's root, for the life of the module: the drawer's
// nodes are patched, and a duplicate listener would be a duplicate request.
function bindHealthDrawer() {
  const root = typeof document !== 'undefined' && document.getElementById ? document.getElementById('reader-root') : null;
  if (!root || root.__dmHealthDrawer) return;
  root.__dmHealthDrawer = true;
  root.addEventListener('click', onHealthDrawerClick);
}

function onHealthDrawerClick(e) {
  if (!healthDrawer || !isCurrentReader(healthDrawer.epoch) || !isCurrentMount(myMountToken)) return;
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  const drawer = target.closest('.kit-drawer');
  const btn = target.closest('button');
  if (!drawer || !btn || btn.hasAttribute('data-drawer-close')) return;
  const domain = state.domains.find((d) => d.slug === state.activeSlug);
  if (!domain) return;
  const key = healthDrawer.key;
  const doIt = btn.getAttribute('data-health-do');
  if (doIt) {
    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
    // What asks first asks on its row, on the page: the drawer closes, the
    // question opens under the row, and focus goes there (the press rule).
    const anchorKey = doIt === 'forget' ? 'compare' : (key === 'brokenLinks' && doIt === 'repair-type' ? 'brokenLinks' : key);
    state.pressAnchor = 'group:' + anchorKey;
    state.pressOpener = '#yh-open-' + anchorKey;
    shell.closeReader();
    closeHealthDrawerState();
    const slug = domain.slug;
    if (doIt === 'repair-type' || doIt === 'merge-type') dispatchHealthAction(() => confirmFixAllOfType(slug, btn.getAttribute('data-type')));
    else if (doIt === 'index-plan') dispatchHealthAction(() => runIndexRebuildPlan(slug));
    else if (doIt === 'merge-spelling') dispatchHealthAction(() => mergeSemanticDuplicates(slug));
    else if (doIt === 'forget') dispatchHealthAction(() => confirmSemanticReset(slug));
    const row = document.querySelector('.dm-health [data-group-key="' + anchorKey + '"]');
    const focusTo = row && (row.querySelector('#yh-open-' + anchorKey) || row.querySelector('button'));
    if (focusTo) focusTo.focus({ preventScroll: true });
    return;
  }
  // Everything else is a page control drawn in the drawer (Leave as is, Undo,
  // Bring back, the question's yes/no, Show more): the page's own handler.
  drawer.__dmHealthDomain = domain;
  // The row it was pressed on: focus returns to that row's control after the paint.
  const row = btn.closest('[data-row-key]');
  healthDrawer.pressedRow = row ? row.getAttribute('data-row-key') : null;
  onHealthClick({ currentTarget: drawer, target, preventDefault() { e.preventDefault(); }, stopPropagation() { e.stopPropagation(); } });
}

// ── COMPARE ALL REMAINING ──────────────────────────────────────────────────
// A server job (src/brain/duplicate-job.js) drawn on the Compare row. What it says and how it
// polls is views/health-compare.js; only what touches this file's state is here.
const compareAll = createCompareAll({
  slug: () => state.activeSlug,
  offered: (slug) => !state.readonlySet.has(slug),
  mounted: () => isCurrentMount(myMountToken),
  fetchJSON,
  render: () => render(myMountToken),
  live: (text) => { state.healthLive = text; },
  ask: (confirm) => { state.confirm = confirm; render(myMountToken); },
  note: (slug, text, retry, detail) => { state.rowNoteFrom = { slug, token: myMountToken }; state.rowNote = { tone: 'error', text, detail: detail || '', retry }; render(myMountToken); },
  setBusy: (on) => { state.busyKey = on ? 'compareAllEstimate' : null; render(myMountToken); },
  busy: () => state.busyKey === 'compareAllEstimate',
  focusAfterStart: () => { state.pressOpener = '#dm-compare-job-btn'; },
  focusAfterStop: () => { const b = document.querySelector('.dm-health .dm-quick-btn[data-action="compareAll"], .dm-health .dm-quick-btn[data-action="semanticDupes"]'); if (b && !b.disabled) b.focus({ preventScroll: true }); },
  modelName: (est) => healthModelName(est),
  cost: costReadout,
  usd: (v) => formatUsd(v),
  chip: (o) => actionChip({ tier: 'ai', action: 'compareAll', alias: 'dm', ...o }),
  ring: () => buttonRingHtml(),
  sparkles: () => icon('sparkles', 12),
  alert: () => icon('alertCircle', 14),
  escape: (t) => escapeHtml(t),
  scanCounting: () => { const s = activeSemanticScan(); return !!(s && s.counting); },
  setCoverage: (total, checked) => {
    const s = activeSemanticScan();
    if (!s) return;
    const left = Math.max(0, total - checked);
    s.coverage = { total, checked, left, next: Math.min(left, (s.coverage && s.coverage.next) || left) };
  },
  pullPairs: (slug) => fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/status?quick=1').then((q) => receiveArrivals(slug, q)),
  ended: (slug) => {
    delete state.estimates.semanticDupes;
    if (state.semanticQuote) state.semanticQuote.stale = true;
    const s = activeSemanticScan();
    if (s && slug === state.activeSlug && isCurrentMount(myMountToken)) countSemanticPairs(s, slug, myMountToken);
  },
});

// Found pairs reach the desk as they land. THE COUNT TICKS IN PLACE WHEN IT HAS A PLACE: with no
// Possible duplicates row on screen, the first pair would put a row, or a whole lane, above the
// row being watched. Those are held and counted on the Compare row, whose Review button brings
// them in, and they join the list by themselves the next time the panel is read. Appended, so
// the pair the desk is on keeps its place. The merge gate is not touched: `previewed` stays as
// it is, and an arrived pair starts unseen like any other.
function receiveArrivals(slug, q) {
  if (slug !== state.activeSlug || !q || !Array.isArray(q.pairs)) return 0;
  const either = (p) => [p.keepFolder + '/' + p.keepSlug, p.removeFolder + '/' + p.removeSlug].sort().join('||');
  const scan = activeSemanticScan();
  const known = new Set(scan ? scan.pairs.map(either) : []);
  const arrivals = q.pairs.filter((p) => !known.has(either(p)));
  const hasRow = !!(scan && scan.pairs.some((p) => p.status === 'open'));
  if (!hasRow && !state.review) {
    state.compareArrivals = arrivals.length ? { slug, count: arrivals.length, frame: q } : null;
    return arrivals.length;
  }
  if (scan && arrivals.length) addArrivals(scan, arrivals);
  return arrivals.length;
}

function addArrivals(scan, arrivals) {
  // The same reason, for the row that batches spelling variants: it sits above too.
  if (liveBatchPairs().length === 0) scan.holdSpelling = true;
  for (const p of arrivals) {
    scan.pairs.push({
      keepFolder: p.keepFolder, keepSlug: p.keepSlug, removeFolder: p.removeFolder, removeSlug: p.removeSlug,
      confidence: p.confidence, rationale: p.rationale, spellingVariant: p.spellingVariant === true,
      remembered: p.remembered === true, nameRelation: p.nameRelation, status: 'open',
    });
  }
}

function releaseArrivals(slug) {
  const held = state.compareArrivals;
  state.compareArrivals = null;
  if (!held || held.slug !== slug || slug !== state.activeSlug) return;
  const scan = activeSemanticScan();
  if (!scan) { state.semanticScan = newSemanticScan(slug, held.frame); return; }
  const either = (p) => [p.keepFolder + '/' + p.keepSlug, p.removeFolder + '/' + p.removeSlug].sort().join('||');
  const known = new Set(scan.pairs.map(either));
  const arrivals = held.frame.pairs.filter((p) => !known.has(either(p)));
  if (arrivals.length) addArrivals(scan, arrivals);
}

// A walk's choice, on this computer. A convenience with a real job: a page whose only pair a merge
// closed is named by nothing else, so without this a reload would make it vanish. No storage, no
// memory: the desk still works, and what was merged or kept is on disk either way.
const FAMILY_WALKS_KEY = 'curator-health-family-walks:';
function saveFamilyWalks(slug, walks) {
  try {
    if (walks.length) localStorage.setItem(FAMILY_WALKS_KEY + slug, JSON.stringify(walks));
    else localStorage.removeItem(FAMILY_WALKS_KEY + slug);
  } catch { /* private window, or storage full */ }
}
function loadFamilyWalks(slug) {
  try { return JSON.parse(localStorage.getItem(FAMILY_WALKS_KEY + slug) || '[]'); } catch { return []; }
}

// ── THE REVIEW DESK ────────────────────────────────────────────────────────
// Possible duplicates → Review swaps the card's content for this. What it draws and how it
// walks is views/health-review.js; what it asks of this file is listed here, and the merge
// gate itself stays in this file.
const reviewDesk = createReviewDesk({
  state,
  scan: () => activeSemanticScan(),
  slug: () => state.activeSlug,
  pairKey: (p) => semanticPairKey(p),
  gate: (p) => canMergeSemanticPair(p),
  arm: (p) => armSemanticPair(p),
  armed: (p) => isSemanticPreviewed(p),
  disarm: (scan) => disarmSemanticScan(scan),
  flip: (p) => flipSemanticPair(p),
  status: (p, s) => markSemanticPairStatus(p, s),
  compare: (slug, p) => previewSemanticPair(slug, p),
  merge: (slug, p, cb) => mergeOneSemanticPair(slug, p, cb),
  keepBoth: (slug, p, cb) => skipSemanticPair(slug, p, cb),
  bringBack: (slug, p) => bringBackSemanticPair(slug, p),
  familyFacts: (slug, pages, textOf) => fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/family', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(textOf ? { pages, textOf } : { pages }),
  }),
  keepApart: (slug, p) => keepSemanticPairApart(slug, p),
  reload: (slug) => { const token = myMountToken; return loadHealth(slug, token, { silent: true, keepSemanticScan: true }); },
  note: GIT_UNDO_NOTE,
  saveWalks: (slug, walks) => saveFamilyWalks(slug, walks),
  titleIntoView: () => {
    const title = document.getElementById('hr-title');
    const main = document.getElementById('main');
    if (!title || !main) return;
    const t = title.getBoundingClientRect();
    if (t.top < main.getBoundingClientRect().top || t.bottom > window.innerHeight) main.scrollTop += t.top - main.getBoundingClientRect().top - 16;
  },
  readPage: (path, title) => openWikiPageFromBrowse(path, title),
  markdown: (text) => renderMarkdown(text),
  render: () => render(myMountToken),
  warn: () => GIT_UNDO_WARN,
  coverageLeft: () => { const s = activeSemanticScan(); return s && s.coverage ? s.coverage.left : 0; },
  headIntoView: () => healthHeadIntoView(),
  onClosed: (merged) => {
    if (merged > 0) state.healthTrace = { slug: state.activeSlug, lane: 'decision', text: 'Merged ' + n0(merged), at: new Date().toISOString() };
    render(myMountToken);
    const section = document.querySelector('.dm-health');
    if (!section) return;
    const back = section.querySelector('.dm-review-btn');
    if (!focusFirstAlive([back, ...healthNextTargets(section)])) { const t = section.querySelector('#dm-rescan-btn'); if (t) t.focus({ preventScroll: true }); }
    healthHeadIntoView();
  },
});

// The section's one reading, in the same words as with the lanes behind it.
function reviewPanelReading() {
  const report = state.health;
  const scan = activeSemanticScan();
  const openPairs = scan ? scan.pairs.filter((p) => p.status === 'open').length + (scan.walkWaiting || 0) : 0;
  const total = report ? totalOpenIssues(report) : 0;
  const toLook = total + openPairs;
  const lookedAt = report && report.scannedAt;
  return (lookedAt ? 'Checked <span data-age-at="' + escapeHtml(lookedAt) + '" data-age-text>' + escapeHtml(relTime(lookedAt)) + '</span> · ' : '') +
    (toLook === 0 ? 'nothing to look at' : (toLook === 1 ? '1 to look at' : toLook.toLocaleString('en-US') + ' to look at'));
}

function renderReviewPanel() {
  return healthSection(renderCard(reviewDesk.html(), { alias: 'dm' }), reviewPanelReading());
}

// Lanes ↔ desk is the one move the page makes, once, because you pressed for it. It
// scrolls only when the section's head would otherwise be out of sight.
function healthHeadIntoView() {
  const head = document.querySelector('.dm-health .cur-section-hd');
  const main = document.getElementById('main');
  if (!head || !main) return;
  const r = head.getBoundingClientRect();
  if (r.top < main.getBoundingClientRect().top || r.bottom > window.innerHeight) head.scrollIntoView({ block: 'start' });
}

function renderBanner(banner) {
  const b = banner || state.banner;
  const cls = b.tone === 'error' ? 'dm-banner-error' : (b.tone === 'info' ? 'dm-banner-info' : 'dm-banner-success');
  const ic = b.tone === 'error' ? icon('alertCircle', 14) : icon('check', 14);
  // ── A SECOND LINE, FOR WHAT PARTLY DID NOT HAPPEN (v3.61.0) ────────────
  // Optional and absent on every existing caller. It exists because a project
  // create can now SUCCEED while its canonical documents were refused — the
  // route discloses that in `foundationsError` rather than failing the whole
  // request, and a refusal appended to the success sentence would read as part
  // of the good news. Its own line, never folded (v3.16.1), inside the same
  // banner because it is the same outcome.
  const detail = typeof b.detail === 'string' && b.detail.trim()
    ? '<span class="dm-banner-detail">' + escapeHtml(b.detail.trim()) + '</span>'
    : '';
  // An outcome: never Pro-only (data-never-pro, read by the never-hide guard)
  // and focusable, so focus can land on it after the press that produced it
  // removed the control (v4.4.0 audit, minor 1).
  return '<div class="dm-banner ' + cls + '" tabindex="-1" data-never-pro>' + ic +
    '<span>' + escapeHtml(b.text) + detail + '</span></div>';
}

// This sits where the Quick maintenance bar would be, i.e. in the place the
// user looks for the buttons that fix things. It is a STATE — "this domain
// cannot be fixed from here" — not a hint, so it is renderStatus.
//
// TONE IS 'neutral' ON PURPOSE. A mirror being read-only is the ORDINARY
// condition of a mirror, and text.css's own note on the neutral rail is that
// the first-run case "must not be dressed as a problem". The consequence
// half ("fixes here would be overwritten") is the detail, so nothing is
// hidden and nothing is escalated into an alarm the user cannot act on. The
// lock glyph is dropped rather than duplicated: the title row already renders
// a `read-only mirror` pill carrying it.
function renderMirrorNote() {
  return renderStatus({
    title: 'This domain is a read-only copy of a Shared Brain',
    detail: 'Repairs here would be overwritten on the next Get updates — repair issues in your own domain, then send from Team’s brain.',
  });
}

// The design's smallest size: 16px, activity-only, inside a button that is
// waiting. No stages and no value — a button has no room for either, and
// the real count (when the server sends one) renders in the ring under the
// action bar. This is liveness and nothing more.
function buttonRingHtml() {
  return progressRingHtml({ value: null, size: 16, center: 'none', className: 'dm-btn-ring' });
}

// ── Live progress for the long Health operations ─────────────────────────
// The SSE streams below already carry real counts and this view used to
// drop them on the floor, listening only for `done` and `error`:
//
//   planBrokenLinkFixes / planOrphanRescue / scanSemanticDuplicates
//                              -> { type:'progress', processed, total }
//   applyBrokenLinkFixes / applyOrphanRescue
//                              -> { type:'progress', done, total }
//   fixSemanticDuplicatesBatch -> { type:'progress', done, total, pair, status }
//
// Two different key names for the same quantity, so read BOTH. A frame
// carrying neither (the merge stream's per-pair outcome frames, which are
// consumed elsewhere for their own purpose) leaves the count untouched
// rather than resetting it to zero.
function noteAiProgress(key, ev) {
  const processed = ev && Number.isFinite(ev.processed) ? ev.processed
    : (ev && Number.isFinite(ev.done) ? ev.done : null);
  const total = ev && Number.isFinite(ev.total) ? ev.total : null;
  if (processed == null || total == null || total <= 0) return;
  state.aiProgress = { key, processed, total };
  // Spoken every tenth of the way, not every frame.
  if (key === 'semanticDupesScan') {
    const tenth = Math.floor((processed / total) * 10);
    if (tenth !== state.aiProgressTenth) {
      state.aiProgressTenth = tenth;
      state.healthLive = 'Comparing ' + processed + ' of ' + total;
    }
  }
}

// Human-readable name for whatever busyKey names. Anything unrecognised
// gets a neutral "Saving…" rather than a guess — this string sits next to
// a spend gate and must not imply an operation the user did not start.
const BUSY_LABELS = {
  rescan: 'Checking…',
  laneFree: 'Repairing.',
  brokenLinksPlan: 'Looking…',
  orphansPlan: 'Looking…',
  brokenLinksApply: 'Applying…',
  orphansApply: 'Adding…',
  semanticDupesEstimate: 'Working out the cost…',
  compareAllEstimate: 'Working out the cost…',
  semanticDupesScan: 'Comparing…',
  semanticMerge: 'Merging.',
};
function busyRingLabel(key) {
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(BUSY_LABELS, key)) return BUSY_LABELS[key];
  if (key.indexOf('group:') === 0) return 'Repairing.';
  if (key.indexOf('semanticMergeOne:') === 0) return 'Merging.';
  return 'Saving…';
}

// ── THE THREE LANES ────────────────────────────────────────────────────────
// What a row costs you decides where it stands: Free repairs (no AI, no cost, no
// page deleted), Your decision (only you can tell), AI help (every button says what
// it costs). Three lanes in one card, each drawn only when it has something to show.
// A lane whose last row just left keeps its head while it holds the trace, "Repaired
// 2 just now", so saying so moves nothing under it; the next Check again takes it.
const ISSUE_PAGE = 20;
const FREE_ROWS = [
  { key: 'missingBacklinks', type: 'missingBacklinks', label: 'Pages missing a link back' },
  { key: 'folderPrefixLinks', type: 'folderPrefixLinks', label: 'Links written with a folder name' },
  { key: 'summaryLinkSections', type: 'summaryLinkSections', label: 'Summaries with untidy link lists' },
  { key: 'brokenLinks', type: 'brokenLinks', label: 'Broken links with a known target', where: (i) => !!i.suggestedTarget },
];
// The order fixAllSafe runs them in (src/brain/health.js), without the two that delete
// a page: health.js records an ordering effect, and this lane promises no page deleted.
const FREE_REPAIR_ORDER = ['folderPrefixLinks', 'missingBacklinks', 'brokenLinks', 'summaryLinkSections'];

function freeRepairCount(report, type) {
  const list = (report && report[type]) || [];
  return type === 'brokenLinks' ? list.filter((i) => i.suggestedTarget).length : list.length;
}

function n0(v) { return (Number(v) || 0).toLocaleString('en-US'); }

function renderAnchorHere(anchor, crossMountBusy) {
  return (state.confirm && state.confirm.anchor === anchor) ||
    (state.pendingPlan && state.pendingPlan.anchor === anchor) ||
    (state.rowLines && state.rowLines[anchor])
    ? renderAnchorStack(anchor, crossMountBusy) : '';
}

function renderLaneHead(lane, title, line, readingHtml, actionHtml) {
  return '<div class="dm-lane-head" data-row-key="lane-head:' + lane + '">' +
      '<span class="dm-lane-title">' + title + '</span>' +
      '<span class="dm-lane-line">' + line + '</span>' +
      '<span class="dm-lane-end dm-lane-end-' + lane + '"><span class="dm-lane-reading">' + readingHtml + '</span>' + (actionHtml || '') + '</span>' +
    '</div>';
}

function renderLaneTrace(lane) {
  const t = state.healthTrace;
  if (!t || t.slug !== state.activeSlug || t.lane !== lane) return '';
  return icon('check', 13) + '<span>' + escapeHtml(t.text) + ' ' +
    '<span data-age-at="' + escapeHtml(t.at) + '" data-age-text>just now</span></span>';
}

// A row with nothing to open has no chevron: it is a line, not a fold.
function renderPlainRow(key, labelHtml, pill, metaHtml, actionHtml) {
  return '<div class="cur-fold dm-group dm-lane-plain" data-group-key="' + escapeHtml(key) + '">' +
      '<div class="cur-fold-summary dm-group-summary">' +
        '<span class="cur-fold-label dm-group-label">' + labelHtml + '</span>' +
        (pill != null ? '<span class="cur-fold-pill dm-group-pill">' + escapeHtml(pill) + '</span>' : '') +
        (metaHtml ? '<span class="cur-fold-meta dm-group-meta">' + metaHtml + '</span>' : '') +
        (actionHtml || '') +
      '</div>' +
    '</div>';
}

function renderShowMore(key, hidden) {
  return hidden > 0
    ? '<div class="dm-issue-more" data-row-key="more:' + escapeHtml(key) + '"><button class="btn btn-secondary btn-xs dm-show-more-btn" data-more-group="' + escapeHtml(key) + '">Show ' + n0(Math.min(hidden, ISSUE_PAGE)) + ' more</button></div>'
    : '';
}

// One lane row over its items: a long list shows a page, and says how many more.
function renderIssueFold(o) {
  const { key, type, label, issues, readonly, crossMountBusy } = o;
  const open = state.expandedGroups.has(key);
  const left = state.leftRows || {};
  const merged = issues.slice();
  for (const k of Object.keys(left)) {
    const l = left[k];
    if (l.group !== key || l.slug !== state.activeSlug) continue;
    // Brought back from the list below: it is an ordinary row again, in the report.
    if (issues.some((i) => JSON.stringify(i) === JSON.stringify(l.issue))) continue;
    merged.splice(Math.min(l.index, merged.length), 0, l.issue);
  }
  if (merged.length === 0) return '';
  const visible = (state.groupVisible && state.groupVisible[key]) || ISSUE_PAGE;
  const rows = merged.slice(0, visible).map((issue) => {
    const rowKey = 'issue:' + type + ':' + JSON.stringify(issue);
    return renderIssueRow(type, issue, readonly, {
      saving: !!(state.rowBusy && state.rowBusy.has(rowKey)),
      left: !!left[rowKey] && !issues.some((i) => JSON.stringify(i) === JSON.stringify(issue)),
      arming: !!(left[rowKey] && left[rowKey].arming) || !!(state.rowArming && state.rowArming[rowKey]),
      afterHtml: state.rowLines && state.rowLines[rowKey] ? renderOutcomeLine(state.rowLines[rowKey]) : '',
    });
  }).join('');
  const stack = renderAnchorHere('group:' + key, crossMountBusy);
  return renderFoldRow({
    key, label, pill: n0(issues.length), open, alias: 'dm',
    metaHtml: o.metaHtml, actionHtml: o.actionHtml || '',
    bodyHtml: (open ? stack : '') + rows + renderShowMore(key, merged.length - visible),
  }) + (open ? '' : stack);
}

function repairButton(type, count, crossMountBusy) {
  const busy = state.busyKey === 'group:' + type;
  const disabled = crossMountBusy || !!state.busyKey;
  return '<button class="btn btn-secondary dm-group-fixall-btn" data-fixall="' + type + '"' + (busy ? ' aria-busy="true" aria-disabled="true"' : (disabled ? ' disabled' : '')) + '>' +
    (busy ? buttonRingHtml() + ' Repairing…' : 'Repair ' + n0(count)) + '</button>';
}

function mergeRowButton(type, count, crossMountBusy) {
  const busy = state.busyKey === 'group:' + type;
  const disabled = crossMountBusy || !!state.busyKey;
  return '<button class="btn btn-secondary dm-group-fixall-btn" data-fixall="' + type + '"' + (busy ? ' aria-busy="true" aria-disabled="true"' : (disabled ? ' disabled' : '')) + '>' +
    (busy ? buttonRingHtml() + ' Merging…' : 'Merge ' + n0(count)) + '</button>';
}

function deletesReading(pages) {
  return '<span class="dm-lane-deletes">deletes ' + n0(pages) + (pages === 1 ? ' page' : ' pages') + '</span>';
}

function renderHealthLanes(domain, report, readonly, crossMountBusy) {
  return renderFreeLane(report, readonly, crossMountBusy) +
    renderDecisionLane(report, readonly, crossMountBusy) +
    (readonly ? '' : renderAiLane(domain, report, crossMountBusy));
}

function renderFreeLane(report, readonly, crossMountBusy) {
  const rows = [];
  let repairable = 0;
  let total = 0;
  for (const r of FREE_ROWS) {
    const issues = r.where ? (report[r.type] || []).filter(r.where) : (report[r.type] || []);
    if (issues.length === 0) continue;
    const count = freeRepairCount(report, r.type);
    repairable++;
    total += count;
    rows.push(renderIssueFold({ key: r.key, type: r.type, label: r.label, issues, readonly, crossMountBusy,
      actionHtml: readonly ? '' : repairButton(r.type, count, crossMountBusy) }));
  }
  const drift = Array.isArray(report.indexDrift) ? report.indexDrift[0] : null;
  if (drift) {
    const busy = state.busyKey === 'indexRebuildPlan';
    const disabled = !!state.busyKey || crossMountBusy;
    // With nothing missing from the list, what the count counts is rows whose page has gone.
    const count = Number(drift.missing) || Number(drift.stale) || 0;
    rows.push(renderPlainRow('indexDrift', Number(drift.missing) > 0 ? 'Pages missing from the page list' : 'Rows in the page list with no page', n0(count), '', readonly ? '' : actionChip({
      action: 'indexPlan', alias: 'dm',
      attrs: busy ? ' aria-busy="true" aria-disabled="true"' : (disabled ? ' disabled' : ''),
      leadHtml: busy ? buttonRingHtml() : '', label: busy ? 'Working it out…' : 'Preview the rebuild',
    })) + renderAnchorHere('group:indexDrift', crossMountBusy));
  }
  const trace = renderLaneTrace('free');
  const here = renderAnchorHere('lane:free', crossMountBusy);
  const end = renderAnchorHere('lane-end:free', crossMountBusy);
  if (rows.length === 0 && !trace && !here && !end) return '';
  if (readonly) return renderFoldRows(rows.join(''), { alias: 'dm' });
  const running = state.busyKey === 'laneFree';
  const run = state.laneRun;
  const reading = running && run ? 'Repairing ' + n0(run.i) + ' of ' + n0(run.n) + '…' : '';
  const button = repairable >= 2 || running
    ? '<button class="btn btn-secondary dm-lane-btn" id="dm-repair-all-btn"' + (running ? ' aria-busy="true" aria-disabled="true"' : ((state.busyKey || crossMountBusy) ? ' disabled' : '')) + '>' +
        (running ? buttonRingHtml() + ' Repairing…' : 'Repair all ' + n0(total)) + '</button>'
    : '';
  return '<div class="dm-lane" data-row-key="lane:free">' +
    renderLaneHead('free', 'Free repairs', 'No AI, no cost, no page deleted.', reading ? escapeHtml(reading) : trace, button) +
    here +
    renderFoldRows(rows.join(''), { alias: 'dm' }) +
    end +
  '</div>';
}

function renderDecisionLane(report, readonly, crossMountBusy) {
  const rows = [];
  const scan = activeSemanticScan();
  const open = scan ? scan.pairs.filter((p) => p.status === 'open') : [];
  // A walk you left can hold pages no open pair names: the merge that closed their pair was yours.
  const waitingHere = open.length + ((scan && scan.walkWaiting) || 0);
  // SPELLING VARIANTS COMES FIRST. A batch settles pairs in the list under Possible
  // duplicates, and pairs settled above the press moved it by 973 px at 1280.
  const duplicatesAt = rows.length;
  if (waitingHere > 0) {
    rows.push(renderPlainRow('duplicates', 'Possible duplicates', n0(waitingHere), '',
      readonly ? '' : '<button class="btn btn-secondary dm-review-btn" data-review="1">Review</button>'));
  }
  const batch = readonly || (scan && scan.holdSpelling) ? [] : liveBatchPairs();
  const running = state.busyKey === 'semanticMerge';
  if (batch.length > 0 || running) {
    const isOpen = state.expandedGroups.has('spelling');
    const stack = renderAnchorHere('group:spelling', crossMountBusy);
    const visible = (state.groupVisible && state.groupVisible.spelling) || ISSUE_PAGE;
    rows.push(renderFoldRow({
      key: 'spelling', label: 'Spelling variants', pill: n0(batch.length), open: isOpen, alias: 'dm',
      // The line stays while the last of them goes: at phone width it is a line of its own.
      metaHtml: batch.length ? deletesReading(batch.length) : '<span class="dm-lane-deletes">&nbsp;</span>',
      actionHtml: '<button class="btn btn-secondary" id="dm-semantic-merge-btn"' + (running ? ' aria-busy="true" aria-disabled="true"' : ((state.busyKey || crossMountBusy) ? ' disabled' : '')) + '>' +
        (running ? buttonRingHtml() + ' Merging…' : 'Merge ' + n0(batch.length)) + '</button>',
      bodyHtml: (isOpen ? stack : '') + batch.slice(0, visible).map((p) => renderFoldItem({
        alias: 'dm', rowKey: 'spelling:' + semanticPairKey(p), main: p.removeSlug + ' → ' + p.keepSlug,
      })).join('') + renderShowMore('spelling', batch.length - visible),
    }) + (isOpen ? '' : stack));
    // It was pushed after Possible duplicates' row: it goes in front of it.
    if (rows.length > duplicatesAt + 1) rows.unshift(rows.pop());
  } else {
    // Its row has gone: what the batch has to say stays where the batch was pressed.
    rows.unshift(renderAnchorHere('group:spelling', crossMountBusy));
  }
  const cross = report.crossFolderDupes || [];
  if (cross.length) {
    rows.push(renderIssueFold({ key: 'crossFolderDupes', type: 'crossFolderDupes', label: 'Same name in two folders', issues: cross, readonly, crossMountBusy,
      metaHtml: deletesReading(deletedPageCount('crossFolderDupes', cross)),
      actionHtml: readonly ? '' : mergeRowButton('crossFolderDupes', cross.length, crossMountBusy) }));
  }
  const hyphen = report.hyphenVariants || [];
  if (hyphen.length) {
    rows.push(renderIssueFold({ key: 'hyphenVariants', type: 'hyphenVariants', label: 'Nearly the same name', issues: hyphen, readonly, crossMountBusy,
      metaHtml: deletesReading(deletedPageCount('hyphenVariants', hyphen)),
      actionHtml: readonly ? '' : mergeRowButton('hyphenVariants', hyphen.length, crossMountBusy) }));
  }
  rows.push(renderIssueFold({ key: 'orphans', type: 'orphans', label: 'Pages nothing links to', issues: report.orphans || [], readonly, crossMountBusy }));
  rows.push(renderIssueFold({ key: 'brokenLinksOpen', type: 'brokenLinks', label: 'Broken links with no target',
    issues: (report.brokenLinks || []).filter((i) => !i.suggestedTarget), readonly, crossMountBusy }));
  // THE GROUP COUNTS THE LIST IT OPENS (v3.72.1, F5). `counts.dismissed` is the number
  // of current-scan issues a dismissal hid, which excludes every kept-apart pair and
  // every record whose issue is gone. The route sends the record count; an older
  // server's report falls back to the old figure.
  rows.push(renderDismissedGroup(Number.isInteger(report.dismissedRecords) ? report.dismissedRecords : report.counts.dismissed));
  const body = rows.join('');
  const trace = renderLaneTrace('decision');
  const here = renderAnchorHere('lane-end:decision', crossMountBusy);
  if (!body && !trace && !here) return '';
  if (readonly) return renderFoldRows(body, { alias: 'dm' });
  return '<div class="dm-lane" data-row-key="lane:decision">' +
    renderLaneHead('decision', 'Your decision', 'Only you can tell. Nothing happens until you choose.', trace, '') +
    renderFoldRows(body, { alias: 'dm' }) +
    here +
  '</div>';
}

// The duplicate quote, which the button wears. It needs the pass over every page name
// (about 18 s on 3,500 pages), so a domain nobody compares never pays for it: it is
// read when this row is on screen, or right after a count has done that pass anyway.
// What the confirm says is always fetched at the press, never this.
function activeSemanticQuote() {
  const q = state.semanticQuote;
  if (q && q.slug === state.activeSlug) return q;
  // A full reading of the panel drops the quote, and with the row off screen nothing asks again,
  // so the button sat disabled with no price. The last count's figures are still a price.
  const s = activeSemanticScan();
  return s && s.lastQuote ? { slug: s.slug, est: s.lastQuote, forNext: s.lastQuote.nextPairs, stale: true } : null;
}

function renderCompareRow(runsOn, busy, crossMountBusy) {
  const s = activeSemanticScan();
  const q = activeSemanticQuote();
  const est = q && q.est && !q.est.error ? q.est : null;
  const c = (s && s.coverage) || (est ? semanticCoverageFrom(est) : null);
  const estimating = state.busyKey === 'semanticDupesEstimate';
  const running = state.busyKey === 'semanticDupesScan';
  const quoting = !!state.semanticQuoteLoading && !est;
  const counting = !!(s && s.counting && !c);
  const p = state.aiProgress && state.aiProgress.key === 'semanticDupesScan' ? state.aiProgress : null;
  let reading = compareAll.reading(state.activeSlug);
  if (reading) { /* the job says where it is */ }
  else if (running) reading = p ? 'Comparing ' + n0(p.processed) + ' of ' + n0(p.total) + '…' : 'Comparing…';
  else if (estimating || quoting || counting) {
    // On a large domain the pass over the page names takes seconds: say how far it is.
    const cp = state.countProgress && state.countProgress.slug === state.activeSlug ? state.countProgress.percent : 0;
    reading = cp > 0 ? 'Working out the cost… ' + cp + '%' : 'Working out the cost…';
  }
  else if (!c) reading = 'No pairs compared yet';
  else if (c.total === 0) reading = 'No two page names look alike';
  else if (c.left === 0) reading = c.total === 1 ? 'The 1 pair was compared' : 'All ' + n0(c.total) + ' pairs compared';
  else if (c.checked === 0) reading = 'No pairs compared yet';
  else reading = (s && s.counting ? 'About ' : '') + n0(c.checked) + ' of ' + n0(c.total) + (c.total === 1 ? ' pair compared' : ' pairs compared');
  const noKeyAttrs = aiActionDisabledAttrs(runsOn, 'dm-quick-runs-on');
  // A RECOUNT DISABLES NOTHING. The figure on the button stands while the count moves, scaled
  // to what the button says it will send; the question re-reads it at the press.
  const fits = est && c && (q.forNext === c.next || est.candidatePairs === c.next);
  const scaled = est && c && !fits && est.candidatePairs > 0 && typeof est.estimatedUsd === 'number'
    ? Object.assign({}, est, { estimatedUsd: est.estimatedUsd * (c.next / est.candidatePairs) }) : est;
  const cost = est && c ? (costReadout(scaled, { compact: true }) || '') : '';
  // A button that spends says what it costs. With no figure yet it waits; a quote that
  // failed leaves it pressable, because the press asks again and says why on the row.
  const quoteFailed = !!(q && q.est && q.est.error);
  const label = c && c.next > 0 && !estimating && !quoting ? 'Compare the next ' + n0(c.next) : 'Compare the next…';
  const button = c && c.left === 0 ? '' : actionChip({
    tier: 'ai', action: 'semanticDupes', alias: 'dm',
    attrs: estimating ? ' aria-busy="true" aria-disabled="true"' : (noKeyAttrs || ((busy || crossMountBusy || quoting || counting || (!cost && !quoteFailed)) ? ' disabled' : '')),
    leadHtml: estimating ? buttonRingHtml() : icon('sparkles', 12),
    label, cost: estimating ? '' : cost,
  });
  const failed = s && s.failedPairs > 0 && !s.failedAll
    ? '<div class="dm-lane-note" data-row-key="compare-failed">' + n0(s.failedPairs) + (s.failedPairs === 1 ? ' pair' : ' pairs') + ' could not be compared because the AI call failed. They will be tried again next time.</div>'
    : '';
  const meta = '<span class="dm-compare-reading" data-compare-reading>' + escapeHtml(reading) + '</span>';
  const stack = renderAnchorHere('group:compare', crossMountBusy);
  // One node whatever it holds, so a first run does not replace the row under the
  // pointer: with nothing to forget yet it simply cannot open.
  const canForget = !!(c && c.checked > 0);
  const row = renderFoldRow({
    key: 'compare', hostClass: canForget ? '' : 'dm-group-nofold', label: 'Compare pages for duplicates',
    open: canForget && state.expandedGroups.has('compare'), alias: 'dm', metaHtml: meta, actionHtml: compareAll.actions(state.activeSlug, button, c, { noKeyAttrs, disabled: !!(busy || crossMountBusy) }),
    bodyHtml: canForget ? '<div class="dm-plan-actions" data-row-key="sem-reset"><button class="btn btn-secondary btn-xs" id="dm-semantic-reset-btn"' + ((busy || (s && s.counting) || compareAll.running(state.activeSlug)) ? ' disabled' : '') + '>Forget all comparisons</button></div>' : '',
  });
  const arrivals = state.compareArrivals && state.compareArrivals.slug === state.activeSlug ? state.compareArrivals.count : 0;
  return (canForget ? row : row.replace('<summary class="', '<summary tabindex="-1" class="')) + stack + failed + compareAll.line(state.activeSlug, arrivals);
}

function renderSuggestRow(key, action, labelText, busy, crossMountBusy, runsOn) {
  return renderPlainRow(key, escapeHtml(labelText), null, '', quickAiButton(action, 'Suggest', busy, crossMountBusy, runsOn)) +
    renderAnchorHere('group:' + key, crossMountBusy);
}

// THE AI ACTIONS ARE NEVER HIDDEN (v3.67.0): with no key they are disabled, described
// by the kit's no-key line, whose door is the shared one to Providers & keys.
function renderAiLane(domain, report, crossMountBusy) {
  const busy = state.busyKey;
  const runsOn = state.aiRunsOn || (state.aiAvailable ? null : { job: 'wiki-health', needsKey: true });
  const orphans = (report.orphans || []).length;
  const broken = (report.brokenLinks || []).length;
  const rows = renderCompareRow(runsOn, busy, crossMountBusy) +
    (orphans > 0 ? renderSuggestRow('aiOrphans', 'orphans', 'Find links for ' + n0(orphans) + (orphans === 1 ? ' page' : ' pages') + ' nothing links to', busy, crossMountBusy, runsOn) : '') +
    (broken > 0 ? renderSuggestRow('aiBroken', 'brokenLinks', 'Find targets for ' + n0(broken) + (broken === 1 ? ' broken link' : ' broken links'), busy, crossMountBusy, runsOn) : '');
  const runLine = renderRunsOn(runsOn, { id: 'dm-quick-runs-on', figuresNote: 'each action shows its cost' });
  const spent = state.aiSpent && domain && state.aiSpent.slug === domain.slug
    ? renderSpent(state.aiSpent.spent, { id: 'dm-quick-spent', lastRun: true }) : '';
  return '<div class="dm-lane dm-lane-ai" data-row-key="lane:ai">' +
    renderLaneHead('ai', 'AI help', 'Uses your AI model. Each action shows its cost first.', '', '') +
    renderFoldRows(rows, { alias: 'dm' }) +
    '<div class="dm-lane-run">' + runLine + spent + '</div>' +
  '</div>';
}

function quickAiButton(key, label, busy, crossMountBusy, runsOn) {
  const est = state.estimates[key];
  let costText = null;
  if (est === 'loading') costText = '…';
  else costText = costReadout(est, { compact: true });
  // No figure yet is not a figure: it waits for one. (Stage 2: every AI button carries its cost.)
  const disabled = busy || crossMountBusy || !est || est === 'loading' || est.error;
  const running = (busy === key + 'Plan' || busy === key + 'Scan' || busy === key + 'Estimate');
  // No key: disabled, never hidden, described by the no-key run line (v3.67.0).
  // `aiActionDisabledAttrs` is '' whenever a run is possible, so the ordinary
  // busy/estimate reasons keep their own plain `disabled`.
  const noKeyAttrs = aiActionDisabledAttrs(runsOn, 'dm-quick-runs-on');
  return actionChip({
    tier: 'ai', action: key, alias: 'dm',
    attrs: running ? ' aria-busy="true" aria-disabled="true"' : noKeyAttrs, disabled: !!disabled,
    // The sparkles mark (token spend) gives way to the ring only while THIS action
    // is the one running: the spend has already happened by then.
    leadHtml: running ? buttonRingHtml() : icon('sparkles', 12),
    label,
    // Running, the spend is already decided and the ring needs the room: the
    // button keeps the width it had when pressed.
    cost: running ? '' : (costText || ''),
  });
}

function renderConfirmCard() {
  const c = state.confirm;
  const p = c.busy && c.busyCount && state.aiProgress && state.aiProgress.key === state.busyKey ? state.aiProgress : null;
  const busyWords = p ? c.busyCount.replace('{i}', n0(p.processed)).replace('{n}', n0(p.total)) : (c.busyLabel || 'Saving…');
  const busyAttr = c.busy ? ' aria-busy="true" aria-disabled="true"' : '';
  // ONE LOOK PER CONSEQUENCE. A deleting yes is danger and names what it deletes; a
  // paying yes is AI and wears its cost; anything else is plain. Nothing here is
  // primary, so the section never leans toward deleting.
  const yes = c.refused ? '<button class="btn btn-secondary" id="dm-confirm-settings">' + escapeHtml(c.settingsLabel || 'Open scan limits') + '</button>'
    : c.tier === 'danger' ? '<button class="btn btn-danger" id="dm-confirm-yes"' + busyAttr + '>' + (c.busy ? escapeHtml(busyWords) : escapeHtml(c.confirmLabel)) + '</button>'
    : c.tier === 'ai' ? '<button class="btn btn-ai" id="dm-confirm-yes"' + busyAttr + '>' + (c.busy ? escapeHtml(busyWords)
      : '<span class="cur-action-label dm-quick-label">' + escapeHtml(c.confirmLabel) + '</span>' + (c.costText ? '<span class="cur-action-cost dm-quick-cost">' + escapeHtml(c.costText) + '</span>' : '')) + '</button>'
    : '<button class="btn btn-secondary" id="dm-confirm-yes"' + busyAttr + '>' + (c.busy ? escapeHtml(busyWords) : escapeHtml(c.confirmLabel || 'Continue')) + '</button>';
  return (
    '<div class="dm-confirm-card" data-row-key="confirm" role="group" aria-label="' + escapeHtml(c.title) + '">' +
      '<div class="dm-confirm-title">' + escapeHtml(c.title) + '</div>' +
      '<div class="dm-confirm-body">' + escapeHtml(c.body) + '</div>' +
      (c.warn ? '<div class="dm-confirm-warn">' + escapeHtml(c.warn) + '</div>' : '') +
      '<div class="dm-confirm-actions">' + yes +
        '<button class="btn btn-secondary" id="dm-confirm-no"' + (c.busy ? ' disabled' : '') + '>' + (c.refused ? 'Close' : 'Cancel') + '</button>' +
      '</div>' +
    '</div>'
  );
}

// A question answered in the drawer, for the moment its answer is read: the card as it
// was, its sentence in the place of its buttons (as decorateLeavingRow does on the page).
function renderAnsweredCard(a) {
  return '<div class="dm-confirm-card" data-row-key="confirm" role="group" aria-label="' + escapeHtml(a.title) + '">' +
      '<div class="dm-confirm-title">' + escapeHtml(a.title) + '</div>' +
      '<div class="dm-confirm-body">' + escapeHtml(a.body) + '</div>' +
      (a.warn ? '<div class="dm-confirm-warn">' + escapeHtml(a.warn) + '</div>' : '') +
      '<div class="dm-confirm-actions"><span class="dm-row-done" tabindex="-1">' + icon('check', 13) + '<span>' + escapeHtml(a.text) + '</span></span></div>' +
    '</div>';
}

function renderPendingPlan(crossMountBusy) {
  const p = state.pendingPlan;
  const busy = state.busyKey || crossMountBusy;
  const lines = [];
  let sampleHtml = '';
  let applyLabel = 'Apply';
  let applyBusy = 'Applying…';
  let discardLabel = 'Discard';
  const links = (v) => n0(v) + (Number(v) === 1 ? ' link' : ' links');
  if (p.kind === 'brokenLinks') {
    const s = p.summary || {};
    lines.push(links(s.retarget) + (Number(s.retarget) === 1 ? ' will point' : ' will point') + ' to an existing page, and ' + n0(s.strip) + (Number(s.strip) === 1 ? ' becomes' : ' become') + ' plain text because no page matches.');
    lines.push(GIT_UNDO_NOTE);
  } else if (p.kind === 'indexRebuild') {
    // Every number, the size change and every warning sit in the card itself,
    // never behind a <details> (the v3.16.1 rule).
    const s = p.summary || {};
    const add = Number(s.add) || 0;
    const rm = Number(s.removeStale) || 0;
    const keep = Number(s.keepDescriptions) || 0;
    const rp = Number(s.repoint) || 0;
    const mg = Number(s.mergeDuplicates) || 0;
    const before = Number(s.bytesBefore) || 0;
    const after = Number(s.bytesAfter) || 0;
    const summary = countOf(add, 'page joins', 'pages join') + ' the page list and ' + countOf(rm, 'row that points to a missing page is', 'rows that point to missing pages are') + ' removed. ' +
      countOf(keep, 'description stays', 'descriptions stay') + ' as written.';
    lines.push(summary);
    if (rp > 0) lines.push(countOf(rp, 'row now points', 'rows now point') + ' to the page ' + (rp === 1 ? 'it names' : 'they name') + '.');
    if (mg > 0) lines.push(countOf(mg, 'repeated row becomes', 'repeated rows become') + ' one.');
    const sm = p.samples || {};
    const adds = (Array.isArray(sm.add) ? sm.add : []).slice(0, 5);
    const rms = (Array.isArray(sm.removeStale) ? sm.removeStale : []).slice(0, 5);
    // ONE emission site for the code-face literal (a path or a [[wikilink]]).
    const line = (literal, desc) => '<div class="dm-plan-detail"><span class="mono">' + escapeHtml(literal) + '</span>'
      + (desc ? ' <span class="dm-plan-data">' + escapeHtml(desc) + '</span>' : '') + '</div>';
    if (adds.length) sampleHtml += '<div class="dm-plan-detail">For example, added:</div>' + adds.map((a) => line(a.path, a.description)).join('');
    if (rms.length) {
      sampleHtml += '<div class="dm-plan-detail">Removed, because the page no longer exists:</div>'
        + rms.map((r) => line(/^\[\[/.test(String(r.target)) ? r.target : '[[' + r.target + ']]', r.description)).join('');
    }
    const more = Math.max(0, add - adds.length) + Math.max(0, rm - rms.length);
    if (sampleHtml && more > 0) sampleHtml += '<div class="dm-plan-detail">And ' + fmtInt(more) + ' more.</div>';
    lines.push('New descriptions come from each page’s title or first line. No AI, no cost. The list is sorted into Summaries, Entities and Concepts. ' +
      (after >= before ? 'It grows from ' : 'It shrinks from ') + (s.indexExists === false ? '0 KB' : fmtKB(before)) + ' to ' + fmtKB(after) + '.');
    if (Number(s.unlinkable) > 0) lines.push(countOf(s.unlinkable, 'page has a file name', 'pages have file names') + ' that cannot be linked (a leading or trailing space, or | [ ] #) and ' + (Number(s.unlinkable) === 1 ? 'is left out. Rename it to include it.' : 'are left out. Rename them to include them.'));
    if (Number(s.unaddressable) > 0) lines.push(countOf(s.unaddressable, 'concept page shares a name with an entity page and is', 'concept pages share a name with an entity page and are') + ' left out. Merge those first.');
    lines.push(GIT_UNDO_NOTE);
    applyLabel = 'Rebuild the list';
    applyBusy = 'Rebuilding…';
    discardLabel = 'Cancel';
  } else {
    const s = p.summary || {};
    lines.push(n0(s.rescuable) + (Number(s.rescuable) === 1 ? ' page' : ' pages') + ' found a home; ' + n0(s.noHome) + (Number(s.noHome) === 1 ? ' is' : ' are') + ' left for you.');
    lines.push('Each one gets one new link, from the page that should mention it.');
    lines.push(GIT_UNDO_NOTE);
    applyLabel = 'Add these links';
    applyBusy = 'Adding…';
  }
  const first = lines.shift();
  return (
    '<div class="dm-plan-card" data-row-key="plan">' +
      '<div class="dm-plan-title">Nothing is written yet.</div>' +
      '<div class="dm-plan-summary">' + escapeHtml(first) + '</div>' +
      lines.map((l) => '<div class="dm-plan-detail">' + escapeHtml(l) + '</div>').join('') +
      sampleHtml +
      '<div class="dm-plan-actions">' +
        '<button class="btn btn-secondary" id="dm-plan-apply-btn"' + (state.busyKey === p.kind + 'Apply' ? ' aria-busy="true" aria-disabled="true"' : (busy ? ' disabled' : '')) + '>' + (state.busyKey === p.kind + 'Apply' ? applyBusy : applyLabel) + '</button>' +
        '<button class="btn btn-secondary" id="dm-plan-discard-btn"' + (busy ? ' disabled' : '') + '>' + discardLabel + '</button>' +
      '</div>' +
      (crossMountBusy ? '<div class="dm-plan-detail dm-quick-note-busy">An earlier fix on this domain is still running. Wait for it to finish before starting another.</div>' : '') +
    '</div>'
  );
}

function renderIssueRow(type, issue, readonly, rowView) {
  let main = '';
  let meta = '';
  let dismissible = false;
  switch (type) {
    case 'brokenLinks':
      main = escapeHtml(issue.sourceFile) + ' → [[' + escapeHtml(issue.linkText) + ']]';
      // The SLUG is code-shaped and goes in mono; the word "suggests" is
      // prose and stays in the sans face. `.dm-issue-main` already carried
      // `mono` on every row, so this meta column was the last place in the
      // health table rendering a wiki slug in the body face.
      if (issue.suggestedTarget) meta = 'goes to <span class="mono">' + escapeHtml(issue.suggestedTarget) + '</span>';
      else dismissible = true;
      // One row per link in a page. A page that writes the same broken link twice
      // is one thing to decide, and one Dismiss, and it says how many times it occurs.
      if (Number(issue.occurrences) > 1) meta += (meta ? ' · ' : '') + Number(issue.occurrences) + ' times on this page';
      break;
    case 'orphans':
      main = escapeHtml(issue.path);
      dismissible = true;
      break;
    case 'crossFolderDupes':
      main = 'keep ' + escapeHtml(issue.keep) + ', delete ' + escapeHtml(issue.remove);
      break;
    case 'hyphenVariants':
      main = escapeHtml((issue.files || []).join(', '));
      meta = 'becomes <span class="mono">' + escapeHtml(issue.suggestedSlug || '') + '</span>';
      break;
    case 'folderPrefixLinks':
      main = escapeHtml(issue.sourceFile) + ' → [[' + escapeHtml(issue.linkText) + ']]';
      break;
    case 'missingBacklinks':
      main = escapeHtml(issue.summary) + ' ↔ ' + escapeHtml(issue.entity);
      break;
    case 'summaryLinkSections': {
      // v3.84.0 — path in the mono column, counts in prose. Every part with a
      // zero is omitted; nothing is removed that carries a label or a link.
      const n = (v) => Math.max(0, Number(v) || 0).toLocaleString('en-US');
      const dup = Number(issue.duplicateLines) || 0;
      const toC = Number(issue.conceptsToMove) || 0;
      const toE = Number(issue.entitiesToMove) || 0;
      const parts = [];
      if (dup > 0) parts.push(n(dup) + (dup === 1 ? ' repeated line' : ' repeated lines'));
      if (toC > 0) parts.push(n(toC) + (toC === 1 ? ' concept' : ' concepts') + ' filed under Entities');
      if (toE > 0) parts.push(n(toE) + (toE === 1 ? ' entity' : ' entities') + ' filed under Concepts');
      main = escapeHtml(issue.summary);
      meta = (parts.length ? '<span class="dm-item-fact">' + escapeHtml(parts.join(' \u00b7 ')) + '</span> ' : '') + '<span class="dm-item-fact">No link is removed.</span>';
      break;
    }
    default:
      // L7 fix: every other branch above escapes its interpolated fields;
      // this one didn't, and was unreachable until a 7th health category
      // is added — the moment that happens, this stops being defense in
      // depth and starts being the only thing standing between a scanned
      // page's own content and raw HTML injection into the issue row.
      main = escapeHtml(JSON.stringify(issue));
  }
  const canDismiss = !readonly && dismissible;
  const saving = !!(rowView && rowView.saving);
  // Left as is, this moment: the row stays where it was, says so, and offers the way
  // back. A second press anywhere takes it, because the choice has been made by then.
  if (rowView && rowView.left) {
    const k = 'issue:' + type + ':' + JSON.stringify(issue);
    return renderFoldItem({
      alias: 'dm', mainHtml: main, metaHtml: 'Left as is.', rowKey: k,
      actionHtml: '<button class="btn btn-secondary dm-left-undo-btn" data-left-key=\'' + escapeHtml(k) + '\'' + (saving ? ' aria-busy="true" aria-disabled="true"' : (rowView.arming ? ' disabled' : '')) + '>' + (saving ? 'Saving…' : 'Undo') + '</button>',
    });
  }
  return renderFoldItem({
    alias: 'dm', mainHtml: main, metaHtml: meta, rowKey: 'issue:' + type + ':' + JSON.stringify(issue),
    actionHtml: canDismiss ? '<button class="btn btn-secondary dm-dismiss-btn" data-dismiss-type="' + type + '" data-dismiss-issue=\'' + escapeHtml(JSON.stringify(issue)) + '\'' +
      (saving ? ' aria-busy="true" aria-disabled="true"' : (rowView && rowView.arming ? ' disabled' : '')) + '>' + (saving ? 'Saving…' : 'Leave as is') + '</button>' : '',
    afterHtml: rowView && rowView.afterHtml ? rowView.afterHtml : '',
  });
}

function renderDismissedGroup(count) {
  if (!count) return '';
  const open = state.expandedGroups.has('dismissed');
  let body;
  if (!open) {
    body = '';
  } else if (state.dismissedRecords === null) {
    // The loader paints as a fold item's quiet fact, so it carries the kit's
    // names beside this view's (shared/section.css owns the rules).
    body = gatedLoader(loadGate, 'Loading…', 'cur-fold-item cur-fold-item-meta dm-issue-row dm-issue-meta');
  } else {
    body = state.dismissedRecords.map((r) => {
      const rowKey = 'restore:' + JSON.stringify(r);
      const saving = !!(state.rowBusy && state.rowBusy.has(rowKey));
      return renderFoldItem({
        alias: 'dm', main: describeDismissed(r), meta: r.type === 'semanticDupe' ? 'kept both' : undefined, rowKey,
        actionHtml: '<button class="btn btn-secondary dm-restore-btn" data-restore-key=\'' + escapeHtml(JSON.stringify(r)) + '\'' +
          (saving ? ' aria-busy="true" aria-disabled="true"' : '') + '>' + (saving ? 'Saving…' : 'Bring back') + '</button>',
        afterHtml: state.rowLines && state.rowLines[rowKey] ? renderOutcomeLine(state.rowLines[rowKey]) : '',
      });
    }).join('') || renderFoldItem({ alias: 'dm', meta: 'Nothing is left as is.' });
  }
  return renderFoldRow({
    key: 'dismissed', hostClass: 'dm-group-dismissed', label: 'Left as is', labelClass: 'dm-dismissed-label',
    pill: open && Array.isArray(state.dismissedRecords) ? state.dismissedRecords.length : count,
    open, alias: 'dm', bodyHtml: body,
  });
}

// ── RECENT CHANGES (Undo, owner's decision 2026-11-07) ─────────────────────
// What Wiki health changed on this computer in the last 30 days, newest first,
// each with Undo. Undo asks first (the server checks every page is as the
// change left it), and its question and outcome draw under its own row.
function recentChangeCount() {
  if (Array.isArray(state.changeRecords)) return state.changeRecords.length;
  return state.health && Number.isInteger(state.health.recentChanges) ? state.health.recentChanges : 0;
}

// What a change puts back, in words that are true for every shape it can have: a
// merge (pages), a repair that also touched index.md (pages and the page list) and a
// Rebuild (the page list alone, which counts as no page). Pure, so a suite can read it.
function undoWords(c) {
  const n = Number(c.pages) || 0;
  const index = !!c.index;
  const what = n === 0 ? (index ? 'the page list' : 'nothing')
    : (n === 1 ? '1 page' : n0(n) + ' pages') + (index ? ' and the page list' : '');
  const one = (n === 1 && !index) || (n === 0 && index);
  const listed = (c.pageList || []).length ? ': ' + listPages(c.pageList) + '.' : '.';
  const these = n === 0 ? (index ? 'the page list' : 'nothing')
    : (n === 1 ? 'this page' : 'these ' + n0(n) + ' pages') + (index ? ' and the page list' : '');
  return {
    meta: what.charAt(0).toUpperCase() + what.slice(1),
    body: 'Puts back ' + these + (one ? ' exactly as it was' : ' exactly as they were') + ' before this change' + listed +
      (c.deleted && c.deleted.length ? ' ' + listPages(c.deleted) + (c.deleted.length === 1 ? ' comes back.' : ' come back.') : ''),
    done: n === 0 && index ? 'Undone. The page list is back as it was.'
      : one ? 'Undone. The page is back as it was.'
      : 'Undone. ' + what.charAt(0).toUpperCase() + what.slice(1) + ' are back as they were.',
  };
}

function changeMeta(c) {
  const words = undoWords(c).meta;
  const when = '<span data-age-at="' + escapeHtml(c.at) + '" data-age-text>' + escapeHtml(relTime(c.at)) + '</span>';
  if (c.status === 'stuck') return 'Could not finish undoing · ' + escapeHtml(words);
  // v4.11.1 (gate #14): "7 pages" is said ONCE. A title that already says
  // the count ("Fixed broken links in 7 pages") is not followed by it again.
  return (changeTitleSaysCount(c) ? '' : escapeHtml(words) + ' · ') + when;
}

/** True when the change's title already carries its page count ("… in 7 pages"). */
function changeTitleSaysCount(c) {
  const n = Number(c && c.pages) || 0;
  if (!n || (c && c.index)) return false;
  const phrase = n === 1 ? '1 page' : n0(n) + ' pages';
  return new RegExp('(^|\\D)' + phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(String(c.title || ''));
}

// Undo pressed on a row: its question and outcome draw under that row, and an
// earlier refusal on any change row goes, so the new question stands alone.
function pressUndoRow(id) {
  state.pressAnchor = 'change:' + id;
  state.pressOpener = 'change:' + id;
  for (const k of Object.keys(state.rowOutcomes)) if (k.indexOf('change:') === 0) delete state.rowOutcomes[k];
}

function renderChangesRow(readonly, crossMountBusy) {
  if (readonly) return '';
  // THE ROW IS ALWAYS THERE (outside a mirror), even at 0. A first change used to
  // make it appear under whatever was pressed, and the Scan details row under it
  // jumped 5 px in one frame (the light profiles of the browser walk).
  const count = recentChangeCount();
  const open = state.expandedGroups.has('changes');
  let body = '';
  if (open && !Array.isArray(state.changeRecords)) {
    body = gatedLoader(loadGate, 'Loading…', 'cur-fold-item cur-fold-item-meta dm-issue-row dm-issue-meta');
  } else if (open && !state.changeRecords.length) {
    body = renderFoldItem({ alias: 'dm', meta: 'Nothing was changed here in the last 30 days.' });
  } else if (open) {
    body = renderFoldItem({ alias: 'dm', meta: 'Kept for 30 days on this computer. Undo puts back every page of a change exactly as it was, or none: it refuses if any of them has changed since, and never reaches other computers.' }) +
      state.changeRecords.map((c) => {
        const rowKey = 'change:' + c.id;
        const busy = !!(state.rowBusy && state.rowBusy.has(rowKey));
        const action = c.status === 'ready'
          ? '<button class="btn btn-secondary dm-change-undo-btn" data-change-id="' + escapeHtml(c.id) + '"' +
              (busy ? ' aria-busy="true" aria-disabled="true"' : ((state.busyKey || crossMountBusy) ? ' disabled' : '')) + '>' +
              (busy ? 'Checking…' : 'Undo') + '</button>'
          // Undone keeps the row's shape: the mark stands where the button stood, so
          // nothing under it (the question, its answer) moves when the list is read again.
          : c.status === 'undone' ? '<span class="dm-change-done">' + icon('check', 13) + '<span>Undone</span></span>' : '';
        return renderFoldItem({ alias: 'dm', rowKey, main: c.title, metaHtml: changeMeta(c), actionHtml: action,
          afterHtml: renderAnchorStack(rowKey, crossMountBusy) });
      }).join('');
  }
  return renderFoldRow({
    key: 'changes', hostClass: 'dm-group-changes', label: 'Recent changes', labelClass: 'dm-dismissed-label',
    pill: count, open, alias: 'dm', bodyHtml: body,
  });
}

async function loadChangeRecords(slug) {
  const token = myMountToken;
  const gate = loadGate;
  if (gate) gate.begin();
  try {
    const data = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/changes');
    if (slug === state.activeSlug && isCurrentMount(token)) state.changeRecords = data.changes || [];
  } catch {
    if (slug === state.activeSlug && isCurrentMount(token)) state.changeRecords = [];
  }
  settleGate(gate, () => render(token));
}

function listPages(list) {
  const shown = list.slice(0, 5).join(', ');
  return list.length > 5 ? shown + ' and ' + n0(list.length - 5) + ' more' : shown;
}

// Undo, pressed: the server says whether every page is still as the change left
// it. If one is not, the row says which, and nothing is offered that would write.
async function askUndoChange(slug, id) {
  const token = myMountToken;
  const rowKey = 'change:' + id;
  state.rowBusy.add(rowKey);
  render(token);
  let check;
  try {
    check = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/changes/' + encodeURIComponent(id));
  } catch (err) {
    state.rowBusy.delete(rowKey);
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'error', text: 'Could not check this change: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => askUndoChange(slug, id) };
    render(token);
    return;
  }
  state.rowBusy.delete(rowKey);
  if (!isCurrentMount(token) || slug !== state.activeSlug) return;
  if (!check.ok) {
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'error', text: check.message || 'This change cannot be undone now.' };
    render(token);
    return;
  }
  const c = check.change;
  state.confirm = {
    anchor: rowKey,
    title: 'Undo “' + c.title + '”?',
    body: undoWords(c).body,
    warn: 'This works on this computer only. Another computer that already has this change gets these pages back after both computers back up again.',
    confirmLabel: 'Undo',
    busyLabel: 'Undoing…',
    run: () => runUndoChange(slug, id),
  };
  render(token);
}

async function runUndoChange(slug, id) {
  const token = myMountToken;
  const rowKey = 'change:' + id;
  try {
    const res = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/changes/' + encodeURIComponent(id) + '/undo', { method: 'POST' });
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'success', text: undoWords(res.change || {}).done };
  } catch (err) {
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = err.status === 409
      ? { key: rowKey, tone: 'error', text: plainError(err), detail: userMessageFrom(err).detail }
      : { key: rowKey, tone: 'error', text: 'Could not undo: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => askUndoChange(slug, id) };
  }
  if (state.expandedGroups.has('changes')) await loadChangeRecords(slug);
  await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
}

function describeDismissed(r) {
  switch (r.type) {
    case 'brokenLinks': return r.sourceFile + ' → [[' + r.linkText + ']]';
    case 'orphans': return r.path;
    case 'crossFolderDupes': return 'keep ' + r.keep + ', delete ' + r.remove;
    case 'hyphenVariants': return (r.files || []).join(', ');
    case 'folderPrefixLinks': return r.sourceFile + ' → [[' + r.linkText + ']]';
    case 'missingBacklinks': return r.summary + ' ↔ ' + r.entity;
    case 'semanticDupe': return (r.slugs || []).join(' / ');
    default: return r.type;
  }
}

// ── Event wiring for the health card ───────────────────────────────────────

// ONE LISTENER ON THE SECTION, FOR THE LIFE OF THE SECTION. The section's nodes
// now survive a paint (morphHealthSection), so the old per-node binding would
// stack a listener on every paint: Rescan, Fix-all, Apply plan and Merge are NOT
// idempotent, a duplicate listener is a duplicate request, and one of them
// deletes files. `__dmBound` is an expando rather than a `data-*` mark because
// the patch compares markup. A section that is replaced (a domain switch, a
// failed patch, a column whose shape moved) is a new node and binds once itself.
//
// The domain is stamped on the node and read at press time, so no closure holds
// on to one.
function bindHealthListeners(domain, readonly) {
  // `typeof` guarded: suites lift this function against a hand-written
  // `document` with no querySelector. With no section there is nothing to bind.
  const boundScope = typeof document.querySelector === 'function'
    ? document.querySelector('.dm-health') : null;
  if (!boundScope) return;
  boundScope.__dmHealthDomain = domain;
  if (boundScope.__dmBound) return;
  boundScope.__dmBound = true;
  boundScope.addEventListener('click', onHealthClick);
  // `toggle` does not bubble, so it is heard in capture.
  boundScope.addEventListener('toggle', onHealthToggle, true);
  boundScope.addEventListener('keydown', onHealthKeydown);
}

// A HELD KEY IS NOT A SECOND PRESS. Focus moves to the next row's control when a
// row leaves, so a repeating Enter would otherwise walk down the list acting on
// each one. Escape closes a question, and focus returns to what opened it.
function onHealthKeydown(e) {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('button, summary')) {
    e.preventDefault();
    return;
  }
  if (e.key === 'Escape' && state.confirm && !state.confirm.busy) {
    state.confirm = null;
    render(myMountToken);
  }
}

// `.then()` even for a synchronous target: mergeSemanticDuplicates only sets
// state.confirm and returns undefined, so `fn().catch` would itself throw. The
// wrapper turns a synchronous throw or a rejected promise into the same caught
// path, which is what LOW-3 (re-audit, third round) asked of these destructive
// dispatches: their targets end in an un-try-wrapped render(token) or loadHealth.
function dispatchHealthAction(fn) {
  Promise.resolve().then(fn).catch(reportAsyncActionFailure);
}

function onHealthClick(e) {
  const section = e.currentTarget;
  const domain = section.__dmHealthDomain;
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  const btn = target.closest('button');
  if (!btn || !section.contains(btn)) {
    noteHealthFoldPress(target, e);
    return;
  }
  // A DELEGATE ASKS. Measured on Chrome 156: a real press on a disabled button,
  // or on an icon inside one, reaches no listener at all, so this line does not
  // fire there. A script-dispatched click on the icon does reach this listener,
  // and engines have differed over the years about real ones. This section holds
  // Merge and Fix all, so the disabled state is checked rather than assumed.
  if (btn.disabled) return;
  // A working control keeps its focus by being aria-disabled instead (press
  // rule), and a row on its way out says what happened: neither takes a press.
  if (btn.getAttribute('aria-disabled') === 'true') return;
  if (typeof btn.closest === 'function' && btn.closest('[data-row-leaving]')) return;
  noteHealthPress(btn);
  // A control in a row's summary never toggles the row (v3.0.1-beta.18).
  if (typeof btn.closest === 'function' && btn.closest('summary')) e.preventDefault();

  if (compareAll.onClick(btn)) return;
  // A row's ›, Review… on a merge choice, Recent changes, Left as is: the drawer.
  if (btn.hasAttribute('data-health-open')) {
    openHealthDrawer(btn.getAttribute('data-health-open'));
    return;
  }
  // C-12 (v4.12.0): the garbled original-file names row opens the SAME
  // previewed fix as Backup's original-files drawer (views/sync/garbled.js);
  // a finished fix re-reads Health so the row and Recent changes follow.
  if (btn.hasAttribute('data-yh-garbled')) {
    const token = myMountToken;
    const slug = domain.slug;
    openGarbledDrawer({
      token, domain: slug, count: Number(btn.getAttribute('data-yh-garbled')) || 0,
      returnFocusTo: 'yh-open-garbled', openReader, isCurrentReader,
      onDone: () => { if (isCurrentMount(token)) loadHealth(slug, token, { silent: true, keepSemanticScan: true }).catch(reportAsyncActionFailure); },
    });
    return;
  }
  // F4 B (2026-12-08): the quiet "Add publication dates" row opens its drawer
  // (views/domain/published-dates.js): the preview on opening, one primary
  // "Add N dates"; a finished fill re-reads Health and the row keeps the outcome.
  if (btn.hasAttribute('data-yh-published')) {
    const token = myMountToken;
    const slug = domain.slug;
    openPublishedDrawer({
      token, domain: slug, pro: isPro(),
      returnFocusTo: 'yh-open-published', openReader, isCurrentReader,
      onDone: (outcome) => {
        state.publishedDone = outcome && outcome.added > 0 ? { slug, added: outcome.added } : null;
        if (isCurrentMount(token)) loadHealth(slug, token, { silent: true, keepSemanticScan: true }).catch(reportAsyncActionFailure);
      },
    });
    return;
  }
  if (btn.classList.contains('dm-review-btn')) {
    releaseArrivals(domain.slug);
    reviewDesk.open();
    healthHeadIntoView();
    return;
  }
  // The desk answers its own buttons (views/health-review.js).
  if (typeof btn.closest === 'function' && btn.closest('.hr-desk')) {
    dispatchHealthAction(() => reviewDesk.onClick(btn));
    return;
  }
  if (btn.classList.contains('dm-show-more-btn')) {
    const group = btn.dataset.moreGroup;
    state.groupVisible[group] = (state.groupVisible[group] || ISSUE_PAGE) + ISSUE_PAGE;
    render(myMountToken);
    return;
  }
  if (btn.classList.contains('dm-left-undo-btn')) {
    const key = btn.dataset.leftKey;
    undoLeftRow(domain.slug, key).catch(reportAsyncActionFailure);
    return;
  }
  if (btn.classList.contains('dm-outcome-retry')) {
    const key = btn.dataset.outcomeKey;
    const failed = state.rowOutcomes[key];
    delete state.rowOutcomes[key];
    if (failed && failed.retry) dispatchHealthAction(() => failed.retry());
    else render(myMountToken);
    return;
  }

  switch (btn.id) {
    case 'dm-rescan-btn': rescan(domain.slug); return;
    case 'dm-repair-all-btn': dispatchHealthAction(() => repairAllFree(domain.slug)); return;
    case 'dm-confirm-yes': {
      const asked = state.confirm;
      if (!asked || asked.busy || questionJustOpened()) return;
      asked.busy = true;
      render(myMountToken);
      // Closed by the outcome being filed, or here when the action has none (a
      // scan's result is its own card) or opened the next question itself.
      dispatchHealthAction(() => Promise.resolve(asked.run ? asked.run() : undefined).finally(() => {
        if (state.confirm === asked) { state.confirm = null; render(myMountToken); }
      }));
      return;
    }
    case 'dm-confirm-no': state.confirm = null; render(myMountToken); return;
    case 'dm-confirm-settings':
      state.confirm = null;
      requestSettingsSection('health');
      navigate('settings');
      return;
    case 'dm-plan-apply-btn': planLeaving = true; dispatchHealthAction(() => applyPendingPlan(domain.slug)); return;
    case 'dm-plan-discard-btn':
      state.pendingPlan = null;
      state.healthLive = 'Nothing was written.';
      render(myMountToken);
      return;
    case 'dm-semantic-merge-btn': dispatchHealthAction(() => mergeSemanticDuplicates(domain.slug)); return;
    case 'dm-semantic-reset-btn': dispatchHealthAction(() => confirmSemanticReset(domain.slug)); return;
    default: break;
  }

  const data = btn.dataset || {};
  if (btn.classList.contains('dm-quick-btn') && data.action) {
    const action = data.action;
    dispatchHealthAction(() => onQuickAction(domain.slug, action));
    return;
  }
  if (btn.classList.contains('dm-group-fixall-btn') && data.fixall) {
    e.preventDefault();
    e.stopPropagation(); // don't toggle the <details> — see v3.0.1-beta.18 note in CLAUDE.md
    dispatchHealthAction(() => confirmFixAllOfType(domain.slug, btn.dataset.fixall));
    return;
  }
  if (btn.classList.contains('dm-dismiss-btn') && data.dismissType) {
    const type = data.dismissType;
    const issue = JSON.parse(data.dismissIssue);
    dismissIssue(domain.slug, type, issue).catch(reportAsyncActionFailure);
    return;
  }
  if (btn.classList.contains('dm-restore-btn') && data.restoreKey) {
    undismissIssue(domain.slug, JSON.parse(data.restoreKey)).catch(reportAsyncActionFailure);
    return;
  }
  if (btn.classList.contains('dm-change-undo-btn') && data.changeId) {
    pressUndoRow(data.changeId);
    dispatchHealthAction(() => askUndoChange(domain.slug, data.changeId));
  }
}

// THE FOLD'S STATE IS RIGHT BEFORE ANY PAINT CAN READ IT. `toggle` is queued, so
// a paint landing between the press and the event would compose the fold from
// the old state, and now that the fold survives a paint that would undo the
// press. The click happens first: it records the state the press is about to
// set, and `toggle` confirms it.
function noteHealthFoldPress(target, e) {
  const summary = target.closest('summary');
  const fold = summary && summary.parentElement;
  if (!fold || !fold.dataset || !fold.dataset.groupKey || !fold.classList.contains('dm-group')) return;
  if (fold.classList.contains('dm-group-nofold')) { if (e) e.preventDefault(); return; }
  if (fold.open) state.expandedGroups.delete(fold.dataset.groupKey);
  else state.expandedGroups.add(fold.dataset.groupKey);
}

function onHealthToggle(e) {
  const el = e.target;
  if (!el || !el.dataset || !el.dataset.groupKey || !el.classList.contains('dm-group')) return;
  const key = el.dataset.groupKey;
  // A row waiting above the press is hidden, so nobody toggled it: a fold put back
  // OPEN by a paint (an Undo brings a merged group back) fires `toggle` by itself,
  // and releasing it here opened it above the press, moving what was pressed.
  if (el.hasAttribute('data-row-waiting')) return;
  if (el.open) state.expandedGroups.add(key); else state.expandedGroups.delete(key);
  // The desk's list draws its rows only while it is open: a list of thousands costs nothing shut.
  if (key === 'reviewPairs' || key === 'reviewFamily' || key.startsWith('reviewFam')) { render(myMountToken); return; }
  releaseHeldRows(e.currentTarget, (row) => el === row || el.contains(row), healthRowKey);
  // A question inside a fold that just closed would be a question behind a
  // chevron (v3.16.1): the paint moves it out from under the row.
  const anchored = 'group:' + key;
  if ((state.confirm && state.confirm.anchor === anchored) || (state.pendingPlan && state.pendingPlan.anchor === anchored) ||
      (state.rowLines && state.rowLines[anchored])) {
    render(myMountToken);
  }
  if (key === 'dismissed' && el.open && state.dismissedRecords === null) {
    loadDismissedRecords(e.currentTarget.__dmHealthDomain.slug).catch(reportAsyncActionFailure);
  }
  if (key === 'changes' && el.open && state.changeRecords === null) {
    loadChangeRecords(e.currentTarget.__dmHealthDomain.slug).catch(reportAsyncActionFailure);
  }
}

function rescan(slug) {
  // Slug-gated like the re-entry path, never a hardcoded `true`: a rescan
  // is the same domain by construction, but hardcoding that makes the
  // guarantee depend on the caller staying correct forever.
  state.healthLive = 'Checking…';
  loadHealth(slug, myMountToken, {
    keepHealth: shouldKeepHealthOnReload(state.health, state.healthSlug, slug),
  }).then(() => {
    state.healthLive = 'Checked.';
    render(myMountToken);
  }).catch(reportAsyncActionFailure);
}

// ── AI privacy disclosure (one-time, browser-local) ─────────────────────────
// Shipping app.js (src/public/app.js) gates its single-row "✨ Ask AI"
// broken-link/orphan suggestion behind a one-time localStorage-backed
// disclosure (ensureAiDisclosure(), key 'curator-ai-health-disclosure-seen-
// v1') before anything is sent to the configured LLM provider. /next has no
// such per-row action — instead, Quick maintenance's three ✨ buttons below
// (brokenLinks / orphans / semanticDupes) are /next's equivalent LLM-backed
// surface. Derived by reading every call in this file that reaches an
// /api/health/*/plan or */scan endpoint (the only ones that make wiki
// content leave the machine): runBrokenLinksPlan, runOrphansPlan, and
// runSemanticScan — reached only via confirmBrokenLinksPlan/
// confirmOrphansPlan/confirmSemanticScan below. applyPendingPlan and
// runMergeSemanticDuplicates do NOT call the LLM (they apply a plan an
// earlier *plan*/*scan* step already computed), same as runFixSafe/
// fixAllOfType (deterministic, no LLM at all) — none of those four are
// gated, matching the shipping app's fix-all-safe (never gated either).
// This gate covers exactly those three plan/scan entry points, the same
// way ensureAiDisclosure covered exactly its one action.
//
// SAME KEY, byte-identical, as the shipping app — deliberately NOT
// namespaced (contrast views/chat.js's LS_STYLE/LS_PROVIDER, which also now
// read the shipping keys, and LS_DOMAIN, which has no shipping counterpart
// and stays namespaced). Reading/writing the same key is what makes a user
// who already accepted this in the shipping app not see it again the
// moment /next becomes `/` at cutover — the single most visible "did the
// update forget me" symptom for a privacy consent. Consent is monotonic
// (accepting on either surface satisfies both; there is no "un-accept"), so
// there is no value format to reconcile — both sides only ever write the
// literal string 'yes'.
const AI_DISCLOSURE_KEY = 'curator-ai-health-disclosure-seen-v1';

// Copy is NOT a verbatim port of the shipping modal's. The shipping copy
// describes ONE action ("a short excerpt (~4 KB) of the wiki page that
// contains the broken link... a list of your wiki's page names"); /next has
// no such action, so reusing that exact text in front of a batch action
// would misdescribe what is actually about to happen — a worse privacy
// representation, not a more faithful one, and the brief for this change is
// explicit that phrasing genuinely wrong for /next's IA should be changed
// rather than forced verbatim. This instead describes what /next's three
// real actions send, checked against src/brain/health-ai.js: broken-link
// and orphan fixes send an excerpt of the specific page plus a slug
// inventory; duplicate-page scanning sends each candidate page's first
// paragraph. All three already show an exact per-action cost/target confirm
// right after this one (confirmBrokenLinksPlan etc.) — this disclosure only
// states the general shape ONCE, it does not repeat those specifics.
const AI_PROVIDER_NAMES = { gemini: 'Google Gemini', anthropic: 'Anthropic', openrouter: 'OpenRouter' };
function aiDisclosureCopy(provider) {
  const name = AI_PROVIDER_NAMES[provider] || provider || 'the one you set in Settings';
  return 'These actions send the opening of the pages involved, and usually a list of your other page names, to your AI provider (' + name + '). ' +
    'The next step shows what it sends and what it costs before anything runs. The provider’s own privacy policy applies. ' +
    'To turn this off, remove your API key in Settings.';
}

// Fail CLOSED: for a privacy consent, "can't tell" must mean "ask again",
// never "assume yes". localStorage can throw (private/incognito mode,
// storage disabled by policy) — same try/catch idiom as views/chat.js's
// LS_* helpers, but the DEFAULT on catch is deliberately the opposite of
// theirs: chat.js defaults an unreadable style/provider choice to a safe
// in-band value ('balanced', the global provider) because getting a mere
// preference wrong costs nothing. Getting THIS one wrong the same way —
// assuming consent that was never durably recorded — would let wiki content
// reach a third party with no disclosure ever having been shown. So this
// returns false (not seen) on any error, which shows the modal again rather
// than silently skipping it.
// ── DURABLE, NOT MERELY LOCAL (v3.28.0) ────────────────────────────────────
// The consent is now recorded server-side as well as in localStorage, through
// shared/ui-state.js. localStorage is per-PARTITION, and a native shell
// (Electron) gets its own — so without this, the first launch of the packaged
// app re-asks for a privacy consent the user already gave. Of everything in
// this shell's storage, that is the one whose loss is not an inconvenience:
// the app would be stating, falsely, that it has no record of the user's
// decision about sending their wiki content to a third party.
//
// THE FAIL-CLOSED DIRECTION IS UNCHANGED, and it is what the try/catch is
// still for. durableStorage().getItem returns the merged durable value when
// one is recorded, and otherwise falls through to real localStorage AND ITS
// THROW — so "can't tell" still lands on `false` (ask again), never on an
// assumed yes. The merge itself cannot downgrade a consent: either side
// holding 'yes' answers 'yes' (shared/ui-state.js mergeField), and the server
// refuses to overwrite a recorded one (src/brain/config.js, monotonic).
//
// The one behavioural difference, stated: on a page load where the shared GET
// has not landed yet AND localStorage is empty, this reads false and the
// modal is shown. That is the same direction the old code took on a storage
// error, and it is the correct one for a consent.
function aiDisclosureSeen() {
  try {
    return durableStorage().getItem(AI_DISCLOSURE_KEY) === 'yes';
  } catch {
    return false;
  }
}

function markAiDisclosureSeen() {
  // A write failure here just means the modal shows again next time (the
  // fail-closed direction) — never a reason to treat consent as recorded.
  try { durableStorage().setItem(AI_DISCLOSURE_KEY, 'yes'); } catch { /* ignore */ }
}

// Single chokepoint for all three LLM-backed Quick maintenance actions.
// Reuses the SAME state.confirm / renderConfirmCard() plumbing every other
// cost-before-action dialog in this view already uses (#dm-confirm-yes /
// #dm-confirm-no are wired once, unconditionally, in bindHealthListeners) —
// deliberately not a separate overlay/modal component, so the disclosure
// reads as one more step in a pattern the user already knows rather than a
// new kind of UI, per the brief's "make it consistent with [the
// cost-before-action pattern] nearby in this view". `run` marks the key
// seen, THEN opens the real per-action confirm (which itself becomes the
// next state.confirm) — so a first-time AI user sees disclosure -> the
// action's own cost/target confirm -> (SSE) result, while a returning user
// (or one who already accepted in the shipping app pre-cutover) goes
// straight to the per-action confirm. This mirrors the shipping app's
// ensureAiDisclosure() -> runAiSuggest() two-step exactly.
function confirmAiAction(slug, action) {
  const dispatch = () => {
    if (action === 'brokenLinks') return confirmBrokenLinksPlan(slug);
    if (action === 'orphans') return confirmOrphansPlan(slug);
    if (action === 'semanticDupes') return confirmSemanticScan(slug);
    if (action === 'compareAll') return compareAll.press(slug);
    return undefined;
  };
  if (aiDisclosureSeen()) return dispatch();
  state.confirm = {
    title: 'Before you use AI help.',
    body: aiDisclosureCopy(state.aiProvider),
    confirmLabel: 'Continue',
    run: () => { markAiDisclosureSeen(); return dispatch(); },
  };
  render(myMountToken);
  return undefined;
}

function onQuickAction(slug, action) {
  if (action === 'indexPlan') return runIndexRebuildPlan(slug);
  if (action === 'brokenLinks' || action === 'orphans' || action === 'semanticDupes' || action === 'compareAll') return confirmAiAction(slug, action);
}

// Every `run*`/`apply*`/`merge*` action below follows the same shape:
// captured `const token = myMountToken` as the FIRST line (safe — always
// entered synchronously, directly or one hop through a confirm-dialog
// click, from a real user click; see the doc comment on myMountToken
// above), `state.busyKey` reset in a `finally` so it is NEVER left stuck
// (H2 fix — a busyKey that survives a navigate-away-and-back permanently
// disables every quick-maintenance button until a full page reload), and
// every state MUTATION (not just the render) gated on isCurrentMount(token)
// so a response for an abandoned mount can't corrupt state a later, fresh
// mount would otherwise render correctly.
// ── Repair all: every free row, one after another ─────────────────────────
// NOT POST /fix-all-safe: that route also runs the two page-deleting types, and this
// lane promises no page deleted. It stays for its other callers. One type at a time,
// in that route's order (FREE_REPAIR_ORDER); each row says so and leaves as its own
// call returns, and one failure does not stop the rest.
async function repairAllFree(slug) {
  const token = myMountToken;
  const report = state.health;
  const todo = FREE_REPAIR_ORDER.filter((t) => freeRepairCount(report, t) > 0);
  if (todo.length === 0) return;
  const n = todo.reduce((sum, t) => sum + freeRepairCount(report, t), 0);
  let repaired = 0;
  let firstError = null;
  state.busyKey = 'laneFree';
  state.laneRun = { i: 0, n };
  render(token);
  const releaseGate = beginDomainWrite(slug, 'health-fix');
  try {
    inFlightWriteSlugs.add(slug);
    for (const type of todo) {
      try {
        const result = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/fix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type }),
        });
        const wanted = Number.isInteger(result.distinct) ? result.distinct : result.total;
        repaired += Number(result.fixed) || 0;
        state.laneRun = { i: Math.min(repaired, n), n };
        if (result.total === 0 || result.fixed >= wanted) {
          state.rowNoteFrom = { slug, token };
          state.rowNote = { key: 'group:' + type, held: true, tone: 'success', text: 'Repaired ' + result.fixed, trace: 'Repaired ' + repaired, lane: 'free', drop: { type } };
        }
      } catch (err) {
        if (!firstError) firstError = err;
      }
      if (isCurrentMount(token)) render(token);
    }
    if (repaired < n) {
      state.rowNoteFrom = { slug, token };
      state.rowNote = repaired === 0 && firstError
        ? { key: 'lane:free', tone: 'error', text: 'Could not repair: ' + plainError(firstError), detail: userMessageFrom(firstError).detail, retry: () => repairAllFree(slug) }
        : { key: 'lane:free', tone: 'error', text: 'Repaired ' + repaired + ' of ' + n + '. ' + (n - repaired) + ' could not be repaired.', retry: () => repairAllFree(slug) };
    }
  } finally {
    inFlightWriteSlugs.delete(slug);
    releaseGate();
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
    state.laneRun = null;
  }
  const live = isCurrentMount(token) ? token : myMountToken;
  if (!isCurrentMount(live)) return;
  await loadHealth(slug, live, { silent: true });
}

// ── Single-category "Fix all N" (free, deterministic) ──────────────────────

// Per-section "Fix all N": a repair that deletes a page asks first, and only that.
//
// The reason for asking is the two types that delete: `crossFolderDupes` and
// `hyphenVariants` both MERGE two pages and DELETE one of them, and a user
// reported reaching a file-deleting merge in one click, with no dialog. Those
// stay gated, with the page count and the undo warning.
//
// EVERY FIX ALL USED TO BE GATED, deliberately ("an inconsistent gate is the
// thing that makes a destructive click feel safe"). THE OWNER REVERSED THAT ON
// 2026-11-05: a free repair that deletes nothing now runs on the press, with its
// result on the row. The question those confirms asked said nothing useful, and
// answering it is what made the page feel unresponsive. The words now carry the
// difference instead: the deleting confirm says how many pages go, and its button
// says "Merge and delete". A press on a gated Fix all still only asks.
const DESTRUCTIVE_FIX_TYPES = new Set(['crossFolderDupes', 'hyphenVariants']);

// ── AN ISSUE IS NOT A PAGE, AND FOR ONE TYPE IT IS NOT EVEN A PAIR ───────
// The number in the TITLE ("Fix all N …") counts ISSUES and is right. The
// number in the destructive SENTENCE has to count PAGES ABOUT TO BE DELETED,
// and those are not the same quantity. MEASURED against the real scanWiki
// and the real fixIssue, not reasoned about:
//
//   crossFolderDupes — issue shape is { keep, remove }: a PAIR. Exactly one
//     `rm` per issue in fixCrossFolderDupe. deletes === issues.length. ✓
//
//   hyphenVariants  — issue shape is { files: [...], suggestedSlug }: a
//     GROUP. On {tali-rezun, dr-tali-rezun, talirezun} scanWiki emits ONE
//     issue with files.length === 3, and fixHyphenVariant deletes
//     files.length - 1 = TWO pages. The old `issues.length` said "1 page
//     will be deleted"; the wiki went 6 pages -> 4. Two deleted, one
//     announced, and the under-report grows without bound as (groupSize - 2).
//
// This is the operation that produced the original bug report, and this
// dialog is the only thing standing between a user and it. A destructive
// confirm that UNDERSTATES the damage is worse than no confirm at all, so
// where the shape is unrecognisable the fallback ROUNDS UP (1, never 0):
// over-stating by one costs a moment's hesitation, under-stating costs a
// page the user did not agree to lose.
function deletedPageCount(type, issues) {
  if (type === 'hyphenVariants') {
    return issues.reduce(
      (n, i) => n + (Array.isArray(i && i.files) ? Math.max(0, i.files.length - 1) : 1),
      0);
  }
  // crossFolderDupes (and any future strict pair type): one page per issue.
  return issues.length;
}

async function confirmFixAllOfType(slug, type) {
  if (!AUTO_FIX_TYPES.has(type)) return undefined;
  const issues = (state.health && state.health[type]) || [];
  const count = type === 'brokenLinks' ? issues.filter((i) => i.suggestedTarget).length : issues.length;
  if (count === 0) return undefined;
  if (!DESTRUCTIVE_FIX_TYPES.has(type)) return fixAllOfType(slug, type);

  // MERGE NEVER WAITS FOR A COUNT (6 to 9 s of "Checking…" on a real wiki during a recount).
  // The question opens now, from what is on screen, and the figures are read behind it and
  // change in place. If there is nothing left it closes and says so. The server merges what
  // is on disk whichever figure was showing.
  const token = myMountToken;
  const asked = mergeQuestion(slug, type, issues);
  state.confirm = asked;
  render(token);
  try {
    const report = await fetchJSON('/api/health/' + encodeURIComponent(slug));
    if (slug !== state.activeSlug || !isCurrentMount(token)) return undefined;
    state.health = report;
    state.healthSlug = slug;
    if (state.confirm === asked && !asked.busy) {
      const fresh = report[type] || [];
      if (fresh.length) Object.assign(asked, mergeQuestion(slug, type, fresh));
      else {
        state.confirm = null;
        state.rowNoteFrom = { slug, token };
        state.rowNote = { tone: 'info', text: 'Nothing left to merge.' };
      }
    }
    render(token);
  } catch { /* the question stands on what was on screen; the merge reports its own failure */ }
  return undefined;
}

function mergeQuestion(slug, type, issues) {
  const count = issues.length;
  // "group", not "pair": one nearly-the-same-name issue can hold three or more pages.
  // And a deletion says how many PAGES, which for that type is not how many issues.
  const pages = deletedPageCount(type, issues);
  const n = (v) => Number(v).toLocaleString('en-US');
  const goes = pages === 1 ? '1 page is deleted and its links move' : n(pages) + ' pages are deleted and their links move';
  return {
    title: type === 'hyphenVariants'
      ? 'Merge ' + n(count) + (count === 1 ? ' group' : ' groups') + ' with nearly the same name?'
      : 'Merge ' + n(count) + (count === 1 ? ' page' : ' pages') + ' with the same name?',
    body: goes + ' to the page that stays.',
    warn: GIT_UNDO_WARN,
    tier: 'danger',
    confirmLabel: 'Merge and delete ' + n(pages),
    busyLabel: 'Merging…',
    run: () => fixAllOfType(slug, type),
  };
}

async function fixAllOfType(slug, type) {
  const token = myMountToken;
  state.busyKey = 'group:' + type;
  render(token);
  // MEDIUM-1 fix — this flow really does hit POST /:domain/fix (singular,
  // not /fix-all), and the label below ('health-fix', not 'health-fix-all')
  // matches the backend's own registerWrite(domain, 'health-fix') call
  // inside that exact route — see the corrected module-level comment above
  // inFlightWriteSlugs (MEDIUM-2).
  const releaseGate = beginDomainWrite(slug, 'health-fix');
  try {
    inFlightWriteSlugs.add(slug); // MEDIUM-5 fix — LOW-4: inside the try, see runFixSafe's comment
    const result = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/fix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type }),
    });
    {
      const merges = DESTRUCTIVE_FIX_TYPES.has(type);
      state.rowNoteFrom = { slug, token };
      state.rowNote = result.total === 0
        ? { tone: 'info', text: merges ? 'Nothing left to merge.' : 'Nothing left to repair.' }
        : result.fixed >= (Number.isInteger(result.distinct) ? result.distinct : result.total)
        ? { key: 'group:' + type, held: true, tone: 'success', text: (merges ? 'Merged ' : 'Repaired ') + result.fixed, trace: (merges ? 'Merged ' : 'Repaired ') + result.fixed, lane: merges ? 'decision' : 'free', drop: { type } }
        : { key: 'group:' + type, tone: 'error',
            text: (merges ? 'Merged ' : 'Repaired ') + result.fixed + ' of ' + result.total + '. ' + (result.total - result.fixed) +
              (merges ? ' could not be merged.' : ' could not be repaired.')
              + (result.partial ? ' Some of their pages were merged; the rest are still on the list.' : ''),
            retry: () => confirmFixAllOfType(slug, type) };
    }
  } catch (err) {
    {
      state.rowNoteFrom = { slug, token };
      state.rowNote = { key: 'group:' + type, tone: 'error',
        text: (DESTRUCTIVE_FIX_TYPES.has(type) ? 'Could not merge: ' : 'Could not repair: ') + plainError(err),
        detail: userMessageFrom(err).detail,
        retry: () => confirmFixAllOfType(slug, type) };
    }
  } finally {
    inFlightWriteSlugs.delete(slug);
    releaseGate(); // MEDIUM-1 fix
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  // Left and came back while it ran: the mount on screen read the wiki too early.
  const live = isCurrentMount(token) ? token : myMountToken;
  if (!isCurrentMount(live)) return;
  await loadHealth(slug, live, { silent: true });
}

// ── Broken-links AI plan/apply ──────────────────────────────────────────────

// Which model, in words a person reads, and what a run is about to cost.
function healthModelName(est) {
  const r = (est && est.runsOn) || state.aiRunsOn;
  return (r && (r.modelLabel || r.model)) || state.aiModel || 'your AI model';
}
function aboutCost(est) {
  const cost = costReadout(est);
  return typeof est === 'object' && est && typeof est.estimatedUsd === 'number' ? 'About ' + cost : (cost || 'Cost unknown');
}

function confirmBrokenLinksPlan(slug) {
  const est = state.estimates.brokenLinks;
  const usable = est && !est.error && est !== 'loading';
  const total = (state.health && state.health.brokenLinks || []).length;
  const n = (v) => Number(v).toLocaleString('en-US');
  const needAi = usable ? est.needAi : total;
  state.confirm = {
    title: 'Ask AI to resolve ' + n(total) + (total === 1 ? ' broken link?' : ' broken links?'),
    body: 'Sends the text around each link and the list of your page names to ' + healthModelName(est) + '. ' +
      aboutCost(usable ? est : null) + ' for ' + n(needAi) + (needAi === 1 ? ' link' : ' links') + (usable ? ' (' + n(est.resolveFree) + ' ' + (est.resolveFree === 1 ? 'is' : 'are') + ' resolved free)' : '') + '. Nothing is written yet.',
    tier: 'ai',
    confirmLabel: 'Ask for',
    costText: costReadout(usable ? est : null, { compact: true }) || '',
    busyLabel: 'Looking…',
    busyCount: 'Looking… {i} of {n}',
    run: () => runBrokenLinksPlan(slug),
  };
  render(myMountToken);
}

// v3.9.1 — an EMPTY plan is a normal outcome, and this is where that is decided.
//
// THE DEFECT: `if (!result) throw` caught a missing done-frame but not an empty
// `result.plan`, so a zero-entry plan was stored as a pending plan, rendered with
// a live "Apply this plan" button, and POSTed — earning a 400 whose body the
// catch below rendered verbatim in a RED banner: "Could not apply the plan —
// Missing plan[] to apply". The app took its own correct, deliberately
// conservative behaviour and presented it as a failure the user could not act on.
//
// WHY THE PLAN CAN LEGITIMATELY BE EMPTY, per planner (src/brain/health-ai.js):
//   • orphans      — the rescuer only proposes a home when there is a GENUINE
//                    relationship, and drops anything below medium confidence,
//                    hallucinated, or self-linking. On a domain with three
//                    stubborn orphans left, "none of them has a home" is the
//                    EXPECTED answer.
//   • broken links — every AI batch that throws or fails to parse hits
//                    `continue` WITHOUT pushing, so a provider outage can never
//                    bias the plan toward stripping brackets. All batches
//                    failing therefore yields [] with the links left untouched.
// Those two are different facts about the world and must not be reported with
// the same sentence, which is why `batchErrors` is counted below rather than
// assumed to be zero: telling a user "the AI found nothing to fix" when the AI
// was never reached would be the same class of untruth as the red banner.
//
// `batch-error` frames were already on the wire and read by NOTHING in /next —
// this repo's named dead-data shape, and the reason the honest message was not
// available to write before now.
function emptyPlanNotice(kind, summary, batchErrors) {
  if (batchErrors > 0) {
    // NOT pluralize(): this file's pluralize is a bare + 's' and yields "2 batchs".
    return 'Nothing changed. The AI did not answer for ' + batchErrors + ' batch' + (batchErrors === 1 ? '' : 'es') + '. Try again in a moment.';
  }
  if (kind === 'orphans') {
    const n = Number(summary && summary.orphans) || 0;
    return 'No clear home was found for ' + (n ? n.toLocaleString('en-US') + (n === 1 ? ' page' : ' pages') : 'any page') + ', so nothing changed.';
  }
  return 'No broken link could be resolved, so nothing changed.';
}

async function runBrokenLinksPlan(slug) {
  const token = myMountToken;
  state.busyKey = 'brokenLinksPlan';
  state.aiSpent = null; // v3.67.0: the after-line belongs to THIS run once it lands
  state.aiProgress = null;
  render(token);
  try {
    let result = null;
    let batchErrors = 0;
    await streamSSE('/api/health/' + encodeURIComponent(slug) + '/broken-links/plan', {}, (type, ev) => {
      if (type === 'progress' && slug === state.activeSlug) { noteAiProgress('brokenLinksPlan', ev); render(token); }
      if (type === 'batch-error') batchErrors++;
      if (type === 'done') result = ev;
      if (type === 'error') throw errorFromResponse(null, ev, 'The plan stopped before it finished.');
    });
    if (!result) throw new Error('No plan returned');
    // What the plan actually ran on and cost (v3.67.0) — recorded BEFORE the
    // empty/non-empty split, because an empty plan was still paid for.
    if (isCurrentMount(token) && result.spent) state.aiSpent = { slug, spent: result.spent };
    // Deliberately NOT `!result.plan.length` on a bare read: a done frame whose
    // `plan` is absent or not an array is also "nothing to apply", and must take
    // the same branch rather than throwing on `.length` of undefined.
    //
    // No early `return` here: the trailing `render(token)` sits AFTER the
    // try/catch/finally, so returning out of the try would reset busyKey in the
    // finally and then never repaint — the banner would be set and invisible
    // until some unrelated event re-rendered the view.
    const plan = Array.isArray(result.plan) ? result.plan : [];
    if (!isCurrentMount(token)) { /* a later mount owns the view; drop the result */ }
    else if (plan.length === 0) {
      state.pendingPlan = null;
      state.rowNoteFrom = { slug, token };
      state.rowNote = { tone: 'info', text: emptyPlanNotice('brokenLinks', result.summary, batchErrors) };
    } else {
      state.pendingPlan = { kind: 'brokenLinks', plan, summary: result.summary };
    }
  } catch (err) {
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not build a plan: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => onQuickAction(slug, 'brokenLinks') }; }
  } finally {
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  render(token);
}

// ── Orphan-rescue AI plan/apply ─────────────────────────────────────────────

function confirmOrphansPlan(slug) {
  const est = state.estimates.orphans;
  const usable = est && !est.error && est !== 'loading';
  state.confirm = {
    title: 'Ask AI to find a page that should link to each?',
    body: 'Sends each page’s opening and the list of your page names to ' + healthModelName(est) + '. ' + aboutCost(usable ? est : null) + '. Nothing is written yet.',
    tier: 'ai',
    confirmLabel: 'Ask for',
    costText: costReadout(usable ? est : null, { compact: true }) || '',
    busyLabel: 'Looking…',
    busyCount: 'Looking… {i} of {n}',
    run: () => runOrphansPlan(slug),
  };
  render(myMountToken);
}

async function runOrphansPlan(slug) {
  const token = myMountToken;
  state.busyKey = 'orphansPlan';
  state.aiSpent = null; // v3.67.0: the after-line belongs to THIS run once it lands
  state.aiProgress = null;
  render(token);
  try {
    let result = null;
    let batchErrors = 0;
    await streamSSE('/api/health/' + encodeURIComponent(slug) + '/orphans/plan', {}, (type, ev) => {
      if (type === 'progress' && slug === state.activeSlug) { noteAiProgress('orphansPlan', ev); render(token); }
      if (type === 'batch-error') batchErrors++;
      if (type === 'done') result = ev;
      if (type === 'error') throw errorFromResponse(null, ev, 'The plan stopped before it finished.');
    });
    if (!result) throw new Error('No plan returned');
    if (isCurrentMount(token) && result.spent) state.aiSpent = { slug, spent: result.spent };
    // v3.9.1 — see runBrokenLinksPlan above for the whole reasoning. This is the
    // flow the maintainer actually hit: "Rescue 3 orphans $0.0026" → three
    // orphans with no genuine home → red "Could not apply the plan — Missing
    // plan[] to apply". Same branch, same no-early-return rule.
    const plan = Array.isArray(result.plan) ? result.plan : [];
    if (!isCurrentMount(token)) { /* a later mount owns the view; drop the result */ }
    else if (plan.length === 0) {
      state.pendingPlan = null;
      state.rowNoteFrom = { slug, token };
      state.rowNote = { tone: 'info', text: emptyPlanNotice('orphans', result.summary, batchErrors) };
    } else {
      state.pendingPlan = { kind: 'orphans', plan, summary: result.summary };
    }
  } catch (err) {
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not build a plan: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => onQuickAction(slug, 'orphans') }; }
  } finally {
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  render(token);
}

// ── Index rebuild (v3.83.0): deterministic, free, previewed ────────────────

async function runIndexRebuildPlan(slug) {
  const token = myMountToken;
  state.busyKey = 'indexRebuildPlan';
  render(token);
  try {
    const result = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/index/plan', { method: 'POST' });
    if (!isCurrentMount(token)) { /* a later mount owns the view; drop the result */ }
    else if (!result || result.nothingToDo) {
      state.pendingPlan = null;
      state.rowNoteFrom = { slug, token };
      state.rowNote = { tone: 'info', text: 'The page list already has every page.' };
    } else {
      state.pendingPlan = { kind: 'indexRebuild', basis: result.basis, summary: result.summary, samples: result.samples };
    }
  } catch (err) {
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not rebuild the list: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => runIndexRebuildPlan(slug) }; }
  } finally {
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
  }
  render(token);
}

async function applyIndexRebuildPlan(slug) {
  const token = myMountToken;
  const p = state.pendingPlan;
  if (!p) return;
  state.busyKey = 'indexRebuildApply';
  render(token);
  const releaseGate = beginDomainWrite(slug, 'index-rebuild-apply');
  try {
    inFlightWriteSlugs.add(slug);
    // The server re-plans from disk and writes only if the basis still matches;
    // the body is the basis and nothing else — never the preview's text.
    const result = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/index/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ basis: p.basis }),
    });
    {
      const s = (result && result.summary) || {};
      state.rowNoteFrom = { slug, token };
      state.rowNote = result && result.written === false
        ? { tone: 'info', text: 'The page list already has every page.' }
        : { tone: 'success', text: 'The page list was rebuilt. ' + countOf(s.add, 'page', 'pages') + ' added, ' + countOf(s.removeStale, 'row', 'rows') + ' removed.' };
    }
  } catch (err) {
    {
      state.rowNoteFrom = { slug, token };
      state.rowNote = err && err.status === 409 && err.body && err.body.code === 'INDEX_PLAN_STALE'
        ? { tone: 'info', text: 'The wiki changed since this was worked out. Press Preview the rebuild again.' }
        : { tone: 'error', text: 'Could not rebuild the list: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => runIndexRebuildPlan(slug) };
    }
  } finally {
    if (isCurrentMount(token)) state.pendingPlan = null;
    inFlightWriteSlugs.delete(slug);
    releaseGate();
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
  }
  // Left and came back while it ran: the mount on screen read the wiki too early.
  const live = isCurrentMount(token) ? token : myMountToken;
  if (!isCurrentMount(live)) return;
  await loadHealth(slug, live, { silent: true });
}

async function applyPendingPlan(slug) {
  const token = myMountToken;
  const p = state.pendingPlan;
  if (!p) return;
  // v3.83.0 — BEFORE the empty-plan guard below: an index plan has no `plan[]`.
  if (p.kind === 'indexRebuild') return applyIndexRebuildPlan(slug);
  // v3.9.1 — SECOND, INDEPENDENT layer. The plan runners above already refuse to
  // store an empty plan, so this should be unreachable; it is here because the
  // cost of being wrong is asymmetric. `state` is module-scoped and survives
  // leaving the view, so a pendingPlan can outlive the run that produced it, and
  // an empty one arriving here would spend a POST, take the domain's file lock,
  // and hand the user a 400 — the exact defect. It fails LOUDLY-but-calmly (an
  // info banner, the plan discarded) rather than silently: `/old`'s equivalent
  // guard is a bare `return`, which turns the Apply button into a dead control
  // that reports nothing at all, and that is the wrong half of this trade.
  const pendingCount = Array.isArray(p.plan) ? p.plan.length : 0;
  if (pendingCount === 0) {
    state.pendingPlan = null;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { tone: 'info', text: emptyPlanNotice(p.kind, p.summary, 0) };
    render(token);
    return;
  }
  const kind = p.kind;
  state.busyKey = kind + 'Apply';
  state.aiProgress = null;
  render(token);
  const url = '/api/health/' + encodeURIComponent(slug) + '/' + (kind === 'brokenLinks' ? 'broken-links' : 'orphans') + '/apply';
  // MEDIUM-1 fix — label matches src/routes/health.js's own registerWrite()
  // label for whichever endpoint `url` above actually resolves to
  // (POST /:domain/broken-links/apply -> 'broken-links-apply' /
  // POST /:domain/orphans/apply -> 'orphan-rescue-apply'; cited by route,
  // not line number — see the MEDIUM-2 fix on the module-level comment
  // above inFlightWriteSlugs for why).
  const releaseGate = beginDomainWrite(slug, kind === 'brokenLinks' ? 'broken-links-apply' : 'orphan-rescue-apply');
  try {
    inFlightWriteSlugs.add(slug); // MEDIUM-5 fix — LOW-4: inside the try, see runFixSafe's comment
    let result = null;
    await streamSSE(url, { plan: p.plan }, (type, ev) => {
      if (type === 'progress' && slug === state.activeSlug) { noteAiProgress(kind + 'Apply', ev); render(token); }
      if (type === 'done') result = ev;
      if (type === 'error') throw errorFromResponse(null, ev, 'The repair stopped before it finished.');
    });
    {
      if (kind === 'brokenLinks') {
        // v3.9.1 — report the THREE outcomes this endpoint can produce, not one.
        //
        // It used to render `occurrencesReplaced`, which is the SUM of repointed
        // and stripped occurrences, under the single label "Repointed" — so a run
        // that repointed nothing and removed every bracket still reported them all
        // as repoints. Measured: a plan whose one retarget is refused returns
        // { retargeted: 0, stripped: 3, occurrencesReplaced: 3 } and read
        // "Repointed 3 link occurrences".
        //
        // `downgraded` is the count the server-side lexical gate produces when it
        // REFUSES a proposed retarget and degrades it to a strip. Two properties
        // decide the wording, and both are measured rather than assumed:
        //   • it counts LINKS (plan entries), while retargeted/stripped count
        //     OCCURRENCES — so it is never rendered as an occurrence count;
        //   • those occurrences are ALREADY inside `stripped`, so it is a
        //     qualifier on the strip count, never a third addend.
        // Absent (an older server mid-update) it reads 0 and the sentence is
        // omitted entirely — a permanent "0 refused" row is noise, not honesty.
        const rt = Number(result.retargeted) || 0;
        const st = Number(result.stripped) || 0;
        const dg = Number(result.downgraded) || 0;
        const fc = Number(result.filesChanged) || 0;
        const num = (v) => v.toLocaleString('en-US');
        let text = num(rt) + (rt === 1 ? ' link now points' : ' links now point') + ' to a page and ' + num(st) + (st === 1 ? ' link became' : ' links became') + ' plain text, across ' + num(fc) + (fc === 1 ? ' page.' : ' pages.');
        if (dg > 0) {
          text += ' ' + num(dg) + (dg === 1 ? ' link' : ' links') + ' had a suggested page that failed the safety check, so ' + (dg === 1 ? 'it' : 'they') + ' became plain text instead.';
        }
        state.rowNoteFrom = { slug, token };
        state.rowNote = { tone: 'success', text };
      } else {
        state.rowNoteFrom = { slug, token };
        state.rowNote = { tone: 'success', text: 'Added ' + (result.rescued || 0) + ((result.rescued || 0) === 1 ? ' link.' : ' links.') + ' ' + (result.skipped || 0) + ' skipped.' };
      }
    }
  } catch (err) {
    state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: (kind === 'orphans' ? 'Could not add the links: ' : 'Could not repair: ') + plainError(err), detail: userMessageFrom(err).detail, retry: () => onQuickAction(slug, kind) };
  } finally {
    // MEDIUM-4 fix (re-audit): unlike busyKey (which must ALWAYS reset —
    // see the H2 fix note above — or a button stays disabled forever),
    // `pendingPlan` is a piece of DATA a later, fresh mount can legitimately
    // own. If the user leaves this view mid-apply, comes back, and builds a
    // NEW plan before the abandoned apply's stream finishes, this ungated
    // reset used to silently destroy that new plan out from under the user
    // the instant the old apply's finally ran — with no error, no banner,
    // just the plan vanishing. Gate it: only null out the plan this SAME
    // mount is responsible for.
    if (isCurrentMount(token)) state.pendingPlan = null;
    inFlightWriteSlugs.delete(slug);
    releaseGate(); // MEDIUM-1 fix — unconditional, regardless of mount staleness (same as inFlightWriteSlugs.delete above)
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  // Left and came back while it ran: the mount on screen read the wiki too early.
  const live = isCurrentMount(token) ? token : myMountToken;
  if (!isCurrentMount(live)) return;
  await loadHealth(slug, live, { silent: true });
}

// ── Semantic-duplicate scan + batch merge ───────────────────────────────────

// H4 fix: the semantic-duplicate estimate is fetched HERE, on demand, the
// first time the user opens this action for the domain — not prefetched
// on every Domains open/switch (see loadEstimates + the file-header
// comment for why: it's a real pairwise-similarity pass over every page,
// measured at ~14.9s of unbroken event-loop block on a 3,251-page domain,
// even though it spends no tokens). The cost-before-action rule still
// holds: nothing token-spending runs until the SECOND step (the confirm
// dialog below, then Scan now) — this just moves WHEN the free-but-slow
// estimate itself runs, from "always, on view entry" to "once, on request".
async function confirmSemanticScan(slug) {
  const token = myMountToken;
  if (!state.estimates.semanticDupes) {
    state.busyKey = 'semanticDupesEstimate';
    render(token);
    try {
      const est = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/estimate');
      if (slug === state.activeSlug && isCurrentMount(token)) state.estimates.semanticDupes = est;
    } catch (err) {
      if (slug === state.activeSlug && isCurrentMount(token)) state.estimates.semanticDupes = { error: plainError(err) };
    } finally {
      // H2 fix (re-audit finding): previously this reset lived AFTER the
      // try/catch, as a plain sequential statement — but BOTH early
      // returns below (domain switched mid-estimate, or the view left
      // entirely) skipped straight past it. Since this is the only place
      // that ever clears 'semanticDupesEstimate', every quick-maintenance
      // button and Rescan stayed permanently disabled — reproduced by
      // opening this action, switching domains before the ~free-but-slow
      // estimate resolved, and finding every button on this domain (and
      // every OTHER domain, since busyKey is shared module state, not
      // per-domain) still disabled after a full navigate-away-and-back
      // remount; only a page reload recovered. A `finally` runs on EVERY
      // exit from the block above, including a `return` inside it, so
      // this can no longer be skipped.
      if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
    }
  }

  if (slug !== state.activeSlug || !isCurrentMount(token)) { render(token); return; }

  const est = state.estimates.semanticDupes;
  if (!est) { render(token); return; } // domain changed before the estimate ever resolved
  if (est.error) {
    delete state.estimates.semanticDupes;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { tone: 'error', text: 'Could not compare pages: ' + est.error, detail: errorDetailOf(est.error), retry: () => onQuickAction(slug, 'semanticDupes') };
    render(token);
    return;
  }
  if (!est.candidatePairs) {
    // Everything already checked: nothing to send, so no spend and no confirm.
    // The scan makes no provider call and brings back what it found before.
    if (est.totalPairs > 0) return runSemanticScan(slug);
    state.rowNoteFrom = { slug, token };
    state.rowNote = { tone: 'info', text: 'No two page names look alike' };
    render(token);
    return;
  }

  const reading = semanticScanConfirmText(est, healthModelName(est), costReadout(est));
  state.confirm = {
    title: reading.title,
    body: reading.body,
    // A REFUSED run gets no go button at all (v3.72.1, F4): the server refuses before
    // any LLM call when the estimate is over the ceiling, so a button beside a price
    // would be a control whose only outcome is an error. The other door goes to the limits.
    tier: 'ai',
    confirmLabel: reading.refused ? null : 'Compare for',
    costText: reading.refused ? '' : (costReadout(est, { compact: true }) || ''),
    busyLabel: 'Comparing…',
    refused: reading.refused,
    settingsLabel: reading.refused ? 'Open scan limits' : null,
    run: reading.refused ? null : () => runSemanticScan(slug),
  };
  render(token);
}

/**
 * The duplicate-scan confirm's words, from the estimate the server returned —
 * PURE, so a suite executes it (v3.72.1, F4).
 *
 * THE CEILING IS COMPARED HERE, BEFORE THE CLICK. The estimate route returns
 * `costCeilingTokens` beside `estimatedTokens`, and the scan refuses whenever
 * the second is over the first (health-ai.js, OVER_COST_CEILING). The view
 * never compared them, so it offered "Scan now" with a price and the click
 * produced "Could not scan … exceeds your AI Health cost ceiling". Now the
 * refusal is the confirm's body and there is no Scan button to press.
 *
 * "PRE-FILTERED LOCALLY FROM N" DESCRIBED THE WRONG THING. `totalCandidates`
 * is every live candidate the local pre-filter found; `candidatePairs` is that
 * list CUT to the user's max-pairs setting when it was longer. So the cut is
 * named as the setting it is, with the setting's own number when the route
 * sends it.
 */
function semanticScanConfirmText(est, runsOnName, cost) {
  const n = (v) => Number(v).toLocaleString('en-US');
  const pairs = est.candidatePairs;
  const ceiling = est.costCeilingTokens;
  const tokens = est.estimatedTokens;
  const refused = Number.isFinite(ceiling) && Number.isFinite(tokens) && tokens > ceiling;
  if (refused) {
    return {
      refused: true,
      title: 'This run is over your cost limit.',
      body: 'It would send ' + n(pairs) + (pairs === 1 ? ' pair' : ' pairs') + ': about ' + n(tokens) +
        ' tokens, over your limit of ' + n(ceiling) + '. Nothing has been sent.',
    };
  }
  const left = Number.isInteger(est.leftPairs) ? est.leftPairs : pairs;
  const about = typeof est.estimatedUsd === 'number' ? ' and ' + (cost || 'cost unknown') : '. ' + (cost || 'Cost unknown');
  return {
    refused: false,
    title: 'Compare the next ' + n(pairs) + ' of ' + n(left) + (left === 1 ? ' pair?' : ' pairs?'),
    // Past the pass's limit the list is the most alike pairs only. Said in the answer to
    // the press, which is where the press rule puts new words, never as a note that moves
    // the rows around it.
    body: 'Sends the opening of each page to ' + runsOnName + '. About ' + n(tokens) + ' tokens' + about + '. Nothing is merged.'
      + (est.capped && Number.isInteger(est.foundPairs) && Number.isInteger(est.totalPairs)
        ? ' This domain has ' + n(est.foundPairs) + ' look-alike pairs; the ' + n(est.totalPairs) + ' most alike are compared.' : ''),
  };
}

async function runSemanticScan(slug) {
  const token = myMountToken;
  compareAll.acknowledge(slug);
  state.busyKey = 'semanticDupesScan';
  state.aiSpent = null; // v3.67.0: the after-line belongs to THIS run once it lands
  state.aiProgress = null;
  // What it quoted is about to stop being true, and so is a previous run's failure.
  delete state.estimates.semanticDupes;
  state.rowNote = null;
  render(token);
  try {
    let result = null;
    let sent = 0;
    let firstBatchError = null;
    await streamSSE('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/scan', {}, (type, ev) => {
      if (type === 'start' && ev && Number.isInteger(ev.candidatePairs)) sent = ev.candidatePairs;
      if (type === 'progress' && slug === state.activeSlug) { noteAiProgress('semanticDupesScan', ev); render(token); }
      if (type === 'batch-error' && ev && !firstBatchError) firstBatchError = ev.error ? userMessageFrom(ev) : { error: 'the AI call failed', detail: '' };
      if (type === 'done') result = ev;
      if (type === 'error') throw errorFromResponse(null, ev, 'The comparison stopped before it finished.');
    });
    if (!result) throw new Error('No scan result returned');
    if (isCurrentMount(token) && result.spent) state.aiSpent = { slug, spent: result.spent };
    if (isCurrentMount(token) && slug !== state.activeSlug) {
      // Run on a domain that is off screen: what it found comes back with that domain,
      // from what this computer remembers. The list on screen is another domain's.
      state.rowNoteFrom = { slug, token };
      state.rowNote = { tone: 'success', text: 'Compared ' + sent.toLocaleString('en-US') + ' ' + (sent === 1 ? 'pair' : 'pairs') + '.' };
    } else if (isCurrentMount(token)) {
      state.semanticScan = newSemanticScan(slug, Object.assign({}, result, { candidatePairsSent: sent }));
      // Said on the question that was answered; the list itself is under it.
      state.rowNoteFrom = { slug, token };
      state.rowNote = { key: 'scan-done', held: true, tone: 'success', text: 'Compared ' + sent.toLocaleString('en-US') + ' ' + (sent === 1 ? 'pair' : 'pairs') + '.' };
      state.semanticQuote = null;
      // A failed batch remembers nothing, so its pairs stay in the "still to
      // check" count. Part of a run failing is a notice in the card, which says
      // so; all of it failing is this banner.
      if (firstBatchError && state.semanticScan.failedAll) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not compare pages: ' + firstBatchError.error, detail: firstBatchError.detail, retry: () => onQuickAction(slug, 'semanticDupes') }; }
    }
  } catch (err) {
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not compare pages: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => onQuickAction(slug, 'semanticDupes') }; }
  } finally {
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  render(token);
}

function confirmSemanticReset(slug) {
  state.confirm = {
    title: 'Forget all comparisons?',
    body: 'The Curator forgets which pairs it has compared in this domain, so the next run starts over and costs money again. ' +
      'Pairs you kept apart stay that way. Nothing in your knowledge changes.',
    confirmLabel: 'Forget',
    run: () => runSemanticReset(slug),
  };
  render(myMountToken);
}

async function runSemanticReset(slug) {
  const token = myMountToken;
  try {
    await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/forget', { method: 'POST' });
    delete state.estimates.semanticDupes;
    compareAll.forgetQuote(slug);
    // The list goes with what it stood on: the batch would refuse every pair on it.
    const scan = activeSemanticScan();
    if (scan) state.semanticScan = null;
    state.semanticQuote = null;
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'success', text: 'Comparisons forgotten.' }; }
  } catch (err) {
    if (isCurrentMount(token)) { state.rowNoteFrom = { slug, token }; state.rowNote = { tone: 'error', text: 'Could not forget: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => confirmSemanticReset(slug) }; }
  }
  render(token);
}

function mergeSemanticDuplicates(slug) {
  // Read live — never a captured array. See INVARIANT 2.
  const batch = liveBatchPairs();
  if (batch.length === 0) return;
  const count = batch.length.toLocaleString('en-US');
  state.confirm = {
    title: 'Merge ' + count + ' spelling ' + (batch.length === 1 ? 'variant' : 'variants') + '?',
    body: (batch.length === 1
      ? 'The pair becomes one page. 1 page is deleted and its links move to the page that stays.'
      : 'Each pair becomes one page. ' + count + ' pages are deleted and their links move to the page that stays.'),
    // DELIBERATELY INLINE, and must stay inline — do not "tidy" this into
    // GIT_UNDO_WARN. test-next-semantic-gate.js builds a sandbox from this
    // file's source with a FIXED const allow-list it extracts (`CONSTS`), and
    // referencing the module constant here throws ReferenceError inside it. The
    // copy is not unguarded: §8 of test-beta16-broken-links.js asserts that this
    // exact sentence is byte-identical to GIT_UNDO_WARN.
    warn: 'You can undo this in Recent changes for 30 days, on this computer only, while none of these pages has changed since.',
    tier: 'danger',
    confirmLabel: 'Merge and delete ' + count,
    busyLabel: 'Merging…',
    busyCount: 'Merging {i} of {n}…',
    // NOTE the missing argument: the pair list is NOT captured here. The
    // confirm card renders inline, so Flip / Skip / single-Merge stay
    // clickable while it is open — capturing `batch` now would merge a pair
    // the user has since flipped (wrong direction) or skipped (already
    // dismissed). That is the exact bug the shipping app fixed in a
    // v3.0.1-beta.15 audit. runMergeSemanticDuplicates re-derives at the
    // moment the user actually confirms.
    run: () => runMergeSemanticDuplicates(slug),
  };
  render(myMountToken);
}

// ── Per-pair semantic actions: preview / flip / merge one / skip ───────────

// Reads the comparison for this exact direction. IT DOES NOT OPEN THE GATE: fetching is
// not seeing. armSemanticPair does, when the desk has had it on screen for 500 ms.
// Answers { data }, { error } or { settled, missing }, and never throws: the desk has one
// place for each.
async function previewSemanticPair(slug, pair) {
  const token = myMountToken;
  const key = semanticPairKey(pair);
  // ANOTHER DOMAIN CAN HAVE A PAIR WITH THE SAME NAMES, so an answer belongs to the scan
  // that asked, by identity, never to whichever scan is active when it lands.
  const asked = activeSemanticScan();
  try {
    const data = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issue: toWirePair(pair) }),
    });
    if (!isCurrentMount(token)) return { stale: true };
    const scan = activeSemanticScan();
    if (!scan || scan !== asked || !semanticListOf(scan, pair).some((p) => semanticPairKey(p) === key)) return { stale: true }; // another domain, or flipped meanwhile
    scan.preview = { key, data };
    (scan.bases || (scan.bases = {}))[key] = data.basis;
    return { data };
  } catch (err) {
    if (!isCurrentMount(token)) return { stale: true };
    if (activeSemanticScan() !== asked) return { stale: true };
    const scan = asked;
    // DEFENCE IN DEPTH. The cascade above covers merges made in THIS session;
    // a page can also go in Obsidian, over the MCP, or in another Health fix
    // on another tab, and then the first thing that notices is this comparison.
    // The pair is settled, and the desk moves on and says so.
    const stale = semanticStaleFromError(err);
    if (stale) {
      markSemanticPairResolved(pair, { missing: stale.missing, by: 'the page is gone' });
      if (stale.missing) {
        const parts = String(stale.missing).split('/');
        resolvePairsTouching(activeSemanticScan(), { folder: parts[0], slug: parts.slice(1).join('/') }, null);
      }
      return { settled: true, missing: stale.missing };
    }
    const plain = plainError(err);
    if (scan) scan.preview = { key, error: plain };
    return { error: plain };
  }
}

// ONLY a comparison that succeeded, for this direction, can open the gate. A failed one
// leaves Merge disabled: otherwise the guard degrades into "time passed".
function armSemanticPair(pair) {
  const s = activeSemanticScan();
  if (!s || !s.preview || s.preview.key !== semanticPairKey(pair) || !s.preview.data) return false;
  return markSemanticPreviewed(pair);
}

async function mergeOneSemanticPair(slug, pair, onSettled) {
  const token = myMountToken;
  const key = semanticPairKey(pair);
  // Re-check the gate at EXECUTION time, not just at render time. A
  // disabled button is a UI affordance; this is the actual guard, and it is
  // the one a keyboard, a stale render, or a future refactor has to get
  // past. Same reasoning as the shipping app's handler, which refuses even
  // though its button is disabled.
  const gate = canMergeSemanticPair(pair);
  if (!gate.allowed) {
    setSemanticPairMessage(key, { refusal: gate.reason }, undefined, pair);
    render(token);
    if (onSettled) onSettled({ refused: true });
    return;
  }
  state.busyKey = 'semanticMergeOne:' + key;
  setSemanticPairMessage(key, {}, undefined, pair);
  render(token);
  let settled = { failed: true };
  // What comes back belongs to THIS scan, on screen or not: see previewSemanticPair.
  const scan = activeSemanticScan();
  const releaseGate = beginDomainWrite(slug, 'semantic-dupe-merge');
  try {
    inFlightWriteSlugs.add(slug);
    const result = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/fix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'semanticDupe', issue: toWirePair(pair), basis: (scan.bases || {})[key] }),
    });
    {
      if (!result || !result.fixed) {
        // Two different "fixed: 0"s. A page of the pair being GONE is the
        // pair already being resolved (fixIssue names it in `missing`), and
        // reporting that as "failed validation on disk" is what made the
        // reported dead end look like a bug in the user's own wiki.
        const gone = result && (result.reason === 'remove-page-missing' || result.reason === 'keep-page-missing');
        if (gone) {
          markSemanticPairResolved(pair, {
            missing: result.missing || null,
            by: 'the page is gone',
          }, scan);
          if (result.missing) {
            const parts = String(result.missing).split('/');
            resolvePairsTouching(scan, { folder: parts[0], slug: parts.slice(1).join('/') }, null);
          }
          settled = { gone: true, missing: result.missing || null };
        } else {
          setSemanticPairMessage(key, { error: 'Could not merge: ' + (result && result.reason === 'merge-would-lose-text'
            ? 'this merge would lose text, so nothing was changed.'
            : 'the pages did not pass the check on disk, so nothing was changed.'), errorAction: 'merge' }, scan, pair);
        }
      } else {
        markSemanticPairStatus(pair, 'merged', scan);
        // THE CASCADE. `pair.removeSlug` no longer exists on disk, so every
        // other OPEN pair in this scan that names it is resolved too — see
        // resolvePairsTouching.
        const alsoResolved = resolvePairsTouching(
          scan, { folder: pair.removeFolder, slug: pair.removeSlug }, pair);
        // Links to the deleted page that name a heading or block the kept page does not show.
        const anchorsUnresolved = result.links && Number.isInteger(result.links.anchorsUnresolved) ? result.links.anchorsUnresolved : 0;
        settled = { merged: true, alsoResolved, anchorsUnresolved };
      }
    }
  } catch (err) {
    if (isCurrentMount(token)) {
      // A 409 is a REFUSAL, not a failure — render it as its own visible
      // message on the pair the user clicked, never a silent button reset.
      // A page changed under the comparison: nothing was written, and the desk reads
      // the comparison again and says so. It is not a failure to retry.
      const code = err && err.body && err.body.code;
      if (code === 'MERGE_BASIS_STALE' || code === 'MERGE_BASIS_MISSING') settled = { stale: true };
      else {
        const c = classifyDomainError(err);
        setSemanticPairMessage(key, c.refusal ? { refusal: c.refusal, detail: errorDetailOf(c.refusal), errorAction: 'merge' } : { error: 'Could not merge: ' + c.error, detail: errorDetailOf(c.error), errorAction: 'merge' }, scan, pair);
      }
    }
  } finally {
    inFlightWriteSlugs.delete(slug);
    releaseGate();
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  if (!isCurrentMount(token)) return;
  // The desk moves first, and the reading follows behind it.
  if (onSettled) onSettled(settled);
  // keepSemanticScan: re-earning this pair list costs a paid LLM pass, so the
  // scan is kept. NOT because "the remaining pairs are still valid" — that is
  // what this comment used to claim and it was false: the scan pairs every
  // candidate, so a version family is a clique and this merge just deleted a
  // page that several sibling pairs still name. Those are marked `resolved`
  // above (resolvePairsTouching) rather than left as pairs that cannot be
  // compared or merged. See resetDomainScopedHealthState.
  await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
}

async function skipSemanticPair(slug, pair, onSettled) {
  const token = myMountToken;
  const key = semanticPairKey(pair);
  state.busyKey = 'semanticSkip:' + key;
  setSemanticPairMessage(key, {}, undefined, pair);
  render(token);
  let settled = { failed: true };
  const scan = activeSemanticScan();
  try {
    // Dismissal shape mirrors health-dismissed.js's semanticDupe key
    // (slugA/folderA/slugB/folderB), same as the shipping app's Skip.
    await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'semanticDupe',
        issue: {
          slugA: pair.keepSlug, folderA: pair.keepFolder,
          slugB: pair.removeSlug, folderB: pair.removeFolder,
        },
      }),
    });
    if (isCurrentMount(token)) {
      markSemanticPairStatus(pair, 'skipped', scan);
      settled = { kept: true };
    }
    // A Skip IS a dismissal record: the loaded Dismissed list is stale now,
    // exactly as it is after dismissIssue (v3.72.1, F5). An open list is read
    // again below, rather than going to a loader nothing refills.
    if (!state.expandedGroups.has('dismissed')) state.dismissedRecords = null;
  } catch (err) {
    if (isCurrentMount(token)) {
      const c = classifyDomainError(err);
      setSemanticPairMessage(key, c.refusal ? { refusal: c.refusal, detail: errorDetailOf(c.refusal), errorAction: 'skip' } : { error: 'Could not save: ' + c.error, detail: errorDetailOf(c.error), errorAction: 'skip' }, scan, pair);
    }
  } finally {
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  if (!isCurrentMount(token)) return;
  if (onSettled) onSettled(settled);
  await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
  if (state.expandedGroups.has('dismissed') && state.dismissedRecords !== null) await loadDismissedRecords(slug);
}

// Keep all apart: one record per pair, no paint and no reading per pair. The desk says what happened.
async function keepSemanticPairApart(slug, pair) {
  await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/dismiss', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'semanticDupe', issue: {
      slugA: pair.keepSlug, folderA: pair.keepFolder,
      slugB: pair.removeSlug, folderB: pair.removeFolder,
    } }),
  });
  if (!state.expandedGroups.has('dismissed')) state.dismissedRecords = null;
}

// Keep both, undone: the record goes, and the pair is a pair again.
async function bringBackSemanticPair(slug, pair) {
  await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/undismiss', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'semanticDupe', issue: {
      slugA: pair.keepSlug, folderA: pair.keepFolder,
      slugB: pair.removeSlug, folderB: pair.removeFolder,
    } }),
  });
  if (!state.expandedGroups.has('dismissed')) state.dismissedRecords = null;
}

// Per-pair message slot (refusal / error), cleared by passing {}.
function setSemanticPairMessage(key, msg, onScan, pair) {
  const scan = onScan || activeSemanticScan();
  if (!scan) return;
  const list = semanticListOf(scan, pair);
  const idx = list.findIndex((p) => semanticPairKey(p) === key);
  if (idx === -1) return;
  list[idx] = Object.assign({}, list[idx], {
    refusal: msg.refusal || null,
    error: msg.error || null,
    // The technical detail of that refusal or error, shown under it on the desk.
    errorDetail: msg.detail || null,
    errorAction: msg.errorAction || null,
  });
}

async function runMergeSemanticDuplicates(slug) {
  const token = myMountToken;
  // INVARIANT 2, second reading: derived HERE, at the moment the user
  // confirmed — not at the moment the confirm dialog opened. Between those
  // two moments the user can flip a pair (changing which page survives) or
  // skip one (dismissing it), and both must be honoured.
  const pairs = liveBatchPairs().map(toWirePair);
  if (pairs.length === 0) {
    state.rowNoteFrom = { slug, token };
    state.rowNote = { tone: 'info', text: 'Nothing left to merge.' };
    render(token);
    return;
  }
  state.busyKey = 'semanticMerge';
  state.aiProgress = null;
  render(token);
  // MEDIUM-1 fix — label matches src/routes/health.js's own
  // registerWrite(domain, 'semantic-dupes-merge-batch') inside
  // POST /:domain/semantic-dupes/merge-batch; cited by route, not line
  // number — see the MEDIUM-2 fix on the module-level comment above
  // inFlightWriteSlugs for why.
  const releaseGate = beginDomainWrite(slug, 'semantic-dupes-merge-batch');
  try {
    inFlightWriteSlugs.add(slug); // MEDIUM-5 fix — LOW-4: inside the try, see runFixSafe's comment
    let result = null;
    await streamSSE('/api/health/' + encodeURIComponent(slug) + '/semantic-dupes/merge-batch', { pairs }, (type, ev) => {
      // Per-pair outcomes arrive as progress frames. Recording them keeps
      // the pair list truthful about what happened rather than wiping it —
      // see the `finally` below for why wiping was the wrong default.
      if (type === 'progress' && slug !== state.activeSlug) return;
      if (type === 'progress' && ev.pair && (ev.status === 'merged' || ev.status === 'skipped')) {
        markSemanticPairStatus(ev.pair, ev.status);
        // THE CASCADE, on the path that reaches it FIRST and hardest: the
        // batch deletes many pages in one pass, so within a version family
        // most of its own later pairs go stale mid-run. See
        // resolvePairsTouching.
        if (ev.status === 'merged') {
          resolvePairsTouching(
            activeSemanticScan(), { folder: ev.pair.removeFolder, slug: ev.pair.removeSlug }, ev.pair);
        }
      }
      // `stale` is the server saying a page of THIS pair was already gone
      // when it got there — the pair is resolved, not skipped. `skipped` is
      // the word the UI uses for the user's own Skip, and reporting a merge
      // that never ran as the user's decision is the defect this splits.
      // The server refused this pair for the batch and did not touch it. It stays
      // on screen for a Preview, and out of any further batch.
      if (type === 'progress' && ev.pair && ev.status === 'ineligible') {
        const live = activeSemanticScan();
        const i = live ? live.pairs.findIndex((p) => semanticPairKey(p) === semanticPairKey(ev.pair)) : -1;
        if (i !== -1) live.pairs[i] = Object.assign({}, live.pairs[i], { spellingVariant: false });
      }
      if (type === 'progress' && ev.pair && ev.status === 'stale') {
        markSemanticPairResolved(ev.pair, { missing: ev.missing || null, by: 'an earlier merge' });
        if (ev.missing) {
          const parts = String(ev.missing).split('/');
          resolvePairsTouching(activeSemanticScan(), { folder: parts[0], slug: parts.slice(1).join('/') }, null);
        }
      }
      // Same frames also carry {done, total}. Feeding the ring here is
      // additive — it does not touch the pair-status recording above, which
      // has its own audit history and its own reasons.
      if (type === 'progress' && slug === state.activeSlug) { noteAiProgress('semanticMerge', ev); render(token); }
      if (type === 'done') result = ev;
      if (type === 'error') throw errorFromResponse(null, ev, 'The merge stopped before it finished.');
    });
    {
      const merged = result.merged || 0;
      const total = result.total || pairs.length;
      const refused = result.ineligible || 0;
      state.rowNoteFrom = { slug, token };
      state.rowNote = {
        key: 'group:spelling',
        tone: 'success',
        trace: 'Merged ' + merged, lane: 'decision',
        text: refused > 0
          ? 'Merged ' + merged + ' of ' + total + '. ' + refused + ' now ' + (refused === 1 ? 'needs' : 'need') + ' your review.'
          : 'Merged ' + merged + '.',
      };
    }
  } catch (err) {
    {
      const c = classifyDomainError(err);
      state.rowNoteFrom = { slug, token };
      state.rowNote = c.refusal
        ? { tone: 'error', text: c.refusal, detail: errorDetailOf(c.refusal), retry: () => mergeSemanticDuplicates(slug) }
        : { tone: 'error', text: 'Could not merge: ' + c.error, detail: errorDetailOf(c.error), retry: () => mergeSemanticDuplicates(slug) };
    }
  } finally {
    // The scan is NO LONGER discarded here. It used to be, and that made
    // the batch destroy the medium/low-confidence pairs it never touched —
    // pairs that only a paid LLM pass can produce, so the user had to buy
    // them again to review three pages the batch had nothing to do with.
    // Each pair's real outcome is recorded from the progress frames above
    // instead. (The MEDIUM-4 concern that motivated the old reset — an
    // abandoned merge destroying a NEWER scan — is now structurally
    // impossible rather than gated: a newer scan is a different object with
    // a different slug stamp, and markSemanticPairStatus only ever writes
    // through activeSemanticScan().)
    inFlightWriteSlugs.delete(slug);
    releaseGate(); // MEDIUM-1 fix — unconditional, same reasoning as inFlightWriteSlugs.delete above
    if (state.busyAway && state.busyAway[slug]) delete state.busyAway[slug]; else state.busyKey = null;
    state.aiProgress = null;
  }
  // Left and came back while it ran: the mount on screen read the wiki too early.
  const live = isCurrentMount(token) ? token : myMountToken;
  if (!isCurrentMount(live)) return;
  await loadHealth(slug, live, { silent: true, keepSemanticScan: true });
}

// ── Dismiss / undismiss ──────────────────────────────────────────────────

async function dismissIssue(slug, type, issue) {
  const token = myMountToken;
  const rowKey = 'issue:' + type + ':' + JSON.stringify(issue);
  state.rowBusy.add(rowKey);
  render(token);
  try {
    await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, issue }),
    });
    state.rowBusy.delete(rowKey);
    if (!state.expandedGroups.has('dismissed')) state.dismissedRecords = null;
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    // Where it stood, so Undo puts it back there and it does not move while it says so.
    const whole = (state.health && state.health[type]) || [];
    const asked = JSON.stringify(issue);
    const group = type === 'brokenLinks' ? 'brokenLinksOpen' : type;
    const siblings = type === 'brokenLinks' ? whole.filter((i) => !i.suggestedTarget) : whole;
    state.rowNote = { key: rowKey, tone: 'success', text: 'Left as is.', drop: { type, issue, dismissed: true },
      left: { type, issue, group, index: Math.max(0, siblings.findIndex((i) => JSON.stringify(i) === asked)), absIndex: Math.max(0, whole.findIndex((i) => JSON.stringify(i) === asked)),
        lastInGroup: siblings.length <= 1 } };
    await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
    if (state.expandedGroups.has('dismissed') && state.dismissedRecords !== null) await loadDismissedRecords(slug);
  } catch (err) {
    state.rowBusy.delete(rowKey);
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'error', text: 'Could not save: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => dismissIssue(slug, type, issue) };
    render(token);
  }
}

async function undoLeftRow(slug, rowKey) {
  const token = myMountToken;
  const left = state.leftRows[rowKey];
  if (!left) return;
  state.rowBusy.add(rowKey);
  render(token);
  try {
    await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/undismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: left.type, issue: left.issue }),
    });
    state.rowBusy.delete(rowKey);
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'success', text: 'Brought back.', drop: { undoLeft: left } };
    await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
    if (state.expandedGroups.has('dismissed') && state.dismissedRecords !== null) await loadDismissedRecords(slug);
  } catch (err) {
    state.rowBusy.delete(rowKey);
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'error', text: 'Could not save: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => undoLeftRow(slug, rowKey) };
    render(token);
  }
}

async function undismissIssue(slug, record) {
  const token = myMountToken;
  const rowKey = 'restore:' + JSON.stringify(record);
  state.rowBusy.add(rowKey);
  render(token);
  try {
    await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/undismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: record.type, issue: record }),
    });
    state.rowBusy.delete(rowKey);
    if (!state.expandedGroups.has('dismissed')) state.dismissedRecords = null;
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    // Not held: the item leaves the drawer's list at once (nothing there holds a leaving
    // row), so the sentence is a line in the drawer, under the list's head (healthStackHome).
    state.rowNote = { key: rowKey, tone: 'success', text: 'Brought back.', drop: { restored: record } };
    await loadHealth(slug, token, { silent: true, keepSemanticScan: true });
    if (state.expandedGroups.has('dismissed') && state.dismissedRecords !== null) await loadDismissedRecords(slug);
  } catch (err) {
    state.rowBusy.delete(rowKey);
    if (!isCurrentMount(token)) return;
    state.rowNoteFrom = { slug, token };
    state.rowNote = { key: rowKey, tone: 'error', text: 'Could not save: ' + plainError(err), detail: userMessageFrom(err).detail, retry: () => undismissIssue(slug, record) };
    render(token);
  }
}

async function loadDismissedRecords(slug) {
  const token = myMountToken;
  // Capture the gate for THIS call. `loadGate` is module-scoped and the
  // next mount replaces it, so settling the module variable from a stale
  // in-flight load would decrement the NEXT mount's counter and hide a
  // loader that is legitimately up. A cancelled gate ignores settle(), so
  // the stale path becomes a no-op instead.
  const gate = loadGate;
  if (gate) gate.begin();
  try {
    const data = await fetchJSON('/api/health/' + encodeURIComponent(slug) + '/dismissed');
    if (slug === state.activeSlug && isCurrentMount(token)) state.dismissedRecords = data.records || [];
  } catch {
    if (slug === state.activeSlug && isCurrentMount(token)) state.dismissedRecords = [];
  }
  settleGate(gate, () => render(token));
}

// ── Render entry point ─────────────────────────────────────────────────────

// ── THE RESERVED HEIGHTS, MEASURED OFF THE CARD THE USER IS LOOKING AT ────
//
// Clamped rather than trusted. A rect can come back 0 (the card is inside a
// `display:none` ancestor, or the window is minimised) and it can come back
// enormous (a 3,445-row list rendered before `.dm-browse-list`'s 420 px cap
// applies, in a browser that has not finished styling). Reserving either
// number would be worse than reserving nothing: the first re-creates the
// collapse this exists to remove, and the second opens a hole in the page.
// Outside the band the previous reading is KEPT, because a reading we do not
// believe is not evidence that the old one stopped being true.
const RESERVE_MIN_PX = 80;
const RESERVE_MAX_PX = 1400;

/**
 * Record the CURRENT height of the two cards that get replaced by a
 * placeholder, so the placeholder can hold their space.
 *
 * WHY IT LIVES IN render() AND NOT IN renderMain(). It has to read the DOM
 * BEFORE setMain() replaces it, and it has to do so from a function that is
 * not lifted into any suite's sandbox: renderMain IS lifted (by
 * scripts/test-next-domain-card-order.js, against a `document` stand-in with
 * neither querySelector nor real elements), so a new free identifier there
 * would make that suite CRASH rather than fail. render() is stubbed by every
 * sandbox in the tree and lifted by none, which makes it the one place this
 * can go without coupling a layout measurement to a test harness.
 *
 * NEVER FROM A CARD THAT IS ITSELF RESERVING. A placeholder carries
 * aria-busy, and reading its height would ratchet the reserve down to the
 * placeholder's own size on the very next switch — the reserve would decay
 * to nothing over a few clicks and the defect would come back looking like a
 * regression somewhere else entirely.
 */
let reserveCapturedThisTask = false;

function captureCardReserve() {
  if (typeof document === 'undefined' || !document.querySelector) return;
  // ── ONCE PER TASK, and that is a correctness rule before it is a cost one.
  //
  // A domain switch calls render() three or four times in ONE synchronous
  // task (selectDomain, then each loader's entry), and every call after the
  // first would be reading a DOM the previous one has just written — so the
  // number it captured would be the PLACEHOLDER's height, not the content
  // card's, and the reserve would decay towards nothing over a few clicks.
  //
  // It is also the expensive reading: measured in the browser on the real
  // 3,445-page domain, this pair of rect reads costs under 0.001 ms against
  // a clean layout and 4.5 ms when it is forced to flush a just-written
  // innerHTML. Taking only the first — which is the one against the clean,
  // already-painted layout — is both the correct number and the free one.
  //
  // The flag resets in a microtask, i.e. at the end of the current task and
  // before any subsequent one, so "this task" needs no clock and no timer.
  if (reserveCapturedThisTask) return;
  reserveCapturedThisTask = true;
  if (typeof queueMicrotask === 'function') queueMicrotask(() => { reserveCapturedThisTask = false; });
  else Promise.resolve().then(() => { reserveCapturedThisTask = false; });
  const next = { browse: 0, health: 0 };
  let any = false;
  for (const [key, sel] of [['browse', '.dm-browse-card'], ['health', '.dm-health-card']]) {
    const el = document.querySelector(sel);
    if (!el || el.getAttribute('aria-busy') === 'true') continue;
    const h = Math.round(el.getBoundingClientRect().height);
    if (h >= RESERVE_MIN_PX && h <= RESERVE_MAX_PX) { next[key] = h; any = true; }
  }
  if (!any) return;
  const prev = state.reserve || { browse: 0, health: 0 };
  state.reserve = {
    browse: next.browse || prev.browse,
    health: next.health || prev.health,
  };
}

/**
 * Keep an OPEN ⓘ fold open across a full repaint.
 *
 * shared/text.js keeps a panel's open state in the DOM only — it flips
 * `hidden` and sets `aria-expanded` on the button and records nothing — so
 * every `render()` closed every fold on this screen. That is v3.53.1's finding
 * verbatim ("the redesigned screen closed its own folds while a test ran"),
 * fixed there for Settings and in v3.54.0 for Agent memory, and it never
 * reached this view. It matters more now than it did: this card carries FOUR
 * kinds of fold (the section mark plus two per project row), and the OVERVIEW
 * tiles added this release re-render the whole column on a click, so an open
 * explanation would be shut by the very control it explains.
 *
 * Captured and restored around the swap, in `render()` rather than
 * `renderMain()`, for the same reason `captureCardReserve` lives here: it must
 * read the live DOM BEFORE `setMain()` replaces it, and `renderMain` is lifted
 * into suite sandboxes with a `document` stand-in that has no
 * `querySelectorAll`.
 *
 * RESTORE ONLY EVER OPENS. It never closes a panel it did not see open, so a
 * fold a later render has legitimately opened itself is not fought — the same
 * rule views/settings.js states for its own capture/restore. A mark whose id
 * is no longer on the page (its project was renamed, or the domain changed) is
 * skipped rather than resurrected.
 */
function captureOpenInfoPanels() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return [];
  return Array.prototype.slice
    .call(document.querySelectorAll('[data-tx-info][aria-expanded="true"]'))
    .map((btn) => btn.getAttribute('data-tx-info'))
    .filter(Boolean);
}

function restoreOpenInfoPanels(ids) {
  if (!ids || !ids.length || typeof document === 'undefined' || !document.getElementById) return;
  for (const id of ids) {
    const btn = document.getElementById(id + '-btn');
    const panel = document.getElementById(id);
    if (!btn || !panel) continue;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  }
}

/**
 * The Pro switch flipped (phase 3): the layout changes (tabs, columns, the
 * figure strip), so the page repaints at once — the Files list and the
 * table's figures are read by that paint when they are now shown. Focus that
 * was on this page stays on it (the shown tab when its control left).
 * Named, not inline, so scripts/test-domain-behaviour.js drives it.
 */
function onDomainProChange(mountToken) {
  if (!isCurrentMount(mountToken)) return;
  closeAllListboxes();
  const act = typeof document !== 'undefined' ? document.activeElement : null;
  const root = typeof document !== 'undefined' && document.getElementById ? document.getElementById('view-root') : null;
  const hadFocus = !!(act && root && root.contains(act));
  render(mountToken);
  if (isPro()) ensureBrowseStats(mountToken).catch(reportAsyncActionFailure);
  // Pro's Last time column (y7): the Recent changes it reads, once.
  if (state.health && state.healthSlug === state.activeSlug && state.changeRecords === null && changeRecordsWanted()) loadChangeRecords(state.activeSlug).catch(reportAsyncActionFailure);
  if (hadFocus && (!document.activeElement || document.activeElement === document.body)) {
    focusId(DOMAIN_TABS_ID + '-tab-' + (domainTabFor(currentItemsForFocus()) || 'pages'), { scroll: true });
  }
}

function render(token, mode) {
  // A paint never closes an open menu on this page: it waits, and is retried
  // (a press closes its menu before its handler runs, so a press is never kept
  // waiting by this). `mode` 'idle' names a background paint for the reader;
  // both kinds wait the same way here.
  void mode;
  if (typeof isListboxOpen === 'function' && isListboxOpen() && typeof document !== 'undefined'
    && document.querySelector && document.querySelector('#view-root [aria-expanded="true"][data-lb-trigger]')) {
    if (!renderDeferred) {
      renderDeferred = setTimeout(() => {
        renderDeferred = null;
        if (isCurrentMount(token)) render(token, 'idle');
      }, 700);
    }
    return;
  }
  const keep = typeof captureDomainFocus === 'function' ? captureDomainFocus() : null;
  const openInfo = captureOpenInfoPanels();
  captureCardReserve();
  // `typeof` guarded: a suite lifts this function, and neither of these is about
  // anything it tests.
  if (typeof beforeHealthPaint === 'function') beforeHealthPaint(token);
  renderSidebar(token);
  renderMain(token);
  restoreOpenInfoPanels(openInfo);
  if (typeof afterHealthPaint === 'function') afterHealthPaint();
  if (keep) restoreDomainFocus(keep);
}

let renderDeferred = null;
/** The Columns menu's instance (Pro Pages), reopened after a pick. */
let colsListbox = null;

/**
 * FOCUS NEVER LANDS ON BODY AFTER A PAINT (phase 3). A patched paint keeps
 * every unchanged node, so focus usually stays put; when the child holding
 * the focused control WAS replaced, the same control in the new markup takes
 * focus back — found by its id, else by the kit attribute that names it —
 * with a text field's caret where it was.
 */
function captureDomainFocus() {
  if (typeof document === 'undefined' || !document.activeElement) return null;
  const el = document.activeElement;
  const root = document.getElementById('view-root');
  if (!root || !root.contains(el) || el === document.body) return null;
  let sel = null;
  if (el.id) sel = '#' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id);
  else {
    for (const k of ['data-kit-tab', 'data-kit-seg', 'data-kit-sort', 'data-kit-row-open', 'data-dm-act', 'data-proj-marker', 'data-proj-agent', 'data-proj-rename', 'data-proj-delete']) {
      const v = el.getAttribute && el.getAttribute(k);
      if (v !== null && v !== undefined) { sel = '[' + k + '="' + String(v).replace(/["\\]/g, '\\$&') + '"]'; break; }
    }
  }
  if (!sel) return null;
  const caret = typeof el.selectionStart === 'number' ? [el.selectionStart, el.selectionEnd] : null;
  return { el, sel, caret };
}
function restoreDomainFocus(k) {
  const now = document.activeElement;
  if (k.el.isConnected && now === k.el) return;
  if (now && now !== document.body && now !== k.el) return;   // the user (or a press) moved it on purpose
  let next = null;
  try { next = document.querySelector('#view-root ' + k.sel); } catch { next = null; }
  if (!next || typeof next.focus !== 'function') return;
  try { next.focus({ preventScroll: true }); } catch { next.focus(); }
  if (k.caret && typeof next.setSelectionRange === 'function') {
    try { next.setSelectionRange(k.caret[0], k.caret[1]); } catch { /* not every input type allows it */ }
  }
}

registerView('domains', {
  onEnter(mountToken) {
    myMountToken = mountToken;

    // ── THE DOMAIN REQUEST IS CONSUMED FIRST, SYNCHRONOUSLY (P1-9) ─────
    //
    // BEFORE `loadGate`, before `loadDomainsList`, before any `await`, and
    // that ordering is the whole guard. Two separate things rest on it:
    //
    //   1. `loadDomainsList`'s commit resolves the active domain with
    //      `if (!state.activeSlug || !state.domains.some(...))`, so a slug
    //      written HERE survives and a slug written any later loses to
    //      `state.domains[0]`. `state` is module-scoped and deliberately
    //      OUTLIVES the view (see its own comment), so without this the
    //      request would also lose to whatever domain was open last time —
    //      the stale-cached-list case, which is the common one.
    //   2. `consumeDomainRequest()` CLEARS on read. onEnter runs exactly once
    //      per mount and nothing can intervene between `navigate()` invoking
    //      it and this line, whereas a value read after an await could race a
    //      second, faster navigate() to the same view. The same rule app.js
    //      states for `consumeChatScopeRequest`, for the same reason.
    //
    // WHAT THIS DELIBERATELY DOES NOT DO IS CLEAR ANYTHING ELSE. A request
    // for a different domain is a domain switch, and `selectDomain` clears
    // seven fields on one — but every one of them is ALREADY guarded against
    // being painted under the wrong name by the stamp discipline this view
    // was built on: `activeBrowse()` / `activeProjects()` refuse a list whose
    // stamp does not match, `shouldKeepHealthOnReload` compares
    // `state.healthSlug`, and the three forms that carry a target slug
    // (`lifecycle`, `projectLc`, `confirm`) are cleared by this view's own
    // TEARDOWN, so they are already null on any arrival. Re-typing that list
    // here would be a second copy of a clearing rule, which is this file's
    // most reliably repeated defect — and a copy that silently stops
    // matching the day a field is added to one of them.
    //
    // The slug is NOT validated here: the domain list has not been read yet,
    // which is exactly why the write has to come first. It is checked in the
    // commit, which is also where a miss is disclosed. `arrivalRequest` is
    // what carries the request across that await.
    arrivalRequest = consumeDomainRequest();
    // '*' (e2e M2): "no domain yet — open the New domain form", never a slug.
    if (arrivalRequest && arrivalRequest.slug && arrivalRequest.slug !== '*') state.activeSlug = arrivalRequest.slug;

    // The run line's door (v3.67.0): "Change model" / "Add one in Providers &
    // keys" under Wiki health's AI actions. Delegated on the shell's view root
    // and idempotent per root (the kit keeps a WeakSet), so a re-mount adds no
    // second listener; the shell's own functions are INJECTED, never imported
    // into the kit.
    if (typeof document !== 'undefined') {
      wireAiRunDoors(document.getElementById('view-root'), { requestSettingsSection, navigate });
    }

    loadGate = createLoadingGate({
      onChange: () => { if (isCurrentMount(mountToken)) render(mountToken); },
    });
    loadGate.begin();
    // F1 (v3.72.1): the figures follow every write. Subscribed BEFORE the
    // list loads, and the gate is read once more when it has — a write that
    // was already running when this page mounted is recorded then, so its
    // release is not missed. Reached through the namespace import and
    // guarded, for the reason that import's comment gives.
    const unsubscribeWriteGate = typeof shell.onWriteGateChange === 'function'
      ? shell.onWriteGateChange(() => onWriteGateEdge(mountToken)) : null;
    // v4.11: the agent door's cross-link asked for Your brain's chat door.
    // Consumed here, synchronously (it clears on read, as the domain request
    // does). v4.17.0 (owner A8): it opens Setup's chat-app flow, the one
    // place that connects a chat app, once the list is in.
    const wantChatDoor = takeConnectChatRequest();
    if (typeof loadDomainSnoozes === 'function') loadDomainSnoozes(mountToken);
    loadDomainsList(mountToken)
      .then(() => onWriteGateEdge(mountToken))
      .then(() => { if (wantChatDoor && isCurrentMount(mountToken)) openSetupAt({ ...CHAT_APP_TARGET, from: CHAT_APP_DOOR_ID }); })
      .catch((err) => reportAsyncMountFailure(mountToken, err));
    // F12 (v3.72.1): the relative ages on this page ("scanned 4 min ago",
    // "last save …") tick, through the ONE app clock (shared/age-ticker.js),
    // which rewrites only `[data-age-at]` text and never re-renders. A local
    // day change repaints, so day-precision ages ("today") roll over too.
    // Phase 3: Pro changes the layout (tabs, columns, the figure strip), so the
    // page repaints on the switch. Focus that was on this page stays on it.
    const offPro = onProChange(() => onDomainProChange(mountToken));
    const unsubscribeAges = subscribeAgeTicker({
      onDayChange: () => { if (isCurrentMount(mountToken)) render(mountToken); },
    });

    // The knowledge-folder path, for "Looking in <path>". Deliberately NOT
    // awaited and deliberately NOT a mount failure: it only makes the copy
    // more specific, and gating the whole view on a cosmetic read would turn
    // a nice-to-have into a way to blank the screen. Free, local, no network.
    loadKnowledgeBase(mountToken)
      .then(() => { if (isCurrentMount(mountToken)) render(mountToken); })
      .catch(reportAsyncActionFailure);

    // Prime the durable UI-state record (shared/ui-state.js) so
    // aiDisclosureSeen(), which is SYNCHRONOUS and runs from a click, has the
    // server's answer in hand by the time a ✨ button can be pressed.
    //
    // This costs ZERO extra requests: loadUiState() memoises one GET per page
    // load, and app.js's boot() already calls it through
    // maybeShowCutoverNotice(). Whichever runs first creates the promise; this
    // call exists so the consent does not silently depend on that boot chain
    // having reached its second link. Unawaited and cannot reject — a mount
    // must never be gated on it, and the fail-closed direction (ask again)
    // already covers the case where it has not landed.
    loadUiState();

    // M2 fix (re-audit finding): this view's `state` is DELIBERATELY
    // module-scoped and NOT reset on every onEnter (see the comment above
    // `state` — leaving Domains and coming back should still show which
    // domain was open). But a few of those fields are dangerous to leave
    // behind rather than merely stale: `state.confirm.run` and
    // `state.pendingPlan` close over (or were built from) a specific
    // scan/plan snapshot — if the user leaves this view with a confirm
    // dialog open or a built-but-unapplied plan pending and comes back
    // later, they could be shown, or worse still able to APPLY, a
    // confirmation/plan derived from a scan `loadHealth` has long since
    // discarded (a different domain's issues, or a health report that's
    // been rescanned since). `state.busyKey` is reset here too as a second
    // line of defense alongside the H2 fix in confirmSemanticScan/etc.
    // (every busy-setting function below now also clears it itself, in a
    // `finally`, regardless of mount staleness — this teardown is what
    // still catches ANY spot that pattern was missed). Everything else
    // (expandedGroups, dismissedRecords, the health report itself) is left
    // exactly as it was, matching this file's persist-across-mounts design.
    return () => {
      if (typeof unsubscribeWriteGate === 'function') unsubscribeWriteGate();
      offPro();
      closeAllListboxes();
      if (renderDeferred) { clearTimeout(renderDeferred); renderDeferred = null; }
      writesInFlight.clear();
      unsubscribeAges();
      // ── THE TWO HOSTED PANELS COME DOWN WITH THE PAGE (v3.64.0) ──────
      // Both unmounts are idempotent and both run the panel's FULL
      // teardown, in its own order. For Shared Brain it is load-bearing
      // rather than tidy: its teardown closes the wizard, which is what
      // stops a PAT-holding overlay outliving its mount. For Ingest it stops
      // an activity poll, an attached SSE stream and a set of document-level
      // drag guards from leaking into whatever view comes next.
      unmountIngestSection();
      unmountSharedSection();
      mountedSourcesEl = null;
      mountedSourcesDomain = null;
      mountedSharedEl = null;
      mountedSharedDomain = null;
      // A paint that was patched around a busy panel is not owed a rebuild
      // once the page itself is gone.
      quiescedWhileBusy = false;
      state.confirm = null;
      state.pendingPlan = null;
      if (typeof resetHealthPressRule === 'function') resetHealthPressRule();
      // NOT `state.semanticScan = null` any more. That discarded an LLM-
      // BILLED result on a rail click and made the user pay again. The paid
      // pair list is kept (stamped with its domain, and LAYER 2 refuses it
      // elsewhere); only the destructive-merge gate is re-armed. See
      // disarmSemanticScan for why the split falls exactly there.
      disarmSemanticScan(state.semanticScan);
      // A create/rename/delete form must not survive leaving the view: the
      // two destructive ones carry a target slug, and this file's `state`
      // is module-scoped, so an abandoned "Delete X?" card would otherwise
      // be sitting there — armed — the next time the user opens Domains,
      // above whatever domain happens to be selected then.
      state.lifecycle = null;
      state.lifecycleOutcome = null;   // v3.73.0 — a finished outcome is stale news on re-entry
      state.busyKey = null;
      // A Files list still being read belongs to this mount: its answer is
      // dropped (loadFiles' stale check), so the entry goes too, or the next
      // mount would find it "being read" and never read it (re-audit item 1).
      if (state.files && state.files.loading) state.files = null;
      // Same two reasons the fields above are cleared. `kbBusy` would
      // otherwise leave both folder buttons disabled on the next mount
      // because a picker was open when the user navigated away, and
      // `kbNotice` is a report about something that has already finished —
      // stale news on re-entry, and it carries a live undo button whose
      // target the user has had time to forget. `state.kb` (the path) is
      // NOT cleared: it is a fact about this install, not an event.
      state.kbBusy = false;
      state.kbNotice = null;
      state.kbTypedError = null;
      state.kbTypedValue = '';
    state.aiProgress = null;
      // A one-shot fade token that nothing consumed is a fade waiting to
      // happen on a block that has been on screen since before the user left
      // the view. `state.cache` and `state.reserve` deliberately SURVIVE: the
      // first is what makes coming back instant, and the second is a
      // measurement of a card this view will paint again.
      state.reveal = null;
      // Timer hygiene (load-bearing): an armed delay timer that survives
      // this teardown would paint a loader into whatever view comes next.
      if (loadGate) { loadGate.cancel(); loadGate = null; }
    };
  },
});
