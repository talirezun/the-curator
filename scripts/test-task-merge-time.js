#!/usr/bin/env node
/**
 * OFFLINE — task merge time repair:
 *   · a merged task shows its OWN merge time: GitHub's mergedAt when known,
 *     else the save that FIRST said it merged, else no time (null) — never the
 *     plan's last save time and never GitHub's seenAt;
 *   · old SPEC.md files and older-style rewrites without `merged:` stay valid,
 *     show no time (never recover from journal.jsonl), and are never stamped later;
 *   · unreadable merged task lines or a current file with no parsable task list
 *     keep their stored time (or none), never stamped with the new save;
 *   · reopening a merged task and merging it again gets the NEW merge time;
 *   · malformed or future times are dropped everywhere;
 *   · two computers agree from synced files (and GitHub's merge time travels in
 *     SPEC.md when the saving computer knows it);
 *   · every reader agrees (tasksPayload, all-projects, panel/tasks UI, MCP, phone copy)
 *     and text with no time reads well.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('task-merge-time');
const { WS, DOMAINS, USER_DATA } = W;

const SPEC = await import(W.mod('src/brain/spec.js'));
const PS = await import(W.mod('src/brain/pull-seen.js'));
const OV = await import(W.mod('src/brain/orchestration-view.js'));
const AP = await import(W.mod('src/brain/all-projects.js'));
const TV = await import(W.mod('src/brain/team-view.js'));
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const ALL_MODEL = await import(W.mod('src/public/next/views/projects/all/model.js'));
const PANEL = await import(W.mod('src/public/next/views/projects/panel.js'));
const TASKS_UI = await import(W.mod('src/public/next/views/projects/tasks.js'));

const D = 'work';
W.makeDomain(D);
const M = WS.machineId();
const O = `claude-code/${M}`;
const A = `codex/${M}`;
const KEPT = path.join(USER_DATA, 'pull-requests-seen.json');

const NOW = Date.parse('2025-12-20T12:00:00.000Z');
const T1 = '2025-12-10T08:00:00.000Z';
const T2 = '2025-12-12T09:30:00.000Z';
const T_GH = '2025-12-11T14:15:00.000Z';
const T_FUTURE = '2025-12-20T12:10:00.000Z'; // 10 min ahead of NOW (> 5 min skew)
const T_SKEW = '2025-12-20T12:03:00.000Z';   // 3 min ahead of NOW (within 5 min skew)

const specBody = (lines) => `# Spec: Demo\n\n## Goal\nShip.\n\n## Decisions\nNone.\n\n## Tasks\n${lines.join('\n')}\n`;

async function mkProject(name, lines) {
  await WS.createProject(D, name, {});
  for (const sc of ['claude-code', 'codex']) {
    await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  }
  await WS.setOrchestration(D, name, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const s = await WS.saveSpec(D, name, { scope: 'claude-code', baseVersion: 0, text: specBody(lines) });
  if (!s.ok) throw new Error(`mkProject saveSpec failed: ${JSON.stringify(s)}`);
  return s;
}

section('§1 spec.js: validMergeTime, merged front matter, and taskBoard');
{
  ok(typeof SPEC.validMergeTime === 'function', 'validMergeTime is exported');
  ok(SPEC.validMergeTime(T1, NOW) === T1, 'valid ISO passes');
  ok(SPEC.validMergeTime('2025-12-10T10:00:00+02:00', NOW) === T1, 'ISO with offset normalises to UTC');
  ok(SPEC.validMergeTime(Date.parse(T1), NOW) === T1, 'positive epoch ms normalises to ISO');
  ok(SPEC.validMergeTime(T_SKEW, NOW) === T_SKEW, 'small clock skew (3 min) is accepted');
  ok(SPEC.validMergeTime(T_FUTURE, NOW) === null, 'future time (> 5 min ahead) is dropped');
  ok(SPEC.validMergeTime('2026-02-30T10:00:00Z', NOW) === null, 'calendar rollover (Feb 30) is dropped');
  ok(SPEC.validMergeTime('not-a-date', NOW) === null, 'malformed string is dropped');
  ok(SPEC.validMergeTime('2026-12-10', NOW) === null, 'date-only without time/zone is dropped');
  ok(SPEC.validMergeTime(0, NOW) === null && SPEC.validMergeTime(-5, NOW) === null, 'non-positive ms is dropped');
  ok(SPEC.validMergeTime(null, NOW) === null && SPEC.validMergeTime('', NOW) === null, 'null/empty is dropped');

  // serialiseSpec omits merged: when empty
  const noMerged = SPEC.serialiseSpec({ project: 'demo', version: 1, orchestrator: O, agents: [O, A], saved: T2 }, specBody([`- [ ] T-001 First | status: todo | by: ${A}`]));
  ok(!/^merged:/m.test(noMerged), 'serialiseSpec omits merged: when empty');

  // serialiseSpec writes sorted merged: and parseSpec round-trips it
  const withMerged = SPEC.serialiseSpec({
    project: 'demo', version: 2, orchestrator: O, agents: [O, A], saved: T2,
    merged: new Map([['T-002', T2], ['T-001', T1]]),
  }, specBody([
    `- [x] T-001 First | status: merged | by: ${A}`,
    `- [x] T-002 Second | status: merged | by: ${A}`,
  ]));
  ok(withMerged.includes(`merged: T-001=${T1}, T-002=${T2}\n`), 'serialiseSpec writes deterministic sorted merged: line');
  const p = SPEC.parseSpec(withMerged, { requireFront: true, now: NOW });
  ok(p.ok && p.front.merged instanceof Map, 'parseSpec parses merged map');
  ok(p.front.merged.get('T-001') === T1 && p.front.merged.get('T-002') === T2, 'parseSpec preserves valid merge times');

  // Malformed and future entries in merged: are dropped
  const dirtyText = withMerged.replace(`merged: T-001=${T1}, T-002=${T2}`, `merged: T-001=${T1}, T-002=${T_FUTURE}, T-003=bogus, T-004=2026-02-30T00:00:00Z`);
  const dirtyParsed = SPEC.parseSpec(dirtyText, { requireFront: true, now: NOW });
  ok(dirtyParsed.ok, 'dirty merged: entries do not break parseSpec');
  ok(dirtyParsed.front.merged.get('T-001') === T1, 'valid entry kept');
  ok(!dirtyParsed.front.merged.has('T-002'), 'future entry dropped');
  ok(!dirtyParsed.front.merged.has('T-003') && !dirtyParsed.front.merged.has('T-004'), 'malformed/rollover entries dropped');

  // Old SPEC.md without merged: stays valid and taskBoard gives since: null (NEVER specSavedMs)
  const oldSpecText = SPEC.serialiseSpec({ project: 'demo', version: 3, orchestrator: O, agents: [O, A], saved: T2 }, specBody([
    `- [x] T-001 Old merged | status: merged | by: ${A}`,
    `- [ ] T-002 Open | status: todo | by: ${A}`,
  ]));
  const oldParsed = SPEC.parseSpec(oldSpecText, { requireFront: true, now: NOW });
  ok(oldParsed.ok && oldParsed.front.merged instanceof Map && oldParsed.front.merged.size === 0, 'old file without merged: parses cleanly with empty Map');
  const oldBoard = SPEC.taskBoard({ spec: oldParsed, specSavedMs: Date.parse(T2), now: NOW });
  const oldT1 = oldBoard.tasks.find((t) => t.id === 'T-001');
  ok(oldT1.since === null, 'merged task without own merge time has since: null, never specSavedMs', oldT1.since);

  // taskBoard uses task's own merge time from front.merged, not specSavedMs
  const savedLater = '2025-12-15T18:00:00.000Z';
  const ownText = SPEC.serialiseSpec({
    project: 'demo', version: 4, orchestrator: O, agents: [O, A], saved: savedLater,
    merged: new Map([['T-001', T1]]),
  }, specBody([
    `- [x] T-001 First | status: merged | by: ${A}`,
    `- [x] T-002 Untimed | status: merged | by: ${A}`,
  ]));
  const ownBoard = SPEC.taskBoard({ spec: SPEC.parseSpec(ownText, { requireFront: true, now: NOW }), specSavedMs: Date.parse(savedLater), now: NOW });
  ok(ownBoard.tasks[0].since === Date.parse(T1), 'T-001 gets its own merge time, not later specSavedMs', ownBoard.tasks[0].since);
  ok(ownBoard.tasks[1].since === null, 'T-002 without merge time gets null, not specSavedMs', ownBoard.tasks[1].since);
}

section('§2 pull-seen.js: GitHub merge time wins, never seenAt, malformed/future dropped');
{
  const planSpec = SPEC.parseSpec(SPEC.serialiseSpec({
    project: 'gh', version: 2, orchestrator: O, agents: [O, A], saved: T2,
    merged: new Map([['T-001', T2]]),
  }, specBody([
    `- [x] T-001 Already merged in plan | status: merged | by: ${A} | pr: #10`,
    `- [ ] T-002 Still in review | status: in-review | by: ${A} | pr: #11`,
    `- [ ] T-003 In review no mergedAt | status: in-review | by: ${A} | pr: #12`,
    `- [x] T-004 Merged with future GH time | status: merged | by: ${A} | pr: #13`,
  ])), { requireFront: true, now: NOW });
  const tb = { board: SPEC.taskBoard({ spec: planSpec, specSavedMs: Date.parse(T2), now: NOW }) };
  const seenAt = '2025-12-16T10:00:00.000Z';
  const kept = new Map([
    [`${D}/gh`, {
      repo: 'owner/repo',
      pulls: new Map([
        [10, { state: 'merged', seenAt, mergedAt: T_GH }],
        [11, { state: 'merged', seenAt, mergedAt: T_GH }],
        [12, { state: 'merged', seenAt }], // no mergedAt from GitHub
        [13, { state: 'merged', seenAt, mergedAt: T_FUTURE }], // future mergedAt
      ]),
    }],
  ]);
  const out = PS.withPulls(tb, D, 'gh', kept, NOW);
  const byId = new Map(out.board.tasks.map((t) => [t.id, t]));
  ok(byId.get('T-001').since === Date.parse(T_GH), 'already-merged task gets GitHub mergedAt instead of plan save time', byId.get('T-001').since);
  ok(byId.get('T-002').state === 'merged' && byId.get('T-002').since === Date.parse(T_GH), 'in-review task merged on GitHub gets GitHub mergedAt');
  ok(byId.get('T-003').state === 'merged' && byId.get('T-003').since === null, 'in-review task merged on GitHub without mergedAt gets null, NEVER seenAt', byId.get('T-003').since);
  ok(byId.get('T-004').since === null && !byId.get('T-004').github.mergedAt, 'future GitHub mergedAt is dropped', byId.get('T-004'));

  // keepPulls + readPulls drop malformed/future mergedAt on disk
  await PS.keepPulls(`${D}/gh-disk`, 'owner/repo', new Map([
    [20, { state: 'merged', mergedAt: T_GH }],
    [21, { state: 'merged', mergedAt: T_FUTURE }],
    [22, { state: 'merged', mergedAt: '2026-02-30T10:00:00Z' }],
  ]), new Set([20, 21, 22]), NOW);
  const r = PS.readPulls(NOW).get(`${D}/gh-disk`);
  ok(r.pulls.get(20).mergedAt === T_GH, 'valid mergedAt kept on disk');
  ok(!r.pulls.get(21).mergedAt, 'future mergedAt not kept');
  ok(!r.pulls.get(22).mergedAt, 'malformed mergedAt not kept');

  // mergedOnGitHub also drops future/malformed mergedAt
  writeFileSync(KEPT, JSON.stringify({
    v: 1,
    projects: {
      [`${D}/gh-disk`]: {
        repo: 'owner/repo',
        pulls: {
          20: { state: 'merged', seenAt, mergedAt: T_GH },
          21: { state: 'merged', seenAt, mergedAt: T_FUTURE },
        },
      },
    },
  }, null, 2));
  const mg = PS.mergedOnGitHub(D, 'gh-disk', [
    { id: 'T-020', state: 'in-review', pr: '#20' },
    { id: 'T-021', state: 'in-review', pr: '#21' },
  ], NOW);
  ok(mg && mg.tasks.length === 2, 'mergedOnGitHub returns both in-review merged PRs');
  ok(mg.tasks[0].merged_at === T_GH, 'valid merged_at reported');
  ok(mg.tasks[1].merged_at === null, 'future merged_at dropped to null');
}

section('§3 saveSpec & readTaskBoard: first-merged, later saves, re-merge, old files, older-style rewrite');
{
  const p = 'lifecycle';
  const s1 = await mkProject(p, [
    `- [ ] T-001 First | status: in-progress | by: ${A}`,
    `- [ ] T-002 Second | status: todo | by: ${A}`,
  ]);
  const specPath = path.join(DOMAINS, D, 'state', p, 'claude-code', M, 'SPEC.md');
  ok(!/^merged:/m.test(readFileSync(specPath, 'utf8')), 'v1 with no merged tasks has no merged: line');

  // v2: T-001 merges
  await new Promise((r) => setTimeout(r, 15));
  const s2 = await WS.saveSpec(D, p, {
    scope: 'claude-code', baseVersion: s1.version,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
      `- [ ] T-002 Second | status: in-progress | by: ${A}`,
    ]),
  });
  ok(s2.ok, 'v2 save succeeded');
  const t1First = s2.saved;

  // v3: T-002 changes, T-001 stays merged -> T-001 keeps t1First!
  await new Promise((r) => setTimeout(r, 20));
  const s3 = await WS.saveSpec(D, p, {
    scope: 'claude-code', baseVersion: s2.version,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
      `- [ ] T-002 Second | status: in-review | by: ${A}`,
    ]),
  });
  ok(s3.ok && s3.saved !== t1First, 'v3 has a later save time');
  const tb3 = await WS.readTaskBoard(D, p);
  ok(tb3.board.tasks.find((t) => t.id === 'T-001').since === Date.parse(t1First), 'T-001 keeps its first-merged time after later plan save');

  // v4: T-001 goes back to in-progress -> cleared from merged:
  await new Promise((r) => setTimeout(r, 15));
  const s4 = await WS.saveSpec(D, p, {
    scope: 'claude-code', baseVersion: s3.version,
    text: specBody([
      `- [ ] T-001 First | status: in-progress | by: ${A}`,
      `- [ ] T-002 Second | status: in-review | by: ${A}`,
    ]),
  });
  ok(s4.ok && !/^merged:/m.test(readFileSync(specPath, 'utf8')), 'reopening T-001 clears merged:');

  // v5: T-001 merges again -> gets NEW time (s5.saved)
  await new Promise((r) => setTimeout(r, 20));
  const s5 = await WS.saveSpec(D, p, {
    scope: 'claude-code', baseVersion: s4.version,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
      `- [ ] T-002 Second | status: in-review | by: ${A}`,
    ]),
  });
  ok(s5.ok && s5.saved !== t1First, 'v5 re-merge has a newer timestamp');
  const tb5 = await WS.readTaskBoard(D, p);
  ok(tb5.board.tasks.find((t) => t.id === 'T-001').since === Date.parse(s5.saved), 're-merged T-001 gets the NEW merge time');

  // Older-style rewrite: strip merged: from SPEC.md while journal.jsonl still has the history.
  // Must show NO time (no journal recovery) and never be stamped on a later save.
  const stripped = readFileSync(specPath, 'utf8').replace(/^merged:.*\n/m, '');
  writeFileSync(specPath, stripped, 'utf8');
  const tbStripped = await WS.readTaskBoard(D, p);
  ok(tbStripped.board.tasks.find((t) => t.id === 'T-001').since === null, 'older-style rewrite without merged: shows null (no journal recovery)', tbStripped.board.tasks.find((t) => t.id === 'T-001').since);

  // Next saveSpec must NOT recover T-001 from journal or stamp it with s6.saved; newly merged T-002 gets s6.saved
  await new Promise((r) => setTimeout(r, 15));
  const s6 = await WS.saveSpec(D, p, {
    scope: 'claude-code', baseVersion: s5.version,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
      `- [x] T-002 Second | status: merged | by: ${A}`,
    ]),
  });
  ok(s6.ok, 'v6 save after older-style rewrite succeeds');
  const spec6 = SPEC.parseSpec(readFileSync(specPath, 'utf8'), { requireFront: true });
  ok(!spec6.front.merged.has('T-001'), 'v6 does not recover from journal or stamp already-merged T-001', spec6.front.merged.get('T-001'));
  ok(spec6.front.merged.get('T-002') === s6.saved, 'v6 stamps newly merged T-002 with its own first-merged time');
  const tb6 = await WS.readTaskBoard(D, p);
  ok(tb6.board.tasks.find((t) => t.id === 'T-001').since === null, 'T-001 stays null after later save');

  // Old SPEC.md with no merged: AND no journal history -> stays null, never stamped on later save
  const pOld = 'old-spec';
  await WS.createProject(D, pOld, {});
  for (const sc of ['claude-code', 'codex']) {
    await WS.saveWorkingState(D, { project: pOld, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  }
  await WS.setOrchestration(D, pOld, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const oldSpecPath = path.join(DOMAINS, D, 'state', pOld, 'claude-code', M, 'SPEC.md');
  writeFileSync(oldSpecPath, SPEC.serialiseSpec({
    project: pOld, version: 1, orchestrator: O, agents: [O, A], saved: T1,
  }, specBody([
    `- [x] T-001 Legacy merged | status: merged | by: ${A}`,
    `- [ ] T-002 Open | status: todo | by: ${A}`,
  ])), 'utf8');
  const tbOld = await WS.readTaskBoard(D, pOld);
  ok(tbOld.board.tasks.find((t) => t.id === 'T-001').since === null, 'legacy SPEC.md without merged: gives since: null');
  const sOld2 = await WS.saveSpec(D, pOld, {
    scope: 'claude-code', baseVersion: 1,
    text: specBody([
      `- [x] T-001 Legacy merged | status: merged | by: ${A}`,
      `- [ ] T-002 Open | status: in-progress | by: ${A}`,
    ]),
  });
  ok(sOld2.ok, 'saving over legacy SPEC.md succeeds');
  const tbOld2 = await WS.readTaskBoard(D, pOld);
  ok(tbOld2.board.tasks.find((t) => t.id === 'T-001').since === null, 'already-merged legacy task stays null after later save (never stamped with new save time)');
}

section('§3b saveSpec: unreadable task line or no parsable task list keeps stored time or none');
{
  async function seedRawSpec(name, rawSpec) {
    await WS.createProject(D, name, {});
    for (const sc of ['claude-code', 'codex']) {
      await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
    }
    await WS.setOrchestration(D, name, { on: true, orchestrator: O, excluded: [], expect: 0 });
    const sp = path.join(DOMAINS, D, 'state', name, 'claude-code', M, 'SPEC.md');
    writeFileSync(sp, rawSpec, 'utf8');
    return sp;
  }

  // 1. Unreadable line for T-001 (typo: in ids/warnings, not in tasks) WITH stored merge time T1 -> keeps T1, never stamped with new save
  const sp1 = await seedRawSpec('unreadable-timed', SPEC.serialiseSpec({
    project: 'unreadable-timed', version: 1, orchestrator: O, agents: [O, A], saved: T1,
    merged: new Map([['T-001', T1]]),
  }, specBody([
    `- [x] T-001 First | status: merged | badpair`,
    `- [ ] T-002 Second | status: in-progress | by: ${A}`,
  ])));
  const r1 = await WS.saveSpec(D, 'unreadable-timed', {
    scope: 'claude-code', baseVersion: 1,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
      `- [x] T-002 Second | status: merged | by: ${A}`,
    ]),
  });
  ok(r1.ok, 'save fixing unreadable line with stored time succeeds');
  const p1 = SPEC.parseSpec(readFileSync(sp1, 'utf8'), { requireFront: true });
  ok(p1.front.merged.get('T-001') === T1, 'unreadable merged line keeps stored time T1, never stamped with new save', p1.front.merged.get('T-001'));
  ok(p1.front.merged.get('T-002') === r1.saved, 'readable non-merged task moving to merged still gets new save time');

  // 2. Unreadable line for T-001 WITH NO stored merge time -> writes NO time, never stamped with new save
  const sp2 = await seedRawSpec('unreadable-untimed', SPEC.serialiseSpec({
    project: 'unreadable-untimed', version: 1, orchestrator: O, agents: [O, A], saved: T1,
  }, specBody([
    `- [x] T-001 First | status: merged | badpair`,
  ])));
  const r2 = await WS.saveSpec(D, 'unreadable-untimed', {
    scope: 'claude-code', baseVersion: 1,
    text: specBody([
      `- [x] T-001 First | status: merged | by: ${A}`,
    ]),
  });
  ok(r2.ok, 'save fixing unreadable line without stored time succeeds');
  const p2 = SPEC.parseSpec(readFileSync(sp2, 'utf8'), { requireFront: true });
  ok(!p2.front.merged.has('T-001'), 'unreadable merged line without stored time writes no time', p2.front.merged.get('T-001'));

  // 3. Current file with NO parsable task list at all (misspelled ## Task heading) WITH stored time T1 -> keeps T1
  const noListBody = `# Spec: Demo\n\n## Goal\nShip.\n\n## Decisions\nNone.\n\n## Task\n- [x] T-001 First | status: merged | by: ${A}\n`;
  const sp3 = await seedRawSpec('nolist-timed', SPEC.serialiseSpec({
    project: 'nolist-timed', version: 1, orchestrator: O, agents: [O, A], saved: T1,
    merged: new Map([['T-001', T1]]),
  }, noListBody));
  const r3 = await WS.saveSpec(D, 'nolist-timed', {
    scope: 'claude-code', baseVersion: 1,
    text: specBody([`- [x] T-001 First | status: merged | by: ${A}`]),
  });
  ok(r3.ok, 'save over file with no parsable task list (with stored time) succeeds');
  const p3 = SPEC.parseSpec(readFileSync(sp3, 'utf8'), { requireFront: true });
  ok(p3.front.merged.get('T-001') === T1, 'no parsable task list keeps stored time T1, never stamped with new save', p3.front.merged.get('T-001'));

  // 4. Current file with NO parsable task list at all and NO stored time -> writes NO time
  const sp4 = await seedRawSpec('nolist-untimed', SPEC.serialiseSpec({
    project: 'nolist-untimed', version: 1, orchestrator: O, agents: [O, A], saved: T1,
  }, noListBody));
  const r4 = await WS.saveSpec(D, 'nolist-untimed', {
    scope: 'claude-code', baseVersion: 1,
    text: specBody([`- [x] T-001 First | status: merged | by: ${A}`]),
  });
  ok(r4.ok, 'save over file with no parsable task list (without stored time) succeeds');
  const p4 = SPEC.parseSpec(readFileSync(sp4, 'utf8'), { requireFront: true });
  ok(!p4.front.merged.has('T-001'), 'no parsable task list without stored time writes no time', p4.front.merged.get('T-001'));
}

section('§4 two computers & Team projects');
{
  // When Computer A knows GitHub's mergedAt and saves SPEC.md, GitHub's time travels in SPEC.md to Computer B
  const pSync = 'two-pcs';
  const s1 = await mkProject(pSync, [`- [ ] T-001 Ship PR | status: in-review | by: ${A} | pr: #42`]);
  const ghAt = new Date(Date.now() - 3600_000).toISOString();
  await PS.keepPulls(`${D}/${pSync}`, 'owner/repo', new Map([[42, { state: 'merged', mergedAt: ghAt }]]), new Set([42]), Date.now());
  const s2 = await WS.saveSpec(D, pSync, {
    scope: 'claude-code', baseVersion: s1.version,
    text: specBody([`- [x] T-001 Ship PR | status: merged | by: ${A} | pr: #42`]),
  });
  ok(s2.ok, 'Computer A saves merged task while knowing GitHub mergedAt');
  const specBytes = readFileSync(path.join(DOMAINS, D, 'state', pSync, 'claude-code', M, 'SPEC.md'), 'utf8');
  const parsedSync = SPEC.parseSpec(specBytes, { requireFront: true });
  ok(parsedSync.front.merged.get('T-001') === ghAt, 'GitHub mergedAt is persisted in SPEC.md so Computer B derives the exact same time');

  // Computer B (empty pull-requests-seen.json) reads the synced SPEC.md and agrees
  writeFileSync(KEPT, JSON.stringify({ v: 1, projects: {} }, null, 2));
  const tbB = await WS.readTaskBoard(D, pSync);
  ok(tbB.board.tasks[0].since === Date.parse(ghAt), 'Computer B without pull-requests-seen.json agrees with Computer A');

  // Team project: the planner's own plan keeps merged: and buildTeamView uses it (never plan.saved); the published copy carries none
  const key = 'u100-12345678';
  const localSpec = SPEC.parseSpec(SPEC.serialiseSpec({
    project: pSync, version: 3, orchestrator: O, agents: [O, A], saved: T2,
    team: 1, people: new Map([['ben', 200]]), offers: new Map(), earlier: new Map(),
    merged: new Map([['T-001', T1]]),
  }, specBody([
    `- [x] T-001 Team merged | status: merged | by: @ben`,
    `- [x] T-002 Team untimed | status: merged | by: @ben`,
  ])), { requireFront: true, team: true, now: NOW });
  const published = TV.publishSpec({ parsed: localSpec, key, team: 1, refOf: () => 'claude-code@11111111' });
  // What leaves for the team is a list of named fields, each said in Setup before the press (test-setup-team ★): the merge times are not one of them.
  ok(!/^merged:/m.test(published) && !published.includes(T1), 'publishSpec sends no merged: line to the team; the times stay in this person\'s own SPEC.md');
  ok(Object.keys(localSpec.front).indexOf('merged') === -1 && localSpec.front.merged.get('T-001') === T1, 'the parsed head keeps the times without a new key of its own (a reply that carries the head keeps its bytes)');
  const rec = {
    v: 1, key, repo: 'owner/repo', name: 'Demo', role: 'owner', version: 1,
    me: { id: 100, login: 'owner', name: 'Owner' }, owner: 100, ownerName: 'Owner',
    orchestrator: { person: 100, agent: 'claude-code', since: 0 }, previous: [], next: null, removed: [], stopped: false,
    joinedAt: T1, leftAt: null, deleteSent: false, share: { handoffs: true }, orchestrates: null,
  };
  const view = TV.buildTeamView({
    rec, copies: [], clean: (x) => x,
    localSpecs: [{ agent: O, parsed: localSpec, version: 3, saved: T2, text: published }],
    localOrchestrator: O, answers: [], reports: [],
  });
  const tv1 = view.tasks.find((t) => t.id === 'T-001');
  const tv2 = view.tasks.find((t) => t.id === 'T-002');
  ok(tv1.since === Date.parse(T1), 'buildTeamView gives merged task its own merge time', tv1.since);
  ok(tv2.since === null, 'buildTeamView gives untimed merged task since: null (never plan.saved)', tv2.since);
}

section('§5 every reader agrees & no-time text reads well');
{
  const p = 'readers';
  const s1 = await mkProject(p, [
    `- [x] T-001 First | status: merged | by: ${A} | pr: #50`,
    `- [x] T-002 Second | status: merged | by: ${A}`,
  ]);
  // Strip merged: from T-002 by rewriting SPEC.md and clearing journal to simulate an old untimed task T-002 while T-001 has GitHub mergedAt
  const specPath = path.join(DOMAINS, D, 'state', p, 'claude-code', M, 'SPEC.md');
  const journalPath = path.join(DOMAINS, D, 'state', p, 'claude-code', M, 'journal.jsonl');
  const ghAt = new Date(Date.now() - 2 * 3600_000).toISOString();
  const planSaved = new Date(Date.now() - 60_000).toISOString();
  writeFileSync(specPath, SPEC.serialiseSpec({
    project: p, version: s1.version, orchestrator: O, agents: [O, A], saved: planSaved,
  }, specBody([
    `- [x] T-001 First | status: merged | by: ${A} | pr: #50`,
    `- [x] T-002 Second | status: merged | by: ${A}`,
  ])), 'utf8');
  writeFileSync(journalPath, '', 'utf8');
  await PS.keepPulls(`${D}/${p}`, 'owner/repo', new Map([[50, { state: 'merged', mergedAt: ghAt }]]), new Set([50]), Date.now());

  // 1. orchestration-view.js tasksPayload
  const payload = await OV.tasksPayload(D, p);
  const pt1 = payload.tasks.find((t) => t.id === 'T-001');
  const pt2 = payload.tasks.find((t) => t.id === 'T-002');
  ok(pt1.since === ghAt, 'tasksPayload gives T-001 GitHub mergedAt', pt1.since);
  ok(pt2.since === null, 'tasksPayload gives untimed T-002 null (never spec.saved)', pt2.since);

  // 2. all-projects.js planEnd
  const endUntimed = AP.planEnd([{ state: 'merged', since: null }]);
  ok(endUntimed.over === true && endUntimed.at === null, 'planEnd returns at: null when no task has a merge time (never 0)', endUntimed);
  const endTimed = AP.planEnd([{ state: 'merged', since: ghAt }, { state: 'merged', since: null }]);
  ok(endTimed.over === true && endTimed.at === Date.parse(ghAt), 'planEnd returns max valid merge time', endTimed);

  // 3. all/model.js lineOf — no-time text reads well
  const fakePlan = { domain: D, project: p, team: null, planner: { name: 'Claude Code', here: true, harness: 'claude-code' } };
  const lMergedNone = ALL_MODEL.lineOf({ id: 'T-002', title: 'Second', state: 'merged', since: null, merge: null }, fakePlan, { now: NOW, rows: [], busy: new Set() });
  const lMergedYouNone = ALL_MODEL.lineOf({ id: 'T-002', title: 'Second', state: 'merged', since: null, merge: 'you' }, fakePlan, { now: NOW, rows: [], busy: new Set() });
  const lMergedTimed = ALL_MODEL.lineOf({ id: 'T-001', title: 'First', state: 'merged', since: T1, merge: null }, fakePlan, { now: NOW, rows: [], busy: new Set() });
  const lDoneNone = ALL_MODEL.lineOf({ id: 'T-003', title: 'Third', state: 'done', since: null, merge: null }, fakePlan, { now: NOW, rows: [], busy: new Set() });
  ok(lMergedNone.say === '' && lMergedNone.mark.word === 'Merged', 'all-projects merged with no time: the sign says "Merged", and nothing says it again', lMergedNone.say);
  ok(lMergedYouNone.say === 'By you.', 'all-projects merged-by-you with no time reads "By you."', lMergedYouNone.say);
  ok(/ago\.$|^Just now\.$/.test(lMergedTimed.say) && !/Merged/.test(lMergedTimed.say), 'all-projects merged with time shows its age, once "Merged"', lMergedTimed.say);
  ok(lDoneNone.say === 'Finished.', 'all-projects done with no time reads "Finished."', lDoneNone.say);

  // 4. panel.js mergedWhen & tasks.js pullWords
  ok(PANEL.mergedWhen({ id: 'T-001', state: 'merged', since: T1, github: { state: 'merged', mergedAt: T_GH } }, null, NOW).at === T_GH, 'panel mergedWhen prefers GitHub mergedAt');
  ok(PANEL.mergedWhen({ id: 'T-001', state: 'merged', since: T1, source: 'spec' }, null, NOW).at === T1, 'panel mergedWhen uses t.since for merged tasks without since map');
  ok(PANEL.mergedWhen({ id: 'T-002', state: 'merged', since: null, source: 'spec' }, null, NOW).at === null, 'panel mergedWhen returns null when unknown');
  ok(PANEL.mergedWhen({ id: 'T-003', state: 'merged', since: T_FUTURE, github: { state: 'merged', mergedAt: 'bogus' } }, null, NOW).at === null, 'panel mergedWhen drops malformed and future times');
  ok(TASKS_UI.pullWords({ state: 'merged', github: { state: 'merged', mergedAt: T_FUTURE } }, NOW) === 'Merged on GitHub', 'pullWords drops future mergedAt cleanly');
  ok(TASKS_UI.pullWords({ state: 'merged', github: { state: 'merged', mergedAt: 'bogus' } }, NOW) === 'Merged on GitHub', 'pullWords drops malformed mergedAt cleanly');

  // 5. MCP get_project_context + phone copy agree
  const ctx = await MCP.getProjectContextHandler({ domain: D, project: p, scope: 'claude-code' }, STORAGE);
  ok(ctx.ok && ctx.orchestration && Array.isArray(ctx.orchestration.agents), 'MCP get_project_context returns orchestration.agents');
  const codexTasks = (ctx.orchestration.agents.find((a) => a.agent === A) || {}).tasks || [];
  const mt1 = codexTasks.find((t) => t.id === 'T-001');
  const mt2 = codexTasks.find((t) => t.id === 'T-002');
  ok(mt1 && mt1.merged_at === ghAt, 'MCP agent task carries GitHub merged_at', mt1);
  ok(mt2 && !('merged_at' in mt2), 'MCP untimed merged task omits merged_at', mt2);

  const phoneCtx = await MCP.getProjectContextHandler({ domain: D, project: p, scope: 'claude-code' }, STORAGE, { phone: { brains: new Set([D]) } });
  const pTasks = ((phoneCtx.orchestration && phoneCtx.orchestration.agents || []).find((a) => a.agent === A) || {}).tasks || [];
  const pmt1 = pTasks.find((t) => t.id === 'T-001');
  ok(pmt1 && pmt1.merged_at === ghAt, 'phone copy preserves merged_at', pmt1);
}

section('§6 size cap: 64 KiB measured without merged:, whole file <= 64 KiB + 4096, newest times kept');
{
  const pBig = 'big-plan';
  await WS.createProject(D, pBig, {});
  for (const sc of ['claude-code', 'codex']) {
    await WS.saveWorkingState(D, { project: pBig, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  }
  await WS.setOrchestration(D, pBig, { on: true, orchestrator: O, excluded: [], expect: 0 });

  const taskLines = Array.from({ length: 200 }, (_, i) => {
    const n = i + 1;
    const id = `T-${String(n).padStart(3, '0')}`;
    return `- [x] ${id} Merged task number ${n} | status: merged | by: ${A} | pr: #${n}`;
  });
  const baseTime = Date.now() - 300 * 60_000;
  const timeOf = (n) => new Date(baseTime + n * 60_000).toISOString();
  const ghFacts = new Map();
  const knownPrs = new Set();
  for (let n = 1; n <= 200; n++) {
    ghFacts.set(n, { state: 'merged', mergedAt: timeOf(n) });
    knownPrs.add(n);
  }
  await PS.keepPulls(`${D}/${pBig}`, 'owner/repo', ghFacts, knownPrs, Date.now());

  const SENTINEL = 'END-OF-SPEC-BODY-LINE';
  const rawCore = `${specBody(taskLines)}\n## Notes\n`;
  // ~62 KiB (~63,500 B) without merged:, so adding all 200 merge times (~6,400 B) would exceed 64 KiB + 4096.
  const padLen = Math.max(0, 63500 - Buffer.byteLength(rawCore, 'utf8') - SENTINEL.length - 1);
  const bigBody = `${rawCore}${'n'.repeat(padLen)}\n${SENTINEL}\n`;

  const savedBig = await WS.saveSpec(D, pBig, { scope: 'claude-code', baseVersion: 0, text: bigBody });
  ok(savedBig.ok === true, 'a ~62 KB plan with 200 merged tasks is saved ok', savedBig);

  // Clear pull-requests-seen.json so read-back comes strictly from SPEC.md.
  writeFileSync(KEPT, JSON.stringify({ v: 1, projects: {} }, null, 2));

  const bigSpecPath = path.join(DOMAINS, D, 'state', pBig, 'claude-code', M, 'SPEC.md');
  const rawOnDisk = readFileSync(bigSpecPath, 'utf8');
  const diskBytes = Buffer.byteLength(rawOnDisk, 'utf8');
  ok(diskBytes <= SPEC.SPEC_MAX_BYTES + 4096, `written file stays <= 64 KiB + 4096 (got ${diskBytes})`);

  const parsedBig = SPEC.parseSpec(rawOnDisk, { requireFront: true });
  ok(parsedBig.ok && parsedBig.tasks.length === 200, 'all 200 tasks parse back cleanly');
  ok(parsedBig.front.merged.size > 0 && parsedBig.front.merged.size < 200,
    `oldest merge times omitted to fit reader cap (kept ${parsedBig.front.merged.size} of 200)`);
  ok(parsedBig.front.merged.get('T-200') === timeOf(200), 'newest task T-200 keeps its merge time');
  ok(!parsedBig.front.merged.has('T-001'), 'oldest task T-001 was left out first');

  const keptNums = [...parsedBig.front.merged.keys()].map((id) => Number(id.slice(2)));
  const minKept = Math.min(...keptNums);
  let newestOrderOk = true;
  for (let n = 1; n <= 200; n++) {
    const id = `T-${String(n).padStart(3, '0')}`;
    if (n >= minKept && parsedBig.front.merged.get(id) !== timeOf(n)) newestOrderOk = false;
    if (n < minKept && parsedBig.front.merged.has(id)) newestOrderOk = false;
  }
  ok(newestOrderOk, `exactly the newest ${keptNums.length} times (T-${String(minKept).padStart(3, '0')}..T-200) are kept`);

  const tbBig = await WS.readTaskBoard(D, pBig);
  ok(tbBig.board && tbBig.board.tasks.length === 200, 'readTaskBoard reads all 200 tasks');
  ok(tbBig.board.tasks[199].id === 'T-200' && tbBig.board.tasks[199].since === Date.parse(timeOf(200)),
    'last task T-200 is intact with its merge time when read back');
  ok(tbBig.board.tasks[0].id === 'T-001' && tbBig.board.tasks[0].since === null,
    'omitted oldest task T-001 reads back with since: null');
  ok(tbBig.spec && tbBig.spec.text.includes(SENTINEL), 'last line of body is intact in readTaskBoard spec text');

  const planView = await OV.planPayload(D, pBig);
  ok(planView.ok && planView.present && !planView.cut, 'planPayload reads back without cut flag');
  ok(planView.text.includes('T-200') && planView.text.includes(SENTINEL),
    'last task and last line of body are intact in planPayload');

  // The orchestrator sends back the WHOLE file it was given (front matter and `merged:` line too), again and again: never
  // refused, never larger, the body the same, and a time that was left out is not made up anew.
  let again = savedBig;
  let sizes = [];
  let text = rawOnDisk;
  for (let i = 0; i < 3 && again.ok; i++) {
    again = await WS.saveSpec(D, pBig, { scope: 'claude-code', baseVersion: again.version, text });
    text = readFileSync(bigSpecPath, 'utf8');
    sizes.push(Buffer.byteLength(text, 'utf8'));
  }
  ok(again.ok === true && sizes.length === 3 && sizes.every((n) => n <= SPEC.SPEC_MAX_BYTES + 4096 && n === diskBytes), 'sent back whole three times: taken, and it does not grow', { again, sizes });
  ok(SPEC.splitFrontMatter(text).body === SPEC.splitFrontMatter(rawOnDisk).body, 'the body is the same, byte for byte');
  ok(!SPEC.parseSpec(text, { requireFront: true }).front.merged.has('T-001'), 'a time that was left out is not stamped as today');

  // Exactly 64 KiB, what v4.25.0 took: taken with its merge times; one byte more is refused, as v4.25.0 did.
  const emptyOf = (v) => Buffer.byteLength(text, 'utf8') - Buffer.byteLength(text.split('\n').find((l) => l.startsWith('merged: ')) + '\n', 'utf8') + (String(v).length - String(again.version).length);
  const room = SPEC.SPEC_MAX_BYTES - emptyOf(again.version + 1);
  const exact = SPEC.splitFrontMatter(text).body.replace(SENTINEL, `${'e'.repeat(room)}${SENTINEL}`);
  const over = await WS.saveSpec(D, pBig, { scope: 'claude-code', baseVersion: again.version, text: exact.replace(SENTINEL, `e${SENTINEL}`) });
  ok(over.ok === false && over.reason === 'spec-too-large', '64 KiB and one byte is refused', over);
  const full = await WS.saveSpec(D, pBig, { scope: 'claude-code', baseVersion: again.version, text: exact });
  const fullText = readFileSync(bigSpecPath, 'utf8');
  ok(full.ok === true && Buffer.byteLength(fullText, 'utf8') <= SPEC.SPEC_MAX_BYTES + 4096 && fullText.endsWith(`${SENTINEL}\n`), 'exactly 64 KiB is taken, whole', full);
  ok(SPEC.parseSpec(fullText, { requireFront: true }).front.merged.get('T-200') === timeOf(200), '...with its newest merge times');

  // A small plan with 200 merged tasks keeps every merge time.
  const smallMergedMap = new Map(Array.from({ length: 200 }, (_, i) => [`T-${String(i + 1).padStart(3, '0')}`, timeOf(i + 1)]));
  const smallSerial = SPEC.serialiseSpec({
    project: 'small', version: 1, orchestrator: O, agents: [O, A], saved: timeOf(200), merged: smallMergedMap,
  }, specBody(taskLines));
  const smallParsed = SPEC.parseSpec(smallSerial, { requireFront: true });
  ok(smallParsed.ok && smallParsed.front.merged.size === 200, 'small plan with 200 merged tasks keeps all 200 times');

  // A plan over 64 KiB without the merged: line is still refused, and the message shows that figure.
  const overBody = `${rawCore}${'x'.repeat(SPEC.SPEC_MAX_BYTES - Buffer.byteLength(rawCore, 'utf8') + 500)}\n`;
  const overRes = await WS.saveSpec(D, pBig, { scope: 'claude-code', baseVersion: full.version, text: overBody });
  ok(overRes.ok === false && overRes.reason === 'spec-too-large', 'plan over 64 KiB without merged: is still refused', overRes);
  ok(/\b65 KiB\b|\b66 KiB\b/.test(overRes.message || ''), 'refusal message shows the size without merged:', overRes.message);
}

done('task merge time');
process.exit(0);
