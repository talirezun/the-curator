#!/usr/bin/env node
/**
 * e2e-still-list.mjs — A ROW STAYS WHERE IT IS WHILE SOMEBODY IS ABOUT TO PRESS IT (v4.27.0), in a real browser (LIVE_LOCAL).
 *
 * The project list of Agents' brain puts the projects that need the person first, and what needs them arrives in several
 * answers after the page opened: in the first quarter second the rows changed places twice, and a press aimed at one
 * project opened its neighbour. Each opening here is a fresh world for the page (a new load, nothing kept), the answers
 * come late on purpose, and the processor is slowed. Every press is a real pointer press at the place where the row stood
 * when it was first seen.
 *
 *   · aimed at a row the moment it can be pressed, pressed 0 to 900 ms later: the project that opens is the one aimed at
 *   · the hand over the list: no row changes places, whatever arrives; the sign of a need is there at once
 *   · the hand gone: the project that needs the person is first, by itself
 *   · a project renamed from the list, by the keyboard: its new name stands there at once (a person's own press never waits)
 *   · Home: a question that arrives while the hand is over Needs you moves no row; it is counted at once, and there when the hand has gone
 *
 *   node scripts/e2e-still-list.mjs [--repo <checkout>] [--shots <dir>]     (--repo: the same walk against another version)
 */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? path.resolve(args[args.indexOf(n) + 1]) : null);
