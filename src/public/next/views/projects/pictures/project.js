// views/projects/pictures/project.js — PRO'S PROJECT PAGE (v4.24.0; the owner's choice of 2026-12-23, version 2 of the drawing):
// three tabs, each saying its state while one is on another, and in them v4.22.0's pictures.
//   Handoffs (Tasks and handoffs with a plan)   what needs you · who builds what, or the last handoff and who can continue ·
//                                               handoffs over time · how it travels · with a plan the last handoff's text
//   Agents                                      agents by computers · what they follow
//   What they read                              the start, part by part, against an agent's memory
// views/memory.js loads this file when Pro is on and gives projectPage() the ONE call: `body`. Default keeps its one page
// and never loads it. DOM-FREE: strings in, strings out.

import { tabs, tabPanelAttrs } from '../../../shared/tabs.js';
import { quietLine, primaryCount } from '../../../shared/bands.js';
import { monoTile } from '../../../shared/handoff.js';
import { linkButton } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { RENAME } from '../../../shared/verbs.js';
import { fmtAgeSkew, fmtCount } from '../../../shared/format.js';
import { EARLIER_WORK, ALL_HANDOFFS } from '../../../shared/words.js';
import { ideasHtml } from '../ideas.js';
import { errorHtml, notices, needsSections, needsOf, railHtml, tasksHtml, lastHandoffHtml, keepingHtml, folderQuietHtml, flow, taken } from '../page.js';
import { isFinished } from '../tasks.js';
import { NOT_USED_WORDS } from '../../../shared/not-used.js';
import { whoBuildsHtml } from './builds.js';
import { whoCanContinueHtml } from './continue.js';
import { overTimeHtml } from './over-time.js';
import { howItTravelsHtml } from './travels.js';
import { agentsTabHtml, agentsState } from './agents-tab.js';
import { readTabHtml } from './read-tab.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const TABS = Object.freeze(['now', 'agents', 'read']);
export { overTimeModel, RANGES } from './over-time.js';

/** Under the title: this computer's name, Rename, and how many there are, which leads to Backup's connection. '' until read. */
export function computerLineHtml(c) {
  const name = c && c.thisComputer && typeof c.thisComputer.name === 'string' ? c.thisComputer.name.trim() : '';
  if (!name) return '';
  const n = 1 + (Array.isArray(c.others) ? c.others.filter((o) => o && o.name).length : 0);
  return '<p class="pp-here">' + icon('computer', { size: 14 }) + '<span>This computer: <strong>' + esc(name) + '</strong></span>'
    + linkButton({ label: RENAME, id: 'prj-rename-computer', attrs: { 'data-pp-act': 'rename', 'aria-haspopup': 'dialog', 'aria-label': RENAME + ' this computer: ' + name } })
    + (n > 1 ? linkButton({ label: fmtCount(n) + ' computers', id: 'prj-computers', attrs: { 'data-pp-act': 'computers', 'aria-label': fmtCount(n) + ' computers: open Backup' } }) : '') + '</p>';
}

/** Which tab answers a need: an agent's own setup stands in its row; what they read, there; anything else is this project's. */
function placed(m, x) {
  const plan = !!(m.tasks && m.tasks.on === true);
  const drawn = new Set(!plan && !m.rail && m.last ? (x.picks || []).filter((p) => p.kind === 'needs-you' && p.door).map((p) => p.id) : []);
  const inTable = new Set(((x.agents && x.agents.grid && x.agents.grid.rows) || []).filter((r) => r.cells && r.cells.here && r.cells.here.kind === 'needs-you').map((r) => r.id));
  const read = []; const now = [];
  // Said once: in the agent's row of the picture it stands in, and in the table of the tab Agents.
  for (const n of needsOf(m)) { if (/^kit:/.test(String(n && n.id))) read.push(n); else if (n && n.tool && drawn.has(n.tool) && inTable.has(n.tool)) continue; else now.push(n); }
  // One need, one number: what the tab Agents counts is not counted on the first tab as well.
  return { now, read, plan, nowOnly: now.filter((n) => !(n && n.tool && inTable.has(n.tool))) };
}

