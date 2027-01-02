// views/projects/page.js — ONE PROJECT IS ONE PAGE (v4.23.0; owner decision 3, 2026-12-22,
// picture modes/pictures/owner/3). No tabs and one version for everyone.
//
// DOM-FREE: every function returns a string from a plain model (model.js decides the words;
// views/memory.js gathers the state), so scripts/test-projects-page.js draws the page in Node.
//
// ── THE ORDER ──────────────────────────────────────────────────────────────
//   header             name · ONE sentence · Continue…, Setup for this project, "···"
//   An agent can't work · Needs you     what needs this person, one fix per row
//   (before the first save: the three steps)
//   Who builds what    only while an agent plans (panel.js); without a plan it is left out
//   The last handoff   the last agent's own words; the whole of it and All handoffs open on the right
//   What they know at the start         tiles (read-wire.js draws them in the slot)
//   two lines at the foot               which agent can continue · how much they read
//
// Agent harnesses, the reading figures, every save, a task, a harness: PANELS on the right.
//
// ── RULES ──────────────────────────────────────────────────────────────────
//   · A warning, a refusal, an outcome stands on the page, never behind one of its presses.
//   · ONE primary: the first fix (red before amber), else the pending step or the panel's own text.
//   · An earlier moment (panel.js band) is alone on the page: one screen shows one moment.

import { agentMenuHtml, notUsedHtml } from './agent-use.js';
import { NOT_USED_WORDS } from '../../shared/not-used.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { notNow, putLine, isGone } from '../../shared/put-away.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { needsHome, primaryCount } from '../../shared/bands.js';
import { objectPage } from '../../shared/object-page.js';
import { stepsRail } from '../../shared/viz.js';
import { marker, markerShape, stateDoor, inUseNowMark } from '../../shared/status.js';
import { WORDS as CW, fileMark } from './model.js';
import { EARLIER_WORK, ALL_HANDOFFS, ALREADY_DONE } from '../../shared/words.js';
import { count } from '../../shared/labels.js';
import { button, linkButton, infoTip } from '../../shared/button.js';
import { drawerSection, drawerFacts, drawerChecks, drawerGroup, drawerNote } from '../../shared/drawer.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';
import { icon } from '../../shared/icons.js';
import { wordDiff, diffLines, diffTotals } from '../../shared/diff.js';
import { skeletonRows, skeletonTable, skeletonBlock } from '../../shared/skeleton.js';
import { setupDoor, projectSetupTarget, SETUP_FOR_PROJECT } from './doors.js';
import { routeMarkHtml, routeLegendHtml } from '../../shared/route-mark.js';
import { tasksPanel, taskNeedSpecs } from './tasks.js';
import { TAKE_IT, BRING_IT } from '../../shared/pass-view.js';
import { ideasHtml } from './ideas.js';
import { handoffBody, handoffSections, cutLong } from './handoff-view.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const isStr = (v) => typeof v === 'string' && v.length > 0;

/** The names on the page (one name per thing). */
import { continueButton } from './continue/page.js';
export const COPY_INSTRUCTIONS = 'Copy the instructions';
export const NEEDS_HOME_LABEL = 'Needs you';
export const CANT_WORK_LABEL = 'An agent can’t work';
export const LAST_HANDOFF = 'The last handoff';
export const KNOW_AT_START = 'What they know at the start';
export const READ_IT_ALL = 'Read it all';

export const flow = (html, key) => (isStr(html) ? '<div class="prj-flow" data-prj-flow="' + esc(key) + '">' + html + '</div>' : '');
export const notices = (list) => (Array.isArray(list) ? list : []).map((n) => notice(n)).join('');
const card = (inner, label, id) => '<section class="prj-card"' + (id ? ' id="' + esc(id) + '"' : '') + (label ? ' aria-label="' + esc(label) + '"' : '') + '>' + inner + '</section>';
const btn = (label, attrs, kind, id) => button({ kind: kind || 'secondary', size: 'sm', label, attrs, id });
/** A section's head: small caps name, an optional count, ⓘ, and an aside. */
export const eyebrow = (label, o = {}) => '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow"' + (o.id ? ' id="' + esc(o.id) + '" tabindex="-1"' : '') + '>'
  + esc(label) + (Number.isInteger(o.count) ? ' ' + count(o.count, o.need ? { need: true } : undefined) : '') + '</h2>' + (o.info || '')
  + (o.aside ? '<span class="prj-eyebrow-aside">' + o.aside + '</span>' : '') + '</div>';

