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
 * other. Synthetic data only.
 *
 * ON EACH COMPUTER, in Simple and Pro (light) at 1440 and at 900 px (where
 * Setup overlays the page), it visits every screen (Home, each domain's tabs,
 * Team's brain and each brain, each project's tabs, Backup, Settings, every
 * Setup section, Setup's Agents' brain section over each project) and presses
 * EVERY visible control with a real pointer (scripts/test-helpers/press.mjs:
 * hit-tested with elementFromPoint, CDP mouse events, never el.click()).
 *
 * IT FAILS ON:
 *   · a crash: "Could not draw", an uncaught exception, a console error, a
 *     failed /api request — on drawing a screen or after a press;
 *   · a DEAD PRESS: nothing visible changed, no navigation, no link / copy /
 *     dialog / file chooser, no /api request, no focus moved elsewhere —
 *     unless the control is in ALLOW below (each with its reason; the list
 *     can only shrink: an entry that matched nothing in a full run fails);
 *   · a VOCABULARY FAULT: a `[data-vocab-fault]` mark on screen (the running
 *     app draws an unknown status word as a neutral mark carrying it);
 *   · a DOOR that opens nothing: a `data-setup-door` press must open Setup at
 *     the section, item and flow it names, with focus inside the panel and no
 *     fallback notice; closing Setup must hand focus back to the door;
 *   · a malformed outward link; a screen it cannot reach; a press skipped for
 *     time (the gate never passes on a part it did not press).
 *
 *   node scripts/e2e-setup-world.mjs [--computers 2|3] [--combo <regex>]
 *        [--group home,domains,shared,memory,sync,settings,setup] [--only <regex on screen>]
 *        [--screen-budget <s>] [--press-all] [--out <dir>] [--keep]
 *
 * At 900 px only the rail, the Setup panel and the doors are pressed (the
 * page's own controls are those pressed at 1440); --press-all presses all.
 *
 * --group shards by view (each shard is a full gate for its views; a stale
 * allow-list entry is judged only on a run of every group). Writes
 * <out>/gate-report.json and <out>/gate-summary.txt; exits 1 on any failure.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { upWorld, downWorld } from './world-computers.mjs';
import { findBrowser, openBrowser, makeGatePage, goto, discoverScreens, pressScreen } from './test-helpers/press.mjs';

const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const N = Number(val('--computers', '2'));
const COMBO_RE = val('--combo') ? new RegExp(val('--combo')) : null;
const ALL_GROUPS = ['home', 'domains', 'shared', 'memory', 'sync', 'settings', 'setup'];
const GROUPS = val('--group') ? val('--group').split(',').map((s) => s.trim()).filter(Boolean) : null;
const ONLY = val('--only') ? new RegExp(val('--only')) : null;
const SCREEN_BUDGET_MS = Number(val('--screen-budget', '240')) * 1000;
const OUT = path.resolve(val('--out', path.join(os.tmpdir(), 'curator-setup-world-' + new Date().toISOString().replace(/[:.]/g, '-'))));
const KEEP = args.includes('--keep');
const FULL_RUN = !GROUPS && !ONLY && !COMBO_RE;

if (GROUPS && GROUPS.some((g) => !ALL_GROUPS.includes(g))) { console.error('--group takes ' + ALL_GROUPS.join(',')); process.exit(2); }
if (!findBrowser()) {
  console.log('⊘ e2e-setup-world: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

/**
 * Presses that legitimately change nothing visible, each with its reason.
 * It can only SHRINK: on a full run, an entry that matched no press fails.
 *   screen  — regex on the screen path; control — regex on "label [region]".
 */
export const ALLOW = Object.freeze([
]);

const COMBOS = [];
for (const width of [1440, 900]) for (const mode of ['simple', 'pro']) COMBOS.push({ mode, theme: 'light', width, name: `${mode}·light·${width}` });
// At 1440 every control is pressed. At 900 (Setup overlays the page) every
// screen is drawn and checked, and the controls that change with the width are
// pressed: the rail, the Setup panel and every door — the page's own controls
// are the same ones pressed at 1440 (BOUNDED RUNTIME; --press-all presses all).
const PRESS_ALL = args.includes('--press-all');
const whichFor = (combo) => (combo.width >= 1440 || PRESS_ALL ? null : (c, isDoor) => isDoor || c.region === 'rail' || c.region === 'setup');

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s]`, ...a);

mkdirSync(OUT, { recursive: true });
let onSignalCleanup = null;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { if (onSignalCleanup) await onSignalCleanup().catch(() => {}); process.exit(130); });
const report = { gate: 'e2e-setup-world', startedAt: new Date().toISOString(), computers: N, groups: GROUPS || ALL_GROUPS, combos: COMBOS.map((c) => c.name).filter((n) => !COMBO_RE || COMBO_RE.test(n)), results: [] };
let world = null;
let b = null;
let exitCode = 0;
try {
  log(`building a world of ${N} computers…`);
  world = await upWorld({ computers: N });
  onSignalCleanup = async () => { if (b) await b.close(); await downWorld(world, { keep: KEEP }); };
  for (const s of world.servers) log(`  ${s.key.toUpperCase()} ${s.name} ${s.origin}`);
  b = await openBrowser();
  for (const s of world.servers) {
    const page = await makeGatePage(b.conn);
    await goto(page, s.origin + '/api/version');
    for (const combo of COMBOS) {
      if (COMBO_RE && !COMBO_RE.test(combo.name)) continue;
      await page.setViewport(combo.width, 900, 1);
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: combo.theme }] });
      const ctx = { origin: s.origin, combo };
      await goto(page, s.origin + '/');
      let screens = [];
      try { screens = await discoverScreens(page, ctx, { only: ONLY, groups: GROUPS }); } catch (e) { report.results.push({ computer: s.name, combo: combo.name, discoverError: String(e.message || e) }); log('discover failed', e.message); continue; }
      log(`${s.name} · ${combo.name}: ${screens.length} screens`);
      const seen = new Set();
      for (const sc of screens) {
        const r = await pressScreen(page, ctx, sc, seen, { budgetMs: SCREEN_BUDGET_MS, which: whichFor(combo) });
        const n = (k) => (r.presses || []).filter((p) => p.result === k).length;
        const doorsBad = (r.presses || []).filter((p) => p.door && !p.door.ok).length;
        log(`   ${sc.path}: ${r.recipeError ? 'RECIPE ' + r.recipeError.slice(0, 120) + ' ' : ''}${r.couldNotDraw.length ? 'COULD-NOT-DRAW ' : ''}${r.errors.length ? 'errors ' + r.errors.length + ' ' : ''}${r.vocab.length ? 'VOCAB ' + r.vocab.length + ' ' : ''}presses ${(r.presses || []).length} dead ${n('dead')} doors ${(r.presses || []).filter((p) => p.door).length}${doorsBad ? ' BAD ' + doorsBad : ''}`);
        report.results.push({ computer: s.name, computerKey: s.key, combo: combo.name, screen: sc.path, group: sc.group, ...r });
        writeFileSync(path.join(OUT, 'gate-report.json'), JSON.stringify(report, null, 1));
      }
    }
    await page.close();
  }
} catch (e) {
  console.error(e.stack || e);
  report.fatal = String(e.stack || e);
  exitCode = 2;
} finally {
  if (b) await b.close();
  if (world) {
    report.serverLogTail = Object.fromEntries(world.servers.map((s) => [s.name, s.log().slice(-4000)]));
    await downWorld(world, { keep: KEEP });
  }
}

// ── Verdict ──────────────────────────────────────────────────────────────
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
const tally = { screens: 0, presses: 0, dead: 0, allowed: 0, blocked: 0, covered: 0, current: 0, skipped: 0, doors: 0, doorsBad: 0, vocab: 0 };
for (const r of report.results) {
  if (!r.screen) { if (r.discoverError) addF('discover-error', '(discovery)', '', r.discoverError, r.computer + ' · ' + r.combo); continue; }
  tally.screens++;
  const where = r.computer + ' · ' + r.combo;
  if (r.recipeError) addF('screen-unreachable', r.screen, '', r.recipeError, where);
  for (const c of r.couldNotDraw || []) addF('could-not-draw', r.screen, '(on draw)', c, where);
  for (const e of r.errors || []) addF('error-on-draw', r.screen, '(on draw)', e, where);
  for (const v of r.vocab || []) { tally.vocab++; addF('vocab-fault', r.screen, '(on draw)', v, where); }
  for (const p of r.presses || []) {
    tally.presses++;
    const control = p.label + ' [' + p.region + ']';
    if (p.result === 'dead') {
      if (allowed(r.screen, control)) tally.allowed++;
      else { tally.dead++; addF('dead-press', r.screen, control, 'nothing changed: no visible change, request, link, copy, dialog or focus move', where); }
    }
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
if (FULL_RUN && !report.fatal) {
  for (const [i, hits] of allowHits) if (!hits) addF('stale-allow-entry', '(allow-list)', String(ALLOW[i].control), 'matched no press in a full run — remove it (the list only shrinks): ' + ALLOW[i].reason, 'all');
}
const findings = [...groups.values()].map((g) => ({ ...g, where: [...g.where] }));
report.findings = findings;
report.tally = tally;
const FAIL = new Set(['discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'error-on-press', 'dead-press', 'vocab-fault', 'door-opens-nothing', 'bad-link', 'skipped-for-time', 'stale-allow-entry']);
const failing = findings.filter((f) => FAIL.has(f.kind));
const lines = [];
lines.push(`e2e-setup-world — ${N} computers, ${report.combos.join(' / ')}, groups ${(GROUPS || ALL_GROUPS).join(',')}, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
lines.push(`screens ${tally.screens} · presses ${tally.presses} · dead ${tally.dead} (+${tally.allowed} allow-listed) · doors ${tally.doors} (${tally.doorsBad} bad) · vocabulary faults ${tally.vocab} · blocked-by-harness ${tally.blocked} · covered ${tally.covered} · already-current ${tally.current} · skipped ${tally.skipped}`);
lines.push(`findings: ${failing.length} failing (grouped), ${findings.length - failing.length} warnings`);
const order = ['discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'error-on-press', 'vocab-fault', 'door-opens-nothing', 'dead-press', 'bad-link', 'skipped-for-time', 'stale-allow-entry', 'restore-error', 'covered'];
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
if (!exitCode && failing.length) exitCode = 1;
console.log(exitCode ? `\n${failing.length} failed` : '\n0 failed');
process.exit(exitCode);
