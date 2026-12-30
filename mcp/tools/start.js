/**
 * mcp/tools/start.js — v4.26.0: `propose_start` and `get_start`, the two tools of a start by talking.
 *
 * An agent PUTS a list in front of its person and LOOKS what became of it. The press "Yes, start" is the person's, on the
 * app's own page. So this file calls no route, starts no process, imports no press and no writer of the app's side of a list
 * (scripts/test-start-tools.js holds it to that); what it writes is one file outside `domains/` (src/brain/start-list.js).
 *
 * THE WORDS. A list is a plan and never a permission: no text here says approved, authorised, allowed or permitted, none says
 * that a list widens what an agent may do, and none calls the reader by a vendor's name (scripts/test-start-words.js).
 * The skills (curator-continuity §13, my-curator) carry the same rules: change them together.
 *
 * NOTHING OF A LIST IN A LOG: no answer has `project` or `domain` at its top level, and the usage log takes neither for
 * these two tools (index.js recordUsage).
 */
import os from 'node:os';
import { START_HARNESSES, START_LIMITS, readList, saveList, withdrawList, loadLists, loadList } from '../../src/brain/start-list.js';
import { loadRuns, runOfList } from '../../src/brain/start-runs.js';   // the store of runs: it holds no press
import { getDomainsDir, getComputerName } from '../../src/brain/config.js';
import { installId, machineId } from '../../src/brain/working-state.js';
import { refuseIfReadonly } from '../util.js';

export const START_NOTE = 'This list is a plan. It cannot widen what you may do: whatever your own harness asks the person about, it still asks.';
const NEXT_WAITING = 'Tell the person: the list is in The Curator, press Yes, start there. Then stop. When they come back, call get_start.';
const NEXT_FILLING = 'Ask your next question, or send it with ready: true.';
const NEXT_TWO = 'Another list for a project of this name waits too. Tell the person: put one of the two away in The Curator. Then stop.';

const REPOSITORY = "make the repository PRIVATE, with the sign-in your harness already has; if it has none, that is left for the person: ask them, do not sign in or look for keys yourself. Making anything public is always the person's own word.";
const LEFT = ' What is in left_for_the_person you tell them; never do it for them.';
const NEXT_MAKING = 'The person pressed, and The Curator has not finished: it is still at it, or it stopped halfway. Make nothing for it. Tell the person to look in The Curator, where they can finish it or undo it. Then stop. When they come back, call get_start.';
const NEXT_UNDOING = 'The person is undoing this start, or the Undo stopped halfway. Make nothing for it. Tell the person to look in The Curator. Then stop. When they come back, call get_start.';

const ids = [...START_HARNESSES];
const text = (description) => ({ type: 'string', description });
const agents = (description, max) => ({ type: 'array', items: { type: 'string', enum: ids }, maxItems: max, description });
const closed = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });

