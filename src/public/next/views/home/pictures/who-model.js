// views/home/pictures/who-model.js — PRO'S HOME, "Who is working where" (v4.12.0 to v4.22.0; back in v4.24.0,
// owner 2026-12-23): the computers, the agents on them, the task each is on and the way between them, for ALL projects.
// PURE, DOM-free, over GET /api/presence and the backup's status, which Home reads anyway.
//
// From GET /api/presence (local, read-only). Words, ONE meaning each
// (shared/words.js):
//   "in use now"   it called The Curator from this computer within 10 min
//   "open now"     its connection to The Curator runs here, not asking yet
//   "used ‹age›"   its last call from this computer
//   "Set up later" in no way in use here (C-3; never one that is open now)
// The Claude app is ONE row (N-6): its Code tab is the agent harness ("Code
// tab" is its place); its chat is a quiet sub-line, never a row of its own
// and never a need. Another computer is "as of its backup ‹age›" — never
// live (N-5): what was open at that backup and what it saved.

import { fmtCount, fmtAgeSkew as fmtAge, withAge } from '../../../shared/format.js';
import { arrivals } from '../../../shared/arrivals.js';
import { OPEN_NOW, IN_USE_NOW, USED, SET_UP_LATER, ORCHESTRATOR, HOME_WORDS, UNNAMED_COMPUTER, HOME_U3, WAITING_FOR_GITHUB, brainRow } from '../../../shared/words.js';
import { monogram } from '../../projects/model.js';
import { presenceStateOf, taskLineOf, TASK_ID_RE } from '../model.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const PRESENCE_WORDS = Object.freeze({
  head: 'Who is working where',
  honesty: 'We only know what it saved — not its setup',
  thisComputer: 'this computer',
  live: 'live',
  chatLine: 'its chat: last searched your brain',
  setUpLater: SET_UP_LATER + ' here: ',
  autoThere: 'Backs up automatically every 15 min while The Curator is open there',
  openAtBackup: 'open at that backup',
  noSaveThere: 'No save from there yet.',
});

/** The legend under the picture: each live word once, with what it means. */
export const PRESENCE_LEGEND = Object.freeze([
  Object.freeze({ state: 'in-use-now', word: IN_USE_NOW, means: 'asked The Curator in the last 10 min' }),
  Object.freeze({ state: 'open-now', word: OPEN_NOW, means: 'connected, not asking yet' }),
  // v4.15.1 (cold gate): a real example, never the template "‹age›" on screen.
  Object.freeze({ state: 'used', word: USED + ' 3 days ago', means: 'when it last asked (an example)' }),
]);

/** v4.21.0 (scale): Who is working where's caps — harness rows here and computer boxes. */
export const PRESENCE_CAPS = Object.freeze({ rows: 4, computers: 2 });
const DAY_MS = 24 * 60 * 60 * 1000;

const STATE_RANK = { 'in-use-now': 0, 'open-now': 1, used: 2, 'set-up-later': 3, chat: 4 };
const isOpen = (h) => !!h && (h.openNow === true || h.state === 'open-now' || h.state === 'in-use-now');

/** The whole picture. This computer: its rows, the live ones first; the ones set up
 *  later folded into one quiet line. */
