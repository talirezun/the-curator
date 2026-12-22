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
  registerView, setSidebar, setMain, patchMain, patchSidebar, escapeHtml, isCurrentMount,
  reportAsyncMountFailure, reportAsyncActionFailure, refreshSyncBadge, openReader, isCurrentReader,
  closeReader, navigate, requestSettingsSection, onKeptDataDrop,
} from '../app.js';
import { renderMarkdown } from '../shared/markdown.js';
// The ONE text system in /next (shared/text.js). Imported, never re-implemented:
// the five roles exist precisely so a view stops inventing its own -desc /
// -hint / -quiet class per sentence. This view had FOUR semantic roles sharing
// `.mem-quiet` alone, and rendered a runtime ERROR in the same class as a
// marketing sentence (`.sidebar-hint`). scripts/test-next-memory-ingest-text.js
// asserts these imports are present AND reached, because a component that ships
// unused is the shape this repo keeps re-learning.
import { renderDescription, renderStatus } from '../shared/text.js';
// ── EVERY ⓘ ON THIS PAGE IS AN EXPLAINER (v3.71.0) ──────────────────────
// One shape, one copy file (shared/explainers.js, keys `context.*`). A panel
// on this view is composed ONLY through these three — `memStep` takes an
// `infoKey`, never text — and scripts/test-next-memory-view.js's adoption
// guard fails any Context ⓘ panel whose body is not one.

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
import { renderSidebarHead, renderSidebarGroup, renderSidebarRow, identitySlotClass } from '../shared/sidebar.js';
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


// v3.70.0: the window meter — the SEGMENTED depth bar (rule 6 as amended).
// Step ④ draws the route's `meter` through it, and every token figure on the
// step goes through its one formatter.

import { fmtSize, fmtCount, fmtAge, clockAheadNote } from '../shared/format.js';
// ── THE ONE PICKER ON THIS SCREEN (v3.65.0, P10) ───────────────────────────
// Step ③'s "+ Add a wiki". The shared listbox, ADD ONE AT A TIME: the
// component implements no multi-select and says so in its own header, and
// building a second selection paradigm here is the shape this release exists
// to remove. `closeAllListboxes` is called on teardown, because navigate()
// does not reach into view-owned popovers.
import { closeAllListboxes } from '../shared/listbox.js';
// ── v3.67.0: THE RUN LINE AND THE CONFIRM, FOR THE READING-PLAN HELPER ─────
// `shared/ai-run.js` is the one line every AI action in the app renders under
// itself (which model, roughly how many tokens, what it should cost, and the
// door to Providers & keys); `renderSpent` is its after-the-run twin. The
// helper is an AI action like any other, so it takes the same line rather
// than a sentence of its own. `shared/confirm.js` is the gate for a run whose
// upper estimate is a cent or more, or whose price is not published
// (CONTRACT-v3.67.0 §1.4) — a cheaper run is gated by the unfolded line alone.

import { closeConfirmIfOpen } from '../shared/confirm.js';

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
import { freshnessTier } from '../shared/age.js';

// ── "ASK THIS DOMAIN", THE EXISTING WRAPPER RATHER THAN A SECOND ONE ─────
// `requestChatScope` + `navigate('chat')` is a producer/consumer pair with a
// documented no-slug hazard (app.js). views/domains.js has wrapped it since
// v3.55.0; that wrapper is LIFTED to shared/ rather than copied here, so the
// hazard stays guarded once and the two hosts cannot drift.


// The paste-into-your-entry-file block. ONE text, shared with the Domains
// view — see that module's header for what was measured and why the wording
// is frozen. This screen offers it because this screen is where someone ends
// up when they are wondering why a project has no state: the answer is often
// that the agent's harness never activated the skill, and this is the fix.
import { composeProjectSection, COPY_SUCCESS_TITLE, COPY_SUCCESS_LINES } from '../shared/agent-instructions.js';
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

// ── THE TWO DOORS (v3.68.0) ─────────────────────────────────────────────
// "Add from this computer" and "Add from GitHub", always both, leading to one
// checklist. The rules — what each door does for THIS project's ownership, and
// the sentence for a door that cannot work — live in the DOM-free module so a
// plain Node suite drives them; this view owns only state and wiring.

// ── ONE PROJECT, MANY SOURCES (v3.69.0) ─────────────────────────────────
// Every per-document rule — what a row IS (written, copied, a folder mirror,
// a GitHub mirror), the word its freshness cell says, the sentence its delete
// confirm says, the summary's origin clause and the sources strip — lives in
// the DOM-free module, and is imported as ONE namespace so a lifted renderer
// needs ONE injected name in the suites that execute it. `ownership` is
// display-only from here on (CONTRACT v3.69.0 §1.6): no decision in this file
// branches on it, and scripts/test-foundations-sources-view.js counts.
import * as FSRC from '../shared/foundations-sources.js';
import { FOUNDATIONS_BUDGET_BYTES } from '../shared/foundations-init.js';
// ── "DELETE WORK-STREAM" (v3.75.0) ─────────────────────────────────────────
// The confirm card's words, the one typed-confirmation predicate and the
// outcome sentence. A DOM-free module so its suite imports the real builders
// (scripts/test-work-stream-delete.js); this file owns the state, the two
// requests and the listeners.
import { wsDeleteCardHtml, wsDeleteConfirmMatches, wsDeleteCanSubmit, wsDeleteBody, wsDeleteOutcomeText } from './ws-delete.js';
// v3.77.0 — step 5 "Setup": the words live in a DOM-free module (its suite
// imports the real builders); this view owns the state, the request and the
// listeners. See views/setup-step.js for the six-rules walk-through.
// v3.78.0: rebuilt — to-fix notes, "+ Add an agent app" through the shared listbox,
// the Handoffs table's parts, and a tool's evidence in the right-hand reader.
import {
  openInAgentContent, setupCheckIsStale, CUSTOM_TOOL_VALUE, fileReaderContent, machineNamesOf,
  hooksWord as hooksWordOf, effectiveFile as effectiveFileOf,
} from './setup-step.js';
// v4.17.0 (owner A26): one word for the machine — "this computer", never
// "this Mac" (the app runs on macOS, Windows and Linux).
const thisMachine = () => 'computer';
// v4.17.0 (owner A8, storyboard s01–s08): "pages show, Setup does" — every
// setup press on this page is ONE door into Setup (views/projects/doors.js),
// handed to `openSetupAt` by ONE document listener (door-wire.js).
import { needFix, classOfNeed, commitNeed, projectTarget, FIX_IN_SETUP, projectRowState, statusDoor, stateFix } from './projects/doors.js';
import { wireSetupDoors, openSetupAt } from './projects/door-wire.js';
import { projectMark, needClass } from '../shared/project-mark.js';
// v4.17.1 (UI2, C3/C5, pictures 07a/07b): Setup's ONE answer — the sidebar's word per project and the agents page.
import { setupLeftNow, onSetupOverview } from './setup/wire.js';
import { commitOf } from './setup/left.js';
import { projectMenu, onProjectChanged } from '../shared/project-actions.js';
import { routeOf } from '../shared/route.js';
import { runsInWords } from '../shared/harness-pick.js';
import { cachedCatalogue, loadCatalogue } from './harness-catalogue.js';
// ── THE PROJECTS PAGE (phase 2, 2026-11-27) ─────────────────────────────────
// The page's words are decided in views/projects/model.js and drawn from the
// shared kit in views/projects/page.js; this view gathers its state into them.
import {
  projectPage, agentsPanel, harnessDrawerBody, instructionsDrawerBody, noteDrawerBody, everySaveDrawerBody,
  saveDrawerBody, olderDrawerBody, COPY_INSTRUCTIONS,
} from './projects/page.js';
import {
  statusSentence, newestScope, harnessRows, thisComputerNames, nowNotices, connectChecklist, connectionNotice,
  continuePrompt, nowCardRead, routeNoteNotices, needsItems, harnessPicks, surfacesOf, harnessState, harnessDoor,
  instructionFiles, wrongPlaceMessage, instructionsCountLine, needTitle, monogram, skillsFolders,
  harnessDrawerModel, needShortLine, needOpens, plainSteps, reasonWordOfItem,
} from './projects/model.js';
import {
  harnessGrid, computerNameMap, computerLabel, toolInUse, saveDrawerModel, olderHandoffsModel, olderLine,
  everySaveSum, savesOf, saveWho, fullDate, savedNotedLine,
} from './projects/model.js';
import { LATEST_HANDOFF, EARLIER_WORK, EVERY_SAVE } from '../shared/words.js';
// v4.13.0 (N-14…N-17): What they read is ONE mounted tab (package P4). This
// view hands it the kit panel's slot and the shell's primitives; it owns its
// fetches, drawers, re-read and selection (views/projects/read-wire.js).
import { mountWhatTheyRead } from './projects/read-wire.js';
// v4.18.0 (contract §6/§7): THE TASKS TAB — while orchestration is on, the
// first tab (id `now`) reads "Tasks" and draws views/projects/tasks.js from
// GET …/tasks; tasks-wire.js owns that read, its re-reads and the Board's slide.
import { tasksModel, tasksSentence, taskDrawerParts, planDrawerBody, replyPrompt, mergedPrompt } from './projects/tasks.js';
import { panelModel, pastModel, noPastWords, filtered, filterWord, goalPrompt, mergedWhen, refName, roleWords } from './projects/panel.js';
import { taskWay, tookWords } from './projects/timeline.js';
import { shortAt } from './projects/moments.js';
import { taskTrail } from './projects/handoff-view.js';
import { planReader, wholePlanBtn } from './projects/plan-view.js';
import { createTasksStore, createBoardFlip, createPlanHistory, planStops, stepsAround, wirePanel, drawFlow, openTaskPr } from './projects/tasks-wire.js';
import { createTeamPage, TEAM_DRAWERS } from './projects/team-wire.js';
// v4.13.0 fix round (audit F4): ONE snooze rule everywhere — a need snoozed on
// Home is grey here too (out of the ◆ counts, still said), by the same rule and item.
import * as SNOOZE_RULE from '../shared/needs-snooze-rule.js';
import { reasonId as snoozeReasonId, fmtBackDay, leftRow } from './home/model.js';
import { pictureModel as rdPictureModel } from './projects/read-model.js';
import { drawerContent } from '../shared/drawer.js';

