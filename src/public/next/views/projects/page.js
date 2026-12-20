// views/projects/page.js — the Projects page's MARKUP: "Your agents' brain",
// round 3 (P7-1 … P7-15, owner-approved "as recommended" 2026-12-02; the
// acceptance pictures are the round-3 mockups a, a2, b, c, d, d2, e1, e2, f,
// g, h, i, j, j2).
//
// DOM-FREE: every function returns a string from a plain model (model.js
// decides the words; views/memory.js gathers the state), so
// scripts/test-projects-page.js renders the whole page in plain Node, in both
// modes, and compares them.
//
// ── THE TABBED PAGE (P7-5, shared/bands.js tabbedPage) ─────────────────────
//   header   brain kicker "Agents' brain / Projects", the project's name
//            + ⓘ, ONE line of state (who resumes from which note) with the
//            needs-you count as a ◆ marker, "Connect an agent harness" —
//            ALWAYS secondary (P7-10) — and "···".
//   tabs     Next session · Agent harnesses · What they read (P7-2; the ids
//            now · agents · kit are unchanged, so a remembered tab lands).
//   [the tab's picture → its rows] — content a tab controls sits BELOW it.
//   quiet    the plain-markdown path; in Simple "More in Pro".
// There is NO page-level glance band and NO page-level needs band.
//
// ── EACH TAB ANSWERS ONE QUESTION ──────────────────────────────────────────
//   Next session     "Will my next session resume, and if not, what is the
//                    one thing?" — Before your next session (the ONLY home of
//                    the needs-you items, P7-3) → the latest note as a card →
//                    who picks it up (shared/handoff.js) → Pro: the week's
//                    saves on straight lanes (P7-6) → other work-streams →
//                    History (a row that opens the relay and the journal).
//   Agent harnesses  "Where is each set up, and what's missing?" — the steps
//                    table (P7-7) → this project's instructions (file chips,
//                    Copy the instructions) → other computers (Simple: rows;
//                    Pro: a column) → Pro: the skills folders on this Mac.
//   What they read   "What does my agent read when it starts?" — ONE bar
//                    (P7-9) → four rows, one action each; the reading budget's
//                    controls live in its drawer.
//
// ── ONE PRIMARY PER VIEW, BY STATE (P7-10) ─────────────────────────────────
// Before a first save: the pending step's button. Something needs you: the
// first row's fix in "Before your next session". Nothing needs you: Copy
// "continue" prompt. On Agent harnesses: Copy the instructions when a file
// needs you, else none; What they read: none (P2 bent: nothing to do).
//
// ── NEVER-HIDE (owner decision D1) ──────────────────────────────────────────
// Simple and Pro draw the same rows, notices and needs-you items from the
// same models; Pro adds density (the relay in Next session, a column per
// other computer, the window bar, tokens). A warning, cost, refusal or
// outcome is never Pro-only.

import { tabs, tabPanelAttrs } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { fmtCount, fmtSize, fmtAgeSkew as fmtAge } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { wsDeleteLabel } from '../ws-delete.js';
import { tabbedPage, needsHome, quietLine, primaryCount } from '../../shared/bands.js';
import { relay, stackBar, stepsRail, activityBars } from '../../shared/viz.js';
import { marker, markerShape, stateDoor, UNSEEN_WORD, inUseNowMark } from '../../shared/status.js';
import { WORDS as CW, HANDOFF_RANGES, fileMark } from './model.js';
import { HANDOFFS_TAB, LATEST_HANDOFF, EARLIER_WORK, EVERY_SAVE, WHO_CAN_CONTINUE, ALREADY_DONE } from '../../shared/words.js';
import { count, filterChip } from '../../shared/labels.js';
import { button, linkButton, infoTip } from '../../shared/button.js';
import { drawerSection, drawerFacts, drawerChecks, drawerGroup, drawerPart, drawerNote } from '../../shared/drawer.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';
import { handoff } from '../../shared/handoff.js';
import { icon } from '../../shared/icons.js';
import { stepsTable } from '../../shared/steps-table.js';
import { wordDiff, diffLines, diffTotals } from '../../shared/diff.js';
import { skeletonHandoff, skeletonRows, skeletonTable, skeletonBlock } from '../../shared/skeleton.js';
import { setupDoor, projectSetupTarget, SETUP_FOR_PROJECT, FIX_IN_SETUP } from './doors.js';
import { RAIL_FOOTER } from '../../shared/brains.js';
/** v4.21.0 (owner): a Setup door wears Setup's own rail glyph (one glyph per thing); the gear is Settings'. */
export const SETUP_GLYPH = (RAIL_FOOTER.find((r) => r.id === 'setup') || {}).glyph || 'spark';
import { routeMarkHtml, routeLegendHtml } from '../../shared/route-mark.js';
import { travelHtml, travelLine } from '../../shared/travel.js';
// v4.18.0 (contract §7): while orchestration is on, the first tab is TASKS
// (same id `now`, Q3) and nowPanel draws views/projects/tasks.js instead.
import { tasksPanel } from './tasks.js';
import { panelTimeline, PANEL_RANGES } from './timeline.js';
import { handoffBody } from './handoff-view.js';
import { TASKS } from '../../shared/words.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const isStr = (v) => typeof v === 'string' && v.length > 0;

/** The tab strip's id prefix and the tabs in order (P7-2: the names follow
 *  the questions; the ids are the v4.x ids, so a remembered tab still lands). */
export const TABS_ID = 'prj';
export const TAB_ITEMS = Object.freeze([
  { id: 'now', label: HANDOFFS_TAB },
  { id: 'agents', label: 'Agent harnesses' },
  { id: 'kit', label: 'What they read' },
]);
export const SIMPLE_TABS = Object.freeze(TAB_ITEMS.map((t) => t.id));
export const PRO_ONLY_TABS = Object.freeze([]);
/** The v4.x tabs retired in 6.1, and where their content went. */
export const RETIRED_TABS = Object.freeze({ history: 'now', budget: 'kit', computers: 'agents' });

/** The embedded flows (today's code, reused), by the model key that carries each. */
/** The one connect action's words (P6-D0 wording): the door into Setup's connect flow. */
export const CONNECT_LABEL = 'Connect an agent harness';

export const EMBEDDED_FLOWS = Object.freeze([
  'briefEditorHtml', 'documentsHtml', 'knowledgeHtml', 'plannerHtml', 'meterHtml',
  'sessionNoticesHtml', 'repoHtml', 'customHtml', 'pickerHtml', 'deleteHtml', 'budgetPickersHtml',
  'receivesHtml', 'reachHtml', 'copyOutcomeHtml', 'mirrorsHtml', 'snoozedHtml',
]);


/** The quiet line's door to Pro, in Simple. */
export const MORE_IN_PRO_LINE = 'More in Pro';

/** The names on screen (one name per thing). */
export const COPY_CONTINUE = 'Copy “continue” prompt';
export const COPY_INSTRUCTIONS = 'Copy the instructions';
export const COPY_MESSAGE = 'Copy a message for your agent harness';
/** v4.13.0 (N-9): "session" leaves Agents' brain — the needs home is Home's own name. */
export const NEEDS_HOME_LABEL = 'Needs you';


const flow = (html, key) => (isStr(html) ? '<div class="prj-flow" data-prj-flow="' + esc(key) + '">' + html + '</div>' : '');
const notices = (list) => (Array.isArray(list) ? list : []).map((n) => notice(n)).join('');
const card = (inner, label, id) => '<section class="prj-card"' + (id ? ' id="' + esc(id) + '"' : '') + (label ? ' aria-label="' + esc(label) + '"' : '') + '>' + inner + '</section>';
const btn = (label, attrs, kind, id) => button({ kind: kind || 'secondary', size: 'sm', label, attrs, id });
/** A section's head: small caps name, an optional count, ⓘ, and an aside. */
const eyebrow = (label, o = {}) => '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow"' + (o.id ? ' id="' + esc(o.id) + '" tabindex="-1"' : '') + '>'
  + esc(label) + (Number.isInteger(o.count) ? ' ' + count(o.count, o.need ? { need: true } : undefined) : '') + '</h2>' + (o.info || '')
  + (o.aside ? '<span class="prj-eyebrow-aside">' + o.aside + '</span>' : '') + '</div>';

// ═══════════════════════════════════════════════════════════════════════════
// THE PAGE
// ═══════════════════════════════════════════════════════════════════════════

