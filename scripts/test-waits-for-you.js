#!/usr/bin/env node
/**
 * OFFLINE — v4.24.1: WHAT LIGHTS THE DOT on the menu bar icon and the tray (shared/waits-for-you.js).
 *   §1 every kind of need Home can show has chosen: the rules, the classes and the row builders themselves are read
 *   §2 real rows, through Home's own functions: which light it, which do not; all of them stay in the list
 *   §3 the icon: ring or ring with a dot, and a tooltip that says what lights it
 *   §4 a part that could not be read keeps what it knew
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); } };
const section = (t) => console.log(`\n${t}`);
const NOW = Date.parse('2026-12-24T12:00:00Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();

const { LIGHTS_THE_DOT, needKind, waitsForYou } = await import('../src/public/next/shared/waits-for-you.js');
const HM = await import('../src/public/next/views/home/model.js');
const { needsOf } = await import('../src/brain/glance.js');
const { BACKUP_NEED_RULES, backupNeeds } = await import('../src/brain/backup-needs.js');
const { NEED_CLASSES } = await import('../src/public/next/shared/project-mark.js');
const { taskNeedsRows } = await import('../src/brain/needs-summary.js');
const { tokenState } = await import('../src/brain/github-access.js');
const T = await import('../desktop/lib/tray-glance.js');
const { keepKnown } = await import('../desktop/lib/tray-reader.js');
const words = await import('../src/public/next/shared/words.js');

section('§1 every kind has chosen');
{
  const chosen = (k) => Object.hasOwn(LIGHTS_THE_DOT, k);
  const miss = [...BACKUP_NEED_RULES.map((r) => 'backup:' + r.id), 'backup:lane', ...HM.TEAM_NEED_KINDS, ...NEED_CLASSES.map((c) => 'project:' + c)].filter((k) => !chosen(k));
  ok(miss.length === 0, '★ the backup rules, a team\'s kinds and a project\'s classes are all in the list', miss);
  // Setup's items: the word before the first ":" of the key each builder writes.
  const left = readFileSync(path.join(ROOT, 'src/public/next/views/setup/left.js'), 'utf8');
  const prefixes = [...new Set([...left.matchAll(/key: '([a-z]+)(?::|')/g)].map((m) => m[1]))].filter((p) => !['phone', 'layer', 'instructions'].includes(p));   // lines and a group's name, never an item
  ok(prefixes.length >= 5 && prefixes.every((p) => chosen('setup:' + p)), '★ and every kind of item of Setup\'s own list', prefixes.filter((p) => !chosen('setup:' + p)));
  // Home's own builders: a new `brain` word is a new kind.
  const home = readFileSync(path.join(ROOT, 'src/public/next/views/home/model.js'), 'utf8');
  const brains = [...new Set([...home.slice(home.indexOf('export function homeNeeds')).matchAll(/\bbrain: '([a-z]+)'/g)].map((m) => m[1]))].sort();
  ok(JSON.stringify(brains) === JSON.stringify(['agents', 'backup', 'cloud', 'models', 'setup', 'team', 'you']), 'a new source of needs in Home has to be named in needKind first', brains);
  ok(Object.values(LIGHTS_THE_DOT).every((v) => typeof v === 'boolean'), 'each says yes or no');
  ok(needKind({ key: 'agents:a/b:0', brain: 'agents', cls: 'something-new' }) === null && waitsForYou({ key: 'agents:a/b:0', brain: 'agents', cls: 'something-new' }) === false, 'an unknown kind does not light it');
}

section('§2 the rows');
const P = { domain: 'work', project: 'garden' };
const target = (x = {}) => ({ view: 'projects', tab: 'now', ...P, ...x });
const board = (tasks) => taskNeedsRows([{ on: true, ...P, orch: { orchestrator: 'cc/a' }, reports: [], board: { tasks } }]);
const team = (kind) => [{ key: kind + ':work/garden', kind, level: 'amber', title: kind, detail: '', ...P, fix: { kind: 'page', label: 'Read…', target: target() } }];
const project = (row) => ({ projects: [{ ...P, slug: 'garden', inUse: true, checkedAt: ago(1), savedAt: ago(5), needs: [{ needId: 'fix:0', tool: 'codex', snoozeKey: null, use: '', ...row }] }] });
const facts = (o = {}) => ({ now: NOW, summary: { projects: [] }, presence: null, rows: [], snoozes: [], overview: null, plan: null, team: { enabled: false, connections: [] }, sync: null, settled: new Set(), models: [], ...o });
const backup = (id, code) => ({ sync: { configured: true, needs: [{ id, fix: 'x', count: 3, days: 4, ...(code ? { code } : {}) }] } });
const CASES = [
  ['an agent asks (a blocked task)', { rows: board([{ id: 'T-001', state: 'blocked', needsYou: 'blocked', source: 'report', reportNote: 'Which printer?' }]) }, true],
  ['a task waits for your merge', { rows: board([{ id: 'T-002', state: 'in-review', needsYou: 'merge' }]) }, true],
  ['a person asks you to take a task or to plan', { rows: team('offer') }, true],
  ['the last backup failed', backup('last-run-failed', 'sync-push-refused'), true],
  ['the backup\'s token is refused', backup('token-refused'), true],
  ['a backup stopped in the middle', backup('merge-stopped'), true],
  ['nothing backed up yet', backup('never-backed-up'), false],
  ['changes not backed up for 3 days', backup('stale-changes'), true],
  ['a password or key is in the backup', backup('secret-in-repo'), true],
  ['a folder with its own git history', backup('nested-repo'), false],
  ['somebody\'s part was changed by another account', { rows: team('held-back') }, false],
  ['a handoff was not sent', { rows: team('not-sent') }, false],
  ['the team\'s tasks are not exchanged', { rows: team('team-stopped') }, false],
  ['an agent\'s instructions are old', { summary: project({ title: 'Codex · Instructions old', reason: 'Instructions old' }) }, false],
  ['an agent saves under another name', { summary: project({ title: 'Codex · Saves under another name', reason: 'Saves under another name' }) }, false],
  ['another computer saved newer handoffs', { summary: project({ kind: 'sync-incoming', title: 'Newer', computerName: 'Mac mini', computer: 'x' }) }, false],
  ['a model is gone', { models: [{ key: 'models:gone:m', kind: 'gone', job: 'build', title: 'M is gone', detail: 'x' }] }, false],
];
for (const [say, f, light] of CASES) {
  const rows = needsOf(facts(f));
  ok(rows.length === 1 && rows[0].waits === light, `${light ? 'dot   ' : 'no dot'} · ${say} (and it is in the list)`, rows);
}
// Setup's own list, in Home's words.
const lv = (item) => HM.homeLevels([], { known: true, items: [item] }).amber[0];
ok(waitsForYou(lv({ key: 'commit', kind: 'commit', level: 'amber', title: 'garden has notes to send', detail: '', projects: [P] })) === false, '★ no dot · notes to send (the owner\'s picture)');
ok(waitsForYou(lv({ key: 'harness:codex', kind: 'agent', level: 'amber', title: 'Codex', detail: '' })) === false, 'no dot · skills to add');
// The backup's token as the app makes its row: GitHub's facts → the token's state → Setup's list → Home.
{
  const REPO = 'ana/brain';
  const seen = (x) => ({ endsAt: null, checkedAt: ago(5), repos: { [REPO]: { opens: true, push: true } }, ...x });
  const inDays = (d) => new Date(NOW + d * 86400000).toISOString();
  const overview = (x) => { const st = tokenState({ token: true, writes: true, code: false, repos: [REPO], now: NOW, ...x });
    return { ok: true, v: 2, sections: [{ id: 'github', items: [], rows: [{ id: 'backup', kind: 'backup', name: 'Backup', owner: 'ana', can: 'rw', saved: true, ...st, stopped: st.stopped === true, endsAt: x.seen.endsAt, repos: [{ repo: REPO, name: 'brain', opens: x.seen.repos[REPO].opens }] }] }] }; };
  for (const [say, x, state, light] of [
    ['still works and ends in 10 days', { seen: seen({ endsAt: inDays(10) }) }, 'ends', false],
    ['is refused', { refused: true, seen: seen() }, 'refused', true],
    ['has ended', { seen: seen({ endsAt: inDays(-1) }) }, 'ended', true],
    ['opens its repository no more', { seen: seen({ repos: { [REPO]: { opens: false, push: false } } }) }, 'no-access', true],
    ['may only read', { seen: seen({ repos: { [REPO]: { opens: true, push: false } } }) }, 'read-only', true],
  ]) {
    const ov = overview(x);
    const rows = needsOf(facts({ overview: ov })).filter((r) => r.key === 'left:github:backup');
    ok(ov.sections[0].rows[0].state === state && rows.length === 1 && rows[0].level === 'amber' && rows[0].waits === light, `★ ${light ? 'dot   ' : 'no dot'} · the backup's token ${say} (amber, and in the list)`, [ov.sections[0].rows[0].state, rows]);
  }
}
{
  const s = { lastBackupAt: ago(9000), pending: 3, oldestPendingAt: ago(4 * 1440), now: NOW, report: { secretsInRepo: 1, nestedRepos: [] } };
  const lit = (configured) => { const needs = backupNeeds({ ...s, configured }); return needsOf(facts({ sync: { configured, needs } })).filter((r) => r.waits).map((r) => r.key).join(); };
  ok(lit(true) === 'backup:stale-changes,backup:secret-in-repo', 'the rules themselves: changes 4 days old and a key in the backup light it', lit(true));
  ok(lit(false) === '', '★ Backup never set up: dark', lit(false));
}
ok(waitsForYou({ key: 'you:cars', brain: 'you', level: 'grey' }) === false, 'no dot · choices in Health');

section('§3 the icon');
{
  const read = (needs) => ({ ok: true, needs, setup: { known: true }, working: [], missing: [] });
  const quiet = { key: 'a', title: 'garden has notes to send', detail: '', waits: false };
  const asks = { key: 'b', title: 'Project garden', detail: 'T-1 asks: “Which printer?”', waits: true };
  const merge = { key: 'c', title: 'Project shed', detail: 'T-2 waits for your merge', waits: true };
  const dot = (r, lastCallAt = null) => T.dotOf(r, words, NOW, lastCallAt);
  ok(JSON.stringify(dot(read([quiet]))) === JSON.stringify({ state: 'idle', tip: 'The Curator · quiet' }), '★ notes to send: the ring alone', dot(read([quiet])));
  ok(JSON.stringify(dot(read([quiet, asks]))) === JSON.stringify({ state: 'needs', tip: 'The Curator · Project garden: T-1 asks: “Which printer?”' }), '★ an agent asks: the corner dot, and the tooltip says what', dot(read([quiet, asks])));
  ok(dot(read([asks]), NOW).state === 'both' && T.dotOf(read([asks]), words, NOW + T.CALL_LIT_MS, NOW).state === 'needs', 'a call now lights both dots; 30 s later only the corner dot stays');
  ok(dot(read([asks, quiet, merge])).tip.endsWith(' · 1 more'), 'two that wait: the first, and 1 more (the quiet one is not counted)', dot(read([asks, quiet, merge])).tip);
  const long = dot(read([{ ...asks, detail: 'T-1 asks: “' + 'word '.repeat(60) + '”' }, merge])).tip;
  ok(long.length <= 127 && long.endsWith(' · 1 more'), 'Windows shows 127 characters: cut before “1 more”', [long.length, long]);
  ok(JSON.stringify(dot(null)) === JSON.stringify({ state: 'idle', tip: 'The Curator' }) && JSON.stringify(dot({ ok: true })) === JSON.stringify({ state: 'idle', tip: 'The Curator · quiet' }), 'nothing read: "The Curator"; quiet reading: "The Curator · quiet"');
  const rows = T.glanceRows(read([quiet]), { words, age: () => null }).rows;
  ok(rows.some((r) => r.label === 'Needs you') && rows.some((r) => r.mark === 'need' && /notes to send/.test(r.label)), '★ the menu still lists it under “Needs you”, with its ◆');
  const main = readFileSync(path.join(ROOT, 'desktop/main.js'), 'utf8');
  ok(/const \{ state, tip \} = dotOf\(/.test(main) && !/reading\.needs/.test(main), 'WEAK (source scan): the icon asks dotOf and nothing else');
}

section('§4 a part that could not be read');
{
  const last = { ok: true, readAt: ago(5), needs: [{ key: 'tasks:work/garden', title: 'x', detail: '', waits: true }], setup: { known: true }, missing: [] };
  const next = keepKnown({ ok: true, readAt: ago(0), needs: [], setup: { known: true }, missing: ['tasks'] }, last);
  ok(T.dotOf(next, words).state === 'needs', 'a question known a moment ago keeps the dot');
  ok(T.dotOf(keepKnown({ ok: true, needs: [], setup: { known: true }, missing: [] }, last), words).state === 'idle', 'answered: the dot goes');
}

console.log(`\n${failed ? '✗' : '✓'} test-waits-for-you: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
