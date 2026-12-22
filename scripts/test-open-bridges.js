#!/usr/bin/env node
/**
 * v4.13.0 (N-4, CONTRACT §1.2): which agent harnesses are OPEN on this
 * computer — src/brain/mcp-bridge-status.js `openBridges`.
 *
 *   §1 A bridge counts only when alive (in the listing, running THIS install's
 *      mcp/server.js) AND started ≤ one of its session lines + 1 s: a recycled
 *      pid (its only line is older than the process) and a bridge that never
 *      wrote a line are NOT open.
 *   §2 Each open bridge's harness: client → app (the session line's, else the
 *      parent app read now) — the Claude app's Code tab is the Claude app row,
 *      its chat is no harness; the self-test is never counted.
 *   §3 checked:false (with a reason) on any failure — never "none open"; a
 *      test world with no stub never reads the real process list.
 *   §4 Cached 15 s (an unseamed reading); the seam bypasses the cache.
 *
 * Every process list here is a STUB (`execFile`): the suite never reads the
 * real list (its answer would depend on what happens to be open).
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'open-bridges-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const bs = await import('../src/brain/mcp-bridge-status.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

const SERVER = '/Applications/The Curator.app/Contents/Resources/app/mcp/server.js';
const START = 'Sat Dec  5 09:27:00 2026';
const startMs = Date.parse(START);
const row = (pid, ppid, cmd, lstart = START) => `${pid} ${ppid} ${lstart} ${cmd}`;
const TABLE = [
  row(500, 1, '/Applications/Claude.app/Contents/MacOS/Claude'),
  row(510, 500, '/Applications/Claude.app/Contents/Helpers/disclaimer'),
  row(901, 510, `node ${SERVER}`), // the Claude app's chat bridge
  row(902, 510, `node ${SERVER}`), // the Claude app's Code tab
  row(600, 1, '/Applications/Antigravity.app/Contents/MacOS/Electron'),
  row(610, 600, '/Applications/Antigravity.app/Contents/Resources/bin/language_server'),
  row(903, 610, `node ${SERVER}`), // Antigravity, line written, 0 calls
  row(904, 610, `node ${SERVER}`), // recycled pid: its only line predates the process
  row(905, 610, `node ${SERVER}`), // a probe that never wrote a line
  row(700, 1, '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal'),
  row(710, 700, '-zsh'),
  row(720, 710, 'claude'),
  row(906, 720, `node ${SERVER}`), // Claude Code CLI, line with client claude-code
  row(300, 1, '/Applications/The Curator.app/Contents/MacOS/The Curator'),
  row(907, 300, `node ${SERVER}`), // the self-test
  row(909, 300, `node ${SERVER}`), // under The Curator's own bundle, line without via
  row(910, 720, `node ${SERVER}`), // a self-test line under a normal parent
  row(908, 720, 'node /elsewhere/other-install/mcp/server.js'), // another install
].join('\n') + '\n';
const line = (pid, secsAfterStart, extra = {}) => ({ ev: 'session', sid: `cafe0000${String(pid).padStart(4, '0')}`, pid, at: startMs + secsAfterStart * 1000, ts: new Date(startMs + secsAfterStart * 1000).toISOString(), client: null, app: null, via: null, ...extra });
const SESSIONS = [
  line(901, 1, { client: 'claude-desktop', app: 'claude-desktop' }),
  line(902, 1, { client: 'other', app: 'claude-desktop' }),
  line(903, 2, { client: 'other' }), // no app on its line: the parent read now names it
  line(904, -3600), // an hour before the process started: a dead bridge's line
  line(906, 0.5, { client: 'claude-code', app: 'claude-code' }),
  line(907, 1, { client: 'other', via: 'self-test' }),
  line(909, 1, { client: 'other' }),
  line(910, 1, { client: 'other', via: 'self-test' }),
];
let calls = [];
const stub = (text) => (file, args, opts, cb) => { calls.push([file, args]); cb(null, text); };
const deps = (over = {}) => ({ platform: 'darwin', serverPath: SERVER, selfPid: 4, now: startMs + 60_000, sessions: SESSIONS, execFile: stub(TABLE), ...over });

section('§1 alive AND started ≤ its session line + 1 s');
{
  calls = [];
  const r = await bs.openBridges(deps());
  ok(r.checked === true && r.reason === null, 'checked', JSON.stringify(r));
  ok(calls.length === 1 && calls[0][0] === 'ps' && calls[0][1].join(' ') === bs.PS_ARGS.join(' '), 'ONE argv-only ps read with the fixed arguments');
  const pids = r.bridges.map((b) => b.pid).sort();
  ok(JSON.stringify(pids) === JSON.stringify([901, 902, 903, 906]), '★ open = 901 902 903 906', JSON.stringify(pids));
  ok(!pids.includes(904), '★ a recycled pid (its only line is older than the process) is NOT open');
  ok(!pids.includes(905), '★ a bridge that never wrote a session line is NOT open');
  ok(!pids.includes(908), 'another install’s bridge is not this install’s');
  // the +1 s slack, both sides of it
  const edge = await bs.openBridges(deps({ sessions: [line(903, -0.9, { client: 'other' })] }));
  ok(edge.bridges.some((b) => b.pid === 903), 'a line 0.9 s before the listed start (lstart’s 1 s resolution) still counts');
  const past = await bs.openBridges(deps({ sessions: [line(903, -1.5, { client: 'other' })] }));
  ok(!past.bridges.some((b) => b.pid === 903), 'a line 1.5 s before the start does not');
}

section('§2 each open bridge’s harness');
{
  const r = await bs.openBridges(deps());
  const by = new Map(r.bridges.map((b) => [b.pid, b]));
  ok(by.get(901)?.harnessId === null && by.get(901)?.client === 'claude-desktop', '★ the Claude app’s CHAT bridge is open but no harness', JSON.stringify(by.get(901)));
  ok(by.get(902)?.harnessId === 'claude-desktop' && by.get(902)?.client === null && by.get(902)?.app === 'claude-desktop', '★ the Code tab (other, under Claude.app) → the Claude app row', JSON.stringify(by.get(902)));
  ok(by.get(903)?.harnessId === 'antigravity' && by.get(903)?.app === 'antigravity', 'no app on its line → the parent app read now (Antigravity)', JSON.stringify(by.get(903)));
  ok(by.get(906)?.harnessId === 'claude-code' && by.get(906)?.client === 'claude-code', 'the CLI → Claude Code');
  ok(!by.has(907), '★ the self-test is never counted');
  ok(!by.has(909), '★ …a bridge under The Curator’s own bundle is the self-test, line or no via');
  ok(!by.has(910), '★ …and a line marked via: self-test never makes a bridge open');
  ok(r.bridges.every((b) => Object.keys(b).join(',') === 'pid,startedAt,app,client,harnessId'), 'shape: pid, startedAt, app, client, harnessId');
  ok(r.bridges.every((b) => b.startedAt === new Date(startMs).toISOString()), 'startedAt is the process start');
  // a line's app that is not allow-listed is not used
  const evil = await bs.openBridges(deps({ sessions: [line(903, 2, { client: 'other', app: '/bin/evil' })] }));
  ok(evil.bridges[0]?.app === 'antigravity', 'a raw `app` on a line is ignored (allow-list), the read parent is used');
}

section('§3 never "none open" when it did not look');
{
  const bad = await bs.openBridges(deps({ execFile: (f, a, o, cb) => cb(new Error('ps: not permitted'), '') }));
  ok(bad.checked === false && typeof bad.reason === 'string' && bad.bridges.length === 0, '★ a failed listing → checked:false with a reason', JSON.stringify(bad));
  const plat = await bs.openBridges(deps({ platform: 'freebsd' }));
  ok(plat.checked === false, 'an unsupported platform → checked:false');
  bs.__clearOpenBridgesCache();
  const tw = await bs.openBridges({ noCache: true });
  ok(tw.checked === false && /test world/.test(tw.reason), '★ a test world with no stub never reads the real list', JSON.stringify(tw));
  // the stub file seam (the fixtures' world): CURATOR_TEST_BRIDGE_PS
  const stubFile = path.join(TMP, 'ps.txt');
  writeFileSync(stubFile, TABLE, 'utf8');
  const viaFile = await bs.openBridges({ noCache: true, env: { ...process.env, CURATOR_TEST_BRIDGE_PS: stubFile }, sessions: SESSIONS, serverPath: SERVER, platform: 'darwin' });
  ok(viaFile.checked === true && viaFile.bridges.length === 4, 'CURATOR_TEST_BRIDGE_PS names a stub listing', JSON.stringify(viaFile).slice(0, 200));
}

section('§4 the reading is kept');
{
  const stubFile = path.join(TMP, 'ps2.txt');
  writeFileSync(stubFile, TABLE, 'utf8');
  bs.__clearOpenBridgesCache();
  const prev = process.env.CURATOR_TEST_BRIDGE_PS;
  process.env.CURATOR_TEST_BRIDGE_PS = stubFile;
  const a = await bs.openBridges();
  writeFileSync(stubFile, '', 'utf8');
  const b = await bs.openBridges();
  ok(a === b, 'a second reading with the same connection lines is the kept one');
  ok(bs.OPEN_BRIDGES_MAX_MS === 10 * 60 * 1000, 'and it is read again after 10 minutes at the latest');
  bs.__clearOpenBridgesCache();
  if (prev === undefined) delete process.env.CURATOR_TEST_BRIDGE_PS; else process.env.CURATOR_TEST_BRIDGE_PS = prev;
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-open-bridges: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
