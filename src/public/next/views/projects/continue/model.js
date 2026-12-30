// views/projects/continue/model.js: "CONTINUE…" (v4.24.0, the owner's decision 10): what should happen, with whom.
//
// One press on a project says what comes next and who does it. This file is the words and the order; it is PURE (no
// DOM, no request), and the server reads it too: src/brain/continue-agent.js writes the text into a vendor's link with
// the same function the panel copies with, so the two can never differ.
//
// RULES
//   · Facts, never advice: "used 8 minutes ago", "another company than Claude's". Never "best for this", never a guess
//     how much of a plan is left.
//   · What goes into the text: this file's own sentences, the project's and the domain's name, the last agent's name
//     from OUR list of names, a computer's name, a time, and the person's own sentence. Never a word of a handoff, of a
//     Shared Brain or of another person.
//   · Nobody can know whether an agent was stopped by its limit, so the words say "may have".

import { PHONE_AND_WEB, whereWords } from '../../../shared/words.js';
import { fmtAge } from '../../../shared/format.js';

export const WHATS = Object.freeze(['go', 'check', 'own']);
export const OWN_MAX = 2000;
export const CONTINUE = 'Continue…';
export const OTHERS_WORDS = Object.freeze({
  savedHere: 'saved here',
  anAgent: 'An agent',
  andMore: (n) => ' · and ' + n + ' more',
});

