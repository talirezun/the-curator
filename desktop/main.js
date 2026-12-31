/**
 * The Curator — Electron main process.
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  RUN FOR THE FIRST TIME ON 2026-08-31, on one machine (macOS 15, arm64).  ║
 * ║  Every claim in this file was originally written from READING the app's   ║
 * ║  source; all of it then held when the file was actually executed. What    ║
 * ║  was measured, and what still is not, is in desktop/README.md.            ║
 * ║                                                                           ║
 * ║  `npm test` cannot run this file — Electron is not an offline-suite       ║
 * ║  dependency — so scripts/test-desktop-packaging.js source-scans it and    ║
 * ║  says so in its own NOT ENFORCED block. Treat a green suite as proof      ║
 * ║  about the CONFIG, never about the app.                                   ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * ── The shape ───────────────────────────────────────────────────────────────
 *
 * `src/server.js` runs UNMODIFIED, in this process, as an ordinary ESM import.
 * It is a script with side effects — it calls `startListen()` at module scope —
 * so importing it IS starting it. Everything it needs from us therefore has to
 * be in `process.env` BEFORE the import, which is why the env writes below sit
 * above `await import(...)` and not next to the window code.
 *
 * ── The two environment variables, and why each one is not optional ─────────
 *
 * PORT             `src/server.js` does `const PORT = process.env.PORT || 3333`
 *                  and then builds ALLOWED_ORIGINS / ALLOWED_HOSTS from that
 *                  same value. Setting it moves the guards with it. We choose a
 *                  free one rather than 3333 so the desktop build and a repo
 *                  checkout can both run — see lib/port.js for the full
 *                  argument, including what that costs.
 *
 * CURATOR_NO_OPEN  `startListen()`'s callback ends with
 *                  `if (!process.env.CURATOR_NO_OPEN) exec('open http://localhost:'+PORT)`.
 *                  Without this every launch opens the user's default BROWSER
 *                  beside the app window, pointed at the same server — two UIs,
 *                  one of which is not the product.
 *
 * ── The URL: read lib/port.js's appUrl() before touching this ───────────────
 *
 * `file://` and custom schemes send `Origin: null`, which the server's
 * cross-origin guard treats as present-and-disallowed → 403 on every mutating
 * request. The whole app would load and do nothing. Do not go there.
 */

import { app, BrowserWindow, Menu, Notification, Tray, dialog, ipcMain, nativeImage, nativeTheme, powerMonitor, screen, session, shell, systemPreferences } from 'electron';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, watch as fsWatch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { refuseDevicePermissions } from './lib/window-permissions.js';
import { pickFreePort, appUrl } from './lib/port.js';
import { disableHttpCache, scheduleCacheCleanup, MAIN_WINDOW_V8_CACHE } from './lib/browser-cache.js';
// One engine per platform (lib/update-engine.js): the Mac engine on darwin,
// the Windows engine on win32, null elsewhere (no hooks registered).
import { createUpdateInstaller } from './lib/update-engine.js';
// The same module as a namespace, for updaterSupported() in
// lib/shell-platform.js, which asks whether the platform factory exists.
import * as updateEngineModule from './lib/update-engine.js';
import { createPickFolder } from './lib/folder-dialog.js';
import { runCommandWith } from './lib/run-command.js';
import {
  appUserModelIdFor, singleInstanceMessage, closeHidesToTray, attachDialogToWindow,
  trayInteraction, trayClickHandlers, aboutDialogOptions, updaterSupported, afterStartNotice,
  closeAsksQuitFirst, appFilesIncompleteBox,
} from './lib/shell-platform.js';
import { winTrayIconPngs, trayIconKey } from './lib/tray-icon-win.js';
import { resolveInstallerRelease } from './lib/update-release.js';
import { fetchWriteStatus } from './lib/write-status.js';
import { decideQuit } from './lib/quit-decision.js';
import { applyAboutPanel } from './lib/app-version.js';
import { buildMenuTemplate, settingsClickJs } from './lib/menu.js';
import { fetchUpdateCheck } from './lib/update-check.js';
import { dialogText, loadSanitizer, minimalScrub, defaultLogsDir, fatalMain, writeFatalLog, UPDATE_CHECK_MAIN, UPDATE_INSTALL_MAIN, QUIT_CHECK_MAIN, LOG_FOLDER_MAIN } from './lib/error-dialog.js';
import { describeUpdate, describeInstallOutcome, ACTION_ID } from './lib/update-verdict.js';
import { fetchUpdaterProbe, runInstall, applyOnlyForAction, UPDATE_LABEL_PENDING } from './lib/update-client.js';
import { createUpdateWindow } from './lib/update-window.js';
import {
  MIN_WIDTH, MIN_HEIGHT,
  sanitizeWindowState, serializeWindowState, readWindowState, writeWindowState,
} from './lib/window-state.js';
import { callLitUntil, dotOf, glanceRows } from './lib/tray-glance.js';
import { createCallTail } from './lib/call-tail.js';
import { createGlanceReader, createMenuOpener, createWorkExpiry, tickBroughtNews } from './lib/tray-reader.js';
import { placeScript } from './lib/tray-place.js';
import { widgetMenuTemplate } from './lib/tray-menu.js';
import { menuMark } from './lib/menu-marks.js';
import { createTrayPopover } from './lib/tray-popover.js';
import { widgetPopover, createPopoverActionGate } from './lib/tray-popover-model.js';
import {
  appendDesktopLogLine, popoverSelfTestRequested, runTrayPopoverSelfTest,
  popoverLeftClick, popoverIsOpen, popoverFallbackHandler,
} from './lib/tray-popover-shell.js';
import { trayIconPngs } from './lib/tray-icon.js';
import { resolveBackgroundMode, resolveTrayPlan, planModeTransition } from './lib/background-mode.js';
import { createConfigWatcher } from './lib/state-watch.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The app root — the directory that contains `src/`, `mcp/` and `node_modules/`.
 *
 * It is PROBED rather than hardcoded because this file sits at a different
 * depth in the two layouts it has to work in, and getting it wrong is a
 * "module not found" at launch with no other symptom:
 *
 *   dev      <repo>/desktop/main.js          → root is ..
 *   packaged Resources/app/main.js           → root is .
 *
 * The packaged layout is flat by construction: electron-builder.yml maps the
 * parent's `src`, `mcp` and `node_modules` into the app root ALONGSIDE this
 * file, so that `src/brain/paths.js`'s own `path.resolve(__dirname, '../..')`
 * lands on the same directory this constant does. Those two derivations must
 * agree or `paths.js` and this file will disagree about where the app is.
 */
const APP_ROOT = existsSync(path.join(__dirname, 'src', 'server.js'))
  ? __dirname
  : path.resolve(__dirname, '..');
const SERVER_ENTRY = path.join(APP_ROOT, 'src', 'server.js');

/** Resolved once `boot()` has picked a port. */
let baseUrl = null;
let mainWindow = null;

// ── About panel ──────────────────────────────────────────────────────────────
//
// The default panel showed `0.0.0 (0.0.0)` and nothing else — reported as "it
// doesn't have any data" — and the number was not a display bug: the packaged
// Info.plist really did say 0.0.0, because electron-builder derives both
// version keys from the app manifest and desktop/package.json is pinned at the
// sentinel.
//
// The whole implementation is in lib/app-version.js so the offline suite can
// EXECUTE it against a stub `app`; this file keeps only the call site, because
// nothing here is importable without Electron. lib/verify-version.mjs is the
// other half — the build-time refusal that stops a wrong version reaching an
// artifact at all.

/**
 * Set once the quit has been authorised, so the `before-quit` handler does not
 * re-ask itself on the second pass. Without this flag, calling `app.quit()`
 * from inside `before-quit` re-enters the same handler and the dialog loops.
 */
let quitAuthorised = false;
/** Guards against two overlapping ⌘Q presses stacking two dialogs. */
let quitCheckInFlight = false;
/** Same shape, for the update check: one dialog, never two. Also drives the
 *  menu item's label and enabled state — see applyMenu(). */
let updateCheckInFlight = false;
/** The whole menu label while an update is being installed, or null. Composed
 *  by `updateMenuLabel()` in lib/update-client.js from the SERVER's own
 *  progress record — never assembled here, because the phase vocabulary
 *  belongs to the update route and a second copy of it would drift.
 *
 *  Non-null is ALSO the "an install is running" flag: it takes precedence over
 *  `updateCheckInFlight` in the menu, and it is what refuses a second click. */
let updateInstallLabel = null;
/** Resolved in boot() from the app's OWN path resolver, not re-derived here. */
let logsDir = null;

// ── Menubar widget state (see §2c) ───────────────────────────────────────────
/** The `Tray`, or null in `window` mode. */
let tray = null;
/** Which glyph and tooltip the tray is showing, so unchanged ones are never set again. */
let trayGlyph = null;
let trayTip = null;
/** The mode currently APPLIED, so a config re-read that changes nothing does
 *  nothing. See planModeTransition() for why idempotence matters here. */
let appliedMode = 'window';
/** Watches `.curator-config.json`'s directory so a Settings flip takes effect
 *  without a restart. Runs in every mode — it is what NOTICES the mode. */
let configWatcher = null;
/** The MCP usage log path when it sits in the watched settings folder, else null. */
let watchedUsageLogFile = null;
/** The widget's one source, resolved once in boot(): glance() and the app's words.
 *  Null (a damaged install): a click on the icon only opens the window. */
let widgetSource = null;
/** The reader, the native menu's opener, the "at work" expiry timeout (lib/tray-reader.js),
 *  and the usage-log tail (lib/call-tail.js); null while the widget is off. */
let glanceReader = null;
let openTrayMenu = null;
let workExpiry = null;
let callTail = null;
let lastCallAt = null;
/** The native menu last shown: kept, so it is not collected while it is open. */
let trayMenu = null;

// ── Windows-only shell state ─────────────────────────────────────────────────
/** How the tray is driven on this platform (lib/shell-platform.js). On darwin
 *  either click opens the native menu. */
const TRAY_UI = trayInteraction(process.platform);
/** Windows (v4.1.0): the tray POPOVER (lib/tray-popover.js) a left click
 *  opens, and the action gate its payloads are published through. Both null
 *  on darwin, and whenever the tray is off. */
