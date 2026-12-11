/**
 * "Connect your AI agent" — the HTTP door of the Setup installer (the Setup
 * release, package S2). Mounted at /api/setup/connect, in its OWN file so
 * `routes/setup.js` keeps its header promise: no route there writes a harness
 * config, a skill folder or a repository file.
 *
 *   GET  /overview        Setup's sections, one count (READ-ONLY, content-free)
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
import { getDomainsDir, getApiKeys, getProjectRepo, getUiState } from '../brain/config.js';
import { listDomains, getDomainStats, listConversations } from '../brain/files.js';
import * as workingState from '../brain/working-state.js';
import { appPath } from '../brain/paths.js';
import { adapterFor, listHarnesses } from '../brain/harness-adapters.js';
import {
  collectMachineSetup, inspectInstructionFile, STATES, SKILL_NAMES,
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
import { defaultIO } from '../brain/setup-install/common.js';
import { labelOf } from '../brain/setup-install/plan.js';
import { readRuns } from '../brain/setup-install/runs.js';
import { launchNow, detectDeps, sessionStampsById } from './mcp-install.js';
import { presencePayload } from './computers.js';
import {
  projectUseOf, sessionTouchesProject, sessionsFromUsage, savesFromPairs, USED_WINDOW_MS, SAVED_WINDOW_MS,
} from '../brain/in-use.js';
import { decodeInviteToken } from './sharedbrain.js';
import { composeSetupPrompt } from '../public/next/shared/setup-prompt.js';
import { TEMPLATE } from '../public/next/shared/agent-instructions.js';

const router = express.Router();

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
const dep = (k) => (_deps && Object.hasOwn(_deps, k) ? _deps[k] : undefined);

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
  run_not_found: { simple: 'That change is not on this computer\'s list.', pro: 'No such run (run_not_found).' },
  plan_failed: { simple: 'The Curator could not work out what to change, so it changed nothing.', pro: 'The planner threw (plan_failed).' },
  apply_failed: { simple: 'Setup stopped before finishing. Check the list below to see what was changed.', pro: 'The executor threw (apply_failed).' },
  invalid_invite: { simple: 'That invite code could not be read.', pro: 'The invite did not parse (invalid_invite).' },
});

function words(code, ctx) {
  return ROUTE_REASONS[code] || reasonWords(code, ctx);
}

function fail(res, status, code, extra = {}) {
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
  }
  let replaceEdited;
  if (body.replaceEdited !== undefined) {
    if (!Array.isArray(body.replaceEdited) || !body.replaceEdited.every((n) => typeof n === 'string' && SKILL_NAMES.includes(n))) return { error: 'replaceEdited may only name the two skills.' };
    replaceEdited = Object.fromEntries(body.replaceEdited.map((n) => [n, true]));
  }
  return { request: { harnesses, role, domain, project, ...(parts ? { parts } : {}), ...(replaceEdited ? { replaceEdited } : {}) } };
}

function badRequest(res, v) {
  if (v.unknownDomain) return fail(res, 404, 'unknown_domain');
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
    try { f = id && t.home ? findBundledCli(id, { platform: t.platform, home: t.home, env: t.env, fs: io }) : null; } catch { f = null; }
    if (f) { byBin[b] = f; filled = true; } else if (!(b in byBin)) byBin[b] = null;
  }
  return { checked: !!(r && r.checked) || filled, byBin };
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
  if (platform === 'win32' && harnesses.includes('claude-desktop')) {
    if (!running) running = { 'claude-desktop': await detectWinClaudeRunning(deps).catch(() => ({ checked: false, running: false })) };
    const fams = adapterFor('claude-desktop')?.mcpConfig?.platforms?.win32?.appxFamilies;
    appx = dep('appx') !== undefined ? dep('appx') : (fams ? await detectWinAppx(fams, deps).catch(() => undefined) : undefined);
  }
  const repo = repoOverride || (request.domain && request.project ? getProjectRepo(request.domain, request.project) : null);
  const domainNeeded = request.project ? await ambiguousNeeded(request.project) : false;
  const skills = appPath('skills');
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
    detected,
    running,
    appx,
    replaceEdited: request.replaceEdited,
    ...(dep('io') ? { io: dep('io') } : {}),
    ...(dep('locations') ? { locations: dep('locations') } : {}),
  };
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
  'cli_timeout', 'cli_unverified_result', 'jsonc', 'no_instruction_file', 'not_detected', 'entry_has_own_keys']);

export function unverifiedPartsOf(plan) {
  const set = new Set();
  for (const it of plan.refusals || []) {
    if (!['mcp', 'skills', 'instructions'].includes(it.part)) continue;
    if (PROMPT_REASONS.has(it.reason)) set.add(it.part);
  }
  return [...set];
}

const OS_WORD = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };

export function promptFor(plan, input) {
  return composeSetupPrompt({
    harness: plan.harnesses[0] || 'custom', role: plan.role, domain: plan.domain, project: plan.project,
    os: OS_WORD[plan.platform] || null, launchCommand: input.launch, unverifiedParts: unverifiedPartsOf(plan),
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
    otherWays: { command: plan.otherWays.command, prompt: promptFor(plan, input) },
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
  };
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
  res.json({
    ok: !!out.ok, runId: out.runId || null, undoes: rec.runId, complete: out.complete === true,
    // Audit F7: an undo that stopped part way says so in Simple — what is back, what is not, why.
    words: out.complete === true ? null : (out.words || null),
    results: (out.results || []).map((r) => ({ id: r.id, part: r.part, method: r.method, action: r.action, outcome: r.outcome, reason: r.reason || null, display: r.display || null, words: r.words })),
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
      if (PICK_FIRST.includes(id) || id === 'custom') {
        try {
          const input = await buildSetupInput({ harnesses: [id], role: 'build', domain: 'x', project: 'x' });
          const plan = planSetup({ ...input, domain: 'x', project: 'x', repo: undefined });
          for (const part of ['mcp', 'skills']) {
            const its = plan.items.filter((i) => i.part === part);
            canConnect[part] = its.length > 0 && its.every((i) => i.action !== 'refuse');
          }
          // Instructions need a project's folder; whether the file can be written depends on the table only.
          const ins = plan.items.filter((i) => i.part === 'instructions' && i.reason !== 'repo_not_set' && i.reason !== 'project_not_set');
          canConnect.instructions = id !== 'claude-desktop' && !ins.some((i) => i.reason === 'no_instruction_file' || i.reason === 'location_unverified');
        } catch { /* a harness that cannot be planned reads as can't-connect */ }
      }
      // Running: its app process (ps), or its connection to The Curator is open
      // or asked within 10 min here (Home's "open now" / "in use now").
      const isRunning = (running && running.byId ? running.byId[id] === true : false) || liveHere.has(id);
      const found = tools && tools[id] && tools[id].detected;
      list.push({
        id,
        label: id === 'custom' ? 'Another agent harness' : (a ? a.label : id),
        detected: isRunning ? 'running' : found ? 'installed' : id !== 'custom' && (usedHere(id) || inUseHere.has(id)) ? 'used' : null,
        canConnect,
        ...(liveBy.has(id) ? { live: liveBy.get(id) } : {}),
        ...(id === 'custom' ? { custom: true } : {}),
        ...(PICK_FIRST.includes(id) || id === 'custom' ? {} : { more: true }),
      });
    }
    list.sort((x, y) => {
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

router.get('/prompt', async (req, res) => {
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

function machineRowsFor(home, repo) {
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

router.get('/checklist', async (req, res) => {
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
    const row = machineRowsFor(home, repoOk ? repo : '').find((r) => r.id === harness) || null;
    const stamps = dep('usage') || await sessionStampsById();
    const nowMs = dep('now') ? dep('now') : Date.now();
    const cmd = (only) => `my-curator setup --harness ${harness} --role ${role}${domain && project ? ` --project ${domain}/${project}` : ''}${only ? ` --only ${only}` : ''}`;
    const rows = [];

    // 1 · MCP server connection
    {
      const bridgeOk = !!row && row.bridge && row.bridge.state === STATES.OK;
      const started = stamps.started && stamps.started[harness] ? Date.parse(stamps.started[harness]) : null;
      const used = stamps.used && stamps.used[harness] ? Date.parse(stamps.used[harness]) : null;
      const seenAt = Math.max(started || 0, used || 0) || null;
      let r;
      if (!bridgeOk) {
        r = { id: 'mcp', state: 'off', words: { simple: `Not connected to ${label} yet`, pro: `No my-curator entry found for ${harness}${row && row.bridge && row.bridge.word ? ` (${row.bridge.word})` : ''}` }, copyStep: { kind: 'command', text: cmd('mcp') } };
      } else if (seenAt && (since === null || seenAt > since)) {
        r = { id: 'mcp', state: 'ready', words: { simple: `Connected · used ${agoWords(nowMs - seenAt)}`, pro: `Entry present; last session ${new Date(seenAt).toISOString()}` } };
      } else {
        const waited = since !== null ? nowMs - since : 0;
        r = waited > FIVE_MIN
          ? { id: 'mcp', state: 'needs-you', words: { simple: `Not started yet · quit and reopen ${label}, then check again`, pro: `No session from ${harness} since ${new Date(since).toISOString()} (${Math.round(waited / 60000)} min)` }, copyStep: { kind: 'command', text: cmd('mcp') } }
          : { id: 'mcp', state: 'waiting', words: { simple: `Waiting for ${label} to start it · quit and reopen ${label}`, pro: `Entry written; waiting for the first session from ${harness}` } };
      }
      rows.push(r);
    }

    // 2 · Skills
    {
      const need = role === 'knowledge' ? ['my-curator'] : ['my-curator', 'curator-continuity'];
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
        const names = new Set(installed.map((s) => (s && (s.name || s.skill)) || s));
        const have = need.filter((n) => names.has(n));
        r = have.length === need.length
          ? { id: 'skills', state: 'ready', words: { simple: `Found · ${have.length}`, pro: `Found: ${have.join(', ')}` } }
          : { id: 'skills', state: 'waiting', words: { simple: 'Not found yet', pro: `Missing: ${need.filter((n) => !names.has(n)).join(', ')}` }, copyStep: { kind: 'command', text: cmd('skills') } };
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
          const info = inspectInstructionFile(file, { domain, project, template: TEMPLATE, cap: row && row.instructionCap ? row.instructionCap : null, domainNeeded: false });
          r = info.present && info.hasBlock && info.current && !info.wrongProject
            ? { id: 'instructions', state: 'ready', words: { simple: `Current in ${names[0]}`, pro: `${names[0]}: the section is current` } }
            : info.present && info.hasBlock && !info.wrongProject
              ? { id: 'instructions', state: 'waiting', words: { simple: `Update ready in ${names[0]}`, pro: `${names[0]}: the section differs from the current text` }, copyStep: { kind: 'command', text: cmd('instructions') } }
              : { id: 'instructions', state: 'off', words: { simple: `Missing in ${names[0]}`, pro: `${names[0]}: no The Curator section${info.wrongProject ? ' for this project' : ''}` }, copyStep: { kind: 'command', text: cmd('instructions') } };
        }
        rows.push(r);
      }
      // 4 · Brief
      {
        let present = false;
        try { const b = await workingState.readProjectBrief(domain, project); present = !!(b && b.ok && b.present && String(b.text || '').trim()); } catch { present = false; }
        rows.push(present
          ? { id: 'brief', state: 'ready', words: { simple: 'Saved', pro: 'Brief present' } }
          : { id: 'brief', state: 'off', words: { simple: `Not yet · ask ${label} to draft it`, pro: 'No brief saved (ask the agent to draft it and call save_project_brief)' }, copyStep: { kind: 'prompt', text: composeSetupPrompt({ harness, role, domain, project, os: OS_WORD[platform] }) } });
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
          ? { id: 'handoff', state: 'ready', words: { simple: `Saved ${agoWords(nowMs - last)}`, pro: `Last save under scope ${harness}: ${new Date(last).toISOString()}` } }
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
// GET /overview — Setup's sections, the ONE count
// ─────────────────────────────────────────────────────────────────────────

const section = (id, title, o) => ({ id, title, shown: true, counted: false, state: 'off', items: [], nowYouCan: null, ...o });
const item = (id, state, simple, pro, act = null) => ({ id, state, words: { simple, pro: pro || simple }, ...(act ? { act } : {}) });

/**
 * v4.16.1 — WHICH PROJECT Setup's Agents' brain section reports on. Pure.
 *   rows       listAllProjects' rows ({domain, project, writtenAt?, lastWriteAt?})
 *   wanted     [domain, project] the person is looking at (Agents' brain ›
 *              project), or null
 *   useByName  projectUseOf's Map (lowercase name → {lastUsedAt}) for this computer
 * → {domain, project, source: 'viewing'|'recent'} | null. A wanted project
 * that is not listed falls back to the most recent; recency is the newer of
 * the project's newest save and the newest call on this computer that named
 * it; a tie keeps the store's order (newest write first).
 */
export function pickSetupProject(rows, { wanted = null, useByName = null } = {}) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.domain === 'string' && typeof r.project === 'string' && r.domain && r.project);
  if (!list.length) return null;
  if (Array.isArray(wanted) && wanted.length === 2) {
    const hit = list.find((r) => r.domain === wanted[0] && r.project === wanted[1]);
    if (hit) return { domain: hit.domain, project: hit.project, source: 'viewing' };
  }
  const t = (v) => { const n = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(n) ? n : -Infinity; };
  let best = null;
  let bestAt = -Infinity;
  for (const r of list) {
    const u = useByName && typeof useByName.get === 'function' ? useByName.get(String(r.project).toLowerCase()) : null;
    const at = Math.max(t(r.writtenAt), t(r.lastWriteAt), u ? t(u.lastUsedAt) : -Infinity, t(r.briefUpdatedAt));
    if (best === null || at > bestAt) { best = r; bestAt = at; }
  }
  return { domain: best.domain, project: best.project, source: 'recent' };
}

/**
 * v4.16.1 — the folder item by the v4.14.2 rule. Pure. `inUse` is
 * true/false/null (null = not known). No item for a knowledge-only project.
 */
export function folderItem({ repo, knowledgeOnly, inUse }) {
  if (knowledgeOnly) return null;
  if (repo) return item('folder', 'ready', 'Project folder set', 'Folder recorded on this computer');
  if (inUse === true) return item('folder', 'needs-you', 'Choose the project’s folder', 'No folder recorded on this computer, and an agent harness uses this project here', { kind: 'folder' });
  return item('folder', 'off', 'Set up later · the project’s folder', 'No folder recorded on this computer; this project is not in use here', { kind: 'folder' });
}

/** This computer's agent sessions from the usage log (the seam `sessions` in tests). Never throws. */
async function sessionsOfThisComputer() {
  const seamed = dep('sessions');
  if (seamed !== undefined) return Array.isArray(seamed) ? seamed : [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    return sessionsFromUsage(await readUsageLinesUnion());
  } catch { return []; }
}

/**
 * Is this project in use on THIS computer, by its own evidence only (the
 * v4.14.2 rule, routes/setup.js attachInUse): a call that named it within
 * 14 days, or a save of it from this computer within 30 days. An open
 * connection or a harness added here proves nothing about one project.
 * true / false; null when it could not be read. Never throws.
 */
async function projectInUseHere(domain, project, { sessions, pairs, now }) {
  const seamed = dep('projectUse');
  if (seamed !== undefined) return typeof seamed === 'function' ? seamed(domain, project) : !!(seamed && seamed[`${domain}/${project}`]);
  try {
    let ids = [];
    try {
      const { localInstallsHere, machineFacts } = await import('../brain/installs.js');
      ids = machineFacts(await localInstallsHere()).ids || [];
    } catch { ids = []; }
    try { const own = workingState.machineId(); if (own && !ids.includes(own)) ids.push(own); } catch { /* none */ }
    // v4.16.1b: the SAME function Home and the project page use (setup.js
    // attachInUse, ONE rule) — only a session or save credited to a LISTED
    // harness counts. Every known harness plus the two Claude rows is listed.
    const { attachInUse } = await import('./setup.js');
    const result = { tools: [...new Set([...listHarnesses(), 'claude-desktop', 'claude-code'])].map((id) => ({ id })), toFix: [] };
    await attachInUse({ project, pairs, machineIds: ids, result, facts: { sessions: sessions || [], open: [], connected: [] }, now });
    return !!(result.projectUse && result.projectUse.inUse);
  } catch { return null; }
}

/**
 * When Setup last wrote this harness's my-curator entry on this computer (the
 * newest apply run, not undone, that wrote an `mcp` item for it), as epoch ms,
 * else null. "Connected" is the same fact in the overview and the checklist
 * (contract §3.7): after a Connect run, only a session AFTER this time counts;
 * a harness connected before Setup (no such run) counts on any session.
 */
function connectWrittenAt(harnessId) {
  let rows;
  try { rows = readRuns().rows; } catch { return null; }
  const undone = new Set(rows.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  let best = null;
  for (const r of rows) {
    if (r.kind !== 'apply' || undone.has(r.runId)) continue;
    const wrote = (r.items || []).some((it) => it && it.part === 'mcp' && it.harness === harnessId && (it.outcome === 'written' || it.outcome === 'created'));
    const at = Date.parse(r.at);
    if (wrote && Number.isFinite(at) && (best === null || at > best)) best = at;
  }
  return best;
}

async function agentLinkSeen(rows) {
  let looked = false;
  for (const r of rows) {
    for (const f of r.files || []) {
      if (!f || !f.present || !f.file) continue;
      try {
        const st = statSync(f.file);
        if (!st.isFile() || st.size > 4 * 1024 * 1024) continue;
        looked = true;
        if (/agentlink/i.test(readFileSync(f.file, 'utf8'))) return true;
      } catch { /* unreadable → not looked */ }
    }
  }
  return looked ? false : null;
}

router.get('/overview', async (req, res) => {
  const extra = Object.keys(req.query).filter((k) => !['agentsOnly', 'project'].includes(k));
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  const agentsOnly = req.query.agentsOnly === '1' || req.query.agentsOnly === 'true';
  try {
    const { home } = target();
    const domains = await listDomains().catch(() => []);
    // Get started
    const keys = getApiKeys();
    const hasKey = !!(keys.geminiApiKey || keys.anthropicApiKey || keys.openrouterApiKey);
    const keyOk = hasKey || agentsOnly;
    const dom = domains.length > 0;
    const s1 = section('get-started', 'Get started', {
      counted: true,
      state: dom && keyOk ? 'ready' : 'needs-you',
      items: [
        item('api-key', hasKey ? 'ready' : agentsOnly ? 'off' : 'needs-you', hasKey ? 'API key set' : agentsOnly ? 'Not needed for agents only' : 'Add an API key', hasKey ? 'A key is stored on this computer' : agentsOnly ? 'Agents only: no key needed' : 'No key stored', { kind: 'settings', to: 'models' }),
        item('first-domain', dom ? 'ready' : 'needs-you', dom ? 'You have a domain' : 'Create your first domain', dom ? `${domains.length} domain${domains.length === 1 ? '' : 's'}` : 'No domain yet', { kind: 'domains' }),
      ],
      nowYouCan: dom && keyOk ? { simple: `Now you can add sources to ${domains[0]}.`, pro: `Add sources to ${domains[0]}.` } : null,
    });

    // Your brain
    let pages = 0;
    let conversations = 0;
    for (const d of domains) {
      try { const st = await getDomainStats(d); pages += Number(st && st.pageCount) || 0; } catch { /* unknown */ }
      try { const c = await listConversations(d); conversations += Array.isArray(c) ? c.length : 0; } catch { /* unknown */ }
    }
    // Counted and shown always: a first run reads "0 of 3" (Get started · Your
    // brain · Connect your AI agent), and a section not shown is never needs-you.
    const s2 = section('your-brain', 'Your brain', {
      shown: true, counted: true,
      state: pages > 0 && conversations > 0 ? 'ready' : 'needs-you',
      items: [
        item('first-source', pages > 0 ? 'ready' : 'needs-you', pages > 0 ? 'Your brain has pages' : 'Add your first source', `${pages} page${pages === 1 ? '' : 's'}`, { kind: 'add' }),
        item('ask-map', conversations > 0 ? 'ready' : 'needs-you', conversations > 0 ? 'You have asked your brain' : 'Ask your brain a question', `${conversations} conversation${conversations === 1 ? '' : 's'}`, { kind: 'ask' }),
      ],
      nowYouCan: pages > 0 && conversations > 0 ? { simple: 'Now you can ask your brain and see the pages it read on the Map.', pro: 'Ask, and open the Map.' } : null,
    });

    // Connect your AI agent
    const rows = machineRowsFor(home, '');
    const stamps = dep('usage') || await sessionStampsById();
    const harnessItems = [];
    let proven = null;
    for (const r of rows) {
      const bridgeOk = r.bridge && r.bridge.state === STATES.OK;
      if (!bridgeOk) continue;
      const names = new Set(((r.skills && r.skills.installed) || []).map((s) => (s && (s.name || s.skill)) || s));
      const seenAt = Math.max(stamps.started && stamps.started[r.id] ? Date.parse(stamps.started[r.id]) || 0 : 0, stamps.used && stamps.used[r.id] ? Date.parse(stamps.used[r.id]) || 0 : 0) || null;
      const wroteAt = connectWrittenAt(r.id);
      const sessionSeen = !!seenAt && (wroteAt === null || seenAt > wroteAt);
      const skillsOk = r.id === 'claude-desktop' ? true : names.has('my-curator');
      const ready = sessionSeen && skillsOk;
      if (ready && !proven) proven = r;
      harnessItems.push(item(`harness:${r.id}`, ready ? 'ready' : 'waiting', `${r.label}: ${ready ? 'connected' : sessionSeen ? 'skills not found' : 'waiting for it to start My Curator'}`, `${r.id}: entry ${bridgeOk ? 'present' : 'absent'}, ${sessionSeen ? 'a session was seen' : 'no session yet'}, skills ${skillsOk ? 'found' : 'missing'}`));
    }
    if (!harnessItems.length) harnessItems.push(item('harness', 'needs-you', 'Connect your AI agent', 'No agent harness has a my-curator entry on this computer', { kind: 'connect' }));
    const s3 = section('connect', 'Connect your AI agent', {
      counted: true, state: proven ? 'ready' : 'needs-you', items: harnessItems,
      nowYouCan: proven ? { simple: `Now you can ask ${proven.label} what your brain knows.`, pro: `${proven.id} reads your brain.` } : null,
    });

    // Team's brain
    let memberships = 0;
    try { memberships = getSharedBrains().length; } catch { memberships = 0; }
    const s4 = section('team', 'Team\'s brain', {
      shown: memberships > 0, counted: memberships > 0, state: memberships > 0 ? 'ready' : 'off',
      items: [item('membership', memberships > 0 ? 'ready' : 'off', memberships > 0 ? `${memberships} shared brain${memberships === 1 ? '' : 's'}` : 'Not a member of a Shared Brain yet', `${memberships} connection(s)`, { kind: 'team' })],
      nowYouCan: memberships > 0 ? { simple: 'Now you can send pages to your Shared Brain and get updates.', pro: 'Send and get updates.' } : null,
    });

    // Agents' brain — v4.16.1: the project the person is LOOKING AT (the
    // panel passes Agents' brain › project as ?project=domain/project), else
    // the most recently active one (newest save, or a call that named it on
    // this computer) — never "the first one found" (the owner's check: on
    // Agents' brain › curator the section reported posts/posts).
    const wanted = typeof req.query.project === 'string' && /^[^/]+\/[^/]+$/.test(req.query.project) ? req.query.project.split('/') : null;
    let allRows = [];
    try {
      const lp = dep('projects') !== undefined ? dep('projects') : await workingState.listAllProjects();
      allRows = lp && lp.ok !== false && Array.isArray(lp.projects) ? lp.projects.filter((p) => p && p.domain && p.project) : [];
    } catch { allRows = []; }
    const nowOv = dep('now') ? dep('now') : Date.now();
    const sessionsHere = allRows.length ? await sessionsOfThisComputer() : [];
    const pick = pickSetupProject(allRows, { wanted, useByName: projectUseOf(sessionsHere, { now: nowOv }) });
    let s5;
    if (!pick) {
      s5 = section('agents-brain', 'Agents\' brain', { shown: false, counted: false, state: 'off' });
    } else {
      const pickDomain = pick.domain;
      const pickProject = pick.project;
      let brief = false;
      let foundations = 0;
      let handoff = false;
      try { const b = await workingState.readProjectBrief(pickDomain, pickProject); brief = !!(b && b.ok && b.present && String(b.text || '').trim()); } catch { /* unknown */ }
      try { const f = await workingState.listFoundations(pickDomain, pickProject); foundations = f && f.ok ? Number(f.count) || 0 : 0; } catch { /* unknown */ }
      let pairs = [];
      try { const idx = await workingState.listWorkingScopes(pickDomain, { project: pickProject, withSaveTimes: true }); pairs = idx && idx.ok && Array.isArray(idx.scopes) ? idx.scopes : []; } catch { /* unknown */ }
      handoff = pairs.some((p) => Date.parse(p && (p.writtenAt || p.lastWriteAt)));
      const repo = getProjectRepo(pickDomain, pickProject);
      // The folder, by the v4.14.2 rule (C-3): a need only for a project in
      // use on THIS computer; otherwise "Set up later" (never ◆ / To do); and
      // never for a knowledge-only project (a domain's own project, which has
      // no repository of its own).
      const knowledgeOnly = workingState.isDefaultProject(pickDomain, pickProject);
      const inUse = repo || knowledgeOnly ? null : await projectInUseHere(pickDomain, pickProject, { sessions: sessionsHere, pairs, now: nowOv });
      const folder = folderItem({ repo, knowledgeOnly, inUse });
      const which = pick.source === 'viewing' ? 'the project you are looking at' : 'the most recently active project';
      // v4.16.1: the header follows its rows. A required row that is To do
      // (the folder of a project in use here, the brief) keeps the section
      // To do; "Set up later" and optional rows never block Done.
      const folderBlocks = !!(folder && folder.state === 'needs-you');
      const agentsDone = !!(brief && handoff && !folderBlocks);
      s5 = section('agents-brain', 'Agents\' brain', {
        counted: true, state: agentsDone ? 'ready' : 'needs-you',
        items: [
          item('project', 'ready', `Project ${pickProject}`, `${pickDomain}/${pickProject} · ${which}`),
          ...(folder ? [folder] : []),
          item('brief', brief ? 'ready' : 'needs-you', brief ? 'Brief saved' : 'Write the brief', brief ? 'Brief present' : 'No brief saved yet'),
          item('foundations', foundations > 0 ? 'ready' : 'off', foundations > 0 ? `${foundations} foundation${foundations === 1 ? '' : 's'}` : 'Foundations (optional)', foundations > 0 ? `${foundations} foundation${foundations === 1 ? '' : 's'} listed` : 'No foundations listed'),
          item('handoff', handoff ? 'ready' : 'waiting', handoff ? 'First handoff saved' : 'Not yet · it appears after your agent\'s first save', handoff ? 'A save exists' : 'No save'),
        ],
        nowYouCan: agentsDone ? { simple: 'Now any of your agent harnesses can continue this project.', pro: 'Handoff and brief exist.' } : null,
      });
      s5.project = { domain: pickDomain, project: pickProject, source: pick.source };
    }

    // Messaging (optional): counted only once started — an AgentLink entry seen
    const al = await agentLinkSeen(rows);
    const s6 = section('messaging', 'Messaging', {
      shown: memberships > 0, counted: al === true, state: al === true ? 'ready' : 'off',
      items: [item('messages', al === true ? 'ready' : al === false ? 'off' : 'unknown', al === true ? 'Messages (AgentLink) are connected' : al === false ? 'Messages (AgentLink) not set up' : 'Not checked', al === null ? 'No agent harness file could be read' : `agentlink entry ${al ? 'found' : 'not found'}`)],
      nowYouCan: al === true ? { simple: 'Now your agents can message each other\'s agents.', pro: 'AgentLink entry present.' } : null,
    });

    // Orchestrate: never counted until it ships
    const s7 = section('orchestrate', 'Orchestrate', {
      shown: harnessItems.filter((i) => i.state === 'ready').length >= 2, counted: false, state: 'off',
      items: [item('coming', 'off', 'Coming next', 'Orchestration is not built yet.')],
    });

    const sections = [s1, s2, s3, s4, s5, s6, s7];
    const counted = sections.filter((s) => s.shown && s.counted);
    const ready = counted.filter((s) => s.state === 'ready');
    const next = counted.find((s) => s.state !== 'ready');
    res.json({
      ok: true,
      counted: counted.length,
      ready: ready.length,
      next: next ? next.id : null,
      sections,
      keptAt: null,
      stale: false,
      agentsOnly,
    });
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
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
