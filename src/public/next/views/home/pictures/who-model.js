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
import { asOfWords } from '../../../shared/as-of.js';
import { OPEN_NOW, IN_USE_NOW, USED, SET_UP_LATER, ORCHESTRATOR, HOME_WORDS, UNNAMED_COMPUTER, HOME_U3, WAITING_FOR_GITHUB, PHONE_AND_WEB, SAVE_TIME_NOT_KNOWN, brainRow } from '../../../shared/words.js';
import { monogram } from '../../projects/model.js';
import { shortAt } from '../../projects/moments.js';
import { presenceStateOf, sentUntaken, goneInCloud, taskLineOf, TASK_ID_RE, QUIET_MS } from '../model.js';
import { plansModel } from './plans.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const parseMs = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'string' && v.trim()) {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : NaN;
  }
  return NaN;
};

/** How long without a sign before an in-progress agent is drawn quiet (2 h). */
export { QUIET_MS };
/** How long a room-for-heavy-work reading stays fresh (10 min). */
const ROOM_FRESH_MS = 10 * 60 * 1000;
const FUTURE_SKEW_MS = 5 * 60 * 1000;

export const PRESENCE_WORDS = Object.freeze({
  head: 'Who is working where',
  honesty: 'We only know what it saved — not its setup',
  thisComputer: 'this computer',
  live: 'live',
  none14: 'No agent harness has used The Curator here in the last 14 days.',
  // …and while "+2 more, used earlier" stands below it: some did.
  noneNow: 'No agent harness is in use here now.',
  chatLine: 'its chat: last searched your brain',
  setUpLater: SET_UP_LATER + ' here: ',
  autoThere: 'Backs up automatically every 15 min while The Curator is open there',
  openAtBackup: 'open at that backup',
  noSaveThere: 'No save from there yet.',
  noNewsFor: (age) => 'no news for ' + age,
  quietTitle: (since) => 'The Curator has not heard from it since ' + since + '. It may still be coding.',
  askedShort: (n) => 'asked ' + fmtCount(n) + '× in 24 h',
  askedSr: (n) => 'asked ' + fmtCount(n) + (n === 1 ? ' time' : ' times') + ' in 24 hours',
  newSinceLooked: 'New since you last looked',
  inTheCloud: 'In the cloud',
  cloudAsOf: (age) => 'as of its last news, ' + age,
  leads: 'leads',
  placeNotKnown: 'place not known',
  phoneAndWeb: 'phone and web',
  roomFree: 'free for heavy work',
  roomBusy: 'busy',
  roomFull: 'full',
  roomNotKnown: 'not known now',
  roomPrefix: 'Room for heavy work: ',
  workerSent: (age) => withAge('sent', age),
  workerStarted: (age) => withAge('started', age),
  workerAsks: 'waits for your answer',
  goneFinished: 'finished in the cloud',
  goneClosed: 'closed without a merge',
  workerHeld: 'stopped',   // `pass-stop` is on
  placeCloud: 'in the cloud',
  placeCloudAsks: 'in the cloud · waits for your answer',
  workerLastHeard: (age) => withAge('last heard', age),
  workerBack: (age) => 'back ' + age + ', to check',
  workerFailed: (age) => withAge('failed', age),
  workerStopped: (age) => withAge('stopped', age),
  workerMerged: (id) => (id ? id + ' merged' : 'merged'),
  workerDone: (id) => (id ? id + ' done' : 'done'),
  workerCanceled: (id) => (id ? id + ' canceled' : 'canceled'),
  workerNotKnown: 'not known',
  cloudMore: (n, names) => '+' + fmtCount(n) + ' more · ' + names,
});

function quietInfo(sinceMs, refNow, now) {
  const raw = fmtAge(sinceMs, refNow);
  const dur = raw && raw !== 'just now' && raw !== 'time not known' && raw !== 'dated ahead' ? raw.replace(/ ago$/, '') : '2 hr';
  const since = shortAt(sinceMs, now) || dur + ' ago';
  return {
    since: new Date(sinceMs).toISOString(),
    word: PRESENCE_WORDS.noNewsFor(dur),
    title: PRESENCE_WORDS.quietTitle(since),
  };
}

/** This computer: in-progress, neither live nor open, newest sign ≥ 2 h old. */
function quietHere(h, task, live, open, now) {
  if (!task || task.state !== 'in-progress' || live || open) return null;
  const times = [parseMs(h.lastUsedAt), parseMs(h.lastReadAt), parseMs(h.lastSavedAt)].filter(Number.isFinite);
  if (!times.length) return null;
  const newest = Math.max(...times);
  if (newest > now || now - newest < QUIET_MS) return null;
  return quietInfo(newest, now, now);
}

