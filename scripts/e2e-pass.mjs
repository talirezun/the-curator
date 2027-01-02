#!/usr/bin/env node
/**
 * e2e-pass.mjs — TAKE IT TO THE CLOUD, BRING IT BACK (v4.27.0), driven in a real browser (LIVE_LOCAL).
 *
 * The app on a free port over an invented world of its own (its own HOME, user data and knowledge folder), written by the
 * real store. Every press is a real pointer press at coordinates (hit-tested). GitHub is a small local stand-in
 * (fixtures/pass-github.js) that the app's own check asks; what the agents report is really written and read.
 *
 *   · the button beside Continue…, the text it copies, the line after the press; nothing is started or sent
 *   · what the agents reported, what GitHub shows, one task that could not be sent, and brought back again
 *   · “You can close this computer” only with the look at GitHub and no task outside the cloud
 *   · an agent there asks something: the one row on both pages, its press to GitHub, quiet after it, awake at a new question,
 *     Not now on one page is Not now on the other, gone with the answer; the dot of the icon; never a word of the question
 *   · Home: the one row, its press, Not now; the place of a task in an agent's row
 *   · Pro and Simple; 375, 600, 900 and 1440 px, light and dark: the buttons in the head touch nothing
 *
 *   node scripts/e2e-pass.mjs [--shots <dir>] [--dump <file>]   (--dump: the pages' own html, to hold against another version)
 */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { makePassGithub } from './fixtures/pass-github.js';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';   // no request leaves, no Finder, no Time Machine

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? path.resolve(args[args.indexOf(n) + 1]) : null);
const SHOTS = opt('--shots'); const DUMP = opt('--dump');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); } return !!ok; };
if (!findBrowser()) { console.log('⊘ e2e-pass: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

// One world for each level: what one level sent must not stand in the other's way.
if (!args.includes('--level')) {
  const codes = ['pro', 'simple'].map((l) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args, '--level', l], { stdio: 'inherit', env: process.env }).status);
  process.exit(codes.every((c) => c === 0) ? 0 : 1);
}
const LEVEL = args[args.indexOf('--level') + 1] === 'simple' ? 'simple' : 'pro';

