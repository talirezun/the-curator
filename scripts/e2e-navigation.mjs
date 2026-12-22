#!/usr/bin/env node
/**
 * e2e-navigation.mjs — moving between the five places on the rail, MEASURED
 * in a real browser (LIVE_LOCAL, v4.5.1 "smooth navigation", CONTRACT-nav-v451).
 *
 * Built from the 2026-11-29 navigation audit's harness (measure.mjs, scale.mjs,
 * timeline.mjs, frames.py), ported to Node with no dependency: the screencast
 * frames are PNG and decoded by scripts/visual/png.js, so the pixel measure
 * needs no Python.
 *
 * THE WORLD. scripts/demo-domain.mjs into a temporary folder (its own user
 * data, domains folder and a FAKE HOME, CURATOR_NO_OPEN), plus four synthetic
 * scale domains (1,500 / 600 / 300 / 300 pages, 15 chats each), Pro on, the
 * domain page on its Pages tab, the 1,500-page domain open. The model is
 * STUBBED (scripts/test-helpers/health-model-stub.mjs) and no key is real: no
 * provider call and no spend is possible.
 *
 * EVERY PRESS IS A REAL POINTER: the rail button is hit-tested
 * (document.elementFromPoint at its centre must be the button) and pressed
 * with CDP mouse events at that point — never el.click().
 *
 * THE RUNS (profiles):
 *   1440     1440x900, 1x CPU: every ordered pair of Chat · Domains · Projects
 *            · Sync · Settings COLD (a fresh page load at A, then the press to
 *            B) and WARM (two laps of an Eulerian circuit over all 20 pairs;
 *            lap 2 is the steady state); plus the two input checks.
 *   375      375x812 (phone), the same warm laps and the cold pairs.
 *   x4       1440, CPU throttled 4x, warm laps.
 *   reduced  1440, prefers-reduced-motion: reduce, warm laps.
 *
 * THE GOALS AND THEIR THRESHOLDS (stated here, printed with every verdict):
 *   G1 no blank frame. Metric: the main column's luminance standard deviation
 *      in every screencast frame from the press to the last change. A frame is
 *      BLANK when it falls below 40% of the smaller of the old view's and the
 *      new view's own value (a 50/50 cross-fade of two unrelated pages keeps
 *      about 56%; a column faded to its background reads under 10%).
 *      Profiles 1440, 375, x4; 0 blank frames allowed.
 *   G2 the rail highlight changes first: the highlight is set in the click's
 *      own handler, so the frame it appears in is the click's NEXT PAINT,
 *      which Event Timing reports (startTime + duration = presentation, the
 *      INP measure; under 16 ms it reports nothing). That frame must be
 *      presented within RAIL_MS of the click, 1440 and x4, warm laps (a
 *      cold page's first click is printed, not gated: it also pays for code
 *      that has never run, and v4.5.0 reads the same there). (A message posted
 *      from a rAF was tried first and rejected: Chrome ran it AFTER the
 *      app's mount task, so it measured the mount.) The screencast's own reading of the button's
 *      pixels is reported beside it, not gated: screencast frames are
 *      delivered late while the renderer's main thread is busy, so that
 *      column carries the capture's latency as well (the v4.5.0 build, whose
 *      rail is synchronous on an idle thread, reads 23-43 ms there).
 *   EVERY PIXEL TIME is corrected by the screen latency measured per
 *   profile (a marker painted from a timed task; the first frame showing
 *   it), and timed from the pointerdown unless said otherwise.
 *   G3 new content visible (the main column has moved 30% of the way from
 *      the old picture to the new, and is not blank): the MEDIAN over every
 *      pair by VISIBLE_MS and 90% of pairs by VISIBLE_P90_MS; and on screen in its final
 *      form by SETTLE_MS (no frame after that differs from the last frame),
 *      1440, warm lap 2 (data already fetched once on this run).
 *   G4 no placeholder for data the app already has: on a warm arrival at
 *      Domains, Sync, Chat, Projects or Settings (v4.6.0: its object page), the FIRST frame of the new view shows
 *      no loading state and covers at least 75% of the content points the
 *      view showed when it was left (a 5x8 grid of elementFromPoint over the
 *      main column, counting points on content).
 *   G5 no layout jump: the main heading moves ≤ 1 px in the content
 *      (scroll added back) across the new view's frames — any heading, so a
 *      heading replaced at another place counts; on Chat the SAME heading
 *      (its boot header is replaced by the conversation's title by design); a warm return to Domains, Projects, Sync or Settings is at the
 *      scroll position it was left at (± 4 px) in its first frame and its
 *      last; Chat's first frame with a thread is at the bottom.
 *   G6 reduced motion: no View Transition is started, no animation runs on
 *      the shell's columns, and the new view is in the DOM by REDUCED_MS.
 *   G7 focus is never on <body> in any frame sampled after the press was
 *      handled (every profile).
 *   G8 zero console errors (every profile).
 *   SB  (v4.6.0) Settings arrives as its object page (the tab strip) with the
 *      shell's no-sidebar flag set and the sidebar column gone; (v4.8.0) so
 *      does Sync (its object page, `.syn-head`); every other
 *      place arrives with the flag cleared and its sidebar shown (at 375 the
 *      sidebar is a closed drawer, so only the flag is read there).
 *   SY  the Sync "— checking…" mark (1440 and reduced): a return paints the
 *      kept count with the mark from its first frame; a refresh under the
 *      150 ms hold never shows it; a slow one keeps ONE mark node, held
 *      invisible for 150 ms (under reduced motion too), then shown with no
 *      blink until the refresh removes it.
 *   IN  input during the cross-fade: a press 40 ms after the rail press
 *      reaches the NEW view (the Chat composer takes focus and text), and a
 *      second rail press 25 ms after the first lands on the second place
 *      (last requested view wins).
 *
 *   node scripts/e2e-navigation.mjs [--repo <checkout>] [--out <dir>]
 *        [--profiles 1440,375,x4,reduced] [--quick] [--keep]
 *
 * --repo runs the SAME measurement against another checkout (for the before
 * numbers: a checkout of main). --quick skips the cold pairs at 375. Exit 1
 * when any goal fails.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import crypto from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { decodePng } from './visual/png.js';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const REPO = path.resolve(opt('--repo', HERE));
const OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'curator-e2e-navigation-' + Date.now())));
const PROFILES = opt('--profiles', '1440,375,x4,reduced').split(',').map((s) => s.trim()).filter(Boolean);
const QUICK = argv.includes('--quick');
const KEEP = argv.includes('--keep');
const NO_COLD = argv.includes('--no-cold');
const SY_ONLY = argv.includes('--sync-mark-only');   // debugging only: the SY checks alone (no profile runs, no verdicts over them)   // debugging only: the verdicts then cover the warm laps alone
mkdirSync(OUT, { recursive: true });

// ── thresholds ─────────────────────────────────────────────────────────────
const BLANK_RATIO = 0.40;
const RAIL_MS = 34;          // two 60 Hz frames: from the click to the PRESENTATION of the first frame after its handlers (Event Timing)
const VISIBLE_MS = 50;       // the contract's "about 50 ms" (latency-corrected): the MEDIAN over every pair
const VISIBLE_P90_MS = 90;   // and 90% of pairs by this: screencast frames come every 16.7 ms, so a pair reads 36 or 52 ms, and the heaviest mount (Projects) is 1-3 frames more, run to run (measured worst 75, 94, 104 ms in three runs). v4.5.0: median 55, p90 139, worst 172
const SETTLE_MS = 200;
// Two 60 Hz frames (v4.5.1 fix round, audit G6): the DOM is sampled in rAF
// callbacks, so a reading is quantised to frames — 13-17 ms when the swap
// lands in the press's frame, ~30 ms when it lands one later. 25 sat between
// the two and read as flaky; 34 holds "in the DOM within two frames".
const REDUCED_MS = 34;
const COVER_RATIO = 0.75;
const HEADING_PX = 1;
const SCROLL_PX = 4;

let passed = 0;
let failed = 0;
const failures = [];
function check(goal, name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + goal + ' ' + name + (detail ? ' — ' + String(detail).slice(0, 240) : '')); }
  else { failed++; failures.push(goal + ' ' + name); console.log('  \x1b[31m✗\x1b[0m ' + goal + ' ' + name + (detail ? ' — ' + String(detail).slice(0, 900) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-navigation: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-nav-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
scaleWorkspace(ws.domains);
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

/** The audit's scale.mjs: large synthetic domains beside the demo ones. */
function scaleWorkspace(dir) {
  const sizes = [['scale-lab', 1500], ['cedar-notes', 600], ['reading-room', 300], ['workshop', 300]];
  const convDir = path.join(dir, 'early-computing', 'conversations');
  const conv = JSON.parse(readFileSync(path.join(convDir, readdirSync(convDir).filter((f) => f.endsWith('.json'))[0]), 'utf8'));
  const words = 'signal model archive lattice harbor vector ledger meadow quartz relay canopy beacon fjord cipher orbit prism tundra ember'.split(' ');
  const w = (i) => words[i % words.length] + '-' + words[(i * 7) % words.length] + '-' + i;
  for (const [slug, n] of sizes) {
    const root = path.join(dir, slug);
    for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(root, 'wiki', f), { recursive: true });
    mkdirSync(path.join(root, 'conversations'), { recursive: true });
    writeFileSync(path.join(root, 'CLAUDE.md'), `# Domain: ${slug}\n\nSynthetic scale domain.\n`);
    const rows = [];
    for (let i = 0; i < n; i++) {
      const type = i % 10 === 0 ? 'summary' : i % 3 === 0 ? 'concept' : 'entity';
      const folder = type === 'summary' ? 'summaries' : type === 'concept' ? 'concepts' : 'entities';
      const s = w(i);
      const links = [1, 2, 3, 5, 8, 13].map((k) => `- [[${w((i + k * 31) % n)}]] — related`).join('\n');
      const body = `---\ntype: ${type}\ntags: [synthetic, type/${type}]\ncreated: 2026-10-${String(1 + (i % 28)).padStart(2, '0')}\n---\n# ${s}\n\n## Summary\nA synthetic page about ${s}. ${'Lorem ipsum dolor sit amet, figures 12.5% in Q3 2026. '.repeat(10 + (i % 40))}\n\n## Key Facts\n- Fact one about ${s}.\n- Fact two.\n\n## Related\n${links}\n`;
      writeFileSync(path.join(root, 'wiki', folder, s + '.md'), body);
      rows.push(`| [[${s}]] | ${type} | A synthetic page about ${s}, with a one-line summary for the index. |`);
    }
    writeFileSync(path.join(root, 'wiki', 'index.md'), `# ${slug} — Index\n\n| Page | Type | Summary |\n|---|---|---|\n${rows.join('\n')}\n`);
    writeFileSync(path.join(root, 'wiki', 'log.md'), '# Log\n\n' + Array.from({ length: 200 }, (_, i) => `## [2026-10-${String(1 + (i % 28)).padStart(2, '0')}] ingest | source ${i}\n`).join(''));
    for (let c = 0; c < 15; c++) {
      const id = crypto.randomUUID();
      writeFileSync(path.join(root, 'conversations', id + '.json'), JSON.stringify({ ...conv, id, domain: slug, title: `Question ${c} about ${slug}`,
        createdAt: new Date(Date.now() - c * 86400000 * 3).toISOString(), messages: [...conv.messages, ...conv.messages, ...conv.messages] }, null, 2));
    }
  }
}

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, HEALTH_STUB_LOG: stubLog });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/health-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

