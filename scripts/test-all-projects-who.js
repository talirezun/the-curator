#!/usr/bin/env node
/**
 * test-all-projects-who.js — v4.26.0: ALL PROJECTS (Pro), enriched with who works where on each task.
 *
 * Offline, pure + server function; isolated temp folders, fake HOME, no network.
 * Covers:
 *   §1 words equal Home's whoModel for the same payload (started, works, last-heard, no-news, finished, failed, stopped)
 *   §2 real sign of life (ring only for in-use-now or worker state 'works'), signKey stability, no duplicate words on a line
 *   §3 has room: cloud plan >= 15% fresh (battery), computer room 'free' fresh (dial); nothing for <15, old, busy, full, unknown, missing
 *   §4 scale & shapes: no plan, one plan, ten plans, 40 tasks (6 shown, needs never left out), all finished, blocked, silent worker, team project with other people
 *   §5 old finished plan without merge times (no "last merge", no invented time) vs with merge times; fold closed by default and inert
 *   §6 long names, hostile strings escaped, no "Type “continue”" beside a Continue button, no inline style=""
 *   §7 server reply carries `who` from the same presenceKept() read, absent fields stay absent, null without presence
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import * as WW from './test-helpers/work-world.mjs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'all-projects-who-'));
const DOM = path.join(TMP, 'domains');
const UD = path.join(TMP, 'ud');
const HOME = path.join(TMP, 'home');
for (const d of [DOM, UD, HOME]) mkdirSync(d);
Object.assign(process.env, { HOME, CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_SETUP_HOME: HOME, CURATOR_NO_OPEN: '1' });
writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
{
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + ' + JSON.stringify(encodeURIComponent(STUB)) + ', shortCircuit: true }; return n(s,c); }'), import.meta.url);
}

let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) { pass++; return; } fail++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); };

try {
  const { whoModel } = await import('../src/public/next/views/home/pictures/who-model.js');
  const F = await import('../src/public/next/views/projects/all/facts.js');
  const M = await import('../src/public/next/views/projects/all/model.js');
  const P = await import('../src/public/next/views/projects/all/page.js');
  const A = await import('../src/brain/all-projects.js');
  const C = await import('../src/routes/computers.js');
  const WS = await import('../src/brain/working-state.js');

  const now = Date.parse('2026-12-29T15:00:00.000Z');
  const MIN = 60 * 1000;
  const HR = 60 * MIN;
  const DAY = 24 * HR;
  const iso = (ms) => new Date(ms).toISOString();

  const baseAgents = [
    { agent: 'claude-code/studio-aa11bb', name: 'Claude Code · Studio Mac', harness: 'claude-code', computer: 'Studio Mac', here: true, lastSaved: iso(now - 30 * MIN) },
    { agent: 'antigravity/cloud-aa11bb-web', name: 'Antigravity · Claude & ChatGPT', harness: 'antigravity', computer: 'Claude & ChatGPT', here: false, lastSaved: iso(now - 40 * MIN) },
    { agent: 'codex/travel-cc22dd', name: 'Codex · Travel MacBook', harness: 'codex', computer: 'Travel MacBook', here: false, lastSaved: iso(now - 50 * MIN) },
  ];

  const makePlan = (project, tasks, extra = {}) => ({
    domain: 'projects',
    project,
    team: extra.team || null,
    planner: { name: 'Claude Code · Studio Mac', here: true, harness: 'claude-code' },
    version: 1,
    saved: iso(now - 35 * MIN),
    agents: extra.agents || baseAgents,
    tasks,
    ask: false,
  });

  const makeTask = (id, state, extra = {}) => ({
    id,
    title: extra.title || ('Task ' + id),
    state,
    needsYou: extra.needsYou || null,
    by: extra.by !== undefined ? extra.by : 'Codex · Travel MacBook',
    byAgent: extra.byAgent !== undefined ? extra.byAgent : 'codex/travel-cc22dd',
    review: extra.review !== undefined ? extra.review : 'Claude Code · Studio Mac',
    reviewAgent: extra.reviewAgent !== undefined ? extra.reviewAgent : 'claude-code/studio-aa11bb',
    merge: extra.merge || 'planner',
    pr: extra.pr || null,
    after: extra.after || [],
    note: extra.note || '',
    since: extra.since !== undefined ? extra.since : null,
    source: extra.source || 'spec',
    done: extra.done === true,
    reviewed: extra.reviewed || null,
    github: extra.github || null,
    ...extra,
  });

  // ── §1 words equal Home's whoModel across worker states ─────────────────
  console.log('§1 words equal Home whoModel across worker states');
  const states = [
    { id: 'w-started', task: 'T-001', state: 'started', started: iso(now - 35 * MIN), heard: iso(now - 35 * MIN) },
    { id: 'w-works', task: 'T-002', state: 'works', started: iso(now - 35 * MIN), heard: iso(now - 4 * MIN) },
    { id: 'w-last', task: 'T-003', state: 'last-heard', started: iso(now - 50 * MIN), heard: iso(now - 12 * MIN) },
    { id: 'w-nonews', task: 'T-004', state: 'no-news', started: iso(now - 4 * HR), heard: iso(now - 3 * HR), at: iso(now - 3 * HR) },
    { id: 'w-fin', task: 'T-005', state: 'finished', started: iso(now - 40 * MIN), ended: { at: iso(now - 9 * MIN), how: 'done' } },
    { id: 'w-fail', task: 'T-006', state: 'failed', started: iso(now - 40 * MIN), ended: { at: iso(now - 7 * MIN), how: 'failed' } },
    { id: 'w-stop', task: 'T-007', state: 'stopped', started: iso(now - 40 * MIN), ended: { at: iso(now - 6 * MIN), how: 'stopped' } },
  ];
  const workerItems = states.map((s) => ({
    ...s,
    domain: 'projects',
    project: 'exhibit',
    harness: 'claude-code',
    harnessLabel: 'Claude Code',
    where: 'cloud',
    place: 'cloud',
    placeUnknown: false,
    at: s.at || s.heard || (s.ended && s.ended.at) || s.started,
  }));
  const whoWorkers = {
    now: iso(now),
    thisComputer: { key: 'here', name: 'Studio Mac', live: true },
    here: [],
    hereIdle: [],
    others: [],
    workers: { items: workerItems },
  };
  for (const w of workerItems) {
    const homeWord = whoModel({ ok: true, ...whoWorkers, workers: { items: [w] } }, { now }).crew.cloud.workers[0].word;
    const got = F.workerForTask(whoWorkers, 'projects', 'exhibit', w.task, { now });
    ok(got && got.word === homeWord, `worker ${w.state} word equals Home's (${homeWord})`, { got: got && got.word, homeWord });
  }
  const planStates = makePlan('exhibit', states.map((s) => makeTask(s.task, 'in-progress')));
  const mStates = M.pageModel({ now: iso(now), plans: [planStates], rows: [], working: [], presence: null, who: whoWorkers, missing: [] });
  const byId = Object.fromEntries(mStates.plans[0].all.map((l) => [l.id, l]));
  ok(byId['T-001'].stops[1].since === 'started 35 min ago' && !/works 35/.test(byId['T-001'].stops[1].since), 'started says "started 35 min ago", never "works 35 min"', byId['T-001'].stops[1]);
  ok(byId['T-002'].stops[1].since === 'started 35 min ago' && byId['T-002'].say === 'Last sign 4 min ago.', 'works with later sign shows "Last sign 4 min ago."', [byId['T-002'].stops[1], byId['T-002'].say]);
  ok(byId['T-004'].stops[1].quiet === true && byId['T-004'].quiet === true && /^no news for /.test(byId['T-004'].stops[1].since), 'silent worker marked quiet with Home no-news words', byId['T-004'].stops[1]);
  ok(/^back 9 min ago, to check/.test(byId['T-005'].stops[1].since) && /^failed /.test(byId['T-006'].stops[1].since) && /^stopped /.test(byId['T-007'].stops[1].since), 'finished/failed/stopped words match Home', [byId['T-005'].stops[1].since, byId['T-006'].stops[1].since, byId['T-007'].stops[1].since]);

  // ── §2 ring only for a real sign; signKey; no duplicate words ───────────
  console.log('§2 real sign ring, signKey, no duplicate words');
  ok(byId['T-002'].live === true && byId['T-002'].signKey.startsWith('w:w-works:'), 'ring stands on worker state works', [byId['T-002'].live, byId['T-002'].signKey]);
  ok(!byId['T-001'].live && !byId['T-003'].live && !byId['T-004'].live && !byId['T-005'].live && !byId['T-006'].live && !byId['T-007'].live,
    'no ring for started, last-heard, no-news, finished, failed, stopped',
    states.map((s) => [s.state, byId[s.task].live]));

  // Open worker preferred over finished worker; place unknown says nothing; todo with open worker stays at Planned
  const whoPref = {
    now: iso(now),
    thisComputer: { key: 'here', name: 'Studio Mac', live: true },
    here: [{ id: 'claude-code', label: 'Claude Code', state: 'in-use-now', inUseNow: true, lastUsedAt: iso(now - 2 * MIN), lastSavedAt: iso(now - 5 * MIN), agent: 'claude-code/studio-aa11bb', project: { domain: 'projects', project: 'exhibit' } }],
    hereIdle: [],
    others: [{ key: 'pc:travel', name: 'Travel MacBook', backupAt: iso(now - 12 * MIN), backupKind: 'backup', open: [], saves: [{ harnessId: 'codex', label: 'Codex', at: iso(now - 45 * MIN), domain: 'projects', project: 'exhibit', agent: 'codex/travel-cc22dd' }] }],
    lane: { on: false, backupConnected: true },
    workers: {
      items: [
        { id: 'w-old-fin', domain: 'projects', project: 'exhibit', task: 'T-010', harness: 'codex', harnessLabel: 'Codex', where: 'cloud', place: 'cloud', state: 'finished', started: iso(now - 30 * MIN), ended: { at: iso(now - 1 * MIN), how: 'done' } },
        { id: 'w-open-unk', domain: 'projects', project: 'exhibit', task: 'T-010', harness: 'antigravity', harnessLabel: 'Antigravity', where: null, place: null, placeUnknown: true, state: 'started', started: iso(now - 15 * MIN) },
        { id: 'w-todo', domain: 'projects', project: 'exhibit', task: 'T-011', harness: 'antigravity', harnessLabel: 'Antigravity', where: 'cloud', place: 'cloud', state: 'started', started: iso(now - 8 * MIN) },
      ],
    },
  };
  const planPref = makePlan('exhibit', [
    makeTask('T-010', 'in-progress'),
    makeTask('T-011', 'todo'),
    makeTask('T-012', 'in-progress', { by: 'Claude Code · Studio Mac', byAgent: 'claude-code/studio-aa11bb' }),
    makeTask('T-013', 'in-progress', { by: 'Codex · Travel MacBook', byAgent: 'codex/travel-cc22dd' }),
    makeTask('T-014', 'in-review', { review: 'Claude Code · Studio Mac', reviewAgent: 'claude-code/studio-aa11bb', pr: { label: '#41', url: 'https://github.com/o/r/pull/41' } }),
    makeTask('T-015', 'in-review', { review: 'Claude Code · Studio Mac', reviewAgent: 'claude-code/studio-aa11bb' }),
  ]);
  const mPref = M.pageModel({ now: iso(now), plans: [planPref], rows: [], working: [], presence: null, who: whoPref, missing: [] });
  const P2 = Object.fromEntries(mPref.plans[0].all.map((l) => [l.id, l]));
  ok(P2['T-010'].stops[1].name === 'Antigravity' && P2['T-010'].stops[1].place === '', 'open worker beats finished worker; place unknown says nothing', P2['T-010'].stops[1]);
  ok(P2['T-011'].pos === 0 && P2['T-011'].tok === 'todo' && P2['T-011'].stops[1].since === 'started 8 min ago', 'todo with open worker shows worker at Built stop, sign stays at Planned', [P2['T-011'].pos, P2['T-011'].stops[1]]);
  ok(P2['T-012'].live === true && P2['T-012'].stops[1].since === 'in use now' && !/in use now/.test(P2['T-012'].say), 'in-use-now agent has ring, stop says "in use now", sentence does not repeat it', [P2['T-012'].stops[1], P2['T-012'].say]);
  const homeOtherAsOf = whoModel({ ok: true, ...whoPref }, { now }).others[0].asOf;
  ok(P2['T-013'].say === homeOtherAsOf.charAt(0).toUpperCase() + homeOtherAsOf.slice(1) + '.', 'other computer without worker uses Home others[].asOf capitalised with full stop', [P2['T-013'].say, homeOtherAsOf]);
  ok(P2['T-014'].live === true && P2['T-014'].say === '#41 is being checked.' && P2['T-015'].say === 'It is being checked.', 'in-review active says "#41 is being checked." / "It is being checked."', [P2['T-014'].say, P2['T-015'].say]);

  // ── §3 has room (cloud battery + computer dial) ─────────────────────────
  console.log('§3 has room: fresh >=15% battery and fresh free dial only');
  const whoRoom = {
    now: iso(now),
    thisComputer: { key: 'here', name: 'Studio Mac', live: true },
    here: [],
    hereIdle: [],
    others: [
      { key: 'pc:travel', name: 'Travel MacBook', open: [], saves: [] },
      { key: 'pc:busy', name: 'Busy Mini', open: [], saves: [] },
    ],
    plans: [
      { harness: 'antigravity', readAt: iso(now - 5 * MIN), five_hour: { left: 42 }, week: { left: 80 } },
      { harness: 'claude-code', readAt: iso(now - 5 * MIN), five_hour: { left: 10 }, week: { left: 70 } },
      { harness: 'codex', readAt: iso(now - 2 * HR), five_hour: { left: 90 }, week: { left: 90 } },
    ],
    room: {
      here: { state: 'fresh', word: 'Room for more', at: iso(now - 2 * MIN), load: 1.2, cores: 10, memFreeGB: 14 },
      others: [
        { key: 'pc:travel', name: 'Travel MacBook', state: 'fresh', word: 'Room for more', at: iso(now - 3 * MIN), load: 0.8, cores: 8, memFreeGB: 10 },
        { key: 'pc:busy', name: 'Busy Mini', state: 'fresh', word: 'Busy', at: iso(now - 2 * MIN), load: 7.5, cores: 8, memFreeGB: 2 },
      ],
    },
  };
  const roomCloudOk = F.roomForBuilder(whoRoom, { name: 'Antigravity', place: 'Claude & ChatGPT', cloud: true }, { harness: 'antigravity', here: false }, { now });
  const roomCloudLow = F.roomForBuilder(whoRoom, { name: 'Claude Code', place: 'Claude & ChatGPT', cloud: true }, { harness: 'claude-code', here: false }, { now });
  const roomCloudOld = F.roomForBuilder(whoRoom, { name: 'Codex', place: 'Claude & ChatGPT', cloud: true }, { harness: 'codex', here: false }, { now });
  const roomCloudMissing = F.roomForBuilder(whoRoom, { name: 'OpenCode', place: 'Claude & ChatGPT', cloud: true }, { harness: 'opencode', here: false }, { now });
  const roomHereOk = F.roomForBuilder(whoRoom, { name: 'Claude Code', place: 'Studio Mac' }, { harness: 'claude-code', here: true, computer: 'Studio Mac' }, { now });
  const roomOtherOk = F.roomForBuilder(whoRoom, { name: 'Codex', place: 'Travel MacBook' }, { harness: 'codex', here: false, computer: 'Travel MacBook' }, { now });
  const roomOtherBusy = F.roomForBuilder(whoRoom, { name: 'Codex', place: 'Busy Mini' }, { harness: 'codex', here: false, computer: 'Busy Mini' }, { now });
  const whoRoomOld = { ...whoRoom, room: { here: { state: 'fresh', word: 'Room for more', at: iso(now - 20 * MIN) }, others: [] } };
  const roomHereOld = F.roomForBuilder(whoRoomOld, { name: 'Claude Code', place: 'Studio Mac' }, { harness: 'claude-code', here: true, computer: 'Studio Mac' }, { now });
  ok(roomCloudOk && roomCloudOk.kind === 'battery' && /class="hc-bat"/.test(roomCloudOk.html) && /42 %/.test(roomCloudOk.html), 'cloud fresh >=15% returns battery of smallest fresh figure', roomCloudOk);
  ok(roomCloudLow === null && roomCloudOld === null && roomCloudMissing === null, 'cloud <15%, old (>1h), or missing returns null', [roomCloudLow, roomCloudOld, roomCloudMissing]);
  ok(roomHereOk && roomHereOk.kind === 'dial' && /hc-dial is-free/.test(roomHereOk.html) && /hc-needle/.test(roomHereOk.html) && /hc-arc/.test(roomHereOk.html), 'this computer free returns hc-dial markup', roomHereOk);
  ok(roomOtherOk && roomOtherOk.kind === 'dial' && roomOtherBusy === null && roomHereOld === null, 'other computer free returns dial; busy or old (>10m) returns null', [roomOtherOk && roomOtherOk.kind, roomOtherBusy, roomHereOld]);

  // ── §4 scale & shapes ───────────────────────────────────────────────────
  console.log('§4 scale and shapes: 0, 1, 10 plans; 40 tasks; all finished; blocked; team');
  const mNone = M.pageModel({ now: iso(now), plans: [], rows: [], working: [], presence: null, who: null, missing: [] });
  ok(mNone.plans.length === 0 && mNone.sentence === 'No task is open.', 'no plan');

  const tenPlans = Array.from({ length: 10 }, (_, i) => makePlan('proj-' + i, [makeTask('T-001', i < 5 ? 'in-progress' : 'merged', { since: i >= 5 ? iso(now - (i + 1) * DAY) : null })]));
  const mTen = M.pageModel({ now: iso(now), plans: tenPlans, rows: [], working: [], presence: null, who: null, missing: [] });
  ok(mTen.plans.length === 10 && mTen.plans.slice(0, 5).every((p) => !p.over) && mTen.plans.slice(5).every((p) => p.over), 'ten plans: running plans first, finished after');

  const fortyTasks = Array.from({ length: 40 }, (_, i) => makeTask('T-' + String(i + 1).padStart(3, '0'), i === 38 ? 'blocked' : 'todo', i === 38 ? { needsYou: 'blocked', note: 'Need approval?' } : {}));
  const mForty = M.pageModel({ now: iso(now), plans: [makePlan('big', fortyTasks)], rows: [], working: [], presence: null, who: null, missing: [] });
  ok(mForty.plans[0].lines.length === 6 && mForty.plans[0].left === 34 && mForty.plans[0].lines.some((l) => l.id === 'T-039' && l.tok === 'need'),
    '40 tasks: 6 shown, 34 left, needs-you task T-039 never left out', mForty.plans[0].lines.map((l) => l.id));

  const mAllDone = M.pageModel({ now: iso(now), plans: [makePlan('done-1', [makeTask('T-001', 'merged', { since: iso(now - 3 * DAY) })])], rows: [], working: [], presence: null, who: null, missing: [] });
  ok(mAllDone.plans[0].over === true && mAllDone.sentence === 'No task is open.' && mAllDone.plans[0].sub.includes('last merge 3 days ago'), 'all finished plan carries last merge', mAllDone.plans[0].sub);

  const teamPlan = makePlan('team-app', [
    makeTask('T-001', 'in-progress', { by: 'Ben · Codex', byAgent: 'u200:codex@1a', person: { name: 'Ben', here: false } }),
    makeTask('T-002', 'blocked', { waitsFor: 'Ben', needsYou: null }),
  ], {
    team: { you: 'Ana', planner: { name: 'Ana', agent: 'Claude Code', here: true } },
    agents: [{ agent: 'u200:codex@1a', name: 'Ben · Codex', harness: 'codex', computer: 'Ben’s Mac', here: false, lastSaved: iso(now - 3 * HR) }],
  });
  const whoTeam = {
    now: iso(now),
    thisComputer: { key: 'here', name: 'Studio Mac', live: true },
    here: [],
    hereIdle: [],
    others: [],
    people: [{ person: 200, name: 'Ben', asOf: iso(now - 10 * MIN), confirmation: 'ok', saves: [{ harnessId: 'codex', label: 'Codex', at: iso(now - 3 * HR), domain: 'projects', project: 'team-app', agent: 'u200:codex@1a' }] }],
  };
  const mTeam = M.pageModel({ now: iso(now), plans: [teamPlan], rows: [], working: [], presence: null, who: whoTeam, missing: [] });
  ok(mTeam.plans[0].team === true && mTeam.plans[0].all[0].stops[1].quiet === true && mTeam.plans[0].all[1].say === 'Waits for Ben.', 'team project with colleague quiet state and blocked waitsFor', mTeam.plans[0].all);

  // ── §5 old finished plan without merge times + fold closed & inert ──────
  console.log('§5 old plan without merge times + finished-plan fold');
  const oldDone = makePlan('old-done', Array.from({ length: 11 }, (_, i) => makeTask('T-' + String(i + 1).padStart(3, '0'), 'merged', { since: null })));
  const mOldDone = M.pageModel({ now: iso(now), plans: [oldDone], rows: [], working: [], presence: null, who: null, missing: [] });
  ok(mOldDone.plans[0].over === true && mOldDone.plans[0].lastMerge === null && !/last merge/.test(mOldDone.plans[0].sub) && mOldDone.plans[0].lines.length === 11 && mOldDone.plans[0].left === 0,
    'old finished plan without merge times: no "last merge", all 11 tasks shown when opened', [mOldDone.plans[0].sub, mOldDone.plans[0].lines.length, mOldDone.plans[0].left]);
  ok(mOldDone.plans[0].all[0].say === '' && mOldDone.plans[0].all[0].mark.word === 'Merged',
    'merged task without merge time keeps Merged mark and empty line (no repeated "Merged.")', [mOldDone.plans[0].all[0].mark, mOldDone.plans[0].all[0].say]);

  // Merged task wording across merge:you / time combinations
  const mergedCases = makePlan('merged-words', [
    makeTask('T-001', 'merged', { since: null, merge: 'planner' }),
    makeTask('T-002', 'merged', { since: null, merge: 'you' }),
    makeTask('T-003', 'merged', { since: iso(now - 2 * HR), merge: 'planner' }),
    makeTask('T-004', 'merged', { since: iso(now - 2 * HR), merge: 'you' }),
  ]);
  const mMerged = M.pageModel({ now: iso(now), plans: [mergedCases], rows: [], working: [], presence: null, who: null, missing: [] });
  const MW = Object.fromEntries(mMerged.plans[0].all.map((l) => [l.id, l]));
  ok(MW['T-001'].say === '' && MW['T-002'].say === 'By you.' && MW['T-003'].say === '2 hr ago.' && MW['T-004'].say === 'By you, 2 hr ago.',
    'merged task says "", "By you.", "2 hr ago.", or "By you, 2 hr ago." without repeating "Merged"',
    [MW['T-001'].say, MW['T-002'].say, MW['T-003'].say, MW['T-004'].say]);
  const bareMergedHtml = P.lineHtml(MW['T-001'], mMerged.plans[0], false);
  const nowSlice = (bareMergedHtml.match(/<div class="ap-now">([\s\S]*?)<\/div>/) || [])[1] || '';
  ok(nowSlice.includes('Merged') && !/<p[\s>]/.test(nowSlice),
    'merged task with empty line emits no <p> gap and still speaks as Merged', nowSlice);

  const htmlClosed = P.allProjectsHtml(mOldDone, {});
  const htmlOpen = P.allProjectsHtml(mOldDone, { open: new Set(['projects/old-done']) });
  ok(/aria-expanded="false"/.test(htmlClosed) && /aria-controls="ap-projects-old-done-fold"/.test(htmlClosed) && /class="ap-fold" id="ap-projects-old-done-fold" inert>/.test(htmlClosed),
    'finished plan fold is closed by default and inert (out of tab order / hidden from screen readers)');
  ok(/aria-expanded="true"/.test(htmlOpen) && /class="ap-fold is-open" id="ap-projects-old-done-fold">/.test(htmlOpen),
    'finished plan fold opens when its key is in o.open');
  ok((htmlOpen.match(/class="ap-task /g) || []).length === 11 && /id="ap-projects-old-done-all"[^>]*data-ap-act="project"|data-ap-act="project"[^>]*id="ap-projects-old-done-all"/.test(htmlOpen)
    && htmlOpen.includes('Open the project') && !htmlOpen.includes('>All 11 tasks<'),
    'opened finished plan renders all 11 tasks with "Open the project" link under them');

  // ── §6 long names, hostile strings, no "Type continue", no inline style ─
  console.log('§6 long names, hostile escaping, no Type continue, no inline style');
  const hostile = '<img src=x onerror=alert(1)>"\'&';
  const longName = 'very-long-project-name-'.repeat(6);
  const mHostile = M.pageModel({
    now: iso(now),
    plans: [makePlan(longName + hostile, [
      makeTask('T-001', 'todo', { title: hostile, by: 'Antigravity · ' + hostile, byAgent: null }),
      makeTask('T-002', 'in-review', { review: 'Claude Code · Studio Mac', pr: { label: '#9' }, reviewed: { result: 'changes-requested', outdated: false } }),
      makeTask('T-003', 'in-review', { review: 'Claude Code · Studio Mac', pr: { label: '#10' } }),
    ])],
    rows: [],
    working: [],
    presence: null,
    who: whoRoom,
    missing: [],
  });
  const htmlHostile = P.allProjectsHtml(mHostile, {});
  ok(!/<img[\s/]/.test(htmlHostile), 'hostile strings escaped');
  ok(!/style=/.test(htmlHostile), 'no inline style="" in generated HTML');
  ok(!/Type “continue”/.test(htmlHostile), 'no "Type “continue”" beside any Continue button');
  ok(mHostile.plans[0].all[0].copy && mHostile.plans[0].all[0].say === 'Antigravity can take it now.', 'todo Continue line says "X can take it now."');
  ok(mHostile.plans[0].all[1].copy && mHostile.plans[0].all[1].say === 'Changes are asked for.', 'changes asked Continue line says "Changes are asked for."');
  ok(mHostile.plans[0].all[2].copy && mHostile.plans[0].all[2].say === '#10 waits for Claude Code to check it.', 'in-review waiting Continue line says "#10 waits for X to check it."');

  // ── §8 the second reading's cases: no sign or word the data does not prove ─────
  console.log('§8 in use elsewhere, finished builder, ended worker, never saved, team room, one worker label');
  {
    const F = await import('../src/public/next/views/projects/all/facts.js');
    const here = (project) => ({ now: iso(now), thisComputer: { key: 'here', name: 'Studio Mac' }, others: [], hereIdle: [],
      here: [{ id: 'claude-code', label: 'Claude Code', state: 'in-use-now', inUseNow: true, lastUsedAt: iso(now - MIN), project }] });
    const task = { id: 'T-001', title: 'x', state: 'in-progress' };
    const fact = (project, fallbackLive = false) => F.agentFact(here(project), baseAgents[0], { task, domain: 'projects', project: 'exhibit', agentId: baseAgents[0].agent, now, fallbackLive });
    ok(fact({ domain: 'projects', project: 'exhibit' }).sign === true, 'in use on this project: a sign');
    ok(fact(null).sign === false && fact(null).live === false, 'in use on no project: no sign on a task');
    ok(fact({ domain: 'projects', project: 'other' }).sign === false, 'in use on another project: no sign');
    ok(fact({ domain: null, project: 'exhibit' }).sign === true, 'a session that named the project without its brain still counts');

    const w = (extra) => ({ id: 'wx', domain: 'projects', project: 'exhibit', task: 'T-001', harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', started: iso(now - 40 * MIN), heard: iso(now - 20 * MIN), ...extra });
    const who = (items) => ({ now: iso(now), thisComputer: { key: 'here', name: 'Studio Mac' }, here: [], hereIdle: [], others: [], workers: { items } });
    const review = M.pageModel({ now: iso(now), rows: [], working: [], presence: null, missing: [], who: who([w({ state: 'finished', ended: { at: iso(now - 5 * MIN), how: 'finished' } })]),
      plans: [makePlan('exhibit', [makeTask('T-001', 'in-review', { byAgent: baseAgents[0].agent, pr: { label: '#1' } })])] }).plans[0].all[0];
    ok(!review.stops[2].since && !review.stops[2].cloud, 'a finished builder never stands at Checked', review.stops[2]);
    const ended = F.workerForTask(who([w({ state: 'failed', ended: { at: iso(now - 7 * MIN), how: 'failed' } })]), 'projects', 'exhibit', 'T-001', { now });
    ok(ended && ended.laterHeard === '', 'a failed worker has no "Last sign"', ended);

    const there = { ...who([]), others: [{ key: 'pc:travel', name: 'Travel MacBook', open: [], saves: [], backupAt: iso(now - 12 * MIN), sentAt: iso(now - 12 * MIN) }], lane: { on: true, backupConnected: true } };
    ok(F.agentFact(there, baseAgents[2], { task, domain: 'projects', project: 'exhibit', agentId: baseAgents[2].agent, now }).asOf === '', 'an agent never saved there gets no "as of its backup"');

    const room = { ...whoRoom };
    const teamPlan = makePlan('exhibit', [makeTask('T-001', 'todo', { })], { team: { you: 'me', planner: null } });
    teamPlan.tasks[0].person = { name: 'Ben', here: false };
    const theirs = M.pageModel({ now: iso(now), rows: [], working: [], presence: null, missing: [], who: room, plans: [teamPlan] }).plans[0].all[0];
    ok(!theirs.stops[1].room, 'no "has room" on a colleague’s task', theirs.stops[1]);

    const bad = M.pageModel({ now: iso(now), rows: [], working: [], presence: null, missing: [], who: who([w({ state: 'works', harnessLabel: '<img src=x>', where: '<img src=y>', place: '<img src=y>' })]),
      plans: [makePlan('exhibit', [makeTask('T-001', 'in-progress')])] });
    ok(!/<img[\s/]/.test(P.allProjectsHtml(bad, {})), 'a hostile worker label and place are escaped');
  }

  {
    const many = Array.from({ length: 9 }, (_, i) => makeTask('T-10' + i, i === 8 ? 'todo' : 'in-progress'));
    const given = { now: iso(now), thisComputer: { key: 'here', name: 'Studio Mac' }, here: [], hereIdle: [], others: [], workers: { items: [{ id: 'wg', domain: 'projects', project: 'exhibit', task: 'T-108', harness: 'antigravity', harnessLabel: 'Antigravity', where: 'cloud', state: 'started', started: iso(now - MIN) }] } };
    const shown = M.pageModel({ now: iso(now), rows: [], working: [], presence: null, missing: [], who: given, plans: [makePlan('exhibit', many)] }).plans[0].lines.map((l) => l.id);
    ok(shown.length === 6 && shown.includes('T-108'), 'a task just given to a worker is among the six, though the plan still says to do', shown);
  }

  // ── §7 server reply carries `who` from one presenceKept() read ──────────
  console.log('§7 server allProjects carries who from the same presence read');
  const realNow = Date.now();
  const ME = WS.machineId();
  WW.writeDomain(DOM, 'projects', ['demo']);
  WW.writePair(DOM, { domain: 'projects', project: 'demo', scope: 'claude-code', machine: ME, saves: [{ at: realNow - 10 * MIN, headline: 'hi', harness: 'claude-code' }] });

  C.invalidatePresence();
  const planted = {
    ok: true,
    now: iso(realNow),
    thisComputer: { key: 'install:aa11bb', name: 'Planted Mac', live: true },
    here: [{ id: 'claude-code', label: 'Claude Code', state: 'in-use-now', inUseNow: true, lastUsedAt: iso(realNow - 2 * MIN), lastSavedAt: iso(realNow - 5 * MIN) }],
    hereIdle: [],
    others: [],
    lane: { on: false, backupConnected: false },
    workers: { items: workerItems.slice(0, 1), counts: { running: 1 }, emptyLabel: 'No worker reported' },
    plans: whoRoom.plans,
    room: whoRoom.room,
  };
  await C.presenceKept(realNow);   // takes the change marks of the save above, so the planted answer is kept
  C.__setPresenceCacheForTest(planted);
  const reply = await A.allProjects({}, realNow);
  ok(reply.ok === true && reply.who && reply.who.thisComputer.name === 'Planted Mac' && reply.presence.name === 'Planted Mac',
    'reply carries who from the same presenceKept() read', [reply.who && reply.who.thisComputer, reply.presence && reply.presence.name]);
  ok(reply.who.workers && reply.who.workers.items.length === 1 && Array.isArray(reply.who.plans) && reply.who.room && reply.who.room.here.word === 'Room for more',
    'who includes workers, plans, room when present');
  ok(!('people' in reply.who), 'absent fields stay absent in who', Object.keys(reply.who));
  C.invalidatePresence();

  // ── §9 the second lab's cases ──────────────────────────────────────────
  console.log('§9 the second lab\'s cases');
  {
    const wItem = (id, task, state, x = {}) => ({
      id, domain: 'projects', project: 'exhibit', task, harness: 'antigravity', harnessLabel: 'Antigravity',
      where: 'cloud', place: 'cloud', state, started: iso(now - 50 * MIN), heard: iso(now - 20 * MIN), at: iso(now - 5 * MIN), ...x,
    });
    const whoW = (items, x = {}) => ({ now: iso(now), thisComputer: { key: 'here', name: 'Studio Mac', live: true }, here: [], hereIdle: [], others: [], workers: { items }, ...x });
    const run = (tasks, w = null, extra = {}) => M.pageModel({ now: iso(now), plans: [makePlan('exhibit', tasks, extra)], rows: [], working: [], presence: null, who: w, missing: [] });

    // 1. More than six needs are never cut on a running plan
    const eightNeeds = Array.from({ length: 8 }, (_, i) => makeTask('T-00' + (i + 1), 'in-review', { merge: 'you', needsYou: 'merge' }));
    const m1 = run(eightNeeds);
    ok(m1.plans[0].lines.length === 8 && m1.plans[0].left === 0, 'more than six needs are all shown', [m1.plans[0].lines.length, m1.plans[0].left]);

    // 2. Plan with only canceled tasks is not finished
    const m2 = run([makeTask('T-001', 'canceled')]);
    ok(m2.plans[0].over === false, 'plan with only canceled tasks is not finished', m2.plans[0]);

    // 3. In-progress with ended worker -> tok 'wait'; other-app ended worker yields to live plan agent
    const l3a = run([makeTask('T-001', 'in-progress')], whoW([wItem('w3a', 'T-001', 'failed', { ended: { at: iso(now - 5 * MIN), how: 'failed' } })])).plans[0].all[0];
    ok(l3a.pos === 1 && l3a.tok === 'wait' && l3a.live === false, 'in-progress with ended worker returns wait not go', [l3a.pos, l3a.tok, l3a.live]);
    const l3b = run(
      [makeTask('T-001', 'in-progress', { by: 'Claude Code · Studio Mac', byAgent: 'claude-code/studio-aa11bb' })],
      whoW([wItem('w3b', 'T-001', 'failed', { ended: { at: iso(now - 20 * HR), how: 'failed' } })], {
        here: [{ id: 'claude-code', label: 'Claude Code', state: 'in-use-now', inUseNow: true, lastUsedAt: iso(now - MIN), agent: 'claude-code/studio-aa11bb', project: { domain: 'projects', project: 'exhibit' } }],
      }),
    ).plans[0].all[0];
    ok(l3b.pos === 1 && l3b.tok === 'go' && l3b.live === true && l3b.stops[1].since === 'in use now' && !l3b.worker, 'ended worker of another app yields to live plan agent', [l3b.tok, l3b.live, l3b.stops[1], l3b.worker]);

    // 4. rankOf: ended non-quiet worker and team-blocked task get 0.5; quiet worker keeps its RANK
    const tasks4 = [
      ...Array.from({ length: 6 }, (_, i) => makeTask('T-00' + (i + 1), 'in-progress')),
      makeTask('T-007', 'todo'),
      makeTask('T-008', 'blocked', { waitsFor: 'Ben', needsYou: null }),
      makeTask('T-009', 'todo'),
    ];
    const m4 = run(tasks4, whoW([
      wItem('w4-fin', 'T-007', 'finished', { ended: { at: iso(now - 5 * MIN), how: 'done' } }),
      wItem('w4-quiet', 'T-009', 'no-news', { started: iso(now - 4 * HR), heard: iso(now - 3 * HR), at: iso(now - 3 * HR) }),
    ]));
    const shown4 = m4.plans[0].lines.map((l) => l.id);
    const t8 = m4.plans[0].all.find((l) => l.id === 'T-008');
    ok(shown4.length === 6 && shown4.includes('T-007') && shown4.includes('T-008') && !shown4.includes('T-009') && t8.blocked === true,
      'rankOf keeps ended worker and team blocked ahead of go, folds quiet worker', [shown4, t8 && t8.blocked]);

    // 5. todo with open, finished, failed, stopped, and stale ended workers
    const m5 = run([
      makeTask('T-001', 'todo', { after: ['T-000'] }),
      makeTask('T-002', 'todo'),
      makeTask('T-003', 'todo'),
      makeTask('T-004', 'todo', { after: ['T-000'] }),
      makeTask('T-005', 'todo'),
    ], whoW([
      wItem('w5-open', 'T-001', 'started', { started: iso(now - 30 * MIN), heard: iso(now - 5 * MIN), at: iso(now - 5 * MIN) }),
      wItem('w5-fin', 'T-002', 'finished', { ended: { at: iso(now - 5 * MIN), how: 'done' } }),
      wItem('w5-fail', 'T-003', 'failed', { ended: { at: iso(now - 5 * MIN), how: 'failed' } }),
      wItem('w5-stop', 'T-004', 'stopped', { ended: { at: iso(now - 5 * MIN), how: 'stopped' } }),
      wItem('w5-old', 'T-005', 'finished', { ended: { at: iso(now - 2 * HR), how: 'done' } }),
    ]));
    const T5 = Object.fromEntries(m5.plans[0].all.map((l) => [l.id, l]));
    ok(T5['T-001'].say === 'Handed out. The plan still says To do. Last sign 5 min ago.' && !T5['T-001'].copy
      && T5['T-002'].say === 'It came back. The plan still says To do.' && !T5['T-002'].copy && /^back 5 min ago/.test(T5['T-002'].stops[1].since)
      && T5['T-003'].say === 'Codex can take it now.' && T5['T-003'].copy === true && /^failed /.test(T5['T-003'].stops[1].since)
      && T5['T-004'].say === 'After T-000.' && !T5['T-004'].copy && /^stopped /.test(T5['T-004'].stops[1].since)
      && !T5['T-005'].worker && T5['T-005'].say === 'Codex can take it now.' && T5['T-005'].copy === true,
      'todo with open, finished, failed, stopped, and stale ended workers',
      Object.fromEntries(Object.entries(T5).map(([k, v]) => [k, { say: v.say, copy: v.copy, since: v.stops[1] && v.stops[1].since, w: !!v.worker }])));

    // 6. sentence(): todo open worker -> built; todo finished worker & in-progress ended worker -> waiting
    const s6a = run([makeTask('T-001', 'todo')], whoW([wItem('w6a', 'T-001', 'started')])).sentence;
    const s6b = run([makeTask('T-001', 'todo')], whoW([wItem('w6b', 'T-001', 'finished', { ended: { at: iso(now - 5 * MIN), how: 'done' } })])).sentence;
    const s6c = run([makeTask('T-001', 'in-progress')], whoW([wItem('w6c', 'T-001', 'failed', { ended: { at: iso(now - 5 * MIN), how: 'failed' } })])).sentence;
    ok(s6a === 'One task is being built.' && s6b === 'One task waits for an agent.' && s6c === 'One task waits for an agent.',
      'sentence counts todo open worker as built and finished/ended workers as waiting', [s6a, s6b, s6c]);

    // 7. facts.js agentFact other-person branch: no cross-harness or harness-less fallback
    const whoBen = whoW([], { people: [{ person: 2, name: 'Ben', confirmation: 'ok', asOf: iso(now - 5 * MIN), saves: [{ harnessId: 'claude-code', label: 'Claude Code', at: iso(now - 5 * HR), domain: 'projects', project: 'exhibit' }] }] });
    const f7a = F.agentFact(whoBen, { agent: 'u2:codex@1', name: 'Ben · Codex', harness: 'codex', here: false }, { task: { id: 'T-001', title: 'x', state: 'in-progress' }, domain: 'projects', project: 'exhibit', person: { name: 'Ben', here: false }, agentId: 'u2:codex@1', now });
    const f7b = F.agentFact(whoBen, { agent: 'u2:other@1', name: 'Ben', harness: '', here: false }, { task: { id: 'T-001', title: 'x', state: 'in-progress' }, domain: 'projects', project: 'exhibit', person: { name: 'Ben', here: false }, agentId: 'u2:other@1', now });
    ok(f7a.quiet === null && f7a.word === '' && f7b.quiet === null && f7b.word === '',
      'other-person agentFact does not match another harness or harness-less row', [f7a, f7b]);

    // 8. in-review with changes asked and open non-quiet worker
    const l8 = run([makeTask('T-001', 'in-review', { reviewed: { result: 'changes-requested', outdated: false } })], whoW([wItem('w8', 'T-001', 'started')])).plans[0].all[0];
    ok(l8.pos === 1 && l8.tok === 'wait' && l8.say === 'Changes are asked for.' && !l8.copy && !!l8.worker && l8.stops[1].name === 'Antigravity' && /^started /.test(l8.stops[1].since),
      'in-review changes asked with open worker shows worker at Built without Continue', [l8.pos, l8.tok, l8.say, l8.copy, l8.stops[1]]);

    // 9. page.js short "(terminal)" under steps (except on clash) + is-long on since > 20 chars
    const termPlan = {
      ...makePlan('exhibit', [
        makeTask('T-001', 'in-progress', { review: 'Claude Code (terminal) · Studio Mac', reviewAgent: 'claude-code/studio-aa11bb' }),
        makeTask('T-002', 'in-progress', { by: 'Claude Code · Travel MacBook', byAgent: null, review: 'Codex · Travel MacBook', reviewAgent: 'codex/travel-cc22dd' }),
      ], {
        agents: [
          { agent: 'claude-code/studio-aa11bb', name: 'Claude Code (terminal) · Studio Mac', harness: 'claude-code', computer: 'Studio Mac', here: true, lastSaved: iso(now - 30 * MIN) },
          baseAgents[2],
        ],
      }),
      planner: { name: 'Claude Code (terminal) · Studio Mac', here: true, harness: 'claude-code' },
    };
    const m9 = M.pageModel({
      now: iso(now), plans: [termPlan], rows: [], working: [], presence: null, missing: [],
      who: whoW([
        wItem('w9-long', 'T-001', 'finished', { ended: { at: iso(now - 9 * MIN), how: 'done' } }),
        wItem('w9-short', 'T-002', 'started', { started: iso(now - 8 * MIN), heard: iso(now - 8 * MIN), at: iso(now - 8 * MIN) }),
      ]),
    });
    const html9a = P.lineHtml(m9.plans[0].all[0], m9.plans[0], false);
    const html9b = P.lineHtml(m9.plans[0].all[1], m9.plans[0], false);
    // For T-002 without worker, builder is 'Claude Code' which clashes with planner 'Claude Code (terminal)'
    const m9Clash = M.pageModel({ now: iso(now), plans: [{ ...termPlan, tasks: [termPlan.tasks[1]] }], rows: [], working: [], presence: null, missing: [], who: null });
    const html9Clash = P.lineHtml(m9Clash.plans[0].all[0], m9Clash.plans[0], false);
    ok(html9a.includes('<span class="ap-agent">Claude Code<span class="visually-hidden"> (terminal)</span></span>')
      && html9a.includes('title="Claude Code (terminal) · Studio Mac"')
      && html9a.includes('class="ap-since is-long"')
      && html9b.includes('class="ap-since"') && !html9b.includes('class="ap-since is-long"')
      && html9Clash.includes('<span class="ap-agent">Claude Code (terminal)</span>'),
      'terminal suffix hidden visually unless another stop clashes, and long since gets is-long', [html9a.slice(0, 300), html9Clash.slice(0, 300)]);

    // 10. finished plan fold link carries aria-label with total and project
    const m10 = run([makeTask('T-001', 'merged', { since: iso(now - HR) }), makeTask('T-002', 'merged', { since: iso(now - HR) })]);
    const html10 = P.allProjectsHtml(m10, {});
    ok(/id="ap-projects-exhibit-toggle"[^>]*aria-label="All 2 tasks of exhibit"/.test(html10),
      'finished plan fold link carries aria-label naming total and project', html10.match(/id="ap-projects-exhibit-toggle"[^>]*>/));
  }
} catch (e) {
  fail++;
  console.log('  ✗ ' + (e && e.stack));
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
console.log('\n' + (fail ? '✗' : '✓') + ` test-all-projects-who: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
