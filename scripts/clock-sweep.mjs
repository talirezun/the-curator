#!/usr/bin/env node
/**
 * clock-sweep.mjs: WHICH OFFLINE SUITES GO RED BY THEMSELVES AS DAYS PASS (not part of `npm test`).
 *
 * Runs the offline suites with today's clock (the baseline), then with the clock 1, 30, 100 and 400 days ahead, and names
 * every suite that is green today and red later. Such a suite holds a fixed date: count its dates from now instead. If the
 * app itself is wrong with a later clock, that is a fault of the app, not of the suite.
 *
 *   sudo node scripts/clock-sweep.mjs [--days 1,30,100,400] [--jobs 4] [--out <dir>] [suite.js ...]
 *
 * Linux with glibc only, as root, with cc, git, perl, unshare and setpriv, in a full clone with its tags. The computer's own clock is never touched: each suite
 * runs in namespaces of its own (mounts, processes, network) where clock-sweep.c is loaded into EVERY process through
 * /etc/ld.so.preload: node, git, sh, and a child started with an empty environment. File times move with the clock.
 * There is no network but localhost, so nothing can be paid for. Each worker has its own copy of the repository, its own
 * home and its own user data. A red suite is run once more, alone, and counts only when it is red again.
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, chownSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf(name); return i < 0 ? d : args.splice(i, 2)[1]; };
const days = String(opt('--days', '1,30,100,400')).split(',').map(Number).filter((d) => d !== 0); // --days 0: the baseline only
const jobs = Number(opt('--jobs', Math.min(4, cpus().length)));
const outArg = opt('--out', null);
if (process.platform !== 'linux' || process.getuid() !== 0) { console.error('clock-sweep needs Linux and root (see the head of this file).'); process.exit(2); }
if (spawnSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: REPO, encoding: 'utf8' }).stdout.trim() !== 'false') { console.error('clock-sweep needs the whole history: git fetch --unshallow --tags'); process.exit(2); }
if (days.some((d) => !Number.isFinite(d)) || !(jobs >= 1) || args.some((a) => a.startsWith('-'))) { console.error('clock-sweep: see the head of this file for its options.'); process.exit(2); }

// These read the knowledge folder their own way: they are red when CURATOR_TEST_DOMAINS_DIR is set.
const NO_DOMAINS_DIR = new Set(['test-cloud-fold.js', 'test-cloud-fold-check.js', 'test-roundtrip-canary.js']);
// These test the two variables themselves, or the paths without them: they are red when either is set (each runs in a box of its own, HOME included).
const NO_TEST_DIRS = new Set(['test-paths.js', 'test-logger.js', 'test-mcp-usage.js', 'test-desktop-shell-win32.js',
  'test-next-existing-knowledge-folder.js', 'test-cloud-unsent.js', 'test-cloud-compile-app.js']);

const manifest = readFileSync(path.join(HERE, 'run-tests.js'), 'utf8');
const offline = [...manifest.slice(manifest.indexOf('const OFFLINE = ['), manifest.indexOf('\n];')).matchAll(/^\s*'([^']+\.js)'/gm)].map((m) => m[1]);
const suites = args.length ? args.map((a) => path.basename(a)) : offline;

const work = mkdtempSync(path.join(tmpdir(), 'clock-sweep-'));
chmodSync(work, 0o755);
const NOBODY = 65534; // the suites run as this user: root can write where a suite says nobody can
process.on('exit', () => { try { rmSync(work, { recursive: true, force: true }); } catch { /* best effort */ } });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const out = outArg ? path.resolve(outArg) : null;
if (out) mkdirSync(out, { recursive: true });

