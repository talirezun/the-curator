#!/usr/bin/env node
/**
 * e2e-setup-world.mjs — THE PRESS-EVERYTHING RELEASE GATE (v4.17.0, contract
 * §5 T1). LIVE_LOCAL: real servers on 127.0.0.1, a headless Chrome over the
 * DevTools Protocol, no network, no model call, no file of the person's.
 *
 * THE WORLD: two isolated "computers" (scripts/world-computers.mjs) — each
 * its own user data, knowledge folder and FAKE HOME (CURATOR_TEST_USER_DATA_DIR,
 * CURATOR_TEST_DOMAINS_DIR, HOME, CURATOR_NO_OPEN), one local bare repository
 * as their Backup remote, five projects with the current, an older or no
 * instruction block, agent harnesses connected on one computer and not the
 * other. Synthetic data only. Every shard builds its own world.
 *
 * ON EACH COMPUTER, in Simple and Pro (light) at 1440 and at 900 px (where
 * Setup overlays the page), it visits every screen (Home, each domain's tabs,
 * Team's brain and each brain, each project's tabs, Backup, Settings, every
 * Setup section, Setup's Agents' brain section over each project) and presses
 * controls with a real pointer (scripts/test-helpers/press.mjs: hit-tested with
 * elementFromPoint, CDP mouse events, never el.click()):
 *   · 1440 Simple: every control;  1440 Pro: every control Simple did not show;
 *   · 900 (Simple and Pro): every screen drawn; the rail, the Setup panel and
 *     every door pressed (the page's own controls are those pressed at 1440).
 *
 * IT FAILS ON:
 *   · a crash: "Could not draw", an uncaught exception, a console error, a
 *     failed /api request — on drawing a screen or after a press;
 *   · a DEAD PRESS: nothing visible changed, no navigation, no link / copy /
 *     dialog / file chooser, no /api request, no focus moved elsewhere —
 *     unless the control is in ALLOW below (each with its reason; the list
 *     can only shrink: an entry that matched nothing in a full run fails);
 *   · a VOCABULARY FAULT: a `[data-vocab-fault]` mark on screen;
 *   · a DEAD CHEVRON (v4.18.0, P10): a visible › that is not a press, hit-tested
 *     at its centre (the gate presses controls, so a › in a plain cell was
 *     never tried — the project page's harness table had four);
 *   · a DOOR that opens nothing: a `data-setup-door` press must open Setup at
 *     the section, item and flow it names, with focus inside the panel and no
 *     fallback notice; closing Setup must hand focus back to the door;
 *   · a malformed outward link; a screen it cannot reach; a press skipped for
 *     time; a press or a screen that TIMES OUT; the WALL CLOCK.
 *
 * BOUNDED (the v4.17.0 lesson: an unbounded run once held the Mac for hours):
 *   · each press ≤ 45 s, each screen ≤ its budget + 90 s; a press or screen
 *     that times out fails and the browser tab is recreated (a wedged tab is
 *     never reused); a tab that cannot be recreated relaunches the browser;
 *   · a SHARD (one computer × one part) runs under its wall clock (default
 *     22 min); past it, the run FAILS, saying what it was doing, and stops its
 *     servers and browser;
 *   · with no --shard and no filter, the script is a DRIVER: it runs every
 *     shard one after another, each its own process with its own wall clock,
 *     then judges the whole (the allow-list's staleness is judged only here).
 *
 *   node scripts/e2e-setup-world.mjs                       # every shard, one at a time
 *   node scripts/e2e-setup-world.mjs --shard a-1440-pages  # one shard (see SHARDS)
 *   node scripts/e2e-setup-world.mjs --list                # the shards
 *   node scripts/e2e-setup-world.mjs --group memory --combo 'simple·light·1440' [--computer a]   # a dev slice
 *        [--only <regex on screen>] [--screen-budget <s>] [--wall <min>] [--out <dir>] [--keep]
 *
 * Writes <out>/gate-report.json and <out>/gate-summary.txt; exits 1 on any failure.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upWorld, downWorld } from './world-computers.mjs';
import { findBrowser, openBrowser, makeGatePage, goto, discoverScreens, pressScreen, withTimeout, pageAlive, hardExit } from './test-helpers/press.mjs';

const SELF = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const ALL_GROUPS = ['home', 'domains', 'shared', 'memory', 'sync', 'settings', 'setup'];
const PAGE_GROUPS = ['home', 'domains', 'shared', 'sync', 'settings'];

/**
 * The shards: one computer × one part, each sized to stay under 10 min
 * (`--wall 10`). A part too long for that is cut in two by `slice: [i, of]`:
 * every screen belongs to exactly one slice, and the screens of one domain,
 * project or brain stay together.
 */
