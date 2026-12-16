/**
 * src/brain/installs.js — every Curator install found on THIS computer.
 *
 * Moved verbatim from src/routes/setup.js in v4.12.0 (C-2): push() publishes
 * this computer's file with the sibling install ids, so the list lives in the
 * brain. Behaviour is byte-identical (test-setup-routes, test-next-setup-machine).
 * The home seam follows setup.js's: __setSetupHomeOverride sets this one too.
 */
import os from 'node:os';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { realFolder } from './folder-identity.js';
import { APP_SUPPORT_DIR_NAME, WINDOWS_APP_DIR_NAME, WINDOWS_BUNDLE_DATA_SUBDIR, getUserDataDir } from './paths.js';
import * as workingState from './working-state.js';
import { setupPlatform, setupWinRoots } from './setup-check.js';

let homeOverride = null;
/** TEST-ONLY (set through routes/setup.js __setSetupHomeOverride). */
export function __setInstallsHomeOverride(p) { homeOverride = p || null; _hereCache = { at: 0, value: null }; }

function home() {
  if (homeOverride) return homeOverride;
  if (process.env.CURATOR_TEST_SETUP_HOME) return process.env.CURATOR_TEST_SETUP_HOME;
  try { return os.homedir(); } catch { return ''; }
}

// ─────────────────────────────────────────────────────────────────────────
// THIS MAC (v3.78.0): every Curator install found here, and its identity
// ─────────────────────────────────────────────────────────────────────────

const MACHINE_ID_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

/** The Mac app's Application Support folder, under THIS route's home (a test seam). */
function appSupportDir() {
  // An isolated suite that did not name a fake home must not be handed the
  // maintainer's real install identity (candidateUsageLogPaths' rule).
  if (process.env.CURATOR_TEST_USER_DATA_DIR && !homeOverride && !process.env.CURATOR_TEST_SETUP_HOME) return null;
  const h = home();
  if (!h) return null;
  // Windows (v4.1.2, audit W10): the Windows app keeps its user data in
  // %LOCALAPPDATA%\TheCurator\App (paths.js getBundleUserDataDir, D1).
  if (setupPlatform() === 'win32') {
    const r = setupWinRoots(h);
    const P = /^(?:[A-Za-z]:[\\/]|\\\\)/.test(h) || process.platform === 'win32' ? path.win32 : path;
    return r ? P.join(r.localAppData, WINDOWS_APP_DIR_NAME, WINDOWS_BUNDLE_DATA_SUBDIR) : null;
  }
  return path.join(h, 'Library', 'Application Support', APP_SUPPORT_DIR_NAME);
}

/** An absolute path in either syntax (a Windows entry's paths are `C:\…`). */
function isAbsAny(p) {
  return typeof p === 'string' && p !== '' && (path.posix.isAbsolute(p) || path.win32.isAbsolute(p));
}

/** A folder that is a checkout of this repository (its package.json names it). */
export function isCuratorCheckout(dir) {
  try {
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return pkg && pkg.name === 'the-curator' && existsSync(path.join(dir, 'bin', 'curator.js'));
  } catch { return false; }
}

/**
 * The folder holding an install's `.curator-machine-id`, from OUR MCP entry
 * in a harness config: a source checkout keeps it at its root (user data IS
 * the checkout); the Mac app keeps it in Application Support, which its
 * launcher shim lives under (`…/The Curator/bin/…`).
 */
