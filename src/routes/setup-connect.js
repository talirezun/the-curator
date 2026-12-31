/**
 * "Connect your AI agent" — the HTTP door of the Setup installer (the Setup
 * release, package S2). Mounted at /api/setup/connect, in its OWN file so
 * `routes/setup.js` keeps its header promise: no route there writes a harness
 * config, a skill folder or a repository file.
 *
 *   GET  /overview        (moved to routes/setup-overview.js in v4.17.0; same URL, mounted before this router)
 *   GET  /harnesses       the agent harnesses the picker offers, what this computer can connect
 *                         (kept 30 s; a declared cross-site read is refused — audit L7)
 *   POST /plan            {harness|harnesses, role, domain?, project?, parts?, replaceEdited?}
 *                         → the preview and a single-use token. WRITES NOTHING.
 *   POST /apply           {token} → re-plans from disk, refuses if the plan moved, writes
 *   GET  /checklist       harness, domain?, project?, since? → the five rows of step 3
 *   GET  /prompt          harness, role, domain?, project? → the agent door's text
 *   GET  /runs            the last 30 days of runs on this computer
 *   POST /undo-plan       {runId} → the preview of putting a run back
 *   POST /undo            {token} → puts it back, all-or-nothing
 *   POST /invite          {invite} → parses an invite code (reads nothing, writes nothing)
 *   v4.17.0 (package I, contract §3.5):
 *   GET  /harnesses       + automatic, group, bin {chosen, version, why}, the Claude app's extension facts
 *   POST /instructions/scan   {domain, project} → which harness reads which file, the rule, A13. READ-ONLY.
 *   POST /instructions/plan   {domain, project, files, keepLocal?, confirmWarning?} → preview + token
 *   POST /instructions/apply  {token} → writes (a run of kind "instructions"; keepLocal adds the
 *                             .git/info/exclude block); the needs summary re-checks the project
 *   POST /extension/plan      {} → the Claude app extension preview + token (refused while its switch is off)
 *   POST /extension/apply     {token} → makes <user-data>/.setup-install/extension/my-curator.mcpb (a run)
 *   POST /extension/open      {token} → opens THAT file with the Claude app (its own Install dialog)
 *
 * The planning and the writing are ONE installer, `src/brain/setup-install/`
 * (read plan.js's header). This file never plans a path, never writes a file
 * and never spawns a command itself: it validates a request, asks the
 * installer, and says the answer in both layouts.
 *
 * THE GATE (the same rules as routes/mcp-install.js, which writes other
 * applications' files too):
 *   - ORIGIN REQUIRED on every POST. server.js's global guard lets a request
 *     with NO Origin through (curl, scripts); this surface changes other
 *     applications' files, so it is reachable only from the app's own page:
 *     missing Origin → 403 `origin_required`, a foreign one → 403
 *     `origin_refused`. Allowed: the loopback origins of the port the request
 *     arrived on.
 *   - BODY ALLOW-LIST: only the named keys; ids from fixed lists; a path, an
 *     entry, a repository folder or any unknown key → 400 `bad_request`. The
 *     folder comes ONLY from this computer's recorded project folder
 *     (`getProjectRepo`), never from a request.
 *   - TOKENS: single-use, 10 minutes, in memory, bound to the exact plan the
 *     person was shown (its fingerprint and its basis). A confirm re-plans from
 *     disk; if the plan is no longer the one that was shown, nothing is written
 *     (409 `plan_changed`), and the installer's own compare-and-swap refuses
 *     any single file that moved (`config_changed`).
 *   - ONE APPLY AT A TIME across processes: the installer's lock file (the
 *     route and `my-curator setup` share it) answers 409 `busy`. This file
 *     keeps no `busy` flag of its own.
 *   - Every sentence carries both layouts (`{simple, pro}`): a refusal, a
 *     restart line, a backup line and an outcome are never Pro-only.
 *
 * A location the table has not verified for this OS is never written
 * (`location_unverified` per item, never an HTTP error); the response carries
 * the agent prompt for that part instead.
 */
