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
import { mkdtempSync, mkdirSync, appendFileSync, readFileSync, writeFileSync } from 'fs';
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
const { createLiveMarks, LOOK_MS, FULL_MS } = await import('../src/public/next/shared/live-marks.js');
function rig() {
  const r = { hidden: false, words: { ok: true, asks: 'a', writes: '1', job: '0', who: 'w', state: 's' }, reads: 0, t: 0, timer: null, wait: null, errors: 0 };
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
await it('known() looks at once so a save right after is still told', async () => {
  const r = rig(); let told = 0; r.marks.follow(() => { told++; }); await r.tick(); r.marks.known(); assert.equal(r.wait, 0); await r.tick(); r.words.writes = '9'; r.words.state = 's2'; await r.tick(); assert.equal(told, 1);
});
await it('known() while the readings of a look still run: it looks again right after them, not 5 s later', async () => {
  const r = rig(); let told = 0; let free; const slow = new Promise((ok) => { free = ok; });
  r.marks.follow(() => { told++; return told === 1 ? slow : undefined; }); await r.tick();
  r.words.writes = '9'; r.words.state = 's2'; const running = r.tick(); await new Promise((ok) => setImmediate(ok)); assert.equal(told, 1);
  r.marks.known(); await r.tick(); free(); await running;
  assert.equal(r.wait, 0); await r.tick(); r.words.writes = '10'; r.words.state = 's3'; await r.tick(); assert.equal(told, 2);
});
await it('hidden between two looks without a word: the look asks nothing', async () => { const r = rig(); r.marks.follow(() => {}); await r.tick(); r.hidden = true; await r.tick(); assert.equal(r.reads, 1); assert.equal(r.timer, null); });
await it('the last follower left: no timer', async () => { const r = rig(); const off = r.marks.follow(() => {}); await r.tick(); off(); assert.equal(r.timer, null); });
await it('★ an agent that asks at every look for ten minutes: the pages read at most every 30 s, and the last call is told too', async () => {
  const r = rig(); const at = []; r.marks.follow((c) => { at.push([r.t, c.asks, c.writes]); }); await r.tick();
  for (let i = 0; i < 120; i++) { r.t += r.wait; r.words.asks = 'n' + i; await r.tick(); }
  assert.equal(at[0][0], LOOK_MS); for (let i = 1; i < at.length; i++) assert.ok(at[i][0] - at[i - 1][0] >= FULL_MS, JSON.stringify(at)); assert.ok(at.length >= 18 && at.length <= 21, String(at.length)); assert.ok(at.every((x) => !x[2]));
  const n = at.length; for (let i = 0; i < 7; i++) { r.t += r.wait; await r.tick(); } assert.equal(at.length, n + (at[n - 1][0] === 600000 ? 0 : 1)); assert.ok(FULL_MS >= 30000);
});
await it('★ news in the middle of it is told at the next look: another agent, a handoff, a backup; and only what it concerns', async () => {
  const r = rig(); const told = []; r.marks.follow((c) => { told.push([c.asks, c.writes, c.job]); }); await r.tick();
  const step = async (o) => { told.length = 0; r.t += r.wait; Object.assign(r.words, { asks: r.words.asks + '.' }, o); await r.tick(); return told.slice(); };
  assert.deepEqual(await step({}), [[true, false, false]]); assert.deepEqual(await step({}), []);
  assert.deepEqual(await step({ who: 'w2' }), [[true, false, false]]);
  assert.deepEqual(await step({ writes: '2', state: 's2' }), [[false, true, false]]);
  assert.deepEqual(await step({ writes: '3', state: 's3' }), [[false, true, false]]);
  assert.deepEqual(await step({ job: '1r' }), [[false, false, true]]);
  assert.ok(r.wait <= 5000);
});
await it('★ pages that are being written (no handoff): at most every 30 s', async () => {
  const r = rig(); let n = 0; r.marks.follow((c) => { if (c.writes) n++; }); await r.tick();
  for (let i = 0; i < 24; i++) { r.t += r.wait; r.words.writes = String(i + 2); await r.tick(); } assert.ok(n >= 4 && n <= 5, String(n));
});
await it('★ readings that take long wait 20 times as long before they are made again for no news; news 5 times, at most 30 s', async () => {
  for (const [ms, next, full] of [[300, 5000, 30000], [1900, 9500, 38000], [3000, 15000, 60000], [9000, 30000, 120000]]) {
    const r = rig(); const at = []; r.marks.follow(async () => { at.push(r.t); r.t += ms; }); await r.tick(); r.words.asks = 'b'; await r.tick(); assert.equal(r.wait, next);
    while (at.length < 2) { r.t += r.wait; r.words.asks += 'x'; await r.tick(); } assert.ok(at[1] - at[0] >= full && at[1] - at[0] <= full + ms + 2 * next, JSON.stringify([ms, at]));
  }
});
await it('a follower that throws, and a server that is away, stop nothing', async () => {
  const r = rig(); r.marks.follow(() => { throw new Error('x'); }); await r.tick(); r.words.asks = 'b'; await r.tick(); assert.equal(r.errors, 1); assert.equal(r.wait, LOOK_MS);
  r.away = true; await r.tick(); assert.equal(r.wait, LOOK_MS);
});

console.log('§2 the words');
const { liveMarks } = await import('../src/brain/live-marks.js');
const { noteWrite, noteFolderChange, keptAnswer } = await import('../src/brain/git-limit.js');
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
const news = (now) => { const m = liveMarks({ watched: () => true, now }); return [m.who, m.state]; };
const line = (o) => appendFileSync(log, JSON.stringify({ ts: new Date().toISOString(), tool: 'search_wiki', domain: 'd', ok: true, refused: false, ms: 1, sid: 'aaaaaaaaaaaa', ...o }) + '\n');
await it('★ who: another agent, or another project, is news; the same one asking on is not; quiet for ten minutes is', () => {
  line({}); const a = news(); line({}); line({}); assert.deepEqual(news(), a); line({ project: 'p' }); const b = news(); assert.notEqual(b[0], a[0]); line({ sid: 'bbbbbbbbbbbb' }); const c = news(); assert.notEqual(c[0], b[0]); assert.equal(c[1], a[1]);
  line({ sid: 'cccccccccccc', via: 'self-test' }); assert.deepEqual(news(), c); assert.notEqual(news(Date.now() + 11 * 60000)[0], c[0]);
});
await it('★ state: a save, or a change in state/, is news; a page is not', () => {
  const a = news(); line({ tool: 'save_working_state' }); const b = news(); assert.notEqual(b[1], a[1]); noteFolderChange('d/wiki/concepts/x.md'); assert.equal(news()[1], b[1]); noteFolderChange(path.join('d', 'state', 'p', 'handoff.md')); assert.notEqual(news()[1], b[1]);
});
await it('a line written in two halves is read once it is whole; a rotated log from its start; no name leaves', () => {
  const a = news(); const l = JSON.stringify({ ts: new Date().toISOString(), tool: 'x', sid: 'dddddddddddd', domain: 'secret-name' }) + '\n';
  appendFileSync(log, l.slice(0, 30)); assert.deepEqual(news(), a); appendFileSync(log, l.slice(30)); const b = news(); assert.notEqual(b[0], a[0]); assert.ok(!JSON.stringify(liveMarks({ watched: () => true })).includes('secret-name'));
  writeFileSync(log, ''); line({ sid: 'eeeeeeeeeeee' }); assert.notEqual(news()[0], b[0]);
});
await it('a look starts no process and writes nothing; at rest it opens no file', () => {
  const src = readFileSync(new URL('../src/brain/live-marks.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  assert.deepEqual([...src.matchAll(/from '(fs|child_process|node:[^']+)'/g)].map((m) => m[1]), ['fs']); assert.ok(/import \{ statSync, openSync, readSync, closeSync \} from 'fs'/.test(src)); assert.ok(/if \(had && had\.mark === mark\) return;/.test(src) && src.indexOf('had.mark === mark') < src.indexOf('openSync(p')); assert.ok(!/await|import\(/.test(src));
});

await it('★ a handoff that came from another computer through the fast lane is news within one look', async () => {
  const { liveMarks: look } = await import('../src/brain/live-marks.js'); const { noteLaneChanged } = await import('../src/brain/needs-summary.js');
  const a = look(); const b = look(); await noteLaneChanged({ lost: false }); const c = look();
  assert.equal(a.writes + a.state, b.writes + b.state); assert.notEqual(c.writes, b.writes); assert.notEqual(c.state, b.state);
});
console.log('§3 the kept answer');
await it('★ two windows that ask at once make one reading; one begun before a write or a forget() is not given on', async () => {
  let n = 0; const gates = []; const k = keptAnswer(60000); const read = () => new Promise((r) => { const me = ++n; gates.push(() => r({ me })); });
  const a = k.get(read, 1000); const b = k.get(read, 1000); gates[0](); assert.equal((await a).me, 1); assert.equal((await b).me, 1); assert.equal(n, 1); assert.equal(k.age(4000), 3000);
  k.forget(); assert.equal(k.age(4000), null); const c = k.get(read, 4000); k.forget(); const d = k.get(read, 4000); gates[2](); gates[1](); assert.equal((await c).me, 2); assert.equal((await d).me, 3); assert.equal((await k.get(read, 4001)).me, 3);
  noteWrite(); const e = k.get(read, 5000); gates[3](); assert.equal((await e).me, 4);
  await assert.rejects(keptAnswer(1).get(async () => { throw new Error('x'); }, 0));
});
await it('★ while the same agent goes on asking an answer is given for 10 s; another agent, or a save, is never answered from before', async () => {
  const C = await import('../src/routes/computers.js'); const plant = () => C.__setPresenceCacheForTest({ ok: true, planted: true });
  const kept = async (now) => (await C.presenceKept(now)).planted === true;
  call(); await C.presenceKept(); plant();
  assert.equal(await kept(), true, 'kept while nobody asked');
  call(); assert.equal(await kept(), true, 'and for a moment while the same one asks'); assert.equal(await kept(Date.now() + C.ASKS_KEPT_MS + 1000), false, 'but not for long'); assert.ok(C.ASKS_KEPT_MS <= 10000);
  plant(); line({ sid: 'ffffffffffff' }); assert.equal(await kept(), false, 'another agent');
  plant(); line({ sid: 'ffffffffffff', tool: 'save_working_state' }); assert.equal(await kept(), false, 'a save');
});
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
