/**
 * views/start/model.js: WHAT THE PAGE OF ONE START LIST SAYS (v4.26.0). Pure. The words are pictures/README-list-v2.md's, which the owner said yes to.
 *
 * WHAT BREAKS WHEN A RULE GOES:
 *   - canPress(): only a list that is `ready`, without a problem and without a run. Anything else has no press.
 *   - A tick stands only for what The Curator read or made itself (`run.steps`). An agent's word, the repository, a "Done" of the person: none.
 *   - Two agent harnesses of one maker (Claude Code, Claude Desktop) on one list keep their whole names: "Claude" would name both.
 */
import { clockWords, makerName } from '../projects/continue/model.js';

const arr = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
/** The states in which a list still waits: it can be put away, and stands in the list of projects. */
export const LIVE = Object.freeze(['unreadable', 'two-lists', 'draft', 'changed', 'ready']);

/** id → the name on this page. */
export function namesOf(d) {
  const all = new Map();
  for (const x of [d.sentAs, d.plans, ...arr(d.builds), ...arr(d.checks), ...arr(d.connect), ...arr(d.plannerMayStart), ...arr(d.leftForYou).map((l) => ({ id: l.harness, name: l.name }))]) if (x && x.id && str(x.name)) all.set(x.id, str(x.name));
  const short = [...all.values()].map(makerName);
  return (x) => { const id = x && (x.id || x.harness); const full = all.get(id) || str(x && x.name) || str(id) || 'An agent'; const s = makerName(full); return short.filter((n) => n === s).length > 1 ? full : s; };
}

export function listed(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

/** `changes` by the place on the page: { marks: Set of keys, was: Map key → old words, gone: [words], rows: how many, first } */
export function changesOf(d) {
  const say = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(say).join(', ') : str(v.title) || str(v.name) || str(v.harness)) : v === true ? 'yes' : v === false ? 'no' : v === undefined || v === null ? '' : String(v));
  const marks = new Set(); const was = new Map(); const gone = []; const list = d.state === 'changed' ? arr(d.changes) : [];
  for (const c of list) {
    const m = /^tasks\[(\d+)\]/.exec(str(c.where)); const key = m ? 'task' + Number(m[1]) : str(c.where).split(/[.[]/)[0];
    if (c.what === 'gone') { gone.push(say(c.old) || key); continue; }
    marks.add(key); if (c.what === 'changed' && say(c.old) && !was.has(key)) was.set(key, say(c.old));
  }
  return { marks, was, gone, list, say };
}
/** What the row beside the pale button says. */
export function newWords(d) {
  const { list, say } = changesOf(d);
  if (!list.length) return { title: 'Something on this page is new', quote: '' };
  if (list.length > 1) return { title: list.length + ' things are ' + (list.every((c) => c.what === 'new') ? 'new' : 'different'), quote: '' };
  const c = list[0]; return { title: c.what === 'gone' ? 'Gone: ' : 'New: ', quote: say(c.what === 'gone' ? c.old : c.now) || str(c.where) };
}

const STEPS = Object.freeze([['folder', 'folder', 'The folder'], ['brain', 'domain', 'The brain'], ['project', 'project', 'The project'], ['connect', 'harness', ''], ['instructions', 'page', 'The instructions'], ['record', 'tick', 'Who builds what']]);
/** The steps a person can follow, in the run's order: [{ id, icon, words, state }]. A step the run has not named is not there yet. */
export function stepsOf(d) {
  const of = new Map(arr(d.run && d.run.steps).map((s) => [s.name, s.state])); const name = namesOf(d);
  return STEPS.filter(([id]) => (id !== 'brain' || d.makes.brain.isNew) && (id !== 'connect' || arr(d.connect).length)).map(([id, icon, words]) => {
    let s = of.get(id);
    if (id === 'project' && s === 'done' && of.get('folder-record') !== 'done' && d.run.state === 'running') s = 'started';   // it belongs to the project
    return { id, icon, words: words || listed(arr(d.connect).map(name)) + (d.connect.length > 1 ? ' get connected' : ' gets connected'), state: s === 'done' ? 'done' : s === 'partly' ? 'failed' : s === 'started' ? (d.run.state === 'running' ? 'doing' : 'failed') : 'waiting' };
  });
}
/** Did the app make it? Only its own finished step says so, and never after Undo. */
export const made = (d, step) => !!d.run && d.run.state !== 'undone' && d.run.state !== 'undoing' && arr(d.run.steps).some((s) => s.name === step && s.state === 'done')
  && !(step === 'instructions' && d.run.instructionsThere === false);   // read from the folder: a file an agent needs is missing