// ═══════════════════════════════════════════════════════════════════════════
// THE PAGE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * THE PAGE. m = {
 *   title, domain, project, sentence, checking, asOf, reading, machineWord, menuHtml,
 *   error, notices: [notice opts], waysHtml (a broken way, said), outcomeHtml,
 *   red: [needs-you items], needs: [needs-you items], put: [those put off with Not now], folderQuiet,
 *   rail: {steps, actions, note}|null (before the first save),
 *   tasks: tasksModel()|null, panel: panelInput, tasksError,
 *   last: lastHandoff()'s input|null, knowNotices,
 *   foot: { canContinue, howMuch },
 *   computerHtml: the line of this computer (Pro),
 *   pro: (m) → everything under the head (pictures/project.js body; views/memory.js gives it while Pro is on) }
 */
export function projectPage(m0) {
  // One filled press on the page: a card that asks for one (the cut handoff) has it, unless an agent can't work at all.
  const red0 = Array.isArray(m0.red) && m0.red.length > 0;
  const leads = !red0 && (m0.notices || []).some((n) => n && !(n.ok && isGone(n.ok)) && (n.actions || []).some((a) => a.primary));
  const m = { ...m0, cardLeads: leads, ...(red0 ? { notices: (m0.notices || []).map((n) => (n && n.actions ? { ...n, actions: n.actions.map((a) => ({ ...a, primary: false })) } : n)) } : {}) };
  const past = !!(m.panel && m.panel.band);
  const checking = marker('working', { word: 'Checking…' });
  // The place of "Checking…" is kept while it is off, with no loading word in the page's text and no spin (P7-12, audit M3).
  const mark = (m.sentence ? '<span class="prj-checking"' + (m.checking ? ' data-on="1">' + checking
    : ' aria-hidden="true">' + checking.replace('<span class="kit-mk-word">Checking…</span>', '<span class="kit-mk-word prj-checking-ph" data-word="Checking…"></span>')
      .replace('class="kit-mk-spin"', 'class="prj-checking-still"')) + '</span>' : '')
    + (m.asOf ? '<span class="prj-asof">' + esc(m.asOf) + '</span>' : '');
  const passBtn = m.pass && m.pass.button === 'back' ? 'back' : 'leave';
  const passLabel = passBtn === 'back' ? BRING_IT : TAKE_IT;
  const passLine = !m.rail && isStr(m.sentence) && m.pass && isStr(m.pass.line) ? m.pass.line.trim() : '';
  const acts = (m.rail || m.reading ? '' : continueButton(m.domain, m.project)
    + button({ kind: 'secondary', size: 'md', label: passLabel, id: 'prj-pass', attrs: { 'data-prj-act': 'copy-pass', 'data-pass': passBtn } }))
    + setupDoor(projectSetupTarget(m.domain, m.project), { label: SETUP_FOR_PROJECT, size: 'md', id: 'prj-setup' });
  const html = '<div class="prj-page">' + objectPage({
    brain: 'agents',
    title: String(m.title || 'Project'),
    // What a project is, said while it is new.
    titleInfo: m.rail ? infoTip({ id: 'prj-page-info', key: 'context.page' }) : '',
    // An empty line keeps the sentence's place (objectPage drops a blank one), so nothing below it moves when it lands.
    statusSentence: m.sentence ? (passLine ? m.sentence + ' ' + passLine : m.sentence) : (m.checking ? 'Checking this ' + (m.machineWord || 'computer') + '…' : m.reading ? '\u200b' : ''),
    statusMark: mark,
    subline: typeof m.computerHtml === 'string' ? m.computerHtml : '',
    primaryAction: acts,
    moreMenu: typeof m.menuHtml === 'string' ? m.menuHtml : '',
    body: '<div class="prj-stack">' + (m.outcomeHtml || '') + (m.reading ? (m.error ? '' : skeletonBlock(skeletonRows(3), 'Reading this project…')) : past ? tasksHtml(m) : m.pro ? m.pro(m) : nowHtml(m)) + (m.reading && m.error ? errorHtml(m) : '') + '</div>',
  }) + '</div>';
  if (primaryCount(html) > 1) throw new Error('projectPage: one primary per view (got ' + primaryCount(html) + ')');
  return html;
}
/** Is the filled press already taken by what stands above? */
export const taken = (m) => (m.red || []).length > 0 || m.cardLeads === true;
export const errorHtml = (m) => (m.error ? notice({ tone: 'error', title: 'Could not read this project’s handoffs.', line: m.error }) : '');
export const tasksHtml = (m) => (m.tasks && m.tasks.on === true ? tasksPanel(m.tasks, { ...(m.panel || {}), error: m.tasksError || null, lead: !(m.red && m.red.length) && !m.cardLeads }) : '');

