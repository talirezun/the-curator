// views/projects/timeline.js — HOW IT GOT THERE (v4.20.0; pictures 14-live-view-*): the saves of an
// orchestrated project on one line per agent, or per person in a Team project, every save with its
// task's number; and THE WAY of one finished task.
//
// WHAT IS KNOWN ABOUT WHOM. Your own agents: every save (GET …/saves). Another person: the newest
// report per task and nothing else, and their line says so. A merge: GitHub's time, when it was asked.
//
// DOM-FREE. Data in, the relay's data out (shared/viz.js draws it and escapes it).

import { fmtAgeSkew, fmtCount } from '../../shared/format.js';
import { monogram, saveWho, savesOf, dayLabel } from './model.js';
import { harnessHalf } from './tasks.js';
import { planWords } from './handoff-view.js';
import { reviewWords } from './panel.js';
import { clockOf, dayOf, dayStartOf, shortAt } from './moments.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const DAY = 86400e3; const HOUR = 3600e3;

/** Pro's ranges while the project is orchestrated: the day first. */
export const PANEL_RANGES = Object.freeze([{ days: 1, label: 'Today' }, { days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 'all', label: 'All' }]);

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

/**
 * THE TIME LINE of the panel `p` (panel.js panelModel).
 *   o = { saves: GET …/saves (null while it is read), days: 1|7|30|'all', machineName, isHere, hereName, keptFrom }
 * → { label, days, lanes, saves, byKey, from, now, ticks, moment, keptFrom, partial } or null without a lane
 * A key "t:T-017" is a task (another person's report, a merge): its press opens the task. Any other is a save.
 */
