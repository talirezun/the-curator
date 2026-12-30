/**
 * src/brain/start-undo.js — v4.26.0: UNDO of a start (start-run.js), for 30 days, on the computer that made it; after a
 * stop at any time.
 *
 * ── REACHED FROM src/routes/start.js ONLY ────────────────────────────────
 * scripts/test-start-reach.js holds who may import this file, and what it may import, to a closed list.
 *
 * ── THE RULES ─────────────────────────────────────────────────────────────
 *  · FIRST THE RECORD GOES "OFF", as a higher version: whatever comes back afterwards (from the Trash, from another
 *    computer) brings nothing in force again.
 *  · Taken away is only what this run made, nobody has touched since and no backup, fast lane or phone has seen. It goes to
 *    the Trash, never away. Anything else, and any doubt, STAYS, and the answer says so.
 *  · A BRAIN HE HAD IS NEVER TOUCHED. Two locks, each enough alone: a brain goes only with `newBrain:true` AND `made:true`,
 *    and only when it is the very folder the run made and every file in it is the run's own.
 *  · The folder and the repository always stay. In other apps' settings the Setup installer takes back its own two runs;
 *    what changed there since stays and is named in `kept`.
 *  · Every step may be done twice, and the run file says how far it got: an Undo that was cut off is pressed again.
 *  · WHAT IS UNDONE STAYS UNDONE. A record that comes back all the same (a project that lay in the Trash already, a copy on
 *    GitHub this computer had left) is written "off" again by keepUndone(), after every connect, backup and restore; and Undo can
 *    be pressed again while it is there.
 *  · An agent app that another project has used since stays connected. The installer takes one press of Setup back whole or not
 *    at all, so the apps connected by that same press stay too. Every app is named, those that go and those that stay.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { getDomainsDir, getProjectRepo, setProjectRepo } from './config.js';
import { deleteDomain, generateClaudemd } from './files.js';
import { getStartDir } from './paths.js';
import { registerWrite } from './write-registry.js';
import { harnessRowLabel } from './harness-names.js';
import { __teamStore as store, briefBodyAsKept, deleteProject, machineId, parseBriefProvenance, previewProjectDelete } from './working-state.js';
import { folderBasis, listTree } from './trash.js';
import { writeApp } from './start-list.js';
import { normaliseStarted } from './start-record.js';
import { backupLeftAt, damagedText, isWorkedOn, loadRun, loadRuns, saveRun, workOn } from './start-runs.js';
import { folderIdentity, isBusyNow, sameFolder, startRefusal } from './start-check.js';
import { strayRuns, writeStarted } from './start-run.js';
import { acquireLock } from './setup-install/lock.js';
import { readRuns } from './setup-install/runs.js';

export const UNDO_DAYS = 30;
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

class Stop extends Error { constructor(reason, say = {}) { super(reason); this.reason = reason; this.say = say; } }
const stop = (reason, say) => { throw new Stop(reason, say); };
const EXPIRED = Object.freeze({ ok: false, reason: 'undo-expired', error: `This start is older than ${UNDO_DAYS} days, so it cannot be undone here any more.` });
/** A step that would not go through: what is done stays done, and the same press goes on from there. */
const stopped = (cause) => ({ ok: false, reason: 'undo-stopped', cause, error: 'Undo stopped before it was through. Press Undo again.' });

const depsThere = (d) => !!d && !!d.installer && ['planUndo', 'executeUndo', 'undoCtx', 'installerCtx'].every((k) => typeof d.installer[k] === 'function')
  && ['sentBefore', 'ticked', 'phoneCopyAt', 'usedElsewhere'].every((k) => typeof d[k] === 'function');
const nowOf = (deps) => (typeof deps.now === 'function' ? deps.now() : Date.now());

