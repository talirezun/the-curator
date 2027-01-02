#!/usr/bin/env node
/**
 * test-project-pass.js — OFFLINE (v4.27.0): THE PROJECT PAGE'S PART OF "TAKE IT TO THE CLOUD".
 *
 * Drives the REAL view builders (projectPage, tasksModel, panelModel, tasksPanel, whoBuildsHtml,
 * pictures/project.js, shared/bands.js, shared/pass-view.js) in Simple and Pro over invented data:
 *   §1 the button in its three states (nothing sent, sent, one not sent): one button, no primary taken
 *   §2 the status line in its forms, and no "You can close this computer" without a check
 *   §3 the grey place words in both pictures (Simple & Pro) and on a 13-task board, and nothing else changed
 *   §4 the row of a failed task: first in Needs you, cloud icon, only Not now, merge under it keeps primary
 *   §5 an earlier moment (past) shows no place
 */
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { NOW, soloAnswer, savesAnswer } from './fixtures/panel-v420/world.mjs';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function navigate(){}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript,' + encodeURIComponent(STUB) + '", shortCircuit: true }; return n(s,c); }'));

const V = '../src/public/next/views/projects/';
const S = '../src/public/next/shared/';
const [PG, T, PN, B, PJ, OT, RM, PV, BD, PA, SN] = await Promise.all([
  import(V + 'page.js'),
  import(V + 'tasks.js'),
  import(V + 'panel.js'),
  import(V + 'pictures/builds.js'),
  import(V + 'pictures/project.js'),
  import(V + 'pictures/over-time.js'),
  import(V + 'read-model.js'),
  import(S + 'pass-view.js'),
  import(S + 'bands.js'),
  import(S + 'put-away.js'),
  import(S + 'needs-snooze-rule.js'),
]);

let passed = 0;
let failed = 0;
const ok = (c, m, d) => {
  if (c) {
    passed++;
    console.log('  ✓ ' + m);
  } else {
    failed++;
    console.log('  ✗ ' + m);
    if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200));
  }
};
const section = (t) => console.log('\n' + t);

const doc = miniDocument();
const dom = (html) => { const el = doc.createElement('div'); el.innerHTML = html; return el; };
const words = (x) => (typeof x === 'string' ? dom(x) : x).textContent.replace(/\s+/g, ' ').trim();
const count = (h, re) => (String(h).match(re) || []).length;

// Enable Not now rendering for bare rows in offline tests.
PA.__setPutAway({ items: [], oks: [] });

const TAKEN_ISO = new Date(2027, 0, 14, 19, 44).toISOString();
const clock = (iso) => (iso === TAKEN_ISO ? '19:44' : '19:30');

const LAST = {
  by: 'Codex · Mac mini',
  text: '## Where things stand\n\nSearch index works locally.\n\n## Next steps\n\n- finish print view\n',
  headline: 'Index ready',
  targetId: 'mem-ws-active',
};
const FOOT = { canContinue: 'Which agent can continue here: 2 of 2', howMuch: 'How much they read: 2% of their memory' };
const SS = {
  meter: { layers: [{ key: 'brief', tokens: 1200 }, { key: 'handoff', tokens: 800 }] },
  window: { tokens: 200000 },
};
const side = { width: 980, now: NOW, isHere: (x) => /macbook/.test(x), hereName: 'MacBook Pro', machineName: (m) => (/mini|^m$/.test(m) ? 'Mac mini' : m) };

function proInput(panel = null, o = {}) {
  return {
    tab: 'now',
    now: NOW,
    mono: 'CX',
    lastAt: new Date(NOW - 180e3).toISOString(),
    lastLive: false,
    picks: [],
    checking: false,
    agents: { machineWord: 'computer', hereName: 'MacBook Pro', state: 'ok', grid: null, files: [], skills: [] },
    reading: { ss: SS, picture: RM.pictureModel({ ss: SS, now: NOW }), read: { domain: 'work', brief: { present: true, text: 'x' }, foundations: { documents: [] } } },
    time: { model: OT.overTimeModel(panel, { ...side, saves: savesAnswer('day') }), days: 7 },
    older: 0,
    travel: null,
    live: null,
    ...o,
  };
}

function attachPutItems(tasksModel) {
  for (const n of tasksModel.needs) {
    if (n.kind === 'pass') {
      n.putItem = { key: 'not-sent:' + SN.keyId('work/ticket-search:' + n.id), word: String(n.passKind || '') };
    }
  }
  return tasksModel;
}

