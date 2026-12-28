// views/home/pictures/who.js — PRO'S HOME: "Who is working where", drawn from who-model.js (v4.22.0's markup; back in
// v4.24.0). DOM-FREE: returns strings. This computer first (live, from its own log), what connects them between, each
// other computer "as of its last backup" with ONLY what its saves prove.
//
// Every place is a door to the thing itself (v4.24.0; before, only the one button was): an agent opens its project, at
// its task; a computer opens where it is connected; the backup and a Shared Brain open their own page. A door is
// Home's own press attribute (data-hm-act, data-setup-door), never a second kind of control.

import { button, infoTip } from '../../../shared/button.js';
import { activityBars } from '../../../shared/viz.js';
import { fmtCount } from '../../../shared/format.js';
import { BACK_UP_NOW } from '../../../shared/verbs.js';
import { markerShape, inUseNowMark } from '../../../shared/status.js';
import { icon } from '../../../shared/icons.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { setupDoor } from '../../projects/doors.js';
import { KEPT_IN_STEP, HOME_WORDS, HOME_U3, LAST_CHECK_HOW, ORCHESTRATOR } from '../../../shared/words.js';
import { PRESENCE_WORDS, PRESENCE_LEGEND, PRESENCE_CAPS } from './who-model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const attrText = (a) => Object.entries(a).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
/** A place that is its own door; `goes` says where, in the hover text. */
const place = (attrs, goes) => ' role="link" tabindex="0" title="' + esc('Open ' + goes) + '"' + attrText(attrs);
const COMPUTERS = [{ 'data-hm-act': 'backup-connection' }, 'Backup › Connection'];
const SETUP = (item) => [{ 'data-setup-door': JSON.stringify(item ? { section: 'connect', item } : { section: 'connect' }) }, 'Setup'];
/** An agent's row: its project (at the task it is on), else where the agent, or its computer, is connected. */
function agentDoor(c, there) {
  const p = c.on || {};
  if (p.domain && p.project) return place({ 'data-hm-act': 'open', 'data-hm-domain': p.domain, 'data-hm-project': p.project, ...(c.task ? { 'data-hm-task': c.task.id } : {}) }, 'project ' + p.project);
  return place(...(there ? COMPUTERS : SETUP('harness:' + c.id)));
}

/** The ⓘ of "Who is working where" (CONTRACT §9, `home.presence`). */
function tipOr(id) {
  return infoTip({ id, key: 'home.presence' });
}

