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
import { marker, markerShape, UNSEEN_WORD, inUseNowMark } from '../../shared/status.js';
import { WORDS as CW, RECENT_SHOWN } from './model.js';
import { count, filterChip } from '../../shared/labels.js';
import { button, linkButton, infoTip } from '../../shared/button.js';
import { drawerSection, drawerFacts, drawerChecks, drawerGroup, drawerPart, drawerNote } from '../../shared/drawer.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';
import { handoff } from '../../shared/handoff.js';
import { icon } from '../../shared/icons.js';
import { stepsTable, filesLine } from '../../shared/steps-table.js';
import { changeLineHtml } from '../../shared/harness-pick.js';
import { wordDiff, diffLines, diffTotals } from '../../shared/diff.js';
import { skeletonHandoff, skeletonRows, skeletonTable, skeletonBlock } from '../../shared/skeleton.js';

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
  { id: 'now', label: 'Next session' },
  { id: 'agents', label: 'Agent harnesses' },
  { id: 'kit', label: 'What they read' },
]);
export const SIMPLE_TABS = Object.freeze(TAB_ITEMS.map((t) => t.id));
export const PRO_ONLY_TABS = Object.freeze([]);
/** The v4.x tabs retired in 6.1, and where their content went. */
export const RETIRED_TABS = Object.freeze({ history: 'now', budget: 'kit', computers: 'agents' });

/** The embedded flows (today's code, reused), by the model key that carries each. */
export const EMBEDDED_FLOWS = Object.freeze([
  'briefEditorHtml', 'documentsHtml', 'knowledgeHtml', 'plannerHtml', 'meterHtml',
  'sessionNoticesHtml', 'repoHtml', 'customHtml', 'pickerHtml', 'deleteHtml', 'budgetPickersHtml',
  'receivesHtml', 'reachHtml', 'copyOutcomeHtml', 'mirrorsHtml',
]);

/** The one header action (P6-D0 wording). ALWAYS secondary (P7-10). */
export const CONNECT_LABEL = 'Connect an agent harness';

/** What the connect flow does, said where it starts. */
export const CONNECT_PROMISE = 'The Curator sets it up for you where it can; otherwise it shows exactly what to paste.';

/** The quiet line's door to Pro, in Simple. */
export const MORE_IN_PRO_LINE = 'More in Pro';

/** The names on screen (one name per thing). */
export const COPY_CONTINUE = 'Copy “continue” prompt';
export const COPY_INSTRUCTIONS = 'Copy the instructions';
export const COPY_MESSAGE = 'Copy a message for your agent harness';
export const NEEDS_HOME_LABEL = 'Before your next session';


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

/** The header's needs marker: "◆ 2 need a step" (a count, said in words). */
export function needsLine(n, tab) {
  if (!Number.isInteger(n) || n <= 0) return '';
  const words = '<span>' + esc(fmtCount(n) + (n === 1 ? ' needs a step' : ' need a step')) + '</span>';
  // v4.11.2 (gate F2): off Next session it is a link to Next session's
  // needs-you home, where the fixes are (P7-3) — never a second list.
  if (tab && tab !== 'now') {
    return '<button type="button" class="prj-needs-line prj-needs-link" data-state="needs-you" data-prj-act="needs-home" title="Open Next session’s list of what needs you">'
      + markerShape('needs-you', 12) + words + '</button>';
  }
  return '<span class="prj-needs-line" data-state="needs-you">' + markerShape('needs-you', 12) + words + '</span>';
}

/**
 * The whole main column for one project.
 *   m = { pro, tab, title, sentence, needs (count on Next session), menuHtml,
 *         counts: {harnesses}, panelHtml, quietPath, checking }
 */