export function whoModel(p, o = {}) {
  if (!p || p.ok !== true) return null;
  // This clock, never the answer's own `now`: the answer is kept (a minute by the server, longer by Home), and its ages would stand still with it.
  const now = num(o.now) !== null ? o.now : Date.now();
  const all = (Array.isArray(p.here) ? p.here : []).filter((h) => h && str(h.id) && str(h.label));
  // N-6: the Claude app is shown ONCE. A v4.12-shaped chat-app entry beside a
  // harness row of the same app becomes that row's chat sub-line.
  const chatOf = new Map();
  for (const h of all) if (h.kind === 'chat-app' && all.some((x) => x !== h && x.id === h.id && x.kind !== 'chat-app')) chatOf.set(h.id, h.lastUsedAt || null);
  const here = all.filter((h) => !(h.kind === 'chat-app' && chatOf.has(h.id)));
  const idleIn = (Array.isArray(p.hereIdle) ? p.hereIdle : []).filter((h) => h && str(h.label));
  // N-4 gate amendment: a harness open now is in use — never under "Set up later".
  // Fix round 1 (cold gate 8): the Claude app whose chat was used here lately is
  // never "Set up later" — it is a quiet row, "its chat only" (never a need).
  const chatOnly = (h) => !isOpen(h) && h.id === 'claude-desktop' && h.chat && str(h.chat.lastUsedAt);
  const rows = here.filter((h) => presenceStateOf(h) !== 'set-up-later' || isOpen(h) || chatOnly(h)).concat(idleIn.filter((h) => isOpen(h) || chatOnly(h)));
  const later = idleIn.filter((h) => !isOpen(h) && !chatOnly(h)).concat(here.filter((h) => presenceStateOf(h) === 'set-up-later' && !isOpen(h) && !chatOnly(h)));
  // v4.24.0 (row 5 of what v4.23.0 lost): how often it asked your brain, hour by hour, in its own row.
  const calls = new Map((p.activity && Array.isArray(p.activity.here) ? p.activity.here : []).filter((r) => r && Array.isArray(r.buckets)).map((r) => [r.id, r.buckets.map((n) => (Number.isInteger(n) && n >= 0 ? n : 0))]));
  const allChips = rows.map((h) => {
    const only = chatOnly(h);
    const chat = h.kind === 'chat-app' || only;
    const st = presenceStateOf(h);
    const state = chat ? 'chat' : (st === 'set-up-later' || (st === 'used' && h.openNow === true) ? 'open-now' : st);
    const age = str(h.lastUsedAt) ? fmtAge(h.lastUsedAt, now) : null;
    const proj = h.project && str(h.project.project) ? h.project.project : '';
    const chatAt = h.chat && str(h.chat.lastUsedAt) ? h.chat.lastUsedAt : (chatOf.has(h.id) ? chatOf.get(h.id) : (chat ? h.lastUsedAt : null));
    const chatAge = str(chatAt) ? fmtAge(chatAt, now) : null;
    const task = chat ? null : taskLineOf(h.task);
    // v4.19.0 (§10): the NEWER of its last save and its last read of the project here; a missing save is
    // never said. With a task the task line is what it is on (picture 09); a read as old as "used" is "used".
    const saved = Date.parse(h.lastSavedAt || '') || 0;
    const read = Date.parse(h.lastReadAt || '') || 0;
    const proofAge = saved || read ? fmtAge(saved >= read ? h.lastSavedAt : h.lastReadAt, now) : '';
    const save = task || !proofAge || (saved < read && state === 'used' && proofAge === age) ? '' : withAge(saved >= read ? 'last save' : 'last read', proofAge);
    return {
      id: h.id, label: h.label, chat, state, live: state === 'in-use-now', open: state === 'open-now',
      // v4.18.0 (contract §6, §7): the agent (`<scope>/<machine>`), the ONE Orchestrator tag, its task.
      // v4.24.0: `on` = the project a press opens.
      agent: str(h.agent), orch: !chat && h.role === 'orchestrator', task, on: h.project && str(h.project.domain) ? h.project : null,
      mono: monogram(h.id, h.label), calls: calls.has(h.id) && calls.get(h.id).some((n) => n > 0) ? calls.get(h.id) : null,
      line: only ? 'its chat only' : chat ? '' : [str(h.place) ? h.place : '', proj || (state === 'in-use-now' ? 'not on a project' : ''), save].filter(Boolean).join(' · '),
      sub: chatAge ? PRESENCE_WORDS.chatLine + ' ' + chatAge : '',
      used: state === 'used' && age ? withAge(USED, age) : '',
      // Open rows by when they opened, the rest by their last call.
      at: (state === 'open-now' && Date.parse(h.openSince)) || Date.parse(h.lastUsedAt) || 0,
    };
  }).sort((a, b) => ((STATE_RANK[a.state] ?? 5) - (STATE_RANK[b.state] ?? 5)) || (b.at - a.at));
  // v4.21.0 (scale): a row only while it is active (in use now, open now, on a task, or used in the
  // last 24 h), at most PRESENCE_CAPS.rows; the rest are ONE line, "+N more, used earlier".
  const activeRow = (c) => c.live || c.open || !!c.task || (c.at > 0 && now - c.at <= DAY_MS);
  const chips = allChips.filter(activeRow).slice(0, PRESENCE_CAPS.rows);
  // v4.24.0 (fault D of the loss list): one that was used here before is "used earlier", not "Set up later": the map counts it as connected.
  const before = later.filter((h) => str(h.lastUsedAt) && !(h.chat && str(h.chat.lastUsedAt)));
  const folded = allChips.filter((c) => !chips.includes(c)).concat(before.map((h) => ({ label: h.label, at: 0 })));
  const foldedCount = folded.length; const never = later.filter((h) => !before.includes(h));
  // Each folded harness is named once, on this line (N-6: the Claude app is named ONCE on this computer).
  const moreLine = foldedCount ? '+' + fmtCount(foldedCount) + (folded.every((c) => !activeRow(c)) ? ' more, used earlier · ' : ' more · ') + folded.map((c) => c.label).join(', ') : '';
  const idleLine = never.length ? PRESENCE_WORDS.setUpLater
    // N-6 + P1 (routes/computers.js): the Claude app whose Code tab is not
    // used here is listed under Set up later CARRYING its chat line — the
    // chat is still never a row of its own and never a need.
    + never.map((h) => h.label + (str(h.lastUsedAt) ? ' · ' + withAge(USED, fmtAge(h.lastUsedAt, now) || 'earlier') : '')
      + (h.chat && str(h.chat.lastUsedAt) ? ' (' + PRESENCE_WORDS.chatLine + ' ' + (fmtAge(h.chat.lastUsedAt, now) || 'earlier') + ')' : '')).join(' · ') : '';
  // v4.19.0 (contract §9.1): ONE answer to how the connection stands and when each computer and person
  // was last heard from: shared/arrivals.js, over the presence answer's own fields (the widget asks it too).
  const computers = (Array.isArray(p.others) ? p.others : []).filter((c) => c && str(c.name));
  const folk = (Array.isArray(p.people) ? p.people : []).filter((x) => x && str(x.name));
  const heard = arrivals({ lane: p.lane, now,
    computers: computers.map((c) => ({ name: c.name, sentAt: c.sentAt || null, backupAt: c.backupAt || null, backupKind: c.backupKind || null, ...(c.cloud ? { cloud: true } : {}) })),
    people: folk.map(({ name, asOf, confirmation }) => ({ name, asOf, confirmation })) });
  const conn = heard.connection;
  const laneOn = conn.state !== 'off';
  const others = computers.map((c, i) => {
    const open = (Array.isArray(c.open) ? c.open : []).filter((x) => x && str(x.harnessId));
    const saves = (Array.isArray(c.saves) ? c.saves : []).filter((s) => s && str(s.label) && str(s.at));
    // One row per harness: what was open at that backup, and its newest save.
    const ids = [];
    for (const x of open) if (!ids.includes(x.harnessId)) ids.push(x.harnessId);
    for (const s of saves) if (!ids.includes(s.harnessId)) ids.push(s.harnessId);
    const rowsThere = ids.map((id) => {
      const o1 = open.find((x) => x.harnessId === id);
      // v4.18.0 (§6): per save, its agent, role and task — the newest save that names a task.
      const mine = saves.filter((s) => s.harnessId === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const sv = mine[0] || null;
      const label = (sv && sv.label) || (o1 && str(o1.label) ? o1.label : id);
      const tk = mine.find((s) => s.task && typeof s.task === 'object');
      const task = tk ? taskLineOf(tk.task) : null;
      return {
        on: tk || sv ? { domain: str((tk || sv).domain), project: str((tk || sv).project) } : null,
        agent: str((tk || sv || {}).agent), id, orch: mine.some((s) => s.role === 'orchestrator'), task,
        label, mono: monogram(id, label), open: !!o1, at: sv ? sv.at : '',
        // "Open at that backup" belongs to a head that says its backup's time.
        line: [o1 && (!laneOn || !sv) ? PRESENCE_WORDS.openAtBackup : '', sv ? savedLine(sv, task, heard.others[i].age, now) : ''].filter(Boolean).join(' · '),
      };
    });
    return {
      key: c.key, name: c.name, cloud: c.cloud === true, lane: !c.cloud && (conn.state === 'ok' || conn.state === 'quiet'), asOf: heard.others[i].words,
      hint: c.name.startsWith(UNNAMED_COMPUTER) ? sentence(HOME_WORDS.unnamedHint) : '',
      auto: c.autoBackup === true ? PRESENCE_WORDS.autoThere : '',
      saves: rowsThere,
    };
  });
  const people = folk.map((x, i) => {
    const h = heard.others[computers.length + i];
    const known = x.confirmation !== 'never';   // Amendment O1: the name, and nothing else
    return {
      key: 'person:' + String(x.person), name: h.name, known, asOf: h.words,
      // v4.19.0 (C3): the name alone is not enough; Setup's words (shared/words.js WAITING_FOR_GITHUB) say why.
      hint: known ? '' : WAITING_FOR_GITHUB,
      saves: !known ? [] : (Array.isArray(x.saves) ? x.saves : []).filter((s) => s && str(s.label) && str(s.at)).map((s) => {
        const task = taskLineOf(s.task);
        return { agent: '', id: str(s.harnessId), label: s.label, mono: monogram(s.harnessId, s.label), orch: s.role === 'orchestrator', task, at: s.at,
          domain: str(s.domain), project: str(s.project), on: { domain: str(s.domain), project: str(s.project) },
          line: [str(s.computer), savedLine(s, task, h.age, now)].filter(Boolean).join(' · ') };
      }),
    };
  });
  const tc = p.thisComputer && str(p.thisComputer.name) ? p.thisComputer.name : 'This computer';
  const tasks = chips.concat(...others.concat(people).map((c) => c.saves)).filter((c) => c.task);
  return { thisComputer: tc, chips, folded, moreLine, idleLine, idleCount: later.length, others, people,
    connection: conn, backupConnected: !!(p.lane && p.lane.backupConnected === true), teamRoutes: teamRoutes(people, p.teams, now),
    // The legend explains a task line with a REAL one, and "kept in step" only while it is said.
    lane: conn.state === 'ok' || conn.state === 'quiet', hasTasks: tasks.length > 0, legendTask: tasks.length ? tasks[0].task : null,
    events: presenceEvents(p, now),
    logNote: p.logCovers && p.logCovers.full14d === false ? 'The log here covers less than 14 days; “used” says only what it holds.' : '',
    activity: p.activity || null, now };
}

const sentence = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : '');
/** A save elsewhere: its project, and its own age only when the head does not already say that age (never twice). */
function savedLine(sv, task, headAge, now) {
  const age = fmtAge(sv.at, now) || 'earlier';
  return [str(sv.project), task || age === headAge ? '' : withAge('last save', age)].filter(Boolean).join(' · ') || withAge('last save', age);
}

