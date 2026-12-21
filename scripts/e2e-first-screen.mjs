#!/usr/bin/env node
/**
 * e2e-first-screen.mjs — A NEW COMPUTER, in a real browser with real pointer presses (LIVE_LOCAL; v4.21.1, P13 and P14).
 *
 *   A · NO DOMAIN YET (P13): Your brain shows three equal ways to begin and New domain only once; "Get it from
 *       GitHub" opens Setup › Add this computer, whose first step starts from GitHub's copy; connected to a
 *       repository (a local bare one that records every push), the domains are on the page without a reload, and
 *       the repository received nothing and is byte-identical.
 *   B · A WINDOWS PC WHERE THE CLAUDE APP WAS NEVER OPENED (P14; fixtures/win-claude): the reason and Check again
 *       stand above the skill downloads, inside the window at 1440 and 900, narrow and wide; Check again says
 *       when nothing changed; after the app was opened, "quit it"; once quit, Connect.
 *
 * Isolated: temp user data, knowledge folder and home; no network but localhost; every server stopped by PID.
 *   node scripts/e2e-first-screen.mjs [--shots <dir>]
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
function step(name, ok, detail) { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 900))); } return !!ok; }
if (!findBrowser()) { console.log('⊘ e2e-first-screen: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-first-'));
const servers = [];
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
async function start(name, extraEnv = {}, extraArgs = []) {
  const dir = path.join(base, name);
  const w = { domains: path.join(dir, 'domains'), userData: path.join(dir, 'userdata'), home: path.join(dir, 'home') };
  for (const d of Object.values(w)) mkdirSync(d, { recursive: true });
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  const port = await freePort();
  Object.assign(env, { HOME: w.home, PORT: String(port), CURATOR_TEST_USER_DATA_DIR: w.userData, CURATOR_TEST_DOMAINS_DIR: w.domains, CURATOR_TEST_INSTALL_HOME: w.home, CURATOR_NO_OPEN: '1' }, extraEnv);
  const child = spawn(process.execPath, [...SERVER_PRELOAD, ...extraArgs, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: 'ignore' });
  servers.push(child);
  w.origin = 'http://localhost:' + port;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(w.origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  return w;
}
/** Every file of a folder with its bytes, as one hash. */
function hashOf(dir) {
  const h = createHash('sha256');
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else h.update(path.relative(dir, p)).update(readFileSync(p)); } };
  walk(dir); return h.digest('hex');
}
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Dana', GIT_AUTHOR_EMAIL: 'dana@example.com', GIT_COMMITTER_NAME: 'Dana', GIT_COMMITTER_EMAIL: 'dana@example.com' } });

