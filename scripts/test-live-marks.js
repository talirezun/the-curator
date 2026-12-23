#!/usr/bin/env node
/**
 * test-live-marks.js — v4.24.0: something happened on this computer, seen within seconds, at no cost at rest.
 *
 * §1 the page's look (shared/live-marks.js): only while somebody follows and the window is visible; the first look
 *    tells nothing; the same words tell nothing; a changed word is told with which; a slow reading slows the looks;
 *    a follower that throws, or a server that is away, stops nothing.
 * §2 the server's words (brain/live-marks.js): a call in the usage log changes `asks` only, a write `writes` only,
 *    a job `job` twice (it starts, it ends), where the folder is not watched a call counts as a write; nothing else
 *    changes them, and a look starts no process and opens no file.
 * §3 GET /api/presence: an answer kept from before an agent asked is not given again.
 */
import assert from 'assert';
import { mkdtempSync, mkdirSync, appendFileSync, readFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { removeOnExit } = require('./test-helpers/own-temp.cjs');
const UD = mkdtempSync(path.join(os.tmpdir(), 'curator-live-marks-')); removeOnExit(UD);
const DOMS = path.join(UD, 'domains'); mkdirSync(DOMS);
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOMS, CURATOR_TEST_LOG_FALLBACK_DIR: UD, CURATOR_NO_OPEN: '1', CURATOR_NO_FOLDER_WATCH: '1' });

let passed = 0; let failed = 0;
const it = async (name, fn) => { try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + (e.stack || e)); } };

console.log('§1 the look');
const { createLiveMarks, LOOK_MS, DUTY, SEEN_MS } = await import('../src/public/next/shared/live-marks.js');
function rig() {
  const r = { hidden: false, words: { ok: true, asks: 'a', writes: '1', job: '0' }, reads: 0, t: 0, timer: null, wait: null, errors: 0 };
  r.marks = createLiveMarks({ read: async () => { r.reads++; if (r.away) throw new Error('away'); return { ...r.words }; }, hidden: () => r.hidden, now: () => r.t, error: () => { r.errors++; },
    setTimeout: (f, ms) => { r.timer = f; r.wait = ms; return 1; }, clearTimeout: () => { r.timer = null; } });
  r.tick = async () => { const f = r.timer; r.timer = null; if (f) await f(); };
  return r;
}
await it('nobody follows: no timer, no look', () => { const r = rig(); r.marks.seen(); assert.equal(r.timer, null); });
await it('the first look only learns; the same words tell nobody; every 5 s', async () => {
  const r = rig(); const told = []; r.marks.follow((c) => { told.push(c); });
  await r.tick(); await r.tick(); assert.equal(r.reads, 2); assert.deepEqual(told, []); assert.equal(r.wait, LOOK_MS); assert.ok(LOOK_MS <= 5000);
});
await it('a changed word is told, with which one', async () => {
  const r = rig(); const told = []; r.marks.follow((c) => { told.push([c.asks, c.writes, c.job]); });
  await r.tick();
  for (const [k, v] of [['asks', 'b'], ['writes', '2'], ['job', '1r']]) { r.words[k] = v; await r.tick(); }
  assert.deepEqual(told, [[true, false, false], [false, true, false], [false, false, true]]);
});
await it('hidden: nothing is armed; back: it looks at once', async () => {
  const r = rig(); r.marks.follow(() => {}); await r.tick();
  r.hidden = true; r.marks.seen(); assert.equal(r.timer, null);
  r.hidden = false; r.marks.seen(); assert.equal(r.wait, 0); await r.tick(); assert.equal(r.reads, 2);
});
await it('the pages read by themselves: what changed until then is not told again; what changes after is', async () => {
  const r = rig(); let told = 0; r.marks.follow(() => { told++; }); await r.tick(); r.words.writes = '9'; r.marks.known(); await r.tick(); assert.equal(told, 0); r.words.writes = '10'; await r.tick(); assert.equal(told, 1);
});
await it('hidden between two looks without a word: the look asks nothing', async () => { const r = rig(); r.marks.follow(() => {}); await r.tick(); r.hidden = true; await r.tick(); assert.equal(r.reads, 1); assert.equal(r.timer, null); });
await it('the last follower left: no timer', async () => { const r = rig(); const off = r.marks.follow(() => {}); await r.tick(); off(); assert.equal(r.timer, null); });
await it('readings of 300 ms: the next look after 6 s; of 1.5 s: after 10 s and no later; of 3 s, a slow computer: after 60 s', async () => {
  for (const [ms, wait] of [[300, 300 * DUTY], [1500, SEEN_MS], [3000, 60000]]) { const r = rig(); r.marks.follow(async () => { r.t += ms; }); await r.tick(); r.words.asks = 'b'; await r.tick(); assert.equal(r.wait, wait); }
  assert.ok(SEEN_MS <= 10000);
});
await it('a follower that throws, and a server that is away, stop nothing', async () => {
  const r = rig(); r.marks.follow(() => { throw new Error('x'); }); await r.tick(); r.words.asks = 'b'; await r.tick(); assert.equal(r.errors, 1); assert.equal(r.wait, LOOK_MS);
  r.away = true; await r.tick(); assert.equal(r.wait, LOOK_MS);
});