/** What the run was told to make. Of a run file that cannot be read only the names in its file name are left. */
function listOf(run) {
  return run.snapshot ? run.snapshot.list : { brain: run.brain, project: run.project, newBrain: run.newBrain };
}
const step = (run, name) => run.steps.find((s) => s.name === name) || null;
const factsOf = (run, name) => { const s = step(run, name); return (s && s.facts) || {}; };
const folderOf = (run) => (run.snapshot && run.snapshot.parent ? path.join(run.snapshot.parent, run.snapshot.list.folder) : null);
/** Did the run make its folder, and is it there? Somebody's empty one was never its own. */
const folderMade = (run) => !!step(run, 'folder') && !factsOf(run, 'folder').foreign && !!folderIdentity(folderOf(run));
const brainDir = (brain) => path.join(getDomainsDir(), brain);

/** The sentence for the answer, word for word as the contract has it. */
export function undoWords({ what, goes, why, brain, project, folder }) {
  if (why === 'nothing-made') return folder ? 'Undone. Only the folder had been made. It stays.' : 'Undone. Nothing had been made yet.';
  if (why === 'gone') return `Undone. The project ${project || brain} was not here any more.`;
  if (what === 'brain') return goes === 'trash' ? `Undone. ${brain} is in the Trash; the folder stays.` : `Stopped. The brain ${brain} stays; delete it with Delete if you want.`;
  return goes === 'trash' ? `Undone. The project ${project} is in the Trash; the brain ${brain} and the folder stay.`
    : `Stopped. The project ${project} stays in ${brain}; delete it with Delete if you want.`;
}

// ── where is it now ───────────────────────────────────────────────────────

/** Is this record the one of this run? In a conflict it has no run: then by its list, this computer and its time. */
function isMine(run, raw) {
  if (!isObj(raw)) return false;
  if (raw.run === run.runId) return true;
  if (!run.snapshot || raw.state !== 'conflict') return false;
  const rec = step(run, 'record');
  const from = Date.parse(run.startedAt) - 1000;
  const to = rec && rec.state === 'done' ? Date.parse(rec.at) + 1000 : Infinity;
  return normaliseStarted(raw).of.some((e) => e.hash === run.snapshot.hash && e.by === run.by && Date.parse(e.at) >= from && Date.parse(e.at) <= to);
}

/** Every project that has a record: [{brain, project, raw}]. The folder cannot be listed: a stop, never "gone". */
async function allRecords() {
  const out = [];
  let brains;
  try { brains = await readdir(getDomainsDir(), { withFileTypes: true }); } catch { return stop('busy'); }
  for (const b of brains) {
    if (!b.isDirectory() || b.name.startsWith('.')) continue;
    for (const p of await readdir(path.join(brainDir(b.name), 'state'), { withFileTypes: true }).catch(() => [])) {
      if (!p.isDirectory()) continue;
      const meta = await store.readMetaExact(b.name, p.name).catch(() => null);
      if (meta && meta.state === 'ok' && meta.obj.started !== undefined) out.push({ brain: b.name, project: p.name, raw: meta.obj.started });
    }
  }
  return out;
}
/** Every project whose record is this run's, in whatever brain and under whatever name. */
const findByRecord = async (run) => (await allRecords()).filter((x) => isMine(run, x.raw)).map(({ brain, project }) => ({ brain, project }));

/** An Undo that is through: is there something of it again? In force or in a conflict; or there at all, when it was not to be found then. */
async function isBack(run) {
  const mine = (await allRecords()).filter((x) => isMine(run, x.raw));
  return mine.some((x) => ['on', 'conflict'].includes(normaliseStarted(x.raw).state)) || (mine.length > 0 && !!run.undo && !!run.undo.answer && run.undo.answer.why === 'gone');
}

/** Where this run's project is: by its record, else the noted place, unless somebody else's project of that name stands there. */
async function ownPlaces(run, places) {
  const { brain, project } = listOf(run);
  if (!project || places.some((p) => p.brain === brain && p.project === project)) return places;
  const dir = path.join(brainDir(brain), 'state', project);
  const brief = await readFile(path.join(dir, 'project.md')).then(sha, () => null);
  return !existsSync(dir) || (brief && brief === run.files[`${brain}/state/${project}/project.md`]) ? [...places, { brain, project }] : places;
}

