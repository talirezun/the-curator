/**
 * test-temp-root.js — OFFLINE guard (v4.18.2): the test runner leaves nothing behind.
 *
 * MEASURED 2026-12-15: each full `npm test` left ~56,000 files in the OS temp folder.
 * scripts/run-tests.js now gives the run ONE private root (scripts/test-helpers/temp-root.js),
 * empties it after every suite and removes it when the run ends. This suite runs that
 * helper's own code (the same functions run-tests.js calls) in a child process over small
 * fake suites: one that leaks files, one that fails, one that is killed by SIGTERM and one
 * by SIGKILL (swept by the NEXT run, and a live run's root is never swept). It is proved by
 * MUTATION: the same checks are run against copies of the helper with one behaviour removed,
 * and every copy must fail.
 *
 * v4.19.1: the fake suites themselves outlived a killed driver (207 were found on 2026-12-16). Every
 * driver is now its own process group, ended whole when its check ends, when a check throws, and when
 * this suite is stopped. The last part holds the runner to the same: it ends and names what a suite leaves.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL_HELPER = path.join(HERE, 'test-helpers', 'temp-root.js');
const WIN = process.platform === 'win32';

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); }
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'ttr-'));
process.on('exit', () => { try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* */ } });
const roots = (base) => fs.readdirSync(base).filter((n) => n.startsWith('curator-tests-'));
const count = (d) => { let n = 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) n += e.isDirectory() ? 1 + count(path.join(d, e.name)) : 1; return n; };
// Every driver is a process group of its own (its fake suite is in it), so ending the group ends both.
const groups = new Set();
function endGroup(pid) {
  if (!pid) return;
  try { process.kill(WIN ? pid : -pid, 'SIGKILL'); } catch { /* all gone */ }
  groups.delete(pid);
}
process.on('exit', () => { for (const g of [...groups]) endGroup(g); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) { try { process.on(sig, () => process.exit(code)); } catch { /* not here */ } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The driver is the runner's own sequence: createRunRoot -> installRootCleanup -> per suite
// (spawn with suiteEnv, endSuite). Fake suites write into os.tmpdir(), which is the root.
function driverSource(helper, mode) {
  return `
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRunRoot, suiteEnv, endSuite, installRootCleanup } from ${JSON.stringify(pathToFileURL(helper).href)};
const root = createRunRoot();
let cur = null;
installRootCleanup(root, { onSignal: () => { try { cur && cur.kill('SIGKILL'); } catch {} } });
const leaker = "const fs=require('fs'),p=require('path'),os=require('os');const d=fs.mkdtempSync(p.join(os.tmpdir(),'leak-'));for(let i=0;i<40;i++)fs.writeFileSync(p.join(d,'f'+i),'x');if(process.env.HANG)setTimeout(()=>{},60000);if(process.env.FAIL)process.exit(1);";
const run = (extra) => new Promise((res) => {
  cur = spawn(process.execPath, ['-e', leaker], { env: { ...suiteEnv(root), ...extra }, stdio: 'ignore' });
  cur.on('close', (code) => { endSuite(root); res(code); });
});
console.log('ROOT ' + root);
if (${JSON.stringify(mode)} === 'normal') {
  await run({});
  console.log('AFTER_LEAKER ' + readdirSync(root).filter((n) => n !== '.owner-pid').length);
  const code = await run({ FAIL: '1' });
  console.log('FAIL_EXIT ' + code);
  console.log('AFTER_FAILER ' + readdirSync(root).filter((n) => n !== '.owner-pid').length);
  process.exit(1); // a failing run ends with exit 1 and must still clean up
} else {
  run({ HANG: '1' });
  setTimeout(() => console.log('READY'), 400);
  setInterval(() => {}, 1000);
}
`;
}

function startDriver(helper, mode, base) {
  const file = path.join(scratch, `driver-${mode}-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(file, driverSource(helper, mode));
  const env = { ...process.env, TMPDIR: base, TMP: base, TEMP: base };
  const child = spawn(process.execPath, [file], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: !WIN });
  groups.add(child.pid);
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const closed = new Promise((r) => child.on('close', (code, sig) => { endGroup(child.pid); r({ code, sig, out }); }));
  return { child, closed, out: () => out };
}
async function untilReady(d) { for (let i = 0; i < 100 && !/READY/.test(d.out()); i++) await wait(50); }
const newBase = () => fs.mkdtempSync(path.join(scratch, 'base-'));

/** Every check, against one copy of the helper. Returns the number of failed checks. */
async function checks(helper, label, { quiet }) {
  let bad = 0;
  const t = (cond, name, detail) => { if (!cond) bad++; if (!quiet) ok(cond, `${label}: ${name}`, detail); };

  // 1. a leaking suite and a failing suite; the run ends exit 1.
  {
    const base = newBase();
    const d = startDriver(helper, 'normal', base);
    const r = await d.closed;
    t(/AFTER_LEAKER 0/.test(r.out), 'a suite that leaks 40 files leaves nothing after it ends', r.out);
    t(/FAIL_EXIT 1/.test(r.out) && /AFTER_FAILER 0/.test(r.out), 'a suite that fails leaves nothing after it ends', r.out);
    t(roots(base).length === 0 && fs.readdirSync(base).length === 0, 'when the run ends (exit 1) the root is gone', fs.readdirSync(base));
  }
  // 2. killed by SIGTERM / SIGINT (not on Windows: no such signals)
  if (!WIN) for (const sig of ['SIGTERM', 'SIGINT']) {
    const base = newBase();
    const d = startDriver(helper, 'hang', base);
    await untilReady(d);
    const root = (/ROOT (\S+)/.exec(d.out()) || [])[1];
    const had = root && fs.existsSync(root) && count(root) > 1;
    d.child.kill(sig);
    await d.closed;
    t(had, `${sig}: the fake suite had leaked files into the root before the kill`, d.out());
    t(roots(base).length === 0, `${sig}: the root is removed`, fs.readdirSync(base));
  }
  // 3. SIGKILL cannot clean up; the NEXT run sweeps it, and never a live run's root
  if (!WIN) {
    const base = newBase();
    const d = startDriver(helper, 'hang', base);
    await untilReady(d);
    const dead = (/ROOT (\S+)/.exec(d.out()) || [])[1];
    d.child.kill('SIGKILL'); await d.closed;
    // a root owned by THIS (live) process, and a stranger's dir that merely looks similar
    const live = path.join(base, 'curator-tests-LIVE01'); fs.mkdirSync(live); fs.writeFileSync(path.join(live, '.owner-pid'), String(process.pid)); fs.writeFileSync(path.join(live, 'x'), 'x');
    const lookalike = path.join(base, 'not-curator-tests-1'); fs.mkdirSync(lookalike); fs.writeFileSync(path.join(lookalike, '.owner-pid'), '2147483646');
    const left = dead && fs.existsSync(dead);
    const mod = await import(pathToFileURL(helper).href + '?s=' + Math.random());
    const removed = mod.sweepDeadRoots(base);
    t(left, 'SIGKILL: the dead run\'s root is still there (nothing can catch SIGKILL)');
    t(dead && !fs.existsSync(dead) && removed.length === 1, 'the next run sweeps the root whose owner is dead', removed);
    t(fs.existsSync(path.join(live, 'x')), 'a root whose owner is alive is never removed');
    t(fs.existsSync(lookalike), 'a folder without the exact curator-tests- prefix is never removed');
    // the next run's own createRunRoot sweeps too
    const dead2 = path.join(base, 'curator-tests-DEAD02'); fs.mkdirSync(dead2); fs.writeFileSync(path.join(dead2, '.owner-pid'), '2147483646');
    const env0 = process.env.TMPDIR; process.env.TMPDIR = base;
    const root2 = mod.createRunRoot(base);
    t(!fs.existsSync(dead2) && fs.existsSync(path.join(root2, '.owner-pid')), 'createRunRoot sweeps dead roots, then makes its own with a pid file');
    t(fs.readFileSync(path.join(root2, '.owner-pid'), 'utf8') === String(process.pid), 'the pid file names the owning process');
    process.env.TMPDIR = env0;
    const env = mod.suiteEnv(root2, { A: '1' });
    t(env.TMPDIR === root2 && env.TMP === root2 && env.TEMP === root2 && env.A === '1', 'suiteEnv sets TMPDIR, TMP and TEMP and keeps the rest');
    mod.removeRoot(root2);
  }
  return bad;
}

console.log('\nthe runner\'s temp-root cleanup, over fake suites');
const realBad = await checks(REAL_HELPER, 'real helper', { quiet: false });
ok(realBad === 0, 'every check passes against the real helper', realBad);

console.log('\nmutation: each broken copy of the helper must fail the same checks');
const src = fs.readFileSync(REAL_HELPER, 'utf8');
const mutants = [
  ['endSuite deletes nothing', "for (const name of names) if (name !== PID_FILE) rmQuiet(path.join(root, name));", ''],
  ['the root is not removed on exit', "process.on('exit', () => removeRoot(root));", ''],
  ['no signal handler is installed', "process.on(sig, () => {", "process.on('SIGUSR2', () => {"],
  ['the sweep removes a live run\'s root', "if (isAlive(pid)) continue;", ''],
  ['the sweep never removes anything', "rmQuiet(dir);\n      removed.push(name);", 'removed.push(name);'],
  ['the sweep matches any prefix', "if (!name.startsWith(ROOT_PREFIX)) continue;", ''],
];
for (const [name, from, to] of mutants) {
  if (!src.includes(from)) { ok(false, `mutation "${name}" still applies to the helper`, from); continue; }
  const mf = path.join(scratch, `mut-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(mf, src.replace(from, to));
  const bad = await checks(mf, name, { quiet: true });
  ok(bad > 0, `mutation "${name}" is caught`, bad);
}

// The runner really uses the helper (a behaviour check, not a source grep): a run of the real
// runner's aggregator over one fake suite leaves no curator-tests-* behind.
console.log('\nthe real runner');
{
  const base = newBase();
  const fake = path.join(HERE, `test-ttr-fake-${process.pid}.js`);
  fs.writeFileSync(fake, "import fs from'node:fs';import p from'node:path';import os from'node:os';const d=fs.mkdtempSync(p.join(os.tmpdir(),'leak-'));fs.writeFileSync(p.join(d,'a'),'x');console.log('TMPDIR '+os.tmpdir());console.log('0 failed');\n");
  try {
    const r = spawnSync(process.execPath, [path.join(HERE, 'run-tests.js')], {
      env: { ...process.env, TMPDIR: base, TMP: base, TEMP: base, RUN_TESTS_LIVE_ONLY: path.basename(fake), RUN_LIVE: '1', CI: '' },
      encoding: 'utf8', timeout: 60000,
    });
    ok(r.status === 0 && /1 passed/.test(r.stdout), 'run-tests.js ran the fake suite', (r.stdout || '').slice(-300));
    const left = fs.readdirSync(base);
    ok(left.length === 0, 'run-tests.js leaves no temp folder or file behind', left);
  } finally { try { fs.rmSync(fake, { force: true }); } catch { /* */ } }
}


console.log('\nprocesses a suite leaves running (v4.19.1)');
if (WIN) console.log('  (not on Windows: a process\'s environment cannot be read there)');
else {
  const helper = await import(pathToFileURL(REAL_HELPER).href);
  // Linux: a process that ended stays listed (state Z) until its parent collects it, which some containers do late.
  const ended = (pid) => { try { return /^\d+ \(.*\) Z /s.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } };
  const alive = (pid) => helper.pidAlive(pid) && !ended(pid);
  const base = newBase();
  const runFake = (body, mutate = null) => {
    const fake = path.join(HERE, `test-ttr-proc-${process.pid}.js`);
    const runner = mutate ? path.join(HERE, `run-tests-ttr-${process.pid}.js`) : path.join(HERE, 'run-tests.js');
    fs.writeFileSync(fake, body);
    if (mutate) fs.writeFileSync(runner, mutate(fs.readFileSync(path.join(HERE, 'run-tests.js'), 'utf8')));
    try {
      const r = spawnSync(process.execPath, [runner], { env: { ...process.env, TMPDIR: base, TMP: base, TEMP: base, RUN_TESTS_LIVE_ONLY: path.basename(fake), RUN_LIVE: '1', CI: '' }, encoding: 'utf8', timeout: 60000 });
      const out = (r.stdout || '') + (r.stderr || '');
      const pid = Number(fs.readFileSync(path.join(scratch, 'left.pid'), 'utf8'));
      return { out, pid };
    } finally { fs.rmSync(fake, { force: true }); if (mutate) fs.rmSync(runner, { force: true }); }
  };
  // Detached, its parent gone: what a server or a probe looks like when a suite forgets it.
  const leaves = (end) => `import{spawn}from'node:child_process';import fs from'node:fs';const c=spawn(process.execPath,['-e','setTimeout(()=>{},30000)'],{detached:true,stdio:'ignore',env:{...process.env,SECRET_OF_TEST:'never-printed'}});c.unref();fs.writeFileSync(${JSON.stringify(path.join(scratch, 'left.pid'))},String(c.pid));${end}`;
  const a = runFake(leaves("console.log('0 failed');"));
  ok(!alive(a.pid), 'the runner ends a process a passing suite left', a.out.slice(-600));
  ok(a.out.includes(`left running (ended): pid ${a.pid} `) && /Suites that left processes running/.test(a.out), 'and names it, with its suite', a.out.slice(-600));
  ok(!a.out.includes('never-printed'), 'and never prints its environment');
  const b = runFake(leaves("console.log('1 failed');process.exit(1);"));
  ok(!alive(b.pid), 'the same after a suite that fails', b.out.slice(-600));
  const bystander = spawn(process.execPath, ['-e', 'setTimeout(()=>{},30000)'], { stdio: 'ignore' });
  const tidy = runFake(`import fs from'node:fs';fs.writeFileSync(${JSON.stringify(path.join(scratch, 'left.pid'))},'0');console.log('0 failed');`);
  ok(!/left running/.test(tidy.out) && alive(bystander.pid), 'a tidy suite is not named, and a process of somebody else is not touched', tidy.out.slice(-400));
  bystander.kill('SIGKILL');
  const m = runFake(leaves("console.log('0 failed');"), (s) => s.replace('const procs = root ? await endLeftProcesses(root) : [];', 'const procs = [];'));
  ok(alive(m.pid), 'mutation "the runner does not look" is caught (the process is still there)', m.out.slice(-400));
  try { process.kill(m.pid, 'SIGKILL'); } catch { /* gone */ }
  // This suite's own drivers and fake suites, the ones that were found on this Mac.
  await wait(200);
  ok(helper.processesOf(scratch).length === 0, 'this suite leaves no process of its own running', helper.processesOf(scratch));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
