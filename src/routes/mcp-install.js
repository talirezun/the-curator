/**
 * "My Curator in your tools" — status, plan and apply (v3.85.0 macOS; v3.86.0
 * adds Claude Desktop on Windows — every other tool stays copy-only there).
 *
 *   GET  /api/mcp/install/status  → every MCP-capable tool on this Mac and whether
 *                                   it is connected. READ-ONLY.
 *   POST /api/mcp/install/plan    → 410 `retired` since v4.17.0 (Setup › Connect
 *   POST /api/mcp/install/apply     your AI agent is the one installer). Before:
 *                                   {action, ids} → preview + token; {token} → write.
 *   POST /api/mcp/install/check-entry → {id} → starts the my-curator command
 *                                   that app's own file names — ONLY if it is
 *                                   this app's launcher or node + this
 *                                   install's mcp/server.js (v3.89.0), or, in
 *                                   the Windows app only, this app's own exe
 *                                   as Node + its server.js (shape (c); the
 *                                   rule is src/brain/mcp-check-entry.js).
 *                                   WRITES NOTHING.
 *
 * The write rules live in `src/brain/mcp-install.js` (read its header first).
 * This file adds the HTTP gate:
 *
 *   - ORIGIN REQUIRED on all three POSTs. The global guard in server.js lets a
 *     request with NO Origin through (curl, scripts); this surface writes other
 *     applications' files, so it is reachable only from the app's own page:
 *     missing Origin → 403 `origin_required`, a foreign one → 403
 *     `origin_refused`. The allowed origins are the loopback origins of the
 *     port the request actually arrived on.
 *   - macOS and Windows only: anything else → 409 `platform_unsupported`. On
 *     Windows only Claude Desktop is planned; another id is refused per item.
 *   - BODY ALLOW-LIST: only the named keys, ids from a fixed list. A path, an
 *     entry or any unknown key → 400 `bad_request`. Paths come only from the
 *     adapter table resolved against home.
 *   - ONE APPLY IN FLIGHT (409 `busy`; since the Setup release also across
 *     processes and across Setup's own Connect, through the installer's lock
 *     file), tokens single-use, 10-minute TTL, in
 *     memory, bound to the planned basis set.
 *   - Never called on load or poll: GET /status is the only read the panel
 *     makes on its own, and it writes nothing.
 *
 * `usedAt` comes from the usage log's canonical client ids. It is a LABEL
 * (src/brain/mcp-clients.js): it never changes a status or an offer.
 */
import express from 'express';
import { existsSync } from 'node:fs';
import { getDomainsDir } from '../brain/config.js';
import { getMcpLauncherPath, getMcpServerPath } from '../brain/mcp-launcher.js';
import { adapterFor, appNameFor, mcpEntryFor, harnessCatalogue } from '../brain/harness-adapters.js';
import { harnessRowLabel } from '../brain/harness-names.js';
import { tildeUnder, machineWord, collectMachineSetup, machineRowVerdicts, STATES } from '../brain/setup-check.js';
import { detectBridgeProcesses, bridgesByApp } from '../brain/mcp-bridge-status.js';
import { appPath, getSetupLockPath } from '../brain/paths.js';
import { acquireLock } from '../brain/setup-install/lock.js';
import { userErrorText } from '../brain/user-errors.js';
import { readUsageLinesUnion, summariseSessions } from '../brain/mcp-usage.js';
import {
  detectRunning, detectTools, detectWinAppx, detectWinClaudeRunning, detectClis, detectSurfaces, surfaceBins, cliBinFor,
} from '../brain/harness-detect.js';
import {
  ACTIONS, INSTALL_IDS, TOKEN_RE, TOKEN_TTL_MS, executeItem, inspectTool, installActionFor, installAppsDirs,
  installHome, installPlatform, isInstallCapableOn, mcpHarnessIds, newToken, planTool, publicItem, readManifest,
  reasonText, restoreCandidate, statusFor, targetsFor, defaultIO, displayFor, resolveWinClaude, winRoots, ourEntryIn,
  withLaunchEnv,
} from '../brain/mcp-install.js';
import { buildCuratorEntry, launchWritableState } from './mcp.js';
import { MAX_ENTRIES_PER_CHECK, runEntryCheck, vetEntry } from '../brain/mcp-check-entry.js';

const router = express.Router();

// ── Test seams (never set in production) ───────────────────────────────────
let _detectDeps = null;
let _io = null;
/** TEST-ONLY: inject the detector's probes (runPs, runShell, appsDirs, …). */
export function __setDetectDeps(d) { _detectDeps = d || null; }
/** TEST-ONLY: inject the executor's IO (e.g. a backup write that throws). */
export function __setInstallIO(io) { _io = io || null; }

let _bridgeDeps = null;
let _machineRows = null;
/** TEST-ONLY: inject the bridge reading's deps (execFile, sessions, current, …). */
export function __setBridgeDeps(d) { _bridgeDeps = d || null; }
/** TEST-ONLY: replace the Setup check's machine rows (an array, or a function of home). */
export function __setMachineRows(r) { _machineRows = r || null; }

function io() { return _io || defaultIO(); }

/**
 * The open bridges (v3.88.0). An isolated test process never lists the real
 * processes: without an injected seam it answers "not looked", exactly as
 * harness-detect's probes do under CURATOR_TEST_INSTALL_HOME.
 */
async function bridgeReading() {
  if (_bridgeDeps) return detectBridgeProcesses(_bridgeDeps);
  // Any isolated test process (either isolation variable) answers "not looked":
  // a real process list would make a suite's answer move with what is open.
  if (process.env.CURATOR_TEST_INSTALL_HOME || process.env.CURATOR_TEST_USER_DATA_DIR) {
    return { checked: false, reason: 'not read under test', running: 0, stale: [], bridges: [], current: null };
  }
  try { return await detectBridgeProcesses(); } catch (err) {
    // Nested, so the res.json wrapper never reaches it (v3.99.2): a raw shape
    // becomes the plain sentence; anything else is today's text.
    return { checked: false, reason: err ? userErrorText(err, err.message) : err, running: 0, stale: [], bridges: [], current: null };
  }
}

