#!/usr/bin/env node
/**
 * e2e-who-wide.mjs — PRO'S HOME, "Who is working where" IN EVERY SHAPE (LIVE_LOCAL; v4.27.0), in a real browser.
 *
 * The real app on a free port over an invented week (test-helpers/work-world.mjs); who works where and the backup's state
 * are given to the page by hand, so that every shape can stand: 0 to 5 agents here, 0 to 3 other computers, a colleague,
 * the cloud with 0 to 7 tasks, plan figures, with and without a backup; 375 to 1920 px, dark and light.
 *   A where the cloud stands, no box over another, no line through a box it does not lead to, nothing cut off sideways,
 *     each task once; B a real pointer press on a card opens its task's own project; C the sign on the new line:
 *     from The Curator to the cloud and home again, then rest; with reduced motion none
 *
 *   node scripts/e2e-who-wide.mjs [--shots <dir>] [--dump <file>]   (--dump: the rest of Home, to hold against another version)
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
import { writeWeek, HERE } from './test-helpers/work-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? path.resolve(args[args.indexOf(n) + 1]) : null);
const SHOTS = opt('--shots'); const DUMP = opt('--dump');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 1200) : '')); } };
if (!findBrowser()) { console.log('⊘ e2e-who-wide: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

// ── the invented shapes ────────────────────────────────────────────────────
const NOW = Date.now();
/** Ages stand still from one opening to the next, so that only what a step changes is news; 0 is really now. */
let opened = NOW;
const ago = (min) => new Date((min ? opened : Date.now()) - min * 60e3).toISOString();
const task = (id, title, project, state = 'in-progress') => ({ id, title, state, project, as: 'build' });
const AGENTS = () => [
  { id: 'claude-code', label: 'Claude Code (terminal)', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(1), lastSavedAt: ago(5), role: 'orchestrator', project: { domain: 'projects', project: 'lecture-series' }, task: task('T-003', 'Basket', 'exhibit-site'), taskOn: { domain: 'projects', project: 'exhibit-site', lastSavedAt: ago(14) } },
  { id: 'antigravity', label: 'Antigravity', state: 'used', lastUsedAt: ago(12), lastSavedAt: ago(13), project: { domain: 'projects', project: 'exhibit-site' }, task: task('T-004', 'Price list', 'exhibit-site') },
  { id: 'codex', label: 'Codex', state: 'used', lastUsedAt: ago(12), lastSavedAt: ago(13), project: { domain: 'projects', project: 'exhibit-site' }, task: task('T-007', 'Audio guide', 'exhibit-site', 'in-review') },
  { id: 'cursor', label: 'Cursor', state: 'open-now', openNow: true, openSince: ago(30), lastUsedAt: ago(45), lastSavedAt: ago(50), project: { domain: 'projects', project: 'lecture-series' }, task: null },
  { id: 'opencode', label: 'OpenCode', state: 'used', lastUsedAt: ago(90), lastSavedAt: ago(95), project: { domain: 'projects', project: 'lecture-series' }, task: null },
].map((h) => ({ kind: 'harness', inUseNow: false, openNow: false, role: null, agent: h.id + '/m1', ...h }));
const LEAD = { scope: 'claude-code', machine: 'm1', here: true };
const W = (id, t, title, o = {}) => ({ id, harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', place: 'cloud', domain: 'projects', project: 'exhibit-site', task: t, taskTitle: title, state: 'sent', pass: true, sent: ago(3), started: ago(3), taken: null, heard: ago(3), at: ago(3), movement: 'once', out: true, lead: LEAD, ...o });
const CLOUD = () => [
  W('w4', 'T-004', 'Price list', { harness: 'antigravity', harnessLabel: 'Antigravity', state: 'started', started: ago(2), taken: ago(2), heard: ago(2), at: ago(2) }), W('w3', 'T-003', 'Basket'),
  ...[['T-021', 'Opening hours and holidays in four languages'], ['T-022', 'Map of the halls'], ['T-023', 'Press kit'], ['T-024', 'Tickets'], ['T-025', 'Newsletter']].map(([t, title], i) => W('x' + i, t, title, { state: 'started', started: ago(20 + i), sent: ago(21 + i), taken: ago(20 + i), heard: ago(20 + i), at: ago(20 + i) })),
];
const PCS = () => [['Travel MacBook', 'codex', 'Codex', task('T-012', 'Captions', 'exhibit-site')], ['Office iMac', 'cursor', 'Cursor', null], ['Studio PC', 'antigravity', 'Antigravity', null]].map(([name, id, label, t], i) => ({ key: 'install:pc-' + i, name, backupAt: ago(12), sentAt: ago(12), saves: [{ harnessId: id, label, at: ago(20 + i), domain: 'projects', project: 'exhibit-site', agent: id + '/p' + i, task: t }] }));
const BEN = () => ({ people: [{ person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [{ harnessId: 'codex', label: 'Codex', at: ago(20), domain: 'projects', project: 'exhibit-site', computer: 'ThinkPad', task: task('T-031', 'Highlight matches', 'exhibit-site') }] }], teams: [{ domain: 'projects', project: 'exhibit-site', brain: { id: 'b1', label: 'Exhibit' }, repo: 'example/exhibit', checkedAt: ago(2) }] });
const LEFT = (left) => ({ left, grey: false, resetPassed: false, readAt: ago(4) });
const PLANS = () => [{ harness: 'claude-code', harnessLabel: 'Claude Code', plan: null, readAt: ago(4), grey: false, five_hour: LEFT(62), week: LEFT(28) }, { harness: 'antigravity', harnessLabel: 'Antigravity', plan: null, readAt: ago(4), grey: false, five_hour: LEFT(58), week: LEFT(84) }];
/** name → [agents here, other computers, tasks in the cloud, backup, more] */
const CASES = {
  'his-cloud': [2, 0, 2, false], 'his-cloud-backup': [2, 0, 2, true], 'alone-1': [1, 0, 0, false], 'alone-3': [3, 0, 0, false], 'backup-only': [2, 0, 0, true],
  'cloud1-a5': [5, 0, 1, false], 'cloud7-a1': [1, 0, 7, false], 'cloud2-a0': [0, 0, 2, false], 'cloud2-a5-backup': [5, 0, 2, true],
  'asks': [2, 0, 2, false, (p) => { p.workers.items[0].asks = true; }], 'not-taken': [2, 0, 2, false, (p) => { Object.assign(p.workers.items[1], { sent: ago(200), started: ago(200), heard: ago(200), at: ago(200) }); }],
  'plans': [2, 0, 2, false, (p) => { p.plans = PLANS(); }], 'plans-backup': [2, 0, 2, true, (p) => { p.plans = PLANS(); }],
  'colleague-cloud': [2, 0, 2, false, (p) => Object.assign(p, BEN())], 'colleague-cloud-backup': [2, 0, 2, true, (p) => Object.assign(p, BEN())],
  'pc1-cloud-backup': [2, 1, 2, true], 'pc2-cloud-backup': [2, 2, 2, true], 'pc3-cloud7-a5': [5, 3, 7, true], 'pc2-nocloud': [2, 2, 0, true],
};
const presence = ([agents, pcs, cloud, backup, more]) => {
  const p = { ok: true, now: ago(0), thisComputer: { key: 'install:here', name: 'Studio Mac' }, here: AGENTS().slice(0, agents), hereIdle: [], others: PCS().slice(0, pcs), people: [], teams: [], events: [], lane: { on: false, backupConnected: backup }, plans: [],
    workers: { items: CLOUD().slice(0, cloud), counts: {}, emptyLabel: 'No worker reported' }, room: { here: { state: 'fresh', word: 'Room for more', load: 2, cores: 14, memFreeGB: 21, memGB: 36, at: ago(0) }, others: [] } };
  if (more) more(p); return p;
};
const sync = (backup) => (backup ? { configured: true, changesCount: 0, needs: [], needsCount: 0, lastSync: ago(12), repoUrl: 'https://github.com/example/brain', auto: { enabled: true } } : { configured: false });

// ── the app ────────────────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-whow-'));
const ud = path.join(base, 'ud'), domains = path.join(base, 'domains'), home = path.join(base, 'home');
for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: 'pro', computerName: 'Studio Mac' }), { mode: 0o600 });
writeWeek(domains, NOW, 'normal');
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, CURATOR_TEST_INSTALL_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(base, 'none') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;