// ── in-page instrumentation (installed after every page load) ──────────────
function install() {
  if (window.__nav) return true;
  const N = { frames: [], muts: [], longs: [], vt: [], t0: null, t0Epoch: null, ids: new WeakMap(), next: 1, on: false };
  window.__nav = N;
  const idOf = (el) => { if (!el) return 0; let v = N.ids.get(el); if (!v) { v = N.next++; N.ids.set(el, v); } return v; };
  N.idOf = idOf;
  document.addEventListener('pointerdown', (e) => {
    if (N.on && N.t0 == null) { N.t0 = e.timeStamp; N.t0Epoch = performance.timeOrigin + e.timeStamp; N.pdAt = performance.now(); }
  }, true);
  // The rail acts on CLICK (the release), so G2 is timed from the click.
  document.addEventListener('click', (e) => {
    if (N.on && N.tClickEpoch == null) { N.tClickEpoch = performance.timeOrigin + e.timeStamp; N.tClick = e.timeStamp; }
  }, true);
  // Count View Transitions started (G6) without changing what they do.
  if (typeof document.startViewTransition === 'function' && !document.__navWrapped) {
    const orig = document.startViewTransition.bind(document);
    document.startViewTransition = (...a) => { N.vt.push(performance.now()); return orig(...a); };
    document.__navWrapped = true;
  }
  const LOADRX = /Loading…|Loading\.\.\.|Reading the|Checking…|Reading…/;
  const CONTENT_TAGS = new Set(['INPUT', 'TEXTAREA', 'BUTTON', 'IMG', 'svg', 'SELECT']);
  // CONTENT COVERAGE of the main column: of a 5x8 grid of points over its
  // visible box, how many lie inside a LEAF element of #view-root that
  // carries text (or is a control / image). Geometry, not hit testing, so an
  // overlay or a fade does not change the answer: it asks "has the new view
  // painted its content", not "is it on top".
  N.coverage = () => {
    const m = document.getElementById('main');
    const vr = document.getElementById('view-root');
    if (!m || !vr) return 0;
    const r = m.getBoundingClientRect();
    const h = Math.min(r.height, innerHeight - r.top);
    const pts = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) pts.push([r.left + (i + 0.5) * r.width / 5, r.top + (j + 0.5) * h / 8]);
    const hit = new Set();
    for (const el of vr.querySelectorAll('*')) {
      const tag = el.tagName;
      const ctl = CONTENT_TAGS.has(tag);
      if (!ctl && el.firstElementChild) continue;
      if (!ctl && !(el.textContent || '').trim()) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1 || b.bottom < r.top || b.top > r.top + h) continue;
      pts.forEach(([x, y], k) => { if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) hit.add(k); });
      if (hit.size === pts.length) break;
    }
    return hit.size;
  };
  const frame = (ts) => {
    if (N.on) {
      const vr = document.getElementById('view-root'); const sb = document.getElementById('sidebar'); const m = document.getElementById('main');
      const tc = vr ? vr.textContent : '';
      const h = vr && vr.querySelector('h1, h2');
      const ae = document.activeElement;
      const railA = document.querySelector('#rail .rail-btn.active');
      let anims = 0;
      try {
        anims = document.getAnimations().filter((a) => {
          const e = a.effect; if (!e) return false;
          if (e.pseudoElement && String(e.pseudoElement).startsWith('::view-transition')) return true;
          return e.target && (e.target.id === 'view-root' || e.target.id === 'sidebar' || (e.target.classList && e.target.classList.contains('cur-leaving')));
        }).length;
      } catch { /* older engines */ }
      N.frames.push({
        t: ts, cb: performance.now(), vr: idOf(vr && vr.firstElementChild), sb: idOf(sb && sb.firstElementChild),
        len: tc.length, loading: !!(vr && vr.querySelector('[aria-busy="true"]')) || LOADRX.test(tc.slice(0, 4000)),
        // The heading's place IN THE CONTENT (scroll added back): a scroll is
        // not a layout jump — Chat lands at the bottom of a thread on purpose,
        // and G5's own scroll checks cover where each place lands.
        h: h && m ? Math.round(h.getBoundingClientRect().top - m.getBoundingClientRect().top + m.scrollTop) : null, ht: h ? h.textContent.trim().slice(0, 40) : '',
        st: m ? Math.round(m.scrollTop) : 0, sh: m ? m.scrollHeight : 0, ch: m ? m.clientHeight : 0,
        msgs: vr ? vr.querySelectorAll('.chat-msg').length : 0,
        body: ae === document.body || !ae, ae: ae ? (ae.id || ae.tagName) : '', rail: railA ? railA.getAttribute('data-view') : '',
        cov: (N.beforeVr != null && idOf(vr && vr.firstElementChild) !== N.beforeVr && !N.covDone) ? (N.covDone = true, N.coverage()) : -1, anims,
        layers: document.querySelectorAll('.cur-leaving').length,
      });
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const mo = new MutationObserver((recs) => {
    if (!N.on) return;
    const t = performance.now();
    for (const r of recs) {
      if (r.type === 'attributes') continue;
      const inSb = !!(r.target.closest && r.target.closest('#sidebar')) || r.target.id === 'sidebar';
      const inRail = !!(r.target.closest && r.target.closest('#rail')) || r.target.id === 'rail';
      if (inRail) continue;
      N.muts.push({ t, root: r.target.id === 'view-root' ? 'view-root' : '', inSb });
    }
  });
  for (const id of ['view-root', 'sidebar']) { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true, characterData: true }); }
  try { new PerformanceObserver((l) => { if (!N.on) return; for (const e of l.getEntries()) N.longs.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask' }); } catch { /* none */ }
  // EVENT TIMING (the INP measure): for the click, `startTime + duration` is
  // when the first frame painted AFTER its handlers was PRESENTED. Entries
  // shorter than 16 ms are not reported at all (the API's floor), which is
  // recorded as "under 16".
  N.events = [];
  try { new PerformanceObserver((l) => { if (!N.on) return; for (const e of l.getEntries()) N.events.push({ name: e.name, t: e.startTime, d: e.duration, pe: e.processingEnd }); }).observe({ type: 'event', durationThreshold: 16 }); } catch { /* none */ }
  return true;
}
function arm() { const N = window.__nav; const vr0 = document.getElementById('view-root'); N.beforeVr = N.idOf(vr0 && vr0.firstElementChild); N.covDone = false; N.frames = []; N.muts = []; N.longs = []; N.events = []; N.vt = []; N.t0 = null; N.t0Epoch = null; N.tClickEpoch = null; N.tClick = null; N.pdAt = null; N.sampleCoverage = true; N.on = true; return true; }
function collect() { const N = window.__nav; N.on = false; return { t0: N.t0, t0Epoch: N.t0Epoch, tClickEpoch: N.tClickEpoch, tClick: N.tClick, pdAt: N.pdAt, frames: N.frames, muts: N.muts, longs: N.longs, events: N.events, vt: N.vt }; }

// ── pixels ─────────────────────────────────────────────────────────────────
/** Luminance plane of a decoded PNG (one byte per pixel). */
function lumaOf(img) {
  const { width, height, channels: ch, data } = img;
  const L = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < L.length; i++, p += ch) L[i] = ch >= 3 ? ((data[p] * 54 + data[p + 1] * 183 + data[p + 2] * 19) >> 8) : data[p];
  return { width, height, L };
}
function region(img, rect, scale) {
  const x0 = Math.max(0, Math.floor(rect.x * scale)); const y0 = Math.max(0, Math.floor(rect.y * scale));
  const x1 = Math.min(img.width, Math.ceil((rect.x + rect.w) * scale)); const y1 = Math.min(img.height, Math.ceil((rect.y + rect.h) * scale));
  return { x0, y0, x1, y1 };
}
function stdOf(f, R) {
  let n = 0; let s = 0; let s2 = 0;
  for (let y = R.y0; y < R.y1; y += 2) for (let x = R.x0; x < R.x1; x += 2) { const v = f.L[y * f.width + x]; s += v; s2 += v * v; n++; }
  if (!n) return 0; const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m));
}
function diffOf(a, b, R) {
  let n = 0; let d = 0;
  for (let y = R.y0; y < R.y1; y += 2) for (let x = R.x0; x < R.x1; x += 2) { const i = y * a.width + x; d += Math.abs(a.L[i] - b.L[i]); n++; }
  return n ? d / n : 0;
}