/** Context › Setup's per-app rows for this home — the source of the skill and readAlso verdicts. */
function machineRowsFor(home) {
  if (typeof _machineRows === 'function') return _machineRows(home);
  if (Array.isArray(_machineRows)) return _machineRows;
  if (!home) return [];
  try {
    const skills = appPath('skills');
    return collectMachineSetup({ home, repo: '', skillsDir: existsSync(skills) ? skills : null, domainsDir: getDomainsDir() });
  } catch { return []; }
}

const FIX_STATUSES = new Set(['needs-update', 'cant-read']);

/**
 * One row's verdict for the overview card and its row (v3.88.0). Decided
 * here, from facts already on the row, so the view never counts on its own:
 *
 *   to-fix        — needs an update, can't be read, a skill to replace, a
 *                   Setup-check bridge fix, or an open bridge whose tools
 *                   are PROVEN different (`bridges.notice === 'warn'`)
 *   connected     — connected, or connected through another app's file
 *   not-connected — everything else
 */
export function rowVerdict(row) {
  let toFix = 0;
  if (FIX_STATUSES.has(row.status)) toFix++;
  if (row.skill) toFix++;
  if (row.setupFix) toFix++;
  if (row.hooksFix) toFix++;
  if (row.bridges && row.bridges.notice === 'warn') toFix++;
  // v4.11.1 (owner, 2026-12-03): another app's entry (`connectedVia`, the
  // Claude app's file read by Claude Code) is said, never counted.
  const verdict = toFix > 0 ? 'to-fix'
    : row.ownFix ? 'to-fix'
      : row.status === 'connected' || row.namedOwn === true ? 'connected' : 'not-connected';
  return { verdict, toFix };
}

/** Can Install for me write anything on this row? */
function installable(row) {
  return (row.status === 'needs-update' || row.status === 'not-installed')
    && Array.isArray(row.files) && row.files.some((f) => f.action === 'add' || f.action === 'update');
}

export function detectDeps(home) {
  if (_detectDeps) return _detectDeps;
  const appsDirs = installAppsDirs(home);
  const deps = {};
  if (appsDirs) deps.appsDirs = appsDirs;
  // An isolated test process must never run the user's login shell, ps or
  // PowerShell (harness-detect refuses too: `probesDisabled`).
  if (process.env.CURATOR_TEST_INSTALL_HOME) {
    deps.runShell = async () => '';
    deps.runPs = async () => { throw new Error('ps disabled under test'); };
    deps.runAppx = async () => { throw new Error('PowerShell disabled under test'); };
    deps.runWinProcs = async () => { throw new Error('PowerShell disabled under test'); };
  }
  // Windows has no login shell and no /Applications: never look for them there.
  if (installPlatform() === 'win32') {
    deps.appsDirs = [];
    deps.runShell = async () => { throw new Error('no login shell on Windows'); };
  }
  return deps;
}

/**
 * Windows: which Claude Desktop file is live. PowerShell's Appx probe runs only
 * when its answer can change the decision (a lone %APPDATA%\Claude file, or
 * none at all with the legacy updater present) — otherwise the folders decide.
 */
async function winClaude(home, theIO, deps, { eagerAppx = false } = {}) {
  const roots = winRoots(home);
  const fams = adapterFor('claude-desktop').mcpConfig.platforms.win32.appxFamilies;
  if (eagerAppx) {
    // Status: the Appx answer also says "installed" for a package that has
    // never been opened. The decision is the same as the lazy path's (the
    // probe only matters where `msix` would otherwise be unknown).
    const appx = await detectWinAppx(fams, deps);
    return { roots, win: resolveWinClaude({ home, roots, io: theIO, appx }) };
  }
  let w = resolveWinClaude({ home, roots, io: theIO });
  const loneLegacy = w.live.length === 1 && w.live[0].n === 4;
  const noneButUpdater = w.live.length === 0 && w.installed && w.installed.by === 'app';
  if (w.msix === null && (loneLegacy || noneButUpdater)) {
    const appx = await detectWinAppx(fams, deps);
    w = resolveWinClaude({ home, roots, io: theIO, appx });
  }
  return { roots, win: w };
}

const WIN_RESTART = 'Quit the Claude app fully (system tray → Quit), reopen it, then press Check again';

/**
 * The launch line (ONLY from buildCuratorEntry) and whether it needs the
 * launcher shim. Derived from the line itself — the bundle arm's command IS
 * the launcher path — so this route does not fork on a capability a second
 * time: routes/mcp.js's fork (owned by test-mcp-launcher.js) is the only one.
 */
export function launchNow() {
  const launch = buildCuratorEntry(getDomainsDir());
  // The Windows app's line is the only one carrying ELECTRON_RUN_AS_NODE (its
  // command is this process's own exe, not a launcher): 'app-binary'. Its
  // writability (not from Downloads/temp, both files present) is decided once,
  // in routes/mcp.js, and refuses the plan exactly as a missing launcher does.
  if (launch.env && launch.env.ELECTRON_RUN_AS_NODE === '1') {
    return { launch, style: 'app-binary', launcherState: launchWritableState() };
  }
  const launcherPath = getMcpLauncherPath();
  const usesLauncher = launch.command === launcherPath;
  const style = usesLauncher ? 'launcher-script' : 'node-script';
  let launcherState = { required: false, present: true, message: null };
  if (usesLauncher) {
    const present = existsSync(launcherPath);
    launcherState = {
      required: true,
      present,
      message: present ? null
        : 'The launcher The Curator writes for other agent harnesses is missing. If The Curator is running from your Downloads '
          + 'folder or from a temporary copy, move it to /Applications and reopen it.',
    };
  }
  return { launch, style, launcherState };
}