const str = (v) => (typeof v === 'string' ? v.trim() : '');
/** A name as it may stand in a text for an agent: one line, no quotes or controls that could end the sentence around it. */
export const plainName = (v, max = 60) => str(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069"“”`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** The person's own sentence: their words and line breaks, without control characters. */
export const plainOwn = (v) => str(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').slice(0, OWN_MAX).trim();

const two = (n) => String(n).padStart(2, '0');
/** "14:52", "yesterday, 14:52", "21 Dec, 14:52": this computer's clock. '' for no time. */
export function clockWords(at, now = Date.now()) {
  const t = Date.parse(at || '');
  if (!Number.isFinite(t)) return '';
  const d = new Date(t); const day = (x) => { const y = new Date(x); return new Date(y.getFullYear(), y.getMonth(), y.getDate()).getTime(); };
  const hm = two(d.getHours()) + ':' + two(d.getMinutes());
  const back = Math.round((day(now) - day(t)) / 86400e3);
  if (back === 0) return hm;
  if (back === 1) return 'yesterday, ' + hm;
  return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]
    + (d.getFullYear() === new Date(now).getFullYear() ? '' : ' ' + d.getFullYear()) + ', ' + hm;
}
const poss = (n) => n + '’s';

/**
 * THE TEXT for the agent. `f` = the facts of GET /api/continue: { domain, project, last: {name, at, here, computer}|null }.
 */
export function continueWords(f, what = 'go', own = '', now = Date.now()) {
  const project = plainName(f && f.project, 120); const domain = plainName(f && f.domain, 120);
  const name = '"' + project + '" (domain "' + domain + '")';
  const load = 'Load it from The Curator first (get_project_context) and read the last handoff';
  const l = f && f.last;
  const when = l ? clockWords(l.at, now) : '';
  const by = l ? (plainName(l.name) || 'another agent') : '';
  const which = l ? ': ' + poss(by) + (when ? ', ' + when : '') : '';
  const away = l && l.here === false;
  const files = away ? ' The last work was done ' + (l.computer === PHONE_AND_WEB ? whereWords(l.computer) : 'on another computer, ' + (plainName(l.computer) || 'not named')) + '. First make sure this folder has its newest files (git pull, if it uses git). If it has not, stop and tell me.' : '';
  if (what === 'check') {
    return 'Check the last work on the project ' + name + '. ' + load + which + '.' + files
      + ' Look for mistakes, missing cases and unsafe input. Change no files. Save what you found to The Curator, the most serious first.';
  }
  if (what === 'own') {
    return 'Work on the project ' + name + '. ' + load + which + '.' + files + ' What I want now: ' + plainOwn(own) + (/[.!?…]$/.test(plainOwn(own)) ? '' : '.') + '\nSave after each finished step.';
  }
  if (!l) return (f && f.lastUnread ? 'Continue' : 'Start on') + ' the project ' + name + '. Load it from The Curator first (get_project_context).' + (f && f.lastUnread ? '' : ' Nobody has saved a handoff yet.') + ' Save after each finished step.';
  return 'Continue the project ' + name + '. ' + load + which + '.' + files
    + ' ' + (by === 'another agent' ? 'It' : by) + ' may have stopped without warning: compare the handoff with the files before you go on. Save after each finished step.';
}

/** The three answers to "What should happen?". */
export function whatChoices(f) {
  const l = f && f.last;
  return [
    { id: 'go', label: l ? 'Go on where ' + (plainName(l.name) || 'the last agent') + ' stopped' : f && f.lastUnread ? 'Go on with this project' : 'Start on this project' },
    ...(l ? [{ id: 'check', label: 'Check the last work, change nothing' }] : []),
    { id: 'own', label: 'Something else…' },
  ];
}

/** The Claude app and Claude Code are one company's: "another company than Claude's". */
export const makerName = (name) => (/^Claude\b/.test(name || '') ? 'Claude' : name);

const t = (a) => Date.parse((a && a.usedAt) || '') || 0;
/**
 * WHO, in order: for a check the agents of another company first, else the one that did the last work, then the newest.
 * → [{ id, name, usedAt, live, lab, opens, other: true|false|null }]   `other`: another company than the last agent's.
 */
export function whoRows(f, what = 'go') {
  const l = (f && f.last) || null;
  // v4.24.1: one this project does not use is not offered (busyNow still sees it at work: a warning is never put away).
  const rows = ((f && f.agents) || []).filter((a) => !a.notUsed).map((a) => ({ ...a, other: l && l.lab && a.lab ? a.lab !== l.lab : null }));
  const same = (a) => (l && a.name === l.name ? 1 : 0);
  return rows.sort((a, b) => (what === 'check' ? (b.other === true) - (a.other === true) : same(b) - same(a)) || t(b) - t(a));
}

/** The agent that is at work in this project on this computer now, or null. */
export const busyNow = (f) => ((f && f.agents) || []).find((a) => a.live && a.onThis) || null;
/** What is said about it: nothing is forbidden, two that write in one folder can overwrite each other. */
export function busyWords(f, what) {
  const b = busyNow(f);
  if (!b) return null;
  return { title: plainName(b.name) + ' is at work here now.', line: (what === 'check' ? 'For a check that is fine. ' : 'Let it finish first, or go on with ' + plainName(b.name) + '. ') + 'Two agents that write in one folder can overwrite each other.' };
}

/** One neutral line when somebody else saved in this project recently; null when none (or already said by busyWords). PURE. */
export function othersWords(f, now = Date.now()) {
  const list = Array.isArray(f && f.others) ? f.others : [];
  if (!list.length) return null;
  const busy = busyNow(f);
  const busyName = busy ? plainName(busy.name).toLowerCase() : '';
  const kept = list.filter((o) => {
    if (!o || typeof o !== 'object') return false;
    const ms = Date.parse(typeof o.at === 'string' ? o.at : '');
    if (!Number.isFinite(ms) || ms > now) return false;
    if (busyName && !o.person && o.here === true && plainName(o.name).toLowerCase() === busyName) return false;
    return true;
  });
  if (!kept.length) return null;
  kept.sort((a, b) => (b.person ? 1 : 0) - (a.person ? 1 : 0) || Date.parse(b.at) - Date.parse(a.at));
  const first = kept[0];
  const person = first.person ? plainName(first.person) : '';
  const agent = plainName(first.name);
  const comp = first.computer ? plainName(first.computer) : '';
  const age = fmtAge(first.at, now);
  let lead = '';
  if (person) {
    lead = (agent ? poss(person) + ' ' + agent : person) + ' ' + OTHERS_WORDS.savedHere;
  } else {
    const who = agent || OTHERS_WORDS.anAgent;
    const where = !first.here && comp ? ' ' + whereWords(comp) : '';
    lead = who + where + ' ' + OTHERS_WORDS.savedHere;
  }
  if (age) lead += ' ' + age;
  const more = kept.length - 1;
  return { kind: person ? 'person' : 'agent', agent: agent || OTHERS_WORDS.anAgent, text: more > 0 ? lead + OTHERS_WORDS.andMore(more) : lead, more };
}
/** The computer whose newer handoff waits on GitHub: "Studio Mac saved something newer." or ''. */
export function waitingWords(f) {
  const w = (f && f.waiting) || [];
  if (!w.length) return '';
  const cloud = w.includes(PHONE_AND_WEB), pcs = w.filter((x) => x !== PHONE_AND_WEB);
  if (!pcs.length) return PHONE_AND_WEB + ' saved something newer.';
  const other = pcs.length === 1 ? (plainName(pcs[0]) || (cloud ? 'another computer' : 'Another computer')) : pcs.length + ' other computers';
  return (cloud ? PHONE_AND_WEB + ' and ' : '') + other + ' saved something newer.';
}

/** Did the newer handoff come? PURE. A whole backup (or a get) that ended well brought in what GitHub had; after any other run GitHub must have said that nothing waits. */
export function arrived(facts, outcome) {
  if (!facts || facts.waiting.length || !outcome || outcome.ok !== true) return false;
  return outcome.kind === 'sync' || outcome.kind === 'pull' || facts.waitingUnknown !== true;
}
