// views/home/needs-near.js — PRO'S HOME: compact Needs you (three rows and a fold, v4.26.0).
//
// DOM-FREE: returns strings so the suites run it in Node. Returns two sibling divs
// (`.hn-head` and `.hn-card`) for `<aside class="wk-side">` (grid-template-rows: subgrid).

import { button } from '../../shared/button.js';
import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { notNow } from '../../shared/put-away.js';
import { isSerious } from '../../shared/needs-snooze-rule.js';
import { skeletonRows } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { whereWords, joinList, NOT_NOW, NOT_NOW_SERIOUS } from '../../shared/words.js';
import { optionButton } from '../setup/page.js';
import { setupDoor, needSaid } from '../projects/doors.js';
import {
  BRAIN_NAMES, LEVEL_TITLES, needsCount, homeClearLine, askerOf, unreadLine,
  snoozeItemOf, fmtBackDay,
} from './model.js';
import { makerName } from '../projects/continue/model.js';

/** One needs-you row's button: its kind decides the press; the first is primary. */
export function fixButton(it, pre = '') {
  const f = it.fix;
  if (f.kind === 'door') return setupDoor(f.door, { label: f.label, id: pre + 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: needSaid(it.title) });
  const attrs = { 'data-hm-act': f.kind === 'page' ? 'tasks' : f.kind, 'data-hm-key': it.key };
  if (f.kind === 'models' && f.once) attrs['data-hm-once'] = f.once;
  if (f.kind === 'send' || f.kind === 'review') attrs['data-hm-target'] = String(f.target);
  if (f.kind === 'open' || f.kind === 'fix-next' || f.kind === 'tasks' || f.kind === 'page' || f.kind === 'last' || f.kind === 'plan' || f.kind === 'idea') { attrs['data-hm-domain'] = f.target.domain; attrs['data-hm-project'] = f.target.project; }
  if (f.kind === 'last' && f.target.stream && f.target.machine) { attrs['data-hm-stream'] = f.target.stream; attrs['data-hm-machine'] = f.target.machine; if (f.target.at) attrs['data-hm-at'] = f.target.at; }
  if (f.kind === 'start') attrs['data-hm-target'] = String(f.target);
  if (f.kind === 'started') attrs['data-hm-target'] = JSON.stringify(f.target);
  if (f.kind === 'plan') attrs['data-hm-target'] = f.target.sha;
  if ((f.kind === 'tasks' || f.kind === 'page') && f.target.task) attrs['data-hm-task'] = f.target.task;
  if (f.kind === 'page' && f.target.plan) attrs['data-hm-plan'] = '1';
  if (f.kind === 'page' && f.target.held) attrs['data-hm-held'] = f.target.held;
  if (f.kind === 'asks') {
    attrs['data-hm-domain'] = f.target.domain;
    attrs['data-hm-project'] = f.target.project;
    attrs['data-hm-task'] = f.target.task;
    attrs['data-hm-href'] = f.target.url;
  }
  if (f.kind === 'pass-back') {
    attrs['data-hm-domain'] = f.target.domain;
    attrs['data-hm-project'] = f.target.project;
    attrs['data-hm-repo'] = f.target.repository || '';
    if (f.target.hasPlan === true) attrs['data-hm-has-plan'] = '1';
  }
  return button({ kind: it.primary && f.kind !== 'pass-back' ? 'primary' : 'secondary', size: 'sm', label: f.label, icon: f.kind === 'asks' ? 'ext' : undefined, paid: f.kind === 'send' && f.paid ? f.paid : undefined,
    id: pre + 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs });
}

