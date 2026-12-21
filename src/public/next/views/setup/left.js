// views/setup/left.js — WHAT IS LEFT on this computer (v4.17.1, package UI;
// owner approval A31, pictures 01b–09, findings C1–C6, D1, B6).
//
// PURE and DOM-free: ONE answer that the Setup head ("Setup · N left"), the
// card's "1 of N", the rail's Setup figure and Home's rows that open Setup
// all read, so they can never disagree (scripts/test-setup-left.js).
//
// THE COUNT RULE. "Left" is what Setup can fix on THIS computer: an agent to
// connect, a project's agent instructions, Curator skills, and changes to
// commit. Health reviews never count. A project with no folder here is a
// quiet line ("Folder not set"), never counted. An agent Setup cannot connect
// by itself here (Antigravity on Windows) is a quiet line, never counted.
//
// ONE ROW PER PROJECT, ONE PER AGENT (C1): a project's needs from several
// harnesses and files are ONE item; a harness's own needs (connect, skills)
// are the agent's item, never a project's (C4).
//
// THREE LEVELS (C2, R5): red — an agent can't work (a connect that failed);
// amber — needs you (a team repository waits for a choice; agent
// instructions missing; skills missing); grey — when you have time (Update
// available, Not connected, changes to commit or push). One word per state (C5).
//
// CHANGES TO COMMIT count ONCE for the whole computer (B6): one request does
// all of them. Each project's line wears the ◆ and its word, as an optional
// update does (v4.21.0: what a person can do is the ◆), and leads to its own request.
//
// Inputs:
//   ov        GET /api/setup/connect/overview (v2) — projects carry `needs`
//             (their counted classes) and `folderSet`; harnesses carry
//             `failed`, `skills`, `manual` (routes/setup-overview.js).
//   x.plan    POST /api/setup/instructions-all/plan's answer, or null —
//             which instruction files are older and which sit in a team's
//             repository (left by default until the person chooses).
//   x.settled the "domain/project" keys whose team choice was made here
//             ("Leave it as it is" settles a project for good, A31).
//   (v4.21.0, F1) a project item's `commit` ({folder, files, push}) — the Curator
//             files a Setup press changed in its folder that git says are not
//             committed, read from facts by the server (brain/setup-commit.js).
//             Never a note kept in the browser: a deleted project, a commit
//             or an Undo ends the row by itself.

import { noEntryState } from '../../shared/status.js';
import { TEAM_SEAT, SKILLS_WORDS, SKILLS_PART, SKILLS_NONE } from '../../shared/words.js';
import { rowName } from '../../shared/agent-name.js';
import { githubNeeds, githubFace } from './github.js';

const str = (v) => (typeof v === 'string' && v ? v : '');
const W = (w) => (w && typeof w === 'object' ? str(w.simple) : str(w));

export const LEVELS = Object.freeze(['red', 'amber', 'grey']);
export const LEVEL_WORDS = Object.freeze({ red: 'An agent can’t work', amber: 'Needs you', grey: 'When you have time' });
export const LEFT_WORDS = Object.freeze({
  team: 'Shared with your team · choose whether its agent instructions change',
  teamLine: 'Shared with your team',
  teamLeft: 'Left as it is · shared with your team',
  update: 'Update available · agent instructions',
  instructionsLine: 'Agent instructions',
  noInstructions: 'No Curator section yet · agent instructions',
  skills: 'Update available · Curator skills',
  skillsMissing: 'Curator skills',
  failed: 'Failed · the last connect did not finish',
  unconfirmed: 'Failed · it didn’t confirm the connection',
  notConnected: 'Not connected',
  // A32: '<Agent> lost its connection' (the agent's name goes first).
  lost: ' lost its connection',
  lostLine: 'Lost its connection',
  manual: 'Can’t be connected automatically yet',
  commit: 'Not committed yet',
  push: 'Not pushed yet',
  // v4.18.0 (P8b): an agent removed from this computer (Setup › Remove): quiet, never counted.
  removed: 'removed from this computer',
});

/**
 * v4.18.0 (P3): the instruction file each agent harness reads, to say the
 * REAL need: the file that would change and why ("AGENTS.md is missing:
 * Codex reads only AGENTS.md") — never a file that is fine.
 */
export const READS = Object.freeze({ 'claude-code': ['CLAUDE.md'], 'claude-desktop': ['CLAUDE.md'], codex: ['AGENTS.md'], antigravity: ['AGENTS.md'], opencode: ['AGENTS.md', 'CLAUDE.md'], cursor: ['AGENTS.md'] });

/**
 * The instructions need, said by the file it is about. `needs` = the item's
 * counted needs; `states` = planFacts(…).states. → {file, sentence, files}
 * where `files` puts the needed file FIRST with its own state ('missing' when
 * absent). Pure.
 */
