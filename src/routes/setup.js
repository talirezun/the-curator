/**
 * The Setup check's endpoints (v3.77.0; v3.78.0 additions marked).
 *
 *   GET  /api/setup/machine                         → Settings › MCP bridge › Tools on this Mac
 *   GET  /api/setup/projects/:domain/:project       → Context › project › step 5 "Setup"
 *   GET  /api/setup/projects/:domain/:project/file?name=  (v3.79.0) → one repository file's text,
 *                                                     for the reader; its OWN allow-list (see there)
 *   PUT  /api/setup/projects/:domain/:project/repo  → {path} | {path: null} — this machine only
 *   PUT  /api/setup/tools                           → {ids: [...]} — the "+ Add an agent harness" choice
 *                                                     {custom: {name}} | {removeCustom: name} (v3.78.0)
 *   POST /api/setup/reveal                          → {path} — Finder; only a path a check listed
 *   GET  /api/setup/skills/:name.zip                → the current skill folder, zipped
 *
 * READ-ONLY OVER EVERYTHING THAT IS NOT THE APP'S OWN CONFIG. The GETs read
 * harness config files (booleans and our own entry only — see
 * src/brain/setup-check.js), a project's repository (its marker and
 * instruction files, and read-only git with no fetch), the store's scope index
 * and the last remote check the app already made. The two PUTs write
 * `.curator-config.json` — the app's own, per-machine, never synced — and
 * nothing else. No route here writes a harness config, a skill folder, a
 * repository file or a git ref.
 *
 * v3.78.0 READS THREE MORE THINGS, each reduced before it leaves:
 *   - `.curator-machine-id` / `.curator-install-id` in every Curator install
 *     found on this Mac (the app's user-data folder, the Mac app's
 *     Application Support folder, a set repository that is a Curator
 *     checkout, and the install each my-curator MCP entry launches) — so a
 *     Mac app and a source checkout on one laptop read as ONE computer;
 *   - ~/.claude.json's `projects` KEYS (folder paths) — only a key whose
 *     folder's `.curator-project` names this project ever leaves
 *     (`findRepoCandidates`), and no value under any key is read at all;
 *   - the hook activity log's session-start `repo` paths for this project.
 */
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import {
  closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, realpathSync, statSync,
} from 'node:fs';
import { APP_SUPPORT_DIR_NAME, WINDOWS_APP_DIR_NAME, WINDOWS_BUNDLE_DATA_SUBDIR, appPath, getUserDataDir } from '../brain/paths.js';
import { describeInstall } from '../brain/install-mode.js';
import {
  getDomainsDir, getProjectRepo, getProjectRepos, getKnownProjectCopies, setProjectRepo, getHiddenHarnesses, getSetupTools, setSetupTools,
  getSetupCustomTools, setSetupCustomTools, SETUP_CUSTOM_TOOL_RE, SETUP_CUSTOM_TOOLS_MAX,
} from '../brain/config.js';
import { listDomains } from '../brain/files.js';
import { relPathOf } from '../brain/page-path.js';
import { repoPlaceRefusal, reasonWords as setupReasonWords, defaultIO as setupDefaultIO } from '../brain/setup-install/index.js';
import { installHome } from '../brain/mcp-install.js';
import * as workingState from '../brain/working-state.js';
import {
  analyseInstructionText, assignedToolIds, claudeMdImports, collectMachineSetup, collectProjectSetup, findOtherCopies, findRepoCandidates, incomingMachine, inspectGitFile, inspectMarker,
  readJsonFile, SKILL_NAMES, STATES, TRAVELS, skillsByName, setupDisplay, setupPlatform, setupWinRoots,
} from '../brain/setup-check.js';
import { folderKey } from '../brain/folder-identity.js';
import { zipFolder } from '../brain/setup-skill-zip.js';
import { adapterFor, displayTemplate, listHarnesses, mcpEntryFor, MCP_SERVER_NAME, harnessSurfaces, surfaceJson } from '../brain/harness-adapters.js';
import { normaliseHarness, harnessRowLabel } from '../brain/harness-names.js';
import { saveNamesFrom } from '../brain/save-names.js';
import { TEMPLATE } from '../public/next/shared/agent-instructions.js';
import { buildCuratorEntry } from './mcp.js';
import { keepSetupReading, lastSetupReading } from '../brain/setup-readings.js';
import { notUsedIn } from '../brain/not-used.js';
import { pendingCommitOf } from '../brain/setup-commit.js';
import { hasOriginRemote } from '../brain/git-facts.js';
import { nameStanding } from '../brain/project-names.js';
import { keptReadingNeeds, harnessState } from '../public/next/views/projects/model.js';
import { reasonOfRow, reasonId } from '../public/next/views/home/model.js';
import { localInstallsHere, machineFacts, __setInstallsHomeOverride } from '../brain/installs.js';
import {
  inUseOf, sessionTouchesProject, sessionsFromUsage, savesFromPairs, attributeSaves, rowOfSave, harnessOfSession, presenceState, mayHide,
  CLAUDE_APP_ROW, CLAUDE_CODE_ROW, USED_WINDOW_MS, lastCallMsOf, stillCallsHere, lostConnectionHere, proofHereOf, namedCallsAreItsOwn, harnessOfClientApp,
} from '../brain/in-use.js';

const router = express.Router();

// ── Test seams (never set in production) ───────────────────────────────────
let homeOverride = null;
let revealer = (target, cb) => execFile('open', ['-R', target], (err) => cb(err || null));
/** TEST-ONLY: read harness files under this folder instead of the user's home. */
export function __setSetupHomeOverride(p) { homeOverride = p || null; __setInstallsHomeOverride(p); }
/** TEST-ONLY: replace the Finder call. */
export function __setRevealer(fn) { revealer = typeof fn === 'function' ? fn : revealer; }

function home() {
  if (homeOverride) return homeOverride;
  if (process.env.CURATOR_TEST_SETUP_HOME) return process.env.CURATOR_TEST_SETUP_HOME;
  try { return os.homedir(); } catch { return ''; }
}

function appVersion() {
  try { return JSON.parse(readFileSync(appPath('package.json'), 'utf8')).version || null; } catch { return null; }
}

function skillsDir() {
  const d = appPath('skills');
  return existsSync(d) ? d : null;
}

/** `~/…` for a path under home — a display string only; `file` stays absolute. */
function tilde(p) {
  const h = home();
  // Windows (v4.1.2, W1): `%APPDATA%\…` / `%LOCALAPPDATA%\…` / `%USERPROFILE%\…`.
  if (setupPlatform() === 'win32') return setupDisplay(h, p, 'win32');
  return typeof p === 'string' && h && (p === h || p.startsWith(`${h}/`)) ? `~${p.slice(h.length)}` : p;
}

// Paths a check has LISTED, so reveal can only open one of them.
const revealable = new Set();
function withDisplay(v) {
  if (Array.isArray(v)) return v.map(withDisplay);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = withDisplay(x);
    if (typeof v.file === 'string') { o.display = tilde(v.file); revealable.add(v.file); }
    if (typeof v.dir === 'string') { o.dirDisplay = tilde(v.dir); revealable.add(v.dir); }
    return o;
  }
  return v;
}

/** Every path a project result offers to reveal: fix buttons and evidence. */
function listRevealPaths(result) {
  for (const f of result.toFix || []) {
    for (const x of [f.fix, ...(Array.isArray(f.fixes) ? f.fixes : [])]) {
      if (x && x.kind === 'reveal' && typeof x.path === 'string' && path.isAbsolute(x.path)) revealable.add(x.path);
    }
  }
  for (const t of result.tools || []) {
    for (const e of t.evidence || []) if (typeof e.reveal === 'string' && path.isAbsolute(e.reveal)) revealable.add(e.reveal);
  }
}