console.log('§2 the words');
const { liveMarks } = await import('../src/brain/live-marks.js');
const { noteWrite } = await import('../src/brain/git-limit.js');
const { runSyncJob } = await import('../src/brain/sync-job.js');
const { getMcpUsageLogPath } = await import('../src/brain/paths.js');
const log = getMcpUsageLogPath();
const words = (watched = () => true) => { const m = liveMarks({ watched }); return [m.asks, m.writes, m.job]; };
const differ = (a, b) => a.map((x, i) => x !== b[i]);
const call = () => appendFileSync(log, JSON.stringify({ ts: new Date().toISOString(), tool: 'get_project_context', domain: null, ok: true, refused: false, ms: 1, sid: '0123456789ab' }) + '\n');
await it('at rest they stay', () => assert.deepEqual(differ(words(), words()), [false, false, false]));
await it('a call changes asks, and nothing else', () => { const a = words(); call(); assert.deepEqual(differ(a, words()), [true, false, false]); });
await it('where the folder is not watched a call counts as a write too', () => { const w = () => false; const a = words(w); call(); assert.deepEqual(differ(a, words(w)), [true, true, false]); });
await it('a write changes writes, and nothing else', () => { const a = words(); noteWrite(); assert.deepEqual(differ(a, words()), [false, true, false]); });
await it('a job is told when it starts, with its steps, and when it ends', async () => {
  const a = words(); let mid; await runSyncJob('sync', async () => { mid = liveMarks({ watched: () => true }); });
  const z = liveMarks({ watched: () => true });
  assert.notEqual(mid.job, a[2]); assert.equal(mid.running.kind, 'sync'); assert.notEqual(z.job, mid.job); assert.notEqual(z.job, a[2]); assert.equal(z.running, null); assert.ok(Date.parse(z.sentAt) > 0); await runSyncJob('pull', async () => {}); assert.equal(liveMarks().sentAt, null, 'a backup that only fetched sent nothing');
});
await it('a look opens no file and starts no process', () => {
  const src = readFileSync(new URL('../src/brain/live-marks.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  assert.deepEqual([...src.matchAll(/from '(fs|child_process|node:[^']+)'/g)].map((m) => m[1]), ['fs']); assert.ok(/import \{ statSync \} from 'fs'/.test(src)); assert.ok(!/await|import\(/.test(src));
});

console.log('§3 the kept answer');
await it('an answer from before an agent asked is not given again', async () => {
  const C = await import('../src/routes/computers.js');
  await C.presenceKept(); C.__setPresenceCacheForTest({ ok: true, planted: true });
  assert.equal((await C.presenceKept()).planted, true, 'kept while nobody asked');
  call();
  assert.notEqual((await C.presenceKept()).planted, true);
});
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