export function instructionsNeed(needs, states) {
  // Before the preview is read the files are not known: never guess one is missing.
  if (!Array.isArray(states)) return null;
  const list = states.filter((f) => f && str(f.name));
  const tools = (Array.isArray(needs) ? needs : []).filter((n) => n && n.cls === 'instructions' && str(n.tool)).map((n) => n.tool);
  for (const tool of tools) {
    const reads = READS[tool] || [];
    // The file that would change: one it reads that has no section, or is not there at all.
    const ok = reads.some((n) => list.some((f) => f.name === n && (f.state === 'current' || f.state === 'older' || f.state === 'custom')));
    if (ok) continue;
    const file = reads.find((n) => !list.some((f) => f.name === n)) || reads.find((n) => list.some((f) => f.name === n && f.state === 'no-section')) || null;
    if (!file) continue;
    const absent = !list.some((f) => f.name === file);
    const who = labelOfHarness(tool);
    const only = reads.length === 1 ? ' reads only ' + file : ' reads ' + reads.join(' and ');
    const sentence = file + (absent ? ' is missing: ' : ' has no Curator section: ') + who + only;
    const files = [{ name: file, state: absent ? 'missing' : 'no-section' }].concat(list.filter((f) => f.name !== file));
    return { file, sentence, files };
  }
  return null;
}

export const labelOfHarness = (id) => rowName(str(id));

/** What is wrong in a section, said by its first item that is not ready: "No pages yet · add a source", never the section's "1 domain" (second review 4). '' when none. */
export function firstUnready(sec) {
  const items = sec && Array.isArray(sec.items) ? sec.items.filter((i) => i && W(i.title)) : [];
  const it = items.find((i) => i.state === 'needs-you') || items.find((i) => i.state !== 'ready' && i.state !== 'off' && i.state !== 'coming');
  return it ? (W(it.summary) || W(it.title)) : '';
}

/**
 * v4.20.0 (F63): a need of a project that stands on its own page and is not counted here (shared/project-mark.js
 * raisesProject: newer handoffs that wait, a save under another name). Setup shows the same state the
 * sidebar and the page do, and never says "nothing is left" over it. `line.page` is its class.
 */
const PAGE_NEED = Object.freeze({ 'sync-incoming': 'Newer handoffs wait in your backup', 'wrong-scope': 'An agent saves under another name' });
export const pageNeedWords = (cls) => PAGE_NEED[cls] || 'Its page shows something that needs you';
/** The word and mark a line wears in Setup. Pure. */
export function faceOf(l) {
  return l && l.page && !l.counted && l.word !== 'Folder not set' ? { word: 'Needs you', markKind: 'needs-you' } : { word: l.word, markKind: l.markKind || 'off' };
}

/** The one quiet line at the end of the agents: the harnesses the person hid on this computer, and the way back (F35). null when none is. */
export function hiddenLine(m) {
  const n = m && Array.isArray(m.hiddenAgents) ? m.hiddenAgents.length : 0;
  return n ? { key: 'hidden', title: 'Hidden', sub: '', word: String(n), markKind: 'off', dim: true } : null;
}

/** Every project item of the overview (in use first, then the idle fold, then what the server's two caps left out of those: `rest`). */
export function projectItems(ov) {
  const sec = ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s && s.id === 'agents-brain') : null;
  if (!sec) return [];
  const all = (Array.isArray(sec.items) ? sec.items : []).concat(sec.fold && Array.isArray(sec.fold.items) ? sec.fold.items : [], Array.isArray(sec.rest) ? sec.rest : []);
  return all.filter((i) => i && /^project:[^/]+\/[^/]+$/.test(String(i.id || '')));
}
/**
 * v4.21.0 (WP5): the agents' row "Claude & ChatGPT" (on your phone and the web; "Phone & web" until WP8 W21), from the overview's
 * Connect section (`phone`: setup-overview.js phoneFacts). One word per state: Not set up · Connected (the mark
 * alone in the tree) · Update available · Needs you (a Remove left the index branch). Quiet and never
 * counted: it is optional. Pure.
 */
export const PHONE_WORDS = Object.freeze({ title: 'Claude & ChatGPT', sub: 'on your phone and the web', off: 'Not set up', update: 'Update available',
  // AUDIT421 I2: Remove deleted the server but not the index branch on GitHub.
  left: 'Needs you', leftSub: 'Remove left the index branch on GitHub' });
export function phoneLine(ov) {
  const sec = ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s && s.id === 'connect') : null;
  if (!sec || !sec.phone || typeof sec.phone !== 'object') return null;
  const p = sec.phone;
  const line = { key: 'phone', kind: 'phone', title: PHONE_WORDS.title, sub: PHONE_WORDS.sub, word: PHONE_WORDS.off, markKind: 'off', dim: true, counted: false, connected: false };
  if (p.removeLeft === true) return Object.assign(line, { dim: false, sub: PHONE_WORDS.leftSub, word: PHONE_WORDS.left, markKind: 'needs-you' });
  if (p.setUp !== true) return line;
  line.connected = true;
  const t = typeof p.asOfBackup === 'string' ? new Date(p.asOfBackup) : null;
  const at = t && !Number.isNaN(t.getTime()) ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '';
  return Object.assign(line, { dim: false, sub: at ? 'as of backup ' + at : PHONE_WORDS.sub, ...(p.updateAvailable === true ? { word: PHONE_WORDS.update, markKind: 'update' } : { word: 'Connected', markKind: 'ready' }) });
}

