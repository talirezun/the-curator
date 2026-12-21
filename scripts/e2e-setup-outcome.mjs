#!/usr/bin/env node
/**
 * e2e-setup-outcome.mjs — v4.21.1. LIVE_LOCAL: a real browser, real pointer
 * presses at coordinates, the isolated demo world; the answers of /api/cloud
 * and /api/github-access are written here, so nothing is sent anywhere.
 *
 * AN OUTCOME IS NEVER HIDDEN. After a refused press in Setup the refusal is in
 * sight without scrolling, right above the button that was pressed, said by an
 * alert; and the action row covers no line above it, at rest or at any scroll.
 * Claude & ChatGPT step 2, step 3 (while it runs and refused), Update and
 * Remove, in the docked panel, the wide form, at 900 px and on a low window.
 *
 *   node scripts/e2e-setup-outcome.mjs [--shots <dir>]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); } };
if (!findBrowser()) { console.log('⊘ e2e-setup-outcome: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-outcome-'));
const W = buildWorld(base);
const env = { ...process.env, ...W.env, CURATOR_NO_OPEN: '1' };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];

/** The page's own fetch, with the two services answered here. Runs in the page. */
function stub() {
  const real = window.fetch.bind(window);
  const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const W7 = ['Checking the Cloudflare token', 'Finding your account and workers.dev address', 'Creating the sign-in storage', 'Sending your server', 'Giving it its keys', 'Opening its address', 'Checking that it answers'];
  const steps = (n, last) => W7.map((words, i) => ({ id: 's' + i, words, state: i < n ? 'done' : i === n ? last : 'todo' }));
  const X = window.__x = { setUp: false, running: false, hold: null };
  const row = { id: 'phone', kind: 'phone', saved: false, owner: 'demo', repos: [{ name: 'demo/my-knowledge' }] };
  window.fetch = async (u, i = {}) => {
    const p = new URL(typeof u === 'string' ? u : u.url, location.href).pathname;
    const said = { ok: false, code: 'no-bundle', words: 'This copy of The Curator is incomplete: the server it should send is missing.', fix: 'Download The Curator again from github.com/talirezun/the-curator/releases/latest and install it over this copy. Your pages, keys and settings stay. Then press again.' };
    if (p === '/api/cloud/status') return J({ ok: true, setUp: X.setUp, before: { backup: true, onGitHub: true, backedUp: true }, readToken: false, domainsHere: ['early-computing'], domains: ['early-computing'], adminHere: true, updateAvailable: true, address: 'https://curator-abcdef.demo.workers.dev/mcp', ...(X.running ? { running: { steps: steps(3, 'doing') } } : {}) });
    if (p === '/api/cloud/check') return J({ ok: true, version: '4' });
    if (/^\/api\/cloud\/(deploy|update|remove)$/.test(p)) { X.running = true; await new Promise((r) => { X.hold = r; }); X.running = false; return J({ ...said, steps: steps(3, 'failed') }, 500); }
    if (p === '/api/github-access/refresh') return J({ ok: true, rows: [row] });
    if (p === '/api/github-access/check') return J({ ok: true, reached: true, known: true, enough: true, writes: false, account: 'demo', repos: [{ repo: 'demo/my-knowledge', name: 'demo/my-knowledge', opens: true, push: false }], endsAt: new Date(Date.now() + 3e10).toISOString() });
    if (p === '/api/github-access/phone') return J({ ok: false, error: 'GitHub could not be asked just now. Nothing was saved. Press again in a minute.' }, 503);
    return real(u, i);
  };
}

/** What a person sees of the answer and the button. Runs in the page. */
function look({ id, tell }) {
  const flow = document.querySelector('#setup-dock .su-flow');
  const b = document.getElementById(id);
  const all = flow ? [...flow.querySelectorAll(tell)] : [];
  const el = all[all.length - 1];
  if (!el || !b) return { missing: !el ? tell : id };
  const seenAt = (e, x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h) || h.contains(e) && getComputedStyle(h).position !== 'sticky' && !h.closest('.su-acts-main')); };
  // Every line of it: its first and last pixel rows are painted and nothing stands over them.
  const whole = (e) => { const r = e.getBoundingClientRect(); return [r.top + 2, r.top + r.height / 2, r.bottom - 2].every((y) => y >= 0 && y <= innerHeight && seenAt(e, r.left + 24, y)); };
  const r = el.getBoundingClientRect(); const br = b.getBoundingClientRect();
  const row = b.closest('.su-acts-main');
  const sc = el.closest('.su-scroll');
  const top0 = sc ? sc.scrollTop : 0;
  const bs = { seen: whole(el), button: b.disabled ? br.bottom <= innerHeight : whole(b), gap: Math.round(br.top - r.bottom), alert: el.getAttribute('role'), focus: document.activeElement && document.activeElement !== document.body ? document.activeElement.id : null, top: Math.round(top0) };
  // At any scroll the row covers no line before it.
  let covers = 0;
  if (sc) { for (let y = 0; y <= sc.scrollHeight - sc.clientHeight + 1; y += 20) { sc.scrollTop = y; const rt = row.getBoundingClientRect().top; for (const e of flow.querySelectorAll('.su-steps li, .su-gs li p, .su-gs-see li, .su-refusal')) if (e.getBoundingClientRect().bottom > rt + 1) covers++; } sc.scrollTop = top0; }
  return { ...bs, covers };
}

