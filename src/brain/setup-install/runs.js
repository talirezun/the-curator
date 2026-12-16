/**
 * Setup installer — the RUN LOG and the backup folders (contract §3.5).
 *
 * A run = one press (an apply or an undo). Its row in `getSetupRunsPath()`
 * (JSON Lines, the newest RUNS_CAP kept, written atomically 0600) records
 * per item: target, method, action, outcome, `shaBefore`, `shaAfter` (a tree
 * hash for a skills folder, an entry fingerprint for a vendor command), the
 * backup's path inside this run's folder, the appended byte range (TOML) and
 * the vendor argv (Pro). Never an env value, never file contents.
 *
 * Backups: `getSetupBackupsDir()/<runId>/`, 0700, files 0600, kept 30 days
 * (`pruneSetupBackups`). A run id is matched against RUN_ID_RE before it is
 * ever joined onto a path.
 */
import { readFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomicSync } from '../atomic-write.js';
import { getSetupBackupsDir, getSetupRunsPath } from '../paths.js';
import { RUN_ID_RE, UNDO_DAYS } from './common.js';

export const RUNS_CAP = 200;
/** An undo item's outcomes that changed a file back. */
export const PUT_BACK = new Set(['restored', 'removed', 'written', 'created']);
const DAY = 24 * 60 * 60 * 1000;

export function runDirFor(runId, backupsDir = getSetupBackupsDir()) {
  if (!RUN_ID_RE.test(String(runId))) throw new Error('bad run id');
  return path.join(backupsDir, runId);
}

/** Every row, oldest first; a line that does not parse is kept as raw text and skipped. */
export function readRuns(file = getSetupRunsPath()) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return { rows: [], raw: [] }; }
  const raw = text.split('\n').filter((l) => l.trim());
  const rows = [];
  for (const l of raw) {
    try { const j = JSON.parse(l); if (j && typeof j === 'object' && RUN_ID_RE.test(String(j.runId))) rows.push(j); } catch { /* kept raw */ }
  }
  return { rows, raw };
}

/** Append one run row; keep the newest RUNS_CAP lines. */
export function appendRun(row, file = getSetupRunsPath()) {
  const { raw } = readRuns(file);
  const lines = [...raw, JSON.stringify(row)].slice(-RUNS_CAP);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomicSync(file, `${lines.join('\n')}\n`, { mode: 0o600 });
}

/**
 * Write one run row in place (audit F6): the line with the same `runId` and
 * `kind` is REPLACED, else the row is appended. A run is written before its
 * first change (`state: 'in-progress'`), after every item, and once more at
 * the end (`state: 'done'`), so a quit mid-run leaves a row Undo can read.
 */
export function writeRun(row, file = getSetupRunsPath()) {
  const { raw } = readRuns(file);
  let replaced = false;
  const lines = raw.map((l) => {
    if (replaced) return l;
    try {
      const j = JSON.parse(l);
      if (j && j.runId === row.runId && j.kind === row.kind) { replaced = true; return JSON.stringify(row); }
    } catch { /* kept raw */ }
    return l;
  });
  if (!replaced) lines.push(JSON.stringify(row));
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomicSync(file, `${lines.slice(-RUNS_CAP).join('\n')}\n`, { mode: 0o600 });
}

/** Drop one run row (a run that, in the end, changed nothing). */
export function removeRun(runId, kind, file = getSetupRunsPath()) {
  const { raw } = readRuns(file);
  const lines = raw.filter((l) => { try { const j = JSON.parse(l); return !(j && j.runId === runId && j.kind === kind); } catch { return true; } });
  if (lines.length === raw.length) return;
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomicSync(file, lines.length ? `${lines.join('\n')}\n` : '', { mode: 0o600 });
}

/**
 * The run kinds Undo can put back (v4.17.0 appended `instructions` and
 * `extension`; an `undo` row is never one of them). Rows written by 4.16
 * carry `apply` only, and keep their 30-day Undo unchanged.
 */
// v4.18.0 (P8b): + `remove` (Remove from this computer; its Undo puts it back).
export const APPLY_KINDS = Object.freeze(['apply', 'instructions', 'extension', 'remove']);

export function findRun(runId, file = getSetupRunsPath()) {
  const { rows } = readRuns(file);
  return rows.find((r) => r.runId === runId && APPLY_KINDS.includes(r.kind)) || null;
}

