#!/usr/bin/env node
/**
 * test-tray-shell.js — OFFLINE. The widget's shell, rebuilt for v4.19.0 (CONTRACT-v4190 §13):
 *   §1 the icon's pixels: a ring, and a dot only in its centre
 *   §2 backgroundMode: off by default, and every change between modes
 *   §3 the settings watch, the only file watch left
 *   §4 when the widget reads: on a press, with a wait, and on news from a tick
 *   §5 the signal (src/brain/widget-signal.js)
 *   §6 main.js, by source scan (Electron cannot run here: weak, and said so)
 */
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0, failed = 0;
function ok(cond, label, extra) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); }
}
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, { got: a, want: b });
const section = (t) => console.log(`\n${t}`);
const icon = await import('../desktop/lib/tray-icon.js');
const mode = await import('../desktop/lib/background-mode.js');
const W = await import('../desktop/lib/state-watch.js');
const R = await import('../desktop/lib/tray-reader.js');
const S = await import('../src/brain/widget-signal.js');

section('§1 the icon: decoded back out of its own PNG bytes');
//
// Not "a file exists". The encoder's output is inflated and walked here, so the
// assertions are about actual pixels.
{
  function decodeGrayAlpha(buf) {
    for (let i = 0; i < icon.PNG_SIGNATURE.length; i++) {
      if (buf[i] !== icon.PNG_SIGNATURE[i]) throw new Error('bad signature');
    }
    let p = 8;
    let width = 0, height = 0, depth = 0, colorType = -1;
    const idat = [];
    while (p < buf.length) {
      const len = buf.readUInt32BE(p);
      const type = buf.toString('ascii', p + 4, p + 8);
      const data = buf.subarray(p + 8, p + 8 + len);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0); height = data.readUInt32BE(4);
        depth = data[8]; colorType = data[9];
      } else if (type === 'IDAT') idat.push(data);
      p += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const grey = [], alpha = [];
    let q = 0;
    for (let y = 0; y < height; y++) {
      if (raw[q++] !== 0) throw new Error('unexpected filter byte');
      const gr = [], al = [];
      for (let x = 0; x < width; x++) { gr.push(raw[q++]); al.push(raw[q++]); }
      grey.push(gr); alpha.push(al);
    }
    return { width, height, depth, colorType, grey, alpha };
  }

  const idle = icon.trayIconPngs('idle');
  const live = icon.trayIconPngs('needs');
  const d1 = decodeGrayAlpha(idle.scale1);
  const d2 = decodeGrayAlpha(idle.scale2);
  const l1 = decodeGrayAlpha(live.scale1);

  eq([d1.width, d1.height], [18, 18], '1x is 18x18 points — the conventional menu bar extra size');
  eq([d2.width, d2.height], [36, 36], 'a 2x representation exists and is exactly double');
  eq([d1.depth, d1.colorType], [8, 4], 'colour type 4 = greyscale + alpha, 8 bits each');
  ok(d1.grey.every((row) => row.every((v) => v === 0)),
    'EVERY grey value is 0 — a template image carries all its information in alpha, and macOS tints it for the current menu bar');

  // The mark is actually a ring: transparent at the very centre when idle.
  eq(d1.alpha[9][9], 0, 'the idle glyph is HOLLOW at its centre');
  ok(l1.alpha[9][9] > 200, 'the dotted glyph is FILLED at its centre');
  ok(d1.alpha[9][2] > 200, 'and both have ink on the ring itself');
  eq(d1.alpha[0][0], 0, 'the corners are transparent — the mark is a circle, not a square');

  // The two states must differ ONLY in the middle: a dotted glyph that also
  // changed the ring would read as a different icon rather than a state.
  let ringDiff = 0, centreDiff = 0;
  for (let y = 0; y < 18; y++) {
    for (let x = 0; x < 18; x++) {
      if (d1.alpha[y][x] === l1.alpha[y][x]) continue;
      const dx = x + 0.5 - 9, dy = y + 0.5 - 9;
      if (Math.hypot(dx, dy) < 5) centreDiff++; else ringDiff++;
    }
  }
  ok(centreDiff > 20, `the two states differ in the centre (${centreDiff} pixels)`);
  eq(ringDiff, 0, 'and NOWHERE else — the dot is a state of one icon, not a second icon');

  // Both scale representations must be the same drawing.
  eq(decodeGrayAlpha(live.scale2).alpha[18][18] > 200, true, 'the 2x dotted glyph is filled at its own centre too');

  ok(idle.scale1.length < 1024 && idle.scale2.length < 2048,
    `the generated images are tiny (${idle.scale1.length} / ${idle.scale2.length} bytes) — nothing is being shipped or cached`);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 backgroundMode: the fail-safe default and the 3x3 transition matrix');
{
  eq(mode.DEFAULT_BACKGROUND_MODE, 'window', 'the default is window — no menu bar icon');
  for (const junk of [undefined, null, '', 'TRAY-ONLY?', 'on', true, 0, {}, [], 'menubar']) {
    eq(mode.resolveBackgroundMode(junk), 'window',
      `an unrecognised value (${JSON.stringify(junk) ?? String(junk)}) resolves to window, never to tray`);
  }
  eq(mode.resolveBackgroundMode('  Tray  '), 'tray', 'a recognised value survives trimming and case');
  eq(mode.resolveBackgroundMode({ backgroundMode: 'tray-only' }), 'tray-only',
    'a whole config object is accepted, so the caller cannot mis-shape it');

  eq(mode.resolveTrayPlan('window').tray, false, 'window mode creates no tray');
  eq(mode.resolveTrayPlan('tray').tray, true, 'tray mode creates one');
  const only = mode.resolveTrayPlan('tray-only');
  eq(only.tray, true, 'tray-only creates one too');
  eq(only.hideDock, false, 'but it does NOT hide the Dock icon');
  eq(only.hedged, true, 'and it says so — HELD BACK, not silently ignored');
  ok(/not implemented/i.test(only.reason), 'with a reason a caller can show');
  eq(mode.DOCK_HIDING_IMPLEMENTED, false,
    'the untested accessory->regular transition is not shipped, and the flag says which half was done');

  // THE 3x3 MATRIX, and idempotence is the property that matters: an atomic
  // config write is a create plus a rename, so the watch fires more than once
  // per save. A same-mode "transition" must do NOTHING, or one Settings click
  // destroys and recreates the icon — which on macOS moves it in the bar.
  for (const m of mode.BACKGROUND_MODES) {
    const p = mode.planModeTransition(m, m);
    eq([p.changed, p.createTray, p.destroyTray], [false, false, false],
      `${m} -> ${m} is a no-op`);
  }
  const on = mode.planModeTransition('window', 'tray');
  eq([on.createTray, on.destroyTray], [true, false], 'window -> tray creates the tray');
  const off = mode.planModeTransition('tray', 'window');
  eq([off.destroyTray, off.revealWindow], [true, true],
    'tray -> window destroys it and reveals the window so nobody is left with no visible app');
  const across = mode.planModeTransition('tray', 'tray-only');
  eq([across.createTray, across.destroyTray], [false, false],
    'tray -> tray-only does NOT churn the icon — both want a tray, and destroying it would move it in the menu bar for nothing');
  eq(across.changed, true, 'though the mode itself did change');
}