/** Every harness item of the overview's Connect section. */
export function harnessItems(ov) {
  const sec = ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s && s.id === 'connect') : null;
  return sec && Array.isArray(sec.items) ? sec.items.filter((i) => i && /^harness:/.test(String(i.id || ''))) : [];
}

const splitId = (id) => { const m = /^project:([^/]+)\/([^/]+)$/.exec(String(id || '')); return m ? { domain: m[1], project: m[2] } : null; };

/** A project's instruction files in the all-projects plan → {older, team, link}. Pure. */
export function planFacts(plan, domain, project) {
  const p = plan && Array.isArray(plan.projects) ? plan.projects.find((x) => x && x.domain === domain && x.project === project) : null;
  if (!p) return null;
  const files = Array.isArray(p.files) ? p.files : [];
  return {
    older: files.filter((f) => f && f.state === 'older' && !f.left).map((f) => f.name),
    team: files.filter((f) => f && f.state === 'older' && f.left).map((f) => f.name),
    link: files.filter((f) => f && f.state === 'link').map((f) => ({ name: f.name, to: f.linkTo })),
    folder: str(p.folder),
    // v4.17.1: every instruction file's own state, for a sentence true per file.
    states: files.filter((f) => f && str(f.name)).map((f) => ({ name: f.name, state: str(f.state), ...(f.linkTo ? { linkTo: str(f.linkTo) } : {}) })),
  };
}

function projectEntry(it, x) {
  const ids = splitId(it.id);
  const name = W(it.title) || (ids && ids.project) || '';
  const key = ids.domain + '/' + ids.project;
  const needs = Array.isArray(it.needs) ? it.needs : null;
  const has = (c) => !!(needs && needs.some((n) => n && n.cls === c));
  const pf = planFacts(x.plan, ids.domain, ids.project);
  const settled = x.settled && typeof x.settled.has === 'function' && x.settled.has(key);
  const c = commitOfItem(it);
  const line = { key: 'project:' + key, kind: 'project', domain: ids.domain, project: ids.project, title: name, sub: '', word: 'Ready', markKind: 'ready', dim: false, counted: false, ...(it.mark && it.mark.kind === 'needs' && it.mark.page ? { page: str(it.mark.page.needClass) || 'other' } : {}) };
  const target = (flow) => ({ section: 'agents-brain', item: it.id, flow: flow || null, args: { domain: ids.domain, project: ids.project } });
  // v4.19.0: Backup brought a Team project and its GitHub token cannot travel: this computer neither reads nor sends
  // until the token is added here, or the person says "Not on this computer" (then the line is as for any project).
  if (it.teamToken === 'missing') {
    const need = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: TEAM_SEAT.needs(name), sub: TEAM_SEAT.sub, verb: TEAM_SEAT.add, group: 'team-token' };
    Object.assign(line, { word: need.word, markKind: need.markKind, sub: need.sub, counted: true, flow: 'team' });
    return { line, item: Object.assign(need, { key: line.key, kind: 'project', domain: ids.domain, project: ids.project, title: name, target: target('team') }) };
  }
  // No folder on this computer: a quiet line, never a need (A31 rule 4).
  if (it.folderSet === false && it.knowledgeOnly !== true) {
    return { line: Object.assign(line, { word: 'Folder not set', markKind: 'off', dim: true }), item: null };
  }
  let item = null;
  const teamWaiting = pf && pf.team.length && !settled;
  if (teamWaiting) {
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: LEFT_WORDS.team, sub: LEFT_WORDS.teamLine, verb: 'Update', group: 'instructions', team: true };
  } else if (has('instructions')) {
    // v4.18.0 (P3): name the file that would change and the real reason.
    const need = instructionsNeed(needs, pf ? pf.states : null);
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: need ? need.sentence : LEFT_WORDS.noInstructions, sub: LEFT_WORDS.instructionsLine, verb: 'Update', group: 'instructions', adds: true,
      files: need ? need.files : pf ? pf.states : null, ...(need ? { file: need.file, need: need.sentence } : {}) };
  } else if (it.stops === true) {
    // v4.19.0 (F19): an old section that can really stop an agent is a need on every screen.
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: W(it.stopsWords), sub: LEFT_WORDS.instructionsLine, verb: 'Update', group: 'instructions', stops: true };
  } else if ((pf && pf.older.length) || (!pf && has('instructions-old'))) {
    item = { level: 'grey', word: 'Update available', markKind: 'update', detail: LEFT_WORDS.update, sub: LEFT_WORDS.instructionsLine, verb: 'Update', group: 'instructions' };
  }
  // v4.20.1: another copy of the project's folder is a need Setup can fix (the folder step asks which one it is), so it counts here
  // like every need Setup owns, and the line, the count and the right side say the same. Asked after the project's other needs; an optional update never hides it.
  if ((!item || item.level === 'grey') && has('copy')) item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: 'Another copy of ' + name + ' is on this computer', sub: 'Choose which one is its folder', verb: 'Choose', group: 'copy' };
  if (item) {
    Object.assign(line, { word: item.word, markKind: item.markKind, sub: item.sub, counted: true }, item.group === 'copy' ? { needClass: 'copy' } : {});
    return { line, item: Object.assign(item, { key: line.key, kind: 'project', domain: ids.domain, project: ids.project, title: name, target: target(item.group === 'copy' ? 'folder' : item.adds ? 'instructions' : null) }) };
  }
  if (c) return { line: Object.assign(line, { word: commitWord(c), markKind: 'needs-you', sub: 'Agent instructions updated' }), item: null };
  if (pf && pf.team.length && settled) return { line: Object.assign(line, { sub: LEFT_WORDS.teamLeft }), item: null };
  if (needs === null) return { line: Object.assign(line, { word: 'Not checked here', markKind: 'unknown' }), item: null };
  return { line, item: null };
}

