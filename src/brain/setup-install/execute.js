/**
 * Setup installer — THE EXECUTOR, the run log and Undo (contract §3.5).
 *
 *   applySetup(input, ctx, {expectBasis})   lock → re-plan FROM DISK → any
 *       item whose basis moved since the preview is refused `config_changed`
 *       → execute → one run row → unlock. This is what "Connect ‹harness›"
 *       calls with the preview's basis (the route's token binds it).
 *   executeSetup(plan, ctx)                 the same, for a plan in hand
 *       (each writer re-checks its own compare-and-swap anyway).
 *   planUndo(runId, ctx)                    the preview of putting a run back:
 *       ALL-OR-NOTHING — if any item cannot be put back (`changed_since`,
 *       `backup_missing`, `undo_manual` …) nothing is offered.
 *   executeUndo(runId, ctx, {expectBasis})  lock → re-plan the undo → execute
 *       in reverse order → one undo row.
 *   listRuns / pruneSetupBackups            from runs.js.
 *
 * Every write, the undo's included, takes its backup first (into the run's
 * own folder) and is compare-and-swap. One apply or undo at a time across
 * processes (lock.js): the app's route and `my-curator setup` share it.
 */
import path from 'node:path';
import { getSetupBackupsDir, getSetupLockPath, getSetupRunsPath } from '../paths.js';
import { ABSENT, P, RUN_ID_RE, UNDO_DAYS, defaultIO, isUnderHome, newRunId, readExact, removeCreatedFile, replaceFile, symlinkOnPath } from './common.js';
import { acquireLock } from './lock.js';
// v4.17.1 (review M4): every run and Undo ends a write epoch, so no kept git
// reading from before it is served after it (git-limit.js memo()).
import { noteWrite } from '../git-limit.js';
import { PUT_BACK, findRun, pruneSetupBackups, readRuns, removeRun, runDirFor, writeRun } from './runs.js';
import { planSetup, planRemove, defaultLocations, labelOf } from './plan.js';
import { execJsonMerge, execJsonRemove } from './json-merge.js';
import { execTomlAppend, execTomlCut } from './toml-append.js';
import { execVendor, execVendorRemove, commandLine, entryFingerprint, readVendorEntry, runVendor, vendorEnv, vetBinary, vendorFor, vendorEntryMatches, withPathDirs, appNodeDir } from './vendor-cli.js';
import { execSkillCopy, listTree, removeTree, replaceTree, treeHash } from './skills-copy.js';
import { execMarker, execSection } from './section-write.js';
import { execExclude } from './exclude-write.js';
import { remoteOnlyNames, WRITABLE_FILES } from './instructions-scan.js';
import { execExtension, planExtension, EXTENSION_UNDO_WORDS } from './mcpb.js';
import { execOpenCode } from './opencode-write.js';
import { harnessSees } from './seen.js';
import { reasonWords, osWord, partialUndoWords } from './words.js';

const DAY = 24 * 60 * 60 * 1000;

function ctxDefaults(raw = {}) {
  // A key passed as `undefined` never overrides a default.
  const ctx = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined));
  return {
    io: ctx.io || defaultIO(),
    runsFile: ctx.runsFile || getSetupRunsPath(),
    backupsDir: ctx.backupsDir || getSetupBackupsDir(),
    lockFile: ctx.lockFile || getSetupLockPath(),
    now: ctx.now || (() => new Date()),
    ...ctx,
  };
}

// v4.18.0 (P8b): 'remove' is a write too (only planRemove plans it).
const WRITES = new Set(['add', 'update', 'remove']);

/** Carry out one item. Never throws. */
async function runItem(item, c, slot) {
  if (item.action === 'refuse') return { outcome: 'refused', reason: item.reason };
  // v4.17.1 (A11): a part waiting for the project's folder is neither done nor refused.
  if (item.action === 'wait') return { outcome: 'waiting', reason: item.reason || null };
  if (!WRITES.has(item.action)) return { outcome: 'unchanged' };
  const x = { io: c.io, platform: c.platform, home: c.home, runDir: c.runDir, slot, launch: c.launch, exec: c.exec, vendorEnv: c.vendorEnv, vendorTimeoutMs: c.vendorTimeoutMs, git: c.git, createdInRun: c.createdInRun, now: c.now, version: c.version };
  // Every home-level target must still sit under home (rule 1), checked again here.
  if (item.part === 'mcp' || item.part === 'skills') {
    if (!isUnderHome(c.home, item.file, c.platform)) return { outcome: 'refused', reason: 'outside_home' };
    // Audit F4: and no link (or junction) on the way from home, checked again here.
    if (symlinkOnPath(c.home, item.file, c.io, c.platform)) return { outcome: 'refused', reason: 'symlink' };
  }
  try {
    switch (item.method) {
      case 'json-merge': return execJsonMerge(item, x);
      // v4.17.1 (A1): OpenCode is written directly, never through its vendor command.
      case 'opencode-merge': return execOpenCode(item, x);
      case 'toml-append': return execTomlAppend(item, x);
      case 'vendor-cli': return await execVendor(item, x);
      case 'dir-copy': return execSkillCopy(item, x);
      case 'section-write': return item.part === 'marker' ? execMarker(item, x) : execSection(item, x);
      // v4.17.0: "Keep it on this computer only" (exclude-write.js) and the Claude app extension (mcpb.js).
      case 'exclude-append': return await execExclude(item, x);
      case 'mcpb-build': return execExtension(item._plan, { io: c.io, runDir: c.runDir, slot, now: c.now, version: c.version });
      // v4.18.0 (P8b): Remove from this computer — the same writers, in reverse.
      case 'vendor-remove': return await execVendorRemove(item, x);
      case 'json-remove': return execJsonRemove(item, x);
      case 'toml-cut': return execTomlCut(item, x);
      case 'dir-remove': return removeTree(item, item.basis, x);
      default: return { outcome: 'refused', reason: 'no_writer' };
    }
  } catch {
    return { outcome: 'refused', reason: 'write_failed' };
  }
}

