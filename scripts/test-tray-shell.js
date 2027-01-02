#!/usr/bin/env node
/**
 * test-tray-shell.js — OFFLINE. The widget's shell, rebuilt for v4.19.0 (CONTRACT-v4190 §13):
 *   §1 the icon's pixels: four states (idle, work, needs, both) at 1x and 2x
 *   §2 backgroundMode: off by default, and every change between modes
 *   §3 the settings watch, and the usage log on the same watch
 *   §4 when the widget reads: on a press, with a wait, on news from a tick, and work expiry
 *   §5 the signal (src/brain/widget-signal.js)
 *   §6 main.js, by source scan (Electron cannot run here: weak, and said so)
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, appendFileSync, renameSync, rmSync } from 'node:fs';
import { open as fsOpen } from 'node:fs/promises';
import os from 'node:os';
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
const G = await import('../desktop/lib/tray-glance.js');
const T = await import('../desktop/lib/call-tail.js');
const S = await import('../src/brain/widget-signal.js');
const U = await import('../src/brain/mcp-usage.js');
const words = await import('../src/public/next/shared/words.js');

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

  const states = ['idle', 'work', 'needs', 'both'];
  const pngs = Object.fromEntries(states.map((s) => [s, icon.trayIconPngs(s)]));
  const d1 = Object.fromEntries(states.map((s) => [s, decodeGrayAlpha(pngs[s].scale1)]));
  const d2 = Object.fromEntries(states.map((s) => [s, decodeGrayAlpha(pngs[s].scale2)]));

  for (const s of states) {
    eq(pngs[s].state, s, `${s}: trayIconPngs returns state "${s}"`);
    eq([d1[s].width, d1[s].height], [18, 18], `${s}: 1x is 18x18 points`);
    eq([d2[s].width, d2[s].height], [36, 36], `${s}: 2x is 36x36 pixels`);
    eq([d1[s].depth, d1[s].colorType], [8, 4], `${s}: colour type 4 = greyscale + alpha, 8 bits each`);
    ok(d1[s].grey.every((row) => row.every((v) => v === 0)),
      `${s}: EVERY grey value is 0 — template image carries all information in alpha`);
    eq(d1[s].alpha[0][0], 0, `${s}: top-left corner is transparent`);
    ok(d1[s].alpha[9][3] > 200 && d2[s].alpha[18][6] > 200, `${s}: has ink on the ring itself (1x and 2x)`);
  }
  eq(icon.trayIconPngs('weird').state, 'idle', 'unknown state normalises to idle');
  eq(icon.trayIconPngs(null).scale1.equals(pngs.idle.scale1), true, 'null state produces idle bytes');
  eq(new Set(states.map((s) => pngs[s].scale1.toString('base64'))).size, 4, 'all four 1x glyphs are distinct');
  eq(new Set(states.map((s) => pngs[s].scale2.toString('base64'))).size, 4, 'all four 2x glyphs are distinct');

  // Middle dot: filled ONLY in work and both (1x centre [9][9], 2x centre [18][18]).
  eq([d1.idle.alpha[9][9], d1.needs.alpha[9][9]], [0, 0], '1x: idle and needs are HOLLOW at the centre');
  ok(d1.work.alpha[9][9] > 200 && d1.both.alpha[9][9] > 200, '1x: work and both are FILLED at the centre');
  eq([d2.idle.alpha[18][18], d2.needs.alpha[18][18]], [0, 0], '2x: idle and needs are HOLLOW at the centre');
  ok(d2.work.alpha[18][18] > 200 && d2.both.alpha[18][18] > 200, '2x: work and both are FILLED at the centre');

  // Corner dot: centre (0.79n, 0.21n) — 1x [3][14], 2x [7][28] — filled ONLY in needs and both.
  eq([d1.idle.alpha[3][14], d1.work.alpha[3][14]], [0, 0], '1x: idle and work have no corner dot');
  ok(d1.needs.alpha[3][14] > 200 && d1.both.alpha[3][14] > 200, '1x: needs and both draw the corner dot');
  eq([d2.idle.alpha[7][28], d2.work.alpha[7][28]], [0, 0], '2x: idle and work have no corner dot');
  ok(d2.needs.alpha[7][28] > 200 && d2.both.alpha[7][28] > 200, '2x: needs and both draw the corner dot');

  // Transparent gap ring around the corner dot where the ring would otherwise be:
  // 1x pixel (10, 3) and 2x pixels (21, 7) & (28, 14) lie on the ring in idle/work and inside the gap in needs/both.
  ok(d1.idle.alpha[3][10] > 200 && d1.work.alpha[3][10] > 200, '1x: ring is solid at (10, 3) in idle and work');
  eq([d1.needs.alpha[3][10], d1.both.alpha[3][10]], [0, 0], '1x: gap cuts the ring to alpha 0 at (10, 3) in needs and both');
  ok(d2.idle.alpha[7][21] > 200 && d2.idle.alpha[14][28] > 200, '2x: ring is solid at (21, 7) and (28, 14) in idle');
  ok(d2.work.alpha[7][21] > 200 && d2.work.alpha[14][28] > 200, '2x: ring is solid at (21, 7) and (28, 14) in work');
  eq([d2.needs.alpha[7][21], d2.needs.alpha[14][28], d2.both.alpha[7][21], d2.both.alpha[14][28]], [0, 0, 0, 0],
    '2x: transparent gap ring cuts the ring to alpha 0 on both sides of the corner dot in needs and both');

  // Middle dot changes ONLY the centre; corner dot+gap changes ONLY the corner cutout region.
  const diffOutside = (a, b, pred) => {
    let inside = 0, outside = 0;
    for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) {
      if (a.alpha[y][x] === b.alpha[y][x]) continue;
      if (pred(x + 0.5, y + 0.5)) inside++; else outside++;
    }
    return { inside, outside };
  };
  const inMid = (x, y) => Math.hypot(x - 9, y - 9) <= 18 * 0.15 + 1;
  const inCorner = (x, y) => Math.hypot(x - 18 * 0.79, y - 18 * 0.21) <= 18 * 0.24 + 1;
  const iw = diffOutside(d1.idle, d1.work, inMid);
  ok(iw.inside > 10 && iw.outside === 0, `idle vs work differs only in the middle dot (${iw.inside} px)`);
  const nb = diffOutside(d1.needs, d1.both, inMid);
  ok(nb.inside > 10 && nb.outside === 0, `needs vs both differs only in the middle dot (${nb.inside} px)`);
  const in_ = diffOutside(d1.idle, d1.needs, inCorner);
  ok(in_.inside > 10 && in_.outside === 0, `idle vs needs differs only in the corner dot + gap (${in_.inside} px)`);
  const wb = diffOutside(d1.work, d1.both, inCorner);
  ok(wb.inside > 10 && wb.outside === 0, `work vs both differs only in the corner dot + gap (${wb.inside} px)`);

  ok(pngs.idle.scale1.length < 1024 && pngs.idle.scale2.length < 2048,
    `the generated images are tiny (${pngs.idle.scale1.length} / ${pngs.idle.scale2.length} bytes) — nothing is being shipped or cached`);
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

section('§3 the settings watch (and the usage log on the same watch)');
{
  const timers = new Map(); let n = 0, listener = null, opts = null, watchCalls = 0, closed = 0, changes = 0, usageChanges = 0;
  const w = W.createConfigWatcher({
    dir: '/ud', basename: '.curator-config.json', onChange: () => { changes++; },
    usageBasename: '.mcp-usage.jsonl', onUsageChange: () => { usageChanges++; },
    watch: (_d, o, fn) => { watchCalls++; opts = o; listener = fn; return { on() {}, close() { closed++; } }; },
    setTimeout: (fn) => { timers.set(++n, fn); return n; }, clearTimeout: (id) => timers.delete(id),
  });
  const run = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  w.start(); w.start();
  ok(watchCalls === 1 && opts.recursive === false, 'one fs.watch only, one folder, not its tree');
  for (const f of ['.curator-config.json', '.curator-config.json', '.tmp-x', 'other.json', '.mcp-usage.jsonl.1', '.tmp-.mcp-usage.jsonl', null]) listener('rename', f);
  ok(timers.size === 1, 'several config events become one; temp files and rotated usage log call nothing');
  run(); ok(changes === 1 && usageChanges === 0, '…and only the config handler ran');
  for (const f of ['.mcp-usage.jsonl', '.mcp-usage.jsonl', '.tmp-usage']) listener('change', f);
  ok(timers.size === 1, 'several usage log events coalesce into one');
  run(); ok(changes === 1 && usageChanges === 1, '…and only the usage handler ran');
  // Separate debounce state: both files changing in the same window fire both handlers.
  listener('rename', '.curator-config.json');
  listener('change', '.mcp-usage.jsonl');
  ok(timers.size === 2, '★ separate debounce state: config and usage do not swallow each other');
  run(); ok(changes === 2 && usageChanges === 2, 'both handlers fired');
  listener('rename', '.curator-config.json');
  listener('change', '.mcp-usage.jsonl');
  w.stop(); run();
  ok(changes === 2 && usageChanges === 2 && closed === 1, 'stopped: neither config nor usage fires later');
  let threw = false;
  try { W.createConfigWatcher({ dir: '/no', basename: 'x', onChange() {}, watch: () => { throw new Error('ENOENT'); } }).start(); } catch { threw = true; }
  ok(!threw, 'a folder that cannot be watched never stops the app');
  eq(Object.keys(W).sort(), ['DEBOUNCE_MS', 'createConfigWatcher', 'isConfigEvent'], 'nothing that watches project files is left');

  // Coalescing without starving: events every 50 ms for 3 s → handler runs about 20 times (not 0, not 60).
  {
    let t = 0, uRuns = 0, cRuns = 0, uListener = null;
    const sched = [];
    const setT = (fn, ms) => { const h = { at: t + ms, fn }; sched.push(h); return h; };
    const clearT = (h) => { const i = sched.indexOf(h); if (i >= 0) sched.splice(i, 1); };
    const fireDue = () => {
      for (const h of [...sched]) if (h.at <= t) { const i = sched.indexOf(h); if (i >= 0) { sched.splice(i, 1); h.fn(); } }
    };
    const w2 = W.createConfigWatcher({
      dir: '/ud', basename: '.curator-config.json', onChange: () => { cRuns++; },
      usageBasename: '.mcp-usage.jsonl', onUsageChange: () => { uRuns++; },
      watch: (_d, _o, fn) => { uListener = fn; return { on() {}, close() {} }; },
      setTimeout: setT, clearTimeout: clearT,
    });
    w2.start();
    for (let step = 0; step < 60; step++) {
      uListener('change', '.mcp-usage.jsonl');
      t += 50;
      fireDue();
    }
    ok(uRuns >= 18 && uRuns <= 22, `★ usage log coalesces without starving: 60 events over 3 s ran handler ${uRuns} times (about 20, not 0, not 60)`, uRuns);
    for (let step = 0; step < 20; step++) {
      uListener('rename', '.curator-config.json');
      t += 50;
      fireDue();
    }
    ok(cRuns === 0, 'settings file keeps trailing debounce while events keep arriving', cRuns);
    t += W.DEBOUNCE_MS;
    fireDue();
    ok(cRuns === 1, '…and fires once after the last settings event', cRuns);
    w2.stop();
  }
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
  const own = (x) => ({ ...quiet, own: x });
  R.tickBroughtNews(own('a'), seen);
  ok(R.tickBroughtNews(own('b'), seen) && !R.tickBroughtNews(own('b'), seen), 'a save the agent\'s own process already sent is noticed by this computer\'s own mark');
}

section('§4b news: at most one reading in 30 seconds, and the last one always happens');
{
  const turn = () => new Promise((res) => setImmediate(res));
  let t = 0, reads = 0; const timers = [];
  const tick = async (ms) => { t += ms; for (const x of [...timers]) if (x.at <= t) { timers.splice(timers.indexOf(x), 1); x.fn(); } await turn(); await turn(); };
  const reader = R.createGlanceReader({ read: async () => { reads++; return { ok: true, n: reads }; }, now: () => t, setTimer: (fn, ms) => { const x = { at: t + ms, fn }; timers.push(x); return x; }, clearTimer: (x) => { const i = timers.indexOf(x); if (i >= 0) timers.splice(i, 1); } });
  reader.news(); await tick(0);
  ok(reads === 1 && timers.length === 0, 'the first news is read at once, and leaves no timer');
  for (let i = 0; i < 20; i++) { reader.news(); await tick(1000); }
  ok(reads === 1 && timers.length === 1, '★ twenty more in twenty seconds: none yet, one timer');
  await tick(10000);
  ok(reads === 2 && timers.length === 0, '★ …and exactly one when the 30 seconds are over');
  await tick(600000); ok(reads === 2, 'nothing new: nothing read, for ever');
  reader.news(); await tick(0); await tick(5000); reader.news(); await reader.refresh(); await tick(60000);
  ok(reads === 4, 'a press in between reads everything up to then: the waiting one is dropped', reads);
  reader.news(); await tick(0); reader.news(); const had = timers.length; reader.stop(); const left = timers.length; await tick(60000);
  ok(had === 1 && left === 0 && reads === 5, '★ switched off: the waiting reading never happens', reads);
  reader.news(); await tick(60000); ok(reads === 5, 'and news is nothing while the widget is off');
}

section('§4b2 a press of the person is read at once');
{
  const turn = () => new Promise((res) => setImmediate(res));
  let t = 0, reads = 0; const timers = []; let hold = null;
  const reader = R.createGlanceReader({ read: async () => { reads++; if (hold) await hold; return { ok: true, n: reads }; }, now: () => t, setTimer: (fn, ms) => { const x = { at: t + ms, fn }; timers.push(x); return x; }, clearTimer: (x) => { const i = timers.indexOf(x); if (i >= 0) timers.splice(i, 1); } });
  reader.news(); await turn(); await turn();
  reader.news();
  ok(reads === 1 && timers.length === 1, 'control: news a moment later waits');
  if (!reader.press) ok(false, '★ the reader knows a press');
  else {
    reader.press(); await turn(); await turn();
    ok(reads === 2 && timers.length === 0, '★ a press does not wait, and leaves no timer', [reads, timers.length]);
    let free; hold = new Promise((r) => { free = r; });
    reader.refresh(); await turn(); reader.press(); await turn();
    ok(reads === 3, 'a reading under way is not doubled');
    hold = null; free(); await turn(); await turn(); await turn();
    ok(reads === 4 && timers.length === 0, '★ …and one more follows it: that one began before the press', reads);
    reader.stop(); reader.press(); await turn();
    ok(reads === 4, 'switched off: nothing');
  }
  const needs = read('src/routes/needs.js');
  ok((needs.match(/widgetSignal\('home', \{ press: true \}\)/g) || []).length >= 2 && /res\.json\(\{ ok: true, rows: await readNeedsRows\(\)(?:, \w+)* \}\);\s*widgetSignal\('home'\);/.test(needs), '★ Not now and its end are presses; Home reading by itself is not');
}

section('§4c what an earlier reading knew is never hidden');
{
  const n = (key) => ({ key, title: key });
  const A = { ok: true, readAt: 'T1', setup: { known: true }, missing: [], needs: [n('tasks:a/b'), n('agents:a/b:0'), n('team:c')], working: [{ agent: 'Codex' }], lastWorking: null, heard: [{ name: 'Mac mini' }], connection: { state: 'ok' }, inStep: true, alone: false };
  const B = { ok: true, readAt: 'T2', setup: { known: true }, missing: ['tasks', 'working'], needs: [n('new:1')], working: [], lastWorking: null, heard: [], connection: { state: 'off' }, inStep: false, alone: true };
  const c = R.keepKnown(B, A);
  ok(c.needs.map((x) => x.key).join() === 'new:1,tasks:a/b,agents:a/b:0' && c.keptFrom === 'T1', '★ the needs of the parts that could not be read stay, with their time', c);
  ok(c.working.length === 1 && c.heard.length === 1 && c.alone === false && !c.missing.includes('working') && c.missing.length === 2, '★ so do who is working and who was heard; “Nothing needs you” stays impossible', c.missing);
  ok(!c.needs.some((x) => x.key === 'team:c'), 'a need whose own part was read and that is gone is solved');
  const d = R.keepKnown({ ...B, readAt: 'T3' }, c);
  ok(d.keptFrom === 'T1' && d.needs.some((x) => x.key === 'tasks:a/b'), 'a second failure keeps the first time, not a newer one');
  const e = R.keepKnown({ ...A, readAt: 'T4', needs: [] }, d);
  ok(e.needs.length === 0 && !e.keptFrom, 'everything read again: only what is true now');
  const answers = [A, B]; const painted = []; const reader = R.createGlanceReader({ read: async () => answers.shift(), onReading: (r) => painted.push(r.needs.length) });
  await reader.refresh(); await reader.refresh();
  ok(painted.join() === '3,3' && reader.last().keptFrom === 'T1', '★ through the reader: the icon and the lines get the kept needs');
  ok(R.keepKnown({ ...B, missing: [], setup: { known: false } }, A).needs.some((x) => x.key === 'agents:a/b:0'), 'the projects\' check not known any more: the same');
}

section('§4d expiry: one unref\'d timeout puts the middle dot out');
{
  let t = Date.parse('2026-12-30T12:00:00Z');
  let unrefCalls = 0, cleared = 0, repaints = 0;
  const timers = [];
  const setTimer = (fn, ms) => {
    const h = { at: t + ms, ms, fn, unref() { unrefCalls++; } };
    timers.push(h);
    return h;
  };
  const clearTimer = (h) => {
    const i = timers.indexOf(h);
    if (i >= 0) { timers.splice(i, 1); cleared++; }
  };
  const fireDue = () => {
    for (const h of [...timers]) if (h.at <= t) { const i = timers.indexOf(h); if (i >= 0) { timers.splice(i, 1); h.fn(); } }
  };
  let lastCallAt = null;
  let shownState = null;
  let expiry;
  const paint = () => {
    repaints++;
    const d = G.dotOf(null, words, t, lastCallAt);
    shownState = d.state;
    expiry.arm(G.callLitUntil(lastCallAt, t));
  };
  expiry = R.createWorkExpiry({ now: () => t, setTimer, clearTimer, onExpire: paint });
  ok(expiry.armed() === false && timers.length === 0, 'starts with no timer armed');
  eq(R.WORK_EXPIRY_PAD_MS, 100, 'WORK_EXPIRY_PAD_MS is 100 ms');

  // Call at t0 → lit, one unref'd timer for 30 s + pad.
  const t0 = t;
  lastCallAt = t0;
  paint();
  ok(shownState === 'work' && expiry.armed() === true && timers.length === 1 && unrefCalls === 1,
    '★ call lights the dot and creates one unref\'d timer');
  eq(timers[0].ms, G.CALL_LIT_MS + R.WORK_EXPIRY_PAD_MS, 'scheduled for call + 30 s + 100 ms');

  // Second call at 20 s → out at 50 s, exactly one timer at every moment.
  t = t0 + 20000;
  fireDue();
  lastCallAt = t;
  paint();
  ok(shownState === 'work' && timers.length === 1 && cleared === 1,
    '★ second call at 20 s replaces the earlier timer (exactly one timer at every moment)');
  eq(timers[0].at, t0 + 50000 + R.WORK_EXPIRY_PAD_MS, 'expiry moved to 50 s + pad');

  t = t0 + 35000;
  fireDue();
  ok(shownState === 'work' && timers.length === 1, 'still lit at 35 s');

  t = t0 + 50000 + R.WORK_EXPIRY_PAD_MS;
  const beforeExpire = repaints;
  fireDue();
  ok(repaints === beforeExpire + 1 && shownState === 'idle' && timers.length === 0 && expiry.armed() === false,
    '★ at 50 s: repaints once to idle and leaves no timer');

  // Sleep: clock jumps 1 h without timers firing; paint on resume → idle.
  lastCallAt = t;
  paint();
  ok(shownState === 'work' && timers.length === 1, 'lit before sleep');
  t += 3600000;
  paint();
  ok(shownState === 'idle' && timers.length === 0 && expiry.armed() === false,
    '★ sleep: clock jumps 1 h without timers, paint → idle and clears timer');

  // Clearing when not at work removes an armed timer.
  expiry.arm(t + 60000);
  ok(timers.length === 1, 're-armed for clear check');
  expiry.arm(null);
  ok(timers.length === 0 && expiry.armed() === false, 'arm(null) clears the timer when state is not at work');
  // stop() clears any armed timer and refuses future arming.
  expiry.arm(t + 60000);
  ok(timers.length === 1, 're-armed for stop check');
  expiry.stop();
  ok(timers.length === 0 && expiry.armed() === false, '★ stop() clears the timer');
  ok(expiry.arm(t + 60000) === false && timers.length === 0, 'stopped expiry never arms another timer');
}

section('§4e call-tail: real usage log files');
{
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cur-call-tail-'));
  try {
    const f = path.join(dir, '.mcp-usage.jsonl');
    const runTail = async (file, opts = {}) => {
      const calls = [];
      const tail = T.createCallTail({ file, onCall: (at) => calls.push(at), ...opts });
      await tail.check();
      tail.stop();
      return calls;
    };
    const t1 = '2026-12-30T12:00:01.000Z';
    const t2 = '2026-12-30T12:00:02.000Z';
    const t3 = '2026-12-30T12:00:03.000Z';
    const t4 = '2026-12-30T12:00:04.000Z';
    const t5 = '2026-12-30T12:00:05.000Z';
    const t6 = '2026-12-30T12:00:06.000Z';
    const t7 = '2026-12-30T12:00:07.000Z';
    const t8 = '2026-12-30T12:00:08.000Z';

    writeFileSync(f, U.buildUsageLine({ tool: 'get_project_context', ok: true, refused: false }, t1) + '\n');
    eq(await runTail(f), [Date.parse(t1)], 'a read call is found');

    writeFileSync(f, U.buildUsageLine({ tool: 'save_working_state', ok: true, refused: false }, t2) + '\n');
    eq(await runTail(f), [Date.parse(t2)], 'a save call is found');

    writeFileSync(f, U.buildSessionLine({ client: 'claude-desktop' }, t1) + '\n' + U.buildUsageLine({ tool: 'get_node', ok: true }, t3) + '\n');
    eq(await runTail(f), [Date.parse(t3)], 'session line for claude-desktop then a call → the call');

    writeFileSync(f, U.buildSessionLine({ client: 'mystery-client-xyz' }, t1) + '\n' + U.buildUsageLine({ tool: 'search_wiki', ok: true }, t4) + '\n');
    eq(await runTail(f), [Date.parse(t4)], 'unknown client session line then a call → the call');

    writeFileSync(f, U.buildSessionLine({ client: 'claude-code' }, t1) + '\n');
    eq(await runTail(f), [], 'session line only → nothing');

    writeFileSync(f, U.buildUsageLine({ tool: 'save_working_state', ok: true, refused: true }, t1) + '\n');
    eq(await runTail(f), [], 'refused call → nothing');

    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: false, refused: false }, t1) + '\n');
    eq(await runTail(f), [], 'failed call (ok: false) → nothing');

    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true, via: 'self-test' }, t1) + '\n');
    eq(await runTail(f), [], 'self-test call → nothing');

    writeFileSync(f, [
      U.buildUsageLine({ tool: 'get_node', ok: true }, t2),
      U.buildSessionLine({ client: 'codex' }, t3),
      U.buildUsageLine({ tool: 'save_working_state', ok: true, refused: true }, t4),
    ].join('\n') + '\n');
    eq(await runTail(f), [Date.parse(t2)], '★ call followed by session and refused lines → the call');

    const fullNext = U.buildUsageLine({ tool: 'get_index', ok: true }, t5);
    const half = Math.floor(fullNext.length / 2);
    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true }, t2) + '\n' + fullNext.slice(0, half));
    eq(await runTail(f), [Date.parse(t2)], '★ half-written last line → returns the call before it');
    appendFileSync(f, fullNext.slice(half));
    eq(await runTail(f), [Date.parse(t5)], '★ finished last line (no trailing newline) → returns it');

    let threw = false;
    let missingCalls = null;
    try { missingCalls = await runTail(path.join(dir, 'does-not-exist.jsonl')); } catch { threw = true; }
    ok(!threw && Array.isArray(missingCalls) && missingCalls.length === 0, 'missing file → nothing and no throw');

    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true }, t1) + '\n');
    renameSync(f, f + '.1');
    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true }, t6) + '\n');
    eq(await runTail(f), [Date.parse(t6)], '★ rotated (renamed to .1 + new file) → finds the new call');

    const bigFile = path.join(dir, 'big.jsonl');
    writeFileSync(bigFile, 'x'.repeat(5 * 1024 * 1024) + '\n' + U.buildUsageLine({ tool: 'get_node', ok: true }, t7) + '\n');
    let askedBytes = 0;
    const countingOpen = async (p, flags) => {
      const fh = await fsOpen(p, flags);
      return {
        stat: () => fh.stat(),
        read: (buf, off, len, pos) => { askedBytes += len; return fh.read(buf, off, len, pos); },
        close: () => fh.close(),
      };
    };
    const bigCalls = await runTail(bigFile, { open: countingOpen });
    ok(bigCalls.length === 1 && bigCalls[0] === Date.parse(t7) && askedBytes > 0 && askedBytes <= T.TAIL_BYTES,
      `★ 5 MB file: found newest call and asked for ${askedBytes} bytes (<= ${T.TAIL_BYTES})`, { bigCalls, askedBytes });

    writeFileSync(f, [
      U.buildUsageLine({ tool: 'get_node', ok: true }, t8),
      U.buildUsageLine({ tool: 'get_node', ok: true }, t3),
    ].join('\n') + '\n');
    eq(await runTail(f), [Date.parse(t3)], '★ clock set back: position wins over larger timestamp');

    let openCount = 0, releaseFirst;
    const firstGate = new Promise((r) => { releaseFirst = r; });
    const gatedOpen = async (p, flags) => {
      openCount++;
      if (openCount === 1) await firstGate;
      return fsOpen(p, flags);
    };
    const burstCalls = [];
    const burstTail = T.createCallTail({ file: f, onCall: (at) => burstCalls.push(at), open: gatedOpen });
    const ps = [];
    for (let i = 0; i < 50; i++) ps.push(burstTail.check());
    releaseFirst();
    await Promise.all(ps);
    burstTail.stop();
    ok(openCount >= 1 && openCount <= 2 && burstCalls.length >= 1,
      `★ 50 check() at once → ${openCount} reads (at most 2)`, { openCount, calls: burstCalls.length });

    // A call written while a read is under way (the file is already open and measured) is still found.
    writeFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true }, t1) + '\n');
    let opens = 0, midTail = null;
    const midCalls = [];
    const midOpen = async (p, flags) => {
      const fh = await fsOpen(p, flags);
      if (++opens > 1) return fh;
      return { stat: async () => { const st = await fh.stat(); appendFileSync(f, U.buildUsageLine({ tool: 'get_node', ok: true }, t4) + '\n'); midTail.check(); return st; }, read: (...a) => fh.read(...a), close: () => fh.close() };
    };
    midTail = T.createCallTail({ file: f, onCall: (at) => midCalls.push(at), open: midOpen });
    await midTail.check();
    eq(midCalls, [Date.parse(t1), Date.parse(t4)], '★ a call written during a read is found by the one read that follows');

    let releaseStop;
    const stopGate = new Promise((r) => { releaseStop = r; });
    const stopOpen = async (p, flags) => {
      await stopGate;
      return fsOpen(p, flags);
    };
    const afterStopCalls = [];
    const stopTail = T.createCallTail({ file: f, onCall: (at) => afterStopCalls.push(at), open: stopOpen });
    const pending = stopTail.check();
    stopTail.stop();
    releaseStop();
    await pending;
    eq(afterStopCalls, [], '★ stop() during a read → onCall is never called');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

section('§5 the signal');
{
  ok(S.widgetListens() === false, 'the widget is off: nobody listens');
  S.widgetSignal('home');
  const got = []; S.onWidgetSignal((k, x) => { got.push([k, x]); throw new Error('widget'); });
  S.widgetSignal('travel', { lane: null }); S.onWidgetSignal(() => Promise.reject(new Error('later'))); S.widgetSignal('home');
  await new Promise((res) => setImmediate(res));
  ok(got.length === 1 && got[0][0] === 'travel', 'one listener; its fault never reaches the caller; with none it is nothing');
  ok(S.widgetListens() === true, 'on: somebody does');
  S.onWidgetSignal(null);
  const server = read('src/server.js');
  ok(/widgetSignal\('travel', \{ lane, team, own \}\);\s*\}, \{ wantsOwn: widgetListens \}\)/.test(server) && server.indexOf('await settleAfterCheck((team') < server.indexOf("widgetSignal('travel'"), 'WEAK (source scan): the app\'s tick signals last, after what it brought is settled');
}

section('§6 main.js — SOURCE SCAN, weak by nature');
{
  const src = read('desktop/main.js').replace(/^[ \t]*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tray = src.slice(src.indexOf('async function resolveWidgetSource'), src.indexOf('function applyBackgroundMode'));
  ok(tray.length > 3000, 'CONTROL: the widget\'s part was found');
  ok(!/setInterval|setTimeout|fsWatch|fetch\(|clipboard|showItemInFolder/.test(tray), '★ no setInterval, no direct setTimeout, no extra file watch, no request, no clipboard, no files (the one expiry timeout lives in lib/tray-reader.js)');
  ok(/load\('brain', 'glance\.js'\)/.test(tray) && !/tray-summary|working-state/.test(src), 'one source: glance.js');
  ok(/img\.setTemplateImage\(true\)/.test(tray), 'the Mac\'s icon is a template image');
  ok(/onWidgetSignal\(onWidgetEvent\)/.test(tray) && /onWidgetSignal\(null\)/.test(tray), 'it listens while it is on, and stops when it is off');
  const startFn = tray.slice(tray.indexOf('function startTray'), tray.indexOf('function stopTray'));
  const stopFn = tray.slice(tray.indexOf('function stopTray'));
  ok(/workExpiry = createWorkExpiry\(\{ onExpire: paintTrayIcon \}\)/.test(tray) && /if \(workExpiry\) workExpiry\.arm\(callLitUntil\(lastCallAt, clock\)\);/.test(tray) && /workExpiry\.stop\(\)/.test(tray),
    'workExpiry is created in startTray, armed in paintTrayIcon with callLitUntil, and stopped in stopTray');
  ok(/dotOf\(reading, widgetSource && widgetSource\.words, clock, lastCallAt\)/.test(tray) && /onCall: \(at\) => \{ lastCallAt = at; paintTrayIcon\(\); \}/.test(startFn), '★ the icon is painted from the newest call, at once');
  ok(/callTail = createCallTail\(/.test(startFn) && /callTail\.check\(\)/.test(startFn) && /callTail\.stop\(\)/.test(stopFn) && /if \(callTail\) callTail\.check\(\)/.test(src),
    '★ callTail is created and checked in startTray, checked in onUsageChange, and stopped in stopTray');
  ok(/powerMonitor\.on\('resume', paintTrayIcon\)/.test(startFn) && /powerMonitor\.removeListener\('resume', paintTrayIcon\)/.test(stopFn) && /import \{[^}]*\bpowerMonitor\b[^}]*\} from 'electron'/.test(src),
    '★ after sleep the icon is painted again (the timeout did not run), only while the widget is on');
  ok(/data && data\.press === true\) \{ glanceReader\.press\(\); return; \}/.test(tray), '★ a press goes to the reader at once');
  ok(/getMcpUsageLogPath/.test(src) && /path\.dirname\(usageLogFile\) === dir/.test(src) && /if \(glanceReader\) glanceReader\.news\(\)/.test(src),
    'usage log shares the single config watcher when in the same folder and calls glanceReader.news() only when the widget is on');
  eq((src.match(/watch:\s*fsWatch/g) || []).length, 1, 'no second fs.watch is opened in main.js');
  {
    // The shell's own file table (desktop/README.md) must not keep the 10 minutes of v4.26.1, and names the new file.
    const table = read('desktop/README.md').split('\n').filter((l) => /^\| `lib\/(tray-|call-tail)/.test(l));
    const readerRow = table.find((l) => l.includes('`lib/tray-reader.js`')) || '';
    ok(readerRow && !/10 min/.test(readerRow) && /30 seconds/.test(readerRow) && !table.some((l) => /middle dot[^|]*10 min/.test(l)),
      'desktop/README: the file table says 30 seconds for the middle dot, not 10 minutes', readerRow.slice(0, 200));
    ok(table.some((l) => l.includes('`lib/call-tail.js`')), 'desktop/README: the file table names lib/call-tail.js');
  }
  for (const f of ['pulse-strip', 'menu-bars', 'menu-dots', 'resume-prompt', 'tray-model', 'tray-remote', 'tray-menu-win']) if (existsSync(path.join(ROOT, 'desktop/lib', f + '.js'))) ok(false, f + ' is gone');
}

console.log(`\n${failed ? '✗' : '✓'} test-tray-shell: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