/**
 * v4.21.1 (P12): is this agent harness connected on this computer? The ONE answer: the line's word above, the
 * connect flow's list (flows/connect.js pickList) and the foot of Your brain's sidebar (views/domain/sidebar-foot.js)
 * all read it. An app that is only installed, one whose connect failed and one that lost its connection are not. Pure.
 */
function isConnectedHere(it) {
  return it.failed !== true && (it.entry === 'not-found' || it.state === 'ready' || it.state === 'waiting');
}
/** The names of the connected ones, in the tree's order (`m` = leftModel(…)); null before the first reading. Pure. */
export function connectedNames(m) {
  return m && m.known ? m.agents.filter((l) => l.kind === 'agent' && l.connected).map((l) => l.title) : null;
}

function agentEntry(it) {
  const id = String(it.id).slice(8);
  const name = W(it.title) || labelOfHarness(id);
  const line = { key: 'harness:' + id, kind: 'agent', harness: id, title: name, sub: '', word: 'Connected', markKind: 'ready', dim: false, counted: false, connected: isConnectedHere(it),
    // The Pro table's facts (picture 07b) — read, never decided here.
    facts: { settingsFile: str(it.settingsFile), reads: str(it.reads), skills: str(it.skills), skillsWord: str(it.skillsWord), skillsNeeded: it.skillsNeeded === true, lastAsked: W(it.use), summary: it.summary && typeof it.summary === 'object' ? str(it.summary.pro) : '' } };
  const target = (flow) => ({ section: 'connect', item: 'harness:' + id, flow, args: { harness: id } });
  let item = null;
  const f = it.failure && typeof it.failure === 'object' ? it.failure : null;
  // v4.18.0 (P8b): can Setup take The Curator out of it here (the server's `removable`)?
  if (it.removable === true) line.removable = true;
  if (it.canHide === true) line.canHide = true;   // F35: "I don't use this one" may be offered
  // v4.18.0 (P8b): removed from this computer — the not-connected state, quiet and never counted.
  if (it.removed === true) return { line: Object.assign(line, { word: LEFT_WORDS.notConnected, markKind: 'off', sub: LEFT_WORDS.removed, dim: true, removed: true }), item: null };
  if (it.failed === true && f && f.how === 'unconfirmed') {
    // Picture 08: tried, not confirmed by the agent itself — the rare case. No by-hand steps, no
    // "Try again": the card copies what happened for us (never a second Connect that would fail the same way).
    item = { level: 'red', word: 'Failed', markKind: 'error', detail: LEFT_WORDS.unconfirmed, sub: '', verb: 'Copy', group: 'report', flow: null,
      unconfirmed: true, undone: f.undone === true, report: str(f.report) };
  } else if (it.failed === true) {
    item = { level: 'red', word: 'Failed', markKind: 'error', detail: LEFT_WORDS.failed, sub: '', verb: 'Connect', group: 'connect', flow: 'harness', how: f ? str(f.how) : '' };
  } else if (it.state !== 'ready' && it.state !== 'waiting' && it.manual === true) {
    return { line: Object.assign(line, { word: 'Not connected', markKind: 'off', sub: LEFT_WORDS.manual, dim: true, manual: true }), item: null };
  } else if (it.entry === 'not-found' || it.entry === 'app-only') {
    // No settings entry of its own here. v4.19.1 (F36): the ONE word and mark the project page shows too
    // (shared/status.js noEntryState). Never counted.
    const ne = noEntryState({ appOnly: it.entry === 'app-only', calls: true });
    return { line: Object.assign(line, { word: ne.word, markKind: ne.kind, dim: it.entry === 'app-only' }), item: null };
  } else if (it.lost === true) {
    // A32: no entry found AND no call for 3 days — it lost its connection. A need whose
    // Reconnect opens its own Connect flow (R1: every need is resolved by its button).
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: LEFT_WORDS.lostLine, sub: LEFT_WORDS.lostLine, verb: 'Reconnect', group: 'connect', flow: 'harness', lost: true };
    line.lost = true;
  } else if (it.state === 'needs-you' || it.state === 'off') {
    item = { level: 'grey', word: 'Not connected', markKind: 'off', detail: LEFT_WORDS.notConnected, sub: '', verb: 'Connect', group: 'connect', flow: 'harness' };
  } else if (it.skills === 'missing' || it.skills === 'part') {
    // v4.19.0 (F24): the server's one answer and its one word. Amber only for an agent in use on a project; else quiet.
    const need = it.skillsNeeded === true;
    const word = str(it.skillsWord) || SKILLS_WORDS[it.skills];
    const missing = Array.isArray(it.skillsMissing) ? it.skillsMissing : [];
    item = { level: need ? 'amber' : 'grey', word: need ? 'Needs you' : word, markKind: need ? 'needs-you' : 'update', detail: it.skills === 'part' ? SKILLS_PART(name, missing[0]) : SKILLS_NONE(name),
      sub: need ? word : LEFT_WORDS.skillsMissing, verb: 'Add', group: 'skills', flow: 'skills', adds: true };
  } else if (it.skills === 'older') {
    item = { level: 'grey', word: 'Update available', markKind: 'update', detail: LEFT_WORDS.skills, sub: 'Curator skills', verb: 'Update', group: 'skills', flow: 'skills', older: Array.isArray(it.skillsOlder) ? it.skillsOlder : [] };
  }
  if (!item) return { line, item: null };
  Object.assign(line, { word: item.word, markKind: item.markKind, sub: item.sub, counted: true });
  return { line, item: Object.assign(item, { key: line.key, kind: 'agent', harness: id, title: name, target: target(item.flow) }) };
}