/** Another computer or a colleague: in-progress, place itself heard from within 2 h, newest save ≥ 2 h older than that moment. */
function quietThere(sv, task, placeAt, now) {
  if (!task || task.state !== 'in-progress' || !sv) return null;
  const placeMs = parseMs(placeAt);
  const svMs = parseMs(sv.at);
  if (!Number.isFinite(placeMs) || !Number.isFinite(svMs)) return null;
  if (svMs > now || placeMs > now + FUTURE_SKEW_MS) return null;
  if (now - placeMs >= QUIET_MS) return null;
  if (placeMs - svMs < QUIET_MS) return null;
  return quietInfo(svMs, Math.max(now, placeMs), now);
}

const quietTaskOf = (task, quiet) => (quiet && task ? { ...task, kind: 'off', word: quiet.word } : task);

const CLOUD_WORKERS_CAP = 5;
const HELPERS_CAP = 2;
const fmtFigure = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/** v4.27.0: the project a card stands for. With a task it is the task's own project (`taskOn`, sent only when it is
 *  another than the one used last), with that project's own last save and read: what stands on a card belongs together. */
const taskPlaceOf = (x, task) => (task && x && x.taskOn && str(x.taskOn.domain) && str(x.taskOn.project) === task.project ? x.taskOn : null);

/** The place says where it is: an agent in the cloud is no "(terminal)". */
const workerName = (label, id) => str(label).replace(/ \(terminal\)$/, '') || id || 'an agent';

function isOpenWorker(w) {
  const st = str(w && w.state);
  return !w.ended && st !== 'finished' && st !== 'failed' && st !== 'stopped' && st !== 'task-merged';
}

function workerDisplay(w, now) {
  const sentMs = parseMs(w.sent);
  const startedMs = parseMs(w.started);
  const heardMs = parseMs(w.heard);
  const endedMs = parseMs(w.ended && w.ended.at);
  const atMs = parseMs(w.at);
  const finite = [sentMs, startedMs, heardMs, endedMs, atMs].filter(Number.isFinite);
  const newestMs = finite.length ? Math.max(...finite) : NaN;
  if ((w.where === 'cloud' || w.place === 'cloud') && w.asks === true && isOpenWorker(w)) {
    return { word: PRESENCE_WORDS.workerAsks, titleExtra: '', kind: 'waiting', quiet: null, still: false, newestMs };
  }
  if (w.held === true && isOpenWorker(w)) return { word: PRESENCE_WORDS.workerHeld, titleExtra: '', kind: 'off', quiet: null, still: false, newestMs };
  const st = str(w.state);
  if (st === 'sent') {
    const signTimes = [sentMs, startedMs, heardMs, atMs].filter(Number.isFinite);
    const signMs = signTimes.length ? Math.max(...signTimes) : NaN;
    if (Number.isFinite(signMs) && signMs <= now && now - signMs >= QUIET_MS) {
      const q = quietInfo(signMs, now, now);
      return { word: q.word, titleExtra: '', kind: 'off', quiet: q, still: false, newestMs };
    }
    const refMs = Number.isFinite(sentMs) ? sentMs : (Number.isFinite(atMs) ? atMs : startedMs);
    const sAge = Number.isFinite(refMs) ? fmtAge(refMs, now) || 'earlier' : 'earlier';
    const word = PRESENCE_WORDS.workerSent(sAge);
    return { word, titleExtra: '', kind: 'waiting', quiet: null, still: false, newestMs };
  }
  if (st === 'started' || st === 'works' || st === 'last-heard') {
    const signTimes = [startedMs, heardMs, atMs].filter(Number.isFinite);
    const signMs = signTimes.length ? Math.max(...signTimes) : NaN;
    if (Number.isFinite(signMs) && signMs <= now && now - signMs >= QUIET_MS) {
      const q = quietInfo(signMs, now, now);
      return { word: q.word, titleExtra: '', kind: 'off', quiet: q, still: false, newestMs };
    }
    const sAge = Number.isFinite(startedMs) ? fmtAge(startedMs, now) || 'earlier' : 'earlier';
    const word = PRESENCE_WORDS.workerStarted(sAge);
    const laterCandidates = [heardMs, atMs].filter(Number.isFinite);
    const laterMs = laterCandidates.length ? Math.max(...laterCandidates) : NaN;
    const titleExtra = Number.isFinite(laterMs) && (!Number.isFinite(startedMs) || laterMs > startedMs)
      ? PRESENCE_WORDS.workerLastHeard(fmtAge(laterMs, now) || 'earlier')
      : '';
    return { word, titleExtra, kind: 'working', quiet: null, still: false, newestMs };
  }
  if (st === 'no-news') {
    const refMs = Number.isFinite(atMs) ? atMs : (Number.isFinite(heardMs) ? heardMs : startedMs);
    const q = Number.isFinite(refMs)
      ? quietInfo(refMs, now, now)
      : { since: '', word: PRESENCE_WORDS.noNewsFor('2 hr'), title: PRESENCE_WORDS.quietTitle('earlier') };
    return { word: q.word, titleExtra: '', kind: 'off', quiet: q, still: false, newestMs };
  }
  if (st === 'finished') {
    const eMs = Number.isFinite(endedMs) ? endedMs : (Number.isFinite(atMs) ? atMs : startedMs);
    return { word: PRESENCE_WORDS.workerBack(Number.isFinite(eMs) ? fmtAge(eMs, now) || 'earlier' : 'earlier'), titleExtra: '', kind: 'waiting', quiet: null, still: false, newestMs };
  }
  if (st === 'failed') {
    const eMs = Number.isFinite(endedMs) ? endedMs : (Number.isFinite(atMs) ? atMs : startedMs);
    return { word: PRESENCE_WORDS.workerFailed(Number.isFinite(eMs) ? fmtAge(eMs, now) || 'earlier' : 'earlier'), titleExtra: '', kind: 'error', quiet: null, still: false, newestMs };
  }
  if (st === 'stopped') {
    const eMs = Number.isFinite(endedMs) ? endedMs : (Number.isFinite(atMs) ? atMs : startedMs);
    return { word: PRESENCE_WORDS.workerStopped(Number.isFinite(eMs) ? fmtAge(eMs, now) || 'earlier' : 'earlier'), titleExtra: '', kind: 'off', quiet: null, still: false, newestMs };
  }
  if (st === 'task-merged') {
    const tid = TASK_ID_RE.test(str(w.task)) ? str(w.task) : '';
    const ts = str(w.taskState).toLowerCase();
    if (ts === 'canceled') return { word: PRESENCE_WORDS.workerCanceled(tid), titleExtra: '', kind: 'off', quiet: null, still: true, newestMs };
    if (ts === 'done') return { word: PRESENCE_WORDS.workerDone(tid), titleExtra: '', kind: 'ready', quiet: null, still: true, newestMs };
    return { word: PRESENCE_WORDS.workerMerged(tid), titleExtra: '', kind: 'ready', quiet: null, still: true, newestMs };
  }
  return { word: PRESENCE_WORDS.workerNotKnown, titleExtra: '', kind: 'unknown', quiet: null, still: true, newestMs };
}

