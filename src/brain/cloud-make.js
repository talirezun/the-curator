/**
 * src/brain/cloud-make.js: one save from the phone, made into what it is here.
 *
 * Claude and ChatGPT save on the person's own server. At home the saves are taken one after the other: the gate
 * (cloud-home-gate.js) says whether and where, this file has the app's own writers do it, and the caller writes a line that
 * lets the server delete its copy. From then on what is not in the person's folder is nowhere. So the one rule here:
 *
 *   MADE IS WHAT STANDS THERE NOW, READ AFTER THE WRITING. Never what a writer said, never what was meant to be written.
 *   What cannot be made right now is `stop` (asked again later), what never can is `left` (the caller keeps it whole).
 *
 * THREE MISTAKES ARE EXPENSIVE, and most lines below are there because of one of them:
 *   - a word of an agent in `project.md` or `CLAUDE.md`. Both count as the owner's instructions, for every agent from then
 *     on. That is why a plan from the phone gets a file of its own beside the brief. (The name of a new brain does stand in
 *     its CLAUDE.md: one line of 60 signs, and the mark is on it.)
 *   - a brain without its mark: it passes for the owner's own, with everything in it (createDomain in files.js);
 *   - a text called made that stands nowhere: the server deletes the last copy.
 *
 * STOPPED ANYWHERE, ASKED AGAIN, IT GOES ON. Nothing is kept in this file between two calls. Each step looks whether its
 * work is there already, so a second time doubles nothing.
 *
 * `domain`, `project` and `scope` INSIDE the text are names an agent wrote days ago. The brain may be called otherwise
 * today, and another one may have the old name. Only `where` (the gate's answer) and `save.scope` say where.
 *
 * WHAT ONLY THE CALLER CAN KEEP
 *   - ONLY THE LATEST: a note is `made` as long as fewer than two newer ones are. Asked once more at the end of the press, when
 *     they are, it answers `by-setting`. Not asked again, `look()` names its words, and they are kept: more than he wants, not less.
 *   - The gate is asked right before each call, for this save alone.
 *   - For a note (`save_working_state`) the domain's lock is held from the gate to the end: a backup or a press in between
 *     could make a Team project of it. For the other tools it is NOT held: they take it themselves and would find it taken.
 *   - One save at a time, in the order of their numbers: the one before may have made the brain this one needs.
 *   - The copies before each write (cloud-unsent.js), and `files` from there: they tell this save's half-made folder from
 *     one of the person's.
 *   - `day` is fixed at the first try. A new one after midnight, or in another time zone, puts the text into a second file.
 *   - What `look()` names is kept elsewhere before the line is written; with `whole: true` the whole text is.
 */

import { lstat, mkdir, readdir, readFile } from 'fs/promises';
import { createHash } from 'crypto';
import path from 'path';
import { getDomainsDir, getKeepHandoffs } from './config.js';
import { assertNotReservedDomainSlug, createDomain } from './files.js';
import { recordDomainIdentities } from './domain-identity.js';
import { writeFileAtomic } from './atomic-write.js';
import { acquireFileLock } from './write-registry.js';
import {
  briefTemplate, ideaScope, saveProjectBriefText, saveWorkingState, slugSegment,
  BRIEF_FILENAME, CURRENT_FILENAME, JOURNAL_FILENAME, PLAN_FILE, PREVIOUS_FILENAME, STATE_DIRNAME,
} from './working-state.js';
import { sanitiseTaskReports } from './spec.js';
import { isFromApps } from './brain-label.js';
import { HANDOFFS_DIRNAME, dayName, savesOfDay } from './handoff-format.js';
import { harnessId } from './harness-names.js';
import { cloudPlaceOf } from './cloud-brain.js';
import { LIMITS, brainSlug, checkStart, cleanLine, nameTooLong } from './cloud-save-shape.js';
import { linesLeftOut } from './cloud-fold-check.js';