// ── is it the run's own ───────────────────────────────────────────────────

/** project.json holds this start and nothing else: no setting anybody made since, no second press of Orchestrate. */
function onlyThisStart(run, obj) {
  if (!isObj(obj) || Object.keys(obj).some((k) => !['version', 'started', 'orchestration'].includes(k))) return false;
  const v = obj.started && obj.started.run === run.runId ? obj.started.version : 0;
  return (v === 1 || v === 2) && isObj(obj.orchestration) && obj.orchestration.version === v;
}

/**
 * A step that was cut off noted no files yet. What it had made by then is known word for word, so it is held against that:
 * a brain or a brief that somebody has written into since is not it.
 */
function cutOff(run, rel, text) {
  const { brain, project, goal } = run.snapshot.list;
  const open = (name) => { const s = step(run, name); return !!s && s.state === 'started'; };
  if (open('brain')) {
    if (rel === 'CLAUDE.md') return text === generateClaudemd(brain, brain, '', 'generic');
    if (rel === 'wiki/log.md') return text === `# Ingest Log — ${brain}\n`;
    if (rel === '.curator-identity.json') return /^\{"slot":\d{1,3}\}\n$/.test(text);
    if (rel === 'wiki/index.md') {
      return text.replace(/\nLast updated: \d{4}-\d\d-\d\d\n/, '\n') === `# Wiki Index — ${brain}\n\n| Page | Type | Summary |\n|------|------|---------|`;
    }
  }
  if (open('project') && rel === `state/${project}/project.md`) {
    const by = parseBriefProvenance(text);
    return !!by && by.kind === 'agent' && by.harness === run.snapshot.sentAs && text.replace(/^<!--[^\n]*-->\n*/, '').trim() === briefBodyAsKept(`# ${project}\n\n## Brief\n\n${goal}\n`);
  }
  return false;
}

const IGNORED = /^(\.DS_Store|\.write-lock(\.\d+\.[0-9a-f]+\.tmp)?)$/;
/** Does `dir` hold nothing but what this run made? `prefix`: where it lies in the brain ('' or 'state/<project>/'). */
async function holdsOnlyOwn(run, dir, prefix) {
  const { brain } = run.snapshot.list;
  // A write that was cut leaves its temp file, named after the process.
  const cut = [run.pid, ...((run.undo && run.undo.pids) || [])].map((p) => `.tmp-${p}-`);
  for (const e of await listTree(dir)) {
    if (e.kind === 'd') continue;
    if (e.kind !== 'f') return false;
    const name = e.rel.slice(e.rel.lastIndexOf('/') + 1);
    if (IGNORED.test(name) || cut.some((c) => name.startsWith(c))) continue;
    const rel = prefix + e.rel;
    if (e.size > 1024 * 1024) return false;   // nothing a start makes is that large
    const bytes = await readFile(path.join(dir, ...e.rel.split('/')));
    const isMeta = rel === `state/${run.snapshot.list.project}/project.json`;
    if (!isMeta && run.files[`${brain}/${rel}`] === sha(bytes)) continue;
    const text = bytes.toString('utf8');
    let obj = null;
    if (isMeta) try { obj = JSON.parse(text); } catch { /* not ours */ }
    if (isMeta ? onlyThisStart(run, obj) : cutOff(run, rel, text)) continue;
    return false;
  }
  return true;
}

// ── the look: what would Undo do ──────────────────────────────────────────

/** Has anything outside this computer seen it? Any doubt is a yes. */
async function wasSent(run, place, isBrain, deps) {
  const list = listOf(run);
  const path_ = (b, p) => (isBrain ? b : `${b}/state/${p}`);
  try {
    // Backup was connected since and then disconnected: git's memory of what it sent went with it.
    const left = await backupLeftAt();
    if (left !== null && !(left < Date.parse(run.startedAt))) return true;
    for (const rel of new Set([path_(list.brain, list.project), path_(place.brain, place.project)])) if (await deps.sentBefore(rel) !== 'no') return true;
    if ((await deps.ticked(place.brain)) === false) return false;
    if (isBrain) return true;
    const at = await deps.phoneCopyAt();
    return !(at === null || Date.parse(at) < Date.parse(run.startedAt));
  } catch { return true; }
}

