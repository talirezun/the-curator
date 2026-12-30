#!/usr/bin/env node
/**
 * resource-gate.mjs — THE RESOURCE GATE (v4.19.0). What does The Curator cost while nobody uses it?
 *
 *   node scripts/resource-gate.mjs [--minutes 5] [--state none|lane|home|setup|work|all] [--slow] [--json <file>] [--where]
 *   node scripts/resource-gate.mjs --state drawing [--seconds 20]     only the pages' own drawing (about 4 minutes)
 *   node scripts/resource-gate.mjs --state gone [--seconds 20]        each main page after its server stops (about 6 minutes; not part of `all`)
 *   node scripts/resource-gate.mjs --state long [--minutes 30] [--mcp-idle-minutes 11]
 *        v4.20.0 (F67): does memory come back on a long day? Server and MCP, heap after a forced garbage
 *        collection, a wiki of 3 x 1,500 pages, the page's timers at ten times their pace. Never part of
 *        `--state all`; under 30 minutes it is not a release result. scripts/test-helpers/long-run.mjs.
 *
 * A RELEASE GATE, not part of `npm test`: it waits in real time (three states × --minutes, plus about
 * a minute). The short half that runs on every commit is scripts/test-resource-budget.js. Budgets:
 * scripts/fixtures/resource-budget.mjs. Exit 1 when one is exceeded.
 *
 * It starts the app's REAL server (src/server.js) on a computer built in the temp folder — 12
 * projects, 7 project repositories, Backup connected to a local bare repository, the background jobs
 * ON as in a real install — and measures, per state:
 *   none    no window: the server alone
 *   lane    no window, this computer's fast lane ON (v4.22.0); the first tick's send is waited out
 *   home    Home open and visible: the page's load, then its timers, at their real intervals; and Pro's Home's one reading
 *   work    Pro's Home, a project and All projects open beside an agent that asks every 3 s (v4.24.0); a second agent begins
 *           in the middle, and how long the pages took to read it is measured too. Not an idle state: its own budget.
 *   setup   Setup open over Home: the same, and the overview read every minute
 * Measured: CPU seconds of the server process, bytes its code wrote (by call site), git processes
 * started, readings of the process list (a PowerShell start on Windows; the test world answers with a
 * stand-in, which is counted the same), resident memory, growth of the app's data folder, and what a browser could have stored on disk.
 *
 *   drawing each page of scripts/test-helpers/idle-page.mjs in a real headless Chrome, left alone: CPU of the
 *           renderer and the GPU process, and every animation that is still running (none may be)
 *
 * --crew (with --state home): the same Home beside three agents in the cloud and two reported plans (v4.26.0); same budget.
 *
 * --slow runs the server as on a slow computer: macOS background priority on the efficiency cores with
 * throttled disk (taskpolicy -b); Linux one core at the lowest priority. Windows has no such command:
 * the option is refused there.
 *
 * WHAT IT CANNOT SEE, and nothing here may be read as covering it:
 *   · the Electron processes: the window, the GPU and the network process, the tray. Most of the app's
 *     memory is there. They are read from the packaged app, by hand, in the gate window.
 *   · the browser's cache folder itself: only that no reply of /api may be stored.
 *   · drawing as the app's own window does it: headless Chrome draws 60 frames a second, a 120 Hz screen twice
 *     that, so a figure here is the least it costs. Without a Chrome on the computer it is not measured, and says so.
 *   · CPU of the git processes: only how many there were. And what git itself writes.
 *   · connected agents' MCP processes after they loaded a wiki (the short suite reads one at start).
 */
import { join } from 'node:path';
import fs from 'node:fs';
import * as I from './test-helpers/idle-server.mjs';
import { openIdlePages, PAGES } from './test-helpers/idle-page.mjs';
import { gitLines } from './test-helpers/release-tools.mjs';
import { PAGE_LOAD, PER_IDLE_HOUR, SLOW_CPU_FACTOR, IDLE_DRAWING_PCT, LONG_RUN } from './fixtures/resource-budget.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const STATE = opt('state', 'all');
const LONG = STATE === 'long';
const GONE = STATE === 'gone';
const MINUTES = Number(opt('minutes', LONG ? String(LONG_RUN.minMinutes) : '5'));
const MCP_IDLE_MINUTES = Number(opt('mcp-idle-minutes', '11'));
const SLOW = argv.includes('--slow');
const WHERE = argv.includes('--where');
const CREW = argv.includes('--crew');
const SECONDS = Number(opt('seconds', '20'));
const STATES = STATE === 'all' ? ['none', 'lane', 'home', 'setup', 'work'] : STATE === 'drawing' || LONG || GONE ? [] : [STATE];
const DRAWING = (STATE === 'all' || STATE === 'drawing') && !SLOW;
if (!(MINUTES > 0) || !(SECONDS > 0) || !(MCP_IDLE_MINUTES > 0) || STATES.some((s) => !(s in PER_IDLE_HOUR))) { console.error('usage: resource-gate.mjs [--minutes N] [--state none|lane|home|setup|work|drawing|gone|long|all] [--seconds N] [--mcp-idle-minutes N] [--slow] [--json file] [--where]'); process.exit(2); }
if (SLOW && !I.slowPrefix()) { console.error('--slow: this system has no command that slows one process down.'); process.exit(2); }

