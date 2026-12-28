/**
 * src/brain/cloud-home-gate.js: may this text from the phone be written HERE, now?
 *
 * Claude and ChatGPT save on the person's own server: pages, a brief and notes into a brain started there (a "cloud
 * brain"), and only notes into some projects from home. The server's gate (cloud/worker/gate.js) has asked who may write
 * where, but days ago and with an old list. Since then the person may have renamed or deleted a brain, unticked it, or
 * turned a project into a Team project. So the same question is asked again here, against the folders as they are NOW.
 *
 * THE EXPENSIVE MISTAKE IS A YES TOO MANY: a text of an AI agent in a brain, a Team project or a copy of a Shared Brain
 * where the person never allowed it, and from there with the next backup on every computer. A no loses nothing: the
 * caller keeps the text and shows it. Hence the one principle of this file:
 *
 *   A YES NEEDS EVERYTHING READ AND EVERYTHING KNOWN. What is unreadable, doubled, unnamed or unknown is a no.
 *
 * WHO IS MEANT. A cloud brain is found by the id in its CLAUDE.md, never by a name: names change at home, and a home
 * brain may have the old one today. A brain from home is found by its exact name, for it has nothing else.
 *
 * TWO CALLERS, ONE ANSWER. handoffProjects() makes the list the server admits notes by, mayMake() asks again before the
 * write. Both get their answer from `homeProjects` and `projectNow`. With a second copy of a rule the server would
 * promise what is refused here, or leave out what would be right.
 *
 * WHAT ONLY THE CALLER CAN KEEP
 *   - Ask for every save, right before it is made, never for several at once: the save before may have made the brain
 *     this one needs. For the same reason nothing is kept here between two calls. `read` hands in the brains as the caller read
 *     them: he reads them again when he made one, and before a no.
 *   - Hand in `ticked` (the brains ticked for Claude & ChatGPT) and `known` (do the ledgers know that this brain was made
 *     once?) as they are at that moment.
 *   - Write into the `domain` and `project` of the answer, never into the names in the save.
 *   - Leave out every task whose id, without the blanks around it, is in `notKept`.
 *   - Ask about a `start_project` until it is made, never again after that: it is the one yes into a brain that is not
 *     ticked, and from here "stopped before the tick" and "unticked since" look the same.
 *   - Hand in `scope` exactly as the app will write it: it is compared sign by sign.
 *   - Keep `where` on this computer: it can name a brain the person never ticked.
 *   - `left`: keep the whole text and show it. `waits`: the owner decides. `stop`: try again later; it is no verdict.
 *
 * It only reads. No clock, no output, no write: a project or brain that is gone is never made again from here.
 */

import { lstat, readdir, readFile } from 'fs/promises';
import path from 'path';
import { getDomainsDir } from './config.js';
import { domainPath, readSchema, parseReadonlyFlag } from './files.js';
import {
  listProjects, projectIsListed, readOrchestration, readTeam, stateRoot,
  BRIEF_FILENAME, MAX_PROJECTS_PER_DOMAIN, PROJECT_META_FILENAME,
} from './working-state.js';
import { SPEC_FILENAME } from './spec.js';
import { cloudMark, cloudPlaceOf } from './cloud-brain.js';

const TOOLS = ['start_project', 'save_project_brief', 'save_working_state', 'compile_to_wiki'];
const ID_RE = /^[0-9a-f]{8}$/;
const HOME = 'home:';
/** The app lists no more projects of one brain than this. Its own reason: the project is there, and nobody deleted it. */
const TOO_MANY = `more-than-${MAX_PROJECTS_PER_DOMAIN}-projects`;

const isText = (v) => typeof v === 'string';
const left = (why) => ({ ok: false, state: 'left', why });
const stop = (why, where) => ({ ok: false, state: 'stop', why, where });

/** Something that cannot be read right now. `why` and `where` go into a `stop`; `where` is a brain, or brain/project, never a path on the disk. */
class Unreadable extends Error {
  constructor(why, where) { super(`cloud-home-gate: ${why} (${where})`); this.why = why; this.where = where; }
}