/** → {what, goes, why, brain, project, places, basis}. Writes nothing. */
async function look(run, deps) {
  const list = listOf(run);
  const what = list.newBrain ? 'brain' : 'project';
  const places = await findByRecord(run);
  const at = (over) => ({ what, goes: 'stays', why: null, brain: list.brain, project: list.project, places, basis: null, ...over });
  if (places.length > 1) return at({ ...places[0], why: 'more-in-it' });

  let place = places[0] || null;
  const was = list.newBrain ? factsOf(run, 'brain') : run.brainWas;
  const here = folderIdentity(brainDir(place ? place.brain : list.brain));
  const isSame = sameFolder(here, was);
  if (!place) {
    // Stopped before the brain, or his project, was made: nothing can be "not here any more".
    const none = !run.damaged && (list.newBrain ? !step(run, 'brain') || was.foreign === true || (!here && !was.id) : (!step(run, 'project') || factsOf(run, 'project').foreign === true) && !!here);
    if (none) return at({ why: 'nothing-made', folder: folderMade(run) });
    if (!here) return at({ why: 'gone' });
    if (run.damaged) return at({ why: 'more-in-it', project: list.project || list.brain });
    const nothingYet = list.newBrain ? !step(run, 'brain') : !step(run, 'project');
    // Made, and cut off before it was noted: an empty folder of this name, which was free when the run began.
    const bare = list.newBrain && step(run, 'brain') && !was.id && !was.foreign && await isEmpty(brainDir(list.brain));
    if (nothingYet || (!isSame && !bare)) return at({ why: 'gone' });
    const project = folderIdentity(path.join(brainDir(list.brain), 'state', list.project));
    if (!project && !list.newBrain && step(run, 'project').state === 'started') return at({ why: 'nothing-made', folder: folderMade(run) });
    if (!project && (!list.newBrain || (step(run, 'project') && step(run, 'project').state !== 'started'))) return at({ why: 'gone' });
    if (project) {
      const meta = await store.readMetaExact(list.brain, list.project);
      if (meta.state !== 'ok' && meta.state !== 'absent') stop('project-changed', { name: list.project });
      const s = normaliseStarted(meta.state === 'ok' ? meta.obj.started : undefined).state;
      // Another start took its place in a merge: that one is not this run's to end, and it was in a backup.
      if (s !== 'none' && s !== 'off') return at({ why: 'sent', another: s === 'on' });
    }
    if (bare) return at({ goes: 'trash' });
    place = { brain: list.brain, project: list.project };
  } else {
    const meta = await store.readMetaExact(place.brain, place.project);
    if (meta.state !== 'ok' || normaliseStarted(meta.obj.started).state === 'newer') stop('project-changed', { name: place.project });
  }
  const stays = (why) => at({ ...place, why });
  if (run.damaged) return stays('more-in-it');
  if (!isSame) return stays('more-in-it');
  if (list.newBrain && was.made !== true) return stays('more-in-it');
  if (await wasSent(run, place, list.newBrain, deps)) return stays('sent');
  if (place.project !== list.project || place.brain !== list.brain) return stays('more-in-it');   // renamed: somebody works with it
  const dir = list.newBrain ? brainDir(place.brain) : path.join(brainDir(place.brain), 'state', place.project);
  // The word for what is there comes first: what is saved while the files are read refuses the move.
  let basis;
  try {
    if (list.newBrain) basis = await folderBasis(dir);
    else { const p = await previewProjectDelete(place.brain, place.project); if (!p.ok) return stays('more-in-it'); basis = p.basis; }
    if (!(await holdsOnlyOwn(run, dir, list.newBrain ? '' : `state/${place.project}/`))) return stays('more-in-it');
  } catch { return stays('more-in-it'); }
  return at({ ...place, goes: 'trash', basis });
}