const MB = 1048576;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const report = { minutes: MINUTES, slow: SLOW, platform: process.platform, states: {} };
const check = (name, value, budget, unit, show = (x) => x.toFixed(1)) => {
  const good = value <= budget;
  if (!good) fails++;
  console.log(`  ${good ? '✓' : '✗'} ${name}: ${show(value)} ${unit} (budget ${show(budget)})`);
};
/** A check of git processes. Over its limit it says which they were: the count alone sends one through the whole code. */
const checkGit = (name, value, budget, show, where, remote) => {
  check(name, value, budget, '', show);
  gitLines(value, budget, where, remote).forEach((l) => console.log(l));
};

async function idle(s, polls, ms) {
  const timers = polls.map(([every, ask]) => setInterval(() => { ask(s).catch(() => {}); }, every));
  await wait(ms);
  timers.forEach(clearInterval);
  await wait(500);
}

/** The pages' own drawing, one after the other, each left alone. */
async function drawing() {
  console.log(`\nDrawing a page nobody touches (${SECONDS} s each)`);
  const D = await openIdlePages();
  if (!D) { fails++; console.log('  ✗ NOT MEASURED: no Chrome, Chromium or Edge on this computer'); return; }
  openPages.add(D);
  report.drawing = {};
  for (const name of Object.keys(PAGES).filter((k) => PAGES[k].drawing !== false)) {
    await D.open(name);
    // Pro's Home lets the sign of an agent in use breathe four times when it opens (6 s, pictures/live.js breathe): that ends by
    // itself. What still runs after 8 s has no end, or is started again and again: red.
    let moving = await D.moving();
    for (let i = 0; i < 8 && moving.length; i++) { await wait(1000); moving = await D.moving(); }
    const m = await D.measure(SECONDS * 1000);
    report.drawing[name] = { ...m, moving };
    check(PAGES[name].what, m.renderer + m.gpu, IDLE_DRAWING_PCT, '% of a core', (x) => x.toFixed(1));
    if (moving.length) { fails++; console.log('  ✗ still moving: ' + moving.join(' ; ')); }
  }
}

const GONE_PAGES = ['home', 'work', 'project', 'tasks', 'domains', 'shared', 'settings', 'setup', 'ingest', 'ask', 'look'];

/** Each main page opened with the server running, then left alone after the server stops (wait 35 s, measure SECONDS s). */
async function gone() {
  console.log(`\nServer gone (wait 35 s, measure ${SECONDS} s each)`);
  const D1 = await openIdlePages();
  if (!D1) { fails++; console.log('  ✗ NOT MEASURED: no Chrome, Chromium or Edge on this computer'); return; }
  openPages.add(D1);
  const D2 = await openIdlePages();
  if (D2) openPages.add(D2);
  report.gone = {};
  const groups = D2 ? [[D1, GONE_PAGES.slice(0, 6)], [D2, GONE_PAGES.slice(6)]] : [[D1, GONE_PAGES]];
  const results = new Map();
  await Promise.all(groups.map(async ([D, names]) => {
    for (const name of names) {
      try {
        await D.open(name);
        await D.stopServer();
        await wait(35_000);
        results.set(name, { ok: true, m: await D.measure(SECONDS * 1000) });
      } catch (err) {
        results.set(name, { ok: false, error: err && err.message ? err.message : String(err) });
      }
    }
  }));
  for (const name of GONE_PAGES) {
    const r = results.get(name);
    if (!r || !r.ok) {
      fails++;
      report.gone[name] = { error: r ? r.error : 'not measured' };
      console.log(`  ✗ ${PAGES[name].what}: failed (${report.gone[name].error})`);
      continue;
    }
    report.gone[name] = r.m;
    check(PAGES[name].what, r.m.renderer + r.m.gpu, IDLE_DRAWING_PCT, '% of a core', (x) => x.toFixed(1));
  }
}

