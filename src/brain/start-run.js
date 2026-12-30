/**
 * src/brain/start-run.js — v4.26.0: THE PRESS. What "Yes, start" makes, step by step, and Finish after a stop.
 *
 * ── REACHED FROM src/routes/start.js ONLY ────────────────────────────────
 * "No agent can start its own list" is a property of the import graph, not of a missing tool: scripts/test-start-reach.js
 * walks every import from mcp/server.js, bin/curator.js and src/cli/ and fails if this file is found. It also holds what
 * may be imported HERE to a closed list: no key, no model, no Backup, no Shared Brain, Team, cloud, deletion or update.
 *
 * ── THE RULES ─────────────────────────────────────────────────────────────
 *  · Everything comes from the snapshot the person saw. The list's file is read once more, only to refuse when it changed.
 *  · NOTHING THAT EXISTS IS ADOPTED, CHANGED OR WRITTEN OVER. The folder and a new brain are made with a `mkdir` that
 *    fails when the name is there (the disk decides, so also in another spelling); in a brain he has, only
 *    `state/<project>/` is written.
 *  · Each step is noted in the run file as `started` before it and as `done` after it, and each asks first for its own
 *    proof. So Finish is the same loop: what is proven is not done again, what is neither proven nor empty is refused.
 *  · THE RECORD IS THE LAST WRITE INTO THE BRAIN. Until it stands nothing is in force.
 *  · A step that fails stops the run as "Stopped halfway". Nothing goes on by itself, also after a restart.
 *  · Settings of other apps are written by the Setup installer alone (handed in), with its own copies and its own Undo.
 */
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { getDomainsDir, getProjectRepo, setProjectRepo } from './config.js';
import { createDomain, generateClaudemd } from './files.js';
import { recordDomainIdentities } from './domain-identity.js';
import { getStartDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { registerWrite } from './write-registry.js';
import { scrubPaths } from './scrub-paths.js';
import {
  __teamStore as store, briefBodyAsKept, createProject, installIdAvailable, machineId, normaliseOrchestration, parseBriefProvenance,
  ORCHESTRATION_FORMAT, PROJECT_META_VERSION,
} from './working-state.js';
import { listHash, loadList, readList, writeApp } from './start-list.js';
import { namedAgents, normaliseStarted } from './start-record.js';
import { halfwayRuns, isWorkedOn, loadRun, newRun, runOf, saveRun, workOn, RUN_STEPS } from './start-runs.js';
import {
  WRITES, checkFolder, checkNameInBrain, checkNewBrain, checkOwnBrain, checkProjectEverywhere, checkStart, readersOf, depsComplete,
  folderIdentity, isBusyNow, sameFolder, startBasis, startRefusal,
} from './start-check.js';
import { acquireLock } from './setup-install/lock.js';
import { readRuns } from './setup-install/runs.js';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const shaOf = async (abs) => { try { return (await lstat(abs)).isFile() ? sha(await readFile(abs)) : null; } catch { return null; } };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** A step that cannot go on: the run stays as "Stopped halfway", with this code. */
class Stop extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const stop = (reason) => { throw new Stop(reason); };

// ── the record ────────────────────────────────────────────────────────────

/**
 * THE ONE WRITER of `project.json`'s `started`, with `orchestration` in the same write, under the store's lock; every other
 * field is kept, and a file that is there and cannot be read is never written over.
 *   {state:'on', run, list}   only where there is neither a record nor an orchestration yet: version 1 of both
 *   {state:'off', run, hash}  Undo (start-undo.js): over this run's own record, or over a conflict this computer's record
 *                             with that `hash` is part of; version + 1 of both. No project.json: nothing to do.
 * → {ok, changed, version, sha} | refusal
 */
export async function writeStarted(domain, project, { state, run, list = null, hash = null, now = Date.now() }) {
  const target = await store.checkProjectTarget(domain, project);
  if (!target.ok) return target;
  const abs = store.projectMetaPath(domain, target.project);
  if (!abs || target.project !== project) return startRefusal('project-missing', { name: project, brain: domain });
  // A record proves no press by itself. So "on" is written only for a run this very process is working on, and only with the
  // list that run's file holds: what the ticket kept of the page.
  if (state === 'on') {
    const held = isWorkedOn(run) ? loadRun(run) : null;
    if (!held || held.damaged || !held.snapshot || held.snapshot.hash !== listHash(list) || held.snapshot.list.brain !== domain || held.snapshot.list.project !== project) return startRefusal('run-unknown');
  }
  const by = machineId();
  const at = new Date(now).toISOString();
  return store.withLock(domain, 'start-record', async () => {
    const meta = await store.readMetaExact(domain, project);
    if (meta.state === 'unreadable' || meta.state === 'unsafe') return startRefusal('project-changed', { name: project });
    const raw = meta.state === 'ok' ? meta.obj : {};
    const cur = normaliseStarted(raw.started);
    const orch = normaliseOrchestration(raw.orchestration);
    const same = (extra) => ({ ok: true, changed: false, version: cur.version, sha: meta.state === 'ok' ? store.sha256Hex(meta.bytes) : null, ...extra });
    let started; let orchestration;
    if (state === 'on') {
      if (cur.state === 'on' && cur.run === run && cur.hash === listHash(list)) return same();
      if (cur.state !== 'none' || raw.orchestration !== undefined || raw.team !== undefined) return startRefusal('project-changed', { name: project });
      started = { v: 1, version: 1, state: 'on', hash: listHash(list), by, at, run, list };
      orchestration = { v: ORCHESTRATION_FORMAT, on: true, orchestrator: store.agentPair(`${list.plans}/${by}`), excluded: [], since: at, by, version: 1 };
      // Never write what this very app could not read back as in force.
      const me = namedAgents(started).find((a) => a.role === 'plans');
      if (normaliseStarted(started).state !== 'on' || !me || me.agent !== `${list.plans}/${by}` || !normaliseOrchestration(orchestration)) return startRefusal('no-identity');
    } else if (state === 'off') {
      if (cur.state === 'none') return same();
      const mine = (typeof run === 'string' && raw.started && raw.started.run === run) || (cur.state === 'conflict' && !!hash && cur.of.some((e) => e.hash === hash));
      if (!mine || cur.state === 'newer') return startRefusal('project-changed', { name: project });
      if (cur.state === 'off' && !(orch && orch.on)) return same();
      const was = cur.version || (Number.isSafeInteger(raw.started.version) && raw.started.version > 0 ? raw.started.version : 0);
      started = { v: 1, version: was + 1, state: 'off', hash: hash || cur.hash, by, at, run };
      if (orch) orchestration = { ...raw.orchestration, on: false, by, version: orch.version + 1 };
    } else return startRefusal('project-changed', { name: project });
    const next = { ...raw, version: PROJECT_META_VERSION, started, ...(orchestration ? { orchestration } : {}) };
    const bytes = Buffer.from(`${JSON.stringify(next, null, 2)}\n`, 'utf8');
    try { await writeFileAtomic(abs, bytes); } catch (err) {
      return { ok: false, reason: 'io', error: `The record could not be written: ${scrubPaths(String(err?.code || 'io'))}` };
    }
    return { ok: true, changed: true, version: started.version, sha: store.sha256Hex(bytes) };
  });
}

// ── the steps ─────────────────────────────────────────────────────────────
// Each gets (c, was): c = {run, list, folder, deps, made}, was = the step's own note from before, or null on the first go.
// `c.made()` is told right after a thing was made and before it is noted: a kill there is one the suite tries.

const brainDir = (c) => path.join(getDomainsDir(), c.list.brain);
const projectDir = (c) => path.join(brainDir(c), 'state', c.list.project);
const emptyFolder = async (abs) => { try { return (await readdir(abs)).every((n) => n === '.DS_Store'); } catch { return false; } };

/** Make a folder that must not be there yet; one the last try made, and could not note, is still empty. → its identity */
async function makeFolder(c, abs, was, taken) {
  const there = folderIdentity(abs);
  if (was && was.facts && was.facts.foreign) {
    if (there) stop(taken);   // somebody else's, found there by the first try: empty or not, never the run's
    await c.note({});
  } else if (was && was.facts && was.facts.id) {
    if (sameFolder(there, was.facts)) return there;
    if (there) stop(taken);
  } else if (there && was && await emptyFolder(abs)) return there;
  try { await mkdir(abs); } catch (err) {
    if (!err || err.code !== 'EEXIST') stop('io');
    await c.note({ foreign: true });
    stop(taken);
  }
  await c.made();
  return folderIdentity(abs) || stop('io');
}

/** Files of the run's own making: only these may an Undo take. Noted when made, never read later as "what is there". */
async function own(c, rels) {
  const out = {};
  for (const rel of rels) { const h = await shaOf(path.join(getDomainsDir(), ...rel.split('/'))); if (h) out[rel] = h; }
  return out;
}

async function stepBrain(c, was) {
  const { brain, newBrain } = c.list;
  const dir = brainDir(c);
  if (!newBrain) {
    const r = await checkOwnBrain(brain);
    if (r.reason) stop(r.reason);
    const now = folderIdentity(dir);
    if (!sameFolder(now, c.run.brainWas)) stop('brain-moved');
    return { facts: { ...now, made: false, hadState: was && was.facts && was.facts.id ? was.facts.hadState : !!folderIdentity(path.join(dir, 'state')) } };
  }
  // The folder is made here, alone and exclusively; createDomain then fills it and removes nothing if it fails.
  const facts = { ...(await makeFolder(c, dir, was, 'brain-exists')), made: true };
  if (was && was.state === 'done') return (await shaOf(path.join(dir, 'CLAUDE.md'))) ? { facts } : stop('brain-missing');
  await c.note(facts);
  // Left out of every backup while unfinished: a brain Backup holds by this name is another one, never to be taken.
  const held = await c.deps.heldByBackup(brain);
  if (held !== 'no') stop(held === 'yes' ? 'brain-exists' : 'busy');
  if (!(await shaOf(path.join(dir, 'CLAUDE.md')))) await createDomain(brain, brain, '', 'generic', { goOn: true });
  await c.made('filled');
  await recordDomainIdentities(brain);
  // A page that stood there already when a second try came is his unless it is the one createDomain makes.
  const files = await own(c, ['CLAUDE.md', '.curator-identity.json', 'wiki/index.md', 'wiki/log.md'].map((f) => `${brain}/${f}`));
  const text = (f) => readFile(path.join(dir, 'wiki', f), 'utf8').catch(() => '');
  if ((await readFile(path.join(dir, 'CLAUDE.md'), 'utf8').catch(() => '')) !== generateClaudemd(brain, brain, '', 'generic')) delete files[`${brain}/CLAUDE.md`];
  if (!/^# Wiki Index [^\n]*\nLast updated: [\d-]+\n\n\|[^\n]*\n\|[-|]+$/.test(await text('index.md'))) delete files[`${brain}/wiki/index.md`];
  if ((await text('log.md')).trimEnd().includes('\n')) delete files[`${brain}/wiki/log.md`];
  return { facts, files };
}

async function stepProject(c, was) {
  const { brain, project, goal } = c.list;
  const rel = `${brain}/state/${project}/project.md`;
  const file = path.join(projectDir(c), 'project.md');
  if (was && was.state === 'done') return (await shaOf(file)) ? { facts: was.facts } : stop('project-missing');
  const text = `# ${project}\n\n## Brief\n\n${goal}\n`;
  if (was && was.facts && was.facts.foreign) {
    if (folderIdentity(projectDir(c))) stop('project-name-taken');   // somebody else's, found there by an earlier try: empty or not
    await c.note({});
  } else if (was) {
    // Made and not noted? The brief is the only thing there and it holds the run's own words, as the store keeps them.
    // Never by time: an agent may make a project of this name in the seconds after a stop.
    const inside = await readdir(projectDir(c)).then((l) => l.filter((n) => n !== '.DS_Store' && !n.startsWith('.tmp-')), () => null);   // a write that was cut
    if (inside && inside.length === 1 && inside[0] === 'project.md') {
      const doc = await readFile(file, 'utf8').catch(() => '');
      const p = parseBriefProvenance(doc);
      const whole = doc.replace(/^<!--[^\n]*-->\n*/, '').trim() === briefBodyAsKept(text);
      if (p && p.kind === 'agent' && p.harness === c.run.snapshot.sentAs && whole) return { facts: { brief: sha(Buffer.from(doc)) }, files: await own(c, [rel]) };
    }
    if (inside && inside.length) stop('project-changed');
    // Cut between the folder and the brief: an empty folder counts as a taken name, so it goes and is made again.
    if (inside && folderIdentity(projectDir(c))) {
      for (const n of await readdir(projectDir(c))) if (n === '.DS_Store' || n.startsWith('.tmp-')) await unlink(path.join(projectDir(c), n));
      await rmdir(projectDir(c));
    }
  }
  if (!was || !(await readdir(projectDir(c)).catch(() => null))) {
    // Free in the very moment: since the check an agent may have saved under this name.
    const taken = await checkNameInBrain(brain, project, c.list.newBrain ? { heldByBackup: () => 'no' } : c.deps);   // a brain made a moment ago is in no backup
    if (taken) { if (folderIdentity(projectDir(c))) await c.note({ foreign: true }); stop(taken); }
  }
  const r = await createProject(brain, project, { brief: text, authoredBy: { kind: 'agent', harness: c.run.snapshot.sentAs, instructedBy: 'user' } });
  if (!r.ok || r.project !== project) stop(r.reason || 'io');
  await c.made();
  return { facts: { brief: await shaOf(file) }, files: await own(c, [rel]) };
}

async function stepFolderRecord(c) {
  const { brain, project } = c.list;
  const now = getProjectRepo(brain, project);
  if (now && now !== c.folder) stop('project-changed');   // he chose another folder since: his choice stands
  if (!now) setProjectRepo(brain, project, c.folder);
  return getProjectRepo(brain, project) === c.folder ? {} : stop('io');
}

/** Installer runs of this start that a stop kept from being noted: known by the run's own mark, never by their time. */
export function strayRuns(c) {
  const ctx = c.deps.installer.installerCtx() || {};
  for (const r of readRuns(...(ctx.runsFile ? [ctx.runsFile] : [])).rows) {
    if (r.startRun === c.run.runId && !c.run.setupRuns.includes(r.runId)) c.run.setupRuns.push(r.runId);
  }
}

async function installerRun(c, input, plan) {
  let out;
  for (let k = 0; ; k++) {
    out = await c.deps.installer.applySetup(input, c.deps.installer.installerCtx({ startRun: c.run.runId }), { expectBasis: plan.basis });
    if (out && (out.ok || out.reason !== 'busy') || k >= 9) break;
    await pause(500);   // another Setup change holds the lock for a moment
  }
  if (out && out.runId && !c.run.setupRuns.includes(out.runId)) c.run.setupRuns.push(out.runId);
  await c.made();
  return out;
}

/** Connect what is not connected. What Setup will not do is left for the person; it never stops the start. */
async function stepConnect(c, was) {
  const { connect, connectFp } = c.run.snapshot;
  if (!connect.length) return { facts: { left: [], refused: [] } };
  if (was && was.state !== 'started') return { state: was.state, facts: was.facts };
  const all = (reason) => ({ state: 'partly', facts: { left: [...connect], refused: connect.map((harness) => ({ harness, part: 'mcp', reason })) } });
  try {
    const { buildSetupInput, planSetup, fingerprintPlan } = c.deps.installer;
    strayRuns(c);
    const input = await buildSetupInput({ harnesses: connect, role: 'build', domain: null, project: null, parts: ['mcp', 'skills'] });
    const plan = planSetup(input);
    const wanted = fingerprintPlan(plan) === connectFp;
    // Another plan than the one shown is never carried out. After a stop it may simply be done already.
    if (!wanted && (!was || plan.items.some((it) => WRITES.has(it.action)))) return all('plan_changed');
    const out = await installerRun(c, input, plan);
    if (!out || !out.ok) return all((out && out.reason) || 'apply_failed');
    const refused = [];
    for (const r of out.results || []) {
      const no = r.outcome === 'refused' || r.outcome === 'waiting' || (r.part === 'mcp' && r.seen === false);
      if (no) for (const harness of r.harnesses || [r.harness]) refused.push({ harness, part: r.part, reason: r.reason || 'not_seen' });
    }
    const left = connect.filter((h) => refused.some((x) => x.harness === h && x.part === 'mcp'));
    return { state: refused.length ? 'partly' : 'done', facts: { left, refused } };
  } catch { return all('apply_failed'); }
}

/**
 * Today's short section and the marker, in the new folder: exactly the text that was shown, by a second run of Setup. Then, for an
 * agent that reads another file, the one line that leads there: a run of its own, so Undo takes back each file that is unchanged.
 */
async function stepInstructions(c, was) {
  const { file, text, also = [] } = c.run.snapshot.instructions;
  if (was && was.state === 'done') return {};   // written once; what he does with the files afterwards is his
  if (!file) return {};
  strayRuns(c);
  const readers = readersOf(c.list);
  await writeInstructions(c, { harnesses: readers, file, text });
  for (const x of also) await writeInstructions(c, { harnesses: ['claude-code'], file: x.file, text: x.text, leadTo: file });
  return {};
}
async function writeInstructions(c, { harnesses, file, text, leadTo }) {
  const { brain, project } = c.list;
  const { buildSetupInput, planSetup } = c.deps.installer;
  const asked = await buildSetupInput({ harnesses, role: 'build', domain: brain, project, parts: ['instructions'], instructionFiles: [file] }, { repoOverride: c.folder });
  const input = leadTo ? { ...asked, leadTo } : asked;
  const plan = planSetup(input);
  if (plan.items.some((it) => it.action === 'refuse' || it.action === 'wait')) stop('instructions-refused');
  const writes = plan.items.filter((it) => WRITES.has(it.action));
  if (!writes.length) return;
  if (writes.some((it) => it.part === 'instructions' && (it.fileName !== file || !it.diff || String(it.diff.after).trim() !== text.trim()))) stop('instructions-changed');
  const out = await installerRun(c, input, plan);
  if (!out || !out.ok || (out.results || []).some((r) => r.outcome === 'refused')) stop('instructions-refused');
}

async function stepRecord(c) {
  const { brain, project } = c.list;
  const r = await writeStarted(brain, project, { state: 'on', run: c.run.runId, list: c.list, now: c.now() });
  if (!r.ok) stop(r.reason);
  await c.made();
  return { facts: { sha: r.sha }, files: r.sha ? { [`${brain}/state/${project}/project.json`]: r.sha } : {} };
}

const STEPS = Object.freeze({
  folder: async (c, was) => ({ facts: await makeFolder(c, c.folder, was, 'folder-exists') }),
  brain: stepBrain, project: stepProject, 'folder-record': stepFolderRecord, connect: stepConnect, instructions: stepInstructions, record: stepRecord,
});

/** The list is over. The agent may be saving in that moment (`busy`), or have withdrawn it: only the first is waited for. */
async function endList(run, now) {
  for (let k = 0; ; k++) {
    let r;
    try { r = await writeApp(run.listId, { end: { state: 'started', at: new Date(now).toISOString(), runId: run.runId } }); } catch { r = { ok: false, reason: 'busy' }; }
    if (r.ok || r.reason !== 'busy') return;
    if (k >= 19) stop('busy');
    await pause(250);
  }
}

async function loop(run, deps) {
  const now = () => (typeof deps.now === 'function' ? deps.now() : Date.now());
  const after = async (name) => { if (typeof deps.afterStep === 'function') await deps.afterStep(name); };
  const stamp = () => new Date(now()).toISOString();
  let at = 'end';
  try {
    delete run.stopped;
    for (const name of RUN_STEPS) {
      at = name;
      let note = run.steps.find((s) => s.name === name) || null;
      const was = note ? { ...note } : null;
      if (!note) { note = { name, state: 'started', at: stamp(), facts: {} }; run.steps.push(note); await saveRun(run); }
      const c = {
        run, deps, now, list: run.snapshot.list, folder: path.join(run.snapshot.parent, run.snapshot.list.folder),
        made: (what = 'made') => after(`${name}:${what}`), note: async (facts) => { note.facts = facts; await saveRun(run); },
      };
      const r = await STEPS[name](c, was);
      if (note.state === 'started') Object.assign(run.files, r.files || {});
      Object.assign(note, { state: r.state || 'done', at: note.state === 'started' ? stamp() : note.at, facts: r.facts || note.facts || {} });
      await saveRun(run);
      await after(name);
    }
    at = 'end';
    await endList(run, now());
    await after('end:made');
    run.state = 'done';
    await saveRun(run);
    await after('end');
  } catch (err) {
    // By its code only: no name, no path, no word of the list in a log.
    const reason = err instanceof Stop ? err.reason : String((err && err.code) || 'failed');
    run.state = 'running';
    run.stopped = { step: at, reason, at: stamp() };
    try { await saveRun(run); } catch { /* the last note stands: still "running", so still stopped halfway */ }
    console.error(`[start] stopped at ${at}: ${reason}`);
  }
}

// ── the two presses ───────────────────────────────────────────────────────

let pressing = false;
const going = new Map();
/** Resolves when this process has nothing more to do on the run. */
export function startSettled(runId) { return going.get(runId) || Promise.resolve(); }

/** One press at a time, here and in another process of this app on the same folder. `fn(begin)`: `begin(run)` starts the steps. */
async function press(fn, deps) {
  if (pressing) return startRefusal('busy');
  pressing = true;
  let lock = null; let begun = false;
  try {
    try { lock = acquireLock(path.join(getStartDir(), 'run.lock')); } catch { return startRefusal('busy'); }
    if (!lock.ok) { lock = null; return startRefusal('busy'); }
    return await fn(async (run) => {
      // No await between the last look and the mark: from here Backup, an update and a restart wait.
      if (isBusyNow()) return startRefusal('busy');
      const endWrite = registerWrite(run.snapshot.list.brain, 'start');
      const endWork = workOn(run.runId);
      const held = lock;
      const over = () => { endWork(); endWrite(); held.release(); going.delete(run.runId); };
      try { await saveRun(run); } catch { endWork(); endWrite(); return startRefusal('busy'); }   // nothing was made
      begun = true;
      const go = (async () => {
        try { if (typeof deps.afterStep === 'function') await deps.afterStep('run'); await loop(run, deps); } catch { /* noted in the run */ } finally { over(); }
      })();
      going.set(run.runId, go);
      return { ok: true, runId: run.runId };
    });
  } finally {
    pressing = false;
    if (lock && !begun) lock.release();
  }
}

const firstOf = (check) => ({ ok: false, ...check.problems[0], problems: check.problems });

/** "Yes, start." `snapshot`: what the ticket kept of the page. Answers when the run file is written; the steps go on. */
export async function startRun(snapshot, deps) {
  const s = snapshot;
  if (!depsComplete(deps)) return startRefusal('busy');
  const read = s && readList(s.list);
  if (!read || !read.ok || listHash(read.list) !== s.hash || startBasis(s) !== s.basis) return startRefusal('list_changed');
  return press(async (begin) => {
    if (runOf(s.id)) return startRefusal('list_changed');   // this list was started already
    const check = await checkStart({ list: read.list, sentAs: s.sentAs, parent: s.parent, brainId: s.brainFacts ? s.brainFacts.id : null }, deps);
    if (!check.ok) return firstOf(check);
    if (check.basis !== s.basis || check.connectFp !== s.connectFp) return startRefusal('list_changed');
    const { brain, newBrain } = read.list;
    const brainWas = newBrain ? null : folderIdentity(path.join(getDomainsDir(), brain));
    if (!newBrain && (!brainWas || brainWas.id !== s.brainFacts.id)) return startRefusal('brain-moved', { name: brain });
    if (typeof deps.afterStep === 'function') await deps.afterStep('check');
    // The one look at the file. Its words are not used: only that they are still the same ones.
    const file = await loadList(s.id);
    if (!file || file.state !== 'ready' || file.hash !== s.hash || file.sentAs !== s.sentAs) return startRefusal('list_changed');
    const run = newRun({ ...s, list: read.list }, { now: typeof deps.now === 'function' ? deps.now() : Date.now(), by: machineId() });
    if (brainWas) run.brainWas = brainWas;
    return begin(run);
  }, deps);
}

/** Finish what stopped halfway: the same steps, each asking first whether it is done. */
export async function finishRun(runId, deps) {
  if (!depsComplete(deps)) return startRefusal('busy');
  if (isWorkedOn(runId)) return startRefusal('busy');
  return press(async (begin) => {
    const run = loadRun(runId);
    if (!run) return startRefusal('run-unknown');
    if (run.damaged) return startRefusal('run-unreadable');
    if (run.state === 'done') return { ok: true, runId };
    if (run.state !== 'running') return startRefusal('run-over');
    const s = run.snapshot;
    const read = readList(s.list);
    if (!read.ok || listHash(read.list) !== s.hash) return startRefusal('run-unreadable');
    if (isBusyNow()) return startRefusal('busy');
    if (halfwayRuns().some((r) => r.runId !== runId)) return startRefusal('halfway');
    // Another name than the one the first try began under would leave a planner who is not this computer.
    if (!installIdAvailable() || machineId() !== run.by) return startRefusal('no-identity');

    const { brain, newBrain, project, folder } = s.list;
    const of = (name) => run.steps.find((x) => x.name === name) || null;
    const begunWith = (name) => { const x = of(name); return !!x && (x.state !== 'started' || !!(x.facts && x.facts.id)); };
    const dir = path.join(getDomainsDir(), brain);
    if (!newBrain) {
      const r = await checkOwnBrain(brain);
      if (r.reason) return startRefusal(r.reason, { name: brain });
      if (!sameFolder(folderIdentity(dir), run.brainWas)) return startRefusal('brain-moved', { name: brain });
    } else if (begunWith('brain')) {
      const now = folderIdentity(dir);
      if (!now) return startRefusal('brain-missing', { name: brain });
      if (!sameFolder(now, of('brain').facts)) return startRefusal('brain-moved', { name: brain });
      // The same folder may since have been filled by a backup's pull: see stepBrain.
      const held = await deps.heldByBackup(brain);
      if (held !== 'no') return startRefusal(held === 'yes' ? 'brain-exists' : 'busy', { name: brain });
    } else if (!(of('brain') && folderIdentity(dir) && await emptyFolder(dir))) {
      const r = await checkNewBrain(brain, deps);
      if (r) return startRefusal(r, { name: brain });
    }
    if (!of('project') || of('project').state !== 'done') {
      // Begun and not noted: what stands at its own place is the step's to judge.
      const twin = await checkProjectEverywhere(s.list, { ownBrain: newBrain, ownProject: !!of('project') });
      if (twin) return startRefusal(twin.reason, { name: twin.name });
    }
    if (!newBrain && of('project')) {
      // Left out of every backup until it is whole: a project Backup holds by this name came from another computer, or with
      // GitHub's copy, and may have taken the place of this one.
      const held = await deps.heldByBackup(`${brain}/state/${project}`);
      if (held !== 'no') return startRefusal(held === 'yes' ? 'project-name-taken' : 'busy', { name: project, brain });
    }
    const facts = await deps.installer.buildSetupInput({ harnesses: [s.list.plans], role: 'build', domain: null, project: null, parts: ['instructions'] }).catch(() => null);
    if (!facts) return startRefusal('busy');
    const place = await checkFolder(s.parent, folder, facts, { mayExist: !!of('folder') });
    if (place.reason) return startRefusal(place.reason, { name: folder, parent: s.parent });
    const noted = of('folder');
    const there = folderIdentity(path.join(s.parent, folder));
    if (noted && there && (noted.facts.foreign || !(noted.facts.id ? sameFolder(there, noted.facts) : await emptyFolder(path.join(s.parent, folder))))) return startRefusal('folder-exists', { name: folder, parent: s.parent });
    if (of('project') && of('project').state === 'done' && !(await shaOf(path.join(dir, 'state', project, 'project.md')))) return startRefusal('project-missing', { name: project, brain });
    run.pid = process.pid;
    return begin(run);
  }, deps);
}