function dialOf(r, now, answerMs = NaN) {
  let kind = 'unknown';
  let word = PRESENCE_WORDS.roomNotKnown;
  const atStr = r ? str(r.at || r.asOf) : '';
  const atMs = parseMs(atStr);
  const stale = (Number.isFinite(atMs) && now - atMs > ROOM_FRESH_MS)
    || (Number.isFinite(answerMs) && now - answerMs > ROOM_FRESH_MS);
  if (r && r.state === 'fresh' && !stale) {
    if (r.word === 'Room for more') { kind = 'free'; word = PRESENCE_WORDS.roomFree; }
    else if (r.word === 'Busy') { kind = 'busy'; word = PRESENCE_WORDS.roomBusy; }
    else if (r.word === 'Full') { kind = 'full'; word = PRESENCE_WORDS.roomFull; }
  }
  const figs = [];
  const load = r ? num(r.load) : null;
  const cores = r ? num(r.cores) : null;
  const memFree = r ? num(r.memFreeGB) : null;
  if (load !== null && cores !== null && cores > 0) figs.push('load ' + fmtFigure(load) + ' of ' + Math.round(cores) + ' cores');
  if (memFree !== null) figs.push(fmtFigure(memFree) + ' GB free');
  const age = atStr ? fmtAge(atStr, now) || '' : '';
  const parts = [PRESENCE_WORDS.roomPrefix + word];
  if (figs.length) parts.push(figs.join(' · '));
  if (age) parts.push(kind === 'unknown' ? 'as of ' + age : age);
  return { kind, word, title: parts.join(' · '), label: parts.join(', ') };
}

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
  const lookedMs = str(o.looked) ? parseMs(o.looked) : NaN;
  const isNewSince = (isoStr) => {
    if (!Number.isFinite(lookedMs)) return false;
    const t = parseMs(isoStr);
    return Number.isFinite(t) && t > lookedMs && t <= now + FUTURE_SKEW_MS;
  };
  const markNewTask = (task) => (task && task.movedAt && isNewSince(task.movedAt) ? { ...task, isNew: true } : task);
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
    const chatAt = h.chat && str(h.chat.lastUsedAt) ? h.chat.lastUsedAt : (chatOf.has(h.id) ? chatOf.get(h.id) : (chat ? h.lastUsedAt : null));
    const chatAge = str(chatAt) ? fmtAge(chatAt, now) : null;
    const task = chat ? null : taskLineOf(h.task);
    const own = taskPlaceOf(h, task);
    const on = own || h.project;
    const proj = on && str(on.project) ? on.project : '';
    const live = state === 'in-use-now';
    const open = state === 'open-now';
    const quiet = quietHere(h, task, live, open, now);
    const shownTask = markNewTask(quietTaskOf(task, quiet));
    // v4.19.0 (§10): the NEWER of its last save and its last read of the project here; a missing save is
    // never said. With a task the task line is what it is on (picture 09); a read as old as "used" is "used".
    const proof = own || h;
    const saved = Date.parse(proof.lastSavedAt || '') || 0;
    const read = Date.parse(proof.lastReadAt || '') || 0;
    const proofAge = saved || read ? fmtAge(saved >= read ? proof.lastSavedAt : proof.lastReadAt, now) : '';
    const savedHere = !proofAge || (saved < read && state === 'used' && proofAge === age) ? '' : withAge(saved >= read ? 'last save' : 'last read', proofAge);
    const save = task ? '' : savedHere;
    return {
      id: h.id, label: h.label, chat, state, live, open, quiet,
      // v4.18.0 (contract §6, §7): the agent (`<scope>/<machine>`), the ONE Orchestrator tag, its task.
      // v4.24.0: `on` = the project a press opens.
      agent: str(h.agent), orch: !chat && h.role === 'orchestrator', task: shownTask, on: on && str(on.domain) ? { domain: on.domain, project: on.project } : null,
      mono: monogram(h.id, h.label), calls: calls.has(h.id) && calls.get(h.id).some((n) => n > 0) ? calls.get(h.id) : null,
      line: only ? 'its chat only' : chat ? '' : [str(h.place) ? h.place : '', proj || (live ? 'not on a project' : ''), save].filter(Boolean).join(' · '),
      savedHere,
      sub: chatAge ? PRESENCE_WORDS.chatLine + ' ' + chatAge : '',
      used: !quiet && state === 'used' && age ? withAge(USED, age) : '',
      // Open rows by when they opened, the rest by their last call.
      at: (open && Date.parse(h.openSince)) || Date.parse(h.lastUsedAt) || 0,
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
      const quiet = quietThere(sv, task, heard.others[i].changeAt, now);
      const shownTask = markNewTask(quietTaskOf(task, quiet));
      const own = tk ? taskPlaceOf(tk, task) : null;
      const proj = own ? own.project : sv ? str(sv.project) : '';
      const openWord = o1 && (!laneOn || !sv) ? PRESENCE_WORDS.openAtBackup : '';
      const age = sv ? fmtAge(sv.at, now) || 'earlier' : '';
      const ageWord = sv && !task && age !== heard.others[i].age ? withAge('last save', age) : '';
      const rest = [openWord, ageWord || (!task && sv && !proj ? withAge('last save', age) : '')].filter(Boolean).join(' · ');
      return {
        on: tk || sv ? { domain: str((own || tk || sv).domain), project: str((own || tk || sv).project) } : null,
        agent: str((tk || sv || {}).agent), id, orch: mine.some((s) => s.role === 'orchestrator'), task: shownTask, quiet,
        label, mono: monogram(id, label), open: !!o1, at: sv ? sv.at : '', savedAt: own ? str(own.lastSavedAt) : tk ? tk.at : '', headAge: heard.others[i].age,
        proj, rest,
        // "Open at that backup" belongs to a head that says its backup's time.
        line: [openWord, sv ? savedLine(sv, task, heard.others[i].age, now) : ''].filter(Boolean).join(' · '),
      };
    });
    return {
      key: c.key, name: c.name, cloud: c.cloud === true, lane: !c.cloud && (conn.state === 'ok' || conn.state === 'quiet'), asOf: heard.others[i].words, asOfUnknown: !heard.others[i].age,
      hint: c.name.startsWith(UNNAMED_COMPUTER) ? sentence(HOME_WORDS.unnamedHint) : '',
      auto: c.autoBackup === true ? PRESENCE_WORDS.autoThere : '',
      saves: rowsThere,
    };
  });
  // Ideas from the phone: owner-only rows on the cloud box, never counted in saves or whereSentence.
  const rawIdeas = p.cloud && Array.isArray(p.cloud.ideas)
    ? p.cloud.ideas.filter((x) => x && str(x.domain) && str(x.project) && str(x.at) && Number.isFinite(Date.parse(x.at)))
    : [];
  if (rawIdeas.length) {
    const newestByApp = new Map();
    for (const x of rawIdeas) {
      const id = str(x.harness) || 'app';
      const cur = newestByApp.get(id);
      if (!cur || Date.parse(x.at) > Date.parse(cur.at)) newestByApp.set(id, x);
    }
    const cloudPc = others.find((c) => c.cloud);
    const makeIdeaRow = (id, x) => {
      const label = str(x.label) || id;
      const proj = str(x.project);
      const age = fmtAge(x.at, now) || 'earlier';
      const rest = withAge('left an idea', age);
      return {
        idea: true, id, label, mono: monogram(id, label), proj, rest,
        line: proj + ' · ' + rest,
        on: { domain: str(x.domain), project: proj },
        agent: '', orch: false, task: null, open: false, at: x.at,
      };
    };
    if (cloudPc) {
      const rows = cloudPc.saves.slice();
      for (const [id, x] of newestByApp) {
        const idx = rows.findIndex((r) => str(r.id).toLowerCase() === id.toLowerCase());
        if (idx === -1) rows.push(makeIdeaRow(id, x));
        else if (Date.parse(x.at) > (Date.parse(rows[idx].at || '') || 0)) rows[idx] = makeIdeaRow(id, x);
      }
      cloudPc.saves = rows;
    } else {
      const rows = [...newestByApp.entries()].map(([id, x]) => makeIdeaRow(id, x));
      const newestAt = rows.reduce((best, r) => (Date.parse(r.at) > Date.parse(best) ? r.at : best), rows[0].at);
      const age = fmtAge(newestAt, now);
      const knownAge = !!age && age !== 'time not known';
      others.push({
        key: 'cloud', name: PHONE_AND_WEB, cloud: true, lane: false,
        asOf: knownAge ? asOfWords('save', age) : SAVE_TIME_NOT_KNOWN,
        asOfUnknown: !knownAge,
        hint: '', auto: '', saves: rows,
      });
    }
  }
  const people = folk.map((x, i) => {
    const h = heard.others[computers.length + i];
    const known = x.confirmation !== 'never';   // Amendment O1: the name, and nothing else
    return {
      key: 'person:' + String(x.person), name: h.name, known, asOf: h.words,
      // v4.19.0 (C3): the name alone is not enough; Setup's words (shared/words.js WAITING_FOR_GITHUB) say why.
      hint: known ? '' : WAITING_FOR_GITHUB,
      saves: !known ? [] : (Array.isArray(x.saves) ? x.saves : []).filter((s) => s && str(s.label) && str(s.at)).map((s) => {
        const task = taskLineOf(s.task);
        const quiet = quietThere(s, task, h.changeAt, now);
        const shownTask = markNewTask(quietTaskOf(task, quiet));
        const proj = str(s.project);
        const age = fmtAge(s.at, now) || 'earlier';
        const ageWord = task || age === h.age ? '' : withAge('last save', age);
        const rest = [str(s.computer), ageWord || (!proj ? withAge('last save', age) : '')].filter(Boolean).join(' · ');
        return { agent: '', id: str(s.harnessId), label: s.label, mono: monogram(s.harnessId, s.label), orch: s.role === 'orchestrator', task: shownTask, quiet, at: s.at, savedAt: s.at, headAge: h.age,
          domain: str(s.domain), project: proj, proj, rest, on: { domain: str(s.domain), project: proj },
          line: [str(s.computer), savedLine(s, task, h.age, now)].filter(Boolean).join(' · ') };
      }),
    };
  });
  const tc = p.thisComputer && str(p.thisComputer.name) ? p.thisComputer.name : 'This computer';
  // v4.26.0: crew (cloud workers, helpers, computer room dials, plan strip) — shown ONLY when a cloud worker or a plan figure exists.
  const rawWorkers = p.workers && Array.isArray(p.workers.items)
    ? p.workers.items.filter((w) => w && typeof w === 'object' && str(w.id))
    : [];
  const cloudPassTasks = rawWorkers.filter(
    (w) => isOpenWorker(w) && (typeof w.pass === 'boolean' || w.asks === true) && (w.where === 'cloud' || w.place === 'cloud') && str(w.task) && str(w.project),
  );
  if (cloudPassTasks.length) {
    const matchCloud = (t) => cloudPassTasks.filter((w) => str(w.task) === t.id && str(w.project) === t.project);
    const allRows = chips.concat(...others.map((c) => c.saves), ...people.map((x) => x.saves));
    for (const row of allRows) {
      if (row.task && (row.task.state === 'todo' || row.task.state === 'in-progress')) {
        const hits = matchCloud(row.task);
        if (!hits.length) continue;
        const asks = hits.some((w) => w.asks === true);
        row.task = {
          ...row.task,
          word: asks ? PRESENCE_WORDS.placeCloudAsks : PRESENCE_WORDS.placeCloud,
          ...(asks || sentUntaken(p, row.task) ? { untaken: true } : {}),
        };
      }
    }
  }
  if (p.workers && Array.isArray(p.workers.gone) && p.workers.gone.length) {
    for (const row of chips.concat(...others.map((c) => c.saves), ...people.map((x) => x.saves))) {
      const how = row.task && (row.task.state === 'todo' || row.task.state === 'in-progress') ? goneInCloud(p, row.task) : '';
      if (how) row.task = { ...row.task, word: how === 'closed' ? PRESENCE_WORDS.goneClosed : PRESENCE_WORDS.goneFinished, untaken: true };
    }
  }
  const rawPlans = Array.isArray(p.plans)
    ? p.plans.filter((x) => x && typeof x === 'object' && str(x.harness)
      && ((x.five_hour && typeof x.five_hour === 'object') || (x.week && typeof x.week === 'object')))
    : [];
  const cloudWorkersRaw = rawWorkers.filter((w) => w.where === 'cloud' || w.place === 'cloud');
  const findLeadRow = (lead) => {
    if (!lead || typeof lead !== 'object') return null;
    const leadScope = str(lead.scope);
    const leadMachine = str(lead.machine);
    const leadAgent = leadScope && leadMachine ? leadScope + '/' + leadMachine : '';
    if (lead.here === true) {
      return chips.find((c) => leadAgent && c.agent === leadAgent)
        || chips.find((c) => leadScope && c.id === leadScope)
        || null;
    }
    const pc = others.find((c) => !c.cloud && ((str(lead.computerKey) && c.key === str(lead.computerKey)) || (str(lead.computerName) && c.name === str(lead.computerName)))) || null;
    if (!pc) return null;
    return pc.saves.find((s) => leadAgent && s.agent === leadAgent)
      || pc.saves.find((s) => leadScope && s.id === leadScope)
      || null;
  };
  let crew = null;
  if (cloudWorkersRaw.length > 0 || rawPlans.length > 0) {
    // 1. In the cloud box (only when a cloud worker is present).
    let cloudBox = null;
    if (cloudWorkersRaw.length > 0) {
      const built = cloudWorkersRaw.map((w) => {
        const d = workerDisplay(w, now);
        const hId = str(w.harness);
        const label = workerName(w.harnessLabel, hId);
        const domain = str(w.domain);
        const project = str(w.project);
        const taskId = TASK_ID_RE.test(str(w.task)) ? str(w.task) : '';
        const taskTitle = str(w.taskTitle).slice(0, 120);
        const isNew = Number.isFinite(d.newestMs) && isNewSince(d.newestMs);
        return {
          id: str(w.id),
          harness: hId,
          label,
          mono: monogram(hId, label),
          domain,
          project,
          on: domain && project ? { domain, project } : null,
          task: taskId ? { id: taskId, title: taskTitle, kind: d.kind, state: d.quiet ? 'no-news' : str(w.state), word: d.word, isNew } : null,
          word: d.word,
          titleExtra: d.titleExtra,
          quiet: d.quiet,
          still: d.still,
          open: isOpenWorker(w), failed: str(w.state) === 'failed',
          newestMs: d.newestMs,
        };
      }).sort((a, b) => {
        if (a.open !== b.open) return a.open ? -1 : 1;
        if (a.failed !== b.failed) return a.failed ? -1 : 1;   // what failed is not left to the +N line
        const ta = Number.isFinite(a.newestMs) ? a.newestMs : -Infinity;
        const tb = Number.isFinite(b.newestMs) ? b.newestMs : -Infinity;
        return tb - ta;
      });
      const shown = built.slice(0, CLOUD_WORKERS_CAP);
      const extra = built.slice(CLOUD_WORKERS_CAP);
      const phoneRows = [];
      for (const c of others) {
        if (!c.cloud) continue;
        for (const s of c.saves) {
          phoneRows.push({
            id: s.id,
            label: s.label,
            mono: s.mono,
            sub: [PRESENCE_WORDS.phoneAndWeb, s.proj].filter(Boolean).join(' · '),
            word: s.idea ? s.rest : (s.at ? withAge('last save', fmtAge(s.at, now) || 'earlier') : ''),
            on: s.on,
            at: s.at,
            idea: !!s.idea,
          });
        }
      }
      const allTimes = built.map((x) => x.newestMs).concat(phoneRows.map((r) => parseMs(r.at))).filter(Number.isFinite);
      const headAge = allTimes.length ? fmtAge(Math.max(...allTimes), now) || '' : '';
      cloudBox = {
        title: PRESENCE_WORDS.inTheCloud,
        asOf: headAge ? PRESENCE_WORDS.cloudAsOf(headAge) : '',
        workers: shown,
        moreCount: extra.length,
        moreLine: extra.length ? PRESENCE_WORDS.cloudMore(extra.length, extra.map((x) => x.label).join(', ')) : '',
        phoneRows,
      };
    }

    // 2. Helpers attached to their lead's row (on this computer or another).
    const helperLists = new Map();
    const pushHelper = (row, item) => {
      if (!row) return;
      let list = helperLists.get(row);
      if (!list) { list = []; helperLists.set(row, list); }
      list.push(item);
    };
    for (const w of rawWorkers) {
      if (!isOpenWorker(w) || !w.lead || typeof w.lead !== 'object') continue;
      const hId = str(w.harness);
      const label = workerName(w.harnessLabel, hId);
      const taskId = TASK_ID_RE.test(str(w.task)) ? str(w.task) : '';
      const placeUnknown = w.placeUnknown === true || !str(w.where);
      const placePhrase = placeUnknown
        ? PRESENCE_WORDS.placeNotKnown
        : w.where === 'cloud'
          ? 'in the cloud'
          : w.where === 'here'
            ? 'here'
            : 'on ' + (str(w.place) || str(w.where));
      const desc = placeUnknown
        ? [label, PRESENCE_WORDS.placeNotKnown, taskId].filter(Boolean).join(', ')
        : [label + ' ' + placePhrase, taskId].filter(Boolean).join(', ');
      const helper = { mono: monogram(hId, label), label, desc, placeUnknown };
      pushHelper(findLeadRow(w.lead), helper);
    }
    for (const [row, list] of helperLists) {
      row.helpers = {
        shown: list.slice(0, HELPERS_CAP),
        more: Math.max(0, list.length - HELPERS_CAP),
        label: PRESENCE_WORDS.leads + ' ' + list.map((x) => x.desc).join('; '),
      };
    }

    // 3. Open worker on ANOTHER known computer that has no row there yet gets a row in that computer's box.
    for (const w of rawWorkers) {
      if (!isOpenWorker(w) || w.where === 'cloud' || w.place === 'cloud' || w.placeUnknown === true || !str(w.where)) continue;
      let pc = null;
      if (w.where === 'here') {
        if (w.lead && w.lead.here === false) {
          pc = others.find((c) => !c.cloud && ((str(w.lead.computerKey) && c.key === str(w.lead.computerKey)) || (str(w.lead.computerName) && c.name === str(w.lead.computerName)))) || null;
        }
      } else {
        const wLow = str(w.where).toLowerCase();
        const pLow = str(w.place).toLowerCase();
        if (wLow === tc.toLowerCase() || (pLow && pLow === tc.toLowerCase())) continue;
        pc = others.find((c) => !c.cloud && (c.name.toLowerCase() === wLow || (pLow && c.name.toLowerCase() === pLow) || c.key === str(w.where))) || null;
      }
      if (!pc) continue;
      const hId = str(w.harness);
      const label = workerName(w.harnessLabel, hId);
      const exists = pc.saves.some((s) => (hId && s.id === hId) || (!hId && s.label === label));
      if (exists) continue;
      const d = workerDisplay(w, now);
      const domain = str(w.domain);
      const project = str(w.project);
      const taskId = TASK_ID_RE.test(str(w.task)) ? str(w.task) : '';
      const taskTitle = str(w.taskTitle).slice(0, 120);
      const isNew = Number.isFinite(d.newestMs) && isNewSince(d.newestMs);
      pc.saves.push({
        on: domain && project ? { domain, project } : null,
        agent: '',
        id: hId || str(w.id),
        orch: false,
        task: taskId ? { id: taskId, title: taskTitle, kind: d.kind, state: d.quiet ? 'no-news' : str(w.state), word: d.word, isNew } : null,
        quiet: d.quiet,
        label,
        mono: monogram(hId, label),
        open: false,
        at: str(w.at || w.heard || w.started),
        proj: project,
        rest: taskId ? '' : d.word,
        line: [project, d.word].filter(Boolean).join(' · '),
        workerRow: true,
      });
    }

    // 4. Room dials for this computer and each other non-cloud computer.
    const answerMs = parseMs(p.now);
    const rawRoom = p.room && typeof p.room === 'object' ? p.room : null;
    const roomHere = dialOf(rawRoom && rawRoom.here, now, answerMs);
    const otherRooms = rawRoom && Array.isArray(rawRoom.others) ? rawRoom.others : [];
    for (const c of others) {
      if (c.cloud) continue;
      const match = otherRooms.find((r) => r && ((c.key && r.key === c.key) || (c.name && r.name === c.name))) || null;
      c.room = dialOf(match, now, answerMs);
    }

    // 5. Plan strip model.
    const presentApps = chips.map((c) => c.id)
      .concat(...others.filter((c) => !c.cloud).map((c) => c.saves.map((s) => s.id)))
      .concat(cloudWorkersRaw.map((w) => str(w.harness)).filter(Boolean));
    const plans = plansModel(rawPlans, { presentApps, now });

    if (cloudBox || plans) crew = { cloud: cloudBox, roomHere, plans };
    else {   // every plan figure was too old: as if nothing was reported
      for (const c of others) { delete c.room; for (const r of c.saves) delete r.helpers; }
      for (const c of chips) delete c.helpers;
    }
  }

  // v4.27.0: a task that stands in "In the cloud" stands only there; the agent's row says what it did here.
  // The task stays in the model (whose turn, the first sentence); only a row past the cap of five keeps it on screen.
  const inBox = crew && crew.cloud ? crew.cloud.workers.filter((w) => w.open && w.task) : [];
  for (const row of chips.concat(...others.map((c) => c.saves), ...people.map((x) => x.saves))) {
    const t = row.task;
    if (!t || (t.word !== PRESENCE_WORDS.placeCloud && t.word !== PRESENCE_WORDS.placeCloudAsks)) continue;
    if (!inBox.some((w) => w.task.id === t.id && w.project === t.project)) continue;
    row.taskInBox = true;
    if (row.savedHere && !row.used) row.line = [row.line, row.savedHere].filter(Boolean).join(' · ');
    // Elsewhere, as on a row without a task: never the time its head already says.
    const age = row.savedAt ? fmtAge(row.savedAt, now) || 'earlier' : '';
    if (age && age !== row.headAge) row.rest = [row.rest, withAge('last save', age)].filter(Boolean).join(' · ');
  }

  // Failed helpers on this or another computer (not in the cloud): shown at their leader's row
  // until the leader's next handoff (handedOff) or a day, even when crew is otherwise absent.
  const failedLists = new Map();
  for (const w of rawWorkers) {
    if (str(w.state) !== 'failed' || w.handedOff === true) continue;
    if (w.where === 'cloud' || w.place === 'cloud') continue;
    if (!w.lead || typeof w.lead !== 'object') continue;
    const endedMs = parseMs(w.ended && w.ended.at);
    if (Number.isFinite(endedMs) && now - endedMs > DAY_MS) continue;
    const target = findLeadRow(w.lead);
    if (!target) continue;
    const d = workerDisplay(w, now);
    const hId = str(w.harness);
    const label = workerName(w.harnessLabel, hId);
    const taskId = TASK_ID_RE.test(str(w.task)) ? str(w.task) : '';
    let list = failedLists.get(target);
    if (!list) { list = []; failedLists.set(target, list); }
    list.push({
      id: str(w.id),
      label,
      kind: d.kind,
      word: d.word,
      task: taskId,
      atMs: Number.isFinite(d.newestMs) ? d.newestMs : -Infinity,
    });
  }
  for (const [row, list] of failedLists) {
    list.sort((a, b) => b.atMs - a.atMs);
    row.failedHelpers = list;
  }

  const tasks = chips.concat(...others.concat(people).map((c) => c.saves)).filter((c) => c.task);
  return { thisComputer: tc, chips, folded, moreLine, idleLine, idleCount: later.length, others, people,
    crew,
    connection: conn, backupConnected: !!(p.lane && p.lane.backupConnected === true), cloudSetUp: !!(p.cloud && p.cloud.setUp === true),
    teamRoutes: teamRoutes(people, p.teams, now),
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

/** v4.27.0: the cloud takes the place on the right while no other computer and no colleague stands there. PURE. */
export function cloudOnRight(m) {
  const list = m && Array.isArray(m.others) ? m.others : [];
  const cloud = !!(m && m.crew && m.crew.cloud) || list.some((c) => c.cloud);
  return cloud && !list.some((c) => !c.cloud) && !((m && m.teamRoutes) || []).length;
}

/** The lines drawn on "Who is working where", only for places the markup really draws. PURE. */
export function whoLines(m, o = {}) {
  if (!m) return [];
  const hasBackup = typeof o.backup === 'boolean' ? o.backup : m.backupConnected === true;
  const lines = [];
  for (const c of m.chips || []) {
    lines.push({ id: 'a:' + c.id, from: 'a:' + c.id, to: 'cur', tone: 'on' });
  }
  if (hasBackup) {
    lines.push({ id: 'out', from: 'cur', to: 'backup', tone: m.connection && m.connection.state === 'stopped' ? 'need' : 'on' });
  }
  const allOthers = Array.isArray(m.others) ? m.others : [];
  const pcs = allOthers.filter((c) => !c.cloud).slice(0, PRESENCE_CAPS.computers);
  const clouds = allOthers.filter((c) => c.cloud);
  if (hasBackup) {
    for (const c of pcs) {
      lines.push({ id: 'pc:' + c.key, from: 'backup', to: 'pc:' + c.key, tone: 'on' });
    }
    if (m.crew && m.crew.cloud) {
      lines.push({ id: 'pc:cloud', from: 'backup', to: 'pc:cloud', tone: 'on' });
    } else {
      for (const c of clouds) {
        lines.push({ id: 'pc:' + c.key, from: 'backup', to: 'pc:' + c.key, tone: m.cloudSetUp ? 'on' : 'idle' });
      }
    }
  } else if (cloudOnRight(m)) {
    // Without a backup the cloud stands beside this computer: one line, straight from The Curator.
    for (const key of m.crew && m.crew.cloud ? ['cloud'] : clouds.map((c) => c.key)) {
      lines.push({ id: 'pc:' + key, from: 'cur', to: 'pc:' + key, tone: m.crew && m.crew.cloud || m.cloudSetUp ? 'on' : 'idle' });
    }
  }
  for (const t of m.teamRoutes || []) {
    if (!t.known) continue;
    const tid = 'team:' + t.key;
    lines.push({ id: tid, from: 'cur', to: tid, tone: 'on' });
    for (const p of t.people || []) {
      const pid = String(p.key || '').startsWith('person:') ? p.key : 'person:' + p.key;
      lines.push({ id: pid, from: tid, to: pid, tone: 'on' });
    }
  }
  return lines;
}
