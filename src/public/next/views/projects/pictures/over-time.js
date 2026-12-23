// views/projects/pictures/over-time.js — PRO'S PROJECT PAGE: HANDOFFS OVER TIME (v4.20.0 to v4.22.0; back in v4.24.0,
// owner 2026-12-23). One line per real agent and computer (shared/agent-rows.js: never one per old save name), or per
// person in a Team project; every save a dot one can press, with its task's number; a merge GitHub reports beside them.
//
// WHAT IS KNOWN ABOUT WHOM. Your own agents: every save (GET …/saves). Another person: the newest report per task and
// nothing else, and their line says so. A merge: GitHub's time, when it was asked.
//
// DOM-FREE. It reads nothing: the page gives it the saves it holds.

import { infoTip } from '../../../shared/button.js';
import { agentRows } from '../../../shared/agent-rows.js';
import { fmtCount } from '../../../shared/format.js';
import { filterChip } from '../../../shared/labels.js';
import { monogram, saveWho, savesOf, dayLabel } from '../model.js';
import { clockOf, dayOf, dayStartOf, shortAt } from '../moments.js';
import { relay } from './relay.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const DAY = 86400e3; const HOUR = 3600e3;

/** The ranges: the day first. */
export const RANGES = Object.freeze([{ days: 1, label: 'Today' }, { days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 'all', label: 'All' }]);

/** The agent harness behind another person's report, by the name their own agents have. */
const harnessIdOf = (p, from) => { const who = arr(p.team && p.team.people).find((x) => x.person === from.person); const a = who && arr(who.agents).find((x) => x.label === from.agent); return a ? a.id : null; };

/** What a save is about, under its dot: "Plan 3", "T-004", "T-004 +1". */
export function capOf(s) {
  if (s.kind === 'spec') return Number.isInteger(s.version) ? 'Plan ' + s.version : 'Plan';
  const ids = [...new Set(arr(s.tasks).map((t) => t && t.id).filter(Boolean))];
  return ids.length ? ids[0] + (ids.length > 1 ? ' +' + (ids.length - 1) : '') : '';
}

/** The time marks: hours within a day, days within a month, else the first of each month. */
export function marksOf(from, now) {
  const out = []; const span = now - from;
  if (span <= 30 * HOUR) {
    const step = span <= 8 * HOUR ? 1 : span <= 16 * HOUR ? 2 : 4;
    const d = new Date(from); d.setMinutes(0, 0, 0);
    for (let t = d.getTime() + HOUR; t < now - span * 0.04; t += HOUR) if (new Date(t).getHours() % step === 0) out.push({ at: t, label: clockOf(t) });
  } else {
    const step = span <= 9 * DAY ? 1 : span <= 45 * DAY ? 7 : 30;
    for (let t = dayStartOf(from + DAY), k = 0; t < now - DAY / 4 && k < 14; k++) {
      const d = new Date(t);
      out.push({ at: t, label: dayLabel(t).replace(/ \w+$/, step === 1 ? '' : '$&') });
      t = step === 30 ? new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() : new Date(d.getFullYear(), d.getMonth(), d.getDate() + step).getTime();
    }
  }
  return out.concat([{ at: now, label: 'now' }]);
}

/** A project without a plan: the same picture over its saves alone. */
const NO_PLAN = (now) => ({ now, m: { orchestrator: null, all: [] }, held: {}, rows: [], tasks: [], tm: null, past: null, resp: {} });

/**
 * THE TIME LINE. `p` = the panel of a project with a plan (panel.js panelModel), null without one.
 *   o = { saves: GET …/saves (null while it is read), days: 1|7|30|'all', machineName, isHere, hereName, keptFrom }
 * → { label, days, lanes, saves, byKey, from, now, ticks, moment, keptFrom, partial } or null without a lane
 * A key "t:T-017" is a task (another person's report, a merge): its press opens the task. Any other is a save.
 */
