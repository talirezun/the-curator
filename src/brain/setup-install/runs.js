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

export function findRun(runId, file = getSetupRunsPath()) {
  const { rows } = readRuns(file);
  return rows.find((r) => r.runId === runId && r.kind === 'apply') || null;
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
  return rows
    .filter((r) => now - Date.parse(r.at) <= UNDO_DAYS * DAY)
    .reverse()
    .map((r) => ({
      runId: r.runId,
      at: r.at,
      kind: r.kind,
      undoes: r.undoes || null,
      harnesses: r.harnesses || [],
      undone: r.kind === 'apply' && undone.has(r.runId),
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
