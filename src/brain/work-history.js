/**
 * src/brain/work-history.js — v4.23.0: WHAT HAPPENED ACROSS ALL PROJECTS, from the save history.
 *
 * Pro's Home asks one question no other page answers: which project was worked on when, and where did another
 * agent or computer step in. The answer is the saves themselves, so there is NO SECOND READER of the journals:
 * each project is read by working-state.js listProjectSaves (its caps, its guards, its fast-lane copies), and a
 * save is named by save-names.js and computers.js like on every other screen. This file only
 *   · decides which projects must be read again (file sizes and times, never contents),
 *   · keeps the last KEEP_DAYS of them, and
 *   · counts them into the computer's own local days (workView, pure).
 *
 * WHAT IT COSTS. No git, no network, no timer, nothing written. A reading stats the state files; a project whose
 * files are as they were is not opened, nor is one whose files were last written before the days shown. The kept
 * saves are released after 15 minutes unused (idle-caches.js).
 *
 * WHAT IT CANNOT KNOW, and says: a journal longer than the store reads (`cut`), a project that cannot be read
 * (`unread`), agents' folders beyond what the store lists (`partial`), a save dated
 * later than now (`ahead`), and other computers' saves, which arrive with their backups.
 */
import path from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import {
  scanStateLayout, listProjectSaves, readHandoffAt, stateRoot, resolveInsideState, isSafeSegment, machineId, installId,
  CURRENT_FILENAME, PREVIOUS_FILENAME, JOURNAL_FILENAME,
} from './working-state.js';
import { listDomains } from './files.js';
import { getDomainsDir, getComputerName } from './config.js';
import { loadLaneView, laneChildNames } from './lane-read.js';
import { normaliseHarness, harnessRowLabel } from './harness-names.js';
import { saveNamesFrom, connectedClaudeRows } from './save-names.js';
import { readComputerFiles, namedComputers, resolveOwnName, osComputerName } from './computers.js';
import { groupComputers2, installIdOfMachine } from '../public/next/shared/machine-name.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';
import { sessionsFromUsage, projectUseByDomain, harnessOfSession } from './in-use.js';
import { localDateStamp } from './local-date.js';
import { registerIdleCache } from './idle-caches.js';
import { firstStep } from './first-step.js';

export const RANGES = Object.freeze({ day: 1, week: 7, month: 30 });
/** The days one can look back: the longest range. */
export const KEEP_DAYS = RANGES.month;
/** At most this many headlines of one day in an answer (`list.total` says how many there are). */
export const LIST_MAX = 300;
/** How much of each journal's end is read: at about 700 bytes a save, a month of a hundred saves a day by one agent. */
export const TAIL_BYTES = 2 * 1024 * 1024;
/** A file last written this long before the first day shown holds no save of those days (clocks of two computers differ a little). */
const QUIET_MARGIN_MS = 2 * 24 * 60 * 60 * 1000;

/** Two computers' clocks differ a little: only a save dated later than this from now is dated in the future. */
export const CLOCK_MARGIN_MS = 5 * 60 * 1000;

/** The next step of a project's last handoff is told up to here (its row shows two lines, pointing at it all of it). */
export const NEXT_MAX = 600;
/** The headlines a bar tells when one points at it, and how much of each. */
export const BAR_TOP = 3;
const BAR_HEADLINE = 120;

/** Local midnight, `back` days before the day of `now`. */
export function dayStart(now, back = 0) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}

// ── Reading ──────────────────────────────────────────────────────────────

/** What a save says happened to a task, from the record alone: a plan that sets it to merged, a report of done or blocked. [{ kind, ids }] */
export function marksOf(s) {
  const by = { merged: [], done: [], blocked: [] };
  for (const t of s.tasks || []) {
    if (s.kind === 'spec') { if (t.change && !t.change.new && t.change.state === 'merged') by.merged.push(t.id); } else if (t.state === 'done' || t.state === 'blocked') by[t.state].push(t.id);
  }
  return Object.keys(by).filter((k) => by[k].length).map((kind) => ({ kind, ids: by[kind] }));
}

