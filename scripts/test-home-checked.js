#!/usr/bin/env node
/**
 * test-home-checked.js — OFFLINE (v4.26.0): merge check stamp and GitHub clash
 * on Pro's Home:
 *   §1 github-read-client getPull(): mergeable true / false / null / other
 *   §2 pull-seen keepPulls() / withPulls(): clash kept only when open, dropped on change or close
 *   §3 needs-summary taskNeedsRows(): every check state, title, pr, clash, no agent id leaked
 *   §4 home/model.js taskNeedRows(): split=false byte-identical to frozen literal; split=true rows, keys, needsCount
 *   §5 snoozeItemOf() + needs-snooze-rule.js: stable key, not serious, fingerprint changes on check or clash
 *   §6 needs-near.js: nearOf order and never-fold rules with 12 needs, merge stamp, colleague offer, escaping
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const TMP = mkdtempSync(path.join(tmpdir(), 'cur-home-checked-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'dom');

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const GH = await import('../src/brain/github-read-client.js');
const PS = await import('../src/brain/pull-seen.js');
const NS = await import('../src/brain/needs-summary.js');
const HM = await import('../src/public/next/views/home/model.js');
const NN = await import('../src/public/next/views/home/needs-near.js');
const PA = await import('../src/public/next/shared/put-away.js');
const RULE = await import('../src/public/next/shared/needs-snooze-rule.js');

PA.__setPutAway({ items: [], oks: [] });

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

try {
  // ═════════════════════════════════════════════════════════════════════════
  section('§1 github-read-client getPull() — mergeable');
  {
    const cases = [
      ['true', { mergeable: true }, true],
      ['false', { mergeable: false }, false],
      ['null', { mergeable: null }, null],
      ['missing', {}, null],
      ['string "false"', { mergeable: 'false' }, null],
      ['number 0', { mergeable: 0 }, null],
      ['object', { mergeable: {} }, null],
    ];
    for (const [label, extra, want] of cases) {
      let calls = 0;
      const client = GH.createGitHubReadClient({
        token: 'github_pat_' + 'a'.repeat(30),
        fetchImpl: async () => {
          calls++;
          return new Response(JSON.stringify({ number: 7, state: 'open', merged: false, merged_at: null, closed_at: null, ...extra }), { status: 200 });
        },
      });
      const r = await client.getPull('ana-org', 'site', 7);
      ok(r.mergeable === want && calls === 1, `mergeable ${label} → ${JSON.stringify(want)} in 1 request`, { got: r.mergeable, calls });
    }
    const baseCases = [
      ['develop', { base: { ref: 'develop' } }, 'develop'],
      ['release/1.0-rc_2', { base: { ref: 'release/1.0-rc_2' } }, 'release/1.0-rc_2'],
      ['100 chars', { base: { ref: 'a'.repeat(100) } }, 'a'.repeat(100)],
      ['101 chars', { base: { ref: 'a'.repeat(101) } }, null],
      ['space', { base: { ref: 'my branch' } }, null],
      ['<', { base: { ref: 'a<b' } }, null],
      ['missing', {}, null],
    ];
    for (const [label, extra, want] of baseCases) {
      const client = GH.createGitHubReadClient({
        token: 'github_pat_' + 'a'.repeat(30),
        fetchImpl: async () => new Response(JSON.stringify({ number: 7, state: 'open', merged: false, merged_at: null, closed_at: null, ...extra }), { status: 200 }),
      });
      const r = await client.getPull('ana-org', 'site', 7);
      ok(r.base === want, `getPull base ${label} → ${JSON.stringify(want)}`, { got: r.base });
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§2 pull-seen — clash kept and dropped');
  {
    const key = 'work/site';
    const repo = 'ana-org/site';
    const known = new Set([7, 8]);
    const t0 = Date.parse('2026-12-29T10:00:00.000Z');

    const c1 = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }]]), known, t0);
    const f1 = PS.readPulls(t0).get(key).pulls.get(7);
    ok(c1 === true && f1.state === 'open' && f1.clash === true, 'open + clash: true is kept and reported as changed', f1);

    const c2 = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }]]), known, t0 + 1000);
    ok(c2 === false, 'same open + clash: true again → changed: false');

    const c3 = await PS.keepPulls(key, repo, new Map([[7, { state: 'open' }]]), known, t0 + 2000);
    const f3 = PS.readPulls().get(key).pulls.get(7);
    ok(c3 === true && !('clash' in f3), '★ clash: true → none is a change and drops clash', { c3, f3 });

    // Non-open states never keep clash.
    await PS.keepPulls(key, repo, new Map([
      [7, { state: 'closed', closedAt: '2026-12-29T10:01:00.000Z', clash: true }],
      [8, { state: 'unreachable', clash: true }],
    ]), known, t0 + 3000);
    const p7 = PS.readPulls().get(key).pulls.get(7);
    const p8 = PS.readPulls().get(key).pulls.get(8);
    ok(!('clash' in p7) && !('clash' in p8), 'closed and unreachable never keep clash', { p7, p8 });

    // withPulls carries clash on open PR and leaves empty answers without clash.
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }], [8, { state: 'open' }]]), known, t0 + 4000);
    const board = {
      board: {
        tasks: [
          { id: 'T-007', state: 'in-review', pr: '#7', needsYou: 'merge' },
          { id: 'T-008', state: 'in-review', pr: '#8', needsYou: 'merge' },
        ],
        counts: { 'in-review': 2, merged: 0 },
        needsYou: ['T-007', 'T-008'],
      },
    };
    const out = PS.withPulls(board, 'work', 'site', null, t0 + 4000);
    ok(out.board.tasks[0].github.clash === true && !('clash' in out.board.tasks[1].github), 'withPulls attaches clash only where kept', out.board.tasks.map((x) => x.github));

    // 2a: a pushed commit seen, then unreachable / no-token keeps head so review stays outdated.
    const oldCommit = '1'.repeat(40);
    const newCommit = '2'.repeat(40);
    const revBoard = {
      board: {
        tasks: [{ id: 'T-007', state: 'in-review', pr: '#7', needsYou: 'merge', reviewed: { result: 'approved', commit: oldCommit, outdated: false } }],
        counts: { 'in-review': 1, merged: 0 },
        needsYou: ['T-007'],
      },
    };
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', head: newCommit }]]), known, t0 + 5000);
    await PS.keepPulls(key, repo, new Map([[7, { state: 'unreachable' }]]), known, t0 + 6000);
    const afterUnreach = PS.withPulls(revBoard, 'work', 'site', null, t0 + 6000);
    ok(afterUnreach.board.tasks[0].reviewed.outdated === true && afterUnreach.board.tasks[0].github.state === 'unreachable',
      '★ unreachable keeps prior head so withPulls still says outdated', afterUnreach.board.tasks[0]);

    await PS.keepPulls(key, repo, new Map([[7, { state: 'no-token' }]]), known, t0 + 7000);
    const afterNoToken = PS.withPulls(revBoard, 'work', 'site', null, t0 + 7000);
    ok(afterNoToken.board.tasks[0].reviewed.outdated === true && afterNoToken.board.tasks[0].github.state === 'no-token',
      '★ no-token keeps prior head so withPulls still says outdated', afterNoToken.board.tasks[0]);

    // 2b: clash expires after 24 h (23 h said, 25 h not); same clash after 2 h renews seenAt, after 10 min file unchanged.
    const { getPullRequestsPath } = await import('../src/brain/paths.js');
    const hour = 60 * 60 * 1000;
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }]]), known, t0);
    const at23h = PS.readPulls(t0 + 23 * hour).get(key).pulls.get(7);
    const at25h = PS.readPulls(t0 + 25 * hour).get(key).pulls.get(7);
    ok(PS.CLASH_FOR_MS === 24 * hour && at23h.clash === true && !('clash' in at25h),
      '★ clash 23 h old is kept, 25 h old is omitted', { at23h, at25h });

    const rawBefore10m = readFileSync(getPullRequestsPath(), 'utf8');
    const c10m = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }]]), known, t0 + 10 * 60 * 1000);
    const rawAfter10m = readFileSync(getPullRequestsPath(), 'utf8');
    ok(c10m === false && rawAfter10m === rawBefore10m, '★ same clash after 10 min leaves file unchanged', { c10m });

    const c2h = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true }]]), known, t0 + 2 * hour);
    const f2h = PS.readPulls(t0 + 2 * hour).get(key).pulls.get(7);
    ok(c2h === true && f2h.seenAt === new Date(t0 + 2 * hour).toISOString() && f2h.clash === true,
      '★ same clash after 2 h renews seenAt', { c2h, f2h });

    // 2c: base kept only beside a fresh clash, invalid base dropped, base change writes anew.
    const cb1 = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true, base: 'develop' }], [8, { state: 'open', base: 'develop' }]]), known, t0 + 3 * hour);
    const fb7 = PS.readPulls(t0 + 3 * hour).get(key).pulls.get(7);
    const fb8 = PS.readPulls(t0 + 3 * hour).get(key).pulls.get(8);
    ok(cb1 === true && fb7.base === 'develop' && !('base' in fb8), '★ base kept only beside a clash', { fb7, fb8 });
    const cb2 = await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true, base: 'main' }]]), known, t0 + 3 * hour + 1000);
    ok(cb2 === true && PS.readPulls(t0 + 3 * hour + 1000).get(key).pulls.get(7).base === 'main', '★ changed base writes anew', { cb2 });
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true, base: 'bad branch' }]]), known, t0 + 3 * hour + 2000);
    ok(!('base' in PS.readPulls(t0 + 3 * hour + 2000).get(key).pulls.get(7)), '★ base with space is dropped in pull-seen');
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true, base: 'bad<ref' }]]), known, t0 + 3 * hour + 3000);
    ok(!('base' in PS.readPulls(t0 + 3 * hour + 3000).get(key).pulls.get(7)), '★ base with < is dropped in pull-seen');
    await PS.keepPulls(key, repo, new Map([[7, { state: 'open', clash: true, base: 'a'.repeat(101) }]]), known, t0 + 3 * hour + 4000);
    ok(!('base' in PS.readPulls(t0 + 3 * hour + 4000).get(key).pulls.get(7)), '★ base over 100 chars is dropped in pull-seen');
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§3 needs-summary taskNeedsRows() — every check state, title, pr, clash');
  {
    const mk = (id, more = {}) => ({ id, title: '  Title\n  ' + id + '  ', needsYou: 'merge', by: 'codex/m1', review: 'claude-code/m1', ...more });
    const rows = NS.taskNeedsRows([{
      domain: 'projects', project: 'exhibit-tour', on: true,
      board: {
        tasks: [
          mk('T-001', { pr: '#1', github: { state: 'open', clash: true, base: 'develop' }, reviewed: { result: 'approved', outdated: false, agent: 'claude-code/m1' } }),
          mk('T-002', { pr: '#2', reviewed: { result: 'approved', outdated: true, agent: 'claude-code/m1' } }),
          mk('T-003', { reviewed: { result: 'changes-requested', outdated: false, agent: 'claude-code/m1' } }),
          mk('T-004', { reviewed: { result: 'changes-requested', outdated: true, agent: 'claude-code/m1' } }),
          mk('T-005', { review: null, reviewed: { result: 'approved', outdated: false, agent: 'claude-code/m1' } }),
          mk('T-006', { review: 'codex/m1', reviewed: { result: 'approved', outdated: false, agent: 'codex/m1' } }),
          mk('T-007', { reviewed: null }),
        ],
      },
      reports: [],
      orch: { orchestrator: 'claude-code/m1' },
    }]);
    const byId = Object.fromEntries(rows[0].tasks.map((t) => [t.id, t]));
    ok(byId['T-001'].title === 'Title T-001' && byId['T-001'].pr === true && byId['T-001'].clash === true && byId['T-001'].base === 'develop' && byId['T-001'].check.state === 'passed' && byId['T-001'].check.agent === 'claude-code/m1',
      'approved & current → passed + agent + pr + clash + base + oneLine title', byId['T-001']);
    ok(byId['T-002'].check.state === 'changed' && byId['T-002'].check.agent === 'claude-code/m1' && !byId['T-002'].clash,
      'approved & outdated → changed', byId['T-002']);
    ok(byId['T-003'].check.state === 'asks' && byId['T-003'].check.agent === 'claude-code/m1' && !byId['T-003'].pr,
      'changes-requested & current → asks (no pr when absent)', byId['T-003']);
    ok(byId['T-004'].check.state === 'changed' && byId['T-004'].check.agent === 'claude-code/m1',
      'changes-requested & outdated → changed', byId['T-004']);
    ok(byId['T-005'].check.state === 'none' && !('agent' in byId['T-005'].check),
      'no named reviewer → none (no agent)', byId['T-005']);
    ok(byId['T-006'].check.state === 'none' && !('agent' in byId['T-006'].check),
      'self-reviewer (review === by) → none (no agent)', byId['T-006']);
    ok(byId['T-007'].check.state === 'none' && !('agent' in byId['T-007'].check),
      'named reviewer with no result → none', byId['T-007']);
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§4 home/model.js taskNeedRows() — split=false frozen literal, split=true rows, keys, needsCount');
  {
    const input = [{
      kind: 'tasks', level: 'amber', title: 'exhibit-tour', detail: '2 need your review · 1 blocked',
      domain: 'projects', project: 'exhibit-tour', ids: ['T-001', 'T-007', 'T-008'],
      tasks: [
        { id: 'T-001', why: 'blocked', question: 'May I test on the kiosk?', asker: { label: 'Claude', where: '', id: 'claude-code', title: 'Kiosk test' } },
        { id: 'T-007', why: 'merge', title: 'Audio guide', pr: true, check: { state: 'passed', by: 'Claude' } },
        { id: 'T-008', why: 'merge', title: 'Captions', pr: true, clash: true, base: 'main', check: { state: 'asks', by: 'Ana’s Codex' } },
      ],
      fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: 'T-001', domain: 'projects', project: 'exhibit-tour' } },
    }];

    // Frozen literal of today's split=false result (byte for byte).
    const FROZEN = [{
      key: 'tasks:projects/exhibit-tour',
      brain: 'agents',
      cls: 'tasks',
      level: 'amber',
      title: 'Project exhibit-tour',
      short: 'exhibit-tour',
      detail: 'T-001 asks: “May I test on the kiosk?” · T-007 waits for your merge · T-008 waits for your merge',
      // v4.26.1: a row that also has a question keeps its merges' own keys, so a merge put off on the project's page is not dropped.
      keeps: [
        { key: 'tasks:projects/exhibit-tour:T-007', word: 'T-007 Audio guide · passed' },
        { key: 'tasks:projects/exhibit-tour:T-008', word: 'T-008 Captions · clash · asks' },
      ],
      question: true,
      asking: [{ id: 'T-001', q: 'May I test on the kiosk?' }],
      waits: ['T-007', 'T-008'],
      ask: {
        id: 'T-001',
        q: 'May I test on the kiosk?',
        also: 'T-007 waits for your merge · T-008 waits for your merge',
        asker: { label: 'Claude', where: '', id: 'claude-code', title: 'Kiosk test' },
      },
      fix: { kind: 'tasks', label: 'Review…', target: { domain: 'projects', project: 'exhibit-tour', task: 'T-001' } },
    }];

    const unsplit = HM.taskNeedRows(input);
    const unsplitExplicit = HM.taskNeedRows(input, { split: false });
    ok(JSON.stringify(unsplit) === JSON.stringify(FROZEN) && JSON.stringify(unsplitExplicit) === JSON.stringify(FROZEN),
      '★ split=false is byte-identical to today’s frozen literal', unsplit);

    const split = HM.taskNeedRows(input, { split: true });
    ok(split.length === 3 && HM.needsCount(split) === 3 && HM.needsCount(unsplit) === 1,
      '★ split=true produces 1 question row + 2 merge rows; needsCount is 3 vs 1', split.map((x) => x.key));

    const [qRow, m1, m2] = split;
    ok(qRow.key === 'tasks:projects/exhibit-tour' && qRow.waits.length === 0 && qRow.ask.also === '' && qRow.detail === 'T-001 asks: “May I test on the kiosk?”',
      'question row keeps only questions (waits empty, also empty)', qRow);
    ok(JSON.stringify(HM.snoozeItemOf(qRow)) === JSON.stringify(RULE.askItem('projects', 'exhibit-tour', 'T-001', 'May I test on the kiosk?')),
      '★ single question snooze key is askItem’s', HM.snoozeItemOf(qRow));

    ok(m1.key === 'tasks:projects/exhibit-tour:T-007' && m1.merge === true && m1.title === 'T-007 waits for your merge'
      && m1.short === 'exhibit-tour' && m1.project === 'exhibit-tour' && m1.detail === 'exhibit-tour'
      && m1.check.state === 'passed' && m1.check.by === 'Claude' && m1.check.words === 'Claude checked it: passed'
      && m1.fix.kind === 'tasks' && m1.fix.label === 'Review…' && m1.fix.target.task === 'T-007',
      'merge row without clash has expected fields and check words', m1);

    ok(m2.key === 'tasks:projects/exhibit-tour:T-008' && m2.merge === true && m2.clash === true && m2.title === 'T-008 clashes with main'
      && m2.detail === 'exhibit-tour · GitHub cannot merge it'
      && m2.check.state === 'asks' && m2.check.by === 'Ana’s Codex' && m2.check.words === 'Ana’s Codex asks for changes'
      && m2.fix.label === 'Open the project' && m2.fix.target.task === 'T-008',
      '★ merge row with clash says clashes with main, GitHub cannot merge it, and Open the project', m2);

    // Clash target branch: develop is said; missing or invalid base says "clashes on GitHub".
    const baseTitles = HM.taskNeedRows([{
      kind: 'tasks', domain: 'd', project: 'p',
      tasks: [
        { id: 'T-011', why: 'merge', clash: true, base: 'develop' },
        { id: 'T-012', why: 'merge', clash: true },
        { id: 'T-013', why: 'merge', clash: true, base: 'has space' },
        { id: 'T-014', why: 'merge', clash: true, base: 'bad<ref' },
        { id: 'T-015', why: 'merge', clash: true, base: 'a'.repeat(101) },
      ],
    }], { split: true }).map((x) => x.title);
    ok(baseTitles[0] === 'T-011 clashes with develop'
      && baseTitles.slice(1).every((t, i) => t === 'T-01' + (i + 2) + ' clashes on GitHub'),
      '★ clash title names develop, and falls back to "clashes on GitHub" when base is absent or invalid', baseTitles);

    // Every check.words shape.
    const shapes = HM.taskNeedRows([{
      kind: 'tasks', domain: 'd', project: 'p',
      tasks: [
        { id: 'T-001', why: 'merge', check: { state: 'passed' } },
        { id: 'T-002', why: 'merge', check: { state: 'changed', by: 'Claude' } },
        { id: 'T-003', why: 'merge', check: { state: 'none' } },
        { id: 'T-004', why: 'merge', check: { state: 'bogus' } },
      ],
    }], { split: true });
    ok(shapes.map((x) => x.check.words).join('|') === 'checked: passed|changed since the check|not checked|not checked',
      'all check.words variants match spec', shapes.map((x) => x.check));

    // homeNeeds passes split through.
    const hnPro = HM.homeNeeds({ taskNeeds: input, split: true });
    const hnSimple = HM.homeNeeds({ taskNeeds: input, split: false });
    ok(hnPro.length === 3 && hnSimple.length === 1, 'homeNeeds forwards split to taskNeedRows', [hnPro.length, hnSimple.length]);
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§5 snoozeItemOf() — stable key, not serious, changes on check or clash');
  {
    const mkM = (check, clash = false) => HM.taskNeedRows([{
      kind: 'tasks', domain: 'projects', project: 'exhibit-tour',
      tasks: [{ id: 'T-007', why: 'merge', clash, check }],
    }], { split: true })[0];

    const rNone = mkM({ state: 'none' }, false);
    const rPass = mkM({ state: 'passed', by: 'Claude' }, false);
    const rClash = mkM({ state: 'passed', by: 'Claude' }, true);
    const rChanged = mkM({ state: 'changed' }, false);

    const iNone = HM.snoozeItemOf(rNone);
    const iPass = HM.snoozeItemOf(rPass);
    const iClash = HM.snoozeItemOf(rClash);
    const iChanged = HM.snoozeItemOf(rChanged);

    ok(iNone.key === 'tasks:projects/exhibit-tour:T-007' && iNone.key === iPass.key && iPass.key === iClash.key,
      'same task keeps one stable snooze key across check and clash changes', [iNone.key, iPass.key, iClash.key]);
    ok(RULE.isSnoozable(iNone.key) && !RULE.isSerious(iNone.key) && RULE.snoozeMs(iNone.key) === RULE.SNOOZE_MS,
      '★ merge row key passes needs-snooze-rule grammar and is not serious (3 days)', iNone.key);

    const fps = [iNone, iPass, iClash, iChanged].map((x) => RULE.fingerprintOf(x));
    ok(new Set(fps).size === 4, '★ fingerprint differs for none, passed, clash, and changed', fps);

    const now = Date.parse('2026-12-29T10:00:00.000Z');
    const entry = { key: iPass.key, until: new Date(now + 24 * 3600e3).toISOString(), fingerprint: RULE.fingerprintOf(iPass) };
    ok(RULE.isSnoozed(iPass, entry, now) === true && RULE.isSnoozed(iClash, entry, now) === false && RULE.isSnoozed(iChanged, entry, now) === false,
      '★ put-off merge row stays put off while unchanged and comes back on clash or check change');

    // Finding 1: overKeys keeps a task/ask key put off in one level when it is still a need in the other wording (split true/false), and still forgets a task that is really over.
    const tnBoth = [
      {
        kind: 'tasks', domain: 'projects', project: 'exhibit-tour',
        tasks: [
          { id: 'T-001', why: 'blocked', question: 'Ready to ship?' },
          { id: 'T-007', why: 'merge', check: { state: 'passed', by: 'Claude' } },
        ],
      },
      {
        kind: 'tasks', domain: 'projects', project: 'only-merge',
        tasks: [{ id: 'T-008', why: 'merge', check: { state: 'none' } }],
      },
    ];
    const until = new Date(now + 24 * 3600e3).toISOString();
    const stored = [
      { key: 'tasks:projects/exhibit-tour:T-007', until },
      { key: 'asks:projects/exhibit-tour', until },
      { key: 'tasks:projects/only-merge:T-008', until },   // v4.26.1: a merge is put off by its task, in Simple too
      { key: 'tasks:projects/gone-proj:T-099', until },
    ];
    const lvPro = HM.homeLevels(HM.homeNeeds({ taskNeeds: tnBoth, split: true }), null, { rule: RULE, items: stored, now });
    const lvSimple = HM.homeLevels(HM.homeNeeds({ taskNeeds: tnBoth, split: false }), null, { rule: RULE, items: stored, now });
    ok(JSON.stringify(HM.overKeys(lvSimple, stored, true, lvPro)) === JSON.stringify(['tasks:projects/gone-proj:T-099']),
      '★ overKeys in Simple keeps Pro merge snooze (T-007) and still forgets gone task', HM.overKeys(lvSimple, stored, true, lvPro));
    ok(JSON.stringify(HM.overKeys(lvPro, stored, true, lvSimple)) === JSON.stringify(['tasks:projects/gone-proj:T-099']),
      '★ overKeys in Pro keeps Simple asks: and tasks: snoozes and still forgets gone task', HM.overKeys(lvPro, stored, true, lvSimple));
    const tnDone = [
      { kind: 'tasks', domain: 'projects', project: 'exhibit-tour', tasks: [{ id: 'T-001', why: 'blocked', question: 'Ready to ship?' }] },
      { kind: 'tasks', domain: 'projects', project: 'only-merge', tasks: [{ id: 'T-008', why: 'merge', check: { state: 'none' } }] },
    ];
    const lvProDone = HM.homeLevels(HM.homeNeeds({ taskNeeds: tnDone, split: true }), null, { rule: RULE, items: stored, now });
    const lvSimpleDone = HM.homeLevels(HM.homeNeeds({ taskNeeds: tnDone, split: false }), null, { rule: RULE, items: stored, now });
    const overAfterMerge = HM.overKeys(lvSimpleDone, stored, true, lvProDone);
    ok(overAfterMerge.includes('tasks:projects/exhibit-tour:T-007') && overAfterMerge.includes('tasks:projects/gone-proj:T-099'),
      '★ once T-007 is no longer waiting in either wording, its snooze is forgotten', overAfterMerge);
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§6 needs-near.js — nearOf order, never-fold with 12 needs, merge stamp, offer, escaping');
  {
    const mkNeed = (key, o = {}) => ({
      key, brain: o.brain || 'agents', level: o.level || 'amber',
      title: o.title || 'Need ' + key, detail: o.detail !== undefined ? o.detail : 'Detail ' + key,
      fix: o.fix || { kind: 'open', label: 'Open', target: { domain: 'projects', project: 'p1' } },
      snoozable: true, putItem: { key, word: o.title || key }, ...o,
    });

    const red1 = mkNeed('left:harness:codex', { level: 'red', title: 'Codex can’t save' });
    const ref1 = mkNeed('backup:token-refused', { brain: 'backup', title: 'GitHub refused token' });
    const failBk = mkNeed('backup:last-run-failed', { brain: 'backup', title: 'The last backup failed' });
    const q1 = mkNeed('tasks:d/p1', { question: true, ask: { id: 'T-001', q: 'Which one?' } });
    const m1 = HM.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'exhibit-tour', tasks: [{ id: 'T-007', why: 'merge', check: { state: 'passed', by: 'Claude' } }] }], { split: true })[0];
    const offer1 = mkNeed('offer:build:d/exhibit-tour', { cls: 'offer', project: 'exhibit-tour', title: 'Ana asks you to do T-012 Captions in a third language', detail: '20 min ago. Your agents do nothing until you accept.' });
    const price = mkNeed('models:cost:1', { brain: 'models', title: 'Model price rose', detail: 'Rose from $0.10 to $0.25.', fix: { kind: 'models', label: 'Look at it', target: 'ingest' } });
    const snd = mkNeed('team:c1', { brain: 'team', title: '5 pages ready to send', detail: 'from d · AI summary.', fix: { kind: 'send', label: 'Send 5', target: 'c1' } });
    const others = [1, 2, 3, 4].map((i) => mkNeed('other:' + i));

    // 12 needs total, scrambled in input.
    const twelve = NN.nearOf({ red: [red1], amber: [others[0], snd, offer1, others[1], m1, price, q1, others[2], failBk, ref1, others[3]], grey: [], put: [] });
    ok(twelve.near.map((x) => x.key).join() === 'left:harness:codex,backup:token-refused,backup:last-run-failed,tasks:d/p1,team:c1,models:cost:1',
      '★ 12 needs: red, refused, failed backup, question at top; Send and price never fold', twelve.near.map((x) => x.key));
    ok(twelve.rest.map((x) => x.key).join() === 'tasks:d/exhibit-tour:T-007,offer:build:d/exhibit-tour,other:1,other:2,other:3,other:4',
      '★ rest order: merge, colleague offer, then other rows', twelve.rest.map((x) => x.key));

    // Failed backup (both last-run-failed and merge-stopped) never folds even when 4 red rows stand before it.
    const reds = [1, 2, 3, 4].map((i) => mkNeed('r' + i, { level: 'red' }));
    const mergeStopped = mkNeed('backup:merge-stopped', { brain: 'backup', title: 'A backup stopped part-way' });
    const fbStay = NN.nearOf({ red: reds, amber: [others[0], m1, failBk, offer1, mergeStopped] });
    ok(fbStay.near.some((x) => x.key === 'backup:last-run-failed') && fbStay.near.some((x) => x.key === 'backup:merge-stopped'),
      '★ failed backup and merge-stopped never fold even behind 4 red rows', fbStay.near.map((x) => x.key));

    // Closed on GitHub without a merge: said, or the row waits for a merge that cannot come. Pro only; Simple's row is what it was.
    const closedRow = { domain: 'd', project: 'exhibit-tour', board: { needsYou: ['T-011'], tasks: [{ id: 'T-011', title: 'x', state: 'in-review', needsYou: 'merge', pr: '#11', github: { state: 'closed' } }] } };
    const cr = NS.taskNeedsRows([{ ...closedRow, on: true }]);
    const cSplit = HM.taskNeedRows(cr, { split: true })[0];
    ok(cr[0].tasks[0].closed === true && cSplit.detail === 'exhibit-tour · closed on GitHub without a merge', '★ a pull request closed without a merge says so', { cr, cSplit });
    ok(!JSON.stringify(HM.taskNeedRows(cr)).includes('closed on GitHub'), '…and not in Simple');

    // 3b: check.by containing `$&` is replaced literally, never as a RegExp replacement pattern.
    const mDollar = HM.taskNeedRows([{
      kind: 'tasks', domain: 'd', project: 'exhibit-tour',
      tasks: [{ id: 'T-010', why: 'merge', check: { state: 'passed', by: 'A$&B' } }],
    }], { split: true })[0];
    const dollarHtml = NN.needsNearHtml({ levels: { red: [], amber: [mDollar], grey: [], put: [] }, unchecked: {}, missing: [] });
    ok(words(dollarHtml).includes('A$&B checked it: passed'), '★ check.by with $& renders literally', words(dollarHtml));

    // Merge row rendering: passed vs asks/changed/none, icon, tooltip, full text, no agent id.
    const mAsks = HM.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'exhibit-tour', tasks: [{ id: 'T-008', why: 'merge', clash: true, check: { state: 'asks', by: 'Codex' } }] }], { split: true })[0];
    const mNone = HM.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'exhibit-tour', tasks: [{ id: 'T-009', why: 'merge', check: { state: 'none' } }] }], { split: true })[0];
    const html = NN.needsNearHtml({ levels: { red: [], amber: [m1, mAsks, offer1, mNone], grey: [], put: [] }, unchecked: {}, missing: [] }, { more: true, key: m1.key });

    ok(html.includes('data-icon="merge"') && html.includes('class="hn-check" data-check="passed"'), 'merge row has merge icon and passed stamp');
    const passedStamp = /<span class="hn-check" data-check="passed">[\s\S]*?<\/span><\/span>/.exec(html)?.[0] || '';
    const asksStamp = /<span class="hn-check" data-check="asks">[\s\S]*?<\/span><\/span>/.exec(html)?.[0] || '';
    const noneStamp = /<span class="hn-check" data-check="none">[\s\S]*?<\/span><\/span>/.exec(html)?.[0] || '';
    ok(passedStamp.includes('kit-mk-ready') && !passedStamp.includes('kit-mk-needs-you'), 'passed stamp uses markerShape(ready)', passedStamp);
    ok(asksStamp.includes('kit-mk-off') && !asksStamp.includes('kit-mk-ready') && !asksStamp.includes('kit-mk-needs-you'), 'asks stamp uses neutral markerShape(off)', asksStamp);
    ok(noneStamp.includes('kit-mk-off') && !noneStamp.includes('kit-mk-ready') && !noneStamp.includes('kit-mk-needs-you'), 'none stamp uses neutral markerShape(off)', noneStamp);
    ok(html.includes('title="T-007 waits for your merge · exhibit-tour · Claude checked it: passed"'), 'stamp is in the row’s title attribute');
    const fullFold = /id="hn-full-[^"]*"[^>]*><div>([\s\S]*?)<\/div><\/div>/.exec(html)?.[1] || '';
    ok(words(fullFold).includes('Claude checked it: passed'), 'stamp is in the opened full text', words(fullFold));
    ok(html.includes('class="hn-person"') && html.includes('data-icon="person"') && words(html).includes('exhibit-tour · 20 min ago. Your agents do nothing until you accept.'),
      'colleague offer row has round person mark and project · detail');

    // Hostile strings escaped; no raw agent id in words.
    const hostile = HM.taskNeedRows([{
      kind: 'tasks', domain: 'd', project: '<img src=x onerror=alert(1)>',
      tasks: [{ id: 'T-009', why: 'merge', clash: true, check: { state: 'passed', by: '<script>evil()</script>', agent: 'codex/secret-machine-1234' } }],
    }], { split: true })[0];
    const hHtml = NN.needsNearHtml({ levels: { red: [], amber: [hostile], grey: [], put: [] }, unchecked: {}, missing: [] });
    ok(!/<img\b|<script\b/.test(hHtml) && hHtml.includes('&lt;script&gt;evil()&lt;/script&gt;') && hHtml.includes('&lt;img src=x onerror=alert(1)&gt;'),
      '★ hostile strings in project and check.by are escaped');
    ok(!words(hHtml).includes('codex/secret-machine-1234') && !hHtml.includes('codex/secret-machine-1234'),
      '★ no raw agent id in row words or markup');
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
