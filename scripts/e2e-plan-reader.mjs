#!/usr/bin/env node
/**
 * e2e-plan-reader.mjs — the whole plan, to read (v4.21.1, owner findings P9
 * and P10), in a real browser on a throwaway computer and an invented project,
 * through the real routes and with real pointer presses:
 *
 *   Pro      Tasks › "SPEC.md · version N"  → the reader → Escape → focus back
 *   Simple   Tasks › the goal › Read the whole plan → the same reader
 *   both     What they read › Plan → the same reader, the row kept selected
 *   Earlier  the file of now is not offered beside an earlier board
 *   a new version saved while the reader is open arrives in it
 *
 *   node scripts/e2e-plan-reader.mjs [--shots <dir>]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';   // no request leaves, no Finder, no Time Machine

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); } };
if (!findBrowser()) { console.log('⊘ e2e-plan-reader: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-plan-'));
const dirs = Object.fromEntries(['home', 'userdata', 'domains'].map((n) => [n, path.join(base, n)]));
for (const d of Object.values(dirs)) mkdirSync(d);
const HOME = process.env.HOME;
Object.assign(process.env, { HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.userdata, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_NO_OPEN: '1' });
const D = 'work'; const P = 'ticket-search';
mkdirSync(path.join(dirs.domains, D, 'wiki'), { recursive: true });
writeFileSync(path.join(dirs.domains, D, 'CLAUDE.md'), '# Domain: Work\n');
writeFileSync(path.join(dirs.domains, D, 'wiki', 'index.md'), '# Index\n');
// An invented computer: no name of the real one in a file or on a picture.
const NAMED = "import os from 'node:os'; import { syncBuiltinESMExports } from 'node:module'; os.hostname = () => 'studio-mac.local'; syncBuiltinESMExports();";
os.hostname = () => 'studio-mac.local';
syncBuiltinESMExports();
writeFileSync(path.join(dirs.userdata, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
const WS = await import('../src/brain/working-state.js');
const M = WS.machineId();
await WS.createProject(D, P, {});
await WS.saveProjectBriefText(D, P, '# ticket-search\n\n## Goal\n\nSupport staff find any ticket in a second.\n');
await WS.saveFoundation(D, P, { slug: 'architecture.md', role: 'architecture', title: 'Architecture', text: '# Architecture\n\n' + 'The index is kept on disk.\n'.repeat(30), readFirst: true });
const save = (scope, harness, headline, tasks) => WS.saveWorkingState(D, { project: P, scope, harness, headline, nowState: headline + '.', nextSteps: ['Go on'], ...(tasks ? { tasks } : {}) });
await save('claude-code', 'Claude Code', 'The plan is ready');
await save('codex', 'Codex', 'Read the plan');
await WS.setOrchestration(D, P, { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });
const PLAN = (n) => `# Spec: Ticket search\n\n## Goal\n\nSearch **40,000 tickets** in under 200 ms with the filters people already use.\n\n## Decisions\n\n- The old filter names stay in saved searches.\n- \`merge: you\` on anything that touches customer data.\n\n## Tasks\n\n- [ ] T-001 Search index migration | status: in-review | by: codex/${M} | review: claude-code/${M}\n- [ ] T-002 Signed links for shared searches | status: todo | by: codex/${M} | needs: T-001 | merge: you\n- [ ] T-003 Help page for search | status: todo\n\n## Review of T-001\n\nRead the pull request against the decisions above. Check that a restart keeps the index.\n\n## Brief for T-002\n\n1. A link ends after 30 days.\n2. Nobody without an account can open one.\n\n<b>Not bold</b>: the page shows this as text.\n\n## Changelog\n\n- Version ${n}: T-002 waits for T-001.\n`;
await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 0, text: PLAN(1).replace(/- \[ \] T-003.*\n/, '') });
await save('codex', 'Codex', 'The index survives a restart', [{ id: 'T-001', state: 'in-review', pr: '#12' }]);
await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 1, text: PLAN(2) });

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port) };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, '--import', 'data:text/javascript,' + encodeURIComponent(NAMED), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
try {
  process.env.HOME = HOME;   // the server keeps the throwaway one; the browser does not start under it
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate((d, p) => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'memory');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: p })); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, D, P);
  const until = async (label, fn, arg, ms = 20000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(120); } };
  const press = async (sel) => {
    await until(sel, (x) => !!document.querySelector(x), sel);
    let last = null;
    const at = () => page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const x0 = r.left + r.width / 2; const y0 = r.top + r.height / 2; const h = document.elementFromPoint(x0, y0); return { x: x0, y: y0, ok: !!h && (h === el || el.contains(h)) }; }, sel);
    for (let i = 0; i < 40; i++) { const p = await at(); if (p && last && p.ok && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await page.click(p.x, p.y); return; } last = p; await delay(80); }
    throw new Error('press refused (covered, missing or moving): ' + sel);
  };
  const esc = async () => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await until('the drawer to close', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)')); await delay(150); };
  const reader = () => page.evaluate(() => { const r = document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'); const t = r && r.querySelector('[data-plan-text]'); return { n: document.querySelectorAll('#reader-root .reader-scrim:not(.reader-closing)').length, title: r ? r.querySelector('#kit-drawer-title').textContent : '', line: r ? (r.querySelector('.kit-drawer-line') || {}).textContent : '',
    heads: t ? [...t.querySelectorAll('.chat-md-h')].map((h) => h.textContent) : [], text: t ? t.textContent : '', bold: t ? [...t.querySelectorAll('b')].length : -1, edit: r ? r.querySelectorAll('input,textarea,[contenteditable],.btn-primary').length : -1, side: r ? r.querySelector('.kit-drawer').scrollWidth - r.querySelector('.kit-drawer').clientWidth : 0 }; });
  const whole = (r) => r.n === 1 && ['Goal', 'Decisions', 'Tasks', 'Review of T-001', 'Brief for T-002', 'Changelog'].every((h, i, a) => r.heads.indexOf(h) !== -1 && (i === 0 || r.heads.indexOf(h) > r.heads.indexOf(a[i - 1])))
    && !/curator-spec|orchestrator:/.test(r.text) && /<b>Not bold<\/b>/.test(r.text) && r.edit === 0 && r.side <= 1;
  const focus = () => page.evaluate(() => document.activeElement && document.activeElement.id);
  const shot = async (name) => { if (!SHOTS) return; await delay(350); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, 'plan-' + name + '.png'), Buffer.from(data, 'base64')); };
  const load = async (pro, w) => {
    await page.setViewport(w, 900, 1);
    await page.evaluate(async (v) => { localStorage.removeItem('curator-memory-tab-v1'); await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, pro);
    await page.navigate(origin);
    await until('the project page', () => !!window.__curatorBooted && !!document.querySelector('#prj-tab-now'), null, 30000);
    await press('#prj-tab-now');
    await until('the Tasks', () => !!document.querySelector('#prj-goal'));
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast').forEach((t) => { t.style.display = 'none'; }));
  };

  for (const w of [1440, 900]) for (const pro of [true, false]) {
    const say = (pro ? 'Pro' : 'Simple') + ' ' + w; const file = (n) => n + '-' + (pro ? 'pro' : 'simple') + '-' + w;
    await load(pro, w);
    await shot(file('tasks'));
    if (pro) await press('#prj-spec'); else { step(say + ': no file name on the page', !(await page.evaluate(() => /SPEC\.md/.test(document.querySelector('.prj-page').textContent)))); await press('#prj-goal'); await shot(file('goal')); await press('[data-prj-act="plan-read"]'); }
    await until('the plan', () => !!document.querySelector('[data-plan-text]'));
    const r = await reader();
    step(say + ': Tasks opens the whole plan, every section in order, read only, HTML as text', whole(r) && r.title === 'The plan · version 2' && /^Written by Claude.*Only the agent that plans changes it\.$/.test(r.line), JSON.stringify(r));
    await shot(file('reader'));
    await esc();
    step(say + ': Escape gives the focus back', (await focus()) === (pro ? 'prj-spec' : 'prj-goal'), await focus());
    await press('#prj-tab-kit');
    await until('the Plan row', () => !!document.querySelector('#rd-row-plan') && !!document.querySelector('#rd-host [data-rd-total]'));
    const row = await page.evaluate(() => { const rows = [...document.querySelectorAll('#rd-host .rd-row')]; const el = rows[1]; const meta = el.querySelector('.kit-row-meta'); return { ids: rows.map((x) => x.getAttribute('data-rd-row')).join(), meta: meta.textContent, cut: meta.scrollWidth - meta.clientWidth, act: !!el.querySelector('.kit-row-act'), own: (document.querySelector('.rd-quiet') || {}).textContent || '', side: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    step(say + ': What they read has the row right under Brief, without a button, nothing cut off', row.ids === 'brief,plan,documents,brains' && !row.act && /^written by Claude.*always read$/.test(row.meta) && row.cut <= 1 && /gets its own tasks/.test(row.own) && row.side <= 0, JSON.stringify(row));
    await shot(file('what-they-read'));
    await press('#rd-row-plan');
    await until('the plan', () => !!document.querySelector('[data-plan-text]'));
    const k = await reader();
    step(say + ': the row opens the same reader and stays selected', whole(k) && k.title === r.title && k.text === r.text && await page.evaluate(() => document.querySelector('.rd-row.is-selected').getAttribute('data-rd-row') === 'plan'), JSON.stringify(k));
    await shot(file('what-they-read-reader'));
    await esc();
    step(say + ': …and the focus comes back to it', (await focus()) === 'rd-row-plan', await focus());
  }

  await load(true, 1440);
  await press('#prj-earlier');
  await until('the earlier board', () => !!document.querySelector('.pn-band .btn-primary') || /No earlier board/.test((document.querySelector('.pn-band') || {}).textContent || ''));
  step('Earlier: the plan of now is not offered there', await page.evaluate(() => /You are looking at/.test(document.querySelector('.pn-band').textContent) && !document.querySelector('#prj-spec') && !document.querySelector('#prj-goal')));
  await press('#prj-now');
  await press('#prj-spec');
  await until('the plan', () => !!document.querySelector('[data-plan-text]'));
  await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 2, text: PLAN(3) });
  await delay(2200);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until('the new version', () => /version 3/.test((document.querySelector('#kit-drawer-title') || {}).textContent || '') && /Version 3:/.test((document.querySelector('[data-plan-text]') || {}).textContent || ''), null, 8000);
  step('a version saved meanwhile arrives in the open reader', true);
} catch (err) { step('the suite ran to the end', false, (err && err.stack) || String(err)); } finally {
  try { if (conn) conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 3 });
}
if (failed) console.log(log.split('\n').filter((l) => /error/i.test(l)).slice(-10).join('\n'));
console.log('\ne2e-plan-reader: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