export function panelTimeline(p, o = {}) {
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
    const seen = new Map();
    const lane = (s) => {
      const k = (isHere(s.machine) ? 'here' : str(nameOf(s.machine)) || str(s.machine)) + '|' + saveWho(s);
      if (!seen.has(k)) {
        const plans = !!orch && (agentOfSave(s) === orch.agent);
        seen.set(k, { id: 'l' + seen.size, name: isHere(s.machine) ? o.hereName || 'This computer' : str(nameOf(s.machine)) || 'A computer', sub: saveWho(s) + (plans ? ' · plans' : ''), plans, here: isHere(s.machine), agent: agentOfSave(s) });
      } else if (orch && agentOfSave(s) === orch.agent) { const l = seen.get(k); if (!l.plans) { l.plans = true; l.sub += ' · plans'; } }
      return seen.get(k);
    };
    const held = wantRow ? rowsById.get(wantRow) : null;
    for (const s of own) { if (held && agentOfSave(s) !== held.agent) continue; all.push({ lane: lane(s).id, at: s.ms, s }); }
    lanes.push(...[...seen.values()].sort((a, b) => Number(b.plans) - Number(a.plans) || Number(b.here) - Number(a.here) || a.name.localeCompare(b.name) || a.sub.localeCompare(b.sub)).map(({ id, name, sub }) => ({ id, name, sub })));
    for (const l of seen.values()) l.lane = l.id;
    p.laneOfAgent = new Map([...seen.values()].map((l) => [l.agent, l.id]));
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
 * THE WAY OF A FINISHED TASK, newest first, with the states' own marks (picture e-finished-task).
 *   o = { saves: every save the page has read, now, mergedAt: { at, from }, nameOf(ref) → an agent's or a person's name (planWords), until? (ms) }
 * → { steps: [{ kind, title, sub, when }], note }
 * Every save has its own sentence; a step that only repeats the one before it is no step of its own.
 * Another person's steps are only what travels: planned, their newest report, the merge.
 */
export function taskWay(t, o = {}) {
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const till = Number.isFinite(o.until) ? o.until : Infinity;
  const steps = [];
  const add = (at, kind, title, sub, rank = 0, who = '') => { const x = typeof at === 'number' ? at : Date.parse(at || ''); if (Number.isFinite(x) ? x <= till : true) steps.push({ at: Number.isFinite(x) ? x : null, kind, title, sub: str(sub), rank, who }); };
  const mine = arr(o.saves).filter((s) => s && arr(s.tasks).some((x) => x && x.id === t.id)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let planned = 0; const begun = new Set(); const reviewed = new Set(); let planMerged = false;
  for (const s of mine) for (const x of s.tasks.filter((y) => y && y.id === t.id)) {   // one save can report a task and the result of its review
    const who = saveWho(s);
    if (s.kind === 'spec') { if (planned && t.state === 'merged' && o.mergedAt && Date.parse(s.at) >= Date.parse(o.mergedAt.at || '')) continue;   // noting the merge is no step of its own
      const w = planWords(x.change, o.nameOf); const plan = Number.isInteger(s.version) ? 'Plan ' + s.version : '';
      if (w) add(s.at, w.kind, w.title, [plan, ...w.also].filter(Boolean).join(' · '));
      else add(s.at, planned ? 'state' : 'off', planned ? 'Changed in the plan' : s.version === 1 || !o.partial ? 'Planned' : 'In the plan', plan);
      if (x.change && x.change.state === 'merged') planMerged = true;
      planned++; continue; }
    const head = str(s.headline);
    if (x.review) {   // it covers what was there only when the builder reported nothing after it, and nothing else says it is outdated
      const later = mine.some((y) => y.kind !== 'spec' && Date.parse(y.at) > Date.parse(s.at) && y.tasks.some((z) => z && z.id === t.id && z.state));
      const w = reviewWords(who, x.review, !later && !(t.reviewed && t.reviewed.outdated !== false)); add(s.at, w.kind === 'changes' ? 'needs-you' : 'waiting', w.text, head); reviewed.add(Date.parse(s.at)); continue;
    }
    if (x.state === 'released') { add(s.at, 'off', who + ' gave it back', head); begun.delete(who); } else if (x.state === 'blocked') add(s.at, 'needs-you', who + ' asked', head);
    else if (x.state === 'done') add(s.at, 'ready', 'Finished it', head);
    else if (x.state === 'in-review') add(s.at, 'waiting', 'In review', head || (t.pr && t.pr.label ? 'pull request ' + t.pr.label : ''));
    else if (x.state) { add(s.at, 'state', who + (begun.has(who) ? ' saved' : ' started'), head, 0, who); begun.add(who); }
  }
  const tr = t.teamReport;
  const theirs = !!(t.person && !t.person.here);
  if (theirs && tr && tr.from) add(tr.saved, tr.state === 'in-review' ? 'waiting' : 'state', tr.state === 'in-review' ? 'In review' : t.person.name + ' saved', tr.note ? '“' + tr.note + '”' : [str(tr.from.agent), str(tr.from.computer)].filter(Boolean).join(' · '));
  const rv = t.reviewed;
  if (rv && !reviewed.has(Date.parse(rv.at || ''))) { const w = reviewWords(harnessHalf(rv.by) || 'The reviewer', rv.result, rv.outdated === false); add(rv.at, w.kind === 'changes' ? 'needs-you' : 'waiting', w.text, rv.note); }
  const m = o.mergedAt || {};
  if (t.state === 'merged') { if (m.from === 'github') add(m.at, 'ready', 'Merged on GitHub', '', 1); else if (m.at) add(m.at, 'ready', 'Merged', 'the time the plan first said it', 1); else if (!planMerged) steps.push({ at: Infinity, kind: 'ready', title: 'Merged', sub: 'the time was not kept yet', rank: 1 }); }
  steps.sort((a, b) => (b.at === null ? -1 : b.at) - (a.at === null ? -1 : a.at) || b.rank - a.rank);
  // Newest first: a step that says what the one before it said falls away, so the time is when it began.
  for (let i = steps.length - 2; i >= 0; i--) { const a = steps[i]; const b = steps[i + 1]; if (a.kind === b.kind && a.sub === b.sub && (a.title === b.title || (a.who && a.who === b.who && a.sub))) steps.splice(i, 1); }
  return { steps: steps.map(({ at, kind, title, sub }) => ({ kind, title, sub, when: Number.isFinite(at) ? shortAt(at, now) : '' })),
    note: theirs ? 'Other saves of this task stay on ' + t.person.name + '’s computer.' : o.partial ? 'Only the newest saves were read: there may be more.' : '' };
}
/** "2 days after it was planned", when both ends are known. */
export function tookWords(t, o = {}) {
  const first = arr(o.saves).filter((s) => s && s.kind === 'spec' && arr(s.tasks).some((x) => x && x.id === t.id)).map((s) => Date.parse(s.at)).sort((a, b) => a - b)[0];
  const end = o.mergedAt && Date.parse(o.mergedAt.at || '');
  if (!Number.isFinite(first) || !Number.isFinite(end) || end <= first) return '';
  return (fmtAgeSkew(first, end) || '').replace(/ ago$/, '').replace(/^just now$/, 'moments') + ' after it was planned';
}
