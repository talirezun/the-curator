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
import { appendRun, findRun, pruneSetupBackups, readRuns, runDirFor } from './runs.js';
import { planSetup, defaultLocations, labelOf } from './plan.js';
import { execJsonMerge } from './json-merge.js';
import { execTomlAppend } from './toml-append.js';
import { execVendor, commandLine, entryFingerprint, readVendorEntry, runVendor, vendorEnv, vetBinary, vendorFor, withPathDirs, appNodeDir } from './vendor-cli.js';
import { execSkillCopy, listTree, removeTree, replaceTree, treeHash } from './skills-copy.js';
import { execMarker, execSection } from './section-write.js';
import { reasonWords, osWord } from './words.js';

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

const WRITES = new Set(['add', 'update']);

/** Carry out one item. Never throws. */
async function runItem(item, c, slot) {
  if (item.action === 'refuse') return { outcome: 'refused', reason: item.reason };
  if (!WRITES.has(item.action)) return { outcome: 'unchanged' };
  const x = { io: c.io, platform: c.platform, home: c.home, runDir: c.runDir, slot, launch: c.launch, exec: c.exec, vendorEnv: c.vendorEnv, vendorTimeoutMs: c.vendorTimeoutMs };
  // Every home-level target must still sit under home (rule 1), checked again here.
  if (item.part === 'mcp' || item.part === 'skills') {
    if (!isUnderHome(c.home, item.file, c.platform)) return { outcome: 'refused', reason: 'outside_home' };
    // Audit F4: and no link (or junction) on the way from home, checked again here.
    if (symlinkOnPath(c.home, item.file, c.io, c.platform)) return { outcome: 'refused', reason: 'symlink' };
  }
  try {
    switch (item.method) {
      case 'json-merge': return execJsonMerge(item, x);
      case 'toml-append': return execTomlAppend(item, x);
      case 'vendor-cli': return await execVendor(item, x);
      case 'dir-copy': return execSkillCopy(item, x);
      case 'section-write': return item.part === 'marker' ? execMarker(item, x) : execSection(item, x);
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
    file: item.file || null,
    display: item.display || null,
    shaBefore: r.shaBefore === undefined ? null : r.shaBefore,
    shaAfter: r.shaAfter === undefined ? null : r.shaAfter,
    entryAfter: r.entryAfter || null,
    backup: r.backup || null,
    appended: item.method === 'toml-append' && (r.outcome === 'written' || r.outcome === 'created')
      ? { offset: item._oldLength, length: item._append.length } : null,
    argvs: r.argvs || item._argvs || null,
    words,
  };
}

async function runItems(items, c, meta) {
  const runId = newRunId(c.now());
  const runDir = runDirFor(runId, c.backupsDir);
  const cc = { ...c, runDir };
  const results = [];
  let slot = 0;
  for (const item of items) {
    slot++;
    const r = await runItem(item, cc, slot);
    results.push(resultRow(item, r, c));
  }
  const wrote = results.some((r) => r.outcome === 'written' || r.outcome === 'created' || r.outcome === 'removed' || r.backup);
  const writtenAt = c.now().toISOString();
  let recorded = false;
  if (wrote) {
    try {
      appendRun({ v: 1, runId, at: writtenAt, ...meta, platform: c.platform, items: results }, c.runsFile);
      recorded = true;
    } catch { recorded = false; }
  }
  pruneOld(c);
  return { runId: wrote ? runId : null, results, writtenAt, recorded };
}

/** Audit F3: copies older than 30 days (+1) go, after every run and undo. Never throws. */
function pruneOld(c) {
  try { pruneSetupBackups({ backupsDir: c.backupsDir, now: c.now().getTime() }); } catch { /* next time */ }
}

/**
 * Apply the plan for `input` (see planSetup) under the cross-process lock,
 * re-planned from disk. `expectBasis` is the preview's `basis` map: an item
 * whose basis moved is refused `config_changed`.
 */
export async function applySetup(input, ctx = {}, { expectBasis = null } = {}) {
  const c = ctxDefaults({ ...ctx, platform: input.platform, home: input.home, launch: input.launch });
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const plan = planSetup({ ...input, io: input.io || c.io });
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
    const out = await runItems(items, c, { kind: 'apply', harnesses: plan.harnesses, role: plan.role, domain: plan.domain, project: plan.project });
    return { ok: true, ...out, restart: plan.restart };
  } finally { lock.release(); }
}

/** Execute a plan in hand (the lock is taken here). */
export async function executeSetup(plan, ctx = {}) {
  const c = ctxDefaults({ platform: plan.platform, home: plan._ctx && plan._ctx.home, launch: plan._ctx && plan._ctx.launch, ...ctx });
  const lock = acquireLock(c.lockFile);
  if (!lock.ok) return { ok: false, reason: 'busy', holder: lock.holder || null };
  try {
    const out = await runItems(plan.items, c, { kind: 'apply', harnesses: plan.harnesses, role: plan.role, domain: plan.domain, project: plan.project });
    return { ok: true, ...out, restart: plan.restart };
  } finally { lock.release(); }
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
  // Audit F2: a vendor command that FAILED after changing the file
  // (`cli_partial`, `cli_changed`) is a change too, put back by its copy.
  const failedChange = (it) => it.outcome === 'refused' && it.method === 'vendor-cli' && (it.reason === 'cli_partial' || it.reason === 'cli_changed');
  const changed = (run.items || []).filter((it) => it.outcome === 'written' || it.outcome === 'created' || failedChange(it));
  for (const it of [...changed].reverse()) {
    const u = { id: it.id, part: it.part, method: it.method, harness: it.harness, file: it.file, display: it.display, of: it };
    const no = (reason) => items.push({ ...u, action: 'refuse', reason, words: reasonWords(reason, { harness: labelOf(it.harness), file: it.display || labelOf(it.harness), os: osWord(platform) }) });
    if (typeof it.file !== 'string' || !P(platform, it.file).isAbsolute(it.file)) { no('run_not_found'); continue; }
    if ((it.part === 'mcp' || it.part === 'skills') && !isUnderHome(c.home, it.file, platform)) { no('outside_home'); continue; }
    if (it.backup && !inside(runDir, it.backup)) { no('backup_missing'); continue; }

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
      items.push({ ...u, action: 'remove', basis: it.shaAfter, words: { simple: `Remove ${it.display}, which The Curator created`, pro: `${it.display}: remove (created by run ${runId})` } });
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
    reason: refusals.length ? refusals[0].reason : (items.length ? null : 'run_not_found'),
    items,
    refusals,
    basis: Object.fromEntries(items.map((x) => [x.id, x.basis || null])),
  };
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
    for (const u of plan.items) {
      slot++;
      let r;
      try {
        if (u.action === 'vendor-remove') {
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
      if (r.outcome === 'refused') { complete = false; break; }
    }
    try {
      appendRun({ v: 1, runId: undoId, at: c.now().toISOString(), kind: 'undo', undoes: runId, complete, platform, items: results }, c.runsFile);
    } catch { /* the files are put back; only the log line is missing */ }
    pruneOld(c);
    return { ok: complete, runId: undoId, undoes: runId, complete, results };
  } finally { lock.release(); }
}

export { listRuns, pruneSetupBackups } from './runs.js';