// ── the brains, as they are now ──────────────────────────────────────────────

/**
 * Every folder that has a CLAUDE.md, with its text; `text: null` when that cannot be read.
 *
 * WHY NOT listDomains(): it leaves out in silence a folder it may not look into, and says "no brains" when the knowledge
 * folder itself is away (a drive not connected). Both are right for a screen and wrong here. The folder left out may
 * carry the same id, and "no brains" would turn every save into one whose brain is gone, and a new project into one to
 * be made on a drive that is not there. So only "there is no CLAUDE.md" makes a folder no brain.
 */
export async function allBrains() {
  let entries;
  try { entries = await readdir(getDomainsDir(), { withFileTypes: true }); } catch { throw new Unreadable('folder-unreadable', 'knowledge folder'); }
  const brains = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;      // as listDomains: no links, no .trash
    let text = null;
    try { text = await readSchema(e.name); } catch (err) { if (err && err.code === 'ENOENT') continue; }
    brains.push({ name: e.name, text });
  }
  return brains.sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The folders with this id. One that cannot be read may be the second one, so then there is no answer at all. */
function carrying(brains, id) {
  const closed = brains.find((b) => b.text === null);
  if (closed) throw new Unreadable('brain-unreadable', closed.name);
  return brains.filter((b) => cloudMark(b.text).id === id).map((b) => b.name);
}

/**
 * The names of ALL folders whose CLAUDE.md carries this id, sorted; [] for what is no id.
 * All, because two of them mean that nobody can say which one is meant. Throws when a CLAUDE.md cannot be read.
 * `read`: only for a list that is looked at (cloud-look.js lookList): it hands in what it has read a moment ago. Whoever
 * writes leaves it out, and the folders are read afresh for each save.
 */
export async function brainFolders(id, read = allBrains) {
  return isText(id) && ID_RE.test(id) ? carrying(await read(), id) : [];
}

/** The folder a brain has now, by the id its saves carry (`home:<name>` for one from home); null: none, or two. `former`: what the settings say of earlier names. */
export async function folderNow(id, former = {}) {
  const home = id.startsWith('home:') && (former[id.slice(5)] ?? null), names = home ? [home] : await brainFolders(id);
  return names.length === 1 ? names[0] : null;
}

/**
 * A read-only copy of a Shared Brain, by its name or by the flag. The app's parser knows no flag behind a byte order mark
 * or a `---` with blanks after it, while cloudMark() reads both; an editor that leaves one would open the copy.
 */
function isSharedCopy({ name, text }) {
  return /^shared-/i.test(name) || parseReadonlyFlag(text.replace(/^\ufeff/, '').replace(/^---[ \t]+$/gm, '---'));
}

// ── can it be read at all? ───────────────────────────────────────────────────
//
// The store never fails: a folder or file it cannot open looks to it like one that is not there, or like a damaged record.
// For a screen that is right. Here a locked file or a slow drive would become a verdict nobody asks about again ("the
// project is gone"), and a plan that cannot be opened would give out the tasks of the plan before it. So the places the
// store's answer stands on are opened here first. Not there is an answer; anything else is `stop`.

async function opened(read, where) {
  try { return await read(); } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw new Unreadable('project-unreadable', where);
  }
}
/** The names of the folders in `dir`, as the store counts them: no links, nothing with a dot in front. */
async function foldersIn(dir, where) {
  const entries = await opened(() => readdir(dir, { withFileTypes: true }), where);
  return (entries || []).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
}
const projectDir = (domain, project) => (project === domain ? stateRoot(domain) : path.join(stateRoot(domain), project));