export function renderProjectsPage(m) {
  const pro = !!m.pro;
  const c = m.counts || {};
  const needs = Number.isInteger(m.needs) ? m.needs : 0;
  const items = TAB_ITEMS.map((t) => {
    if (t.id === 'now') return needs > 0 ? { ...t, countHtml: count(needs, { need: true }) } : t;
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
  const mark = needsLine(needs, m.tab) + (m.sentence ? '<span class="prj-checking"' + (m.checking ? ' data-on="1">' + checking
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
    info: infoTip({ id: 'prj-page-info', key: 'context.page' }),
    sentence: m.sentence || (m.checking ? 'Checking this ' + (m.machineWord || 'computer') + '…' : ''),
    statusMark: mark,
    actions: button({ kind: 'secondary', label: CONNECT_LABEL, icon: 'plus', id: 'prj-connect', attrs: { 'data-prj-act': 'connect' } }),
    more: m.menuHtml || '',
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

/** A needs-you item's fix carries a STABLE id: a drawer it opens hands focus back to it. */
export function needsFixId(item, i) {
  const k = String((item && item.id) || i).replace(/[^A-Za-z0-9_-]+/g, '-');
  return 'prj-need-' + k;
}

/** "Before your next session" (P7-3): one row per problem, its reason, ONE
 *  fix (the FIRST is the view's primary) and a › to its drawer. */
export function needsHtml(items, o = {}) {
  const list = Array.isArray(items) ? items : [];
  return needsHome({ label: NEEDS_HOME_LABEL, items: list.map((it, i) => ({
    key: it.id,
    reason: it.reason,
    detail: it.detail,
    icon: it.icon || 'choice',
    fix: button({ kind: i === 0 && o.primary !== false ? 'primary' : 'secondary', size: 'sm', label: it.fix.label, attrs: it.fix.attrs, id: needsFixId(it, i), icon: /^Copy\b/.test(it.fix.label) ? 'copy' : undefined }),
    // Audit m2: the › carries a stable id, so a drawer it opens hands focus back to it.
    opens: it.opens ? { ...it.opens, elId: needsFixId(it, i) + '-open' } : undefined,
  })) });
}

/** A panel that has not got its data yet: a skeleton in its final shape (P7-12). */
export function loadingPanel(words, shape) {
  if (shape === 'agents') return skeletonBlock(skeletonTable(5, 3), words || 'Checking this computer…');
  if (shape === 'kit') return skeletonBlock('<div class="prj-card prj-bar-card">' + skeletonRows(1) + '</div>' + skeletonRows(4), words || 'Measuring what an agent reads…');
  return skeletonBlock(eyebrow('The latest note') + skeletonHandoff({ picks: 3 }) + eyebrow('Other work-streams') + skeletonRows(1), words || 'Reading this project…');
}

// ═══════════════════════════════════════════════════════════════════════════
// NEXT SESSION
// ═══════════════════════════════════════════════════════════════════════════

/** The relay's drawn width for a viewport: the full width on a desktop, a
 *  narrower one on a phone; wider than its cell, it opens at its newest end. */
export function relayWidthFor(viewport) {
  return Number.isFinite(viewport) && viewport <= 700 ? 480 : 820;
}

/** The legend under the relay (P7-6 / gate #5): one line, plain. */
export const RELAY_LEGEND = 'Each dot is one save, by the agent harness it names · the ringed dot is the latest note · the dashed one is your next session';

/** The week's saves, drawn as dots on straight lanes (P7-6; Pro's Next
 *  session and the History drawer, both modes). */
export function relayFigure(r, width) {
  return relay({ label: r.label, width: Number.isFinite(width) ? width : 820, lanes: r.lanes, saves: r.saves, now: r.now, from: r.from,
    ticks: r.ticks, next: r.next, partial: r.partial, chainLine: false })
    + '<p class="prj-sub prj-relay-legend">' + esc(RELAY_LEGEND) + '</p>'
    + (r.partial === true ? '<p class="prj-sub prj-relay-floor">At least: only the newest saves were read — there may be more.</p>' : '');
}

/**
 * m = { error, notices, hasSave, rail: {steps, actions, note}, needs: [items],
 *       note: {by, mono, title, line, counts, size, targetId}|null, noteWait,
 *       picks, picksLabel, primary: 'continue'|'fix'|'step', relay, relayAside,
 *       relayWidth, others: [rows], history: {line, bars}|null, deleteHtml, pro }
 */
export function nowPanel(m) {
  const out = [];
  if (m.error) out.push(notice({ tone: 'error', title: 'Could not read this project’s notes.', line: m.error }));
  out.push(notices(m.notices));
  if (!m.hasSave) {
    // Before the first save (j, j2): three steps, then the slot of the note.
    const r = m.rail || { steps: [], actions: [] };
    out.push(eyebrow('Three steps, then your agent harness remembers', { id: 'prj-check-h', info: infoTip({ id: 'prj-steps-info', key: 'context.setup' }) }));
    const acts = (r.actions || []).map((a, i) => btn(a.label, a.attrs, i === 0 ? 'primary' : 'secondary', a.id)).join('');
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
    out.push(eyebrow('The latest note'));
    out.push('<div class="prj-card prj-card-dashed">' + row({ id: 'note:none', icon: 'handoff', title: 'No note yet', meta: 'It appears here after the first save', status: marker('off', { word: 'Not yet' }) }) + '</div>');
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
  out.push(eyebrow('The latest note', { id: 'prj-now-h', info: infoTip({ id: 'prj-latest-info', key: 'context.memory' }) }));
  const cont = button({ kind: m.primary === 'continue' ? 'primary' : 'secondary', size: 'sm', label: COPY_CONTINUE, icon: 'copy', id: 'prj-copy-continue', attrs: { 'data-prj-act': 'copy-continue' } });
  if (m.note) {
    out.push(handoff({
      note: { by: m.note.by, mono: m.note.mono, title: m.note.title, line: noteCardLine(m.note.line, m.note.title), counts: m.note.counts, size: m.pro ? m.note.size : '', openId: 'note:latest', targetId: m.note.targetId },
      picks: m.picks || [],
      picksLabel: m.picksLabel,
      foot: cont,
    }));
  } else if (m.noteWait) {
    out.push(skeletonBlock(skeletonHandoff({ picks: (m.picks || []).length || 2 }), m.noteWait));
  }
  out.push(flow(m.deleteHtml, 'deleteHtml'));
  if (m.pro && m.relay) {
    out.push(eyebrow(m.relay.label.replace(/^The relay · /, 'Saves · '), { info: infoTip({ id: 'prj-relay-info', key: 'context.overview' }), aside: esc(m.relayAside || '') }));
    out.push(card('<div class="prj-relay">' + relayFigure(m.relay, m.relayWidth) + '</div>', 'The week’s saves'));
  }
  // v4.12.0 (n1, C-5): Recent sessions · last 7 days (all of them), Past
  // sessions folded into ONE row → its drawer, Every save → the relay and
  // the journal. The 12 / 4 caps of "Other work-streams" are retired.
  if (m.sessions) out.push(sessionsHtml({ ...m.sessions, pro: m.pro }));
  else if (m.history) {
    out.push(card('<div class="prj-list prj-history">' + row({ id: 'history', icon: 'clock', title: EVERY_SAVE_LABEL, meta: m.history.line, opens: true, targetId: 'prj-history-open',
      status: m.pro && m.history.bars ? m.history.bars : '' }) + '</div>', EVERY_SAVE_LABEL));
  }
  return '<div class="prj-stack" data-prj-section="now">' + out.join('') + '</div>';
}

/** The week's saves per day, for Pro's History row (gate #11: labelled). */
export function historyBars(days) {
  if (!Array.isArray(days) || !days.length) return '';
  return '<span class="prj-daybars"><span class="prj-sub">saves per day</span>'
    + activityBars({ label: 'Saves per day, last 7 days', buckets: days.map((d) => ({ label: d.label, n: d.n })), unit: 'saves', width: 120, height: 22, lowerBound: days.lowerBound === true }) + '</span>';
}

/** The note drawer's body (P7-1, mockup c): the note in parts, then where its
 *  earlier notes are. Parts are TRUSTED markdown (shared/markdown.js). */
export function noteDrawerBody(m) {
  const parts = (m.parts || []).map((p) => drawerPart({ label: p.heading, count: p.count, html: p.html })).join('');
  return (m.waitHtml || parts || '<p class="prj-sub">This note is empty.</p>')
    + (m.earlier ? drawerNote(m.earlier, linkButton({ label: 'History', attrs: { 'data-prj-act': 'history-open' } })) : '')
    + flow(m.deleteHtml, 'deleteHtml');
}

/** The History drawer's body (P7-6): the relay on straight lanes, then this
 *  work-stream's journal, then (Pro) every note of every work-stream. */
export function historyDrawerBody(m) {
  const out = [];
  out.push(drawerSection({ label: m.relayLabel || 'Saves', body: m.relay ? relayFigure(m.relay, m.relayWidth || 460) : '<p class="prj-sub">' + esc(m.relayWords || 'Reading the saves…') + '</p>' }));
  out.push(drawerSection({ label: 'This work-stream’s journal', body: recordBody(m) }));
  if (m.pro && m.history) out.push(drawerSection({ label: 'Every note', body: historyPanel(m.history) }));
  return out.join('');
}

/** This work-stream's journal (the History drawer). */
export function recordBody(m) {
  if (m.journal && Array.isArray(m.journal.rows) && m.journal.rows.length) {
    return table({ id: 'prj-journal', caption: 'This work-stream’s journal', columns: [
      { id: 'when', label: 'When' }, { id: 'harness', label: 'Agent harness' }, { id: 'model', label: 'Model', pro: true },
      { id: 'headline', label: 'Headline' }, { id: 'notes', label: 'Notes' }],
    pro: !!m.pro,
    rows: m.journal.rows }) + (m.journal.moreHtml || '');
  }
  return '<p class="prj-sub">' + esc(m.journalWords || 'No journal line was read for this work-stream yet.') + '</p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.12.0 — SESSIONS (n1/n2/n3, C-5 · C-6)
// ═══════════════════════════════════════════════════════════════════════════

export const RECENT_LABEL = 'Recent sessions · last 7 days';
/** The one visible definition under Recent sessions (gate: session, save and latest note, said once). */
export const SESSIONS_DEFINITION = 'A session is one agent harness’s work on this project. Each save updates its note; the newest note is the latest note above.';
export const PAST_LABEL = 'Past sessions';
export const EVERY_SAVE_LABEL = 'Every save';

/** One session row (Simple): the headline, then harness · computer · age;
 *  the newest carries "Latest note". The scope is never the title. */
function sessionListRow(r) {
  return row({ id: r.id, icon: 'handoff', title: r.title, meta: r.meta, opens: true, targetId: r.targetId,
    status: r.latest ? marker('ready', { word: 'Latest note' }) : '' });
}

/**
 * Recent sessions · last 7 days (ALL of them — C-5: no cap; more than 8
 * shows 8 and folds the rest under "N more this week" in the same card),
 * then ONE folded "Past sessions (N)" row and the "Every save" row.
 *   m = { pro, recent: [sessionRow + latest], total, pastCount, pastLine,
 *         everyLine, everyBars, capped }
 */
/** Pro's line under a session's title: '' when the session is named for its agent harness; else the name, glossed (G13). PURE. */
export function sessionNameGloss(r) {
  const sc = r && typeof r.scope === 'string' ? r.scope : '';
  if (!sc || (r.harnessId && sc === r.harnessId)) return '';
  return 'saved under the name “' + sc + '”';
}

export function sessionsHtml(m) {
  const out = [];
  const recent = Array.isArray(m.recent) ? m.recent : [];
  const info = infoTip({ id: 'prj-sessions-info', key: 'projects.sessions' });
  if (recent.length) {
    out.push(eyebrow(RECENT_LABEL, { count: Number.isInteger(m.total) ? m.total : recent.length, info, id: 'prj-recent-h' }));
    out.push('<p class="prj-sub prj-sess-def">' + esc(SESSIONS_DEFINITION) + '</p>');
    if (m.pro) {
      out.push(table({ id: 'prj-sessions', caption: RECENT_LABEL, pro: true, opens: true, columns: [
        { id: 'session', label: 'Session' }, { id: 'harness', label: 'Agent harness' }, { id: 'computer', label: 'Computer' },
        { id: 'saved', label: 'Last saved' }, { id: 'saves', label: 'Saves (all time)', num: true }],
      rows: recent.map((r) => ({ id: r.id, cells: {
        // G13: never a harness id under a title. A session named for its
        // agent harness (C-6, the usual case) says nothing more; another name
        // is glossed ("saved under the name “main”").
        session: { html: '<span class="prj-sess-title">' + esc(r.title) + '</span>' + (sessionNameGloss(r) ? '<span class="prj-sess-scope">' + esc(sessionNameGloss(r)) + '</span>' : '') },
        harness: r.harness || '—', computer: (r.computer || '—') + (r.here ? ' · this' : ''),
        saved: { text: r.savedAt ? fmtAgeShort(r.savedAt) : '—', sort: Date.parse(r.savedAt) || null },
        saves: { text: Number.isInteger(r.saves) ? fmtCount(r.saves) : '—', sort: Number.isInteger(r.saves) ? r.saves : null },
      } })) }));
    } else {
      const shown = recent.slice(0, RECENT_SHOWN);
      const rest = recent.slice(RECENT_SHOWN);
      out.push(card('<div class="prj-list">' + shown.map(sessionListRow).join('')
        + (rest.length ? renderFoldRows(renderFoldRow({ key: 'prj-recent-more', label: fmtCount(rest.length) + ' more this week', bodyHtml: '<div class="prj-list">' + rest.map(sessionListRow).join('') + '</div>' })) : '')
        + '</div>', RECENT_LABEL));
    }
  }
  const tail = [];
  if (Number.isInteger(m.pastCount) && m.pastCount > 0) {
    tail.push(row({ id: 'past', icon: 'clock', title: PAST_LABEL + ' (' + fmtCount(m.pastCount) + ')', meta: m.pastLine || '', opens: true, targetId: 'prj-past-open' }));
  }
  if (m.everyLine) {
    tail.push(row({ id: 'history', icon: 'markdown', title: EVERY_SAVE_LABEL, meta: m.everyLine, opens: true, targetId: 'prj-history-open',
      status: m.pro && m.everyBars ? m.everyBars : '' }));
  }
  if (tail.length) out.push(card('<div class="prj-list prj-history">' + tail.join('') + '</div>', 'Past sessions and every save'));
  return out.join('');
}

/** "25 min ago" for a table cell. */
function fmtAgeShort(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '—';
  return fmtAge(t) || '—';
}

/** The session/save picture (n1's ⓘ, n3's head): a save REPLACES its
 *  session's latest note and ADDS a line to Every save. */
export const SAVE_PICTURE_LINES = Object.freeze([
  'A session is one agent harness’s run of work, under one name. A save is what the harness writes when it stops; it is the only proof a session happened.',
  // H7 (fix round 2): "How notes work" in two short sentences.
  'Each save replaces its session’s note; “continue” resumes the newest one. Every save also adds a line to Every save.',
]);

/**
 * THE PAST SESSIONS DRAWER (n3): the save picture's words, a search, the
 * sessions grouped by age (8–30 days · 31–90 · older), each row harness ·
 * computer · age. A row opens that session's note, whose drawer holds Move
 * to trash (the v3.75.0 act, typed confirm, restorable) — the ONLY place.
 *   m = { groups: pastGroups(), q, total, all, words, capped }
 */
export function pastDrawerBody(m) {
  const out = [];
  out.push(drawerSection({ label: 'How notes work', body: '<p class="prj-sub">' + esc(SAVE_PICTURE_LINES[1]) + '</p>' }));
  out.push('<div class="prj-past-search"><label class="visually-hidden" for="prj-past-q">Find a past session</label>'
    + '<input type="search" id="prj-past-q" class="prj-past-q" placeholder="A word from a note, an agent harness, a computer…" value="' + esc(m.q || '') + '" autocomplete="off"></div>');
  if (m.words) out.push('<p class="prj-sub">' + esc(m.words) + '</p>');
  for (const g of Array.isArray(m.groups) ? m.groups : []) {
    if (!g.total) continue;
    const body = g.rows.length ? '<div class="prj-list">' + g.rows.map((r) => row({ id: r.id, icon: 'handoff', title: r.title, meta: r.meta, opens: true })).join('') + '</div>'
      : '<p class="prj-sub">No session here matches.</p>';
    out.push(renderFoldRows(renderFoldRow({ key: 'prj-past-' + g.id, label: g.label, pill: g.rows.length === g.total ? g.total : g.rows.length + ' of ' + g.total, open: g.id !== 'older' || !!m.q, bodyHtml: body })));
  }
  out.push(drawerNote('Open a session to read its note, or to move it to the trash (you type its name; it can be put back).'));
  return out.join('');
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.12.0 — THE GRID (a1/a2, C-14): agent harness × computer
// ═══════════════════════════════════════════════════════════════════════════

/** One cell: a marker shape + ONE word, then a quiet "used …" or the neutral
 *  "in use now"; the ◆ cell carries "Fix it in Next session ›" (the fix
 *  lives once, in Next session's needs home — P7-3). */
function gridCell(c, rowId, colId) {
  const k = ['needs-you', 'ready', 'working', 'error', 'unknown', 'waiting'].includes(c.kind) ? c.kind : 'off';
  return '<div class="prj-grid-slot" role="cell" data-state="' + k + '" data-col="' + esc(colId) + '"' + (c.later ? ' data-later="1"' : '') + (c.live ? ' data-live="1"' : '') + (c.waiting ? ' data-waiting="1"' : '') + '>'
    + '<span class="prj-grid-main">' + markerShape(k, 14) + '<span class="prj-grid-word">' + esc(c.text) + '</span>'
    + (c.later ? infoTip({ id: 'prj-later-' + String(rowId).replace(/[^A-Za-z0-9_-]/g, '-'), key: 'projects.set-up-later' }) : '')
    + (c.fix ? linkButton({ label: CW.fixInNext.replace(/\s*›$/, ''), attrs: { 'data-prj-act': 'needs-home', 'data-tool': rowId } }) : '')
    + '</span>'
    + '<span class="prj-grid-quiet">' + (c.live ? inUseNowMark() : esc(c.quiet || '')) + '</span></div>';
}

/** g = model.js harnessGrid(). Columns: this computer first, then each
 *  other computer with "as of its last backup, ‹age›". Set up later rows
 *  come last, dimmed, never with a ◆ (C-3). */
export function harnessGridHtml(g) {
  if (!g || !Array.isArray(g.rows) || !g.rows.length) return '';
  const cols = g.computers || [];
  const head = '<div class="prj-grid-tr prj-grid-head" role="row"><span role="columnheader" class="prj-grid-rh"><span class="visually-hidden">Agent harness</span></span>'
    + cols.map((c) => '<span role="columnheader" class="prj-grid-col" data-col="' + esc(c.id) + '">' + icon('computer', { size: 14 })
      + '<strong class="prj-grid-col-name" title="' + esc(c.name) + '">' + esc(c.name) + '</strong>'
      + (c.sub ? '<span class="prj-grid-col-sub">· ' + esc(c.sub) + '</span>' : '') + '</span>').join('') + '</div>';
  const rows = g.rows.map((r) => '<div class="prj-grid-tr' + (r.later ? ' is-later' : '') + '" role="row" data-harness="' + esc(r.id) + '">'
    + '<span role="rowheader" class="prj-grid-rh"><span class="prj-grid-mono" aria-hidden="true">' + esc(r.mono) + '</span>'
    + '<button type="button" class="prj-grid-name" data-kit-row-open="harness:' + esc(r.id) + '">' + esc(r.name) + '</button></span>'
    + cols.map((c) => gridCell((r.cells && r.cells[c.id]) || { kind: 'off', text: '—' }, r.id, c.id)).join('') + '</div>').join('');
  // The legend names the states the grid draws — never an amber key on a
  // grid where nothing needs you (amber is needs-you only).
  const kinds = new Set(g.rows.flatMap((r) => cols.map((c) => (r.cells && r.cells[c.id] && r.cells[c.id].kind) || 'off')));
  const legend = '<div class="prj-grid-legend">'
    + (kinds.has('ready') ? '<span class="prj-grid-key" data-state="ready">' + markerShape('ready', 12) + 'ready</span>' : '')
    + (kinds.has('needs-you') ? '<span class="prj-grid-key" data-state="needs-you">' + markerShape('needs-you', 12) + 'needs you — only for a harness in use</span>' : '')
    + (kinds.has('waiting') ? '<span class="prj-grid-key" data-state="waiting">' + markerShape('waiting', 12) + 'a newer save waits on GitHub</span>' : '')
    + '<span class="prj-grid-key" data-state="off">' + markerShape('off', 12) + 'not in use, or no save</span>'
    + (cols.length > 1 ? '<span class="prj-grid-honesty">' + esc(g.honesty || CW.othersHonesty) + '</span>' : '')
    + '</div>';
  return '<section class="prj-card prj-grid" role="table" aria-label="Agent harness × computer" style="--prj-grid-cols:' + cols.length + '">' + head + rows + legend + '</section>';
}

// ═══════════════════════════════════════════════════════════════════════════
// AGENT HARNESSES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { pro, state: 'loading'|'error'|'ok', error, recheckError, machineWord,
 *       table: {columns, rows, computers}, files: [chips], filesNeed,
 *       skills: [rows] (Pro), notices, travel, checkedWords, checking,
 *       pickerHtml, customHtml, repoHtml }
 */
export function agentsPanel(m) {
  const out = [];
  const word = m.machineWord || 'computer';
  const tools = (m.checkedWords ? '<span class="prj-sub">' + esc(m.checkedWords) + '</span>' : '')
    + btn(m.checking ? 'Checking…' : CHECK_AGAIN, { 'data-setup-act': 'check' }, 'secondary', 'prj-check-again');
  // v4.12.0 (a1, C-14): the tab's ONE picture is the grid agent harness ×
  // computer; Simple is that grid and its link. Pro adds the steps table.
  const gridHtml = harnessGridHtml(m.grid);
  out.push(eyebrow('Which agent harness can pick this project up', { info: infoTip({ id: 'prj-harness-info', key: 'projects.harness' }), aside: gridHtml ? tools : '' }));
  out.push(flow(m.customHtml, 'customHtml'));
  if (m.recheckError) out.push(notice({ tone: 'info', title: 'The last check did not finish.', line: m.recheckError + ' What is shown is the reading before it.' }));
  const rows = m.table && Array.isArray(m.table.rows) ? m.table.rows : [];
  if (m.state === 'loading' && !rows.length && !gridHtml) {
    out.push(skeletonBlock(skeletonTable(5, 3), 'Checking this ' + word + '…'));
  } else if (m.state === 'error' && !rows.length && !gridHtml) {
    out.push(notice({ tone: 'error', title: 'Could not check this ' + word + '.', line: m.error || '' }));
  } else if (!rows.length && !gridHtml) {
    out.push(card('<div class="prj-empty"><p>No agent harness on this project yet. An agent harness is the app an AI agent runs in — Claude Code, Codex, Cursor, Antigravity.</p></div>', 'Agent harnesses'));
  } else {
    out.push(gridHtml);
    if (rows.length && (m.pro || !gridHtml)) {
      out.push(eyebrow('Agent harnesses × computers', { info: infoTip({ id: 'prj-steps-info2', key: 'context.setup' }), aside: tools.replace('id="prj-check-again"', 'id="prj-check-again-2"') }));
      out.push(stepsTable({ id: 'prj-steps', caption: 'Each agent harness on this ' + word + ', and the four things it needs',
        lead: { label: 'Agent harness' },
        // v4.12.1 (N-7): beside the grid, no Next session column — the grid says who resumes, per computer.
        end: gridHtml ? false : { label: 'Next session' }, columns: m.table.columns, rows }));
    }
  }
  // C-3: a harness not in use here reads "Set up later · ‹reason›" in its
  // cell (a1: each fact once); "I use it" is in its drawer (the name opens it).

  if (m.pro) out.push(flow(m.pickerHtml, 'pickerHtml'));
  // This project's instructions: the file chips, Copy the instructions (the
  // view's primary when a file needs you), › the instructions drawer.
  // a1: Simple is the grid and its link — the files are Pro's (their fix
  // is Next session's, once).
  // a1: in Simple, ONE quiet line under the grid — the files, and › to their
  // drawer (no button: the fix is Next session's, once). Pro keeps the full
  // line with Copy the instructions.
  if (!m.pro && gridHtml && Array.isArray(m.files) && m.files.length) {
    out.push(filesLine({ iconHtml: icon('markdown', { size: 16 }), files: m.files, openId: 'instructions', targetId: 'prj-agents-instructions', openLabel: 'Open this project’s instructions', action: '' }));
  }
  if ((m.pro || !gridHtml) && Array.isArray(m.files) && m.files.length) {
    out.push(eyebrow('This project’s instructions', { info: infoTip({ id: 'prj-instr-info', key: 'context.setup' }), aside: '<span class="prj-sub">carried by the project’s git</span>' }));
    out.push(filesLine({ iconHtml: icon('markdown', { size: 16 }), files: m.files, openId: 'instructions', targetId: 'prj-agents-instructions', openLabel: 'Open this project’s instructions',
      action: button({ kind: m.filesNeed ? 'primary' : 'secondary', size: 'sm', label: COPY_INSTRUCTIONS, icon: 'copy', id: 'prj-copy-instructions', attrs: { 'data-setup-act': 'copy-block' } }) }));
  }
  // Another computer is a COLUMN of the grid (a1), in both modes. Without
  // the grid (a model from before v4.12.0) it is a row in Simple, as it was.
  const comps = m.table && Array.isArray(m.table.computers) ? m.table.computers : [];
  if (comps.length && !m.pro && !gridHtml) {
    out.push(eyebrow('Other computers', { info: infoTip({ id: 'prj-computers-info', key: 'context.setup' }) }));
    out.push(card('<div class="prj-list">' + comps.map((c, i) => row({ id: 'comp:' + (c.index === undefined ? i : c.index), icon: 'computer', title: c.name, meta: c.line,
      status: marker('unknown', { word: UNSEEN_WORD }), opens: true })).join('') + '</div>', 'Other computers'));
  }
  if (m.pro && Array.isArray(m.skills) && m.skills.length) {
    out.push(eyebrow('Skills on this ' + word, { count: m.skills.length, info: infoTip({ id: 'prj-skills-info', key: 'projects.harness' }), aside: '<span class="prj-sub">one folder can serve several agent harnesses</span>' }));
    out.push(card('<div class="prj-list">' + m.skills.map((s) => row({ id: 'skills:' + s.id, icon: 'markdown', title: s.folder, meta: s.meta,
      status: marker(s.kind, s.word ? { word: s.word } : undefined), opens: true })).join('') + '</div>', 'Skills on this ' + word));
  }
  out.push(notices(m.notices));
  // v4.12.0 (screen note C3): no Backup fact on Projects — files waiting for
  // a backup are said once, on Backup (and as Backup's need on Home, C-10).
  out.push(flow(m.repoHtml, 'repoHtml'));
  return '<div class="prj-stack" data-prj-section="agents">' + out.join('') + '</div>';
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
  if (m.ready) out.push(drawerChecks(m.checks || []));
  else if (Array.isArray(m.rail) && m.rail.length) out.push(stepsRail({ label: 'What is left', steps: m.rail }));
  for (const g of m.groups || []) {
    out.push(drawerGroup({ ...g, rows: (g.rows || []).map((r) => (r.diff
      ? { ...r, extraHtml: (r.extraHtml || '') + diffFold(r.diffLabel || 'What changed', r.diff, !!m.pro, r.diffKey, r.diffOld === true, m.domain) } : r)) }));
  }
  if (m.openIn) out.push('<div class="prj-drawer-links">' + linkButton({ label: 'Open this project in ' + m.openIn.label, attrs: { 'data-setup-act': 'open-in-agent', 'data-tool': m.openIn.tool } }) + '</div>');
  out.push(drawerSection({ label: 'On your other computers', body: (m.others && m.others.length
    ? '<ul class="prj-drawer-list">' + m.others.map((o) => '<li><strong>' + esc(o.name) + '</strong> — ' + esc(o.line) + '</li>').join('') + '</ul>'
    : '<p class="prj-sub">' + esc('No save from another computer yet. On each one it needs the same three things and one save.') + '</p>')
    + drawerNote('Set-up on another computer can’t be seen from here; a save from there is what proves it was connected and knew this project.') }));
  if (m.facts && m.facts.length) out.push(drawerSection({ label: 'Facts', body: drawerFacts(m.facts) }));
  return out.join('');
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
 * THE INSTRUCTIONS DRAWER'S BODY (P7-8 / P7-14, mockup e2): one group per
 * file ("READ BY CODEX · THE PROJECT'S GIT"), its word, the difference
 * folded; then, when a file is old, the to-do rail — Copy the instructions →
 * Replace the old Curator part (keep your own lines) → Save the change to
 * the project — with Copy the instructions (the drawer's primary) and Copy a
 * message for your agent harness (it does steps 2 and 3). Never a write (D6).
 *   m = { pro, files: [{name, kind, word, readers, diff, edited, git}], old:
 *         {name}|null, folder: {display}|null }
 */
export function instructionsDrawerBody(m) {
  const out = [];
  // Gate #15: the update's rail and its ONE primary come FIRST, above the
  // per-file evidence (the drawer's footer is pinned — shared/drawer.css).
  if (m.old) {
    out.push(drawerSection({ label: 'Update ' + m.old.name + ' · 3 steps', id: 'prj-update-steps', body:
      stepsRail({ label: 'Update ' + m.old.name, steps: [
        { label: COPY_INSTRUCTIONS, state: 'now' },
        { label: 'Replace the old Curator part', state: 'todo', sub: 'keep your own lines' },
        { label: 'Save the change to the project', state: 'todo' },
      ] })
      + '<div class="prj-actions">' + button({ kind: 'primary', size: 'sm', label: COPY_INSTRUCTIONS, icon: 'copy', id: 'prj-dr-copy-instructions', attrs: { 'data-setup-act': 'copy-block' } }) + '</div>'
      + drawerNote('or let your agent harness do steps 2 and 3:')
      + '<div class="prj-actions">' + button({ kind: 'secondary', size: 'sm', label: COPY_MESSAGE, icon: 'copy', id: 'prj-dr-copy-message', attrs: { 'data-prj-act': 'copy-update-message', 'data-file': m.old.name } }) + '</div>' }));
  }
  for (const f of m.files || []) {
    const fold = f.diff ? diffFold(f.kind === 'ready' ? 'Your edits' : 'What changed', f.kind === 'ready' ? { ...f.diff, missing: [] } : f.diff, !!m.pro, 'prj-diff-' + f.name, f.kind !== 'ready', m.domain) : '';
    out.push(drawerGroup({ label: 'Read by ' + (f.readers || []).join(', '), route: 'the project’s git', rows: [{
      kind: f.kind, title: f.name + ' · ' + (f.kind === 'ready' ? f.word : f.word === 'old' ? 'old instructions' : f.word),
      sub: [f.kind === 'ready' && f.edited ? 'The Curator’s part is current; your own lines are kept' : f.kind === 'needs-you' && f.word === 'old' ? 'The Curator’s part is older — replacing it keeps your lines outside it' : '', f.git].filter(Boolean).join(' · '),
      extraHtml: fold,
    }] }));
  }
  if (m.folder) {
    // Gate #3: Simple names the folder by its last name; Pro keeps the full path.
    const last = String(m.folder.display || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || m.folder.display;
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: 'ready', title: m.pro ? m.folder.display : last, sub: 'Where The Curator reads the instruction files',
      action: { label: 'Change folder', attrs: { 'data-setup-act': 'change-repo' } } }] }));
  } else {
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: 'needs-you', title: 'Not set on this computer', sub: 'Set it, so The Curator can check the instruction files',
      action: { label: 'Set the folder…', attrs: { 'data-setup-act': 'choose-repo' } } }] }));
  }
  if (!m.old) {
    out.push('<div class="prj-actions">' + button({ kind: 'secondary', size: 'sm', label: COPY_INSTRUCTIONS, icon: 'copy', attrs: { 'data-setup-act': 'copy-block' } }) + '</div>');
  }
  return out.join('');
}

