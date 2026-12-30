/**
 * src/brain/start-runs-read.js — Read-only slice of the runs store (v4.26.0).
 *
 * Kept separate from `start-runs.js` so light callers (`start-list.js`, loaded by
 * `working-state.js`) can read runs without pulling in `./setup-install/common.js`,
 * `sync.js`, or `child_process`. Imports only `node:fs`, `node:path`, and `./paths.js`.
 */
import { constants as FS, closeSync, fstatSync, lstatSync, openSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { getStartDir } from './paths.js';

export const RUN_FORMAT = 1;
export const RUN_STATES = Object.freeze(['running', 'done', 'undoing', 'undone']);

export const MAX_RUN_BYTES = 1024 * 1024;
const FILE_RE = /^(\d{8}T\d{6}Z-[0-9a-f]{6})--(n|p)--(.+)\.json$/;
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export const runsDir = () => path.join(getStartDir(), 'runs');

/** The file name → {runId, brain, project|null, newBrain}, or null. `--` cannot stand in a project's name; all after it is the brain. */
export function namesIn(file) {
  const m = FILE_RE.exec(file);
  if (!m) return null;
  if (m[2] === 'n') return { runId: m[1], brain: m[3], project: null, newBrain: true };
  const at = m[3].indexOf('--');
  if (at < 1 || at + 2 >= m[3].length) return null;
  return { runId: m[1], project: m[3].slice(0, at), brain: m[3].slice(at + 2), newBrain: false };
}

export const fileOf = (run) => {
  const { brain, project, newBrain } = run.snapshot.list;
  return newBrain ? `${run.runId}--n--${brain}.json` : `${run.runId}--p--${project}--${brain}.json`;
};

function readRun(name) {
  let fd = null;
  try {
    const abs = path.join(runsDir(), name);
    if (lstatSync(abs).isSymbolicLink()) return null;
    fd = openSync(abs, FS.O_RDONLY | (FS.O_NOFOLLOW || 0));
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > MAX_RUN_BYTES) return null;
    const v = JSON.parse(readFileSync(fd, 'utf8'));
    const said = namesIn(name);
    if (!isObj(v) || v.runId !== said.runId) return null;
    if (Number.isInteger(v.format) && v.format > RUN_FORMAT) {
      if (v.state !== 'done' && v.state !== 'undone') return null;
      return {
        runId: said.runId, listId: typeof v.listId === 'string' ? v.listId : null, newer: true, state: v.state,
        snapshot: null, steps: [], files: {}, setupRuns: [], startedAt: typeof v.startedAt === 'string' ? v.startedAt : null,
        brain: said.brain, project: said.project, newBrain: said.newBrain,
      };
    }
    if (v.format !== RUN_FORMAT || !RUN_STATES.includes(v.state)) return null;
    if (!isObj(v.snapshot) || !isObj(v.snapshot.list) || !Array.isArray(v.steps) || !isObj(v.files) || !Array.isArray(v.setupRuns)) return null;
    return fileOf(v) === name ? v : null;
  } catch { return null; } finally { if (fd !== null) try { closeSync(fd); } catch { /* read already */ } }
}

/**
 * Every run on this computer, oldest first. One whose file cannot be read is there as
 * `{runId, damaged:true, state:'running', brain, project, …}`: it counts as stopped halfway.
 * No folder → []. A folder that is there and cannot be listed THROWS: "nothing is half made" would be a guess.
 */
export function loadRuns() {
  let names;
  try { names = readdirSync(runsDir()); } catch (err) { if (err && err.code === 'ENOENT') return []; throw err; }
  const out = [];
  for (const name of names.sort()) {
    const said = namesIn(name);
    if (!said) continue;
    const run = readRun(name);
    out.push(run || { runId: said.runId, listId: null, damaged: true, state: 'running', snapshot: null, steps: [], files: {}, setupRuns: [], brain: said.brain, project: said.project, newBrain: said.newBrain });
  }
  return out;
}

/** When a run began, by its id: also known of one whose file cannot be read. → ms */
const beganAt = (runId) => Date.parse(String(runId).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z.*$/, '$1-$2-$3T$4:$5:$6Z'));
/**
 * Can this list be the one a damaged run was pressed from? Its file holds no id, only the names, so: the same names, and saved
 * before the run began (the id counts whole seconds). A list sent for that name later is a new one, never pressed.
 */
export function mayBeDamagedRunOf(run, entry) {
  const l = entry && entry.list;
  return !run.listId && run.damaged === true && !!l && l.brain === run.brain && (run.project === null || l.project === run.project)
    && l.newBrain === run.newBrain && Date.parse(entry.savedAt) < beganAt(run.runId) + 1000;
}
/** The newest of `runs` that a list was pressed for, or null. */
export function runOfList(runs, entry) {
  return runs.filter((r) => r.listId === entry.id).pop() || runs.filter((r) => mayBeDamagedRunOf(r, entry)).pop() || null;
}
