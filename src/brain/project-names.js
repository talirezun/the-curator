/**
 * src/brain/project-names.js — v4.20.0 (F62): A PROJECT'S FORMER NAMES.
 *
 * A rename moves one folder, `state/<old>/` → `state/<new>/`. Four things still
 * know the old name: an agent whose instructions say it, another computer that
 * has not had the next backup yet, this computer's own settings, and the marker
 * file in the code folder. So the project's own `project.json` carries
 *
 *     "formerNames": ["<old>", …]        (travels with Backup, like the rename)
 *
 * and three readers use it:
 *   · resolveProject (working-state.js): an agent that still says the old name
 *     opens and saves the project under its new one, never a second project;
 *   · settleFormerNames, after every backup: handoffs another computer saved
 *     under the old name join the project, and this computer's own settings
 *     (the project's folder) follow the name;
 *   · the Setup installer (setup-install/section-write.js): the marker and the
 *     instructions in the code folder are the person's files, so they are only
 *     shown as a need, and changed by Setup's previewed step.
 *
 * AN EXISTING PROJECT ALWAYS WINS. A name is only "former" while no project has
 * it, and a folder that holds a brief (project.md) is a project somebody made:
 * it is never joined to another one. createProject always writes a brief.
 *
 * NOTHING IS DROPPED when handoffs join: a pair (one agent on one computer) that
 * stands on both sides is replaced only when the other side's save history
 * continues it; two histories that went apart are both kept, the arriving one as
 * a handoff of its own, `<name>-from-<old>`.
 *
 * Reachable from mcp/: never writes to stdout, no git, no network.
 */
import path from 'path';
import { readFileSync, existsSync } from 'fs';
import { readFile, readdir, mkdir, rename, rm, rmdir, stat } from 'fs/promises';
import { listDomains, domainPath, isDomainReadonly } from './files.js';
import { acquireFileLock } from './write-registry.js';
import {
  isSafeSegment, slugSegment, stateRoot, resolveInsideState, setFormerNames,
  BRIEF_FILENAME, PROJECT_META_FILENAME, FOUNDATIONS_DIRNAME, JOURNAL_FILENAME, MAX_PROJECT_META_BYTES,
} from './working-state.js';
import { getProjectRepos, setProjectRepo } from './config.js';
import { forgetSetupReading } from './setup-readings.js';
import { readTeamLeft, addTeamLeft } from './team-choices.js';

/** Former names kept per project (the newest). */
export const FORMER_MAX = 12;

/** The former names a parsed project.json holds: safe names only, never its own. Pure. */
export function formerNamesIn(meta, self = null) {
  const list = meta && typeof meta === 'object' && Array.isArray(meta.formerNames) ? meta.formerNames : [];
  return [...new Set(list.filter((n) => isSafeSegment(n) && n !== self))].slice(-FORMER_MAX);
}

const dirs = async (abs) => {
  try { return (await readdir(abs, { withFileTypes: true })).filter((e) => e.isDirectory() && isSafeSegment(e.name)).map((e) => e.name); } catch { return []; }
};
const isFile = async (abs) => { try { return (await stat(abs)).isFile(); } catch { return false; } };
const isDir = async (abs) => { try { return (await stat(abs)).isDirectory(); } catch { return false; } };

/** Every claim in one domain: Map<former name, project that has it now>. A name two projects claim belongs to neither. */
async function claims(domain) {
  const out = new Map();
  const twice = new Set();
  for (const project of await dirs(stateRoot(domain))) {
    const abs = resolveInsideState(domain, `${project}/${PROJECT_META_FILENAME}`);
    let meta = null;
    try {
      if (!abs || (await stat(abs)).size > MAX_PROJECT_META_BYTES) continue;
      meta = JSON.parse(await readFile(abs, 'utf8'));
    } catch { continue; }
    for (const n of formerNamesIn(meta, project)) { if (out.has(n)) twice.add(n); out.set(n, project); }
  }
  for (const n of twice) out.delete(n);
  return out;
}

/** Is `name` a project somebody made (its folder holds a brief)? */
const isMade = (domain, name) => isFile(resolveInsideState(domain, `${name}/${BRIEF_FILENAME}`) || '\0');

/** The project that was called `name` in `domain` until it was renamed, or null. Only asked when no project has the name. */
export async function currentNameOf(domain, name) {
  if (!isSafeSegment(domain) || !isSafeSegment(name) || name === domain) return null;
  if (await isMade(domain, name)) return null;
  return (await claims(domain)).get(name) || null;
}

