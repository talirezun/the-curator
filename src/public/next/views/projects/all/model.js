// views/projects/all/model.js — ALL PROJECTS (v4.26.0): the words and places of the page. PURE, no DOM.
//
// A task is one line with four stops (Planned, Built, Checked, Merged); its sign stands where it is now:
//   todo  not started · go  an agent has it · wait  it waits for an agent · need  it waits for this person · done
// The state's word is the project page's (tasks.js taskMark), a review's result too (panel.js reviewFacts), and amber is
// exactly the server's `needsYou`. Worker and presence facts come from Home's own functions via facts.js.

import { taskMark, harnessHalf, isFinished } from '../tasks.js';
import { reviewFacts } from '../panel.js';
import { monogram } from '../model.js';
import { agentRows, rowOfAgent } from '../../../shared/agent-rows.js';
import { fmtAge, fmtAgeSkew } from '../../../shared/format.js';
import { PHONE_AND_WEB } from '../../../shared/words.js';
import { workerForTask, agentFact, roomForBuilder, harnessMatches } from './facts.js';

export const STOPS = Object.freeze(['Planned', 'Built', 'Checked', 'Merged']);
/** Running plans show 6 open tasks; finished plans, opened, show all their tasks. Needs are never among those left out. */
export const OPEN_SHOWN = 6;
export const DONE_SHOWN = 4;
export const TASKS_SHOWN = OPEN_SHOWN;
export const ROWS_SHOWN = 4;
/** Fallback for in use now when `who` is null (brain/in-use.js IN_USE_NOW_MS). */
export const NOW_MS = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const ms = (v) => (typeof v === 'number' ? v : Date.parse(v || '')) || 0;
const age = (v, now) => (v ? fmtAgeSkew(v, now) || '' : '');
const restOf = (name) => str(name).split(' · ').slice(1).join(' · ');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
export const keyOf = (p) => p.domain + '/' + p.project;

/** An agent (or a person) at a stop: { mono, name, place }. `you`: this person, no agent. */
const YOU = Object.freeze({ mono: '', name: 'you', place: '', you: true });
function whoOf(name, harness) {
  if (!str(name)) return null;
  const place = restOf(name);
  return { mono: monogram(harness || null, name), name: harnessHalf(name), place, ...(place === PHONE_AND_WEB ? { cloud: true } : {}) };
}

const stopWithWorker = (w) => ({
  mono: w.mono,
  name: w.label,
  place: w.place,
  ...(w.cloud ? { cloud: true } : {}),
  since: w.word,
  ...(w.quiet ? { quiet: true, sinceTitle: w.quiet.title } : w.titleExtra ? { sinceTitle: w.titleExtra } : {}),
});

const workerMeta = (w) => (w ? { id: w.id, state: w.state, open: w.open, started: w.started, endedAt: w.endedAt, at: w.at || w.heard || w.started } : null);
const heldAfterPlan = (w, p) => {
  if (!w) return false;
  if (w.open) return true;
  const savedMs = ms(p && p.saved);
  return !savedMs || ms(w.endedAt) > savedMs;
};