function renderBoth(m, panelForPro = null) {
  const base = {
    title: 'ticket-search',
    domain: 'work',
    project: 'ticket-search',
    sentence: 'Orchestrated: one agent plans, 2 build.',
    menuHtml: '<button type="button">···</button>',
    red: [],
    needs: [],
    last: LAST,
    foot: FOOT,
    ...m,
  };
  const simple = PG.projectPage(base);
  const pro = PG.projectPage({ ...base, pro: (mm) => PJ.body(mm, proInput(panelForPro)) });
  return { simple, pro };
}

function makePlan(resp, pass = null) {
  const tasks = attachPutItems(T.tasksModel(resp, { now: NOW, domain: 'work', project: 'ticket-search', pass }));
  const panel = { resp, now: NOW, held: {}, past: null, band: null, since: null, keptFrom: null, cantWork: new Set(), pass };
  const pm = PN.panelModel(resp, tasks, { now: NOW, pass });
  return { tasks, panel, pm };
}

// ── §1 The button in the three states ───────────────────────────────────────
section('§1 the button in the three states (Simple and Pro)');
{
  const resp = soloAnswer('approved');
  const pvNone = PV.passView({ tasks: resp.tasks, clock });
  const pvSent = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    report: { by: 'Claude', items: [{ task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: resp.tasks,
    clock,
  });
  const pvOneFailed = PV.passView({
    report: {
      by: 'Claude',
      items: [
        { task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true },
        { task: 'T-005', place: 'not-sent', open: true },
      ],
    },
    tasks: resp.tasks,
    clock,
  });

  const cases = [
    ['nothing sent (pass undefined)', undefined, 'leave', PV.TAKE_IT],
    ['nothing sent (empty passView)', pvNone, 'leave', PV.TAKE_IT],
    ['sent (all out)', pvSent, 'back', PV.BRING_IT],
    ['one not sent', pvOneFailed, 'leave', PV.TAKE_IT],
  ];

  for (const [label, pv, wantAttr, wantText] of cases) {
    const plan = makePlan(resp, pv || null);
    const { simple, pro } = renderBoth(
      { tasks: plan.tasks, panel: plan.panel, pass: pv ? { button: pv.button, line: pv.line } : undefined },
      plan.pm,
    );
    for (const [mode, html] of [['Simple', simple], ['Pro', pro]]) {
      const d = dom(html);
      const btns = [...d.querySelectorAll('#prj-pass')];
      const b = btns[0];
      const orderOk = html.indexOf('id="prj-continue"') > 0
        && html.indexOf('id="prj-pass"') > html.indexOf('id="prj-continue"')
        && html.indexOf('id="prj-setup"') > html.indexOf('id="prj-pass"');
      ok(
        btns.length === 1
          && b.getAttribute('data-prj-act') === 'copy-pass'
          && b.getAttribute('data-pass') === wantAttr
          && words(b) === wantText
          && b.className.includes('btn-secondary')
          && !b.className.includes('btn-primary')
          && BD.primaryCount(html) <= 1
          && orderOk,
        mode + ' · ' + label + ': one secondary button between Continue… and Setup, no primary taken',
        { n: btns.length, attr: b && b.getAttribute('data-pass'), text: b && words(b), orderOk, primaries: BD.primaryCount(html) },
      );
    }
  }

  // Hidden on rail / reading (same condition as continueButton).
  const railHtml = PG.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: '', rail: { steps: [], actions: [] }, red: [], needs: [], last: null, foot: {} });
  const readingHtml = PG.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: '', reading: true, red: [], needs: [], last: null, foot: {} });
  ok(!/id="prj-pass"/.test(railHtml) && !/id="prj-pass"/.test(readingHtml), 'hidden before first save (rail) and while reading');
}