/** Does `said` ("domain/name", or the bare name) mean this project under a name it had before? Sync: the Setup installer asks it while it plans. */
export function wasNamed(domain, project, said) {
  if (!isSafeSegment(domain) || !isSafeSegment(project) || typeof said !== 'string') return false;
  const name = said.startsWith(`${domain}/`) ? said.slice(domain.length + 1) : said;
  if (!isSafeSegment(name) || name === project || name === domain) return false;
  try {
    const abs = resolveInsideState(domain, `${project}/${PROJECT_META_FILENAME}`);
    if (!abs || !formerNamesIn(JSON.parse(readFileSync(abs, 'utf8')), project).includes(name)) return false;
    // A project somebody made under the old name since is another project.
    return !existsSync(resolveInsideState(domain, `${name}/${BRIEF_FILENAME}`) || '\0');
  } catch { return false; }
}

/** Somebody makes a project called `name` again: no other project may answer for it any more. */
export async function freeName(domain, name) {
  const owner = (await claims(domain)).get(name);
  return owner ? setFormerNames(domain, owner, (list) => list.filter((n) => n !== name)) : { ok: true };
}

/** This computer's own settings follow the name. → { folder: 'moved'|'none'|'kept' } ('kept': the settings file could not be written). */
export async function carrySettings(domain, from, to) {
  const oldKey = `${domain}/${from}`;
  const newKey = `${domain}/${to}`;
  let folder = 'none';
  try {
    const repos = getProjectRepos();
    if (repos[oldKey]) {
      // The new one first: a failure in between leaves two records, never none.
      if (!repos[newKey]) setProjectRepo(domain, to, repos[oldKey]);
      setProjectRepo(domain, from, null);
      folder = 'moved';
    }
  } catch { folder = 'kept'; }
  try { if (readTeamLeft().includes(oldKey)) await addTeamLeft([newKey]); } catch { /* the choice is asked again */ }
  await forgetSetupReading(domain, from);
  return { folder };
}

const lf = async (abs) => { try { return (await readFile(abs, 'utf8')).replace(/\r\n/g, '\n'); } catch { return ''; } };

/** One pair folder joins the project. Returns the scope it went to. */
async function joinPair(domain, from, to, scope, machine) {
  const src = resolveInsideState(domain, `${from}/${scope}/${machine}`);
  const at = (s) => resolveInsideState(domain, `${to}/${s}/${machine}`);
  let dstScope = scope;
  let dst = at(scope);
  if (!src || !dst) return null;
  if (await isDir(dst)) {
    const [a, b] = await Promise.all([lf(path.join(src, JOURNAL_FILENAME)), lf(path.join(dst, JOURNAL_FILENAME))]);
    if (a && b && a.startsWith(b)) {
      // The arriving history goes on from the one here: its files are the newer ones.
      for (const e of await readdir(src, { withFileTypes: true })) if (e.isFile()) await rename(path.join(src, e.name), path.join(dst, e.name));
      await rmdir(src).catch(() => {});
      return scope;
    }
    if (a && b.startsWith(a)) { await rm(src, { recursive: true, force: true }); return scope; }   // all of it is here already
    for (let n = 1; n < 100 && await isDir(dst); n++) {
      dstScope = slugSegment(`${scope}-from-${from}`.slice(0, 60) + (n > 1 ? `-${n}` : ''));
      dst = at(dstScope);
      if (!dst) return null;
    }
    if (await isDir(dst)) return null;
  }
  await mkdir(path.dirname(dst), { recursive: true });
  await rename(src, dst);
  return dstScope;
}

/**
 * After a backup: what arrived, or was left, under a former name joins its
 * project, and this computer's settings follow. Best effort, never throws.
 * → [{ domain, from, to, joined }] (joined: how many handoffs moved)
 */
export async function settleFormerNames() {
  const done = [];
  let all = [];
  try { all = await listDomains(); } catch { return done; }
  for (const domain of all) {
    try {
      if (await isDomainReadonly(domain)) continue;
      for (const [from, to] of await claims(domain)) {
        if (from === domain || await isMade(domain, from)) continue;
        await carrySettings(domain, from, to);
        const root = resolveInsideState(domain, from);
        if (!root || !(await isDir(root))) continue;
        let joined = 0;
        const release = await acquireFileLock(domainPath(domain), { op: 'join-former-name' });
        if (!release) continue;                       // a write is going: the next backup does it
        try {
          for (const scope of await dirs(root)) {
            if (scope === FOUNDATIONS_DIRNAME) continue;
            for (const machine of await dirs(path.join(root, scope))) {
              if (await joinPair(domain, from, to, scope, machine)) joined++;
            }
            await rmdir(path.join(root, scope)).catch(() => {});
          }
          await rmdir(root).catch(() => {});          // only when nothing is left in it
        } finally { await release(); }
        if (joined) done.push({ domain, from, to, joined });
      }
    } catch { /* this domain waits for the next backup */ }
  }
  return done;
}
