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
 * a handoff of its own, `<name>-from-<old>`. The old name's foundation
 * documents join through the store and files at its root move along (v4.20.0,
 * AUDIT420-1 #3): never over another file; another text is kept beside it as
 * `<name>-from-<old>.md`.
 *
 * Reachable from mcp/: never writes to stdout, no git, no network.
 */
import path from 'path';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { readFile, readdir, lstat, mkdir, rename, rm, rmdir, stat } from 'fs/promises';
import { listDomains, domainPath, isDomainReadonly } from './files.js';
import { acquireFileLock } from './write-registry.js';
import {
  isSafeSegment, slugSegment, stateRoot, resolveInsideState, setFormerNames, saveFoundation,
  BRIEF_FILENAME, PROJECT_META_FILENAME, FOUNDATIONS_DIRNAME, JOURNAL_FILENAME, MAX_PROJECT_META_BYTES,
} from './working-state.js';
import { HANDOFFS_DIRNAME, parseDayName, splitDay } from './handoff-format.js';
import { rewriteDay } from './handoff-files.js';
import { mergeHandoffFile } from './sync-records.js';
import { mergeStartedFile } from './start-record.js';
import { writeFileAtomic } from './atomic-write.js';
import { getProjectRepos, setProjectRepo, getKnownProjectCopies } from './config.js';
import { forgetSetupReading } from './setup-readings.js';
import { getTrashDir } from './paths.js';
import { readTeamLeft, addTeamLeft } from './team-choices.js';
import { WORKERS_FILENAME, MAX_WORKERS_FILE_BYTES, validateWorkersFile, parseIsoMs } from './workers.js';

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
/** The names this project had and nobody has since: what lies in Backup's history under them is this project's. */
export async function formerNamesOf(domain, project) {
  const out = [];
  for (const [from, to] of await claims(domain)) if (to === project && !(await isMade(domain, from))) out.push(from);
  return out;
}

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

/**
 * v4.21.0 (F7): does `said` ("domain/name", or the bare name, read from a
 * folder's .curator-project or Curator section) name a project that was
 * DELETED on this computer: it is in The Curator's Trash (its origin record
 * names it), no folder of that name is in its domain's state (no project,
 * not even another computer's handoff), and no project there was called so
 * before? A folder marked for a deleted project is then this project's to
 * mark, through the same previewed step as a former name. A name this
 * computer never had (another person's project, a project not backed up
 * here yet) is NEVER gone: it stays "another project". Sync: the installer
 * asks it while it plans. Never throws; false when unsure.
 */
/**
 * Is `domain/name` a project in The Curator's Trash on this computer, or a name it had before it was
 * renamed (AUDIT421 I5)? Only an origin record's CONTENT is proof, never its file name: `a--b`'s project
 * `c` is not `a`'s `b--c`. Sync, small.
 */
function deletedHere(domain, name) {
  try {
    const dir = path.join(getTrashDir(), 'projects');
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.origin.json') || !f.startsWith(`${domain}--`)) continue;
      try {
        const o = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
        if (o && o.domain === domain && (o.project === name || formerNamesIn(o, o.project).includes(name))) return true;
      } catch { /* unreadable: not proof */ }
    }
  } catch { /* no trash */ }
  return false;
}

export function nameIsGone(domain, said) {
  try {
    if (typeof said !== 'string' || !said) return false;
    const m = /^([^/]+)\/([^/]+)$/.exec(said);
    const d = m ? m[1] : domain;
    const n = m ? m[2] : said;
    if (!isSafeSegment(d) || !isSafeSegment(n) || n === d) return false;
    const abs = resolveInsideState(d, n);
    if (!abs || existsSync(abs)) return false;
    if (!deletedHere(d, n)) return false;
    const root = stateRoot(d);
    let names = [];
    try { names = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && isSafeSegment(e.name)).map((e) => e.name); } catch { names = []; }
    for (const p of names) {
      const meta = resolveInsideState(d, `${p}/${PROJECT_META_FILENAME}`);
      try {
        if (meta && statSync(meta).size <= MAX_PROJECT_META_BYTES && formerNamesIn(JSON.parse(readFileSync(meta, 'utf8')), p).includes(n)) return false;
      } catch { /* no record */ }
    }
    return true;
  } catch { return false; }
}

/**
 * v4.21.0 (F4, F7): how a name read from a project's folder stands, for the
 * words every screen says: 'former' (this project's own earlier name: agents
 * still find it), 'gone' (no such project here any more), 'other' (another
 * project, or one this computer cannot place). Sync. Never throws.
 */