/**
 * v4.17.1: what each instruction file of a project holds, said per file and
 * true for each ("CLAUDE.md has no Curator section · AGENTS.md has an earlier
 * one"). `files` = planFacts(…).states. '' when nothing is known. Pure.
 */
export function filesSentence(files) {
  const list = (Array.isArray(files) ? files : []).filter((f) => f && str(f.name));
  const parts = [];
  let saidSection = false;
  for (const f of list) {
    const n = f.name;
    // v4.21.0 (F6): the project file joins the one press only after a rename.
    if (n === '.curator-project') { if (f.state === 'older') parts.push(n + ' says the old name'); continue; }
    if (f.state === 'missing') parts.push(n + ' is missing');
    else if (f.state === 'no-section') { parts.push(n + ' has no Curator section'); saidSection = true; }
    else if (f.state === 'older') { parts.push(n + (saidSection ? ' has an earlier one' : ' has an earlier Curator section')); saidSection = true; }
    else if (f.state === 'current') parts.push(n + ' is up to date');
    else if (f.state === 'custom') parts.push(n + ' has your own section');
    else if (f.state === 'link' && f.linkTo) parts.push(n + ' follows ' + f.linkTo);
  }
  return parts.join(' · ');
}

/** "cedar-notes", "cedar-notes and lumina", "a, b and 2 more". */
export function namesOf(list) {
  const n = (Array.isArray(list) ? list : []).filter(Boolean);
  if (n.length <= 2) return n.join(' and ');
  return n.slice(0, 2).join(', ') + ' and ' + (n.length - 2) + ' more';
}

/**
 * A project item's commit fact from the server ({folder, files, push}), or null.
 * `files` = every file that waits, `push` = those that are committed and wait only for a push. Pure.
 */
function commitOfItem(it) {
  const c = it && it.commit;
  const names = (l) => (Array.isArray(l) ? l.filter((f) => str(f)) : []);
  const files = c ? names(c.files) : [];
  return files.length && it.folderSet !== false ? { folder: str(c.folder), files, push: names(c.push).filter((f) => files.includes(f)) } : null;
}
/** v4.21.1: does this project wait only for a push? */
const onlyPush = (c) => c.files.every((f) => (c.push || []).includes(f));
/** Its one word: Not committed yet, or (all of it committed) Not pushed yet. */
export const commitWord = (c) => (onlyPush(c) ? LEFT_WORDS.push : LEFT_WORDS.commit);
const filesOf = (l) => (l.length > 2 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join(' and '));

/**
 * The request an agent is given (B6; v4.21.1: safe on every computer). The app
 * never fetches a project's repository, so it cannot know that another computer
 * already sent the same section: the REQUEST looks first. It drops a change only
 * when GitHub has the same text, moves forward only by fast-forward, commits and
 * pushes only the files named, leaves every other change alone, staged or not,
 * and stops where that cannot be done without touching the person's work.
 * A folder that waits only for a push gets a request that only pushes.
 * scripts/test-setup-commit-request.js runs these very commands on real repositories.
 * `list` = [{folder, files, push?}]. Pure; the one wording, also the apply
 * answer's (routes/setup-instructions-all.js commitSummary).
 */