/** The pixel verdicts for one navigation. `frames` = [{ts(ms epoch), img}]. */
function analysePixels(frames, pressEpoch, geom, clickEpoch, rawPressEpoch = pressEpoch) {
  if (!frames.length || pressEpoch == null) return { err: 'no frames' };
  const decoded = frames.map((f) => ({ ts: f.ts, png: f.png, f: lumaOf(decodePng(f.png)) }));
  // The split is the latency-CORRECTED press (every timing below is measured from it).
  // fix-r5: a view painted FASTER than the median screen latency (Team's brain under
  // reduced motion: its one changed frame ~25 ms after the press, latency 28 ms) has
  // no frame after the corrected press — "no frame after the press (3/0)". Only then
  // the split falls back to the press itself (the raw pointerdown: no frame before it
  // can show the new view); every other navigation is measured exactly as before.
  let split = pressEpoch;
  if (rawPressEpoch != null && !decoded.some((d) => d.ts >= pressEpoch)) split = Math.min(rawPressEpoch, pressEpoch);
  const before = decoded.filter((d) => d.ts < split);
  const after = decoded.filter((d) => d.ts >= split);
  if (!before.length || !after.length) return { err: 'no frame before or after the press (' + before.length + '/' + after.length + ')' };
  const old = before[before.length - 1];
  const fin = after[after.length - 1];
  const scale = old.f.width / geom.vw;
  const M = region(old.f, geom.main, scale);
  const RB = geom.rail ? region(old.f, geom.rail, scale) : null;
  const stdOld = stdOf(old.f, M); const stdFin = stdOf(fin.f, M);
  const floor = Math.min(stdOld, stdFin);
  const D = diffOf(old.f, fin.f, M);
  const rows = after.map((d) => ({ t: Math.max(0, Math.round(d.ts - pressEpoch)), std: +stdOf(d.f, M).toFixed(1), dOld: +diffOf(d.f, old.f, M).toFixed(2), dFin: +diffOf(d.f, fin.f, M).toFixed(2),
    railFin: RB ? diffOf(d.f, fin.f, RB) : 0, railOld: RB ? diffOf(d.f, old.f, RB) : 0 }));
  const blank = floor > 4 ? rows.filter((r) => r.std < BLANK_RATIO * floor) : [];
  // VISIBLE: the column has moved 30% of the way to the new picture AND is not
  // blank. Moving away from the old picture is not enough: a fade to the
  // background moves away from the old picture too.
  const vis = D > 1 ? rows.find((r) => r.dFin <= 0.7 * D && !(floor > 4 && r.std < BLANK_RATIO * floor)) : rows[0];
  const eps = Math.max(0.6, 0.04 * D);
  let settled = rows[0] ? rows[0].t : null;
  for (let i = rows.length - 1; i >= 0; i--) { if (rows[i].dFin > eps) { settled = rows[i + 1] ? rows[i + 1].t : rows[i].t; break; } }
  const railMoved = RB ? diffOf(old.f, fin.f, RB) > 1 : false;
  const clickOff = clickEpoch != null ? clickEpoch - pressEpoch : 0;
  const railRow = railMoved ? rows.find((r) => r.railFin < r.railOld) : null;
  const railAt = railRow ? Math.round(railRow.t - clickOff) : null;
  return { frames: rows.length, stdOld: +stdOld.toFixed(1), stdFin: +stdFin.toFixed(1), D: +D.toFixed(1), blank: blank.length, blankAt: blank.map((b) => b.t + 'ms:' + b.std),
    minStd: rows.length ? Math.min(...rows.map((r) => r.std)) : null, visible: vis ? vis.t : null, settled, railAt, railMoved, rows, decoded };
}

