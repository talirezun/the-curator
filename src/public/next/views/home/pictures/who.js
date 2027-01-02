// views/home/pictures/who.js — PRO'S HOME: "Who is working where", drawn from who-model.js (v4.26.0 frame over
// shared/live-steps.js flowLayer). DOM-FREE: returns strings. This computer first (live, from its own log), what
// connects them between, each other computer "as of its last backup" with ONLY what its saves prove.
//
// Every place is a door to the thing itself (v4.24.0): an agent opens its project, at its task; a computer opens where
// it is connected; the backup and a Shared Brain open their own page. A door is Home's own press attribute
// (data-hm-act, data-setup-door), never a second kind of control.

import { button, infoTip } from '../../../shared/button.js';
import { activityBars } from '../../../shared/viz.js';
import { fmtCount } from '../../../shared/format.js';
import { BACK_UP_NOW } from '../../../shared/verbs.js';
import { markerShape, inUseNowMark } from '../../../shared/status.js';
import { icon } from '../../../shared/icons.js';
import { flowLayer } from '../../../shared/live-steps.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { HOME_WORDS, LAST_CHECK_HOW, ORCHESTRATOR } from '../../../shared/words.js';
import { optionButton } from '../../setup/page.js';
import { backupState } from '../backup-state.js';
import { PRESENCE_WORDS, PRESENCE_LEGEND, PRESENCE_CAPS, cloudOnRight } from './who-model.js';
import { plansHtml as renderPlansHtml } from './plans.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const attrText = (a) => Object.entries(a).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
/** A place that is its own door; `goes` says where, in the hover text (unless `title` overrides it). */
const place = (attrs, goes, title) => ' role="link" tabindex="0" title="' + esc(title || 'Open ' + goes) + '"' + attrText(attrs);
const COMPUTERS = [{ 'data-hm-act': 'backup-connection' }, 'Backup › Connection'];
const SETUP = (item) => [{ 'data-setup-door': JSON.stringify(item ? { section: 'connect', item } : { section: 'connect' }) }, 'Setup'];
/** An agent's row: its project (at the task it is on), else where the agent, or its computer, is connected. */
function agentDoor(c, there, titleOverride) {
  const p = c.on || {};
  const title = titleOverride || (c.quiet ? c.quiet.title : '');
  if (p.domain && p.project) return place({ 'data-hm-act': 'open', 'data-hm-domain': p.domain, 'data-hm-project': p.project, ...(c.task ? { 'data-hm-task': c.task.id } : {}) }, 'project ' + p.project, title);
  return place(...(there ? COMPUTERS : SETUP('harness:' + c.id)), title);
}

/** The ⓘ of "Who is working where" (CONTRACT §9, `home.presence`). */
function tipOr(id) {
  return infoTip({ id, key: 'home.presence' });
}

