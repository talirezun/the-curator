#!/usr/bin/env node
/**
 * e2e-backup-two.mjs — one REAL backup between two computers, watched on the Backup page (v4.22.0, LIVE_LOCAL).
 *
 * Two real servers (each its own knowledge folder, user data and home) and one bare git repository. The other computer
 * sends 3 pages; here 1 page changed; Back up now is pressed with the pointer. The picture must say the real steps, in
 * the server's order, with the real numbers, and both computers must hold both sides after. A hook at the repository
 * makes the sending slow enough to be seen; then the repository goes away, and the page must say what is still here.
 * Last, Claude & ChatGPT is on (the server's own order of events; only Cloudflare's "I am here" is answered locally):
 * the phone's copy is seen after the backup without a reload, when it is slow, faster than a look, refused, and when
 * the page is opened or reloaded in the middle.
 *
 *   node scripts/e2e-backup-two.mjs [--shots <dir>]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, renameSync, chmodSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); return; }
  failed++;
  console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : ''));
};
if (!findBrowser()) { console.log('⊘ e2e-backup-two: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-btwo-'));
const remote = path.join(base, 'remote.git');
const GENV = { ...process.env, HOME: base, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env: GENV });
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const kids = [];
// The person's own server at Cloudflare, which a first copy asks for, answers as itself. Nothing else is replaced.
const WORKER = `const f = globalThis.fetch; globalThis.fetch = (u, o) => /\\.workers\\.dev\\/\\.well-known\\//.test(String(u)) ? Promise.resolve(Response.json({ resource: new URL(u).origin + '/mcp' })) : f(u, o);`;
async function computer(name) {
  const home = path.join(base, name); const domains = path.join(home, 'Knowledge'); const user = path.join(base, name + '-data');
  mkdirSync(domains, { recursive: true }); mkdirSync(user, { recursive: true });
  writeFileSync(path.join(user, '.curator-config.json'), JSON.stringify({ domainsPath: domains }), { mode: 0o600 });
  const port = await freePort();
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: home, CURATOR_TEST_USER_DATA_DIR: user, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_INSTALL_HOME: home,
    DOTENV_CONFIG_PATH: path.join(base, 'none.env'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
  const child = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(WORKER), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const c = { name, domains, user, origin: `http://localhost:${port}`, log: '' };
  child.stdout.on('data', (d) => { c.log += d; }); child.stderr.on('data', (d) => { c.log += d; });
  kids.push(child);
  for (let i = 0; i < 200; i++) { try { if ((await fetch(c.origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  c.post = async (at, body) => { const r = await fetch(c.origin + at, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) }; };
  c.page = (slug, text) => { const d = path.join(domains, 'reading', 'wiki', 'concepts'); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, slug + '.md'), `---\ntitle: ${slug}\n---\n\n# ${slug}\n\n${text}\n`); };
  c.has = (slug) => existsSync(path.join(domains, 'reading', 'wiki', 'concepts', slug + '.md'));
  return c;
}

let browser = null;
try {
  const here = await computer('mini'); const other = await computer('macbook');
  here.page('first', 'Synthetic.');
  writeFileSync(path.join(here.domains, 'reading', 'CLAUDE.md'), '# reading\n\nA synthetic domain.\n');
  const token = ['ghp', 'E2Etwo'.padEnd(36, '0')].join('_');
  const a = await here.post('/api/sync/setup', { repoUrl: 'file://' + remote, token, mode: 'push' });
  const b = await other.post('/api/sync/setup', { repoUrl: 'file://' + remote, token, mode: 'pull' });
  step('two computers on one repository', a.ok && b.ok && other.has('first'), { a, b });
  for (const n of ['one', 'two', 'three']) other.page(n, 'From the other computer.');
  const sent = await other.post('/api/sync/sync');
  step('the other computer sent 3', sent.ok && sent.body.pushResult.filesChanged >= 3, sent);
  const nIn = sent.body && sent.body.pushResult ? sent.body.pushResult.filesChanged : 0;
  here.page('mine', 'From here.');
  const hook = path.join(remote, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nsleep 3\n'); chmodSync(hook, 0o755);

  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1240, 900, 1);
  await page.navigate(here.origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('curator-next-theme', 'light'); localStorage.setItem('curator-next-view', 'sync'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(here.origin);
  const until = async (label, fn, arg, ms = 30000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label + ': ' + await page.evaluate(() => (document.querySelector('#syn-live') || document.body).innerText.slice(0, 600))); await delay(60); } };
  const shot = async (name) => { if (!SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const press = async (sel) => {
    const h = await until(sel, (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t)) ? { x, y } : null; }, sel);
    await page.click(h.x, h.y);
  };
  await until('what waits', (n) => new RegExp(n + ' to bring in').test(document.querySelector('#syn-live').innerText), nIn);
  await delay(600);
  const rest = await page.evaluate(() => document.querySelector('#syn-live').innerText.replace(/\s+/g, ' '));
  step('at rest: what is to send and to bring in, counted by git', /\b\d+ to send/.test(rest) && rest.includes(nIn + ' to bring in'), rest); await shot('two-1-rest');
  await page.evaluate(() => {
    window.__l = [];
    new MutationObserver(() => { const l = document.querySelector('#syn-line b'); if (!l) return; const r = document.querySelector('.kl-run'); const x = l.innerText + (r ? ' [' + r.className.split('is-')[1] + ' ' + r.innerText.trim() + ']' : ''); if (window.__l[window.__l.length - 1] !== x) window.__l.push(x); })
      .observe(document.querySelector('#view-root'), { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await press('#btn-sync-now');
  await until('the sending', () => /Sending \d+ change/.test(document.querySelector('#syn-line').innerText)); await delay(700); await shot('two-2-sending');
  step('GitHub does not have it yet, and the page does not say so', !/is backed up/.test(await page.evaluate(() => document.querySelector('#syn-line').innerText)));
  await until('the end', () => /Your knowledge is backed up/.test(document.querySelector('#syn-line').innerText)); await delay(1500); await shot('two-3-end');
  const said = (await page.evaluate(() => window.__l)).join(' > ');
  const job = await (await fetch(here.origin + '/api/sync/job')).json();
  const n = Object.fromEntries(job.last.steps.map((s) => [s.id, s.n]));
  step('the real steps in their order with the real numbers', new RegExp(`Looking for changes here.*Asking GitHub what is new.*Bringing in ${n.in} changes.*Joining them with yours.*Sending ${n.send} change.*Your knowledge is backed up`).test(said) && n.in === nIn, { said, steps: job.last.steps.map((s) => s.id + ':' + s.state + ':' + (s.n ?? '')) });
  const end = await page.evaluate(() => document.querySelector('#syn-live').innerText.replace(/\s+/g, ' '));
  step('the end: sent and brought in, nothing waiting on the line', end.includes(`Sent ${n.send}, brought in ${n.in}`) && !/to send|to bring in/.test(end), end);
  const again = await other.post('/api/sync/sync');
  step('both computers hold both sides', ['one', 'two', 'three', 'mine'].every((x) => here.has(x) && other.has(x)), again.body);

  // The repository goes away.
  here.page('later', 'Only here.');
  renameSync(remote, remote + '.away');
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('curator:setup-changed')); });
  await until('the new change', () => /\d+ to send/.test(document.querySelector('#syn-live').innerText));
  await press('#btn-sync-now');
  await until('the failure', () => { const x = document.querySelector('#btn-sync-again, #syn-line [data-setup-door]'); return x && !x.disabled; }); await delay(300);
  const bad = await page.evaluate(() => ({ t: document.querySelector('#syn-line').innerText.replace(/\s+/g, ' '), role: document.querySelector('#syn-line .kl-words').getAttribute('role'), run: !!document.querySelector('.kl-run') })); await shot('two-4-gone');
  step('the repository gone: a failure that stands still and says the change is still only here', bad.role === 'alert' && !bad.run && /only on this computer|still on this computer/.test(bad.t), bad);
  renameSync(remote + '.away', remote);
  await press('#btn-sync-again'); await until('the end', () => /Your knowledge is backed up/.test(document.querySelector('#syn-line').innerText));
  step('Try again sends it', (await other.post('/api/sync/sync')).ok && other.has('later'));

  // ── the phone's copy, in the server's own order of events ──
  const at = path.join(here.domains, '.curator', 'cloud'); mkdirSync(at, { recursive: true });
  const id = readFileSync(path.join(here.user, '.curator-install-id'), 'utf8').trim();
  writeFileSync(path.join(at, id + '.json'), JSON.stringify({ v: 1, on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: ['reading'], at: new Date().toISOString(), by: id }));
  const phoneHook = (body) => { writeFileSync(hook, '#!/bin/sh\nwhile read a b ref; do case "$ref" in *curator-cloud*) ' + body + ' ;; esac; done\n'); chmodSync(hook, 0o755); };
  const box = () => page.evaluate(() => { const x = document.querySelector('[data-out="phone"]'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });
  const words = () => page.evaluate(() => document.querySelector('#syn-live').innerText.replace(/\s+/g, ' '));
  const fresh = () => until('the phone, same as GitHub', () => { const x = document.querySelector('[data-out="phone"]'); return x && /same as GitHub/.test(x.innerText) && /just now/.test(x.innerText); }, null, 15000).then(() => true, () => false);
  const copy = () => { try { return JSON.parse(execFileSync('git', ['--git-dir=' + remote, 'show', 'curator-cloud:manifest.json'], { env: GENV, stdio: ['ignore', 'pipe', 'ignore'] }).toString()).source.commit; } catch { return null; } };
  const main = () => execFileSync('git', ['--git-dir=' + remote, 'rev-parse', 'main'], { env: GENV }).toString().trim();
  const open = async () => { await page.navigate(here.origin); await until('the phone’s box', () => document.querySelector('[data-out="phone"]')); await delay(600); };
  let turn = 0;
  const backUp = async () => { here.page('phone-' + (++turn), 'For the phone.'); await press('#btn-sync-now'); await until('the backup’s end', () => /Your knowledge is backed up/.test(document.querySelector('#syn-line').innerText)); };

  phoneHook('sleep 4'); await open();
  step('Claude & ChatGPT is on and has no copy yet', /not made here yet/.test(await box()), await box());
  await backUp();
  const going = await until('the copy', () => /your phone/i.test(document.querySelector('#syn-line').innerText), null, 3000).then(() => true, () => false);
  await shot('two-5-phone-goes');
  step('★ after the backup the page says that the phone’s copy is being made, with no reload', going && !/not made here yet/.test(await box()), await words());
  step('★ and its end: same as GitHub, as of just now', await fresh() && copy() === main(), { box: await box(), copy: copy(), main: main() }); await shot('two-6-phone-end');
  await delay(1000);
  let looks = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /sync\/(job|overview)/.test(e.name)).length); await delay(3000);
  step('then nothing is asked any more', await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /sync\/(job|overview)/.test(e.name)).length) === looks);

  phoneHook(':'); await backUp();
  step('★ a copy faster than one look: its end is on the page', await fresh() && copy() === main(), { box: await box(), copy: copy(), main: main() });

  phoneHook('sleep 4'); await backUp(); await open();
  step('★ reloaded in the middle: the copy is seen going', /being refreshed|of \d+ domain/.test(await box()), await box());
  step('★ and its end follows, not the reading taken before it', await fresh() && copy() === main(), { box: await box(), copy: copy(), main: main() });

  here.page('phone-away', 'Another page is open meanwhile.');
  await press('#btn-sync-now'); await delay(200); await press('[data-view="home"]'); await delay(1500); await press('[data-view="sync"]');
  step('★ another page during the backup, then back: the copy’s end is there', await fresh() && copy() === main(), { box: await box(), copy: copy(), main: main() });

  phoneHook('echo no >&2; exit 1'); await backUp();
  const said2 = await until('the failure of the copy', () => /Your phone still reads the copy/.test(document.querySelector('#syn-live').innerText), null, 15000).then(() => true, () => false); await shot('two-7-phone-refused');
  step('★ GitHub refuses the copy: backed up, and the phone’s own line says it still reads the older one', said2 && /not refreshed/.test(await box()) && /Your knowledge is backed up/.test(await words()), await words());
} catch (err) { step('the suite ran to its end', false, err.stack); } finally {
  if (browser) { try { await browser.close(); } catch { /* gone */ } }
  for (const k of kids) k.kill();
  await delay(300);
  rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-backup-two: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