export function commitPrompt(list) {
  const all = (Array.isArray(list) ? list : []).filter((x) => x && Array.isArray(x.files) && x.files.length);
  const lines = (l) => l.map((x) => `- ${x.folder}: ${filesOf(x.files)}`).join('\n') + '\n';
  const commit = all.filter((x) => !onlyPush(x));
  const push = all.filter(onlyPush);
  const stop = '"Stop" means: change nothing more in that folder, tell me what you found, and go on with the next.';
  const tell = 'Tell me in one line per folder what you did. If the branch is not the repository’s main one, name it: my other computers get the change only where that branch goes.';
  const parts = [];
  if (commit.length) {
    parts.push(`The Curator updated its short section in the files named here. Another of my computers may have sent the same change to GitHub already, so look first. In each folder below (the files are at its top), stay on the branch that is checked out and do these steps in order. Never force, rebase, stash or make a merge commit. Leave every other change in the folder alone, staged or not, and tell me it is there. ${stop}

${lines(commit)}
1. If \`git branch --show-current\` prints nothing, stop. If \`git rev-parse @{u}\` fails, the branch is not on GitHub: skip every line below that names @{u}, and do not fetch or push. Otherwise run \`git fetch\`; if it fails, stop.
2. Before you change anything, stop if one of these is true:
   - \`git diff HEAD -- <file>\` shows a change to a named file outside The Curator’s section, and step 3 does not find the same text on GitHub. All of .curator-project is The Curator’s.
   - \`git log --name-only @{u}..HEAD\` lists a commit that changes a file not named above. It may be unfinished work of mine.
   - \`git log @{u}..HEAD\` and \`git log HEAD..@{u}\` both list commits: the two sides went different ways.
   - \`git diff --quiet HEAD...@{u} -- <file>\` fails (GitHub changed a named file) and step 3 does not find the same text there.
3. For each named file whose text GitHub already has (\`git diff --quiet @{u} -- <file>\` succeeds), drop the local change to that file only: \`git checkout HEAD -- <file>\`.
4. Bring in what is new: \`git merge --ff-only @{u}\`. If git refuses, stop, and say which files are in the way and which ones step 3 dropped (nothing is lost, GitHub has their text).
5. If a named file still has a change, commit only the named files: \`git commit -m "Update The Curator section" -- <files>\`. If git refuses, stop.
6. If \`git log @{u}..HEAD\` lists commits, send this branch only: \`git push\`. If git refuses, stop.
7. ${tell}
`);
  }
  if (push.length) {
    parts.push(`${commit.length ? 'In each folder below' : 'The Curator’s short section in the files named here is committed but not on GitHub yet, so my other computers cannot get it. In each folder below'} (the files are at its top), on the branch that is checked out, only push. Do not commit, merge, rebase, stash or force. ${commit.length ? 'Here the change is committed and waits only for that.' : stop}

${lines(push)}
1. Run \`git fetch\`; if it fails, stop.
2. Push nothing, and stop if one of these is true:
   - \`git log --name-only @{u}..HEAD\` lists a commit that changes a file not named above, or \`git diff @{u}...HEAD -- <file>\` shows a change outside The Curator’s section. It may be unfinished work of mine: tell me which commits, and ask me.
   - \`git log HEAD..@{u}\` lists a commit: GitHub has something that is not here.
3. Send this branch only: \`git push\`. If git refuses, stop.
4. ${tell} Say so too if a file has changes that are not committed; they stay here.
`);
  }
  return parts.join('\n');
}

/** What each project still waits for, after git was asked again: "conduit: AGENTS.md is committed, not pushed yet". Pure. */
export function commitWaits(list) {
  return (Array.isArray(list) ? list : []).map((p) => {
    const push = p.push || [];
    const open = p.files.filter((f) => !push.includes(f));
    const say = (l, w) => (l.length ? filesOf(l) + (l.length === 1 ? ' is ' : ' are ') + w : '');
    return (p.title || p.project || p.folder) + ': ' + [say(open, 'not committed yet'), say(push, 'committed, not pushed yet')].filter(Boolean).join('; ');
  }).join(' · ');
}

/** The one thing left for these projects: one request for an agent. Several: What is left's shared card; one: that project's own. Pure. */
export function commitEntry(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const names = list.map((p) => p.title || p.project || p.folder).filter(Boolean);
  const push = list.every(onlyPush);
  const what = push ? 'commits to push' : list.some(onlyPush) ? 'changes to commit or push' : 'changes to commit';
  const title = namesOf(names) + (names.length === 1 ? ' has ' : ' have ') + what;
  return { key: 'commit', kind: 'commit', level: 'grey', word: push ? LEFT_WORDS.push : LEFT_WORDS.commit, markKind: 'needs-you', title, push,
    detail: push ? 'Agent instructions updated · your other computers can’t get them yet' : 'Agent instructions updated · The Curator never commits', verb: 'Copy', group: 'commit', prompt: commitPrompt(list), list,
    projects: list.map((p) => ({ domain: p.domain, project: p.project })), target: { section: 'agents-brain', item: null, flow: null, args: {} } };
}
/** v4.21.1: one project's own request (`key` = 'project:<domain>/<project>'), or null. Pure. */
export const commitOf = (m, key) => commitEntry((m && Array.isArray(m.toCommit) ? m.toCommit : []).filter((p) => 'project:' + p.domain + '/' + p.project === key));