const cache = new Map();   // `<domain>/<project>` → { fp, value }
let laneSeen = null;       // the lane's view as it was read last (the same object while nothing arrived)
let flying = null;
const touch = registerIdleCache('work-history', { size: () => cache.size, clear: () => { cache.clear(); } });
/** TEST-ONLY */
export function __resetWorkHistory() { cache.clear(); laneSeen = null; flying = null; }
/** TEST-ONLY: how many projects the last reading opened, looked at, and left closed because they are old. */
export const lastRead = { opened: 0, looked: 0, quiet: 0 };

const statOf = async (abs) => { try { const s = await stat(abs); return s.isFile() ? s : null; } catch { return null; } };
const dirsIn = async (abs) => {
  try { return (await readdir(abs, { withFileTypes: true })).filter((e) => e.isDirectory() && isSafeSegment(e.name)).map((e) => e.name); } catch { return []; }
};

/** The sizes and times of one project's state files: { fp, newest (ms), long: [pair whose journal is longer than the store reads] }. */
export async function lookAt(domain, prefix, scopes) {
  const parts = [];
  const long = [];
  let newest = 0;
  for (const scope of scopes) {
    const abs = resolveInsideState(domain, prefix + scope);
    if (!abs) continue;
    for (const machine of await dirsIn(abs)) {
      const [j, c, p] = await Promise.all([JOURNAL_FILENAME, CURRENT_FILENAME, PREVIOUS_FILENAME].map((f) => statOf(path.join(abs, machine, f))));
      if (!c && !j) continue;
      for (const s of [j, c, p]) { parts.push(s ? `${s.size}:${s.mtimeMs}` : '-'); if (s && s.mtimeMs > newest) newest = s.mtimeMs; }
      parts.push(`${scope}/${machine}`);
      if (j && j.size > TAIL_BYTES) long.push(`${scope}/${machine}`);
    }
  }
  return { fp: parts.join('|'), newest, long };
}

async function readProject(domain, project, from, long) {
  const r = await listProjectSaves(domain, { project, tailBytes: TAIL_BYTES });
  if (!r || !r.ok) return { unread: true, saves: [], cutFrom: null, partial: false };
  const pairs = new Map(r.pairs.map((p) => [`${p.scope}/${p.machine}`, p]));
  const oldest = new Map();
  const saves = [];
  for (const s of r.saves) {
    const k = `${s.scope}/${s.machine}`;
    if (!(oldest.get(k) <= s.at)) oldest.set(k, s.at);
    if (s.at < from) continue;
    const p = pairs.get(k);
    saves.push({
      at: s.at, scope: s.scope, machine: s.machine, on: s.savedOn || s.machine, harness: s.harness, headline: s.headline, model: s.model, marks: marksOf(s),
      full: !!p && s.kind !== 'spec' && (p.currentAt === s.at || p.previousAt === s.at), plan: s.kind === 'spec' ? s.version || 0 : null,
    });
  }
  // Only the end of a very long journal is read: the days before its first line read here are not known.
  let cutFrom = null;
  for (const k of long) { const o = oldest.get(k); if (o > from && !(cutFrom >= o)) cutFrom = o; }
  // What comes next, in the words of the project's last handoff (one file, already known to be there).
  const last = r.pairs.filter((p) => Number.isFinite(p.currentAt)).sort((a, b) => b.currentAt - a.currentAt)[0];
  let next = '';
  if (last && saves.length) { const h = await readHandoffAt(domain, { project, scope: last.scope, machine: last.machine, at: new Date(last.currentAt).toISOString() }); next = h && h.ok && h.text ? firstStep(h.text, NEXT_MAX) : ''; }
  return { unread: false, saves, cutFrom, partial: r.foldersLeftOut === true, next };
}

