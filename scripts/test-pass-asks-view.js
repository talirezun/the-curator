#!/usr/bin/env node
/**
 * test-pass-asks-view.js — OFFLINE (v4.27.0): a cloud task waiting for the
 * owner's answer (page half).
 *
 *   §1 passView: W = 0 byte-identical snapshot (6 cases)
 *   §2 passView: every form of the line, closing-computer promise, place words,
 *      counts, absent id, finished & non-cloud precedence
 *   §3 passView: rows & order, calm, news, since, no url, hostile values
 *   §4 Home: askNeedRows, homeNeeds, homeLevels, uncheckedSources, needs-near,
 *      rendered Pro & Simple Home views
 *   §5 Not now & dot: one key and fingerprint on Home and Project, Not now on
 *      one page = put off on the other, new q wakes it, waits-for-you dot on/off
 *   §6 Project page (Pro & Simple): no blocked twin, merge stays, calm, no url,
 *      without-a-plan primary rule
 *   §7 pull-asker: mergeProjectsOf includes pass (with repository) and asks
 *   §9 what stands still without a question: no check in 3 hours, an order that no longer matches; an organisation
 *   §8 cloudAtWork, sentUntaken, aliveSentence, who-model & whoHtml words
 */
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';
import { NOW as PROJ_NOW, soloAnswer, savesAnswer } from './fixtures/panel-v420/world.mjs';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function navigate(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript,' + encodeURIComponent(STUB) + '", shortCircuit: true }; return n(s,c); }'));

const S = '../src/public/next/shared/';
const H = '../src/public/next/views/home/';
const P = '../src/public/next/views/projects/';

const [PV, RULE, PA, WFY, BD, HM, NN, HP, PL, WM, WP, PG, T, PN, PJ, OT, RM] = await Promise.all([
  import(S + 'pass-view.js'),
  import(S + 'needs-snooze-rule.js'),
  import(S + 'put-away.js'),
  import(S + 'waits-for-you.js'),
  import(S + 'bands.js'),
  import(H + 'model.js'),
  import(H + 'needs-near.js'),
  import(H + 'page.js'),
  import(H + 'pull-asker.js'),
  import(H + 'pictures/who-model.js'),
  import(H + 'pictures/who.js'),
  import(P + 'page.js'),
  import(P + 'tasks.js'),
  import(P + 'panel.js'),
  import(P + 'pictures/project.js'),
  import(P + 'pictures/over-time.js'),
  import(P + 'read-model.js'),
]);

PA.__setPutAway({ items: [], oks: [] });

let passed = 0;
let failed = 0;
function ok(cond, msg, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + msg);
  } else {
    failed++;
    console.log('  ✗ ' + msg);
    if (detail !== undefined) {
      console.log('      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900));
    }
  }
}
const section = (t) => console.log('\n' + t);

const doc = miniDocument();
const dom = (html) => { const el = doc.createElement('div'); el.innerHTML = html; return el; };
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const attrOf = (html, name) => {
  const m = new RegExp(name + '="([^"]*)"').exec(String(html));
  return m ? m[1] : null;
};

const CLOSE = 'You can close this computer.';
const SINCE_DATE = new Date(2026, 11, 30, 19, 44, 0);
const NOW = new Date(2026, 11, 30, 20, 0, 0).getTime();
const SINCE_ISO = SINCE_DATE.toISOString();
const OPENED_ISO = new Date(NOW - 5 * 60e3).toISOString();
const ago = (min) => new Date(NOW - min * 60e3).toISOString();
const mockClock = (iso) => {
  if (typeof iso !== 'string') return '';
  if (iso === SINCE_ISO) return '19:44';
  const m = /T(\d{2}:\d{2})/.exec(iso);
  return m ? m[1] : '';
};
const mockAge = (iso) => (iso === OPENED_ISO ? '5 min ago' : '');