let trayPopover = null;
let trayPopoverGate = null;
/** The CI self-test runs once per process (lib/tray-popover-shell.js)… */
let trayPopoverSelfTestStarted = false;
/** …and holds back the native-menu fallback only WHILE it runs. */
let trayPopoverSelfTestRunning = false;
/** Windows: the session is ending (log off / shut down) — a close must not be
 *  turned into a hide then. */
let sessionEnding = false;
/** What applyAboutPanel() returned, for the Windows Help › About dialog. */
let aboutPanel = null;

// ── 0. Windows AppUserModelID ────────────────────────────────────────────────
//
// Before anything else, and before `ready`: Windows attributes notifications
// and taskbar grouping by the AUMID a process declares, matched against the
// AUMID NSIS stamps on the Start-menu shortcut (= electron-builder's appId).
// Without it a Notification from the update window does not show, or shows
// under "electron.app.The Curator". darwin and Linux: null, no call.
{
  const aumid = appUserModelIdFor(process.platform);
  if (aumid) app.setAppUserModelId(aumid);
}

// ── 0b. No web cache on disk ─────────────────────────────────────────────────
//
// Before `ready`: Electron reads the switch when it builds the session. Every
// launch has a new port, so nothing cached was ever used again, and it held the
// person's own text. The whole argument is in lib/browser-cache.js.
disableHttpCache(app);

// ── 1. Single instance ───────────────────────────────────────────────────────
//
// This is now the ONLY thing stopping two copies of The Curator writing into
// one `domains/` folder. It used to be a side effect of both copies wanting
// port 3333: the second lost, retried for ~6 s, and exited 1 — with the reason
// written only to a log file, so from the user's side the app simply never
// appeared. A dynamic port removes that accident, so the guard has to be
// explicit, and it has to SAY something.
//
// Taken before the window and before the server import, so the loser never
// binds a port, never touches the wiki and never paints.
if (!app.requestSingleInstanceLock()) {
  // showErrorBox is synchronous and works before `ready`, which is the whole
  // reason it is used here rather than the nicer showMessageBox.
  // The words are lib/shell-platform.js's ("this Mac" / "this PC"); the darwin
  // text is byte-identical to the literal that stood here, and the suite pins it.
  const already = singleInstanceMessage(process.platform);
  dialog.showErrorBox(already.title, already.body);
  // THIS LINE IS NOT DECORATION — without it the second instance CANNOT QUIT.
  // The `before-quit` handler below is registered unconditionally (it has to
  // be: registering event handlers inside a branch is how you end up with a
  // quit path that exists in one code path and not another). On this instance
  // `baseUrl` is still null, so the handler would preventDefault, get no
  // answer from the write-status check, decide 'ask', and put a "Quit now?"
  // dialog in front of a user who is looking at the "already running" error
  // and never asked to quit anything. Authorising the quit up front is what
  // keeps that handler's honest default from misfiring here.
  quitAuthorised = true;
  app.quit();
  // `app.quit()` is asynchronous; process.exit(0) here would skip Electron's
  // own teardown. Returning is not possible at module top level in a way that
  // stops the rest of the file, so the remaining wiring is inside boot(),
  // which the `whenReady` below only reaches on the lock-holding instance.
} else {
  app.on('second-instance', () => { revealWindow(); });

  app.whenReady().then(boot).catch(fatal);
}

// ── 2. Boot ──────────────────────────────────────────────────────────────────

// The shared scrub for native dialog text (src/brain/user-errors.js sanitizeDetail).
// Starts as the local minimal scrub so a dialog raised BEFORE the import below
// finishes, or after it failed, is still scrubbed; loadSanitizer never throws.
let dialogSanitizer = minimalScrub;

async function boot() {
  // ── WINDOWS: refuse to start on incomplete program files (audit M1) ──────
  //
  // Before ANYTHING reads or writes user data. Without the packager's marker
  // paths.js would read this install as a checkout and keep the wiki, keys and
  // sync repo inside the program folder, which an update or an uninstall
  // deletes. The decision is paths.js's own (appFilesIncompleteBox in
  // lib/shell-platform.js, executed by the suite); it is null on macOS, so
  // this block does nothing there. Nothing is written, moved or deleted.
  if (process.platform === 'win32' && await refusedIncompleteWindowsInstall()) return;
  loadSanitizer(() => import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'user-errors.js')).href))
    .then((fn) => { dialogSanitizer = fn; })
    .catch(() => { /* keep the local scrub */ });
  // ── The title bar is native, so its COLOUR is a native setting ────────────
  //
  // A real title bar follows the Mac's appearance, and on a light-mode Mac
  // that is a light grey strip directly above an app whose default theme is
  // near-black — the one genuine cost of choosing 'default' over hiddenInset,
  // and it is paid here instead of accepted.
  //
  // This is SAFE for the app's own theming, and that was verified rather than
  // assumed. `nativeTheme.themeSource` drives `prefers-color-scheme` in the
  // renderer — but the `/next` stylesheets do not use that query and are
  // written not to: the shell stamps `data-theme` on <html> in app.js's
  // applyTheme() (both ways, from localStorage, dark by default), and four
  // /next stylesheets carry an explicit in-file PROHIBITION on ever adding a
  // prefers-color-scheme block. So this moves the native chrome and cannot
  // move the app.
  //
  // 'dark' rather than 'system' because it matches the app's default and most
  // common state. The residue is honest and small: a user who switches the app
  // to its LIGHT theme keeps a dark title bar. Making it track the app would
  // need a channel out of the renderer, and the clean one is a
  // `<meta name="theme-color">` that applyTheme() updates — which fires
  // webContents' own `did-change-theme-color`, a standard web-platform event
  // rather than a private selector. That is an app-CSS/app-JS change and is
  // reported in desktop/README.md, not made here.
  nativeTheme.themeSource = 'dark';

  // Before the window, so the App menu's "About The Curator" item is correct
  // the first time it is opened. It reads nothing that depends on the server.
  aboutPanel = applyAboutPanel(app, APP_ROOT);

  // The menu goes up NOW, before the port scan and before the server import,
  // so the menu bar is never briefly Electron's default one. Its handlers read
  // `baseUrl` and `logsDir` at CLICK time, both of which are still null here —
  // and both of those cases answer honestly rather than throwing
  // (fetchUpdateCheck(null) resolves to its "wait a moment and try again"
  // body, which is exactly true during the second this window is open).
  applyMenu();

  const port = await pickFreePort();
  baseUrl = appUrl(port);

  // MUST precede the import — `src/server.js` reads both at module scope.
  process.env.PORT = String(port);
  process.env.CURATOR_NO_OPEN = '1';

  // Start the app. This is the whole backend: one import, no child process, no
  // second Node runtime. `pathToFileURL` because a Windows path is not a valid
  // ESM specifier; this file is macOS-first but the conversion costs nothing.
  await import(pathToFileURL(SERVER_ENTRY).href);

  // Hand the shell's native capabilities to the server. They are in the SAME
  // Node realm — the import above ran `src/server.js` in this process — so a
  // module registry is a real channel, not a message bus. The specifier is
  // resolved from the same APP_ROOT as SERVER_ENTRY on purpose: a different
  // specifier gives a second module instance and a registry nobody reads.
  const { registerDesktopHost } =
    await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'desktop-host.js')).href);

  // The in-app updater. Built here rather than in lib/ because this is the one
  // place that legitimately holds Electron, `src/` and the process identity at
  // once; everything it needs is handed to the engine as a plain function so
  // the engine itself stays executable by the offline suite.
  const updater = await buildUpdateEngine();

  registerDesktopHost({
    // lib/folder-dialog.js: on macOS exactly the inline dialog this file had
    // (same options, same window, same answer); on Windows one dialog at a
    // time, unparented when the window is gone, and one checked path or null.
    pickFolder: createPickFolder({ dialog, getWindow: () => mainWindow, platform: process.platform }),
    relaunch: () => { quitAuthorised = true; app.relaunch(); app.exit(0); },
    // v4.17.0 (desktop-host.js `openPath`): open ONE file the route chose (the
    // Claude app extension Setup built) with the app the OS registers for it.
    // Electron resolves with an error STRING rather than rejecting.
    openPath: async (absPath) => {
      if (typeof absPath !== 'string' || !path.isAbsolute(absPath)) return { ok: false, error: 'not an absolute path' };
      let err = '';
      try { err = await shell.openPath(absPath); } catch (e) { err = (e && e.message) || String(e); }
      return err ? { ok: false, error: String(err) } : { ok: true };
    },
    // Registered only when the engine could be built. A partial registration is
    // the designed shape (`desktop-host.js`: "a shell that can relaunch but has
    // no folder picker registers only what it has"), and the consumer of a
    // missing hook REFUSES with a named reason rather than falling back to
    // something that half-works.
    ...(updater ? {
      prepareUpdate: (opts = {}) => updater.prepareUpdate(opts),
      installUpdate: (opts = {}) => updater.installUpdate(opts),
    } : {}),
  });

  // Where Help ▸ Show Logs points. Read from the app's OWN resolver — the same
  // module `src/brain/logger.js` writes through — rather than re-typing
  // `~/Library/Logs/The Curator` here. Two copies of a path is how they drift,
  // and getLogsDir() deliberately does NOT fork on install mode, so there is
  // exactly one right answer and this is it. Resolved through the same
  // APP_ROOT as everything else so it is the same module instance the server
  // is using, not a second copy with its own test overrides.
  try {
    const { getLogsDir } =
      await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'paths.js')).href);
    logsDir = getLogsDir();
  } catch {
    // Non-fatal by design: a shell that cannot resolve the log folder still
    // runs the app. The menu item says so when it is clicked.
    logsDir = null;
  }

  // ── The menubar widget (§2c) ─────────────────────────────────────────────
  //
  // ORDER MATTERS AND IT BITES IF MISSED: the mode is needed BEFORE anything is
  // created, and the renderer does not exist yet at this point, so it must not
  // be waited on from the renderer. Everything here reads through the same
  // APP_ROOT as the server import, so it is the same module instance the server
  // is using rather than a second copy with its own overrides.
  //
  // Nothing in this block can be fatal. A shell that cannot resolve the domains
  // folder, the config file, or the data function still opens the app; the tray
  // then says what it could not do instead of not appearing.
  try {
    const paths = await import(
      pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'paths.js')).href);
    const configFile = typeof paths.getCuratorConfigFile === 'function'
      ? paths.getCuratorConfigFile()
      : null;
    const usageLogFile = typeof paths.getMcpUsageLogPath === 'function'
      ? paths.getMcpUsageLogPath()
      : null;
    widgetSource = await resolveWidgetSource();
    startConfigWatch(configFile, usageLogFile);
    applyBackgroundMode(await readBackgroundMode());
  } catch { /* the app runs; the menu bar icon simply does not appear */ }

  createWindow();

  // ONCE per start, after the window exists (F API). On Windows the update
  // helper recorded how the last update went; when it did not land, the
  // reopened app says so in the helper's own sentence. darwin: a no-op.
  // Never fatal, never awaited by anything: the app is already running.
  if (updater && typeof updater.afterStart === 'function') {
    updater.afterStart({ currentVersion: readAppVersion() }).then((r) => {
      const notice = afterStartNotice(r);
      if (!notice) return;
      const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
      return win ? dialog.showMessageBox(win, notice) : dialog.showMessageBox(notice);
    }).catch((err) => {
      console.error('[The Curator] after-update check failed:', err && err.message ? err.message : err);
    });
  }

  // The disk cache earlier versions filled (hundreds of MB): removed quietly,
  // well after the start. Cookies and local storage are never touched.
  scheduleCacheCleanup({ userDataDir: app.getPath('sessionData'), session: session.defaultSession, log: trayLog });
}