import { infoTip as kitInfoTip } from '../shared/button.js';
import { thisComputerLine, wireThisComputerLine } from '../shared/computer-name.js';

import { wireRows } from '../shared/row.js';
import { wireTable } from '../shared/table.js';
import { notice } from '../shared/notice.js';
import { marker as kitMarker } from '../shared/status.js';

// v4.11 (harness setup, owner D1 · D2 · D10): "Which do you use?" with search,
// the shared cached catalogue, and the cross-link to Your brain's chat door.

// v4.2.0 fix (e2e A, confusion 7): a computer is shown by its NAME, never its folder id.
import { machineDisplayName } from '../shared/machine-name.js';
// v3.99.2: plain-language errors. A failed request on this page becomes the
// plain sentence (a string in state, as before) with its technical detail
// remembered beside it, and every place that shows the sentence shows the
// "Technical detail (for support):" line under it (never behind a chevron).
// The Context page's reading rule for a failed request (`failText`: `message`
// before a bare code word in `error`) and its three small helpers live in
// shared/foundations-init.js, shared with the documents panels.
import { plainError } from '../shared/net.js';
import { writeClipboard, markCopied } from '../shared/copy.js';
import { failText, supportOf, errorLines } from '../shared/foundations-init.js';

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
// Journal page sizes. The store clamps journalLimit to [1, 50] itself
// (MAX_JOURNAL_ENTRIES); these are just the two steps this view offers, and
// the store stays the authority on the ceiling.
const JOURNAL_PAGE = 10;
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
    // v3.77.0 — step 5 "Setup": GET /api/setup/projects/:domain/:project for
    // ONE project, `{domain, project, data, error, loading}`. Asked for after
    // the paint, on project open and on "Check again" — never polled.
    setup: null,
    // v3.70.0: this computer's window and harness (GET /api/config/
    // context-window), the inline editor for a custom window / exact harness,
    // a write in flight, a refusal (persistent), and the budget being
    // previewed from the picker.
    ctxSettings: null,

    projectFilter: '',
    nowDetail: null,
    nowWant: null,
    nowFetching: null,
    nowFailed: null,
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
  // The confirm card of Delete this handoff (v3.75.0): a poll repaints the page while the
  // person types the name, so the field and both buttons come back.
  'mem-ws-del-input', 'mem-ws-del-go', 'mem-ws-del-no', 'mem-ws-del-dismiss',
  'mem-ws-active', 'mem-new-project', 'mem-fnd-to-domains',
];

// Where focus goes when the exact control did not come back. "Show more" is
// the case that matters: expanding the journal REMOVES the button (there is
// no more to show), so restoring by id alone would drop focus every time it
// worked. The journal's own summary is the nearest stable thing the user was
// just inside.
const FOCUS_FALLBACK = {
  // Keep it and Dismiss remove themselves: the handoff they were about is where the keyboard
  // lands; a finished Delete is replaced by its outcome, whose Dismiss is next.
  'mem-ws-del-no': '#prj-now-h',
  'mem-ws-del-dismiss': '#prj-now-h',
  'mem-ws-del-go': '#mem-ws-del-dismiss',
};

