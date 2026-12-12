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
 *   v4.15.1 (UX1, the cold-gate round): the API key's "Where to get one ›"
 *   opens three providers' key pages; the Connect head follows its rows
 *   ("Claude app · 1 step left", "Not connected" after Undo — never a green
 *   "Connected"); the counts name the harness; the PRO tile describes itself
 *   as a free view and Home says "More detail in Pro view (free)"; the Claude
 *   app's "Download the skills" saves the zips; every harness row has a radio
 *   and "Other agent harnesses ›" is a press; "Close Setup" for × and footer;
 *   Continue is never under the footer at 1000 px Pro; the backup chip never
 *   overlaps Home's sentence; Settings' theme segment follows the rail.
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
  // UX1-1: whose key, who bills, where to get one — a real press opens the list.
  const k0 = await page.evaluate(() => {
    const d = document.getElementById('setup-dock'); const t = d.textContent.replace(/\s+/g, ' ');
    const b = document.getElementById('su-key-where'); const l = document.getElementById('su-key-list');
    return { whose: /your own key from an AI provider/.test(t) && /bills you for what you use/.test(t), exp: b && b.getAttribute('aria-expanded'), hidden: !!l && l.hidden,
      gloss: /A domain is one subject area with its own wiki/.test(t), todo: /To do/.test(t), needs: /Needs you/.test(t) };
  });
  step('UX1-1: Get started says whose key it is and that the provider bills per use', k0.whose, JSON.stringify(k0));
  step('UX1-6: Get started glosses "domain"', k0.gloss);
  step('UX1-7: Setup says "To do", never "Needs you"', k0.todo && !k0.needs, JSON.stringify(k0));
  if (await tryPress('"Where to get one ›" is pressable', '#su-key-where')) {
    await delay(250);
    const k1 = await page.evaluate(() => ({ exp: document.getElementById('su-key-where').getAttribute('aria-expanded'), shown: !document.getElementById('su-key-list').hidden && document.getElementById('su-key-list').getBoundingClientRect().height > 20,
      links: [...document.querySelectorAll('#su-key-list a[target="_blank"]')].map((a) => a.getAttribute('href')), focus: document.activeElement && document.activeElement.id }));
    step('UX1-1: the press opens the list (aria-expanded="true"): Gemini, Anthropic, OpenRouter key pages, focus kept', k0.exp === 'false' && k0.hidden && k1.exp === 'true' && k1.shown && k1.links.length === 3 && k1.links.every((h) => /^https:\/\//.test(h)) && k1.focus === 'su-key-where', JSON.stringify(k1));
    await shot('ux1-first-run');
  }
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
  // UX1-8: the × and the footer say the same thing ("Close Setup"), and the footer says where it comes back from.
  step('UX1-8: × and footer are both "Close Setup"; the footer names where it comes back', await page.evaluate(() => document.querySelector('#setup-dock [data-su-close]').getAttribute('aria-label') === 'Close Setup'
    && document.getElementById('su-dismiss').textContent.trim() === 'Close Setup' && /Reopen it any time from Setup on the left\./.test(document.querySelector('#setup-dock .su-foot').textContent) && !/Dismiss/.test(document.getElementById('setup-dock').textContent)));
  // Close Setup (the footer's), with a real press.
  if (await tryPress('Close Setup is pressable', '#su-dismiss')) {
    await until('the panel to close', () => document.getElementById('setup-dock').hidden, null, 5000).catch(() => null);
    step('Close Setup closes it and hands focus to the rail\'s Setup entry', !(await dockOpen()) && (await active()) === 'rail-setup' && !(await page.evaluate(() => document.body.classList.contains('setup-docked'))), await active());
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
  // UX1-3: Pro is a free view — the tile says so (tooltip + accessible description), and so does Home.
  const proWords = await page.evaluate(() => { const t = document.getElementById('rail-pro-switch'); const q = document.querySelector('.hm-page .kit-band-pro'); return { title: t.getAttribute('title'), desc: t.getAttribute('aria-description'), home: q ? q.textContent.replace(/\s+/g, ' ').trim() : null }; });
  step('UX1-3: the PRO tile\'s tooltip and accessible description: "Pro view: more detail and controls. Free."', proWords.title === 'Pro view: more detail and controls. Free.' && proWords.desc === proWords.title, JSON.stringify(proWords));
  step('UX1-3: Home says "More detail in Pro view (free) · Turn on", never "More in Pro · Turn on Pro"', proWords.home === 'More detail in Pro view (free) Turn on', JSON.stringify(proWords.home));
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
      // The cold gate (dark Pro): the backup chip never lies over Home's sentence.
      const ov2 = await page.evaluate(() => {
        const a = document.querySelector('.hm-page .kit-op-status-text'); const b = document.querySelector('.hm-page .hm-backup-chip');
        if (!a || !b) return { skip: true };
        const r1 = a.getBoundingClientRect(); const r2 = b.getBoundingClientRect();
        return { hit: r1.left < r2.right - 0.5 && r2.left < r1.right - 0.5 && r1.top < r2.bottom - 0.5 && r2.top < r1.bottom - 0.5, r1: [r1.left, r1.top, r1.right, r1.bottom].map(Math.round), r2: [r2.left, r2.top, r2.right, r2.bottom].map(Math.round) };
      });
      step(tag + 'the backup chip never overlaps "N things need you."', ov2.skip || !ov2.hit, JSON.stringify(ov2));
      if (vw === 1000 && wantPro) {
        // The cold gate: at 1000 px in Pro, Continue was cut in half by the footer. Open the flow at step 1, scroll to the top.
        if (!(await page.evaluate(() => document.querySelector('[data-su-sec="connect"]').classList.contains('is-open')))) await pressAt('[data-su-sec="connect"] .su-sec-h');
        await delay(300);
        if (await page.evaluate(() => !!document.getElementById('su-another') && !document.getElementById('su-continue'))) await pressAt('#su-another');
        await until('Continue', () => !!document.getElementById('su-continue'), null, 8000).catch(() => null);
        const cont = await page.evaluate(() => {
          const sc = document.querySelector('#setup-dock .su-scroll'); sc.scrollTop = 0;
          const b = document.getElementById('su-continue'); const f = document.querySelector('#setup-dock .su-foot');
          const r = b.getBoundingClientRect(); const fr = f.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { bottom: Math.round(r.bottom), footTop: Math.round(fr.top), whole: r.bottom <= fr.top + 0.5 && r.top >= 0, pressable: !!hit && (hit === b || b.contains(hit)) };
        });
        step('1000×800 Pro: Continue sits whole above the footer and takes a press, with the panel scrolled to its top', cont.whole && cont.pressable, JSON.stringify(cont));
        await shot('ux1-1000-pro-continue');
      }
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
  // ── v4.16.1 (owner's check of v4.16.0): Setup's Agents' brain section is
  // about the project the person is LOOKING AT; its folder follows the
  // v4.14.2 rule; Simple shows no code word; the ring stands still.
  {
    await page.setViewport(1440, 900, 1);
    if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) { await pressAt('#rail-pro-switch'); await delay(500); }
    if (!(await page.evaluate(() => !!document.querySelector('#rail .rail-btn[data-view="memory"].active')))) {
      await pressAt('#rail .rail-btn[data-view="memory"]');
      await until('Agents’ brain', () => !!document.querySelector('#rail .rail-btn[data-view="memory"].active'), null, 10000).catch(() => null);
    }
    const rowSel = (p) => '#sidebar .mem-row[data-mem-domain="early-computing"][data-mem-project="' + p + '"]';
    const pick = async (p) => {
      await until('the sidebar row ' + p, (x) => !!document.querySelector(x), rowSel(p), 15000);
      await pressAt(rowSel(p));
      await until('the project page ' + p, (n) => new RegExp('\\b' + n + '\\b').test((document.querySelector('.kit-op-title') || {}).textContent || ''), p, 15000);
    };
    // The section, opened with real presses wherever it sits (folded under the ready line, or in the list).
    const agentsSection = async () => {
      await until('the Agents’ brain section', () => !!document.getElementById('su-sec-agents-brain-h') || !!document.getElementById('su-ready-line'), null, 15000);
      if (!(await page.evaluate(() => !!document.getElementById('su-sec-agents-brain-h')))) { await pressAt('#su-ready-line'); await delay(300); }
      if (await page.evaluate(() => document.getElementById('su-sec-agents-brain-h').getAttribute('aria-expanded') !== 'true')) { await pressAt('#su-sec-agents-brain-h'); await delay(300); }
      return page.evaluate(() => { const sec = document.querySelector('[data-su-sec="agents-brain"]'); return sec ? sec.textContent.replace(/\s+/g, ' ').trim() : ''; });
    };
    const serverWords = (p) => page.evaluate(async (x) => {
      const ov = await (await fetch('/api/setup/connect/overview?project=' + encodeURIComponent('early-computing/' + x))).json();
      const sec = ov.sections.find((q) => q.id === 'agents-brain');
      return { items: Object.fromEntries(sec.items.map((i) => [i.id, i.words.simple])), states: Object.fromEntries(sec.items.map((i) => [i.id, i.state])) };
    }, p);

    // 1 · open the panel from Agents' brain › lecture-series
    await pick('lecture-series');
    if (await dockOpen()) { await pressAt('#rail-setup'); await delay(300); }
    await pressAt('#rail-setup');
    await until('the panel to open', () => !document.getElementById('setup-dock').hidden, null, 5000);
    const t1 = await until('the section to name lecture-series', () => { const sec = document.querySelector('[data-su-sec="agents-brain"]'); return sec || document.getElementById('su-ready-line') ? true : null; }, null, 15000).then(agentsSection);
    const w1 = await serverWords('lecture-series');
    step('v4.16.1 ★ opened from Agents’ brain › lecture-series, Setup names THAT project ("Project lecture-series")', /Project lecture-series/.test(t1) && !/Project exhibit-site/.test(t1), t1);
    step('v4.16.1 ★ …its brief and foundations rows are that project’s (the server’s words for it)', t1.includes(w1.items.brief) && t1.includes(w1.items.foundations), JSON.stringify({ t1, w1 }));
    step('v4.16.1 ★ lecture-series is not in use here: its folder is "Set up later", never To do', w1.states.folder === 'off' && /Set up later/.test(t1) && !/Choose the project’s folder/.test(t1), JSON.stringify(w1));
    step('v4.16.1: Simple says in one line what the folder is for', /where The Curator writes its section of CLAUDE\.md or AGENTS\.md/.test(t1), t1);

    // 2 · with the panel open, a real press on another project re-reads it for that project
    await pick('exhibit-site');
    const t2 = await until('the section to follow to exhibit-site', () => {
      const sec = document.querySelector('[data-su-sec="agents-brain"]');
      return sec && /Project exhibit-site/.test(sec.textContent) ? sec.textContent.replace(/\s+/g, ' ').trim() : null;
    }, null, 15000).catch(() => '');
    const w2 = await serverWords('exhibit-site');
    step('v4.16.1 ★ a press on Agents’ brain › exhibit-site with Setup open: the section follows ("Project exhibit-site")', /Project exhibit-site/.test(t2), t2);
    step('v4.16.1 ★ exhibit-site IS in use here (a call named it a minute ago): its folder is a To do', w2.states.folder === 'needs-you' ? /Choose the project’s folder/.test(t2) : w2.states.folder === 'ready', JSON.stringify(w2));
    {
      const hdr = await page.evaluate(async () => {
        const ov = await (await fetch('/api/setup/connect/overview?project=' + encodeURIComponent('early-computing/exhibit-site'))).json();
        const sec = ov.sections.find((q) => q.id === 'agents-brain');
        const h = document.getElementById('su-sec-agents-brain-h');
        return { state: sec.state, head: h ? h.textContent.replace(/\s+/g, ' ').trim() : '' };
      });
      step('v4.16.1 ★ a project in use with its folder To do: the section header is not Done', w2.states.folder !== 'needs-you' || (hdr.state === 'needs-you' && !/Done/.test(hdr.head)), JSON.stringify(hdr));
    }
    await shot('v4161-setup-agents-brain-project');

    // 2b · v4.16.2 ★ "Set the folder…" from Setup, with Agents' brain ALREADY on screen, opens
    // the folder drawer (a real pointer press; the press used to land on the page and show nothing).
    {
      const sel = '#su-act-agents-brain-folder';
      const there = await page.evaluate((x) => !!document.querySelector(x), sel);
      step('v4.16.2: the Agents’ brain section offers "Set the folder…" for the project in use (control)', there, await serverWords('exhibit-site').then((w) => JSON.stringify(w.states)));
      if (there) {
        const viewBefore = await page.evaluate(() => (document.querySelector('#rail .rail-btn.active') || {}).dataset && document.querySelector('#rail .rail-btn.active').dataset.view);
        await pressAt(sel);
        const drawer = await until('the folder drawer', () => !!document.querySelector('#reader-root #fd-path'), null, 8000).catch(() => false);
        step('v4.16.2 ★ pressing "Set the folder…" in Setup while on Agents’ brain opens the folder drawer (the field #fd-path is on screen)', viewBefore === 'memory' && !!drawer, JSON.stringify({ viewBefore, drawer }));
        const name = await page.evaluate(() => { const r = document.getElementById('reader-root'); return r ? r.textContent.replace(/\s+/g, ' ').slice(0, 160) : ''; });
        step('v4.16.2: …and it is for the project Setup named (exhibit-site)', /exhibit-site/.test(name), name);
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await delay(500);
        if (await page.evaluate(() => !!document.querySelector('#reader-root #fd-path'))) { await pressAt('#reader-root [data-drawer-close]').catch(() => {}); await delay(300); }
        // The same press again opens it again (the request is spent, never stuck).
        await pressAt(sel);
        step('v4.16.2: pressing it a second time opens the drawer again', !!(await until('the folder drawer again', () => !!document.querySelector('#reader-root #fd-path'), null, 8000).catch(() => false)));
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await delay(500);
      }
    }

    // 3 · no code word anywhere in Setup's Simple text (every section open in turn)
    const codes = await page.evaluate(() => {
      const out = [];
      const d = document.getElementById('setup-dock');
      const t = d.innerText || d.textContent;
      const m = t.match(/\b[a-z]+_[a-z_]+\b/g);
      if (m) out.push(...m);
      return { mode: document.documentElement.getAttribute('data-pro'), out };
    });
    step('v4.16.1 ★ Simple: no code word (like repo_not_set) anywhere in the open panel', codes.mode === 'off' && codes.out.length === 0, JSON.stringify(codes));

    // 4 · the ring stands still: no running animation on the head ring or the rail's ring
    await delay(1500);
    const anim = await page.evaluate(() => {
      const rings = [...document.querySelectorAll('#setup-dock .su-ring, #rail-setup .rail-setup-ring')];
      const inRing = (el) => rings.some((r) => r === el || r.contains(el));
      const running = document.getAnimations().filter((a) => a.effect && a.effect.target && inRing(a.effect.target) && a.playState === 'running');
      const named = rings.flatMap((r) => [r, ...r.querySelectorAll('*')]).filter((e) => getComputedStyle(e).animationName !== 'none').map((e) => e.getAttribute('class'));
      return { rings: rings.length, running: running.length, named, orbit: !!document.querySelector('#setup-dock .su-ring .pring-orbit') };
    });
    step('v4.16.1 ★ the Setup rings (panel head + rail) have NO running animation at rest', anim.rings === 2 && anim.running === 0 && anim.named.length === 0 && !anim.orbit, JSON.stringify(anim));
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    const rm = await page.evaluate(() => { const s = document.querySelector('#rail-setup .mini-ring-seg'); return s ? getComputedStyle(s).transitionDuration : null; });
    step('v4.16.1: under reduced motion the ring has no transition either', rm === '0s', rm);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await pressAt('#rail-setup');
    await delay(300);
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
  // UX1-5 / UX1-8: every harness row wears a radio; "Other agent harnesses ›" reads as a press; "On this computer" says found is not connected.
  const pk = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#setup-dock [data-su-act="harness"]')];
    const o = document.getElementById('su-h-others');
    const t = document.getElementById('setup-dock').textContent.replace(/\s+/g, ' ');
    return { rows: rows.length, radios: rows.every((r) => !!r.querySelector('.su-radio')), others: o ? o.textContent.replace(/\s+/g, ' ').trim() : null, cursor: o ? getComputedStyle(o).cursor : null,
      head: /On this computer/i.test(t) && (/not connected yet: Setup connects it next/.test(t) || !document.querySelector('#setup-dock .su-opt[data-su-act="harness"] span:not(.su-radio)') || [...document.querySelectorAll('#setup-dock [data-su-act="harness"] > span:not(.su-radio)')].every((x) => /^connected · (in use|open) now$/.test(x.textContent))), gloss: /An agent harness is the app an AI agent runs in/.test(t), connected: [...document.querySelectorAll('#setup-dock .su-opt span')].some((x) => /connected/i.test(x.textContent) && !/^connected · (in use|open) now$/.test(x.textContent.trim())) };
  });
  step('UX1-8: every harness row has the purposes\' radio', pk.rows > 0 && pk.radios, JSON.stringify(pk));
  step('UX1-5: "Other agent harnesses" is a press (pointer cursor), never "Others…"; found is "connected" only as "connected · in use now" / "open now"', (!pk.others || (/^Other agent harnesses/.test(pk.others) && pk.cursor === 'pointer')) && !pk.connected, JSON.stringify(pk));
  step('UX1-5/6: the list says what found means, and "agent harness" is glossed', pk.head && pk.gloss, JSON.stringify(pk));
  // UX1-5: every harness Home shows on THIS computer is in Setup's "On this computer" list (one source).
  const par = await page.evaluate(() => {
    const home = [...document.querySelectorAll('.hm-pc-node.is-here .hm-pc-chip[data-presence]')].map((c) => c.getAttribute('data-presence')).filter((id) => id && !/chat/.test(id));
    const found = [];
    let inFound = false;
    for (const el of document.querySelectorAll('#setup-dock .su-pick > *')) {
      if (el.classList.contains('su-ph')) inFound = /On this computer/i.test(el.textContent);
      else if (inFound && el.getAttribute('data-su-act') === 'harness') found.push(el.getAttribute('data-su-value'));
    }
    return { home, found, missing: home.filter((id) => !found.includes(id)) };
  });
  step('UX1-5: every harness Home lists on this computer is in Setup\'s "On this computer" (' + par.home.join(', ') + ')', par.home.length > 0 && par.missing.length === 0, JSON.stringify(par));
  await shot('ux1-connect-step1');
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
  step('step 3: the outcome is said, naming the harness ("Codex: changed … on this computer")', /Codex: changed \d+ things? on this computer/.test(s3.outcome), s3.outcome || await page.evaluate(() => document.getElementById('setup-dock').textContent.replace(/\s+/g, ' ').slice(0, 900)));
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
  // UX1-2: the head follows the rows — the Claude app has not started My Curator yet, so never a green "Connected".
  await until('the Claude app checklist', () => [...document.querySelectorAll('#setup-dock .kit-drawer-grp .kit-drawer-row')].some((r) => /Skills/.test(r.textContent)), null, 15000).catch(() => null);
  const hd = await page.evaluate(() => { const h = document.querySelector('[data-su-sec="connect"] .su-sec-h'); return { text: h.textContent.replace(/\s+/g, ' ').trim(), ready: !!h.querySelector('.kit-mk-ready') }; });
  step('UX1-2: the Connect head says "Claude app · N step(s) left", never a green "Connected", while a row is not done', /Claude app ·\s*\d+ steps? left/.test(hd.text) && !hd.ready && !/Connected/.test(hd.text), JSON.stringify(hd));
  step('UX1-2: the outcome names the Claude app', await page.evaluate(() => /Claude app: changed 1 thing on this computer\./.test((document.querySelector('#setup-dock .su-outcome') || {}).textContent || '')), await page.evaluate(() => (document.querySelector('#setup-dock .su-outcome') || {}).textContent));
  // UX1-4: the skills row says where the zips go, with no code word, and its press saves them.
  const skRow = await page.evaluate(() => { const r = [...document.querySelectorAll('#setup-dock .kit-drawer-grp[aria-label="Claude app on this computer"] .kit-drawer-row')].find((x) => /Skills/.test(x.textContent)); return r ? { text: r.textContent.replace(/\s+/g, ' '), btn: !!r.querySelector('[data-su-act="download-skills"]') } : null; });
  step('UX1-4: ONE Download press on screen (the checklist row; the outcome\'s "Not done" line names the part, its sentence once)', await page.evaluate(() => document.querySelectorAll('#setup-dock [data-su-act="download-skills"]').length === 1));
  step('UX1-4: the Claude app\'s skills row says where they go (Customize › Skills › Upload a skill), no "(upload_only)", with "Download the skill"', !!skRow && skRow.btn && /Customize › Skills › Upload a skill/.test(skRow.text) && /Download the skill/.test(skRow.text) && !/upload_only/.test(skRow.text), JSON.stringify(skRow));
  const dlDir = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-setup-dl-'));
  await page.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir }).catch(() => page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir }).catch(() => null));
  await shot('ux1-claude-app-skills');
  if (await tryPress('"Download the skill" is pressable', '#setup-dock [data-su-act="download-skills"]')) {
    let got = [];
    for (let i = 0; i < 50 && !got.includes('my-curator.zip'); i++) { await delay(200); try { got = (await import('node:fs')).readdirSync(dlDir); } catch { got = []; } }
    const zip = path.join(dlDir, 'my-curator.zip');
    const head = existsSync(zip) ? readFileSync(zip).subarray(0, 2).toString('latin1') : '';
    step('UX1-4: the press saved my-curator.zip (a real ZIP, "PK") and the panel says where it goes', head === 'PK' && await page.evaluate(() => /Downloading my-curator\.zip\. Then upload it in the Claude app: Customize › Skills › Upload a skill\./.test(document.getElementById('setup-dock').textContent)), JSON.stringify(got));
  }
  rmSync(dlDir, { recursive: true, force: true });
  if (await tryPress('Undo is pressable after the file write', '#su-undo')) {
    await until('the undo preview', () => !!document.getElementById('su-undo-go'), null, 10000).catch(() => null);
    const up = await page.evaluate(() => (document.querySelector('#setup-dock .su-undo') || {}).textContent || '');
    step('Undo previews first ("Undo puts back …")', /Undo puts back/.test(up), up.slice(0, 200));
    await pressAt('#su-undo-go');
    await until('the undo outcome', () => /Undone/.test(document.getElementById('setup-dock').textContent), null, 15000).catch(() => null);
    const after = existsSync(cfg) ? readFileSync(cfg, 'utf8') : null;
    step('Undo put the Claude app\'s settings back exactly as they were', after === before, JSON.stringify([before && before.slice(0, 80), after && after.slice(0, 80)]));
    step('…and says so in the panel, naming the harness ("Claude app: undone. Put back 1 thing")', await page.evaluate(() => /Claude app: undone\. Put back 1 thing on this computer\./.test(document.getElementById('setup-dock').textContent)), await page.evaluate(() => (document.getElementById('setup-dock').textContent.match(/Claude app: [^.]*\.[^.]*\./) || ['none'])[0]));
    await delay(600);
    const uh = await page.evaluate(() => { const h = document.querySelector('[data-su-sec="connect"] .su-sec-h'); return { text: h.textContent.replace(/\s+/g, ' ').trim(), ready: !!h.querySelector('.kit-mk-ready') }; });
    step('UX1-2: after Undo the head says "Claude app · Not connected", never a green "Connected"', /Claude app ·\s*Not connected/.test(uh.text) && !uh.ready, JSON.stringify(uh));
    await shot('ux1-after-undo');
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
  // The cold gate: Settings › Appearance kept "Dark" highlighted on a light page after a rail press.
  const seg = await page.evaluate(() => [...document.querySelectorAll('[data-theme-choice]')].map((b) => b.getAttribute('data-theme-choice') + ':' + (b.classList.contains('active') ? 'on' : 'off') + ':' + b.getAttribute('aria-pressed')).join());
  step('Settings › Appearance follows the rail: "Light" is the highlighted segment', seg === 'dark:off:false,light:on:true', seg);
  // …and a press on Settings' own segment moves the rail too (and keeps focus on the segment).
  if (await tryPress('Settings\' "Dark" segment is pressable', '[data-theme-choice="dark"]')) {
    await delay(300);
    const back = await page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), rail: document.querySelector('#rail [data-theme-set="dark"]').getAttribute('aria-checked'), focus: document.activeElement && document.activeElement.getAttribute('data-theme-choice'), seg: document.querySelector('[data-theme-choice="dark"]').classList.contains('active') }));
    step('Settings\' Dark: the theme, the rail pair and the segment agree; focus stays on the segment', back.theme === 'dark' && back.rail === 'true' && back.seg && back.focus === 'dark', JSON.stringify(back));
    await pressAt('#rail [data-theme-set="light"]');
    await delay(300);
  }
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
