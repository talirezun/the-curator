#!/usr/bin/env node
/**
 * e2e-all-projects.mjs — ALL PROJECTS in a real browser (LIVE_LOCAL; v4.24.0): the first page of Agents' brain in Pro.
 *
 * The app on a free port over an invented world of the real shape (old save names, a second computer, one plan) in temp
 * folders with a fake HOME; real pointer presses at coordinates and real keys. It checks:
 *   · Pro opens on it, Simple never asks for it; what stands there is what GET /api/all-projects says
 *   · an agent's report moves the SAME sign along its line without a reload; the seconds are measured
 *   · on opening, a sign stands where it was last seen and glides to where it is; once
 *   · every press leads somewhere, focus comes back, the keyboard reaches the same
 *   · one reading a minute and only while the window is in front; no git; nothing drawn while nothing happens
 *   · no sideways scroll at 375, 900 and 1440 px; with reduced motion nothing travels
 *   · a project's page, each tab, is exactly as wide as All projects from 900 to 2560 px (v4.25.0)
 *
 *   node scripts/e2e-all-projects.mjs [--shots <dir>]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import * as K from './test-helpers/press-kit.mjs';
import * as WW from './test-helpers/work-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, d) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (d === undefined ? '' : ' — ' + JSON.stringify(d).slice(0, 700))); } };
if (!K.findBrowser()) { console.log('⊘ e2e-all-projects: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-all-'));
const ud = path.join(base, 'ud'); const domains = path.join(base, 'domains'); const home = path.join(base, 'home');
for (const d of [ud, domains, home]) mkdirSync(d);
const HERE = WW.HERE; const THERE = WW.THERE; const D = 'projects'; const P = 'exhibit-site'; const NOW = Date.now(); const H = WW.HOUR;
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: 'pro', computerName: 'Studio Mac' }), { mode: 0o600 });
WW.writeDomain(domains, D, [P, 'engine-sim', 'star-atlas', 'reading-room', 'ticket-desk', 'spring-fair', 'lecture-series']);
WW.writeComputer(domains, 'cc22dd', 'Travel MacBook');
const pair = (project, scope, machine, saves) => WW.writePair(domains, { domain: D, project, scope, machine, saves });
for (let i = 0; i < 30; i++) pair(P, 'session-2026-10-' + String(i + 1).padStart(2, '0') + '-captions', HERE, [{ at: NOW - (60 - i) * 24 * H, harness: 'claude-code', headline: 'old ' + i }]);
const planAt = NOW - 3 * H;
const planner = pair(P, 'claude-code', HERE, [{ at: planAt, harness: 'claude-code', headline: 'The plan is ready' }]);
writeFileSync(path.join(planner, 'SPEC.md'), `---\ncurator-spec: 1\nproject: ${P}\nversion: 1\norchestrator: claude-code/${HERE}\nagents: claude-code/${HERE}\nsaved: ${new Date(planAt).toISOString()}\n---\n# Spec: Exhibit\n\n## Goal\n\nThe site runs without the internet.\n\n## Tasks\n\n- [ ] T-001 Offline test on the kiosk | status: blocked | by: antigravity/${HERE} | note: May I test on the real kiosk on Thursday?\n- [ ] T-002 Captions for the eleven machines | status: todo | by: codex/${THERE} | review: claude-code/${HERE}\n- [ ] T-003 Large type for the wall panel | status: todo | by: antigravity/${HERE} | needs: T-001\n- [x] T-004 Picture licences | status: merged | by: codex/${THERE}\n`);
writeFileSync(path.join(domains, D, 'state', P, 'project.json'), JSON.stringify({ version: 1, orchestration: { v: 1, on: true, orchestrator: { scope: 'claude-code', machine: HERE }, excluded: [], since: new Date(planAt).toISOString(), by: HERE, version: 1 } }));
const codex = []; const report = (tasks, headline, at = Date.now()) => { codex.push({ at, headline, tasks }); pair(P, 'codex', THERE, codex); };
report([], 'Read the plan', NOW - 2 * H);
pair(P, 'antigravity', HERE, [{ at: NOW - H, headline: 'Waiting for an answer' }]);
['engine-sim', 'star-atlas', 'reading-room', 'ticket-desk', 'spring-fair', 'lecture-series'].forEach((p, i) => pair(p, 'claude-code', HERE, [{ at: NOW - (i + 1) * 20 * H, harness: 'claude-code', headline: p, body: 'Fine.\n\n## Next steps\n\n- The next step of ' + p + '\n' }]));

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(base, 'none') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; child.stderr.on('data', (d) => { log += d; });
const O = `http://localhost:${port}`;
let b = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  b = await K.openBrowser();
  const page = await K.makePage(b.conn);
  const reads = []; b.conn.on(page.sessionId, 'Network.requestWillBeSent', (p) => { if (/\/api\/all-projects/.test(p.request.url)) reads.push(Date.now()); });
  const size = (w, h = 1000) => page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const until = async (label, fn, arg, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await K.evalSafe(page, fn, arg); if (v && !v.__error) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(60); } };
  const shot = async (n) => { if (!SHOTS) return; const r = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from(r.data, 'base64')); };
  const line = (id) => page.evaluate((x) => { const el = document.getElementById('ap-projects-exhibit-site-' + x); if (!el) return null; const n = Number((/is-at-(\d)/.exec(el.className) || [])[1]); const m = new DOMMatrix(getComputedStyle(el.querySelector('.ap-car')).transform); return { at: n, x: Math.round(m.m41 / el.querySelector('.ap-car').offsetWidth * 100), tok: el.querySelector('.ap-tok').className.replace('ap-tok ', ''), now: el.querySelector('.ap-now').innerText.replace(/\s+/g, ' ') }; }, id);
  const come = () => page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  const goAll = async () => { await K.pressSel(page, '.rail-btn', 'Agents'); await until('the page', () => !!document.querySelector('.ap-task')); };

  console.log('\n1. it opens');
  await size(1440); await K.goto(page, O + '/next/'); await K.settled(page);
  await page.evaluate(() => { localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); });
  await goAll(); await delay(500);
  const api = await page.evaluate(async () => (await fetch('/api/all-projects')).json());
  step('Agents’ brain opens on All projects', await page.evaluate(() => document.querySelector('.ap-page h1').textContent === 'All projects' && document.querySelector('#mem-all-projects').getAttribute('aria-current') === 'true'));
  step('one line per open task, the four newest rows', await page.evaluate(() => document.querySelectorAll('.ap-task').length === 3 && document.querySelectorAll('.ap-project').length === 4) && api.rows.length === 6);
  step('one row per real agent: thirty old save names are one Claude', await page.evaluate(() => document.querySelectorAll('.ap-life li').length) === 3, await page.evaluate(() => document.querySelector('.ap-life').innerText));
  step('nothing is missing, no first visit pretends that something moved', api.missing.length === 0 && !(await page.evaluate(() => document.querySelector('#ap-replay'))));
  await shot('1-open');

  console.log('\n2. an agent reports: the same sign moves');
  const mark = () => page.evaluate(() => { window.__sign = document.querySelector('#ap-projects-exhibit-site-T-002 .ap-car'); });
  await mark();
  step('not started: it says what to do', /^To do Type “continue” in Codex on Travel MacBook\./.test((await line('T-002')).now), await line('T-002'));
  report([{ id: 'T-002', state: 'in-progress' }], 'Took T-002'); let t0 = Date.now();
  await until('the sign at Built', () => /is-at-1/.test(document.getElementById('ap-projects-exhibit-site-T-002').className), null, 90000);
  const secs = (Date.now() - t0) / 1000;
  const mid = await line('T-002');
  console.log('    from the save to the screen, by itself: ' + secs.toFixed(1) + ' s');
  step('without a reload, within the page’s minute', secs <= 75, secs);
  step('it travels (is on its way when the reading arrives)', mid.at === 1 && mid.x < 33, mid);
  await delay(1100);
  step('it stands at its stop, the same element, with its word', await page.evaluate(() => window.__sign === document.querySelector('#ap-projects-exhibit-site-T-002 .ap-car')) && (await line('T-002')).x === 33 && /In progress/.test((await line('T-002')).now), await line('T-002'));
  await delay(2100);
  report([{ id: 'T-002', state: 'in-review', pr: '#41' }], 'T-002 is ready'); t0 = Date.now(); await come();
  await until('the sign at Checked', () => /is-at-2/.test(document.getElementById('ap-projects-exhibit-site-T-002').className), null, 8000);
  console.log('    when one comes back to the window: ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  step('coming back to the window shows it at once', Date.now() - t0 < 3000 && /#41 waits to be checked/.test((await line('T-002')).now), await line('T-002'));

  console.log('\n3. since you last looked');
  await delay(1200); await K.pressSel(page, '.rail-btn', 'Home'); await until('Home', () => !document.querySelector('.ap-page'));
  report([{ id: 'T-002', state: 'in-progress' }], 'Something was missing');
  await goAll();
  const from = await line('T-002'); await delay(2400); const to = await line('T-002');
  step('it stands where it was last seen, then glides to where it is', from.at === 2 && from.x === 67 && to.at === 1 && to.x === 33, [from, to]);
  step('said in one line', await page.evaluate(() => /^1 step since you last looked, /.test(document.querySelector('.ap-sec-end').innerText)), await page.evaluate(() => (document.querySelector('.ap-sec-end') || {}).innerText));
  await K.pressSel(page, '#ap-replay'); await delay(200);
  step('Show again shows it again', (await line('T-002')).x > 33, await line('T-002'));
  await delay(2000); await K.pressSel(page, '.rail-btn', 'Home'); await delay(500); await goAll(); await delay(300);
  step('once: the next opening is quiet', !(await page.evaluate(() => !!document.querySelector('#ap-replay'))) && (await line('T-002')).x === 33);

  console.log('\n4. every press');
  const SEL = '.ap-page button:not([disabled])'; const bad = []; const n = await page.evaluate((q) => document.querySelectorAll(q).length, SEL);
  const face = () => page.evaluate(() => [document.querySelector('#view-root h1')?.textContent, document.querySelector('.kit-drawer-title')?.textContent, (document.querySelector('#setup-dock') || {}).innerText?.length, document.querySelectorAll('.ap-project').length, document.querySelector('.ap-page')?.innerText].join('|'));
  for (let i = 0; i < n; i++) {
    const p = await page.evaluate((q, k) => { const x = document.querySelectorAll(q)[k]; if (!x) return null; x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); const at = [r.left + Math.min(20, r.width / 2), r.top + r.height / 2]; const e = document.elementFromPoint(...at); return { x: at[0], y: at[1], ok: !!e && x.contains(e), id: x.id }; }, SEL, i);
    if (!p) continue;
    if (!p.ok) { bad.push('covered ' + p.id); continue; }
    const was = await face(); await K.pressPoint(page, p.x, p.y); await K.settled(page); await delay(250);
    if (was === await face() && p.id !== 'ap-needs') bad.push('dead ' + p.id);
    if (p.id === 'ap-needs') { if (!(await page.evaluate(() => document.activeElement && !!document.activeElement.closest('.ap-task')))) bad.push('ap-needs does not lead to the task'); }
    await K.key(page, 'Escape'); await until('the drawer to close', () => !document.querySelector('.kit-drawer-title'), null, 5000); await delay(150);
    await page.evaluate(() => { const c = document.querySelector('#setup-dock [aria-label*="lose"]'); if (c && c.offsetParent) c.click(); });
    if (!(await page.evaluate(() => !!document.querySelector('.ap-page')))) { await K.pressSel(page, '#mem-all-projects'); await until('the page', () => !!document.querySelector('.ap-task')); await delay(250); }
  }
  step(n + ' presses, each leads somewhere', n > 12 && !bad.length, bad);
  await page.evaluate(() => { document.getElementById('ap-projects-exhibit-site-T-001-act').scrollIntoView({ block: 'center' }); });
  await K.pressSel(page, '#ap-projects-exhibit-site-T-001-act'); await until('the task', () => !!document.querySelector('.kit-drawer-title'));
  step('Answer opens the task at its question', /May I test on the real kiosk/.test(await page.evaluate(() => document.querySelector('.kit-drawer').innerText)));
  await shot('2-task'); await K.key(page, 'Escape'); await delay(400);
  step('focus comes back to the press', await page.evaluate(() => document.activeElement.id === 'ap-projects-exhibit-site-T-001-act'), await page.evaluate(() => document.activeElement.id));

  console.log('\n5. what it costs');
  const git0 = (await (await fetch(O + '/api/diagnostics/spawns')).json()); reads.length = 0;
  await delay(61000);
  const git1 = (await (await fetch(O + '/api/diagnostics/spawns')).json());
  step('one reading a minute at most', reads.length <= 2, reads.length);
  step('no git for it', JSON.stringify(git0.total ?? git0.git) === JSON.stringify(git1.total ?? git1.git), [git0, git1]);
  step('nothing moves while nothing happens', await page.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.ap-page') && a.effect.getTiming().iterations === Infinity).length) === 0);

  console.log('\n6. widths, motion, Simple');
  for (const w of [375, 900, 1440]) { await size(w); await delay(350); step('no sideways scroll at ' + w + ' px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.ap-page .ap-card')].every((c) => c.getBoundingClientRect().right <= innerWidth + 0.5)), await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])); await shot('3-' + w); }
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  report([{ id: 'T-002', state: 'in-review', pr: '#41' }], 'Again ready'); await delay(2100); await come();
  await until('the sign at Checked', () => /is-at-2/.test(document.getElementById('ap-projects-exhibit-site-T-002').className), null, 8000);
  step('reduced motion: it stands at its new stop at once', (await line('T-002')).x === 67, await line('T-002'));

  // v4.25.0: a project's page stopped at 900 px while All projects took the shell's whole column (1,144 px).
  const WIDTHS = [900, 1280, 1440, 1728, 2000, 2560];
  const widths = async () => { const out = []; for (const w of WIDTHS) { await size(w); await delay(300); out.push(await page.evaluate(() => { const r = document.querySelector('#view-root .ap-page, #view-root .prj-page').getBoundingClientRect(); const m = document.querySelector('#main'); return [Math.round(r.width), Math.round(r.left), m.scrollWidth > m.clientWidth || document.documentElement.scrollWidth > innerWidth ? 'sideways' : '']; })); } await size(1440); await delay(300); return JSON.stringify(out); };
  const allWide = await widths();
  await K.pressSel(page, '#sidebar .cur-sb-row', 'exhibit-site'); await until('the project', () => !!document.querySelector('.prj-page [role="tab"]')); await K.settled(page);
  for (const t of ['andoffs', 'Agents', 'What they read']) { await K.pressSel(page, '#main [role="tab"]', t); await K.settled(page); const got = await widths(); step('a project is as wide as All projects, 900 to 2560 px, no sideways scroll: ' + t.replace(/^a/, 'Ha'), got === allWide && !/sideways/.test(got), { all: allWide, got }); await size(2000); await delay(300); await shot('4-project-' + t.replace(/\W/g, '')); }
  await K.setUiDetail(page, false); await page.evaluate(() => localStorage.setItem('curator-next-pro', 'off')); await K.goto(page, O + '/next/'); await K.settled(page); reads.length = 0;
  await K.pressSel(page, '.rail-btn', 'Agents'); await K.settled(page); await delay(800);
  step('Simple opens a project as before and never asks', reads.length === 0 && await page.evaluate(() => !document.querySelector('.ap-page') && !document.querySelector('#mem-all-projects') && !!document.querySelector('.prj-page')));
  { const got = await widths(); step('… and in Simple', got === allWide, { all: allWide, got }); }
  const errs = page.events.filter((e) => e.kind === 'console-error' || e.kind === 'exception' || e.kind === 'api-fail');
  step('no error on the page', errs.length === 0, errs.slice(0, 4));
  if (/\[all-projects\]/.test(log)) step('the server logged no failure', false, log.slice(-400));
} catch (e) { failed++; console.log('  ✗ ' + (e && e.stack)); } finally {
  try { if (b) await b.close(); } catch { /* gone */ }
  child.kill('SIGTERM'); await delay(400); child.kill('SIGKILL');
  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
