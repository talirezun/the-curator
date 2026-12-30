/**
 * src/brain/start-check.js — v4.26.0: may this list be started here, now? LOOKS ONLY; it writes nothing, starts nothing.
 *
 * Asked for the page, for the ticket, and once more by the press itself (start-run.js). NOTHING THAT EXISTS IS EVER
 * ADOPTED: a brain that gets made, the project and the folder must be new. Names are compared after NFC and without case,
 * against what `readdir` gives, because on a Mac `Yoga` opens `yoga` and on Windows `yoga.` does too.
 *
 * A brain he already has is taken only under its exact name, as the very folder that was shown (`<device>:<inode>`), and
 * only when its CLAUDE.md, read ONCE, says nothing against it.
 *
 * What it cannot look into (a disk that is gone, Backup that gives no answer) is a refusal, never a yes.
 */
import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { getDomainsDir, isAbsoluteRepoPath } from './config.js';
import { listDomains, parseReadonlyFlag } from './files.js';
import { cloudMark } from './cloud-brain.js';
import { formerNamesIn } from './project-names.js';
import { installIdAvailable, listProjects } from './working-state.js';
import { hasActiveWrites, isUpdateInProgress } from './write-registry.js';
import { getSyncJob } from './sync-job.js';
import { canonical, listHash } from './start-list.js';
import { halfwayRuns, isAnyWorkedOn } from './start-runs.js';
import { P, defaultIO, isUnderHome } from './setup-install/common.js';
import { currentSection, leadLine, markerLineFor, repoPlaceRefusal } from './setup-install/section-write.js';

const SENTENCES = Object.freeze({
  'brain-exists': 'You already have a brain called {name}.',
  'brain-missing': 'There is no brain called {name} in your knowledge folder.',
  'brain-moved': 'The brain {name} is not the same one any more. Look again.',
  'brain-read-only': '{name} is read-only, so no project can go in there.',
  'brain-from-phone': '{name} was started from Claude or ChatGPT. A list cannot add a project there yet.',
  'brain-damaged': '{name} cannot be read as a brain, so nothing goes in there.',
  'project-name-taken': 'The brain {brain} already uses the name {name}.',
  'project-exists': 'You already have a project called {name}.',
  'folder-exists': '{parent} already has a folder called {name}.',
  'no-parent': 'Choose the folder for your projects first.',
  'parent-gone': 'The folder for your projects is not there any more. Choose it again.',
  'folder-refused': 'A project cannot live there.',
  'no-identity': 'This computer has no name of its own yet. Start The Curator again.',
  busy: 'The Curator is writing or backing up just now. Try again in a moment.',
  halfway: 'Another start stopped halfway. Finish or undo it first.',
  list_changed: 'The list has changed. Look again.',
  // Not in the contract's table: a start that stopped, and what was done to it since.
  'project-missing': 'The project {name} is not in the brain {brain} any more.',
  'project-changed': 'The project {name} has changed since the start. Nothing was written over it.',
  'run-unknown': 'There is no such start on this computer.',
  'run-unreadable': 'The note of this start cannot be read, so it cannot be finished.',
  'run-over': 'This start was undone.',
  'run-done': 'This start is finished already. Look again.',
});

/** A refusal in the contract's words. */
export function startRefusal(reason, say = {}) {
  return { ok: false, reason, error: SENTENCES[reason].replace(/\{(\w+)\}/g, (_, k) => String(say[k] ?? '')) };
}

export const foldName = (s) => String(s).normalize('NFC').toLowerCase();

/** A folder's identity: `{id: '<device>:<inode>', ino, born}`, or null when it is no folder of its own (a link too). */
export function folderIdentity(abs) {
  try {
    const st = lstatSync(abs, { bigint: true });
    return st.isDirectory() ? { id: `${st.dev}:${st.ino}`, ino: String(st.ino), born: String(st.birthtimeMs) } : null;
  } catch { return null; }
}
/** The same folder? The device's number may change when the computer starts again; then the inode AND the birth must agree. */
export const sameFolder = (a, b) => !!a && !!b && (a.id === b.id || (a.ino === b.ino && a.born === b.born && a.born !== '0'));

