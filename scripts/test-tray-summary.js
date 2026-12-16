#!/usr/bin/env node
/**
 * OFFLINE — src/brain/tray-summary.js, what is left of it since the widget reads
 * src/brain/glance.js (v4.19.0):
 *   §1 the remote check's last answer: kept, forgotten, and "could not ask" is not "nothing"
 *   §2 the usage reading per project, and the window a log really covers
 *   §3 a project's one-line name, and an install's id in a computer's folder name
 *   §4 the module reaches neither sync.js nor child_process
 *   §5 nothing of the old widget's summary is left
 */
import { mkdtempSync, readFileSync, existsSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = realpathSync(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-tray-'))));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');
let passed = 0, failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); } };
const section = (t) => console.log(`\n${t}`);
const T = await import('../src/brain/tray-summary.js');

section('§1 the remote check');
const NOW = Date.parse('2026-12-15T10:00:00Z');
const payload = { configured: true, remoteChecked: true, behindFiles: 2, files: ['a/state/p/main/x-111111/current.md', 7, 'b'], checkedAt: '2026-12-15T09:59:00Z' };
ok(T.noteRemoteStatus(payload, NOW) === true && T.readRemoteIncoming(NOW).files.length === 2, 'kept, only the paths that are text');
const everyMs = (/const SYNC_REMOTE_REFRESH_MS = (\d+) \* 60_000;/.exec(readFileSync(path.join(ROOT, 'src', 'public', 'next', 'app.js'), 'utf8')) || [])[1] * 60_000;
ok(everyMs > 0 && T.readRemoteIncoming(NOW + everyMs + 60_000) !== null, 'kept until the open window has asked GitHub again (it would otherwise be forgotten between two checks)', { everyMs });
ok(T.readRemoteIncoming(NOW + T.REMOTE_OBSERVATION_MAX_AGE_MS) === null && T.REMOTE_OBSERVATION_MAX_AGE_MS < 2 * everyMs, 'and not served once a check was missed');
T.noteRemoteStatus({ configured: true, remoteChecked: false, behindFiles: null }, NOW);
ok(T.readRemoteIncoming(NOW).ok === false && T.readRemoteIncoming(NOW).behindFiles === null, 'a check that could not ask is null and not ok, never 0');
ok(T.noteRemoteStatus(null) === false && T.readRemoteIncoming(NOW) === null, 'null forgets it');
T.noteRemoteStatus(payload, NOW);
ok(T.noteRemoteStatus({ configured: false }, NOW) === false && T.readRemoteIncoming(NOW) === null, 'no Backup repository: forgotten, not "0 waiting"');
T.noteRemoteStatus({ ...payload, files: Array.from({ length: 50 }, (_, i) => 'f' + i) }, NOW);
ok(T.readRemoteIncoming(NOW).files.length === 20, 'at most 20 paths');

section('§2 the usage reading');
const row = { sessions: 4, sessionsRead: 3, sessionsSaved: 2, lastSessionAt: 'x', domains: ['work'] };
const by = new Map([['p', row]]);
ok(T.captureFor(by, false, 'work', 'p') === null, 'no log: not measured, null');
ok(T.captureFor(by, true, 'work', 'other').bridgeRuns === 0, 'a log without this project: a measured zero');
ok(T.captureFor(by, true, 'work', 'p').bridgeRunsSaved === 2 && T.captureFor(by, true, 'work', 'p').domainMismatch === false, 'its own row');
ok(T.captureFor(by, true, 'home', 'p').domainMismatch === true, 'the same name in another domain is said');
const DAY = 86400000;
const w = T.captureWindowFacts([{ ts: new Date(NOW - 2 * DAY).toISOString() }, { at: NOW - DAY }], NOW - 30 * DAY, NOW);
ok(w.windowDaysCovered === 2 && w.windowCovered === false, 'a young log says how far it reaches', w);
ok(T.captureWindowFacts([], NOW - DAY, NOW).windowCovered === null, 'no line: not known');

section('§3 names');
ok(typeof T.projectLabel('work', 'search', 2) === 'string' && T.projectLabel('work', 'search', 2).includes('search'), 'a project by its name');
ok(T.installIdOf('mac-mini-a1b2c3') === 'a1b2c3' && T.installIdOf('mac-mini') === null && T.installIdOf(null) === null, 'the id at the end of a computer\'s folder name, else null');

section('§4 no network');
{
  const graph = (start) => {
    const seen = new Set(), out = new Set(), todo = [path.join(ROOT, start)];
    while (todo.length) {
      const f = todo.pop(); if (seen.has(f) || !existsSync(f)) continue; seen.add(f);
      const src = readFileSync(f, 'utf8').replace(/^[ \t]*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of src.matchAll(/^\s*(?:import|export)\b[^;'"]*?(?:from\s*)?['"]([^'"]+)['"]/gm)) {
        if (/^\.\S*\.m?js$/.test(m[1])) todo.push(path.resolve(path.dirname(f), m[1])); else out.add(m[1]);
      }
    }
    return { files: [...seen].map((f) => path.relative(ROOT, f)), out };
  };
  const g = graph('src/brain/tray-summary.js');
  ok(g.files.length > 3 && !g.files.includes('src/brain/sync.js'), `${g.files.length} modules, sync.js is not one of them`);
  ok(![...g.out].some((x) => /^(node:)?(child_process|https?|net)$/.test(x)), 'no child process, no network module', [...g.out]);
  ok(graph('src/brain/sync.js').out.has('child_process'), 'control: the same walk finds child_process in sync.js');
}

section('§5 nothing is left over');
ok(!['getTraySummary', 'getHandoffMarkdown', 'machineIdentity', 'documentsReading', 'busiestSavedOf'].some((k) => k in T), 'the old summary is gone');

console.log(`\n${failed ? '✗' : '✓'} test-tray-summary: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