/** One task's line. p = the server's plan, rows = its real agents, busy = Set of harness ids at work on it here, who = presence slice. Pure. */
export function lineOf(t, p, o) {
  const { now, rows, busy, who = null } = o;
  const row = (agent) => rowOfAgent(rows, agent);
  const agentAt = (name, agent) => { const r = row(agent); return whoOf(r ? r.name : name, r && r.harness); };
  const planner = p.team && p.team.planner && !p.team.planner.here ? whoOf([p.team.planner.name, p.team.planner.agent].filter(Boolean).join(' · ')) : whoOf(p.planner.name, p.planner.harness);
  const builderRow = row(t.byAgent);
  const reviewerRow = row(t.reviewAgent);
  const builder = agentAt(t.by, t.byAgent) || (t.offeredTo ? whoOf(t.offeredTo.name) : null);
  const reviewer = agentAt(t.review, t.reviewAgent) || (t.offeredReview ? whoOf(t.offeredReview.name) : null);
  const merger = t.merge === 'you' ? (p.team && str(t.waitsFor) ? whoOf(t.waitsFor) : YOU) : planner;
  const heard = (agent) => { const r = row(agent); return r ? ms(r.lastSaved) : 0; };
  const inUse = (agent) => { const r = row(agent); return !!r && r.here === true && (now - heard(agent) <= NOW_MS || busy.has(r.harness)); };
  const mine = (person) => !p.team || !person || person.here === true;
  const pr = t.pr && str(t.pr.label);
  const finished = isFinished(t);
  const review = finished || t.state !== 'in-review' ? null : reviewFacts({ ...t, review: t.review || (t.reviewPerson && t.reviewPerson.name) || null }, null, now);

  const at = (pos, tok, say, x = {}) => ({
    id: t.id, title: t.title, key: keyOf(p) + '/' + t.id, pos, tok,
    live: x.live === true,
    signKey: x.signKey || '',
    quiet: x.quiet === true,
    blocked: t.state === 'blocked',
    worker: x.worker || null,
    say, act: x.act || null, copy: x.copy === true,
    mark: taskMark(t), stops: x.stops || [planner, builder, reviewer, merger],
  });

  if (t.state === 'merged') {
    const a = age(t.since, now);
    return at(3, 'done', t.merge === 'you' && !p.team ? (a ? 'By you, ' + a + '.' : 'By you.') : (a ? cap(a) + '.' : ''));
  }
  if (t.state === 'done') {
    const a = age(t.since, now);
    return at(3, 'done', a ? 'Finished ' + a + '.' : 'Finished.');
  }
  // Who asks is the server's answer (brain/task-asker.js), the same on Home and on the project's page.
  const asker = t.asked ? (t.asked.by === 'planner' ? planner : agentAt(t.asked.name, t.asked.agent)) : null;
  if (t.needsYou === 'blocked') return at(1, 'need', str(t.note) ? (asker && asker.name ? asker.name + ' asks: ' : '') + '“' + str(t.note) + '”' : 'It waits for your answer.', { act: { label: 'Answer', kind: 'task' } });
  if (t.needsYou === 'accept') {
    const check = t.state === 'in-review' || !!t.offeredReview;
    return at(check ? 2 : 0, 'need', check ? 'You are asked to check it.' : 'You are asked to build it.', { act: { label: 'Read and answer', kind: 'project' } });
  }
  if (t.needsYou === 'merge') {
    const closed = t.github && t.github.state === 'closed';
    // v4.26.1: opened here, or put off with Not now: calm, the same way to the pull request, no longer counted.
    if (t.opened || (t.item && o.putOff && o.putOff(t.item))) {
      const say = t.opened ? 'Opened ' + (fmtAge(t.opened.at, now) || 'earlier') + ', waiting for your merge.' : 'Waits for your merge.';
      return { ...at(3, 'wait', say, { act: t.pr && /^https:\/\//.test(str(t.pr.url)) ? { label: 'Open ' + pr + ' on GitHub', kind: 'pr', url: t.pr.url } : null }), calm: true, mark: taskMark({ state: t.state }) };
    }
    return at(3, 'need', closed ? 'Closed on GitHub without a merge.' : (review && review.kind === 'approved' ? 'Approved. ' : '') + 'You merge this one.',
      { act: t.pr && /^https:\/\//.test(str(t.pr.url)) ? { label: 'Open ' + pr + ' on GitHub', kind: 'pr', url: t.pr.url } : { label: 'See what to do', kind: 'task' } });
  }
  if (t.state === 'blocked') return at(1, 'wait', 'Waits for ' + (str(t.waitsFor) || 'an answer') + '.');
  if (t.state === 'todo') {
    const rawW = workerForTask(who, p.domain, p.project, t.id, { now, openOnly: false });
    const w = heldAfterPlan(rawW, p) ? rawW : null;
    if (w) {
      const bStop = stopWithWorker(w);
      const stops = [planner, bStop, reviewer, merger];
      if (w.open) {
        const say = 'Handed out. The plan still says To do.' + (w.laterHeard ? ' Last sign ' + (age(w.laterHeard, now) || 'earlier') + '.' : '');
        return at(0, 'todo', say, { stops, quiet: !!w.quiet, worker: workerMeta(w) });
      }
      if (w.state === 'finished') return at(0, 'todo', 'It came back. The plan still says To do.', { stops, quiet: !!w.quiet, worker: workerMeta(w) });
      if (arr(t.after).length) return at(0, 'todo', 'After ' + t.after.join(', ') + '.', { stops, quiet: !!w.quiet, worker: workerMeta(w) });
      const canTake = !!(builder && mine(t.person));
      return at(0, 'todo', canTake ? builder.name + ' can take it now.' : '', { stops, copy: canTake, quiet: !!w.quiet, worker: workerMeta(w) });
    }
    const room = builder && mine(t.person) ? roomForBuilder(who, builder, builderRow, { now }) : null;
    const bStop = builder && room ? { ...builder, room } : builder;
    const stops = [planner, bStop, reviewer, merger];
    if (arr(t.after).length) return at(0, 'todo', 'After ' + t.after.join(', ') + '.', { stops });
    if (t.offeredTo) return at(0, 'todo', 'Waits for ' + t.offeredTo.name + ' to accept it.', { stops });
    if (t.declinedBy) return at(0, 'todo', t.declinedBy.name + ' declined it.', { stops });
    if (!builder) return at(0, 'todo', 'Nobody has it yet.', { stops });
    if (!mine(t.person)) return at(0, 'todo', builder.name + ' has not started yet.', { stops });
    return at(0, 'todo', builder.name + ' can take it now.', { stops, copy: true });
  }
  if (t.state === 'in-progress') {
    const w = workerForTask(who, p.domain, p.project, t.id, { now, openOnly: false });
    const af = agentFact(who, builderRow, { task: { id: t.id, title: t.title, state: 'in-progress' }, domain: p.domain, project: p.project, person: t.person, agentId: t.byAgent, now, fallbackLive: inUse(t.byAgent) });
    const h = heard(t.byAgent);
    const otherAppLive = !!(w && !w.open && af.live && builderRow && !harnessMatches(w.harness, builderRow.harness));
    if (w && !otherAppLive) {
      const bStop = stopWithWorker(w);
      const stops = [planner, bStop, reviewer, merger];
      // Only the worker's own sign: the plan agent's save is the lead's, never the worker's.
      const say = w.quiet ? w.quiet.title : w.laterHeard ? 'Last sign ' + (age(w.laterHeard, now) || 'earlier') + '.' : '';
      return at(1, w.open ? 'go' : 'wait', say, { stops, live: w.open && w.sign, signKey: w.open ? w.signKey : '', quiet: !!w.quiet, worker: workerMeta(w) });
    }
    const bStop = builder && af.word ? { ...builder, since: af.word, ...(af.quiet ? { quiet: true, sinceTitle: af.quiet.title } : {}) } : builder;
    const stops = [planner, bStop, reviewer, merger];
    let say;
    if (!builder) say = 'Somebody works on it.';
    else if (af.quiet) say = af.quiet.title;   // Home's sentence; "no news for …" stands at the step
    else if (af.live) say = '';   // "in use now" stands at the step, once
    else if (af.asOf && (!builderRow || !builderRow.here)) say = cap(af.asOf) + '.';
    else say = h ? 'Last heard of ' + builder.name + ' ' + age(h, now) + '.' : 'Nothing heard of ' + builder.name + ' yet.';
    return at(1, 'go', say, { stops, live: af.sign, signKey: af.signKey, quiet: !!af.quiet });
  }
  // In review.
  if (review && review.kind === 'changes') {
    const cw = workerForTask(who, p.domain, p.project, t.id, { now, openOnly: true });
    if (cw && !cw.quiet) return at(1, 'wait', 'Changes are asked for.', { stops: [planner, stopWithWorker(cw), reviewer, merger], worker: workerMeta(cw) });
    return at(1, 'wait', 'Changes are asked for.', { copy: !!(builder && mine(t.person)) });
  }
  if (review && review.kind !== 'approved' && reviewer) {
    const rvHarness = (reviewerRow && reviewerRow.harness) || reviewer.name;
    // A worker of the builder's own app cannot be told apart from the builder's, so it says nothing about the check.
    const same = !!(builderRow && harnessMatches(builderRow.harness, rvHarness));
    const rw = same ? null : workerForTask(who, p.domain, p.project, t.id, { now, openOnly: true, harness: rvHarness });
    const raf = agentFact(who, reviewerRow, { task: { id: t.id, title: t.title, state: 'in-review' }, domain: p.domain, project: p.project, person: t.reviewPerson, agentId: t.reviewAgent, now, fallbackLive: inUse(t.reviewAgent) });
    if (rw && !rw.quiet) {
      const rStop = stopWithWorker(rw);
      return at(2, 'go', pr ? pr + ' is being checked.' : 'It is being checked.', { stops: [planner, builder, rStop, merger], live: rw.sign, signKey: rw.signKey, quiet: !!rw.quiet, worker: workerMeta(rw) });
    }
    if (raf.live) {
      const rStop = { ...reviewer, since: raf.word };
      return at(2, 'go', pr ? pr + ' is being checked.' : 'It is being checked.', { stops: [planner, builder, rStop, merger], live: raf.sign, signKey: raf.signKey });
    }
    const rStop = rw ? stopWithWorker(rw) : reviewer;
    const what = pr ? pr + ' waits' : 'It waits';
    const again = review.kind === 'old' ? ' again' : '';
    return at(2, 'wait', what + ' for ' + reviewer.name + ' to check it' + again + '.', { stops: [planner, builder, rStop, merger], copy: mine(t.reviewPerson), quiet: !!(rw && rw.quiet), worker: workerMeta(rw) });
  }
  const lead = review && review.kind === 'approved' ? 'Approved. ' : '';
  return at(3, 'wait', lead + (merger ? 'Waits for ' + merger.name + ' to merge it.' : 'Waits for its merge.'));
}

const RANK = { need: 0, go: 1, wait: 2, todo: 3, done: 4 };
/** A task with a non-quiet worker, a real sign, or a team block comes right after the needs, whatever the plan still says. */
const rankOf = (l) => (l.tok !== 'need' && l.tok !== 'done' && ((l.worker && !l.quiet) || l.live || l.blocked) ? 0.5 : RANK[l.tok]);

/** One project with a plan. Its tasks keep the plan's order; those that need the person are never among the ones left out. Pure. */
export function planModel(p, o) {
  const agents = agentRows(p.agents);
  const lines = p.tasks.filter((t) => t.state !== 'canceled').map((t) => lineOf(t, p, { ...o, rows: agents }));
  const done = lines.filter((l) => l.tok === 'done');
  const open = lines.filter((l) => l.tok !== 'done');
  const over = lines.length > 0 && open.length === 0;
  // A task that ended since the last look keeps its line for this visit, so its last step can be seen.
  const fresh = done.filter((l) => o.seen && o.seen.pos && o.seen.pos[l.key] !== undefined && o.seen.pos[l.key] !== sigOf(l));
  const want = over ? done : open.concat(fresh);
  const needs = open.filter((l) => l.tok === 'need').length;
  const limit = over ? want.length : Math.max(OPEN_SHOWN, needs);
  const kept = new Set(want.map((l, i) => ({ l, i })).sort((a, b) => rankOf(a.l) - rankOf(b.l) || a.i - b.i).slice(0, limit).map((x) => x.l.key));
  const computers = new Set(agents.map((a) => a.computer).filter((c) => c && c !== PHONE_AND_WEB)).size;
  const mergeTimes = p.tasks.filter((t) => t.state === 'merged' && t.since).map((t) => ms(t.since)).filter((v) => v > 0);
  const lastMerge = over && mergeTimes.length ? new Date(Math.max(...mergeTimes)).toISOString() : null;
  const lastMergeAge = lastMerge ? age(lastMerge, o.now) : '';
  return {
    domain: p.domain, project: p.project, key: keyOf(p), team: !!p.team, over, lastMerge, done: done.length, total: lines.length,
    sub: [
      p.team ? 'Team project' : '',
      lines.length + (lines.length === 1 ? ' task' : ' tasks'),
      over ? '' : 'plan saved ' + (age(p.saved, o.now) || 'earlier'),
      over && computers > 1 ? computers + ' computers' : '',
      over && lastMergeAge ? 'last merge ' + lastMergeAge : '',
    ].filter(Boolean).join(' · '),
    lines: want.filter((l) => kept.has(l.key)), left: want.length - kept.size, all: lines,
  };
}

/** Where a sign stood and how it looked: what "since you last looked" compares. */
export const sigOf = (l) => l.pos + l.tok;
/** The place a kept sign stood at. */
export const posOf = (sig) => Number(String(sig || '')[0]) || 0;

function rowModel(r, o) {
  const hands = arr(r.hands).filter((h) => str(h.name));
  const last = hands[hands.length - 1] || null;
  return {
    domain: r.domain, project: r.project, key: keyOf(r), next: str(r.next), age: age(r.at, o.now), saves: r.saves || 0,
    live: !!last && last.here && o.working.has(keyOf(r).toLowerCase()),
    hands: hands.map((h) => ({ mono: monogram(h.id, h.name), name: h.name, place: str(h.computer) })),
  };
}

/** WHEN EACH AGENT WAS LAST HEARD OF, once per agent and computer, in four columns. Pure. */
export function lifeModel(presence, now) {
  if (!presence) return null;
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  const all = [];
  for (const a of arr(presence.here)) if (a.at) all.push({ id: a.id, name: a.label, place: presence.name, at: ms(a.at), here: true, now: a.state === 'in-use-now', say: age(a.at, now) });
  for (const c of arr(presence.others)) {
    const by = new Map();
    for (const s of arr(c.saves)) by.set(s.id, { id: s.id, name: s.label, place: c.name, at: ms(s.at), say: 'saved ' + age(s.at, now) });
    for (const x of arr(c.open)) {
      const had = by.get(x.id); const at = ms(c.backupAt);
      if (at && (!had || at > had.at)) by.set(x.id, { id: x.id, name: x.label, place: c.name, at, say: 'open at its backup ' + age(c.backupAt, now) });
    }
    all.push(...by.values());
  }
  for (const p of arr(presence.people)) for (const s of arr(p.saves)) all.push({ id: s.id, name: s.label, place: p.name + (s.computer ? ' · ' + s.computer : ''), at: ms(s.at), person: true, say: 'as of ' + age(s.at, now) });
  const cols = [{ id: 'now', label: 'In use now' }, { id: 'today', label: 'Earlier today' }, { id: 'week', label: 'Last 7 days' }, { id: 'old', label: 'Longer ago' }].map((c) => ({ ...c, agents: [] }));
  for (const a of all.sort((x, y) => y.at - x.at)) {
    const c = a.now ? 0 : a.at >= midnight.getTime() ? 1 : now - a.at < 7 * DAY ? 2 : 3;
    cols[c].agents.push({ ...a, mono: monogram(a.id, a.name) });
  }
  const silent = arr(presence.others).filter((c) => !arr(c.saves).length && !arr(c.open).length)
    .map((c) => c.name + ': no agent was seen there yet' + (c.backupAt ? ', its last backup was ' + age(c.backupAt, now) : '') + '.');
  return { cols, silent };
}

const plural = (n, one, many) => (n === 1 ? 'One task ' + one : n + ' tasks ' + many);
/** The page's one sentence: what moves now. */
export function sentence(plans) {
  const open = plans.flatMap((p) => p.all).filter((l) => l.tok !== 'done');
  if (!open.length) return 'No task is open.';
  const n = (f) => open.filter(f).length;
  const said = [];
  const todoOpen = (l) => l.tok === 'todo' && !!(l.worker && l.worker.open);
  const todoFin = (l) => l.tok === 'todo' && !!(l.worker && !l.worker.open && l.worker.state === 'finished');
  const built = n((l) => (l.pos === 1 && l.tok === 'go') || todoOpen(l));
  const checked = n((l) => l.pos === 2 && l.tok !== 'need');
  const waits = n((l) => (l.tok === 'wait' && l.pos !== 2) || todoFin(l));
  const todo = n((l) => l.tok === 'todo' && !todoOpen(l) && !todoFin(l));
  if (built) said.push(plural(built, 'is being built', 'are being built'));
  if (checked) said.push(plural(checked, 'is being checked', 'are being checked'));
  if (waits) said.push(plural(waits, 'waits for an agent', 'wait for an agent'));
  if (!said.length && todo) said.push(plural(todo, 'has not started yet', 'have not started yet'));
  if (!said.length) return plural(open.length, 'is open', 'are open') + '.';
  return cap(said.map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s)).join(', ')) + '.';
}

/**
 * THE PAGE. d = GET /api/all-projects, seen = what this person saw last: { at, pos: { key: sig } } or null.
 *   → { sentence, plans, moved: [{ key, from }], since, needs: { n, key }, rows, life, missing }
 */
export function pageModel(d, seen = null, { putOff = null } = {}) {
  const now = ms(d.now) || Date.now();
  const working = new Map(arr(d.working).map((w) => [(w.domain ? w.domain + '/' : '') + w.project, w.agents]));
  const byKey = new Map([...working].map(([k, v]) => [k.toLowerCase(), v]));
  const seenOk = seen && seen.at && seen.pos ? seen : null;
  const who = d.who || null;
  const plans = arr(d.plans).map((p) => planModel(p, { now, seen: seenOk, who, putOff, busy: new Set((byKey.get(keyOf(p).toLowerCase()) || []).map((id) => (id === 'claude-desktop' ? 'claude-code' : id))) }))
    .sort((a, b) => Number(a.over) - Number(b.over));
  const moved = !seenOk ? [] : plans.flatMap((p) => p.lines).filter((l) => seenOk.pos[l.key] !== sigOf(l)).map((l) => ({ key: l.key, from: seenOk.pos[l.key] === undefined ? 0 : posOf(seenOk.pos[l.key]) }));
  const need = plans.flatMap((p) => p.all).filter((l) => l.tok === 'need');
  return {
    now, sentence: sentence(plans), plans, moved,
    since: moved.length ? moved.length + (moved.length === 1 ? ' step' : ' steps') + ' since you last looked, ' + (fmtAge(seenOk.at, now) || 'earlier') : '',
    needs: { n: need.length, key: need.length ? need[0].key : '' },
    rows: arr(d.rows).map((r) => rowModel(r, { now, working: byKey })),
    life: lifeModel(d.presence, now), missing: arr(d.missing),
    ask: arr(d.plans).filter((p) => p.ask).map((p) => ({ domain: p.domain, project: p.project })),
  };
}

/** What to keep for the next look: every sign as it stands now. */
export function lookOf(m) {
  const pos = {};
  for (const p of m.plans) for (const l of p.all) pos[l.key] = sigOf(l);
  return { at: m.now, pos };
}