// ── DOM verdicts for one navigation ────────────────────────────────────────
function analyseDom(raw, before) {
  const t0 = raw.t0;
  if (t0 == null) return { err: 'no pointerdown seen' };
  const F = raw.frames.filter((f) => f.t >= t0 - 1);
  const newF = F.filter((f) => f.vr !== before.vr);
  const first = newF[0] || null;
  const mainM = raw.muts.filter((m) => m.t >= t0 && !m.inSb);
  const lastMut = mainM.length ? Math.round(mainM[mainM.length - 1].t - t0) : null;
  // Two readings. headingJump: the SAME heading (by its text) moving.
  // headingJumpAny: the main heading's place across every new frame,
  // whatever it says — v4.5.0's 19 px Projects jump was a heading REPLACED
  // at another place, which the same-text reading cannot see (measured: it
  // reads 0 px on v4.5.0). G5 gates headingJumpAny everywhere except Chat,
  // whose boot header ("Chat") is replaced by the conversation's title by
  // design (3 px on a cold arrival); Chat is gated on headingJump.
  const byText = new Map();
  for (const f of newF) if (f.h != null) { if (!byText.has(f.ht)) byText.set(f.ht, []); byText.get(f.ht).push(f.h); }
  const headingJump = Math.max(0, ...[...byText.values()].map((a) => Math.max(...a) - Math.min(...a)));
  const hsAll = newF.filter((f) => f.h != null).map((f) => f.h);
  const headingJumpAny = hsAll.length ? Math.max(...hsAll) - Math.min(...hsAll) : 0;
  const firstThread = newF.find((f) => f.msgs > 0) || null;
  const lastF = F[F.length - 1] || {};
  // G2, main-thread side: the first frame whose DOM carries the new rail
  // state, and when that frame's rendering FINISHED, from the click.
  // The click's next paint: the frame the rail highlight is in (it is set in
  // the click's own handler). Under 16 ms when the API reports no entry.
  const ce = raw.tClick != null ? (raw.events || []).find((e) => e.name === 'click' && Math.abs(e.t - raw.tClick) < 2) : null;
  const railDone = raw.tClick == null ? null : (ce ? Math.round(ce.t + ce.d - raw.tClick) : 15);
  return {
    railDone,
    // Whole-column rewrites: childList mutations of #view-root itself.
    rootPaints: raw.muts.filter((m) => m.t >= t0 && m.root === 'view-root').length,
    firstNew: first ? Math.round(first.t - t0) : null, first, lastF, lastMut,
    headingJump, headingJumpAny,
    loadingFrames: newF.filter((f) => f.loading).length,
    // Frames whose callback ran AFTER the press was handled: before that,
    // focus is wherever the page had it (a fresh page has it on <body>).
    bodyFrames: F.filter((f) => f.body && raw.pdAt != null && f.cb > raw.pdAt).length,
    anims: Math.max(0, ...F.map((f) => f.anims || 0)),
    layers: Math.max(0, ...F.map((f) => f.layers || 0)),
    vt: raw.vt.length,
    firstThread,
    longest: Math.round(Math.max(0, ...raw.longs.filter((l) => l.t >= t0 - 5).map((l) => l.d))),
  };
}

// The three-brain rail (2026-12-02): Chat left the rail (it is every brain's
// Ask button), so the circuit walks Home · Your brain · Team's brain ·
// Agents' brain · Backup · Settings.
const VIEWS = ['home', 'domains', 'shared', 'memory', 'sync', 'settings'];
const NAME = { home: 'Home', domains: 'Your brain', shared: 'Team’s brain', memory: 'Agents’ brain', sync: 'Backup', settings: 'Settings' };
function circuit(start) {
  const adj = new Map(VIEWS.map((v) => [v, VIEWS.filter((w) => w !== v)]));
  const stack = [start]; const out = [];
  while (stack.length) { const v = stack[stack.length - 1]; const a = adj.get(v); if (a.length) stack.push(a.shift()); else out.push(stack.pop()); }
  return out.reverse();
}

