// views/projects/page.js — the Projects page's MARKUP: "Your agents' brain",
// rebuilt on kit v2 (phase 6, release 6.1; owner-approved round 2, mockups
// v2/02-projects-now and v2/03-projects-harnesses; P6-D0 "agent harness"
// everywhere, Simple and Pro).
//
// DOM-FREE: every function returns a string from a plain model (model.js
// decides the words; views/memory.js gathers the state), so
// scripts/test-projects-page.js renders the whole page in plain Node, in both
// modes, and compares them.
//
// ── THE FIVE BANDS (shared/bands.js pageBands) ──────────────────────────────
//   1 header   brain kicker "Your agents' brain / Projects", the project's
//              name + ⓘ, ONE sentence (which agent harnesses resume from the
//              newest note, who needs a step), "Connect an agent harness" and "···".
//   2 glance   ONE visual per tab: Now → the RELAY + "Who resumes from it";
//              Agent harnesses → the READINESS GRID; Starting kit → the STACK
//              BAR of what every agent harness gets at the start. Before the
//              first save: the STEPS RAIL. Pro adds ≤ 3 figures.
//   3 needs    one row per problem, reason first, exactly ONE fix — the first
//              fix is the page's one primary (the header action steps down).
//   4 content  tabs Now · Agent harnesses · Starting kit → sections (eyebrow +
//              ⓘ) → one card of rows (icon · title + why · marker · one
//              button · › the drawer).
//   5 record   this work-stream's journal, folded, last; then the quiet line
//              (the plain-markdown path; in Simple "More in Pro").
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// Kit v2 parts only (bands, viz, status marker, labels, button, row with its
// icon tile, tabs, table, the fold) plus kit v1's notice for a warning that
// has no fix (never amber: amber is needs-you only). Its own classes
// (`prj-*`, views/projects/projects.css) are LAYOUT ONLY.
//
// ── TRUSTED INPUTS ──────────────────────────────────────────────────────────
// The handoff body (shared/markdown.js, escape-first), the "···" listbox and
// the pickers (shared/listbox.js), and the EMBEDDED FLOWS named below —
// today's code (the brief editor, the documents list with its add doors, the
// knowledge picker, the reading-plan helper, the meter, the repository
// field…), reused so every task still finishes in Simple, wrapped in
// `prj-flow`.
//
// ── NEVER-HIDE (owner decision D1) ──────────────────────────────────────────
// Simple and Pro draw the SAME bands, rows, notices and needs-you items from
// the SAME models; Pro adds figures, the Rows/Table switch and more facts in
// a drawer. A warning, cost, refusal or outcome is never Pro-only
// (scripts/test-projects-page.js renders both modes and compares).

import { tabs, tabPanelAttrs, segmented } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { fmtAge, fmtCount, fmtSize } from '../../shared/format.js';
import { CHECK_AGAIN, SYNC_NOW } from '../../shared/verbs.js';
import { wsDeleteLabel } from '../ws-delete.js';
import { checklist } from '../../shared/checklist.js';
import { HOOKS_INFO } from '../setup-step.js';
import { pageBands, glanceBand, needsBand, recordBand, quietLine, primaryCount, vizCount, figureCount, GLANCE_MAX_FIGURES } from '../../shared/bands.js';
import { relay, readinessGrid, stackBar, stepsRail } from '../../shared/viz.js';
import { marker } from '../../shared/status.js';
import { count } from '../../shared/labels.js';
import { button, linkButton, infoTip } from '../../shared/button.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';
import { drawerSection, drawerFacts } from '../../shared/drawer.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const isStr = (v) => typeof v === 'string' && v.length > 0;

/** The tab strip's id prefix, and the tabs in order (P6-V12, round-1 D10:
 *  History and Computers fold into Now's Record band and the grid; Budget is
 *  a drawer from Starting kit). The ids are the v4.x ids, so a remembered
 *  tab still lands; a remembered retired tab falls back to Now. */
export const TABS_ID = 'prj';
export const TAB_ITEMS = Object.freeze([
  { id: 'now', label: 'Now' },
  { id: 'agents', label: 'Agent harnesses' },
  { id: 'kit', label: 'Starting kit' },
]);
export const SIMPLE_TABS = Object.freeze(TAB_ITEMS.map((t) => t.id));
export const PRO_ONLY_TABS = Object.freeze([]);
/** The v4.x tabs retired in 6.1, and where their content went. */
export const RETIRED_TABS = Object.freeze({ history: 'now', budget: 'kit', computers: 'agents' });

