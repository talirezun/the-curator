#!/usr/bin/env node
/**
 * test-resource-budget.js — OFFLINE (v4.19.0). The short half of the resource gate.
 *
 * The app runs all day on slow computers too (owner, 2026-12-15): what it costs while nobody uses it is
 * a requirement. scripts/resource-gate.mjs measures real idle time per state before a release; this
 * proves on every commit the parts that are the same on every computer and need no waiting:
 *
 *   §1 a page load: git processes and bytes written stay in the budget, and opening the app again with
 *      nothing changed writes nothing;
 *   §2 the timers of an open window (Home, Setup) with nothing changed: no git process, no byte;
 *   §3 no window: no git process, no byte;
 *   §4 nothing of /api may be stored by a browser;
 *   §5 at start: the model provider libraries are not loaded, and memory is under its ceiling.
 * Real server, real git, 12 projects, 7 repositories, Backup on a local bare repository.
 *
 * CPU seconds are NOT judged here: a loaded CI machine would make that a coin toss. Memory is, against
 * a ceiling well above the measured figure.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import * as I from './test-helpers/idle-server.mjs';
import { PAGE_LOAD, AT_START, PER_IDLE_HOUR } from './fixtures/resource-budget.mjs';

const MB = 1048576;
let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 1500))); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** What one of this repository's entry points loads by the time it is up: {rss, files}. */
function atStart(entry, env) {
  const probe = 'data:text/javascript,' + encodeURIComponent(`
    import { registerHooks } from 'node:module';
    const files = [];
    if (registerHooks) registerHooks({ load(u, c, n) { files.push(u); return n(u, c); } });
    setTimeout(() => { process.stderr.write('\\nPROBE ' + JSON.stringify({ hooks: !!registerHooks, rss: process.memoryUsage().rss, files: files.length,
      sdk: files.filter((u) => /node_modules\\/(@anthropic-ai|@google)\\//.test(u)).length }) + '\\n'); process.exit(0); }, 2500);`);
  return new Promise((resolve) => {
    // stdin stays open: the MCP server ends with it.
    const c = spawn(process.execPath, ['--import', probe, path.join(I.RW.REPO, entry)], { cwd: I.RW.REPO, env: { ...process.env, ...env, PORT: '0' }, stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (x) => { err += x; });
    c.on('close', () => { const m = /PROBE (\{.*\})/.exec(err); resolve(m ? JSON.parse(m[1]) : { failed: err.slice(-400) }); });
  });
}

const base = I.RW.tempBase('resource-budget');
let s = null;
try {
  const world = await I.buildIdleWorld(base, { pages: 12 });
  s = await I.startMeasured(world);

  console.log('\n§1 a page load that lands on Home');
  const t0 = await s.sample();
  await I.openHome(s, { pollMs: 700, maxPolls: 40 });
  await wait(300);
  const t1 = await s.sample();
  const load = I.delta(t0, t1);
  ok(load.git > 20, `CONTROL: the load really read the repositories (${load.git} git processes counted)`);
  ok(load.git <= PAGE_LOAD.git, `${load.git} git processes (budget ${PAGE_LOAD.git})`, load.where);
  ok(load.bytes > 50_000, `CONTROL: the first check of each project is kept (${(load.bytes / 1024).toFixed(0)} KB written)`);
  ok(load.bytes <= PAGE_LOAD.bytes, `written: ${(load.bytes / 1024).toFixed(0)} KB (budget ${PAGE_LOAD.bytes / 1024} KB)`, load.writes);
  const projects = ((await s.get('/api/memory')) || {}).projects || [];
  const checkAll = async () => { for (const p of projects) await s.get(`/api/setup/projects/${encodeURIComponent(p.domain)}/${encodeURIComponent(p.project)}`); };
  await checkAll(); await wait(200);
  const c0 = await s.sample();
  await checkAll(); await wait(200);
  const check = I.delta(c0, await s.sample());
  ok(projects.length >= 10 && check.bytes === 0, `every project checked again with the same result (${projects.length}): nothing written`, check.writes);

  console.log('\n§2 an open window, nothing changing');
  for (const [name, polls] of [['Home', I.HOME_POLLS], ['Setup', I.SETUP_POLLS]]) {
    const a = await s.sample();
    for (let i = 0; i < 8; i++) for (const [every, ask] of polls) if (every < 600_000) await ask(s);
    await wait(200);
    const d = I.delta(a, await s.sample());
    // Kept readings have a lifetime (15 s without a folder watcher, 60 s for a repository). Past it a new
    // reading is right, so a machine this slow proves nothing here either way.
    if (d.ms > 12_000) { console.log(`  ⊘ ${name}: this computer took ${(d.ms / 1000).toFixed(0)} s for 8 rounds; the release gate measures it`); continue; }
    ok(d.git === 0 && d.bytes === 0, `${name}: 8 rounds of every timer: ${d.git} git processes, ${d.bytes} bytes`, [d.where, d.writes]);
  }
  const r0 = await s.sample();
  await s.get('/api/sync/remote-status'); await s.get('/api/sync/status');
  ok(I.delta(r0, await s.sample()).git <= 1, 'asking about GitHub again, and the status after it: no new status reading');

  console.log('\n§3 no window');
  const q0 = await s.sample();
  await wait(4000);
  const q = I.delta(q0, await s.sample());
  ok(q.git === 0 && q.otherChildren.length === 0 && q.bytes === 0, `four quiet seconds: ${q.git} git processes, ${q.bytes} bytes`, [q.where, q.writes]);
  ok(q.rss < PER_IDLE_HOUR.home.rss, `memory after all of this: ${(q.rss / MB).toFixed(0)} MB (ceiling ${PER_IDLE_HOUR.home.rss / MB})`);

  console.log('\n§4 a browser\'s disk cache');
  const stored = s.seen.filter((x) => x.storable);
  ok(s.seen.length > 60 && stored.length === 0, `none of ${s.seen.length} replies may be stored`, stored);
  const bad = s.seen.filter((x) => x.status !== 200 && !(x.status === 404 && x.url === '/api/sharedbrain/list'));
  ok(bad.length === 0, 'CONTROL: every request of the replayed page was answered (a renamed route would make this file measure nothing)', bad);

  console.log('\n§5 at start');
  for (const [name, entry, ceiling] of [['the MCP process', 'mcp/server.js', AT_START.mcpRss], ['the server', 'src/server.js', AT_START.serverRss]]) {
    const r = await atStart(entry, world.env);
    ok(r.rss > 0 && r.rss < ceiling, `${name}: ${(r.rss / MB).toFixed(0)} MB (ceiling ${ceiling / MB})`, r);
    if (r.hooks) ok(r.files > 100 && r.sdk === 0, `${name}: ${r.files} modules, none of the model providers' libraries`, r);
    else console.log(`  ⊘ ${name}: this Node cannot list loaded modules (registerHooks)`);
  }
} catch (err) {
  fail++; console.log('  ✗ the suite could not finish: ' + (err && err.stack)); if (s) console.log(s.log().slice(-1500));
} finally {
  if (s) await s.stop();
  I.RW.removeBase(base);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