function library(day) {
  const so = path.join(work, `clock-${day}.so`);
  const r = spawnSync('cc', ['-shared', '-fPIC', '-O1', '-fno-builtin', `-DSHIFT=${Math.round(day * 86400)}L`, '-o', so, path.join(HERE, 'clock-sweep.c'), '-ldl'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('cc could not build clock-sweep.c: ' + (r.stderr || r.error));
  return so;
}

/** Run `argv` in namespaces of its own, `so` loaded into every process. → { code, text } */
const INSIDE = [
  'set -e',
  'mount -t tmpfs tmpfs "$BOX/etc"; mkdir "$BOX/etc/up" "$BOX/etc/work"',
  'mount -t overlay overlay -o "lowerdir=/etc,upperdir=$BOX/etc/up,workdir=$BOX/etc/work" /etc',
  `perl -e 'socket(S,2,2,0) or die; my $r=pack("a16s","lo",0x41); ioctl(S,0x8914,$r) or die "lo: $!"'`,
  'echo "$SO" > /etc/ld.so.preload',
  'cd "$COPY"; unset SO; exec setpriv --reuid=nobody --regid=nogroup --clear-groups -- "$@"',
].join('\n');
function inside(box, so, argv, env = {}) {
  return new Promise((resolve) => {
    for (const d of ['etc', 'home', 'data', 'domains', 'tmp']) { rmSync(path.join(box, d), { recursive: true, force: true }); mkdirSync(path.join(box, d)); if (d !== 'etc') chownSync(path.join(box, d), NOBODY, NOBODY); }
    writeFileSync(path.join(box, 'home', '.gitconfig'), '[user]\n\tname = Clock Sweep\n\temail = sweep@example.invalid\n[init]\n\tdefaultBranch = main\n');
    const child = spawn('unshare', ['-m', '-n', '-p', '-f', '--mount-proc', '--kill-child', 'sh', '-c', INSIDE, 'sh', ...argv], {
      env: {
        PATH: path.dirname(process.execPath) + ':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C.UTF-8', HOME: path.join(box, 'home'), TMPDIR: path.join(box, 'tmp'),
        CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: path.join(box, 'data'), CURATOR_TEST_DOMAINS_DIR: path.join(box, 'domains'), BOX: box, COPY: path.join(box, 'repo'), SO: so, ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let text = '';
    child.stdout.on('data', (d) => { text += d; }); child.stderr.on('data', (d) => { text += d; });
    child.on('error', (e) => resolve({ code: 1, text: String(e) }));
    child.on('close', (code) => resolve({ code, text }));
  });
}
function box(name) {
  const dir = path.join(work, name);
  mkdirSync(dir);
  cpSync(REPO, path.join(dir, 'repo'), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
  if (spawnSync('chown', ['-R', `${NOBODY}:${NOBODY}`, path.join(dir, 'repo')]).status !== 0) throw new Error('chown failed');
  return dir;
}

/** The sweep proves its own clock first: node, a file's time, and a child with an empty environment. */
async function proveClock(dir, so, day) {
  const js = `const fs=require('fs'),{execFileSync:x}=require('child_process');fs.writeFileSync('.clock','');const d=new Date('2020-01-02T00:00:00Z');`
    + `const t=[Date.now(),fs.statSync('.clock').mtimeMs,1000*x('/bin/date',['+%s'],{env:{}})];fs.utimesSync('.clock',d,d);t.push(+fs.statSync('.clock').mtime-d);fs.unlinkSync('.clock');console.log(JSON.stringify(t))`;
  const r = await inside(dir, so, [process.execPath, '-e', js]);
  let t = null; try { t = JSON.parse(r.text); } catch { /* said below */ }
  const want = Date.now() + day * 86400000;
  if (!t || t.slice(0, 3).some((x) => Math.abs(x - want) > 60000) || t[3] !== 0) throw new Error(`the clock is not ${day} days ahead in every process: ${r.text.slice(0, 600)}`);
}

/** The failed checks a run named, without figures and folders, so that two days can be compared. */
const failing = (text) => new Set(text.split('\n').filter((l) => /^\s*✗/.test(l) && !/\(exit \d+\)|TIMEOUT/.test(l)).map((l) => l.trim().replace(/\/tmp\/\S+/g, '<path>').replace(/\d+/g, '#')));

async function runDay(day) {
  const so = library(day);
  const boxes = Array.from({ length: Math.min(jobs, suites.length) }, (_, i) => box(`d${day}-${i}`));
  await proveClock(boxes[0], so, day);
  const queue = [...suites]; const red = []; const skipped = []; const t0 = Date.now();
  const one = async (dir, suite) => {
    const r = await inside(dir, so, [process.execPath, 'scripts/run-tests.js', suite], NO_TEST_DIRS.has(suite) ? { CURATOR_TEST_USER_DATA_DIR: undefined, CURATOR_TEST_DOMAINS_DIR: undefined } : NO_DOMAINS_DIR.has(suite) ? { CURATOR_TEST_DOMAINS_DIR: undefined } : {});
    return { suite, ok: r.code === 0, skip: /· [1-9]\d* skipped/.test(r.text), text: r.text };
  };
  await Promise.all(boxes.map(async (dir) => {
    while (queue.length) {
      const r = await one(dir, queue.shift());
      if (!r.ok) red.push(r); else if (r.skip) skipped.push(r.suite);
    }
  }));
  const again = [];
  for (const r of red) { const b = await one(boxes[0], r.suite); if (b.ok) console.log(`  ${r.suite}: red beside others, green alone`); else again.push(b); }
  if (out) writeFileSync(path.join(out, `day-${day}.json`), JSON.stringify({ skipped, again: again.map((r) => r.suite), red: red.map((r) => r.suite) }));
  for (const dir of boxes) rmSync(dir, { recursive: true, force: true });
  if (out) for (const r of [...red, ...again]) writeFileSync(path.join(out, `day-${day}-${r.suite}.log`), r.text);
  console.log(`+${day} days: ${suites.length} suites, ${suites.length - again.length} green (${skipped.length} left themselves out), ${again.length} red, ${Math.round((Date.now() - t0) / 60000)} min`);
  for (const r of again) console.log(`  ✗ ${r.suite}`);
  return new Map(again.map((r) => [r.suite, failing(r.text)]));
}

const base = await runDay(0);
const found = new Map();
for (const day of days) for (const [s, lines] of await runDay(day)) {
  // A suite that is red today counts only with a failed check it does not have today.
  if (!base.has(s) || [...lines].some((l) => !base.get(s).has(l))) found.set(s, [...(found.get(s) || []), day]);
}
console.log(found.size ? '\nGreen today, red with a later clock:' : '\nNo suite goes red by itself with a later clock.');
for (const [s, d] of found) console.log(`  ✗ ${s} (+${d.join(', +')} days)`);
if (base.size) console.log(`Red today already, so judged only by checks that fail later and not today: ${[...base.keys()].join(', ')}`);
process.exit(found.size ? 1 : 0);