/** The embedded flows (today's code, reused), by the model key that carries each. */
export const EMBEDDED_FLOWS = Object.freeze([
  'briefEditorHtml', 'documentsHtml', 'knowledgeHtml', 'plannerHtml', 'meterHtml',
  'sessionNoticesHtml', 'repoHtml', 'customHtml', 'pickerHtml', 'deleteHtml', 'budgetPickersHtml', 'kitBudgetPickerHtml',
  'receivesHtml', 'reachHtml', 'copyOutcomeHtml', 'mirrorsHtml',
]);

/** The one header action (P6-D0 wording). Secondary while anything needs you
 *  (the needs-you fix wins the primary, P6-V8). */
export const CONNECT_LABEL = 'Connect an agent harness';

/** What the connect flow does, said where it starts. */
export const CONNECT_PROMISE = 'The Curator sets it up for you where it can; otherwise it shows exactly what to paste.';

/** The quiet line's door to Pro, in Simple. */
export const MORE_IN_PRO_LINE = 'More in Pro: figures beside each picture, every check in one table, every note of every work-stream.';

const flow = (html, key) => (isStr(html) ? '<div class="prj-flow" data-prj-flow="' + esc(key) + '">' + html + '</div>' : '');
const notices = (list) => (Array.isArray(list) ? list : []).map((n) => notice(n)).join('');
const card = (inner, label, id) => '<section class="prj-card"' + (id ? ' id="' + esc(id) + '"' : '') + (label ? ' aria-label="' + esc(label) + '"' : '') + '>' + inner + '</section>';
const btn = (label, attrs, kind, id) => button({ kind: kind || 'secondary', size: 'sm', label, attrs, id });
/** A section's eyebrow: small caps name, an optional count, ⓘ, and an aside. */
const eyebrow = (label, o = {}) => '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow"' + (o.id ? ' id="' + esc(o.id) + '" tabindex="-1"' : '') + '>'
  + esc(label) + (Number.isInteger(o.count) ? ' ' + count(o.count) : '') + '</h2>' + (o.info || '')
  + (o.aside ? '<span class="prj-eyebrow-aside">' + o.aside + '</span>' : '') + '</div>';

// ═══════════════════════════════════════════════════════════════════════════
// THE PAGE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The whole main column for one project.
 *   m = { pro, tab, title, sentence, menuHtml, glanceHtml, needs: [items],
 *         panelHtml, record: {label, meta, count, bodyHtml, open}|null,
 *         quietPath, counts: {harnesses, harnessNeeds} }
 * A needs item: { id, reason, detail?, icon?, fix: {label, attrs} }.
 */
export function renderProjectsPage(m) {
  const pro = !!m.pro;
  const c = m.counts || {};
  // m2 (audit 2026-12-01): ONE BAND THAT CANNOT BE DRAWN NEVER TAKES THE
  // PAGE. A band that breaks its part's contract is drawn as a neutral line
  // in its place (its facts are still said: a needs-you item's reason and
  // detail as a notice, never dropped); the rest of the page stands.
  const broken = [];
  let needs = Array.isArray(m.needs) ? m.needs : [];
  let needsBandHtml = '';
  try { needsBandHtml = needsHtml(needs); } catch (e) {
    broken.push(notice({ tone: 'error', title: 'Could not draw the Needs you list.', line: needs.map((n) => [n && n.reason, n && n.detail].filter(isStr).join(' ')).filter(isStr).join(' · ') }));
    needs = [];
  }
  let glanceHtml = String(m.glanceHtml || '');
  if (glanceHtml && (vizCount(glanceHtml) !== 1 || figureCount(glanceHtml) > GLANCE_MAX_FIGURES)) glanceHtml = '';
  if (m.glanceError || (!glanceHtml && m.glanceHtml)) {
    broken.push(notice({ tone: 'info', title: 'Could not draw this tab’s picture.', line: 'The rows below say the same facts.' }));
  }
  const items = TAB_ITEMS.map((t) => (t.id !== 'agents' ? t : {
    ...t,
    count: Number.isInteger(c.harnesses) && c.harnesses > 0 ? c.harnesses : undefined,
    countHtml: Number.isInteger(c.harnessNeeds) && c.harnessNeeds > 0 ? count(c.harnessNeeds, { need: true }) : undefined,
  }));
  const strip = tabs({ id: TABS_ID, label: 'Project', items, active: m.tab, pro });
  // While anything needs you, an embedded flow's primary steps down; with
  // nothing needing you, the FIRST open flow's primary is the page's one and
  // the header's Connect steps down (one primary per view).
  const panel0 = String(m.panelHtml || '');
  const rec0 = m.record ? String(m.record.bodyHtml || '') : '';
  const flowPrimary = primaryCount(panel0) + primaryCount(rec0) > 0;
  const panelHtml = broken.join('') + (needs.length ? stepDownPrimaries(panel0) : stepDownPrimaries(panel0, 1));
  const recordHtml = needs.length || primaryCount(panel0) > 0 ? stepDownPrimaries(rec0) : stepDownPrimaries(rec0, 1);
  const proHint = pro ? '' : '<span>' + esc(MORE_IN_PRO_LINE) + '</span> '
    + linkButton({ label: 'Turn on Pro', attrs: { 'data-prj-act': 'pro-on' } });
  return '<div class="prj-page" data-prj-mode="' + (pro ? 'pro' : 'simple') + '">' + pageBands({
    brain: 'agents',
    place: 'Projects',
    title: String(m.title || 'Project'),
    info: infoTip({ id: 'prj-page-info', key: 'context.page' }),
    sentence: m.sentence || '',
    actions: button({ kind: needs.length || flowPrimary ? 'secondary' : 'primary', label: CONNECT_LABEL, icon: 'plus', id: 'prj-connect', attrs: { 'data-prj-act': 'connect' } }),
    more: m.menuHtml || '',
    glance: glanceHtml,
    needs: needsBandHtml,
    tabs: strip,
    content: '<div class="prj-panel"' + tabPanelAttrs(TABS_ID, m.tab) + ' data-prj-panel="' + esc(m.tab) + '">' + panelHtml + '</div>',
    record: m.record ? recordBand({ key: 'prj-record', label: m.record.label, meta: m.record.meta, count: m.record.count,
      bodyHtml: recordHtml, userOpened: m.record.open === true }) : '',
    quiet: m.quietPath ? quietLine({ path: m.quietPath, kind: 'markdown', proHint }) : '',
  }) + '</div>';
}