/** Is something of this name in the folder, in any spelling? null when the folder cannot be listed. */
export async function nameIn(dir, name) {
  try { return (await readdir(dir)).some((n) => foldName(n) === foldName(name)); } catch (err) { return err && err.code === 'ENOENT' ? false : null; }
}

/** What the page drew, in one hash: when this is another, the person has not seen it. */
export function startBasis({ hash, sentAs, parent, connect, instructions, brainFacts }) {
  return createHash('sha256').update(canonical({ hash, sentAs, parent: parent ?? null, connect, instructions, brainFacts }), 'utf8').digest('hex');
}

/** Is somebody writing just now? Sync, so that nothing can begin between the answer and the press's own mark. */
export function isBusyNow() { return !!getSyncJob().running || hasActiveWrites() || isUpdateInProgress() || isAnyWorkedOn(); }

/** CLAUDE.md, read once: null when it is fine, else the code. */
async function schemaProblem(dir) {
  let text;
  try {
    const file = path.join(dir, 'CLAUDE.md');
    if (!(await lstat(file)).isFile()) return 'brain-damaged';
    text = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file));   // drops a byte order mark
  } catch { return 'brain-damaged'; }
  if (!text.trim() || text.includes('\0')) return 'brain-damaged';
  const lines = text.split(/\r?\n/);
  const opens = /^---[ \t]*$/.test(lines[0]);
  const end = opens ? lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/.test(l)) : -1;
  // The parser knows only a bare `---`; a space behind it must not turn a read-only brain into a writable one.
  if (parseReadonlyFlag(text) || (end > 0 && parseReadonlyFlag(['---', ...lines.slice(1, end), '---', ''].join('\n')))) return 'brain-read-only';
  if (cloudMark(text).marked) return 'brain-from-phone';
  return opens && end < 0 ? 'brain-damaged' : null;
}

/** A brain he has: may a project go in there? `brainId`: the one that was shown. → {reason|null, id|null} */
export async function checkOwnBrain(brain, { brainId = null } = {}) {
  const root = getDomainsDir();
  const dir = path.join(root, brain);
  let there = false;
  try { there = (await readdir(root)).includes(brain); } catch { there = false; }   // letter for letter
  const me = there ? folderIdentity(dir) : null;
  if (!me) return { reason: 'brain-missing', id: null };
  if (brainId && me.id !== brainId) return { reason: 'brain-moved', id: me.id };
  // Without a CLAUDE.md the app does not call it a brain at all; one that is there and cannot be opened is damaged.
  try { await lstat(path.join(dir, 'CLAUDE.md')); } catch (err) { if (err && err.code === 'ENOENT') return { reason: 'brain-missing', id: me.id }; }
  let reason = await schemaProblem(dir);
  if (!reason && !folderIdentity(path.join(dir, 'wiki'))) reason = 'brain-damaged';
  if (!reason) {
    try { await readdir(path.join(dir, 'state')); if (!folderIdentity(path.join(dir, 'state'))) reason = 'brain-damaged'; } catch (err) {
      // Nothing there at all is fine; a link that leads nowhere says ENOENT too.
      let entry = true;
      try { await lstat(path.join(dir, 'state')); } catch (e) { entry = !(e && e.code === 'ENOENT'); }
      if (entry || !err || err.code !== 'ENOENT') reason = 'brain-damaged';
    }
  }
  return { reason, id: me.id };
}

/** Nothing called so may be in the knowledge folder, nor in what Backup last saw. → code or null */
export async function checkNewBrain(brain, deps) {
  const root = getDomainsDir();
  // A knowledge folder that is not there (a disk that is not connected) is never made here.
  if (!root || !folderIdentity(await realpath(root).catch(() => ''))) return 'busy';
  const here = await nameIn(root, brain);
  if (here) return 'brain-exists';
  const held = here === null ? 'unknown' : await deps.heldByBackup(brain);
  return held === 'yes' ? 'brain-exists' : held === 'no' ? null : 'busy';
}