let browser = null, conn = null;
try {
  // The backup of "another computer": a bare repository with a hook that records every push.
  const remote = path.join(base, 'my-knowledge.git');
  const seed = path.join(base, 'seed');
  mkdirSync(path.join(seed, 'early-computing', 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(seed, 'early-computing', 'CLAUDE.md'), '# Early computing\n');
  writeFileSync(path.join(seed, 'early-computing', 'wiki', 'index.md'), '# Index\n\n- [[concepts/algorithm]]\n');
  writeFileSync(path.join(seed, 'early-computing', 'wiki', 'concepts', 'algorithm.md'), '---\ntitle: Algorithm\n---\n# Algorithm\n');
  git(base, 'init', '--bare', '-q', remote);
  git(seed, 'init', '-q', '-b', 'main'); git(seed, 'add', '-A'); git(seed, 'commit', '-qm', 'Backup'); git(seed, 'push', '-q', remote, 'main');
  const received = path.join(base, 'received');
  writeFileSync(path.join(remote, 'hooks', 'pre-receive'), `#!/bin/sh\ncat >> "${received}"\n`, { mode: 0o755 });
  const remoteBefore = hashOf(remote);

  const A = await start('a');
  const disk = path.join(base, 'c');
  const user = path.join(disk, 'Users', 'Dana', 'AppData');
  mkdirSync(path.join(user, 'Local', 'Packages', 'Claude_pzs8sxrjxfjjc'), { recursive: true });
  mkdirSync(path.join(user, 'Roaming'), { recursive: true });
  const B = await start('b', { CURATOR_TEST_INSTALL_PLATFORM: 'win32', CURATOR_TEST_INSTALL_HOME: 'C:\\Users\\Dana', CURATOR_FIXTURE_WIN_DISK: disk }, ['--import', path.join(REPO, 'scripts', 'fixtures', 'win-claude', 'preload.mjs')]);

  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const until = async (label, fn, arg, ms = 15000) => {
    const t0 = Date.now();
    for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(120); }
  };
  const press = async (sel) => {
    await until(sel, (s) => !!document.querySelector(s), sel);
    await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'nearest' }), sel); await delay(350);
    const h = await page.evaluate((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, ok: r.width > 0 && !el.disabled && !!hit && (hit === el || el.contains(hit)) }; }, sel);
    if (!h.ok) throw new Error('covered, disabled or off screen: ' + sel);
    await page.click(h.x, h.y);
  };
  const type = async (sel, text) => { await press(sel); await page.send('Input.insertText', { text }); await delay(150); };
  const text = (sel) => page.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
  const shot = async (name) => { if (!SHOTS) return; await delay(350); const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const at = async (w, name) => { await page.setViewport(w, 900, 1); await delay(350); await shot(name + '-' + w); };
  const closeSetup = async () => { if (await page.evaluate(() => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && !!d.querySelector('[aria-label="Close Setup"]'); })) await press('#setup-dock [aria-label="Close Setup"]'); await delay(300); };

  console.log('\nA · no domain yet');
  await page.navigate(A.origin + '/');
  await until('the rail', () => !!document.querySelector('#rail .rail-btn[data-view="domains"]')); await delay(1200);
  await closeSetup();
  await press('#rail .rail-btn[data-view="domains"]');
  await until('the three ways', () => !!document.querySelector('.dm-ways'));
  const ways = await page.evaluate(() => { const b = [...document.querySelectorAll('.dm-ways button')].map((x) => ({ t: x.innerText.trim(), primary: x.classList.contains('btn-primary') })); return { b, news: [...document.querySelectorAll('button')].filter((x) => x.innerText.trim() === 'New domain').length }; });
  step('three equal ways to begin, no primary, and New domain once on the screen', ways.b.map((x) => x.t).join('|') === 'New domain|Use existing folder|Get it from GitHub' && !ways.b.some((x) => x.primary) && ways.news === 1, ways);
  await at(1440, 'first-screen'); await at(900, 'first-screen');
  step('nothing is cut at 900', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.dm-ways button')].every((b) => { const r = b.getBoundingClientRect(); return r.right <= window.innerWidth && r.width > 0; })));
  await page.setViewport(1440, 900, 1); await delay(300);
  await press('#dm-new-domain-btn');
  step('New domain in the card opens its form', !!(await until('the form', () => !!document.getElementById('dm-lc-name')).catch(() => null)));
  await press('#dm-lc-cancel');
  await press('#dm-empty-github-btn');
  await until('Add this computer', () => !!document.querySelector('#setup-dock #su-bk-repo'));
  const flow = await text('#setup-dock');
  step('it opens Setup › Add this computer at Backup, starting from GitHub’s copy, and says it only downloads', /Add this computer/.test(flow) && /Start from GitHub’s copy/.test(flow) && /This only downloads your knowledge folder: nothing on GitHub changes\./.test(flow) && !/Send this computer’s folder/.test(flow), flow.slice(0, 700));
  await at(1440, 'first-flow'); await at(900, 'first-flow');
  await page.setViewport(1440, 900, 1); await delay(300);
  await type('#su-bk-repo', 'file://' + remote);
  await type('#su-bk-token', 'github_pat_' + 'A'.repeat(22) + '_' + 'b'.repeat(59));
  await until('Connect Backup can be pressed', () => { const b = document.getElementById('su-bk-go'); return !!b && !b.disabled; });
  await press('#su-bk-go');
  step('connected: the domain is on the page behind, with no reload', !!(await until('the domain', () => !document.querySelector('.dm-ways') && !!document.querySelector('#sidebar [data-domain-slug="early-computing"]'), null, 30000).catch(() => null)), (await text('#main')).slice(0, 300));
  await until('the connected step', () => /Connected to your backup on GitHub/.test(document.getElementById('setup-dock').innerText));
  await shot('first-flow-connected-1440');
  await delay(6000);   // the app's own reads after a connect
  step('GitHub received nothing, and the repository there is byte-identical', !existsSync(received) && hashOf(remote) === remoteBefore, existsSync(received) ? readFileSync(received, 'utf8') : 'changed');

  console.log('\nB · the Claude app was never opened (Windows)');
  await page.navigate(B.origin + '/');
  await until('the rail', () => !!document.querySelector('#rail .rail-btn[data-view="domains"]')); await delay(1200);
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', flow: 'harness', args: { harness: 'claude-desktop', role: 'knowledge' } } })); });
  await press('#su-continue');
  const blocked = () => until('the reason', () => { const c = document.querySelector('.su-blocked'); const go = c && c.querySelector('.btn-primary'); const dl = document.getElementById('su-skill-my-curator'); if (!c || !go || !dl || go.disabled) return null;
    const r = go.getBoundingClientRect(); return { code: c.getAttribute('data-su-blocked'), go: go.innerText.trim(), text: c.innerText, above: r.bottom <= dl.getBoundingClientRect().top, seen: r.top >= 0 && r.bottom <= window.innerHeight, agent: /Let my agent do it|Copy the prompt/.test(document.getElementById('setup-dock').innerText) }; });
  let b = await blocked();
  step('the reason, the three steps and Check again, in sight and above the skill downloads', b.code === 'config_not_found' && b.go === 'Check again' && b.above && b.seen && !b.agent && /Open the Claude app and sign in/.test(b.text) && /right-click its icon in the tray/.test(b.text), b);
  await at(1440, 'first-claude-never-opened'); await at(900, 'first-claude-never-opened');
  b = await blocked(); step('the same at 900', b.above && b.seen, b);
  await page.setViewport(1440, 900, 1); await delay(300);
  await press('#su-wide'); await delay(600);
  b = await blocked(); step('the same in the wide form', b.code === 'config_not_found' && b.above && b.seen, b);
  await at(1440, 'first-claude-never-opened-wide'); await at(900, 'first-claude-never-opened-wide');
  await page.setViewport(1440, 900, 1); await delay(300);
  await press('#su-check-again');
  step('Check again answers when nothing changed', !!(await until('the answer', () => /Checked just now: it is still the same\./.test(document.querySelector('.su-blocked').innerText)).catch(() => null)));
  // The person opens Claude and signs in: it makes its settings file, and it runs.
  mkdirSync(path.join(user, 'Roaming', 'Claude'), { recursive: true });
  writeFileSync(path.join(user, 'Roaming', 'Claude', 'claude_desktop_config.json'), '{}\n');
  writeFileSync(path.join(disk, 'claude-running'), '');
  await press('#su-check-again');
  step('opened, not quit: it says to quit it, from the tray', !!(await until('quit it', () => { const c = document.querySelector('[data-su-blocked="app_running"]'); return c && /Quit the Claude app first/.test(c.innerText) && /tray/.test(c.innerText); }).catch(() => null)));
  await shot('first-claude-running-1440');
  unlinkSync(path.join(disk, 'claude-running'));
  await press('#su-connect-quit');
  step('opened once and quit: Connect is there', !!(await until('Connect', () => { const c = document.getElementById('su-connect'); return !!c && !c.disabled && !document.querySelector('.su-blocked'); }).catch(() => null)));
  await shot('first-claude-ready-1440');
  step('nothing was written before Connect was pressed', readFileSync(path.join(user, 'Roaming', 'Claude', 'claude_desktop_config.json'), 'utf8') === '{}\n');
} catch (e) { step('the run finished', false, String(e && e.stack)); } finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  for (const c of servers) { try { c.kill('SIGTERM'); } catch { /* gone */ } }
  await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