const RANK = { red: 0, amber: 1, grey: 2 };
// One order inside a level (picture 01b): projects, then agents, then the commit row.
const KIND_RANK = { section: 0, project: 1, agent: 2, github: 2, commit: 3 };
const OWN_SECTIONS = Object.freeze(['connect', 'agents-brain']);

/**
 * THE ANSWER. → { known, items (ordered red > amber > grey; projects, then
 * agents, then the commit), count, red, amber, grey, projects (lines), agents
 * (lines), fixAll (the items one press can do without a choice) }.
 */
export function leftModel(ov, x) {
  const xx = x || {};
  if (!ov || ov.ok === false || ov.v !== 2 || !Array.isArray(ov.sections)) {
    return { known: false, items: [], count: 0, red: 0, amber: 0, grey: 0, projects: [], agents: [], hiddenAgents: [], sections: [], toCommit: [], fixAll: [] };
  }
  const projects = [];
  const agents = [];
  const items = [];
  const toCommit = [];
  for (const it of projectItems(ov)) {
    const e = projectEntry(it, xx);
    projects.push(e.line);
    if (e.item) items.push(e.item);
    const c = commitOfItem(it);
    if (c) toCommit.push({ ...c, domain: e.line.domain, project: e.line.project, title: e.line.title });
  }
  for (const it of harnessItems(ov)) {
    const e = agentEntry(it);
    agents.push(e.line);
    if (e.item) items.push(e.item);
  }
  // v4.21.0 (WP5): Phone & web, the last agents' row: never a need (it is optional), so never counted.
  const ph = phoneLine(ov);
  if (ph) agents.push(ph);
  // F35: the harnesses the person hid on this computer: [{ harness, title }], for the one quiet line that brings them back.
  const conn = ov.sections.find((x) => x && x.id === 'connect');
  const hiddenAgents = (conn && Array.isArray(conn.hidden) ? conn.hidden : []).map((h) => ({ harness: str(h && h.harness), title: str(h && h.title) })).filter((h) => h.harness && h.title);
  const c = commitEntry(toCommit);
  if (c) items.push(c);
  // The other sections (an API key, a first domain, a chosen goal, a counted
  // Backup): a counted section that is not ready is ONE amber item — what a
  // new person sets up first — and every section is a quiet line under More.
  const sections = [];
  for (const sec of ov.sections) {
    if (!sec || OWN_SECTIONS.includes(sec.id) || !str(sec.id)) continue;
    // v4.20.0 (F66): GitHub access counts each token that needs something, once and only there.
    if (sec.id === 'github') {
      const needs = githubNeeds(sec.rows);
      sections.push({ key: 'section:github', kind: 'section', section: 'github', title: str(sec.title) || 'GitHub access', sub: '', ...githubFace(sec.rows), dim: !(Array.isArray(sec.rows) && sec.rows.length), counted: needs.length > 0 });
      for (const n of needs) items.push({ ...n, key: 'github:' + n.id, kind: 'github', group: 'github', sub: '', target: { section: 'github', item: null, flow: 'github-token', args: { row: n.id } } });
      continue;
    }
    // Its only trouble is its GitHub token: the branch says so, and GitHub access is where it is counted.
    if (sec.tokenRefused === true) {
      sections.push({ key: 'section:' + sec.id, kind: 'section', section: sec.id, title: str(sec.title) || sec.id, sub: '', word: sec.id === 'backup' ? 'Not backing up' : 'Not sending', markKind: 'error', dim: false, counted: false });
      continue;
    }
    const need = sec.place === 'main' && sec.counted === true && sec.state !== 'ready' && sec.state !== 'coming' && sec.state !== 'off';
    const word = sec.state === 'ready' ? 'Ready' : need ? 'Needs you' : sec.state === 'coming' ? 'Coming next' : 'Not yet';
    const kind = sec.state === 'ready' ? 'ready' : need ? 'needs-you' : 'off';
    // One word per state, once (v4.17.1): a summary that only repeats the line's word ("Ready") is not said twice.
    const sum = W(sec.summary);
    const line = { key: 'section:' + sec.id, kind: 'section', section: sec.id, title: str(sec.title) || sec.id, sub: sum.trim().toLowerCase() === word.toLowerCase() ? '' : sum, word, markKind: kind, dim: !need && sec.state !== 'ready', counted: need };
    sections.push(line);
    if (need) items.push({ key: line.key, kind: 'section', section: sec.id, level: 'amber', word, markKind: kind, title: line.title, detail: firstUnready(sec) || 'Not set up yet', verb: 'Set up', group: 'section', target: { section: sec.id, item: null, flow: null, args: {} } });
  }
  items.sort((a, b) => (RANK[a.level] - RANK[b.level]) || (KIND_RANK[a.kind] - KIND_RANK[b.kind]));
  // Lines: what needs something first (in the items' order), then the rest as listed; quiet lines last.
  const order = (lines) => {
    const at = (l) => { const i = items.findIndex((x2) => x2.key === l.key); return i === -1 ? 1e6 : i; };
    return lines.map((l, i) => ({ l, i })).sort((a, b) => (at(a.l) - at(b.l)) || ((a.l.dim ? 1 : 0) - (b.l.dim ? 1 : 0)) || (a.i - b.i)).map((y) => y.l);
  };
  const n = (lv) => items.filter((i) => i.level === lv).length;
  return {
    known: true, items, count: items.length, red: n('red'), amber: n('amber'), grey: n('grey'),
    projects: order(projects), agents: order(agents), hiddenAgents, sections, toCommit,
    // One press, no choice: connects, instruction updates outside a team's repository, skills.
    fixAll: items.filter((i) => (i.group === 'connect' || i.group === 'skills' || (i.group === 'instructions' && !i.team && !i.adds))),
  };
}

