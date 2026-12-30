#!/usr/bin/env node
/**
 * test-last-failure.js — a backup that failed is known after a restart too, until one worked (v4.26.0, brain/last-failure.js).
 * Offline, a temporary user-data folder, invented data; the real sync-job.js runs the jobs.
 */
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'last-failure-'));
const user = path.join(TMP, 'data'), dom = path.join(TMP, 'knowledge');
for (const d of [user, dom]) mkdirSync(d);
process.env.CURATOR_TEST_USER_DATA_DIR = user;
process.env.CURATOR_TEST_DOMAINS_DIR = dom;
const J = await import('../src/brain/sync-job.js');
const F = await import('../src/brain/last-failure.js');
const S = (await import('../src/brain/sync.js')).__testing;
const { backupNeeds } = await import('../src/brain/backup-needs.js');
const { getLastBackupFailurePath } = await import('../src/brain/paths.js');
const express = (await import('express')).default;
const syncRoute = (await import('../src/routes/sync.js')).default;
let pass = 0, fail = 0;
const ok = (c, n, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d === undefined ? '' : '\n      ' + JSON.stringify(d))); } };
const file = getLastBackupFailurePath();
const TOKEN = ['ghp', 'A'.repeat(36)].join('_');
const restart = () => { J.__resetSyncJobForTest(); F.__forgetLastFailureForTest(); };
const run = async (kind, code, opts = {}) => { try { await J.runSyncJob(kind, async () => { if (code) throw new Error('https://x:' + TOKEN + '@github.com/a/b said no'); return opts.result || {}; }, { describeError: () => ({ error: 'no ' + TOKEN, detail: TOKEN, code }), ...opts }); } catch { /* wanted */ } };
const code = () => (F.lastFailure() || {}).code || null;
let server = null;
try {
  await run('sync', 'sync-push-refused');
  ok(code() === 'sync-push-refused', 'control: a refused backup is known');
  restart();
  ok(code() === 'sync-push-refused', '★ and after a restart');
  ok(backupNeeds({ configured: true, lastBackupAt: '2026-12-28T00:00:00Z', pending: 0, lastRun: S.lastRunOf() }).map((x) => x.id).join() === 'last-run-failed', '★ so its row stands after a restart, before the next try');
  const text = readFileSync(file, 'utf8');
  ok(Object.keys(JSON.parse(text)).sort().join() === 'at,code,kind,v' && !/ghp_|github|http/.test(text), '★ only a kind, a code and a time: no text, address or token', text);
  ok(process.platform === 'win32' || (statSync(file).mode & 0o777) === 0o600, '0600');
  ok(!readdirSync(dom).length && !path.relative(user, file).startsWith('..'), 'beside the settings, never in the knowledge folder');
  await run('pull', null); restart();
  ok(code() === 'sync-push-refused', '★ a run that sent nothing does not end it');
  await run('auto-push', null, { record: false, result: { pushed: false } });
  ok(code() === 'sync-push-refused', 'nor an automatic one with nothing to send');
  await run('sync', 'sync-offline'); 
  ok(code() === 'sync-push-refused', 'nor a try without a network: the refusal still stands');
  await run('auto-push', null, { record: false, result: { pushed: true } }); restart();
  ok(code() === null && !existsSync(file), '★ an automatic backup that sent something ends it');
  await run('sync', 'sync-merge-conflict'); await run('sync', null); restart();
  ok(code() === null && !existsSync(file), '★ Back up now that worked ends it');
  await run('sync', 'sync-token-rejected'); await run('token', null); restart();
  ok(code() === null, 'a token GitHub accepted ends a refused token');
  await run('sync', 'sync-push-refused'); await run('token', null);
  ok(code() === 'sync-push-refused', 'but not another trouble');
  await run('disconnect', null);
  ok(code() === null && !existsSync(file), 'Disconnect: nothing to back up to');
  await run('auto-push', 'sync-push-refused', { record: false }); await run('sync', 'something-else');
  ok(code() === null && !existsSync(file), 'an automatic try, or an unknown code, is not kept');
  for (const bad of ['{', '{"kind":"sync","code":"' + TOKEN + '","at":"2026-12-28T00:00:00Z"}', '{"kind":"sync","code":"sync-push-refused","at":"x"}', 'null']) { writeFileSync(file, bad); restart(); ok(F.lastFailure() === null, 'a damaged file reads as nothing: ' + bad.slice(0, 24)); }
  ok(/^last-backup-failed\.json$/m.test(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')), 'the repo .gitignore lists it');

  // Route check: GET /api/sync/status exposes lastTry (kind, ok, code, at only; null after success or failed pull)
  const app = express();
  app.use('/api/sync', syncRoute);
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const getStatus = () => new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:' + server.address().port + '/api/sync/status', (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve(JSON.parse(body)));
    }).on('error', reject);
  });
  await run('sync', 'sync-push-refused');
  const stFail = await getStatus();
  ok(stFail.lastTry && Object.keys(stFail.lastTry).sort().join() === 'at,code,kind,ok'
    && stFail.lastTry.kind === 'sync' && stFail.lastTry.ok === false && stFail.lastTry.code === 'sync-push-refused'
    && typeof stFail.lastTry.at === 'string' && !/ghp_|github|http|said no/.test(JSON.stringify(stFail.lastTry)),
    '★ GET /api/sync/status lastTry after failed sync has kind, ok, code, at and nothing else', stFail.lastTry);
  await run('sync', 'sync-deletions-need-confirm');
  ok((await getStatus()).lastTry === null, 'the question before a deletion is no failed try: Cancel on Backup would come back after a reload');
  await run('sync', null);
  ok((await getStatus()).lastTry === null, 'GET /api/sync/status lastTry is null after a good sync');
  await run('pull', 'sync-push-refused');
  ok((await getStatus()).lastTry === null, 'GET /api/sync/status lastTry is null after a failed pull');
} finally { if (server) server.close(); rmSync(TMP, { recursive: true, force: true }); }
console.log(`\ntest-last-failure: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