const harnessLabel = (h) => labelOf(h);

/** The result row for one item (content-free; paths are the person's own files). */
function resultRow(item, r, c) {
  let words;
  if (r.outcome !== 'refused') words = item.words;
  else {
    // Audit F2: Claude Code's ~/.claude.json is never put back by file, so a
    // failed update there says the one command that adds the entry again.
    let code = r.reason;
    let cmd = null;
    if ((code === 'cli_partial' || code === 'cli_changed') && item.harness === 'claude-code') {
      code = `${code}_manual`;
      const add = Array.isArray(item._argvs) && item._argvs.length ? item._argvs[item._argvs.length - 1] : null;
      cmd = add ? commandLine('claude', add, c.platform) : null;
    }
    words = reasonWords(code, { harness: harnessLabel(item.harness), file: item.display || item.harness, os: osWord(c.platform), keys: item.dropped || null, cmd });
  }
  return {
    id: item.id,
    part: item.part,
    method: item.method,
    action: item.action,
    harness: item.harness,
    harnesses: item.harnesses || [item.harness],
    outcome: r.outcome,
    reason: r.reason || null,
    detail: r.detail || null,
    basis: item.basis === undefined ? null : item.basis,
    file: item.file || null,
    display: item.display || null,
    shaBefore: r.shaBefore === undefined ? null : r.shaBefore,
    shaAfter: r.shaAfter === undefined ? null : r.shaAfter,
    entryAfter: r.entryAfter || null,
    backup: r.backup || null,
    // v4.18.0 (P8b): the removed entry, kept 0600 in the run's folder for Undo's re-add (never its values here).
    ...(r.entryCopy ? { entryCopy: r.entryCopy } : {}),
    appended: item.method === 'toml-append' && (r.outcome === 'written' || r.outcome === 'created')
      ? { offset: item._oldLength, length: item._append.length } : null,
    argvs: r.argvs || item._argvs || null,
    ...(item.leadTo ? { leadTo: item.leadTo } : {}),
    words,
  };
}

/** An item before it ran, as its run row holds it (audit F6). */
function pendingRow(item) {
  return {
    id: item.id, part: item.part, method: item.method, action: item.action, harness: item.harness,
    harnesses: item.harnesses || [item.harness], outcome: WRITES.has(item.action) ? 'pending' : (item.action === 'refuse' ? 'refused' : item.action === 'wait' ? 'waiting' : 'unchanged'),
    reason: item.action === 'refuse' || item.action === 'wait' ? (item.reason || null) : null, file: item.file || null, display: item.display || null,
    basis: item.basis === undefined ? null : item.basis, shaBefore: null, shaAfter: null, entryAfter: null, backup: null,
    appended: null, argvs: item._argvs || null, words: item.words,
  };
}