/**
 * THE NEEDS-YOU FIX WINS THE PRIMARY (kit v2, P6-V8) — also over an EMBEDDED
 * FLOW. Today's editors reused on the page (the brief editor's Save, the
 * documents' add doors, a confirm…) carry their own `btn-primary`; while a
 * needs-you item is on the page, each steps down to secondary, so the band's
 * first fix stays the page's ONE primary (shared/bands.js pageBands refuses
 * the page otherwise — found by e2e-projects: Edit on the Brief row threw and
 * the editor never opened while anything needed you). Only the face changes;
 * ids, data attributes and handlers are untouched. With NOTHING needing you,
 * an open flow's primary (Save brief) is the page's one primary and the
 * header's Connect steps down — the same crash otherwise (two primaries).
 * `keep` leaves the first N primaries as they are.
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

/** The needs-you band: the FIRST fix is the page's one primary. Each fix
 *  carries a STABLE id (F5): a drawer it opens hands focus back to it, on
 *  whichever tab it was pressed. */
export function needsFixId(item, i) {
  const k = String((item && item.id) || i).replace(/[^A-Za-z0-9_-]+/g, '-');
  return 'prj-need-' + k;
}
export function needsHtml(items) {
  const list = Array.isArray(items) ? items : [];
  return needsBand({ items: list.map((it, i) => ({
    reason: it.reason,
    detail: it.detail,
    icon: it.icon || 'choice',
    fix: button({ kind: i === 0 ? 'primary' : 'secondary', size: 'sm', label: it.fix.label, attrs: it.fix.attrs, id: needsFixId(it, i) }),
  })) });
}

