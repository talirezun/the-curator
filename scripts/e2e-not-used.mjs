#!/usr/bin/env node
/**
 * e2e-not-used.mjs — v4.24.1: "Not used in this project" with real pointer presses, over an invented project of four
 * agents: put away and brought back, in Pro's tab Agents and in Simple's panel; gone from the page's pictures, Continue…
 * and Home; the refusal of an agent with a task; the menus at 1440, 900 and 375 px.
 *   node scripts/e2e-not-used.mjs [--shots <dir>]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import * as WW from './test-helpers/work-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 600))); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-not-used: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-notused-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
for (const d of Object.values(ws)) mkdirSync(d, { recursive: true });
const D = 'projects'; const now = Date.now(); const H = WW.HOUR; const M = WW.HERE;
WW.writeDomain(ws.domains, D, ['exhibit-site', 'engine-sim']);
for (const p of ['exhibit-site', 'engine-sim']) for (const [scope, name, h] of [['opencode', 'OpenCode', 30], ['codex', 'Codex', 20], ['cursor', 'Cursor', 40], ['antigravity', 'Antigravity', 3]]) {
  WW.writePair(ws.domains, { domain: D, project: p, scope, machine: M, saves: [{ at: now - (h + 20) * H, headline: 'Captions for the first room', harness: name }, { at: now - h * H, headline: 'Opening hours page has its text', harness: name }] });
}
{ // engine-sim has a plan: Antigravity plans, Codex has a task
  const pair = (scope) => ({ scope, machine: M });
  writeFileSync(path.join(ws.domains, D, 'state', 'engine-sim', 'project.json'), JSON.stringify({ version: 1, orchestration: { v: 1, on: true, orchestrator: pair('antigravity'), excluded: [], since: new Date(now - 9 * H).toISOString(), by: M, version: 1 } }));
  writeFileSync(path.join(ws.domains, D, 'state', 'engine-sim', 'antigravity', M, 'SPEC.md'), `---\ncurator-spec: 1\nproject: engine-sim\nversion: 1\norchestrator: antigravity/${M}\nagents: \nsaved: ${new Date(now - 8 * H).toISOString()}\n---\n# Spec: engine-sim\n\n## Goal\n\nThe engine runs.\n\n## Tasks\n\n- [ ] T-004 Frame counter | status: in-progress | by: codex/${M}\n`);
}
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ domainsPath: ws.domains, uiDetail: 'pro' }), { mode: 0o600 });
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CURATOR_TEST_SETUP_HOME: ws.home, DOTENV_CONFIG_PATH: path.join(base, 'none') });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; child.stdout.on('data', (d) => { serverLog += d; }); child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
let browser = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  browser = await launchBrowser();
  const page = await CdpPage.create(await CdpConnection.connect(browser.wsUrl));
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const until = async (label, fn, arg = null, ms = 20000) => { const t = Date.now(); for (;;) { const v = await ev(fn, arg).catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  const shot = async (name) => { if (!SHOTS) return; await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const press = async (sel, which = 0) => {
    const h = await ev((s, w) => { const all = [...document.querySelectorAll(s)]; const el = w === 'last' ? all[all.length - 1] : all[w]; if (!el) return { why: 'missing' }; el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); return { ok: !!t && (t === el || el.contains(t)), x, y, why: t ? t.tagName + '#' + t.id + '.' + t.className : 'null' }; }, sel, which);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ': ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y }); await page.click(h.x, h.y);
  };
  const open = async (project) => { await page.evaluate(async (p) => { const m = await import('/next/views/memory.js'); const a = await import('/next/app.js'); a.closeReader(); m.requestProject('projects', p); a.navigate('memory'); }, project);
    await until('the project ' + project, (p) => (document.querySelector('.kit-op-title, .prj-title') || document.querySelector('#main h1') || {}).textContent.trim().includes(p), project); await delay(1200); };
  const tab = async (id) => { await press('#prj-tab-' + id); await delay(700); };
  const menu = async (id) => { await press('#prj-agent-more-' + id); await until('the menu', () => !!document.querySelector('.prj-more-menu [role="option"]')); await delay(250); };
  const use = () => press('.prj-more-menu [role="option"]');
  const agents = () => ev(() => [...document.querySelectorAll('[data-agent-use]')].map((b) => b.getAttribute('data-agent-use')).sort().join());
  const line = () => ev(() => { const p = document.querySelector('[data-prj-notused]'); return p ? p.textContent.replace(/\s+/g, ' ').trim() : ''; });

  await page.setViewport(1440, 900, 1);
  await page.navigate(origin + '/api/version');
  await ev(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await fetch(origin + '/api/setup/connect/state', { method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify({ dismissed: true }) }).catch(() => null);
  await page.navigate(origin); await until('the app', () => !!document.querySelector('.rail-btn[data-view="home"]'), null, 40000); await delay(1500);
  await ev(async () => { (await import('/next/views/setup/wire.js')).closeSetup(); });

  console.log('\n§1 Pro: the tab Agents');
  await open('exhibit-site');
  const lanes = () => ev(() => [...document.querySelectorAll('.pp-lanes li .pp-lane-n small')].map((x) => x.textContent.trim()).sort().join());
  const lanes0 = await lanes();
  await tab('agents'); await until('the agents', () => document.querySelectorAll('[data-agent-use]').length > 0, null, 30000);
  step('every agent of the table has its ··· menu', (await agents()).includes('opencode') && await ev(() => document.querySelectorAll('.pp-agents tbody tr').length === document.querySelectorAll('.pp-agents [data-agent-use]').length), await agents());
  await shot('pro-agents-before');
  await menu('opencode');
  step('the menu holds one entry', await ev(() => [...document.querySelectorAll('.prj-more-menu [role="option"]')].map((o) => o.textContent.trim()).join()) === 'Not used in this project');
  await shot('pro-menu'); await use();
  await until('the line', () => !!document.querySelector('[data-prj-notused]'), null, 30000); await delay(600);
  step('★ one press: gone from the table, and the quiet line names it', !(await agents()).includes('opencode') && /^Not used in this project: ?OpenCode ?Use it again$/.test(await line()), [await agents(), await line()]);
  step('the focus stands on “Use it again”', await ev(() => document.activeElement && document.activeElement.id === 'prj-use-opencode'), await ev(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName)));
  await shot('pro-line');
  await tab('now');
  const lanes1 = await lanes();
  step('★ and from Handoffs over time', lanes0.includes('OpenCode') && !lanes1.includes('OpenCode') && lanes1.includes('Codex'), [lanes0, lanes1]);
  await shot('pro-handoffs');
  await open('engine-sim'); await tab('agents'); await until('the agents', () => document.querySelectorAll('[data-agent-use]').length > 0, null, 30000);
  step('another project still uses it', (await agents()).includes('opencode'));

  console.log('\n§2 one with a task cannot leave');
  await menu('codex'); await use();
  await until('the refusal', () => /Codex has an open task: T-004\./.test(document.querySelector('#main').textContent), null, 15000); await delay(400);
  step('★ it stays, and the page says which task', (await agents()).includes('codex') && await ev(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Open Orchestrate')));
  await shot('refusal');
  await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Open Orchestrate').id = 'e2e-orch'; }); await press('#e2e-orch');
  await until('Orchestrate', () => /is orchestrated/.test((document.getElementById('setup-dock') || {}).textContent || ''), null, 15000);
  step('★ “Open Orchestrate” leads there', true);
  await ev(async () => { (await import('/next/views/setup/wire.js')).closeSetup(); });

  console.log('\n§3 brought back, and narrow windows');
  await open('exhibit-site'); await tab('agents'); await until('the line', () => !!document.getElementById('prj-use-opencode'), null, 30000);
  for (const w of [900, 375]) {
    await page.setViewport(w, 900, 1); await delay(500);
    const fit = await ev(() => { const v = document.documentElement.clientWidth; const card = document.querySelector('.pp-agents'); return { out: [...document.querySelectorAll('[data-agent-use], [data-prj-notused] button')].filter((b) => { const r = b.getBoundingClientRect(); return r.right > v || r.left < 0 || r.width < 20; }).length, over: card.scrollWidth - card.clientWidth }; });
    step('at ' + w + ' px every menu and the line stand in the window', fit.out === 0, fit); await ev(() => document.querySelector('[data-prj-notused]').scrollIntoView({ block: 'center' })); await shot('pro-line-' + w);
  }
  await page.setViewport(1440, 900, 1); await delay(500);
  await press('#prj-use-opencode'); await until('it is back', () => !!document.querySelector('[data-agent-use="opencode"]'), null, 30000); await delay(400);
  step('★ “Use it again”: back in the table, no line left', (await line()) === '');

  console.log('\n§4 Simple: the panel');
  await fetch(origin + '/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify({ uiDetail: 'simple' }) });
  await page.navigate(origin); await until('the app', () => !!document.querySelector('.rail-btn[data-view="home"]'), null, 40000); await delay(1200);
  await open('exhibit-site'); await until('the foot', () => /\d of \d|none/.test((document.getElementById('prj-open-agents') || {}).textContent || ''), null, 30000);
  await press('#prj-open-agents'); await until('the panel', () => !!document.querySelector('#reader-root [data-agent-use]')); await delay(600);
  await shot('simple-panel');
  await menu('opencode'); await use();
  await until('the line in the panel', () => !!document.querySelector('#reader-root [data-prj-notused]'), null, 30000); await delay(600);
  step('★ the same press and the same line in Simple’s panel', !(await ev(() => !!document.querySelector('#reader-root [data-agent-use="opencode"]'))) && /OpenCode/.test(await line()), await line());
  await shot('simple-line');
  step('no error on the page', page.consoleErrors.filter((x) => !/favicon|Failed to load resource/.test(x)).length === 0, page.consoleErrors.slice(0, 3));
} catch (err) {
  failed++; console.log('  ✗ the run stopped: ' + ((err && err.stack) || err)); if (serverLog) console.log(serverLog.slice(-800));
} finally {
  if (browser) await browser.close().catch(() => {});
  child.kill('SIGTERM'); await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`\n${failed ? '✗' : '✓'} e2e-not-used: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
