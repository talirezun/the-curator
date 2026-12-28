#!/usr/bin/env node
/**
 * e2e-backup-live.mjs — BACKUP, LIVE (v4.22.0, the owner's T11), DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * The real server serves the app; in front of it stands a small server of this suite that answers /api/sync/* and
 * /api/computers from a world it moves BY HAND: a step begins, takes long, ends, fails or asks when the suite says so.
 * So every claim here is about what the page does with a step, never about how fast a computer is.
 *
 *   A at rest: no runner, nothing animated, no look at the job · B a run, step by step · C slow · D failed at each step
 *   E the deletion question · F the phone's copy after the backup, and failing · G an automatic backup, a handoff
 *   H one computer to five, 375 px, light and dark, reduced motion · I keyboard, focus and the spoken line
 *
 *   node scripts/e2e-backup-live.mjs [--shots <dir>] [--only A,B]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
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
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); return; }
  failed++;
  console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : ''));
};
if (!findBrowser()) { console.log('⊘ e2e-backup-live: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-blive-'));
const dirs = { home: path.join(base, 'home'), domains: path.join(base, 'home', 'Knowledge'), user: path.join(base, 'userdata') };
for (const d of [path.join(dirs.domains, 'reading', 'wiki'), dirs.user]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(dirs.domains, 'reading', 'CLAUDE.md'), '# reading\n\nA synthetic domain.\n');
writeFileSync(path.join(dirs.domains, 'reading', 'wiki', 'index.md'), '# reading\n');
writeFileSync(path.join(dirs.user, '.curator-config.json'), JSON.stringify({ domainsPath: dirs.domains }), { mode: 0o600 });
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const back = await freePort();
const front = await freePort();
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(back), CURATOR_NO_OPEN: '1', HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.user, CURATOR_TEST_DOMAINS_DIR: dirs.domains,
  CURATOR_TEST_INSTALL_HOME: dirs.home, DOTENV_CONFIG_PATH: path.join(base, 'none.env'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

// ── the world, moved by hand ───────────────────────────────────────────────
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const OTHERS = () => [
  { key: 'install:a', name: 'MacBook Pro', lastBackupAt: ago(6), lastBackupKnown: true, waitingForIt: 0, savesWaiting: 0 },
  { key: 'install:b', name: 'Windows PC', lastBackupAt: ago(60 * 22), lastBackupKnown: true, waitingForIt: 41, savesWaiting: 0 }];
const W = {};
function world(o = {}) {
  Object.assign(W, { up: 1, down: 21, lastBackup: ago(60 * 20), needs: [], heldBack: 0, others: OTHERS(),
    phone: { asOf: ago(60 * 20), state: 'older', domains: 8, line: null }, auto: { enabled: true, lastAt: ago(60 * 20), lastOutcome: 'nothing' }, lastHandoff: null,
    running: null, last: null, phoneJob: null, originals: 98, seq: W.seq || 0 }, o);
}
world();
const thisC = { key: 'install:t', name: 'Mac mini M1', platform: 'darwin', installIds: ['t'], machineIds: [], publishable: true, published: { state: 'current' } };
const ANSWER = {
  '/api/sync/status': () => ({ configured: true, changesCount: W.up, uncommittedCount: W.up, unpushedCommits: 0, lastSync: W.lastBackup, repoUrl: 'https://github.com/you/my-brain.git',
    workTreeShown: '~/Curator/domains', needs: W.needs, needsCount: W.needs.length, heldBack: W.heldBack, auto: W.auto, job: W.running, lastHandoff: W.lastHandoff }),
  '/api/sync/overview': () => ({ ok: true, configured: true, headline: { wikiBackedUp: W.up === 0 && !W.needs.length, originals: { count: W.originals, bytes: 28000000 } },
    thisComputer: { ...thisC, lastBackupAt: W.lastBackup, pending: W.up, pendingDomains: W.up ? [{ domain: 'reading', name: 'Reading', count: W.up }] : [] },
    remote: { repo: 'you/my-brain', branch: 'main', domains: 8, files: 6214, private: true, incoming: W.down, incomingCheckedAt: ago(1), incomingFrom: W.down ? ['install:a'] : [] },
    others: W.others, token: { state: 'works', checkedAt: ago(5) }, needs: W.needs, primary: W.up || W.needs.length ? 'back-up-now' : null, phone: W.phone }),
  '/api/sync/originals': () => ({ ok: true, count: W.originals, bytes: 28000000, domains: [{ domain: 'reading', name: 'Reading', count: W.originals, bytes: 28000000, revealable: true }], list: 'a.pdf', garbled: { count: 0 }, platform: 'darwin' }),
  '/api/computers': () => ({ ok: true, thisComputer: thisC, others: W.others, syncConfigured: true }),
  '/api/sync/remote-status': () => ({ configured: true, remoteChecked: true, behindFiles: W.down, checkedAt: ago(1) }),
  '/api/sync/pending': () => ({ configured: true, up: { total: W.up, files: [], byDomain: { reading: W.up } }, down: { total: W.down, files: [], byDomain: {} } }),
  '/api/sync/backup-report': () => ({ configured: true, nestedRepos: [], secretFiles: [] }),
  '/api/sync/auto': () => ({ ok: true, ...W.auto }),
  '/api/sync/job': () => ({ running: W.running, last: W.last, phone: W.phoneJob }),
};
const hits = {};
let slowBadges = 0;   // how long GitHub takes to answer the badges' own question
let held = null;   // the response of the run that goes
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const proxy = http.createServer((req, res) => {
  const at = req.url.split('?')[0];
  hits[at] = (hits[at] || 0) + 1;
  if (req.method === 'POST' && /^\/api\/sync\/(sync|push|pull)$/.test(at)) {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      W.sent = body ? JSON.parse(body) : null;
      W.running = { id: ++W.seq, kind: at.split('/').pop(), auto: false, startedAt: new Date().toISOString(), steps: [] };
      held = res;
    });
    return;
  }
  if (slowBadges && at === '/api/sync/remote-status') { setTimeout(() => send(res, 200, ANSWER[at]()), slowBadges); return; }
  if (req.method === 'GET' && ANSWER[at]) { send(res, 200, ANSWER[at]()); return; }
  const p = http.request({ host: '127.0.0.1', port: back, path: req.url, method: req.method,
    headers: { ...req.headers, host: `localhost:${back}`, ...(req.headers.origin ? { origin: `http://localhost:${back}` } : {}) } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on('error', () => { res.destroy(); });
  req.pipe(p);
});
await new Promise((r) => { proxy.listen(front, '127.0.0.1', r); });
const origin = `http://localhost:${front}`;

/** The step `id` begins (whatever went before it is done); `n` its number, `agoMs` how long it already goes. */
function begin(id, { n, agoMs = 0, job = W.running, of } = {}) {
  const now = Date.now();
  for (const s of job.steps) if (s.state === 'doing') { s.state = 'done'; s.finishedAt = new Date(now).toISOString(); }
  const had = job.steps.find((s) => s.id === id);
  const s = { id, state: 'doing', startedAt: new Date(now - agoMs).toISOString(), ...(n !== undefined ? { n } : {}), ...(of ? { of } : {}) };
  if (had) Object.assign(had, s); else job.steps.push(s);
}
function finish(result) {
  for (const s of W.running.steps) if (s.state === 'doing') s.state = 'done';
  W.last = { ...W.running, state: 'done', finishedAt: new Date().toISOString(), result };
  W.running = null;
  send(held, 200, result);
  held = null;
}
function fail(error, extra = {}, code = 500) {
  for (const s of W.running.steps) if (s.state === 'doing') s.state = 'failed';
  W.last = { ...W.running, state: 'failed', finishedAt: new Date().toISOString(), error, ...extra };
  W.running = null;
  send(held, code, { error, ...extra });
  held = null;
}
const RESULT = (nIn, nOut, more = {}) => ({ pullResult: { filesChanged: nIn }, pushResult: { pushed: nOut > 0, filesChanged: nOut, ...more } });
const started = async () => { for (let i = 0; !held && i < 600; i++) await delay(10); if (!held) throw new Error('no run was started'); };