export { PLAN_FILE };
const HARNESS = new Map([['claude', 'Claude'], ['chatgpt', 'ChatGPT']]);

const left = (why) => ({ ok: false, state: 'left', why });
const stop = (why) => ({ ok: false, state: 'stop', why });
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
/** Signs nobody sees, and those that turn a line round: gone from a name that goes where the owner's words stand. */
// The joiner inside an emoji or a word stays; at an end it is nothing, so a name of joiners alone is no name.
const visible = (v) => (typeof v === 'string' ? v.replace(/(?![\u200c\u200d])\p{Cf}/gu, '').replace(/^[\s\u200c\u200d]+|[\s\u200c\u200d]+$/g, '') : v);
/**
 * What an agent calls its model, as ONE word group of the line `_Machine: … · Saved: … · Model: …_`. The store reads the time of
 * a handoff from that line. With `x · Saved: 2099-…` in the model no later note would ever count as newer: the scope stands still.
 */
const modelName = (v) => cleanLine(visible(v), 80).replace(/·/g, ' ').replace(/saved\s*:/gi, 'saved ');
/** A path as it is named in an answer: from the knowledge folder on, with `/` on every system. */
const abs = (rel) => path.join(getDomainsDir(), ...rel.split('/'));

/** null: not there. Not readable is thrown: taken for "not there", a text of the person could be written over. */
async function bytesOf(rel) {
  try { return await readFile(abs(rel)); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}
/** For a look: what cannot be read proves nothing, so its lines are named and kept. */
const textOf = (rel) => readFile(abs(rel), 'utf8').catch(() => undefined);
async function isThere(rel) {
  try { await lstat(abs(rel)); return true; } catch (err) { if (err.code === 'ENOENT') return false; throw err; }
}

/**
 * `files`: those that are to hold the text. Only those that are THERE are named: the server lets a save go when all its
 * files are on GitHub, and one that was never written would hold back this save and every later one for ever. None at all:
 * then nothing was made, whatever the writer said.
 */
async function made({ domain, project }, files, look, { state = 'made', why = null, whole = false } = {}) {
  const there = [];
  for (const f of new Set(files)) if (await isThere(f)) there.push(f);
  return there.length ? { ok: true, domain, project, state, why, files: there, whole, look } : stop('io');
}

// ── start_project, save_project_brief ────────────────────────────────────────

/** Two names a Mac or Windows takes for one folder, or a person for one name. */
const fold = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The folder for a new brain: { slug, goOn }, or null when every name is taken. First the name the server gave it, which the
 * agent told the person, then the one he wrote, then that with a number.
 */
async function freeFolder(names, files) {
  const all = await readdir(getDomainsDir());
  // First the folder a stopped try of THIS save began, wherever it is in the row: a name before it may have become free
  // since, and then half a brain would stay behind. It is that only when this save wrote in it: any other folder without a
  // CLAUDE.md is the person's, and he would find it turned into a brain.
  for (const slug of names) {
    if (all.includes(slug) && files.some((f) => f.path.startsWith(`${slug}/`)) && !(await isThere(`${slug}/CLAUDE.md`))) return { slug, goOn: true };
  }
  const taken = new Set(all.map(fold));
  for (const slug of names) {
    if (!taken.has(fold(slug))) return { slug, goOn: false };
    if (all.includes(slug) && await isBareFrame(slug)) return { slug, goOn: true };
  }
  return null;
}

/**
 * The folders createDomain makes before its first file, and nothing in them. A try stopped there wrote no file, so `files` does
 * not know it: the brain would become `acme-2`, and `acme`, the name the agent told the person, a frame that stays for ever.
 * Any other file or folder, or no `raw` (its first one): it is the person's. A stop inside the first write leaves the file
 * atomic-write.js renames at its end; nobody else gives a file such a name, and nothing ever reads it.
 */
const HALF_WRITTEN_RE = /^wiki\/\.tmp-\d+-\d+-[0-9a-f]+$/;
const FRAME = new Set(['raw', 'wiki', 'conversations', 'wiki/entities', 'wiki/concepts', 'wiki/summaries']);
async function isBareFrame(slug) {
  if (!(await lstat(abs(slug))).isDirectory()) return false;
  const inside = (await readdir(abs(slug), { recursive: true })).map((f) => f.split(path.sep).join('/')).filter((f) => !HALF_WRITTEN_RE.test(f));
  if (!inside.includes('raw') || !inside.every((f) => FRAME.has(f))) return false;
  for (const f of inside) if (!(await lstat(abs(`${slug}/${f}`))).isDirectory()) return false;
  return true;
}

/** `shared-…` is for the copies of Shared Brains. createDomain throws, and the step would stand at this save for ever. */
function isReserved(slug) { try { assertNotReservedDomainSlug(slug); return false; } catch { return true; } }

async function startProject(save, args, where, o) {
  let place = where;
  if (where.fresh) {
    const base = brainSlug(args.project) || save.project;
    // The store refuses a brief and every note in a brain called `foundations`, for good: no brain is made for that.
    // Neither the server nor the agent gave it a name a folder can have: then there is no number to put behind one either,
    // and `null-2` would pass every check.
    const names = (base ? [save.project, base, ...[2, 3, 4, 5, 6, 7, 8, 9].map((i) => `${base}-${i}`)] : []).filter((slug) => !checkStart(slug) && !isReserved(slug));
    if (!names.length) return left('name-unusable');
    const folder = await freeFolder(names, o.files);
    if (!folder) return left('names-taken');
    // One line, short: it goes into CLAUDE.md. No description, for that would be an agent's sentence there.
    const name = cleanLine(visible(args.project), LIMITS.nameChars) || folder.slug;
    // `?? null`: createDomain takes `undefined` for "an ordinary brain" and would leave the mark out. Any other wrong id throws.
    await createDomain(folder.slug, name, '', 'generic', { cloudBrain: save.brain ?? null, goOn: folder.goOn });
    place = { domain: folder.slug, project: folder.slug };
  }
  const { domain } = place;
  // Its colour, as a file of THIS save: written only after the backup, it is a change that is not backed up, and it stays
  // behind when the save is put back. Of this brain alone: a file of another one would be put back with it.
  await recordDomainIdentities(domain);
  // Without a project.md the brain's project is in no list, and the plan would be seen by nobody. The app's empty form,
  // never a word of the plan. `expect: null`: should the owner write his brief in this very moment, his stays.
  if (!(await isThere(`${domain}/${STATE_DIRNAME}/${BRIEF_FILENAME}`))) {
    const form = await saveProjectBriefText(domain, domain, briefTemplate(domain), { expect: null });
    if (!form.ok && form.reason !== 'brief-moved') return stop(form.reason);
  }
  // Before the plan, and at every try: without its tick no later save gets into this brain, and nobody asks again.
  await o.tick(domain);
  return layPlan(save, args, args.brief, place, o);
}

/** The plan lies in one file, and the next one takes its place. */
async function layPlan(save, args, text, place, { server, plans }) {
  const file = `${place.domain}/${STATE_DIRNAME}/${PLAN_FILE}`;
  // Only the same server's numbers can be compared; a new server begins at 1 again.
  if (plans.some((p) => p.server === server && p.n > save.n)) return left('newer-plan');
  // The lock makes the folder of a domain that is gone: a brain deleted since the gate would come back as an empty folder.
  if (!(await isThere(`${place.domain}/CLAUDE.md`))) return stop('brain-gone');
  const release = await acquireFileLock(abs(place.domain), { op: 'cloud-plan' });
  if (!release) return stop('locked');
  try {
    // Read inside the lock, right before the write. What lies there and is no plan we laid, the owner wrote in: his words
    // are in no history, the new plan is still whole in the save.
    const there = await bytesOf(file);
    const sha = there && sha256(there);
    // Line ends are no words of his: git on Windows writes CRLF for the LF we laid.
    const shas = there && [sha, sha256(there.toString('utf8').replace(/\r\n/g, '\n'))];
    if (shas && !shas.some((h) => h === sha256(text) || plans.some((p) => p.sha === h))) return left('plan-edited');
    if (sha !== sha256(text)) {
      await mkdir(path.dirname(abs(file)), { recursive: true });
      await writeFileAtomic(abs(file), text, 'utf8');
    }
  } finally { await release(); }
  const look = async () => {
    const name = /^# Domain: (.*)$/m.exec((await textOf(`${place.domain}/CLAUDE.md`)) || '');
    return linesLeftOut({ tool: save.tool, args }, { brief: await textOf(file), name: name ? name[1] : undefined });
  };
  // `whole`: the next plan replaces this file, and then this text stands nowhere else.
  return made(place, [file], look, { whole: true, why: `plan ${sha256(text)}` });
}

// ── compile_to_wiki ──────────────────────────────────────────────────────────

async function makePages(save, args, place, { day, writePages }) {
  // The server asks this too, but one that was not updated took any length. Asked before the first page is written.
  if ([args.additional_pages].flat().some((p) => typeof p?.path === 'string' && nameTooLong(path.posix.basename(p.path, '.md')))) return left('name-too-long');
  // Without `dry_run`: the server has taken this save and the person was told so. With it the writer writes nothing and says
  // "ok", no try would ever get further, and every save behind this one would wait with it.
  const { model, dry_run: _preview, ...sent } = args;   // eslint-disable-line no-unused-vars
  // `keep`: on another policy the writer refuses a page, or takes a link out, for a page that may come with the next save.
  const r = await writePages({ ...sent, domain: place.domain, broken_link_policy: 'keep' }, { day });
  if (!r.ok) return r.conflict ? stop('locked') : left('refused');
  if (!Array.isArray(r.written)) return stop('io');   // it does not say what it wrote: nothing is proven
  const summary = r.written.find((w) => w.sent === null)?.written;
  const pages = r.written.filter((w) => w.sent !== null);
  const log = `${place.domain}/wiki/log.md`;   // the title of a page can stand there alone
  const read = (rel) => (rel ? textOf(rel) : undefined);
  const look = async () => linesLeftOut({ tool: save.tool, args }, {
    summary: await read(summary), log: await read(log), source: await read(r.source),
    // By the path AS SENT: the app puts `concepts/x` into an `entities/x` that was there, and under that name nobody asks.
    pages: Object.fromEntries(await Promise.all(pages.map(async (w) => [w.sent, await read(w.written)]))),
  });
  const files = [...r.written.map((w) => w.written), r.source].filter(Boolean);
  // First without the log: it is there in every brain, and with it an answer whose files are nowhere would pass for made.
  const m = await made(place, files, look);
  return m.ok ? made(place, [...files, log], look) : m;
}

// ── save_working_state ───────────────────────────────────────────────────────

/** This server's saves in a journal: Map number → time in ms. A line that cannot be read says nothing. */
async function savesIn(journal, server) {
  const out = new Map();
  for (const line of ((await textOf(journal)) || '').split('\n')) {
    try { const { at, cloud } = JSON.parse(line); if (cloud.server === server) out.set(cloud.n, Date.parse(at)); } catch { /* cut, empty or an ordinary one */ }
  }
  return out;
}
const tasksKept = (args, notKept) => [args.tasks ?? []].flat().filter((t) => !(typeof t?.id === 'string' && notKept.includes(t.id.trim())));
/**
 * The save as it is made at home. An idea (a note into a project that was not started on the phone, about no task) gets a place
 * of its own (ideaScope). A report on a task keeps its scope: by that the plan knows the agent.
 */
export async function placedSave(save, { domain, notKept = [] }) {
  const scope = save.tool === 'save_working_state' ? slugSegment(save.scope) : null;
  if (!scope || await isFromApps(domain)) return save;
  let a = null;
  try { a = JSON.parse(save.body); } catch { /* damaged: nothing is made of it */ }
  if (!a || typeof a !== 'object' || Array.isArray(a) || sanitiseTaskReports(tasksKept(a, notKept)).records.length) return save;
  const seen = [a.observations ?? []].flat().map((e) => (e && typeof e === 'object' ? { ...e, observedAt: undefined, observed_at: undefined } : e));
  return { ...save, scope: ideaScope(scope, JSON.stringify([save.app, a.headline, a.now_state, a.next_steps, a.decisions, a.traps, a.open_questions, seen])) };
}
/** Where a note lies: its three files, and the file of its day. */
export function placeOfNote(save, { domain, project }, { server, day }) {
  const harness = HARNESS.get(save.app), machine = cloudPlaceOf(server), scope = slugSegment(save.scope);
  if (!harness || !machine || !scope) return null;
  const state = `${domain}/${STATE_DIRNAME}/${project === domain ? '' : `${project}/`}`;
  return { dir: `${state}${scope}/${machine}/`, dayFile: `${state}${HANDOFFS_DIRNAME}/${dayName(day === undefined ? save.at : `${day}T12:00:00`, slugSegment(harnessId(harness)), machine)}` };
}
/** Why the day file did not take a text, when no later try helps: something of the person's lies in its place, or a link. */
const NEVER_KEPT = new Set(['not-a-folder', 'not-a-file', 'unsafe-path', 'EISDIR', 'ELOOP', 'ENOTDIR']);

async function makeNote(save, args, where, { server, day }) {
  const harness = HARNESS.get(save.app);
  if (!harness) return left('unknown-app');
  const machine = cloudPlaceOf(server);
  if (!machine) throw new TypeError('cloud-make: server must be the name of a server');
  const { domain, project } = where;
  // As the store writes it: under `my scope` nothing would be found of a note that lies in `my-scope`.
  const scope = slugSegment(save.scope);
  if (!scope) return left('invalid-scope');   // without one the store takes the app's own scope, and we would look elsewhere
  if (!(await isThere(`${domain}/CLAUDE.md`))) return stop('brain-gone');   // as for a plan: the gate is asked again
  const { dir, dayFile } = placeOfNote(save, where, { server, day });
  const journal = `${dir}${JOURNAL_FILENAME}`;

  // The store knows `observedAt` only. Under its other name the time is dropped, and the time of the save takes its place.
  const seen = (e) => (e && typeof e === 'object' && !Array.isArray(e) && (e.observedAt ?? null) === null ? { ...e, observedAt: e.observed_at } : e);
  const ours = tasksKept(args, where.notKept);
  // Read right before the write. Only the plain `false` is his wish; `null`, settings nobody can read, counts as "keep all".
  const onlyLatest = getKeepHandoffs() === false;
  const r = await saveWorkingState(domain, {
    project, scope, machine, harness, model: modelName(args.model), headline: args.headline, nowState: args.now_state,
    nextSteps: args.next_steps, decisions: args.decisions, traps: args.traps, openQuestions: args.open_questions,
    observations: Array.isArray(args.observations) ? args.observations.map(seen) : seen(args.observations), tasks: ours,
    replace: true,   // a short note after a long one is no slip here: the long one is a save of its own
  }, { server, n: save.n, savedAt: save.at, ...(day === undefined ? {} : { day }) });
  // `not-kept`: an older note, and the day file did not take it. A full disk passes: later. Where a file of the person's is
  // called `handoffs`, `stop` would hold back this save and every one after it for ever: `left`, and the text is kept whole.
  if (r.reason === 'not-kept' && NEVER_KEPT.has(r.cause)) return left(`handoffs-${r.cause.toLowerCase()}`);
  if (!r.ok) return ['io', 'locked', 'not-kept'].includes(r.reason) ? { ...stop(r.reason), cause: r.cause } : left(r.reason);   // `cause`: the caller knows which of them never pass

  // With ALL tasks, also those that were left out: only so are their words named, and kept.
  const leftOut = (handoff) => linesLeftOut({ tool: save.tool, args }, { handoff });
  const best = (texts) => texts.map(leftOut).sort((a, b) => a.length - b.length)[0] || leftOut(undefined);
  /** The saves of exactly this time in the day file: the same words in another save of that day prove nothing. */
  const inDay = async () => savesOfDay((await textOf(dayFile)) || '').filter((s) => s.at === Date.parse(save.at)).map((s) => s.text);

  // The store writes the journal line "as well as possible": its `ok` does not say that the line stands there.
  const saves = await savesIn(journal, server);
  const line = saves.has(save.n) ? [journal] : [];
  if (!onlyLatest || (await inDay()).length) {
    // Not in the day file (a full disk): `look` names every line, and the headline's file is named.
    return made(where, [...((await inDay()).length ? [dayFile] : []), ...line], async () => best(await inDay()));
  }
  // THE OWNER KEEPS ONLY THE LATEST. The app itself has room for two, current.md and previous.md, so a note is dropped only
  // when two newer ones ARE MADE: their lines stand in the history. One that only waits may turn out to be `left`, and then
  // the text dropped for it was the last but one. And only when its own headline stands there: something of it has to stay.
  // Newer by time, as the store has it: by the numbers alone a clock put back would drop the one in current.md.
  const at = Date.parse(save.at);
  const newer = [...saves].filter(([n, ms]) => ms > at || (ms === at && n > save.n));
  if (newer.length >= 2 && line.length) return made(where, line, async () => [], { state: 'by-setting', why: 'latest-only' });
  return made(where, [`${dir}${CURRENT_FILENAME}`], async () => {
    const texts = await Promise.all([CURRENT_FILENAME, PREVIOUS_FILENAME].map((f) => textOf(dir + f)));
    return best(texts.filter((t) => t !== undefined));
  });
}

// ── one save ─────────────────────────────────────────────────────────────────

/**
 * `save`: { n, at, app, tool, brain, project, scope, sha, body }; `where`: the gate's yes, { domain, project, notKept } or
 * { fresh: true, notKept }. `files`: what this save wrote before a stop, [{ path, sha }]. `plans`: the plans that lay here, [{ server, n, sha }]. `tick(domain)` ticks a brain for Claude &
 * ChatGPT. `writePages(args, { day })`: the app's page writer.
 *   { ok: true, domain, project, state: 'made' | 'by-setting', why, files, whole, look }
 *        `look()` reads the files NOW, each time it is asked, and gives the lines of the save that do not stand there
 *   { ok: false, state: 'left', why }   never
 *   { ok: false, state: 'stop', why }   later
 * Any other error (the disk is full) is thrown on: it is no verdict about this save.
 */
export async function makeSave(save, where, { server, day, files = [], plans = [], tick, writePages }) {
  let args = null;
  try { args = JSON.parse(save.body); } catch { /* no save can be made of it; the caller keeps it as it is */ }
  if (!args || typeof args !== 'object' || Array.isArray(args)) return left('damaged');
  // A name that is no text: `true` would pass every check of a name and start a brain called `true-2`.
  if ((save.project ?? null) !== null && typeof save.project !== 'string') return left('damaged');
  const o = { server, day, files, plans, tick, writePages };
  switch (save.tool) {
    case 'start_project': return typeof args.brief === 'string' ? startProject(save, args, where, o) : left('damaged');
    case 'save_project_brief': return typeof args.text === 'string' ? layPlan(save, args, args.text, where, o) : left('damaged');
    case 'compile_to_wiki': return makePages(save, args, where, o);
    case 'save_working_state': return makeNote(save, args, where, o);
    default: return left('unknown-tool');
  }
}