// ── 2a. The in-app updater ───────────────────────────────────────────────────
//
// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║  WHY THIS IS NOT electron-updater — MEASURED ON THE SHIPPED ARTIFACT.     ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
//
// The full argument, with the numbers, is in lib/update-engine.js's docblock.
// The one-line version: `codesign -d -r-` on the installed v3.32.0 bundle
// prints `# designated => cdhash H"…"`, because an ad-hoc signature has no
// certificate and no team for a requirement to name. Squirrel.Mac — which is
// what electron-updater drives on macOS — validates every downloaded build
// against that requirement, and a cdhash requirement is satisfiable by exactly
// one build: the one already installed. So it rejects every genuine update,
// deterministically, and no configuration reaches the check because it lives
// in Electron's own binary rather than in electron-updater's JavaScript.
//
// This is what Mac apps did before notarisation, and it works unsigned.
//
// ── EVERY EFFECT IS PASSED IN AS A FUNCTION ─────────────────────────────────
//
// Not for tidiness. Nothing in this file can be executed by `npm test` —
// Electron is deliberately not an offline-suite dependency — so anything that
// lives HERE can only ever be source-scanned, which this repo has repeatedly
// found to be worth very little (v3.0.17). Both hooks are therefore real,
// executable code in lib/, and this function is the fifteen lines of wiring
// that cannot be anywhere else.
async function buildUpdateEngine() {
  // The platform's own engine: darwin the Mac engine (unchanged, byte for
  // byte), win32 the Windows engine (downloads the setup program and runs it
  // silently through a helper), anything else null. A null engine leaves the
  // hooks unregistered and the update route refuses with its own named reason
  // (the no-fallback rule). The darwin engine ignores the Windows-only deps
  // below (env), and the Windows engine the Mac-only ones (homeDir,
  // classifyLaunchOrigin).
  if (!updaterSupported(process.platform, updateEngineModule)) return null;
  try {
    const paths = await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'paths.js')).href);
    const registry = await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'write-registry.js')).href);
    const launcher = await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'mcp-launcher.js')).href);
    // The module that OWNS the question "which release is newest". It is
    // already in this realm — `src/server.js` imported it a few lines ago —
    // so this is a module-cache hit, and it is the same instance the HTTP
    // route uses. Resolving it from the same APP_ROOT as everything else is
    // what keeps that true.
    const cfg = await import(pathToFileURL(path.join(APP_ROOT, 'src', 'routes', 'config.js')).href);

    return createUpdateInstaller(process.platform, {
      // ── which release, and which .dmg inside it ──
      resolveRelease: ({ signal }) => resolveInstallerRelease({
        configModule: cfg,
        fetchImpl: globalThis.fetch,
        // Read from the SAME file `installerUpdateCheck()` reads, rather than
        // from `app.getVersion()`. They agree today — lib/verify-version.mjs
        // refuses a build where the Info.plist and the manifest disagree — but
        // "two sources that a build hook keeps in step" is still two sources,
        // and the updater must ask the same question the update-check endpoint
        // asked or the two can name different versions.
        currentVersion: readAppVersion(),
        arch: process.arch,
        signal,
      }),

      // ── where we are, and whether we may replace it ──
      execPath: process.execPath,
      homeDir: app.getPath('home'),
      arch: process.arch,
      // Windows: the engine reads SystemRoot (PowerShell, Explorer by absolute
      // path) and hands the helper its environment. Ignored by the Mac engine.
      env: process.env,
      // REUSED, not re-implemented. The path-component match on
      // `AppTranslocation`, the case-insensitive ~/Downloads check (because
      // APFS is case-insensitive) and the empty-execPath case were all got
      // right once, in mcp-launcher.js, each detail with a recorded failure
      // behind it. A second copy is the thing that drifts.
      classifyLaunchOrigin: launcher.classifyLaunchOrigin,

      // ── where the download lands ──
      // getAppSupportDir(), NOT getUserDataDir(): in repo mode the latter IS
      // the git checkout, and a 140 MB .dmg dropped into a live working tree
      // is the class of mistake this project has already shipped twice
      // (.DS_Store in v3.0.16, .write-lock in v3.0.15). Same precedent, and
      // the same reasoning, as getMcpLauncherDir()'s own docblock.
      workDir: path.join(paths.getAppSupportDir(), 'updates'),
      logPath: path.join(paths.getLogsDir(), 'update-install.log'),

      // ── subprocesses ──
      runCommand,
      spawnDetached: (cmd, args, opts = {}) => {
        // `detached` gives the helper its own process group, so it survives
        // this app's exit — which is the entire point of it. `stdio: 'ignore'`
        // because a pipe nobody reads fills and blocks, and there is nobody
        // left to read it. `unref` so this process is not held open by it.
        // `windowsHide` keeps the Windows helper's console from flashing up
        // (ignored off Windows); `opts.env` is the environment the Windows
        // engine builds for its helper. The Mac engine passes no opts, so its
        // child inherits this process's environment exactly as before.
        const child = spawn(cmd, args, {
          detached: true, stdio: 'ignore', windowsHide: true,
          ...(opts && opts.env ? { env: opts.env } : {}),
        });
        child.unref();
        return child;
      },

      // ── quitting ──
      // `app.quit()`, not `app.exit(0)`. quit() runs the window's own `close`
      // handler, which is what persists the remembered size and position;
      // exit() would silently throw that away on every update. `quitAuthorised`
      // is set first so `before-quit` does not re-ask about writes we have
      // already checked.
      quitApp: () => { quitAuthorised = true; app.quit(); },

      // ── the guard that stops an update truncating a paid ingest ──
      writeRegistry: {
        hasActiveWrites: registry.hasActiveWrites,
        listActiveWrites: registry.listActiveWrites,
        beginUpdate: registry.beginUpdate,
        endUpdate: registry.endUpdate,
      },

    });
  } catch (err) {
    // A shell that cannot build the updater still runs the app. The hooks are
    // simply not registered, and the consumer refuses with a named reason —
    // the no-fallback rule in desktop-host.js's header.
    console.error('[The Curator] in-app updater unavailable:', err && err.message ? err.message : err);
    return null;
  }
}

/** The running version, read from the packaged manifest — the same file
 *  `installerUpdateCheck()` reads. Returns '' rather than throwing, which the
 *  resolver reports as `local-version-unreadable`. */
function readAppVersion() {
  try {
    return String(JSON.parse(readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8')).version || '');
  } catch {
    return '';
  }
}

/**
 * Run a command, collect its output, never throw.
 *
 * `spawn`, not `execFile`: `ditto` of a 400 MB bundle takes seconds, and
 * anything synchronous here freezes the window for the whole of it. Output is
 * capped because `hdiutil` and `codesign` can be verbose and nothing reads
 * more than a status line — an uncapped buffer on a subprocess this code does
 * not control is a memory hazard for no benefit.
 */
function runCommand(cmd, args, opts = {}) {
  return runCommandWith(spawn, cmd, args, opts);
}

// ── 2b. The application menu ─────────────────────────────────────────────────
//
// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║  THE STRUCTURE IS IN lib/menu.js. ONLY THE WIRING IS HERE.                ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
//
// Same split, and the same reason, as decideQuit() and applyAboutPanel():
// Electron is not an offline-suite dependency, so nothing in this file can be
// executed by `npm test`. `Menu.buildFromTemplate` takes plain objects, so the
// entire menu — every label, accelerator, role and ordering decision — is
// ordinary data that scripts/test-desktop-menu.js builds and inspects for
// real. What is left here is the two Electron calls and the five handlers.
//
// The menu is REBUILT rather than mutated when the update check starts and
// finishes. Mutating a live MenuItem's label works on macOS but is a second
// mechanism doing the same job as the builder, and the builder is the one the
// suite can see. Rebuilding is one function call and cannot get out of step
// with the flag it reads.

/** Build the template from the current state and install it. */
function applyMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate({
    appName: app.name,
    checking: updateCheckInFlight,
    updateStatus: updateInstallLabel,
    // Every click handler is wrapped so no promise escapes into Electron's
    // menu dispatcher. A floating rejection there is an unhandled rejection in
    // the main process, which in a packaged app is an invisible failure.
    onCheckForUpdates: () => { void checkForUpdates(); },
    onOpenSettings: () => { void openSettingsView(); },
    onRevealWindow: () => { revealWindow(); },
    onOpenUrl: (url) => { void shell.openExternal(url).catch(() => {}); },
    onShowLogs: () => { void showLogs(); },
    // Windows only (Help › About); the Mac uses the `about` role and never
    // calls it. Same facts as the Mac panel — see aboutDialogOptions().
    onShowAbout: () => { void showAbout(); },
  })));
}

