#!/usr/bin/env node
/**
 * v4.13.0 (N-8, CONTRACT §1.8, §6-3): "Not now · back in 3 days" — the rule
 * (src/public/next/shared/needs-snooze-rule.js, pure) and the store + routes
 * (src/routes/needs.js), through a real Express app.
 *
 *   §1 The rule: Health choices, Skills old, Instructions old, Set up later and
 *      No save yet may be snoozed; every Backup need, a Team's brain send, a
 *      failure / refusal / cost, "Saves under another name", "Not connected"
 *      and any unknown grammar may NOT.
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

section('§1 what may be snoozed');
{
  const yes = [
    R.healthChoicesKey('projects'),
    R.harnessNeedKey('projects', 'curator', 'antigravity', 'skills-old'),
    R.harnessNeedKey('projects', 'curator', 'claude-code', 'instructions-old'),
    R.harnessNeedKey('projects', 'curator', 'cursor', 'set-up-later'),
    R.harnessNeedKey('projects', 'curator', 'opencode', 'no-save-yet'),
  ];
  for (const k of yes) ok(R.isSnoozable(k), `snoozable: ${k}`);
  const no = [
    'backup:stale-changes', 'backup:last-run-failed', 'backup:never-backed-up', 'backup:secret-in-repo',
    'team:send:projects', 'team:projects:send',
    R.harnessNeedKey('projects', 'curator', 'claude-code', 'saves-under-another-name'),
    R.harnessNeedKey('projects', 'curator', 'claude-code', 'not-connected'),
    ...R.NEVER_SNOOZABLE_REASONS.map((r) => R.harnessNeedKey('projects', 'curator', 'antigravity', r)),
    'you:projects:compare-all-cost', 'you:projects:health-choices:extra', 'you::health-choices',
    'agents:projects:antigravity:skills-old', 'agents:../x/curator:antigravity:skills-old', 'agents:projects/curator:../x:skills-old',
    '', null, 42, 'x'.repeat(300), `${R.healthChoicesKey('projects')}\n`,
  ];
  for (const k of no) ok(!R.isSnoozable(k), `★ NOT snoozable: ${JSON.stringify(k).slice(0, 70)}`);
  // DUMB CROSS-CHECK: the §6-3 exclusions by their P7-4 words.
  for (const w of ['Saves under another name', 'Not connected']) {
    ok(!R.isSnoozable(R.harnessNeedKey('d', 'p', 'cursor', R.REASON_ID_OF_WORD[w])), `★ the P7-4 word "${w}" is never snoozable`);
  }
  // v4.17.0 (owner rule A9): "Skills old" is no longer a need, so no word maps to it;
  // a snooze stored before still reads (the id stays snoozable).
  ok(!Object.prototype.hasOwnProperty.call(R.REASON_ID_OF_WORD, 'Skills old') && R.isSnoozable(R.harnessNeedKey('d', 'p', 'cursor', 'skills-old')),
    'A9: "Skills old" is no word any more; a stored skills-old snooze key still parses');
  for (const w of ['Instructions old', 'No save yet']) {
    ok(R.isSnoozable(R.harnessNeedKey('d', 'p', 'cursor', R.REASON_ID_OF_WORD[w])), `the P7-4 word "${w}" is snoozable`);
  }
  ok(R.SNOOZE_MS === 3 * 24 * 3600 * 1000, 'SNOOZE_MS is 3 days');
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
  ok(!R.isSnoozed({ key: 'backup:stale-changes' }, { ...entry, key: 'backup:stale-changes', fingerprint: R.fingerprintOf({ key: 'backup:stale-changes' }) }, now), '★ an entry can never snooze a Backup need');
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
  // refusals
  for (const k of ['backup:stale-changes', 'team:projects:send', R.harnessNeedKey('projects', 'curator', 'claude-code', 'saves-under-another-name'), 'whatever']) {
    const r = await req('PUT', { key: k, fingerprint: 'f1-00000000' });
    ok(r.status === 400 && r.body.code === 'not-snoozable', `★ PUT ${k} → 400 not-snoozable`, JSON.stringify(r.body));
  }
  for (const b of [[], { key }, { fingerprint: fp }, { key, fingerprint: fp, until: '2099-01-01' }, { key, fingerprint: '<bad>' }, { key: 5, fingerprint: fp }]) {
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
    { key: 'backup:stale-changes', until: '2099-01-01T00:00:00.000Z', fingerprint: fp, snoozedAt: new Date(NOW).toISOString() },
  ] }));
  const g3 = await req('GET');
  ok(g3.body.items.length === 1 && g3.body.items[0].until === new Date(NOW + R.SNOOZE_MS).toISOString(), '★ a hand-edited far "until" is held to 3 days; a hand-added Backup key is dropped on read', JSON.stringify(g3.body.items));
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