let browser = null;
try {
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const errors = [];
  await page.send('Runtime.enable');
  conn.on(page.sessionId, 'Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails.exception ? p.exceptionDetails.exception.description : p.exceptionDetails.text));
  const look = { theme: 'light', w: 1240, h: 900, motion: 'no-preference' };
  const setLook = async (o) => {
    Object.assign(look, o);
    await page.setViewport(look.w, look.h, 1);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: look.theme }, { name: 'prefers-reduced-motion', value: look.motion }] });
  };
  const until = async (label, fn, arg, ms = 12000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(60);
    }
  };
  const open = async (o = {}, l = {}) => {
    // A run left open is answered: a browser sends a request whose connection broke once more.
    if (held) { W.running = null; send(held, 500, { error: 'The suite went on.' }); held = null; await delay(300); }
    await page.navigate('about:blank');
    world(o);
    await setLook({ theme: 'light', w: 1240, h: 900, ...l });
    await page.navigate(origin + '/api/version');
    await page.evaluate((t) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', t); localStorage.setItem('curator-next-view', 'sync');
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, look.theme);
    await page.navigate(origin);
    await until('the page', () => !!document.querySelector('.syn-v412 #syn-live') && !document.querySelector('.sync-checking'), null, 40000);
    await delay(700);
  };
  const run = async (o, l) => { await open(o, l); await press('#btn-sync-now'); await started(); };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => { document.querySelectorAll('.cur-toast, [data-toast], #model-retirement-banner').forEach((t) => { t.style.display = 'none'; }); });
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const T = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const press = async (sel) => {
    const h = await until('a still ' + sel, async (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest' });
      const a = el.getBoundingClientRect();
      await new Promise((r) => { setTimeout(r, 80); });
      const b = el.getBoundingClientRect();
      if (a.y !== b.y || !b.width) return null;
      const x = b.x + b.width / 2; const y = b.y + b.height / 2;
      const t = document.elementFromPoint(x, y);
      return t && (t === el || el.contains(t)) ? { x, y } : null;
    }, sel);
    await page.click(h.x, h.y);
  };
  const key = async (k, code, n, text) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: n, ...(text ? { text } : {}) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: n });
  };
  const seen = () => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : '');
    const r = q('#syn-live .kl-run'); const btn = q('#btn-sync-now');
    return { run: r ? r.className.replace('kl-run is-', '') + ':' + (r.querySelector('svg') ? r.querySelector('svg').dataset.icon : '') + ':' + txt(r) : '',
      line: txt(q('#syn-line b')), more: txt(q('#syn-line .kl-words span')), role: q('#syn-line .kl-words').getAttribute('role'), line2: txt(q('#syn-line-1')),
      me: q('#syn-live .kl-place').className.replace('kl-place', '').trim(), meSub: txt(q('#syn-live .kl-place small + small')), route: q('#syn-live .kl-r').className.replace(/kl-r|is-hv/g, '').trim(), stop: !!q('#syn-live .kl-stop'),
      outs: [...document.querySelectorAll('#syn-live .syn-out')].map((o) => txt(o)), btn: btn ? txt(btn) + (btn.disabled || btn.getAttribute('aria-disabled') === 'true' ? ' off' : '') : 'none', spins: !!q('.sync-now-icon.is-spinning'),
      moving: q('#syn-live').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty), again: txt(q('#btn-sync-again')),
      focus: document.activeElement === document.body ? 'BODY' : document.activeElement.id || document.activeElement.className, primaries: document.querySelectorAll('.syn-page .btn-primary').length };
  });
  /** Waits for the line to say `want`, and gives what is on the page then. */
  const see = async (want, ms) => { try { await until(want, (w) => { const l = document.querySelector('#syn-line b'); return !!l && l.innerText.includes(w); }, want, ms); } catch { /* the check says what is there */ } return seen(); };
  const sideways = () => page.evaluate(() => { const m = document.querySelector('#main'); return m.scrollWidth <= m.clientWidth + 1; });
  const part = async (id, fn) => { if (ONLY && !ONLY.includes(id)) return; console.log('\n' + id); try { await fn(); } catch (err) { step(id + ' ran to its end', false, err.message); } };
  const readStatusAgain = () => page.evaluate(() => { document.dispatchEvent(new CustomEvent('curator:setup-changed')); });   // as the app's own minute does

  await part('A', async () => {
    await open();
    await shot('1a-rest-light');
    const s = await seen(); const nums = await T('.syn-main');
    step('the picture and its line: 1 to send, 21 to bring in, what waits for the others, the phone older than GitHub', /1 to send/.test(nums) && /21 to bring in/.test(nums) && s.line === '1 change here is not backed up'
      && s.more === '21 changes from MacBook Pro wait on GitHub.' && /nothing waiting/.test(s.outs[0]) && /up to 41 waiting/.test(s.outs[1]) && /older than GitHub/.test(s.outs[2]), { nums, s });
    step('at rest nothing is drawn: no runner in the page, no running animation', s.run === '' && s.moving.length === 0, s);
    const h0 = { ...hits };
    await delay(5000);
    const more = Object.keys(hits).filter((k) => hits[k] !== (h0[k] || 0) && /sync|computers/.test(k));
    step('five seconds at rest: not one look at the job, no request of this page', !more.length, more);
    step('one primary, in the header', s.primaries === 1 && s.btn === 'Back up now', s);
    await press('#syn-open-changes');
    await until('the drawer', () => !!document.querySelector('#reader-root [data-kit-drawer]'));
    step('"1 to send" opens the changes by domain', /Reading/.test(await T('#reader-root')));
    await key('Escape', 'Escape', 27);
    await delay(500);
    step('Escape hands the focus back to it', (await seen()).focus === 'syn-open-changes', (await seen()).focus);
  });

  await part('B', async () => {
    await run();
    let s = await see('Backing up…', 3000);
    step('pressed, no step known yet: words, no movement in the picture', s.line === 'Backing up…' && s.run === '' && !s.me.includes('busy') && s.btn === 'Backing up… off' && s.spins && s.focus === 'btn-sync-now', s);
    begin('look'); s = await see('Looking for changes here…');
    step('look: this computer breathes, nothing travels', s.me === 'is-busy' && s.run === '' && s.moving.includes('kl-breathe'), s);
    begin('ask'); s = await see('Asking GitHub');
    step('ask: a question goes to GitHub', s.run === 'going:ask:' && s.me === '', s);
    begin('in', { n: 21 }); s = await see('Bringing in 21 changes…');
    step('in: a parcel "21" comes here', s.run === 'coming:page:21' && s.moving.includes('kl-x'), s);
    await delay(700); await shot('1b-in-21');
    await page.evaluate(() => { window.__run = document.querySelector('.kl-run'); });
    await delay(1500);
    step('its node stays the same over the looks at the job, so it moves on', await page.evaluate(() => window.__run === document.querySelector('.kl-run')));
    begin('join'); s = await see('Joining them with yours…');
    step('join: this computer breathes', s.me === 'is-busy' && s.run === '', s);
    begin('look'); s = await see('Looking for changes here…');
    const list = await page.evaluate(() => [...document.querySelectorAll('#syn-live ol li')].map((x) => x.textContent).join('|'));
    step('the second look is after the join, and the list of steps says so', s.me === 'is-busy' && list === 'Look for changes here: done|Ask GitHub: done|Bring in changes (21): done|Join them with yours: done|Look for changes here again: now', list);
    begin('send', { n: 1 }); s = await see('Sending 1 change to GitHub…');
    step('send: a parcel "1" goes out', s.run === 'going:page:1', s);
    await delay(700); await shot('1c-send-1');
    Object.assign(W, { up: 0, down: 0, lastBackup: new Date().toISOString(), phoneJob: { id: 9, kind: 'phone', state: 'doing', startedAt: new Date().toISOString(), steps: [] } });
    W.others[0].waitingForIt = 1; W.others[1].waitingForIt = 42;
    begin('phone', { job: W.phoneJob, n: 2, of: 8 });
    finish(RESULT(21, 1, { phoneStarted: true }));
    s = await see('Your knowledge is backed up');
    step('backed up: said while the phone’s copy goes on, "3 of 8 domains", nothing turns on the button', /domain 3 of 8/.test(s.more) && /3 of 8 domains/.test(s.outs[2]) && !s.spins && s.route.includes('is-lit'), s);
    await until('the counts read again', () => /up to 42 waiting/.test(document.querySelector('#syn-live').innerText));
    s = await seen();
    step('then Back up now can be pressed again, with the copy still going', s.btn === 'Back up now' && /Backed up just now/.test(s.meSub), s);
    await delay(200); await shot('1d-phone-3-of-8');
    begin('phone-send', { job: W.phoneJob });
    await until('the phone parcel', () => !!document.querySelector('.kl-run [data-icon="phone"]')); s = await seen();
    step('then a phone’s parcel to GitHub', s.run === 'going:phone:' && /Now sending your phone’s copy/.test(s.more), s);
    await delay(600); await shot('1e-phone-send');
    W.phoneJob.steps.forEach((x) => { x.state = 'done'; });
    W.phone = { asOf: new Date().toISOString(), state: 'same', domains: 8, line: null };
    Object.assign(W.phoneJob, { state: 'done', finishedAt: new Date().toISOString(), result: { pushed: true, asOf: new Date().toISOString() } });
    await until('the end', () => /same as GitHub/.test(document.querySelector('#syn-live').innerText)); await delay(400); s = await seen();
    step('the end: what was sent and brought in, the phone same as GitHub', s.more === 'Sent 1, brought in 21, just now.' && /as of just now/.test(s.outs[2]), s);
    await shot('1f-end');
    const j = hits['/api/sync/job'];
    await delay(1500); s = await seen();
    step('and all is still: no runner, no animation, the job is not looked at', s.run === '' && s.moving.length === 0 && hits['/api/sync/job'] === j, { s, looks: hits['/api/sync/job'] - j });
    // A run that is over between two looks is still seen, in order, never ahead.
    await open({ down: 0 });
    await page.evaluate(() => {
      window.__l = [];
      new MutationObserver(() => {
        const l = document.querySelector('#syn-line b'); const r = document.querySelector('.kl-run');
        const x = (l ? l.innerText : '') + (r ? ' [' + r.className.split('is-')[1] + ']' : '');
        if (window.__l[window.__l.length - 1] !== x) window.__l.push(x);
      }).observe(document.querySelector('#view-root'), { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await press('#btn-sync-now'); await started();
    begin('look'); begin('ask'); begin('send', { n: 1 });
    Object.assign(W, { up: 0, lastBackup: new Date().toISOString() });
    finish(RESULT(0, 1));
    await see('Your knowledge is backed up');
    const l = (await page.evaluate(() => window.__l)).join(' > ');
    step('a run over in a moment is shown step by step, each journey once', /Looking.* > Asking GitHub what is new… \[there\].* > Sending 1 change to GitHub… \[there\].* > Your knowledge is backed up/.test(l), l);
  });

  await part('C', async () => {
    await run();
    begin('look'); begin('ask', { agoMs: 13000 });
    const s = await see('GitHub is slow to answer');
    step('slow: what it waits for, since when, and that nothing is lost', /Your changes are safe on this computer; you can leave this page\./.test(s.more) && /Asked 1\d seconds ago\./.test(await T('#syn-line .syn-wait')) && s.run === 'going:ask:', s);
    await delay(700); await shot('2a-slow');
    step('the counted seconds are not in the spoken sentence', !/seconds/.test(await T('#syn-line .kl-words')));
    await press('#rail .rail-btn[data-view="home"]'); await delay(500);
    const j = hits['/api/sync/job'];
    await delay(1500);
    step('on another page the steps are not looked at', hits['/api/sync/job'] === j, hits['/api/sync/job'] - j);
    await press('#rail .rail-btn[data-view="sync"]');
    const b = await see('GitHub is slow to answer', 6000);
    step('back again: the run where it stands, not from its beginning', b.line === 'GitHub is slow to answer' && b.run === 'going:ask:', b);
    Object.assign(W, { up: 0, down: 0 });
    finish(RESULT(0, 0));
    const e = await see('Your knowledge is backed up');
    step('and its end', e.more.startsWith('Nothing new to send.'), e);
  });

  await part('D', async () => {
    const at = { look: 'is-bad', ask: '', in: '', join: 'is-bad', send: '' };
    for (const id of Object.keys(at)) {
      await run();
      for (const k of Object.keys(at)) { begin(k, k === 'in' ? { n: 21 } : k === 'send' ? { n: 1 } : {}); if (k === id) break; }
      if (id === 'send') W.down = 0;
      await delay(900);
      fail('GitHub could not be reached. Check the internet connection.', { code: 'sync-network', detail: 'fatal: unable to access' });
      await see('GitHub could not be reached');
      await until('the button', () => { const b = document.querySelector('#btn-sync-again'); return b && !b.disabled; });
      let s = await seen();
      const came = id === 'send';
      step('failed at ' + id + ': it stops there, the reason, what did arrive, one button', s.role === 'alert' && s.me === at[id] && s.stop === !at[id] && s.run === '' && s.moving.length === 0
        && /21 changes came in\./.test(s.more) === came && /Your 1 change is still only on this computer\./.test(s.more) && s.again === 'Try again' && s.btn === 'none' && s.primaries === 1 && s.focus === 'btn-sync-again', s);
      if (id === 'send') {
        await shot('2b-failed');
        await setLook({ w: 375, h: 1000 }); await delay(300); await shot('3d-failed-375');
        step('375 px: nothing sideways', await sideways());
        await setLook({ w: 1240, h: 900 });
        await press('#btn-sync-again'); await started(); s = await seen();
        step('Try again starts the same run, and the focus is on the button that shows it', W.running.kind === 'sync' && s.focus === 'btn-sync-now', s);
      }
    }
    await run();
    begin('look'); begin('ask'); await delay(500);
    fail('GitHub did not accept the GitHub token saved for Backup. Replace it in Setup › GitHub access.', { code: 'sync-token-rejected' });
    await until('the door', () => !!document.querySelector('#syn-line [data-setup-door]')); const s = await seen();
    step('a refused token leads to Setup, not to the same press', !s.again && /Fix in Setup/.test(await T('#syn-line')) && s.primaries === 1, s);
  });

  await part('K', async () => {
    // Old changes: the button stands at the top right before the press and stays there (release review of v4.22.0).
    for (const w of [1240, 375]) {
      await open({ needs: [{ id: 'stale-changes', days: 4, count: 1, fix: 'back-up-now' }] }, { w });
      const at = () => page.evaluate(() => { const b = document.querySelector('#btn-sync-now'); const r = b.getBoundingClientRect(); const l = document.querySelector('#syn-live').getBoundingClientRect(); return { right: Math.round(r.right), left: Math.round(r.left), top: Math.round(r.top), h: Math.round(r.height), picture: Math.round(l.top), n: document.querySelectorAll('#btn-sync-now').length }; });
      const a = await at(); await press('#btn-sync-now'); await started(); begin('look'); await delay(500); const b = await at();
      step(w + ' px, an old change waits: Back up now does not move when it is pressed, nor what is below it', a.top === b.top && a.h === b.h && a.picture === b.picture && (a.right === b.right || a.left === b.left) && a.top < a.picture && a.n === 1, { a, b });
      await shot('4-old-' + w);
    }
    await run();
    const n = hits['/api/sync/sync'];
    begin('look'); begin('ask'); begin('in', { n: 21 }); begin('join'); begin('look'); begin('send', { n: 1 });
    Object.assign(W, { up: 0, down: 0, lastBackup: new Date().toISOString() }); finish(RESULT(21, 1));
    await delay(450);
    const at = await page.evaluate(() => { const b = document.querySelector('#btn-sync-now'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, t: b.innerText.trim() }; });
    await page.click(at.x, at.y); await delay(500);
    step('a press on "Backing up…" while a quick run’s last steps are shown starts nothing', /Backing up/.test(at.t) && hits['/api/sync/sync'] === n && !held, { at, more: hits['/api/sync/sync'] - n });
    const s = await see('Your knowledge is backed up');
    step('and the end is that run’s own', s.more.startsWith('Sent 1, brought in 21') && s.btn === 'Back up now', s);
  });

  await part('E', async () => {
    const details = { direction: 'out', count: 34, pages: 34, byDomain: [{ domain: 'Reading', count: 30 }, { domain: 'Night Sky', count: 4 }], sample: ['reading/wiki/a.md'], paths: ['reading/wiki/a.md'], confirmToken: 'tok1' };
    const ask = async () => {
      await run({ up: 34 });
      begin('look'); begin('ask'); begin('in', { n: 21 }); begin('join'); begin('look'); await delay(500);
      fail('This backup would delete 34 pages.', { code: 'sync-deletions-need-confirm', details }, 409);
      await until('the question', () => { const b = document.querySelector('#btn-deletions-confirm'); return b && !b.disabled; });
      await delay(400);
    };
    await page.navigate('about:blank'); slowBadges = 2500;
    const t0 = Date.now(); await run({ up: 34 });
    await page.evaluate(() => { window.__q = []; new MutationObserver(() => { const l = document.querySelector('#syn-line'); if (l && /34 pages/.test(l.innerText)) window.__q.push(l.innerText.replace(/\s+/g, ' ')); }).observe(document.querySelector('#view-root'), { subtree: true, childList: true, characterData: true }); });
    begin('look'); await delay(500);
    fail('This backup would delete 34 pages.', { code: 'sync-deletions-need-confirm', details }, 409);
    const t1 = Date.now(); await until('the question', () => { const b = document.querySelector('#btn-deletions-confirm'); return b && !b.disabled; });
    const took = Date.now() - t1; const q = await page.evaluate(() => window.__q);
    step('the question is a question from its first picture, however slow the badges are', q.length > 0 && q.every((x) => x.startsWith('Delete 34 pages from GitHub?')), { took, t: t1 - t0, q: q.slice(0, 2) });
    slowBadges = 0;
    await ask();
    let s = await seen();
    await shot('2c-question');
    step('the question: the number, the domains, what to do; ◆ on the line; three buttons, no Back up now', s.line === 'Delete 34 pages from GitHub?'
      && s.more === 'They are gone on this computer (Reading 30 · Night Sky 4). If you didn’t delete them on purpose, press Cancel. Nothing is changed.' && s.route.includes('is-need') && s.stop && s.role === 'alert' && s.btn === 'none'
      && /Cancel Show the pages Delete them/.test(await T('#syn-line .kl-under')), s);
    step('the focus is on the question', s.focus === 'syn-line', s.focus);
    await setLook({ w: 375, h: 1000 }); await delay(300); await shot('3e-question-375');
    step('375 px: nothing sideways', await sideways());
    await setLook({ w: 1240, h: 900 });
    await press('#btn-deletions-show');
    step('Show the pages lists them', /reading\/wiki\/a\.md/.test(await until('the reader', () => { const r = document.querySelector('#reader-root'); return r && /a\.md/.test(r.innerText) ? r.innerText : ''; })));
    await key('Escape', 'Escape', 27); await delay(600);
    await press('#btn-deletions-cancel'); s = await seen();
    step('Cancel: nothing was changed, said; Back up now is back with the focus', s.line === 'Cancelled' && /Nothing was changed: no file was deleted here or on GitHub\./.test(s.more) && s.focus === 'btn-sync-now' && !held, s);
    await ask();
    await press('#btn-deletions-confirm'); await started();
    step('Delete them sends the token of that question', JSON.stringify(W.sent) === '{"confirmDeletions":["tok1"]}', W.sent);
    begin('look'); Object.assign(W, { up: 0, down: 0 }); finish(RESULT(0, 34));
    s = await see('Your knowledge is backed up');
    step('and it ends', s.more.startsWith('Sent 34'), s);
  });

  await part('F', async () => {
    await run();
    begin('look'); begin('send', { n: 1 }); await delay(500);
    Object.assign(W, { up: 0, down: 0, lastBackup: new Date().toISOString(), phoneJob: { id: 9, kind: 'phone', state: 'failed', startedAt: ago(0), finishedAt: ago(0),
      steps: [{ id: 'phone', state: 'done', n: 8, of: 8, startedAt: ago(0) }, { id: 'phone-send', state: 'failed', startedAt: ago(0) }], line: 'GitHub could not be reached for the last step.' } });
    W.phone.line = W.phoneJob.line;
    finish(RESULT(21, 1, { phoneStarted: true }));
    await see('Your knowledge is backed up');
    await until('ready again', () => { const b = document.querySelector('#btn-sync-now'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true'; }); await delay(500);
    const s = await seen(); await shot('2d-phone-failed');
    const marks = await page.evaluate(() => [...document.querySelectorAll('#syn-live .kl-line .kit-mk svg')].map((x) => x.getAttribute('class')));
    step('only the phone’s copy failed: ✓ Backed up first, ✕ at the phone’s own line and box, one button', marks.length === 2 && /ready/.test(marks[0]) && /error/.test(marks[1]) && /Your phone still reads the copy as of/.test(s.line2)
      && /could not be reached for the last step/.test(s.line2) && /not refreshed/.test(s.outs[2]) && s.route.includes('is-lit') && s.btn === 'Back up now' && s.primaries === 1, { s, marks });
    await open({ up: 0, down: 0, lastBackup: ago(6), phone: { asOf: null, state: 'none', domains: 8, line: null } });
    const n = await seen();
    step('no copy from here yet: said, with what makes it', /no copy from here yet (?:Look at what came in ›? ?)?not made here yet/.test(n.outs[2]) && /Back up now makes it\./.test(n.more), n);
  });

  await part('G', async () => {
    await open({ up: 3, down: 0 });
    W.running = { id: 77, kind: 'push', auto: true, startedAt: new Date().toISOString(), steps: [] };
    begin('look'); begin('send', { n: 3 });
    await readStatusAgain();
    let s = await see('Automatic backup: sending 3 changes to GitHub…');
    step('an automatic backup the page catches is live', s.run === 'going:page:3' && s.btn.endsWith('off'), s);
    await delay(600); await shot('2e-automatic');
    Object.assign(W, { running: null, up: 0, lastBackup: new Date().toISOString(), auto: { enabled: true, lastAt: new Date().toISOString(), lastOutcome: 'sent' } });
    s = await see('Automatic backup sent 3 changes');
    step('its end, in the past tense', s.more === 'Just now.', s);
    await delay(1500); s = await seen();
    step('nothing moves after it', s.moving.length === 0 && s.run === '', s);
    await open({ up: 0, down: 0 });
    W.lastHandoff = { at: new Date().toISOString(), from: 'MacBook Pro', direction: 'in' };
    await readStatusAgain();
    s = await see('A handoff arrived from MacBook Pro');
    step('a handoff that came by itself: one journey here, the words after it', s.run.startsWith('back:handoff'), s);
    await shot('2f-handoff');
    await delay(1300); s = await seen();
    step('once', s.run === '' && s.moving.length === 0 && s.line === 'A handoff arrived from MacBook Pro', s);
  });

  await part('H', async () => {
    const other = (name, n) => ({ key: 'install:' + name, name, lastBackupAt: ago(60 * 24 * 3), lastBackupKnown: true, waitingForIt: n, savesWaiting: n ? 1 : 0 });
    const cases = { 'one-computer': { others: [], phone: null, up: 6, down: 0 }, 'one-and-a-phone': { others: [] }, 'two-computers': { others: OTHERS().slice(0, 1), phone: null },
      'five-and-a-phone': { others: [...OTHERS(), other('Office iMac', 118), other('A computer with quite a long name in the study', 3)] } };
    for (const [name, w] of Object.entries(cases)) {
      for (const [theme, width] of [['light', 1240], ['dark', 820], ['light', 375]]) {
        await open(w, { theme, w: width, h: 1100 });
        await shot('h-' + name + '-' + width);
        const r = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('#syn-live .kl-place, #syn-live .syn-out')].map((e) => e.getBoundingClientRect());
          const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const nums = [...document.querySelectorAll('.syn-num')].map((e) => e.getBoundingClientRect());
          return { over: boxes.some((a, i) => boxes.some((b, j) => i < j && meet(a, b))), hit: nums.some((a) => boxes.some((b) => meet(a, b))), n: boxes.length,
            cut: [...document.querySelectorAll('#syn-live .kl-place *, #syn-live .syn-out *')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent.slice(0, 40)) };
        });
        step(name + ', ' + width + ' px, ' + theme + ': no box over another, nothing cut, nothing sideways', !r.over && !r.hit && !r.cut.length && await sideways(), r);
      }
    }
    await run({}, { theme: 'dark', w: 375, h: 1100 });
    begin('look'); begin('ask'); begin('in', { n: 21 });
    await see('Bringing in 21 changes…'); await delay(500); await shot('3b-in-375');
    step('375 px: the parcel travels down the line', (await seen()).moving.includes('kl-y'));
    await setLook({ motion: 'reduce', w: 1240, h: 900 }); await delay(400);
    const s = await seen();
    if (!s.run) throw new Error('no runner: ' + JSON.stringify(s) + JSON.stringify(W.running));
    const mid = await page.evaluate(() => { const a = document.querySelector('.kl-run > span').getBoundingClientRect(); const b = document.querySelector('.kl-r').getBoundingClientRect(); return Math.abs((a.left + a.width / 2 - b.left) / b.width - 0.5); });
    step('reduced motion: nothing moves in the picture, the parcel stands half way, the words are the same', s.moving.length === 0 && mid < 0.02 && s.line === 'Bringing in 21 changes…', { s, mid });
    await shot('3g-reduced');
    await setLook({ motion: 'no-preference' });
  });

  await part('I', async () => {
    await open({}, { theme: 'dark' });
    await shot('1a-rest-dark');
    const spoken = await page.evaluate(() => ({ role: document.querySelector('#syn-line .kl-words').getAttribute('role'), label: document.querySelector('#syn-live').getAttribute('aria-label'),
      list: document.querySelector('.syn-outs').getAttribute('aria-label'), hidden: !!document.querySelector('.syn-map').getAttribute('aria-hidden') }));
    step('the picture is named and read; the line is a status', spoken.role === 'status' && /this computer, GitHub/.test(spoken.label) && spoken.list && !spoken.hidden, spoken);
    const order = [];
    await page.evaluate(() => { document.querySelector('#btn-sync-now').focus(); });
    for (let i = 0; i < 4; i++) { order.push((await seen()).focus); await key('Tab', 'Tab', 9); await delay(60); }
    step('Tab: Back up now, Rename, the changes', order.indexOf('syn-cn-rename') > 0 && order.indexOf('syn-open-changes') > order.indexOf('syn-cn-rename'), order);
    await page.evaluate(() => { document.querySelector('#btn-sync-now').focus(); });
    await key('Enter', 'Enter', 13, '\r'); await started();
    let s = await seen();
    step('Enter starts it, and the focus stays', s.focus === 'btn-sync-now', s);
    const posts = hits['/api/sync/sync'];
    await press('#btn-sync-now'); await delay(200);
    step('a second press starts nothing', hits['/api/sync/sync'] === posts);
    begin('look'); Object.assign(W, { up: 0, down: 0 }); finish(RESULT(0, 0));
    await see('Your knowledge is backed up'); await until('ready', () => !document.querySelector('#btn-sync-now[aria-disabled]')); s = await seen();
    step('at the end the focus is still there', s.focus === 'btn-sync-now', s);
    await press('#syn-cn-rename');
    step('Rename, in this computer’s box, opens the name once', /name/i.test(await until('the drawer', () => { const r = document.querySelectorAll('#reader-root [data-kit-drawer]'); return r.length === 1 ? r[0].innerText : ''; })));
  });
  step('no error in the page', errors.length === 0, errors.slice(0, 3));
} catch (err) {
  step('the suite ran to its end', false, err.stack);
} finally {
  if (browser) { try { await browser.close(); } catch { /* gone */ } }
  proxy.closeAllConnections();
  proxy.close();
  child.kill();
  await delay(300);
  rmSync(base, { recursive: true, force: true });
}
if (failed && log) console.log(log.split('\n').filter((l) => /error/i.test(l)).slice(-5).join('\n'));
console.log(`\ne2e-backup-live: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