const openPages = new Set();
const base = I.RW.tempBase('resource-gate');
let s = null;
const stop = async () => { for (const p of [...openPages]) { openPages.delete(p); await p.close(); } if (s) { const x = s; s = null; await x.stop(); } };
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { stop().finally(() => { I.RW.removeBase(base); process.exit(130); }); });
try {
  const world = STATES.length ? await I.buildIdleWorld(base) : null;
  if (world) console.log(`The resource gate — ${MINUTES} min per state${SLOW ? ', on a slowed-down computer' : ''}`);
  // v4.19.0 was first measured with 3: the needs run and the Sync status come round every 5, so both were missed.
  if (world && MINUTES < 5) console.log('⚠ Under 5 minutes this says nothing about what the app does every 5 minutes. Not a release result.');
  for (const state of STATES) {
    I.setLane(world, state === 'lane');
    s = await I.startMeasured(world, { background: true, slow: SLOW });
    console.log(`\n${state === 'none' ? 'No window' : state === 'lane' ? 'No window, fast lane on' : state === 'home' ? 'Home open' : state === 'work' ? 'Pro’s three live pages beside an agent that asks every 3 s' : 'Setup open'} (started in ${s.startMs} ms)`);
    if (CREW && state === 'home') {   // Home beside three agents in the cloud and two reported plans (v4.26.0)
      const p = (((await s.get('/api/memory')) || {}).projects || [])[0];
      await I.reportCrew(world, p);
      const q = await s.get('/api/presence');
      const n = q && q.workers ? q.workers.items.length : 0;
      console.log(`  beside ${n} agents in the cloud and ${((q && q.plans) || []).length} plans`);
      if (n !== 3) { fails++; console.log('  ✗ CONTROL: the three agents are not there'); }
    }
    const first = await s.sample();
    const out = report.states[state] = { startMs: s.startMs };
    const windowed = state === 'home' || state === 'setup' || state === 'work';
    if (windowed) {
      const t = Date.now();
      await I.openHome(s);
      const load = I.delta(first, await s.sample());
      out.load = { ms: Date.now() - t, cpuMs: load.cpuMs, git: load.git, bytes: load.bytes, children: load.children };
      console.log(`  page load: ${((out.load.ms) / 1000).toFixed(1)} s, ${load.cpuMs.toFixed(0)} ms CPU`);
      checkGit('page load, git processes', load.git, PAGE_LOAD.git, String, load.where);
      check('page load, written', load.bytes / 1024, PAGE_LOAD.bytes / 1024, 'KB');
      if (WHERE) load.where.forEach(([k, n]) => console.log(`      ${n} ${k}`));
    }
    // The start's own work: the first background jobs, the needs check, and with the lane on its first tick (90 s), which sends.
    await wait(state === 'lane' ? 100_000 : 20_000);
    const sizeBefore = I.folderSize(world.userData);
    const a = await s.sample();
    // The 10-minute check of GitHub is measured once and counted six times an hour: a short window would miss it or count it twenty times.
    const polls = !windowed ? [] : (state === 'setup' ? I.SETUP_POLLS : I.HOME_POLLS).filter(([every]) => every < 600_000 && !(state === 'work' && every < 10_000));   // the look itself is made by openWorkBeside
    const beside = state === 'work' ? await I.openWorkBeside(s, world) : null;
    let seenMs = null;
    if (beside) setTimeout(() => { if (s) beside.newAgent().then((ms) => { seenMs = ms; }, () => {}); }, MINUTES * 30_000).unref();
    await idle(s, polls, MINUTES * 60_000 + 5000);   // + 5 s: the last round of a whole-minute timer lands inside
    const b = await s.sample();
    if (beside) beside.stop();
    const d = I.delta(a, b);
    const sizeAfter = I.folderSize(world.userData);
    let remote = { cpuMs: 0, git: 0, bytes: 0, where: [] };
    if (windowed) { await s.get('/api/sync/remote-status'); await s.get('/api/sync/status'); remote = I.delta(b, await s.sample()); }
    if (state === 'home') {
      // Pro's Home adds ONE reading (every project's saves), on opening, on focus and after a change; none at rest.
      const p = await s.sample();
      await s.get('/api/work?range=month');
      const w = I.delta(p, await s.sample());
      out.work = { cpuMs: w.cpuMs, git: w.git, bytes: w.bytes };
      console.log(`  Pro’s Home, its one reading: ${w.cpuMs.toFixed(0)} ms CPU`);
      checkGit('Pro’s Home, git processes', w.git, 0, String, w.where);
      check('Pro’s Home, written', w.bytes / 1024, 0, 'KB');
    }
    const hours = d.ms / 3600_000;
    // A domain's layout for the Map is written ONCE after a start, not every hour: one of 7 KB inside the 5 minutes read as 80 KB an
    // hour (v4.23.0, v4.24.0). So it is taken out of the hourly figure and held by its own rule: all this server wrote of them
    // since its start is no more than the files that lie there. A layout written a second time is red.
    const layout = (rows) => (rows || []).filter((w) => /constellation-cache\.js/.test(w.site)).reduce((n, w) => n + w.bytes, 0);
    const once = layout(d.writes); const onceAll = layout(b.writes);
    d.bytes -= once;
    const per = (f) => f(d) / hours + 6 * f(remote);
    const B = PER_IDLE_HOUR[state];
    Object.assign(out, {
      cpuS: per((x) => x.cpuMs) / 1000, git: per((x) => x.git), bytes: per((x) => x.bytes), rss: b.rss,
      growthMB: (sizeAfter.bytes - sizeBefore.bytes) / MB / hours, newFiles: sizeAfter.files - sizeBefore.files,
      listings: per((x) => x.listings || 0), children: d.children, writes: d.writes.slice(0, 12),
      storable: s.seen.filter((x) => x.storable).map((x) => x.url), requests: s.seen.length,
    });
    console.log('  per idle hour:');
    check('CPU', out.cpuS, B.cpuS * (SLOW ? SLOW_CPU_FACTOR : 1), 's');
    // Said, never judged and never taken out: a domain's layout for the Map is worked out ONCE after a start (about 0.2 s here), and which
    // ones fall inside the 5 minutes hangs on milliseconds between two timers of a minute. Counted as if every hour, each adds about 2 s:
    // compare two versions side by side, or with the same number here (v4.26.0: "twice as much as before" was these, in 12 runs side by side).
    const drawn = (d.workers || []).reduce((n, [, x]) => n + x, 0);
    if (drawn) console.log(`      in it: ${drawn} layout${drawn === 1 ? '' : 's'} for the Map, once after a start, not every hour`);
    out.layouts = drawn;
    checkGit('git processes', out.git, B.git, (x) => x.toFixed(0), d.where, remote.where);
    // A lane state whose lane never ran would be green for the wrong reason.
    if (state === 'lane' && !(out.git >= 12)) { fails++; console.log('  ✗ CONTROL: the fast lane did not run; this state measured nothing'); }
    if (beside) {
      Object.assign(out, { read: per((x) => x.read), told: beside.told, seenMs });
      check('read', out.read / MB, B.readMB, 'MB', (x) => x.toFixed(0));
      console.log(`  told ${beside.told.asks} times that an agent asked, ${beside.told.writes} times that something was written`);
      if (seenMs === null) { fails++; console.log('  ✗ the second agent was never seen'); }
      else check('a second agent began: read after', seenMs / 1000, SLOW ? B.seenS * SLOW_CPU_FACTOR : B.seenS, 's');
      if (!(beside.told.asks >= 2)) { fails++; console.log('  ✗ CONTROL: nobody was told that the agent asked; this state measured nothing'); }
    } else console.log(`  read: ${(per((x) => x.read) / MB).toFixed(0)} MB (not judged)`);
    check('process list readings (a PowerShell start on Windows)', out.listings, B.listings, '', (x) => x.toFixed(0));
    check('written', out.bytes / 1024, B.bytes / 1024, 'KB');
    if (onceAll) check('the Map’s layouts, each written once since the start', onceAll / 1024, I.folderSize(join(world.userData, '.constellation')).bytes / 1024 + 0.1, 'KB');
    check('growth of the app\'s data folder', out.growthMB, B.growthMB, 'MB', (x) => x.toFixed(2));
    check('memory (now)', b.rss / MB, B.rss / MB, 'MB', (x) => x.toFixed(0));
    check('replies a browser could store', out.storable.length, 0, `of ${out.requests}`, (x) => String(x));
    if (WHERE || fails) { d.where.slice(0, 12).forEach(([k, n]) => console.log(`      ${n} ${k}`)); d.writes.slice(0, 8).forEach((w) => console.log(`      ${w.bytes} B ${w.path} <- ${w.site}`)); }
    await stop();
  }
  if (DRAWING) await drawing();
  if (GONE) await gone();
  if (LONG) {
    const { longRun } = await import('./test-helpers/long-run.mjs');
    await longRun({ base, minutes: MINUTES, mcpIdleMinutes: MCP_IDLE_MINUTES, slow: SLOW, LONG_RUN, check, report, setServer: (x) => { s = x; } });
    await stop();
  }
  console.log('\nNot covered: the window, GPU and tray processes of the desktop app' + (DRAWING ? '' : ', and the page\'s own drawing') + '. See the header.');
} catch (err) {
  fails++;
  console.error('✗ the gate could not finish:', err && err.message);
  if (s) console.error(s.log().slice(-1500));
} finally {
  await stop();
  I.RW.removeBase(base);
}
const file = opt('json', null);
if (file) fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
console.log(fails ? `\n✗ ${fails} over budget` : '\n✓ within budget');
process.exit(fails ? 1 : 0);