const MONO = (label) => String(label || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

/** "○ open now" — the off ring in the neutral grey, the live word beside it
 *  (v4.13.0, N-4: its connection runs here, it is not asking yet). */
function openNowMark() {
  return '<span class="kit-mk kit-mk-off hm-mk-open" data-state="off" data-open="1">' + markerShape('off', 12)
    + '<span class="kit-mk-word">' + esc(PRESENCE_LEGEND[1].word) + '</span></span>';
}
/** A row's state on the right: ● in use now · ○ open now · used ‹age›. */
function stateHtml(c) {
  if (c.live) return '<span class="hm-pc-state">' + inUseNowMark() + '</span>';
  if (c.open) return '<span class="hm-pc-state">' + openNowMark() + '</span>';
  return c.used ? '<span class="hm-pc-state hm-pc-used" data-used="1">' + esc(c.used) + '</span>' : '';
}

/** How often it asked your brain in the last 24 hours, one bar an hour: reading, which no save shows. */
function callsHtml(c) {
  if (!c.calls) return '';
  const n = c.calls.reduce((t, x) => t + x, 0);
  return '<span class="hm-pc-act">' + activityBars({ label: c.label + ', calls to The Curator per hour, last 24 hours', unit: 'calls', buckets: c.calls.map((x, i) => ({ label: (c.calls.length - i) + ' h ago', n: x })), width: 118, height: 14 })
    + '<span class="hm-pc-line">' + esc('asked ' + fmtCount(n) + '× in 24 h') + '</span></span>';
}
/** One harness / chat app on this computer: a mono tile, its name, its line
 *  (place · project · what its saves prove), the Claude app's chat as a quiet
 *  sub-line, and its state (v4.13.0 m1). */
function chipHtml(c) {
  return '<li class="hm-pc-agent' + (c.live ? ' is-live' : '') + '" data-presence="' + esc(c.id) + '" data-pc-state="' + esc(c.state || '') + '"' + (c.chat ? ' data-chat-app="1"' : '') + agentAttr(c) + agentDoor(c) + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(c.mono || MONO(c.label)) + '</span>'
    + '<span class="hm-pc-text">' + nameHtml(c) + (c.line ? '<span class="hm-pc-line">' + esc(c.line) + '</span>' : '')
    + (c.sub ? '<span class="hm-pc-line hm-pc-sub" data-chat-line="1">' + esc(c.sub) + '</span>' : '') + taskHtml(c.task) + callsHtml(c) + '</span>'
    + stateHtml(c) + '</li>';
}

// ── v4.18.0 (contract §7, §8; pictures 01, 01b, 01c) ─────────────────────
/** The agent a row draws (`<scope>/<machine>`), so a travelling task finds it. */
function agentAttr(c) {
  return ' data-pc-agent="' + esc(c.agent || '') + '" data-pc-harness="' + esc(c.id || '') + '"';
}
/** The name, and the ONE neutral Orchestrator tag (the "this computer" tag's part; never a marker, never a colour). */
function nameHtml(c) {
  return '<span class="hm-pc-name">' + esc(c.label) + (c.orch ? ' <span class="hm-pc-tag hm-pc-orch" data-pc-orch="1">' + esc(ORCHESTRATOR) + '</span>' : '') + '</span>';
}
/** The task an agent is on: its state's shape, its id, its title, its state word. One line. */
export function taskHtml(t) {
  if (!t) return '';
  return '<span class="hm-pc-task" data-k="' + esc(t.kind) + '" data-task="' + esc(t.id) + '" data-task-state="' + esc(t.state) + '">' + markerShape(t.kind, 12)
    + '<b>' + esc(t.id) + '</b><span class="hm-pc-task-t">' + esc((t.verb ? t.verb + ' ' : '') + t.title) + '</span>'
    + '<span class="hm-pc-task-w">' + esc(t.word) + '</span></span>';
}

/** The legend under the picture (m1): each live word once, with its meaning. */
function legendHtml(m) {
  const mk = (st) => (st === 'in-use-now' ? markerShape('waiting', 10) : st === 'open-now' ? markerShape('off', 10) : '');
  const t = m && m.legendTask;
  // v4.18.0 (picture 01): while orchestration is on, the legend says what the picture shows —
  // in use now, a task line, kept in step — and nothing else.
  const items = t ? PRESENCE_LEGEND.filter((x) => x.state === 'in-use-now') : PRESENCE_LEGEND;
  return '<p class="hm-pc-legend" data-pc-legend="1">' + items.map((x) => '<span class="hm-pc-legend-item">' + mk(x.state)
    + '<strong>' + esc(x.word) + '</strong> <span>' + esc(x.means) + '</span></span>').join('')
    // v4.18.0: a task line, explained with a REAL one on screen; the lane's word when a computer is kept in step.
    + (t ? '<span class="hm-pc-legend-item" data-pc-legend-task="1">' + markerShape(t.kind, 10) + '<strong>' + esc(t.id) + '</strong> <span>the task an agent is on</span></span>' : '')
    + (m && m.lane ? '<span class="hm-pc-legend-item" data-pc-legend-lane="1">' + icon('curator', { size: 13 }) + '<strong>' + esc(KEPT_IN_STEP) + '</strong> <span>arrives from your other computer within about 2 min, while The Curator is open there</span></span>' : '')
    + '</p>';
}

/**
 * h1 — WHO IS WORKING WHERE (C-4, C-13). This computer first (live, from its
 * own log), the backup between, each other computer "as of its last
 * backup" showing ONLY what its saves prove. m = whoModel().
 */
export function whoHtml(m, o = {}) {
  if (!m) return '';
  const here = '<article class="hm-pc-node is-here" aria-label="' + esc(m.thisComputer) + ', this computer">'
    + '<header class="hm-pc-head">' + icon('computer', { size: 15 }) + '<strong class="hm-pc-title"' + place(...SETUP()) + '>' + esc(m.thisComputer) + '</strong>'
    + '<span class="hm-pc-tag">' + esc(PRESENCE_WORDS.thisComputer) + '</span><span class="hm-pc-asof">' + esc(PRESENCE_WORDS.live) + '</span></header>'
    + (m.chips.length ? '<ul class="hm-pc-agents">' + m.chips.map(chipHtml).join('') + '</ul>'
      : '<p class="hm-pc-empty">No agent harness has used The Curator here in the last 14 days.</p>')
    // v4.21.0 (scale): the harnesses not active now are ONE line, never a row each.
    + (m.moreLine ? '<p class="hm-pc-idle" data-pc-more="1"' + place(...SETUP()) + '>' + esc(m.moreLine) + '</p>' : '')
    + (m.idleLine ? '<p class="hm-pc-idle">' + esc(m.idleLine) + '</p>' : '')
    // E2 (fix round 2): the log's reach is the presence ⓘ's, never a footnote here.
    + '</article>';
  // Screen note C6 (v4.12.0): "we only know what it saved" is the node's ⓘ
  // (home.other-computer), not a line of prose under it.
  const savesHtml = (list) => '<ul class="hm-pc-agents">' + list.map((s) => '<li class="hm-pc-agent" data-saved="1"' + (s.open ? ' data-open-at-backup="1"' : '') + agentAttr(s) + agentDoor(s, true) + '><span class="hm-pc-mono" aria-hidden="true">' + esc(s.mono || MONO(s.label)) + '</span>'
    + '<span class="hm-pc-text">' + nameHtml(s) + '<span class="hm-pc-line">' + esc(s.line) + '</span>' + taskHtml(s.task) + '</span></li>').join('') + '</ul>';
  // ONE node shape for a computer and a person (picture 09): its icon, its name, when it was last heard from.
  const node = (c, o2) => '<article class="hm-pc-node" ' + o2.attr + ' aria-label="' + esc(c.name) + '">'
    // v4.12.1 (owner F2): the ⓘ is held WITH its "as of" words (one group that
    // does not break), so it never wraps onto a line of its own.
    + '<header class="hm-pc-head">' + icon(o2.icon, { size: 15 }) + '<strong class="hm-pc-title"' + (o2.icon === 'computer' ? place(...COMPUTERS) : '') + '>' + esc(c.name) + '</strong>'
    + (c.asOf ? '<span class="hm-pc-asof-wrap' + (c.lane ? ' hm-pc-instep' : '') + '">' + (c.lane ? icon('curator', { size: 13 }) : '') + '<span class="hm-pc-asof">' + esc(c.asOf) + '</span>'
      + o2.tip + '</span>' : '') + '</header>'
    + (c.saves.length ? savesHtml(c.saves) : c.known === false ? '' : '<p class="hm-pc-empty">' + esc(PRESENCE_WORDS.noSaveThere) + '</p>')
    // v4.19.0 (F7): a computer nobody named says what to do about it.
    + (c.hint && c.known === false ? '<p class="hm-pc-idle" data-hm-unconfirmed="1">' + esc(c.hint) + '</p>' : '')
    + (c.hint && c.known !== false ? '<p class="hm-pc-idle" data-hm-unnamed="1">' + esc(c.hint) + '</p>' : '')
    // N-5: that computer's own setting, as of its backup — never "live".
    + (c.auto ? '<p class="hm-pc-idle hm-pc-auto" data-hm-auto-there="1">' + esc(c.auto) + '</p>' : '')
    + '</article>';
  // v4.21.0 (scale): at most PRESENCE_CAPS.computers boxes; the rest are ONE line of names.
  const pcs = m.others.filter((c) => !c.cloud);   // Claude & ChatGPT is no computer: its box has a cloud, and takes no computer's place
  const restPcs = pcs.slice(PRESENCE_CAPS.computers);
  const morePcs = restPcs.length ? '<p class="hm-pc-idle" data-pc-more-computers="' + restPcs.length + '"' + place(...COMPUTERS) + '>' + esc('+' + restPcs.length + ' more ' + (restPcs.length === 1 ? 'computer' : 'computers') + ' · ' + restPcs.map((c) => c.name).join(', ')) + '</p>' : '';
  const computers = pcs.slice(0, PRESENCE_CAPS.computers).concat(m.others.filter((c) => c.cloud)).map((c, i) => node(c, { attr: 'data-computer="' + esc(c.key || '') + '"', icon: c.cloud ? 'cloud' : 'computer', // While the lane is on its time is a last CHANGE, which can be old: the ⓘ says how it catches up.
    tip: c.cloud ? '' : infoTip({ id: 'hm-pc-info-' + i, key: 'home.other-computer', detail: m.connection.state === 'off' ? undefined : LAST_CHECK_HOW }) })).join('');
  const line = (t, mk) => '<span class="hm-pc-line' + (mk ? ' hm-pc-link-lane' : '') + '">' + (mk ? icon('curator', { size: 13 }) : '') + esc(t) + '</span>';
  const linkNode = (ic, title, lines, door, attr = '', busy = false) => '<div class="hm-pc-link"' + attr + '><span class="hm-pc-link-node' + (busy ? ' is-busy' : '') + '">' + icon(ic, { size: 14 }) + '<span><strong' + place(...door) + '>' + esc(title) + '</strong>' + lines + '</span></span></div>';
  // v4.19.0 (pictures 01, 09): each way to travel stands beside what travels on it. Your backup: where it
  // is, how the connection stands (shared/arrivals.js) and, while it is off, the ONE door to keeping the
  // computers in step. While it is stopped its sentence is the Needs-you row's, so the node only says that it is.
  const c0 = m.connection;
  const link = m.backupConnected || o.link
    ? linkNode('sync', 'Your backup', (o.link ? line(o.link.where) + (o.live && o.live.words ? line(o.live.words) : o.link.when ? line(o.link.when) : '') + (o.link.auto ? line(o.link.auto) : '') : '') + line(c0.state === 'stopped' ? HOME_U3.nodeStopped : c0.node, c0.state !== 'off' && c0.state !== 'stopped')
      + (o.backUp && o.link && o.link.waits && !(o.live && o.live.going) ? '<span class="hm-pc-door">' + button({ kind: 'secondary', size: 'sm', label: BACK_UP_NOW, id: 'hm-back-up-here', attrs: { 'data-hm-act': 'back-up-here' } }) + '</span>' : '')
      + (c0.door ? '<span class="hm-pc-door">' + setupDoor({ section: c0.door.section, item: c0.door.item, flow: c0.door.flow }, { id: 'hm-keep-in-step', label: c0.door.label }) + '</span>' : ''), [{ 'data-hm-act': 'backup' }, 'Backup'], ' data-pc-connection="' + esc(c0.state) + '"', !!(o.live && o.live.going)) : '';
  const route = (linkHtml, nodes, key) => '<div class="hm-pc-route"' + (key ? ' data-pc-route="' + esc(key) + '"' : '') + '>' + linkHtml + '<div class="hm-pc-others">' + nodes + '</div></div>';
  let at = 0;
  const routes = (computers ? route(link, computers + morePcs) : '') + m.teamRoutes.map((t) => route(
    t.known ? linkNode('team', t.title, line(HOME_WORDS.teamBoxDetail) + (t.repo ? line('GitHub · ' + t.repo) : '') + (t.checked ? line(t.checked, true) : ''), [{ 'data-hm-act': 'team-brain', 'data-hm-target': t.key }, 'Team’s brain'], ' data-pc-team="1"') : '',
    t.people.map((x) => node(x, { attr: 'data-person="' + esc(x.key) + '"', icon: 'person', tip: infoTip({ id: 'hm-pp-info-' + at++, key: 'home.other-person' }) })).join(''), t.key)).join('');
  return '<section class="hm-presence" aria-labelledby="hm-presence-h">'
    + '<div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-presence-h">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info')
    // v4.19.0 (F3): no line at the right: every head says "live", "as of …" or "last change …" itself.
    + '</div>'
    // v4.18.0 (§7, §8): ONE wire layer under the nodes (drawn from the real boxes by
    // motion.js); a travelling task is a token over it, only on a real event.
    + '<div class="hm-pc-map' + (routes ? '' : ' is-alone') + (m.hasTasks ? ' has-tasks' : '') + '">'
    + (routes ? '<svg class="hm-pc-wires" aria-hidden="true" focusable="false"></svg>' : '')
    + here + (routes ? '<div class="hm-pc-routes">' + routes + '</div>' : '') + legendHtml(m) + '</div></section>';
}

/** The presence picture's place while Home reads (no layout shift on arrival). */
export function whoWait() {
  return '<section class="hm-presence" aria-busy="true"><div class="hm-sec-bar"><h2 class="hm-sec-head">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info') + '</div>'
    + '<div class="hm-pc-map hm-pc-wait">' + skeletonRows(3) + '<span class="visually-hidden">Reading who is working where…</span>' + legendHtml(null) + '</div></section>';
}

