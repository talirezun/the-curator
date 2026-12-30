#!/usr/bin/env node
/**
 * e2e-put-away.mjs — every warning: its fix really fixes, and it can be put away (v4.26.0; owner, 2026-12-28, picture 9).
 * One real server, a real git repository beside it, invented data, REAL pointer presses at coordinates (elementFromPoint).
 *
 *   §1 a refused backup: one card, one number on Home, the rail, the widget's reading and Backup
 *   §2 Not now: the small line, the number stays, also after a restart; Show; nothing was sent by it
 *   §3 one day later it is back; Back up now sends for real, and the row goes by itself; the next refusal is a new row
 *   §4 the cut handoff: the press copies the words for that agent; saved again whole, the card goes; OK is for one save
 *   §5 while something else is saved: one quiet line on Backup, which goes by itself
 *
 *   node scripts/e2e-put-away.mjs            SHOTS=<dir> keeps the pictures (1440 and 375, dark and light)
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import * as kit from './test-helpers/press-kit.mjs';
import { CdpPage } from './visual/cdp.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const ok = (c, name, d) => { if (c) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))); } };
if (!kit.findBrowser()) { console.log('⊘ e2e-put-away: no browser found, skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-put-'));
const remote = path.join(base, 'remote.git'), home = path.join(base, 'home'), domains = path.join(home, 'Knowledge'), user = path.join(base, 'data');
for (const d of [domains, user]) mkdirSync(d, { recursive: true });
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
writeFileSync(path.join(user, '.curator-config.json'), JSON.stringify({ domainsPath: domains }), { mode: 0o600 });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { CURATOR_NO_OPEN: '1', HOME: home, CURATOR_TEST_USER_DATA_DIR: user, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_INSTALL_HOME: home, CURATOR_TEST_LOG_FALLBACK_DIR: path.join(base, 'logs'),
  DOTENV_CONFIG_PATH: path.join(base, 'none.env'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const origin = `http://localhost:${port}`;
let child = null;
async function start() {
  child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/api/version')).ok) return; } catch { /* not yet */ } await delay(150); }
  throw new Error('the server did not start');
}
async function stop() { const c = child; child = null; if (!c) return; const gone = new Promise((r) => c.once('exit', r)); c.kill(); await Promise.race([gone, delay(5000)]); }
const get = async (at) => (await fetch(origin + at)).json();
const post = async (at, body, method = 'POST') => { const r = await fetch(origin + at, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return { ok: r.ok, body: await r.json().catch(() => null) }; };
const wiki = (slug) => { const d = path.join(domains, 'reading', 'wiki', 'concepts'); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, slug + '.md'), `---\ntitle: ${slug}\n---\n\n# ${slug}\n\nSynthetic.\n`); };
/** An agent's save, made by the store itself in a process of its own. */
const save = (nextStep) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
  const WS = await import(${JSON.stringify(path.join(REPO, 'src/brain/working-state.js'))});
  try { await WS.createProject('reading', 'balcony'); } catch {}
  const r = await WS.saveWorkingState('reading', { project: 'balcony', scope: 'main', harness: 'antigravity', headline: 'Boxes for the balcony', nowState: 'Two boxes are planted.', nextSteps: [${JSON.stringify(nextStep)}] });
  process.stdout.write(JSON.stringify({ kind: r.saveKind || r.kind || null, notes: r.notes || null }));`], { env, encoding: 'utf8' }));
const hook = path.join(remote, 'hooks', 'pre-receive');
const refuse = () => writeFileSync(hook, '#!/bin/sh\necho "not today" >&2\nexit 1\n', { mode: 0o755 });
const allow = () => rmSync(hook, { force: true });
const sentPages = () => { try { return execFileSync('git', ['--git-dir=' + remote, 'ls-tree', '-r', '--name-only', 'main'], { encoding: 'utf8' }); } catch { return ''; } };

let b = null;
try {
  wiki('first'); writeFileSync(path.join(domains, 'reading', 'CLAUDE.md'), '# reading\n\nA synthetic domain.\n');
  await start();
  const set = await post('/api/sync/setup', { repoUrl: 'file://' + remote, token: ['ghp', 'E2Eput'.padEnd(36, '0')].join('_'), mode: 'push' });
  ok(set.ok, 'control: Backup is connected to a real repository', set);

  b = await kit.openBrowser();
  const page = await CdpPage.create(b.conn);
  const view = (v) => page.evaluate((x) => { localStorage.setItem('curator-next-view', x); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); }, v);
  const until = async (label, fn, arg, ms = 25000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + label + ' — ' + await page.evaluate(() => document.getElementById('view-root')?.innerText.slice(0, 900).replace(/\n+/g, ' / ')) + ' · ' + JSON.stringify([(await get('/api/needs/snooze')).items, (await get('/api/sync/status')).needs, (await get('/api/sync/status')).lastSync])); await delay(120); } };
  const text = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), sel);
  const press = async (sel, t = null) => { await kit.settled(page); await kit.pressSel(page, sel, t); };
  const open = async (v) => { await view(v); await kit.goto(page, origin + '/next/'); await until(v + ' is drawn', () => { const r = document.getElementById('view-root'); return r && r.innerText.trim().length > 20 && !document.querySelector('#view-root [aria-busy="true"]'); }); await kit.settled(page); };
  const shots = async (name) => {
    if (!SHOTS) return;
    for (const w of [1440, 375]) for (const theme of ['dark', 'light']) {
      await page.setViewport(w, w === 375 ? 812 : 900, 2);
      await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); }, theme);
      await delay(350); await kit.settled(page);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path.join(SHOTS, `notice-${name}-${w}-${theme}.png`), Buffer.from(data, 'base64'));
    }
    await page.setViewport(1440, 900, 1); await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  };
  await page.setViewport(1440, 900, 1);
  await kit.goto(page, origin + '/api/version'); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); });
  const NEED = '.hn-need[data-need="backup:last-run-failed"]:not(.hn-put-item)';
  const PUT_NEED = '.hn-put-item[data-need="backup:last-run-failed"]';
  /** The number of what needs the person, in each place that says one. */
  const numbers = async () => ({ home: Number((await text('#view-root .hm-lvl-count') || '').replace(/\D/g, '') || 0), rail: Number(await page.evaluate(() => document.querySelector('#rail .rail-btn[data-view="home"] .rail-need')?.textContent.replace(/\D/g, '') || 0)), widget: (await get('/api/glance')).badge });
  const same = (n) => n.home === n.rail && n.rail === n.widget && n.home > 0;

  console.log('\n§1 a refused backup');
  refuse(); wiki('second');
  const no = await post('/api/sync/sync');
  ok(!no.ok, 'control: the repository refuses', no.body);
  await open('home');
  await until('the row', (s) => document.querySelector(s), NEED);
  const row = await text(NEED);
  const clockLbl = await page.evaluate((s) => document.querySelector(s + ' [data-put-away]')?.getAttribute('aria-label') || '', NEED);
  ok(/The last backup failed/.test(row) && /Back up now/.test(row) && clockLbl === 'Not now · back tomorrow', '★ the fix first, then the quiet Not now clock', { row, clockLbl });
  const n0 = await numbers(); ok(same(n0), '★ one number: Home, the rail, the widget and the menu bar', n0);
  await shots('failed-card');

  console.log('\n§2 Not now');
  await press(NEED + ' [data-put-away]');
  await until('the fold button', () => document.getElementById('hn-more'));
  const line = await text('#hn-more');
  ok(/1 put off, back tomorrow/.test(line) && !(await text(NEED)), '★ the row is gone, the fold says it', line);
  ok(!/Nothing needs you/.test(await text('#view-root')), 'and nothing is called clear');
  const n1 = await numbers(); ok(same(n1) && n1.home === n0.home, '★ the number stays, everywhere the same', n1);
  ok(!/second/.test(sentPages()), 'nothing was sent by it: Not now is never a yes');
  ok(await page.evaluate(() => document.activeElement !== document.body), 'the focus is on the page, not lost');
  await shots('failed-line');
  await stop(); await start();   // the app knows of the failed backup by itself (brain/last-failure.js)
  await open('home');
  await until('the fold button after a restart', () => document.getElementById('hn-more'));
  ok(!(await text(NEED)) && same(await numbers()), '★ after a restart it still holds');
  await open('sync');
  const live = await until('Backup’s line', () => document.querySelector('#syn-live')?.innerText);
  ok(!/The last backup failed/.test(live) && !/is backed up/.test(live) && /1 snoozed on this computer only · back tomorrow/.test(await text('#view-root .kit-put')), '★ Backup: put off there too, and not called backed up', [live, await text('#view-root .kit-put')]);
  await press('#view-root .kit-put button');
  await until('back on Backup', () => /The last backup failed/.test(document.querySelector('#syn-live')?.innerText || ''));
  ok(true, '★ Show brings it back');
  await press('#syn-live [data-put-away]');
  await until('put off on Backup', () => document.querySelector('#view-root .kit-put'));

  console.log('\n§3 a day later; the fix');
  const file = path.join(user, 'needs-snooze.json');
  const aged = JSON.parse(readFileSync(file, 'utf8')); for (const e of aged.items) { e.snoozedAt = new Date(Date.parse(e.snoozedAt) - 864e5).toISOString(); e.until = new Date(Date.parse(e.until) - 864e5).toISOString(); }
  writeFileSync(file, JSON.stringify(aged));
  await open('home');
  await until('the row a day later', (s) => document.querySelector(s), NEED);
  ok(true, '★ one day later the row is back by itself');
  await press(NEED + ' [data-put-away]'); await until('put off once more', () => document.getElementById('hn-more'));
  await press('#hn-more'); await until('the fold open', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true');
  await press(PUT_NEED + ' [data-put-back]'); await until('shown again', (s) => document.querySelector('#view-root ' + s), NEED);
  allow();
  await press(NEED + ' .hn-acts button', 'Back up now');
  await until('the backup is done', () => /backed up/i.test(document.querySelector('#syn-live')?.innerText || ''), null, 40000);
  ok(/concepts\/second\.md/.test(sentPages()), '★ Back up now really sends: the page is in the repository');
  await open('home');
  await until('Home without the row', (s) => !document.querySelector(s) && !document.querySelector('.hn-put-item'), NEED);
  ok(true, '★ the row went by itself');
  refuse(); wiki('third'); await post('/api/sync/sync');
  await open('home'); await until('a new refusal', (s) => document.querySelector(s), NEED);
  ok(true, '★ the same thing happening again is a new row');
  allow(); await post('/api/sync/sync');

  console.log('\n§4 the cut handoff');
  const s1 = save('Water the boxes on the north side every second morning and write down how much each one took. '.repeat(9));
  ok((s1.notes || []).some((n) => /nextSteps: truncated/.test(n)), 'control: the store cut a next step', s1);
  const CUT = '#view-root .kit-notice-error';
  const openProject = async () => { await page.evaluate(() => { localStorage.setItem('curator-next-view', 'memory'); }); await open('memory'); if (!(await text('.prj-page'))) await press('#sidebar button, .ap-row button, #view-root button', 'balcony'); await until('the project', () => document.querySelector('.prj-last')); await kit.settled(page); };
  await openProject();
  const cut = await until('the card', (s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' '), CUT);
  ok(/^Antigravity’s last handoff lost some words\. The end of a next step was cut\..*copies.* Ask Antigravity to save it again OK$/.test(cut), '★ whose, what, the press and OK', cut);
  await shots('happened');
  await page.evaluate(() => { window.__copied = null; const w = async (t) => { window.__copied = t; }; try { navigator.clipboard.writeText = w; } catch { Object.defineProperty(navigator, 'clipboard', { value: { writeText: w } }); } });
  await press(CUT + ' button', 'Ask Antigravity');
  const words = await until('the words are copied', () => window.__copied);
  ok(/project balcony/.test(words) && /nextSteps: truncated/.test(words) && /save_working_state/.test(words), '★ the press copies the words for that agent, with what was cut', words);
  save('Water the boxes on the north side every second morning.');
  await openProject();
  ok(!(await text(CUT)), '★ saved again whole: the card goes by itself', await text(CUT));
  save('Write down how much water each box took, and on which day it was the last time. '.repeat(10));
  await openProject(); await until('the card of a new cut save', (s) => document.querySelector(s), CUT);
  await press(CUT + ' button', '^\\s*OK$');
  await until('OK takes it away', (s) => !document.querySelector(s), CUT);
  await stop(); await start(); await openProject();
  ok(!(await text(CUT)), '★ OK holds after a restart', await text(CUT));
  save('Turn the boxes a little so that every side gets sun, and note which plant grew most. '.repeat(10));
  await openProject();
  ok(/lost some words/.test(await text(CUT)), '★ cut once more: a new card');

  console.log('\n§5 nothing to do');
  await open('sync');
  await page.evaluate(async () => { const a = [...document.scripts].map((s) => s.src).find((s) => /\/next\/app\.js/.test(s)); window.__app = await import(a); window.__end = window.__app.beginDomainWrite('reading', 'ingest'); });
  const q = await until('the quiet line', () => document.querySelector('#sync-busy')?.innerHTML);
  ok(/A source is being added to reading\. Back up now works again after it\./.test(q) && !/kit-notice|<button/.test(q), '★ one quiet line with its ring, no card and no button', q);
  await shots('nothing-to-do');
  await page.evaluate(() => window.__end());
  await until('the line goes', () => !document.querySelector('#sync-busy'));
  ok(true, '★ and it goes by itself');
  ok(!existsSync(path.join(domains, 'needs-snooze.json')) && !/snooze/.test(sentPages()), 'what was put away stays on this computer');
} catch (e) { failed++; console.log('  ✗ stopped: ' + (e && e.stack || e)); } finally {
  if (b) await b.close(); await stop(); rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-put-away: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