/** Help › About on Windows: a message box carrying the About panel's facts. */
async function showAbout() {
  const opts = aboutDialogOptions({ appName: app.name, panel: aboutPanel });
  const parent = attachDialogToWindow({
    platform: process.platform,
    hasWindow: !!(mainWindow && !mainWindow.isDestroyed()),
    visible: !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()),
    minimized: !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMinimized()),
  });
  try {
    if (parent) await dialog.showMessageBox(mainWindow, opts);
    else await dialog.showMessageBox(opts);
  } catch { /* a menu handler must not take the process with it */ }
}

/**
 * The JS the shell runs in the renderer to reach the Settings view.
 *
 * Built from the exported selector rather than typed inline, and serialised
 * with JSON.stringify so the string cannot break out of its own literal.
 *
 * IT RETURNS A BOOLEAN, and that is the whole reason this is acceptable where
 * `insertCSS` was not (see the block above createWindow). An injected
 * stylesheet cannot report whether its selector matched; this can, so the
 * shell knows when the coupling has rotted and SAYS so, instead of presenting
 * a menu item that silently does nothing.
 */
const SETTINGS_CLICK_JS = settingsClickJs();
// The update dialog's "Open Settings" (v4.6.0): General, Software update in view.
const SETTINGS_UPDATES_CLICK_JS = settingsClickJs('updates');

/**
 * Resolve once a webContents has stopped loading, or after `timeoutMs`.
 *
 * Needed because `revealWindow()` legitimately CREATES the window when the
 * previous one was destroyed, and `loadURL` is asynchronous — so without this,
 * ⌘, on a destroyed window injects its click into a blank page, finds nothing,
 * and shows the "did not respond" error for a window that was about to work.
 * Found by reading the call path, not by running it.
 *
 * A timeout rather than an unbounded wait: a page that never finishes loading
 * must still produce the honest error instead of a menu item that hangs.
 */
function waitForLoad(wc, timeoutMs = 10000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => { if (settled) return; settled = true; clearTimeout(timer); resolve(); };
    const timer = setTimeout(done, timeoutMs);
    wc.once('did-finish-load', done);
    wc.once('did-fail-load', done);
  });
}

/** ⌘, — bring the window forward and put the user on the Settings view.
 *  `section` (optional): a Settings door to land on (the update dialog
 *  passes 'updates'). */
async function openSettingsView(section) {
  revealWindow();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.webContents.isLoading()) await waitForLoad(mainWindow.webContents);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  let landed = false;
  try {
    // `true` = treat as a user gesture. The click itself does not need it, but
    // this IS a user gesture and mis-declaring it is how a future action that
    // does need one fails for no visible reason.
    landed = await mainWindow.webContents.executeJavaScript(section === 'updates' ? SETTINGS_UPDATES_CLICK_JS : SETTINGS_CLICK_JS, true) === true;
  } catch {
    landed = false;
  }
  if (landed) return;
  dialog.showErrorBox(
    'Could not open Settings',
    'The Curator’s window did not respond to the menu.\n\n' +
    'Open Settings with the gear button at the bottom of the left-hand rail.'
  );
}

/** Help ▸ Show Logs. */
async function showLogs() {
  if (!logsDir) {
    dialog.showErrorBox(
      'The log folder is not available yet',
      'The Curator has not finished starting up. Try again in a moment.'
    );
    return;
  }
  // openPath resolves with an ERROR STRING rather than rejecting, and it
  // returns one when the folder does not exist — which is the normal state
  // until the logger's first lazy write. Reported with the path, so the user
  // can look for it themselves rather than being told "it failed".
  let err = '';
  try { err = await shell.openPath(logsDir); } catch (e) { err = (e && e.message) || String(e); }
  if (err) {
    const openFailure = new Error(`${logsDir}: ${err}`);
    dialog.showErrorBox('Could not open the log folder',
      dialogText(LOG_FOLDER_MAIN, openFailure, dialogSanitizer));
  }
}

/**
 * Show one update dialog and return the button index. The two update dialogs
 * are built the same way, so they are shown by one function rather than two.
 */
async function showUpdateDialog(verdict) {
  const opts = {
    type: verdict.type,
    buttons: verdict.buttons,
    defaultId: verdict.defaultId,
    cancelId: verdict.cancelId,
    title: 'Software Update',
    message: verdict.message,
    detail: verdict.detail,
    // Stop macOS pulling a button out of the row and rendering it as a link
    // because its label happens to look like one.
    noLink: true,
  };

  // Window-modal ONLY when the window is actually on screen. A sheet attached
  // to a hidden window (⌘W leaves one behind — see the close handler) or a
  // minimised one is invisible, so the app would appear frozen with a
  // permanently disabled menu item and no way to dismiss anything.
  const attachable = mainWindow && !mainWindow.isDestroyed()
    && mainWindow.isVisible() && !mainWindow.isMinimized();
  const { response } = attachable
    ? await dialog.showMessageBox(mainWindow, opts)
    : await dialog.showMessageBox(opts);
  return response;
}

/**
 * ── "Check for Updates…", and why it answers HERE rather than navigating ────
 *
 * The three options, and what each one costs:
 *
 *   (a) Navigate to Settings ▸ General and start the check there.
 *       Rejected. The panel renders five states well, but a menu item that
 *       silently swaps the visible view has no way to say the most common
 *       answer — "you are up to date" — without the user hunting for where it
 *       appeared. And it needs TWO renderer couplings landing in order (mount
 *       the view, then click a button inside it that does not exist until the
 *       view has rendered), which is a race across a re-render.
 *
 *   (b) Answer in a native dialog. CHOSEN. "Check for Updates…" is a macOS
 *       idiom with a fixed meaning, and the ellipsis promises a dialog. It
 *       works with no window open, it cannot be missed, and the one action it
 *       offers is the one the user came for.
 *
 *   (c) Both. Rejected — two things happening from one click is how a menu
 *       item comes to feel unpredictable.
 *
 * THAT DECISION IS ABOUT THE CHECK AND IT STILL STANDS. Where the DOWNLOAD's
 * progress goes is a separate question, decided separately, in
 * `runMenuInstall()` below.
 *
 * WHAT IS NOT DUPLICATED, which is the constraint this had to satisfy: which
 * release is newest, whether it is newer than this build, whether the versions
 * can be compared at all, whether anything is published, whether this build
 * can install its own updates, whether an update is already running, the
 * release URL, and every failure sentence. All of those arrive on the wire
 * from GET /api/config/update-check and GET /api/config/update-progress, which
 * are the only sides that read the release list and the job record.
 * lib/update-verdict.js contains no version comparator, and the suite asserts
 * that.
 *
 * WHAT IS: four short headline sentences that also exist in Settings ▸ General,
 * plus `INSTALL_EXPLAINER` — byte-identical to the Settings confirm dialog's
 * and pinned to it by a cross-file assertion. Bounded, named in
 * desktop/README.md, and accepted.
 */
async function checkForUpdates() {
  if (updateCheckInFlight || updateInstallLabel !== null) return;
  updateCheckInFlight = true;
  // The menu bar IS the progress indicator: the item relabels to "Checking for
  // Updates…" and disables. This costs nothing, needs no window, and closes
  // the gap the maintainer would otherwise see — a live GitHub call with a
  // 12-second ceiling behind a menu item that looked unchanged.
  applyMenu();

  // Chosen inside the try, acted on after the `finally` — so the check's busy
  // label is cleared before a multi-minute install claims the same menu item.
  let next = null;
  try {
    // BOTH questions at once, and both answered by the server. The second one
    // is what this release is for: `updaterAttached` says whether this build
    // can install its own update, and the job record says whether one is
    // already going. Asking rather than assuming is the point — Settings reads
    // the same field, so the two surfaces cannot disagree.
    const [payload, installer] = await Promise.all([
      fetchUpdateCheck(baseUrl),
      fetchUpdaterProbe(baseUrl),
    ]);
    const verdict = describeUpdate(payload, installer);
    const response = await showUpdateDialog(verdict);
    if (response === ACTION_ID && verdict.action) next = verdict.action;
  } catch (err) {
    // fetchUpdateCheck and fetchUpdaterProbe never reject and describeUpdate is
    // pure, so reaching here means Electron's own dialog call failed. Say so
    // rather than leaving a menu item that appears to do nothing.
    console.error('[The Curator] update check dialog:', (err && err.stack) || err);
    dialog.showErrorBox(
      'Could not check for updates',
      dialogText(UPDATE_CHECK_MAIN, err, dialogSanitizer)
    );
  } finally {
    updateCheckInFlight = false;
    applyMenu();
  }

  if (!next) return;
  try {
    if (next.type === 'open-url') await shell.openExternal(next.url);
    else if (next.type === 'open-settings') await openSettingsView('updates');
    else if (next.type === 'install' || next.type === 'install-staged') await runMenuInstall(next);
  } catch (err) {
    console.error('[The Curator] update dialog:', (err && err.stack) || err);
    dialog.showErrorBox(
      'Could not update The Curator',
      dialogText(UPDATE_INSTALL_MAIN, err, dialogSanitizer)
    );
  }
}

/**
 * ── THE UPDATE ITSELF, AND WHERE ITS PROGRESS GOES ─────────────────────────
 *
 * The whole of the decision-making is in lib/update-client.js, which the suite
 * EXECUTES. What is here is the two things it cannot be given: the Electron
 * dialogs, and holding the label in a variable.
 *
 * `runInstall` POSTs the app's OWN update route — the same two endpoints, in
 * the same order, that Settings ▸ General POSTs. It does NOT reach for the
 * engine hooks this file registered, and the reasons are in that module's
 * header. The shortest one: the route owns the job record, so a download
 * started here shows up in Settings, and one started in Settings is seen here.
 *
 * ── WHERE PROGRESS IS SHOWN, AND WHAT WAS REJECTED ─────────────────────────
 *
 *   (a) A native dialog that updates as it goes. REJECTED, and not on taste:
 *       Electron has no API to change or close a `showMessageBox` once it is
 *       on screen. The only way to fake it is to close and reopen a dialog per
 *       tick, which flickers, steals focus repeatedly, and would have to be
 *       throttled to be bearable at all.
 *
 *   (b) Switch the window to Settings ▸ General so the five-phase ring shows
 *       it. REJECTED AS THE MECHANISM, though it happens anyway — see below.
 *       It needs a window (the menu is reachable with none), it needs the two
 *       ordered renderer couplings the check rejected, and its auto-continue
 *       to the restart lives in the client that STARTED the stream, so a panel
 *       that merely adopted the job would stop at "downloaded" and wait for a
 *       second click the user was never told about.
 *
 *   (c) The Dock icon's progress bar (`setProgressBar`). REJECTED: it is a
 *       BrowserWindow method, so it needs a window, and it cannot say what
 *       phase is running or what failed. Two indicators that can disagree is
 *       worse than one that cannot.
 *
 *   (d) The menu item's own label. CHOSEN. It is the only surface that exists
 *       with no window open — which is the state ⌘W leaves behind and the
 *       state this menu is reachable from — and it is the mechanism this shell
 *       ALREADY uses for the check, so it extends one pattern instead of
 *       adding a second. It is determinate: "Downloading Update… 43%".
 *
 * AND (b) HAPPENS ANYWAY, FOR FREE, which is the property that made this
 * choice cheap: because the work is the server's job record, opening
 * Settings ▸ General mid-download finds it — `probeInAppUpdate()` there adopts
 * a running job and polls it. Nothing here draws that; not starting a second,
 * invisible updater is what allows it.
 */