/** The head: "Setup · 7 left" / "Setup · nothing left". */
export function leftTitle(m) {
  if (!m || !m.known) return 'Setup';
  return 'Setup · ' + (m.count ? m.count + ' left' : 'nothing left');
}
/** The head's sentence: "1 stops an agent from working." / "Nothing stops an agent." */
export function leftSentence(m, o) {
  // The wide form says the count in the tree's first row, so its head does not (`count: false`).
  const said = (t, n) => (o && o.count === false ? t : t + ' ' + n);
  if (!m || !m.known) return 'Setup could not be read just now.';
  if (!m.count) return 'Everything is set up on this computer.';
  if (m.red) return m.red + (m.red === 1 ? ' stops an agent from working.' : ' stop agents from working.');
  // Nothing is red. That is "your agents work" only when one is connected and has worked here (owner, second review Q1).
  const left = m.count === 1 ? '1 thing is left.' : m.count + ' things are left.';
  const connected = (Array.isArray(m.agents) ? m.agents : []).filter((a) => a && a.kind === 'agent' && a.markKind === 'ready' && a.removed !== true);
  const worked = connected.filter((a) => a.facts && str(a.facts.lastAsked));
  if (!connected.length) return said('No agent is connected on this computer yet.', left);
  if (!worked.length) return (connected.length === 1 ? 'Your agent is connected' : 'Your agents are connected') + said(', but none has worked here yet.', left);
  return said(worked.length === 1 ? 'Your agent works.' : 'Your agents work.', left);
}

/**
 * The next card: the first item. An instruction update is asked ONE project
 * first (picture 03a: the first project that is yours alone, so the person
 * sees the new section once); once one was updated on this visit
 * (`o.seen` = the project names updated, newest first), ONE card covers the
 * rest together (picture 03b/06a) and the team repositories ask on it.
 * → {items, title, level, word, verb, index, of, seen} | null
 */
export function nextCard(m, o) {
  if (!m || !m.known || !m.items.length) return null;
  const seen = o && Array.isArray(o.seen) ? o.seen.filter((x) => typeof x === 'string' && x) : [];
  let first = m.items[0];
  let group = [first];
  if (first.group === 'instructions' && !first.adds) {
    const all = m.items.filter((i) => i.group === 'instructions' && !i.adds);
    const solo = all.find((i) => !i.team);
    if (seen.length || !solo) group = all;
    else { group = [solo]; first = solo; }
  }
  // The title names the projects that are yours; the team repositories are asked on the card (03b, 06a).
  const own = group.filter((i) => !i.team);
  const names = (own.length ? own : group).map((i) => i.title);
  const title = group.length > 1 ? namesOf(names) + ' · agent instructions'
    : first.group === 'team-token' ? first.title + ' · Team project'
    : first.group === 'copy' ? first.title + ' · project folder'
    : first.kind === 'project' ? first.title + ' · agent instructions'
      : first.kind === 'agent' && first.group === 'skills' ? first.title + ' · Curator skills'
        : first.unconfirmed ? first.title + ' didn’t confirm the connection'
          : first.lost ? first.title + LEFT_WORDS.lost : first.title;
  // A section's card opens its page (level 2): its verb is the section's own.
  // The card's word is its own projects' (03b: "Update available"), never the team repositories' amber.
  const face = own[0] || first;
  return { key: group.length > 1 ? 'instructions:all' : first.key, items: group, title, level: face.level, word: face.word, markKind: face.markKind, verb: first.verb, index: 1, of: m.count, first, seen: seen[0] || '' };
}

/** The rail's figure: {known, left, red}. */
export function railLeft(m) {
  return { known: !!(m && m.known), left: m && m.known ? m.count : 0, red: m && m.known ? m.red : 0 };
}