async function runItems(items, c, meta) {
  const runId = newRunId(c.now());
  const runDir = runDirFor(runId, c.backupsDir);
  // v4.17.0: the instruction files this run CREATES (exclude-write.js lists only those).
  const cc = { ...c, runDir, createdInRun: new Set() };
  const results = items.map(pendingRow);
  const startedAt = c.now().toISOString();
  const row = (state, at) => ({ v: 1, runId, at, ...meta, platform: c.platform, state, items: results });
  const log = (state, at = startedAt) => { try { writeRun(row(state, at), c.runsFile); return true; } catch { return false; } };
  // Audit F6: the run is on the list BEFORE its first change, so a quit or a
  // crash mid-run leaves a row Undo can read. No row → no change at all.
  const anyWrite = items.some((it) => WRITES.has(it.action));
  if (anyWrite && !log('in-progress')) {
    const refused = items.map((item) => resultRow(item, WRITES.has(item.action) ? { outcome: 'refused', reason: 'record_failed' } : (item.action === 'refuse' ? { outcome: 'refused', reason: item.reason } : { outcome: 'unchanged' }), c));
    return { runId: null, results: refused, writtenAt: c.now().toISOString(), recorded: false };
  }
  let slot = 0;
  for (let k = 0; k < items.length; k++) {
    const item = items[k];
    slot++;
    if (WRITES.has(item.action)) {
      results[k] = { ...results[k], outcome: 'started' };
      log('in-progress');
    }
    const r = await runItem(item, cc, slot);
    if (r && r.outcome === 'created' && (item.part === 'instructions' || item.part === 'marker') && item.fileName) cc.createdInRun.add(item.fileName);
    results[k] = resultRow(item, r, c);
    // (Its outcome reaches the log with the next item's 'started', or the end's 'done'.)
  }
  // v4.17.1 (A2): ONE check, for a created, changed or unchanged entry alike —
  // does the harness itself see My Curator now? Never "done" otherwise.
  await markSeen(items, results, cc);
  const wrote = results.some((r) => r.outcome === 'written' || r.outcome === 'created' || r.outcome === 'removed' || r.backup);
  const writtenAt = c.now().toISOString();
  let recorded = false;
  if (wrote) recorded = log('done', writtenAt);
  else if (anyWrite) { try { removeRun(runId, meta.kind || 'apply', c.runsFile); } catch { /* an empty in-progress row reads as nothing to undo */ } }
  pruneOld(c);
  return { runId: wrote ? runId : null, results, writtenAt, recorded };
}

/**
 * Each harness's MCP row gets `seen` (true | false | null) and `seenBy`
 * ('harness' | 'file'). A write the harness does not see keeps its outcome (so
 * Undo can put it back) and says `not_seen` instead of the change's words.
 */
async function markSeen(items, results, c) {
  if (!c.launch) return;
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    const r = results[k];
    if (it.part !== 'mcp' || it.stray || it.method === 'manual' || typeof it.file !== 'string') continue;
    if (!['written', 'created', 'unchanged'].includes(r.outcome)) continue;
    let s;
    try {
      s = await harnessSees(it.harness, { file: it.file, launch: c.launch, io: c.io, platform: c.platform, home: c.home, bins: c.seenBins || {}, versions: c.seenVersions || {}, exec: c.seenExec || c.exec, timeoutMs: c.seenTimeoutMs });
    } catch { s = { seen: null, by: null }; }
    results[k] = { ...r, seen: s.seen, seenBy: s.by };
    if (s.seen === false) {
      results[k].reason = 'not_seen';
      results[k].words = reasonWords('not_seen', { harness: harnessLabel(it.harness), file: it.display || harnessLabel(it.harness), os: osWord(c.platform) });
    }
  }
}

/** Audit F3: copies older than 30 days (+1) go, after every run and undo. Never throws. */
function pruneOld(c) {
  try { pruneSetupBackups({ backupsDir: c.backupsDir, now: c.now().getTime() }); } catch { /* next time */ }
}

/** The input's own `onRemote` plus git's answer now (never throws; no repository → as given). */
async function remoteFactsFor(input, c) {
  const given = Array.isArray(input.onRemote) ? input.onRemote : [];
  const wants = !Array.isArray(input.parts) || input.parts.includes('instructions');
  if (!wants || typeof input.repo !== 'string' || !input.domain || !input.project) return given;
  const now = await remoteOnlyNames(input.repo, ['.curator-project', ...WRITABLE_FILES], { io: input.io || c.io, platform: c.platform, ...(c.git ? { git: c.git } : {}) }).catch(() => []);
  return [...new Set([...given, ...now])];
}

/** The harness CLIs `seen.js` may ask (the ones this computer's detection found). */
export function seenFrom(input) {
  const byBin = input && input.clis && input.clis.byBin ? input.clis.byBin : {};
  const cap = input && input.capability ? input.capability : {};
  const bins = {};
  const versions = {};
  if (cap.codex && cap.codex.chosen) { bins.codex = cap.codex.chosen; versions.codex = cap.codex.version || null; } else if (byBin.codex) bins.codex = byBin.codex;
  if (cap.opencode && cap.opencode.chosen) { bins.opencode = cap.opencode.chosen; versions.opencode = cap.opencode.version || null; } else if (byBin.opencode) {
    bins.opencode = byBin.opencode;
    const t = cap.opencode && Array.isArray(cap.opencode.tried) ? cap.opencode.tried.find((x) => x.bin === byBin.opencode) : null;
    versions.opencode = t ? t.version : null;
  }
  return { seenBins: bins, seenVersions: versions };
}

/**
 * Apply the plan for `input` (see planSetup) under the cross-process lock,
 * re-planned from disk. `expectBasis` is the preview's `basis` map: an item
 * whose basis moved is refused `config_changed`.
 */
