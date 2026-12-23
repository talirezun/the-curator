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
 *       panel head's; Home has no Setup chip; the rail entry toggles it from
 *       Home, a domain page and Agents' brain; Settings has no Show Setup
 *       (v4.17.0) and a project page's door opens it, focus back on close;
 *       Connect Codex runs the three steps (preview with the backup line →
 *       "Connect Codex" → the checklist), the fake vendor binary was run, a
 *       usage-log session line turns the MCP row green, Try it copies, Undo
 *       previews and puts the file back; the Pro tile and the theme pair are
 *       pressed (Pro on/off and both themes; Settings has neither since v4.17.0).
 *
 *   v4.15.1 (UX1, the cold-gate round): the API key's "Where to get one ›"
 *   opens three providers' key pages; the Connect head follows its rows
 *   ("Claude app · 1 step left", "Not connected" after Undo — never a green
 *   "Connected"); the counts name the harness; the PRO tile describes itself
 *   as a free view and Home says "More detail in Pro view (free)"; the Claude
 *   app's two Download buttons save one zip each; every harness row has a radio
 *   and "Other agent harnesses ›" is a press; "Close Setup" for × and footer;
 *   Continue is never under the footer at 1000 px Pro; the backup chip never
 *   overlaps Home's sentence.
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
import { makeFakeGithub } from './fixtures/fake-github.js';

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
// v4.17.1: an agent USED here whose entry is not found is "Connected · entry not found" everywhere
// (Setup agrees with the project page, e2e-world-v412 A3). This suite connects Codex, so in ITS copy
// of the world Codex and the Claude app are installed (their own settings files, no my-curator entry)
// and were never used here.
{
  const log = path.join(W.ws.userData, '.mcp-usage.jsonl');
  // …and the Claude app likewise (this suite connects it too, then Undo must leave it "Not connected").
  const kept = readFileSync(log, 'utf8').split('\n').filter((l) => l && !/"client":"(codex|claude-desktop)"|"sid":"5e552000000[13]"/.test(l));
  writeFileSync(log, kept.join('\n') + '\n');
  mkdirSync(path.join(W.ws.home, '.codex'), { recursive: true });
  writeFileSync(path.join(W.ws.home, '.codex', 'config.toml'), '# Codex settings (the e2e world)\nmodel = "gpt-5"\n');
  const claudeDir = path.join(W.ws.home, 'Library', 'Application Support', 'Claude');
  mkdirSync(claudeDir, { recursive: true });
  writeFileSync(path.join(claudeDir, 'claude_desktop_config.json'), JSON.stringify({ mcpServers: {} }, null, 2) + '\n');
}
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
if (a[0] === 'mcp' && a[1] === 'add' && a.includes('--help')) {
  // The capability probe (v4.17.0, package I): the help Codex's CLI prints.
  process.stdout.write('Usage: codex mcp add [OPTIONS] <NAME> [-- <COMMAND>...]\\n\\nOptions:\\n      --env <KEY=VALUE>  Environment variables\\n  -h, --help             Print help\\n');
  process.exit(0);
}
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
// v4.17.1 (A4): The Curator writes Codex's TOML itself; Codex's CLI only CHECKS
// it — \`codex mcp get my-curator --json\` answers what Codex reads (exit 1, nothing, when absent).
if (a[0] === 'mcp' && a[1] === 'get') {
  const lines = (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '').split('\\n');
  const head = '[mcp_servers.' + a[2] + ']'; const envHead = '[mcp_servers.' + a[2] + '.env]';
  let at = null; const tr = { type: 'stdio', command: null, args: [], env: {} };
  for (const l of lines) {
    const t = l.trim();
    if (t.startsWith('[')) { at = t === head ? 'top' : t === envHead ? 'env' : null; continue; }
    const eq = t.indexOf(' = '); if (!at || eq < 0) continue;
    const k = t.slice(0, eq); const v = t.slice(eq + 3);
    if (at === 'top' && k === 'command') tr.command = JSON.parse(v);
    else if (at === 'top' && k === 'args') tr.args = JSON.parse(v);
    else if (at === 'env') tr.env[k.replace(/^"|"$/g, '')] = JSON.parse(v);
  }
  if (tr.command === null) process.exit(1);
  process.stdout.write(JSON.stringify({ name: a[2], enabled: true, transport: tr }) + '\\n');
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
  // v4.17.1 (A31, picture 02): the head is "Setup · N left" (no ring); level 1 is the next card.
  step('first run: Setup opens by itself ("Setup · N left")', /^Setup · \d+ left$/.test(opened || ''), opened);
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
      level: (d.querySelector('.su-panel') || { getAttribute: () => null }).getAttribute('data-su-level'),
      card: (document.getElementById('su-card') || { getAttribute: () => null }).getAttribute('data-su-card'),
      counter: ((document.querySelector('#su-card .su-card-k-end') || {}).textContent || ''),
      cardText: ((document.querySelector('#su-card .su-card-s') || {}).textContent || ''),
      verb: ((document.getElementById('su-card-go') || {}).textContent || '').trim(),
    };
  });
  step('non-modal: a labelled region, no dialog role, no aria-modal, no scrim', a1.region && !a1.modal && !a1.scrim, JSON.stringify(a1));
  step('the automatic open never takes focus', !a1.focusInDock, JSON.stringify(a1));
  step('the shell reserves the dock\'s width (body.setup-docked)', a1.docked);
  step('the rail\'s figure is the panel head\'s ("N" beside "Setup · N left")', !!a1.railFigure && a1.head === 'Setup · ' + a1.railFigure + ' left', JSON.stringify([a1.railFigure, a1.head]));
  step('level 1: the next card is the API key, its one verb "Add an API key…"; then the first domain (v4.22.0: one item per thing)', a1.level === '1' && a1.card === 'start:api-key' && a1.railFigure === '2' && a1.verb === 'Add an API key…' && await page.evaluate(() => /^Then: name your first domain/.test(document.getElementById('su-li-left').textContent)), JSON.stringify(a1));
  step('its card says what it is about (never another card\'s sentence about agent instructions)', /^It lets The Curator read your sources/.test(a1.cardText), a1.cardText);
  step('the first day\'s sentence: "Two steps to begin."; the six blocks in their order', await page.evaluate(() => /Two steps to begin\./.test(document.querySelector('#setup-dock .su-head').textContent) && [...document.querySelectorAll('#setup-dock .su-ly > .su-ly-h > .su-ly-t b, #setup-dock .su-ly > .su-ly-h > b')].map((b) => b.textContent).join('|') === 'Start|GitHub and your computers|Agents|Team|Projects'));
  await shot('s1-first-run');
  // The block Start opens its page, with Back and the agents-only press (O15).
  if (await tryPress('the block Start is pressable', '#su-tn-layer-start')) {
    const l2 = await until('Start at level 2', () => { const d = document.getElementById('setup-dock'); const p = d.querySelector('.su-panel'); return p && p.getAttribute('data-su-level') === '2' && document.querySelector('[data-su-sec="get-started"].is-open') ? { back: !!document.getElementById('su-level-back'), crumb: (document.querySelector('.su-crumb-t') || {}).textContent, agentsOnly: !!document.getElementById('su-agents-only') } : null; }, null, 8000).catch(() => null);
    step('level 2: Back · Start, with "I only use agents" (O15)', !!l2 && l2.back && l2.crumb === 'Start' && l2.agentsOnly, JSON.stringify(l2));
  }
  // UX1-1: whose key, who bills, where to get one — a real press opens the list.
  const k0 = await page.evaluate(() => {
    const d = document.getElementById('setup-dock'); const t = d.textContent.replace(/\s+/g, ' ');
    const b = document.getElementById('su-key-where'); const l = document.getElementById('su-key-list');
    return { whose: /your own key from an AI provider/.test(t) && /bills you for what you use/.test(t), exp: b && b.getAttribute('aria-expanded'), hidden: !!l && l.hidden,
      gloss: /First domain ?A subject, like “Garden” or “Work”/.test(t), todo: /To do/.test(t), needs: d.querySelectorAll('.su-part[data-never-pro] svg').length === 2 };
  });
  step('UX1-1: Get started says whose key it is and that the provider bills per use', k0.whose, JSON.stringify(k0));
  step('UX1-6: Get started glosses "domain"', k0.gloss);
  step('what is needed wears its mark; Setup never says "To do"', !k0.todo && k0.needs, JSON.stringify(k0));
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
  step('ONE Close (the ×, "Close Setup"), no footer (picture 08)', await page.evaluate(() => document.querySelectorAll('#setup-dock [data-su-close]').length === 1 && document.querySelector('#setup-dock [data-su-close]').getAttribute('aria-label') === 'Close Setup'
    && !document.getElementById('su-dismiss') && !document.querySelector('#setup-dock .su-foot') && !/Dismiss/.test(document.getElementById('setup-dock').textContent)));
  // Close Setup (the footer's), with a real press.
  if (await tryPress('Close Setup (the ×) is pressable', '#setup-dock [data-su-close]')) {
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
  // v4.19.0: a Team project is started against a fake GitHub on this computer (loopback only).
  const gh = makeFakeGithub(); const anaGh = gh.account(100, 'ana-demo'); const ghToken = gh.token(anaGh); const strangerToken = gh.token(gh.account(300, 'cara-demo'));
  gh.repo('acme-demo/search-team', { people: { 100: 'admin' }, empty: true }); gh.repo('acme-demo/open-place', { people: { 100: 'admin' }, isPrivate: false, empty: false });
  srvB = await startServer({ ...envB, CURATOR_TEST_GITHUB_API: await gh.listen(), CURATOR_E2E_FAKE_CODEX: path.join(fakeBin, 'codex') }, ['--import', path.join(REPO, 'scripts', 'fixtures', 'setup-e2e-preload.mjs')]);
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
  await until('the rail\'s reading', () => / — /.test(document.getElementById('rail-setup').getAttribute('aria-label') || ''), null, 10000).catch(() => '');
  const fig = await page.evaluate(() => ((document.querySelector('#rail-setup .rail-setup-sub') || {}).textContent || '') || '0');
  // v4.17.1 (A31 rule 1): ONE count — the rail's figure is the head's "N left" (a real press opens it).
  await pressAt('#rail-setup');
  const headN = await until('the head', () => { const t = document.getElementById('su-title'); const m = t && /^Setup · (\d+|nothing) left$/.exec(t.textContent); return m ? (m[1] === 'nothing' ? '0' : m[1]) : null; }, null, 10000).catch(() => null);
  step('the rail figure is the head\'s "Setup · N left"', !!fig && fig === headN, JSON.stringify([fig, headN]));
  const railName = await page.evaluate(() => document.getElementById('rail-setup').getAttribute('aria-label'));
  step('S1: the rail entry\'s name says the computer and the same count ("Setup on ‹computer› — N left")', railName === 'Setup on ' + ov.computer.name + ' — ' + (headN === '0' ? 'nothing' : headN) + ' left', railName);
  await pressAt('#setup-dock [data-su-close]'); await delay(300);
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
      step(tag + 'the panel is open at its ONE width, 420 px (Pro on or off)', lp.dockOpen && Math.abs(lp.dockW - 420) < 1.5, JSON.stringify(lp));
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
        // The cold gate: at 1000 px in Pro, the press that writes was cut in half by the footer.
        // v4.17.1: open Codex's card from its line (level 2), its verb "Connect…", scroll to the top.
        await pressAt('#su-tn-harness-codex');
        await until('Codex\'s card', () => !!document.getElementById('su-card-2-go'), null, 8000).catch(() => null);
        await pressAt('#su-card-2-go');
        await until('Connect', () => !!document.getElementById('su-card-do'), null, 8000).catch(() => null);
        const cont = await page.evaluate(() => {
          const sc = document.querySelector('#setup-dock .su-scroll'); sc.scrollTop = 0;
          const b = document.getElementById('su-card-do'); const f = document.getElementById('setup-dock');
          const r = b.getBoundingClientRect(); const fr = { top: f.getBoundingClientRect().bottom };
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { bottom: Math.round(r.bottom), footTop: Math.round(fr.top), whole: r.bottom <= fr.top + 0.5 && r.top >= 0, pressable: !!hit && (hit === b || b.contains(hit)) };
        });
        step('1000×800 Pro: the card\'s "Connect" sits whole in the panel and takes a press, with the panel scrolled to its top', cont.whole && cont.pressable, JSON.stringify(cont));
        await pressAt('#su-level-back'); await delay(300);
        await shot('ux1-1000-pro-continue');
      }
      await pressAt('#setup-dock [data-su-close]'); await delay(300);
    }
  }
  // Wide again: the strip IS reserved where the page keeps its minimum (Simple 1440), and Pro leaves Simple.
  await page.setViewport(1440, 900, 1);
  if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) { await pressAt('#rail-pro-switch'); await delay(400); }
  await pressAt('#rail-setup'); await delay(500);
  const wideP = await layoutProbe();
  step('1440×900 Simple: the strip is reserved (420 px) and the page keeps >= ' + MAIN_MIN + ' px', wideP.padR === 420 && wideP.usable >= MAIN_MIN, JSON.stringify(wideP));
  await pressAt('#setup-dock [data-su-close]'); await delay(300);
  // v4.17.0 (storyboard s05b): NO Home Setup chip — the rail entry is the one door.
  step('no Home Setup chip (the rail entry is the one door)', await page.evaluate(() => !document.getElementById('hm-setup-chip')));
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
  // ── v4.17.0 (A1) → v4.17.1 (A31, pictures 02 and 04b): every project is
  // a line at level 1 that OPENS its own card at level 2 (Back, never a third
  // level); a project with no folder here offers "Set the folder…" on its
  // card, and the folder step opens IN the card; the door
  // (`curator:open-setup`) lands on the exact item's card ("one landing").
  {
    await page.setViewport(1440, 900, 1);
    if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) { await pressAt('#rail-pro-switch'); await delay(500); }
    if (!(await dockOpen())) { await pressAt('#rail-setup'); await delay(400); }
    const rowSel = '#su-tn-project-early-computing-exhibit-site';
    if (await page.evaluate(() => !!document.querySelector('#su-tn-away[aria-expanded="false"]'))) { await pressAt('#su-tn-away'); await delay(300); }
    const rows = await until('the Projects lines', () => { const r = [...document.querySelectorAll('#setup-dock .su-tn[id^="su-tn-project"]')].map((b) => b.getAttribute('data-su-value')); return r.length ? r : null; }, null, 15000).catch(() => []);
    const listed = await page.evaluate(async () => { const o = await (await fetch('/api/setup/connect/overview')).json(); const s = o.sections.find((x) => x.id === 'agents-brain'); return s.items.concat(s.fold ? s.fold.items : []).map((i) => i.id).filter((id) => /^project:/.test(id)); });
    step('A1 ★ level 1 lists every project the server lists, each a row that opens; those without a folder here behind one line', listed.length > 0 && listed.every((id) => rows.includes(id)), JSON.stringify({ rows, listed }));
    await shot('v4171-02-level1');
    if (await tryPress('A1: a project line is pressable', rowSel)) {
      const lv2 = await until('the project\'s page at level 2', () => { const d = document.getElementById('setup-dock'); const go = document.getElementById('su-row-folder'); return d.querySelector('.su-panel').getAttribute('data-su-level') === '2' && go ? { crumb: (d.querySelector('.su-crumb-t') || {}).textContent, part: go.closest('.su-part').textContent, go: go.firstChild.textContent.trim(), back: !!document.getElementById('su-level-back'), primaries: d.querySelectorAll('.btn-primary').length } : null; }, null, 15000).catch(() => null);
      step('A31 ★ the project opens its own page at level 2: Back · exhibit-site, its folder "Not set", "Set the folder…"; a folder is no need, so no card', !!lv2 && lv2.back && lv2.crumb === 'exhibit-site' && /Not set/.test(lv2.part) && /^Set the folder…/.test(lv2.go) && lv2.primaries === 0, JSON.stringify(lv2));
      await shot('v4171-04b-item');
      if (lv2 && lv2.go) {
        await pressAt('#su-row-folder');
        const fl = await until('the folder flow', () => !!document.querySelector('#setup-dock .su-flow[data-su-flow="folder"]') && !document.querySelector('#setup-dock [aria-busy="true"]'), null, 10000).catch(() => false);
        step('A12 ★ "Set the folder…" opens the folder step IN the card (Choose… / paste), no drawer on the page', fl && !(await page.evaluate(() => !!document.querySelector('#reader-root #fd-path'))) && await page.evaluate(() => /Choose (another|the) folder…/.test(document.getElementById('setup-dock').textContent) && /Paste a path instead/.test(document.getElementById('setup-dock').textContent)));
        await shot('v4170-s02-folder');
        const dir = path.join(W.ws.home, 'code', 'exhibit-site'); mkdirSync(dir, { recursive: true });
        await pressAt('#setup-dock details[data-fold-key="su-folder-paste"] > summary');
        await pressAt('#su-folder-path');
        await page.send('Input.insertText', { text: dir });
        await pressAt('#su-folder-typed');
        const out = await until('the outcome line', () => { const l = document.querySelector('#setup-dock [data-su-done]'); return l ? l.textContent.replace(/\s+/g, ' ').trim() : null; }, null, 15000).catch(() => '');
        step('s03 ★ the folder is set, said as an outcome line ("Folder set: …")', /^Folder set: .*exhibit-site\.$/.test((out || '').trim()), out);
        await shot('v4170-s03-folder-set');
      }
    }
    // THE DOOR: a page fires curator:open-setup with a target and the element to come back to.
    await pressAt('#setup-dock [data-su-close]'); await delay(300);
    await page.evaluate(() => { const b = document.getElementById('rail-setup'); b.focus(); document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'agents-brain', item: 'project:early-computing/lecture-series', from: 'rail-setup' } })); });
    const door = await until('the door to open Setup at the item', () => { const p = document.querySelector('#setup-dock .su-panel'); return p && p.getAttribute('data-su-level') === '2' && (p.querySelector('.su-crumb-t') || {}).textContent === 'lecture-series' && !!document.getElementById('su-row-folder') && !!document.getElementById('su-level-back'); }, null, 10000).catch(() => false);
    const dw = await page.evaluate(() => document.getElementById('setup-dock').getBoundingClientRect().width);
    step('§3.8 / A31 one landing ★ the door opens Setup at the exact item\'s card (level 2, Back), 420 px', door && Math.abs(dw - 420) < 1.5, JSON.stringify({ door, dw }));
    await shot('v4170-q3-door');
    await page.pressKey('Escape'); await delay(300);
    step('§3.8: closing returns focus to the door (`from`)', !(await dockOpen()) && (await active()) === 'rail-setup', await active());
    await pressAt('#rail-setup'); await delay(400);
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
      return { rings: rings.length, headRing: document.querySelectorAll('#setup-dock .su-ring, #setup-dock .pring').length, running: running.length, named, orbit: !!document.querySelector('#setup-dock .su-ring .pring-orbit') };
    });
    step('v4.16.1 ★ the Setup ring (rail; the head has none since v4.17.1) has NO running animation at rest', anim.rings === 1 && anim.headRing === 0 && anim.running === 0 && anim.named.length === 0 && !anim.orbit, JSON.stringify(anim));
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    const rm = await page.evaluate(() => { const s = document.querySelector('#rail-setup .mini-ring-seg'); return s ? getComputedStyle(s).transitionDuration : null; });
    step('v4.16.1: under reduced motion the ring has no transition either', rm === '0s', rm);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await pressAt('#rail-setup');
    await delay(300);
  }
  // v4.17.0 (T2): Settings › Show Setup is retired; the second way in is a
  // page's door. Agents' brain's "Setup for this project" (data-setup-door)
  // opens Setup at that project's item; closing gives focus back to the door.
  await pressAt('#rail .rail-btn[data-view="settings"]');
  await until('Settings', () => !!document.querySelector('#main [role="tab"]'), null, 15000).catch(() => null);
  step('v4.17.0: Settings has no Show Setup (the rail and the pages\' doors open Setup)', await page.evaluate(() => !document.getElementById('stg-guide-btn') && !/Show Setup/.test((document.getElementById('view-root') || document.body).textContent)));
  await pressAt('#rail .rail-btn[data-view="memory"]');
  await until('a project page door', () => !!document.querySelector('#main [data-setup-door]'), null, 15000).catch(() => null);
  const door = await page.evaluate(() => { const d = document.querySelector('#main [data-setup-door]'); if (!d) return null; if (!d.id) d.id = 'e2e-door-1'; return { id: d.id, label: d.textContent.trim(), target: JSON.parse(d.getAttribute('data-setup-door')) }; });
  if (step('Agents\' brain shows a Setup door on the project page', !!door, 'no [data-setup-door] in #main') && await tryPress('the door is pressable', '#' + door.id)) {
    await delay(500);
    const st = await page.evaluate(() => { const d = document.getElementById('setup-dock'); const s = d && d.querySelector('.su-sec.is-open'); const c = document.getElementById('su-card-2'); return { open: !!d && !d.hidden, section: s ? s.getAttribute('data-su-sec') : null, card: c ? c.getAttribute('data-su-card') : null, crumb: (d.querySelector('.su-crumb-t') || {}).textContent || '', back: !!document.getElementById('su-level-back'), inPanel: !!d && d.contains(document.activeElement) }; });
    // v4.17.1 (A31 "one landing"): a door that names a project or an agent lands on ITS card at level 2.
    const landed = door.target.item && /^(project|harness):/.test(door.target.item) ? st.crumb === door.target.item.split('/').pop() && st.back : st.section === door.target.section;
    step('"' + door.label + '" opens Setup at ' + (door.target.item || door.target.section) + ', focus inside the panel', st.open && landed && st.inPanel, JSON.stringify({ st, target: door.target }));
    await pressAt('#setup-dock [data-su-close]');
    await delay(200);
    step('…and closing Setup gives focus back to the door', (await active()) === door.id, await active());
  }
  // ── Connect Codex: the approved route (A31, pictures 07a → 03a → 03b) ──
  // Home → Setup → Codex's line → its card "Connect…" → what changes IN the
  // card, ONE verb "Connect" → the outcome line with Undo, back at level 1.
  await pressAt('#rail .rail-btn[data-view="home"]');
  await until('Home', () => !!document.querySelector('.hm-page'), null, 15000).catch(() => null);
  await pressAt('#rail-setup');
  await until('Codex\'s line', () => !document.getElementById('setup-dock').hidden && !!document.getElementById('su-tn-harness-codex'), null, 10000);
  const nBefore = await page.evaluate(() => { const m = /(\d+) left/.exec(document.getElementById('su-title').textContent); return m ? +m[1] : 0; });
  await pressAt('#su-tn-harness-codex');
  await until('Codex\'s card', () => !!document.getElementById('su-card-2-go'), null, 10000);
  step('07a: Codex\'s line opens its card: "Not connected", one verb "Connect…"', await page.evaluate(() => /Not connected/.test(document.querySelector('#setup-dock .su-parts').textContent) && document.getElementById('su-card-2-go').textContent.trim() === 'Connect…'));
  await pressAt('#su-card-2-go');
  const label = await until('the preview', () => { const b = document.getElementById('su-card-do'); return b ? b.textContent.trim() : null; }, null, 15000).catch(() => null);
  const pv = await page.evaluate(() => ({
    text: document.getElementById('setup-dock').textContent.replace(/\s+/g, ' '),
    primaries: document.querySelectorAll('#setup-dock .su-nextcard .btn-primary').length,
    agentLinks: document.querySelectorAll('#setup-dock #su-card-agent').length,
    rail: !!document.querySelector('#setup-dock .su-nextcard .kit-steps, #setup-dock .su-nextcard [data-kit-steps]'),
  }));
  step('03a: the card shows what changes IN it, ONE press that writes ("Connect")', label === 'Connect' && pv.primaries === 1 && !pv.rail, JSON.stringify({ label, primaries: pv.primaries }));
  step('03a: the backup/undo line is said in Simple ("A copy of each file is kept first…")', /A copy of each file is kept first\. Undo puts them back, for 30 days\./.test(pv.text), pv.text.slice(0, 400));
  step('A6 → UI2: "Let my agent do it" is ONE quiet link in the card', pv.agentLinks === 1 && /Let my agent do it/.test(pv.text));
  await shot('s3-connect-preview');
  await pressAt('#su-card-do');
  const doneLine = await until('the outcome line', () => { const l = document.querySelector('#setup-dock [data-su-done]'); return l && document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '1' ? l.textContent.replace(/\s+/g, ' ').trim() : null; }, null, 25000).catch(() => null);
  const ran = existsSync(fakeRan) ? readFileSync(fakeRan, 'utf8') : '';
  // v4.17.1 (A4): Codex is written by The Curator's TOML append; its CLI only confirms (`codex mcp get`).
  step('A4 ★ Connect wrote the TOML itself and asked the FAKE Codex to confirm (codex mcp get my-curator --json), never `mcp add`', /"mcp","get","my-curator","--json"/.test(ran) && !/"mcp","add","my-curator"/.test(ran), ran.slice(0, 300));
  const toml = path.join(W.ws.home, '.codex', 'config.toml');
  const tomlText = existsSync(toml) ? readFileSync(toml, 'utf8') : '';
  step('the fake HOME\'s ~/.codex/config.toml now holds [mcp_servers.my-curator] (never the real home)', /\[mcp_servers\.my-curator\]/.test(tomlText) && toml.includes('curator-e2e-setup-b-'), toml);
  step('03b: the outcome is ONE line at level 1, "Codex connected", with its Undo', /^Codex connected/.test(doneLine || '') && await page.evaluate(() => !!document.querySelector('#setup-dock [data-su-done] [data-su-act="undo-done"]')), doneLine);
  const nAfter = await until('the count to drop', (n) => { const m = /(\d+) left|nothing left/.exec(document.getElementById('su-title').textContent); const v = m ? (m[1] ? +m[1] : 0) : null; return v !== null && v <= n ? String(v) : null; }, nBefore, 15000).catch(() => null);
  step('03b: an agent nobody connected was never one of the things left, so the number stays, and the rail says the same', nAfter !== null && +nAfter === nBefore && await page.evaluate((n) => ((document.querySelector('#rail-setup .rail-setup-sub') || {}).textContent || '0') === String(n), +nAfter), JSON.stringify([nBefore, nAfter]));
  await shot('s4-outcome-line');
  // Undo of a change the vendor's OWN command made: said in the line, never silently done.
  if (await tryPress('the outcome line\'s Undo is pressable', '#setup-dock [data-su-done] [data-su-act="undo-done"]')) {
    const ud = await until('the Undo answer', () => { const l = document.querySelector('#setup-dock [data-su-done]'); const t = l ? l.textContent.replace(/\s+/g, ' ') : ''; return / · /.test(t) ? t.trim() : null; }, null, 15000).catch(() => null);
    step('Undo answers on the same line: put back, or honestly what it cannot put back', /· put back$/.test(ud || '') || /cannot be put back|did not finish/.test(ud || ''), ud);
  }
  // The other way in (Connect another / a custom harness): the connect flow, opened by its door.
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', flow: 'connect' } })));
  await until('the harness picker', () => document.querySelectorAll('[data-su-act="harness"]').length > 0, null, 10000);
  // A11 / UX1-8: every harness row wears a radio; four connect by themselves, the rest is ONE "Custom agent harness".
  const pk = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#setup-dock [data-su-act="harness"]')];
    const t = document.getElementById('setup-dock').textContent.replace(/\s+/g, ' ');
    return { rows: rows.length, ids: rows.map((r) => r.getAttribute('data-su-value')), radios: rows.every((r) => !!r.querySelector('.su-radio')), gloss: /An agent harness is the app an AI agent runs in/.test(t),
      custom: rows.filter((r) => r.getAttribute('data-su-value') === 'custom').length, long: /Gemini CLI|goose|Aider|Kilo/.test(t) };
  });
  step('UX1-8: every harness row has the purposes\' radio', pk.rows > 0 && pk.radios, JSON.stringify(pk));
  step('A11 ★ the four automatic harnesses, then ONE "Custom agent harness" — no growing named list', ['claude-desktop', 'claude-code', 'antigravity', 'codex', 'opencode'].every((x) => pk.ids.includes(x)) && pk.custom === 1 && !pk.long, JSON.stringify(pk));
  step('UX1-6: "agent harness" is glossed', pk.gloss);
  // One source: every harness Home lists on THIS computer is in Setup's list.
  const par = await page.evaluate(() => {
    const home = [...document.querySelectorAll('.hm-pc-node.is-here .hm-pc-chip[data-presence]')].map((c) => c.getAttribute('data-presence')).filter((id) => id && !/chat/.test(id));
    const found = [...document.querySelectorAll('#setup-dock [data-su-act="harness"]')].map((el) => el.getAttribute('data-su-value'));
    return { home, found, missing: home.filter((id) => !found.includes(id)) };
  });
  step('every harness Home lists on this computer is in Setup\'s list (' + par.home.join(', ') + ')', par.home.length > 0 && par.missing.length === 0, JSON.stringify(par));
  // v4.17.0 gate (bug 2): focus on a flow's control WITHOUT an id survives a
  // repaint (an overview refresh): it moves to the flow's first control or the
  // panel title, never to <body> (the "Fix in Setup" › instructions doors).
  const fr = await page.evaluate(async () => {
    const d = document.getElementById('setup-dock');
    const el = d.querySelector('.su-flow input:not([type="hidden"]), .su-flow [data-su-act]');
    if (!el) return { none: true };
    el.removeAttribute('id'); el.focus();
    const before = document.activeElement === el;
    const m = await import('/next/views/setup/wire.js');
    await m.refreshSetup();
    const a = document.activeElement;
    return { before, onBody: !a || a === document.body, inDock: d.contains(a), at: a ? (a.id || a.tagName) : null };
  });
  step('a repaint keeps focus inside the flow, never on <body> (focus was on a control with no id)', fr.before && !fr.onBody && fr.inDock, JSON.stringify(fr));
  // v4.17.0 review M2: a completed Setup step re-reads Home (its rows and the rail's count).
  const m2 = await page.evaluate(async () => {
    let n = 0;
    const real = window.fetch;
    window.fetch = (u, o) => { if (/\/api\/memory\/projects\/needs-summary/.test(String(u))) n++; return real(u, o); };
    document.dispatchEvent(new CustomEvent('curator:setup-changed', { detail: { section: 'agents-brain', item: null, flow: 'folder' } }));
    await new Promise((r) => setTimeout(r, 2500));
    window.fetch = real;
    return { reads: n, view: localStorage.getItem('curator-next-view') };
  });
  step('M2 ★ curator:setup-changed makes Home read again (its needs and the rail\'s count)', m2.reads >= 1, JSON.stringify(m2));
  // v4.17.0 review M6: what the person typed survives a repaint (Backup connect: the address, then the mode).
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'backup', flow: 'backup-connect' } })));
  const bk = await until('the Backup connect flow', () => !!document.getElementById('su-bk-repo') && !!document.getElementById('su-bk-mode-pull'), null, 10000).catch(() => null);
  if (step('the Backup connect flow opens from a door', !!bk)) {
    await page.evaluate(() => { const r = document.getElementById('su-bk-repo'); r.focus(); r.value = 'https://github.com/you/brain'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    await pressAt('#su-bk-mode-pull');
    await delay(300);
    const kept = await page.evaluate(() => ({ repo: (document.getElementById('su-bk-repo') || {}).value, pressed: (document.getElementById('su-bk-mode-pull') || { getAttribute: () => null }).getAttribute('aria-checked') }));
    step('M6 ★ choosing the mode keeps the typed repository address (a repaint never wipes a field)', kept.repo === 'https://github.com/you/brain' && kept.pressed === 'true', JSON.stringify(kept));
  }
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', flow: 'connect' } })));
  await until('the harness picker again', () => document.querySelectorAll('[data-su-act="harness"]').length > 0, null, 10000).catch(() => null);
  await shot('ux1-connect-step1');
  // A second connection through The Curator's OWN file writer (the Claude app,
  // json-merge into the fake HOME) — the one Undo restores exactly.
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
  // v4.17.1: the connect flow is a level-2 page ("Back · Connect your AI agent"); while a row is not done nothing says "Connected".
  const hd = await page.evaluate(() => { const d = document.getElementById('setup-dock'); return { crumb: (d.querySelector('.su-crumb-t') || {}).textContent || '', text: d.textContent.replace(/\s+/g, ' '), ready: [...d.querySelectorAll('.kit-mk-ready')].map((m) => m.textContent.trim()) }; });
  step('UX1-2: level 2 "Back · Connect an agent harness" (never the raw id), the outcome says a part was not done, never a green "Connected"', hd.crumb === 'Connect an agent harness' && /1 part was not done/.test(hd.text) && !hd.ready.includes('Connected') && !/\bConnected\b/.test(hd.text), JSON.stringify({ crumb: hd.crumb, ready: hd.ready, text: hd.text.slice(0, 900) }));
  step('UX1-2: the outcome names the Claude app', await page.evaluate(() => /Claude app: changed 1 thing on this computer\./.test((document.querySelector('#setup-dock .su-outcome') || {}).textContent || '')), await page.evaluate(() => (document.querySelector('#setup-dock .su-outcome') || {}).textContent));
  // UX1-4: the skills row says where the zips go, with no code word, and its press saves them.
  const skRow = await page.evaluate(() => { const r = [...document.querySelectorAll('#setup-dock .kit-drawer-grp[aria-label="Claude app on this computer"] .kit-drawer-row')].find((x) => /Skills/.test(x.textContent)); return r ? { text: r.textContent.replace(/\s+/g, ' '), btn: !!r.querySelector('[data-su-act="download-skills"]') } : null; });
  step('UX1-4: one Download press per file on screen (the checklist row; the outcome\'s "Not done" line names the part, its sentence once)', await page.evaluate(() => document.querySelectorAll('#setup-dock [data-su-act="download-skills"]').length === 2));
  step('UX1-4: the Claude app\'s skills row says where they go (Customize › Skills › Upload a skill), no "(upload_only)", with a press per file', !!skRow && skRow.btn && /Customize › Skills › Upload a skill/.test(skRow.text) && /Download my-curator\.zip/.test(skRow.text) && /Download curator-continuity\.zip/.test(skRow.text) && !/upload_only/.test(skRow.text), JSON.stringify(skRow));
  const dlDir = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-setup-dl-'));
  await page.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir }).catch(() => page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir }).catch(() => null));
  await shot('ux1-claude-app-skills');
  if (await tryPress('"Download my-curator.zip" is pressable', '#su-skill-my-curator') && await tryPress('"Download curator-continuity.zip" is pressable', '#su-skill-curator-continuity')) {
    let got = [];
    // v4.19.0 (F24): an agent gets BOTH skills, whatever it is connected for, a press per file (v4.20.0, F33).
    const ZIPS = ['my-curator.zip', 'curator-continuity.zip'];
    for (let i = 0; i < 50 && !ZIPS.every((z) => got.includes(z)); i++) { await delay(200); try { got = (await import('node:fs')).readdirSync(dlDir); } catch { got = []; } }
    const real = ZIPS.every((z) => existsSync(path.join(dlDir, z)) && readFileSync(path.join(dlDir, z)).subarray(0, 2).toString('latin1') === 'PK');
    step('UX1-4: the two presses saved both skills (real ZIPs, "PK") and the panel says where they go', real && await page.evaluate(() => /Downloading curator-continuity\.zip\. Upload it in the Claude app: Customize › Skills › Upload a skill\./.test(document.getElementById('setup-dock').textContent)), JSON.stringify(got));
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
    await pressAt('#su-level-back');
    const uh = await until('the Claude app line', () => { const l = document.getElementById('su-tn-harness-claude-desktop'); return l ? { word: (l.querySelector('.visually-hidden, em') || {}).textContent || '', ready: !!l.querySelector('.kit-mk-ready, [data-state="ready"]') } : null; }, null, 10000).catch(() => null);
    step('UX1-2: after Undo, Back to level 1: the Claude app\'s line says "Not connected", never a green "Connected"', !!uh && uh.word === 'Not connected' && !uh.ready, JSON.stringify(uh));
    await shot('ux1-after-undo');
  }
  // ── v4.19.0 (package U1): Work with other people, Join a Team project, one Back, Backup's page ─
  {
    const D = () => page.evaluate(() => document.getElementById('setup-dock').innerText.replace(/\s+/g, ' ').trim());
    const oneBack = async (where) => { const n = await page.evaluate(() => [...document.querySelectorAll('#setup-dock button')].filter((b) => b.getClientRects().length && /^(‹ ?)?back\b/i.test(b.innerText.trim())).length); step('F5: ONE Back · ' + where, n === 1, n); };
    const typeIn = async (sel, v) => { await page.evaluate((s) => { const e = document.querySelector(s); e.focus(); e.select(); }, sel); await page.send('Input.insertText', { text: v }); await delay(250); };
    const inSight = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 10)); return !!h && (h === e || e.contains(h)); }, sel);
    // The first project on this computer that an agent has saved.
    const at = await page.evaluate(async () => { const ov = await (await fetch('/api/setup/connect/overview')).json(); const s = ov.sections.find((x) => x.id === 'agents-brain'); for (const i of s.items.concat((s.fold && s.fold.items) || [])) { const [d, p] = i.id.slice(8).split('/'); const o = await (await fetch('/api/team/options?domain=' + d + '&project=' + p)).json(); if (o.ok && o.planner) return { d, p }; } return null; });
    if (step('a project with an agent to start from', !!at)) {
      await page.evaluate((x) => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'agents-brain', item: 'project:' + x.d + '/' + x.p } })), at);
      const line = `#su-li-team-${at.d}-${at.p}`.replace(/[^#A-Za-z0-9_-]/g, '-');
      await until('the line', (s) => !!document.querySelector(s), line);
      await pressAt(line); await until('step 1', () => !!document.getElementById('su-team-repo')); await oneBack('place on GitHub'); await shot('u1-03a');
      await pressAt('#su-team-next'); await until('the refusal', () => /not a GitHub repository/.test(document.getElementById('setup-dock').innerText));
      step('the refusal stands in sight above the press, focus in the field', await inSight('#setup-dock .su-refusal') && (await active()) === 'su-team-repo', await active());
      await typeIn('#su-team-repo', 'acme-demo/open-place'); await pressAt('#su-team-next'); await until('step 2', () => !!document.getElementById('su-team-token')); await oneBack('GitHub token');
      await typeIn('#su-team-token', ghToken); await pressAt('#su-team-check'); await until('public refused', () => /Everyone on the internet/.test(document.getElementById('setup-dock').innerText));
      step('what was typed stays, as dots only', await page.evaluate((t) => { const e = document.getElementById('su-team-token'); return e.type === 'password' && e.value === t && !document.documentElement.outerHTML.includes(t); }, ghToken));
      await pressAt('#su-level-back'); await until('back to step 1', () => !!document.getElementById('su-team-repo'));
      await typeIn('#su-team-repo', 'acme-demo/search-team'); await pressAt('#su-team-next'); await until('step 2 again', () => !!document.getElementById('su-team-token'));
      await typeIn('#su-team-token', strangerToken); await pressAt('#su-team-check'); await until('no access', () => /GitHub did not open this repository/.test(document.getElementById('setup-dock').innerText));
      await typeIn('#su-team-token', ghToken); await pressAt('#su-team-check'); await until('step 3', () => !!document.getElementById('su-team-go'));
      step('accepted: the GitHub token is nowhere in the page', await page.evaluate((t) => !document.getElementById('su-team-token') && !document.documentElement.outerHTML.includes(t) && ![...document.querySelectorAll('input')].some((i) => i.value === t) && !JSON.stringify(localStorage).includes(t), ghToken));
      await oneBack('what you share'); await typeIn('#su-team-name', 'Ana Kos'); await shot('u1-02');
      await pressAt('#su-team-go'); await until('started', () => /This is now a Team project/.test(document.getElementById('setup-dock').innerText)); await oneBack('started'); await shot('u1-02c');
      await pressAt('#su-team-copy'); await delay(300); step('“Copied ✓” is readable on the primary', await page.evaluate(() => { const b = document.getElementById('su-team-copy'); const c = getComputedStyle(b); return c.color !== c.backgroundColor && /Copied/.test(b.innerText); }));
      await pressAt('#su-level-back'); await pressAt(line); await until('how it stands', () => !!document.getElementById('su-team-share'));
      await pressAt('#su-team-share'); await until('the switch', () => /no longer go to the team/.test(document.getElementById('setup-dock').innerText)); step('the switch keeps the focus', (await active()) === 'su-team-share', await active());
      await pressAt('#su-team-sent'); await until('the exact text', () => /plans the tasks/.test(document.getElementById('setup-dock').innerText)); await oneBack('what the team sees');
      await pressAt('#su-level-back'); await pressAt('#su-team-end'); await until('stop', () => !!document.getElementById('su-team-stop')); await pressAt('#su-team-stop'); await until('stopped', () => /is stopped/.test(document.getElementById('setup-dock').innerText));
      await pressAt('#su-level-back'); await pressAt('#su-level-back'); await pressAt('#su-level-back'); await pressAt('#su-li-recent'); await until('Recent changes', () => /Stopped the Team project/.test(document.getElementById('setup-dock').innerText));
      await pressAt('#setup-dock [data-su-act="undo-run"]'); await until('put back', () => /Put back as it was/.test(document.getElementById('setup-dock').innerText)); step('Recent changes: a Team project’s press is put back', true);
    }
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'team' } }))); await until('Team', () => !!document.getElementById('su-li-team-join')); await pressAt('#su-li-team-join'); await until('join', () => !!document.getElementById('su-team-code')); await typeIn('#su-team-code', 'sbi_' + 'A'.repeat(60));
    await until('a broken code', () => /invite code is not complete/.test(document.getElementById('setup-dock').innerText)); await oneBack('join'); await shot('u1-04a');
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'backup' } })));
    await until('Backup', () => !!document.querySelector('#setup-dock .su-net') && /Automatic backup/.test(document.getElementById('setup-dock').innerText)); await oneBack('Backup');
    const bk2 = await D(); step('F4, F5: Backup in plain words: no raw time, no “state ok”, nothing twice', !/\d{4}-\d\d-\d\dT|state ok/.test(bk2) && (bk2.match(/last backup/gi) || []).length <= 1 + (bk2.match(/Your other computers/i) ? 5 : 0), bk2.slice(0, 400)); await shot('u1-01c');
  }
  // ── v4.23.0: ONE version. What only Pro showed is on the page or in a closed fold, one press away ─
  {
    const setupAt = async (detail) => { await page.evaluate((d) => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: d })), detail); await delay(500); };
    const seen = () => page.evaluate(() => { const d = document.getElementById('setup-dock'); return { text: d.innerText.replace(/\s+/g, ' '), folds: [...d.querySelectorAll('details')].filter((x) => x.getClientRects().length).map((x) => x.querySelector('summary').textContent.trim()), focus: document.activeElement ? document.activeElement.id : '' }; });
    // Rename, on GitHub and your computers.
    await setupAt({ section: 'backup' });
    await until('Rename', () => !!document.getElementById('su-rename-computer'), null, 15000);
    await pressAt('#su-rename-computer');
    await until('the name drawer', () => !!document.getElementById('cn-name-input'), null, 10000); await delay(400);
    step('Rename on Setup’s page opens the one name drawer, this computer’s name in its field', await page.evaluate(() => document.getElementById('cn-name-input').value.length > 0));
    await page.evaluate(() => { const i = document.getElementById('cn-name-input'); i.focus(); i.select(); });
    await page.send('Input.insertText', { text: 'Greenhouse desk' });
    await pressAt('#cn-save');
    await until('the new name on Setup’s page', () => !document.getElementById('cn-name-input') && /Greenhouse desk/.test(document.querySelector('#setup-dock .su-net').innerText), null, 15000).catch(() => null);
    const rn = await page.evaluate(async () => ({ box: document.querySelector('#setup-dock .su-net').innerText.replace(/\s+/g, ' ').slice(0, 80), server: (await (await fetch('/api/computers')).json()).thisComputer.name, focus: document.activeElement.id }));
    step('…saved: the server and the page both say it, focus back on Rename', rn.server === 'Greenhouse desk' && /Greenhouse desk/.test(rn.box) && rn.focus === 'su-rename-computer', JSON.stringify(rn));
    // Token details.
    const g0 = await seen();
    step('GitHub access: ONE closed fold "Token details"; no end date, account or kind on the page', g0.folds.filter((f) => /^Token details/.test(f)).length === 1 && !/Fine-grained|no end date|\baccount [a-z]/.test(g0.text), JSON.stringify(g0.folds));
    // The toast of the saved name lies over the page's last line for its 30 seconds, as over anything there: closed as a person does.
    await pressAt('.cur-toast .cur-toast-close'); await until('the toast closed', () => ![...document.querySelectorAll('.cur-toast')].some((t) => t.getClientRects().length), null, 5000).catch(() => null);
    await page.evaluate(() => { const s = [...document.querySelectorAll('#setup-dock details summary')].find((x) => /^Token details/.test(x.textContent.trim())); s.id = 'e2e-token-fold'; });
    if (await tryPress('its fold opens with one press', '#e2e-token-fold')) {
      await delay(300);
      const g1 = await seen();
      step('…and says each token’s kind, end, account and when it was checked', /(Fine-grained|Classic)/.test(g1.text) && /(ends |no end date|ended )/.test(g1.text) && /checked/.test(g1.text), g1.text.slice(-500));
      await page.evaluate(async () => { const m = await import('/next/views/setup/wire.js'); await m.refreshSetup(); });
      step('…a repaint leaves the fold open', await page.evaluate(() => { const s = [...document.querySelectorAll('#setup-dock details summary')].find((x) => /^Token details/.test(x.textContent.trim())); return s.parentNode.open; }));
      await shot('v4230-token-details');
    }
    // Remove: connect the Claude app, take it out again, and put it back.
    await setupAt({ section: 'connect', item: 'harness:claude-desktop' });
    await until('the Claude app’s page', () => !!document.getElementById('su-card-2-go'), null, 15000);
    await pressAt('#su-card-2-go');
    await until('what Connect changes', () => !!document.getElementById('su-card-do'), null, 15000);
    const c0 = await seen();
    step('Connect says in plain sight what it does and that a copy is kept; the paths are in one closed fold "Files it changes"', /A copy of each file is kept first/.test(c0.text) && c0.folds.some((f) => /^Files it changes/.test(f)) && !/claude_desktop_config/.test(c0.text), JSON.stringify(c0));
    const cfg3 = path.join(W.ws.home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
    await pressAt('#su-card-do');
    await until('connected', () => !!document.querySelector('#setup-dock [data-su-done]'), null, 25000);
    step('…connected for real', /"my-curator"/.test(readFileSync(cfg3, 'utf8')));
    await setupAt({ section: 'connect', item: 'harness:claude-desktop' });
    await until('Remove from this computer', () => !!document.getElementById('su-card-2-remove'), null, 15000);
    await pressAt('#su-card-2-remove');
    await until('the remove question', () => !!document.getElementById('su-rm-go'), null, 15000); await delay(300);
    const q = await seen();
    step('Remove asks first, focus on the safe answer; what goes, what is kept and the removed lines stand on the page, outside any fold',
      q.focus === 'su-rm-keep' && /removed/.test(q.text) && /my-curator/.test(q.text) && await page.evaluate(() => [...document.querySelectorAll('#setup-dock .su-card-what, #setup-dock .su-diff, #setup-dock .su-total')].every((e) => !e.closest('details') && e.getClientRects().length)), JSON.stringify(q));
    step('…the full paths are one press away, in "What exactly, and where"', q.folds.some((f) => /^What exactly, and where/.test(f)), JSON.stringify(q.folds));
    await page.evaluate(() => { const s = [...document.querySelectorAll('#setup-dock details summary')].find((x) => /^What exactly/.test(x.textContent.trim())); if (s) s.id = 'e2e-rm-fold'; });
    if (await tryPress('that fold opens', '#e2e-rm-fold')) { await delay(250); step('…and names the file', /claude_desktop_config\.json/.test((await seen()).text), (await seen()).text.slice(0, 700)); }
    await shot('v4230-remove');
    await pressAt('#su-rm-keep'); await delay(400);
    step('Keep it: nothing changed, focus back on Remove', /"my-curator"/.test(readFileSync(cfg3, 'utf8')) && (await active()) === 'su-card-2-remove', await active());
    await pressAt('#su-card-2-remove');
    await until('the question again', () => !!document.getElementById('su-rm-go') && !document.getElementById('su-rm-go').disabled, null, 15000);
    await pressAt('#su-rm-go');
    const gone = await until('the outcome of Remove', () => { const l = document.querySelector('#setup-dock [data-su-done]'); return l && /removed from this computer/.test(l.textContent) ? l.textContent.replace(/\s+/g, ' ').trim() : null; }, null, 25000).catch(() => null);
    step('Remove: the entry is gone from the file, the outcome is one line with Undo', !!gone && !/"my-curator"/.test(readFileSync(cfg3, 'utf8')) && await page.evaluate(() => !!document.querySelector('#setup-dock [data-su-done] [data-su-act="undo-done"]')), gone);
    await shot('v4230-removed');
    await pressAt('#setup-dock [data-su-done] [data-su-act="undo-done"]');
    await until('put back', () => /put back/i.test((document.querySelector('#setup-dock [data-su-done]') || {}).textContent || ''), null, 15000).catch(() => null);
    step('Undo puts the entry back', /"my-curator"/.test(readFileSync(cfg3, 'utf8')));
    step('focus never fell to body', (await active()) !== '' && await page.evaluate(() => document.activeElement !== document.body), await active());
    await setupAt({ section: 'backup' });
  }
  // ── Pro: the rail tile (Settings has no switch of its own since v4.17.0) ─
  const dockWas = await page.evaluate(() => document.getElementById('setup-dock').innerText);
  await pressAt('#rail-pro-switch');
  await delay(400);
  const proOn = await page.evaluate(() => ({ html: document.documentElement.getAttribute('data-pro'), tile: document.getElementById('rail-pro-switch').getAttribute('aria-checked'), dock: document.getElementById('setup-dock').innerText }));
  step('the Pro tile (role="switch") turns Pro on: <html data-pro="on">, aria-checked="true", the open panel says the same, word for word (v4.23.0)', proOn.html === 'on' && proOn.tile === 'true' && !!dockWas && proOn.dock === dockWas, JSON.stringify(proOn));
  const tileStyle = await page.evaluate(() => { const t = document.getElementById('rail-pro-switch'); const cs = getComputedStyle(t); const act = document.querySelector('#rail .rail-btn.active'); return { bg: cs.backgroundColor, border: cs.borderTopColor, activeBg: act ? getComputedStyle(act).backgroundColor : null, w: t.getBoundingClientRect().width }; });
  step('C2-1: the ON tile never wears the active view\'s tint (frame and plate stay neutral)', tileStyle.bg !== tileStyle.activeBg && tileStyle.w <= 60.5, JSON.stringify(tileStyle));
  await shot('s6-pro-dark');
  await pressAt('#setup-dock [data-su-close]');
  await pressAt('#rail .rail-btn[data-view="settings"]');
  await until('Settings', () => !!document.querySelector('#main [role="tab"]'), null, 15000).catch(() => null);
  // v4.17.0 (T2): Settings has no Pro switch and no theme segment of its own — the rail holds each, once.
  step('v4.17.0: Settings has no Pro switch and no theme segment of its own (the rail holds each, once)', await page.evaluate(() => !document.getElementById('settings-pro-switch') && !document.querySelector('[data-theme-choice]')));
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
  await pressAt('#setup-dock [data-su-close]');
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