/** Every save since `from` of every project on this computer: [{ domain, project, saves, unread, cutFrom }]. Never throws. */
async function readSaves(from) {
  touch();
  let lane = null;
  try { lane = await loadLaneView(); } catch { lane = null; }
  if (lane !== laneSeen) { cache.clear(); laneSeen = lane; }
  const count = { opened: 0, looked: 0, quiet: 0 };
  const out = [];
  const seen = new Set();
  let domains = [];
  try { domains = await listDomains(); } catch { domains = []; }
  for (const domain of domains) {
    let layout;
    try { layout = await scanStateLayout(domain); } catch { continue; }
    if (!layout.ok) continue;
    const list = layout.projects.map((p) => ({ project: p.project, prefix: `${p.project}/`, scopes: null }));
    if (layout.defaultScopeDirs.length) list.unshift({ project: domain, prefix: '', scopes: layout.defaultScopeDirs });
    for (const p of list) {
      const key = `${domain}/${p.project}`;
      seen.add(key);
      count.looked++;
      const look = await lookAt(domain, p.prefix, p.scopes || await dirsIn(p.prefix ? resolveInsideState(domain, p.project) : stateRoot(domain)));
      const onLane = !!lane && laneChildNames(lane, domain, p.prefix.replace(/\/$/, '')).length > 0;
      if (!onLane && look.newest < from - QUIET_MARGIN_MS) { cache.delete(key); count.quiet++; out.push({ domain, project: p.project, saves: [], unread: false, cutFrom: null }); continue; }
      const had = cache.get(key);
      let value = had && had.fp === look.fp && had.from <= from ? had.value : null;
      if (!value) {
        count.opened++;
        try { value = await readProject(domain, p.project, from, look.long); } catch { value = { unread: true, saves: [], cutFrom: null }; }
        // One that could not be read is asked again next time.
        if (value.unread) cache.delete(key); else cache.set(key, { fp: look.fp, from, value });
      }
      out.push({ domain, project: p.project, ...value });
    }
  }
  for (const k of cache.keys()) if (!seen.has(k)) cache.delete(k);
  Object.assign(lastRead, count);
  return out;
}

/** What names a save and says who works now: this computer's own files and its log of The Curator's use. No git. */
export async function readNames(projects, now) {
  let sessions = [];
  try { sessions = sessionsFromUsage(await (await import('./mcp-usage.js')).readUsageLinesUnion()); } catch { sessions = []; }
  let installs = [];
  try { installs = await (await import('./installs.js')).localInstallsHere(); } catch { installs = []; }
  const own = [machineId(), ...installs.map((x) => x.machineId)].filter(Boolean);
  const ids = [...new Set([installId(), ...installs.map((x) => x.installId)].filter(Boolean))];
  let connected = [];
  try { connected = await connectedClaudeRows(); } catch { connected = []; }
  let files = [];
  try { files = await readComputerFiles(getDomainsDir()); } catch { files = []; }
  let setting = null;
  try { setting = getComputerName(); } catch { setting = null; }
  const hereName = resolveOwnName({ setting, platform: process.platform, osName: (await osComputerName()) || '' }).name;
  const seen = [...new Set([...own, ...projects.flatMap((p) => p.saves.map((s) => s.on))])];
  const groups = groupComputers2({ files, installIdsHere: ids, machinesSeen: seen });
  const names = namedComputers(groups, { hereName });
  const byMachine = new Map();
  const computerOf = (machine) => {
    let c = byMachine.get(machine);
    if (!c) {
      const g = groups.find((x) => (x.machineIds || []).includes(machine) || (x.installIds || []).includes(installIdOfMachine(machine)));
      const here = own.includes(machine) || !!(g && g.here);
      c = here ? { key: 'here', name: hereName, here: true } : { key: g ? g.key : `host:${machine}`, name: g && names.get(g.key) ? names.get(g.key).name : UNNAMED_COMPUTER, here: false };
      byMachine.set(machine, c);
    }
    return c;
  };
  const { nameOf } = saveNamesFrom({ here: own, sessions, connected });
  const idOf = new Map();
  const agentOf = (s) => {
    const raw = s.harness || '';
    if (!idOf.has(raw)) { let n = null; try { n = raw ? normaliseHarness(raw) : null; } catch { n = null; } idOf.set(raw, n && n.id ? n.id : null); }
    return { id: idOf.get(raw), name: nameOf({ harness: raw, at: s.at, machine: s.on }, raw || 'An agent harness') };
  };
  const savesHere = projects.flatMap((p) => p.saves.filter((s) => computerOf(s.on).here).map((s) => ({ at: s.at, harnessId: agentOf(s).id })));
  const use = projectUseByDomain(sessions, { now, harnessOf: (s) => harnessOfSession(s, savesHere, connected) });
  const working = [...use.values()].filter((e) => e.inUseNow).map((e) => ({
    domain: e.domain, project: e.project,
    agents: e.harnesses.filter((h) => h.inUseNow).map((h) => ({ id: h.id, name: harnessRowLabel(h.id) || h.id, at: h.lastUsedAt })),
  }));
  return { agentOf, computerOf, working };
}