/** The header's needs marker: "◆ Needs you" (one word per state). */
export function needsLine(n, tab) {
  if (!Number.isInteger(n) || n <= 0) return '';
  // v4.17.1 (C3/C5): one word per state — "Needs you", never "N need a step".
  const words = '<span>' + esc('Needs you') + '</span>';
  // v4.11.2 (gate F2): off Handoffs it is a link to the Handoffs tab's
  // needs-you home, where the fixes are (P7-3) — never a second list.
  if (tab && tab !== 'now') {
    return '<button type="button" class="prj-needs-line prj-needs-link" data-state="needs-you" data-prj-act="needs-home" title="Open the Handoffs tab’s list of what needs you">'
      + markerShape('needs-you', 12) + words + '</button>';
  }
  return '<span class="prj-needs-line" data-state="needs-you">' + markerShape('needs-you', 12) + words + '</span>';
}

/**
 * The whole main column for one project.
 *   m = { pro, tab, title, sentence, needs (count on Next session), needsQuiet (only an optional update: no ◆), menuHtml,
 *         counts: {harnesses}, panelHtml, quietPath, checking }
 */
export function renderProjectsPage(m) {
  const pro = !!m.pro;
  const c = m.counts || {};
  const needs = Number.isInteger(m.needs) ? m.needs : 0;
  const items = TAB_ITEMS.map((t) => {
    // v4.18.0 (Q3): the same tab reads "Tasks" while orchestration is on.
    if (t.id === 'now') { const t2 = m.tasksOn === true ? { ...t, label: TASKS } : t; 
      // v4.19.0 (A9): a lone optional update is a quiet count, never ◆ — the sidebar's own level.
      return needs > 0 ? { ...t2, countHtml: m.needsQuiet === true ? count(needs, { label: 'update available' }) : count(needs, { need: true }) } : t2; }
    if (t.id === 'agents') return { ...t, count: Number.isInteger(c.harnesses) && c.harnesses > 0 ? c.harnesses : undefined };
    return t;
  });
  const strip = tabs({ id: TABS_ID, label: 'Project', items, active: m.tab, pro });
  const proHint = pro ? '' : '<span>' + esc(MORE_IN_PRO_LINE) + '</span> '
    + linkButton({ label: 'Turn on Pro', attrs: { 'data-prj-act': 'pro-on' } });
  // The header's state line: the one sentence, a "checking…" marker while
  // the check is out (P7-12: cached first, then revalidated quietly), and
  // the needs count as a ◆ marker (P7-3: state everywhere, the fixes once).
  // P7-12 / audit M2: the "Checking…" place is RESERVED whenever there is a
  // sentence, and shown only while the view says so — so it never shifts the
  // line; a reading kept from an earlier run says how old it is.
  // G4 (e2e-navigation): the reserved place carries NO loading word in the
  // page's text while it is off — the word is drawn by CSS from data-word,
  // so the place keeps its width and a warm arrival's first frame says
  // nothing is loading.
  const checking = marker('working', { word: 'Checking…' });
  // Integration fix (orchestrator's screen comparison, mockup b): the ◆ "N
  // need a step" marker sits RIGHT AFTER the sentence; the reserved Checking…
  // place (invisible while off, so it kept a gap before the marker) and the
  // reading's age come after it.
  // v4.17.0 (storyboard s01, SIMPLIFY #17): the count is said ONCE on the
  // page — the Handoffs tab's ◆ and its list; the header carries no second ◆.
  const mark = (m.sentence ? '<span class="prj-checking"' + (m.checking ? ' data-on="1">' + checking
    : ' aria-hidden="true">' + checking.replace('<span class="kit-mk-word">Checking…</span>', '<span class="kit-mk-word prj-checking-ph" data-word="Checking…"></span>')
      // Audit M3 (2026-12-02): the hidden place keeps the SVG for its width
      // but never its spin class — an infinite animation under
      // visibility:hidden still ran and cost every rail press from this page
      // a frame (e2e-navigation G2 x4).
      .replace('class="kit-mk-spin"', 'class="prj-checking-still"')) + '</span>' : '')
    + (m.asOf ? '<span class="prj-asof">' + esc(m.asOf) + '</span>' : '');
  return '<div class="prj-page" data-prj-mode="' + (pro ? 'pro' : 'simple') + '">' + tabbedPage({
    brain: 'agents',
    place: 'Projects',
    title: String(m.title || 'Project'),
    // v4.20.0 (F62): beside the name, the ⓘ and the same ··· menu as in the list (TRUSTED: shared/project-actions.js projectMenu).
    info: infoTip({ id: 'prj-page-info', key: 'context.page' }) + (typeof m.menuHtml === 'string' ? m.menuHtml : ''),
    sentence: m.sentence || (m.checking ? 'Checking this ' + (m.machineWord || 'computer') + '…' : m.reading ? '\u200b' : ''),   // an empty line (objectPage drops a blank one) keeps the sentence's place, so the tabs under it stay
    statusMark: mark,
    // v4.17.0 (owner A8, s01): the header's ONE action, always — the door to
    // this project in Setup. "Connect an agent harness" moved into Setup.
    actions: setupDoor(projectSetupTarget(m.domain, m.project), { label: SETUP_FOR_PROJECT, icon: SETUP_GLYPH, size: 'md', id: 'prj-setup' }),
    subline: typeof m.subline === 'string' ? m.subline : '',
    tabs: strip,
    content: '<div class="prj-panel"' + tabPanelAttrs(TABS_ID, m.tab) + ' data-prj-panel="' + esc(m.tab) + '">' + String(m.panelHtml || '') + '</div>',
    quiet: m.quietPath ? quietLine({ path: m.quietPath, kind: 'markdown', proHint }) : '',
  }) + '</div>';
}

/**
 * THE VIEW'S ONE PRIMARY (P7-10): an embedded flow's own `btn-primary`
 * (today's editors carry one) steps down to secondary when the view's
 * primary is elsewhere. `keep` leaves the first N primaries as they are.
 * Only the face changes; ids, data attributes and handlers are untouched.
 */
export function stepDownPrimaries(html, keep = 0) {
  let left = Number.isInteger(keep) && keep > 0 ? keep : 0;
  const swap = (q) => (m, head, cls) => {
    if (!/\bbtn-primary\b/.test(cls)) return m;
    if (left > 0) { left--; return m; }
    return head + cls.replace(/\bbtn-primary\b/g, 'btn-secondary') + q;
  };
  return String(html || '')
    .replace(/(\bclass\s*=\s*")([^"]*)"/g, swap('"'))
    .replace(/(\bclass\s*=\s*')([^']*)'/g, swap("'"));
}

/** A press's identity: what it does, not its words ('' when it has none). */
export function fixKey(a) {
  const at = a && a.attrs;
  if (!at) return '';
  // v4.17.0: a door is the same press as another door to the same target.
  if (at['data-setup-door']) return 'door|' + at['data-setup-door'];
  const act = at['data-setup-act'] || at['data-prj-act'] || '';
  if (!act) return '';
  // A copy of composed text is the same press only for the same text.
  // Reaudit minor 6: a press that COMPOSES its text per harness (Copy the fix
  // message) or opens one harness is a different press for each harness.
  const perTool = act === 'harness-open' || act === 'copy-fix-message';
  return act + '|' + (at['data-message'] || at['data-prompt'] || at['data-cmd'] || (perTool && at['data-tool']) || '');
}

/**
 * Fix round B (gate #6) — THE NOTE CARD'S ONE LINE: a raw field label
 * ("BODY", "Summary:") never leaks into it, and a line that only repeats the
 * note's title is not drawn (the counts say the rest). '' when nothing is left.
 */