/** The page at the present moment. */
function nowHtml(m) {
  const red = Array.isArray(m.red) ? m.red : [];
  const tasks = m.tasks && m.tasks.on === true ? m.tasks : null;
  const rHtml = m.rail && !m.rail.away ? railHtml(m.rail, red.length > 0 || !!tasks || m.cardLeads) : '', tHtml = tasksHtml(m);
  const out = [errorHtml(m), notices(m.notices)];
  out.push(needsSections(red, needsOf(m), tasks, { hasPrimary: m.cardLeads || primaryCount(rHtml + tHtml) > 0, put: m.put }));
  out.push(folderQuietHtml(m.folderQuiet), m.waysHtml || '', rHtml, tHtml);
  if (!m.rail) out.push(lastHandoffHtml(m.last));
  out.push(ideasHtml(m.ideas, { primary: primaryCount(out.join('')) === 0 }));
  if (!m.rail) out.push(keepingHtml(m.keeping));
  out.push('<section class="prj-know" aria-label="' + esc(KNOW_AT_START) + '">' + eyebrow(KNOW_AT_START, { id: 'prj-know-h' }) + notices(m.knowNotices)
    // read-wire.js owns this slot: a patched paint of the page never touches the tiles, their focus or an open panel's row.
    + '<div class="rd-slot" id="rd-slot" data-morph-owned=""></div></section>');
  out.push(footHtml(m.foot));
  return out.join('');
}

/** A need whose fix is the pending step's own press is said, and opens that harness instead; one with no harness IS that step. */
export function needsOf(m) {
  const needs = Array.isArray(m.needs) ? m.needs : [];
  if (!m.rail || m.rail.away) return needs;
  const keys = new Set((m.rail.actions || []).map((a) => fixKey(a)).filter(Boolean));
  return needs.map((n) => {
    if (!(n && n.fix && keys.has(fixKey(n.fix)))) return n;
    return n.tool ? { ...n, fix: { label: 'Open its steps', attrs: { 'data-prj-act': 'harness-open', 'data-tool': n.tool } } } : null;
  }).filter(Boolean);
}

/** An agent can't work, then Needs you: the tasks' own needs first, then the project's. A list that cannot be drawn says its words instead. */
export function needsSections(red, needs, tasks, o) {
  try {
    const lead = red.length === 0 && !(o && o.hasPrimary);
    const tNeeds = tasks ? taskNeedSpecs(tasks, lead) : [];
    const firstFixNeed = (Array.isArray(needs) ? needs : []).find((n) => n && n.bare !== true && n.calm !== true);
    return needsHome({ label: CANT_WORK_LABEL, tone: 'error', items: needSpecs(red, true) })
      + needsHome({ label: NEEDS_HOME_LABEL, put: putOf(((o && o.put) || []).concat((tasks && tasks.put) || [])), items: tNeeds.concat(needSpecs(needs, lead && !tNeeds.some((n) => !n.bare) && !!(firstFixNeed && (firstFixNeed.id === 'cloud-plan' || firstFixNeed.kind === 'asks')))) });
  } catch (e) {
    return notice({ tone: 'error', title: 'Could not draw the Needs you list.', line: red.concat(needs).map((n) => [n && n.reason, n && n.detail].filter(isStr).join(' ')).filter(isStr).join(' · ') });
  }
}

/** Before the first save: three steps, the pending one with its press. */
export function railHtml(r, otherPrimary) {
  const acts = (r.actions || []).map((a, i) => btn(a.label, a.attrs, i === 0 && !otherPrimary && !(a.attrs && a.attrs['data-setup-door']) ? 'primary' : 'secondary', a.id)).join('');
  return '<div>' + eyebrow('Three steps, then your agent harness remembers', { id: 'prj-check-h', info: infoTip({ id: 'prj-steps-info', key: 'context.setup' }) })
    + '<section class="prj-rail" aria-label="Three steps">' + stepsRail({ label: 'Three steps, then your agent harness remembers', steps: r.steps.length ? r.steps : [{ label: 'Connect an agent harness', state: 'todo' }] })
    + (acts || r.note ? '<div class="prj-rail-foot">' + acts + (r.note ? '<span class="prj-sub">' + esc(r.note) + '</span>' : '') + '</div>' : '') + '</section></div>';
}

/** How much of "where it stands" the page shows; the rest is one press away, and the press is always there. */
export const LAST_MAX = 640;
const listItems = (body) => String(body || '').split(/\n(?=\s{0,1}(?:[-*+]|\d+[.)])\s+)/).map((x) => x.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()).filter(Boolean);
/**
 * THE LAST HANDOFF, in the agent's own words: where it stands, and what comes next. Sorted, never rewritten.
 *   text → { stands, next, more } (Markdown; `more`: further next steps, or part of the first text, are only in the whole handoff)
 */