// ── the agent apps ────────────────────────────────────────────────────────

/**
 * Which apps the start connected, and what Undo does with them: {off: [{run, harness}], stay: [{run, harness, used}]}. An app that
 * another project has used since stays (no answer counts as yes), and with it the others of the same press of Setup.
 */
async function appsOf(run, deps, places) {
  const out = { off: [], stay: [], stayRuns: [] };
  if (!run.snapshot || !Array.isArray(run.setupRuns)) return out;
  strayRuns({ run, deps });   // known by the run's own mark: never a press of his
  const ctx = deps.installer.installerCtx() || {};
  const { rows } = readRuns(...(ctx.runsFile ? [ctx.runsFile] : []));
  const before = (run.state === 'undoing' && run.undo && run.undo.apps && run.undo.apps.off) || [];
  const own = await ownPlaces(run, places);
  for (const id of run.setupRuns) {
    const row = rows.find((r) => r.runId === id && r.kind !== 'undo');
    const wrote = ((row && row.items) || []).filter((it) => ['mcp', 'skills'].includes(it.part) && ['written', 'created'].includes(it.outcome));
    const names = (l) => [...new Set(l.flatMap((it) => it.harnesses || [it.harness]))].filter(Boolean);
    const connected = names(wrote.filter((it) => it.part === 'mcp'));
    const undos = rows.filter((r) => r.kind === 'undo' && r.undoes === id);
    if (undos.some((r) => r.complete === true)) { out.off.push(...before.filter((x) => x.run === id)); continue; }
    const used = new Map();
    // Begun and cut off: it goes on to its end, half of a connection is none.
    if (!undos.length) for (const h of names(wrote)) used.set(h, await Promise.resolve(deps.usedElsewhere(h, run.startedAt, own)).catch(() => 'unknown'));
    if ([...used.values()].some((v) => v !== false)) {
      out.stayRuns.push(id);
      out.stay.push(...connected.map((harness) => ({ run: id, harness, used: used.get(harness) })));
    } else out.off.push(...connected.map((harness) => ({ run: id, harness })));
  }
  return out;
}
const appName = (h) => harnessRowLabel(h, h);
const listed = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const staysWords = (x) => (x.used === true ? `${appName(x.harness)} stays connected: another project uses it.`
  : x.used === false ? `${appName(x.harness)} stays connected too: it was connected by the same press.` : `${appName(x.harness)} stays connected: it is not known whether another project uses it.`);
/** Every app by name, those that go and those that stay. `done`: after it, else before the press. */
function appsWords(apps, done) {
  const off = [...new Set(apps.off.map((x) => appName(x.harness)))];
  return [...(off.length ? [done ? `${listed(off)} ${off.length > 1 ? 'are' : 'is'} not connected any more.` : `${listed(off)} ${off.length > 1 ? 'get' : 'gets'} disconnected.`] : []), ...apps.stay.map(staysWords)];
}
/** What the words before the press promise, as one word: the press is held to it. */
const promiseOf = (seen, apps) => JSON.stringify([seen.what, seen.goes, [...new Set(apps.off.map((x) => x.harness))].sort()]);
const CHANGED = Object.freeze({ ok: false, reason: 'undo-changed', error: 'What Undo would do has changed. Nothing was undone. Look again.' });

function mayUndo(run, deps) {
  if (!run) return startRefusal('run-unknown');
  if (run.newer === true) return startRefusal('run-unreadable');
  // A start that stopped can always be undone: there is no other end for it when Finish refuses.
  if (run.state === 'done' && nowOf(deps) - Date.parse(run.startedAt) > UNDO_DAYS * 86_400_000) return { ...EXPIRED };
  return null;
}
const refused = (err) => {
  if (!(err instanceof Stop)) return stopped(String((err && err.code) || 'failed'));
  try { return startRefusal(err.reason, err.say); } catch { return stopped(err.reason); }
};

