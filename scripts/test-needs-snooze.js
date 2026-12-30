#!/usr/bin/env node
/**
 * v4.13.0 (N-8, CONTRACT §1.8, §6-3): "Not now · back in 3 days" — the rule
 * (src/public/next/shared/needs-snooze-rule.js, pure) and the store + routes
 * (src/routes/needs.js), through a real Express app.
 *
 *   §1 The rule: every need may be put off (v4.26.0), a serious one for one day and still counted, any other for three;
 *      nothing outside the grammar; an OK only for the closed list, never for NEVER_FOR_GOOD.
 *   §2 isSnoozed: false once now ≥ until, and when the fingerprint differs
 *      (the need CHANGED → it comes back early).
 *   §3 The routes: PUT/GET/DELETE; 400 not-snoozable for backup:* / team:* /
 *      unknown; 400 invalid-body; 409 too-many past 200; expired pruned on
 *      read; a hand-edited far "until" held to 3 days.
 *   §4 This computer only: the file is in the user-data folder, never under
 *      the knowledge folder, and Sync never sees it.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR / HOME.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'needs-snooze-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const R = await import('../src/public/next/shared/needs-snooze-rule.js');
const paths = await import('../src/brain/paths.js');
const config = await import('../src/brain/config.js');
const express = (await import('express')).default;
const needs = await import('../src/routes/needs.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

section('§1 what may be put off, for how long, and what never goes for good');
{
  const h = (r) => R.harnessNeedKey('projects', 'curator', 'cursor', r);
  const three = [R.healthChoicesKey('projects'), h('skills-old'), h('instructions-old'), h('set-up-later'), h('no-save-yet'), 'agents:folders', 'agents:incoming',
    'team:conn1', 'tasks:projects/curator', 'left:project:projects/curator', 'cloud:came', 'offer:build:u1', 'backup:lane', 'prj:projects/curator:task:T-007', 'setup'];
  const one = ['backup:stale-changes', 'backup:last-run-failed', 'backup:never-backed-up', 'backup:secret-in-repo', 'backup:token-refused', 'backup:merge-stopped', 'backup:nested-repo',
    'backup:something-new', 'cant:codex', 'refused:team-stopped:x', 'models:gone:some/model:', 'left:github:backup', 'way:d/p:lane', ...R.SERIOUS_REASONS.map(h)];
  for (const k of three) ok(R.isSnoozable(k) && !R.isSerious(k) && R.snoozeMs(k) === 3 * 86400000 && !R.countsWhilePutAway(k), `three days, out of the number: ${k}`);
  for (const k of one) ok(R.isSnoozable(k) && R.isSerious(k) && R.snoozeMs(k) === 86400000 && R.countsWhilePutAway(k), `★ one day, and it stays in the number: ${k}`);
  const no = ['whatever', 'whatever:x', 'you:projects:health-choices:extra', 'you::health-choices', 'agents:projects:antigravity:skills-old', 'agents:../x/curator:antigravity:skills-old',
    h('no-such-reason'), 'ok:handoff-cut:x', 'backup:<script>', 'backup:a b', '', null, 42, 'x'.repeat(300), `${R.healthChoicesKey('projects')}\n`, 'backup:x\n', 'constructor:x', 'toString'];
  for (const k of no) ok(!R.isSnoozable(k) && !R.isSerious(k), `outside the grammar: ${JSON.stringify(k).slice(0, 70)}`);
  // THE GUARD: what may never be put away for good.
  ok(!R.OK_MATTERS.some((m) => R.NEVER_FOR_GOOD.includes(m)) && R.NEVER_FOR_GOOD.length >= 11, '★ the two lists have nothing in common');
  for (const m of R.NEVER_FOR_GOOD) ok(!R.isOkKey(R.okKey(m, 'x')), `★ never for good: ${m}`);
  for (const k of [...three, ...one]) ok(!R.isOkKey(k) && !R.isOkKey('ok:' + k), `no need takes an OK: ${k}`);
  for (const m of R.OK_MATTERS) ok(R.isOkKey(R.okKey(m, 'a/b:c')) && R.isOkKey(R.okKey(m, 'Ime z ž')), `an OK: ${m}`);
  for (const [w, id] of Object.entries(R.REASON_ID_OF_WORD)) ok(R.isSnoozable(h(id)), `the reason word "${w}" can be put off`);
}

section('§2 isSnoozed: expiry, and the need returns when it changes');
{
  const now = Date.parse('2026-12-05T10:00:00Z');
  const item = { key: R.healthChoicesKey('projects'), count: 3, word: 'choices wait' };
  const entry = { key: item.key, until: new Date(now + R.SNOOZE_MS).toISOString(), fingerprint: R.fingerprintOf(item) };
  ok(R.isSnoozed(item, entry, now), 'snoozed right after');
  ok(R.isSnoozed(item, entry, now + R.SNOOZE_MS - 1), '…1 ms before the end');
  ok(!R.isSnoozed(item, entry, now + R.SNOOZE_MS), '★ not snoozed once now ≥ until');
  ok(!R.isSnoozed({ ...item, count: 4 }, entry, now), '★ 3 choices became 4 → it comes back at once (fingerprint differs)');
  ok(!R.isSnoozed({ ...item, word: 'other words' }, entry, now), 'new words → back');
  ok(!R.isSnoozed(item, { ...entry, until: new Date(now + 366 * 864e5).toISOString() }, now) && R.isSnoozed(item, entry, now - 60000), '★ pressed while the clock was a year ahead: it does not count; a minute’s step back changes nothing');
  ok(R.isSerious('asks:d/p:T-007') && !R.isSerious('tasks:d/p'), 'a question of an agent is serious, a merge that waits is not');
  const b = R.backupItem({ id: 'stale-changes', count: 20 }), be = { key: b.key, until: new Date(now + R.SERIOUS_MS).toISOString(), fingerprint: R.fingerprintOf(b), n: 20 };
  const bi = (count) => R.isSnoozed(R.backupItem({ id: 'stale-changes', count }), be, now);
  ok(bi(20) && bi(40) && !bi(41), '★ backup: a few more changes stay put off, more than twice as many do not');
  const sec = (count) => R.fingerprintOf(R.backupItem({ id: 'secret-in-repo', count }));
  ok(sec(1) !== sec(2), '★ one more secret in the backup is a new matter');
  ok(!R.isSnoozed({ key: 'whatever' }, { ...entry, key: 'whatever', fingerprint: R.fingerprintOf({ key: 'whatever' }) }, now), '★ an entry can never snooze a Backup need');
  ok(!R.isSnoozed(item, null, now) && !R.isSnoozed(item, { ...entry, key: R.healthChoicesKey('other') }, now), 'no entry / another key → not snoozed');
  ok(R.fingerprintOf(item) === R.fingerprintOf({ ...item }) && /^f1-[0-9a-f]{8}$/.test(R.fingerprintOf(item)), 'fingerprint is stable and short');
  ok(R.isFingerprint(R.fingerprintOf(item)) && !R.isFingerprint('<script>') && !R.isFingerprint(''), 'fingerprint shape');
}

section('§3 the routes');
const app = express();
app.use(express.json());
app.use('/api/needs', needs.default);
const server = http.createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/api/needs/snooze`;
const req = async (method, body) => {
  const r = await fetch(base, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
let NOW = Date.parse('2026-12-05T10:00:00Z');
needs.__setNeedsClockForTest(() => NOW);
{
  const g0 = await req('GET');
  ok(g0.status === 200 && g0.body.ok === true && Array.isArray(g0.body.items) && g0.body.items.length === 0, 'GET with nothing snoozed → []', JSON.stringify(g0.body));
  const key = R.healthChoicesKey('projects');
  const fp = R.fingerprintOf({ key, count: 3 });
  const p1 = await req('PUT', { key, fingerprint: fp });
  ok(p1.status === 200 && p1.body.item && p1.body.item.until === new Date(NOW + R.SNOOZE_MS).toISOString(), 'PUT → until = now + 3 days', JSON.stringify(p1.body));
  const g1 = await req('GET');
  ok(g1.body.items.length === 1 && g1.body.items[0].key === key && g1.body.items[0].fingerprint === fp && g1.body.now === new Date(NOW).toISOString(), 'GET lists it with now');
  // one day for what is serious; how many there were is kept with it
  const pb = await req('PUT', { key: 'backup:stale-changes', fingerprint: fp, n: 20 });
  ok(pb.body.item.until === new Date(NOW + 86400000).toISOString() && pb.body.item.n === 20, '★ a backup need: until tomorrow', JSON.stringify(pb.body));
  await req('DELETE', { key: 'backup:stale-changes' });
  // OK: for good, for that happening, and only for the closed list
  const okk = R.okKey('handoff-cut', 'projects/curator');
  const o1 = await req('PUT', { key: okk, fingerprint: fp, ok: true });
  ok(o1.status === 200 && o1.body.item.ok === true && !o1.body.item.until, 'OK is kept without an end', JSON.stringify(o1.body));
  for (const k of ['backup:last-run-failed', 'backup:secret-in-repo', 'cant:codex', 'refused:x', 'models:gone:x', 'left:github:backup', key, ...R.NEVER_FOR_GOOD.map((m) => 'ok:' + m + ':x')]) {
    const r = await req('PUT', { key: k, fingerprint: fp, ok: true });
    ok(r.status === 400 && r.body.code === 'never-for-good', `★ the server refuses an OK on ${k}`, JSON.stringify(r.body));
  }
  NOW += 400 * 86400000;
  ok((await req('GET')).body.oks.some((e) => e.key === okk), '★ a year later it still holds');
  NOW -= 400 * 86400000;
  await req('PUT', { key: okk, fingerprint: 'f1-11111111', ok: true });
  ok((await req('GET')).body.oks.filter((e) => e.key === okk).length === 1, 'one place holds one: the newest happening');
  await Promise.all(['a', 'b', 'c', 'd'].map((x) => req('PUT', { key: 'need:' + x, fingerprint: fp })));
  ok((await req('GET')).body.items.filter((e) => e.key.startsWith('need:')).length === 4, '★ four quick presses: none lost');
  for (const x of ['a', 'b', 'c', 'd']) await req('DELETE', { key: 'need:' + x });
  // a backup that worked ends what was put off about the one before; a failed one, or one that only fetched, ends nothing
  const SJ = await import('../src/brain/sync-job.js');
  for (const k of ['backup:last-run-failed', 'backup:stale-changes', 'backup:secret-in-repo']) await req('PUT', { key: k, fingerprint: fp });
  await SJ.runSyncJob('sync', async () => { throw new Error('no'); }).catch(() => {}); await SJ.runSyncJob('pull', async () => ({}));
  ok((await req('GET')).body.items.filter((e) => /^backup:/.test(e.key)).length === 3, '★ a failed backup and Get only end no Not now');
  await SJ.runSyncJob('sync', async () => ({ ok: true }));
  ok((await req('GET')).body.items.filter((e) => /^backup:/.test(e.key)).map((e) => e.key).join() === 'backup:secret-in-repo', '★ a backup that worked does; a secret in the backup stays put off');
  await req('DELETE', { key: 'backup:secret-in-repo' });
  // refusals
  for (const k of ['ok:handoff-cut:x', R.harnessNeedKey('projects', 'curator', 'claude-code', 'no-such'), 'whatever']) {
    const r = await req('PUT', { key: k, fingerprint: 'f1-00000000' });
    ok(r.status === 400 && r.body.code === 'not-snoozable', `★ PUT ${k} → 400 not-snoozable`, JSON.stringify(r.body));
  }
  for (const b of [[], { key, fingerprint: fp, n: -1 }, { key, fingerprint: fp, ok: false }, { key }, { fingerprint: fp }, { key, fingerprint: fp, until: '2099-01-01' }, { key, fingerprint: '<bad>' }, { key: 5, fingerprint: fp }]) {
    const r = await req('PUT', b);
    ok(r.status === 400 && r.body.code === 'invalid-body', `PUT ${JSON.stringify(b)} → 400 invalid-body`, JSON.stringify(r.body));
  }
  ok((await req('DELETE', { key, extra: 1 })).body.code === 'invalid-body', 'DELETE with another key → invalid-body');
  // expiry pruned on read
  NOW += R.SNOOZE_MS;
  const g2 = await req('GET');
  ok(g2.body.items.length === 0, '★ an expired snooze is pruned on read');
  NOW = Date.parse('2026-12-05T10:00:00Z');
  // a hand-edited far "until" is held to 3 days
  writeFileSync(paths.getNeedsSnoozePath(), JSON.stringify({ v: 1, items: [
    { key, until: '2099-01-01T00:00:00.000Z', fingerprint: fp, snoozedAt: new Date(NOW).toISOString() },
    { key: 'whatever', until: '2099-01-01T00:00:00.000Z', fingerprint: fp, snoozedAt: new Date(NOW).toISOString() },
  ] }));
  const g3 = await req('GET');
  ok(g3.body.items.length === 1 && g3.body.items[0].until === new Date(NOW + R.SNOOZE_MS).toISOString(), '★ a hand-edited far "until" is held to 3 days; a key outside the grammar is dropped on read', JSON.stringify(g3.body.items));
  // DELETE
  const d1 = await req('DELETE', { key });
  ok(d1.status === 200 && d1.body.ok === true && (await req('GET')).body.items.length === 0, 'DELETE removes it');
  // too many
  writeFileSync(paths.getNeedsSnoozePath(), JSON.stringify({ v: 1, items: Array.from({ length: 200 }, (_, i) => ({
    key: R.harnessNeedKey('projects', `p${i}`, 'cursor', 'skills-old'), until: new Date(NOW + 1000).toISOString(), fingerprint: 'f1-00000000', snoozedAt: new Date(NOW).toISOString() })) }));
  const tm = await req('PUT', { key, fingerprint: fp });
  ok(tm.status === 409 && tm.body.code === 'too-many', '★ the 201st live snooze → 409 too-many', JSON.stringify(tm.body));
  const re = await req('PUT', { key: R.harnessNeedKey('projects', 'p0', 'cursor', 'skills-old'), fingerprint: 'f1-11111111' });
  ok(re.status === 200, 're-snoozing an existing key at the cap replaces it');
  // a damaged file reads as nothing snoozed, and the next write replaces it
  writeFileSync(paths.getNeedsSnoozePath(), '{not json');
  ok((await req('GET')).body.items.length === 0, 'a damaged file → nothing snoozed (every need shows)');
  ok((await req('PUT', { key, fingerprint: fp })).status === 200, '…and the next write replaces it');
}

section('§4 this computer only');
{
  const file = paths.getNeedsSnoozePath();
  const dom = path.resolve(config.getDomainsDir());
  ok(existsSync(file), 'the file exists after a PUT');
  ok(!path.resolve(file).startsWith(dom + path.sep) && path.resolve(file).startsWith(path.resolve(process.env.CURATOR_TEST_USER_DATA_DIR)), '★ it lives in the user-data folder, never under the knowledge folder', file);
  ok(!existsSync(path.join(dom, 'needs-snooze.json')) && !existsSync(path.join(dom, '.curator', 'needs-snooze.json')), 'nothing was written into the knowledge folder');
  const gi = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', '.gitignore'), 'utf8');
  ok(/^needs-snooze\.json$/m.test(gi), 'the repo .gitignore lists it (REPO mode puts user data beside the source)');
}

server.close();
needs.__setNeedsClockForTest(null);
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-needs-snooze: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