async function runMenuInstall(action) {
  if (updateInstallLabel !== null) return;
  updateInstallLabel = UPDATE_LABEL_PENDING;
  applyMenu();

  const updWindow = createUpdateWindow({
    openWindow: (spec) => {
      const { url, ...opts } = spec;
      const w = new BrowserWindow(opts);
      w.once('ready-to-show', () => { try { w.show(); } catch { /* gone */ } });
      w.loadURL(url);
      return w;
    },
    setDockProgress: (w, value) => { if (!w.isDestroyed()) w.setProgressBar(value); },
    closeWindow: (w) => { if (!w.isDestroyed()) w.close(); },
    notify: Notification.isSupported()
      ? (n) => { new Notification({ title: n.title, body: n.body }).show(); }
      : null,
  });
  updWindow.open(baseUrl, action);

  // A staged-but-not-installed outcome is OFFERED AGAIN rather than reported
  // as a dead end — the verified bundle is still on disk and still installable.
  // Written as a LOOP and not as recursion, so a user who keeps clicking
  // Install Now cannot grow the stack.
  //
  // WHETHER TO SKIP THE DOWNLOAD IS DECIDED BY applyOnlyForAction(), NOT BY A
  // LITERAL HERE. A mutation flipping a literal in this loop came back green,
  // because nothing in this file can be executed by the suite. The decision
  // therefore lives in lib/update-client.js, where it is driven for real.
  let next = action;
  for (;;) {
    let outcome;
    try {
      outcome = await runInstall(baseUrl, {
        applyOnly: applyOnlyForAction(next),
        // Called ONLY when the label actually changes — the throttling lives in
        // the client and is asserted there, so the menu is rebuilt about a
        // hundred times over a 140 MB download rather than five hundred.
        onLabel: (label) => { updateInstallLabel = label; applyMenu(); },
        onProgress: (job) => updWindow.progress(job),
      });
    } catch (err) {
      // `runInstall` has its own total catch and does not reject, so this is
      // belt and braces. It exists so that no path can leave the menu item
      // stuck on "Downloading Update…" and permanently disabled.
      updWindow.finish({ ok: false });
      updateInstallLabel = null;
      applyMenu();
      throw err;
    }

    // SUCCESS ENDS WITH THIS PROCESS GONE. There is nobody to show a dialog to,
    // and the new app must not open one nobody asked for. The label is
    // deliberately left saying "Installing Update…" — it is the last true thing
    // the menu can say, and rebuilding a menu during shutdown buys nothing.
    if (!outcome || outcome.ok === true) { updWindow.finish(outcome); return; }

    updWindow.finish(outcome);
    updateInstallLabel = null;
    applyMenu();

    const verdict = describeInstallOutcome(outcome);
    const response = await showUpdateDialog(verdict);
    if (response !== ACTION_ID || !verdict.action) return;
    if (verdict.action.type === 'open-url') { await shell.openExternal(verdict.action.url); return; }
    if (!applyOnlyForAction(verdict.action)) return;

    next = verdict.action;
    updWindow.open(baseUrl, next);
    updateInstallLabel = UPDATE_LABEL_PENDING;
    applyMenu();
  }
}

// ── 2c. The menubar widget ───────────────────────────────────────────────────
//
// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║  THE DECISIONS ARE IN lib/tray-*.js. ONLY THE WIRING IS HERE.             ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
//
// Same split, and the same reason, as the application menu above: Electron is
// not an offline-suite dependency, so nothing in this file can be EXECUTED by
// `npm test`. The rows, the marks, when to read, where a press leads and the mode
// live in lib/, where scripts/test-tray-*.js run them for real. What is left here
// is the handful of Electron calls that cannot be anywhere else.
//
// ── THE TRAY IS CREATED IN THE MAIN PROCESS, NEVER A HELPER ─────────────────
//
// Apple documents apps whose status item never appeared because a second bare
// executable inside Contents/MacOS/ owned it. `new Tray()` here is the main one.
//
// ── IT HAS NO WORK OF ITS OWN ───────────────────────────────────────────────
//
// No poll, no second file watch, no request. It reads when it is opened, and once
// when the app says something happened: Home was read, the app's own tick brought
// or sent something (src/brain/widget-signal.js), or the usage log in the already-
// watched settings folder changed. One one-shot unref'd timeout (createWorkExpiry
// in lib/tray-reader.js) repaints the icon when the middle dot expires.

/**
 * The widget's source: `glance()` and the app's words, from the server's own module
 * instances (one realm, the same APP_ROOT specifiers, so no HTTP hop).
 */
async function resolveWidgetSource() {
  const load = (...rel) => import(pathToFileURL(path.join(APP_ROOT, 'src', ...rel)).href);
  try {
    const [{ glance }, words, { fmtAge }, { onWidgetSignal }] = await Promise.all([
      load('brain', 'glance.js'), load('public', 'next', 'shared', 'words.js'),
      load('public', 'next', 'shared', 'format.js'), load('brain', 'widget-signal.js'),
    ]);
    return { glance, words, age: (iso) => fmtAge(iso, Date.now()), onWidgetSignal };
  } catch (err) {
    trayLog('tray: the widget has no source: ' + ((err && err.message) || String(err)));
    return null;
  }
}

/** The current mode, read from the app's OWN config module. Never from the
 *  renderer, and never waited on: the value is needed BEFORE the tray and the
 *  window exist, and at that point there is no renderer to ask. */
async function readBackgroundMode() {
  try {
    const mod = await import(
      pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'config.js')).href);
    // Whichever shape the config module exposes. resolveBackgroundMode()
    // accepts a bare string OR a whole config object and answers 'window' for
    // anything it does not recognise, so no branch here can produce a wrong
    // mode — only a default one.
    if (typeof mod.getBackgroundMode === 'function') return resolveBackgroundMode(mod.getBackgroundMode());
    if (typeof mod.getConfig === 'function') return resolveBackgroundMode(mod.getConfig());
  } catch { /* fall through to the safe default */ }
  return resolveBackgroundMode(null);
}

/**
 * Is the SYSTEM menu bar in dark appearance?
 *
 * Deliberately NOT `nativeTheme.shouldUseDarkColors`, which this app pins to
 * `dark` for its own window (measured on Electron 43.5.0: that setter makes both
 * shouldUseDarkColors and getEffectiveAppearance() say dark on a light Mac). Reads
 * the system default, which that override cannot reach.
 * Absent or empty means light, which is macOS's own encoding.
 */
function menuAppearanceIsDark() {
  // WINDOWS: `getUserDefault` is a macOS API. A Windows tray menu is drawn by
  // Electron in the APP's theme, which boot() pins dark — so on win32 the app
  // theme IS the menu's theme, and nativeTheme is the right source there
  // (the opposite of the Mac case argued above). Not yet seen on a PC; it is
  // on the human check list. darwin never takes this branch.
  if (TRAY_UI.menuTheme === 'native-theme') {
    try { return nativeTheme.shouldUseDarkColors === true; } catch { return false; }
  }
  try {
    return systemPreferences.getUserDefault('AppleInterfaceStyle', 'string') === 'Dark';
  } catch {
    // A refusal here must fail toward LIGHT: it is macOS's default appearance,
    // and the light palette on a dark bar is a legibility loss, while the dark
    // palette on a light bar is the defect being fixed.
    return false;
  }
}

/** The rows for the last reading. `stale`: it was not read for this press, so it says its age. */
function widgetRows(reading, { stale = false, reading: onItsWay = false } = {}) {
  return glanceRows(reading, { words: widgetSource.words, age: widgetSource.age, stale, reading: onItsWay }).rows;
}

/** The icon: four states (idle, work, needs, both — tray-glance.js dotOf). Set again only when it changed. */
function paintTrayIcon() {
  if (!tray || tray.isDestroyed()) return;
  const reading = glanceReader && glanceReader.last();
  const clock = Date.now();
  const { state, tip } = dotOf(reading, widgetSource && widgetSource.words, clock, lastCallAt);
  const darkTaskbar = taskbarIsDark();
  const key = trayIconKey(process.platform, state, darkTaskbar);
  if (key !== trayGlyph) {
    trayGlyph = key;
    tray.setImage(trayImage(state, darkTaskbar));
  }
  if (tip !== trayTip) {
    trayTip = tip;
    tray.setToolTip(tip);
  }
  if (workExpiry) workExpiry.arm(callLitUntil(lastCallAt, clock));
}

/** After every reading: the dot, and an open popover in place. */
function onGlance() {
  paintTrayIcon();
  if (popoverIsOpen(trayPopover)) publishPopover();
}

/** Something happened that this app did anyway (src/brain/widget-signal.js). */
const tickSeen = {};
function onWidgetEvent(kind, data) {
  if (!glanceReader) return;
  if (kind === 'home' && data && data.press === true) { glanceReader.press(); return; }   // he pressed: the dot answers at once
  if (kind === 'home' || (kind === 'travel' && tickBroughtNews(data, tickSeen))) glanceReader.news();
}

/** Show the native menu: the Mac's widget; on Windows the right click and the popover's fallback. */
function showNativeMenu(reading, fresh) {
  if (!tray || tray.isDestroyed()) return;
  const dark = menuAppearanceIsDark();
  trayMenu = Menu.buildFromTemplate(widgetMenuTemplate(widgetRows(reading, { stale: !fresh }), {
    platform: process.platform, press: openPlace, icon: (mark) => menuImage(menuMark(mark, dark)),
  }));
  tray.popUpContextMenu(trayMenu);
}