/** The facts workView counts: every save of the last KEEP_DAYS with who made it and where. One reading at a time. */
export function workFacts(now = Date.now()) {
  if (flying) return flying;
  flying = (async () => {
    const read = await readSaves(dayStart(now, KEEP_DAYS - 1));
    const { agentOf, computerOf, working } = await readNames(read, now);
    return {
      now, working,
      projects: read.map((p) => ({
        domain: p.domain, project: p.project, unread: p.unread, cutFrom: p.cutFrom, partial: p.partial === true, next: p.next || '',
        saves: p.saves.map((s) => ({ ...s, agent: agentOf(s), computer: computerOf(s.on) })).sort((a, b) => a.at - b.at),
      })),
    };
  })().finally(() => { flying = null; });
  return flying;
}

// ── Counting (pure) ──────────────────────────────────────────────────────

/** Two saves by different hands? Another computer, or another agent when both saves say which one they are. */
const otherHand = (a, b) => a.computer.key !== b.computer.key || !!(a.agent.id && b.agent.id && a.agent.id !== b.agent.id);

/** The agent and computer that saved a project most in the days kept (the newer one when two are equal); null without a save. */
export function mainHand(saves) {
  const by = new Map();
  for (const s of saves) {
    if (!s.agent.id) continue;   // a save that does not say who made it is nobody's evidence
    const k = `${s.agent.id}\n${s.computer.key}`;
    const e = by.get(k) || { n: 0, at: 0, hand: s };
    e.n++; if (s.at >= e.at) { e.at = s.at; e.hand = s; }
    by.set(k, e);
  }
  const best = [...by.values()].sort((a, b) => b.n - a.n || b.at - a.at)[0];
  return best ? { agent: best.hand.agent, computer: best.hand.computer } : saves.length ? { agent: { id: null, name: '' }, computer: saves[saves.length - 1].computer } : null;
}

/** How often the project went from one hand to another. A save that does not name its agent changes nothing by itself. */
export function handChanges(saves) {
  let n = 0;
  let last = null;
  for (const s of saves) {
    if (last && otherHand(last, s)) n++;
    last = s.agent.id || !last || last.computer.key !== s.computer.key ? s : last;
  }
  return n;
}

function choices(saves, idOf, nameOf) {
  const by = new Map();
  for (const s of saves) {
    const id = idOf(s);
    const e = by.get(id) || { id, names: new Set(), n: 0, here: s.computer.here };
    e.n++; e.names.add(nameOf(s));
    by.set(id, e);
  }
  return [...by.values()].sort((a, b) => b.n - a.n || String(a.id).localeCompare(String(b.id)));
}

/** At most this many projects say what happened since the person last looked. */
export const SINCE_MAX = 50;
/** What was saved after `since`, ONE line per project, the newest first: its newest save, how many, and by how many agents. */
function sinceView(all, since) {
  const rows = all.map((p) => {
    const l = p.saves.filter((s) => s.at > since);
    const s = l[l.length - 1];
    return s && { at: s.at, row: { domain: p.domain, project: p.project, n: l.length, hands: new Set(l.map((x) => `${x.agent.id}\n${x.computer.key}`)).size, at: new Date(s.at).toISOString(), agentId: s.agent.id, agent: s.agent.name, computer: s.computer.name, here: s.computer.here, headline: s.headline, plan: s.plan } };
  }).filter(Boolean).sort((a, b) => b.at - a.at);
  return { from: new Date(since).toISOString(), rows: rows.slice(0, SINCE_MAX).map((x) => x.row), more: Math.max(0, rows.length - SINCE_MAX) };
}

