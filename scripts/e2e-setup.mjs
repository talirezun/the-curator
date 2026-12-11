#!/usr/bin/env node
/**
 * e2e-setup.mjs — THE SETUP PANEL in a real browser (LIVE_LOCAL; the Setup
 * release, package S4, pictures s1–s6 and rail/option-C2-final).
 *
 * Every press is a REAL pointer press at coordinates, hit-tested first
 * (elementFromPoint + CDP mouse events), never el.click(); keys are CDP key
 * events. Two isolated worlds, each with its own user-data, domains and a
 * FAKE HOME (never the real home, never a real agent harness's settings):
 *
 *   A · a FIRST RUN (no domain, no key, nothing connected):
 *       Setup opens by itself, non-modal (no dialog, no scrim, the page beside
 *       it stays pressable), without taking focus; Dismiss closes it, focus on
 *       the rail's Setup entry; a reload keeps it closed (the dismissal is
 *       stored); the rail entry reopens it (aria-expanded, focus on its
 *       title); Escape closes it and focus comes back; Tab moves inside it.
 *   B · an EXISTING person (scripts/fixtures/world-v412) with a FAKE `codex`
 *       on PATH (a script in the OS temp folder that writes the planned TOML
 *       table, the way `codex mcp add` does):
 *       Setup never opens by itself (O8); the rail entry's figure equals the
 *       panel head's; Home's chip opens it; the rail entry toggles it from
 *       Home, a domain page and Agents' brain; Settings › Show Setup opens it;
 *       Connect Codex runs the three steps (preview with the backup line →
 *       "Connect Codex" → the checklist), the fake vendor binary was run, a
 *       usage-log session line turns the MCP row green, Try it copies, Undo
 *       previews and puts the file back; the Pro tile and the theme pair are
 *       pressed (Pro on/off kept in step with Settings' switch, both themes).
 *
 *   node scripts/e2e-setup.mjs [--shots <dir>] [--keep]
 */
import { spawn } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}