export function lastWords(text) {
  const parts = handoffSections(text);
  const of = (id) => parts.filter((p) => p.id === id && p.body).map((p) => p.body).join('\n\n');
  const lead = parts.filter((p) => !p.heading && p.body).map((p) => p.body).join('\n\n');
  const own = parts.find((p) => p.heading && !p.agents && p.body);
  // Some agents write their field's name into the text ("BODY The plan is ready"): the label is not their words.
  const [stands, rest] = cutLong((of('stands') || lead || (own ? own.body : '')).replace(/^\s*BODY\s+/, ''), LAST_MAX);
  const steps = listItems(of('next'));
  const [next, nextRest] = cutLong(steps[0] || '', 320);
  return { stands: stands.trim(), next: next.trim(), more: steps.length - 1 > 0 ? steps.length - 1 : 0, cut: !!rest || !!nextRest };
}

/** m = { by, text (null while it is read), headline, md, targetId } or null: nothing to draw. */
/**
 * SAID ONCE ON THIS COMPUTER (v4.24.1): every handoff is kept in full from now on, and where to turn that off. Before it, as
 * long as it is so, the agents that still save the old way: while one does, "every handoff" would not be true. k = { since, before, oldWay, said } ; '' when there is nothing to say.
 */
export function keepingHtml(k) {
  if (!k) return '';
  const out = [];
  if (k.since && k.before !== false && !k.said && !(k.oldWay || []).length) out.push(notice({ tone: 'info', title: 'New: every handoff is now kept in full', line: 'From ' + k.since + ' on. Before, each one replaced the one before it.',
    actions: [{ label: 'Settings', attrs: { 'data-prj-act': 'keep-settings' } }, { label: 'OK', attrs: { 'data-prj-act': 'keep-ok' } }] }));
  for (const a of k.oldWay || []) out.push(notice({ tone: 'info', title: a + ' still saves the old way', line: 'Quit it and open it again, then its handoffs are kept in full too.' }));
  return out.length ? '<div class="prj-keeping">' + out.join('') + '</div>' : '';
}

export function lastHandoffHtml(m, o = {}) {
  if (!m) return '';
  const head = eyebrow(LAST_HANDOFF, { id: 'prj-now-h', aside: o.every === false ? '' : linkButton({ label: ALL_HANDOFFS, attrs: { 'data-kit-row-open': 'history', id: 'prj-history-open', 'aria-haspopup': 'dialog' } }) });
  const waiting = m.text === null || m.text === undefined;
  const w = waiting ? null : lastWords(m.text);
  const md = typeof m.md === 'function' ? m.md : (t) => '<p>' + esc(t) + '</p>';
  const said = w && (w.stands || w.next);
  // Its headline first, in large type (v4.22.0's, back in v4.24.0): the agent's own name for what it did.
  const body = said
    ? (isStr(m.headline) ? '<p class="prj-last-title">' + esc(m.headline) + '</p>' : '') + (w.stands ? '<div class="prj-last-text">' + md(w.stands) + '</div>' : '')
      + (w.next ? '<div class="prj-last-text prj-last-next"><b>Next:</b> ' + md(w.next).replace(/^<p>/, '<span>').replace(/<\/p>\s*$/, '</span>') + (w.more ? ' <span class="prj-sub">and ' + fmtCount(w.more) + ' more</span>' : '') + '</div>' : '')
    : (isStr(m.headline) ? '<p class="prj-last-text">' + esc(m.headline) + '</p>' : waiting ? '' : '<p class="prj-sub">This handoff is empty.</p>') + (waiting ? skeletonRows(1) : '');
  return '<section class="prj-last" aria-label="' + esc(LAST_HANDOFF) + '">' + head + '<div class="prj-card prj-last-card"' + (waiting ? ' aria-busy="true"' : '') + '><p class="prj-last-by">' + esc(m.by || '') + '</p>' + body
    + '<p class="prj-last-all">' + (w && w.cut ? '<span class="prj-sub">Only the beginning is shown.</span> ' : '') + linkButton({ label: READ_IT_ALL, attrs: { 'data-kit-row-open': 'note:latest', id: m.targetId || 'mem-ws-active', 'aria-haspopup': 'dialog', 'aria-label': READ_IT_ALL + ': the whole of the last handoff' } }) + '</p></div></section>';
}

