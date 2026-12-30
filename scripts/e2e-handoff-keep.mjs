#!/usr/bin/env node
/**
 * e2e-handoff-keep.mjs — EVERY HANDOFF IS KEPT IN FULL (LIVE_LOCAL; v4.24.1), in a real browser over the store's real saves.
 *
 *   · Simple and Pro: said once ("New: every handoff is now kept in full"), Settings and OK, never again after OK
 *   · an agent that still saves the old way is named, and then "every" is not said
 *   · the day view: the kept texts, Show in Finder (a stub: nothing opens), what deleting there does
 *   · a file deleted on disk: "deleted from the folder" when the person comes back; its text nowhere
 *   · Settings › General: the switch, off and on; off: the next save makes no file
 *
 *   node scripts/e2e-handoff-keep.mjs [--shots <dir>]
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
if (!findBrowser()) { console.log('⊘ e2e-handoff-keep: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-keep-'));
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

// v4.26.0: the news stands only where a save from before keeping was not kept (src/brain/handoff-keeping.js `before`): one, two days ago.
{
  const c = readFileSync(conf, 'utf8'); writeFileSync(conf, JSON.stringify({ ...JSON.parse(c), keepHandoffs: false }), { mode: 0o600 });
  save('The time before keeping'); writeFileSync(conf, c, { mode: 0o600 });
  const j = path.join(state, 'claude-code', HERE, 'journal.jsonl'); const at = new Date(Date.now() - 2 * 864e5).toISOString();
  writeFileSync(j, readFileSync(j, 'utf8').trim().split('\n').map((l) => JSON.stringify({ ...JSON.parse(l), at })).join('\n') + '\n');
}
for (const w of ['The wall panel', 'The floor plan', 'The lighthouse page', 'The ticket desk']) save(w);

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
  const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast').forEach((t) => { t.style.display = 'none'; })); await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const openProject = async (pro, fresh = true) => {
    config(pro ? 'pro' : 'simple');
    await page.navigate(origin + '/api/version');
    await page.evaluate((x) => { if (x[1]) { localStorage.clear(); sessionStorage.clear(); } localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-next-pro', x[0]); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); }, [pro ? '1' : '0', fresh]);
    await page.navigate(origin);
    await until('the list of projects', () => [...document.querySelectorAll('button')].some((b) => /exhibit-site/.test(b.textContent)), null, 30000);
    await delay(500);
    if (!(await page.evaluate(() => /exhibit-site/.test((document.querySelector('.prj-page h1') || {}).textContent || '')))) {
      const p = await page.evaluate(() => { const el = [...document.querySelectorAll('button')].find((b) => /^\s*exhibit-site/.test(b.textContent)); const r = el.getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; });
      await page.click(p.x, p.y);
    }
    await until('the project', () => /exhibit-site/.test((document.querySelector('.prj-page h1') || {}).textContent || '') && !!document.querySelector('#prj-history-open'), null, 30000);
    await delay(700);
  };
  const day = () => until('the day', () => !!document.querySelector('.hd-line') && !!document.querySelector('.hd-item'));

  await page.setViewport(1440, 900, 1);
  for (const pro of [true, false]) {
    await openProject(pro);
    const t = await until('the news', () => (document.querySelector('.prj-keeping') || {}).innerText);
    step(`★ ${pro ? 'Pro' : 'Simple'}: said on the project’s page, with the way to the switch`, /every handoff is now kept in full/.test(t) && /Settings/.test(t) && /OK/.test(t), t);
    await shot('keep-news-' + (pro ? 'pro' : 'simple'));
  }
  await press('[data-prj-act="keep-ok"]'); await until('it to go', () => !document.querySelector('.prj-keeping'));
  await openProject(false, false); await delay(600);
  step('★ after OK it is not said again', !(await page.evaluate(() => !!document.querySelector('.prj-keeping'))));

  // An agent app from before the update: its line says nothing about keeping.
  const od = path.join(state, 'codex', HERE); mkdirSync(od, { recursive: true });
  const at = new Date().toISOString();
  writeFileSync(path.join(od, 'current.md'), `# Working state — codex\n\n> Checked the page\n\n_Machine: ${HERE} · Scope: codex · Saved: ${at} · Harness: codex_\n\n## Where things stand\nChecked.\n`);
  appendFileSync(path.join(od, 'journal.jsonl'), JSON.stringify({ at, scope: 'codex', machine: HERE, harness: 'codex', curator: '4.24.0', headline: 'Checked the page', bytes: 200 }) + '\n');
  await openProject(true);
  const old = await until('the agent', () => (document.querySelector('.prj-keeping') || {}).innerText);
  step('★ an agent that saves the old way is named, and “every handoff” is not said', /Codex still saves the old way/.test(old) && /Quit it and open it again/.test(old) && !/every handoff is now/.test(old), old);
  await shot('keep-old-way');
  rmSync(path.join(state, 'codex'), { recursive: true });

  await openProject(true); await press('#prj-history-open'); await day(); await delay(300);
  step('★ every handoff has its text, nothing asks the backup', !/only the headline|from your backup/.test(await text('.hd-list')) && (await page.evaluate(() => document.querySelectorAll('.hd-item').length)) === 4, await text('.hd-list'));
  // On Linux no button opens the folder, so the sentence names it (as the day view's own suite asks of both).
  const FOOT = process.platform === 'darwin' || process.platform === 'win32' ? /Delete there what you no longer need\. The headlines stay\./ : /Delete in the project’s folder “handoffs” what you no longer need\. The headlines stay\./;
  step('the foot leads to the folder and says what may be done there', FOOT.test(await text('.hd-foot')) && /handoffs\//.test(await text('.hd-foot')), await text('.hd-foot'));
  await shot('keep-day');
  if (process.platform === 'darwin' || process.platform === 'win32') { await press('#hd-reveal'); await delay(400); step('Show in Finder answers without an error', !/could not/.test(await text('.hd-foot')), await text('.hd-foot')); }
  await press('#hd-del-info-btn'); await delay(250);
  const tip = await page.evaluate(() => { const p = document.getElementById('hd-del-info'); const r = p.getBoundingClientRect(); const at = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && p.contains(e); }; return { text: p.innerText, whole: r.top >= 0 && r.bottom <= innerHeight && at(r.left + 20, r.top + 6) && at(r.right - 20, r.bottom - 6) }; });
  step('★ what deleting does not delete is said, all of it in sight', /last two handoffs stay/.test(tip.text) && /GitHub’s history/.test(tip.text) && /provider/.test(tip.text) && tip.whole, tip);
  await shot('keep-delete-info');
  await press('#hd-del-info-btn'); await delay(200);

  // Where no button can open the folder (Linux), the sentence names it.
  const asLinux = (on) => page.evaluate(async (l) => { const P = await import('/next/shared/platform.js'); P.setPlatform(l ? 'linux' : null); }, on);
  const second = () => page.evaluate(() => { [...document.querySelectorAll('.hd-item')][1].setAttribute('data-e2e', 'older'); });
  await asLinux(true); await second(); await press('[data-e2e="older"]'); await until('the older one', () => /The lighthouse page/.test(document.querySelector('.hd-line').textContent) && !!document.querySelector('#hd-delete')); await delay(300);
  step('★ no button for the folder: the sentence names it', !(await page.evaluate(() => !!document.querySelector('#hd-reveal'))) && /Delete in the project’s folder “handoffs” what you no longer need/.test(await text('.hd-foot')), await text('.hd-foot'));
  await shot('keep-foot-linux'); await asLinux(false);
  // Under an older handoff the press takes every handoff of that name, and says so; so does the panel it opens.
  step('★ an older handoff: its press says that all of that name go', /^Delete all handoffs saved under “claude-code”…$/.test((await text('#hd-delete')).trim()), await text('#hd-delete'));
  await press('#hd-delete'); await until('the card', () => !!document.querySelector('.dc-card #dc-go')); await delay(500);
step('★ and the card says how many', /^Delete Claude.*’s \d+ saves\?$/.test((await text('#dc-title')).trim()), await text('#dc-title'));
  await shot('keep-delete-older'); await press('#dc-keep'); await until('no card', () => !document.querySelector('.dc-card'));
  await press('#prj-history-open'); await day(); await until('the latest one', () => !!document.querySelector('#hd-continue')); await delay(300);
  step('the latest one keeps its words', /^Delete this handoff and its Save history…$/.test((await text('#hd-delete')).trim()), await text('#hd-delete'));
  await press('#hd-delete'); await until('the card', () => !!document.querySelector('.dc-card #dc-go'));
  step('and its card', /^Delete Claude.*’s \d+ saves\?$/.test((await text('#dc-title')).trim()), await text('#dc-title'));
  await press('#dc-keep'); await until('no card', () => !document.querySelector('.dc-card')); await press('#prj-history-open'); await day(); await delay(300);

  const [file] = readdirSync(dir); rmSync(path.join(dir, file));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until('deleted', () => /deleted from the folder/.test((document.querySelector('.hd-list') || {}).innerText || ''));
  await page.evaluate(() => { const l = [...document.querySelectorAll('.hd-item')]; l[l.length - 1].setAttribute('data-e2e', 'oldest'); });
  await press('[data-e2e="oldest"]'); await until('no text', () => /deleted from the folder/.test(document.querySelector('.hd-text').innerText));
  step('★ deleted on disk: said by itself, the headline stays, the text is gone', !/is written down here/.test(await text('.hd-text')) && /The wall panel/.test(await text('.hd-text')), await text('.hd-text'));
  await shot('keep-deleted');

  const settings = async () => { await page.navigate(origin + '/api/version'); await page.evaluate(() => { localStorage.setItem('curator-next-view', 'settings'); localStorage.setItem('curator-settings-tab-v1', 'general'); }); await page.navigate(origin); await until('the switch', () => /One file for each day|two handoffs stay in full/.test((document.querySelector('#stg-keep') || {}).innerText || ''), null, 30000); };
  await settings();
  step('★ Settings › General: on from the start', await page.evaluate(() => /Keep all/.test((document.querySelector('#stg-keep [aria-pressed="true"], #stg-keep [aria-selected="true"], #stg-keep [aria-checked="true"], #stg-keep .is-active') || {}).textContent || '')), await page.evaluate(() => document.querySelector('#stg-keep').outerHTML));
  await shot('keep-settings');
  await press('#stg-keep [data-kit-seg="off"]'); await until('off', () => /What is kept already stays/.test(document.querySelector('#stg-keep').innerText));
  await shot('keep-settings-off');
  step('★ off: written, every other setting stays', JSON.parse(readFileSync(conf, 'utf8')).keepHandoffs === false && JSON.parse(readFileSync(conf, 'utf8')).computerName === 'Studio Mac');
  save('Saved while it was off');
  step('★ …and the next save makes no file', readdirSync(dir).length === 0, readdirSync(dir));
  await press('#stg-keep [data-kit-seg="on"]'); await until('on', () => /One file for each day/.test(document.querySelector('#stg-keep').innerText));
  save('Saved after it was on again');
  step('on again: kept', readdirSync(dir).length === 1 && !('keepHandoffs' in JSON.parse(readFileSync(conf, 'utf8'))));
  step('no error on the server', !/Error|error:/.test(log), log.slice(-400));
} catch (e) { step('the run', false, e.stack || String(e)); console.log(log.slice(-600)); } finally {
  try { if (conn) conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill(); await delay(200); rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-handoff-keep: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