export function noteCardLine(line, title) {
  const strip = (s) => String(s || '').replace(/^\s*(?:BODY\s+|(?:[Bb]ody|[Ss]ummary|[Hh]eadline|[Nn]ote|[Tt]ext)\s*[:—–-]\s+)/, '').trim();
  const l = strip(line);
  const norm = (s) => String(s || '').toLowerCase().replace(/[“”"’'‘.,;:!?…\s]+/g, ' ').trim();
  const t = norm(title);
  if (!l || (t && norm(l) === t)) return '';
  return l;
}

/**
 * The project's folder not set on this computer: a QUIET line, never amber and never counted under Needs you (owner,
 * second review Q2: it stops nothing). Its one door to Setup stays. `it` = the prjNeeds item. '' without one.
 */
/** "The Curator can’t check AGENTS.md on ThinkPad." — the mark already says "Folder not set", so the text does not say it again. */
export function folderQuietText(it) {
  const where = /not set on (.+?)\.?$/.exec(String((it && it.reason) || ''));
  const d = String((it && it.detail) || '').replace(/ Found: .*$/, '').replace(/^So /, '').trim();
  const t = d.replace(/ there\.?$/, where ? ' on ' + where[1] + '.' : '.');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
export function folderQuietHtml(it) {
  if (!it || !it.fix || !it.fix.label) return '';
  // v4.19.1 (F47): the word is the press itself, as in the projects list.
  return '<p class="prj-sub prj-folder-quiet" data-state="off" data-never-pro>' + stateDoor(marker('off', { word: 'Folder not set' }), null, { word: 'Folder not set', attrs: it.fix.attrs || {}, act: 'open Setup', id: 'prj-folder-quiet-fix' })
    + ' <span>' + esc(folderQuietText(it)) + '</span></p>';
}

/** A needs-you item's fix carries a STABLE id: a drawer it opens hands focus back to it. */
export function needsFixId(item, i) {
  const k = String((item && item.id) || i).replace(/[^A-Za-z0-9_-]+/g, '-');
  return 'prj-need-' + k;
}

/** "Before your next session" (P7-3): one row per problem, its reason, ONE
 *  fix (the FIRST is the view's primary) and a › to its drawer. */
export function needsHtml(items, o = {}) {
  return needsHome({ label: NEEDS_HOME_LABEL, noCount: true, items: needSpecs(items) });
}

/** The needsHome item specs of the project's own needs (one Fix in Setup each). v4.18.0: the Tasks tab lists them under its own. */
export function needSpecs(items) {
  const list = Array.isArray(items) ? items : [];
  return list.map((it, i) => ({
    key: it.id,
    reason: it.reason,
    detail: it.detail,
    icon: it.icon || 'choice',
    // v4.17.0 (A8, s01): a need's fix is ONE "Fix in Setup" door (or a run
    // that stays: Back up now) — a secondary sm button, never the primary.
    fix: button({ kind: 'secondary', size: 'sm', label: it.fix.label, attrs: it.fix.attrs, id: needsFixId(it, i), icon: /^Copy\b/.test(it.fix.label) ? 'copy' : undefined }),
    // Audit m2: the › carries a stable id, so a drawer it opens hands focus back to it.
    opens: it.opens ? { ...it.opens, elId: needsFixId(it, i) + '-open' } : undefined,
  }));
}

/** A panel that has not got its data yet: a skeleton in its final shape (P7-12). */
export function loadingPanel(words, shape) {
  if (shape === 'agents') return skeletonBlock(skeletonTable(5, 3), words || 'Checking this computer…');
  if (shape === 'kit') return skeletonBlock('<div class="prj-card prj-bar-card">' + skeletonRows(1) + '</div>' + skeletonRows(4), words || 'Measuring what an agent reads…');
  return skeletonBlock(eyebrow(LATEST_HANDOFF) + skeletonHandoff({ picks: 3 }) + eyebrow(HANDOFFS_TAB) + skeletonRows(2), words || 'Reading this project…');
}

// ═══════════════════════════════════════════════════════════════════════════
// NEXT SESSION
// ═══════════════════════════════════════════════════════════════════════════

/** The relay's drawn width for a viewport: the full width on a desktop, a
 *  narrower one on a phone; wider than its cell, it opens at its newest end. */
export function relayWidthFor(viewport) {
  return Number.isFinite(viewport) && viewport <= 700 ? 480 : 820;
}

/** The legend under the timeline (m3): what a save, a bundle and the ring are. */
// Audit polish 3: the legend lives in the timeline's ⓘ (explainer `context.overview`); kept as the source of its words.
export const RELAY_LEGEND = Object.freeze([
  'a save — it writes the latest handoff of that agent harness on that computer; the one it replaces keeps only its headline',
  '“N saves” = saves close together, one dot',
  'the ringed dot is the latest handoff (full text)',
  'Press a dot to see that save: headline, who, where, when — full text for the latest',
]);

/** THE TIMELINE (m3/m4): the saves as dots on straight lanes, EVERY dot a
 *  button (its key → the page's drawer, L-1), a dashed "now" line. */
export function relayFigure(t, width) {
  return relay({ label: t.label, width: Number.isFinite(width) ? width : 820, lanes: t.lanes, saves: t.saves, now: t.now, from: t.from,
    ticks: t.ticks, partial: t.partial, chainLine: false, press: true, pressIdPrefix: 'prj-save-', latestWord: 'latest handoff', nowLine: true })
    + (t.partial === true ? '<p class="prj-sub prj-relay-floor">At least: only the newest saves were read — there may be more.</p>' : '');
}

/** Pro's range chips (N-10): 7 days · 30 days · All. */
export function rangeChips(days) {
  return '<span class="prj-range" role="group" aria-label="Range">' + HANDOFF_RANGES.map((r) => filterChip({ id: 'range-' + r.days, label: r.label, on: r.days === days })).join('') + '</span>';
}

/** Pro's saves per day under the axis (m4), labelled, with numbers. */
export function perDayBars(days) {
  if (!Array.isArray(days) || !days.length) return '';
  return '<div class="prj-perday"><span class="prj-eyebrow-sub">Saves per day</span>'
    + activityBars({ label: 'Saves per day', buckets: days.map((d) => ({ label: d.label, n: d.n })), unit: 'saves', width: 560, height: 36, lowerBound: days.lowerBound === true }) + '</div>';
}

/**
 * m = { error, notices, hasSave, rail: {steps, actions, note}, needs: [items],
 *       note: {by, mono, title, line, counts, size, targetId}|null, noteWait,
 *       picks, picksLabel, primary: 'continue'|'fix'|'step', relay, relayAside,
 *       relayWidth, others: [rows], history: {line, bars}|null, deleteHtml, pro }
 */
export function nowPanel(m) {
  // v4.18.0 (contract §7): orchestration on → the Tasks list (Simple) or the
  // Board (Pro), from ONE model (tasks.js); the project's own needs and its
  // handoff rows stay on the tab (never hidden).
  if (m.tasks && m.tasks.on === true) {
    let extra = [];
    try { extra = needSpecs(m.needs); } catch { extra = []; }
    return tasksPanel(m.tasks, { ...(m.panel || {}), pro: !!m.pro, error: m.tasksError || null, extraNeeds: extra, timelineHtml: (p) => panelTimelineHtml(p, m) })
      + folderQuietHtml(m.folderQuiet)
      + (m.deleteHtml ? flow(m.deleteHtml, 'deleteHtml') : '');
  }
  const out = [];
  if (m.error) out.push(notice({ tone: 'error', title: 'Could not read this project’s handoffs.', line: m.error }));
  out.push(notices(m.notices));
  // v4.18.0 (P13): how a complete save was normalised is never on this tab —
  // in Pro it is ONE quiet line inside that save's reader (noteDrawerBody).
  if (!m.hasSave) {
    // Before the first save (j, j2): three steps, then the slot of the note.
    const r = m.rail || { steps: [], actions: [] };
    out.push(eyebrow('Three steps, then your agent harness remembers', { id: 'prj-check-h', info: infoTip({ id: 'prj-steps-info', key: 'context.setup' }) }));
    const acts = (r.actions || []).map((a, i) => btn(a.label, a.attrs, i === 0 && !(a.attrs && a.attrs['data-setup-door']) ? 'primary' : 'secondary', a.id)).join('');
    // V-1 (a): the rail draws its own box, so it is not wrapped in a card.
    out.push('<section class="prj-rail" aria-label="Three steps">' + stepsRail({ label: 'Three steps, then your agent harness remembers', steps: r.steps.length ? r.steps : [{ label: 'Connect an agent harness', state: 'todo' }] })
      + (acts || r.note ? '<div class="prj-rail-foot">' + acts + (r.note ? '<span class="prj-sub">' + esc(r.note) + '</span>' : '') + '</div>' : '') + '</section>');
    // Audit M1 (never-hide): what needs you is said before the first save too,
    // under the rail; the rail's pending step keeps the view's one primary.
    // Fix round B (gate #2, page j): a press appears ONCE per view — a row
    // whose fix is the rail's own press (Copy the instructions) keeps its
    // reason (never-hide) but opens its harness's steps instead; one with no
    // harness to open is the rail's step itself and is not drawn twice.
    const railKeys = new Set((r.actions || []).map((a) => fixKey(a)).filter(Boolean));
    const early = (Array.isArray(m.needs) ? m.needs : []).map((n) => {
      if (!(n && n.fix && railKeys.has(fixKey(n.fix)))) return n;
      return n.tool ? { ...n, fix: { label: 'Open its steps', attrs: { 'data-prj-act': 'harness-open', 'data-tool': n.tool } } } : null;
    }).filter(Boolean);
    if (early.length) {
      try { out.push(needsHtml(early, { primary: false })); } catch (e) {
        out.push(notice({ tone: 'error', title: 'Could not draw the Needs you list.', line: early.map((n) => [n && n.reason, n && n.detail].filter(isStr).join(' ')).filter(isStr).join(' · ') }));
      }
    }
    out.push(eyebrow(LATEST_HANDOFF));
    out.push('<div class="prj-card prj-card-dashed">' + row({ id: 'note:none', icon: 'handoff', title: 'No handoff yet', meta: 'It appears here after the first save', status: marker('off', { word: 'Not yet' }) }) + '</div>');
    return '<div class="prj-stack" data-prj-section="now">' + out.join('') + '</div>';
  }
  const needs = Array.isArray(m.needs) ? m.needs : [];
  // m2 (audit 2026-12-01), kept: a needs-you list that cannot be drawn never
  // takes the tab — its words are said in a neutral line in its place.
  if (needs.length) {
    try { out.push(needsHtml(needs)); } catch (e) {
      out.push(notice({ tone: 'error', title: 'Could not draw the Needs you list.', line: needs.map((n) => [n && n.reason, n && n.detail].filter(isStr).join(' ')).filter(isStr).join(' · ') }));
    }
  }
  // v4.13.0 fix round (audit F4): the needs snoozed on Home — grey, never hidden.
  out.push(flow(m.snoozedHtml, 'snoozedHtml'));
  out.push(folderQuietHtml(m.folderQuiet));
  out.push(eyebrow(LATEST_HANDOFF, { id: 'prj-now-h', info: infoTip({ id: 'prj-latest-info', key: 'context.memory' }) }));
  const cont = button({ kind: m.primary === 'continue' ? 'primary' : 'secondary', size: 'sm', label: COPY_CONTINUE, icon: 'copy', id: 'prj-copy-continue', attrs: { 'data-prj-act': 'copy-continue' } });
  if (m.note) {
    // v4.13.0 (N-9): the kit part's own hidden words say "note"; this page says "handoff".
    out.push(handoff({
      label: 'The latest handoff and who can continue',
      note: { by: m.note.by, mono: m.note.mono, title: m.note.title, line: noteCardLine(m.note.line, m.note.title), counts: m.note.counts, size: m.pro ? m.note.size : '', openId: 'note:latest', targetId: m.note.targetId },
      picks: m.picks || [],
      picksLabel: m.picksLabel || WHO_CAN_CONTINUE,
      foot: cont + '<span class="prj-sub">paste it into the agent harness you open next — the same prompt works in each</span>',
    }).replace('Open the latest handoff: ', 'Open the latest handoff: '));
  } else if (m.noteWait) {
    out.push(skeletonBlock(skeletonHandoff({ picks: (m.picks || []).length || 2 }), m.noteWait));
  }
  out.push(flow(m.deleteHtml, 'deleteHtml'));
  // v4.17.0 (r2, DESIGN-ROUTES): HOW IT TRAVELS — this computer, the others
  // (each "as of …"), the three lanes; motion only from a real event (K's kit part).
  if (m.travel) out.push(travelHtml(m.travel, { pro: !!m.pro }));
  out.push(timelineHtml(m.timeline || {}, m.pro));
  out.push(handoffRowsHtml(m));
  return '<div class="prj-stack" data-prj-section="now">' + out.join('') + '</div>';
}

/**
 * v4.13.0 (m3/m4, N-10) — THE SAVES TIMELINE, the tab's main picture in BOTH
 * modes. m = { model: handoffsTimeline()|null, days, words, error, width }.
 * Pro adds the range chips and the saves per day — density, same format.
 */
export function timelineHtml(t, pro) {
  const mdl = t.model || null;
  const label = mdl ? mdl.label : (t.label || 'Handoffs · last 7 days');
  const aside = (mdl && mdl.aside ? '<span class="prj-sub">' + esc(mdl.aside) + '</span>' : '') + (pro ? rangeChips(mdl ? mdl.days : (t.days || 7)) : '');
  const head = eyebrow(label, { id: 'prj-timeline-h', info: infoTip({ id: 'prj-relay-info', key: 'context.overview' }), aside });
  if (t.error && !mdl) return head + notice({ tone: 'error', title: 'The saves could not be read.', line: t.error });
  if (!mdl) {
    return head + (t.words ? '<div class="prj-card prj-relay"><p class="prj-sub">' + esc(t.words) + '</p></div>' : skeletonBlock(skeletonRows(2), 'Reading the saves…'));
  }
  return head + card('<div class="prj-relay">' + relayFigure(mdl, t.width) + '</div>'
    + (pro && mdl.perDay ? perDayBars(mdl.perDay) : ''), label);
}

/** Older handoffs (N) and Every save — the two rows under the timeline. */
export function handoffRowsHtml(m) {
  const rows = [];
  const o = m.older || {};
  if (Number.isInteger(o.total) && o.total > 0) {
    rows.push(row({ id: 'older', icon: 'clock', title: EARLIER_WORK + ' (' + fmtCount(o.total) + ')', meta: o.line || '', opens: true, targetId: 'prj-older-open' }));
  }
  if (m.every && m.every.line) {
    rows.push(row({ id: 'history', icon: 'markdown', title: EVERY_SAVE, meta: m.every.line, opens: true, targetId: 'prj-history-open' }));
  }
  return rows.length ? card('<div class="prj-list prj-history">' + rows.join('') + '</div>', EARLIER_WORK + ' and ' + EVERY_SAVE) : '';
}

/**
 * v4.20.0: THE SAVES OF AN ORCHESTRATED PROJECT, under the panel `p`: how it travels in one quiet line (the whole
 * picture when a way is broken), the time line at the width of its place, and the doors to every save.
 */
export function panelTimelineHtml(p, m) {
  const given = m.panelSaves || {};
  const t = given.model !== undefined ? given.model : panelTimeline(p, given);
  const past = !!p.past;
  const tl = m.travel ? travelLine(m.travel, { pro: !!m.pro }) : null;
  const broken = !past && !!tl && tl.broken;
  const way = past ? (t && t.keptWords ? '<span class="lv-way">' + HATCH + esc(t.keptWords) + '</span>' : '')
    : tl && !broken ? button({ kind: 'quiet', size: 'sm', label: tl.words, icon: 'curator', id: 'prj-travel-open', attrs: { 'data-kit-row-open': 'travel' } }) : '';
  const chips = m.pro && !past && t ? '<span class="prj-range" role="group" aria-label="Range">' + PANEL_RANGES.map((r) => filterChip({ id: 'range-' + r.days, label: r.label, on: r.days === t.days })).join('') + '</span>' : '';
  const head = '<div class="lv-h"><h2 class="prj-eyebrow">' + esc(t ? t.label : 'Handoffs') + '</h2>' + infoTip({ id: 'prj-relay-info', key: 'context.overview' }) + '<span class="lv-way-end">' + way + chips + '</span></div>';
  const err = given.error;
  const fig = t ? '<div class="prj-card lv-relay">' + relay({ label: t.label, width: given.width, lanes: t.lanes, saves: t.saves, now: t.now, from: t.from, ticks: t.ticks, partial: t.partial, chainLine: false, press: true, pressIdPrefix: 'prj-save-', latestWord: false, nowLine: true,
    ...(t.moment ? { moment: t.moment, keptFrom: t.keptFrom } : {}) }) + '</div>' : '<div class="prj-card prj-relay"><p class="prj-sub">' + esc(err ? 'The saves could not be read.' : given.saves ? 'No save yet.' : 'Reading the saves…') + '</p></div>';
  const older = m.older && m.older.total > 0 ? linkButton({ label: EARLIER_WORK + ' (' + fmtCount(m.older.total) + ')', attrs: { 'data-kit-row-open': 'older', id: 'prj-older-open' } }) : '';
  return (broken ? travelHtml(m.travel, { pro: !!m.pro }) : '') + '<section class="lv-sec" aria-label="Handoffs">' + head + fig + '<p class="lv-links">' + linkButton({ label: EVERY_SAVE, attrs: { 'data-kit-row-open': 'history', id: 'prj-history-open' } }) + older + '</p></section>';
}
const HATCH = '<svg class="lv-hatch" width="22" height="12" viewBox="0 0 22 12" aria-hidden="true" focusable="false"><path d="M-2 12 10 0M4 12 16 0M10 12 22 0M16 12 28 0"/></svg>';

/** The week's saves per day, for Pro's History row (gate #11: labelled). */
export function historyBars(days) {
  if (!Array.isArray(days) || !days.length) return '';
  return '<span class="prj-daybars"><span class="prj-sub">saves per day</span>'
    + activityBars({ label: 'Saves per day, last 7 days', buckets: days.map((d) => ({ label: d.label, n: d.n })), unit: 'saves', width: 120, height: 22, lowerBound: days.lowerBound === true }) + '</span>';
}

/**
 * The latest handoff's drawer (F52): handoff-view.js's parts, then where its earlier
 * saves are. m = { who, mono, where, when, text, waiting, md, pro, whole, trail,
 * earlier (words), savedNote (Pro), deleteHtml }.
 */
export function noteDrawerBody(m) {
  return handoffBody({ ...m, trailName: 'Earlier handoffs', note: m.text || m.waiting ? '' : 'This handoff is empty.',
    endHtml: (m.earlier ? drawerNote(m.earlier, linkButton({ label: EVERY_SAVE, attrs: { 'data-prj-act': 'history-open' } })) : '')
      // v4.18.0 (P13): Pro only, one quiet line (model.js savedNotedLine says '' in Simple).
      + (m.pro && isStr(m.savedNote) ? '<p class="prj-sub prj-save-noted" data-prj-save-noted>' + esc(m.savedNote) + '</p>' : '') })
    + flow(m.deleteHtml, 'deleteHtml');
}

/**
 * v4.13.0 — EVERY SAVE (the drawer behind the row): the sum, then one row
 * per save in the range (newest first), each opening that save. Pro adds
 * the name each was saved under. m = { pro, sum, rows: [{key, when, sort,
 * who, computer, headline, kept, name}], words }
 */
export function everySaveDrawerBody(m) {
  const out = [];
  if (m.sum) out.push('<p class="prj-sub">' + esc(m.sum) + '</p>');
  const rows = Array.isArray(m.rows) ? m.rows : [];
  if (!rows.length) { out.push('<p class="prj-sub">' + esc(m.words || 'No save in this range.') + '</p>'); return out.join(''); }
  out.push(table({ id: 'prj-every', caption: EVERY_SAVE, opens: true, pro: !!m.pro, columns: [
    { id: 'when', label: 'Saved' }, { id: 'who', label: 'Agent harness' }, { id: 'computer', label: 'Computer' },
    { id: 'headline', label: 'Headline' }, { id: 'kept', label: 'Kept' }, { id: 'name', label: 'Saved under', pro: true }],
  rows: rows.map((r) => ({ id: 'save:' + r.key, cells: { when: { text: r.when, sort: r.sort }, who: r.who, computer: r.computer, headline: r.headline || '—',
    kept: r.kept === 'full' ? 'in full' : 'headline only', name: r.name || '—' } })) }));
  if (m.words) out.push('<p class="prj-sub">' + esc(m.words) + '</p>');
  return out.join('');
}

/**
 * v4.13.0 (m5, N-11) — ONE SAVE: marker + "Older handoff · only its headline
 * is kept" (or "Latest handoff · kept in full"), the facts, the day's saves
 * when the dot held several (each a press), the full text only for a kept
 * handoff, and what is kept. m = model.js saveDrawerModel() + { textHtml }.
 */
export function saveDrawerBody(m) {
  const out = [];
  const full = m.kept === 'full';
  if (m.error) out.push(notice({ tone: 'error', title: 'This save could not be read.', line: m.error }));
  let pick = '';
  if (m.bundle) {
    const shown = m.bundle.rows.slice(0, 3);
    const rest = m.bundle.rows.slice(3);
    const line = (r) => '<li><button type="button" class="prj-save-pick" data-save-pick="' + r.i + '"' + (r.current ? ' aria-current="true"' : '') + '>'
      + '<span class="prj-save-mark" data-on="' + (r.current ? '1' : '0') + '" aria-hidden="true"></span>' + esc(r.time + ' · ' + r.headline) + '</button></li>';
    pick = drawerSection({ label: m.bundle.label, body: '<ul class="prj-save-list">' + shown.map(line).join('') + '</ul>'
      + (rest.length ? renderFoldRows(renderFoldRow({ key: 'prj-save-more', label: 'Show ' + fmtCount(rest.length) + ' more', bodyHtml: '<ul class="prj-save-list">' + rest.map(line).join('') + '</ul>' })) : '') });
  }
  // Who, where and when once, in the card; whether its text is still kept is its first line.
  out.push(handoffBody({ md: m.md, pro: m.pro, whole: m.whole, who: m.who, mono: m.mono, where: m.where, when: m.when, text: m.text, waiting: m.waiting, extraHtml: pick,
    facts: [{ icon: full ? 'handoff' : 'clock', title: m.keptWord, sub: m.savedWords }].concat(m.more || []),
    endHtml: (m.replacedBy ? drawerNote('Replaced by a later handoff: ' + m.replacedBy) : '') + drawerNote(m.keptNote || '') }));
  return out.join('');
}

/**
 * v4.13.0 (N-10) — OLDER HANDOFFS: grouped by agent harness, each row the
 * latest handoff of earlier work (kept in full), opening it. The name it was
 * saved under is Pro's (m.groups rows carry it only in Pro).
 */
export function olderDrawerBody(m) {
  const groups = Array.isArray(m.groups) ? m.groups : [];
  if (!groups.length) return '<p class="prj-sub">No older handoff.</p>';
  return groups.map((g) => drawerSection({ label: g.who + ' · ' + fmtCount(g.rows.length), body: '<div class="prj-list">'
    + g.rows.map((r) => row({ id: 'older:' + r.key, icon: 'page', title: r.title, meta: r.meta + (r.name ? ' · ' + r.name : ''), opens: true })).join('') + '</div>' })).join('')
    + drawerNote('Each is the latest handoff of earlier work, kept in full. Open one to read it.');
}

/** This work-stream's journal (the History drawer). */
export function recordBody(m) {
  if (m.journal && Array.isArray(m.journal.rows) && m.journal.rows.length) {
    return table({ id: 'prj-journal', caption: 'This handoff’s Save history', columns: [
      { id: 'when', label: 'When' }, { id: 'harness', label: 'Agent harness' }, { id: 'model', label: 'Model', pro: true },
      { id: 'headline', label: 'Headline' }, { id: 'notes', label: 'Details' }],
    pro: !!m.pro,
    rows: m.journal.rows }) + (m.journal.moreHtml || '');
  }
  return '<p class="prj-sub">' + esc(m.journalWords || 'No save was read for this handoff yet.') + '</p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.12.0 — THE GRID (a1/a2, C-14): agent harness × computer
// ═══════════════════════════════════════════════════════════════════════════

/** One cell: a marker shape + ONE word, then a quiet "open now" / "used …"
 *  or the neutral "in use now". */
function gridCell(c, rowId, colId, colName, about) {
  const k = ['needs-you', 'ready', 'working', 'error', 'unknown', 'waiting'].includes(c.kind) ? c.kind : 'off';
  return '<div class="prj-grid-slot" role="cell" data-state="' + k + '" data-col="' + esc(colId) + '"' + (c.later ? ' data-later="1"' : '') + (c.live ? ' data-live="1"' : '') + (c.waiting ? ' data-waiting="1"' : '') + '>'
    // Audit m6: at phone width the column headers are gone, so each cell names its computer.
    + (colName ? '<span class="prj-grid-cn">' + icon('computer', { size: 12 }) + esc(colName) + '</span>' : '')
    // v4.19.1 (F47): a word with a fix in Setup is its own door, at that fix.
    + '<span class="prj-grid-main">' + stateDoor(markerShape(k, 14) + '<span class="prj-grid-word">' + esc(c.text) + '</span>', c.door || null, { word: c.text, about, id: 'prj-grid-door-' + rowId })
    + (c.later ? infoTip({ id: 'prj-later-' + String(rowId).replace(/[^A-Za-z0-9_-]/g, '-'), key: 'projects.set-up-later' }) : '')
    // v4.13.0 (owner T1): "Connected · entry not found" carries its ⓘ.
    + (!c.later && c.tip === 'projects.entry-not-found' ? infoTip({ id: 'prj-grid-tip-' + String(rowId).replace(/[^A-Za-z0-9_-]/g, '-') + '-' + String(colId).replace(/[^A-Za-z0-9_-]/g, '-'), key: 'projects.entry-not-found' }) : '')
    + '</span>'
    + '<span class="prj-grid-quiet">' + (c.live ? inUseNowMark() : esc(c.quiet || '')) + '</span></div>';
}

/** g = model.js harnessGrid(). Columns: this computer first, then each
 *  other computer with "as of its last backup, ‹age›". Set up later rows
 *  come last, dimmed, never with a ◆ (C-3). */
export function harnessGridHtml(g) {
  if (!g || !Array.isArray(g.rows) || !g.rows.length) return '';
  const cols = g.computers || [];
  // Another computer: The Curator's mark, and WHEN its facts came in (model.js otherAsOf), the words Home says too.
  const head = '<div class="prj-grid-tr prj-grid-head" role="row"><span role="columnheader" class="prj-grid-rh"><span class="visually-hidden">Agent harness</span></span>'
    + cols.map((c) => '<span role="columnheader" class="prj-grid-col" data-col="' + esc(c.id) + '">' + icon('computer', { size: 14 })
      + '<strong class="prj-grid-col-name" title="' + esc(c.name) + '">' + esc(c.name) + '</strong>'
      + (c.asOf && c.sub ? routeMarkHtml({ route: 'curator', words: { simple: c.sub, pro: c.sub } }) : c.sub ? '<span class="prj-grid-col-sub">· ' + esc(c.sub) + '</span>' : '') + '</span>').join('') + '</div>';
  const rows = g.rows.map((r) => '<div class="prj-grid-tr' + (r.later ? ' is-later' : '') + '" role="row" data-harness="' + esc(r.id) + '">'
    + '<span role="rowheader" class="prj-grid-rh"><span class="prj-grid-mono" aria-hidden="true">' + esc(r.mono) + '</span>'
    + '<span class="prj-grid-names"><button type="button" class="prj-grid-name" data-kit-row-open="harness:' + esc(r.id) + '">' + esc(r.name) + '</button>'
    + (r.sub ? '<span class="prj-grid-rsub">' + esc(r.sub) + '</span>' : '') + '</span></span>'
    + cols.map((c) => gridCell((r.cells && r.cells[c.id]) || { kind: 'off', text: '—' }, r.id, c.id, c.name, r.name)).join('') + '</div>').join('');
  // The legend names the states the grid draws — never an amber key on a
  // grid where nothing needs you (amber is needs-you only).
  const kinds = new Set(g.rows.flatMap((r) => cols.map((c) => (r.cells && r.cells[c.id] && r.cells[c.id].kind) || 'off')));
  const legend = '<div class="prj-grid-legend">'
    + (kinds.has('ready') ? '<span class="prj-grid-key" data-state="ready">' + markerShape('ready', 12) + 'can continue</span>' : '')
    + (kinds.has('needs-you') ? '<span class="prj-grid-key" data-state="needs-you">' + markerShape('needs-you', 12) + 'needs you — only for a harness in use</span>' : '')
    + (kinds.has('waiting') ? '<span class="prj-grid-key" data-state="waiting">' + markerShape('waiting', 12) + 'a newer handoff waits on GitHub</span>' : '')
    + (kinds.has('unknown') ? '<span class="prj-grid-key" data-state="unknown">' + markerShape('unknown', 12) + 'connected, its setup can’t be checked here</span>' : '')
    + '<span class="prj-grid-key" data-state="off">' + markerShape('off', 12) + 'ready to start, or not in use</span>'
    + (cols.length > 1 ? '<span class="prj-grid-honesty">' + esc(g.honesty || CW.othersHonesty) + '</span>' : '')
    + '</div>';
  // N-6: the Claude app's Code tab is a row; Claude Code's own row is shown
  // only when its setup is found or it was used here — else one quiet line.
  const codeLine = g.codeNotHere ? '<p class="prj-sub prj-grid-code">Claude Code in the Terminal, VS Code or JetBrains: not set up here '
    + infoTip({ id: 'prj-code-not-here', key: 'projects.harness' }) + '</p>' : '';
  return '<section class="prj-card prj-grid" role="table" aria-label="Agent harness × computer" style="--prj-grid-cols:' + cols.length + '">' + head + rows + legend + '</section>' + codeLine;
}

// ═══════════════════════════════════════════════════════════════════════════
// AGENT HARNESSES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { pro, state: 'loading'|'error'|'ok', error, recheckError, machineWord,
 *       table: {columns, rows, computers}, files: [{name, kind, word, door, route, readers}], filesNeed,
 *       skills: [rows] (both layouts since v4.21.0), notices, travel, checkedWords, checking,
 *       pickerHtml, customHtml, repoHtml }
 */
export function agentsPanel(m) {
  const out = [];
  const word = m.machineWord || 'computer';
  // SIMPLIFY #4 (P0): ONE Check again, in the section head — the grid (Simple)
  // and the table (Pro) are the same records, so they never share a screen.
  const tools = (m.checkedWords ? '<span class="prj-sub">' + esc(m.checkedWords) + '</span>' : '')
    + btn(m.checking ? 'Checking…' : CHECK_AGAIN, { 'data-setup-act': 'check' }, 'secondary', 'prj-check-again');
  const rows = m.table && Array.isArray(m.table.rows) ? m.table.rows : [];
  // Simple = the grid; Pro = the table INSTEAD of it (owner A16/A17: Pro adds
  // the per-check facts, never a second picture of the same thing).
  const grid0 = harnessGridHtml(m.grid);
  // A model with no grid (an older reading) draws the table in both layouts.
  const useTable = rows.length > 0 && (!!m.pro || !grid0);
  const gridHtml = useTable ? '' : grid0;
  const has = !!gridHtml || useTable;
  out.push(eyebrow('Which agent harness can pick this project up', { info: infoTip({ id: 'prj-harness-info', key: 'projects.harness' }), aside: has ? tools : '' }));
  // Route marks (r1): where each fact comes from, said once as a legend.
  if (has && m.routes === true) out.push(routeLegendHtml());
  if (m.recheckError) out.push(notice({ tone: 'info', title: 'The last check did not finish.', line: m.recheckError + ' What is shown is the reading before it.' }));
  if (m.state === 'loading' && !has) {
    out.push(skeletonBlock(skeletonTable(5, 3), 'Checking this ' + word + '…'));
  } else if (m.state === 'error' && !has) {
    out.push(notice({ tone: 'error', title: 'Could not check this ' + word + '.', line: m.error || '' }));
  } else if (!has) {
    // A8: an empty project says where it is set up — Setup — through the header's door.
    out.push(card('<div class="prj-empty"><p>No agent harness on this project yet. An agent harness is the app an AI agent runs in — Claude Code, Codex, Cursor, Antigravity. Setup for this project connects one.</p></div>', 'Agent harnesses'));
  } else if (useTable) {
    // The grid's other-computer columns join the table (the same facts, one picture).
    const t = tableWithComputers(m.table, m.grid);
    out.push(stepsTable({ id: 'prj-steps', caption: 'Each agent harness on this ' + word + ': connected, its last read or save, and what other computers saved',
      lead: { label: 'Agent harness' }, end: { label: 'Can continue here' }, columns: t.columns, rows: t.rows }));
  } else {
    out.push(gridHtml);
  }
  // v4.21.0 (owner H4, design B): what the agent harnesses READ — the instruction
  // files and the skills folders — is ONE list in both layouts, each thing once.
  if (has) out.push(readsSectionHtml(m));
  // A model with no grid (an older reading): another computer is a ROW in
  // Simple, as before the grid (Pro's table has no column for it then).
  const comps = m.table && Array.isArray(m.table.computers) ? m.table.computers : [];
  if (comps.length && !m.pro && !grid0) {
    out.push(eyebrow('Other computers', { info: infoTip({ id: 'prj-computers-info', key: 'context.setup' }) }));
    out.push(card('<div class="prj-list">' + comps.map((c, i) => row({ id: 'comp:' + (c.index === undefined ? i : c.index), icon: 'computer', title: c.name, meta: c.line,
      status: marker('unknown', { word: UNSEEN_WORD }), opens: true })).join('') + '</div>', 'Other computers'));
  }
  out.push(notices(m.notices));
  return '<div class="prj-stack" data-prj-section="agents">' + out.join('') + '</div>';
}

export const READS_TITLE = 'Instructions and skills';
/**
 * v4.21.0 (owner H4, design B, approved 2026-12-20) — WHAT THE AGENT HARNESSES
 * READ: this project's instruction files and the skills folders on this
 * computer, ONE list in Simple and Pro, ONE row shape (kind · name · who reads
 * it · ONE state). Each thing is said here once; the harness table above no
 * longer repeats it per harness. A row's ONE door: its state, when Setup can fix
 * it (no › then); otherwise a file row opens the instructions drawer, and a
 * skills folder, whose drawer would add nothing, opens nothing.
 *   m = { files: [{name, kind, word, door?, routeHtml?, readers?}], skills: [skillsFolders rows],
 *         folderNeed, hereName, machineWord }
 */
export function readsSectionHtml(m) {
  const word = m.machineWord || 'computer';
  const files = Array.isArray(m.files) ? m.files.filter((f) => f && f.name) : [];
  const skills = Array.isArray(m.skills) ? m.skills : [];
  if (!files.length && !skills.length) return '';
  const noFolder = files.length > 0 && files.every((f) => f.word === 'folder not set');
  const routes = files.map((f) => (f.route ? routeMarkHtml(f.route, { pro: !!m.pro }) : ''));
  const sameRoute = routes.length > 0 && routes[0] && routes.every((r) => r === routes[0]);
  const group = (label, aside) => '<p class="prj-reads-group">' + esc(label) + (aside ? '<span class="prj-reads-aside">' + aside + '</span>' : '') + '</p>';
  const state = (kind, w, door, about, id) => stateDoor(marker(kind, { word: w }), door || null, { word: w, about, id });
  let opened = false;
  const fileRows = noFolder
    ? [row({ id: 'file:folder', icon: 'project', title: 'Project folder', meta: 'on ' + (m.hereName || 'this ' + word),   // "not set" is the state's own word, said once (v4.21.0)
      status: state(m.folderNeed ? 'needs-you' : 'off', 'Folder not set', files[0].door, 'Project folder', 'prj-reads-folder') })]
    : files.map((f, i) => {
      const mk = fileMark(f);
      const meta = [Array.isArray(f.readers) && f.readers.length ? 'read by ' + f.readers.join(', ') : '', mk.note].filter(Boolean).join(' · ');
      const routeHtml = !sameRoute && routes[i] ? routes[i] : '';
      const opens = !f.door;
      const first = opens && !opened;
      if (opens) opened = true;
      return row({ id: opens ? 'instructions:' + f.name : 'file:' + f.name, icon: 'page', title: f.name, wrapMeta: true,
        ...(routeHtml ? { metaHtml: (meta ? esc(meta) + ' · ' : '') + routeHtml } : { meta }),
        status: state(mk.kind, mk.word, f.door, f.name, 'kit-file-door-' + f.name), opens,
        ...(opens ? { targetId: first ? 'prj-agents-instructions' : 'prj-agents-instructions-' + String(f.name).replace(/[^A-Za-z0-9_-]/g, '-') } : {}) });
    });
  const skillRows = skills.map((s) => row({ id: 'skills:' + s.id, icon: 'folder', title: s.folder, meta: s.meta, wrapMeta: true,
    status: state(s.kind, s.word, s.door, s.folder, 'prj-skills-door-' + s.id) }));
  const body = (files.length ? group('Instruction files', '· in the project folder' + (sameRoute ? ' ' + routes[0] : '')) + fileRows.join('') : '')
    + (skillRows.length ? group('Skills', '· on this ' + esc(word)) + skillRows.join('') : '');
  return eyebrow(READS_TITLE, { count: (noFolder ? 1 : files.length) + skills.length, info: infoTip({ id: 'prj-skills-info', key: 'projects.harness' }),
    aside: '<span class="prj-sub">one file or folder can serve several agent harnesses</span>' })
    + card('<div class="prj-list prj-reads" id="prj-agents-reads">' + body + '</div>', READS_TITLE);
}

/**
 * v4.17.0 (SIMPLIFY #4): Pro's table carries the grid's other-computer
 * columns — "‹computer› · as of its backup", each cell what a save there
 * proves — so Pro loses no fact when it draws the table INSTEAD of the grid.
 */
export function tableWithComputers(table, grid) {
  const cols = grid && Array.isArray(grid.computers) ? grid.computers.filter((c) => c && !c.here) : [];
  if (!table || !cols.length) return table;
  const KINDS = ['needs-you', 'ready', 'working', 'error', 'unknown', 'waiting', 'off'];
  const byHarness = new Map((grid.rows || []).map((r) => [r.id, r]));
  return {
    ...table,
    columns: table.columns.concat(cols.map((c) => ({ id: 'pc-' + c.id, label: c.name, sub: c.sub || 'as of its backup' }))),
    rows: table.rows.map((r) => {
      const g = byHarness.get(r.tool);
      const cells = { ...(r.cells || {}) };
      for (const c of cols) {
        const x = g && g.cells ? g.cells[c.id] : null;
        // v4.21.0 (owner H4): a save there that proves it can continue says WHEN ("saved 4 days ago"); "Can continue" is the outcome column's word, never said twice in a row.
        cells['pc-' + c.id] = !x ? null : x.kind === 'ready' && x.quiet ? { kind: 'ready', text: x.quiet, line: '' }
          : { kind: KINDS.includes(x.kind) ? x.kind : 'off', text: x.text || '', line: x.quiet || '' };
      }
      return { ...r, cells };
    }),
  };
}

/**
 * ONE AGENT HARNESS'S DRAWER BODY (P7-13, mockup e1): the four checks — as
 * STATUS (separate marks, no line) when nothing is left, as the connected
 * steps RAIL when a step is (P7-15) — then one group per thing with its route
 * label and one action per line; the instruction difference folded under
 * "Your edits" / "What changed" (open in Pro); what other computers' saves
 * prove; Pro's facts and every step in full.
 *   m = { ready, checks: [{kind, label, unseen?}], rail: [{label, state}],
 *         groups: [drawerGroup opts], others: [{name, line}], facts, word,
 *         openIn: {tool, label} }
 */
export function harnessDrawerBody(m) {
  const out = [];
  if (m.inPlace) {
    const part = (label, rows) => (rows.length ? drawerGroup({ label, rows: rows.map(readOnlyLine).map((r) => withDiff(r, m)) }) : '');
    out.push(part(ALREADY_DONE, m.inPlace.rows), part('Not checked here', m.inPlace.unchecked));
    if (m.inPlace.note) out.push('<p class="prj-drawer-say">' + esc(m.inPlace.note) + '</p>');
    if (m.others && m.others.length) out.push(otherComputersSection(m.others));
    if (m.facts && m.facts.length) out.push(drawerSection({ label: 'Facts', body: drawerFacts(m.facts) }));
    return out.join('');
  }
  if (m.ready) out.push(drawerChecks(m.checks || []));
  else if (Array.isArray(m.rail) && m.rail.length) out.push(stepsRail({ label: 'What is left', steps: m.rail }));
  for (const g of m.groups || []) {
    out.push(drawerGroup({ ...g, rows: (g.rows || []).map(readOnlyLine).map((r) => withDiff(r, m)) }));
  }
  if (m.openIn) out.push('<div class="prj-drawer-links">' + linkButton({ label: 'Open this project in ' + m.openIn.label, attrs: { 'data-setup-act': 'open-in-agent', 'data-tool': m.openIn.tool } }) + '</div>');
  out.push(otherComputersSection(m.others));
  if (m.facts && m.facts.length) out.push(drawerSection({ label: 'Facts', body: drawerFacts(m.facts) }));
  return out.join('');
}

/** A drawer line with its folded difference (its "not / never" line always said). */
const withDiff = (r, m) => (r.diff
  ? { ...r, extraHtml: (r.extraHtml || '') + diffFold(r.diffLabel || 'What changed', r.diff, !!m.pro, r.diffKey, r.diffOld === true, m.domain) } : r);

/** What this harness saved on the person's other computers (a save is all that is known of them). */
function otherComputersSection(others) {
  return drawerSection({ label: 'On your other computers', body: (others && others.length
    ? '<ul class="prj-drawer-list">' + others.map((o) => '<li><strong>' + esc(o.name) + '</strong> — ' + esc(o.line) + '</li>').join('') + '</ul>'
    : '<p class="prj-sub">' + esc('No save from another computer yet.') + '</p>')
    + drawerNote('Set-up on another computer can’t be seen from here; a save from there is what proves it was connected and knew this project.') });
}

/**
 * v4.17.0 (owner A8): a drawer on a page is READ-ONLY detail. A line keeps an
 * action only when it only reads (Show the file, Reveal, Check again); every
 * setup press moved into Setup, and the drawer's ONE door (its footer's
 * "Fix in Setup") is where the doing starts.
 */
const READ_ONLY_ACTS = new Set(['file-open', 'reveal', 'check']);
export function readOnlyLine(r) {
  if (!r || !r.action) return r;
  const a = r.action.attrs || {};
  return READ_ONLY_ACTS.has(a['data-setup-act']) ? r : { ...r, action: undefined };
}

/**
 * Fix round B (gate #3) — THE DIFFERENCE IN ONE LINE, for Simple:
 *   old block      "3 old Curator lines to replace · 2 new lines come in · your 1 line stays · the domain you added is kept"
 *   current block  "The Curator’s part is current · your 2 lines stay"
 * Counted from the SAME runs Pro lists (diffLines / diffTotals); a run of the
 * owner's that names the project's domain is said as "the domain you added
 * is kept". '' when there is nothing to say.
 */
export function diffSummary(diff, o = {}) {
  const d = diff && typeof diff === 'object' ? diff : {};
  const old = o.old === true;
  const l = diffLines(old ? { ...d, __old: true } : d);
  const t = diffTotals(d);
  const dom = typeof o.domain === 'string' && o.domain.trim() ? o.domain.trim().toLowerCase() : '';
  const mine = l.yours.filter((x) => x.who !== 'oldCurator');
  const domainRun = dom ? mine.find((x) => String(x.text).toLowerCase().includes(dom)) : null;
  const listedOld = l.yours.length - mine.length;
  // Runs the server counted beyond the ones it listed are split like the listed ones.
  const extraAdded = Math.max(0, t.yours - l.yours.length);
  const oldN = (old ? listedOld + (listedOld && !mine.length ? extraAdded : 0) : 0) + t.changed;
  const yoursN = mine.length - (domainRun ? 1 : 0) + (!old || !listedOld ? extraAdded : 0);
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const parts = [];
  if (old) {
    if (oldN) parts.push(plural(oldN, 'old Curator line', 'old Curator lines') + ' to replace');
    if (t.current) parts.push(plural(t.current, 'new line comes in', 'new lines come in'));
  } else {
    parts.push('The Curator’s part is current');
  }
  if (yoursN > 0) parts.push('your ' + plural(yoursN, 'line stays', 'lines stay'));
  if (domainRun) parts.push('the domain you added is kept');
  return parts.length ? (parts.join(' · ').charAt(0).toUpperCase() + parts.join(' · ').slice(1)) : '';
}

/** A fold under a drawer line: "Your edits" / "What changed" with the
 *  colourless difference (P7-8; closed in Simple, open in Pro). */
export function diffFold(label, diff, open, key, old, domain) {
  // Fix round B (gate #3): Simple says the difference LINE by line in one
  // sentence; the word-level runs are Pro only (under the same sentence).
  const words = wordDiff({ diff, label, old: old === true });
  if (!words) return '';
  const sum = diffSummary(diff, { old: old === true, domain });
  const body = (sum ? '<p class="prj-sub prj-diff-sum">' + esc(sum) + '</p>' : '') + (open ? words : '');
  // Audit m1 (never-hide): a WARNING never sits inside a closed fold — an
  // edit of the owner's that says not / never is said OUTSIDE it, quiet, in
  // both modes. V-5 (a, owner 2026-12-03): ONE line with its ONE action,
  // "Show your edits", which opens the fold below (never Pro-only).
  const neg = old !== true && diff && Array.isArray(diff.added) && diff.added.some((x) => x && x.negation === true);
  const k = key || 'prj-diff';
  return (neg ? negationLine(k) : '') + renderFoldRows(renderFoldRow({ key: k, label, open: !!open, bodyHtml: body }));
}

/** The line a negation in the owner's edits gets, outside the fold (audit m1 → V-5 a). */
export const NEGATION_LINE = 'Your edits say “not” or “never”';
/** Its one action: it opens the edits fold (memory.js `show-edits`). */
export const SHOW_EDITS = 'Show your edits';
/** V-5 (a): the not / never line, said in BOTH modes, with its one action. */
export function negationLine(foldKey) {
  return '<div class="prj-neg-line" data-never-pro>' + drawerNote(NEGATION_LINE + ' ·',
    button({ kind: 'secondary', size: 'sm', label: SHOW_EDITS, attrs: { 'data-prj-act': 'show-edits', 'data-fold': foldKey } })) + '</div>';
}

/**
 * THE INSTRUCTIONS DRAWER'S BODY (P7-8 / P7-14, mockup e2) — v4.17.0 (A8):
 * READ-ONLY. One group per file ("READ BY CODEX · THE PROJECT'S GIT"), its
 * word, the difference folded; then the project's folder. Updating a file,
 * copying the instructions and choosing the folder moved into Setup (A6's two
 * directions); the drawer's footer carries the ONE door when something needs you.
 *   m = { pro, files: [{name, kind, word, readers, diff, edited, git, route}], folder: {display}|null, knownCopies?: [{path, display}] }
 */
export function instructionsDrawerBody(m) {
  const out = [];
  for (const f of m.files || []) {
    const fold = f.diff ? diffFold(f.kind === 'ready' ? 'Your edits' : 'What changed', f.kind === 'ready' ? { ...f.diff, missing: [] } : f.diff, !!m.pro, 'prj-diff-' + f.name, f.kind !== 'ready', m.domain) : '';
    out.push(drawerGroup({ label: 'Read by ' + (f.readers || []).join(', '), route: 'the project’s git', rows: [{
      // v4.18.0: the title SAYS the state once; the marker's hidden word is not said a second time.
      kind: f.kind, stateInTitle: true, title: f.name + ' · ' + (f.kind === 'ready' ? f.word : f.word === 'old' ? 'old instructions' : f.word),
      sub: [f.kind === 'ready' && f.edited ? 'The Curator’s part is current; your own lines are kept' : f.kind === 'update' ? 'The Curator’s part is older — Setup replaces it and keeps your lines outside it' : f.kind === 'needs-you' && f.word === 'old' ? 'The Curator’s part is older — Setup replaces it and keeps your lines outside it' : '', f.git].filter(Boolean).join(' · '),
      extraHtml: fold + (f.route ? routeMarkHtml(f.route, { pro: !!m.pro }) : ''),
    }] }));
  }
  if (m.folder) {
    // Gate #3: Simple names the folder by its last name; Pro keeps the full path.
    const last = String(m.folder.display || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || m.folder.display;
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: 'ready', title: m.pro ? m.folder.display : last, sub: 'Where The Curator reads the instruction files' },
      // F63: the other folders the choice answered: a fact, no need.
      ...(Array.isArray(m.knownCopies) ? m.knownCopies : []).filter((c) => c && c.path).map((c) => ({ kind: 'off', stateInTitle: true, title: 'Another copy: ' + (c.display || c.path), sub: 'Not used for this project' }))] }));
  } else {
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: m.folderNeed === false ? 'off' : 'needs-you', title: 'Not set on ' + (m.hereName || 'this computer'), sub: 'Set it in Setup, so The Curator can check the instruction files' }] }));
  }
  return out.join('');
}