/** The two lines at the foot, each a panel on the right. m = { canContinue, howMuch } (words). */
export function footHtml(m) {
  const f = m || {};
  const one = (label, id, open) => (isStr(label) ? linkButton({ label, attrs: { 'data-kit-row-open': open, id, 'aria-haspopup': 'dialog' } }) : '');
  const list = [one(f.canContinue, 'prj-open-agents', 'agents'), one(f.howMuch, 'prj-open-reading', 'reading')].filter(Boolean);
  return list.length ? '<p class="prj-foot">' + list.join('<span aria-hidden="true">·</span>') + '</p>' : '';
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

/** The needsHome item specs of the project's own needs (one Fix in Setup each). `primary`: the first of them is the page's one next thing. */
/** What was put off, for needsHome: the small line, and how many of it the number still counts. */
export function putOf(list) {
  return { n: list.filter((x) => x.serious).length, line: putLine(list.map((x) => ({ title: x.ask ? x.ask.text : x.reason, until: x.until, key: x.putItem.key }))) };
}
export function needSpecs(items, primary) {
  const list = Array.isArray(items) ? items : [];
  const firstFix = list.findIndex((it) => it && it.bare !== true && it.calm !== true && it.fix);
  return list.map((it, i) => ({
    key: it.id,
    reason: it.reason,
    detail: it.detail,
    icon: it.icon || 'choice',
    ...(it.calm === true ? { calm: true } : {}),
    ...(it.bare === true ? { bare: true } : {}),
    quiet: it.putItem ? notNow(it.putItem) : '',
    fix: it.bare === true || !it.fix ? '' : button({ kind: primary === true && i === firstFix ? 'primary' : 'secondary', size: 'sm', label: it.fix.label, attrs: it.fix.attrs, id: needsFixId(it, i), icon: it.fix.icon || (/^Copy\b/.test(it.fix.label) ? 'copy' : undefined) }),
    // Audit m2: the › carries a stable id, so a drawer it opens hands focus back to it.
    opens: it.opens ? { ...it.opens, elId: needsFixId(it, i) + '-open' } : undefined,
  }));
}

/**
 * The latest handoff's drawer (F52): handoff-view.js's parts, then where its earlier
 * saves are. m = { who, mono, where, when, text, waiting, md, whole, trail,
 * earlier (words), savedNote }.
 */
export function noteDrawerBody(m) {
  return handoffBody({ ...m, trailName: 'Earlier handoffs', note: m.text || m.waiting ? '' : 'This handoff is empty.',
    endHtml: (m.earlier ? drawerNote(m.earlier, linkButton({ label: ALL_HANDOFFS, attrs: { 'data-prj-act': 'history-open' } })) : '')
      // v4.18.0 (P13): how a complete save was normalised, one quiet line.
      + (isStr(m.savedNote) ? '<p class="prj-sub prj-save-noted" data-prj-save-noted>' + esc(m.savedNote) + '</p>' : '') });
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
  out.push(handoffBody({ md: m.md, whole: m.whole, who: m.who, mono: m.mono, where: m.where, when: m.when, text: m.text, waiting: m.waiting, extraHtml: pick,
    facts: [{ icon: full ? 'handoff' : 'clock', title: m.keptWord, sub: m.savedWords }].concat(m.more || []),
    endHtml: (m.replacedBy ? drawerNote('Replaced by a later handoff: ' + m.replacedBy) : '') + drawerNote(m.keptNote || '') }));
  return out.join('');
}

/**
 * v4.13.0 (N-10) — OLDER HANDOFFS: grouped by agent harness, each row the
 * latest handoff of earlier work (kept in full), opening it. m = { groups: olderHandoffsModel().groups }
 */
export function olderDrawerBody(m) {
  const groups = Array.isArray(m.groups) ? m.groups : [];
  if (!groups.length) return '<p class="prj-sub">No older handoff.</p>';
  return groups.map((g) => drawerSection({ label: g.who + ' · ' + fmtCount(g.rows.length), body: '<div class="prj-list">'
    + g.rows.map((r) => row({ id: 'older:' + r.key, icon: 'page', title: r.title, meta: r.meta + (r.name ? ' · ' + r.name : ''), opens: true })).join('') + '</div>' })).join('')
    + drawerNote('Each is the latest handoff of earlier work, kept in full. Open one to read it.');
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.12.0 — THE GRID (a1/a2, C-14): agent harness × computer
// ═══════════════════════════════════════════════════════════════════════════

/** One cell: a marker shape + ONE word, then a quiet "open now" / "used …"
 *  or the neutral "in use now". */
function gridCell(c, rowId, colId, colName, about, colCloud) {
  const k = ['needs-you', 'ready', 'working', 'error', 'unknown', 'waiting'].includes(c.kind) ? c.kind : 'off';
  return '<div class="prj-grid-slot" role="cell" data-state="' + k + '" data-col="' + esc(colId) + '"' + (c.later ? ' data-later="1"' : '') + (c.live ? ' data-live="1"' : '') + (c.waiting ? ' data-waiting="1"' : '') + '>'
    // Audit m6: at phone width the column headers are gone, so each cell names its computer.
    + (colName ? '<span class="prj-grid-cn">' + icon(colCloud ? 'phone' : 'computer', { size: 12 }) + esc(colName) + '</span>' : '')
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
export function harnessGridHtml(g, use = null) {
  if (!g || !Array.isArray(g.rows) || !g.rows.length) return '';
  const cols = g.computers || [];
  // Another computer: The Curator's mark, and WHEN its facts came in (model.js otherAsOf), the words Home says too.
  const head = '<div class="prj-grid-tr prj-grid-head" role="row"><span role="columnheader" class="prj-grid-rh"><span class="visually-hidden">Agent harness</span></span>'
    + cols.map((c) => '<span role="columnheader" class="prj-grid-col" data-col="' + esc(c.id) + '">' + icon(c.cloud ? 'phone' : 'computer', { size: 14 })
      + '<strong class="prj-grid-col-name" title="' + esc(c.name) + '">' + esc(c.name) + '</strong>'
      + (c.asOf && c.sub ? routeMarkHtml({ route: 'curator', words: { simple: c.sub, pro: c.sub } }) : c.sub ? '<span class="prj-grid-col-sub">· ' + esc(c.sub) + '</span>' : '') + '</span>').join('') + '</div>';
  const rows = g.rows.map((r) => '<div class="prj-grid-tr' + (r.later ? ' is-later' : '') + '" role="row" data-harness="' + esc(r.id) + '">'
    + '<span role="rowheader" class="prj-grid-rh"><span class="prj-grid-mono" aria-hidden="true">' + esc(r.mono) + '</span>'
    + '<span class="prj-grid-names"><button type="button" class="prj-grid-name" data-kit-row-open="harness:' + esc(r.id) + '">' + esc(r.name) + '</button>'
    + (r.sub ? '<span class="prj-grid-rsub">' + esc(r.sub) + '</span>' : '') + '</span>' + agentMenuHtml(use, r) + '</span>'
    + cols.map((c) => gridCell((r.cells && r.cells[c.id]) || { kind: 'off', text: '—' }, r.id, c.id, c.name, r.name, c.cloud)).join('') + '</div>').join('');
  // The legend names the states the grid draws — never an amber key on a
  // grid where nothing needs you (amber is needs-you only).
  const kinds = new Set(g.rows.flatMap((r) => cols.map((c) => (r.cells && r.cells[c.id] && r.cells[c.id].kind) || 'off')));
  const legend = '<div class="prj-grid-legend">'
    + (kinds.has('ready') ? '<span class="prj-grid-key" data-state="ready">' + markerShape('ready', 12) + 'can continue</span>' : '')
    + (kinds.has('needs-you') ? '<span class="prj-grid-key" data-state="needs-you">' + markerShape('needs-you', 12) + 'needs you — only for a harness in use</span>' : '')
    + (kinds.has('waiting') ? '<span class="prj-grid-key" data-state="waiting">' + markerShape('waiting', 12) + 'a newer handoff waits on GitHub</span>' : '')
    + (kinds.has('unknown') ? '<span class="prj-grid-key" data-state="unknown">' + markerShape('unknown', 12) + 'connected, its setup can’t be checked here</span>' : '')
    + '<span class="prj-grid-key" data-state="off">' + markerShape('off', 12) + 'ready to start, or not in use</span>'
    + (cols.some((c) => !c.here && !c.cloud) ? '<span class="prj-grid-honesty">' + esc(g.honesty || CW.othersHonesty) + '</span>' : '')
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
 * WHICH AGENT CAN CONTINUE HERE: the body of the panel behind the page's foot line.
 *   m = { state: 'loading'|'error'|'ok', error, recheckError, machineWord, grid: harnessGrid(), routes,
 *         files: [{name, kind, word, door, route, readers}], folderNeed, skills: [rows], notices, checkedWords, checking }
 */
export function agentsPanel(m) {
  const out = [];
  const word = m.machineWord || 'computer';
  const grid = harnessGridHtml(m.grid, m.use);
  const away = notUsedHtml(m);
  const tools = (m.checkedWords ? '<span class="prj-sub">' + esc(m.checkedWords) + '</span>' : '')
    + btn(m.checking ? 'Checking…' : CHECK_AGAIN, { 'data-setup-act': 'check' }, 'secondary', 'prj-check-again');
  if (grid) out.push('<div class="prj-panel-tools">' + tools + '</div>');
  // Route marks (r1): where each fact comes from, said once as a legend.
  if (grid && m.routes === true) out.push(routeLegendHtml());
  if (m.recheckError) out.push(notice({ tone: 'info', title: 'The last check did not finish.', line: m.recheckError + ' What is shown is the reading before it.' }));
  if (grid) { const reads = readsSectionHtml(m); out.push('<div>' + grid + '</div>', away, reads ? '<section>' + reads + '</section>' : ''); }
  else if (m.state === 'loading') out.push(skeletonBlock(skeletonTable(5, 3), 'Checking this ' + word + '…'));
  else if (m.state === 'error') out.push(notice({ tone: 'error', title: 'Could not check this ' + word + '.', line: m.error || '' }));
  else if (Array.isArray(m.notUsed) && m.notUsed.length) out.push(card('<div class="prj-empty"><p>' + esc(NOT_USED_WORDS.all) + '</p></div>', 'Agent harnesses'), away);
  // A8: an empty project says where it is set up — Setup — through the header's door.
  else out.push(card('<div class="prj-empty"><p>No agent harness on this project yet. An agent harness is the app an AI agent runs in — Claude Code, Codex, Cursor, Antigravity. Setup for this project connects one.</p></div>', 'Agent harnesses'));
  out.push(notices(m.notices));
  return '<div class="prj-stack" data-prj-section="agents">' + out.join('') + '</div>';
}

export const READS_TITLE = 'Instructions and skills';
/** Where a file comes from when nothing is wrong with it: said once, over the files. */
const PLAIN_FROM = ['from the project’s repository', 'this computer only'];
/**
 * WHERE THE FILES COME FROM (v4.24.0). When every file that comes the plain way comes the same way, that is said once
 * over the list (`src`) and a row only adds when it changed (`when`). A file with something to know ("not committed yet ·
 * your other computers won’t get it") keeps its whole route on its own row (`own`), never in the head.
 */
function filesFrom(files) {
  const parts = files.map((f) => String((f.route && f.route.words && f.route.words.simple) || '').split(' · '));
  const plain = (p) => PLAIN_FROM.includes(p[0]) && p.length <= 2;
  const srcs = [...new Set(parts.filter(plain).map((p) => p[0]))];
  const src = srcs.length === 1 ? srcs[0] : '';
  const shared = (p) => !!src && plain(p) && p[0] === src;
  // Pro (v4.22.0's row): branch and commit, what route.js adds to its words there. Never on a row's own line in Default.
  const git = (r) => { const w = (r && r.words) || {}; const s = String(w.simple || ''); const p = String(w.pro || ''); return p.startsWith(s + ' · ') ? p.slice(s.length + 3) : ''; };
  return { src, git: files.map((f) => git(f.route)), when: parts.map((p) => (shared(p) ? (p[1] || '').replace(/ /g, '\u00a0') : '')), own: files.map((f, i) => (f.route && !shared(parts[i]) ? f.route : null)) };
}
/**
 * v4.21.0 (owner H4, design B, approved 2026-12-20) — WHAT THE AGENT HARNESSES
 * READ: this project's instruction files and the skills folders on this
 * computer, ONE list, ONE row shape (kind · name · who reads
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
  const from = filesFrom(files);
  const group = (label, aside) => '<p class="prj-reads-group">' + esc(label) + (aside ? '<span class="prj-reads-aside">' + aside + '</span>' : '') + '</p>';
  const state = (kind, w, door, about, id) => stateDoor(marker(kind, { word: w }), door || null, { word: w, about, id });
  let opened = false;
  const fileRows = noFolder
    ? [row({ id: 'file:folder', icon: 'project', title: 'Project folder', meta: 'on ' + (m.hereName || 'this ' + word),   // "not set" is the state's own word, said once (v4.21.0)
      status: state(m.folderNeed ? 'needs-you' : 'off', 'Folder not set', files[0].door, 'Project folder', 'prj-reads-folder') })]
    : files.map((f, i) => {
      const mk = fileMark(f);
      const said = [Array.isArray(f.readers) && f.readers.length ? 'read by ' + f.readers.join(', ') : '', from.when[i], mk.note].filter(Boolean);
      const git = m.pro === true ? from.git[i] : '';
      const meta = said.join(' · ');
      const routeHtml = from.own[i] ? routeMarkHtml(from.own[i]) : '';
      const opens = !f.door;
      const first = opens && !opened;
      if (opens) opened = true;
      return row({ id: opens ? 'instructions:' + f.name : 'file:' + f.name, icon: 'page', title: f.name, wrapMeta: true,
        ...(routeHtml || git ? { metaHtml: (meta ? '<span>' + esc(meta) + '</span>' : '') + routeHtml + (git ? '<span class="prj-reads-git" title="' + esc(git) + '"><span>' + esc(git) + '</span></span>' : '') } : { meta }),
        status: state(mk.kind, mk.word, f.door, f.name, 'kit-file-door-' + f.name), opens,
        ...(opens ? { targetId: first ? 'prj-agents-instructions' : 'prj-agents-instructions-' + String(f.name).replace(/[^A-Za-z0-9_-]/g, '-') } : {}) });
    });
  const skillRows = skills.map((s) => row({ id: 'skills:' + s.id, icon: 'folder', title: s.folder, meta: s.meta, wrapMeta: true,
    status: state(s.kind, s.word, s.door, s.folder, 'prj-skills-door-' + s.id) }));
  const body = (files.length ? group('Instruction files', '· in the project folder' + (from.src ? ', ' + esc(from.src) : '')) + fileRows.join('') : '')
    + (skillRows.length ? group('Skills', '· on this ' + esc(word)) + skillRows.join('') : '');
  return eyebrow(READS_TITLE, { count: (noFolder ? 1 : files.length) + skills.length, info: infoTip({ id: 'prj-skills-info', key: 'projects.harness' }),
    aside: '<span class="prj-sub">one file or folder can serve several agent harnesses</span>' })
    + card('<div class="prj-list prj-reads" id="prj-agents-reads">' + body + '</div>', READS_TITLE);
}

/**
 * ONE AGENT HARNESS'S DRAWER BODY (P7-13, mockup e1): the four checks — as
 * STATUS (separate marks, no line) when nothing is left, as the connected
 * steps RAIL when a step is (P7-15) — then one group per thing with its route
 * label and one action per line; the instruction difference folded under
 * "Your edits" / "What changed" ; what other computers' saves
 * prove; the facts.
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
  ? { ...r, extraHtml: (r.extraHtml || '') + diffFold(r.diffLabel || 'What changed', r.diff, r.diffKey, r.diffOld === true, m.domain) } : r);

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
 * Fix round B (gate #3) — THE DIFFERENCE IN ONE LINE, over the word-level runs:
 *   old block      "3 old Curator lines to replace · 2 new lines come in · your 1 line stays · the domain you added is kept"
 *   current block  "The Curator’s part is current · your 2 lines stay"
 * Counted from the SAME runs (diffLines / diffTotals); a run of the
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
 *  colourless difference (P7-8), closed. */
export function diffFold(label, diff, key, old, domain) {
  const words = wordDiff({ diff, label, old: old === true });
  if (!words) return '';
  const sum = diffSummary(diff, { old: old === true, domain });
  const body = (sum ? '<p class="prj-sub prj-diff-sum">' + esc(sum) + '</p>' : '') + words;
  // Audit m1 (never-hide): a WARNING never sits inside a closed fold — an
  // edit of the owner's that says not / never is said OUTSIDE it, quiet, in
  // both modes. V-5 (a, owner 2026-12-03): ONE line with its ONE action,
  // "Show your edits", which opens the fold below .
  const neg = old !== true && diff && Array.isArray(diff.added) && diff.added.some((x) => x && x.negation === true);
  const k = key || 'prj-diff';
  return (neg ? negationLine(k) : '') + renderFoldRows(renderFoldRow({ key: k, label, bodyHtml: body }));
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
 *   m = { files: [{name, kind, word, readers, diff, edited, git, route}], folder: {display}|null, knownCopies?: [{path, display}] }
 */
export function instructionsDrawerBody(m) {
  const out = [];
  for (const f of m.files || []) {
    const fold = f.diff ? diffFold(f.kind === 'ready' ? 'Your edits' : 'What changed', f.kind === 'ready' ? { ...f.diff, missing: [] } : f.diff, 'prj-diff-' + f.name, f.kind !== 'ready', m.domain) : '';
    out.push(drawerGroup({ label: 'Read by ' + (f.readers || []).join(', '), route: 'the project’s git', rows: [{
      // v4.18.0: the title SAYS the state once; the marker's hidden word is not said a second time.
      kind: f.kind, stateInTitle: true, title: f.name + ' · ' + (f.kind === 'ready' ? f.word : f.word === 'old' ? 'old instructions' : f.word),
      sub: [f.kind === 'ready' && f.edited ? 'The Curator’s part is current; your own lines are kept' : f.kind === 'update' ? 'The Curator’s part is older — Setup replaces it and keeps your lines outside it' : f.kind === 'needs-you' && f.word === 'old' ? 'The Curator’s part is older — Setup replaces it and keeps your lines outside it' : '', f.git].filter(Boolean).join(' · '),
      extraHtml: fold + (f.route ? routeMarkHtml(f.route, { pro: true }) : ''),
    }] }));
  }
  if (m.folder) {
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: 'ready', title: m.folder.display, sub: 'Where The Curator reads the instruction files' },
      // F63: the other folders the choice answered: a fact, no need.
      ...(Array.isArray(m.knownCopies) ? m.knownCopies : []).filter((c) => c && c.path).map((c) => ({ kind: 'off', stateInTitle: true, title: 'Another copy: ' + (c.display || c.path), sub: 'Not used for this project' }))] }));
  } else {
    out.push(drawerGroup({ label: 'Project folder', route: 'this computer only', rows: [{ kind: m.folderNeed === false ? 'off' : 'needs-you', title: 'Not set on ' + (m.hereName || 'this computer'), sub: 'Set it in Setup, so The Curator can check the instruction files' }] }));
  }
  return out.join('');
}