function canWriteHere() { const p = installPlatform(); return p === 'darwin' || p === 'win32'; }

function restartHint(id, label, running) {
  if (id === 'claude-desktop') {
    return running.checked && running.running
      ? 'Quit the Claude app first for the safest install — it rewrites its own config file — then reopen it.'
      : 'The Claude app rewrites its own config file: quit it first for the safest install, then open it.';
  }
  if (running.checked && running.running) return `Quit and reopen ${label}`;
  if (running.checked) return `Open ${label} to load the change`;
  return `Quit and reopen ${label} if it is open`;
}

/**
 * Per canonical client id: the last time one of its sessions used the bridge
 * (`used`, a session's END) and the last time it STARTED one (`started`, a
 * session's first line — the session line a bridge writes at startup carries
 * the client since v3.88.0). LABELS ONLY: neither changes a status or an offer.
 */
export async function sessionStampsById() {
  try {
    const u = await readUsageLinesUnion();
    if (!u.present) return { used: {}, started: {} };
    const { sessions } = summariseSessions(u.records || []);
    const used = {};
    const started = {};
    for (const s of sessions || []) {
      if (!s.client) continue;
      if (s.endedAt && (!used[s.client] || s.endedAt > used[s.client])) used[s.client] = s.endedAt;
      if (s.startedAt && (!started[s.client] || s.startedAt > started[s.client])) started[s.client] = s.startedAt;
    }
    return { used, started };
  } catch { return { used: {}, started: {} }; }
}

/**
 * When The Curator last WROTE this app's entry (an install or an update in
 * the manifest, on one of the row's files), or null. With the session stamps
 * this says "Claude Desktop hasn't started My Curator since the entry was
 * written" (v3.89.0) — the reading v3.88.1's investigation asked for.
 */
export function entryWrittenAtFor(manifestRows, id, files) {
  const set = new Set((files || []).map((f) => f && f.file).filter(Boolean));
  let at = null;
  for (const r of manifestRows || []) {
    if (!r || r.harness !== id || !['install', 'update', 'restore'].includes(r.action)) continue;
    if (set.size && !set.has(r.file)) continue;
    if (typeof r.at === 'string' && (!at || r.at > at)) at = r.at;
  }
  return at;
}

/**
 * v3.88.1 — an entry whose command or server script is gone reads "needs an
 * update" (inspectTool never calls it a match) and says WHY, in words, with
 * the first missing path. A can't-read reason, set first, wins.
 */
