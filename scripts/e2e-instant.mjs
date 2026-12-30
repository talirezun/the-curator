#!/usr/bin/env node
/**
 * e2e-instant.mjs — v4.22.0, package "instant" (owner, 2026-12-22: "the app needs some time to notice it").
 * LIVE_LOCAL: a real server and a real browser on an EMPTY synthetic computer.
 *
 * After each first step the page is watched every 50 ms: when do Setup (open), the rail's two numbers and the
 * page behind (Home) say what a RELOAD says? The reload is the truth, so no expected words are written here.
 * Every step goes through the page's own fetch to the app's real route (the rule's one place); the steps marked
 * "pressed" are done with real pointer presses in the app's own screens.
 *
 *   node scripts/e2e-instant.mjs [--measure] [--only <regex>] [--watch <s>] [--shots <dir>]
 *        --measure prints the table and judges nothing (it was run on the code before the rule).
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';
import { makeFakeGithub } from './fixtures/fake-github.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const MEASURE = args.includes('--measure');
const ONLY = opt('--only', null) ? new RegExp(opt('--only', '')) : null;
const WATCH = Number(opt('--watch', MEASURE ? '24' : '6')) * 1000;
const SHOTS = opt('--shots', null);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
/** The contract: within one second of the answer. */
const LIMIT = 1000;
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 900))); } };
if (!findBrowser()) { console.log('⊘ e2e-instant: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-instant-'));
const W = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
for (const d of Object.values(W)) mkdirSync(d, { recursive: true });
mkdirSync(path.join(W.home, '.gemini', 'config'), { recursive: true }); writeFileSync(path.join(W.home, '.gemini', 'config', 'mcp_config.json'), '{}\n');
const code = path.join(W.home, 'code', 'kite'); mkdirSync(code, { recursive: true });
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Dana', GIT_AUTHOR_EMAIL: 'dana@example.com', GIT_COMMITTER_NAME: 'Dana', GIT_COMMITTER_EMAIL: 'dana@example.com' } });
git(code, 'init', '-q', '-b', 'main'); writeFileSync(path.join(code, 'CLAUDE.md'), '# Kite\n'); git(code, 'add', '-A'); git(code, 'commit', '-qm', 'Start');
const remote = path.join(base, 'my-knowledge.git'); git(base, 'init', '--bare', '-q', '-b', 'main', remote);
writeFileSync(path.join(base, 'no-ps.txt'), '');