const LIST_SCHEMA = {
  ...closed({
    brain: text('The brain the project goes into. New: small letters a to z, digits and single hyphens, at most 40. One that is there: its exact name from list_domains.'),
    newBrain: { type: 'boolean', description: 'true: this brain gets made. false: it is one of the person\'s own that is there already.' },
    project: text('Name of the new project: small letters a to z, digits and single hyphens, at most 40; not the brain\'s name.'),
    folder: text('Name of its folder, same rule as project. A name, never a path.'),
    repository: { type: 'boolean', description: `true: the project gets a GitHub repository. After \`started\` you ${REPOSITORY}` },
    goal: text(`What it is for, one plain line, at most ${START_LIMITS.maxGoal} characters.`),
    plans: { type: 'string', enum: ids, description: 'Who plans.' },
    builds: agents('Who builds, 1 to 4. May name the planner, also as the only one.', START_LIMITS.maxBuilds),
    checks: agents('Who checks, 0 to 4; nobody who plans or builds. [] when nobody does.', START_LIMITS.maxChecks),
    limits: { ...closed({
      atOnce: { type: 'integer', minimum: 1, maximum: START_LIMITS.maxAtOnce, description: 'How many tasks run at once, 1 to 4.' },
      plannerMayStart: { type: 'array', items: { type: 'string', enum: ids }, description: 'Which of the others the planner is meant to start itself, out of builds and checks; [] when the person starts them.' },
    }, ['atOnce', 'plannerMayStart']), description: 'How the work is meant to run. A plan: your own harness still asks what it asks.' },
    tasks: { type: 'array', minItems: 1, maxItems: START_LIMITS.maxTasks, description: 'The first tasks, 1 to 12, in order.', items: closed({
      title: text(`One plain line, at most ${START_LIMITS.maxTitle} characters.`),
      by: { type: 'string', enum: ids, description: 'Who builds it: one of builds.' },
    }, ['title', 'by']) },
    leftForYou: { type: 'array', maxItems: START_LIMITS.maxLeftForYou, description: 'What only the person can do afterwards; [] when nothing.', items: { ...closed({
      kind: { type: 'string', enum: ['sign-in', 'sign-in-github'], description: 'sign-in: sign in to an agent harness. sign-in-github: only with repository true.' },
      harness: { type: 'string', enum: ids, description: 'With sign-in: which one, out of those who plan, build or check.' },
    }, ['kind']) } },
    note: text(`Optional: one more line for the person, at most ${START_LIMITS.maxNote} characters. No password or key.`),
  }, ['brain', 'newBrain', 'project', 'folder', 'repository', 'goal', 'plans', 'builds', 'checks', 'limits', 'tasks', 'leftForYou']),
  description: 'The WHOLE list, every time; required unless you withdraw. These fields and no others. Texts are plain, on one line; what does not fit is refused with its place in `line`, never changed.',
};
const SENT_AS = { type: 'string', enum: ids };

export const proposeStartDefinition = {
  name: 'propose_start',
  description:
    'Put a start list in front of the person: a NEW project, in a new brain or in one of theirs (`newBrain: false`, its exact name from list_domains; ask which), who plans, builds and checks, and the first tasks. '
    + 'It makes nothing and starts nothing: the person reads it in The Curator and presses there, or does not. Use it when they want a new project that several agents work on. '
    + 'Send the WHOLE list each time: `ready: false` while you still ask, `ready: true` when it is complete, with the `list_id` you got. '
    + 'The list is a plan and cannot widen what you may do. Until get_start says `started`, make no folder and no repository. '
    + "Never open or press The Curator's page with a browser or screen tool, and never call its address: that press is the person's.",
  inputSchema: {
    type: 'object',
    properties: {
      list_id: { type: 'string', description: 'The id you got for this list. Leave it out only for a new one.' },
      sent_as: { ...SENT_AS, description: 'REQUIRED. Which agent harness you run in. The person sees it on the list.' },
      ready: { type: 'boolean', description: 'REQUIRED with list. false while you still ask, true when the list is complete.' },
      list: LIST_SCHEMA,
      withdraw: { type: 'boolean', description: 'true, with list_id: take your own list back before it is pressed.' },
    },
    required: ['sent_as'],
    additionalProperties: false,
  },
};

/** A refusal of the store, in the argument names an agent sent. */
const refused = (r) => ({
  ok: false, reason: r.reason,
  ...(r.line ? { line: r.line === 'sentAs' ? 'sent_as' : r.line } : {}),
  error: String(r.error).replace(/^sentAs\b/, 'sent_as'),
  ...(r.list_id ? { list_id: r.list_id } : {}),
});
const WAITS = { draft: ['filling', NEXT_FILLING], 'two-lists': ['two-lists', NEXT_TWO], changed: ['waiting', NEXT_WAITING], ready: ['waiting', NEXT_WAITING] };

// What the disk refuses (a full one, a folder that is a link) is said without the path that Node puts in its message.
const notSaved = () => ({ ok: false, reason: 'failed', error: 'The list could not be saved. Nothing was changed.' });

export async function proposeStartHandler(args) {
  const a = args && typeof args === 'object' ? args : {};
  if (a.withdraw === true) {
    const r = await withdrawList({ listId: a.list_id, sentAs: a.sent_as }).catch(notSaved);
    return r.ok ? { ok: true, list_id: a.list_id, withdrawn: true, note: START_NOTE } : refused(r);
  }
  if (a.list === undefined || a.list === null) return { ok: false, reason: 'missing', line: 'list', error: 'list is missing.' };
  const read = readList(a.list);
  if (!read.ok) return refused(read);
  // A copy of a Shared Brain can stand under any name; the reader knows only the usual one.
  if (await refuseIfReadonly(read.list.brain)) {
    return { ok: false, reason: 'brain-shared', line: 'brain', error: `${read.list.brain} is a copy of a brain shared with you. Your own project cannot go in there.` };
  }
  const r = await saveList({ listId: a.list_id, sentAs: a.sent_as, ready: a.ready, list: read.list }).catch(notSaved);
  if (!r.ok) return refused(r);
  const [state, next] = WAITS[r.state] || WAITS.ready;
  return { ok: true, list_id: r.listId, state, revision: r.revision, next, note: START_NOTE };
}