/** The project's folder, its record and its brief (without which a brain's own project is not listed). */
async function projectOpens(domain, project) {
  const where = `${domain}/${project}`; const dir = projectDir(domain, project);
  const scopes = await foldersIn(dir, where);
  for (const file of [PROJECT_META_FILENAME, BRIEF_FILENAME]) await opened(() => readFile(path.join(dir, file)), where);
  return scopes;
}
/** Also the folder of every agent in it, with its Spec: the newest Spec is the plan, whoever wrote it. */
async function allOfProjectOpens(domain, project) {
  const where = `${domain}/${project}`; const dir = projectDir(domain, project);
  for (const scope of await projectOpens(domain, project)) {
    for (const machine of await foldersIn(path.join(dir, scope), where)) {
      await opened(() => readFile(path.join(dir, scope, machine, SPEC_FILENAME)), where);
    }
  }
}

/**
 * Is one of these folders of the brain a link? The app follows it, so the text would go where it leads: into another brain
 * the person never ticked, or a Team project there, although every question above was asked of this one. (A link deeper
 * down leads nobody out: linked projects are not listed, and the store refuses a path that leaves state/.)
 */
async function isLinked(domain, folders) {
  for (const folder of folders) {
    const at = await opened(() => lstat(path.join(domainPath(domain), ...folder.split('/'))), domain);
    if (at && at.isSymbolicLink()) return true;
  }
  return false;
}
const NOTES_GO_TO = ['state'];
const PAGES_GO_TO = ['wiki', 'wiki/entities', 'wiki/concepts', 'wiki/summaries'];

// ── one answer for the list and for the gate ─────────────────────────────────

/**
 * Which projects of this brain from home could take a note: `{ why }` for none of them, else `{ projects, others, more }`.
 * `lasting`, here and below: the no comes from something damaged or odd on this computer, which the list has to name.
 * `others`: names under state/ that are not listed, most of them no projects at all. `more`: the app's list was cut.
 */
async function homeProjects(brain, ticked) {
  if (isSharedCopy(brain)) return { why: 'shared-copy' };
  // `marked`, not `id`: also a damaged mark says that agents write there.
  if (cloudMark(brain.text).marked) return { why: 'cloud-brain' };
  if (!ticked.includes(brain.name)) return { why: 'not-ticked' };
  if (await isLinked(brain.name, NOTES_GO_TO)) return { why: 'linked-folder', lasting: 'linked-folder' };
  const folders = await foldersIn(stateRoot(brain.name), brain.name);
  // Names only: the facts beside them cost a read of every journal and are not asked for here.
  const listed = await listProjects(brain.name, { namesOnly: true });
  const projects = listed.projects.map((p) => p.project);
  return { projects, others: [brain.name, ...folders].filter((f) => !projects.includes(f)), more: listed.truncated };
}

/**
 * May a text of an agent go into this project, and which tasks are given to whom in `place`?
 * Throws when something of it cannot be read right now. Else `{ why }`, or `{ tasks }`: null when it is not under
 * Orchestrate (no plan, all tasks count), else a Map scope → ids.
 * A Map, because a scope can be called `constructor`.
 */
async function projectNow(domain, project, place) {
  await projectOpens(domain, project);
  // The team last: when it becomes a Team project between the two reads, the later answer is the one that counts.
  const orch = await readOrchestration(domain, project);
  const team = await readTeam(domain, project);
  // `ok` first: for a name the store cannot address readTeam says `none` too, and that is no "no team".
  if (!team.ok || !orch.ok) return { why: 'project-unreadable', lasting: 'project-unreadable' };
  // Everything but `none`, never a list of the bad ones: stopped, left, newer and unreadable have a team record as well.
  if (team.state !== 'none') return { why: 'team-project', ...(team.state === 'unreadable' ? { lasting: 'project-unreadable' } : {}) };
  // Nobody can say now whose the tasks are. The note waits: a refusal would never be asked about again.
  if (orch.error === 'spec-unreadable') throw new Unreadable('project-unreadable', `${domain}/${project}`);
  // An orchestration record that cannot be read says `on: false`, which would give everybody every task.
  if (orch.error) return { why: 'project-unreadable', lasting: 'project-unreadable' };
  if (!orch.on) return { tasks: null };
  await allOfProjectOpens(domain, project);

  const tasks = new Map();
  // Without a Spec, or with one of a newer app or without its head: an empty plan, which gives nobody a task.
  const planned = orch.spec && orch.spec.parsed.ok ? orch.spec.parsed.tasks : [];
  for (const task of planned) {
    for (const agent of [task.by, task.review]) {                  // the reviewer reports on it as well
      if (!agent || orch.excluded.includes(agent)) continue;
      const [scope, machine] = agent.split('/');
      if (machine !== place) continue;                             // the same app on a computer, or on another server
      if (!tasks.has(scope)) tasks.set(scope, []);
      if (!tasks.get(scope).includes(task.id)) tasks.get(scope).push(task.id);
    }
  }
  return { tasks };
}