export async function applySetup(input, ctx = {}, { expectBasis = null } = {}) {
  const c = ctxDefaults({ ...seenFrom(input), ...ctx, platform: input.platform, home: input.home, launch: input.launch });
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    // Audit I F-3: re-read, under the lock, which of the repository files the
    // remote already has, so no door can create a second copy here.
    const onRemote = await remoteFactsFor(input, c);
    const plan = planSetup({ ...input, io: input.io || c.io, ...(onRemote.length ? { onRemote } : {}) });
    const items = plan.items.map((it) => {
      if (expectBasis && Object.hasOwn(expectBasis, it.id) && expectBasis[it.id] !== it.basis && WRITES.has(it.action)) {
        return { ...it, action: 'refuse', reason: 'config_changed' };
      }
      if (expectBasis && !Object.hasOwn(expectBasis, it.id) && WRITES.has(it.action)) {
        // A change the person was never shown is never made.
        return { ...it, action: 'refuse', reason: 'config_changed' };
      }
      return it;
    });
    // v4.17.0: a plan of the project's instruction files alone is its own run kind.
    const kind = Array.isArray(input.parts) && input.parts.length === 1 && input.parts[0] === 'instructions' ? 'instructions' : 'apply';
    // v4.26.0: a press made by a start says which one, so Finish never counts a press of the person's as its own.
    const own = typeof c.startRun === 'string' ? { startRun: c.startRun } : {};
    const out = await runItems(items, c, { kind, harnesses: plan.harnesses, role: plan.role, domain: plan.domain, project: plan.project, ...own });
    return { ok: true, ...out, restart: plan.restart };
  } finally { lock.release(); noteWrite(); }
}

/**
 * v4.17.1 (owner decision R4/A30) — ONE run over items planned elsewhere (the
 * one-press instruction-file update over every project, routes/
 * setup-instructions-all.js): under the lock, `planFn()` re-plans FROM DISK
 * and returns the items; then the same executor, backups and run row as any
 * apply — ONE run id, ONE Undo (`planUndo`). `meta.kind` defaults to
 * 'instructions'.
 */
export async function applyItems(planFn, ctx = {}, meta = {}) {
  const c = ctxDefaults(ctx);
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const items = await planFn();
    if (!Array.isArray(items)) return { ok: false, reason: 'plan_changed' };
    const out = await runItems(items, c, { kind: 'instructions', harnesses: [], role: 'build', domain: null, project: null, ...meta });
    return { ok: true, ...out };
  } finally { lock.release(); noteWrite(); }
}

/**
 * v4.18.0 (P8b): REMOVE FROM THIS COMPUTER, as ONE run (`kind: 'remove'`):
 * lock → re-plan FROM DISK (planRemove) → any item whose basis moved since
 * the preview, or that the preview never showed, is refused `config_changed`
 * → the same executor, backups and run row as Connect → ONE Undo.
 */
export async function applyRemove(input, ctx = {}, { expectBasis = null } = {}) {
  const c = ctxDefaults({ ...ctx, platform: input.platform, home: input.home, launch: undefined });
  delete c.launch;
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const plan = planRemove({ ...input, io: input.io || c.io });
    const items = plan.items.map((it) => {
      if (!WRITES.has(it.action)) return it;
      if (!expectBasis || !Object.hasOwn(expectBasis, it.id) || expectBasis[it.id] !== it.basis) return { ...it, action: 'refuse', reason: 'config_changed' };
      return it;
    });
    const out = await runItems(items, c, { kind: 'remove', harnesses: [plan.harness], role: null, domain: null, project: null });
    return { ok: true, ...out };
  } finally { lock.release(); noteWrite(); }
}

/**
 * v4.17.0 (contract §3.5.5): make the Claude app extension file, as ONE run
 * (`kind: 'extension'`) under the lock, re-planned from disk; `expectBasis`
 * is the preview's basis of our own previous file (compare-and-swap).
 * input: {version, domainsPath, serverPath?, dir?}
 */
export async function applyExtension(input, ctx = {}, { expectBasis } = {}) {
  const c = ctxDefaults({ ...ctx, platform: process.platform, version: input.version });
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const p = planExtension({ ...input, io: c.io });
    if (!p.ok) return { ok: false, reason: p.reason };
    const moved = expectBasis !== undefined && expectBasis !== p.basis;
    const item = {
      id: 'extension', part: 'extension', method: 'mcpb-build', harness: 'claude-desktop', harnesses: ['claude-desktop'],
      action: moved ? 'refuse' : (p.exists ? 'update' : 'add'), reason: moved ? 'config_changed' : undefined,
      basis: p.basis, file: p.file, display: 'my-curator.mcpb',
      words: { simple: 'Make the Claude app extension for this computer (My Curator)', pro: `${p.file} — my-curator.mcpb → ${p.serverPath} --domains-path ${p.domainsPath}` },
      _plan: p,
    };
    const out = await runItems([item], c, { kind: 'extension', harnesses: ['claude-desktop'], role: 'knowledge', domain: null, project: null });
    return { ok: true, ...out, file: p.file, plan: p };
  } finally { lock.release(); noteWrite(); }
}

