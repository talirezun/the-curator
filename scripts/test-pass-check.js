#!/usr/bin/env node
/**
 * OFFLINE — v4.27.0 (step 4): "the check" (src/brain/pass-check.js).
 * The real store, task board, workers files, and GitHub read client; GitHub is
 * a stand-in (scripts/fixtures/pass-github.js), except §6 which runs real fetch
 * over a local loopback HTTP server for the 301 renamed-repository redirect.
 *
 *   §1 placeTasks, pure: rules 1–8 + neighbours, foreign pulls, head.repo null,
 *      claim without label, pass-moved, two builders, 75 min ± 1 s, pass-stop
 *      on unrelated pull, > MAX_TASKS, in-progress on this and another computer
 *   §2 every way the answer can be missing or wrong: 7 requests × all faults
 *   §3 more than one page: 250 open pulls, 501 → partial, exact 100, 2-page
 *      activity, endless activity → partial
 *   §4 a stranger's pull request with a lab's label is never 'cloud'
 *   §5 two computers: paused work of the other computer is here with onThis: false
 *   §6 the renamed repository, over the real local server with real fetch
 *   §7 nothing hostile gets through; token in no answer, log or address; GET only
 *   §8 mainChanged: pr_merge no, push yes, before leave no, other branch no
 *   §9 when it is asked: no signal, pressed empty, two at once, Team + shared-,
 *      old after PASS_FRESH_MS, task begun during check, exact 7 requests for 2 tasks
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';
import { makePassGithub } from './fixtures/pass-github.js';

const { ok, section, done } = counter();
const realFetch = globalThis.fetch;
const W = await makeWorld('pass-check');
const { WS, DOMAINS, TMP } = W;
globalThis.fetch = () => { throw new Error('a real request'); };

const C = await import(W.mod('src/brain/pass-check.js'));
const PullCheck = await import(W.mod('src/brain/pull-check.js'));
const TR = await import(W.mod('src/brain/team-record.js'));
const { setProjectRepo } = await import(W.mod('src/brain/config.js'));

const TOKEN = 'github_pat_' + 'P4s5Ch3cK9'.repeat(4);
const said = [];
for (const k of ['log', 'warn', 'error', 'info']) {
  const was = console[k];
  console[k] = (...a) => { said.push(a.map(String).join(' ')); was(...a); };
}

const D = 'work';
W.makeDomain(D);
const M = WS.machineId();
const M2 = 'other-host-b2c3d4';
const O = `claude-code/${M}`;
const A = `codex/${M}`;
const FOLDER = path.join(TMP, 'folder');
mkdirSync(path.join(FOLDER, '.git'), { recursive: true });
const origin = (url) => writeFileSync(path.join(FOLDER, '.git', 'config'), `[remote "origin"]\n\turl = ${url}\n`);
origin('git@github.com:ana-org/site.git');

async function project(name, lines, { folder = true, otherComputer = false } = {}) {
  await WS.createProject(D, name, {});
  for (const sc of ['claude-code', 'codex']) {
    await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  }
  if (otherComputer) {
    const dir = path.join(DOMAINS, D, 'state', name, 'codex', M2);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'current.md'), '# Working state — codex\n\n> paused on other\n');
  }
  await WS.setOrchestration(D, name, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const s = await WS.saveSpec(D, name, { scope: 'claude-code', baseVersion: 0, text: `## Goal\nShip.\n\n## Tasks\n${lines.join('\n')}\n` });
  if (!s.ok) throw new Error(JSON.stringify(s));
  if (folder) setProjectRepo(D, name, FOLDER);
  return name;
}

const line = (id, state = 'todo', by = A) => `- [ ] ${id} Title ${id} | status: ${state} | by: ${by}`;

function writeWorkers(domain, proj, scope, machine, workers, savedIso) {
  const dir = path.join(DOMAINS, domain, 'state', proj, scope, machine);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'workers.json'), JSON.stringify({
    v: 1,
    saved: savedIso,
    workers,
    plans: [],
  }, null, 2));
}

let clock = Date.parse('2026-12-20T12:00:00Z');
const SHA = (n) => String(n).padStart(40, 'b').slice(0, 40);

function bind(gh, { noToken = false, deadlineMs, isSent } = {}) {
  PullCheck.__setPullCheckForTest({ now: () => clock });
  C.__setPassCheckForTest({
    now: () => clock,
    readToken: () => (noToken ? { ok: false, reason: 'no-token' } : { ok: true, token: TOKEN }),
    fetchImpl: gh.fetch,
    ...(deadlineMs !== undefined ? { deadlineMs } : {}), ...(isSent ? { isSent } : {}),
  });
}

// ── §1 placeTasks, pure ──────────────────────────────────────────────────
section('§1 placeTasks, pure');
{
  const NOW = Date.parse('2026-12-20T12:00:00Z');
  const T_RECENT = NOW - 5 * 60 * 1000;
  const T_OLD = NOW - C.NOT_TAKEN_MS.claude - 1000;
  const T_JUST_UNDER = NOW - C.NOT_TAKEN_MS.claude + 1000;

  const isoOf = (v) => (typeof v === 'number' ? new Date(v).toISOString() : v);
  const mkPull = (id, n, labels = [], o = {}) => ({
    number: n,
    state: o.state || 'open',
    merged: o.merged || false,
    mergedAt: isoOf(o.mergedAt ?? null),
    createdAt: isoOf(o.createdAt ?? T_RECENT),
    updatedAt: isoOf(o.updatedAt ?? T_RECENT),
    head: SHA(n),
    branch: o.branch !== undefined ? o.branch : `task/${id}`,
    sameRepo: o.sameRepo !== undefined ? o.sameRepo : true,
    labels,
    defaultBranch: 'main',
  });

  const base = (overrides = {}) => ({
    pulls: [],
    taskRefs: [],
    claimRefs: [],
    orders: new Map(),
    creations: new Map(),
    closed: null,
    closedComplete: true,
    sent: new Map(),
    known: new Set(),
    board: [],
    machine: M,
    now: NOW,
    ...overrides,
  });

  // Rule 1: no pass- label, no order, not in sent/known → skipped; neighbours NOT skipped
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['bug']),
        mkPull('T-002', 2, ['bug']),
        mkPull('T-003', 3, []),
        mkPull('T-004', 4, []),
      ],
      taskRefs: [{ name: 'task/T-002', sha: SHA(2) }],
      orders: new Map([['T-002', true]]),
      sent: new Map([['T-003', T_RECENT]]),
      known: new Set(['T-004']),
    }));
    ok(r.ok && !r.tasks.some((t) => t.id === 'T-001'), 'rule 1: no pass- label, no order, not sent/known → skipped', r);
    ok(r.ok && ['T-002', 'T-003', 'T-004'].every((id) => r.tasks.find((t) => t.id === id)?.place === 'not-sent'), 'rule 1 neighbours (order / sent / known) are not skipped', r.tasks);
  }

  // Rule 2: pass-here → 'here'; neighbour without pass-here → 'cloud'
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-here', 'pass-claude']),
        mkPull('T-002', 2, ['pass-claude']),
      ],
      taskRefs: [{ name: 'task/T-001', sha: SHA(1) }, { name: 'task/T-002', sha: SHA(2) }],
      orders: new Map([['T-001', true], ['T-002', true]]),
    }));
    const t1 = r.tasks.find((t) => t.id === 'T-001');
    const t2 = r.tasks.find((t) => t.id === 'T-002');
    ok(t1?.place === 'here' && t1?.onThis === true && t1?.pr === 1, 'rule 2: pass-here → here (onThis: true)', t1);
    ok(t2?.place === 'cloud' && t2?.lab === 'claude', 'rule 2 neighbour: without pass-here → cloud', t2);
  }

  // Rule 3: pass-checked and neither pass-changes nor pass-moved → 'back', merged: false
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-checked', 'pass-claude']),
        mkPull('T-002', 2, ['pass-checked', 'pass-changes', 'pass-claude']),
        mkPull('T-003', 3, ['pass-checked', 'pass-moved', 'pass-claude']),
      ],
      taskRefs: ['T-001', 'T-002', 'T-003'].map((id, i) => ({ name: `task/${id}`, sha: SHA(i + 1) })),
      orders: new Map([['T-001', true], ['T-002', true], ['T-003', true]]),
    }));
    const byId = (id) => r.tasks.find((t) => t.id === id);
    ok(byId('T-001')?.place === 'back' && byId('T-001')?.merged === false, 'rule 3: pass-checked → back (merged: false)', byId('T-001'));
    ok(byId('T-002')?.place === 'cloud' && byId('T-002')?.taken === false && byId('T-003')?.place === 'cloud', 'rule 3 neighbours: pass-changes or pass-moved stays in cloud', [byId('T-002'), byId('T-003')]);
  }

  // Rule 4: no branch in taskRefs OR orders !== true → 'not-sent'; neighbour with both → 'cloud'
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-claude']),
        mkPull('T-002', 2, ['pass-claude']),
        mkPull('T-003', 3, ['pass-claude']),
      ],
      taskRefs: [{ name: 'task/T-002', sha: SHA(2) }, { name: 'task/T-003', sha: SHA(3) }],
      orders: new Map([['T-001', true], ['T-002', false], ['T-003', true]]),
    }));
    const byId = (id) => r.tasks.find((t) => t.id === id);
    ok(byId('T-001')?.place === 'not-sent' && byId('T-002')?.place === 'not-sent', 'rule 4: missing branch or missing order → not-sent', [byId('T-001'), byId('T-002')]);
    ok(byId('T-003')?.place === 'cloud', 'rule 4 neighbour: branch + order → cloud', byId('T-003'));
  }

  // Rule 5: no builder and no checker label (even with claim) → 'not-sent'; neighbours with builder or checker → 'cloud'
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-me']),
        mkPull('T-002', 2, ['pass-antigravity']),
        mkPull('T-003', 3, ['pass-check-codex']),
      ],
      taskRefs: ['T-001', 'T-002', 'T-003'].map((id, i) => ({ name: `task/${id}`, sha: SHA(i + 1) })),
      claimRefs: [{ name: 'claim/T-001-1', sha: SHA(91) }],
      orders: new Map([['T-001', true], ['T-002', true], ['T-003', true]]),
    }));
    const byId = (id) => r.tasks.find((t) => t.id === id);
    ok(byId('T-001')?.place === 'not-sent', 'rule 5: claim without builder/checker label → not-sent', byId('T-001'));
    ok(byId('T-002')?.place === 'cloud' && byId('T-002')?.lab === 'antigravity', 'rule 5 neighbour: builder label → cloud', byId('T-002'));
    ok(byId('T-003')?.place === 'cloud' && byId('T-003')?.lab === 'codex', 'rule 5 neighbour: checker label → cloud', byId('T-003'));
  }

  // Rule 6: pass-stop on an unrelated own pull → not-taken (stopped: true); foreign pass-stop does not stop
  {
    const stopped = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-claude']),
        mkPull('T-999', 2, ['pass-stop'], { branch: 'feature/unrelated', sameRepo: true }),
      ],
      taskRefs: [{ name: 'task/T-001', sha: SHA(1) }],
      orders: new Map([['T-001', true]]),
    }));
    ok(stopped.tasks.length === 1 && stopped.tasks[0].place === 'not-taken' && stopped.tasks[0].stopped === true, 'rule 6: pass-stop on unrelated own pull → not-taken (stopped: true)', stopped.tasks);

    const foreignStop = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-claude']),
        mkPull('T-999', 2, ['pass-stop'], { branch: 'feature/unrelated', sameRepo: false }),
      ],
      taskRefs: [{ name: 'task/T-001', sha: SHA(1) }],
      orders: new Map([['T-001', true]]),
    }));
    ok(foreignStop.tasks[0]?.place === 'cloud', 'rule 6 neighbour: pass-stop on foreign pull does not stop', foreignStop.tasks);
  }

  // Rule 7 & 8: 10 min minus/plus 1 s, pass-me, claim, pass-moved, two builders
  {
    const c1 = NOW - 5 * 60 * 1000;
    const c2 = NOW - 2 * 60 * 1000;
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-claude'], { updatedAt: T_JUST_UNDER }),                     // 10m - 1s → cloud
        mkPull('T-002', 2, ['pass-claude'], { updatedAt: T_OLD }),                            // 10m + 1s → not-taken
        mkPull('T-003', 3, ['pass-claude', 'pass-me'], { updatedAt: T_OLD }),                 // 10m + 1s + pass-me → cloud (asks: true)
        mkPull('T-004', 4, ['pass-claude'], { updatedAt: T_OLD }),                            // 10m + 1s + claim → cloud (taken: true)
        mkPull('T-005', 5, ['pass-claude', 'pass-moved'], { updatedAt: T_OLD }),              // claim + pass-moved + old → not-taken
        mkPull('T-006', 6, ['pass-claude', 'pass-moved'], { updatedAt: T_RECENT }),           // claim + pass-moved + recent → cloud (taken: false)
        mkPull('T-007', 7, ['pass-claude', 'pass-antigravity'], { updatedAt: T_RECENT }),     // two builders → lab: null
      ],
      taskRefs: ['T-001', 'T-002', 'T-003', 'T-004', 'T-005', 'T-006', 'T-007'].map((id, i) => ({ name: `task/${id}`, sha: SHA(i + 1) })),
      claimRefs: [
        { name: 'claim/T-004-1', sha: SHA(41) },
        { name: 'claim/T-004-2', sha: SHA(42) },
        { name: 'claim/T-005-1', sha: SHA(51) },
        { name: 'claim/T-006-1', sha: SHA(61) },
      ],
      creations: new Map([['claim/T-004-1', c1], ['claim/T-004-2', c2], ['claim/T-006-1', c1]]),
      orders: new Map(['T-001', 'T-002', 'T-003', 'T-004', 'T-005', 'T-006', 'T-007'].map((id) => [id, true])),
    }));
    const byId = (id) => r.tasks.find((t) => t.id === id);
    ok(byId('T-001')?.place === 'cloud' && byId('T-001')?.taken === false, 'rule 7: 10 min minus 1 s → cloud (taken: false)', byId('T-001'));
    ok(byId('T-002')?.place === 'not-taken', 'rule 7: 10 min plus 1 s → not-taken', byId('T-002'));
    ok(byId('T-003')?.place === 'cloud' && byId('T-003')?.asks === true && byId('T-003')?.taken === false, 'rule 7 neighbour: pass-me stays cloud (asks: true)', byId('T-003'));
    ok(byId('T-004')?.place === 'cloud' && byId('T-004')?.taken === true && byId('T-004')?.since === new Date(c2).toISOString(), 'rule 7/8: taken uses highest claim creation time', byId('T-004'));
    ok(byId('T-005')?.place === 'not-taken', 'pass-moved clears claim: old pull → not-taken', byId('T-005'));
    ok(byId('T-006')?.place === 'cloud' && byId('T-006')?.taken === false && byId('T-006')?.since === new Date(T_RECENT).toISOString(), 'pass-moved clears claim: recent pull → cloud (taken: false, pull createdAt)', byId('T-006'));
    ok(byId('T-007')?.place === 'cloud' && byId('T-007')?.lab === null, 'two builders → lab: null', byId('T-007'));
  }

  // How long is long: by lab. And whose word it is: the label is the sender's, the claim the agent's.
  {
    const one = (labels, ago, o = {}) => C.placeTasks(base({
      pulls: [mkPull('T-001', 1, labels, { createdAt: NOW - ago, updatedAt: NOW - ago })], taskRefs: [{ name: 'task/T-001', sha: SHA(1) }], orders: new Map([['T-001', true]]), ...o,
    })).tasks[0];
    const MIN = 60000;
    ok(C.NOT_TAKEN_MS.claude === 10 * MIN && C.NOT_TAKEN_MS.antigravity === 75 * MIN, 'Claude 10 minutes, Antigravity 75');
    ok(one(['pass-antigravity'], 74 * MIN).place === 'cloud' && one(['pass-antigravity'], 76 * MIN).place === 'not-taken', 'Antigravity looks hourly: 74 minutes cloud, 76 not taken');
    ok(one(['pass-claude'], 9 * MIN).place === 'cloud' && one(['pass-claude'], 11 * MIN).place === 'not-taken', 'Claude: 9 minutes cloud, 11 not taken');
    ok(one(['pass-claude', 'pass-antigravity'], 11 * MIN).place === 'not-taken', 'two labs: the shorter time');
    ok(one(['pass-claude', 'pass-check-antigravity'], 74 * MIN).place === 'cloud' && one(['pass-claude', 'pass-check-antigravity'], 76 * MIN).place === 'not-taken', 'only its check is left: the lab that checks is waited for, not the builder\'s');
    ok(one(['pass-antigravity', 'pass-check-claude'], 11 * MIN).place === 'not-taken' && one(['pass-claude', 'pass-check-claude'], 9 * MIN).place === 'cloud' && one(['pass-claude', 'pass-check-claude'], 9 * MIN).lab === 'claude', 'the same with Claude as the checker, also of its own lab\'s work');
    const claim = { claimRefs: [{ name: 'claim/T-001-1', sha: SHA(7) }] };
    const t = one(['pass-antigravity'], 200 * MIN, { ...claim, creations: new Map([['claim/T-001-1', NOW - 190 * MIN]]) });
    ok(t.place === 'cloud' && t.taken === true && t.since === new Date(NOW - 190 * MIN).toISOString(), 'a claim: taken, since the claim', t);
    ok(one(['pass-claude'], 200 * MIN, claim).since === null, 'a claim whose time GitHub did not tell: taken, the time not known, never the sending\'s');
    for (const l of ['pass-changes', 'pass-answered', 'pass-moved']) {
      const c = { ...claim, creations: new Map([['claim/T-001-1', NOW - 190 * MIN]]) };
      ok(one(['pass-claude', l], 9 * MIN, c).taken === false && one(['pass-claude', l], 11 * MIN, c).place === 'not-taken', `${l}: the old claim is over, a new one is waited for`);
    }
    const s = one(['pass-claude'], MIN, { sent: new Map([['T-001', NOW - 3 * MIN]]) });
    ok(s.taken === false && s.since === new Date(NOW - 3 * MIN).toISOString(), 'only a label: not taken, since it was reported sent', s);
    ok(one(['pass-claude'], MIN, { sent: new Map([['T-001', NOW - 11 * MIN]]) }).place === 'not-taken', 'a comment on the pull request does not start the time again');
    ok(one(['pass-claude'], MIN, { claimRefs: [{ name: 'claim/T-0011-1', sha: SHA(7) }, { name: 'claim/T-001', sha: SHA(7) }, { name: 'claim/T-001-0', sha: SHA(7) }] }).taken === false, 'another task\'s claim, or a branch that is no claim, is not one');
  }

  // Foreign pull & head.repo null (sameRepo: false) ignored
  {
    const r = C.placeTasks(base({
      pulls: [
        mkPull('T-001', 1, ['pass-claude'], { sameRepo: false }),
      ],
      taskRefs: [],
      orders: new Map(),
    }));
    ok(r.ok && r.tasks.length === 0, 'pull from another repository with a lab label is nothing', r);
  }

  // sent / known without open pull + taskRef with order but no open pull
  {
    const mergedAt = NOW - 3 * 60 * 1000;
    const r = C.placeTasks(base({
      taskRefs: [{ name: 'task/T-003', sha: SHA(3) }],
      orders: new Map([['T-003', true]]),
      sent: new Map([['T-001', T_RECENT], ['T-002', T_RECENT - 60000]]),
      closed: [mkPull('T-001', 11, ['pass-claude'], { state: 'closed', merged: true, mergedAt, updatedAt: mergedAt })],
      closedComplete: true,
    }));
    const byId = (id) => r.tasks.find((t) => t.id === id);
    ok(byId('T-001')?.place === 'back' && byId('T-001')?.merged === true && byId('T-001')?.pr === 11, 'sent without open pull found in closed → back (merged: true)', byId('T-001'));
    ok(byId('T-002')?.place === 'not-sent' && byId('T-002')?.pr === null && byId('T-002')?.lab === null, 'sent without open or closed pull → not-sent', byId('T-002'));
    ok(byId('T-003')?.place === 'not-sent', 'task branch with order and no open pull → not-sent', byId('T-003'));
    ok(r.leaveAt === T_RECENT - 60000, 'leaveAt is earliest sent/createdAt', r.leaveAt);

    const incomplete = C.placeTasks(base({
      sent: new Map([['T-002', T_RECENT]]),
      closed: [],
      closedComplete: false,
    }));
    ok(!incomplete.ok && incomplete.why === 'partial', 'missing sent task with incomplete closed list → partial', incomplete);
    const lost = C.placeTasks(base({ known: new Set(['T-004']), closed: [], closedComplete: true }));
    ok(!lost.ok && lost.why === 'partial', 'seen open before and in neither list now → partial, never left out in silence', lost);
    const long = (ms) => C.placeTasks(base({ sent: new Map([['T-002', T_RECENT]]), closed: [mkPull('T-050', 50, [], { state: 'closed', updatedAt: ms })], closedComplete: false }));
    ok(long(T_RECENT - 3600000).tasks?.[0]?.place === 'not-sent', 'a long closed list that reaches back before the sending is enough to say not sent');
    ok(!long(T_RECENT - 60000).ok, '…one that reaches back only a minute is not (two clocks)');
    const shut = C.placeTasks(base({ known: new Set(['T-004']), closed: [mkPull('T-004', 44, ['pass-claude'], { state: 'closed' })], closedComplete: false }));
    ok(shut.tasks?.[0]?.place === 'back' && shut.tasks[0].merged === false && shut.tasks[0].closed === true, 'closed without a merge → back, and said', shut.tasks);
    const old = C.placeTasks(base({
      pulls: [mkPull('T-001', 1, ['pass-claude']), mkPull('T-002', 2, ['pass-checked', 'pass-claude'], { createdAt: NOW - 9 * 86400000 })],
      taskRefs: [{ name: 'task/T-001', sha: SHA(1) }], orders: new Map([['T-001', true]]),
    }));
    ok(old.leaveAt === T_RECENT, 'a checked pull request of last week does not move the time of leaving', old.leaveAt);
  }

  // More than MAX_TASKS → partial
  {
    const pulls = [];
    const taskRefs = [];
    const orders = new Map();
    for (let i = 1; i <= C.MAX_TASKS + 1; i++) {
      const id = `T-${String(i).padStart(3, '0')}`;
      pulls.push(mkPull(id, i, ['pass-claude']));
      taskRefs.push({ name: `task/${id}`, sha: SHA(i) });
      orders.set(id, true);
    }
    const over = C.placeTasks(base({ pulls, taskRefs, orders }));
    ok(!over.ok && over.why === 'partial', `more than MAX_TASKS (${C.MAX_TASKS + 1}) → partial`, over);
    const exact = C.placeTasks(base({ pulls: pulls.slice(0, C.MAX_TASKS), taskRefs: taskRefs.slice(0, C.MAX_TASKS), orders }));
    ok(exact.ok && exact.tasks.length === C.MAX_TASKS, `exact MAX_TASKS (${C.MAX_TASKS}) → ok`, exact.tasks?.length);
  }

  // In-progress on this and on another computer + row key hygiene + isSentReport
  {
    const sinceA = NOW - 4 * 60 * 1000;
    const sinceB = NOW - 8 * 60 * 1000;
    const r = C.placeTasks(base({
      board: [
        { id: 'T-010', state: 'in-progress', by: `claude-code/${M}`, since: sinceA },
        { id: 'T-011', state: 'in-progress', by: `codex/${M2}`, since: sinceB },
      ],
    }));
    const t10 = r.tasks.find((t) => t.id === 'T-010');
    const t11 = r.tasks.find((t) => t.id === 'T-011');
    ok(t10?.place === 'here' && t10?.onThis === true && t10?.lab === null && t10?.pr === null && t10?.since === new Date(sinceA).toISOString(), 'in-progress on this computer → here (onThis: true)', t10);
    ok(t11?.place === 'here' && t11?.onThis === false && t11?.lab === null && t11?.pr === null && t11?.since === new Date(sinceB).toISOString(), 'in-progress on another computer → here (onThis: false)', t11);
    const allowed = new Set(['id', 'place', 'lab', 'since', 'pr', 'onThis', 'merged', 'stopped', 'taken', 'asks', 'closed']);
    ok(r.tasks.every((row) => Object.keys(row).every((k) => allowed.has(k))), 'no unexpected keys on placed task rows', r.tasks);
    const S0 = '2026-12-20T11:50:00.000Z'; const yes = (o) => C.isSentReport({ where: 'cloud', ...o });
    ok(yes({ pass: true }) && yes({ sent: S0 }) && !yes({}) && !yes({ pass: false, sent: S0 }) && !yes({ pass: true, ended: { at: S0, how: 'finished' } })
      && !C.isSentReport({ where: 'here', pass: true }) && !C.isSentReport(Object.create({ where: 'cloud', pass: true })), 'reported sent: open, in the cloud, by the button; not an ordinary helper, not one asked back');
  }
  // Second reading: a claim of an EARLIER round. T-061 was in the cloud yesterday (claim 1), came home, and is sent again
  // today without `pass-moved`: by desk.md nobody may claim it now, so nobody has it. The old claim is no taking.
  {
    const SENT = NOW - 5 * 60 * 1000;
    const base = {
      pulls: [mkPull('T-061', 61, ['pass-claude'], { createdAt: NOW - 26 * 3600 * 1000, updatedAt: SENT })],
      taskRefs: [{ name: 'task/T-061', sha: SHA(61) }], claimRefs: [{ name: 'claim/T-061-1', sha: SHA(62) }],
      orders: new Map([['T-061', true]]), board: [], machine: M, now: NOW,
    };
    const old = C.placeTasks({ ...base, sent: new Map([['T-061', SENT]]), creations: new Map([['claim/T-061-1', NOW - 25 * 3600 * 1000]]) });
    ok(old.ok && old.tasks[0].place === 'cloud' && old.tasks[0].taken === false && old.tasks[0].since === new Date(SENT).toISOString(), 'a claim made a day before the sending is not a taking: sent, since the sending', JSON.stringify(old.tasks));
    const late = C.placeTasks({ ...base, now: NOW + C.NOT_TAKEN_MS.claude, sent: new Map([['T-061', SENT]]), creations: new Map([['claim/T-061-1', NOW - 25 * 3600 * 1000]]) });
    ok(late.ok && late.tasks[0].place === 'not-taken', 'and after the wait it is not taken', JSON.stringify(late.tasks));
    const fresh = C.placeTasks({ ...base, sent: new Map([['T-061', SENT]]), creations: new Map([['claim/T-061-1', SENT + 60 * 1000]]) });
    ok(fresh.ok && fresh.tasks[0].taken === true, 'a claim after the sending is a taking', JSON.stringify(fresh.tasks));
    const skew = C.placeTasks({ ...base, sent: new Map([['T-061', SENT]]), creations: new Map([['claim/T-061-1', SENT - 5 * 60 * 1000]]) });
    ok(skew.ok && skew.tasks[0].taken === true, 'a claim a few minutes "before" it (two clocks) is still a taking', JSON.stringify(skew.tasks));
    // Second reading: T-061 is in progress by this project's plan and no report here says it was sent, yet GitHub shows it
    // hung and claimed (another project of the same repository uses the same number). It is not promised away.
    const mine = { ...base, creations: new Map([['claim/T-061-1', SENT + 60 * 1000]]), board: [{ id: 'T-061', state: 'in-progress', by: `codex/${M}` }] };
    const notTold = C.placeTasks({ ...mine, sent: new Map() });
    ok(notTold.ok && notTold.tasks.length === 1 && notTold.tasks[0].place === 'here' && notTold.tasks[0].onThis === true, 'in progress here, hung on GitHub, never reported sent: here', JSON.stringify(notTold.tasks));
    const told = C.placeTasks({ ...mine, sent: new Map([['T-061', SENT]]) });
    ok(told.ok && told.tasks[0].place === 'cloud' && told.tasks[0].taken === true, 'reported sent (begun here, goes on there): in the cloud', JSON.stringify(told.tasks));
    const finishes = C.placeTasks({ ...mine, sent: new Map(), told: new Set(['T-061']) });
    ok(finishes.ok && finishes.tasks[0].place === 'cloud', 'asked back, but reported as finishing there: in the cloud', JSON.stringify(finishes.tasks));
    const idle = C.placeTasks({ ...mine, sent: new Map(), board: [{ id: 'T-061', state: 'todo' }] });
    ok(idle.ok && idle.tasks[0].place === 'cloud', 'not begun here: what GitHub shows', JSON.stringify(idle.tasks));
    const unknownTime = C.placeTasks({ ...base, sent: new Map([['T-061', SENT]]), creations: new Map() });
    ok(unknownTime.ok && unknownTime.tasks[0].taken === true, 'a claim whose time GitHub did not tell stays a taking', JSON.stringify(unknownTime.tasks));
  }
}

// ── §2 every way the answer can be missing or wrong ──────────────────────
section('§2 every way the answer can be missing or wrong');
{
  // T-001 is out, T-002 was seen out and is merged since, T-003 is reported sent and nowhere: all 8 kinds of request are made.
  const P = await project('faults', [line('T-001'), line('T-002'), line('T-003')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = clock - 10 * 60 * 1000;
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setRef(r, 'heads/task/T-002', SHA(2));
  gh.setRef(r, 'heads/claim/T-001-1', SHA(11));
  const pr1 = gh.addPull(r, { number: 10, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: new Date(t0).toISOString(), updated_at: new Date(t0).toISOString() });
  const pr2 = gh.addPull(r, { number: 11, branch: 'task/T-002', headSha: SHA(2), labels: ['pass-claude'], created_at: new Date(t0).toISOString(), updated_at: new Date(t0).toISOString() });
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 First task\n', SHA(1));
  gh.setContent(r, '.curator/tickets/T-002.md', '# T-002 Second task\n', SHA(2));
  gh.addActivity(r, { ref: 'claim/T-001-1', timestamp: t0 + 60000, activity_type: 'branch_creation' });
  gh.addActivity(r, { ref: 'main', timestamp: t0 + 120000, activity_type: 'pr_merge' });

  bind(gh, { deadlineMs: 60, isSent: (w) => w.where === 'cloud' });
  // Seed `known` with T-001 and T-002, then close T-002 (and delete its branch) so every
  // faulted check keeps T-002 in `known` and hits all 7 routes (including pulls-closed).
  const seed = await C.checkPass(D, P, { pressed: true });
  ok(seed.state === 'checked' && seed.tasks.length === 2, 'baseline check succeeds before fault matrix', seed);
  pr2.state = 'closed';
  pr2.merged_at = new Date(t0 + 180000).toISOString();
  pr2.updated_at = pr2.merged_at;
  gh.delRef(r, 'heads/task/T-002');
  const s3 = new Date(t0).toISOString();
  writeWorkers(D, P, 'claude-code', M, [{ id: 'w-3', harness: 'claude-code', where: 'cloud', task: 'T-003', started: s3, heard: s3 }], s3);

  const requests = ['task-refs', 'claim-refs', 'pulls-open', 'order', 'pull-one', 'pulls-closed', 'creations', 'comments', 'main-activity'];
  const faults = [
    ['404', { status: 404 }],
    ['401', { status: 401 }],
    ['403', { status: 403 }],
    ['403-no-right', { noRight: true }],
    ['403-secondary-limit', { status: 403, body: { message: 'You have exceeded a secondary rate limit' }, headers: { 'x-accepted-github-permissions': 'pull_requests=read' } }],
    ['403-header-alone', { status: 403, headers: { 'x-accepted-github-permissions': 'pull_requests=read' } }],
    ['429', { status: 429 }],
    ['500', { status: 500 }],
    ['rate-limit', { rateLimit: true }],
    ['throw', { throw: true }],
    ['not-json', { notJson: true }],
    ['wrong-shape', { wrongShape: true }],
    ['empty-object', { emptyObject: true }],
    ['never-abortable', { hang: 'abortable' }],
    ['never-ignores-signal', { hang: 'ignore-signal' }],
    ['late', { delayMs: 180 }],
  ];

  for (const reqName of requests) {
    const bad = [];
    let ran = 0;
    for (const [faultName, spec] of faults) {
      if ((reqName === 'order' || reqName === 'pull-one') && faultName === '404') continue;   // each is tried by itself below
      if (reqName === 'comments' && ['404', '403', '403-no-right', '403-header-alone'].includes(faultName)) continue;   // refusal on comments alone: label decides
      ran++;
      let hit = false;
      gh.sw.before = (_p, info) => { if (info.routeKey === reqName) hit = true; };
      gh.sw.routes = { [reqName]: spec };
      PullCheck.__setPullCheckForTest({ now: () => clock });
      clock += C.PASS_PAUSE_MS + 1;
      // Comments are read only of a pull request that carries the question's label (test-pass-asks §3).
      if (reqName === 'comments') { pr1.updated_at = new Date(clock).toISOString(); pr1.labels = [{ name: 'pass-claude' }, { name: 'pass-me' }]; }
      const ans = await C.checkPass(D, P, { pressed: true });
      const valid = hit
        && ans
        && ans.state === 'unknown'
        && ans.state !== 'checked'
        && C.PASS_WHY.includes(ans.why)
        && Array.isArray(ans.tasks) && ans.tasks.length === 0
        && ans.mainChanged === null;
      const rightWhy = faultName === '403-no-right' ? ans.why === 'no-right'
        : ['rate-limit', '429', '403-secondary-limit'].includes(faultName) ? ans.why === 'limited'
        : ['403-header-alone', '403', '401'].includes(faultName) ? ans.why === 'refused'
        : (faultName === 'late' || faultName === 'never-ignores-signal') ? ans.why === 'late'
        : true;
      if (!valid || !rightWhy) bad.push(`${reqName}×${faultName}(hit=${hit})=${JSON.stringify(ans)}`);
    }
    gh.sw.before = null;
    gh.sw.routes = {};
    pr1.labels = [{ name: 'pass-claude' }];
    ok(bad.length === 0, `${reqName}: all ${ran} faults → unknown`, bad);
  }

  // 404 on order is an answer (not-sent), not unknown
  gh.sw.routes = { order: { status: 404 } };
  PullCheck.__setPullCheckForTest({ now: () => clock });
  clock += C.PASS_PAUSE_MS + 1;
  const ord404 = await C.checkPass(D, P, { pressed: true });
  gh.sw.routes = {};
  ok(ord404.state === 'checked' && ord404.tasks.find((t) => t.id === 'T-001')?.place === 'not-sent' && ord404.tasks.find((t) => t.id === 'T-002')?.merged === true && ord404.tasks.find((t) => t.id === 'T-003')?.place === 'not-sent', 'order 404 is an answer (not-sent), not unknown', ord404);

  gh.setRef(r, 'heads/task/T-002', SHA(2)); pr2.state = 'open'; pr2.merged_at = null; clock += C.PASS_PAUSE_MS + 1;
  await C.checkPass(D, P, { pressed: true });
  r.pulls = r.pulls.filter((x) => x !== pr2); gh.delRef(r, 'heads/task/T-002'); clock += C.PASS_PAUSE_MS + 1;
  const gone = await C.checkPass(D, P);
  ok(gone.state === 'unknown' && gone.why === 'partial', 'a pull request seen before that GitHub no longer has: unknown', gone);

  // no-repo and no-token
  const bare = await project('bare', [line('T-001')], { folder: false });
  gh.resetLog();
  const noRepo = await C.checkPass(D, bare, { pressed: true });
  ok(noRepo.state === 'unknown' && noRepo.why === 'no-repo' && noRepo.tasks.length === 0 && noRepo.mainChanged === null && gh.count === 0, 'no repo → unknown (no-repo), 0 requests', noRepo);

  bind(gh, { noToken: true });
  gh.resetLog();
  const noTok = await C.checkPass(D, P, { pressed: true });
  ok(noTok.state === 'unknown' && noTok.why === 'no-token' && noTok.tasks.length === 0 && noTok.mainChanged === null && gh.count === 0, 'no token → unknown (no-token), 0 requests', noTok);
}

// ── §3 more than one page ────────────────────────────────────────────────
section('§3 more than one page');
{
  const P = await project('paging', [line('T-001')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const baseMs = clock - 60 * 60 * 1000;

  // 250 open pulls, task T-001 is oldest → on page 3
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Paged\n', SHA(1));
  gh.addPull(r, { number: 1, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: new Date(baseMs).toISOString(), updated_at: new Date(clock - 1000).toISOString() });
  for (let i = 2; i <= 250; i++) {
    const ts = new Date(baseMs + i * 1000).toISOString();
    gh.addPull(r, { number: i, branch: `feature/x-${i}`, headSha: SHA(i), labels: [], created_at: ts, updated_at: ts });
  }
  bind(gh);
  gh.resetLog();
  const r250 = await C.checkPass(D, P, { pressed: true });
  const pullCalls250 = gh.log.filter((e) => e.path.includes('/pulls?')).length;
  ok(r250.state === 'checked' && r250.tasks.find((t) => t.id === 'T-001')?.place === 'cloud' && pullCalls250 === 3, '250 open pulls: task on page 3 is found', { state: r250.state, pullCalls250 });

  // 501 open pulls → partial
  for (let i = 251; i <= 501; i++) {
    const ts = new Date(baseMs + i * 1000).toISOString();
    gh.addPull(r, { number: i, branch: `feature/x-${i}`, headSha: SHA(i), labels: [], created_at: ts, updated_at: ts });
  }
  clock += C.PASS_PAUSE_MS + 1;
  const r501 = await C.checkPass(D, P, { pressed: true });
  ok(r501.state === 'unknown' && r501.why === 'partial' && r501.tasks.length === 0 && r501.mainChanged === null, '501 open pulls → partial', r501);

  // The task itself on page 1, the list still cut: what the rest holds (a pass-stop, a second pull request) is not known.
  {
    const gh2 = makePassGithub({ now: () => clock }); const r2 = gh2.repo('ana-org/site');
    gh2.setRef(r2, 'heads/task/T-001', SHA(1)); gh2.setContent(r2, '.curator/tickets/T-001.md', '# T-001 Paged\n', SHA(1));
    for (let i = 2; i <= 501; i++) { const ts = new Date(baseMs + i * 1000).toISOString(); gh2.addPull(r2, { number: i, branch: `feature/y-${i}`, headSha: SHA(i), created_at: ts, updated_at: ts }); }
    const top = new Date(clock - 1000).toISOString();
    gh2.addPull(r2, { number: 900, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: top, updated_at: top });
    bind(gh2);
    const cut = await C.checkPass(D, P, { pressed: true });
    ok(cut.state === 'unknown' && cut.why === 'partial' && gh2.log.filter((e) => e.path.includes('/pulls?')).length === 5, 'a cut list is unknown even when the task stands on its first page', cut);
    // The branch lists say that they go on.
    r2.pulls = r2.pulls.slice(-1);
    for (const list of ['heads/task/', 'heads/claim/']) {
      gh2.sw.matchingRefsIncomplete = list; clock += C.PASS_PAUSE_MS + 1;
      ok((await C.checkPass(D, P, { pressed: true })).why === 'partial', `a list of branches that goes on is unknown (${list})`);
    }
    gh2.sw.matchingRefsIncomplete = '';
    // One wrong field in one pull request of an otherwise good list.
    const good = r2.pulls[0]; const bad = [];
    const wrong = { number: '900', state: 'closed', labels: null, created_at: 'soon', updated_at: undefined, head: { ...good.head, sha: 'main' }, base: { ...good.base, repo: { id: null } } };
    for (const [k, v] of Object.entries(wrong)) {
      gh2.sw.routes = { 'pulls-open': { status: 200, body: [{ ...good, [k]: v }] } }; clock += C.PASS_PAUSE_MS + 1;
      const x = await C.checkPass(D, P, { pressed: true });
      if (x.state !== 'unknown' || x.why !== 'malformed') bad.push(`${k}: ${JSON.stringify(x)}`);
    }
    gh2.sw.routes = {}; clock += C.PASS_PAUSE_MS + 1;
    ok(!bad.length && (await C.checkPass(D, P, { pressed: true })).state === 'checked', 'one wrong field in one pull request makes the whole answer unknown', bad);
    bind(gh);
  }

  // Exact 100 open pulls
  r.pulls = r.pulls.slice(0, 100);
  clock += C.PASS_PAUSE_MS + 1;
  gh.resetLog();
  const r100 = await C.checkPass(D, P, { pressed: true });
  const pullCalls100 = gh.log.filter((e) => e.path.includes('/pulls?')).length;
  ok(r100.state === 'checked' && r100.tasks.find((t) => t.id === 'T-001')?.place === 'cloud' && pullCalls100 === 2, 'full page of exactly 100 reads page 2 and succeeds', { state: r100.state, pullCalls100 });

  // Activity with two pages (push on page 2)
  r.pulls = r.pulls.slice(0, 1);
  gh.sw.activityPageSize = 3;
  for (let i = 0; i < 4; i++) {
    gh.addActivity(r, { ref: 'main', timestamp: baseMs + 10000 + i * 1000, activity_type: i === 0 ? 'push' : 'pr_merge' });
  }
  clock += C.PASS_PAUSE_MS + 1;
  gh.resetLog();
  const rAct = await C.checkPass(D, P, { pressed: true });
  const actCalls = gh.log.filter((e) => e.path.includes('/activity?'));
  ok(rAct.state === 'checked' && rAct.mainChanged === true && actCalls.length === 2 && actCalls[1].path.includes('after='), 'activity with two pages follows after cursor and sees push on page 2', { rAct, actCalls });

  // Activity that never ends → partial
  gh.sw.endlessActivity = true;
  clock += C.PASS_PAUSE_MS + 1;
  const rEnd = await C.checkPass(D, P, { pressed: true });
  gh.sw.endlessActivity = false;
  ok(rEnd.state === 'unknown' && rEnd.why === 'partial' && rEnd.tasks.length === 0 && rEnd.mainChanged === null, 'endless activity → partial', rEnd);
}

// ── §4 a stranger's pull request with a lab's label is never 'cloud' ─────
section('§4 a stranger\'s pull request with a lab\'s label is never \'cloud\'');
{
  const P = await project('stranger', [line('T-001'), line('T-002')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = new Date(clock - 5 * 60 * 1000).toISOString();
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setRef(r, 'heads/task/T-002', SHA(2));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Foreign\n', SHA(1));
  gh.setContent(r, '.curator/tickets/T-002.md', '# T-002 Null head repo\n', SHA(2));
  gh.addPull(r, { number: 21, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], sameRepo: false, headRepoId: 8888, created_at: t0, updated_at: t0 });
  gh.addPull(r, { number: 22, branch: 'task/T-002', headSha: SHA(2), labels: ['pass-antigravity'], headRepoNull: true, created_at: t0, updated_at: t0 });

  bind(gh);
  const res = await C.checkPass(D, P, { pressed: true });
  ok(res.state === 'checked' && res.tasks.every((t) => t.place !== 'cloud'), 'foreign pull and null head.repo with lab labels are never cloud', res.tasks);
}

// ── §5 two computers ─────────────────────────────────────────────────────
section('§5 two computers');
{
  const P = await project('two-comp', [
    line('T-001', 'in-progress', `codex/${M2}`),
    line('T-002', 'in-progress', `codex/${M2}`),
    line('T-003', 'todo', A),
    line('T-004', 'in-progress', O),
  ], { otherComputer: true });
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = new Date(clock - 5 * 60 * 1000).toISOString();
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setRef(r, 'heads/task/T-003', SHA(3));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Paused on other\n', SHA(1));
  gh.setContent(r, '.curator/tickets/T-003.md', '# T-003 In cloud\n', SHA(3));
  gh.addPull(r, { number: 31, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-here', 'pass-claude'], created_at: t0, updated_at: t0 });
  gh.addPull(r, { number: 33, branch: 'task/T-003', headSha: SHA(3), labels: ['pass-claude'], created_at: t0, updated_at: t0 });

  bind(gh);
  const res = await C.checkPass(D, P, { pressed: true });
  const byId = (id) => res.tasks.find((t) => t.id === id);
  ok(res.state === 'checked' && byId('T-001')?.place === 'here' && byId('T-001')?.onThis === false, 'pass-here of other computer → here (onThis: false)', byId('T-001'));
  ok(byId('T-002')?.place === 'here' && byId('T-002')?.onThis === false, 'in-progress on other computer → here (onThis: false)', byId('T-002'));
  ok(byId('T-003')?.place === 'cloud', 'cloud task stays cloud', byId('T-003'));
  ok(byId('T-004')?.place === 'here' && byId('T-004')?.onThis === true, 'in-progress on this computer → here (onThis: true)', byId('T-004'));
}

// ── §6 the renamed repository, over the real local server with real fetch ─
section('§6 the renamed repository, over the real local server');
{
  const P = await project('renamed', [line('T-001')]);
  origin('git@github.com:ana-org/old-site.git');
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/new-site', { id: 4242 });
  gh.rename('ana-org/old-site', 'ana-org/new-site');
  const t0 = new Date(clock - 5 * 60 * 1000).toISOString();
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Renamed repo\n', SHA(1));
  gh.addPull(r, { number: 41, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: t0, updated_at: t0 });

  const srv = await gh.listen();
  try {
    PullCheck.__setPullCheckForTest({ now: () => clock });
    C.__setPassCheckForTest({
      now: () => clock,
      readToken: () => ({ ok: true, token: TOKEN }),
      fetchImpl: (url, init) => realFetch(String(url).replace('https://api.github.com', srv.url), init),
    });
    const res = await C.checkPass(D, P, { pressed: true });
    ok(res.state === 'checked' && res.tasks.find((t) => t.id === 'T-001')?.place === 'cloud', '301 redirect to /repositories/<id>/… followed cleanly', res);
    ok(gh.log.some((e) => e.path.startsWith('/repos/ana-org/old-site/')) && gh.log.some((e) => e.path.startsWith('/repositories/4242/')), 'both old name and /repositories/<id> hit on local server', gh.log);
  } finally {
    srv.close();
    origin('git@github.com:ana-org/site.git');
  }
}

// ── §7 nothing hostile gets through ──────────────────────────────────────
section('§7 nothing hostile gets through');
{
  const P = await project('hostile', [line('T-001')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = new Date(clock - 5 * 60 * 1000).toISOString();
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', `# T-001 <script>alert(1)</script>\x00 ${TOKEN}\nBody ${TOKEN}\n`, SHA(1));
  gh.addPull(r, {
    number: 51,
    title: `<script>evil()</script>\x07 ${TOKEN}`,
    branch: 'task/T-001',
    headSha: SHA(1),
    labels: ['pass-claude', '<img src=x>', `bad\n${TOKEN}`, 'UPPER_BAD'],
    created_at: t0,
    updated_at: t0,
  });
  gh.addPull(r, {
    number: 52,
    title: `<svg/onload=1>${TOKEN}`,
    branch: `<svg/onload=1>\x00${TOKEN}`,
    headSha: SHA(2),
    labels: ['pass-claude'],
    defaultBranch: `<b onmouseover=1>${TOKEN}`,
    created_at: t0,
    updated_at: t0,
  });

  bind(gh);
  const saidBefore = said.length;
  const res = await C.checkPass(D, P, { pressed: true });
  const json = JSON.stringify(res);
  const newLogs = said.slice(saidBefore).join('\n');
  ok(res.state === 'checked', 'check succeeds despite hostile title, labels, branch and defaultBranch on another PR', res);
  ok(!/<script|<img|<svg|<b /i.test(json) && !/[\u0000-\u001f\u007f]/.test(json), 'no markup or control characters in the JSON answer', json);
  ok(!json.includes(TOKEN) && !json.includes('Bearer'), 'token stands in no answer', json);
  ok(!said.join('\n').includes(TOKEN) && !newLogs.length, 'token in no log line and checkPass writes no console output', newLogs);
  ok(gh.log.every((e) => e.method === 'GET' && !e.path.includes(TOKEN)), 'only GET requests, token in no address', gh.log);

  let threw = false;
  try { await gh.fetch('https://api.github.com/repos/ana-org/site', { method: 'POST' }); } catch { threw = true; }
  ok(threw, 'stand-in GitHub refuses any method other than GET');
}

// ── §8 mainChanged ───────────────────────────────────────────────────────
section('§8 mainChanged');
{
  const P = await project('main-changed', [line('T-001')]);
  const leaveMs = clock - 30 * 60 * 1000;
  const setup = (activities) => {
    const gh = makePassGithub({ now: () => clock });
    const r = gh.repo('ana-org/site');
    gh.setRef(r, 'heads/task/T-001', SHA(1));
    gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Main check\n', SHA(1));
    gh.addPull(r, { number: 61, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: new Date(leaveMs).toISOString(), updated_at: new Date(clock - 1000).toISOString() });
    for (const a of activities) gh.addActivity(r, a);
    bind(gh);
    return gh;
  };

  setup([{ ref: 'main', timestamp: leaveMs + 60000, activity_type: 'pr_merge' }]);
  const m1 = await C.checkPass(D, P, { pressed: true });
  ok(m1.state === 'checked' && m1.mainChanged === false, 'merged pull (pr_merge) on main → mainChanged: false', m1);

  setup([{ ref: 'main', timestamp: leaveMs - 1000, activity_type: 'push' }]);
  const m2 = await C.checkPass(D, P, { pressed: true });
  ok(m2.state === 'checked' && m2.mainChanged === false, 'push before leaveAt → mainChanged: false', m2);

  setup([{ ref: 'feature/side', timestamp: leaveMs + 60000, activity_type: 'push' }]);
  const m3 = await C.checkPass(D, P, { pressed: true });
  ok(m3.state === 'checked' && m3.mainChanged === false, 'push on another branch → mainChanged: false', m3);

  setup([{ ref: 'main', timestamp: leaveMs + 60000, activity_type: 'push' }]);
  const m4 = await C.checkPass(D, P, { pressed: true });
  ok(m4.state === 'checked' && m4.mainChanged === true, 'push on main after leaveAt → mainChanged: true', m4);

  setup([{ ref: 'main', timestamp: leaveMs, activity_type: 'force_push' }]);
  const m5 = await C.checkPass(D, P, { pressed: true });
  ok(m5.state === 'checked' && m5.mainChanged === true, 'force_push on main at leaveAt → mainChanged: true', m5);
}

// ── §9 when it is asked ──────────────────────────────────────────────────
section('§9 when it is asked');
{
  // No signal → no request at all
  const idle = await project('idle', [line('T-001')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  bind(gh);
  const rNoSig = await C.checkPass(D, idle);
  ok(rNoSig.state === 'none' && rNoSig.checkedAt === null && rNoSig.tasks.length === 0 && rNoSig.mainChanged === null && gh.count === 0, 'no signal → none and 0 requests', rNoSig);
  const nowIdle = await C.passNow(D, idle);
  ok(nowIdle.pass.state === 'none' && nowIdle.ask === false, 'passNow without signal → none, ask: false', nowIdle);

  // Pressed with nothing on GitHub → 1 request and none
  gh.resetLog();
  const rPressed = await C.checkPass(D, idle, { pressed: true });
  ok(rPressed.state === 'none' && gh.count === 1, 'pressed with nothing on GitHub → 1 request and none', { rPressed, count: gh.count });

  // Team project and shared- domain → none and 0 requests
  const teamProj = await project('team-p', [line('T-001')]);
  const ts = await TR.startTeam(D, teamProj, { repo: 'ana-org/site', me: { id: 100, name: 'Ana Kos', login: 'ana-demo' }, name: 'Team', planner: O, expect: 0 });
  if (!ts.ok) throw new Error('startTeam failed: ' + JSON.stringify(ts));
  gh.resetLog();
  const rTeam = await C.checkPass(D, teamProj, { pressed: true });
  ok(rTeam.state === 'none' && gh.count === 0, 'Team project → none and 0 requests', { rTeam, count: gh.count });

  W.makeDomain('shared-cohort', true);
  gh.resetLog();
  const rShared = await C.checkPass('shared-cohort', 'shared-cohort', { pressed: true });
  ok(rShared.state === 'none' && gh.count === 0, 'shared- domain → none and 0 requests', { rShared, count: gh.count });

  // Two tasks out (signalled by workers.json with where: 'cloud') → exactly 7 requests, printed
  const two = await project('two-out', [line('T-001'), line('T-002'), line('T-003')]);
  const t0 = clock - 15 * 60 * 1000;
  writeWorkers(D, two, 'claude-code', M, [
    { id: 'w-cloud-1', harness: 'claude-code', where: 'cloud', task: 'T-001', started: new Date(t0).toISOString(), heard: new Date(t0).toISOString() },
  ], new Date(t0).toISOString());

  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setRef(r, 'heads/task/T-002', SHA(2));
  gh.setRef(r, 'heads/claim/T-001-1', SHA(11));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 First\n', SHA(1));
  gh.setContent(r, '.curator/tickets/T-002.md', '# T-002 Second\n', SHA(2));
  gh.addPull(r, { number: 71, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: new Date(t0).toISOString(), updated_at: new Date(t0).toISOString() });
  gh.addPull(r, { number: 72, branch: 'task/T-002', headSha: SHA(2), labels: ['pass-antigravity'], created_at: new Date(t0).toISOString(), updated_at: new Date(t0).toISOString() });
  gh.addActivity(r, { ref: 'claim/T-001-1', timestamp: t0 + 60000, activity_type: 'branch_creation' });
  gh.addActivity(r, { ref: 'main', timestamp: t0 + 120000, activity_type: 'pr_merge' });

  bind(gh);
  gh.resetLog();
  const rTwo = await C.checkPass(D, two);
  const reqCount = gh.count;
  console.log(`  requests for 2 tasks out: ${reqCount}`);
  ok(rTwo.state === 'checked' && rTwo.tasks.length === 2 && reqCount === 7, `2 tasks out, no question → checked in exactly 7 requests (got ${reqCount})`, { rTwo, log: gh.log });

  // Within PASS_PAUSE_MS without pressed → 0 new requests
  gh.resetLog();
  const rPaused = await C.checkPass(D, two);
  ok(rPaused.state === 'checked' && gh.count === 0, 'second call inside PASS_PAUSE_MS asks nothing', { count: gh.count });

  // Two calls at once → one check (7 requests, not 14)
  clock += C.PASS_PAUSE_MS + 1;
  gh.resetLog();
  let release;
  const gate = new Promise((res) => { release = res; });
  let gated = false;
  gh.sw.before = async () => {
    if (!gated) { gated = true; await gate; }
  };
  const pA = C.checkPass(D, two, { pressed: true });
  const pB = C.checkPass(D, two, { pressed: true });
  await new Promise((res) => setTimeout(res, 30));
  release();
  const [resA, resB] = await Promise.all([pA, pB]);
  gh.sw.before = null;
  ok(resA.state === 'checked' && resB.state === 'checked' && gh.count === 7, 'two calls at once share one check (7 requests, not 14)', { count: gh.count });

  // 'old' after PASS_FRESH_MS
  const fresh = await C.passNow(D, two);
  ok(fresh.pass.state === 'checked' && fresh.ask === true, 'passNow inside PASS_FRESH_MS is checked', fresh);
  clock += C.PASS_FRESH_MS + 1;
  const stale = await C.passNow(D, two);
  ok(stale.pass.state === 'unknown' && stale.pass.why === 'old' && stale.pass.tasks.length === 0 && stale.pass.mainChanged === null, 'passNow after PASS_FRESH_MS → unknown (old)', stale);

  // Task begun during the check is 'here' (triggered before placeTasks re-reads the board)
  let begun = false;
  gh.sw.before = async (_p, info) => {
    if (!begun && info.routeKey === 'order') {
      begun = true;
      await WS.saveWorkingState(D, {
        project: two,
        scope: 'codex',
        harness: 'codex',
        headline: 'started T-003',
        nowState: 'working on T-003',
        tasks: [{ id: 'T-003', state: 'in-progress' }],
      });
    }
  };
  const rDuring = await C.checkPass(D, two, { pressed: true });
  gh.sw.before = null;
  const t3 = rDuring.tasks.find((t) => t.id === 'T-003');
  ok(begun && rDuring.state === 'checked' && t3?.place === 'here' && t3?.onThis === true, 'a task begun during the check is here', t3);
}

// ── §10 what this computer cannot read, a press during a look, the route ──
section('§10 local doubt, the press, the route');
{
  const P = await project('local', [line('T-001'), line('T-002')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const at = new Date(clock - 60000).toISOString();
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 One\n', SHA(1));
  gh.addPull(r, { number: 81, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude'], created_at: at, updated_at: at });
  bind(gh);

  // The route: the page's own two requests, with the page's own answers.
  const express = (await import('express')).default;
  const app = express(); app.use(express.json()); app.use('/api/memory', (await import(W.mod('src/routes/memory.js'))).default);
  const srv = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
  const url = `http://127.0.0.1:${srv.address().port}/api/memory/${D}/${P}/tasks`;
  const get = async () => (await realFetch(url)).json();
  const post = async (body) => (await realFetch(url + '/github', { method: 'POST', headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })).json();
  const g0 = await get();
  ok(g0.ok && !('pass' in g0) && !('github' in g0) && gh.count === 0, 'GET before anything: no `pass`, no wish to ask, no request', g0.github);
  const p0 = await post();
  ok(p0.ok && p0.pass.state === 'none' && p0.changed === false && gh.count === 0, 'POST without a reason: none, and GitHub is not asked', p0);
  const p1 = await post({ pass: true });
  ok(p1.pass.state === 'checked' && p1.pass.tasks[0].place === 'cloud' && p1.changed === true, 'POST { pass: true }: asked and answered', p1);
  gh.resetLog();
  const g1 = await get();
  ok(g1.pass.state === 'checked' && g1.pass.tasks.length === 1 && g1.github.ask === true && gh.count === 0, 'GET then carries the answer and asks nothing', g1.pass);
  clock += C.PASS_PAUSE_MS + 1;
  const p2 = await post();
  ok(p2.pass.state === 'checked' && p2.changed === false, 'the same answer again changes nothing', p2);
  gh.sw.offline = true; clock += C.PASS_PAUSE_MS + 1;
  const p3 = await post();
  ok(p3.pass.state === 'unknown' && p3.changed === true && (await get()).pass.state === 'unknown', 'offline: the page loses the promise at once', p3.pass);
  gh.sw.offline = false; clock += C.PASS_PAUSE_MS + 1;
  ok((await post()).pass.state === 'checked', '…and has it back when GitHub answers, without another press');

  // A file here that cannot be read may hold a task that was sent.
  const wf = path.join(DOMAINS, D, 'state', P, 'codex', M, 'workers.json');
  writeFileSync(wf, '{ broken');
  ok((await get()).pass.why === 'old', 'a damaged report makes the kept answer old');
  clock += C.PASS_PAUSE_MS + 1;
  const hurt = await C.checkPass(D, P);
  ok(hurt.state === 'unknown' && hurt.why === 'partial', 'a damaged report: unknown, never checked', hurt);
  writeWorkers(D, P, 'codex', M, [], at);

  // Reported sent, and GitHub shows nothing of it: said as not sent. (`pass` and `sent` in workers.json come with branch v4270/screens.)
  const w1 = (o) => ({ id: 'w-2', harness: 'claude-code', where: 'cloud', task: 'T-002', pass: true, sent: at, started: at, heard: at, ...o });
  writeWorkers(D, P, 'codex', M, [w1()], at);
  const { readWorkersFile } = await import(W.mod('src/brain/workers-file.js'));
  const kept = await readWorkersFile(D, { project: P, scope: 'codex', machine: M });
  if (kept.file.workers[0].pass === true) {
    writeWorkers(D, P, 'codex', M, [], at); clock += C.PASS_PAUSE_MS + 1;
    ok((await C.checkPass(D, P)).state === 'checked', 'nothing reported sent: checked');
    writeWorkers(D, P, 'codex', M, [w1()], at);
    ok((await get()).pass.why === 'old', 'a new report of a sent task makes the kept answer old');
    clock += C.PASS_PAUSE_MS + 1;
    const miss = await C.checkPass(D, P);
    ok(miss.state === 'checked' && miss.tasks.find((t) => t.id === 'T-002')?.place === 'not-sent' && miss.tasks.find((t) => t.id === 'T-001')?.place === 'cloud', 'one of two never arrived: not-sent, the other in the cloud', miss.tasks);
  } else console.log('  · workers.json does not carry `pass` on this branch yet: this step runs after the join');
  writeWorkers(D, P, 'codex', M, [], at);

  // Seen in the cloud, then merged, with a hundred others closed after it: asked by its number, never lost in a list.
  r.pulls[0].state = 'closed'; r.pulls[0].merged_at = new Date(clock).toISOString(); r.pulls[0].updated_at = r.pulls[0].merged_at; gh.delRef(r, 'heads/task/T-001');
  clock += C.PASS_PAUSE_MS + 1;
  for (let i = 100; i < 230; i++) gh.addPull(r, { number: i, state: 'closed', branch: `feature/z-${i}`, headSha: SHA(i), created_at: at, updated_at: new Date(clock + i).toISOString() });
  const home = await C.checkPass(D, P);
  ok(home.state === 'checked' && home.tasks[0]?.place === 'back' && home.tasks[0].merged === true && home.tasks[0].pr === 81 && home.tasks[0].lab === 'claude', 'merged long ago in a long list: back, merged', home);
  // One that is nowhere any more (its branch was renamed): unknown once, not for ever.
  gh.setRef(r, 'heads/task/T-001', SHA(1)); r.pulls[0].state = 'open'; r.pulls[0].merged_at = null; r.pulls[0].updated_at = new Date(clock).toISOString();
  clock += C.PASS_PAUSE_MS + 1; await C.checkPass(D, P, { pressed: true });
  r.pulls[0].head.ref = 'other/name'; gh.delRef(r, 'heads/task/T-001'); clock += C.PASS_PAUSE_MS + 1;
  const odd = await C.checkPass(D, P); clock += C.PASS_PAUSE_MS + 1; const then = await C.checkPass(D, P);
  ok(odd.state === 'unknown' && odd.why === 'partial' && then.state === 'none', 'a task that is nowhere: unknown once, then forgotten', { odd, then });
  r.pulls = r.pulls.slice(0, 1); r.pulls[0].head.ref = 'task/T-001'; gh.setRef(r, 'heads/task/T-001', SHA(1));
  // Here at the look, sent after it: the kept answer is old.
  bind(gh, { isSent: (w) => w.where === 'cloud' }); await C.checkPass(D, P, { pressed: true });
  const sentLater = new Date(clock + 1000).toISOString(); writeWorkers(D, P, 'codex', M, [{ id: 'w-1', harness: 'codex', where: 'cloud', task: 'T-001', started: sentLater, heard: sentLater }], sentLater);
  clock += 2000;
  ok((await get()).pass.why === 'old', 'a task sent again after the look makes the kept answer old');
  writeWorkers(D, P, 'codex', M, [], at);

  // Another repository now: what was seen in the old one is neither shown nor looked for.
  clock += C.PASS_PAUSE_MS + 1; await C.checkPass(D, P);
  origin('git@github.com:ana-org/other.git'); gh.repo('ana-org/other');
  ok((await get()).pass.why === 'old', 'another repository: the kept answer is old');
  clock += C.PASS_PAUSE_MS + 1;
  ok((await C.checkPass(D, P)).state === 'none', '…and a new look finds nothing there');
  origin('git@github.com:ana-org/site.git');

  // A press while a look without a reason is out: the press is answered by a look of its own.
  bind(gh); gh.resetLog();
  const [quiet, pressed] = await Promise.all([C.checkPass(D, P), C.checkPass(D, P, { pressed: true })]);
  ok(quiet.state === 'none' && pressed.state === 'checked', 'a press during another look is not lost', { quiet, pressed });
  await new Promise((res) => srv.close(res));
}

done('pass check');
process.exit(0);
