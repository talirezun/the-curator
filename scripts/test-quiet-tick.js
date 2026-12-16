#!/usr/bin/env node
/**
 * test-quiet-tick.js — OFFLINE (v4.19.0). The app's two once-a-minute background looks (Health's free
 * scan, the map's layouts) read every page's state each time; src/brain/quiet-tick.js lets the timer
 * rest after a look that found nothing, until something changes.
 *   §1 the rule, with a driven clock, epoch and watcher;
 *   §2 for real: the REAL watcher and the REAL epoch over a real folder — an edit behind the app's back
 *      (an agent's save, Obsidian) is looked at on the next tick.
 *   §3 both timers go through it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-tick-')));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* */ } });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(tmp, 'ud');
process.env.CURATOR_TEST_LOG_DIR = path.join(tmp, 'logs');
const { quietTick, MAX_SKIP_MS } = await import('../src/brain/quiet-tick.js');
const { noteWrite } = await import('../src/brain/git-limit.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const sync = await import('../src/brain/sync.js');

let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); } };

console.log('\n§1 the rule');
{
  const w = { looks: 0, says: 'nothing', epoch: 1, watched: true, asked: false, now: 0, during: null };
  const look = quietTick(async () => { w.looks++; if (w.during) w.during(); return { why: w.says }; }, { asked: () => w.asked, watched: () => w.watched, epoch: () => w.epoch, now: () => w.now });
  const tick = async () => { const n = w.looks; w.now += 60_000; await look(); return w.looks - n; };
  ok(await tick() === 1, 'the first tick looks');
  let n = 0; for (let i = 0; i < 10; i++) n += await tick();
  ok(n === 0, 'it found nothing and nothing changed: ten minutes without a look', n);
  w.epoch++; ok(await tick() === 1 && await tick() === 0, 'something changed: one look, then quiet again');
  w.asked = true; ok(await tick() === 1, 'the map asks for a domain: it looks'); w.asked = false;
  await tick(); w.now += MAX_SKIP_MS; ok(await tick() === 1, 'never quiet for more than 15 minutes');
  w.watched = false; n = 0; for (let i = 0; i < 5; i++) n += await tick();
  ok(n === 5, 'a folder that cannot be watched (Linux): every tick looks, as before', n);
  w.watched = true;
  for (const says of ['starting', 'busy', 'recent-activity', undefined]) { w.says = says; await tick(); ok(await tick() === 1, `a look that ended "${says}" is followed by another`); }
  w.says = 'nothing'; w.epoch++; w.during = () => { w.epoch++; w.during = null; };
  await tick(); ok(await tick() === 1, 'a change made WHILE it looked is looked at');
}

console.log('\n§2 the real watcher');
{
  const dom = path.join(tmp, 'domains', 'garden', 'wiki', 'concepts');
  fs.mkdirSync(dom, { recursive: true });
  __setDomainsDirOverride(path.join(tmp, 'domains'));
  let looks = 0;
  const look = quietTick(async () => { looks++; return { why: 'nothing' }; });
  if (!sync.watchKnowledgeFolder()) console.log('  ⊘ this system does not watch a folder tree: §1\'s "every tick looks" is the rule here');
  else {
    await new Promise((r) => setTimeout(r, 1500));   // FSEvents reports the folder's own creation late
    await look(); await look(); await look();
    ok(looks === 1, 'three ticks over a quiet folder: one look', looks);
    noteWrite(); await look();
    ok(looks === 2, 'a writing request: the next tick looks', looks);
    fs.writeFileSync(path.join(dom, 'soil.md'), '# Soil\n');
    let seen = false;
    for (let i = 0; i < 60 && !seen; i++) { await new Promise((r) => setTimeout(r, 100)); await look(); seen = looks > 2; }
    ok(seen, 'a page written by another program: the next tick after it looks');
  }
  sync.__resetStatusCache();   // closes the watcher
}

console.log('\n§3 both timers');
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'brain');
for (const f of ['health-background.js', 'constellation-jobs.js']) {
  const body = /export function start\w+\([^]*?\n\}/.exec(fs.readFileSync(path.join(SRC, f), 'utf8'))[0];
  ok(/const look = quietTick\(tick/.test(body) && /setInterval\(\(\) => \{ look\(\)/.test(body), f + ' ticks through it');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