let browser = null; let conn = null; let srv = null;
try {
  const port = await freePort();
  srv = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: 'ignore' });
  const O = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* starting */ } await delay(200); }
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const until = async (label, fn, arg, ms = 15000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };
  const has = (id) => until('#' + id, (x) => { const e = document.getElementById(x); return !!e && !e.disabled; }, id);
  const press = async (id) => {
    await has(id); await delay(150);
    const h = await page.evaluate((x) => { const e = document.getElementById(x); let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'nearest' }); r = e.getBoundingClientRect(); } const cx = r.left + r.width / 2; const cy = r.top + r.height / 2; const t = document.elementFromPoint(cx, cy); return { cx, cy, ok: !!t && (t === e || e.contains(t)) }; }, id);
    if (!h.ok) throw new Error('press refused (covered): ' + id);
    await page.click(h.cx, h.cy);
  };
  const type = async (id, v) => { await has(id); await page.evaluate((x) => document.getElementById(x).focus(), id); await page.send('Input.insertText', { text: v }); await delay(300); };
  const shot = async (name) => { if (!SHOTS) return; await delay(250); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const start = async (setUp) => {
    await page.navigate(O + '/api/version');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); });
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-page'), null, 40000);
    await page.evaluate(stub);
    await page.evaluate((on) => { window.__x.setUp = on; document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })); }, setUp);
    await until('the flow', () => !!document.querySelector('#setup-dock .su-flow button'));
  };
  const wide = async (on) => { if (await page.evaluate(() => document.body.classList.contains('setup-wide')) !== on) { const h = await page.evaluate(() => { const r = document.querySelector('#setup-dock [data-su-wide-toggle]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await page.click(h.x, h.y); await delay(500); } };
  const CF = 'Z'.repeat(40);
  const good = (o) => o.seen === true && o.button === true && o.gap >= 0 && o.gap <= 60 && o.covers === 0;

  /** The Cloudflare press: while it runs, and refused. */
  const cloudflare = async (where, id, pic) => {
    await type('su-ph-cf-token', CF); await press(id);
    await until('the progress list', () => !!document.querySelector('.su-ph-progress')); await delay(200);
    const run = await page.evaluate(look, { id, tell: '.su-ph-progress' });
    step(where + ', while it runs: the progress list is in sight above the button, no line covered', good(run), run);
    await page.evaluate(() => window.__x.hold());
    await until('the refusal', () => !!document.querySelector('#setup-dock .su-refusal')); await delay(200);
    const end = await page.evaluate(look, { id, tell: '.su-refusal' });
    step(where + ', refused: the refusal is in sight right above the button that was pressed, an alert, the focus kept', good(end) && end.alert === 'alert' && !!end.focus, end);
    if (pic) await shot(pic);
    // A quiet refresh does not pull a person back who has scrolled away.
    const moved = await page.evaluate(async () => { const sc = document.querySelector('#setup-dock .su-refusal').closest('.su-scroll'); const max = sc.scrollHeight - sc.clientHeight; if (max < 40) return { none: true }; document.getElementById('su-title').focus({ preventScroll: true }); sc.scrollTop = 0; await (await import('/next/views/setup/wire.js')).refreshSetup({ plan: true }); await new Promise((r) => setTimeout(r, 300)); return { top: sc.scrollTop }; });
    step(where + ': a later paint leaves the scroll where the person put it', moved.none || moved.top === 0, moved);
  };

  for (const [name, w, h, big, pic] of [['docked, 1440 × 900', 1440, 900, false, 'step3-refused-docked'], ['wide, 1440 × 900', 1440, 900, true, 'step3-refused-1440-wide'], ['900 × 800', 900, 800, false, 'step3-refused-900'], ['900 × 800 wide', 900, 800, true, null], ['docked, 1280 × 640', 1280, 640, false, null]]) {
    console.log('\n' + name);
    await page.setViewport(w, h, 1);
    await start(false); await wide(big);
    await press('su-ph-next-1');
    await type('su-ph-gh-token', 'github_' + 'pat_' + 'A'.repeat(22) + '_' + 'b'.repeat(59));
    await until('the check', () => /Opens/.test((document.querySelector('.su-gs-see') || {}).textContent || '')); await delay(200);
    const see = await page.evaluate(look, { id: 'su-ph-gh-save', tell: '.su-gs-see' });
    step('step 2, the token checked: the result is in sight above the button, no line covered', good(see), see);
    await press('su-ph-gh-save');
    await until('the refusal', () => !!document.querySelector('#setup-dock .su-refusal')); await delay(200);
    const no = await page.evaluate(look, { id: 'su-ph-gh-save', tell: '.su-refusal' });
    step('step 2, refused: the refusal is in sight above the button', no.seen === true && no.alert === 'alert' && no.gap >= 0 && no.gap <= 60 && no.covers === 0, no);
    // Step 3 with a read token saved.
    await page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (String(u).includes('/api/github-access/refresh') ? Promise.resolve(new Response(JSON.stringify({ ok: true, rows: [{ id: 'phone', kind: 'phone', saved: true, state: 'ok', owner: 'demo', repos: [] }] }), { status: 200, headers: { 'content-type': 'application/json' } })) : f(u, i)); });
    await page.evaluate(async () => { const m = await import('/next/views/setup/wire.js'); m.closeSetup(); document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })); });
    await wide(big); await press('su-ph-next-1'); await press('su-ph-next-2');
    await cloudflare('step 3', 'su-ph-deploy', pic);
    for (const [what, open, id] of [['Update', 'su-ph-update', 'su-ph-update-go'], ['Remove', 'su-ph-remove', 'su-ph-remove-go']]) {
      await start(true); await wide(big); await press(open); await cloudflare(what, id, null);
    }
  }
} catch (err) { step('the run finished', false, String(err && err.stack || err)); } finally {
  if (conn) { try { await conn.close(); } catch { /* */ } }
  if (browser) { try { await browser.close(); } catch { /* */ } }
  if (srv) { srv.kill('SIGTERM'); await Promise.race([new Promise((r) => srv.once('exit', r)), delay(4000)]); }
  rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-setup-outcome: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