/** Is this harness connected? What Setup read in its settings after it wrote them (`run.connect[].seen`), one by one: one that failed takes no tick from the others. */
export const connected = (d, id) => !!d.run && !['undone', 'undoing'].includes(d.run.state) && arr(d.run.steps).some((s) => s.name === 'connect' && (s.state === 'done' || (s.state === 'partly' && arr(d.run.connect).some((c) => c.id === id && c.seen === true))));

/** The one word for where the page stands: the run says more than the list. */
export function phaseOf(d) {
  const r = d.run && d.run.state;
  if (r === 'running' || r === 'halfway' || r === 'done' || r === 'undoing' || r === 'undone') return r;
  return d.state;
}
export const canPress = (d) => phaseOf(d) === 'ready' && !arr(d.problems).length;

/** The line under the name: { kind, word, more }. The done page has its own (page.js). */
export function statusOf(d) {
  const who = namesOf(d)(d.sentAs || {});
  switch (phaseOf(d)) {
    case 'ready': return { kind: 'needs-you', word: 'Waits for your yes', more: 'The Curator has made nothing yet.' };
    case 'changed': return { kind: 'needs-you', word: 'Changed after you looked', more: '' };
    case 'two-lists': return { kind: 'needs-you', word: 'Two lists for one project', more: 'Neither can start. Put one away.' };
    case 'draft': return { kind: 'off', word: 'Not ready yet', more: who + ' is not finished with this list. The Curator has made nothing yet.' };
    case 'unreadable': return { kind: 'needs-you', word: 'Cannot be read', more: 'The Curator has made nothing yet.' };
    case 'running': return { kind: 'working', word: 'In progress', more: '' };
    case 'undoing': return { kind: 'working', word: 'In progress', more: 'What The Curator made is taken back.' };
    case 'halfway': return { kind: 'needs-you', word: 'Stopped halfway', more: d.run.canFinish === false && !d.run.damaged ? 'Undo stopped before it was through. Press Undo again.' : 'Nothing goes on by itself.' };
    case 'undone': return { kind: 'off', word: 'Undone', more: '' };
    case 'refused': return { kind: 'off', word: 'Put away', more: 'The Curator has made nothing. ' + who + ' can send a new list.' };
    case 'ended': return { kind: 'off', word: 'Ended', more: 'A list waits for one day. The Curator has made nothing. ' + who + ' can send a new one.' };
    default: return { kind: 'off', word: 'Ended', more: '' };
  }
}

/** The project the run made, under its name of today, or null when it is not here. */
export const placeOf = (d) => (phaseOf(d) !== 'done' ? null : d.run.place === undefined ? { domain: d.makes.brain.name, project: d.makes.project } : d.run.place ? { domain: d.run.place.brain, project: d.run.place.project } : null);
/** How far it is, as the server read it from the project: { done, total, word: the project page's own (done | merged), tasks: the plan's (empty: there is none yet), saved(id) }. Nothing read: nothing said. */
export function workOf(d) {
  const w = phaseOf(d) === 'done' && d.run && d.work ? d.work : null;
  return w && { done: Number(w.done) || 0, total: Number(w.total) || 0, word: w.word === 'done' ? 'done' : 'merged', plan: w.source === 'plan', tasks: arr(w.tasks), saved: (id) => arr(w.agents).some((a) => a.id === id && a.saved) };
}

/** What only the person can do, that is not done yet. `said` = the keys the person pressed Done for on this computer. */
export function signIns(d, said = []) {
  // Connected (`run.connect[].seen`) is not signed in: only an agent that has saved in this project shows that it works.
  const w = workOf(d); const name = namesOf(d);
  return arr(d.leftForYou).filter((l) => !(l.kind === 'sign-in' && w && w.saved(l.harness))).map((l) => ({ key: l.kind === 'sign-in' ? l.harness : 'github', words: 'Sign in to ' + (l.kind === 'sign-in' ? name(l) : 'GitHub'), name: l.kind === 'sign-in' ? name(l) : 'GitHub', harness: l.harness || '' })).filter((l) => !said.includes(l.key));
}