/** What Undo would do now, for the words before the press. Writes nothing. */
export async function previewUndo(runId, deps) {
  if (!depsThere(deps)) return startRefusal('busy');
  try {
    const run = loadRun(runId);
    const no = mayUndo(run, deps);
    if (no) return no;
    if (run.state === 'undone' && !(await isBack(run))) return startRefusal('run-over');
    const seen = await look(run, deps); const apps = await appsOf(run, deps, seen.places);
    const { what, goes, why, brain, project, folder } = seen;
    return { ok: true, what, goes, why, brain, project, apps: appsWords(apps, false), promise: promiseOf(seen, apps), ...(folder === undefined ? {} : { folder }) };
  } catch (err) { return refused(err instanceof Stop ? err : new Stop('busy')); }
}

// ── the steps ─────────────────────────────────────────────────────────────

const OVER = new Set(['already_undone', 'nothing_to_undo']);
const keptOf = (x, more = {}) => ({ part: x.part || null, harness: x.harness || null, display: x.display || null, reason: x.reason || null, words: (x.words && x.words.simple) || null, ...more });

/** The installer's own Undo of one of its runs. What it will not put back stays, and is named. → did it go through? */
async function undoSetup(id, deps, kept) {
  const { planUndo, executeUndo, undoCtx } = deps.installer;
  for (let k = 0; k < 10; k++) {
    const ctx = await undoCtx();
    const plan = planUndo(id, ctx);
    if (!plan.ok) {
      if (!OVER.has(plan.reason)) kept.push(...plan.refusals.map((x) => keptOf(x)));
      return OVER.has(plan.reason);
    }
    const out = await executeUndo(id, ctx, { expectBasis: plan.basis });
    if (out.ok) return true;
    if (out.reason === 'busy' || out.reason === 'config_changed') { await pause(500); continue; }
    if (out.results && out.results.length) kept.push(...out.results.filter((r) => r.outcome === 'refused').map((x) => keptOf(x)));
    else kept.push(keptOf({ part: 'setup', reason: out.reason }));
    return false;
  }
  stop('busy');
}

const isEmpty = async (dir) => { try { return (await readdir(dir)).length === 0; } catch { return false; } };

/** To the Trash, only as it was looked at. → true when it is gone from here, false when something came in meanwhile. */
async function take(run, seen) {
  const list = run.snapshot.list;
  for (let k = 0; ; k++) {
    let reason = null;
    if (list.newBrain) {
      const dir = brainDir(seen.brain);
      if (await isEmpty(dir)) await rmdir(dir);   // fails when something came in
      else if (factsOf(run, 'brain').made !== true) return false;
      else {
        try { await deleteDomain(seen.brain, { confirm: seen.brain, ...(seen.basis ? { basis: seen.basis } : {}) }); } catch (err) { reason = (err && err.code) || 'io'; }
      }
    } else {
      const dir = path.join(brainDir(seen.brain), 'state', seen.project);
      if (await isEmpty(dir)) await rmdir(dir);
      else { const r = await deleteProject(seen.brain, seen.project, { confirm: seen.project, basis: seen.basis }); if (!r.ok) reason = r.reason; }
    }
    if (!reason) return true;
    if (reason === 'CHANGED' || reason === 'changed' || reason === 'unknown-state-project') return false;
    if (reason === 'LEFT_BEHIND' || reason === 'left-behind') return true;   // whole in the Trash; what would not go is still here
    if ((reason === 'LOCKED' || reason === 'locked') && k < 9) { await pause(300); continue; }
    stop(reason === 'LOCKED' || reason === 'locked' ? 'busy' : reason);
  }
}

async function endList(run, deps) {
  if (!run.listId) return;
  for (let k = 0; ; k++) {
    let r;
    try { r = await writeApp(run.listId, { end: { state: 'undone', at: new Date(nowOf(deps)).toISOString(), runId: run.runId } }); } catch { r = { ok: false, reason: 'busy' }; }
    if (r.ok || r.reason !== 'busy') return;   // withdrawn or gone: no error of the Undo
    if (k >= 19) stop('busy');
    await pause(250);
  }
}

