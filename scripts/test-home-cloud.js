#!/usr/bin/env node
/**
 * scripts/test-home-cloud.js — OFFLINE (v4.26.0): Pro's Home "Who is working where"
 * cloud workers, helpers, computer room dials, plan batteries, movement, ⓘ copy,
 * and "new since you last looked" task dots.
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const WM = await import('../src/public/next/views/home/pictures/who-model.js');
const WH = await import('../src/public/next/views/home/pictures/who.js');
const WF = await import('../src/public/next/views/home/pictures/who-flow.js');
const PL = await import('../src/public/next/views/home/pictures/plans.js');
const PIC = await import('../src/public/next/views/home/pictures/pictures.js');
const { createNews } = await import('../src/public/next/shared/live-flow.js');
const { EXPLAINERS } = await import('../src/public/next/shared/explainers.js');
const { explainerHtml } = await import('../src/public/next/shared/explainer.js');

let pass = 0;
let fail = 0;
function ok(cond, label, detail) {
  if (cond) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = new Date(2026, 11, 29, 12, 0, 0).getTime();
const agoMin = (m) => new Date(NOW - m * 60e3).toISOString();
const aheadMin = (m) => new Date(NOW + m * 60e3).toISOString();

function basePresence(over = {}) {
  return {
    ok: true,
    now: agoMin(0),
    thisComputer: { key: 'install:here-1', name: 'Studio Mac' },
    here: [
      {
        id: 'claude-code',
        label: 'Claude Code (terminal)',
        kind: 'harness',
        state: 'in-use-now',
        inUseNow: true,
        openNow: true,
        lastUsedAt: agoMin(1),
        project: { domain: 'work', project: 'exhibit-site' },
        agent: 'claude-code/studio-1',
        role: 'orchestrator',
        task: { project: 'exhibit-site', id: 'T-004', title: 'Audio guide', state: 'in-review', as: 'review', movedAt: agoMin(15) },
      },
      {
        id: 'antigravity',
        label: 'Antigravity',
        kind: 'harness',
        state: 'used',
        inUseNow: false,
        openNow: false,
        lastUsedAt: agoMin(40),
        project: { domain: 'work', project: 'exhibit-site' },
        agent: 'antigravity/studio-1',
        role: null,
        task: null,
      },
    ],
    hereIdle: [],
    others: [
      {
        key: 'install:travel-1',
        name: 'Travel MacBook',
        backupAt: agoMin(12),
        saves: [
          {
            harnessId: 'codex',
            label: 'Codex',
            at: agoMin(20),
            domain: 'work',
            project: 'exhibit-tour',
            agent: 'codex/travel-1',
            task: { project: 'exhibit-tour', id: 'T-002', title: 'Captions', state: 'in-progress', movedAt: agoMin(45) },
          },
        ],
      },
      {
        key: 'install:office-1',
        name: 'Office iMac',
        backupAt: agoMin(15),
        saves: [],
      },
      {
        key: 'cloud',
        name: 'Claude & ChatGPT',
        cloud: true,
        backupAt: agoMin(360),
        saves: [
          { harnessId: 'claude-web', label: 'Claude', at: agoMin(360), domain: 'work', project: 'balcony-plan' },
        ],
      },
    ],
    people: [],
    lane: { on: false, backupConnected: true },
    events: [],
    ...over,
  };
}

function mkWorker(id, over = {}) {
  return {
    id,
    domain: 'work',
    project: 'exhibit-tour',
    lead: { scope: 'claude-code', machine: 'studio-1', computerKey: 'install:here-1', computerName: 'Studio Mac', here: true },
    harness: 'claude-code',
    harnessLabel: 'Claude Code',
    where: 'cloud',
    place: 'cloud',
    placeUnknown: false,
    task: 'T-006',
    taskTitle: 'Full test run',
    state: 'started',
    started: agoMin(35),
    heard: agoMin(35),
    ended: null,
    at: agoMin(35),
    grey: false,
    out: true,
    movement: 'once',
    ...over,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 crew null — byte-identical without cloud workers or plans');
{
  const pPlain = basePresence();
  const pLocalOnly = basePresence({
    workers: {
      items: [mkWorker('local-only', { where: 'here', place: 'Studio Mac' })],
      counts: { active: 1, noNews: 0, ended: 0, taskMerged: 0, notKnown: 0, byWhere: {} },
      emptyLabel: 'No worker reported',
    },
    plans: [],
    room: {
      here: { state: 'fresh', word: 'Room for more', load: 2.1, cores: 14, memFreeGB: 21, memGB: 36, at: agoMin(0) },
      others: [{ key: 'install:travel-1', name: 'Travel MacBook', state: 'fresh', word: 'Busy', load: 8, cores: 8, memFreeGB: 6, memGB: 16, at: agoMin(3) }],
    },
  });
  const mPlain = WM.whoModel(pPlain, { now: NOW });
  const mLocal = WM.whoModel(pLocalOnly, { now: NOW });
  const hPlain = WH.whoHtml(mPlain, {});
  const hLocal = WH.whoHtml(mLocal, {});
  ok(mPlain.crew === null && mLocal.crew === null, '★ m.crew is null without cloud workers or plans');
  ok(hPlain === hLocal, '★ markup is byte-identical when workers/plans/room hold no cloud worker or plan');
  ok(!/hc-dial|hc-bat|hc-plans|hc-helpers|In the cloud/.test(hLocal), 'no dial, battery, plan line, helpers, or "In the cloud" when crew is null');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 In the cloud — every state word, phone/web rows, no "works"/"done", no vendor link');
{
  const states = [
    mkWorker('w-started', { state: 'started', started: agoMin(35), heard: agoMin(35), at: agoMin(35), task: 'T-006', taskTitle: 'Full test run', link: 'https://claude.ai/code/session_secret123', linkHost: 'claude.ai' }),
    mkWorker('w-works', { state: 'works', started: agoMin(40), heard: agoMin(4), at: agoMin(4), task: 'T-007', taskTitle: 'Build check', harness: 'antigravity', harnessLabel: 'Antigravity', movement: 'per-sign' }),
    mkWorker('w-heard', { state: 'last-heard', started: agoMin(50), heard: agoMin(20), at: agoMin(20), task: 'T-008', taskTitle: 'Phone layout', movement: 'still' }),
    mkWorker('w-quiet', { state: 'no-news', started: agoMin(180), heard: agoMin(120), at: agoMin(120), task: 'T-009', taskTitle: 'Quiet job', grey: true, out: false, movement: 'still' }),
    mkWorker('w-notask', { state: 'started', started: agoMin(12), heard: agoMin(12), at: agoMin(12), task: null, taskTitle: undefined, project: 'star-atlas' }),
  ];
  const mOpen = WM.whoModel(basePresence({ workers: { items: states } }), { now: NOW });
  const hOpen = WH.whoHtml(mOpen, {});
  const wOpen = words(hOpen);
  ok(hOpen.includes('data-hw="pc:cloud"') && /In the cloud/.test(wOpen), '★ cloud box uses data-hw="pc:cloud" and title "In the cloud"');
  ok(/as of its last news, 4 min ago/.test(wOpen), '★ head right shows newest news across its rows ("as of its last news, 4 min ago")', wOpen);
  ok(/started 35 min ago/.test(wOpen) && /started 40 min ago/.test(wOpen) && /started 50 min ago/.test(wOpen), '★ started, works and last-heard all render "started <age>"');
  ok(hOpen.includes('last heard 4 min ago'), '★ title adds "last heard 4 min ago" when there was a later sign');
  ok(/no news for 2 hr/.test(wOpen) && /data-hc-worker="w-quiet"/.test(hOpen) && /hc-item is-quiet"[^>]*data-hc-worker="w-quiet"|data-hc-worker="w-quiet"[^>]*data-quiet="1"/.test(hOpen),
    '★ no-news renders "no news for 2 hr" with class is-quiet');
  ok(/star-atlas/.test(wOpen) && /started 12 min ago/.test(wOpen), '★ worker without a task shows its project');
  ok(/phone and web · balcony-plan/.test(wOpen) && /last save 6 hr ago/.test(wOpen), '★ phone and web row sits after cloud workers as one line');
  ok(!hOpen.includes('session_secret123') && !hOpen.includes('claude.ai'), '★ vendor session link is never shown on Home');
  ok(hOpen.includes('data-hm-domain="work" data-hm-project="exhibit-tour" data-hm-task="T-006"'), '★ cloud worker row opens its project at its task via agentDoor');
  ok(!/\bworks\b/i.test(wOpen) && !/\bdone\b/i.test(wOpen), '★ "works" and "done" never appear on the page', wOpen);

  // Ended states: finished, failed, stopped, task-merged, not-known
  const ended = [
    mkWorker('w-fin', { state: 'finished', started: agoMin(30), heard: agoMin(5), ended: { at: agoMin(5), how: 'finished' }, at: agoMin(5), out: false }),
    mkWorker('w-fail', { state: 'failed', started: agoMin(30), heard: agoMin(6), ended: { at: agoMin(6), how: 'failed' }, at: agoMin(6), out: false }),
    mkWorker('w-stop', { state: 'stopped', started: agoMin(30), heard: agoMin(7), ended: { at: agoMin(7), how: 'stopped' }, at: agoMin(7), out: false }),
    mkWorker('w-merg', { state: 'task-merged', started: agoMin(30), heard: agoMin(8), at: agoMin(8), task: 'T-006', out: false, movement: 'still' }),
    mkWorker('w-unk', { state: 'not-known', started: agoMin(30), heard: agoMin(9), at: agoMin(9), out: false, movement: 'still' }),
  ];
  const mEnded = WM.whoModel(basePresence({ workers: { items: ended }, cloud: { ideas: [{ domain: 'work', project: 'balcony-plan', harness: 'chatgpt', label: 'ChatGPT', at: agoMin(30) }] } }), { now: NOW });
  const hEnded = WH.whoHtml(mEnded, {});
  const wEnded = words(hEnded);
  ok(/back 5 min ago, to check/.test(wEnded), '★ finished → "back 5 min ago, to check"', wEnded);
  ok(/failed 6 min ago/.test(wEnded), '★ failed → "failed 6 min ago"');
  ok(/stopped 7 min ago/.test(wEnded), '★ stopped → "stopped 7 min ago"');
  ok(/T-006 merged/.test(wEnded) && /hc-item is-still"[^>]*data-hc-worker="w-merg"/.test(hEnded), '★ task-merged → "T-006 merged", still and grey');
  ok(/not known/.test(wEnded) && /hc-item is-still"[^>]*data-hc-worker="w-unk"/.test(hEnded), '★ not-known → "not known", still and grey');
  ok(/left an idea 30 min ago/.test(wEnded), '★ phone idea keeps "left an idea …"');
  ok(!/\bworks\b/i.test(wEnded) && !/\bdone\b/i.test(wEnded), '★ workers’ own words never say "works" or "done"');

  // Finding 3: task-merged respects taskState (merged, done, canceled with neutral 'off' sign)
  const taskStates = [
    mkWorker('w-ts-merged', { state: 'task-merged', taskState: 'merged', task: 'T-006', at: agoMin(5), out: false, movement: 'still' }),
    mkWorker('w-ts-done', { state: 'task-merged', taskState: 'done', task: 'T-007', at: agoMin(6), out: false, movement: 'still' }),
    mkWorker('w-ts-canc', { state: 'task-merged', taskState: 'canceled', task: 'T-008', at: agoMin(7), out: false, movement: 'still' }),
  ];
  const hTs = WH.whoHtml(WM.whoModel(basePresence({ workers: { items: taskStates } }), { now: NOW }), {});
  const wTs = words(hTs);
  const liCanc = (hTs.match(/<li[^>]*data-hc-worker="w-ts-canc"[\s\S]*?<\/li>/) || [''])[0];
  ok(/T-006 merged/.test(wTs) && /T-007 done/.test(wTs) && /T-008 canceled/.test(wTs),
    '★ task-merged words follow taskState: merged, done, canceled', wTs);
  ok(liCanc.includes('data-k="off"') && liCanc.includes('kit-mk-off') && !liCanc.includes('kit-mk-ready'),
    '★ canceled task uses neutral off sign, never a green tick', liCanc);

  // Finding 6: started/works/last-heard worker ages to no-news at 2 h by this computer's clock; server no-news stays
  const mAgedW = WM.whoModel(basePresence({
    workers: {
      items: [
        mkWorker('w-aged', { state: 'started', started: agoMin(130), heard: agoMin(120), at: agoMin(120), task: 'T-019' }),
        mkWorker('w-srv-quiet', { state: 'no-news', started: agoMin(20), heard: agoMin(10), at: agoMin(10), task: 'T-020', grey: true, out: false }),
      ],
    },
  }), { now: NOW });
  const hAgedW = WH.whoHtml(mAgedW, {});
  const wAged = mAgedW.crew.cloud.workers.find((x) => x.id === 'w-aged');
  const wSrvQ = mAgedW.crew.cloud.workers.find((x) => x.id === 'w-srv-quiet');
  ok(!!wAged && !!wAged.quiet && wAged.word === 'no news for 2 hr' && wAged.task.kind === 'off' && /data-hc-worker="w-aged"[^>]*data-quiet="1"/.test(hAgedW),
    '★ cached started worker whose newest sign is 2 h old ages to "no news for 2 hr" (quiet, off sign)', wAged);
  ok(!!wSrvQ && !!wSrvQ.quiet && wSrvQ.task.kind === 'off', '★ server no-news stays when stricter than local clock', wSrvQ);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Five and seven workers, ordering, two of one agent, hostile names/titles');
{
  // Five workers: all 5 shown, no "+N more"
  const five = Array.from({ length: 5 }, (_, i) => mkWorker('w' + i, { task: 'T-00' + (i + 1), started: agoMin(10 + i * 5), heard: agoMin(10 + i * 5), at: agoMin(10 + i * 5) }));
  const h5 = WH.whoHtml(WM.whoModel(basePresence({ workers: { items: five } }), { now: NOW }), {});
  ok((h5.match(/data-hc-worker="/g) || []).length === 5 && !/data-hc-more/.test(h5), '★ 5 workers: all 5 shown, no "+N more"');

  // Seven workers (open before ended, newest first): 5 shown, "+2 more · names"
  const seven = [
    mkWorker('e1', { state: 'finished', ended: { at: agoMin(1), how: 'finished' }, at: agoMin(1), out: false, harnessLabel: 'EndedOne' }),
    mkWorker('e2', { state: 'stopped', ended: { at: agoMin(2), how: 'stopped' }, at: agoMin(2), out: false, harnessLabel: 'EndedTwo' }),
    ...five,
  ];
  const m7 = WM.whoModel(basePresence({ workers: { items: seven } }), { now: NOW });
  const h7 = WH.whoHtml(m7, {});
  ok(m7.crew.cloud.workers.length === 5 && m7.crew.cloud.workers.every((w) => w.open), '★ 7 workers: open ones come before ended ones, newest first');
  ok(m7.crew.cloud.moreCount === 2 && m7.crew.cloud.moreLine === '+2 more · EndedOne, EndedTwo' && h7.includes('+2 more · EndedOne, EndedTwo'),
    '★ 7 workers: overflow renders "+2 more · EndedOne, EndedTwo"', m7.crew.cloud.moreLine);

  // Two workers of one agent stay two lines
  const twoSame = [
    mkWorker('cc-1', { harness: 'claude-code', harnessLabel: 'Claude Code', task: 'T-001', taskTitle: 'First' }),
    mkWorker('cc-2', { harness: 'claude-code', harnessLabel: 'Claude Code', task: 'T-002', taskTitle: 'Second' }),
  ];
  const hTwo = WH.whoHtml(WM.whoModel(basePresence({ workers: { items: twoSame } }), { now: NOW }), {});
  ok((hTwo.match(/data-hc-worker="cc-/g) || []).length === 2, '★ two workers of one agent render as two lines');

  // Hostile names and titles escaped safely
  const hostile = [
    mkWorker('w-xss', {
      harnessLabel: '<b>Evil</b><script>alert(1)</script>',
      task: 'T-006',
      taskTitle: '"><img src=x onerror=alert(1)>',
      project: 'proj"><svg onload=x>',
    }),
  ];
  const hXss = WH.whoHtml(WM.whoModel(basePresence({ workers: { items: hostile } }), { now: NOW }), {});
  ok(!/<script|<img|<svg onload/.test(hXss) && hXss.includes('&lt;script&gt;'), '★ hostile names and titles are escaped');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Helpers, unknown place, local-only worker, other computer with/without row');
{
  const wList = [
    mkWorker('h-cloud', { harness: 'antigravity', harnessLabel: 'Antigravity', where: 'cloud', place: 'cloud', task: 'T-008' }),
    mkWorker('h-here', { harness: 'claude-code', harnessLabel: 'Claude Code', where: 'here', place: 'Studio Mac', task: null }),
    mkWorker('h-unk', { harness: 'codex', harnessLabel: 'Codex', where: null, place: null, placeUnknown: true, state: 'not-known', task: 'T-009', out: false }),
    mkWorker('h-travel-existing', { harness: 'codex', harnessLabel: 'Codex', where: 'Travel MacBook', place: 'Travel MacBook', task: 'T-010', started: agoMin(12), at: agoMin(12) }),
    mkWorker('h-office-new', { harness: 'antigravity', harnessLabel: 'Antigravity', where: 'Office iMac', place: 'Office iMac', task: 'T-011', taskTitle: 'Sync check', started: agoMin(12), heard: agoMin(12), at: agoMin(12) }),
    // Helper led by Codex on Travel MacBook
    mkWorker('h-other-lead', {
      lead: { scope: 'codex', machine: 'travel-1', computerKey: 'install:travel-1', computerName: 'Travel MacBook', here: false },
      harness: 'antigravity', harnessLabel: 'Antigravity', where: 'cloud', place: 'cloud', task: 'T-012',
    }),
  ];
  const m = WM.whoModel(basePresence({ workers: { items: wList } }), { now: NOW });
  const h = WH.whoHtml(m, {});

  // Studio Mac lead has 5 open workers → 2 tiles + "+3", full screen-reader label
  const ccChip = m.chips.find((c) => c.id === 'claude-code');
  ok(ccChip && ccChip.helpers && ccChip.helpers.shown.length === 2 && ccChip.helpers.more === 3,
    '★ lead row caps helper tiles at 2 and "+3"', ccChip && ccChip.helpers);
  ok(ccChip.helpers.label.includes('leads Antigravity in the cloud, T-008; Claude Code here') && ccChip.helpers.label.includes('place not known'),
    '★ helpers label names each worker, place, task, and "place not known"', ccChip.helpers.label);
  ok(h.includes('+3</span>') && h.includes('place not known'), '★ helpers "+3" and "place not known" appear in markup');

  // Local worker without its own row does NOT add a chip on this computer
  ok(m.chips.length === 2, '★ worker on this computer without a row only shows as a helper sign');

  // Travel MacBook already had a Codex row → no duplicate Codex row added; and Travel's Codex row shows its own helper
  const travel = m.others.find((c) => c.name === 'Travel MacBook');
  ok(travel.saves.length === 1 && travel.saves[0].helpers && travel.saves[0].helpers.label.includes('Antigravity in the cloud, T-012'),
    '★ other computer with existing row keeps 1 row and shows its own lead helpers', travel.saves);

  // Office iMac had no Antigravity row → gets a row with name, task, "started 12 min ago"
  const office = m.others.find((c) => c.name === 'Office iMac');
  ok(office.saves.length === 1 && office.saves[0].label === 'Antigravity' && office.saves[0].task.id === 'T-011' && office.saves[0].task.word === 'started 12 min ago',
    '★ other computer without a row gets a worker row (name, task, "started 12 min ago")', office.saves);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 Room dials — words, ages, figures, missing computer, never amber');
{
  const mkRoomPres = (hereRoom, otherRooms = []) => basePresence({
    workers: { items: [mkWorker('c1')] },
    room: { here: hereRoom, others: otherRooms },
  });

  const mFree = WM.whoModel(mkRoomPres(
    { state: 'fresh', word: 'Room for more', load: 3.7, cores: 14, memFreeGB: 21, memGB: 36, at: agoMin(0) },
    [{ key: 'install:travel-1', name: 'Travel MacBook', state: 'fresh', word: 'Busy', load: 7.2, cores: 8, memFreeGB: 6, memGB: 16, at: agoMin(2) }]
  ), { now: NOW });
  const hFree = WH.whoHtml(mFree, {});
  ok(mFree.crew.roomHere.kind === 'free' && mFree.crew.roomHere.word === 'free for heavy work' && hFree.includes('free for heavy work'),
    '★ "Room for more" → "free for heavy work" on this computer');
  ok(mFree.crew.roomHere.title.includes('load 3.7 of 14 cores · 21 GB free'),
    '★ dial title carries real figures ("load 3.7 of 14 cores · 21 GB free")', mFree.crew.roomHere.title);

  const travel = mFree.others.find((c) => c.name === 'Travel MacBook');
  const office = mFree.others.find((c) => c.name === 'Office iMac');
  ok(travel.room.kind === 'busy' && travel.room.word === 'busy', '★ other computer Busy → dial kind busy');
  ok(office.room.kind === 'unknown' && office.room.word === 'not known now', '★ computer never named in room.others → dashed dial "not known now"');

  // Busy & Full on this computer, plus Aged & Stale
  const mBusy = WM.whoModel(mkRoomPres({ state: 'fresh', word: 'Busy', load: 9, cores: 10, memFreeGB: 10, memGB: 32, at: agoMin(0) }), { now: NOW });
  const mFull = WM.whoModel(mkRoomPres({ state: 'fresh', word: 'Full', load: 14, cores: 10, memFreeGB: 1.5, memGB: 32, at: agoMin(0) }), { now: NOW });
  const mAged = WM.whoModel(mkRoomPres({ state: 'aged', word: null, load: 4, cores: 10, memFreeGB: 12, memGB: 32, at: agoMin(25) }), { now: NOW });
  ok(mBusy.crew.roomHere.kind === 'busy' && mBusy.crew.roomHere.word === 'busy', 'Busy → "busy"');
  ok(mFull.crew.roomHere.kind === 'full' && mFull.crew.roomHere.word === 'full', 'Full → "full"');
  ok(mAged.crew.roomHere.kind === 'unknown' && mAged.crew.roomHere.word === 'not known now' && mAged.crew.roomHere.title.includes('load 4 of 10 cores'),
    '★ aged room → dashed dial "not known now" keeping figures & time in title', mAged.crew.roomHere);
  ok(!/needs-you|--status-attn|--st-need|--attention\b/.test(WH.whoHtml(mFull, {})), '★ Full/Busy dial is never amber');

  // Finding 6: cached room reading older than 10 min (by r.at or p.now) ages to "not known now"; server stricter state stays
  const mOldAt = WM.whoModel(mkRoomPres({ state: 'fresh', word: 'Room for more', load: 2, cores: 10, memFreeGB: 20, at: agoMin(11) }), { now: NOW });
  const mOldNow = WM.whoModel(basePresence({
    now: agoMin(11),
    workers: { items: [mkWorker('c1')] },
    room: { here: { state: 'fresh', word: 'Room for more', load: 2, cores: 10, memFreeGB: 20, at: agoMin(1) }, others: [] },
  }), { now: NOW });
  const mSrvAged = WM.whoModel(mkRoomPres({ state: 'aged', word: 'Room for more', load: 2, cores: 10, memFreeGB: 20, at: agoMin(1) }), { now: NOW });
  ok(mOldAt.crew.roomHere.kind === 'unknown' && mOldAt.crew.roomHere.word === 'not known now', '★ room reading with at > 10 min ago ages to "not known now"', mOldAt.crew.roomHere);
  ok(mOldNow.crew.roomHere.kind === 'unknown' && mOldNow.crew.roomHere.word === 'not known now', '★ room reading with answer p.now > 10 min ago ages to "not known now"', mOldNow.crew.roomHere);
  ok(mSrvAged.crew.roomHere.kind === 'unknown' && mSrvAged.crew.roomHere.word === 'not known now', '★ server aged verdict stays when stricter than clock', mSrvAged.crew.roomHere);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 Plans & batteries — all cases, most room, ties, caps, no style=');
{
  const at1012 = new Date(2026, 11, 29, 10, 12, 0).toISOString();
  const reset1100 = new Date(2026, 11, 29, 11, 0, 0).toISOString();

  // Normal + missing + unreported Codex + Most room now: Antigravity
  const m1 = PL.plansModel([
    { harness: 'claude-code', harnessLabel: 'Claude Code', plan: null, readAt: agoMin(4), grey: false, five_hour: null, week: { left: 28, grey: false, resetPassed: false, readAt: agoMin(4) } },
    { harness: 'antigravity', harnessLabel: 'Antigravity', plan: null, readAt: agoMin(4), grey: false, five_hour: { left: 58, grey: false, resetPassed: false, readAt: agoMin(4) }, week: { left: 84, grey: false, resetPassed: false, readAt: agoMin(4) } },
  ], { presentApps: ['claude-code', 'antigravity', 'codex'], now: NOW });
  const h1 = PL.plansHtml(m1);
  const w1 = words(h1);
  ok(m1.headAge === '4 min ago' && /Left of each plan 4 min ago/.test(w1), '★ same age across plans → head shows "4 min ago"', w1);
  ok(/Claude/.test(w1) && /28 %/.test(w1) && /Antigravity/.test(w1) && /58 %/.test(w1) && /84 %/.test(w1), '★ renders app names and battery percentages');
  ok(/Codex/.test(w1) && /not known/.test(w1), '★ unreported app on page (Codex) gets "not known" while another app has figures');
  ok(m1.mostRoom === 'Antigravity' && /Most room now: Antigravity/.test(w1), '★ Most room now picks app whose smaller fresh figure is largest (58 > 28)');
  ok(!/style=/.test(h1) && !/role="link"|<button/.test(h1), '★ no inline style= and no press on plans strip');

  // Tie says nothing
  const mTie = PL.plansModel([
    { harness: 'claude-code', readAt: agoMin(2), grey: false, five_hour: { left: 50, grey: false, resetPassed: false, readAt: agoMin(2) }, week: { left: 80, grey: false, resetPassed: false, readAt: agoMin(2) } },
    { harness: 'antigravity', readAt: agoMin(2), grey: false, five_hour: { left: 50, grey: false, resetPassed: false, readAt: agoMin(2) }, week: { left: 90, grey: false, resetPassed: false, readAt: agoMin(2) } },
  ], { now: NOW });
  ok(mTie.mostRoom === '' && !/Most room now/.test(PL.plansHtml(mTie)), '★ tie in smallest fresh figure → no "Most room now"');

  // Only one fresh app (other is grey) → no "Most room now"; grey shows "as of 10:12"; passed reset shows "reset at 11:00, not read since"; different ages omit headAge
  const mMixed = PL.plansModel([
    { harness: 'claude-code', readAt: at1012, grey: true, five_hour: { left: null, grey: true, resetPassed: true, reset: reset1100, readAt: at1012 }, week: { left: 40, grey: true, resetPassed: false, readAt: at1012 } },
    { harness: 'antigravity', readAt: agoMin(3), grey: false, five_hour: { left: 10, grey: false, resetPassed: false, readAt: agoMin(3) }, week: { left: 12, grey: false, resetPassed: false, readAt: agoMin(3) } },
  ], { now: NOW });
  const hMixed = PL.plansHtml(mMixed);
  ok(mMixed.headAge === '', '★ different read times (> 5 min apart) → no head age');
  ok(mMixed.mostRoom === '', '★ fewer than 2 fresh apps → no "Most room now"');
  ok(hMixed.includes('as of 10:12'), '★ grey figure (> 1 h) shows "as of 10:12"');
  ok(hMixed.includes('reset at 11:00, not read since'), '★ passed reset shows "?" with title "reset at 11:00, not read since"');
  ok(!/is-low|needs-you|--status-attn|--st-need|--attention\b/.test(hMixed), '★ low figure (10 %) has no warning colour');

  // Finding 6: plan figures age by local `now` (1 h grey, passed reset "?", 5 h / 7 d gone, grey never decides Most room)
  const mAgedPlans = PL.plansModel([
    { harness: 'claude-code', readAt: at1012, grey: false, five_hour: { left: 80, grey: false, resetPassed: false, reset: reset1100, readAt: at1012 }, week: { left: 90, grey: false, resetPassed: false, readAt: at1012 } },
    { harness: 'antigravity', readAt: agoMin(3), grey: false, five_hour: { left: 50, grey: false, resetPassed: false, readAt: agoMin(3) }, week: { left: 60, grey: false, resetPassed: false, readAt: agoMin(3) } },
  ], { now: NOW });
  const hAgedPlans = PL.plansHtml(mAgedPlans);
  ok(mAgedPlans.entries[0].grey === true && mAgedPlans.entries[0].fiveHour.kind === 'reset' && mAgedPlans.entries[0].week.grey === true
    && hAgedPlans.includes('as of 10:12') && hAgedPlans.includes('reset at 11:00, not read since') && mAgedPlans.mostRoom === '',
    '★ cached plan > 1 h ages grey with clock, passed reset shows "?", grey never decides Most room now', mAgedPlans);

  const mExpired5h = PL.plansModel([
    { harness: 'claude-code', readAt: agoMin(360), grey: false, five_hour: { left: 75, grey: false, resetPassed: false, readAt: agoMin(360) }, week: { left: 40, grey: false, resetPassed: false, readAt: agoMin(360) } },
  ], { now: NOW });
  ok(mExpired5h.entries[0].fiveHour.kind === 'missing' && mExpired5h.entries[0].week.kind === 'value' && mExpired5h.entries[0].week.grey === true,
    '★ five-hour figure older than 5 h is gone while week figure remains grey', mExpired5h.entries[0]);

  const mExpiredAll = PL.plansModel([
    { harness: 'claude-code', readAt: agoMin(8 * 24 * 60), grey: false, week: { left: 40, grey: false, resetPassed: false, readAt: agoMin(8 * 24 * 60) } },
  ], { now: NOW });
  ok(mExpiredAll === null, '★ week figure older than 7 days is gone (returns null when nothing left)', mExpiredAll);

  // Finding 9: prototype property names never corrupt PLAN_APPS lookup
  const mProto = PL.plansModel([
    { harness: 'toString', readAt: agoMin(2), grey: false, week: { left: 55, grey: false, resetPassed: false, readAt: agoMin(2) } },
  ], { presentApps: ['constructor', '__proto__', 'valueOf'], now: NOW });
  const hProto = PL.plansHtml(mProto);
  ok(mProto.entries.length === 1 && mProto.entries[0].family === 'toString' && mProto.entries[0].name === 'toString' && mProto.entries[0].mono !== '' && hProto.includes('data-hc-plan="toString"'),
    '★ Object.hasOwn guards PLAN_APPS against prototype property names', mProto.entries);

  // Two plans of one app + 5 total entries capped at 4 with "+1 more"
  const mFive = PL.plansModel([
    { harness: 'claude-code', plan: 'Max', readAt: agoMin(2), grey: false, week: { left: 70, grey: false, resetPassed: false, readAt: agoMin(2) } },
    { harness: 'claude-code', plan: 'Pro', readAt: agoMin(2), grey: false, week: { left: 30, grey: false, resetPassed: false, readAt: agoMin(2) } },
    { harness: 'antigravity', readAt: agoMin(2), grey: false, week: { left: 60, grey: false, resetPassed: false, readAt: agoMin(2) } },
    { harness: 'codex', readAt: agoMin(2), grey: false, week: { left: 50, grey: false, resetPassed: false, readAt: agoMin(2) } },
    { harness: 'opencode', harnessLabel: 'OpenCode', readAt: agoMin(2), grey: false, week: { left: 40, grey: false, resetPassed: false, readAt: agoMin(2) } },
  ], { now: NOW });
  const hFive = PL.plansHtml(mFive);
  ok(mFive.entries.length === 4 && mFive.moreCount === 1 && hFive.includes('Max') && hFive.includes('Pro') && hFive.includes('+1 more'),
    '★ two plans of one app show plan names beside them, and 5 entries cap at 4 + "+1 more"');

  // 4a: figure read 3 days ago and one reset yesterday name the day via shortAt
  const threeDaysAgo = new Date(2026, 11, 26, 14, 5, 0).toISOString();
  const yesterdayReset = new Date(2026, 11, 28, 9, 30, 0).toISOString();
  const mOtherDay = PL.plansModel([
    {
      harness: 'claude-code', readAt: threeDaysAgo, grey: true,
      five_hour: { left: null, grey: true, resetPassed: true, reset: yesterdayReset, readAt: agoMin(120) },
      week: { left: 45, grey: true, resetPassed: false, readAt: threeDaysAgo },
    },
  ], { now: NOW });
  const hOtherDay = PL.plansHtml(mOtherDay);
  ok(hOtherDay.includes('as of Sat 14:05') && hOtherDay.includes('reset at Mon 09:30, not read since'),
    '★ another day’s read and reset name the day ("as of Sat 14:05", "reset at Mon 09:30, not read since")', hOtherDay);

  // 4b: two fresh apps read 20 and 50 min ago show each age; same time shows only the head age
  const mDiffFresh = PL.plansModel([
    { harness: 'claude-code', readAt: agoMin(20), grey: false, week: { left: 70, grey: false, resetPassed: false, readAt: agoMin(20) } },
    { harness: 'antigravity', readAt: agoMin(50), grey: false, week: { left: 80, grey: false, resetPassed: false, readAt: agoMin(50) } },
  ], { now: NOW });
  const hDiffFresh = PL.plansHtml(mDiffFresh);
  const wDiffFresh = words(hDiffFresh);
  ok(mDiffFresh.headAge === '' && mDiffFresh.entries[0].ageShown === '20 min ago' && mDiffFresh.entries[1].ageShown === '50 min ago'
    && wDiffFresh.includes('20 min ago') && wDiffFresh.includes('50 min ago')
    && hDiffFresh.includes('<span class="hc-plan-asof">20 min ago</span>') && hDiffFresh.includes('<span class="hc-plan-asof">50 min ago</span>'),
    '★ different fresh read times (20 and 50 min ago) show each entry’s age', { headAge: mDiffFresh.headAge, ages: mDiffFresh.entries.map((e) => e.ageShown), wDiffFresh });

  const mSameFresh = PL.plansModel([
    { harness: 'claude-code', readAt: agoMin(20), grey: false, week: { left: 70, grey: false, resetPassed: false, readAt: agoMin(20) } },
    { harness: 'antigravity', readAt: agoMin(20), grey: false, week: { left: 80, grey: false, resetPassed: false, readAt: agoMin(20) } },
  ], { now: NOW });
  const hSameFresh = PL.plansHtml(mSameFresh);
  ok(mSameFresh.headAge === '20 min ago' && mSameFresh.entries.every((e) => e.ageShown === '') && !hSameFresh.includes('hc-plan-asof'),
    '★ same fresh read time shows only the head age, no per-entry age', { headAge: mSameFresh.headAge, ages: mSameFresh.entries.map((e) => e.ageShown) });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 Movement (who-flow.js) & ⓘ home.presence & task dots');
{
  const news = createNews();
  const p0 = basePresence({ workers: { items: [mkWorker('w-old', { started: agoMin(20), heard: agoMin(20), at: agoMin(20) })] } });
  const first = news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  ok(first.length === 0, '★ first reading learns silently (no movement)');

  // New cloud worker starts -> travels lead -> Curator -> backup -> cloud
  const p1 = basePresence({
    workers: {
      items: [
        mkWorker('w-old', { started: agoMin(20), heard: agoMin(20), at: agoMin(20) }),
        mkWorker('w-new', { started: agoMin(0), heard: agoMin(0), at: agoMin(0), state: 'started', movement: 'once', task: 'T-015' }),
      ],
    },
  });
  const m1 = WM.whoModel(p1, { now: NOW });
  const f1 = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const s1 = WF.planWho(f1, [], m1, { backup: true });
  ok(s1.length === 1 && s1[0].steps.map((x) => x.line).join(',') === 'a:claude-code,out,pc:cloud' && s1[0].glow === 'w:w-new',
    '★ new worker travels lead -> Curator -> backup -> cloud and glows its row', s1);

  // Without backup place -> no line, only glow
  const s1NoBk = WF.planWho(f1, [], m1, { backup: false });
  ok(s1NoBk.length === 1 && s1NoBk[0].steps.length === 0 && s1NoBk[0].glow === 'w:w-new',
    '★ without backup place: no line, only glow', s1NoBk);

  // Known worker gets a new sign (works / per-sign) -> glow only
  const p2 = basePresence({
    workers: {
      items: [
        mkWorker('w-old', { started: agoMin(20), heard: agoMin(0), at: agoMin(0), state: 'works', movement: 'per-sign' }),
        mkWorker('w-new', { started: agoMin(0), heard: agoMin(0), at: agoMin(0), state: 'started', movement: 'once', task: 'T-015' }),
      ],
    },
  });
  const f2 = news.see('home', WF.whoFacts({ presence: p2 }, NOW));
  const s2 = WF.planWho(f2, [], WM.whoModel(p2, { now: NOW }), { backup: true });
  ok(s2.length === 1 && s2[0].steps.length === 0 && s2[0].glow === 'w:w-old',
    '★ new sign of known worker → soft glow of its row only', s2);

  // Ended worker -> travels once back
  const p3 = basePresence({
    workers: {
      items: [
        mkWorker('w-old', { started: agoMin(20), heard: agoMin(0), at: agoMin(0), state: 'works', movement: 'per-sign' }),
        mkWorker('w-new', { started: agoMin(5), heard: agoMin(0), ended: { at: agoMin(0), how: 'finished' }, at: agoMin(0), state: 'finished', movement: 'once', task: 'T-015', out: false }),
      ],
    },
  });
  const f3 = news.see('home', WF.whoFacts({ presence: p3 }, NOW));
  const s3 = WF.planWho(f3, [], WM.whoModel(p3, { now: NOW }), { backup: true });
  ok(s3.length === 1 && s3[0].steps.map((x) => x.line + (x.back ? '<' : '')).join(',') === 'pc:cloud<,out<,a:claude-code<' && s3[0].glow === 'w:w-new',
    '★ ended worker travels once back from cloud to lead', s3);

  // Finding 8: old worker end arriving later only glows its row, never plays a live journey
  const p4 = basePresence({
    workers: {
      items: [
        mkWorker('w-old', { started: agoMin(180), heard: agoMin(150), ended: { at: agoMin(150), how: 'finished' }, at: agoMin(150), state: 'finished', movement: 'once', out: false }),
        mkWorker('w-new', { started: agoMin(5), heard: agoMin(0), ended: { at: agoMin(0), how: 'finished' }, at: agoMin(0), state: 'finished', movement: 'once', task: 'T-015', out: false }),
      ],
    },
  });
  const f4 = news.see('home', WF.whoFacts({ presence: p4 }, NOW));
  const s4 = WF.planWho(f4, [], WM.whoModel(p4, { now: NOW }), { backup: true });
  ok(s4.length === 1 && s4[0].steps.length === 0 && s4[0].glow === 'w:w-old',
    '★ stale worker end (2.5 h old) glows row only, no travelling journey', s4);

  // ⓘ home.presence mentions dial, battery, asks no vendor, and only agents told by leading agent
  const tipText = words(explainerHtml('home.presence'));
  ok(/dial.*free.*busy.*not known/i.test(tipText) && /battery/i.test(tipText) && /The Curator asks no vendor/i.test(tipText)
    && /only agents that the leading agent told The Curator about/i.test(tipText)
    && EXPLAINERS['home.presence'].points.length <= 3,
    '★ ⓘ home.presence covers dial, battery, no vendor asked, and leading-agent-only within point cap', tipText);

  // Task dots: looked = 30 min ago → T-004 (movedAt 15 min ago) & cloud worker T-006 (heard 10 min ago) get <i class="wk-new">, T-002 (45 min ago) does not; looked = '' → no dots
  const pDots = basePresence({ workers: { items: [mkWorker('w-dot', { started: agoMin(35), heard: agoMin(10), at: agoMin(10), task: 'T-006' })] } });
  const hNoLooked = PIC.picturesHtml({ presence: pDots, known: [] }, { now: NOW, looked: '' }).who;
  ok(!/wk-new/.test(hNoLooked), '★ looked === "" → no violet task dots');
  const hLooked = PIC.picturesHtml({ presence: pDots, known: [] }, { now: NOW, looked: agoMin(30) }).who;
  ok(hLooked.includes('<b>T-004</b><i class="wk-new" aria-hidden="true"></i>')
    && hLooked.includes('<b>T-006</b><i class="wk-new" aria-hidden="true"></i>')
    && !hLooked.includes('<b>T-002</b><i class="wk-new"')
    && hLooked.includes('New since you last looked'),
    '★ violet dot right after T-004 and T-006 with "New since you last looked", absent on older T-002');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 Unknown backup/save time wording and wrapping box head');
{
  const pUnk = basePresence({
    others: [
      { key: 'install:no-bk', name: 'Quiet MacBook Pro', backupAt: null, saves: [] },
      { key: 'install:no-sv', name: 'Save MacBook', backupAt: null, backupKind: 'save', saves: [] },
      { key: 'install:known', name: 'Known Mac', backupAt: agoMin(10), saves: [] },
    ],
    cloud: {
      ideas: [{ domain: 'work', project: 'balcony-plan', harness: 'chatgpt', label: 'ChatGPT', at: aheadMin(48 * 60) }],
    },
  });
  const mUnk = WM.whoModel(pUnk, { now: NOW });
  const hUnk = WH.whoHtml(mUnk, {});
  const noBk = mUnk.others.find((c) => c.key === 'install:no-bk');
  const noSv = mUnk.others.find((c) => c.key === 'install:no-sv');
  const knownPc = mUnk.others.find((c) => c.key === 'install:known');
  const cloudPc = mUnk.others.find((c) => c.cloud);
  ok(noBk && noBk.asOf === 'backup time not known' && noBk.asOfUnknown === true, '★ unknown backup time says "backup time not known"', noBk);
  ok(noSv && noSv.asOf === 'save time not known' && noSv.asOfUnknown === true, '★ unknown save time says "save time not known"', noSv);
  ok(cloudPc && cloudPc.asOf === 'save time not known' && cloudPc.asOfUnknown === true, '★ cloud box with unknown save time says "save time not known"', cloudPc);
  ok(knownPc && knownPc.asOf === 'as of its backup 10 min ago' && knownPc.asOfUnknown === false, 'known backup time keeps "as of its backup 10 min ago"', knownPc);
  ok(!/as of its backup a time not known|as of its newest save, a time not known/.test(hUnk), 'old verbose unknown phrasing never appears in markup');
  ok(hUnk.includes('class="hm-pc-head is-asof-unknown"') && hUnk.includes('>backup time not known<') && hUnk.includes('>save time not known<'),
    '★ unknown box head carries is-asof-unknown class and whole wording');

  const css = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(/\.hm-pc-head\.is-asof-unknown[\s\S]*?flex-wrap:\s*wrap/.test(css)
    && /\.hm-pc-head\.is-asof-unknown\s+\.hm-pc-asof[\s\S]*?white-space:\s*normal;[\s\S]*?overflow:\s*visible;[\s\S]*?text-overflow:\s*clip;/.test(css),
    '★ CSS: unknown time in box head wraps to its own line and is never cut with ellipsis');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 Failed local and other-computer helpers at leader row (with and without crew)');
{
  const failedHere = mkWorker('f-here', {
    harness: 'antigravity', harnessLabel: 'Antigravity',
    where: 'here', place: 'Studio Mac',
    task: 'T-008', state: 'failed',
    started: agoMin(20), heard: agoMin(6), ended: { at: agoMin(6), how: 'failed' }, at: agoMin(6),
    out: false,
  });
  const failedHereNoTask = mkWorker('f-here-notask', {
    harness: 'codex', harnessLabel: 'Codex',
    where: 'here', place: 'Studio Mac',
    task: null, state: 'failed',
    started: agoMin(25), heard: agoMin(10), ended: { at: agoMin(10), how: 'failed' }, at: agoMin(10),
    out: false,
  });
  const failedOther = mkWorker('f-other', {
    lead: { scope: 'codex', machine: 'travel-1', computerKey: 'install:travel-1', computerName: 'Travel MacBook', here: false },
    harness: 'antigravity', harnessLabel: 'Antigravity',
    where: 'here', place: 'Travel MacBook',
    task: 'T-012', state: 'failed',
    started: agoMin(30), heard: agoMin(12), ended: { at: agoMin(12), how: 'failed' }, at: agoMin(12),
    out: false,
  });
  const failedHandedOff = mkWorker('f-handed', {
    harness: 'opencode', harnessLabel: 'OpenCode',
    where: 'here', place: 'Studio Mac',
    task: 'T-013', state: 'failed', handedOff: true,
    started: agoMin(40), heard: agoMin(15), ended: { at: agoMin(15), how: 'failed' }, at: agoMin(15),
    out: false,
  });
  const stoppedLocal = mkWorker('s-local', {
    harness: 'codex', harnessLabel: 'Codex',
    where: 'here', place: 'Studio Mac',
    task: 'T-014', state: 'stopped',
    started: agoMin(30), heard: agoMin(8), ended: { at: agoMin(8), how: 'stopped' }, at: agoMin(8),
    out: false,
  });
  const finishedLocal = mkWorker('d-local', {
    harness: 'codex', harnessLabel: 'Codex',
    where: 'here', place: 'Studio Mac',
    task: 'T-015', state: 'finished',
    started: agoMin(30), heard: agoMin(7), ended: { at: agoMin(7), how: 'finished' }, at: agoMin(7),
    out: false,
  });
  const openLocal = mkWorker('o-local', {
    harness: 'antigravity', harnessLabel: 'Antigravity',
    where: 'here', place: 'Studio Mac',
    task: 'T-016', state: 'started',
    started: agoMin(5), heard: agoMin(5), at: agoMin(5),
  });

  // Without cloud worker and without plans: crew is null, yet failed helpers still show at leader rows (and no dials/plans/open helpers)
  const pNoCrew = basePresence({
    workers: { items: [failedHere, failedHereNoTask, failedOther, failedHandedOff, stoppedLocal, finishedLocal, openLocal] },
    plans: [],
    room: {
      here: { state: 'fresh', word: 'Room for more', load: 2, cores: 10, memFreeGB: 16, memGB: 32, at: agoMin(0) },
      others: [{ key: 'install:travel-1', name: 'Travel MacBook', state: 'fresh', word: 'Busy', load: 8, cores: 8, memFreeGB: 6, memGB: 16, at: agoMin(1) }],
    },
  });
  const mNoCrew = WM.whoModel(pNoCrew, { now: NOW });
  const hNoCrew = WH.whoHtml(mNoCrew, {});
  const wNoCrew = words(hNoCrew);
  ok(mNoCrew.crew === null, '★ without cloud worker or plan, m.crew stays null');
  ok(!/hc-dial|hc-bat|hc-plans|hc-helpers|In the cloud/.test(hNoCrew), '★ without crew: no room dials, no plan strip, no open helpers');
  const ccChip = mNoCrew.chips.find((c) => c.id === 'claude-code');
  const travelCodex = mNoCrew.others.find((c) => c.key === 'install:travel-1').saves[0];
  ok(ccChip && Array.isArray(ccChip.failedHelpers) && ccChip.failedHelpers.length === 2
    && ccChip.failedHelpers[0].id === 'f-here' && ccChip.failedHelpers[1].id === 'f-here-notask',
    '★ leader on this computer holds its two non-handedOff failed helpers, newest first', ccChip && ccChip.failedHelpers);
  ok(travelCodex && Array.isArray(travelCodex.failedHelpers) && travelCodex.failedHelpers.length === 1 && travelCodex.failedHelpers[0].id === 'f-other',
    '★ leader on another computer holds its failed helper', travelCodex && travelCodex.failedHelpers);
  ok(hNoCrew.includes('data-hc-failed="f-here"') && hNoCrew.includes('data-k="error"') && hNoCrew.includes('kit-mk-error'),
    '★ failed helper renders error marker (markerShape error)');
  ok(/Antigravity T-008 · failed 6 min ago/.test(wNoCrew) && /Codex · failed 10 min ago/.test(wNoCrew) && /Antigravity T-012 · failed 12 min ago/.test(wNoCrew),
    '★ failed helpers render helper name, optional task id, and "failed N ago" readable to screen readers', wNoCrew);
  ok(!hNoCrew.includes('f-handed') && !/OpenCode/.test(wNoCrew), '★ handedOff failed helper is skipped');
  ok(!hNoCrew.includes('s-local') && !hNoCrew.includes('d-local') && !/T-014|T-015/.test(wNoCrew), '★ stopped and finished local helpers are unchanged (not shown)');

  // Cloud failed worker stays in cloud box and is NOT duplicated as a failed helper on the leader row
  const failedCloud = mkWorker('f-cloud', {
    harness: 'antigravity', harnessLabel: 'Antigravity',
    where: 'cloud', place: 'cloud',
    task: 'T-019', state: 'failed',
    started: agoMin(20), heard: agoMin(4), ended: { at: agoMin(4), how: 'failed' }, at: agoMin(4),
    out: false,
  });
  const mCloudFail = WM.whoModel(basePresence({ workers: { items: [failedCloud, failedHere] } }), { now: NOW });
  const hCloudFail = WH.whoHtml(mCloudFail, {});
  ok(mCloudFail.crew && mCloudFail.crew.cloud && mCloudFail.crew.cloud.workers.some((w) => w.id === 'f-cloud'),
    'cloud failed worker stays in the cloud box');
  ok(!hCloudFail.includes('data-hc-failed="f-cloud"') && hCloudFail.includes('data-hc-failed="f-here"'),
    '★ cloud failed worker is not duplicated under leader row while local failed helper is shown');

  // Map lines (whoLines / data-hw) are undisturbed by failed helpers
  const linesWithout = WM.whoLines(WM.whoModel(basePresence(), { now: NOW }));
  const linesWith = WM.whoLines(mNoCrew);
  ok(JSON.stringify(linesWith) === JSON.stringify(linesWithout), '★ whoLines is undisturbed by failed helpers');
  ok(!/data-hc-failed="[^"]*"[^>]*data-hw=/.test(hNoCrew), '★ failed helper element carries no data-hw attribute');

  // CSS: .hc-failed wraps and never cuts
  const css = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(/\.hc-failed-text\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/s.test(css)
    && !/\.hc-failed(?:-text)?\s*\{[^}]*text-overflow:\s*ellipsis/s.test(css),
    '★ CSS: failed helper line wraps and never cuts with ellipsis');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
