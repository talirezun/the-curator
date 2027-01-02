#!/usr/bin/env node
/**
 * e2e-projects.mjs — A PROJECT IS ONE PAGE (v4.23.0, picture 3 of 2026-12-22), driven in a real browser (LIVE_LOCAL).
 *
 * The app on a free port over an invented world of its own (its own HOME, user data and knowledge folder), written by the
 * real store: a project with a plan and an agent's question, one without a plan, one with no save yet, one with a dozen
 * agents. Every press is a real pointer press at coordinates (hit-tested), every key a CDP key event.
 *
 *   · the order of the page, one primary, no tab, no time line; what needs the person, in the agent's own words
 *   · the last handoff as text; every save, one save; the whole handoff; delete behind its confirm
 *   · the goal's progress: a press per task, the arrow keys inside it; a box opens the same task; Earlier and back
 *   · the tiles and the two lines at the foot, each with its panel; Esc gives the focus back to what was pressed
 *   · an agent saves while the page is open: the page follows, nothing above moves, a panel stays open
 *   · Copy "continue" answers on the button; Setup for this project opens beside the page
 *   · the list: search, counts and "more" from 12 projects on
 *   · an address that names a tab of before lands on its content; the Pro switch changes nothing here
 *   · 1440, 900 and 375 px, light and dark: nothing is cut off sideways
 *
 *   node scripts/e2e-projects.mjs [--shots <dir>]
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
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); } return !!ok; };
if (!findBrowser()) { console.log('⊘ e2e-projects: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

// ── the invented world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-projects-'));
const dirs = Object.fromEntries(['home', 'userdata', 'domains'].map((n) => [n, path.join(base, n)]));
for (const d of Object.values(dirs)) mkdirSync(d);
const HOME = process.env.HOME;
Object.assign(process.env, { HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.userdata, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_NO_OPEN: '1' });
const D = 'early-computing';
for (const [slug, name] of [[D, 'Early Computing'], ['night-sky', 'Night Sky']]) {
  mkdirSync(path.join(dirs.domains, slug, 'wiki'), { recursive: true });
  writeFileSync(path.join(dirs.domains, slug, 'CLAUDE.md'), '# Domain: ' + name + '\n');
  writeFileSync(path.join(dirs.domains, slug, 'wiki', 'index.md'), '# Index\n');
}
// An invented computer: no name of the real one in a file or on a picture.
const NAMED = "import os from 'node:os'; import { syncBuiltinESMExports } from 'node:module'; os.hostname = () => 'studio-mac.local'; syncBuiltinESMExports();";
os.hostname = () => 'studio-mac.local';
syncBuiltinESMExports();
writeFileSync(path.join(dirs.userdata, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
const WS = await import('../src/brain/working-state.js');
const MACHINE = WS.machineId();
const save = (project, scope, harness, headline, o = {}) => WS.saveWorkingState(D, { project, scope, harness, headline, nowState: o.now || headline + '.', nextSteps: o.next || ['Go on'], ...(o.tasks ? { tasks: o.tasks } : {}) });
const P = 'exhibit-site';
await WS.createProject(D, P, {});
await WS.saveProjectBriefText(D, P, '# exhibit-site\n\n## Goal\n\nThe site of the exhibition.\n');
await WS.saveFoundation(D, P, { slug: 'architecture.md', role: 'architecture', title: 'Architecture', text: '# Architecture\n\n' + 'The site is one page.\n'.repeat(20), readFirst: true });
await WS.saveFoundation(D, P, { slug: 'captions.md', role: 'conventions', title: 'Captions', text: '# Captions\n\nShort ones.\n' });
await save(P, 'antigravity', 'Antigravity', 'Read the plan');
await save(P, 'codex', 'Codex', 'Read the plan');
await save(P, 'claude-code', 'Claude Code', 'Before the plan: the opening hours, the captions for all eleven machines and the test on the real kiosk are listed, nothing is decided yet');
await WS.setOrchestration(D, P, { on: true, orchestrator: `claude-code/${MACHINE}`, excluded: [], expect: 0 });
const PLAN = (goal) => `# Spec: Exhibit site\n\n## Goal\n\n${goal}\n\n## Decisions\n\n- One page.\n\n## Tasks\n\n- [ ] T-001 Offline test on the kiosk | status: todo | by: antigravity/${MACHINE}\n- [ ] T-002 Captions for the eleven machines | status: todo | by: codex/${MACHINE}\n- [ ] T-003 Large type for the wall panel | status: todo | by: antigravity/${MACHINE}\n- [ ] T-004 Opening hours page | status: todo | by: codex/${MACHINE}\n- [x] T-005 Site map | status: merged | by: codex/${MACHINE}\n`;
const GOAL = 'The exhibit site runs on the kiosk without the internet for the opening week.';
const s1 = await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 0, text: PLAN('A first goal.') });
await delay(1100);
const s2 = await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 1, text: PLAN(GOAL) });
const s3 = await save(P, 'antigravity', 'Antigravity', 'The kiosk test waits', { tasks: [{ id: 'T-001', state: 'blocked', note: 'May I test on the real kiosk on Thursday?' }] });
await save(P, 'codex', 'Codex', 'Captions for four machines', { tasks: [{ id: 'T-002', state: 'in-progress' }] });
await delay(1100);
await save(P, 'claude-code', 'Claude Code', 'The plan for the opening week is ready', { now: 'The plan for the opening week is ready. The site loads from the kiosk’s own copy when the cable is out. Captions for four of the eleven machines are written.', next: ['captions for the other seven, then the opening hours page', 'ask about the printer'] });
await WS.createProject(D, 'engine-sim', {});
await save('engine-sim', 'claude-code', 'Claude Code', 'The mill turns');
await WS.createProject(D, 'lecture-series', {});
await WS.createProject(D, 'dozen', {});
for (let i = 1; i <= 12; i++) { if (i === 12) await delay(1100); await save('dozen', 'agent-' + i, ['Claude Code', 'Codex', 'Antigravity', 'Cursor'][i % 4], 'Part ' + i + ' is done'); }

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_TEST_INSTALL_HOME: dirs.home, CURATOR_TEST_SETUP_HOME: dirs.home, DOTENV_CONFIG_PATH: path.join(base, 'no.env') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, '--import', 'data:text/javascript,' + encodeURIComponent(NAMED), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
try {
  step('the world was written by the store', [s1, s2, s3].every((x) => x && x.ok !== false), JSON.stringify([s1, s2, s3]).slice(0, 600));
  process.env.HOME = HOME;   // the server keeps the throwaway one; the browser does not start under it
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 20000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };
  const press = async (sel) => {
    await until(sel, (x) => !!document.querySelector(x), sel);
    const at = () => page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const x0 = r.left + r.width / 2; const y0 = r.top + r.height / 2; const h = document.elementFromPoint(x0, y0); return { x: x0, y: y0, ok: !!h && (h === el || el.contains(h)), hit: h ? h.tagName + '#' + h.id + '.' + h.className : '' }; }, sel);
    let last = null; let p = null;
    for (let i = 0; i < 40; i++) { p = await at(); if (p && last && p.ok && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await page.click(p.x, p.y); return; } last = p; await delay(60); }
    throw new Error('press refused (covered, missing or moving): ' + sel + ' ' + JSON.stringify(p));
  };
  const key = async (k, code, n) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: n }); };
  const panel = () => page.evaluate(() => { const r = document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'); return r ? { title: (r.querySelector('#kit-drawer-title') || {}).textContent || '', text: r.textContent } : null; });
  const opened = (want) => until('the panel "' + want + '"', (t) => { const r = document.querySelector('#reader-root .reader-scrim:not(.reader-closing) #kit-drawer-title'); return !!r && r.textContent.includes(t); }, want);
  const esc = async () => { await key('Escape', 'Escape', 27); await until('the panel to close', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)')); await delay(60); };
  const focus = () => page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.className : 'body'));
  const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast').forEach((t) => { t.style.display = 'none'; })); await delay(350); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  // The lines of Who builds what, measured: each one starts at the plan's box and ends at its own builder's box. The
  // plan's box is taken as the page shows it (what stands left of the lines), never by a class the drawing code asks for.
  const flow = () => page.evaluate(() => [...document.querySelectorAll('.prj-page .kit-ho-main')].filter((m) => m.querySelector('[data-pn-flow]')).map((m) => {
    const svg = m.querySelector('[data-pn-flow]'); const lane = svg.parentElement;
    const shown = getComputedStyle(lane).display !== 'none';
    const at = (el) => el.getBoundingClientRect();
    const plan = [...m.children].find((c) => c !== lane && !c.querySelector('.lv-b') && c.getClientRects().length);
    const boxes = [...m.querySelectorAll('.lv-b')];
    const paths = [...svg.querySelectorAll('path')];
    const pt = (path, l) => { const p = path.getPointAtLength(l); const t = path.getScreenCTM(); return { x: p.x * t.a + t.e, y: p.y * t.d + t.f }; };
    const bad = !shown ? [] : paths.map((path, i) => {
      const a = pt(path, 0); const z = pt(path, path.getTotalLength()); const p = at(plan); const b = boxes[i] && at(boxes[i]);
      const from = Math.abs(a.x - p.right) <= 6 && a.y > p.top && a.y < p.bottom;
      const to = !!b && Math.abs(z.x - b.left) <= 2 && Math.abs(z.y - (b.top + b.height / 2)) <= 2;
      return from && to ? null : { i, a, z, plan: [p.right, p.top, p.bottom], box: b && [b.left, b.top, b.height] };
    }).filter(Boolean);
    return { shown, paths: paths.length, boxes: boxes.length, k: paths.map((x) => x.dataset.k), bad, moving: svg.getAnimations({ subtree: true }).length };
  })[0] || null);
  const drawn = async (name, n = 2, want) => {
    let r = null;
    for (let i = 0; i < 30; i++) { r = await flow(); if (r && r.shown && r.paths === n && r.boxes === n && !r.bad.length) break; await delay(100); }
    return step(name, !!r && r.shown && r.paths === n && r.boxes === n && r.bad.length === 0 && r.moving === 0 && (!want || [...r.k].sort().join() === want), JSON.stringify(r));
  };
  const heads = () => page.evaluate(() => [...document.querySelectorAll('.prj-page h2')].map((h) => h.childNodes[0].textContent.trim()));
  const own = async () => (await heads()).filter((h) => h !== 'Needs you').join(' · ');
  const sideways = () => page.evaluate(() => { const m = document.getElementById('main'); const edge = m.getBoundingClientRect().right + 1; const out = [...document.querySelectorAll('.prj-page *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > edge && !e.closest('.visually-hidden, svg'); }).slice(0, 3).map((e) => e.className); return { wide: m.scrollWidth - m.clientWidth, out }; });
  const theme = async (t) => { await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] }); await page.evaluate((v) => { localStorage.setItem('curator-next-theme', v); document.documentElement.setAttribute('data-theme', v); }, t); };
  // What stands outside the room a panel gives its content, and the most lines one save's headline takes.
  const panelFit = () => page.evaluate(() => {
    const p = document.querySelector('#reader-root .reader-panel'); const box = p.querySelector('.kit-drawer-scroll'); const cs = getComputedStyle(box); const br = box.getBoundingClientRect();
    // The room the panel gives its content: a table that ran into the padding (604 of 541 px) made nothing scroll.
    const edge = { left: br.left + parseFloat(cs.paddingLeft), right: br.left + box.clientWidth - parseFloat(cs.paddingRight) };
    const own = (e) => { for (let x = e.parentElement; x && x !== box; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX)) return true; return false; };
    const out = [...box.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > edge.right + 1 || b.left < edge.left - 1) && !e.closest('.visually-hidden, svg') && !own(e); }).slice(0, 3).map((e) => e.className || e.tagName);
    const lines = Math.max(0, ...[...box.querySelectorAll('[data-prj-saves] .kit-row-title')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size; }));
    return { over: box.scrollWidth - box.clientWidth, out, lines, of: Math.round(edge.right - edge.left) };
  });
  const settled = () => until('the page at rest', () => !!document.querySelector('.prj-page .rd-tile') && !document.querySelector('.prj-page [aria-busy="true"]') && !/checking…|measuring…/.test((document.querySelector('.prj-foot') || { textContent: 'checking…' }).textContent), null, 40000);
  const open = async (project) => { await press('[data-mem-project="' + project + '"]'); await until(project, (p) => (document.querySelector('.prj-page .kit-op-title') || {}).textContent === p, project); await settled(); };

  await page.setViewport(1440, 1000, 1);
  await page.navigate(origin + '/api/version');
  await page.evaluate((d, p) => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'light'); localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-projects-tab-v1', 'kit');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: p })); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, D, P);
  await theme('light');
  await page.navigate(origin);
  await until('the project', () => !!window.__curatorBooted && !!document.querySelector('.prj-page .lv-goal'), null, 40000);
  await settled();

  // ── the page ─────────────────────────────────────────────────────────────
  step('the order: Needs you, Who builds what, The last handoff, What they know (a tab remembered from before changes nothing)', (await heads()).join(' · ') === 'Needs you · Who builds what · The last handoff · What they know at the start', (await heads()).join(' · '));
  const seen = await page.evaluate(() => { const p = document.querySelector('.prj-page'); return { tabs: p.querySelectorAll('[role="tab"]').length, viz: p.querySelectorAll('[data-viz]').length, primary: [...document.querySelectorAll('#sidebar .btn-primary, #view-root .btn-primary')].filter((b) => b.offsetParent).map((b) => b.id),
    boxes: [...p.querySelectorAll('.lv-b strong')].map((x) => x.textContent), text: p.textContent.replace(/\s+/g, ' '), lines: document.querySelectorAll('[data-pn-flow] path').length }; });
  step('no tab, no time line, one primary: the answer the agent waits for', seen.tabs === 0 && seen.viz === 0 && seen.primary.length === 1 && seen.primary[0] === 'prj-task-fix-T-001', JSON.stringify(seen.primary));
  step('the question in the agent’s own words', /“May I test on the real kiosk on Thursday\?”/.test(seen.text) && /is blocked and waits for your answer\./.test(seen.text), seen.text.slice(0, 600));
  step('one box per agent that builds, a line to each', seen.boxes.length === 2 && new Set(seen.boxes).size === 2 && seen.lines === 2, JSON.stringify([seen.boxes, seen.lines]));
  step('the last handoff as text, with what comes next', /The site loads from the kiosk’s own copy when the cable is out\./.test(seen.text) && /Next: captions for the other seven, then the opening hours page/.test(seen.text) && /and 1 more/.test(seen.text));
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.rd-tile strong')].map((x) => x.textContent).join());
  step('the tiles: Brief, Plan, documents, domains, Add', tiles === 'Brief,Plan,2 documents,1 domain,Add', tiles);
  step('no word of Pro', !/More in Pro|Turn on Pro/.test(seen.text));
  await shot('plan-1440-light');
  await drawn('Simple: two lines, each from the plan to its builder');

  // ── each door opens its panel, and Esc gives the focus back ──────────────
  const doors = [['#mem-ws-active', 'The plan for the opening week is ready'], ['#prj-history-open', 'Today'], ['#prj-goal', 'The plan'], ['#prj-open-agents', 'Which agent can continue here'], ['#prj-open-reading', 'How much they read'],
    ['#rd-row-brief', 'Brief'], ['#rd-row-plan', 'The plan · version 2'], ['#rd-row-documents', 'oundation'], ['#rd-row-brains', 'rain'], ['#rd-row-add', 'Add']];
  for (const [sel, title] of doors) {
    await press(sel); await opened(title);
    if (['#prj-history-open', '#prj-open-agents', '#prj-open-reading'].includes(sel)) { await delay(500); await shot('panel-' + sel.slice(5)); }
    await esc();
    step(sel + ' opens “' + title + '”; Esc gives the focus back', '#' + (await focus()) === sel, await focus());
  }
  await press('#rd-row-add'); await opened('Add'); await press('#rd-doc-add'); await opened('Add a document'); await esc();
  step('Add leads to a document', (await focus()) !== 'body', await focus());
  await press('#rd-row-add'); await opened('Add'); await press('#rd-brain-add'); await opened('Add a brain'); await esc();
  step('…and to a brain', (await focus()) !== 'body', await focus());

  // ── the tasks ────────────────────────────────────────────────────────────
  await press('.lv-b[data-pn-open="T-002"] .lv-t'); await opened('T-002');
  step('a press on an agent’s box opens its task', /Captions for the eleven machines/.test((await panel()).title));
  await esc();
  step('…and the focus stands on the task’s own press', (await focus()) === 'prj-task-T-002', await focus());
  await key('Home', 'Home', 36); const f0 = await focus(); await key('ArrowRight', 'ArrowRight', 39); const f1 = await focus(); await key('End', 'End', 35); const f2 = await focus();
  step('the arrow keys go through the tasks', f0 === 'prj-task-T-005' && f1 === 'prj-task-T-001' && /^prj-task-T-00[34]$/.test(f2), [f0, f1, f2].join());
  await press('#prj-earlier');
  await until('the earlier board', () => /You are looking at|No earlier/.test((document.querySelector('.pn-band') || {}).textContent || ''));
  step('Earlier shows that moment alone', (await heads()).join() === 'Who builds what' && !(await page.evaluate(() => !!document.querySelector('.kit-home-needs, .rd-tile'))), (await heads()).join());
  await shot('earlier-1440');
  await press('#prj-now'); await settled();
  step('Back to now brings the page back, focus on Earlier', (await heads()).length === 4 && (await focus()) === 'prj-earlier', await focus());

  // ── all handoffs: the day view (v4.24.1; its own suite is e2e-handoff-days.mjs) ──
  await press('#prj-history-open'); await opened('Today');
  await until('the handoffs', () => document.querySelectorAll('#reader-root .hd-item').length > 3 && !!document.querySelector('#reader-root .hd-line'));
  step('all handoffs: how many, and where the files are', /early-computing\/state\/exhibit-site\//.test((await panel()).text), (await panel()).text.slice(-300));
  const second = await page.evaluate(() => document.querySelectorAll('#reader-root .hd-item b')[1].textContent);
  await press('#reader-root .hd-item[tabindex="-1"]'); await until('that handoff', (t) => (document.querySelector('#reader-root .hd-line') || {}).textContent === t, second);
  step('a row shows that handoff beside it', true);
  await esc();
  step('…and Esc comes back to its press', (await focus()) === 'prj-history-open', await focus());

  // ── delete asks first ────────────────────────────────────────────────────
  await press('#mem-ws-active'); await opened('The plan for'); await press('#reader-root [data-ws-delete]');
  await until('the card', () => !!document.querySelector('.dc-card #dc-go'));
  step('Delete this handoff asks in the one card, and nothing is deleted yet', /^Delete /.test(await page.evaluate(() => document.getElementById('dc-title').innerText)));
  await press('#dc-keep');
  step('Keep it: the card goes, the focus stays on the page', (await focus()) !== 'body' && !(await page.evaluate(() => !!document.querySelector('.dc-card'))), await focus());

  // ── the presses of the header ────────────────────────────────────────────
  await page.evaluate(() => { window.__copied = ''; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
  await press('#prj-continue'); await delay(2500);
  step('Continue… asks what should happen and with whom', await page.evaluate(() => /What should happen\?[\s\S]*With whom\?/.test((document.getElementById('reader-root') || {}).innerText || '')));
  await press('[data-drawer-close]'); await delay(400);
  await press('#prj-task-fix-T-001'); await delay(80);
  step('Copy a reply carries the question to the agent that plans', /May I test on the real kiosk/.test(await page.evaluate(() => window.__copied)));
  await press('#prj-setup');
  await until('Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.textContent.trim().length > 20; });
  step('Setup for this project opens beside the page', await page.evaluate(() => !!document.querySelector('.prj-page .lv-goal')));
  await shot('setup-beside-1440');
  await press('#setup-dock [data-su-act="dismiss"][data-su-close]'); await delay(300);

  // ── an agent saves while the page is open ────────────────────────────────
  await press('#prj-open-agents'); await opened('Which agent');
  const before = await page.evaluate(() => { window.__node = document.querySelector('.kit-op-title'); return document.querySelector('.prj-last').getBoundingClientRect().top + document.getElementById('main').scrollTop; });
  await delay(1100);
  await save(P, 'claude-code', 'Claude Code', 'The printer is ordered', { now: 'The printer is ordered. It comes on Friday.', next: ['hang the wall panel'] });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until('the new handoff', () => /It comes on Friday\./.test(document.querySelector('.prj-last').textContent), null, 30000);
  const after = await page.evaluate(() => ({ same: window.__node === document.querySelector('.kit-op-title'), top: document.querySelector('.prj-last').getBoundingClientRect().top + document.getElementById('main').scrollTop, panel: !!document.querySelector('#reader-root .reader-scrim:not(.reader-closing)') }));
  step('a new handoff appears on the open page; nothing above it moves, the panel stays open', after.same && Math.abs(after.top - before) <= 1 && after.panel, JSON.stringify([before, after]));
  await esc();

  // ── the other projects ───────────────────────────────────────────────────
  await open('engine-sim');
  step('without a plan: no goal, the last handoff first', (await own()) === 'The last handoff · What they know at the start', (await heads()).join(' · '));
  await shot('no-plan-1440');
  await open('lecture-series');
  step('before the first save: three steps, and no handoff', (await own()) === 'Three steps, then your agent harness remembers · What they know at the start', (await heads()).join(' · '));
  await shot('no-save-1440');
  await open('dozen');
  step('a dozen agents without a plan: the last one’s words, the others under All handoffs', /Part 12 is done/.test(await page.evaluate(() => document.querySelector('.prj-last').textContent)));
  await press('#prj-open-agents'); await opened('Which agent'); await shot('panel-agents-dozen'); await esc();
  await press('#prj-history-open'); await opened('Today'); await until('the handoffs', () => document.querySelectorAll('#reader-root .hd-item').length > 3);
  for (const w of [375, 900, 1440]) { await page.setViewport(w, 1000, 1); await delay(400); const r = await panelFit(); step(w + ' px: saves under many names fit their panel', r.over <= 1 && r.out.length === 0 && r.lines <= 3, JSON.stringify(r)); await shot('panel-every-save-dozen-' + w); }
  await esc();
  await open(P);

  // ── Pro: All projects first, and a project with its three tabs (v4.24.0, owner) ──
  const setPro = (v) => page.evaluate(async (x) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: x }) }); }, v);
  await setPro('pro');
  await page.navigate(origin); await until('Pro: All projects', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('.ap-page'), null, 40000); await delay(1500);
  step('Pro on: All projects stands first', await page.evaluate(() => document.getElementById('mem-all-projects').getAttribute('aria-current') !== null));
  await page.evaluate((p) => [...document.querySelectorAll('#sidebar [data-mem-project]')].find((x) => x.dataset.memProject === p).click(), P);
  await until('the three tabs', () => document.querySelectorAll('.prj-page [data-kit-tab]').length === 3 && !!document.querySelector('.pp-tab .pp-lanes') && !!document.querySelector('.pp-tab .pp-ways') && !!document.querySelector('.pp-tab .lv'), null, 40000);
  step('a project in Pro: who builds what, the handoffs over time and how it travels stand in its first tab', true);
  await page.setViewport(1440, 1000, 1); await theme('dark'); await delay(400);
  await drawn('Pro: two lines from the plan to the builders, one needs you, one is live, both still', 2, 'live,need');
  if (SHOTS) await page.evaluate(() => document.querySelector('.prj-page .lv').scrollIntoView({ block: 'start' }));
  await shot('lines-pro-1440-dark');
  const styles = await page.evaluate(() => [...document.querySelectorAll('[data-pn-flow] path')].map((x) => { const c = getComputedStyle(x); return { k: x.dataset.k, w: parseFloat(c.strokeWidth), dash: c.strokeDasharray }; }));
  step('the live line is the strong, unbroken one', styles.some((x) => x.k === 'live' && x.w > 2 && x.dash === 'none'), JSON.stringify(styles));
  await page.setViewport(900, 900, 1); await delay(400);
  const narrow = await flow();
  if (narrow && narrow.shown) await drawn('Pro, 900 px: the lines follow');
  else step('Pro, 900 px: one column, no line, the live box keeps its edge', !!narrow && await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.lv-b[data-k="live"]')).borderLeftWidth) === 3), JSON.stringify(narrow));
  await page.setViewport(375, 812, 1); await delay(400);
  step('Pro, 375 px: one column, no line', (await flow()).shown === false);
  await page.setViewport(1440, 1000, 1); await delay(400);
  await drawn('Pro: back at 1440 px the lines are drawn again');
  // The boxes change their height, with no paint: a builder's, then the plan's, so the other column is the taller one.
  await page.evaluate(() => { document.querySelector('.lv-b').style.paddingBottom = '60px'; });
  await drawn('a builder’s box grows: the lines follow');
  await page.evaluate(() => { document.querySelector('.kit-ho-main > :first-child').style.minHeight = '700px'; });
  await drawn('the plan’s box grows past the builders: the lines follow');
  await page.evaluate(() => { document.querySelector('.lv-b').style.paddingBottom = '90px'; });
  await drawn('…and a builder’s box grows inside that height: the lines follow');
  await page.evaluate(() => { document.querySelector('.lv-b').style.paddingBottom = ''; document.querySelector('.kit-ho-main > :first-child').style.minHeight = ''; });
  await press('#prj-setup');
  await until('Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.textContent.trim().length > 20; });
  await delay(500);
  const beside = await flow();
  if (beside && beside.shown) await drawn('Setup beside the page: the lines follow'); else step('Setup beside the page: one column', !!beside && !beside.shown, JSON.stringify(beside));
  await press('#setup-dock [data-su-act="dismiss"][data-su-close]'); await delay(500);
  await drawn('Setup closed again: the lines follow');
  await press('#prj-earlier');
  await until('the earlier board', () => /You are looking at/.test((document.querySelector('.pn-band') || {}).textContent || '') && !!document.querySelector('.prj-page .lv.is-past'));
  await drawn('an earlier plan: its two lines are drawn too');
  await press('#prj-now'); await until('now again', () => !!document.querySelector('.pp-tab .lv:not(.is-past)'));
  await drawn('Back to now: the lines again');
  // Painted while the page is hidden (another window in front, a tab behind).
  await page.evaluate(() => { document.getElementById('view-root').style.display = 'none'; });
  await press('[data-mem-project="engine-sim"]'); await delay(1500);
  await press('[data-mem-project="' + P + '"]'); await delay(2500);
  step('painted while hidden: nothing to measure yet', await page.evaluate(() => !!document.querySelector('[data-pn-flow]') && !document.querySelector('[data-pn-flow]').getBoundingClientRect().width));
  await page.evaluate(() => { document.getElementById('view-root').style.display = ''; });
  await drawn('…and shown: the lines are there');
  for (const [tab, sel] of [['agents', '.pp-agents table'], ['read', '.pp-read'], ['now', '.pp-lanes']]) { await press('[data-kit-tab="' + tab + '"]'); await until('the tab ' + tab, (q) => !!document.querySelector('.pp-tab ' + q), sel); step('the tab ' + tab + ' opens by a press', (await page.evaluate(() => document.querySelector('[data-kit-tab][aria-selected=true]').dataset.kitTab)) === tab); }
  await setPro('simple');
  await page.navigate(origin); await until('Simple again', () => document.documentElement.getAttribute('data-pro') !== 'on' && !!document.querySelector('.prj-page'), null, 40000); await settled();
  step('Simple again: no tab, no picture of Pro', await page.evaluate(() => !document.querySelector('.prj-page [data-kit-tab], .pp-lanes, .ap-page')));

  // ── an address of a tab that is gone ─────────────────────────────────────
  const go = (tab) => page.evaluate(async (d, p, t) => { const { navigate } = await import('/next/app.js'); const { requestProject } = await import('/next/views/memory.js'); navigate('settings'); requestProject(d, p, { needs: true, tab: t }); navigate('memory'); }, D, P, tab);
  await go('agents'); await opened('Which agent can continue here'); step('an address of Agent harnesses opens its panel', true); await esc();
  await go('kit'); await until('What they know, focused', () => document.activeElement && document.activeElement.id === 'prj-know-h'); step('an address of What they read lands on What they know', true);
  await settled();

  // ── a long list ──────────────────────────────────────────────────────────
  for (let i = 1; i <= 10; i++) await WS.createProject('night-sky', 'sky-' + i, {});
  const AI = await import('../src/public/next/shared/agent-instructions.js');
  // Their folders are set and hold the project's line and instructions, so they ask for nothing: they stand under Idle, behind "more".
  for (let i = 1; i <= 10; i++) { const dir = path.join(base, 'code', 'sky-' + i); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, '.curator-project'), 'night-sky/sky-' + i + '\n'); for (const n of ['CLAUDE.md', 'AGENTS.md']) writeFileSync(path.join(dir, n), AI.composeProjectSection({ domain: 'night-sky', project: 'sky-' + i }) + '\n'); await fetch(origin + '/api/setup/projects/night-sky/sky-' + i + '/repo', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: dir }) }).then(async (r) => { if (!r.ok) step('the folder of sky-' + i, false, await r.text()); }); }
  await page.navigate(origin); await until('the list', () => document.querySelectorAll('[data-mem-project]').length >= 6 && !!document.getElementById('prj-filter'), null, 40000); await settled();
  // The order changes only while nobody is about to press a row (e2e-still-list.mjs): the hand goes away, then all that needs somebody stands together.
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 900 }); await until('the four that need somebody', () => /Need you · 4/.test((document.querySelector('#sidebar .cur-sb-group-head') || {}).textContent || ''), null, 15000).catch(() => null);
  const list = await page.evaluate(() => ({ groups: [...document.querySelectorAll('#sidebar .cur-sb-group-head')].map((x) => x.textContent), more: (document.getElementById('mem-more-idle') || {}).textContent || '' }));
  step('from 12 projects on: a search, and groups with their counts', list.groups.length > 0 && list.groups.every((g) => / · \d+$/.test(g)) && list.groups.join() === 'Need you · 4,Idle · 10' && list.more === '7 more›', JSON.stringify(list));
  await shot('long-list-1440');
  if (list.more) { const n = await page.evaluate(() => document.querySelectorAll('[data-mem-project]').length); await press('#mem-more-idle'); await delay(200); step('“more” shows the rest, focus on the first of them', (await page.evaluate(() => document.querySelectorAll('[data-mem-project]').length)) > n && /^mem-row-/.test(await focus()), await focus()); }
  await press('#prj-filter'); await page.send('Input.insertText', { text: 'sky-7' }); await delay(300);
  step('the search finds one, and the field keeps the caret', (await page.evaluate(() => [...document.querySelectorAll('[data-mem-project]')].map((x) => x.dataset.memProject).join())) === 'sky-7' && (await focus()) === 'prj-filter', await focus());
  await page.evaluate(() => { const f = document.getElementById('prj-filter'); f.value = ''; f.dispatchEvent(new Event('input')); });

  // ── widths and themes ────────────────────────────────────────────────────
  const scrollTo = (y) => page.evaluate((v) => { const m = document.getElementById('main'); m.scrollTop = v < 0 ? m.scrollHeight : v; }, y);
  for (const [w, h] of [[1440, 1000], [900, 900], [375, 812]]) for (const t of ['light', 'dark']) {
    await page.setViewport(w, h, 1); await theme(t); await delay(350); await scrollTo(0);
    const s = await sideways();
    step(w + ' px, ' + t + ': nothing is cut off sideways', s.wide <= 1 && s.out.length === 0, JSON.stringify(s));
    await shot('plan-' + w + '-' + t);
    if (w === 900) step('900 px, ' + t + ': the open project’s mark stands clear of its ··· menu', await page.evaluate(() => { const r = document.querySelector('#sidebar .cur-sb-pair:has(> .prj-more)'); const m = r && r.querySelector('[data-mem-project] .kit-mk'); const k = r && r.querySelector('.prj-more'); return !!m && !!k && m.getBoundingClientRect().right <= k.getBoundingClientRect().left + 0.5; }));
    if (w === 375) { await scrollTo(700); await shot('plan-375-' + t + '-2'); await scrollTo(-1); await shot('plan-375-' + t + '-3'); }
    // No panel of a project is wider than its frame, and no title of a row breaks into a column of words.
    if (t === 'light') for (const [sel, title] of [[doors[0][0], 'The printer is ordered'], ...doors.slice(1)]) {
      await press(sel); await opened(title); await delay(500);
      if (sel === '#prj-history-open') await until('the handoffs', () => document.querySelectorAll('#reader-root .hd-item').length > 3);
      const r = await panelFit();
      step(w + ' px: the panel of ' + sel + ' is no wider than its frame', r.over <= 1 && r.out.length === 0 && r.lines <= (w === 375 ? 5 : 3), JSON.stringify(r));
      if (sel === '#prj-history-open') await shot('panel-every-save-' + w);
      await esc();
    }
    if (w !== 1440) { await press('#prj-open-agents'); await opened('Which agent'); await delay(300); const r = await page.evaluate(() => { const b = document.querySelector('#reader-root .kit-drawer-scroll'); return b.scrollWidth - b.clientWidth; }); step(w + ' px, ' + t + ': the agents’ panel fits', r <= 1, r); await shot('panel-agents-' + w + '-' + t); await esc(); }
  }
  // ── Pro again, last (it saves): both at work, then every task merged ──────
  await page.setViewport(1440, 1000, 1); await theme('dark'); await setPro('pro');
  await page.navigate(origin); await until('Pro', (p) => [...document.querySelectorAll('#sidebar [data-mem-project]')].some((x) => x.dataset.memProject === p), P, 40000); await delay(1500);
  await page.evaluate((p) => [...document.querySelectorAll('#sidebar [data-mem-project]')].find((x) => x.dataset.memProject === p).click(), P);
  await until('the lines', () => !!document.querySelector('.pp-tab [data-pn-flow] path'), null, 40000);
  await delay(1500);   // the page's first look (live-marks.js) only learns what is there
  await save(P, 'antigravity', 'Antigravity', 'The kiosk test runs', { tasks: [{ id: 'T-001', state: 'in-progress' }] });
  // An agent's save is a call too. Where the folder cannot be watched (Linux) that call is all that says it.
  await (await import('../src/brain/mcp-usage.js')).appendUsage({ tool: 'save_working_state', domain: D, project: P, ok: true, ms: 1 });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until('no need', () => !document.querySelector('.lv-b[data-k="need"]'), null, 30000);
  await drawn('both at work: two strong lines', 2);
  const s4 = await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: s2.version, text: PLAN(GOAL).replace(/- \[ \] (T-\d+[^\n]*?)status: todo/g, '- [x] $1status: merged') });
  step('the plan with every task merged is saved', s4 && s4.ok !== false, JSON.stringify(s4));
  await page.navigate(origin); await until('Pro again', (p) => [...document.querySelectorAll('#sidebar [data-mem-project]')].some((x) => x.dataset.memProject === p), P, 40000); await delay(1500);
  await page.evaluate((p) => [...document.querySelectorAll('#sidebar [data-mem-project]')].find((x) => x.dataset.memProject === p).click(), P);
  await until('the finished picture', () => /Who built what/.test((document.querySelector('.prj-page .lv-sec h2') || {}).textContent || ''), null, 40000);
  await drawn('finished: a line to each who built it', 2, 'done,done');
  await shot('lines-finished-1440-dark');
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(log.slice(-2000));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  rmSync(base, { recursive: true, force: true });
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-projects: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
