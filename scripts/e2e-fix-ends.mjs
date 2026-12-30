#!/usr/bin/env node
/**
 * e2e-fix-ends.mjs — every fix button of a warning, pressed to its END (v4.26.0; owner: "wire it right so it will be useful
 * and working"). Per button: what the person sees, is the matter solved, does the row then go by itself.
 * One real server on one computer of world-computers.mjs (fake HOME, own folders, a local repository), invented
 * data, REAL pointer presses at coordinates. No model is called, nothing leaves this computer.
 *
 *   §1 Review… (an agent's question)    §3 Choose a model   §4 See which file
 *   §5 Fix in Setup: every row Home has with that button, each repaired by its own presses
 * Look and Orchestrate it: e2e-cloud-start.mjs. Read the task… and Answer…: e2e-team-people.mjs (1–5, 9).
 *
 *   node scripts/e2e-fix-ends.mjs            SHOTS=<dir> keeps a picture of each stop
 */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import * as kit from './test-helpers/press-kit.mjs';
import { CdpPage } from './visual/cdp.js';
import { buildComputers, SERVER_PRELOAD } from './world-computers.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const ok = (c, name, d) => { if (c) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200))); } };
if (!kit.findBrowser()) { console.log('⊘ e2e-fix-ends: no browser found, skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-ends-'));
const B = (await buildComputers(base, { computers: 2 })).computers[1];   // the Travel MacBook: older instructions, two agents
const D = 'early-computing', P = 'exhibit-site', AT = D + '/' + P;
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
Object.assign(env, B.env, { CURATOR_NO_OPEN: '1', CURATOR_TEST_LOG_FALLBACK_DIR: path.join(base, 'logs'), DOTENV_CONFIG_PATH: path.join(base, 'none.env') });