import express from 'express';
import { createHash } from 'node:crypto';
import { accessSync, constants as fsConstants, existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { getDomainsDir, getApiKeys, getProjectRepo, getSetupTools, getUiState } from '../brain/config.js';
import { listDomains, getDomainStats, listConversations } from '../brain/files.js';
import * as workingState from '../brain/working-state.js';
import { appPath } from '../brain/paths.js';
import { adapterFor, listHarnesses } from '../brain/harness-adapters.js';
import { harnessRowLabel } from '../brain/harness-names.js';
import {
  claudeSectionElsewhere, collectMachineSetup, creditedRowOf, inspectInstructionFile, STATES, SKILL_NAMES, skillsStatus,
} from '../brain/setup-check.js';
import {
  detectRunning, detectTools, detectWinAppx, detectWinClaudeRunning, detectClis, cliBinFor,
} from '../brain/harness-detect.js';
import { installHome, installPlatform, newToken, TOKEN_RE, TOKEN_TTL_MS } from '../brain/mcp-install.js';
import { getSharedBrains } from '../brain/sharedbrain-config.js';
import {
  planSetup, publicItem, applySetup, planUndo, executeUndo, listRuns, reasonWords, RUN_ID_RE, ROLES, PARTS,
  BACKUP_WORDS, REPO_WORDS,
} from '../brain/setup-install/index.js';
import { vendorFor } from '../brain/setup-install/vendor-cli.js';
import { findBundledCli } from '../brain/harness-bin-discovery.js';
import { chooseCapableBin } from '../brain/setup-install/bin-capability.js';
import { defaultIO } from '../brain/setup-install/common.js';
import { labelOf, AUTOMATIC_HARNESSES } from '../brain/setup-install/plan.js';
import { extensionSupported } from '../brain/harness-locations.js';
import { extensionInstalled } from '../brain/setup-install/mcpb.js';
import { readRuns } from '../brain/setup-install/runs.js';
import { launchNow, detectDeps, sessionStampsById } from './mcp-install.js';
import { presencePayload } from './computers.js';
import {
  projectUseOf, sessionTouchesProject, sessionsFromUsage, savesFromPairs, USED_WINDOW_MS, SAVED_WINDOW_MS,
} from '../brain/in-use.js';
import { decodeInviteToken } from './sharedbrain.js';
import { execFile } from 'node:child_process';
import { getDesktopHook } from '../brain/desktop-host.js';
import { vetRepo } from '../brain/setup-install/section-write.js';
import { readExact } from '../brain/setup-install/common.js';
import { agentsHolds, capFor } from '../brain/setup-install/section-write.js';
import { notUsedIn } from '../brain/not-used.js';
import { scanInstructions, conflictsOf, ruleFor, remoteOnlyNames, WARN_WORDS, WRITABLE_FILES } from '../brain/setup-install/instructions-scan.js';
import { resolveExcludeTarget, EXCLUDE_NAMES } from '../brain/setup-install/exclude-write.js';
import { planExtension, EXTENSION_UNDO_WORDS } from '../brain/setup-install/mcpb.js';
import { applyExtension, applyRemove } from '../brain/setup-install/execute.js';
import { planRemove, REMOVABLE_HARNESSES } from '../brain/setup-install/plan.js';
import { harnessSees, claudeCodeTruth } from '../brain/setup-install/seen.js';
import { REPO_SHARE_WORDS, REPO_KEEP_LOCAL_WORDS } from '../brain/setup-install/words.js';
import { composeSetupPrompt, cliWords } from '../public/next/shared/setup-prompt.js';
import { TEMPLATE } from '../public/next/shared/agent-instructions.js';

const router = express.Router();

/** This app's version (package.json), read once. */
let _appVersion;
export function appVersionNow() {
  if (_appVersion !== undefined) return _appVersion;
  try { _appVersion = JSON.parse(readFileSync(appPath('package.json'), 'utf8')).version || null; } catch { _appVersion = null; }
  return _appVersion;
}

// ── Test seams (never set in production) ───────────────────────────────────
let _deps = null;
/**
 * TEST-ONLY: replace what the route would discover. Keys (all optional):
 *   clis, detected, running, appx, env, io, ctx (applySetup/executeUndo ctx),
 *   now (ms), usage (sessionStamps answer), launch ({launch, launcherState}), machineRows,
 *   presence (computers.js presencePayload answer: Home's "Who is working where").
 */
export function __setSetupDeps(d) { _deps = d || null; harnessesCache = null; }
/** TEST-ONLY: the seams now set (to extend them in one case). */
export function __getSetupDepsForTest() { return _deps ? { ..._deps } : {}; }
export const dep = (k) => (_deps && Object.hasOwn(_deps, k) ? _deps[k] : undefined);

export const HARNESS_IDS = Object.freeze([...listHarnesses(), 'custom']);
const PROJECT_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const BODY_KEYS = Object.freeze(['harness', 'harnesses', 'role', 'domain', 'project', 'parts', 'replaceEdited']);

// ─────────────────────────────────────────────────────────────────────────
// Words the route itself says (both layouts)
// ─────────────────────────────────────────────────────────────────────────

/** Route-level refusals → words. The installer's own codes come from `reasonWords`. */
export const ROUTE_REASONS = Object.freeze({
  origin_required: { simple: 'This can only be started from The Curator\'s own window.', pro: 'No Origin header (origin_required). Only the app\'s own page may start a Setup change.' },
  origin_refused: { simple: 'This request came from another page, so it was blocked.', pro: 'Cross-origin request blocked (origin_refused).' },
  bad_request: { simple: 'That request was not understood, so nothing was changed.', pro: 'Request refused by the body allow-list (bad_request).' },
  token_invalid: { simple: 'This preview was already used, or is unknown. Preview again.', pro: 'Unknown or already-used token (token_invalid).' },
  token_expired: { simple: 'This preview is more than 10 minutes old. Preview again.', pro: 'Token older than 10 minutes (token_expired).' },
  plan_changed: { simple: 'What would change is no longer what you were shown. Nothing was written — preview again.', pro: 'The plan differs from the one that was previewed (plan_changed). Nothing was written.' },
  busy: { simple: 'Another Setup change is running on this computer. Wait a moment, then try again.', pro: 'The cross-process Setup lock is held (busy).' },
  unknown_domain: { simple: 'That domain does not exist.', pro: 'Unknown domain (unknown_domain).' },
  project_not_found: { simple: 'That project is not on this computer (deleted, in the Trash, or never made), so nothing was changed.', pro: 'Unknown project (project_not_found).' },
  run_not_found: { simple: 'That change is not on this computer\'s list.', pro: 'No such run (run_not_found).' },
  plan_failed: { simple: 'The Curator could not work out what to change, so it changed nothing.', pro: 'The planner threw (plan_failed).' },
  apply_failed: { simple: 'Setup stopped before finishing. Check the list below to see what was changed.', pro: 'The executor threw (apply_failed).' },
  invalid_invite: { simple: 'That invite code could not be read.', pro: 'The invite did not parse (invalid_invite).' },
});

function words(code, ctx) {
  return ROUTE_REASONS[code] || reasonWords(code, ctx);
}

export function fail(res, status, code, extra = {}) {
  return res.status(status).json({ ok: false, reason: code, words: words(code), ...extra });
}

// ─────────────────────────────────────────────────────────────────────────
// The gate
// ─────────────────────────────────────────────────────────────────────────

export function gate(req, res, next) {
  const origin = req.get('origin');
  const port = req.socket && req.socket.localPort;
  const allowed = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  if (!origin) return fail(res, 403, 'origin_required');
  if (!allowed.has(origin)) return fail(res, 403, 'origin_refused');
  next();
}

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/**
 * `{request}` or `{error}`. Only the allow-listed keys; every id from a fixed
 * list; NEVER a path. The folder of a project is read from this computer's
 * own record, not from here.
 */
export async function validateRequest(body, { forQuery = false } = {}) {
  if (!isPlainObject(body)) return { error: 'The request must be an object.' };
  const extra = Object.keys(body).filter((k) => !BODY_KEYS.includes(k));
  if (extra.length) return { error: `Unexpected field${extra.length > 1 ? 's' : ''}: ${extra.slice(0, 5).join(', ')}.` };
  if (body.harness !== undefined && body.harnesses !== undefined) return { error: 'Send harness or harnesses, not both.' };
  let harnesses;
  if (body.harnesses !== undefined) {
    if (!Array.isArray(body.harnesses) || !body.harnesses.length || body.harnesses.length > 8) return { error: 'harnesses must list one to eight agent harnesses.' };
    harnesses = body.harnesses;
  } else harnesses = [body.harness];
  if (!harnesses.every((h) => typeof h === 'string' && HARNESS_IDS.includes(h))) return { error: 'harness must name an agent harness from the list.' };
  harnesses = [...new Set(harnesses)];
  const role = body.role === undefined ? 'knowledge' : body.role;
  if (!ROLES.includes(role)) return { error: 'role must be knowledge, build or team.' };
  let parts;
  if (body.parts !== undefined) {
    if (!Array.isArray(body.parts) || !body.parts.length || !body.parts.every((p) => typeof p === 'string' && PARTS.includes(p))) return { error: 'parts may only name mcp, skills or instructions.' };
    parts = [...new Set(body.parts)];
  }
  let domain = null;
  let project = null;
  if (body.domain !== undefined && body.domain !== null) {
    if (typeof body.domain !== 'string' || !PROJECT_RE.test(body.domain)) return { error: 'domain is not a usable name.' };
    domain = body.domain;
  }
  if (body.project !== undefined && body.project !== null) {
    if (typeof body.project !== 'string' || !PROJECT_RE.test(body.project) || !workingState.isSafeSegment(body.project)) return { error: 'project is not a usable name.' };
    project = body.project;
  }
  if (project && !domain) return { error: 'a project needs its domain.' };
  if (domain) {
    const domains = await listDomains();
    if (!domains.includes(domain)) return { error: 'unknown_domain', unknownDomain: true };
    // v4.21.0 (F2): a project that is not here (deleted, in the Trash, never made) is never planned or written.
    if (project && !await workingState.projectIsListed(domain, project)) return { error: 'project_not_found', unknownProject: true };
  }
  let replaceEdited;
  if (body.replaceEdited !== undefined) {
    if (!Array.isArray(body.replaceEdited) || !body.replaceEdited.every((n) => typeof n === 'string' && SKILL_NAMES.includes(n))) return { error: 'replaceEdited may only name the two skills.' };
    replaceEdited = Object.fromEntries(body.replaceEdited.map((n) => [n, true]));
  }
  return { request: { harnesses, role, domain, project, ...(parts ? { parts } : {}), ...(replaceEdited ? { replaceEdited } : {}) } };
}

export function badRequest(res, v) {
  if (v.unknownDomain) return fail(res, 404, 'unknown_domain');
  if (v.unknownProject) return fail(res, 404, 'project_not_found');
  return res.status(400).json({ ok: false, reason: 'bad_request', error: v.error, words: ROUTE_REASONS.bad_request });
}

// ─────────────────────────────────────────────────────────────────────────
// The target computer and the installer's input (shared with the CLI)
// ─────────────────────────────────────────────────────────────────────────

/** The environment keys a location may read. Nothing else leaves this process into the planner. */
const ENV_KEYS = ['APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME', 'CODEX_HOME', 'USERPROFILE'];
function targetEnv() {
  const seam = dep('env');
  if (seam) return seam;
  // An isolated test process reads no real environment.
  if (process.env.CURATOR_TEST_INSTALL_HOME || process.env.CURATOR_TEST_USER_DATA_DIR) return {};
  const out = {};
  for (const k of ENV_KEYS) if (typeof process.env[k] === 'string' && process.env[k]) out[k] = process.env[k];
  return out;
}

/**
 * TEST SEAM `CURATOR_TEST_SETUP_BIN_DIR` (documented in CONTRIBUTING.md): under
 * a test world (`CURATOR_TEST_INSTALL_HOME` set — harness-detect's probes are
 * off, so nothing is ever searched for on PATH) command discovery looks ONLY in
 * this one absolute folder for `<bin>` and reports what it holds. Honoured
 * ONLY while CURATOR_TEST_INSTALL_HOME is set; in production the variable is
 * never read. (vendor-cli.js still refuses any binary outside the OS temp
 * folder under a test process.)
 */
export function testBinDir() {
  if (!process.env.CURATOR_TEST_INSTALL_HOME) return null;
  const d = process.env.CURATOR_TEST_SETUP_BIN_DIR;
  return typeof d === 'string' && path.isAbsolute(d) ? d : null;
}

export async function findClis(bins, deps, ctx = null) {
  const dir = testBinDir();
  if (dir) {
    const byBin = {};
    for (const b of bins) {
      const f = path.join(dir, b);
      try { accessSync(f, fsConstants.X_OK); byBin[b] = f; } catch { byBin[b] = null; }
    }
    return { checked: true, byBin };
  }
  const r = await detectClis(bins, deps).catch(() => ({ checked: false, byBin: {} }));
  // A harness whose desktop app BUNDLES its command (Claude Code, OpenCode) has
  // it off the login-shell PATH: fill what PATH did not find from the bundle
  // folder, the same lookup the planner makes (`resolveVendorBin`), so the
  // detection display and the plan agree. Read-only, vetted at plan time.
  const t = ctx || target();
  const io = t.io || defaultIO();
  const byBin = { ...(r && r.byBin ? r.byBin : {}) };
  let filled = false;
  for (const b of bins) {
    if (byBin[b]) continue;
    const id = harnessIdForBin(b);
    let f = null;
    try { f = id && t.home ? findBundledCli(id, { platform: t.platform, home: t.home, env: t.env, fs: io, appsDirs: testAppsDirs(t.home) }) : null; } catch { f = null; }
    if (f) { byBin[b] = f; filled = true; } else if (!(b in byBin)) byBin[b] = null;
  }
  return { checked: !!(r && r.checked) || filled, byBin };
}

/** Under a test world only the fake home's Applications folder is looked in (never this machine's /Applications). */
export function testAppsDirs(home) {
  return process.env.CURATOR_TEST_INSTALL_HOME && home ? [path.join(home, 'Applications')] : null;
}

/** The harness whose vendor command starts with `bin`, or null. */
export function harnessIdForBin(bin) {
  for (const id of listHarnesses()) { if (cliBinFor(id) === bin) return id; }
  return null;
}

export function target() {
  return { platform: installPlatform(), home: installHome(), env: targetEnv() };
}

async function ambiguousNeeded(project) {
  try { return ((await workingState.ambiguousProjectNames()).get(project) || []).length > 1; } catch { return false; }
}

/** May a CLAUDE.md of this run lead to AGENTS.md? The planner's own rule (section-write.js agentsHolds). */
function holdsIn(repo, { domain, project, domainNeeded }, files, harnesses, { io, platform, onRemote = [] }) {
  return agentsHolds({ repo, inRun: files.includes('AGENTS.md'), mayCreate: !onRemote.includes('AGENTS.md'), cap: capFor(harnesses, 'AGENTS.md'), domain, project, domainNeeded, io, platform });
}

/**
 * The installer's input for a normalised request. `repoOverride` is the CLI's
 * `--repo` (typed in the person's own shell); the route never passes one.
 */
export async function buildSetupInput(request, { repoOverride = null } = {}) {
  const { platform, home, env } = target();
  const launchInfo = dep('launch') || launchNow();
  const harnesses = request.harnesses;
  const deps = dep('deps') || detectDeps(home);
  const bins = [...new Set(harnesses.map((h) => { const v = vendorFor(h); return v && v.bin; }).filter(Boolean))];
  const clis = dep('clis') || (bins.length ? await findClis(bins, deps) : { checked: true, byBin: {} });
  let detected = dep('detected');
  if (!detected) {
    detected = {};
    try {
      const found = await detectTools({ home, deps, clis });
      for (const [id, v] of Object.entries(found)) if (v && v.detected) detected[id] = true;
    } catch { detected = {}; }
  }
  let running = dep('running');
  let appx;
  // v4.17.0 (contract §4.4, §9.2): on macOS too, the Claude app's settings
  // entry is written only once the app has QUIT (it reads the file at launch
  // and may rewrite it on quit); Setup never quits it for the person.
  if (platform === 'darwin' && harnesses.includes('claude-desktop') && !running) {
    const r = await detectRunning(deps).catch(() => ({ checked: false, byId: {} }));
    running = { 'claude-desktop': { checked: r.checked === true, running: !!(r.byId && r.byId['claude-desktop']) } };
  }
  if (platform === 'win32' && harnesses.includes('claude-desktop')) {
    if (!running) running = { 'claude-desktop': await detectWinClaudeRunning(deps).catch(() => ({ checked: false, running: false })) };
    const fams = adapterFor('claude-desktop')?.mcpConfig?.platforms?.win32?.appxFamilies;
    appx = dep('appx') !== undefined ? dep('appx') : (fams ? await detectWinAppx(fams, deps).catch(() => undefined) : undefined);
  }
  // v4.17.0 (contract §3.5 / §4.5): the vendor binary by CAPABILITY — PATH's
  // and the desktop app's bundled one are each asked `mcp add --help`.
  const needMcp = !Array.isArray(request.parts) || request.parts.includes('mcp');
  const capability = dep('capability') || (needMcp ? await capabilityFor(harnesses, clis, { platform, home, env, launch: launchInfo.launch }) : {});
  const repo = repoOverride || (request.domain && request.project ? getProjectRepo(request.domain, request.project) : null);
  const domainNeeded = request.project ? await ambiguousNeeded(request.project) : false;
  const skills = appPath('skills');
  // v4.17.0 (A10): the instruction files follow the scan's rule — prefer an
  // existing file over creating a second one — unless the person chose them.
  let instructionFiles = request.instructionFiles || null;
  const wantsInstr = !Array.isArray(request.parts) || request.parts.includes('instructions');
  // Audit I F-3: what the remote already has is never created here (the
  // planner refuses `file_on_remote`), on EVERY door — so it is read here.
  let onRemote = [];
  let unconfirmedWarn = null;
  if (wantsInstr && repo && request.domain && request.project) {
    const io = dep('io') || defaultIO();
    onRemote = await remoteOnlyNames(repo, ['.curator-project', ...WRITABLE_FILES], { io, platform, ...(dep('gitRead') ? { git: dep('gitRead') } : {}) });
    if (!instructionFiles) {
      // The scan's answer: the harnesses on THIS computer (plus the ones asked
      // for), so a file that changes what another harness here reads is
      // seen — and, with no confirm on this door, not created.
      const present = new Set(['CLAUDE.md', 'AGENTS.md', 'CLAUDE.local.md', '.claude/CLAUDE.md'].filter((n) => { try { return io.lstat(path.join(repo, ...n.split('/'))).isFile(); } catch { return false; } }));
      const here = [...new Set([...(await harnessesHereNow({ domain: request.domain, project: request.project }).catch(() => [])), ...harnesses])];
      const rule = ruleFor({ present, harnessesHere: here, claudeElsewhere: !!claudeSectionElsewhere(repo, { domain: request.domain, project: request.project, domainNeeded }) });
      const files = [...new Set([...rule.write, ...rule.create])];
      if (files.length) instructionFiles = files;
      const warns = conflictsOf({ present, harnessesHere: here }, rule.create, { holds: holdsIn(repo, { ...request, domainNeeded }, files, harnesses, { io, platform, onRemote }) });
      if (warns.length) unconfirmedWarn = Object.fromEntries(rule.create.map((n) => [n, warns[0]]));
    }
  }
  let exclude;
  if (request.keepLocal && repo) {
    exclude = await resolveExcludeTarget(repo, { names: [...EXCLUDE_NAMES], io: dep('io') || defaultIO(), platform, ...(dep('gitRead') ? { git: dep('gitRead') } : {}) });
  }
  return {
    harnesses,
    role: request.role,
    domain: request.domain || undefined,
    project: request.project || undefined,
    domainNeeded,
    parts: request.parts,
    repo: repo || undefined,
    platform, home, env,
    launch: launchInfo.launch,
    launcherState: launchInfo.launcherState,
    skillsSource: existsSync(skills) ? skills : undefined,
    clis,
    capability,
    detected,
    running,
    appx,
    replaceEdited: request.replaceEdited,
    ...(instructionFiles ? { instructionFiles } : {}),
    ...(onRemote.length ? { onRemote } : {}),
    ...(unconfirmedWarn ? { unconfirmedWarn } : {}),
    ...(request.keepLocal ? { keepLocal: true, exclude } : {}),
    ...(dep('io') ? { io: dep('io') } : {}),
    ...(dep('locations') ? { locations: dep('locations') } : {}),
  };
}

/**
 * v4.17.0: `{harnessId: {chosen, version, why}}` for every harness in the
 * request with a vendor command. Candidates: the binary PATH found, then the
 * one the harness's desktop app bundles; each asked `mcp add --help`
 * (bin-capability.js: vetted, argv only, 5 s, cached by realpath + mtime).
 */
export async function capabilityFor(harnesses, clis, { platform, home, env, launch }) {
  const out = {};
  const io = dep('io') || defaultIO();
  const withEnv = !!(launch && launch.env && Object.keys(launch.env).length);
  for (const h of harnesses) {
    const v = vendorFor(h);
    if (!v) continue;
    const pathBin = clis && clis.byBin ? clis.byBin[v.bin] : null;
    let bundled = null;
    try { bundled = home ? findBundledCli(h, { platform, home, env, fs: io, appsDirs: testAppsDirs(home) }) : null; } catch { bundled = null; }
    // Under a test world the bundled lookup is the seam folder's business only.
    if (testBinDir()) bundled = null;
    try {
      out[h] = await chooseCapableBin(h, { candidates: [pathBin, bundled], platform, io, home, withEnv, exec: dep('exec') || undefined });
    } catch { out[h] = { chosen: null, version: null, why: 'none', tried: [] }; }
  }
  return out;
}

/** The ctx the installer's executor and undo take (seams only; defaults otherwise). */
export function installerCtx(extra = {}) {
  return { ...(dep('ctx') || {}), ...extra };
}

/** A plan's identity, for the token: what would change, by which method, against which bytes. */
export function fingerprintPlan(plan) {
  // Audit F5: WHERE each item writes is part of the identity — a preview for
  // one folder never applies into another (the recorded folder can change
  // between preview and confirm, from another window or `my-curator setup --repo`).
  const rows = plan.items.map((i) => [i.id, i.part, i.method, i.action, i.reason || null, i.basis === undefined ? null : i.basis, i.target && i.target.abs ? i.target.abs : null]);
  return createHash('sha256').update(JSON.stringify({ role: plan.role, harnesses: plan.harnesses, domain: plan.domain, project: plan.project, rows })).digest('hex');
}

// Parts the agent prompt does for a refused item (never an upload; never a missing project).
const PROMPT_REASONS = new Set(['location_unverified', 'no_writer', 'location_not_writable', 'toml_has_entry', 'toml_unreadable', 'toml_shape_conflict',
  'config_unverified', 'config_relocated', 'config_unconfirmed', 'config_ambiguous', 'config_not_found', 'cli_not_found', 'cli_script_shim', 'cli_failed',
  'cli_timeout', 'cli_unverified_result', 'jsonc', 'no_instruction_file', 'not_detected', 'entry_has_own_keys', 'cli_capability_missing']);

export function unverifiedPartsOf(plan) {
  const set = new Set();
  for (const it of plan.refusals || []) {
    if (!['mcp', 'skills', 'instructions'].includes(it.part)) continue;
    if (PROMPT_REASONS.has(it.reason)) set.add(it.part);
  }
  return [...set];
}

const OS_WORD = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };

/**
 * v4.17.1 (A8): THIS install's `my-curator` command by absolute path — nothing
 * is on PATH on Windows, and a version-hashed path changes on update, so the
 * prompt carries the runtime and the script of this very install. The
 * packaged app runs its own binary as Node (ELECTRON_RUN_AS_NODE=1, as the MCP
 * server does); a repository install runs its node. null when this install
 * has no `bin/curator.js` (then the prompt says the bare `my-curator`).
 */
export function cliLaunch() {
  const seam = dep('cli');
  if (seam !== undefined) return seam;
  // An isolated test process names no real path of this machine (frozen fixtures).
  if (process.env.CURATOR_TEST_INSTALL_HOME || process.env.CURATOR_TEST_USER_DATA_DIR) return null;
  const script = appPath('bin', 'curator.js');
  if (!existsSync(script)) return null;
  // Capability, not install form: an Electron binary runs a script only as Node.
  return (process.versions && process.versions.electron)
    ? { command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1' } }
    : { command: process.execPath, args: [script] };
}

export function promptFor(plan, input) {
  return composeSetupPrompt({
    harness: plan.harnesses[0] || 'custom', role: plan.role, domain: plan.domain, project: plan.project,
    os: OS_WORD[plan.platform] || null, launchCommand: input.launch, unverifiedParts: unverifiedPartsOf(plan),
    cli: cliLaunch(),
  });
}

/** The words that say what the plan as a whole does, in both layouts. */
export function planWords(plan) {
  const changes = plan.items.filter((i) => i.action === 'add' || i.action === 'update');
  const refused = plan.refusals.length;
  const n = changes.length;
  if (!n && !refused) return { simple: 'Everything is already set up. The Curator changes nothing.', pro: 'All items unchanged.' };
  const simple = n ? `The Curator changes ${n} thing${n === 1 ? '' : 's'} on this computer.` : 'The Curator changes nothing here.';
  const tail = refused ? ` ${refused} part${refused === 1 ? '' : 's'} cannot be done here; each says why and who does it.` : '';
  return { simple: simple + tail, pro: `${n} to write, ${plan.items.length - n - refused} unchanged, ${refused} refused.${tail ? ' ' + tail.trim() : ''}` };
}

/** A `my-curator …` line with this install's own command by absolute path (A8). */
export function commandHere(line, platform) {
  const head = cliWords(cliLaunch(), OS_WORD[platform] || null);
  return head && typeof line === 'string' && line.startsWith('my-curator ') ? `${head}${line.slice('my-curator'.length)}` : line;
}

export function publicPlanView(plan, input) {
  const items = plan.items.map(publicItem);
  const writes = plan.items.some((i) => i.action === 'add' || i.action === 'update');
  return {
    platform: plan.platform,
    role: plan.role,
    harnesses: plan.harnesses,
    domain: plan.domain,
    project: plan.project,
    items,
    refusals: plan.refusals.map((r) => r.id),
    restart: plan.restart,
    otherWays: { command: commandHere(plan.otherWays.command, plan.platform), prompt: promptFor(plan, input) },
    // v4.17.1 (A11): the project's folder is not set on this computer: the flow asks for it.
    needsFolder: plan.needsFolder === true,
    backupWords: plan.backupWords || (writes ? BACKUP_WORDS : null),
    repoWords: plan.repoWords || null,
    writes,
    words: planWords(plan),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Tokens
// ─────────────────────────────────────────────────────────────────────────

const tokens = new Map(); // token → {kind, request|runId, basis, fp, expiresAt}
const TOKEN_MAX = 32;

/** TEST-ONLY. */
export function __tokenCount() { return tokens.size; }
export function __expireAllTokens() { for (const t of tokens.values()) t.expiresAt = 0; }

function issue(rec) {
  const now = Date.now();
  for (const [t, v] of tokens) if (v.expiresAt <= now) tokens.delete(t);
  while (tokens.size >= TOKEN_MAX) tokens.delete(tokens.keys().next().value);
  const token = newToken();
  const expiresAt = now + TOKEN_TTL_MS;
  tokens.set(token, { ...rec, expiresAt });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

/** Take a token (single use, whatever happens next): the record, or an error code. */
function take(body, kind) {
  if (!isPlainObject(body) || Object.keys(body).length !== 1 || typeof body.token !== 'string' || !TOKEN_RE.test(body.token)) return { bad: true };
  const rec = tokens.get(body.token);
  if (!rec || rec.kind !== kind) return { code: 'token_invalid' };
  tokens.delete(body.token);
  if (rec.expiresAt <= Date.now()) return { code: 'token_expired' };
  return { rec };
}

// ─────────────────────────────────────────────────────────────────────────
// POST /plan and /apply
// ─────────────────────────────────────────────────────────────────────────

router.post('/plan', gate, async (req, res) => {
  const v = await validateRequest(req.body);
  if (!v.request) return badRequest(res, v);
  let input;
  let plan;
  try {
    input = await buildSetupInput(v.request);
    plan = planSetup(input);
  } catch (e) {
    return fail(res, 500, 'plan_failed', { error: e && e.message });
  }
  const view = publicPlanView(plan, input);
  const t = view.writes ? issue({ kind: 'plan', request: v.request, basis: plan.basis, fp: fingerprintPlan(plan) }) : { token: null, expiresAt: null };
  res.json({ ok: true, ...t, ...view });
});

/** Said when the copies were kept but Undo cannot put this run back (audit F2). */
export const BACKUP_KEPT_WORDS = 'A copy of each file was kept first.';

/**
 * Can Undo put run `runId` back? `{ok, words}`: `words` (both layouts) only
 * when it cannot, naming the first reason — never "Undo puts these back" then.
 */
export async function undoAnswer(runId) {
  if (!runId) return { ok: false, words: null };
  let u;
  try { u = planUndo(runId, await undoCtx()); } catch { u = null; }
  if (u && u.ok) return { ok: true, words: null };
  const first = u && u.refusals && u.refusals[0];
  const w = first && first.words ? first.words : reasonWords(u ? u.reason : 'run_not_found');
  return { ok: false, words: { simple: `Undo cannot put this change back here. ${w.simple}`, pro: `planUndo(${runId}) refused: ${w.pro}` } };
}

/** A result as a response may carry it: no hashes, no absolute backup path, no argv. */
export function publicResult(r) {
  return {
    id: r.id, part: r.part, method: r.method, action: r.action, harness: r.harness, harnesses: r.harnesses,
    outcome: r.outcome, reason: r.reason || null, detail: r.detail || null, display: r.display || null,
    backedUp: !!r.backup, words: r.words,
    ...(r.leadTo ? { leadTo: r.leadTo } : {}),
    // v4.17.1 (A2): does the harness itself see My Curator now (and how that was read).
    ...(r.part === 'mcp' && r.seen !== undefined ? { seen: r.seen, seenBy: r.seenBy || null } : {}),
  };
}

/**
 * v4.17.1 (A13): per harness, is it CONNECTED after this run — only when the
 * harness itself sees My Curator (`seen: true` on its MCP row). A refused or
 * unseen row is false; a harness with no MCP row in the run is left out.
 */
export function connectedOf(results) {
  const out = {};
  for (const r of results || []) {
    if (r.part !== 'mcp' || /:stray$/.test(String(r.id))) continue;
    const ok = r.outcome !== 'refused' && r.seen === true;
    out[r.harness] = Object.hasOwn(out, r.harness) ? out[r.harness] && ok : ok;
  }
  return out;
}

/** v4.17.1 (A13): the run is done only when every part is done and every harness sees My Curator. */
export function runDone(results) {
  return (results || []).every((r) => r.outcome !== 'refused' && r.outcome !== 'waiting' && r.reason !== 'not_seen'
    && !(r.part === 'mcp' && !/:stray$/.test(String(r.id)) && r.seen === false));
}

router.post('/apply', gate, async (req, res) => {
  const t = take(req.body, 'plan');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const { rec } = t;
  let input;
  let fresh;
  try {
    input = await buildSetupInput(rec.request);
    fresh = planSetup(input);
  } catch (e) {
    return fail(res, 500, 'plan_failed', { error: e && e.message });
  }
  // The plan on disk now is not the plan the person was shown: nothing is written.
  if (fingerprintPlan(fresh) !== rec.fp) return fail(res, 409, 'plan_changed');
  let out;
  try {
    out = await applySetup(input, installerCtx(), { expectBasis: rec.basis });
  } catch (e) {
    return fail(res, 500, 'apply_failed', { error: e && e.message });
  }
  if (!out.ok) return fail(res, 409, out.reason === 'busy' ? 'busy' : 'apply_failed');
  const results = out.results.map(publicResult);
  dropHarnessesCache();
  // v4.17.0 (B amendment 6): the project's needs are re-checked in the ONE needs summary.
  await refreshAfter(rec.request.domain, rec.request.project);
  runProjects.set(out.runId, { domain: rec.request.domain, project: rec.request.project });
  // Audit F2: Undo is promised only when Undo can do it.
  const undo = await undoAnswer(out.runId);
  res.json({
    ok: true,
    runId: out.runId,
    results,
    writtenAt: out.writtenAt,
    recorded: out.recorded,
    restart: results.some((r) => r.outcome === 'written' || r.outcome === 'created') ? out.restart : null,
    backupWords: results.some((r) => r.backedUp) ? (undo.ok ? BACKUP_WORDS : BACKUP_KEPT_WORDS) : null,
    repoWords: fresh.repoWords || null,
    undoWords: undo.ok ? { simple: 'Undo puts these back, for 30 days.', pro: `Run ${out.runId}: Undo restores the copies, for 30 days, on this computer.` } : null,
    noUndoWords: undo.words,
    connected: connectedOf(out.results),
    done: runDone(out.results),
    needsFolder: out.results.some((r) => r.outcome === 'waiting' && r.reason === 'folder_needed'),
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Runs and undo
// ─────────────────────────────────────────────────────────────────────────

router.get('/runs', (_req, res) => {
  try { res.json({ ok: true, runs: listRuns() }); } catch (e) { fail(res, 500, 'plan_failed', { error: e && e.message }); }
});

export async function undoCtx() {
  const { platform, home, env } = target();
  const bins = ['claude', 'codex', 'agy', 'opencode'];
  const clis = dep('clis') || await findClis(bins, dep('deps') || detectDeps(home));
  return installerCtx({ platform, home, env, clis, ...(dep('io') ? { io: dep('io') } : {}) });
}

function publicUndoItem(u) {
  return { id: u.id, part: u.part, method: u.method, harness: u.harness, action: u.action, reason: u.reason || null, display: u.display || null, words: u.words };
}

router.post('/undo-plan', gate, async (req, res) => {
  const b = req.body;
  if (!isPlainObject(b) || Object.keys(b).length !== 1 || typeof b.runId !== 'string' || !RUN_ID_RE.test(b.runId)) return badRequest(res, { error: 'The request body must be {runId}.' });
  let plan;
  try { plan = planUndo(b.runId, await undoCtx()); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  const items = plan.items.map(publicUndoItem);
  if (!plan.ok) {
    return res.json({ ok: false, runId: b.runId, reason: plan.reason, words: words(plan.reason), items, refusals: plan.refusals.map(publicUndoItem), token: null });
  }
  const t = issue({ kind: 'undo', runId: b.runId, basis: plan.basis });
  res.json({
    ok: true, runId: b.runId, ...t, items, refusals: [],
    words: { simple: `Undo puts back ${items.length} thing${items.length === 1 ? '' : 's'} on this computer, exactly as they were.`, pro: `Restores ${items.length} item(s) from run ${b.runId}; all or nothing.` },
  });
});

router.post('/undo', gate, async (req, res) => {
  const t = take(req.body, 'undo');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const { rec } = t;
  let out;
  try { out = await executeUndo(rec.runId, await undoCtx(), { expectBasis: rec.basis }); } catch (e) { return fail(res, 500, 'apply_failed', { error: e && e.message }); }
  dropHarnessesCache();
  if (!out.ok && out.reason === 'busy') return fail(res, 409, 'busy');
  if (!out.ok && out.reason === 'config_changed') return fail(res, 409, 'plan_changed');
  if (!out.ok && (!out.results || !out.results.length)) return fail(res, 409, out.reason || 'apply_failed', { items: (out.refusals || []).map(publicUndoItem) });
  // What was put back (all or part) changes the project's needs, a commit that was waiting among them.
  const at = runProjects.get(rec.runId);
  if (at) await refreshAfter(at.domain, at.project);
  res.json({
    ok: !!out.ok, runId: out.runId || null, undoes: rec.runId, complete: out.complete === true,
    // Audit F7: an undo that stopped part way says so in Simple — what is back, what is not, why.
    words: out.complete === true ? null : (out.words || null),
    results: (out.results || []).map((r) => ({ id: r.id, part: r.part, method: r.method, action: r.action, outcome: r.outcome, reason: r.reason || null, display: r.display || null, words: r.words })),
  });
});

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): POST /remove-plan and /remove — Remove from this computer
// ─────────────────────────────────────────────────────────────────────────
//
// Connect's exact reverse, through the same installer (plan.js planRemove →
// execute.js applyRemove): the preview first, token-bound like /plan and
// /apply (single use, 10 minutes, the plan's fingerprint re-checked from
// disk), body `{harness}` / `{token}` ONLY, one `remove` run with ONE Undo
// (/undo-plan and /undo, unchanged). Never another server, never another
// computer.

/** The harnesses connected on THIS computer (their entry is present, working or not). */
export function connectedHere(rows) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.id === 'string' && r.bridge && (r.bridge.state === STATES.OK || r.bridge.state === STATES.FIX)).map((r) => r.id);
}

/** The installer's input for a Remove of `harness` on this computer. */
export async function buildRemoveInput(harness) {
  const { platform, home, env } = target();
  const deps = dep('deps') || detectDeps(home);
  const v = vendorFor(harness);
  const clis = dep('clis') || (v ? await findClis([v.bin], deps) : { checked: true, byBin: {} });
  let running = dep('running');
  let appx;
  if (harness === 'claude-desktop' && !running) {
    if (platform === 'darwin') {
      const r = await detectRunning(deps).catch(() => ({ checked: false, byId: {} }));
      running = { 'claude-desktop': { checked: r.checked === true, running: !!(r.byId && r.byId['claude-desktop']) } };
    } else if (platform === 'win32') running = { 'claude-desktop': await detectWinClaudeRunning(deps).catch(() => ({ checked: false, running: false })) };
  }
  if (platform === 'win32' && harness === 'claude-desktop') {
    const fams = adapterFor('claude-desktop')?.mcpConfig?.platforms?.win32?.appxFamilies;
    appx = dep('appx') !== undefined ? dep('appx') : (fams ? await detectWinAppx(fams, deps).catch(() => undefined) : undefined);
  }
  const skills = appPath('skills');
  return {
    harness, platform, home, env, clis, running, appx,
    connected: connectedHere(machineRowsFor(home, '')).filter((id) => id !== harness),
    skillsSource: existsSync(skills) ? skills : undefined,
    ...(dep('io') ? { io: dep('io') } : {}),
    ...(dep('locations') ? { locations: dep('locations') } : {}),
  };
}

/** A Remove plan as a page may see it (no bytes, no absolute paths, no env values). */
export function publicRemoveView(plan) {
  return {
    platform: plan.platform,
    harness: plan.harness,
    items: plan.items.map(publicItem),
    refusals: plan.refusals.map((r) => r.id),
    writes: plan.writes,
    note: plan.note,
    label: labelOf(plan.harness),
  };
}

function removeBody(b) {
  return isPlainObject(b) && Object.keys(b).length === 1 && typeof b.harness === 'string' && REMOVABLE_HARNESSES.includes(b.harness) ? b.harness : null;
}

router.post('/remove-plan', gate, async (req, res) => {
  const harness = removeBody(req.body);
  if (!harness) return badRequest(res, { error: 'The request body must be {harness}, an agent harness Setup can connect.' });
  let plan;
  try { plan = planRemove(await buildRemoveInput(harness)); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  const t = plan.writes ? issue({ kind: 'remove', harness, basis: plan.basis, fp: fingerprintPlan(plan) }) : { token: null, expiresAt: null };
  res.json({ ok: true, ...t, ...publicRemoveView(plan) });
});

router.post('/remove', gate, async (req, res) => {
  const t = take(req.body, 'remove');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const { rec } = t;
  let input;
  let fresh;
  try {
    input = await buildRemoveInput(rec.harness);
    fresh = planRemove(input);
  } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  if (fingerprintPlan(fresh) !== rec.fp) return fail(res, 409, 'plan_changed');
  let out;
  try { out = await applyRemove(input, installerCtx(), { expectBasis: rec.basis }); } catch (e) { return fail(res, 500, 'apply_failed', { error: e && e.message }); }
  if (!out.ok) return fail(res, 409, out.reason === 'busy' ? 'busy' : 'apply_failed');
  dropHarnessesCache();
  const results = out.results.map(publicResult);
  const undo = await undoAnswer(out.runId);
  const removed = results.some((r) => r.part === 'mcp' && (r.outcome === 'removed' || r.outcome === 'written'));
  res.json({
    ok: true, runId: out.runId, results, writtenAt: out.writtenAt, recorded: out.recorded,
    removed, done: results.every((r) => r.outcome !== 'refused'),
    undoWords: undo.ok ? { simple: 'Undo puts it back, for 30 days.', pro: `Run ${out.runId}: Undo puts back the entry and the skill folders, for 30 days, on this computer.` } : null,
    noUndoWords: undo.words,
  });
});

// ─────────────────────────────────────────────────────────────────────────
// GET /harnesses
// ─────────────────────────────────────────────────────────────────────────

const PICK_FIRST = ['claude-code', 'claude-desktop', 'codex', 'antigravity', 'opencode', 'cursor'];
/** How recent a session from a harness counts as "used on this computer" (Home's window). */
export const USED_HERE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Audit L7. Detection starts login shells (one per vendor command looked
 * for), so the answer is kept 30 s — another page cannot make this computer
 * start shells in a loop by asking again — and dropped after every apply or
 * undo (the picker then reads fresh). A browser fetch from ANOTHER site is
 * refused when the browser says so (Sec-Fetch-Site); the global Host guard
 * already refuses a rebinding name.
 */
export const HARNESSES_CACHE_MS = 30_000;
let harnessesCache = null; // {at, body}
let harnessDetections = 0;
/** TEST-ONLY: how many times detection really ran. */
export function __harnessDetections() { return harnessDetections; }
export function dropHarnessesCache() { harnessesCache = null; }

/** v4.17.0 (A11): is `id` connected automatically on `platform`? (The Claude app has no Linux build.) */
export function isAutomatic(id, platform) {
  if (!AUTOMATIC_HARNESSES.includes(id)) return false;
  if (id === 'claude-desktop' && platform === 'linux') return false;
  return true;
}

/**
 * v4.17.0 (A14, contract §3.5.1): which connection the Claude app's chat uses.
 * `settings` = our entry in claude_desktop_config.json (the plan reads it:
 * none/update = present); `installed` = a "my-curator" extension in the
 * Claude app's extensions folder (read-only; null where unverified). The
 * settings entry wins where both exist (the app merges config over extensions).
 */
export function extensionFacts({ platform, home, claudeMcp }) {
  let settings = !!(claudeMcp && (claudeMcp.action === 'none' || claudeMcp.action === 'update' || claudeMcp.reason === 'entry_has_own_keys'));
  // A refused plan (the app running, a file it cannot change) still says whether OUR entry is there: read it.
  if (!settings && claudeMcp && typeof claudeMcp.file === 'string') {
    const r = readExact(claudeMcp.file, dep('io') || defaultIO(), { platform, maxBytes: 4 * 1024 * 1024 });
    if (r.state === 'ok') { try { const j = JSON.parse(r.bytes.toString('utf8').replace(/^\uFEFF/, '')); settings = !!(j && j.mcpServers && Object.hasOwn(j.mcpServers, 'my-curator')); } catch { /* unreadable: unknown */ } }
  }
  const supported = extensionSupported(platform);
  let installed = null;
  try { installed = extensionInstalled({ platform, home, io: dep('io') || defaultIO() }); } catch { installed = null; }
  const active = settings ? 'settings' : installed === true ? 'extension' : 'none';
  return { supported, installed, active, settings };
}

/**
 * v4.17.1 (A9, A13): is `id` connected now? Read-only, from the file(s) the
 * harness loads (no command is run here: the picker is polled). Claude Code
 * answers for its two places: the terminal (~/.claude.json, at user scope or
 * any project's) and the Claude app's Code tab (the Claude app's settings).
 */
export async function connectedNow(id, plan, input) {
  const io = dep('io') || defaultIO();
  const { platform, home, launch } = input;
  if (id === 'claude-code') {
    return claudeCodeTruth({ home, platform, io, launch, desktopFile: claudeDesktopFile(input) });
  }
  const it = (plan.items || []).find((i) => i.part === 'mcp' && !i.stray && typeof i.file === 'string');
  if (!it) return { seen: null };
  const s = await harnessSees(id, { file: it.file, launch, io, platform, home, bins: {} });
  return { seen: s.seen };
}

/** The Claude app's settings file on this computer (for the Code tab's answer), or null. */
function claudeDesktopFile(input) {
  try {
    const plan = planSetup({ ...input, harnesses: ['claude-desktop'], parts: ['mcp'], running: undefined });
    const it = plan.items.find((i) => i.part === 'mcp' && typeof i.file === 'string');
    return it ? it.file : null;
  } catch { return null; }
}

/** Refuse a cross-site browser read when the browser declares it. */
export function sameSiteOnly(req, res, next) {
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return fail(res, 403, 'origin_refused');
  next();
}

router.get('/harnesses', sameSiteOnly, async (_req, res) => {
  const nowMs = Date.now();
  if (harnessesCache && nowMs - harnessesCache.at < HARNESSES_CACHE_MS) return res.json(harnessesCache.body);
  harnessDetections++;
  try {
    const { platform, home } = target();
    const deps = dep('deps') || detectDeps(home);
    // v4.15.1 (cold gate, UX1 item 5): a harness that USED The Curator on
    // this computer (the local usage log) is on this computer too — Home's
    // "Who is working where" listed it while the picker's "Found on this
    // computer" did not. Read-only; the stamps are this computer's own log.
    const stampsP = Promise.resolve(dep('usage') || sessionStampsById()).catch(() => ({ used: {}, started: {} }));
    // …and EXACTLY what Home's "Who is working where" lists for this computer
    // (computers.js presencePayload `here`: in use now, open now, used within
    // its window) — the same source, so the two can never disagree.
    const presP = dep('presence') !== undefined ? Promise.resolve(dep('presence')) : presencePayload(nowMs).catch(() => null);
    const [running, tools, stampsH, presence] = await Promise.all([
      dep('running') ? Promise.resolve({ checked: true, byId: Object.fromEntries(Object.entries(dep('running')).map(([k, v]) => [k, !!(v && v.running)])) }) : detectRunning(deps),
      dep('detected') ? Promise.resolve(Object.fromEntries(Object.keys(dep('detected')).map((k) => [k, { detected: { by: 'seam' } }]))) : findClis(HARNESS_IDS.map(cliBinFor).filter(Boolean), deps).then((clis) => detectTools({ home, deps, clis })).catch(() => ({})),
      stampsP,
      presP,
    ]);
    const hereRows = presence && Array.isArray(presence.here) ? presence.here : [];
    // Home's own words for a harness that has a connection to The Curator right
    // now: a harness in use or open IS connected (the Setup picker says so).
    const liveBy = new Map(hereRows.filter((r) => r && typeof r.id === 'string' && (r.inUseNow === true || r.openNow === true)).map((r) => [r.id, r.inUseNow === true ? 'inUseNow' : 'openNow']));
    const liveHere = new Set(hereRows.filter((r) => r && (r.inUseNow === true || r.openNow === true)).map((r) => r.id));
    const inUseHere = new Set(hereRows.filter((r) => r && typeof r.id === 'string').map((r) => r.id));
    const nowH = dep('now') ? dep('now') : nowMs;
    const usedHere = (id) => {
      const t = Math.max(Date.parse((stampsH && stampsH.used && stampsH.used[id]) || '') || 0, Date.parse((stampsH && stampsH.started && stampsH.started[id]) || '') || 0);
      return t > 0 && nowH - t <= USED_HERE_MS;
    };
    const list = [];
    for (const id of HARNESS_IDS) {
      const a = adapterFor(id);
      const canConnect = { mcp: false, skills: false, instructions: false };
      let binInfo = { chosen: null, version: null, why: 'none' };
      let claudeMcp = null;
      let why = null;
      let connected = null;
      if (PICK_FIRST.includes(id) || id === 'custom') {
        try {
          const input = await buildSetupInput({ harnesses: [id], role: 'build', domain: 'x', project: 'x' });
          const plan = planSetup({ ...input, domain: 'x', project: 'x', repo: undefined });
          const c = input.capability && input.capability[id];
          if (c) binInfo = { chosen: c.chosen, version: c.version, why: c.why };
          if (id === 'claude-desktop') claudeMcp = plan.items.find((i) => i.part === 'mcp') || null;
          for (const part of ['mcp', 'skills']) {
            const its = plan.items.filter((i) => i.part === part);
            canConnect[part] = its.length > 0 && its.every((i) => i.action !== 'refuse');
            // v4.17.1 (A6): a part Setup cannot do here SAYS why, in plain words (both layouts).
            const no = its.find((i) => i.action === 'refuse');
            if (no) (why ||= {})[part] = no.words || reasonWords(no.reason, { harness: labelOf(id) });
          }
          if (id !== 'custom' && id !== 'cursor') connected = await connectedNow(id, plan, input).catch(() => null);
          // Instructions need a project's folder; whether the file can be written depends on the table only.
          const ins = plan.items.filter((i) => i.part === 'instructions' && i.action !== 'wait' && i.reason !== 'repo_not_set' && i.reason !== 'project_not_set');
          canConnect.instructions = !ins.some((i) => i.reason === 'no_instruction_file' || i.reason === 'location_unverified');
        } catch { /* a harness that cannot be planned reads as can't-connect */ }
      }
      // Running: its app process (ps), or its connection to The Curator is open
      // or asked within 10 min here (Home's "open now" / "in use now").
      const isRunning = (running && running.byId ? running.byId[id] === true : false) || liveHere.has(id);
      const found = tools && tools[id] && tools[id].detected;
      // v4.17.0 (owner A11, contract §3.5.1): four harnesses (five ids) are
      // automatic on an OS where they are verified; every other one is custom.
      const automatic = isAutomatic(id, platform);
      const group = automatic ? 'automatic' : 'custom';
      list.push({
        id,
        label: id === 'custom' ? 'Custom agent harness' : (a ? (automatic || id === 'claude-desktop' ? harnessRowLabel(id, a.label) : `${a.label} (custom)`) : id),
        automatic,
        group,
        bin: binInfo,
        ...(id === 'claude-desktop' ? { extension: extensionFacts({ platform, home, claudeMcp }) } : {}),
        detected: isRunning ? 'running' : found ? 'installed' : id !== 'custom' && (usedHere(id) || inUseHere.has(id)) ? 'used' : null,
        canConnect,
        ...(why ? { why } : {}),
        // v4.17.1 (A9, A13): read now from the file(s) the harness loads — true, false, or null (could not read).
        ...(connected ? { connected } : {}),
        ...(liveBy.has(id) ? { live: liveBy.get(id) } : {}),
        ...(id === 'custom' ? { custom: true } : {}),
        ...(PICK_FIRST.includes(id) || id === 'custom' ? {} : { more: true }),
      });
    }
    list.sort((x, y) => {
      // The automatic ones first, then the custom ones; the synthetic Custom entry last.
      if (x.group !== y.group) return x.group === 'automatic' ? -1 : 1;
      const ix = PICK_FIRST.indexOf(x.id); const iy = PICK_FIRST.indexOf(y.id);
      const rx = ix === -1 ? (x.id === 'custom' ? 99 : 50) : ix; const ry = iy === -1 ? (y.id === 'custom' ? 99 : 50) : iy;
      return rx - ry;
    });
    const body = { ok: true, platform, harnesses: list };
    harnessesCache = { at: nowMs, body };
    res.json(body);
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /prompt
// ─────────────────────────────────────────────────────────────────────────

function queryBody(q) {
  const o = {};
  for (const k of ['harness', 'role', 'domain', 'project']) if (typeof q[k] === 'string' && q[k]) o[k] = q[k];
  const extra = Object.keys(q).filter((k) => !['harness', 'role', 'domain', 'project'].includes(k));
  return { body: o, extra };
}

router.get('/prompt', sameSiteOnly, async (req, res) => {
  const { body, extra } = queryBody(req.query);
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  const v = await validateRequest(body);
  if (!v.request) return badRequest(res, v);
  try {
    const input = await buildSetupInput(v.request);
    const plan = planSetup(input);
    res.json({ ok: true, text: promptFor(plan, input) });
  } catch (e) { fail(res, 500, 'plan_failed', { error: e && e.message }); }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /checklist — step 3, from the existing checks
// ─────────────────────────────────────────────────────────────────────────

const FIVE_MIN = 5 * 60 * 1000;

function agoWords(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 90) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function machineRowsFor(home, repo) {
  const seam = dep('machineRows');
  if (typeof seam === 'function') return seam(home);
  if (Array.isArray(seam)) return seam;
  if (!home) return [];
  try {
    const skills = appPath('skills');
    return collectMachineSetup({ home, repo: repo || '', skillsDir: existsSync(skills) ? skills : null, domainsDir: getDomainsDir() });
  } catch { return []; }
}

async function topicFor(domain) {
  if (!domain) return null;
  try {
    const idx = path.join(getDomainsDir(), domain, 'wiki', 'index.md');
    const text = readFileSync(idx, 'utf8').slice(0, 200000);
    const m = /\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/.exec(text);
    const title = m ? (m[2] || m[1]).trim() : '';
    if (title && title.length <= 80) return title;
  } catch { /* none */ }
  return domain;
}

router.get('/checklist', sameSiteOnly, async (req, res) => {
  const q = req.query;
  const extra = Object.keys(q).filter((k) => !['harness', 'role', 'domain', 'project', 'since'].includes(k));
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  const v = await validateRequest({ harness: q.harness, role: typeof q.role === 'string' ? q.role : undefined, domain: q.domain || undefined, project: q.project || undefined });
  if (!v.request) return badRequest(res, v);
  const { harnesses: [harness], role, domain, project } = v.request;
  let since = null;
  if (q.since !== undefined) {
    since = typeof q.since === 'string' ? Date.parse(q.since) : NaN;
    if (!Number.isFinite(since)) return badRequest(res, { error: 'since must be a time.' });
  }
  try {
    const { platform, home } = target();
    const label = labelOf(harness);
    const repo = domain && project ? getProjectRepo(domain, project) : null;
    let repoOk = false;
    try { repoOk = !!repo && statSync(repo).isDirectory(); } catch { repoOk = false; }
    const machineRowsHere = machineRowsFor(home, repoOk ? repo : '');
    const row = machineRowsHere.find((r) => r.id === harness) || null;
    const stamps = dep('usage') || await sessionStampsById();
    const nowMs = dep('now') ? dep('now') : Date.now();
    const cmd = (only) => commandHere(`my-curator setup --harness ${harness} --role ${role}${domain && project ? ` --project ${domain}/${project}` : ''}${only ? ` --only ${only}` : ''}`, platform);
    const rows = [];

    // 1 · MCP server connection
    {
      const bridgeOk = !!row && row.bridge && row.bridge.state === STATES.OK;
      // v4.19.0 (F17): the same proof Setup's lists and the project page use (a session by
      // its parent app, a save from here), not the client label alone: Antigravity has none.
      const { lastProofHere } = await import('./setup-overview.js');
      const seenAt = bridgeOk ? await lastProofHere(harness, { domain, project, stamps, connected: machineRowsHere.filter((x) => x && (x.id === 'claude-desktop' || x.id === 'claude-code') && x.bridge && x.bridge.state === STATES.OK).map((x) => x.id) }) : null;
      let r;
      if (!bridgeOk) {
        r = { id: 'mcp', state: 'off', words: { simple: `Not connected to ${label} yet`, pro: `No my-curator entry found for ${harness}${row && row.bridge && row.bridge.word ? ` (${row.bridge.word})` : ''}` }, copyStep: { kind: 'command', text: cmd('mcp') } };
      } else if (seenAt && (since === null || seenAt > since)) {
        r = { id: 'mcp', state: 'ready', words: { simple: `Connected · used ${agoWords(nowMs - seenAt)}`, pro: `Settings entry found · last session ${agoWords(nowMs - seenAt)}` } };
      } else {
        const waited = since !== null ? nowMs - since : 0;
        r = waited > FIVE_MIN
          ? { id: 'mcp', state: 'needs-you', words: { simple: `Not started yet · quit and reopen ${label}, then check again`, pro: `No session from ${label} in the last ${Math.round(waited / 60000)} min` }, copyStep: { kind: 'command', text: cmd('mcp') } }
          : { id: 'mcp', state: 'waiting', words: { simple: `Waiting for ${label} to start it · quit and reopen ${label}`, pro: `Entry written; waiting for the first session from ${harness}` } };
      }
      rows.push(r);
    }

    // 2 · Skills
    {
      const need = SKILL_NAMES.slice();   // both, whatever the role (F24)
      let r;
      if (harness === 'claude-desktop') {
        // v4.15.1 (cold gate, UX1 item 4): say where the skills come from (the
        // Download button beside this row saves the zips) and where they go;
        // no code word on screen. `download` names the zips, only when this
        // install ships them (GET /api/setup/skills/:name.zip would 404).
        const shipped = existsSync(path.join(appPath('skills'), 'my-curator', 'SKILL.md'));
        const two = need.length === 2;
        const zips = need.map((n) => `${n}.zip`).join(' and ');
        r = { id: 'skills', state: 'unknown', words: {
          simple: `Can't be seen from here · download ${two ? 'the two skills' : 'the skill'}, then upload ${two ? 'each one' : 'it'} in the Claude app: Customize › Skills › Upload a skill`,
          pro: `The Claude app's chat keeps skills in your Claude account, not on this computer, so The Curator cannot see them. Upload ${zips} under Customize › Skills › Upload a skill (or Plugins › Add › Upload plugin).`,
        }, ...(shipped ? { download: need.slice() } : {}) };
      } else {
        const installed = row && row.skills && Array.isArray(row.skills.installed) ? row.skills.installed : [];
        // v4.17.0 (A9, contract §3.5.2): by known versions — an older copy is
        // ready with a quiet "Update available", a newer or changed one is
        // ready and never replaced unasked, only a missing one waits.
        const st = skillsStatus(installed.map((x) => (typeof x === 'string' ? { skill: x, status: 'current' } : { ...x, skill: x.skill || x.name })), { need, appVersion: appVersionNow() });
        r = st.status !== 'missing'
          ? { id: 'skills', state: 'ready', words: st.words, skills: st, ...(st.chip ? { chip: st.chip } : {}) }
          : { id: 'skills', state: 'waiting', words: { simple: st.missing.length < need.length ? st.words.simple : 'Not found yet', pro: st.words.pro }, skills: st, copyStep: { kind: 'command', text: cmd('skills') } };
      }
      rows.push(r);
    }

    // 3–5 · only with a project
    if (role !== 'knowledge' && domain && project) {
      // 3 · Agent instructions
      {
        const names = row && Array.isArray(row.instructionNames) && row.instructionNames.length ? row.instructionNames : ['AGENTS.md'];
        let r;
        if (!repoOk) {
          r = { id: 'instructions', state: 'off', words: { simple: 'This project\'s folder is not set on this computer', pro: 'No recorded folder (repo_not_set)' }, copyStep: { kind: 'command', text: cmd('instructions') } };
        } else {
          const file = path.join(repo, names[0]);
          const opts = { domain, project, template: TEMPLATE, cap: row && row.instructionCap ? row.instructionCap : null, domainNeeded: false };
          let info = inspectInstructionFile(file, { ...opts, followImports: harness === 'claude-code' });
          const isCurrent = (x) => x.present && x.hasBlock && x.current && !x.wrongProject;
          if (harness === 'claude-desktop' && !isCurrent(info)) {
            const claudeInfo = inspectInstructionFile(path.join(repo, 'CLAUDE.md'), { ...opts, followImports: true });
            if (claudeInfo.importedName && (isCurrent(claudeInfo) || !info.present || !info.hasBlock || info.wrongProject)) info = claudeInfo;
          }
          const shown = info.importedName || names[0];
          r = info.present && info.hasBlock && info.current && !info.wrongProject
            ? { id: 'instructions', state: 'ready', words: { simple: `Current in ${shown}`, pro: `${shown}: the section is current` } }
            : info.present && info.hasBlock && !info.wrongProject
              ? { id: 'instructions', state: 'waiting', words: { simple: `Update available in ${shown}`, pro: `${shown}: the section differs from the current text` }, copyStep: { kind: 'command', text: cmd('instructions') } }
              : { id: 'instructions', state: 'off', words: { simple: `Missing in ${shown}`, pro: `${shown}: no The Curator section${info.wrongProject ? ' for this project' : ''}` }, copyStep: { kind: 'command', text: cmd('instructions') } };
        }
        rows.push(r);
      }
      // 4 · Brief
      {
        let present = false;
        try { const b = await workingState.readProjectBrief(domain, project); present = !!(b && b.ok && b.present && String(b.text || '').trim()); } catch { present = false; }
        rows.push(present
          ? { id: 'brief', state: 'ready', words: { simple: 'Saved', pro: 'Brief present' } }
          : { id: 'brief', state: 'off', words: { simple: `Not yet · ask ${label} to draft it`, pro: 'No brief saved (ask the agent to draft it and call save_project_brief)' }, copyStep: { kind: 'prompt', text: composeSetupPrompt({ harness, role, domain, project, os: OS_WORD[platform], cli: cliLaunch() }) } });
      }
      // 5 · First handoff
      {
        let last = null;
        try {
          const idx = await workingState.listWorkingScopes(domain, { project, withSaveTimes: true });
          if (idx && idx.ok && Array.isArray(idx.scopes)) {
            for (const p of idx.scopes) {
              if (p && p.scope !== harness) continue;
              const at = Date.parse(p && (p.writtenAt || p.lastWriteAt));
              if (Number.isFinite(at) && (last === null || at > last)) last = at;
            }
          }
        } catch { last = null; }
        rows.push(last !== null
          ? { id: 'handoff', state: 'ready', words: { simple: `Saved ${agoWords(nowMs - last)}`, pro: `Saved under its own name ${agoWords(nowMs - last)}` } }
          : { id: 'handoff', state: 'waiting', words: { simple: `Not yet · it appears after ${label}'s first save`, pro: `No save under scope ${harness} yet` } });
      }
    }

    const mcpReady = rows[0].state === 'ready' && rows[1].state === 'ready';
    let tryIt = null;
    if (mcpReady) {
      const d = domain || (await listDomains())[0] || null;
      const topic = await topicFor(d);
      if (topic) tryIt = { ask: `what does my brain know about ${topic}?` };
    }
    res.json({ ok: true, harness, rows, tryIt });
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// v4.17.0 — instruction files (A10/A13) and the Claude app extension (A14)
// ─────────────────────────────────────────────────────────────────────────

/**
 * v4.22.0 (B2 F3): which project each run of this server wrote for, so its Undo checks it again. Memory only: after a
 * restart there is no kept check to be stale.
 */
const runProjects = new Map();   // runId → { domain, project }

/** After a write that may change a project's needs: re-check it in the ONE needs summary (≤ 3 s). */
async function refreshAfter(domain, project) {
  if (!domain || !project) return;
  try { const { refreshNeedsOf } = await import('./setup.js'); await refreshNeedsOf(domain, project); } catch { /* next run */ }
}

/**
 * The agent harnesses on THIS computer that read a project's files: detected,
 * configured, added in Setup, open or used here in the last 14 days, connected
 * or used here for Setup's own warning (setup-overview.js harnessesActiveHere),
 * or, when a project is given, credited on a save of it from here. A save from
 * another computer never counts, nor an agent put away in this project ("Not
 * used"), so what the warning names the press can write, and no more is made
 * for an agent that is not here. Includes claude-desktop (its Code tab reads CLAUDE.md).
 */
export async function harnessesHereNow({ domain = null, project = null } = {}) {
  const seam = dep('harnessesHere');
  if (Array.isArray(seam)) return seam.slice();
  const { home } = target();
  const deps = dep('deps') || detectDeps(home);
  const nowMs = dep('now') || Date.now();
  const presP = dep('presence') !== undefined ? Promise.resolve(dep('presence')) : presencePayload(nowMs).catch(() => null);
  const [tools, stamps, presence] = await Promise.all([
    dep('detected')
      ? Promise.resolve(Object.fromEntries(Object.keys(dep('detected')).map((k) => [k, { detected: { by: 'seam' } }])))
      : findClis(HARNESS_IDS.map(cliBinFor).filter(Boolean), deps).then((clis) => detectTools({ home, deps, clis })).catch(() => ({})),
    Promise.resolve(dep('usage') || sessionStampsById()).catch(() => ({ used: {}, started: {} })),
    presP,
  ]);
  const used = (id) => {
    const t = Math.max(Date.parse((stamps && stamps.used && stamps.used[id]) || '') || 0, Date.parse((stamps && stamps.started && stamps.started[id]) || '') || 0);
    return t > 0 && nowMs - t <= USED_HERE_MS;
  };
  const presentHere = new Set((presence && Array.isArray(presence.here) ? presence.here : []).filter((r) => r && typeof r.id === 'string').map((r) => r.id));
  const configuredHere = new Set(machineRowsFor(home, '').filter((r) => r && r.configured && (r.id === 'claude-desktop' || (Array.isArray(r.instructionNames) && r.instructionNames.length))).map((r) => r.id));
  const addedHere = new Set(Array.isArray(getSetupTools()) ? getSetupTools() : []);
  const savedHere = new Set();
  let away = new Set();
  if (domain && project) {
    try {
      const OV = await import('./setup-overview.js');
      for (const id of await OV.harnessesActiveHere(domain, project)) savedHere.add(id);
      const ids = new Set(await OV.machineIdsHere());
      const idx = await workingState.listWorkingScopes(domain, { project, withSaveTimes: true });
      if (idx && idx.ok && Array.isArray(idx.scopes)) {
        for (const p of idx.scopes) {
          if (!ids.has(p.machine)) continue;
          const t = creditedRowOf(p);
          if (t && t.id) savedHere.add(t.id);
        }
      }
    } catch { /* none */ }
    away = (await notUsedIn(domain, project)).hidden;
  }
  return HARNESS_IDS.filter((id) => id !== 'custom' && !away.has(id) && ((tools && tools[id] && tools[id].detected) || used(id) || presentHere.has(id) || configuredHere.has(id) || addedHere.has(id) || savedHere.has(id)));
}

const INSTR_SCAN_KEYS = Object.freeze(['domain', 'project']);
const INSTR_PLAN_KEYS = Object.freeze(['domain', 'project', 'files', 'keepLocal', 'confirmWarning']);

/** `{domain, project}` checked, or `{error}`. */
async function validateProjectBody(body, keys) {
  if (!isPlainObject(body)) return { error: 'The request must be an object.' };
  const extra = Object.keys(body).filter((k) => !keys.includes(k));
  if (extra.length) return { error: `Unexpected field: ${extra[0]}.` };
  if (typeof body.domain !== 'string' || !PROJECT_RE.test(body.domain)) return { error: 'domain is not a usable name.' };
  if (typeof body.project !== 'string' || !PROJECT_RE.test(body.project) || !workingState.isSafeSegment(body.project)) return { error: 'project is not a usable name.' };
  const domains = await listDomains();
  if (!domains.includes(body.domain)) return { error: 'unknown_domain', unknownDomain: true };
  if (!await workingState.projectIsListed(body.domain, body.project)) return { error: 'project_not_found', unknownProject: true };
  return { domain: body.domain, project: body.project };
}

/** The scan for one project (read-only). Not a usable folder → `repo.known: false`. */
export async function scanFor(domain, project) {
  const { platform, home } = target();
  const io = dep('io') || defaultIO();
  let domainsDir = null;
  try { domainsDir = getDomainsDir(); } catch { domainsDir = null; }
  const raw = getProjectRepo(domain, project);
  const v = vetRepo(raw, { io, platform, home, domainsDir });
  const here = await harnessesHereNow({ domain, project });
  if (!v.ok) {
    return { repo: { known: false, reason: v.reason, words: reasonWords(v.reason) }, files: [], harnessesHere: here, recommendation: null, a13: null, _repo: null };
  }
  const domainNeeded = await ambiguousNeeded(project);
  const scan = await scanInstructions({ repo: v.repo, domain, project, domainNeeded, harnessesHere: here, io, platform, ...(dep('gitFacts') ? { gitFacts: dep('gitFacts') } : {}), ...(dep('gitRead') ? { gitRead: dep('gitRead') } : {}) });
  return { ...scan, _repo: v.repo };
}

function publicScan(scan) {
  const { _repo, ...rest } = scan;
  return rest;
}

router.post('/instructions/scan', gate, async (req, res) => {
  const v = await validateProjectBody(req.body, INSTR_SCAN_KEYS);
  if (v.error) return badRequest(res, v);
  try { res.json({ ok: true, ...publicScan(await scanFor(v.domain, v.project)) }); } catch (e) { fail(res, 500, 'plan_failed', { error: e && e.message }); }
});

/** The installer's input for an instruction-file plan: the scan's harnesses, the chosen files, the exclude target. */
async function instructionsInput(rec) {
  const request = { harnesses: rec.harnesses, role: 'build', domain: rec.domain, project: rec.project, parts: ['instructions'], instructionFiles: rec.files, ...(rec.keepLocal ? { keepLocal: true } : {}) };
  return buildSetupInput(request);
}

function repoWordsFor(plan, keepLocal) {
  if (!plan.repoWords) return null;
  return keepLocal ? REPO_KEEP_LOCAL_WORDS : REPO_SHARE_WORDS;
}

router.post('/instructions/plan', gate, async (req, res) => {
  const v = await validateProjectBody(req.body, INSTR_PLAN_KEYS);
  if (v.error) return badRequest(res, v);
  const b = req.body;
  if (!Array.isArray(b.files) || !b.files.length || b.files.length > 2 || !b.files.every((f) => typeof f === 'string' && WRITABLE_FILES.includes(f))) {
    return badRequest(res, { error: 'files may only name CLAUDE.md and AGENTS.md (GEMINI.md is never written).' });
  }
  if (b.keepLocal !== undefined && typeof b.keepLocal !== 'boolean') return badRequest(res, { error: 'keepLocal must be true or false.' });
  if (b.confirmWarning !== undefined && typeof b.confirmWarning !== 'boolean') return badRequest(res, { error: 'confirmWarning must be true or false.' });
  const files = [...new Set(b.files)];
  let scan;
  try { scan = await scanFor(v.domain, v.project); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  if (!scan.repo.known) return res.status(409).json({ ok: false, reason: scan.repo.reason, words: scan.repo.words });
  // The person chose a file the rule warns about: only with the warning confirmed.
  const present = new Set(scan.files.filter((f) => f.present).map((f) => f.name));
  const onRemote = scan.files.filter((f) => !f.present && f.git && f.git.upstream).map((f) => f.name);
  const holds = holdsIn(scan._repo, { ...v, domainNeeded: await ambiguousNeeded(v.project) }, files, scan.harnessesHere, { io: dep('io') || defaultIO(), platform: target().platform, onRemote });
  const warns = conflictsOf({ present, harnessesHere: scan.harnessesHere }, files, { holds });
  if (warns.length && b.confirmWarning !== true) {
    return res.status(409).json({ ok: false, reason: 'instruction_rule_conflict', words: reasonWords('instruction_rule_conflict'), warn: warns.map((code) => ({ code, words: WARN_WORDS[code] })) });
  }
  const rec = { domain: v.domain, project: v.project, files, keepLocal: b.keepLocal === true, harnesses: scan.harnessesHere.length ? scan.harnessesHere : ['custom'] };
  let input; let plan;
  try { input = await instructionsInput(rec); plan = planSetup(input); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  const view = publicPlanView(plan, input);
  const t = view.writes ? issue({ kind: 'instructions', rec, basis: plan.basis, fp: fingerprintPlan(plan) }) : { token: null, expiresAt: null };
  res.json({ ok: true, ...t, ...view, repoWords: repoWordsFor(plan, rec.keepLocal), ...(warns.length ? { warn: warns.map((code) => ({ code, words: WARN_WORDS[code] })) } : {}) });
});

router.post('/instructions/apply', gate, async (req, res) => {
  const t = take(req.body, 'instructions');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const rec = t.rec.rec;
  let input; let fresh;
  try { input = await instructionsInput(rec); fresh = planSetup(input); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  if (fingerprintPlan(fresh) !== t.rec.fp) return fail(res, 409, 'plan_changed');
  let out;
  try { out = await applySetup(input, installerCtx(), { expectBasis: t.rec.basis }); } catch (e) { return fail(res, 500, 'apply_failed', { error: e && e.message }); }
  if (!out.ok) return fail(res, 409, out.reason === 'busy' ? 'busy' : 'apply_failed');
  const results = out.results.map(publicResult);
  dropHarnessesCache();
  await refreshAfter(rec.domain, rec.project);
  runProjects.set(out.runId, { domain: rec.domain, project: rec.project });
  const undo = await undoAnswer(out.runId);
  res.json({
    ok: true, runId: out.runId, results, writtenAt: out.writtenAt, recorded: out.recorded,
    backupWords: results.some((r) => r.backedUp) ? (undo.ok ? BACKUP_WORDS : BACKUP_KEPT_WORDS) : null,
    repoWords: results.some((r) => (r.part === 'instructions' || r.part === 'marker') && (r.outcome === 'written' || r.outcome === 'created')) ? repoWordsFor({ repoWords: true }, rec.keepLocal) : null,
    undoWords: undo.ok ? { simple: 'Undo puts these back, for 30 days.', pro: `Run ${out.runId}: Undo restores the copies, for 30 days, on this computer.` } : null,
    noUndoWords: undo.words,
    connected: connectedOf(out.results),
    done: runDone(out.results),
    needsFolder: out.results.some((r) => r.outcome === 'waiting' && r.reason === 'folder_needed'),
  });
});

// ── The Claude app extension (behind its switch) ─────────────────────────

/** The environment the extension switch may read (the owner's test switch only). */
function extensionEnv() {
  const seam = dep('extensionEnv');
  if (seam) return seam;
  return { CURATOR_SETUP_EXTENSION: process.env.CURATOR_SETUP_EXTENSION };
}

function extensionInput() {
  return { version: appVersionNow(), domainsPath: getDomainsDir(), ...(dep('extension') || {}) };
}

/** What an extension preview showed, as one comparable string. */
function extensionShown(p) {
  return JSON.stringify([p.serverPath, p.domainsPath, p.version, p.basis]);
}

function extensionPreviewWords(p) {
  return {
    simple: `The Curator makes a small Claude app extension for this computer, "My Curator". You then press Install in the Claude app; it needs no quit.${p.rebuild ? ' The one made before points at an older place, so it is made again.' : ''}`,
    pro: `${p.file} (manifest name my-curator, display name My Curator, ${p.version}) → node ${p.serverPath} --domains-path ${p.domainsPath}. The settings entry, where present, keeps winning (same key).`,
  };
}

router.post('/extension/plan', gate, async (req, res) => {
  if (!isPlainObject(req.body) || Object.keys(req.body).length) return badRequest(res, { error: 'The request body must be {}.' });
  const { platform } = target();
  if (!extensionSupported(platform, extensionEnv())) return fail(res, 409, 'extension_unverified');
  const p = planExtension({ ...extensionInput(), io: dep('io') || defaultIO() });
  if (!p.ok) return fail(res, 409, p.reason === 'extension_build_failed' ? 'extension_build_failed' : p.reason);
  // Audit I F-5: the token is bound to what the preview SHOWED — where the
  // file points (server, knowledge folder), the version, and our previous file's bytes.
  const t = issue({ kind: 'extension', basis: p.basis, shown: extensionShown(p) });
  res.json({
    ok: true, ...t,
    preview: { file: p.file, manifestName: p.manifestName, displayName: p.displayName, serverPath: p.serverPath, domainsPath: p.domainsPath, version: p.version, rebuild: p.rebuild },
    words: extensionPreviewWords(p), backupWords: BACKUP_WORDS,
  });
});

router.post('/extension/apply', gate, async (req, res) => {
  const t = take(req.body, 'extension');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const { platform } = target();
  if (!extensionSupported(platform, extensionEnv())) return fail(res, 409, 'extension_unverified');
  // The plan now must be the plan the person was shown: same server, same
  // knowledge folder, same version, same previous bytes — else nothing is made.
  const inp = extensionInput();
  const now = planExtension({ ...inp, io: dep('io') || defaultIO() });
  if (!now.ok || extensionShown(now) !== t.rec.shown) return fail(res, 409, 'plan_changed');
  let out;
  try { out = await applyExtension(inp, installerCtx(), { expectBasis: t.rec.basis }); } catch (e) { return fail(res, 500, 'extension_build_failed', { error: e && e.message }); }
  if (!out.ok) return fail(res, 409, out.reason === 'busy' ? 'busy' : (out.reason || 'extension_build_failed'));
  const r = out.results[0];
  if (!r || r.outcome === 'refused') {
    const code = r && r.reason === 'config_changed' ? 'plan_changed' : 'extension_build_failed';
    return fail(res, 409, code, { results: out.results.map(publicResult) });
  }
  dropHarnessesCache();
  // Opening is offered on macOS and Windows only, with a token bound to the exact bytes made.
  const available = platform === 'darwin' || platform === 'win32';
  let open = { available };
  if (available) {
    const o = issue({ kind: 'extension-open', file: out.file, sha: r.shaAfter });
    open = { available, token: o.token, expiresAt: o.expiresAt };
  }
  const undo = await undoAnswer(out.runId);
  res.json({
    ok: true, runId: out.runId, file: out.file, open, results: out.results.map(publicResult),
    words: { simple: 'The Claude app extension is ready on this computer.', pro: `Wrote ${out.file} (0600).` },
    undoWords: undo.ok ? { ...EXTENSION_UNDO_WORDS } : null, noUndoWords: undo.words,
  });
});

/**
 * How the file is opened (`(file, platform) → Promise<{ok, via}>`; a test seam
 * replaces it). `via` says who took the file: 'claude-app' only where the
 * Claude app is named (macOS `open -b`), else 'default-program' — the program
 * this computer has for .mcpb files, which nothing here checks (audit I F-6).
 * Programs by ABSOLUTE path (never a name a folder could answer).
 */
export function openerFor(file, platform, env = process.env) {
  if (platform === 'darwin') return { file: '/usr/bin/open', args: ['-b', 'com.anthropic.claudefordesktop', file], via: 'claude-app' };
  if (platform === 'win32') {
    const root = (env && (env.SystemRoot || env.SYSTEMROOT || env.windir)) || 'C:\\Windows';
    return { file: path.win32.join(root, 'explorer.exe'), args: [file], via: 'default-program' };
  }
  return null;
}

export async function openExtensionFile(file, platform) {
  const seam = dep('openFile');
  if (typeof seam === 'function') return seam(file, platform);
  const hook = getDesktopHook('openPath');
  if (hook) { try { const r = await hook(file); return { ok: !r || r.ok !== false, via: 'default-program' }; } catch { return { ok: false }; } }
  const o = openerFor(file, platform);
  if (!o) return { ok: false };
  return new Promise((resolve) => execFile(o.file, o.args, { shell: false, windowsHide: false, timeout: 10_000 }, (err) => {
    // explorer.exe answers exit code 1 even when it opened the file: on Windows
    // only a failure to START it (a string code such as ENOENT) or a timeout is a failure.
    const failed = o.via === 'claude-app' ? !!err : !!(err && (typeof err.code === 'string' || err.killed));
    resolve({ ok: !failed, via: o.via });
  }));
}

router.post('/extension/open', gate, async (req, res) => {
  const t = take(req.body, 'extension-open');
  if (t.bad) return badRequest(res, { error: 'The request body must be {token}.' });
  if (t.code) return fail(res, 409, t.code);
  const { platform } = target();
  // The file must still be the bytes this app made (never open anything else).
  const cur = readExact(t.rec.file, dep('io') || defaultIO(), { platform: process.platform, maxBytes: 4 * 1024 * 1024 });
  if (cur.state !== 'ok' || cur.sha !== t.rec.sha) return fail(res, 409, 'plan_changed');
  const r = await openExtensionFile(t.rec.file, platform);
  if (!r.ok) return fail(res, 409, 'claude_app_missing');
  const words = r.via === 'default-program'
    ? { simple: 'The file was opened. If the Claude app shows a preview, press Install there.', pro: `Opened ${t.rec.file} with the program this computer has for .mcpb files (not checked to be the Claude app).` }
    : { simple: 'The Claude app shows a preview. Press Install there.', pro: `Opened ${t.rec.file} with the Claude app (com.anthropic.claudefordesktop).` };
  res.json({ ok: true, words });
});

// ─────────────────────────────────────────────────────────────────────────
// POST /invite — parses; reads nothing, writes nothing
// ─────────────────────────────────────────────────────────────────────────

/**
 * The Join-a-team invite, as Setup reads it (audit L5; contract §7). Shared
 * Brain's own join flow keeps `decodeInviteToken` (v1) unchanged; only this
 * route also reads v2:
 *   {v: 2, repo, name, shared_domain, branch, storage_type, data_handling_terms,
 *    project?: {domain, slug, title?}, role?: 'builder'|'reviewer', agentlink?: {name, shortId?}}
 * The v1 part is validated by `decodeInviteToken` itself (re-encoded as v1);
 * every v2 field is checked for shape; a v2 invite with ANY other key is refused,
 * and no string anywhere may look like a credential or a link (an invite never
 * carries a GitHub token, an admin code, an AgentLink invite link or an approval
 * id). The same field checks apply to a v1 invite that carries the v2 fields.
 * Throws an Error with a plain message; returns `{base, project, role, agentlink, v}`.
 */
const INVITE_V2_KEYS = new Set(['v', 'storage_type', 'repo', 'name', 'shared_domain', 'branch', 'data_handling_terms', 'project', 'role', 'agentlink']);
const CREDENTIAL_RE = /\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,}|xox[abpr]-[A-Za-z0-9-]{10,})|[a-z][a-z0-9+.-]*:\/\//i;
const ONE_LINE = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v);
function inviteStrings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => inviteStrings(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); inviteStrings(x, out); }
  return out;
}
export function parseSetupInvite(token) {
  if (typeof token !== 'string' || !token.startsWith('sbi_') || token.length > 8192 || !/^sbi_[A-Za-z0-9_-]+$/.test(token)) {
    return decodeInviteToken(token); // its own sentence for each of these
  }
  let raw;
  try { raw = JSON.parse(Buffer.from(token.slice(4).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { raw = null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return decodeInviteToken(token);
  let base;
  if (raw.v === 2) {
    const extra = Object.keys(raw).filter((k) => !INVITE_V2_KEYS.has(k));
    if (extra.length) throw new Error('Invite code: it carries a field an invite never has. Ask your admin for a new invite.');
    const v1 = {};
    for (const k of ['storage_type', 'repo', 'name', 'shared_domain', 'branch', 'data_handling_terms']) if (raw[k] !== undefined) v1[k] = raw[k];
    const reenc = `sbi_${Buffer.from(JSON.stringify({ v: 1, ...v1 }), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    base = decodeInviteToken(reenc);
    base.v = 2;
  } else {
    base = decodeInviteToken(token); // v1 (and its own refusal for v3+)
  }
  if (inviteStrings(raw).some((x) => CREDENTIAL_RE.test(x))) {
    throw new Error('Invite code: it holds something that looks like a password, a token or a link. An invite never does — do not use it, and ask your admin for a new one.');
  }
  let project = null;
  if (raw.project !== undefined) {
    const pj = raw.project;
    if (!isPlainObject(pj) || Object.keys(pj).some((k) => !['domain', 'slug', 'title'].includes(k))) throw new Error('Invite code: its project is not readable.');
    if (typeof pj.domain !== 'string' || !PROJECT_RE.test(pj.domain) || !workingState.isSafeSegment(pj.domain)) throw new Error('Invite code: its project\'s domain is not a usable name.');
    if (typeof pj.slug !== 'string' || !PROJECT_RE.test(pj.slug) || !workingState.isSafeSegment(pj.slug)) throw new Error('Invite code: its project\'s name is not a usable name.');
    if (pj.title !== undefined && pj.title !== null && !ONE_LINE(pj.title, 120)) throw new Error('Invite code: its project\'s title must be one line of at most 120 characters.');
    project = { domain: pj.domain, slug: pj.slug, title: typeof pj.title === 'string' ? pj.title : null };
  }
  let role = null;
  if (raw.role !== undefined) {
    if (raw.role !== 'builder' && raw.role !== 'reviewer') throw new Error('Invite code: its role must be builder or reviewer.');
    role = raw.role;
  }
  let agentlink = null;
  if (raw.agentlink !== undefined) {
    const al = raw.agentlink;
    if (!isPlainObject(al) || Object.keys(al).some((k) => !['name', 'shortId'].includes(k))) throw new Error('Invite code: its AgentLink part is not readable.');
    if (!ONE_LINE(al.name, 80)) throw new Error('Invite code: its AgentLink name must be one line of at most 80 characters.');
    if (al.shortId !== undefined && al.shortId !== null && (typeof al.shortId !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(al.shortId))) throw new Error('Invite code: its AgentLink short ID is not readable.');
    agentlink = { name: al.name, shortId: typeof al.shortId === 'string' ? al.shortId : null };
  }
  return { base, project, role, agentlink, v: base.v };
}

router.post('/invite', gate, (req, res) => {
  const b = req.body;
  if (!isPlainObject(b) || Object.keys(b).length !== 1 || typeof b.invite !== 'string') return badRequest(res, { error: 'The request body must be {invite}.' });
  let m;
  try { m = parseSetupInvite(b.invite.trim()); } catch (e) {
    return res.status(400).json({ ok: false, reason: 'invalid_invite', error: e && e.message, words: ROUTE_REASONS.invalid_invite });
  }
  const { base } = m;
  // Echoed: only the checked fields, never the payload as given. Nothing is stored.
  const sharedBrain = { name: base.name, repo: base.repo, shared_domain: base.shared_domain, branch: base.branch || null };
  res.json({
    ok: true, kind: m.project ? 'team' : 'shared-brain', sharedBrain,
    ...(m.project ? { project: m.project } : {}), ...(m.role ? { role: m.role } : {}), ...(m.agentlink ? { agentlink: m.agentlink } : {}),
    words: { simple: `This invite is for ${base.name}. Join it from Team's brain; you make your own GitHub token there.`, pro: `Invite v${m.v}: ${base.repo} (${base.shared_domain}). Parsed only; nothing was saved.` },
  });
});

export default router;
