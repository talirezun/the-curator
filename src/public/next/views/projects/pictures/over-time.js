// views/projects/pictures/over-time.js — PRO'S PROJECT PAGE: HANDOFFS OVER TIME (v4.20.0 to v4.22.0; back in v4.24.0, drawn
// as in the owner's picture of 2026-12-23, version 2). One line per real agent and computer (shared/agent-rows.js: never
// one per old save name), or per person in a Team project; seven stretches of time across; in each a sign with how often
// that agent saved, and the numbers of the tasks it was about. A press opens that stretch's saves.
//
// WHAT IS KNOWN ABOUT WHOM. Your own agents: every save (GET …/saves). Another person: the newest report per task and
// nothing else, and their line says so. A merge: GitHub's time, when it was asked.
//
// DOM-FREE. It reads nothing: the page gives it the saves it holds.

import { infoTip } from '../../../shared/button.js';
import { segmented } from '../../../shared/tabs.js';
import { agentRows } from '../../../shared/agent-rows.js';
import { isNotUsed } from '../../../shared/not-used.js';
import { fmtCount } from '../../../shared/format.js';
import { markerShape } from '../../../shared/status.js';
import { optionButton } from '../../setup/page.js';
import { monogram, saveWho, savesOf } from '../model.js';
import { dayStartOf, shortAt } from '../moments.js';
import { counted } from '../day/model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const DAY = 86400e3;
/** How many stretches stand side by side. */
export const COLUMNS = 7;
export const RANGES = Object.freeze([{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: 'all', label: 'All' }]);
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The agent harness behind another person's report, by the name their own agents have. */
const harnessIdOf = (p, from) => { const who = arr(p.team && p.team.people).find((x) => x.person === from.person); const a = who && arr(who.agents).find((x) => x.label === from.agent); return a ? a.id : null; };

/** The numbers a save is about: ["Plan 3"], ["T-004", "T-007"]. */
export function numbersOf(s) {
  if (s.kind === 'spec') return [Number.isInteger(s.version) ? 'Plan ' + s.version : 'Plan'];
  return [...new Set(arr(s.tasks).map((t) => t && t.id).filter(Boolean))];
}

/** The stretches: whole days, the newest ends today. [{ from, to, label }] */
export function columnsOf(days, oldest, now) {
  const today = dayStartOf(now);
  const plus = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
  if (days === 7) return Array.from({ length: COLUMNS }, (x, i) => { const from = plus(today, i - 6); const d = new Date(from); return { from, to: plus(from, 1), label: i === 6 ? 'today' : WEEK[d.getDay()] + ' ' + d.getDate() }; });
  const first = days === 'all' ? Math.min(dayStartOf(oldest), plus(today, -6)) : plus(today, 1 - days);
  const n = Math.round((plus(today, 1) - first) / DAY);
  return Array.from({ length: COLUMNS }, (x, i) => {
    const from = plus(first, Math.floor((i * n) / COLUMNS)); const to = plus(first, Math.floor(((i + 1) * n) / COLUMNS));
    const a = new Date(from); const b = new Date(plus(to, -1)); const m = (d) => MONTH[d.getMonth()]; const y = a.getFullYear() !== new Date(now).getFullYear() ? ' ' + a.getFullYear() : '';
    return { from, to, label: from === b.getTime() ? a.getDate() + ' ' + m(a) + y : m(a) === m(b) && !y ? a.getDate() + '–' + b.getDate() + ' ' + m(b) : a.getDate() + ' ' + m(a) + y + '–' + b.getDate() + ' ' + m(b) };
  });
}

/** A project without a plan: the same picture over its saves alone. */
const NO_PLAN = (now) => ({ now, m: { orchestrator: null, all: [] }, held: {}, rows: [], tasks: [], tm: null, past: null, resp: {} });