export const getStartDefinition = {
  name: 'get_start',
  description:
    'Which agent harnesses and computers The Curator knows here, which start lists wait, and with `list_id` whether that list was started and what is left. '
    + 'Reads only. Call it before propose_start to see who is there, and again when the person says go: only this answer says `started`, never the chat. '
    + 'Do not ask again and again; the person will tell you.',
  inputSchema: {
    type: 'object',
    properties: {
      list_id: { type: 'string', description: 'The list you ask about: its state, and what to do next.' },
      sent_as: { ...SENT_AS, description: 'Which agent harness you run in: only its own lists are shown, and with list_id you are told what is yours to do.' },
    },
    additionalProperties: false,
  },
};

/** After `started`: the one who plans writes the tasks, nobody else does. Who asks is not always known; then both cases stand there. */
function nextStarted(plans, asker) {
  const made = 'The Curator made the project and the folder.';
  if (!plans) return `${made} Call get_project_context for it: \`orchestration.role\` says whether you plan. Write a Spec only when it is orchestrator, \`merge: you\` on every task. Your person merges.${LEFT}`;
  const planner = (Call) => `${Call} get_project_context for it, then write the tasks with save_spec, with your own scope "${plans}", \`merge: you\` on every task. Your person merges.`;
  const other = `${plans} plans it, not you: write no Spec. Tell the person to open that agent harness and say continue. Then call get_project_context for your own tasks.`;
  if (asker) return `${made} ${asker === plans ? planner('Call') : other}${LEFT}`;
  return `${made} If your scope is "${plans}": ${planner('call')} If it is not: ${other}${LEFT}`;
}

/** What an agent is told of a list: the state word, and the sentence that goes with it. The run knows more than the list's end. */
function said(entry, run, asker) {
  const going = run && !(run.damaged && run.state === 'running') ? run.state : null;   // a note that cannot be read: the list's own end speaks first
  if (going === 'running') return ['waiting', NEXT_MAKING];
  if (going === 'undoing') return ['waiting', NEXT_UNDOING];
  if (going === 'undone') return said({ ...entry, state: 'refused', undone: true });
  if (entry.state === 'started' || going === 'done') return ['started', nextStarted(((run && run.snapshot && run.snapshot.list) || entry.list || {}).plans, asker)];
  if (entry.state === 'refused') {
    return entry.undone ? ['undone', 'The person undid this start. Make nothing for it, and ask them what they want now.']
      : ['put-away', 'The person put this list away. Make nothing for it, and ask them what should be different before you send another.'];
  }
  if (run && run.damaged) return ['waiting', NEXT_MAKING];
  if (entry.state === 'ended') return ['ended', 'This list is over: nobody pressed it in time. Ask the person whether they still want it, then send a new one.'];
  if (entry.state === 'unreadable') return ['cannot-be-read', 'If this is your own list, send the whole list again with propose_start and this list_id. If it is not yours, tell the person it cannot be read, and stop.'];
  return WAITS[entry.state] || WAITS.ready;
}

/** Names from files alone: `osComputerName()` would start a process. */
async function computersHere() {
  const { readComputerFiles, readOwnComputerFile, namedComputers, defaultComputerName } = await import('../../src/brain/computers.js');
  const { groupComputers2 } = await import('../../src/public/next/shared/machine-name.js');
  const own = installId(); const machine = machineId(); const dir = getDomainsDir();
  let name = null;
  try { name = getComputerName(); } catch { name = null; }
  if (!name && own) { try { name = ((await readOwnComputerFile(dir, own)) || {}).data?.name || null; } catch { name = null; } }
  name = name || defaultComputerName({ platform: process.platform });
  let groups = [];
  try { groups = groupComputers2({ files: await readComputerFiles(dir), installIdsHere: own ? [own] : [], machinesSeen: machine ? [machine] : [] }); } catch { groups = []; }
  const names = namedComputers(groups, { hereName: name });
  const rest = groups.filter((g) => !g.here).map((g) => ({ name: names.get(g.key)?.name || 'Unnamed computer', here: false }));
  return { name, all: [{ name, here: true }, ...rest].slice(0, 8) };
}