const REPO = opt('--repo') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = opt('--shots'); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); } return !!ok; };
if (!findBrowser()) { console.log('⊘ e2e-still-list: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-still-'));
const dirs = Object.fromEntries(['home', 'userdata', 'domains'].map((n) => [n, path.join(base, n)]));
for (const d of Object.values(dirs)) mkdirSync(d);
const HOME = process.env.HOME;
Object.assign(process.env, { HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.userdata, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_NO_OPEN: '1' });
const D = 'workshop';
mkdirSync(path.join(dirs.domains, D, 'wiki'), { recursive: true });
writeFileSync(path.join(dirs.domains, D, 'CLAUDE.md'), '# Domain: Workshop\n');
writeFileSync(path.join(dirs.domains, D, 'wiki', 'index.md'), '# Index\n');
const WS = await import(pathToFileURL(path.join(REPO, 'src/brain/working-state.js')).href);
const M = WS.machineId(); const cc = `claude-code/${M}`; const ag = `antigravity/${M}`;
const save = (project, scope, harness) => WS.saveWorkingState(D, { project, scope, harness, headline: 'Read the plan', nowState: 'Read.', nextSteps: ['Go on'] });
// Two projects with a merge that waits, saved first (so they stand last), and three that need nothing.
for (const p of ['needs-one', 'needs-two']) {
  await WS.createProject(D, p, {}); await save(p, 'antigravity', 'Antigravity'); await save(p, 'claude-code', 'Claude Code');
  await WS.setOrchestration(D, p, { on: true, orchestrator: cc, excluded: [], expect: 0 });
  const s = await WS.saveSpec(D, p, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 0, text: `# Spec\n\n## Goal\n\nShip.\n\n## Tasks\n\n- [ ] T-001 Contact form | status: in-review | by: ${ag} | pr: #12 | merge: you\n` });
  step('the plan of ' + p + ' was written by the store', s && s.ok !== false, JSON.stringify(s).slice(0, 500));
}
await delay(1100);
for (const p of ['quiet-one', 'quiet-two', 'quiet-three']) { await WS.createProject(D, p, {}); await save(p, 'claude-code', 'Claude Code'); await delay(20); }

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_TEST_INSTALL_HOME: dirs.home, CURATOR_TEST_SETUP_HOME: dirs.home, DOTENV_CONFIG_PATH: path.join(base, 'no.env') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
try {
  process.env.HOME = HOME;
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  // The answers that say what needs the person come late, each by its own time; a question can be added to GET /api/needs;
  // and every order the list ever stood in is written down, frame by frame.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = window.fetch; const late = JSON.parse(localStorage.getItem('t-late') || '{}'); window.__question = false; window.__orders = [];
    window.fetch = async (u, o) => { const url = String((u && u.url) || u); const k = Object.keys(late).find((x) => new URL(url, location.href).pathname === x); if (k) await new Promise((r) => setTimeout(r, late[k]));
      // Setup's own needs (no folder, no agent connected) would mark all five alike: here only the two merges need the person.
      if (/^\\/api\\/setup\\/(connect\\/overview|projects\\/.*\\/last)/.test(new URL(url, location.href).pathname)) return new Response('{}', { status: 503 });
      const res = await real(u, o); if (/needs-summary$/.test(url)) { const j = await res.json(); (j.projects || []).forEach((p) => { p.needs = []; }); return new Response(JSON.stringify(j), { status: 200 }); }
      if (!window.__question || !/^\\/api\\/needs(\\?|$)/.test(url)) return res; const j = await res.json(); if (Array.isArray(j.rows)) j.rows.push({ kind: 'asks', key: 'asks:workshop/quiet-one:T-009', level: 'amber', title: 'T-009 waits for your answer', detail: 'quiet-one', domain: 'workshop', project: 'quiet-one', task: 'T-009', ids: ['T-009'], since: null, url: 'https://github.com/example/x/pull/9', pr: 9, q: '', fix: { kind: 'asks', label: 'Open #9', target: {} } }); return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
    const look = () => { const rows = [...document.querySelectorAll('#sidebar [data-mem-project]')].map((r) => r.getAttribute('data-mem-project')).join(' '); if (rows && window.__orders[window.__orders.length - 1] !== rows) window.__orders.push(rows); requestAnimationFrame(look); }; requestAnimationFrame(look); })();` });
  const until = async (label, fn, arg, ms = 25000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(15); } };
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const rowsAt = () => page.evaluate(() => [...document.querySelectorAll('#sidebar [data-mem-project]')].map((r) => { const b = r.getBoundingClientRect(); return { p: r.getAttribute('data-mem-project'), x: b.left + 60, y: b.top + b.height / 2, need: !!r.querySelector('.kit-mk-needs-you, [data-state="needs-you"]') }; }));
  const orders = () => page.evaluate(() => window.__orders);
  const open = async (view, late) => {
    await move(900, 700);
    await page.evaluate((v, l) => { localStorage.setItem('curator-next-view', v); localStorage.setItem('t-late', JSON.stringify(l)); }, view, late);
    await page.navigate(origin);
  };
  const LATE = { '/api/memory/projects/needs-summary': 200, '/api/needs': 350 };
  // The two that need the person stand before every other; the open project (the newest one) may find a need of its own on its page.
  const needyFirst = (l) => /^(quiet-\w+ )?needs-two needs-one /.test(l + ' ');

  await page.setViewport(1440, 1000, 1);
  await page.navigate(origin); await until('the app', () => !!window.__curatorBooted, null, 40000);
  await page.evaluate(async () => { localStorage.clear(); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  const told = await page.evaluate(async () => (await (await fetch('/api/needs')).json()));
  step('the server says that two projects need the person', Array.isArray(told.rows) && new Set(told.rows.map((r) => r.project)).size === 2, JSON.stringify(told));
  await page.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // ── aimed at a row, pressed a little later ──
  const wrong = []; let aimed = 0;
  for (const wait of [0, 80, 160, 250, 350, 450, 600, 900]) {
    await open('memory', LATE);
    const rows = await until('the first row', () => { const l = [...document.querySelectorAll('#sidebar [data-mem-project]')]; return l.length >= 5 ? l.map((r) => { const b = r.getBoundingClientRect(); return { p: r.getAttribute('data-mem-project'), x: b.left + 60, y: b.top + b.height / 2, on: r.getAttribute('aria-current') === 'true' }; }) : null; }, null, 60000);
    const aim = rows.find((r) => !r.on);
    if (wait) await delay(wait);
    await page.click(aim.x, aim.y); aimed++;
    await until('a project', () => { const t = document.querySelector('.prj-page .kit-op-title'); return !!t && !!t.textContent; }, null, 60000); await delay(1200);
    const got = await page.evaluate(() => (document.querySelector('#sidebar [data-mem-project][aria-current="true"]') || { getAttribute() {} }).getAttribute('data-mem-project'));
    if (got !== aim.p) wrong.push(`${wait} ms: aimed at ${aim.p}, opened ${got}`);
  }
  step(`${aimed} fresh openings, each row pressed where it stood: the project aimed at opened every time`, wrong.length === 0, wrong.join(' · '));

  // ── the hand rests on the list ──
  await open('memory', { ...LATE, '/api/memory/projects/needs-summary': 700, '/api/needs': 700 });
  const first = await until('the rows', () => { const l = document.querySelectorAll('#sidebar [data-mem-project]'); return l.length >= 5 ? [...l].map((r) => r.getAttribute('data-mem-project')).join(' ') : null; }, null, 60000);
  const spot = (await rowsAt())[2]; await move(spot.x, spot.y);
  await until('the sign of a need', () => { const r = document.querySelector('#sidebar [data-mem-project="needs-one"]'); return r && /needs-you/.test(r.parentElement.outerHTML); }, null, 60000);
  await delay(4000);
  const held = (await rowsAt()).map((r) => r.p).join(' ');
  step('the hand on the list, everything arrived: no row has moved, and the sign is on its row', held === first && !needyFirst(first), JSON.stringify([first, held, await orders(), await page.evaluate(() => [...document.querySelectorAll('#sidebar .cur-sb-pair')].map((r) => r.innerText.replace(/\s+/g, ' ')))]));
  if (SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, 'still-list-hand-on.png'), Buffer.from(data, 'base64')); }
  await move(900, 700);
  await until('the needy ones first', () => /^(quiet-\w+ )?needs-two needs-one /.test([...document.querySelectorAll('#sidebar [data-mem-project]')].map((r) => r.getAttribute('data-mem-project')).join(' ')), null, 8000).catch(() => null);
  const after = (await rowsAt()).map((r) => r.p).join(' ');
  step('the hand gone: the projects that need the person are first, by themselves', needyFirst(after) && after.split(' ').length === 5, after + ' ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#sidebar .cur-sb-pair')].map((r) => r.innerText.replace(/\s+/g, ' ') + '|' + [...r.querySelectorAll('[data-state], .kit-mk')].map((x) => x.className + ':' + (x.dataset.said || x.textContent)).join(',')))));
  if (SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, 'still-list-hand-gone.png'), Buffer.from(data, 'base64')); }

  // ── nobody touches it: right from the start when the answer is quick, else one change ──
  await open('memory', { '/api/needs': 60 }); await until('the rows', () => document.querySelectorAll('#sidebar [data-mem-project]').length >= 5, null, 60000); await delay(4500);
  const quick = await orders();
  step('nobody touches it: the needy ones end first, after one change at most', needyFirst(quick[quick.length - 1]) && quick.length <= 2, JSON.stringify(quick));

  // ── a project that is not open is renamed from the list, by the keyboard: the focus comes back into the list ──
  const menu = '[data-prj-menu-project="quiet-two"][id^="pm-list"]';
  const shut = await page.evaluate(() => document.querySelector('#sidebar [data-mem-project="quiet-two"]').getAttribute('aria-current') !== 'true');
  const at = await page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, menu);
  await move(at.x, at.y); await delay(300); await page.click(at.x, at.y);
  const opt = await until('Rename…', () => { const o = document.querySelector('[role="option"][data-lb-value="rename"]'); if (!o) return null; const b = o.getBoundingClientRect(); return b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; });
  await page.click(opt.x, opt.y); await until('the new name', () => document.activeElement && document.activeElement.id === 'pa-name' && !document.getElementById('pa-name').disabled); await delay(600);
  await page.evaluate(() => document.getElementById('pa-name').select()); await page.send('Input.insertText', { text: 'quiet-new' }); await delay(200);
  await move(900, 700);
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  await until('the old name to go', () => !document.querySelector('#sidebar [data-mem-project="quiet-two"]'), null, 20000); await delay(1000);
  const named = (await rowsAt()).map((r) => r.p).join(' ');
  step('a project that is not open, renamed by the person: its new name is in the list at once', shut && / quiet-new( |$)/.test(' ' + named) && named.split(' ').length === 5, named + ' · focus: ' + await page.evaluate(() => document.activeElement && document.activeElement.id));
  await move(900, 700);

  // ── back on the page a second time: its order stands from the first frame ──
  await page.evaluate(() => { document.querySelector('[data-view="domains"]').click(); }); await delay(1500); await page.evaluate(() => { window.__orders = []; document.querySelector('[data-view="memory"]').click(); }); await until('the rows again', () => document.querySelectorAll('#sidebar [data-mem-project]').length >= 5, null, 60000); await delay(1500);
  const again = await orders(); step('back on the page: the needy ones are first from the first frame', again.length === 1 && needyFirst(again[0]), JSON.stringify(again));

  // ── Home ──
  await open('home', {}); await until('Home', () => document.querySelectorAll('.hn-list > .hn-need').length >= 1, null, 60000); await delay(3500);
  const need = () => page.evaluate(() => [...document.querySelectorAll('.hn-list > .hn-need')].map((n) => { const b = n.getBoundingClientRect(); return { key: n.dataset.need, x: b.left + b.width / 2, y: b.top + b.height / 2 }; }));
  const n0 = await need(); await move(n0[0].x, n0[0].y);
  // The needs are read again as after an answer of GitHub or a save that came in; nobody pressed anything.
  await page.evaluate(() => { window.__question = true; });
  await WS.saveWorkingState(D, { project: 'quiet-one', scope: 'claude-code', harness: 'Claude Code', headline: 'Asked something', nowState: 'Asked.', nextSteps: ['Wait'] });
  appendFileSync(path.join(dirs.userdata, '.mcp-usage.jsonl'), JSON.stringify({ ts: new Date().toISOString(), tool: 'save_working_state', domain: D, ok: true, refused: false, ms: 9, project: 'quiet-one', sid: 'e2e0000still1' }) + '\n');
  await page.evaluate(() => { performance.clearResourceTimings(); document.dispatchEvent(new Event('visibilitychange')); });
  await until('the read of the needs', () => performance.getEntriesByType('resource').some((e) => /\/api\/needs$/.test(e.name)), null, 30000); await delay(1500);
  const n1 = await need();
  step('Home, the hand over Needs you: a question that arrives moves no row', JSON.stringify(n0) === JSON.stringify(n1), JSON.stringify([n0, n1]));
  await move(1300, 980);
  const came = await until('the question', () => { const l = [...document.querySelectorAll('.hn-list > .hn-need')]; return l.length && /T-009 waits for your answer/.test(l[0].textContent); }, null, 8000).catch(() => false);
  step('Home, the hand gone: the question is there, first', came === true, JSON.stringify(await need()));
} catch (err) {
  step('the walk ran to its end', false, err && err.stack);
  console.log(log.split('\n').slice(-15).join('\n'));
} finally {
  if (conn) { try { await conn.close(); } catch { /* gone */ } }
  if (browser) { try { await browser.close(); } catch { /* gone */ } }
  child.kill('SIGKILL');
  try { rmSync(base, { recursive: true, force: true }); } catch { /* the system clears it */ }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