/** Execute a plan in hand (the lock is taken here). */
export async function executeSetup(plan, ctx = {}) {
  const c = ctxDefaults({ platform: plan.platform, home: plan._ctx && plan._ctx.home, launch: plan._ctx && plan._ctx.launch, ...ctx });
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const out = await runItems(plan.items, c, { kind: 'apply', harnesses: plan.harnesses, role: plan.role, domain: plan.domain, project: plan.project });
    return { ok: true, ...out, restart: plan.restart };
  } finally { lock.release(); noteWrite(); }
}

// ─────────────────────────────────────────────────────────────────────────
// Undo
// ─────────────────────────────────────────────────────────────────────────

const inside = (dir, p) => {
  const r = path.resolve(p);
  const d = path.resolve(dir);
  return r.startsWith(d + path.sep);
};

/**
 * The undo of one run, as a plan: `{ok, runId, items, refusals, basis}`.
 * ALL-OR-NOTHING: `ok` only when every changed item can be put back.
 * ctx: {platform, home, env?, clis?, locations?, io?, runsFile?, backupsDir?, now?}
 */
export function planUndo(runId, ctx = {}) {
  const c = ctxDefaults(ctx);
  const refuse = (reason) => ({ ok: false, runId, reason, items: [], refusals: [{ id: 'run', reason, words: reasonWords(reason) }], basis: {} });
  if (!RUN_ID_RE.test(String(runId))) return refuse('run_not_found');
  const run = findRun(runId, c.runsFile);
  if (!run) return refuse('run_not_found');
  if (c.now().getTime() - Date.parse(run.at) > UNDO_DAYS * DAY) return refuse('undo_expired');
  const { rows } = readRuns(c.runsFile);
  if (rows.some((r) => r.kind === 'undo' && r.undoes === runId && r.complete === true)) return refuse('already_undone');
  const platform = run.platform || c.platform;
  const runDir = runDirFor(runId, c.backupsDir);
  const items = [];
  // Audit F7: what an earlier undo of this run that STOPPED part way already
  // put back. Such an item is skipped when it still reads as it was before the
  // run, so the rest can be undone (a second undo is no longer refused forever).
  const putBack = new Set();
  for (const r of rows) {
    if (r.kind !== 'undo' || r.undoes !== runId || r.complete === true) continue;
    for (const x of r.items || []) if (x && PUT_BACK.has(x.outcome)) putBack.add(x.id);
  }
  let skippedBack = 0;
  const skipped = [];
  // Audit F6: a run interrupted mid-way (a quit, a crash) has items that never
  // started (nothing to put back) and at most one that was in flight.
  const interrupted = run.state === 'in-progress';
  for (const it of run.items || []) {
    if (!interrupted || it.outcome !== 'started') continue;
    if (readsAs(it, it.basis, c, platform)) continue;
    items.push({ id: it.id, part: it.part, method: it.method, harness: it.harness, file: it.file, display: it.display, action: 'refuse', reason: 'run_interrupted',
      words: reasonWords('run_interrupted', { harness: labelOf(it.harness), file: it.display || labelOf(it.harness), os: osWord(platform) }) });
  }
  // Audit F2: a vendor command that FAILED after changing the file
  // (`cli_partial`, `cli_changed`) is a change too, put back by its copy.
  const failedChange = (it) => it.outcome === 'refused' && it.method === 'vendor-cli' && (it.reason === 'cli_partial' || it.reason === 'cli_changed');
  const changed = (run.items || []).filter((it) => it.outcome === 'written' || it.outcome === 'created' || failedChange(it)
    // v4.18.0 (P8b): a Remove's entry (vendor) and skill folders.
    || (it.outcome === 'removed' && (it.method === 'vendor-remove' || it.method === 'dir-remove')));
  for (const it of [...changed].reverse()) {
    if (putBack.has(it.id)) {
      // Audit 2, N3: an item an earlier undo already put back is no longer ours to touch,
      // whether it still reads as before the run or the person has edited it since.
      const vend = it.method === 'vendor-cli' || it.method === 'vendor-remove';
      const before = vend && it.basis !== undefined && it.basis !== null ? it.basis : it.shaBefore;
      const after = vend && it.entryAfter ? it.entryAfter : it.shaAfter;
      if (readsAs(it, before, c, platform) || !readsAs(it, after, c, platform)) {
        skippedBack++;
        skipped.push({ id: it.id, display: it.display || labelOf(it.harness) });
        continue;
      }
    }
    const u = { id: it.id, part: it.part, method: it.method, harness: it.harness, file: it.file, display: it.display, of: it };
    const no = (reason) => items.push({ ...u, action: 'refuse', reason, words: reasonWords(reason, { harness: labelOf(it.harness), file: it.display || labelOf(it.harness), os: osWord(platform) }) });
    if (typeof it.file !== 'string' || !P(platform, it.file).isAbsolute(it.file)) { no('run_not_found'); continue; }
    if ((it.part === 'mcp' || it.part === 'skills') && !isUnderHome(c.home, it.file, platform)) { no('outside_home'); continue; }
    if (it.backup && !inside(runDir, it.backup)) { no('backup_missing'); continue; }

    // v4.18.0 (P8b): a Remove by the vendor's own command — Undo re-adds the
    // EXACT removed values (kept 0600 in this run's folder) with the vendor's
    // own add, only while no my-curator entry is there again.
    if (it.method === 'vendor-remove') {
      const cur = readVendorEntry(it.harness, it.file, { io: c.io, platform });
      if (cur.state === 'cant-read') { no(cur.reason || 'unopenable'); continue; }
      if (cur.entry !== undefined) { no('changed_since'); continue; }
      if (!it.entryCopy || !inside(runDir, it.entryCopy)) { no('backup_missing'); continue; }
      const b = readExact(it.entryCopy, c.io, { maxBytes: 1024 * 1024 });
      if (b.state !== 'ok') { no('backup_missing'); continue; }
      let entry;
      try { entry = JSON.parse(b.bytes.toString('utf8')); } catch { entry = null; }
      if (!entry || entryFingerprint(entry) !== it.basis) { no('backup_mismatch'); continue; }
      const loc = c.locations === undefined ? defaultLocations() : c.locations;
      const add = loc && typeof loc.vendorAddArgv === 'function'
        ? loc.vendorAddArgv(it.harness, { name: 'my-curator', command: entry.command, args: Array.isArray(entry.args) ? entry.args : [], env: entry.env && Object.keys(entry.env).length ? entry.env : null, platform })
        : null;
      const v = vendorFor(it.harness);
      const bin = c.clis && c.clis.byBin && v ? c.clis.byBin[v.bin] : null;
      const vet = vetBinary(bin, { platform, io: c.io });
      if (!add || !add.ok || !vet.ok) { no('undo_manual'); continue; }
      items.push({ ...u, action: 'vendor-add', basis: ABSENT, _bin: vet.bin, _argv: [...add.argv], _entry: entry,
        words: { simple: `Put My Curator back in ${labelOf(it.harness)}'s settings`, pro: `${it.display}: ${commandLine(v.bin, add.argv, platform)}` } });
      continue;
    }
    if (it.method === 'dir-remove') {
      const cur = listTree(it.file, c.io, P(platform, c.home));
      if (cur.state === 'cant-read') { no(cur.reason); continue; }
      if (cur.state !== 'missing') { no('changed_since'); continue; }
      const back = it.backup ? listTree(it.backup, c.io) : { state: 'missing' };
      if (back.state !== 'ok') { no('backup_missing'); continue; }
      if (treeHash(back) !== it.shaBefore) { no('backup_mismatch'); continue; }
      items.push({ ...u, method: 'dir-copy', action: 'restore', basis: ABSENT, _files: back.files, words: { simple: `Put back the ${path.basename(it.file)} skill`, pro: `${it.display}: restore from the copy` } });
      continue;
    }

    if (it.method === 'vendor-cli') {
      const cur = readVendorEntry(it.harness, it.file, { io: c.io, platform });
      if (cur.state === 'cant-read') { no(cur.reason || 'unopenable'); continue; }
      if (entryFingerprint(cur.entry) !== it.entryAfter) { no('changed_since'); continue; }
      if (failedChange(it)) {
        // Only the verified file goes back, by compare-and-swap; never Claude
        // Code's live ~/.claude.json (its words gave the command to re-add).
        if (it.harness === 'claude-code') { no('undo_manual'); continue; }
        if (cur.sha !== it.shaAfter) { no('changed_since'); continue; }
        // falls through to the file restore below
      } else if (it.action === 'add') {
        const loc = c.locations === undefined ? defaultLocations() : c.locations;
        const rm = loc && typeof loc.vendorRemoveArgv === 'function' ? loc.vendorRemoveArgv(it.harness, { name: 'my-curator' }) : null;
        const v = vendorFor(it.harness);
        const bin = c.clis && c.clis.byBin && v ? c.clis.byBin[v.bin] : null;
        const vet = vetBinary(bin, { platform, io: c.io });
        // Contract §3.5: where the vendor's remove is UNVERIFIED but the write was
        // ours and the file is byte-unchanged since it, the verified file itself
        // goes back (the copy taken first, or removal of the file the vendor made)
        // by the same compare-and-swap as any file undo. Never Claude Code's
        // ~/.claude.json (the vendor's live state); never when the file moved.
        const unverifiedRemove = !!rm && !rm.ok && rm.refusal === 'cli_remove_unverified' && it.harness !== 'claude-code';
        if (unverifiedRemove && cur.sha !== it.shaAfter) { no('changed_since'); continue; }
        const fileUndo = unverifiedRemove && cur.sha === it.shaAfter;
        if (!fileUndo) {
          if (!rm || !rm.ok || !vet.ok) { no('undo_manual'); continue; }
          items.push({ ...u, action: 'vendor-remove', basis: it.entryAfter, _bin: vet.bin, _argv: [...rm.argv], words: { simple: `Remove My Curator from ${labelOf(it.harness)}'s settings`, pro: `${it.display}: ${v.bin} ${rm.argv.join(' ')}` } });
          continue;
        }
        // falls through to the file restore below
      } else if (it.harness === 'claude-code' || !it.backup || cur.sha !== it.shaAfter) {
        // An update by the vendor: the previous entry can come back only as the
        // whole file, and never for Claude Code's live ~/.claude.json.
        no('undo_manual'); continue;
      }
    }

    if (it.method === 'dir-copy') {
      const cur = listTree(it.file, c.io, P(platform, c.home));
      if (cur.state === 'cant-read') { no(cur.reason); continue; }
      if (treeHash(cur) !== it.shaAfter) { no('changed_since'); continue; }
      if (it.shaBefore === ABSENT) { items.push({ ...u, action: 'remove', basis: it.shaAfter, words: { simple: `Remove the ${path.basename(it.file)} skill The Curator added`, pro: `${it.display}: remove` } }); continue; }
      const back = it.backup ? listTree(it.backup, c.io) : { state: 'missing' };
      if (back.state !== 'ok') { no('backup_missing'); continue; }
      if (treeHash(back) !== it.shaBefore) { no('backup_mismatch'); continue; }
      items.push({ ...u, action: 'restore', basis: it.shaAfter, _files: back.files, words: { simple: `Put back your earlier copy of the ${path.basename(it.file)} skill`, pro: `${it.display}: restore from the copy` } });
      continue;
    }

    // A file: json-merge, toml-append, section-write (and a vendor update).
    const cur = readExact(it.file, c.io, { platform, maxBytes: 64 * 1024 * 1024 });
    if (cur.state === 'cant-read') { no(cur.reason || 'unopenable'); continue; }
    if (cur.sha !== it.shaAfter) { no('changed_since'); continue; }
    if (it.shaBefore === ABSENT || it.shaBefore === null) {
      items.push({ ...u, action: 'remove', basis: it.shaAfter, words: it.part === 'extension' ? { ...EXTENSION_UNDO_WORDS } : { simple: `Remove ${it.display}, which The Curator created`, pro: `${it.display}: remove (created by run ${runId})` } });
      continue;
    }
    const b = it.backup ? readExact(it.backup, c.io, { maxBytes: 64 * 1024 * 1024 }) : { state: 'missing' };
    if (b.state !== 'ok') { no('backup_missing'); continue; }
    if (b.sha !== it.shaBefore) { no('backup_mismatch'); continue; }
    items.push({ ...u, action: 'restore', basis: it.shaAfter, _bytes: b.bytes, words: { simple: `Put back ${it.display} as it was`, pro: `${it.display}: restore the copy taken before run ${runId}` } });
  }
  const refusals = items.filter((x) => x.action === 'refuse');
  return {
    ok: refusals.length === 0 && items.length > 0,
    runId,
    reason: refusals.length ? refusals[0].reason : (items.length ? null : skippedBack ? 'already_undone' : (interrupted ? 'nothing_to_undo' : 'run_not_found')),
    items,
    refusals,
    skipped,
    basis: Object.fromEntries(items.map((x) => [x.id, x.basis || null])),
  };
}