// ── the invented world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-pass-'));
const dirs = Object.fromEntries(['home', 'userdata', 'domains'].map((n) => [n, path.join(base, n)]));
for (const d of Object.values(dirs)) mkdirSync(d);
const HOME = process.env.HOME;
Object.assign(process.env, { HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.userdata, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_NO_OPEN: '1' });
const D = 'workshop'; const P = 'shop-site';
mkdirSync(path.join(dirs.domains, D, 'wiki'), { recursive: true });
writeFileSync(path.join(dirs.domains, D, 'CLAUDE.md'), '# Domain: Workshop\n');
writeFileSync(path.join(dirs.domains, D, 'wiki', 'index.md'), '# Index\n');
const NAMED = "import os from 'node:os'; import { syncBuiltinESMExports } from 'node:module'; os.hostname = () => 'studio-mac.local'; syncBuiltinESMExports();";
os.hostname = () => 'studio-mac.local';
syncBuiltinESMExports();
writeFileSync(path.join(dirs.userdata, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
const WS = await import('../src/brain/working-state.js');
const { writeWorkersFile } = await import('../src/brain/workers-file.js');
const M = WS.machineId();
const save = (project, scope, harness, headline, tasks) => WS.saveWorkingState(D, { project, scope, harness, headline, nowState: headline + '.', nextSteps: ['Go on'], ...(tasks ? { tasks } : {}) });
await WS.createProject(D, P, {});
await WS.saveProjectBriefText(D, P, '# shop-site\n\n## Goal\n\nA small shop.\n');
await save(P, 'antigravity', 'Antigravity', 'Read the plan');
await save(P, 'claude-code', 'Claude Code', 'Read the plan');
await WS.setOrchestration(D, P, { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });
const cc = `claude-code/${M}`; const ag = `antigravity/${M}`;
const PLAN = `# Spec: Shop site\n\n## Goal\n\nThe shop is open on the phone before the spring market.\n\n## Decisions\n\n- One page for each thing.\n\n## Tasks\n\n- [ ] T-001 Stop button | status: in-review | by: ${cc} | pr: #11 | review: ${ag}\n- [ ] T-002 Contact form | status: in-review | by: ${ag} | pr: #12 | merge: you\n- [ ] T-003 Basket | status: in-progress | by: ${cc}\n- [ ] T-004 Price list | status: in-progress | by: ${ag}\n- [ ] T-005 Checkout on the phone | status: todo | by: ${cc}\n- [ ] T-006 Front page | status: todo | by: ${ag}\n`;
const s1 = await WS.saveSpec(D, P, { scope: 'claude-code', harness: 'Claude Code', baseVersion: 0, text: PLAN });
await delay(1100);
await save(P, 'antigravity', 'Antigravity', 'Price list: prices show, one VAT test is red', [{ id: 'T-004', state: 'in-progress' }]);
await save(P, 'claude-code', 'Claude Code', 'Basket: the total is half done, saved for the way', [{ id: 'T-003', state: 'in-progress' }]);
await WS.createProject(D, 'no-plan', {});
await save('no-plan', 'claude-code', 'Claude Code', 'The label printer prints');
// An agent reports through the MCP: its save_working_state call leaves a line in the usage log, and that is how the
// server hears that its kept answer of who works where is old (computers.js forgetIfAsked). The line is written too.
const report = async (workers, project = P) => {
  const r = await writeWorkersFile(D, { project, scope: 'claude-code', harness: 'Claude Code', workers }); if (!r || r.ok === false) throw new Error('workers.json: ' + JSON.stringify(r));
  appendFileSync(path.join(dirs.userdata, '.mcp-usage.jsonl'), JSON.stringify({ ts: new Date().toISOString(), tool: 'save_working_state', domain: D, ok: true, refused: false, ms: 9, project, sid: 'e2e0000pass01' }) + '\n');
  return r;
};

// The project's folder names its repository; GitHub is the stand-in.
const FOLDER = path.join(base, 'code', P); mkdirSync(path.join(FOLDER, '.git'), { recursive: true });
writeFileSync(path.join(FOLDER, '.git', 'config'), '[remote "origin"]\n\turl = git@github.com:example/shop-site.git\n');
const gh = makePassGithub(); const hub = gh.repo('example/shop-site'); const ghSrv = await gh.listen();
const SHA = (n) => String(n).padStart(40, 'b');
const MIN = 60000; const leftAt = Date.now() - 2 * MIN;
const SECRET = 'Red or blue <img src=x onerror=alert(1)> /Users/somebody/key.pem';
/** GitHub from now on: { 'T-003': 'sent' | 'taken' | 'late' | 'back' | 'closed' | 'here' | 'asks' (taken, and its agent asked something) | 'unchecked' (finished, and no check came for 200 minutes) | 'order' (its order was changed) | 'half' (put there without a lab’s label: no agent can take it) }; `fault`: null | 'refused' | 'no-right' | 'offline'. */
const github = (tasks, fault = null) => {
  hub.refs.clear(); hub.contents.clear(); hub.pulls.length = 0; hub.comments.clear(); hub.activity.length = 0; gh.sw.routes = {}; gh.sw.offline = fault === 'offline'; gh.sw.noPullsRight = fault === 'no-right';
  if (fault === 'refused') for (const k of ['task-refs', 'claim-refs', 'pulls-open', 'pull-one', 'pulls-closed']) gh.sw.routes[k] = { status: 401 };
  for (const [id, how] of Object.entries(tasks)) {
    const n = Number(id.slice(2)); const at = new Date(how === 'late' || how === 'unchecked' ? Date.now() - 200 * MIN : leftAt).toISOString(); const lab = id === 'T-003' ? 'claude' : 'antigravity';
    gh.setRef(hub, 'heads/task/' + id, SHA(n)); gh.setContent(hub, '.curator/tickets/' + id + '.md', '# ' + id + ' An order\n', SHA(n));
    gh.addPull(hub, { number: 10 + n, branch: 'task/' + id, headSha: SHA(n), labels: how === 'stop' ? ['pass-' + lab, 'pass-stop'] : how === 'here' ? ['pass-here', 'pass-moved'] : how === 'half' ? [] : how === 'asks' || how === 'order' ? ['pass-' + lab, 'pass-me'] : how === 'unchecked' ? ['pass-' + lab, 'pass-check-claude'] : how === 'late' ? ['pass-' + lab, 'pass-moved'] : how === 'back' ? ['pass-' + lab, 'pass-checked'] : ['pass-' + lab], created_at: at, updated_at: at, ...(how === 'closed' ? { state: 'closed' } : {}) });
    if (how === 'order') gh.addComment(hub, 10 + n, { body: 'Order does not match (' + id + '): the file was changed', user: 'example' });
    if (how === 'taken' || how === 'back' || how === 'asks' || how === 'unchecked') { gh.setRef(hub, 'heads/claim/' + id + '-1', SHA(50 + n)); gh.addActivity(hub, { ref: 'claim/' + id + '-1', timestamp: leftAt + 30000, activity_type: 'branch_creation' }); }
  }
};
const ASKS = `const real = globalThis.fetch; try { const m = await import(${JSON.stringify(pathToFileURL(path.join(REPO, 'src/brain/pass-check.js')).href)}); m.__setPassCheckForTest({ readToken: () => ({ ok: true, token: 'invented' }), fetchImpl: (u, i) => real(String(u).replace('https://api.github.com', ${JSON.stringify(ghSrv.url)}), i) }); } catch { /* a version without the check */ }`;

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_TEST_INSTALL_HOME: dirs.home, CURATOR_TEST_SETUP_HOME: dirs.home, DOTENV_CONFIG_PATH: path.join(base, 'no.env') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, '--import', 'data:text/javascript,' + encodeURIComponent(NAMED), '--import', 'data:text/javascript,' + encodeURIComponent(ASKS), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
const dumps = {};
try {
  step('the world was written by the store', s1 && s1.ok !== false, JSON.stringify(s1).slice(0, 600));
  process.env.HOME = HOME;
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  // Every request that writes is noted; the clipboard is the page's own box. The look at GitHub (it only reads) is noted apart.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = window.fetch; window.__writes = []; window.__copied = '';
    window.fetch = async (u, o) => { const url = String((u && u.url) || u); if (o && o.method && o.method !== 'GET' && !/\\/tasks\\/github$/.test(url)) window.__writes.push(o.method + ' ' + url); return real(u, o); };
    window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { if (window.__refuse) throw new Error('no'); window.__copied = t; } } }); } catch { /* the page says so */ } })();` });
  const until = async (label, fn, arg, ms = 25000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };
  const press = async (sel) => {
    await until(sel, (x) => !!document.querySelector(x), sel);
    const at = () => page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const x0 = r.left + r.width / 2; const y0 = r.top + r.height / 2; const h = document.elementFromPoint(x0, y0); return { x: x0, y: y0, ok: !!h && (h === el || el.contains(h)), hit: h ? h.tagName + '#' + h.id + '.' + h.className : '' }; }, sel);
    let last = null; let p = null;
    for (let i = 0; i < 40; i++) { p = await at(); if (p && last && p.ok && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await page.click(p.x, p.y); return; } last = p; await delay(60); }
    throw new Error('press refused (covered, missing or moving): ' + sel + ' ' + JSON.stringify(p));
  };
  const settled = async () => { let a = ''; let same = 0; for (let i = 0; i < 60 && same < 4; i++) { const b = await page.evaluate(() => { const v = document.getElementById('view-root'); return v ? v.innerHTML.length + ':' + v.scrollHeight : ''; }); same = b === a ? same + 1 : 0; a = b; await delay(150); } };
  /** The side list as it stands: each project's row and where it is. Still = the same in six looks, 100 ms apart. */
  const listStill = async () => { let a = ''; let same = 0; for (let i = 0; i < 100 && same < 6; i++) { const b = await page.evaluate(() => [...document.querySelectorAll('#sidebar [data-mem-project]')].map((r) => r.getAttribute('data-mem-project') + '@' + Math.round(r.getBoundingClientRect().top)).join('|') + '#' + (document.querySelector('#sidebar [aria-busy="true"]') ? 'busy' : '')); same = b && b === a ? same + 1 : 0; a = b; await delay(100); } if (same < 6) throw new Error('the side list never stood still: ' + a); };
  const shot = async (name, sel) => {
    if (!SHOTS) return;
    let clip; if (sel) { const r = await page.evaluate((x) => { const e = document.querySelector(x); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; }, sel); if (r) clip = { ...r, scale: 1 }; }
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const theme = async (t) => { await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] }); await page.evaluate((v) => { localStorage.setItem('curator-next-theme', v); document.documentElement.setAttribute('data-theme', v); }, t); };
  const setPro = (v) => page.evaluate(async (x) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: x }) }); }, v);
  const asked = async () => delay(5300);   // two looks at GitHub are at least five seconds apart (pass-check.js PASS_PAUSE_MS)
  const lineIs = (want) => until('the line “' + want + '”', (w) => ((document.querySelector('.prj-page .kit-op-status-text') || {}).textContent || '').endsWith(w), want);
  const openProject = async (p = P) => {
    await page.evaluate((d, x) => { localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: x })); }, D, p);
    await page.navigate(origin); await until('the app', () => !!window.__curatorBooted, null, 40000);
    await until('the row of ' + p, (x) => !!document.querySelector('#sidebar [data-mem-project="' + x + '"]'), p);
    // Rows no longer change places under the pointer (e2e-still-list.mjs); still, a walk waits until the list stands still
    // before it presses (CONTRIBUTING, end-to-end rule 2).
    await listStill();
    await press('#sidebar [data-mem-project="' + p + '"]');
    try { await until('the project ' + p, (x) => (document.querySelector('.prj-page .kit-op-title') || {}).textContent === x && !!document.getElementById('prj-continue'), p, 40000); } catch (e) {
      e.message += ' — on screen: ' + JSON.stringify(await page.evaluate(() => ({ view: localStorage.getItem('curator-next-view'), title: (document.querySelector('.prj-page .kit-op-title') || {}).textContent, cont: !!document.getElementById('prj-continue'), text: document.getElementById('view-root').innerText.slice(0, 300), rows: [...document.querySelectorAll('#sidebar [data-mem-project]')].map((r) => r.getAttribute('data-mem-project') + ':' + r.getAttribute('aria-current')) }))); await shot('failed'); throw e;
    }
    await settled();
  };
  const openHome = async () => { await page.evaluate(() => localStorage.setItem('curator-next-view', 'home')); await page.navigate(origin); await until('Home', () => !!window.__curatorBooted && !!document.querySelector('.hn-card:not([aria-busy])'), null, 40000); await settled(); await delay(600); await settled(); };
  const head = () => page.evaluate(() => { const q = (s) => document.querySelector(s); return { acts: [...document.querySelectorAll('.prj-page .kit-op-acts button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')), line: (q('.prj-page .kit-op-status-text') || {}).textContent || '', grey: Object.fromEntries([...document.querySelectorAll('.lv-b')].map((b) => [b.querySelector('.lv-b-n strong').textContent, b.querySelector('.lv-b-n').textContent.replace(b.querySelector('.lv-b-n strong').textContent, '')])),
    needs: [...document.querySelectorAll('.prj-page .kit-home-need')].map((n) => ({ key: n.dataset.need, reason: n.querySelector('.kit-home-need-reason').textContent, detail: (n.querySelector('.kit-home-need-detail') || {}).textContent || '', buttons: [...n.querySelectorAll('button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')), primary: !!n.querySelector('.btn-primary') })), count: (q('.prj-page .kit-home-needs-head') || {}).textContent || '' }; });
  const fit = () => page.evaluate(() => { const b = [...document.querySelectorAll('.prj-page .kit-op-head h1, .prj-page .kit-op-acts > *, .prj-page .kit-op-status')].map((e) => ({ t: e.textContent.trim().slice(0, 30), r: e.getBoundingClientRect() })).filter((x) => x.r.width); const over = []; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const p = b[i].r; const q = b[j].r; if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) over.push(b[i].t + ' × ' + b[j].t); }
    const m = document.getElementById('main'); const edge = m.getBoundingClientRect(); return { over, out: b.filter((x) => x.r.right > edge.right + 1 || x.r.left < edge.left - 1).map((x) => x.t), wide: m.scrollWidth - m.clientWidth, tall: [...document.querySelectorAll('.prj-page .kit-op-acts > button')].filter((e) => e.getBoundingClientRect().height > 48).map((e) => e.textContent) }; });
  const home = () => page.evaluate(() => ({ rows: [...document.querySelectorAll('.hn-list > .hn-need')].map((n) => ({ key: n.dataset.need, text: n.querySelector('.hn-what').textContent, sub: (n.querySelector('.hn-sub, .hn-small') || {}).textContent || '', buttons: [...n.querySelectorAll('.hn-meta button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')), primary: !!n.querySelector('.btn-primary') })), count: (document.querySelector('.hn-count') || {}).textContent || '', tasks: [...document.querySelectorAll('.hm-pc-task')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()),
    // v4.27.0 (owner, 1 January 2027): a task in the cloud stands once, in the box "In the cloud"; its agent's card keeps the door to it.
    cloud: [...document.querySelectorAll('.hw-cloud .hm-pc-task')].map((t) => t.dataset.task), onCards: [...document.querySelectorAll('.hw-here .hm-pc-task')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()),
    cards: [...document.querySelectorAll('.hw-here .hm-pc-agent')].map((c) => ({ id: c.dataset.presence, project: c.dataset.hmProject, task: c.dataset.hmTask, line: c.querySelector('.hw-l2 > .hm-pc-line').textContent })) }));

  await page.setViewport(1440, 1000, 1);
  await page.navigate(origin); await until('the app', () => !!window.__curatorBooted, null, 40000);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await theme('dark');
  const clean = (h) => String(h).replace(/\b(just now|\d+ (min|sec|hr) ago|a minute ago)\b/g, 'AGO').replace(/ (d|x[12]|y[12]|cx|cy|points|transform)="[^"]*"/g, '');
  const dump = async (name) => { dumps[name] = clean(await page.evaluate(() => (document.querySelector('.prj-page') || document.getElementById('view-root')).outerHTML)); };

  const folder = await page.evaluate(async (d, p, dir) => (await fetch('/api/setup/projects/' + d + '/' + p + '/repo', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: dir }) })).status, D, P, FOLDER);
  step('the folder of the project is set', folder === 200, folder);
  for (const level of [LEVEL]) {
    const L = level === 'pro' ? 'Pro' : 'Simple';
    await setPro(level); github({});
    // ── nothing sent ──
    await openProject();
    await until('its tasks', () => document.querySelectorAll('.lv-b').length >= 2); await settled();
    await dump(level + '-project'); if (DUMP) { await openHome(); await dump(level + '-home'); await openProject('no-plan'); await dump(level + '-no-plan'); continue; }
    let h = await head();
    step(L + ': one more button, between Continue… and Setup for this project', h.acts[0] === 'Continue…' && h.acts[1] === 'Take it to the cloud' && h.acts[2] === 'Setup for this project', JSON.stringify(h.acts));
    step(L + ': nothing sent, nothing said', h.line === 'Orchestrated: one agent plans, 2 build.' || /^Orchestrated: [^.]*\.$/.test(h.line), h.line);
    const greyBefore = h.grey; const sentence = h.line;
    await shot(level + '-1-before'); await shot(level + '-1-before-head', '.prj-page .kit-op-head');
    for (const w of [375, 600, 900]) { await page.setViewport(w, w < 700 ? 812 : 900, 1); await delay(300); const f = await fit(); step(L + ', ' + w + ' px, before: the longer word fits too', !f.over.length && !f.out.length && f.wide <= 1 && !f.tall.length, JSON.stringify(f)); await shot(level + '-width-' + w + '-before'); }
    await page.setViewport(1440, 1000, 1); await delay(300);
    // ── the press ──
    await page.evaluate(() => { window.__writes = []; });
    await press('#prj-pass'); await delay(250);
    const c = await page.evaluate(() => ({ text: window.__copied, writes: window.__writes, focus: document.activeElement && document.activeElement.id, flash: (document.getElementById('prj-pass') || { getAttribute() {} }).getAttribute('data-prj-flash') }));
    h = await head();
    step(L + ': the press copies the words, for both labs that work here', /^I have to leave\. .*take shop-site to the cloud\./.test(c.text) && /Cloud agents allowed: Claude and Antigravity\./.test(c.text) && /save the plan/.test(c.text), c.text.slice(0, 300));
    step(L + ': it starts nothing and sends nothing; the focus stays on it', c.writes.length === 0 && c.focus === 'prj-pass', JSON.stringify([c.writes, c.focus]));
    step(L + ': the line says what to do now', h.line === sentence + ' Copied. Paste it to Claude to start.', h.line);
    await shot(level + '-2-copied');
    // ── the agents report while the page stays open; GitHub does not answer ──
    github({ 'T-003': 'sent', 'T-004': 'sent' }, 'offline');
    await report([{ id: 'w-3', state: 'sent', where: 'cloud', harness: 'claude-code', task: 'T-003', pass: true, at: new Date(leftAt).toISOString() }, { id: 'w-4', state: 'sent', where: 'cloud', harness: 'antigravity', task: 'T-004', pass: true, at: new Date(leftAt).toISOString() }]);
    await until('the page follows by itself', () => (document.getElementById('prj-pass') || {}).textContent === 'Bring it back', null, 45000); h = await head();
    step(L + ': only reported: who says it, sent and not more, and no word about closing the computer', h.line === sentence + ' Claude says 2 tasks were sent to the cloud.', h.line);
    step(L + ': the place of each task, in the grey words', Object.values(h.grey).every((g) => /^in the cloud · sent (\w{3} )?\d\d:\d\d$/.test(g)), JSON.stringify(h.grey));
    await shot(level + '-3-reported');
    for (const [fault, tail, name] of [['refused', ' Claude says 2 tasks were sent to the cloud.', 'GitHub refuses'], ['no-right', ' Claude says 2 tasks were sent to the cloud. To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access.', 'the token may not list pull requests']]) {
      github({ 'T-003': 'sent', 'T-004': 'sent' }, fault); await asked(); await openProject(); await lineIs(tail); await delay(1500); h = await head();
      step(L + ': ' + name + ': never the promise', h.line === sentence + tail, h.line); await shot(level + '-3-' + fault);
      if (fault === 'no-right') for (const w of [375, 600, 900]) { await page.setViewport(w, 812, 1); await delay(300); const f = await fit(); step(L + ', ' + w + ' px: the longest line fits', !f.over.length && !f.out.length && f.wide <= 1, JSON.stringify(f)); await shot(level + '-3-no-right-' + w); }
      await page.setViewport(1440, 1000, 1);
    }
    // ── GitHub answers: the work lies there, no agent took it yet ──
    github({ 'T-003': 'sent', 'T-004': 'sent' }); await asked(); await openProject(); await lineIs('You can close this computer.'); h = await head();
    step(L + ': on GitHub, taken by nobody yet: sent, and never more', h.line === sentence + ' 2 tasks sent to the cloud. You can close this computer.' && Object.values(h.grey).every((g) => /^in the cloud · sent (\w{3} )?\d\d:\d\d$/.test(g)), JSON.stringify([h.line, h.grey]));
    await shot(level + '-3b-sent');
    // ── the window comes back: one is taken ──
    github({ 'T-003': 'taken', 'T-004': 'sent' }); await asked(); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await lineIs('2 tasks in the cloud. You can close this computer.'); h = await head();
    step(L + ': seen on GitHub: You can close this computer', h.line === sentence + ' 2 tasks in the cloud. You can close this computer.' && h.acts[1] === 'Bring it back', h.line);
    step(L + ': taken and sent, each says its own', /^in the cloud · taken /.test(h.grey.Claude || h.grey['Claude Code']) && /^in the cloud · sent /.test(h.grey.Antigravity), JSON.stringify(h.grey));
    step(L + ': nothing failed: no new row', !h.needs.some((n) => /not sent|not taken/.test(n.reason)), JSON.stringify(h.needs));
    await shot(level + '-4-checked'); await shot(level + '-4-checked-head', '.prj-page .kit-op-head');
    await page.evaluate(() => { const e = document.querySelector('.lv-who'); if (e) e.scrollIntoView({ block: 'center' }); }); await delay(200); await shot(level + '-4-checked-tasks'); await page.evaluate(() => { document.getElementById('main').scrollTop = 0; });
    for (const w of [375, 600, 900, 1440]) for (const t of ['light', 'dark']) { await page.setViewport(w, w < 700 ? 812 : 900, 1); await theme(t); await delay(300); const f = await fit(); step(L + ', ' + w + ' px, ' + t + ': the head fits, nothing touches', !f.over.length && !f.out.length && f.wide <= 1 && !f.tall.length, JSON.stringify(f)); await shot(level + '-width-' + w + '-' + t); }
    await page.setViewport(1440, 1000, 1); await theme('dark');
    await page.evaluate(() => { window.__writes = []; }); await press('#prj-pass'); await delay(250);
    step(L + ': Bring it back copies the way back', /^Bring shop-site back\./.test(await page.evaluate(() => window.__copied)) && (await page.evaluate(() => window.__writes.length)) === 0 && (await head()).line === sentence + ' Copied. Paste it to Claude.', (await head()).line);
    // ── the agent of T-004 asks something: its task stands still ──
    const dot = async () => (await page.evaluate(async () => (await (await fetch('/api/glance')).json()).needs)).filter((x) => x.waits && /answer/.test(x.title)).length;
    const lineOf = () => page.evaluate(() => (document.querySelector('.prj-page .kit-op-status-text') || {}).textContent || '');
    const back = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const noText = () => page.evaluate(() => !/Red or blue|somebody|onerror/.test(document.documentElement.outerHTML));
    const askRow = (l) => l.find((n) => /waits for your answer/.test(n.reason || n.text));
    github({ 'T-003': 'taken', 'T-004': 'asks' }); const q1 = gh.addComment(hub, 14, { body: 'Question (T-004): ' + SECRET, user: 'example' }); await asked(); await back(); await lineIs('1 waits for your answer. You can close this computer.'); await settled(); h = await head();
    step(L + ': a question: the line says that one task waits, never as if it went on', h.line === sentence + ' 2 tasks in the cloud, 1 waits for your answer. You can close this computer.' && h.acts[1] === 'Bring it back', h.line);
    step(L + ': the place of that task: waits for your answer; the other stays taken', h.grey.Antigravity === 'in the cloud · waits for your answer' && /^in the cloud · taken /.test(h.grey.Claude || h.grey['Claude Code']), JSON.stringify(h.grey));
    step(L + ': one row, first, with Open #14 and Not now', h.needs[0].reason === 'T-004 waits for your answer' && /^In the cloud, since (\w{3} )?\d\d:\d\d\.$/.test(h.needs[0].detail) && h.needs[0].buttons[0] === 'Open #14' && /^Not now/.test(h.needs[0].buttons[1]) && h.needs[0].buttons.length === 2 && h.needs.filter((n) => /T-004/.test(n.reason)).length === 1, JSON.stringify(h.needs));
    step(L + ': no word of the question on the page; the dot of the icon is on', (await noText()) && (await dot()) === 1, JSON.stringify([await noText(), await dot()]));
    await shot(level + '-asks-1-project'); await shot(level + '-asks-1-project-head', '.prj-page .kit-op-head');
    for (const w of [375, 600, 900]) { await page.setViewport(w, 812, 1); await delay(300); const f = await fit(); step(L + ', ' + w + ' px: the line with a question fits', !f.over.length && !f.out.length && f.wide <= 1, JSON.stringify(f)); await shot(level + '-asks-1-project-' + w); }
    await page.setViewport(1440, 1000, 1); await delay(300);
    await openHome(); let hq = await home(); let qr = askRow(hq.rows);
    step(L + ' Home: the same one row, first, with the project and since when', hq.rows[0] === qr && qr.text === 'T-004 waits for your answer' && /^shop-site · since (\w{3} )?\d\d:\d\d$/.test(qr.sub) && qr.buttons[0] === 'Open #14' && qr.buttons.length === 2 && hq.rows.filter((r) => /T-004/.test(r.text + r.sub)).length === 1 && (await noText()), JSON.stringify(hq.rows));
    step(L + ' Home: the row to bring the work back stays', hq.rows.some((r) => /in the cloud/.test(r.text + r.sub)) || /more need/.test(await page.evaluate(() => (document.querySelector('.hn-more') || {}).textContent || '')), JSON.stringify(hq.rows));
    if (level === 'pro') step('Pro Home: where that task is: once, in the cloud box, with its question; its agent’s card still opens it', hq.tasks.filter((t) => /T-004/.test(t)).length === 1 && hq.cloud.includes('T-004') && hq.cards.some((c) => c.task === 'T-004') && (await page.evaluate(() => [...document.querySelectorAll('[data-hc-worker]')].some((n) => /T-004 · waits for your answer/.test(n.getAttribute('data-hw-say'))))), JSON.stringify([hq.tasks, await page.evaluate(() => [...document.querySelectorAll('[data-hc-worker]')].map((n) => n.getAttribute('data-hw-say')))]));
    await shot(level + '-asks-2-home');
    for (const w of [375, 900]) { await page.setViewport(w, 812, 1); await delay(500); const wide = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollWidth - m.clientWidth; }); step(L + ' Home, ' + w + ' px, with a question: nothing is cut off sideways', wide <= 1, wide); await shot(level + '-asks-2-home-' + w); }
    await page.setViewport(1440, 1000, 1); await delay(400);
    // Not now on Home is Not now on the project’s page; it stays in the number and lights no dot less than before
    const forgetPut = () => page.evaluate(async () => { const j = await (await fetch('/api/needs/snooze')).json(); for (const i of j.items) await fetch('/api/needs/snooze', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: i.key }) }); return j.items.map((i) => i.key); });
    await press('.hn-list > .hn-need[data-need="' + qr.key + '"] .hn-acts button:last-child'); await delay(700); hq = await home();
    step(L + ' Home: Not now puts the question away', !askRow(hq.rows), JSON.stringify(hq.rows));
    await openProject(); h = await head(); step(L + ': and it is put away on the project’s page too', !askRow(h.needs), JSON.stringify(h.needs));
    const keys = await forgetPut(); step(L + ': under the one key of a question', keys.length === 1 && keys[0] === 'asks:workshop/shop-site:T-004', JSON.stringify(keys));
    // Open
    await openProject(); await page.evaluate(() => { window.__opened = []; }); await press('#prj-task-fix-asks-T-004'); await until('the quiet row', () => /Opened .*, waiting for your answer\.$/.test(((document.querySelector('.prj-page .kit-home-need[data-need*="asks-T-004"] .kit-home-need-detail')) || {}).textContent || '')); h = await head();
    step(L + ': Open shows the question on GitHub, at the very comment', JSON.stringify(await page.evaluate(() => window.__opened)) === JSON.stringify(['https://github.com/example/shop-site/pull/14#issuecomment-' + q1.id]), JSON.stringify(await page.evaluate(() => window.__opened)));
    step(L + ': then the row is quiet, the merge has the page’s one next thing, the dot is off', (await dot()) === 0 && !askRow(h.needs).primary && h.needs.some((n) => n.primary && !/answer/.test(n.reason)), JSON.stringify([await dot(), h.needs]));
    await shot(level + '-asks-3-opened');
    await openHome(); hq = await home(); const quiet = await page.evaluate(() => { const m = document.getElementById('hn-more'); if (m && m.getAttribute('aria-expanded') !== 'true') m.click(); return true; }) && await until('the quiet row on Home', () => [...document.querySelectorAll('.hn-need')].map((n) => n.textContent).find((t) => /T-004 waits for your answer/.test(t)));
    step(L + ' Home: quiet there too', /shop-site · Opened .*, waiting for your answer/.test(quiet), quiet); await shot(level + '-asks-3-home-opened');
    // a new question wakes it
    const q2 = gh.addComment(hub, 14, { body: 'Question (T-004): and the size? ' + SECRET, user: 'example' }); await asked();
    if (level === 'pro') { await back(); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await until('Home hears of it by its own look', () => [...document.querySelectorAll('.hn-list > .hn-need')].some((n) => /Asked something new since you opened it/.test(n.textContent)), null, 30000); }
    else { await openProject(); await until('the new question', () => /Asked something new since you opened it\./.test((document.querySelector('.prj-page .kit-home-needs') || {}).textContent || '')); await openHome(); }
    await settled(); hq = await home(); qr = askRow(hq.rows);
    step(L + ' Home: a new question wakes the row and the dot', !!qr && /shop-site · Asked something new since you opened it/.test(qr.sub) && (await dot()) === 1, JSON.stringify([hq.rows, await dot()])); await shot(level + '-asks-4-home-new');
    await page.evaluate(() => { window.__opened = []; window.__writes = []; }); await press('.hn-list [data-hm-act="asks"]'); await until('the press is noted', () => window.__writes.length > 0); await delay(500);
    step(L + ' Home: its press opens the new question on GitHub, and only notes that', JSON.stringify(await page.evaluate(() => window.__opened)) === JSON.stringify(['https://github.com/example/shop-site/pull/14#issuecomment-' + q2.id]) && (await page.evaluate(() => window.__writes)).every((x) => /PUT .*\/api\/needs\/opened$/.test(x) || /instructions-all\/plan$/.test(x)), JSON.stringify(await page.evaluate(() => [window.__opened, window.__writes])));
    // both ask; then he answers one, and the other is merged
    github({ 'T-003': 'asks', 'T-004': 'asks' }); gh.addComment(hub, 13, { body: 'Question (T-003): this or that?', user: 'example' }); gh.addComment(hub, 14, { body: 'Question (T-004): this or that?', user: 'example' }); await asked(); await openProject(); await lineIs('2 tasks in the cloud wait for your answer. You can close this computer.'); h = await head();
    step(L + ': two questions, two rows', h.needs.filter((n) => /waits for your answer/.test(n.reason)).length === 2, JSON.stringify(h.needs)); await shot(level + '-asks-5-both');
    gh.addComment(hub, 14, { body: 'Answer: a stranger says so', user: 'somebody-else' }); await asked(); await back(); await delay(2500); h = await head();
    step(L + ': only the owner’s own answer counts', h.needs.filter((n) => /waits for your answer/.test(n.reason)).length === 2, JSON.stringify(h.needs));
    gh.addComment(hub, 14, { body: 'Answer: Go with A.', user: 'Example' }); await asked(); await back(); await lineIs('2 tasks in the cloud, 1 waits for your answer. You can close this computer.'); h = await head();
    step(L + ': answered on GitHub: that row is gone at the next look, though the label still hangs there', !h.needs.some((n) => /T-004/.test(n.reason)) && h.needs.some((n) => n.reason === 'T-003 waits for your answer'), JSON.stringify(h.needs));
    { const p = hub.pulls.find((x) => x.number === 13); p.state = 'closed'; p.merged_at = p.updated_at = new Date().toISOString(); } await asked(); await back(); await until('no row of T-003', () => !/waits for your answer/.test(document.querySelector('.prj-page').textContent)); await openHome(); hq = await home();
    step(L + ': merged: gone on both pages, and the dot is off', !askRow(hq.rows) && (await dot()) === 0, JSON.stringify([await lineOf(), hq.rows]));
    // the label taken off by hand, or answered in the agent’s own chat: the question is over, the comment alone keeps no row
    github({ 'T-003': 'taken', 'T-004': 'asks' }); gh.addComment(hub, 14, { body: 'Question (T-004): this or that?', user: 'example' }); await asked(); await openProject(); await lineIs('1 waits for your answer. You can close this computer.');
    gh.addComment(hub, 13, { body: 'Question (T-003): from a stranger', user: 'somebody-else' });
    { const p = hub.pulls.find((x) => x.number === 14); p.labels = p.labels.filter((l) => l.name !== 'pass-me'); p.updated_at = new Date().toISOString(); } await asked(); await back(); await lineIs('2 tasks in the cloud. You can close this computer.'); h = await head();
    step(L + ': the label is gone: the row is gone, and a stranger’s question makes none', !h.needs.some((n) => /answer/.test(n.reason)), JSON.stringify(h.needs));
    // ── no check came for 3 hours ──
    github({ 'T-003': 'taken', 'T-004': 'unchecked' }); await asked(); await back(); await until('the row', () => /was not checked/.test(document.querySelector('.prj-page').textContent)); await settled(); h = await head();
    step(L + ': no check came: one row, what to do in one sentence, only Not now; the line keeps its word', h.needs[0].reason === 'T-004 Price list was not checked' && h.needs[0].detail === 'No check came for 3 hours: press Run now for your cloud agent, or look yourself and merge.' && h.needs[0].buttons.length === 1 && /^Not now/.test(h.needs[0].buttons[0]) && h.needs.filter((n) => /T-004/.test(n.reason)).length === 1 && h.line === sentence + ' 2 tasks in the cloud. You can close this computer.', JSON.stringify([h.line, h.needs]));
    await shot(level + '-unchecked-1-project');
    await openHome(); hq = await home(); const late = hq.rows.find((r) => /was not checked/.test(r.text));
    step(L + ' Home: the same one row, with its press and Not now', !!late && late.text === 'T-004 was not checked' && /^shop-site · No check came for 3 hours: press Run now/.test(late.sub) && late.buttons[0] === 'Review…' && late.buttons.length === 2 && (await dot()) === 0, JSON.stringify(hq.rows)); await shot(level + '-unchecked-2-home');
    for (const w of [375, 900]) { await page.setViewport(w, 812, 1); await delay(500); const wide = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollWidth - m.clientWidth; }); step(L + ' Home, ' + w + ' px, with a late check: nothing is cut off sideways', wide <= 1, wide); await shot(level + '-unchecked-2-home-' + w); }
    await page.setViewport(1440, 1000, 1); await delay(400);
    await press('.hn-list > .hn-need[data-need="' + late.key + '"] .hn-acts button:first-child'); await until('the project', () => /T-004 Price list was not checked/.test((document.querySelector('.prj-page') || {}).textContent || '')); step(L + ' Home: its press opens the project, where the row stands', true);
    await openHome(); await press('.hn-list > .hn-need[data-need="' + late.key + '"] .hn-acts button:last-child'); await delay(700); await openProject(); h = await head();
    step(L + ': Not now on Home puts it away on the project’s page too', !h.needs.some((n) => /not checked/.test(n.reason)), JSON.stringify(h.needs)); await forgetPut();
    // ── the order was changed after it was sent: an answer does not help ──
    github({ 'T-003': 'taken', 'T-004': 'order' }); await asked(); await openProject(); await lineIs('1 not taken yet.'); h = await head();
    step(L + ': the order does not match: "was not taken" and what to do, no word of an answer', h.needs[0].reason === 'T-004 Price list was not taken' && h.needs[0].detail === 'Its order was changed after it was sent, so nothing was built. Ask your agent to send it again.' && !h.needs.some((n) => /answer/.test(n.reason + n.detail)) && !/answer|close this computer/.test(h.line), JSON.stringify([h.line, h.needs])); await shot(level + '-order-project');
    // ── the repository belongs to an organisation: said in the line, no promise ──
    github({ 'T-003': 'taken', 'T-004': 'taken' }); hub.pulls.forEach((p) => { p.base.repo.owner.type = 'Organization'; }); await asked(); await openProject(); await lineIs('nothing rings your phone and no answer counts there.'); h = await head();
    step(L + ': an organisation’s repository: said behind the agents’ word, no promise', / This repository belongs to an organisation, and that is not supported yet: /.test(h.line) && !/close this computer/.test(h.line), h.line); await shot(level + '-organisation');
    for (const w of [375, 900]) { await page.setViewport(w, 812, 1); await delay(300); const f = await fit(); step(L + ', ' + w + ' px: that line fits', !f.over.length && !f.out.length && f.wide <= 1, JSON.stringify(f)); }
    await page.setViewport(1440, 1000, 1);
    // the agents’ own word, while GitHub is silent
    github({ 'T-003': 'taken', 'T-004': 'taken' }); await asked(); await openProject(); await lineIs('2 tasks in the cloud. You can close this computer.');
    github({ 'T-003': 'taken', 'T-004': 'taken' }, 'offline'); await asked(); await report([{ id: 'w-4', state: 'working', asks: true }]); await until('the agent’s word', () => /T-004 waits for your answer/.test(document.querySelector('.prj-page').textContent), null, 45000); await lineIs(' Claude says 2 tasks are in the cloud, 1 waits for your answer.'); h = await head();
    step(L + ': reported by an agent, GitHub silent: the row, and never the promise', h.line === sentence + ' Claude says 2 tasks are in the cloud, 1 waits for your answer.', h.line); await shot(level + '-asks-6-reported');
    // Pro follows what happens here (live-marks.js, 5 s); Simple has the page's 30 s clock.
    const SOON = level === 'pro' ? 9000 : 45000;   // 5 s to the next look, and the readings of a loaded computer
    await report([{ id: 'w-4', state: 'working', asks: false }]); await until('taken back', () => !/waits for your answer/.test(document.querySelector('.prj-page').textContent), null, SOON);
    if (level === 'pro') {
      // ── a report that lands after the page read by itself and before the look that follows (v4.27.0, run d): that look is held
      //    until the page has read and the report is written, so the order that used to lose it comes every time. ──
      const whileReading = async (landing) => {
        await page.evaluate(() => { const real = window.fetch; let n = 0; window.__held = false; window.__reading = 0; let armed = true; const gate = new Promise((go) => { window.__go = () => { window.__then = { row: /waits for your answer/.test(document.querySelector('.prj-page').textContent), promise: /You can close this computer/.test((document.querySelector('.prj-page .kit-op-status-text') || {}).textContent || '') }; window.fetch = real; go(); }; });
          window.fetch = async (u, o) => { const q = new URL(String((u && u.url) || u), location.href).pathname;
            if (armed && q === '/api/presence/marks') { armed = false; window.__held = true; await gate; return real(u, o); }
            n++; window.__reading = n; try { return await real(u, o); } finally { n--; window.__reading = n; } };
          document.dispatchEvent(new CustomEvent('curator:changed')); });   // as after any press of its own, and after what GitHub said (tasks-wire.js)
        await until('the look', () => window.__held, null, 20000); await delay(900); await until('its readings are over', () => !window.__reading, null, 20000);
        await landing(); await delay(1500);   // the folder watcher of a Mac hears of a file up to a second late: here the report is there when the look comes, as on Linux
        const t0 = Date.now(); await page.evaluate(() => window.__go()); return t0;
      };
      const within = async (label, fn, t0) => { await until(label, fn, null, 60000); return Date.now() - t0; };
      const noRow = () => !/waits for your answer/.test(document.querySelector('.prj-page').textContent);
      // 1. asked and answered
      await report([{ id: 'w-4', state: 'working', asks: true }]); await until('the question', () => /waits for your answer/.test(document.querySelector('.prj-page').textContent), null, 9000); await delay(1500);
      let t0 = await whileReading(() => report([{ id: 'w-4', state: 'working', asks: false }])); const stoodRow = await page.evaluate(() => window.__then.row);
      let ms = await within('the answered question to go', noRow, t0);
      step('Pro: a question answered while the page reads by itself: its row stood, and goes within 5 s', stoodRow && ms <= 5000, JSON.stringify([stoodRow, ms]));
      // 2. taken back: an agent here goes on with it; the promise must not stand
      github({ 'T-003': 'taken', 'T-004': 'taken' }); await asked(); await openProject(); await lineIs('You can close this computer.'); await delay(6000);
      t0 = await whileReading(() => report([{ id: 'w-3', state: 'started', where: 'here', harness: 'claude-code', task: 'T-003', pass: false }])); const stood = await page.evaluate(() => window.__then.promise);
      ms = await within('the promise to go', () => !/You can close this computer/.test((document.querySelector('.prj-page .kit-op-status-text') || {}).textContent || ''), t0);
      step('Pro: a task taken back while the page reads by itself: “You can close this computer” stood, and goes within 5 s', stood && ms <= 5000, JSON.stringify([stood, ms, (await head()).line]));
      await report([{ id: 'w-3', state: 'sent', where: 'cloud', harness: 'claude-code', task: 'T-003', pass: true }]); await report([{ id: 'w-3', state: 'started', where: 'cloud', harness: 'claude-code', task: 'T-003', pass: true }]);
      // 3. Home: a small report is no handoff, and its question comes and goes as soon
      await openHome(); await report([{ id: 'w-4', state: 'working', asks: true }]); t0 = Date.now(); ms = await within('the question on Home', () => /T-004 waits for your answer/.test((document.querySelector('.hn-card') || {}).textContent || ''), t0);
      step('Pro Home: a question an agent reports without a handoff is there at the next look', ms <= 8000, ms + ' ms');
      await report([{ id: 'w-4', state: 'working', asks: false }]); t0 = Date.now(); ms = await within('the question to go', () => !/T-004 waits for your answer/.test((document.querySelector('.hn-card') || {}).textContent || ''), t0);
      step('Pro Home: and it goes at the next look', ms <= 8000, ms + ' ms');
      // 4. Home reads everything again, its rows are already on the way, and the question comes only then: its row must stay
      await delay(6000); await page.evaluate(() => { const real = window.fetch; let first = true; window.__held = false; const gate = new Promise((go) => { window.__go = go; });
        window.fetch = async (u, o) => { const r = await real(u, o); if (first && new URL(String((u && u.url) || u), location.href).pathname === '/api/needs') { first = false; window.__held = true; await gate; } return r; };
        document.dispatchEvent(new CustomEvent('curator:changed')); });
      await until('the rows on their way', () => window.__held, null, 20000); await report([{ id: 'w-4', state: 'working', asks: true }]); t0 = Date.now();
      const asksOnHome = () => /T-004 waits for your answer/.test((document.querySelector('.hn-card') || {}).textContent || ''); ms = await within('the question beside a slow reading', asksOnHome, t0);
      await page.evaluate(() => window.__go()); await delay(2500); const stays = await page.evaluate(asksOnHome);
      step('Pro Home: a question that comes while Home reads everything again is there at the next look, and stays when that older reading ends', ms <= 8000 && stays, JSON.stringify([ms, stays]));
      await report([{ id: 'w-4', state: 'working', asks: false }]); await within('it to go', () => !/T-004 waits for your answer/.test((document.querySelector('.hn-card') || {}).textContent || ''), Date.now());
      await openProject();
    }
    // …and sent anew, as it was before the question: nobody took it yet
    await report([{ id: 'w-4', state: 'stopped' }]); await report([{ id: 'w-4', state: 'sent', where: 'cloud', harness: 'antigravity', task: 'T-004', pass: true }]);
    // ── one could not leave ──
    github({ 'T-003': 'taken', 'T-004': 'half' }); await asked(); await openProject(); await lineIs('1 still here.'); h = await head();
    step(L + ': one still here: the line, and the button stays Take it to the cloud', h.line === sentence + ' 1 task in the cloud, 1 still here.' && h.acts[1] === 'Take it to the cloud', JSON.stringify([h.line, h.acts]));
    step(L + ': the row: first, only Not now, and the merge under it keeps the page’s one next thing', h.needs[0].reason === 'T-004 Price list was not sent' && h.needs[0].buttons.length === 1 && /^Not now/.test(h.needs[0].buttons[0]) && h.needs[1].primary === true && !h.needs[0].primary, JSON.stringify(h.needs));
    step(L + ': the grey words of the one that stayed are as before', h.grey.Antigravity.replace(/\d+ \w+ ago|just now/, '') === greyBefore.Antigravity.replace(/\d+ \w+ ago|just now/, ''), JSON.stringify([h.grey, greyBefore]));
    await shot(level + '-5-not-sent');
    const number = h.count; await press('.prj-page .kit-home-need:first-child button'); await delay(500); h = await head();
    step(L + ': Not now puts it away, and it stays in the number', !h.needs.some((n) => /not sent/.test(n.reason)) && h.count === number, JSON.stringify([number, h.count, h.needs]));
    await page.evaluate(async () => { const j = await (await fetch('/api/needs/snooze')).json(); for (const i of j.items) await fetch('/api/needs/snooze', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: i.key }) }); });
    // ── nobody came in time ──
    github({ 'T-003': 'taken', 'T-004': 'late' }); await asked(); await openProject(); await lineIs('not taken yet.'); h = await head();
    step(L + ': nobody took it in time: the row, no promise, and Bring it back', h.line === sentence + ' 1 task in the cloud, 1 not taken yet.' && h.needs[0].reason === 'T-004 Price list was not taken' && h.needs[0].buttons.length === 1 && h.acts[1] === 'Bring it back' && h.grey.Antigravity === 'in the cloud · not taken yet', JSON.stringify([h.line, h.needs[0], h.grey, h.acts]));
    await shot(level + '-5b-not-taken');
    // ── the morning: finished there, not asked for yet ──
    github({ 'T-003': 'back', 'T-004': 'back' }); await asked(); await openProject(); await lineIs('finished in the cloud.'); h = await head();
    step(L + ': finished overnight: said, and Bring it back stays', h.line === sentence + ' 2 tasks finished in the cloud.' && h.acts[1] === 'Bring it back', JSON.stringify([h.line, h.acts]));
    await shot(level + '-5c-finished');
    {
      // The trial of 1 January 2027: Home went on saying "in the cloud" of what GitHub had shown finished. The agents still report both as out.
      await openHome(); let z = await home(); const all = z.rows.map((r) => r.text + ' ' + r.sub);
      step(L + ' Home says the same as the project: finished, and nothing stands in the cloud', all.filter((x) => /2 tasks finished in the cloud/.test(x)).length === 1 && !all.some((x) => /(is|are) in the cloud/.test(x)) && !z.cloud.length && (level === 'simple' || z.onCards.length === 2 && z.onCards.every((x) => /finished in the cloud$/.test(x))) && !/working on/.test(await page.evaluate(() => document.getElementById('view-root').innerText)), JSON.stringify([all, z.cloud, z.onCards]));
      await shot(level + '-5d-home-finished');
      // ── STOP: one row for the project, on both pages; its Not now is one for both ──
      github({ 'T-003': 'taken', 'T-004': 'stop' }); await asked(); await openProject(); await lineIs('2 stopped.'); h = await head();
      step(L + ': STOP is one row, no task is called “not taken”', h.needs.filter((x) => x.reason === 'The cloud agents are stopped').length === 1 && /pull request #14\. To let them go on, take it off on GitHub and press Run now\./.test(h.needs.find((x) => x.reason === 'The cloud agents are stopped').detail) && !h.needs.some((x) => /not taken/.test(x.reason)) && h.grey.Antigravity === 'in the cloud · stopped', JSON.stringify([h.line, h.needs, h.grey]));
      await shot(level + '-5e-stopped');
      await openHome(); z = await home(); const st = z.rows.filter((r) => /The cloud agents are stopped/.test(r.text + r.sub));
      step(L + ' Home: the same row, once, with Review… and Not now', st.length === 1 && !z.rows.some((r) => /in the cloud/.test(r.text + r.sub)) && st[0].buttons.length === 2 && /Review/.test(st[0].buttons[0]), JSON.stringify(z.rows));
      await shot(level + '-5f-home-stopped');
      await press('.hn-list [data-need="' + st[0].key + '"] .hn-meta button'); await until('the project behind Review…', (x) => (document.querySelector('.prj-page .kit-op-title') || {}).textContent === x, P, 40000);
      step(L + ' Home: Review… opens the project', true);
      // The label is off again. Simple's Home asks nothing by itself: the row goes with the next look, here the project's page.
      github({ 'T-003': 'taken', 'T-004': 'sent' }); await asked(); await openProject(); await lineIs('You can close this computer.');
    }
    // ── Home ──
    github({ 'T-003': 'taken', 'T-004': 'sent' });
    if (level === 'pro') {
      // Home is open while an agent reports that it sent T-004: the sign goes from The Curator to the cloud, once, then all is at rest.
      await report([{ id: 'w-3', state: 'started' }]); await report([{ id: 'w-4', state: 'stopped' }]); await openHome(); await until('at rest', () => !document.getAnimations().some((a) => a.playState === 'running'), null, 15000);
      await page.evaluate(() => { window.__went = []; window.__still = false; const look = () => { const g = document.querySelector('.hw-map .kl-sign[data-sign="pc:cloud"]'); if (g) { const r = g.getBoundingClientRect(); window.__went.push(Math.round(r.left)); } if (!window.__still) requestAnimationFrame(look); }; requestAnimationFrame(look); });
      await report([{ id: 'w-4', state: 'sent', where: 'cloud', harness: 'antigravity', task: 'T-004', pass: true }]);
      await until('the sign on the new line', () => window.__went.length > 3, null, 45000); await until('its end', () => !document.querySelector('.hw-map .kl-sign, .hw-map .kl-glow'), null, 15000); await delay(3000);
      const went = await page.evaluate(() => { window.__still = true; return { n: window.__went.length, from: window.__went[0], to: window.__went[window.__went.length - 1], moving: document.getAnimations().filter((a) => a.playState === 'running').length }; });
      step('Pro Home: sent to the cloud: a sign travels from The Curator to the cloud, then nothing moves', went.n > 3 && went.to > went.from + 20 && went.moving === 0, JSON.stringify(went));
    } else await report([{ id: 'w-3', state: 'started' }]);
    await openHome(); let hm = await home(); const row = hm.rows.find((r) => /in the cloud/.test(r.text + r.sub));
    step(L + ' Home: the one row, with its press and Not now', !!row && hm.rows.filter((r) => /in the cloud/.test(r.text + r.sub)).length === 1 && row.buttons[0] === 'Bring it back' && row.buttons.length === 2 && !row.primary && (level === 'pro' ? row.text === '2 tasks are in the cloud' && /^shop-site · since \d\d:\d\d$/.test(row.sub) : row.text === 'Project shop-site' && /^2 tasks are in the cloud since \d\d:\d\d$/.test(row.sub)), JSON.stringify(hm.rows));
    step(L + ' Home: it stands under the merge', hm.rows.findIndex((r) => /in the cloud/.test(r.text + r.sub)) > hm.rows.findIndex((r) => /your merge/.test(r.text + r.sub)), JSON.stringify(hm.rows));
    if (level === 'pro') {
      step('Pro Home: where the tasks are: each once, in the cloud box, and no card repeats it', hm.cloud.slice().sort().join() === 'T-003,T-004' && hm.tasks.length === 2 && !hm.onCards.length, JSON.stringify(hm.tasks));
      const cc = hm.cards.find((c) => c.task === 'T-003'); const ag = hm.cards.find((c) => c.task === 'T-004');
      step('Pro Home: a card names one project, the one of its task, though Claude Code used no-plan last', !!cc && !!ag && cc.project === P && ag.project === P && /^shop-site( · last save .*)?$/.test(cc.line) && /^shop-site/.test(ag.line), JSON.stringify(hm.cards));
      const at = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); return { here: b('.hw-here').right, cloud: b('.hw-cloud').left, line: !!document.querySelector('.hw-map path.kl-line[data-line="pc:cloud"]') }; });
      step('Pro Home: one computer, no backup: the cloud stands beside it, with a line', at.cloud > at.here && at.line, JSON.stringify(at));
      await press('.hw-here .hm-pc-agent[data-hm-task="T-003"]');
      await until('the project of that task', (x) => (document.querySelector('.prj-page .kit-op-title') || {}).textContent === x && /T-003/.test(document.querySelector('.prj-page').textContent), P, 40000);
      step('Pro Home: a press on the card opens its task, in its own project', true); await shot(level + '-6-card-pressed');
      await openHome(); hm = await home();
    }
    if (level === 'pro') {
      // Second reading: Antigravity saved about T-004 here after it was sent; that is no start. Nobody took T-004 on GitHub.
      const said = await page.evaluate(() => [...document.querySelectorAll('[data-hc-worker]')].map((n) => n.getAttribute('data-hw-say')));
      step('Pro Home, In the cloud: a task nobody took is "sent", never "started"; the taken one is "started"', said.some((x) => /T-004 · sent /.test(x)) && !said.some((x) => /T-004 · started/.test(x)) && said.some((x) => /T-003 · started /.test(x)), JSON.stringify(said));
    }
    await shot(level + '-6-home');
    await page.evaluate(() => { window.__writes = []; window.__copied = ''; });
    const n = hm.rows.length; await press('.hn-list [data-hm-act="pass-back"]'); await delay(200);
    const after = await page.evaluate(() => ({ text: window.__copied, writes: window.__writes, btn: document.querySelector('.hn-list [data-hm-act="pass-back"]').textContent }));
    step(L + ' Home: the press copies the way back and says so; nothing is sent', /^Bring shop-site back\./.test(after.text) && after.writes.length === 0 && /Copied/.test(after.btn), JSON.stringify([after.text.slice(0, 80), after.writes, after.btn]));
    for (const w of [375, 600, 900]) { await page.setViewport(w, 812, 1); await delay(500); const wide = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollWidth - m.clientWidth; }); step(L + ' Home, ' + w + ' px: nothing is cut off sideways', wide <= 1, wide); await shot(level + '-6-home-' + w); }
    await page.setViewport(1440, 1000, 1);
    // ── brought back: T-004 runs here again, T-003 finishes there ──
    await report([{ id: 'w-3', state: 'working', pass: false }, { id: 'w-4', state: 'started', where: 'here', pass: false }]);
    await openHome(); hm = await home();
    step(L + ' Home: brought back, the row is gone', hm.rows.length === n - 1 && !hm.rows.some((r) => /in the cloud/.test(r.text + r.sub)), JSON.stringify(hm.rows));
    if (level === 'pro') step('Pro Home: T-003 finishes in the cloud, T-004 is here again', hm.cloud.join() === 'T-003' && hm.tasks.filter((t) => /T-003/.test(t)).length === 1 && hm.onCards.length === 1 && /T-004/.test(hm.onCards[0]) && !/in the cloud$/.test(hm.onCards[0]), JSON.stringify([hm.tasks, hm.onCards]));
    await shot(level + '-7-home-back');
    github({ 'T-003': 'taken', 'T-004': 'here' }); await asked(); await openProject(); await lineIs('1 still here.'); h = await head();
    step(L + ': the project after that: one finishes there, one is here again', h.line === sentence + ' 1 task in the cloud, 1 still here.' && !h.needs.some((n) => /not sent|not taken/.test(n.reason)), JSON.stringify([h.line, h.acts, h.needs]));
    await shot(level + '-7-project-back');
    // ── a project without a plan ──
    await openProject('no-plan'); h = await head();
    step(L + ': a project without a plan has the button too', h.acts[1] === 'Take it to the cloud', JSON.stringify(h.acts));
    await press('#prj-pass'); await delay(250); const np = await page.evaluate(() => window.__copied);
    step(L + ': its words speak of no plan', /take no-plan to the cloud/.test(np) && !/save the plan/i.test(np) && /Copied\. Paste it to Claude to start\.$/.test((await head()).line), (await head()).line);
    // ── the clipboard refuses ──
    await openProject('no-plan'); await page.evaluate(() => { window.__refuse = true; document.execCommand = () => false; }); await press('#prj-pass'); await delay(400);
    step(L + ': a refused clipboard is said, never “Copied”', !/Copied\./.test((await head()).line) && /Could not copy/.test(await page.evaluate(() => document.body.innerText)), (await head()).line);
  }
  if (DUMP) writeFileSync(DUMP.replace(/\.json$/, '-' + LEVEL + '.json'), JSON.stringify(dumps, null, 1));
} catch (err) {
  step('the walk ran to its end', false, err && err.stack);
  console.log(log.split('\n').slice(-15).join('\n'));
} finally {
  if (conn) { try { await conn.close(); } catch { /* gone */ } }
  if (browser) { try { await browser.close(); } catch { /* gone */ } }
  child.kill('SIGKILL'); try { ghSrv.close(); } catch { /* gone */ }
  try { rmSync(base, { recursive: true, force: true }); } catch { /* the system clears it */ }
}
console.log(`\n${LEVEL}: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
