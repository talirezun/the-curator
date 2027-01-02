#!/usr/bin/env node
/**
 * test-home-pass.js — OFFLINE (v4.27.0): Home part of "Take it to the cloud".
 *
 *   §1 passNeedRows & homeNeeds in Pro and Simple (from passRows wire shape, drops, order, homeLevels)
 *   §2 Needs you rendering (Pro & Simple): button label, attributes, never primary, cloud icon, badge +1
 *   §3 Not now snooze: passItem (3 days, leaves list & badge, returns on count change) and notSentItem (1 day, serious)
 *   §4 Pro "Who is working where": task word "in the cloud" (only the word), worker without pass changes nothing,
 *      state 'sent' reads "sent 3 min ago" (and "no news for" after QUIET_MS), cloudAtWork excludes 'sent'
 *   §5 waits-for-you (needKind / waitsForYou) and glance needsOf
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const { passRows } = await import('../src/brain/pass-reports.js');
const HM = await import('../src/public/next/views/home/model.js');
const NN = await import('../src/public/next/views/home/needs-near.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const WM = await import('../src/public/next/views/home/pictures/who-model.js');
const WP = await import('../src/public/next/views/home/pictures/who.js');
const RULE = await import('../src/public/next/shared/needs-snooze-rule.js');
const PA = await import('../src/public/next/shared/put-away.js');
const { LIGHTS_THE_DOT, needKind, waitsForYou } = await import('../src/public/next/shared/waits-for-you.js');
const { needsOf } = await import('../src/brain/glance.js');

PA.__setPutAway({ items: [], oks: [] });

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const attrOf = (html, name) => {
  const m = new RegExp(name + '="([^"]*)"').exec(html);
  return m ? m[1] : null;
};

// Local-timezone dates on the same calendar day so shortAt() is always "19:44" everywhere.
const SINCE_DATE = new Date(2026, 11, 30, 19, 44, 0);
const NOW = new Date(2026, 11, 30, 20, 0, 0).getTime();
const SINCE_ISO = SINCE_DATE.toISOString();
const ago = (min) => new Date(NOW - min * 60e3).toISOString();

const [WIRE_TWO] = passRows([{
  domain: 'work',
  project: 'shop-site',
  repository: 'acme/shop-site',
  hasPlan: true,
  items: [
    { id: 'w1', task: 'T-001', place: 'cloud', open: true, sentAt: SINCE_ISO, takenAt: null },
    { id: 'w2', task: 'T-002', place: 'cloud', open: true, sentAt: ago(10), takenAt: null },
  ],
}]);

const [WIRE_ONE_NO_PLAN] = passRows([{
  domain: 'work',
  project: 'docs-site',
  repository: null,
  hasPlan: false,
  items: [
    { id: 'w3', task: 'T-009', place: 'cloud', open: true, sentAt: SINCE_ISO, takenAt: null },
  ],
}]);

// ═══════════════════════════════════════════════════════════════════════════
section('§1 passNeedRows & homeNeeds — Pro and Simple, drops, order, homeLevels');
{
  const proRows = HM.passNeedRows([WIRE_TWO], { split: true, now: NOW });
  ok(proRows.length === 1 && proRows[0].title === '2 tasks are in the cloud' && proRows[0].detail === 'shop-site · since 19:44',
    '★ Pro: "2 tasks are in the cloud" / "shop-site · since 19:44"', proRows[0]);
  ok(proRows[0].key === 'pass:work/shop-site' && proRows[0].brain === 'agents' && proRows[0].cls === 'pass'
    && proRows[0].level === 'amber' && proRows[0].pass === true && proRows[0].short === 'shop-site' && proRows[0].project === 'shop-site',
    'Pro row metadata matches spec', proRows[0]);
  ok(proRows[0].fix.kind === 'pass-back' && proRows[0].fix.label === 'Bring it back'
    && proRows[0].fix.target.domain === 'work' && proRows[0].fix.target.project === 'shop-site'
    && proRows[0].fix.target.repository === 'acme/shop-site' && proRows[0].fix.target.hasPlan === true,
    'Pro row fix target carries domain, project, repository, hasPlan', proRows[0].fix);

  const simpleRows = HM.passNeedRows([WIRE_TWO], { split: false, now: NOW });
  ok(simpleRows.length === 1 && simpleRows[0].title === 'Project shop-site' && simpleRows[0].detail === '2 tasks are in the cloud since 19:44',
    '★ Simple: "Project shop-site" / "2 tasks are in the cloud since 19:44"', simpleRows[0]);

  const onePro = HM.passNeedRows([WIRE_ONE_NO_PLAN], { split: true, now: NOW });
  const oneSimple = HM.passNeedRows([WIRE_ONE_NO_PLAN], { split: false, now: NOW });
  ok(onePro[0].title === '1 task is in the cloud' && onePro[0].fix.target.repository === '' && onePro[0].fix.target.hasPlan === false,
    'singular count and null repository/hasPlan:false', onePro[0]);
  ok(oneSimple[0].title === 'Project docs-site' && oneSimple[0].detail === '1 task is in the cloud since 19:44',
    'singular count in Simple', oneSimple[0]);

  const noSincePro = HM.passNeedRows([{ ...WIRE_TWO, since: null }], { split: true, now: NOW });
  const noSinceSimple = HM.passNeedRows([{ ...WIRE_TWO, since: 'not-a-date' }], { split: false, now: NOW });
  ok(noSincePro[0].detail === 'shop-site' && noSinceSimple[0].detail === '2 tasks are in the cloud',
    'missing/invalid since omits "since ..." cleanly', [noSincePro[0].detail, noSinceSimple[0].detail]);

  const bad = [
    null,
    { kind: 'tasks', domain: 'work', project: 'x', count: 2 },
    { kind: 'pass', project: 'shop-site', count: 2 },
    { kind: 'pass', domain: 'work', count: 2 },
    { kind: 'pass', domain: 'work', project: 'shop-site', count: 0 },
    { kind: 'pass', domain: 'work', project: 'shop-site', count: -1 },
    { kind: 'pass', domain: 'work', project: 'shop-site', count: 1.5 },
    WIRE_TWO,
    { ...WIRE_TWO, count: 9 },
  ];
  const deduped = HM.passNeedRows(bad, { split: true, now: NOW });
  ok(deduped.length === 1 && deduped[0].title === '2 tasks are in the cloud',
    '★ drops invalid rows and keeps first per project', deduped);

  // Order in homeNeeds: after taskNeedRows and before teamNeedRows; never primary when another row can be.
  const taskRow = {
    kind: 'tasks', domain: 'work', project: 'alpha',
    tasks: [{ id: 'T-007', why: 'merge', title: 'Merge me' }],
    fix: { kind: 'tasks', label: 'Review…', target: { domain: 'work', project: 'alpha', task: 'T-007' } },
  };
  const teamRow = {
    kind: 'offer', key: 'offer:work/beta', domain: 'work', project: 'beta',
    title: 'Ana asks you to do T-010', detail: '1 min ago',
    fix: { kind: 'page', label: 'Read…', target: { domain: 'work', project: 'beta' } },
  };
  const ordered = HM.homeNeeds({ taskNeeds: [teamRow, WIRE_TWO, taskRow], split: true, now: NOW });
  ok(ordered.map((x) => x.cls).join() === 'tasks,pass,offer',
    '★ homeNeeds places passNeedRows directly after taskNeedRows and before teamNeedRows', ordered.map((x) => x.cls));

  const onlyPass = HM.homeNeeds({ taskNeeds: [WIRE_TWO], split: true, now: NOW });
  ok(onlyPass.length === 1 && onlyPass[0].primary === false, 'pass row alone is never primary', onlyPass[0]);

  const passBeforeTeam = HM.homeNeeds({ taskNeeds: [WIRE_TWO, teamRow], split: true, now: NOW });
  ok(passBeforeTeam[0].cls === 'pass' && passBeforeTeam[0].primary === false && passBeforeTeam[1].primary === true,
    '★ pass row is not primary when another row can be', passBeforeTeam.map((x) => [x.cls, x.primary]));

  // homeLevels: ownedBySetup does not swallow pass rows.
  const lv = HM.homeLevels(onlyPass, { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  ok(lv.amber.length === 1 && lv.amber[0].key === 'pass:work/shop-site' && lv.badge === 1,
    '★ homeLevels keeps pass row in amber with known Setup leftModel', { amber: lv.amber.length, badge: lv.badge });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 Needs you rendering (Pro & Simple) — button, attributes, never primary, cloud icon, badge +1');
{
  const teamRow = {
    kind: 'offer', key: 'offer:work/beta', domain: 'work', project: 'beta',
    title: 'Ana asks you to do T-010', detail: '1 min ago',
    fix: { kind: 'page', label: 'Read…', target: { domain: 'work', project: 'beta' } },
  };

  // Badge grows by 1.
  const baseNeeds = HM.homeNeeds({ taskNeeds: [teamRow], split: true, now: NOW });
  const withPassNeeds = HM.homeNeeds({ taskNeeds: [teamRow, WIRE_TWO], split: true, now: NOW });
  const baseLv = HM.homeLevels(baseNeeds, { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  const withPassLv = HM.homeLevels(withPassNeeds, { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  ok(withPassLv.badge === baseLv.badge + 1, '★ badge count grows by one with a pass row', [baseLv.badge, withPassLv.badge]);

  // Pro rendering (pass row alone -> still secondary).
  const proSoloLv = HM.homeLevels(HM.homeNeeds({ taskNeeds: [WIRE_TWO], split: true, now: NOW }), { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  const proHtml = NN.needsNearHtml({ levels: proSoloLv, unchecked: {}, missing: [] }, { more: false }, { fmtDay: (iso) => HM.fmtBackDay(iso, NOW) });
  const proWords = words(proHtml);
  ok(proWords.includes('2 tasks are in the cloud') && proWords.includes('shop-site · since 19:44') && proWords.includes('Bring it back'),
    '★ Pro Needs you shows approved text and button label', proWords);
  ok(NN.needIcon(proSoloLv.amber[0]) === 'cloud' && proHtml.includes('data-icon="cloud"'),
    '★ pass row uses cloud icon', NN.needIcon(proSoloLv.amber[0]));

  const btnMatch = /<button[^>]*data-hm-act="pass-back"[^>]*>[\s\S]*?<\/button>/.exec(proHtml);
  const btnHtml = btnMatch ? btnMatch[0] : '';
  ok(!!btnHtml
    && attrOf(btnHtml, 'data-kit-btn') === 'secondary'
    && !btnHtml.includes('btn-primary')
    && attrOf(btnHtml, 'data-hm-domain') === 'work'
    && attrOf(btnHtml, 'data-hm-project') === 'shop-site'
    && attrOf(btnHtml, 'data-hm-repo') === 'acme/shop-site'
    && attrOf(btnHtml, 'data-hm-has-plan') === '1'
    && attrOf(btnHtml, 'data-hm-plan') === null,
    '★ Bring it back button: secondary, exact data-hm-* attrs, data-hm-has-plan="1", no data-hm-plan', btnHtml);

  // Even if fixButton is called directly with primary: true, it is never primary.
  const forcedBtn = NN.fixButton({ ...proSoloLv.amber[0], primary: true });
  ok(attrOf(forcedBtn, 'data-kit-btn') === 'secondary' && !forcedBtn.includes('btn-primary'),
    '★ fixButton never draws pass-back as primary even when primary: true', forcedBtn);

  // hasPlan: false omits data-hm-has-plan.
  const noPlanRow = HM.passNeedRows([WIRE_ONE_NO_PLAN], { split: true, now: NOW })[0];
  const noPlanBtn = NN.fixButton(noPlanRow);
  ok(attrOf(noPlanBtn, 'data-hm-repo') === '' && attrOf(noPlanBtn, 'data-hm-has-plan') === null,
    'hasPlan: false omits data-hm-has-plan and sets empty data-hm-repo', noPlanBtn);

  // Simple rendering.
  const simpleLv = HM.homeLevels(HM.homeNeeds({ taskNeeds: [WIRE_TWO], split: false, now: NOW }), { known: true, items: [] }, { rule: RULE, items: [], now: NOW });
  const simpleHtml = homePageHtml({ loading: false, levels: simpleLv, put: simpleLv.put, unchecked: {}, missing: [], presence: null, sentence: '', ask: null, carry: [], hello: false, first: false, folder: '~/Curator', note: null });
  const simpleWords = words(simpleHtml);
  ok(simpleWords.includes('Project shop-site') && simpleWords.includes('2 tasks are in the cloud since 19:44')
    && simpleWords.includes('Bring it back') && simpleHtml.includes('data-icon="cloud"'),
    '★ Simple Home shows "Project shop-site", "2 tasks are in the cloud since 19:44", cloud icon, "Bring it back"', simpleWords);
  ok(simpleHtml.includes('data-put-away='), 'Simple & Pro pass row offers the Not now clock');
}

// ═══════════════════════════════════════════════════════════════════════════
{
  // Its place: right after what waits for a merge, before Setup's own rows; three rows stand, the rest folds.
  const row = (key, more = {}) => ({ key, level: 'amber', title: key, brain: 'setup', ...more });
  const n = NN.nearOf({ red: [], grey: [], put: [], amber: [row('setup-1'), row('setup-2'), row('pass:w/s', { pass: true }), row('m', { merge: true })] });
  const simple = NN.nearOf({ red: [], grey: [], put: [], amber: [row('setup-1'), row('pass:w/s', { pass: true }), row('t', { cls: 'tasks' }), row('setup-2')] }, true);
  ok(simple.near.map((x) => x.key).join() === 'setup-1,t,pass:w/s', 'Simple: under its project’s merges, and nobody else changes places', simple.near.map((x) => x.key));
  ok(n.near.map((x) => x.key).join() === 'm,pass:w/s,setup-1' && n.rest.map((x) => x.key).join() === 'setup-2', 'work to bring back stands right after the merges', n.near.map((x) => x.key));
}

section('§3 Not now snooze — passItem & notSentItem');
{
  const pItem = RULE.passItem('work', 'shop-site', '2 tasks are in the cloud');
  ok(pItem.key === 'tasks:work/shop-site:in-cloud' && pItem.word === '2 tasks are in the cloud'
    && RULE.isSnoozable(pItem.key) && !RULE.isSerious(pItem.key) && RULE.snoozeMs(pItem.key) === RULE.SNOOZE_MS,
    '★ passItem: tasks: key, snoozable, 3 days, not serious', pItem);

  const nsItem = RULE.notSentItem('work', 'shop-site', 'T-001', 'not-sent');
  ok(nsItem.key === 'pass:work/shop-site:T-001:not-sent' && nsItem.word === 'not-sent'
    && RULE.isSnoozable(nsItem.key) && RULE.isSerious(nsItem.key) && RULE.snoozeMs(nsItem.key) === RULE.SERIOUS_MS
    && RULE.countsWhilePutAway(nsItem.key),
    '★ notSentItem: pass: key, snoozable, 1 day, serious', nsItem);

  const rows2 = HM.homeNeeds({ taskNeeds: [WIRE_TWO], split: true, now: NOW });
  ok(HM.snoozeItemOf(rows2[0]).key === pItem.key && HM.snoozeItemOf(rows2[0]).word === pItem.word,
    'snoozeItemOf(passRow) returns its passItem', HM.snoozeItemOf(rows2[0]));

  const snoozeEntry = {
    key: pItem.key,
    until: new Date(NOW + RULE.SNOOZE_MS).toISOString(),
    fingerprint: RULE.fingerprintOf(pItem),
  };
  const lvSnoozed = HM.homeLevels(rows2, { known: true, items: [] }, { rule: RULE, items: [snoozeEntry], now: NOW });
  ok(lvSnoozed.amber.length === 0 && lvSnoozed.put.length === 1 && lvSnoozed.badge === 0,
    '★ put off with Not now: leaves the list and the badge number drops', { amber: lvSnoozed.amber.length, put: lvSnoozed.put.length, badge: lvSnoozed.badge });

  // Count changes from 2 to 3 -> comes back immediately!
  const rows3 = HM.homeNeeds({ taskNeeds: [{ ...WIRE_TWO, count: 3 }], split: true, now: NOW });
  const lvBack = HM.homeLevels(rows3, { known: true, items: [] }, { rule: RULE, items: [snoozeEntry], now: NOW });
  ok(lvBack.amber.length === 1 && lvBack.put.length === 0 && lvBack.badge === 1 && lvBack.amber[0].title === '3 tasks are in the cloud',
    '★ when the task count changes, the row comes back immediately', { amber: lvBack.amber.length, badge: lvBack.badge, title: lvBack.amber[0]?.title });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Pro "Who is working where" — in the cloud, byte-identical without pass, sent 3 min ago');
{
  const makePresence = (workers) => ({
    ok: true,
    now: ago(0),
    thisComputer: { name: 'MacBook Pro' },
    hereIdle: [],
    events: [],
    lane: { on: true, trouble: null, sentAt: ago(3), checkedAt: ago(1), arrivedAt: ago(5), backupConnected: true },
    here: [
      {
        id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'used', inUseNow: false, openNow: false,
        lastUsedAt: ago(300), lastSavedAt: ago(300),
        project: { domain: 'work', project: 'shop-site' }, agent: 'claude-code/mbp', role: null,
        task: { id: 'T-001', title: 'Checkout button', state: 'in-progress', project: 'shop-site' },
      },
      {
        id: 'codex', label: 'Codex', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: false,
        lastUsedAt: ago(2), lastSavedAt: ago(2),
        project: { domain: 'work', project: 'shop-site' }, agent: 'codex/mbp', role: null,
        task: { id: 'T-002', title: 'Cart totals', state: 'todo', project: 'shop-site' },
      },
      {
        id: 'cursor', label: 'Cursor', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: false,
        lastUsedAt: ago(1), lastSavedAt: ago(1),
        project: { domain: 'work', project: 'shop-site' }, agent: 'cursor/mbp', role: null,
        task: { id: 'T-003', title: 'Review PR', state: 'in-review', project: 'shop-site' },
      },
    ],
    others: [
      {
        key: 'm', name: 'Mac mini', named: true, sentAt: ago(10), backupAt: ago(10),
        saves: [
          {
            harnessId: 'opencode', label: 'OpenCode', at: ago(10), domain: 'work', project: 'shop-site', agent: 'opencode/mini',
            task: { id: 'T-004', title: 'Receipt email', state: 'in-progress', project: 'shop-site' },
          },
        ],
      },
    ],
    people: [
      {
        person: 200, name: 'Ben Ito', asOf: ago(10), confirmation: 'confirmed',
        saves: [
          {
            harnessId: 'antigravity', label: 'Antigravity', at: ago(10), domain: 'work', project: 'shop-site', computer: 'ThinkPad',
            task: { id: 'T-005', title: 'Tax rules', state: 'todo', project: 'shop-site' },
          },
        ],
      },
    ],
    workers: { items: workers },
  });

  // Baseline: open cloud workers WITHOUT `pass` must not alter any chip/other/people task word.
  const workersNoPass = [
    { id: 'w1', harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', state: 'works', started: ago(15), heard: ago(2), domain: 'work', project: 'shop-site', task: 'T-001', taskTitle: 'Checkout button' },
    { id: 'w2', harness: 'codex', harnessLabel: 'Codex', where: 'cloud', state: 'started', started: ago(5), domain: 'work', project: 'shop-site', task: 'T-002', taskTitle: 'Cart totals' },
  ];
  const mNoPass = WM.whoModel(makePresence(workersNoPass), { now: NOW });
  const mEmptyWorkers = WM.whoModel(makePresence([]), { now: NOW });
  // Compare chips, others, people (ignoring helpers/room added by crew): task objects must be deeply equal.
  let sameTasks = true;
  try {
    assert.deepStrictEqual(mNoPass.chips.map((c) => c.task), mEmptyWorkers.chips.map((c) => c.task));
    assert.deepStrictEqual(mNoPass.others.map((o) => o.saves.map((s) => s.task)), mEmptyWorkers.others.map((o) => o.saves.map((s) => s.task)));
    assert.deepStrictEqual(mNoPass.people.map((x) => x.saves.map((s) => s.task)), mEmptyWorkers.people.map((x) => x.saves.map((s) => s.task)));
  } catch { sameTasks = false; }
  ok(sameTasks && mNoPass.chips.find((c) => c.id === 'claude-code').task.word === 'no news for 5 hr'
    && mNoPass.chips.find((c) => c.id === 'codex').task.word === 'To do',
    '★ a worker without `pass` changes nothing (deep equality of all task rows)',
    [mNoPass.chips.map((c) => [c.id, c.task?.word])]);

  // With pass: true / pass: false on open cloud workers -> only the word becomes "in the cloud".
  const workersWithPass = [
    { id: 'w1', harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', state: 'sent', sent: ago(3), started: ago(3), pass: true, domain: 'work', project: 'shop-site', task: 'T-001', taskTitle: 'Checkout button' },
    { id: 'w2', harness: 'codex', harnessLabel: 'Codex', where: 'cloud', state: 'works', started: ago(10), heard: ago(1), pass: false, domain: 'work', project: 'shop-site', task: 'T-002', taskTitle: 'Cart totals' },
    { id: 'w3', harness: 'cursor', harnessLabel: 'Cursor', where: 'cloud', state: 'started', started: ago(5), pass: true, domain: 'work', project: 'shop-site', task: 'T-003', taskTitle: 'Review PR' },
    { id: 'w4', harness: 'opencode', harnessLabel: 'OpenCode', where: 'cloud', state: 'started', started: ago(5), pass: true, domain: 'work', project: 'shop-site', task: 'T-004', taskTitle: 'Receipt email' },
    { id: 'w5', harness: 'antigravity', harnessLabel: 'Antigravity', where: 'cloud', state: 'started', started: ago(5), pass: true, domain: 'work', project: 'shop-site', task: 'T-005', taskTitle: 'Tax rules' },
  ];
  const mPass = WM.whoModel(makePresence(workersWithPass), { now: NOW });
  const ccBefore = mNoPass.chips.find((c) => c.id === 'claude-code');
  const ccAfter = mPass.chips.find((c) => c.id === 'claude-code');
  ok(ccAfter.task.word === 'in the cloud'
    && ccAfter.task.kind === ccBefore.task.kind
    && ccAfter.task.state === ccBefore.task.state
    && ccAfter.task.title === ccBefore.task.title
    && JSON.stringify(ccAfter.quiet) === JSON.stringify(ccBefore.quiet),
    '★ quiet in-progress chip: word becomes "in the cloud", shape/quiet/title/state unchanged',
    { before: ccBefore.task, after: ccAfter.task, quiet: ccAfter.quiet });

  const cxAfter = mPass.chips.find((c) => c.id === 'codex');
  ok(cxAfter.task.word === 'in the cloud' && cxAfter.task.kind === 'off' && cxAfter.task.state === 'todo',
    '★ todo chip with pass: false worker: word becomes "in the cloud", kind stays off', cxAfter.task);

  const curAfter = mPass.chips.find((c) => c.id === 'cursor');
  ok(curAfter.task.word === 'In review',
    'in-review task is NOT rewritten to "in the cloud"', curAfter.task);

  const otherSave = mPass.others[0].saves[0];
  const personSave = mPass.people[0].saves[0];
  ok(otherSave.task.word === 'in the cloud' && personSave.task.word === 'in the cloud',
    '★ others[].saves and people[].saves also get "in the cloud" word', [otherSave.task, personSave.task]);

  // 'sent' in the cloud box reads "sent 3 min ago" with kind 'waiting'.
  const sentWorker = mPass.crew && mPass.crew.cloud && mPass.crew.cloud.workers.find((w) => w.id === 'w1');
  ok(sentWorker && sentWorker.word === 'sent 3 min ago' && sentWorker.task && sentWorker.task.kind === 'waiting' && sentWorker.open === true,
    '★ state "sent" in the cloud box reads "sent 3 min ago" with kind "waiting"', sentWorker);

  const whoMarkup = WP.whoHtml(mPass, {});
  // v4.27.0 (owner, 1 January 2027): a task in the cloud stands once, in the cloud box, never again on its agent's card.
  const boxAt = whoMarkup.lastIndexOf('<article', whoMarkup.indexOf('data-hw="pc:cloud"'));
  const cloudBox = whoMarkup.slice(boxAt, whoMarkup.indexOf('</article>', boxAt));
  const drawnOnce = ['T-001', 'T-002', 'T-004', 'T-005'].filter((id) => whoMarkup.split('data-task="' + id + '"').length !== 2 || !cloudBox.includes('data-task="' + id + '"'));
  ok(words(cloudBox).startsWith('In the cloud') && words(cloudBox).includes('sent 3 min ago') && !drawnOnce.length && !whoMarkup.includes('hm-pc-task-w">in the cloud'),
    '★ rendered whoHtml: "In the cloud" holds each task once, with "sent 3 min ago", and no card repeats it', drawnOnce);

  // 'sent' older than QUIET_MS reads "no news for ..." with kind 'off'.
  const oldSent = makePresence([
    { id: 'w-old', harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', state: 'sent', sent: ago(180), started: ago(180), pass: true, domain: 'work', project: 'shop-site', task: 'T-001', taskTitle: 'Checkout button' },
  ]);
  const mOldSent = WM.whoModel(oldSent, { now: NOW });
  const wOld = mOldSent.crew.cloud.workers.find((w) => w.id === 'w-old');
  ok(wOld && wOld.word === 'no news for 3 hr' && wOld.task.kind === 'off' && !!wOld.quiet,
    '★ state "sent" past QUIET_MS reads "no news for 3 hr"', wOld);

  // cloudAtWork does NOT count 'sent'.
  const onlySentPresence = makePresence([
    { id: 'w1', harness: 'claude-code', where: 'cloud', state: 'sent', sent: ago(3), started: ago(3), pass: true },
  ]);
  ok(HM.cloudAtWork(onlySentPresence, NOW) === 0, '★ cloudAtWork leaves "sent" out (not yet at work)', HM.cloudAtWork(onlySentPresence, NOW));
}

// ═══════════════════════════════════════════════════════════════════════════
{
  // Home's sentence: a task that was sent and that nobody took is nobody's work.
  const at = '2026-12-30T18:44:00.000Z'; const now = Date.parse('2026-12-30T18:50:00.000Z');
  const row = (id, label, t) => ({ id, label, agent: id + '/m1', state: 'used', lastUsedAt: at, project: { domain: 'work', project: 'shop-site' }, task: { id: t, title: 'A', state: 'in-progress', project: 'shop-site' } });
  const w = (task, more) => ({ id: 'w-' + task, task, project: 'shop-site', domain: 'work', where: 'cloud', state: 'sent', pass: true, sent: at, started: at, heard: at, at, ...more });
  const p = (items) => ({ ok: true, thisComputer: { name: 'Studio Mac' }, here: [row('claude-code', 'Claude Code', 'T-003'), row('antigravity', 'Antigravity', 'T-004')], hereIdle: [], others: [], workers: { items } });
  const say = (items) => [HM.aliveSentence(HM.presenceModel(p(items), { now })), HM.aliveSentence(WM.whoModel(p(items), { now }))];
  ok(say([]).every((x) => /^Two agents are working/.test(x)), 'control: two agents work', say([]));
  ok(say([w('T-003', { taken: at, state: 'started' }), w('T-004')]).every((x) => /^One agent is working/.test(x)), 'one taken, one only sent: one agent works', say([w('T-003', { taken: at }), w('T-004')]));
  ok(say([w('T-003'), w('T-004')]).every((x) => x === null), 'both only sent: nobody is said to work', say([w('T-003'), w('T-004')]));
}

section('§5 waits-for-you (needKind / waitsForYou) & glance needsOf');
{
  const passRow = HM.passNeedRows([WIRE_TWO], { split: true, now: NOW })[0];
  ok(LIGHTS_THE_DOT.pass === false && needKind(passRow) === 'pass' && waitsForYou(passRow) === false,
    '★ needKind returns "pass", LIGHTS_THE_DOT.pass is false, waitsForYou is false',
    { kind: needKind(passRow), waits: waitsForYou(passRow) });

  const facts = (split) => ({
    now: NOW,
    summary: { projects: [] },
    presence: null,
    rows: [WIRE_TWO],
    snoozes: [],
    overview: null,
    plan: null,
    team: { enabled: false, connections: [] },
    sync: null,
    settled: new Set(),
    models: [],
    split,
  });

  const gPro = needsOf(facts(true));
  ok(gPro.length === 1 && gPro[0].key === 'pass:work/shop-site'
    && gPro[0].title === '2 tasks are in the cloud'
    && gPro[0].detail === 'shop-site · since 19:44'
    && gPro[0].waits === false
    && gPro[0].target.view === 'projects' && gPro[0].target.tab === 'now'
    && gPro[0].target.domain === 'work' && gPro[0].target.project === 'shop-site',
    '★ glance needsOf (Pro) returns the pass row once with projects/now target and waits: false', gPro);

  const gSimple = needsOf(facts(false));
  ok(gSimple.length === 1 && gSimple[0].title === 'Project shop-site'
    && gSimple[0].detail === '2 tasks are in the cloud since 19:44'
    && gSimple[0].waits === false,
    '★ glance needsOf (Simple) returns the pass row with Simple wording', gSimple);
}

console.log(`\n${fail ? '✗' : '✓'} test-home-pass: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
