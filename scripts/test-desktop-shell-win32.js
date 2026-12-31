#!/usr/bin/env node
/**
 * test-desktop-shell-win32.js — OFFLINE suite for the Windows desktop shell
 * and its tray widget (Windows app v1, package G, 2026-11-20).
 *
 * Nobody on this project can run Windows, and Electron is not an offline
 * dependency, so every Windows decision the shell makes lives in a pure module
 * and is EXECUTED here with an injected platform:
 *
 *   §1  the AppUserModelID equals electron-builder.yml's appId
 *   §2  the single-instance words: darwin byte-identical, win32 "this PC"
 *   §3  close → hide to tray only on win32 AND only while a tray is live
 *   §4  dialog parenting: darwin unchanged, win32 only while on screen
 *   §5  how the tray is driven: darwin unchanged, win32 left=window right=menu
 *   §6  the Windows tooltip clamp (127 units)
 *   §7  the About dialog carries the About panel's facts
 *   §8  the updater gate: no darwin engine on a PC until F's adapter exists
 *   §9  background mode: `tray-only` hedged on Windows, darwin text unchanged
 *   §10 the coloured Windows tray icon, decoded with an INDEPENDENT decoder
 *   §11 the tray menu on Windows: every Mac-only field moved, no fact lost
 *   §12 the tray model's words: "this PC" on win32, darwin byte-identical
 *   §13 main.js source scan — WEAK, labelled so
 *
 * ── NOT ENFORCED — stated rather than implied away ────────────────────────
 *  - No tray icon, window, menu or dialog is created on any Windows machine.
 *    Whether `right-click` fires with no context menu set, whether
 *    `popUpContextMenu` blocks, how Windows draws `&&`, the dark/light of a
 *    Windows tray menu, and whether the icon reads on a real taskbar are on
 *    the human check list in the package report.
 *  - §13 proves lines were WRITTEN, never that they run.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DESKTOP = path.join(ROOT, 'desktop');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(actual, expected, label) {
  const good = JSON.stringify(actual) === JSON.stringify(expected);
  if (good) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`); }
}
function section(t) { console.log(`\n${t}`); }
function read(p) { return readFileSync(p, 'utf8'); }
/** Line comments first (a `//` naming a glob contains `/*`). */
function stripJsComments(src) {
  return src.replace(/^[ \t]*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

let sp, mode, winIcon, menu, appVersion, png, contrast;
try {
  sp = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'shell-platform.js')).href);
  mode = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'background-mode.js')).href);
  winIcon = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'tray-icon-win.js')).href);
  menu = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'menu.js')).href);
  appVersion = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'app-version.js')).href);
  png = await import(pathToFileURL(path.join(ROOT, 'scripts', 'visual', 'png.js')).href);
  contrast = await import(pathToFileURL(path.join(ROOT, 'scripts', 'visual', 'contrast.js')).href);
} catch (err) {
  console.log(`\n  ✗ FATAL — could not import the shell modules: ${err.message}`);
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the AppUserModelID is the appId NSIS stamps on the shortcut');
{
  const yml = read(path.join(DESKTOP, 'electron-builder.yml'));
  const m = yml.match(/^appId:\s*(\S+)\s*$/m);
  ok(!!m, 'CONTROL — electron-builder.yml declares an appId');
  eq(sp.APP_USER_MODEL_ID, m && m[1],
    'the AUMID equals the appId — Windows matches a process\'s AUMID against the shortcut\'s to show its notifications');
  eq(sp.APP_USER_MODEL_ID, 'com.talirezun.the-curator', 'and it is the value agreed with the build package');
  eq(sp.appUserModelIdFor('win32'), sp.APP_USER_MODEL_ID, 'win32 declares it');
  eq(sp.appUserModelIdFor('darwin'), null, 'darwin declares nothing — the Mac path makes no new call');
  eq(sp.appUserModelIdFor('linux'), null, 'linux declares nothing');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 the "already running" box: darwin byte-identical, win32 says PC');
{
  // The literal main.js carried before Windows, copied here by hand so the
  // module is compared against the OLD text and not against itself.
  const OLD_BODY =
    'Another copy of The Curator is already open on this Mac.\n\n' +
    'Only one copy may run at a time — two copies would write into the same ' +
    'knowledge folder at once.\n\n' +
    'Switch to the window that is already open.';
  const mac = sp.singleInstanceMessage('darwin');
  eq(mac.title, 'The Curator is already running', 'darwin title unchanged');
  eq(mac.body, OLD_BODY, 'darwin body is BYTE-IDENTICAL to the pre-Windows literal');
  const win = sp.singleInstanceMessage('win32');
  ok(win.body.includes('already open on this PC.') && !win.body.includes('Mac'),
    'win32 says "this PC" and never "Mac"');
  eq(win.body.replace('this PC', 'this Mac'), OLD_BODY, 'and differs from the Mac text in that one noun only');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 closing the window: hide to the tray ONLY on win32 with a live tray');
{
  const c = (o) => sp.closeHidesToTray(o);
  eq(c({ platform: 'win32', trayActive: true }), true, 'win32 + tray on → the X hides the window to the tray');
  eq(c({ platform: 'win32', trayActive: false }), false,
    'win32 + NO tray → the close goes through, so window-all-closed quits through the before-quit write guard');
  eq(c({ platform: 'win32', trayActive: true, quitAuthorised: true }), false,
    'win32 during an authorised quit → allowed, or Quit could never close the window');
  eq(c({ platform: 'win32', trayActive: true, sessionEnding: true }), false,
    'win32 while Windows logs off or shuts down → allowed, a hide would hold the session open');
  for (const p of ['darwin', 'linux']) {
    for (const trayActive of [true, false]) {
      eq(c({ platform: p, trayActive }), false,
        `${p}, tray ${trayActive ? 'on' : 'off'} → never (the Mac keeps its own pre-existing handler)`);
    }
  }
  eq(c({ platform: 'win32', trayActive: 'yes' }), false, 'a truthy non-boolean is not a live tray');
  eq(c(), false, 'no argument → never hides');

  // audit minor 5: win32 with NO tray asks the quit question while the window is still there.
  const q = (o) => sp.closeAsksQuitFirst(o);
  eq(q({ platform: 'win32', trayActive: false }), true,
    'win32 + NO tray → the X is turned into app.quit(), so "Quit now?" is asked BEFORE the window goes ("Keep working" keeps it)');
  eq(q({ platform: 'win32', trayActive: true }), false, 'win32 + tray → no (the tray hide applies instead)');
  eq(q({ platform: 'win32', quitAuthorised: true }), false, 'win32 during an authorised quit → the close goes through (no loop)');
  eq(q({ platform: 'win32', sessionEnding: true }), false, 'win32 while Windows logs off → the close goes through');
  for (const p of ['darwin', 'linux']) for (const trayActive of [true, false]) {
    eq(q({ platform: p, trayActive }), false, `${p}, tray ${trayActive ? 'on' : 'off'} → never (macOS keeps its own handler)`);
  }
  eq(q(), false, 'no argument → never');
  // Exactly one of the two Windows close listeners acts on any close that is not a quit/log-off.
  for (const trayActive of [true, false]) {
    const o = { platform: 'win32', trayActive };
    eq([c(o), q(o)].filter(Boolean).length, 1, `win32, tray ${trayActive ? 'on' : 'off'}: exactly one close listener acts`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3b refusing to start on incomplete Windows program files (audit M1)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const paths = await import(pathToFileURL(path.join(ROOT, 'src', 'brain', 'paths.js')).href);
  const INST = 'C:\\Users\\Ana\\AppData\\Local\\Programs\\The Curator';
  const ROOTW = INST + '\\resources\\app';
  const MARK = ROOTW + '\\.curator-bundle';
  const host = (o) => paths.__setHostForTest({ platform: 'win32', appRoot: ROOTW, env: { LOCALAPPDATA: 'C:\\Users\\Ana\\AppData\\Local' },
    homedir: 'C:\\Users\\Ana', exists: (p) => !!o.marker && p === MARK, electron: o.electron, ...(o.appRoot ? { appRoot: o.appRoot } : {}) });
  const box = () => sp.appFilesIncompleteBox(paths);
  try {
    host({ electron: true, marker: false });
    const b = box();
    ok(!!b && b.title === 'The Curator could not start' && b.body === paths.WIN32_APP_FILES_INCOMPLETE_MESSAGE,
      'the packaged app (Electron) in …\\resources\\app WITHOUT the marker → the refusal box, in paths.js\'s own words');
    ok(/your knowledge folder and settings are safe/.test(b ? b.body : '') && /run its installer/.test(b ? b.body : '') && !/\bstack\b|Error:/.test(b ? b.body : ''),
      '…which says the notes are safe and what to do, in plain words');
    let thrown = null;
    try { paths.isBundleInstall(); } catch (e) { thrown = e; }
    eq(thrown && thrown.code, 'app-files-incomplete', 'paths.js itself THROWS in that shape (covers the MCP server: the exe run as Node)');
    let thrownUD = null;
    try { paths.getUserDataDir(); } catch (e) { thrownUD = e; }
    ok(!!thrownUD, '…so no user-data path is ever resolved (the program folder is never chosen)');
    host({ electron: true, marker: true });
    eq(box(), null, 'the marker present → start normally');
    eq(paths.isBundleInstall(), true, '…as a bundle');
    host({ electron: false, marker: false });
    eq(box(), null, 'plain Node (the browser install, a checkout) in the same path → never refused');
    eq(paths.isBundleInstall(), false, '…and still repo mode, exactly as before');
    host({ electron: true, marker: false, appRoot: 'C:\\Users\\Ana\\the-curator' });
    eq(box(), null, 'Electron from a checkout (dev run) → not the program-folder shape, never refused');
    host({ electron: true, marker: false, appRoot: INST.toUpperCase() + '\\RESOURCES\\APP\\' });
    ok(box() !== null, 'the shape is matched in any case and with a trailing separator');
    host({ electron: true, marker: false, appRoot: 'C:/x/resources/app' });
    ok(box() !== null, '…and with forward slashes');
  } finally { paths.__setHostForTest(null); }
  eq(box(), null, `this host (${process.platform}): never refused`);
  eq(sp.appFilesIncompleteBox(null), null, 'no module → null (start; never invent a refusal)');
  eq(sp.appFilesIncompleteBox({ win32AppFilesIncomplete: () => { throw new Error('x'); } }), null, 'a module that throws → null');
  eq(sp.appFilesIncompleteBox({ win32AppFilesIncomplete: () => 'yes' }), null, 'only a literal true refuses');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 which window a dialog attaches to');
{
  const a = (o) => sp.attachDialogToWindow(o);
  // darwin: the pre-existing rule was `mainWindow ? attach : app-modal`.
  for (const visible of [true, false]) {
    for (const minimized of [true, false]) {
      eq(a({ platform: 'darwin', hasWindow: true, visible, minimized }), true,
        `darwin with a window (visible ${visible}, minimised ${minimized}) attaches — unchanged`);
    }
  }
  eq(a({ platform: 'darwin', hasWindow: false }), false, 'darwin with no window is app-modal — unchanged');
  eq(a({ platform: 'win32', hasWindow: true, visible: true, minimized: false }), true, 'win32, window on screen → attached');
  eq(a({ platform: 'win32', hasWindow: true, visible: false, minimized: false }), false,
    'win32, window HIDDEN to the tray → app-modal, or the quit question could never be seen');
  eq(a({ platform: 'win32', hasWindow: true, visible: true, minimized: true }), false, 'win32, minimised → app-modal');
  eq(a({ platform: 'win32', hasWindow: false, visible: true }), false, 'win32 with no window → app-modal');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 how the tray is driven');
{
  const mac = sp.trayInteraction('darwin'), win = sp.trayInteraction('win32');
  eq([mac.templateImage, mac.leftClick], [true, 'menu'], 'the Mac: a template glyph, either click opens the native menu');
  eq([win.templateImage, win.leftClick, win.iconTheme], [false, 'popover', 'system-integrated-ui'], 'Windows: the popover on a left click, the icon in the taskbar\'s ink');
  // EXECUTED: the very handlers main.js registers.
  const drive = (platform) => {
    const log = [];
    const h = sp.trayClickHandlers(platform, { openMenu: () => log.push('menu'), showPopover: () => log.push('popover') });
    for (const ev of ['click', 'right-click']) h[ev]();
    return [Object.keys(h), log];
  };
  eq(drive('darwin'), [['click', 'right-click'], ['menu', 'menu']], 'the Mac: the menu on both clicks, never a popover');
  eq(drive('win32'), [['click', 'right-click'], ['popover', 'menu']], 'Windows: left the popover, right the native menu, and no double-click handler');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 Help › About on Windows carries the About panel\'s facts');
{
  const stubApp = { setAboutPanelOptions() {}, getVersion: () => '9.9.9' };
  const panel = appVersion.applyAboutPanel(stubApp, ROOT, {
    platform: 'win32', versions: { electron: '43.5.0', chrome: '140.0', node: '22.0.0', v8: '14.0' },
    osRelease: '10.0.22631', arch: 'x64',
  });
  const rootVersion = JSON.parse(read(path.join(ROOT, 'package.json'))).version;
  const d = sp.aboutDialogOptions({ appName: 'The Curator', panel });
  eq(d.title, 'About The Curator', 'titled like the menu item');
  eq(d.message, 'The Curator ' + rootVersion, 'the version is the panel\'s, read from package.json — one source');
  ok(d.detail.includes('Electron 43.5.0') && d.detail.includes('win32 10.0.22631 (x64)'),
    'the runtime and OS lines are the panel\'s own — and the OS is NOT labelled macOS on a PC');
  ok(!/macOS/.test(d.detail), 'nothing says macOS');
  eq(d.buttons, ['OK'], 'one button');
  eq(sp.aboutDialogOptions({}).message, 'The Curator unknown', 'no panel → "unknown", never a blank');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 the in-app updater is never the darwin engine on a PC');
{
  eq(sp.updaterSupported('darwin', {}), true, 'darwin: built, as before');
  eq(sp.updaterSupported('linux', {}), true, 'linux: as before (the shell built it unconditionally)');
  eq(sp.updaterSupported('win32', { createUpdateEngine() {} }), false,
    'win32 WITHOUT the platform adapter → not built; the update route refuses with its own named reason');
  eq(sp.updaterSupported('win32', null), false, 'win32 with nothing → not built');
  eq(sp.updaterSupported('win32', { createUpdateInstaller() {} }), true,
    'win32 once the update-engine package exports createUpdateInstaller → built');
  const engine = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'update-engine.js')).href);
  console.log(`    (today update-engine.js ${typeof engine.createUpdateInstaller === 'function' ? 'DOES' : 'does NOT yet'} export createUpdateInstaller)`);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 background mode on Windows');
{
  const macOnly = mode.resolveTrayPlan('tray-only');
  eq(macOnly.reason, 'Hiding the Dock icon is not implemented yet — the menu bar icon is on, and the Dock icon stays.',
    'no platform (every pre-Windows caller): the Mac reason, byte-identical');
  eq(mode.resolveTrayPlan('tray-only', { platform: 'darwin' }), macOnly, 'darwin: identical to the no-platform call');
  const w = mode.resolveTrayPlan('tray-only', { platform: 'win32' });
  eq([w.mode, w.tray, w.hideDock, w.hedged], ['tray-only', true, false, true],
    'win32 tray-only: RECOGNISED, tray on, taskbar button kept, and hedged');
  ok(/taskbar/.test(w.reason) && !/Dock|menu bar/.test(w.reason), 'with the reason in Windows words');
  for (const m of ['window', 'tray']) {
    eq(mode.resolveTrayPlan(m, { platform: 'win32' }), mode.resolveTrayPlan(m), `win32 ${m}: identical to the Mac plan`);
  }
  // Every live transition is the same nine cases on Windows: only the words differ.
  for (const a of mode.BACKGROUND_MODES) {
    for (const b of mode.BACKGROUND_MODES) {
      eq(mode.planModeTransition(a, b, { platform: 'win32' }), mode.planModeTransition(a, b),
        `transition ${a} → ${b} is the same on Windows`);
    }
  }
  eq(mode.planModeTransition('tray', 'window', { platform: 'win32' }).revealWindow, true,
    'turning the tray off on Windows reveals the window — a window hidden to the tray is never stranded');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 the Windows tray icon: the Mac glyph, all four states, in the taskbar\'s ink');
{
  const macIcon = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'tray-icon.js')).href);
  const pix = (img, x, y) => {
    const p = (y * img.width + x) * img.channels;
    return [img.data[p], img.data[p + 1], img.data[p + 2], img.data[p + 3]];
  };
  const INK = { dark: [0xFF, 0xFF, 0xFF], light: [0x1F, 0x1F, 0x1F] };
  const TONES = [['dark', true], ['light', false]];
  const STATES = ['idle', 'work', 'needs', 'both'];
  for (const [tone, darkTaskbar] of TONES) {
    for (const state of STATES) {
      const r = winIcon.winTrayIconPngs(state, { darkTaskbar });
      eq([r.template, r.tone, r.state], [false, tone, state], `${state}/${tone}: never a template, tone ${tone}`);
      eq(r.reps.map((x) => [x.scale, x.size]), [[1, 16], [1.5, 24], [2, 32]], `${state}/${tone}: 16, 24 and 32 px for 100/150/200 %`);
      for (const rep of r.reps) {
        const img = png.decodePng(rep.buffer);
        const n = rep.size;
        eq([img.width, img.height, img.channels], [n, n, 4], `${state}/${tone} ${n}px decodes (independent decoder) as RGBA ${n}×${n}`);
        eq(pix(img, 0, 0)[3], 0, `${state}/${tone} ${n}px: the corner is transparent — no disc, no tile`);
        // Every drawn pixel is the taskbar's ink: a monochrome glyph, like the Mac's.
        let off = 0, drawn = 0;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const q = pix(img, x, y);
          if (q[3] === 0) continue;
          drawn++;
          if (q[0] !== INK[tone][0] || q[1] !== INK[tone][1] || q[2] !== INK[tone][2]) off++;
        }
        ok(drawn > 0 && off === 0, `${state}/${tone} ${n}px: all ${drawn} drawn pixels are the ${tone}-taskbar ink`);
        // THE SAME DRAWING AS THE MAC: alpha equals glyphMatrix at this size, pixel for pixel.
        const mac = macIcon.glyphMatrix(n, state);
        let mism = 0;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (pix(img, x, y)[3] !== Math.round(mac[y][x])) mism++;
        eq(mism, 0, `${state}/${tone} ${n}px: the alpha IS the Mac glyph's (lib/tray-icon.js glyphMatrix), pixel for pixel`);
      }
    }
  }
  // Middle dot: filled ONLY in work and both; hollow in idle and needs.
  // Corner dot: filled ONLY in needs and both; transparent in idle and work.
  const centreArea = (state, size, darkTaskbar) => {
    const rep = winIcon.winTrayIconPngs(state, { darkTaskbar }).reps.find((x) => x.size === size);
    const img = png.decodePng(rep.buffer);
    const c = size / 2, r = size * 0.15;
    let opaque = 0, total = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if ((x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2 > r * r) continue;
      total++;
      if (pix(img, x, y)[3] > 0) opaque++;
    }
    const cx = Math.floor(size * 0.79), cy = Math.floor(size * 0.21);
    return { opaque, total, centre: pix(img, Math.floor(c), Math.floor(c)), corner: pix(img, cx, cy) };
  };
  for (const size of [16, 24, 32]) for (const [tone, d] of TONES) {
    const idle = centreArea('idle', size, d);
    const work = centreArea('work', size, d);
    const needs = centreArea('needs', size, d);
    const both = centreArea('both', size, d);
    eq([idle.opaque, needs.opaque], [0, 0], `${size}px ${tone}: idle and needs draw nothing in the centre`);
    ok(work.centre[3] === 255 && work.opaque >= work.total * 0.85, `${size}px ${tone}: work fills the centre`);
    ok(both.centre[3] === 255 && both.opaque >= both.total * 0.85, `${size}px ${tone}: both fills the centre`);
    eq([idle.corner[3], work.corner[3]], [0, 0], `${size}px ${tone}: idle and work have no corner dot`);
    eq([needs.corner[3], both.corner[3]], [255, 255], `${size}px ${tone}: needs and both fill the corner dot`);
  }
  // Transparent gap on the ring around the corner dot at 32px: pixel (18, 6) is on the ring in idle/work, alpha 0 in needs/both.
  for (const [tone, d] of TONES) {
    const at32 = (s) => png.decodePng(winIcon.winTrayIconPngs(s, { darkTaskbar: d }).reps[2].buffer);
    const imgs = Object.fromEntries(STATES.map((s) => [s, at32(s)]));
    ok(pix(imgs.idle, 18, 6)[3] === 255 && pix(imgs.work, 18, 6)[3] === 255, `${tone} 32px: ring is opaque at (18, 6) in idle and work`);
    eq([pix(imgs.needs, 18, 6)[3], pix(imgs.both, 18, 6)[3]], [0, 0], `${tone} 32px: transparent gap cuts the ring at (18, 6) in needs and both`);
    // Middle dot differs ONLY in the centre; corner dot+gap differs ONLY in the corner cutout.
    let diffOutsideMid = 0, diffInsideMid = 0;
    const c = 16, rDot = 32 * 0.15 + 1;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const p = (y * 32 + x) * 4;
      const same = imgs.idle.data.subarray(p, p + 4).equals(imgs.work.data.subarray(p, p + 4));
      const inDot = (x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2 <= rDot * rDot;
      if (!same) { if (inDot) diffInsideMid++; else diffOutsideMid++; }
    }
    ok(diffInsideMid > 10 && diffOutsideMid === 0, `${tone}: work and idle differ in the centre (${diffInsideMid} px) and NOWHERE else`);
    let diffOutsideCorner = 0, diffInsideCorner = 0;
    const cx = 32 * 0.79, cy = 32 * 0.21, rGap = 32 * 0.24 + 1;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const p = (y * 32 + x) * 4;
      const same = imgs.idle.data.subarray(p, p + 4).equals(imgs.needs.data.subarray(p, p + 4));
      const inCorner = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rGap * rGap;
      if (!same) { if (inCorner) diffInsideCorner++; else diffOutsideCorner++; }
    }
    ok(diffInsideCorner > 10 && diffOutsideCorner === 0, `${tone}: needs and idle differ only in the corner dot + gap (${diffInsideCorner} px)`);
  }
  // Contrast, computed from the decoded pixels, and the reason the tone exists.
  {
    const ring = (d) => {
      const img = png.decodePng(winIcon.winTrayIconPngs('idle', { darkTaskbar: d }).reps[2].buffer);
      for (let x = 0; x < 32; x++) { const q = pix(img, x, 16); if (q[3] === 255) return q; }
      return null;
    };
    const white = ring(true), black = ring(false);
    ok(!!white && !!black, 'CONTROL — a fully opaque ring pixel was found on both tones');
    const onDark = contrast.contrastRatio(white, [0x20, 0x20, 0x20]);
    const onLight = contrast.contrastRatio(black, [0xF3, 0xF3, 0xF3]);
    ok(onDark >= 3, `the dark-taskbar ink on #202020: ${contrast.round2(onDark)}:1 (non-text floor 3:1)`);
    ok(onLight >= 3, `the light-taskbar ink on #F3F3F3: ${contrast.round2(onLight)}:1`);
    ok(contrast.contrastRatio(white, [0xF3, 0xF3, 0xF3]) < 3,
      'CONTROL — the dark-taskbar ink on a LIGHT taskbar fails the floor, which is why the tone is read rather than fixed');
  }
  // Unknown taskbar → dark (the Windows default), never a throw.
  eq(winIcon.winTrayIconPngs('idle').tone, 'dark', 'no taskbar reading → the dark-taskbar ink (the Windows 10/11 default)');
  eq(winIcon.winTrayIconPngs('idle', { darkTaskbar: null }).tone, 'dark', 'a null reading → dark');
  eq(winIcon.winTrayIconPngs('weird').state, 'idle', 'an unknown state draws idle (never a false dot)');
  // The image key main.js compares before re-setting the icon.
  eq(STATES.map((g) => winIcon.trayIconKey('darwin', g, null)), STATES,
    'darwin: the key accepts all four glyph states');
  eq(winIcon.trayIconKey('darwin', 'weird', false), 'idle', 'darwin: unknown state normalises to idle');
  eq(winIcon.trayIconKey('darwin', 'both', false), 'both', 'darwin ignores any taskbar reading');
  eq(STATES.map((g) => winIcon.trayIconKey('win32', g, false)), ['idle:light', 'work:light', 'needs:light', 'both:light'],
    'win32: all four states + taskbar tone');
  eq([winIcon.trayIconKey('win32', 'idle', true), winIcon.trayIconKey('win32', 'weird', true), winIcon.trayIconKey('win32', 'idle')],
    ['idle:dark', 'idle:dark', 'idle:dark'], 'win32: unknown state normalises to idle, missing taskbar defaults to dark');
  // Wiring the state through on win32 — the trayImage → winTrayIconPngs call
  // and the key — can only be source-scanned (main.js does not run here).
  const src = stripJsComments(read(path.join(DESKTOP, 'main.js')));
  ok(/const key = trayIconKey\(process\.platform, state, darkTaskbar\);\s*if \(key !== trayGlyph\) \{\s*trayGlyph = key;\s*tray\.setImage\(trayImage\(state, darkTaskbar\)\);/.test(src),
    'WEAK (source scan): the image is set again only when the state or the taskbar tone changed');
  ok(/winTrayIconPngs\(state, \{ darkTaskbar \}\)/.test(src), 'WEAK (source scan): win32 draws the requested STATE with the taskbar tone');
  ok(/shouldUseDarkColorsForSystemIntegratedUI !== false/.test(src), 'WEAK (source scan): the tone is the SYSTEM theme, not shouldUseDarkColors (pinned dark by boot())');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§13 main.js source scan — WEAK BY CONSTRUCTION, and labelled as such');
{
  const raw = read(path.join(DESKTOP, 'main.js'));
  const src = stripJsComments(raw);
  ok(src.length > raw.length * 0.15 && src.includes('createWindow'), 'CONTROL — comment stripping left real code');
  const iAumid = src.indexOf('app.setAppUserModelId(');
  const iLock = src.indexOf('app.requestSingleInstanceLock()');
  ok(iAumid > 0 && iLock > 0 && iAumid < iLock, 'the AUMID is declared at top level, before the single-instance lock and before ready');
  ok(/appUserModelIdFor\(process\.platform\)/.test(src), '…from the module the suite executes, never a second literal');
  ok(/if \(quitAuthorised \|\| process\.platform !== 'darwin'\) return;/.test(src),
    'the Mac close handler is still the pre-existing line, character for character');
  ok(/closeHidesToTray\(\{[\s\S]{0,200}trayActive: !!\(tray && !tray\.isDestroyed\(\)\)/.test(src),
    'the Windows close listener asks closeHidesToTray with a LIVE tray, not the setting');
  ok(/mainWindow\.on\('session-end'/.test(src), 'a Windows log-off lets every later close through');
  ok(!/setContextMenu\(/.test(src) && /tray\.popUpContextMenu\(trayMenu\)/.test(src), 'the menu is never set on the tray, always popped after the reading');
  ok(/trayClickHandlers\(process\.platform, \{ openMenu: popTrayMenu, showPopover: showTrayPopover \}\)/.test(src), 'the clicks are the handlers §5 executes');
  ok(/popoverLeftClick\(\{\s*popover: trayPopover,\s*publish: publishPopover,\s*popMenu: popTrayMenu,\s*refresh: refreshPopover,/.test(src), 'the left click is popoverLeftClick (test-tray-popover-shell.js)');
  ok(/quit: \(\) => app\.quit\(\),/.test(src) && !/app\.exit\(/.test(src.slice(src.indexOf('createTrayPopover({'), src.indexOf('createTrayPopover({') + 2500)),
    'the popover\'s Quit is app.quit() (before-quit runs the write-status guard), never app.exit()');
  ok(/onFallback: popoverFallbackHandler\(\{ popMenu: popTrayMenu,/.test(src), 'the popover\'s fallback pops the native menu (popoverFallbackHandler)');
  ok(/mainWindow\.on\('focus', \(\) => \{ if \(trayPopover\) trayPopover\.mainWindowFocused\(\); \}\);/.test(src), 'the main window\'s focus hides the popover (mainWindowFocused)');
  ok(/function stopTray\(\) \{[\s\S]{0,80}destroyTrayPopover\(\);/.test(src) && /if \(quitAuthorised\) \{ destroyTrayPopover\(\); return; \}/.test(src),
    'the popover is destroyed in stopTray() and on the authorised quit');
  ok(/widgetPopover\(rows, \{ theme: taskbarIsDark\(\) \? 'dark' : 'light', press: openPlace \}\)/.test(src) && /press: openPlace, icon:/.test(src),
    'the popover follows the system mode (D3), and a press does the same in both');
  ok(/updaterSupported\(process\.platform, updateEngineModule\)/.test(src), 'the updater is gated on the platform adapter');
  ok(/onShowAbout:/.test(src) && /aboutDialogOptions\(/.test(src), 'Help › About is wired to the module-built dialog');
  ok(/getUserDefault\('AppleInterfaceStyle', 'string'\) === 'Dark'/.test(src),
    'the Mac menu theme still reads AppleInterfaceStyle');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§14 wave-2 wiring: the updater, the folder dialog, runCommand, afterStart (EXECUTED where it can be)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { spawn } = await import('node:child_process');
  const rc = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'run-command.js')).href);
  const engine = await import(pathToFileURL(path.join(DESKTOP, 'lib', 'update-engine.js')).href);

  // runCommand, through a RECORDING spawn: the options it hands Node.
  const calls = [];
  const fakeSpawn = (cmd, args, opts) => { calls.push({ cmd, args, opts }); return spawn(process.execPath, ['-e', 'process.stdout.write("hi")'], opts); };
  const r1 = await rc.runCommandWith(fakeSpawn, '/usr/bin/plutil', ['-x'], {});
  eq(calls[0].opts, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    'runCommand spawns with the Mac stdio it always had, plus windowsHide (no flashing PowerShell console; ignored off Windows)');
  eq([r1.status, r1.stdout, r1.stderr], [0, 'hi', ''], '…and collects output and status as before');
  const capped = await rc.runCommandWith(spawn, process.execPath, ['-e', 'process.stdout.write("x".repeat(200000))'], { maxOutput: 1000 });
  ok(capped.status === 0 && capped.stdout.length >= 1000 && capped.stdout.length < 200000, `the output cap still applies (${capped.stdout.length} chars kept)`);
  const thrown = await rc.runCommandWith(() => { throw new Error('EINVAL'); }, 'x', [], {});
  eq([thrown.status, thrown.stderr], [127, 'EINVAL'], 'a spawn that throws resolves 127, never rejects');
  const missing = await rc.runCommandWith(spawn, '/nonexistent/definitely-not-here', [], {});
  eq(missing.status, 127, 'a program that is not there resolves 127 (the error event), never rejects');
  const failing = await rc.runCommandWith(spawn, process.execPath, ['-e', 'process.exit(3)'], {});
  eq(failing.status, 3, 'a non-zero exit is reported as is');

  // The timeout: a hung child must not hang Prepare.
  const t0 = Date.now();
  const hung = await rc.runCommandWith(spawn, process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { timeoutMs: 300 });
  const took = Date.now() - t0;
  ok(hung.status === rc.TIMEOUT_STATUS && hung.timedOut === true && took < 5000,
    `a child that hangs is killed at opts.timeoutMs and resolves {status: 124} (${took} ms, not 60 s)`);
  // Killed, not orphaned: a child that would write a file after 1.5 s must not.
  const { mkdtempSync, existsSync, rmSync } = await import('node:fs');
  const os = await import('node:os');
  const td = mkdtempSync(path.join(os.tmpdir(), 'curator-runcmd-'));
  const late = path.join(td, 'late.txt');
  await rc.runCommandWith(spawn, process.execPath, ['-e', `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(late)}, 'x'), 1500)`], { timeoutMs: 200 });
  await new Promise((r) => setTimeout(r, 2000));
  ok(!existsSync(late), '…and the hung child is actually killed (it never got to write its file)');
  rmSync(td, { recursive: true, force: true });
  const quick = await rc.runCommandWith(spawn, process.execPath, ['-e', 'process.stdout.write("ok")'], { timeoutMs: 10000 });
  eq([quick.status, quick.stdout, quick.timedOut], [0, 'ok', undefined], 'a child that finishes in time is unaffected by its timeout');

  // afterStart → what the reopened app shows.
  eq(sp.afterStartNotice({ ok: true, outcome: null, removed: 0, kept: 0 }), null, 'the Mac no-op answer shows nothing');
  eq(sp.afterStartNotice({ ok: true, outcome: { status: 'updated', result: 'installed', version: '9.9.9', message: null } }), null,
    'an update that landed shows nothing');
  eq(sp.afterStartNotice({ ok: true, outcome: { status: 'updated', result: 'installing', version: '9.9.9', message: 'any words' } }), null,
    '…even if a future record carried words: only a FAILED outcome is shown');
  const failedOutcome = { status: 'failed', result: 'exe-in-use', version: '9.9.9', message: 'The Curator was not updated, because …' };
  const n = sp.afterStartNotice({ ok: true, outcome: failedOutcome });
  ok(n && n.type === 'warning' && n.message === failedOutcome.message && n.buttons.length === 1,
    'an update that did NOT land shows the helper\'s own sentence once, as a warning with one button');
  eq([sp.afterStartNotice(null), sp.afterStartNotice({ ok: false }), sp.afterStartNotice({ ok: true, outcome: { status: 'failed', message: '  ' } })],
    [null, null, null], 'an unreadable or empty answer shows nothing (never an empty box)');
  // The real Windows engine's own answer, driven over a temp work dir.
  const wd = mkdtempSync(path.join(os.tmpdir(), 'curator-afterstart-'));
  const { writeFileSync } = await import('node:fs');
  const W = engine.createUpdateInstaller('win32', { workDir: wd, env: {}, pathImpl: path, showMessages: false, runCommand: async () => ({ status: 0, stdout: '', stderr: '' }) });
  writeFileSync(path.join(wd, 'last-update.json'), JSON.stringify({ version: '9.9.9', result: 'exe-in-use' }));
  const real = await W.afterStart({ currentVersion: '1.0.0' });
  const rn = sp.afterStartNotice(real);
  ok(rn && /not updated/.test(rn.message), `the Windows engine's failed record → a notice in its own words ("${rn && rn.message.slice(0, 60)}…")`);
  const D = engine.createUpdateInstaller('darwin', {});
  eq(sp.afterStartNotice(await D.afterStart({ currentVersion: '1.0.0' })), null, 'the Mac engine\'s afterStart → no notice');
  rmSync(wd, { recursive: true, force: true });
  eq(engine.createUpdateInstaller('linux', {}), null, 'any other platform: no engine, so no hooks (the route refuses no-updater)');

  // main.js — WEAK source scan of the wiring that cannot run here.
  const raw = read(path.join(DESKTOP, 'main.js'));
  const src = stripJsComments(raw);
  ok(/return createUpdateInstaller\(process\.platform, \{/.test(src) && !/createUpdateEngine\(/.test(src),
    'main.js builds the engine with createUpdateInstaller(process.platform, deps), not the Mac-only factory');
  ok(/env: process\.env,/.test(src), '…handing the Windows engine its environment');
  ok(/windowsHide: true,\s*\n\s*\.\.\.\(opts && opts\.env \? \{ env: opts\.env \} : \{\}\)/.test(src),
    'spawnDetached passes windowsHide and opts.env (only when given, so the Mac child inherits as before)');
  ok(/return runCommandWith\(spawn, cmd, args, opts\);/.test(src), 'runCommand is the executed lib/run-command.js');
  ok(/createWindow\(\);\s*if \(updater && typeof updater\.afterStart === 'function'\) \{\s*updater\.afterStart\(\{ currentVersion: readAppVersion\(\) \}\)/.test(src)
      && (src.match(/updater\.afterStart\(/g) || []).length === 1,
    'afterStart is called once per start, AFTER the window is created, with the running version');
  ok(/afterStartNotice\(r\)/.test(src), '…and what it shows is decided by afterStartNotice (executed above)');
  ok(/pickFolder: createPickFolder\(\{ dialog, getWindow: \(\) => mainWindow, platform: process\.platform \}\),/.test(src),
    'the folder dialog is the FA wiring line, exactly');
  ok(!/showOpenDialog/.test(src), '…and no second inline dialog survives in main.js');
  // NSIS starts the app with `--updated` after a silent update
  // (app-builder-lib templates/nsis/common.nsh StartApp). The shell reads no
  // argv at all, so the argument is ignored.
  ok(!/process\.argv/.test(src) && !/commandLine\.(hasSwitch|getSwitchValue)/.test(src),
    'main.js reads no command-line arguments, so NSIS\'s `--updated` after a silent update changes nothing');
  // audit M1 / minor 5 wiring (WEAK: written, not run).
  const iRefuse = src.indexOf("if (process.platform === 'win32' && await refusedIncompleteWindowsInstall()) return;");
  const iServer = src.indexOf('await import(pathToFileURL(SERVER_ENTRY).href)');
  ok(iRefuse > 0 && iServer > iRefuse && iRefuse < src.indexOf('applyMenu();'),
    'boot() refuses an incomplete Windows install FIRST: before the menu, the port and the server import');
  ok(/const refusal = appFilesIncompleteBox\(pathsModule\);\s*if \(!refusal\) return false;\s*dialog\.showErrorBox\(refusal\.title, refusal\.body\);\s*quitAuthorised = true;\s*app\.exit\(1\);/.test(src),
    '…with the box appFilesIncompleteBox decided (executed in §3b), then exit; nothing else runs');
  ok(/if \(!closeAsksQuitFirst\(\{\s*platform: process\.platform,\s*quitAuthorised,\s*trayActive: !!\(tray && !tray\.isDestroyed\(\)\),\s*sessionEnding,\s*\}\)\) return;\s*event\.preventDefault\(\);\s*app\.quit\(\);/.test(src),
    'the third close listener turns a no-tray Windows close into app.quit() (decision executed in §3)');
  ok((src.match(/keepReachableAfterKeepWorking\(\);/g) || []).length === 2,
    '"Keep working" and a failed quit check both bring a lost window back on Windows');
}

console.log(`\n  ────────────────────────────────────────`);
console.log(`  Passed: ${passed}   Failed: ${failed}`);
console.log(`  ────────────────────────────────────────\n`);
process.exit(failed === 0 ? 0 : 1);
