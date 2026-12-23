// src/brain/setup-commit.js — v4.21.0 (owner: a deleted project still said
// "has changes to commit"). WHICH CURATOR FILES WAIT TO BE COMMITTED, FROM FACTS.
//
// The row "‹project› has changes to commit" was a note kept in the browser
// after the one press, never checked against anything: it outlived a delete,
// a rename, a real commit and an Undo, and a new project of the same name
// inherited it. It is now read, each time the project's needs are read
// (needs-summary.js, through setup.js projectNeedsFor), from three facts:
//
//   1. Setup's own run log says a press WROTE the file (CLAUDE.md, AGENTS.md
//      or .curator-project) in this folder, within the 30 days Undo keeps;
//   2. the file still holds exactly the bytes that press wrote (an Undo, a
//      later edit or a later press of another version changes them);
//   3. git says the file is tracked and not committed (a file git does not
//      track is the person's choice, never listed: commitSummary's rule), or
//      committed and NOT PUSHED (v4.21.1: the other computers cannot get it).
//      Committed is the end where this branch has no place of its own on a
//      remote: no remote, no upstream, or an upstream that is a branch of this
//      same repository or a remote's branch of another name. The request
//      (left.js commitPrompt) sends nothing in exactly those cases.
//
// The folder is the project's CURRENT folder on this computer, and only a
// listed project is ever read, so a deleted project, a project in the Trash
// and a new project of the same name with no folder never show the row.
// Reads only: no write, no fetch; git is asked only for a file the run log
// names in this folder (none in the usual case).

import path from 'node:path';
import { readRuns } from './setup-install/runs.js';
import { readExact, defaultIO, UNDO_DAYS } from './setup-install/common.js';

export const COMMIT_FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md', '.curator-project']);
const DAY = 24 * 60 * 60 * 1000;
const WROTE = new Set(['written', 'created']);

const same = (a, b) => {
  const x = path.resolve(String(a || '')); const y = path.resolve(String(b || ''));
  return process.platform === 'win32' || process.platform === 'darwin' ? x.toLowerCase() === y.toLowerCase() : x === y;
};

/**
 * The newest write of each Curator file in `folder` by a Setup press within
 * the Undo window. `rows` = readRuns().rows. → [{name, file, shaAfter, at}]. Pure.
 */
export function setupWritesIn(folder, rows, nowMs = Date.now()) {
  if (!folder) return [];
  const newest = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.kind === 'undo' || !Array.isArray(r.items)) continue;
    const at = Date.parse(r.at);
    if (!Number.isFinite(at) || nowMs - at > UNDO_DAYS * DAY) continue;
    for (const it of r.items) {
      if (!it || !WROTE.has(it.outcome) || (it.part !== 'instructions' && it.part !== 'marker')) continue;
      if (typeof it.file !== 'string' || typeof it.shaAfter !== 'string') continue;
      const name = path.basename(it.file);
      if (!COMMIT_FILES.includes(name) || !same(path.dirname(it.file), folder)) continue;
      const was = newest.get(name);
      if (!was || at >= was.at) newest.set(name, { name, file: it.file, shaAfter: it.shaAfter, at });
    }
  }
  return COMMIT_FILES.filter((n) => newest.has(n)).map((n) => newest.get(n));
}

/**
 * The Curator files Setup changed in this project's folder that are not
 * on their way yet: `{folder (its name), files: [names], push?: [names], local?: true}`, or
 * null. `local`: this branch has no place of its own on GitHub, so a commit is the end of it.
 * `files` = every file that waits; `push` = those of them that are
 * committed and wait only for a push. `standing` = (repo, name) → {tracked,
 * uncommitted, unpushed, ownRemote} (setup-check.js inspectGitFile; git reads
 * only what this computer last fetched, nothing here asks the network).
 */
export async function pendingCommitOf(folder, { rows = null, now = Date.now(), io = defaultIO(), standing } = {}) {
  if (!folder || typeof standing !== 'function') return null;
  let list = rows;
  if (!list) { try { list = readRuns().rows; } catch { list = []; } }
  const writes = setupWritesIn(folder, list, now);
  if (!writes.length) return null;
  const files = [];
  const push = [];
  let local = false;
  for (const w of writes) {
    const cur = readExact(path.join(folder, w.name), io, {});
    if (cur.state !== 'ok' || cur.sha !== w.shaAfter) continue;
    let g = null;
    try { g = await standing(folder, w.name); } catch { g = null; }
    if (!g || g.tracked !== true) continue;
    const waitsForPush = g.uncommitted === false && g.unpushed === true && g.ownRemote === true;
    if (g.uncommitted !== true && !waitsForPush) continue;
    files.push(w.name);
    if (waitsForPush) push.push(w.name);
    if (g.repo === true && g.upstream === null) local = true;
  }
  return files.length ? { folder: path.basename(folder), files, ...(push.length ? { push } : {}), ...(local && !push.length ? { local: true } : {}) } : null;
}
