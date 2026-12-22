// View: Agent memory — "your agents' brain".
//
// Renders the working-state store (src/brain/working-state.js) that agents
// read and write over MCP: a standing project brief, a per-scope /
// per-machine handoff, and an append-only journal of saves.
//
// Backend used (see src/routes/memory.js):
//   GET   /api/memory                       -> { projects: [...] } index,
//                                              one row per PROJECT, each
//                                              carrying its `domain`
//   GET   /api/memory/:domain/:project      -> brief + work-stream index
//   GET   /api/memory/:domain/:project?scope=&machine=&journalLimit=
//                                           -> brief + current.md + journal
//   PATCH /api/memory/:domain/projects/:project  {brief} -> the ONE write
//
// ─────────────────────────────────────────────────────────────────────────
// PROJECTS INSIDE A DOMAIN (v3.48.0)
// ─────────────────────────────────────────────────────────────────────────
// A DOMAIN is where knowledge lives. A PROJECT is a thing you build, and a
// domain can host several. So the rail's list is GROUPED — domain, then the
// projects inside it — and the last project you looked at in each domain is
// remembered, because coming back to the wrong one of five is the whole
// friction this grouping exists to remove.
//
// Every user-facing word here is the one from the model, not the one from
// the filesystem: PROJECT, WORK-STREAM (the store calls it a `scope`, and
// the slug is still shown as one), STANDING BRIEF. "Tier" and a bare
// "handoff" are never used on screen without saying what they mean.
//
// ─────────────────────────────────────────────────────────────────────────
// THIS VIEW WRITES EXACTLY ONE THING: THE STANDING BRIEF
// ─────────────────────────────────────────────────────────────────────────
// Tiers 2 and 3 — the per-(work-stream, machine) handoff and its journal —
// have exactly one writer, an agent through the MCP tools, and that is what
// makes the per-machine layout safe (working-state.js's LAYOUT block: two
// machines never touch one file, so `git pull -X theirs` has no conflicting
// hunk to silently resolve away). Nothing here can write them; there is no
// editor, no Save, and no endpoint on the route to reach.
//
// The standing brief is a different file with a different owner. It is the
// HUMAN's — docs/working-state.md has said since v3.17.0 that you edit it by
// opening `state/<project>/project.md` in Obsidian — and the edit here is
// that same edit through a nicer door, stamped `authoredBy.kind: 'human'`,
// which is exactly what the store's own brief-authority reading looks for.
// It is not written under an agent's provenance line, because it is not
// written by an agent.
//
// Because the brief write is a real write, the Save button IS gated while it
// is in flight (one at a time, disabled while busy) — but this view still
// does not participate in the cross-view write gate (app.js's isAnyWriteBusy
// / beginDomainWrite) the way Sync and Ingest do: an ingest cannot conflict
// with `state/`, and refusing to read or edit a brief during one would be
// inventing a restriction the backend does not enforce.
//
// ─────────────────────────────────────────────────────────────────────────
// DESIGN — A DASHBOARD, IN FOUR BLOCKS (v3.55.0, narrowed v3.56.0)
// ─────────────────────────────────────────────────────────────────────────
// The maintainer's verdict on the v3.54.0 page was "not okay", in six parts,
// and the shape below is each of them answered. See `renderProject` for the
// list and for which block answers which.
//
//   ① STATUS         — "Working on:", the Last-saved reading, every caveat
//   ② WORK-STREAMS   — a TABLE of the project's (scope, machine) pairs,
//                      the newest FIVE with a "Show N more" footer; press a
//                      row and its handoff opens in the shell's READER
//   ③ STANDING BRIEF — yours, with a pencil beside the title and an editor
//   ④ SESSION JOURNAL— history, folded, last
//
// THERE IS NO "CURRENT HANDOFF" BLOCK (v3.56.0). It printed the whole document
// under the table, which made a dashboard into a document viewer: the thing
// that answers "where does this project stand" was sitting on top of fifteen
// hundred words about ONE work-stream. The wiki settled this years ago — a list
// of pages, and a press opens one in the right-hand reader — and a handoff is
// the same shape of thing. `handoffReaderContent` composes the payload;
// `openWorkStream` performs the press. Nothing new was added to the backend:
// the read is the one `loadScope` already made, and views/domains.js has opened
// a memory row in that same reader through that same route since v3.50.0.
//
// ONE COLUMN, ONE RIGHT EDGE, ONE RHYTHM. The four blocks are
// shared/block.js's `renderBlock`, so shell.css's `.settings-job-block`
// declaration — 24 | 1px hairline | 24 — owns every gap between them, and this
// view declares that gap nowhere. `.mem-section` survives for the elements
// ABOVE the first block (the breadcrumb, the read-only note, the copy
// confirmation) and for the error and loading arms, with ONE bridging rule in
// memory.css so the step into the first block is the same 24.
//
// NOTHING IS CAPPED AT READING WIDTH ANY MORE, and that is a deliberate
// reversal. `.mem-doc`, `.mem-doc-headline` and `.mem-save-line` each stopped
// at `--prose-max` while the journal beside them ran the full column; on a
// 1200px column that is 47% of the width, and the page read as endlessly long
// because everything on it was half as wide as it could be. A measure cap is
// right for a DOCUMENT and wrong for a dashboard, and memory.css records the
// reversal against the rule it reverses.
//
// ONE FOLD. The journal keeps its <details> — fifty rows of history, and it is
// the section that made the page long. The standing brief is NOT a fold: a
// block head is a heading, and a pencil in a <summary> would be the hazard
// below. The handoff's fold went with the block it led: a document that opens
// in an overlay has no collapsed state to remember, and the reader's own ✕ and
// `esc` are the close.
//
// "How this works" is not a card. It explains the three tiers and the
// read-only rule, which is read once per user and then never again, so it is
// the header's ⓘ panel — a mark beside the title (see renderMain). Each block
// carries its own ⓘ for the same reason, with the lede at twenty visible words
// or fewer and the depth behind the mark. WHAT NEVER FOLDS is a warning
// (v3.16.1): every save verdict, the stale notice and the unlisted note are in
// block ①'s BODY.
//
// Native <details> rather than a hand-rolled disclosure: keyboard operation
// and screen-reader announcement come free, which is the same reasoning
// settings.js's model picker records.
//
// THE <summary> HAZARD (v3.0.1-beta.18, and settings.js's model picker):
// an interactive control placed inside a <summary> toggles its own section
// when clicked. Every control in this view — the work-stream table's row
// buttons, its "Show N more" footer, the journal's "Show more", the brief's
// pencil, Save, Preview, Cancel — is a SIBLING of its <details>, or lives in a
// <details> BODY, or sits in a block that is not a <details> at all. The one
// remaining <summary>, the journal's, holds spans only. There is therefore no
// propagation path to suppress, so no later edit can drop a stopPropagation
// that isn't there.
//
// SQUARE marker, not round: agent memory is a different KIND of thing from a
// knowledge domain, and the rail already puts them side by side. Domains use
// a round dot (.dm-row-dot border-radius: 50%); this uses a square
// (.mem-row-mark, radius 2px). Both docs/architecture.md and this view's own
// previous placeholder promised that distinction; it is honoured here.

import {
  registerView, setSidebar, setMain, patchMain, patchSidebar, escapeHtml, icon,
  isCurrentMount, reportAsyncMountFailure, reportAsyncActionFailure, refreshSyncBadge,
  // THE SHELL'S READER, the panel the wiki opens a page in. A work-stream row
  // opens its handoff there instead of the page printing it (see
  // handoffReaderContent). `isCurrentReader` is the epoch guard every caller of
  // openReader owes it: the loading panel is painted BEFORE the fetch, and a
  // user who presses Escape while it is in flight must not have the document
  // reopened on top of whatever they went back to.
  openReader, isCurrentReader,
  // v3.78.0: step 5's "Remove <custom tool>" closes the evidence it was on.
  closeReader,
  // THE SHELL'S ONE NAVIGATION CHOKEPOINT. Used by the POINTER this view
  // carries — "Create a project in Domains", on the screen `renderMain`
  // reaches when there is no project to select — which is a pointer rather
  // than a second write path.
  navigate,
  // ── WHICH DOMAIN THE DOMAINS VIEW SHOULD LAND ON (v3.62.0, P1-9) ──────
  // `views/domains.js` keeps its active slug in module state and falls back
  // to `state.domains[0]` when it is unset or gone. This view is app-wide
  // across domains, so a bare `navigate('domains')` from a project in domain
  // B lands on whatever Domains last had — silently, and with every figure on
  // the screen belonging to a different wiki. The shell carries the request;
  // `views/domains.js` consumes it in onEnter before it resolves its own slug.
  requestDomain,
  // v3.65.2 (C1): the GitHub panel's "Add one in Settings" door lands on
  // Settings → Knowledge base, where the read-only token is saved.
  requestSettingsSection,
  onKeptDataDrop,
} from '../app.js';
import { renderMarkdown } from '../shared/markdown.js';
// The ONE text system in /next (shared/text.js). Imported, never re-implemented:
// the five roles exist precisely so a view stops inventing its own -desc /
// -hint / -quiet class per sentence. This view had FOUR semantic roles sharing
// `.mem-quiet` alone, and rendered a runtime ERROR in the same class as a
// marketing sentence (`.sidebar-hint`). scripts/test-next-memory-ingest-text.js
// asserts these imports are present AND reached, because a component that ships
// unused is the shape this repo keeps re-learning.
import {
  // `renderReadoutGroup` LEFT THIS LIST in v3.65.0. Its one call site was step
  // ③'s five cells, and those are a `renderMonitor` now — the one instrument
  // every live reading in the app takes. An unused import is an unadopted
  // component, which is the state `fetchOpenRouterCatalogue` shipped in.
  renderDescription, renderStatus, renderReadout,
} from '../shared/text.js';
// ── EVERY ⓘ ON THIS PAGE IS AN EXPLAINER (v3.71.0) ──────────────────────
// One shape, one copy file (shared/explainers.js, keys `context.*`). A panel
// on this view is composed ONLY through these three — `memStep` takes an
// `infoKey`, never text — and scripts/test-next-memory-view.js's adoption
// guard fails any Context ⓘ panel whose body is not one.
import { explainerMark } from '../shared/explainer.js';
// (docs-links.js is no longer imported here: every link out of this page is
// an explainer's guide card, which resolves through that same frozen table.)
import { createLoadingGate, gatedLoader, settleGate } from '../shared/loading-gate.js';
// THE PAGE RHYTHM, imported rather than re-declared. v3.53.0 built the section
// block for Providers & keys, v3.54.0 moved the other four Settings sections
// onto it and lifted it into shared/block.js, and this screen is the first
// consumer outside Settings. Its CSS (24 | hairline | 24, the `.settings-*`
// names shared/block.js's header explains) lives in shell.css, so a view can
// rely on it without depending on another view's stylesheet.
// ── THE OVERVIEW CARD (v3.64.2) ────────────────────────────────────────────
// The three readings above the three steps used to be a three-cell mono strip
// of `renderReadout`s with a lone ⓘ pushed to the right, while the domain page
// answered the same question — "what are the readings about this screen?" —
// with a grid of stat cards under an eyebrow with an ⓘ. The maintainer's
// question was the whole brief: "how are these the same?" They are one
// component now, and the domain page's card is the design that won.
import { renderOverview } from '../shared/overview.js';
// v3.76.0 (F4): the app's ONE age clock, run from this view's own interval.
import { tickAges as tickSharedAges, ageWordsFor } from '../shared/age-ticker.js';
// ── THE SIDEBAR IS THE KIT'S NOW (v3.65.0, R2) ──────────────────────────────
// The maintainer, with both rails in front of him: *"We have two middle menus,
// Domains and Context, in totally different designs ... I suggest we go with
// the Domains design, which is more polished: it has clocks showing when it
// was changed; in Context we don't have that."* `shared/sidebar.js` IS that
// design, extracted; this view passes content and nothing else. `mem-` rides
// as an ALIAS on the same elements, so the four suites that address this
// rail's rows by name keep addressing them.
import { renderSidebarHead, renderSidebarGroup, renderSidebarRow,
  identitySlotClass, domainIdentityClass } from '../shared/sidebar.js';
// ── EVERY LIVE READING ON THIS PAGE IS ONE COMPONENT (v3.65.0) ──────────────
// The maintainer, with three screenshots of three different report cards:
// *"these active-state cards ... show specific data, the data that is
// changing, and my idea was to make this similar to a CLI, a terminal kind of
// data input or output, so it has a distinguished design so people can
// immediately see what's going on ... All these three cards show something
// different but the design could be the same."* Two of the three were on this
// screen (the "Last saved" card and the CAPTURE block) and the third was step
// ③'s readouts. All three are `renderMonitor` now.
// ── AND THE THIRD VISUAL CHANNEL (v3.65.1) ─────────────────────────────────
// `renderDepthCell` draws a figure's SHARE behind it, right-anchored, against
// a NAMED denominator. Two placements on this screen, both with an exact
// denominator rather than "the largest visible row": the Documents table's
// SIZE column against the 200 KB PROJECT budget, and each Knowledge row's
// entity / concept / summary counts against that domain's own `pageCount`.
// It is in shared/monitor.js because a bar is a CELL decoration, which is what
// a monitor line already is; its CSS is separate because the table below uses
// the bar without rendering a monitor.
// ── v3.66.0: THE BAR'S PUBLIC ADDRESS IS shared/depth-bar.js ───────────────
// The Documents and Handoffs tables are hosts OUTSIDE a monitor, and the kit
// names depth-bar.js as the one address such a host imports the cell from (it
// re-exports the same function object monitor.js defines). Three placements on
// this screen now: Documents (the monitor above the table, stored vs the
// project budget and read-first vs the per-session READING budget, plus each
// row's SIZE), Handoffs (each handoff's size vs the 48 KB ceiling the store
// trims at) and Capture (sessions that saved, as a share of all sessions).
import { renderMonitor } from '../shared/monitor.js';
import { renderDepthCell } from '../shared/depth-bar.js';
// v3.70.0: the window meter — the SEGMENTED depth bar (rule 6 as amended).
// Step ④ draws the route's `meter` through it, and every token figure on the
// step goes through its one formatter.
import { renderBucket, formatTokens, bucketModel } from '../shared/bucket.js';
import { fmtSize, fmtTokens, fmtCount, fmtPages, fmtAge, clockAheadNote } from '../shared/format.js';
// ── THE ONE PICKER ON THIS SCREEN (v3.65.0, P10) ───────────────────────────
// Step ③'s "+ Add a wiki". The shared listbox, ADD ONE AT A TIME: the
// component implements no multi-select and says so in its own header, and
// building a second selection paradigm here is the shape this release exists
// to remove. `closeAllListboxes` is called on teardown, because navigate()
// does not reach into view-owned popovers.
import { renderListboxHtml, mountListbox, closeAllListboxes } from '../shared/listbox.js';
// ── v3.67.0: THE RUN LINE AND THE CONFIRM, FOR THE READING-PLAN HELPER ─────
// `shared/ai-run.js` is the one line every AI action in the app renders under
// itself (which model, roughly how many tokens, what it should cost, and the
// door to Providers & keys); `renderSpent` is its after-the-run twin. The
// helper is an AI action like any other, so it takes the same line rather
// than a sentence of its own. `shared/confirm.js` is the gate for a run whose
// upper estimate is a cent or more, or whose price is not published
// (CONTRACT-v3.67.0 §1.4) — a cheaper run is gated by the unfolded line alone.
import { renderRunsOn, renderSpent, aiActionDisabledAttrs, wireAiRunDoors } from '../shared/ai-run.js';
import { confirmThen, closeConfirmIfOpen } from '../shared/confirm.js';

// THE FRESHNESS SCALE, imported rather than declared. `freshnessStep` used to
// live in this file, beside the first screen that needed it; it is now one
// half of the app-wide scale shared/freshness.css paints, so it lives in
// shared/age.js with the rest of the age vocabulary and the numbers are
// unchanged. `formatAge` deliberately stays a byte-identical COPY in this
// file rather than an import — this module registers a view and reaches for a
// DOM at import time, so shared/age.js (which must stay importable in plain
// Node) copies it in the other direction, and scripts/test-sidebar-status-
// rows.js pins the two bodies against each other. Importing a pure numeric
// function out of that DOM-free module has no such constraint.
// `freshnessTier` comes with it: the same scale under its app-wide NAMES, which
// is what shared/freshness.css paints on `.fresh-dot`. The work-stream table
// and the rail rows wear the DOT (round, 8px, the shared mark); the save strip
// and the handoff summary keep the `.mem-save-pip-s*` SQUARE, whose geometry is
// this view's own. One scale, two silhouettes — never two ladders.
// `formatDayAge`, `dayFreshnessTier` and `freshnessDotHtml` come with them for
// step ③: `lastIngestDate` is a `YYYY-MM-DD` heading with no time of day, so it
// is read on the CALENDAR-DAY ladder rather than the second-resolution one —
// two ladders would be two scales, one ladder read two ways is the design
// system's own arrangement (design-system-source.md §6).
import {
  freshnessStep, freshnessTier, formatDayAge, dayFreshnessTier, freshnessDotHtml,
} from '../shared/age.js';

// ── "ASK THIS DOMAIN", THE EXISTING WRAPPER RATHER THAN A SECOND ONE ─────
// `requestChatScope` + `navigate('chat')` is a producer/consumer pair with a
// documented no-slug hazard (app.js). views/domains.js has wrapped it since
// v3.55.0; that wrapper is LIFTED to shared/ rather than copied here, so the
// hazard stays guarded once and the two hosts cannot drift.
import { goToChatScoped } from '../shared/chat-scope.js';

// The paste-into-your-entry-file block. ONE text, shared with the Domains
// view — see that module's header for what was measured and why the wording
// is frozen. This screen offers it because this screen is where someone ends
// up when they are wondering why a project has no state: the answer is often
// that the agent's harness never activated the skill, and this is the fix.
import {
  composeAgentInstructions, composeAgentInstructionsFull, composeProjectSection,
  COPY_SUCCESS_TITLE, COPY_SUCCESS_LINES,
} from '../shared/agent-instructions.js';
// v3.67.2: the ONE "message that results from an action". A successful copy
// is a toast that goes away on its own; a REFUSED copy stays in flow, because
// it hands over the text to be selected by hand (see renderCopyOutcome).
import { showToast } from '../shared/toast.js';

// ── THE OWNERSHIP CHOOSER, SHARED WITH THE DOMAINS VIEW ──────────────────
//
// Where a project's canonical documents come from is asked in TWO places: on
// the "New project" form (views/domains.js) and here, on a project that has no
// manifest yet. The store sets that ownership ONCE and refuses a mismatch on
// every later write, so two copies of the question would be two descriptions
// of WHICH WRITER OWNS A FILE — and a project created with one answer and
// initialised with the other is a refusal the user cannot act on. Imported,
// never re-implemented: shared/foundations-init.js owns the markup, the state
// shape, the request body and the outcome words.
//
// The four store mirrors — the slug grammar, the seven role names, the
// per-document byte wall and the project budget — come from there for the same
// reason `BRIEF_MAX_BYTES` is a constant in this file rather than a literal at
// its call sites: they are numbers the SERVER enforces, and a copy that drifts
// either blocks a save the server would accept or offers one it refuses with a
// 400 the user cannot act on. scripts/test-next-foundations-editor.js pins
// every one of them against src/brain/working-state.js.
// ── THE DRAFTING REQUEST'S ONE SOURCE (P2-8) ─────────────────────────────
// Model-read instruction text, sha-pinned in shared/agent-instructions.js
// beside its three siblings, and IMPORTED here rather than typed: a second
// copy of model-read text is this repository's most reliably recurring defect,
// and scripts/test-agent-instructions.js §S9 scans this file for its sentences
// and fails on one. It is deliberately NOT part of
// `composeAgentInstructionsFull` — that output is pasted into CLAUDE.md, where
// "draft these now" would become a standing instruction to keep re-drafting.
import { composeDraftingAsk } from '../shared/agent-instructions.js';
// ── THE TWO DOORS (v3.68.0) ─────────────────────────────────────────────
// "Add from this computer" and "Add from GitHub", always both, leading to one
// checklist. The rules — what each door does for THIS project's ownership, and
// the sentence for a door that cannot work — live in the DOM-free module so a
// plain Node suite drives them; this view owns only state and wiring.
import {
  doorsFor, freshAddPanel, renderDoors, renderAddPanel, startLegendHtml,
  listUrl, buildAddCommit, readCommitResponse, outcomeToast, tickedPaths,
  commitBlockedReason, listBlockedReason, countLine, budgetWarning, commitWord,
  alreadyAdded,
} from '../shared/foundations-add.js';
// ── ONE PROJECT, MANY SOURCES (v3.69.0) ─────────────────────────────────
// Every per-document rule — what a row IS (written, copied, a folder mirror,
// a GitHub mirror), the word its freshness cell says, the sentence its delete
// confirm says, the summary's origin clause and the sources strip — lives in
// the DOM-free module, and is imported as ONE namespace so a lifted renderer
// needs ONE injected name in the suites that execute it. `ownership` is
// display-only from here on (CONTRACT v3.69.0 §1.6): no decision in this file
// branches on it, and scripts/test-foundations-sources-view.js counts.
import * as FSRC from '../shared/foundations-sources.js';
import {
  FOUNDATION_SLUG_RE, FOUNDATION_ROLES, MAX_FOUNDATION_BYTES, FOUNDATIONS_BUDGET_BYTES,
  renderRoleOptions, renderRefusedList,
  readPickedFile, slugForFilename, roleForBasename, titleFromText, formatBytes,
  // ── THE REMOTE MIRROR'S REFUSAL VOCABULARY (v3.65.0) ───────────────────
  // Nine store codes, nine sentences, every one naming the token's SOURCE
  // rather than the token — which is the store's own rule and the one a view
  // is in a position to break.
  remoteRefusalText,
  // The native folder picker (`POST /api/config/pick-path`, which mutates
  // nothing) — the "Add from this computer" door's "Choose folder…".
  pickFolder,
} from '../shared/foundations-init.js';
// ── "DELETE WORK-STREAM" (v3.75.0) ─────────────────────────────────────────
// The confirm card's words, the one typed-confirmation predicate and the
// outcome sentence. A DOM-free module so its suite imports the real builders
// (scripts/test-work-stream-delete.js); this file owns the state, the two
// requests and the listeners.
import {
  wsDeleteCardHtml, wsDeleteConfirmMatches, wsDeleteCanSubmit, wsDeleteBody, wsDeleteLabel, wsDeleteDrawerLabel,
  wsDeleteOutcomeText,
} from './ws-delete.js';
// v3.77.0 — step 5 "Setup": the words live in a DOM-free module (its suite
// imports the real builders); this view owns the state, the request and the
// listeners. See views/setup-step.js for the six-rules walk-through.
// v3.78.0: rebuilt — to-fix notes, "+ Add an agent app" through the shared listbox,
// the Handoffs table's parts, and a tool's evidence in the right-hand reader.
import {
  setupToolPickerCfg, customToolNameError,
  toolReaderContent, openInAgentContent, setupCheckIsStale, CUSTOM_TOOL_VALUE,
  // v3.79.0 (contract §C): a Repository file and a computer, in the reader.
  fileReaderContent, computerReaderContent,
  // phase 2 (Projects): the Agents tab draws these two fields and the matrix's facts.
  customField, simpleRepo, machineNamesOf, physicalOf, repoCheckedFiles, repoCandidatesOf, toolGuideSteps,
  // release 6.1: the harness drawer says what other computers' saves prove.
  otherComputersOf as otherComputersOfTool, hooksWord as hooksWordOf, effectiveFile as effectiveFileOf,
} from './setup-step.js';
// v4.17.0 (owner A26): one word for the machine — "this computer", never
// "this Mac" (the app runs on macOS, Windows and Linux).
const thisMachine = () => 'computer';
// v4.17.0 (owner A8, storyboard s01–s08): "pages show, Setup does" — every
// setup press on this page is ONE door into Setup (views/projects/doors.js),
// handed to `openSetupAt` by ONE document listener (door-wire.js).
import { needFix, classOfNeed, commitNeed, projectTarget, FIX_IN_SETUP, projectRowState, statusDoor, stateFix } from './projects/doors.js';
import { wireSetupDoors, openSetupAt } from './projects/door-wire.js';
import { projectMark, needClass, raisesProject } from '../shared/project-mark.js';
// v4.17.1 (UI2, C3/C5, pictures 07a/07b): Setup's ONE answer — the sidebar's word per project and the agents page.
import { setupLeftNow, onSetupOverview } from './setup/wire.js';
import { commitOf } from './setup/left.js';
import { projectMenu, onProjectChanged } from '../shared/project-actions.js';
import { agentsHereModel, agentsHerePage, AGENTS_HERE_TITLE } from './projects/agents-here.js';
import { routeOf } from '../shared/route.js';
import { travelHtml, wireTravel } from '../shared/travel.js';
// v4.2 — THE APP-WIDE PRO SWITCH (shared/pro.js, package P). Steps 4 and 5 ask
// `isPro()` at render and repaint on `onProChange`; the view never keeps its
// own copy of the mode. `moreInProLine` is the one quiet door to what Pro adds.
import { isPro, onProChange, setPro } from '../shared/pro.js';
// ── THE PROJECTS PAGE (phase 2, 2026-11-27) ─────────────────────────────────
// The page's words are decided in views/projects/model.js and drawn from the
// shared kit in views/projects/page.js; this view gathers its state into them.
import {
  TAB_ITEMS, RETIRED_TABS, renderProjectsPage as renderProjectsPageHtml, loadingPanel, nowPanel, agentsPanel,
  harnessDrawerBody, instructionsDrawerBody, noteDrawerBody, everySaveDrawerBody, saveDrawerBody, olderDrawerBody, diffFold, relayWidthFor, needsFixId,
  COPY_INSTRUCTIONS, stepDownPrimaries,
} from './projects/page.js';
import {
  statusSentence, newestScope, harnessRows, thisComputerNames, nowNotices, earlierNotes,
  connectChecklist, historyRows, filterHistory, connectionsSummary, connectionNotice,
  agentChecklist, NOT_TRAVEL_NOTICE, computerRows, START_WORDS, continuePrompt, nowCardRead, routeNoteNotices, journalNotes, repoNotice,
  harnessListRows, needsItems, noteSections, keptReadingNeeds, needOrderIds, harnessStates,
  harnessPicks, harnessState, harnessDoor, stepsTableModel, instructionFiles, updateInstructionsMessage, wrongPlaceMessage, instructionsCountLine, primaryByState, needTitle, noteCardModel, monogram, skillsFolders, harnessDrawerModel, needShortLine, needOpens, plainSteps, reasonWordOfItem,
} from './projects/model.js';
import {
  harnessGrid, computerNameMap, computerLabel, toolInUse, WORDS as COMPUTER_WORDS, friendlyGroupName,
  // v4.13.0 (N-10, N-11): the Handoffs tab's timeline, drawers and rows.
  handoffsTimeline, saveDrawerModel, olderHandoffsModel, olderLine, everySaveSum, savesOf, saveWho, fullDate,
  // The Setup release (§5.4): the optional "Update available" row.
  // v4.16.1: what the last save really lost (the red banner only for content).
  saveLoss, savedNotedLine,
} from './projects/model.js';
import { WHO_CAN_CONTINUE, LATEST_HANDOFF, EARLIER_WORK, EVERY_SAVE, AS_OF_BACKUP as AS_OF_BACKUP_WORD } from '../shared/words.js';
// v4.13.0 (N-14…N-17): What they read is ONE mounted tab (package P4). This
// view hands it the kit panel's slot and the shell's primitives; it owns its
// fetches, drawers, re-read and selection (views/projects/read-wire.js).
import { mountWhatTheyRead } from './projects/read-wire.js';
// v4.18.0 (contract §6/§7): THE TASKS TAB — while orchestration is on, the
// first tab (id `now`) reads "Tasks" and draws views/projects/tasks.js from
// GET …/tasks; tasks-wire.js owns that read, its re-reads and the Board's slide.
import { tasksModel, tasksSentence, taskDrawerParts, planDrawerBody, replyPrompt, mergedPrompt } from './projects/tasks.js';
import { panelModel, pastModel, noPastWords, filtered, filterWord, goalPrompt, mergedWhen, refName, roleWords } from './projects/panel.js';
import { panelTimeline, taskWay, tookWords } from './projects/timeline.js';
import { taskTrail } from './projects/handoff-view.js';
import { planReader, wholePlanBtn } from './projects/plan-view.js';
import { createTasksStore, createBoardFlip, createPlanHistory, planStops, stepsAround, wirePanel, drawFlow, openTaskPr } from './projects/tasks-wire.js';
import { createTeamPage, TEAM_DRAWERS } from './projects/team-wire.js';
// v4.13.0 fix round (audit F4): ONE snooze rule everywhere — a need snoozed on
// Home is grey here too (out of the ◆ counts, still said), by the same rule and item.
import * as SNOOZE_RULE from '../shared/needs-snooze-rule.js';
import { reasonId as snoozeReasonId, fmtBackDay } from './home/model.js';
import { pictureModel as rdPictureModel } from './projects/read-model.js';
import { drawerContent } from '../shared/drawer.js';
import { table as kitTable } from '../shared/table.js';
import { infoTip as kitInfoTip } from '../shared/button.js';
import { thisComputerLine, THIS_COMPUTER_PLACE, wireThisComputerLine } from '../shared/computer-name.js';
import { activeTab, wireTabs, wireSegmented } from '../shared/tabs.js';
import { wireRows, row as kitRowHtml } from '../shared/row.js';
import { wireTable, nextSort } from '../shared/table.js';
import { notice } from '../shared/notice.js';
import { statusChip, marker as kitMarker } from '../shared/status.js';
import { count as kitCount } from '../shared/labels.js';
// v4.11 (harness setup, owner D1 · D2 · D10): "Which do you use?" with search,
// the shared cached catalogue, and the cross-link to Your brain's chat door.
import { cachedCatalogue, loadCatalogue, prefetchCatalogue } from './harness-catalogue.js';
// v4.2.0 fix (e2e A, confusion 7): a computer is shown by its NAME, never its folder id.
import { machineDisplayName } from '../shared/machine-name.js';
// v3.99.2: plain-language errors. A failed request on this page becomes the
// plain sentence (a string in state, as before) with its technical detail
// remembered beside it, and every place that shows the sentence shows the
// "Technical detail (for support):" line under it (never behind a chevron).
// The Context page's reading rule for a failed request (`failText`: `message`
// before a bare code word in `error`) and its three small helpers live in
// shared/foundations-init.js, shared with the documents panels.
import { plainError, errorDetailHtml, userMessageFrom, renderErrorDetail } from '../shared/net.js';
import { writeClipboard, markCopied } from '../shared/copy.js';
import { failText, withDetailOf, supportOf, errorLines } from '../shared/foundations-init.js';

// ── THE TWO PICKERS ARE GONE, AND SO IS THE HANDOFF THEY NEEDED ──────────
//
// `renderScopeControls` built a scope listbox and a machine listbox, and a
// module-level `pendingListboxes` array carried each control's cfg from the
// render pass to the wiring pass. Both are deleted.
//
// WHY. The maintainer's verdict on the shipped screen was that work-streams
// were hard to FIND: a dropdown answers "which one am I looking at" and
// refuses to answer "what have I got, and which of them moved today" — you
// have to open it, read it, close it, and hold the list in your head. This screen
// shows the rows, on every system (v4.19.0: the menu-bar and tray widget no
// longer lists them; it says what needs you and who is working where).
//
// `renderWorkStreams` therefore renders a TABLE, one row per (scope, machine)
// pair, newest first, each row a button — no picker, no cfg, no menu.
//
// ── ONE ADOPTION IS BACK, AND IT IS A DIFFERENT QUESTION (v3.65.0) ────────
// Step ③'s "+ Add a wiki" IS a listbox, and it is the shape the component was
// built for: a short, closed set of names, one of which is chosen, with a
// real commit behind it. What was wrong about the two pickers this file
// deleted was that they hid a LIST the user needed to see; this one adds to a
// list that is already on screen as rows. scripts/test-next-listbox.js counts
// this view's adoptions and expects exactly ONE.
//
// The `<summary>` hazard this file's header records is unaffected: the table
// is a SIBLING of every <details> on the page, exactly as the pickers were.

// The standing brief's wall. src/routes/memory.js refuses a longer document
// with 400 `brief_too_large`, so the editor shows the limit rather than
// letting someone write past it and lose the write. Read as BYTES because that
// is what the route measures — a brief full of em-dashes and arrows runs out
// sooner than its character count suggests, and a counter that said otherwise
// would be wrong in the direction that costs the user their text.
const BRIEF_MAX_BYTES = 32768;

// ── THE SESSION BUDGET, MIRRORED (v3.62.0) ───────────────────────────────
//
// The store's `CONTEXT_MAX_BYTES_DEFAULT`: how many bytes of document BODIES a
// single `get_project_context` hands an agent. It is NOT
// `FOUNDATIONS_BUDGET_BYTES` (200 KB), which is about what a project may
// STORE — two budgets, two questions, and conflating them warns about the
// wrong set. Only ever a FALLBACK: `foundationsFacts` prefers the server's own
// `readFirstBudgetBytes` wherever it sent one, for the same reason `bytes`
// prefers `totalBytes`. Mirrored rather than imported because
// `shared/foundations-init.js` mirrors only the project budget, and a view may
// not add an export to a module two views share.
const READ_FIRST_BUDGET_BYTES = 120 * 1024;

// ── THE READING BUDGET'S SEVEN PRESETS — THE ROUTE'S LIST (v3.70.0) ──────
//
// v3.67.0 kept a byte-for-byte COPY of the store's ladder here, and v3.70.0
// proved what a copy costs: the store grew to seven presets and this list
// stayed at five. The ids, bytes and tokens now arrive with the measurement
// (`GET …/session-start` → `presets[]`, one what-if per preset, derived from
// the store's `READING_BUDGET_PRESETS` by the route), so there is no second
// description of the ladder left in this file to drift.
//
// What stays here is only the WORDS — the name and the one-line meaning a
// person decides with — keyed by the store's id. An id the route sends that
// this table does not know still renders, under its own id, so a future
// eighth preset appears without a view change.
const READING_BUDGET_WORDS = {
  'index-only': { label: 'Nothing read at the start',
    hint: 'The list only. Agents open documents by name when a task needs one.' },
  lean: { label: 'Lean', hint: 'One or two short documents: conventions, a decision log.' },
  standard: { label: 'Standard', recommended: true, hint: 'A handful of core documents.' },
  deep: { label: 'Deep', hint: 'A design an agent must hold in mind.' },
  large: { label: 'Large', hint: 'A big project, on a 1M-token window.' },
  'extra-large': { label: 'Extra large', hint: 'A whole design set. 1M-token windows only.' },
  max: { label: 'Max',
    hint: 'The ceiling. Almost never right; a few 1M-window projects need it.' },
};

// ── THE THREE START STATES (v3.67.0) ─────────────────────────────────────
// One alphabet, the store's `FOUNDATION_START_STATES`, with the option hints
// verbatim from CONTRACT §5.1. The hint is the listbox's secondary line, so
// the model — at start, on demand, or not offered — is taught in the control
// that sets it rather than in a paragraph above it.
const START_STATES = [
  // Phase 2: the on-screen words are Always read / When needed / Hidden
  // (D4 vocabulary); the stored values are unchanged.
  { value: 'read-first', label: 'Always read',
    hint: 'Handed to the agent harness every time it starts.' },
  { value: 'on-request', label: 'When needed',
    hint: 'Listed; the agent opens it by name when the task needs it.' },
  { value: 'not-at-start', label: 'Hidden',
    hint: 'Kept and mirrored, but not listed at the start. Name it in the brief if an agent '
      + 'should find it.' },
];

// ── THE CONTEXT WINDOW AND THE HARNESS ESTIMATE (v3.70.0) ───────────────
// Both are PER COMPUTER now, in the app's settings file (GET/PUT
// /api/config/context-window), so every browser and the menu bar widget agree.
// v3.67.0 kept the window per BROWSER under this key; it is read ONCE, to
// carry an old choice across (`migrateLegacyWindow`), then removed and never
// read again. `CONTEXT_WINDOWS` is that old key's alphabet, kept only to read it.
const CONTEXT_WINDOW_KEY = 'curator-context-window-v1';
const CONTEXT_WINDOWS = { '200k': 200000, '1m': 1000000 };
// v4.13.0: the window and the agent harness's share are set in What they
// read's "Change window or budget…" drawer (views/projects/read-model.js).

// ── THE HONESTY METER'S WINDOW, AND THE LIST UNDER IT (v3.63.0) ──────────
//
// The one question the memory layer exists for is "did this session start with
// the bootstrap, and did it save before it stopped?", and it is asked PER
// PROJECT — which is why the reading lives inside step ② rather than beside
// the tool map on the MCP bridge page. That page is per TOOL and app-wide;
// this one is about this project.
//
// THIRTY DAYS, NOT SEVEN, and the divergence is deliberate. `mcp-usage.js`'s
// own `RECENT_WINDOW_MS` is seven days and the design record proposed seven
// here too; the route takes `since` from the CALLER precisely so the window is
// the reader's decision rather than the log's. Seven days on a project someone
// picks up on alternate weekends reads "no agent session" about a project that
// is being worked on, and a meter whose whole subject is honesty must not say
// that. The phrase on screen is DERIVED from this constant (see
// `renderCaptureMeter`), so the number and the words cannot drift apart.
const CAPTURE_WINDOW_DAYS = 30;
// How many session rows the fold ASKS the route for. The route caps and
// answers `sessionsTruncated` / `sessionsShown`; the disclosure under the table
// is that answer, never this number — a view that printed its own request back
// as a measurement would be reporting a CAP as a reading, which is the defect
// `distinctScopeCount` is counted before the index slice to avoid.
const CAPTURE_SESSION_LIMIT = 20;
// ── v3.72.1: HOW OLD A CACHED READING MAY BE BEFORE THE POLL RE-ASKS ─────
// The AGENT SESSIONS count and step ③'s page counts were cached for the whole
// life of the page (truth audit F2/F5): an agent session, an ingest or a
// compile elsewhere never reached this screen until a reload. They are now
// stale-while-revalidate: a cached reading paints at once, and it is re-asked
// on a project (re)select and — once it is this old — on the poll and on
// wake. Both reads are cheap (one local JSONL scan; one dirent walk), and a
// minute is short beside the poll's own 20 s–5 min cadence.
const READING_REVALIDATE_MS = 60000;
// On a project (re)select the wiki count is re-asked once it is this old, so
// flicking between two projects of ONE domain still costs no second request
// (v3.62.0's rule), while coming back to Context after an ingest does.
const KNOWLEDGE_SELECT_MAX_AGE_MS = 10000;

// Journal page sizes. The store clamps journalLimit to [1, 50] itself
// (MAX_JOURNAL_ENTRIES); these are just the two steps this view offers, and
// the store stays the authority on the ceiling.
const JOURNAL_PAGE = 10;
const JOURNAL_MORE = 50;

// ── THE WORK-STREAMS TABLE SHOWS THE LATEST FIVE ─────────────────────────
//
// v3.55.0 put every (scope, machine) pair on screen, which was right against
// the two pickers it replaced and wrong at the size a real project reaches: a
// project that has run for a month across two machines is twenty rows, and the
// table then owns the page the same way the journal did before it was folded.
// Five is enough
// to answer the question the table exists for — "which of these moved today?".
//
// THE FOOTER IS THE LIST'S OWN ROW, the shape views/domains.js settled for
// "Show 150 more": a <button> that IS a row, OUTSIDE the scroll container so it
// cannot sit below the fold of the thing it extends. Pressing it APPENDS the
// next window rather than re-rendering, so the rows already read do not move.
//
// THE STEP IS "ALL THE REST", NOT ANOTHER FIVE, up to a point. A project with
// seven work-streams has two hidden, and asking someone to press twice for two
// rows is the friction, not the rows. Past WS_STEP_ALL_MAX the same press would
// paint a wall, so it becomes WS_STEP — the same judgement domains.js makes
// with a fixed 150 over a list that runs to thousands, at the scale this one
// actually reaches.
const WS_WINDOW = 5;
const WS_STEP_ALL_MAX = 20;
const WS_STEP = 10;

// ── Revalidation ─────────────────────────────────────────────────────────
//
// THIS SCREEN IS A WINDOW ONTO DATA ANOTHER PROCESS WRITES, and that makes a
// one-shot fetch on entry wrong here in a way it is not in Domains or Sync,
// where the browser is the only writer. The whole premise of the feature is
// that agents write this through the MCP while you watch.
//
// Measured, with the view open on a project: a save that added a second
// scope left the sidebar reading `1 scope · 12 hr ago` while the scope
// picker beside it listed TWO. Not a counting bug — GET /api/memory already
// answered `scopeCount: 2` — purely that nothing re-asked. Two panes
// disagreeing on screen reads as a broken app rather than as stale data.
//
// Three triggers, cheapest first:
//   · selecting a project — the detail fetch already happens then, so the
//     index is one request away and the two panes land together;
//   · the window regaining focus / the tab becoming visible — the exact
//     moment someone comes back from the agent that just wrote, and free
//     while they are away;
//   · a self-scheduling poll, for the case neither of those fires (the app
//     visible and focused on a second monitor while an agent runs).
//
// THE POLL IS ADAPTIVE BECAUSE THE ROUTE IS NOT FREE. `listWorkingScopes`
// stats every (scope, machine) pair and reads a 16 KB journal tail per pair,
// for every domain, up to MAX_PROJECTS = 200 (see src/routes/memory.js,
// which says so about itself). Measured at 2.2-3.6 ms over 3 domains with 2
// pairs — trivial — but that cost scales with domains x pairs, and a number
// picked against a 3-domain machine is a busy poll on a 200-domain one. So
// the interval is DERIVED from how long the last refresh actually took: at
// least POLL_BASE_MS, never more than 1/POLL_DUTY of the wall clock, capped
// at POLL_MAX_MS. A big install throttles itself without anyone tuning it.
//
// It is a setTimeout CHAIN, not setInterval: a slow refresh must delay the
// next one, not stack up behind it.
const POLL_BASE_MS = 20000;
const POLL_DUTY = 20;              // spend at most 1/20th of the wall clock refreshing
const POLL_MAX_MS = 300000;

// ── THE AGE CLOCK IS NOT THE POLL ────────────────────────────────────────
//
// The freshness reading on the handoff is an age, and an age moves. The poll above is a NETWORK cost and is throttled accordingly; the
// age clock is arithmetic over a timestamp already in hand, so it costs one
// Date.parse per painted reading per second and asks the server nothing.
//
// It writes `textContent` on the elements carrying `data-mem-age-at` and it
// MUST NOT call render(): a render replaces both panes by innerHTML, which
// closes the ⓘ panel, churns focus and shuts any picker the user has open.
// settings.js shipped a 1s render tick and v3.53.1 records it as a defect.
// The PIP's class is deliberately not re-derived here either — it is cut on
// formatAge's own unit bands, which is exactly when screenSignature changes
// and the pane repaints anyway, so mark and word still move together.
const AGE_TICK_MS = 1000;

function freshState() {
  return {
    loading: true,
    // v4.17.1 (UI2, 07a/07b): the computer-level page "Agent harnesses" is on screen instead of a project.
    agentsHere: false,
    projects: [],          // GET /api/memory -> projects[]
    indexError: null,
    // ── THE INSTALL'S DOMAINS, IN listDomains() ORDER (v3.65.0) ──────────
    // `null` until `GET /api/domains` answers, and `null` forever if it
    // refuses. TWO readers, which is why it is fetched at all rather than
    // derived: the rail's identity colours need the domain's place in THIS
    // list (the same list the Domains page paints from, so one domain is one
    // colour everywhere), and step ③'s picker needs the set of domains a
    // project may draw on. `readonly` is kept beside it because a `shared-*`
    // mirror is an allowed knowledge domain and a refused ingest target, and
    // conflating the two is how a picker comes to hide a legitimate choice.
    domainList: null,
    // `{slug: slot}` from GET /api/domains (v3.76.0) — what every identity dot
    // on this screen is painted from. Null until it answers: no dot, never a
    // guessed colour.
    domainIdentity: null,
    domainListReadonly: [],
    // TRUE only once a read has been ATTEMPTED and refused. `domainList`
    // stays null in both cases — "not asked yet" and "asked and refused" —
    // and step ③'s picker says something different about each, because
    // "reading…" over a permanent refusal is a spinner that never stops.
    domainListRefused: false,
    // HOW MANY DOMAINS THE SERVER LOOKED AT. `null` until the first answer,
    // and `null` from a server too old to say — which is why the empty state
    // reads it as three values and not as a number. An empty `projects` means
    // "no domains" or "domains, none with agent memory", and those are two
    // different first screens; see renderNoProjects.
    domainsScanned: null,

    // WHICH PROJECT, IN WHICH DOMAIN. Two fields, not one composite string:
    // every request needs them separately, and a composite would have to be
    // split at each of the four call sites — four places for a parse to
    // disagree. `activeKey()` builds the comparable form where a comparison
    // is what is wanted (the post-await "is this still the selection?"
    // guards), and it is derived, never stored.
    activeDomain: null,
    activeProject: null,
    // The last "Copy agent instructions" outcome, or null:
    //   { domain, project, ok, text }
    // STAMPED with its pair for the same reason briefEdit is: this view
    // switches project without unmounting, and an unstamped confirmation
    // would sit under the next project's header claiming its block had been
    // copied. Cleared whenever the selection changes.
    copied: null,
    // The last "Refresh from repo" attempt, or null:
    //   { domain, project, busy, error, result: {refreshed, added, unchanged, missing} }
    // STAMPED with its pair for the same reason `copied` and `briefEdit` are:
    // this view switches project without unmounting, and an unstamped outcome
    // would sit under the next project's header claiming its documents had been
    // re-copied. Cleared implicitly — the stamp comparison in renderFoundations
    // is what withholds it — so a switch back to the project that was actually
    // refreshed still shows its own result.
    fnd: null,
    // (v3.69.0: `fndInit` is gone. It held the v3.61.0 ownership chooser's
    // state and, after v3.68.0, only a refresh's `refused[]` — which now rides
    // on the refresh's own outcome, `fnd.result.refused`.)
    // ── THE ROW DELETE, WHILE IT IS BEING ASKED (v3.61.1; v3.69.0 every row) ─
    //   { domain, project, slug, busy, error }
    fndStop: null,
    // ── THE FOUNDATION EDITOR, or null when nothing is being edited ──────
    //   { domain, project, slug, isNew, loading, loaded, text, title, role,
    //     busy, error, preview, confirmDiscard, confirmShrink, confirmDelete,
    //     deleting, importError, notes, budgetExceeded }
    //
    // ONE DOCUMENT AT A TIME, and it REPLACES the table inside the fold while
    // it is open — the standing brief's own precedent one block up. Two
    // editors on one screen would each carry a Save, and the block's taxonomy
    // allows one primary per card.
    //
    // `loaded` is the RAW document the editor opened on and never moves after
    // that: it is what "is this dirty?" and the shrink confirm are measured
    // against, and re-reading it would make both answers depend on whether a
    // poll happened to land mid-edit. It is the verbatim bytes (`?raw=1`),
    // never the defanged read the reader shows — see `loadFoundationDraft`.
    fndEdit: null,
    // ── THE FOUNDATIONS FOLD'S FORCED-OPEN STATE, TRANSIENT (v3.64.1) ────
    //
    // Opening an editor inside a collapsed section is a press that visibly
    // does nothing (v3.58.0's finding on the brief), so four handlers force
    // the documents fold open. Through v3.64.0 they did it by writing
    // `state.openFolds.foundations = true` AND PERSISTING it, which produced
    // the defect the maintainer reported the day v3.64.0 shipped: the fold
    // reopening itself however often he closed it. Reproduced in a browser
    // against the real store — press Edit, close the fold (the toggle
    // listener writes `false` and persists it), then cause any render, and
    // `renderFoundations`'s `editing || adding ||` disjunction re-forced
    // `open`; the SAME toggle listener then recorded the forced state as
    // `true`, so the user's close was overwritten by the very thing that had
    // ignored it, and every later paint reopened the fold.
    //
    // The force is a TRANSIENT and lives here. It is not a FOLD_KEYS name, so
    // it can never be serialised: an Edit press no longer leaves a mark on
    // `curator-memory-folds-v1`, and only a real toggle writes that. An
    // explicit close CLEARS it, which is what makes the close final while an
    // editor is still up. freshState drops it, so the next visit to this view
    // honours the remembered preference and nothing else.
    //
    // WHY IT IS NOT CLEARED THE MOMENT THE EDITOR CLOSES, which is the other
    // reading of the design note: a document saved from the editor would then
    // vanish behind a chevron on the frame the save landed. The close is
    // final the instant the user asks for it, and on every later visit; it is
    // not made final by an act the user did not perform.
    fndForceOpen: false,
    // ── "DELETE WORK-STREAM", WHILE IT IS BEING ASKED (v3.75.0) ──────────
    //   { domain, project, scope, preview, loading, loadError, confirmText,
    //     busy, error }
    // STAMPED with its pair like every other in-flight question here: the
    // card renders only while (domain, project) is the one on screen.
    wsDelete: null,
    // ── ITS OUTCOME, IN THE HANDOFFS FOLD WHERE THE CARD STOOD ────────────
    //   { domain, project, text }
    // An outcome, so never behind a chevron and never on a timer: it names
    // the trash folder, which a toast would take away before it was copied.
    wsDeleteOutcome: null,
    // The standing-brief editor, or null when nothing is being edited.
    //   { domain, project, loaded, text, busy, error, preview, confirmDiscard }
    // `loaded` is the document the editor OPENED on and never changes; `text`
    // is the draft. The pair is what makes "is this dirty?" answerable without
    // re-reading the server, which is what Escape has to know.
    // Stamped with its own (domain, project) so a reply that lands after the
    // user has moved on cannot be applied to a different project's brief —
    // the same stamp discipline the rest of this view uses for scopes.
    briefEdit: null,
    // The UNSCOPED read for activeProject: brief + the full scope index.
    // Cached across scope switches so changing scope costs one request.
    projectRead: null,
    // The SCOPED read: current.md + journal for (scope, machine).
    detail: null,
    detailError: null,
    detailLoading: false,

    scope: null,
    machine: null,
    journalLimit: JOURNAL_PAGE,

    // HOW MANY WORK-STREAM ROWS ARE PAINTED. The single source of truth for
    // the table, the footer's label and the "showing N of M" clause, so a full
    // render after a "Show more" paints exactly what the append left on screen.
    // Reset to WS_WINDOW on every project change (selectProject) — a window
    // opened on one project is not a statement about the next one.
    wsWindow: WS_WINDOW,

    // WHICH DISCLOSURES THE USER HAS OPENED, by stable key.
    //
    // Every render re-emits the whole main pane, so a <details> written
    // without `open` comes back CLOSED — and loadScope() re-renders. Measured:
    // clicking "Show more" fetched all 15 entries, put them in the DOM, and
    // shut the journal on top of them, so the button read as doing nothing.
    // The same mechanism closed any fold the user had opened on every scope
    // or machine change.
    //
    // A key is written here only when the user actually toggles one, so
    // `undefined` still means "no opinion" and the fold keeps its default,
    // which for both of them is CLOSED.
    //
    // TWO KEYS SINCE v3.58.0: `journal` (history, and the section that first
    // made this page long) and `brief` (a page or more of the document that
    // changes least — 65% of the measured page height on this repo's own
    // project). The HANDOFF fold is still gone with the block it led: that
    // document opens in the shell's reader, which has its own open state and
    // its own Escape.
    //
    // SEEDED FROM localStorage, not from `{}`: a fold you opened has to still
    // be open when you come back from the Wiki. The default when storage is
    // empty, unreadable or hand-mangled is `{}` — closed — and it is NEVER
    // derived from loading state, which is the v3.54.0 defect (a transient
    // render made the brief the only content on the page, Chrome queued a
    // `toggle` for the <details> it had just parsed `open`, and the transient
    // became permanent).
    openFolds: readRememberedFolds(),

    // ── Revalidation bookkeeping (see the Revalidation block above) ──────
    //
    // When the read that produced what is CURRENTLY on screen was issued, in
    // ms. Deliberately the START of that read, not its completion: a write
    // landing mid-fetch may or may not be reflected, and the fail-safe
    // direction is to offer a reload that was not strictly needed rather
    // than to leave a stale document on screen claiming to be current.
    // 0 means "nothing read yet", never "read at the epoch".
    detailFetchedAt: 0,
    // When the SCOPE LIST currently in the picker was fetched, in ms. Kept
    // separate from detailFetchedAt on purpose: they answer two different
    // questions and are healed two different ways.
    //
    //   · detailFetchedAt is about the DOCUMENT, which is never swapped
    //     under a reader — a newer write is OFFERED as a Reload and stays
    //     offered until the user takes it, so that mark deliberately does
    //     not move on its own.
    //   · scopesFetchedAt is about the PICKER, which is a list of what
    //     EXISTS. A scope that exists and is missing from it is simply a
    //     wrong answer, and there is nothing to interrupt by correcting it.
    //
    // Sharing one mark would force a choice between never healing the picker
    // (the defect) and re-fetching on every poll for as long as the Reload
    // notice is up (the notice does not dismiss itself). Two marks cost one
    // number and make each behaviour say what it means.
    scopesFetchedAt: 0,
    // An index refresh saw a write NEWER than that read. Rendered as an
    // offer to reload, never as an automatic replacement — see
    // renderStaleNotice for why the document is not swapped underneath a
    // reader.
    staleWrite: false,
    refreshing: false,
    // How long the last index refresh took, in ms. Feeds nextPollDelay.
    lastRefreshMs: 0,
    // WHETHER THE AGE CLOCK IS RUNNING, so the reading can say "updates live"
    // only when it genuinely does. onEnter sets it after arming the interval;
    // an engine with no setInterval (or a test rig that injects none) leaves it
    // false and the provenance simply omits the clause. A reading that claims
    // to be live and is frozen is worse than a reading that never claimed it.
    ageTickerArmed: false,

    // ── STEP ③'s ONE READING, AND THE DOMAIN IT BELONGS TO (v3.62.0) ────
    //
    // `GET /api/domains/:domain/stats` — one request, no LLM, and no read of
    // any page's CONTENT: a CLAUDE.md read, a dirent-only recursive walk of
    // `wiki/`, a readdir of `conversations/` and a `stat` of `log.md` that
    // becomes a read only when it changed (src/brain/files.js). Every other
    // surface that could answer this was ruled out by cost and the reasons are
    // at `loadKnowledge`.
    //
    // ── A MAP, KEYED BY DOMAIN (v3.65.0, P10) ──────────────────────────
    // A project draws on N wikis now, so N answers arrive on N clocks and a
    // single `{domain, data, error}` slot could only ever describe the last
    // one to land. Each entry is `{data, error, gone}`; `gone` is the 404
    // arm, which is a DIFFERENT fact from a read that failed — the store
    // keeps a slug whose domain this install does not have, and the row says
    // so rather than reporting a failure.
    //
    // An ABSENT entry means nothing has been asked for yet, which is neither
    // loading nor an error and must not be rendered as either.
    knowledge: new Map(),
    // The write step ③ makes, and its refusal. Both null/false until somebody
    // adds or removes a wiki.
    knowledgeSaving: false,
    knowledgeSaveError: null,

    // ── THE HONESTY METER'S ONE READ (v3.63.0) ─────────────────────────
    //
    // `GET /api/memory/:domain/:project/capture` — an aggregation over the
    // local, content-free MCP usage log. STAMPED WITH ITS PAIR, not just its
    // domain like `knowledge` above: this reading is about ONE PROJECT, and a
    // payload for the project the user has just left would paint another
    // project's sessions under this one's heading — the exact false-reading
    // class the strip the memory layer exists for was built to avoid.
    // `null` means nothing has been asked for yet, which is neither loading
    // nor an error and must not be rendered as either.
    capture: null,

    // ── v3.67.0: step ④ and the reading-plan helper ─────────────────────
    // `sessionStart` is GET …/session-start for ONE project, stamped with the
    // project read it was measured against (`sig`), fetched after the paint
    // and never on a switch's critical path. `plan` is the helper's panel and
    // its proposal — held here only, never persisted: leaving the view drops
    // it, which is the contract's rule. `sessionPreview` is the `if applied`
    // measurement of that proposal.
    sessionStart: null,
    sessionPreview: null,
    // v3.77.0 — step 5 "Setup": GET /api/setup/projects/:domain/:project for
    // ONE project, `{domain, project, data, error, loading}`. Asked for after
    // the paint, on project open and on "Check again" — never polled.
    setup: null,
    setupEditRepo: false,
    setupRepoDraft: null,
    setupRepoError: null,
    // v3.78.0: the repository fold opened by a note's "Choose a folder" (a
    // transient, never written to the remembered folds), the native picker
    // withheld with its reason, and the "Custom tool…" name field.
    setupRepoForceOpen: false,
    setupPickUnavailable: null,
    setupAdding: false,
    setupCustomOpen: false,
    setupCustomDraft: '',
    setupCustomError: null,
    plan: null,
    budgetSaving: false,
    budgetError: null,
    startSaving: null,
    startError: null,
    // v3.70.0: this computer's window and harness (GET /api/config/
    // context-window), the inline editor for a custom window / exact harness,
    // a write in flight, a refusal (persistent), and the budget being
    // previewed from the picker.
    ctxSettings: null,
    ctxEdit: null,
    ctxSaving: false,
    ctxError: null,
    budgetPreview: null,
    // v3.70.1: the "Documents at start" planner — a DRAFT of start states for
    // the project on screen (`{domain, project, draft: {slug: state},
    // applying, errors}`), never persisted, and its measured preview.
    planner: null,
    plannerPreview: null,

    // ── THE PROJECTS PAGE (phase 2) ──────────────────────────────────────
    // Which tab is drawn (null = read the remembered one at first paint), the
    // Starting kit's open section, the Agents table's grouping, filter and
    // sort, the History filters and sort, the newest pair's read (the Now
    // card keeps it while an earlier note is open in the reader), and the
    // connect flow's state (`{step, tool, status, plan, results, busy, error}`).
    tab: null,
    projectFilter: '',
    kitOpen: null,
    // Agents setup (decision 4): All computers / This Mac ("Per harness" retired).
    agentsView: 'all',
    agentsFilter: '',
    agentsSort: null,
    historyQ: '',
    historyHarness: '',
    historySort: null,
    nowDetail: null,
    nowWant: null,
    nowFetching: null,
    nowFailed: null,
    connect: null,
  };
}

let state = freshState();

/**
 * The control that should hold focus after the next render, by id.
 *
 * setMain/setSidebar replace innerHTML, so the focused node does not survive
 * a re-render and focus drops to <body> — the next Tab then restarts from the
 * rail. Restored BY ID rather than by node, the same way views/onboarding.js
 * does it (v3.8.0), because the node itself is gone.
 *
 * It persists across renders on purpose. A scope or machine change renders
 * TWICE — once into the loading state, once with the result — and the machine
 * picker is absent from the first of those (state.detail is dropped before
 * the fetch, deliberately, so the old machine list cannot be shown under the
 * new scope). Clearing on the first miss would strand focus exactly in the
 * case this exists for.
 *
 * It is bounded so a stale id can never steal focus later: only an id in
 * FOCUSABLE_IDS is ever captured, and a miss is given up on as soon as no
 * further render is coming (detailLoading false).
 */
let pendingFocusId = null;

const FOCUSABLE_IDS = [
  'mem-journal-more',
  // THE WORK-STREAM DELETE CARD (v3.75.0). A poll repaints the pane while the
  // owner types the scope's name, so the field, and both buttons, come back.
  'mem-ws-del-input', 'mem-ws-del-go', 'mem-ws-del-no', 'mem-ws-del-dismiss',
  // THE WORK-STREAM TABLE'S SELECTED ROW. Only one row carries an id — the one
  // that is open — because ids must be unique and a scope slug is not a safe
  // id fragment. Clicking a row therefore records this id EXPLICITLY in wire()
  // rather than through captureFocus: at the moment of the click the pressed
  // button has no id at all, and a moment later it is the selected row.
  'mem-ws-active',
  // THE TABLE'S FOOTER. Like "Show more" on the journal it can REMOVE itself
  // (the last press exhausts the list), so it needs the fallback below.
  'mem-ws-more',
  // BOTH FOLD SUMMARIES. A <summary> is focusable and a render replaces the
  // pane it sits in, so without these a keyboard user who has just toggled one
  // is dropped to <body>. `mem-fold-brief` joined when the brief became a fold
  // again in v3.58.0.
  // `mem-fold-foundations` joined in v3.59.0 with tier 0's own fold. The rows
  // INSIDE it deliberately do not: each carries a stable id derived from its
  // slug, and a row press causes no render at all, so there is nothing for the
  // capture/restore pass to do — see fndRowHtml.
  // `mem-fold-streams` joined in v3.62.0 with the work-stream table's own fold.
  'mem-fold-journal', 'mem-fold-brief', 'mem-fold-foundations', 'mem-fold-streams',
  // `mem-fold-capture` joined in v3.63.0 with the honesty meter's session
  // list, for the same reason as its four siblings: a <summary> is focusable,
  // and this screen re-renders on a poll.
  'mem-fold-capture',
  // THE METER'S OWN ⓘ. A real <button> emitted by `renderInfoMark`, and the
  // panel it opens carries the limits of the reading — what a session is, that
  // a client label is self-reported, and what the log cannot see. Without this
  // entry a keyboard user reading that panel is dropped to <body> on the next
  // poll, which is the case the strip's own mark is here for.
  // The capture reading's ⓘ button left this list with the mark in v3.65.1 —
  // what a session IS is step ②'s explanation now, and mem-layers-info-btn two
  // lines down is the page's other mark. A stale id here would be a focus
  // target that resolves to nothing, which is why it is deleted rather than
  // left "harmlessly" behind.
  // ── THE STRIP'S ⓘ AND STEP ③'s TWO DOORS (v3.62.0) ───────────────────
  // The mark explains every age on the page and is a real <button>; a render
  // replaces the pane it sits in, so without it a keyboard user reading the
  // panel is dropped to <body> on the next poll — the same reason the two
  // header marks below are here. The two doors LEAVE the view, which is a
  // render of its own; neither removes itself, so neither needs a fallback.
  'mem-layers-info-btn', 'mem-k-domains', 'mem-k-chat',
  // The sidebar's pointer to the one create path. It causes a view change.
  'mem-new-project',
  // "Refresh from repo". It survives its own click (it is disabled while the
  // copy runs and comes back enabled), so it needs no fallback below — but it
  // DOES need to be captured, because the click causes two renders.
  // v3.69.0: the sources strip's "Refresh all" (per-group Refresh buttons
  // carry no id — a group id is not a stable page id across projects).
  'mem-fnd-refresh-all',
  // ── TIER 0'S OWN EDITOR (v3.61.0) ─────────────────────────────────────
  // Every control here that REMOVES itself on click also has an entry in
  // FOCUS_FALLBACK below; the ones that survive their own click are captured
  // only because the click causes a render that would otherwise drop focus to
  // <body>. `mem-fnd-add` and `mem-fnd-addrepo` open something in their own
  // place; the three confirm strips replace themselves with an outcome.
  'mem-fnd-add',
  // ── THE TWO DOORS AND THEIR PANEL (v3.68.0) ────────────────────────────
  // Each door survives its own click (it opens the panel beneath it); the
  // panel's fields must keep focus through the render the token facts and a
  // list cause; `fadd-go`, `fadd-cancel` and the templates control remove
  // themselves and fall back below.
  'mem-fnd-door-local', 'mem-fnd-door-github',
  'fadd-root', 'fadd-remote', 'fadd-ref', 'fadd-path', 'fadd-pick', 'fadd-list',
  'fadd-all', 'fadd-go', 'fadd-cancel', 'mem-fnd-templates',
  'mem-fnd-slug', 'mem-fnd-title', 'mem-fnd-text',
  'mem-fnd-save', 'mem-fnd-cancel', 'mem-fnd-preview',
  'mem-fnd-discard', 'mem-fnd-keep',
  'mem-fnd-delete', 'mem-fnd-delete-go', 'mem-fnd-delete-no',
  'mem-fnd-shrink-go', 'mem-fnd-shrink-no',
  // v3.69.0: the row delete strip's two controls — both remove the strip.
  'mem-fnd-stop-go', 'mem-fnd-stop-no',
  // ── WP-V2's NEW CONTROLS ──────────────────────────────────────────────
  // `mem-fnd-file-btn` and `mem-fnd-init-files-btn` are the real <button>s
  // that click a `hidden` file input (P1-7): the input itself is out of the
  // tab order, so the BUTTON is what focus can be on when the file dialog
  // returns and a render repaints the pane.
  'mem-fnd-file-btn',
  // The drafting ask and the Domains pointer. Neither removes itself, but each
  // causes a render (a copy outcome; a view change), and a render replaces the
  // pane they sit in.
  'mem-fnd-ask', 'mem-fnd-to-domains',
  // The ⓘ beside the drafting ask, for the reason the two header marks below
  // are here: a keyboard user reading the panel is dropped to <body> on the
  // next poll without it.
  'mem-fnd-ask-info-btn',
  // BOTH ⓘ MARKS. They are real <button>s emitted by renderViewHeader, and a
  // render replaces the pane they sit in — so without these two entries a
  // keyboard user reading either panel is dropped to <body> on the next poll.
  // The ids are the component's own derivation from the title (and, for the
  // rail, from the variant): see renderViewHeader's panelId block.
  // ── DERIVED FROM THE TITLE, SO THEY MOVED WITH IT (v3.62.0, A4) ──────
  // renderViewHeader builds the panel id as
  // `'tx-vh-info-' + slugForId(title) + (sidebar ? '-sidebar' : '')`, so the
  // rename Agent memory → Project context RE-DERIVES both ids. They are
  // changed in the SAME commit as the two titles deliberately: a title
  // landing without them kills keyboard focus restoration for both marks, and
  // the failure is invisible and permanent — nothing throws, nothing paints
  // differently, a keyboard user is simply dropped to <body> on the next poll.
  'tx-vh-info-project-context-btn', 'tx-vh-info-project-context-sidebar-btn',
  // Both revalidation controls. `mem-reload` is the one that matters: it
  // REMOVES itself on success (the notice it lives in is gone once the
  // reload lands), so it needs the same fallback treatment as "Show more".
  'mem-refresh', 'mem-reload',
  // The brief editor. `mem-brief-edit` REMOVES itself when clicked (the editor
  // replaces it — see renderBrief on why it is withheld while one is open), so
  // it needs the same fallback treatment as "Show more" below; the textarea is
  // where the user actually is.
  'mem-brief-edit', 'mem-brief-text', 'mem-brief-save', 'mem-brief-cancel',
  // Preview swaps the textarea for rendered markdown and back, so whichever of
  // the two is on screen the toggle itself stays put — it is the one control
  // in the editor that survives its own click, and it must not lose focus on
  // the render it causes.
  'mem-brief-preview',
  // The unsaved-draft bar. Both REMOVE themselves — Discard closes the editor,
  // Keep editing dismisses the bar — so both fall back below.
  'mem-brief-discard', 'mem-brief-keep',
];

// Where focus goes when the exact control did not come back. "Show more" is
// the case that matters: expanding the journal REMOVES the button (there is
// no more to show), so restoring by id alone would drop focus every time it
// worked. The journal's own summary is the nearest stable thing the user was
// just inside.
const FOCUS_FALLBACK = {
  'mem-journal-more': '#prj-now-h',
  // ── "DELETE HANDOFF" (v3.75.0) ──────────────────────────────────────────
  // Keep it and Dismiss each remove themselves (the card, the outcome line),
  // so the Handoffs summary they sat under is where the keyboard lands; a
  // successful Delete is replaced by its outcome, whose Dismiss is next.
  'mem-ws-del-no': '#prj-now-h',
  'mem-ws-del-dismiss': '#prj-now-h',
  'mem-ws-del-go': '#mem-ws-del-dismiss',
  // The last "Show N more" press paints the remaining rows and takes the
  // button with them. The newly-revealed last row is what the user was
  // reaching for, and it is the nearest stable thing to it.
  'mem-ws-more': '.mem-ws-table tbody tr:last-child .mem-ws-open',
  // Reloading dismisses the notice this button lives in. The sidebar's
  // Refresh is the nearest stable control that does the same KIND of thing.
  'mem-reload': '#mem-refresh',
  // Clicking Edit replaces the button with the editor, so restoring "by id"
  // would drop focus every time it worked. The textarea is what the user
  // asked for.
  'mem-brief-edit': '#mem-brief-text',
  // Save and Cancel both dismiss the editor. The Edit button is the nearest
  // stable control that does the same KIND of thing.
  'mem-brief-save': '[data-prj-act="brief-edit"]',
  'mem-brief-cancel': '[data-prj-act="brief-edit"]',
  // Discard closes the editor, so the pencil that reopens it is the nearest
  // stable control; Keep editing dismisses only the bar, so the field the user
  // asked to stay in is where they should land.
  'mem-brief-discard': '[data-prj-act="brief-edit"]',
  'mem-brief-keep': '#mem-brief-text',
  // e2e M4: a keyboard save (⌘S in the field) closes the editor under the
  // caret; the Brief row's Edit is where the keyboard lands.
  'mem-brief-text': '[data-prj-act="brief-edit"]',
  // ── TIER 0'S EDITOR (v3.61.0) ─────────────────────────────────────────
  // "Add document" and "Add from repository" are both replaced by what they
  // open, so restoring by id would drop focus every time they WORKED. The
  // field the person asked for is where they should land.
  'mem-fnd-add': '#mem-fnd-text',
  // v3.68.0 — the add panel closes on a clean add or a Cancel, and the
  // templates control is replaced by the documents it wrote.
  'fadd-go': '#mem-fnd-door-local',
  'fadd-cancel': '#mem-fnd-door-local',
  'mem-fnd-templates': '#mem-fnd-door-local',
  // Save and Cancel both dismiss the editor; the row's own Edit control is
  // gone with the row that is about to be re-read, so the nearest stable
  // thing that does the same KIND of thing is the fold the table sits in.
  'mem-fnd-save': '#prj-kit-documents',
  'mem-fnd-cancel': '#prj-kit-documents',
  // Discard closes the editor; Keep editing dismisses only the bar.
  'mem-fnd-discard': '#prj-kit-documents',
  'mem-fnd-keep': '#mem-fnd-text',
  // The three confirm strips. Each replaces itself: a taken confirm performs
  // the action and the strip goes with it, a declined one just closes.
  'mem-fnd-delete': '#mem-fnd-text',
  'mem-fnd-delete-go': '#prj-kit-documents',
  'mem-fnd-delete-no': '#mem-fnd-text',
  'mem-fnd-shrink-go': '#prj-kit-documents',
  'mem-fnd-shrink-no': '#mem-fnd-text',
  'mem-fnd-stop-go': '#prj-kit-documents',
  'mem-fnd-stop-no': '#prj-kit-documents',
};

// Same mount-token discipline as chat.js / domains.js / sync.js: captured as
// a local BEFORE the first await in every async function and threaded
// through, never re-derived afterwards. A boolean cannot distinguish "still
// mounted" from "REmounted", which is the case that actually bites.
let myMountToken = 0;
/** v4.18.0: the Tasks reads (one per project) and the Board's one motion. */
const tasksStore = createTasksStore({
  onChange: (d, p) => { if (typeof render === 'function' && isCurrentMount(myMountToken) && state.activeDomain === d && state.activeProject === p) { render(myMountToken, 'idle'); if (typeof refreshPrjDrawer === 'function') refreshPrjDrawer(myMountToken); } },
  wanted: () => (state.activeDomain && state.activeProject && !state.agentsHere && typeof document !== 'undefined' && document.querySelector && document.querySelector('.prj-page') ? { domain: state.activeDomain, project: state.activeProject } : null),
});
const boardFlip = createBoardFlip();
/** v4.20.0: what the plan was (Earlier, the time of a merge). Read on a press only. */
const planHistory = createPlanHistory({ onChange: (d, p) => { if (isCurrentMount(myMountToken) && state.activeDomain === d && state.activeProject === p) { render(myMountToken, 'idle'); refreshPrjDrawer(myMountToken); } } });
/** The Tasks answer of the open project when orchestration is ON, else null (the tab stays Handoffs). */
function prjTasksResp() {
  const e = tasksStore.get(state.activeDomain, state.activeProject);
  return e && e.data && e.data.on === true ? e.data : null;
}
/**
 * v4.20.0: WHAT THE PANEL DRAWS, held per project: the filter, and the moment one looks at (null: now).
 * It is this view's memory only: another project, or a reload, starts at now with everything shown.
 */
function prjPanel() {
  const k = keyOf(state.activeDomain, state.activeProject);
  if (!state.prjPanel || state.prjPanel.key !== k) state.prjPanel = { key: k, held: {}, at: null };
  return state.prjPanel;
}
/** The newest save this page knows of, so the history is read again only for a newer one. */
const prjStamp = (tr) => [tr && tr.spec && tr.spec.version, ...((tr && tr.orchestration && tr.orchestration.agents) || []).map((a) => a.lastSaved || '')].join('|');
function prjPanelInput(tr, m) {
  const st = prjPanel(); const d = state.activeDomain; const p = state.activeProject;
  // The minute, not the millisecond: the time line places every dot by it, and a quiet page must not move by a hair at each reading.
  const now = Math.floor(Date.now() / 60000) * 60000;
  const out = { resp: tr, now, held: st.held, past: null, band: null, since: null, keptFrom: null };
  const wants = st.held.col === 'merged' || (st.held.person && st.held.person !== 'none') || !!st.held.find || (m.all.length > 0 && m.all.every((t) => t.state === 'merged' || t.state === 'canceled'));
  if (wants || st.at) { const s = planHistory.since(d, p, m.spec.version); if (s) { out.since = s.map; out.keptFrom = s.from; } }
  if (!st.at) return out;
  const stops = planStops(planHistory.saves(d, p, prjStamp(tr)), out.keptFrom);
  // The first press of Earlier: the plan before today's, or the only one there is.
  if (st.at === 'before') {
    if (!out.keptFrom && !out.since) { out.band = { at: new Date(now).toISOString(), waiting: true }; return out; }
    if (!stops.length) { const s = planHistory.since(d, p, m.spec.version); const saves = planHistory.saves(d, p, prjStamp(tr)); out.band = saves || !out.keptFrom ? { at: null, none: noPastWords(s && !s.from ? { ok: true, reason: s.reason, from: null } : { ok: true, from: out.keptFrom }) } : { at: out.keptFrom, waiting: true }; return out; }
    st.at = stops[Math.max(0, stops.length - 2)].at;
  }
  const a = planHistory.at(d, p, st.at);
  const past = a ? pastModel(a, tr, m) : null;
  out.past = past;
  out.band = !a ? { at: st.at, waiting: true } : !past ? { at: st.at, none: noPastWords(a) } : { at: st.at, ...stepsAround(stops, st.at) };
  return out;
}
/** The panel's model as it stands on screen: what ‹ and › go through. */
function prjPanelNow(tr, m) {
  const i = prjPanelInput(tr, m);
  return panelModel(tr, m, { now: i.now, pro: isPro(), held: i.held, past: i.past, since: i.since, keptFrom: i.keptFrom });
}
/** The place's own width for the time line (its card's padding taken off); the window's only before the first paint. */
function prjPanelWidth() {
  const el = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.prj-page .prj-tasks') || document.querySelector('.prj-page') : null;
  const w = el && el.clientWidth ? el.clientWidth : typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth - 412 : 1028;
  return Math.max(300, Math.min(1400, Math.floor(w / 16) * 16 - 48));
}
function prjHold(next, focusId) {
  prjPanel().held = { person: next.person || '', col: next.col || '', find: next.find || '' };
  render(myMountToken);
  if (focusId) prjFocus(focusId);
}
/** Look at another moment (an ISO time, 'before' = the plan before today's, null = now). An open pop-up of the other moment closes. */
function prjGoTo(at) {
  prjPanel().at = at;
  if (prjDrawerOpen) { closeReader(); prjDrawerOpen = null; }
  render(myMountToken);
  const page = document.querySelector('.prj-page');
  const band = document.getElementById('prj-band');
  if (band) { if (typeof band.scrollIntoView === 'function') band.scrollIntoView({ block: 'nearest' }); prjFocus('prj-band'); } else if (page) prjFocus('prj-earlier');
}
function prjTasksModel(tr) {
  return tasksModel(tr, { pro: isPro(), domain: state.activeDomain, project: state.activeProject });
}
/** v4.19.0: a Team project's drawers and presses (views/projects/team-wire.js owns what a press may do). */
const teamPage = createTeamPage({
  project: () => ({ domain: state.activeDomain, project: state.activeProject }),
  model: () => { const tr = prjTasksResp(); return tr ? prjTasksModel(tr) : null; },
  refresh: () => tasksStore.refresh(state.activeDomain, state.activeProject),
  open: (w) => showPrjDrawer(w, myMountToken),
  current: () => (prjDrawerOpen && isCurrentReader(prjDrawerOpen.epoch) ? prjDrawerOpen : null),
  close: () => { closeReader(); prjDrawerOpen = null; },
  focus: (ids) => { const id = ids.find((x) => x && document.getElementById(x)); if (id) prjFocus(id); },
  needIds: () => [...document.querySelectorAll('.prj-page .kit-home-needs button')].map((b) => b.id).filter(Boolean),
  root: () => document.getElementById('reader-root'),
  toast: showToast,
  pro: isPro,
});
let loadGate = null;
let pollTimer = null;
// The 1-second age clock (see AGE_TICK_MS). Held here, beside pollTimer, so
// the teardown that disarms one is the obvious place to disarm the other.
let ageTimer = null;
// v3.76.0 (F4): `sidebarBandSignature` as of the rail's last paint. The tick
// repaints the rail only when the clock alone has moved it (see there).
let sidebarBandSig = null;
let wakeHandler = null;
// v4.2: the Pro switch subscription, held for the life of the mount.
let offPro = null;
let offLeft = null;
let leftSig = '';
let proDoorListener = null;
let proDoorPressed = null;
// The signature of what render() last painted. Compared against a freshly
// computed one so a revalidation that changed nothing costs no render at
// all — see screenSignature.
let renderedSignature = null;

// ═════════════════════════════════════════════════════════════════════════
// THE PROJECT CACHE — why a screen that revalidates also remembers
// ═════════════════════════════════════════════════════════════════════════
//
// Reported from production: *"when you go from project to project, the main
// content of the project is loaded on the right side with some delay — not
// good UX."* Measured in a browser against a real store (four projects, up to
// 22 work-streams), on the shipped code: ONE switch cost THREE requests, THREE
// whole-column repaints, and the column collapsed from 5,062px to **215px**
// for a frame in between. Going BACK to a project cost exactly the same as
// arriving at it the first time, although nothing about it had changed.
//
// So this holds what has already been read, for the life of the page:
//
//   'p:<domain>/<project>'                    -> the index read (+ its `open`)
//   's:<domain>/<project>/<scope>/<machine>'  -> one scoped read
//
// ── WHY IT IS SAFE TO CACHE AT ALL ──────────────────────────────────────
// This is READ-ONLY data and the screen already has the machinery to keep it
// honest: every cached paint is followed by a revalidation of the same read,
// and the index poll keeps `staleWrite` truthful independently. A cache hit is
// therefore not "show something old and hope" — it is "show what you had a
// moment ago while asking again", which is the only way to make a return trip
// cost nothing visible.
//
// ── WHAT IS STAMPED, AND WHY THE STAMP IS THE WHOLE POINT ───────────────
// Each entry carries `at`, the ms at which the READ WAS ISSUED, and a cached
// paint adopts it as `state.detailFetchedAt` rather than resetting the mark to
// now. That is the fail-safe direction: a save that landed while the entry was
// sitting in this Map is then reported as stale (the Reload offer appears)
// rather than hidden behind a fresh-looking timestamp. Resetting the mark on a
// cache hit would make the screen quietly claim a five-minute-old document was
// read just now — the exact fact-and-absence collapse this view refuses
// everywhere else.
//
// ── IT SURVIVES freshState(), AND ONLY IT DOES ──────────────────────────
// `onEnter` reassigns `state = freshState()`, which is right: the selection,
// the folds, the editor and every loading flag belong to one visit. The cache
// is not UI state — it is a copy of what the server said — so it lives out
// here and a re-entry into the view repaints instantly instead of re-fetching
// the whole install. It is cleared by a reload of the page, and by nothing
// else; on a write it is INVALIDATED for that project (see `forgetProject`),
// because a brief save is the one moment this view knows its own copy is out
// of date before the server says so.
//
// BOUNDED. `MAX_CACHE` entries, oldest-inserted evicted first (a Map iterates
// in insertion order, and re-reading a project REPLACES its entry, so the
// order is genuinely "least recently fetched"). A number rather than no
// number: a user who clicks through two hundred projects should not be
// carrying two hundred handoff documents in memory for the life of the tab.
const readCache = new Map();
// ── STEP ③'s ONE READ, CACHED PER DOMAIN (v3.62.0, P1-8) ────────────────
// Two projects of one domain draw on ONE wiki, so switching between them must
// not re-issue the request; switching domain must not paint the previous
// domain's figures. Unbounded on purpose: one small object per domain the user
// has visited in this mount, and an install has tens of domains rather than
// thousands of projects — the LRU below exists because a project read carries
// a whole handoff document, which this does not.
const knowledgeCache = new Map();
// The domains a stats read is in flight for, so two project switches inside
// one domain — or two rows naming one domain — do not issue two requests.
// A SET since v3.65.0, because a project draws on N wikis and a single slot
// could only ever hold the last one asked for.
const knowledgeInFlight = new Set();

// ── THE METER'S READ, CACHED PER (DOMAIN, PROJECT) (v3.63.0) ────────────
// The same discipline as `knowledgeCache` one line up, keyed one level finer
// because the reading is per project. Switching back to a project already read
// paints the meter in the frame the click lands; only a genuine miss costs a
// second paint. Unbounded for the same reason: one small object per project
// visited in this mount, carrying counts and at most CAPTURE_SESSION_LIMIT
// rows — never a document, which is what the LRU above exists for.
const captureCache = new Map();
// The (domain, project) a capture read is in flight for, so two rapid switches
// back and forth do not issue two requests. Cleared when that read settles.
let captureInFlight = null;

// ── v3.67.0: STEP ④'s READ, AND WHICH PROJECT WAS LAST OPEN ─────────────
// The session-start read in flight, keyed by (project, the read it measures),
// so a burst of renders asks once. Not cached across mounts: the figures are
// what the store would send RIGHT NOW, and a remembered one is a stale claim.
let sessionStartInFlight = null;
let setupInFlight = null;
// Every step-5 request is numbered; only the NEWEST one may write state. A
// "Check again" or a repository change made while an earlier check is in
// flight must win, and the earlier answer must not clear its `loading`.
let setupSeq = 0;
// v3.78.0: the tool whose evidence step 5 last opened in the reader, and the
// reader epoch it got — so a re-check refreshes that page only while it is
// still the page on screen. v3.79.0: `{kind: 'tool'|'file'|'computer', key,
// epoch, resp?}` — a Repository file's reader keeps the file route's answer.
let setupReader = null;
// v3.70.0: the settings read in flight (once per mount), and the picker's
// budget preview — its debounce timer, the request in flight and a per-
// measurement cache, so arrowing back over a preset asks nothing.
let ctxSettingsInFlight = false;
const budgetPreviewCache = new Map();
// v3.70.1: the planner's preview — its own debounce timer and request in
// flight; answers share `budgetPreviewCache` (a key that starts "plan\n").
let plannerTimer = null;
let plannerInFlight = null;
// THE PROJECT LAST OPEN IN THIS TAB. Coming back to Context from Chat or
// Domains used to re-derive the project from recency (`initialPick`), so a user
// reading a quieter project in another domain was dropped onto the freshest
// one every time they looked away — the "loses the selected project" report.
// Module state, not storage: it survives a view change, which is the report,
// and a reload keeps today's recency rule, which is the documented one.
let lastOpened = null;

// ── THE LAST INDEX, KEPT ACROSS A VISIT (v4.5.1) ─────────────────────────
// `onEnter` starts from `freshState()` (right: the selection, the folds, the
// editor and every loading flag belong to one visit), so a return to Projects
// painted the loading state and then rewrote the whole column as each read
// landed — the navigation audit measured 8-11 whole-column rewrites per entry
// and a heading that moved 19 px. The project READ was already cached
// (`readCache`); the INDEX and the domain list were not, so nothing could be
// painted until they had been fetched again. They are kept here — readings
// only, never UI state — and a return paints the project that was open, from
// the caches, in its first frame. The same reads then revalidate it in place:
// an identical answer repaints nothing (screenSignature / payloadSignature),
// a different one repaints once.
let lastIndex = null;
// A knowledge-folder switch drops the kept index, the project that was open
// and the read cache: another folder may hold the same domain and project
// names (app.js dropKeptData).
onKeptDataDrop(() => { lastIndex = null; lastOpened = null; readCache.clear(); });

/** Seed a fresh state with the kept index (PURE over `st`). Returns whether
 *  it did: an index that failed, or none yet, seeds nothing. */
export function seedFromLastIndex(st, kept) {
  if (!kept || !Array.isArray(kept.projects)) return false;
  st.projects = kept.projects;
  st.domainsScanned = kept.domainsScanned;
  st.indexError = null;
  if (Array.isArray(kept.domainList)) {
    st.domainList = kept.domainList.slice();
    st.domainIdentity = kept.domainIdentity || null;
    st.domainListReadonly = Array.isArray(kept.domainListReadonly) ? kept.domainListReadonly.slice() : [];
    // A kept list is shown, and read again (loadDomainList).
    st.domainListSeeded = true;
  }
  st.loading = false;
  return true;
}

// ── THE INSTALL'S DOMAIN LIST (v3.65.0) ────────────────────────────────
// Read ONCE per mount and held in `state.domainList`, so the in-flight mark
// is a bare boolean rather than a key: there is one list and it does not
// change while a mount lives (a domain created in another view arrives with
// the next mount, which is the same staleness every other list on this
// screen accepts).
let domainListInFlight = false;

const MAX_CACHE = 24;

// Written across three lines rather than one because `extractFunction` in
// scripts/test-next-memory-view.js lifts a function by brace-matching and
// requires its closing brace to start a line — a one-liner reads as a desync.
function cacheKeyProject(domain, project) {
  return 'p:' + keyOf(domain, project);
}
function cacheKeyScope(domain, project, scope, machine) {
  // The machine the caller ASKED for, not the one the server resolved: with no
  // machine named the store picks the newest, and which one that is can change
  // between reads. Keying on the resolved name would hand a later "let the
  // server choose" request an answer that was pinned to one folder.
  return 's:' + keyOf(domain, project) + '/' + String(scope) + '/' + (machine || '');
}

function cacheGet(key) {
  return readCache.get(key) || null;
}

function cachePut(key, data, at) {
  if (!data) return;
  if (readCache.has(key)) readCache.delete(key);
  readCache.set(key, { data, at });
  while (readCache.size > MAX_CACHE) {
    const oldest = readCache.keys().next();
    if (oldest.done) break;
    readCache.delete(oldest.value);
  }
}

/** Drop every entry for one project. Called wherever this view learns its copy is wrong. */
function forgetProject(domain, project) {
  const exact = cacheKeyProject(domain, project);
  const prefix = 's:' + keyOf(domain, project) + '/';
  for (const k of [...readCache.keys()]) {
    if (k === exact || k.indexOf(prefix) === 0) readCache.delete(k);
  }
}

/**
 * Is this payload the same one we are already painting?
 *
 * Compared as JSON rather than field by field, and over the WHOLE payload
 * rather than over a chosen projection: a revalidation exists to notice a
 * change, and a comparator that knows which fields matter is a second copy of
 * `screenSignature` free to disagree with it. The one thing excluded is the
 * family of age figures, which the server recomputes against its own `now` on
 * every read — leave them in and no two responses are ever equal, so every
 * revalidation would repaint and the cache would buy nothing. The STAMPS they
 * are derived from (`writtenAt`, `lastWriteAt`, `savedAt`) stay in the
 * comparison, so a genuinely newer save still differs.
 */
function payloadSignature(data) {
  return JSON.stringify(data, (k, v) => (
    (k === 'ageSeconds' || k === 'writtenAgeSeconds' || k === 'arrivedAgeSeconds') ? 0 : v));
}

wireSetupDoors();
registerView('memory', {
  // A project request waiting for this arrival (requestProject) is going
  // somewhere specific: the shell starts it at the top instead of at the
  // remembered scroll (app.js navigationRequestPending; audit M1, v4.5.1).
  hasPendingRequest: () => pendingProject !== null,
  onEnter(mountToken) {
    state = freshState();
    myMountToken = mountToken;
    // THE AGE CLOCK. Armed here — BEFORE the first paint, so the very first
    // reading may already say "updates live" — cleared in the teardown below,
    // and armed nowhere else: one arm site and one disarm site is the only
    // shape a reader can check at a glance. `state.ageTickerArmed` is written
    // only after the interval really exists, because that flag is what lets
    // the provenance line make the claim.
    if (typeof setInterval === 'function') {
      ageTimer = setInterval(tickAges, AGE_TICK_MS);
      state.ageTickerArmed = true;
    }
    loadGate = createLoadingGate({
      onChange: () => { if (isCurrentMount(mountToken)) render(mountToken); },
    });
    loadGate.begin();
    render(mountToken);
    loadIndex(mountToken).catch((err) => reportAsyncMountFailure(mountToken, err));

    // REVALIDATE ON WAKE. `focus` covers alt-tabbing back from the terminal
    // or from Claude Desktop; `visibilitychange` covers a background tab
    // being brought forward, which fires no focus event. Both are cheap
    // because they cost nothing while the user is elsewhere — which is
    // exactly when an agent is writing.
    //
    // The mount token is captured, not read from `myMountToken`: a later
    // mount overwrites that module-level variable, and a listener that
    // outlived its teardown would then pass the WRONG view's token and be
    // waved through by isCurrentMount. The teardown below removes these, so
    // that cannot happen — capturing makes it not depend on remembering to.
    wakeHandler = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!isCurrentMount(mountToken)) return;
      tickAges();   // the clock stood still while the window was hidden
      revalidateReadings(mountToken);
      refreshIndex(mountToken).catch((err) => reportAsyncMountFailure(mountToken, err));
    };
    if (typeof window !== 'undefined') window.addEventListener('focus', wakeHandler);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wakeHandler);
    schedulePoll(mountToken);
    // ── THE PRO SWITCH (phase 2, D1: two layouts, one model) ────────────
    // Pro changes the page's LAYOUT — more tabs, tables instead of rows, the
    // tile strip — so a switch repaints the page. A Pro-only tab that goes
    // away falls back to Now, and focus that was on the page goes to the
    // selected tab (never body).
    // v4.17.1 (UI2): Setup's one answer changed — the sidebar's words and the agents page follow it.
    leftSig = '';
    offLeft = typeof onSetupOverview !== 'function' ? null : onSetupOverview(() => {
      if (!isCurrentMount(mountToken)) return;
      let sig = '';
      try { const L = setupLeftNow(); sig = L && L.known ? JSON.stringify([L.projects.map((l) => [l.key, l.word]), L.agents.map((l) => [l.key, l.word, l.facts]), L.toCommit]) : ''; } catch { sig = ''; }
      if (sig === leftSig) return;
      leftSig = sig;
      render(mountToken);
    });
    offPro = onProChange(() => {
      if (!isCurrentMount(mountToken)) return;
      closeAllListboxes();
      const act = typeof document !== 'undefined' ? document.activeElement : null;
      const hadFocus = !!(act && typeof act.closest === 'function' && act.closest('.prj-page'));
      render(mountToken);
      if (hadFocus) prjFocus('prj-tab-' + currentTab());
    });

    return () => {
      // Timer hygiene: an armed delay timer surviving teardown would paint a
      // loader into whatever view mounts next. The poll timer is worse than
      // that — it would keep FETCHING for a view nobody is looking at, for
      // the life of the page.
      if (loadGate) { loadGate.cancel(); loadGate = null; }
      stopPoll();
      // The age clock is a timer like any other: left armed it would go on
      // walking a DOM that belongs to whatever view mounted next, once a
      // second, for the life of the page.
      if (ageTimer !== null) { clearInterval(ageTimer); ageTimer = null; }
      sidebarBandSig = null;
      // ── ONE POPOVER TO CLOSE AGAIN (v3.65.0) ───────────────────────
      // The scope and machine pickers were deleted in v3.55.0 and this step
      // went with them; step ③'s wiki picker brings it back, and the reason
      // is unchanged: `navigate()` explicitly does not reach into view-owned
      // popovers, so a menu left open on a rail click is this view's to shut
      // or it outlives the view that opened it.
      closeAllListboxes();
      // v3.67.0: the helper's cost gate is a view-owned overlay too.
      closeConfirmIfOpen();
      if (offPro) { offPro(); offPro = null; }
      if (offLeft) { offLeft(); offLeft = null; }
      prjUnmountWhatTheyRead();
      if (proDoorListener) { if (typeof document !== 'undefined') document.removeEventListener('click', proDoorListener, true); proDoorListener = null; }
      if (wakeHandler) {
        if (typeof window !== 'undefined') window.removeEventListener('focus', wakeHandler);
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wakeHandler);
        wakeHandler = null;
      }
      // v4.16.1: leaving Agents' brain — an open Setup panel re-reads (viewedProject).
      if (typeof document !== 'undefined' && typeof CustomEvent === 'function') { try { document.dispatchEvent(new CustomEvent('curator:viewed-project')); } catch { /* never blocks */ } }
    };
  },
});

/**
 * v4.16.1 — THE PROJECT THE PERSON IS LOOKING AT (Agents' brain › project),
 * for Setup's Agents' brain section: {domain, project} while this view is
 * mounted with a project selected, else null. `curator:viewed-project` on
 * document says it may have changed (a selection, or leaving the view), so
 * the Setup panel reads its overview for that project (setup/wire.js).
 */
export const VIEWED_PROJECT = 'curator:viewed-project';
export function viewedProject() {
  if (!myMountToken || !isCurrentMount(myMountToken)) return null;
  return state.activeDomain && state.activeProject ? { domain: state.activeDomain, project: state.activeProject } : null;
}

// ── Polling ──────────────────────────────────────────────────────────────

/**
 * How long to wait before the next index refresh.
 *
 * Derived from the measured cost of the LAST one rather than fixed, so this
 * cannot become a busy poll on an install far larger than the one it was
 * tuned against. See the Revalidation block for why that install exists.
 */
function nextPollDelay() {
  const measured = state.lastRefreshMs * POLL_DUTY;
  return Math.min(POLL_MAX_MS, Math.max(POLL_BASE_MS, measured));
}

/**
 * RE-ASK THE TWO CACHED READINGS WHEN THEY ARE OLD (v3.72.1, truth audit F2/F5).
 *
 * Called by the poll and by wake, beside `refreshIndex` rather than inside it
 * (it is lifted by brace-matching into several harnesses; a new free
 * identifier there is a crash, not a failing assertion). The AGENT SESSIONS
 * count and step ③'s page counts are re-read once they are
 * READING_REVALIDATE_MS old; a cached reading keeps painting meanwhile, and an
 * unchanged answer repaints nothing. Never throws.
 */
function revalidateReadings(token) {
  if (!state || !state.activeDomain || !state.activeProject) return;
  const d = state.activeDomain;
  const p = state.activeProject;
  loadCapture(d, p, token, { maxAgeMs: READING_REVALIDATE_MS })
    .catch((err) => reportAsyncMountFailure(token, err));
  const chosen = state.projectRead && Array.isArray(state.projectRead.knowledgeDomains)
    && state.projectRead.knowledgeDomains.length ? state.projectRead.knowledgeDomains : [d];
  loadKnowledge(chosen, token, { maxAgeMs: READING_REVALIDATE_MS })
    .catch((err) => reportAsyncMountFailure(token, err));
  // v3.78.0 (contract §7): step 5 re-reads the files when its reading is more
  // than ten seconds old — a fix made in Finder or a terminal shows on return.
  refreshSetupOnWake(token);
}

function stopPoll() {
  if (pollTimer !== null) { clearTimeout(pollTimer); pollTimer = null; }
}

/**
 * A setTimeout CHAIN, re-armed only after the previous refresh has settled.
 * setInterval would queue a second fetch on top of a slow first one; this
 * structurally cannot.
 *
 * A hidden tab reschedules WITHOUT fetching: nobody is looking, and the
 * wake handler refreshes the moment they are.
 */
function schedulePoll(token) {
  stopPoll();
  pollTimer = setTimeout(() => {
    pollTimer = null;
    if (!isCurrentMount(token)) return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (hidden) { schedulePoll(token); return; }
    revalidateReadings(token);
    refreshIndex(token)
      .catch((err) => reportAsyncMountFailure(token, err))
      .finally(() => { if (isCurrentMount(token)) schedulePoll(token); });
  }, nextPollDelay());
}

/**
 * THE AGE CLOCK — one second, `textContent`, and NOTHING else.
 *
 * ── WHY IT EXISTS ───────────────────────────────────────────────────────
 * A handoff carries a freshness colour and an age that MOVES. "Saved 3 min ago" that sat frozen
 * for twenty minutes is the same class of defect as the mtime reading
 * effectiveSave exists to fix — a figure that has quietly stopped being true.
 * The pane's own repaint is governed by screenSignature, which is folded
 * through formatAge and therefore fires when the WORD changes… but only when
 * a poll happens to come round, up to POLL_MAX_MS later. This closes that gap.
 *
 * ── WHAT IT MUST NOT DO ─────────────────────────────────────────────────
 * It must not call render(). A render replaces both panes by innerHTML: it
 * closes the ⓘ panel, drops the caret out of the brief editor, shuts any
 * listbox that is open and churns focus. settings.js shipped a once-a-second
 * render tick and v3.53.1 records it as a defect by name. So this walks the
 * elements the last paint left behind and writes text into them, exactly as
 * views/ingest.js's elapsed-clock does.
 *
 * ── THE DOTS, SINCE v3.76.0 ─────────────────────────────────────────────
 * It used to leave the freshness dots alone, on the theory that the pane
 * repaints when screenSignature changes band — but that repaint waits for a
 * poll, and the rail's dots and its Active/Idle grouping waited for one too
 * (truth audit F4). A dot now carries the stamp it was banded on and is
 * re-banded here through the SAME `freshnessTier` call that painted it — one
 * rule, called twice, not a second copy of it.
 *
 * ── THE TARGETS, PLURAL SINCE v3.55.0 ───────────────────────────────────
 * `data-mem-age-at` carries the ISO stamp that effectiveSave resolved, and it
 * sits on the WRAPPER this view owns. Inside it the clock looks for exactly
 * two named elements, in this order:
 *
 *   · `.tx-readout-value` — the handoff summary and the save strip, where the
 *     words live inside a shared/text.js readout. That component HTML-ESCAPES
 *     its `value`, so a view cannot place an element of its own around the
 *     figure and has to reach the component's own class instead. If it is ever
 *     renamed the clock FREEZES rather than overwriting the label beside it,
 *     and a frozen reading is at most one poll stale because the signature
 *     still moves. That is the fail-safe direction, and it is a trade-off.
 *   · `.mem-age-words` — the work-stream table's age cell and the "Working on"
 *     line, which are a cell and a sentence rather than instruments and carry
 *     a plain span this view owns.
 *
 * It never writes the WRAPPER's own text: the table's age cell also holds a
 * visually-hidden exact stamp, and an unnamed fallback is how a future edit
 * would start silently deleting it.
 */
function tickAges() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  if (document.hidden) return;   // nobody sees it; the wake handler runs this once, first
  const now = Date.now();
  const nodes = document.querySelectorAll('[data-mem-age-at]');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const at = el.getAttribute('data-mem-age-at');
    const t = at ? Date.parse(at) : NaN;
    if (!Number.isFinite(t)) continue;
    const words = formatAge(Math.max(0, Math.round((now - t) / 1000)));
    if (words === null) continue;
    // TWO SHAPES CARRY AN AGE ON THIS SCREEN, and the clock has to reach both.
    // A readout (`renderReadout`) escapes its own value, so the words are
    // inside the component's `.tx-readout-value` and a view cannot put an
    // element of its own around them — that is the handoff summary and the
    // save strip. The work-stream table and the "Working on" line are not
    // instruments, they are cells and a sentence, so they carry a plain
    // `.mem-age-words` span this view owns outright.
    //
    // NAMED TARGETS BOTH WAYS, never `el.textContent`: writing the wrapper's
    // own text would delete whatever else it holds (the table's age cell also
    // carries a visually-hidden exact stamp), and an unnamed fallback is how a
    // future edit would silently start clobbering a sibling.
    const target = el.querySelector('.tx-readout-value') || el.querySelector('.mem-age-words');
    // Written only when it CHANGED. A no-op assignment still dirties the node
    // for the browser and, on a screen reader watching a live region, still
    // reads. Most of the 60 ticks in a minute have nothing to say.
    if (target && target.textContent !== words) target.textContent = words;
  }
  // v3.76.0 (truth audit F4): the rest of the screen's clock-bound readings.
  tickRest(now);
}

/**
 * THE REST OF THE SCREEN'S CLOCK (v3.76.0, truth audit F4), run by tickAges
 * on the same one-second interval. Three things tickAges' own targets never
 * reached, each of which read the paint they were drawn in as current:
 *   1. the ages that follow the SHARED clock's contract (`data-age-at`,
 *      shared/age-ticker.js) — the MEMORY tile, the Handoffs fold summary and
 *      every rail row — run here rather than on a second timer;
 *   2. the freshness DOTS, re-banded from the stamp they carry;
 *   3. the rail's Active / Idle cut, repainted (the rail only, never render())
 *      only when the clock alone has moved a project across 24 hours.
 */
function tickRest(now) {
  tickSharedAges(document, now);
  // The DOTS. Each carries the stamp it was banded on (`freshDotHtml`), and is
  // re-banded through the same `freshnessTier` — a class write, only on change.
  const dots = document.querySelectorAll('[data-mem-fresh-at]');
  for (let i = 0; i < dots.length; i++) {
    const t = Date.parse(dots[i].getAttribute('data-mem-fresh-at') || '');
    if (!Number.isFinite(t)) continue;
    const want = 'fresh-dot fresh-' + freshnessTier(Math.max(0, Math.round((now - t) / 1000)));
    if (dots[i].getAttribute('class') !== want) dots[i].setAttribute('class', want);
  }
  // THE GROUPING. Active/Idle is a function of the clock: a project crosses
  // into Idle at 24 h with no save anywhere. The rail is repainted — the rail
  // only, never render() — when, and only when, that cut moved.
  if (sidebarBandSig !== null && Array.isArray(state.projects) && myMountToken
    && sidebarBandSignature(state.projects, now) !== sidebarBandSig) {
    renderSidebar(myMountToken);
  }
}

// ── Identity ─────────────────────────────────────────────────────────────
//
// A project is identified by (domain, project). Both are needed, because two
// domains may each hold a project called `main` — which is not a corner case
// but the expected shape once a user has more than one domain.
//
// `keyOf` exists ONLY for comparison. Every request builds its URL from the
// two fields separately (see fetchState), so nothing ever has to split this
// string back apart, and a project slug containing the separator cannot
// forge another project's identity in a way that matters. It is still built
// with a character `isSafeSegment` forbids, so two different pairs can never
// produce one key.

function keyOf(domain, project) {
  return String(domain) + '/' + String(project);
}

function activeKey() {
  return keyOf(state.activeDomain, state.activeProject);
}

// ── Remembering the last project per domain ──────────────────────────────
//
// One localStorage key holding a { domain: project } map. Every access is
// wrapped: localStorage THROWS on access (not merely returns null) in a
// Safari private window and under a "block site data" setting, and this is a
// convenience, so the failure mode has to be "the app forgets", never "the
// app breaks". The value is validated on read as well as write — it is
// per-browser state a user can edit, and a bad shape must degrade to no
// memory rather than to a crash in initialPick.

const LAST_PROJECT_KEY = 'curator-memory-last-project-v1';

export function readRememberedProjects() {
  try {
    const raw = localStorage.getItem(LAST_PROJECT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && k && v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function rememberProject(domain, project) {
  if (!domain || !project) return;
  try {
    const map = readRememberedProjects();
    map[domain] = project;
    localStorage.setItem(LAST_PROJECT_KEY, JSON.stringify(map));
  } catch {
    /* private window, blocked site data, quota — the app simply forgets */
  }
}

// ── Remembering which of the two folds you had open (v3.58.0) ─────────────
//
// THE DEFAULT IS CLOSED, AND IT IS A DEFAULT RATHER THAN A STATE. The
// maintainer's report on the v3.56.0 page was that the standing brief "is
// usually a page or more and takes a lot of scrolling", and the measurement
// agreed: on this repo's own `curator` project the brief block was 2,100px of
// a 3,241px page — 65% of the screen given to the one section that changes
// least. Both long sections are folds now, both start shut, and the summary
// line carries enough to decide whether to open.
//
// WHY THIS IS PERSISTED AND `openFolds` ALONE IS NOT ENOUGH. `state.openFolds`
// is rebuilt by `freshState()` on every mount, so a fold opened before a walk
// to the Wiki and back would be shut again — which is the same "the app forgot
// what I was doing" complaint one layer up from the one the last-project map
// already answers. Same key shape, same discipline, same failure mode: this is
// a convenience, so a browser that refuses storage must make the app FORGET,
// never break.
//
// ONLY `true` IS KEPT ON READ. Closed is the default, so an absent key and a
// stored `false` mean exactly the same thing, and storing the difference would
// invent a third state ("deliberately closed") that nothing reads. That also
// bounds what a hand-edited value can do to `renderBrief`/`renderJournal`: the
// map they see holds nothing but `true` under a known name.
//
// THE WRITE IS NOT HERE. It is inlined in `wire()`'s toggle listener, which may
// not name a module-level helper — that function is lifted by brace-matching
// and EXECUTED against a hand-written set of stubs in
// scripts/test-agent-instructions.js, so a call to `rememberFold(...)` there
// would be a ReferenceError, i.e. a crash rather than a failing assertion (the
// v3.11.0 shape this file warns about twice). The duplicated key literal is
// pinned against this constant by scripts/test-next-memory-view.js §19.
const FOLDS_KEY = 'curator-memory-folds-v1';
// `streams` joined in v3.62.0, when the work-stream table became a fold of its
// own inside step ②. It is the one long list on this page that could not be put
// away — WS_STEP_ALL_MAX is 20 rows — and v3.58.0's measurement (the page
// 3,241 → 1,278px once the brief and the journal folded) is the reason.
// `capture` joined in v3.63.0 with the honesty meter's session list. The
// READING above it never folds (v3.16.1) — only the per-session detail does.
// `saved` joined in v3.64.2 and its ROW LEFT in v3.65.1 — "Last saved" said what
// the MEMORY overview tile and the Handoffs row's own summary already say, in a
// second shape (a card wrapping a row, whose reading ended 15px short of every
// other row's). The NAME stays for the same reason `knowledge` does, one line
// down: a user who had it open before updating has `{"saved": true}` on disk,
// and dropping the name would make that value unreadable rather than harmless.
// `knowledge` stays in the list although step ③ no longer uses it, for exactly
// that reason.
// v3.67.0: step ④'s three rows joined the list. `receives` is the one row on
// this page that is OPEN by default, so it is the one key whose stored `false`
// is kept too (below).
// v3.77.0: step 5's three rows.
const FOLD_KEYS = ['brief', 'journal', 'foundations', 'streams', 'capture', 'saved', 'knowledge',
  'receives', 'window', 'reach', 'setup-tools', 'setup-repo', 'setup-computers'];
// The per-domain form step ③ writes since v3.65.0, and the ONLY dynamic key
// this map accepts. The alphabet is the domain-name one and the length bound
// is the store's, so a hand-edited value can add at most a bounded number of
// `true`s under names nothing else reads.
const KNOWLEDGE_FOLD_RE = /^knowledge-[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function readRememberedFolds() {
  try {
    const raw = localStorage.getItem(FOLDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const k of FOLD_KEYS) if (parsed[k] === true) out[k] = true;
    // A default-open row remembers being CLOSED; every other row remembers
    // being opened. One key, because only one row is open by default.
    if (parsed.receives === false) out.receives = false;
    // ── ONE KEY PER KNOWLEDGE DOMAIN (v3.65.0, P10) ───────────────────
    // Step ③ is one row per chosen wiki, so its keys carry the domain:
    // `knowledge-<slug>`. NO NEW localStorage KEY — these live in the same
    // map under the same name, so scripts/test-ui-state.js's registry does
    // not move. The grammar is what bounds a hand-edited value: the slug is
    // the domain-name alphabet and at most 64 characters, and only `true`
    // survives, exactly as for the six fixed names above.
    for (const k of Object.keys(parsed)) {
      if (parsed[k] === true && KNOWLEDGE_FOLD_RE.test(k)) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

// ── Load ─────────────────────────────────────────────────────────────────

/**
 * The index request, and NOTHING else.
 *
 * Split out of loadIndex so the initial load and every later revalidation
 * issue the same request against the same parsing, rather than two
 * hand-maintained copies of one fetch that can drift about what an error
 * looks like. Never throws; returns {projects, error}.
 */
async function fetchIndex(token) {
  try {
    const res = await fetch('/api/memory');
    const data = await res.json();
    if (!isCurrentMount(token)) return null;
    if (!res.ok || !data.ok) {
      return { projects: [], domainsScanned: null, error: failText(data, res.status, 'The list of projects could not be read.') };
    }
    return {
      projects: data.projects || [],
      // A NUMBER OR NULL, never 0 by default: 0 domains and "the server did
      // not say" are different facts, and the empty state says something
      // different for each.
      domainsScanned: Number.isInteger(data.domainsScanned) ? data.domainsScanned : null,
      error: null,
    };
  } catch (err) {
    if (!isCurrentMount(token)) return null;
    return { projects: [], domainsScanned: null, error: plainError(err) };
  }
}

/**
 * WHAT THE SCREEN CURRENTLY SAYS, as a comparable string.
 *
 * A poll that re-renders unconditionally is worse than no poll: every render
 * replaces the whole main pane, so it would close a picker the user
 * had OPEN at that moment, and churn focus on a screen nobody asked to
 * change. In the steady state — which is almost always — nothing has moved
 * and the correct amount of work is none.
 *
 * The signature is built from the RENDERED text, not the raw fields, which
 * is what makes it exact: `projectMetaLine` already folds `ageSeconds`
 * through `formatAge`, so a row whose age ticked from 59s to 61s changes the
 * signature (it now reads "1 min ago") while one that merely aged from 300s
 * to 320s does not. Re-render iff the pixels would differ.
 */
function screenSignature() {
  // ── THE WORK-STREAM TABLE IS A PANE, AND IT PAINTS EVERY PAIR ───────────
  //
  // This used to fold in a DEDUPLICATED list of scope NAMES, because the pane
  // it was guarding was a dropdown: two copies of `main` were one option, so
  // reporting a duplicate as a change would have closed a picker somebody had
  // open for no visible difference. That was the over-firing side of the
  // guard and the reasoning was right for a picker.
  //
  // IT IS NOW EXACTLY WRONG FOR A TABLE. `main` on two machines is TWO ROWS,
  // each with its own age, headline and harness, and each one of those is a
  // thing on screen that can change on its own. So the mark is the rendered
  // content of the rows, in order, and a duplicated pair genuinely moves it —
  // the inverted assertions in scripts/test-memory-truth.js §8b and
  // scripts/test-next-memory-view.js §11b record that this reversal is
  // deliberate rather than a regression.
  //
  // Folded through `formatAge` for the same reason everything else here is:
  // the signature must change exactly when the PIXELS would. A raw age in
  // seconds would re-render on every single poll; a raw timestamp would never
  // change and the table's clock would freeze between bands.
  //
  // OMITTING THIS ENTIRELY WAS HALF OF THE ORIGINAL BUG, and that half still
  // stands: once refreshIndex re-reads the scope list, a newly written
  // work-stream changes nothing else the signature looks at in the general
  // case — the sidebar row is identical when a save adds a MACHINE under an
  // existing scope, and staleWrite is already true from an earlier poll — so
  // the render would be skipped as a no-op and the fresh data would sit in
  // state, unpainted. A no-op guard that cannot see a pane is not a guard for
  // that pane.
  //
  // THE ORDER IS PART OF THE PAINT, so it is taken through the same
  // `workStreamOrder` the table renders through rather than off the response.
  // Two rows swapping places is a change on screen with no cell of its own,
  // and it is reachable without any cell moving at all: two saves in the same
  // band ("2 hr ago" both) that cross each other in the agent's clock repaint
  // the table and would otherwise move nothing here — the pane would keep the
  // stale ORDER while every word in it stayed correct. Reading the projection
  // off `pr.scopes` directly would also mean the signature described a
  // different arrangement than the one on screen, which is the shape of bug
  // this whole function exists to avoid.
  //
  // ── AND IT PAINTS A WINDOW, SO THE MARK IS THE WINDOW ──────────────────
  // v3.56.0 cut the table to the newest five with a "Show N more" footer. The
  // mark is therefore the rows that are ON SCREEN plus the NUMBER that is not:
  // folding in every row would repaint the pane when a hidden row's age crossed
  // a band — no pixel moves, and the repaint would close the ⓘ and churn focus
  // — while folding in the shown rows ALONE would miss a save appearing behind
  // the footer, whose count line and label both have to move. The hidden count
  // is a number rather than a projection for the same reason: what those rows
  // SAY is not on screen, only how many of them there are.
  const pr = state.projectRead;
  const wsOrdered = pr && Array.isArray(pr.scopes) ? workStreamOrder(pr.scopes) : null;
  const wsPainted = wsOrdered ? wsShownCount(wsOrdered, state.detail, state.wsWindow) : 0;
  const tableRows = wsOrdered
    ? wsOrdered.slice(0, wsPainted).map((s) => [
      s && s.scope, (s && s.machine) || null, (s && s.headline) || null,
      formatAge(effectiveSave(s).seconds),
      (s && s.harness) || null, (s && s.model) || null,
    ])
    : null;
  const wsHidden = wsOrdered ? wsOrdered.length - wsPainted : 0;
  // ── THE SAVE-STATUS STRIP IS A CLOCK, AND A CLOCK HAS TO TICK ──────────
  //
  // The same lesson as `pickerScopes` directly above, one pane over: a no-op
  // guard that cannot see a pane is not a guard for that pane. The strip reads
  // from `state.detail` and from every row of `state.projectRead.scopes`, and
  // NOTHING the signature looked at could see either — so a save into a
  // different scope of the same project, or the reading simply ageing from
  // "59 min ago" into "1 hr ago", would leave the strip painting a figure that
  // had stopped being true.
  //
  // Folded through `formatAge` for the same reason `projectMetaLine` is: the
  // signature has to change exactly when the PIXELS would. A raw timestamp
  // would never change on its own (so the age would freeze), and a raw age in
  // seconds would change every single tick (so every poll would re-render,
  // closing an open picker and churning focus on a screen nobody touched).
  // The rendered word changes when — and only when — the freshness step does,
  // because both are cut on formatAge's own unit bands.
  const cur = state.detail && state.detail.current && state.detail.current.present
    ? state.detail.current : null;
  const savedMark = cur
    ? [formatAge(effectiveSave(cur).seconds), effectiveSave(cur).source, cur.lastSaveKind || null]
    : null;
  // The strip reads two things out of `scopes` that `tableRows` above does not
  // carry: which pair is newest (for the "newer state in this project" line)
  // and which pairs two harnesses are sharing. Kept separate rather than
  // merged into the row mark, because both are DERIVED readings — a change in
  // which row is newest can move the strip without any row's own cell moving.
  const newest = pr && Array.isArray(pr.scopes) ? newestPair(pr.scopes) : null;
  const newestMark = newest
    ? [newest.scope, newest.machine || null, formatAge(effectiveSave(newest).seconds)] : null;
  const sharedMark = pr && Array.isArray(pr.scopes)
    ? pr.scopes.filter((s) => s && s.harnessShared === true)
      .map((s) => [s.scope, (s.harnesses || []).join('|')])
    : null;
  // THE SIZE RIDES WITH THE AGE (v3.58.0). The brief's fold summary quotes a
  // word count, and a save that lands inside the same age band as the last one
  // ("just now" twice) would otherwise move nothing here — the closed summary
  // would go on quoting the size of a document that is no longer on disk.
  //
  // IT IS THE CHARACTER LENGTH, NOT `briefStats(...).words`, and that is
  // deliberate twice over. It is a plain expression rather than a call, so this
  // function keeps naming no collaborator beyond the ones every harness that
  // lifts it already injects (scripts/test-memory-truth.js §8b executes
  // `screenSignature` against a fixed set, and a free identifier there is a
  // CRASH rather than a failing assertion — the v3.11.0 shape). And it is
  // STRICTLY MORE sensitive than the word count it stands in for: every edit
  // that changes the word count changes the length, and some that do not also
  // trip it. Erring towards one extra repaint is the fail-safe direction; a
  // figure that has quietly stopped being true is not.
  const briefMark = pr && pr.brief && pr.brief.present
    ? [formatAge(effectiveSave({ writtenAt: pr.brief.writtenAt || null, savedAt: pr.brief.updatedAt }).seconds),
      // v3.76.0 (F2): the FILE's clock too, as words — the fold shows it as a
      // second clock when it differs, so a hand edit that leaves the stamp
      // alone must still repaint. Words, not the raw stamp: a stamp would make
      // every two reads of one unchanged brief differ.
      formatAge(effectiveSave({ savedAt: pr.brief.updatedAt }).seconds),
      (pr.brief.text || '').length] : null;

  // ── TIER 0 IS A PANE, AND ITS FRESHNESS IS A COMPUTED READING ──────────
  //
  // The same lesson as the picker and the save strip, one block further down: a
  // no-op guard that cannot see a pane is not a guard for that pane. And this
  // pane is the one whose figures can change with NOTHING ELSE on the screen
  // moving — `freshness` is recomputed by the store on every read against the
  // file in the checkout, so a colleague's `git pull` turns six rows from
  // `fresh` to `stale`, the summary line's word changes, the Status block's
  // reading changes, and not one timestamp, byte count or work-stream has
  // moved. Without the freshness in this mark the block would go on painting
  // "fresh" over documents that had stopped being it.
  //
  // A PLAIN EXPRESSION, naming no collaborator this function does not already
  // use. `screenSignature` is LIFTED and EXECUTED against a fixed set of
  // injected functions (scripts/test-memory-truth.js §8b), so a call to a
  // foundations helper here would be a ReferenceError — a CRASH rather than a
  // failing assertion, which is the v3.11.0 shape this file warns about.
  // `formatAge` + `effectiveSave` are both in that set and are used the same
  // way `briefMark` uses them, so the age moves the mark exactly when the
  // painted words do.
  const fnd = pr && pr.foundations && typeof pr.foundations === 'object' ? pr.foundations : null;
  const fndMark = fnd
    ? [fnd.ownership || null, fnd.manifestError || null,
      (Array.isArray(fnd.orphanFiles) ? fnd.orphanFiles.length : 0),
      // v3.69.0: the source groups the strip paints, one line each.
      (Array.isArray(fnd.sources) ? fnd.sources.map((g) => [g && g.id, (g && g.label) || null,
        g && g.reachableHere === true, (g && g.documentCount) || 0, (g && g.lastRefreshAt) || null]) : null),
      (Array.isArray(fnd.documents) ? fnd.documents : []).map((d) => [
        d && d.slug, (d && d.title) || null, (d && d.role) || null,
        (d && d.freshness) || null, (d && d.bytes) || 0,
        // v3.67.0: the routing, so a change made elsewhere repaints the cell.
        d && d.readFirst === true, d && d.hidden === true,
        (d && d.commit) || null,
        // v3.69.0: where the row came from decides its word and its controls.
        d && d.source ? [d.source.kind || null, d.source.group || null, d.source.path || null] : null,
        (d && d.copiedFrom) || null,
        d && d.updatedAt ? formatAge(effectiveSave({ savedAt: d.updatedAt }).seconds) : null,
      ])]
    : null;
  // The Refresh control's own three states — absent, offered, working — each of
  // which is a different set of pixels. Stamped, so a result belonging to
  // another project cannot hold this one's paint.
  const fndActionMark = state.fnd
    ? [state.fnd.domain, state.fnd.project, !!state.fnd.busy, state.fnd.group || null, state.fnd.error || null,
      state.fnd.result ? Object.keys(state.fnd.result).map((k) => [k, state.fnd.result[k].length]) : null]
    : null;
  // ── TIER 0'S EDITOR AND ITS CHOOSER ARE PANES TOO (v3.61.0) ────────────
  //
  // Same rule as the brief editor below: only the fields that CHANGE PIXELS
  // are folded in — notably NOT the draft text, which moves on every keystroke
  // and is written straight into state without a render so the caret survives.
  // The TITLE and the SLUG are the same case and are excluded for the same
  // reason; what IS folded in is whether the slug is currently VALID, because
  // that flips Save's disabled state, and the draft's byte count, because that
  // crosses the wall.
  //
  // PLAIN EXPRESSIONS, naming no collaborator this function does not already
  // use. `screenSignature` is LIFTED and EXECUTED against a fixed set of
  // injected functions (scripts/test-memory-truth.js §8b), so a call to
  // `fndStats` or to the chooser's own helpers here would be a ReferenceError
  // — a CRASH rather than a failing assertion, the v3.11.0 shape this file
  // warns about three times. `.length` on the draft stands in for the byte
  // count for the same reason `briefMark` uses it: strictly more sensitive
  // than the figure it stands for, and one extra repaint is the fail-safe
  // direction.
  // THE FOUNDATIONS FOLD'S FORCED-OPEN TRANSIENT (v3.64.1) is a thing ON
  // SCREEN — it decides whether the documents fold paints open — and it is
  // not derivable from anything else here: an explicit close clears it while
  // `state.fndEdit` stays exactly as it was. Every writer of it already calls
  // render, so this buys the poll rather than the press; it is folded in
  // because a signature that cannot see a pane is not a guard for that pane.
  const fndForceMark = state.fndForceOpen === true;
  const fe = state.fndEdit;
  const fndEditMark = fe
    ? [fe.domain, fe.project, fe.slug || null, !!fe.isNew, !!fe.loading, !!fe.busy,
      fe.error || null, !!fe.preview, !!fe.confirmDiscard, !!fe.confirmShrink,
      !!fe.confirmDelete, !!fe.deleting, fe.importError || null,
      fe.role || null, (fe.text || '').length, (fe.title || '').length, (fe.slug || '').length]
    : null;

  // THE EDITOR IS A PANE TOO, and the same rule applies to it as to the
  // picker and the save strip: a no-op guard that cannot see a pane is not a
  // guard for that pane. Only the fields that CHANGE PIXELS are folded in —
  // notably NOT the draft text, which changes on every keystroke and is
  // written straight into state without a re-render (see wire()), exactly as
  // the Domains lifecycle form does, so that the caret survives.
  // ── STEP ③ IS A PANE, AND ITS FIGURES COME FROM A DIFFERENT READ ──────
  //
  // The same lesson as every mark above it: a no-op guard that cannot see a
  // pane is not a guard for that pane. Nothing else in this signature can see
  // `state.knowledge` — it is filled by its own request, on a different clock
  // from the project read — so the stats landing, or a later ingest moving the
  // page count, would leave step ③ painting a figure that had stopped being
  // true and the poll would skip the render that fixes it.
  //
  // THE FOUR FIELDS THE STEP ACTUALLY PAINTS, plus the domain stamp and the
  // error, and nothing else: a whole payload folded in would repaint the page
  // when `conversationCount` moved, which this step does not show.
  // `lastIngestDate` is a `YYYY-MM-DD` string, so the day-age WORD and the
  // day-freshness DOT both change exactly when it does — folding the rendered
  // age in as well would be a second copy of one fact, the same call the rail
  // rows make about their own dot.
  //
  // A PLAIN EXPRESSION, naming no collaborator this function does not already
  // use. `screenSignature` is LIFTED and EXECUTED against a fixed set of
  // injected functions (scripts/test-memory-truth.js §8b), so a call to
  // `formatDayAge` or to `renderKnowledge` here would be a ReferenceError — a
  // CRASH rather than a failing assertion, which is the v3.11.0 shape this
  // file warns about four times.
  //
  // THE STRIP'S OTHER TWO TIERS ARE NOT FOLDED IN, and that is deliberate.
  // Cell ①'s tier is cut on `facts.stale` / `facts.unreachable` / `facts.fresh`,
  // every one of which is derived from `fndMark`'s per-document freshness
  // above; cell ②'s is `freshnessTier`, which is cut on `formatAge`'s own unit
  // bands, and `savedMark` and `newestMark` already fold that word through
  // `formatAge`. Neither dot can change without something already in this
  // signature changing first — folding them in would be a second copy of one
  // fact, which is the call this function already makes about the rail's dot.
  //
  // A MAP SINCE v3.65.0, because a project draws on N wikis. Every entry is
  // folded in, keyed by its domain, so a second wiki's figures landing is a
  // change this signature can see — the whole lesson this block records, one
  // row wider. The keys are sorted so two identical sets in different
  // insertion orders produce one signature.
  const kn = state.knowledge instanceof Map ? state.knowledge : null;
  const knowledgeMark = kn
    ? [...kn.keys()].sort().map((d) => {
      const e = kn.get(d);
      return [d, e.error || null, e.gone === true,
        e.data ? [e.data.pageCount, (e.data.pageCounts || {}).entities,
          (e.data.pageCounts || {}).concepts, (e.data.pageCounts || {}).summaries,
          e.data.lastIngestDate || null, e.data.lastIngestKind || null,
          e.data.lastIngestTitle || null] : null];
    })
    : null;

  // ── THE HONESTY METER IS A PANE, AND ITS FIGURES COME FROM A THIRD READ
  //    (v3.63.0) ─────────────────────────────────────────────────────────
  //
  // The same lesson this function has now learned six times: a no-op guard
  // that cannot see a pane is not a guard for that pane. `state.capture` is
  // filled by its own request against its own clock, and nothing else in this
  // signature can see it — so the reading landing, or a session that saved
  // arriving from an agent working in another window, would leave the meter
  // painting a figure that had stopped being true and the poll would skip the
  // render that fixes it. MISS THIS AND THE STEP PAINTS A STALE FIGURE, which
  // on the one reading whose subject is honesty is worse than no reading.
  //
  // THE AGE OF THE NEWEST SESSION RIDES WITH IT, folded through `formatAge`
  // for the reason every other age here is: the mark must move exactly when
  // the PIXELS do. A raw timestamp never changes (so the row's clock would
  // freeze between bands) and a raw age in seconds changes every tick (so
  // every poll would repaint, closing the ⓘ somebody is reading).
  //
  // A PLAIN EXPRESSION, naming no collaborator this function does not already
  // use. `screenSignature` is LIFTED and EXECUTED against a fixed set of
  // injected functions (scripts/test-memory-truth.js §8b), so a call to
  // `captureFacts` or `renderCaptureMeter` here would be a ReferenceError — a
  // CRASH rather than a failing assertion, the v3.11.0 shape this file warns
  // about five times. `effectiveSave({ savedAt })` is the same borrowing
  // `briefMark` makes of a plain ISO stamp: only `.seconds` is read, and the
  // `source` it also computes is meaningless for a session and is not used.
  const cap = state.capture && state.capture.domain === state.activeDomain
    && state.capture.project === state.activeProject ? state.capture : null;
  const capData = cap && cap.data && typeof cap.data === 'object' ? cap.data : null;
  const capTotals = capData && capData.totals && typeof capData.totals === 'object'
    ? capData.totals : null;
  const capRows = capData && Array.isArray(capData.sessions) ? capData.sessions : [];
  const captureMark = cap
    ? [cap.domain, cap.project, cap.error || null,
      capData
        ? [capData.logPresent === true, capData.note || null,
          // v3.64.1: the stale-bridge flag also moves the LIMITS line under
          // the note (the legacy clause defers to the two log-limit notes and
          // not to this one), so it is a second pixel-moving fact rather than
          // a restatement of `note`.
          capData.noSessionsButSaves === true,
          capTotals
            ? [capTotals.sessions, capTotals.sessionsRead, capTotals.sessionsSaved,
              capTotals.sessionsReadNotSaved, capTotals.legacyLines, capTotals.selfTestLines]
            : null,
          capData.sessionsTruncated === true, capData.sessionsShown,
          capRows.map((r) => [r && r.sid, (r && r.client) || null, (r && r.calls) || 0,
            r && r.read === true, r && r.saved === true,
            formatAge(effectiveSave({ savedAt: (r && (r.endedAt || r.startedAt)) || null }).seconds)])]
        : null]
    : null;

  // v3.67.0: step ④ and the helper. The measurement's own figures (not its
  // stamp), the proposal's shape and ticks, the budget write in flight.
  const ss = state.sessionStart && state.sessionStart.domain === state.activeDomain
    && state.sessionStart.project === state.activeProject ? state.sessionStart : null;
  const sessionMark = ss
    ? [ss.error || null, ss.data && ss.data.bytes ? [ss.data.bytes.mcp, ss.data.bytes.hook] : null,
      ss.data && ss.data.budget ? [ss.data.budget.bytes, ss.data.budget.source] : null,
      ss.data ? ss.data.planned === true : null]
    : null;
  const pl = state.plan;
  const planMark = pl
    ? [pl.domain, pl.project, !!pl.open, pl.running || null, pl.error || null, !!pl.applying,
      pl.applyError || null, pl.estimate ? 1 : 0, pl.result ? (pl.result.proposals || []).length : null,
      pl.ticks ? Object.keys(pl.ticks).filter((k) => pl.ticks[k]).sort() : null, !!pl.budgetTick]
    : null;
  const budgetMark = [!!state.budgetSaving, state.budgetError || null,
    pr ? (pr.readingBudgetBytes === undefined ? null : pr.readingBudgetBytes) : null,
    state.startError ? [state.startError.slug, state.startError.error] : null,
    // v3.70.0: this computer's window and harness, the inline editor and a
    // refusal — each changes what step ④ paints.
    state.ctxSettings ? [state.ctxSettings.contextWindowTokens, state.ctxSettings.harnessEstimateTokens] : null,
    state.ctxEdit ? state.ctxEdit.kind : null, !!state.ctxSaving, state.ctxError || null];

  const editMark = state.briefEdit
    ? [state.briefEdit.domain, state.briefEdit.project, !!state.briefEdit.busy, state.briefEdit.error || null,
      // Preview and the unsaved-draft bar BOTH change what is on screen and
      // neither is derivable from the draft text, which is deliberately not
      // folded in here (it moves on every keystroke and is written into state
      // without a render, so that the caret survives).
      !!state.briefEdit.preview, !!state.briefEdit.confirmDiscard]
    : null;

  return JSON.stringify([
    state.activeDomain,
    state.activeProject,
    state.staleWrite,
    state.indexError,
    state.scope,
    state.machine,
    tableRows,
    wsHidden,
    savedMark,
    newestMark,
    sharedMark,
    briefMark,
    fndMark,
    fndActionMark,
    fndForceMark,
    fndEditMark,
    knowledgeMark,
    captureMark,
    sessionMark,
    planMark,
    budgetMark,
    editMark,
    // The DOMAIN rides in each row, because the rail groups by it: two
    // projects with the same name in two domains are two different rows, and
    // a signature that could not tell them apart would skip the render that
    // moves the selection between them.
    // `headline` joined the row when the rail gained its "Working on" line;
    // the freshness DOT deliberately did not, because `freshnessTier` is cut
    // on `formatAge`'s own bands and `projectMetaLine` already folds the age
    // through `formatAge` — the dot cannot change without those words changing
    // first. Folding it in as well would be a second copy of one fact.
    state.projects.map((p) => [p.domain, p.project, p.hasBrief, p.scopeCount > 0,
      p.headline || null, projectMetaLine(p)]),
  ]);
}

/**
 * Re-ask the index and reconcile the screen with it.
 *
 * Deliberately narrow: it updates the project LIST and the stale flag, and
 * touches neither the selection nor the loaded handoff. A revalidation that
 * moved the user's selection, or swapped the document they were reading,
 * would be a worse bug than the staleness it fixes.
 */
async function refreshIndex(token) {
  if (state.refreshing || state.loading) return;
  state.refreshing = true;
  const startedAt = Date.now();
  try {
    const got = await fetchIndex(token);
    if (!isCurrentMount(token) || !got) return;
    state.lastRefreshMs = Date.now() - startedAt;

    // A failed revalidation must NOT blank a list that is on screen and
    // still broadly true. Report nothing, keep what we have, try again next
    // tick — the opposite of the initial load, where an error IS the answer.
    if (got.error) return;

    state.projects = got.projects;
    state.domainsScanned = got.domainsScanned;
    state.indexError = null;

    // Has anything been written since the read that produced what is on
    // screen? Compared against the read's START time — see detailFetchedAt.
    const row = state.projects.find((p) => p.domain === state.activeDomain
      && p.project === state.activeProject);
    const wroteAt = row && row.lastWriteAt ? Date.parse(row.lastWriteAt) : NaN;
    state.staleWrite = Number.isFinite(wroteAt) &&
      state.detailFetchedAt > 0 && wroteAt > state.detailFetchedAt;

    // THE SIDEBAR IS NOT THE ONLY PANE THIS SCREEN HAS.
    //
    // Reproduced, view open on a project with two scopes, a third written
    // over MCP: the sidebar row moved to `3 scopes` and the scope picker
    // beside it still listed TWO, until the user navigated away and back.
    // Not a counting bug and not a no-op-guard misclassification — the
    // picker renders from state.projectRead, which ONLY selectProject and
    // reloadActive ever set, so no revalidation path re-asked for it. The
    // index refresh above cannot supply it: GET /api/memory carries
    // `newestScope`, never the list.
    //
    // Gated on the mark for the LIST, not the document, so this costs one
    // extra request only when the index — which is being fetched anyway —
    // has already proved something was written since the list was read. In
    // the steady state, which is nearly always, it costs nothing. That
    // matters here: the index route stats every (scope, machine) pair
    // across up to 200 domains, which is why the poll is adaptive at all.
    if (Number.isFinite(wroteAt) && state.activeProject &&
        state.scopesFetchedAt > 0 && wroteAt > state.scopesFetchedAt) {
      await refreshScopeList(token, state.activeDomain, state.activeProject);
    }

    const before = renderedSignature;
    if (screenSignature() !== before) render(token, 'idle');
  } finally {
    state.refreshing = false;
  }
}

/**
 * Bring the SCOPE PICKER up to date, and nothing else.
 *
 * Narrower than reloadActive by design. It replaces the list of what exists
 * and leaves the selection, the loaded handoff, the open folds and the
 * scroll position exactly where they are — so the v3.17.3 rule that a
 * document is never swapped under a reader is not merely respected, it is
 * unreachable from here: nothing in this function can write state.detail.
 *
 * After it runs the Reload notice reads MORE truthfully than before, not
 * less: the picker is now current, so "what is below may not be the latest"
 * is a claim about the document alone, which is exactly what it says.
 *
 * NOTHING SELECTED has two cases. A project that had NO save when it was read
 * takes its first one, list and document together (v4.22.0: the page said
 * "No save yet" until the person left it and came back). Otherwise a read is
 * still out or failed, and nothing is adopted.
 *
 * One case where the fresh list is deliberately NOT adopted:
 *
 *   · THE SELECTED SCOPE IS GONE. A save can only add, so this needs a
 *     directory removed out of band — but adopting then would leave the
 *     picker unable to show state.scope, and it would silently
 *     display some other scope's name over this scope's handoff. Keeping the
 *     old list leaves the two consistent, and Reload (which re-picks
 *     deliberately) is the right way out.
 *
 * Never throws, and a failed read changes nothing: keep what is on screen
 * and try again on the next tick, the same rule refreshIndex follows.
 */
async function refreshScopeList(token, domain, project) {
  const startedAt = Date.now();
  const key = keyOf(domain, project);
  // v4.22.0 (C1 F2): no save was there when the project was read, so there is no document a reader could lose.
  const first = !state.scope && !state.detail && !!state.projectRead && !(state.projectRead.scopes || []).length;
  const read = await fetchState(domain, project, first ? { open: 'newest', as: 'project' } : {}, token);
  if (!isCurrentMount(token) || activeKey() !== key) return;
  if (!read.data) return;
  if (first && (read.data.scopes || []).length) {
    // The first handoff goes on screen as it would on arrival; the poll's own paint (it waits while the person
    // types or a list is open) shows it.
    forgetProject(domain, project);
    state.staleWrite = false;
    const applied = applyProjectRead(read.data, startedAt);
    if (!applied.opened && applied.pick) {
      await loadScope(applied.pick.scope, applied.pick.machine || null, token, { deliberate: false, keepDetail: true });
    }
    return;
  }
  if (!state.scope) return;
  const names = (read.data.scopes || []).map((s) => s.scope);
  if (!names.includes(state.scope)) return;
  state.projectRead = read.data;
  state.scopesFetchedAt = startedAt;
  // This path proves the project's work-stream list has MOVED since the cached
  // copy was taken, and it cannot replace that copy itself — its read carries
  // no `open`, so an entry written from here would be unadoptable anyway.
  // Dropping it is the honest outcome: a later return to this project pays one
  // request rather than painting a list this function has just proved wrong.
  forgetProject(domain, project);
}

/**
 * Re-read the ACTIVE project, keeping the user where they are.
 *
 * Two requests, and only ever on an explicit click. It refreshes the scope
 * list (so a scope written since arrival appears in the picker — otherwise
 * reloading the document would leave the picker still claiming the old set)
 * and then re-reads the scope the user was actually looking at, rather than
 * snapping back to the newest one the way selectProject does.
 */
async function reloadActive(token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!project) return;
  const key = keyOf(domain, project);
  const wantScope = state.scope;
  // ONLY a machine the user DELIBERATELY picked, which is what a non-null
  // `state.machine` means: the machine picker's handler is the one place that
  // writes it, and every other path into loadScope passes null on purpose.
  //
  // THIS USED TO READ `state.detail ? state.detail.machine : state.machine`,
  // and that one expression is the reported bug. On arrival selectProject
  // opens a pair it chose rather than one the user did — it passes
  // `{deliberate: false}`, so `state.machine` stays null and the machine that
  // came back sits only in `state.detail.machine`; reading it back here turned
  // that resolution into a pin the user never asked for, permanently, from
  // the first successful load. When a later save landed in a DIFFERENT
  // machine folder — which a hostname flap produces, see working-state.js
  // D10 — Reload re-read the older folder, withdrew the stale notice and
  // changed nothing on screen. Refresh shares this call and was equally
  // inert. Observed as a view four hours out of date beside a save twelve
  // minutes old.
  //
  // The v3.17.3 rule is not weakened, it is honoured more exactly: a
  // document is never swapped under a reader BY THE POLL, and a machine the
  // reader actually chose is still never taken away. What moves is only the
  // case where nobody chose anything and the user has just clicked the
  // control whose entire meaning is "show me the current one".
  //
  // NOT the same as the journal's "show more", which passes
  // `state.detail.machine` DELIBERATELY: that is pagination over the
  // document in front of you, so re-resolving there really would swap whose
  // history you are part-way through reading. Two call sites, two meanings —
  // do not unify them.
  const wantMachine = state.machine;

  // RELOAD MEANS "MY COPY IS STALE". Every cached read for this project goes,
  // before the first request rather than after the last: a cache hit inside
  // this call, or one served to a project switch that happens while it is in
  // flight, would make the one control whose entire meaning is "go and look
  // again" inert — which is the defect this button exists to answer.
  forgetProject(domain, project);
  // audit B1: Reload refreshes the NEWEST pair too (the Now card's own read).
  state.nowDetail = null;
  state.nowFailed = null;

  state.detailFetchedAt = Date.now();
  // Both reads below start now, so both marks move together here.
  state.scopesFetchedAt = state.detailFetchedAt;
  state.staleWrite = false;
  state.detailLoading = true;
  render(token);

  const read = await fetchState(domain, project, {}, token);
  if (!isCurrentMount(token) || activeKey() !== key) return;
  state.projectRead = read.data;
  state.detailError = read.error;

  const scopes = (read.data && read.data.scopes) || [];
  if (!scopes.length) {
    state.detail = null;
    state.scope = null;
    state.machine = null;
    state.detailLoading = false;
    render(token);
    return;
  }
  // Keep the user's scope if it still exists; otherwise fall back to the
  // freshest, which is what selectProject would have chosen anyway — and
  // "freshest" means the same thing in both places or the claim is empty, so
  // this takes the head of `workStreamOrder` rather than `scopes[0]`, for the
  // reasons written out at that call site.
  if (scopes.some((s) => s.scope === wantScope)) {
    await loadScope(wantScope, wantMachine, token);
    return;
  }
  const pick = workStreamOrder(scopes)[0];
  await loadScope(pick.scope, pick.machine || null, token, { deliberate: false });
}

// ══════════════════════════════════════════════════════════════════════════
// THE HANDOFF FROM ANOTHER VIEW — one project, once (P1-10)
// ══════════════════════════════════════════════════════════════════════════
//
// ── THE PROBLEM ─────────────────────────────────────────────────────────
// `navigate()` takes ONE argument — a view name, no parameters — and this
// view's arrival path picks the domain by SAVE RECENCY and then the project
// from a remembered-per-domain map. A project created a second ago has no
// saves, so it loses the recency question outright: "Open in Agent memory"
// after a create would land on whichever project last had an agent write to
// it, which is a navigation that works most of the time. That is the worst
// property a navigation can have, and it is why writing the remembered map
// was rejected as the cheap fix.
//
// ── WHY A MODULE VARIABLE IS THE RIGHT ANSWER, NOT A STOPGAP ────────────
// Three properties, and each one is the reason a more obvious option was not
// taken:
//
//   · IT CANNOT GO STALE, because it is CLEARED ON READ. A parameter left in
//     `localStorage` would re-open a project the owner had navigated away from
//     three days later; this survives exactly one arrival.
//   · IT NEEDS NO STORAGE. No new key, and nothing to migrate or forget.
//   · IT LEAVES `initialPick` PURE. The decision function keeps its whole
//     suite and its whole contract; this is consulted BEFORE it, so the
//     ordinary arrival is byte-identical to what it was.
//
// The alternative — `navigate(name, params)` — is the correct long-term shape
// and touches the shell's single navigation chokepoint and every call site's
// assertions. It is not this release's work.
//
// ── THE HAZARD THIS SHAPE RESPECTS ──────────────────────────────────────
// `wire()` in this file is LIFTED by brace-matching and EXECUTED against a
// hand-written stub set in scripts/test-agent-instructions.js, so a free
// identifier named inside it is a CRASH there rather than a failing assertion.
// This function is named inside `loadIndex` only — never `wire()` — and the
// WRITER is views/domains.js, which calls the export.
let pendingProject = null;

/**
 * ASK THIS VIEW TO OPEN ONE PROJECT ON ITS NEXT ARRIVAL.
 *
 * Called by views/domains.js immediately before `navigate('memory')`, so the
 * mount that follows consumes it. Both names are required: a request naming
 * only a project would have to guess the domain, which is the ambiguity
 * `list_projects` refuses to guess at one layer down.
 *
 * Exported rather than reached for, and consumed rather than read, so there is
 * exactly one writer, one reader and no lifetime longer than one navigation.
 */
export function requestProject(domain, project, opts) {
  const d = String(domain == null ? '' : domain).trim();
  const p = String(project == null ? '' : project).trim();
  // e2e M6 (v4.3.0 fix round): `{connect: true}` opens the ONE connect flow
  // on arrival — on this project, or on whichever project the arrival opens
  // when the caller names none (the first-run guide, Settings › MCP bridge).
  const connect = !!(opts && opts.connect === true);
  if (!d || !p) { pendingProject = connect ? { domain: null, project: null, connect: true } : null; return; }
  pendingProject = connect ? { domain: d, project: p, connect: true } : { domain: d, project: p };
  // v4.12.0 (C-14): Home's "Fix it in Next session ›" lands on that
  // project's Next session with its needs home in view and focused.
  // v4.18.0 (contract §6 needs fix target): Home's "Review…" names a TASK — the
  // arrival opens the Tasks tab and that task's drawer, focus in the drawer.
  const task = opts && typeof opts.task === 'string' && /^T-\d{3,}$/.test(opts.task) ? opts.task : null;
  // v4.19.0: and a Team need names the change by the wrong person (`held`) or the request to plan (`plan`).
  const held = opts && typeof opts.held === 'string' && /^\d{1,12}-[0-9a-f]{8}$/.test(opts.held) ? opts.held : null;
  const plan = !!(opts && opts.plan === true);
  pendingNeedsFocus = opts && opts.needs === true ? { domain: d, project: p, ...(task ? { task } : {}), ...(held ? { held } : {}), ...(plan ? { plan } : {}) } : null;
}

/** C-14: a project to open on Next session's needs home, once. */
let pendingNeedsFocus = null;

/**
 * C-1 · C-2 — THE COMPUTERS' FRIENDLY NAMES (GET /api/computers, local, no
 * network). Read once per mount and after a rename; until it answers (or on
 * a server without the route) the page names computers as before.
 */
let computersRead = null;
let computersAsked = false;
export function prjComputerNames() { return computerNameMap(computersRead); }
export function prjComputersRaw() { return computersRead; }
let computersInFlight = null;
/** GET /api/computers, shared by Projects and Home (one read, kept). */
export function loadComputers(force) {
  if (computersRead && !force) return Promise.resolve(computersRead);
  if (computersInFlight && !force) return computersInFlight;
  computersInFlight = fetch('/api/computers').then((r) => (r.ok ? r.json() : null)).then((d) => {
    computersInFlight = null;
    if (d && d.ok === true) computersRead = d;
    return computersRead;
  }).catch(() => { computersInFlight = null; return computersRead; });
  return computersInFlight;
}
function maybeLoadComputers(token, force) {
  if (computersAsked && !force) return;
  computersAsked = true;
  loadComputers(force).then((d) => { if (d && isCurrentMount(token)) render(token, 'idle'); });
}

/**
 * "This computer: ‹name› · Rename · N computers" (C-1) — shared/computer-name.js
 * draws it and owns its drawer (e1); imported statically since the v4.12.0
 * integration (the lazy load of the package build is retired).
 */
export function thisComputerLineHtml(computers, idPrefix, showCount) {
  if (!computers || computers.ok !== true || !computers.thisComputer) return '';
  return thisComputerLine({ computers, idPrefix, showCount });
}
export function wireThisComputerLineIn(root, onSaved, token) {
  if (!root) return;
  // The mount token is what lets the shell open the drawer (guardMountToken);
  // without it Rename was a dead button (audit M1).
  wireThisComputerLine(root, { onSaved, token });
}

/**
 * THE REQUEST, IF THERE IS ONE, AND ONLY ONCE.
 *
 * Clearing here — at the READ, not at the use — is what makes the staleness
 * argument hold: whatever `loadIndex` then does with it, including deciding it
 * names a project this index does not have, the request is spent.
 */
function takePendingProject() {
  const want = pendingProject;
  pendingProject = null;
  return want;
}

/** The project to open on arrival, from `state.projects`: an explicit
 *  request first, then the project that was open when the user left, then
 *  initialPick. `want` is the consumed request (or null). */
function arrivalPick(want, wantAgain) {
  const w = want || wantAgain || null;
  const asked = w && Array.isArray(state.projects)
    ? state.projects.find((r) => r && r.domain === w.domain && r.project === w.project)
    : null;
  const back = !asked && lastOpened && Array.isArray(state.projects)
    ? state.projects.find((r) => r && r.domain === lastOpened.domain && r.project === lastOpened.project)
    : null;
  return asked || back || initialPick(state.projects, readRememberedProjects());
}

async function loadIndex(token) {
  const gate = loadGate;                 // capture: the next mount replaces it
  // ── THE DOMAIN LIST, IN PARALLEL AND UNAWAITED (v3.65.0) ─────────────
  // It is needed by the rail (the identity colour is the domain's place in
  // THIS list) and by step ③'s picker, and it is independent of the index —
  // so it goes out beside it rather than behind it, and a slow answer never
  // delays the first paint. Its own arrival renders; until then the rail
  // falls back to its local order.
  loadDomainList(token).catch((err) => reportAsyncMountFailure(token, err));
  // ── A RETURN PAINTS WHAT IT ALREADY HAS (v4.5.1, see `lastIndex`) ──────
  // The pick is made now, from the kept index, by the same rule as below, and
  // selectProject paints it from `readCache` in this task (it renders before
  // its first await) while its own read revalidates it.
  let seededPick = null;
  let want = null;
  // No `typeof` guard (audit M3): a suite that lifts this function gives it
  // `seedFromLastIndex` and `lastIndex`, or fails loudly.
  const seeded = seedFromLastIndex(state, lastIndex);
  if (seeded) {
    want = takePendingProject();
    seededPick = arrivalPick(want);
    if (seededPick) {
      selectProject(seededPick.domain, seededPick.project, token)
        .catch((err) => reportAsyncMountFailure(token, err));
    } else {
      render(token);
    }
  }
  const got = await fetchIndex(token);
  if (!isCurrentMount(token)) return;
  if (got) {
    state.projects = got.projects;
    state.domainsScanned = got.domainsScanned;
    state.indexError = got.error;
    if (!got.error) {
      const keptList = !state.domainListSeeded && Array.isArray(state.domainList);
      lastIndex = { projects: got.projects, domainsScanned: got.domainsScanned,
        domainList: keptList ? state.domainList : (lastIndex && lastIndex.domainList),
        domainIdentity: keptList ? state.domainIdentity : (lastIndex && lastIndex.domainIdentity),
        domainListReadonly: keptList ? state.domainListReadonly : (lastIndex && lastIndex.domainListReadonly) };
    }
  }
  if (seeded) {
    // The revalidation's end: the gate is settled (no loader was ever up),
    // and the page is repainted only when what it shows has changed — or
    // the project to open has (the one open is gone, say).
    settleGate(gate, () => { state.loading = false; });
    const pick = arrivalPick(null, want);
    const same = !!(pick && seededPick && pick.domain === seededPick.domain && pick.project === seededPick.project);
    if (pick && !same) await selectProject(pick.domain, pick.project, token);
    else if (!pick && seededPick) { state.activeDomain = null; state.activeProject = null; render(token); }
    else if (screenSignature() !== renderedSignature) render(token, 'idle');
    if (want && want.connect === true && isCurrentMount(token)) connectInSetup();
    return;
  }

  want = takePendingProject();
  // ── THE HANDOFF IS CONSULTED BEFORE THE ORDINARY DECISION (P1-10) ──────
  // And it is VERIFIED against the index rather than trusted: a project
  // created a moment ago should be in this list, but if the create succeeded
  // and the index read raced it, opening a project that is not there would
  // paint an error under a name nothing can answer about. When the row is
  // missing the ordinary arrival takes over — the owner lands somewhere real,
  // which is a worse answer than the one they asked for and a much better one
  // than a broken screen.
  const asked = want && Array.isArray(state.projects)
    ? state.projects.find((r) => r && r.domain === want.domain && r.project === want.project)
    : null;
  // THE PROJECT THAT WAS OPEN WHEN THE USER LEFT, if it still exists — before
  // recency, after an explicit request. See `lastOpened`.
  const back = !asked && lastOpened && Array.isArray(state.projects)
    ? state.projects.find((r) => r && r.domain === lastOpened.domain
      && r.project === lastOpened.project)
    : null;
  const pick = asked || back || initialPick(state.projects, readRememberedProjects());

  settleGate(gate, () => {
    state.loading = false;
    render(token);
  });

  if (pick) await selectProject(pick.domain, pick.project, token);
  if (want && want.connect === true && isCurrentMount(token)) connectInSetup();
}

/**
 * Which project to open on arrival.
 *
 * TWO STEPS, and the order is the point.
 *
 *   1. THE DOMAIN IS CHOSEN BY RECENCY — the domain holding the freshest
 *      save, which is nearly always the one the user just came from. Not by
 *      list order, which is alphabetical and would open on whatever happens
 *      to sort first.
 *   2. THE PROJECT WITHIN IT IS CHOSEN BY MEMORY — the last project the user
 *      looked at in that domain, if it still exists. Only when there is no
 *      remembered one does recency decide again.
 *
 * That second step is what "remembers the last project per domain" means,
 * and it is deliberately not global: remembering ONE project across all
 * domains would send a user who just saved in `articles` to a project in
 * `clients` because that is where they were yesterday. The domain question
 * has a fresh, factual answer every time; the project question does not.
 *
 * A project with nothing saved is still selectable — "nothing saved yet" is
 * a real answer worth being able to ask for — so the final fallback is the
 * first row rather than nothing.
 *
 * Pure, and exported through __testing: it is the only part of the arrival
 * path that makes a decision, and the rest of loadIndex is I/O.
 */
export function initialPick(projects, remembered) {
  const rows = Array.isArray(projects) ? projects.filter(Boolean) : [];
  if (!rows.length) return null;
  // The newest SAVE (the agent's clock), never the file that reached this disk last (v4.22.0, B2 F2).
  const at = (p) => Date.parse(p.writtenAt || '') || Date.parse(p.lastWriteAt || '') || 0;
  const freshest = rows.reduce((a, b) => (at(b) > at(a) ? b : a));
  const domain = freshest.domain;
  const want = remembered && typeof remembered === 'object' ? remembered[domain] : null;
  if (want) {
    const hit = rows.find((p) => p.domain === domain && p.project === want);
    if (hit) return hit;
  }
  return freshest;
}

/**
 * OPEN A PROJECT — one request, one code path, and no blank column.
 *
 * ── THE REPORT, AND WHAT WAS MEASURED ────────────────────────────────────
 * *"When you go from project to project, the main content of the project is
 * loaded on the right side with some delay — not good UX, missing
 * transitions."* Reproduced in a browser on a real store (four projects, up
 * to 22 work-streams). The shipped path cost, per switch:
 *
 *   · THREE requests — the index, the project's scope list, and then the
 *     scoped read, the last two strictly in series because the third's URL
 *     is not knowable until the second has answered;
 *   · TWO whole-column repaints, the FIRST of them of an empty column;
 *   · a main column that collapsed 3,821px -> **215px** for a frame and then
 *     jumped back, which is what the eye reads as "delay" at 30 ms.
 *
 * Going BACK to a project you had just left cost exactly the same as arriving
 * at it for the first time, although nothing about it had changed.
 *
 * ── THE THREE THINGS THAT CHANGED ────────────────────────────────────────
 *
 *  1. ONE ROUND TRIP. `GET …?open=newest` answers with the work-stream index
 *     AND the pair the table puts first, picked SERVER-SIDE by the same order
 *     rule this view sorts the table by (src/routes/memory.js's
 *     `tableFirstPair`, pinned against `workStreamOrder`). The second request
 *     is gone in the ordinary case — and is still there as a fallback, taken
 *     whenever the server did not answer `open` (an older build) or answered
 *     with a pair this view would not have put first. The view keeps the
 *     decision; the server only offers it the answer in advance.
 *
 *  2. A CACHE, so a return trip costs nothing visible. See `readCache`.
 *
 *  3. NO EMPTY COLUMN. When there is nothing cached the first paint is a
 *     SKELETON built from the index row this view already holds — the real
 *     "Working on" line and the real last-saved reading, with the table and
 *     the brief reserved at their approximate heights — so the click is
 *     acknowledged in its own frame and the column never collapses. See
 *     `renderProjectSkeleton`.
 *
 * WHAT IS UNCHANGED, DELIBERATELY. `loadScope` still drops `state.detail`
 * before painting on the paths that go through it, because showing the old
 * machine list and the old handoff under a new scope's label is a wrong
 * answer stated confidently. This function no longer NEEDS that path in the
 * ordinary case — it never paints a half-resolved project at all.
 */
async function selectProject(domain, project, token, opts = {}) {
  state.agentsHere = false;
  const key = keyOf(domain, project);
  const changed = state.activeDomain !== domain || state.activeProject !== project;
  state.activeDomain = domain;
  state.activeProject = project;
  // v4.16.1: Setup's Agents' brain section follows the project chosen here.
  if (changed && typeof document !== 'undefined' && typeof CustomEvent === 'function') { try { document.dispatchEvent(new CustomEvent('curator:viewed-project')); } catch { /* never blocks */ } }
  lastOpened = { domain, project };
  // A pending edit belongs to the project it was opened on. Switching
  // project abandons it — silently, because there is nothing to save: the
  // draft was never sent, and carrying it onto another project's brief is
  // the one outcome that could destroy something.
  state.briefEdit = null;
  // v3.75.0: a half-asked "Delete work-stream?" belongs to its project too.
  state.wsDelete = null;
  // Same rule, same reason: a copy confirmation is about the project it was
  // pressed on. The stamp on `state.copied` would already stop it rendering
  // here, but leaving it set would make it reappear the moment the user came
  // back — an acknowledgement that outlives the click.
  state.copied = null;
  rememberProject(domain, project);
  state.detailError = null;
  state.journalLimit = JOURNAL_PAGE;
  // A window opened on one project says nothing about the next. Reset with the
  // journal's page size and for the same reason: both are "how much of this
  // list have I asked to see", and the answer does not travel.
  state.wsWindow = WS_WINDOW;
  state.staleWrite = false;

  // ── A PROJECT ALREADY READ PAINTS IN THIS FRAME ───────────────────────
  //
  // An entry is ADOPTED only when it can paint the WHOLE screen on its own —
  // index and opened pair together. One that cannot (a payload from a server
  // that does not answer `open`) is treated as a miss rather than half-used,
  // so there is exactly one path that resolves a pair and one place it can go
  // wrong.
  const pKey = cacheKeyProject(domain, project);
  const hit = cacheGet(pKey);
  const fromCache = !!(hit && applyProjectRead(hit.data, hit.at).opened);
  // ── THE CHOSEN WIKIS, AT THE CALL SITE (v3.65.0, P10) ────────────────
  // NOT inside `applyProjectRead`: that function is lifted by brace-matching
  // and executed against a fixed set of injected collaborators, so a new free
  // identifier in its body is a ReferenceError — a CRASH rather than a
  // failing assertion. The v3.64.0 lesson, applied: a new free variable goes
  // at the CALL SITE. There are two (a cache hit here, a fresh read below)
  // and each asks with what it just applied.
  if (fromCache && state.projectRead && Array.isArray(state.projectRead.knowledgeDomains)
    && state.projectRead.knowledgeDomains.length) {
    loadKnowledge(state.projectRead.knowledgeDomains, token)
      .catch((err) => reportAsyncMountFailure(token, err));
  }
  if (!fromCache) {
    state.projectRead = null;
    state.detail = null;
    state.scope = null;
    state.machine = null;
    state.detailLoading = true;
    // The START of the read that is about to produce what goes on screen.
    // Conservative on purpose: a write landing mid-fetch is reported as
    // stale, which costs one reload the user did not strictly need, rather
    // than leaving a stale document presenting itself as current.
    state.detailFetchedAt = Date.now();
    // The one read below produces the scope list as well as the handoff, so
    // the picker's mark starts here too. Set before the await, like its
    // sibling, so a write landing mid-fetch is reported rather than missed.
    state.scopesFetchedAt = state.detailFetchedAt;
  }
  // ── STEP ③'s FIGURES, ASKED FOR BEFORE THE FIRST PAINT (v3.62.0) ─────
  // Deliberately NOT awaited, and deliberately BEFORE the render: an async
  // function runs synchronously up to its first await, and `loadKnowledge`'s
  // cache-hit arm has none — so moving between two projects of one domain
  // paints step ③ filled on the frame the click lands, and only a genuine
  // miss costs a second paint.
  //
  // WITH THE CONTAINING DOMAIN, WHICH IS THE STORE'S OWN DEFAULT. The chosen
  // set rides on the project read and has not landed yet at this point, so
  // this asks for the one wiki that is right unless the owner has chosen
  // otherwise; `applyProjectRead` asks for the rest the moment it knows.
  loadKnowledge([domain], token, { maxAgeMs: KNOWLEDGE_SELECT_MAX_AGE_MS })
    .catch((err) => reportAsyncMountFailure(token, err));
  // ── AND THE HONESTY METER'S, FOR THE SAME REASON (v3.63.0) ──────────
  // Not awaited and BEFORE the render, exactly like its sibling above: an
  // async function runs synchronously up to its first await and
  // `loadCapture`'s cache-hit arm has none, so returning to a project
  // already read paints the meter on the frame the click lands. Its key is
  // the PAIR rather than the domain, because the reading is per project.
  // v3.72.1: and RE-ASKED on every (re)select (maxAgeMs 0) — the cached
  // figure paints at once, and a newer one repaints when it lands (F2).
  loadCapture(domain, project, token, { maxAgeMs: 0 })
    .catch((err) => reportAsyncMountFailure(token, err));
  render(token);

  // A user-initiated selection is the cheapest honest moment to re-ask the
  // index: the detail fetch below is happening anyway, so the two land
  // together and the sidebar row cannot contradict the picker it sits next
  // to. NOT done for the initial pick, which loadIndex just fetched.
  if (opts.revalidateIndex) {
    refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
  }

  // ── THE ONE READ ──────────────────────────────────────────────────────
  //
  // It is the FIRST FILL on a miss and a background REVALIDATION on a hit,
  // and it is deliberately the same request either way: two code paths that
  // must agree about what a project read looks like is how the two would
  // drift.
  const startedAt = Date.now();
  // ── `as: 'project'` IS LOAD-BEARING (v3.62.0, D-G) ────────────────────
  // `GET /:domain/projects` is the PROJECT LIST, and a domain literally named
  // `projects` — the maintainer's own — collides with it: Express matches the
  // list route first and this view gets a payload with no `scopes` in it. The
  // route disambiguates on `?as=project`, which falls through to
  // `GET /:domain/:project`; an unmarked call is byte-identical to every call
  // shipped before it, and any other value is a 400.
  const read = await fetchState(domain, project, { open: 'newest', as: 'project' }, token);
  // STALE-DROP. A reply for a project the user has already left is discarded
  // at the point of use, not merely guarded at the point of render: it must
  // never be written into state at all, or the next render would paint one
  // project's document under another project's header.
  if (!isCurrentMount(token) || activeKey() !== key) return;

  if (!read.data) {
    // A FAILED REVALIDATION CHANGES NOTHING — the same rule refreshIndex
    // follows. What is on screen is still broadly true; report the error only
    // when there is nothing on screen for it to contradict.
    if (!fromCache) {
      state.detailError = read.error;
      state.detailLoading = false;
      render(token);
    }
    return;
  }

  cachePut(pKey, read.data, startedAt);

  // AN IDENTICAL REVALIDATION COSTS NO RENDER AT ALL. The same discipline
  // `screenSignature` applies to the poll: a repaint that changes no pixel
  // still closes an open ⓘ panel and churns focus.
  if (fromCache && payloadSignature(read.data) === payloadSignature(hit.data)) return;

  const applied = applyProjectRead(read.data, startedAt);
  // THE SECOND CALL SITE — see the first, on the cache-hit path above. The
  // chosen wikis ride on the project read and this is the first moment the
  // real set is known; `loadKnowledge` is cached per domain, so the
  // containing domain asked for before the first paint costs nothing here.
  if (Array.isArray(read.data.knowledgeDomains) && read.data.knowledgeDomains.length) {
    loadKnowledge(read.data.knowledgeDomains, token)
      .catch((err) => reportAsyncMountFailure(token, err));
  }
  render(token);
  if (!applied.opened && applied.pick) {
    // The fallback: an older server, or one that picked a pair this view would
    // not have put first. `{deliberate: false}` because the user chose nothing
    // here — see loadScope.
    await loadScope(applied.pick.scope, applied.pick.machine || null, token, { deliberate: false });
  }
}

/**
 * Put ONE project payload on screen — the index half and the pair it opened.
 *
 * Writes state and returns what the caller still has to do; it never renders,
 * because both of its callers know something it does not about whether this is
 * the paint or the revalidation.
 *
 * `at` is when the read that produced `data` was ISSUED, and it becomes both
 * freshness marks. On a cache hit that is a time in the past, deliberately:
 * the Reload offer then appears for a save that landed while the entry sat in
 * the Map, which is the fail-safe direction. Stamping a cached paint with
 * `now` would make the screen claim it had just read a document it had not.
 *
 * @returns {{opened: boolean, pick?: object}} `opened` false means the caller
 *          must still read the pair named by `pick`.
 */
function applyProjectRead(data, at) {
  state.projectRead = data;
  state.detailError = null;
  state.detailFetchedAt = at;
  state.scopesFetchedAt = at;

  const scopes = (data && data.scopes) || [];
  if (!scopes.length) {
    state.detail = null;
    state.scope = null;
    state.machine = null;
    state.detailLoading = false;
    return { opened: true };
  }

  // THE PAIR THIS OPENS IS THE ONE THE TABLE PUTS FIRST, and that is not what
  // the store hands back.
  //
  // ── THE DEFECT (v3.56.0) ───────────────────────────────────────────────
  // (v3.74.0, audit G6: the store now orders pairs by the AGENT'S `writtenAt`
  // with an mtime fallback, so the defect below is fixed at the source too.
  // `workStreamOrder` stays the pick because the two still differ on TIES —
  // see `tableFirstPair` in src/routes/memory.js — and the table paints this
  // order.)
  // This read `scopes[0]` — the store's own order, which WAS mtime — on the
  // stated grounds that it resolves to the same pair the route's
  // `scope=latest` would. Both are true and both are the wrong clock. **git
  // sets mtime to the moment it wrote the file locally**, so on every synced
  // machine (and on any copied store) mtime says "when this checkout landed"
  // while the table, the dot and the words all read the AGENT'S clock through
  // `effectiveSave`. Measured on a copied 16-pair store: the mtime-first pair
  // was the agent-OLDEST, so the page opened on a two-week-old handoff under a
  // first row reading "5 hr ago", the window STRETCHED to keep that open row
  // visible (all sixteen rows, no "Show more" footer), and the Status block —
  // which the route computes on the agent clock — named a different, fresher
  // work-stream two blocks above. One screen, two clocks, three disagreements.
  //
  // `workStreamOrder` is the order the table PAINTS, so its head is the row the
  // user sees first and the one `wsShownCount` needs no stretch to reach.
  //
  // ── AND WHY THE SERVER'S ANSWER IS CHECKED RATHER THAN TRUSTED ─────────
  // `?open=newest` asks the route to pick by the SAME rule, so in the ordinary
  // case the two agree and the second request is gone. They are still compared
  // here, on the PAIR — scope AND machine, because the table marks its open row
  // off `state.detail` and naming only the scope would let a different copy of
  // it be highlighted far down the list. A disagreement is not an error and is
  // not reported as one: the view falls back to reading the pair IT chose,
  // which is exactly what it did before this option existed. The fallback is
  // also what an older server gets, and what a `null` open (a project whose
  // inner read failed) gets.
  const pick = workStreamOrder(scopes)[0];
  const pre = data && data.open;
  if (pre && pre.scope === pick.scope && (pre.machine || null) === (pick.machine || null)) {
    state.scope = pick.scope;
    // NOT `pick.machine`. `state.machine` means "a machine the USER picked",
    // and nobody picked this one — the same `{deliberate: false}` contract
    // loadScope documents, applied at the site that no longer calls it.
    state.machine = null;
    state.detail = pre;
    state.detailLoading = false;
    return { opened: true };
  }

  state.scope = null;
  state.machine = null;
  state.detail = null;
  state.detailLoading = true;
  return { opened: false, pick };
}

/**
 * Read one (scope, machine) pair and put it on screen.
 *
 * `opts.deliberate === false` REQUESTS the machine without RECORDING it as a
 * choice. The distinction is the whole of the v3.34.0 defect: `state.machine`
 * means "a machine the user picked", and `reloadActive` re-resolves to the
 * newest copy precisely when it is null. The default open (selectProject, and
 * reloadActive's own fallback) names a machine so the pair it opens is the pair
 * it ranked — but nobody chose it, so a later save into a DIFFERENT machine
 * folder must still be what Reload finds. A row press and the machine picker
 * pass no opts and are recorded, because there the pair IS the user's.
 *
 * ── `opts.reader === true` — THE PRESS OPENED AN OVERLAY ────────────────
 * Reported from production: *"accessing the scopes is not fluent and feels
 * buggy."* Measured: a row press repainted the whole main column TWICE
 * underneath the reader — once into an EMPTY column (this function drops
 * `state.detail` and renders before its fetch) and once with the result.
 *
 * Under `reader`, neither happens. The previous pair stays on screen for the
 * length of the fetch — there is no new label above it claiming to describe it,
 * because the document the user is reading is in the overlay — and the arrival
 * is applied by `patchOpenPair`, four targeted DOM writes rather than a
 * `setMain`. The full-render fallback is taken whenever any of that function's
 * preconditions does not hold, so the screen is never left half-updated.
 *
 * ── `opts.cache === true` — MAY THIS READ COME OUT OF THE MAP? ─────────
 * Opt-IN, not opt-out, and the reason is `reloadActive`: the whole meaning of
 * that button is "my copy is stale, go and look again", and a cache hit there
 * would make it inert. Only the row press asks for it. A paginated read (a
 * journal "show more") is never cached at all — the payload is a different
 * page size under the same pair, and one key cannot mean two page sizes.
 */
async function loadScope(scope, machine, token, opts = {}) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  const key = keyOf(domain, project);
  state.scope = scope;
  state.machine = opts.deliberate === false ? null : machine;

  const q = { scope };
  if (machine) q.machine = machine;
  if (state.journalLimit !== JOURNAL_PAGE) q.journalLimit = String(state.journalLimit);
  // Only the DEFAULT journal page is cacheable — see the header.
  const sKey = state.journalLimit === JOURNAL_PAGE
    ? cacheKeyScope(domain, project, scope, machine) : null;
  const hit = (opts.cache && sKey) ? cacheGet(sKey) : null;

  if (hit) {
    state.detail = hit.data;
    state.detailError = null;
    state.detailLoading = false;
    // The read's own time, not now. Same rule as applyProjectRead: a cached
    // paint must not claim to have just read the file.
    state.detailFetchedAt = hit.at;
    if (opts.reader) patchOpenPair(token); else render(token);
  } else if (!opts.reader && !opts.keepDetail) {
    // Drop the previous scope's read before painting: keeping it would render
    // the OLD machine list and the OLD handoff under the NEW scope's label for
    // the duration of the fetch, which is a wrong answer stated confidently.
    state.detail = null;
    state.detailLoading = true;
    render(token);
  }
  // ── `keepDetail`: THE SAME PAIR, MORE OF IT (v3.65.0) ─────────────────
  //
  // THE DEFECT, and it is the maintainer's: *"below Recent saves there is
  // another report card, '24 recorded', and you can Show more, and if I click
  // Show more I'm dropped at the top of the recent saves, which is not good
  // UX."* The mechanism, read from code and then measured in a browser: this
  // function's uncached branch nulls `state.detail` and renders BEFORE the
  // fetch; `renderJournal` opens with `if (!d || !d.journal) return ''`, so
  // the fold the user is reading DISAPPEARS for the whole round trip, the
  // column shrinks, `main.main` clamps its `scrollTop` to the new maximum,
  // and the taller content comes back under a reader who is now above where
  // they were. `restoreFocus` then focuses `#mem-fold-journal` with
  // `preventScroll: true`, so nothing brings the viewport back either.
  //
  // TWO CONTROLS WERE MEASURED so the next reader does not chase the wrong
  // thing: a full `render()` alone does NOT reset scroll, and a work-stream
  // row press goes through `patchOpenPair` and moves neither height nor
  // scroll. The SHRINK is the whole mechanism.
  //
  // So the fix is one word: do not empty the pane you are about to refill.
  // "Show more" is not a scope change — it is the SAME (scope, machine) with
  // a larger `journalLimit` — so the drop-before-paint rule that protects a
  // scope SWITCH from showing the old handoff under the new label has nothing
  // to protect here. The precedent is `showMoreWorkStreams`, which appends in
  // place and renders nothing at all; this keeps the render (the journal's
  // rows, its foot and its summary all move) and only stops the blank frame.
  //
  // A FAILED read still clears the fold, exactly as before: `state.detail` is
  // assigned the answer below whatever this flag said.

  const startedAt = Date.now();
  const read = await fetchState(domain, project, q, token);
  if (!isCurrentMount(token) || activeKey() !== key || state.scope !== scope) return;

  if (hit) {
    // A REVALIDATION. A failure keeps what is on screen; an identical answer
    // costs no paint at all.
    if (!read.data) return;
    cachePut(sKey, read.data, startedAt);
    if (payloadSignature(read.data) === payloadSignature(hit.data)) return;
    state.detail = read.data;
    state.detailFetchedAt = startedAt;
    if (opts.reader) patchOpenPair(token); else render(token);
    return;
  }

  state.detail = read.data;
  state.detailError = read.error;
  state.detailLoading = false;
  if (sKey && read.data) cachePut(sKey, read.data, startedAt);
  if (opts.reader) patchOpenPair(token); else render(token);
}

/**
 * MOVE THE OPEN PAIR WITHOUT REPAINTING THE COLUMN.
 *
 * ── WHY A PATCH AT ALL, WHEN THIS VIEW REPAINTS FOR EVERYTHING ELSE ────
 * Because the column is UNDERNEATH AN OVERLAY at the moment this runs. A
 * `setMain` replaces the pane by innerHTML: it closes every open ⓘ panel,
 * drops the journal fold, moves the scroll position and churns focus — all
 * behind a scrim, for a user who is reading a document and will close it in a
 * moment and find their page rearranged. v3.27.0's rule that a press must be
 * acknowledged in its own frame is satisfied by the reader opening, not by the
 * page behind it flinching.
 *
 * ── WHAT DEPENDS ON `state.detail`, ENUMERATED ─────────────────────────
 * This is a complete list of what `renderProject` computes from the open pair,
 * taken by reading it rather than by guessing, and each one is either patched
 * or proven not to move:
 *
 *   · the breadcrumb's `shared mirror` badge — `d.readonly`, a property of the
 *     DOMAIN, identical for every pair in a project;
 *   · step ②'s NOTICE stack, `renderSaveStatus` + `renderStaleNotice` +
 *     `renderUnlistedNote` — PATCHED, as the one expression `renderProject`
 *     itself composes, so the two cannot drift. It was block ①'s body until
 *     v3.62.0 and is step ②'s `noticeHtml` now; the WRAPPER kept its class
 *     (`.mem-status-stack`) precisely so this selector survived the move;
 *   · `wsShownCount` — GUARDED: if the new pair would change how many rows are
 *     painted, this refuses and a full render happens instead;
 *   · the work-stream rows — PATCHED through the same `wsRowHtml` the painter
 *     and the "Show more" append both use;
 *   · the count line — PATCHED, rebuilt whole rather than edited, for the
 *     reason `showMoreWorkStreams` records;
 *   · the journal fold — PATCHED, and its PRESENCE is guarded: a pair with no
 *     journal at all removes the fold, which is a layout change this cannot
 *     make in place. It is a fold inside step ② since v3.62.0, so the selector
 *     is `.settings-block-context-state [data-mem-fold="journal"]`;
 *   · the standing brief, and step ②'s lede, ⓘ and empty card — all computed
 *     from `read` (the project index) alone, which does not move here;
 *   · THE STRIP — proven not to move rather than patched. Cell ① reads the
 *     foundations index, cell ③ reads the domain's stats, and cell ② reads the
 *     NEWEST pair in the project. Opening a different row changes which pair is
 *     OPEN and never which is newest, so no cell of the strip can move on a row
 *     press. That is the whole reason the strip took the newest pair rather
 *     than the open one;
 *   · the work-stream fold's SUMMARY — proven not to move for the same reason:
 *     its headline is `projectHeadline` (the newest pair's) and its two counts
 *     are the store's uncapped totals.
 *
 * ── IT RETURNS WHY, BECAUSE THE FAILURE IS SILENT (§6.6) ───────────────
 * Every bail is `render(token); return;` — the page stays CORRECT and the
 * measured win (2 repaints → 0 on a row press) is quietly gone, with nothing
 * on screen to say so. A returned reason is what lets an offline suite assert
 * the patch path was TAKEN rather than merely that the DOM ended up right.
 * Callers ignore it; it exists to be observable.
 *
 * @returns {'patched'|string} 'patched', or 'fell-back:<precondition>'.
 *
 * ANY precondition that does not hold falls through to ONE full render, which
 * is still half what the shipped code did. A partial patch is never left on
 * screen: every write happens after every check.
 *
 * `renderedSignature` is re-taken at the end. The signature must always
 * describe what is PAINTED — leaving it stale would make the next poll either
 * repaint needlessly (closing the reader's own page underneath it) or skip a
 * repaint it owed.
 */
function patchOpenPair(token) {
  // PHASE 2 (Projects): the page behind the reader no longer prints the open
  // pair's rows in a table that a patch could move in place; it marks the
  // open note's row (focus returns there) and the Now card keeps the newest
  // note. One paint says that, and the reader is its own root, so the
  // document being read does not flinch.
  if (!isCurrentMount(token)) return 'fell-back:unmounted';
  render(token);
  return 'rendered';
}

/** One fetch shape for both reads. Never throws; returns {data, error}. */
async function fetchState(domain, project, query, token) {
  const qs = new URLSearchParams(query).toString();
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + (qs ? '?' + qs : ''));
    const data = await res.json();
    if (!isCurrentMount(token)) return { data: null, error: null };
    if (!res.ok || !data.ok) {
      return { data: null, error: failText(data, res.status, 'This project’s context could not be read.') };
    }
    return { data, error: null };
  } catch (err) {
    if (!isCurrentMount(token)) return { data: null, error: null };
    return { data: null, error: plainError(err) };
  }
}

// ── Formatting ───────────────────────────────────────────────────────────

/**
 * Relative age from a whole-second count. Deliberately coarse: the exact
 * timestamp is on the row's `title`, and a handoff's usefulness is measured
 * in "this morning" or "last week", never in minutes.
 *
 * A null/absent age is NOT rendered as "0s ago" — a fact and its absence do
 * not collapse into one value. Callers get null and render their own words.
 */
export function formatAge(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < 60) return 'just now';
  const m = Math.floor(seconds / 60);
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' hr ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + ' day' + (d === 1 ? '' : 's') + ' ago';
  const w = Math.floor(d / 7);
  if (w < 5) return w + ' week' + (w === 1 ? '' : 's') + ' ago';
  const mo = Math.floor(d / 30);
  if (mo < 12) return mo + ' month' + (mo === 1 ? '' : 's') + ' ago';
  const y = Math.floor(d / 365);
  return y + ' year' + (y === 1 ? '' : 's') + ' ago';
}

/**
 * WHICH CLOCK A ROW'S AGE CAME FROM, and how many seconds it is.
 *
 * ── THE DEFECT THIS EXISTS FOR ───────────────────────────────────────────
 * Every age on this screen used to come from `ageSeconds` / `savedAt`, which
 * the store derives from filesystem mtime. **git sets mtime to the moment it
 * wrote the file locally**, so state that arrives over Personal Sync — by
 * clone and by incremental pull alike — carries the mtime of the PULL. On a
 * two-machine setup that made every incoming handoff read as brand new, and
 * "just now" over a day-old handoff is worse than no reading at all: it is the
 * exact reading that stops someone looking.
 *
 * The store now returns the agent's own clock beside it (`writtenAt`,
 * `writtenAgeSeconds`, from the journal line the save wrote). It is NULLABLE —
 * the journal append is best-effort, a hand-edited line may carry no usable
 * `at`, and a folder can predate journalling — so this function returns the
 * SOURCE alongside the number and every caller is expected to say which one it
 * showed. That is the rule the rest of this view already follows: a fact and
 * its absence must not collapse into one value.
 *
 * ONE function, every surface. The sidebar row, the freshness strip, the
 * handoff card's byline and the machine picker all read through here, so they
 * cannot come to disagree about what "2 min ago" means on one screen.
 *
 * Accepts either shape the API returns — an index row (`writtenAgeSeconds` /
 * `ageSeconds` / `lastWriteAt`) or `current` (`writtenAgeSeconds` / `savedAt`)
 * — because they are the same two facts under two names, and a second
 * hand-maintained accessor per shape is how they would drift apart.
 *
 * @returns {{seconds: number|null, at: string|null, source: 'agent'|'filesystem'|null}}
 */
export function effectiveSave(row, now = Date.now()) {
  const none = { seconds: null, at: null, source: null };
  if (!row || typeof row !== 'object') return none;
  const secs = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const fromStamp = (s) => {
    if (typeof s !== 'string' || !s) return null;
    const t = Date.parse(s);
    return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 1000)) : null;
  };
  // The agent's clock wins whenever it is there at all.
  //
  // THE STAMP BEFORE THE SERVER'S PRECOMPUTED AGE (v3.76.0, truth audit F4).
  // `writtenAgeSeconds` / `ageSeconds` are the server's `now − stamp` at the
  // moment it answered, and a payload is KEPT — the per-project cache hands
  // the last one back on re-entry, and a paint made from it an hour later
  // said "saved 2 min ago". The stamp is the fact; the age is arithmetic on
  // it, done here against THIS clock at every paint. The precomputed figure
  // is only the fallback for a row that carries no usable stamp.
  const wAge = fromStamp(row.writtenAt) ?? secs(row.writtenAgeSeconds);
  if (wAge !== null) return { seconds: wAge, at: row.writtenAt || null, source: 'agent' };
  const fsAt = row.savedAt || row.arrivedAt || row.lastWriteAt || null;
  const fAge = fromStamp(fsAt) ?? secs(row.ageSeconds);
  if (fAge !== null) return { seconds: fAge, at: fsAt, source: 'filesystem' };
  return none;
}

// THE FIVE FRESHNESS STEPS used to be declared here. They are now in
// shared/age.js — same five bands, same numbers, same null-is-not-zero rule —
// because the pip they drive is one mark on an app-wide scale rather than
// this screen's private ladder, and shared/freshness.css paints the same
// scale on both sidebars. See the import at the top of this file for why
// `formatAge` above is still a copy while this one is an import.

/**
 * One-line summary of a project's memory for the sidebar row.
 *
 * "No state saved yet" and "a brief, no handoff saved yet" are DIFFERENT facts and
 * are said differently — a project carrying a standing brief but no handoff
 * is a real, deliberate configuration (someone wrote the brief before the
 * first agent session), not an empty one.
 */
export function projectMetaLine(p) {
  if (!p) return '';
  // THE AGENT'S CLOCK WHERE THERE IS ONE. This row said "just now" for every
  // project pulled from another machine, because `ageSeconds` is mtime and git
  // rewrites mtime on checkout. effectiveSave falls back to mtime when the
  // journal carries no usable time, so a row that never had a journal reads
  // exactly as it did before.
  const age = formatAge(effectiveSave(p).seconds);
  if (p.scopeCount > 0) {
    const scopes = p.scopeCount + ' scope' + (p.scopeCount === 1 ? '' : 's');
    return age ? scopes + ' · ' + age : scopes;
  }
  return p.hasBrief ? 'brief only — no handoff saved yet' : 'no state saved yet';
}

/**
 * Split the store's document preamble off the body.
 *
 * `renderDoc` in working-state.js emits, in order: a `# title`, an optional
 * `> subtitle` (the headline), an optional `_provenance_` line, then the
 * `## ` sections. On this screen all three are duplicates — the project,
 * scope and machine are already in the controls above, and the save time is
 * already on the card — so showing them again is chrome, not information.
 *
 * The rule is STRUCTURAL and fails safe rather than parsing the format:
 * drop leading lines only while each one is blank, a `# ` heading, a `> `
 * quote, or a single `_italic_` line, and stop at the first line that is
 * none of those. A body line can therefore never be eaten. If that walk
 * consumes the WHOLE document (a file with no sections — a hand-edited or
 * foreign one), nothing is stripped and the raw text is returned: losing
 * content to make a header prettier is not a trade worth making.
 *
 * The headline is returned rather than discarded — it is the one line of the
 * preamble that says something the controls do not.
 */
export function splitHandoffPreamble(raw) {
  const text = String(raw == null ? '' : raw);
  const lines = text.split('\n');
  let i = 0;
  let headline = null;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*$/.test(l)) continue;
    if (/^#{1,6}\s+\S/.test(l) && !/^##\s/.test(l)) continue;      // the doc title, never a section
    if (/^>\s?/.test(l)) { if (headline === null) headline = l.replace(/^>\s?/, '').trim(); continue; }
    if (/^_[^_].*_\s*$/.test(l)) continue;                          // the provenance line
    break;
  }
  const body = lines.slice(i).join('\n').replace(/^\n+/, '');
  if (!body.trim()) return { headline: null, body: text };          // fail safe: strip nothing
  return { headline: headline || null, body };
}

// ── Render ───────────────────────────────────────────────────────────────

/**
 * ── WHAT YOU OPEN STAYS OPEN ───────────────────────────────────
 *
 * THE DEFECT, and it was live on this screen before either ⓘ was added to it:
 * an open info panel's state lives ONLY in the DOM — shared/text.js flips
 * `hidden` and sets `aria-expanded`, and records nothing anywhere else — so
 * every render closed it. On Agent memory that is not a rare event: the poll
 * repaints whenever screenSignature changes, which includes the reading simply
 * ageing into the next band, so a user reading "How this works" could have it
 * shut under them while they read. v3.53.1 found and fixed the same shape on
 * Providers & keys and recorded it as UNFIXED here.
 *
 * The <details> on this page do NOT need this: their open state is already in
 * `state.openFolds`, written by the delegated `toggle` listener in wire(), and
 * re-emitted as an `open` attribute on the next paint. Only the two ⓘ panels
 * are DOM-only, so only they are captured.
 *
 * RESTORE ONLY EVER OPENS. Closing here would fight a renderer that forces a
 * panel open, and a panel that snapped shut is the defect being fixed while a
 * stray open one is visible and one click from closed. BOTH HALVES OR NEITHER:
 * shared/text.js's delegated listener reads `aria-expanded` to decide what the
 * next click does, so a panel shown with its button still saying "false" would
 * take two clicks to close.
 *
 * EVERYTHING IS INLINE, AND THAT IS A CONSTRAINT, NOT A STYLE. `render`,
 * `captureFocus` and `restoreFocus` are LIFTED out of this file and executed by
 * scripts/test-next-memory-view.js §13 with a fixed set of injected
 * collaborators; any other free identifier is a ReferenceError there — a CRASH
 * rather than a failing assertion, which is the v3.11.0 shape this file warns
 * about twice. So no module-level helper, and the `typeof` guards are what let
 * the same code run against that suite's minimal fake document (which has no
 * querySelectorAll) and under Node with no DOM at all. In a browser both are
 * always taken.
 */
function render(token, why) {
  if (!isCurrentMount(token)) return;
  // ── A PAINT NOBODY PRESSED FOR WAITS (e2e M3, v4.3.0 fix round) ────────
  // `why === 'idle'` is a background paint: the poll, a reading that landed,
  // a check that answered. It replaces both panes by innerHTML, which shut an
  // open listbox or menu within seconds and took focus out of a field
  // mid-typing. While a listbox/menu is open, or a text field on this view
  // has focus, it is DEFERRED and re-tried until the user is done; a paint a
  // press asked for (no `why`) is never delayed. Inline, with only `state`
  // and globals, because suites lift render() by brace-matching.
  if (why === 'idle' && typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    const a = document.activeElement;
    const tag = a && a.tagName ? String(a.tagName).toUpperCase() : '';
    const inView = !!(a && typeof a.closest === 'function' && a.closest('#view-root, #sidebar, #reader-root'));
    const typing = inView && (tag === 'TEXTAREA' || tag === 'SELECT'
      || (tag === 'INPUT' && !/^(checkbox|radio|button|submit|reset)$/i.test(String(a.type || ''))));
    const open = !!document.querySelector('#view-root [aria-expanded="true"][data-lb-trigger], #sidebar [aria-expanded="true"][data-lb-trigger]');
    if (typing || open) {
      if (!state.idlePaintPending) {
        state.idlePaintPending = true;
        setTimeout(() => { state.idlePaintPending = false; render(token, 'idle'); }, 700);
      }
      return;
    }
  }
  renderedSignature = screenSignature();
  captureFocus();

  const doc = (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function')
    ? null : document;
  // Taken BEFORE the swap, off the LIVE DOM rather than off state: the click
  // that opened the panel was applied synchronously by the component's own
  // listener, so the DOM is the only place the fact exists at all.
  const openInfos = [];
  if (doc) {
    const marks = doc.querySelectorAll('[data-tx-info][aria-expanded="true"]');
    for (let i = 0; i < marks.length; i++) {
      const id = marks[i].getAttribute('data-tx-info');
      if (id) openInfos.push(id);
    }
  }

  renderSidebar(token);
  renderMain(token);

  if (doc && openInfos.length) {
    const marks = doc.querySelectorAll('[data-tx-info]');
    for (let i = 0; i < marks.length; i++) {
      const btn = marks[i];
      const id = btn.getAttribute('data-tx-info');
      if (!id || openInfos.indexOf(id) === -1) continue;
      const panel = doc.getElementById(id);
      if (!panel) continue;
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  // P7-12 / S4: a patched paint keeps nodes, so their wiring goes through
  // the ledger (one listener per element and handler, the latest paint's).
  // `typeof`: a suite that lifts render() has no ledger, and needs none.
  const ledger = typeof prjLedger !== 'undefined' && prjLedger && typeof prjLedger.begin === 'function' ? prjLedger : null;
  if (ledger) ledger.begin();
  try {
    wire(token);
    // phase 2: the Projects page's own listeners (tabs, rows, tables, menu).
    // Called unconditionally — a suite that lifts render() stubs it by name.
    wireProjects(token);
  } finally {
    if (ledger) ledger.end();
  }
  restoreFocus();
  // Release 6.1: an open page drawer (a harness, the instructions, the
  // reading budget) follows the new reading.
  if (prjDrawerOpen) refreshPrjDrawer(token);
  // v3.67.0: step ④'s measurement follows the project read it describes. It
  // is asked for AFTER the paint, never on a switch's critical path.
  maybeLoadSessionStart(token);
  // v3.77.0: step 5's check, the same way — once per project open.
  maybeLoadSetup(token);
}

/**
 * Remember the focused control, if it is one of ours.
 *
 * Only overwrites a pending id when there is a real one to record, so the
 * second render of a scope change — by which point focus has already been
 * dropped to <body> by the first — cannot erase the target it is about to
 * restore. Deliberately narrow: an id outside FOCUSABLE_IDS is ignored, so
 * this can never reach out and grab focus from the rail or another view.
 */
function captureFocus() {
  if (typeof document === 'undefined') return;
  const active = document.activeElement;
  const id = active && active.id;
  if (id && FOCUSABLE_IDS.includes(id)) { pendingFocusId = id; if (state) state.focusSel = null; return; }
  // ── ANY OTHER CONTROL ON THIS VIEW (e2e M4, v4.3.0 fix round) ──────────
  // The Projects page's presses (Copy agent instructions, Check again, Sync
  // now, Use folder, a picker, Add a domain…) are kit buttons with no listed
  // id, so a repaint dropped focus on <body>. Remembered here by the ONE
  // attribute that names the control (its id, else its data-* action), only
  // inside this view's panes, and put back only when focus fell to <body>.
  // A press is remembered for 10 s (a press that settles after an await);
  // an older one is never re-applied to a later, unrelated repaint.
  if (active && active !== document.body && typeof active.closest === 'function' && active.closest('#view-root, #sidebar')) {
    const q = (v) => '"' + String(v).replace(/["\\]/g, '\\$&') + '"';
    const ga = (k) => (typeof active.getAttribute === 'function' ? active.getAttribute(k) : null);
    const KEYS = ['data-prj-act', 'data-kit-row-open', 'data-kit-tab', 'data-kit-sort', 'data-kit-seg', 'data-fnd-edit', 'data-fnd-delete',
      'data-fnd-door', 'data-ws-delete', 'data-mem-k-remove', 'data-mem-k-domains', 'data-mem-k-chat'];
    let sel = null;
    if (id && /^[A-Za-z][\w-]*$/.test(id)) sel = '#' + id;
    else if (ga('data-setup-act')) sel = '[data-setup-act=' + q(ga('data-setup-act')) + ']' + (ga('data-tool') ? '[data-tool=' + q(ga('data-tool')) + ']' : '');
    else for (const k of KEYS) { if (ga(k) !== null) { sel = '[' + k + '=' + q(ga(k)) + ']'; break; } }
    // Agents setup: A PRESS INSIDE A CHECKLIST ITEM RETURNS TO THAT ITEM.
    // The same action (Copy the instructions) sits on every card, so the
    // selector is scoped to the item's own id, and the item itself is the
    // fallback when its button went with the outcome.
    const item = typeof active.closest === 'function' ? active.closest('.kit-cl-item[id], .kit-cl[id]') : null;
    const scope = item && /^[A-Za-z][\w-]*$/.test(item.id) ? '#' + item.id : null;
    if (sel && scope && sel !== '#' + item.id) sel = scope + ' ' + sel;
    if (sel) state.focusSel = { sel, at: Date.now(), el: active, alt: scope };
  } else if (state && state.focusSel && state.focusSel.el) {
    // ── THE USER LEFT IT (re-audit 2 item 2) ──────────────────────────────
    // Focus is on <body> (or outside this view) while the remembered control
    // is STILL on the page and enabled: no paint replaced it and no press
    // disabled it, so the user clicked away. Forget it, or a background paint
    // within the 10 s would pull focus back to a control the user had left.
    // A control a press disabled, or one a paint replaced (detached), is kept.
    const was = state.focusSel.el;
    if (was.isConnected === true && !was.disabled) state.focusSel = null;
  }
  // THE ID-LESS BRANCH IS GONE WITH THE ELEMENT IT EXISTED FOR. It resolved the
  // shared explainer's <summary>, which carries no id of its own, through
  // `data-tx-explainer`. "How this works" is now the header's ⓘ — a real
  // <button> with a real id, which the list above names — so every control this
  // view will restore to has an id again and the attribute walk has nothing
  // left to find. Deleted rather than left standing: a branch that can no
  // longer be taken is a claim about the screen that is no longer true.
}

function restoreFocus() {
  if (typeof document === 'undefined') return;
  if (pendingFocusId) {
    const el = document.getElementById(pendingFocusId) ||
      (FOCUS_FALLBACK[pendingFocusId] ? document.querySelector(FOCUS_FALLBACK[pendingFocusId]) : null);
    if (el && typeof el.focus === 'function') {
      // A control a press DISABLED while it works (Save changes, Delete
      // permanently: "Saving…", "Deleting…") cannot take focus. Consuming the
      // target on that paint left focus on <body> when the editor closed
      // (re-audit 2 item 2): it is kept for the paint that follows, which
      // finds the fallback.
      if (el.disabled === true) return;
      pendingFocusId = null;
      // preventScroll: the element is already where the user left it; letting
      // the browser scroll to it would undo the reading position that the
      // re-render preserved.
      try { el.focus({ preventScroll: true }); } catch { /* non-focusable in some engines */ }
      // A text field of the add panel (v3.68.0) keeps typing where it left
      // off: a render rebuilt the field, and a caret at 0 would put the next
      // keystroke at the front of the path.
      if (/^(fadd-|mem-ws-del-input$|mem-setup-repo-input$|mem-setup-custom-input$)/.test(String(el.id || '')) && el.type === 'text' && typeof el.setSelectionRange === 'function') {
        try { const n = String(el.value || '').length; el.setSelectionRange(n, n); } catch { /* ignore */ }
      }
      return;
    }
    // Nothing to restore to. Keep the target only while another render is
    // still coming; otherwise drop it so it cannot fire later out of context.
    if (!state.detailLoading) pendingFocusId = null;
  }
  // e2e M4: the control captureFocus named by attribute — only when focus
  // fell to <body>, and only inside this view's panes. Inline (no helper):
  // suites lift this function by brace-matching.
  const fs = state && state.focusSel;
  const sel = fs && typeof fs.sel === 'string' && Date.now() - fs.at < 10000 ? fs.sel : null;
  if (!sel || typeof document.querySelector !== 'function') return;
  const a = document.activeElement;
  if (a && a !== document.body) return;
  let el = null;
  try { el = document.querySelector('#view-root ' + sel + ', #sidebar ' + sel); } catch { el = null; }
  // THE PRESSED CONTROL IS GONE WITH ITS OUTCOME (re-audit 2 item 2): Sync
  // now's notice leaves once the files are sent, Use's field once the folder
  // is saved. Its replacement is the open tab's own button — the nearest
  // stable control on the same panel — never <body>.
  if (!el && fs.alt) { try { el = document.querySelector('#view-root ' + fs.alt); } catch { el = null; } }
  if (!el) { try { el = document.querySelector('#view-root [role="tab"][aria-selected="true"]'); } catch { el = null; } }
  if (el && typeof el.focus === 'function') {
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
    // The node that holds focus now is the one "left" is judged by.
    if (document.activeElement === el) fs.el = el;
    if (el.tagName === 'INPUT' && el.type === 'text' && typeof el.setSelectionRange === 'function') {
      try { const n = String(el.value || '').length; el.setSelectionRange(n, n); } catch { /* ignore */ }
    }
  }
}

/**
 * The rail's project list, GROUPED ACTIVE / IDLE (v3.74.0; by domain before).
 *
 * Two headings — "Active · last 24 h" and "Idle" (see the block inside) — and, inside each, the domain order the index
 * returned. The list is deliberately NOT re-sorted by recency within a group:
 * a rail that reorders itself between visits is disorienting, and recency
 * already decides the initial SELECTION (see initialPick), which is the place
 * where "what did I just touch" is actually useful. A row crosses from Active
 * to Idle only when its newest save turns 24 hours old.
 *
 * THE HEADING IS A HEADING, NOT A BUTTON. Selecting a group is not a thing
 * this screen does — memory belongs to a project.
 *
 * THE DOMAIN MOVED FROM THE HEADING TO THE ROW. Until v3.74.0 the heading was
 * the only thing on this screen naming which domain a project lives in; it is
 * now the first half of every row's figure ("projects · 3 scopes"), beside
 * the identity dot that has always carried it.
 *
 * Pure and exported through __testing: this is the function the grouping
 * assertions drive.
 */
/**
 * A freshness dot that the view's tick can re-band (v3.76.0, truth audit F4).
 * `data-mem-fresh-at` carries the stamp its age was taken from; tickAges
 * recomputes the class from it through the SAME `freshnessTier`, so a dot
 * cannot go on saying "live" an hour after the save the way a paint-once dot
 * did. `eff` is effectiveSave's result, or null for "no reading".
 */
function freshDotHtml(eff) {
  const tier = eff ? freshnessTier(eff.seconds) : 'unknown';
  return '<span class="fresh-dot fresh-' + tier + '"'
    + (eff && eff.at ? ' data-mem-fresh-at="' + escapeHtml(eff.at) + '"' : '')
    + ' aria-hidden="true"></span>';
}

const ACTIVE_TIERS = ['live', 'recent', 'today'];
function isActiveAge(secs) {
  return ACTIVE_TIERS.includes(freshnessTier(secs));
}

/**
 * The tool line of a sidebar row (v3.74.0; lifted out in v3.76.0 so the tick
 * can re-derive it). An ACTIVE project names every tool whose newest save is
 * inside 24 hours — `tools[]` is built by the route from the JOURNAL, so a
 * tool whose handoff another tool overwrote is still named (truth audit F7);
 * an idle one names the tool of its newest save. '' when no save named one.
 */
function projectToolsText(p, eff) {
  const tools = Array.isArray(p.tools) ? p.tools.filter((t) => t && typeof t.label === 'string' && t.label) : [];
  const toolLabels = isActiveAge(eff.seconds)
    ? tools.filter((t) => isActiveAge(effectiveSave(t).seconds)).map((t) => t.label)
    : [];
  if (!toolLabels.length) {
    const newest = typeof p.harnessLabel === 'string' && p.harnessLabel ? p.harnessLabel
      : (tools.length ? tools[0].label : '');
    if (newest) toolLabels.push(newest);
  }
  return toolLabels.join(' + ');
}

/**
 * WHAT THE RAIL'S GROUPING DEPENDS ON, AS ONE STRING (v3.76.0, truth audit F4).
 * Active/Idle and the Active row's tool list are functions of the CLOCK, not
 * only of the data: a project saved 23 h 59 min ago crosses into Idle with no
 * new save anywhere. The rail used to regroup only when a poll happened to
 * repaint it. The tick compares this against the value taken at the last
 * sidebar paint and repaints the rail only when it moved — at most a few
 * times a day, never once a second.
 */
export function sidebarBandSignature(projects, now = Date.now()) {
  return (Array.isArray(projects) ? projects : []).filter(Boolean).map((p) => {
    const eff = effectiveSave(p, now);
    const toolsNow = Array.isArray(p.tools) ? p.tools.map((t) => ({ ...t })) : p.tools;
    // projectToolsText reads Date.now() through effectiveSave; the tools are
    // re-aged against `now` explicitly so a test can drive the clock.
    const tools = Array.isArray(toolsNow)
      ? toolsNow.filter((t) => t && typeof t.label === 'string' && t.label && isActiveAge(effectiveSave(t, now).seconds))
        .map((t) => t.label).join('+')
      : '';
    return p.domain + '/' + p.project + ':' + (isActiveAge(eff.seconds) ? 'A' : 'I') + ':' + tools;
  }).join('|');
}

export function renderProjectGroups(projects, activeDomain, activeProject, identityMap, pro = false, markOf = null, doorOf = null, menuOf = null) {
  const rows = Array.isArray(projects) ? projects.filter(Boolean) : [];
  const order = [];
  const byDomain = new Map();
  for (const p of rows) {
    const d = p.domain == null ? '' : String(p.domain);
    if (!byDomain.has(d)) { byDomain.set(d, []); order.push(d); }
    byDomain.get(d).push(p);
  }
  // ── THE IDENTITY COLOUR IS THE DOMAIN'S OWN, NOT ANY LIST'S POSITION ──
  //
  // `identitySlotClass(slot)` is the SAME mapping views/domains.js paints its
  // KNOWLEDGE rows with, so a domain has one colour across the whole app.
  // Since v3.76.0 the slot is RECORDED per domain (src/brain/domain-identity.js)
  // and `identity` is `GET /api/domains`' own `{slug: slot}` map. It used to
  // be a position in that list, and a position moves when a domain is added
  // or deleted.
  //
  // A PARAMETER rather than a read of module state because this function is
  // lifted and executed by several suites. Until the map has arrived there
  // is NO dot — identity has no states, and a guessed colour would be some
  // other domain's.
  const identity = identityMap && typeof identityMap === 'object' && !Array.isArray(identityMap)
    ? identityMap : null;
  // ── ACTIVE / IDLE (v3.74.0) ──────────────────────────────────────────────
  //
  // Since v4.19.0 this list is the only place that splits projects so: the
  // menu-bar and tray widget no longer lists projects. The boundary is the APP'S OWN, not a second
  // threshold table: a row is active when its newest save sits in the
  // `live`, `recent` or `today` tier of `freshnessTier` — under 24 hours on
  // the same clock (`effectiveSave`) the row's dot and age already use, so a
  // row can never be worded "3 hr ago" and filed as idle.
  //
  // THE ORDER INSIDE A GROUP IS STILL THE DOMAIN ORDER, then the index's —
  // never re-sorted by recency, for the reason at this function's head. And
  // the domain, which the group heading used to name, is now the first half
  // of the row's figure ("projects · 3 scopes"), so no row loses it.
  const activeRows = [];
  const idleRows = [];
  for (const domain of order) {
    const slot = identity && Object.prototype.hasOwnProperty.call(identity, domain) ? identity[domain] : null;
    for (const p of byDomain.get(domain)) {
      const eff = effectiveSave(p);
      (isActiveAge(eff.seconds) ? activeRows : idleRows).push({ p, domain, slot, eff });
    }
  }
  const rowHtml = ({ p, domain, slot, eff }) => {
      const active = p.domain === activeDomain && p.project === activeProject;
      const has = p.scopeCount > 0 || p.hasBrief;
      // THE FRESHNESS DOT, on the app-wide scale. The rail said "3 scopes ·
      // 2 hr ago" and made you READ it to rank two projects; the dot answers
      // the same question pre-attentively, from `freshnessTier` — the same
      // function the work-stream table's dots and the save row's own mark are
      // cut on, so a project row and its own newest work-stream can never
      // disagree about how fresh it is. It is aria-hidden: the words beside
      // it say the same thing.
      // ── WHICH TOOL, NORMALISED (v3.74.0) ───────────────────────────────
      // The widget names the tool on every project row, compared and shown
      // through ONE normaliser (src/brain/harness-names.js) — so the route
      // sends the label (`tools[].label`, `harnessLabel`) and this view never
      // re-spells an agent's free text. An ACTIVE project names every tool
      // that saved into it in the last 24 hours, newest first, so two tools
      // on one project are both visible ("Claude Code + Antigravity"); an
      // idle one names the tool of its newest save. Omitted when no save
      // named a tool — never a guess.
      const toolsText = projectToolsText(p, eff);
      // THE FIGURE AND THE AGE ARE TWO SLOTS, NOT ONE SENTENCE — and that is
      // the whole of what the maintainer was pointing at. `projectMetaLine`
      // composes "18 scopes · 15 hr ago" as a STRING, so there was nowhere
      // for a clock glyph to go: *"it has clocks showing when it was changed;
      // in Context we don't have that, we have some sort of colours but no
      // clocks."* The kit puts the mark and the glyph BETWEEN the figure and
      // the age, which cannot be done by splitting a formatted line, and it
      // emits the glyph itself so a host cannot forget it.
      // PHASE 2 (Projects): the meta line is "<harness> · <age>" and the
      // headline is line three; "N scopes" is gone (Pro adds the work-stream
      // count, in the store's own uncapped figure).
      const figure = [toolsText || null,
        // H11 (fix round 2): Pro's count says "sessions" (C-5's word), and
        // nothing at 0 — never "0 work-streams" beside "no save yet".
        pro && Number.isInteger(p.distinctScopeCount ?? p.scopeCount) && (p.distinctScopeCount ?? p.scopeCount) > 0
          ? fmtCount(p.distinctScopeCount ?? p.scopeCount) + ' handoff' + ((p.distinctScopeCount ?? p.scopeCount) === 1 ? '' : 's') : null]
        .filter(Boolean).join(' · ');
      // v4.19.0 (F18): a status that asks for something is its own press, beside the
      // row's button (it opens that project's fix in Setup); every other mark sits in the row.
      const door = typeof doorOf === 'function' ? (doorOf(p) || '') : '';
      return renderSidebarRow({
        alias: 'mem',
        // v4.20.0 (F62): the project's ··· menu (Rename…, Delete…) stands last, in a place of its own: no row moves when it shows.
        asideHtml: door + (typeof menuOf === 'function' ? menuOf(p) : ''),
        id: 'mem-row-' + String(domain + '--' + p.project).replace(/[^A-Za-z0-9_-]/g, '_'),
        name: p.project,
        // NO DOT AT ALL on a project with neither a brief nor a save: the
        // hollow ring `.mem-row-mark-off` painted was a SECOND state on the
        // identity mark, and identity does not have states. The quiet row
        // class already says it, in the name's own ink.
        dotClass: has ? identitySlotClass(slot) : '',
        figure,
        // Gate final #17: the same line as Your brain's sidebar — no freshness
        // ring and no ◷ clock before the age (a reader could not tell what
        // they meant); the age in words, the row's ONE state at its right end.
        markHtml: '',
        clock: false,
        age: formatAge(eff.seconds),
        // A PROJECT WITH NO SAVE HAS NO AGE, and says so rather than
        // borrowing "nothing written yet" from a domain that has no pages.
        ageFallback: 'no save yet',
        // "WORKING ON:" IN THE RAIL, on line THREE. `headline` rides on every
        // index row and nothing had ever rendered it. It sat on line TWO, ABOVE the figure — the one place
        // the two rails' anatomy really differed — and it is a LAST EVENT,
        // which is the slot Domains' "Ingested · <title>" already occupies.
        // OMITTED rather than filled with a placeholder when there is none.
        // v3.74.0: the TOOL leads line three and the headline follows it —
        // the widget's "project · tool" order, in the kit's two event slots.
        // P7-11 (owner 2026-12-02): TWO lines — the name, then harness + age; the
        // headline (a third line, truncated) was noise. One marker or ◆ count
        // on the right, from this project's last-known reading (`markOf`).
        badgesHtml: !door && typeof markOf === 'function' ? (markOf(p) || '') : '',
        active,
        stateClass: has ? '' : 'mem-row-quiet',
        ariaCurrent: active,
        // v3.76.0 (F4): the row's age ticks on the shared clock (the kit's
        // `.cur-sb-age` is its named target). No stamp, no hook.
        data: { 'mem-domain': domain, 'mem-project': p.project,
          'age-at': eff.at && formatAge(eff.seconds) ? eff.at : null },
      });
  };
  // THE GROUP HEADS ARE THE WIDGET'S OWN WORDS. `.cur-eyebrow` upper-cases
  // them. A group with no rows renders nothing (renderSidebarGroup's rule), so
  // a store where nothing saved today shows IDLE alone, never an empty head.
  return renderSidebarGroup({ eyebrow: 'Active · last 24 h', alias: 'mem', rowsHtml: activeRows.map(rowHtml).join('') })
    + renderSidebarGroup({ eyebrow: 'Idle', alias: 'mem', rowsHtml: idleRows.map(rowHtml).join('') });
}

/**
 * A SIDEBAR ROW'S ONE MARK (P7-11): from the project's LAST-KNOWN reading
 * (this session's, or the one kept on this computer, S3) — ◆ n when it needs
 * you, ✓ when an agent harness resumes, ○ before a first save, the turning
 * mark while the open project is checked. A project never checked here has
 * no mark: the app does not guess.
 */
function prjSidebarMark(p) {
  if (!p) return '';
  // v4.17.1 (C3/C5): when Setup's answer knows this project, the row says Setup's ONE word for it
  // (Needs you / Update available / Ready / Folder not set / Not committed yet / Not pushed yet) — never a ◆ count.
  // v4.19.0 (F18): with the needs Setup does not own, the stronger state wins (projectRowState).
  const sl = typeof prjRowState === 'function' ? prjRowState(p) : null;
  if (sl) return sl.markKind === 'ready' ? kitMarker('ready', { word: sl.word, solo: true }) : kitMarker(sl.markKind || 'off', { word: sl.word });
  const mk = prjMarkOf(p);
  if (!mk) return '';
  // v4.17.0 (contract §3.3): ONE answer per project — shared/project-mark.js,
  // the same function Home, the header and Setup ask. An idle project (not in
  // use here) shows its FACT in the row's meta, never a status word.
  if (mk.kind === 'needs') return kitCount(mk.count, { need: true });
  if (mk.kind === 'waiting') return kitMarker('off', { word: 'Not yet', solo: true });
  if (mk.kind === 'ready' && mk.inUse !== false) return kitMarker('ready', { word: 'Can continue', solo: true });
  return '';
}

/** The row's ONE state: Setup's line, raised by a need only the project's page can answer (the Handoffs tab counts both). null while Setup has not read this computer. */
function prjRowState(p) {
  const sl = prjSetupLine(p);
  if (!sl) return null;
  let mk = null;
  try { mk = prjMarkOf(p); } catch { mk = null; }
  return projectRowState(sl, mk && mk.kind === 'needs' ? mk.page : null, sl.markKind === 'unknown' ? prjReadClasses(p) : null);
}

/** The need classes the OPEN project's own finished check found (its Needs you rows), or null when it has not checked. */
function prjReadClasses(p) {
  const open = state.setup && state.setup.domain === p.domain && state.setup.project === p.project ? state.setup : null;
  if (!open || !open.data || p.domain !== state.activeDomain || p.project !== state.activeProject || !state.projectRead) return null;
  try { return prjNeeds(state.projectRead).map((it) => needClass(prjNeedRow(it, open.data))); } catch { return null; }
}

/** v4.19.0 (F18): the status word as a press into Setup, or '' (nothing for Setup to solve: the plain mark stays). */
function prjSidebarDoor(p) {
  const st = p ? prjRowState(p) : null;
  return st ? statusDoor(p.domain, p.project, st, prjSidebarMark(p)) : '';
}

/** Setup's line for a project (views/setup/left.js), or null while Setup has not read this computer. */
function prjSetupLine(p) {
  let L = null;
  try { L = typeof setupLeftNow === 'function' ? setupLeftNow() : null; } catch { L = null; }
  if (!L || !L.known || !p) return null;
  return (L.projects || []).find((l) => l && l.domain === p.domain && l.project === p.project) || null;
}

/**
 * The project's mark (shared/project-mark.js) from what this view knows: the
 * open project's needs-you items (the header's own list), another project's
 * KEPT reading (its needs-you items, snoozes out). null while nothing is known.
 */
function prjMarkOf(p) {
  const key = keyOf(p.domain, p.project);
  const open = state.setup && state.setup.domain === p.domain && state.setup.project === p.project ? state.setup : null;
  const data = (open && open.data) || setupKept.get(key) || null;
  const isOpen = p.domain === state.activeDomain && p.project === state.activeProject && !!state.projectRead;
  const savedAnywhere = p.scopeCount > 0;
  // v4.17.0 gate (bug 5): a project that is NOT open counts from the ONE
  // needs-summary Home and Setup read (GET /api/memory/projects/needs-summary),
  // when its answer is at least as new as this page's kept reading — so the
  // sidebar's ◆, Home's rows and Setup's item are one number, and a "newer
  // handoffs" row a later backup brought in is not counted (lastSyncAt).
  const sum = !isOpen && !(open && open.data) && prjNeedsSummary ? prjNeedsSummary.byKey.get(key) : null;
  const keptMs = Date.parse(setupKeptAt.get(key) || '');
  if (sum && Array.isArray(sum.needs) && (!Number.isFinite(keptMs) || Date.parse(sum.checkedAt) >= keptMs)) {
    const mk = projectMark({ domain: p.domain, project: p.project, savedAnywhere, inUse: sum.inUse === true,
      knowledgeOnly: sum.knowledgeOnly === true, needs: sum.needs, checkedAt: sum.checkedAt },
    { hereName: prjHereName() || '', snoozed: Array.isArray(prjSnoozes) ? prjSnoozes : [], lastSyncAt: prjNeedsSummary.lastSyncAt });
    return { ...mk, inUse: sum.inUse === true };
  }
  let items = null;
  try {
    items = isOpen ? prjNeeds(state.projectRead)
      : (data ? needsItems(data, { pro: false, machineWord: thisMachine() }).filter((it) => !prjSnoozedUntil(it, data, p.domain, p.project)) : null);
  } catch { items = null; }
  const checkedAt = isOpen || (open && open.data) ? new Date().toISOString() : (setupKeptAt.get(key) || null);
  const inUse = data && data.projectUse && typeof data.projectUse.inUse === 'boolean' ? data.projectUse.inUse : undefined;
  const mk = projectMark({ domain: p.domain, project: p.project, savedAnywhere, inUse,
    needRows: items ? items.map((it) => prjNeedRow(it, data)) : null, checkedAt },
  { hereName: prjHereName() || '', lastSyncAt: isOpen || (open && open.data) ? null : (prjNeedsSummary && prjNeedsSummary.lastSyncAt) || null });
  return { ...mk, inUse };
}

/**
 * The open project's ◆ figure on its tab: the rows the page DRAWS under "Needs you" (second review 2: the tab said 6
 * over a list of 5 because it counted Setup as one and the rest by another rule). The one exception is the owner's
 * own: a project waiting for its first handoff carries no ◆ (v4.17.0, contract §3.3), though its list may hold rows.
 */
function prjOpenNeedCount(needs) {
  const p = (state.projects || []).find((x) => x && x.domain === state.activeDomain && x.project === state.activeProject);
  let mk0 = null;
  try { mk0 = p ? prjMarkOf(p) : null; } catch { mk0 = null; }
  if (mk0 && mk0.kind === 'waiting') return 0;
  const n = Array.isArray(needs) ? needs.length : 0;
  // Owner A9: nothing drawn but an optional update ("Update available"): the tab keeps its QUIET mark (the sidebar's), a 1 that is never
  // amber (prjOpenNeedQuiet) and never added to a figure of rows. "Folder not set" alone is no figure at all.
  if (n === 0) {
    let sl = null;
    try { sl = p ? prjSetupLine(p) : null; } catch { sl = null; }
    return sl && sl.markKind === 'update' ? 1 : 0;
  }
  return n;
}

/** v4.19.0 (A9): is that figure only Setup's optional update? Then it is a quiet count, as the sidebar's "Update available" (the same rule: raisesProject). */
function prjOpenNeedQuiet(needs) {
  const p = (state.projects || []).find((x) => x && x.domain === state.activeDomain && x.project === state.activeProject);
  const sl = p ? prjSetupLine(p) : null;
  return !!sl && sl.markKind === 'update' && !(Array.isArray(needs) ? needs : []).some((n) => n && raisesProject(needClass(n)));
}

/**
 * The ONE needs-summary (GET /api/memory/projects/needs-summary), as the
 * sidebar reads it: { byKey: Map<domain\nproject, entry>, lastSyncAt }.
 * Read at most every 5 s; again shortly while the server is still computing;
 * one repaint of the sidebar when it changed.
 */
let prjNeedsSummary = null;
let prjNeedsSummaryAt = 0;
function seedNeedsSummary(token) {
  if (typeof fetch !== 'function' || Date.now() - prjNeedsSummaryAt < 5000) return;
  prjNeedsSummaryAt = Date.now();
  fetch('/api/memory/projects/needs-summary').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
    if (!j || j.ok === false || !Array.isArray(j.projects)) return;
    const byKey = new Map();
    for (const e of j.projects) if (e && e.domain && (e.slug || e.project)) byKey.set(keyOf(e.domain, e.slug || e.project), e);
    const next = { byKey, lastSyncAt: typeof j.lastSyncAt === 'string' ? j.lastSyncAt : null };
    const changed = JSON.stringify([...byKey.entries(), next.lastSyncAt]) !== JSON.stringify(prjNeedsSummary ? [...prjNeedsSummary.byKey.entries(), prjNeedsSummary.lastSyncAt] : null);
    prjNeedsSummary = next;
    if (j.computing === true) setTimeout(() => { prjNeedsSummaryAt = 0; if (isCurrentMount(token)) seedNeedsSummary(token); }, 2500);
    if (changed && isCurrentMount(token)) renderSidebar(token);
  });
}

/** A needs-you item as a project-mark row (its class from its reason word). */
function prjNeedRow(it, data) {
  return { needId: it.cls || classOfNeed(it, prjReasonWord(it, data)), tool: it.tool || undefined, title: it.reason || '' };
}

/** The P7-4 reason word of a needs-you item: the to-fix line's, else its harness's own state word. */
function prjReasonWord(it, data) {
  if (!it || !data) return null;
  const m = /^fix:(\d+)$/.exec(String(it.rawId || it.id || ''));
  const toFix = Array.isArray(data.toFix) ? data.toFix.filter(Boolean) : [];
  const f = m ? toFix[Number(m[1])] : null;
  if (f) return reasonWordOfItem(f);
  const t = it.tool ? (data.tools || []).find((x) => x && x.id === it.tool) : null;
  try { return t ? harnessState(t, data).word || null : null; } catch { return null; }
}

/** v4.17.1 (UI2): the sidebar's one computer-level row — the agents on this computer (07a/07b). */
function agentsHereRow() {
  let m = null;
  try { m = agentsHereModel(typeof setupLeftNow === 'function' ? setupLeftNow() : null); } catch { m = null; }
  if (!m || !m.known || !m.lines.length) return '';
  const worst = m.lines.find((l) => l.kind === 'error') || m.lines.find((l) => l.kind === 'needs-you') || null;
  return renderSidebarRow({
    alias: 'mem', name: AGENTS_HERE_TITLE, figure: 'this computer', clock: false,
    badgesHtml: worst ? kitMarker(worst.kind, { word: worst.word }) : '',
    active: state.agentsHere === true, ariaCurrent: state.agentsHere === true,
    data: { 'mem-agents-here': '1' },
  });
}

function renderSidebar(token) {
  // ── THE KIT'S HEAD: A TITLE, A PRIMARY, A SECONDARY (v3.65.0, R2/R7) ────
  //
  // NO ⓘ. The maintainer: *"we have an information icon in the Project
  // context sidebar which should not be here, because we have another one on
  // the right side beside Copy agent instructions — we definitely don't need
  // it in this small section."* `renderSidebarHead` takes no `info` option at
  // all, so this is enforced by the component rather than remembered by a
  // caller; the sentence the rail's panel carried went to the MAIN header's
  // own ⓘ, which is the `context.page` explainer since v3.71.0.
  //
  // THE TWO SLOTS MEAN SOMETHING, and that is why the pair swapped rungs. The
  // primary slot is "create the kind of thing this list holds" — `New domain`
  // on Domains, `+ New project` here — and the secondary is the one
  // alternative route. Both used to be `btn-ghost btn-xs` inside a
  // `.mem-projects-head` row under an eyebrow, which is the *"Refresh without
  // a button — it is a button but not visible as one"* the report names.
  //
  // `+ New project` NAVIGATES TO DOMAINS, by design: Domains stays the one
  // place a project is created, one form and one set of refusals. A primary
  // face is honest about intent and its accessible name keeps "in Domains",
  // so the destination is announced before the press rather than discovered
  // after it.
  const head = renderSidebarHead({
    title: 'Projects',
    primary: {
      label: '+ New project',
      id: 'mem-new-project',
      className: 'mem-new-project',
      // F7 (audit 2026-12-01, P6-V8): ONE primary per view — on Projects the
      // needs-you fix (or "Connect an agent harness") wins it, so the
      // sidebar's create door is drawn as an outline (the mockup's).
      kind: 'secondary',
    },
    // P7-11 (owner 2026-12-02): Check again moved to the Agent harnesses
    // tab, where the checks it re-reads are shown.
  });

  if (state.loading) {
    setSidebar(head + gatedLoader(loadGate, 'Loading…', 'sidebar-hint'), token);
    return;
  }
  if (state.indexError) {
    // A FAILURE, not a hint. renderStatus carries its state in a 3px rail
    // (a BORDER, so its floor is 3:1, which --danger-text clears in both
    // themes) while the words stay at --text/--text-2, which clear the 4.5:1
    // text floor. The old `.mem-error-text` painted the whole sentence in
    // --danger-text: the state was decoded from colour, and read as a dimmer
    // version of the description directly above it.
    setSidebar(head + renderStatus({
      state: 'danger',
      title: 'Could not load this project’s context',
      detail: state.indexError,
      support: supportOf(state.indexError),
    }), token);
    return;
  }
  if (!state.projects.length) {
    setSidebar(head +
      renderDescription(state.domainsScanned === 0
        ? 'No domains yet. A project lives inside a domain; create one in Your brain first.'
        : 'No projects yet. + New project adds one to a domain.'),
      token);
    return;
  }

  // Hoisted into a local rather than inlined into the setSidebar() call
  // below: test-next-memory-view §9 reads the token argument within a
  // 12-line window of the call, and it is right to — a call whose arguments
  // no longer fit on a screen is a call whose token is easy to drop.
  // PHASE 2: Pro adds a filter field over the list (by project or domain name).
  const q = isPro() ? String(state.projectFilter || '').trim().toLowerCase() : '';
  const listed = q ? state.projects.filter((p) => p && (String(p.project) + ' ' + String(p.domain)).toLowerCase().includes(q)) : state.projects;
  const filter = isPro()
    ? '<div class="prj-sidebar-filter"><input type="search" class="prj-search" id="prj-filter" placeholder="Filter projects…"'
      + ' aria-label="Filter projects" autocomplete="off" value="' + escapeHtml(state.projectFilter || '') + '"></div>' : '';
  const rows = filter + agentsHereRow() + renderProjectGroups(
    listed, state.agentsHere ? null : state.activeDomain, state.agentsHere ? null : state.activeProject, state.domainIdentity, isPro(), prjSidebarMark, prjSidebarDoor,
    (p) => projectMenu({ domain: p.domain, project: p.project, place: 'list' }));
  // v3.76.0 (F4): what the grouping was cut on, for the tick to compare.
  sidebarBandSig = sidebarBandSignature(state.projects);

  // NO FOOT CARD, and no `.mem-projects-head` either. The first was a lock
  // glyph and a sentence under the list, belonging to nothing; the second was
  // an eyebrow captioning two ghost buttons. Both are gone, and what is left
  // is the shape all three sidebars share: a title, two actions, and groups.
  // P7-12 / S4: a refresh of the same list is a patch (focus and scroll stay).
  const liveList = typeof document !== 'undefined' && typeof document.querySelector === 'function'
    ? document.querySelector('#sidebar .mem-row[data-mem-project]') : null;
  if (liveList && typeof patchSidebar === 'function' && typeof prjLedger !== 'undefined' && prjLedger && typeof prjLedger.begin === 'function') patchSidebar(head + rows, token);
  else setSidebar(head + rows, token);
  seedKeptReadings(token);
  seedNeedsSummary(token);
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PROJECTS PAGE (phase 2 of the Simple/Pro redesign, 2026-11-27)
// ═══════════════════════════════════════════════════════════════════════════
//
// The owner's verdict on the five-step Context page (ANALYSIS-pro-ux §A) was
// that it followed the storage model, hid the value behind folds and showed
// the measuring instrument instead of the answer. It is now ONE object page
// (shared/object-page.js): the project's name, one status sentence, and a tab
// strip — Now · Agents · Starting kit, and in Pro History · Budget · Computers.
//
// WHO DECIDES WHAT. This view still owns the state, every request and every
// listener (the loaders, the brief editor, the add doors, the setup check and
// its actions are unchanged). views/projects/model.js decides what the page
// SAYS from that state; views/projects/page.js draws it from kit parts. The
// functions below only gather the state into those models.
//
// THE TAB IS REMEMBERED per browser (a convenience, never state that must
// survive): a Pro-only tab falls back to Now while Pro is off.

const PROJECTS_TAB_KEY = 'curator-projects-tab-v1';
function readRememberedTab() {
  try {
    const v = localStorage.getItem(PROJECTS_TAB_KEY);
    return TAB_ITEMS.some((t) => t.id === v) ? v : 'now';
  } catch { return 'now'; }
}
function rememberTab(id) {
  try { localStorage.setItem(PROJECTS_TAB_KEY, id); } catch { /* private window — the app forgets */ }
}
/** The tab drawn now: the remembered one, or Now when it is Pro-only and Pro is off. */
function currentTab() {
  if (!state.tab) state.tab = readRememberedTab();
  // Release 6.1: History, Budget and Computers folded into Now, Starting kit
  // and Agent harnesses (page.js RETIRED_TABS).
  if (Object.prototype.hasOwnProperty.call(RETIRED_TABS, state.tab)) state.tab = RETIRED_TABS[state.tab];
  return activeTab(TAB_ITEMS, state.tab, isPro()) || 'now';
}

/** A save row's age in seconds, by this view's one clock. */
function prjSeconds(row) { return effectiveSave(row).seconds; }

/** A raw machine id → its display name among this project's machines. */
function prjMachineName(raw) {
  const read = state.projectRead;
  const scopes = (read && Array.isArray(read.scopes)) ? read.scopes : [];
  const s = setupFor();
  // This computer is "this computer" everywhere on the page (the sentence,
  // the rows and the tables say it the same way; A26).
  if (s && s.data && thisComputerNames(s.data).has(raw)) return 'this ' + thisMachine();
  // v4.12.0 (C-1): another computer by the name it published.
  const friendly = computerLabel(raw, prjComputerNames(), null);
  if (friendly) return friendly;
  const names = s && s.data ? machineNamesOf(s.data) : null;
  if (names && names.has(raw)) return names.get(raw);
  // v4.17.0 (SIMPLIFY #13): never a raw machine id on screen — the tidied name, or "another computer".
  const tidy = machineDisplayName(raw, scopes.map((x) => x && x.machine));
  return tidy && tidy !== raw ? tidy : 'another computer';
}

/** The harness rows for the project on screen, or null before the check answers. */
function prjHarnessRows() {
  const s = setupFor();
  return s && s.data ? harnessRows(s.data, { machineWord: thisMachine() }) : null;
}

/**
 * THE NEWEST PAIR'S READ, kept apart from the OPEN pair. Opening an earlier
 * note in the reader moves `state.detail` to that pair; the Now card must go
 * on showing the newest note, so its read is remembered here whenever the
 * open pair IS the newest one.
 */
function prjNewestDetail(newest) {
  const k = activeKey();
  // audit B1: the decision is model.js's `nowCardRead`; a newest pair that is
  // neither open nor kept is FETCHED (maybeLoadNewest, after the paint).
  const r = nowCardRead({ newest, open: state.detail, kept: state.nowDetail, key: k });
  if (r.keep) state.nowDetail = r.keep;
  state.nowWant = r.fetch ? { key: k, ...r.fetch } : null;
  return r.detail;
}

/** The fetch prjNewestDetail asked for, once per (pair, save). Never throws. */
function maybeLoadNewest(token) {
  const w = state.nowWant;
  if (!w || !state.activeProject) return;
  const id = [w.key, w.scope, w.machine || '', w.sig].join('\n');
  if (state.nowFetching === id || (state.nowFailed && state.nowFailed.id === id)) return;
  state.nowFetching = id;
  const q = { scope: w.scope };
  if (w.machine) q.machine = w.machine;
  const startedAt = Date.now();
  fetchState(state.activeDomain, state.activeProject, q, token).then((read) => {
    if (state.nowFetching === id) state.nowFetching = null;
    if (!isCurrentMount(token) || activeKey() !== w.key) return;
    if (read && read.data) { state.nowDetail = { key: w.key, d: read.data, sig: w.sig, at: startedAt }; state.nowFailed = null; }
    else state.nowFailed = { id, key: w.key, error: (read && read.error) || 'The newest handoff could not be read.' };
    render(token, 'idle');
  }).catch((err) => reportAsyncMountFailure(token, err));
}

/** The status sentence under the project's name. */
function prjSentence(read) {
  const s = setupFor();
  // v4.17.0 (storyboard s05): a project NOT in use on this computer says a
  // FACT — "Last handoff: Travel MacBook, 3 days ago." — never a status word.
  const idle = s && s.data && s.data.projectUse && s.data.projectUse.inUse === false;
  if (idle) {
    const newest = newestScope((read && Array.isArray(read.scopes)) ? read.scopes : [], prjSeconds);
    if (newest) {
      const here = s.data && thisComputerNames(s.data).has(newest.machine);
      const where = here ? (prjHereName() || 'this computer') : prjMachineName(newest.machine);
      const age = formatAge(effectiveSave(newest).seconds);
      return 'Last handoff: ' + where + (age ? ', ' + age : '') + '.';
    }
  }
  return statusSentence({
    read,
    harnessRows: prjHarnessRows(),
    secondsOf: prjSeconds,
    thisNames: s && s.data ? thisComputerNames(s.data) : null,
    machineWord: thisMachine(),
    machineName: prjMachineName,
    readonly: !!(read && read.readonly) || !!(state.detail && state.detail.readonly),
  });
}

/** This project's capture read (7-day saves per harness, the relay's saves), or null. */
function prjCapture() {
  return state.capture && state.capture.domain === state.activeDomain && state.capture.project === state.activeProject
    ? state.capture.data : null;
}

/** Is a raw machine id THIS computer? (from the setup check's install names) */
/** This computer's friendly name, or null before GET /api/computers answers. */
/** H1: each other computer's saves on GitHub not here yet, by its friendly
 *  name (the relay's lanes) — from this project's setup reading. */
function prjSavesWaiting() {
  const s = setupFor();
  if (!s || !s.data) return [];
  const names = prjComputerNames();
  return physicalOf(s.data).filter((g) => !g.thisComputer && Array.isArray(g.waitingScopes) && g.waitingScopes.length)
    .map((g) => ({ name: friendlyGroupName(g, names), count: g.waitingScopes.length }));
}

function prjHereName() {
  const n = prjComputerNames();
  return n && n.here ? n.here.name : null;
}

/**
 * v4.13.0 (N-10, CONTRACT §1.9) — THE SAVES WINDOW of the open project:
 * GET …/saves?days=7|30|all, read after the paint, once per (project, range,
 * newest save). Integrated: P1's route is the only source (the capture
 * fallback P3 drew while the route 404'd is gone — it was never tested). A
 * re-read for a newer save keeps the last answer for the same project and
 * range on screen until it lands (no skeleton, no shift: e2e-projects R4).
 */
const savesByKey = new Map();
const lastSaves = new Map();
const savesPairKey = () => [state.activeDomain, state.activeProject, prjDays()].join('\n');
const SAVES_LIMIT = 500;
/** The range on screen: Simple is always the week; Pro remembers its chip. */
function prjDays() {
  if (!isPro()) return 7;
  return state.handoffDays === 30 || state.handoffDays === 'all' ? state.handoffDays : 7;
}
/** The panel's stretch: the day, unless Pro chose another. */
const prjPanelDays = () => (isPro() && [7, 30, 'all'].includes(state.handoffDays) ? state.handoffDays : 1);
function prjSavesKey(read) {
  const scopes = (read && Array.isArray(read.scopes)) ? read.scopes : [];
  const newest = newestScope(scopes, prjSeconds);
  return [state.activeDomain, state.activeProject, prjDays(), newest ? (newest.scope + '|' + (newest.machine || '') + '|' + (newest.writtenAt || '')) : ''].join('\n');
}
function maybeLoadSaves(token) {
  const read = state.projectRead;
  const d = state.activeDomain;
  const p = state.activeProject;
  if (!d || !p || !read) return;
  const key = prjSavesKey(read);
  if (savesByKey.has(key)) return;
  savesByKey.set(key, { loading: true, resp: null, error: null, fallback: false });
  const days = prjDays();
  const url = '/api/memory/' + encodeURIComponent(d) + '/' + encodeURIComponent(p) + '/saves?days=' + encodeURIComponent(String(days)) + '&offset=0&limit=' + SAVES_LIMIT;
  fetch(url).then(async (res) => {
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (res.ok && savesOf(body)) return { resp: body };
    return { error: failText(body, res.status, 'The saves could not be read.') };
  }).catch((err) => ({ error: plainError(err) })).then((got) => {
    savesByKey.set(key, { loading: false, resp: got.resp || null, error: got.error || null });
    if (got.resp) lastSaves.set([d, p, days].join('\n'), got.resp);
    if (isCurrentMount(token) && state.activeDomain === d && state.activeProject === p) {
      render(token, 'idle');
      if (prjDrawerOpen && ['save', 'older', 'history'].includes(prjDrawerOpen.kind)) refreshPrjDrawer(token);
    }
  });
}
/** The saves reply the page draws: the route's, or the fallback's (null while out). */
function prjSavesResp(read) {
  const got = savesByKey.get(prjSavesKey(read));
  if (got && got.resp) return got.resp;
  // Stale while it revalidates: the last answer for this project and range.
  if (!got || got.loading) return lastSaves.get(savesPairKey()) || null;
  return null;
}
function prjSavesError(read) {
  const got = savesByKey.get(prjSavesKey(read));
  return got && got.error ? got.error : null;
}
/** The timeline's options: the computers by their friendly names (C-1). */
function prjTimelineOpts() {
  return {
    pro: isPro(), machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName(), machineWord: thisMachine(),
    computerSub: (raw) => {
      const c = computerOfMachineFor(raw);
      // Fix round 2 (H1), kept: a newer save waiting on GitHub is said under its lane.
      const w = c ? prjSavesWaiting().find((x) => x.name === c.name) : null;
      if (w) return w.count === 1 ? '1 newer handoff waiting' : fmtCount(w.count) + ' newer handoffs waiting';
      return c && c.lastBackupKnown && c.lastBackupAt ? AS_OF_BACKUP_WORD(fmtAge(c.lastBackupAt) || 'earlier') : '';
    },
  };
}
function computerOfMachineFor(raw) {
  const names = prjComputerNames();
  if (!names || !raw) return null;
  return names.byMachine.get(raw) || null;
}

/**
 * THE SAVES THE DRAWER CAN OPEN, by press key: a timeline dot ("b3", or a
 * crowd "b3+b4"), an Older handoffs row ("o2"), an Every save row ("e17").
 * Rebuilt with every paint of the Handoffs tab (prjNowModel).
 */
let prjSaveIndex = new Map();
function prjSavesOfKey(key) {
  const out = [];
  for (const k of String(key || '').split('+')) {
    const b = prjSaveIndex.get(k);
    if (b) out.push(...b);
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
function prjIndexSaves(resp, timeline, older) {
  const idx = new Map();
  if (timeline) for (const [k, b] of timeline.byKey) idx.set(k, b.saves);
  const r = savesOf(resp);
  if (r) r.saves.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).forEach((s, i) => idx.set('e' + i, [s]));
  for (const g of (older && older.groups) || []) for (const row of g.rows) idx.set(row.key, [row.save]);
  prjSaveIndex = idx;
}

/** v4.20.0: the panel's own dots, beside the rows of Every save and Earlier work. */
function prjIndexPanel(t) {
  if (!t) return;
  for (const [k, b] of t.byKey) prjSaveIndex.set(k, b.saves);
  const own = t.saves.filter((x) => t.byKey.has(x.key));
  if (own.length) state.timelineLatestKey = own[own.length - 1].key;
}

/** ONE SAVE'S READ (CONTRACT §1.10), cached by its identity. */
const oneSaveCache = new Map();
const saveSig = (s) => [s.stream || '', s.machine || '', s.at || ''].join('\n');
function maybeLoadOneSave(s, token) {
  if (!s || !state.activeDomain || !state.activeProject) return;
  const sig = state.activeDomain + '\n' + state.activeProject + '\n' + saveSig(s);
  if (oneSaveCache.has(sig)) return;
  oneSaveCache.set(sig, null);
  const d = state.activeDomain;
  const p = state.activeProject;
  const q = new URLSearchParams({ stream: s.stream || '', computer: s.machine || '', at: s.at || '' }).toString();
  fetch('/api/memory/' + encodeURIComponent(d) + '/' + encodeURIComponent(p) + '/handoff?' + q).then(async (res) => {
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    // Integrated: P1's route only (the pair-read fallback P3 drew while it 404'd is gone).
    return res.ok && body && body.ok ? body : { ok: false, error: failText(body, res.status, 'This save could not be read.') };
  }).catch((err) => ({ ok: false, error: plainError(err) })).then((got) => {
    oneSaveCache.set(sig, got);
    if (isCurrentMount(token) && prjDrawerOpen && prjDrawerOpen.kind === 'save') refreshPrjDrawer(token);
  });
}
function oneSaveOf(s) {
  if (!s) return null;
  return oneSaveCache.get(state.activeDomain + '\n' + state.activeProject + '\n' + saveSig(s)) || null;
}



function prjIsHere(raw) {
  const s = setupFor();
  return !!(s && s.data && thisComputerNames(s.data).has(raw));
}

/** A notice that asks for a press is a NEEDS-YOU item (amber, its one fix);
 *  one without a press stays a notice — neutral, never amber (P6-V6). */
function prjSplitNotices(list, idPrefix) {
  const needs = [];
  const rest = [];
  (Array.isArray(list) ? list : []).forEach((n, i) => {
    const a = n && Array.isArray(n.actions) ? n.actions.find((x) => x && x.label && x.attrs) : null;
    if (n && n.tone === 'attention' && a) needs.push({ id: idPrefix + i, icon: 'choice', reason: n.title, detail: n.line || '', fix: { label: a.label, attrs: a.attrs } });
    else if (n) rest.push(n.tone === 'attention' ? { ...n, tone: 'info' } : n);
  });
  return { needs, rest };
}

/**
 * Is the newest note on screen a read that STARTED after the project's last
 * write? Then the Now card already shows that write, and "An agent saved here
 * since you opened this page" would be false on this page (merge leftover e,
 * 2026-12-03: e2e-projects R4's layout shift of 0.0226 was that row appearing
 * after three saves the card had already drawn). `state.staleWrite` itself is
 * unchanged: it still speaks for the document open in the reader.
 */
function prjNewestReadSinceWrite() {
  const k = activeKey();
  // A newer save the card has already ASKED for (prjNewestDetail runs first in
  // the same paint): the card is about to draw it, so the row would appear for
  // one read and go again — two shifts (measured: CLS 0.11–0.14). A read that
  // FAILED is not following: the row stands.
  const w = state.nowWant;
  if (w && w.key === k && !(state.nowFailed && state.nowFailed.key === k)) return true;
  const nd = state.nowDetail;
  if (!nd || nd.key !== k || !Number.isFinite(nd.at)) return false;
  const row = (state.projects || []).find((p) => p.domain === state.activeDomain && p.project === state.activeProject);
  const wroteAt = row && row.lastWriteAt ? Date.parse(row.lastWriteAt) : NaN;
  return Number.isFinite(wroteAt) && nd.at >= wroteAt;
}


/** The newest note's warnings (Now's notices), split into needs-you items
 *  (with a press) and plain notices. One read, shared by the tab and the
 *  page's needs count. */
function prjNowSplit(read) {
  const scopes = (read && Array.isArray(read.scopes)) ? read.scopes : [];
  const newest = newestScope(scopes, prjSeconds);
  const nd = prjNewestDetail(newest);
  const d = state.detail;
  const cur = nd && nd.current && nd.current.present ? nd.current : null;
  const readonly = !!(d && d.readonly) || !!(read && read.readonly);
  const els = newerOnAnotherMachine(scopes, nd || d);
  const n = unlistedCount(read);
  const machines = d && typeof d.unlistedMachines === 'number' && d.unlistedMachines > 0 ? d.unlistedMachines : 0;
  const unlistedReason = (read && typeof read.unlistedReason === 'string' && read.unlistedReason)
    ? read.unlistedReason
    : n + ' director' + (n === 1 ? 'y entry is' : 'ies are') + ' not addressable by name. They are on disk and are NOT read.';
  const src = cur || newest || {};
  return prjSplitNotices(nowNotices({
    readonly,
    staleWrite: !!state.staleWrite && !prjNewestReadSinceWrite(),
    lastSaveKind: src.lastSaveKind || null,
    lastSaveNote: firstNote(src.lastSaveNotes),
    lastSaveNotes: Array.isArray(src.lastSaveNotes) ? src.lastSaveNotes : null,
    sharedHandoffs: scopes.filter((x) => x && x.harnessShared === true)
      .map((x) => ({ scope: x.scope, who: (x.harnesses || []).slice(0, 4).join(' and ') })),
    elsewhere: els ? { machine: prjMachineName(els.machine), scope: els.scope, age: formatAge(effectiveSave(els).seconds) } : null,
    unlisted: (n || machines) ? { reason: unlistedReason + (machines ? ' ' + machines + ' computer folder' + (machines === 1 ? ' is' : 's are') + ' also unreadable.' : '') } : null,
    truncated: !!(cur && cur.truncated),
    sanitised: !!(cur && cur.sanitisedOnRead),
  }), 'now:');
}

/** The first visit's three steps (j, j2): the rail, and the ONE button of
 *  the step that is pending (P7-10's primary before a first save). */
function prjFirstRail(data) {
  const word = thisMachine();
  const steps = connectChecklist({ harnessRows: prjHarnessRows(), setup: data }).filter((s) => !s.pre);
  const pending = steps.find((s) => !s.done) || null;
  const rail = steps.map((s) => ({ label: s.title, state: s.done ? 'done' : s === pending ? 'now' : 'todo', sub: s.line || '' }));
  const tools = (data && data.tools) || [];
  const first = tools[0] || null;
  const repo = data && data.repo && (data.repo.display || data.repo.path) ? (data.repo.display || data.repo.path) : '';
  let actions = [];
  let note = '';
  // v4.17.0 (A8): a step that sets something up is ONE door into Setup at its flow.
  const stepFlow = { connect: 'connect', tell: 'instructions', folder: 'folder', skills: 'skills' };
  if (pending && (pending.action || stepFlow[pending.key])) {
    actions = [{ label: FIX_IN_SETUP, attrs: { 'data-setup-door': JSON.stringify(projectTarget(state.activeDomain, state.activeProject, stepFlow[pending.key] || null, { harness: first ? first.id : undefined })) }, id: 'prj-first-door' }];
  }
  if (pending && pending.key === 'tell' && data && data.repo) {
    actions.push({ label: 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': first ? (first.reads && first.reads[0]) || 'AGENTS.md' : 'AGENTS.md' } });
  }
  if (pending && pending.key === 'save' && first) {
    actions = [{ label: 'Copy the first message', attrs: { 'data-setup-act': 'copy-first-task', 'data-tool': first.id, 'data-prompt': firstTaskPromptOf(data) }, id: 'prj-first-message' }];
    note = 'for ' + (first.label || first.id) + (repo ? ', in ' + repo : '') + ' on this ' + word;
  }

  return { steps: rail.slice(0, 5), actions, note };
}
/** The first message a harness is given (setup-step.js firstTaskPrompt's words). */
function firstTaskPromptOf(data) {
  const project = data && typeof data.project === 'string' ? data.project : 'this project';
  const domain = data && typeof data.domain === 'string' ? data.domain : '';
  return 'Load the project context for "' + project + '"' + (domain ? ' in the "' + domain + '" domain' : '')
    + ' from The Curator (get_project_context), read the latest handoff, tell me in two lines where the work stands,'
    + ' then save your working state (save_working_state).';
}


/** The note card's monogram (audit m8): the SAME as its pick — by the tool's id
 *  when the setup check knows the harness, else from the label. */
function prjMonoOf(newest, who, data) {
  if (!who) return '';
  const tools = (data && data.tools) || [];
  const t = tools.find((x) => x && (x.id === (newest && newest.harness) || x.label === who));
  return t ? monogram(t.id, t.label || who) : monogram(newest && newest.harness, who);
}

/** NEXT SESSION — the model for views/projects/page.js nowPanel (P7-1, P7-3, P7-6, P7-10). */
function prjNowModel(read) {
  const scopes = (read && Array.isArray(read.scopes)) ? read.scopes : [];
  const newest = newestScope(scopes, prjSeconds);
  const nd = prjNewestDetail(newest);
  const d = state.detail;
  const cur = nd && nd.current && nd.current.present ? nd.current : null;
  const readonly = !!(d && d.readonly) || !!(read && read.readonly);
  const split0 = prjNowSplit(read);
  const onThis = (x) => !!x && x.domain === state.activeDomain && x.project === state.activeProject;
  const deleteHtml = (!readonly && onThis(state.wsDelete) ? wsDeleteCardHtml(state.wsDelete) : '')
    + (onThis(state.wsDeleteOutcome)
      ? '<div class="mem-wsdel-outcome" role="status"><span>' + escapeHtml(state.wsDeleteOutcome.text) + '</span>'
        + '<button type="button" class="btn btn-ghost btn-xs" id="mem-ws-del-dismiss">Dismiss</button></div>'
      : '');
  const pro = isPro();
  const s = setupFor();
  const data = s && s.data;
  const word = thisMachine();
  const lastOf = cur || newest || {};
  const m = {
    pro,
    notices: split0.rest.slice(),
    // v4.18.0 (P13): a normalised ("noted") save's note lives in that save's reader (Pro), never on this tab.
    hasSave: scopes.length > 0,
    error: state.detailError && !nd ? state.detailError : null,
    deleteHtml,
  };
  // Audit M1 (never-hide): before the first save the needs-you items are
  // drawn too — under the rail, whose pending step keeps the primary.
  if (!m.hasSave) { m.rail = prjFirstRail(data); m.needs = prjNeeds(read); return m; }
  m.needs = prjNeeds(read);
  // Owner Q2: "Folder not set" is a quiet line, not a need: out of the list and out of the count, its door stays.
  m.folderQuiet = m.needs.find((n) => n && n.rawId === 'folder') || null;
  if (m.folderQuiet) m.needs = m.needs.filter((n) => n !== m.folderQuiet);
  m.snoozedHtml = prjSnoozedLineHtml();
  // Changes to commit or push stop no session: Copy “continue” prompt stays the primary beside them (v4.21.1).
  m.primary = primaryByState({ hasSave: true, needs: m.needs.filter((n) => n.cls !== 'commit').length });
  const openIsNewest = !d || (newest && d.scope === newest.scope && (d.machine || null) === (newest.machine || null));
  const eff = effectiveSave(cur || newest);
  const who = (newest && (newest.harnessLabel || newest.harness)) || harnessOf(nd) || '';
  const computer = nd && nd.machineIsThisMachine === true ? (prjHereName() || 'this ' + thisMachine())
    : newest && newest.machine ? prjMachineName(newest.machine) : '';
  if (cur) {
    const split = splitHandoffPreamble(cur.text || '');
    const c = noteCardModel(split.body);
    m.note = {
      by: [who, computer, formatAge(eff.seconds)].filter(Boolean).join(' · '),
      mono: prjMonoOf(newest, who, data),
      title: (split && split.headline) || (newest && newest.headline) || (newest && newest.scope) || 'Handoff',
      line: c.line,
      counts: c.counts,
      // H11 (fix round 2): no byte count on the note card (the drawer has it).
      size: '',
      targetId: openIsNewest ? 'mem-ws-active' : 'prj-note-open',
    };
  } else if (nd && nd.current && !nd.current.present) {
    m.notices.push({ tone: 'info', title: nd.message || 'Nothing has been saved under this name on this computer yet.' });
  } else if (state.nowFailed && state.nowFailed.key === activeKey()) {
    m.notices.push({ tone: 'error', title: 'The newest handoff could not be read.', line: state.nowFailed.error });
  } else if (newest && (newest.headline || newest.scope)) {
    // P7-12 / S5: the note's own read is still out — the card is drawn at
    // once from the project read's index entry (headline, harness, age);
    // its one line and counts fill in when the note lands.
    m.note = {
      by: [who, computer, formatAge(eff.seconds)].filter(Boolean).join(' · '),
      mono: prjMonoOf(newest, who, data),
      title: newest.headline || newest.scope,
      line: '',
      counts: [],
      size: '',
      targetId: openIsNewest ? 'mem-ws-active' : 'prj-note-open',
    };
  } else {
    m.noteWait = 'Reading the handoff…';
  }
  // v4.13.0 (§2): "Who can continue on this computer" — the chips under it
  // are presses (each opens its harness's drawer).
  m.picksLabel = WHO_CAN_CONTINUE;
  // Audit m6: a reading kept on DISK (a relaunch) never draws a fresh-looking
  // "Resumes" before the check answers: its ready picks say Checking….
  m.picks = data ? harnessPicks(data, { machineWord: word, pro }).map((pk) => (s && s.keptAt && s.loading && pk.kind === 'ready' ? { ...pk, kind: 'working', word: 'Checking…' } : pk))
    : (s && s.error ? [] : [{ id: 'checking', mono: '', name: 'This ' + word, kind: 'working', word: 'Checking…' }]);
  if (s && s.error && !data) m.notices.push({ tone: 'info', title: 'Could not check this ' + word + '.', line: String(s.error) });
  // v4.13.0 (N-10): the saves timeline is the tab's picture in BOTH modes.
  const resp = prjSavesResp(read);
  const days = prjDays();
  const tm = resp ? handoffsTimeline(resp, prjTimelineOpts()) : null;
  state.timelineLatestKey = tm ? tm.latestKey : null;
  m.timeline = {
    model: tm, days, width: relayWidthFor(typeof window !== 'undefined' ? window.innerWidth : NaN),
    error: resp ? null : prjSavesError(read),
    words: resp && !tm ? (days === 7 ? 'No save in the last 7 days.' : days === 30 ? 'No save in the last 30 days.' : 'No save yet.') : '',
  };
  const older = resp ? olderHandoffsModel(resp, { pro, machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName() }) : null;
  if (older) older.groups.forEach((g, gi) => g.rows.forEach((r, ri) => {
    r.key = 'o' + gi + '-' + ri;
    r.save = { at: r.at, stream: r.stream, machine: r.machine, kept: 'full', headline: r.title === g.who ? '' : r.title, label: g.who };
  }));
  prjIndexSaves(resp, tm, older);
  m.travel = prjTravel();
  m.older = older ? { total: older.total, line: olderLine(older) } : null;
  const sum = resp ? everySaveSum(resp.totals, { pro, days }) : '';
  m.every = { line: sum || (resp && savesOf(resp) ? fmtCount(resp.saves.length) + ' save' + (resp.saves.length === 1 ? '' : 's') + ' in this range' + (resp.partial ? ' · at least' : '') : 'Reading the saves…') };
  return m;
}


/** AGENT HARNESSES — the model for agentsPanel (P7-7, P7-11). */
function prjAgentsModel() {
  const s = setupFor();
  const data = s && s.data;
  const pro = isPro();
  const word = thisMachine();
  const rest = [];
  const items = data ? needsItems(data, { pro, machineWord: word, rest, hereName: prjHereName() }) : [];
  const folderNeed = items.some((x) => x && x.id === 'folder');
  const conn = connectionNotice(prjCapture());
  // v4.11 (D10): Pro marks the places each harness runs that were FOUND on
  // this computer — from the shared, cached install status, read once (a
  // paint never waits on it; it repaints when it lands).
  let found = null;
  if (pro) {
    const cat = cachedCatalogue();
    if (cat) found = Object.fromEntries(cat.map((e) => [e.id, Object.fromEntries((e.surfaces || []).map((x) => [x.id, x.detected === true ? true : x.detected === false ? false : null]))]));
    else if (!state.prjCatalogueAsked) {
      state.prjCatalogueAsked = true;
      const tk = myMountToken;
      loadCatalogue().then((r) => { if (r && r.ok && isCurrentMount(tk) && isPro()) render(tk); });
    }
  }
  const tbl = data ? stepsTableModel(data, { machineWord: word, hereName: prjHereName(), pro, found, names: prjComputerNames() }) : null;
  if (tbl) {
    const crs = computerRows(data);
    tbl.computers = tbl.computers.map((c) => ({ ...c, index: (crs.find((r) => r.name === c.name) || {}).index }));
  }
  const files = data ? instructionFiles(data) : [];
  const domain = state.activeDomain;
  const project = state.activeProject;
  const here = prjHereName();
  // v4.19.1 (F47): every state word with a fix is its own door into Setup (model.js, views/projects/doors.js).
  const grid = data ? harnessGrid(data, { machineWord: word, pro, names: prjComputerNames() }) : null;
  // F40: while the project is orchestrated, each row says whether it plans or builds, and where.
  const tr = prjTasksResp();
  if (tr) {
    const withRole = (r, id, ids) => { const w = roleWords(tr, id, ids); return w ? { ...r, sub: [w, r.sub].filter(Boolean).join(' · ') } : r; };
    if (grid && Array.isArray(grid.rows)) { const ids = grid.rows.map((r) => r.id); grid.rows = grid.rows.map((r) => withRole(r, r.id, ids)); }
    if (tbl) { const ids = tbl.rows.map((r) => r.tool); tbl.rows = tbl.rows.map((r) => withRole(r, r.tool, ids)); }
  }
  const filesNeed = files.some((f) => f.kind === 'needs-you');
  const routes = prjRouteFacts();
  return {
    pro,
    machineWord: word,
    hereName: here,
    table: tbl,
    // v4.12.0 (a1/a2, C-14): the grid agent harness × computer (Simple; Pro draws the table instead).
    grid,
    routes: !!routes,
    files: files.map((f) => ({ name: f.name, kind: f.kind, word: f.word, readers: f.readers, door: stateFix(f.word, { domain, project, part: 'instructions' }), route: routes && routes[f.name] ? routeOf(f, routes[f.name]) : null })),
    folderNeed,
    filesNeed,
    // v4.21.0 (owner H4): the skills folders are on the tab in BOTH layouts (Instructions and skills).
    skills: data ? skillsFolders(data) : [],
    state: !s || (s.loading && !data) ? 'loading' : data ? 'ok' : 'error',
    checking: !!(s && s.loading),
    error: s && s.error,
    recheckError: data && s.error ? s.error : null,
    notices: rest.map((n) => ({ ...n, tone: 'info' })).concat(conn ? [{ ...conn, tone: 'info' }] : []),
    checkedWords: data && data.checkedAt ? ageWordsFor(data.checkedAt, Date.now(), 'checked') : '',
  };
}

/**
 * v4.17.0 (r2, contract §3.6): "How it travels" for the open project —
 * GET /api/setup/connect/travel?project=<d>/<p>, read after the paint once per
 * project and again on `curator:setup-changed` / a finished Backup run (the
 * view never polls). null until it answers (nothing is drawn, never a guess).
 */
let prjTravelRead = { key: null, data: null, asked: false };
function prjTravel() {
  const k = keyOf(state.activeDomain, state.activeProject);
  if (prjTravelRead.key !== k) prjTravelRead = { key: k, data: null, asked: false };
  if (!prjTravelRead.asked && typeof fetch === 'function' && state.activeDomain && state.activeProject) {
    prjTravelRead.asked = true;
    const tk = myMountToken;
    fetch('/api/setup/connect/travel?project=' + encodeURIComponent(state.activeDomain + '/' + state.activeProject))
      .then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (prjTravelRead.key !== k || !d || d.ok !== true) return;
        prjTravelRead.data = d;
        if (isCurrentMount(tk)) render(tk, 'idle');
      }).catch(() => {});
  }
  return prjTravelRead.data;
}
/** A Setup step finished: the page re-reads what Setup may have changed (contract §3.8). */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('curator:setup-changed', () => {
    prjTravelRead = { key: null, data: null, asked: false };
    prjRoutes = { key: null, files: null, asked: false };
    if (state.activeDomain && state.activeProject && isCurrentMount(myMountToken)) reloadActive(myMountToken).catch(() => {});
  });
}

/**
 * v4.20.0 (F62): a project was renamed or deleted (shared/project-actions.js).
 * The list is read again. A renamed project stays open under its new name; after
 * a delete the next one in the list opens (the one before it at the end). Focus
 * lands on that project's row, never on nothing.
 */
async function projectChanged(change) {
  const token = myMountToken;
  const rows = Array.from(document.querySelectorAll('#sidebar [data-mem-project]'))
    .map((b) => ({ domain: b.dataset.memDomain, project: b.dataset.memProject }));
  const at = rows.findIndex((r) => r.domain === change.domain && r.project === change.project);
  const wasOpen = state.activeDomain === change.domain && state.activeProject === change.project;
  const next = change.action === 'renamed' ? { domain: change.domain, project: change.to } : rows[at + 1] || rows[at - 1] || null;
  forgetProject(change.domain, change.project);
  setupKept.delete(keyOf(change.domain, change.project));
  const got = await fetchIndex(token);
  if (!isCurrentMount(token) || !got) return;
  if (!got.error) {
    state.projects = got.projects;
    state.domainsScanned = got.domainsScanned;
    if (lastIndex) lastIndex = { ...lastIndex, projects: got.projects, domainsScanned: got.domainsScanned };
  }
  const real = next && state.projects.find((p) => p && p.domain === next.domain && p.project === next.project);
  if (wasOpen && real) await selectProject(real.domain, real.project, token);
  else {
    if (wasOpen) { state.activeDomain = null; state.activeProject = null; lastOpened = null; }
    render(token);
  }
  if (!isCurrentMount(token)) return;
  for (const el of [...(next ? document.querySelectorAll('#sidebar [data-mem-project]') : []), document.getElementById('mem-new-project'), document.getElementById('main')]) {
    if (!el || (el.dataset.memProject !== undefined && (el.dataset.memDomain !== next.domain || el.dataset.memProject !== next.project))) continue;
    el.focus({ preventScroll: true });
    if (document.activeElement === el) { if (el.id !== 'main' && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); return; }
  }
}
onProjectChanged((change) => {
  if (state && isCurrentMount(myMountToken)) projectChanged(change).catch((err) => reportAsyncMountFailure(myMountToken, err));
});

/**
 * v4.17.0 (r1, contract §3.4/§3.6): the route facts of this project's
 * instruction files, from Setup's item drill-in (GET /api/setup/connect/item,
 * read after the paint, once per project; null until it answers or when the
 * server has none). { 'CLAUDE.md': RouteFact, … }
 */
let prjRoutes = { key: null, files: null, asked: false };
function prjRouteFacts() {
  const k = keyOf(state.activeDomain, state.activeProject);
  if (prjRoutes.key !== k) prjRoutes = { key: k, files: null, asked: false };
  if (!prjRoutes.asked && typeof fetch === 'function' && state.activeDomain && state.activeProject) {
    prjRoutes.asked = true;
    const tk = myMountToken;
    fetch('/api/setup/connect/item?id=' + encodeURIComponent('project:' + state.activeDomain + '/' + state.activeProject))
      .then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (prjRoutes.key !== k) return;
        const rows = d && d.ok !== false && Array.isArray(d.rows) ? d.rows : d && d.item && Array.isArray(d.item.rows) ? d.item.rows : [];
        const files = {};
        for (const r of rows) {
          const name = r && typeof r.id === 'string' && /^file:/.test(r.id) ? r.id.slice(5) : null;
          if (name && r.route && typeof r.route === 'object') files[name] = r.route;
        }
        prjRoutes.files = Object.keys(files).length ? files : null;
        if (prjRoutes.files && isCurrentMount(tk)) render(tk, 'idle');
      }).catch(() => {});
  }
  return prjRoutes.files;
}


/** The page's needs-you items (P7-3): this computer's to-fix lines, another
 *  copy, the folder, a harness whose first save is left, the documents over
 *  budget and an over-full start, and the note's warnings that ask for a
 *  press — ONE home, the top of Next session. Each item's title says the
 *  EFFECT with the harness's name (P7-4's reason, in a sentence); the
 *  server's sentence is its detail; its › opens the drawer with the steps. */
// ── SNOOZED NEEDS (audit F4) ─────────────────────────────────────────────
// This computer's snoozes (GET /api/needs/snooze), read at most every 30 s.
let prjSnoozes = null;
let prjSnoozesAt = 0;
function loadPrjSnoozes(token) {
  if (typeof fetch !== 'function' || Date.now() - prjSnoozesAt < 30000) return;
  prjSnoozesAt = Date.now();
  fetch('/api/needs/snooze').then((r) => r.json().then((d) => ({ r, d }))).then(({ r, d }) => {
    const items = r.ok && d && d.ok === true && Array.isArray(d.items) ? d.items : null;
    const changed = JSON.stringify(items) !== JSON.stringify(prjSnoozes);
    prjSnoozes = items;
    if (changed && items && items.length && isCurrentMount(token)) render(token, 'idle');
  }).catch(() => { prjSnoozes = null; });
}
/** The `until` of a harness need snoozed now on this computer, else null —
 *  the key and item Home snoozed it with (`agents:<d>/<p>:<harness>:<reason>`,
 *  { key, word: the harness's P7-4 word }). */
function prjSnoozedUntil(it, data, domain, project) {
  if (!Array.isArray(prjSnoozes) || !prjSnoozes.length || !it || !it.tool || !data) return null;
  const t = (Array.isArray(data.tools) ? data.tools : []).find((x) => x && x.id === it.tool);
  let w = null;
  try { w = t ? harnessState(t, data).word : null; } catch { w = null; }
  if (!w) return null;
  const key = SNOOZE_RULE.harnessNeedKey(domain, project, it.tool, snoozeReasonId(w));
  const e = prjSnoozes.find((x) => x && x.key === key);
  return e && SNOOZE_RULE.isSnoozed({ key, word: w }, e, Date.now()) ? e.until : null;
}
/** The snoozed needs of the open project (drawn grey under the list). */
let prjSnoozedNow = [];

function prjNeeds(read) {
  const s = setupFor();
  const data = s && s.data;
  const kit = prjKitNeeds(read);
  const now = read && Array.isArray(read.scopes) && read.scopes.length ? prjNowSplit(read).needs : [];
  const items = needsItems(data || null, { pro: isPro(), machineWord: thisMachine(), extra: now.concat(kit), hereName: prjHereName(), names: prjComputerNames() });
  const snoozedOut = [];
  if (typeof prjSnoozedNow !== 'undefined') prjSnoozedNow = snoozedOut;
  const toFix = Array.isArray(data && data.toFix) ? data.toFix.filter(Boolean) : [];
  const tools = (data && data.tools) || [];
  // v4.21.1 (P2): changes to commit or push, from Setup's one answer. Its row names the project file too, so that file's own row is not drawn beside it.
  let commit = null;
  let own = null;
  try {
    commit = commitOf(setupLeftNow(), 'project:' + state.activeDomain + '/' + state.activeProject);
    own = commitNeed(commit, state.activeDomain, state.activeProject);
  } catch { commit = null; }
  const covered = (it) => !!commit && commit.list[0].files.includes('.curator-project') && /^fix:marker-un(committed|pushed):/.test(it.id);
  return items.map((it) => {
    const m = /^fix:(\d+)$/.exec(String(it.id || ''));
    const f = m ? toFix[Number(m[1])] : null;
    const t = it.tool ? tools.find((x) => x && x.id === it.tool) : null;
    const title = f && t ? needTitle(f.kind, t.label || t.id, f) : null;
    // One name everywhere (P7-14): the instruction block's copy is "Copy the instructions".
    const fix = it.fix && it.fix.attrs && it.fix.attrs['data-setup-act'] === 'copy-block' ? { ...it.fix, label: COPY_INSTRUCTIONS } : it.fix;
    // Where the row's › goes: model.js needOpens (a wrong marker → the instructions drawer, with Change folder).
    const opens = needOpens(f, t, it.id);
    // Audit M5 (mockups b, h): the row is ONE short line — where, and the
    // one thing to do. The server's sentence, its steps and the missing
    // words are in the drawer the row's › opens; a row with no drawer keeps
    // its own first sentence, in plain steps.
    const detail = opens ? needShortLine(f, it.detail || it.reason) : plainSteps(it.detail);
    // Audit m10: an id keyed on WHAT the item is (kind + harness), never its
    // index — a kept button can never silently become another fix.
    const id = f ? 'fix:' + f.kind + ':' + (f.tool || 'project') : it.id;
    // v4.17.0 (A8, s01): the fix is ONE "Fix in Setup" at the flow that fixes it
    // (Back up now and What they read's own choices stay, they are not setup).
    const cls = classOfNeed(it, f ? reasonWordOfItem(f) : prjReasonWord(it, data));
    return { ...it, rawId: it.id, id, cls, reason: title || it.reason, detail, fix: needFix({ ...it, fix, reason: title || it.reason, detail }, state.activeDomain, state.activeProject, cls), opens };
  }).filter((it) => !covered(it)).concat(own || []).map((it, i, all) => (all.findIndex((x) => x.id === it.id) === i ? it : { ...it, id: it.id + ':' + i }))
    // Audit F4: a need snoozed on Home leaves this list's ◆ too; it is said below it, grey.
    .filter((it) => {
      const until = typeof prjSnoozedUntil === 'function' ? prjSnoozedUntil(it, data, state.activeDomain, state.activeProject) : null;
      if (until) { snoozedOut.push({ ...it, until }); return false; }
      return true;
    });
}

/** "N snoozed on this computer · back ‹day› — ‹what›" (grey; audit F4). '' when none. */
function prjSnoozedLineHtml() {
  const list = Array.isArray(prjSnoozedNow) ? prjSnoozedNow : [];
  if (!list.length) return '';
  const back = list.map((x) => Date.parse(x.until)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  return '<p class="prj-sub prj-snoozed" data-state="off">' + kitMarker('off', { word: list.length + ' snoozed on this computer' + (Number.isFinite(back) ? ' · back ' + fmtBackDay(back) : '') })
    + ' <span>' + escapeHtml(list.map((x) => x.reason).filter(Boolean).join(' · ')) + '</span></p>';
}

/** What they read's needs-you items (both are attention in v4.x, with a press).
 *  v4.13.0: each press opens What they read's own drawer (the documents, or
 *  Change window or budget…); the start's size is read-model.js's picture,
 *  the same arithmetic the tab draws. */
function prjKitNeeds(read) {
  const out = [];
  const readonly = !!(state.detail && state.detail.readonly) || !!(read && read.readonly);
  const facts = foundationsFacts(read);
  const budgetSentence = foundationsBudgetWarning(facts);
  if (budgetSentence) {
    out.push({ id: 'kit:docs-over', icon: 'markdown', reason: 'The always-read documents are over their budget.', detail: budgetSentence,
      fix: readonly ? { label: 'Open What they read', attrs: { 'data-prj-act': 'tab-kit' } } : { label: 'Choose documents', attrs: { 'data-prj-act': 'documents-open' } } });
  }
  const ss = sessionStartFor();
  const pic = ss && ss.data ? rdPictureModel({ ss: ss.data, settings: state.ctxSettings || null, pro: isPro() }) : null;
  if (pic && pic.overLine) {
    out.push({ id: 'kit:over', icon: 'clock', reason: pic.overLine, detail: pic.shareLine,
      fix: { label: 'Change window or budget', attrs: { 'data-prj-act': 'budget-open' } } });
  }
  return out;
}

/** The selected tab's panel. A tab that cannot be drawn is a neutral line in
 *  its place, never the whole page's error card. */
function prjPanelHtml(tab, read) {
  try { return prjPanelHtmlOf(tab, read); } catch (err) {
    console.warn('[projects] the tab could not be drawn', err);
    return notice({ tone: 'error', title: 'Could not draw this tab.', line: String((err && err.message) || err || '') });
  }
}
function prjPanelHtmlOf(tab, read) {
  if (state.detailError && !read) {
    return notice({ tone: 'error', title: 'Could not read this project’s context.', line: state.detailError });
  }
  // P7-12: a tab with no data yet is its skeleton, in its final shape.
  if (typeof loadPrjSnoozes === 'function') loadPrjSnoozes(myMountToken);
  if (tab === 'agents') return agentsPanel(prjAgentsModel());
  // v4.13.0: What they read is the mounted tab's slot (it reads for itself).
  if (tab === 'kit') return prjKitSlotHtml(read);
  if (!read) return loadingPanel('Reading this project…', 'now');
  // v4.18.0 (§7): orchestration on → Tasks (Simple) / the Board (Pro), one model.
  const tr = prjTasksResp();
  if (tr) {
    const e = tasksStore.get(state.activeDomain, state.activeProject);
    const tm = prjTasksModel(tr);
    const now = prjNowModel(read);
    const input = prjPanelInput(tr, tm);
    const past = !!input.past;
    const saves = { saves: past ? planHistory.saves(state.activeDomain, state.activeProject, prjStamp(tr)) : prjSavesResp(read), days: past ? 7 : prjPanelDays(), machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName(), keptFrom: input.keptFrom,
      width: prjPanelWidth(), error: prjSavesError(read) };
    saves.model = panelTimeline(prjPanelNow(tr, tm), saves);
    prjIndexPanel(saves.model);
    return nowPanel({ ...now, tasks: tm, panel: input, panelSaves: saves, tasksError: e && e.error ? e.error : null, ...(past ? { deleteHtml: '', folderQuiet: null } : {}) });
  }
  return nowPanel(prjNowModel(read));
}

// ═══ WHAT THEY READ — the seam (v4.13.0, integrator) ══════════════════════
//
// The kit tab is ONE element this view never draws into: a slot marked
// `data-morph-owned`, so a patched paint of the page (shared/morph.js) leaves
// the mounted tab's nodes alone — focus, a selected row and an open drawer
// survive every poll. The tab is mounted once per (mount, project) while its
// slot is on screen, and destroyed when the slot goes (another tab, another
// project, the view left). Two notices this view knows and the tab does not
// stay above the slot: the documents folder's files with no manifest entry,
// and the measurement's own notes.
let rdMount = null;

function prjKitSlotHtml(read) {
  const facts = read ? foundationsFacts(read) : null;
  const ss = sessionStartFor();
  const list = [];
  if (facts && facts.orphanFiles && facts.orphanFiles.length && !facts.manifestNewer) {
    list.push({ tone: 'attention', title: facts.orphanFiles.length + ' file' + (facts.orphanFiles.length === 1 ? ' is' : 's are') + ' in the documents folder with no manifest entry.',
      line: facts.orphanFiles.slice(0, 3).join(', ') + ' — the manifest is written last, so a save that was interrupted leaves the document behind rather than an entry pointing at nothing.' });
  }
  list.push(...routeNoteNotices(ss && ss.data && ss.data.notes));
  return '<div class="prj-stack" data-prj-section="kit">' + list.map((n) => notice(n)).join('')
    + '<div class="rd-slot" id="rd-slot" data-morph-owned=""></div></div>';
}

/** Mount (or re-seat) What they read in its slot; destroy it when the slot is gone. */
function prjMountWhatTheyRead(token) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const slot = document.getElementById('rd-slot');
  const key = String(token) + '\n' + String(state.activeDomain || '') + '\n' + String(state.activeProject || '');
  if (rdMount && (!slot || rdMount.key !== key)) prjUnmountWhatTheyRead();
  if (!slot || !state.activeProject) return;
  if (!rdMount) {
    const host = document.createElement('div');
    host.id = 'rd-host';
    slot.replaceChildren(host);
    const domain = state.activeDomain;
    const project = state.activeProject;
    const read = state.projectRead;
    const api = mountWhatTheyRead(host, {
      domain, project, token,
      readonly: !!(state.detail && state.detail.readonly) || !!(read && read.readonly),
      openReader, isCurrentReader, isCurrentMount, showToast, isPro, onProChange,
      // A write on the tab (the brief, a document, a brain) is also this
      // view's news: its own copy of the project read is forgotten and read again.
      onWrite: () => {
        forgetProject(domain, project);
        if (!isCurrentMount(token) || state.activeDomain !== domain || state.activeProject !== project) return;
        reloadActive(token).catch((err) => reportAsyncMountFailure(token, err));
      },
    });
    // The host element carries the mounted tab's handle: the e2e reads its
    // state() through it (scripts/e2e-what-they-read.mjs), nothing else does.
    host.__whatTheyRead = api;
    rdMount = { key, host, api };
    return;
  }
  if (slot.firstChild !== rdMount.host || slot.childNodes.length !== 1) slot.replaceChildren(rdMount.host);
}

function prjUnmountWhatTheyRead() {
  if (!rdMount) return;
  const m = rdMount;
  rdMount = null;
  try { m.api.destroy(); } catch (err) { console.warn('[projects] What they read did not close cleanly', err); }
  if (m.host && m.host.parentNode) m.host.parentNode.removeChild(m.host);
}

/** Open one of What they read's drawers (a needs-you row's press): the tab first, then the drawer. */
function prjOpenKit(kind, token) {
  if (state.tab !== 'kit') { state.tab = 'kit'; rememberTab('kit'); render(token); }
  prjMountWhatTheyRead(token);
  if (rdMount && rdMount.api && typeof rdMount.api.open === 'function') rdMount.api.open(kind);
}

/** The whole project page (round 3: the tabbed page, P7-5). */
/** How long a check over a reading we already have runs before "Checking…" shows (P7-12). */
const PRJ_QUIET_CHECK_MS = 400;
/** Is the header's "Checking…" shown? Only with nothing to draw yet, or when
 *  a re-check has taken longer than PRJ_QUIET_CHECK_MS (audit M2 / G4). */
function prjCheckingShown(s, now = Date.now()) {
  if (!s) return true;
  if (!s.loading) return false;
  if (!s.data) return true;
  return now - (Number.isFinite(s.since) ? s.since : now) > PRJ_QUIET_CHECK_MS;
}

function renderProjectsPage() {
  const read = state.projectRead;
  const tab = currentTab();
  const pro = isPro();
  const rows = prjHarnessRows();
  const s = setupFor();
  let needs = [];
  if (read) {
    try { needs = prjNeeds(read); } catch (err) { needs = []; console.warn('[projects] the needs-you list could not be drawn', err); }
    // Owner Q2: once something was saved, "Folder not set" is a quiet line of the page, not one of the rows counted here.
    if (Array.isArray(read.scopes) && read.scopes.length) needs = needs.filter((n) => !(n && n.rawId === 'folder'));
  }
  const domain = String(state.activeDomain || '');
  const project = String(state.activeProject || '');
  let panel = renderCopyOutcome() + prjPanelHtml(tab, read);
  // P7-10: ONE primary per view. On Next session the view's primary is the
  // first fix, else Copy "continue" prompt, else the pending step; an open
  // flow's own primary (Save brief) keeps it only where nothing else holds one.
  panel = stepDownPrimaries(panel, 1);
  // v4.18.0 (Q3): while orchestration is on, the first tab reads "Tasks" and
  // the header says who plans and who builds; its ◆ counts the tasks' needs too.
  const tr = prjTasksResp();
  let taskNeedN = 0;
  if (tr) { try { taskNeedN = prjTasksModel(tr).needs.length; } catch { taskNeedN = 0; } }
  return renderProjectsPageHtml({
    pro,
    tab,
    tasksOn: !!tr,
    title: project,
    menuHtml: projectMenu({ domain, project, place: 'page' }),
    sentence: tr ? (tasksSentence(tr) || (read ? prjSentence(read) : '')) : read ? prjSentence(read) : '',
    checking: prjCheckingShown(s),
    asOf: s && s.keptAt && s.data ? 'as of ' + (fmtAge(s.keptAt) || 'earlier') : '',
    machineWord: thisMachine(),
    // v4.17.0 gate (bug 5): the Handoffs ◆ is the project's ONE mark
    // (shared/project-mark.js, the sidebar's own answer for the open project):
    // a project waiting for its first handoff carries no ◆, a need of another
    // class rule (Skills old, idle) is not counted — the list below still says each.
    // The amber figure is the rows DRAWN under Needs you (the page's and the Tasks tab's own), nothing else; a lone optional update is the quiet 1.
    needs: taskNeedN ? needs.length + taskNeedN : prjOpenNeedCount(needs),
    needsQuiet: taskNeedN === 0 && prjOpenNeedQuiet(needs) === true,
    // C-1 (a1/n1): "This computer: ‹name› · Rename · N computers".
    // Its place is kept while the reading is out: the tabs under it never move under a press.
    subline: thisComputerLineHtml(computersRead, 'prj', true) || THIS_COMPUTER_PLACE,
    reading: !read,
    domain, project,
    counts: { harnesses: rows ? rows.length : undefined },
    panelHtml: panel,
    // Gate final #4: the footer says WHAT the folder is — this project's
    // notes, kept with its domain — never a bare `state/` path in Simple (it
    // read as "my project is filed inside that domain?"); Pro adds the path.
    quietPath: domain && project ? (pro
      ? domain + '/state/' + (project === domain ? '' : project + '/') + ' · this project’s handoffs, plain markdown in your knowledge folder'
      : 'This project’s handoffs · kept with the ' + ((read && typeof read.domainName === 'string' && read.domainName.trim() && read.domain === domain) ? read.domainName : domain) + ' domain, plain markdown in your knowledge folder') : '',
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE DRAWERS (P7-13: one pattern — kicker, title + ⓘ, marker + one line,
// a step rail where there are steps, grouped sections with route labels,
// one action per line, a short note, the footer)
// ═══════════════════════════════════════════════════════════════════════════

/** Which page drawer is open (repainted with the page), or null. */
let prjDrawerOpen = null;

/** One agent harness's drawer (P7-13, mockup e1). */
function harnessDrawer(toolId) {
  const s = setupFor();
  const data = s && s.data;
  const t = data && (data.tools || []).find((x) => x && x.id === toolId);
  if (!t) return null;
  const word = thisMachine();
  const pro = isPro();
  // The words and states: model.js harnessDrawerModel (one place, both modes).
  const dm = harnessDrawerModel(t, data, { machineWord: word, pro, hereName: prjHereName() });
  const cap = prjCapture();
  const t7 = cap && cap.savesByTool && Array.isArray(cap.savesByTool.tools) ? cap.savesByTool.tools.find((x) => x && x.id === toolId) : null;
  const old = toolReaderContent(data, toolId, { pro, word });
  const facts = pro ? [
    { k: 'Project folder', v: data.repo && (data.repo.display || data.repo.path) ? (data.repo.display || data.repo.path) : 'not set' },
    { k: 'Saves · 7 days', v: t7 && Number.isInteger(t7.events) ? (cap.savesByTool.lowerBound ? 'at least ' : '') + fmtCount(t7.events) : '—' },
    { k: 'Hooks', v: 'optional · ' + hooksWordOf(t) },
    { k: 'Instruction file', v: effectiveFileOf(t) },
  ] : null;
  // v4.17.0 (A8): the drawer is read-only detail; "What Setup read, in full"
  // (the old setup step with its presses) left with the doing, into Setup.
  const body = harnessDrawerBody({ ...dm, facts, word });
  const repo = data.repo && (data.repo.display || data.repo.path);
  const st = harnessState(t, data, { machineWord: word });
  return drawerContent({
    kicker: 'agent harness', brain: 'agents', title: dm.label,
    infoHtml: kitInfoTip({ id: 'prj-dr-harness-info', key: 'projects.harness' }),
    // v4.19.1 (F47): the state is the door to its fix; no second press for it in the footer.
    marker: { kind: dm.kind, word: dm.word, door: harnessDoor(t, data, st) },
    line: dm.line,
    body,
    footer: {
      // v4.17.0 (A8): "I use it" and "Remove from this computer's list" moved
      // into Setup › Connect › the harness; the drawer keeps what only reads.
      // v4.19.0 (12b, 12c): with nothing missing, the one press opens the project in it (the primary until it started once).
      end: (dm.inPlace ? [{ kind: dm.inPlace.start ? 'primary' : 'secondary', label: 'Open this project in ' + dm.label, attrs: { 'data-setup-act': 'open-in-agent', 'data-tool': toolId } }]
        : repo ? [{ kind: 'secondary', label: 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': dm.file } }] : []),
    },
    returnFocusTo: 'mem-setup-tool-' + toolId,
  });
}

/** The project's instructions drawer (P7-8 / P7-14, mockup e2). */
function instructionsDrawer() {
  const s = setupFor();
  const data = s && s.data;
  if (!data) return null;
  const files = instructionFiles(data);
  if (!files.length) return null;
  const pro = isPro();
  const old = files.find((f) => f.kind === 'needs-you') || null;
  const repo = data.repo && data.repo.exists !== false && (data.repo.display || data.repo.path) ? { display: data.repo.display || data.repo.path } : null;
  const there = files.filter((f) => f.present).map((f) => f.name);
  const noFolder = 'The project’s folder is not set on this ' + thisMachine();
  return drawerContent({
    kicker: 'instructions', brain: 'agents', title: 'This project’s instructions',
    infoHtml: kitInfoTip({ id: 'prj-dr-instr-info', key: 'projects.harness' }),
    marker: old ? { kind: 'needs-you', word: old.word === 'old' ? 'Instructions old' : 'No instructions', door: projectTarget(state.activeDomain, state.activeProject, 'instructions') } : repo ? { kind: 'ready', word: 'Up to date' }
      : { kind: 'needs-you', word: 'Folder not set', door: projectTarget(state.activeDomain, state.activeProject, 'folder'), said: noFolder },
    line: repo ? instructionsCountLine(files) : noFolder,
    body: instructionsDrawerBody({ pro, files, folder: repo, knownCopies: data.knownCopies, domain: state.activeDomain, hereName: prjHereName(), folderNeed: !(data.projectUse && data.projectUse.inUse === false) }),
    // v4.17.0 (A8): read-only; the state above is the door when a file or the folder needs you (v4.19.1).
    footer: { end: (repo && there.length ? [{ kind: 'secondary', label: there.length > 1 ? 'Show the files' : 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': (old && old.present ? old.name : there[0]) } }] : []) },
    returnFocusTo: 'prj-agents-instructions',
  });
}

/** The latest note, in full (P7-1, mockup c). */
function noteDrawer(w = {}) {
  const read = state.projectRead;
  const scopes = (read && Array.isArray(read.scopes)) ? read.scopes : [];
  const newest = newestScope(scopes, prjSeconds);
  if (!newest) return null;
  const nd = prjNewestDetail(newest);
  const cur = nd && nd.current && nd.current.present ? nd.current : null;
  const readonly = !!(state.detail && state.detail.readonly) || !!(read && read.readonly);
  const who = newest.harnessLabel || newest.harness || harnessOf(nd) || '';
  const eff = effectiveSave(cur || newest);
  const computer = nd && nd.machineIsThisMachine === true ? (prjHereName() || 'this ' + thisMachine()) : newest.machine ? prjMachineName(newest.machine) : '';
  const split = cur ? splitHandoffPreamble(cur.text || '') : null;
  const entries = nd && nd.journal && Array.isArray(nd.journal.entries) ? nd.journal.entries : [];
  const earlierN = entries.filter((e) => (e.harnessLabel || e.harness) === who).length - 1;
  const onThis = (x) => !!x && x.domain === state.activeDomain && x.project === state.activeProject;
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || '') + ' · ' + LATEST_HANDOFF.toLowerCase(), brain: 'agents',
    title: (split && split.headline) || newest.headline || newest.scope || LATEST_HANDOFF,
    // R1 (fix round 2): a note dated ahead says why in the drawer ("its clock is ahead by 2 hr").
    line: Number.isFinite(eff.seconds) && eff.seconds < 0 ? clockAheadNote(Date.now() - eff.seconds * 1000) : '',
    body: noteDrawerBody({
      who: who || 'An agent harness', mono: prjMonoOf(newest, who, (setupFor() || {}).data), where: computer, when: formatAge(eff.seconds), text: split ? split.body : '', waiting: !cur, md: renderMarkdown, whole: w.whole === true,
      earlier: earlierN > 0 ? fmtCount(earlierN) + ' earlier save' + (earlierN === 1 ? '' : 's') + ' from ' + who + ' in' : '',
      // v4.18.0 (P13): how the save was normalised — Pro only, one quiet line, here and nowhere else.
      pro: isPro(),
      savedNote: savedNotedLine((cur || newest).lastSaveKind || null, (cur || newest).lastSaveNotes, isPro()),
      deleteHtml: !readonly && onThis(state.wsDelete) ? wsDeleteCardHtml(state.wsDelete) : '',
    }),
    footer: {
      start: readonly ? [] : [{ kind: 'destructive', label: DELETE_HANDOFF, asks: true, attrs: { 'data-ws-delete': newest.scope, 'aria-label': DELETE_HANDOFF + ' (handoffs of “' + newest.scope + '”)' } }],
      end: [{ kind: 'primary', label: 'Copy “continue” prompt', attrs: { 'data-prj-act': 'copy-continue' } }],
    },
    returnFocusTo: 'mem-ws-active',
  });
}

/**
 * v4.18.0 (picture 03b) — ONE TASK: its facts, then the latest handoff tagged
 * with it (task-based continuity: whoever gets the task next starts here).
 */
function taskDrawer(id, whole) {
  const tr = prjTasksResp();
  if (!tr) return null;
  const m = prjTasksModel(tr);
  const panel = prjPanelNow(tr, m);
  const t = panel.tasks.find((x) => x && x.id === id);
  if (!t) return null;
  const past = panel.past;
  const list = filtered(panel).map((x) => x.id);
  const pager = { at: list.indexOf(id) + 1, of: list.length, word: filterWord(panel), attr: 'data-task-step' };
  const done = !!past || t.state === 'merged';
  const h = !past && t.handoff && typeof t.handoff === 'object' ? t.handoff : null;
  let handoff = null;
  if (h) {
    const got = h.agent ? tasksStore.handoff(state.activeDomain, state.activeProject, h.agent, h.saved) : null;
    const split = got && got.text ? splitHandoffPreamble(got.text) : null;
    handoff = { headline: h.headline || (split && split.headline) || '', when: h.saved || null, who: h.name || '', agent: h.agent || '', text: split ? split.body : '', waiting: !!(got && got.waiting), error: got && got.error ? got.error : '' };
  }
  // Its earlier saves, from the saves the page already has; a finished task's way asks for every save, once.
  const all = done ? savesOf(planHistory.saves(state.activeDomain, state.activeProject, prjStamp(tr))) : null;
  const r = savesOf(prjSavesResp(state.projectRead));
  const saves = r ? r.saves.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : [];
  const nameOf = (ref) => refName(ref, tr, m);
  let way = null; let trail = { trail: [], startedAt: null };
  if (done) {
    const since = planHistory.since(state.activeDomain, state.activeProject, m.spec.version);
    const mergedAt = mergedWhen(t, since ? since.map : null);
    const src = all || r;
    const w = taskWay(past ? { ...t, teamReport: null } : t, { saves: src ? src.saves : [], mergedAt, nameOf, partial: !!(src && src.partial) || !all, ...(past ? { until: Date.parse(past.at) } : {}) });
    way = { ...w, note: all ? w.note : 'Reading every save…', took: past ? '' : tookWords(t, { saves: src ? src.saves : [], mergedAt }) };
  } else trail = taskTrail(saves, t, { nameOf, skipAt: h ? h.saved : null, key: (s) => 'e' + saves.indexOf(s), mono: (s) => monogram(s.harnessId, saveWho(s)), when: (s) => fmtAge(s.at) || '' });
  const parts = taskDrawerParts(m, id, { pro: isPro(), resp: tr, handoff, md: renderMarkdown, whole: whole === true, trail: trail.trail, startedAt: trail.startedAt, way, past });
  if (!parts) return null;
  const dom = String(id).replace(/[^A-Za-z0-9_-]/g, '-');
  return drawerContent({ kicker: parts.kicker, brain: 'agents', title: parts.title, marker: parts.marker, line: parts.line, pager,
    infoHtml: kitInfoTip({ id: 'prj-task-drawer-info', key: 'projects.tasks' }),
    body: parts.body, footer: parts.footer, returnFocusTo: ['prj-tcard-', 'prj-task-'].map((x) => x + dom).find((x) => document.getElementById(x)) || 'prj-tcard-' + dom });
}

/** v4.20.0: the whole goal and the decisions (a press on the planner's card). */
function planDrawer() {
  const tr = prjTasksResp();
  if (!tr) return null;
  const m = prjTasksModel(tr);
  const b = planDrawerBody(m, { md: renderMarkdown, now: Date.now() });
  return drawerContent({ kicker: 'plan', brain: 'agents', title: b.title, line: b.line, body: b.body, footer: { end: wholePlanBtn(m.spec, isPro()) }, returnFocusTo: 'prj-goal' });
}
/** v4.21.1 (P9): the whole plan (SPEC.md), read only: the reader the Plan row of What they read opens. */
function planTextDrawer() {
  const tr = prjTasksResp();
  if (!tr) return null;
  const p = planHistory.text(state.activeDomain, state.activeProject, String((tr.spec && tr.spec.sha256) || ''));
  return drawerContent({ brain: 'agents', ...planReader(p, { pro: isPro(), now: Date.now(), md: renderMarkdown }), returnFocusTo: 'prj-spec' });
}
/** v4.20.0: how this project travels, the whole picture behind the time line's one line. */
function travelDrawer() {
  const t = prjTravel();
  return t ? drawerContent({ kicker: 'how it travels', brain: 'agents', title: 'How this project travels', body: travelHtml(t, { pro: isPro() }), returnFocusTo: 'prj-travel-open' }) : null;
}

/** v4.19.0: what somebody asks of this person, who plans, a change by the wrong person (pictures 07b, 08c). */
function teamDrawer(w) {
  const tr = prjTasksResp();
  // Taken meanwhile (here, or on another computer of this person): the task's own drawer.
  if (w.kind === 'offer' && tr && tr.team && (tr.team.asked || []).some((a) => a && a.kind + ':' + a.task === w.key && a.state === 'accepted')) return taskDrawer(String(w.key).split(':')[1]);
  const p = teamPage.parts(w);
  return p ? drawerContent({ kicker: p.kicker, brain: 'agents', title: p.title, marker: p.marker, line: p.line, body: p.body, footer: p.footer, returnFocusTo: w.back || undefined }) : null;
}

/** v4.18.0: a task press — open its pull request, copy a reply for the orchestrator. → true when handled. */
function taskPress(act, b) {
  const id = b.getAttribute('data-task') || '';
  // F56: a pull request without an address: the press opens the task.
  if (act === 'task-open') { showPrjDrawer({ kind: 'task', key: id, back: b.id || null }, myMountToken); return true; }
  if (act === 'copy-goal' || act === 'copy-goal-next') { prjCopy(b, goalPrompt({ domain: state.activeDomain, project: state.activeProject, next: act === 'copy-goal-next' }), 'Copied — paste it and finish its last sentence'); return true; }
  if (act === 'panel-at') { prjGoTo(b.getAttribute('data-at')); return true; }
  if (act === 'task-copy-merged') {
    const tr = prjTasksResp(); const t = tr && (tr.tasks || []).find((x) => x && x.id === id);
    if (t) prjCopy(b, mergedPrompt(t, { domain: state.activeDomain, project: state.activeProject }), 'Copied — paste it after you have merged');
    return true;
  }
  if (act === 'task-open-pr') { openTaskPr(b.getAttribute('data-href') || ''); return true; }
  if (act === 'task-copy-reply') {
    const tr = prjTasksResp();
    const t = tr && (tr.tasks || []).find((x) => x && x.id === id);
    const orch = tr && tr.orchestration && tr.orchestration.orchestrator ? String(tr.orchestration.orchestrator.name || '').split(' · ')[0] : '';
    if (t) prjCopy(b, replyPrompt(t, { domain: state.activeDomain, project: state.activeProject, orchestrator: orch }), 'Copied — paste it into ' + (orch || 'the orchestrator') + ' and add your answer');
    return true;
  }
  return false;
}

/** The press that deletes a handoff and its journal (the v3.75.0 act, typed confirm). */
const DELETE_HANDOFF = 'Delete this handoff and its Save history…';

/** v4.13.0 — EVERY SAVE: one row per save in the range, each opening it. */
function historyDrawer() {
  const read = state.projectRead;
  if (!read) return null;
  const resp = prjSavesResp(read);
  const r = savesOf(resp);
  const pro = isPro();
  const list = r ? r.saves.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : [];
  const rows = list.map((s, i) => ({ key: 'e' + i, when: fullDate(s.at), sort: Date.parse(s.at) || null, who: saveWho(s),
    computer: prjIsHere(s.machine) ? (prjHereName() || 'this ' + thisMachine()) : prjMachineName(s.machine),
    headline: s.headline || '', kept: s.kept, name: pro ? s.stream : '' }));
  const days = prjDays();
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || ''), brain: 'agents', title: EVERY_SAVE,
    infoHtml: kitInfoTip({ id: 'prj-dr-history-info', key: 'context.overview' }),
    line: (days === 'all' ? 'All saves' : 'The last ' + days + ' days') + ' · newest first',
    body: everySaveDrawerBody({ pro, sum: resp ? everySaveSum(resp.totals, { pro, days }) : '', rows,
      words: !r ? 'Reading the saves…' : r.partial ? 'At least: only the newest saves were read — there may be more.' : '' }),
    returnFocusTo: 'prj-history-open',
  });
}

/** v4.13.0 (m5, N-11) — ONE SAVE: what it is, who, where, when; the full
 *  text only when it is still the latest handoff of its stream. */
function saveDrawer(w) {
  const list = prjSavesOfKey(w.key);
  if (!list.length) return null;
  const pick = Number.isInteger(w.pick) && w.pick >= 0 && w.pick < list.length ? w.pick : 0;
  const s = list[pick];
  const one = oneSaveOf(s);
  if (!one) maybeLoadOneSave(s, myMountToken);
  const opts = { machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName(), pro: isPro() };
  const m = saveDrawerModel(one && one.ok && one.headline && !s.headline ? { ...s, headline: one.headline } : s, list, one, opts);
  if (m.text !== null) {
    const split = splitHandoffPreamble(m.text);
    m.text = split.body || m.text;
  }
  m.md = renderMarkdown;
  m.whole = w.whole === true;
  const read = state.projectRead;
  const readonly = !!(read && read.readonly);
  const latestKey = state.timelineLatestKey;
  const isLatest = latestKey && String(w.key).split('+').includes(latestKey) && pick === 0;
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || '') + ' · a save', brain: 'agents',
    title: m.title,
    infoHtml: kitInfoTip({ id: 'prj-dr-save-info', key: 'context.memory' }),
    body: saveDrawerBody(m),
    footer: {
      start: m.kept === 'full' && !readonly && s.stream && !prjPanel().at ? [{ kind: 'destructive', label: DELETE_HANDOFF, asks: true, attrs: { 'data-ws-delete': s.stream, 'aria-label': DELETE_HANDOFF + ' (handoffs of “' + s.stream + '”)' } }] : [],
      end: isLatest ? [{ kind: 'primary', label: 'Copy “continue” prompt', attrs: { 'data-prj-act': 'copy-continue' } }]
        : [...(prjTasksResp() && !prjPanel().at ? [{ kind: 'secondary', label: 'See the tasks at that time', attrs: { 'data-prj-act': 'panel-at', 'data-at': s.at } }] : []), { kind: 'secondary', label: 'Open the latest handoff', attrs: { 'data-prj-act': 'save-latest' } }],
    },
    returnFocusTo: 'prj-save-' + String(w.key).split('+')[0],
  });
}

/** v4.13.0 (N-10) — OLDER HANDOFFS, grouped by agent harness. */
function olderDrawer() {
  const read = state.projectRead;
  if (!read) return null;
  const resp = prjSavesResp(read);
  const pro = isPro();
  const older = resp ? olderHandoffsModel(resp, { pro, machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName() }) : { total: 0, groups: [] };
  older.groups.forEach((g, gi) => g.rows.forEach((r, ri) => { r.key = 'o' + gi + '-' + ri; }));
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || ''), brain: 'agents', title: EARLIER_WORK + ' (' + fmtCount(older.total) + ')',
    infoHtml: kitInfoTip({ id: 'prj-dr-older-info', key: 'context.memory' }),
    line: 'The latest handoff of earlier work, by agent harness',
    body: resp ? olderDrawerBody(older) : '<p class="prj-wait" aria-busy="true">Reading the saves…</p>',
    returnFocusTo: 'prj-older-open',
  });
}

/** Where a page drawer hands focus back (F5): the press that opened it. */
function prjDrawerBack(which, own) {
  if (which && typeof which.back === 'string' && which.back) return which.back;
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return own || null;
  if (own && document.getElementById(own)) return own;
  const a = document.activeElement;
  const root = document.getElementById('view-root');
  if (a && a.id && root && root.contains(a)) return a.id;
  return own || null;
}

/** The drawer content for a `which`. */
function prjDrawerContent(w) {
  return w.kind === 'harness' ? harnessDrawer(w.key)
    : w.kind === 'instructions' ? instructionsDrawer()
        : w.kind === 'note' ? noteDrawer(w)
          : w.kind === 'history' ? historyDrawer()
            : w.kind === 'save' ? saveDrawer(w)
              : w.kind === 'older' ? olderDrawer()
                : w.kind === 'task' ? taskDrawer(w.key, w.whole)
                  : w.kind === 'goal' ? planDrawer() : w.kind === 'spec' ? planTextDrawer() : w.kind === 'travel' ? travelDrawer()
                  : TEAM_DRAWERS.includes(w.kind) ? teamDrawer(w) : null;
}


/** A drawer's identity for a repaint: its body AND its title (a save's headline lands after its read). */
function prjDrawerSig(c) {
  return String((c && c.bodyHtml) || '') + '\n' + JSON.stringify((c && (c.drawer || c.title)) || '');
}

/** Open (or repaint) a page drawer and bind its controls. */
function showPrjDrawer(which, token) {
  // v4.19.0: a task somebody asks this person to take opens as that request.
  // Never at an earlier moment: there nothing can be accepted.
  if (which.kind === 'task' && which !== prjDrawerOpen && !prjPanel().at) { const t = teamPage.forTask(which.key); if (t) which = { ...which, ...t }; }
  const teamish = which.kind === 'task' || TEAM_DRAWERS.includes(which.kind);
  if (teamish && which !== prjDrawerOpen) teamPage.begin(which);
  let content = prjDrawerContent(which);
  if (!content) return;
  const back = prjDrawerBack(which, content.returnFocusTo);
  if (back) content = { ...content, returnFocusTo: back };
  const epoch = openReader(content, token);
  prjDrawerOpen = { kind: which.kind, key: which.key, pick: which.pick, whole: which.whole === true, back: back || null, epoch, lastBody: prjDrawerSig(content) };
  prjMarkPressedDot();
  if (which.kind === 'harness') setupReader = { kind: 'tool', key: which.key, epoch };
  const root = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('reader-root') : null;
  if (!root) return;
  bindSetup(root, token);
  wireRows(root, (id) => {
    const s = String(id || '');
    if (s.startsWith('file:')) openSetupFileReader(s.slice(5), token).catch((err) => reportAsyncMountFailure(token, err));
    else if (s.startsWith('note:')) { const p = prjPairOf(s); openWorkStream(p.scope, p.machine, token).catch((err) => reportAsyncMountFailure(token, err)); }
    else if (s.startsWith('older:')) showPrjDrawer({ kind: 'save', key: s.slice(6), pick: 0, back: prjDrawerOpen && prjDrawerOpen.back }, token);
  });
  // v4.20.0: ‹ and › through the tasks of the filter; focus stays on the arrow (its end: on the other one).
  root.querySelectorAll('[data-task-step]').forEach((b) => b.addEventListener('click', () => {
    const tr = prjTasksResp();
    if (!tr || !prjDrawerOpen || prjDrawerOpen.kind !== 'task') return;
    const list = filtered(prjPanelNow(tr, prjTasksModel(tr))).map((t) => t.id);
    const to = list[list.indexOf(prjDrawerOpen.key) + Number(b.getAttribute('data-task-step'))];
    if (!to) return;
    showPrjDrawer({ kind: 'task', key: to, back: prjDrawerOpen.back }, token);
    const again = [b.id, b.id === 'kit-drawer-next' ? 'kit-drawer-prev' : 'kit-drawer-next'].map((x) => document.getElementById(x)).find((x) => x && !x.disabled);
    if (again) again.focus();
  }));
  // v4.13.0 (m5): one of the dot's saves → that save, in the same drawer.
  root.querySelectorAll('[data-save-pick]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-save-pick'));
    if (!prjDrawerOpen || prjDrawerOpen.kind !== 'save' || !Number.isInteger(i)) return;
    showPrjDrawer({ kind: 'save', key: prjDrawerOpen.key, pick: i, back: prjDrawerOpen.back }, token);
    const again = document.querySelector('#reader-root [data-save-pick="' + i + '"]');
    if (again) again.focus();
  }));
  root.querySelectorAll('[data-prj-act]').forEach((b) => b.addEventListener('click', (e) => {
    const act = b.getAttribute('data-prj-act');
    if (teamPage.press(act, b, e)) { /* v4.19.0: accept, decline, give back, a held change */ }
    else if (act === 'connect-tool') connectInSetup(b.getAttribute('data-tool') || '', b.id || undefined);
    else if (act === 'receives-full') openSessionFullReader(token);
    else if (act === 'i-use-it') useSetupTool(b.getAttribute('data-tool') || '', token);
    else if (act === 'copy-continue') prjCopy(b, continuePrompt(state.activeDomain, state.activeProject), 'Copied — paste it into your agent harness');
    else if (taskPress(act, b)) { /* v4.18.0: the task drawer's footer */ }
    else if (act === 'handoff-whole' && prjDrawerOpen) {
      // F52: the parts, or the whole text word for word, in the same drawer.
      showPrjDrawer({ ...prjDrawerOpen, whole: !prjDrawerOpen.whole }, token);
      const again = document.getElementById('prj-handoff-whole') || document.getElementById('prj-handoff-parts');
      if (again) again.focus();
    }
    else if (act === 'plan-read') showPrjDrawer({ kind: 'spec', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'history-open') showPrjDrawer({ kind: 'history', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'save-latest' && state.timelineLatestKey) showPrjDrawer({ kind: 'save', key: state.timelineLatestKey, pick: 0, back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'show-edits') {
      // V-5 (a): the not / never line's one action opens the edits fold below it.
      const k = b.getAttribute('data-fold') || '';
      const d = [...root.querySelectorAll('details[data-fold-key]')].find((x) => x.getAttribute('data-fold-key') === k);
      if (d) { d.open = true; const s = d.querySelector('summary'); if (s) { s.focus(); if (typeof s.scrollIntoView === 'function') s.scrollIntoView({ block: 'nearest' }); } }
    } else if (act === 'copy-update-message') prjCopy(b, updateInstructionsMessage(b.getAttribute('data-file') || '', composeProjectSection({ domain: state.activeDomain, project: state.activeProject, domainNeeded: prjDomainNeeded() })), 'Copied — paste it into your agent harness');
  }));
  // The note's Delete: the confirm card is the page's (under the latest
  // note); the drawer closes and the card opens there, focus on it.
  // Audit m11: the History drawer's rows are bound by bindWorkStreamRows
  // below; only the NOTE drawer's footer press is bound here (one press, one ask).
  if (which.kind === 'note' || which.kind === 'save') root.querySelectorAll('[data-ws-delete]').forEach((b) => b.addEventListener('click', () => {
    const scope = b.getAttribute('data-ws-delete');
    if (!scope) return;
    closeReader();
    openWorkStreamDelete(scope, token).catch((err) => reportAsyncMountFailure(token, err));
  }));
  const steps = root.querySelector('[data-fold-key="prj-drawer-steps"]');
  if (steps) steps.addEventListener('toggle', () => { state.prjDrawerSteps = !!steps.open; });
  // v4.19.0: last, because the desk may draw a text that changed meanwhile.
  if (teamish) teamPage.wire(root);
  if (which.kind === 'history') {
    // v4.13.0: Every save — a row opens that save in the save drawer.
    wireTable(root, {
      onSort: () => {},
      onOpen: (rowId) => {
        const s = String(rowId || '');
        if (s.startsWith('save:')) showPrjDrawer({ kind: 'save', key: s.slice(5), pick: 0, back: prjDrawerOpen && prjDrawerOpen.back }, token);
      },
    });
  }
}

/** m5: the pressed dot stays ringed while its save is in the drawer. */
function prjMarkPressedDot() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const open = prjDrawerOpen && prjDrawerOpen.kind === 'save' && isCurrentReader(prjDrawerOpen.epoch) ? String(prjDrawerOpen.key) : null;
  document.querySelectorAll('.prj-page [data-save-key]').forEach((b) => {
    if (open && b.getAttribute('data-save-key') === open) b.setAttribute('aria-pressed', 'true');
    else b.removeAttribute('aria-pressed');
  });
}

/** Is this project's NAME in more than one domain? (copyAgentInstructions' rule) */
function prjDomainNeeded() {
  const su = state.setup;
  const domain = state.activeDomain;
  const project = state.activeProject;
  return !!(su && su.domain === domain && su.project === project && su.data && su.data.domainNeeded === true)
    || (Array.isArray(state.projects) ? state.projects : []).some((r) => r && r.domain === domain && r.project === project && r.domainNeeded === true);
}

/** After a page paint: a page drawer still open follows the new reading. */
function refreshPrjDrawer(token) {
  if (!prjDrawerOpen || !isCurrentReader(prjDrawerOpen.epoch)) { prjDrawerOpen = null; return; }
  const w = prjDrawerOpen;
  const next = prjDrawerContent(w);
  if (!next || prjDrawerSig(next) === w.lastBody) return;
  const root = document.getElementById('reader-root');
  const scroller = (r) => (r ? r.querySelector('.kit-drawer-scroll') || r.querySelector('.reader-body') : null);
  const body = scroller(root);
  const scroll = body ? body.scrollTop : 0;
  const act = document.activeElement;
  const inside = !!(act && root && root.contains(act));
  const key = inside && act.getAttribute ? (act.id ? '#' + act.id : act.getAttribute('data-setup-act') ? '[data-setup-act="' + act.getAttribute('data-setup-act') + '"]' : null) : null;
  const caret = inside && typeof act.selectionStart === 'number' ? act.selectionStart : null;
  if (root && root.querySelector('[aria-expanded="true"][data-lb-trigger]')) return; // a picker is open: wait
  showPrjDrawer(prjDrawerOpen, token);
  const root2 = document.getElementById('reader-root');
  const body2 = scroller(root2);
  if (body2) body2.scrollTop = scroll;
  if (inside) {
    let back = null;
    try { back = key ? root2.querySelector(key) : null; } catch { back = null; }
    if (!back) back = root2 && root2.querySelector('#kit-drawer-title');
    if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch { back.focus(); } }
    if (back && caret !== null && typeof back.setSelectionRange === 'function') { try { back.setSelectionRange(caret, caret); } catch { /* not a text field */ } }
  }
}

// ── P7-12: FEEDBACK WITHIN 100 MS (S7) ──────────────────────────────────────
// A Copy press says "Copied" AT ONCE — written before the clipboard promise
// resolves — and is rolled back (with a toast) if the write is refused. The
// face is remembered (`prjFlash`) so a repaint in between keeps it.
let prjFlash = null;
const PRJ_FLASH_MS = 1500;
function prjFlashOn(btn) {
  if (!btn) return;
  const sel = btn.id ? '#' + btn.id : btn.getAttribute('data-prj-act') ? '[data-prj-act="' + btn.getAttribute('data-prj-act') + '"]'
    : btn.getAttribute('data-setup-act') ? '[data-setup-act="' + btn.getAttribute('data-setup-act') + '"]' : null;
  if (!sel) return;
  prjFlash = { sel, until: Date.now() + PRJ_FLASH_MS };
  prjFlashApply();
  setTimeout(() => { if (prjFlash && prjFlash.until <= Date.now()) { prjFlash = null; prjFlashApply(true); } }, PRJ_FLASH_MS + 20);
}
function prjFlashApply(clear) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  if (clear || !prjFlash) {
    document.querySelectorAll('[data-prj-flash]').forEach((b) => { b.removeAttribute('data-prj-flash'); });
    return;
  }
  let list = [];
  try { list = document.querySelectorAll(prjFlash.sel); } catch { list = []; }
  list.forEach((b) => b.setAttribute('data-prj-flash', 'Copied ✓'));
}
async function prjCopy(btn, text, title) {
  prjFlashOn(btn);
  // D10: the pressed control is the answer ("Copied ✓", kept above); no success toast.
  const ok = await writeClipboard(text);
  if (!ok) {
    prjFlash = null; prjFlashApply(true);
    if (btn) markCopied(btn, false);
    showToast({ key: 'prj-copy', tone: 'danger', title: 'Could not copy', lines: ['Select it by hand:', text] });
  }
}

/** The project the main column last painted (S4: patch only the same one). */
let prjPaintedKey = null;

/**
 * THE WIRING LEDGER (P7-12 / S4). This view binds its controls PER ELEMENT
 * after every paint (`wire`, ~460 lines of addEventListener). With a
 * replace-the-column paint every node was new, so nothing was bound twice;
 * with a PATCH a kept node would collect a second, third… listener. While a
 * paint's wiring runs (begin → end), every listener added to an ELEMENT is
 * recorded under (type, capture, the handler's source): a kept node that is
 * bound again with the same code gets the NEW closure in the SAME slot —
 * exactly one listener, always the latest paint's — instead of a second one.
 * Slots a paint did not re-bind on a record it touched fall silent. A
 * binding guarded by its own flag (bound once, never again) is untouched.
 * `once` listeners and non-elements (document, window) pass straight through.
 */
const prjLedger = (() => {
  const recs = new Map();       // Element → Map(key → { pass, used, slots })
  let pass = 0;
  let on = false;
  let orig = null;
  let origRemove = null;
  const install = () => {
    if (orig || typeof EventTarget === 'undefined' || !EventTarget.prototype) return;
    orig = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function ledgered(type, fn, opts) {
      const once = opts && typeof opts === 'object' && opts.once === true;
      if (!on || once || typeof fn !== 'function' || !this || this.nodeType !== 1) return orig.call(this, type, fn, opts);
      const cap = opts && typeof opts === 'object' ? !!opts.capture : !!opts;
      const key = type + '\u0000' + cap + '\u0000' + String(fn);
      let m = recs.get(this);
      if (!m) { m = new Map(); recs.set(this, m); }
      let r = m.get(key);
      if (!r) { r = { pass: -1, used: 0, slots: [] }; m.set(key, r); }
      if (r.pass !== pass) { r.pass = pass; r.used = 0; }
      const i = r.used++;
      if (i < r.slots.length) { r.slots[i].fn = fn; return undefined; }
      const slot = { fn, type, opts, tramp: null };
      slot.tramp = function ledgerSlot(e) { return slot.fn.call(this, e); };
      r.slots.push(slot);
      return orig.call(this, type, slot.tramp, opts);
    };
    // Audit m12(b): an un-subscriber (wireRows / wireTabs / wireTable return
    // one) calls removeEventListener with the ORIGINAL function; the ledger
    // removes the trampoline that stands for it.
    origRemove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.removeEventListener = function ledgeredRemove(type, fn, opts) {
      const m = this && this.nodeType === 1 ? recs.get(this) : null;
      if (m) {
        for (const rec of m.values()) {
          const i = rec.slots.findIndex((sl) => sl.fn === fn && sl.type === type);
          if (i !== -1) { const sl = rec.slots[i]; rec.slots.splice(i, 1); rec.used = Math.min(rec.used, rec.slots.length); return origRemove.call(this, type, sl.tramp, sl.opts); }
        }
      }
      return origRemove.call(this, type, fn, opts);
    };
  };
  return {
    begin() { install(); pass++; on = true; },
    end() {
      on = false;
      for (const [el, m] of recs) {
        if (!el.isConnected) { recs.delete(el); continue; }
        for (const r of m.values()) {
          if (r.pass !== pass) continue;
          for (let i = r.used; i < r.slots.length; i++) r.slots[i].fn = () => {};
        }
      }
    },
    /** For the guard suite: how many listeners an element carries through the ledger. */
    count(el) { const m = recs.get(el); let n = 0; if (m) for (const r of m.values()) n += r.slots.length; return n; },
  };
})();

function renderMain(token) {
  let body;
  if (state.agentsHere && !state.loading) {
    // v4.17.1 (UI2, 07a/07b): Agent harnesses on this computer — Setup's answer, Simple lines or the Pro table.
    let m;
    try { m = agentsHereModel(typeof setupLeftNow === 'function' ? setupLeftNow() : null); } catch { m = agentsHereModel(null); }
    if (typeof prjPaintedKey !== 'undefined') prjPaintedKey = null;
    setMain(agentsHerePage(m, { pro: isPro() }), token);
    return;
  }
  if (state.loading) {
    body = gatedLoader(loadGate, 'Loading your projects…');
  } else if (state.indexError) {
    body = renderStatus({
      state: 'danger', title: 'Could not load your projects', detail: state.indexError,
      support: supportOf(state.indexError),
    });
  } else if (!state.activeProject) {
    body = renderNoProjects();
  } else {
    // P7-12 / S4: A REFRESH IS A PATCH, NOT A REPAINT. The project's FIRST
    // paint replaces the column; every paint after it for the SAME project
    // patches it through shared/morph.js (app.js patchMain): unchanged nodes
    // stay — focus, a caret, scroll, a running transition — and an identical
    // reading changes nothing at all. The listeners a repaint re-binds on a
    // KEPT node go through the wiring ledger (prjLedger), so nothing is bound
    // twice. `typeof` guards: suites lift this function with stubs.
    const html = renderProjectsPage();
    const key = activeKey();
    const live = typeof document !== 'undefined' && typeof document.querySelector === 'function'
      ? document.querySelector('#view-root > .main-inner > .prj-page') : null;
    if (typeof patchMain === 'function' && typeof prjLedger !== 'undefined' && prjLedger && typeof prjLedger.begin === 'function' && live && prjPaintedKey === key) patchMain(html, token);
    else setMain(html, token);
    if (typeof prjPaintedKey !== 'undefined') prjPaintedKey = key;
    return;
  }
  if (typeof prjPaintedKey !== 'undefined') prjPaintedKey = null;
  setMain('<div class="prj-page">' + body + '</div>', token);
}


/**
 * THE EMPTY SCREEN IS TWO DIFFERENT ANSWERS, and they are said differently.
 *
 * Since v3.48.0 the store omits a domain's own project when it has neither a
 * standing brief nor a save, so an empty index no longer means "no domains".
 * It means one of two things, and telling a user with four domains that they
 * have none is worse than saying nothing — it sends them to create a fifth.
 * `domainsScanned` is the server's own count; `null` means a server that did
 * not say, and that arm claims neither.
 */
function renderNoProjects() {
  const n = state.domainsScanned;
  const noDomains = n === 0;
  const title = noDomains ? 'No domains yet' : 'No projects yet';
  // `html: true` because these sentences carry an inline <code>. The caller
  // owns escaping when it opts in; every value here is a literal or a
  // server-supplied INTEGER, which is why `n` is checked with Number.isInteger
  // before it is used and rendered as a count rather than interpolated raw.
  const body = noDomains
    ? 'A project lives inside a domain. Create a domain first, then a project in it — '
      + 'its handoffs appear here the moment an agent saves one.'
    : (Number.isInteger(n) && n > 0
        ? 'Nothing has been saved in ' + (n === 1 ? 'your domain' : 'any of your ' + n + ' domains') + ' yet. '
        : 'Nothing has been saved yet. ') +
      'A project appears here the moment an agent saves a handoff, or you write it a brief in Your brain › a domain’s Projects.';
  const audience = 'A project is for work that outlives one conversation: a book, a research programme, a codebase.';
  // ── §8(e): THE POINTER LIVES WHERE THE MISSING THING IS A PROJECT ──────
  // Moved here from `renderFoundations`'s no-manifest arm (v3.62.0): that
  // state is reached INSIDE a project that has already been selected — the
  // chooser right there IS the way to answer it, and a pointer away from the
  // page would send the person who came to make that choice somewhere else.
  // Here the project itself does not exist yet — by definition, this is the
  // one screen `renderMain` reaches only when `!state.activeProject` — so
  // "Create a project in Domains" is the true next step whichever of the two
  // sentences above is on screen, and `mem-fnd-to-domains` is the one control
  // id `bindFoundationRows` already wires, never a second navigation path.
  return (
    '<div class="empty-card">' +
      '<div class="empty-title">' + title + '</div>' +
      renderDescription(body + ' ' + audience, { html: true }) +
      '<div class="mem-fnd-elsewhere">' +
        '<button type="button" class="btn btn-secondary btn-xs" id="mem-fnd-to-domains">' +
        'Create a project in Domains</button>' +
      '</div>' +
    '</div>'
  );
}

/**
 * The confirmation, or the refusal, for "Copy agent instructions".
 *
 * STAMPED, and the stamp is checked here rather than only cleared on switch:
 * `state.copied` is written after an await, and this view changes project
 * without unmounting, so the only safe question to ask at paint time is
 * "was this copy about the project I am painting?".
 *
 * A refusal PRINTS THE BLOCK. `navigator.clipboard` is unavailable on a
 * non-secure origin and can be refused outright; the whole value of the button
 * is the text, so a refusal hands it over to be selected by hand instead of
 * leaving a button that silently did nothing.
 */
function renderCopyOutcome() {
  const c = state.copied;
  if (!c) return '';
  if (c.domain !== state.activeDomain || c.project !== state.activeProject) return '';
  // ONE `.mem-section`, wrapped here rather than at the call site, because the
  // refusal arm is TWO elements (a status box and the block itself) and the
  // page's single adjacency rule spaces SIBLINGS. Returning two bare siblings
  // would put a 24px gap between a refusal and the text it is handing over.
  // The empty arms above return before the wrapper, so an outcome that renders
  // nothing never emits an empty box for the rule to space around.
  // ── TWO CONTROLS NOW WRITE THIS RECORD (P2-8) ──────────────────────────
  // The header's "Copy agent instructions" and the Foundations block's "Copy
  // the drafting request" put two DIFFERENT texts on the clipboard for two
  // different files, so one confirmation cannot describe both: an owner who
  // pressed the drafting ask and read "paste it into CLAUDE.md" has been told
  // the wrong thing about the thing they are holding. `kind` is the
  // discriminator, and an ABSENT kind means the header's control — the
  // pre-v3.61.0 record shape, so the success and refusal arms it produces stay
  // byte-identical.
  const draft = c.kind === 'draft';
  // ── A SUCCESS IS NOT PAINTED HERE ANY MORE (v3.67.2) ───────────────────
  // It is a toast (shared/toast.js), raised by the copy itself, that goes
  // away on its own — the in-flow card that used to stand here "never went
  // away". The copy functions no longer record a success at all; an `ok`
  // record from anywhere else paints nothing rather than a second, permanent
  // copy of the toast.
  if (c.ok) return '';
  // THE TEXT IS PRINTED, not merely lamented. A button that silently did
  // nothing is the worst outcome here, so the refusal hands over exactly what
  // would have been on the clipboard, to be selected by hand.
  return '<div class="mem-section">' + renderStatus({
    state: 'attention',
    title: 'Could not copy',
    detail: draft
      ? 'Your browser refused clipboard access. Select the text below and copy it by hand.'
      : 'Your browser refused clipboard access. Select the block below and copy it by hand.',
  }) + '<pre class="mem-copy-fallback">' + escapeHtml(c.text) + '</pre></div>';
}

/**
 * Compose the block for the project on screen and put it on the clipboard.
 *
 * The pair is captured BEFORE the await and the outcome is stamped with it,
 * so a project switch during the copy leaves the confirmation belonging to the
 * project it was pressed on — where renderCopyOutcome will decline to paint
 * it — rather than re-labelling it as the new one's.
 */
async function copyAgentInstructions(token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  // v4.10.1 — is this project's NAME in more than one domain? Then an MCP
  // call naming only the project is refused as ambiguous, and the block names
  // the domain too. The server says so (`domainNeeded`, the store's own rule)
  // on the setup payload and on the project's index row; either is enough.
  const su = state.setup;
  const domainNeeded = !!(su && su.domain === domain && su.project === project && su.data && su.data.domainNeeded === true)
    || (Array.isArray(state.projects) ? state.projects : [])
      .some((r) => r && r.domain === domain && r.project === project && r.domainNeeded === true);
  const text = composeProjectSection({ domain, project, domainNeeded });
  const ok = await writeClipboard(text);
  if (!isCurrentMount(token)) return;
  // ── A SUCCESS IS A TOAST; ONLY A REFUSAL STAYS ON THE PAGE (v3.67.2) ───
  // The maintainer's finding: the in-flow "copied" card never went away. A
  // confirmation is true for the moment after the press, so it is a toast
  // (30 s, paused on hover, × to close, and pressing Copy again brings it
  // back). A REFUSAL is not a confirmation — it prints the block to be copied
  // by hand, and that text must not vanish on a timer — so only a refusal is
  // recorded for renderCopyOutcome to paint.
  if (ok) {
    state.copied = null;
    showToast({ key: 'copy-agent-instructions', tone: 'success',
      title: COPY_SUCCESS_TITLE, lines: COPY_SUCCESS_LINES });
  } else {
    state.copied = { domain, project, ok, text };
  }
  render(token);
}

/**
 * "COPY THE DRAFTING REQUEST" — the same discipline, a different text (P2-8).
 *
 * ── THE DOCUMENTS IT NAMES ARE THE PROJECT'S OWN ────────────────────────
 * Q8's decision: the sentence lists this project's UNFILLED documents, read off
 * the payload's `skeleton` flags, so an owner with three skeletons does not
 * paste a request for four — and when every document is written it lists them
 * all, because asking for a rewrite of a named set is legitimate and asking
 * for a rewrite of "the foundations" is not actionable. An empty list is not
 * passed as empty: `composeDraftingAsk` falls back to the four default roles a
 * seeded project carries, which is the right answer for a project whose owner
 * unticked the seeding and has nothing at all.
 *
 * The pair is captured BEFORE the await and the outcome is STAMPED with it, so
 * a project switch during the copy leaves the confirmation belonging to the
 * project it was pressed on — where `renderCopyOutcome` declines to paint it —
 * rather than re-labelling it as the new one's. Same rule, same reason, as the
 * control above.
 */
async function copyDraftingAsk(token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  const facts = foundationsFacts(state.projectRead);
  const unfilled = facts.docs.filter((d) => skeletonOf(d));
  // v3.69.0: never a MIRRORED document — an agent's save to one is refused.
  const kept = facts.docs.filter((d) => FSRC.isKept(d));
  const documents = (unfilled.length ? unfilled : kept).map((d) => ({
    slug: d.slug, role: d.role, title: d.title,
  }));
  let text = '';
  try {
    text = composeDraftingAsk({ domain, project, documents });
  } catch {
    // IT REFUSES AN EMPTY DOMAIN OR PROJECT rather than composing a sentence
    // telling an agent to save into a project that cannot exist. Reaching this
    // means the view is painting a project it does not have a name for, which
    // is a bug elsewhere — so nothing is copied and nothing is claimed.
    return;
  }
  const ok = await writeClipboard(text);
  if (!isCurrentMount(token)) return;
  // Same split as copyAgentInstructions: success is a toast, a refusal stays.
  if (ok) {
    state.copied = null;
    showToast({ key: 'copy-drafting-request', tone: 'success',
      title: 'Drafting request copied',
      lines: ['Paste it into any assistant with the My Curator MCP server installed.'] });
  } else {
    state.copied = { domain, project, ok, text, kind: 'draft' };
  }
  render(token);
}





/** ONE cfg object, used by both `renderListboxHtml` and `mountListbox` — two
 *  literals is the two-hand-maintained-copies shape the component's own
 *  header warns about. */
function knowledgePickerCfg(options, busy, adding) {
  return {
    id: 'mem-k-add',
    value: null,
    placeholder: '+ Add a domain',
    // ── THE TRIGGER NEVER CARRIES A VALUE (v3.65.2, C4) ──────────────────
    // This is an ACTION, not a field: "+ Add a domain" always, and while a
    // write is in flight "Adding research…" with the control disabled. The
    // listbox's own `commit()` relabels the trigger with the chosen option —
    // the right behaviour for a field and the wrong one here, where a domain
    // name on the trigger reads as a value already applied. `triggerText` wins
    // over the selection on every render (`triggerLabelFor`), and
    // `saveKnowledgeDomains` repaints before its first await, so the relabel
    // lives for at most one frame.
    triggerText: busy === true && typeof adding === 'string' && adding
      ? 'Adding ' + adding + '…' : '+ Add a domain',
    ariaLabel: 'Add a domain this project draws on',
    disabled: busy === true,
    triggerClass: 'btn btn-secondary btn-xs',
    options: options.map((d) => ({ value: d, label: d })),
  };
}

/**
 * THE FIVE FIGURES, FROM ONE REQUEST (P1-8).
 *
 * ── WHAT IT COSTS, MEASURED AT THE PRODUCER ───────────────────────────
 * `GET /api/domains/:domain/stats` is one `CLAUDE.md` read, one dirent-only
 * recursive walk of `wiki/` (`countWikiPages` reads no file's CONTENT), one
 * `readdir` of `conversations/`, and one `stat` of `log.md` that becomes a
 * `readFile` only when `mtimeNs:size` changed. `pageCount === entities +
 * concepts + summaries + other` is an invariant the producer states, so the
 * five figures cannot disagree with each other.
 *
 * ── AND WHAT WAS RULED OUT, BY NAME ───────────────────────────────────
 *   · `GET /api/wiki/:domain` — reads EVERY page's full content; ~14 MB on
 *     the real `articles` domain.
 *   · `GET /api/wiki/:domain/list` — cheap, but a 3,300-entry ~300 KB payload
 *     whose only use here would be to recount what `pageCounts` carries.
 *   · `GET /api/health/:domain` — 735-800 ms cold. A view that issues no
 *     health request must not start paying a cold scan to draw a summary.
 *   · every `…/ai-suggest`, `…/semantic-dupes/scan`, `…/broken-links/plan`,
 *     `…/orphans/plan` — LLM calls. This step never makes one.
 *
 * ── CACHED PER DOMAIN, AND STAMPED ────────────────────────────────────
 * Switching between two projects of one domain must not re-fetch; switching
 * domain must not paint the previous domain's figures. The Map is keyed by
 * domain and every write checks the stamp, the same discipline the project
 * read cache already follows. An in-flight domain is recorded so two project
 * switches in the same domain do not issue two requests.
 *
 * NEVER THROWS, and a failure is a DISCLOSURE rather than a blank: the step
 * says it could not read, and both doors stay offered.
 */
/**
 * THE INSTALL'S DOMAIN LIST — one cheap read, once per mount (v3.65.0).
 *
 * `GET /api/domains` is a `readdir` plus one readonly probe per domain. No
 * stats, no wiki read, no LLM. `GET /api/domains/stats` (what the Domains
 * page calls) walks every wiki folder to count pages, and this view needs
 * only the NAMES and their ORDER, so it asks for the cheaper of the two.
 *
 * THE COLOUR IS THE `identity` MAP, NOT THE ORDER (v3.76.0): each domain's
 * recorded slot, the same one GET /api/domains/stats hands the Domains page,
 * so one domain is one colour on both screens.
 *
 * NEVER THROWS, and a failure leaves `domainList` and `domainIdentity` null
 * rather than empty: the rail then draws no identity dots, and step ③'s
 * picker says it could not read the list instead of offering none.
 */
async function loadDomainList(token) {
  if (domainListInFlight) return;
  if (state.domainList && !state.domainListSeeded) return;
  const shownList = state.domainListSeeded
    ? JSON.stringify([state.domainList, state.domainIdentity, state.domainListReadonly]) : null;
  domainListInFlight = true;
  try {
    const res = await fetch('/api/domains');
    const data = await res.json();
    if (!isCurrentMount(token)) return;
    if (res.ok && Array.isArray(data.domains)) {
      state.domainList = data.domains.filter((d) => typeof d === 'string');
      // v3.76.0: each domain's RECORDED identity slot — the dot's only key.
      state.domainIdentity = data.identity && typeof data.identity === 'object' && !Array.isArray(data.identity)
        ? data.identity : null;
      state.domainListReadonly = Array.isArray(data.readonlyDomains)
        ? data.readonlyDomains.filter((d) => typeof d === 'string') : [];
      state.domainListSeeded = false;
      if (lastIndex) {
        lastIndex.domainList = state.domainList;
        lastIndex.domainIdentity = state.domainIdentity;
        lastIndex.domainListReadonly = state.domainListReadonly;
      }
      // A re-read of a kept list that changed nothing repaints nothing.
      if (shownList === null || shownList !== JSON.stringify([state.domainList, state.domainIdentity, state.domainListReadonly])) render(token, 'idle');
    } else {
      state.domainListRefused = true;
      render(token, 'idle');
    }
  } catch {
    // The rail keeps its local order and the picker says it could not read
    // the list — never an empty menu, which would read as "there are no
    // other domains".
    state.domainListRefused = true;
  } finally {
    domainListInFlight = false;
  }
}

async function loadKnowledge(domains, token, opts) {
  // ── N DOMAINS, N REQUESTS, AND THE COST IS STATED ─────────────────────
  // One `GET /api/domains/:domain/stats` per CHOSEN domain, not per project
  // and not per paint: the Map is keyed by domain and survives a project
  // switch, so moving between two projects of one domain costs nothing and a
  // project drawing on three wikis costs three cheap reads once. The producer
  // is a dirent-only walk — no page content, no health scan, no model call.
  const want = (Array.isArray(domains) ? domains : [domains])
    .filter((d) => typeof d === 'string' && d);
  if (!want.length) return;
  // STATE IS A MAP NOW, not one {domain, data, error}: N rows need N answers,
  // and a single slot could only ever describe the last one to land.
  if (!(state.knowledge instanceof Map)) state.knowledge = new Map();
  let painted = false;
  for (const domain of want) {
    // v3.72.1: STALE-WHILE-REVALIDATE. The entry carries the time its read
    // STARTED; a hit paints at once, and is re-asked only when the caller
    // names a maximum age and the entry is at least that old (F5: the count
    // used to be frozen at the first read until the page reloaded).
    const hit = knowledgeCache.get(domain);
    if (hit) {
      state.knowledge.set(domain, { data: hit.data, error: null, gone: false });
      const maxAge = opts && Number.isFinite(opts.maxAgeMs) ? opts.maxAgeMs : Infinity;
      if (!(Date.now() - hit.at >= maxAge)) continue;
    }
    if (knowledgeInFlight.has(domain)) continue;
    knowledgeInFlight.add(domain);
    if (!state.knowledge.has(domain)) {
      state.knowledge.set(domain, { data: null, error: null, gone: false });
    }
    const startedAt = Date.now();
    // NOT AWAITED IN SEQUENCE. Three wikis must not paint one after another
    // over three round trips; each answer writes its own row and asks for one
    // repaint, and the stamp below drops any that arrives after the mount or
    // the chosen set has moved on.
    (async () => {
      let next;
      try {
        const res = await fetch('/api/domains/' + encodeURIComponent(domain) + '/stats');
        const data = await res.json();
        next = res.ok
          ? { data, error: null, gone: false }
          // A 404 IS A DIFFERENT FACT and is carried as one: the store keeps a
          // slug whose domain this install does not have, and the row says so
          // rather than reporting a read failure.
          : { data: null, gone: res.status === 404,
            error: failText(data, res.status, 'This domain’s figures could not be read.') };
      } catch (err) {
        next = { data: null, error: plainError(err), gone: false };
      }
      knowledgeInFlight.delete(domain);
      if (!isCurrentMount(token)) return;
      if (next.data) knowledgeCache.set(domain, { data: next.data, at: startedAt });
      // A REVALIDATION THAT FAILED keeps the figures on screen (a failed
      // re-ask must not blank a reading that is still broadly true — the
      // poll's own rule), and one that found nothing new paints nothing: a
      // render replaces both panes and would close an ⓘ somebody is reading.
      if (hit && !next.data) return;
      if (hit && JSON.stringify(hit.data) === JSON.stringify(next.data)) return;
      state.knowledge.set(domain, next);
      render(token, 'idle');
    })().catch((err) => reportAsyncMountFailure(token, err));
    painted = true;
  }
  if (painted) return;
}

/**
 * WHICH WIKIS THIS PROJECT DRAWS ON — the one write this step makes.
 *
 * `PATCH /api/memory/:domain/:project/knowledge/domains` with the WHOLE list,
 * never a delta: the store's body is strict and one field, and a partial
 * write is the shape that makes two clients disagree about a set.
 *
 * IT IS CURATOR METADATA, AND SAYING SO IS NOT A FORMALITY. The route writes
 * `project.json` and nothing else — not the standing brief, not a handoff,
 * not a journal line, not a foundation's bytes. The single-writer rule the
 * memory layer rests on is "one writer per FILE, with provenance that
 * matches", and this file has exactly one writer (the app) for exactly one
 * kind of fact (the owner's choice about which wikis to draw on). Tiers 2 and
 * 3 stay agent-only over MCP, unchanged.
 *
 * EVERY REFUSAL BECOMES A SENTENCE. The store names nine, and two of them
 * carry data the user needs — the cap, and which domain was not recognised —
 * so those are read off the payload rather than paraphrased.
 */
async function saveKnowledgeDomains(next, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project || state.knowledgeSaving) return;
  state.knowledgeSaving = true;
  state.knowledgeSaveError = null;
  render(token);
  let error = null;
  let applied = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/'
      + encodeURIComponent(project) + '/knowledge/domains', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      // `null` CLEARS, which is what removing the last one means: the project
      // goes back to drawing on the domain it lives in. An empty ARRAY is a
      // refusal at the store (`empty-list`), deliberately — "none at all" is
      // not a state a project can be in.
      body: JSON.stringify({ knowledgeDomains: next && next.length ? next : null }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && data.ok) {
      applied = data;
    } else {
      // ── THE CODE IS `reason`, NOT `error` (v3.65.2, C4) ────────────────
      // The route answers `{reason: 'too_many_domains', error: <prose>}` —
      // `withErrorProse` copies the store's message into `error` — so keying
      // on `error` matched none of the six mapped codes and every refusal fell
      // through to the producer's own words. The same correction v3.65.1 made
      // for the remote refusals, one step up. An unmapped code still falls
      // back to the route's prose, never to a bare code word.
      const code = data && typeof data.reason === 'string' ? data.reason : '';
      const prose = failText(data, res.status, 'The domain choice could not be saved.');
      error = code === 'too_many_domains'
        ? 'A project can draw on at most ' + (data.cap || 12) + ' domains.'
        : code === 'unknown_domain'
          ? 'Not a domain on this computer: '
            + (Array.isArray(data.domains) ? data.domains.join(', ') : 'unknown') + '.'
          : code === 'invalid_domain' ? 'That is not a usable domain name.'
            : code === 'readonly'
              ? 'This project is a read-only copy of a Shared Brain, so its choices cannot be changed here.'
              : code === 'project_not_found' ? 'This project no longer exists.'
                : code === 'locked'
                  ? 'Another write is in progress on this project. Try again in a moment.'
                  : prose;
    }
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token)) return;
  state.knowledgeSaving = false;
  state.knowledgeAdding = null;
  state.knowledgeSaveError = error;
  if (applied) {
    // THE ROUTE'S OWN ANSWER, not the list we sent: it carries the normalised
    // set and whether the project is back on its default, which is enough to
    // repaint without a second read.
    if (state.projectRead) {
      state.projectRead = { ...state.projectRead,
        knowledgeDomains: Array.isArray(applied.knowledgeDomains) ? applied.knowledgeDomains : [],
        knowledgeDomainsDefaulted: applied.knowledgeDomainsDefaulted === true };
    }
    // The project read is cached; a stale copy would put the old set back on
    // the next visit.
    forgetProject(domain, project);
    loadKnowledge(
      (state.projectRead && state.projectRead.knowledgeDomains) || [], token)
      .catch((err) => reportAsyncMountFailure(token, err));
  }
  render(token);
}




/**
 * THE METER'S ONE REQUEST (v3.63.0).
 *
 * ── WHAT IT COSTS, AT THE PRODUCER ────────────────────────────────────
 * `GET /api/memory/:domain/:project/capture` reads one local JSONL file,
 * rotated at 1 MB, and aggregates it. No LLM, no network, no read of any wiki
 * page or handoff — opening this screen costs one file scan.
 *
 * ── WHY `since` IS SENT RATHER THAN DEFAULTED ─────────────────────────
 * The window is a reading decision, not a storage one, so the view names it
 * (CAPTURE_WINDOW_DAYS) and the route honours it. Computed at REQUEST time and
 * cached with its answer: a window recomputed on every paint would make two
 * consecutive reads of an unchanged log differ, which is exactly what the
 * cache exists to prevent.
 *
 * ── CACHED PER (DOMAIN, PROJECT), AND STAMPED ─────────────────────────
 * Same discipline as `loadKnowledge` one level up, one key finer. NEVER
 * THROWS, and a failure is a DISCLOSURE rather than a blank.
 */
async function loadCapture(domain, project, token, opts) {
  if (!domain || !project) return;
  const key = keyOf(domain, project);
  // v3.72.1: STALE-WHILE-REVALIDATE (truth audit F2). The entry carries the
  // time its read STARTED. A hit paints at once; it is re-asked only when the
  // caller names a maximum age and the entry is at least that old — a project
  // (re)select asks with 0, the poll and wake with READING_REVALIDATE_MS.
  // Before, the count was frozen at the first read for the life of the page.
  const hit = captureCache.get(key);
  if (hit) {
    state.capture = { domain, project, data: hit.data, error: null };
    const maxAge = opts && Number.isFinite(opts.maxAgeMs) ? opts.maxAgeMs : Infinity;
    if (!(Date.now() - hit.at >= maxAge)) return;
  }
  if (captureInFlight === key) return;
  captureInFlight = key;
  if (!hit) state.capture = { domain, project, data: null, error: null };
  const startedAt = Date.now();
  // `since` is computed per REQUEST, so a revalidation is "the last 30 days"
  // from now, not from the first read of the page.
  const since = new Date(Date.now() - CAPTURE_WINDOW_DAYS * 86400000).toISOString();
  let next;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/'
      + encodeURIComponent(project) + '/capture?since=' + encodeURIComponent(since)
      + '&limit=' + CAPTURE_SESSION_LIMIT);
    const data = await res.json();
    next = res.ok && data && data.ok
      ? { domain, project, data, error: null }
      : { domain,
        project,
        data: null,
        error: failText(data, res.status, 'The capture reading could not be loaded.') };
  } catch (err) {
    next = { domain, project, data: null, error: plainError(err) };
  }
  if (captureInFlight === key) captureInFlight = null;
  if (!isCurrentMount(token)) return;
  // STAMPED AT THE POINT OF USE. This view switches project without
  // unmounting, so a reply for a project the user has already left must never
  // be written into state at all.
  if (state.activeDomain !== domain || state.activeProject !== project) return;
  if (next.data) captureCache.set(key, { data: next.data, at: startedAt });
  // A failed revalidation keeps the reading on screen; an unchanged one paints
  // nothing (a render would close an open ⓘ). Compared without the server's
  // per-read age figures, which differ on every read of an unchanged log.
  if (hit && !next.data) return;
  const sig = (d) => JSON.stringify(d, (k, v) => (/ageSeconds$|AgeSeconds$/.test(k) ? 0 : v));
  if (hit && sig(hit.data) === sig(next.data)) return;
  state.capture = next;
  render(token, 'idle');
}





/** The newest (scope, machine) in a project by the AGENT'S clock where it exists. */
function newestPair(scopes) {
  let best = null, bestAge = null;
  for (const s of scopes) {
    const age = effectiveSave(s).seconds;
    if (age === null) continue;
    if (bestAge === null || age < bestAge) { best = s; bestAge = age; }
  }
  return best;
}

/** The harness that wrote the handoff on screen, from the journal's newest entry. */
function harnessOf(d) {
  const j0 = d && d.journal && d.journal.entries && d.journal.entries.length ? d.journal.entries[0] : null;
  // v3.76.0: the normalised label where the route sent one, else the raw name.
  if (j0 && typeof j0.harnessLabel === 'string' && j0.harnessLabel) return j0.harnessLabel;
  return (j0 && typeof j0.harness === 'string' && j0.harness) ? j0.harness : null;
}

/** The first of a save's disclosure notes, escaped, or nothing. */
function firstNote(notes) {
  // RAW, NOT ESCAPED (v3.65.2). Every caller hands this to `renderMonitor` as
  // a `loud` entry's `text`, which the component escapes — escaping here as
  // well printed `&` as `&amp;` and `'` as `&#39;` on screen.
  const n = Array.isArray(notes) ? notes.find((x) => typeof x === 'string' && x) : null;
  return n ? String(n) : '';
}

/**
 * One qualifying line in the strip.
 *
 * `html` is opt-in and the CALLER owns escaping when it opts in — the same
 * contract renderDescription uses, and every interpolated value above goes
 * through escapeHtml at its own site.
 */
// `saveLine` IS GONE (v3.65.0). It built one of three hand-styled sentence
// rows — `.mem-save-line`, `-loud`, `-brief` — and every one of its callers
// now hands `renderMonitor` a LINE or a `loud` entry instead. The escaping
// went with it: it took a trailing `html = false` flag and four of its six
// call sites passed `true`, so four sentences interpolated a scope name, a
// machine id and a store note into hand-written `<b>` and `<span>` markup.
// The component escapes every field and emphasises exactly one named one.

/**
 * How many directory entries the store can SEE but will not address.
 *
 * `unlistedEntries` is the store's own count (splitAddressable in
 * working-state.js) and covers scope AND machine directories, so it is the
 * one number that answers "is there state here we are not showing you".
 * Absent on an older response, and absent from the scoped read — read
 * defensively and treat anything non-numeric as zero.
 */
function unlistedCount(read) {
  const n = read && read.unlistedEntries;
  return typeof n === 'number' && n > 0 ? n : 0;
}




/**
 * The table's row order: the SAME clock the row shows, youngest first.
 *
 * ── THE MARK, THE WORD AND THE ORDER ARE ONE READING ─────────────────────
 * The store's `listWorkingScopes` sorted by `mtimeMs` — the FILE clock —
 * until v3.74.0; since then (audit G6) it sorts by the AGENT'S `writtenAt`
 * with an mtime fallback, the same preference as below, and breaks ties on
 * mtime. This function is kept because a tie is broken DIFFERENTLY here (by
 * scope, then machine — see its body) and the table must paint one order.
 * The history that follows is why it was written. Every cell this table paints reads
 * through `effectiveSave`, which prefers the AGENT'S clock (`writtenAt`) and
 * falls back to the file's only when there is no journal time at all. On any
 * machine where the two disagree — every synced one, because a checkout
 * rewrites mtime, and any folder that was copied — the table was claiming
 * "newest first" while a handoff saved four hours ago sat beneath rows a
 * fortnight old. v3.55.0 put the freshness DOT and the age WORDS in lockstep
 * on `effectiveSave`; the ORDER was left on the other clock, so a row could
 * be marked fresh, worded fresh, and ranked stale, all at once.
 *
 * ── WHY IT TAKES A COPY ──────────────────────────────────────────────────
 * `state.projectRead.scopes` is the fetched response, read by `newestPair`, by
 * `newerOnAnotherMachine` and by `workStreamCounts`, each of which asks its own
 * question of it. Sorting in place would answer all of them with this one.
 * This returns a new array and the response is left exactly as it arrived.
 *
 * SINCE v3.56.1 THIS IS ALSO THE DEFAULT-OPEN PICK. `selectProject` and
 * `reloadActive`'s fallback used to take `scopes[0]` — the response's own mtime
 * order, chosen to match what the route resolves `scope=latest` to. On a synced
 * or copied store those are two different pairs, and the view was opening one
 * while painting the other as first; the head of this order is now what opens,
 * and the route is untouched.
 *
 * NO AGE SORTS LAST, never first. `effectiveSave` returns `null` when it can
 * resolve neither clock, and `null` is an ABSENCE of a reading, not an age of
 * zero — the fact-and-absence collapse this view exists to refuse. Such a row
 * shows "unknown" and belongs at the end, not at the head of a list whose
 * promise is "newest first".
 *
 * Ties break on `scope` then `machine` so the order is TOTAL: two copies at
 * the same age must not swap places between two paints, which would repaint
 * the pane on every poll (screenSignature folds this order in) and move a row
 * under the pointer for no reason.
 */
function workStreamOrder(scopes, now = Date.now()) {
  const rows = Array.isArray(scopes) ? scopes.filter(Boolean) : [];
  // Decorate once. `effectiveSave` reads the clock per call, so computing the
  // key inside the comparator would let `now` advance mid-sort — a comparator
  // that is not self-consistent is undefined behaviour, not a slow one.
  const byName = (a, b) => (
    String(a.scope || '') < String(b.scope || '') ? -1
      : String(a.scope || '') > String(b.scope || '') ? 1
        : String(a.machine || '') < String(b.machine || '') ? -1
          : String(a.machine || '') > String(b.machine || '') ? 1 : 0);
  return rows
    .map((s, i) => ({ s, i, age: effectiveSave(s, now).seconds }))
    .sort((a, b) => {
      if (a.age === null && b.age !== null) return 1;
      if (b.age === null && a.age !== null) return -1;
      if (a.age !== b.age) return a.age - b.age;
      return byName(a.s, b.s) || a.i - b.i;
    })
    .map((x) => x.s);
}

/**
 * THE WORK-STREAMS TABLE — the widget's grouped rows, brought into the app.
 *
 * ── WHAT IT REPLACES, AND WHY A TABLE IS NOT A BIGGER DROPDOWN ───────────
 * This was a scope listbox beside a machine listbox. The maintainer's verdict
 * on that screen was that work-streams were hard to FIND, and the mechanism is
 * worth naming: a picker answers "which one am I looking at" and structurally
 * cannot answer "what have I got, and which of them moved today" — you open
 * it, read it, close it, and carry the list in your head. Every fact the store
 * already computes for each pair (a headline, an age, a machine, a harness)
 * was fetched on every read and shown to nobody; `scopes[].headline` had NEVER
 * been read by this view at all.
 *
 * The one place these rows stand, on every system (the widget's list of them
 * went in v4.19.0).
 *
 * ── ONE ROW PER (SCOPE, MACHINE) PAIR, NEWEST FIRST ──────────────────────
 * Newest by `workStreamOrder` — the clock each row DISPLAYS — and they are
 * NOT collapsed by scope here. `main` on the laptop and `main` on the desktop
 * are two handoffs, two ages and two different pieces of work in flight;
 * merging them would hide the exact case the per-machine layout exists for. The count line below the table
 * says both numbers — work-streams and saved copies — so the distinction is
 * stated rather than left to be inferred from row arithmetic.
 *
 * ── THE FIRST CELL IS THE CONTROL ────────────────────────────────────────
 * A real <button>, so the row is reachable by keyboard and announces itself;
 * the freshness dot rides inside it so the marks form a column down the left
 * edge without costing a cell of their own. Only the OPEN row carries an id
 * (`mem-ws-active`), because ids must be unique and a scope slug is not a safe
 * id fragment — see FOCUSABLE_IDS for how a click still restores focus.
 *
 * ── NO TOOLTIPS ──────────────────────────────────────────────────────────
 * The exact stamp behind a humanised age rides in a `.visually-hidden` span,
 * not a `title=`. v3.20.0 counted eleven facts in this app reachable only by
 * hover, and a table of them would have been the twelfth through the
 * seventeenth; both `title=` ratchets over this file stay where they are.
 *
 * A SIBLING of every <details> on the page, exactly as the pickers were — the
 * <summary> hazard in this file's header is unaffected.
 */
/**
 * HOW MANY ROWS THIS PAINT SHOWS, given the window and which pair is open.
 *
 * ── THE OPEN PAIR IS NEVER HIDDEN, AND THE WINDOW IS STRETCHED TO REACH IT
 *    RATHER THAN THE ROW HOISTED TO THE TOP ──────────────────────────────
 * Both were on the table. Hoisting is rejected: the header of this table says
 * "newest first", and v3.55.0's third defect was that same table claiming an
 * order it did not render — a highlighted row sitting above one three minutes
 * younger is the identical lie in a smaller font. Stretching keeps every row in
 * one order and costs at most a few extra rows on the one project where the
 * user has deliberately opened an old work-stream.
 *
 * Pure, and takes the ordered list, so the window arithmetic is drivable
 * without a DOM.
 */
function wsShownCount(ordered, open, windowSize) {
  const total = ordered.length;
  const want = Number.isFinite(windowSize) ? Math.max(1, Math.floor(windowSize)) : total;
  let n = Math.min(total, want);
  if (open && open.scope) {
    const openMachine = open.machine || null;
    const i = ordered.findIndex((s) => s && s.scope === open.scope
      && ((s.machine || null) === openMachine));
    if (i >= n) n = i + 1;
  }
  return n;
}





/**
 * "Somebody else's computer saved after yours."
 *
 * The rule began in the menu-bar widget; that notice went with v4.19.0's
 * widget, and this is now where it lives.
 *
 * THE RULE, and every clause of it is load-bearing:
 *   · AGENT CLOCKS ONLY. A filesystem age is the moment a file ARRIVED here,
 *     which on a synced folder is the moment of the pull — comparing one
 *     machine's pull time against another's save time would manufacture this
 *     notice out of sync traffic.
 *   · THE SPLIT NEEDS POSITIVE EVIDENCE. Only the scoped read says which
 *     machine is this installation (`machineIsThisMachine`), so with no such
 *     evidence there is no local side and nothing is claimed.
 *   · BOTH SIDES MUST EXIST. One machine cannot have saved after itself.
 *   · STRICTLY NEWER. A tie is not news.
 *
 * Returns the winning row, or null. The caller owns the sentence.
 */
function newerOnAnotherMachine(scopes, d) {
  if (!d || d.machineIsThisMachine !== true || !d.machine) return null;
  const rows = (Array.isArray(scopes) ? scopes : [])
    .filter((s) => s && effectiveSave(s).source === 'agent');
  const local = rows.filter((s) => s.machine === d.machine);
  const foreign = rows.filter((s) => s.machine !== d.machine);
  if (!local.length || !foreign.length) return null;
  const newestLocal = Math.min(...local.map((s) => effectiveSave(s).seconds));
  const best = foreign.reduce(
    (a, b) => (effectiveSave(b).seconds < effectiveSave(a).seconds ? b : a));
  return effectiveSave(best).seconds < newestLocal ? best : null;
}

/**
 * THE HANDOFF OPENS IN THE READER, AND IS NO LONGER PRINTED ON THE PAGE.
 *
 * ── WHAT THIS REPLACES, AND WHY ──────────────────────────────────────────
 * v3.55.0 gave this screen a work-streams TABLE and left the handoff below it
 * as block ③ — a lead fold carrying the whole document. The maintainer's
 * verdict on that page in production: a dashboard should say where things
 * stand, and reading fifteen hundred words of one work-stream is a different
 * act that should not be happening underneath the summary of all of them. The
 * wiki answered the same question years ago — a list of pages, and a press
 * opens ONE in the right-hand reader — and this screen now uses that answer.
 *
 * So there is no block ③. The table is the index, a row press is the open, and
 * the shell's reader overlay (app.js `openReader`) is where the document goes:
 * a slide-in panel over the main column with an `esc` chip, a ✕, the file's
 * path in mono along the top and the rendered markdown below. The rail and the
 * sidebar stay live behind it, which is exactly right for a document you are
 * reading ABOUT a project you are still looking at.
 *
 * ── NO NEW ROUTE, AND NO SECOND FETCH ────────────────────────────────────
 * `GET /api/memory/:domain/:project?scope=&machine=` is the read this view
 * already performs when a row is pressed, and `state.detail.current` is the
 * result. views/domains.js opens a memory row in the same reader through the
 * same route (v3.50.0) — this is the second consumer of that decision, not a
 * new one. What this function does is COMPOSE the payload; the fetch is
 * `loadScope`'s, unchanged.
 *
 * ── WHAT TRAVELS WITH THE DOCUMENT ───────────────────────────────────────
 * Everything block ③'s summary carried, because each of those facts qualifies
 * the document rather than decorating it:
 *   · the SAVED reading — the age words, and harness · model beside them,
 *     through the same `effectiveSave` + `renderReadout` the Status block uses,
 *     so the two can never name different times for one save;
 *   · the `incomplete` / `summary shortened` badges off `lastSaveKind`, on the
 *     reading rather than under it (v3.55.0's own rule: a completeness caveat
 *     below the figure is one the glance never reaches);
 *   · the truncation and read-sanitisation notes, in full, because they are
 *     warnings and warnings never fold (v3.16.1);
 *   · the scope and the machine — in the header path line AND as chips, since
 *     "which work-stream, on which computer" is the whole reason two rows can
 *     carry the same name.
 *
 * ── `data-mem-age-at` RIDES ALONG ────────────────────────────────────────
 * The age in the reader is the same instrument as the age on the page, so it
 * ticks the same way: tickAges walks the whole document once a second and
 * writes into `.tx-readout-value` inside any `[data-mem-age-at]`, and the
 * overlay is in that document. The claim "· updates live" is still made only
 * off `state.ageTickerArmed`, never off the attribute's presence.
 *
 * ── UNTRUSTED TEXT ───────────────────────────────────────────────────────
 * The body goes through renderMarkdown (shared/markdown.js), which escapes the
 * whole string before emitting any markup. State text arrives over sync from
 * other machines and, inside a shared mirror, from other people; the reader
 * inserts `bodyHtml` as-is and says so, so the escaping duty is here.
 *
 * Returns the openReader payload, or null when there is nothing to open.
 */
function handoffReaderContent() {
  const d = state.detail;
  if (!d) return null;
  const scope = d.scope || state.scope || '';
  const machine = d.machine || state.machine || '';
  // The file's real location, which is what the reader's path chip is for and
  // what a person needs in order to find it in Obsidian or in their synced
  // repository. Built from the same three names the request was addressed by.
  const slug = 'state/' + (state.activeProject || '') + '/' + scope
    + (machine ? '/' + machine : '') + '/current.md';

  const present = !!(d.current && d.current.present);
  const cur = present ? d.current : null;
  const split = splitHandoffPreamble((cur && cur.text) || '');
  const headline = split.headline;

  // ── THE SAVED READING ──────────────────────────────────────────────────
  const savedWhen = cur ? effectiveSave(cur) : { seconds: null, at: null, source: null };
  const savedAge = formatAge(savedWhen.seconds);
  // ABSENT IS NOT ZERO. With no savedAt and no journal entry there is no
  // reading, so nothing renders — never "unknown", never a dash.
  // re-audit 2 item 8: with Pro off a stamp is said as a date a person reads
  // ("28 Nov 2026, 08:27"), never ISO; Pro keeps the store's stamp.
  const proReader = typeof isPro === 'function' && isPro();
  const stampWords = (iso) => {
    if (proReader) return iso;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : iso;
  };
  const savedValue = savedAge || (cur && cur.savedAt && stampWords(cur.savedAt)) || null;
  // Harness and model come from the journal's newest entry — STRUCTURED
  // fields, never scraped out of the document's prose provenance line.
  const j0 = d.journal && d.journal.entries && d.journal.entries.length ? d.journal.entries[0] : null;
  // THE TOOL, NORMALISED (v3.76.0): the route's `harnessLabel`, so this byline
  // says "Claude Code" where the Handoffs table does. The agent's own spelling
  // goes to screen-reader text, as the table's cell does; an older server
  // sends no label and the raw name stands.
  const j0Label = j0 && typeof j0.harnessLabel === 'string' && j0.harnessLabel ? j0.harnessLabel : null;
  const j0Raw = j0 && typeof j0.harness === 'string' && j0.harness ? j0.harness : null;
  const who = j0 ? [j0Label || j0Raw, j0.model].filter(Boolean).join(' · ') : '';
  const whoSr = j0Label && j0Raw && j0Raw.trim() !== j0Label ? '(written as “' + j0Raw + '”)' : '';
  const clock = savedWhen.source === 'filesystem' ? 'file time' : null;
  const live = savedAge && state.ageTickerArmed ? '· updates live' : '';
  const prov = [who, clock, live].filter(Boolean).join(' ');
  const readout = savedValue
    ? renderReadout({ label: 'Saved', value: savedValue, provenance: prov || undefined, srText: whoSr || undefined })
    : (who ? renderReadout({ label: 'Written by', value: who, srText: whoSr || undefined }) : '');
  // v4.16.1: `incomplete` only for a real loss of content (saveLoss), never
  // for a dropped foundations-read receipt or a normalisation note.
  const kind = saveLoss((cur && cur.lastSaveKind) || null, cur && cur.lastSaveNotes).kind;
  // Same two badges, same two classes, as the Status block: `clipped` is the
  // QUIET badge (a label was shortened, nothing was lost) and `trimmed` the
  // attention one (content did not survive the save). Sharing one class is the
  // exact false alarm the two verdicts exist to keep apart.
  const badges =
    (kind === 'lost' ? '<span class="mem-badge mem-badge-attn">incomplete</span>'
      : kind === 'clipped' ? '<span class="mem-badge mem-badge-quiet">summary shortened</span>' : '');
  const ageAttr = savedAge && savedWhen.at
    ? ' data-mem-age-at="' + escapeHtml(savedWhen.at) + '"' : '';
  // THE EXACT STAMP, AS TEXT RATHER THAN AS A TOOLTIP. The fold this replaces
  // carried it on `title=`, which v3.20.0 counted as one of eleven facts in this
  // app reachable only by hover. The work-stream table already had to promote
  // the same fact into a `.visually-hidden` span; this is the third and it is
  // promoted the same way, so memory.js's `title=` ratchet SHRINKS from three
  // allowances to one rather than being spent again.
  const exact = savedAge && savedWhen.at
    ? '<span class="visually-hidden"> (' + escapeHtml(stampWords(savedWhen.at)) +
      (savedWhen.source === 'filesystem' ? ', file time' : '') +
      (cur && cur.arrivedAt ? '; arrived here ' + escapeHtml(stampWords(cur.arrivedAt)) : '') + ')</span>'
    : '';
  // NO READING IS STILL A READING TO REPORT, and the rule survives the move.
  // With neither an age nor an author there is no instrument — a readout states
  // a READING, and inventing "unknown" as its value would be the fact-and-
  // absence collapse this view exists to refuse — but the document must still
  // say that its time is not known, in words. The fold said it beside a dashed
  // pip; there is no pip in the reader, so the words stand alone.
  const unknown = (!readout && present)
    ? '<span class="mem-reader-unknown">Saved — time unknown</span>' : '';
  // ONLY WHEN THERE IS A DOCUMENT. A save reading is a statement about the
  // handoff in front of you; with no handoff to read, a journal line naming a
  // harness would print "Written by claude-code" over a panel that says nothing
  // was ever written here — a reading invented for a document that is not
  // there, which is the same collapse the `unknown` branch above refuses.
  const meta = (present && (readout || badges || unknown))
    ? '<div class="mem-reader-meta"' + ageAttr + '>' + readout + exact + badges + unknown + '</div>'
    : '';

  const notes = [];
  if (cur && cur.truncated) {
    notes.push('This handoff was longer than the state budget — the tail is not shown. ' +
      'The file on disk is complete up to that budget; nothing below it was ever written.');
  }
  if (cur && cur.sanitisedOnRead) {
    notes.push('Protocol-shaped text in this file was neutralised on read (it can arrive through Backup from another ' +
      'computer, or from another person inside a shared read-only copy). The words are unchanged; only their markup is.');
  }
  const noteHtml = notes.map((n) =>
    '<div class="mem-note">' + icon('alertTriangle', 13) + '<span>' + escapeHtml(n) + '</span></div>').join('');

  // AN ABSENT HANDOFF IS SAID, NOT RENDERED AS AN EMPTY PAGE. A pair can be
  // listed and its `current.md` still be unreadable — and a blank panel would
  // read as "this handoff is empty", which is a different claim.
  // ── THE HANDOFF THIS ONE REPLACED (v3.74.0) ────────────────────────────
  // When a save replaced a handoff written by a DIFFERENT tool, the store kept
  // that text once as `previous.md` beside this one, and the scoped read
  // carries its facts as `previous` — the key is ABSENT when no copy exists.
  // One line, above the document, never folded (an outcome of a save is not
  // hidden behind a click): "Previous handoff by Antigravity · 2 hr ago —
  // open". The press opens the copy in this same reader (openPreviousHandoff).
  // It is RECORDED DATA — the replaced text — never a second current handoff,
  // and nothing on this page counts it as one (see previousHandoffHtml).
  const prevHtml = previousHandoffHtml(d.previous);
  const bodyHtml = present
    ? meta + noteHtml + prevHtml + '<div class="mem-reader-doc">' + renderMarkdown(split.body) + '</div>'
    : meta + noteHtml + renderDescription(d.message
      || 'Nothing has been saved under this name on this computer yet.');

  return {
    // re-audit 2 item 8: the file's path is Pro's (the reader's path chip);
    // Simple names the agent, the computer and the age, never `state/…`.
    slug: (typeof isPro === 'function' && isPro()) ? slug : '',
    // The handoff's own first line is the best title it has; the scope is the
    // fallback, because a document titled after its file is still addressable.
    title: headline || (scope ? 'Handoff — ' + scope : 'Handoff'),
    type: 'memory',
    typeLabel: 'handoff',
    // e2e polish (v4.3.0 fix round): with Pro off the reader names the agent
    // and the computer in plain words (the age is the readout above); Pro
    // keeps the store's own names. `typeof` guards: this function is lifted
    // by brace-matching into suites that do not supply the page's helpers.
    tags: (typeof isPro === 'function' && isPro()) ? [
      scope ? 'handoff: ' + scope : null,
      machine ? 'computer: ' + machine : null,
      d.machineIsThisMachine === true ? 'this computer' : null,
      d.machineIsThisMachine === false ? 'backed up from another computer' : null,
      cur && cur.truncated ? 'truncated at the read cap' : null,
      cur && cur.sanitisedOnRead ? 'sanitised on read' : null,
    ].filter(Boolean) : [
      typeof harnessOf === 'function' ? harnessOf(d) : null,
      d.machineIsThisMachine === true ? 'saved on this computer'
        : (machine ? 'saved on ' + (typeof prjMachineName === 'function' ? prjMachineName(machine) : machine) : null),
    ].filter(Boolean),
    readonly: !!d.readonly,
    bodyHtml,
    backlinks: [],
    hideBacklinks: true,
    // ESCAPE AND THE ✕ PUT FOCUS BACK ON THE ROW. `mem-ws-active` is the id the
    // OPEN row carries — the row that was just pressed, by the time this closes
    // — and it is an id rather than a node because every render on this screen
    // replaces the pane by innerHTML while the reader is up. See app.js's
    // `dismissReader` for why a navigation deliberately does not do this.
    returnFocusTo: 'mem-ws-active',
    // NO `domain`, DELIBERATELY. That field switches on the reader's RAW-source
    // bar, which asks GET /api/wiki/:domain/source about a wiki page. A handoff
    // is not a wiki page and has no ingested source, so supplying it would buy
    // a request that can only ever answer "no". views/domains.js omits it for
    // the same reason on the same kind of row.
  };
}

/**
 * The one line that points at `previous.md` (v3.74.0), or '' when the scoped
 * read carried no `previous` — absent means no copy exists, and nothing is
 * invented for it. The tool is the store's NORMALISED label (`harnessLabel`),
 * falling back to the raw spelling; the age is on the save's own clock,
 * through `effectiveSave`, like every other age on this page.
 */
function previousHandoffHtml(prev) {
  if (!prev || typeof prev !== 'object') return '';
  const who = (typeof prev.harnessLabel === 'string' && prev.harnessLabel)
    || (typeof prev.harness === 'string' && prev.harness) || 'another agent harness';
  const age = formatAge(effectiveSave({ writtenAt: prev.writtenAt || null }).seconds);
  return '<div class="mem-reader-previous" id="mem-reader-previous">'
    + '<span>' + escapeHtml('Previous handoff by ' + who + (age ? ' · ' + age : '')) + ' — </span>'
    + '<button type="button" class="btn btn-ghost btn-xs mem-reader-previous-open" id="mem-reader-previous-open"'
    + ' aria-label="' + escapeHtml('Open the handoff by ' + who + ' that this one replaced') + '">open</button>'
    + '</div>';
}

/**
 * The reader payload for `previous.md` — the handoff by another tool that the
 * current one REPLACED (v3.74.0). Labelled as exactly that, and as recorded
 * data: it is what that tool left, kept once, and the next replacement by
 * another tool overwrites it. Untrusted text, escaped by renderMarkdown like
 * every handoff. Null when the read carried no text.
 */
function previousReaderContent(prev, scope, machine) {
  if (!prev || typeof prev !== 'object' || typeof prev.text !== 'string') return null;
  const who = (typeof prev.harnessLabel === 'string' && prev.harnessLabel)
    || (typeof prev.harness === 'string' && prev.harness) || 'another agent harness';
  const split = splitHandoffPreamble(prev.text);
  const age = formatAge(effectiveSave({ writtenAt: prev.writtenAt || null }).seconds);
  const notes = [];
  if (prev.truncated) notes.push('This copy was longer than the state budget — the tail is not shown.');
  if (prev.sanitisedOnRead) {
    notes.push('Protocol-shaped text in this file was neutralised on read. The words are unchanged; only their markup is.');
  }
  return {
    slug: typeof prev.path === 'string' && prev.path ? prev.path
      : 'state/' + (state.activeProject || '') + '/' + scope + (machine ? '/' + machine : '') + '/previous.md',
    title: 'Replaced handoff — by ' + who,
    type: 'memory',
    typeLabel: 'replaced handoff',
    tags: [scope ? 'handoff: ' + scope : null, machine ? 'computer: ' + machine : null,
      prev.model ? 'model: ' + prev.model : null].filter(Boolean),
    bodyHtml: renderDescription('Recorded data: the handoff ' + who + ' left here'
        + (age ? ' ' + age : '') + ', which the current handoff replaced. It is kept once; '
        + 'the next time another agent harness replaces this handoff, this copy is replaced too.')
      + notes.map((n) => '<div class="mem-note">' + icon('alertTriangle', 13) + '<span>'
        + escapeHtml(n) + '</span></div>').join('')
      + (split.headline ? '<p class="mem-reader-previous-headline">' + escapeHtml(split.headline) + '</p>' : '')
      + '<div class="mem-reader-doc">' + renderMarkdown(split.body) + '</div>',
    backlinks: [],
    returnFocusTo: 'mem-ws-active',
  };
}

/**
 * Open the handoff reader and wire its one in-body control, the "open" of the
 * previous-handoff line. The reader inserts `bodyHtml` synchronously, so the
 * button exists when this returns; a missing button (no copy) binds nothing.
 */
function openHandoffReader(content, token) {
  const epoch = openReader(content, token);
  if (typeof document === 'undefined') return epoch;
  const btn = document.getElementById('mem-reader-previous-open');
  if (btn) btn.addEventListener('click', () => { openPreviousHandoff(token).catch(() => {}); });
  return epoch;
}

/** Fetch `previous.md`'s text (`?previous=1`) for the open pair and show it. */
async function openPreviousHandoff(token) {
  const d = state.detail;
  if (!d || !d.previous) return;
  const domain = state.activeDomain;
  const project = state.activeProject;
  const scope = d.scope || state.scope || '';
  const machine = d.machine || state.machine || '';
  const epoch = openReader({ slug: (d.previous && d.previous.path) || 'previous.md',
    title: 'Replaced handoff', loading: true, returnFocusTo: 'mem-ws-active' }, token);
  let content = null;
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project)
      + '?scope=' + encodeURIComponent(scope) + (machine ? '&machine=' + encodeURIComponent(machine) : '')
      + '&previous=1');
    const data = await res.json();
    content = res.ok && data && data.previous ? previousReaderContent(data.previous, scope, machine) : null;
    if (!content) error = failText(data, res.status, 'The replaced handoff could not be read — it may have been replaced again.');
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token) || !isCurrentReader(epoch)) return;
  openReader(content || { slug: 'previous.md', title: 'Replaced handoff', error }, token);
}

/**
 * HOW BIG THE DRAFT IS, in the two units that matter.
 *
 * BYTES ARE THE WALL. src/routes/memory.js refuses a longer brief with 400
 * `brief_too_large`, and it measures UTF-8 bytes — so a brief full of
 * em-dashes, arrows and accented names runs out sooner than its character
 * count suggests. A counter that said "31,900 characters" while the route was
 * about to refuse 33,100 bytes would be wrong in the one direction that costs
 * the user the text they just wrote.
 *
 * WORDS ARE THE UNIT A WRITER THINKS IN, and they are the reason both are
 * shown: "24,000 of 32,768 bytes" answers "will this save?", "410 words"
 * answers "is this a brief or a novel?". Neither substitutes for the other.
 *
 * `TextEncoder` is the measurement the route uses and is available in every
 * browser this app supports and in Node; there is deliberately no fallback to
 * `.length`, because a silent fallback would report the wrong unit under the
 * same label.
 */
function briefStats(text) {
  const s = typeof text === 'string' ? text : '';
  const bytes = new TextEncoder().encode(s).length;
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  return { bytes, words, over: bytes > BRIEF_MAX_BYTES };
}

/**
 * WHAT ESCAPE SHOULD DO, as a value rather than as a branch.
 *
 * Three answers, and the shape is views/shared-brain-wizard.js's
 * `dismissDecision` — the same question was answered there for a wizard that
 * can be mid-flight, and giving it one name in both places means the next
 * reader learns the vocabulary once.
 *
 *   'blocked' — a save is in flight. Closing now would leave the user with no
 *               idea whether their text reached disk, and the reply cannot be
 *               cancelled. Escape does nothing and the editor says why.
 *   'confirm' — the draft differs from what was loaded. Escape must NOT throw
 *               that away silently: it raises an inline Discard / Keep editing
 *               bar, in flow, rather than a modal, because the text the user
 *               would lose has to stay visible while they decide.
 *   'close'   — nothing has changed. Escape closes, which is what Escape means.
 *
 * Pure, and takes the edit record rather than reading `state`, so the three
 * answers can be driven directly.
 */
function briefDismissDecision(e) {
  if (!e) return 'close';
  if (e.busy) return 'blocked';
  return (e.text || '') !== (e.loaded || '') ? 'confirm' : 'close';
}

/**
 * A starting brief, offered when there is nothing to edit yet.
 *
 * The four headings are the ones the store renders and every agent read
 * returns, and the closing line says out loud that they are a starting
 * point rather than a schema — a brief with a "Roadmap" or a "How I want you
 * to work" section is a real brief, and nothing here rewrites it into these
 * four.
 */
export const BRIEF_TEMPLATE = [
  '## Brief',
  '',
  'What this project is, and what "done" looks like.',
  '',
  // ── THE OWNER'S ROUTING TABLE (v3.62.0) ────────────────────────────────
  // The store's own `briefTemplate` gained this section in the same release,
  // and the two templates are read by the same agents: the foundations flagged
  // "read first" arrive with every session, and the rest are opened BY NAME on
  // the brief's instruction. A template that never asks the question leaves an
  // agent to guess which document a task needs.
  //
  // THE HEADING IS THE STORE'S, BYTE FOR BYTE. The prompts under it are
  // shorter here because this template is what the pencil puts in an editor
  // rather than what a create writes to disk.
  '## Read before you…',
  '',
  'Which document to open for which kind of work.',
  '',
  '- ',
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
  '<!-- Add any headings you like — these four are a starting point, not a schema. -->',
  '',
].join('\n');

/**
 * BLOCK ③'s BODY — the standing brief, folded shut, with a pencil on its head.
 *
 * ── IT IS A FOLD AGAIN, AND THAT IS NOT A REVERSAL OF v3.55.0 ────────────
 * v3.55.0 took the brief OUT of a <details> for one reason and one only: its
 * `<summary>` had to carry the edit control, and an interactive control inside
 * a summary toggles its own section when clicked (the v3.0.1-beta.18 hazard).
 * That argument is about where the PENCIL lives, not about whether the
 * document is collapsible — and the pencil is not in the summary here. It is a
 * SIBLING of the <details>, anchored over the summary row by memory.css, so
 * there is again no propagation path to suppress and no stopPropagation for a
 * later edit to drop.
 *
 * What brought the fold back is a measurement. On this repo's own `curator`
 * project, at a 1370px window (a 1,015px main column), the page was 3,241px
 * and this block was 2,100px of it — 65% of everything you scroll past, spent
 * on the section that changes least. The maintainer's words were that the
 * brief "is usually a page or more and takes a lot of scrolling".
 *
 * ── CLOSED BY DEFAULT, REMEMBERED AFTERWARDS ────────────────────────────
 * `open` is emitted from `state.openFolds.brief` and from NOTHING else — never
 * from "there is a brief", never from "the editor is open", never from "this
 * is the only content on the page". That last one is the v3.54.0 defect by
 * name: a transient loading render made the brief the only section, the code
 * opened it for that reason, Chrome queued a `toggle` for the <details> it had
 * just parsed `open`, and the transient was recorded as a user decision.
 * Deriving `open` from one field that only a real toggle (or the Edit button,
 * which is a real decision to read it) ever writes makes that inexpressible.
 *
 * ── THE SUMMARY HAS TO BE ENOUGH TO DECIDE WITH ─────────────────────────
 * "The brief · updated 23 hr ago · 1,309 words". Age answers "is this the one
 * I wrote last week"; the word count answers "is this two lines or four
 * screens", which is the question a collapsed section creates. It does NOT
 * repeat the block's own title — the journal's summary says "Recent saves"
 * under a head reading "Session journal" for the same reason, and a section
 * that names itself twice is the v3.50.0 finding on Wiki health.
 *
 * The word count is `briefStats` over the WHOLE stored document, which is the
 * same figure the editor's own counter shows, so the closed summary and the
 * open editor cannot quote two different sizes for one file.
 *
 * ── THE AGE, AND DELIBERATELY NO PIP ────────────────────────────────────
 * The brief changes on the order of weeks; an old brief is not a stale one,
 * and marking it the way a handoff is marked would state something false. It
 * carries `data-mem-age-at` + `.mem-age-words` so `tickAges` keeps it moving
 * without a render, exactly as the table's age cells do.
 *
 * ── THE PENCIL IS ICON-ONLY ─────────────────────────────────────────────
 * It was a glyph plus the word "Edit", and the maintainer's report is that it
 * "reads as unattached" — floating at the far right of a toolbar row with a
 * short age phrase at the other end and 800px of nothing between them. The row
 * is gone; the control sits on the fold's own head, at the block's right edge,
 * inside the card it edits. A word is no longer paying for itself there: the
 * button is next to the thing it acts on and the accessible name carries the
 * meaning.
 *
 * `aria-label` is the accessible name and there is NO visually-hidden twin of
 * it. Both would occupy the same channel — an `aria-label` overrides element
 * text outright — so a hidden span would be markup that nothing can ever
 * announce. There is no `title=` either: memory.js's tooltip budget is 1 and
 * may not grow (scripts/test-next-header-adoption.js), and a tooltip is
 * unreachable by keyboard and by touch anyway.
 *
 * THE GLYPH IS NOT `icon('pencil')`: app.js's ICON_BODY has no such entry and
 * `icon()` renders a loud placeholder for a name it does not know rather than
 * guessing (v3.9.0), so inventing one would ship a broken glyph. It follows
 * the kit's own geometry exactly — 24-unit viewBox, `fill: none`,
 * `currentColor` stroke, width 1.7, round caps — so it reads as a member of
 * the same set.
 *
 * ── IT IS WITHHELD WHILE THE EDITOR IS UP ───────────────────────────────
 * Not tidiness: the click handler builds a FRESH `state.briefEdit` from the
 * last read, so pressing it during an edit silently discarded an unsaved
 * draft. The editor's own Cancel is the way out, and it asks (v3.55.0's
 * `briefDismissDecision`). A read-only mirror gets no pencil at all — the
 * backend answers 403, and a control whose only outcome is a refusal is worse
 * than no control.
 */
/**
 * THE BRIEF'S TWO CLOCKS (v3.76.0, truth audit F2).
 *
 * "The brief · updated 7 hr ago" was the FILE's mtime — and a restore, a pull
 * or a copy moves that without a word of the brief changing. The store now
 * sends the brief's OWN stamp as `writtenAt` (its provenance `on=` or its
 * `_Updated:_` line; null for a brief typed by hand), and this is what leads.
 * The file's time follows ONLY when the two differ by more than two minutes —
 * a hand edit outside the app keeps the old stamp, so the file's time is the
 * honest second clock, worded "changed on disk" rather than "edited" because a
 * pull moves it too — and it is named as the file's, never as the brief's.
 * A brief with no stamp at all says the file's time as what it is.
 *
 * Pure (exported via __testing): `{ written, file }`, each an ISO string or null.
 */
export function briefClocks(b) {
  if (!b || typeof b !== 'object') return { written: null, file: null };
  const iso = (v) => (typeof v === 'string' && v && Number.isFinite(Date.parse(v)) ? v : null);
  const written = iso(b.writtenAt);
  const fileAt = iso(b.updatedAt);
  const differ = !!(written && fileAt && Math.abs(Date.parse(fileAt) - Date.parse(written)) > 120000);
  return { written, file: written ? (differ ? fileAt : null) : fileAt };
}



// ═════════════════════════════════════════════════════════════════════════
// TIER 0 — FOUNDATIONS, THE CANONICAL DOCUMENTS THAT TRAVEL
// ═════════════════════════════════════════════════════════════════════════
//
// There are three kinds of context a project carries, and until now this
// screen could show two of them. VOLATILE STATE is the brief, the handoff and
// the journal — tiers 1 to 3, above. COMPOUNDED KNOWLEDGE is the wiki, one
// view over. CANONICAL DOCUMENTS — the architecture note, the decisions log,
// the conventions, the roadmap — lived only inside a code repository, which
// means they were invisible to any agent without a checkout, and `raw/` is
// gitignored so an ingested copy never travelled either.
//
// Tier 0 stores them VERBATIM beside the state, so they travel with the
// project and an agent reads them in one call. This block is the window onto
// that: what is here, how big, where each one came from, and — for a mirror —
// whether the copy still matches the file it was copied from.
//
// ── FOUR KINDS OF DOCUMENT, ONE PROJECT (v3.69.0) ─────────────────────────
// Through v3.68.0 a project's documents were all CURATOR-owned or all
// REPO-owned. The maintainer retired that: the source is recorded PER
// DOCUMENT, and one project may hold all four kinds at once —
//
//   · WRITTEN here (the owner's pen, or an agent they commissioned);
//   · COPIED in once from a folder ("Copy once") — never refreshed;
//   · a FOLDER mirror ("Keep in sync") — re-copied by Refresh;
//   · a GITHUB mirror — re-read from the repository by Refresh.
//
// The two mirrored kinds belong to a SOURCE GROUP (a folder or a repository,
// up to 8 per project), and each group refreshes on its own. The rules — what
// a row is, what it says, what deleting it does — live in
// shared/foundations-sources.js (`FSRC`); `ownership` is display-only.
//
// ── FRESHNESS IS COMPUTED, NOT REMEMBERED ────────────────────────────────
// `fresh` / `stale` / `unreachable` come off a sha256 comparison the store
// makes at read time against the file at `repo.root`. `unreachable` is a fact
// about THIS computer — the checkout is not here — and it is never smoothed
// into `stale`, which would claim a comparison that was not made. A
// curator-authored document has no upstream and gets no reading at all rather
// than a fabricated one.

/**
 * EVERY FIGURE THIS BLOCK QUOTES, DERIVED ONCE.
 *
 * Three consumers read it — the fold's summary line, the Status block's
 * one-line reading and the Refresh control's own decision — and they must not
 * be able to disagree about how many documents are stale. Pure over the
 * payload, so it is drivable without a DOM.
 *
 * COUNTS ARE OVER WHAT THE STORE LISTED. `totalBytes` is preferred over the
 * sum of the rows because the store takes it before any cap of its own; the
 * sum is the fallback for a server that does not send it, and the two agree
 * on every uncapped read.
 */
function foundationsFacts(read) {
  const f = read && read.foundations && typeof read.foundations === 'object' ? read.foundations : null;
  const docs = f && Array.isArray(f.documents) ? f.documents.filter(Boolean) : [];
  let fresh = 0;
  let stale = 0;
  let unreachable = 0;
  let unrated = 0;
  // HOW MANY ARE STILL PROMPTS RATHER THAN DOCUMENTS (v3.61.0). Counted here
  // rather than taken from the payload's `skeletonCount` when the rows are
  // present, for the reason `bytes` prefers `totalBytes`: the figure and the
  // rows on screen must be one reading, and a server count over a capped row
  // list would report a number the table cannot show. The payload's own count
  // is the fallback for a build that sends no `skeleton` flag per row.
  let copied = 0;
  let skeletons = 0;
  // ── THE READ-FIRST SET (v3.62.0) ──────────────────────────────────────
  // A document flagged `readFirst` is one whose BODY arrives with every
  // session; the rest ride as an index the agent opens by name. So there are
  // two budgets on this block and they are not the same number: the project
  // budget (200 KB) is about what is STORED, and the read-first budget
  // (120 KB) is about what an agent RECEIVES. Conflating them would warn about
  // the wrong set — see `foundationsSummaryMeta`.
  let readFirst = 0;
  let readFirstBytes = 0;
  let hidden = 0;
  // ── v3.69.0: THE SOURCE GROUPS, AND EACH ROW'S OWN UNCHECKED WORD ──────
  // An `unreachable` document is "GitHub · not checked" or "source not here"
  // by ITS group, never by the project's (§3.4) — so the two are counted
  // apart, through the same function the row's cell paints with.
  const sources = FSRC.sourcesOf(f);
  let notChecked = 0;
  let notHere = 0;
  for (const d of docs) {
    const w = FSRC.rowFreshWord(d, sources).word;
    if (w === FSRC.NOT_CHECKED) notChecked++;
    else if (w === FSRC.NOT_HERE) notHere++;
  }
  for (const d of docs) {
    // v3.67.0: "not at start". `readFirst` wins a hand-edited contradiction,
    // the store's own rule (`validateManifest`), so it is counted only here.
    if (d.hidden === true && d.readFirst !== true) hidden++;
    // `=== true` rather than truthiness, for the reason `skeletonOf` states:
    // a build that sends no flag at all reads FALSE rather than
    // undefined-as-maybe, and a fact and its absence stay apart.
    if (d.readFirst === true) {
      readFirst++;
      readFirstBytes += Number.isInteger(d.bytes) ? d.bytes : 0;
    }
    // THE FLAG, THROUGH THE ONE PREDICATE (P1-2). Never the banner's text.
    // v3.68.0 — copied in from a folder ("Add from this computer"), not
    // written here: the store's `copiedFrom` field, absent on older manifests.
    if (copiedFromOf(d)) copied++;
    if (skeletonOf(d)) skeletons++;
    if (d.freshness === 'stale') stale++;
    else if (d.freshness === 'unreachable') unreachable++;
    else if (d.freshness === 'fresh') fresh++;
    // 'n/a', null, or a word this build does not know: NOT counted as fresh.
    // A reading that was never taken is not a passing reading, and rounding it
    // up is how a screen ends up claiming a comparison nobody made.
    else unrated++;
  }
  if (!skeletons && f && Number.isInteger(f.skeletonCount) && f.skeletonCount > 0
      && !docs.some((d) => d && typeof d.skeleton === 'boolean')) {
    skeletons = Math.min(f.skeletonCount, docs.length);
  }
  return {
    present: !!(f && f.present),
    // DISPLAY-ONLY since v3.69.0 (it may read `mixed`): nothing branches on it.
    ownership: (f && f.ownership) || null,
    repo: (f && f.repo) || null,
    sources,
    kinds: FSRC.kindCounts(docs, sources),
    notChecked,
    notHere,
    docs,
    count: docs.length,
    bytes: f && Number.isInteger(f.totalBytes) && f.totalBytes > 0
      ? f.totalBytes
      : docs.reduce((a, d) => a + (Number.isInteger(d.bytes) ? d.bytes : 0), 0),
    fresh,
    stale,
    unreachable,
    unrated,
    copied,
    skeletons,
    // ── FIVE READINGS, THE SERVER'S WHERE IT SENT THEM ─────────────────
    // The store computes all five and the route forwards them; they are
    // preferred over the row-derived figures for the reason `bytes` prefers
    // `totalBytes` — the store takes them before any cap of its own, and a
    // sum over a capped row list would report a number the table cannot show.
    // The derivation is the fallback for a build that sends none, which is
    // also every offline fixture written before this release.
    readFirstCount: f && Number.isInteger(f.readFirstCount) ? f.readFirstCount : readFirst,
    onRequestCount: f && Number.isInteger(f.onRequestCount)
      ? f.onRequestCount : Math.max(0, docs.length - readFirst),
    readFirstBytes: f && Number.isInteger(f.readFirstBytes) ? f.readFirstBytes : readFirstBytes,
    // v3.72.1: ZERO IS A REAL BUDGET. The owner's "Index only" is sent as 0,
    // and the old `> 0` test read it as "not sent" and fell back to the 120 KB
    // default — step ① then drew a red bar against 120 KB while step ④ said
    // "Index only". The default is the fallback ONLY for a build that sent no
    // integer at all.
    readFirstBudgetBytes: f && Number.isInteger(f.readFirstBudgetBytes) && f.readFirstBudgetBytes >= 0
      ? f.readFirstBudgetBytes : READ_FIRST_BUDGET_BYTES,
    readFirstIndexOnly: !!(f && f.readFirstBudgetBytes === 0),
    // The fallback compares against the SAME denominator the line above
    // settled on — the server's reading budget where it sent one — so the
    // flag and the figure it is drawn against can never be two budgets.
    // Index only is never "over": no document text is handed at all, so there
    // is nothing to exceed (the store's flag is any-bytes > 0 there).
    readFirstBudgetExceeded: f && f.readFirstBudgetBytes === 0
      ? false
      : f && typeof f.readFirstBudgetExceeded === 'boolean'
        ? f.readFirstBudgetExceeded
        : (readFirst > 0 && readFirstBytes > (f && Number.isInteger(f.readFirstBudgetBytes)
          && f.readFirstBudgetBytes > 0 ? f.readFirstBudgetBytes : READ_FIRST_BUDGET_BYTES)),
    // The project budget is a DISCLOSURE, never a wall (D6): the store accepts
    // a save that crosses it and says so, and a UI that refused what the store
    // accepts would be the only thing standing between the owner and their
    // own document. `budgetBytes` is the server's figure where it sent one.
    budgetBytes: f && Number.isInteger(f.budgetBytes) && f.budgetBytes > 0
      ? f.budgetBytes : FOUNDATIONS_BUDGET_BYTES,
    manifestError: (f && f.manifestError) || null,
    manifestNewer: !!(f && f.manifestErrorCode === 'manifest-newer'),   // v3.68.1: a newer app wrote it
    orphanFiles: f && Array.isArray(f.orphanFiles) ? f.orphanFiles : [],
    // v3.67.0: documents kept "not at start" — absent from an agent's index.
    // The server's own count where it sent one, the rows' otherwise.
    hiddenCount: f && Number.isInteger(f.hiddenCount) ? f.hiddenCount : hidden,
  };
}

/**
 * THE OVER-BUDGET WARNING, NAMING THE SET IT IS ABOUT (v3.62.0, §5(5)).
 *
 * Never folds — it is a cost, and design-system §3 (from v3.16.1) puts costs
 * on the never-fold list. Returns '' when there is nothing to warn about, so
 * the caller concatenates it unconditionally.
 *
 * ── v3.65.3: "AND THE REST IS DROPPED" WAS FALSE ──────────────────────────
 * Checked against `getProjectContext` in src/brain/working-state.js: the 200 KB
 * project budget is disclosed, never enforced; the 120 KB reading budget bounds
 * only the document text handed over at session start, in reading order (the
 * read-first set when anything is flagged); and a document that does not fit is
 * omitted from that one reading and NAMED — it stays in the index and an agent
 * fetches it whole by name (`slugs`). Nothing is dropped. The sentence is
 * shared with `shared/foundations-init.js`'s `budgetWarning`, which says the
 * same thing about the same limit on the chooser — one wording, two hosts.
 */
function foundationsBudgetWarning(facts) {
  const flagged = facts.readFirstCount > 0;
  if (flagged) {
    // v3.72.1: Index only hands no document text, so there is no over-run to
    // warn about; the monitor line says "Index only" in words instead.
    if (facts.readFirstIndexOnly) return '';
    if (!facts.readFirstBudgetExceeded) return '';
    return 'The ' + facts.readFirstCount + ' foundations marked “Always read” come to '
      + fndSize(facts.readFirstBytes) + ', over the ' + fndSize(facts.readFirstBudgetBytes)
      + ' reading budget. Agents are handed them in reading order up to '
      + fndSize(facts.readFirstBudgetBytes)
      + ' when an agent harness starts; the rest stay listed and are fetched by name when needed.';
  }
  // v3.70.0: NOTHING TO SAY when nothing is flagged. The stored total over
  // the 200 KB project figure was a warning about a number nothing acts on;
  // what an unplanned project hands over is step ④'s cost line, in tokens.
  if (!flagged) return '';
  // ── THE READING BUDGET COMES FROM THE PAYLOAD (v3.66.0) ─────────────
  // `facts.readFirstBudgetBytes` is the server's `CONTEXT_MAX_BYTES_DEFAULT`
  // (the view constant only when a build sent none), for the reason the
  // Documents monitor reads it: the day the store fills that field with a
  // project's OWN reading budget, this sentence and the bar above it follow
  // with no change here — a hard-coded "120 KB" would be false that day.
  return 'Over the ' + fndSize(facts.budgetBytes) + ' project budget. Agents are handed up to '
    + fndSize(facts.readFirstBudgetBytes)
    + ' of document text when an agent harness starts, in reading order; every other document stays listed'
    + ' and is fetched by name when needed.';
}

/** Bytes, in the two units this block quotes them in. One derivation. */
function fndSize(bytes) {
  return fmtSize(Number.isInteger(bytes) && bytes > 0 ? bytes : 0);
}

// ── `foundationsRefreshOffer`, `foundationsControlOffer` AND
//    `foundationsRemoteSource` ARE GONE (v3.61.0, v3.69.0) ───────────────
// The last two answered "which head controls does this project's ONE source
// get" and "is that one source read from GitHub". A project has many sources
// now, so the refresh controls moved to the SOURCES STRIP — one Refresh per
// group (FSRC.sourcesStripModel) — and "is this read from GitHub" is a
// question about a document's own group (FSRC.rowFreshWord). The v3.67.2
// "disabled, never hidden" folder controls went with them: both doors are
// always enabled (§4.1), and a group whose folder is not here still refreshes
// over GitHub when it has a remote recorded.

/**
 * WHY A DOCUMENT READS "source not here" / "GitHub · not checked" — the one
 * sentence the toast shows when the owner presses that word (v3.67.2), now
 * from the DOCUMENT's own source group (v3.69.0, §3.4).
 */
function foundationsUncheckedWhy(facts, slug) {
  const doc = (facts && Array.isArray(facts.docs) ? facts.docs : []).find((d) => String(d.slug || '') === slug);
  return FSRC.uncheckedWhy(doc || null, facts && facts.sources);
}

/**
 * IS THIS DOCUMENT STILL A SET OF PROMPTS — from the FLAG, never the text (P1-2).
 *
 * The store writes a skeleton whose first line is a bold banner naming itself,
 * and it would be very easy to recognise one by matching that sentence. That
 * is the mistake this function exists to make impossible: the banner is COPY,
 * the owner is invited to delete it the moment they answer the prompts, and a
 * view that read the identity out of it would call a half-filled document a
 * skeleton and a filled one whose owner left the line in place a skeleton for
 * ever. `skeleton` is a boolean the store computes and the wire carries; it is
 * the only thing this view may read.
 *
 * `=== true` rather than truthiness so a build that sends no flag at all reads
 * FALSE rather than `undefined`-as-maybe — a fact and its absence stay apart.
 */
/**
 * THE FOLDER A CURATOR-KEPT DOCUMENT WAS COPIED FROM, or '' (v3.68.0).
 * The store's `copiedFrom` (a basename); absent on anything written here and
 * on every manifest older than v3.68.0, which therefore reads as written.
 */
function copiedFromOf(d) {
  return d && typeof d.copiedFrom === 'string' && d.copiedFrom.trim() ? d.copiedFrom.trim() : '';
}

function skeletonOf(d) {
  return !!d && d.skeleton === true;
}

// ═════════════════════════════════════════════════════════════════════════
// THE FOUNDATION EDITOR — the OWNER's pen on a curator-owned document
// ═════════════════════════════════════════════════════════════════════════
//
// ── WHY THE APP MAY WRITE THIS AT ALL, WHEN IT MAY NOT WRITE A HANDOFF ───
//
// The property tiers 2 and 3 rest on was never "one process": it is ONE
// WRITER PER FILE and PROVENANCE THAT MATCHES. A handoff has exactly one
// writer — the agent that owns that (work-stream, machine) folder — and a
// browser write there would be a SECOND writer stamping a human edit with the
// last agent's provenance line.
//
// Tier 0 splits PER DOCUMENT (v3.69.0; per project before it), and the store
// enforces it before any write: a save to a slug whose entry is a MIRROR is
// refused, whatever else the project holds. So
//
//   · on a MIRRORED document the app is a COPIER, never an author — Refresh
//     re-copies bytes the source already wrote, and two copiers of one byte
//     string converge rather than conflict (the v3.59.0 argument);
//   · on a KEPT document (written or copied here) the app is the OWNER'S PEN,
//     exactly as it is on the standing brief: the write carries
//     `authoredBy.kind: 'human'`, so it can never be mistaken for a
//     commissioned agent's, and it cannot land on a mirror because the store
//     refuses a save to a mirrored slug;
//   · on tiers 2 and 3 it is NEITHER, and those stay agent-only.
//
// THE COST, STATED. Tier 0 has no `<machine>` segment, so two machines editing
// one curator-owned document converge to whichever SAVED LAST under Personal
// Sync's `pull -X theirs` — and unlike a mirror there is no upstream to
// re-assert it on the next save and no journal behind it. That is the same
// carve-out `state/project.md` has carried since v3.48.0: edit rarely, sync
// after. docs/sync.md records it.
//
// ── IT LOADS RAW BYTES, AND THAT IS A CORRECTNESS PROPERTY ───────────────
//
// The read path DEFANGS protocol-shaped text (a URL, a `<tool_use>` tag, a
// role marker) because these bytes arrive over sync from other machines and,
// in a shared mirror, from other people. The WRITE path is verbatim, because a
// canonical document cannot be trimmed or rewritten honestly. Load the defanged
// read into an editor and the first save writes the defanged text back — the
// document is corrupted by opening it. So the editor asks for `?raw=1`, which
// answers the verbatim file with `sanitisedOnRead: false`, and the round trip
// is byte-exact. The READER keeps the defanged default: it renders markdown
// into the page, which is where the escaping duty belongs.

/**
 * HOW BIG THE DRAFT IS, in the two units that matter — tier 0's own wall.
 *
 * The same shape as `briefStats` one block down and NOT the same function,
 * because they measure against two different walls the SERVER enforces
 * separately: 32 KB for a standing brief, 512 KB for a canonical document.
 * One function taking a limit would be tidier and would put the two numbers
 * one argument apart at every call site; the value here is that a call site
 * cannot pass the wrong wall at all.
 */
function fndStats(text) {
  const s = typeof text === 'string' ? text : '';
  const bytes = new TextEncoder().encode(s).length;
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  return { bytes, words, over: bytes > MAX_FOUNDATION_BYTES };
}

/**
 * IS THIS SLUG ONE THE STORE WILL TAKE — and if not, why, in words.
 *
 * Only asked on "Add document": an existing document's slug is the file's own
 * name and is not editable, because a rename is a delete plus a create and
 * neither the store nor this editor pretends otherwise.
 *
 * `FOUNDATION_SLUG_RE` is the store's own pattern, mirrored in
 * shared/foundations-init.js and pinned equal to it. A view refusing at a
 * DIFFERENT grammar from the server would either block a name the server
 * accepts or offer one it refuses with a 400 the owner cannot act on.
 */
function fndSlugError(slug, taken) {
  const s = String(slug == null ? '' : slug).trim();
  if (!s) return 'Give the document a file name, ending in .md.';
  if (!FOUNDATION_SLUG_RE.test(s)) {
    return 'A file name is lowercase letters, digits and hyphens, and ends in .md — '
      + 'for example architecture.md.';
  }
  if (Array.isArray(taken) && taken.indexOf(s) >= 0) {
    return 'This project already has a document called ' + s + '. Edit that one, or pick another name.';
  }
  return null;
}

/**
 * IS THIS SAVE A SHRINK THE OWNER SHOULD CONFIRM — D5.
 *
 * The store carries a 10 % shrink guard that needs `replace: true`, and the
 * route passes it: the guard is advice a person in a browser cannot take, and
 * a 400 that says "pass replace: true" is a refusal an owner cannot act on.
 * So the HONESTY moves here, where the two sizes are both in hand and a
 * sentence can name them.
 *
 * TWO CONDITIONS, and the second is what stops this firing constantly: the
 * draft is under 90 % of what was loaded AND the loaded document was at least
 * 1 KB. Cutting a 200-byte stub in half is ordinary editing; cutting a
 * 40 KB architecture note in half is a thing to be sure about.
 */
function fndShrinkWarn(e) {
  if (!e) return null;
  const before = new TextEncoder().encode(String(e.loaded || '')).length;
  const after = new TextEncoder().encode(String(e.text || '')).length;
  if (before < 1024) return null;
  if (after >= before * 0.9) return null;
  return { before, after };
}


/**
 * THE ADD PANEL OPEN ON THIS PROJECT, or null (v3.68.0). Stamped to the
 * project it was opened on, so a project switch drops it.
 */
function addPanelFor() {
  const r = state.fndAdd;
  return r && r.domain === state.activeDomain && r.project === state.activeProject ? r : null;
}

// ── `renderFoundationsStatus` IS GONE (v3.62.0) ──────────────────────────
// It was the Status block's one line about tier 0 — `4 documents · fresh` on
// the shared readout — and the Status block is REPLACED by the three-cell
// strip, whose cell ① is that same reading with the app's freshness dot beside
// it. The old line could not carry the dot at all: `renderReadout` escaped its
// value until v3.62.0's one kit change added `markHtml`, which is why the
// shipped line was the only figure on this page with no mark.
//
// One behaviour changed with the move and it is deliberate. The line was
// SILENT on a project with no documents ("a dash in the status strip is noise
// on every project that has not adopted the tier") — right for a line inside a
// four-line block, wrong for one of three readings the page exists to give: a
// missing cell is a fourth thing to wonder about. `renderLayerStrip` says
// "not set up yet" and "no documents yet" instead, which are different states
// and now read differently.
//
// Deleted rather than left calling nothing: a renderer nothing calls is the
// same claim about the screen that a CSS rule nothing can match is.

/**
 * THE READER PAYLOAD FOR ONE DOCUMENT.
 *
 * Same shape as `handoffReaderContent` and for the same reasons — including
 * the deliberate absence of `domain`, which would switch on the reader's
 * raw-source bar and buy a request that can only answer "no".
 *
 * `readonly: true` ALWAYS, on both ownership modes — and STILL true now that
 * a curator-owned document IS editable, because the READER is not where it is
 * edited (D2): it patches `.reader-body.innerHTML` without rebinding and has
 * no dirty guard, so a field inside it would lose its listeners on the next
 * patch and its draft on the next Escape. The editor lives in the Foundations
 * table, and the note below says so.
 *
 * ── THE NOTE THE READER PAINTED WAS WRONG ON EVERY FOUNDATION ───────────
 * `readonly: true` made app.js print "Read-only Shared Brain mirror" — a
 * sentence about a completely different feature, on a document that is
 * usually neither shared nor a mirror. The flag stays; the COPY is now the
 * payload's, through `readonlyNote`, and app.js falls back to the Shared Brain
 * sentence byte-for-byte when a caller sends none. So the two ownerships each
 * say what is true of them, and no other caller of `openReader` changes.
 *
 * The body goes through `renderMarkdown`, which escapes the whole string
 * before emitting any markup. These bytes arrive over sync from other machines
 * and, in a shared mirror, from other people; the escaping duty is here.
 */
function foundationReaderContent(doc, project, remote) {
  if (!doc || !doc.slug) return null;
  const slug = String(doc.slug);
  const readout = doc.updatedAt
    ? renderReadout({
      label: 'Updated',
      value: formatAge(Math.max(0, Math.round((Date.now() - Date.parse(doc.updatedAt)) / 1000)))
        || doc.updatedAt,
      provenance: doc.commit ? 'commit ' + String(doc.commit).slice(0, 7) : undefined,
    })
    : '';
  const meta = readout
    ? '<div class="mem-reader-meta"' +
      ' data-mem-age-at="' + escapeHtml(doc.updatedAt) + '">' + readout + '</div>'
    : '';
  // ── OWNERSHIP, FROM THE FIELD THE ROUTE ACTUALLY SENDS ──────────────────
  // `ownership` is a property of the MANIFEST and the single-document route
  // does not send it; `source.kind` is the per-document fact it does. Reading
  // `doc.ownership` alone made every curator-owned document in the app print
  // the MIRROR sentence — found in the browser, and invisible offline because
  // a hand-written payload carries the field the server never sends. An
  // v3.69.0: `source.kind` ALONE. The explicit `ownership` used to win where a
  // build sent one, but a project's ownership may read `mixed` now, which
  // would have painted the mirror sentence on every document kept here.
  const curatorOwned = FSRC.isKept(doc);
  const notes = [];
  if (doc.freshness === 'stale') {
    notes.push('This copy no longer matches the file it was copied from. Refresh from the '
      + 'folder to bring it up to date — what is below is what your agents currently read.');
  }
  // v3.67.2: a GitHub mirror has no folder to be missing — saying "not on
  // this computer" there was false. v3.69.0: `remote` is the DOCUMENT's own
  // source group's repository (see `openFoundation`), never the project's.
  const fromGitHub = !!(remote && typeof remote.label === 'string' && remote.label);
  if (doc.freshness === 'unreachable' && fromGitHub) {
    notes.push('Mirrored from GitHub (' + remote.label + '). Freshness is not checked on a read — '
      + 'refresh from GitHub, or from this computer\u2019s checkout, to compare it.');
  } else if (doc.freshness === 'unreachable') {
    notes.push('The folder this was copied from is not on this computer, so the copy could '
      + 'not be compared against it. It may or may not still match.');
  }
  if (doc.truncated) {
    notes.push('This document was longer than the read budget — the tail is not shown.');
  }
  if (doc.sanitisedOnRead) {
    notes.push('Protocol-shaped text in this file was neutralised on read. The words are '
      + 'unchanged; only their markup is.');
  }
  // ── A SKELETON SAYS SO IN THE READER (P2-4) ──────────────────────────
  // The most consequential note on this panel: the body below is a set of
  // QUESTIONS, and a reader who takes the prompts for facts has been misled by
  // the one surface tier 0 exists to make trustworthy. From the FLAG, never
  // from matching the banner's own sentence (P1-2).
  if (skeletonOf(doc)) {
    notes.push('A skeleton — the prompts below are questions, not facts.');
  }
  const noteHtml = notes.map((n) =>
    '<div class="mem-note">' + icon('alertTriangle', 13) + '<span>' + escapeHtml(n) + '</span></div>').join('');
  return {
    slug: 'state/' + String(project || '') + '/foundations/' + slug,
    title: doc.title || slug,
    type: 'memory',
    typeLabel: 'foundation',
    // ROLE · SOURCE · COMMIT · OWNERSHIP, in that order — what the document
    // IS, where it came from, which version of there, and who is allowed to
    // change it. Every one of them qualifies the text rather than decorating
    // it, which is the rule this app's reader chips follow.
    tags: [
      doc.role ? 'role: ' + doc.role : null,
      doc.source && doc.source.kind === 'repo' && doc.source.path
        ? 'source: ' + doc.source.path
        : (copiedFromOf(doc) ? 'copied in from a folder' : 'written for this project'),
      doc.commit ? 'commit ' + String(doc.commit).slice(0, 7) : null,
      curatorOwned ? (copiedFromOf(doc) ? 'copied from ' + copiedFromOf(doc) : 'Curator-authored')
        : (fromGitHub ? 'mirrored from GitHub' : 'mirrored from a folder'),
      // THE FIFTH FACT OF THE SAME KIND (P2-4). role · source · commit ·
      // ownership already qualify the text rather than decorating it, and
      // whether it has been WRITTEN is the same kind of fact — arguably the
      // one that most changes how the body should be read.
      skeletonOf(doc) ? 'skeleton' : null,
      doc.freshness === 'stale' ? 'out of date' : null,
      doc.freshness === 'unreachable'
        ? (fromGitHub ? 'freshness not checked' : 'source not on this computer') : null,
    ].filter(Boolean),
    readonly: true,
    // WHICH WRITER OWNS THIS FILE, in one sentence, where the read-only mark
    // is. A mirrored document belongs to its repository and is changed THERE;
    // a curator-owned one is the owner's and is changed in the table this
    // reader was opened from. Either way the answer is "not here", which is
    // what `readonly` says — but "not here, and there instead" is the half a
    // person actually needs.
    readonlyNote: curatorOwned
      ? 'Edit this in the Foundations table behind this panel.'
      : (fromGitHub
        ? 'Mirrored from GitHub — edit it in the repository, then refresh.'
        : 'Mirrored from the folder — edit it there, then refresh.'),
    bodyHtml: meta + noteHtml + '<div class="mem-reader-doc">' +
      renderMarkdown(typeof doc.text === 'string' ? doc.text : '') + '</div>',
    backlinks: [],
    returnFocusTo: 'mem-fnd-' + slug.replace(/[^a-z0-9]+/gi, '-'),
  };
}

/**
 * A ROW PRESS: fetch the document and open it in the shell's reader.
 *
 * ── NO MAIN-COLUMN REPAINT, EVER ────────────────────────────────────────
 * Nothing here writes a field `render()` paints. The reader opens LOADING in
 * the frame the press happened in (v3.27.0's finding: a press that is
 * acknowledged a round trip later reads as a press that did nothing), the
 * document replaces it when it lands, and the page behind is untouched. That
 * is only possible because a foundation row carries its own stable id — see
 * `fndRowHtml` — so there is no "which row is open" state to record.
 *
 * `isCurrentReader(epoch)` is the guard `openReader` owes: a user who presses
 * Escape while the fetch is in flight must not have the document reopened on
 * top of whatever they went back to. `isCurrentMount(token)` answers the other
 * question — did they leave the view entirely — and both are asked.
 */
async function openFoundation(slug, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project || !slug) return;
  const epoch = openReader({
    slug: 'state/' + project + '/foundations/' + slug,
    title: slug,
    loading: true,
    returnFocusTo: 'mem-fnd-' + String(slug).replace(/[^a-z0-9]+/gi, '-'),
  }, token);

  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/foundations/' + encodeURIComponent(slug));
    const body = await res.json();
    if (!res.ok || !body.ok) error = failText(body, res.status, 'That document could not be read.');
    else data = body;
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token)) return;
  if (!isCurrentReader(epoch)) return;

  // v3.67.2: whether this mirror is read from GitHub is a MANIFEST fact the
  // single-document route does not carry, so it is read off the project read
  // here and passed in — the payload builder stays pure (it is lifted and
  // executed by scripts/test-next-foundations-editor.js).
  // v3.69.0: from THIS document's own group — a project may mirror a folder
  // and a repository at once, and only a row whose word is "GitHub · not
  // checked" is read from GitHub on this computer.
  let remote = null;
  if (data) {
    const facts = foundationsFacts(state.projectRead);
    const row = facts.docs.find((d) => String(d.slug || '') === String(slug)) || data;
    const g = FSRC.groupOf(row, facts.sources);
    if (g && FSRC.rowFreshWord(row, facts.sources).word === FSRC.NOT_CHECKED) {
      remote = { label: g.remote ? g.remote.owner + '/' + g.remote.repo : (g.label || 'GitHub') };
    }
  }
  const content = data ? foundationReaderContent(data, project, remote) : null;
  if (content) openReader(content, token);
  else {
    openReader({
      slug: 'state/' + project + '/foundations/' + slug,
      title: slug,
      error: error || 'That document could not be read.',
    }, token);
  }
}

/**
 * RE-COPY THE MIRROR, then show what changed.
 *
 * ── BUSY IS PAINTED, SUCCESS REPAINTS ONCE ──────────────────────────────
 * One render to disable the control and say it is working, then — on success —
 * exactly one more, carrying BOTH the outcome note and the re-read index. The
 * shape refused here is the obvious one: render the outcome, then reload and
 * render again, which paints the old figures under a note saying they changed.
 *
 * ── STAMPED, AND DROPPED IF THE USER MOVED ON ───────────────────────────
 * A refresh is a round trip over a filesystem read per document, so a project
 * switch mid-flight is ordinary rather than exotic. The reply is applied only
 * when the selection is still the one it was asked for.
 *
 * ── THE FAILURE IS INLINE, NEVER AN ALERT ───────────────────────────────
 * The refusals this can legitimately get — nothing here is mirrored
 * (`no_sources`), a source that cannot be read — are facts about the project
 * in front of the user, and they belong on it. `alert()` would put a fact about a
 * project into a modal the user must dismiss before they can look at it.
 */
async function refreshFoundations(token, group) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project) return;
  if (state.fnd && state.fnd.busy) return;
  const key = keyOf(domain, project);
  // WHICH SOURCE, or every source (v3.69.0, §3.1). `group` is a strip line's
  // id; absent is "Refresh all", which the store runs inside ONE lock — every
  // group read first, a failed one left exactly as it was, the manifest
  // written once.
  const one = typeof group === 'string' && group ? group : null;
  state.fnd = { domain, project, busy: true, group: one, error: null, result: null };
  render(token);

  // ── THE BODY NAMES A SOURCE OR NOTHING — NEVER A DOCUMENT (v3.69.0) ────
  // Through v3.68.0 it could carry `files` (and v3.65.2's `repoRoot`); both
  // left with the doors, whose commits go to add-local / add-remote. What is
  // left is the one fact a refresh needs: WHICH group. No document BODY
  // crosses on this route in either direction — that is what keeps "the app
  // is a copier on a mirror, never an author" true of it. The empty case is a
  // literal empty object.
  const rootPart = one ? { group: one } : {};
  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/foundations/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rootPart),
    });
    const body = await res.json();
    if (!res.ok || !body.ok) error = failText(body, res.status, 'The mirrored documents could not be copied again.');
    else data = body;
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token) || activeKey() !== key) return;

  if (error) {
    // A REFUSAL IS PERSISTENT AND IN FLOW (v3.16.1): `no_sources` — "Nothing
    // here is mirrored…" — and every other refusal carry their route prose.
    state.fnd = { domain, project, busy: false, group: one, error, result: null };
    render(token);
    return;
  }
  const facts = foundationsFacts(state.projectRead);
  const out = FSRC.refreshOutcome(data, facts.sources);
  state.fnd = {
    domain,
    project,
    busy: false,
    group: one,
    error: null,
    result: {
      refreshed: Array.isArray(data.refreshed) ? data.refreshed : [],
      added: Array.isArray(data.added) ? data.added : [],
      unchanged: Array.isArray(data.unchanged) ? data.unchanged : [],
      missing: Array.isArray(data.missing) ? data.missing : [],
      // WHAT THE STORE WOULD NOT COPY, KEPT SEPARATE FROM WHAT IT DID, and
      // each source that failed, by name (it was left exactly as it was).
      refused: Array.isArray(data.refused) ? data.refused : [],
      failed: out.failed,
    },
  };
  // THE CACHED READ IS NOW WRONG — bytes on disk changed — so it goes before
  // the request rather than after it, exactly as `reloadActive` drops it.
  forgetProject(domain, project);
  const read = await fetchState(domain, project, {}, token);
  if (!isCurrentMount(token) || activeKey() !== key) return;
  if (read.data) state.projectRead = read.data;
  render(token);
}

/**
 * THE LAST FOLDER USED BY "Add from this computer", per project (v3.68.0).
 * IN MEMORY ONLY, for this app session — module-level rather than on `state`
 * because `state` is rebuilt on every entry to the view, and "add another
 * batch from the same folder" often comes after a look elsewhere. Never
 * persisted: a path on this machine is not something to sync or remember.
 */
const LAST_ADD_FOLDER = new Map();

/**
 * OPEN A DOOR (v3.68.0). The same door pressed again closes its panel.
 *
 * v3.69.0: `switchGroup` opens the GitHub panel as the sources strip's "Read
 * from GitHub instead" for ONE folder group — prefilled with the repository
 * that group recorded, re-reading its documents from there on commit.
 */
function openAddDoor(door, token, switchGroup) {
  const facts = foundationsFacts(state.projectRead);
  const readonly = !!(state.detail && state.detail.readonly) || !!(state.projectRead && state.projectRead.readonly);
  const doors = doorsFor(facts, { readonly });
  let info = doors[door];
  if (!info || !info.available) return;
  const g = switchGroup ? (facts.sources || []).find((x) => x && x.id === switchGroup) : null;
  if (switchGroup && !(g && g.remote)) return;
  if (g) {
    info = Object.assign({}, info, { mode: 'switch', group: g.id, remote: g.remote,
      groupLabel: g.label || null, groupCount: g.documentCount });
  }
  const cur = addPanelFor();
  if (cur && cur.door === door && !cur.busy && (cur.group || null) === (g ? g.id : null)) {
    state.fndAdd = null; render(token); return;
  }
  const rec = Object.assign(freshAddPanel(door, info, facts),
    { domain: state.activeDomain, project: state.activeProject });
  // Prefill the local door with the folder this project last added from.
  if (door === 'local' && !rec.root) {
    rec.root = LAST_ADD_FOLDER.get(keyOf(state.activeDomain, state.activeProject)) || '';
  }
  state.fndAdd = rec;
  state.fndEdit = null;
  render(token);
  // A remembered folder is the one the owner used last — list it straight away.
  if (door === 'local' && rec.root) {
    listAddDocuments(token).catch((err) => reportAsyncMountFailure(token, err));
  }
}

/** THE NATIVE FOLDER PICKER — `POST /api/config/pick-path`, which mutates nothing. */
async function pickAddFolder(token) {
  const rec = addPanelFor();
  if (!rec || rec.picking || rec.busy) return;
  rec.picking = true; rec.pickError = null;
  render(token);
  const got = await pickFolder();
  if (!isCurrentMount(token) || state.fndAdd !== rec) return;
  rec.picking = false;
  if (got.ok) {
    rec.root = got.path;
    render(token);
    await listAddDocuments(token);
    return;
  }
  if (got.reason === 'no-dialog') rec.pickUnavailable = got.message || 'There is no folder picker here — type the folder’s full path instead.';
  else if (got.reason !== 'cancelled') rec.pickError = withDetailOf('The folder picker failed: ' + (got.message || 'no answer'), got.message);
  render(token);
}

/** LIST THE DOCUMENTS the door points at — every .md/.txt (`all=1`). */
async function listAddDocuments(token) {
  const rec = addPanelFor();
  if (!rec || rec.scanning || rec.busy) return;
  if (listBlockedReason(rec)) { render(token); return; }
  rec.scanning = true; rec.scanError = null; rec.error = null; rec.refused = [];
  render(token);
  let data = null;
  let status = 0;
  try {
    const res = await fetch(listUrl(rec));
    status = res.status;
    try { data = await res.json(); } catch { data = null; }
  } catch (err) {
    data = { ok: false, error: plainError(err) };
  }
  if (!isCurrentMount(token) || state.fndAdd !== rec) return;
  rec.scanning = false;
  if (!data || data.ok !== true) {
    const code = data && typeof data.reason === 'string' ? data.reason : null;
    rec.scanCode = code;
    rec.scanError = (rec.door === 'github' ? remoteRefusalText(code, rec) : null)
      || (code === 'repo-unreachable' || code === 'repo_unreachable'
        ? 'That folder is not on this computer, or it cannot be read.' : null)
      || failText(data, status, 'The files could not be listed.');
    rec.candidates = null;
  } else {
    const before = rec.picks || {};
    rec.candidates = Array.isArray(data.candidates) ? data.candidates : [];
    rec.truncated = data.truncated === true;
    rec.listedRoot = typeof data.root === 'string' ? data.root : null;
    // A RE-LIST KEEPS THE TICKS that still name a listed file (v3.69.0): the
    // Keep in sync / Copy once radio re-lists, because "already added" and
    // "lands as" are different answers for a copy and a mirror (§4.3), and a
    // press of the radio must not throw the owner's choices away.
    rec.picks = {};
    for (const c of rec.candidates) if (c && before[c.path] === true) rec.picks[c.path] = true;
    // ── THE D2 DEFAULT (maintainer decision): Keep in sync inside a git
    // checkout, Copy once otherwise — until the owner presses the radio.
    // The scan says which (`inGitCheckout`); a change of mode re-lists once,
    // so the annotations are the ones for the mode that is showing.
    if (rec.door === 'local') {
      rec.inGitCheckout = data.inGitCheckout === true;
      const want = rec.inGitCheckout ? 'mirror' : 'copy';
      if (!rec.modeChosen && rec.mode !== want) {
        rec.mode = want;
        render(token);
        await listAddDocuments(token);
        return;
      }
    }
  }
  render(token);
}

/** COMMIT THE TICKS — add-local, init, refresh or source, as the facts decide. */
async function commitAdd(token) {
  const rec = addPanelFor();
  if (!rec || rec.busy) return;
  const facts = foundationsFacts(state.projectRead);
  if (commitBlockedReason(rec, facts)) return;
  const domain = state.activeDomain;
  const project = state.activeProject;
  const key = keyOf(domain, project);
  const req = buildAddCommit(rec, facts, domain, project);
  rec.busy = true; rec.error = null; rec.refused = [];
  render(token);
  let status = 0;
  let data = null;
  try {
    const res = await fetch(req.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body),
    });
    status = res.status;
    try { data = await res.json(); } catch { data = null; }
  } catch (err) {
    data = { ok: false, error: plainError(err) };
  }
  if (!isCurrentMount(token) || activeKey() !== key || state.fndAdd !== rec) return;
  const out = readCommitResponse(status, data, rec);
  rec.busy = false;
  rec.refused = out.refused;
  if (!out.ok) {
    // A REFUSAL IS PERSISTENT AND IN FLOW, never a toast (v3.16.1).
    rec.error = out.error;
  }
  const changed = out.added.length > 0 || out.refreshed.length > 0
    || (rec.mode === 'switch' && out.ok);
  if (changed && rec.door === 'local') {
    LAST_ADD_FOLDER.set(key, String(rec.listedRoot || rec.root || ''));
  }
  if (changed) {
    const t = outcomeToast(rec, out);
    showToast({ key: 'fnd-add-done', tone: 'success', title: t.title, lines: t.lines });
    // A clean add closes its panel; one with refusals keeps them on screen.
    if (!out.refused.length && out.ok) state.fndAdd = null;
    else { rec.candidates = null; rec.picks = {}; }
    forgetProject(domain, project);
    const read = await fetchState(domain, project, {}, token);
    if (!isCurrentMount(token) || activeKey() !== key) return;
    if (read.data) state.projectRead = read.data;
    state.fndForceOpen = true;
  }
  render(token);
}

/** THE FOUR TEMPLATES — the curator arm's skeletons, as a quiet third answer. */
async function seedTemplates(token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project) return;
  if (state.fndTpl && state.fndTpl.busy) return;
  const key = keyOf(domain, project);
  const facts = foundationsFacts(state.projectRead);
  state.fndTpl = { domain, project, busy: true, error: null };
  render(token);
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project)
      + '/foundations/init', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(facts.present ? { ownership: 'curator', rechooseEmpty: true } : { ownership: 'curator' }),
    });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok || !body || !body.ok) error = failText(body, res.status, 'The templates could not be written.');
  } catch (err) { error = plainError(err); }
  if (!isCurrentMount(token) || activeKey() !== key) return;
  state.fndTpl = error ? { domain, project, busy: false, error } : null;
  if (!error) {
    showToast({ key: 'fnd-templates', tone: 'success', title: 'Four templates added',
      lines: ['Fill them yourself, or copy the drafting request for an agent.'] });
    forgetProject(domain, project);
    const read = await fetchState(domain, project, {}, token);
    if (!isCurrentMount(token) || activeKey() !== key) return;
    if (read.data) state.projectRead = read.data;
    state.fndForceOpen = true;
  }
  render(token);
}

/**
 * WIRE THE DOORS AND THE OPEN PANEL (v3.68.0). A tick PATCHES the count, the
 * budget line and the primary in place — it never re-renders, which is what
 * kept a reader scrolled down a long list in place (v3.61.1's finding).
 */
function bindAddDoors(root, token) {
  const byId = (id) => (root.getElementById ? root.getElementById(id) : null);
  root.querySelectorAll('[data-fnd-door]').forEach((btn) => {
    btn.addEventListener('click', () => openAddDoor(btn.getAttribute('data-fnd-door'), token));
  });
  // A DOOR THAT CANNOT WORK answers with its reason, on every press.
  root.querySelectorAll('[data-fnd-door-why]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const why = btn.getAttribute('data-fnd-door-why') || '';
      const label = btn.textContent || '';
      showToast({ key: 'fnd-door-why', tone: 'neutral', title: label + ' is not available for this project',
        lines: why ? [why] : [] });
    });
  });
  const tpl = byId('mem-fnd-templates');
  if (tpl) tpl.addEventListener('click', () => seedTemplates(token).catch((err) => reportAsyncMountFailure(token, err)));

  const rec = addPanelFor();
  if (!rec) return;
  const facts = foundationsFacts(state.projectRead);
  const patch = () => {
    const blocked = Array.isArray(rec.candidates) ? commitBlockedReason(rec, facts) : listBlockedReason(rec);
    const go = byId('fadd-go');
    if (go) { go.disabled = rec.busy || !!blocked; go.textContent = commitWord(rec, facts); }
    const list = byId('fadd-list');
    if (list && !Array.isArray(rec.candidates)) list.disabled = rec.busy || rec.scanning || !!listBlockedReason(rec);
    else if (list) list.disabled = rec.busy || rec.scanning || !!listBlockedReason(rec);
    const why = byId('fadd-why');
    if (why) {
      const span = why.querySelector ? why.querySelector('span') : null;
      if (span) span.textContent = blocked || '';
      why.hidden = !blocked;
    }
    const count = byId('fadd-count');
    if (count && Array.isArray(rec.candidates)) count.textContent = countLine(rec, facts);
    const budget = byId('fadd-budget');
    if (budget) {
      const w = budgetWarning(rec, facts);
      const span = budget.querySelector ? budget.querySelector('span') : null;
      if (span) span.textContent = w;
      budget.hidden = !w;
    }
    const all = byId('fadd-all');
    if (all && Array.isArray(rec.candidates)) {
      const done = alreadyAdded(rec, facts);
      const sel = rec.candidates.filter((c) => c && !c.tooLarge && !done.has(c.path));
      all.checked = sel.length > 0 && sel.every((c) => rec.picks[c.path] === true);
    }
  };
  const text = (id, field) => {
    const el = byId(id);
    if (el) el.addEventListener('input', () => { rec[field] = el.value; patch(); });
    if (el) el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !listBlockedReason(rec)) listAddDocuments(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  };
  text('fadd-root', 'root');
  text('fadd-remote', 'remote');
  text('fadd-ref', 'ref');
  text('fadd-path', 'path');
  // ── KEEP IN SYNC / COPY ONCE (v3.69.0, §4.2) ──────────────────────────
  // A press is the OWNER's choice, and from then on a listing never moves it
  // (the D2 default applies only until then). A listed folder is listed
  // again, because "already added" and "lands as" differ between a copy and
  // a mirror; the ticks survive the re-list.
  root.querySelectorAll('[data-fadd-mode]').forEach((r) => {
    r.addEventListener('change', () => {
      const m = r.getAttribute('data-fadd-mode') === 'mirror' ? 'mirror' : 'copy';
      rec.modeChosen = true;
      if (rec.mode === m) return;
      rec.mode = m;
      if (Array.isArray(rec.candidates) && !listBlockedReason(rec)) {
        listAddDocuments(token).catch((err) => reportAsyncMountFailure(token, err));
      } else {
        render(token);
      }
    });
  });
  const pick = byId('fadd-pick');
  if (pick) pick.addEventListener('click', () => pickAddFolder(token).catch((err) => reportAsyncMountFailure(token, err)));
  const list = byId('fadd-list');
  if (list) list.addEventListener('click', () => listAddDocuments(token).catch((err) => reportAsyncMountFailure(token, err)));
  root.querySelectorAll('[data-fadd-pick]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const p = cb.getAttribute('data-fadd-pick');
      if (cb.checked) rec.picks[p] = true; else delete rec.picks[p];
      patch();
    });
  });
  const all = byId('fadd-all');
  if (all) {
    all.addEventListener('change', () => {
      const done = alreadyAdded(rec, facts);
      for (const c of rec.candidates || []) {
        if (!c || c.tooLarge || done.has(c.path)) continue;
        if (all.checked) rec.picks[c.path] = true; else delete rec.picks[c.path];
      }
      root.querySelectorAll('[data-fadd-pick]').forEach((cb) => {
        cb.checked = rec.picks[cb.getAttribute('data-fadd-pick')] === true;
      });
      patch();
    });
  }
  const cands = byId('fadd-cands');
  if (cands) {
    if (Number.isFinite(rec.listScroll) && rec.listScroll > 0) cands.scrollTop = rec.listScroll;
    cands.addEventListener('scroll', () => { rec.listScroll = cands.scrollTop; }, { passive: true });
  }
  const go = byId('fadd-go');
  if (go) go.addEventListener('click', () => commitAdd(token).catch((err) => reportAsyncMountFailure(token, err)));
  const cancel = byId('fadd-cancel');
  if (cancel) {
    cancel.addEventListener('click', () => {
      if (rec.busy) return;
      state.fndAdd = null;
      render(token);
    });
  }
}

/**
 * OPEN ONE DOCUMENT FOR EDITING — the RAW bytes, never the defanged read.
 *
 * `?raw=1` is the whole correctness argument of this function. The ordinary
 * read defangs protocol-shaped text (a URL, a `<tool_use>` tag, a role
 * marker) because these bytes arrive over sync from other machines and, in a
 * shared mirror, from other people. The write path is verbatim. Load the
 * DEFANGED text into an editor and the first save writes it back: the document
 * is corrupted by the act of opening it, silently, in a way nothing else on
 * this screen would reveal. So the editor asks for the file and the round trip
 * is byte-exact — scripts/test-next-foundations-editor.js pins it by sha256.
 *
 * The reader keeps the default: it renders markdown INTO the page, which is
 * where the escaping duty belongs.
 *
 * A BUSY FIRST PAINT, not an empty one. The editor opens with `loading: true`
 * in the frame the press happened in (v3.27.0's finding: a press acknowledged
 * a round trip later reads as a press that did nothing), and the draft lands
 * in it.
 */
async function loadFoundationDraft(slug, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project || !slug) return;
  const key = keyOf(domain, project);
  // THE FORCE IS A TRANSIENT (v3.64.1). It opens the fold for this press and
  // NEVER reaches `curator-memory-folds-v1` — see `fndForceOpen` in freshState
  // for the defect that made this the rule.
  state.fndForceOpen = true;
  state.fndEdit = {
    domain, project, slug: String(slug), isNew: false, loading: true,
    loaded: '', text: '', title: '', role: 'other',
    busy: false, error: null, preview: false,
    confirmDiscard: false, confirmShrink: false, confirmDelete: false,
    deleting: false, importError: null,
  };
  render(token);

  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/foundations/' + encodeURIComponent(slug) + '?raw=1');
    const got = await res.json();
    if (!res.ok || !got.ok) error = failText(got, res.status, 'That document could not be read.');
    else data = got;
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token)) return;
  // The reply belongs to the document it was asked for. A second Edit press
  // on another row while this was in flight must win.
  if (!state.fndEdit || keyOf(state.fndEdit.domain, state.fndEdit.project) !== key
      || state.fndEdit.slug !== String(slug)) return;

  if (error || !data) {
    state.fndEdit.loading = false;
    state.fndEdit.error = error || 'That document could not be read.';
    render(token);
    return;
  }
  const text = typeof data.text === 'string' ? data.text : '';
  state.fndEdit.loading = false;
  state.fndEdit.loaded = text;
  state.fndEdit.text = text;
  state.fndEdit.title = typeof data.title === 'string' ? data.title : String(slug);
  state.fndEdit.role = FOUNDATION_ROLES.includes(data.role) ? data.role : 'other';
  render(token);
  // re-audit 2 item 7: the editor opens under the documents table, often
  // below the fold. Bring it into view and put the caret in its text, the
  // thing Edit was pressed for (focus was left on the Edit button).
  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const ta = document.getElementById('mem-fnd-text');
    if (ta && typeof ta.focus === 'function') {
      const box = typeof ta.closest === 'function' ? (ta.closest('.mem-fnd-editor') || ta) : ta;
      if (typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
      try { ta.focus({ preventScroll: true }); } catch { ta.focus(); }
    }
  }
}

/**
 * WRITE ONE CURATOR-OWNED DOCUMENT. The PUT, and nothing else.
 *
 * FIVE PROPERTIES, each of which had to be deliberate — the same five
 * `saveBrief` above records, because this is the same kind of write:
 *
 *   · STAMPED with (domain, project, slug). A reply that lands after the
 *     owner has moved on is DROPPED, so a slow save cannot report success
 *     over a document nobody is looking at.
 *   · ONE AT A TIME. `busy` disables the field and every button; a second
 *     press is a second whole-document write and the last to arrive wins,
 *     which is not what pressing twice means.
 *   · REPLACE, NOT MERGE, and the copy says so under the button.
 *   · A FAILURE KEEPS THE DRAFT. `state.fndEdit` is not cleared on error —
 *     the text stays in the box with the reason above it, because it is the
 *     only copy.
 *   · THE HUMAN'S STAMP. The route sets `authoredBy: {kind: 'human'}`; this
 *     sends only the text, the title and the role, so there is no field here
 *     through which an agent line could be forged.
 */
async function saveFoundation(token) {
  const e = state.fndEdit;
  if (!e || e.busy || e.loading) return;
  const stats = fndStats(e.text || '');
  if (stats.over) return;
  const slug = String(e.slug || '').trim();
  if (e.isNew && fndSlugError(slug, null)) return;
  const key = keyOf(e.domain, e.project) + '/' + slug;
  e.busy = true;
  e.error = null;
  e.confirmShrink = false;
  render(token);

  let ok = false;
  let error = null;
  let data = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(e.domain) + '/' +
      encodeURIComponent(e.project) + '/foundations/' + encodeURIComponent(slug), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: e.text || '', title: e.title || '', role: e.role || 'other' }),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    ok = res.ok && !!(data && data.ok);
    if (!ok) error = failText(data, res.status, 'The document could not be saved.');
  } catch (err) {
    error = plainError(err);
  }

  if (!isCurrentMount(token)) return;
  if (!state.fndEdit
      || keyOf(state.fndEdit.domain, state.fndEdit.project) + '/' + String(state.fndEdit.slug || '').trim() !== key) return;

  state.fndEdit.busy = false;
  if (!ok) {
    state.fndEdit.error = error;
    render(token);
    return;
  }
  const domain = state.fndEdit.domain;
  const project = state.fndEdit.project;
  // THE CACHE GOES FIRST, unconditionally — including when the owner has
  // already moved on, which is the branch that does NOT re-read. This is the
  // one moment this view knows its own copy is wrong before any server says
  // so, and a stale entry would paint the pre-save document the next time they
  // came back.
  forgetProject(domain, project);
  state.fndEdit = null;
  if (activeKey() === keyOf(domain, project)) {
    await reloadActive(token);
    refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
  } else {
    render(token);
  }
}

/**
 * REMOVE ONE CURATOR-OWNED DOCUMENT.
 *
 * The slug is sent as its own confirmation (`{confirm: slug}`) and the route
 * refuses without it, so a client that skipped the strip deletes nothing —
 * the same discipline the project delete has carried since v3.48.0, and for
 * the same reason: a confirmation that lives only in a view is a confirmation
 * every other client skips.
 *
 * WHAT IT COSTS, stated on the strip rather than here: your agents stop
 * reading that document. There is no in-app undo; with Personal Sync
 * configured a git client recovers it, and without it nothing does.
 */
/**
 * REMOVE ONE DOCUMENT FROM THE TABLE — the row control's request (v3.61.1).
 *
 * The SAME route the editor's delete uses, with the same typed confirmation:
 * `DELETE …/foundations/:slug` with `{confirm: slug}`. Since v3.61.1 that
 * route accepts both ownerships, because removing a mirrored entry is the
 * decision to stop mirroring it rather than an edit to a file whose author is
 * the folder (the argument is at `requireManifest` in routes/memory.js, and
 * `refreshCore` builds its work list from the manifest, so the entry stays
 * gone).
 *
 * ── THE TWO PRECONDITIONS, CHECKED AGAIN AFTER THE AWAIT ────────────────
 * The mount token, and that `state.fndStop` still names the SAME document —
 * the request takes a round trip during which a project switch or a second
 * press can land, and applying this answer to another project's table is the
 * class of defect `activeBrowse`/`activeProjects` exist to stop one view up.
 */
async function stopMirroringFoundation(token) {
  const st = state.fndStop;
  if (!st || st.busy) return;
  const { domain, project, slug } = st;
  st.busy = true;
  st.error = null;
  render(token);

  let ok = false;
  let error = null;
  let data = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/foundations/' + encodeURIComponent(slug), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: slug }),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    ok = res.ok && !!(data && data.ok);
    if (!ok) error = failText(data, res.status, 'Mirroring could not be stopped.');
  } catch (err) {
    error = plainError(err);
  }

  if (!isCurrentMount(token)) return;
  if (!state.fndStop || state.fndStop.domain !== domain
      || state.fndStop.project !== project || state.fndStop.slug !== slug) return;

  if (!ok) {
    // THE STRIP STAYS OPEN WITH THE REASON IN IT. A refusal that closed the
    // question would leave the row exactly as it was with nothing said.
    state.fndStop.busy = false;
    state.fndStop.error = error;
    render(token);
    return;
  }
  state.fndStop = null;
  // ── THE CONFIRMATION IS A TOAST (v3.69.0) ─────────────────────────────
  // An outcome of the owner's own press, so it goes away on its own; what it
  // says is the route's own account (§5.4) — the source was not touched, and
  // whether the source went with its last document — never a guess.
  showToast({ key: 'fnd-deleted', tone: 'success', ...fndDeletedToast(slug, data) });
  // The table is re-read rather than patched: the manifest's totals, the
  // summary's clauses and every remaining row's freshness are the store's.
  forgetProject(domain, project);
  if (activeKey() === keyOf(domain, project)) {
    await reloadActive(token);
    refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
  } else {
    render(token);
  }
}

/**
 * THE TOAST AFTER A DELETE, from the route's answer (§5.4): `sourceKept`,
 * `source: {label, path}`, `groupRemoved`. Pure, so a suite drives it.
 */
function fndDeletedToast(slug, data) {
  const d = data && typeof data === 'object' ? data : {};
  const src = d.source && typeof d.source === 'object' ? d.source : null;
  const label = src && typeof src.label === 'string' && src.label ? src.label : null;
  const lines = [];
  if (d.sourceKept === true) {
    lines.push('The original' + (label ? ' in ' + label : '') + ' is not touched.');
  }
  if (d.groupRemoved === true) {
    lines.push((label || 'Its source') + ' is no longer a source of this project.');
  }
  return { title: 'Deleted ' + slug, lines };
}

async function deleteFoundation(token) {
  const e = state.fndEdit;
  if (!e || e.busy || e.deleting || e.isNew) return;
  const slug = String(e.slug || '');
  const key = keyOf(e.domain, e.project) + '/' + slug;
  e.deleting = true;
  e.error = null;
  render(token);

  let ok = false;
  let error = null;
  let data = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(e.domain) + '/' +
      encodeURIComponent(e.project) + '/foundations/' + encodeURIComponent(slug), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: slug }),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    ok = res.ok && !!(data && data.ok);
    if (!ok) error = failText(data, res.status, 'The document could not be deleted.');
  } catch (err) {
    error = plainError(err);
  }

  if (!isCurrentMount(token)) return;
  if (!state.fndEdit
      || keyOf(state.fndEdit.domain, state.fndEdit.project) + '/' + String(state.fndEdit.slug || '') !== key) return;

  state.fndEdit.deleting = false;
  if (!ok) {
    state.fndEdit.confirmDelete = false;
    state.fndEdit.error = error;
    render(token);
    return;
  }
  const domain = state.fndEdit.domain;
  const project = state.fndEdit.project;
  // v3.69.0: the same confirmation the row's delete gives, from the same
  // route answer.
  showToast({ key: 'fnd-deleted', tone: 'success', ...fndDeletedToast(slug, data) });
  forgetProject(domain, project);
  state.fndEdit = null;
  if (activeKey() === keyOf(domain, project)) {
    await reloadActive(token);
    refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
  } else {
    render(token);
  }
}

/**
 * EVERY TIER-0 LISTENER, BOUND FROM ONE PLACE.
 *
 * ── WHY THIS FUNCTION CARRIES THE WHOLE TIER AND wire() DOES NOT ────────
 * `wire()` is LIFTED by brace-matching and EXECUTED against a hand-written set
 * of stubs in scripts/test-agent-instructions.js, so any module-level helper
 * NAMED inside it that the stub set does not carry is a ReferenceError there —
 * a CRASH rather than a failing assertion, which is the v3.11.0 shape this
 * file warns about four times. That suite is not this package's to change.
 *
 * `bindFoundationRows` is already in its stub set and is already the tier's
 * binder, so everything v3.61.0 adds is bound HERE and `wire()` grows no new
 * identifier at all. The trade is that this function is longer than a binder
 * usually is; the alternative was a crash in somebody else's suite.
 *
 * One listener per control, re-attached after every paint: the whole pane is
 * replaced each time, so there is nothing to accumulate on and a per-element
 * handler keeps the data it needs on its own element.
 */
function bindFoundationRows(root, token) {
  // THE WHOLE ROW IS THE PRESS (v3.72.2) — the same defect and the same fix as
  // `bindWorkStreamRows`, whose header carries the reasoning: `.fnd-row`
  // hovers and shifts like one control, but only the title button listened.
  // This row holds OTHER controls (the start listbox, Edit, the trash, the
  // "why?" word), and a press on any of them stays that control's.
  root.querySelectorAll('.fnd-open[data-fnd-slug]').forEach((btn) => {
    const press = () => {
      openFoundation(btn.dataset.fndSlug, token)
        .catch((err) => reportAsyncMountFailure(token, err));
    };
    const row = typeof btn.closest === 'function' ? btn.closest('tr') : null;
    if (!row || typeof row.addEventListener !== 'function') {
      btn.addEventListener('click', press);
      return;
    }
    row.addEventListener('click', (e) => {
      const t = e && e.target;
      const hit = t && typeof t.closest === 'function'
        // `[role]` covers the listbox's options and any other ARIA control;
        // nothing plain in these rows carries a role.
        ? t.closest('a, button, input, select, textarea, label, summary, [role]')
        : null;
      if (hit && hit !== btn && (typeof row.contains !== 'function' || row.contains(hit))) return;
      if (hit !== btn && typeof getSelection === 'function') {
        const sel = getSelection();
        if (sel && !sel.isCollapsed && String(sel).trim()) return;
      }
      press();
    });
  });

  // ── "WHY?" — ANSWERED AS A TOAST, ON THE PRESS (v3.67.2) ───────────────
  // A row's "source not here" / "GitHub · not checked" word, and the two
  // folder controls a missing folder withholds, each answer with the reason.
  // The reason used to stand permanently under the table; the state itself
  // stays on screen (the row word, the disabled controls), and the sentence
  // arrives when the owner asks — and again every time they ask.
  // v3.69.0: the reason is THIS ROW's group's, not the project's.
  root.querySelectorAll('[data-fnd-why]').forEach((el) => {
    el.addEventListener('click', () => {
      const slug = el.getAttribute('data-fnd-why') || '';
      const why = foundationsUncheckedWhy(foundationsFacts(state.projectRead), slug);
      showToast({ key: 'fnd-unchecked-why', tone: 'neutral', title: why.title, lines: why.lines });
    });
  });

  // ── THE SOURCES STRIP (v3.69.0, §4.4) ──────────────────────────────────
  // One Refresh per source group — the request names that group — and
  // "Refresh all", which names none. "Read from GitHub instead" opens the
  // GitHub panel on that group's recorded repository (v3.65.1's switch, now
  // per group), where the token it reads with is chosen before anything moves.
  root.querySelectorAll('[data-fnd-refresh]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.getAttribute('data-fnd-refresh');
      if (!g) return;
      refreshFoundations(token, g).catch((err) => reportAsyncMountFailure(token, err));
    });
  });
  const refreshAll = root.getElementById ? root.getElementById('mem-fnd-refresh-all') : null;
  if (refreshAll) {
    refreshAll.addEventListener('click', () => {
      refreshFoundations(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  }
  root.querySelectorAll('[data-fnd-read-gh]').forEach((btn) => {
    btn.addEventListener('click', () => openAddDoor('github', token, btn.getAttribute('data-fnd-read-gh')));
  });

  // The start-state cells (v3.67.0, three states where the read-first toggle
  // was two) are mounted by `bindSessionAndPlan`, which owns every control
  // this release added: one binder for one release's controls, so the
  // lifted binders above do not grow a collaborator each.

  // ── THE TWO DOORS AND THEIR PANEL (v3.68.0) ────────────────────────────
  // Replaces the ownership chooser, "Add from folder" and "Mirror from
  // GitHub instead" — see shared/foundations-add.js.
  bindAddDoors(root, token);

  // ── "Create a project in Domains" (§8(e)) ──────────────────────────────
  // A POINTER, not a second create path. `navigate` is the shell's single
  // navigation chokepoint and this is an ordinary use of it.
  const toDomains = root.getElementById ? root.getElementById('mem-fnd-to-domains') : null;
  if (toDomains) toDomains.addEventListener('click', () => { navigate('domains'); });

  // ── "Copy the drafting request" (P2-8) ─────────────────────────────────
  // The text is composed by shared/agent-instructions.js from THIS project's
  // real unfilled slugs, so an owner with three skeletons does not paste a
  // sentence asking for four. The outcome — success or a clipboard refusal
  // that prints the text to be selected by hand — goes through the same
  // `state.copied` record the header's own copy control uses, with a `kind`
  // that says which control it belongs to.
  const askBtn2 = root.getElementById ? root.getElementById('mem-fnd-ask') : null;
  if (askBtn2) {
    askBtn2.addEventListener('click', () => {
      copyDraftingAsk(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  }

  // ── THE ROW EDIT CONTROLS ──────────────────────────────────────────────
  root.querySelectorAll('[data-fnd-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset ? btn.dataset.fndEdit : btn.getAttribute('data-fnd-edit');
      if (!slug) return;
      loadFoundationDraft(slug, token).catch((err) => reportAsyncMountFailure(token, err));
    });
  });

  // ── THE ROW DELETE CONTROLS (v3.61.1; every row since v3.69.0) ─────────
  // A press only ASKS: it records which row and re-renders, which paints the
  // confirm strip under the table with that document named. Nothing is
  // requested until the strip's own primary is pressed, and the request
  // carries the slug as its own confirmation so a client that skipped the
  // strip still removes nothing.
  // v3.69.0: the TRASH ICON on every row (§5.1), replacing v3.61.1's
  // labelled "Remove" on mirrored rows — the same strip, now for every kind.
  root.querySelectorAll('[data-fnd-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.getAttribute('data-fnd-delete');
      if (!slug) return;
      state.fndStop = {
        domain: state.activeDomain, project: state.activeProject, slug,
        busy: false, error: null,
      };
      // THE FORCE IS A TRANSIENT (v3.64.1) — see `fndForceOpen` in freshState.
      state.fndForceOpen = true;
      render(token);
      // re-audit 2 item 7: the confirm sits under the table; it is scrolled
      // into view and focus goes to its safe answer, Keep it.
      const no = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('mem-fnd-stop-no') : null;
      if (no && typeof no.focus === 'function') {
        const bar = typeof no.closest === 'function' ? (no.closest('.mem-fnd-delete-bar') || no) : no;
        if (typeof bar.scrollIntoView === 'function') bar.scrollIntoView({ block: 'nearest' });
        try { no.focus({ preventScroll: true }); } catch { no.focus(); }
      }
    });
  });
  const stopNo = root.getElementById ? root.getElementById('mem-fnd-stop-no') : null;
  if (stopNo) {
    stopNo.addEventListener('click', () => {
      if (state.fndStop && state.fndStop.busy) return;
      state.fndStop = null;
      render(token);
    });
  }
  const stopGo = root.getElementById ? root.getElementById('mem-fnd-stop-go') : null;
  if (stopGo) {
    stopGo.addEventListener('click', () => {
      stopMirroringFoundation(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  }

  // ── "Add document" ─────────────────────────────────────────────────────
  // An EMPTY editor, opened in the frame of the press with no request at all:
  // there is nothing to read. The fold is forced open through the same field a
  // real toggle writes, because opening an editor inside a collapsed section
  // is a press that visibly does nothing (v3.58.0's finding on the brief).
  const addBtn = root.getElementById ? root.getElementById('mem-fnd-add') : null;
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      // THE FORCE IS A TRANSIENT (v3.64.1) — see `fndForceOpen` in freshState.
      state.fndForceOpen = true;
      state.fndEdit = {
        domain: state.activeDomain, project: state.activeProject,
        slug: '', isNew: true, loading: false,
        loaded: '', text: '', title: '', role: 'other',
        busy: false, error: null, preview: false,
        confirmDiscard: false, confirmShrink: false, confirmDelete: false,
        deleting: false, importError: null,
      };
      render(token);
    });
  }

  const e = state.fndEdit;
  if (!e) return;

  // ── THE THREE FIELDS: straight into state, no repaint ──────────────────
  // A render would rebuild the input and take the caret and the selection with
  // it — the rule the brief editor and views/domains.js's lifecycle form both
  // follow. The ONLY things on screen these change are the counter, the wall
  // and Save's disabled state, and each is set on the LIVE node with the SAME
  // predicate the renderer uses.
  const slugEl = root.getElementById ? root.getElementById('mem-fnd-slug') : null;
  if (slugEl) {
    slugEl.addEventListener('input', () => {
      if (!state.fndEdit) return;
      state.fndEdit.slug = slugEl.value;
      render(token);
    });
  }
  const titleEl = root.getElementById ? root.getElementById('mem-fnd-title') : null;
  if (titleEl) {
    titleEl.addEventListener('input', () => {
      if (state.fndEdit) state.fndEdit.title = titleEl.value;
    });
  }
  const textEl = root.getElementById ? root.getElementById('mem-fnd-text') : null;
  if (textEl) {
    textEl.addEventListener('input', () => {
      if (!state.fndEdit) return;
      state.fndEdit.text = textEl.value;
      const stats = fndStats(textEl.value);
      const box = root.getElementById ? root.getElementById('mem-fnd-stats') : null;
      if (box) {
        const set = (k, t) => {
          const el = box.querySelector('[data-fnd-stat="' + k + '"]');
          if (el && el.textContent !== t) el.textContent = t;
        };
        set('dirty', textEl.value !== (state.fndEdit.loaded || '') ? 'modified' : 'unchanged');
        set('words', stats.words + ' word' + (stats.words === 1 ? '' : 's'));
        set('bytes', stats.bytes + ' of ' + MAX_FOUNDATION_BYTES + ' bytes');
        if (box.classList) box.classList.toggle('mem-brief-stats-over', stats.over);
      }
      const over = root.getElementById ? root.getElementById('mem-fnd-over') : null;
      if (over) over.hidden = !stats.over;
      const save = root.getElementById ? root.getElementById('mem-fnd-save') : null;
      if (save) save.disabled = stats.over;
    });

    // THE KEYBOARD CONTRACT, ON THE FIELD ITSELF. ⌘S and ⌘↵ both save, for
    // the two kinds of writer the brief editor's own block names, and Escape
    // asks `briefDismissDecision` — the SAME function, parametrised over the
    // record rather than copied, because a draft is a draft whichever tier it
    // belongs to and two answers to "may I close this?" is how a draft gets
    // destroyed by the safer-looking control.
    textEl.addEventListener('keydown', (ev) => {
      const mod = ev.metaKey || ev.ctrlKey;
      if (mod && (ev.key === 's' || ev.key === 'S' || ev.key === 'Enter')) {
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        const warn = fndShrinkWarn(state.fndEdit);
        if (warn && state.fndEdit && !state.fndEdit.confirmShrink) {
          state.fndEdit.confirmShrink = true;
          render(token);
          return;
        }
        saveFoundation(token).catch((err) => reportAsyncMountFailure(token, err));
        return;
      }
      if (ev.key === 'Escape') {
        const decision = briefDismissDecision(state.fndEdit);
        if (decision === 'blocked') return;
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        if (decision === 'confirm') {
          state.fndEdit.confirmDiscard = true;
          render(token);
          return;
        }
        state.fndEdit = null;
        render(token);
      }
    });
  }

  root.querySelectorAll('[data-fnd-edit-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = btn.dataset ? btn.dataset.fndEditRole : btn.getAttribute('data-fnd-edit-role');
      if (!role || !state.fndEdit || !FOUNDATION_ROLES.includes(role)) return;
      state.fndEdit.role = role;
      render(token);
    });
  });

  // THE BUTTON OPENS THE HIDDEN INPUT (P1-7). One line, and it is the whole
  // reason the input may be `hidden` — out of the tab order — rather than
  // merely invisible and still focusable.
  const fileBtn = root.getElementById ? root.getElementById('mem-fnd-file-btn') : null;

  // ── A FILE FROM DISK (D18) ─────────────────────────────────────────────
  // Read in the browser, dropped into the FIELD, and saved by the ordinary
  // PUT. The wall is checked on `file.size` before the read, so a 40 MB file
  // is refused with both numbers and never read into memory — that decision
  // lives in shared/foundations-init.js's `readPickedFile`, which returns the
  // refusal as data rather than throwing.
  const fileEl = root.getElementById ? root.getElementById('mem-fnd-file') : null;
  if (fileBtn && fileEl) {
    fileBtn.addEventListener('click', () => {
      if (typeof fileEl.click === 'function') fileEl.click();
    });
  }
  if (fileEl) {
    fileEl.addEventListener('change', () => {
      const files = fileEl.files ? Array.prototype.slice.call(fileEl.files) : [];
      if (!files.length) return;
      readPickedFile(files[0]).then((got) => {
        if (!isCurrentMount(token) || !state.fndEdit || !state.fndEdit.isNew) return;
        // A KIND REFUSAL IS A WHOLE SENTENCE (contract §10): a PDF was never a
        // candidate document, and "notes.pdf is a PDF — not read." is a worse
        // answer than the sentence that names the two ways forward. A SIZE
        // refusal keeps the fragment shape, because that file WAS the right
        // kind and one fact about it disqualified it.
        if (got.refusal) {
          state.fndEdit.importError = got.refusal;
          render(token);
          return;
        }
        if (got.error) {
          state.fndEdit.importError = (got.name || 'That file') + ' ' + got.error + '.';
          render(token);
          return;
        }
        state.fndEdit.importError = null;
        state.fndEdit.text = got.text;
        // THE DRAFT IS DIRTY THE MOMENT A FILE LANDS, and `loaded` stays
        // empty: this is a NEW document, so there is nothing it was loaded
        // from, and the Escape decision must ask rather than close silently.
        if (!String(state.fndEdit.slug || '').trim() && got.slug) state.fndEdit.slug = got.slug;
        if (!String(state.fndEdit.title || '').trim()) state.fndEdit.title = got.title;
        if (state.fndEdit.role === 'other' && got.role) state.fndEdit.role = got.role;
        render(token);
      }).catch((err) => reportAsyncMountFailure(token, err));
    });
  }

  const on = (id, fn) => {
    const el = root.getElementById ? root.getElementById(id) : null;
    if (el) el.addEventListener('click', fn);
  };

  on('mem-fnd-preview', () => {
    if (!state.fndEdit) return;
    state.fndEdit.preview = !state.fndEdit.preview;
    render(token);
  });
  on('mem-fnd-save', () => {
    const warn = fndShrinkWarn(state.fndEdit);
    if (warn && state.fndEdit && !state.fndEdit.confirmShrink) {
      state.fndEdit.confirmShrink = true;
      render(token);
      return;
    }
    saveFoundation(token).catch((err) => reportAsyncMountFailure(token, err));
  });
  on('mem-fnd-shrink-go', () => {
    saveFoundation(token).catch((err) => reportAsyncMountFailure(token, err));
  });
  on('mem-fnd-shrink-no', () => {
    if (state.fndEdit) state.fndEdit.confirmShrink = false;
    render(token);
  });
  // Cancel goes through the SAME decision as Escape. Two ways out of one
  // editor that answer differently about an unsaved draft is how a draft gets
  // destroyed by the safer-looking control.
  on('mem-fnd-cancel', () => {
    const decision = briefDismissDecision(state.fndEdit);
    if (decision === 'blocked') return;
    if (decision === 'confirm') {
      state.fndEdit.confirmDiscard = true;
      render(token);
      return;
    }
    state.fndEdit = null;
    render(token);
  });
  on('mem-fnd-discard', () => { state.fndEdit = null; render(token); });
  on('mem-fnd-keep', () => {
    if (state.fndEdit) state.fndEdit.confirmDiscard = false;
    render(token);
  });
  on('mem-fnd-delete', () => {
    if (state.fndEdit) state.fndEdit.confirmDelete = true;
    render(token);
  });
  on('mem-fnd-delete-no', () => {
    if (state.fndEdit) state.fndEdit.confirmDelete = false;
    render(token);
  });
  on('mem-fnd-delete-go', () => {
    deleteFoundation(token).catch((err) => reportAsyncMountFailure(token, err));
  });
}


// ═════════════════════════════════════════════════════════════════════════
// v3.67.0 — THE RIGHT CONTEXT, NOT ALL OF IT
// ═════════════════════════════════════════════════════════════════════════
//
// The maintainer's governing principle, which every string below answers to:
// an agent starting work needs its instructions (the standing brief), where
// things stand (the latest handoff) and a little foundational knowledge (the
// documents marked read first). Everything else is one request away. The
// magic is just enough.
//
// Three things on this page carry it:
//   · ① Documents — each document's START STATE (read first · on request ·
//     not at start), in the cell the read-first toggle used to hold, and the
//     "Suggest a reading plan" helper, which PROPOSES and never applies;
//   · ④ Session start — the ONE number the owner sets (the reading budget,
//     five presets, no slider) and a live monitor of what an agent is handed;
//   · the SESSION START overview tile — the same total, as a reading.
//
// ── WHAT THIS VIEW WRITES, AND WHAT IT NEVER DOES ─────────────────────────
// Two new writes, both curator METADATA ABOUT the project, never its state:
//   PATCH …/foundations/:slug {atStart}   → the manifest, and nothing else
//   PATCH …/reading/budget {readingBudgetBytes} → project.json, and nothing else
// The helper's two calls are READS (an estimate and a proposal); the preview
// is a read too. No handoff, no journal, no document byte is reachable from
// any of them, which is the tier boundary this file's header states.

/** A document's start state, from the ROW — the store's alphabet. `readFirst`
 *  wins a contradiction, the store's own rule. */
function fndStartOf(d) {
  if (!d) return 'on-request';
  if (d.atStart === 'read-first' || d.atStart === 'on-request' || d.atStart === 'not-at-start') {
    return d.atStart;
  }
  if (d.readFirst === true) return 'read-first';
  if (d.hidden === true) return 'not-at-start';
  return 'on-request';
}

/** The helper's state, for the project on screen only. */
function planFor() {
  const p = state.plan;
  return p && p.domain === state.activeDomain && p.project === state.activeProject ? p : null;
}

/** Bytes as step ④ and the helper quote them — kit v1: shared/format.js's
 *  fmtSize (one decimal under 10 KB, whole from 10; a whole-KB budget reads
 *  "64 KB"). Zero keeps its old "0 KB" (a budget of nothing). */
function ssSize(bytes) {
  const b = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  return b === 0 ? '0 KB' : fmtSize(b);
}


/** ≈ tokens, through the meter kit's ONE formatter, so a figure in the
 *  monitor and the same figure on the bar cannot be written two ways. */
function tok(tokens) {
  return Number.isFinite(tokens) && tokens > 0 ? '≈' + formatTokens(tokens) : '0';
}

/**
 * THE OLD PER-BROWSER WINDOW, READ ONCE (v3.67.0 → v3.70.0).
 *
 * Returns the tokens the old key held, or null. Wrapped: a private window
 * THROWS on access rather than returning null. `migrateLegacyWindow` is the
 * only caller, and it removes the key after — nothing else reads it.
 */
function readContextWindow() {
  try {
    const v = localStorage.getItem(CONTEXT_WINDOW_KEY);
    return Object.hasOwn(CONTEXT_WINDOWS, v || '') ? CONTEXT_WINDOWS[v] : null;
  } catch {
    return null;
  }
}

/** The window the meter is drawn against, in tokens: this computer's setting,
 *  else the one the measurement was taken with, else 200K. */
function contextWindowNow() {
  const s = state.ctxSettings;
  if (s && Number.isInteger(s.contextWindowTokens) && s.contextWindowTokens > 0) {
    return s.contextWindowTokens;
  }
  const ss = sessionStartFor();
  const w = ss && ss.data && ss.data.window;
  return w && Number.isInteger(w.tokens) && w.tokens > 0 ? w.tokens : 200000;
}

/**
 * v3.72.1 (truth audit F4): IS THE WINDOW THE DEFAULT? True when nobody chose
 * one on this computer — then the 200K the meter is drawn against is the
 * default, and every place that names it says so, as the menu-bar widget
 * does ("context window not set; 200k is the default"). Positive evidence
 * only: the per-computer settings' `contextWindowSet`, else the measurement's
 * own `window.set`; a build that sends neither is not called a default.
 */
function contextWindowIsDefault() {
  const s = state.ctxSettings;
  // The per-computer settings, once read, are the only authority — the same
  // precedence `contextWindowNow` gives them for the figure itself.
  if (s) return s.contextWindowSet === false;
  const ss = sessionStartFor();
  const w = ss && ss.data && ss.data.window;
  return !!(w && w.set === false);
}

/** The owner's harness estimate in tokens, or null when Not set. */
function harnessNow() {
  const s = state.ctxSettings;
  if (s) {
    return Number.isInteger(s.harnessEstimateTokens) && s.harnessEstimateTokens >= 0
      ? s.harnessEstimateTokens : null;
  }
  const ss = sessionStartFor();
  const h = ss && ss.data && ss.data.harness;
  return h && Number.isInteger(h.tokens) && h.tokens >= 0 ? h.tokens : null;
}

/** "200K", "1M" — a window's name. */
function windowWord(tokens) {
  // ONE style for a window on every surface (e2e m6: "200K" beside "200k").
  return formatTokens(tokens);
}

/** A share of the window, "4.4%" ("<0.1%" for a sliver, never "0.0%"). */
function ssPct(tokens, windowTokens) {
  const t = Number.isFinite(tokens) && tokens > 0 ? tokens : 0;
  const pct = windowTokens > 0 ? (t / windowTokens) * 100 : 0;
  if (pct > 0 && pct < 0.1) return '<0.1%';
  return (Math.round(pct * 10) / 10).toFixed(1) + '%';
}

/** "3 MCP replies". */
function repliesWord(n) {
  const r = Number.isInteger(n) && n > 0 ? n : 1;
  return r + ' MCP repl' + (r === 1 ? 'y' : 'ies');
}

/** Step ④'s measurement, for the project on screen only. */
function sessionStartFor() {
  const ss = state.sessionStart;
  return ss && ss.domain === state.activeDomain && ss.project === state.activeProject ? ss : null;
}

/** A preset's name: "Standard ≈16.4k", "Index only".
 *
 *  ONE CONVERSION, ONE FORMATTER (v3.76.0, truth audit F11). The number was
 *  the store's token figure in thousands of 1,024 ("Extra large 128k") while
 *  the meter beside it drew the same 524,288-byte budget as bytes ÷ 4 in
 *  thousands of 1,000 ("≈131k") — one budget, two numbers on one screen. It
 *  now goes through `tok`, the meter's own formatter, so the picker, the
 *  meter and every "N tokens" line say the same figure the same way. */
function presetLabel(p) {
  if (!p) return 'Custom';
  const w = READING_BUDGET_WORDS[p.id];
  const name = w ? w.label : String(p.id);
  return Number.isInteger(p.tokens) && p.tokens > 0 ? name + ' ' + tok(p.tokens) : name;
}

/** The route's seven presets, validated. [] before the measurement lands. */
function presetsOf(data) {
  return (data && Array.isArray(data.presets) ? data.presets : [])
    .filter((p) => p && typeof p.id === 'string' && Number.isInteger(p.bytes) && p.bytes >= 0);
}

/** "3 documents · ≈7.7k" — a count and its tokens, for a tier line. */
function ssDocs(tier) {
  const n = tier && Number.isInteger(tier.count) ? tier.count : 0;
  return n.toLocaleString('en-US') + ' document' + (n === 1 ? '' : 's') + ' · '
    + tok(((tier && tier.bytes) || 0) / 4);
}

/**
 * "WHAT AN AGENT RECEIVES" — the meter's TEXT TWIN (design §2): ONE monitor, a
 * line per layer, TOKENS FIRST with the bytes as the hint, each depth bar
 * against a NAMED denominator (rule 6), and never a bar in a summary.
 *
 * The denominators, each the one the layer is actually bounded by: the 32 KB
 * brief budget, the 48 KB handoff budget (the store trims a save there), the
 * reading budget for read-first text, and the chosen context window for the
 * session start — drawn as a SHARE (`max`), never danger-toned, because a
 * window is not a budget the owner set. The read-first line turns danger only
 * when the set is over the budget, and then ④'s unfolded sentence says so.
 *
 * The harness is its own line, "your estimate, not measured", and is never
 * summed into the session start above it.
 */
function sessionReceivesMonitor(data, facts, compact = false) {
  const t = data.tiers && typeof data.tiers === 'object' ? data.tiers : {};
  const b = data.budget && typeof data.budget === 'object' ? data.budget : {};
  const planned = data.planned === true;
  const winTokens = contextWindowNow();
  // v3.72.1 (F4): "200K (default)" wherever the window is named, when it is.
  const W = windowWord(winTokens);
  const WIN = W + '-token window' + (contextWindowIsDefault() ? ' (default)' : '');
  const lines = [];
  const tier = (x) => (x && typeof x === 'object' ? x : {});
  const brief = tier(t.brief);
  lines.push(brief.present === true
    ? { key: 'brief', value: tok(brief.bytes / 4),
      sub: ssSize(brief.bytes) + ' · of the ' + tok(brief.capBytes / 4) + ' brief budget',
      depth: { amount: brief.bytes, budget: brief.capBytes,
        label: ssSize(brief.bytes) + ' of the ' + ssSize(brief.capBytes) + ' brief budget' } }
    : { key: 'brief', value: 'none yet', sub: 'write it on the What they read tab' });
  const handoff = tier(t.handoff);
  lines.push(handoff.present === true
    ? { key: 'latest handoff', value: tok(handoff.bytes / 4),
      sub: ssSize(handoff.bytes) + ' · of the ' + tok(handoff.capBytes / 4) + ' handoff budget',
      depth: { amount: handoff.bytes, budget: handoff.capBytes,
        label: ssSize(handoff.bytes) + ' of the ' + ssSize(handoff.capBytes) + ' handoff budget' } }
    : { key: 'latest handoff', value: 'none yet', sub: 'an agent saves one' });
  const journal = tier(t.journal);
  const jl = Number.isInteger(journal.lines) ? journal.lines : 0;
  lines.push({ key: 'journal', value: tok((journal.bytes || 0) / 4),
    sub: jl + ' line' + (jl === 1 ? '' : 's') + ' · ' + ssSize(journal.bytes) });
  const index = tier(t.index);
  lines.push({ key: 'document list', value: tok((index.bytes || 0) / 4),
    sub: (Number.isInteger(index.listed) ? index.listed : 0) + ' listed · ' + ssSize(index.bytes) });
  const rf = tier(t.readFirst);
  const rfCount = Number.isInteger(rf.count) ? rf.count : 0;
  if (planned || rfCount > 0) {
    const over = rf.exceeded === true;
    lines.push({
      key: 'always read',
      value: tok((rf.bytes || 0) / 4),
      sub: (rfCount ? rfCount + ' document' + (rfCount === 1 ? '' : 's') + ' · ' + ssSize(rf.bytes) + ' · '
        : 'nothing is Always read · ')
        + (b.bytes === 0 ? 'the reading budget is Nothing read at the start'
          : 'of the ' + tok(b.bytes / 4) + (planned ? ' reading budget' : ' default')),
      tone: over ? 'danger' : undefined,
      depth: b.bytes > 0 ? {
        amount: over ? Math.max(facts.readFirstBytes, rf.bytes || 0) : (rf.bytes || 0),
        budget: b.bytes,
        label: tok((over ? facts.readFirstBytes : rf.bytes || 0) / 4) + ' of the ' + tok(b.bytes / 4)
          + '-token reading budget',
      } : undefined,
    });
  } else {
    lines.push({ key: 'always read', value: '0', sub: 'no reading budget set' });
  }
  const other = tier(t.otherText);
  if (Number.isInteger(other.count) && other.count > 0) {
    lines.push({
      key: 'other document text',
      value: tok(other.bytes / 4),
      sub: ssSize(other.bytes) + ' · of the ' + tok(b.bytes / 4) + ' default · sent because nothing is planned',
      depth: { amount: other.bytes, budget: b.bytes,
        label: tok(other.bytes / 4) + ' of the ' + tok(b.bytes / 4) + '-token default' },
    });
  }
  const framing = tier(t.framing);
  lines.push({ key: 'framing', value: tok((framing.bytes || 0) / 4),
    sub: 'labels the data as data · ' + ssSize(framing.bytes) });
  const mcp = data.bytes && Number.isInteger(data.bytes.mcp) ? data.bytes.mcp : 0;
  const mcpTokens = data.tokens && Number.isInteger(data.tokens.mcp) ? data.tokens.mcp : Math.round(mcp / 4);
  const replies = data.delivery && Number.isInteger(data.delivery.replies) ? data.delivery.replies : 1;
  lines.push({
    key: 'at the start',
    value: tok(mcpTokens) + ' · ' + ssPct(mcpTokens, winTokens),
    sub: ssSize(mcp) + ' · measured · ' + repliesWord(replies),
    depth: { amount: mcpTokens, max: winTokens,
      label: tok(mcpTokens) + ' tokens of a ' + WIN },
  });
  const harness = harnessNow();
  lines.push(harness === null
    // HARNESS-NEUTRAL (v3.74.0): an agent tool's instruction file is
    // CLAUDE.md in Claude Code and AGENTS.md in most others; naming only
    // Claude's told every other tool's user the line was not about them.
    ? { key: 'your harness’s share', value: 'not set',
      // v4.2.0 fix: this monitor is also the simple view's "in full" reader,
      // where there is no picker above — it says how to get one.
      sub: 'its own prompt, tools and files, such as CLAUDE.md or AGENTS.md · ' + (isPro() ? 'pick an estimate above' : 'turn on Pro to add an estimate') }
    : { key: 'your harness’s share', value: tok(harness) + ' · ' + ssPct(harness, winTokens),
      sub: 'its own prompt, tools and files, such as CLAUDE.md or AGENTS.md · your estimate' });
  lines.push({ key: 'free at start',
    value: tok(Math.max(0, winTokens - mcpTokens - (harness || 0))),
    sub: 'of a ' + WIN + (harness === null ? ', before your harness’s share' : '') });
  const omitted = tier(t.omitted);
  if (Number.isInteger(omitted.count) && omitted.count > 0) {
    lines.push({ key: 'left out, by name', value: ssDocs(omitted), sub: 'fetched by name when needed' });
  }
  const onRequest = tier(t.onRequest);
  if (Number.isInteger(onRequest.count) && onRequest.count > 0) {
    lines.push({ key: 'When needed', value: ssDocs(onRequest), sub: 'listed; outside the window until opened' });
  }
  const hidden = tier(t.hidden);
  if (Number.isInteger(hidden.count) && hidden.count > 0) {
    lines.push({ key: 'Hidden', value: ssDocs(hidden), sub: 'kept, not listed at the start' });
  }
  const pages = tier(t.domainPages);
  const doms = Array.isArray(pages.domains) ? pages.domains.filter((x) => typeof x === 'string') : [];
  lines.push({ key: 'domain pages', value: (doms.length ? doms.join(', ') + ' · ' : '') + '0',
    sub: 'searched when needed, never at start' });
  // ── IF APPLIED — the pending proposal, measured by the store (a read) ──
  const pv = previewFor();
  if (pv && pv.data && pv.data.bytes && Number.isInteger(pv.data.bytes.mcp)) {
    const pb = pv.data.budget && Number.isInteger(pv.data.budget.bytes) ? pv.data.budget.bytes : null;
    const pt = pv.data.tokens && Number.isInteger(pv.data.tokens.mcp) ? pv.data.tokens.mcp
      : Math.round(pv.data.bytes.mcp / 4);
    lines.push({
      key: 'if applied',
      value: tok(pt) + ' · ' + ssPct(pt, winTokens),
      sub: pv.withBudget && pb !== null
        ? presetName(pb) + ' reading budget, with the suggestion'
        : 'with the suggestion applied',
      depth: { amount: pt, max: winTokens,
        label: tok(pt) + ' tokens of a ' + WIN + ', if the suggestion is applied' },
    });
  } else {
    // v3.70.1: the planner's draft, measured by the same preview READ.
    const pp = plannerPreviewFor();
    const pd = pp && pp.data;
    if (pd && pd.bytes && Number.isInteger(pd.bytes.mcp)) {
      const pt = pd.tokens && Number.isInteger(pd.tokens.mcp) ? pd.tokens.mcp : Math.round(pd.bytes.mcp / 4);
      const pr = pd.delivery && Number.isInteger(pd.delivery.replies) ? pd.delivery.replies : 1;
      lines.push({
        key: 'if applied',
        value: tok(pt) + ' · ' + ssPct(pt, winTokens),
        sub: pp.changes + ' change' + (pp.changes === 1 ? '' : 's') + ' from Foundations at start · ' + repliesWord(pr),
        depth: { amount: pt, max: winTokens,
          label: tok(pt) + ' tokens of a ' + WIN + ', if the planned changes are applied' },
      });
    }
  }
  const notes = Array.isArray(data.notes) ? data.notes.filter((n) => typeof n === 'string' && n) : [];
  // ── v4.2: THE COMPACT FORM (Pro off; DESIGN-context-redesign §5) ─────────
  // Four lines, from the SAME lines built above — never a second arithmetic:
  // the brief, the handoff, read first, and the session start with what is
  // free (and, when a suggestion is pending, its "if applied" figure, an
  // outcome, in the same line). Tokens only: the bytes stay in the full form.
  // The monitor's note (a cut or trimmed layer) is kept as it is.
  if (compact) {
    const by = (k) => lines.find((l) => l.key === k) || null;
    const lean = (sub) => String(sub || '').replace(/^\s*[\d.,]+\s*(?:bytes?|KB|MB|GB)\s*·\s*/, '')
      .replace(/\s*·\s*[\d.,]+\s*(?:bytes?|KB|MB|GB)(?=\s*·|\s*$)/g, '');
    const start = by('at the start');
    const free = by('free at start');
    const ifa = by('if applied');
    const shown = [by('brief'), by('latest handoff'), by('always read')].filter(Boolean)
      .map((l) => ({ ...l, sub: lean(l.sub) }));
    if (start) {
      shown.push({ ...start, sub: [ifa ? 'if applied: ' + ifa.value + ' (' + ifa.sub + ')' : null,
        // v4.2.0 fix (audit minor 3): the full form's qualifier, kept — with
        // the harness's share unset, the free figure is an upper bound.
        'of a ' + WIN, free ? free.value + ' free' + (harness === null ? ' before your harness’s share' : '') : null].filter(Boolean).join(' · ') });
    }
    return renderMonitor({
      id: 'mem-ss-monitor-compact',
      label: 'What an agent receives when it starts, in short',
      lines: shown,
      note: notes.join(' '),
      // v4.2.0 fix: each key near its value, in both modes.
      width: 'readable',
    });
  }
  return renderMonitor({
    id: 'mem-ss-monitor',
    label: 'What an agent receives when it starts',
    lines,
    note: notes.join(' '),
    width: 'readable',
  });
}

/**
 * "HOW AN AGENT REACHES THIS" — the per-transport figures: one MCP reply (or
 * several), the session-start hook, Chat. Moved out of renderSessionStart in
 * v4.2, UNCHANGED, because the compact step 4 shows it in the reader ("What an
 * agent receives, in full") and Pro shows it in its fold: one builder, two
 * places.
 */
function sessionReachMonitor(data) {
  const mcp = data.bytes && Number.isInteger(data.bytes.mcp) ? data.bytes.mcp : 0;
  const mcpTokens = data.tokens && Number.isInteger(data.tokens.mcp) ? data.tokens.mcp : Math.round(mcp / 4);
  const hook = data.bytes && Number.isInteger(data.bytes.hook) ? data.bytes.hook : 0;
  const hookTokens = data.tokens && Number.isInteger(data.tokens.hook) ? data.tokens.hook : Math.round(hook / 4);
  const replies = data.delivery && Number.isInteger(data.delivery.replies) ? data.delivery.replies : 1;
  const pageTokens = data.delivery && Number.isInteger(data.delivery.pageTokens) && data.delivery.pageTokens > 0
    ? data.delivery.pageTokens : null;
  const chatCeiling = data.chat && Number.isInteger(data.chat.ceilingChars) ? data.chat.ceilingChars : null;
  const chatChars = chatCeiling !== null && Number.isInteger(data.chat.effectiveChars) && data.chat.effectiveChars >= 0
    ? data.chat.effectiveChars : null;
  const chatWord = chatChars === null ? ''
    : chatChars === 0 ? 'no document text (Nothing read at the start)'
      : '≤ ' + chatChars.toLocaleString('en-US') + ' characters';
  return renderMonitor({
    id: 'mem-ss-reach',
    label: 'How an agent reaches this context',
    width: 'readable',
    lines: [
      // v3.72.1 (truth audit F7): the per-reply cap is the route's
      // `delivery.pageTokens` — the figure the meter's own delivery line
      // prints — never a typed "≈20k" that disagreed with it ("≈20.5k").
      { key: 'MCP get_project_context', value: tok(mcpTokens),
        sub: repliesWord(replies)
          + (pageTokens !== null ? ' of at most ' + tok(pageTokens) + ' tokens' : '')
          + ' · the owner’s budget' },
      { key: 'start hook', value: tok(hookTokens),
        sub: 'Markdown, one piece · the owner’s budget' },
      // …and Chat's figure is the store's min(this budget, Chat's
      // ceiling), so Lean reads 32,768 and Index only reads none.
      chatChars !== null
        ? { key: 'Ask', value: chatWord,
          sub: 'the smaller of this budget and ' + chatCeiling.toLocaleString('en-US') + ' characters' }
        : { key: 'Ask', value: 'not measured', sub: 'the smaller of this budget and Ask’s ceiling' },
    ],
  });
}

/** A preset's name for a byte figure ("Standard 16k"), or "Custom ≈Nk". */
function presetName(bytes) {
  const ss = sessionStartFor();
  const p = presetsOf(ss && ss.data).find((x) => x.bytes === bytes);
  // Before the measurement lands there is no ladder to name it from, so the
  // figure is said as what it is rather than guessed at as "Custom".
  return p ? presetLabel(p) : tok((Number.isFinite(bytes) ? bytes : 0) / 4) + ' tokens';
}

/** The `if applied` measurement, for the proposal on screen only. */
function previewFor() {
  const pv = state.sessionPreview;
  const p = planFor();
  return pv && p && p.result && pv.domain === state.activeDomain && pv.project === state.activeProject
    && pv.key === planPreviewKey(p) ? pv : null;
}

/** The preview request's body, for the ticked proposal — or null when there
 *  is nothing to measure. */
function planPreviewBody(p) {
  if (!p || !p.result) return null;
  const plan = {};
  for (const x of (Array.isArray(p.result.proposals) ? p.result.proposals : [])) {
    if (x && x.differs === true && p.ticks && p.ticks[x.slug]) plan[x.slug] = x.proposed;
  }
  const withBudget = p.result.setBudgetSuggested === true && p.budgetTick === true
    && Number.isInteger(p.result.budgetBytes);
  if (!withBudget && !Object.keys(plan).length) return null;
  return withBudget ? { budgetBytes: p.result.budgetBytes, plan } : { plan };
}

function planPreviewKey(p) {
  const body = planPreviewBody(p);
  return body ? JSON.stringify(body) : null;
}


// ═════════════════════════════════════════════════════════════════════════
// STEP 5 — SETUP (v3.77.0; rebuilt v3.78.0)
// ═════════════════════════════════════════════════════════════════════════

function setupFor() {
  const s = state.setup;
  if (s && s.domain === state.activeDomain && s.project === state.activeProject) return s;
  // Release 6.1: a RETURN to Projects paints the last reading this page had
  // for this project (the needs-you band, the grid and the rows all draw from
  // it), marked `kept` so it is checked again at once — the same
  // stale-while-revalidate the capture and the index already do.
  const k = state.activeDomain && state.activeProject ? setupKept.get(keyOf(state.activeDomain, state.activeProject)) : null;
  if (!k) return null;
  state.setup = { domain: state.activeDomain, project: state.activeProject, data: k, error: null, loading: false, kept: true };
  return state.setup;
}
/** The last good setup reading per project, kept across visits (module scope). */
const setupKept = new Map();
/** When each kept reading was taken (ISO), for the day rule (gate final #1). */
const setupKeptAt = new Map();
/** Projects whose kept reading on this computer was asked for (once per session). */
const setupKeptAsked = new Set();

/**
 * Gate final #1 (Home vs Projects): the sidebar reads each listed project's
 * KEPT reading on this computer (GET …/last — a read, never the check),
 * exactly as Home does, so a project checked in an earlier session carries
 * the same ◆ on both. Asked once per project per session; one repaint after.
 */
function seedKeptReadings(token) {
  if (typeof fetch !== 'function') return;
  const want = (state.projects || []).filter((p) => p && p.domain && p.project && !setupKept.has(keyOf(p.domain, p.project)) && !setupKeptAsked.has(keyOf(p.domain, p.project)));
  if (!want.length) return;
  want.forEach((p) => setupKeptAsked.add(keyOf(p.domain, p.project)));
  Promise.all(want.map((p) => fetch('/api/setup/projects/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project) + '/last')
    .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((last) => {
      const key = keyOf(p.domain, p.project);
      if (!last || !last.ok || !last.reading || setupKept.has(key)) return false;
      setupKept.set(key, last.reading);
      setupKeptAt.set(key, typeof last.keptAt === 'string' ? last.keptAt : null);
      return true;
    }))).then((got) => {
    if (got.some(Boolean) && isCurrentMount(token)) renderSidebar(token);
  }).catch(() => {});
}


/** Ask once per project open (and on "Re-check", with `force`). */
function maybeLoadSetup(token, force = false, pressed = false) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  // P7-12 / S1: the check needs only the pair, so it starts ON SELECTION, in
  // parallel with the project read (it used to wait for that read: two
  // round trips in series before the header line, the picks and the counts).
  if (!domain || !project) return;
  const cur = setupFor();
  if (cur && !force && !cur.kept) return;
  const key = keyOf(domain, project);
  if (setupInFlight === key && !force) return;
  loadSetup(domain, project, token, pressed).catch((err) => reportAsyncMountFailure(token, err));
}

/**
 * v3.78.0 (contract §7): coming back to the window re-reads the check when the
 * reading on screen is more than ten seconds old — a fix made in Finder or a
 * terminal shows without a press. Called from the view's one wake handler.
 */
function refreshSetupOnWake(token) {
  const s = setupFor();
  if (!s || !s.data || s.loading) return;
  if (!setupCheckIsStale(s.data)) return;
  maybeLoadSetup(token, true);
}

async function loadSetup(domain, project, token, pressed = false) {
  const key = keyOf(domain, project);
  const seq = ++setupSeq;
  setupInFlight = key;
  const prev = setupFor();
  // Audit M2 / G4 (principle 10, cached first): a check over a reading we
  // already have shows NO "Checking…" unless it takes longer than ~400 ms;
  // the marker's place is reserved, so it never shifts the line.
  state.setup = { domain, project, data: prev ? prev.data : null, error: null, loading: true, since: Date.now(), keptAt: prev && prev.keptAt ? prev.keptAt : undefined };
  setTimeout(() => {
    const s0 = state.setup;
    if (seq === setupSeq && s0 && s0.loading && s0.domain === domain && s0.project === project && isCurrentMount(token)) patchSetup(token, false);
  }, PRJ_QUIET_CHECK_MS + 20);
  if (prev) patchSetup(token, pressed);
  // P7-12 / S3: no reading in this session yet — draw the LAST-KNOWN one
  // kept on this computer at once (marked "checking…"), while the check runs.
  if (!prev) {
    fetch('/api/setup/projects/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project) + '/last')
      .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((last) => {
        if (!last || !last.ok || !last.reading || seq !== setupSeq || !isCurrentMount(token)) return;
        const s = state.setup;
        if (!s || s.domain !== domain || s.project !== project || s.data || !s.loading) return;
        state.setup = { ...s, data: last.reading, kept: true, keptAt: last.keptAt };
        patchSetup(token, false);
      });
  }
  let next;
  try {
    const res = await fetch('/api/setup/projects/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project));
    const data = await res.json();
    next = res.ok && data && data.ok ? { data, error: null }
      : { data: null, error: failText(data, res.status, 'The setup check could not be read.') };
  } catch (err) {
    next = { data: null, error: plainError(err) };
  }
  if (seq !== setupSeq) return;          // a newer check owns the state now
  setupInFlight = null;
  if (!isCurrentMount(token)) return;
  if (state.activeDomain !== domain || state.activeProject !== project) return;
  // A failed RE-check keeps the last good reading, with the error beside it.
  state.setup = { domain, project, data: next.data || (prev && prev.data) || null, error: next.error, loading: false };
  if (next.data) { setupKept.set(key, next.data); setupKeptAt.set(key, new Date().toISOString()); }
  patchSetup(token, pressed);
}

/** Repaint step 5 and the SETUP tile in place — never the page. */
function patchSetup(token, pressed = false) {
  // PHASE 2 (Projects): the check feeds the header's sentence, the Agents
  // and Computers tabs and the tiles, so a new reading repaints the page.
  // What is being typed survives it (a focus re-check lands mid-word), and a
  // reader that is open follows the new reading without moving.
  //
  // A PAINT A PRESS ASKED FOR IS NEVER DEFERRED (re-audit 2 item 1, v4.3.0
  // final fix round). `pressed` is true on every path a press started — Use,
  // Choose…, a refusal under the field, Add, Check again, Back up now, and the
  // re-check each of them asks for — so its outcome shows AT ONCE, even with
  // the caret still in the field (a Safari or Firefox click on Use keeps it
  // there). Only a reading nobody pressed for (the first check, the wake
  // re-check) is a background paint that waits for the field or menu.
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  const rIn = document.getElementById('mem-setup-repo-input');
  if (rIn) state.setupRepoDraft = rIn.value;
  const cIn = document.getElementById('mem-setup-custom-input');
  if (cIn) state.setupCustomDraft = cIn.value;
  render(token, pressed ? undefined : 'idle');
  const s1 = setupFor();
  if (setupReader && isCurrentReader(setupReader.epoch) && s1 && s1.data) {
    if (setupReader.kind === 'file') openSetupFileReader(setupReader.key, token, true);
    else if (setupReader.kind === 'computer') openSetupComputerReader(setupReader.key, token);
    // The folder sheet follows the new reading in place (its notices may change).
    else if (setupReader.kind === 'open') refreshOpenSheet(setupReader.key, s1.data, token);
    else refreshSetupToolReader(setupReader.key, token);
  }
}

/**
 * THE FOLDER SHEET FOLLOWS A NEW READING WITHOUT DROPPING FOCUS (fix round,
 * audit M5): "Use the other one" sets that copy as the folder, and the
 * repaint removed the pressed button — focus fell to <body>. The control
 * pressed comes back when it is still drawn (same action, same path), else
 * the sheet's heading takes focus; the sheet keeps its scroll.
 */
function refreshOpenSheet(toolId, data, token) {
  const root = document.getElementById('reader-root');
  const body = root ? root.querySelector('.reader-body') : null;
  const scroll = body ? body.scrollTop : 0;
  const act = document.activeElement;
  const inside = !!(act && root && root.contains(act));
  const lost = !act || act === document.body;
  const key = inside && act.getAttribute ? [act.getAttribute('data-setup-act'), act.getAttribute('data-path')] : null;
  const c = openInAgentContent(data, toolId, { pro: isPro(), word: thisMachine() });
  if (!c) return;
  showSetupReader({ kind: 'open', key: toolId }, c, token);
  const root2 = document.getElementById('reader-root');
  if (!root2) return;
  const body2 = root2.querySelector('.reader-body');
  if (body2) body2.scrollTop = scroll;
  if (!inside && !lost) return;
  let back = null;
  if (key && key[0]) {
    back = [...root2.querySelectorAll('[data-setup-act="' + key[0].replace(/[^\w-]/g, '') + '"]')]
      .find((b) => (b.getAttribute('data-path') || null) === (key[1] || null)) || null;
  }
  if (!back) back = document.getElementById('mem-setup-open-h');
  if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch { back.focus(); } }
}

/**
 * A RE-CHECK WITH A HARNESS'S READER OPEN (v4.2.0 fix, audit minor 2) follows
 * the new reading WITHOUT moving the reader under the user: "What Setup
 * read" stays open or shut as they left it, the reader keeps its scroll, and
 * a focused control inside it keeps focus (never body).
 */
function refreshSetupToolReader(toolId, token) {
  const root = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('reader-root') : null;
  const body = root && typeof root.querySelector === 'function' ? root.querySelector('.reader-body') : null;
  const fold = root && typeof root.querySelector === 'function' ? root.querySelector('.mem-setup-evfold') : null;
  const wasOpen = fold ? fold.open : null;
  const scroll = body ? body.scrollTop : 0;
  const act = document.activeElement;
  const focusId = act && root && root.contains(act) && act.id ? act.id : null;
  const focusAct = act && root && root.contains(act) && !act.id && act.getAttribute ? act.getAttribute('data-setup-act') : null;
  openSetupToolReader(toolId, token);
  const root2 = document.getElementById('reader-root');
  if (!root2) return;
  const fold2 = root2.querySelector('.mem-setup-evfold');
  if (fold2 && wasOpen !== null) fold2.open = wasOpen;
  const body2 = root2.querySelector('.reader-body');
  if (body2) body2.scrollTop = scroll;
  const back = focusId ? document.getElementById(focusId)
    : focusAct ? root2.querySelector('[data-setup-act="' + focusAct.replace(/[^\w-]/g, '') + '"]') : null;
  if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch { back.focus(); } }
}

async function setupCopy(text, title, line) {
  // D10: the pressed control answers (the page's "Copied ✓" face); only a refusal is a toast.
  const ok = await writeClipboard(text);
  if (!ok) {
    if (typeof prjFlashApply === 'function') { prjFlash = null; prjFlashApply(true); }
    showToast({ key: 'setup-copy', tone: 'danger', title: 'Could not copy', lines: [text] });
  }
}

/**
 * A TOOL'S EVIDENCE, IN THE RIGHT-HAND READER (v3.78.0) — the standing rule:
 * a detail page opens in the reader, never inline. The payload is
 * views/setup-step.js `toolReaderContent`; its buttons are step 5's own
 * `data-setup-act` controls, bound here on the reader's live root.
 */
function openSetupToolReader(toolId, token, step = null, focusIn = false, back = null) {
  // Release 6.1: a harness opens in its DRAWER (shared/drawer.js): the v4.9.0
  // checklist, then "Every step, in full" (toolReaderContent, folded) — a
  // press that names a step opens that fold at it.
  if (step) state.prjDrawerSteps = true;
  const s = setupFor();
  if (!(s && s.data && (s.data.tools || []).some((x) => x && x.id === toolId))) return;
  showPrjDrawer({ kind: 'harness', key: toolId, back }, token);
  // "Continue setup" / "Show the fix" open the reader AT their step.
  if (step && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const el = document.getElementById('mem-setup-gstep-' + step);
    if (el && typeof el.scrollIntoView === 'function') { try { el.scrollIntoView({ block: 'start' }); } catch { /* old engines */ } }
  }
  // v4.2.0 fix (e2e DEF-6): a reader opened by "+ Add an agent harness" or
  // by a step door takes focus — the control that opened it is behind the
  // reader (or gone, the menu closed), and focus is never left on body.
  // The step it opened at, else the guide's heading (both tabindex -1).
  if ((focusIn || step) && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const target = (step && document.getElementById('mem-setup-gstep-' + step)) || document.getElementById('kit-drawer-title');
    if (target && typeof target.focus === 'function') { try { target.focus({ preventScroll: !!step }); } catch { target.focus(); } }
  }
}


/**
 * "OPEN THIS PROJECT IN ‹AGENT›" — the folder sheet, in the reader (Agents
 * setup, mockup (d)). Built from the reading on screen; its doors are the
 * setup listener's (copy, reveal, use the other copy, set the folder).
 */
function openInAgentReader(toolId, token) {
  const s = setupFor();
  const content = s && s.data ? openInAgentContent(s.data, toolId, { pro: isPro(), word: thisMachine() }) : null;
  if (!content) return;
  showSetupReader({ kind: 'open', key: toolId }, content, token);
  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const h = document.getElementById('mem-setup-open-h');
    if (h && typeof h.focus === 'function') h.focus();
  }
}

/** Open one step-5 page in the reader and bind its buttons (the shared tail). */
function showSetupReader(which, content, token) {
  // Release 6.1: a reader opened FROM a page drawer (Show the file, a
  // computer) replaces the drawer and the press that opened it; closing it
  // returns focus to the row the drawer belonged to (never body).
  // A way back to a control that is not on the page (the file reader names its
  // v4.9.0 card row, gone in 6.1) is no way back.
  if (content && content.returnFocusTo && typeof document !== 'undefined' && typeof document.getElementById === 'function'
    && !document.getElementById(content.returnFocusTo)) content = { ...content, returnFocusTo: undefined };
  let back = null;
  if (content && prjDrawerOpen && isCurrentReader(prjDrawerOpen.epoch)) {
    back = content.returnFocusTo || prjDrawerOpen.back || (prjDrawerOpen.kind === 'harness' ? 'mem-setup-tool-' + prjDrawerOpen.key
      : prjDrawerOpen.kind === 'instructions' ? 'prj-agents-instructions'
        : prjDrawerOpen.kind === 'budget' ? 'prj-kit-budget' : null);
    // m11 (audit 2026-12-01): a reader opened FROM a drawer (Show the file,
    // Open this project in…) replaces it; closing that reader brings the
    // drawer BACK, focus on the control that opened the reader — the user is
    // where they were, not dropped on the page.
    const drawer = { kind: prjDrawerOpen.kind, key: prjDrawerOpen.key, back: prjDrawerOpen.back || null };
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    const key = a && a.getAttribute ? (a.id ? '#' + a.id : a.getAttribute('data-setup-act') ? '[data-setup-act="' + a.getAttribute('data-setup-act') + '"]' : null) : null;
    content = { ...content, afterDismiss: () => {
      showPrjDrawer(drawer, token);
      const root = typeof document !== 'undefined' ? document.getElementById('reader-root') : null;
      let el = null;
      try { el = key && root ? root.querySelector(key) : null; } catch { el = null; }
      if (!el && root) el = root.querySelector('#kit-drawer-title');
      if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: true }); } catch { el.focus(); } }
      return !!el;
    } };
  } else if (content && setupReader && setupReader.kind === which.kind
    && setupReader.key === which.key && isCurrentReader(setupReader.epoch)) {
    // The same page repainted (the file's text arrived): it keeps its way back.
    back = content.returnFocusTo || setupReader.back;
    if (setupReader.after) content = { ...content, afterDismiss: setupReader.after };
  }
  if (back) content = { ...content, returnFocusTo: back };
  const epoch = openReader(content, token);
  setupReader = { ...which, epoch, back, after: content && typeof content.afterDismiss === 'function' ? content.afterDismiss : null };
  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const root = document.getElementById('reader-root');
    if (root) bindSetup(root, token);
  }
  return epoch;
}

/**
 * A REPOSITORY FILE, IN THE READER (v3.79.0, contract §C). Opens at once
 * with what the row knows ("Reading …"), then reads the file through the
 * file route — the folder is the server's own setting, only the NAME is
 * sent — and repaints if that page is still the one on screen. An older
 * server has no such route: the answer is an error, and the page keeps the
 * row's state, its doors and Reveal. The text is rendered by renderMarkdown
 * (escape-first); it is never written raw.
 */
async function openSetupFileReader(name, token, refetch = false) {
  const s = setupFor();
  if (!s || !s.data) return;
  const cached = setupReader && setupReader.kind === 'file' && setupReader.key === name ? setupReader.resp : undefined;
  const first = fileReaderContent(s.data, name, cached, { md: renderMarkdown });
  if (!first) return;
  const epoch = showSetupReader({ kind: 'file', key: name, resp: cached }, first, token);
  if (cached !== undefined && !refetch) return;
  const domain = s.domain;
  const project = s.project;
  let resp;
  try {
    const res = await fetch('/api/setup/projects/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project)
      + '/file?name=' + encodeURIComponent(name));
    const j = await res.json().catch(() => ({}));
    // Only a real answer is a file: an older app has no such route, and its
    // page fallback is not JSON — that is said, never read as an empty file.
    resp = res.ok && j && j.ok === true && typeof j.name === 'string' ? j
      : { error: res.ok && !(j && (j.message || j.error)) ? 'this version of the app does not show files here'
        : failText(j, res.status, 'That file could not be read.') };
  } catch (err) {
    resp = { error: plainError(err) };
  }
  if (!isCurrentMount(token) || !isCurrentReader(epoch)) return;
  const now = setupFor();
  if (!now || !now.data || now.domain !== domain || now.project !== project) return;
  const content = fileReaderContent(now.data, name, resp, { md: renderMarkdown });
  if (content) showSetupReader({ kind: 'file', key: name, resp }, content, token);
}

/** A COMPUTER, IN THE READER (v3.79.0, contract §C) — built from the reading on screen. */
function openSetupComputerReader(idx, token) {
  const s = setupFor();
  const content = s && s.data ? computerReaderContent(s.data, idx) : null;
  if (!content) return;
  showSetupReader({ kind: 'computer', key: idx }, content, token);
}

/**
 * Re-read the check now and, when it lands, open one tool's reader (v3.80.0):
 * right after "+ Add an agent app" the owner is shown that tool's setup guide
 * instead of being left to find the new row. Nothing opens if the project
 * changed meanwhile or the tool is not in the new reading.
 */
async function reloadSetupThenOpen(toolId, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project) return;
  await loadSetup(domain, project, token, true);
  if (!isCurrentMount(token) || !toolId) return;
  const s = setupFor();
  if (!s || !s.data || !(s.data.tools || []).some((t) => t && t.id === toolId)) return;
  openSetupToolReader(toolId, token, null, true);
}

/**
 * THIS COMPUTER'S LIST OF KNOWN TOOLS, written whole — "+ Add an agent app" adds
 * an id, Remove (v3.80.0) takes one out. The ONE `{ids}` call site.
 */
async function putSetupToolIds(ids, token) {
  let res = null;
  try {
    res = await fetch('/api/setup/tools', {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [...new Set(ids)].filter(Boolean) }),
    });
  } catch (err) { reportAsyncActionFailure(err); return false; }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    if (isCurrentMount(token)) showToast({ key: 'setup-tools', tone: 'danger', title: 'Could not change the list', lines: errorLines(failText(j, res.status, 'The list of agent harnesses was not changed.')) });
    return false;
  }
  return true;
}

/** C-3 "I use it": the harness joins this computer's added list (the same
 *  PUT as "+ Add"), so it counts as in use and its ◆ comes back. */
async function useSetupTool(id, token) {
  const s = setupFor();
  if (!id || !s || !s.data) return;
  const cur = Array.isArray(s.data.addedTools) ? s.data.addedTools : [];
  const done = await putSetupToolIds([...cur, id], token);
  if (!done || !isCurrentMount(token)) return;
  await reloadSetupThenOpen(null, token);
}

/** PUT one known tool onto this computer's list (the listbox's pick), then open its guide. */
async function addSetupTool(id, token) {
  const s = setupFor();
  const cur = s && s.data && Array.isArray(s.data.addedTools) ? s.data.addedTools : [];
  state.setupAdding = true;
  patchSetup(token, true);
  const done = await putSetupToolIds([...cur, id], token);
  state.setupAdding = false;
  if (!isCurrentMount(token)) return;
  await reloadSetupThenOpen(done ? id : null, token);
}

/**
 * REMOVE A TOOL FROM THIS COMPUTER'S LIST (v3.80.0). Offered only where the
 * payload says it would take the row away (`removableOf`). No confirm, on
 * purpose: it stops a check and deletes nothing, and "+ Add an agent app" brings it
 * back — the toast says both. Focus goes to "+ Add an agent app", since the row it
 * was on is gone.
 */
async function removeSetupTool(toolId, token) {
  const s = setupFor();
  const t = s && s.data && (s.data.tools || []).find((x) => x && x.id === toolId);
  if (!t) return;
  const ok = t.custom === true
    ? await saveCustomTool({ removeCustom: t.label || t.id }, token, { reload: false })
    : await putSetupToolIds((s.data.addedTools || []).filter((x) => x !== toolId), token);
  if (!ok || !isCurrentMount(token)) return;
  if (setupReader && setupReader.kind === 'tool' && setupReader.key === toolId && isCurrentReader(setupReader.epoch)) closeReader();
  showToast({ key: 'setup-tools', tone: 'success', title: 'Removed ' + (t.label || t.id) + ' from this computer’s list',
    lines: ['The Curator no longer checks it here. Nothing was uninstalled; “Connect an agent harness” brings it back.'] });
  await reloadSetupThenOpen(null, token);
  const add = typeof document !== 'undefined' ? document.getElementById('mem-setup-add') : null;
  if (add && typeof add.focus === 'function') { try { add.focus({ preventScroll: true }); } catch { add.focus(); } }
}

/**
 * A CUSTOM TOOL (v3.78.0, contract §5): add one by name, or remove one. The
 * name is checked here by the route's own rule first, so a refusal is said
 * under the field before anything is sent. Per computer, never synced.
 */
async function saveCustomTool(change, token, { reload = true } = {}) {
  let res = null;
  let j = {};
  try {
    res = await fetch('/api/setup/tools', {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(change),
    });
    j = await res.json().catch(() => ({}));
  } catch (err) { reportAsyncActionFailure(err); return false; }
  if (!isCurrentMount(token)) return false;
  if (!res.ok) {
    const why = failText(j, res.status, change.custom ? 'That agent harness was not added.' : 'That agent harness was not removed.');
    if (change.custom) { state.setupCustomError = why; patchSetup(token, true); }
    else showToast({ key: 'setup-custom', tone: 'danger', title: 'Could not remove it', lines: errorLines(why) });
    return false;
  }
  // v3.80.0: an ADDED tool opens its setup guide once the new reading lands
  // (the route answers `added.id`, the id a known name resolved to as well).
  if (reload) {
    const added = change.custom && j && j.added && typeof j.added.id === 'string' ? j.added.id : null;
    reloadSetupThenOpen(added, token).catch((err) => reportAsyncMountFailure(token, err));
  }
  return true;
}

/** The ONE write of a project's folder on this computer (the page's field and the drawer share it). */
async function putRepoFolder(domain, project, p) {
  const res = await fetch('/api/setup/projects/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project) + '/repo', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: p || null }),
  });
  const j = await res.json().catch(() => ({}));
  return { res, j };
}

/** Set (or clear) this computer's repository folder for the open project. */
async function saveSetupRepo(p, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  state.setupRepoDraft = p;
  try {
    const { res, j } = await putRepoFolder(domain, project, p);
    if (!isCurrentMount(token)) return;
    if (!res.ok) { state.setupRepoError = failText(j, res.status, 'The repository folder was not saved.'); patchSetup(token, true); return; }
    state.setupRepoError = null;
    state.setupEditRepo = false;
    state.setupRepoDraft = null;
    state.setupRepoForceOpen = false;
  } catch (err) { reportAsyncActionFailure(err); return; }
  maybeLoadSetup(token, true, true);
}

/** True when this project's folder is set (and there) in the reading on screen. */
function setupRepoSet() {
  const s = setupFor();
  const r = s && s.data && s.data.repo;
  return !!(r && typeof r.path === 'string' && r.path && r.exists !== false);
}

/**
 * "Set the folder…", from any tab: v4.17.0 (A8, "pages show, Setup does") —
 * Setup's folder flow for this project, through the ONE door (contract §3.8).
 * The page's own folder drawer is retired.
 */
function openRepoPrompt() {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project) return;
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  openSetupAt({ section: 'agents-brain', item: 'project:' + domain + '/' + project, flow: 'folder', args: { domain, project },
    ...(active && active.id ? { from: active.id } : {}) });
}

/** Every control step 5 draws (on the page, or in the reader), bound once per node. */
function bindSetup(root, token) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  // "+ Add an agent app" — the ONE cfg the markup was rendered from.
  const s0 = setupFor();
  if (s0 && s0.data && typeof document !== 'undefined' && document.getElementById('mem-setup-add')) {
    const cfg = setupToolPickerCfg(s0.data, state.setupAdding === true);
    cfg.onChange = (value) => {
      if (value === CUSTOM_TOOL_VALUE) {
        state.setupCustomOpen = true;
        state.setupCustomError = null;
        patchSetup(token, true);
        const input = document.getElementById('mem-setup-custom-input');
        if (input && typeof input.focus === 'function') input.focus();
        return;
      }
      // e2e M6: the add menu leads to the ONE connect flow, at that harness.
      connectInSetup(value, 'mem-setup-add');
    };
    mountListbox(cfg);
  }
  // Enter in either field presses its own button.
  for (const [id, act] of [['mem-setup-repo-input', 'save-repo'], ['mem-setup-custom-input', 'add-custom']]) {
    const input = root.querySelector('#' + id);
    if (!input || input.__setupBound) continue;
    input.__setupBound = true;
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const b = root.querySelector('[data-setup-act="' + act + '"]');
      if (b) b.click();
    });
  }
  // v4.2 (audit bug 3): A ROW OPENS FROM ANYWHERE ON IT, as the Handoffs rows
  // do (bindWorkStreamRows). The row names its own button; a press that lands
  // on another control inside the row (a fix, the trash, a link) is that
  // control's, never the row's.
  root.querySelectorAll('[data-setup-row]').forEach((row) => {
    if (row.__setupRowBound) return;
    row.__setupRowBound = true;
    row.addEventListener('click', (e) => {
      const t = e.target;
      if (t && typeof t.closest === 'function' && t.closest('button, a, input, select, textarea, summary, [role="option"]')) return;
      const btn = document.getElementById(row.dataset.setupRow || '');
      if (btn && row.contains(btn)) btn.click();
    });
  });
  root.querySelectorAll('[data-setup-act]').forEach((el) => {
    if (el.__setupBound) return;
    el.__setupBound = true;
    el.addEventListener('click', async () => {
      const act = el.dataset.setupAct;
      const domain = state.activeDomain;
      const project = state.activeProject;
      // A repository door pressed INSIDE the reader acts on the page's field:
      // the reader closes first, so what it opens is on screen.
      if ((act === 'choose-repo' || act === 'change-repo') && typeof document !== 'undefined'
        && document.getElementById('reader-root') && document.getElementById('reader-root').contains(el)) closeReader();
      if (act === 'check') { maybeLoadSetup(token, true, true); return; }
      if (act === 'tool-open') { openSetupToolReader(el.dataset.tool || '', token, el.dataset.step || null); return; }
      // "Show the file" with no folder set (audit M3: it was a dead press — a
      // new user's first state): it opens the set-the-folder prompt and says
      // why, instead of doing nothing.
      if (act === 'file-open' && !setupRepoSet()) {
        if (document.getElementById('reader-root') && document.getElementById('reader-root').contains(el)) closeReader();
        showToast({ key: 'setup-copy', tone: 'neutral', title: 'Set this project’s folder first', lines: ['Then The Curator can show ' + (el.dataset.name || 'the file') + ' and check it.'] });
        openRepoPrompt();
        return;
      }
      if (act === 'file-open') { await openSetupFileReader(el.dataset.name || '', token); return; }
      // Set it up for me, from the reader's connect step (audit minor 8).
      if (act === 'connect-tool') { connectInSetup(el.dataset.tool || '', el.id || undefined); return; }
      if (act === 'computer-open') { openSetupComputerReader(el.dataset.computer || '', token); return; }
      if (act === 'copy-block') { copyAgentInstructions(token); return; }
      // v4.6.0 (owner P-2): the reader's "What to do next" for a harness that
      // has not saved from this computer — a first task that ends in a save.
      // Fix round B (gate #2/#4): a composed fix message for the agent harness
      // (setup-check.js FIX.message, projects/model.js fixSpec) — the harness
      // makes the change; the app writes nothing (D6).
      if (act === 'copy-message') {
        await setupCopy(el.dataset.message || '', 'Message copied', 'Paste it into your agent harness in this project’s folder. It makes the change and saves it.');
        return;
      }
      // Fix round B (gate #4): the wrong-place fix, composed from the SAME
      // instructions Copy the instructions copies (P7-14).
      if (act === 'copy-fix-message') {
        const su = state.setup;
        const domainNeeded = !!(su && su.domain === state.activeDomain && su.project === state.activeProject && su.data && su.data.domainNeeded === true);
        const text = wrongPlaceMessage({ id: el.dataset.tool || '', label: el.dataset.label || '', scope: el.dataset.scope || '', file: el.dataset.file || '',
          current: el.dataset.current === '1', instructions: composeProjectSection({ domain: state.activeDomain, project: state.activeProject, domainNeeded }) });
        await setupCopy(text, 'Fix message copied', 'Paste it into ' + (el.dataset.label || 'the agent harness') + ' in this project’s folder.');
        return;
      }
      if (act === 'copy-first-task') {
        await setupCopy(el.dataset.prompt || '', 'First message copied', 'Paste it into the agent in this project’s folder. It turns Ready after its first save.');
        return;
      }
      // Agents setup: the exact folder to open, and the check prompt.
      if (act === 'copy-path') {
        await setupCopy(el.dataset.path || '', 'Folder copied', 'Open this folder in your agent — not a folder above it, and not another copy.');
        return;
      }
      if (act === 'copy-check-prompt') {
        await setupCopy(el.dataset.prompt || '', 'Check copied', 'Paste it as the first message: it should print this folder and this project’s line.');
        return;
      }
      if (act === 'open-in-agent') { openInAgentReader(el.dataset.tool || '', token); return; }
      if (act === 'copy-marker') {
        await setupCopy(domain + '/' + project, 'Marker line copied',
          'Save it in a file named .curator-project at the root of the repository, then commit it.');
        return;
      }
      if (act === 'copy-command') {
        // v3.79.0 (contract §A): the toast names the folder to run it in.
        const where = el.dataset.cwd || '';
        await setupCopy(el.dataset.cmd || '', where ? 'Copied — run it in Terminal in ' + where + '.' : 'Copied — run it in Terminal in the project’s folder.',
          el.dataset.cmd || '');
        return;
      }
      if (act === 'copy-snippet') {
        const s = setupFor();
        const t = s && s.data && (s.data.tools || []).find((x) => x && x.id === el.dataset.tool);
        const snip = t && t.mcpSnippet && typeof t.mcpSnippet.text === 'string' ? t.mcpSnippet.text : '';
        if (snip) await setupCopy(snip, 'Copied — paste it into ' + t.label + '’s MCP settings', 'Then Check again here.');
        else showToast(NO_SETUP_TEXT_TOAST);
        return;
      }
      if (act === 'reveal') {
        try {
          const res = await fetch('/api/setup/reveal', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ path: el.dataset.path || '' }),
          });
          if (!res.ok) {
            const j = await res.json().catch(() => ({}));
            showToast({ key: 'setup-reveal', tone: 'danger', title: 'Could not reveal it', lines: errorLines(failText(j, res.status, 'The file could not be shown.')) });
          }
        } catch (err) { reportAsyncActionFailure(err); }
        return;
      }
      // audit M3: a to-fix notice's skill download (the steps carry it as a link).
      if (act === 'download') {
        const href = el.dataset.href || '';
        if (/^\/api\/setup\/skills\/[a-z0-9-]+\.zip$/.test(href) && typeof document !== 'undefined') {
          const a = document.createElement('a');
          a.href = href; a.download = href.split('/').pop();
          document.body.appendChild(a); a.click(); a.remove();
        }
        return;
      }
      if (act === 'settings') {
        requestSettingsSection('mcp');
        navigate('settings');
        return;
      }
      if (act === 'open-sync') { navigate('sync'); return; }
      if (act === 'sync' || act === 'check-github') {
        // re-audit 2 item 2: NOT `disabled` — a disabled button drops focus to
        // <body> for the whole sync. aria-disabled keeps focus on the press;
        // a second press while it runs is ignored.
        const busy = state.setupPressBusy || (state.setupPressBusy = {});
        if (busy[act]) return;
        busy[act] = true;
        el.setAttribute('aria-disabled', 'true');
        try {
          // Two calls, each spelled out: the census in test-next-memory-view.js
          // reads every request init in this view.
          const res = act === 'sync'
            ? await fetch('/api/sync/sync', { method: 'POST' })
            : await fetch('/api/sync/remote-status');
          const j = await res.json().catch(() => ({}));
          if (act === 'sync') {
            // v4.2.1: the deletion guard's question. This button sends no
            // confirmation, so such a sync never passes from here: the toast
            // says so, and the Sync page shows the question as its card
            // (it reads the refusal from the sync job).
            const asks = j && (j.code === 'sync-deletions-need-confirm' || j.code === 'sync-pull-deletions-need-confirm');
            showToast({ key: 'setup-sync', tone: res.ok ? 'success' : (asks ? 'attention' : 'danger'),
              title: res.ok ? 'Backed up' : (asks ? 'The backup is asking before it deletes' : 'The backup did not finish'),
              lines: res.ok ? ['Your whole knowledge folder — every domain — now matches GitHub.']
                : errorLines(failText(j, res.status, 'The backup did not finish. Try again, or open Backup for details.')) });
            try { refreshSyncBadge(); } catch { /* the badge re-reads on its own timer */ }
          }
        } catch (err) { reportAsyncActionFailure(err); }
        busy[act] = false;
        el.removeAttribute('aria-disabled');
        if (!isCurrentMount(token)) return;
        maybeLoadSetup(token, true, true);
        return;
      }
      if (act === 'add-custom') {
        const input = document.getElementById('mem-setup-custom-input');
        const name = input ? input.value.trim() : '';
        state.setupCustomDraft = name;
        const why = customToolNameError(name);
        if (why) { state.setupCustomError = why; patchSetup(token, true); return; }
        el.disabled = true;
        if (await saveCustomTool({ custom: { name } }, token)) {
          state.setupCustomOpen = false;
          state.setupCustomDraft = '';
          state.setupCustomError = null;
        }
        return;
      }
      if (act === 'custom-cancel') {
        state.setupCustomOpen = false;
        state.setupCustomDraft = '';
        state.setupCustomError = null;
        patchSetup(token, true);
        return;
      }
      if (act === 'remove-tool') {
        el.disabled = true;
        await removeSetupTool(el.dataset.tool || '', token);
        return;
      }
      if (act === 'choose-repo') { openRepoPrompt(); return; }
      if (act === 'change-repo') {
        state.setupEditRepo = true;
        state.setupRepoError = null;
        patchSetup(token, true);
        const input = document.getElementById('mem-setup-repo-input');
        if (input && typeof input.focus === 'function') { try { input.focus({ preventScroll: false }); } catch { input.focus(); } }
        return;
      }
      if (act === 'cancel-repo') {
        state.setupEditRepo = false;
        state.setupRepoError = null;
        state.setupRepoDraft = null;
        patchSetup(token, true);
        return;
      }
      if (act === 'pick-repo') {
        el.disabled = true;
        const got = await pickFolder();
        if (!isCurrentMount(token)) return;
        if (got.ok) { await saveSetupRepo(got.path, token); return; }
        if (got.reason === 'no-dialog') state.setupPickUnavailable = got.message || 'There is no folder picker here — type the folder’s full path instead.';
        else if (got.reason !== 'cancelled') state.setupRepoError = withDetailOf('The folder picker failed: ' + (got.message || 'no answer'), got.message);
        patchSetup(token, true);
        return;
      }
      if (act === 'save-repo' || act === 'use-repo') {
        const input = document.getElementById('mem-setup-repo-input');
        const p = act === 'use-repo' ? (el.dataset.path || '') : (input ? input.value.trim() : '');
        await saveSetupRepo(p, token);
      }
    });
  });
}

/**
 * ASK FOR STEP ④'s MEASUREMENT when the project read it describes changed.
 *
 * Called after every paint (`render`) and after an in-place write. Cheap when
 * nothing changed: one signature compare. The route runs the real handler
 * seven times (the current start plus the five presets and the hook), measured
 * at 84–115 ms on curator's copy — so it is never on a switch's critical path,
 * and a burst of renders asks once.
 */
function maybeLoadSessionStart(token) {
  // v3.70.0: this computer's window and harness, read once per mount.
  if (!state.ctxSettings && !ctxSettingsInFlight) {
    loadContextSettings(token).catch((err) => reportAsyncMountFailure(token, err));
  }
  const domain = state.activeDomain;
  const project = state.activeProject;
  const read = state.projectRead;
  if (!domain || !project || !read) return;
  const sig = payloadSignature(read);
  const cur = sessionStartFor();
  if (cur && cur.sig === sig) return;
  const key = keyOf(domain, project) + '\n' + sig;
  if (sessionStartInFlight === key) return;
  loadSessionStart(domain, project, sig, token).catch((err) => reportAsyncMountFailure(token, err));
}

async function loadSessionStart(domain, project, sig, token) {
  const key = keyOf(domain, project) + '\n' + sig;
  sessionStartInFlight = key;
  let next;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/'
      + encodeURIComponent(project) + '/session-start');
    const data = await res.json();
    next = res.ok && data && data.ok
      ? { data, error: null }
      : { data: null, error: failText(data, res.status, 'What an agent harness reads at the start could not be measured.') };
  } catch (err) {
    next = { data: null, error: plainError(err) };
  }
  if (sessionStartInFlight === key) sessionStartInFlight = null;
  if (!isCurrentMount(token)) return;
  if (state.activeDomain !== domain || state.activeProject !== project) return;
  const prev = sessionStartFor();
  // A failed RE-measure keeps the last good figures on screen, with the error.
  state.sessionStart = { domain, project, sig,
    data: next.data || (prev && prev.data) || null, error: next.error };
  patchSessionStart(token);
}

/**
 * REPAINT STEP ④ AND THE SESSION START TILE, AND NOTHING ELSE.
 *
 * A late measurement must not repaint the page: the Documents table may be
 * mid-decision, a listbox open, a fold scrolled. So the ④ block is replaced
 * in place and re-bound, the overview tile's value is written into the tile
 * that is already there, and focus goes back to the control it was on. When
 * the block is not on screen (a skeleton, another branch) the ordinary render
 * is the fallback.
 */
function patchSessionStart(token) {
  // PHASE 2 (Projects): the measurement feeds the Starting kit's bar, the
  // Budget tab and the tiles, so its arrival repaints the page; the "in full"
  // reader, if it is open, follows.
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  render(token, 'idle');
  if (sessionFullEpoch !== null && isCurrentReader(sessionFullEpoch)) openSessionFullReader(token);
}

// ═══════════════════════════════════════════════════════════════════════════
//  v3.70.1 — "DOCUMENTS AT START": THE PLANNER VIEW OF STEP ①'s START STATES
// ═══════════════════════════════════════════════════════════════════════════
//
// A second HOST of the one manifest field step ①'s start-state control
// writes — not a second control of record. Step ① stays canonical: it shows
// what is SAVED and writes at once. The planner holds a DRAFT (never
// persisted: leaving the project drops it), previews it through the existing
// `POST …/session-start/preview` (a read; writes nothing), and writes only on
// Apply — through the same `writeStartState` step ① uses, one PATCH per
// changed row — then re-reads the project, so both hosts show the store.
// Discard returns to the saved plan.

/** The planner's three states, in the store's alphabet (`START_STATES`). */
const PLANNER_STATES = [
  { value: 'read-first', label: 'Always read' },
  { value: 'on-request', label: 'When needed' },
  { value: 'not-at-start', label: 'Hidden' },
];

/** The planner draft for the project on screen, or null. */
function plannerFor() {
  const pl = state.planner;
  return pl && pl.domain === state.activeDomain && pl.project === state.activeProject ? pl : null;
}

/** Every document as the planner sees it: its SAVED state (step ①'s), the
 *  draft's state, and whether the two differ. Pure over the project read. */
function plannerRows(read) {
  const f = read && read.foundations;
  const docs = f && Array.isArray(f.documents) ? f.documents.filter((d) => d && typeof d.slug === 'string') : [];
  const pl = plannerFor();
  const draft = pl && pl.draft && typeof pl.draft === 'object' ? pl.draft : {};
  return docs.map((d) => {
    const saved = fndStartOf(d);
    const want = Object.hasOwn(draft, d.slug) && PLANNER_STATES.some((o) => o.value === draft[d.slug])
      ? draft[d.slug] : saved;
    const bytes = Number.isInteger(d.bytes) && d.bytes > 0 ? d.bytes : 0;
    return {
      slug: d.slug, title: String(d.title || d.slug), role: String(d.role || 'other'),
      bytes, tokens: Math.round(bytes / 4), saved, now: want, changed: want !== saved,
    };
  });
}

/** The preview body for the draft — `{plan}` of the CHANGED rows only — or
 *  null when nothing differs from what is saved. */
function plannerBody(read) {
  if (!plannerFor()) return null;
  const plan = {};
  for (const r of plannerRows(read === undefined ? state.projectRead : read)) if (r.changed) plan[r.slug] = r.now;
  return Object.keys(plan).length ? { plan } : null;
}

/** The planner's measured preview, for the project and the measurement on
 *  screen. While a newer draft is being measured the last answer stays on the
 *  meter (no flash back to the saved plan); once nothing is pending it must
 *  match the draft exactly. */
function plannerPreviewFor() {
  const pp = state.plannerPreview;
  const ss = sessionStartFor();
  const body = plannerBody();
  if (!pp || !ss || !body || !pp.data) return null;
  if (pp.domain !== state.activeDomain || pp.project !== state.activeProject || pp.sig !== ss.sig) return null;
  if (pp.key === JSON.stringify(body.plan)) return pp;
  return plannerTimer || plannerInFlight ? pp : null;
}

/**
 * THIS COMPUTER'S WINDOW AND HARNESS — read once per mount, and the old
 * per-browser window carried across ONCE (v3.70.0, decision 4).
 *
 * The migration: when the settings file has no window set and this browser
 * still holds a v3.67 choice, that choice is written to the settings file
 * (one PUT), then the browser key is REMOVED either way — so it is read at
 * most once and never consulted again. A failed PUT leaves the key in place,
 * to be tried on the next mount rather than lost.
 */
async function loadContextSettings(token) {
  ctxSettingsInFlight = true;
  let settings = null;
  try {
    const res = await fetch('/api/config/context-window');
    const data = await res.json();
    if (res.ok && data && data.ok && data.settings && typeof data.settings === 'object') settings = data.settings;
  } catch { settings = null; }
  ctxSettingsInFlight = false;
  if (!isCurrentMount(token) || !settings) return;
  state.ctxSettings = settings;
  const legacy = readContextWindow();
  if (legacy !== null && settings.contextWindowSet !== true) {
    const out = await writeContextSettings({ contextWindowTokens: legacy });
    if (!isCurrentMount(token)) return;
    if (out.ok) {
      state.ctxSettings = out.settings;
      try { localStorage.removeItem(CONTEXT_WINDOW_KEY); } catch { /* the app forgets */ }
    }
  } else if (legacy !== null) {
    try { localStorage.removeItem(CONTEXT_WINDOW_KEY); } catch { /* the app forgets */ }
  }
  patchSessionStart(token);
}

/** PUT /api/config/context-window. Never throws; a refusal carries the
 *  route's own words and the settings still in force. */
async function writeContextSettings(body) {
  try {
    const res = await fetch('/api/config/context-window', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (res.ok && data && data.ok && data.settings) return { ok: true, settings: data.settings };
    return { ok: false, error: failText(data, res.status, 'The setting was not saved.'),
      settings: data && data.settings && typeof data.settings === 'object' ? data.settings : null };
  } catch (err) {
    return { ok: false, error: plainError(err), settings: null };
  }
}

/**
 * BIND EVERY CONTROL v3.67.0 ADDED — for the page, or for step ④ alone when
 * `patchSessionStart` replaced it. Guarded per element, so a second pass over
 * a node that is still there binds nothing twice.
 */
/**
 * v4.2 — "WHAT AN AGENT RECEIVES, IN FULL", IN THE READER (Pro off). Today's
 * full monitor and the per-transport figures, the SAME builders Pro draws
 * inline, moved rather than rewritten (DESIGN-context-redesign §5.3).
 * Returns the reader payload, or null with nothing measured yet. Pure over
 * `state`.
 */
function sessionFullReaderContent() {
  const ss = sessionStartFor();
  const data = ss && ss.data;
  const read = state.projectRead;
  if (!data || !read) return null;
  return {
    slug: 'What an agent reads at the start, in full',
    title: 'What an agent receives',
    typeLabel: 'at the start',
    bodyHtml: '<div class="mem-setup-reader">'
      + sessionReceivesMonitor(data, foundationsFacts(read))
      + '<section class="mem-setup-ev"><h3 class="mem-setup-ev-h">How an agent reaches this</h3>'
      + sessionReachMonitor(data) + '</section></div>',
    hideBacklinks: true,
    // v4.2.0 fix (audit minor 1b): with Pro on there is no "in full" door —
    // the same figures are the "What an agent receives" fold — so focus goes
    // back to that fold's summary, never to body. patchSessionStart re-opens
    // this reader on a Pro flip, so the target follows the mode.
    returnFocusTo: isPro() ? 'mem-fold-receives' : 'mem-ss-full',
  };
}

let sessionFullEpoch = null;
function openSessionFullReader(token) {
  const content = sessionFullReaderContent();
  if (content) sessionFullEpoch = openReader(content, token);
}

function bindSessionAndPlan(root, token) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  {
    const full = typeof root.querySelector === 'function' ? root.querySelector('#mem-ss-full') : null;
    if (full && !full.__ssFullBound) {
      full.__ssFullBound = true;
      full.addEventListener('click', () => openSessionFullReader(token));
    }
  }
  // The run line's door — "Change model" / "Add one in Providers & keys".
  // ON `#view-root`, THE ROOT CHAT, INGEST AND SETTINGS WIRE, and on nothing
  // else: the kit wires a root once (a WeakSet), so every view sharing the one
  // stable root shares ONE delegated listener. Wiring a second, inner root here
  // put two listeners under a door in Context once another view had wired
  // `#view-root`, and a press went to Settings twice (found by package CI).
  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    wireAiRunDoors(document.getElementById('view-root'), { requestSettingsSection, navigate });
  }
  // v4.13.0: the start-state cells, the reading-budget, window and share
  // pickers and the "Documents at start" planner were What they read's old
  // controls; the mounted tab (views/projects/read-wire.js) owns them now.
}

// ── Wiring ───────────────────────────────────────────────────────────────

/**
 * Binds the work-stream rows inside `root`.
 *
 * `root` is the DOCUMENT on a full paint and the newly-appended rows on a
 * "Show N more" — which is the whole reason it is a parameter, and the shape
 * views/domains.js's `bindBrowseRowClicks` settled on: re-scanning the document
 * after an append would re-bind every row already on screen, and a second
 * listener on a row opens the reader twice.
 *
 * One listener per row rather than one delegated listener on the table: `wire`
 * runs after every paint and the whole pane is replaced each time, so there is
 * nothing to accumulate on, and a per-row handler keeps the data it needs on
 * its own element.
 */
/**
 * STEP ③'s PICKER AND ITS REMOVES (v3.65.0, P10).
 *
 * The shared listbox, ADD ONE AT A TIME: `shared/listbox.js` says in its own
 * header that it implements no multi-select, and building a second selection
 * paradigm here is the shape this release exists to remove. The WHOLE list is
 * sent on every write, never a delta — the store's body is strict and one
 * field, and a partial write is how two clients come to disagree about a set.
 *
 * ONE cfg OBJECT for both halves. `renderKnowledgePicker` composed the markup
 * from `knowledgePickerCfg` and this mounts from the same function; two cfg
 * literals is the two-hand-maintained-copies shape the component's own header
 * warns about.
 */
function bindKnowledgeRows(root, token) {
  const chosen = (state.projectRead && Array.isArray(state.projectRead.knowledgeDomains)
    && state.projectRead.knowledgeDomains.length)
    ? state.projectRead.knowledgeDomains.slice()
    : (state.activeDomain ? [state.activeDomain] : []);
  const all = Array.isArray(state.domainList) ? state.domainList : [];
  const rest = all.filter((d) => !chosen.includes(d));
  if (rest.length && typeof document !== 'undefined'
    && typeof document.getElementById === 'function' && document.getElementById('mem-k-add')) {
    const cfg = knowledgePickerCfg(rest, state.knowledgeSaving === true, state.knowledgeAdding);
    // ── `onChange`, BECAUSE THAT IS THE ONLY HANDLER THE LISTBOX CALLS ──
    // (v3.65.2, C4). Through v3.65.1 this was `cfg.onSelect`, a key
    // shared/listbox.js never reads: picking a domain ran the component's
    // `commit()`, which relabelled the trigger with the chosen name ("research
    // ▾"), closed the menu and called NOTHING — measured, 0 requests to
    // `…/knowledge/domains`, 0 console messages. The suite that pinned it
    // called `onSelect` directly on a stub, so the join between the real
    // component and this handler was never driven. It is now, against the
    // real `mountListbox` (test-next-memory-view.js §21f4).
    cfg.onChange = (value) => {
      if (!value || chosen.includes(value)) return;
      state.knowledgeAdding = value;
      saveKnowledgeDomains(chosen.concat([value]), token)
        .catch((err) => reportAsyncMountFailure(token, err));
    };
    mountListbox(cfg);
  }
  root.querySelectorAll('[data-mem-k-drop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gone = btn.dataset.memKDrop;
      if (!gone) return;
      // REMOVING THE LAST ONE CLEARS THE CHOICE rather than emptying it: the
      // project goes back to drawing on the domain it lives in, which is the
      // store's own default and the only honest meaning of "none".
      saveKnowledgeDomains(chosen.filter((d) => d !== gone), token)
        .catch((err) => reportAsyncMountFailure(token, err));
    });
  });
}

// ── THE WHOLE ROW IS THE PRESS (v3.72.2) ──────────────────────────────────
// The maintainer's report: with ONE handoff its row is highlighted and
// "clicking it does nothing". Measured in the running app: the row hovers,
// shifts on :active and carries the open-row tint — it presents as ONE control
// — but the only listener was on the slug button in the first cell, ~56px of a
// six-column row inside a horizontally scrolling table. A press anywhere else
// on the row (the headline, the age, the machine) reached nothing. With two
// rows a press on the OTHER row's slug worked, which is why it read as "the
// selected row ignores clicks".
//
// So the listener goes on the `<tr>`. The button keeps the keyboard contract
// (Tab reaches it, Enter/Space fire a `click` on it) and that click BUBBLES to
// the row, so there is exactly ONE handler per row and a press can never open
// the reader twice. A press on ANOTHER control inside the row (the Documents
// table's start-listbox, Edit, the trash, a "why?" word) is that control's, not
// the row's. A drag that selects text in a cell is a selection, not a press.
// A caller whose button has no `<tr>` (a stub, an unforeseen markup) keeps the
// old button-only binding rather than binding nothing.
function bindWorkStreamRows(root, token) {
  root.querySelectorAll('.mem-ws-open[data-mem-scope]').forEach((btn) => {
    const press = () => {
      openWorkStream(btn.dataset.memScope, btn.dataset.memMachine || null, token)
        .catch((err) => reportAsyncMountFailure(token, err));
    };
    const row = typeof btn.closest === 'function' ? btn.closest('tr') : null;
    if (!row || typeof row.addEventListener !== 'function') {
      btn.addEventListener('click', press);
      return;
    }
    row.addEventListener('click', (e) => {
      const t = e && e.target;
      const hit = t && typeof t.closest === 'function'
        // `[role]` covers the listbox's options and any other ARIA control;
        // nothing plain in these rows carries a role.
        ? t.closest('a, button, input, select, textarea, label, summary, [role]')
        : null;
      if (hit && hit !== btn && (typeof row.contains !== 'function' || row.contains(hit))) return;
      if (hit !== btn && typeof getSelection === 'function') {
        const sel = getSelection();
        if (sel && !sel.isCollapsed && String(sel).trim()) return;
      }
      press();
    });
  });
  // ── DELETE WORK-STREAM (v3.75.0) ───────────────────────────────────────
  // Bound HERE rather than in wire() for the reason bindFoundationRows gives:
  // wire() is lifted and executed against a hand-written stub set elsewhere,
  // and a new identifier named inside it would be a ReferenceError there.
  // The row trash is a <button>, so the row's own press above ignores it.
  root.querySelectorAll('[data-ws-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scope = btn.getAttribute('data-ws-delete');
      if (!scope) return;
      openWorkStreamDelete(scope, token).catch((err) => reportAsyncMountFailure(token, err));
    });
  });
  const byId = (id) => (typeof root.getElementById === 'function' ? root.getElementById(id) : null);
  const delInput = byId('mem-ws-del-input');
  if (delInput) {
    // Write into state and flip ONLY the button's disabled state on the live
    // node — never repaint, which would rebuild the field and lose the caret.
    // The same pattern as the Delete-domain card (views/domains.js).
    delInput.addEventListener('input', () => {
      if (!state.wsDelete) return;
      state.wsDelete.confirmText = delInput.value;
      const go = byId('mem-ws-del-go');
      if (go) go.disabled = !wsDeleteCanSubmit(state.wsDelete);
    });
  }
  byId('mem-ws-del-go')?.addEventListener('click', () => {
    runWorkStreamDelete(token).catch((err) => reportAsyncMountFailure(token, err));
  });
  // Keep it / Dismiss: focus goes back to the press that opened the card
  // (audit minor: it went to <body> — the old target, the Handoffs fold, is
  // gone), else to the Now card's heading, else to the tab.
  const backToPress = () => {
    const sel = state.wsDeleteOpener;
    const doc = typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document : null;
    const el = doc ? ((sel && doc.querySelector('#view-root ' + sel)) || doc.getElementById('prj-now-h') || doc.querySelector('#view-root [role="tab"][aria-selected="true"]')) : null;
    if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
  };
  byId('mem-ws-del-no')?.addEventListener('click', () => {
    if (state.wsDelete && state.wsDelete.busy) return;
    state.wsDelete = null;
    pendingFocusId = null;
    render(token);
    backToPress();
  });
  byId('mem-ws-del-dismiss')?.addEventListener('click', () => {
    state.wsDeleteOutcome = null;
    pendingFocusId = null;
    render(token);
    backToPress();
  });
}

/**
 * OPEN "DELETE WORK-STREAM?" for one scope (v3.75.0).
 *
 * The card paints in the frame of the press, saying it is reading; then the
 * delete PREVIEW is read fresh — every machine's copy of the scope, which is
 * what the delete takes — and the card repaints with it. Nothing is deleted
 * until the card's own button is pressed with the scope's name typed.
 *
 * STAMPED: a preview that lands after the owner moved on (another project, or
 * another row's trash) is dropped rather than painted onto a different card.
 */
async function openWorkStreamDelete(scope, token) {
  const domain = state.activeDomain;
  const project = state.activeProject;
  if (!domain || !project || !scope) return;
  // e2e M7: whose notes (the agent that saved this work-stream), and where
  // the press was, so Keep it / Dismiss put focus back on it.
  // Re-audit 2 item 3: the card names the notes and, from the preview, who
  // saved them; `thisWord` is the page's word for this computer.
  const del = {
    domain, project, scope, preview: null, loading: true, loadError: null,
    confirmText: '', busy: false, error: null,
    thisWord: typeof thisMachine === 'function' ? 'this ' + thisMachine() : 'this computer',
  };
  state.wsDelete = del;
  state.wsDeleteOutcome = null;
  state.wsDeleteOpener = '[data-ws-delete="' + String(scope).replace(/["\\]/g, '\\$&') + '"]';
  pendingFocusId = 'mem-ws-del-input';
  render(token);
  // The card is AT the press; bring it (and its typed field) into view.
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    const card = document.querySelector('.mem-wsdel-card');
    if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'center' });
  }

  let data = null;
  let error = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/scopes/' + encodeURIComponent(scope) + '/delete-preview');
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    if (!res.ok || !data || data.ok !== true) error = failText(data, res.status, 'What would be deleted could not be read.');
  } catch (err) {
    error = plainError(err);
  }
  if (!isCurrentMount(token) || state.wsDelete !== del) return;
  del.loading = false;
  if (error) del.loadError = String(error);
  else del.preview = data;
  pendingFocusId = 'mem-ws-del-input';
  render(token);
}

/**
 * THE DELETE ITSELF. The typed text is SENT as `{confirm}` — the route refuses
 * without an exact match, so a client that skipped the box deletes nothing.
 *
 * On success the card is replaced by its OUTCOME, in the same place, from the
 * server's answer (where it went, how to restore it, and a save that landed
 * during the move, if one did). Then every figure is re-read rather than
 * patched: the Handoffs table and its counts (`reloadActive`) and the rail's
 * project rows (`refreshIndex`). The menu-bar and tray widget reads when it is
 * opened and needs nothing from here.
 */
async function runWorkStreamDelete(token) {
  const del = state.wsDelete;
  if (!del || !wsDeleteCanSubmit(del) || !wsDeleteConfirmMatches(del)) return;
  const { domain, project, scope } = del;
  del.busy = true;
  del.error = null;
  render(token);

  let ok = false;
  let error = null;
  let data = null;
  try {
    const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' +
      encodeURIComponent(project) + '/scopes/' + encodeURIComponent(scope), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: wsDeleteBody(del),
    });
    try { data = await res.json(); } catch { /* non-JSON error page */ }
    ok = res.ok && !!(data && data.ok);
    if (!ok) error = failText(data, res.status, 'The handoff was not deleted.');
  } catch (err) {
    error = plainError(err);
  }

  if (!isCurrentMount(token) || state.wsDelete !== del) return;
  del.busy = false;
  if (!ok) {
    // THE CARD STAYS OPEN WITH THE REASON IN IT. A refusal that closed the
    // question would leave the row exactly as it was with nothing said.
    del.error = String(error);
    render(token);
    return;
  }
  state.wsDelete = null;
  state.wsDeleteOutcome = { domain, project, text: wsDeleteOutcomeText(data, scope) };
  // The open handoff may have been one of the copies that went. Dropped, so
  // the re-read below falls back to the freshest remaining work-stream (what
  // reloadActive does when the kept scope is gone) instead of re-asking for it.
  if (state.scope === scope) {
    state.scope = null;
    state.machine = null;
    state.detail = null;
  }
  pendingFocusId = 'mem-ws-del-dismiss';
  forgetProject(domain, project);
  if (activeKey() === keyOf(domain, project)) {
    await reloadActive(token);
    refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
    // e2e M7: every count agrees afterwards — the sidebar (above), the header
    // and tiles (the reload), the Agents list (an agent known only from its
    // saves leaves it; one set up here stays, with its setup state) and the
    // 7-day saves (the capture re-read).
    maybeLoadSetup(token, true, true);
    loadCapture(domain, project, token, { maxAgeMs: 0 }).catch((err) => reportAsyncMountFailure(token, err));
  } else {
    render(token);
  }
}

/**
 * A ROW PRESS: select the pair, then open its handoff in the shell's reader.
 *
 * ── WHY THE READER OPENS FIRST, EMPTY ────────────────────────────────────
 * The read behind a row takes a round trip, and the wiki's own rows have
 * answered that with a `loading: true` panel since the reader existed. Painting
 * it here means the press is acknowledged in the frame it happened in rather
 * than up to a second later (v3.27.0's finding, one screen over).
 *
 * `isCurrentReader(epoch)` is the guard that goes with it: a user who presses
 * Escape while the fetch is in flight must not have the document reopened on
 * top of whatever they went back to. `isCurrentMount(token)` covers leaving the
 * view entirely; the two are different questions and both are asked.
 *
 * ── PRESSING THE OPEN ROW RE-OPENS THE READER ───────────────────────────
 * It used to return early — re-reading would have dropped the document and
 * painted a loader over a page that was already correct. That was right while
 * the handoff was ON the page; now the press IS the open, so a press on the
 * row that is already selected must still produce the document. It does so
 * from `state.detail`, with no request at all.
 *
 * FOCUS IS RECORDED EXPLICITLY, and this is the one place in the view that
 * does so: `captureFocus` only remembers an id in FOCUSABLE_IDS, and the button
 * being pressed has NO id unless it is already the open row (ids must be unique
 * and a scope slug is not a safe id fragment). A moment after this press the
 * pressed row IS the open row and carries `mem-ws-active`, which is also the id
 * the reader returns focus to when it is dismissed.
 */
async function openWorkStream(scope, machine, token) {
  pendingFocusId = 'mem-ws-active';
  const wanted = machine || null;
  const already = !!(state.detail && state.detail.scope === scope
    && (state.detail.machine || null) === wanted);

  if (already) {
    const content = handoffReaderContent();
    if (content) openHandoffReader(content, token);
    return;
  }

  const epoch = openReader({
    slug: (typeof isPro === 'function' && isPro()) ? 'state/' + (state.activeProject || '') + '/' + scope
      + (wanted ? '/' + wanted : '') + '/current.md' : '',
    title: scope,
    loading: true,
    returnFocusTo: 'mem-ws-active',
  }, token);

  state.journalLimit = JOURNAL_PAGE;
  // `reader: true` — the main column must not be repainted underneath the
  // overlay this press just opened; `cache: true` — a pair read earlier in this
  // session opens with no request at all. Both are documented on loadScope.
  // NO `deliberate: false`: a row press IS the user choosing this machine.
  await loadScope(scope, wanted, token, { reader: true, cache: true });
  if (!isCurrentMount(token)) return;
  if (!isCurrentReader(epoch)) return; // Esc / scrim / ✕ closed it while we read

  const content = handoffReaderContent();
  if (content) openHandoffReader(content, token);
  else openReader({
    slug: scope, title: scope,
    error: state.detailError || 'That handoff could not be read.',
  }, token);
}


/**
 * REMEMBER WHICH FOLDS ARE OPEN — one binder, for the whole page or one block.
 *
 * Moved out of `wire` in v3.67.0, UNCHANGED, because step ④ repaints its own
 * block in place when its measurement lands (`patchSessionStart`) and its three
 * rows need the same listener without the rest of the page being re-bound. A
 * second copy of this logic would be two rules for one preference.
 *
 * `root` is the document on a full paint, or the replaced block.
 */
function bindFoldToggles(root) {
  root.querySelectorAll('[data-mem-fold]').forEach((el) => {
    // ── THE PAINT'S OWN ECHO IS NOT A PRESS (v3.64.1) ────────────────────
    // MEASURED IN A BROWSER: a `<details open>` created by an innerHTML
    // assignment fires `toggle` ONCE, after this listener is attached — the
    // probe is one line and the answer is unambiguous (open: 1 event, closed:
    // 0). So every paint of an OPEN fold arrives here as a toggle nobody
    // performed. While the emitted value always equalled the stored one that
    // was harmless noise; it stopped being harmless the moment a fold could
    // be opened by a TRANSIENT (`state.fndForceOpen`), because the echo then
    // wrote that transient into `curator-memory-folds-v1` as the user's own
    // choice and one Edit press marked the documents fold open for good.
    //
    // A press always CHANGES `el.open` relative to what the last recorded
    // state was; an echo never does. The mark is an expando, so it is
    // invisible to anything that compares markup.
    el.__memFoldWas = !!el.open;
    el.addEventListener('toggle', () => {
      if (!state.openFolds) state.openFolds = {};
      const key = el.dataset.memFold;
      if (!key) return;
      if (!!el.open === el.__memFoldWas) return;
      el.__memFoldWas = !!el.open;
      state.openFolds[key] = el.open;
      // ── AN EXPLICIT CLOSE CLEARS THE FOUNDATIONS FORCE (v3.64.1) ──────
      // The one line that makes a close FINAL while an editor is still open.
      // Without it the transient re-forces `open` on the next paint and this
      // listener then records that forced value as the user's own — the loop
      // the maintainer reported as "it reopens itself". Written inline for
      // the reason this block already states twice: `wire` is lifted by
      // brace-matching and executed against a hand-written set of stubs, so a
      // module-level helper named here would be a ReferenceError there.
      if (key === 'foundations' && !el.open) state.fndForceOpen = false;
      try {
        localStorage.setItem('curator-memory-folds-v1', JSON.stringify(state.openFolds));
      } catch { /* private window, blocked site data, quota — the app forgets */ }
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PROJECTS PAGE'S LISTENERS (phase 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// One delegated pass over the page after every paint (`render` calls it after
// `wire`). Every control that already had a listener keeps it: the setup
// actions are `data-setup-act` (bindSetup), a handoff delete is
// `data-ws-delete` (bindWorkStreamRows), the document doors and editors are
// bindFoundationRows', the pickers are mounted from the same cfg they were
// rendered from. What is new here is only the page's own: the tabs, the
// rows' opens, the tables' sorts and opens, the "···" menu, and `data-prj-act`.

/** Put focus on an element by id after a paint (never on body). */
function prjFocus(id, select) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const el = document.getElementById(id);
  if (!el || typeof el.focus !== 'function') return;
  try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  if (select && typeof el.setSelectionRange === 'function') {
    try { const n = String(el.value || '').length; el.setSelectionRange(n, n); } catch { /* not a text field */ }
  }
}

/** Open the brief in the reader (a row press), never inline. */
function openBriefReader(token) {
  const read = state.projectRead;
  const b = read && read.brief && read.brief.present ? read.brief : null;
  const body = b ? splitHandoffPreamble(b.text || '').body : '';
  openReader({
    slug: 'state/' + (state.activeProject || '') + '/project.md',
    title: 'Brief',
    type: 'memory',
    typeLabel: 'brief',
    bodyHtml: b ? (b.truncated ? renderDescription('This brief is longer than an agent is handed at the start; the end shown here is where agents stop reading.') : '')
      + '<div class="mem-reader-doc">' + renderMarkdown(body) + '</div>'
      : renderDescription('No brief yet. Press Edit on the What they read tab to write the standing instructions every agent harness reads first.'),
    backlinks: [],
    hideBacklinks: true,
    returnFocusTo: 'prj-kit-brief',
  }, token);
}

/** Copy the "continue" prompt, with the toast every copy on this page uses. */
async function copyContinuePrompt() {
  const text = continuePrompt(state.activeDomain, state.activeProject);
  const ok = await writeClipboard(text);
  if (!ok) {
    showToast({ key: 'prj-continue', tone: 'danger', title: 'Could not copy', lines: ['Select it by hand:', text] });
  }
}

/** Row ids carry their own target: "note:<scope>:<machine>", URI-encoded. */
function prjPairOf(id) {
  const parts = String(id || '').split(':');
  return { scope: decodeURIComponent(parts[1] || ''), machine: parts[2] ? decodeURIComponent(parts[2]) : null };
}


function wireProjects(token) {
  // audit B1: the newest pair's read, when the paint asked for one.
  maybeLoadNewest(token);
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  if (state.agentsHere) { if (typeof wireAgentsHere === 'function') wireAgentsHere(); return; }
  maybeLoadComputers(token);
  maybeLoadSaves(token);
  // v4.18.0: the Tasks read (orchestration on → the first tab is Tasks), and
  // the Board's one slide when a card changed column since the last paint.
  tasksStore.ensure(state.activeDomain, state.activeProject, { visit: token });
  boardFlip.after(document.querySelector('.prj-page'));
  drawFlow(document.querySelector('.prj-page'));
  prjMarkPressedDot();
  // v4.13.0: What they read, mounted in its slot (or unmounted when it went).
  prjMountWhatTheyRead(token);
  // C-1: "This computer: ‹name› · Rename" — after a rename, every name re-reads.
  wireThisComputerLineIn(document.querySelector('.prj-page'), () => { computersRead = null; maybeLoadComputers(token, true); }, token);
  // v4.12.0 (C-14): an arrival from Home's "Fix it in Next session ›" opens
  // Next session and puts its needs home in view, focused — once the needs
  // are drawn (after the paint that drew them, so focus is not restored away).
  if (pendingNeedsFocus && pendingNeedsFocus.domain === state.activeDomain && pendingNeedsFocus.project === state.activeProject) {
    const want = pendingNeedsFocus;
    setTimeout(() => {
      if (pendingNeedsFocus !== want || !isCurrentMount(token)) return;
      if (state.tab !== 'now') { state.tab = 'now'; rememberTab('now'); render(token); }
      // v4.18.0: an arrival for ONE task opens its drawer once the Tasks are read
      // (the drawer puts focus on its title; Esc hands it to the task's row).
      if (want.task || want.held || want.plan) {
        const tr = prjTasksResp();
        const e = tasksStore.get(state.activeDomain, state.activeProject);
        if (!tr) {
          if (!e || e.inflight || (e.status !== 'off' && e.status !== 'error')) return;
          if (want.held || want.plan) { pendingNeedsFocus = null; teamPage.gone(); return; }
          pendingNeedsFocus = { domain: want.domain, project: want.project };
          return;
        }
        pendingNeedsFocus = null;
        // v4.19.0: a Team need's drawer, or one plain sentence when it is gone by now.
        if (teamPage.arrive(want)) return;
        if ((tr.tasks || []).some((x) => x && x.id === want.task)) {
          const sid = String(want.task).replace(/[^A-Za-z0-9_-]/g, '-');
          const back = ['prj-task-' + sid, 'prj-tcard-' + sid + sid, 'prj-task-fix-' + sid].find((x) => document.getElementById(x)) || null;
          showPrjDrawer({ kind: 'task', key: want.task, back }, token);
        }
        else { const home = document.querySelector('.prj-page .kit-home-needs button'); if (home) home.focus(); }
        return;
      }
      const home = document.querySelector('.prj-page .kit-home-needs');
      if (!home) { const s0 = setupFor(); if (s0 && s0.data && !s0.loading) pendingNeedsFocus = null; return; }
      pendingNeedsFocus = null;
      if (typeof home.scrollIntoView === 'function') home.scrollIntoView({ block: 'nearest' });
      const first = home.querySelector('button, [href]');
      if (first) { try { first.focus({ preventScroll: true }); } catch { first.focus(); } }
    }, 0);
  }
  // P7-12: a "Copied ✓" face survives the repaint it may have caused.
  prjFlashApply();
  const pf = typeof document.getElementById === 'function' ? document.getElementById('prj-filter') : null;
  if (pf && !pf.__prjBound) {
    pf.__prjBound = true;
    pf.addEventListener('input', () => { state.projectFilter = pf.value; render(token); prjFocus('prj-filter', true); });
  }
  const page = document.querySelector('.prj-page');
  if (!page || page.__prjWired) return;
  page.__prjWired = true;
  wirePanel(page, { held: () => prjPanel().held, hold: prjHold, earlier: () => prjGoTo('before'), at: (iso) => prjGoTo(iso), now: () => prjGoTo(null), resized: () => { if (isCurrentMount(myMountToken) && prjTasksResp()) render(myMountToken, 'idle'); } });
  // v4.17.0 (r2): a broken lane's ONE door ("Fix in Setup") opens Setup at its target.
  wireTravel(page, (t) => openSetupAt({ ...t, from: 'prj-travel' }));


  wireTabs(page, (id) => {
    if (!id) return;
    state.tab = id;
    rememberTab(id);
    closeAllListboxes();
    render(token);
    prjFocus('prj-tab-' + id);
  });
  // P7-12: PREFETCH a tab's data on hover or focus of the tab, and the
  // note's read on hover of its card — the press then lands on data.
  const prefetch = (e) => {
    const el = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-kit-tab], .kit-ho-note, [data-kit-row-open="history"]') : null;
    if (!el || !page.contains(el)) return;
    const tab = el.getAttribute('data-kit-tab');
    if (tab === 'kit') maybeLoadSessionStart(token);
    else if (tab === 'agents') maybeLoadSetup(token);
    else maybeLoadNewest(token);
  };
  page.addEventListener('pointerover', prefetch);
  page.addEventListener('focusin', prefetch);
  wireRows(page, (id, el) => {
    const s = String(id || '');
    // Audit m2: focus goes back to the PRESSED control (its own id), else the
    // control that has focus.
    const pressed = (el && el.id) || (document.activeElement && document.activeElement.id) || null;
    if (s.startsWith('harness:') || s.startsWith('tool:')) {
      const tool = s.startsWith('harness:') ? s.slice(8) : s.slice(5);
      showPrjDrawer({ kind: 'harness', key: tool, back: pressed }, token);
      return;
    }
    // v4.21.0 (H4): each instruction file's row (`instructions:<file>`) opens the one instructions drawer.
    if (s === 'instructions' || s.startsWith('instructions:')) { showPrjDrawer({ kind: 'instructions', back: pressed }, token); return; }
    if (s === 'goal' || s === 'spec' || s === 'travel') { showPrjDrawer({ kind: s, back: pressed }, token); return; }
    if (s === 'history') { showPrjDrawer({ kind: 'history', back: pressed }, token); return; }
    if (s === 'older') { showPrjDrawer({ kind: 'older', back: pressed }, token); return; }
    if (s === 'note:latest') { showPrjDrawer({ kind: 'note', back: pressed }, token); return; }
    if (s.startsWith('task:')) { showPrjDrawer({ kind: 'task', key: s.slice(5), back: pressed }, token); return; }
    if (s.startsWith('note:')) {
      const p = prjPairOf(s);
      openWorkStream(p.scope, p.machine, token).catch((err) => reportAsyncMountFailure(token, err));
      return;
    }
    if (s.startsWith('comp:')) { openSetupComputerReader(s.slice(5), token); return; }
    if (s === 'kit:brief') { openBriefReader(token); return; }
    if (s.startsWith('file:')) { openSetupFileReader(s.slice(5), token).catch((err) => reportAsyncMountFailure(token, err)); return; }
    if (s === 'kit:documents' || s === 'kit:knowledge') {
      const what = s.slice(4);
      state.kitOpen = state.kitOpen === what ? null : what;
      render(token);
      prjFocus('prj-kit-' + what);
    }
  });
  wireTable(page, {
    onSort: (col, tableId) => {
      const key = tableId === 'prj-docs' ? 'docsSort' : null;
      if (!key) return;
      state[key] = nextSort(state[key], col, [{ id: 'tokens', numeric: true }]);
      render(token);
      const b = document.querySelector('[data-kit-table="' + tableId + '"] [data-kit-sort="' + col + '"]');
      if (b && typeof b.focus === 'function') b.focus();
    },
    onOpen: (rowId) => {
      const s = String(rowId || '');
      if (s.startsWith('doc:')) openFoundation(s.slice(4), token).catch((err) => reportAsyncMountFailure(token, err));
    },
  });

  // P7-12: FEEDBACK WITHIN 100 MS — every Copy press on the page says
  // "Copied ✓" at once (capture phase, before its handler awaits the
  // clipboard); a refused write rolls it back with its toast.
  page.addEventListener('click', (e) => {
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('button[data-prj-act^="copy"], button[data-setup-act^="copy"]') : null;
    if (b && page.contains(b)) prjFlashOn(b);
  }, true);

  // v4.11 (fluency): the Connect drawer's pick list is read on HOVER or
  // FOCUS of its door, so the press finds it already in hand.
  const warmConnect = (e) => {
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-prj-act="connect"]') : null;
    if (b && page.contains(b)) prefetchCatalogue();
  };
  page.addEventListener('pointerover', warmConnect);
  page.addEventListener('focusin', warmConnect);

  page.addEventListener('click', (e) => {
    // v4.13.0 (F6): a timeline dot is a press → that save in the drawer.
    const dot = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-save-key]') : null;
    if (dot && page.contains(dot)) {
      // v4.20.0: another person's report, or a merge: the dot is a task, and the task opens.
      const keys = String(dot.getAttribute('data-save-key') || '').split('+');
      if (keys.every((k) => k.startsWith('t:'))) { showPrjDrawer({ kind: 'task', key: keys[keys.length - 1].slice(2), back: dot.id || null }, token); return; }
      showPrjDrawer({ kind: 'save', key: dot.getAttribute('data-save-key') || '', pick: 0, back: dot.id || null }, token);
      return;
    }
    // Pro's range: 7 days · 30 days · All (N-10).
    const rng = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-kit-filter^="range-"]') : null;
    if (rng && page.contains(rng)) {
      const v = String(rng.getAttribute('data-kit-filter')).slice(6);
      state.handoffDays = v === 'all' ? 'all' : [1, 30].includes(Number(v)) ? Number(v) : 7;
      render(token);
      const again = document.querySelector('[data-kit-filter="range-' + v + '"]');
      if (again) again.focus();
      return;
    }
    const chip = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-kit-filter^="win-"]') : null;
    if (chip && page.contains(chip)) {
      const v = Number(String(chip.getAttribute('data-kit-filter')).slice(4));
      if (Number.isInteger(v) && v > 0) { state.prjWindow = v; render(token); const again = document.querySelector('[data-kit-filter="win-' + v + '"]'); if (again) again.focus(); }
      return;
    }
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-prj-act]') : null;
    if (!b || !page.contains(b)) return;
    const act = b.getAttribute('data-prj-act');
    // v4.17.0 (A8): "Connect an agent harness" is Setup's — the press opens it there.
    if (act === 'connect') { openSetupAt({ section: 'agents-brain', item: 'project:' + state.activeDomain + '/' + state.activeProject, flow: 'connect', args: { domain: state.activeDomain, project: state.activeProject }, from: b.id || undefined }); return; }
    if (act === 'harness-open') { showPrjDrawer({ kind: 'harness', key: b.getAttribute('data-tool') || '', back: b.id || null }, token); return; }
    // Fix round B (F5, restored live): a press from Before your next session
    // keeps its tab, so Esc hands focus back to the pressed fix.
    if (act === 'budget-open') { prjOpenKit('budget', token); return; }
    if (act === 'tab-kit') { state.tab = 'kit'; rememberTab('kit'); render(token); prjFocus('prj-tab-kit'); return; }
    // v4.11.2 (gate F2): "◆ N need a step" off Next session opens its needs-you home.
    if (act === 'needs-home') {
      state.tab = 'now'; rememberTab('now'); render(token);
      const home = document.querySelector('.prj-page .kit-home-needs');
      if (home) { if (typeof home.scrollIntoView === 'function') home.scrollIntoView({ block: 'nearest' }); const first = home.querySelector('button, [href]'); if (first) { try { first.focus({ preventScroll: true }); } catch { first.focus(); } } }
      return;
    }

    if (teamPage.press(act, b, e)) return;
    if (act === 'pro-on') { setPro(true); return; }
    if (taskPress(act, b)) return;
    if (act === 'reload') { reloadActive(token).catch((err) => reportAsyncMountFailure(token, err)); return; }
    if (act === 'copy-continue') { prjCopy(b, continuePrompt(state.activeDomain, state.activeProject), 'Copied — paste it into your agent harness'); return; }
    if (act === 'history-open') { showPrjDrawer({ kind: 'history' }, token); return; }
    // v4.13.0: every press that opened an old editor opens What they read's drawer.
    if (act === 'brief-edit') { prjOpenKit('brief-edit', token); return; }
    if (act === 'documents-add') { prjOpenKit('doc-add', token); return; }
    if (act === 'documents-open') { prjOpenKit('documents', token); return; }
    if (act === 'knowledge-add') { prjOpenKit('brain-add', token); return; }
    if (act === 'receives-full') { openSessionFullReader(token); }
  });
}

// ── CONNECT AN AGENT HARNESS (v4.17.0, A8): Setup's, never this page's ──
//
// Every press on this page that connects a harness (the arrival that asked
// for it, the harness drawer's Connect, the setup picker) opens Setup's
// connect flow through the ONE door (contract §3.8). The page's own connect
// drawer (D8, v3.x) is retired: Setup is the only place that does setup.

function connectInSetup(toolId = '', from) {
  const args = {};
  if (state.activeDomain && state.activeProject) { args.domain = state.activeDomain; args.project = state.activeProject; }
  const id = typeof toolId === 'string' ? toolId : '';
  if (id && id !== CUSTOM_TOOL_VALUE) args.harness = id;
  openSetupAt({ section: 'connect', flow: id === CUSTOM_TOOL_VALUE ? 'custom' : 'connect', args, ...(from ? { from } : {}) });
}

/** v4.17.1 (UI2, 07a/07b): the agents page — a line opens THAT agent's card in Setup (level 2); the Pro door opens the first one left. */
function wireAgentsHere() {
  const agentsPage = typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('#view-root .prj-agents-page') : null;
  if (!agentsPage || !state.agentsHere) return;
  wireRows(agentsPage, (id, el) => {
    const s = String(id || '');
    if (s.startsWith('here:')) openSetupAt({ section: 'connect', item: 'harness:' + s.slice(5), from: el && el.id ? el.id : undefined });
  });
  wireSetupDoors(agentsPage);
}

function wire(token) {
  document.querySelectorAll('[data-mem-agents-here]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.agentsHere) return;
      state.agentsHere = true;
      render(token);
    });
  });
  document.querySelectorAll('.mem-row[data-mem-project]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.agentsHere) { state.agentsHere = false; selectProject(btn.dataset.memDomain, btn.dataset.memProject, token, { revalidateIndex: true }).catch((err) => reportAsyncMountFailure(token, err)); return; }
      const domain = btn.dataset.memDomain;
      const project = btn.dataset.memProject;
      // Compared on the PAIR. Two domains can each hold a project called
      // `main`, and comparing the project name alone would make clicking the
      // second one do nothing at all.
      if (keyOf(domain, project) === activeKey()) return;
      selectProject(domain, project, token, { revalidateIndex: true })
        .catch((err) => reportAsyncMountFailure(token, err));
    });
  });

  // v4.19.0 (F18): the status word selects its project like the row does; the one
  // door listener (projects/door-wire.js) then opens Setup at its fix.
  document.querySelectorAll('[data-mem-fix-project]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domain = btn.dataset.memFixDomain;
      const project = btn.dataset.memFixProject;
      if (!state.agentsHere && keyOf(domain, project) === activeKey()) return;
      selectProject(domain, project, token, { revalidateIndex: true })
        .catch((err) => reportAsyncMountFailure(token, err));
    });
  });

  // ── THE WORK-STREAM TABLE ─────────────────────────────────────────────
  // One listener per row button, the same shape the rail rows use, rather
  // than one delegated listener on the table: `wire` runs after every paint
  // and the whole pane is replaced each time, so there is nothing to
  // accumulate on and a per-row handler keeps the data it needs on its own
  // element.
  //
  // FOCUS IS RECORDED EXPLICITLY HERE, and this is the one place in the view
  // that does so. `captureFocus` only remembers an id in FOCUSABLE_IDS, and
  // the button being clicked has NO id unless it is already the open row —
  // ids must be unique and a scope slug is not a safe id fragment. A moment
  // after this click the pressed row IS the open row and carries
  // `mem-ws-active`, so naming that id now is what puts focus back where the
  // keyboard user left it.
  bindWorkStreamRows(document, token);

  // ── TIER 0: THE DOCUMENT ROWS AND THE ONE CONTROL ─────────────────────
  // The rows go through the same per-row binder shape the work-stream table
  // uses. NO focus id is recorded here, and that is the difference between the
  // two tables: a foundation row press causes no render at all, because every
  // row already carries a stable id derived from its slug — so there is
  // nothing for the capture/restore pass to put back.
  bindFoundationRows(document, token);

  // (v3.69.0: the project-level "Refresh from repo" is gone — the sources
  // strip's per-group controls are bound in `bindFoundationRows`.)

  // ── "CHOOSE DOCUMENTS" — A DOOR, NOT A SECOND WRITE PATH (v3.65.0) ────
  // The budget warning named a consequence and offered nothing to do about
  // it. This opens the documents row and puts the reader in front of the
  // `read first` column, whose per-row tick is the shipped
  // `PATCH …/foundations/:slug {readFirst}`. THE TRANSIENT, never the
  // persisted key: `state.fndForceOpen` is what the editor already uses, and
  // an explicit close clears it (see the toggle listener below), which is
  // what keeps a close final — the v3.64.1 "it reopens itself" loop.
  //
  // Inline, for the reason this function documents four times: it is lifted
  // by brace-matching and executed against a hand-written set of stubs, so a
  // module-level helper named here would be a ReferenceError there.
  document.getElementById('mem-fnd-budget-go')?.addEventListener('click', () => {
    state.fndForceOpen = true;
    render(token);
    // AFTER the paint, not before it: the column does not exist until the
    // fold is open, and scrolling to a node that is not there is a press that
    // visibly does nothing. The focus target is the first tick, which is the
    // control the sentence is about.
    const first = typeof document.querySelector === 'function'
      ? document.querySelector('[data-fnd-first] [data-lb-trigger]') : null;
    if (first) {
      let reduce = false;
      try {
        reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch { reduce = false; }
      if (typeof first.scrollIntoView === 'function') {
        first.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      }
      if (typeof first.focus === 'function') first.focus();
    }
  });

  // ── STEP ③'s TWO DOORS, AND THE SIDEBAR'S POINTER (v3.62.0) ──────────
  //
  // BOTH DOORS NAME THE DOMAIN. This view is app-wide across domains and
  // views/domains.js keeps its active slug in module state, falling back to
  // its first row when that slug is unset or gone — so a bare
  // `navigate('domains')` from a project in domain B lands on whatever
  // Domains last had, silently, with every figure on the screen belonging to
  // a different wiki. `requestDomain` is the shell pair that removes the
  // PATH rather than the symptom, and it is consumed once, in that view's
  // onEnter, before it resolves its own slug.
  //
  // `goToChatScoped` is the EXISTING wrapper, lifted to shared/ rather than
  // copied: `requestChatScope` has a documented no-slug hazard and it stays
  // guarded once, in one function, for both hosts.
  //
  // ── ONE PAIR PER ROW (v3.65.0, P10) ──────────────────────────────────
  // A project draws on N wikis, so there are N pairs of doors, and an id must
  // be unique. Each door carries its OWN domain in a data attribute — the
  // pattern `bindFoundationRows` already uses — so a row's doors name the row
  // rather than whichever domain the project happens to live in.
  document.querySelectorAll('[data-mem-k-domains]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domain = btn.dataset.memKDomains;
      if (!domain) return;
      requestDomain(domain, { reason: 'knowledge' });
      navigate('domains');
    });
  });
  document.querySelectorAll('[data-mem-k-chat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domain = btn.dataset.memKChat;
      if (!domain) return;
    // ── AND THE PROJECT, WHEN ONE IS OPEN (v3.64.0, §4.1) ──────────────
    // This door is pressed FROM a project's page. Handing Chat the domain
    // and dropping the project on the way would make the user re-choose,
    // on the next screen, the thing they were already looking at — and the
    // project is what Chat's pill needs in order to read the standing
    // brief, the latest handoff and the read-first foundations alongside
    // the wiki. `state.activeProject` is null on the domain-level arm of
    // this view, and app.js's single writer drops a null rather than
    // recording a project that names nothing, so this is one shape in both
    // states. Still exactly one navigate(), still record-then-navigate —
    // the wrapper owns that ritual and this passes through it.
      goToChatScoped(domain, { project: state.activeProject });
    });
  });

  // ── STEP ③'s PICKER AND ITS REMOVES (v3.65.0, P10) ───────────────────
  // ONE binder, exactly as `bindFoundationRows` and `bindWorkStreamRows` are,
  // and the reason is mechanical rather than tidy: this function is lifted by
  // brace-matching and EXECUTED against a hand-written set of stubs in
  // scripts/test-agent-instructions.js, so every name it calls has to be one
  // that suite supplies — and one new name is one stub rather than three.
  bindKnowledgeRows(document, token);

  // v4.17.0 (A8: one flow, two doors): "+ New project" opens Setup's New
  // project flow (contract §3.8); the page never opens its own drawer.
  document.getElementById('mem-new-project')?.addEventListener('click', () => {
    openSetupAt({ section: 'agents-brain', flow: 'new-project', from: 'mem-new-project' });
  });

  document.getElementById('mem-copy-agent')?.addEventListener('click', () => {
    copyAgentInstructions(token).catch((err) => reportAsyncMountFailure(token, err));
  });

  // v4.13.0: the standing-brief editor is What they read's (shared/md-editor.js,
  // mounted by views/projects/read-wire.js); nothing of it is wired here.

  // Record which disclosures are open so the next render can re-open them.
  // `toggle` fires only on a real change, never on parse, so emitting `open`
  // in the markup above does not feed back into this.
  //
  // TWO FOLDS, `brief` and `journal`. The v3.54.0 "open because nothing else
  // is on the page" state is still inexpressible, for a better reason than the
  // one v3.56.0 had: `open` is derived from `state.openFolds[key]` alone, and
  // the only two things that ever write that key are a real `toggle` (below)
  // and the Edit button (above), both of which are decisions a user made.
  //
  // ── THE WRITE-THROUGH IS INLINE, AND SO IS THE KEY ────────────────────
  // A fold you opened has to still be open when you come back from another
  // view, so the map is persisted. `readRememberedFolds` reads it; the write
  // cannot call its sibling `rememberFold` because THERE IS NONE — see the
  // reason above this block for why `wire` may not name a module-level helper.
  // The key literal is therefore duplicated from `FOLDS_KEY`, and
  // scripts/test-next-memory-view.js §19 pins the two against each other so
  // the copies cannot drift. The try/catch is the same contract the
  // last-project map has: storage that refuses (private window, blocked site
  // data, quota) must make the app FORGET, never break — and in a Node harness
  // with no `localStorage` at all the ReferenceError lands in the same catch.
  //
  // DELIBERATELY INLINE, AND NOT SHARED WITH `patchOpenPair`. That function
  // replaces the journal's contents without a render and has to re-reach the
  // "Show more" button afterwards, which is the ordinary argument for lifting
  // these two listeners into one helper. It is refused for the reason this
  // file's header states twice: `wire` is LIFTED by brace-matching and
  // EXECUTED by scripts/test-agent-instructions.js against a hand-written set
  // of stubs, so any module-level helper named here is an undefined
  // identifier there — a CRASH rather than a failing assertion, which is the
  // v3.11.0 shape. `patchOpenPair` keeps the <details> ELEMENT alive across
  // its swap precisely so only ONE of the two listeners below has to be
  // re-attached there, and that one names this block.
  // ── THE OVERVIEW'S DOORS (v3.64.2) ──────────────────────────────────────
  // Each of the three cards above the steps opens the step that owns its
  // layer, and the CAPTURE jump opens the session reading inside step ②.
  //
  // WRITTEN INLINE, WITH NO HELPER, for this function's standing reason:
  // `wire` is LIFTED by brace-matching and EXECUTED by
  // scripts/test-agent-instructions.js against a hand-written set of stubs,
  // so any module-level helper named here is an undefined identifier there —
  // a CRASH rather than a failing assertion. Every global it touches is
  // `typeof`-guarded for the same reason: that stand-in document has
  // getElementById and querySelectorAll and not necessarily querySelector.
  //
  // BOUND ONCE PER NODE, through an EXPANDO rather than an attribute: a
  // `data-*` mark would appear in the live node's outerHTML and never in a
  // freshly-composed one, so any markup comparison would find the section
  // different on every paint.
  //
  // THE FOCUS MOVES TO THE STEP'S OWN HEADING, not to the block, because a
  // scroll that does not move focus leaves a keyboard user where they were
  // and a screen reader saying nothing. `preventScroll` so the focus call
  // cannot fight the smooth scroll it follows.
  document.querySelectorAll('[data-ov-jump]').forEach((btn) => {
    if (btn.__ovBound) return;
    btn.__ovBound = true;
    btn.addEventListener('click', () => {
      const where = btn.dataset && btn.dataset.ovJump;
      if (!where) return;
      const q = typeof document.querySelector === 'function'
        ? (sel) => document.querySelector(sel) : () => null;
      const block = q('.settings-block-' + (where === 'capture' ? 'context-state' : where));
      // The capture meter is the one target that is not a whole step: it is a
      // reading INSIDE step ②, so the jump lands on the reading when it is on
      // screen and on the step that holds it when it is not.
      // CAPTURE IS A ROW INSIDE STEP ② (v3.65.0), not a card above it, so the
      // jump lands on the ROW when it is on screen and on the step that holds
      // it when it is not — the same two-step fallback, re-pointed at the
      // element that carries the reading now.
      const target = (where === 'capture' && q('[data-mem-fold="capture"]')) || block;
      if (!target) return;
      let reduce = false;
      try {
        reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch { reduce = false; }
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      }
      const head = block && typeof block.querySelector === 'function'
        ? block.querySelector('.settings-job-title') : null;
      if (head && typeof head.focus === 'function') {
        if (typeof head.setAttribute === 'function') head.setAttribute('tabindex', '-1');
        try { head.focus({ preventScroll: true }); } catch { head.focus(); }
      }
    });
  });

  bindFoldToggles(document);

  // v3.67.0: step ④, the start-state cells and the reading-plan helper — every
  // control this release added, bound in one place (see `bindSessionAndPlan`).
  bindSessionAndPlan(document, token);
  // v3.77.0: step 5's controls.
  bindSetup(document, token);

  const refresh = document.getElementById('mem-refresh');
  if (refresh) {
    refresh.addEventListener('click', () => {
      // Both halves, because "refresh" means the screen, not the sidebar:
      // the index (which project rows read from) AND the project actually on
      // display. Fired in parallel — they are independent reads.
      refreshIndex(token).catch((err) => reportAsyncMountFailure(token, err));
      reloadActive(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  }

  const reload = document.getElementById('mem-reload');
  if (reload) {
    reload.addEventListener('click', () => {
      reloadActive(token).catch((err) => reportAsyncMountFailure(token, err));
    });
  }

  // ── "SHOW MORE" ON THE JOURNAL ────────────────────────────────────────
  // Inline, like the fold above it and for the same reason: `wire` is lifted
  // and executed against hand-written stubs, so it may not name a helper. The
  // SECOND copy of these four lines is in `patchOpenPair`, which re-attaches
  // this one listener after it swaps the journal's contents without a render;
  // each site names the other, and `scripts/test-next-memory-switch.js` drives
  // BOTH and requires them to do the same thing, so a change to one that is
  // not made to the other goes red rather than going unnoticed.
  const more = document.getElementById('mem-journal-more');
  if (more) {
    more.addEventListener('click', () => {
      state.journalLimit = JOURNAL_MORE;
      // Re-read the SAME machine we are looking at, not the scope default —
      // otherwise expanding the journal could silently swap which machine's
      // history is on screen if another machine wrote in the meantime.
      const m = state.detail ? state.detail.machine : state.machine;
      // `keepDetail` — see loadScope for the measured mechanism. This is the
      // FIRST of the two "Show more" call sites; the second is in
      // `patchOpenPair`, each names the other, and
      // scripts/test-next-memory-switch.js drives both and requires them to
      // do the same thing — so a flag added to one and not the other is red.
      loadScope(state.scope, m, token, { keepDetail: true })
        .catch((err) => reportAsyncMountFailure(token, err));
    });
  }
}

export const __testing = {
  formatAge, projectMetaLine, splitHandoffPreamble,
  keyOf, initialPick, renderProjectGroups, readRememberedProjects, BRIEF_TEMPLATE,
  // The three pure decisions the v3.55.0 dashboard added. Exported for the
  // same reason `initialPick` is: each is the only part of a path that makes a
  // decision, and the rest around it is I/O or markup.
  briefStats, briefDismissDecision, newerOnAnotherMachine,
  // v3.76.0 truth fixes (F2, F4): the brief's two clocks, and the save clock.
  briefClocks, effectiveSave,
};

/** The toast when an agent has no setup text to copy (P5-D3: Settings ›
 *  Agents, never "MCP bridge"). */
const NO_SETUP_TEXT_TOAST = Object.freeze({ key: 'setup-copy', tone: 'danger', title: 'No setup text to copy', lines: ['Open Settings › Agents for this agent’s setup text.'] });