// ── §2 The line in its forms ────────────────────────────────────────────────
section('§2 the line in its forms (Simple and Pro)');
{
  const resp = soloAnswer('day');
  const pvReport = PV.passView({
    report: { by: 'Claude', items: [{ task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: resp.tasks,
    clock,
  });
  const pvCheckedAll = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    report: { by: 'Claude', items: [{ task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: resp.tasks,
    clock,
  });
  const pvCheckedMixed = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }, { id: 'T-003', place: 'here' }] },
    tasks: resp.tasks,
    clock,
  });

  for (const [name, passObj, mustHave, mustNotHave] of [
    ['reported only', { button: pvReport.button, line: pvReport.line }, 'Orchestrated: one agent plans, 2 build. Claude says 1 task is in the cloud.', 'You can close this computer'],
    ['checked, all in cloud', { button: pvCheckedAll.button, line: pvCheckedAll.line }, 'Orchestrated: one agent plans, 2 build. 1 task in the cloud. You can close this computer.', null],
    ['checked, mixed', { button: pvCheckedMixed.button, line: pvCheckedMixed.line }, 'Orchestrated: one agent plans, 2 build. 1 task in the cloud, 1 still here.', 'You can close this computer'],
    ['copied (leave)', { button: 'leave', line: 'Copied. Paste it to Claude to start.' }, 'Orchestrated: one agent plans, 2 build. Copied. Paste it to Claude to start.', 'You can close this computer'],
    ['copied (back)', { button: 'back', line: 'Copied. Paste it to Claude.' }, 'Orchestrated: one agent plans, 2 build. Copied. Paste it to Claude.', 'You can close this computer'],
  ]) {
    const { simple, pro } = renderBoth({ pass: passObj });
    for (const [mode, html] of [['Simple', simple], ['Pro', pro]]) {
      const w = words(html);
      ok(
        w.includes(mustHave) && (!mustNotHave || !w.includes(mustNotHave)),
        mode + ' · ' + name + ': status sentence carries the pass line accurately',
        w.slice(0, 220),
      );
    }
  }

  // No sentence or rail: line is not appended.
  const noSent = PG.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: '', red: [], needs: [], last: LAST, foot: FOOT, pass: { button: 'back', line: '1 task in the cloud.' } });
  const onRail = PG.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: 'Ready.', rail: { steps: [], actions: [] }, red: [], needs: [], last: null, foot: {}, pass: { button: 'back', line: '1 task in the cloud.' } });
  ok(!words(noSent).includes('1 task in the cloud.') && !words(onRail).includes('1 task in the cloud.'), 'line omitted when there is no sentence or when on rail');
}