const halves = (s) => [0, 1].map((i) => ({ ...s, id: s.id + '-' + (i + 1), slice: [i, 2] }));
export const SHARDS = Object.freeze(['a', 'b'].flatMap((k) => [
  ...halves({ id: k + '-1440-pages', computer: k, widths: [1440], modes: ['simple', 'pro'], groups: PAGE_GROUPS }),
  ...halves({ id: k + '-1440-agents', computer: k, widths: [1440], modes: ['simple', 'pro'], groups: ['memory'] }),
  { id: k + '-1440-setup', computer: k, widths: [1440], modes: ['simple', 'pro'], groups: ['setup'] },
  ...halves({ id: k + '-900-simple', computer: k, widths: [900], modes: ['simple'], groups: ALL_GROUPS }),
  ...halves({ id: k + '-900-pro', computer: k, widths: [900], modes: ['pro'], groups: ALL_GROUPS }),
]));

/**
 * Presses that legitimately change nothing visible, each with its reason.
 * It can only SHRINK: on a full run, an entry that matched no press fails.
 *   screen  — regex on the screen path; control — regex on "label [region]".
 */
export const ALLOW = Object.freeze([
]);

const OUT = path.resolve(val('--out', path.join(os.tmpdir(), 'curator-setup-world-' + new Date().toISOString().replace(/[:.]/g, '-'))));
const KEEP = args.includes('--keep');
const SCREEN_BUDGET_MS = Number(val('--screen-budget', '240')) * 1000;
const PRESS_MS = 45_000;
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s]`, ...a);

if (args.includes('--list')) { for (const s of SHARDS) console.log(s.id.padEnd(16), s.computer, s.widths.join(','), s.modes.join(','), s.groups.join(',')); process.exit(0); }
if (!findBrowser()) {
  console.log('⊘ e2e-setup-world: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });

const SHARD_ID = val('--shard');
const DEV = ['--group', '--combo', '--only', '--computer'].some((f) => args.includes(f));
if (!SHARD_ID && !DEV) await driver();
else await shard();

// ── DRIVER: every shard, one at a time, each its own process and wall clock ──
async function driver() {
  const wallMin = Number(val('--wall', '22'));
  const results = [];
  const shardFails = [];
  for (const sh of SHARDS) {
    const out = path.join(OUT, sh.id);
    log(`shard ${sh.id} …`);
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [SELF, '--shard', sh.id, '--out', out, '--wall', String(wallMin), ...(KEEP ? ['--keep'] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
      const tail = [];
      const take = (d) => { for (const l of String(d).split('\n')) if (l.trim()) { tail.push(l); if (tail.length > 40) tail.shift(); } };
      child.stdout.on('data', take); child.stderr.on('data', take);
      // A shard that outlives its own wall clock by 3 minutes is killed here.
      const hard = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, (wallMin + 3) * 60_000);
      child.on('exit', (c, sig) => { clearTimeout(hard); if (c !== 0) console.log(tail.slice(-12).map((l) => '      ' + l).join('\n')); resolve(sig ? 128 : c); });
    });
    const rp = path.join(out, 'gate-report.json');
    const rep = existsSync(rp) ? JSON.parse(readFileSync(rp, 'utf8')) : null;
    if (rep) results.push(...rep.results);
    if (!rep || rep.fatal) shardFails.push({ shard: sh.id, why: rep ? rep.fatal : 'no report (exit ' + code + ')' });
    log(`shard ${sh.id}: exit ${code}${rep && rep.tally ? ` · screens ${rep.tally.screens} · presses ${rep.tally.presses}` : ''} · ${rep ? (rep.findings || []).filter((f) => f.failing).length + ' failing' : 'NO REPORT'}`);
  }
  const report = { gate: 'e2e-setup-world', mode: 'driver', startedAt: new Date(t0).toISOString(), shards: SHARDS.map((s) => s.id), results, shardFails };
  finish(report, { fullRun: true, title: `all ${SHARDS.length} shards` });
}

// ── SHARD (or a dev slice) ──────────────────────────────────────────────
async function shard() {
  let spec;
  if (SHARD_ID) {
    spec = SHARDS.find((s) => s.id === SHARD_ID);
    if (!spec) { console.error('unknown shard ' + SHARD_ID + ' (try --list)'); process.exit(2); }
  } else {
    const comboRe = val('--combo') ? new RegExp(val('--combo')) : null;
    const groups = val('--group') ? val('--group').split(',').map((s) => s.trim()).filter(Boolean) : ALL_GROUPS;
    if (groups.some((g) => !ALL_GROUPS.includes(g))) { console.error('--group takes ' + ALL_GROUPS.join(',')); process.exit(2); }
    spec = { id: 'dev', computer: val('--computer') || null, widths: [1440, 900], modes: ['simple', 'pro'], groups, comboRe };
  }
  const ONLY = val('--only') ? new RegExp(val('--only')) : null;
  const combos = [];
  for (const width of spec.widths) for (const mode of spec.modes) {
    const name = `${mode}·light·${width}`;
    if (!spec.comboRe || spec.comboRe.test(name)) combos.push({ mode, theme: 'light', width, name });
  }
  const wallMs = Number(val('--wall', '22')) * 60_000;
  const report = { gate: 'e2e-setup-world', shard: spec.id, startedAt: new Date(t0).toISOString(), combos: combos.map((c) => c.name), groups: spec.groups, results: [] };
  const save = () => writeFileSync(path.join(OUT, 'gate-report.json'), JSON.stringify(report, null, 1));
  let world = null;
  let b = null;
  let doing = 'building the world';

  // THE WALL CLOCK: past it, the shard fails with what it was doing.
  const wall = setTimeout(() => {
    report.fatal = `wall clock (${wallMs / 60000} min) exceeded while ${doing}`;
    console.error('✗ ' + report.fatal);
    try { for (const s of (world && world.servers) || []) s.child.kill('SIGKILL'); } catch { /* gone */ }
    try { if (b && b.browser) b.browser.close().catch(() => {}); } catch { /* gone */ }
    finish(report, { fullRun: false, title: spec.id });
  }, wallMs);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { try { if (b) await withTimeout(b.close(), 10000, 'browser close'); if (world) await downWorld(world, { keep: KEEP }); } catch { /* best effort */ } process.exit(130); });

  try {
    log(`[${spec.id}] building a world of 2 computers…`);
    world = await upWorld({ computers: 2 });
    for (const s of world.servers) log(`  ${s.key.toUpperCase()} ${s.name} ${s.origin}`);
    b = await openBrowser();
    let page = null;
    const freshPage = async (origin) => {
      if (page) { try { await withTimeout(page.close(), 8000, 'closing a tab'); } catch { /* wedged */ } }
      try { page = await withTimeout(makeGatePage(b.conn), 20000, 'opening a tab'); } catch {
        log('   the browser does not answer: relaunching it');
        try { await withTimeout(b.close(), 15000, 'browser close'); } catch { /* gone */ }
        b = await openBrowser();
        page = await withTimeout(makeGatePage(b.conn), 20000, 'opening a tab after a relaunch');
      }
      await withTimeout(goto(page, origin + '/api/version'), 30000, 'loading ' + origin);
      return page;
    };
    for (const s of world.servers) {
      if (spec.computer && s.key !== spec.computer) continue;
      await freshPage(s.origin);
      // 1440 Simple and Pro share one record: Pro presses only what Simple did not show.
      const seenByWidth = new Map();
      for (const combo of combos) {
        const setCombo = async () => {
          await page.setViewport(combo.width, 900, 1);
          await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: combo.theme }] });
          await goto(page, s.origin + '/');
        };
        const ctx = { origin: s.origin, combo };
        doing = `discovering the screens of ${s.name} · ${combo.name}`;
        let screens = [];
        try { await setCombo(); screens = await withTimeout(discoverScreens(page, ctx, { only: ONLY, groups: spec.groups }), 180_000, doing); } catch (e) {
          report.results.push({ computer: s.name, combo: combo.name, discoverError: String(e.message || e) }); log('discover failed', e.message);
          await freshPage(s.origin); continue;
        }
        if (spec.slice) {
          // "All projects" (Pro only) goes last, so the others keep their slice in both modes.
          const order = [...new Set(screens.map((x) => x.entity))].sort((x, y) => /All projects/.test(x) - /All projects/.test(y));
          screens = screens.filter((x) => order.indexOf(x.entity) % spec.slice[1] === spec.slice[0]);
        }
        log(`${s.name} · ${combo.name}: ${screens.length} screens`);
        if (!seenByWidth.has(combo.width)) seenByWidth.set(combo.width, new Set());
        const seen = seenByWidth.get(combo.width);
        const which = combo.width >= 1440 ? null : (c, isDoor) => isDoor || c.region === 'rail' || c.region === 'setup';
        for (const sc of screens) {
          doing = `${s.name} · ${combo.name} · ${sc.path}`;
          let r;
          try {
            r = await withTimeout(pressScreen(page, ctx, sc, seen, { budgetMs: SCREEN_BUDGET_MS, which, pressMs: PRESS_MS, dedupeAcrossModes: combo.width >= 1440 }), SCREEN_BUDGET_MS + 90_000, 'the screen ' + sc.path);
          } catch (e) {
            r = e.partial || { couldNotDraw: [], errors: [], vocab: [], presses: [] };
            r.timedOut = String(e.message || e);
            log(`   ${sc.path}: TIMED OUT — ${r.timedOut}; recreating the tab`);
            await freshPage(s.origin); await setCombo();
          }
          if (!r.timedOut && r.recipeError && /timed out/.test(r.recipeError) && !(await pageAlive(page))) {
            log('   the tab stopped answering: recreating it'); await freshPage(s.origin); await setCombo();
          }
          const n = (k) => (r.presses || []).filter((p) => p.result === k).length;
          const doorsBad = (r.presses || []).filter((p) => p.door && !p.door.ok).length;
          log(`   ${sc.path}: ${r.recipeError ? 'RECIPE ' + r.recipeError.slice(0, 120) + ' ' : ''}${r.couldNotDraw.length ? 'COULD-NOT-DRAW ' : ''}${r.errors.length ? 'errors ' + r.errors.length + ' ' : ''}${r.vocab.length ? 'VOCAB ' + r.vocab.length + ' ' : ''}presses ${(r.presses || []).length} dead ${n('dead')} doors ${(r.presses || []).filter((p) => p.door).length}${doorsBad ? ' BAD ' + doorsBad : ''}`);
          report.results.push({ computer: s.name, computerKey: s.key, combo: combo.name, screen: sc.path, group: sc.group, ...r });
          save();
        }
      }
    }
  } catch (e) {
    console.error(e.stack || e);
    report.fatal = `${String(e.message || e)} (while ${doing})`;
  } finally {
    doing = 'stopping the servers and the browser';
    if (b) { try { await withTimeout(b.close(), 15000, 'browser close'); } catch { /* gone */ } }
    if (world) {
      report.serverLogTail = Object.fromEntries(world.servers.map((s) => [s.name, s.log().slice(-4000)]));
      try { await withTimeout(downWorld(world, { keep: KEEP }), 30000, 'stopping the world'); } catch { for (const s of world.servers) { try { s.child.kill('SIGKILL'); } catch { /* gone */ } } }
    }
  }
  clearTimeout(wall);
  finish(report, { fullRun: false, title: spec.id });
}

// ── Verdict ──────────────────────────────────────────────────────────────
function finish(report, { fullRun, title }) {
  report.finishedAt = new Date().toISOString();
  const groups = new Map();
  const addF = (kind, screen, control, detail, where) => {
    const k = kind + '|' + screen + '|' + control + '|' + detail;
    if (!groups.has(k)) groups.set(k, { kind, screen, control, detail, where: new Set() });
    groups.get(k).where.add(where);
  };
  const allowHits = new Map(ALLOW.map((a, i) => [i, 0]));
  const allowed = (screen, control) => {
    const i = ALLOW.findIndex((a) => a.screen.test(screen) && a.control.test(control));
    if (i >= 0) allowHits.set(i, allowHits.get(i) + 1);
    return i >= 0;
  };
  const tally = { screens: 0, presses: 0, dead: 0, allowed: 0, blocked: 0, covered: 0, current: 0, skipped: 0, doors: 0, doorsBad: 0, vocab: 0, timeouts: 0 };
  if (report.fatal) addF('run-failed', '(run)', '', report.fatal, title);
  for (const f of report.shardFails || []) addF('run-failed', '(shard ' + f.shard + ')', '', f.why, f.shard);
  for (const r of report.results) {
    if (!r.screen) { if (r.discoverError) addF('discover-error', '(discovery)', '', r.discoverError, r.computer + ' · ' + r.combo); continue; }
    tally.screens++;
    const where = r.computer + ' · ' + r.combo;
    if (r.timedOut) { tally.timeouts++; addF('timed-out', r.screen, '', r.timedOut, where); }
    // A tab that existed at discovery and is gone after this run's own presses changed the
    // world (Back up now empties "Changes") is a warning, not a crash; any other miss fails.
    if (r.recipeError) addF(/press refused for #main \[role="tab"\].*"missing":true/.test(r.recipeError) ? 'screen-gone' : 'screen-unreachable', r.screen, '', r.recipeError, where);
    for (const c of r.couldNotDraw || []) addF('could-not-draw', r.screen, '(on draw)', c, where);
    for (const e of r.errors || []) addF('error-on-draw', r.screen, '(on draw)', e, where);
    for (const v of r.vocab || []) { tally.vocab++; addF('vocab-fault', r.screen, '(on draw)', v, where); }
    // v4.18.0 (P10): a › that is not a press is a dead press nobody could try (the gate presses controls only).
    for (const c of r.chevrons || []) addF('dead-chevron', r.screen, '(on draw)', c, where);
    // …and every › it did NOT judge (clipped by a scroll box, covered by another layer): a warning, listed for review.
    for (const c of r.chevronsSkipped || []) addF('chevron-not-judged', r.screen, '(on draw)', c, where);
    for (const p of r.presses || []) {
      tally.presses++;
      const control = p.label + ' [' + p.region + ']';
      if (p.result === 'dead') {
        if (allowed(r.screen, control)) tally.allowed++;
        else { tally.dead++; addF('dead-press', r.screen, control, 'nothing changed: no visible change, request, link, copy, dialog or focus move', where); }
      }
      if (p.result === 'press-timeout') { tally.timeouts++; addF('timed-out', r.screen, control, p.evidence, where); }
      if (p.result === 'blocked') tally.blocked++;
      if (p.result === 'noop-current') tally.current++;
      if (p.result === 'covered') { tally.covered++; addF('covered', r.screen, control, p.evidence, where); }
      if (p.result === 'skipped-budget') { tally.skipped++; addF('skipped-for-time', r.screen, control, 'the screen budget ran out before this press', where); }
      for (const e of p.errors || []) addF('error-on-press', r.screen, control, e, where);
      for (const c of p.couldNotDraw || []) addF('could-not-draw', r.screen, control, c, where);
      for (const v of p.vocab || []) { tally.vocab++; addF('vocab-fault', r.screen, control, v, where); }
      for (const l of p.badLinks || []) addF('bad-link', r.screen, control, l, where);
      if (p.door) { tally.doors++; if (!p.door.ok) { tally.doorsBad++; addF('door-opens-nothing', r.screen, control, p.door.why + ' — target ' + JSON.stringify(p.door.target), where); } }
      if (p.restoreError) addF('restore-error', r.screen, control, p.restoreError, where);
    }
  }
  if (fullRun && !report.fatal && !(report.shardFails || []).length) {
    for (const [i, hits] of allowHits) if (!hits) addF('stale-allow-entry', '(allow-list)', String(ALLOW[i].control), 'matched no press in a full run — remove it (the list only shrinks): ' + ALLOW[i].reason, 'all');
  }
  const FAIL = new Set(['run-failed', 'timed-out', 'discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'error-on-press', 'dead-press', 'dead-chevron', 'vocab-fault', 'door-opens-nothing', 'bad-link', 'skipped-for-time', 'stale-allow-entry']);
  const findings = [...groups.values()].map((g) => ({ ...g, where: [...g.where], failing: FAIL.has(g.kind) }));
  report.findings = findings;
  report.tally = tally;
  const failing = findings.filter((f) => f.failing);
  const lines = [];
  lines.push(`e2e-setup-world — ${title}, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  lines.push(`screens ${tally.screens} · presses ${tally.presses} · dead ${tally.dead} (+${tally.allowed} allow-listed) · doors ${tally.doors} (${tally.doorsBad} bad) · vocabulary faults ${tally.vocab} · timed out ${tally.timeouts} · blocked-by-harness ${tally.blocked} · covered ${tally.covered} · already-current ${tally.current} · skipped ${tally.skipped}`);
  lines.push(`findings: ${failing.length} failing (grouped), ${findings.length - failing.length} warnings`);
  const order = ['run-failed', 'timed-out', 'discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'error-on-press', 'vocab-fault', 'door-opens-nothing', 'dead-press', 'dead-chevron', 'bad-link', 'skipped-for-time', 'stale-allow-entry', 'screen-gone', 'restore-error', 'covered', 'chevron-not-judged'];
  for (const kind of order) {
    const fs = findings.filter((f) => f.kind === kind);
    if (!fs.length) continue;
    lines.push('', `── ${kind} (${fs.length})${FAIL.has(kind) ? '' : ' — warning'} ──`);
    for (const f of fs) lines.push(`  ${FAIL.has(kind) ? '✗' : '·'} ${f.screen}${f.control ? ' — ' + f.control : ''}: ${String(f.detail).slice(0, 600)}\n      on ${f.where.slice(0, 4).join('; ')}${f.where.length > 4 ? ` (+${f.where.length - 4} more)` : ''}`);
  }
  writeFileSync(path.join(OUT, 'gate-report.json'), JSON.stringify(report, null, 1));
  writeFileSync(path.join(OUT, 'gate-summary.txt'), lines.join('\n') + '\n');
  console.log('\n' + lines.join('\n'));
  console.log(`\nreport: ${path.join(OUT, 'gate-report.json')}\nsummary: ${path.join(OUT, 'gate-summary.txt')}`);
  console.log(failing.length ? `\n${failing.length} failed` : '\n0 failed');
  hardExit(failing.length ? 1 : 0, 'e2e-setup-world');
}
