// scripts/test-helpers/idle-page.mjs — what a page costs to DRAW while nothing happens on it (v4.19.1).
//
// Used by scripts/resource-gate.mjs (§ "drawing"). One isolated server over the one consistent world
// (scripts/fixtures/world-v412: an agent in use now, projects, Backup connected), one Chrome of its
// own, one tab. A page is opened, left alone, and the CPU time of the browser's renderer and GPU
// processes is read by process from Chrome itself (SystemInfo.getProcessInfo), so nothing else on
// the computer is in the figure.
//
//   const I = await openIdlePages();      null when there is no browser
//   await I.open('tasks')                 one of PAGES
//   await I.measure(20_000)               { renderer, gpu, browser } in % of one core, + what moves
//   await I.close()
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from '../visual/browser.js';
import { CdpConnection, CdpPage } from '../visual/cdp.js';
import { buildWorld, SERVER_PRELOAD, PROJECT } from '../fixtures/world-v412/world.mjs';
import { teamTasks } from '../fixtures/team-v419/tasks.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** name → { view, open(steps) }. `pro`: with Pro on. `live`: the world must have an agent in use now, or the figure is of a calmer page. `tasks`: is the project shared, with one task in progress? */
export const PAGES = Object.freeze({
  home: { view: 'home', live: true, ready: '.hm-page:not(:has([aria-busy])) .kit-band-quiet', what: 'Home, an agent in use now' },
  work: { view: 'home', pro: true, live: true, ready: '.wk-page .wk-using', what: 'Pro’s Home, an agent in use now' },
  projects: { view: 'memory', ready: '#sidebar .cur-sb-row', what: 'the list of projects' },
  tasks: { view: 'memory', tasks: true, project: true, ready: '[data-task], [id^="prj-task-"]', what: 'Tasks, one in progress' },
  project: { view: 'memory', project: true, ready: '.prj-page .rd-tile', what: 'a project where nobody works' },
  setup: { view: 'home', press: ['#rail-setup'], ready: '#su-title', what: 'Setup open over Home' },
  backup: { view: 'sync', ready: '#main h1', what: 'Backup' },
  ask: { view: 'chat', press: ['.chat-conv-row', '#chat-thread [data-ans-map]'], ready: '.cst canvas', settle: 9000, what: 'Ask, an answer with the map' },
  domains: { view: 'domains', drawing: false, ready: '#sidebar .cur-sb-row', what: 'Your brain' },
  shared: { view: 'shared', drawing: false, ready: '#main h1', what: 'Team’s brain' },
  settings: { view: 'settings', drawing: false, ready: '#main h1, #main h2', what: 'Settings' },
  ingest: { view: 'ingest', drawing: false, ready: '#sidebar .cur-sb-row, #main h1', what: 'Add' },
  look: { view: 'home', drawing: false, look: true, ready: '#lk', what: 'Look' },
});