export function overTimeModel(p0, o = {}) {
  const p = p0 || NO_PLAN(Number.isFinite(o.now) ? o.now : Date.now());
  const now = p.now;
  const r = savesOf(o.saves);
  const nameOf = typeof o.machineName === 'function' ? o.machineName : (x) => x;
  const isHere = typeof o.isHere === 'function' ? o.isHere : () => false;
  const own = (r ? r.saves : []).filter((s) => s && Number.isFinite(Date.parse(s.at))).map((s) => ({ ...s, ms: Math.min(Date.parse(s.at), now) }));
  const orch = p.m.orchestrator;
  const agentOfSave = (s) => str(s.stream) + '/' + str(s.machine);
  const lanes = []; const all = [];
  const wantRow = p.held.person && p.held.person !== 'none' ? p.held.person : '';
  const rowsById = new Map(p.rows.map((x) => [x.id, x]));
  if (p.tm) {
    for (const x of p.rows) if (!wantRow || x.id === wantRow) lanes.push({ id: x.id, name: x.name, sub: x.you ? x.asOf.replace(/^from your saves$/, 'your agents') : o.width < 560 ? 'latest only' : 'latest save per task' });
    const me = p.rows.find((x) => x.you);
    if (me) for (const s of own) all.push({ lane: me.id, at: s.ms, s });
    // Another person: only their newest report of each task.
    for (const t of arr(p.resp.tasks)) {
      const f = t && t.teamReport; const row = f && f.from ? rowsById.get('p' + f.from.person) : null;
      const at = f ? Date.parse(f.saved || '') : NaN;
      if (!row || row.you || !Number.isFinite(at)) continue;
      if (t.github && t.github.state === 'merged' && str(t.github.mergedAt)) continue;   // its merge, below, is the later word on it
      all.push({ lane: row.id, at: Math.min(at, now), task: t, who: str(f.from.agent) || 'An agent', hid: harnessIdOf(p, f.from) });
    }
  } else {
    // One line per real agent and computer: the saves of all its old names stand on it.
    const computer = (s) => (isHere(s.machine) ? o.hereName || 'This computer' : str(nameOf(s.machine)) || 'A computer');
    const idOfSave = (s) => saveWho(s) + '\n' + agentOfSave(s);
    const named = new Map();
    for (const s of own) {
      const k = idOfSave(s); const was = named.get(k);
      if (!was || s.at > was.lastSaved) named.set(k, { agent: k, harness: s.harnessId, harnessLabel: saveWho(s), name: saveWho(s) + ' · ' + computer(s), computer: computer(s), here: isHere(s.machine), lastSaved: s.at });
    }
    const plans = (r) => !!orch && r.names.some((k) => k.endsWith('\n' + orch.agent));
    const rows = agentRows([...named.values()], { orchestrator: null, excluded: [] })
      .sort((a, b) => Number(plans(b)) - Number(plans(a)) || Number(b.here) - Number(a.here) || a.name.localeCompare(b.name));
    const laneOf = new Map();
    rows.forEach((r, i) => { for (const k of r.names) laneOf.set(k, 'l' + i); });
    const held = wantRow ? rowsById.get(wantRow) : null;
    const mine = held ? rows.findIndex((r) => r.names.some((k) => k.endsWith('\n' + held.agent))) : -1;
    rows.forEach((r, i) => { if (!held || i === mine) lanes.push({ id: 'l' + i, name: r.computer, sub: r.harnessLabel + (plans(r) ? ' · plans' : '') }); });
    for (const s of own) all.push({ lane: laneOf.get(idOfSave(s)), at: s.ms, s });
    p.laneOfAgent = new Map([...laneOf].map(([k, l]) => [k.split('\n')[1], l]));
  }
  // A merge GitHub reports, on the line of the one who built it.
  for (const t of p.past ? p.m.all : p.tasks) {
    const at = t.github && t.github.state === 'merged' ? Date.parse(t.github.mergedAt || '') : NaN;
    if (!Number.isFinite(at)) continue;
    const l = p.tm ? (t.person ? 'p' + t.person.person : '') : (p.laneOfAgent.get(t.byAgent) || '');
    if (lanes.some((x) => x.id === l)) all.push({ lane: l, at: Math.min(at, now), task: t, who: 'GitHub', done: true });
  }
  if (!lanes.length) return null;
  const onLine = new Set(lanes.map((l) => l.id));
  for (let i = all.length - 1; i >= 0; i--) if (!onLine.has(all[i].lane)) all.splice(i, 1);   // one person is open: the others' saves stand on no line

  // Which stretch of time: today, unless nothing happened today; at an earlier moment enough to show it.
  const oldest = all.reduce((a, x) => Math.min(a, x.at), now);
  const at = p.past ? Date.parse(p.past.at) : NaN;
  let days = o.days === undefined ? 1 : o.days;
  if (days === 1 && (p.past ? at < dayStartOf(now) : all.filter((x) => x.at >= dayStartOf(now)).length < 2 && all.length > 1)) days = 7;
  if (p.past && days !== 'all' && at < now - days * DAY) days = now - at < 30 * DAY ? 30 : 'all';
  const start = days === 1 ? dayStartOf(now) : days === 'all' ? oldest : now - days * DAY;
  const shown = all.filter((x) => x.at >= start);
  const first = shown.reduce((a, x) => Math.min(a, x.at), now);
  // The picture begins a little before its first save, so that a quiet morning takes no room.
  const span = Math.max(now - (p.past ? Math.min(first, at) : first), days === 1 ? HOUR : DAY);
  const from = Math.max(days === 'all' ? -Infinity : start, now - span * 1.08);
  if (p.tm) for (const l of lanes) {
    if (shown.some((x) => x.lane === l.id)) continue;
    const last = all.filter((x) => x.lane === l.id).sort((a, b) => b.at - a.at)[0];
    if (!rowsById.get(l.id).you) l.sub = last ? (o.width < 560 ? 'last ' : 'last save ') + (now - last.at < 7 * DAY ? dayOf(last.at, now).split(' ')[0] : dayLabel(last.at)) : 'no save yet';
  }

  // Over more than a day, one dot per line, day and agent.
  const byKey = new Map(); const saves = [];
  const groups = new Map();
  for (const x of shown.slice().sort((a, b) => b.at - a.at)) {
    const k = days === 1 || !x.s ? 'x' + groups.size : [x.lane, dayStartOf(x.at), saveWho(x.s), x.s.kind === 'spec' ? capOf(x.s) : ''].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  let i = 0;
  for (const g of groups.values()) {
    const x = g[0];
    if (!x.s) { saves.push({ lane: x.lane, at: x.at, harness: x.done ? 'GH' : monogram(x.hid, x.who), harnessName: x.who, key: 't:' + x.task.id, caption: x.task.id, title: x.task.id + ' ' + x.task.title, done: x.done === true }); continue; }
    const key = 'pb' + (i++); const who = saveWho(x.s);
    const caps = [...new Set(g.map((y) => capOf(y.s)).filter(Boolean))];
    byKey.set(key, { key, lane: x.lane, saves: g.map((y) => y.s) });
    saves.push({ lane: x.lane, at: x.at, harness: monogram(x.s.harnessId, who), harnessName: who, key, saveCount: g.length,
      caption: caps.length ? caps[0] + (caps.length > 1 && !/\+\d+$/.test(caps[0]) ? ' +' + (caps.length - 1) : '') : g.length > 1 ? fmtCount(g.length) + ' saves' : '', title: str(x.s.headline) });
  }
  saves.sort((a, b) => a.at - b.at);
  const kept = p.past && o.keptFrom ? Date.parse(o.keptFrom) : NaN;
  const who = wantRow ? rowsById.get(wantRow) : null;
  return { label: 'Handoffs · ' + (days === 1 ? 'today' : days === 7 ? 'last 7 days' : days === 'all' ? 'all' : 'last ' + days + ' days') + (who ? ' · ' + who.name : ''), days, lanes, saves, byKey, from, now, ticks: marksOf(from, now),
    moment: p.past ? { at, label: shortAt(at, now) } : null, keptFrom: Number.isFinite(kept) ? Math.max(kept, from) : null, keptWords: Number.isFinite(kept) ? 'no board yet: kept since ' + shortAt(kept, now) : '', partial: !!(r && r.partial === true), reading: !r };
}

/**
 * THE PICTURE with its head: what it shows, the way it travels in one quiet press, the ranges.
 *   m = { model: overTimeModel()|null, width, error, reading, wayHtml?: a press the page gives (travels.js travelPress) }
 */
export function overTimeHtml(m) {
  const t = m.model || null;
  const chips = t && !t.moment ? '<span class="prj-range" role="group" aria-label="Range">' + RANGES.map((r) => filterChip({ id: 'range-' + r.days, label: r.label, on: r.days === t.days })).join('') + '</span>' : '';
  const kept = t && t.keptWords ? '<span class="prj-sub">' + esc(t.keptWords) + '</span>' : '';
  const head = '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-over-time-h">' + esc(t ? t.label : 'Handoffs') + '</h2>' + infoTip({ id: 'prj-relay-info', key: 'projects.over-time' })
    + '<span class="prj-eyebrow-aside">' + kept + (m.wayHtml || '') + chips + '</span></div>';
  const fig = t ? relay({ label: t.label, width: Number.isFinite(m.width) ? m.width : 820, lanes: t.lanes, saves: t.saves, now: t.now, from: t.from, ticks: t.ticks, partial: t.partial, chainLine: false, press: true, pressIdPrefix: 'prj-save-', latestWord: false, nowLine: true,
    ...(t.moment ? { moment: t.moment, keptFrom: t.keptFrom } : {}) }) + (t.partial ? '<p class="prj-sub">At least: only the newest saves were read, there may be more.</p>' : '')
    : '<p class="prj-sub">' + esc(m.error ? 'The saves could not be read.' : m.reading ? 'Reading the saves…' : 'No save yet.') + '</p>';
  return '<section class="pp-time" aria-labelledby="prj-over-time-h">' + head + '<div class="prj-card pp-relay">' + fig + '</div></section>';
}
