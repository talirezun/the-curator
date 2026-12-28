#!/usr/bin/env node
/**
 * test-cloud-config-records.js: what this computer remembers for "Claude may also record" (src/brain/cloud-config.js).
 *
 *   §1  tick one more brain
 *   §2  the switch, as every computer sees it
 *   §3  how many saves wait, kept ten minutes
 *   §4  nobody who does not record notices anything
 *   §5  a file of this computer that cannot be used is never overwritten
 * A temporary folder; no network. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-records-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1'; mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR);
const C = await import('../src/brain/cloud-config.js');
const { cloudSettingsDir } = await import('../src/brain/paths.js');
if (typeof C.tickCloudDomain !== 'function' || typeof C.noteCloudRecording !== 'function' || typeof C.keepSavesCount !== 'function' || typeof C.savesCountKept !== 'function') { ok(false, 'cloud-config.js exports tickCloudDomain, noteCloudRecording, keepSavesCount and savesCountKept'); done(); }
let k = 0;
const fresh = (more = {}) => { const domainsDir = path.join(T, `d${++k}`); mkdirSync(domainsDir); const o = { domainsDir }; C.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'ana', accountId: 'a'.repeat(32), kvId: 'b'.repeat(32), domains: ['work'], deployedVersion: '6', adminOn: 'ffff01', ...more }, o); return o; };
const file = (o) => { const d = cloudSettingsDir(o.domainsDir); const n = readdirSync(d).find((x) => x !== 'ffff01.json'); return readFileSync(path.join(d, n), 'utf8'); };
/** The file of an app of v4.24 on another computer: a list of names, and nothing about single brains. */
const other = (o, rec) => writeFileSync(path.join(cloudSettingsDir(o.domainsDir), 'ffff01.json'), JSON.stringify({ ...JSON.parse(file(o)), brains: undefined, taken: undefined, recordingAt: undefined, by: 'ffff01', at: new Date(Date.now() + 60e3).toISOString(), ...rec }));
const code = (f) => { try { f(); return 'ok'; } catch (e) { return e.code || 'thrown'; } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

section('§1 tick');
{
  const o = fresh(); const s = C.tickCloudDomain('acme', o);
  ok(eq(s.domains, ['acme', 'work']) && eq(C.readCloudSettings(o).domains, ['acme', 'work']) && s.adminOn === 'ffff01' && s.deployedVersion === '6', 'one more, and everything else as it was', s);
  const before = file(o); C.tickCloudDomain('work', o);
  ok(file(o) === before, 'one that is ticked: not one byte is written, so no computer has to back up for it');
  ok(['shared-team', 'Shared-team', '../x', '', null, 'a b'].every((d) => code(() => C.tickCloudDomain(d, o)) === 'bad-domain') && file(o) === before, 'a copy of a Shared Brain, or no name: refused', ['shared-team', 'Shared-team', '../x', '', null, 'a b'].map((d) => code(() => C.tickCloudDomain(d, o))));
  other(o, { domains: ['work', 'music'] });
  ok(eq(C.tickCloudDomain('beta', o).domains, ['beta', 'music', 'work']), 'another computer changed the list meanwhile: its newer one is the start');
  const n = { domainsDir: path.join(T, 'none') }; mkdirSync(n.domainsDir);
  ok(code(() => C.tickCloudDomain('acme', n)) === 'not-set-up' && code(() => C.noteCloudRecording({ claude: true }, n)) === 'not-set-up', 'without a server there is nothing to tick or to switch');
}

section('§2 the switch');
{
  const o = fresh(); const s = C.noteCloudRecording({ claude: true }, o);
  ok(eq(s.recording, { claude: true, chatgpt: false }) && eq(C.readCloudSettings(o).recording, { claude: true, chatgpt: false }), 'on for one app', s.recording);
  const before = file(o); C.noteCloudRecording({ claude: true, chatgpt: false }, o);
  ok(file(o) === before, 'the same again: nothing written');
  ok(eq(C.tickCloudDomain('acme', o).recording, { claude: true, chatgpt: false }) && eq(C.setCloudDomains(['work'], o).recording, { claude: true, chatgpt: false }), 'a changed list of brains leaves the switch as it is');
  ok(eq(C.noteCloudRecording({ claude: 'yes', chatgpt: 1, other: true }, o).recording, { claude: false, chatgpt: false }) && eq(C.noteCloudRecording(null, o).recording, { claude: false, chatgpt: false }), 'only `true` is on');
  other(o, { recording: { claude: true, chatgpt: true, token: 'x' } });
  ok(eq(C.readCloudSettings(o).recording, { claude: true, chatgpt: true }), 'set on another computer: seen here, and nothing but the two');
  other(o, { recording: { claude: 'yes', chatgpt: 1 } });
  ok(eq(C.readCloudSettings(o).recording, { claude: false, chatgpt: false }), 'a file somebody edited: only `true` is on there too');
  other(o, { recording: ['claude'] });
  ok(eq(C.readCloudSettings(o).recording, { claude: false, chatgpt: false }), 'a value that is none: off since the time of that file, never on', C.readCloudSettings(o).recording);
  C.writeCloudRemoved(o); const r = C.readCloudSettings(o);
  ok(r.on === false && !('recording' in r), 'after Remove nothing of it is left');
}

section('§3 the count');
{
  const t = 1e12; const c = { saves: 14, bytes: 5, oldest: 'a', newest: 'b', heldBy: null };
  ok(C.savesCountKept('curator-abc123', t) === null, 'nothing asked yet');
  C.keepSavesCount('curator-abc123', c, t); const g = C.savesCountKept('curator-abc123', t + 599999);
  ok(g && g.saves === 14 && g.askedAt === new Date(t).toISOString() && C.savesCountKept('curator-abc123', t + 600000) === null, 'kept ten minutes, with the time it was asked; then it is asked again', g);
  ok(C.savesCountKept('curator-ffffff', t) === null && C.savesCountKept(undefined, t) === null, 'the count of another server is not this one’s');
  ok(C.savesCountKept('curator-abc123', t - 1) === null, 'a clock that was put back: ask again');
  g.saves = 99; c.saves = 77;
  ok(C.savesCountKept('curator-abc123', t).saves === 14, 'what a caller does with its answer changes nothing here');
  C.keepSavesCount(null); ok(C.savesCountKept('curator-abc123', t) === null, 'forgotten at once when saves were fetched');
}

section('§4 who does not record');
{
  const o = fresh(); C.setCloudDomains(['a', 'b'], o);
  ok(!file(o).includes('recording') && !('recording' in C.readCloudSettings(o)), 'no new word in the file or the answer');
  const before = file(o); C.noteCloudRecording({ claude: false, chatgpt: false }, o);
  ok(file(o) === before, 'never set, and the server says off: nothing is written, so no computer has to back up for it');
}

section('§4b the time of the file');
{
  const T = Date.now() + 6e5, LATER = T + 9e6; const o = fresh(); C.setCloudDomains(['a', 'b'], { ...o, now: T }); const at = () => Date.parse(C.readCloudSettings(o).at); const seen = [];
  for (const [i, f] of [(x) => C.tickCloudDomain('c', x), (x) => C.writeCloudSettings({ ...C.readCloudSettings(o), domains: ['a'] }, x), (x) => C.setCloudDomains(['b'], { ...x, press: false }), (x) => C.setCloudDomains(['a'], x), (x) => C.noteCloudRecording({ claude: true }, x)].entries()) { f({ ...o, now: LATER + i * 1e6 }); seen.push(at() - LATER - i * 1e6); }
  ok(seen.join() === '0,0,0,0,0', 'every write has the time of now, whoever caused it: it decides nothing about a tick', seen);
  const was = at(); C.setCloudDomains(['b'], { ...o, now: T }); const behind = at() - was; C.writeCloudRemoved({ ...o, now: T }); ok(behind === 1 && at() - was === 2, 'a clock that runs behind: still later than what is known', [behind, at() - was]);
}

section('§5 a file of this computer that cannot be used');
{
  const whole = { v: 1, at: '2026-12-20T10:00:00.000Z', on: true, worker: 'curator-abc123', subdomain: 'ana', accountId: 'a'.repeat(32) };
  const BAD = { 'half a file': '{"v":1,"on":tr', 'a later format': JSON.stringify({ ...whole, v: 2, more: 'x' }), 'an account that is none': JSON.stringify({ ...whole, accountId: 'typo' }), 'no time': JSON.stringify({ ...whole, at: undefined }) };
  const wrong = [];
  for (const [name, text] of Object.entries(BAD)) {
    const o = fresh(); other(o, {}); const d = cloudSettingsDir(o.domainsDir); const own = path.join(d, readdirSync(d).find((x) => x !== 'ffff01.json')); writeFileSync(own, text);
    for (const [press, f] of Object.entries({ tick: () => C.tickCloudDomain('acme', o), switch: () => C.noteCloudRecording({ claude: true }, o), domains: () => C.setCloudDomains(['x'], o), remove: () => C.writeCloudRemoved(o) })) if (code(f) !== 'config_unreadable' || readFileSync(own, 'utf8') !== text) wrong.push(`${name}: ${press}`);
    if (!C.cloudConfigUnreadable(o)) wrong.push(`${name}: not said`);
  }
  ok(wrong.length === 0, `${Object.keys(BAD).length} such files beside another computer’s good one: refused, said, and not one byte of it changed`, wrong);
}
done();