/** A panel that has not got its data yet. */
export function loadingPanel(words) {
  return '<p class="prj-wait" aria-busy="true">' + esc(words || 'Reading…') + '</p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE GLANCE — one visual per tab
// ═══════════════════════════════════════════════════════════════════════════

/** The relay's drawn width for a viewport (F2): the full width on a desktop,
 *  a narrower one on a phone; wider than its cell, it opens at its newest end. */
export function relayWidthFor(viewport) {
  return Number.isFinite(viewport) && viewport <= 700 ? 480 : 660;
}
/** Now's glance: the relay + who resumes from it (P6-V11). `whoEmpty` says
 *  why the list is empty (m9: never "Checking…" after the check failed). */
export function relayGlance(m) {
  const r = m.relay;
  const word = m.machineWord || 'computer';
  // m10: a relay read only in part says so where it can be SEEN, not only in
  // the hidden text alternative.
  const floor = r.partial === true ? '<p class="prj-sub prj-relay-floor">At least: only the newest saves were read — there may be more.</p>' : '';
  return glanceBand({
    eyebrow: { label: r.label, info: infoTip({ id: 'prj-relay-info', key: 'context.overview' }) },
    visual: relay({ label: 'Handoffs across computers', width: Number.isFinite(m.width) ? m.width : 660, lanes: r.lanes, saves: r.saves, now: r.now, from: r.from, ticks: r.ticks, next: r.next, partial: r.partial }) + floor,
    aside: { label: 'Who resumes from it · this ' + word, items: m.who || [], empty: isStr(m.whoEmpty) ? m.whoEmpty : 'Checking this ' + word + '…' },
    figures: m.pro ? (m.figures || []) : [],
  });
}

/** Before the first save: the steps rail (the connect checklist as a picture). */
export function stepsGlance(m) {
  return glanceBand({
    eyebrow: { label: 'Three steps, then your agent harness remembers' },
    // The project already exists (the checklist's ✓ "pre" item): the rail
    // draws the three steps that remain, as the eyebrow says.
    visual: stepsRail({ label: 'Connect an agent harness', steps: (m.steps || []).filter((s) => !s.pre).map((s) => ({ label: s.title, state: s.done ? 'done' : 'todo' })) }),
    aside: m.who && m.who.length ? { label: 'Who resumes from it · this ' + (m.machineWord || 'computer'), items: m.who } : undefined,
    figures: m.pro ? (m.figures || []) : [],
  });
}

/** Agent harnesses' glance: the readiness grid (P6-V12). */
export function gridGlance(m) {
  return glanceBand({
    eyebrow: { label: m.grid.label, info: infoTip({ id: 'prj-grid-info', key: 'context.setup' }) },
    visual: readinessGrid({ label: m.grid.label, computers: m.grid.computers, harnesses: m.grid.harnesses, cells: m.grid.cells }),
    figures: m.pro ? (m.figures || []) : [],
  });
}

/** Starting kit's glance: what every agent harness gets at the start, against the window. */
export function kitGlance(m) {
  return glanceBand({
    eyebrow: { label: 'What every agent harness gets at the start', info: infoTip({ id: 'prj-kit-info', key: 'projects.budget' }) },
    visual: stackBar({ label: m.stack.label, parts: m.stack.parts, total: m.stack.total, unit: 'tokens', showText: true }),
    figures: m.pro ? (m.figures || []) : [],
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// NOW
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { notices, error, hasSave, steps: [connect checklist], note: {title,
 *       by, leadHtml, mainHtml, sideHtml, more: [{heading, html}], size,
 *       deleteScope, targetId, waitHtml}, others: [{scope, machine, title, meta,
 *       targetId}], deleteHtml, moreOpen }
 */
export function nowPanel(m) {
  const out = [];
  if (m.error) out.push(notice({ tone: 'error', title: 'Could not read this project’s notes.', line: m.error }));
  out.push(notices(m.notices));
  if (!m.hasSave) {
    out.push(eyebrow('Three steps, then your agent harness remembers', { id: 'prj-check-h' }));
    out.push(card('<div class="prj-list">' + (m.steps || []).map((s) => row({
      id: 'step:' + s.key,
      icon: s.key === 'tell' ? 'markdown' : s.key === 'save' ? 'handoff' : s.key === 'create' ? 'project' : 'harness',
      title: s.title,
      meta: s.line || (s.done ? 'Done' : ''),
      status: marker(s.done ? 'ready' : 'off', { word: s.done ? 'Done' : 'Not yet' }),
      action: s.action ? { label: s.action.label, attrs: s.action.attrs } : undefined,
      wrap: true,
    })).join('') + '</div>', 'Three steps'));
    return '<div class="prj-stack" data-prj-section="now">' + out.join('') + '</div>';
  }
  const n = m.note;
  if (n) {
    out.push(eyebrow('The latest note', {
      id: 'prj-now-h',
      info: infoTip({ id: 'prj-latest-info', key: 'context.memory' }),
      aside: '<span class="prj-by">' + esc(n.by || '') + '</span>'
        + btn('Copy “continue” prompt', { 'data-prj-act': 'copy-continue' }, 'secondary', 'prj-copy-continue')
        + btn('Open', { 'data-prj-act': 'open-note', 'aria-label': 'Open the latest note' }, 'secondary', n.targetId),
    }));
    const more = Array.isArray(n.more) ? n.more : [];
    const body = n.waitHtml ? '<div class="prj-latest-wait">' + n.waitHtml + '</div>'
      : '<div class="prj-latest-cols' + (n.sideHtml ? '' : ' is-one') + '">'
        + '<div class="prj-latest-col">' + (n.leadHtml || '') + (n.mainHtml || '') + '</div>'
        + (n.sideHtml ? '<div class="prj-latest-col">' + n.sideHtml + '</div>' : '') + '</div>';
    const foot = '<footer class="prj-latest-foot">'
      + (more.length ? renderFoldRows(renderFoldRow({ key: 'prj-latest-more', open: m.moreOpen === true,
        label: fmtCount(more.length) + ' more part' + (more.length === 1 ? '' : 's') + ': ' + more.map((x) => x.heading).join(' · '),
        bodyHtml: more.map((x) => '<section class="prj-latest-part"><h4 class="prj-latest-h">' + esc(x.heading) + '</h4>' + x.html + '</section>').join('') })) : '')
      + '<p class="prj-latest-facts">' + esc(n.size || '')
      + (n.deleteScope ? ' ' + button({ kind: 'destructive', size: 'sm', label: wsDeleteLabel(n.deleteScope).replace(/…$/, ''), asks: true, attrs: { 'data-ws-delete': n.deleteScope } }) : '')
      + '</p></footer>';
    out.push(card('<article class="prj-latest">' + (n.title ? '<h3 class="prj-latest-title">' + esc(n.title) + '</h3>' : '') + body + '</article>' + foot, 'The latest note'));
    // e2e M7 (v4.3.0): the confirm card sits AT the press, under the note.
    out.push(flow(m.deleteHtml, 'deleteHtml'));
  } else {
    out.push(flow(m.deleteHtml, 'deleteHtml'));
  }
  const others = Array.isArray(m.others) ? m.others : [];
  if (others.length) {
    out.push(eyebrow('Other work-streams', { count: others.length }));
    out.push(card('<div class="prj-list">' + others.map((e) => row({
      id: 'note:' + encodeURIComponent(e.scope || '') + ':' + encodeURIComponent(e.machine || ''),
      icon: 'handoff', title: e.title, meta: e.meta, opens: true, targetId: e.targetId,
    })).join('') + '</div>', 'Other work-streams'));
  }
  return '<div class="prj-stack" data-prj-section="now">' + out.join('') + '</div>';
}

/** Now's Record band body: this work-stream's journal, and in Pro every
 *  note of every work-stream (v4.x's History tab, folded in). */
export function recordBody(m) {
  const out = [];
  if (m.journal && Array.isArray(m.journal.rows) && m.journal.rows.length) {
    out.push(table({ id: 'prj-journal', caption: 'This work-stream’s journal', columns: [
      { id: 'when', label: 'When' }, { id: 'harness', label: 'Agent harness' }, { id: 'model', label: 'Model', pro: true },
      { id: 'headline', label: 'Headline' }, { id: 'notes', label: 'Notes' }],
    pro: !!m.pro,
    rows: m.journal.rows }) + (m.journal.moreHtml || ''));
  } else {
    out.push('<p class="prj-sub">' + esc(m.journalWords || 'No journal line was read for this work-stream yet.') + '</p>');
  }
  if (m.pro && m.history) out.push(historyPanel(m.history));
  return '<div class="prj-stack">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// AGENT HARNESSES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { pro, state: 'loading'|'error'|'ok', error, recheckError, rows,
 *       instructions (row), view: 'rows'|'table', matrix: {rows, sortBy},
 *       notices, travel, checkedWords, unsynced, pickerHtml, customHtml, repoHtml }
 */
export function agentsPanel(m) {
  const out = [];
  const tools = '<span class="prj-toolbar">'
    + (m.checkedWords ? '<span class="prj-sub">' + esc(m.checkedWords) + '</span>' : '')
    + btn(m.state === 'loading' ? 'Checking…' : CHECK_AGAIN, { 'data-setup-act': 'check' })
    + (m.pro ? segmented({ id: 'prj-agents-view', label: 'Show as', items: [{ id: 'rows', label: 'Rows' }, { id: 'table', label: 'Table' }], active: m.view === 'table' ? 'table' : 'rows' }) : '')
    + (m.pro ? flow(m.pickerHtml, 'pickerHtml') : '')
    + '</span>';
  out.push(eyebrow('Agent harnesses on this project', {
    count: Array.isArray(m.rows) ? m.rows.length : undefined,
    info: infoTip({ id: 'prj-harness-info', key: 'projects.harness' }),
    aside: tools,
  }));
  out.push(flow(m.customHtml, 'customHtml'));
  if (m.recheckError) out.push(notice({ tone: 'info', title: 'The last check did not finish.', line: m.recheckError + ' What is shown is the reading before it.' }));
  if (m.state === 'loading' && !(m.rows && m.rows.length)) {
    out.push(card('<div class="prj-list">' + row({ id: 'checking', icon: 'computer', title: 'Checking this computer…', status: marker('working', { word: 'Checking…' }) }) + '</div>'));
  } else if (m.state === 'error' && !(m.rows && m.rows.length)) {
    out.push(notice({ tone: 'error', title: 'Could not check this computer.', line: m.error || '' }));
  } else if (!m.rows || !m.rows.length) {
    out.push(card('<div class="prj-empty"><p>No agent harness on this project yet. An agent harness is the app an AI agent runs in — Claude Code, Codex, Cursor, Antigravity.</p></div>', 'Agent harnesses'));
  } else if (m.pro && m.view === 'table' && m.matrix) {
    out.push(matrixTable(m.matrix));
    out.push('<p class="prj-sub">' + esc('Reason is why an agent harness does not resume on that computer. On another computer The Curator can’t read the files: a cell says what a save there proves, otherwise unknown. ' + HOOKS_INFO) + '</p>');
    // m4 (audit 2026-12-01): the instructions row, with Copy the
    // instructions, is on this tab in both modes and both views (v4.9.0
    // decision 5) — the table is about the harnesses, not a reason to drop it.
    if (m.instructions) out.push(card('<div class="prj-list">' + instructionsRowHtml(m.instructions) + '</div>', 'This project’s instructions'));
  } else {
    out.push(card('<div class="prj-list">' + m.rows.map((r) => row({
      id: r.id, icon: 'harness', title: r.title, meta: r.meta, status: marker(r.kind, { word: r.word }),
      action: r.action || undefined, opens: true, targetId: r.targetId, wrap: true,
    })).join('') + (m.instructions ? instructionsRowHtml(m.instructions) : '') + '</div>', 'Agent harnesses'));
  }
  out.push(notices(m.notices));
  if (m.unsynced) {
    out.push(notice({ tone: 'info', title: fmtCount(m.unsynced) + ' file' + (m.unsynced === 1 ? ' is' : 's are') + ' only on this computer.',
      line: 'Counted across all domains. Your other computers see the newest note after you sync.',
      actions: [{ label: SYNC_NOW, attrs: { 'data-setup-act': 'sync' } }] }));
  }
  if (m.travel) out.push(notice({ ...m.travel, tone: 'info' }));
  out.push(flow(m.repoHtml, 'repoHtml'));
  return '<div class="prj-stack" data-prj-section="agents">' + out.join('') + '</div>';
}

/** The project's instructions as one row (both modes, both views). */
function instructionsRowHtml(ins) {
  return row({ id: 'instructions', icon: 'markdown', title: ins.title, meta: ins.meta,
    action: ins.action, opens: true, targetId: ins.targetId, wrap: true });
}

/** A check cell: the word itself ("yes", "needs a fix", "unknown"…), never colour alone. */
function checkCell(word) {
  return { text: String(word || 'unknown'), sort: String(word || '') };
}
// m5 (audit 2026-12-01): one state, one word — the rows, the grid and this
// table all say "Resumes" for a harness ready on this computer.
const KIND_TEXT = { ready: 'Resumes', 'needs-you': 'Needs you', off: 'Not connected', working: 'Checking…', unknown: 'Unknown', error: 'Failed' };

/** Pro's Table view: one row per agent harness per computer; a computer on every row. */
export function matrixTable(mx) {
  const rows = (mx.rows || []).map((r) => ({
    id: r.id,
    targetId: r.here ? 'mem-setup-tool-' + r.tool : undefined,
    cells: {
      harness: r.harness,
      computer: r.computer,
      status: { html: marker(r.kind in KIND_TEXT ? r.kind : 'unknown', r.kind === 'ready' ? { word: KIND_TEXT.ready } : undefined), sort: r.kind },
      // This computer's reason is a never-hide item (the row and the drawer
      // say the same sentence); another computer's "can't read" is Pro's instrument.
      reason: r.here && r.reason && r.reason !== '—' ? { html: '<span data-never-pro>' + esc(r.reason) + '</span>', sort: r.reason } : (r.reason || '—'),
      connected: r.here && r.connectable
        ? { html: esc(r.connected || 'unknown') + ' ' + btn('Set it up for me…', { 'data-prj-act': 'connect-tool', 'data-tool': r.tool }), sort: String(r.connected || '') }
        : checkCell(r.connected),
      skills: checkCell(r.skills),
      instructions: checkCell(r.instructions),
      last: { text: r.lastSave ? fmtAge(r.lastSave) : (Number.isInteger(r.saves7) && r.saves7 > 0 ? 'no note kept' : 'not yet'), sort: r.lastSave ? -Date.parse(r.lastSave) : null },
      hooks: checkCell(r.hooks),
      saves: r.saves7 === null || r.saves7 === undefined ? { text: '—', sort: null } : r.saves7,
    },
  }));
  return table({
    id: 'prj-agents',
    compact: true,
    caption: 'Every check, per agent harness and computer',
    opens: true,
    sortBy: mx.sortBy || null,
    columns: [
      { id: 'harness', label: 'Agent harness', sort: true },
      { id: 'computer', label: 'Computer', sort: true },
      { id: 'status', label: 'Status', sort: true },
      { id: 'reason', label: 'Reason', wide: true },
      { id: 'connected', label: 'Connection', sub: 'this computer only' },
      { id: 'skills', label: 'Skills', sub: 'this computer only' },
      { id: 'instructions', label: 'Instructions', sub: 'project’s git' },
      { id: 'last', label: 'Saved from it', sub: 'the note: Sync now', sort: true },
      { id: 'hooks', label: 'Hooks', sub: 'optional' },
      { id: 'saves', label: 'Saves 7 d', numeric: true, sort: true },
    ],
    rows,
  });
}

/**
 * ONE AGENT HARNESS'S DRAWER BODY (P6-V12): the v4.9.0 checklist — three
 * things and one save, on THIS computer — then "Open this project in
 * ‹harness›", what a save from another computer proves, and (Pro) the facts.
 *   m = { card (model.js agentChecklist), kindWord, word, openIn: {tool, label},
 *         others: [{name, line}], facts: [{k, v}]|null }
 */
export function harnessDrawerBody(m) {
  const c = m.card;
  const out = [];
  const base = { id: c.cardId, title: 'Three things and one save · this ' + (m.word || 'computer'), status: marker(c.kind, m.kindWord ? { word: m.kindWord } : undefined), reason: c.reason };
  out.push(c.ready && c.ticks ? checklist({ ...base, ticks: c.ticks, action: c.foldAction }) : checklist({ ...base, items: c.items }));
  out.push('<div class="prj-drawer-links">' + linkButton({ label: 'Open this project in ' + m.openIn.label, attrs: { 'data-setup-act': 'open-in-agent', 'data-tool': m.openIn.tool } }) + '</div>');
  out.push(drawerSection({ label: 'On your other computers', body: (m.others && m.others.length
    ? '<ul class="prj-drawer-list">' + m.others.map((o) => '<li><strong>' + esc(o.name) + '</strong> — ' + esc(o.line) + '</li>').join('') + '</ul>'
    : '<p class="prj-sub">' + esc('No save from another computer yet. On each one it needs the same three things and one save.') + '</p>')
    + '<p class="prj-sub">' + esc('The Curator reads set-up on this computer only; about another computer it knows what a save from there proves.') + '</p>' }));
  if (m.facts && m.facts.length) out.push(drawerSection({ label: 'Facts', body: drawerFacts(m.facts) }));
  return out.join('');
}

/** The project's instructions card — the instructions drawer's body (both modes). */
export function instructionsCardHtml(ic) {
  return drawerSection({ label: ic.title, eyebrow: false, id: 'prj-agents-instructions-card', body: '<p class="prj-sub">' + esc(ic.line) + '</p>'
    + (ic.rows && ic.rows.length ? '<div class="prj-list prj-card">' + ic.rows.map((r) => row({
      id: r.id, icon: 'markdown', title: r.name, meta: r.meta, status: marker(r.kind in KIND_TEXT ? r.kind : 'unknown'), opens: true,
    })).join('') + '</div>' : '')
    + '<div class="prj-actions">' + (ic.actions || []).map((a) => btn(a.label, a.attrs)).join('') + '</div>' });
}

// ═══════════════════════════════════════════════════════════════════════════
// STARTING KIT
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { pro, readonly, open, brief: {meta}, documents: {meta}, knowledge: {meta},
 *       budget: {meta}, figureError, notices, sessionNoticesHtml,
 *       briefEditorHtml, documentsHtml, knowledgeHtml, plannerHtml, docTable,
 *       kitBudgetPickerHtml }
 */
export function kitPanel(m) {
  const out = [];
  out.push(notices(m.notices));
  out.push(flow(m.sessionNoticesHtml, 'sessionNoticesHtml'));
  out.push(eyebrow('What an agent harness reads first', { info: infoTip({ id: 'prj-kitrows-info', key: 'context.session-start' }) }));
  out.push(card('<div class="prj-list">'
    + row({ id: 'kit:brief', icon: 'page', title: 'Brief', meta: m.brief && m.brief.meta, opens: true, targetId: 'prj-kit-brief', wrap: true,
      action: m.readonly ? undefined : { label: 'Edit', attrs: { 'data-prj-act': 'brief-edit' } } })
    + row({ id: 'kit:documents', icon: 'markdown', title: 'Documents', meta: m.documents && m.documents.meta, opens: true, targetId: 'prj-kit-documents', wrap: true,
      action: m.readonly ? undefined : { label: 'Add', attrs: { 'data-prj-act': 'documents-add' } } })
    + row({ id: 'kit:knowledge', icon: 'domain', title: 'Knowledge', meta: m.knowledge && m.knowledge.meta, opens: true, targetId: 'prj-kit-knowledge', wrap: true,
      action: m.readonly ? undefined : { label: 'Add a domain', attrs: { 'data-prj-act': 'knowledge-add' } } })
    + row({ id: 'kit:budget', icon: 'clock', title: 'Reading budget', meta: m.budget && m.budget.meta, opens: true, targetId: 'prj-kit-budget', wrap: true })
    + '</div>', 'What an agent harness reads first'));
  if (isStr(m.kitBudgetPickerHtml)) out.push('<div class="prj-actions prj-kit-picker">' + flow(m.kitBudgetPickerHtml, 'kitBudgetPickerHtml') + '</div>');
  if (m.figureError) out.push(notice({ tone: 'info', title: 'What an agent harness receives could not be measured.', line: m.figureError }));
  // The Documents row opens the list in BOTH modes (each document's
  // read-first picker, open, edit, delete); Pro keeps it open.
  if (m.docTable && (m.pro || m.open === 'documents')) {
    out.push(eyebrow('Documents — what each one is at the start', { info: infoTip({ id: 'prj-readfirst-info', key: 'context.documents' }) }));
    out.push(m.docTable);
  }
  if (m.open === 'brief') out.push(flow(m.briefEditorHtml, 'briefEditorHtml'));
  if (m.open === 'documents' || m.pro) out.push(flow(m.documentsHtml, 'documentsHtml'));
  if (m.open === 'knowledge') {
    out.push(eyebrow('Knowledge an agent harness may search', { info: infoTip({ id: 'prj-knowledge-info', key: 'context.knowledge' }) }));
    out.push(flow(m.knowledgeHtml, 'knowledgeHtml'));
  }
  if (m.pro) out.push(flow(m.plannerHtml, 'plannerHtml'));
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

/** The Budget drawer's body (round-1 D10: Budget folded into Starting kit). */
export function budgetPanel(m) {
  const out = [];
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
  out.push(flow(m.reachHtml, 'reachHtml'));
  return '<div class="prj-stack">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// EVERY NOTE (Pro, inside Now's Record band — v4.x's History tab)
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

/**
 * m = { step: 'pick'|'computer'|'project', harnesses: [{id, label, meta, kind}],
 *       chosen: {id, label}|null, computerHtml (trusted), projectHtml (trusted),
 *       outcome, computerDone, complete, otherHtml }
 */
export function connectFlowHtml(m) {
  const steps = [
    { key: 'pick', title: 'Pick the agent harness' },
    { key: 'computer', title: 'Connect it on this computer' },
    { key: 'project', title: 'Point it at this project' },
  ];
  const at = m.step === 'pick' ? 0 : m.complete ? steps.length : m.computerDone ? 2 : 1;
  const head = stepsRail({ label: 'Connect an agent harness', vertical: true,
    steps: steps.map((s, i) => ({ label: s.title, state: i < at ? 'done' : 'todo' })) });
  let body = '';
  if (m.step === 'pick') {
    body = '<h3 class="prj-h" id="prj-connect-h" tabindex="-1">Which agent harness do you use?</h3>'
      + '<p class="prj-sub">' + esc(CONNECT_PROMISE) + '</p>'
      + '<div class="prj-list prj-card">' + (m.harnesses || []).map((h) => row({
        id: 'connect:' + h.id, icon: 'harness', title: h.label, meta: h.meta, status: h.kind ? marker(h.kind in KIND_TEXT ? h.kind : 'unknown') : '', opens: true,
      })).join('') + '</div>'
      + (m.otherHtml ? flow(m.otherHtml, 'pickerHtml') : '');
  } else {
    const name = (m.chosen && m.chosen.label) || 'Your agent harness';
    body = '<h3 class="prj-h" id="prj-connect-h" tabindex="-1">' + esc(name) + '</h3>'
      + (m.outcome ? notice(m.outcome) : '')
      + (m.complete ? notice({ tone: 'info', title: name + ' is set up for this project.', line: 'Open it and say “save where we are” — the note appears on the Now tab.' }) : '')
      + (m.computerHtml ? drawerSection({ label: 'On this computer', body: m.computerHtml }) : '')
      + (m.projectHtml ? drawerSection({ label: 'For this project', body: m.projectHtml }) : '')
      + '<div class="prj-actions">' + button({ kind: 'primary', size: 'sm', label: 'Done', attrs: { 'data-prj-connect': 'done' } })
      + btn('Pick another agent harness', { 'data-prj-connect': 'back' }) + '</div>';
  }
  return '<div class="prj-connect">' + head + body + '</div>';
}