export function installDirFromEntry(f) {
  const out = [];
  const support = appSupportDir();
  if (typeof f.serverScript === 'string' && f.serverScript.startsWith('/')) {
    const root = path.resolve(f.serverScript, '..', '..');
    if (/\.app\/Contents\//.test(`${root}/`)) { if (support) out.push({ dir: support, kind: 'app' }); }
    else if (isCuratorCheckout(root)) out.push({ dir: root, kind: 'source' });
  } else if (setupPlatform() === 'win32' && isAbsAny(f.serverScript)) {
    // Windows (v4.1.2, W10): the Windows app's script is
    // `<install>\resources\app\mcp\server.js` (its user data is
    // `support`); a checkout's is `<checkout>\mcp\server.js`.
    const P = path.win32.isAbsolute(f.serverScript) && !path.posix.isAbsolute(f.serverScript) ? path.win32 : path;
    const root = P.resolve(f.serverScript, '..', '..');
    if (P.basename(root).toLowerCase() === 'app' && P.basename(P.dirname(root)).toLowerCase() === 'resources') { if (support) out.push({ dir: support, kind: 'app' }); }
    else if (isCuratorCheckout(root)) out.push({ dir: root, kind: 'source' });
  }
  if (typeof f.command === 'string' && f.command.startsWith('/')) {
    const binDir = path.dirname(f.command);
    if (path.basename(binDir) === 'bin' && path.basename(path.dirname(binDir)) === APP_SUPPORT_DIR_NAME) {
      out.push({ dir: path.dirname(binDir), kind: 'app' });
    }
  }
  return out;
}

/**
 * Every Curator install on this Mac: `[{dir, kind, machineId, installId}]`.
 * Read-only; a folder with neither id file contributes nothing.
 */
export async function localInstalls({ repoPath = null, machineRows = [], candidatePaths = [] } = {}) {
  const support = appSupportDir();
  const dirs = [];
  const add = (dir, kind) => { if (dir) dirs.push({ dir, kind }); };
  const kindOf = (dir) => (support && dir === support ? 'app' : 'source');
  // The kind is read off WHERE the folder is (the Mac app keeps user data in
  // Application Support), never off the install form — this route does not
  // branch on the form (test-install-mode.js).
  try { const d = getUserDataDir(); add(d, kindOf(d)); } catch { /* none */ }
  try {
    const { candidateUsageLogPaths } = await import('./mcp-usage.js');
    for (const f of candidateUsageLogPaths()) { const d = path.dirname(f); add(d, kindOf(d)); }
  } catch { /* none */ }
  add(support, 'app');
  if (repoPath && isCuratorCheckout(repoPath)) add(repoPath, 'source');
  // A repository CANDIDATE that is a Curator checkout is on this Mac by
  // construction (it exists here), so its machine id is this computer's too —
  // without it, a project with no repository set read the checkout's saves as
  // a second computer (orchestrator screen review, 2026-09-28). Only the
  // candidates already found; the search is not widened.
  for (const p of candidatePaths) if (isCuratorCheckout(p)) add(p, 'source');
  for (const r of machineRows) {
    for (const f of r.files || []) if (f.named) for (const x of installDirFromEntry(f)) add(x.dir, x.kind);
  }
  const seen = new Set();
  const out = [];
  for (const { dir, kind } of dirs) {
    let real = dir;
    real = realFolder(dir);   // F60: one install under two spellings is one
    if (real === null) continue;
    if (seen.has(real)) continue;
    seen.add(real);
    let machineId = null;
    let installId = null;
    try {
      const v = readFileSync(path.join(real, workingState.MACHINE_ID_FILENAME), 'utf8').trim();
      if (MACHINE_ID_RE.test(v)) machineId = v;
    } catch { /* not minted here */ }
    try {
      const v = readFileSync(path.join(real, workingState.INSTALL_ID_FILENAME), 'utf8').trim();
      if (workingState.INSTALL_ID_RE.test(v)) installId = v;
    } catch { /* not minted here */ }
    if (machineId || installId) out.push({ dir: real, kind, machineId, installId });
  }
  return out;
}

export function machineFacts(installs) {
  const ids = [...new Set(installs.map((x) => x.machineId).filter(Boolean))];
  return {
    ids,
    installIds: [...new Set(installs.map((x) => x.installId).filter(Boolean))],
    installs: installs.map((x) => ({ installId: x.installId, machineId: x.machineId, kind: x.kind })),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// v4.12.1 (N-2, owner F2 "MacBook Pro · 2"): ONE discovery of the installs on
// THIS computer, for every caller — Home and GET /api/computers (hereFacts),
// Back up now's sibling list (sync.js publishThisComputer) and the Projects
// setup check (routes/setup.js). Before it, Home and Back up now called
// `localInstalls()` with no arguments and never found the source checkout
// whose `domains/` IS the knowledge folder, while Projects (which passes the
// project's repository) did — two screens disagreed about one Mac.
//
// PROOF ONLY: each added source is an install-id file found on THIS disk,
// never a claim read from someone's file (a foreign computer file still never
// pulls an install into this computer — machine-name.js R3). The places read
// are bounded and named; the disk is never searched:
//   (1) the knowledge folder's parent, when it is a Curator checkout;
//   (2) each configured project repository (`projectRepos`) that is one;
//   (3) the installs named by THIS computer's own harness config entries
//       (`machineRows`; computed here when the caller has none).
// Cached 60 s (a few small files; the harness configs are the bulk).
// ─────────────────────────────────────────────────────────────────────────

export const INSTALLS_HERE_TTL_MS = 60 * 1000;
let _hereCache = { at: 0, value: null };
/** TEST-ONLY: forget the cached discovery. */
export function __resetInstallsHereCache() { _hereCache = { at: 0, value: null }; }

/** Proof places (1) and (2): configured folders that are Curator checkouts. Read-only. */
export async function checkoutsNamedHere() {
  const out = [];
  try {
    const { getDomainsDir, getProjectRepos } = await import('./config.js');
    try {
      const d = getDomainsDir();
      if (typeof d === 'string' && d) {
        const parent = path.dirname(path.resolve(d));
        if (isCuratorCheckout(parent)) out.push(parent);
      }
    } catch { /* no knowledge folder */ }
    try {
      for (const p of Object.values(getProjectRepos())) {
        if (typeof p === 'string' && path.isAbsolute(p) && isCuratorCheckout(p)) out.push(p);
      }
    } catch { /* no project repositories */ }
  } catch { /* config unreadable: no extra proof */ }
  return [...new Set(out)];
}

/** This computer's own harness config rows (place 3) — only when a home may be read. */
async function ownMachineRows() {
  // appSupportDir's rule: an isolated suite that named no fake home is never
  // handed the maintainer's real harness files.
  if (process.env.CURATOR_TEST_USER_DATA_DIR && !homeOverride && !process.env.CURATOR_TEST_SETUP_HOME) return [];
  const h = home();
  if (!h) return [];
  try {
    const { collectMachineSetup } = await import('./setup-check.js');
    const { getDomainsDir } = await import('./config.js');
    let domainsDir = '';
    try { domainsDir = getDomainsDir(); } catch { domainsDir = ''; }
    return collectMachineSetup({ home: h, repo: '', skillsDir: null, repoSkills: null, domainsDir, hookSummary: {} });
  } catch { return []; }
}

/**
 * Every install on THIS computer, from proof on its own disk. `repoPath`,
 * `machineRows` and `candidatePaths` are the Projects check's extras (the
 * project's repository, its own harness rows, the repository candidates it
 * already found); the call with none of them is cached for 60 s.
 */
export async function localInstallsHere({ repoPath = null, machineRows = null, candidatePaths = [] } = {}) {
  const extras = Array.isArray(candidatePaths) ? candidatePaths : [];
  const plain = !repoPath && !machineRows && !extras.length;
  if (plain && _hereCache.value && Date.now() - _hereCache.at < INSTALLS_HERE_TTL_MS) return _hereCache.value;
  const rows = Array.isArray(machineRows) ? machineRows : await ownMachineRows();
  const checkouts = await checkoutsNamedHere();
  const value = await localInstalls({ repoPath, machineRows: rows, candidatePaths: [...checkouts, ...extras] });
  if (plain) _hereCache = { at: Date.now(), value };
  return value;
}