/** Is the project's name free in the chosen brain? `newBrain:false` only. → code or null */
export async function checkNameInBrain(brain, project, deps) {
  const state = path.join(getDomainsDir(), brain, 'state');
  const taken = await nameIn(state, project);
  if (taken === null) return 'brain-damaged';
  if (taken) return 'project-name-taken';
  for (const n of await readdir(state).catch(() => [])) {
    // `createProject` would take a former name away from the project that had it, and so write into that one.
    const meta = await readFile(path.join(state, n, 'project.json'), 'utf8').then(JSON.parse).catch(() => null);
    if (meta && formerNamesIn(meta, n).some((f) => foldName(f) === foldName(project))) return 'project-name-taken';
  }
  const held = await deps.heldByBackup(`${brain}/state/${project}`);
  return held === 'yes' ? 'project-name-taken' : held === 'no' ? null : 'busy';
}

/**
 * Agents ask for a project by its name alone, and a brain's name is its own project's name. So the project's name may be
 * neither a project nor a brain anywhere, and a new brain may not take the name of a project he has. → {reason, name} or null
 * `ownBrain` (Finish): the new brain is there already, made by the run, so its own name does not speak against itself.
 * `ownProject` (Finish): nor does the place in that brain where the run had begun to make the project.
 */
export async function checkProjectEverywhere({ brain, newBrain, project }, { ownBrain = false, ownProject = false } = {}) {
  const want = foldName(project);
  const other = newBrain ? foldName(brain) : null;
  for (const d of await listDomains()) {
    const mine = ownBrain && d === brain;
    if (foldName(d) === want) return { reason: 'project-exists', name: project };
    const names = new Set((await listProjects(d, { namesOnly: true })).projects.map((p) => p.project));
    // The list is capped and leaves out what it cannot address; the folder itself says the rest.
    const state = path.join(getDomainsDir(), d, 'state');
    for (const e of await readdir(state, { withFileTypes: true }).catch(() => [])) {
      if (!e.isDirectory() || (foldName(e.name) !== want && foldName(e.name) !== other)) continue;
      const inside = await readdir(path.join(state, e.name)).catch(() => ['project.md']);
      if (inside.includes('project.md') || inside.includes('project.json')) names.add(e.name);
    }
    for (const n of names) {
      if (ownProject && d === brain && n === project) continue;
      if (foldName(n) === want) return { reason: 'project-exists', name: project };
      if (!mine && other !== null && foldName(n) === other) return { reason: 'project-exists', name: brain };
    }
  }
  return null;
}

/** Where the new folder will stand. → {reason|null, abs|null} */
export async function checkFolder(parent, folder, { platform, home, io = defaultIO() }, { mayExist = false } = {}) {
  if (typeof parent !== 'string' || !parent) return { reason: 'no-parent', abs: null };
  if (!isAbsoluteRepoPath(parent)) return { reason: 'folder-refused', abs: null };
  const PP = P(platform, home || parent);
  const abs = PP.join(PP.resolve(parent), folder);
  let real;
  try { real = await realpath(parent); if (!(await lstat(real)).isDirectory()) throw new Error('no folder'); await readdir(real); } catch { return { reason: 'parent-gone', abs }; }
  const homeReal = home ? await realpath(home).catch(() => home) : null;
  const place = { home, domainsDir: getDomainsDir(), platform, io };
  if (!homeReal || !isAbsoluteRepoPath(abs) || !isUnderHome(homeReal, PP.join(real, folder), platform)
    || repoPlaceRefusal(real, place) || repoPlaceRefusal(PP.join(real, folder), place)) return { reason: 'folder-refused', abs };
  if (mayExist) return { reason: null, abs };
  const taken = await nameIn(real, folder);
  return { reason: taken === null ? 'parent-gone' : taken ? 'folder-exists' : null, abs };
}

const NEEDED = ['buildSetupInput', 'planSetup', 'fingerprintPlan', 'applySetup', 'installerCtx'];
/** Is everything handed in that a start asks? A missing look would be a yes nobody gave. */
export function depsComplete(deps) {
  return !!deps && !!deps.installer && NEEDED.every((k) => typeof deps.installer[k] === 'function')
    && typeof deps.heldByBackup === 'function' && typeof deps.ticked === 'function';
}

/**
 * Where the agents of a list look for their instructions. The Claude app's Code tab is Claude Code, and that reads CLAUDE.md;
 * all others read AGENTS.md. One file holds the section, `also` are those that only lead to it: nobody reads it twice.
 */