export async function openIdlePages({ headless = true, dpr = 2 } = {}) {
  if (!findBrowser()) return null;
  const base = mkdtempSync(path.join(os.tmpdir(), 'curator-idle-page-'));
  let child = null; let browser = null; let conn = null; let page = null;
  const stopServer = async () => {
    if (child && child.exitCode === null) {
      const c = child;
      const gone = new Promise((r) => c.once('exit', r));
      c.kill('SIGTERM');
      await Promise.race([gone, delay(4000)]);
      if (c.exitCode === null) { c.kill('SIGKILL'); await Promise.race([gone, delay(2000)]); }
    }
    child = null;
    if (page) { try { await page.evaluate(() => { window.__curatorTasksFakeOff = true; }); } catch { /* gone */ } }
  };
  const close = async () => {
    try { if (conn) await conn.close(); } catch { /* gone */ }
    try { if (browser) await browser.close(); } catch { /* gone */ }
    page = null;
    await stopServer();
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    const W = buildWorld(base);
    const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
    const env = { ...process.env };
    for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
    Object.assign(env, W.env, { PORT: String(port), CURATOR_NO_OPEN: '1' });
    const origin = `http://localhost:${port}`;
    const startServer = async () => {
      if (child && child.exitCode === null) return;
      child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: 'ignore' });
      let up = false;
      for (let i = 0; i < 150 && !up; i++) { try { up = (await fetch(origin + '/api/version')).ok; } catch { /* not yet */ } if (!up) await delay(200); }
      if (!up) throw new Error('the server did not start');
    };
    await startServer();
    browser = await launchBrowser({ headless, extraArgs: ['--disable-features=BackForwardCache'] });
    conn = await CdpConnection.connect(browser.wsUrl);
    page = await CdpPage.create(conn);
    await page.setViewport(1440, 900, dpr);
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });   // a window in front, as far as the page knows

    const until = async (what, sel, ms = 30_000) => {
      const end = Date.now() + ms;
      for (;;) {
        let v = false;
        try { v = await page.evaluate((s) => !!document.querySelector(s), sel); } catch { v = false; }
        if (v) return;
        if (Date.now() > end) throw new Error(`timed out waiting for ${what} (${sel})`);
        await delay(150);
      }
    };
    /** A real press at the control's point. */
    const press = async (sel, text = null) => {
      await until('the control', sel);
      const at = await page.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.includes(t)); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel, text);
      if (!at) throw new Error('no control ' + sel + ' ' + (text || ''));
      await page.click(at.x, at.y);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    };
    let script = null;
    const open = async (name) => {
      const p = PAGES[name];
      await startServer();
      if (script) { await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = null; }
      if (p.tasks) {
        const answer = teamTasks({ viewer: 'ana' });
        script = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = window.fetch; const a = ${JSON.stringify(JSON.stringify(answer))}; window.fetch = (u, o) => (!window.__curatorTasksFakeOff && /\\/api\\/memory\\/[^/]+\\/[^/]+\\/tasks$/.test(String(u && u.url ? u.url : u)) ? Promise.resolve(new Response(a, { status: 200, headers: { 'Content-Type': 'application/json' } })) : real(u, o)); })();` })).identifier;
      }
      await page.navigate(origin + '/api/version');
      await page.evaluate((v) => fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v }) }).then((r) => r.status), p.pro ? 'pro' : 'simple');
      await page.evaluate((v) => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', v); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, p.view);
      await page.navigate(origin);
      await delay(1500);
      if (p.project) { await press('#sidebar .cur-sb-row', PROJECT); await until('the project', '.prj-page .rd-tile'); }
      for (const s of p.press || []) { await press(s); await delay(1200); }
      if (p.look) {
        await until('Home', PAGES.home.ready);
        await page.evaluate(() => { const b = document.createElement('button'); b.dataset.hmAct = 'look'; document.getElementById('view-root').appendChild(b); b.click(); b.remove(); });
      }
      await until(p.what, p.ready);
      if (p.live && !await page.evaluate(() => fetch('/api/presence').then((r) => r.json()).then((j) => (j.here || []).some((h) => h.inUseNow === true)))) throw new Error('no agent is in use now: ' + p.what + ' would be measured on a calmer page');
      await delay(p.settle || 4000);
    };
    const info = async () => {
      const { processInfo } = await conn.send('SystemInfo.getProcessInfo');
      const t = { renderer: 0, gpu: 0, browser: 0 };
      for (const x of processInfo) { const k = x.type === 'GPU' ? 'gpu' : x.type; if (k in t) t[k] += x.cpuTime; }
      return { at: performance.now(), t };
    };
    /** Every animation that is running now: "name on tag.class ×n". An endless one is marked. */
    const moving = () => page.evaluate(() => {
      const n = new Map();
      for (const a of document.getAnimations()) {
        if (a.playState !== 'running') continue;
        const e = a.effect; const el = e && e.target;
        const k = (a.animationName || a.transitionProperty || 'script') + ' on ' + (el ? el.tagName.toLowerCase() + '.' + String((el.getAttribute && el.getAttribute('class')) || '').split(' ')[0] : '?') + ((e && e.pseudoElement) || '') + (e && e.getComputedTiming().iterations === Infinity ? ' (endless)' : '');
        n.set(k, (n.get(k) || 0) + 1);
      }
      return [...n].map(([k, v]) => k + ' ×' + v);
    });
    const measure = async (ms = 20_000) => {
      const a = await info(); await delay(ms); const b = await info();
      const pc = (k) => 100 * (b.t[k] - a.t[k]) / ((b.at - a.at) / 1000);
      return { renderer: pc('renderer'), gpu: pc('gpu'), browser: pc('browser') };
    };
    const screenshot = async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    return { page, conn, open, measure, moving, screenshot, press, until, stopServer, startServer, close };
  } catch (err) { await close(); throw err; }
}