export function nameStanding(domain, project, said) {
  if (wasNamed(domain, project, said)) return 'former';
  return nameIsGone(domain, said) ? 'gone' : 'other';
}

/**
 * AUDIT421 I4: this computer's record of a project's code folder under `name`, set or cleared, for a
 * project that is only now made, renamed or restored under it. A record left under a free name (a
 * project deleted before v4.21.0, or on another computer) belongs to nobody and is never inherited.
 * Never throws. → 'set' | 'none' | 'kept' (the settings file could not be written)
 */
export function putFolderRecord(domain, name, folder = null, knownCopies = []) {
  try { setProjectRepo(domain, name, folder || null, { knownCopies }); return folder ? 'set' : 'none'; } catch { return 'kept'; }
}

/** This computer's record of a project's code folder and its known copies. Never throws. */
export function folderRecordOf(domain, project) {
  try {
    const folder = getProjectRepos()[`${domain}/${project}`] || null;
    return { folder, knownCopies: folder ? getKnownProjectCopies(domain, project) : [] };
  } catch { return { folder: null, knownCopies: [] }; }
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
      // The new one first: a failure in between leaves two records, never none. Its known copies go with it (M10).
      if (!repos[newKey]) setProjectRepo(domain, to, repos[oldKey], { knownCopies: getKnownProjectCopies(domain, from) });
      setProjectRepo(domain, from, null);
      folder = 'moved';
    }
  } catch { folder = 'kept'; }
  try { if (readTeamLeft().includes(oldKey)) await addTeamLeft([newKey]); } catch { /* the choice is asked again */ }
  await forgetSetupReading(domain, from);
  return { folder };
}

const lf = async (abs) => { try { return (await readFile(abs, 'utf8')).replace(/\r\n/g, '\n'); } catch { return ''; } };

async function inspectWorkersFile(abs) {
  let lst;
  try {
    lst = await lstat(abs);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) return { status: 'missing' };
    return { status: 'unreadable' };
  }
  if (lst.isSymbolicLink() || !lst.isFile() || lst.size > MAX_WORKERS_FILE_BYTES) {
    return { status: 'unreadable' };
  }
  let text;
  try {
    text = await readFile(abs, 'utf8');
  } catch {
    return { status: 'unreadable' };
  }
  const v = validateWorkersFile(text);
  if (v.ok) return { status: 'ok', savedMs: parseIsoMs(v.file.saved) ?? -Infinity };
  if (v.newer) return { status: 'newer', v: v.v };
  return { status: 'unreadable' };
}

/**
 * Reconcile `workers.json` when two pair folders join: the copy with the later
 * `saved` timestamp survives regardless of which journal won; a newer-format or
 * unreadable copy is never destroyed by a readable older one (kept at
 * `workers.json` or beside it under another name).
 */
async function mergePairWorkersFile(src, dst, from) {
  const srcWorkers = path.join(src, WORKERS_FILENAME);
  const dstWorkers = path.join(dst, WORKERS_FILENAME);
  const [srcInfo, dstInfo] = await Promise.all([
    inspectWorkersFile(srcWorkers),
    inspectWorkersFile(dstWorkers),
  ]);
  if (srcInfo.status === 'missing') return;
  if (dstInfo.status === 'missing') {
    await rename(srcWorkers, dstWorkers);
    return;
  }
  if (await sameBytes(srcWorkers, dstWorkers)) {
    await rm(srcWorkers, { force: true });
    return;
  }
  if (srcInfo.status === 'ok' && dstInfo.status === 'ok') {
    if (srcInfo.savedMs > dstInfo.savedMs) {
      await rename(srcWorkers, dstWorkers);
    } else {
      await rm(srcWorkers, { force: true });
    }
    return;
  }

  // At least one side is newer-format or unreadable: keep BOTH, never destroy either.
  const srcTakesMain = (srcInfo.status === 'newer' && (dstInfo.status !== 'newer' || srcInfo.v > dstInfo.v))
    || (srcInfo.status === 'ok' && dstInfo.status === 'unreadable');
  const aside = await freeBeside(dst, WORKERS_FILENAME, from);
  if (!aside) return; // no free name: leave both untouched
  const asideAbs = path.join(dst, aside);
  if (srcTakesMain) {
    try {
      await rename(dstWorkers, asideAbs);
      await rename(srcWorkers, dstWorkers);
    } catch {
      // If dst could not be moved aside, keep dst untouched and save src beside it.
      await rename(srcWorkers, asideAbs).catch(() => {});
    }
  } else {
    await rename(srcWorkers, asideAbs).catch(() => {});
  }
}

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
      // The arriving history goes on from the one here: its files are the newer ones,
      // except workers.json which is chosen by its own `saved` timestamp and format safety.
      await mergePairWorkersFile(src, dst, from);
      for (const e of await readdir(src, { withFileTypes: true })) {
        if (e.isFile() && e.name !== WORKERS_FILENAME) await rename(path.join(src, e.name), path.join(dst, e.name));
      }
      await rmdir(src).catch(() => {});
      return scope;
    }
    if (a && b.startsWith(a)) {
      await mergePairWorkersFile(src, dst, from);
      await rm(src, { recursive: true, force: true });
      return scope;
    }   // all of it is here already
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

