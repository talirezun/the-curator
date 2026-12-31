#!/usr/bin/env node
/**
 * e2e-delete-card.mjs — BROWSER (v4.26.0). The one delete card and the one line afterwards, in the real app over invented data,
 * every press a real pointer press: an agent's handoffs, a project, a domain; a save meanwhile; Undo; something made anew.
 *   node scripts/e2e-delete-card.mjs [--shots <folder>]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, appendFileSync, existsSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeDomain, HERE } from './test-helpers/work-world.mjs';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';   // no request leaves, no Finder

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); } };
if (!findBrowser()) { console.log('⊘ e2e-delete-card: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-delete-'));
const ud = path.join(base, 'ud'), domains = path.join(base, 'domains'), home = path.join(base, 'home');
for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
const conf = path.join(ud, '.curator-config.json');
const config = (level) => { const c = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')) : {}; writeFileSync(conf, JSON.stringify({ ...c, uiDetail: level, computerName: 'Studio Mac' }), { mode: 0o600 }); };
config('simple');
const D = 'projects', P = 'exhibit-site';
writeDomain(domains, D, [P]);
const env = { ...process.env, CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, CURATOR_TEST_INSTALL_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(base, 'none') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
/** A real save, by a process of its own, as an agent app makes it. */
const save = (headline, harness = 'claude-code') => execFileSync(process.execPath, ['--input-type=module', '-e', `
  const WS = await import(${JSON.stringify(path.join(REPO, 'src', 'brain', 'working-state.js'))});
  const r = await WS.saveWorkingState('${D}', { project: '${P}', scope: '${harness}', harness: '${harness}', headline: ${JSON.stringify(headline)}, nowState: ${JSON.stringify((headline + ' is written down here. ').repeat(20))}, nextSteps: ['Go on'] });
  if (!r.ok) { console.error(JSON.stringify(r)); process.exit(1); }`], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const state = path.join(domains, D, 'state', P); const dir = path.join(state, 'handoffs');

for (const w of ['The wall panel', 'The floor plan', 'The lighthouse page', 'The ticket desk']) save(w);
save('Three rooms compared', 'codex'); await delay(1100); save('The entrance is drawn');
const G = 'balcony-garden';
writeDomain(domains, G, ['herb-shelf', 'watering-plan']);
mkdirSync(path.join(domains, G, 'raw'), { recursive: true });
for (let n = 1; n < 7; n++) writeFileSync(path.join(domains, G, 'raw', 'seed-list-' + n + '.pdf'), 'x');
// Backup is on, and another computer has its file: only then "Your other computers follow" is said.
const gitDir = path.join(ud, 'git');
execFileSync('git', ['init', '-q', '--bare', gitDir], { stdio: 'ignore' });
writeFileSync(path.join(ud, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/no-such-brain.git', token: '', gitDir }) + '\n', { mode: 0o600 });
const { computerObject, serializeComputer } = await import('../src/brain/computers.js');
const { computersDir } = await import('../src/brain/paths.js');
mkdirSync(computersDir(domains), { recursive: true });
writeFileSync(path.join(computersDir(domains), 'cc22dd.json'), serializeComputer(computerObject({ name: 'Travel MacBook', nameSource: 'user', platform: 'darwin', siblings: [], installId: 'cc22dd', updatedAt: new Date().toISOString() })));

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 15000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  const press = async (sel) => {
    await until(sel, (x) => !!document.querySelector(x), sel);
    let last = null;
    for (let i = 0; i < 50; i++) {
      const p = await page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const h = document.elementFromPoint(cx, cy); return { x: cx, y: cy, ok: !!h && (h === el || el.contains(h)) }; }, sel);
      if (p && last && p.ok && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) { await page.click(p.x, p.y); return; }
      last = p; await delay(60);
    }
    throw new Error('press refused (covered or missing): ' + sel + ' ' + JSON.stringify(last));
  };
  const text = (sel) => page.evaluate((x) => [...document.querySelectorAll(x)].map((e) => e.innerText).join(' | '), sel);
  const focusIn = () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body);
  const theme = (t) => page.evaluate((x) => { document.documentElement.setAttribute('data-theme', x); }, t);
  const shots = async (name) => {
    if (!SHOTS) return;
    for (const [w, h] of [[1440, 900], [375, 812]]) for (const t of ['dark', 'light']) {
      await page.setViewport(w, h); await theme(t); await delay(450);
      const r = await page.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path.join(SHOTS, `${name}-${w}-${t}.png`), Buffer.from(r.data, 'base64'));
    }
    await page.setViewport(1440, 900); await theme('dark'); await delay(300);
  };
  const card = async () => { await until('the card', () => !!document.querySelector('.dc-card .dc-rows')); await delay(250); };
  const line = (re) => until('the line ' + re, (x) => { const t = document.querySelector('[data-toast-key="in-the-trash"]'); return !!t && new RegExp(x).test(t.innerText); }, re.source);
  const UNDO = '[data-toast-key="in-the-trash"] .cur-toast-act button';
  const view = (name) => page.evaluate(async (n) => { (await import('/next/app.js')).navigate(n); }, name);
  const trashTab = () => page.evaluate(async () => { const A = await import('/next/app.js'); A.requestSettingsSection('trash'); A.navigate('settings'); });
  const openProject = async (d, p) => { await view('memory'); await press(`#sidebar [data-mem-domain="${d}"][data-mem-project="${p}"]`); await until('the project', () => !!document.querySelector('#mem-ws-active')); await delay(700); };
  const pick = async (re) => {
    await until('the menu', (x) => [...document.querySelectorAll('[role="option"]')].some((o) => new RegExp(x).test(o.innerText.trim())), re);
    await page.evaluate((x) => { [...document.querySelectorAll('[role="option"]')].find((o) => new RegExp(x).test(o.innerText.trim())).setAttribute('data-e2e', 'pick'); }, re);
    await press('[data-e2e="pick"]');
  };
  const deleteProject = async (p) => { await press(`[data-prj-more="page"] [data-prj-menu-project="${p}"]`); await pick('^Delete'); await card(); };
  await page.setViewport(1440, 900); await page.navigate(origin); await delay(900);
  const scope = path.join(state, 'claude-code');

  // ── an agent's handoffs ───────────────────────────────────────────────
  await openProject(D, P);
  const ask = async () => { await press('#mem-ws-active'); await press('#reader-root [data-ws-delete]'); await card(); };
  await ask();
  step('the question has the agent and the number', /^Delete Claude.*’s 5 saves\?$/.test(await text('.dc-title')), await text('.dc-title'));
  step('what goes, and what is last again', /The entrance is drawn[\s\S]*Trash[\s\S]*Three rooms compared[\s\S]*Last again/.test(await text('.dc-rows')), await text('.dc-rows'));
  step('other computers follow: Backup is on and there is one', /other computers follow/.test(await text('.dc-card')));
  step('handoffs: Save history and agent stays connected', /The Save history goes too\. The agent stays connected to The Curator\./.test(await text('.dc-card')), await text('.dc-card'));
  step('nothing to type, no path', !(await page.evaluate(() => !!document.querySelector('.dc-card input[type="text"], .dc-card code'))) && !/\//.test(await text('.dc-card')));
  step('Keep it has the focus: Enter never deletes', (await page.evaluate(() => document.activeElement.id)) === 'dc-keep');
  await shots('1-handoffs-card');
  await press('#dc-keep'); await delay(300);
  step('Keep it: the card is gone, nothing moved, the focus is somewhere', !(await page.evaluate(() => !!document.querySelector('.dc-card'))) && existsSync(scope) && await focusIn());
  await ask(); save('Saved while the card was open'); await press('#dc-go');
  await until('said', () => /Something was saved here meanwhile/.test((document.querySelector('.dc-said') || {}).innerText || ''));
  step('a save meanwhile: refused, said, and the new number', /6 saves/.test(await text('.dc-title')) && existsSync(scope), await text('.dc-card'));
  await shots('2-handoffs-changed');
  await press('#dc-go'); await line(/6 saves are in the Trash/);
  step('gone from the folder, one line says so, without a path', !existsSync(scope) && !/\/Users|curator-trash/.test(await text('.cur-toast')), await text('.cur-toast'));
  await until('the page follows', () => /Three rooms compared/.test(document.querySelector('#view-root').innerText) && !/Saved while the card/.test(document.querySelector('#view-root').innerText)); await delay(400);
  step('the page shows the one before, the focus is somewhere', await focusIn());
  await shots('3-handoffs-line');
  await press(UNDO); await line(/are back/);
  step('Undo: the folder is back in one press', existsSync(path.join(scope, HERE, 'current.md')));
  await until('the page again', () => /Saved while the card was open/.test(document.querySelector('#view-root').innerText)); step('and the page shows it again', true);

  // ── Settings › Trash puts handoffs back with one press too ─────────────
  await ask(); await press('#dc-go'); await line(/in the Trash/); await press('[data-toast-key="in-the-trash"] .cur-toast-close');
  save('Made anew'); await trashTab();
  await until('the trash', () => !!document.querySelector('[data-trash-restore]'));
  step('the name is taken: Restore says the other name', /Restore as claude-code-restored/.test(await text('[data-trash-restore]')), await text('.trash-row'));
  rmSync(scope, { recursive: true }); await view('home'); await delay(400); await trashTab();
  await until('free again', () => { const b = document.querySelector('[data-trash-restore]'); return !!b && b.innerText.trim() === 'Restore'; });
  await press('[data-trash-restore]'); await until('restored', () => !document.querySelector('[data-trash-restore]'));
  step('Settings › Trash: one press puts handoffs back', existsSync(path.join(scope, HERE, 'current.md')));

  // ── a refused Undo: the page shows what stands there now ───────────────
  await openProject(D, P); await ask(); await press('#dc-go'); await line(/in the Trash/);
  await delay(900); mkdirSync(path.join(scope, HERE), { recursive: true }); writeFileSync(path.join(scope, HERE, 'current.md'), '# Working state — claude-code\n\n> Written meanwhile\n\n_Machine: ' + HERE + ' · Scope: claude-code · Saved: ' + new Date().toISOString() + ' · Harness: claude-code_\n');
  await press(UNDO); await line(/not put back/);
  await until('the page reads again', () => /Written meanwhile/.test(document.querySelector('#view-root').innerText), null, 5000).then(() => step('a refused Undo: the page shows the newer handoff', true), (e) => step('a refused Undo: the page shows the newer handoff', false, e.message));
  await press('[data-toast-key="in-the-trash"] .cur-toast-close');

  // ── a project ──────────────────────────────────────────────────────────
  await openProject(D, P); await deleteProject(P);
  step('a project: its name, what it holds, what stays', /^Delete exhibit-site\?$/.test(await text('.dc-title')) && /handoffs[\s\S]*Trash[\s\S]*Nothing in them changes[\s\S]*Stay/.test(await text('.dc-rows')), await text('.dc-card'));
  step('a project: GitHub, other computers, comeback and Trash lines', /The next backup removes it from GitHub, and your other computers follow\./.test(await text('.dc-card'))
    && /that one handoff comes back as a project with this name\./.test(await text('.dc-card'))
    && /The copy in the Trash is only on this computer, and nothing empties the Trash by itself\./.test(await text('.dc-card')), await text('.dc-card'));
  await shots('4-project-card');
  await page.pressKey('Escape'); await delay(250); step('Escape keeps it', existsSync(state) && await focusIn());
  await deleteProject(P); await press('#dc-go'); await line(/exhibit-site is in the Trash/);
  step('the project is gone from the folder', !existsSync(state)); await delay(900); step('the focus is somewhere', await focusIn());
  await shots('5-project-line');
  mkdirSync(path.join(state, 'codex', HERE), { recursive: true }); writeFileSync(path.join(state, 'codex', HERE, 'current.md'), '# From another computer\n');
  await press(UNDO); await line(/was not put back/);
  step('made anew meanwhile: said, both left', existsSync(path.join(state, 'codex')) && /Nothing is overwritten/.test(await text('.cur-toast')) && readdirSync(path.join(ud, '.curator-trash', 'projects')).some((x) => !x.endsWith('.json')), await text('.cur-toast'));
  await shots('6-undo-refused');
  await press(UNDO); await until('the trash', () => !!document.querySelector('.trash-row')); step('and it leads to the Trash', true);

  // ── a domain ───────────────────────────────────────────────────────────
  await view('domains'); await until('the list', (g) => [...document.querySelectorAll('#sidebar button')].some((b) => /garden/i.test(b.innerText)), G);
  // v4.26.2: a press held while the list is read again. The answer is kept back until the button is down, so the list is
  // painted under the finger every time, not only on a slow computer.
  await view('home'); await delay(600);
  await page.evaluate(() => { const real = window.fetch; window.__stats = new Promise((go) => { window.__letGo = go; });
    window.fetch = (u, o) => (/\/api\/domains\/stats/.test(String(u)) ? window.__stats.then(() => real(u, o)) : real(u, o)); window.__realFetch = real; });
  await view('domains');
  const ROW = `#sidebar .dm-row[data-domain-slug="${G}"]`;
  // The other domain: the garden's page may be the one that stands open already, and then a lost press would not be seen.
  const OTHER = `#sidebar .dm-row[data-domain-slug="${D}"]`;
  await until('the row', (x) => !!document.querySelector(x) && !document.querySelector(x).classList.contains('active'), OTHER); await delay(300);
  const at = await page.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, OTHER);
  const mouse = (type, buttons) => page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1, buttons });
  await mouse('mousePressed', 1); await page.evaluate(() => { window.__letGo(); window.fetch = window.__realFetch; }); await delay(700); await mouse('mouseReleased', 0);
  await until('its page', () => /projects/i.test((document.querySelector('.kit-op-title') || {}).innerText || ''), null, 3000)
    .then(() => step('a press held while the side list is painted anew is not lost', true), (e) => step('a press held while the side list is painted anew is not lost', false, e.message));
  await press(ROW); await until('its page', () => /garden/i.test((document.querySelector('.kit-op-title') || {}).innerText || '')); await delay(900);
  await press('#dm-more'); await pick('^Delete'); await card();
  step('a domain: pages, originals, projects', /6 original files[\s\S]*Trash[\s\S]*projects[\s\S]*herb-shelf[\s\S]*with their briefs, handoffs and history/.test(await text('.dc-rows')), await text('.dc-card'));
  step('originals only here: said', /6 original files are only on this computer/.test(await text('.dc-card')));
  step('a domain: GitHub, other computers and Trash lines', /The next backup removes it from GitHub, and your other computers follow\./.test(await text('.dc-card'))
    && /The copy in the Trash is only on this computer, and nothing empties the Trash by itself\./.test(await text('.dc-card')), await text('.dc-card'));
  await shots('7-domain-card');
  await press('#dc-go'); await line(/is in the Trash/);
  step('the domain is gone from the folder', !existsSync(path.join(domains, G))); await delay(1000); step('the focus is somewhere', await focusIn());
  await shots('8-domain-line');
  await press(UNDO); await line(/is back/);
  step('Undo: every original is back', readdirSync(path.join(domains, G, 'raw')).length === 6);
  await until('the list again', () => [...document.querySelectorAll('#sidebar button')].some((b) => /garden/i.test(b.innerText))); step('and it stands in the list', true);

  // ── a conversation in Ask ──────────────────────────────────────────────
  const c1 = '11111111-1111-4111-8111-111111111111', c2 = '22222222-2222-4222-8222-222222222222';
  const convDir = path.join(domains, G, 'conversations');
  mkdirSync(convDir, { recursive: true });
  const c1File = path.join(convDir, c1 + '.json');
  const nowIso = new Date().toISOString();
  writeFileSync(c1File, JSON.stringify({ id: c1, domain: G, title: 'Winter herbs on the sill', createdAt: nowIso, updatedAt: nowIso,
    messages: [{ role: 'user', content: 'Which herbs last?' }, { role: 'assistant', content: 'Rosemary and thyme.' }] }, null, 2));
  writeFileSync(path.join(convDir, c2 + '.json'), JSON.stringify({ id: c2, domain: G, title: 'Spring potting mix', createdAt: nowIso, updatedAt: nowIso,
    messages: [{ role: 'user', content: 'Perlite ratio?' }, { role: 'assistant', content: 'One part in four.' }] }, null, 2));
  await view('chat');
  const delConvBtn = `[data-conv-delete="${c1}"]`;
  await until('the conversation list', (sel) => !!document.querySelector(sel), delConvBtn);
  await press(delConvBtn); await card();
  step('a conversation: title, going + staying rows', /^Delete this conversation\?$/.test(await text('.dc-title'))
    && /Winter herbs on the sill[\s\S]*2 messages[\s\S]*in balcony-garden[\s\S]*Trash[\s\S]*Your pages[\s\S]*Pages saved from it stay[\s\S]*Stay/.test(await text('.dc-rows')), await text('.dc-card'));
  await shots('9-conversation-card');
  await press('#dc-go'); await line(/The conversation is in the Trash/);
  step('the conversation is gone from the folder', !existsSync(c1File));
  await until('removed from Ask list', (sel) => !document.querySelector(sel), delConvBtn);
  step('focus stays off body', await focusIn());
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    await page.setViewport(w, h); await delay(450);
    const at = await page.evaluate(() => {
      const t = document.querySelector('[data-toast-key="in-the-trash"]').getBoundingClientRect(), b = document.querySelector('.chat-composer').getBoundingClientRect();
      return { line: Math.round(t.bottom), box: Math.round(b.top), top: Math.round(t.top) };
    });
    step('the line stands above the box, on the screen, at ' + w, at.line <= at.box && at.top > 0, at);
  }
  await page.setViewport(1440, 900); await delay(300);
  await shots('9-conversation-line');
  await press(UNDO); await line(/is back/);
  step('Undo: the conversation file is back', existsSync(c1File));
  await until('back in Ask list', (sel) => !!document.querySelector(sel), delConvBtn);
  await press(delConvBtn); await card(); await press('#dc-go'); await line(/The conversation is in the Trash/);
  await press('[data-toast-key="in-the-trash"] .cur-toast-close');
  await trashTab();
  await until('conversation in Settings > Trash', () => /Winter herbs on the sill/.test((document.querySelector('.trash-list') || {}).innerText || ''));
  await press('[data-trash-kind="conversations"] [data-trash-restore]');
  await until('restored from Trash', () => !document.querySelector('[data-trash-kind="conversations"] [data-trash-restore]'));
  step('Settings › Trash: one press puts the conversation back', existsSync(c1File));
  step('outside Ask a message stands in its corner again', (await page.evaluate(() => getComputedStyle(document.querySelector('.cur-toast-region')).bottom)) === '20px');

  // ── several at once ────────────────────────────────────────────────────
  await view('chat'); await until('the list', (sel) => !!document.querySelector(sel), delConvBtn);
  const c2File = path.join(convDir, c2 + '.json');
  const was = [readFileSync(c1File, 'utf8'), readFileSync(c2File, 'utf8')];
  if (!(await page.evaluate(() => !!document.querySelector('#chat-select-btn')))) await press('#chat-list-tools');
  await press('#chat-select-btn');
  for (const id of [c1, c2]) await press(`[data-conv-select="${id}"]`);
  await press('#chat-bulk-delete'); await card();
  step('several: the question has the number and domain', /^Delete 2 conversations\?$/.test(await text('.dc-title')) && /2 conversations in balcony-garden/.test(await text('.dc-rows')), await text('.dc-card'));
  await press('#dc-go'); await line(/2 conversations are in the Trash/); await delay(400);
  step('several: both are gone, and it is said once', !existsSync(c1File) && !existsSync(c2File) && !/Deleted 2/.test(await text('.chat-conv-pane')), await text('.chat-conv-pane'));
  await press(UNDO); await line(/are back/);
  step('several: Undo brings both back, every byte', existsSync(c1File) && existsSync(c2File) && readFileSync(c1File, 'utf8') === was[0] && readFileSync(c2File, 'utf8') === was[1]);
} catch (e) { step('the run', false, e.stack || String(e)); console.log(log.slice(-600)); } finally {
  try { if (conn) conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill(); await delay(200); rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-delete-card: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