// ═══════════════════════════════════════════════════════════════════════════
// WHAT THEY READ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * THE BAR (P7-9, mockups f, g): what every agent harness reads at the start
 * of a session, in named parts. HONEST LABEL (checked against the store,
 * src/brain/working-state.js): the reading budget caps ONLY the documents'
 * text (`readFirst`); the guide, the brief, the latest note and the recent
 * saves are read whatever it is. So the bar's scale is the start itself,
 * and the budget is said on its own row as what it caps.
 *   m = { pro, total, unit ('words'|'tokens'), parts: [{label, sub, value, tone}],
 *         sub (Simple: the documents against their budget),
 *         window: {chips, chosen, share, left, total, parts}|null (Pro) }
 */
export function readBar(m) {
  const big = '<p class="prj-bar-head"><span class="prj-bar-big">' + esc(m.totalWords) + '</span>'
    + (m.subWords ? '<span class="prj-sub"> · ' + esc(m.subWords) + '</span>' : '') + '</p>';
  // v4.11.1 (gate #11): the bar is labelled, on screen, as what makes up the
  // headline's figure — a whole of its own, never a share of the budget.
  const cap = m.caption || ('What makes up the ' + m.totalWords);
  const bar = m.parts && m.parts.length
    ? '<p class="prj-bar-cap">' + esc(cap) + '</p>'
      + stackBar({ label: cap, parts: m.parts, unit: m.unit || 'words', width: 1000, height: 14, fluid: true, legend: true })
    : '';
  let win = '';
  if (m.window) {
    const w = m.window;
    win = '<div class="prj-bar-window"><div class="prj-window-head"><span class="prj-eyebrow">Against the window</span>' + infoTip({ id: 'prj-window-info', key: 'projects.budget' })
      + '<span class="prj-window-chips" role="group" aria-label="Compare against a window">' + (w.chips || []).map((c) => filterChip({ id: 'win-' + c.id, label: c.label, on: c.on })).join('') + '</span>'
      + '<span class="prj-window-fig"><strong>' + esc(w.share) + '</strong> at start · <strong>' + esc(w.left) + '</strong> left for the work</span></div>'
      + stackBar({ label: 'Against a ' + w.name + ' window', parts: w.parts, total: w.total, unit: 'tokens', width: 1000, height: 12, fluid: true, legend: true,
        scale: { start: '0', end: w.name } })
      + '<p class="prj-sub">' + esc(w.note || '') + '</p></div>';
  }
  return '<section class="prj-card prj-bar-card" aria-label="What they read at the start">' + big + bar + win + '</section>';
}