const cutWords = (t, n) => { const s = String(t || ''); return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
/**
 * One bar in words, from its saves (oldest first): `last` the handoff a press opens, `who` the hands in their order,
 * `models`, `top` the newest headlines, `marks` what happened to tasks. `hand`: the agent that begins here, when the
 * work changed hands (or begins) in it.
 */
function barOf(list, hand) {
  const h = list.filter((s) => s.plan === null);
  const last = h[h.length - 1] || list[list.length - 1];
  const who = [];
  for (const s of list) if (!who.length || otherHand(who[who.length - 1], s)) who.push(s);
  const marks = {};
  for (const s of list) for (const m of s.marks || []) marks[m.kind] = [...new Set([...(marks[m.kind] || []), ...m.ids])];
  return {
    last: { at: new Date(last.at).toISOString(), stream: last.scope, machine: last.machine },
    who: who.slice(-3).map((s) => ({ id: s.agent.id, agent: s.agent.name, computer: s.computer.name })), hands: who.length,
    models: [...new Set(h.map((s) => s.model).filter(Boolean))].slice(0, 3),
    top: h.slice(-BAR_TOP).reverse().map((s) => ({ at: new Date(s.at).toISOString(), headline: cutWords(s.headline, BAR_HEADLINE) })),
    ...(Object.keys(marks).length ? { marks } : {}), ...(hand ? { hand } : {}),
  };
}

/**
 * The page's answer over the facts. Pure.
 *   o = { range: 'day'|'week'|'month', day?: 'YYYY-MM-DD', agent?: id, computer?: key, since?: ms (what was saved after it, one line per project: `since`) }
 * A filter that names nothing in these days is no filter, and the answer says which are in force.
 *   boxes  a day: 24 hours; a week: 7 days of 12 two-hour parts; a month: 30 days. Each `n` handoffs (`o` of them by
 *          another hand) and, apart, `p` saves of the plan. A bar (a part; in a day and a month the box) also says what
 *          one reads when pointing at it (v4.24.1): barOf().
 */
export function workView(facts, o = {}) {
  const { now } = facts;
  const range = Object.prototype.hasOwnProperty.call(RANGES, o.range) ? o.range : 'week';
  const kept = [];
  for (let i = KEEP_DAYS - 1; i >= 0; i--) kept.push(localDateStamp(new Date(dayStart(now, i))));
  const first = dayStart(now, KEEP_DAYS - 1);
  const end = dayStart(now, -1);
  const soon = now + CLOCK_MARGIN_MS;
  let ahead = 0;
  const all = facts.projects.map((p) => {
    const inDays = p.saves.filter((s) => { if (s.at >= end || s.at > soon) { ahead++; return false; } return s.at >= first; });
    const main = mainHand(inDays);
    return { ...p, main, saves: inDays.map((s) => ({ ...s, date: localDateStamp(new Date(s.at)), other: otherHand(main, s) })) };
  });
  const every = all.flatMap((p) => p.saves);

  const AGENT_UNSAID = 'unsaid';
  const agentId = (s) => s.agent.id || AGENT_UNSAID;
  const agents = choices(every, agentId, (s) => s.agent.name)
    .map((e) => ({ id: e.id, n: e.n, name: e.id === AGENT_UNSAID ? 'Agent not named' : e.names.size === 1 ? [...e.names][0] : (harnessRowLabel(e.id) || [...e.names][0]).replace(/ \(.*\)$/, '') }));
  const computers = choices(every, (s) => s.computer.key, (s) => s.computer.name).map((e) => ({ id: e.id, n: e.n, name: [...e.names][0], here: e.here }));
  const agent = agents.some((a) => a.id === o.agent) ? o.agent : null;
  const computer = computers.some((c) => c.id === o.computer) ? o.computer : null;
  const passes = (s) => (!agent || agentId(s) === agent) && (!computer || s.computer.key === computer);

  const shown = kept.slice(-RANGES[range === 'day' ? 'month' : range]);
  const newest = every.reduce((d, s) => (passes(s) && s.date > d && shown.includes(s.date) ? s.date : d), '');
  const day = shown.includes(o.day) ? o.day : newest || shown[shown.length - 1];
  const days = range === 'day' ? [day] : shown;
  const at = new Map(days.map((d, i) => [d, i]));

  const working = new Map();
  for (const w of facts.working) {
    const hits = all.filter((p) => p.project.toLowerCase() === String(w.project).toLowerCase() && (!w.domain || p.domain.toLowerCase() === String(w.domain).toLowerCase()));
    if (hits.length === 1) working.set(hits[0], w.agents);   // a name two domains have, and no domain said: nobody's
  }
  const rows = [];
  for (const p of all) {
    const inRange = p.saves.filter((s) => at.has(s.date));
    const mine = inRange.filter(passes);
    const now1 = !computer || computer === 'here' ? (working.get(p) || []).filter((a) => !agent || a.id === agent) : [];
    if (!mine.length && !now1.length) continue;
    const boxes = (range === 'day' ? Array.from({ length: 24 }) : days).map(() => ({ n: 0, p: 0, o: 0 }));
    if (range === 'week') for (const b of boxes) b.parts = Array.from({ length: 12 }, () => ({ n: 0, p: 0, o: 0 }));
    const bars = new Map();   // the box or part one points at → its saves, and the hand that begins in it
    let before = null;
    for (const s of mine) {
      const hour = new Date(s.at).getHours();
      const box = boxes[range === 'day' ? hour : at.get(s.date)];
      const bar = box.parts ? box.parts[hour >> 1] : box;
      for (const b of box.parts ? [box, bar] : [box]) { if (s.plan === null) { b.n++; if (s.other) b.o++; } else b.p++; }
      if (!bars.has(bar)) bars.set(bar, { list: [], hand: null });
      const e = bars.get(bar);
      e.list.push(s);
      if (s.agent.name && (!before || otherHand(before, s))) e.hand = { id: s.agent.id, name: s.agent.name };
      before = s.agent.id || !before || before.computer.key !== s.computer.key ? s : before;
    }
    for (const [bar, e] of bars) Object.assign(bar, barOf(e.list, e.hand));
    const handoffs = mine.filter((s) => s.plan === null).length;
    rows.push({
      domain: p.domain, project: p.project, saves: handoffs, plans: mine.length - handoffs, next: p.next || '', by: p.main ? { agent: p.main.agent.name, computer: p.main.computer.name, here: p.main.computer.here } : null,
      // Changes of hand are a fact about the whole project, so with a filter on they are not said.
      changes: agent || computer ? null : handChanges(inRange), boxes, newest: mine.length ? mine[mine.length - 1].at : 0, now: now1,
    });
  }
  rows.sort((a, b) => b.saves - a.saves || b.newest - a.newest || a.project.localeCompare(b.project));

  const onDay = all.flatMap((p) => p.saves.filter((s) => s.date === day && passes(s)).map((s) => ({ p, s }))).sort((a, b) => b.s.at - a.s.at);
  const iso = (ms) => new Date(ms).toISOString();
  const others = computers.filter((c) => !c.here).map((c) => ({ name: c.name, newest: iso(every.reduce((m, s) => (s.computer.key === c.id && s.at > m ? s.at : m), 0)) }));
  return {
    ok: true, now: iso(now), range, today: kept[kept.length - 1], days, day, firstDay: kept[0], agent, computer, agents, computers,
    totals: { saves: rows.reduce((n, r) => n + r.saves, 0), plans: rows.reduce((n, r) => n + r.plans, 0), projects: rows.filter((r) => r.saves + r.plans).length },
    // Projects without a line above; with a filter on they are not told, as the changes of hand are not.
    quiet: agent || computer ? [] : all.filter((p) => !p.unread && !rows.some((r) => r.domain === p.domain && r.project === p.project)).map((p) => p.project),
    rows: rows.map(({ newest: n, ...r }) => r),
    list: {
      total: onDay.length,
      saves: onDay.slice(0, LIST_MAX).map(({ p, s }) => ({
        at: iso(s.at), domain: p.domain, project: p.project, agentId: s.agent.id, agent: s.agent.name, computer: s.computer.name, here: s.computer.here,
        other: s.other, headline: s.headline, plan: s.plan, full: s.full, ...((s.marks || []).length ? { marks: s.marks } : {}), stream: s.scope, machine: s.machine,
      })),
    },
    others, ahead,
    ...(Number.isFinite(o.since) ? { since: sinceView(all, o.since) } : {}),
    unread: all.filter((p) => p.unread).map((p) => ({ domain: p.domain, project: p.project })),
    cut: all.filter((p) => p.cutFrom).map((p) => ({ domain: p.domain, project: p.project, from: iso(p.cutFrom) })),
    partial: all.filter((p) => p.partial).map((p) => ({ domain: p.domain, project: p.project })),
    // Nothing at all in the days kept is told apart from "no project here".
    projectsHere: all.length,
  };
}

/** GET /api/work. */
export async function workHistory(o = {}, now = Date.now()) { return workView(await workFacts(now), o); }