// A model nobody serves any more, picked long ago; its follower costs more, so The Curator waits for a choice.
const cfgFile = path.join(B.userData, '.curator-config.json');
writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), selectedModels: { gemini: 'gemini-2.5-flash-lite' } }, null, 2), { mode: 0o600 });
// OpenCode's entry names a folder that is gone; Claude Code lost one of its two skills.
const OC = path.join(B.home, '.config', 'opencode', 'opencode.json');
writeFileSync(OC, readFileSync(OC, 'utf8').replaceAll(path.join(path.dirname(B.home), 'app'), path.join(base, 'gone')));
rmSync(path.join(B.home, '.claude', 'skills', 'curator-continuity'), { recursive: true, force: true });
// A file with a key in it that went to GitHub before The Curator left such files out.
const SECRET = path.join(B.domains, D, 'credentials.json');
writeFileSync(SECRET, '{ "note": "an invented file" }\n');
const git = (...a) => execFileSync('git', ['--git-dir', B.gitDir, '--work-tree', B.domains, ...a], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' });
git('add', '-f', SECRET); git('commit', '-q', '-m', 'an older version sent it'); git('push', '-q', 'origin', 'main');
/** The planner's plan, saved by the store itself in a process of its own, as its agent does it. */
const plan = (task) => { const r = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
  const WS = await import(${JSON.stringify(path.join(REPO, 'src/brain/working-state.js'))});
  const me = 'claude-code/${B.machine}';
  let cur = await WS.readOrchestration(${JSON.stringify(D)}, ${JSON.stringify(P)});
  if (!cur.on) { await WS.setOrchestration(${JSON.stringify(D)}, ${JSON.stringify(P)}, { on: true, orchestrator: me, excluded: [], expect: 0 }); cur = await WS.readOrchestration(${JSON.stringify(D)}, ${JSON.stringify(P)}); }
  const r = await WS.saveSpec(${JSON.stringify(D)}, ${JSON.stringify(P)}, { scope: 'claude-code', harness: 'claude-code', baseVersion: cur.spec ? cur.spec.version : 0, text: '# Spec: kiosk\\n\\n## Goal\\n\\nIt opens.\\n\\n## Tasks\\n\\n' + process.argv[1] + '\\n' });
  process.stdout.write(JSON.stringify(r));`, "--", `- [ ] T-007 Labels | ${task}`], { env, encoding: 'utf8' })); if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
plan('status: blocked | by: claude-code/' + B.machine + ' | note: Which colour do the labels get?');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const origin = `http://localhost:${port}`;
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: 'ignore' });
const get = async (at) => (await fetch(origin + at)).json();
const post = async (at, body, method = 'POST') => { const r = await fetch(origin + at, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return { ok: r.ok, body: await r.json().catch(() => null) }; };

let b = null;
try {
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(150); }
  b = await kit.openBrowser();
  const page = await CdpPage.create(b.conn);
  await page.setViewport(1440, 1000, 1);
  const text = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), sel);
  const until = async (label, fn, arg, ms = 25000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + label + ' — ' + await text('#view-root') + ' ·· ' + await text('#setup-dock')); await delay(150); } };
  const press = async (sel, t = null) => { await kit.settled(page); await kit.pressSel(page, sel, t); await kit.settled(page); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#view-root .hn-need')].map((r) => ({ key: r.dataset.need, level: r.dataset.level, setup: r.dataset.opensSetup === '1', words: r.innerText.replace(/\s+/g, ' ').trim() })));
  let n = 0;
  const shot = async (name) => { if (SHOTS) writeFileSync(path.join(SHOTS, String(++n).padStart(2, '0') + '-' + name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const home = async () => { if (await page.evaluate(() => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; })) await press('#setup-dock [data-su-close]'); await press('#rail .rail-btn[data-view="home"]'); await until('Home', () => document.querySelector('.hm-page') && !document.querySelector('#view-root [aria-busy="true"]')); await delay(1500); await kit.settled(page); };
  const openFold = async () => { const closed = await page.evaluate(() => document.getElementById('hn-more')?.getAttribute('aria-expanded') === 'false'); if (closed) { await press('#hn-more'); await until('fold open', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true'); } };
  await kit.goto(page, origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await kit.goto(page, origin + '/next/'); await until('Home', () => document.querySelector('.hn-card'), null, 40000); await delay(6000);
  const row = (key) => `.hn-need[data-need="${key}"]:not(.hn-put-item)`;
  const has = async (key) => { await home(); return await page.evaluate((s) => !!document.querySelector('#view-root ' + s), row(key)); };
  const see = (what, t) => { if (process.env.SAY) console.log('    ' + what + ': ' + String(t).slice(0, 700)); };
  const part = async (name, fn) => { if (process.env.ONLY && !name.startsWith('§' + process.env.ONLY)) return; console.log('\n' + name); try { await fn(); } catch (e) { ok(false, 'pressed to its end', (e && e.stack || String(e)).slice(0, 1200)); await shot('stopped').catch(() => {}); } };

  await part('§1 Review…: an agent’s question', async () => {
    const key = 'tasks:' + AT;
    const qClock = await page.evaluate((s) => document.querySelector(s + ' [data-put-away]')?.getAttribute('aria-label') || '', row(key));
    ok(/Which colour do the labels get\?/.test(await text(row(key))) && /Review…/.test(await text(row(key))) && qClock === 'Not now · back tomorrow', 'the question, Review…, and back tomorrow', [await text(row(key)), qClock]);
    await press(row(key) + ' .hn-acts button', 'Review');
    const REPLY = '#reader-root footer button, #reader-root .kit-drawer-foot button, #reader-root button';
    const at = await until('the task', () => /T-007[\s\S]*Which colour/.test(document.getElementById('reader-root')?.innerText || '') && document.getElementById('reader-root').innerText.replace(/\s+/g, ' '));
    see('lands on', at); await shot('question');
    ok(/Your answer is needed/.test(at) && /Copy a reply for/.test(at), '★ it lands on the question itself, with its press');
    await page.evaluate(() => { window.__copied = null; const w = async (t) => { window.__copied = t; }; try { navigator.clipboard.writeText = w; } catch { Object.defineProperty(navigator, 'clipboard', { value: { writeText: w } }); } });
    await press(REPLY, 'Copy a reply');
    const copied = await until('the reply is copied', () => window.__copied);
    ok(/T-007 Labels/.test(copied) && /Which colour do the labels get/.test(copied) && /My answer: ?$/.test(copied), '★ the press copies a reply for the agent, ending where the answer goes', copied);
    await press(REPLY, '^\\s*Close'); await until('the drawer is closed', () => !document.querySelector('#reader-root .kit-drawer-card-h'));
    await page.setViewport(375, 900, 1); await kit.settled(page);
    const lined = await kit.notNowInLine(page, '.prj-page');
    ok(lined.rows > 0 && !lined.off.length, '375 px, the project: every “Not now” in line with its button', lined);
    await page.setViewport(1440, 900, 1); await kit.settled(page);
    // Put off here is put off on Home: one matter, one key.
    await press('.prj-page .kit-home-needs [data-put-away*="asks:"]');
    await until('the small line here', () => document.querySelector('.prj-page .kit-put'));
    await home();
    ok(!(await text(row(key))) && /1 put off, back tomorrow/.test(await text('#hn-more')), '★ put off on its project: put off on Home too', await text('#hn-more'));
    const n = Number(await page.evaluate(() => document.querySelector('#rail .rail-btn[data-view="home"] .rail-need')?.textContent.replace(/\D/g, '') || 0));
    const heads = await page.evaluate(() => [...document.querySelectorAll('#view-root .hm-lvl-count')].reduce((a, e) => a + Number(e.innerText.replace(/\D/g, '')), 0));
    ok(n > 0 && n === heads && n === (await get('/api/glance')).badge, '★ and it stays in the number: Home, the rail and the widget', [n, heads]);
    await openFold();
    await press(`.hn-put-item[data-need="${key}"] [data-put-back]`); await until('shown again', (x) => document.querySelector(x), row(key));
    plan('status: in-progress | by: claude-code/' + B.machine + ' | note: Green, as on the plan.');   // the planner puts the answer into the plan
    await kit.goto(page, origin + '/next/'); await delay(2500);
    ok(!(await has(key)), '★ answered in the plan: the row is gone by itself');
  });

  await part('§3 Choose a model', async () => {
    await home(); const key = 'models:gone:gemini-2.5-flash-lite:';
    await press(row(key) + ' button', 'Choose a model');
    await until('Settings', () => /Flash Lite 2\.5 is gone/.test(document.getElementById('view-root')?.innerText || '')); await kit.settled(page);
    see('lands on', await text('#view-root')); await shot('model');
    ok(/Building has stopped/.test(await text('#view-root')), 'Settings says the same, with the way out');
    await press('#view-root button', '^\\s*Change');
    await until('the good choices', () => document.querySelector('#reader-root [data-mdl-use]:not([disabled])'));
    see('the list', await text('#reader-root')); await shot('models');
    const before = JSON.parse(readFileSync(cfgFile, 'utf8')).selectedModels;
    await press('#reader-root [data-mdl-use]:not([disabled])');
    await until('chosen', () => !/is gone/.test(document.getElementById('view-root')?.innerText || ''));
    const after = JSON.parse(readFileSync(cfgFile, 'utf8')).selectedModels;
    ok(JSON.stringify(before) !== JSON.stringify(after), '★ the choice is kept, nothing was spent', [before, after]);
    ok(!(await has(key)), '★ the row is gone by itself');
  });

  await part('§4 See which file', async () => {
    await press('#rail .rail-btn[data-view="sync"], #rail [data-view="sync"]');
    await until('Backup', () => document.querySelector('#syn-live')); await kit.settled(page); await delay(1500);
    const need = await get('/api/sync/status');
    if (!(need.needs || []).some((x) => x.id === 'secret-in-repo')) { await get('/api/sync/backup-report'); await kit.goto(page, origin + '/next/'); await delay(3000); }
    const FIX = '#view-root button';
    await until('the need', () => /A key or password is in the backup/.test(document.getElementById('view-root').innerText));
    await press(FIX, 'See which file');
    await until('the report', () => /credentials\.json/.test(document.getElementById('reader-root')?.innerText || ''));
    see('the report', await text('#reader-root')); await shot('secret');
    ok(/early-computing\/credentials\.json/.test(await text('#reader-root')) && /replace the key or password/.test(await text('#reader-root')) && /move the file out/.test(await text('#reader-root')), '★ it names the file, and says what to do');
    renameSync(SECRET, path.join(base, 'credentials.json'));   // as it says: out of the folder, back up once, back in
    const sent = await post('/api/sync/sync');
    renameSync(path.join(base, 'credentials.json'), SECRET);
    ok(sent.ok && !/credentials\.json/.test(git('ls-tree', '-r', '--name-only', 'origin/main')), 'it is no longer in the repository’s files', sent.body);
    await post('/api/sync/sync');
    ok(!/credentials\.json/.test(git('ls-tree', '-r', '--name-only', 'origin/main')), 'and stays out when it is back in the folder');
    await kit.goto(page, origin + '/next/'); await delay(2500);
    ok(!(await get('/api/sync/status')).needs.some((x) => x.id === 'secret-in-repo') && !(await has('backup:secret-in-repo')), '★ the row is gone by itself');
  });

  await part('§5 Fix in Setup: each row to its end', async () => {
    await home(); await openFold();
    const list = await page.evaluate(() => [...document.querySelectorAll('#view-root .hn-need[data-opens-setup="1"]')].map((r) => ({ key: r.dataset.need, words: r.innerText.replace(/\s+/g, ' ').trim() })));
    ok(list.length >= 4, 'control: a broken connection, a missing skill, two older instructions', list.map((x) => x.key));
    for (const it of list) {
      if (!(await has(it.key))) { ok(true, it.key + ': went with the one before'); continue; }
      await openFold();
      await press('#view-root ' + row(it.key) + ' [data-setup-door]');
      await until('its card', () => document.querySelector('#setup-dock .su-panel')?.getAttribute('data-su-level') === '2' && document.getElementById('su-card-2-go'));
      see(it.key, await text('#setup-dock'));
      await press('#su-card-2-go');
      const doer = await until('the press that does it', () => { const x = document.querySelector('#setup-dock #su-card-do, #setup-dock #su-ia-go'); return x && !x.disabled && x.id; }).catch(async (e) => { await shot('no-doer'); throw e; });
      see('before', await text('#setup-dock')); await shot('setup-' + it.key.replace(/\W+/g, '-'));
      await press('#' + doer);
      const said = await until('an outcome', () => document.querySelector('#setup-dock .su-done-line, #setup-dock .su-outcome')?.innerText.replace(/\s+/g, ' ')).catch(async (e) => { await shot('no-outcome'); throw e; });
      see('after', said);
      ok(!(await has(it.key)), '★ ' + it.words.slice(0, 60) + '… → ' + said.slice(0, 90) + ' → the row is gone by itself', await rows());
    }
    ok(!readFileSync(OC, 'utf8').includes(path.join(base, 'gone')) && existsSync(path.join(B.home, '.claude', 'skills', 'curator-continuity', 'SKILL.md')), '★ the entry and the skill are really there (in the fake home)', readFileSync(OC, 'utf8'));
  });
} catch (e) { failed++; console.log('  ✗ stopped: ' + (e && e.stack || e)); } finally {
  if (b) await b.close(); child.kill(); await delay(300); rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-fix-ends: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
