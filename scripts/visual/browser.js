/**
 * Locate and launch a Chromium-family browser for the visual harness.
 *
 * NO DEPENDENCY IS ADDED. We drive whatever Chrome/Chromium/Edge is already on
 * the machine, in headless mode, with a throwaway profile on an ephemeral
 * debugging port. If no browser is found we return null and the caller
 * SELF-SKIPS with exit 0 — the same contract a live suite uses for a missing
 * API key.
 *
 * PROCESS SAFETY (this repo has been burned here):
 * A previous agent killed the maintainer's live app with an over-broad pkill.
 * This module therefore only ever signals the exact ChildProcess it spawned.
 * There is no pkill, no killall, and no pattern matching against the process
 * table anywhere in this directory.
 */

import { spawn } from 'child_process';
import { existsSync, readFileSync, rmSync, mkdtempSync } from 'fs';
import path from 'path';
import os from 'os';
import { setTimeout as delay } from 'timers/promises';

// ── NO BROWSER OUTLIVES ITS RUN ────────────────────────────────────────────
// Headless Chromes were found running 17-21 HOURS after their suites ended.
// close() only runs on a path that reaches it, and a suite that throws, is
// interrupted or is SIGKILLed by the runner's timeout never does. Three nets,
// each signalling ONLY the exact pid this module spawned (never a pattern):
//   1. process 'exit' kills every still-live child synchronously;
//   2. SIGINT / SIGTERM / SIGHUP kill them and exit with the signal's code;
//   3. a detached watchdog shell per browser that ends it when THIS process
//      is gone, which is the only net that survives SIGKILL of the parent.
const LIVE_BROWSERS = new Set();
let netsInstalled = false;
function killLive() {
  for (const pid of LIVE_BROWSERS) { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
  LIVE_BROWSERS.clear();
}
function installNets() {
  if (netsInstalled) return;
  netsInstalled = true;
  process.on('exit', killLive);
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    // Exit ourselves only when nobody else is listening, so a suite's own
    // SIGINT cleanup (a tempdir, a server) still runs.
    process.on(sig, () => { killLive(); if (process.listenerCount(sig) <= 1) process.exit(code); });
  }
}
/** Exported for the test: the watchdog script, as an argv list for /bin/sh. */
export const WATCHDOG_SCRIPT =
  'while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 2; done; ' +
  'if kill -0 "$2" 2>/dev/null; then kill -TERM "$2" 2>/dev/null; sleep 2; kill -KILL "$2" 2>/dev/null; fi; exit 0';
export function liveBrowserPids() { return [...LIVE_BROWSERS]; }

/**
 * Candidate binaries, most-preferred first. An explicit
 * CURATOR_VISUAL_BROWSER always wins so a machine with a browser somewhere
 * unusual (or a CI image) can point at it without editing this list.
 */
export function browserCandidates() {
  const fromEnv = process.env.CURATOR_VISUAL_BROWSER;
  // An explicit override is AUTHORITATIVE, not a preference. Falling back to
  // the default list when the named binary is missing would silently measure a
  // browser the caller did not ask for, and would make the self-skip path
  // untestable. If you name it and it is not there, that is a skip.
  if (fromEnv) return [fromEnv];
  const list = [];
  if (process.platform === 'darwin') {
    list.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      path.join(os.homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    );
  } else {
    list.push(
      '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium', '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge', '/snap/bin/chromium',
    );
  }
  return list;
}

/** @returns {string|null} path to a usable browser binary, or null. */
export function findBrowser() {
  for (const c of browserCandidates()) {
    if (c && existsSync(c)) return c;
  }
  return null;
}

/**
 * Launch headless Chrome with remote debugging on an EPHEMERAL port
 * (--remote-debugging-port=0), reading the port Chrome actually chose out of
 * DevToolsActivePort in the throwaway profile. Port 0 matters: a fixed debug
 * port would collide with another agent's browser on a shared machine, and
 * this repo runs several agents at once.
 *
 * @returns {Promise<{binary, wsUrl, close}|null>} null when no browser exists.
 */
export async function launchBrowser({ headless = true, extraArgs = [] } = {}) {
  const binary = findBrowser();
  if (!binary) return null;

  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'curator-visual-profile-'));
  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    // A headless Chrome still has a window to the system, and an occluded one stops drawing.
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-default-apps',
    '--metrics-recording-only',
    '--no-sandbox',
    // NOTE: --hide-scrollbars is deliberately NOT passed. Scrollbar rendering
    // is a thing this app has actually shipped a bug about (v3.19.0), so
    // hiding it would blind the harness to the very class of defect it exists
    // to catch.
    // `extraArgs` (additive, default none): e.g. the Map's SwiftShader run
    // (e2e-constellation-render.mjs) asks for a software WebGL renderer.
    ...(Array.isArray(extraArgs) ? extraArgs.filter((a) => typeof a === 'string' && a.startsWith('--')) : []),
    'about:blank',
  ];
  if (headless) args.unshift('--headless=new');

  const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d.toString().slice(0, 2000); });
  child.on('error', () => { /* surfaced below as "never wrote DevToolsActivePort" */ });
  if (child.pid) {
    installNets();
    LIVE_BROWSERS.add(child.pid);
    child.on('exit', () => LIVE_BROWSERS.delete(child.pid));
    if (process.platform !== 'win32' && !process.env.CURATOR_TEST_NO_BROWSER_WATCHDOG) {
      try {
        const dog = spawn('/bin/sh', ['-c', WATCHDOG_SCRIPT, 'sh', String(process.pid), String(child.pid)], { detached: true, stdio: 'ignore' });
        dog.on('error', () => {});
        dog.unref();
      } catch { /* the in-process nets still apply */ }
    }
  }
  // THE DISPLAY MUST STAY ON WHILE THIS BROWSER RUNS (macOS). Measured: when the display
  // slept on its idle timer, the page went to visibilityState "hidden" and
  // requestAnimationFrame stopped for good, and neither focus emulation nor bringToFront
  // brought it back. A walk then failed at random or hung, and a short scene, over before
  // the timer, was always green. `caffeinate -w` ends with this browser and changes no setting.
  if (process.platform === 'darwin' && child.pid) {
    try { const keep = spawn('/usr/bin/caffeinate', ['-d', '-w', String(child.pid)], { stdio: 'ignore' }); keep.on('error', () => {}); keep.unref(); } catch { /* the run can still go, and says so if the page is hidden */ }
  }

  const portFile = path.join(profileDir, 'DevToolsActivePort');
  let wsUrl = null;
  for (let i = 0; i < 100; i++) {      // up to ~20s
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').split('\n');
      const port = lines[0]?.trim();
      const wsPath = lines[1]?.trim();
      if (port && wsPath) { wsUrl = `ws://127.0.0.1:${port}${wsPath}`; break; }
    }
    if (child.exitCode !== null) break;
    await delay(200);
  }

  const close = async () => {
    // Signal ONLY the process we spawned. Never a pattern, never a port sweep.
    if (child.exitCode === null && child.pid) {
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
      for (let i = 0; i < 25 && child.exitCode === null; i++) await delay(100);
      if (child.exitCode === null) { try { child.kill('SIGKILL'); } catch { /* gone */ } }
    }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* best effort */ }
  };

  if (!wsUrl) {
    await close();
    throw new Error(
      `Browser at ${binary} never published DevToolsActivePort.` +
      (stderr ? `\n  stderr: ${stderr.trim().slice(0, 500)}` : '')
    );
  }
  return { binary, wsUrl, pid: child.pid, close };
}