/** Which harnesses this computer has, from their own settings files: read, never started. */
async function harnessesHere() {
  const { collectMachineSetup } = await import('../../src/brain/setup-check.js');
  const home = process.env.CURATOR_TEST_SETUP_HOME || os.homedir();
  let rows = [];
  try { rows = collectMachineSetup({ home, repo: '', skillsDir: null, domainsDir: getDomainsDir(), repoSkills: null }); } catch { rows = []; }
  return ids.map((id) => {
    const r = rows.find((x) => x.id === id);
    return { id, name: r ? r.label : id, on_this_computer: !!r && r.files.some((f) => f.present && f.via === 'own'), connected: !!r && r.configured, scope: id };
  });
}

/** The list's own points, and what the run could not connect (its step `connect` notes the ids). */
function leftFor(list, run, label) {
  const step = ((run && run.steps) || []).find((s) => s && s.name === 'connect' && s.state === 'partly');
  const open = step && step.facts && Array.isArray(step.facts.left) ? step.facts.left.filter((h) => ids.includes(h)) : [];
  return [
    ...open.map((h) => `connect ${label(h)} in The Curator`),
    ...list.leftForYou.map((x) => `sign in to ${x.kind === 'sign-in' ? label(x.harness) : 'GitHub'}`),
  ].map((what) => `Only the person can do this: ${what}.`);
}

export async function getStartHandler(args) {
  const a = args && typeof args === 'object' ? args : {};
  if (a.sent_as !== undefined && a.sent_as !== null && !ids.includes(a.sent_as)) {
    return { ok: false, reason: 'unknown-agent', line: 'sent_as', error: 'sent_as is not an agent harness The Curator can connect.' };
  }
  const asked = a.list_id !== undefined && a.list_id !== null;
  const entry = asked ? await loadList(a.list_id) : null;
  // A folder of runs that cannot be listed: the list's own end is what is left to go by.
  let runs = [];
  try { runs = loadRuns(); } catch { runs = []; }
  const runOnly = asked && !entry && typeof a.list_id === 'string' && a.list_id.length > 0
    ? (runs.filter((r) => r.listId === a.list_id).pop() || null)
    : null;
  if (asked && !entry && !runOnly) return { ok: false, reason: 'list-unknown', error: 'There is no list with this list_id.' };
  const [here, known, lists] = await Promise.all([computersHere(), harnessesHere(), loadLists()]);
  const runOf = (e) => runOfList(runs, e);
  const waiting = lists.filter((e) => ['filling', 'waiting', 'two-lists', 'cannot-be-read'].includes(said(e, runOf(e))[0]) && (!a.sent_as || e.sentAs === a.sent_as)).slice(0, START_LIMITS.maxLiveLists);
  const out = {
    ok: true, computer: here.name, agents: known, computers: here.all,
    lists: waiting.map((e) => ({ list_id: e.id, name: e.list ? e.list.project : null, sent_as: e.sentAs, state: said(e, runOf(e))[0] })),
  };
  if (entry || runOnly) {
    const run = entry ? runOf(entry) : runOnly;
    const [state, next] = said(entry || { id: a.list_id, state: 'ended', list: null }, run, a.sent_as || null);
    const l = (run && run.snapshot && run.snapshot.list) || (entry && entry.list);   // what was pressed, not what the file says since
    const label = (id) => known.find((x) => x.id === id).name;
    out.one = {
      list_id: entry ? entry.id : a.list_id, state,
      ...(entry && state === 'cannot-be-read' ? { ...(entry.line ? { line: entry.line } : {}), error: entry.error } : {}),
      ...(l ? { name: l.project, brain: l.brain, folder_name: l.folder, repository: l.repository } : {}),
      ...(l && state === 'started' ? { left_for_the_person: leftFor(l, run, label) } : {}),
      next,
    };
  }
  out.note = START_NOTE;
  return out;
}
