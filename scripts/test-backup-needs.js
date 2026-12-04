#!/usr/bin/env node
/**
 * v4.12.0 (C-10 · C-9): src/brain/backup-needs.js (rules as data, pure) and
 * src/brain/time-machine.js (a fake tmutil through an injected execFile).
 *
 *   §1 Every rule fires ALONE from a quiet state; nothing fires on the quiet
 *      state or on the NOT_NEEDS states (incoming changes, another computer's
 *      old backup, originals); the stale rule's 3-day boundary at ±1 ms;
 *      oldestPendingAt null ⇒ no stale need (never a guess); Sync not connected
 *      ⇒ no needs; the primary rule.
 *   §2 Time Machine: no destination, included, excluded, a timeout, a missing
 *      binary, not macOS, an unparseable answer — and the 10-minute cache.
 */
const bn = await import('../src/brain/backup-needs.js');
const tm = await import('../src/brain/time-machine.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

const NOW = Date.parse('2026-12-04T09:00:00.000Z');
const D = 24 * 60 * 60 * 1000;
const quiet = {
  configured: true, lastBackupAt: '2026-12-04T08:00:00.000Z', lastRun: { ok: true, code: null }, token: 'works',
  mergeInProgress: false, pending: 0, oldestPendingAt: null, now: NOW, report: { secretsInRepo: 0, nestedRepos: [] },
};
const ids = (s) => bn.backupNeeds(s).map((n) => n.id);

section('§1 rules alone');
ok(ids(quiet).length === 0, 'quiet: no needs');
const alone = {
  'never-backed-up': { lastBackupAt: null },
  'last-run-failed': { lastRun: { ok: false, code: 'sync-remote-ahead' } },
  'token-refused': { token: 'refused' },
  'merge-stopped': { mergeInProgress: true },
  'stale-changes': { pending: 14, oldestPendingAt: new Date(NOW - 4 * D).toISOString() },
  'secret-in-repo': { report: { secretsInRepo: 1, nestedRepos: [] } },
  'nested-repo': { report: { secretsInRepo: 0, nestedRepos: ['vault'] } },
};
for (const [id, over] of Object.entries(alone)) {
  const got = ids({ ...quiet, ...over });
  ok(got.length === 1 && got[0] === id, `${id} fires alone`, JSON.stringify(got));
}
ok(bn.BACKUP_NEED_RULES.map((r) => r.id).join() === Object.keys(alone).join(), 'every rule is exercised, in order');
const stale = bn.backupNeeds({ ...quiet, pending: 14, oldestPendingAt: new Date(NOW - 4 * D).toISOString() })[0];
ok(stale.days === 4 && stale.count === 14 && stale.fix === 'back-up-now', 'the stale need says days and count');
ok(ids({ ...quiet, pending: 3, oldestPendingAt: new Date(NOW - 3 * D).toISOString() }).includes('stale-changes'), 'exactly 3 days: a need');
ok(!ids({ ...quiet, pending: 3, oldestPendingAt: new Date(NOW - 3 * D + 1).toISOString() }).includes('stale-changes'), '3 days − 1 ms: not yet');
ok(!ids({ ...quiet, pending: 3, oldestPendingAt: null }).includes('stale-changes'), 'oldestPendingAt unknown: no stale need');
ok(!ids({ ...quiet, pending: 0, oldestPendingAt: new Date(NOW - 9 * D).toISOString() }).includes('stale-changes'), 'nothing pending: no stale need');
ok(!ids({ ...quiet, lastRun: { ok: false, code: 'sync-offline' } }).length, 'an offline run is not a need (it fixes itself)');
ok(!ids({ ...quiet, lastRun: null }).length, 'no last run (after a restart): not a need');
// NOT_NEEDS states draw nothing.
ok(ids({ ...quiet, incoming: 3, otherComputers: [{ lastBackupAt: '2026-10-01T00:00:00.000Z' }], originals: { count: 97 } }).length === 0, 'incoming, an old other backup, originals: no needs');
ok(JSON.stringify(bn.NOT_NEEDS) === '["incoming-changes","other-computer-old-backup","originals"]', 'NOT_NEEDS pinned');
ok(bn.backupNeeds({ ...quiet, configured: false, lastBackupAt: null, token: 'refused' }).length === 0, 'not connected: no needs');
ok(bn.backupPrimary({ pending: 0, needs: [] }) === null, 'primary: nothing to send and no need → secondary');
ok(bn.backupPrimary({ pending: 2, needs: [] }) === 'back-up-now' && bn.backupPrimary({ pending: 0, needs: [{ id: 'x' }] }) === 'back-up-now', 'primary: pending or a need');
ok(bn.STALE_MS === 3 * D, 'STALE_MS = 3 days');

section('§2 Time Machine');
let calls = [];
function fake(answers, extra = {}) {
  calls = [];
  tm.__setTimeMachineDepsForTest({
    platform: 'darwin', exists: () => true, home: '/Users/x',
    execFile: (f, args, opts, cb) => {
      calls.push({ f, args, opts });
      const a = answers[args[0]];
      setImmediate(() => (typeof a === 'function' ? a(cb) : cb(a.err || null, a.out || '', a.errOut || '')));
    },
    ...extra,
  });
}
fake({ destinationinfo: { err: new Error('exit 1'), out: '', errOut: 'tmutil: No destinations configured.' } });
ok(await tm.timeMachineState('/Users/x/brain') === 'no-disk', 'no destination → no-disk');
ok(calls.length === 1 && calls[0].f === '/usr/bin/tmutil' && calls[0].args[0] === 'destinationinfo' && calls[0].opts.timeout === 3000, 'argv, absolute path, 3 s timeout');
ok(!calls.some((c) => c.args.includes('latestbackup')), 'never latestbackup');
fake({ destinationinfo: { out: '====\nName          : Backup\nKind          : Local\n' }, isexcluded: { out: '[Included]    /Users/x/brain\n[Included]    /Users/x\n' } });
ok(await tm.timeMachineState('/Users/x/brain') === 'included', 'a disk and all included → included');
ok(JSON.stringify(calls[1].args) === '["isexcluded","/Users/x/brain","/Users/x"]', 'the folder and its ancestors up to home', JSON.stringify(calls[1].args));
fake({ destinationinfo: { out: 'Name : Backup\n' }, isexcluded: { out: '[Included]    /Users/x/brain\n[Excluded]    /Users/x\n' } });
ok(await tm.timeMachineState('/Users/x/brain') === 'excluded', 'an excluded ancestor → excluded');
fake({ destinationinfo: (cb) => cb(Object.assign(new Error('timeout'), { killed: true, signal: 'SIGTERM' }), '', '') });
ok(await tm.timeMachineState('/Users/x/brain') === null, 'a timeout → null (say nothing)');
fake({ destinationinfo: { out: 'something odd' } });
ok(await tm.timeMachineState('/Users/x/brain') === null, 'an unparseable answer → null');
fake({ destinationinfo: { out: 'Name : Backup\n' }, isexcluded: { out: 'garbage' } });
ok(await tm.timeMachineState('/Users/x/brain') === null, 'an unparseable isexcluded → null');
fake({}, { exists: () => false });
ok(await tm.timeMachineState('/Users/x/brain') === null && calls.length === 0, 'tmutil missing → null, nothing run');
fake({}, { platform: 'win32' });
ok(await tm.timeMachineState('C:/x') === null && calls.length === 0, 'Windows → null, nothing run');
fake({ destinationinfo: { err: new Error('x'), errOut: 'No destinations configured' } });
await tm.timeMachineState('/Users/x/brain', 1000);
await tm.timeMachineState('/Users/x/brain', 1000 + 9 * 60 * 1000);
ok(calls.length === 1, 'cached for 10 minutes');
await tm.timeMachineState('/Users/x/brain', 1000 + 10 * 60 * 1000);
ok(calls.length === 2, 'asked again after 10 minutes');
tm.__setTimeMachineDepsForTest(null);

console.log(`\ntest-backup-needs: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