section('§3 the settings watch');
{
  const timers = new Map(); let n = 0, listener = null, opts = null, closed = 0, changes = 0;
  const w = W.createConfigWatcher({
    dir: '/ud', basename: '.curator-config.json', onChange: () => { changes++; },
    watch: (_d, o, fn) => { opts = o; listener = fn; return { on() {}, close() { closed++; } }; },
    setTimeout: (fn) => { timers.set(++n, fn); return n; }, clearTimeout: (id) => timers.delete(id),
  });
  const run = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  w.start(); w.start();
  ok(opts.recursive === false, 'one folder, not its tree');
  for (const f of ['.curator-config.json', '.curator-config.json', '.tmp-x', 'other.json', null]) listener('rename', f);
  ok(timers.size === 1, 'several events of one save become one');
  run(); ok(changes === 1, '…and one look at the setting');
  listener('rename', '.curator-config.json'); w.stop(); run();
  ok(changes === 1 && closed === 1, 'stopped: nothing fires later');
  let threw = false;
  try { W.createConfigWatcher({ dir: '/no', basename: 'x', onChange() {}, watch: () => { throw new Error('ENOENT'); } }).start(); } catch { threw = true; }
  ok(!threw, 'a folder that cannot be watched never stops the app');
  eq(Object.keys(W).sort(), ['DEBOUNCE_MS', 'createConfigWatcher', 'isConfigEvent'], 'nothing that watches project files is left');
}