/** What a row is about, as its icon. */
export function needIcon(it) {
  const key = String(it.key || '');
  if (it.pass || it.cls === 'asks' || it.cls === 'stuck') return 'cloud';
  if (it.brain === 'cloud') return 'phone';
  if (it.brain === 'backup' || (it.fix && it.fix.kind === 'back-up-now')) return key === 'backup:token-refused' ? 'key' : 'sync';
  if (it.brain === 'models') return 'spark';
  if (it.brain === 'team') return 'team';
  if (it.brain === 'you') return 'you';
  if (/^left:github:/.test(key)) return 'key';
  if (it.brain === 'setup') return 'key';
  if (it.merge) return 'merge';
  if (/^left:harness:/.test(key) || (it.snoozeWord && !/^left:/.test(key))) return 'harness';
  return 'project';
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const safeId = (k) => encodeURIComponent(String(k || '')).replace(/[^A-Za-z0-9_-]/g, '_');
const LEVEL_STATE = Object.freeze({ red: 'error', amber: 'needs-you', grey: 'update' });

/** Whether a row says GitHub refused a token (ordered right after red, detail never cut). */
function isRefused(it) {
  if (!it) return false;
  const key = String(it.key || '');
  if (key === 'backup:token-refused') return true;
  if (/^left:github:/.test(key) && it.stopped === true) return true;
  const sKey = (it.putItem && it.putItem.key) || snoozeItemOf(it).key || '';
  return String(sKey).startsWith('refused:');
}

/** Whether a row is a failed or stopped backup (ordered right after refused, never folds). */
function isFailedBackup(it) {
  const key = it ? String(it.key || '') : '';
  return key === 'backup:last-run-failed' || key === 'backup:merge-stopped';
}

/** A failed backup, a cost, or what a send shares is never behind a press. */
function neverFolds(it) {
  return !!it && (isFailedBackup(it) || it.brain === 'models' || !!(it.fix && it.fix.kind === 'send'));
}

/** Simple only: what stopped stands too (a team's exchange, a wrong person's change, the handoffs between computers, a start halfway), and a key in the backup. */
function stoppedWork(it) {
  return !!it && (it.cls === 'team-stopped' || it.cls === 'held-back' || it.key === 'backup:lane' || it.key === 'backup:secret-in-repo' || /^start:halfway:/.test(String(it.key || '')));
}

/**
 * Split Home's levels into the compact top list (`near`) and what sits in the fold (`rest`, `later`, `put`).
 * Order: red, refused, a failed backup, questions, merges, colleague offers, work in the cloud to bring back, the rest — each group in today's order.
 * A failed backup, a row that says a price, or a Send never folds, however many stand before it; with
 * `simple` nothing that stopped does either. PURE.
 */
export function nearOf(levels, simple = false) {
  const lv = levels || {};
  const red = Array.isArray(lv.red) ? lv.red : [];
  const amber = Array.isArray(lv.amber) ? lv.amber : [];
  const later = Array.isArray(lv.grey) ? lv.grey : [];
  const put = Array.isArray(lv.put) ? lv.put : [];

  const refused = [];
  const failedBackup = [];
  const questions = [];
  const merges = [];
  const stuck = [];
  const offers = [];
  const out = [];
  const other = [];
  const calm = [];
  for (const it of amber) {
    if (it && it.calm === true) calm.push(it);
    else if (isRefused(it)) refused.push(it);
    else if (isFailedBackup(it)) failedBackup.push(it);
    else if (it && (it.question || it.ask)) questions.push(it);
    else if (it && it.merge === true) merges.push(it);
    else if (it && it.cls === 'offer') offers.push(it);
    else if (it && it.cls === 'stuck') stuck.push(it);   // it failed: before the reminder to bring the work back and what Setup asks
    else if (it && it.pass === true) out.push(it);
    else other.push(it);
  }

  // Simple has one row for a project's merges, among the rest: the work to bring back stands under it, never above.
  const at = other.reduce((n, x, i) => (x && x.cls === 'tasks' ? i + 1 : n), 0);
  const others = other.slice(0, at).concat(out, other.slice(at));
  const ordered = red.concat(refused, failedBackup, questions, merges, stuck, offers, others, calm);
  const urgent = red.length + refused.length + failedBackup.length;
  const take = urgent >= 3 && questions.length > 0 ? urgent + 1 : Math.max(3, urgent);
  const past = ordered.slice(take);
  const stands = (x) => neverFolds(x) || (simple && stoppedWork(x));
  return { near: ordered.slice(0, take).concat(past.filter(stands)), rest: past.filter((x) => !stands(x)), later, put };
}

/** Whether a Back up now row of Needs you is in sight (in `near`, or in `rest`/`later` while the fold is open). PURE. */
export function backUpInSight(levels, ui) {
  const { near, rest, later } = nearOf(levels);
  const has = (list) => list.some((x) => !!(x && x.fix && x.fix.kind === 'back-up-now'));
  return has(near) || (!!(ui && ui.more) && (has(rest) || has(later)));
}

/** Keep an opened need open only where it is still visible; a put-off row keeps open only if opened there. PURE. */
export function syncNearUi(ui, levels, simple = false) {
  if (!ui || !levels) return ui;
  const { near, rest, later, put } = nearOf(levels, simple);
  if (ui.more && !rest.length && !later.length && !put.length) ui.more = false;
  if (ui.key) {
    const has = (list) => list.some((x) => x && x.key === ui.key);
    const keep = ui.inPut
      ? ui.more && has(put)
      : has(near) || (ui.more && (has(rest) || has(later)));
    if (!keep) { ui.key = ''; ui.inPut = false; }
  } else if (ui.inPut) {
    ui.inPut = false;
  }
  return ui;
}

/** Split an Agents' brain "<who> · <what is wrong>" title using snoozeWord. PURE. */
function splitWhoWhat(it) {
  if (!it || it.brain !== 'agents' || it.ask || it.cls === 'offer' || (it.fix && it.fix.kind === 'send')) return null;
  const word = typeof it.snoozeWord === 'string' ? it.snoozeWord.trim() : '';
  const title = String(it.title || '');
  if (!word) return null;
  const sep = ' · ' + word;
  if (!title.endsWith(sep) || title.length <= sep.length) return null;
  const who = title.slice(0, -sep.length).trim();
  return who ? { who, what: word } : null;
}

/**
 * Compact one-line sentence, small context line, and always-visible text for a row. PURE.
 * A cost, a refusal, or Send's AI-summary line is never cut at rest (`always`).
 */
export function compact(it, asker, o) {
  if (!it) return { what: '', small: '', always: '' };
  const title = String(it.title || '');
  const detail = String(it.detail || '');

  let what = title;
  let small = detail;
  let always = '';

  const split = splitWhoWhat(it);
  if (it.copy) {
    what = 'The code folder of project ' + String(it.copy.project || '') + ' exists twice';
    small = joinList(Array.isArray(it.copy.folders) ? it.copy.folders : []);
  } else if (it.ask) {
    const proj = (it.fix && it.fix.target && it.fix.target.project) || it.short || title.replace(/^Project\s+/, '');
    const who = (asker ? makerName(asker.label) + (asker.where ? ' ' + whereWords(asker.where) : '') : it.ask.id) + ' asks you';
    what = '“' + it.ask.q + '”';
    small = [proj, who, o && o.askAlso ? it.ask.also : ''].filter(Boolean).join(' · ');
  } else if (it.cls === 'offer') {
    const proj = String(it.project || (it.fix && it.fix.target && it.fix.target.project) || '');
    small = proj && detail && detail !== proj && !detail.startsWith('Project ' + proj)
      ? proj + ' · ' + detail
      : (detail || proj);
  } else if (it.fix && it.fix.kind === 'send') {
    what = it.near || title.replace(/ to send to (?:the Shared Brain )?/, ' for ');
    small = '';
    const m = /^from .+? · (.+)$/.exec(detail);
    always = m ? m[1] : detail;
  } else if (detail && ((it.setup && /^left:harness:/.test(String(it.key || ''))) || ((it.setup || /^left:project:/.test(String(it.key || ''))) && /^Project\s+(.+)$/.test(title)))) {
    // What is wrong first, whose it is under it.
    what = detail;
    small = title.replace(/^Project\s+/, '');
  } else if (split) {
    what = split.what;
    small = [split.who, detail].filter(Boolean).join(' · ');
  }

  // Cost (models) and refused rows never hide their detail behind a press.
  if ((it.brain === 'models' || isRefused(it)) && detail) {
    always = detail;
    if (small === detail) small = '';
  }

  return { what, small, always };
}

const CHECK_STATES = new Set(['passed', 'asks', 'changed', 'none']);
/** `short`: at rest an agent has its short name (Claude); the opened text and the title say which one. */
function checkStampHtml(check, short = false) {
  if (!check || typeof check !== 'object') return '';
  const st = CHECK_STATES.has(check.state) ? check.state : 'none';
  const full = typeof check.words === 'string' && check.words ? check.words : '';
  if (!full) return '';
  const txt = short && check.by ? full.replace(check.by, () => makerName(check.by)) : full;
  return '<span class="hn-check" data-check="' + st + '">'
    + markerShape(st === 'passed' ? 'ready' : 'off', 12)
    + '<span class="hn-check-txt">' + esc(txt) + '</span></span>';
}

function fullTooltip(it, asker) {
  if (it.copy) {
    const joined = joinList(Array.isArray(it.copy.folders) ? it.copy.folders : []);
    return 'The code folder of project ' + String(it.copy.project || '') + ' exists twice' + (joined ? ': ' + joined : '');
  }
  if (it.ask) {
    const over = String(it.title || '') + (asker && asker.title ? ' · ' + asker.title : '');
    const who = [(asker ? asker.label + (asker.where ? ' ' + whereWords(asker.where) : '') : it.ask.id) + ' asks you', it.ask.also].filter(Boolean).join(' · ');
    return [over, '“' + it.ask.q + '”', who].filter(Boolean).join(' · ');
  }
  return [it.title, it.detail, it.merge && it.check && it.check.words].filter(Boolean).join(' · ');
}

function fullBodyHtml(it, asker, snoozeWord, fullActsHtml = '') {
  const parts = [];
  if (it.copy) {
    const joined = joinList(Array.isArray(it.copy.folders) ? it.copy.folders : []);
    parts.push('<span class="hn-full-title">' + esc('The code folder of project ' + String(it.copy.project || '') + ' exists twice' + (joined ? ': ' + joined : '') + '.') + '</span>');
    parts.push('<span class="hn-full-detail">An agent may work in the wrong one. Keep one folder, or choose the right one in Setup.</span>');
  } else if (it.ask) {
    parts.push('<span class="hn-full-over"><span class="hn-full-title">' + esc(it.title) + '</span>' + (asker && asker.title ? ' · ' + esc(asker.title) : '') + '</span>');
    parts.push('<span class="hn-full-q">“' + esc(it.ask.q) + '”</span>');
    const who = [(asker ? asker.label + (asker.where ? ' ' + whereWords(asker.where) : '') : it.ask.id) + ' asks you', it.ask.also].filter(Boolean).join(' · ');
    if (who) parts.push('<span class="hn-full-detail">' + esc(who) + '</span>');
  } else {
    if (it.title) parts.push('<span class="hn-full-title">' + esc(it.title) + '</span>');
    if (it.detail) parts.push('<span class="hn-full-detail">' + esc(it.detail) + '</span>');
    if (it.merge && it.check && it.check.words) parts.push('<span class="hn-full-detail">' + checkStampHtml(it.check) + '</span>');
  }
  if (snoozeWord) parts.push('<span class="hn-full-snooze">' + esc(snoozeWord) + '</span>');
  if (fullActsHtml) parts.push(fullActsHtml);
  return '<div class="hn-full-body">' + parts.join('') + '</div>';
}

function signHtml(it, asker) {
  if (asker) return '<span class="hn-sign" aria-hidden="true"><span class="hm-mono">' + esc(asker.mono) + '</span></span>';
  if (it.cls === 'offer') return '<span class="hn-sign" aria-hidden="true"><span class="hn-person">' + icon('person', { size: 12 }) + '</span></span>';
  return '<span class="hn-sign" aria-hidden="true"><span class="hm-need-ic">' + icon(needIcon(it), { size: 15 }) + '</span></span>';
}

function needItemHtml(it, lv, o) {
  const asker = it.ask ? o.askerOf(it, o.presence) : null;
  const c = compact(it, asker, o);
  const sid = safeId(it.key);
  const foldId = 'hn-full-' + sid;
  const isOpen = o.openKey === it.key;
  const isMerge = it.merge === true;
  const isAsk = it.cls === 'asks' || it.cls === 'stuck';
  const isOffer = it.cls === 'offer';
  const isSplit = !!splitWhoWhat(it);
  const isPaidSend = !!(it.fix && it.fix.kind === 'send' && it.fix.paid);
  const moveActs = isOpen && it.snoozable === true && !isPaidSend;
  const hasSub = !moveActs && (isMerge || isAsk || isOffer || isSplit) && !!c.small;
  const stamp = isMerge ? checkStampHtml(it.check, true) : '';
  const putArg = Array.isArray(it.putParts) && it.putParts.length ? it.putParts : it.putItem;
  const fixHtml = fixButton({ ...it, primary: !it.calm && !it.pass && o.first === it });
  const clockHtml = !moveActs && it.snoozable ? notNow(putArg, '', { bare: true }) : '';
  const snoozeWord = !moveActs && clockHtml && it.putItem ? (isSerious(it.putItem.key) ? NOT_NOW_SERIOUS : NOT_NOW) : '';
  const fullActsHtml = moveActs ? '<span class="hn-full-acts">' + fixHtml + notNow(putArg) + '</span>' : '';
  const state = it.quiet || it.calm ? 'off' : (LEVEL_STATE[lv] || 'needs-you');

  return '<li class="hn-need' + (it.ask ? ' is-question' : '') + (isMerge ? ' is-merge' : '') + (isOffer ? ' is-offer' : '') + (isSplit ? ' is-split' : '') + (it.copy ? ' is-copy' : '') + (hasSub ? ' has-sub' : '') + '" data-need="' + esc(it.key) + '" data-level="' + esc(lv) + '" data-state="' + state + '" data-brain="' + esc(it.brain) + '"'
    + (it.setup ? ' data-opens-setup="1"' : '') + (it.snoozable ? ' data-snoozable="1"' : '') + '>'
    + signHtml(it, asker)
    + optionButton({
      cls: 'hn-what', id: 'hn-what-' + sid,
      extra: ' data-hm-act="need-open" data-hm-key="' + esc(it.key) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + foldId + '" title="' + esc(fullTooltip(it, asker)) + '"',
      inner: esc(c.what),
    })
    + (hasSub ? '<span class="hn-sub" title="' + esc(c.small) + '">' + esc(c.small) + '</span>' : '')
    + (moveActs ? '' : '<div class="hn-meta">'
      + (stamp || (!hasSub && c.small ? '<span class="hn-small" title="' + esc(c.small) + '">' + esc(c.small) + '</span>' : ''))
      + '<span class="hn-acts">' + fixHtml + clockHtml + '</span>'
    + '</div>')
    + (c.always ? '<p class="hn-always">' + esc(c.always) + '</p>' : '')
    + '<div class="wk-fold hn-full" id="' + foldId + '" data-open="' + (isOpen ? 'true' : 'false') + '"><div>' + fullBodyHtml(it, asker, snoozeWord, fullActsHtml) + '</div></div>'
    + '</li>';
}

function putItemHtml(it, o) {
  const asker = it.ask ? o.askerOf(it, o.presence) : null;
  const c = compact(it, asker, o);
  const sid = safeId(it.key);
  const foldId = 'hn-full-put-' + sid;
  const isOpen = o.openKey === it.key;
  const back = 'back ' + (o.fmtDay(it.until) || 'later');
  const small = [c.small || BRAIN_NAMES[it.brain], back].filter(Boolean).join(' · ');
  const backKeys = Array.isArray(it.putParts) && it.putParts.length ? it.putParts.map((x) => x.key) : [it.putItem.key];
  const showAgain = button({
    kind: 'secondary', size: 'sm', label: 'Show again',
    id: 'hm-unsnooze-' + sid,
    attrs: { 'data-put-back': JSON.stringify(backKeys) },
  });
  const fullBack = [BRAIN_NAMES[it.brain], back].filter(Boolean).join(' · ');

  return '<li class="hn-need hn-put-item" data-need="' + esc(it.key) + '" data-level="' + esc(it.level || 'amber') + '" data-state="off" data-brain="' + esc(it.brain) + '">'
    + signHtml(it, asker)
    + optionButton({
      cls: 'hn-what', id: 'hn-what-put-' + sid,
      extra: ' data-hm-act="need-open" data-hm-key="' + esc(it.key) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + foldId + '" title="' + esc(fullTooltip(it, asker)) + '"',
      inner: esc(c.what),
    })
    + '<div class="hn-meta">'
      + '<span class="hn-small" title="' + esc(small) + '">' + esc(small) + '</span>'
      + '<span class="hn-acts">' + showAgain + '</span>'
    + '</div>'
    + '<div class="wk-fold hn-full" id="' + foldId + '" data-open="' + (isOpen ? 'true' : 'false') + '"><div>' + fullBodyHtml(it, asker, fullBack) + '</div></div>'
    + '</li>';
}

function countHtml(level, n) {
  if (!n) return '';
  const state = level === 'red' ? 'error' : 'needs-you';
  const sr = level === 'red' ? ' can’t work' : (n === 1 ? ' needs you' : ' need you');
  return '<span class="hm-lvl-count hn-count" data-level="' + level + '">' + markerShape(state, 10) + fmtCount(n) + '<span class="visually-hidden">' + sr + '</span></span>';
}

/**
 * Compact Needs you for Pro's Home: `<div class="hn-head">…</div><div class="hn-card">…</div>`.
 * `ui` = { more: bool, key: '' | need key }.
 */
export function needsNearHtml(m, ui = {}, tools = {}) {
  if (m && m.loading) {
    return '<div class="hn-head"><h2 class="hm-sec-head">' + esc(LEVEL_TITLES.amber) + '</h2></div>'
      + '<div class="hn-card" data-tone="none" aria-busy="true"><div class="hn-sk">' + skeletonRows(1) + '<span class="visually-hidden">Reading what needs you…</span></div></div>';
  }

  const lv = (m && m.levels) || {};
  const redRows = Array.isArray(lv.red) ? lv.red : [];
  const amberRows = Array.isArray(lv.amber) ? lv.amber : [];
  const putRows = Array.isArray(lv.put) ? lv.put : [];
  const redSet = new Set(redRows);

  const redOff = putRows.filter((x) => x && x.serious && x.level === 'red');
  const amberOff = putRows.filter((x) => x && x.serious && x.level === 'amber');
  const redN = needsCount(redRows) + needsCount(redOff);
  const amberN = needsCount(amberRows) + needsCount(amberOff);

  const heading = redRows.length ? LEVEL_TITLES.red : LEVEL_TITLES.amber;
  const counts = countHtml('red', redN) + countHtml('amber', amberN);

  const { near, rest, later, put } = nearOf(lv, !!(tools && tools.simple));
  const first = near.find((it) => it && !it.calm && !it.pass) || null;
  const more = !!(ui && ui.more);
  const openKey = (ui && typeof ui.key === 'string' && ui.key) || '';
  const ctx = {
    presence: (tools && tools.presence) || (m && m.presence) || null,
    askerOf: (tools && tools.askerOf) || askerOf,
    fmtDay: (tools && tools.fmtDay) || fmtBackDay,
    askAlso: !!(tools && tools.askAlso),
    openKey,
    first,
  };
  const lvOf = (it) => (redSet.has(it) ? 'red' : (it.level || 'amber'));

  const liveAmber = amberRows.some((x) => x && !x.calm);
  const tone = redRows.length ? 'red' : liveAmber ? 'amber' : 'none';
  const any = redRows.length > 0 || amberRows.length > 0;
  const cl = any || putRows.some((x) => x && x.level !== 'grey') ? null : homeClearLine(m && m.unchecked, m && m.missing);
  const clKind = cl && (cl.kind === 'none' ? 'off' : cl.kind);
  const head = tools && tools.simple && cl ? '' : '<div class="hn-head"><h2 class="hm-sec-head">' + esc(heading) + (counts ? ' ' + counts : '') + '</h2></div>';

  const topHtml = near.length
    ? '<ul class="hn-list">' + near.map((it) => needItemHtml(it, lvOf(it), ctx)).join('') + '</ul>'
    : cl
      ? '<p class="hm-clear hn-clear" data-hm-clear="' + cl.kind + '"><span class="kit-mk kit-mk-' + clKind + '" data-state="' + clKind + '">' + markerShape(clKind) + '<span class="kit-mk-word">' + esc(cl.word) + '</span></span></p>'
      : '';

  // More line + fold (absent when rest, later, and put are all empty)
  let moreHtml = '';
  let foldHtml = '';
  if (rest.length || later.length || put.length) {
    const parts = [];
    if (rest.length) {
      const liveRest = rest.filter((x) => x && !x.calm).length;
      const calmRest = rest.length - liveRest;
      if (liveRest) parts.push(fmtCount(liveRest) + (liveRest === 1 ? ' more needs you' : ' more need you'));
      if (calmRest) parts.push(fmtCount(calmRest) + ' opened');
    }
    if (later.length) parts.push(fmtCount(later.length) + ' when you have time');
    if (put.length) {
      const soonest = put.map((x) => Date.parse(x.until)).filter(Number.isFinite).sort((a, b) => a - b)[0];
      parts.push(fmtCount(put.length) + ' put off, back ' + (ctx.fmtDay(soonest) || 'later'));
    }
    const putRed = put.some((x) => x && x.level === 'red');
    const lbl = (!more && putRed ? '<span class="hn-more-mark">' + markerShape('error', 11) + '</span>' : '') + esc(more ? 'Show fewer' : parts.join(' · '));
    moreHtml = optionButton({
      cls: 'hn-more', id: 'hn-more',
      extra: ' data-hm-act="needs-more" aria-expanded="' + (more ? 'true' : 'false') + '" aria-controls="hn-fold"',
      inner: '<span class="hn-more-lbl">' + lbl + '</span><span class="wk-chev" aria-hidden="true">' + icon('down', { size: 14 }) + '</span>',
    });

    const extraHtml = rest.length
      ? '<ul class="hn-list hn-extra">' + rest.map((it) => needItemHtml(it, lvOf(it), ctx)).join('') + '</ul>'
      : '';
    const laterHtml = (later.length || put.length)
      ? '<div class="hn-later">'
        + (later.length ? '<h3 class="hn-subhead">' + esc(LEVEL_TITLES.grey) + '</h3><ul class="hn-later-list">' + later.map((it) => needItemHtml(it, 'grey', ctx)).join('') + '</ul>' : '')
        + (put.length ? '<h3 class="hn-subhead">Put off</h3><p class="hn-put-note">Back on the day shown, sooner if something changes. What is serious stays in the number.</p><ul class="hn-later-list">' + put.map((it) => putItemHtml(it, ctx)).join('') + '</ul>' : '')
        + '</div>'
      : '';
    foldHtml = '<div class="wk-fold hn-fold" id="hn-fold" data-open="' + (more ? 'true' : 'false') + '"><div>' + extraHtml + laterHtml + '</div></div>';
  }

  const unreadHtml = m && Array.isArray(m.missing) && m.missing.length
    ? '<p class="hn-quiet" data-hm-unread data-never-pro>' + esc(unreadLine(m.missing, m.known)) + ' '
      + optionButton({ cls: 'kit-link', id: 'hn-retry', extra: ' data-hm-act="retry"', inner: esc(CHECK_AGAIN) }) + '</p>'
    : '';
  const noteHtml = m && m.note
    ? '<p class="hn-quiet"><span data-hm-note="' + esc(m.note.kind) + '" data-never-pro>' + esc(m.note.words) + '</span> '
      + optionButton({ cls: 'kit-link', id: 'hm-note', extra: ' data-hm-act="backup"', inner: esc(m.note.press) })
      + '<span class="hn-path">' + esc((m.folder || 'your knowledge folder') + ' · plain markdown, yours') + '</span></p>'
    : '';

  return head + '<div class="hn-card" data-tone="' + tone + '">' + topHtml + moreHtml + foldHtml + unreadHtml + noteHtml + '</div>';
}