/**
 * Windows: the last reading into the popover (no I/O). Its marks and its page follow
 * the SYSTEM mode, as Windows' own flyouts do (owner D3), never the app's pinned dark.
 */
function publishPopover() {
  if (!trayPopover || !trayPopoverGate) return;
  try {
    const reading = glanceReader.last();
    const old = !!reading && Date.now() - Date.parse(reading.readAt) > 60000;
    const rows = widgetRows(reading, { stale: old || (!!reading && glanceFailed), reading: !reading && !glanceFailed });
    trayPopover.update(trayPopoverGate.publish(widgetPopover(rows, { theme: taskbarIsDark() ? 'dark' : 'light', press: openPlace })));
  } catch (err) {
    trayLog('tray-popover: the payload could not be built: ' + ((err && err.message) || String(err)));
  }
}

/** Read for an open popover. No answer: the earlier lines stay with their time, or it says it could not read. */
let glanceFailed = false;
function refreshPopover() {
  glanceFailed = false;
  glanceReader.refresh().then((r) => {
    glanceFailed = !r;
    if (!r && popoverIsOpen(trayPopover)) publishPopover();
  });
}

/** Windows, a LEFT click: publish, then open or close the popover at the icon. */
function showTrayPopover() {
  if (!tray || tray.isDestroyed()) return;
  popoverLeftClick({
    popover: trayPopover,
    publish: publishPopover,
    popMenu: popTrayMenu,
    refresh: refreshPopover,
    trayBounds: () => tray.getBounds(),
  });
}

/** One line to curator.log (the popover's fallbacks; the CI self-test). */
function trayLog(line) {
  appendDesktopLogLine({ logsDir, line, fs: { appendFileSync, mkdirSync } });
}

/** CI only (windows-latest): see lib/tray-popover-shell.js. Never on a person's app. */
function maybeRunPopoverSelfTest() {
  if (trayPopoverSelfTestStarted || !trayPopover) return;
  if (!popoverSelfTestRequested(process.env, process.platform)) return;
  trayPopoverSelfTestStarted = true;
  trayPopoverSelfTestRunning = true;
  void runTrayPopoverSelfTest({
    popover: trayPopover,
    publish: publishPopover,
    getTrayBounds: () => { try { return tray && !tray.isDestroyed() ? tray.getBounds() : undefined; } catch { return undefined; } },
    workAreaFor: (b) => { try { return screen.getDisplayMatching(b).workArea; } catch { return null; } },
  }).then((r) => trayLog(r.line)).finally(() => { trayPopoverSelfTestRunning = false; });
}

/** A colour mark (lib/menu-marks.js) as a menu item's image. A missing one never costs the row. */
function menuImage(spec) {
  if (!spec) return null;
  try {
    const img = nativeImage.createFromBuffer(spec.at(1), { scaleFactor: 1 });
    for (const scaleFactor of [1.5, 2, 3]) img.addRepresentation({ scaleFactor, buffer: spec.at(scaleFactor) });
    return img;
  } catch {
    return null;
  }
}

/**
 * WINDOWS: is the TASKBAR dark? `shouldUseDarkColorsForSystemIntegratedUI` is
 * the system theme on Windows (the taskbar's), documented as distinct from the
 * app theme boot() pins dark. null on darwin, where macOS tints the template
 * glyph itself. A read that throws counts as dark, the Windows default.
 * Read on every render (a registry read, no I/O worth the name), so a taskbar
 * switch is picked up even if `nativeTheme`'s `updated` never fires for it.
 */
function taskbarIsDark() {
  if (TRAY_UI.iconTheme !== 'system-integrated-ui') return null;
  try { return nativeTheme.shouldUseDarkColorsForSystemIntegratedUI !== false; } catch { return true; }
}

/** The template image for a glyph state. Generated, not shipped — see
 *  lib/tray-icon.js for why, and for why it is greyscale+alpha. */
function trayImage(state, darkTaskbar) {
  // WINDOWS: the Mac glyph (idle / work / needs / both) drawn in the taskbar's
  // ink (lib/tray-icon-win.js), at 16/24/32 px, and NEVER a template: Windows
  // does not tint, so the ink is chosen there instead.
  if (!TRAY_UI.templateImage) {
    const win = winTrayIconPngs(state, { darkTaskbar });
    const [first, ...rest] = win.reps;
    const wimg = nativeImage.createFromBuffer(first.buffer, { scaleFactor: first.scale });
    for (const r of rest) wimg.addRepresentation({ scaleFactor: r.scale, buffer: r.buffer });
    return wimg;
  }
  const png = trayIconPngs(state);
  const img = nativeImage.createFromBuffer(png.scale1, { scaleFactor: 1 });
  img.addRepresentation({ scaleFactor: 2, buffer: png.scale2 });
  // WITHOUT THIS THE GLYPH IS A BLACK BLOB ON A DARK MENU BAR. A template
  // image is tinted by macOS for the current bar — light, dark, tinted
  // wallpaper, and the inverted state while the menu is open. Correct pixels
  // are necessary and not sufficient; this call is the rest of it.
  img.setTemplateImage(true);
  return img;
}

/** A press in the widget: the window, then the row's own place (lib/tray-place.js). Null: just the window. */
async function openPlace(target) {
  revealWindow();
  if (!target || !mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.webContents.isLoading()) await waitForLoad(mainWindow.webContents);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try { await mainWindow.webContents.executeJavaScript(placeScript(target), true); } catch (err) {
    trayLog('tray: the place could not be opened: ' + ((err && err.message) || String(err)));
  }
}

/** Create the tray icon. The middle dot tails the usage log; full readings happen when opened or on news. */
function startTray() {
  if (tray) return;
  const darkTaskbarAtStart = taskbarIsDark();
  trayGlyph = trayIconKey(process.platform, 'idle', darkTaskbarAtStart);
  trayTip = 'The Curator';
  tray = new Tray(trayImage('idle', darkTaskbarAtStart));
  tray.setToolTip(trayTip);

  if (!widgetSource) {
    for (const event of ['click', 'right-click']) tray.on(event, () => revealWindow());
    return;
  }
  glanceReader = createGlanceReader({ read: () => widgetSource.glance(), onReading: onGlance });
  openTrayMenu = createMenuOpener({ reader: glanceReader, show: showNativeMenu });
  workExpiry = createWorkExpiry({ onExpire: paintTrayIcon });
  if (watchedUsageLogFile) {
    callTail = createCallTail({ file: watchedUsageLogFile, onCall: (at) => { lastCallAt = at; paintTrayIcon(); } });
    callTail.check();
  }
  widgetSource.onWidgetSignal(onWidgetEvent);

  // Windows: the icon is drawn in the taskbar's ink, so a theme switch draws it
  // again. macOS tints the template itself, and a menu is built at each press.
  nativeTheme.on('updated', paintTrayIcon);
  // A timeout does not run while the computer sleeps: the dot of an agent that stopped before goes out on waking.
  powerMonitor.on('resume', paintTrayIcon);
  if (TRAY_UI.leftClick === 'popover') {
    trayPopoverGate = createPopoverActionGate();
    try {
      trayPopover = createTrayPopover({
        BrowserWindow, screen, session, ipcMain,
        gate: trayPopoverGate,
        pagePath: path.join(APP_ROOT, 'src', 'public', 'next', 'tray-popover.html'),
        preloadPath: path.join(__dirname, 'lib', 'tray-popover-preload.js'),
        isPackaged: app.isPackaged,
        platform: process.platform,
        // NEVER app.exit(): `before-quit` carries the write-status guard.
        quit: () => app.quit(),
        // A log-off closes every window: the popover must not hold it open.
        isQuitting: () => quitAuthorised || sessionEnding,
        // This click gets the native menu instead — except during the
        // CI self-test, where a popped native menu would block the runner.
        onFallback: popoverFallbackHandler({ popMenu: popTrayMenu, selfTestRunning: () => trayPopoverSelfTestRunning }),
        log: trayLog,
        getTrayBounds: () => { try { return tray && !tray.isDestroyed() ? tray.getBounds() : undefined; } catch { return undefined; } },
      });
    } catch (err) {
      trayPopover = null;
      trayLog('tray-popover: could not be created (the left click opens the native menu): ' + ((err && err.message) || String(err)));
    }
  }
  const clicks = trayClickHandlers(process.platform, { openMenu: popTrayMenu, showPopover: showTrayPopover });
  for (const [event, handler] of Object.entries(clicks)) tray.on(event, handler);
  if (trayPopover) maybeRunPopoverSelfTest();
}

/** Open the native menu (both platforms). A tray handler must not take the process with it. */
function popTrayMenu() {
  if (!tray || tray.isDestroyed() || !openTrayMenu) return;
  // 'menu': this click's answer IS the menu, so a waiting popover is cancelled
  // without a second fallback menu.
  if (trayPopover) trayPopover.hide('menu');
  openTrayMenu().catch((err) => trayLog('tray: the menu could not be shown: ' + ((err && err.message) || String(err))));
}

/** Windows: close the popover's window and its IPC for good. */
function destroyTrayPopover() {
  if (trayPopover) { try { trayPopover.destroy(); } catch { /* best effort */ } }
  trayPopover = null;
  trayPopoverGate = null;
}

/** Tear the tray down. */
function stopTray() {
  destroyTrayPopover();
  nativeTheme.removeListener('updated', paintTrayIcon);
  powerMonitor.removeListener('resume', paintTrayIcon);
  if (widgetSource) widgetSource.onWidgetSignal(null);
  if (callTail) { callTail.stop(); callTail = null; }
  lastCallAt = null;
  if (workExpiry) { workExpiry.stop(); workExpiry = null; }
  if (glanceReader) { glanceReader.stop(); glanceReader = null; }
  openTrayMenu = null;
  trayMenu = null;
  if (tray && !tray.isDestroyed()) tray.destroy();
  tray = null;
  trayGlyph = null;
  trayTip = null;
}

/**
 * Apply a background mode, from any other mode, idempotently.
 *
 * The transition itself is computed by `planModeTransition()` — a pure function
 * the suite drives over the whole 3x3 matrix — so this is nine cases decided in
 * a file that can be executed and applied in a file that cannot.
 */