// ═══════════════════════════════════════════════════════════════════════════
section('§1 passView: W = 0 byte-identical snapshot (6 cases)');
{
  const cases = [
    [
      'checked 1 cloud taken',
      { check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true }] } },
      '1 task in the cloud. You can close this computer.',
    ],
    [
      'checked 2 cloud untaken',
      { check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: false }, { id: 'T-002', place: 'cloud' }] } },
      '2 tasks sent to the cloud. You can close this computer.',
    ],
    [
      'checked mixed places',
      {
        check: {
          state: 'checked',
          tasks: [
            { id: 'T-001', place: 'cloud', taken: true },
            { id: 'T-002', place: 'here' },
            { id: 'T-003', place: 'not-taken' },
            { id: 'T-004', place: 'back' },
          ],
        },
      },
      '1 task in the cloud, 1 still here, 1 not taken yet, 1 finished.',
    ],
    [
      'checked 2 finished waiting',
      {
        check: { state: 'checked', tasks: [{ id: 'T-001', place: 'back' }, { id: 'T-002', place: 'back' }] },
        report: { items: [{ id: 'w1', task: 'T-001', place: 'cloud', open: true }, { id: 'w2', task: 'T-002', place: 'cloud', open: true }] },
      },
      '2 tasks finished in the cloud.',
    ],
    [
      'unchecked 1 cloud taken',
      { report: { items: [{ id: 'w1', task: 'T-001', place: 'cloud', takenAt: SINCE_ISO, open: true }] }, by: 'Claude' },
      'Claude says 1 task is in the cloud.',
    ],
    [
      'unchecked no-right 2 cloud untaken',
      {
        check: { state: 'unknown', why: 'no-right', tasks: [] },
        report: { items: [{ id: 'w1', task: 'T-001', place: 'cloud', open: true }, { id: 'w2', task: 'T-002', place: 'cloud', open: true }] },
        by: 'Claude',
      },
      'Claude says 2 tasks were sent to the cloud. ' + PV.NO_RIGHT,
    ],
  ];

  for (const [name, input, expected] of cases) {
    const v = PV.passView({ ...input, asks: [] });
    ok(v.line === expected && v.counts.asks === 0, 'W = 0 · ' + name, { got: v.line, want: expected, asks: v.counts.asks });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 passView: every form of the line, closing promise, place words, precedence');
{
  const ask = (id, more = {}) => ({ id, since: SINCE_ISO, pr: 42, url: 'https://github.com/acme/shop/pull/42', q: 'Keep old layout?', ...more });

  // Checked: W = C = 1
  const c11 = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true, since: SINCE_ISO }] },
    asks: [ask('T-001')],
    clock: mockClock,
  });
  ok(c11.line === '1 task in the cloud waits for your answer. ' + CLOSE, 'checked W=C=1 with promise', c11.line);
  ok(c11.counts.cloud === 1 && c11.counts.asks === 1, 'counts.cloud=1, counts.asks=1', c11.counts);
  ok(PV.placeWordsOf(c11, 'T-001') === 'in the cloud · waits for your answer', 'place words replace taken/sent', PV.placeWordsOf(c11, 'T-001'));

  // Checked: W = C = 1 untaken -> still "in the cloud", never "sent"
  const c11Untaken = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: false }] },
    asks: [ask('T-001')],
  });
  ok(c11Untaken.line === '1 task in the cloud waits for your answer. ' + CLOSE, 'checked W=C=1 untaken never says "sent"', c11Untaken.line);

  // Checked: W = C = 2
  const c22 = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true }, { id: 'T-002', place: 'cloud', taken: true }] },
    asks: [ask('T-001'), ask('T-002', { pr: 43, url: 'https://github.com/acme/shop/pull/43' })],
  });
  ok(c22.line === '2 tasks in the cloud wait for your answer. ' + CLOSE, 'checked W=C=2 plural with promise', c22.line);

  // Checked: W = 1 < C = 3
  const c13 = PV.passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'cloud', taken: true },
        { id: 'T-003', place: 'cloud', taken: false },
      ],
    },
    asks: [ask('T-001')],
  });
  ok(c13.line === '3 tasks in the cloud, 1 waits for your answer. ' + CLOSE, 'checked W=1, C=3 with promise', c13.line);

  // Checked: W = 2 < C = 3
  const c23 = PV.passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'cloud', taken: true },
        { id: 'T-003', place: 'cloud', taken: true },
      ],
    },
    asks: [ask('T-001'), ask('T-002')],
  });
  ok(c23.line === '3 tasks in the cloud, 2 wait for your answer. ' + CLOSE, 'checked W=2, C=3 with promise', c23.line);

  // Checked with rest (1 still here): NO closing promise
  const cWithRest = PV.passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'cloud', taken: true },
        { id: 'T-003', place: 'cloud', taken: true },
        { id: 'T-004', place: 'here' },
      ],
    },
    asks: [ask('T-001')],
  });
  ok(cWithRest.line === '3 tasks in the cloud, 1 waits for your answer, 1 still here.', 'checked W=1, C=3, 1 here: no promise', cWithRest.line);
  ok(!cWithRest.line.includes(CLOSE), 'no closing promise when a task is still here');

  // Not checked: W = C = 1, W = C = 2, W = 1 < C = 3, W = 2 < C = 3 + rest + NO_RIGHT
  const u11 = PV.passView({
    report: { items: [{ id: 'r1', task: 'T-001', place: 'cloud', open: true }] },
    asks: [ask('T-001')],
    by: 'Claude',
  });
  ok(u11.line === 'Claude says 1 task in the cloud waits for your answer.', 'unchecked W=C=1, no promise', u11.line);

  const u22 = PV.passView({
    report: { items: [{ id: 'r1', task: 'T-001', place: 'cloud', open: true }, { id: 'r2', task: 'T-002', place: 'cloud', open: true }] },
    asks: [ask('T-001'), ask('T-002')],
    by: 'Claude',
  });
  ok(u22.line === 'Claude says 2 tasks in the cloud wait for your answer.', 'unchecked W=C=2', u22.line);

  const u13 = PV.passView({
    report: {
      items: [
        { id: 'r1', task: 'T-001', place: 'cloud', open: true },
        { id: 'r2', task: 'T-002', place: 'cloud', open: true },
        { id: 'r3', task: 'T-003', place: 'cloud', open: true },
      ],
    },
    asks: [ask('T-001')],
    by: 'Claude',
  });
  ok(u13.line === 'Claude says 3 tasks are in the cloud, 1 waits for your answer.', 'unchecked W=1, C=3', u13.line);

  const uNoRight = PV.passView({
    check: { state: 'unknown', why: 'no-right', tasks: [] },
    report: {
      items: [
        { id: 'r1', task: 'T-001', place: 'cloud', open: true },
        { id: 'r2', task: 'T-002', place: 'cloud', open: true },
        { id: 'r3', task: 'T-003', place: 'cloud', open: true },
        { id: 'r4', task: 'T-004', place: 'not-sent', open: true },
      ],
    },
    asks: [ask('T-001'), ask('T-002')],
    by: 'Claude',
  });
  ok(
    uNoRight.line === 'Claude says 3 tasks are in the cloud, 2 wait for your answer, 1 still here. ' + PV.NO_RIGHT,
    'unchecked W=2, C=3, 1 still here + NO_RIGHT tail',
    uNoRight.line,
  );

  // Absent id in asks becomes a cloud place (source 'check', open true -> button 'back')
  const absent = PV.passView({
    check: { state: 'checked', tasks: [] },
    asks: [ask('T-009')],
  });
  ok(absent.places.get('T-009')?.place === 'cloud' && absent.button === 'back' && absent.counts.asks === 1 && absent.rows.length === 1,
    'absent id in asks becomes cloud place with open: true', absent);

  // Finished plan task in asks is ignored
  const fin = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true }] },
    tasks: [{ id: 'T-001', title: 'Done', state: 'merged' }, { id: 'T-002', title: 'Dropped', state: 'canceled' }],
    asks: [ask('T-001'), ask('T-002')],
  });
  ok(fin.counts.asks === 0 && fin.rows.length === 0 && !fin.places.has('T-001') && !fin.places.has('T-002'),
    'finished plan tasks in asks are ignored', fin);

  // Non-cloud place wins over asks (no asks row either)
  const nonCloud = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-001', place: 'here' }, { id: 'T-002', place: 'not-taken' }, { id: 'T-003', place: 'back' }] },
    asks: [ask('T-001'), ask('T-002'), ask('T-003')],
  });
  ok(nonCloud.counts.asks === 0 && nonCloud.places.get('T-001').place === 'here'
    && nonCloud.rows.every((r) => r.kind !== 'asks'),
    'non-cloud place wins over asks and emits no asks row', nonCloud.rows);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 passView: rows order, calm, news, since, no url, hostile values');
{
  const v = PV.passView({
    check: {
      state: 'checked',
      mainChanged: true,
      tasks: [
        { id: 'T-005', place: 'not-sent' },
        { id: 'T-004', place: 'not-taken' },
        { id: 'T-003', place: 'cloud', taken: true },
        { id: 'T-002', place: 'cloud', taken: true },
        { id: 'T-001', place: 'cloud', taken: true },
      ],
    },
    tasks: [
      { id: 'T-001', title: 'First', state: 'in-progress' },
      { id: 'T-002', title: 'Second', state: 'in-progress' },
      { id: 'T-003', title: 'Third', state: 'in-progress' },
      { id: 'T-004', title: 'Fourth', state: 'todo' },
      { id: 'T-005', title: 'Fifth', state: 'in-progress' },
    ],
    asks: [
      { id: 'T-003', since: null, pr: null, url: null, q: 'No url question' },
      { id: 'T-001', since: SINCE_ISO, pr: 42, url: 'https://github.com/acme/shop/pull/42', q: 'First question?' },
      { id: 'T-002', since: SINCE_ISO, pr: 43, url: 'https://github.com/acme/shop/pull/43', q: 'Opened question?', opened: { at: OPENED_ISO } },
      { id: 'T-006', since: SINCE_ISO, pr: 44, url: 'https://github.com/acme/shop/pull/44', q: 'New question?', news: true },
    ],
    clock: mockClock,
    age: mockAge,
  });

  const order = v.rows.map((r) => r.kind + ':' + r.id);
  ok(
    JSON.stringify(order) === JSON.stringify([
      'asks:T-001',
      'asks:T-002',
      'asks:T-003',
      'asks:T-006',
      'not-sent:T-005',
      'not-taken:T-004',
      'main:main',
    ]),
    'asks rows come before not-sent, not-taken, main, in task order then extras',
    order,
  );

  const [r1, r2, r3, r6] = v.rows;
  ok(r1.reason === 'T-001 waits for your answer' && r1.detail === 'In the cloud, since 19:44.' && r1.label === 'Open #42'
    && r1.url === 'https://github.com/acme/shop/pull/42' && r1.pr === 42 && r1.icon === 'cloud' && !r1.calm,
    'since ask row exact shape', r1);
  ok(r2.calm === true && r2.opened && r2.opened.at === OPENED_ISO
    && r2.detail === 'Opened 5 min ago, waiting for your answer.',
    'opened ask row sets calm: true and age detail', r2);
  ok(r3.detail === 'In the cloud.' && r3.label === 'Open on GitHub' && r3.url === null && r3.pr === null,
    'no since / no pr / no url ask row', r3);
  ok(r6.detail === 'Asked something new since you opened it.' && !r6.calm,
    'news ask row detail', r6);

  // Opened when age returns '' falls back to 'earlier'
  const vEarlier = PV.passView({
    asks: [{ id: 'T-010', since: null, pr: null, url: null, q: 'Q', opened: { at: '2026-12-30T10:00:00Z' } }],
    age: () => '',
  });
  ok(vEarlier.rows[0].detail === 'Opened earlier, waiting for your answer.', 'opened without age falls back to "earlier"', vEarlier.rows[0]);

  // Hostile values: javascript: URL, markup in id, object in q
  const hostile = PV.passView({
    asks: [
      { id: '<img src=x onerror=alert(1)>', since: SINCE_ISO, pr: 'bad', url: 'javascript:alert(1)', q: { evil: true } },
      { id: 'T-099', since: null, pr: 9, url: 'https://evil.example/pull/9', q: 'ok' },
    ],
    clock: () => { throw new Error('boom'); },
    age: () => { throw new Error('boom'); },
  });
  ok(
    hostile.rows.length === 2
      && hostile.rows[0].url === null
      && hostile.rows[0].pr === null
      && hostile.rows[0].q === ''
      && hostile.rows[0].reason === '<img src=x onerror=alert(1)> waits for your answer'
      && hostile.rows[0].detail === 'In the cloud.'
      && hostile.rows[1].url === null,
    'hostile values: javascript:/non-github URLs become null, object q becomes "", bad clock/age never throw',
    hostile.rows,
  );
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Home: askNeedRows, homeNeeds, homeLevels, uncheckedSources, Pro & Simple rendering');
{
  const wireAsk = (more = {}) => ({
    kind: 'asks',
    key: 'asks:work/shop-site:T-007',
    title: 'T-007 waits for your answer',
    detail: 'shop-site',
    domain: 'work',
    project: 'shop-site',
    task: 'T-007',
    since: SINCE_ISO,
    pr: 52,
    url: 'https://github.com/acme/shop-site/pull/52',
    q: 'Use blue or grey for the badge?',
    fix: { kind: 'asks', label: 'Open #52', target: { domain: 'work', project: 'shop-site', task: 'T-007', url: 'https://github.com/acme/shop-site/pull/52' } },
    ...more,
  });

  const rows = HM.askNeedRows([
    null,
    { kind: 'asks', project: 'p', task: 'T-001' },
    { kind: 'asks', domain: 'd', task: 'T-001' },
    { kind: 'asks', domain: 'd', project: 'p', task: 'T-1' },
    { kind: 'asks', domain: 'd', project: 'p', task: 'bad' },
    wireAsk(),
    wireAsk({ q: 'duplicate should be dropped' }),
  ], { now: NOW });
  ok(rows.length === 1 && rows[0].key === 'asks:work/shop-site:T-007'
    && rows[0].cls === 'asks' && rows[0].brain === 'agents' && rows[0].level === 'amber'
    && rows[0].question === true && rows[0].title === 'T-007 waits for your answer'
    && rows[0].detail === 'shop-site · since 19:44'
    && rows[0].fix.kind === 'asks' && rows[0].fix.label === 'Open #52'
    && rows[0].fix.target.url === 'https://github.com/acme/shop-site/pull/52',
    'askNeedRows drops invalid rows, deduplicates first-wins, builds exact row', rows[0]);

  const openedRow = HM.askNeedRows([wireAsk({ opened: { at: OPENED_ISO } })], { now: NOW })[0];
  ok(openedRow.calm === true && openedRow.detail === 'shop-site · Opened 5 min ago, waiting for your answer',
    'askNeedRows opened -> calm: true and age detail', openedRow);

  const newsRow = HM.askNeedRows([wireAsk({ news: true })], { now: NOW })[0];
  ok(!newsRow.calm && newsRow.detail === 'shop-site · Asked something new since you opened it',
    'askNeedRows news detail', newsRow);

  const noSinceRow = HM.askNeedRows([wireAsk({ since: null })], { now: NOW })[0];
  ok(noSinceRow.detail === 'shop-site', 'askNeedRows without since shows project only', noSinceRow.detail);

  const noUrlRow = HM.askNeedRows([wireAsk({ url: 'javascript:alert(1)', fix: { kind: 'asks', label: 'Open', target: { domain: 'work', project: 'shop-site', task: 'T-007', url: 'javascript:alert(1)' } } })], { now: NOW })[0];
  ok(noUrlRow.fix.kind === 'tasks' && noUrlRow.fix.label === HM.REVIEW
    && noUrlRow.fix.target.domain === 'work' && noUrlRow.fix.target.project === 'shop-site' && noUrlRow.fix.target.task === 'T-007'
    && !('url' in noUrlRow.fix.target),
    'askNeedRows without usable GitHub URL falls back to fix.kind "tasks" / REVIEW', noUrlRow.fix);

  // homeNeeds places asks between taskNeedRows and passNeedRows (and questions sort before non-questions)
  const mergeTaskRow = {
    kind: 'tasks', domain: 'work', project: 'alpha',
    tasks: [{ id: 'T-001', why: 'merge', title: 'Merge me' }],
    fix: { kind: 'tasks', label: 'Review…', target: { domain: 'work', project: 'alpha', task: 'T-001' } },
  };
  const passRow = {
    kind: 'pass', key: 'pass:work/beta', domain: 'work', project: 'beta', count: 2, since: SINCE_ISO, repository: 'acme/beta', hasPlan: true,
  };
  const needsPro = HM.homeNeeds({ taskNeeds: [passRow, wireAsk(), mergeTaskRow], split: true, now: NOW });
  ok(needsPro[0].cls === 'asks' && needsPro[0].primary === true && needsPro[1].cls === 'tasks' && needsPro[2].cls === 'pass',
    'homeNeeds puts non-calm asks first (question) and primary', needsPro.map((x) => [x.cls, x.primary]));

  // homeLevels: calm sorts last and counts as 0
  const lvActive = HM.homeLevels(needsPro, { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  ok(lvActive.badge === 3 && lvActive.amber[0].cls === 'asks', 'homeLevels counts non-calm asks in badge', { badge: lvActive.badge, first: lvActive.amber[0]?.cls });

  const needsCalm = HM.homeNeeds({ taskNeeds: [wireAsk({ opened: { at: OPENED_ISO } }), mergeTaskRow], split: true, now: NOW });
  const lvCalm = HM.homeLevels(needsCalm, { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  ok(lvCalm.badge === 1 && lvCalm.amber[lvCalm.amber.length - 1].cls === 'asks' && lvCalm.amber[lvCalm.amber.length - 1].calm === true,
    'homeLevels sorts calm asks last and counts it as 0', { badge: lvCalm.badge, order: lvCalm.amber.map((x) => [x.cls, !!x.calm]) });

  // uncheckedSources: project with an asks row is not counted as unchecked
  const unc = HM.uncheckedSources({
    projects: [{ domain: 'work', project: 'shop-site', needs: null, savedAnywhere: true }],
    taskNeeds: [wireAsk()],
    now: NOW,
  });
  ok(unc.agents === 0, 'uncheckedSources excludes project with an asks row', unc);

  // needs-near.js: icon, fixButton attrs, has-sub, Pro and Simple rendered views
  const askItemRow = lvActive.amber[0];
  ok(NN.needIcon(askItemRow) === 'cloud', 'needIcon(asks) is "cloud"');
  const btn = NN.fixButton(askItemRow);
  ok(
    attrOf(btn, 'data-hm-act') === 'asks'
      && attrOf(btn, 'data-hm-domain') === 'work'
      && attrOf(btn, 'data-hm-project') === 'shop-site'
      && attrOf(btn, 'data-hm-task') === 'T-007'
      && attrOf(btn, 'data-hm-href') === 'https://github.com/acme/shop-site/pull/52'
      && btn.includes('data-icon="ext"'),
    'fixButton(asks) has exact data-hm-* attrs and ext icon',
    btn,
  );

  const proHtml = NN.needsNearHtml({ levels: lvActive, unchecked: {}, missing: [] }, { more: false }, { fmtDay: (iso) => HM.fmtBackDay(iso, NOW) });
  ok(
    words(proHtml).includes('T-007 waits for your answer')
      && words(proHtml).includes('shop-site · since 19:44')
      && proHtml.includes('has-sub')
      && proHtml.includes('data-icon="cloud"')
      && proHtml.includes('data-hm-act="asks"'),
    'Pro needsNearHtml renders asks row with sub line, cloud icon, and ask button',
  );

  const simpleLv = HM.homeLevels(HM.homeNeeds({ taskNeeds: [wireAsk()], split: false, now: NOW }), { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  const simpleHtml = HP.homePageHtml({ loading: false, levels: simpleLv, put: simpleLv.put, unchecked: {}, missing: [], presence: null, sentence: '', ask: null, carry: [], hello: false, first: false, folder: '~/Curator', note: null });
  ok(
    words(simpleHtml).includes('T-007 waits for your answer')
      && words(simpleHtml).includes('shop-site · since 19:44')
      && simpleHtml.includes('data-hm-act="asks"')
      && simpleHtml.includes('data-put-away='),
    'Simple homePageHtml renders identical asks wording, button and Not now',
  );

  // Calm asks renders data-state="off" and secondary button
  const calmHtml = NN.needsNearHtml({ levels: lvCalm, unchecked: {}, missing: [] }, { more: false }, { fmtDay: (iso) => HM.fmtBackDay(iso, NOW) });
  const calmLi = /<li[^>]*data-need="asks:work\/shop-site:T-007"[^>]*>/.exec(calmHtml)?.[0] || '';
  ok(attrOf(calmLi, 'data-state') === 'off', 'calm asks row renders data-state="off" on Home', calmLi);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 One key & fingerprint across Home and Project, Not now sync, new q wakes it, dot on/off');
{
  const q1 = 'Use blue or grey?';
  const q2 = 'Use blue, grey or green?';
  const homeRow = HM.askNeedRows([{
    kind: 'asks', domain: 'work', project: 'shop-site', task: 'T-007',
    since: SINCE_ISO, pr: 52, url: 'https://github.com/acme/shop-site/pull/52', q: q1,
  }], { now: NOW })[0];

  const homeSnooze = HM.snoozeItemOf(homeRow);
  const projSnooze = RULE.askItem('work', 'shop-site', 'T-007', q1);
  ok(
    homeSnooze.key === projSnooze.key
      && RULE.fingerprintOf(homeSnooze) === RULE.fingerprintOf(projSnooze)
      && RULE.isSnoozable(homeSnooze.key)
      && RULE.isSerious(homeSnooze.key),
    'Home and Project share one key and one fingerprint (serious, 1 day)',
    { homeSnooze, projSnooze },
  );

  // Put off with Not now using Project's key -> snoozed on Home AND Project
  const entry = {
    key: projSnooze.key,
    until: new Date(NOW + RULE.SERIOUS_MS).toISOString(),
    fingerprint: RULE.fingerprintOf(projSnooze),
  };
  PA.__setPutAway({ items: [entry], oks: [] });
  const lvPut = HM.homeLevels([homeRow], { known: true, items: [] }, { rule: RULE, items: [entry], now: NOW });
  ok(
    lvPut.amber.length === 0 && lvPut.put.length === 1 && lvPut.badge === 1
      && PA.putOffUntil(projSnooze, NOW) === entry.until,
    'Not now on one page puts it off on the other (serious stays in badge)',
    { amber: lvPut.amber.length, put: lvPut.put.length, badge: lvPut.badge },
  );

  // New q wakes it up immediately on BOTH pages
  const homeRowNewQ = HM.askNeedRows([{
    kind: 'asks', domain: 'work', project: 'shop-site', task: 'T-007',
    since: SINCE_ISO, pr: 52, url: 'https://github.com/acme/shop-site/pull/52', q: q2,
  }], { now: NOW })[0];
  const projSnoozeNewQ = RULE.askItem('work', 'shop-site', 'T-007', q2);
  const lvWoke = HM.homeLevels([homeRowNewQ], { known: true, items: [] }, { rule: RULE, items: [entry], now: NOW });
  ok(
    lvWoke.amber.length === 1 && lvWoke.put.length === 0 && PA.putOffUntil(projSnoozeNewQ, NOW) === null,
    'a new question wakes the row on both Home and Project',
    { amber: lvWoke.amber.length, projUntil: PA.putOffUntil(projSnoozeNewQ, NOW) },
  );
  PA.__setPutAway({ items: [], oks: [] });

  // waits-for-you dot
  ok(
    WFY.needKind(homeRow) === 'question'
      && WFY.waitsForYou(homeRow) === true
      && WFY.waitsForYou({ ...homeRow, calm: true }) === false,
    'waits-for-you: needKind is "question", dot on when active, off when calm',
    { kind: WFY.needKind(homeRow), active: WFY.waitsForYou(homeRow), calm: WFY.waitsForYou({ ...homeRow, calm: true }) },
  );
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 Project page (Pro & Simple): no blocked twin, merge stays, calm, no url, no-plan primary');
{
  const resp = soloAnswer('approved'); // T-002 is a merge need
  const t4 = resp.tasks.find((t) => t.id === 'T-004');
  t4.state = 'blocked';
  t4.needsYou = 'blocked';
  t4.reportNote = 'Keep old print styles?';
  resp.needsYou = ['T-004', 'T-002'];

  const LAST = { by: 'Codex · Mac mini', text: '## Where things stand\n\nWorking.\n', headline: 'Working', targetId: 'mem-ws-active' };
  const FOOT = { canContinue: 'Which agent can continue here: 2 of 2', howMuch: 'How much they read: 2% of their memory' };
  const SS = { meter: { layers: [{ key: 'brief', tokens: 1200 }] }, window: { tokens: 200000 } };
  const side = { width: 980, now: PROJ_NOW, isHere: (x) => /macbook/.test(x), hereName: 'MacBook Pro', machineName: (m) => (/mini|^m$/.test(m) ? 'Mac mini' : m) };
  const proInput = (panel) => ({
    tab: 'now', now: PROJ_NOW, mono: 'CX', lastAt: new Date(PROJ_NOW - 180e3).toISOString(), lastLive: false,
    picks: [], checking: false,
    agents: { machineWord: 'computer', hereName: 'MacBook Pro', state: 'ok', grid: null, files: [], skills: [] },
    reading: { ss: SS, picture: RM.pictureModel({ ss: SS, now: PROJ_NOW }), read: { domain: 'work', brief: { present: true, text: 'x' }, foundations: { documents: [] } } },
    time: { model: OT.overTimeModel(panel, { ...side, saves: savesAnswer('day') }), days: 7 },
    older: 0, travel: null, live: null,
  });

  const pvAsk = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    tasks: resp.tasks,
    asks: [{ id: 'T-004', since: SINCE_ISO, pr: 54, url: 'https://github.com/acme/ticket-search/pull/54', q: 'Keep old print styles?' }],
    clock: mockClock,
    age: mockAge,
  });

  const tm = T.tasksModel(resp, { now: PROJ_NOW, domain: 'work', project: 'ticket-search', pass: pvAsk });
  for (const n of tm.needs) {
    if (n.kind === 'asks') n.putItem = RULE.askItem('work', 'ticket-search', n.id, n.q || '');
  }
  ok(
    tm.needs.filter((n) => n.id === 'T-004').length === 1
      && tm.needs[0].kind === 'asks'
      && tm.needs[0].dom === 'asks-T-004'
      && tm.needs[0].fix.act === 'ask-open'
      && tm.needs[0].fix.icon === 'ext'
      && tm.needs.some((n) => n.id === 'T-002' && n.kind === 'merge'),
    'tasksModel: asks row replaces blocked twin for T-004 while merge T-002 stays',
    tm.needs.map((n) => [n.kind, n.id]),
  );

  // An order that no longer matches is one matter too: its agent may have reported "blocked".
  const pvOrder = PV.passView({ check: { state: 'checked', tasks: [{ id: 'T-004', place: 'not-taken', order: true }] }, tasks: resp.tasks, stuck: [{ id: 'T-004', what: 'order', pr: 54 }] });
  const tmo = T.tasksModel(resp, { now: PROJ_NOW, domain: 'work', project: 'ticket-search', pass: pvOrder }).needs.filter((n) => n.id === 'T-004');
  ok(tmo.length === 1 && tmo[0].passKind === 'order' && tmo[0].bare === true, 'tasksModel: a changed order is one row, without its blocked twin', tmo.map((n) => [n.kind, n.id]));

  const panel = { resp, now: PROJ_NOW, held: {}, past: null, band: null, since: null, keptFrom: null, cantWork: new Set(), pass: pvAsk };
  const pm = PN.panelModel(resp, tm, { now: PROJ_NOW, pass: pvAsk });
  const basePage = {
    title: 'ticket-search', domain: 'work', project: 'ticket-search',
    sentence: 'Orchestrated: one agent plans, 2 build.', menuHtml: '<button type="button">···</button>',
    red: [], needs: [], last: LAST, foot: FOOT, tasks: tm, panel, pass: { button: pvAsk.button, line: pvAsk.line },
  };
  const simpleHtml = PG.projectPage(basePage);
  const proHtml = PG.projectPage({ ...basePage, pro: (mm) => PJ.body(mm, proInput(pm)) });
  for (const [mode, html] of [['Simple', simpleHtml], ['Pro', proHtml]]) {
    const d = dom(html);
    const items = [...d.querySelectorAll('.kit-home-need')];
    const first = items[0];
    ok(
      items.length === 2
        && /T-004 waits for your answer/.test(words(first.innerHTML))
        && first.innerHTML.includes('data-prj-act="ask-open"')
        && first.innerHTML.includes('data-href="https://github.com/acme/ticket-search/pull/54"')
        && first.innerHTML.includes('data-icon="cloud"')
        && !!first.querySelector('.btn-primary')
        && BD.primaryCount(html) === 1,
      mode + ' · project page renders asks row as primary with ask-open, cloud icon, and merge second', [items.length, words(first.innerHTML), first.innerHTML, BD.primaryCount(html)],
    );
  }

  // Calm asks row: merge under it gets primary, calm row not counted in Pro tab count
  const pvCalm = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    tasks: resp.tasks,
    asks: [{ id: 'T-004', since: SINCE_ISO, pr: 54, url: 'https://github.com/acme/ticket-search/pull/54', q: 'Keep old print styles?', opened: { at: OPENED_ISO } }],
    clock: mockClock,
    age: mockAge,
  });
  const tmCalm = T.tasksModel(resp, { now: PROJ_NOW, domain: 'work', project: 'ticket-search', pass: pvCalm });
  for (const n of tmCalm.needs) if (n.kind === 'asks') n.putItem = RULE.askItem('work', 'ticket-search', n.id, n.q || '');
  const htmlCalm = PG.projectPage({ ...basePage, tasks: tmCalm, panel: { ...panel, pass: pvCalm } });
  const calmItems = [...dom(htmlCalm).querySelectorAll('.kit-home-need')];
  const tabsCalm = PJ.tabItems({ tasks: tmCalm, needs: [], red: [] }, proInput(PN.panelModel(resp, tmCalm, { now: PROJ_NOW, pass: pvCalm })));
  ok(
    calmItems[0].getAttribute('data-state') === 'off'
      && !calmItems[0].querySelector('.btn-primary')
      && !!calmItems[1].querySelector('.btn-primary')
      && tabsCalm[0].need === 1,
    'calm asks row on project page is off, yields primary to merge, and is excluded from count',
    { tabNeed: tabsCalm[0].need },
  );

  // Without a url -> bare: true
  const pvNoUrl = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    tasks: resp.tasks,
    asks: [{ id: 'T-004', since: null, pr: null, url: null, q: 'No url' }],
  });
  const tmNoUrl = T.tasksModel(resp, { now: PROJ_NOW, domain: 'work', project: 'ticket-search', pass: pvNoUrl });
  for (const n of tmNoUrl.needs) if (n.kind === 'asks') n.putItem = RULE.askItem('work', 'ticket-search', n.id, n.q || '');
  ok(tmNoUrl.needs[0].bare === true && BD.primaryCount(PG.projectPage({ ...basePage, tasks: tmNoUrl, panel: { ...panel, pass: pvNoUrl } })) === 1,
    'asks row without url becomes bare: true and renders cleanly');

  // Project without a plan (tasks: null): asks row in m.needs is primary only if nothing else is; calm is never primary
  const noPlanAsk = {
    id: 'pass:asks:T-009', kind: 'asks', reason: 'T-009 waits for your answer', detail: 'In the cloud.',
    icon: 'cloud',
    fix: { label: 'Open #9', icon: 'ext', attrs: { 'data-prj-act': 'ask-open', 'data-task': 'T-009', 'data-href': 'https://github.com/acme/shop/pull/9' } },
    putItem: RULE.askItem('work', 'shop', 'T-009', 'Q'),
  };
  const noPlanSolo = PG.projectPage({ title: 'shop', domain: 'work', project: 'shop', sentence: 'Ready.', menuHtml: '', red: [], needs: [noPlanAsk], last: LAST, foot: FOOT });
  const noPlanWithRed = PG.projectPage({
    title: 'shop', domain: 'work', project: 'shop', sentence: 'Ready.', menuHtml: '',
    red: [{ id: 'red:cc', reason: 'Claude Code can’t connect', detail: 'Fix', fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{}' } } }],
    needs: [noPlanAsk], last: LAST, foot: FOOT,
  });
  const noPlanCalm = PG.projectPage({ title: 'shop', domain: 'work', project: 'shop', sentence: 'Ready.', menuHtml: '', red: [], needs: [{ ...noPlanAsk, calm: true }], last: LAST, foot: FOOT });
  ok(
    BD.primaryCount(noPlanSolo) === 1
      && !!dom(noPlanSolo).querySelector('#prj-need-pass-asks-T-009.btn-primary')
      && BD.primaryCount(noPlanWithRed) === 1
      && !dom(noPlanWithRed).querySelector('#prj-need-pass-asks-T-009.btn-primary')
      && BD.primaryCount(noPlanCalm) === 0
      && dom(noPlanCalm).querySelector('.kit-home-need').getAttribute('data-state') === 'off',
    'project without a plan: asks row is primary only when nothing else is, and calm is off and never primary',
  );
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 pull-asker: mergeProjectsOf');
{
  const list = PL.mergeProjectsOf([
    { kind: 'pass', domain: 'work', project: 'no-repo', repository: null, count: 1 },
    { kind: 'pass', domain: 'work', project: 'cloud-a', repository: 'acme/cloud-a', count: 2 },
    { kind: 'asks', domain: 'work', project: 'asks-b', task: 'T-001' },
    { kind: 'tasks', domain: 'work', project: 'merge-c', tasks: [{ id: 'T-002', why: 'merge', pr: true }] },
    { kind: 'pass', domain: 'work', project: 'merge-c', repository: 'acme/merge-c', count: 1 },
    { kind: 'asks', domain: 'work', project: 'cloud-a', task: 'T-003' },
  ]);
  ok(
    JSON.stringify(list.map((x) => x.key)) === JSON.stringify(['work/merge-c', 'work/cloud-a', 'work/asks-b']),
    'mergeProjectsOf puts merge PR projects first, then pass (with repository) and asks, deduplicated',
    list,
  );
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 cloudAtWork, sentUntaken, aliveSentence, who-model & whoHtml');
{
  ok(
    WM.PRESENCE_WORDS.workerAsks === 'waits for your answer'
      && WM.PRESENCE_WORDS.placeCloudAsks === 'in the cloud · waits for your answer',
    'PRESENCE_WORDS holds both waiting-for-answer strings',
    [WM.PRESENCE_WORDS.workerAsks, WM.PRESENCE_WORDS.placeCloudAsks],
  );

  const p = {
    ok: true,
    now: ago(0),
    thisComputer: { name: 'MacBook Pro' },
    hereIdle: [],
    events: [],
    lane: { on: true, trouble: null, sentAt: ago(2), checkedAt: ago(1), arrivedAt: ago(4), backupConnected: true },
    here: [
      {
        id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: false,
        lastUsedAt: ago(1), lastSavedAt: ago(1),
        project: { domain: 'work', project: 'shop-site' }, agent: 'claude-code/mbp', role: null,
        task: { id: 'T-001', title: 'Checkout button', state: 'in-progress', project: 'shop-site' },
      },
      {
        id: 'codex', label: 'Codex', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: false,
        lastUsedAt: ago(1), lastSavedAt: ago(1),
        project: { domain: 'work', project: 'shop-site' }, agent: 'codex/mbp', role: null,
        task: { id: 'T-002', title: 'Cart totals', state: 'in-progress', project: 'shop-site' },
      },
    ],
    others: [],
    people: [],
    workers: {
      items: [
        { id: 'w1', harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', state: 'works', started: ago(10), heard: ago(1), pass: true, taken: ago(9), asks: true, domain: 'work', project: 'shop-site', task: 'T-001', taskTitle: 'Checkout button' },
        { id: 'w2', harness: 'codex', harnessLabel: 'Codex', where: 'cloud', state: 'works', started: ago(10), heard: ago(1), pass: true, taken: ago(9), domain: 'work', project: 'shop-site', task: 'T-002', taskTitle: 'Cart totals' },
        { id: 'w3', harness: 'cursor', harnessLabel: 'Cursor', where: 'cloud', state: 'finished', ended: { at: ago(2) }, asks: true, domain: 'work', project: 'shop-site', task: 'T-003', taskTitle: 'Finished ask' },
      ],
    },
  };

  // cloudAtWork excludes asks: true (w1), counts w2 only -> 1
  ok(HM.cloudAtWork(p, NOW) === 1, 'cloudAtWork excludes asks: true worker', HM.cloudAtWork(p, NOW));

  // sentUntaken is true for T-001 (asks: true) and false for T-002 (taken, not asking)
  ok(
    HM.sentUntaken(p, { id: 'T-001', project: 'shop-site' }) === true
      && HM.sentUntaken(p, { id: 'T-002', project: 'shop-site' }) === false,
    'sentUntaken is true for asks: true even when taken',
  );

  // aliveSentence counts only the 1 working agent (T-002), not the waiting one (T-001)
  const pmHome = HM.presenceModel(p, { now: NOW });
  const wm = WM.whoModel(p, { now: NOW });
  ok(
    /^One agent is working/.test(HM.aliveSentence(pmHome) || '')
      && /^One agent is working/.test(HM.aliveSentence(wm) || ''),
    'aliveSentence excludes waiting cloud task in both presenceModel and whoModel',
    [HM.aliveSentence(pmHome), HM.aliveSentence(wm)],
  );

  // whoModel: cloud worker w1 says "waits for your answer", kind 'waiting', not still; ended w3 does not
  const w1 = wm.crew.cloud.workers.find((w) => w.id === 'w1');
  const w3 = wm.crew.cloud.workers.find((w) => w.id === 'w3');
  ok(
    w1 && w1.word === 'waits for your answer' && w1.task.kind === 'waiting' && w1.still === false
      && w3 && w3.word !== 'waits for your answer',
    'whoModel cloud worker display: open asks -> "waits for your answer", kind waiting, still false; ended ignored',
    { w1, w3 },
  );

  // Agent row whose task is in the cloud and waits -> "in the cloud · waits for your answer", untaken: true
  const ccChip = wm.chips.find((c) => c.id === 'claude-code');
  const cxChip = wm.chips.find((c) => c.id === 'codex');
  ok(
    ccChip.task.word === 'in the cloud · waits for your answer' && ccChip.task.untaken === true
      && cxChip.task.word === 'in the cloud' && !cxChip.task.untaken,
    'whoModel agent row shows "in the cloud · waits for your answer" and untaken: true',
    { cc: ccChip.task, cx: cxChip.task },
  );

  const whoMarkup = WP.whoHtml(wm, {});
  ok(
    // v4.27.0 (owner, 1 January 2027): the task and its question stand once, in the cloud box.
    words(whoMarkup).split('waits for your answer').length === 2
      && whoMarkup.includes('data-hw-say="Claude Code · T-001 · waits for your answer"')
      && whoMarkup.split('data-task="T-001"').length === 2 && whoMarkup.includes('data-hm-task="T-001"'),
    'rendered whoHtml says once that T-001 waits for your answer, in the cloud box; the card still opens it',
    words(whoMarkup),
  );
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 no check came, the order does not match, a repository of an organisation');
{
  const NOW = Date.now(); const at = new Date(NOW - 4 * 3600e3).toISOString();
  const tasks = [{ id: 'T-003', title: 'Basket', state: 'in-progress' }, { id: 'T-004', title: 'Price list', state: 'in-progress' }];
  const check = (over = {}) => ({ state: 'checked', checkedAt: at, mainChanged: false, tasks: [{ id: 'T-003', place: 'cloud', taken: true, since: at, pr: 13 }, { id: 'T-004', place: 'cloud', taken: true, since: at, pr: 14, ...over }] });
  const plain = PV.passView({ check: check(), tasks, by: 'Claude' });
  const late = PV.passView({ check: check({ unchecked: true }), stuck: [{ id: 'T-004', what: 'unchecked', pr: 14 }], tasks, by: 'Claude' });
  ok(late.line === plain.line && /You can close this computer\.$/.test(late.line) && late.button === 'back', 'no check came: the line stays as it was, nothing runs here', late.line);
  ok(plain.rows.length === 0 && late.rows.length === 1 && late.rows[0].kind === 'not-checked' && late.rows[0].reason === 'T-004 Price list was not checked' && late.rows[0].detail === PV.NOT_CHECKED, 'one row, of the kind of "was not taken"', late.rows);
  const order = PV.passView({ check: check({ place: 'not-taken', order: true }), stuck: [{ id: 'T-004', what: 'order', pr: 14 }], tasks, by: 'Claude' });
  ok(order.rows.length === 1 && order.rows[0].kind === 'order' && order.rows[0].reason === 'T-004 Price list was not taken' && order.rows[0].detail === PV.ORDER_CHANGED && !/answer/.test(JSON.stringify([order.line, order.rows, [...order.places]])), 'the order does not match: the row says what to do and no word of an answer', order.rows);
  ok(order.line === '1 task in the cloud, 1 not taken yet.', 'and no promise about closing the computer', order.line);
  const old = PV.passView({ check: { state: 'unknown', why: 'old' }, report: { by: 'Claude', items: [{ id: 'w4', task: 'T-004', place: 'cloud', sentAt: at, open: true }] }, stuck: [{ id: 'T-004', what: 'order' }], tasks });
  ok(old.rows.length === 1 && old.rows[0].kind === 'order', 'GitHub silent since: the row stands on the last complete look', old.rows);
  ok(['back', 'here'].every((place) => PV.passView({ check: check({ place }), stuck: [{ id: 'T-004', what: 'order' }], tasks }).rows.length === 0)
    && PV.passView({ check: check({ place: 'back' }), stuck: [{ id: 'T-004', what: 'unchecked' }], tasks }).rows.length === 0
    && PV.passView({ check: check(), stuck: [{ id: 'T-004', what: 'unchecked' }], tasks: [tasks[0], { ...tasks[1], state: 'merged' }] }).rows.length === 0
    && PV.passView({ check: check(), stuck: [{ id: 'T-004', what: '<b>' }, null, 7, { id: '' }], tasks }).rows.length === 0, 'back, merged or nonsense: no row');
  const org = PV.passView({ check: { state: 'unknown', why: 'organisation' }, report: { by: 'Claude', items: [{ id: 'w4', task: 'T-004', place: 'cloud', sentAt: at, open: true }] }, tasks });
  ok(org.line === 'Claude says 1 task was sent to the cloud. ' + PV.NO_ORGANISATION && !/close this computer/.test(org.line), 'a repository of an organisation: said behind the agent\'s word, no promise', org.line);
  ok(PV.passView({ check: { state: 'unknown', why: 'organisation' }, tasks }).line === PV.NO_ORGANISATION && PV.passView({ check: { state: 'unknown', why: 'offline' }, tasks }).line === '', 'and also before an agent has reported');

  const row = (what, id = 'T-004') => ({ kind: 'stuck', key: 'stuck:work/shop-site:' + id, domain: 'work', project: 'shop-site', task: id, what });
  const h = HM.stuckNeedRows([row('unchecked'), row('unchecked'), row('order', 'T-005'), row('else', 'T-006'), { ...row('order'), task: '<b>' }, null]);
  ok(h.length === 2 && h[0].title === 'T-004 was not checked' && h[0].detail === 'shop-site · ' + PV.NOT_CHECKED && h[1].title === 'T-005 was not taken' && h[1].detail === 'shop-site · ' + PV.ORDER_CHANGED, 'Home: one row for each task, with what to do', h);
  ok(HM.homeNeeds({ now: NOW, domains: [], projects: [], taskNeeds: [row('unchecked')] }).some((x) => x.key === 'stuck:work/shop-site:T-004' && x.level === 'amber'), 'Home: it is among the needs');
  ok(h[0].item.key === RULE.notSentItem('work', 'shop-site', 'T-004', 'not-checked').key && h[1].item.key === RULE.notSentItem('work', 'shop-site', 'T-005', 'order').key, 'Not now on Home is Not now on the project\'s page: one key', h.map((x) => x.item));
  ok(WFY.needKind(h[0]) === 'pass' && !WFY.waitsForYou(h[0]) && WFY.waitsForYou(h[1]), 'the dot: a late check is taken over by itself and lights none; an order to send again does');
  ok(PL.mergeProjectsOf([row('unchecked')]).length === 1, 'Pro\'s Home goes on asking GitHub about that project');
  const near = NN.needsNearHtml({ levels: { red: [], amber: [h[0]], grey: [], badge: 1 }, put: [] }, { more: false, key: '' }, {});
  { const nl = NN.nearOf({ red: [], amber: [{ key: 'a', cls: 'setup' }, { key: 'b', cls: 'setup' }, { key: 'c', cls: 'pass', pass: true }, { key: 'm', merge: true }, h[0]], grey: [], put: [] }); ok(nl.near.map((x) => x.key).slice(0, 2).join() === 'm,' + h[0].key, 'Home: it stands in sight, after a merge and before what Setup asks and the work to bring back', nl.near.map((x) => x.key)); }
  ok(/T-004 was not checked/.test(near) && /Run now/.test(near) && /Review…/.test(near), 'drawn on Home, with its press', words(near));
}

PA.__setPutAway(null);
console.log(`\n${failed ? '✗' : '✓'} test-pass-asks-view: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