async function steps(run, seen, deps) {
  const after = async (name) => { if (typeof deps.afterStep === 'function') await deps.afterStep(name); };
  const list = listOf(run);
  const kept = [];

  // 1. Out of force, before anything else.
  const rec = seen.places.length ? seen.places : [];
  for (const p of rec) {
    const r = await writeStarted(p.brain, p.project, { state: 'off', run: run.runId, hash: run.snapshot ? run.snapshot.hash : null, now: Date.parse(run.undo.at) });
    if (!r.ok) stop(r.reason, { name: p.project, brain: p.brain });
  }
  if (seen.another) kept.push({ part: 'record', harness: null, display: list.project, reason: 'another-start', words: 'This project was also started on another computer. That start stays; undo it there.' });
  await after('undo:record');

  // 2. The instructions, then the connections: each its own run, so an AGENTS.md somebody changed does not keep the rest.
  const { apps } = run.undo; const over = new Set();
  if (run.snapshot) {
    for (const id of [...run.setupRuns].reverse()) {
      if (apps.stay.some((x) => x.run === id) || (Array.isArray(apps.stayRuns) && apps.stayRuns.includes(id))) continue;
      if (await undoSetup(id, deps, kept)) over.add(id);
      await after('undo:setup');
    }
  }
  for (const x of apps.stay) kept.push({ part: 'mcp', harness: x.harness, display: appName(x.harness), reason: x.used === false ? 'same-press' : 'used-since', words: staysWords(x) });
  const went = { off: apps.off.filter((x) => over.has(x.run)), stay: apps.stay };

  // 3. The folder stays; that it is this project's folder is forgotten, while it still is this one.
  const folder = folderOf(run);
  if (folder) for (const { brain: b, project: p } of await ownPlaces(run, seen.places)) if (getProjectRepo(b, p) === folder) setProjectRepo(b, p, null);
  await after('undo:folder-record');

  // 4. The Trash, after one more look: an agent may have saved since the press.
  let end = seen;
  if (run.undo.taking && seen.why === 'gone') end = { ...seen, goes: 'trash', why: null };   // it went, and the note of it was cut off
  else if (seen.goes === 'trash') {
    for (let k = 0; k < 3; k++) {
      end = await look(run, deps);
      if (end.goes !== 'trash') break;
      run.undo.taking = true;
      await saveRun(run);
      await after('undo:look');
      if (await take(run, end)) break;
      delete run.undo.taking;
      end = { ...end, goes: 'stays', why: 'more-in-it' };
    }
  }
  await after('undo:trash');
  // `state/` that the run made in his brain, when nothing is left in it.
  if (!list.newBrain && factsOf(run, 'brain').hadState === false && sameFolder(folderIdentity(brainDir(list.brain)), run.brainWas)) {
    try { await rmdir(path.join(brainDir(list.brain), 'state')); } catch { /* something is in it, or it is gone */ }
  }

  // 5. Over. The list first: a cut in between is made good by the next press.
  await endList(run, deps);
  await after('undo:list');
  const { what, goes, why, brain, project } = end;
  const answer = { ok: true, what, goes, why, kept, brain, project, apps: appsWords(went, true), disconnected: [...new Set(went.off.map((x) => x.harness))], ...(end.folder === undefined ? {} : { folder: end.folder }), words: undoWords(end) };
  run.state = 'undone';
  if (run.damaged && !run.snapshot) run.snapshot = { list };   // where its file name comes from
  run.undo.answer = answer;
  delete run.undo.taking; delete run.undo.stays; delete run.undo.apps;
  await saveRun(run);
  await keepUndone().catch(() => {});   // restored from the Trash in that very moment
  return answer;
}