if (!findBrowser()) {
  console.log('⊘ e2e-setup: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  return env;
};
async function startServer(env, extra = []) {
  const port = await freePort();
  const child = spawn(process.execPath, [...SERVER_PRELOAD, ...extra, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port), CURATOR_NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  return { child, origin, log: () => log };
}

// ── World A: a first run ──────────────────────────────────────────────────
const baseA = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-setup-a-'));
const A = { domains: path.join(baseA, 'domains'), userData: path.join(baseA, 'userdata'), home: path.join(baseA, 'home') };
for (const d of Object.values(A)) mkdirSync(d, { recursive: true });

// ── World B: an existing person, a fake `codex` on PATH ───────────────────
const baseB = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-setup-b-'));
const W = buildWorld(baseB);
const fakeBin = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-setup-bin-'));
const fakeRan = path.join(fakeBin, 'ran.log');
// The fake vendor: `codex mcp add my-curator [--env K=V]… -- <cmd> [args…]`
// appends the table Codex would write; `codex mcp remove my-curator` removes
// it. It records every argv, so the suite can prove it was the one that ran.
writeFileSync(path.join(fakeBin, 'codex'), `#!${process.execPath}
const fs = require('fs'); const path = require('path');
const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(fakeRan)}, JSON.stringify(a) + '\\n');
const dir = process.env.CODEX_HOME || path.join(process.env.HOME || '', '.codex');
const file = path.join(dir, 'config.toml');
const q = (s) => '"' + String(s).replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"') + '"';
if (a[0] === 'mcp' && a[1] === 'add') {
  const name = a[2]; let i = 3; const env = {};
  while (a[i] === '--env') { const [k, ...v] = a[i + 1].split('='); env[k] = v.join('='); i += 2; }
  if (a[i] === '--') i++;
  const cmd = a[i]; const rest = a.slice(i + 1);
  fs.mkdirSync(dir, { recursive: true });
  let t = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (t && !t.endsWith('\\n')) t += '\\n';
  t += '[mcp_servers.' + name + ']\\ncommand = ' + q(cmd) + '\\nargs = [' + rest.map(q).join(', ') + ']\\n';
  if (Object.keys(env).length) t += '\\n[mcp_servers.' + name + '.env]\\n' + Object.entries(env).map(([k, v]) => k + ' = ' + q(v)).join('\\n') + '\\n';
  fs.writeFileSync(file, t);
  process.exit(0);
}
if (a[0] === 'mcp' && a[1] === 'remove') {
  if (fs.existsSync(file)) {
    const t = fs.readFileSync(file, 'utf8');
    const out = t.split(/\\n(?=\\[)/).filter((b) => !/^\\[mcp_servers\\.my-curator(\\.env)?\\]/.test(b.replace(/^\\n+/, ''))).join('\\n');
    fs.writeFileSync(file, out);
  }
  process.exit(0);
}
process.exit(0);
`);
chmodSync(path.join(fakeBin, 'codex'), 0o755);

let browser = null;
let conn = null;
let srvA = null;
let srvB = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  /** A REAL pointer press: hit-test the element's centre, then CDP mouse events. */
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + hit.className : null };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' hit ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const tryPress = async (name, sel) => { try { await pressAt(sel); return true; } catch (e) { step(name, false, e.message); return false; } };
  const dockOpen = () => page.evaluate(() => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.getBoundingClientRect().width > 300; });
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.tagName) : null; });
  const railExpanded = () => page.evaluate(() => (document.getElementById('rail-setup') || {}).getAttribute && document.getElementById('rail-setup').getAttribute('aria-expanded'));

  // ════════════════════════════════════════════════════════════════════════
  console.log('\nA · first run');
  srvA = await startServer({ ...cleanEnv(), HOME: A.home, CURATOR_TEST_INSTALL_HOME: A.home, CURATOR_TEST_USER_DATA_DIR: A.userData, CURATOR_TEST_DOMAINS_DIR: A.domains, CURATOR_NO_BG_HEALTH: '1' });
  await page.navigate(srvA.origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(srvA.origin + '/');
  const opened = await until('Setup to open by itself', () => { const d = document.getElementById('setup-dock'); return d && !d.hidden && document.getElementById('su-title') ? document.getElementById('su-title').textContent : null; }, null, 20000).catch(() => null);
  step('first run: Setup opens by itself ("Setup · 0 of N ready")', /^Setup · 0 of \d ready$/.test(opened || ''), opened);
  const a1 = await page.evaluate(() => {
    const d = document.getElementById('setup-dock');
    return {
      region: d.getAttribute('role') === 'region' && d.getAttribute('aria-label') === 'Setup',
      modal: !!d.querySelector('[aria-modal], [role="dialog"]') || d.getAttribute('aria-modal') !== null,
      scrim: !!document.querySelector('#reader-root .reader-scrim.open'),
      focusInDock: d.contains(document.activeElement),
      docked: document.body.classList.contains('setup-docked'),
      railFigure: ((document.querySelector('#rail-setup .rail-setup-sub') || {}).textContent || ''),
      head: document.getElementById('su-title').textContent,
      firstOpen: (document.querySelector('.su-sec.is-open .su-t') || {}).textContent || '',
      agentsOnly: /Only using agents\? You don’t need an API key\./.test(d.textContent),
    };
  });
  step('non-modal: a labelled region, no dialog role, no aria-modal, no scrim', a1.region && !a1.modal && !a1.scrim, JSON.stringify(a1));
  step('the automatic open never takes focus', !a1.focusInDock, JSON.stringify(a1));
  step('the shell reserves the dock\'s width (body.setup-docked)', a1.docked);
  step('the rail\'s figure is the panel head\'s ("0/N" beside "0 of N")', a1.railFigure && a1.head.includes(a1.railFigure.replace('/', ' of ')), JSON.stringify([a1.railFigure, a1.head]));
  step('Get started is open, with the agents-only door (O15)', a1.firstOpen === 'Get started' && a1.agentsOnly, a1.firstOpen);
  await shot('s1-first-run');
  // The page beside it stays live: a real press on the rail goes to Your brain while Setup stays open.
  if (await tryPress('the rail beside the open panel takes a press', '#rail .rail-btn[data-view="domains"]')) {
    await until('Your brain', () => !!document.querySelector('#view-root') && document.querySelector('#rail .rail-btn[data-view="domains"].active'), null, 10000).catch(() => null);
    step('non-blocking: the rail beside it navigates and Setup stays open', await dockOpen());
  }
  // Tab moves inside the panel from its title (no trap, no jump to <body>).
  await page.evaluate(() => document.getElementById('su-title').focus());
  await page.pressKey('Tab');
  const tabbed = await page.evaluate(() => ({ inDock: document.getElementById('setup-dock').contains(document.activeElement), onBody: document.activeElement === document.body }));
  step('keyboard: Tab from the title moves to the next control in the panel, never <body>', tabbed.inDock && !tabbed.onBody, JSON.stringify(tabbed));
  // Dismiss Setup (the footer's), with a real press.
  if (await tryPress('Dismiss Setup is pressable', '#su-dismiss')) {
    await until('the panel to close', () => document.getElementById('setup-dock').hidden, null, 5000).catch(() => null);
    step('Dismiss Setup closes it and hands focus to the rail\'s Setup entry', !(await dockOpen()) && (await active()) === 'rail-setup' && !(await page.evaluate(() => document.body.classList.contains('setup-docked'))), await active());
  }
  await delay(400);
  await page.navigate(srvA.origin + '/');
  await until('the rail', () => !!document.getElementById('rail-setup'), null, 15000).catch(() => null);
  await delay(2500);
  step('a reload keeps it closed (the dismissal is stored in ui-state)', !(await dockOpen()));
  const st = await page.evaluate(async () => (await fetch('/api/config/ui-state')).json());
  step('…as setup.dismissed in the config (the allow-listed field)', st && st.setup && st.setup.dismissed === true, JSON.stringify(st && st.setup));
  if (await tryPress('the rail Setup entry is pressable', '#rail-setup')) {
    await until('the panel to open', () => !document.getElementById('setup-dock').hidden, null, 5000).catch(() => null);
    step('the rail entry reopens it: aria-expanded="true", focus on its title', (await dockOpen()) && (await railExpanded()) === 'true' && (await active()) === 'su-title', JSON.stringify([await railExpanded(), await active()]));
  }
  await page.pressKey('Escape');
  await delay(200);
  step('Escape inside it closes it; focus back on the rail entry; aria-expanded="false"', !(await dockOpen()) && (await active()) === 'rail-setup' && (await railExpanded()) === 'false', JSON.stringify([await active(), await railExpanded()]));
  // Keyboard open: Enter on the focused rail entry (a real key event with its text, which activates a button).
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await delay(300);
  step('keyboard: Enter on the rail entry opens it, focus on its title', (await dockOpen()) && (await active()) === 'su-title', await active());
  await pressAt('#setup-dock [data-su-close]').catch((e) => step('the × is pressable', false, e.message));
  await delay(200);
  step('the × closes it too (focus back on the rail entry)', !(await dockOpen()) && (await active()) === 'rail-setup', await active());
  srvA.child.kill(); srvA = null;

  // ════════════════════════════════════════════════════════════════════════
  console.log('\nB · an existing person, Connect Codex with a fake vendor binary');
  const envB = { ...cleanEnv(), ...W.env, PATH: fakeBin + path.delimiter + (process.env.PATH || '') };
  srvB = await startServer({ ...envB, CURATOR_E2E_FAKE_CODEX: path.join(fakeBin, 'codex') }, ['--import', path.join(REPO, 'scripts', 'fixtures', 'setup-e2e-preload.mjs')]);
  const O = srvB.origin;
  await page.navigate(O + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(O + '/');
  await until('Home', () => !!document.querySelector('.hm-page'), null, 30000);
  await delay(3000);
  step('O8: an existing person never gets Setup by itself', !(await dockOpen()));
  const ov = await page.evaluate(async () => (await fetch('/api/setup/connect/overview')).json());
  const fig = await until('the rail figure', () => ((document.querySelector('#rail-setup .rail-setup-sub') || {}).textContent || '') || null, null, 10000).catch(() => '');
  step('the rail figure is the server\'s {ready}/{counted}', fig === ov.ready + '/' + ov.counted, JSON.stringify([fig, ov.ready, ov.counted]));
  const railName = await page.evaluate(() => document.getElementById('rail-setup').getAttribute('aria-label'));
  step('the rail entry\'s name says the exact figure', railName.startsWith('Setup — ' + (ov.ready >= ov.counted ? 'all' : ov.ready + ' of ' + ov.counted)), railName);
  // ── U1 (v4.15.1): the docked panel never starves the page ────────────
  // At 1000 and 1180 px, Simple and Pro: either the main column keeps its
  // minimum beside the reserved strip, or the panel overlays (no strip); the
  // page's one H1 stays on ONE line and is never broken mid-word; and no head
  // button overlaps the breadcrumb (bounding boxes, the real Home page).
  const MAIN_MIN = 640;
  const layoutProbe = () => page.evaluate(() => {
    const main = document.getElementById('main') || document.querySelector('.main');
    const cs = getComputedStyle(main);
    const padR = parseFloat(cs.paddingRight) || 0;
    const dock = document.getElementById('setup-dock');
    const h1 = document.querySelector('#view-root h1');
    const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const kick = document.querySelector('#view-root .hm-kicker, #view-root .kit-op-kicker');
    const btns = [...document.querySelectorAll('#view-root .kit-op-acts button, #view-root .kit-op-acts a')];
    const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    const kr = kick ? r(kick) : null;
    const lh = h1 ? parseFloat(getComputedStyle(h1).lineHeight) || parseFloat(getComputedStyle(h1).fontSize) * 1.2 : 0;
    // A word broken mid-word shows as more than one line box for a single word.
    let lines = 0;
    if (h1) { const rg = document.createRange(); rg.selectNodeContents(h1); lines = new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size; }
    return {
      vw: innerWidth, docked: document.body.classList.contains('setup-docked'), dockOpen: !!dock && !dock.hidden, dockW: dock ? dock.getBoundingClientRect().width : 0,
      padR, usable: main.clientWidth - padR, h1: h1 ? { text: h1.textContent.trim(), h: h1.getBoundingClientRect().height, lh, lines } : null,
      btns: btns.map((b) => ({ name: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20), hitsKicker: !!kr && hit(r(b), kr) })),
      btnCount: btns.length, kicker: !!kr,
    };
  });
  for (const vw of [1000, 1180]) {
    for (const wantPro of [false, true]) {
      await page.setViewport(vw, 800, 1);
      if ((await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) !== wantPro) { await pressAt('#rail-pro-switch'); await delay(400); }
      if (!(await dockOpen())) { await pressAt('#rail-setup'); await delay(500); }
      await delay(400);
      const lp = await layoutProbe();
      const tag = vw + '×800 ' + (wantPro ? 'Pro' : 'Simple') + ': ';
      step(tag + 'the panel is open at its ' + (wantPro ? '560' : '420') + ' px', lp.dockOpen && Math.abs(lp.dockW - (wantPro ? 560 : 420)) < 1.5, JSON.stringify(lp));
      step(tag + 'the page keeps >= ' + MAIN_MIN + ' px beside the strip, or the panel overlays (no strip)', lp.usable >= MAIN_MIN || lp.padR === 0, JSON.stringify(lp));
      step(tag + 'Home\'s H1 is ONE line, never broken mid-word', !!lp.h1 && lp.h1.lines === 1 && lp.h1.h <= lp.h1.lh * 1.5 && lp.h1.text === 'Home', JSON.stringify(lp.h1));
      step(tag + 'no head button overlaps the breadcrumb', lp.kicker && lp.btnCount >= 1 && lp.btns.every((b) => !b.hitsKicker), JSON.stringify(lp.btns));
      if (vw === 1000) await shot('u1-1000-' + (wantPro ? 'pro' : 'simple'));
      await pressAt('#su-dismiss'); await delay(300);
    }
  }
  // Wide again: the strip IS reserved where the page keeps its minimum (Simple 1440), and Pro leaves Simple.
  await page.setViewport(1440, 900, 1);
  if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) { await pressAt('#rail-pro-switch'); await delay(400); }
  await pressAt('#rail-setup'); await delay(500);
  const wideP = await layoutProbe();
  step('1440×900 Simple: the strip is reserved (420 px) and the page keeps >= ' + MAIN_MIN + ' px', wideP.padR === 420 && wideP.usable >= MAIN_MIN, JSON.stringify(wideP));
  await pressAt('#su-dismiss'); await delay(300);
  if (ov.ready < ov.counted) {
    const chip = await until('Home\'s chip', () => (document.getElementById('hm-setup-chip') || {}).textContent || null, null, 10000).catch(() => null);
    step('Home\'s chip says the same "Setup · N of M ready"', (chip || '').includes('Setup · ' + ov.ready + ' of ' + ov.counted + ' ready'), chip);
    if (await tryPress('Home\'s chip is pressable', '#hm-setup-chip')) {
      await delay(300);
      const head = await page.evaluate(() => (document.getElementById('su-title') || {}).textContent);
      step('the chip opens Setup; its head says the same figure', (await dockOpen()) && head === 'Setup · ' + ov.ready + ' of ' + ov.counted + ' ready', head);
      await shot('s1-existing-open');
      await pressAt('#su-dismiss');
      await delay(200);
      step('closing hands focus back to the chip', (await active()) === 'hm-setup-chip', await active());
    }
  }
  // The rail entry toggles the panel from Home, a domain page and Agents' brain.
  for (const [view, label] of [['home', 'Home'], ['domains', 'a domain page (Your brain)'], ['memory', 'Agents’ brain']]) {
    if (view !== 'home') {
      await pressAt('#rail .rail-btn[data-view="' + view + '"]');
      await until(label, (v) => !!document.querySelector('#rail .rail-btn[data-view="' + v + '"].active'), view, 10000).catch(() => null);
      await delay(600);
      if (view === 'domains') {
        const dom = await page.evaluate(() => { const r = document.querySelector('#sidebar [data-domain], #sidebar .sb-row, #sidebar button[data-slug]'); return !!r; });
        if (dom) { try { await pressAt('#sidebar [data-domain], #sidebar .sb-row, #sidebar button[data-slug]'); await delay(600); } catch { /* the domain page is enough */ } }
      }
    }
    await pressAt('#rail-setup');
    await delay(300);
    const on = (await dockOpen()) && (await railExpanded()) === 'true' && (await active()) === 'su-title';
    await pressAt('#rail-setup');
    await delay(300);
    const off = !(await dockOpen()) && (await railExpanded()) === 'false' && (await active()) === 'rail-setup';
    step('the rail\'s Setup toggles the panel from ' + label + ' (open → title focused; again → closed, focus back)', on && off, JSON.stringify({ on, off }));
  }
  // Settings › Show Setup (the secondary door).
  await pressAt('#rail .rail-btn[data-view="settings"]');
  await until('Settings', () => !!document.getElementById('stg-guide-btn'), null, 15000).catch(() => null);
  if (await tryPress('Settings › Show Setup is pressable', '#stg-guide-btn')) {
    await delay(300);
    step('Settings › Show Setup opens it', await dockOpen());
    await pressAt('#su-dismiss');
    await delay(200);
    step('…and focus comes back to Show Setup', (await active()) === 'stg-guide-btn', await active());
  }
  // ── Connect Codex ─────────────────────────────────────────────────────
  await pressAt('#rail .rail-btn[data-view="home"]');
  await until('Home', () => !!document.querySelector('.hm-page'), null, 15000).catch(() => null);
  await pressAt('#rail-setup');
  await until('the panel', () => !document.getElementById('setup-dock').hidden && document.querySelector('[data-su-sec="connect"]'), null, 8000);
  const connOpen = await page.evaluate(() => document.querySelector('[data-su-sec="connect"]').classList.contains('is-open'));
  if (!connOpen) await pressAt('[data-su-sec="connect"] .su-sec-h');
  // A connected section shows its items first: start a new connection.
  await delay(400);
  if (await page.evaluate(() => !!document.getElementById('su-another') && !document.querySelector('[data-su-act="harness"]'))) await pressAt('#su-another');
  await until('the harness picker', () => document.querySelectorAll('[data-su-act="harness"]').length > 0 || document.getElementById('su-h-others'), null, 10000);
  if (!(await page.evaluate(() => !!document.getElementById('su-h-codex')))) await pressAt('#su-h-others');
  await until('Codex in the picker', () => !!document.getElementById('su-h-codex'), null, 5000);
  await pressAt('#su-h-codex');
  await pressAt('#su-role-knowledge');
  const s2 = await page.evaluate(() => ({ codex: document.getElementById('su-h-codex').getAttribute('aria-checked'), role: document.getElementById('su-role-knowledge').getAttribute('aria-checked') }));
  step('step 1: Codex and Knowledge chosen by real presses (role="radio", aria-checked)', s2.codex === 'true' && s2.role === 'true', JSON.stringify(s2));
  await shot('s2-connect-questions');
  await pressAt('#su-continue');
  const label = await until('the preview', () => { const b = document.getElementById('su-connect'); return b ? b.textContent.trim() : null; }, null, 15000).catch(() => null);
  const pv = await page.evaluate(() => ({
    text: document.getElementById('setup-dock').textContent.replace(/\s+/g, ' '),
    backup: !!document.querySelector('.su-backup-note[data-never-pro]'),
    restart: (document.querySelector('.su-restart-note') || {}).textContent || '',
  }));
  step('step 2: the preview\'s one press reads "Connect Codex"', label === 'Connect Codex', label);
  step('step 2: the backup/undo line is said in Simple ("A copy of each file is kept first…")', pv.backup && /A copy of each file is kept first\. Undo puts them back, for 30 days\./.test(pv.text), pv.text.slice(0, 400));
  step('step 2: the restart line is said', /Then /.test(pv.restart), pv.restart);
  step('step 2: Back and Other ways are there', /Back/.test(pv.text) && /Other ways/.test(pv.text));
  await shot('s3-connect-preview');
  await pressAt('#su-connect');
  await until('the checklist', () => !!document.querySelector('#setup-dock .su-outcome') && document.querySelectorAll('#setup-dock .kit-drawer-row').length >= 2, null, 20000).catch(() => null);
  const ran = existsSync(fakeRan) ? readFileSync(fakeRan, 'utf8') : '';
  step('Connect ran the FAKE vendor binary (codex mcp add my-curator … -- <cmd>)', /"mcp","add","my-curator"/.test(ran) && /"--"/.test(ran), ran.slice(0, 300));
  const toml = path.join(W.ws.home, '.codex', 'config.toml');
  const tomlText = existsSync(toml) ? readFileSync(toml, 'utf8') : '';
  step('the fake HOME\'s ~/.codex/config.toml now holds [mcp_servers.my-curator] (never the real home)', /\[mcp_servers\.my-curator\]/.test(tomlText) && toml.startsWith(os.tmpdir().replace(/\/$/, '')) || /\[mcp_servers\.my-curator\]/.test(tomlText) && toml.includes('curator-e2e-setup-b-'), toml);
  const s3 = await page.evaluate(() => ({
    outcome: (document.querySelector('#setup-dock .su-outcome') || {}).textContent || '',
    rows: [...document.querySelectorAll('#setup-dock .kit-drawer-grp .kit-drawer-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
  }));
  step('step 3: the outcome is said ("Changed … on this computer")', /Changed \d+ things? on this computer/.test(s3.outcome), s3.outcome || await page.evaluate(() => document.getElementById('setup-dock').textContent.replace(/\s+/g, ' ').slice(0, 900)));
  step('step 3: the MCP row waits for Codex ("Waiting for Codex to start it")', s3.rows.some((r) => /MCP server connection/.test(r) && /Waiting for Codex to start it|quit and reopen Codex/.test(r)), JSON.stringify(s3.rows));
  // A session from Codex, AFTER the write, in the usage log → the row turns green by itself (the 3 s poll).
  appendFileSync(path.join(W.ws.userData, '.mcp-usage.jsonl'), JSON.stringify({ ts: new Date(Date.now() + 1500).toISOString(), ev: 'session', sid: '5e55200000e2', client: 'codex' }) + '\n'
    + JSON.stringify({ ts: new Date(Date.now() + 2000).toISOString(), tool: 'list_domains', ok: true, refused: false, ms: 5, sid: '5e55200000e2' }) + '\n');
  const green = await until('the MCP row to turn green', () => [...document.querySelectorAll('#setup-dock .kit-drawer-row.is-ready')].some((r) => /MCP server connection/.test(r.textContent)), null, 25000).catch(() => false);
  step('a session line from Codex turns "MCP server connection" green by itself', !!green);
  await shot('s4-checklist');
  const tryIt = await page.evaluate(() => !!document.getElementById('su-copy-try'));
  if (tryIt) {
    await page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: O }).catch(() => null);
    await pressAt('#su-copy-try');
    await until('Copy to answer', () => /Copied\.|Could not copy/.test(document.getElementById('setup-dock').textContent), null, 8000).catch(() => null);
    step('Try it: Copy says it copied', await page.evaluate(() => /Copied\. Paste it into Codex\./.test(document.getElementById('setup-dock').textContent)), await page.evaluate(() => (document.getElementById('setup-dock').textContent.match(/(Copied|Could not copy)[^.]*\./) || ['none'])[0]));
  } else {
    step('Try it appears once rows 1–2 are green (skills found)', false, 'no Try it — skills may not be found in the fake HOME');
  }
  // Undo of a change the vendor's OWN command made: said in Simple, never silently done.
  if (await tryPress('Undo is pressable', '#su-undo')) {
    await until('the undo preview', () => !!document.getElementById('su-undo-keep'), null, 10000).catch(() => null);
    const up = await page.evaluate(() => ({ go: !!document.getElementById('su-undo-go'), text: (document.querySelector('#setup-dock .su-undo') || {}).textContent || '' }));
    step('Undo of a vendor-command change previews first and says honestly what it cannot put back', !up.go ? /cannot be put back here/.test(up.text) : /Undo puts back/.test(up.text), up.text.slice(0, 200));
    await pressAt('#su-undo-keep');
  }
  // A second connection through The Curator's OWN file writer (the Claude app,
  // json-merge into the fake HOME) — the one Undo restores exactly.
  await pressAt('#su-another');
  await until('the picker again', () => document.querySelectorAll('[data-su-act="harness"]').length > 0, null, 10000);
  if (!(await page.evaluate(() => !!document.getElementById('su-h-claude-desktop')))) await pressAt('#su-h-others');
  await pressAt('#su-h-claude-desktop');
  await pressAt('#su-role-knowledge');
  await pressAt('#su-continue');
  const label2 = await until('the Claude app preview', () => { const b = document.getElementById('su-connect'); return b ? b.textContent.trim() : null; }, null, 15000).catch(() => null);
  step('the Claude app preview reads "Connect Claude app"', /^Connect Claude app/.test(label2 || ''), label2);
  const cfg = path.join(W.ws.home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  const before = existsSync(cfg) ? readFileSync(cfg, 'utf8') : null;
  await pressAt('#su-connect');
  await until('the outcome', () => !!document.querySelector('#setup-dock .su-outcome'), null, 20000).catch(() => null);
  const mid = existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
  step('the fake HOME\'s Claude app settings now name my-curator', /"my-curator"/.test(mid), mid.slice(0, 200));
  if (await tryPress('Undo is pressable after the file write', '#su-undo')) {
    await until('the undo preview', () => !!document.getElementById('su-undo-go'), null, 10000).catch(() => null);
    const up = await page.evaluate(() => (document.querySelector('#setup-dock .su-undo') || {}).textContent || '');
    step('Undo previews first ("Undo puts back …")', /Undo puts back/.test(up), up.slice(0, 200));
    await pressAt('#su-undo-go');
    await until('the undo outcome', () => /Undone/.test(document.getElementById('setup-dock').textContent), null, 15000).catch(() => null);
    const after = existsSync(cfg) ? readFileSync(cfg, 'utf8') : null;
    step('Undo put the Claude app\'s settings back exactly as they were', after === before, JSON.stringify([before && before.slice(0, 80), after && after.slice(0, 80)]));
    step('…and says so in the panel ("Undone.")', await page.evaluate(() => /Undone\./.test(document.getElementById('setup-dock').textContent)));
  }
  // ── Pro: the rail tile and Settings' switch, one state ────────────────
  await pressAt('#rail-pro-switch');
  await delay(400);
  const proOn = await page.evaluate(() => ({ html: document.documentElement.getAttribute('data-pro'), tile: document.getElementById('rail-pro-switch').getAttribute('aria-checked'), dock: document.getElementById('setup-dock').classList.contains('is-pro') }));
  step('the Pro tile (role="switch") turns Pro on: <html data-pro="on">, aria-checked="true", the open panel takes its Pro layout', proOn.html === 'on' && proOn.tile === 'true' && proOn.dock, JSON.stringify(proOn));
  const tileStyle = await page.evaluate(() => { const t = document.getElementById('rail-pro-switch'); const cs = getComputedStyle(t); const act = document.querySelector('#rail .rail-btn.active'); return { bg: cs.backgroundColor, border: cs.borderTopColor, activeBg: act ? getComputedStyle(act).backgroundColor : null, w: t.getBoundingClientRect().width }; });
  step('C2-1: the ON tile never wears the active view\'s tint (frame and plate stay neutral)', tileStyle.bg !== tileStyle.activeBg && tileStyle.w <= 60.5, JSON.stringify(tileStyle));
  await shot('s6-pro-dark');
  await pressAt('#su-dismiss');
  await pressAt('#rail .rail-btn[data-view="settings"]');
  await until('Settings', () => !!document.getElementById('settings-pro-switch'), null, 15000).catch(() => null);
  step('Settings › General\'s switch is in step (aria-checked="true")', await page.evaluate(() => (document.getElementById('settings-pro-switch') || {}).getAttribute && document.getElementById('settings-pro-switch').getAttribute('aria-checked') === 'true'));
  await pressAt('#rail-pro-switch');
  await delay(400);
  step('a second press turns it off — both switches follow', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off' && document.getElementById('rail-pro-switch').getAttribute('aria-checked') === 'false' && (!document.getElementById('settings-pro-switch') || document.getElementById('settings-pro-switch').getAttribute('aria-checked') === 'false')));
  // ── The theme pair: one press each ───────────────────────────────────
  await pressAt('#rail [data-theme-set="light"]');
  await delay(300);
  step('the sun half turns the light theme on in one press (aria-checked moves)', await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'light' && document.querySelector('#rail [data-theme-set="light"]').getAttribute('aria-checked') === 'true' && document.querySelector('#rail [data-theme-set="dark"]').getAttribute('aria-checked') === 'false'));
  await pressAt('#rail-setup');
  await delay(400);
  await shot('rail-light-simple');
  await pressAt('#rail-pro-switch');
  await delay(400);
  await shot('rail-light-pro');
  await pressAt('#rail-pro-switch');
  await pressAt('#su-dismiss');
  await pressAt('#rail [data-theme-set="dark"]');
  await delay(300);
  step('the moon half turns dark back on', await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark' && document.activeElement && document.activeElement.getAttribute('data-theme-set') === 'dark'));
  const errs = srvB.log().split('\n').filter((l) => /Unhandled|TypeError|ReferenceError/.test(l));
  step('the server logged no TypeError/ReferenceError', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (err) {
  step('the run finished', false, err && err.stack);
} finally {
  try { if (conn) await conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  if (srvA) srvA.child.kill();
  if (srvB) srvB.child.kill();
  if (!KEEP) { for (const b of [baseA, baseB, fakeBin]) rmSync(b, { recursive: true, force: true }); }
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