// THIS MAC (v3.78.0): localInstalls/machineFacts moved to src/brain/installs.js
// (v4.12.0: push() needs the sibling list). Behaviour byte-identical.

async function hookSummary(project = null) {
  try {
    const { readHookLines, summariseHookActivity } = await import('../brain/hook-log.js');
    const { lines } = await readHookLines();
    return summariseHookActivity(lines, { project });
  } catch { return {}; }
}

function launchLine() {
  try { return buildCuratorEntry(getDomainsDir()); } catch { return null; }
}

function copyEntries(rows) {
  const launch = launchLine();
  const out = {};
  for (const r of rows) {
    if (!launch) break;
    const e = mcpEntryFor(r.id, launch);
    if (e && e.ok && typeof e.text === 'string') out[r.id] = e.text;
  }
  return out;
}

/**
 * The generic `mcpServers` entry for a tool no adapter knows (v3.78.0): the
 * ONE launch line (`buildCuratorEntry`), in the shape most MCP clients read.
 */
function genericSnippet(launch) {
  if (!launch) return null;
  const entry = { command: launch.command };
  if (Array.isArray(launch.args) && launch.args.length) entry.args = launch.args;
  // The Windows app's line carries ELECTRON_RUN_AS_NODE (without it the exe
  // opens a second copy of the app); no other line has an env, so the snippet
  // is otherwise byte-identical.
  if (launch.env && typeof launch.env === 'object' && Object.keys(launch.env).length) entry.env = { ...launch.env };
  return { format: 'json', text: `${JSON.stringify({ mcpServers: { [MCP_SERVER_NAME]: entry } }, null, 2)}\n` };
}

/** The "+ Add an agent harness" menu (v3.78.0): every adapter the app can write an MCP entry for. */
function addableFor(shownIds) {
  const shown = new Set(shownIds);
  const known = listHarnesses()
    .filter((id) => !shown.has(id) && adapterFor(id)?.mcpConfig)
    .map((id) => {
      const a = adapterFor(id);
      const cfg = a.mcpConfig;
      const paths = [...(cfg.user || []), ...(cfg.project || [])].map(displayTemplate);
      const measured = cfg.verified === true && paths.length > 0;
      const names = a.instructionFile?.names || [];
      const detail = [
        measured ? `MCP entry in ${paths.join(' or ')}` : 'config location not measured — copy the entry by hand',
        names.length ? `reads ${names.join(' and ')}` : 'reads no instruction file The Curator knows',
      ].join(' · ');
      // v3.80.0 (additive): the menu's two-line row reads these, not `detail`
      // — `reads` for "reads AGENTS.md", `configPaths` (the tool's own user
      // paths first) for "MCP config in ~/.codex". `detail` stays for a
      // v3.79.0 view.
      // v4.11 (D1): where it runs, and which door lists it.
      const sf = harnessSurfaces(id);
      return { id, label: harnessRowLabel(id, a.label), group: 'known', detail, measured, reads: [...names], configPaths: measured ? paths : [],
        surfaces: sf ? sf.surfaces.map(surfaceJson) : [], useCases: sf ? sf.useCases.slice() : [] };
    });
  return [...known, { id: '__custom', label: 'Another harness…', group: 'other', detail: 'Any other MCP client: a generic entry, AGENTS.md and the skill .zip files.', measured: false, reads: ['AGENTS.md'], configPaths: [] }];
}

function customToolIds() {
  return getSetupCustomTools().map((n) => {
    const h = normaliseHarness(n);
    return h ? { id: h.id, label: h.label } : null;
  }).filter(Boolean);
}

const PROJECT_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
async function checkProject(req, res) {
  const { domain, project } = req.params;
  if (!PROJECT_RE.test(domain || '') || !PROJECT_RE.test(project || '') || !workingState.isSafeSegment(project)) {
    res.status(400).json({ ok: false, reason: 'invalid_project', error: 'That is not a usable domain/project name.' });
    return null;
  }
  const domains = await listDomains();
  if (!domains.includes(domain)) {
    res.status(404).json({ ok: false, reason: 'unknown_domain', error: `Unknown domain: ${domain}` });
    return null;
  }
  // v4.21.0 (F2): a project that is not here (deleted, in the Trash, never made) has no Setup: nothing is read, kept or recorded for it.
  if (!await workingState.projectIsListed(domain, project)) {
    res.status(404).json({ ok: false, reason: 'project_not_found', error: `No project "${project}" in "${domain}" on this computer.` });
    return null;
  }
  return { domain, project };
}

/**
 * Repository candidates for a project with none set (v3.78.0), in the
 * contract's detection order. See `findRepoCandidates` for what may leave.
 */
async function repoCandidates(domain, project) {
  const { h, sources, githubRepos } = await candidateSources(domain, project);
  return findRepoCandidates({ home: h, domain, project, sources, githubRepos });
}

/**
 * Agents setup (owner decision 8): with a folder set, ANOTHER copy of this
 * project on this computer — the same sources, the set folder's own origin
 * added, the set folder left out; each with how far it is behind its own
 * upstream as of its last fetch (read-only git, never a fetch).
 */
async function otherCopies(domain, project, repoPath) {
  const { h, sources, githubRepos } = await candidateSources(domain, project);
  return findOtherCopies({ home: h, domain, project, repoPath, sources, githubRepos, knownCopies: getKnownProjectCopies(domain, project) });
}

/**
 * F63: THE PERSON CHOSE THE PROJECT'S FOLDER (the app's route, or `my-curator setup --repo`), also the same one
 * again: it is kept, with the copies that are here now and the folder it was before. From then on none of
 * them is a question. Returns what setProjectRepo returns; a search that fails records the folder alone.
 */
export async function chooseProjectFolder(domain, project, folder) {
  let known = [];
  try {
    const before = getProjectRepo(domain, project);
    const { h, sources, githubRepos } = await candidateSources(domain, project);
    const copies = await findOtherCopies({ home: h, domain, project, repoPath: folder, sources, githubRepos, all: true });
    known = [...copies.map((c) => c.path), ...(before ? [before] : [])].map(folderKey).filter((p) => p !== folderKey(folder));
  } catch { known = []; }
  return setProjectRepo(domain, project, folder, { knownCopies: known });
}

async function candidateSources(domain, project) {
  const h = home();
  const sources = [];
  // 1. The folders Claude Code has opened — KEYS only.
  try {
    const cj = readJsonFile(path.join(h, '.claude.json'));
    const pj = cj.status === 'ok' && cj.json && typeof cj.json.projects === 'object' && !Array.isArray(cj.json.projects) ? cj.json.projects : null;
    if (pj) for (const k of Object.keys(pj).slice(0, 1000)) sources.push({ path: k, why: 'claude-code' });
  } catch { /* none */ }
  // 2. The project's recorded foundation folders that are here.
  try {
    for (const s of await workingState.foundationFolderSources(domain, project)) if (s.reachable) sources.push({ path: s.root, why: 'foundations' });
  } catch { /* none */ }
  // 3. The folders a Curator hook started a session in for this project.
  try {
    const { readHookLines } = await import('../brain/hook-log.js');
    const { lines } = await readHookLines();
    for (const l of [...lines].reverse()) {
      if (l.event === 'session-start' && l.project === `${domain}/${project}` && typeof l.repo === 'string') sources.push({ path: l.repo, why: 'hook-log' });
    }
  } catch { /* none */ }
  // 4. GitHub repositories the foundations mirror, for a git-remote match.
  let githubRepos = [];
  try {
    const f = await workingState.listFoundations(domain, project);
    if (f && f.ok && Array.isArray(f.sources)) githubRepos = f.sources.filter((s) => s.remote).map((s) => `${s.remote.owner}/${s.remote.repo}`);
  } catch { githubRepos = []; }
  return { h, sources, githubRepos };
}