// ═══════════════════════════════════════════════════════════════════════════
// WHAT THEY READ
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// EVERY NOTE (Pro, inside the History drawer)
// ═══════════════════════════════════════════════════════════════════════════

/** m = { rows, q, harnesses, harnessPickerHtml, summary, savesLine, sortBy, canDelete, deleteHtml } */
export function historyPanel(m) {
  const out = [];
  out.push('<div class="prj-toolbar">'
    + '<input type="search" class="prj-search" id="prj-history-q" data-prj-filter="history" placeholder="Search handoffs…" aria-label="Search handoffs" value="' + esc(m.q || '') + '">'
    + (m.harnessPickerHtml || '')
    + '</div>');
  if (m.summary || m.savesLine) {
    out.push(table({ id: 'prj-history-figures', caption: 'Agent harness connections', columns: [{ id: 'k', label: 'Reading' }, { id: 'v', label: 'Value' }],
      rows: [m.summary ? { id: 's', cells: { k: m.summaryLabel || 'Connections', v: m.summary } } : null,
        m.savesLine ? { id: 'b', cells: { k: 'Saves by agent harness', v: m.savesLine } } : null].filter(Boolean) }));
  }
  out.push(table({
    id: 'prj-history',
    caption: 'Every handoff: the latest under each name, per computer',
    opens: true,
    sortBy: m.sortBy || { id: 'when', dir: 'desc' },
    columns: [
      { id: 'when', label: 'When', sort: true },
      { id: 'scope', label: 'Saved under', sort: true },
      { id: 'harness', label: 'Agent harness', sort: true },
      { id: 'model', label: 'Model', sort: true },
      { id: 'headline', label: 'Headline' },
      { id: 'computer', label: 'Computer', sort: true },
      { id: 'size', label: 'Size', numeric: true, sort: true },
    ].concat(m.canDelete ? [{ id: 'del', label: 'Delete' }] : []),
    rows: (m.rows || []).map((r) => ({ id: r.id, targetId: r.targetId, cells: {
      when: { text: r.when, sort: r.seconds === null ? null : -r.seconds },
      scope: r.scope, harness: r.harness || '—', model: r.model || '—', headline: r.headline || '—',
      computer: r.computer || '—',
      size: { text: r.bytes === null ? '—' : fmtSize(r.bytes), sort: r.bytes },
      del: m.canDelete ? { html: button({ kind: 'destructive', size: 'sm', label: 'Delete', asks: true, attrs: { 'data-ws-delete': r.scope, 'aria-label': wsDeleteLabel(r.scope) } }) } : '',
    } })),
  }));
  if (!(m.rows || []).length) out.push('<p class="prj-sub">No handoff matches.</p>');
  out.push(flow(m.deleteHtml, 'deleteHtml'));
  return '<div class="prj-stack">' + out.join('') + '</div>';
}

/** Is the view's one primary somewhere in this markup? (P7-10's guard, for the view.) */
export function viewPrimaryCount(html) { return primaryCount(html); }
