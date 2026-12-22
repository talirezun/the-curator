#!/usr/bin/env node
/**
 * e2e-constellation-focus.mjs — THE ANSWER FOCUS in a real browser, on the
 * real Ask page (owner, 2026-12-08: "the results must be in the
 * constellation, must be visible, they must pop out … all the other second
 * brains at the lowest brightness"; a new answer replaces the old one, an
 * earlier answer can be shown again, "Show full map" puts everything at one
 * brightness, and the camera zooms in on the answer).
 *
 * The world: the scaled demo world PLUS a dense synthetic domain
 * (`dense-notes`, 3,500 pages, 3–7 links each; invented names only), arranged
 * by the app's own job, the model STUBBED (scripts/test-helpers/
 * chat-model-stub.mjs: no provider call). Q1 quotes five pages SCATTERED over
 * the dense domain (farthest-point picks of its arranged layout), Q2 four
 * others. `--ws <dir> --domain <slug> --q1 <json> --q2 <json>` runs the same
 * walk on a COPY of another workspace (the owner-like case; nothing of it is
 * written here). Every press that stands for a person's is a real pointer at
 * the control's coordinates, hit-tested with elementFromPoint. Both themes;
 * Research and Links · All with Titles on.
 *
 *   F1 an answer on the map is in focus (one uniform, faded in)
 *   F2 its quoted pages and its links stand out: the quoted dots' light above
 *      the stage ≥ 3× the rest's p90, the links' ≥ 2× (Research AND
 *      Links · All — the measured white-out)
 *   S1 (v4.22.0) the brain behind the answer stays faintly lit on the dark stage
 *   F3 no other page's title, even after a real drag with Titles on; another
 *      domain's name sits at the floor
 *   F4 the fit: every number inside the free area (the element under its
 *      centre is the number), none held at an edge, no two overlapping, no
 *      forbidden intersection (labels.js placementFaults)
 *   F5 a new answer replaces the focus (the old pages are no longer lit)
 *   F6 Whole brain (the breadcrumb) → one brightness: no focus, the rest
 *      brighter again; the numbers stay
 *   F7 an earlier answer chosen in the list → its focus and ONE camera move
 *   F8 "This answer is on the map ✓" → the focus back
 *   F9 Clear the map → no focus, no numbers
 *   F10 no buffer upload while the focus changes; 0 frames idle
 *
 *   node scripts/e2e-constellation-focus.mjs [--shots <dir>] [--keep] [--themes dark,light]
 * Self-skips at exit 0 with no browser.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeDemoDomains } from './demo-domain.mjs';
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';
import { writeSyntheticDomain } from './fixtures/constellation/brain.mjs';
import { decodePng } from './visual/png.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const SHOTS = arg('--shots', null) ? path.resolve(arg('--shots')) : null;
const KEEP = args.includes('--keep');
const THEMES = String(arg('--themes', 'dark,light')).split(',');
const WS = arg('--ws', null);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 260) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 900) : '')); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-constellation-focus: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

// ── the world ──────────────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-focus-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true }); mkdirSync(ws.userData, { recursive: true });
let DOMAIN = arg('--domain', 'dense-notes');
if (WS) execFileSync('cp', ['-R', path.resolve(WS), ws.domains]);
else {
  writeDemoDomains(ws.domains, { now: new Date('2026-12-01T09:00:00Z') });
  writeConstellationDomains(ws.domains, { scale: 0.3 });
  writeSyntheticDomain(ws.domains, 'dense-notes', 3500, { seed: 23, perPage: [3, 7] });
  DOMAIN = 'dense-notes';
}
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains, geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const answersFile = path.join(base, 'answers.json'); writeFileSync(answersFile, '[]');
const stubLog = path.join(base, 'stub.log'); writeFileSync(stubLog, '');
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home,
  CHAT_STUB_LOG: stubLog, CHAT_STUB_ANSWERS: answersFile, CHAT_STUB_CHUNK_MS: '200', CHAT_STUB_LATENCY_MS: '400',
  CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1', CURATOR_NO_BG_HEALTH: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; child.stdout.on('data', (d) => { serverLog += d; }); child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;

const RAF_AND_GL = `(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0;
  window.requestAnimationFrame = (fn) => r((t) => { window.__raf++; fn(t); });
  window.__gl = { sub: 0, data: 0 };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue;
    const s0 = C.prototype.bufferSubData; C.prototype.bufferSubData = function () { window.__gl.sub++; return s0.apply(this, arguments); };
    const d0 = C.prototype.bufferData; C.prototype.bufferData = function () { window.__gl.data++; return d0.apply(this, arguments); }; } })();`;

let browser = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  let st0 = [];
  for (let i = 0; i < 900; i++) { try { st0 = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st0 = []; } if (st0.length && st0.every((d) => d.state === 'ready')) break; await delay(500); }
  step('the app\'s own job arranged every domain', st0.length > 0 && st0.every((d) => d.state === 'ready'), st0.map((d) => d.domain + ':' + d.state).join(' '));
  // the questions: given (--q1/--q2), or SCATTERED pages of the dense domain (farthest-point picks)
  let Q1; let Q2;
  if (arg('--q1', null)) { Q1 = JSON.parse(readFileSync(arg('--q1'), 'utf8')); Q2 = JSON.parse(readFileSync(arg('--q2'), 'utf8')); }
  else {
    const lay = await (await fetch(origin + '/api/constellation/' + DOMAIN + '/layout')).json();
    const all = lay.nodes.filter((n) => !n.hub).sort((a, b) => a.degree - b.degree);
    const nodes = all.slice(0, Math.max(50, Math.floor(all.length / 2))); // the less-linked half: pages that are not the domain's busy middle
    const fps = (start, k, avoid) => {
      const out = [start]; const taken = new Set([start.path, ...avoid]);
      while (out.length < k) {
        let best = null; let bd = -1;
        for (const n of nodes) { if (taken.has(n.path)) continue; const d = Math.min(...out.map((o) => Math.hypot(o.x - n.x, o.y - n.y, o.z - n.z))); if (d > bd) { bd = d; best = n; } }
        out.push(best); taken.add(best.path);
      }
      return out.map((n) => n.path);
    };
    Q1 = fps(nodes[17 % nodes.length], 5, []);
    // Q2: a small linked neighbourhood elsewhere (a page, one page it links, two pages two links
    // away): the answer's links and its via pages are drawn, so their light is measured too
    const adj = lay.nodes.map(() => []); for (const [i, j] of lay.edges) { adj[i].push(j); adj[j].push(i); }
    const idx = new Map(lay.nodes.map((n, i) => [n.path, i])); const q1 = new Set(Q1);
    const ok = (i) => !lay.nodes[i].hub && !q1.has(lay.nodes[i].path);
    let s0 = idx.get(nodes[(nodes.length >> 1) + 3].path);
    for (let tries = 0; tries < 400; tries++, s0 = (s0 + 37) % lay.nodes.length) {
      if (!ok(s0)) continue;
      const one = adj[s0].filter(ok); if (!one.length) continue;
      const two = [...new Set(one.flatMap((j) => adj[j]))].filter((k) => k !== s0 && ok(k) && !adj[s0].includes(k));
      if (two.length < 2) continue;
      Q2 = [s0, one[0], two[0], two[1]].map((i) => lay.nodes[i].path);
      break;
    }
    if (!Q2) Q2 = fps(nodes[(nodes.length >> 1) + 3], 4, Q1);
  }
  const answer = (paths) => 'From your pages:\n\n' + paths.map((p, i) => (i + 1) + '. A page on it [source: ' + p + '] — a short note.').join('\n');
  writeFileSync(answersFile, JSON.stringify([{ match: 'FOCUS ONE', answer: answer(Q1) }, { match: 'FOCUS TWO', answer: answer(Q2) }]));
  const Q1_TEXT = 'FOCUS ONE: what do my scattered notes say?';
  const Q2_TEXT = 'FOCUS TWO: and the other thread?';

  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  for (const theme of THEMES) {
    console.log('\n' + theme + ' · ' + DOMAIN + ' · Q1 ' + Q1.length + ' pages, Q2 ' + Q2.length);
    const page = await CdpPage.create(conn);
    // S1 (owner, 2026-12-22, replaces "all the other second brains at the lowest brightness" of 2026-12-08): on the dark
    // stage the brain stays faintly lit behind an answer. What holds: the quoted pages are at least 3 times as bright as
    // the rest and as the median other page, and the rest is plainly dimmer than at one brightness. Light is unchanged.
    const FLOOR_SHARE = theme === 'light' ? 0.25 : 0.7;
    await page.setViewport(1440, 900, 1);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RAF_AND_GL });
    await page.navigate(origin + '/api/version');
    await page.evaluate((t, d) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', t); localStorage.setItem('curator-next-view', 'chat');
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-chat-domain', d); }, theme, DOMAIN);
    await page.navigate(origin);
    const until = async (label, fn, a, ms = 30000) => { const t = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, a); } catch { v = null; } if (v) return v; if (Date.now() - t > ms) throw new Error('timed out waiting for ' + label); await delay(100); } };
    const hitTest = (sel, which = 'last') => page.evaluate((s, w) => {
      const all = [...document.querySelectorAll(s)]; const el = w === 'last' ? all[all.length - 1] : all[w];
      if (!el) return { ok: false, why: 'missing' };
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; const top = document.elementFromPoint(x, y);
      return { ok: !!top && (top === el || el.contains(top)), x, y, why: top ? String(top.className || top.tagName).slice(0, 60) : 'null' };
    }, sel, which);
    const press = async (sel, which = 'last') => { const h = await hitTest(sel, which); if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ': ' + h.why); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y }); await page.click(h.x, h.y); };
    const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
    const ask = async (text) => {
      const before = await answers();
      await press('#chat-input'); await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.send('Input.insertText', { text }); await press('#chat-send-btn');
      const t = Date.now();
      for (;;) { const s = await page.evaluate(() => !!document.querySelector('#chat-send-btn[data-send-stop]')); if (!s && (await answers()) > before) break; if (Date.now() - t > 60000) throw new Error('no answer to ' + text); await delay(80); }
    };
    const S = (fn, a) => page.evaluate(fn, a);
    const dbg = () => S(() => { const s = document.querySelector('#chat-map .cst').__cstStage; const d = s.debug(); return { focus: d.focus, view: d.view, flight: d.flight, awake: d.awake, explored: d.nav.explored, lit: d.nav.lit.length, moves: Number(document.querySelector('#chat-map .cst').getAttribute('data-moves') || 0), dataFocus: document.querySelector('#chat-map .cst').hasAttribute('data-focus') }; });
    const still = async () => {
      let last = -1;
      for (let i = 0; i < 80; i++) {
        const d = await dbg();
        if (!d.flight && !d.awake && d.moves === last) break;
        last = d.moves; await delay(250);
      }
      await delay(300);
    };
    const screenOfRefs = (paths) => S((a) => { const s = document.querySelector('#chat-map .cst').__cstStage; return a.p.map((p) => s.debug().nav.screen({ domain: a.d, path: p })); }, { p: paths, d: DOMAIN });
    /** The canvas alone (every overlay hidden), measured against the stage's own colour. */
    async function light(quotedPaths) {
      const dots = (await screenOfRefs(quotedPaths)).filter(Boolean);
      const lines = await S(() => { const d = document.querySelector('#chat-map .cst').__cstStage.debug(); return (d.geometry && d.geometry.lines) || []; });
      // up to 400 pages of the answer's domain that are NOT lit, where they are on screen: their dots' own light
      const others = await S((dom) => {
        const s = document.querySelector('#chat-map .cst').__cstStage; const d = s.debug(); const lit = new Set(d.nav.lit);
        const all = s.pageList().filter((r) => r.domain === dom); const step = Math.max(1, Math.floor(all.length / 400)); const out = [];
        for (let i = 0; i < all.length; i += step) { const g = d.nav.gi(all[i]); if (g == null || lit.has(g)) continue; const p = d.nav.screen(all[i]); if (p) out.push(p); }
        return out;
      }, DOMAIN);
      const box = await S(() => {
        document.querySelectorAll('#chat-map .cst-names, #chat-map .cst-titles, #chat-map .cst-badges, #chat-map .cst-leaders, #chat-map .cst-rings, #chat-map .cst-legend, #chat-map .cst-inset, #chat-map .cst-navlabels, #chat-map .cst-marks, #chat-map .cst-nav, #chat-map .cst-pcard, #chat-map .chp-map-head, #chat-map .chp-map-panel').forEach((e) => { e.dataset.fv = e.style.visibility; e.style.visibility = 'hidden'; });
        const r = document.querySelector('#chat-map .cst-space').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, light: document.documentElement.getAttribute('data-theme') === 'light' };
      });
      await delay(250);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
      await S(() => document.querySelectorAll('[data-fv]').forEach((e) => { e.style.visibility = e.dataset.fv; delete e.dataset.fv; }));
      const img = decodePng(Buffer.from(data, 'base64'));
      const Y0 = (x, y) => { const i = (Math.min(img.height - 1, Math.max(0, Math.round(y))) * img.width + Math.min(img.width - 1, Math.max(0, Math.round(x)))) * img.channels; return 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]; };
      const Y = box.light ? (x, y) => 255 - Y0(x, y) : Y0; // light above the stage: on paper, ink
      const lp = []; for (const l of lines) for (let t = 0.2; t <= 0.81; t += 0.15) lp.push([l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t]);
      const near = (x, y) => dots.some(([a, b]) => Math.abs(a - x) < 24 && Math.abs(b - y) < 24) || lp.some(([a, b]) => Math.abs(a - x) < 8 && Math.abs(b - y) < 8);
      const rest = []; for (let y = 4; y < img.height - 4; y += 3) for (let x = 4; x < img.width - 4; x += 3) if (!near(x, y)) rest.push(Y(x, y));
      rest.sort((a, b) => a - b);
      const q = (p) => rest[Math.floor(rest.length * p)];
      const peak = ([x, y], r) => { let m = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) m = Math.max(m, Y(x + dx, y + dy)); return m; };
      const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
      const stage = q(0.5);
      const above = (v) => Math.max(0, v - stage);
      const otherPts = others.filter(([x, y]) => x > 4 && y > 4 && x < img.width - 4 && y < img.height - 4 && !near(x, y));
      // the MEDIAN dot (a dot that shares its pixel with a busy page or a crossing link is not the typical one)
      const ov = otherPts.map((p) => above(peak(p, 1))).sort((a, b) => a - b); const other = ov.length ? ov[ov.length >> 1] : 0;
      const dot = mean(dots.map((p) => above(peak(p, 3)))); const link = mean(lp.map((p) => above(peak(p, 2)))); const p90 = Math.max(1, above(q(0.9)));
      return { other: Math.round(other * 10) / 10, otherShare: Math.round((other / Math.max(1, dot)) * 1000) / 1000, others: otherPts.length, stage: Math.round(stage), restP90: Math.round(above(q(0.9))), restMean: Math.round(mean(rest.map(above)) * 10) / 10, dot: Math.round(dot), link: Math.round(link),
        dotX: Math.round((dot / p90) * 100) / 100, linkX: lp.length ? Math.round((link / p90) * 100) / 100 : null, dots: dots.length, links: lines.length, img };
    }
    const strip = (r) => { const { img, ...o } = r; return o; };
    const shot = async (name) => { if (!SHOTS) return; await delay(200); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, 'focus-' + theme + '-' + name + '.png'), Buffer.from(data, 'base64')); };
    /** F4: the numbers a person can see and press, inside the free area, fitted. */
    const fitFacts = () => S(() => {
      const root = document.querySelector('#chat-map .cst'); const sp = root.querySelector('.cst-space').getBoundingClientRect();
      const out = { total: 0, visible: 0, edge: 0, bad: [], minGap: Infinity };
      const cs = [];
      for (const b of root.querySelectorAll('button.cst-badge')) {
        out.total++; const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
        if (b.hidden || r.width < 6) { out.bad.push(b.dataset.n + ':hidden'); continue; }
        if (b.hasAttribute('data-edge')) out.edge++;
        if (cx < sp.left || cx > sp.right || cy < sp.top || cy > sp.bottom) { out.bad.push(b.dataset.n + ':outside'); continue; }
        const hit = document.elementFromPoint(cx, cy);
        if (hit !== b && !b.contains(hit)) { out.bad.push(b.dataset.n + ':under ' + String(hit && (hit.className || hit.tagName)).slice(0, 40)); continue; }
        out.visible++; cs.push([cx, cy, r.width]);
      }
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) out.minGap = Math.min(out.minGap, Math.hypot(cs[i][0] - cs[j][0], cs[i][1] - cs[j][1]));
      out.badge = cs.length ? cs[0][2] : 0;
      return out;
    });
    /** round V (item 1): the quoted numbers that carry a drawn title (a title element that is next to its number: the
     *  number's own words, at worst shortened with an ellipsis). The 12-title budget is the app's own rule: beyond it a title is
     *  not promised. */
    const titleFacts = () => S(() => {
      const root = document.querySelector('#chat-map .cst'); const g = root.__cstStage.debug().geometry;
      const items = (g ? g.items : []).filter((i) => i.badge);
      const titled = items.filter((i) => i.text);
      const drawn = [...root.querySelectorAll('.cst-title:not(.is-via)')].length;
      const noTitle = titled.filter((i) => i.hidden).map((i) => i.n + ':' + i.text.slice(0, 18));
      return { numbers: items.length, wanted: titled.length, hiddenTitles: noTitle, drawn, short: titled.filter((i) => i.short && !i.hidden).length, far: titled.filter((i) => i.reach && !i.hidden).length, vias: (g ? g.items : []).filter((i) => !i.badge).length };
    });
    const faults = () => S(async () => { const L = await import('/next/shared/constellation/labels.js'); const g = document.querySelector('#chat-map .cst').__cstStage.debug().geometry; return g ? L.placementFaults({ items: g.items, landmarks: g.landmarks }, g.lines, []) : ['no geometry']; });
    const otherTitles = () => S(() => [...document.querySelectorAll('#chat-map .cst-navlabel')].filter((e) => !e.hidden).length);
    const setLinksAll = (on) => S((v) => { document.querySelector('#chat-map .cst').__cstStage.setLayers({ on: v ? { titles: true, links: 'all', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } : {} }); }, on);

    await until('the Ask page', () => !!document.getElementById('chat-input'), null, 40000);
    await delay(600);
    // a chat of its own (the server keeps the previous theme's chat as the latest one)
    if (await S(() => !!document.querySelector('.chat-msg-assistant'))) {
      if (await S(() => document.getElementById('chat-map-btn').getAttribute('aria-pressed') === 'true')) { await press('#chat-map-btn'); await delay(600); }
      await press('#chat-new-btn', 0); await until('a new conversation', () => !document.querySelector('.chat-msg-assistant'), null, 10000); }
    if (await S(() => document.getElementById('chat-map-btn').getAttribute('aria-pressed') !== 'true')) await press('#chat-map-btn');
    await until('the stage', () => { const r = document.querySelector('#chat-map .cst'); return !!(r && r.__cstStage && r.__cstStage.debug().view); }, null, 60000);
    await delay(1200);
    const d0 = await dbg();
    step('F1 · the whole brain before any answer: no focus', !d0.focus.on && !d0.dataFocus && d0.focus.level === 0, d0.focus);

    // ── Q1 ──
    await ask(Q1_TEXT);
    await still();
    const d1 = await dbg();
    step('★ F1 · the answer on the map is in focus (one uniform at 1, the root says so)', d1.focus.on && d1.dataFocus && d1.focus.level === 1 && d1.focus.fade === 1, d1.focus);
    const L1 = await light(Q1);
    step('★ F2 · Research: the quoted pages stand out ≥ 3× the rest (light above the stage)', L1.dots === Q1.length && L1.dotX >= 3, strip(L1));
    step('★ S1 · the quoted pages are ≥ 3× the median other page' + (theme === 'dark' ? ', and the brain behind them is still there (its pages 5 or more above the stage)' : ''), L1.dot >= 3 * L1.other && (theme === 'light' || L1.other >= 5), strip(L1));
    if (L1.links > 0) step('★ F2 · Research: the answer\'s links stand out ≥ 2× the rest', L1.linkX >= 2, strip(L1));
    const f1 = await fitFacts(); const pf1 = await faults();
    step('★ F4 · the fit: every number visible inside the free area, none at an edge, no two overlapping', f1.total === Q1.length && f1.visible === f1.total && f1.edge === 0 && f1.minGap >= f1.badge, f1);
    step('F4 · no forbidden intersection in the answer\'s placement', Array.isArray(pf1) && pf1.length === 0, pf1);
    const tf1 = await titleFacts();
    step('★ round V (1) · every quoted number that is to carry a title carries it (' + tf1.drawn + ' drawn for ' + tf1.numbers + ' numbers; ' + tf1.short + ' shortened, ' + tf1.far + ' on a long leader)', tf1.wanted > 0 && tf1.hiddenTitles.length === 0 && tf1.drawn === tf1.wanted, tf1);
    await shot('q1-research');
    // Links · All with Titles on (the measured white-out): one uniform, the focus holds
    const gl0 = await S(() => ({ ...window.__gl }));
    await setLinksAll(true); await still();
    const LA = await light(Q1);
    step('★ F2 · Links · All: the quoted pages still stand out ≥ 3× the rest', LA.dotX >= 3, strip(LA));
    if (LA.links > 0) step('★ F2 · Links · All: the answer\'s links still stand out ≥ 2× the rest', LA.linkX >= 2, strip(LA));
    await shot('q1-links-all');
    // a REAL drag on an empty spot of the map (explored): still no other page's title
    const sp = await S(() => { const r = document.querySelector('#chat-map .cst-space').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const sx = sp.x + sp.w * 0.5; const sy = sp.y + sp.h * 0.88;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1 });
    for (let k = 1; k <= 8; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx + k * 6, y: sy - k * 2, button: 'left', buttons: 1 }); await delay(30); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx + 48, y: sy - 16, button: 'left', clickCount: 1 });
    await still();
    const dx = await dbg(); const tx = await otherTitles();
    step('★ F3 · after a real drag, Titles on: no other page\'s title while the answer is in focus', dx.explored && tx === 0 && dx.focus.on, { explored: dx.explored, titles: tx });
    const names = await S((dom) => [...document.querySelectorAll('#chat-map .cst-name')].map((e) => ({ k: e.textContent, floor: e.classList.contains('is-floor'), op: Number(getComputedStyle(e).opacity) })), DOMAIN);
    const others = names.filter((n) => n.floor);
    step('F3 · another domain\'s name sits at the floor (the one lowest brightness)', names.length === 0 || (others.length > 0 && others.every((n) => Math.abs(n.op - 0.15) < 0.01)), names);
    await setLinksAll(false); await still();

    // ── Q2 replaces ──
    await ask(Q2_TEXT);
    await still();
    const d2 = await dbg();
    const lit2 = await S((a) => { const s = document.querySelector('#chat-map .cst').__cstStage; const d = s.debug(); const lit = new Set(d.nav.lit); const gi = (p) => d.nav.gi({ domain: a.d, path: p }); const quoted = (p) => gi(p) != null && (Math.floor(d.nav.flags(gi(p)) % 2) === 1); return { q1: a.q1.filter(quoted).length, q2: a.q2.filter((p) => lit.has(gi(p)) && quoted(p)).length }; }, { d: DOMAIN, q1: Q1.filter((p) => !Q2.includes(p)), q2: Q2 });
    step('★ F5 · a new answer replaces the focus: its pages lit and numbered, the old answer\'s numbered no more (lit only where the new one reads or passes through them)', d2.focus.on && lit2.q2 === Q2.length && lit2.q1 === 0, lit2);
    const L2 = await light(Q2);
    step('F5 · the new answer stands out ≥ 3× the rest', L2.dotX >= 3, strip(L2));
    step('★ F2 · the answer\'s links (and via pages) stand out ≥ 2× the rest', L2.links > 0 && L2.linkX >= 2, strip(L2));
    await setLinksAll(true); await still();
    const L2A = await light(Q2);
    step('★ F2 · Links · All: the linked answer still stands out (dots ≥ 3×, links ≥ 2×)', L2A.dotX >= 3 && L2A.links > 0 && L2A.linkX >= 2, strip(L2A));
    await shot('q2-links-all');
    await setLinksAll(false); await still();
    const f2 = await fitFacts();
    step('F4 · the new answer fitted: every number visible, none at an edge, none overlapping', f2.total === Q2.length && f2.visible === f2.total && f2.edge === 0 && f2.minGap >= f2.badge, f2);
    await shot('q2');
    const idle0 = await S(() => window.__raf); await delay(3000); const idle1 = await S(() => window.__raf);
    step('F10 · 0 frames in 3 s idle under the focus', idle1 - idle0 === 0, idle1 - idle0);

    // ── Whole brain: one brightness ──
    const glW0 = await S(() => ({ ...window.__gl }));
    await press('#chat-map [data-cst-crumb="brain"]', 0);
    await still();
    const dW = await dbg(); const LW = await light(Q2);
    const glW1 = await S(() => ({ ...window.__gl }));
    step('★ F6 · Whole brain: the focus let go (one brightness), the numbers stay', !dW.focus.on && !dW.dataFocus && dW.focus.level === 0 && dW.focus.fade === 0 && dW.view === 'answer' && (await fitFacts()).total === Q2.length, dW.focus);
    step('★ F2/F6 · every other page\'s dot is faint under the focus: its median light ≤ ' + Math.round(FLOOR_SHARE * 100) + '% of the same pages\' at one brightness', L2.others > 50 && LW.others > 50 && L2.other <= FLOOR_SHARE * LW.other, { focused: L2.other, whole: LW.other, share: Math.round((L2.other / Math.max(1, LW.other)) * 1000) / 1000 });
    step('F6 · the other pages are brighter again at one brightness', LW.other >= L2.other / FLOOR_SHARE, { focused: strip(L2), whole: strip(LW) });
    step('F10 · no buffer upload while the focus changes (one uniform)', glW1.sub - glW0.sub === 0 && glW1.data - glW0.data === 0, { before: glW0, after: glW1, linksAllToggle: gl0 });
    await shot('whole-brain');

    // ── an earlier answer chosen again ──
    const m0 = (await dbg()).moves;
    await press('#chat-map-history', 0);
    await until('the answers list', () => document.querySelectorAll('.lb-opt').length > 0, null, 5000);
    const picked = await S(() => { const o = [...document.querySelectorAll('.lb-opt')].find((x) => /FOCUS ONE/.test(x.textContent)); if (!o) return false; o.setAttribute('data-e2e-pick', '1'); o.scrollIntoView({ block: 'center' }); return true; });
    if (!picked) throw new Error('Q1 is not in the answers list');
    await press('[data-e2e-pick="1"]', 0);
    await still();
    const d3 = await dbg(); const L3 = await light(Q1); const f3 = await fitFacts();
    step('★ F7 · the earlier answer chosen: its focus back and the rest faded (an answer SHOWN AGAIN — the measured regression), its pages stand out ≥ 3×', d3.focus.on && d3.dataFocus && d3.focus.fade === 1 && L3.dotX >= 3, { focus: d3.focus, light: strip(L3) });
    step('★ F7 · ONE camera move to its fitted view, every number visible', d3.moves - m0 === 1 && f3.visible === Q1.length && f3.edge === 0, { moves: d3.moves - m0, fit: f3 });
    await shot('q1-again');

    // ── Whole brain, then "This answer is on the map ✓" brings the focus back ──
    await press('#chat-map [data-cst-crumb="brain"]', 0);
    await still();
    const d4 = await dbg();
    await press('.chat-msg-assistant [data-ans-map][aria-pressed="true"]', 'last');
    await still();
    const d5 = await dbg();
    step('★ F8 · "This answer is on the map ✓" after Whole brain: the focus back', !d4.focus.on && d5.focus.on && d5.focus.level === 1, { before: d4.focus, after: d5.focus });

    // ── Clear the map ──
    await press('#chat-map-clear', 0);
    await still();
    const d6 = await dbg(); const n6 = (await fitFacts()).total;
    step('★ F9 · Clear the map: no focus, no numbers, one brightness', !d6.focus.on && !d6.dataFocus && d6.focus.level === 0 && d6.view === 'brain' && n6 === 0, { focus: d6.focus, view: d6.view, numbers: n6 });
    await page.close();
  }
  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'));
} catch (e) {
  failed++;
  console.log('  \x1b[31m✗\x1b[0m the walk stopped: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e));
  console.log(serverLog.slice(-1500));
} finally {
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  await delay(400);
  if (!KEEP) rmSync(base, { recursive: true, force: true }); else console.log('kept: ' + base);
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