const allRows = [];
const latencies = {};
let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  // v4.13.0 fix round 2 (re-audit, G4 375): the measure must not depend on the
  // Mac's scrollbar setting. macOS "Show scroll bars: Automatic" draws them
  // ALWAYS while a mouse is connected: #main then takes an 11 px gutter at
  // 375 and G4's 40 fixed sample points shift (6/9 instead of 18/21) with no
  // change to the page. Every page of this run draws overlay-width scrollbars
  // (none take space), as a trackpad-only Mac does — test-only, no product CSS.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.setAttribute('data-e2e-nav', 'scrollbars'); s.textContent = '* { scrollbar-width: none !important; }'; document.head.appendChild(s); });" });
  await page.navigate(origin + '/api/version');
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });

  const settle = async (maxMs = 5000, quietMs = 900) => {
    const t0 = Date.now(); let lastN = -1; let lastChange = Date.now();
    for (;;) {
      const n = await page.evaluate(() => (window.__nav ? window.__nav.muts.length : 0));
      if (n !== lastN) { lastN = n; lastChange = Date.now(); }
      if (Date.now() - lastChange >= quietMs || Date.now() - t0 > maxMs) return;
      await delay(100);
    }
  };
  const railHit = (view) => page.evaluate((v) => {
    const el = document.querySelector('#rail [data-view="' + v + '"]:not(.rail-home)');
    if (!el) return { ok: false, why: 'missing' };
    const rr = el.getBoundingClientRect(); if (!rr.width) return { ok: false, why: 'no box' };
    const x = rr.x + rr.width / 2; const y = rr.y + rr.height / 2; const top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), x, y, rect: { x: rr.x, y: rr.y, w: rr.width, h: rr.height }, why: top ? top.tagName + '.' + top.className : 'null' };
  }, view);
  const geometry = () => page.evaluate(() => {
    const m = document.getElementById('main').getBoundingClientRect();
    return { vw: innerWidth, vh: innerHeight, main: { x: m.left, y: m.top, w: m.width, h: Math.min(m.height, innerHeight - m.top) } };
  });
  const viewState = () => page.evaluate(() => {
    const N = window.__nav; const vr = document.getElementById('view-root'); const m = document.getElementById('main');
    return { vr: N.idOf(vr.firstElementChild), st: Math.round(m.scrollTop), cov: N.coverage() };
  });

  // Screencast: PNG, at most 720 px wide (the encode must not starve the page).
  let cast = null;
  const startCast = async () => {
    const frames = [];
    const off = conn.on(page.sessionId, 'Page.screencastFrame', async (p) => {
      frames.push({ ts: p.metadata.timestamp * 1000, png: Buffer.from(p.data, 'base64') });
      try { await page.send('Page.screencastFrameAck', { sessionId: p.sessionId }); } catch { /* stopped */ }
    });
    await page.send('Page.startScreencast', { format: 'png', maxWidth: 720, maxHeight: 900, everyNthFrame: 1 });
    cast = { frames, off };
    await delay(180);
  };
  const stopCast = async () => {
    if (!cast) return [];
    await delay(60);
    await page.send('Page.stopScreencast');
    if (typeof cast.off === 'function') cast.off();
    const f = cast.frames; cast = null; return f;
  };

  // ── SCREEN LATENCY, MEASURED, NOT ASSUMED ─────────────────────────────
  // A screencast frame's timestamp is when the compositor produced it, and a
  // DOM change reaches a frame some milliseconds after the task that made it
  // (measured ~35-50 ms in headless Chrome, more under CPU throttling). Every
  // pixel time below is corrected by this latency, measured per profile: a
  // 6x6 marker is painted from a task whose epoch time is recorded, and the
  // first frame that shows it gives the offset (median of 5).
  const calibrate = async (geomVw) => {
    const samples = [];
    for (let i = 0; i < 5; i++) {
      await startCast();
      const at = await page.evaluate(() => {
        const d = document.createElement('div'); d.id = '__navMark';
        d.style.cssText = 'position:fixed;left:0;bottom:0;width:6px;height:6px;background:#ff00ff;z-index:2147483647;pointer-events:none;';
        document.body.appendChild(d); return performance.timeOrigin + performance.now();
      });
      await delay(350);
      const frames = await stopCast();
      await page.evaluate(() => { const d = document.getElementById('__navMark'); if (d) d.remove(); });
      for (const f of frames) {
        if (f.ts < at - 5) continue;
        const img = decodePng(f.png); const sc = img.width / geomVw;
        const x = Math.max(0, Math.floor(2 * sc)); const y = img.height - 1 - Math.floor(2 * sc);
        const o = (y * img.width + x) * img.channels;
        if (img.data[o] > 200 && img.data[o + 1] < 80 && img.data[o + 2] > 200) { samples.push(f.ts - at); break; }
      }
      await delay(100);
    }
    samples.sort((a, b) => a - b);
    return samples.length ? Math.round(samples[samples.length >> 1]) : 0;
  };
  let latency = 0;

  const leaveScroll = {};
  const leaveCov = {};
  let worst = null;
  const go = async (prof, from, to, mode) => {
    // Leave a scroll on the place we leave (when it can scroll), to see a return keep it.
    const st = await page.evaluate(() => { const m = document.getElementById('main'); if (m && m.scrollHeight > m.clientHeight + 400 && !document.querySelector('#view-root .chat-thread, #view-root .chat-msg')) m.scrollTop = 300; return Math.round(m ? m.scrollTop : 0); });
    await delay(200);
    const before = await viewState();
    before.to = to;
    leaveScroll[from] = st; leaveCov[from] = before.cov;
    // Below 600 px the rail is a top bar (fix round A, gate #1): a person opens
    // its menu first, then presses the place — real pointer events both.
    const menu = await page.evaluate(() => { const m = document.getElementById('rail-menu-toggle'); if (!m || !m.getClientRects().length || m.getAttribute('aria-expanded') === 'true') return null; const r = m.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (menu) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: menu.x, y: menu.y });
      await page.click(menu.x, menu.y, { settleMs: 40 });
      await delay(300);
    }
    const h = await railHit(to);
    if (!h.ok) { check('PRESS', `${prof.id} ${mode} ${NAME[from]}→${NAME[to]}`, false, 'rail press refused: ' + h.why); return null; }
    const geom = await geometry(); geom.rail = h.rect;
    if (prof.pixels) await startCast();
    await page.evaluate(arm);
    const errs0 = page.consoleErrors.length;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y, { settleMs: 40 });
    await settle();
    const frames = prof.pixels ? await stopCast() : [];
    const raw = await page.evaluate(collect);
    const dom = analyseDom(raw, before);
    const px = prof.pixels ? analysePixels(frames, raw.t0Epoch == null ? null : raw.t0Epoch + latency, geom, raw.tClickEpoch == null ? null : raw.tClickEpoch + latency, raw.t0Epoch) : null;
    // v4.6.0: Settings is one object page with no sidebar — the shell's flag
    // (data-no-sidebar) is on exactly while Settings is mounted; v4.8.0: Sync
    // too (its object page, `.syn-head`).
    const sb = await page.evaluate(() => ({ flag: document.documentElement.hasAttribute('data-no-sidebar'),
      shown: getComputedStyle(document.getElementById('sidebar')).display !== 'none',
      page: !!document.querySelector('#view-root .stg-head [role="tab"]'),
      syncPage: !!document.querySelector('#view-root .syn-head .kit-op') }));
    const row = { prof: prof.id, mode, from, to, dom, px, sb, errs: page.consoleErrors.slice(errs0), coverAtLeave: leaveCov[to], scrollAtLeave: leaveScroll[to] };
    allRows.push(row);
    const pxs = px && !px.err ? `vis ${px.visible} settled ${px.settled} rail ${px.railAt} blank ${px.blank} minStd ${px.minStd}/${Math.min(px.stdOld, px.stdFin)}` : (px ? px.err : '');
    console.log(`    ${prof.id} ${mode.padEnd(5)} ${(NAME[from] + '→' + NAME[to]).padEnd(20)} dom ${dom.firstNew} last ${dom.lastMut} railDone ${dom.railDone} | ${pxs} | roots ${dom.rootPaints} hJump ${dom.headingJump} load ${dom.loadingFrames} body ${dom.bodyFrames} vt ${dom.vt} anim ${dom.anims} long ${dom.longest} cov ${dom.first ? dom.first.cov : '-'}/${leaveCov[to] ?? '-'} st ${dom.first ? dom.first.st : '-'}/${leaveScroll[to] ?? '-'}`);
    if (px && !px.err) {
      const score = px.blank * 1000 + (px.visible || 0);
      if (!worst || score > worst.score) worst = { score, label: `${prof.id}_${mode}_${from}-${to}`, decoded: px.decoded };
      delete px.decoded;
    }
    return row;
  };

  const loadAt = async (view) => {
    // A fresh page: nothing has been left yet, so nothing is a return.
    for (const k of Object.keys(leaveScroll)) delete leaveScroll[k];
    for (const k of Object.keys(leaveCov)) delete leaveCov[k];
    await page.evaluate((v) => {
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('curator-next-theme', 'dark');
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
      sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
      localStorage.setItem('curator-domain-tab-v2', 'pages');
      localStorage.setItem('curator-next-chat-domain', 'early-computing');
      localStorage.setItem('curator-next-view', v);
    }, view);
    await page.navigate(origin + '/');
    await page.evaluate(install);
    await page.evaluate(() => { window.__nav.on = true; });
    await settle(9000, 1500);
    // The 1,500-page domain open on Pages, then the starting place.
    await page.evaluate(async () => { const m = await import('/next/app.js'); m.requestDomain('scale-lab'); m.navigate('domains'); });
    await settle(9000, 1500);
    if (view !== 'domains') { await page.evaluate(async (v) => { const m = await import('/next/app.js'); m.navigate(v); }, view); await settle(9000, 1500); }
    await page.evaluate(() => { window.__nav.on = false; });
  };

  const runProfile = async (prof) => {
    console.log(`\n── profile ${prof.id}: ${prof.w}x${prof.h}${prof.cpu > 1 ? ' cpu x' + prof.cpu : ''}${prof.reduced ? ' reduced motion' : ''}`);
    await page.setViewport(prof.w, prof.h, 1);
    const media = [{ name: 'prefers-color-scheme', value: 'dark' }];
    if (prof.reduced) media.push({ name: 'prefers-reduced-motion', value: 'reduce' });
    await page.send('Emulation.setEmulatedMedia', { features: media });
    await page.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
    const rows = [];
    if (prof.pixels) {
      await loadAt('settings');
      latency = await calibrate(prof.w);
      console.log('    screen latency (marker → frame, median of 5): ' + latency + ' ms — every pixel time below is corrected by it');
      latencies[prof.id] = latency;
    }
    if (prof.cold && !NO_COLD) {
      for (const a of VIEWS) for (const b of VIEWS) if (a !== b) { await loadAt(a); const r = await go(prof, a, b, 'cold'); if (r) rows.push(r); }
    }
    await loadAt('home');
    // Open a conversation so Chat has a thread to come back to.
    const rowHit = await page.evaluate(() => {
      const el = document.querySelectorAll('#sidebar [data-conv-select]')[1];
      if (!el) return null; el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y); return top && (top === el || el.contains(top)) ? { x, y } : null;
    });
    if (rowHit) { await page.click(rowHit.x, rowHit.y, { settleMs: 1500 }); }
    const c = circuit('home');
    for (let i = 1; i < c.length; i++) { const r = await go(prof, c[i - 1], c[i], 'warm'); if (r) rows.push(r); }
    for (let i = 1; i < c.length; i++) { const r = await go(prof, c[i - 1], c[i], 'warm2'); if (r) rows.push(r); }
    return rows;
  };

  const inputChecks = async () => {
    console.log('\n── input during the cross-fade (1440)');
    await page.setViewport(1440, 900, 1);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await page.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    // The three-brain rail: Home has no composer; Your brain's Pages filter is
    // the field a press reaches on arrival (Chat is hosted as Ask, not on the rail).
    await loadAt('domains');
    const ta = await page.evaluate(() => { const t = document.getElementById('dm-browse-filter'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    // Leave for Settings, then come back and press the composer 40 ms after the rail press.
    let h = await railHit('settings'); await page.click(h.x, h.y, { settleMs: 1200 });
    h = await railHit('domains');
    const errs0 = page.consoleErrors.length;
    await page.click(h.x, h.y, { settleMs: 40 });
    if (ta) await page.click(ta.x, ta.y, { settleMs: 30 });
    await page.send('Input.insertText', { text: 'z' });
    await delay(900);
    const got = await page.evaluate(() => { const t = document.getElementById('dm-browse-filter'); return { focused: document.activeElement === t, value: t ? t.value : null, ae: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null }; });
    check('IN', 'a press 40 ms into the cross-fade reaches the new view (Your brain\'s Pages filter focused, text typed)', !!ta && got.focused && /z$/.test(got.value || ''), JSON.stringify(got));
    // Last requested view wins: Domains, then Sync 25 ms later.
    h = await railHit('domains'); const h2 = await railHit('sync');
    await page.click(h.x, h.y, { settleMs: 25 });
    await page.click(h2.x, h2.y, { settleMs: 1500 });
    const where = await page.evaluate(() => ({ view: localStorage.getItem('curator-next-view'), rail: (document.querySelector('#rail .rail-btn.active') || {}).dataset?.view || null,
      sync: !!document.querySelector('#view-root [class*="sync"], #view-root [id*="sync"]'), body: document.activeElement === document.body }));
    check('IN', 'a second rail press 25 ms after the first lands on the second place', where.view === 'sync' && where.rail === 'sync' && where.sync && !where.body, JSON.stringify(where));
    check('G8', 'no console error during the input checks', page.consoleErrors.length === errs0, page.consoleErrors.slice(errs0).join(' | '));
  };

  // ── SY: the Sync "— checking…" mark never blinks (final round, re-audit
  // open 1, 3 and x6). Sync is connected only in the page's eyes: the status
  // read is answered in the page (a connected status, the count and a delay
  // set per case), so a return paints the KEPT read with the mark, and every
  // frame is sampled: the mark node's identity, its opacity, the count.
  const syncMarkChecks = async (reduced) => {
    const tag = reduced ? 'reduced' : '1440';
    console.log('\n── the Sync checking mark (' + tag + ')');
    await page.setViewport(1440, 900, 1);
    const media = [{ name: 'prefers-color-scheme', value: 'dark' }];
    if (reduced) media.push({ name: 'prefers-reduced-motion', value: 'reduce' });
    await page.send('Emulation.setEmulatedMedia', { features: media });
    await page.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await loadAt('home');
    await page.evaluate(() => {
      const of = window.fetch; window.__sync = { n: 3, delay: 0 };
      window.fetch = async (u, o) => {
        if (String(u) === '/api/sync/status') {
          const c = window.__sync; if (c.delay) await new Promise((r) => setTimeout(r, c.delay));
          return new Response(JSON.stringify({ configured: true, changesCount: c.n, uncommittedCount: c.n, lastSync: new Date(Date.now() - 3600e3).toISOString(),
            remoteUrl: 'https://github.com/example/brain.git', repoUrl: 'https://github.com/example/brain', branch: 'main', hasCommits: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        // v4.12.0: the Backup page's refresh also reads /overview (the count;
        // CONTRACT §7.2's shape, no needs — with the case's delay), /originals
        // and /computers (answered at once, empty): the mark's mechanics are
        // under test here, not the speed of a walk of raw/.
        if (String(u) === '/api/sync/originals') return new Response(JSON.stringify({ ok: true, count: 0, bytes: 0, domains: [], garbled: { count: 0 }, timeMachine: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        if (String(u) === '/api/computers') return new Response(JSON.stringify({ ok: true, thisComputer: { key: 'install:aaaaaa', id: 'aaaaaa', name: 'This Mac', nameSource: 'default', defaultName: 'This Mac' }, others: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        if (String(u) === '/api/sync/overview') {
          const c = window.__sync; if (c.delay) await new Promise((r) => setTimeout(r, c.delay));
          const now = new Date().toISOString(); const last = new Date(Date.now() - 3600e3).toISOString();
          return new Response(JSON.stringify({ ok: true, configured: true, headline: { wikiBackedUp: false, originals: { count: 0, bytes: 0 } },
            thisComputer: { key: 'install:aaaaaa', name: 'This Mac', lastBackupAt: last, pending: c.n, pendingDomains: [], oldestPendingAt: now },
            remote: { repo: 'example/brain', branch: 'main', domains: 1, files: 10, private: null, incoming: 2, incomingCheckedAt: now, incomingFrom: [] },
            token: { state: 'works', checkedAt: now }, lastRun: { kind: 'sync', ok: true, code: null, at: last }, report: null, needs: [], others: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return of(u, o);
      };
    });
    const visit = async (n, ms, wait) => {
      await page.evaluate((a) => { window.__sync.n = a[0]; window.__sync.delay = a[1]; }, [n, ms]);
      const h = await railHit('sync');
      await page.evaluate(() => {
        // v4.22.0: the count is read from the live picture's line ("3 changes here are not backed up"); the same count
        // on the way to GitHub ("3 to send") must carry a mark of its own; `y` is where the rows below begin.
        window.__mk = []; window.__mkOn = true; const ids = new WeakMap(); let next = 1; const t0 = performance.now();
        const tick = () => {
          if (!window.__mkOn) return;
          const vr = document.getElementById('view-root'); const t = vr ? vr.textContent : '';
          const m = t.match(/(\d+) changes? here (?:are|is) not backed up/); const mk = document.querySelector('#syn-line .sync-checking');
          const up = document.querySelector('#view-root .syn-num.is-up'); const upN = up && up.textContent.match(/^(\d+) to send/); const upMk = up && up.querySelector('.sync-checking');
          const rows = document.querySelector('#view-root [data-syn-list]');
          if (mk && !ids.has(mk)) ids.set(mk, next++);
          window.__mk.push({ t: Math.round(performance.now() - t0), n: m ? +m[1] : null, id: mk ? ids.get(mk) : 0, op: mk ? +getComputedStyle(mk).opacity : null,
            up: upN ? +upN[1] : null, upMk: !!upMk, upOp: upMk ? +getComputedStyle(upMk).opacity : null, y: rows ? Math.round(rows.getBoundingClientRect().top) : null,
            fits: !mk || !mk.classList.contains('is-shown') || (mk.getBoundingClientRect().bottom <= document.getElementById('syn-live').getBoundingClientRect().bottom && mk.getBoundingClientRect().top >= document.querySelector('#syn-line .kl-words').getBoundingClientRect().bottom) });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.click(h.x, h.y, { settleMs: wait });
      const f = await page.evaluate(() => { window.__mkOn = false; return window.__mk; });
      const hr = await railHit('home'); await page.click(hr.x, hr.y, { settleMs: 700 });
      return f;
    };
    await visit(3, 0, 1200);                 // the first visit: nothing kept yet
    let f = await visit(7, 100, 900);        // a 100 ms refresh, the count changed
    let withMark = f.filter((x) => x.id);
    let firstMark = withMark.length ? withMark[0].t : null;
    check('SY', tag + ': a return paints the kept count WITH the mark from its first frame (a 100 ms refresh)', withMark.length > 0 && f.filter((x) => x.n != null)[0]?.id > 0 && f.filter((x) => x.n === 3).every((x) => x.id > 0),
      JSON.stringify(f.filter((x) => x.n != null).slice(0, 3)));
    const kept = f.filter((x) => x.up === 3);
    check('SY', tag + ': …the same count on the way to GitHub ("3 to send") carries its own mark in every frame', kept.length > 0 && kept.every((x) => x.upMk), JSON.stringify(kept.slice(0, 3)));
    check('SY', tag + ': …a refresh shorter than the hold never shows it (opacity 0 in every frame)', withMark.length > 0 && withMark.every((x) => x.op === 0), JSON.stringify(withMark.map((x) => x.t + ':' + x.op)));
    check('SY', tag + ': …and it lands as the new count with no mark', f.length > 0 && f[f.length - 1].n === 7 && !f[f.length - 1].id, JSON.stringify(f[f.length - 1]));
    f = await visit(7, 700, 1300);           // a slow refresh, the same count
    withMark = f.filter((x) => x.id);
    firstMark = withMark.length ? withMark[0].t : 0;
    const ids = [...new Set(withMark.map((x) => x.id))];
    const early = withMark.filter((x) => x.t - firstMark < 130);
    const late = withMark.filter((x) => x.t - firstMark > 175);
    let blinks = 0; for (let i = 1; i < withMark.length; i++) if (withMark[i - 1].op === 1 && withMark[i].op !== 1) blinks++;
    const firstIdx = f.findIndex((x) => x.n != null); const lastMarkIdx = f.map((x) => !!x.id).lastIndexOf(true);
    const gaps = firstIdx === -1 ? [] : f.slice(firstIdx, lastMarkIdx + 1).filter((x) => !x.id).map((x) => x.t);
    check('SY', tag + ': a slow refresh (700 ms) keeps ONE mark node for the whole refresh (' + ids.length + ' node(s), ' + withMark.length + ' frames)', ids.length === 1 && withMark.length > 10 && gaps.length === 0, JSON.stringify({ ids, gaps }));
    check('SY', tag + ': …held invisible for its first 150 ms' + (reduced ? ' — under reduced motion too (a step is not motion)' : ''), early.length > 3 && early.every((x) => x.op === 0), JSON.stringify(early.map((x) => (x.t - firstMark) + ':' + x.op)));
    check('SY', tag + ': …then shown, and never hidden again until the refresh lands (no blink)', late.length > 10 && late.every((x) => x.op === 1 && x.upMk && x.upOp === 1) && blinks === 0,
      JSON.stringify({ blinks, late: late.slice(0, 6).map((x) => (x.t - firstMark) + ':' + x.op) }));
    check('SY', tag + ': …and the refresh removes it', f.length > 0 && !f[f.length - 1].id && f[f.length - 1].n === 7, JSON.stringify(f[f.length - 1]));
    const ys = [...new Set(f.filter((x) => x.id && x.t - firstMark > 60 && x.y != null).map((x) => x.y))];
    check('SY', tag + ': …and showing the mark moves nothing below the picture, and it stands inside the card under the words', ys.length === 1 && f.every((x) => x.fits), JSON.stringify({ ys, out: f.filter((x) => !x.fits).length }));
    await page.evaluate(() => { location.reload(); });
    await delay(1500);
  };

  const PROF = {
    1440: { id: '1440', w: 1440, h: 900, cpu: 1, reduced: false, cold: true, pixels: true },
    375: { id: '375', w: 375, h: 812, cpu: 1, reduced: false, cold: !QUICK, pixels: true },
    x4: { id: 'x4', w: 1440, h: 900, cpu: 4, reduced: false, cold: false, pixels: true },
    reduced: { id: 'reduced', w: 1440, h: 900, cpu: 1, reduced: true, cold: false, pixels: true },
  };
  // Reaudit m22 / minor 1 (2026-12-03): the phone menu's keys, with real key
  // events at 375 px — Escape closes it and focus lands on the menu button;
  // Tab never leaves the open menu for the page under the scrim.
  const phoneMenuKeys = async () => {
    console.log('\n── the phone menu\'s keys (375)');
    await page.setViewport(375, 812, 1);
    await loadAt('home');
    const openMenu = async () => {
      const m = await page.evaluate(() => { const b = document.getElementById('rail-menu-toggle'); if (!b || !b.getClientRects().length) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, open: b.getAttribute('aria-expanded') === 'true' }; });
      if (!m) return false;
      if (!m.open) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m.x, y: m.y }); await page.click(m.x, m.y, { settleMs: 40 }); await delay(300); }
      return page.evaluate(() => document.body.classList.contains('rail-open'));
    };
    const state = () => page.evaluate(() => ({ open: document.body.classList.contains('rail-open'),
      onToggle: document.activeElement && document.activeElement.id === 'rail-menu-toggle',
      inRail: !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#rail')),
      onBody: document.activeElement === document.body, what: document.activeElement ? (document.activeElement.id || document.activeElement.className || document.activeElement.tagName) : '' }));
    check('PM', '375: the menu opens from its button', await openMenu());
    await page.pressKey('Escape');
    const e = await state();
    check('PM', '375: Escape closes the open menu and focus lands on the menu button (m22)', !e.open && e.onToggle, JSON.stringify(e));
    check('PM', '375: the menu opens again', await openMenu());
    let left = null;
    for (let i = 0; i < 24; i++) { await page.pressKey('Tab', { settleMs: 30 }); const t = await state(); if (!t.open || !t.inRail) { left = { i, ...t }; break; } }
    check('PM', '375: 24 Tabs never leave the open menu (minor 1)', left === null, JSON.stringify(left));
    await page.pressKey('Escape');
  };

  const results = {};
  for (const id of SY_ONLY ? [] : PROFILES) {
    if (!PROF[id]) throw new Error('unknown profile ' + id);
    worst = null;
    results[id] = await runProfile(PROF[id]);
    if (id === '375') await phoneMenuKeys();
    if (worst) {
      const dir = path.join(OUT, 'frames', worst.label); mkdirSync(dir, { recursive: true });
      const press = allRows.length ? null : null; void press;
      worst.decoded.forEach((d, i) => writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.png'), d.png));
      console.log('    worst pair frames: ' + dir);
    }
  }
  if (PROFILES.includes('1440') && !SY_ONLY) await inputChecks();
  if (PROFILES.includes('1440')) await syncMarkChecks(false);
  if (PROFILES.includes('reduced')) await syncMarkChecks(true);

  // ── verdicts ──────────────────────────────────────────────────────────────
  console.log('\n── verdicts');
  const label = (r) => `${r.prof} ${r.mode} ${NAME[r.from]}→${NAME[r.to]}`;
  const list = (rows) => rows.map(label).join('; ');
  for (const id of SY_ONLY ? [] : PROFILES) {
    const rows = results[id] || [];
    const pxRows = rows.filter((r) => r.px && !r.px.err);
    const pxErr = rows.filter((r) => r.px && r.px.err);
    if (pxErr.length) check('PX', `${id}: every navigation has frames before and after the press`, false, pxErr.map((r) => label(r) + ': ' + r.px.err).join('; '));
    if (id !== 'reduced') {
      const blank = pxRows.filter((r) => r.px.blank > 0);
      check('G1', `${id}: no blank frame across ${pxRows.length} navigations (std < ${BLANK_RATIO} × min(old, new))`, blank.length === 0 && pxRows.length > 0,
        blank.length + ' with blank frames: ' + blank.map((r) => label(r) + ' [' + r.px.blankAt.join(',') + ' floor ' + Math.min(r.px.stdOld, r.px.stdFin) + ']').join('; '));
    }
    if (id === '1440' || id === 'x4') {
      // Warm laps: a cold page's FIRST click also pays for code that has
      // never run (the v4.5.0 build reads the same 40 ms there); cold is
      // printed below, not gated.
      const coldR = rows.filter((r) => r.mode === 'cold' && r.dom.railDone != null).map((r) => r.dom.railDone).sort((a, b) => a - b);
      if (coldR.length) console.log(`  · G2 (cold, reported) ${id}: median ${coldR[coldR.length >> 1]} ms, worst ${coldR[coldR.length - 1]} ms`);
      const done = rows.filter((r) => r.mode !== 'cold' && r.dom.railDone != null);
      const lateR = done.filter((r) => r.dom.railDone > RAIL_MS);
      const sortedR = done.map((r) => r.dom.railDone).sort((a, b) => a - b);
      check('G2', `${id}: the frame carrying the new rail highlight is presented within ${RAIL_MS} ms of the click (Event Timing) (${done.length} navigations, median ${sortedR[sortedR.length >> 1]}, worst ${sortedR[sortedR.length - 1]})`,
        lateR.length === 0 && done.length === rows.filter((r) => r.mode !== 'cold').length && done.length > 0, lateR.map((r) => label(r) + ' ' + r.dom.railDone + 'ms').join('; '));
      const railRows = pxRows.filter((r) => r.px.railMoved);
      const slow = railRows.filter((r) => r.px.railAt == null || r.px.railAt > RAIL_MS);
      const worstRail = Math.max(0, ...railRows.map((r) => r.px.railAt ?? 9999));
      // The screencast's view of the same thing, REPORTED, not gated: frames
      // are delivered late whenever the renderer's main thread is busy (the
      // base build, whose rail is synchronous and whose main thread idles for
      // 80 ms after the click, reads 23-43 ms here), so this column carries
      // the delivery latency of the screencast itself.
      console.log(`  · G2 (screencast, reported) ${id}: rail pixels within ${RAIL_MS} ms on ${railRows.length - slow.length} of ${railRows.length}; worst ${worstRail} ms`);
    }
    if (id === '1440') {
      const vis = pxRows.map((r) => r.px.visible ?? 9999).sort((a, b) => a - b);
      const over = pxRows.filter((r) => r.px.visible == null || r.px.visible > VISIBLE_MS);
      const p90 = vis[Math.min(vis.length - 1, Math.floor(0.9 * vis.length))];
      check('G3', `1440: new content visible — median ${vis[vis.length >> 1]} ms ≤ ${VISIBLE_MS}, p90 ${p90} ms ≤ ${VISIBLE_P90_MS}, worst ${vis[vis.length - 1]} ms (${over.length} of ${pxRows.length} pairs over ${VISIBLE_MS})`,
        pxRows.length > 0 && vis[vis.length >> 1] <= VISIBLE_MS && p90 <= VISIBLE_P90_MS,
        'over ' + VISIBLE_MS + ': ' + over.map((r) => label(r) + ' ' + r.px.visible + 'ms').join('; '));
      const lap2 = pxRows.filter((r) => r.mode === 'warm2');
      const slowSet = lap2.filter((r) => r.px.settled == null || r.px.settled > SETTLE_MS);
      const set = lap2.map((r) => r.px.settled ?? 9999).sort((a, b) => a - b);
      check('G3', `1440 warm: on screen in final form by ${SETTLE_MS} ms (median ${set[set.length >> 1]}, worst ${set[set.length - 1]})`, slowSet.length === 0 && lap2.length > 0,
        slowSet.map((r) => label(r) + ' ' + r.px.settled + 'ms').join('; '));
    }
    if (id !== 'reduced' || true) {
      // A RETURN: the place was visited and left on this page load (its coverage on leaving is known).
      const warm = rows.filter((r) => r.mode !== 'cold' && ['domains', 'sync', 'home', 'shared', 'memory', 'settings'].includes(r.to) && r.dom.first && r.coverAtLeave != null);
      const ph = warm.filter((r) => r.dom.first.loading || (r.coverAtLeave > 0 && r.dom.first.cov < COVER_RATIO * r.coverAtLeave));
      check('G4', `${id}: a warm arrival paints the last data in its first frame (${warm.length} arrivals)`, ph.length === 0 && warm.length > 0,
        ph.map((r) => label(r) + (r.dom.first.loading ? ' LOADING' : '') + ' cov ' + r.dom.first.cov + '/' + r.coverAtLeave).join('; '));
      const jumpOf = (r) => (r.to === 'chat' ? r.dom.headingJump : r.dom.headingJumpAny);
      const jumps = rows.filter((r) => jumpOf(r) > HEADING_PX);
      check('G5', `${id}: the heading never moves after the new view paints (any heading; Ask: the same heading)`, jumps.length === 0, jumps.map((r) => label(r) + ' ' + jumpOf(r) + 'px').join('; '));
      const ret = rows.filter((r) => r.mode !== 'cold' && ['home', 'domains', 'memory', 'sync', 'settings'].includes(r.to) && r.scrollAtLeave > 0 && r.dom.first);
      const lost = ret.filter((r) => Math.abs(r.dom.first.st - r.scrollAtLeave) > SCROLL_PX || Math.abs(r.dom.lastF.st - r.scrollAtLeave) > SCROLL_PX);
      check('G5', `${id}: a return keeps its scroll, first frame and last (${ret.length} returns)`, lost.length === 0 && (ret.length > 0 || id === 'reduced'),
        lost.map((r) => label(r) + ' ' + r.scrollAtLeave + '→' + r.dom.first.st + '→' + r.dom.lastF.st).join('; '));
      const chats = rows.filter((r) => r.mode !== 'cold' && r.to === 'chat' && r.dom.firstThread);
      const notBottom = chats.filter((r) => { const f = r.dom.firstThread; return f.st + f.ch < f.sh - 4; });
      // Chat is no longer a rail place (2026-12-02): this holds for any chat
      // arrival the circuit makes, and is vacuous when it makes none.
      check('G5', `${id}: Ask's first frame with a thread is at the bottom (${chats.length} arrivals)`, notBottom.length === 0,
        notBottom.map((r) => { const f = r.dom.firstThread; return label(r) + ' st ' + f.st + ' of ' + (f.sh - f.ch); }).join('; '));
    }
    if (id === 'reduced') {
      const anim = rows.filter((r) => r.dom.vt > 0 || r.dom.anims > 0 || r.dom.layers > 0);
      check('G6', 'reduced: no View Transition, no leaving layer and no shell animation', anim.length === 0 && rows.length > 0, anim.map((r) => label(r) + ' vt ' + r.dom.vt + ' anim ' + r.dom.anims + ' layers ' + r.dom.layers).join('; '));
      const slow = rows.filter((r) => r.dom.firstNew == null || r.dom.firstNew > REDUCED_MS);
      check('G6', `reduced: the new view is in the DOM by ${REDUCED_MS} ms`, slow.length === 0, slow.map((r) => label(r) + ' ' + r.dom.firstNew + 'ms').join('; '));
      const blank = pxRows.filter((r) => r.px.blank > 0);
      check('G6', 'reduced: no blank frame either', blank.length === 0, list(blank));
    }
    // SB (v4.6.0): Settings' object page (its tab strip) is what arrives, the
    // sidebar column is gone while it is mounted, and back for every other place.
    // v4.8.0: Sync is the second place with no sidebar (its object page).
    // The three-brain rail (B-11/B-18, 2026-12-02): Home and Team's brain
    // (view `shared`) are registered noSidebar too.
    const sbBad = rows.filter((r) => r.sb && (r.to === 'settings' ? !(r.sb.flag && !r.sb.shown && r.sb.page)
      : r.to === 'sync' ? !(r.sb.flag && !r.sb.shown && r.sb.syncPage)
        : (r.to === 'home' || r.to === 'shared') ? !(r.sb.flag && !r.sb.shown)
          : (r.sb.flag || (id !== '375' && !r.sb.shown))));
    check('SB', `${id}: Settings, Backup, Home and Team's brain arrive with no sidebar; Your brain and Agents' brain have theirs (${rows.length} arrivals)`, sbBad.length === 0 && rows.length > 0,
      sbBad.map((r) => label(r) + ' ' + JSON.stringify(r.sb)).join('; '));
    const body = rows.filter((r) => r.dom.bodyFrames > 0);
    check('G7', `${id}: focus never on <body> during or after a navigation`, body.length === 0, body.map((r) => label(r) + ' ' + r.dom.bodyFrames + ' frames').join('; '));
    const errs = rows.filter((r) => r.errs.length);
    check('G8', `${id}: zero console errors`, errs.length === 0, errs.map((r) => label(r) + ': ' + r.errs.join(' | ')).join('; '));
  }
  const stub = readFileSync(stubLog, 'utf8').trim();
  check('ISO', 'the model stub saw no provider call', stub === '', stub.slice(0, 300));

  // Numbers for the build report: per pair, per profile.
  const table = allRows.map((r) => ({ prof: r.prof, mode: r.mode, pair: NAME[r.from] + '→' + NAME[r.to], dom: r.dom.firstNew, last: r.dom.lastMut,
    visible: r.px && !r.px.err ? r.px.visible : null, settled: r.px && !r.px.err ? r.px.settled : null, rail: r.px && !r.px.err ? r.px.railAt : null,
    blank: r.px && !r.px.err ? r.px.blank : null, ts: r.px && !r.px.err ? r.px.rows.slice(0, 12).map((x) => x.t + ':' + x.std + '/' + x.dFin.toFixed(0) + (x.railFin < x.railOld ? 'R' : '')).join(' ') : null, minStd: r.px && !r.px.err ? r.px.minStd : null, floor: r.px && !r.px.err ? Math.min(r.px.stdOld, r.px.stdFin) : null,
    loading: r.dom.loadingFrames, cov: r.dom.first ? r.dom.first.cov + '/' + r.coverAtLeave : null, hJump: r.dom.headingJump, hJumpAny: r.dom.headingJumpAny,
    scroll: r.dom.first ? (r.scrollAtLeave ?? '-') + '→' + r.dom.first.st : null, body: r.dom.bodyFrames, long: r.dom.longest, vt: r.dom.vt, railDone: r.dom.railDone, rootPaints: r.dom.rootPaints }));
  writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ latencies, table }, null, 1));
  console.log('\n  results: ' + path.join(OUT, 'results.json'));
} catch (err) {
  failed++;
  failures.push('harness: ' + (err && err.message));
  console.error(err);
  console.error(serverLog.slice(-3000));
} finally {
  try { await conn?.close(); } catch { /* gone */ }
  try { await browser?.close?.(); } catch { /* gone */ }
  child.kill('SIGTERM');
  if (!KEEP) { try { rmSync(base, { recursive: true, force: true }); } catch { /* best effort */ } }
}
console.log(`\ne2e-navigation: ${passed} passed, ${failed} failed${failures.length ? ' — ' + failures.join(' · ') : ''}`);
process.exit(failed ? 1 : 0);