section('§4 when the widget reads');
{
  const later = () => { let go; const p = new Promise((res) => { go = res; }); return { p, go }; };
  const turn = () => new Promise((res) => setImmediate(res));
  let d = later(), reads = 0; const painted = [];
  const reader = R.createGlanceReader({ read: () => { reads++; return d.p; }, onReading: (r) => painted.push(r.n) });
  const shown = []; let timer = null, waited = null;
  const open = R.createMenuOpener({ reader, show: (r, fresh) => shown.push([r && r.n, fresh]), setTimer: (fn, ms) => { timer = fn; waited = ms; return 1; }, clearTimer: () => { timer = null; } });
  await turn(); ok(reads === 0, 'made, and nothing is read before the first press');
  let o = open(); await turn();
  ok(reads === 1 && waited === R.FIRST_WAIT_MS && shown.length === 0, 'the first press reads, and waits longer: there is nothing to show yet');
  ok(await open() === false && reads === 1, 'a second press meanwhile starts nothing');
  d.go({ ok: true, n: 1 }); await o;
  ok(JSON.stringify(shown) === '[[1,true]]' && painted.join() === '1' && timer === null, 'the fresh reading is shown, the icon painted, the timer cleared', shown);
  d = later(); o = open(); await turn();
  ok(waited === 300, 'from then on 300 ms at most');
  timer(); await o;
  ok(JSON.stringify(shown[1]) === '[1,false]', '★ a slow reading: the last one is shown, marked as not fresh', shown);
  d.go({ ok: true, n: 2 }); await turn(); await turn();
  ok(painted.join() === '1,2' && shown.length === 2, 'it still reaches the icon, and does not open the menu again');
  d = later(); o = open(); d.go(Promise.reject(new Error('x'))); await o;
  ok(JSON.stringify(shown[2]) === '[2,false]', 'a reading that fails keeps the last one, not fresh');
  d = later(); const last = reader.refresh(); reader.stop(); d.go({ ok: true, n: 9 }); await last;
  ok(painted.join() === '1,2' && reader.last() === null && await reader.refresh() === null, 'switched off: a late answer paints nothing, and nothing is read any more');

  const seen = {};
  const quiet = { lane: { outcome: 'nothing', received: { fetched: [], dropped: [] } }, team: { changed: [], repos: [{ sent: false, reason: null }] } };
  ok(R.tickBroughtNews(quiet, seen) === false && R.tickBroughtNews(quiet, seen) === false, '★ a quiet tick costs no reading');
  ok(R.tickBroughtNews({ lane: null, team: null }, {}) === false && R.tickBroughtNews(null, {}) === false, 'lane off, no Team project: none');
  ok(R.tickBroughtNews({ ...quiet, lane: { outcome: 'received', received: { fetched: ['m'], dropped: [] } } }, seen), 'another computer\'s save arrived');
  ok(R.tickBroughtNews({ ...quiet, lane: { outcome: 'sent', sent: { outcome: 'sent' } } }, seen), 'a save of this computer went out');
  ok(R.tickBroughtNews({ ...quiet, team: { changed: [{ domain: 'd', project: 'p' }], repos: [] } }, seen), 'a person\'s change arrived');
  R.tickBroughtNews(quiet, seen);
  const bad = { ...quiet, lane: { outcome: 'failed', code: 'lane-offline' } };
  ok(R.tickBroughtNews(bad, seen) && !R.tickBroughtNews(bad, seen) && R.tickBroughtNews(quiet, seen), 'the lane stopped: once, and once when it works again');
  const own = (x) => ({ ...quiet, lane: { ...quiet.lane, own: x } });
  R.tickBroughtNews(own('a'), seen);
  ok(R.tickBroughtNews(own('b'), seen) && !R.tickBroughtNews(own('b'), seen), 'a save the agent\'s own process already sent is noticed by this computer\'s own mark');
}

section('§5 the signal');
{
  S.widgetSignal('home');
  const got = []; S.onWidgetSignal((k, x) => { got.push([k, x]); throw new Error('widget'); });
  S.widgetSignal('travel', { lane: null }); S.onWidgetSignal(() => Promise.reject(new Error('later'))); S.widgetSignal('home');
  await new Promise((res) => setImmediate(res));
  ok(got.length === 1 && got[0][0] === 'travel', 'one listener; its fault never reaches the caller; with none it is nothing');
  S.onWidgetSignal(null);
}

section('§6 main.js — SOURCE SCAN, weak by nature');
{
  const src = read('desktop/main.js').replace(/^[ \t]*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tray = src.slice(src.indexOf('async function resolveWidgetSource'), src.indexOf('function applyBackgroundMode'));
  ok(tray.length > 3000, 'CONTROL: the widget\'s part was found');
  ok(!/setInterval|setTimeout|fsWatch|fetch\(|clipboard|showItemInFolder/.test(tray), '★ no timer, no file watch, no request, no clipboard, no files');
  ok(/load\('brain', 'glance\.js'\)/.test(tray) && !/tray-summary|working-state/.test(src), 'one source: glance.js');
  ok(/img\.setTemplateImage\(true\)/.test(tray), 'the Mac\'s icon is a template image');
  ok(/onWidgetSignal\(onWidgetEvent\)/.test(tray) && /onWidgetSignal\(null\)/.test(tray), 'it listens while it is on, and stops when it is off');
  for (const f of ['pulse-strip', 'menu-bars', 'menu-dots', 'resume-prompt', 'tray-model', 'tray-remote', 'tray-menu-win']) if (existsSync(path.join(ROOT, 'desktop/lib', f + '.js'))) ok(false, f + ' is gone');
}

console.log(`\n${failed ? '✗' : '✓'} test-tray-shell: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
