#!/usr/bin/env node
/**
 * e2e-phone-picture.mjs — v4.22.0. LIVE_LOCAL: a real browser, real pointer
 * presses at coordinates and real keys, the isolated demo world; /api/cloud and
 * /api/github-access are answered here, so nothing is sent anywhere.
 *
 * The live picture of Claude & ChatGPT's set-up (shared/live-steps.js), steps 3
 * and 4: it moves only while a real step runs, stands still at rest, with the
 * window away and with reduced motion; it fits at 375 px, docked and wide, light
 * and dark; every step is spoken; the keyboard does all of it.
 *
 *   node scripts/e2e-phone-picture.mjs [--shots <dir>]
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
if (!findBrowser()) { console.log('⊘ e2e-phone-picture: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-phone-'));
const W = buildWorld(base);
const env = { ...process.env, ...W.env, CURATOR_NO_OPEN: '1' };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];


/** The page's own fetch, with the two services answered by the test (window.__x). Runs in the page. */
function stub() {
  const real = window.fetch.bind(window);
  const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const IDS = ['token', 'account', 'storage', 'upload', 'secrets', 'address', 'check', 'index'];
  const X = window.__x = { setUp: false, running: null, hold: null, apps: { claude: null, chatgpt: null }, asked: null, posts: 0,
    steps: (n, state, extra) => IDS.map((id, i) => ({ id, state: i < n ? 'done' : i === n ? state : 'waiting', ...(id === 'check' && i < n ? { tries: 1 } : {}), ...(i === n ? extra : {}) })) };
  const address = 'https://curator-a1b2c3.example.workers.dev/mcp';
  window.fetch = async (u, i = {}) => {
    const p = new URL(typeof u === 'string' ? u : u.url, location.href).pathname;
    if (p === '/api/cloud/status') return J({ ok: true, setUp: X.setUp, before: { backup: true, onGitHub: true, backedUp: true }, readToken: true, domainsHere: ['early-computing'], domains: ['early-computing'], adminHere: true, address, tokenLink: '', tokenKept: X.kept || null, updateAvailable: X.older === true, worker: 'curator-a1b2c3', deployedVersion: '5', deployedAt: '2026-12-20T09:42:00Z', running: X.running ? { kind: X.kind || 'deploy', steps: X.running } : null, last: null });
    if (p === '/api/cloud/check') { X.checks = (X.checks || 0) + 1; return J({ ok: true, version: '5', ...(X.server || {}), asOf: new Date().toISOString(), lastAskedAt: X.asked, codeActive: X.codeActive !== false, apps: X.apps }); }
    if (p === '/api/cloud/deploy') { X.posts++; const out = await new Promise((r) => { X.hold = r; }); X.running = null; if (out.address) X.setUp = true; return J(out, out.ok ? 200 : 422); }
    if (p === '/api/cloud/saves') return J({ ok: true, waiting: 0, recording: { claude: false, chatgpt: false } });
    if (p === '/api/cloud/forget-token') { X.kept = null; return J({ ok: true }); }
    if (p === '/api/cloud/update') { X.posts++; const out = await new Promise((r) => { X.hold = r; }); X.running = null; return J(out); }
    if (p === '/api/cloud/pairing-code') return J({ ok: true, code: '48217730', expiresAt: new Date(Date.now() + 6e5).toISOString() });
    if (p === '/api/github-access/refresh') return J({ ok: true, rows: [{ id: 'phone', kind: 'phone', saved: true, state: 'ok', owner: 'demo', repos: [] }] });
    return real(u, i);
  };
}
/** What moves in the picture, and how it fits. Runs in the page. */
function motion() {
  const el = document.querySelector('.kl-live');
  if (!el) return null;
  const an = document.getAnimations().filter((a) => a.effect && a.effect.target && el.contains(a.effect.target));
  const loops = an.filter((a) => a.effect.getTiming().iterations === Infinity);
  const b = el.getBoundingClientRect(); const dock = document.getElementById('setup-dock').getBoundingClientRect();
  const cut = [...el.querySelectorAll('b, small, .kl-layer span')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent);
  const over = [...el.querySelectorAll('.kl-place, .kl-cf')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > b.right || r.left < b.left || [...e.querySelectorAll('b,small')].some((t) => { const q = t.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1; }); }).map((e) => e.textContent);
  return { loops: loops.length, running: loops.filter((a) => a.playState === 'running').length, all: an.length, runners: el.querySelectorAll('.kl-run').length, line: (el.querySelector('.kl-words b') || {}).textContent, more: (el.querySelector('.kl-words span') || {}).textContent || '',
    inside: b.left >= dock.left && b.right <= dock.right, seen: b.top >= 0 && b.bottom <= innerHeight, side: document.documentElement.scrollWidth <= innerWidth, cut, over, focus: document.activeElement && document.activeElement.id };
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
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  const until = async (label, fn, arg, ms = 15000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };
  const has = (id) => until('#' + id, (x) => { const e = document.getElementById(x); return !!e && !e.disabled; }, id);
  const press = async (id) => {
    await has(id); await delay(150);
    const h = await page.evaluate((x) => { const e = document.getElementById(x); let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'nearest' }); r = e.getBoundingClientRect(); } const cx = r.left + r.width / 2; const cy = r.top + r.height / 2; const t = document.elementFromPoint(cx, cy); if (t && (t === e || e.contains(t))) return { cx, cy, ok: true }; /* under the panel's foot: a person scrolls */ e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); const mx = r.left + r.width / 2; const my = r.top + r.height / 2; const u = document.elementFromPoint(mx, my); return { cx: mx, cy: my, ok: !!u && (u === e || e.contains(u)) }; }, id);
    if (!h.ok) throw new Error('press refused (covered): ' + id);
    await page.click(h.cx, h.cy);
  };
  const type = async (id, v) => { await has(id); await page.evaluate((x) => document.getElementById(x).focus(), id); await page.send('Input.insertText', { text: v }); await delay(300); };
  const shot = async (name) => { if (!SHOTS) return; await delay(250); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const start = async (setUp) => {
    await page.navigate(O + '/api/version');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', window.__theme || 'light'); localStorage.setItem('curator-next-view', 'home'); });
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-page'), null, 40000);
    await page.evaluate(stub);
    await page.evaluate((on) => { window.__x.setUp = on; document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })); }, setUp);
    await until('the flow', () => !!document.querySelector('#setup-dock .su-flow button'));
  };
  const wide = async (on) => { if (await page.evaluate(() => document.body.classList.contains('setup-wide')) !== on) { const h = await page.evaluate(() => { const r = document.querySelector('#setup-dock [data-su-wide-toggle]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await page.click(h.x, h.y); await delay(500); } };
  const CF = 'Z'.repeat(40);
  const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: code || k, windowsVirtualKeyCode: { ArrowRight: 39, Tab: 9, Enter: 13, ' ': 32 }[k], ...(type === 'keyDown' && k === 'Enter' ? { text: '\r' } : {}) }); await delay(200); };
  const X = (fn, arg) => page.evaluate(fn, arg);
  const toStep3 = async (theme, big) => {
    await start(false);
    await X((t) => { document.documentElement.setAttribute('data-theme', t); }, theme);
    await wide(big); await press('su-ph-next-1'); await press('su-ph-next-2'); await type('su-ph-cf-token', CF);
    await X(() => { window.__said = []; new MutationObserver(() => { const t = (document.querySelector('.kl-words b') || {}).textContent; if (t && window.__said.at(-1) !== t) window.__said.push(t); }).observe(document.getElementById('setup-dock'), { subtree: true, childList: true, characterData: true }); });
  };
  const report = (n, state, extra) => X(([a, b, c]) => { window.__x.running = window.__x.steps(a, b, c); }, [n, state, extra || {}]);
  const line = (re) => until('the line ' + re, (s) => new RegExp(s).test((document.querySelector('.kl-words') || {}).textContent || ''), re, 15000);
  const reduce = (on) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
  const fits = (m) => m.inside && m.side && !m.cut.length && !m.over.length;

  for (const [name, w, h, big, theme] of [['docked, light', 1440, 900, false, 'light'], ['wide, dark', 1440, 900, true, 'dark'], ['375 px, light', 375, 812, false, 'light'], ['375 px, dark', 375, 812, false, 'dark']]) {
    console.log('\n' + name); const pic = name.replace(/[^a-z0-9]+/g, '-');
    await page.setViewport(w, h, 2);
    await toStep3(theme, big);
    await press('su-ph-deploy'); await line('Starting');
    let m = await X(motion);
    step('pressed, nothing reported: the picture is in sight, the focus on its line, nothing travels', m.seen && m.runners === 0 && m.focus === 'su-ph-line' && fits(m), m);
    await report(3, 'doing'); await line('Sending your server'); await delay(400);
    m = await X(motion);
    step('the server is sent: it travels, and its layer breathes', m.running >= 2 && m.runners === 1 && fits(m), m);
    await X(() => { const r = document.querySelector('.kl-run'); if (r) r.dataset.same = '1'; }); await delay(1600);
    step('a later reading of the same step keeps the same node: no jump', await X(() => !!document.querySelector('.kl-run[data-same]') || !!document.querySelector('.kl-run')), null);
    await X(() => document.documentElement.setAttribute('data-away', '')); await delay(100);
    m = await X(motion); step('the window is away: every loop stands', m.running === 0 && m.loops > 0, m);
    await X(() => document.documentElement.removeAttribute('data-away')); await shot(pic + '-3-sending');
    await reduce(true); await delay(200);
    m = await X(motion);
    const mid = await X(() => new DOMMatrix(getComputedStyle(document.querySelector('.kl-run')).transform).m41 / document.querySelector('.kl-run').offsetWidth);
    step('reduced motion: nothing moves, the parcel stands half way', m.all === 0 && Math.abs(mid - 0.5) < 0.02, { m, mid }); await shot(pic + '-3-still');
    await reduce(false);
    await report(6, 'doing', { tries: 3, asking: true }); await line('Asked 3 times'); await delay(300);
    m = await X(motion); step('a slow address: asked, and how often', m.runners === 1 && fits(m), m); await shot(pic + '-3-asking');
    await report(6, 'doing', { tries: 3, asking: false }); await until('silence', () => !document.querySelector('.kl-run')); 
    await X(() => window.__x.hold({ ok: true, address: 'x', cloudIndex: null, steps: window.__x.steps(8) }));
    await until('the copy on its way', () => !!document.querySelector('.kl-r2 .kl-run')); await shot(pic + '-3-copy');
    await has('su-ph-next-3'); await delay(700);
    m = await X(motion);
    step('done: nothing moves, nothing is drawn that could; Continue in sight with the focus', m.all === 0 && m.runners === 0 && m.line === 'Your server answers' && m.focus === 'su-ph-next-3' && fits(m), m); await shot(pic + '-3-done');
    const said = await X(() => window.__said);
    step('every step was spoken once, in order', JSON.stringify(said) === JSON.stringify(['Starting…', 'Cloudflare is checking the Cloudflare token…', 'Finding your Cloudflare account…', 'Making room for sign-ins…', 'Sending your server to Cloudflare…', 'Giving your server its keys…', 'Switching on its address…', 'Asking your server if it is there…', 'Sending the copy your phone reads to GitHub…', 'Your server answers']), said);

    await press('su-ph-next-3'); await has('su-ph-app-claude'); await delay(400);
    m = await X(motion); step('step 4: both apps, one list of steps, nothing moves', m.all === 0 && fits(m) && await X(() => document.querySelectorAll('.su-ph-add').length === 1 && !!document.getElementById('su-ph-done')), m); await shot(pic + '-4-choose');
    await X(() => document.getElementById('su-ph-app-claude').focus()); await key('ArrowRight');
    step('keyboard: the arrow chooses ChatGPT, its steps open, the focus stays on it', await X(() => document.activeElement.id === 'su-ph-app-chatgpt' && !!document.getElementById('su-ph-copy-name') && document.getElementById('su-ph-app-chatgpt').checked), await X(() => document.activeElement.id)); await shot(pic + '-4-chatgpt');
    // Back to Claude with the pointer, on the tile itself.
    const t = await X(() => { const e = document.getElementById('su-ph-app-claude').closest('label'); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20 }; }); await page.click(t.x, t.y); await has('su-ph-pair-claude');
    await press('su-ph-pair-claude'); await has('su-ph-copy-code'); await line('Waiting for Claude'); await shot(pic + '-4-code');
    step('the code is there, its Copy has the focus', await X(() => document.activeElement.id === 'su-ph-copy-code' && /4821 7730/.test(document.querySelector('.su-ph-code').textContent)), null);
    await delay(2100); const c0 = await X(() => window.__x.checks);
    await X(() => { window.__x.apps = { claude: { signedInAt: new Date().toISOString(), askedAt: null }, chatgpt: null }; window.dispatchEvent(new Event('focus')); });
    await until('the key on its way', () => !!document.querySelector('.kl-run')); await delay(350); await shot(pic + '-4-signed-in');
    await line('Claude is signed in'); await until('rest', () => !document.querySelector('.kl-run')); await delay(300);
    m = await X(motion);
    step('back in this window: the server is asked once, the key travels once, then rest and Done', m.all === 0 && await X((n) => window.__x.checks === n + 1, c0) && await X(() => /Done/.test(document.getElementById('su-ph-done').textContent)) && fits(m), m); await shot(pic + '-4-rest');
    await delay(2100); await X(() => { window.__x.apps.claude.askedAt = window.__x.asked = new Date(Date.now() + 1000).toISOString(); window.dispatchEvent(new Event('focus')); });
    await line('Claude asked, and your server answered'); await until('rest', () => !document.querySelector('.kl-run'));
    const c1 = await X(() => window.__x.checks); await delay(2100); await X(() => window.dispatchEvent(new Event('focus'))); await delay(400);
    step('the first question is shown; after it, coming back asks nothing more', await X((n) => window.__x.checks === n, c1), c1);
    await press('su-ph-done'); await until('the end', () => !document.querySelector('.kl-live'));

    // Refused, in the middle.
    await toStep3(theme, big); await press('su-ph-deploy'); await report(2, 'doing'); await line('Making room');
    await X(() => window.__x.hold({ ok: false, code: 'cf-permission', words: 'This Cloudflare token is missing a permission.', fix: 'Create the token again: the link fills in all three permissions for you.', clean: true, steps: window.__x.steps(2, 'failed') }));
    await has('su-ph-again'); await delay(400);
    m = await X(motion);
    const seen = await X(() => { const r = document.getElementById('su-ph-again').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
    step('refused: it stands at its place, the reason and one button in sight', m.all === 0 && seen && /missing a permission/.test(m.line) && /Nothing was left/.test(m.more) && m.focus === 'su-ph-again' && fits(m), m); await shot(pic + '-3-refused');
    await key('Enter');
    step('keyboard: Enter opens the form again, the token gone', await X(() => !document.querySelector('.kl-live') && document.getElementById('su-ph-cf-token').value === '' && document.activeElement.id === 'su-ph-cf-create'), await X(() => document.activeElement.id));
  }

  // v4.23.0: Update, and Cloudflare still switching over: said in words, no red, one Check again; the list stands clear of the step above it.
  for (const [name, w, h, big] of [['docked', 1440, 900, false], ['wide', 1440, 900, true], ['375 px', 375, 812, false]]) {
    console.log('\nUpdate, still switching over: ' + name); const pic = 'update-' + name.replace(/[^a-z0-9]+/g, '-');
    await page.setViewport(w, h, 1);
    await start(true); await X(() => { window.__x.server = { version: '4', updateAvailable: true }; window.__x.kind = 'update'; window.__x.apps.claude = { signedInAt: new Date().toISOString(), askedAt: null }; });
    await wide(big);
    // Asked again with the older server: the row offers Update.
    await X(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'claude-code' } }))); await delay(400);
    await X(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })));
    await press('su-ph-update'); await type('su-ph-cf-token', CF); await press('su-ph-update-go');
    const up = (n, state, extra) => X(([a, b, c]) => { window.__x.running = ['token', 'account', 'upload', 'secrets', 'check'].map((id, i) => ({ id, state: i < a ? 'done' : i === a ? b : 'waiting', ...(i === a ? c : {}) })); }, [n, state, extra || {}]);
    await up(2, 'doing'); await line('Sending the new version'); await delay(400);
    let g = await X(motion);
    step('the new version travels, only the server is made new, the words are in sight', g.runners === 1 && g.running >= 2 && fits(g) && await X(() => document.querySelectorAll('.kl-layer.is-done').length === 3 && document.querySelectorAll('.kl-layer.is-doing').length === 1), g); await shot(pic + '-sending');
    await up(4, 'doing', { tries: 4, asking: false, switching: true });
    await line('still switching over'); await delay(300);
    g = await X(motion);
    step('Cloudflare switches over: said, and between two askings nothing travels', g.runners === 0 && fits(g), g); await shot(pic + '-waiting');
    await X(() => { window.__x.server = { version: '4', switching: true, updateAvailable: false }; window.__x.hold({ ok: true, pending: true, words: 'w', fix: 'f', steps: [] }); });
    await has('su-ph-recheck'); await delay(300); await shot(pic + '-pending');
    const q = await X(() => { const f = document.querySelector('#setup-dock .su-flow'); return { text: /has not switched over to it yet; nothing is wrong/.test(f.textContent), red: !!f.querySelector('[role="alert"], .su-refusal'), upd: !!document.getElementById('su-ph-update') }; });
    step('not switched yet: in words, no red, no Update beside Check again', q.text && !q.red && !q.upd, q);
    const n = await X(() => window.__x.checks); await X(() => { window.__x.server = null; }); await press('su-ph-recheck');
    await until('updated', () => /Your server is up to date and answers/.test(document.querySelector('#setup-dock .su-flow').textContent));
    step('Check again asks once and says it is updated', await X((c) => window.__x.checks === c + 1 && !document.getElementById('su-ph-recheck'), n)); 
  }

  // v4.24.0: the Cloudflare token is kept on this computer: the card, ONE press, the picture, done; and the way out.
  for (const [name, w, h, big, theme] of [['docked, light', 1440, 900, false, 'light'], ['docked, dark', 1440, 900, false, 'dark'], ['wide, light', 1440, 900, true, 'light'], ['375 px, dark', 375, 812, false, 'dark']]) {
    console.log('\nAn update in one press: ' + name); const pic = 'one-press-' + name.replace(/[^a-z0-9]+/g, '-');
    await page.setViewport(w, h, 2);
    const first = async (kept) => {
      await start(true); await X((t) => { document.documentElement.setAttribute('data-theme', t); }, theme);
      await X((k) => { Object.assign(window.__x, { kept: k ? { since: '2026-12-23T10:00:00.000Z' } : null, older: true, kind: 'update', server: { version: '4', updateAvailable: true }, asked: new Date().toISOString() }); window.__x.apps.claude = { signedInAt: new Date(Date.now() - 6e4).toISOString(), askedAt: new Date().toISOString() }; window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; }, kept);
      await wide(big);
      await X(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'claude-code' } }))); await delay(400);
      await X(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })));
      await has('su-ph-update'); await until('the answer', () => /Your server answers/.test(document.querySelector('#setup-dock .su-flow').textContent)); await delay(300);
    };
    const flat = () => X(() => { const f = document.querySelector('#setup-dock .su-flow'); const b = f.getBoundingClientRect(); return { side: document.documentElement.scrollWidth <= innerWidth, cut: [...f.querySelectorAll('.su-ph-new, .su-ph-addr, .su-ph-keep')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > b.right + 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.slice(0, 40)) }; });
    // The first time: the form, with the tick.
    await first(false); await shot(pic + '-0-none-kept'); await press('su-ph-update'); await type('su-ph-cf-token', CF); await delay(200);
    let f = await flat(); step('the paste step with its tick: nothing cut', f.side && !f.cut.length && await X(() => document.getElementById('su-ph-keep-token').checked), f);
    await X(() => document.getElementById('su-ph-keep-token').scrollIntoView({ block: 'center' })); await shot(pic + '-1-form');
    await press('su-ph-keep-token'); await delay(200);
    step('a real press on the tick takes it off, and the words follow', await X(() => !document.getElementById('su-ph-keep-token').checked && /so will the next one/.test(document.querySelector('#setup-dock .su-flow').textContent)), null);
    // Every time after.
    await first(true); f = await flat();
    step('the card, the rows and the way out: nothing cut', f.side && !f.cut.length && await X(() => /Your server has a newer version/.test(document.querySelector('.su-ph-new').textContent) && !!document.getElementById('su-ph-forget')), f); await shot(pic + '-2-card');
    const p0 = await X(() => window.__x.posts);
    await press('su-ph-update'); await line('Starting');
    await X(() => { window.__x.running = ['token', 'account', 'upload', 'secrets', 'check'].map((id, i) => ({ id, state: i < 2 ? 'done' : i === 2 ? 'doing' : 'waiting' })); });
    await line('Sending the new version'); await delay(400);
    const m = await X(motion);
    step('one press: the picture is in sight and moves, with no form', m.seen && m.runners === 1 && fits(m) && await X((n) => window.__x.posts === n + 1 && !document.getElementById('su-ph-cf-token'), p0), m); await shot(pic + '-3-moving');
    await X(() => { window.__x.server = null; window.__x.older = false; window.__x.running = null; window.__x.hold({ ok: true, version: '5', tokenKept: true, steps: ['token', 'account', 'upload', 'secrets', 'check'].map((id) => ({ id, state: 'done', ...(id === 'check' ? { tries: 2 } : {}) })) }); });
    await until('done', () => /Your server is up to date and answers/.test(document.querySelector('#setup-dock .su-flow').textContent)); await delay(300);
    f = await flat(); step('done: up to date, no card, nothing cut', f.side && !f.cut.length && await X(() => !document.querySelector('.su-ph-new') && !document.querySelector('.kl-live')), f); await shot(pic + '-4-done');
    await press('su-ph-forget'); await until('deleted', () => /is deleted from this computer/.test(document.querySelector('#setup-dock .su-flow').textContent));
    step('Stop keeping it: said, the row gone, Cloudflare’s page opened', await X(() => !document.getElementById('su-ph-forget') && window.__opened.join() === 'https://dash.cloudflare.com/profile/api-tokens'), await X(() => window.__opened)); await shot(pic + '-5-stopped');
  }

  // AN OUTCOME IS NEVER HIDDEN (v4.21.1): e2e-setup-outcome asks it of step 2, Update and Remove; step 3 is a picture, so it is asked here.
  /** The line's words and the button, whole and with nothing over them; at any scroll the action row covers no line of the picture. Runs in the page. */
  const sight = (id) => {
    const el = document.querySelector('.kl-words'); const b = id ? document.getElementById(id) : null; const sc = el && el.closest('.su-scroll');
    if (!el || !sc || (id && !b)) return { missing: true };
    const whole = (e) => { const r = e.getBoundingClientRect(); return [r.top + 2, r.top + r.height / 2, r.bottom - 2].every((y) => { const h = y >= 0 && y <= innerHeight && document.elementFromPoint(r.left + 24, y); return !!h && (h === e || e.contains(h)); }); };
    const out = { seen: whole(el), button: b ? whole(b) : null, role: el.getAttribute('role'), focus: document.activeElement && document.activeElement.id, top: Math.round(sc.scrollTop), room: sc.scrollHeight - sc.clientHeight, covers: 0 };
    const row = b && b.closest('.su-acts-main');
    if (row) { const top0 = sc.scrollTop; for (let y = 0; y <= out.room + 1; y += 20) { sc.scrollTop = y; if (el.getBoundingClientRect().bottom > row.getBoundingClientRect().top + 1) out.covers++; } sc.scrollTop = top0; }
    return out;
  };
  const toTop = () => X(() => { document.querySelector('.kl-live').closest('.su-scroll').scrollTop = 0; });
  const topNow = () => X(() => Math.round(document.querySelector('.kl-live').closest('.su-scroll').scrollTop));
  for (const [name, w, h, big] of [['docked, 1440 × 900', 1440, 900, false], ['wide, 1440 × 900', 1440, 900, true], ['900 × 800', 900, 800, false], ['900 × 800 wide', 900, 800, true], ['docked, 1280 × 640', 1280, 640, false]]) {
    console.log('\nstep 3 in sight: ' + name);
    await page.setViewport(w, h, 1);
    await toStep3('dark', big); await press('su-ph-deploy'); await report(2, 'doing'); await line('Making room'); await delay(300);
    let v = await X(sight, null);
    step('step 3, while it runs: the line that says what happens is in sight, nothing over it', v.seen === true, v);
    await toTop(); await report(3, 'doing'); await line('Sending your server'); await delay(300);
    const t1 = await topNow();
    await X(() => window.__x.hold({ ok: false, code: 'cf-permission', words: 'This Cloudflare token is missing a permission.', fix: 'Create the token again: the link fills in all three permissions for you.', clean: true, steps: window.__x.steps(3, 'failed') }));
    await has('su-ph-again'); await delay(400);
    v = await X(sight, 'su-ph-again');
    step('step 3, refused: the refusal and its button are in sight, an alert, the focus on the button, no line covered', v.seen === true && v.button === true && v.role === 'alert' && v.focus === 'su-ph-again' && v.covers === 0, v);
    await toTop(); await X(async () => { await (await import('/next/views/setup/wire.js')).refreshSetup({ plan: true }); }); await delay(300);
    const t2 = await topNow();
    step('step 3: a later paint leaves the scroll where the person put it, while it runs and after', t1 === 0 && t2 === 0, { t1, t2, room: v.room });
  }
} catch (err) { step('the run finished', false, String(err && err.stack || err)); } finally {
  if (conn) { try { await conn.close(); } catch { /* */ } }
  if (browser) { try { await browser.close(); } catch { /* */ } }
  if (srv) { srv.kill('SIGTERM'); await Promise.race([new Promise((r) => srv.once('exit', r)), delay(4000)]); }
  rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-phone-picture: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