let browser = null; let conn = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 30000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  // The page hears the invented answers; everything else it asks of the real server.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__err = []; addEventListener('error', (e) => __err.push(e.message)); addEventListener('unhandledrejection', (e) => __err.push(String(e.reason && e.reason.stack || e.reason)));
    const f0 = window.fetch; const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } }); window.__n = 1;
    window.fetch = function (u, o) { const at = new URL(String(u && u.url || u), location.href).pathname; const w = JSON.parse(localStorage.getItem('e2e-world') || 'null');
      if (w && at === '/api/presence') return Promise.resolve(json({ ...w.presence, now: new Date().toISOString() })); if (w && at === '/api/sync/status') return Promise.resolve(json(w.sync));
      if (w && at === '/api/presence/marks') return f0.apply(this, arguments).then((r) => r.json()).then((m) => { for (const k of Object.keys(m)) if (k !== 'ok') m[k] = m[k] + '|' + w.n; return json(m); });
      return f0.apply(this, arguments); };` });
  const give = (c, n = 1) => page.evaluate((w) => localStorage.setItem('e2e-world', JSON.stringify(w)), { presence: presence(c), sync: sync(c[3]), n });
  const open = async (c) => {
    opened = Date.now();
    await page.navigate(origin + '/api/version');
    await page.evaluate(() => { localStorage.clear(); for (const [k, x] of Object.entries({ 'curator-next-theme': 'dark', 'curator-next-view': 'home', 'curator-next-pro': 'on', 'curator-next-onboarding-dismissed-v1': '1' })) localStorage.setItem(k, x); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
    await give(c); await page.navigate(origin);
    await until('Pro’s Home', () => document.querySelector('.hm-presence:not([aria-busy])') && document.querySelector('.hm-map-sec') && document.querySelector('.hn-card:not([aria-busy])')); await delay(500);
  };
  const theme = (t) => page.evaluate((v) => { localStorage.setItem('curator-next-theme', v); document.documentElement.setAttribute('data-theme', v); }, t);
  const shot = async (name) => { if (!SHOTS) return; const clip = await page.evaluate(() => { const r = document.querySelector('.hm-presence').getBoundingClientRect(); return { x: Math.max(0, r.left - 12), y: r.top + scrollY - 10, width: r.width + 24, height: r.height + 20, scale: 1 }; }); const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const look = () => page.evaluate(() => {
    const map = document.querySelector('.hw-map'); const box = (e) => e.getBoundingClientRect(); const M = box(map);
    const nodes = [...map.querySelectorAll('.hw-here, .hw-backup, .hw-others > .hm-pc-node, .hw-cloud')].filter((e, i, a) => a.indexOf(e) === i).map((e) => ({ id: e.dataset.hw || e.dataset.person || e.className, r: box(e) }));
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const over = []; for (let i = 0; i < nodes.length; i++) { const a = nodes[i]; if (a.r.right > M.right + 1 || a.r.left < M.left - 1 || a.r.bottom > M.bottom + 1) over.push(a.id + ' leaves the box'); for (let j = i + 1; j < nodes.length; j++) if (hit(a.r, nodes[j].r)) over.push(a.id + ' × ' + nodes[j].id); }
    // what stands in a card: nothing over its neighbour, nothing outside the card
    const bad = [];
    for (const c of map.querySelectorAll('.hm-pc-agent')) {
      const C = box(c); const kids = [...c.querySelectorAll('.hm-pc-mono, .hm-pc-name, .hm-pc-line:not(.hw-act *), .hm-pc-task, .hc-helpers, .hm-pc-state')].filter((e) => !e.closest('.hw-act') && !(e.classList.contains('hm-pc-line') && e.closest('.hc-helpers')) && box(e).width > 0);
      for (let i = 0; i < kids.length; i++) { const r = box(kids[i]); if (r.right > C.right + 1 || r.bottom > C.bottom + 1 || r.left < C.left - 1) bad.push('out: ' + kids[i].textContent.slice(0, 40)); for (let j = i + 1; j < kids.length; j++) if (hit(r, box(kids[j]))) bad.push(kids[i].textContent.slice(0, 30) + ' × ' + kids[j].textContent.slice(0, 30)); }
    }
    const through = []; const svg = map.querySelector('.kl-lines'); const S = svg ? box(svg) : M; const lines = [...map.querySelectorAll('path.kl-line')];
    const ends = {};
    for (const p of lines) {
      const id = p.dataset.line; const n = p.getTotalLength(); const at = (k) => { const q = p.getPointAtLength(n * k); return { x: q.x + S.left, y: q.y + S.top }; }; ends[id] = { from: at(0), to: at(1) };
      const mine = id.startsWith('a:') ? ['here'] : id === 'out' ? ['here', 'backup'] : [id, map.querySelector('[data-hw="backup"]') ? 'backup' : 'here', 'here', ...(id.startsWith('person:') ? nodes.map((x) => x.id).filter((x) => x.startsWith('team:')) : [])];
      for (let k = 0; k <= 40; k++) { const q = at(k / 40); const c = nodes.find((x) => !mine.includes(x.id) && q.x > x.r.left + 3 && q.x < x.r.right - 3 && q.y > x.r.top + 3 && q.y < x.r.bottom - 3); if (c) { through.push(id + ' through ' + c.id); break; } }
    }
    const here = nodes.find((x) => x.id === 'here').r; const cl = map.querySelector('.hw-cloud'); const C = cl ? box(cl) : null; const cur = box(map.querySelector('.hw-cur'));
    // In one column a line leaves from the card's port, which stands a few pixels under it.
    const near = (q, r) => q.x > r.left - 10 && q.x < r.right + 10 && q.y > r.top - 10 && q.y < r.bottom + 10;
    const e = ends['pc:cloud']; const main = document.getElementById('main');
    return { side: !C ? 'none' : C.left >= here.right ? 'right' : C.top >= here.bottom - 1 ? 'below' : 'in the way', h: Math.round(M.height), card: Math.round(Math.max(0, ...[...map.querySelectorAll('.hw-here .hm-pc-agent')].map((x) => box(x).height))), over, bad, through, wide: main.scrollWidth - main.clientWidth,
      joined: !e ? null : near(e.to, C) && near(e.from, map.querySelector('[data-hw="backup"]') ? box(map.querySelector('[data-hw="backup"]')) : cur.width ? { left: here.left, right: here.right, top: here.top, bottom: here.bottom } : here),
      cutCloud: [...map.querySelectorAll('.hw-cloud .hm-pc-name, .hw-cloud .hc-word, .is-cloud-right .hw-here .hw-l2 > .hm-pc-line')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent),
      foot: Math.round(box(map.querySelector('.hw-foot')).width), inner: Math.round(map.clientWidth - parseFloat(getComputedStyle(map).paddingLeft) - parseFloat(getComputedStyle(map).paddingRight)),
      tasks: [...map.querySelectorAll('.hm-pc-task')].map((t) => t.dataset.task), lines: lines.map((p) => p.dataset.line), text: map.innerText.replace(/\s+/g, ' ') };
  });

  if (DUMP) {
    const out = {};
    for (const name of ['his-cloud', 'pc2-cloud-backup', 'alone-1']) { await page.setViewport(1440, 1000, 1); await open(CASES[name]); await delay(1500);
      out[name] = await page.evaluate(() => { const P = document.querySelector('.hm-presence').getBoundingClientRect(); return { above: document.querySelector('.hm-presence').previousElementSibling ? 1 : 0, rest: [...document.querySelectorAll('#view-root *')].filter((e) => !e.closest('.hm-presence') && !e.querySelector('.hm-presence') && !e.closest('svg') && e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return [e.tagName, e.className, [Math.round(r.left), Math.round(r.top >= P.bottom - 2 ? r.top - P.bottom : r.top - P.top), Math.round(r.width), Math.round(r.height)].join(), e.children.length ? '' : e.textContent.replace(/\d+ (min|sec|hr) ago|just now/g, 'AGO')].join(' | '); }) }; }); }
    writeFileSync(DUMP, JSON.stringify(out, null, 1)); console.log('dumped'); throw Object.assign(new Error('dump only'), { quiet: true });
  }

  console.log('\nA every shape, 375 to 1920 px, dark and light');
  for (const [name, c] of Object.entries(CASES)) {
    const [agents, pcs, cloud, backup] = c; const alone = !pcs && !/colleague/.test(name);
    await page.setViewport(1440, 1200, 1); await open(c);
    for (const t of ['dark', 'light']) { await theme(t); const wrong = []; const hs = [];
      for (const w of [375, 700, 900, 1200, 1440, 1920]) {
        await page.setViewport(w, 1200, 1); await delay(220); const m = await look(); hs.push(w + ':' + m.h);
        const want = !cloud ? 'none' : alone && w >= (backup ? 1200 : 900) ? 'right' : 'below';
        const faults = { ...(m.side !== want ? { side: m.side + ', not ' + want } : {}), ...(m.over.length ? { over: m.over } : {}), ...(m.bad.length ? { bad: m.bad } : {}), ...(m.through.length ? { through: m.through } : {}), ...(m.wide > 1 ? { wide: m.wide } : {}), ...(m.joined === false ? { joined: false } : {}), ...(alone && m.cutCloud.length ? { cut: m.cutCloud } : {}),
          ...(cloud && alone && !m.lines.includes('pc:cloud') ? { noLine: m.lines } : {}), ...(m.foot < m.inner - 2 ? { foot: [m.foot, m.inner] } : {}), ...(new Set(m.tasks).size !== m.tasks.length ? { twice: m.tasks } : {}), ...(!agents && !/No agent harness/.test(m.text) ? { text: m.text } : {}), ...(!cloud && !pcs && w >= 1200 && !backup && m.card > 64 ? { tall: m.card } : {}) };
        if (Object.keys(faults).length) wrong.push([w, faults]);
        await shot(name + '-' + w + (t === 'light' ? '-light' : ''));
      }
      step(`${name}, ${t}: every box in its place, nothing over, through, cut or twice (${hs.join(' ')})`, !wrong.length, wrong);
    }
  }

  console.log('\nB a press');
  await page.setViewport(1440, 1200, 1); await open(CASES['his-cloud']);
  const pt = await page.evaluate(() => { const e = document.querySelector('.hw-here .hm-pc-agent[data-presence="claude-code"]'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const h = document.elementFromPoint(x, y); return { x, y, ok: !!h && e.contains(h), line: e.querySelector('.hw-l2 > .hm-pc-line').textContent }; });
  step('the card names the project of its task, not the one used last', /^exhibit-site · last save 14 min ago$/.test(pt.line), pt);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y }); await delay(150);
  const pointed = await page.evaluate(() => [...document.querySelectorAll('.hw-map path.is-pointed')].map((p) => p.dataset.line));
  step('pointing at it lights its own line', pt.ok && pointed.join() === 'a:claude-code', pointed);
  await page.click(pt.x, pt.y);
  step('a press opens that project', await until('the project', () => /^exhibit-site$/.test((document.querySelector('.prj-page h1') || {}).textContent || '')));

  console.log('\nC what moves');
  const watch = () => page.evaluate(() => { window.__trip = []; window.__stop = false; const f = () => { for (const s of document.querySelectorAll('.hw-map .kl-sign')) { const r = s.getBoundingClientRect(); window.__trip.push([s.dataset.sign, Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]); } if (!window.__stop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const ended = async () => { await until('the end', () => window.__trip.length && !document.querySelector('.hw-map .kl-sign, .hw-map .kl-glow'), null, 40000); await delay(3000); return page.evaluate(() => { window.__stop = true; return { trip: window.__trip, moving: document.getAnimations().filter((a) => a.playState === 'running').length }; }); };
  const order = (t) => t.trip.map((x) => x[0]).filter((x, i, a) => x !== a[i - 1]);
  for (const [name, w] of [['his-cloud', 1440], ['his-cloud', 700], ['his-cloud-backup', 1440]]) {
    await page.setViewport(w, 1200, 1); await open(CASES[name]); await until('at rest', () => !document.getAnimations().some((a) => a.playState === 'running'), null, 15000);
    const via = name === 'his-cloud' ? [] : ['out']; const axis = w === 700 ? 2 : 1;
    await watch(); await give([...CASES[name].slice(0, 4), (p) => Object.assign(p.workers.items[1], { state: 'started', started: ago(0), taken: ago(0), heard: ago(0), at: ago(0) })], 2);
    const out = await ended(); const o = out.trip.filter((x) => x[0] === 'pc:cloud');
    step(`${name}, ${w} px: taken: agent, The Curator, ${via.length ? 'backup, ' : ''}cloud; then rest`, order(out).join() === ['a:claude-code', ...via, 'pc:cloud'].join() && o.length > 3 && o.at(-1)[axis] > o[0][axis] && out.moving === 0, [order(out), o[0], o.at(-1), out.moving]);
    await watch(); await give([...CASES[name].slice(0, 4), (p) => Object.assign(p.workers.items[1], { state: 'finished', ended: { at: ago(0) }, heard: ago(0), at: ago(0) })], 3);
    const back = await ended(); const b = back.trip.filter((x) => x[0] === 'pc:cloud');
    step(`${name}, ${w} px: finished: the same way home; then rest`, order(back).join() === ['pc:cloud', ...via, 'a:claude-code'].join() && b.length > 3 && b.at(-1)[axis] < b[0][axis] && back.moving === 0, [order(back), b[0], b.at(-1), back.moving]);
  }
  await page.setViewport(1440, 1200, 1); await open(CASES['his-cloud']); await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await delay(300);
  await watch(); await give([...CASES['his-cloud'].slice(0, 4), (p) => Object.assign(p.workers.items[1], { state: 'started', started: ago(0), taken: ago(0), heard: ago(0), at: ago(0) })], 2);
  await until('the words change', () => /Claude Code\s*T-003\s*Basket\s*started/.test(document.querySelector('.hw-cloud').textContent.replace(/\s+/g, ' ')), null, 40000); await delay(1500);
  const red = await page.evaluate(() => ({ trip: window.__trip.length, moving: document.getAnimations().filter((a) => a.playState === 'running').length }));
  step('with reduced motion: the words change, nothing travels', red.trip === 0 && red.moving === 0, red);
  const errs = await page.evaluate(() => window.__err); step('no error on the page', !errs.length, errs);
  step('the server wrote no error', !/Error/.test(log), log.slice(-400));
} catch (err) { if (!err.quiet) { failed++; console.log('  ✗ stopped: ' + ((err && err.stack) || err)); } } finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM'); await delay(300); rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${failed ? '✗' : '✓'} e2e-who-wide: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