/** The ids of the save's tasks that are not given to its scope. Ids without blanks: so the app keeps them. */
function tasksNotKept(given, scope, tasks) {
  if (given === null) return [];
  const mine = given.get(scope) || [];
  const ids = (Array.isArray(tasks) ? tasks : [tasks]).map((t) => t?.id).filter(isText).map((id) => id.trim());
  return [...new Set(ids.filter((id) => !mine.includes(id)))];
}

/** Silence is neither yes nor no: with one of these missing every answer would be a guess. */
function placeFrom(server, ticked) {
  const place = cloudPlaceOf(server);
  if (!place) throw new TypeError('cloud-home-gate: server must be the name of a server');
  if (!Array.isArray(ticked) || !ticked.every(isText)) throw new TypeError('cloud-home-gate: ticked must be the names of the ticked brains');
  return place;
}

// ── the list for the server ──────────────────────────────────────────────────

/**
 * The projects from home that take notes: [{ domain, project, tasks? }], sorted by domain, then project.
 * What cannot be read is left out, but not in silence: to the server a project that is missing is one the person does not
 * allow. The array has two fields, both [{ where, why }], which JSON does not carry:
 *   unread    cannot be opened right now. The caller must not publish this list: the next one may be whole.
 *   leftOut   will not get better by waiting: a damaged record, a linked folder, more projects than the app lists. The gate
 *             says no to these as well, so the list is right and can go out; the person should hear of them.
 * When the knowledge folder itself cannot be read it throws.
 */
export async function handoffProjects({ server, ticked } = {}) {
  const place = placeFrom(server, ticked);
  const list = []; list.unread = []; list.leftOut = [];
  const orUnread = async (ask) => {
    try { return await ask(); } catch (err) {
      if (!(err instanceof Unreadable)) throw err;
      list.unread.push({ where: err.where, why: err.why });
      return {};
    }
  };
  for (const brain of await allBrains()) {
    if (brain.text === null) {
      if (ticked.includes(brain.name)) list.unread.push({ where: brain.name, why: 'brain-unreadable' });
      continue;
    }
    const { projects = [], others = [], more, lasting } = await orUnread(() => homeProjects(brain, ticked));
    if (more || lasting) list.leftOut.push({ where: brain.name, why: lasting || TOO_MANY });
    // The brain's own project is not looked through as a whole: a closed folder inside another project is not its fault.
    for (const name of others) await orUnread(() => (name === brain.name ? projectOpens : allOfProjectOpens)(brain.name, name));
    for (const project of projects.sort()) {
      const now = await orUnread(() => projectNow(brain.name, project, place));
      if (now.lasting) list.leftOut.push({ where: `${brain.name}/${project}`, why: now.lasting });
      // `tasks: {}` and no `tasks` are opposites for the server: nobody has a task, and everybody has all.
      if ('tasks' in now) list.push({ domain: brain.name, project, ...(now.tasks ? { tasks: Object.fromEntries(now.tasks) } : {}) });
    }
  }
  return list;
}

// ── one save ─────────────────────────────────────────────────────────────────

