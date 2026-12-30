/**
 * src/brain/start-runs.js — v4.26.0: the store of runs. A run is what a person's "Yes, start" makes, step by step;
 * one JSON file each under `<user data>/.start/runs/`, outside `domains/`, on this computer only.
 *
 * NO PRESS STANDS HERE: this module makes no brain, no project and no folder, so anything may load it (sync.js, lane.js,
 * the MCP). The press is start-run.js, its Undo start-undo.js. Never writes to stdout.
 *
 * THE NAMES STAND IN THE FILE NAME TOO: `<runId>--n--<brain>.json` when the run makes the brain,
 * `<runId>--p--<project>--<brain>.json` when the brain was there before. So a run file that cannot be read still holds
 * back exactly what it may have half made: the whole new brain, or only the one project, never a brain he had.
 *
 * STOPPED HALFWAY = the file says `running` or `undoing` (or cannot be read) and this process is not working on it.
 */
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { chmod, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { getStartDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { newRunId, RUN_ID_RE } from './setup-install/common.js';
import {
  RUN_FORMAT, RUN_STATES, MAX_RUN_BYTES, isObj, runsDir, namesIn, fileOf, loadRuns,
} from './start-runs-read.js';

export { RUN_FORMAT, RUN_STATES, loadRuns, mayBeDamagedRunOf, runOfList } from './start-runs-read.js';
/** The steps of a run, in their order. `record` is the last write into the brain. */
export const RUN_STEPS = Object.freeze(['folder', 'brain', 'project', 'folder-record', 'connect', 'instructions', 'record']);

/** A new run, not written yet. `by` is this computer, as the record will name it. */
export function newRun(snapshot, { now = Date.now(), by = null } = {}) {
  return {
    format: RUN_FORMAT, runId: newRunId(new Date(now)), listId: snapshot.id, snapshot, by,
    startedAt: new Date(now).toISOString(), pid: process.pid, state: 'running', steps: [], files: {}, setupRuns: [],
  };
}

/** Write the run file whole. Throws when it cannot: a step whose note is not on the disk is never gone past. */
export async function saveRun(run) {
  if (!isObj(run) || run.newer === true || !RUN_ID_RE.test(String(run.runId)) || !RUN_STATES.includes(run.state)) throw Object.assign(new Error('not a run'), { code: 'EINVAL' });
  for (const dir of [getStartDir(), runsDir()]) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    if (lstatSync(dir).isSymbolicLink()) throw Object.assign(new Error('the folder of the runs is a link'), { code: 'ELOOP' });
    if (process.platform !== 'win32') await chmod(dir, 0o700);
  }
  await writeFileAtomic(path.join(runsDir(), fileOf(run)), `${JSON.stringify(run, null, 1)}\n`, { mode: 0o600 });
}

export function loadRun(runId) { return loadRuns().find((r) => r.runId === runId) || null; }

/** The text of a run file that cannot be read, for the note its Undo leaves in its place; null when even that cannot be had. */
export function damagedText(runId) {
  try {
    const name = readdirSync(runsDir()).find((n) => (namesIn(n) || {}).runId === runId);
    const st = lstatSync(path.join(runsDir(), name));
    return st.isFile() && st.size <= MAX_RUN_BYTES / 4 ? readFileSync(path.join(runsDir(), name)).toString('latin1') : null;
  } catch { return null; }
}

/** The newest run of a list, or null. */
export function runOf(listId) { return loadRuns().filter((r) => r.listId === listId).pop() || null; }

// ── who works on what, in this process ────────────────────────────────────
const working = new Set();
/** Say that this process works on a run; the answer ends it. */
export function workOn(runId) { working.add(runId); return () => { working.delete(runId); }; }
export const isWorkedOn = (runId) => working.has(runId);
export const isAnyWorkedOn = () => working.size > 0;

const unfinished = (r) => r.state === 'running' || r.state === 'undoing';
/** Runs that stopped halfway: a crash, a quit, or a step that failed. Nothing goes on by itself. */
export function halfwayRuns() { return loadRuns().filter((r) => unfinished(r) && !working.has(r.runId)); }

/**
 * What no backup may take, relative to the knowledge folder, `/` on every system: `yoga-studio` while the run makes the
 * brain, `projects/state/yoga-booking` in a brain that was there before. Also while this process still works on it.
 * Sync; [] without the folder; throws like loadRuns.
 */
export function unfinishedStartPaths() { return [...unfinishedStarts().keys()]; }
/** The same, each with what ends it: path → 'undo' (an Undo that stopped: only Undo is left) or 'start'. */
export function unfinishedStarts() {
  const out = new Map();
  for (const r of loadRuns()) {
    // An Undo that found the start whole and leaves it there (`stays`) holds nothing back, also when it is stuck.
    if (!unfinished(r) || (r.state === 'undoing' && r.undo && r.undo.stays === true)) continue;
    const { brain, project, newBrain } = r.snapshot ? r.snapshot.list : r;
    out.set(newBrain ? brain : `${brain}/state/${project}`, r.state === 'undoing' ? 'undo' : 'start');
  }
  return out;
}

// ── what is undone stays undone ───────────────────────────────────────────

let keeper = null;
/** The app hands in who writes an undone start "off" again (start-undo.js keepUndone, by routes/start.js): this module writes no record. */
export function onUndoneBack(fn) { keeper = typeof fn === 'function' ? fn : null; }
/** Asked by whatever can bring a record back: a connect, a backup, a restore from the Trash. Never throws. */
export async function undoneStaysOff() {
  if (keeper) try { await keeper(); } catch (err) { console.error(`[start] undone starts could not be looked at: ${(err && err.code) || 'failed'}`); }
}

const leftFile = () => path.join(getStartDir(), 'backup-left.json');
/** Backup is being disconnected on this computer: what was started until now may have been sent, and git can no longer say. */
export async function noteBackupLeft(now = Date.now()) {
  await mkdir(getStartDir(), { recursive: true, mode: 0o700 });
  await writeFileAtomic(leftFile(), `${JSON.stringify({ format: 1, at: new Date(now).toISOString() })}\n`, { mode: 0o600 });
}
/** → ms, null when it never was, NaN when the note cannot be read (never "it was not"). */
export async function backupLeftAt() {
  try { return Date.parse(JSON.parse(await readFile(leftFile(), 'utf8')).at); } catch (err) { return err && err.code === 'ENOENT' ? null : NaN; }
}