/**
 * v4.19.0 (picture 09): the ways a team's work travels, ONE per Shared Brain,
 * each beside the people whose changes come by it. `teams` = the
 * presence answer's: [{ domain, project, brain, repo, checkedAt }].
 * A person belongs to the way of their newest save; one nobody can place stays
 * with the first. [] without other people. PURE.
 */
export function teamRoutes(people, teams, now = Date.now()) {
  const list = (Array.isArray(teams) ? teams : []).filter((t) => t && str(t.project));
  const by = new Map();
  const routeOf = (t) => {
    const key = t ? (t.brain && str(t.brain.id)) || str(t.repo) || 'team' : 'team';
    if (!by.has(key)) by.set(key, { key, known: !!t, title: brainRow(t && t.brain ? t.brain.label : ''), repo: t ? str(t.repo) : '', checked: '', people: [] });
    return by.get(key);
  };
  for (const x of people) {
    const t = x.saves.map((s) => list.find((y) => y.domain === s.domain && y.project === s.project)).find(Boolean) || list[0] || null;
    const route = routeOf(t);
    if (t && str(t.checkedAt) && !route.checked) route.checked = HOME_WORDS.teamBoxChecked(fmtAge(t.checkedAt, now));
    route.people.push(x);
  }
  return [...by.values()];
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/**
 * v4.19.0 (owner C2, picture 01): Home's first sentence says where the agents are:
 * "Two agents here, two on your other computers". It counts the agents the map draws (the ones
 * that asked or saved), never says one is working (that is `aliveSentence`, from a real task), and
 * carries neither the needs-you count (the band head and the rail) nor the backup time (the
 * Your backup box). Null while Home has no presence reading to count. PURE.
 */
export function whereSentence(m) {
  const W = HOME_U3.where;
  if (!m) return W.unknown;
  const num1 = (k) => (k <= 10 ? NUMBER_WORDS[k] : fmtCount(k));
  const here = m.chips.filter((c) => !c.chat).length;
  const pcs = m.others.filter((x) => !x.cloud);   // Claude & ChatGPT is no computer
  const there = pcs.reduce((n, x) => n + x.saves.length, 0);
  const c = pcs.length;
  const parts = [];
  parts.push(here ? W.here(num1(here), here) : (c ? W.noHere : W.none));
  if (c) parts.push(there ? W.there(num1(there).toLowerCase(), c) : W.notThere(c));
  let t = parts.join(', ');
  if (m.people.length) t += ', ' + W.people(num1(m.people.length).toLowerCase());
  return t;
}

// ── What just happened (contract v4180 §6, §8) ─────────────────────────────
/** The window an event may still be drawn in (contract §6: the last 2 minutes). */
export const EVENT_WINDOW_MS = 2 * 60 * 1000;
const EVENT_KINDS = new Set(['arrived', 'task-moved', 'backed-up']);
/** presence's `events` → the real ones inside the window, oldest first. Never invented. PURE. */
export function presenceEvents(p, now = Date.now()) {
  const list = p && Array.isArray(p.events) ? p.events : [];
  return list.filter((e) => e && EVENT_KINDS.has(e.kind) && str(e.at) && Number.isFinite(Date.parse(e.at))
      && now - Date.parse(e.at) <= EVENT_WINDOW_MS && Date.parse(e.at) - now <= 60 * 1000
      && (e.kind === 'arrived' || e.kind === 'backed-up' || (TASK_ID_RE.test(str(e.id)) && str(e.from) && str(e.to))))
    .map((e) => ({ key: [e.kind, e.at, str(e.id), str(e.from), str(e.to)].join('|'), kind: e.kind, at: e.at, id: TASK_ID_RE.test(str(e.id)) ? e.id : '', from: str(e.from), to: str(e.to) }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Where an agent is drawn: 'here' or another computer's key, and its row, or null. PURE. */
export function agentPlace(m, agent) {
  if (!m || !str(agent)) return null;
  const exact = m.chips.find((c) => c.agent && c.agent === agent);
  if (exact) return { where: 'here', agent, row: exact };
  for (const c of m.others) {
    const r = c.saves.find((s) => s.agent && s.agent === agent);
    if (r) return { where: c.key, agent, row: r };
  }
  // v4.19.0: another person's agent is "u200:codex@1a2b3c4d"; its place is that person's node.
  const who = /^u(\d+)(:|$)/.exec(agent);
  const x = who ? (m.people || []).find((q) => q.key === 'person:' + who[1] && q.known) : null;
  return x ? { where: x.key, agent: '', row: null } : null;
}

/** The most tokens one reading may send along the lane; the rest land as text. */
export const MOTION_CAP = 3;
/**
 * THE ONE AUTHORED MOTION (§8), planned. Each REAL event not seen before →
 * one step: `travel` (a token along the wire, 900 ms, once) or, under reduced
 * motion, `update` (the receiver's line fades in, 200 ms — no token, no
 * offset-path). No event → no step: nothing here runs on a timer. `seen` is
 * the set of event keys already played (kept by the view for the session). PURE.
 */
export function motionPlan(m, o = {}) {
  if (!m || !Array.isArray(m.events)) return [];
  const seen = o.seen instanceof Set ? o.seen : new Set();
  // v4.21.0: a backup that ran is the map's event (map-model.js mapEvents), never a token here.
  const fresh = m.events.filter((e) => !seen.has(e.key) && e.kind !== 'backed-up');
  return fresh.map((e, i) => {
    const from = agentPlace(m, e.from);
    const to = agentPlace(m, e.to);
    const arrivedFrom = e.kind === 'arrived' ? (from ? from.where : /^u\d/.test(e.from) ? null : (m.others.find((c) => c.lane) || {}).key || null) : null;
    const travel = o.reduced !== true && i >= fresh.length - MOTION_CAP && (e.kind === 'arrived' ? !!(from || arrivedFrom) : !!(from && to));
    return {
      key: e.key, kind: travel ? 'travel' : 'update', event: e.kind, id: e.id,
      from: from ? { where: from.where, agent: from.agent } : (arrivedFrom ? { where: arrivedFrom, agent: '' } : null),
      to: to ? { where: to.where, agent: to.agent } : (e.kind === 'arrived' ? { where: 'here', agent: '' } : null),
      // Crossing computers goes through your backup (the lane); within one computer it does not.
      lane: !!(from || arrivedFrom) && (to ? to.where : 'here') !== (from ? from.where : arrivedFrom),
      fresh: arrivedFrom && arrivedFrom !== 'here' ? arrivedFrom : (from && from.where !== 'here' ? from.where : null),
    };
  });
}

/**
 * The backup in a few words, from GET /api/sync/status, the reading the Backup page draws: "backed up 3 hr ago" ONLY
 * when nothing waits and nothing needs you; otherwise "last backup 3 hr ago · 15 changes waiting". null without one. PURE.
 */
export function backupWords(s, now = Date.now()) {
  if (!s || s.configured !== true) return null;
  if (!s.lastSync) return 'not backed up yet';
  const age = fmtAge(s.lastSync, now) || 'earlier';
  const pending = num(s.changesCount);
  const needs = num(s.needsCount) !== null ? s.needsCount : (Array.isArray(s.needs) ? s.needs.length : 0);
  const held = num(s.heldBack) || 0;
  // R6 (fix round 2): the needs could not be read — "can't check now", never "backed up".
  if (s.needsUnknown === true) return withAge('last backup', age) + ' · can’t check now';
  if (pending !== null && pending > 0) return withAge('last backup', age) + ' · ' + fmtCount(pending) + (pending === 1 ? ' change waiting' : ' changes waiting');
  if (needs > 0 || held > 0 || pending === null) return withAge('last backup', age);
  return withAge('backed up', age);
}

/** Where your backup is and when it last ran, for its box between the computers. How the connection stands is arrivals()'. */
export function backupLinkModel(s, now = Date.now()) {
  if (!s || s.configured !== true) return null;
  const m = /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i.exec(str(s.repoUrl));
  const a = s.auto && typeof s.auto.enabled === 'boolean' ? s.auto : null;
  // Paused is said where it asks for you (model.js footNote); on needs no word.
  return { where: m ? 'GitHub · ' + m[1] : 'GitHub', when: backupWords(s, now) || '', auto: a && !a.enabled ? 'automatic backup is off on this computer' : '', waits: (num(s.changesCount) || 0) > 0 || !s.lastSync };
}