/** A free name beside `dir`: `<stem>-from-<old><ext>`, then -2, -3 … (never an existing file). */
async function freeBeside(dir, name, from) {
  const ext = path.extname(name); const stem = name.slice(0, name.length - ext.length);
  for (let n = 1; n < 100; n++) {
    const cand = `${stem}-from-${from}${n > 1 ? `-${n}` : ''}${ext}`;
    if (!existsSync(path.join(dir, cand))) return cand;
  }
  return null;
}
const sameBytes = async (a, b) => { try { return (await readFile(a)).equals(await readFile(b)); } catch { return false; } };

/**
 * AUDIT420-1 #3: the foundation documents a former name holds join the
 * project through the store (so its documents list has them): a document the
 * project lacks keeps its name, the same text is not kept twice, another text
 * is kept as `<name>-from-<old>.md`. Never overwrites. A document the store
 * refuses stays where it is (on disk, in the backup). Outside the domain lock:
 * the store takes it. → how many joined.
 */
async function joinFoundations(domain, from, to) {
  const src = resolveInsideState(domain, `${from}/${FOUNDATIONS_DIRNAME}`);
  const dst = resolveInsideState(domain, `${to}/${FOUNDATIONS_DIRNAME}`);
  if (!src || !dst || !(await isDir(src))) return 0;
  let roles = {};
  try {
    const m = JSON.parse(await readFile(path.join(src, 'manifest.json'), 'utf8'));
    for (const d of (Array.isArray(m.documents) ? m.documents : [])) if (d && typeof d.slug === 'string') roles[d.slug] = d.role;
  } catch { roles = {}; }
  let joined = 0;
  for (const e of await readdir(src, { withFileTypes: true }).catch(() => [])) {
    if (!e.isFile() || !e.name.endsWith('.md')) continue;
    const at = path.join(src, e.name);
    if (await sameBytes(at, path.join(dst, e.name))) { await rm(at, { force: true }); joined++; continue; }
    const name = existsSync(path.join(dst, e.name)) ? await freeBeside(dst, e.name, from) : e.name;
    if (!name) continue;
    let text;
    try { text = await readFile(at, 'utf8'); } catch { continue; }
    const r = await saveFoundation(domain, to, { slug: name, role: roles[e.name] || 'other', text }).catch(() => null);
    if (r && r.ok) { await rm(at, { force: true }); joined++; }
  }
  // Only a documents list is left: every document it named has joined.
  const left = (await readdir(src).catch(() => ['?'])).filter((n) => n !== 'manifest.json');
  if (!left.length) await rm(src, { recursive: true, force: true });
  return joined;
}

/** Without one it is a person's own text under such a name: kept beside, never joined. */
const holdsASave = async (f) => splitDay((await readFile(f)).toString('latin1')).blocks.length > 0;
/** The day files of kept handoffs (v4.24.1): one the project lacks moves, two of one name become one with the saves of both. */
async function joinDayFiles(domain, from, to) {
  const src = resolveInsideState(domain, `${from}/${HANDOFFS_DIRNAME}`);
  const dst = resolveInsideState(domain, `${to}/${HANDOFFS_DIRNAME}`);
  if (!src || !dst) return 0;
  let n = 0;
  // `.joining`: one this step had set aside when it was cut off. Those first: setting the next one aside would replace it.
  const late = (e) => (e.name.endsWith('.joining') ? 0 : 1);
  for (const e of (await readdir(src, { withFileTypes: true }).catch(() => [])).sort((a, b) => late(a) - late(b))) {
    if (!e.isFile()) continue;
    const day = e.name.replace(/\.joining$/, ''); const name = parseDayName(day) ? day : e.name;
    const at = path.join(src, e.name); let into = path.join(dst, name);
    await mkdir(dst, { recursive: true });
    if (parseDayName(name) && existsSync(into) && (await holdsASave(at) || await holdsASave(into))) {
      // Set aside first: a save that is just being added to it finds it gone and is written again (handoff-files.js), so
      // nothing goes with the file that was not read.
      const aside = name === e.name ? `${at}.joining` : at;
      if (aside !== at) await rename(at, aside);
      const more = await readFile(aside);
      await rewriteDay(into, (had) => mergeHandoffFile(null, had, more));
      await rm(aside, { force: true });
    } else {
      if (existsSync(into)) { const free = await sameBytes(at, into) ? null : await freeBeside(dst, e.name, from); if (!free) { await rm(at, { force: true }); continue; } into = path.join(dst, free); }
      await rename(at, into);
    }
    n++;
  }
  return n;
}