/**
 * What was undone here and has come back in force goes "off" again: the project restored from the Trash, or brought by a connect
 * or a backup from a copy that had not heard of the Undo. The next backup takes the "off" to the other computers. Asked after
 * each of them (start-runs.js undoneStaysOff); only a record of a run undone on this computer is touched. → how many
 */
export async function keepUndone() {
  const undone = new Map(loadRuns().filter((r) => r.state === 'undone').map((r) => [r.runId, r]));
  if (!undone.size) return 0;
  let n = 0;
  for (const x of await allRecords()) {
    const run = isObj(x.raw) ? undone.get(x.raw.run) : null;
    if (!run || normaliseStarted(x.raw).state !== 'on') continue;
    const r = await writeStarted(x.brain, x.project, { state: 'off', run: run.runId, hash: (run.snapshot && run.snapshot.hash) || null });
    if (r.ok) n++; else console.error(`[start] an undone start could not be kept off: ${r.reason}`);
  }
  return n;
}

/**
 * Undo. Pressed again after it is through, it gives the same answer, or does it once more when the start is there again; after a
 * stop it goes on. `expect`: the `promise` of the look he said yes to. When it would do something else now, nothing is done.
 */
export async function undoRun(runId, deps, { expect } = {}) {
  if (!depsThere(deps)) return startRefusal('busy');
  if (isWorkedOn(runId)) return startRefusal('busy');
  let lock;
  try { lock = acquireLock(path.join(getStartDir(), 'run.lock')); } catch { return startRefusal('busy'); }
  if (!lock.ok) return startRefusal('busy');
  let run; let begun = false; const ends = [];
  try {
    try { run = loadRun(runId); } catch { return startRefusal('busy'); }
    const no = mayUndo(run, deps);
    if (no) return no;
    const again = run.state === 'undone';
    if (again && !(await isBack(run))) return run.undo && run.undo.answer ? run.undo.answer : startRefusal('run-over');
    const seen = await look(run, deps); const apps = await appsOf(run, deps, seen.places);
    if (expect !== undefined && expect !== promiseOf(seen, apps)) return { ...CHANGED };
    // No await between the last look and the mark: from here Backup, an update and a restart wait.
    if (isBusyNow()) return startRefusal('busy');
    ends.push(registerWrite(seen.brain, 'start-undo'), workOn(runId));
    if (run.damaged && !again) {
      // A readable note takes the place of the one that cannot be read, with its text inside.
      const list = { ...listOf(run), project: run.project || null };
      run = { format: 1, runId, listId: null, snapshot: null, by: machineId(), startedAt: new Date(nowOf(deps)).toISOString(), pid: process.pid, steps: [], files: {}, setupRuns: [], damaged: true, ...list, was: damagedText(runId) };
    }
    const wasWhole = run.state === 'done' || again || !!(run.undo && run.undo.whole);
    if (again) run.undo = { pids: (run.undo && run.undo.pids) || [] };
    run.undo = { at: new Date(nowOf(deps)).toISOString(), pids: [], ...(run.undo || {}), whole: wasWhole, stays: wasWhole && seen.goes === 'stays', apps };
    if (!run.undo.pids.includes(process.pid)) run.undo.pids = [...run.undo.pids, process.pid].slice(-20);
    run.state = 'undoing';
    delete run.stopped;
    if (!run.damaged || again) { await saveRun(run); begun = true; }
    if (typeof deps.afterStep === 'function') await deps.afterStep('undo:run');
    return await steps(run, seen, deps);
  } catch (err) {
    if (begun) {
      // By its code only: no name, no path in a log.
      run.state = 'undoing';
      run.stopped = { step: 'undo', reason: err instanceof Stop ? err.reason : String((err && err.code) || 'failed'), at: new Date(nowOf(deps)).toISOString() };
      try { await saveRun(run); } catch { /* the last note stands: still "undoing" */ }
      console.error(`[start] undo stopped: ${run.stopped.reason}`);
    }
    return refused(err);
  } finally {
    for (const end of ends.reverse()) end();
    lock.release();
  }
}