/** The run that undid `runId`, if any. */
export function undoneBy(runId, file = getSetupRunsPath()) {
  const { rows } = readRuns(file);
  return rows.find((r) => r.kind === 'undo' && r.undoes === runId && r.complete === true) || null;
}

/** Runs of the last 30 days on this computer, newest first, content-free. */
export function listRuns({ now = Date.now(), file = getSetupRunsPath() } = {}) {
  const { rows } = readRuns(file);
  const undone = new Set(rows.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  const partly = new Set(rows.filter((r) => r.kind === 'undo' && r.complete !== true && (r.items || []).some((it) => PUT_BACK.has(it.outcome))).map((r) => r.undoes));
  return rows
    .filter((r) => now - Date.parse(r.at) <= UNDO_DAYS * DAY)
    .reverse()
    .map((r) => ({
      runId: r.runId,
      at: r.at,
      kind: r.kind,
      // Audit F6/F7: 'in-progress' (written before the first change; still so
      // after a quit mid-run) or 'done'. Rows from before 4.16 have none: done.
      state: r.state || 'done',
      complete: r.kind === 'undo' ? r.complete === true : undefined,
      undoes: r.undoes || null,
      harnesses: r.harnesses || [],
      // v4.19.0: a press in a Team project names its project; its own Undo (POST /api/team/…/undo) is a run of kind 'undo' too.
      ...(r.kind === 'team' ? { domain: r.domain || null, project: r.project || null } : {}),
      undone: (APPLY_KINDS.includes(r.kind) || r.kind === 'team') && undone.has(r.runId),
      partlyUndone: APPLY_KINDS.includes(r.kind) && !undone.has(r.runId) && partly.has(r.runId),
      items: (r.items || []).map((it) => ({
        id: it.id, part: it.part, method: it.method, action: it.action, outcome: it.outcome,
        reason: it.reason || null, display: it.display, words: it.words || null,
      })),
    }));
}

/** Remove backup folders older than 30 days (+1 day grace). Only RUN_ID_RE children. */
export function pruneSetupBackups({ now = Date.now(), backupsDir = getSetupBackupsDir() } = {}) {
  let names;
  try { names = readdirSync(backupsDir); } catch { return 0; }
  let n = 0;
  for (const name of names) {
    if (!RUN_ID_RE.test(name)) continue;
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/.exec(name);
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (now - t > (UNDO_DAYS + 1) * DAY) {
      try { rmSync(path.join(backupsDir, name), { recursive: true, force: true }); n++; } catch { /* next time */ }
    }
  }
  return n;
}

/**
 * v4.18.0 (P8b): the harnesses REMOVED from this computer — the newest
 * `remove` run for each that is not undone and that removed its entry, with
 * no newer Connect of it (an `apply` run with an MCP item for it that wrote or
 * found its entry). The caller also checks that the entry is still absent.
 * The runs log is user data: this never syncs (this computer only). Never throws.
 * → Set of harness ids.
 */
export function removedHarnesses({ file = getSetupRunsPath(), rows = null } = {}) {
  let list = rows;
  if (!list) { try { list = readRuns(file).rows; } catch { return new Set(); } }
  const undone = new Set(list.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  const at = (r) => { const t = Date.parse(r.at); return Number.isFinite(t) ? t : 0; };
  const lastRemove = new Map();
  const lastConnect = new Map();
  for (const r of list) {
    if (undone.has(r.runId)) continue;
    for (const it of r.items || []) {
      if (!it || it.part !== 'mcp' || typeof it.harness !== 'string') continue;
      if (r.kind === 'remove' && (it.outcome === 'removed' || it.outcome === 'written') && (lastRemove.get(it.harness) || -1) <= at(r)) lastRemove.set(it.harness, at(r));
      if (r.kind === 'apply' && ['written', 'created', 'unchanged'].includes(it.outcome) && !/:stray$/.test(String(it.id || '')) && (lastConnect.get(it.harness) || -1) <= at(r)) lastConnect.set(it.harness, at(r));
    }
  }
  const out = new Set();
  for (const [h, t] of lastRemove) if (!lastConnect.has(h) || lastConnect.get(h) < t) out.add(h);
  return out;
}
