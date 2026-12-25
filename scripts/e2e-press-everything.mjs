#!/usr/bin/env node
/**
 * e2e-press-everything.mjs — VISIT EVERY SCREEN AND PRESS EVERY CONTROL, on
 * every computer of a real multi-computer world (scripts/world-computers.mjs),
 * in Simple and Pro, light and dark, at 1440 and 900 px. LIVE_LOCAL: real
 * servers on 127.0.0.1, a headless Chrome over the DevTools Protocol, no
 * network, no model call, no real file of the person's.
 *
 * SCREENS (discovered at run time, in a stable order, from what the app draws):
 *   Home · Your brain › each domain › each tab · Team's brain (its list, each
 *   brain, each tab) · Agents' brain › each project › each tab · Backup (each
 *   tab) · Settings › each tab · the Setup panel opened over Home with each
 *   line's own page, and one project's page beside the project.
 *
 * ON EACH SCREEN:
 *   · fails on a "Could not draw" banner, a console error, an uncaught
 *     exception, a failed /api request (4xx/5xx/no answer);
 *   · finds every visible, enabled control (buttons, links, tabs, chevrons,
 *     listbox options, switches, radios, ⓘ toggletips…) and PRESSES it with a
 *     real pointer at coordinates — scrolled into view, hit-tested with
 *     elementFromPoint, CDP mouse events, never el.click() — then asserts that
 *     something visible changed (a DOM change on a visible node, a navigation,
 *     a link recorded instead of opened, a copy, a confirm, a file chooser). A
 *     press with none of these is a DEAD PRESS. Then it restores the screen
 *     (Escape, else the screen's recipe again from a reload).
 *   · The deny-list is at the SERVER-ROUTE level (scripts/test-helpers/
 *     press-kit.mjs BLOCKED_ROUTES, each with its reason): native dialogs,
 *     Finder, self-update, model spend, deletes, disconnect/rotate/revoke. The
 *     control is still pressed; the route is answered 503 by the harness and
 *     the press is recorded "blocked" (never "dead"). Links never open: their
 *     URL is recorded and must be a well-formed https URL (or a same-origin
 *     page). Back up now runs for real: the remote is a local bare repository.
 *   · Depth 1: the controls of the screen as drawn. A drawer or panel a press
 *     opens is checked for errors and closed; its own controls are pressed
 *     only where the drawer is itself a screen (Setup's pages).
 *
 *   node scripts/e2e-press-everything.mjs [--computers 2|3] [--matrix quick|full|draw]
 *        [--only <regex on screen path>] [--combo <regex on combo name>]
 *        [--screen-budget <s>] [--out <dir>] [--keep]
 *
 *   --matrix quick (default): presses in two combos (simple·light·1440 and
 *   pro·dark·900), draws every screen in the other six; full: presses in all
 *   eight; draw: draws only. Writes <out>/press-report.json and
 *   <out>/press-summary.txt; exits 1 when anything failed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { upWorld, downWorld } from './world-computers.mjs';
import {
  findBrowser, openBrowser, makePage, goto, reload, settled, evalSafe, pressSel, pressPoint, key, setUiDetail,
  couldNotDraw, signature, enumerate, pointForKey, judgeSelfCheck,
} from './test-helpers/press-kit.mjs';

const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const N = Number(val('--computers', '2'));
const MATRIX = val('--matrix', 'quick');
const ONLY = val('--only') ? new RegExp(val('--only')) : null;
const COMBO_RE = val('--combo') ? new RegExp(val('--combo')) : null;
const SCREEN_BUDGET_MS = Number(val('--screen-budget', '90')) * 1000;
const OUT = path.resolve(val('--out', path.join(os.tmpdir(), 'curator-press-' + new Date().toISOString().replace(/[:.]/g, '-'))));
const KEEP = args.includes('--keep');

if (!findBrowser()) {
  console.log('⊘ e2e-press-everything: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const COMBOS = [];
for (const width of [1440, 900]) for (const mode of ['simple', 'pro']) for (const theme of ['light', 'dark']) COMBOS.push({ mode, theme, width, name: `${mode}·${theme}·${width}` });
const PRESS_COMBOS = MATRIX === 'full' ? COMBOS.map((c) => c.name) : MATRIX === 'draw' ? [] : ['simple·light·1440', 'pro·dark·900'];

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);

// ── Screen recipes ───────────────────────────────────────────────────────
// A recipe is the way to a screen from a fresh load: the view, then real
// presses. Each step: { view } | { press: css, text?: regex-source } | { setup: true } | { unsent: true }.

async function applyCombo(page, origin, combo) {
  await setUiDetail(page, combo.mode === 'pro');
  // Setup's width is kept on the server (v4.20.0, /api/config/setup-dock), and its toggle is pressed like every
  // other button: every screen starts from the narrow panel the walk discovered its lines in.
  await evalSafe(page, async () => {
    localStorage.setItem('curator-next-setup-dock', 'normal');
    const r = await fetch('/api/config/setup-dock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupDock: 'normal' }) });
    return r.status;
  });
  await evalSafe(page, (c) => {
    localStorage.setItem('curator-next-theme', c.theme);
    localStorage.setItem('curator-next-pro', c.mode === 'pro' ? '1' : '0');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  }, combo);
}

async function runRecipe(page, ctx, steps) {
  const { origin, combo } = ctx;
  for (const st of steps) {
    if (st.view) {
      await applyCombo(page, origin, combo);
      await evalSafe(page, (v) => { localStorage.setItem('curator-next-view', v); }, st.view);
      await reload(page);
      await settled(page, { quiet: 600, max: 15000 });
    } else if (st.press) {
      await pressSel(page, st.press, st.text || null);
      await delay(250);
      await settled(page, { quiet: 500, max: 12000 });
    } else if (st.unsent) {
      // Backup › Changes exists only while something waits to be sent (sync/model.js backupTabItems), and this walk presses
      // Back up now for real: one page is changed first, so the tab is there to press, every time the screen is built.
      writeFileSync(path.join(ctx.unsentDir, 'press-walk.md'), '# Press walk\n\nChanged ' + new Date().toISOString() + '\n');
    } else if (st.setup) {
      const open = await evalSafe(page, () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; });
      if (open !== true) { await pressSel(page, '#rail-setup'); await delay(300); await settled(page, { quiet: 500, max: 12000 }); }
    }
  }
}

const texts = (page, sel, inner = null) => evalSafe(page, (s, i) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0)
  .map((e) => ((i && e.querySelector(i)) || e).textContent.replace(/\s+/g, ' ').trim()).filter(Boolean), sel, inner);

/** Discover the screens of one combo, in a stable order. */
async function discover(page, ctx) {
  const screens = [];
  const add = (p, steps, group) => { if (!ONLY || ONLY.test(p)) screens.push({ path: p, steps, group: group || p }); };
  const tabsOf = async (steps, base, group) => {
    await runRecipe(page, ctx, steps);
    const tabs = await texts(page, '#main [role="tab"]', '.kit-tab-label');
    if (!Array.isArray(tabs) || !tabs.length) { add(base, steps, group); return; }
    // A tab's label carries live counts ("Changes ↑6 ↓0"), which move while the walk runs: name it by its words only.
    const names = tabs.map((t) => ((t.match(/^[^\d↑↓·]+/) || [t])[0]).trim()).filter(Boolean);
    for (const t of [...new Set(names)]) add(base + ' › ' + t, [...steps, { press: '#main [role="tab"]', text: '^\\s*' + esc(t) }], group);
  };
  add('Home', [{ view: 'home' }]);
  // Your brain
  await runRecipe(page, ctx, [{ view: 'domains' }]);
  const domains = await texts(page, '#sidebar .cur-sb-row', '.cur-sb-name');
  for (const d of Array.isArray(domains) ? [...new Set(domains)] : []) {
    await tabsOf([{ view: 'domains' }, { press: '#sidebar .cur-sb-row', text: esc(d) }], "Your brain › " + d, 'domains:' + d);
  }
  // Team's brain: the list, then each brain it lists
  await tabsOf([{ view: 'shared' }], "Team's brain", 'shared');
  await runRecipe(page, ctx, [{ view: 'shared' }]);
  const brains = await texts(page, '#main [data-tb-act="open"]');
  for (const b of Array.isArray(brains) ? [...new Set(brains)] : []) {
    await tabsOf([{ view: 'shared' }, { press: '#main [data-tb-act="open"]', text: esc(b.slice(0, 40)) }], "Team's brain › " + b.slice(0, 40), 'shared:' + b);
  }
  // Agents' brain
  await runRecipe(page, ctx, [{ view: 'memory' }]);
  const projects = await texts(page, '#sidebar .cur-sb-row', '.cur-sb-name');
  const projectList = Array.isArray(projects) ? [...new Set(projects)] : [];
  for (const p of projectList) {
    await tabsOf([{ view: 'memory' }, { press: '#sidebar .cur-sb-row', text: esc(p) }], "Agents' brain › " + p, 'memory:' + p);
    // v4.23.0: a project is one page; what its tabs held is behind these presses.
    for (const [name, sel] of [['All handoffs', '#prj-history-open'], ['Which agent can continue', '#prj-open-agents'], ['How much they read', '#prj-open-reading']]) {
      if ((await texts(page, sel) || []).length) add("Agents' brain › " + p + ' › ' + name, [{ view: 'memory' }, { press: '#sidebar .cur-sb-row', text: esc(p) }, { press: sel }], 'memory:' + p);
    }
  }
  await tabsOf([{ unsent: true }, { view: 'sync' }], 'Backup', 'sync');
  await tabsOf([{ view: 'settings' }], 'Settings', 'settings');
  // Setup has two levels (v4.17.1, A31): level 1, then every line's own page (a project, an agent, Backup, Recent changes …).
  // Its old sections had a head to open; with those gone this walk had opened no Setup page at all over Home.
  await runRecipe(page, ctx, [{ view: 'home' }, { setup: true }]);
  add('Setup (over Home)', [{ view: 'home' }, { setup: true }], 'setup');
  const lines = await evalSafe(page, () => [...document.querySelectorAll('#setup-dock [data-su-act="open-line"]')].map((l) => l.getAttribute('data-su-value')).filter(Boolean));
  if (!Array.isArray(lines) || !lines.length) throw new Error('Setup shows no line to open');
  // A line is `.su-li` in the narrow panel and `.su-part` in the wide form's branch (v4.20.0).
  const open = (k) => ({ press: '#setup-dock [data-su-act="open-line"][data-su-value="' + k.replace(/"/g, '\\"') + '"]' });
  for (const k of [...new Set(lines)]) add('Setup (over Home) › ' + k, [{ view: 'home' }, { setup: true }, open(k)], 'setup');
  // …and one project's page beside the project itself (the panel is the same over every project).
  const own = lines.find((k) => projectList.some((p) => k.startsWith('project:') && k.endsWith('/' + p)));
  if (own) { const p = own.slice(own.lastIndexOf('/') + 1); add("Setup (over Agents' brain › " + p + ') › ' + own, [{ view: 'memory' }, { press: '#sidebar .cur-sb-row', text: esc(p) }, { setup: true }, open(own)], 'setup:' + p); }
  return screens;
}

// ── Pressing ─────────────────────────────────────────────────────────────

const errorsOf = (evs) => evs.filter((e) => e.kind === 'console-error' || e.kind === 'exception' || e.kind === 'api-fail');
const fmtErr = (e) => e.kind === 'api-fail' ? `${e.method || ''} ${String(e.url).replace(/^https?:\/\/[^/]+/, '')} → ${e.status}${e.error ? ' ' + e.error : ''}` : `${e.kind}: ${e.text}`;

function validOpened(o) {
  if (o.kind === 'external-link' || o.kind === 'window.open') {
    try { const u = new URL(o.url); return u.protocol === 'https:' || u.protocol === 'mailto:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)); } catch { return false; }
  }
  return true;
}

async function drawScreen(page, ctx, screen) {
  const m = page.mark();
  let recipeError = null;
  try { await runRecipe(page, ctx, screen.steps); } catch (e) { recipeError = String(e.message || e); }
  await delay(300);
  const cnd = await couldNotDraw(page);
  const evs = page.since(m);
  return { recipeError, couldNotDraw: cnd.filter((c) => c.visible).map((c) => c.text), errors: errorsOf(evs).map(fmtErr), blocked: evs.filter((e) => e.kind === 'blocked').map((e) => e.method + ' ' + e.url.replace(/^https?:\/\/[^/]+/, '') + ' (' + e.reason + ')') };
}

async function pressScreen(page, ctx, screen, seenChrome) {
  const startedAt = Date.now();
  const res = await drawScreen(page, ctx, screen);
  res.presses = [];
  if (res.recipeError) return res;
  let base = await signature(page);
  const baseCnd = new Set((await couldNotDraw(page)).map((c) => c.text));
  const controls = await enumerate(page);
  res.controls = controls.length;
  for (const c of controls) {
    const rec = { key: c.key, label: c.label, region: c.region, role: c.role };
    // Persistent chrome is pressed once per combo; the tab strip once per entity.
    // The Setup panel's controls once per host (each section screen adds only its own body's controls);
    // the page under an open Setup panel was pressed on its own screen.
    const scope = c.region === 'rail' ? 'rail' : c.region === 'sidebar' ? 'sidebar:' + screen.group.split(':')[0] : c.role === 'tab' && c.region === 'main' ? 'tab:' + screen.group
      : c.region === 'setup' ? 'setup:' + screen.group : screen.group.startsWith('setup') && c.region === 'main' ? 'under-setup:' + screen.group : null;
    if (scope) {
      const k = scope + '|' + c.key;
      if (seenChrome.has(k)) continue;
      seenChrome.add(k);
    }
    if (Date.now() - startedAt > SCREEN_BUDGET_MS) { rec.result = 'skipped-budget'; res.presses.push(rec); continue; }
    let pt = await pointForKey(page, c.key);
    if (pt && (pt.missing || pt.__error)) {
      // The screen may have moved on (a timer, a refresh): rebuild it once.
      try { await runRecipe(page, ctx, screen.steps); base = await signature(page); } catch { /* recorded below */ }
      pt = await pointForKey(page, c.key);
    }
    if (!pt || pt.missing || pt.__error) { rec.result = 'vanished'; res.presses.push(rec); continue; }
    if (pt.zero) { rec.result = 'vanished'; res.presses.push(rec); continue; }
    if (pt.covered) { rec.result = 'covered'; rec.evidence = 'elementFromPoint hit ' + pt.covered; res.presses.push(rec); continue; }
    // Hover first and let hover effects settle; record what changes by itself (noise).
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
    await evalSafe(page, () => window.__pe && window.__pe.startNoise());
    await delay(200);
    const loadBefore = await evalSafe(page, () => window.__pe && window.__pe.stopNoise() >= 0 && window.__pe.loadId);
    await evalSafe(page, () => window.__pe.startWatch());
    const m = page.mark();
    await pressPoint(page, pt.x, pt.y);
    await delay(200);
    await settled(page, { quiet: 300, max: 3000 });
    const loadAfter = await evalSafe(page, () => window.__pe && window.__pe.loadId);
    const navigated = loadAfter !== loadBefore;
    let w = navigated ? null : await evalSafe(page, () => window.__pe.stopWatch());
    if (w && w.__error) w = null;
    const evs = page.since(m);
    const errs = errorsOf(evs).map(fmtErr);
    const blocked = evs.filter((e) => e.kind === 'blocked');
    const chooser = evs.some((e) => e.kind === 'file-chooser');
    const cndNow = (await couldNotDraw(page)).filter((x) => x.visible && !baseCnd.has(x.text)).map((x) => x.text);
    const opened = w ? w.opened : [];
    const badOpened = opened.filter((o) => !validOpened(o));
    let result;
    if (navigated) result = 'alive';
    else if (w && (w.muts > 0 || opened.length || w.clip.length || w.dialogs.length)) result = 'alive';
    else if (chooser) result = 'alive';
    else if (blocked.length) result = 'blocked';
    else if (c.current) result = 'noop-current'; // the tab / row / radio already chosen: nothing to change
    else result = 'dead';
    rec.result = result;
    // A dead press whose control is no longer where the pointer was: the page moved under it. Said, so the cause is known.
    const after = result === 'dead' ? await pointForKey(page, c.key) : null;
    const slid = after && Number.isFinite(after.x) && (Math.abs(after.x - pt.x) > 2 || Math.abs(after.y - pt.y) > 2) ? `the control moved under the pointer: ${Math.round(pt.x)},${Math.round(pt.y)} → ${Math.round(after.x)},${Math.round(after.y)}` : '';
    rec.evidence = navigated ? 'navigated (page reloaded)' : w ? [w.muts ? w.muts + ' visible change(s): ' + w.sample.join(' ') : '', opened.map((o) => o.kind + ' ' + o.url).join(' '),
      w.clip.length ? 'copied' : '', w.dialogs.map((d) => d.kind + ': ' + d.text).join(' '), chooser ? 'file chooser' : '', w.focusMoved ? 'focus → ' + w.focusMoved : '', slid].filter(Boolean).join(' · ') : '';
    if (errs.length) rec.errors = errs;
    if (cndNow.length) rec.couldNotDraw = cndNow;
    if (blocked.length) rec.blocked = blocked.map((b) => b.method + ' ' + b.url.replace(/^https?:\/\/[^/]+/, '') + ' (' + b.reason + ')');
    if (badOpened.length) rec.badLinks = badOpened.map((o) => o.kind + ' ' + o.url);
    if (opened.length) rec.opened = opened.map((o) => o.kind + ' ' + o.url);
    res.presses.push(rec);
    // Restore: Escape, else the recipe again.
    const now = await signature(page);
    if (now !== base) {
      await key(page, 'Escape');
      await delay(300);
      await settled(page, { quiet: 300, max: 3000 });
      const again = await signature(page);
      if (again !== base) {
        try { await runRecipe(page, ctx, screen.steps); } catch (e) { rec.restoreError = String(e.message || e); }
        base = await signature(page);
      }
    }
  }
  res.ms = Date.now() - startedAt;
  return res;
}

// ── Run ──────────────────────────────────────────────────────────────────

mkdirSync(OUT, { recursive: true });
let onSignalCleanup = null;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { if (onSignalCleanup) await onSignalCleanup().catch(() => {}); process.exit(130); });
const report = { startedAt: new Date().toISOString(), computers: N, matrix: MATRIX, pressCombos: PRESS_COMBOS, screenBudgetS: SCREEN_BUDGET_MS / 1000, results: [] };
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
    const page = await makePage(b.conn);
    await goto(page, s.origin + '/api/version');
    for (const combo of COMBOS) {
      if (COMBO_RE && !COMBO_RE.test(combo.name)) continue;
      const press = PRESS_COMBOS.includes(combo.name);
      await page.setViewport(combo.width, 1000, 1);
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: combo.theme }] });
      const ctx = { origin: s.origin, combo, unsentDir: world.W.computers.find((c) => c.key === s.key).domains };
      await goto(page, s.origin + '/');
      // On a page that stands still; a late reading of the app's own may fall into one try, never into three.
      let judge = null;
      for (let i = 0; i < 3; i++) { await settled(page, { quiet: 600, max: 15000 }); judge = await judgeSelfCheck(page); if (!judge) break; }
      if (judge) throw new Error('the press judge is wrong, so no verdict below would count: ' + (judge.__error || judge));
      let screens = [];
      try { screens = await discover(page, ctx); } catch (e) { report.results.push({ computer: s.name, combo: combo.name, discoverError: String(e.message || e) }); log('discover failed', e.message); continue; }
      log(`${s.name} · ${combo.name}: ${screens.length} screens, ${press ? 'pressing' : 'drawing'}`);
      const seenChrome = new Set();
      for (const sc of screens) {
        const r = press ? await pressScreen(page, ctx, sc, seenChrome) : await drawScreen(page, ctx, sc);
        const dead = (r.presses || []).filter((p) => p.result === 'dead').length;
        const perr = (r.presses || []).filter((p) => p.errors || p.couldNotDraw).length;
        log(`   ${sc.path}: ${r.recipeError ? 'RECIPE ' + r.recipeError.slice(0, 120) : ''}${r.couldNotDraw.length ? ' COULD-NOT-DRAW' : ''}${r.errors.length ? ' errors ' + r.errors.length : ''}${press ? ` presses ${(r.presses || []).length} dead ${dead} err ${perr}` : ''}`);
        report.results.push({ computer: s.name, computerKey: s.key, combo: combo.name, screen: sc.path, ...r });
        writeFileSync(path.join(OUT, 'press-report.json'), JSON.stringify(report, null, 1));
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

// ── Summary ──────────────────────────────────────────────────────────────
report.finishedAt = new Date().toISOString();
const groups = new Map();
const addF = (kind, screen, control, detail, where) => {
  const k = kind + '|' + screen.replace(/ › (Simple|Pro)$/, '') + '|' + control + '|' + detail;
  if (!groups.has(k)) groups.set(k, { kind, screen, control, detail, where: new Set() });
  groups.get(k).where.add(where);
};
let screensN = 0, pressesN = 0, deadN = 0, blockedN = 0, coveredN = 0, skippedN = 0, noopN = 0;
for (const r of report.results) {
  if (!r.screen) { if (r.discoverError) addF('discover-error', '(discovery)', '', r.discoverError, r.computer + ' ' + r.combo); continue; }
  screensN++;
  const where = r.computer + ' · ' + r.combo;
  if (r.recipeError) addF('screen-unreachable', r.screen, '', r.recipeError, where);
  for (const c of r.couldNotDraw || []) addF('could-not-draw', r.screen, '(on draw)', c, where);
  for (const e of r.errors || []) addF('error-on-draw', r.screen, '(on draw)', e, where);
  for (const p of r.presses || []) {
    pressesN++;
    if (p.result === 'dead') { deadN++; addF('dead-press', r.screen, p.label + ' [' + p.region + ']', 'nothing visible changed', where); }
    if (p.result === 'blocked') blockedN++;
    if (p.result === 'noop-current') noopN++;
    if (p.result === 'covered') { coveredN++; addF('covered', r.screen, p.label + ' [' + p.region + ']', p.evidence, where); }
    if (p.result === 'skipped-budget') skippedN++;
    for (const e of p.errors || []) addF('error-on-press', r.screen, p.label + ' [' + p.region + ']', e, where);
    for (const c of p.couldNotDraw || []) addF('could-not-draw', r.screen, p.label + ' [' + p.region + ']', c, where);
    for (const l of p.badLinks || []) addF('bad-link', r.screen, p.label + ' [' + p.region + ']', l, where);
    if (p.restoreError) addF('restore-error', r.screen, p.label + ' [' + p.region + ']', p.restoreError, where);
  }
}
const findings = [...groups.values()].map((g) => ({ ...g, where: [...g.where] }));
report.findings = findings;
const FAIL_KINDS = new Set(['discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'dead-press', 'error-on-press', 'bad-link']);
const failing = findings.filter((f) => FAIL_KINDS.has(f.kind));
const lines = [];
lines.push(`e2e-press-everything — ${N} computers, matrix ${MATRIX}, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
lines.push(`screens ${screensN} · presses ${pressesN} · dead ${deadN} · blocked-by-harness ${blockedN} · covered ${coveredN} · already-current ${noopN} · skipped (budget) ${skippedN}`);
lines.push(`findings: ${failing.length} failing (grouped), ${findings.length - failing.length} warnings`);
const order = ['discover-error', 'screen-unreachable', 'could-not-draw', 'error-on-draw', 'error-on-press', 'dead-press', 'bad-link', 'restore-error', 'covered'];
for (const kind of order) {
  const fs = findings.filter((f) => f.kind === kind);
  if (!fs.length) continue;
  lines.push('', `── ${kind} (${fs.length}) ──`);
  for (const f of fs) lines.push(`  · ${f.screen}${f.control ? ' — ' + f.control : ''}: ${f.detail}\n      on ${f.where.slice(0, 4).join('; ')}${f.where.length > 4 ? ` (+${f.where.length - 4} more)` : ''}`);
}
writeFileSync(path.join(OUT, 'press-report.json'), JSON.stringify(report, null, 1));
writeFileSync(path.join(OUT, 'press-summary.txt'), lines.join('\n') + '\n');
console.log('\n' + lines.join('\n'));
console.log(`\nreport: ${path.join(OUT, 'press-report.json')}\nsummary: ${path.join(OUT, 'press-summary.txt')}`);
if (!exitCode && failing.length) exitCode = 1;
process.exit(exitCode);