// ── §3 Grey place words in both pictures and on a 13-task board, and diff ───
section('§3 grey place words in Simple, Pro and a 13-task board; nothing else changed');
{
  const resp = soloAnswer('day');
  // Strip reportNote on T-004 so Pro's deskLine falls back to cardLine(..., { place: false }).
  resp.tasks.find((t) => t.id === 'T-004').reportNote = null;

  const pv = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    report: { by: 'Claude', items: [{ task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: resp.tasks,
    clock,
  });

  const without = makePlan(resp, null);
  const withPass = makePlan(resp, pv);

  // Simple tasksPanel
  const spWithout = T.tasksPanel(without.tasks, without.panel);
  const spWith = T.tasksPanel(withPass.tasks, withPass.panel);
  ok(
    spWith.includes('in the cloud · taken 19:44') && !spWithout.includes('in the cloud'),
    'Simple builder box shows "in the cloud · taken 19:44"',
  );
  ok(
    spWith.replace('in the cloud · taken 19:44', 'Mac mini · in use now') === spWithout,
    'Simple tasksPanel markup is byte-identical except the builder place words',
  );

  // Pro whoBuildsHtml
  const prWithout = B.whoBuildsHtml(without.pm);
  const prWith = B.whoBuildsHtml(withPass.pm);
  ok(
    prWith.includes('in the cloud · taken 19:44')
      && count(prWith, /in the cloud/gi) === 1,
    'Pro builder box shows "in the cloud · taken 19:44" once (deskLine does not repeat it)',
    words(prWith),
  );
  ok(
    prWith.replace('in the cloud · taken 19:44', 'Mac mini · in use now') === prWithout,
    'Pro whoBuildsHtml markup is byte-identical except the builder place words',
  );

  // Full projectPage diff: nothing sent (pass undefined vs empty passView) is byte-identical.
  const pvEmpty = PV.passView({ tasks: resp.tasks, clock });
  const planEmpty = makePlan(resp, pvEmpty);
  const pageUndef = renderBoth({ tasks: without.tasks, panel: without.panel }, without.pm);
  const pageEmpty = renderBoth({ tasks: planEmpty.tasks, panel: planEmpty.panel, pass: { button: pvEmpty.button, line: pvEmpty.line } }, planEmpty.pm);
  ok(pageUndef.simple === pageEmpty.simple && pageUndef.pro === pageEmpty.pro, 'nothing sent: Simple and Pro pages are byte-identical to pass=undefined');

  // Full projectPage diff: with pass (sent, no failed rows) only button, line and builder place differ.
  const pageSent = renderBoth({ tasks: withPass.tasks, panel: withPass.panel, pass: { button: pv.button, line: pv.line } }, withPass.pm);
  const normalizePage = (h) => h
    .replace('data-pass="back"', 'data-pass="leave"')
    .replace(PV.BRING_IT, PV.TAKE_IT)
    .replace(' ' + pv.line, '')
    .replace('in the cloud · taken 19:44', 'Mac mini · in use now');
  ok(
    normalizePage(pageSent.simple) === pageUndef.simple && normalizePage(pageSent.pro) === pageUndef.pro,
    'Simple and Pro full projectPage markup is byte-identical after replacing only button, line and place',
  );

  // Builder with no active task, only b.next (todo) in the cloud (not-taken).
  const nextResp = soloAnswer('approved');
  // In 'approved', T-004 (todo, AG) is next while AG has T-002 (in-review). Remove T-002 so AG only has b.next = T-004.
  nextResp.tasks = nextResp.tasks.filter((t) => t.id !== 'T-002');
  const pvNext = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'not-taken' }] },
    tasks: nextResp.tasks,
    clock,
  });
  const nextPlan = makePlan(nextResp, pvNext);
  ok(
    T.tasksPanel(nextPlan.tasks, nextPlan.panel).includes('in the cloud · not taken yet')
      && B.whoBuildsHtml(nextPlan.pm).includes('in the cloud · not taken yet'),
    'builder without an active task uses b.next place words in both Simple and Pro',
  );

  // Board of 13 tasks (layout === 'rows', same in Simple and Pro).
  const manyResp = soloAnswer('many');
  manyResp.tasks = manyResp.tasks.slice(-13);
  const inProg = manyResp.tasks.find((t) => t.state === 'in-progress');
  const todo = manyResp.tasks.find((t) => t.state === 'todo');
  const pvMany = PV.passView({
    check: { state: 'checked', tasks: [{ id: inProg.id, place: 'cloud', taken: true }, { id: todo.id, place: 'not-taken' }] },
    report: { by: 'Claude', items: [{ task: inProg.id, place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: manyResp.tasks,
    clock,
  });
  const manyWithout = makePlan(manyResp, null);
  const manyWith = makePlan(manyResp, pvMany);
  const boardWithout = PN.panelHtml(manyWithout.pm);
  const boardWith = PN.panelHtml(manyWith.pm);
  ok(
    manyWith.pm.layout === 'rows'
      && manyWith.pm.tasks.length === 13
      && boardWith.includes('<span>In the cloud · taken 19:44</span>')
      && boardWith.includes('<span>In the cloud · not taken yet</span>')
      && !boardWith.includes('is-amber"><span>In the cloud'),
    '13-task board shows capitalized neutral place words on in-progress and todo cards',
  );
  // Compare markup on 13-task board with a single in-progress task in cloud (no extra row changes).
  const pvManyOne = PV.passView({
    check: { state: 'checked', tasks: [{ id: inProg.id, place: 'cloud', taken: true }] },
    report: { by: 'Claude', items: [{ task: inProg.id, place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: manyResp.tasks,
    clock,
  });
  const boardOne = PN.panelHtml(makePlan(manyResp, pvManyOne).pm);
  ok(
    boardOne.replace('<span class="pn-c-w"><span>In the cloud · taken 19:44</span></span>', '') === boardWithout,
    '13-task board markup is byte-identical except the card place line',
  );
}

// ── §4 The row of a failed task ─────────────────────────────────────────────
section('§4 a task that could not be sent: its row in Needs you (Simple and Pro)');
{
  const resp = soloAnswer('approved'); // T-002 is a merge need
  const pvFail = PV.passView({
    report: {
      by: 'Claude',
      items: [
        { task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true },
        { task: 'T-005', place: 'not-sent', open: true },
      ],
    },
    tasks: resp.tasks,
    clock,
  });
  const plan = makePlan(resp, pvFail);

  ok(!plan.pm.needIds.has('T-005') && plan.pm.needIds.has('T-002'), 'panel needIds excludes kind "pass" (no amber task picture) and keeps merge need');

  const { simple, pro } = renderBoth(
    { tasks: plan.tasks, panel: plan.panel, pass: { button: pvFail.button, line: pvFail.line } },
    plan.pm,
  );

  for (const [mode, html] of [['Simple', simple], ['Pro', pro]]) {
    const d = dom(html);
    const items = [...d.querySelectorAll('.kit-home-need')];
    const first = items[0];
    const second = items[1];
    const firstBtns = first ? [...first.querySelectorAll('button')] : [];
    const secondPrimary = second ? second.querySelector('.btn-primary') : null;
    ok(
      items.length === 2
        && /T-005.*was not sent/.test(words(first))
        && /data-icon="cloud"/.test(first.innerHTML)
        && firstBtns.length === 1
        && firstBtns[0].hasAttribute('data-put-away')
        && !first.querySelector('.btn-primary')
        && !!secondPrimary
        && /Open #52/.test(words(secondPrimary))
        && BD.primaryCount(html) === 1,
      mode + ' · failed task row is first, has cloud icon and only Not now; merge under it keeps the one primary',
      { n: items.length, firstBtns: firstBtns.length, secondPrimary: secondPrimary && words(secondPrimary), primaries: BD.primaryCount(html) },
    );
  }

  // Pro tab count includes the pass failure row.
  const tabs = PJ.tabItems({ tasks: plan.tasks, needs: [], red: [] }, proInput(plan.pm));
  ok(tabs[0].need === 2, 'Pro first tab count includes the pass failure row (got ' + tabs[0].need + ')', tabs[0]);

  // Orchestration off: bare pass row in m.needs renders cleanly in Simple and Pro.
  const offRow = {
    id: 'pass:not-sent:w:1',
    reason: 'One piece of work was not sent',
    detail: 'No agent in the cloud can take it. It stays on this computer and stops when you close it.',
    icon: 'cloud',
    bare: true,
    putItem: { key: 'not-sent:' + SN.keyId('work/ticket-search:w:1'), word: 'not-sent' },
  };
  const off = renderBoth({ tasks: null, panel: null, needs: [offRow], pass: { button: 'leave', line: '' } });
  for (const [mode, html] of [['Simple', off.simple], ['Pro', off.pro]]) {
    const first = dom(html).querySelector('.kit-home-need');
    const btns = first ? [...first.querySelectorAll('button')] : [];
    ok(
      !!first && /One piece of work was not sent/.test(words(first)) && /data-icon="cloud"/.test(first.innerHTML) && btns.length === 1 && btns[0].hasAttribute('data-put-away'),
      mode + ' · orchestration off: bare pass row renders with cloud icon and only Not now',
    );
  }
  const offTabs = PJ.tabItems({ tasks: null, needs: [offRow], red: [] }, proInput(null));
  ok(offTabs[0].need === 1, 'Pro first tab count includes orchestration-off bare pass row');

  // needsHome kit contract for bare: true
  const quiet = PA.notNow({ key: 'not-sent:test', word: 'not-sent' });
  const throws = (fn) => { try { fn(); return false; } catch { return true; } };
  ok(
    BD.needsHome({ items: [{ reason: 'R', icon: 'cloud', bare: true, fix: '', quiet }] }).includes('kit-home-need')
      && throws(() => BD.needsHome({ items: [{ reason: 'R', bare: true, fix: '<button>X</button>', quiet }] }))
      && throws(() => BD.needsHome({ items: [{ reason: 'R', bare: true, fix: '', quiet: '' }] }))
      && throws(() => BD.needsHome({ items: [{ reason: 'R', fix: '', quiet }] })),
    'needsHome enforces bare: true (0 controls + quiet required; anything else throws)',
  );
}

// ── §5 An earlier moment (past) shows no place ──────────────────────────────
section('§5 an earlier moment (past) shows no place (Simple and Pro)');
{
  const resp = soloAnswer('day');
  const pv = PV.passView({
    check: { state: 'checked', tasks: [{ id: 'T-004', place: 'cloud', taken: true }] },
    report: { by: 'Claude', items: [{ task: 'T-004', place: 'cloud', takenAt: TAKEN_ISO, open: true }] },
    tasks: resp.tasks,
    clock,
  });
  const m = T.tasksModel(resp, { now: NOW, domain: 'work', project: 'ticket-search', pass: pv });
  const past = {
    at: new Date(NOW - 3600e3).toISOString(),
    version: 3,
    savedAt: new Date(NOW - 3600e3).toISOString(),
    goal: 'Search 40,000 tickets.',
    missing: 0,
    unknown: [],
    complete: true,
    planner: 'Claude Code',
    tasks: m.all.map((t) => ({ ...t })),
  };
  const pmPast = PN.panelModel(resp, m, { now: NOW, past, pass: pv });
  ok(pmPast.pass === null, 'panelModel sets p.pass to null when past is set');
  const sPast = PN.panelHtml(pmPast);
  const pPast = B.whoBuildsHtml(pmPast);
  const t4 = pmPast.tasks.find((t) => t.id === 'T-004');
  ok(
    !/in the cloud/i.test(sPast) && !/in the cloud/i.test(pPast) && !/in the cloud/i.test(PN.cardLine(t4, pmPast).text),
    'Simple panel, Pro builds picture, and cardLine show no cloud place in an earlier moment',
  );
}

PA.__setPutAway(null);
console.log('\n' + (failed ? '✗' : '✓') + ' test-project-pass: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