/** `started` (and the `orchestration` that goes with it) of the project.json at `from` joins the one at `to`; nothing else of it. */
async function joinStarted(from, to) {
  const theirs = await readFile(from).catch(() => null);
  const ours = await readFile(to).catch(() => null);
  if (!theirs || !ours) return;
  let isRecord = false;
  try { isRecord = JSON.parse(theirs.toString('utf8')).started !== undefined; } catch { /* no record in it */ }
  if (!isRecord) return;
  const joined = mergeStartedFile(null, ours, theirs, ours);
  if (!joined.equals(ours)) await writeFileAtomic(to, joined);
}

/** Files at the root of the old folder (not its brief): moved, never over another; another text beside. */
async function joinRootFiles(domain, from, to) {
  const src = resolveInsideState(domain, from);
  const dst = resolveInsideState(domain, to);
  if (!src || !dst) return 0;
  let n = 0;
  for (const e of await readdir(src, { withFileTypes: true }).catch(() => [])) {
    if (!e.isFile() || e.name === BRIEF_FILENAME) continue;
    const at = path.join(src, e.name);
    if (await sameBytes(at, path.join(dst, e.name))) { await rm(at, { force: true }); continue; }
    // v4.26.0: what was started, or undone, on the other computer under the old name joins the project's own record (the
    // higher version holds): in a file beside it an Undo would be read by nobody, and the start would go on.
    if (e.name === 'project.json') await joinStarted(at, path.join(dst, e.name));
    const name = existsSync(path.join(dst, e.name)) ? await freeBeside(dst, e.name, from) : e.name;
    if (!name) continue;
    await rename(at, path.join(dst, name)); n++;
  }
  return n;
}

/** What is under the former name `from` joins `to`, and this computer's settings follow. → how many joined (0: nothing, or a write is going). */
async function joinFormerName(domain, from, to) {
  if (from === domain || await isMade(domain, from)) return 0;
  await carrySettings(domain, from, to);
  const root = resolveInsideState(domain, from);
  if (!root || !(await isDir(root))) return 0;
  let joined = await joinFoundations(domain, from, to);
  const release = await acquireFileLock(domainPath(domain), { op: 'join-former-name' });
  if (!release) return joined;                  // a write is going: the next backup does it
  try {
    for (const scope of await dirs(root)) {
      if (scope === FOUNDATIONS_DIRNAME) continue;
      if (scope === HANDOFFS_DIRNAME) joined += await joinDayFiles(domain, from, to);
      for (const machine of await dirs(path.join(root, scope))) {
        if (await joinPair(domain, from, to, scope, machine)) joined++;
      }
      await rmdir(path.join(root, scope)).catch(() => {});
    }
    joined += await joinRootFiles(domain, from, to);
    await rmdir(root).catch(() => {});          // only when nothing is left in it
  } finally { await release(); }
  return joined;
}

/**
 * AUDIT421 I5: before a project goes to the Trash, what is left under its former names (another
 * computer's handoff that arrived before the rename did) joins it, so it goes too and no folder under an
 * old name is left to take saves. → its former names
 */
export async function joinFormerNamesOf(domain, project) {
  const mine = [];
  for (const [from, to] of await claims(domain)) {
    if (to !== project) continue;
    mine.push(from);
    await joinFormerName(domain, from, to);
  }
  return mine;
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
        const joined = await joinFormerName(domain, from, to);
        if (joined) done.push({ domain, from, to, joined });   // handoffs, documents and files that joined
      }
    } catch { /* this domain waits for the next backup */ }
  }
  return done;
}