/**
 * Does the item's target read, right now, as `want` (a sha, a tree hash, an
 * entry fingerprint, or 'absent')? Read only; a target that cannot be read
 * answers false.
 */
function readsAs(it, want, c, platform) {
  if (typeof it.file !== 'string' || want === undefined || want === null) return false;
  try {
    if (it.method === 'vendor-cli' || it.method === 'vendor-remove') {
      const cur = readVendorEntry(it.harness, it.file, { io: c.io, platform });
      if (cur.state === 'cant-read') return false;
      return entryFingerprint(cur.entry) === want || cur.sha === want || (it.shaBefore && cur.sha === it.shaBefore);
    }
    if (it.method === 'dir-copy' || it.method === 'dir-remove') {
      const t = listTree(it.file, c.io, P(platform, c.home));
      if (want === ABSENT) return t.state === 'missing';
      return t.state === 'ok' && treeHash(t) === want;
    }
    const cur = readExact(it.file, c.io, { platform, maxBytes: 64 * 1024 * 1024 });
    if (want === ABSENT) return cur.state === 'missing';
    return cur.state === 'ok' && cur.sha === want;
  } catch { return false; }
}

/** Put one run back, all-or-nothing, under the lock. */
export async function executeUndo(runId, ctx = {}, { expectBasis = null } = {}) {
  const c = ctxDefaults(ctx);
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const plan = planUndo(runId, c);
    if (!plan.ok) return { ok: false, reason: plan.reason, refusals: plan.refusals, results: [] };
    if (expectBasis) {
      const moved = plan.items.find((x) => expectBasis[x.id] !== x.basis);
      if (moved) return { ok: false, reason: 'config_changed', results: [] };
    }
    const run = findRun(runId, c.runsFile);
    const platform = run.platform || c.platform;
    const undoId = newRunId(c.now());
    const runDir = runDirFor(undoId, c.backupsDir);
    const x = { io: c.io, platform, home: c.home, runDir };
    const results = [];
    let slot = 0;
    let complete = true;
    const at0 = c.now().toISOString();
    // Audit F6/F7: the undo is on the list before its first change and after each one.
    const log = (state, at = at0) => { try { writeRun({ v: 1, runId: undoId, at, kind: 'undo', undoes: runId, state, complete: state === 'done' ? complete : false, platform, items: results }, c.runsFile); return true; } catch { return false; } };
    if (!log('in-progress')) return { ok: false, reason: 'record_failed', results: [] };
    for (const u of plan.items) {
      slot++;
      let r;
      try {
        if (u.action === 'vendor-add') {
          // v4.18.0 (P8b): Undo of a Remove — the vendor's own add with the kept values.
          const env = withPathDirs(c.vendorEnv || vendorEnv(c.home, platform), [appNodeDir(), path.dirname(u._bin)], platform);
          const before = readVendorEntry(u.harness, u.file, { io: c.io, platform });
          if (before.state === 'cant-read') r = { outcome: 'refused', reason: before.reason || 'unopenable' };
          else if (before.entry !== undefined) r = { outcome: 'refused', reason: 'changed_since' };
          else {
            const rr = await runVendor(u._bin, u._argv, { env, exec: c.exec, timeoutMs: c.vendorTimeoutMs });
            const after = readVendorEntry(u.harness, u.file, { io: c.io, platform });
            const e = u._entry || {};
            const ok = rr.code === 0 && after.state === 'ok' && vendorEntryMatches(u.harness, after.entry, { command: e.command, args: Array.isArray(e.args) ? e.args : [], env: e.env && Object.keys(e.env).length ? e.env : null });
            r = ok ? { outcome: 'restored', shaAfter: after.sha } : { outcome: 'refused', reason: rr.timedOut ? 'cli_timeout' : rr.code !== 0 ? 'cli_failed' : 'cli_unverified_result' };
          }
        } else if (u.action === 'vendor-remove') {
          const env = withPathDirs(c.vendorEnv || vendorEnv(c.home, platform), [appNodeDir(), path.dirname(u._bin)], platform);
          const before = readVendorEntry(u.harness, u.file, { io: c.io, platform });
          if (entryFingerprint(before.entry) !== u.basis) r = { outcome: 'refused', reason: 'changed_since' };
          else {
            const rr = await runVendor(u._bin, u._argv, { env, exec: c.exec, timeoutMs: c.vendorTimeoutMs });
            const after = readVendorEntry(u.harness, u.file, { io: c.io, platform });
            r = rr.code === 0 && after.state !== 'cant-read' && after.entry === undefined
              ? { outcome: 'removed', shaAfter: after.sha }
              : { outcome: 'refused', reason: rr.timedOut ? 'cli_timeout' : rr.code !== 0 ? 'cli_failed' : 'cli_unverified_result' };
          }
        } else if (u.method === 'dir-copy') {
          r = u.action === 'remove'
            ? removeTree({ file: u.file }, u.basis, { ...x, slot })
            : replaceTree({ file: u.file, basis: u.basis }, u._files, { ...x, slot });
        } else if (u.action === 'remove') {
          r = removeCreatedFile({ file: u.file }, u.basis, { ...x, slot });
        } else {
          r = replaceFile({ file: u.file, basis: u.basis }, u._bytes, null, { ...x, slot });
          if (r.outcome === 'written') r.outcome = 'restored';
        }
      } catch { r = { outcome: 'refused', reason: 'write_failed' }; }
      results.push({ id: u.id, part: u.part, method: u.method, action: u.action, outcome: r.outcome, reason: r.reason || null, display: u.display, file: u.file, backup: r.backup || null, words: r.outcome === 'refused' ? reasonWords(r.reason, { harness: labelOf(u.harness), file: u.display }) : u.words });
      if (r.outcome === 'refused') { complete = false; }
      log('in-progress');
      if (!complete) break;
    }
    // The final state (the files are already put back; a failed log line loses only the record).
    const recorded = log('done', c.now().toISOString());
    pruneOld(c);
    const words = complete ? null : partialUndoWords(results, plan.items);
    const skippedWords = plan.skipped && plan.skipped.length
      ? { simple: `Left as it is: ${plan.skipped.map((x) => x.display).join(', ')}. An earlier undo already put ${plan.skipped.length === 1 ? 'it' : 'them'} back, so ${plan.skipped.length === 1 ? 'it is' : 'they are'} yours now.`, pro: `Skipped (put back by an earlier undo of run ${runId}): ${plan.skipped.map((x) => x.id).join(', ')}.` }
      : null;
    return { ok: complete, runId: undoId, undoes: runId, complete, results, recorded, ...(words ? { words } : {}), ...(skippedWords ? { skippedWords } : {}) };
  } finally { lock.release(); noteWrite(); }
}

export { listRuns, pruneSetupBackups } from './runs.js';