/**
 * m = { pro, readonly, open, bar (readBar model)|null, barWait, brief: {meta},
 *       documents: {meta}, knowledge: {meta}, budget: {meta}, figureError,
 *       notices, sessionNoticesHtml, briefEditorHtml, documentsHtml,
 *       knowledgeHtml, plannerHtml, docTable }
 */
export function kitPanel(m) {
  const out = [];
  out.push(notices(m.notices));
  out.push(flow(m.sessionNoticesHtml, 'sessionNoticesHtml'));
  out.push(eyebrow('What they read at the start of every session', { info: infoTip({ id: 'prj-kitrows-info', key: 'context.session-start' }) }));
  if (m.bar) out.push(readBar(m.bar));
  else if (m.figureError) out.push(notice({ tone: 'info', title: 'What an agent harness reads could not be measured.', line: m.figureError }));
  else out.push(skeletonBlock('<div class="prj-card prj-bar-card">' + skeletonRows(1) + '</div>', m.barWait || 'Measuring what an agent reads…'));
  out.push(eyebrow('What goes into it'));
  out.push(card('<div class="prj-list">'
    + row({ id: 'kit:brief', icon: 'page', title: 'Brief', meta: m.brief && m.brief.meta, opens: true, targetId: 'prj-kit-brief', wrap: true,
      action: m.readonly ? undefined : { label: 'Edit', attrs: { 'data-prj-act': 'brief-edit' } } })
    + row({ id: 'kit:documents', icon: 'markdown', title: 'Documents', meta: m.documents && m.documents.meta, opens: true, targetId: 'prj-kit-documents', wrap: true,
      action: m.readonly ? undefined : { label: 'Add…', attrs: { 'data-prj-act': 'documents-add' } } })
    + row({ id: 'kit:knowledge', icon: 'domain', title: 'Knowledge', meta: m.knowledge && m.knowledge.meta, opens: true, targetId: 'prj-kit-knowledge', wrap: true,
      action: m.readonly ? undefined : { label: 'Add a domain', attrs: { 'data-prj-act': 'knowledge-add' } } })
    + row({ id: 'kit:budget', icon: 'clock', title: 'Reading budget', meta: m.budget && m.budget.meta, opens: true, targetId: 'prj-kit-budget', wrap: true })
    + '</div>', 'What goes into it'));
  // The Documents row opens the list in BOTH modes (each document's
  // read-first picker, open, edit, delete).
  if (m.docTable && m.open === 'documents') {
    out.push(eyebrow('Documents — what each one is at the start', { info: infoTip({ id: 'prj-readfirst-info', key: 'context.documents' }) }));
    out.push(m.docTable);
  }
  if (m.open === 'brief') out.push(flow(m.briefEditorHtml, 'briefEditorHtml'));
  if (m.open === 'documents') out.push(flow(m.documentsHtml, 'documentsHtml'));
  if (m.open === 'knowledge') {
    out.push(eyebrow('Knowledge an agent harness may search', { info: infoTip({ id: 'prj-knowledge-info', key: 'context.knowledge' }) }));
    out.push(flow(m.knowledgeHtml, 'knowledgeHtml'));
  }
  return '<div class="prj-stack" data-prj-section="kit">' + out.join('') + '</div>';
}