/** A note into a project the person has. Nothing else goes into a brain from home, whatever the server let through. */
async function intoHome(save, place, ticked, read) {
  if (save.tool !== 'save_working_state') return left('not-from-here');
  const name = save.brain.slice(HOME.length);
  // Among the names that are there, never as a path: a Mac opens "Work" for "work", and `..` is a path too.
  const brain = (await read()).find((b) => b.name === name);
  if (!brain) return left('brain-gone');
  if (brain.text === null) return stop('brain-unreadable', name);
  const { why, projects, others, more } = await homeProjects(brain, ticked);
  if (why) return left(why);
  // Listed now, or no: saving a note under a name that is gone would make the project again.
  if (!projects.includes(save.project)) {
    // Not listed is "gone" only when everything under that name can be opened, and when the list was not cut before it.
    if (others.includes(save.project)) await allOfProjectOpens(name, save.project);
    return left(more && await projectIsListed(name, save.project) ? TOO_MANY : 'project-gone');
  }
  const now = await projectNow(name, save.project, place);
  if (now.why) return left(now.why);
  return { ok: true, domain: name, project: save.project, notKept: tasksNotKept(now.tasks, save.scope, save.tasks) };
}

async function intoCloudBrain(save, place, ticked, known, read) {
  const brains = await read();
  const folders = carrying(brains, save.brain);
  // Also when only one of them is ticked: a tick does not say which one the person talked to on the phone.
  if (folders.length > 1) return left('copied');

  if (!folders.length) {
    const once = await known(save.brain);
    if (typeof once !== 'boolean') throw new TypeError('cloud-home-gate: known must answer true or false');
    // Before `fresh`: a brain the person deleted must not come back because its first save is asked about again.
    if (once) return { ok: false, state: 'waits', why: 'brain-gone' };
    // A folder with a damaged mark may be this very brain, made on another computer: no second one beside it, and no "there
    // never was one" about its pages.
    const doubtful = brains.find((b) => cloudMark(b.text).marked && !cloudMark(b.text).id);
    if (doubtful) return stop('mark-unreadable', doubtful.name);
    return save.tool === 'start_project' ? { ok: true, fresh: true, notKept: [] } : left('never-started');
  }

  const [name] = folders;
  if (isSharedCopy(brains.find((b) => b.name === name))) return left('shared-copy');
  // Not for start_project: it may have stopped after the folder was made and before the tick was set. It goes on there.
  if (save.tool !== 'start_project' && !ticked.includes(name)) return left('closed');
  if (await isLinked(name, save.tool === 'compile_to_wiki' ? PAGES_GO_TO : NOTES_GO_TO)) return left('linked-folder');
  // Pages lie in the brain, not in its project. Everything else, the brief of a new project too, is the project's.
  if (save.tool === 'compile_to_wiki') return { ok: true, domain: name, project: name, notKept: [] };
  const now = await projectNow(name, name, place);
  if (now.why) return left(now.why);
  return { ok: true, domain: name, project: name, notKept: tasksNotKept(now.tasks, save.scope, save.tasks) };
}

/**
 * May this save be written, and where? `save`: { tool, brain, project, scope, tasks }, `brain` being an id or `home:<name>`.
 *   { ok: true, domain, project, notKept }   there, without these tasks
 *   { ok: true, fresh: true, notKept: [] }   a new project whose brain is to be made
 *   { ok: false, state: 'left', why }        never
 *   { ok: false, state: 'waits', why }       the brain was deleted: the owner decides
 *   { ok: false, state: 'stop', why, where } something cannot be read right now: later
 */
export async function mayMake(save, { server, ticked, known, read = allBrains } = {}) {
  const place = placeFrom(server, ticked);
  if (typeof known !== 'function') throw new TypeError('cloud-home-gate: known must be a function');
  if (!save || !isText(save.brain) || !TOOLS.includes(save.tool)) return left('unknown');
  try {
    if (save.brain.startsWith(HOME)) return await intoHome(save, place, ticked, read);
    if (ID_RE.test(save.brain)) return await intoCloudBrain(save, place, ticked, known, read);
  } catch (err) {
    // Only what this file calls unreadable: a fault in the program must be seen, not tried again for ever.
    if (err instanceof Unreadable) return stop(err.why, err.where);
    throw err;
  }
  return left('unknown');
}