export function launchMissingReason(row, files, platform) {
  const gone = (files || []).find((f) => Array.isArray(f.missing) && f.missing.length);
  if (!gone || row.reason) return;
  row.reason = {
    code: 'launch_file_missing',
    message: `Its entry points at ${gone.missing[0]}, which is no longer on this ${machineWord(platform)}.`,
    missing: gone.missing.slice(),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// GET /status
// ─────────────────────────────────────────────────────────────────────────

export async function buildStatus() {
  const home = installHome();
  const platform = installPlatform();
  const mac = platform === 'darwin';
  const windows = platform === 'win32';
  const { launch, style, launcherState } = launchNow();
  const theIO = io();
  const deps = detectDeps(home);
  const [wc, winRun] = windows && home
    ? await Promise.all([winClaude(home, theIO, deps, { eagerAppx: true }), detectWinClaudeRunning(deps)])
    : [null, null];
  const configFiles = {};
  for (const id of INSTALL_IDS) {
    // Windows: Claude Desktop's evidence is its candidate files; the other two
    // fall back to their table paths (detection only — they are copy-only).
    if (windows && id !== 'claude-desktop') continue;
    configFiles[id] = !home ? []
      : windows ? (wc ? wc.win.candidates.map((c) => c.file) : [])
        : targetsFor(id, home, theIO).map((t) => t.file);
  }
  // v4.11: ONE login shell answers for the install rows' commands AND the
  // surfaces' commands (Pro's "found here", owner decision D10).
  const clis = await detectClis([...new Set([...mcpHarnessIds().map(cliBinFor).filter(Boolean), ...(mac ? surfaceBins() : [])])], deps);
  const [detected, running, stamps, bp] = await Promise.all([
    detectTools({ home, configFiles, deps, clis }),
    mac ? detectRunning(deps) : Promise.resolve({ checked: false, byId: {} }),
    sessionStampsById(),
    bridgeReading(),
  ]);
  const byApp = bridgesByApp(bp.bridges || []);
  const machine = new Map((machineRowsFor(home) || []).map((m) => [m.id, m]));
  if (winRun) running.byId = { ...(running.byId || {}), 'claude-desktop': winRun.running };
  const manifestRows = readManifest(theIO).rows;

  const tools = [];
  const notFound = [];
  const manualSnippets = {};
  for (const id of mcpHarnessIds()) {
    const a = adapterFor(id);
    const label = harnessRowLabel(id, a.label);
    // withLaunchEnv: the Windows app's ELECTRON_RUN_AS_NODE rides in every
    // JSON snippet; with no env in the line this IS mcpEntryFor's result.
    const entry = withLaunchEnv(mcpEntryFor(id, launch), launch, id);
    if (entry.ok) manualSnippets[id] = entry.text;
    let det = detected[id]?.detected || null;
    const capable = isInstallCapableOn(id, platform);
    let run = { checked: running.checked && id in (running.byId || {}), running: !!(running.byId || {})[id] };
    if (windows && id === 'claude-desktop') {
      det = wc && wc.win.installed ? wc.win.installed : null;
      run = winRun ? { checked: winRun.checked, running: winRun.checked && winRun.running } : { checked: false, running: false };
    }
    const row = {
      id, label,
      status: 'manual',
      installer: a.mcpConfig.installer || 'manual',
      detected: det ? { by: det.by, path: tildeUnder(home, det.path) } : { by: null, path: null },
      running: run,
      files: [],
      reason: null,
      note: null,
      usedAt: stamps.used[id] || null,
      lastStartedAt: stamps.started[id] || null,
      entryWrittenAt: null,
      checkEntry: false,
      restartHint: null,
      restorable: false,
    };
    if (windows && capable && home && wc) {
      // ── Windows Claude Desktop (v3.86.0) ──
      const { roots, win } = wc;
      const disp = (p) => displayFor(home, p, platform, roots);
      row.detected = det ? { by: det.by, path: det.path } : { by: null, path: null };
      row.candidates = win.candidates.map((c) => ({
        n: c.n, file: c.file, display: c.display, exists: c.exists, live: c.live, stale: c.stale,
        uncertain: !!c.uncertain, write: c.write, source: c.source,
      }));
      row.restartHint = WIN_RESTART;
      if (!win.decision.ok) {
        // `appdata_unknown` is shown as a row with its reason: it is a fact
        // about this PC, not evidence that Claude Desktop is absent.
        if (win.decision.reason !== 'appdata_unknown' && !det && !win.candidates.some((c) => c.exists)) { notFound.push({ id, label }); continue; }
        row.reason = { code: win.decision.reason, message: win.decision.message };
        tools.push(row);
        continue;
      }
      const insp = inspectTool(id, { home, launch, io: theIO, platform, roots, win });
      row.files = insp.files.map((f) => ({
        file: f.file,
        display: disp(f.file),
        role: f.role,
        action: installActionFor(f),
        state: f.read.state === 'missing' ? 'missing'
          : f.read.state === 'cant-read' ? 'cant-read'
            : f.entryState === 'match' ? 'connected' : f.entryState === 'differs' ? 'differs' : 'no-entry',
        reason: f.read.state === 'cant-read' ? f.read.reason : null,
      }));
      row.status = statusFor(insp.files);
      const bad = insp.files.find((f) => f.read.state === 'cant-read');
      if (bad) row.reason = { code: bad.read.reason, message: `${disp(bad.file)} ${reasonText(bad.read.reason) || 'could not be read'}.` };
      launchMissingReason(row, insp.files, platform);
      if (row.status !== 'cant-read' && launcherState.required && !launcherState.present) {
        row.reason = { code: 'launcher_missing', message: launcherState.message };
      }
      row.restorable = insp.files.some((f) => f.read.state !== 'cant-read'
        && restoreCandidate(manifestRows, id, f.file, f.read.sha).eligible);
      tools.push(row);
      continue;
    }
    if (capable && home && mac) {
      const insp = inspectTool(id, { home, launch, io: theIO });
      row.files = insp.files.map((f) => ({
        // Absolute, for Settings' Reveal (POST /api/setup/reveal). That route
        // reveals only paths its own GET /api/setup/machine listed; this field
        // does not widen its allow-set.
        file: f.file,
        display: tildeUnder(home, f.file),
        role: f.role,
        action: installActionFor(f),
        state: f.read.state === 'missing' ? 'missing'
          : f.read.state === 'cant-read' ? 'cant-read'
            : f.entryState === 'match' ? 'connected' : f.entryState === 'differs' ? 'differs' : 'no-entry',
        reason: f.read.state === 'cant-read' ? f.read.reason : null,
      }));
      const named = insp.files.some((f) => f.entryState === 'match' || f.entryState === 'differs');
      if (!det && !named && insp.files.every((f) => f.read.state === 'missing')) {
        notFound.push({ id, label });
        continue;
      }
      row.status = statusFor(insp.files);
      const bad = insp.files.find((f) => f.read.state === 'cant-read');
      if (bad) row.reason = { code: bad.read.reason, message: `${tildeUnder(home, bad.file)} ${reasonText(bad.read.reason) || 'could not be read'}.` };
      launchMissingReason(row, insp.files, platform);
      if (row.status !== 'cant-read' && launcherState.required && !launcherState.present) {
        row.reason = { code: 'launcher_missing', message: launcherState.message };
      }
      row.restartHint = restartHint(id, label, run);
      row.restorable = insp.files.some((f) => f.read.state !== 'cant-read'
        && restoreCandidate(manifestRows, id, f.file, f.read.sha).eligible);
      if (id === 'antigravity' && insp.files.some((f) => f.role === 'observed')) {
        // v3.87.0: the machine word follows the platform (Mac / PC / computer).
        row.note = `Antigravity keeps more than one MCP file on this ${machineWord(platform)}; each one that exists is kept in step.`;
      }
    } else {
      if (!det) { notFound.push({ id, label }); continue; }
      row.reason = !mac
        ? { code: 'platform_unsupported', message: windows
          ? `One-click install for ${label} is not available on Windows in this version. Copy the entry in by hand.`
          : 'One-click install is macOS-only in this version. Copy the entry in by hand.' }
        : a.mcpConfig.installer === 'cli'
          ? { code: 'installer_cli', message: `${label} has its own command for this — one-click install comes in a later version. Copy the entry for now.` }
          : { code: 'installer_manual', message: `Copy the entry into ${label}'s settings by hand.` };
    }
    tools.push(row);
  }

  // ── v3.88.0: each row's verdict, from Setup's own sentences and the open
  //    bridges. Every field is ADDED; nothing above changes. ──
  for (const row of tools) {
    // v3.89.0 — "Check entry" is offered where the server can resolve the
    // app's own file and that file holds an entry (POST /check-entry).
    row.checkEntry = INSTALL_IDS.includes(row.id) && isInstallCapableOn(row.id, platform) && canWriteHere()
      && (row.files || []).some((f) => f.state === 'connected' || f.state === 'differs');
    row.entryWrittenAt = entryWrittenAtFor(manifestRows, row.id, row.files);
    const m = machine.get(row.id) || null;
    const v = machineRowVerdicts(m, home);
    row.skill = v.skill;
    row.connectedVia = row.status !== 'connected' && row.status !== 'needs-update' ? v.connectedVia : null;
    // A file of this row's own that names my-curator, as the Setup check read
    // it — also when the installer will not rewrite that file (a number that
    // would change, a duplicate key: status 'cant-read'). A read, not a run.
    row.namedOwn = v.namedOwn === true;
    // v4.11.2 (audit A1, A2): the row's OWN entry is there but does not work
    // (a missing launch file, another knowledge folder, a file the app cannot
    // parse). Never "connected", never Ready on a door; the needs-you word.
    row.ownFix = v.ownFix || null;
    // v4.11.2 fix round (audit M5): a neutral line, never a fix.
    row.lenientNote = v.lenientNote || null;
    // v4.12.0 (re-audit A-6): ONE verdict with the doors. A working entry in
    // a file with comments or trailing commas, for an app whose tolerance is
    // unverified, reads Ready + the neutral line on the doors; here it read
    // `cant-read` and counted TO FIX. It now reads `connected` with that same
    // line as the row's reason. Only the WORDS change: every installer file
    // keeps its own `cant-read`/`jsonc` state and action 'none', so Install
    // for me still never rewrites the file (the planner re-reads and refuses
    // `jsonc` on its own — mcp-install.js is untouched).
    if (row.status === 'cant-read' && row.lenientNote && !row.ownFix && v.namedOwn === true
      && Array.isArray(row.files) && row.files.some((f) => f.state === 'cant-read')
      && row.files.every((f) => f.state !== 'cant-read' || f.reason === 'jsonc')
      && row.files.every((f) => f.state !== 'differs')) {
      row.status = 'connected';
      row.reason = { code: 'jsonc_unverified', message: `${row.lenientNote.text}.` };
    }
    // v4.11.2 fix round (audit M4 b): the installer's own reading found the
    // entry's launch files gone (needs-update, `launch_file_missing`) — the
    // same broken entry, whichever reader saw it first.
    if (!row.ownFix && row.status === 'needs-update' && row.reason && row.reason.code === 'launch_file_missing') {
      row.ownFix = { word: 'launch line points at a missing file' };
    }
    // A Setup-check bridge FIX the installer's own status does not already
    // carry (a copy-only app whose launch line points at a missing file).
    // v4.11.2 (audit A8): never from ANOTHER product's file (a readAlso).
    row.setupFix = m && m.bridge && m.bridge.state === STATES.FIX && m.bridge.via !== 'readAlso' && !FIX_STATUSES.has(row.status)
      ? { word: m.bridge.word } : null;
    // The Setup check's hooks FIX (the page shows it as a warning on the row,
    // so it is counted here too — the overview and the rows read one rule).
    row.hooksFix = m && m.hooks && m.hooks.state === STATES.FIX ? { word: m.hooks.word || null } : null;
    const b = byApp[row.id];
    row.bridges = b ? { ...b, toolCount: bp.current ? bp.current.toolCount : null } : null;
    // "used 4 weeks ago" beside "no entry": the use was real (the usage log
    // says so), but nothing this check reads names my-curator any more.
    row.usedWithoutEntry = row.usedAt && row.status !== 'connected' && row.status !== 'needs-update'
      && !row.connectedVia && !v.named && !(row.files || []).some((f) => f.state === 'connected' || f.state === 'differs')
      ? { usedAt: row.usedAt, text: 'No entry in your user settings — that use came from a file this check does not read (a project’s own settings, or an entry since removed).' }
      : null;
    Object.assign(row, rowVerdict(row));
  }
  // The overview's three cards (v3.88.0 integration, the acceptance picture):
  // CONNECTED counts every row with a working entry — its own or another
  // app's — EVEN when it also has something to fix, so a connected app with
  // an outdated skill is "3 connected · 1 to fix". TO FIX counts the to-fix
  // verdicts; NOT CONNECTED the rows that are neither. The page renders these
  // numbers as sent; `verdict` on each row stays the single bucket.
  // v4.11.2 (audit A2): a broken own entry (`ownFix`) is not a working one.
  const isConnected = (r) => (r.status === 'connected' || r.namedOwn === true) && !r.ownFix;
  const counts = {
    connected: tools.filter(isConnected).length,
    toFix: tools.filter((r) => r.verdict === 'to-fix').length,
    notConnected: tools.filter((r) => !isConnected(r) && r.verdict !== 'to-fix').length,
  };
  const writable = (mac || (windows && !!wc && !!wc.roots)) && !!home && !(launcherState.required && !launcherState.present);
  const available = tools.filter((r) => isInstallCapableOn(r.id, platform) && installable(r)).length;
  const disabledReason = !canWriteHere() ? 'platform_unsupported'
    : !writable ? 'not_writable'
      : available === 0 ? 'nothing_to_install' : null;
  const DISABLED_TEXT = { platform_unsupported: `Copy-only on this ${machineWord(platform)}`, not_writable: 'Can’t install here', nothing_to_install: 'Nothing to install' };
  const otherBridges = (bp.bridges || []).filter((b) => b.app && b.app.via !== 'self-test' && !(b.app.id && tools.some((r) => r.id === b.app.id)));

  return {
    platform,
    counts,
    install: { available, disabledReason, disabledText: disabledReason ? DISABLED_TEXT[disabledReason] : null },
    bridgeCheck: { checked: bp.checked === true, reason: bp.reason || null, current: bp.current || null },
    otherBridges,
    writable,
    launch: { style, command: launch.command, argsCount: Array.isArray(launch.args) ? launch.args.length : 0 },
    tools,
    notFound,
    manualSnippets,
    catalogue: statusCatalogue(tools, mac ? detectSurfaces({ home, clis, deps }) : null),
  };
}

/**
 * v4.11 (owner decisions D1, D2, D10): the two doors' pick list — one entry
 * per agent harness (plus the extra picks, which have their own setup), with
 * where it runs and, on a Mac, which of those surfaces were FOUND here
 * (`detected`: true · false · null = can't tell). `found` is the row's own
 * detection (app, command or config file). Read-only; nothing here decides a
 * state.
 */
export function statusCatalogue(tools, surfaces) {
  const byId = new Map((tools || []).map((r) => [r.id, r]));
  return harnessCatalogue().map((e) => {
    const row = byId.get(e.id) || null;
    const det = surfaces && surfaces.byHarness ? surfaces.byHarness[e.id] || {} : null;
    return {
      ...e,
      surfaces: e.surfaces.map((s) => ({ ...s, detected: det && s.id in det ? det[s.id] : null })),
      found: !!(row && row.detected && row.detected.by),
      // v4.11.1 (owner bug, 2026-12-03): connected from THIS entry's own file
      // only. The Claude app is Ready when its file names my-curator (also a
      // file the installer will not rewrite); Claude Code is never credited
      // by the Claude app's file — that reads `appOnly`.
      // v4.11.2 (audit A1, A2): and only when that own entry WORKS — a file
      // the app cannot parse, a missing launch file or another knowledge
      // folder is `needsFix` (the doors' needs-you word, Setup's reason).
      connected: !!(row && (row.status === 'connected' || row.status === 'needs-update' || row.namedOwn === true) && !row.ownFix),
      needsFix: row && row.ownFix ? { word: row.ownFix.word } : null,
      note: row && row.lenientNote && !row.ownFix ? { text: row.lenientNote.text } : null,
      appOnly: !!(row && row.connectedVia && row.status !== 'connected' && row.status !== 'needs-update' && row.namedOwn !== true),
    };
  });
}

router.get('/status', async (_req, res) => {
  try {
    res.json(await buildStatus());
  } catch (err) {
    res.status(500).json({ error: `Could not read the agent harnesses on this computer: ${err && err.message}` });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// The gate for the POSTs
// ─────────────────────────────────────────────────────────────────────────

export function gate(req, res, next) {
  const origin = req.get('origin');
  const port = req.socket && req.socket.localPort;
  const allowed = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  if (!origin) {
    return res.status(403).json({ ok: false, reason: 'origin_required', error: 'This action can only be started from The Curator\'s own window.' });
  }
  if (!allowed.has(origin)) {
    return res.status(403).json({ ok: false, reason: 'origin_refused', error: 'Cross-origin request blocked.' });
  }
  if (!canWriteHere()) {
    return res.status(409).json({ ok: false, reason: 'platform_unsupported', error: 'One-click install is available on macOS and Windows only. Copy the entry in by hand.' });
  }
  next();
}

function badRequest(res, error) {
  return res.status(400).json({ ok: false, reason: 'bad_request', error });
}

function isPlainObject(v) { return v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype; }

/** `{action, ids}` or a string error. Only these two keys; ids from the fixed list. */
export function validatePlanBody(body) {
  if (!isPlainObject(body)) return 'The request body must be a JSON object.';
  const extra = Object.keys(body).filter((k) => k !== 'action' && k !== 'ids');
  if (extra.length) return `Unexpected field${extra.length > 1 ? 's' : ''}: ${extra.slice(0, 5).join(', ')}.`;
  if (!ACTIONS.includes(body.action)) return 'action must be install, remove or restore.';
  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > INSTALL_IDS.length) return 'ids must list one or more agent harnesses.';
  if (!body.ids.every((x) => typeof x === 'string' && INSTALL_IDS.includes(x))) return 'ids may only name agent harnesses The Curator can install for.';
  return null;
}

// ─────────────────────────────────────────────────────────────────────────
// Plans and tokens
// ─────────────────────────────────────────────────────────────────────────

const tokens = new Map(); // token -> {action, ids, expiresAt, basis: Map(key -> {basis, entryText, action})}
const TOKEN_MAX = 32;
let applyInFlight = false;

/** TEST-ONLY. */
export function __tokenCount() { return tokens.size; }
export function __expireAllTokens() { for (const t of tokens.values()) t.expiresAt = 0; }

const itemKey = (it) => `${it.id}\u0000${it.file || ''}`;

async function makePlan(action, ids) {
  const home = installHome();
  const platform = installPlatform();
  const { launch, launcherState } = launchNow();
  const theIO = io();
  const manifestRows = readManifest(theIO).rows;
  const deps = detectDeps(home);
  if (platform === 'win32') {
    // Windows: Claude Desktop's file is CHOSEN by the resolver (which also
    // decides whether a missing file may be created); every other id is
    // refused per item by planTool.
    // …and refuses Claude Desktop while it runs (`app_running`), so the
    // running probe is read at plan AND at apply (apply re-plans).
    const [wc, running] = await Promise.all([
      home ? winClaude(home, theIO, deps) : Promise.resolve({ roots: null, win: undefined }),
      ids.includes('claude-desktop') ? detectWinClaudeRunning(deps) : Promise.resolve({ checked: false, running: false }),
    ]);
    const items = [];
    for (const id of [...new Set(ids)]) {
      items.push(...planTool(id, action, {
        home, launch, launcherState, detected: false, manifestRows, io: theIO, platform, roots: wc.roots, win: wc.win, running,
      }));
    }
    return { home, platform, roots: wc.roots, items };
  }
  const configFiles = {};
  for (const id of ids) configFiles[id] = home ? targetsFor(id, home, theIO).map((t) => t.file) : [];
  const detected = await detectTools({ home, configFiles, deps });
  const items = [];
  for (const id of [...new Set(ids)]) {
    items.push(...planTool(id, action, {
      home, launch, launcherState, detected: !!detected[id]?.detected, manifestRows, io: theIO,
    }));
  }
  return { home, platform, items };
}

export async function planHandler(req, res) {
  const err = validatePlanBody(req.body);
  if (err) return badRequest(res, err);
  const { action, ids } = req.body;
  let plan;
  try { plan = await makePlan(action, ids); } catch (e) {
    return res.status(500).json({ ok: false, reason: 'plan_failed', error: e && e.message });
  }
  const now = Date.now();
  for (const [t, v] of tokens) if (v.expiresAt <= now) tokens.delete(t);
  while (tokens.size >= TOKEN_MAX) tokens.delete(tokens.keys().next().value);
  const token = newToken();
  const expiresAt = now + TOKEN_TTL_MS;
  tokens.set(token, {
    action, ids: [...new Set(ids)], expiresAt,
    basis: new Map(plan.items.map((it) => [itemKey(it), { basis: it.basis, entryText: it.entryText, action: it.action, refused: !!it.refused }])),
  });
  res.json({ ok: true, token, expiresAt: new Date(expiresAt).toISOString(), action, items: plan.items.map(publicItem) });
}

export async function applyHandler(req, res) {
  const body = req.body;
  if (!isPlainObject(body) || Object.keys(body).length !== 1 || typeof body.token !== 'string' || !TOKEN_RE.test(body.token)) {
    return badRequest(res, 'The request body must be {token}.');
  }
  if (applyInFlight) return res.status(409).json({ ok: false, reason: 'busy', error: 'An install is already running.' });
  const rec = tokens.get(body.token);
  if (!rec) return res.status(409).json({ ok: false, reason: 'token_invalid', error: 'This plan was already used or is unknown. Plan again.' });
  tokens.delete(body.token); // single use, whatever happens next
  if (rec.expiresAt <= Date.now()) return res.status(409).json({ ok: false, reason: 'token_expired', error: 'This plan is more than 10 minutes old. Plan again.' });

  // The Setup release: this route and Setup's Connect / `my-curator setup` write the
  // same applications' files, so they share ONE cross-process lock (a second writer
  // would race the compare-and-swap): held → 409 busy, nothing written.
  const lock = acquireLock(getSetupLockPath());
  if (!lock.ok) return res.status(409).json({ ok: false, reason: 'busy', error: 'Another change to your agent harnesses is running. Try again in a moment.' });
  applyInFlight = true;
  try {
    const plan = await makePlan(rec.action, rec.ids);
    const theIO = io();
    const results = [];
    const seen = new Set();
    for (const it of plan.items) {
      const k = itemKey(it);
      seen.add(k);
      const was = rec.basis.get(k);
      const pub = { id: it.id, label: it.label, file: it.display || null };
      let r;
      if (it.refused && it.refused.reason === 'app_running') {
        // Windows: Claude Desktop started after the plan — say THAT, not "changed".
        r = { outcome: 'refused', reason: 'app_running', message: it.refused.message };
      } else if (!was || was.basis !== it.basis) {
        r = { outcome: 'refused', reason: 'config_changed', message: `${it.display || it.label} changed after the plan was made. Nothing was written — plan again.` };
      } else if (was.action !== it.action || was.entryText !== it.entryText) {
        r = { outcome: 'refused', reason: 'plan_changed', message: `What would be written to ${it.display || it.label} changed after the plan was made. Nothing was written — plan again.` };
      } else {
        r = plan.platform === 'win32'
          ? executeItem(it, { home: plan.home, io: theIO, platform: 'win32', roots: plan.roots })
          : executeItem(it, { home: plan.home, io: theIO });
      }
      const restart = (r.outcome === 'written' || r.outcome === 'created')
        ? (plan.platform === 'win32' ? WIN_RESTART : `Quit and reopen ${appNameFor(it.id) || it.label}`) : null;
      results.push({ ...pub, appName: appNameFor(it.id) || it.label, action: it.action, outcome: r.outcome, ...(r.reason ? { reason: r.reason } : {}), message: r.message, ...(r.backup ? { backup: r.backup } : {}), restart });
    }
    for (const k of rec.basis.keys()) {
      if (seen.has(k)) continue;
      const [id, file] = k.split('\u0000');
      results.push({ id, label: harnessRowLabel(id, adapterFor(id)?.label), file: file ? displayFor(plan.home, file, plan.platform, plan.roots) : null, action: 'none', outcome: 'refused', reason: 'config_changed', message: 'A file in the plan is no longer there. Nothing was written to it — plan again.', restart: null });
    }
    res.json({ ok: true, action: rec.action, results });
  } catch (e) {
    res.status(500).json({ ok: false, reason: 'apply_failed', error: e && e.message });
  } finally {
    applyInFlight = false;
    lock.release();
  }
}

/** TEST-ONLY: hold the in-flight flag to observe the 409. */
export function __setApplyInFlight(v) { applyInFlight = !!v; }

// ─────────────────────────────────────────────────────────────────────────
// POST /check-entry (v3.89.0) — start the entry an app's own file names
// ─────────────────────────────────────────────────────────────────────────
//
// The same gate as plan and apply (a same-origin Origin header, macOS and
// Windows only), a body of exactly {id} with id from INSTALL_IDS, and NEVER
// a path or a command from the client: the file is the one this server
// resolves for that app, and the command is read from it. What may run is
// decided by vetEntry (src/brain/mcp-check-entry.js — read its header): this
// app's own launcher, or the node this app runs on with this install's own
// mcp/server.js. One check in flight.

let checkInFlight = false;
let _checkRunner = null;
/** TEST-ONLY: replace the runner (the vetting still runs for real). */
export function __setCheckRunner(fn) { _checkRunner = fn || null; }
/** TEST-ONLY. */
export function __setCheckInFlight(v) { checkInFlight = !!v; }
let _vetDeps = null;
/** TEST-ONLY: the file probes vetEntry uses ({realpath, stat}), for a suite's in-memory Windows disk. */
export function __setVetDeps(d) { _vetDeps = d || null; }

export function validateCheckBody(body) {
  if (!isPlainObject(body)) return 'The request body must be a JSON object.';
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'id') return 'The request body must be {id}.';
  if (typeof body.id !== 'string' || !INSTALL_IDS.includes(body.id)) return 'id may only name an agent harness The Curator can check.';
  return null;
}

/** The files this server resolves for `id`, with our entry from each (or none). */
async function entriesFor(id) {
  const home = installHome();
  const platform = installPlatform();
  const { launch } = launchNow();
  const theIO = io();
  if (!home) return { home, platform, files: [] };
  let insp;
  if (platform === 'win32') {
    if (id !== 'claude-desktop') return { home, platform, files: [] };
    const wc = await winClaude(home, theIO, detectDeps(home));
    if (!wc.win || !wc.win.decision || !wc.win.decision.ok) return { home, platform, files: [], reason: wc.win && wc.win.decision };
    insp = inspectTool(id, { home, launch, io: theIO, platform, roots: wc.roots, win: wc.win });
    return { home, platform, roots: wc.roots, files: insp.files.map((f) => ({ ...f, display: displayFor(home, f.file, platform, wc.roots) })), key: insp.key };
  }
  insp = inspectTool(id, { home, launch, io: theIO });
  return { home, platform, files: insp.files.map((f) => ({ ...f, display: tildeUnder(home, f.file) })), key: insp.key };
}

export async function checkEntryHandler(req, res) {
  const err = validateCheckBody(req.body);
  if (err) return badRequest(res, err);
  if (checkInFlight) return res.status(409).json({ ok: false, reason: 'busy', error: 'A check is already running.' });
  checkInFlight = true;
  try {
    const id = req.body.id;
    const label = harnessRowLabel(id, adapterFor(id)?.label);
    const r = await entriesFor(id);
    // Shape (c) is offered ONLY when this process's own launch line is
    // app-binary (the Windows app): then `appExecPath` is THIS exe and
    // `serverPath` THIS install's server.js, both taken from that line (the
    // canonical spellings buildAppBinaryEntry writes), and there is no
    // launcher. Everywhere else the context is exactly what it was.
    const { launch: own, style: ownStyle } = launchNow();
    const ctx = ownStyle === 'app-binary'
      ? { platform: r.platform, launcherPath: null, serverPath: own.args[0], appExecPath: own.command }
      : { platform: r.platform, launcherPath: getMcpLauncherPath(), serverPath: getMcpServerPath(),
        // v4.1.2 (audit M1): shape (b)'s node is the node THIS install writes
        // into the entry (its own process.execPath), and only in a source
        // install; the Mac app writes its launcher, so it has none.
        ...(ownStyle === 'node-script' && typeof own.command === 'string' ? { nodePath: own.command } : {}) };
    const results = [];
    const seen = new Map();
    for (const f of r.files) {
      if (!f.read || f.read.state !== 'ok') continue;
      const ours = ourEntryIn(f.read.doc, r.key);
      if (ours === undefined) continue;
      const vet = vetEntry(ours, ctx, _vetDeps || undefined);
      const sig = JSON.stringify([ours && ours.command, ours && ours.args]);
      if (vet.ok && seen.has(sig)) { results.push({ ...seen.get(sig), file: f.display }); continue; }
      if (vet.ok && seen.size >= MAX_ENTRIES_PER_CHECK) {
        results.push({ file: f.display, ran: false, starts: false, code: 'too_many', message: 'Not started: one press checks at most three entries.' });
        continue;
      }
      if (!vet.ok) {
        // v3.90.0 — `path`: the missing file a launch_file_missing refusal names, so
        // the page can say which file is gone without reading the message.
        results.push({ file: f.display, ran: false, starts: false, code: vet.code, message: vet.message,
          ...(typeof vet.path === 'string' && vet.path ? { path: vet.path } : {}) });
        continue;
      }
      const out = await (_checkRunner || runEntryCheck)(vet);
      const row = { file: f.display, ran: true, starts: out.starts === true, toolCount: Number.isInteger(out.toolCount) ? out.toolCount : null,
        serverVersion: out.serverVersion || null, durationMs: out.durationMs, message: out.message || null,
        stderr: out.starts ? null : (out.stderr || null), shape: vet.shape };
      seen.set(sig, row);
      results.push(row);
    }
    if (!results.length) {
      return res.json({ ok: true, id, label, checkedAt: new Date().toISOString(), results: [],
        message: `${label} has no my-curator entry in a file The Curator can read here.` });
    }
    res.json({ ok: true, id, label, checkedAt: new Date().toISOString(), results });
  } catch (e) {
    res.status(500).json({ ok: false, reason: 'check_failed', error: e && e.message });
  } finally {
    checkInFlight = false;
  }
}

/**
 * v4.17.0 (contract §3.9, §4.1): Settings › Agents' installer is RETIRED —
 * Setup › Connect your AI agent is the one place that connects a harness
 * (owner A8: "pages show, Setup does"). `/plan` and `/apply` answer 410
 * `retired` with words in both layouts, whatever the body; nothing is read
 * or written. `/status` and `/check-entry` (the install gate) are unchanged.
 */
export const RETIRED_WORDS = Object.freeze({
  simple: 'This moved to Setup › Connect your AI agent.',
  pro: 'POST /api/mcp/install/plan and /apply are retired (410 retired); Setup › Connect your AI agent (POST /api/setup/connect/plan, /apply) is the one installer.',
});
export function retiredHandler(_req, res) {
  res.status(410).json({ ok: false, reason: 'retired', words: { ...RETIRED_WORDS }, error: RETIRED_WORDS.simple });
}
router.post('/plan', retiredHandler);
router.post('/apply', retiredHandler);
router.post('/check-entry', gate, checkEntryHandler);

/**
 * TEST-ONLY: the retired engine's two handlers behind the same gate, so the
 * suites that pin its write rules (test-mcp-install-routes, -safety, -windows)
 * keep running against the code that still exists. Never mounted by the server.
 */
export function __legacyEngineRouterForTest() {
  const r = express.Router();
  r.post('/plan', gate, planHandler);
  r.post('/apply', gate, applyHandler);
  return r;
}

export default router;