const MONO = (label) => String(label || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const personHw = (key) => (String(key || '').startsWith('person:') ? key : 'person:' + key);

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

/** How often it asked your brain in the last 24 hours: visually-hidden words in the row, bars in a pointer/focus panel. */
function callsHtml(c) {
  if (!c.calls) return '';
  const n = c.calls.reduce((t, x) => t + x, 0);
  return '<span class="visually-hidden">' + esc(PRESENCE_WORDS.askedSr(n)) + '</span>'
    + '<span class="hm-pc-act hw-act" aria-hidden="true">' + activityBars({ label: c.label + ', calls to The Curator per hour, last 24 hours', unit: 'calls', buckets: c.calls.map((x, i) => ({ label: (c.calls.length - i) + ' h ago', n: x })), width: 120, height: 20 })
    + '<span class="hm-pc-line">' + esc(PRESENCE_WORDS.askedShort(n)) + '</span></span>';
}

/** One sentence for pointing at an agent row on this computer. */
function agentSay(c) {
  // How often it asked stands in the panel beside the row at the same moment: never twice.
  const lead = c.quiet ? c.label + ': ' + c.quiet.word
    : c.live ? c.label + ': ' + PRESENCE_LEGEND[0].word
      : c.open ? c.label + ': ' + PRESENCE_LEGEND[1].word
        : c.used ? c.label + ': ' + c.used
          : c.line ? c.label + ': ' + c.line : c.label;
  const p = c.on || {};
  const go = p.domain && p.project ? 'project ' + p.project : 'Setup';
  return lead + '. Press: ' + go;
}

/** Room for heavy work dial (20 × 12 px). Never amber. */
function dialHtml(room, { withWord = false } = {}) {
  if (!room) return '';
  const k = room.kind === 'free' || room.kind === 'busy' || room.kind === 'full' ? room.kind : 'unknown';
  const needle = k === 'unknown' ? '' : '<line class="hc-needle" x1="10" y1="11" x2="10" y2="4.5"></line>';
  const svg = '<span class="hc-dial is-' + k + '" data-hc-dial="' + k + '" role="img" aria-label="' + esc(room.label) + '" title="' + esc(room.title) + '">'
    + '<svg class="hc-dial-svg" width="20" height="12" viewBox="0 0 20 12" aria-hidden="true" focusable="false">'
    + '<path class="hc-arc" d="M 2 11 A 8 8 0 0 1 18 11"></path>' + needle + '</svg></span>';
  if (!withWord) return svg;
  return '<span class="hc-head-room">' + svg + '<span class="hm-pc-asof hc-room-word">' + esc(room.word) + '</span></span>';
}

/** Small letter tiles of an agent's open workers ("leads AG CC"). */
function helpersHtml(h) {
  if (!h || !Array.isArray(h.shown) || !h.shown.length) return '';
  return '<span class="hc-helpers" data-hc-helpers="1" title="' + esc(h.label) + '">'
    + '<span class="hm-pc-line" aria-hidden="true">' + esc(PRESENCE_WORDS.leads) + '</span>'
    + h.shown.map((x) => '<span class="hc-mini" aria-hidden="true">' + esc(x.mono) + '</span>').join('')
    + (h.more > 0 ? '<span class="hc-helpers-more" aria-hidden="true">+' + fmtCount(h.more) + '</span>' : '')
    + '<span class="visually-hidden">' + esc(h.label) + '</span>'
    + '</span>';
}

/** Failed helpers on this or another computer, shown under their leader's row. */
function failedHelpersHtml(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return list.map((f) => '<span class="hc-failed" data-hc-failed="' + esc(f.id) + '" data-k="' + esc(f.kind) + '">'
    + markerShape(f.kind, 12)
    + '<span class="hc-failed-text">'
    + esc(f.label)
    + (f.task ? ' <b>' + esc(f.task) + '</b>' : '')
    + ' · ' + esc(f.word)
    + '</span></span>').join('');
}

/** One cloud worker line inside "In the cloud". */
function cloudWorkerHtml(w) {
  const titleOverride = w.quiet
    ? w.quiet.title
    : w.titleExtra
      ? [(w.on ? 'Open project ' + w.on.project : w.label), w.titleExtra].filter(Boolean).join(' · ')
      : '';
  let mid = '';
  if (w.task) {
    const tFull = [w.task.id + (w.task.title ? ' ' + w.task.title : ''), w.word, w.task.isNew ? PRESENCE_WORDS.newSinceLooked : ''].filter(Boolean).join(' · ');
    const shape = markerShape(w.task.kind, 12);
    mid = '<span class="hm-pc-task hc-task" data-k="' + esc(w.task.kind) + '" data-task="' + esc(w.task.id) + '" title="' + esc(tFull) + '">'
      + shape + '<b>' + esc(w.task.id) + '</b>'
      + (w.task.isNew ? '<i class="wk-new" aria-hidden="true"></i><span class="visually-hidden"> (' + esc(PRESENCE_WORDS.newSinceLooked) + ')</span>' : '')
      + (w.task.title ? '<span class="hm-pc-task-t">' + esc(w.task.title) + '</span>' : '')
      + '</span>';
  } else if (w.project) {
    mid = '<span class="hm-pc-line hc-proj" title="' + esc(w.project) + '">' + esc(w.project) + '</span>';
  }
  const say = [w.label, w.task ? w.task.id : w.project, w.word].filter(Boolean).join(' · ');
  return '<li class="hm-pc-agent hc-item' + (w.quiet ? ' is-quiet' : '') + (w.still ? ' is-still' : '') + '" data-hw="' + esc('w:' + w.id) + '" data-hc-worker="' + esc(w.id) + '" data-hw-say="' + esc(say) + '"' + (w.quiet ? ' data-quiet="1"' : '') + agentDoor(w, true, titleOverride) + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(w.mono || MONO(w.label)) + '</span>'
    + '<span class="hm-pc-name">' + esc(w.label) + '</span>'
    + mid
    + '<span class="hm-pc-line hc-word">' + esc(w.word) + '</span>'
    + '</li>';
}

/** One phone/web line after cloud workers inside "In the cloud". */
function cloudPhoneHtml(r) {
  return '<li class="hm-pc-agent hc-item" data-saved="1"' + agentDoor(r, true) + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(r.mono || MONO(r.label)) + '</span>'
    + '<span class="hm-pc-name">' + esc(r.label) + '</span>'
    + '<span class="hm-pc-line hc-sub" title="' + esc(r.sub) + '">' + esc(r.sub) + '</span>'
    + (r.word ? '<span class="hm-pc-line hc-word">' + esc(r.word) + '</span>' : '')
    + '</li>';
}

/** "In the cloud" box when at least one cloud worker is present. */
function cloudBoxHtml(cloud) {
  const rows = cloud.workers.map(cloudWorkerHtml).join('') + cloud.phoneRows.map(cloudPhoneHtml).join('');
  return '<article class="hm-pc-node hw-cloud" data-computer="cloud" data-hw="pc:cloud" data-hw-say="Agents working in the cloud" aria-label="' + esc(cloud.title) + '">'
    + '<header class="hm-pc-head">' + icon('cloud', { size: 15 })
    + '<strong class="hm-pc-title" title="' + esc(cloud.title) + '">' + esc(cloud.title) + '</strong>'
    + (cloud.asOf ? '<span class="hm-pc-asof-wrap"><span class="hm-pc-asof" title="' + esc(cloud.asOf) + '">' + esc(cloud.asOf) + '</span></span>' : '')
    + '</header>'
    + '<ul class="hm-pc-agents">' + rows + '</ul>'
    + (cloud.moreLine ? '<p class="hm-pc-idle hc-more-line" data-hc-more="' + cloud.moreCount + '">' + esc(cloud.moreLine) + '</p>' : '')
    + '</article>';
}

/** One harness / chat app on this computer: a mono tile, its name, its line
 *  and state on line 2, the Claude app's chat as a quiet sub-line, its task and calls. */
function chipHtml(c) {
  const st = stateHtml(c);
  const hl = helpersHtml(c.helpers);
  const l2 = c.line || hl || st
    ? '<span class="hw-l2"><span class="hm-pc-line"' + (c.line ? ' title="' + esc(c.line) + '"' : '') + '>' + esc(c.line || '') + '</span>' + hl + st + '</span>'
    : '';
  return '<li class="hm-pc-agent' + (c.live ? ' is-live' : '') + (c.quiet ? ' is-quiet' : '') + (c.taskInBox ? ' is-task-away' : '') + '" data-hw="' + esc('a:' + c.id) + '" data-hw-say="' + esc(agentSay(c)) + '" data-presence="' + esc(c.id) + '" data-pc-state="' + esc(c.state || '') + '"' + (c.chat ? ' data-chat-app="1"' : '') + (c.quiet ? ' data-quiet="1"' : '') + agentAttr(c) + agentDoor(c) + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(c.mono || MONO(c.label)) + '</span>'
    + '<span class="hm-pc-text">' + nameHtml(c) + l2
    + (c.sub ? '<span class="hm-pc-line hm-pc-sub" data-chat-line="1">' + esc(c.sub) + '</span>' : '') + (c.taskInBox ? '' : taskHtml(c.task)) + failedHelpersHtml(c.failedHelpers) + callsHtml(c) + '</span></li>';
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
  const text = (t.verb ? t.verb + ' ' : '') + t.title;
  const full = [t.id + ' ' + text, t.word, t.isNew ? PRESENCE_WORDS.newSinceLooked : ''].filter(Boolean).join(' · ');
  return '<span class="hm-pc-task" data-k="' + esc(t.kind) + '" data-task="' + esc(t.id) + '" data-task-state="' + esc(t.state) + '" title="' + esc(full) + '">' + markerShape(t.kind, 12)
    + '<b>' + esc(t.id) + '</b>'
    + (t.isNew ? '<i class="wk-new" aria-hidden="true"></i><span class="visually-hidden"> (' + esc(PRESENCE_WORDS.newSinceLooked) + ')</span>' : '')
    + '<span class="hm-pc-task-t">' + esc(text) + '</span>'
    + '<span class="hm-pc-task-w">' + esc(t.word) + '</span></span>';
}

/** The "Your backup" card (v4.26.0, fixed 164 × 199 px): state first, two quiet lines, one button slot, foot link, tooltip. */
function backupCardHtml(m, o) {
  const c0 = m.connection;
  const st = o.backup && typeof o.backup === 'object' && o.backup.tone
    ? o.backup
    : backupState({ sync: null, missing: true, connection: m.connection, live: o.live });
  const tipText = (Array.isArray(st.tip) ? st.tip : []).map((s) => (/[.!?]$/.test(s) ? s : s + '.')).join(' ');
  const backupSay = 'Your handoffs go out with this computer’s backup' + (st.words ? ': ' + st.words : '');
  let signInner;
  if (st.num !== null && st.num !== undefined) {
    const numStr = fmtCount(st.num);
    const sizeCls = numStr.length >= 4 ? ' is-long' : numStr.length === 3 ? ' is-mid' : '';
    signInner = '<span class="hwb-num' + sizeCls + '">' + esc(numStr) + '</span>';
  } else if (st.tone === 'working' && st.busy) {
    signInner = '<span class="kit-mk kit-mk-working is-running">' + markerShape('working', 20) + '</span>';
  } else {
    signInner = markerShape(st.tone, 20);
  }
  const lines = Array.isArray(st.lines) ? st.lines : [];
  let quietHtml;
  if (lines.length === 1 && lines[0].wrap) {
    quietHtml = '<div class="hwb-quiet is-wrap"><span class="hwb-qline is-wrap">' + esc(lines[0].text) + '</span></div>';
  } else {
    const slot = (l) => {
      if (!l || !l.text) return '<span class="hwb-qline hwb-qline-empty" aria-hidden="true">&nbsp;</span>';
      const cls = 'hwb-qline' + (l.tone === 'error' ? ' is-error' : l.tone === 'needs-you' ? ' is-needs-you' : '');
      const ico = l.icon === 'curator'
        ? '<span class="hwb-qico" aria-hidden="true">' + icon('curator', { size: 11 }) + '</span>'
        : l.icon === 'error'
          ? '<span class="hwb-qico" aria-hidden="true">' + markerShape('error', 11) + '</span>'
          : '';
      return '<span class="' + cls + '">' + ico + '<span>' + esc(l.text) + '</span></span>';
    };
    quietHtml = '<div class="hwb-quiet">' + slot(lines[0]) + slot(lines[1]) + '</div>';
  }
  const actHtml = o.backUp && st.backUp && !st.busy
    ? button({ kind: 'secondary', size: 'sm', label: BACK_UP_NOW, id: 'hm-back-up-here', attrs: { 'data-hm-act': 'back-up-here' } })
    : '';
  const footHtml = c0.door
    ? '<div class="hwb-foot">' + optionButton({
        cls: 'kit-link hwb-link',
        id: 'hm-keep-in-step',
        extra: ' data-setup-door="' + esc(JSON.stringify({ section: c0.door.section, item: c0.door.item, flow: c0.door.flow })) + '"',
        inner: esc(c0.door.label),
      }) + '</div>'
    : '<div class="hwb-foot is-empty" aria-hidden="true">&nbsp;</div>';
  return '<div class="kl-place hw-backup hwb-card' + (st.busy ? ' is-busy' : '') + '" data-hw="backup" data-hw-say="' + esc(backupSay) + '" data-pc-connection="' + esc(c0.state) + '" data-hwb-state="' + esc(st.id) + '" role="group" aria-label="Your backup" tabindex="0"' + (tipText ? ' aria-describedby="hwb-tip"' : '') + '>'
    + '<div class="hwb-head">'
      + '<span class="hwb-cap"' + place({ 'data-hm-act': 'backup' }, 'Backup') + '>Your backup</span>'
      + optionButton({ cls: 'hwb-info', extra: ' aria-label="' + esc(tipText || 'Your backup') + '"', inner: icon('info', { size: 13 }) })
    + '</div>'
    + '<div class="hwb-sign is-' + esc(st.tone) + '" aria-hidden="true">' + signInner + '</div>'
    + '<div class="hwb-state">' + esc(st.words) + '</div>'
    + quietHtml
    + '<div class="hwb-act">' + actHtml + '</div>'
    + footHtml
    + (tipText ? '<span class="hwb-tip" id="hwb-tip" role="tooltip">' + esc(tipText) + '</span>' : '')
    + '<i class="hw-port" aria-hidden="true"></i>'
    + '</div>';
}

/**
 * h1 — WHO IS WORKING WHERE (C-4, C-13). This computer first (live, from its
 * own log), the backup between, each other computer "as of its last
 * backup" showing ONLY what its saves prove. m = whoModel().
 */
export function whoHtml(m, o = {}) {
  if (!m) return '';
  const hasBackup = o.backup === null ? false : !!(o.backup || m.backupConnected);
  const here = '<article class="hm-pc-node is-here hw-here" data-hw="here" data-hw-say="' + esc(m.thisComputer + ', this computer') + '" aria-label="' + esc(m.thisComputer) + ', this computer">'
    + '<i class="hw-port" aria-hidden="true"></i>'
    + '<header class="hm-pc-head">' + icon('computer', { size: 15 }) + '<strong class="hm-pc-title"' + place(...SETUP()) + '>' + esc(m.thisComputer) + '</strong>'
    + '<span class="hm-pc-tag">' + esc(PRESENCE_WORDS.thisComputer) + '</span>'
    + (m.crew && m.crew.roomHere ? dialHtml(m.crew.roomHere, { withWord: true }) : '')
    + '<span class="hm-pc-asof">' + esc(PRESENCE_WORDS.live) + '</span></header>'
    + '<div class="hw-inside"><div class="hw-agents">'
    + (m.chips.length ? '<ul class="hm-pc-agents">' + m.chips.map(chipHtml).join('') + '</ul>'
      : '<p class="hm-pc-empty">' + esc(m.moreLine ? PRESENCE_WORDS.noneNow : PRESENCE_WORDS.none14) + '</p>')
    // v4.21.0 (scale): the harnesses not active now are ONE line, never a row each.
    + (m.moreLine ? '<p class="hm-pc-idle" data-pc-more="1"' + place(...SETUP()) + '>' + esc(m.moreLine) + '</p>' : '')
    + (m.idleLine ? '<p class="hm-pc-idle">' + esc(m.idleLine) + '</p>' : '')
    + '</div>'
    + '<div class="kl-place hw-cur" data-hw="cur" data-hw-say="What your agents read and save on this computer goes through here"' + place(...SETUP()) + '>'
    + icon('curator', { size: 24 }) + '<b>The Curator</b></div></div></article>';
  // With a task on line 2, the rest of its line (which computer, "open at that backup") stands beside the project.
  const line1 = (s) => { const t = [s.proj, s.task && !s.taskInBox ? s.rest : ''].filter(Boolean).join(' · '); return t ? '<span class="hm-pc-line" title="' + esc(t) + '">' + esc(t) + '</span>' : ''; };
  // Two-line rows elsewhere: line 1 name + tag + project, line 2 task or the rest of its line.
  const savesHtml = (list) => '<ul class="hm-pc-agents">' + list.map((s) => '<li class="hm-pc-agent' + (s.quiet ? ' is-quiet' : '') + '" data-saved="1"' + (s.open ? ' data-open-at-backup="1"' : '') + (s.quiet ? ' data-quiet="1"' : '') + agentAttr(s) + agentDoor(s, true) + '><span class="hm-pc-mono" aria-hidden="true">' + esc(s.mono || MONO(s.label)) + '</span>'
    + '<span class="hm-pc-text"><span class="hw-o1">' + nameHtml(s) + line1(s) + helpersHtml(s.helpers) + '</span>'
    + (s.task && !s.taskInBox ? taskHtml(s.task) : s.rest ? '<span class="hm-pc-line" title="' + esc(s.rest) + '">' + esc(s.rest) + '</span>' : !s.proj && s.line ? '<span class="hm-pc-line" title="' + esc(s.line) + '">' + esc(s.line) + '</span>' : '')
    + failedHelpersHtml(s.failedHelpers)
    + '</span></li>').join('') + '</ul>';
  // ONE node shape for a computer, Claude & ChatGPT and a person: its icon, its name, when it was last heard from.
  const node = (c, o2) => '<article class="hm-pc-node' + (o2.cls ? ' ' + o2.cls : '') + '" ' + o2.attr + ' aria-label="' + esc(c.name) + '">'
    + '<header class="hm-pc-head' + (c.asOfUnknown ? ' is-asof-unknown' : '') + '">' + icon(o2.icon, { size: 15 }) + '<strong class="hm-pc-title"' + (o2.icon === 'computer' ? ' role="link" tabindex="0" title="' + esc(c.name + ' · Open Backup › Connection') + '"' + attrText(COMPUTERS[0]) : ' title="' + esc(c.name) + '"') + '>' + esc(c.name) + '</strong>'
    + (c.room ? dialHtml(c.room) : '')
    + (c.asOf ? '<span class="hm-pc-asof-wrap' + (c.lane ? ' hm-pc-instep' : '') + '">' + (c.lane ? icon('curator', { size: 13 }) : '') + '<span class="hm-pc-asof" title="' + esc(c.asOf) + '">' + esc(c.asOf) + '</span>'
      + o2.tip + '</span>' : '') + '</header>'
    + (c.saves.length ? savesHtml(c.saves) : c.known === false ? '' : '<p class="hm-pc-empty">' + esc(PRESENCE_WORDS.noSaveThere) + '</p>')
    + (c.hint && c.known === false ? '<p class="hm-pc-idle" data-hm-unconfirmed="1">' + esc(c.hint) + '</p>' : '')
    + (c.hint && c.known !== false ? '<p class="hm-pc-idle" data-hm-unnamed="1">' + esc(c.hint) + '</p>' : '')
    + (c.auto ? '<p class="hm-pc-idle hm-pc-auto" data-hm-auto-there="1">' + esc(c.auto) + '</p>' : '')
    + '</article>';
  // v4.21.0 (scale): at most PRESENCE_CAPS.computers boxes; the rest are ONE line of names.
  const pcs = m.others.filter((c) => !c.cloud);
  const clouds = m.others.filter((c) => c.cloud);
  const cloudHtml = m.crew && m.crew.cloud
    ? cloudBoxHtml(m.crew.cloud)
    : clouds.map((c) => node(c, {
        cls: 'hw-cloud',
        attr: 'data-computer="' + esc(c.key || '') + '" data-hw="' + esc('pc:' + (c.key || 'cloud')) + '" data-hw-say="What you saved from the phone or the web"',
        icon: 'cloud', tip: '',
      })).join('');
  const restPcs = pcs.slice(PRESENCE_CAPS.computers);
  const morePcs = restPcs.length ? '<p class="hm-pc-idle" data-pc-more-computers="' + restPcs.length + '"' + place(...COMPUTERS) + '>' + esc('+' + restPcs.length + ' more ' + (restPcs.length === 1 ? 'computer' : 'computers') + ' · ' + restPcs.map((c) => c.name).join(', ')) + '</p>' : '';
  const computers = pcs.slice(0, PRESENCE_CAPS.computers).map((c, i) => node(c, {
    attr: 'data-computer="' + esc(c.key || '') + '" data-hw="' + esc('pc:' + (c.key || '')) + '" data-hw-say="' + esc(c.asOf ? 'What it saved came here, ' + c.asOf : 'What it saved came here') + '"',
    icon: 'computer',
    tip: infoTip({ id: 'hm-pc-info-' + i, key: 'home.other-computer', detail: m.connection.state === 'off' ? undefined : LAST_CHECK_HOW }),
  })).join('');
  const smallLine = (t, mk, cls = '') => '<small' + (mk || cls ? ' class="' + [cls, mk ? 'hm-pc-link-lane' : ''].filter(Boolean).join(' ') + '"' : '') + '>' + (mk ? icon('curator', { size: 13 }) : '') + esc(t) + '</small>';
  const backupPlace = hasBackup ? backupCardHtml(m, o) : '';
  const teamPlace = (t) => '<div class="kl-place hw-backup hw-team" data-hw="' + esc('team:' + t.key) + '" data-hw-say="Your team’s changes travel here" data-pc-team="1">'
    + icon('team', { size: 24 })
    + '<b' + place({ 'data-hm-act': 'team-brain', 'data-hm-target': t.key }, 'Team’s brain') + '>' + esc(t.title) + '</b>'
    + smallLine(HOME_WORDS.teamBoxDetail)
    + (t.repo ? smallLine('GitHub · ' + t.repo) : '')
    + (t.checked ? smallLine(t.checked, true) : '')
    + '<i class="hw-port" aria-hidden="true"></i>'
    + '</div>';
  const route = (placeHtml, nodes, key) => '<div class="hw-route"' + (key ? ' data-pc-route="' + esc(key) + '"' : ' data-pc-route') + '>' + placeHtml + (nodes ? '<div class="hw-others">' + nodes + '</div>' : '') + '</div>';
  let at = 0;
  // v4.27.0: while no other computer and no colleague stands on the right, the cloud takes that place.
  const cloudRight = cloudOnRight(m);
  const mainRoute = backupPlace || computers || cloudRight ? route(backupPlace, computers + morePcs + (cloudRight ? cloudHtml : '')) : '';
  const routes = mainRoute + m.teamRoutes.map((t) => route(
    t.known ? teamPlace(t) : '',
    t.people.map((x) => node(x, {
      attr: 'data-person="' + esc(x.key) + '" data-hw="' + esc(personHw(x.key)) + '" data-hw-say="' + esc(x.asOf ? 'What this person sent, ' + x.asOf : 'What this person sent') + '"',
      icon: 'person',
      tip: infoTip({ id: 'hm-pp-info-' + at++, key: 'home.other-person' }),
    })).join(''), t.key)).join('');
  const plansHtml = o.plansHtml !== undefined ? o.plansHtml : (m.crew && m.crew.plans ? renderPlansHtml(m.crew.plans) : '');
  return '<section class="hm-presence" aria-labelledby="hm-presence-h">'
    + '<div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-presence-h">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info')
    + '</div>'
    + '<div class="hm-pc-map hw-map' + (routes ? '' : ' is-alone') + (cloudRight ? ' is-cloud-right' : '') + (cloudRight && !backupPlace ? ' is-pair' : '') + (m.hasTasks ? ' has-tasks' : '') + '">'
    + flowLayer()
    + '<div class="hw-left">' + here + (cloudRight ? '' : cloudHtml) + '</div>'
    + (routes ? '<div class="hw-routes">' + routes + '</div>' : '')
    + '<div class="hw-foot">' + plansHtml + '<p class="hw-say" aria-live="off"></p></div>'
    + '</div></section>';
}

/** The presence picture's place while Home reads (no layout shift on arrival). */
export function whoWait() {
  return '<section class="hm-presence" aria-busy="true"><div class="hm-sec-bar"><h2 class="hm-sec-head">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info') + '</div>'
    + '<div class="hm-pc-map hw-map hm-pc-wait">' + skeletonRows(3) + '<span class="visually-hidden">Reading who is working where…</span><div class="hw-foot"><p class="hw-say" aria-live="off"></p></div></div></section>';
}