/** Undo names things as they are called now; the list knows only their first names. */
const undoNames = (d, u) => ({ b: str(u.brain) || (d.makes ? d.makes.brain.name : ''), p: str(u.project) || (d.makes ? d.makes.project : str(d.project)) });
/** Which agent apps go and which stay, by name: the server's sentences. */
const appWords = (u) => arr(u && u.apps).map(str).filter(Boolean).map((t) => ' ' + t).join('');
/** What Undo will do, before the press: the server's preview in words. The card's own line says that the folder stays (wire.js). */
export const undoWords = (d, u) => undoSays(d, u) + appWords(u);
function undoSays(d, u) {
  const x = u || {}; const { b, p } = undoNames(d, x);
  if (x.why === 'nothing-made') return x.folder ? 'Only the folder was made. It stays.' : 'Nothing was made yet.';
  if (x.why === 'gone') return 'The project ' + p + ' is not here any more.';
  const why = x.why === 'sent' ? ', because it was backed up already' : x.why === 'more-in-it' ? ', because there is more in it by now' : '';
  if (x.what === 'project') return x.goes === 'trash' ? 'The project ' + p + ' goes to the Trash. The brain ' + b + ' stays.' : 'The project ' + p + ' stays in ' + b + why + '. No agent works from this list any more.';
  return x.goes === 'trash' ? 'The brain ' + b + ' goes to the Trash.' : 'The brain ' + b + ' stays' + why + '. No agent works from this list any more.';
}
/** And after it: the contract's sentences, for what the server says HAPPENED (`run.undone`). */
export const undoneWords = (d) => undoneSays(d) + appWords(d.run && d.run.undone);
function undoneSays(d) {
  const u = d.run && d.run.undone; const x = u || {}; const { b, p } = undoNames(d, x);
  if (!u) return 'The folder and the repository stay.';
  if (x.why === 'nothing-made') return x.folder ? 'Only the folder had been made. It stays.' : 'Nothing had been made yet.';
  if (x.why === 'gone') return 'The project ' + p + ' was not here any more.';
  if (x.what === 'project') return x.goes === 'trash' ? 'The project ' + p + ' is in the Trash; the brain ' + b + ' and the folder stay.' : 'The project ' + p + ' stays in ' + b + '; delete it with Delete if you want.';
  return x.goes === 'trash' ? b + ' is in the Trash; the folder stays.' : 'The brain ' + b + ' stays; delete it with Delete if you want.';
}

/** GET /api/start → Home's rows (views/home/model.js adds them as they are). A list that is not ready asks nothing of anybody. PURE. */
export function homeStartRows(s, now = Date.now()) {
  const out = []; const x = s || {}; const lists = arr(x.lists); const twice = new Set();
  const row = (key, title, detail, fix) => out.push({ key, brain: 'agents', cls: 'start', level: 'amber', title, short: title, detail, fix });
  const look = (id) => ({ kind: 'start', label: 'Look', target: id });
  for (const h of arr(x.halfway)) row('start:halfway:' + h.id, str(h.project) + ' stopped halfway', 'Finish it, or undo it', look(h.id));
  for (const l of lists) {
    const who = makerName(str(l.sentAs && l.sentAs.name)) || 'An agent'; const p = str(l.project);
    if (l.state === 'ready' || l.state === 'changed') row('start:' + l.id, p + ' waits for your yes', who + '’s list ' + (l.state === 'ready' ? 'is ready' : 'changed after you looked'), look(l.id));
    else if (l.state === 'unreadable') row('start:' + l.id, 'A list from ' + who + ' cannot be read', str(l.error), look(l.id));
    else if (l.state === 'two-lists' && !twice.has(p)) { twice.add(p); row('start:' + l.id, 'Two lists for ' + p, 'Neither can start until one is put away', look(l.id)); }
  }
  for (const r of arr(x.elsewhere)) row('start:seen:' + r.brain + '/' + r.project + ':' + r.version, 'Started on ' + (str(r.computer) || 'another computer') + (r.at ? ' at ' + clockWords(r.at, now) : ''), str(r.project) + ' in ' + str(r.brain), { kind: 'started', label: 'Open', target: { brain: r.brain, project: r.project, version: r.version } });
  return out;
}
/** The lists that stand among the projects. PURE. */
export function sideStarts(s) {
  const x = s || {}; const half = arr(x.halfway);
  return half.map((h) => ({ id: h.id, name: str(h.project), need: true, live: false })).concat(arr(x.lists).filter((l) => LIVE.includes(l.state) && !half.some((h) => h.id === l.id))
    .map((l) => ({ id: l.id, name: str(l.project) || 'A list that cannot be read', need: l.state !== 'draft', live: true, twice: l.state === 'two-lists' ? makerName(str(l.sentAs && l.sentAs.name)) : '' })));
}
/** The started list of a project, for the door on its page. */
export const startedOf = (s, brain, project) => arr(s && s.lists).find((l) => l.state === 'started' && l.project === project && (!l.brain || l.brain === brain)) || null;