export const readersOf = (l) => [...new Set(rolesOf(l).map((h) => (h === 'claude-desktop' ? 'claude-code' : h)))];
export function filesFor(readers, chosen = null) {
  const file = readers.some((h) => h !== 'claude-code') ? 'AGENTS.md' : chosen || 'CLAUDE.md';
  return { file, also: file === 'AGENTS.md' && readers.includes('claude-code') ? [{ file: 'CLAUDE.md', text: `${leadLine(file)}\n` }] : [] };
}

export const WRITES = new Set(['add', 'update']);
const rolesOf = (l) => [...new Set([l.plans, ...l.builds, ...l.checks])];

/** What Setup would do for the roles: who gets connected, which instructions go into the folder. Plans only. */
async function installerFacts(list, repo, { buildSetupInput, planSetup, fingerprintPlan }) {
  const { brain, project } = list;
  const harnesses = rolesOf(list);
  const input = await buildSetupInput({ harnesses, role: 'build', domain: brain, project }, { repoOverride: repo });
  const tools = { ...input, domain: undefined, project: undefined, repo: undefined, domainNeeded: false, parts: ['mcp', 'skills'], instructionFiles: undefined };
  const need = new Set();
  for (const it of planSetup(tools).items) {
    const mcp = it.part === 'mcp' && !it.stray;
    if (mcp ? it.action !== 'none' : WRITES.has(it.action)) for (const h of it.harnesses || [it.harness]) need.add(h);
  }
  const connect = harnesses.filter((h) => need.has(h));
  const { file, also } = filesFor(readersOf(list), input.instructionFiles && input.instructionFiles[0]);
  return {
    input, connect,
    connectFp: connect.length ? fingerprintPlan(planSetup({ ...tools, harnesses: connect })) : null,
    instructions: { file, text: currentSection({ domain: brain, project }), marker: markerLineFor(brain, project), ...(also.length ? { also } : {}) },
  };
}

/**
 * `list` is one `readList` gave back. `brainId`: the brain that was shown (the press hands it in).
 * → { ok, problems:[{reason, error}], connect:[ids], instructions:{file,text,marker}, connectFp, brainFacts, basis }
 */
export async function checkStart({ list, sentAs, parent, brainId = null }, deps) {
  if (!depsComplete(deps)) return { ...startRefusal('busy'), problems: [startRefusal('busy')].map(({ reason, error }) => ({ reason, error })), connect: [], instructions: { file: null, text: null, marker: null }, connectFp: null, brainFacts: null, basis: null };
  const { brain, newBrain, project, folder } = list;
  const problems = [];
  const say = (reason, more = {}) => {
    const { error } = startRefusal(reason, { name: brain, brain, ...more });
    if (reason && !problems.some((p) => p.reason === reason && p.error === error)) problems.push({ reason, error });
  };
  let brainFacts = null;
  if (newBrain) {
    const r = await checkNewBrain(brain, deps);
    if (r) say(r);
  } else {
    const own = await checkOwnBrain(brain, { brainId });
    if (own.id) brainFacts = { id: own.id, onPhone: (await deps.ticked(brain)) === true };
    if (own.reason) say(own.reason);
    else { const r = await checkNameInBrain(brain, project, deps); if (r) say(r, { name: project }); }
  }
  const twin = await checkProjectEverywhere(list);
  if (twin) say(twin.reason, { name: twin.name });

  const repo = typeof parent === 'string' && parent ? path.join(parent, folder) : null;
  let facts = { input: null, connect: [], connectFp: null, instructions: { file: null, text: null, marker: null } };
  try { facts = await installerFacts(list, repo, deps.installer); } catch { say('busy'); }
  const world = facts.input || {};
  const place = await checkFolder(parent, folder, { platform: world.platform || process.platform, home: world.home || null, io: world.io });
  if (place.reason && (facts.input || place.reason === 'no-parent' || place.reason === 'parent-gone')) say(place.reason, { name: folder, parent });

  if (!installIdAvailable()) say('no-identity');
  if (isBusyNow()) say('busy');
  try { if (halfwayRuns().length) say('halfway'); } catch { say('busy'); }

  const { connect, connectFp, instructions } = facts;
  const basis = startBasis({ hash: listHash(list), sentAs, parent: parent ?? null, connect, instructions, brainFacts });
  return { ok: problems.length === 0, problems, connect, instructions, connectFp, brainFacts, basis };
}