/**
 * THE TIME LINE. `p` = the panel of a project with a plan (panel.js panelModel), null without one.
 *   o = { saves: GET …/saves (null while it is read), days: 7|30|'all', asked: what the person chose (the note says when
 *         more is shown), machineName, isHere, hereName, notUsed: the harnesses this project does not use (v4.24.1: no line of their own) }
 * → { days, note, total, partial, columns, lanes: [{ id, name, sub, cells: [cell|null] }], byKey } or null without a lane.
 *   cell = { key, mono, count, numbers, latest, done, title }. A key "t:T-017" is a task (another person's report, a merge):
 *   its press opens the task. Any other is that stretch's saves (byKey).
 */
export function overTimeModel(p0, o = {}) {
  const p = p0 || NO_PLAN(Number.isFinite(o.now) ? o.now : Date.now());
  const now = p.now;
  const r = savesOf(o.saves);
  const nameOf = typeof o.machineName === 'function' ? o.machineName : (x) => x;
  const isHere = typeof o.isHere === 'function' ? o.isHere : () => false;
  const every = (r ? r.saves : []).filter((s) => s && Number.isFinite(Date.parse(s.at))).map((s) => ({ ...s, ms: Math.min(Date.parse(s.at), now) }));
  // In a Team project a line is a person: all of their agents stand on it.
  const own = p.tm || !arr(o.notUsed).length ? every : every.filter((s) => !isNotUsed(o.notUsed, { harness: s.harnessId, name: saveWho(s) }));
  const last = own.length === every.length ? null : Math.max(...every.map((s) => s.ms));   // the newest save is not on a line shown: none is marked as it
  const orch = p.m.orchestrator;
  const agentOfSave = (s) => str(s.stream) + '/' + str(s.machine);
  const lanes = []; const all = [];
  const wantRow = p.held.person && p.held.person !== 'none' ? p.held.person : '';
  const rowsById = new Map(p.rows.map((x) => [x.id, x]));
  if (p.tm) {
    for (const x of p.rows) if (!wantRow || x.id === wantRow) lanes.push({ id: x.id, name: x.name, sub: x.you ? 'your agents' : 'latest save per task' });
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

  // A key that stays the same from paint to paint: the line and the stretch.
  const days = o.days === 30 || o.days === 'all' ? o.days : 7;
  const oldest = all.reduce((a, x) => Math.min(a, x.at), now);
  const columns = columnsOf(days, oldest, now);
  const shown = all.filter((x) => x.at >= columns[0].from);
  const newest = shown.filter((x) => x.s && (last === null || x.at === last)).sort((a, b) => b.at - a.at)[0] || null;
  const byKey = new Map();
  const cellOf = (lane, c, i) => {
    const g = shown.filter((x) => x.lane === lane.id && x.at >= c.from && x.at < c.to).sort((a, b) => b.at - a.at);
    if (!g.length) return null;
    const own1 = g.filter((x) => x.s); const top = own1[0] || g[0];
    const numbers = [...new Set(g.flatMap((x) => (x.s ? numbersOf(x.s) : [x.task.id])))];
    const merged = g.filter((x) => x.done).map((x) => x.task.id);
    const key = own1.length ? 'pb' + lane.id + '-' + i : g.slice().reverse().map((x) => 't:' + x.task.id).join('+');
    if (own1.length) byKey.set(key, { key, lane: lane.id, saves: own1.map((x) => x.s) });
    const hand = own1.filter((x) => x.s.kind !== 'spec').length;   // a save of the plan is no handoff
    const who = top.s ? saveWho(top.s) : top.who;
    return { key, mono: top.done && !own1.length ? '' : monogram(top.s ? top.s.harnessId : top.hid, who), count: own1.length ? hand : g.filter((x) => !x.done).length, numbers, done: !own1.length && merged.length === g.length, latest: !!newest && own1.includes(newest),
      title: lane.name + ' · ' + who + ', ' + c.label + ': ' + (own1.length ? counted(hand, own1.length - hand) + ', the newest ' + shortAt(own1[0].at, now) + (str(own1[0].s.headline) ? ' “' + str(own1[0].s.headline) + '”' : '')
        : g.map((x) => x.task.id + ' ' + x.task.title).join(', ')) + (merged.length ? '. Merged on GitHub: ' + merged.join(', ') : '') };
  };
  const drawn = lanes.map((l) => ({ ...l, cells: columns.map((c, i) => cellOf(l, c, i)) }));
  // Own agents without a save in these days have no line; a person of a team keeps theirs.
  const kept = p.tm ? drawn : drawn.filter((l) => l.cells.some(Boolean));
  if (!kept.length) return null;
  const asked = o.asked === undefined ? days : o.asked;
  return { days, note: asked !== days ? 'No handoff in the last ' + asked + ' days, so this shows ' + (days === 'all' ? 'all of them' : days) + '.' : '', total: shown.filter((x) => x.s && x.s.kind !== 'spec').length, plans: shown.filter((x) => x.s && x.s.kind === 'spec').length, partial: !!(r && r.partial === true), columns, lanes: kept, byKey };
}

const NAME = (t) => 'Handoffs' + (!t ? '' : t.days === 'all' ? '' : ', last ' + t.days + ' days');
/**
 * THE PICTURE with its head. m = { model: overTimeModel()|null, days, error, reading, older: how many earlier handoffs, footHtml: the page's own doors }
 */
export function overTimeHtml(m) {
  const t = m.model || null;
  const head = '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-over-time-h">' + esc(NAME(t)) + '</h2>' + infoTip({ id: 'prj-relay-info', key: 'projects.over-time' })
    + (t ? '<span class="prj-sub">' + esc(t.note || (t.partial ? 'at least ' : '') + counted(t.total, t.plans)) + '</span>' : '')
    + '<span class="prj-eyebrow-aside">' + segmented({ id: 'prj-range', label: 'Time shown', items: RANGES, active: String(t ? t.days : m.days || 7) }) + '</span></div>';
  if (!t) return '<section class="pp-time" aria-labelledby="prj-over-time-h">' + head + '<div class="prj-card pp-lanes is-empty"><p class="prj-sub">' + esc(m.error ? 'The handoffs could not be read.' : m.reading ? 'Reading the handoffs…' : m.away ? 'No handoff by the agents this project uses.' : 'No handoff yet.') + '</p>' + (m.footHtml ? '<p class="pp-foot">' + m.footHtml + '</p>' : '') + '</div></section>';
  const cell = (c) => (!c ? '<span class="pp-cell"></span>' : '<span class="pp-cell">' + optionButton({ cls: 'pp-dot' + (c.latest ? ' is-latest' : '') + (c.done ? ' is-done' : ''), id: 'prj-save-' + c.key.replace(/[^A-Za-z0-9_-]/g, '-'), extra: ' data-save-key="' + esc(c.key) + '" title="' + esc(c.title) + '" aria-label="' + esc(c.title) + '"', inner: c.mono ? esc(c.mono) : markerShape('ready', 14) }) + '<small aria-hidden="true">' + (c.count ? fmtCount(c.count) : '') + (c.numbers.length ? '<b>' + esc(c.numbers[0] + (c.numbers.length > 1 ? ' +' + (c.numbers.length - 1) : '')) + '</b>' : '') + '</small></span>');
  return '<section class="pp-time" aria-labelledby="prj-over-time-h">' + head + '<div class="prj-card pp-lanes">' + (m.noteHtml || '') + '<div class="pp-lane pp-lane-h" aria-hidden="true"><span></span>' + t.columns.map((c, i) => '<span' + (i === t.columns.length - 1 ? ' class="is-now"' : '') + '>' + esc(c.label) + '</span>').join('') + '</div>'
    + '<ul>' + t.lanes.map((l) => '<li class="pp-lane"><span class="pp-lane-n"><strong>' + esc(l.name) + '</strong><small>' + esc(l.sub) + '</small></span>' + l.cells.map(cell).join('') + '</li>').join('') + '</ul>'
    + '<p class="pp-foot"><span class="prj-sub">Press a circle to read that day.</span>' + (m.footHtml || '') + '</p></div></section>';
}