function applyBackgroundMode(next) {
  const plan = planModeTransition(appliedMode, next);
  if (!plan.changed) return plan;
  if (plan.destroyTray) stopTray();
  if (plan.createTray) startTray();
  // TURNING IT OFF MUST NEVER LEAVE SOMEBODY WITH NO VISIBLE APP. Going back to
  // `window` mode shows the window, so the transition always ends with
  // something on screen rather than with a running process and no affordance.
  if (plan.revealWindow) revealWindow();
  // plan.hideDock is always false today — lib/background-mode.js holds
  // `tray-only` back deliberately and says so in `plan.hedged`. There is no
  // dock call here because there is no tested transition to make it with.
  appliedMode = plan.to;
  return plan;
}

/**
 * Notice a Settings flip without a restart, and (when in the same folder) a
 * change to the MCP usage log so the tray icon hears of an agent on this
 * computer without opening a second watch.
 *
 * Runs in EVERY mode, including `window`, because it is what notices the mode
 * being turned ON. While the widget is off `callTail` and `glanceReader` are
 * null, so a usage log change does nothing. It is one non-recursive watch on
 * one directory with exact basename filters, which is the cheapest thing in
 * this file.
 *
 * The DIRECTORY and not the file: config is written with `writeFileAtomic`, a
 * temp file plus a rename, and a watch on an inode that gets renamed over stops
 * delivering events silently.
 */
function startConfigWatch(configFile, usageLogFile) {
  if (configWatcher || !configFile) return;
  const dir = path.dirname(configFile);
  const sameDir = typeof usageLogFile === 'string' && usageLogFile && path.dirname(usageLogFile) === dir;
  watchedUsageLogFile = sameDir ? usageLogFile : null;
  configWatcher = createConfigWatcher({
    dir,
    basename: path.basename(configFile),
    ...(sameDir ? {
      usageBasename: path.basename(usageLogFile),
      onUsageChange: () => {
        if (callTail) callTail.check();
        if (glanceReader) glanceReader.news();
      },
    } : {}),
    watch: fsWatch,
    onChange: async () => { applyBackgroundMode(await readBackgroundMode()); },
  });
  configWatcher.start();
}