// ── GET /machine ──────────────────────────────────────────────────────────
router.get('/machine', async (_req, res) => {
  try {
    const rows = collectMachineSetup({
      home: home(), repo: '', skillsDir: skillsDir(), domainsDir: getDomainsDir(),
      hookSummary: await hookSummary(),
    });
    let bridgeProcesses = null;
    try {
      const { detectBridgeProcesses, STALE_REMEDY } = await import('../brain/mcp-bridge-status.js');
      const bp = await detectBridgeProcesses();
      bridgeProcesses = { checked: bp.checked !== false, running: bp.running || 0, stale: (bp.stale || []).map((p) => ({ pid: p.pid, startedAt: p.startedAt })), codeChangedAt: bp.codeChangedAt || null, remedy: STALE_REMEDY };
    } catch { bridgeProcesses = { checked: false }; }
    const installs = await localInstallsHere({ machineRows: rows });
    const mf = machineFacts(installs);
    // Only harnesses with SOMETHING on this machine — a config file, a
    // skill folder, a hook file — or that the user added. Never all fifteen.
    const added = new Set(getSetupTools());
    const shown = rows.filter((r) => added.has(r.id)
      || r.files.some((f) => f.present) || r.skills.installed.length || r.hooks.files.some((f) => f.present));
    res.json(withDisplay({
      ok: true,
      checkedAt: new Date().toISOString(),
      version: appVersion(),
      // The install's own label ("Mac app" / "source install"), described
      // through install-mode.js — this route never branches on the form.
      install: (() => { try { return describeInstall().installModeLabel; } catch { return null; } })(),
      skillsShipped: skillsDir() !== null,
      machine: { ids: mf.ids, split: mf.ids.length > 1, installIds: mf.installIds, installs: mf.installs },
      bridgeProcesses,
      harnesses: shown,
      // v3.90.0 — Settings › MCP bridge › ② Skills: each skill, one line per
      // AI app shown here that uses skills (setup-check.js skillsByName).
      skills: skillsByName(shown),
      copyEntries: copyEntries(shown),
      customTools: getSetupCustomTools(),
      addable: addableFor(shown.map((r) => r.id)),
    }));
  } catch (err) {
    console.error('Setup computer check error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /projects/:domain/:project ────────────────────────────────────────
router.get('/projects/:domain/:project', async (req, res) => {
  try {
    const ctx = await checkProject(req, res);
    if (!ctx) return;
    const payload = await projectPayload(ctx.domain, ctx.project);
    res.json(payload);
    // P7-12 / S3: keep this computer's last good reading (best effort, after
    // the answer; a cache outside domains/, src/brain/setup-readings.js).
    keepSetupReading(ctx.domain, ctx.project, payload).catch(() => {});
  } catch (err) {
    console.error('Setup project check error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * P7-12 / S3 — the project's LAST-KNOWN reading on this computer, at once,
 * without running the check: `{ ok: true, keptAt, reading }`, or
 * `{ ok: false, reason: 'no-reading' }` (a 200: no reading yet is not an error). A read; the page draws it marked
 * "checking…" and the GET above replaces it.
 */
router.get('/projects/:domain/:project/last', async (req, res) => {
  try {
    const ctx = await checkProject(req, res);
    if (!ctx) return;
    const last = await lastSetupReading(ctx.domain, ctx.project);
    if (!last) return res.json({ ok: false, reason: 'no-reading' });
    res.json({ ok: true, keptAt: last.keptAt, reading: last.reading });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/** The whole project check, as the GET answers it (also run by the file reader when it has no tool list yet). */
/**
 * v4.10.1 — the domains this project's NAME is found in, when more than one
 * (`ambiguousProjectNames`, the store's own `project_ambiguous` rule), else
 * []. Copy agent instructions then names the domain at both calls, and the
 * instruction-file check expects it. Never throws.
 */
async function nameDomainsOf(project) {
  try {
    const amb = await workingState.ambiguousProjectNames();
    return amb.get(project) || [];
  } catch { return []; }
}

/**
 * v4.13.0: what this computer knows about its agent harnesses right now — the
 * usage log's sessions, the open bridges (read-only `ps`, cached 15 s) and the
 * Claude rows connected by their own settings file. Never throws.
 */
async function useFactsHere(machineRows = null) {
  let sessions = [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    sessions = sessionsFromUsage(await readUsageLinesUnion());
  } catch { sessions = []; }
  let open = [];
  try {
    const { openBridges } = await import('../brain/mcp-bridge-status.js');
    const r = await openBridges();
    open = r && r.checked ? r.bridges : [];
  } catch { open = []; }
  const connected = (Array.isArray(machineRows) ? machineRows : [])
    .filter((r) => r && (r.id === CLAUDE_APP_ROW || r.id === CLAUDE_CODE_ROW) && r.configured).map((r) => r.id);
  // v4.21.0 (W4 gate fix): an open bridge's row by the same step as its sessions.
  open = open.map((b) => ({ ...b, harnessId: harnessOfClientApp(b.client, b.app, connected) || b.harnessId }));
  // v4.17.1 (A32): each harness's last usage-log line here — the SAME stamps
  // Setup's overview reads (setup-overview connectFacts), so both decide
  // "Connected · entry not found" vs "lost its connection" from one input.
  let stamps = null;
  try {
    const { sessionStampsById } = await import('./mcp-install.js');
    stamps = await sessionStampsById();
  } catch { stamps = null; }
  // A32: the harnesses with their OWN settings file here (Setup's presence rule).
  const ownFile = (Array.isArray(machineRows) ? machineRows : [])
    .filter((r) => r && (r.files || []).some((x) => x && x.present === true && x.via === 'own')).map((r) => r.id);
  // v4.19.0 (F14): when each harness last read each project here (the log joined with what the app kept of it).
  let reads = null;
  try { reads = await (await import('../brain/project-reads.js')).projectReadsHere({ sessions, connected }); } catch { reads = null; }
  return { sessions, open, connected, stamps, ownFile, reads };
}

/**
 * The harnesses used or open on THIS computer for THIS project (M6): an open connection counts on
 * every project; a session counts only when it named this project within the window. Pure.
 */
export function harnessesUsedHere(facts, project, nowMs) {
  const used = new Set((facts.open || []).map((b) => b.harnessId).filter(Boolean));
  for (const s of facts.sessions || []) {
    if (nowMs - s.lastAt > USED_WINDOW_MS) continue;
    if (!sessionTouchesProject(s, project)) continue;   // M6: used on THIS project only
    const h = harnessOfSession(s, [], facts.connected || null);
    if (h) used.add(h);
  }
  return used;
}

/**
 * v4.12.0 (C-3): tools[i].use = {inUse, why, inUseNow, lastUsedAt, lastSavedAt};
 * toFix[i].inUse = its tool's (an item with no tool — a project-wide need —
 * stays true: it is never demoted to Set up later). Never throws.
 */
export async function attachInUse({ domain = null, project: name, pairs, machineIds, result, facts = null, now: nowArg = null }) {
  // v4.19.0: the project in ITS domain (validated by the route): one name in two domains is two projects.
  const project = domain ? { domain, project: name } : name;
  const f = facts || await useFactsHere();
  const sessions = f.sessions;
  const norm = (h) => { try { const n = normaliseHarness(h); return n && n.id ? n.id : null; } catch { return null; } };
  const savesHere = savesFromPairs(pairs, machineIds, norm);
  // v4.13.0 (§6-2): each save from here credited to ONE row.
  const credited = attributeSaves(savesHere, { sessions, connected: f.connected || [] });
  const addedTools = getSetupTools();
  const now = Number.isFinite(nowArg) ? nowArg : Date.now();
  let isAutomaticHere = () => false;
  if (f.stamps) {
    try {
      const SC = await import('./setup-connect.js');
      const platform = SC.dep('platform') || process.platform;
      isAutomaticHere = (id) => SC.isAutomatic(id, platform);
    } catch { isAutomaticHere = () => false; }
  }
  const byTool = new Map();
  let removedHere = new Set();
  try { removedHere = (await import('../brain/setup-install/runs.js')).removedHarnesses(); } catch { removedHere = new Set(); }
  for (const t of result.tools || []) {
    const u = inUseOf({ harnessId: t.id, project, now, sessions, savesHere: credited, savesHereAnyProject: savesHere, addedTools, openBridges: f.open, connected: f.connected || [] });
    // v4.13.0 (§1.5): + openNow, openSince (in u) and the ONE display state.
    t.use = { ...u, state: presenceState(u) };
    // A32 (owner, 2026-12-14): does it still CALL The Curator here (any
    // project, the usage log, within ENTRY_QUIET_MS)? The project page's
    // "Connected · entry not found" reads only this (setup-step.js
    // connectionProvenHere). Without the stamps it is not said (false).
    if (f.stamps) {
      const last = lastCallMsOf(f.stamps, t.id);
      t.use.lastCallAt = last ? new Date(last).toISOString() : null;
      // v4.19.0 (F17, owner T1): Antigravity's calls carry no name of their own (`other`), so the label alone said
      // "Not connected here" beside "in use now". The ONE proof (in-use.js proofHereOf) also counts its save from here.
      // …and an OPEN connection proves itself, however long ago its last call was: "open now" never stands beside "Not connected here".
      t.use.callsHere = stillCallsHere(proofHereOf({ stamps: f.stamps, sessions, saves: savesHere, connected: f.connected || [] }, t.id).lastAt, now, u.openNow);
      // …and has it LOST its connection (Setup's need, the same predicate as
      // setup-overview connectFacts)? The page says so only where no entry is found.
      t.use.lost = !t.use.callsHere && lostConnectionHere({ lastCallMs: last, nowMs: now, automatic: isAutomaticHere(t.id), ownFileHere: (f.ownFile || []).includes(t.id) });
      // v4.21.0 (WP8 W4): a call named claude-code without a terminal entry is the Claude app's Code tab: the terminal
      // neither "still calls" nor "lost its connection" (the same predicate as Setup's tree, in-use.js namedCallsAreItsOwn).
      if (!namedCallsAreItsOwn(t.id, { hasEntry: !!(t.bridge && (t.bridge.state === 'ok' || t.bridge.state === 'fix')),
        appHasEntry: (f.connected || []).includes(CLAUDE_APP_ROW) || !!(t.bridge && t.bridge.appOnly === true) })) {
        Object.assign(t.use, { callsHere: false, lost: false });
      }
    }
    // v4.18.0 (P8b): removed from THIS computer (Setup › Remove) and still no entry: not in use
    // here — the existing not-connected state, so no need, no ◆ and no skills notice for it.
    if (removedHere.has(t.id) && !(t.bridge && (t.bridge.state === 'ok' || t.bridge.state === 'fix'))) {
      t.use = { ...t.use, inUse: false, removedHere: true, lost: false, callsHere: false };
    }
    if (f.reads && domain) t.readHereAt = f.reads.at(domain, name, t.id);
    byTool.set(t.id, t.use.inUse);
  }
  // v4.14.2: is the PROJECT in use here — by its own evidence only (a call that
  // named it, a save of it from here); an open connection and a harness added
  // on this computer are on every project and prove nothing about this one.
  let projectWhy = null;
  for (const t of result.tools || []) {
    const u = inUseOf({ harnessId: t.id, project, now, sessions, savesHere: credited, savesHereAnyProject: savesHere, addedTools: [], openBridges: [], connected: f.connected || [] });
    if (u.inUse) { projectWhy = u.why; break; }
  }
  result.projectUse = { inUse: projectWhy !== null, why: projectWhy };
  if (f.reads && domain) result.readHereAt = f.reads.newest(domain, name);
  for (const f of result.toFix || []) {
    f.inUse = typeof f.tool === 'string' && byTool.has(f.tool) ? byTool.get(f.tool) : true;
  }
}

/**
 * F35 (v4.20.0): a harness the person hid on this computer (in-use.js mayHide,
 * Setup's rule) leaves this project's page: its row and its to-fix lines. When
 * another computer saved this project with it, the row stays for that computer
 * and says "Hidden on this computer" here, never "Not connected".
 */
export async function dropHidden({ domain, project, pairs = [], machineIds = [], result, facts, hidden = null, now = Date.now() }) {
  let ids = hidden;
  if (!ids) { try { ids = getHiddenHarnesses(); } catch { ids = []; } }
  if (!ids.length || !result || !Array.isArray(result.tools)) return result;
  let assigned = [];
  try { assigned = assignedToolIds(await workingState.readOrchestration(domain, project)); } catch { assigned = []; }
  const saves = savesFromPairs(pairs, machineIds, (h) => { const n = normaliseHarness(h); return n && n.id ? n.id : null; });
  const gone = new Set(result.tools.filter((t) => t && ids.includes(t.id) && mayHide(t.id, {
    hasEntry: !!(t.bridge && (t.bridge.state === 'ok' || t.bridge.state === 'fix') && t.bridge.appOnly !== true), openNow: !!(t.use && t.use.openNow),
    assigned: assigned.includes(t.id), sessions: facts.sessions, saves, connected: facts.connected, now,
  }) === null).map((t) => t.id));
  for (const t of result.tools) if (gone.has(t.id) && t.saved && t.saved.at) t.hiddenHere = true;
  result.tools = result.tools.filter((t) => !gone.has(t.id) || t.hiddenHere === true);
  if (Array.isArray(result.toFix)) result.toFix = result.toFix.filter((f) => !(f && gone.has(f.tool)));
  return result;
}

/**
 * v4.12.0 (C-1 · C-2): the synced computer files (validated by
 * computers.js readComputerFiles — untrusted input from other computers,
 * re-checked field by field) and this computer's resolved name (its setting,
 * else the default — never the raw OS name, which stays on /api/computers).
 * Never throws: with nothing readable the check names computers by host part.
 */
export async function computerNamingFacts(machines = []) {
  let computerFiles = [];
  let thisComputerName = null;
  try {
    const C = await import('../brain/computers.js');
    // v4.19.0 (F7): a computer whose name file is still on GitHub is named from the copy this computer
    // already fetched (knownComputerFiles: one local read, only when a save's computer has no file here).
    const { installIdOfMachine } = await import('../public/next/shared/machine-name.js');
    const ids = [...new Set((machines || []).map((m) => installIdOfMachine(String(m || ''))).filter(Boolean))];
    try { computerFiles = await C.knownComputerFiles(getDomainsDir(), ids); } catch { computerFiles = []; }
    let setting = null;
    try { const { getComputerName } = await import('../brain/config.js'); setting = getComputerName(); } catch { setting = null; }
    let osName = '';
    try { osName = (await C.osComputerName()) || ''; } catch { osName = ''; }
    thisComputerName = C.resolveOwnName({ setting, platform: process.platform, osName }).name || null;
  } catch { computerFiles = []; thisComputerName = null; }
  return { computerFiles, thisComputerName };
}

/**
 * M5 (v4.14.1): ONE project's needs-you rows, computed here with the SAME
 * functions Home and the Projects page use on a reading (keptReadingNeeds,
 * withReason via harnessState), so Home needs no visit to the project page.
 * Also keeps the reading (setup-readings), so the page opens on it. Never
 * throws: `null` when the check could not run. v4.21.0: `{needs, commit}`
 * when Curator files Setup changed here wait to be committed (setup-commit.js).
 */
export async function projectNeedsFor(domain, project, ctx = {}) {
  try {
    const payload = await projectPayload(domain, project, ctx);
    await keepSetupReading(domain, project, payload).catch(() => {});
    const { thisComputerName } = await computerNamingFacts();
    const nowMs = Date.now();
    const k = keptReadingNeeds(payload, new Date(nowMs).toISOString(), nowMs, { hereName: thisComputerName });
    const rows = k.state === 'none' ? [] : k.rows.map((r) => {
      let reason = reasonOfRow(r);
      if (!reason && r && r.tool && !/ · /.test(String(r.title || ''))) {
        try {
          const t = (payload.tools || []).find((x) => x && x.id === r.tool);
          reason = t ? harnessState(t, payload).word || '' : '';
        } catch { reason = ''; }
      }
      return { ...r, reason: reason || undefined };
    });
    // v4.21.0 (F1): the Curator files a Setup press changed here that git says are not committed (v4.21.1: or not pushed), read
    // from facts each time (setup-commit.js). One request covers the project file too (F6).
    let commit = null;
    const folder = getProjectRepo(domain, project);
    if (folder) {
      try { commit = await pendingCommitOf(folder, { standing: (repo, name) => inspectGitFile(repo, name) }); } catch { commit = null; }
      if (commit) {
        let isTeam = false;
        try { const team = await workingState.readTeam(domain, project); isTeam = !!(team && team.on === true); } catch { isTeam = false; }
        if (!isTeam && await hasOriginRemote(path.resolve(folder))) commit.ask = true;
      }
    }
    const kept = commit && commit.files.includes('.curator-project') ? rows.filter((r) => r && r.kind !== 'marker-uncommitted' && r.kind !== 'marker-unpushed') : rows;
    const needs = kept.map((r, i) => ({
      needId: r.needId || null,
      key: 'agents:' + domain + '/' + project + ':' + i,
      snoozeKey: r.tool && r.reason ? 'agents:' + domain + '/' + project + ':' + r.tool + ':' + reasonId(r.reason) : null,
      title: r.title, tool: r.tool || null, reason: r.reason || null, kind: r.kind || null,
      computerName: r.computerName || null, computer: r.computer || null, live: r.live === true, use: r.use || '',
      ...(r.folders ? { folders: r.folders } : {}),
    }));
    return commit ? { needs, commit } : needs;
  } catch (err) {
    console.error('[needs-summary]', domain, project, err && err.message);
    return null;
  }
}

async function projectPayload(domain, project, { syncStatus = null } = {}) {
  {
    const repoPath = getProjectRepo(domain, project);
    let repo = null;
    let marker = null;
    if (repoPath) {
      let exists = false;
      try { exists = statSync(repoPath).isDirectory(); } catch { exists = false; }
      repo = { path: repoPath, source: 'set', exists };
      if (exists) marker = await inspectMarker(repoPath, { domain, project });
    }
    const machineRows = collectMachineSetup({
      home: home(), repo: repo?.exists ? repoPath : '', skillsDir: skillsDir(), domainsDir: getDomainsDir(),
      hookSummary: await hookSummary(`${domain}/${project}`),
    });
    let pairs = [];
    try {
      const idx = await workingState.listWorkingScopes(domain, { project, withSaveTimes: true });
      if (idx && idx.ok && Array.isArray(idx.scopes)) pairs = idx.scopes;
    } catch { pairs = []; }
    let sync = { configured: false };
    try {
      // v4.17.1 (E2): a needs run hands in the ONE reading it made for all projects.
      const st = syncStatus && typeof syncStatus === 'object' ? syncStatus : await (await import('../brain/sync.js')).getStatus();
      // `pending` counts EVERY domain's changes, and Back up now pushes and
      // pulls the whole knowledge folder — `scope` says so (v3.78.0), so a
      // view never words it as this project's count.
      sync = { configured: st.configured === true, scope: 'all-domains', lastSync: st.lastSync || null, pending: Number.isInteger(st.changesCount) ? st.changesCount : null };
      if (sync.configured) {
        const { readRemoteIncoming } = await import('../brain/tray-summary.js');
        const inc = readRemoteIncoming();
        sync.incoming = inc && inc.ok ? inc.files : null;
        // F44: those the fast lane already brought here. They stay in GitHub's count and are no need.
        sync.incomingHere = [...await (await import('../brain/lane-arrived.js')).arrivedByLane(sync.incoming || [])];
        sync.incomingCheckedAt = inc ? inc.checkedAt : null;
        sync.behindFiles = inc && inc.ok ? inc.behindFiles : null;
        // The remote check keeps at most 20 file paths; past that, a waiting
        // handoff may not be named — say the list is partial.
        sync.incomingCapped = !!(inc && inc.ok && (Number.isInteger(inc.behindFiles)
          ? inc.behindFiles > inc.files.length : inc.files.length >= 20));
      }
    } catch { sync = { configured: false, scope: 'all-domains', error: true }; }
    // Candidates first: a candidate that is a Curator checkout is an install
    // on this Mac, and its machine id must be known before saves are grouped.
    const candidates = repoPath ? [] : await repoCandidates(domain, project);
    let copies = [];
    if (repo?.exists) { try { copies = await otherCopies(domain, project, repoPath); } catch { copies = []; } }
    const installs = await localInstallsHere({
      repoPath: repo?.exists ? repoPath : null, machineRows, candidatePaths: candidates.map((c) => c.path),
    });
    const mf = machineFacts(installs);
    // v3.79.0 — each instruction file's git standing (read-only, no fetch),
    // so a line can say "current here but not pushed". Only files that exist,
    // and only when the folder is a git repository.
    const instructionGit = {};
    if (repo?.exists && marker?.git?.repo) {
      const gitNames = new Set(instructionFileNames());
      try {
        const t = readFileSync(path.join(repoPath, 'CLAUDE.md'), 'utf8');
        if (!analyseInstructionText(t, { domain, project }).hasBlock) for (const imp of claudeMdImports(repoPath, t)) gitNames.add(imp.name);
      } catch { /* none */ }
      for (const n of gitNames) {
        let isFile = false;
        try { isFile = statSync(path.join(repoPath, n)).isFile(); } catch { isFile = false; }
        if (isFile) instructionGit[n] = await inspectGitFile(repoPath, n);
      }
    }
    const nameInDomains = await nameDomainsOf(project);
    const domainNeeded = nameInDomains.length > 1;
    // v4.12.0 (C-1 · C-2): the computer files and this computer's own name,
    // so the check groups sibling installs into one computer and its
    // sentences name computers as people named them. Reads only.
    // v4.19.0 (F7): the computers of this project's saves, and of the handoffs that wait on GitHub.
    const own = new Set(mf.ids || []);
    const { computerFiles, thisComputerName } = await computerNamingFacts(pairs.map((p) => p && p.machine)
      .concat((Array.isArray(sync.incoming) ? sync.incoming : []).map((f) => incomingMachine(f, domain, project))).filter((m) => m && !own.has(m)));
    // v4.13.0 (N-6, §1.5, §6-2): which Claude row each Claude Code save is
    // credited to, and which harnesses were used or are open here.
    const facts = await useFactsHere(machineRows);
    const hereIds = new Set(mf.ids || []);
    const rowOfPair = (p) => rowOfSave(
      { at: Date.parse(p && (p.writtenAt || p.lastWriteAt)), machine: p && p.machine, harnessId: CLAUDE_CODE_ROW },
      { sessions: p && hereIds.has(p.machine) ? facts.sessions : [], connected: facts.connected },
    );
    const usedHere = harnessesUsedHere(facts, { domain, project }, Date.now());
    const usedElsewhere = [...harnessesUsedHere(facts, null, Date.now())].filter((h) => !usedHere.has(h));
    const result = collectProjectSetup({
      domain, project, pairs, machine: mf, machineRows, home: home(),
      repo, marker, template: TEMPLATE, addedTools: getSetupTools(), customTools: customToolIds(),
      sync, thisVersion: appVersion(), instructionGit, domainNeeded, nameInDomains,
      computerFiles, thisComputerName, rowOfPair, nameOf: saveNamesFrom({ here: mf.ids, sessions: facts.sessions, connected: facts.connected }).nameOf, usedHere: [...usedHere], usedElsewhere,
      callStamps: facts.stamps, now: Date.now(),
      nameStanding: (said) => nameStanding(domain, project, said),
    });
    listedTools.set(`${domain}/${project}`, result.tools.map((t) => ({ id: t.id, label: t.label, custom: !!t.custom })));
    // v4.12.0 (C-3): "in use" on THIS computer, from ONE pure function
    // (in-use.js), served on each tool and each fix. Display only; additive.
    await attachInUse({ domain, project, pairs, machineIds: mf.ids, result, facts });
    await dropHidden({ domain, project, pairs, machineIds: mf.ids, result, facts });
    // v4.24.1: what this project does not use leaves its page, its needs, Home and Setup here, once. A newer handoff
    // that waits in the backup stays: it is a fact about the backup.
    const put = await notUsedIn(domain, project);
    if (put.hidden.size) {
      result.tools = result.tools.filter((t) => !(t && put.hidden.has(t.id)));
      result.toFix = (result.toFix || []).filter((f) => !(f && put.hidden.has(f.tool) && f.kind !== 'sync-incoming'));
    }
    for (const t of result.tools) if (put.kept.includes(t.id)) t.notUsedKept = true;
    // Copyable entries and skill links on each row (v3.78.0).
    const launch = launchLine();
    const zips = skillsDir() ? SKILL_NAMES.map((n) => ({ name: n, href: `/api/setup/skills/${n}.zip` })) : [];
    for (const t of result.tools) {
      if (t.custom) {
        t.mcpSnippet = genericSnippet(launch);
        t.skillZips = zips;
      } else if (launch) {
        const e = mcpEntryFor(t.id, launch);
        if (e && e.ok) t.mcpSnippet = { format: e.format, text: e.text };
        const cfg = adapterFor(t.id)?.mcpConfig;
        t.measured = !!(cfg && cfg.verified === true && ((cfg.user || []).length + (cfg.project || []).length) > 0);
      }
    }
    // Fix buttons that need what only the route knows (v3.79.0): the entry
    // text for "Copy MCP entry", and whether this install carries the skill
    // zips. A button that cannot work is dropped, never shown dead.
    const snippets = new Map(result.tools.map((t) => [t.id, t.mcpSnippet?.text || null]));
    for (const f of result.toFix) {
      if (!Array.isArray(f.fixes)) continue;
      f.fixes = f.fixes.map((x) => (x.kind === 'copy-snippet' ? (snippets.get(x.tool) ? { ...x, text: snippets.get(x.tool) } : null) : x))
        .filter((x) => x && !(x.kind === 'download-skill' && !zips.length));
      f.fix = f.fixes[0] || null;
    }
    // The repository's own files are revealable too: the folder, and every
    // instruction file a listed tool reads (it may not exist yet — reveal then
    // opens the folder, which is where the owner creates it).
    if (repo?.exists) {
      revealable.add(repoPath);
      for (const t of result.tools) {
        const names = t.custom ? ['AGENTS.md'] : (adapterFor(t.id)?.instructionFile?.names || []);
        for (const n of names) revealable.add(path.join(repoPath, n));
      }
      if (result.repo) result.repo.display = tilde(repoPath);
    }
    listRevealPaths(result);
    // v4.18.0 (P5): with orchestration on, a harness the orchestrator assigned
    // a task to is on this project before its first save.
    let assignedTools = [];
    try { assignedTools = assignedToolIds(await workingState.readOrchestration(domain, project)); } catch { assignedTools = []; }
    return withDisplay({
      assignedTools,
      ...(put.line.length ? { notUsed: put.line } : {}),
      ok: true,
      checkedAt: new Date().toISOString(),
      ...result,
      repoCandidates: candidates,
      // Agents setup (B3): another copy of this project on this computer.
      // F63: those that are still a question; the ones the person's choice of the folder answered are a quiet fact.
      otherCopies: copies.filter((c) => !c.known),
      knownCopies: copies.filter((c) => c.known),
      // v3.77.0's field, same data, kept for one release (v3.78.0).
      repoSuggestions: candidates.map((c) => ({ root: c.path, reachable: true, inGit: existsSync(path.join(c.path, '.git')), rootDisplay: c.display })),
      machine: { ids: mf.ids, split: mf.ids.length > 1, installIds: mf.installIds, installs: mf.installs },
      markerLine: `${domain}/${project}`,
      // v4.10.1: the project's name is in more than one domain, so the agent
      // instructions name the domain (Copy composes them with it).
      domainNeeded,
      ...(domainNeeded ? { nameInDomains: nameInDomains.slice(0, 20) } : {}),
      addedTools: getSetupTools(),
      customTools: getSetupCustomTools(),
      addable: addableFor(result.tools.map((t) => t.id)),
      states: STATES,
      travels: TRAVELS,
    });
  }
}

// ── GET /projects/:domain/:project/file?name= (v3.79.0) ───────────────────
//
// The reader for ONE repository file: `.curator-project` or an instruction
// file. SECURITY — this route returns file TEXT, which nothing else here does:
//   - the folder comes ONLY from getProjectRepo (this machine's config),
//     never from the request;
//   - `name` must be one of READABLE_NAMES exactly — its OWN narrow list,
//     never the reveal set (that set holds ~/.claude.json and MCP configs,
//     which carry other servers' keys);
//   - both the folder and the file are realpath'd; the file must resolve
//     INSIDE the folder (defeats `..`, absolute names and symlinks leading
//     out), and the file it resolves to must itself carry an allowed name (a
//     symlink AGENTS.md → CLAUDE.md is fine; AGENTS.md → .claude.json in a
//     folder set to ~ is refused);
//   - a regular file only; at most FILE_TEXT_CAP bytes of text go out.
const FILE_TEXT_CAP = 256 * 1024;
const FILE_ANALYSE_CAP = 4 * 1024 * 1024;

/** Every instruction-file name any tool reads, plus AGENTS.md (the custom-tool convention). */
function instructionFileNames() {
  const out = new Set(['AGENTS.md']);
  for (const id of listHarnesses()) for (const n of adapterFor(id)?.instructionFile?.names || []) out.add(n);
  return [...out];
}

/**
 * The reader's allow-list: the marker, and the instruction-file names of the
 * tools this project LISTS (AGENTS.md for a custom tool). A name no listed
 * tool reads is refused, even if some other adapter reads it.
 */
function readableNames(listed) {
  const out = new Set(['.curator-project']);
  for (const t of listed) {
    const names = t.custom ? ['AGENTS.md'] : (adapterFor(t.id)?.instructionFile?.names || []);
    for (const n of names) out.add(n);
  }
  return out;
}

/** Tools listed for a project in its last check, keyed `domain/project`. */
const listedTools = new Map();

router.get('/projects/:domain/:project/file', async (req, res) => {
  try {
    const ctx = await checkProject(req, res);
    if (!ctx) return;
    const { domain, project } = ctx;
    const refuse = (status, reason, error) => res.status(status).json({ ok: false, reason, error });
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    const key = `${domain}/${project}`;
    const repoPath = getProjectRepo(domain, project);
    if (!repoPath) return refuse(409, 'repo_not_set', 'Set this project’s folder first.');
    if (!listedTools.has(key)) await projectPayload(domain, project);
    const listed = listedTools.get(key) || [];
    const allowed = readableNames(listed);
    if (!name || !allowed.has(name)) return refuse(400, 'not_allowed', 'Only .curator-project and the instruction files a listed agent harness reads can be opened here.');
    let realRepo;
    try {
      realRepo = realpathSync(repoPath);
      if (!statSync(realRepo).isDirectory()) throw new Error('not a folder');
    } catch { return refuse(409, 'repo_missing', 'The folder set for this project is not on this computer.'); }
    const base = {
      ok: true, name, travels: TRAVELS.PROJECT_GIT, repoDisplay: tilde(repoPath),
    };
    // What a tool reading this name caps it at: the smallest cap among the
    // LISTED tools that read it.
    const capOf = () => {
      let best = null;
      for (const t of listed) {
        const f = t.custom ? null : adapterFor(t.id)?.instructionFile;
        if (f && f.cap && (f.names || []).includes(name) && (!best || f.cap < best.bytes)) best = { bytes: f.cap, tool: t.label, toolId: t.id };
      }
      return best;
    };
    const candidate = path.join(realRepo, name);
    let realFile = null;
    try { realFile = realpathSync(candidate); } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        // Not there (or a dangling link): the reader explains what goes here.
        return res.json({ ...base, exists: false, text: '', bytes: 0, mtime: null, mtimeMs: null, truncated: false, block: null, cap: name === '.curator-project' ? null : capOf(), ...(name === '.curator-project' ? { marker: { present: false } } : {}) });
      }
      return refuse(403, 'unreadable', 'That file could not be opened.');
    }
    const rel = path.relative(realRepo, realFile);
    if (!rel || rel.startsWith(`..${path.sep}`) || rel === '..' || path.isAbsolute(rel)) {
      return refuse(403, 'outside_folder', 'That file is outside the project’s folder.');
    }
    const relName = relPathOf(realRepo, realFile);   // `.github/…`, as the allow-list and git write it
    if (!allowed.has(relName) && !allowed.has(path.basename(realFile))) {
      return refuse(403, 'not_allowed', 'That name points at a file that is not an instruction file.');
    }
    let fd = null;
    let buf;
    let st;
    try {
      fd = openSync(realFile, 'r');
      st = fstatSync(fd);
      if (!st.isFile()) return refuse(403, 'not_a_file', 'That is not a file.');
      const want = Math.min(st.size, FILE_ANALYSE_CAP);
      buf = Buffer.alloc(want);
      let got = 0;
      while (got < want) {
        const n = readSync(fd, buf, got, want - got, got);
        if (n <= 0) break;
        got += n;
      }
      buf = buf.subarray(0, got);
    } catch { return refuse(403, 'unreadable', 'That file could not be read.'); }
    finally { if (fd !== null) { try { closeSync(fd); } catch { /* closed */ } } }
    const raw = buf.toString('utf8');
    const norm = raw.replace(/\r\n/g, '\n');
    const normBuf = Buffer.from(norm);
    const truncated = st.size > FILE_TEXT_CAP || normBuf.length > FILE_TEXT_CAP;
    const text = normBuf.length > FILE_TEXT_CAP ? normBuf.subarray(0, FILE_TEXT_CAP).toString('utf8').replace(/�+$/, '') : norm;
    const out = {
      ...base, exists: true, text, bytes: st.size, mtime: new Date(st.mtimeMs).toISOString(), mtimeMs: st.mtimeMs, truncated,
      block: null, cap: null,
    };
    if (name === '.curator-project') {
      const mk = await inspectMarker(realRepo, { domain, project });
      out.marker = {
        present: mk.present, line: mk.line, namesThis: mk.namesThis,
        committed: mk.git?.repo ? mk.git.committed ?? null : null,
        pushed: mk.git?.repo ? mk.git.pushed ?? null : null,
        gitRepo: !!mk.git?.repo,
      };
      return res.json(out);
    }
    const cap = capOf();
    const domainNeeded = (await nameDomainsOf(project)).length > 1;
    const a = analyseInstructionText(raw, { domain, project, template: TEMPLATE, cap: cap ? cap.bytes : null, domainNeeded });
    // v4.10.1: `edited` = current, with the owner's own additions; `diff` is
    // the bounded word-level difference (added / missing runs), never the file.
    const okWord = a.edited ? 'edited' : 'current';
    const diffOf = a.blockDiff && (a.edited || !a.current) && !a.wrongProject ? { diff: a.blockDiff } : {};
    if (a.hasBlock && Number.isInteger(a.blockStart)) {
      // v4.17.1: `custom` = working-state words the app never wrote (the person's own): never a fix.
      const state = a.wrongProject ? 'wrong-project' : a.section === 'custom' ? 'custom' : a.domainMissing ? 'outdated' : (!a.current && a.updateReady) ? 'update-ready' : !a.current ? 'outdated' : (cap && a.blockPastCap) ? 'past-cap' : okWord;
      out.block = {
        start: a.blockStart, end: a.blockEnd, state, pill: state === 'current' || state === 'edited' || state === 'custom' ? 'ok' : state === 'update-ready' ? 'optional' : 'fix',
        ...(a.additions && a.additions.length && !a.current ? { additions: a.additions } : {}),
        ...(a.domainMissing ? { domainMissing: true } : {}),
        ...(a.updateReady ? { updateReady: true, knownBlock: a.knownBlock } : {}),
        namesProject: a.namesProject, startBytes: a.blockStartBytes, endBytes: a.blockEndBytes, ...diffOf,
      };
    } else if (a.hasBlock) {
      const ur = !a.wrongProject && !a.current && a.updateReady;
      out.block = { start: null, end: null, state: a.wrongProject ? 'wrong-project' : a.current ? okWord : ur ? 'update-ready' : 'outdated', pill: a.current && !a.wrongProject ? 'ok' : ur ? 'optional' : 'fix', namesProject: a.namesProject, ...diffOf };
    }
    if (cap) {
      // The char offset in `text` where the tool stops reading, or null when
      // the whole file fits.
      let at = null;
      if (st.size > cap.bytes) {
        const prefix = buf.subarray(0, cap.bytes).toString('utf8').replace(/�+$/, '');
        at = prefix.replace(/\r\n/g, '\n').length;
      }
      out.cap = { ...cap, at };
    }
    out.git = await inspectGitFile(realRepo, relName).then((g) => ({ committed: g.committed ?? null, pushed: g.pushed ?? null, gitRepo: !!g.repo }));
    res.json(out);
  } catch (err) {
    console.error('Setup file read error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/** A refusal code when `p` may not be a project's folder (audit F1), else null. */
export function folderPlaceRefusal(p) {
  const io = setupDefaultIO();
  let domainsDir = null;
  try { domainsDir = getDomainsDir(); } catch { domainsDir = null; }
  const homes = [...new Set([home(), installHome()].filter((h) => typeof h === 'string' && h))];
  if (!homes.length) return repoPlaceRefusal(p, { home: null, domainsDir, platform: process.platform, io });
  for (const h of homes) {
    const why = repoPlaceRefusal(p, { home: h, domainsDir, platform: process.platform, io });
    if (why) return why;
  }
  return null;
}

// ── PUT /projects/:domain/:project/repo ───────────────────────────────────
/**
 * v4.17.0 — re-check one project in the ONE needs-summary instance, waiting
 * at most 3 s (the answer is kept either way; the route never fails on it).
 * v4.22.0: a check that takes longer reads "Checking…" meanwhile, never the state from before the press.
 */
export async function refreshNeedsOf(domain, project) {
  try {
    const { sharedNeedsSummary } = await import('../brain/needs-summary.js');
    const p = sharedNeedsSummary().refresh(domain, project, { press: true }).catch(() => null);
    await Promise.race([p, new Promise((r) => { const t = setTimeout(r, 3000); if (t.unref) t.unref(); })]);
  } catch { /* the next run checks it */ }
}

// v4.21.0 (F1): "They're committed" — git is asked again for this project now (the ONE needs summary);
// the row goes only when git says so. Reads only; never commits.
router.post('/projects/:domain/:project/recheck', async (req, res) => {
  try {
    const ctx = await checkProject(req, res);
    if (!ctx) return;
    await refreshNeedsOf(ctx.domain, ctx.project);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.put('/projects/:domain/:project/repo', async (req, res) => {
  try {
    const ctx = await checkProject(req, res);
    if (!ctx) return;
    const raw = req.body && Object.hasOwn(req.body, 'path') ? req.body.path : undefined;
    if (raw === null || raw === '') {
      setProjectRepo(ctx.domain, ctx.project, null);
      await refreshNeedsOf(ctx.domain, ctx.project);
      return res.json({ ok: true, path: null });
    }
    if (typeof raw !== 'string' || !raw.trim()) {
      return res.status(400).json({ ok: false, reason: 'invalid_path', error: 'Send {"path": "/absolute/folder"} or {"path": null}.' });
    }
    let p = raw.trim();
    if (p.startsWith('~/')) p = path.join(home(), p.slice(2));
    if (!path.isAbsolute(p) || p.length > 1024 || p.includes('\0')) {
      return res.status(400).json({ ok: false, reason: 'invalid_path', error: 'The folder must be an absolute path, like /Users/you/code/ott.' });
    }
    p = path.resolve(p);
    let isDir = false;
    try { isDir = statSync(p).isDirectory(); } catch { isDir = false; }
    if (!isDir) {
      return res.status(409).json({ ok: false, reason: 'not_found', error: `There is no folder at ${tilde(p)} on this computer.` });
    }
    // Audit F1: the knowledge folder (or around/inside it), home, and a
    // harness's own settings folder are never a project's folder — the
    // installer writes CLAUDE.md / AGENTS.md and .curator-project there.
    const place = folderPlaceRefusal(p);
    if (place) {
      const w = setupReasonWords(place);
      return res.status(409).json({ ok: false, reason: place, error: w.simple, words: w });
    }
    // v4.21.0 (F7): another project here already uses this folder: said BEFORE it is recorded; the same folder chosen
    // again ({shared: true}) is the person's answer. (One folder, two projects: its .curator-project names one of them.)
    if (!(req.body && req.body.shared === true)) {
      const others = [];
      for (const [k, v] of Object.entries(getProjectRepos())) {
        if (k === `${ctx.domain}/${ctx.project}` || folderKey(v) !== folderKey(p)) continue;
        const [d, n] = k.split('/');
        if (await workingState.projectIsListed(d, n)) others.push(n);
      }
      if (others.length) {
        const who = others.length === 1 ? others[0] : others.slice(0, -1).join(', ') + ' and ' + others[others.length - 1];
        const simple = `${who} already ${others.length === 1 ? 'uses' : 'use'} this folder, and agents opened there work on the project its .curator-project names. Choose it again to use it for ${ctx.project} too.`;
        return res.status(409).json({ ok: false, reason: 'folder_in_use', usedBy: others, error: simple, words: { simple, pro: `${who}: same folder (folder_in_use). Send {path, shared: true} to record it anyway.` } });
      }
    }
    const saved = await chooseProjectFolder(ctx.domain, ctx.project, p);
    // v4.17.0: Setup's row and Home's count update at once, not after up to
    // 5 minutes (the ONE needs-summary instance re-checks this project).
    await refreshNeedsOf(ctx.domain, ctx.project);
    res.json({ ok: true, path: saved, display: tilde(saved) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PUT /tools ────────────────────────────────────────────────────────────
router.put('/tools', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  // v3.78.0 — a tool the user NAMES ("Custom tool…").
  if (Object.hasOwn(body, 'custom')) {
    const name = body.custom && typeof body.custom.name === 'string' ? body.custom.name.trim() : '';
    if (!SETUP_CUSTOM_TOOL_RE.test(name)) {
      return res.status(400).json({ ok: false, reason: 'invalid_name', error: 'An agent harness name is 1–40 characters: letters, digits, spaces, dot, underscore or hyphen.' });
    }
    const n = normaliseHarness(name);
    // A name that IS a known tool ("claude code", "DSH") joins the known list.
    if (n && adapterFor(n.id)) {
      const ids = setSetupTools([...getSetupTools(), n.id]);
      return res.json({ ok: true, ids, custom: getSetupCustomTools(), added: { id: n.id, known: true } });
    }
    const current = getSetupCustomTools();
    if (current.some((x) => normaliseHarness(x)?.id === n.id)) {
      return res.json({ ok: true, ids: getSetupTools(), custom: current, added: { id: n.id, known: false } });
    }
    if (current.length >= SETUP_CUSTOM_TOOLS_MAX) {
      return res.status(409).json({ ok: false, reason: 'too_many', error: `At most ${SETUP_CUSTOM_TOOLS_MAX} custom agent harnesses. Remove one first.` });
    }
    const custom = setSetupCustomTools([...current, n.label]);
    return res.json({ ok: true, ids: getSetupTools(), custom, added: { id: n.id, known: false } });
  }
  if (Object.hasOwn(body, 'removeCustom')) {
    const name = typeof body.removeCustom === 'string' ? body.removeCustom.trim() : '';
    const n = name ? normaliseHarness(name) : null;
    if (!n) return res.status(400).json({ ok: false, reason: 'invalid_name', error: 'Send {"removeCustom": "<name>"}.' });
    const custom = setSetupCustomTools(getSetupCustomTools().filter((x) => normaliseHarness(x)?.id !== n.id));
    return res.json({ ok: true, ids: getSetupTools(), custom });
  }
  const ids = Array.isArray(body.ids) ? body.ids : null;
  if (!ids || ids.some((x) => !adapterFor(x))) {
    return res.status(400).json({ ok: false, reason: 'invalid_tools', error: 'Send {"ids": [...]} with known agent harness ids.' });
  }
  res.json({ ok: true, ids: setSetupTools(ids) });
});

// ── POST /reveal ──────────────────────────────────────────────────────────
router.post('/reveal', (req, res) => {
  const p = req.body && typeof req.body.path === 'string' ? req.body.path : '';
  // ONLY a path a check has listed (a config file, a skill folder, a hook
  // file, an instruction file) or a folder the owner set as a repository.
  if (!p || !path.isAbsolute(p) || !revealable.has(p)) {
    return res.status(400).json({ ok: false, reason: 'not_listed', error: 'Only a file the Setup check listed can be revealed.' });
  }
  // v4.1.2 (audit W9): `open -R` is Finder's — macOS only, the rule
  // /api/mcp/reveal-config follows. Step 5 draws no Reveal elsewhere.
  if (setupPlatform() !== 'darwin') {
    return res.status(501).json({ ok: false, reason: 'unsupported', error: 'Showing a file in the file manager is only supported on macOS. The path is shown beside the file; open it from there.' });
  }
  const target = existsSync(p) ? p : path.dirname(p);
  revealer(target, (err) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true, revealed: target });
  });
});

/** Called by the project GET so a repository's own files are revealable too. */
export function __revealable() { return revealable; }

// ── GET /skills/:name.zip ─────────────────────────────────────────────────
router.get('/skills/:file', (req, res) => {
  const m = /^([a-z-]+)\.zip$/.exec(req.params.file || '');
  const name = m ? m[1] : null;
  if (!name || !SKILL_NAMES.includes(name)) {
    return res.status(404).json({ ok: false, reason: 'unknown_skill', error: `Skills: ${SKILL_NAMES.join(', ')}.` });
  }
  const dir = skillsDir();
  if (!dir || !existsSync(path.join(dir, name, 'SKILL.md'))) {
    return res.status(404).json({ ok: false, reason: 'not_shipped', error: 'This install carries no copy of the skills.' });
  }
  // One writer on every system (v4.20.0, F32): macOS's `ditto` put a hidden `._` file beside each
  // file of the skill into the zip.
  let buf;
  try { buf = zipFolder(path.join(dir, name)); } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.zip"`);
  return res.end(buf);
});

export default router;