const sign = (mono, live) => '<span class="pp-sign' + (live ? ' is-live' : '') + '">' + monoTile(mono) + '</span>';
const needsWord = (n, one) => (n === 1 ? one + ' needs you' : one + 's need you');
/** The three tabs with their states. */
export function tabItems(m, x) {
  const p = placed(m, x);
  const t = m.tasks; const live = p.plan ? t.all.filter((k) => k.state !== 'canceled') : [];
  const done = live.filter(isFinished).length;
  const ago = x.lastAt ? fmtAgeSkew(x.lastAt, x.now) || '' : '';
  const nowWords = p.plan && live.length ? (done === live.length ? 'All ' + (t.counts && t.counts.done ? 'done' : 'merged') + (ago ? ', ' + ago : '') : fmtCount(done) + ' of ' + fmtCount(live.length) + ' ' + (t.counts && t.counts.done ? 'done' : 'merged')) : m.rail ? (m.cloudPlan && m.cloudPlan.state === 'unread' ? 'A plan to read' : 'No handoff yet') : ago ? 'Last one ' + ago : 'Reading…';
  const a = x.agents ? agentsState(x.agents) : null;
  const pic = x.reading && x.reading.picture;
  const needsNow = (m.red || []).length + p.nowOnly.length + (p.plan ? t.needs.filter((n) => !n.calm).length : 0) + (m.put || []).concat((p.plan && t.put) || []).filter((x) => x.serious).length;
  return [
    { id: 'now', label: p.plan ? 'Tasks and handoffs' : 'Handoffs', icon: p.plan ? 'project' : 'handoff', stateHtml: (x.mono && !m.rail ? sign(x.mono, x.lastLive) : '') + '<span>' + esc(nowWords) + '</span>', need: needsNow, needWord: needsWord(needsNow, 'thing') },
    { id: 'agents', label: 'Agents', icon: 'agents', stateHtml: a ? a.can.slice(0, 3).map((r) => sign(r.mono, r.cells.here.live)).join('') + '<span>' + fmtCount(a.can.length) + ' of ' + fmtCount(a.of) + ' can continue</span>' : '<span>' + (x.agents && x.agents.state === 'loading' ? 'Checking…' : x.agents && (x.agents.notUsed || []).length ? NOT_USED_WORDS.none : m.cloudPlan ? 'None on this computer yet' : 'None yet') + '</span>', need: a ? a.needs : 0, needWord: needsWord(a ? a.needs : 0, 'agent') },
    { id: 'read', label: 'What they read', icon: 'page', stateHtml: pic ? '<svg class="pp-gauge" viewBox="0 0 64 6" aria-hidden="true" focusable="false"><rect width="64" height="6" rx="3"/><rect class="is-on" width="' + Math.max(3, Math.min(64, (pic.total / pic.windowTokens) * 64)).toFixed(1) + '" height="6" rx="3"/></svg><span>' + esc(pic.share.replace('.0%', '%')) + ' of their memory</span>' : '<span>' + (x.reading && x.reading.error ? 'Not measured' : 'Measuring…') + '</span>', need: p.read.length, needWord: needsWord(p.read.length, 'thing') },
  ];
}
export const tabsOpts = (m, x) => ({ id: 'prj', label: 'This project', brain: 'agents', active: x.tab, items: tabItems(m, x) });

function nowTab(m, x, p) {
  const out = [], rHtml = m.rail && !m.rail.away ? railHtml(m.rail, taken(m) || p.plan) : '', tHtml = p.plan ? tasksHtml({ ...m, panel: { ...(m.panel || {}), draw: whoBuildsHtml } }) : '';
  const doors = (x.older ? linkButton({ label: EARLIER_WORK + ' (' + fmtCount(x.older) + ')', attrs: { 'data-kit-row-open': 'older', id: 'prj-older-open', 'aria-haspopup': 'dialog' } }) : '') + linkButton({ label: ALL_HANDOFFS, attrs: { 'data-kit-row-open': 'history', id: 'prj-history-open', 'aria-haspopup': 'dialog' } });
  out.push(needsSections([], p.now, p.plan ? m.tasks : null, { hasPrimary: taken(m) || primaryCount(rHtml + tHtml) > 0, put: m.put }), folderQuietHtml(m.folderQuiet), rHtml, tHtml);
  if (!p.plan && !m.rail) out.push(whoCanContinueHtml({ last: m.last, mono: x.mono, picks: x.picks, checking: x.checking }));
  out.push(ideasHtml(m.ideas, { primary: !taken(m) && primaryCount(out.join('')) === 0 }));
  if (!m.rail) out.push(overTimeHtml({ ...x.time, noteHtml: keepingHtml(m.keeping), footHtml: '<span class="pp-foot-r">' + doors + '</span>' }));
  out.push(howItTravelsHtml(x.travel, { domain: m.domain, project: m.project, now: x.now, live: x.live }));
  if (p.plan && !m.rail) out.push(lastHandoffHtml(m.last, { every: false }));
  return out.join('');
}

/**
 * THE ONE CALL, from page.js projectPage: everything under the head.
 *   x = { tab, now, mono, lastAt, lastLive, picks, checking, agents: prjAgentsModel(), reading: readTabHtml()'s input,
 *         time: { model, days, error, reading }, older, travel, live }
 */
export function body(m, x) {
  const p = placed(m, x);
  const tab = TABS.includes(x.tab) ? x.tab : 'now';
  // An agent that can't work, and what could not be read, stand over the tabs: on none of them is it out of sight.
  return errorHtml(m) + notices(m.notices) + needsSections(m.red || [], [], null) + tabs(tabsOpts(m, { ...x, tab }))
    + '<div class="prj-stack pp-tab"' + tabPanelAttrs('prj', tab) + '>'
    + (tab === 'now' ? nowTab(m, x, p) : tab === 'agents' ? agentsTabHtml(x.agents) : needsSections([], p.read, null) + notices(m.knowNotices) + readTabHtml(x.reading)) + '</div>'
    // The panels behind the parts are read-wire.js's: it stays mounted, its tiles are Default's.
    + '<div class="rd-slot" id="rd-slot" data-morph-owned="" hidden></div>'
    + (m.domain && m.project ? quietLine({ path: m.domain + '/state/' + (m.project === m.domain ? '' : m.project + '/') + ' · plain markdown in your knowledge folder' }) : '');
}