const rows = [];
let browser = null; let conn = null; let srv = null; let gh = null;
try {
  gh = makeFakeGithub();
  const dana = gh.account(100, 'dana-demo');
  gh.repo('dana-demo/kite', { people: { 100: 'write' } });
  const TOKEN = gh.token(dana);
  const ghUrl = await gh.listen();
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  const port = await freePort();
  Object.assign(env, { HOME: W.home, PORT: String(port), CURATOR_TEST_USER_DATA_DIR: W.userData, CURATOR_TEST_DOMAINS_DIR: W.domains, CURATOR_TEST_INSTALL_HOME: W.home, CURATOR_NO_OPEN: '1',
    CURATOR_TEST_GITHUB_API: ghUrl, CURATOR_TEST_BRIDGE_PS: path.join(base, 'no-ps.txt'), DOTENV_CONFIG_PATH: path.join(base, 'no-env'), GIT_CONFIG_GLOBAL: '/dev/null' });
  srv = spawn(process.execPath, [...SERVER_PRELOAD, '--import', path.join(REPO, 'scripts', 'fixtures', 'instant-stub.mjs'), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', args.includes('--log') ? 'inherit' : 'ignore'] });
  const O = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* starting */ } await delay(200); }
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const until = async (label, fn, arg, ms = 20000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };

  /** The watcher, in the page: every surface's words, each 50 ms, with ages left out. */
  function watcher() {
    // Home's word on the background Health scan comes and goes by itself: no step's business.
    const clean = (t) => String(t || '').replace(/(NEEDS YOU\s+)?Nothing needs you( · \d+ domains? not checked yet)?/gi, '').replace(/\bChecking…?\b/gi, '§').replace(/\b(just now|now|\d+ (sec|second|min|minute|hr|hour|day)s?( ago)?|a moment ago)\b/gi, '~').replace(/\s+/g, ' ').trim();
    const read = () => {
      const q = (s) => document.querySelector(s);
      const dock = q('#setup-dock');
      const rs = q('#rail-setup'); const rh = q('#rail .rail-btn[data-view="home"]');
      return { setup: dock && !dock.hidden ? clean(dock.innerText) : '', railSetup: rs ? rs.getAttribute('aria-label') : '', railHome: rh ? rh.getAttribute('aria-label') : '', page: clean((q('#view-root') || {}).innerText) };
    };
    const X = window.__i = { log: [], from: null, reads: 0, read };
    const real = window.fetch;   // a real press has no other moment than its own answer
    window.fetch = (u, i) => { const p = real(u, i); if (/connect\/overview/.test(String(u))) X.reads++; if (i && i.method && i.method !== 'GET') p.then(async (r) => { if (!X.arm) return; X.arm = false; if (/event-stream/.test(r.headers.get('content-type') || '')) await r.clone().text(); X.from = performance.now(); }, () => {}); return p; };
    let last = {};
    setInterval(() => { const now = read(); for (const k of Object.keys(now)) if (now[k] !== last[k]) { X.log.push({ t: performance.now(), k, v: now[k] }); } last = now; }, 50);
  }
  const boot = async (view) => {
    await page.evaluate((v) => { localStorage.setItem('curator-next-view', v); }, view).catch(() => {});
    await page.navigate(O + '/');
    await until('the page', () => !!document.querySelector('#view-root')?.firstElementChild && window.__curatorBooted);
    await until('Setup', () => { const d = document.getElementById('setup-dock'); if (!d) return false; if (d.hidden || !d.innerText.trim()) { document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: {} })); return false; } return !/Checking/.test(d.innerText); });
    await page.evaluate(watcher);
    await delay(1500);
  };
  await page.navigate(O + '/api/version');
  await boot('home');
  // The server's first check of the projects runs once, some seconds after the first reading: let it pass.
  await delay(11000);

  const call = (method, url, body) => page.evaluate(async ({ method, url, body }) => {
    let init = { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) };
    const r = await fetch(url, init);
    const text = await r.text();
    window.__i.from = performance.now();
    let j = null; try { j = JSON.parse(text); } catch { j = { text: text.slice(-600) }; }
    return { status: r.status, j };
  }, { method, url, body });
  const must = (r, what) => { if (r.status >= 400 || (r.j && r.j.ok === false)) throw new Error(what + ': ' + JSON.stringify(r).slice(0, 500)); return r.j; };

  /** One first step, watched, then judged against a reload. */
  const measure = async (name, doIt, { view = 'home', noPage = false, limit = LIMIT } = {}) => {
    if (ONLY && !ONLY.test(name)) { if (name.startsWith('pressed')) await boot(view); await doIt(); return; }
    await boot(view);
    const before = await page.evaluate(() => { window.__i.log.length = 0; window.__i.reads = 0; return window.__i.read(); });
    await doIt();
    await delay(WATCH);
    const { log, from, reads } = await page.evaluate(() => ({ log: window.__i.log, from: window.__i.from, reads: window.__i.reads }));
    if (SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name.replace(/\W+/g, '-') + '.png'), Buffer.from(data, 'base64')); }
    await boot(view); await delay(2500);
    const truth = await page.evaluate(() => window.__i.read());
    const out = {};
    for (const k of ['setup', 'railSetup', 'railHome', 'page']) {
      if (k === 'page' && noPage) { out[k] = { same: true }; continue; }
      const seen = log.filter((e) => e.k === k);
      const end = seen.length ? seen[seen.length - 1].v : before[k];
      if (end !== truth[k]) { out[k] = { never: true, end, truth: truth[k] }; continue; }
      if (!seen.length) { out[k] = { same: true }; continue; }
      // The first moment it said the truth, and kept to it (a "Checking…" in between is not the old state).
      let at = seen[seen.length - 1].t;
      for (let i = seen.length - 1; i >= 0 && seen[i].v === truth[k]; i--) at = seen[i].t;
      out[k] = { ms: Math.max(0, Math.round(at - from)) };
    }
    rows.push({ name, out });
    const say = (o) => (o.never ? '> ' + WATCH / 1000 + ' s' : o.same ? '·' : (o.ms / 1000).toFixed(2) + ' s');
    console.log(`  ${name.padEnd(34)} Setup ${say(out.setup).padEnd(9)} rail Setup ${say(out.railSetup).padEnd(9)} rail Home ${say(out.railHome).padEnd(9)} page ${say(out.page)}`);
    if (args.includes('--why')) for (const [k, o] of Object.entries(out)) if (o.never) { let i = 0; while (o.end[i] === o.truth[i] && i < 1e5) i++; console.log(`      ${k}: shown "…${o.end.slice(Math.max(0, i - 60), i + 120)}" | reload "…${o.truth.slice(Math.max(0, i - 60), i + 120)}"`); }
    if (!MEASURE) step(`${name}: Setup is read once or twice for it, never more`, reads >= 1 && reads <= 2, reads);
    if (!MEASURE) for (const [k, o] of Object.entries(out)) step(`${name}: ${k} says it at once`, o.same || o.ms <= limit, o);
  };

  // A real pointer press, hit-tested.
  const press = async (sel) => {
    await until(sel, (s) => { const e = document.querySelector(s); return !!e && !e.disabled; }, sel);
    await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await delay(300);
    const h = await page.evaluate((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, ok: !!hit && (hit === el || el.contains(hit)) }; }, sel);
    if (!h.ok) throw new Error('covered or off screen: ' + sel);
    await page.click(h.x, h.y);
  };
  const type = async (sel, text) => { await press(sel); await page.evaluate((s) => document.querySelector(s).select(), sel); await page.send('Input.insertText', { text }); await delay(150); };
  const arm = () => page.evaluate(() => { window.__i.arm = true; });
  const byText = (sel, text) => page.evaluate(({ sel, text }) => { const e = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim() === text); if (e) e.setAttribute('data-e2e', text); return !!e; }, { sel, text });
  const KEY = 'AIza' + 'Synthetic0Key0For0A0Test0Only000000';
  const plan = async (body, dir = '') => { const p = must(await call('POST', `/api/setup/connect${dir}/plan`, body), 'plan'); if (!p.token) throw new Error('nothing to write: ' + JSON.stringify(p).slice(0, 900)); return must(await call('POST', `/api/setup/connect${dir}/apply`, { token: p.token }), 'apply'); };
  let run = null;
  const undo = async (id) => { const p = must(await call('POST', '/api/setup/connect/undo-plan', { runId: id }), 'undo-plan'); must(await call('POST', '/api/setup/connect/undo', { token: p.token }), 'undo'); };

  await measure('API key saved', async () => must(await call('POST', '/api/config/api-keys', { geminiApiKey: KEY }), 'key'));
  await measure('API key replaced', async () => must(await call('POST', '/api/config/api-keys', { geminiApiKey: KEY.replace('Test', 'Next') }), 'key'));
  await measure('API key removed', async () => must(await call('POST', '/api/config/api-keys/disconnect', { provider: 'gemini' }), 'key'));
  must(await call('POST', '/api/config/api-keys', { geminiApiKey: KEY }), 'key');
  await measure('domain created', async () => must(await call('POST', '/api/domains', { displayName: 'Early Machines' }), 'domain'));
  await measure('domain renamed', async () => must(await call('PUT', '/api/domains/early-machines', { displayName: 'Old Machines' }), 'rename'));
  await measure('domain deleted', async () => {
    const { basis } = must(await call('GET', '/api/domains/old-machines/delete-preview'), 'delete-preview');   // v4.26.0: a delete nobody was shown is refused
    must(await call('DELETE', '/api/domains/old-machines', { confirm: 'old-machines', basis }), 'delete');
  });
  must(await call('POST', '/api/domains', { displayName: 'Kites' }), 'domain');
  const source = path.join(base, 'cards.txt'); writeFileSync(source, 'A punched card has 80 columns.\n'.repeat(20));
  await measure('pressed: first source, in Add', async () => {
    // Home's box is drawn once a domain and a key are there: it follows both changes above by itself.
    await until('Home\'s ask box', () => !!document.querySelector('[data-hm-act="add"]'));
    await press('[data-hm-act="add"]');
    await until('the file field', () => { const e = document.getElementById('ing-file-input'); return !!e && !e.disabled; }); await delay(800);
    const { root } = await page.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#ing-file-input' });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [source] });
    const id = await until('the paid button', () => { const e = [...document.querySelectorAll('#ing-add-btn, #ing-submit-btn, #ing-queue-start-btn')].find((b) => !b.disabled); return e && e.id; });
    await arm(); await press('#' + id);
    await until('the source to be read', () => window.__i.from !== null, null, 30000);
    // The page holds its finished bar 0.4 s before the run is over (ingest.js): counted here, not hidden.
  }, { noPage: true, limit: 1500 });
  await measure('agent connected', async () => { run = (await plan({ harness: 'antigravity', role: 'knowledge', parts: ['mcp'] })).runId; });
  await measure('agent removed (undo)', async () => undo(run));
  await measure('agent connected again', async () => { run = (await plan({ harness: 'antigravity', role: 'knowledge', parts: ['mcp'] })).runId; });
  await measure('agent removed', async () => { const p = must(await call('POST', '/api/setup/connect/remove-plan', { harness: 'antigravity' }), 'remove-plan'); must(await call('POST', '/api/setup/connect/remove', { token: p.token }), 'remove'); });
  await plan({ harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
  await measure('skills added', async () => { await plan({ harness: 'antigravity', role: 'build', parts: ['skills'] }); });
  await measure('project created', async () => must(await call('POST', '/api/memory/kites/projects', { project: 'kite', brief: '# Kite\n\nA synthetic project.\n' }), 'project'));
  await measure('project folder set', async () => must(await call('PUT', '/api/setup/projects/kites/kite/repo', { path: code }), 'folder'));
  let instr = null;
  await measure('instructions added', async () => { instr = (await plan({ domain: 'kites', project: 'kite', files: ['CLAUDE.md'] }, '/instructions')).runId; });
  await measure('instructions undone', async () => undo(instr));
  await measure('computer named', async () => must(await call('PUT', '/api/computers/this', { name: 'Kite desk' }), 'name'));
  await measure('Backup connected', async () => must(await call('POST', '/api/sync/setup', { repoUrl: 'file://' + remote, token: 'github_' + 'pat_' + 'A'.repeat(22) + '_' + 'b'.repeat(59), mode: 'push' }), 'backup'));
  // The same with real pointer presses, in the app's own screens, Setup open beside them.
  await call('POST', '/api/config/api-keys/disconnect', { provider: 'gemini' });
  await measure('pressed: API key, in Settings', async () => {
    await press('#rail .rail-btn[data-view="settings"]'); await until('the tab', () => /AI model & keys/.test(document.body.innerText)); await delay(600); await byText('#view-root button, #view-root [role="tab"]', 'AI model & keys'); await press('[data-e2e="AI model & keys"]');
    await press('[data-stg-change="key:gemini"]'); await type('#replace-input-gemini', KEY); await arm(); await press('[data-save-key="gemini"]');
  }, { noPage: true });
  await measure('pressed: New domain, in Your brain', async () => { await press('#dm-new-domain-btn'); await type('#dm-lc-name', 'Garden'); await arm(); await press('#dm-lc-submit'); }, { view: 'domains', noPage: true });
  await measure('pressed: Rename this computer, in Backup', async () => { await press('#syn-cn-rename'); await type('#cn-name-input', 'Garden desk'); await arm(); await press('#cn-save'); }, { view: 'sync', noPage: true });
  await measure('GitHub token saved', async () => must(await call('PUT', `/api/github-access/code:dana-demo`, { token: TOKEN, repo: 'dana-demo/kite' }), 'token'));
  if (args.includes('--json')) writeFileSync(opt('--json', ''), JSON.stringify(rows, null, 1));
} catch (e) { step('the run finished', false, String(e && e.stack)); } finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  try { if (srv) srv.kill('SIGTERM'); } catch { /* gone */ }
  try { if (gh) await gh.close(); } catch { /* gone */ }
  await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