// Same mount-token discipline as chat.js / domains.js / sync.js: captured as
// a local BEFORE the first await in every async function and threaded
// through, never re-derived afterwards. A boolean cannot distinguish "still
// mounted" from "REmounted", which is the case that actually bites.
let myMountToken = 0;
/** v4.18.0: the Tasks reads (one per project) and the Board's one motion. */
const tasksStore = createTasksStore({
  onChange: (d, p) => { if (typeof render === 'function' && isCurrentMount(myMountToken) && state.activeDomain === d && state.activeProject === p) { render(myMountToken, 'idle'); if (typeof refreshPrjDrawer === 'function') refreshPrjDrawer(myMountToken); } },
  wanted: () => (state.activeDomain && state.activeProject && typeof document !== 'undefined' && document.querySelector && document.querySelector('.prj-page') ? { domain: state.activeDomain, project: state.activeProject } : null),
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
  // The minute, not the millisecond: a quiet page must not move by a hair at each reading.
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
  return panelModel(tr, m, { now: i.now, held: i.held, past: i.past, since: i.since, keptFrom: i.keptFrom });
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
  return tasksModel(tr, { domain: state.activeDomain, project: state.activeProject });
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
let offLeft = null;
let leftSig = '';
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
    // v4.17.1 (UI2): Setup's one answer changed — the sidebar's words and the page follow it.
    leftSig = '';
    offLeft = typeof onSetupOverview !== 'function' ? null : onSetupOverview(() => {
      if (!isCurrentMount(mountToken)) return;
      let sig = '';
      try { const L = setupLeftNow(); sig = L && L.known ? JSON.stringify([L.projects.map((l) => [l.key, l.word]), L.agents.map((l) => [l.key, l.word, l.facts]), L.toCommit]) : ''; } catch { sig = ''; }
      if (sig === leftSig) return;
      leftSig = sig;
      render(mountToken);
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
      if (offLeft) { offLeft(); offLeft = null; }
      prjUnmountWhatTheyRead();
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
 * WHAT THE SCREEN CURRENTLY SAYS, as a comparable string: a poll repaints only when this moved.
 *
 * Built from the RENDERED words, not the raw fields: an age is folded through `formatAge`, so a row
 * that went from 59 s to 61 s changes it and one that went from 300 s to 320 s does not. Everything a
 * later read brings to the page must be in it (the handoffs, the documents, the capture reading, the
 * start's measurement, the list on the left): a guard that cannot see a part of the page leaves that
 * part stale. The Tasks, Setup's answer and the computers have their own change checks and paint themselves.
 */
function screenSignature() {
  const pr = state.projectRead;
  const ageOf = (row) => formatAge(effectiveSave(row).seconds);
  const scopes = pr && Array.isArray(pr.scopes) ? pr.scopes : null;
  const cur = state.detail && state.detail.current && state.detail.current.present ? state.detail.current : null;
  const brief = pr && pr.brief && pr.brief.present ? pr.brief : null;
  const fnd = pr && pr.foundations && typeof pr.foundations === 'object' ? pr.foundations : null;
  const cap = state.capture && state.capture.domain === state.activeDomain && state.capture.project === state.activeProject ? state.capture : null;
  const ss = state.sessionStart && state.sessionStart.domain === state.activeDomain && state.sessionStart.project === state.activeProject ? state.sessionStart : null;
  return JSON.stringify([
    state.activeDomain, state.activeProject, state.staleWrite, state.indexError, state.scope, state.machine,
    // `main` on two computers is two handoffs: every pair is in it, in the store's order.
    scopes && scopes.map((s) => [s && s.scope, (s && s.machine) || null, (s && s.headline) || null, ageOf(s), (s && s.harness) || null,
      s && s.harnessShared === true ? (s.harnesses || []).join('|') : null]),
    cur && [ageOf(cur), effectiveSave(cur).source, cur.lastSaveKind || null, (cur.text || '').length],
    brief && [brief.updatedAt || null, (brief.text || '').length],
    pr && [pr.knowledgeDomains || null, pr.readingBudgetBytes === undefined ? null : pr.readingBudgetBytes],
    fnd && [fnd.manifestError || null, (Array.isArray(fnd.orphanFiles) ? fnd.orphanFiles.length : 0),
      (Array.isArray(fnd.documents) ? fnd.documents : []).map((d) => [d && d.slug, (d && d.title) || null, (d && d.bytes) || 0, d && d.readFirst === true, d && d.hidden === true, (d && d.updatedAt) || null])],
    cap && [cap.error || null, cap.data && cap.data.note || null, cap.data && cap.data.totals || null],
    ss && [ss.error || null, ss.data && ss.data.bytes ? [ss.data.bytes.mcp, ss.data.bytes.hook] : null, ss.data && ss.data.budget ? [ss.data.budget.bytes, ss.data.budget.source] : null],
    state.ctxSettings ? [state.ctxSettings.contextWindowTokens, state.ctxSettings.harnessEstimateTokens] : null,
    state.projects.map((p) => [p.domain, p.project, p.hasBrief, p.scopeCount > 0, p.headline || null, projectMetaLine(p)]),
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
  // v4.23.0: the tabs are gone; an address that names one lands where its content is.
  if (opts && (opts.tab === 'agents' || opts.tab === 'kit')) pendingNeedsFocus = { domain: d, project: p, panel: opts.tab };
}

/** C-14: a project to open at what needs the person (or at a panel), once. */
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
  const key = keyOf(domain, project);
  const changed = state.activeDomain !== domain || state.activeProject !== project;
  state.activeDomain = domain;
  state.activeProject = project;
  // v4.16.1: Setup's Agents' brain section follows the project chosen here.
  if (changed && typeof document !== 'undefined' && typeof CustomEvent === 'function') { try { document.dispatchEvent(new CustomEvent('curator:viewed-project')); } catch { /* never blocks */ } }
  lastOpened = { domain, project };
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
  // ── THE HONESTY METER'S FIGURES, ASKED FOR BEFORE THE FIRST PAINT (v3.63.0) ──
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
  // is saved. Its replacement is a control of the header that is always there,
  // never <body>.
  if (!el && fs.alt) { try { el = document.querySelector('#view-root ' + fs.alt); } catch { el = null; } }
  if (!el) { try { el = document.querySelector('#view-root #prj-setup'); } catch { el = null; } }
  if (el && typeof el.focus === 'function') {
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
    // The node that holds focus now is the one "left" is judged by.
    if (document.activeElement === el) fs.el = el;
    if (el.tagName === 'INPUT' && el.type === 'text' && typeof el.setSelectionRange === 'function') {
      try { const n = String(el.value || '').length; el.setSelectionRange(n, n); } catch { /* ignore */ }
    }
  }
}

const ACTIVE_TIERS = ['live', 'recent', 'today'];
function isActiveAge(secs) {
  return ACTIVE_TIERS.includes(freshnessTier(secs));
}

/**
 * WHAT THE LIST'S GROUPING DEPENDS ON, AS ONE STRING (v3.76.0, truth audit F4).
 * Active/Idle is a function of the CLOCK, not only of the data: a project saved
 * 23 h 59 min ago crosses into Idle with no new save anywhere. The tick compares
 * this against the value taken at the last sidebar paint and repaints the list
 * only when it moved — at most a few times a day, never once a second.
 */
export function sidebarBandSignature(projects, now = Date.now()) {
  return (Array.isArray(projects) ? projects : []).filter(Boolean)
    .map((p) => p.domain + '/' + p.project + ':' + (isActiveAge(effectiveSave(p, now).seconds) ? 'A' : 'I')).join('|');
}

/** From this many projects on the list has a search field, a group of those that need you, and a short Idle group. */
export const LONG_LIST = 12;
/** How many idle projects a long list shows before "N more". */
export const IDLE_SHOWN = 3;
/**
 * THE LIST (v4.23.0, pictures 2 and 3): a name, its domain's colour, and the ONE thing it asks for; what works is quiet.
 * Those that need you come first: in a group of their own in a long list, else at the top of Active and of Idle. Inside
 * that, the order is the domains', then the index's, never the newest save's: no row moves because an agent saved.
 *   o = { markOf(p) → HTML, doorOf(p) → HTML, menuOf(p) → HTML, needs(p) → bool, long, allIdle }
 * The colour is the domain's RECORDED slot (`identityMap`, GET /api/domains), never a list position; until it has
 * arrived there is no dot.
 */
export function renderProjectGroups(projects, activeDomain, activeProject, identityMap, o = {}) {
  const rows = (Array.isArray(projects) ? projects : []).filter(Boolean);
  const identity = identityMap && typeof identityMap === 'object' && !Array.isArray(identityMap) ? identityMap : {};
  const domains = [...new Set(rows.map((p) => String(p.domain)))];
  const call = (fn, p) => (typeof fn === 'function' ? fn(p) || '' : '');
  const list = rows.map((p, i) => ({ p, i, d: domains.indexOf(String(p.domain)), need: typeof o.needs === 'function' && o.needs(p) === true, live: isActiveAge(effectiveSave(p).seconds) }))
    .sort((a, b) => Number(b.need) - Number(a.need) || a.d - b.d || a.i - b.i);
  const rowHtml = ({ p }) => {
    const active = p.domain === activeDomain && p.project === activeProject;
    const has = p.scopeCount > 0 || p.hasBrief;
    // v4.19.0 (F18): a state with a press of its own stands beside the row's button; every other mark sits in the row.
    const door = call(o.doorOf, p);
    return renderSidebarRow({
      alias: 'mem',
      // v4.20.0 (F62): the project's ··· menu stands last, in a place of its own: no row moves when it shows.
      asideHtml: door + call(o.menuOf, p),
      id: 'mem-row-' + String(p.domain + '--' + p.project).replace(/[^A-Za-z0-9_-]/g, '_'),
      name: p.project,
      dotClass: Object.prototype.hasOwnProperty.call(identity, p.domain) ? identitySlotClass(identity[p.domain]) : '',
      badgesHtml: door ? '' : call(o.markOf, p),
      active, ariaCurrent: active,
      stateClass: has ? '' : 'mem-row-quiet',
      data: { 'mem-domain': p.domain, 'mem-project': p.project },
    });
  };
  const group = (name, part, moreHtml = '') => renderSidebarGroup({ eyebrow: o.long && part.length ? name + ' · ' + fmtCount(part.length) : name, alias: 'mem',
    rowsHtml: (moreHtml ? part.slice(0, IDLE_SHOWN) : part).map(rowHtml).join('') }) + moreHtml;
  const need = o.long ? list.filter((x) => x.need) : [];
  const rest = o.long ? list.filter((x) => !x.need) : list;
  const idle = rest.filter((x) => !x.live);
  // The open project is never behind "N more".
  const open = idle.findIndex((x) => x.p.domain === activeDomain && x.p.project === activeProject);
  const cut = o.long && o.allIdle !== true && idle.length > IDLE_SHOWN + 1 && open < IDLE_SHOWN;
  return group('Need you', need) + group('Active', rest.filter((x) => x.live))
    + group('Idle', idle, cut ? '<p class="prj-idle-more">' + linkButton({ label: fmtCount(idle.length - IDLE_SHOWN) + ' more', attrs: { id: 'mem-more-idle' } }) + '</p>' : '');
}

/**
 * A LIST ROW'S ONE MARK: what the project asks for, or nothing (what works is quiet). Setup's ONE word for it when its
 * answer knows this project (v4.17.1), raised by a need only its page can answer (projectRowState); a bare ◆ for Needs
 * you, whose rows are on the page. Before Setup has read this computer: the ◆ of shared/project-mark.js.
 */
function prjSidebarMark(p) {
  if (!p) return '';
  const st = prjRowState(p);
  if (st) return st.markKind === 'ready' ? '' : kitMarker(st.markKind || 'off', { word: st.word, solo: st.word === 'Needs you' });
  const mk = prjMarkOf(p);
  return mk && mk.kind === 'needs' ? kitMarker('needs-you', { solo: true }) : '';
}
/** Does this project need the person? Then it comes first. */
function prjNeedsPerson(p) {
  const st = p ? prjRowState(p) : null;
  if (st) return st.markKind === 'needs-you' || st.markKind === 'error' || st.word === 'Folder not set';
  const mk = p ? prjMarkOf(p) : null;
  return !!mk && mk.kind === 'needs';
}

/** The row's ONE state: Setup's line, raised by a need only the project's page can answer (its page lists both). null while Setup has not read this computer. */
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
  // Needs you itself opens the project, where the needs are; a state with ONE fix (Set folder, Commit, Update) is its press.
  return st && st.word !== 'Needs you' ? statusDoor(p.domain, p.project, st, prjSidebarMark(p)) : '';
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
  // From LONG_LIST projects on: a search over the names of projects and domains.
  const long = state.projects.length >= LONG_LIST;
  const q = long ? String(state.projectFilter || '').trim().toLowerCase() : '';
  const listed = q ? state.projects.filter((p) => p && (String(p.project) + ' ' + String(p.domain)).toLowerCase().includes(q)) : state.projects;
  const find = long
    ? '<div class="prj-sidebar-filter"><input type="search" class="prj-search" id="prj-filter" placeholder="Find a project"'
      + ' aria-label="Find a project" autocomplete="off" value="' + escapeHtml(state.projectFilter || '') + '"></div>' : '';
  const rows = find + (listed.length ? renderProjectGroups(listed, state.activeDomain, state.activeProject, state.domainIdentity, {
    markOf: prjSidebarMark, doorOf: prjSidebarDoor, needs: prjNeedsPerson, long, allIdle: !!q || state.sidebarAllIdle === true,
    menuOf: (p) => projectMenu({ domain: p.domain, project: p.project, place: 'list' }) }) : renderDescription('No project has “' + (state.projectFilter || '').trim() + '” in its name.'));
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

function prjHereName() {
  const n = prjComputerNames();
  return n && n.here ? n.here.name : null;
}

/**
 * v4.13.0 (N-10, CONTRACT §1.9) — THE SAVES WINDOW of the open project:
 * GET …/saves?days=7|30|all, read when a panel that shows saves opens (v4.23.0:
 * the page itself draws none), once per (project, range, newest save). Integrated: P1's route is the only source (the capture
 * fallback P3 drew while the route 404'd is gone — it was never tested). A
 * re-read for a newer save keeps the last answer for the same project and
 * range on screen until it lands (no skeleton, no shift: e2e-projects R4).
 */
const savesByKey = new Map();
const lastSaves = new Map();
const savesPairKey = () => [state.activeDomain, state.activeProject, prjDays()].join('\n');
const SAVES_LIMIT = 500;
/** The range Every save shows: the week, until another is pressed (this page's memory only). */
const prjDays = () => (state.handoffDays === 30 || state.handoffDays === 'all' ? state.handoffDays : 7);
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
      if (prjDrawerOpen && ['save', 'older', 'history', 'task'].includes(prjDrawerOpen.kind)) refreshPrjDrawer(token);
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
/**
 * THE SAVES A PANEL CAN OPEN, by press key: a row of Earlier work ("o0-2") or of
 * Every save ("e17"). Rebuilt when one of those panels is drawn.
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
function prjIndexSaves(resp, older) {
  const idx = new Map();
  const r = savesOf(resp);
  if (r) r.saves.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).forEach((s, i) => idx.set('e' + i, [s]));
  for (const g of (older && older.groups) || []) for (const row of g.rows) idx.set(row.key, [row.save]);
  prjSaveIndex = idx;
}
/** Earlier work, each row with the press key and the save behind it. */
function prjOlder(resp) {
  const older = resp ? olderHandoffsModel(resp, { machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName(), pro: true }) : { total: 0, groups: [] };
  older.groups.forEach((g, gi) => g.rows.forEach((r, ri) => {
    r.key = 'o' + gi + '-' + ri;
    r.save = { at: r.at, stream: r.stream, machine: r.machine, kept: 'full', headline: r.title === g.who ? '' : r.title, label: g.who };
  }));
  return older;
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

/** The last handoff's card (page.js lastHandoffHtml): who, where, when, and its text once it is read. */
function prjLast(newest, nd, cur) {
  const at = (cur && cur.writtenAt) || (newest && newest.writtenAt) || null;
  const who = (newest && (newest.harnessLabel || newest.harness)) || harnessOf(nd) || '';
  const computer = nd && nd.machineIsThisMachine === true ? (prjHereName() || 'this ' + thisMachine())
    : newest && newest.machine ? prjMachineName(newest.machine) : '';
  const eff = effectiveSave(cur || newest);
  return {
    by: [who, computer, (eff && eff.at && shortAt(eff.at)) || (at && shortAt(at)) || formatAge(eff.seconds)].filter(Boolean).join(' · '),
    text: cur ? splitHandoffPreamble(cur.text || '').body : null,
    headline: (newest && newest.headline) || '',
    md: renderMarkdown,
    targetId: 'mem-ws-active',
  };
}

/** An agent of this project that cannot connect on this computer: Setup's own red line, with its door (picture 2 of 2026-12-22). */
function prjCantWork(data) {
  let L = null;
  try { L = setupLeftNow(); } catch { L = null; }
  const mine = new Set(((data && data.tools) || []).filter((t) => t && toolInUse(t) !== false).map((t) => t.id));
  return (L && L.known && Array.isArray(L.items) ? L.items : []).filter((i) => i && i.level === 'red' && i.kind === 'agent' && mine.has(String(i.key).replace(/^[a-z]+:/, '')))
    .map((i) => { const row = leftRow(i); return { id: 'red:' + i.key, tool: String(i.key).replace(/^[a-z]+:/, ''), icon: 'harness', reason: row.title, detail: row.detail, fix: { label: FIX_IN_SETUP, attrs: { 'data-setup-door': JSON.stringify(row.fix.door) } } }; });
}

/** A way this project's text travels that is broken (a token GitHub refused, a computer no longer kept in step): said on the page, with its door. */
function prjWaysHtml() {
  const t = prjTravel();
  return (t && Array.isArray(t.lanes) ? t.lanes : []).filter((l) => l && l.state === 'broken').map((l) => {
    const said = String((l.words && (l.words.simple || l.words.pro)) || (typeof l.words === 'string' ? l.words : '')).replace(/ · Fix in Setup$/, '');
    return notice({ tone: 'attention', title: said || 'This project does not reach your other computers.', ...(l.fix ? { actions: [{ label: FIX_IN_SETUP, attrs: { 'data-setup-door': JSON.stringify(l.fix) } }] } : {}) });
  }).join('');
}

/** THE PAGE'S MODEL (page.js projectPage), everything below its header. */
function prjNowModel(read) {
  const scopes = Array.isArray(read.scopes) ? read.scopes : [];
  const newest = newestScope(scopes, prjSeconds);
  const nd = prjNewestDetail(newest);
  const d = state.detail;
  const cur = nd && nd.current && nd.current.present ? nd.current : null;
  const readonly = !!(d && d.readonly) || !!read.readonly;
  const onThis = (x) => !!x && x.domain === state.activeDomain && x.project === state.activeProject;
  const s = setupFor();
  const data = s && s.data;
  const word = thisMachine();
  const m = {
    // v4.18.0 (P13): how a complete save was normalised is said in that save's panel, never here.
    notices: prjNowSplit(read).rest.slice(),
    error: state.detailError && !nd ? state.detailError : null,
    red: prjCantWork(data),
    deleteHtml: (!readonly && onThis(state.wsDelete) ? wsDeleteCardHtml(state.wsDelete) : '')
      + (onThis(state.wsDeleteOutcome)
        ? '<div class="mem-wsdel-outcome" role="status"><span>' + escapeHtml(state.wsDeleteOutcome.text) + '</span>'
          + '<button type="button" class="btn btn-ghost btn-xs" id="mem-ws-del-dismiss">Dismiss</button></div>'
        : ''),
    waysHtml: prjWaysHtml(),
    knowNotices: prjKnowNotices(read),
    foot: prjFoot(data, s),
  };
  m.needs = prjNeeds(read);
  m.snoozedHtml = prjSnoozedLineHtml();
  // One thing said once: an agent that can't work is not a need of the amber list too.
  const cant = new Set(m.red.map((x) => x.tool));
  if (cant.size) m.needs = m.needs.filter((n) => !(n.tool && cant.has(n.tool) && classOfNeed(n, prjReasonWord(n, data)) === 'connect'));
  if (s && s.error && !data) m.notices.push({ tone: 'info', title: 'Could not check this ' + word + '.', line: String(s.error) });
  if (!scopes.length) { m.rail = prjFirstRail(data); return m; }
  // Owner Q2: once something was saved, "Folder not set" is a quiet line, not a need: out of the list and out of the count, its door stays.
  m.folderQuiet = m.needs.find((n) => n && n.rawId === 'folder') || null;
  if (m.folderQuiet) m.needs = m.needs.filter((n) => n !== m.folderQuiet);
  if (nd && nd.current && !nd.current.present) m.notices.push({ tone: 'info', title: nd.message || 'Nothing has been saved under this name on this computer yet.' });
  else if (state.nowFailed && state.nowFailed.key === activeKey()) m.notices.push({ tone: 'error', title: 'The newest handoff could not be read.', line: state.nowFailed.error });
  m.last = newest ? prjLast(newest, nd, cur) : null;
  if (m.last && !cur && (nd || (state.nowFailed && state.nowFailed.key === activeKey()))) m.last.text = '';
  return m;
}

/** Files in the documents folder that no list entry names: said where the documents stand. */
function prjKnowNotices(read) {
  const facts = foundationsFacts(read);
  if (!facts || !facts.orphanFiles || !facts.orphanFiles.length || facts.manifestNewer) return [];
  const n = facts.orphanFiles.length;
  return [{ tone: 'attention', title: n + ' file' + (n === 1 ? ' is' : 's are') + ' in the documents folder with no manifest entry.',
    line: facts.orphanFiles.slice(0, 3).join(', ') + ' — the manifest is written last, so a save that was interrupted leaves the document behind rather than an entry pointing at nothing.' }];
}

/** The two lines at the foot: which agent can continue here, and how much they read. */
function prjFoot(data, s) {
  const picks = data ? harnessPicks(data, { machineWord: thisMachine() }) : [];
  const can = picks.filter((p) => p.kind === 'ready' && !(s && s.keptAt && s.loading)).length;
  const ss = sessionStartFor();
  const pic = ss && ss.data ? rdPictureModel({ ss: ss.data, settings: state.ctxSettings || null }) : null;
  return {
    canContinue: 'Which agent can continue here: ' + (!data ? (s && s.error ? 'not checked' : 'checking…') : s && s.keptAt && s.loading ? 'checking…' : picks.length ? fmtCount(can) + ' of ' + fmtCount(picks.length) : 'none yet'),
    howMuch: 'How much they read: ' + (pic ? pic.share.replace('.0%', '%') + ' of their memory' : ss && ss.error ? 'not measured' : 'measuring…'),
  };
}


/** WHICH AGENT CAN CONTINUE HERE — the model for agentsPanel, the panel behind the foot's first line. */
function prjAgentsModel() {
  const s = setupFor();
  const data = s && s.data;
  const word = thisMachine();
  const rest = [];
  const items = data ? needsItems(data, { pro: true, machineWord: word, rest, hereName: prjHereName() }) : [];
  const folderNeed = items.some((x) => x && x.id === 'folder');
  const conn = connectionNotice(prjCapture());
  const files = data ? instructionFiles(data) : [];
  const domain = state.activeDomain;
  const project = state.activeProject;
  // v4.19.1 (F47): every state word with a fix is its own door into Setup (model.js, views/projects/doors.js).
  const grid = data ? harnessGrid(data, { machineWord: word, pro: true, names: prjComputerNames() }) : null;
  // F40: while the project is orchestrated, each row says whether it plans or builds, and where.
  const tr = prjTasksResp();
  if (tr && grid && Array.isArray(grid.rows)) {
    const ids = grid.rows.map((r) => r.id);
    grid.rows = grid.rows.map((r) => { const w = roleWords(tr, r.id, ids); return w ? { ...r, sub: [w, r.sub].filter(Boolean).join(' · ') } : r; });
  }
  const routes = prjRouteFacts();
  return {
    machineWord: word,
    hereName: prjHereName(),
    grid,
    routes: !!routes,
    files: files.map((f) => ({ name: f.name, kind: f.kind, word: f.word, readers: f.readers, door: stateFix(f.word, { domain, project, part: 'instructions' }), route: routes && routes[f.name] ? routeOf(f, routes[f.name]) : null })),
    folderNeed,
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
 * v4.17.0 (r2, contract §3.6): the ways the open project travels, for the one thing the
 * page says of them, a broken one (prjWaysHtml) —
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
  const items = needsItems(data || null, { pro: false, machineWord: thisMachine(), extra: now.concat(kit), hereName: prjHereName(), names: prjComputerNames() });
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
 *  Each press opens its panel (the documents, or Change window or budget…); the
 *  start's size is read-model.js's picture, the same arithmetic its panel draws. */
function prjKitNeeds(read) {
  const out = [];
  const readonly = !!(state.detail && state.detail.readonly) || !!(read && read.readonly);
  const facts = foundationsFacts(read);
  const budgetSentence = foundationsBudgetWarning(facts);
  if (budgetSentence) {
    out.push({ id: 'kit:docs-over', icon: 'markdown', reason: 'The always-read documents are over their budget.', detail: budgetSentence,
      fix: readonly ? { label: 'See the documents', attrs: { 'data-prj-act': 'documents-open' } } : { label: 'Choose documents', attrs: { 'data-prj-act': 'documents-open' } } });
  }
  const ss = sessionStartFor();
  const pic = ss && ss.data ? rdPictureModel({ ss: ss.data, settings: state.ctxSettings || null }) : null;
  if (pic && pic.overLine) {
    out.push({ id: 'kit:over', icon: 'clock', reason: pic.overLine, detail: pic.shareLine,
      fix: { label: 'Change window or budget', attrs: { 'data-prj-act': 'budget-open' } } });
  }
  return out;
}

// ═══ WHAT THEY KNOW AT THE START — the seam (v4.13.0; on the page since v4.23.0) ═══
//
// The tiles are ONE element this view never draws into: a slot marked `data-morph-owned`, so a
// patched paint of the page (shared/morph.js) leaves the mounted tiles alone — focus and a pressed
// tile survive every poll. They are mounted once per (mount, project) and destroyed with the slot
// (another project, an earlier moment, the view left). Their readings are this view's own, handed
// in after each paint (prjSeedKnow), so opening a project asks for nothing twice.
let rdMount = null;

/** This view's readings, for the tiles and the panels behind them. */
function prjSeedKnow() {
  if (!rdMount) return;
  const ss = sessionStartFor();
  const tr = prjTasksResp();
  const spec = tr ? tr.spec || {} : null;
  rdMount.api.seed({ read: state.projectRead, ss: ss && ss.data, ssError: ss && ss.error, receivedAt: ss && ss.at, settings: state.ctxSettings || null,
    plan: tr ? { version: spec.present === true ? (Number.isInteger(spec.version) ? spec.version : 0) : null, tasks: spec.present === true && Number.isInteger(spec.version) ? (tr.tasks || []).filter((t) => t && t.state !== 'canceled').length : null } : null,
    notices: routeNoteNotices(ss && ss.data && ss.data.notes) });
}
/** Mount (or re-seat) the tiles in their slot; destroy them when the slot is gone. */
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
      openReader, isCurrentReader, isCurrentMount, showToast,
      openPlan: (back) => showPrjDrawer({ kind: 'spec', back }, myMountToken),
      onSettings: (x) => { state.ctxSettings = x; },
      // A write there (the brief, a document, a brain) is also this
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
    prjSeedKnow();
    return;
  }
  if (slot.firstChild !== rdMount.host || slot.childNodes.length !== 1) slot.replaceChildren(rdMount.host);
  prjSeedKnow();
}

function prjUnmountWhatTheyRead() {
  if (!rdMount) return;
  const m = rdMount;
  rdMount = null;
  try { m.api.destroy(); } catch (err) { console.warn('[projects] What they read did not close cleanly', err); }
  if (m.host && m.host.parentNode) m.host.parentNode.removeChild(m.host);
}

/** Open one of the panels behind the tiles, or the reading figures (the foot's line, a needs-you row's press). */
function prjOpenKit(kind, token) {
  prjMountWhatTheyRead(token);
  if (rdMount && rdMount.api && typeof rdMount.api.open === 'function') rdMount.api.open(kind);
}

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
  const s = setupFor();
  const domain = String(state.activeDomain || '');
  const project = String(state.activeProject || '');
  const tr = prjTasksResp();
  if (typeof loadPrjSnoozes === 'function') loadPrjSnoozes(myMountToken);
  const m = {
    title: project, domain, project,
    menuHtml: projectMenu({ domain, project, place: 'page' }),
    // v4.18.0 (Q3): while orchestration is on, the header says who plans and who builds.
    sentence: tr ? (tasksSentence(tr) || (read ? prjSentence(read) : '')) : read ? prjSentence(read) : '',
    checking: prjCheckingShown(s),
    asOf: s && s.keptAt && s.data ? 'as of ' + (fmtAge(s.keptAt) || 'earlier') : '',
    machineWord: thisMachine(),
    reading: !read,
    outcomeHtml: renderCopyOutcome(),
    error: state.detailError && !read ? state.detailError : null,
  };
  if (read) {
    Object.assign(m, prjNowModel(read));
    if (tr) {
      const e = tasksStore.get(state.activeDomain, state.activeProject);
      m.tasks = prjTasksModel(tr);
      m.panel = { ...prjPanelInput(tr, m.tasks), cantWork: new Set(m.red.map((x) => x.tool)) };
      m.tasksError = e && e.error ? e.error : null;
    }
  }
  return projectPage(m);
}

// ═══════════════════════════════════════════════════════════════════════════
// THE DRAWERS (P7-13: one pattern — kicker, title + ⓘ, marker + one line,
// a step rail where there are steps, grouped sections with route labels,
// one action per line, a short note, the footer)
// ═══════════════════════════════════════════════════════════════════════════

/** Which page drawer is open (repainted with the page), or null. */
let prjDrawerOpen = null;

/** One agent harness's drawer (P7-13, mockup e1). */
function harnessDrawer(toolId, w = {}) {
  const s = setupFor();
  const data = s && s.data;
  const t = data && (data.tools || []).find((x) => x && x.id === toolId);
  if (!t) return null;
  const word = thisMachine();
  // The words and states: model.js harnessDrawerModel.
  const dm = harnessDrawerModel(t, data, { machineWord: word, pro: true, hereName: prjHereName() });
  const cap = prjCapture();
  const t7 = cap && cap.savesByTool && Array.isArray(cap.savesByTool.tools) ? cap.savesByTool.tools.find((x) => x && x.id === toolId) : null;
  // Where it runs, and which of those places were found here (read once, after the drawer is drawn).
  const found = cachedCatalogue();
  const runs = runsInWords(surfacesOf(t, found ? Object.fromEntries(found.map((e) => [e.id, Object.fromEntries((e.surfaces || []).map((x) => [x.id, typeof x.detected === 'boolean' ? x.detected : null]))])) : null), { pro: true });
  if (!found && !state.prjCatalogueAsked) { state.prjCatalogueAsked = true; const tk = myMountToken; loadCatalogue().then((r) => { if (r && r.ok && isCurrentMount(tk)) refreshPrjDrawer(tk); }).catch(() => {}); }
  const facts = [
    ...(runs ? [{ k: 'Runs in', v: runs.replace(/^Runs in /, '') }] : []),
    { k: 'Project folder', v: data.repo && (data.repo.display || data.repo.path) ? (data.repo.display || data.repo.path) : 'not set' },
    { k: 'Saves · 7 days', v: t7 && Number.isInteger(t7.events) ? (cap.savesByTool.lowerBound ? 'at least ' : '') + fmtCount(t7.events) : '—' },
    { k: 'Hooks', v: 'optional · ' + hooksWordOf(t) },
    { k: 'Instruction file', v: effectiveFileOf(t) },
  ];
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
      end: backBtn(w).concat(dm.inPlace ? [{ kind: dm.inPlace.start ? 'primary' : 'secondary', label: 'Open this project in ' + dm.label, attrs: { 'data-setup-act': 'open-in-agent', 'data-tool': toolId } }]
        : repo ? [{ kind: 'secondary', label: 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': dm.file } }] : []),
    },
    returnFocusTo: 'mem-setup-tool-' + toolId,
  });
}

/** The project's instructions drawer (P7-8 / P7-14, mockup e2). */
function instructionsDrawer(w = {}) {
  const s = setupFor();
  const data = s && s.data;
  if (!data) return null;
  const files = instructionFiles(data);
  if (!files.length) return null;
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
    body: instructionsDrawerBody({ files, folder: repo, knownCopies: data.knownCopies, domain: state.activeDomain, hereName: prjHereName(), folderNeed: !(data.projectUse && data.projectUse.inUse === false) }),
    // v4.17.0 (A8): read-only; the state above is the door when a file or the folder needs you (v4.19.1).
    footer: { end: backBtn(w).concat(repo && there.length ? [{ kind: 'secondary', label: there.length > 1 ? 'Show the files' : 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': (old && old.present ? old.name : there[0]) } }] : []) },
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
      // v4.18.0 (P13): how the save was normalised, one quiet line, here and nowhere else.
      savedNote: savedNotedLine((cur || newest).lastSaveKind || null, (cur || newest).lastSaveNotes, true),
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
  maybeLoadSaves(myMountToken);
  const resp = prjSavesResp(state.projectRead);
  const r = savesOf(resp);
  prjIndexSaves(resp, null);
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
  const parts = taskDrawerParts(m, id, { resp: tr, handoff, md: renderMarkdown, whole: whole === true, trail: trail.trail, startedAt: trail.startedAt, way, past });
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
  return drawerContent({ kicker: 'plan', brain: 'agents', title: b.title, line: b.line, body: b.body, footer: { end: wholePlanBtn(m.spec) }, returnFocusTo: 'prj-goal' });
}
/** v4.21.1 (P9): the whole plan (SPEC.md), read only: opened from the Plan tile and from the goal's panel. */
function planTextDrawer() {
  const tr = prjTasksResp();
  if (!tr) return null;
  const p = planHistory.text(state.activeDomain, state.activeProject, String((tr.spec && tr.spec.sha256) || ''));
  return drawerContent({ brain: 'agents', ...planReader(p, { now: Date.now(), md: renderMarkdown }), returnFocusTo: 'rd-row-plan' });
}
/** Which agent can continue here: the agent harnesses on this and the other computers, and what they read here. */
function agentsDrawer() {
  return drawerContent({ kicker: 'agent harnesses', brain: 'agents', title: 'Which agent can continue here',
    infoHtml: kitInfoTip({ id: 'prj-harness-info', key: 'projects.harness' }),
    line: 'An agent harness is the app an AI agent runs in.', body: agentsPanel(prjAgentsModel()), returnFocusTo: 'prj-open-agents' });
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
  if (act === 'copy-goal' || act === 'copy-goal-next') { prjCopy(b, goalPrompt({ domain: state.activeDomain, project: state.activeProject, next: act === 'copy-goal-next', done: ((prjTasksResp() || {}).tasks || []).some((t) => t.state === 'done') }), 'Copied — paste it and finish its last sentence'); return true; }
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

/** EVERY SAVE: one row per save in the range, each opening it; the way to earlier work; where the files are. */
function historyDrawer() {
  const read = state.projectRead;
  if (!read) return null;
  maybeLoadSaves(myMountToken);
  const resp = prjSavesResp(read);
  const r = savesOf(resp);
  const older = prjOlder(resp);
  prjIndexSaves(resp, older);
  const list = r ? r.saves.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : [];
  const rows = list.map((s, i) => ({ key: 'e' + i, when: fullDate(s.at), sort: Date.parse(s.at) || null, who: saveWho(s),
    computer: prjIsHere(s.machine) ? (prjHereName() || 'this ' + thisMachine()) : prjMachineName(s.machine),
    headline: s.headline || '', kept: s.kept, name: s.stream }));
  const days = prjDays();
  const error = prjSavesError(read);
  const domain = String(state.activeDomain || '');
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || ''), brain: 'agents', title: EVERY_SAVE,
    infoHtml: kitInfoTip({ id: 'prj-dr-history-info', key: 'context.overview' }),
    line: (days === 'all' ? 'All saves' : 'The last ' + days + ' days') + ' · newest first',
    body: everySaveDrawerBody({ days, sum: resp ? everySaveSum(resp.totals, { pro: true, days }) : '', older: older.total ? { total: older.total, line: olderLine(older) } : null, rows,
      words: !r ? (error ? 'The saves could not be read. ' + error : 'Reading the saves…') : r.partial ? 'At least: only the newest saves were read — there may be more.' : '',
      path: domain ? domain + '/state/' + (state.activeProject === domain ? '' : state.activeProject + '/') : '' }),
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
  const opts = { machineName: prjMachineName, isHere: prjIsHere, hereName: prjHereName(), pro: true };
  const m = saveDrawerModel(one && one.ok && one.headline && !s.headline ? { ...s, headline: one.headline } : s, list, one, opts);
  if (m.text !== null) {
    const split = splitHandoffPreamble(m.text);
    m.text = split.body || m.text;
  }
  m.md = renderMarkdown;
  m.whole = w.whole === true;
  const read = state.projectRead;
  const readonly = !!(read && read.readonly);
  const all = savesOf(prjSavesResp(read));
  const isLatest = !!all && s.kept === 'full' && !all.saves.some((x) => Date.parse(x.at) > Date.parse(s.at));
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || '') + ' · a save', brain: 'agents',
    title: m.title,
    infoHtml: kitInfoTip({ id: 'prj-dr-save-info', key: 'context.memory' }),
    body: saveDrawerBody(m),
    footer: {
      start: m.kept === 'full' && !readonly && s.stream && !prjPanel().at ? [{ kind: 'destructive', label: DELETE_HANDOFF, asks: true, attrs: { 'data-ws-delete': s.stream, 'aria-label': DELETE_HANDOFF + ' (handoffs of “' + s.stream + '”)' } }] : [],
      end: backBtn(w).concat(isLatest ? [{ kind: 'primary', label: 'Copy “continue” prompt', attrs: { 'data-prj-act': 'copy-continue' } }]
        : [...(prjTasksResp() && !prjPanel().at ? [{ kind: 'secondary', label: 'See the tasks at that time', attrs: { 'data-prj-act': 'panel-at', 'data-at': s.at } }] : []), { kind: 'secondary', label: 'Open the latest handoff', attrs: { 'data-prj-act': 'save-latest' } }]),
    },
    returnFocusTo: 'prj-history-open',
  });
}

/** v4.13.0 (N-10) — OLDER HANDOFFS, grouped by agent harness. */
function olderDrawer(w = {}) {
  const read = state.projectRead;
  if (!read) return null;
  maybeLoadSaves(myMountToken);
  const resp = prjSavesResp(read);
  const older = prjOlder(resp);
  prjIndexSaves(resp, older);
  return drawerContent({
    kicker: 'Agents’ brain · ' + (state.activeProject || ''), brain: 'agents', title: EARLIER_WORK + ' (' + fmtCount(older.total) + ')',
    infoHtml: kitInfoTip({ id: 'prj-dr-older-info', key: 'context.memory' }),
    line: 'The latest handoff of earlier work, by agent harness',
    body: resp ? olderDrawerBody(older) : '<p class="prj-wait" aria-busy="true">Reading the saves…</p>',
    footer: { end: backBtn(w) },
    returnFocusTo: 'prj-history-open',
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

/** A panel opened from another one (a harness from the list of them, a save from Every save) leads back to it. */
const backBtn = (w) => (w && w.from ? [{ kind: 'secondary', label: 'Back', attrs: { 'data-prj-act': 'panel-back' } }] : []);

/** The drawer content for a `which`. */
function prjDrawerContent(w) {
  return w.kind === 'harness' ? harnessDrawer(w.key, w)
    : w.kind === 'agents' ? agentsDrawer()
    : w.kind === 'instructions' ? instructionsDrawer(w)
        : w.kind === 'note' ? noteDrawer(w)
          : w.kind === 'history' ? historyDrawer()
            : w.kind === 'save' ? saveDrawer(w)
              : w.kind === 'older' ? olderDrawer(w)
                : w.kind === 'task' ? taskDrawer(w.key, w.whole)
                  : w.kind === 'goal' ? planDrawer() : w.kind === 'spec' ? planTextDrawer()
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
  prjDrawerOpen = { kind: which.kind, key: which.key, pick: which.pick, whole: which.whole === true, from: which.from || null, back: back || null, epoch, lastBody: prjDrawerSig(content) };
  const root = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('reader-root') : null;
  if (!root) return;
  bindSetup(root, token);
  wireRows(root, (id) => {
    const s = String(id || '');
    if (s.startsWith('file:')) openSetupFileReader(s.slice(5), token).catch((err) => reportAsyncMountFailure(token, err));
    else if (s.startsWith('older:')) showPrjDrawer({ kind: 'save', key: s.slice(6), pick: 0, from: prjDrawerOpen && prjDrawerOpen.kind === 'older' ? 'older' : null, back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (s === 'older') showPrjDrawer({ kind: 'older', from: 'history', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (s.startsWith('harness:')) showPrjDrawer({ kind: 'harness', key: s.slice(8), from: 'agents', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (s.startsWith('instructions:')) showPrjDrawer({ kind: 'instructions', from: 'agents', back: prjDrawerOpen && prjDrawerOpen.back }, token);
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
  // Every save's range: 7 days · 30 days · All; focus stays on the chip.
  root.querySelectorAll('[data-kit-filter^="range-"]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-kit-filter');
    state.handoffDays = id === 'range-all' ? 'all' : Number(id.slice(6));
    showPrjDrawer({ kind: 'history', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    const again = document.querySelector('#reader-root [data-kit-filter="' + id + '"]');
    if (again) again.focus();
  }));
  // v4.13.0 (m5): one of several saves → that save, in the same drawer.
  root.querySelectorAll('[data-save-pick]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.getAttribute('data-save-pick'));
    if (!prjDrawerOpen || prjDrawerOpen.kind !== 'save' || !Number.isInteger(i)) return;
    showPrjDrawer({ kind: 'save', key: prjDrawerOpen.key, pick: i, from: prjDrawerOpen.from, back: prjDrawerOpen.back }, token);
    const again = document.querySelector('#reader-root [data-save-pick="' + i + '"]');
    if (again) again.focus();
  }));
  root.querySelectorAll('[data-prj-act]').forEach((b) => b.addEventListener('click', (e) => {
    const act = b.getAttribute('data-prj-act');
    if (teamPage.press(act, b, e)) { /* v4.19.0: accept, decline, give back, a held change */ }
    else if (act === 'copy-continue') prjCopy(b, continuePrompt(state.activeDomain, state.activeProject), 'Copied — paste it into your agent harness');
    else if (taskPress(act, b)) { /* v4.18.0: the task drawer's footer */ }
    else if (act === 'handoff-whole' && prjDrawerOpen) {
      // F52: the parts, or the whole text word for word, in the same drawer.
      showPrjDrawer({ ...prjDrawerOpen, whole: !prjDrawerOpen.whole }, token);
      const again = document.getElementById('prj-handoff-whole') || document.getElementById('prj-handoff-parts');
      if (again) again.focus();
    }
    else if (act === 'panel-back' && prjDrawerOpen && prjDrawerOpen.from) { showPrjDrawer({ kind: prjDrawerOpen.from, from: prjDrawerOpen.from === 'older' ? 'history' : null, back: prjDrawerOpen.back }, token); const t = document.getElementById('kit-drawer-title'); if (t) t.focus({ preventScroll: true }); }
    else if (act === 'plan-read') showPrjDrawer({ kind: 'spec', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'history-open') showPrjDrawer({ kind: 'history', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'save-latest') showPrjDrawer({ kind: 'note', back: prjDrawerOpen && prjDrawerOpen.back }, token);
    else if (act === 'show-edits') {
      // V-5 (a): the not / never line's one action opens the edits fold below it.
      const k = b.getAttribute('data-fold') || '';
      const d = [...root.querySelectorAll('details[data-fold-key]')].find((x) => x.getAttribute('data-fold-key') === k);
      if (d) { d.open = true; const s = d.querySelector('summary'); if (s) { s.focus(); if (typeof s.scrollIntoView === 'function') s.scrollIntoView({ block: 'nearest' }); } }
    }
  }));
  // The note's Delete: the confirm card is the page's (under the latest
  // note); the drawer closes and the card opens there, focus on it.
  // Audit m11: the confirm card is bound by bindWorkStreamDelete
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
        if (s.startsWith('save:')) showPrjDrawer({ kind: 'save', key: s.slice(5), pick: 0, from: 'history', back: prjDrawerOpen && prjDrawerOpen.back }, token);
      },
    });
  }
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
      'A project appears here when you make one, or the moment an agent saves a handoff.';
  const audience = 'A project is for work that outlives one conversation: a book, a research programme, a codebase.';
  // ── §8(e): THE PRESS MAKES THE MISSING THING (v4.22.0, B2 F4) ──────────
  // This is the one screen `renderMain` reaches only when `!state.activeProject`, so its button makes a
  // project (the New project flow). With no domain at all there is nowhere to put one: it says so first.
  return (
    '<div class="empty-card">' +
      '<div class="empty-title">' + title + '</div>' +
      renderDescription(body + ' ' + audience, { html: true }) +
      '<div class="mem-fnd-elsewhere">' +
        '<button type="button" class="btn btn-secondary btn-xs" id="mem-fnd-to-domains">' +
        (noDomains ? 'Create a domain' : 'New project') + '</button>' +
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

/** Step ④'s measurement, for the project on screen only. */
function sessionStartFor() {
  const ss = state.sessionStart;
  return ss && ss.domain === state.activeDomain && ss.project === state.activeProject ? ss : null;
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
  render(token, pressed ? undefined : 'idle');
  const s1 = setupFor();
  if (setupReader && isCurrentReader(setupReader.epoch) && s1 && s1.data) {
    if (setupReader.kind === 'file') openSetupFileReader(setupReader.key, token, true);
    // The folder sheet follows the new reading in place (its notices may change).
    else if (setupReader.kind === 'open') refreshOpenSheet(setupReader.key, s1.data, token);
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
  const c = openInAgentContent(data, toolId, { pro: true, word: thisMachine() });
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

async function setupCopy(text, title, line) {
  // D10: the pressed control answers (the page's "Copied ✓" face); only a refusal is a toast.
  const ok = await writeClipboard(text);
  if (!ok) {
    if (typeof prjFlashApply === 'function') { prjFlash = null; prjFlashApply(true); }
    showToast({ key: 'setup-copy', tone: 'danger', title: 'Could not copy', lines: [text] });
  }
}

/**
 * "OPEN THIS PROJECT IN ‹AGENT›" — the folder sheet, in the reader (Agents
 * setup, mockup (d)). Built from the reading on screen; its doors are the
 * setup listener's (copy, reveal, use the other copy, set the folder).
 */
function openInAgentReader(toolId, token) {
  const s = setupFor();
  const content = s && s.data ? openInAgentContent(s.data, toolId, { pro: true, word: thisMachine() }) : null;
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
  try {
    const { res, j } = await putRepoFolder(domain, project, p);
    if (!isCurrentMount(token)) return;
    if (!res.ok) { showToast({ key: 'setup-repo', tone: 'danger', title: 'The folder was not saved', lines: errorLines(failText(j, res.status, 'The repository folder was not saved.')) }); return; }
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
  root.querySelectorAll('[data-setup-act]').forEach((el) => {
    if (el.__setupBound) return;
    el.__setupBound = true;
    el.addEventListener('click', async () => {
      const act = el.dataset.setupAct;
      const domain = state.activeDomain;
      const project = state.activeProject;
      if (act === 'check') { maybeLoadSetup(token, true, true); return; }
      if (act === 'tool-open') { showPrjDrawer({ kind: 'harness', key: el.dataset.tool || '', back: prjDrawerOpen && prjDrawerOpen.back }, token); return; }
      // The folder is set in Setup, never here: a file cannot be shown without it (audit M3: never a dead press).
      if (act === 'choose-repo' || (act === 'file-open' && !setupRepoSet())) {
        if (act === 'file-open') showToast({ key: 'setup-copy', tone: 'neutral', title: 'Set this project’s folder first', lines: ['Then The Curator can show ' + (el.dataset.name || 'the file') + ' and check it.'] });
        openRepoPrompt();
        return;
      }
      if (act === 'file-open') { await openSetupFileReader(el.dataset.name || '', token); return; }
      if (act === 'copy-block') { copyAgentInstructions(token); return; }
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
      if (act === 'settings') {
        requestSettingsSection('mcp');
        navigate('settings');
        return;
      }
      if (act === 'sync') {
        // re-audit 2 item 2: NOT `disabled` — a disabled button drops focus to
        // <body> for the whole sync. aria-disabled keeps focus on the press;
        // a second press while it runs is ignored.
        const busy = state.setupPressBusy || (state.setupPressBusy = {});
        if (busy[act]) return;
        busy[act] = true;
        el.setAttribute('aria-disabled', 'true');
        try {
          const res = await fetch('/api/sync/sync', { method: 'POST' });
          const j = await res.json().catch(() => ({}));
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
        } catch (err) { reportAsyncActionFailure(err); }
        busy[act] = false;
        el.removeAttribute('aria-disabled');
        if (!isCurrentMount(token)) return;
        maybeLoadSetup(token, true, true);
        return;
      }
      if (act === 'use-repo') await saveSetupRepo(el.dataset.path || '', token);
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
  state.sessionStart = { domain, project, sig, at: Date.now(),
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

// ── Wiring ───────────────────────────────────────────────────────────────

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
function bindWorkStreamDelete(root, token) {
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
    const el = doc ? ((sel && doc.querySelector('#view-root ' + sel)) || doc.getElementById('prj-now-h') || doc.getElementById('prj-setup')) : null;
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

// ═══════════════════════════════════════════════════════════════════════════
// THE PROJECTS PAGE'S LISTENERS (phase 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// One delegated pass over the page after every paint (`render` calls it after
// `wire`). Every control that already had a listener keeps it: the setup
// actions are `data-setup-act` (bindSetup), a handoff delete is
// `data-ws-delete` (bindWorkStreamDelete), the document doors and editors are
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

function wireProjects(token) {
  // audit B1: the newest pair's read, when the paint asked for one.
  maybeLoadNewest(token);
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  maybeLoadComputers(token);
  // v4.18.0: the Tasks read (an agent plans → Who builds what), and
  // the Board's one slide when a card changed column since the last paint.
  tasksStore.ensure(state.activeDomain, state.activeProject, { visit: token });
  boardFlip.after(document.querySelector('.prj-page'));
  drawFlow(document.querySelector('.prj-page'));
  // What they know at the start, mounted in its slot (or unmounted when it went).
  prjMountWhatTheyRead(token);
  // v4.12.0 (C-14): an arrival for what needs the person puts the needs in view,
  // focused — once they are drawn (after the paint that drew them, so focus is not restored away).
  if (pendingNeedsFocus && pendingNeedsFocus.domain === state.activeDomain && pendingNeedsFocus.project === state.activeProject) {
    const want = pendingNeedsFocus;
    setTimeout(() => {
      if (pendingNeedsFocus !== want || !isCurrentMount(token)) return;
      // v4.23.0: an address of a tab that is a panel, or a part of the page, now.
      if (want.panel) {
        pendingNeedsFocus = null;
        if (want.panel === 'agents') showPrjDrawer({ kind: 'agents', back: 'prj-open-agents' }, token);
        else { const h = document.getElementById('prj-know-h'); if (h) { h.scrollIntoView({ block: 'start' }); prjFocus('prj-know-h'); } }
        return;
      }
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
  const more = document.getElementById('mem-more-idle');
  if (more && !more.__prjBound) { more.__prjBound = true; more.addEventListener('click', () => { state.sidebarAllIdle = true; const next = document.querySelectorAll('#sidebar .mem-row'); const at = next.length; render(token); const row = document.querySelectorAll('#sidebar .mem-row')[at]; if (row) row.focus(); }); }
  const page = document.querySelector('.prj-page');
  if (!page || page.__prjWired) return;
  page.__prjWired = true;
  wirePanel(page, { held: () => prjPanel().held, hold: prjHold, earlier: () => prjGoTo('before'), at: (iso) => prjGoTo(iso), now: () => prjGoTo(null), resized: () => { if (isCurrentMount(myMountToken) && prjTasksResp()) render(myMountToken, 'idle'); } });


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
    if (s === 'reading') { prjOpenKit('figures', token); return; }
    if (s === 'agents' || s === 'goal' || s === 'spec') { showPrjDrawer({ kind: s, back: pressed }, token); return; }
    // A need's › opens what is behind it: the instructions, or that harness (above).
    if (s === 'instructions' || s.startsWith('instructions:')) { showPrjDrawer({ kind: 'instructions', back: pressed }, token); return; }
    if (s === 'history') { showPrjDrawer({ kind: 'history', back: pressed }, token); return; }
    if (s === 'note:latest') { showPrjDrawer({ kind: 'note', back: pressed }, token); return; }
    if (s.startsWith('task:')) { showPrjDrawer({ kind: 'task', key: s.slice(5), back: pressed }, token); return; }
  });
  // P7-12: FEEDBACK WITHIN 100 MS — every Copy press on the page says
  // "Copied ✓" at once (capture phase, before its handler awaits the
  // clipboard); a refused write rolls it back with its toast.
  page.addEventListener('click', (e) => {
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('button[data-prj-act^="copy"], button[data-setup-act^="copy"]') : null;
    if (b && page.contains(b)) prjFlashOn(b);
  }, true);

  page.addEventListener('click', (e) => {
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-prj-act]') : null;
    if (!b || !page.contains(b)) return;
    const act = b.getAttribute('data-prj-act');
    if (act === 'harness-open') { showPrjDrawer({ kind: 'harness', key: b.getAttribute('data-tool') || '', back: b.id || null }, token); return; }
    if (act === 'budget-open') { prjOpenKit('budget', token); return; }
    if (teamPage.press(act, b, e)) return;
    if (taskPress(act, b)) return;
    if (act === 'reload') { reloadActive(token).catch((err) => reportAsyncMountFailure(token, err)); return; }
    if (act === 'copy-continue') { prjCopy(b, continuePrompt(state.activeDomain, state.activeProject), 'Copied — paste it into your agent harness'); return; }
    if (act === 'history-open') { showPrjDrawer({ kind: 'history' }, token); return; }
    if (act === 'documents-open') { prjOpenKit('documents', token); return; }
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

function wire(token) {
  document.querySelectorAll('.mem-row[data-mem-project]').forEach((btn) => {
    btn.addEventListener('click', () => {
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
      if (keyOf(domain, project) === activeKey()) return;
      selectProject(domain, project, token, { revalidateIndex: true })
        .catch((err) => reportAsyncMountFailure(token, err));
    });
  });

  // The confirm card of Delete this handoff, and its outcome.
  bindWorkStreamDelete(document, token);

  // v4.17.0 (A8: one flow, two doors): "+ New project" opens Setup's New
  // project flow (contract §3.8); the page never opens its own drawer.
  for (const id of ['mem-new-project', 'mem-fnd-to-domains']) {
    document.getElementById(id)?.addEventListener('click', () => {
      // With no domain at all there is nowhere to put a project: Your brain first.
      if (id === 'mem-fnd-to-domains' && state.domainsScanned === 0) { navigate('domains'); return; }
      openSetupAt({ section: 'agents-brain', flow: 'new-project', from: id });
    });
  }

  // Every press that reads or checks a set-up (Check again, Show the file, the first message).
  bindSetup(document, token);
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