// ── 3. The window ────────────────────────────────────────────────────────────
//
// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║  WHY THERE IS A REAL TITLE BAR, AND WHY hiddenInset CANNOT COME BACK      ║
// ║  UNTIL THE APP'S OWN CSS CARRIES A DRAG REGION.                           ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
//
// v3.30.0 shipped `titleBarStyle: 'hiddenInset'` and it produced three defects
// at once, all reported from the packaged app on first use:
//
//   1. macOS drew the traffic lights OVER the web content. Measured in the
//      running app: the rail is (0,0,60x860) and its logo mark is
//      (17,12,26x26) — the exact rectangle hiddenInset puts the close/
//      minimise/zoom buttons in. The screenshot shows red and yellow sitting
//      ON the mark and green escaped onto the "Chat" heading.
//   2. Nothing was draggable. Measured, not assumed: a CDP sweep of every
//      element in the live renderer found `-webkit-app-region: drag` on ZERO
//      of them. hiddenInset removes the title bar and hands the app the job of
//      replacing it; the app never took the job.
//   3. The window was hard to grab to resize, which is the same wound — with
//      no title bar and no drag region, the only handle on a 1280x860 window
//      is a ~4px border the user has to hunt for.
//
// ── WHY NOT trafficLightPosition ────────────────────────────────────────────
//
// It fixes (1) only if there is somewhere free to put the buttons, and in this
// shell there is not. The Curator's navigation is a VERTICAL rail spanning
// y 0 -> 860 at x 0 -> 60; there is no empty horizontal strip anywhere along
// the top. Move the lights down and they land on the rail's own nav buttons;
// move them right and they land on the view header. Making room means adding a
// top inset to the app's layout — a change in `src/public/next/**`, which is
// not this file's to make. And it fixes neither (2) nor (3) at all.
//
// ── WHY NOT titleBarStyle:'hidden' + titleBarOverlay ────────────────────────
//
// Checked against the installed Electron's own typings rather than from
// memory: `TitleBarOverlay.color` and `.symbolColor` are `@platform
// win32,linux`. On macOS the option only switches ON the Window Controls
// Overlay CSS environment variables and the `navigator.windowControlsOverlay`
// API — it paints nothing and it creates no drag region. Consuming those env
// vars is, again, app CSS.
//
// ── WHY NOT INJECT THE DRAG REGION WITH webContents.insertCSS ───────────────
//
// It is the one option that stays inside this file, and it was rejected on
// three counts, not on taste:
//   · It would have to be keyed on the app's own selectors (`#rail`, the
//     header) while another agent is editing those files this wave. The day
//     one is renamed the window silently stops being draggable, and the guard
//     could only ever assert that a CSS STRING was inserted — it cannot assert
//     the selector matched anything. That is precisely the vacuous source scan
//     this repo keeps re-learning about.
//   · `-webkit-app-region: drag` makes every descendant unclickable unless
//     each is walked back with `no-drag`. The zone in question contains the
//     logo and all five rail buttons — the app's primary navigation. Getting
//     one selector wrong trades a cosmetic defect for a dead nav.
//   · It still would not fix (1). The overlap needs the app's content pushed
//     down, which is a layout change, not an injected rule.
//
// A frameless design is the right long-term answer and it belongs with the app
// CSS that has to carry it. Until then the title bar does all three jobs
// correctly and immediately: the buttons get their own strip, the whole bar is
// a drag handle a first-time user does not have to be taught, and the window
// gains the standard double-click-to-zoom the previous build also lacked.
function createWindow() {
  const workAreas = screen.getAllDisplays().map((d) => d.workArea);
  const wanted = sanitizeWindowState(readWindowState(app.getPath('userData')), workAreas);

  mainWindow = new BrowserWindow({
    width: wanted.width,
    height: wanted.height,
    // Both or neither — sanitizeWindowState drops a position it cannot prove
    // is still reachable, and an absent x/y makes the OS centre the window.
    ...(Number.isInteger(wanted.x) && Number.isInteger(wanted.y) ? { x: wanted.x, y: wanted.y } : {}),
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    show: false,
    // `titleBarStyle` is stated rather than omitted. 'default' IS the default,
    // so this line changes no behaviour on its own — it exists so that the
    // reasoning above has something to hang on, and so the guard suite can
    // assert the value rather than assert an absence.
    titleBarStyle: 'default',
    backgroundColor: '#12121a',
    webPreferences: {
      // The renderer is the app's OWN frontend, served over loopback. It has
      // never needed Node and must not get it: everything it does goes through
      // the HTTP API, which is the surface that carries the guards.
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      v8CacheOptions: MAIN_WINDOW_V8_CACHE,   // lib/browser-cache.js
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  refuseDevicePermissions(mainWindow.webContents.session);   // no camera, microphone or location
  if (wanted.maximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  // Windows: the app's window coming forward hides the tray popover (except
  // right after it was shown — the controller's MAIN_FOCUS_GRACE_MS).
  mainWindow.on('focus', () => { if (trayPopover) trayPopover.mainWindowFocused(); });

  // ── Remember size and position ───────────────────────────────────────────
  //
  // Saved on a debounce from move/resize rather than only on close, because
  // only-on-close loses everything to a crash or a Force Quit — and Force Quit
  // is exactly what a user reaches for when something has gone wrong, i.e. the
  // moment they are most likely to relaunch and notice.
  //
  // getNormalBounds(), not getBounds(): while maximised the latter reports the
  // screen, which would overwrite the size the user actually chose with one
  // they never picked.
  let saveTimer = null;
  const persist = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    // Full screen is not persisted (see lib/window-state.js) and its bounds
    // are the display, so skip the sample entirely rather than record it.
    if (mainWindow.isFullScreen()) return;
    writeWindowState(app.getPath('userData'), serializeWindowState(
      mainWindow.getNormalBounds(), { maximized: mainWindow.isMaximized() },
    ));
  };
  const persistSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 400);
  };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) mainWindow.on(ev, persistSoon);
  // 'close' fires while the window still exists; 'closed' is too late to read
  // bounds off it. Cancel the pending debounce so it cannot fire afterwards
  // against a destroyed window.
  mainWindow.on('close', () => { clearTimeout(saveTimer); persist(); });

  // ── ⌘W must not strand the app ───────────────────────────────────────────
  //
  // The DEFAULT Electron menu was dumped from a running Electron 43.5.0 rather
  // than recalled: File holds exactly one item, "Close Window" (⌘W, role
  // `close`), and NOTHING in the whole menu creates a window. With
  // `window-all-closed` correctly not quitting on darwin, ⌘W therefore left a
  // running, windowless app whose only route back was a Dock click — a gesture
  // that is real (`activate`, below) but undiscoverable, and an app whose
  // window vanished reads as an app that quit.
  //
  // Fixed here rather than by rebuilding the menu, which this pass is not for:
  // on macOS a close that is not part of a quit HIDES the window instead of
  // destroying it. The Dock icon, ⌘Tab and a second launch all bring it back —
  // and bring it back with the renderer's state intact, which destroying and
  // re-creating would have thrown away. `quitAuthorised` is what keeps ⌘Q
  // working: during a real quit the close is allowed through.
  //
  // Scoped to darwin because on Windows and Linux closing the last window
  // SHOULD quit, which is what the window-all-closed handler below does.
  mainWindow.on('close', (event) => {
    if (quitAuthorised || process.platform !== 'darwin') return;
    event.preventDefault();
    mainWindow.hide();
  });

  // ── WINDOWS: the X hides to the tray ONLY while the tray icon is there ────
  //
  // A SECOND listener rather than an edit to the Mac's one above, which stays
  // character for character as it was. The decision is closeHidesToTray() in
  // lib/shell-platform.js, executed by the suite; it answers false on every
  // platform but win32, so this listener does nothing on a Mac.
  //
  // Without a tray the close goes through: the last window closes,
  // `window-all-closed` calls app.quit(), and `before-quit` runs the
  // write-status guard — the X button never cuts off a paid ingest.
  // While Windows is logging off or shutting down a hide would hold the
  // session open, so `session-end` (a Windows-only window event) lets every
  // later close through.
  mainWindow.on('session-end', () => { sessionEnding = true; });
  mainWindow.on('close', (event) => {
    if (!closeHidesToTray({
      platform: process.platform,
      quitAuthorised,
      trayActive: !!(tray && !tray.isDestroyed()),
      sessionEnding,
    })) return;
    event.preventDefault();
    mainWindow.hide();
  });

  // ── WINDOWS, no tray: ask the quit question BEFORE the window goes ───────
  //
  // A THIRD listener, for the same reason as the one above. Without it the X
  // destroyed the window first and `before-quit` asked "Quit now?" afterwards,
  // so "Keep working" left an invisible process (no window, no tray, no
  // taskbar button). closeAsksQuitFirst() (lib/shell-platform.js, executed by
  // the suite) answers false on every platform but win32, while the tray hide
  // above applies, during an authorised quit and while Windows logs off.
  mainWindow.on('close', (event) => {
    if (!closeAsksQuitFirst({
      platform: process.platform,
      quitAuthorised,
      trayActive: !!(tray && !tray.isDestroyed()),
      sessionEnding,
    })) return;
    event.preventDefault();
    app.quit();
  });

  // Anything the page tries to open in a new window goes to the real browser.
  // Without this, an external link opens a chrome-less Electron window with no
  // address bar, which is both a bad experience and a phishing surface.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // ── The window never leaves the app ──────────────────────────────────────
  //
  // THE CASE THIS EXISTS FOR IS A DROPPED FILE. The default action for a file
  // dropped anywhere on a page is to NAVIGATE to it, and that default is what
  // a drop zone's `preventDefault` is suppressing. Miss the zone by a few
  // pixels — or hit a zone whose listeners are broken, which is exactly the
  // v3.46 Ingest defect this shipped alongside — and Electron loads
  // `file:///Users/…/whatever.pdf` into the main window. There is no address
  // bar, no Back that a user would think to reach for, and no error: the app
  // is simply gone until it is relaunched. The renderer-side guards in
  // views/ingest.js are the first layer and cover the view where dragging is
  // a thing users do; this is the layer that covers every other view, every
  // drag of a link or an image, and any renderer bug that gets past the first.
  //
  // SAME-ORIGIN IS ALLOWED THROUGH, and the app relies on that: Settings'
  // post-update `location.reload()` and the boot-failure panel's reload button
  // both stay on `baseUrl`. In-app view changes never reach here at all — the
  // /next shell navigates with the history API, which fires no `will-navigate`.
  //
  // An external http(s) URL is opened in the real browser rather than merely
  // refused, matching setWindowOpenHandler above: the two paths differ only in
  // whether the page asked for a new window, and a user who clicks a link
  // should get the same outcome either way. Anything else — file:, data:,
  // blob: — is refused outright and nothing is offered, because there is no
  // honest destination for it.
  const staysInApp = (url) => {
    if (!baseUrl) return false;
    try { return new URL(url).origin === new URL(baseUrl).origin; } catch { return false; }
  };
  const refuseForeignNavigation = (event, url) => {
    if (staysInApp(url)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  };
  mainWindow.webContents.on('will-navigate', refuseForeignNavigation);
  // `will-frame-navigate` (Electron >= 22) covers iframes, which
  // `will-navigate` does not. The app ships no iframe today, so this is a
  // guard against a future one rather than a fix for anything live — and it is
  // registered defensively, because a listener for an event name a build does
  // not emit is inert, whereas assuming the event exists is not something this
  // file can test (Electron is never loaded by the offline suite).
  mainWindow.webContents.on('will-frame-navigate', (details) => {
    refuseForeignNavigation(details, details && details.url);
  });

  mainWindow.loadURL(baseUrl);
}
// ── Restart ──────────────────────────────────────────────────────────────────
//
// There is NO interceptor here any more, and its absence is the point.
//
// This file previously cancelled `POST /api/restart` at the HTTP layer with
// `session.webRequest.onBeforeRequest`, because the route spawned
// `process.execPath` — which under Electron is the app binary, so it produced a
// second window rather than a server. That was a workaround and said so.
//
// The route now branches on the `restartStyle` capability and calls the
// `relaunch` hook registered above. The interceptor had to GO rather than stay
// as belt-and-braces: it cancelled the request BEFORE Express, so the real
// branch could never run and the workaround would have silently won. Two
// mechanisms for one job, where the worse one executes first, is not redundancy.
//
// It also only ever caught the RENDERER. A restart from curl, a script or the
// MCP took the broken path; the route-level branch covers all of them.


// ── 4. Quit ──────────────────────────────────────────────────────────────────
//
// ⌘Q is one keystroke. A multi-phase ingest is 20+ paid LLM calls over several
// minutes. `GET /api/write-status` (v3.26.0) exists precisely so this handler
// can tell those apart; the decision itself is in lib/quit-decision.js so it
// can be tested without a window. Read that file for why `safeToQuit: null`
// is its own case rather than being folded into "safe" or "busy".
app.on('before-quit', (event) => {
  if (quitAuthorised) { destroyTrayPopover(); return; }
  event.preventDefault();
  if (quitCheckInFlight) return;
  quitCheckInFlight = true;

  (async () => {
    const status = baseUrl ? await fetchWriteStatus(baseUrl) : null;
    const decision = decideQuit(status);

    if (decision.action === 'quit') {
      quitAuthorised = true;
      app.quit();
      return;
    }

    const lines = [decision.detail];
    if (decision.operations.length) {
      lines.push('', ...decision.operations);
      const hidden = decision.operationsTotal - decision.operations.length;
      if (hidden > 0) lines.push(`…and ${hidden} more`);
    }

    // Window-modal when there is a window, app-modal when there is not. Passing
    // `undefined` as the window argument is not the same call signature and is
    // not worth relying on.
    const opts = {
      type: 'warning',
      buttons: ['Keep working', 'Quit anyway'],
      // Both defaults point at the SAFE option. A dialog that defaults to the
      // destructive button turns "⌘Q, Return" into data loss.
      defaultId: decision.defaultIsQuit ? 1 : 0,
      cancelId: 0,
      title: 'Quit The Curator?',
      message: 'Quit now?',
      detail: lines.join('\n'),
    };
    // darwin: attach whenever a window exists, exactly as before. Windows:
    // only while it is on screen — a box owned by a window hidden to the tray
    // could not be seen (attachDialogToWindow in lib/shell-platform.js).
    const live = !!(mainWindow && !mainWindow.isDestroyed());
    const attach = attachDialogToWindow({
      platform: process.platform,
      hasWindow: !!mainWindow,
      visible: live && mainWindow.isVisible(),
      minimized: live && mainWindow.isMinimized(),
    });
    const { response } = attach
      ? await dialog.showMessageBox(mainWindow, opts)
      : await dialog.showMessageBox(opts);

    if (response === 1) {
      quitAuthorised = true;
      app.quit();
    } else {
      keepReachableAfterKeepWorking();
    }
  })()
    .catch((err) => {
      // A failure to ASK is not a licence to quit. Leave the app running and
      // say why — the user can try again, or quit from the Dock.
      console.error('[The Curator] quit check failed:', (err && err.stack) || err);
      dialog.showErrorBox('Could not check for writes in progress',
        dialogText(QUIT_CHECK_MAIN, err, dialogSanitizer));
      keepReachableAfterKeepWorking();
    })
    .finally(() => { quitCheckInFlight = false; });
});

/**
 * WINDOWS (audit minor 5): after "Keep working" (or a failed check), a process
 * with no window and no tray icon is unreachable, so the window comes back.
 * The close listener above normally keeps the window alive through the
 * question; this covers any other way the last window went first. Never on
 * macOS (the Dock reaches the app there), never while a tray icon is live.
 */
function keepReachableAfterKeepWorking() {
  if (process.platform !== 'win32') return;
  if (tray && !tray.isDestroyed()) return;
  if (!mainWindow || mainWindow.isDestroyed()) revealWindow();
}

// macOS convention: closing the last window does not quit the app.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => { revealWindow(); });

/**
 * Put the one window in front of the user, whatever state it is in.
 *
 * This is the single recovery path, reached from a Dock click (`activate`) and
 * from a second launch (`second-instance`). It has to cover THREE states, and
 * the pre-existing version covered only one of them:
 *
 *   destroyed   ⌘Q was never pressed but the window is gone     -> re-create
 *   hidden      ⌘W or the red button, since this release        -> show
 *   minimised   the yellow button or ⌘M                         -> restore
 *
 * The old handler tested `getAllWindows().length === 0`, which is FALSE for a
 * hidden window — so with the ⌘W fix above and nothing here, the Dock click
 * that used to re-create the window would have done nothing at all. The two
 * changes are a pair; neither is correct alone.
 */
function revealWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    // Only re-creatable once boot() has a URL to load. Before that there is
    // nothing to show and creating a window would race the server import.
    if (baseUrl) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

/**
 * WINDOWS (audit M1): true when the app refused to start because its program
 * files are incomplete — the box is shown and the app exits. The decision is
 * paths.js's own, through appFilesIncompleteBox (lib/shell-platform.js).
 */
async function refusedIncompleteWindowsInstall() {
  let pathsModule = null;
  try {
    pathsModule = await import(pathToFileURL(path.join(APP_ROOT, 'src', 'brain', 'paths.js')).href);
  } catch { pathsModule = null; }
  const refusal = appFilesIncompleteBox(pathsModule);
  if (!refusal) return false;
  dialog.showErrorBox(refusal.title, refusal.body);
  quitAuthorised = true;
  app.exit(1);
  return true;
}

function fatal(err) {
  // The full stack never goes into the dialog. It goes to curator.log FIRST
  // (scrubbed, the same file logger.js writes), because stderr is invisible in
  // a packaged app and Help › Show Logs is gone once the app exits; the dialog
  // then names that folder.
  console.error('[The Curator] fatal:', (err && err.stack) || err);
  const fatalLogsDir = logsDir || defaultLogsDir();
  // Name the log only when it was written: '' means the folder or the file
  // could not be written, and a person would look for a file that isn't there.
  const logFile = writeFatalLog({ err, logsDir: fatalLogsDir, sanitize: dialogSanitizer, fs: { appendFileSync, mkdirSync } });
  dialog.showErrorBox(
    'The Curator could not start',
    dialogText(fatalMain(fatalLogsDir, undefined, { logWritten: !!logFile }), err, dialogSanitizer)
  );
  app.exit(1);
}