/** The documents table: Document · Source · At start · Tokens · Updated. */
export function documentsTable(docs) {
  return table({
    id: 'prj-docs',
    caption: 'Documents',
    opens: true,
    columns: [
      { id: 'doc', label: 'Document', sort: true },
      { id: 'source', label: 'Source', sort: true },
      { id: 'start', label: 'At start' },
      { id: 'tokens', label: 'Tokens', numeric: true, sort: true },
      { id: 'updated', label: 'Updated', sort: true },
    ].concat((docs || []).some((d) => isStr(d.actionsHtml)) ? [{ id: 'act', label: 'Actions' }] : []),
    rows: (docs || []).map((d) => ({ id: 'doc:' + d.slug, targetId: d.targetId, cells: {
      doc: d.title, source: d.source, start: { html: d.startHtml || esc(d.startWord), sort: d.startWord },
      tokens: { text: d.tokens, sort: d.tokenCount }, updated: { text: d.updated, sort: d.updatedSort },
      act: isStr(d.actionsHtml) ? { html: d.actionsHtml } : '',
    } })),
  });
}

/** The Reading budget drawer's body: what it caps, the pickers, the meter and
 *  the per-layer table (P7-9: the table lives here, both modes). */
export function budgetPanel(m) {
  const out = [];
  if (m.caps) out.push(drawerNote(m.caps));
  out.push(notices(m.notices));
  out.push(flow(m.budgetPickersHtml, 'budgetPickersHtml'));
  out.push(flow(m.meterHtml, 'meterHtml'));
  if (Array.isArray(m.layers) && m.layers.length) {
    out.push(table({ id: 'prj-layers', caption: 'What an agent harness receives at the start', columns: [
      { id: 'layer', label: 'Layer' }, { id: 'tokens', label: 'Tokens', numeric: true },
      { id: 'size', label: 'Size', numeric: true }, { id: 'share', label: 'Of the window', numeric: true }],
    rows: m.layers.map((l, i) => ({ id: 'l' + i, cells: { layer: l.layer, tokens: { text: l.tokens, sort: l.tokenCount },
      size: { text: l.size, sort: l.bytes }, share: l.share } })) }));
  }
  out.push('<div class="prj-actions">' + btn('What an agent harness receives, in full', { 'data-prj-act': 'receives-full' }) + '</div>');
  out.push(flow(m.plannerHtml, 'plannerHtml'));
  out.push(flow(m.reachHtml, 'reachHtml'));
  return '<div class="prj-stack">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// EVERY NOTE (Pro, inside the History drawer)
// ═══════════════════════════════════════════════════════════════════════════

/** m = { rows, q, harnesses, harnessPickerHtml, summary, savesLine, sortBy, canDelete, deleteHtml } */
export function historyPanel(m) {
  const out = [];
  out.push('<div class="prj-toolbar">'
    + '<input type="search" class="prj-search" id="prj-history-q" data-prj-filter="history" placeholder="Search notes…" aria-label="Search notes" value="' + esc(m.q || '') + '">'
    + (m.harnessPickerHtml || '')
    + '</div>');
  if (m.summary || m.savesLine) {
    out.push(table({ id: 'prj-history-figures', caption: 'Agent harness connections', columns: [{ id: 'k', label: 'Reading' }, { id: 'v', label: 'Value' }],
      rows: [m.summary ? { id: 's', cells: { k: m.summaryLabel || 'Connections', v: m.summary } } : null,
        m.savesLine ? { id: 'b', cells: { k: 'Saves by agent harness', v: m.savesLine } } : null].filter(Boolean) }));
  }
  out.push(table({
    id: 'prj-history',
    caption: 'Every note: the latest of each work-stream, per computer',
    opens: true,
    sortBy: m.sortBy || { id: 'when', dir: 'desc' },
    columns: [
      { id: 'when', label: 'When', sort: true },
      { id: 'scope', label: 'Work-stream', sort: true },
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
  if (!(m.rows || []).length) out.push('<p class="prj-sub">No note matches.</p>');
  out.push(flow(m.deleteHtml, 'deleteHtml'));
  return '<div class="prj-stack">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE CONNECT FLOW — the "Connect an agent harness" drawer's body
// ═══════════════════════════════════════════════════════════════════════════

const KIND_TEXT = { ready: 'Resumes', 'needs-you': 'Needs you', off: 'Not connected', working: 'Checking…', unknown: 'Unknown', error: 'Failed' };

/**
 * m = { step: 'pick'|'computer'|'project', harnesses: [{id, label, meta, kind}],
 *       pickHtml (TRUSTED: shared/harness-pick.js's question, search and list
 *       — v4.11), chosen: {id, label}|null, chosenHeadHtml (TRUSTED: where it
 *       runs and "one setup covers …" — v4.11), computerHtml (trusted),
 *       projectHtml (trusted), noteHtml (TRUSTED: what this setup does not
 *       cover — v4.11), outcome, computerDone, blockDone, complete, otherHtml }
 *
 * v4.11 (harness setup, owner D2; mockups m1, m2): the rail is the four
 * things — Which do you use? · Set it up here · Knows this project · First
 * save — and the picked harness's name rides under the first step.
 */
export function connectFlowHtml(m) {
  const steps = [
    { key: 'pick', title: 'Which do you use?' },
    { key: 'computer', title: 'Set it up here' },
    { key: 'project', title: 'Knows this project' },
    { key: 'save', title: 'First save' },
  ];
  const at = m.step === 'pick' ? 0 : m.complete ? steps.length : m.computerDone ? (m.blockDone ? 3 : 2) : 1;
  // V-1 (a): one horizontal rail. Before a pick it is a PREVIEW (numbers
  // only, nothing marked); after it, a to-do rail with the step now ringed.
  const head = m.step === 'pick'
    ? stepsRail({ label: 'Connect an agent harness', kind: 'preview', steps: steps.map((s) => ({ label: s.title, state: 'todo' })) })
    : stepsRail({ label: 'Connect an agent harness',
      steps: steps.map((s, i) => ({ label: s.title, state: i < at ? 'done' : i === at ? 'now' : 'todo',
        sub: i === 0 && at > 0 && m.chosen && isStr(m.chosen.label) ? m.chosen.label : undefined })) });
  // v4.11.1 (B, picture c2): after a pick, step 1 is ✓ with the name, and
  // "Change" goes back to the list — the one way back (was a footer button).
  const change = m.step === 'pick' ? '' : changeLineHtml('project');
  let body = '';
  if (m.step === 'pick') {
    // ONE layout with the chat door (B): rail → the question, search and
    // list → one quiet line to the other door. No promise paragraph.
    body = isStr(m.pickHtml)
      ? m.pickHtml
      : '<h3 class="prj-h" id="prj-connect-h" tabindex="-1">Which agent harness do you use?</h3>'
      + '<p class="prj-sub">' + esc(CONNECT_PROMISE) + '</p>'
      + '<div class="prj-list prj-card">' + (m.harnesses || []).map((h) => row({
        id: 'connect:' + h.id, icon: 'harness', title: h.label, meta: h.meta, status: h.kind ? marker(h.kind in KIND_TEXT ? h.kind : 'unknown') : '', opens: true,
      })).join('') + '</div>';
    body += (m.otherHtml ? flow(m.otherHtml, 'pickerHtml') : '');
  } else {
    const name = (m.chosen && m.chosen.label) || 'Your agent harness';
    body = '<h3 class="prj-h" id="prj-connect-h" tabindex="-1">' + esc(name) + '</h3>'
      + (isStr(m.chosenHeadHtml) ? m.chosenHeadHtml : '')
      + (m.outcome ? notice(m.outcome) : '')
      + (m.complete ? notice({ tone: 'info', title: name + ' is set up for this project.', line: 'Open it and say “save where we are” — the note appears on the Next session tab.' }) : '')
      + (m.computerHtml ? drawerSection({ label: 'On this computer', body: m.computerHtml }) : '')
      + (m.projectHtml ? drawerSection({ label: 'For this project', body: m.projectHtml }) : '')
      + (isStr(m.noteHtml) ? m.noteHtml : '')
      + '<div class="prj-actions">' + button({ kind: 'primary', size: 'sm', label: 'Done', attrs: { 'data-prj-connect': 'done' } }) + '</div>';
  }
  return '<div class="prj-connect">' + head + change + body + '</div>';
}

/** Is the view's one primary somewhere in this markup? (P7-10's guard, for the view.) */
export function viewPrimaryCount(html) { return primaryCount(html); }
