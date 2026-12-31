// views/setup/left.js — WHAT IS LEFT on this computer (v4.17.1, package UI;
// owner approval A31, pictures 01b–09, findings C1–C6, D1, B6).
//
// PURE and DOM-free: ONE answer that the Setup head ("Setup · N left"), the
// card's "1 of N", the rail's Setup figure and Home's rows that open Setup
// all read, so they can never disagree (scripts/test-setup-left.js).
//
// THE COUNT RULE (v4.22.0, B2 F15). "Left" is what NEEDS the person and Setup
// can fix on THIS computer (`needs`): red and amber, so Home’s badge and
// its rows count the same things. What still works as it is (an optional
// update, an agent nobody connected yet, a token that ends soon) is listed
// under "When you have time" (`later`) and is in no number. Health reviews
// never count. A project with no folder here is a quiet line ("Folder not
// set"). An agent Setup cannot connect by itself here (Antigravity on
// Windows) is a quiet line.
//
// THE ORDER IS FIXED (owner, 2026-12-22): a need never moves a row. Agents
// stand in AGENT_ORDER, projects by name; a mark shows a need in place.
//
// ONE ROW PER PROJECT, ONE PER AGENT (C1): a project's needs from several
// harnesses and files are ONE item; a harness's own needs (connect, skills)
// are the agent's item, never a project's (C4).
//
// THREE LEVELS (C2, R5): red — an agent can't work (a connect that failed);
// amber — needs you (a team repository waits for a choice; agent
// instructions missing; skills missing; changes to commit or push, which wear
// the ◆ on every screen); grey — when you have time (Update available, Not connected). One word per state (C5).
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
import { fmtDayMonth } from '../../shared/format.js';
import { TEAM_SEAT, SKILLS_WORDS, SKILLS_PART, SKILLS_NONE } from '../../shared/words.js';
import { rowName } from '../../shared/agent-name.js';
import { githubNeeds, githubFace } from './github.js';

/** The agents' fixed order; any other stands after these in the server's order, Claude & ChatGPT last. */
export const AGENT_ORDER = Object.freeze(['claude-code', 'claude-desktop', 'codex', 'antigravity', 'opencode', 'cursor']);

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
  // v4.24.0: one word for what other computers cannot get yet; and one for a project that is not on GitHub.
  unsent: 'Not sent yet',
  unsaved: 'Not saved in git yet',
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
    const ok = reads.some((n) => list.some((f) => f.name === n && (f.state === 'current' || f.state === 'older' || f.state === 'custom'
      || (f.state === 'link' && f.linkTo && list.some((t) => t.name === f.linkTo && (t.state === 'current' || t.state === 'older' || t.state === 'custom'))))));
    if (ok) continue;
    const file = reads.find((n) => !list.some((f) => f.name === n)) || reads.find((n) => list.some((f) => f.name === n && f.state === 'no-section')) || null;
    if (!file) continue;
    const absent = !list.some((f) => f.name === file);
    const who = labelOfHarness(tool);
    const only = reads.length === 1 ? ' reads only ' + file : ' reads ' + reads.join(' and ');
    const sentence = file + (absent ? ' is missing: ' : ' has no Curator section: ') + who + only;
    const files = [{ name: file, state: absent ? 'missing' : 'no-section' }].concat(list.filter((f) => f.name !== file));
    return { file, sentence, files, plain: file + (absent ? ' is missing' : ' has no Curator section') + ', so ' + who + ' doesn’t know to read this project.' };
  }
  return null;
}

export const labelOfHarness = (id) => rowName(str(id));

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
  // An agent connected or used here misses its instruction file (the project page's steps read this).
  if (Array.isArray(it.instructionsMissing) && it.instructionsMissing.length) line.missing = true;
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
      files: need ? need.files : pf ? pf.states : null, ...(need ? { file: need.file, need: need.sentence, plain: need.plain } : {}) };
  } else if (it.stops === true) {
    // v4.19.0 (F19): an old section that can really stop an agent is a need on every screen.
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: W(it.stopsWords), sub: LEFT_WORDS.instructionsLine, verb: 'Update', group: 'instructions', stops: true };
  } else if ((pf && pf.older.length) || (!pf && has('instructions-old'))) {
    item = { level: 'grey', word: 'Update available', markKind: 'update', detail: LEFT_WORDS.update, sub: LEFT_WORDS.instructionsLine, verb: 'Update', group: 'instructions' };
  }
  // v4.20.1: another copy of the project's folder is a need Setup can fix (the folder step asks which one it is), so it counts here
  // like every need Setup owns, and the line, the count and the right side say the same. Asked after the project's other needs; an optional update never hides it.
  if ((!item || item.level === 'grey') && has('copy')) {
    const copyNeed = needs.find((n) => n && n.cls === 'copy' && Array.isArray(n.folders) && n.folders.length);
    const folders = copyNeed ? copyNeed.folders.filter((f) => typeof f === 'string' && f) : [];
    item = { level: 'amber', word: 'Needs you', markKind: 'needs-you', detail: 'The code folder of project ' + name + ' exists twice', sub: 'Choose which one is its folder', verb: 'Choose', group: 'copy', ...(folders.length ? { folders } : {}) };
  }
  if (item) {
    Object.assign(line, { word: item.word, markKind: item.markKind, sub: item.sub, counted: true }, item.group === 'copy' ? { needClass: 'copy' } : {});
    return { line, item: Object.assign(item, { key: line.key, kind: 'project', domain: ids.domain, project: ids.project, title: name, target: target(item.group === 'copy' ? 'folder' : item.adds ? 'instructions' : null) }) };
  }
  const missingInstr = Array.isArray(it.instructionsMissing) && it.instructionsMissing.length ? it.instructionsMissing : null;
  if (missingInstr) {
    const need = instructionsNeed(missingInstr, pf ? pf.states : missingInstr.filter((m) => !m.absent).map((m) => ({ name: m.file, state: 'no-section' })));
    const step = {
      key: line.key, kind: 'project', domain: ids.domain, project: ids.project, title: name,
      level: 'amber', word: 'Needs you', markKind: 'needs-you',
      detail: need ? need.sentence : LEFT_WORDS.noInstructions, sub: LEFT_WORDS.instructionsLine,
      verb: 'Update', group: 'instructions', adds: true,
      files: need ? need.files : pf ? pf.states : null,
      ...(need ? { file: need.file, need: need.sentence, plain: need.plain } : {}),
      target: target('instructions'),
    };
    return { line: Object.assign(line, { word: step.word, markKind: step.markKind, sub: step.sub, step }), item: null };
  }
  if (c && !c.ask) return { line: Object.assign(line, { word: commitWord(c), markKind: 'needs-you', sub: 'Agent instructions updated' }), item: null };
  if (pf && pf.team.length && settled) return { line: Object.assign(line, { sub: LEFT_WORDS.teamLeft }), item: null };
  // v4.22.0: the person just changed this project and its check has not answered yet: said so, never the state from before.
  if (it.checking === true) return { line: Object.assign(line, { word: 'Checking…', markKind: 'working' }), item: null };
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
  if (!item) {
    // v4.22.0 (C1 F4): connected, and it has not asked The Curator anything since: never a green tick yet.
    if (line.connected && it.tryIt) Object.assign(line, { word: 'Waiting', markKind: 'waiting' });
    return { line, item: null };
  }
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
  return files.length && it.folderSet !== false ? { folder: str(c.folder), files, push: names(c.push).filter((f) => files.includes(f)), ...(c.local === true ? { local: true } : {}), ...(c.ask === true ? { ask: true } : {}) } : null;
}
/** Its one word: Not sent yet, or (a project with no place on GitHub) Not saved in git yet. */
export const commitWord = (c) => (c.local ? LEFT_WORDS.unsaved : LEFT_WORDS.unsent);
const filesOf = (l) => (l.length > 2 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join(' and '));

/**
 * The request an agent is given (B6; v4.21.1: safe in a person's real repository).
 * ONE request for every folder, waiting for a commit or only for a push: the plain
 * case is done, every other state stops, and git itself decides wherever it can.
 *   1 one look (branch, both sides, the index) and a short list of what may go on;
 *   3 `git add` of the named files, then a fast-forward: git takes it exactly when
 *     GitHub has not touched them or has the same text, so nothing is ever dropped;
 *     An ignored file of the person's is never overwritten (--no-overwrite-ignore);
 *   4 what the commit really holds is read back (a hook can add files);
 *   5 everything that would be sent is read once, whoever committed it, and goes
 *     by remote and refspec, never by what `git push` means in this repository.
 * --no-relative: diff.relative=true hides what lies above a nested folder. It needs git
 * 2.28; step 2 has it too, so an older git stops there, before anything changed.
 * scripts/test-setup-commit-request.js follows this text on real repositories and
 * takes each guard out of it to show, in git, what then goes wrong.
 * `list` = [{folder, files}]. Pure; the one wording, also the apply answer's
 * (routes/setup-instructions-all.js commitSummary).
 */
export function commitPrompt(list) {
  const all = (Array.isArray(list) ? list : []).filter((x) => x && Array.isArray(x.files) && x.files.length);
  if (!all.length) return '';
  return `The Curator updated its short section in the files named here. Commit them and send them to GitHub, and leave all my other work as it is. Another of my computers may have sent the same text already.

${all.map((x) => `- ${x.folder}: ${filesOf(x.files)}`).join('\n')}

Do these steps in order in each folder; <files> are its files above. Use only the git commands written here. Never force, and never skip a hook. If a command fails, stop, unless its step says otherwise. "Stop" means: change nothing more in that folder, do step 6 there, and go on with the next.

1. Run \`git fetch\`, then \`git status --porcelain --branch -- <files>\`. Its first line shows the branch:
   - \`## X...R/X\` (the same branch X on the remote R): go on, but stop if the fetch failed.
   - \`## HEAD (no branch)\`: stop.
   - Anything else: this branch has no place of its own on GitHub. Skip steps 3 and 5; a failed fetch does not matter.
   Each other line starts with a code. Stop if a code is not one single letter, \`M\` or \`A\`: \`MM\` means I staged another text than the file’s.
2. Stop if \`git diff --no-relative HEAD -- <files>\` shows a change outside The Curator’s section ("Working state"). All of .curator-project is The Curator’s.
3. Run \`git add -- <files>\`, then \`git merge --ff-only --no-autostash --no-overwrite-ignore "@{u}"\`. If git refuses the merge, run \`git restore --staged -- <files>\` and stop.
4. If \`git diff HEAD -- <files>\` now shows nothing, go to step 5. Otherwise run \`git commit -m "Update The Curator section" -- <files>\`, then \`git show --no-relative --name-only --format= HEAD\`. If it lists any other file, a hook added it: run \`git reset --soft HEAD~1\`, then \`git restore --staged -- <files>\`, and stop.
5. Read \`git log --no-relative -p -m "@{u}..HEAD"\`: all of it would be sent. If it is empty, go to step 6. If it shows anything but The Curator’s section in <files>, send nothing and stop: it is my unfinished work. Otherwise run \`git push --no-follow-tags R HEAD:refs/heads/X\`.
6. Run \`git status --short\` and tell me in one line what you did or why you stopped, which commits are not sent, and which other changes of mine it shows. If the branch is not the repository’s main one, name it: my other computers get the change only where that branch goes.

Git names files from the repository’s top, which can be above the folder: a file of the same name elsewhere is not one of <files>.
`;
}

/** What each project still waits for, after git was asked again: "conduit: AGENTS.md is saved in git, not sent yet". Pure. */
export function commitWaits(list) {
  return (Array.isArray(list) ? list : []).map((p) => {
    const push = p.push || [];
    const open = p.files.filter((f) => !push.includes(f));
    const say = (l, w) => (l.length ? filesOf(l) + (l.length === 1 ? ' is ' : ' are ') + w : '');
    return (p.title || p.project || p.folder) + ': ' + [say(open, p.local ? 'not saved in git yet' : 'not sent yet'), say(push, 'saved in git, not sent yet')].filter(Boolean).join('; ');
  }).join(' · ');
}

/**
 * The request an agent is given when GitHub has a newer text of the named files. A project is asked about only when
 * its section here is not committed, or not pushed, so "clean, then pull" could never bring anything in:
 *   1–2 the branch is GitHub's main one, and nothing of these files is staged, deleted or new;
 *   3 only The Curator's section differs here (any other word of the person's stops it);
 *   4 these files alone go into git's stash, which keeps them; every other change stays where it is;
 *   5 a fast-forward: git refuses it when a commit here is not on GitHub, or when it would overwrite other work;
 *     then the files are put back as they were, and the person is asked.
 * scripts/test-setup-commit-request.js §6 follows this text on real repositories.
 * `list` = [{folder, files}]. Pure.
 */
export function newerPrompt(list) {
  const all = (Array.isArray(list) ? list : []).filter((x) => x && Array.isArray(x.files) && x.files.length);
  if (!all.length) return '';
  return `GitHub has newer agent instructions than the folders named here. Bring GitHub’s text into these folders, and keep all my own work.

${all.map((x) => `- ${x.folder}: ${filesOf(x.files)}`).join('\n')}

Do these steps in order in each folder; <files> are its files above. Use only the git commands written here. Never commit, push, force or reset. If a command fails, stop, unless its step says otherwise. "Stop" means: change nothing more in that folder, do step 6 there, and go on with the next.

1. Run \`git fetch origin\`, then \`git status --porcelain --branch -- <files>\`. Go on only if the first line begins with \`## X...origin/X\` (the same branch X twice). Stop if any other line does not begin with a space and \`M\`.
2. Run \`git ls-remote --symref origin HEAD\`. Stop if it does not name \`refs/heads/X\`: the newer text is on another branch.
3. Stop if \`git diff --no-relative HEAD -- <files>\` shows a change outside The Curator’s section ("Working state"). All of .curator-project is The Curator’s.
4. If step 1 listed a file, run \`git stash push -m "The Curator section before the update" -- <files>\`. This puts only these files aside, and git keeps them.
5. Run \`git merge --ff-only --no-autostash --no-overwrite-ignore "@{u}"\`. If git refuses, run \`git stash pop\` (only if you did step 4) and stop.
6. Tell me in one line what you did or why you stopped. If you put a text aside, say that it is still in \`git stash list\`. If you stopped, show me both versions of <files> and ask me which one to keep.
`;
}

/** The one thing left for these projects: one request for an agent. Several: What is left's shared card; one: that project's own. Pure. */
export function commitEntry(list) {
  const real = Array.isArray(list) ? list.filter((p) => p && p.ask !== true) : [];
  if (!real.length) return null;
  const names = real.map((p) => p.title || p.project || p.folder).filter(Boolean);
  const local = real.every((p) => p.local);
  const files = [...new Set(real.flatMap((p) => p.files))];
  return { key: 'commit', kind: 'commit', level: 'amber', word: local ? LEFT_WORDS.unsaved : LEFT_WORDS.unsent, markKind: 'needs-you', local,
    title: namesOf(names) + (names.length === 1 ? ' has a note' : ' have notes') + (local ? ' to save in git' : ' to send'),
    // The card's own words: what changed, where, and what the agent does with it.
    head: local ? 'The change is only in this folder' : 'Your other computers don’t have this yet',
    says: 'The Curator’s note for your agents changed in ' + filesOf(files) + (real.length > 1 ? ' of ' + real.length + ' projects' : '') + '. Your agent ' + (local ? 'saves it in git' : 'sends it to GitHub') + ', and nothing else.',
    detail: local ? 'Your agent saves it in git, and nothing else' : 'Your agent sends it to GitHub, and nothing else', verb: 'Copy', group: 'commit', prompt: commitPrompt(real), list: real, names,
    projects: real.map((p) => ({ domain: p.domain, project: p.project })), target: { section: 'agents-brain', item: null, flow: null, args: {} } };
}
/** v4.21.1: one project's own request (`key` = 'project:<domain>/<project>'), or null. Pure. */
export const commitOf = (m, key) => commitEntry((m && Array.isArray(m.toCommit) ? m.toCommit : []).filter((p) => 'project:' + p.domain + '/' + p.project === key));

function oldestSince(list) {
  let best = null;
  let bestMs = Infinity;
  for (const p of list) {
    const t = typeof p.since === 'string' ? Date.parse(p.since) : NaN;
    if (Number.isFinite(t) && t < bestMs) { bestMs = t; best = p.since; }
  }
  return best;
}

/** Remote-checked grey "When you have time" cards from GET /api/setup/connect/sent, only for ask projects. Pure. */
export function sentEntries(toAsk, sent) {
  if (!Array.isArray(toAsk) || !toAsk.length || !Array.isArray(sent) || !sent.length) return [];
  const byKey = new Map();
  for (const s of sent) if (s && str(s.domain) && str(s.project)) byKey.set(s.domain + '/' + s.project, s);
  const onlyHere = [];
  const newer = [];
  for (const p of toAsk) {
    const s = byKey.get(p.domain + '/' + p.project);
    if (!s) continue;
    if (s.verdict === 'only-here') onlyHere.push({ ...p, since: typeof s.since === 'string' ? s.since : null });
    else if (s.verdict === 'newer') newer.push({ ...p, since: typeof s.since === 'string' ? s.since : null });
  }
  const out = [];
  if (onlyHere.length) {
    const names = onlyHere.map((p) => p.title || p.project || p.folder).filter(Boolean);
    const date = fmtDayMonth(oldestSince(onlyHere));
    const title = 'New agent instructions, only here';
    const says = namesOf(names) + (date ? ', since ' + date : '') + '. Your agents work fine meanwhile.';
    out.push({ key: 'sent:only-here', kind: 'sent', verdict: 'only-here', level: 'grey', word: LEVEL_WORDS.grey, markKind: 'update',
      title, head: title, says, detail: says, verb: 'Copy', group: 'sent', prompt: commitPrompt(onlyHere), list: onlyHere, names,
      projects: onlyHere.map((p) => ({ domain: p.domain, project: p.project })), target: { section: 'agents-brain', item: null, flow: null, args: {} } });
  }
  if (newer.length) {
    const names = newer.map((p) => p.title || p.project || p.folder).filter(Boolean);
    const date = fmtDayMonth(oldestSince(newer));
    // One project is named in the title; of several the line names them, as the other card does.
    const one = names.length === 1;
    const title = one ? 'GitHub has a newer ' + names[0] : 'GitHub has newer agent instructions';
    const says = (one ? (date ? 'Since ' + date + '. ' : '') : namesOf(names) + (date ? ', since ' + date : '') + '. ') + 'Nothing is lost.';
    out.push({ key: 'sent:newer', kind: 'sent', verdict: 'newer', level: 'grey', word: LEVEL_WORDS.grey, markKind: 'update',
      title, head: title, says, detail: says, verb: 'Copy', group: 'sent', prompt: newerPrompt(newer), list: newer, names,
      projects: newer.map((p) => ({ domain: p.domain, project: p.project })), target: { section: 'agents-brain', item: null, flow: null, args: {} } });
  }
  return out;
}
/** One project's own remote-checked card (`key` = 'project:<domain>/<project>'), or null. Pure. */
export function sentOf(m, key) {
  const list = m && Array.isArray(m.toAsk) ? m.toAsk.filter((p) => 'project:' + p.domain + '/' + p.project === key) : [];
  return sentEntries(list, m && m.sent)[0] || null;
}

/** Projects /sent could not check on GitHub (verdict 'unknown'), and their one quiet sentence. Pure. */
export function sentUnknown(toAsk, sent) {
  if (!Array.isArray(toAsk) || !toAsk.length || !Array.isArray(sent) || !sent.length) return { list: [], names: [], sentence: '' };
  const byKey = new Map();
  for (const s of sent) if (s && str(s.domain) && str(s.project)) byKey.set(s.domain + '/' + s.project, s);
  const list = [];
  for (const p of toAsk) {
    const s = byKey.get(p.domain + '/' + p.project);
    if (s && s.verdict === 'unknown') list.push(p);
  }
  const names = list.map((p) => p.title || p.project || p.folder).filter(Boolean);
  const sentence = !names.length ? '' : names.length === 1
    ? 'GitHub could not be asked whether ' + names[0] + '’s agent instructions were sent.'
    : 'GitHub could not be asked whether the agent instructions of ' + namesOf(names) + ' were sent.';
  return { list, names, sentence };
}

/** One project's own quiet sentence when /sent answered 'unknown' (`key` = 'project:<domain>/<project>'), or ''. Pure. */
export function sentUnknownOf(m, key) {
  const list = m && Array.isArray(m.toAsk) ? m.toAsk.filter((p) => 'project:' + p.domain + '/' + p.project === key) : [];
  return sentUnknown(list, m && m.sent).sentence;
}

// ── Start, GitHub and Team (v4.22.0): one line each, in place of the nine section rows ──
const sectionOf = (ov, id) => ov.sections.find((s) => s && s.id === id) || null;
const itemsOf = (sec) => (sec && Array.isArray(sec.items) ? sec.items.filter(Boolean) : []);
/** The domains of this computer, as Start counts them. */
export const domainsOf = (ov) => itemsOf(sectionOf(ov, 'your-brain')).filter((i) => /^domain:/.test(String(i.id || '')));

/**
 * What a new person sets up first, one item per thing (B2 F18: "Two steps to begin" are exactly these):
 * the API key (never when only agents are used), the knowledge folder, the first domain, its first source. Pure.
 */
export function startItems(ov) {
  const gs = sectionOf(ov, 'get-started');
  const yb = sectionOf(ov, 'your-brain');
  const out = [];
  const add = (id, section, title, detail, verb, target, x) => out.push({ key: 'start:' + id, kind: 'section', group: 'start', section, level: 'amber', word: 'Needs you', markKind: 'needs-you', title, detail, verb, target: { section, item: null, flow: null, args: {}, ...target }, ...x });
  const open = (id) => itemsOf(gs).some((i) => i.id === id && i.state === 'needs-you');
  const whyKey = (itemsOf(gs).find((i) => i.id === 'api-key') || {}).why || '';   // v4.24.0: a key set only in the environment is no longer read
  if (open('knowledge-folder')) add('knowledge-folder', 'get-started', 'Choose your knowledge folder', 'The folder where your pages are kept', 'Choose the folder', { flow: 'knowledge-folder' });
  if (open('api-key')) add('api-key', 'get-started', 'Add an API key', whyKey || 'It lets The Curator read your sources and answer you. Only using agents? You don’t need one.', 'Add an API key', { flow: 'api-key' }, { agentsOnly: true, ...(whyKey ? { why: whyKey } : {}) });
  if (yb && yb.state !== 'ready') {
    const doms = domainsOf(ov);
    if (!doms.length) add('domain', 'your-brain', 'Name your first domain', 'A subject, like “Garden” or “Work”', 'New domain', { flow: 'new-domain' });
    // Without a key nothing can be read, so an agents-only computer is not asked for a source.
    else if (ov.agentsOnly !== true) { const d = String(doms[0].id).slice(7); add('source', 'your-brain', 'Add your first source', (W(doms[0].title) || d) + ' has no pages yet', 'Add a source', { flow: 'first-source', args: { domain: d } }); }
  }
  return out;
}

export const LAYER_TITLES = Object.freeze({ start: 'Start', github: 'GitHub and your computers', team: 'Team' });
const OFF = Object.freeze({ word: 'Not yet', markKind: 'off' });
const READY = Object.freeze({ word: 'Ready', markKind: 'ready' });
const NEED = Object.freeze({ word: 'Needs you', markKind: 'needs-you' });

/** GitHub and your computers as one state: the worst of Backup and the tokens. A mark and its word say the same thing. Pure. */
function githubLayerFace(backup, rows) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  const gh = githubFace(list);
  if (backup && backup.tokenRefused === true) return { word: 'Stopped', markKind: 'error' };
  if (gh.markKind === 'error' || gh.markKind === 'needs-you') return gh;
  if (backup && backup.counted && backup.state !== 'ready' && backup.state !== 'off') return NEED;
  if (gh.markKind === 'update') return gh;
  return (backup && backup.state === 'ready') || gh.markKind === 'ready' ? READY : OFF;
}

const RANK = { red: 0, amber: 1, grey: 2 };
// One order inside a level (picture 01b): projects, then agents, then the commit row.
const KIND_RANK = { section: 0, project: 1, agent: 2, github: 2, commit: 3, sent: 3 };

/**
 * THE ANSWER. → { known, items (every one, ordered red > amber > grey; projects,
 * then agents, then the commit), needs (what is left) and later (when you have
 * time), count = needs.length, red, amber, grey, projects and agents (lines, in
 * their fixed order), checking (nothing is left so far, and the first check since the app started still goes), layers (the lines of Start, GitHub and Team), teams,
 * messages, fixAll (the items one press can do without a choice) }.
 */
export function leftModel(ov, x) {
  const xx = x || {};
  if (!ov || ov.ok === false || ov.v !== 2 || !Array.isArray(ov.sections)) {
    return { known: false, items: [], needs: [], later: [], count: 0, red: 0, amber: 0, grey: 0, projects: [], agents: [], hiddenAgents: [], ownAgents: [], layers: [], teams: [], messages: false, toCommit: [], toAsk: [], sent: null, sentUnknown: { list: [], names: [], sentence: '' }, fixAll: [] };
  }
  const projects = [];
  const agents = [];
  const items = startItems(ov);
  const toCommit = [];
  const toAsk = [];
  for (const it of projectItems(ov)) {
    const e = projectEntry(it, xx);
    projects.push(e.line);
    if (e.item) items.push(e.item);
    const c = commitOfItem(it);
    if (c) (c.ask ? toAsk : toCommit).push({ ...c, domain: e.line.domain, project: e.line.project, title: e.line.title });
  }
  for (const it of harnessItems(ov)) {
    const e = agentEntry(it);
    agents.push(e.line);
    if (e.item) items.push(e.item);
  }
  // v4.21.0 (WP5): Phone & web, the last agents' row: never a need (it is optional), so never counted.
  const ph = phoneLine(ov);
  if (ph) agents.push(ph);
  // F35: the harnesses the person hid on this computer: [{ harness, title }], for the page that brings them back.
  const conn = sectionOf(ov, 'connect');
  const hiddenAgents = (conn && Array.isArray(conn.hidden) ? conn.hidden : []).map((h) => ({ harness: str(h && h.harness), title: str(h && h.title) })).filter((h) => h.harness && h.title);
  const c = commitEntry(toCommit);
  if (c) items.push(c);
  const sent = Array.isArray(xx.sent) ? xx.sent : null;
  for (const s of sentEntries(toAsk, sent)) items.push(s);
  // v4.20.0 (F66): GitHub access counts each token that needs something, once and only there.
  const github = sectionOf(ov, 'github');
  const rows = github && Array.isArray(github.rows) ? github.rows : [];
  for (const n of githubNeeds(rows)) items.push({ ...n, key: 'github:' + n.id, kind: 'github', group: 'github', sub: '', target: { section: 'github', item: null, flow: 'github-token', args: { row: n.id } } });
  const backup = sectionOf(ov, 'backup');
  // A second computer knows this backup and this one never sent: the one press is on Backup's own page.
  if (backup && backup.counted === true && backup.tokenRefused !== true && backup.state === 'needs-you') {
    items.push({ key: 'section:backup', kind: 'section', section: 'backup', group: 'backup', ...NEED, level: 'amber', title: 'Backup', detail: 'This computer has not backed up yet', verb: 'Open Backup', opens: 'sync', target: { section: 'backup', item: null, flow: null, args: {} } });
  }
  const team = sectionOf(ov, 'team');
  const teams = (team && Array.isArray(team.teams) ? team.teams : []).filter((t) => t && str(t.domain) && str(t.project));
  const start = items.filter((i) => i.group === 'start');
  const layer = (id, sub, face) => ({ key: 'layer:' + id, kind: 'layer', title: LAYER_TITLES[id], sub, ...face });
  const layers = [
    layer('start', 'API key · Folder · Domains', start.length ? NEED : READY),
    layer('github', 'Backup · Access · Computers', githubLayerFace(backup, rows)),
    layer('team', 'Shared Brains · Projects', team && team.tokenRefused === true ? { word: 'Not sending', markKind: 'error' } : itemsOf(team).length || teams.length ? READY : OFF),
  ];
  items.sort((a, b) => (RANK[a.level] - RANK[b.level]) || (KIND_RANK[a.kind] - KIND_RANK[b.kind]));
  const place = (l) => (l.kind === 'phone' ? 1e6 : AGENT_ORDER.indexOf(l.harness) === -1 ? 1e3 : AGENT_ORDER.indexOf(l.harness));
  const byName = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }) || (a.key < b.key ? -1 : 1);
  const n = (lv) => items.filter((i) => i.level === lv).length;
  const isNeed = (i) => i.level !== 'grey';
  // An agent found here that nobody connected is no thing to do: its row under Agents says so, with an empty ring.
  const offer = (i) => i.level === 'grey' && i.group === 'connect';
  const needs = items.filter(isNeed);
  return {
    known: true, checking: !needs.length && (sectionOf(ov, 'agents-brain') || {}).firstCheck === true, items, needs, later: items.filter((i) => !isNeed(i) && !offer(i)), count: needs.length, red: n('red'), amber: n('amber'), grey: n('grey'),
    projects: projects.sort(byName), agents: agents.map((l, i) => ({ l, i })).sort((a, b) => (place(a.l) - place(b.l)) || (a.i - b.i)).map((y) => y.l),
    hiddenAgents, ownAgents: (conn && Array.isArray(conn.own) ? conn.own : []).map(str).filter(Boolean), layers, teams, messages: !!(sectionOf(ov, 'messaging') && sectionOf(ov, 'messaging').state === 'ready'), toCommit, toAsk, sent, sentUnknown: sentUnknown(toAsk, sent),
    // One press, no choice: connects, instruction updates outside a team's repository, skills.
    fixAll: items.filter((i) => !offer(i) && (i.group === 'connect' || i.group === 'skills' || (i.group === 'instructions' && !i.team && !i.adds))),
  };
}

/** "7 left" / "nothing left" / "checking…": the head's words and the rail's (`left`, or a model's `count`). Pure. */
export const leftCount = (m) => { const n = m.left || m.count; return n ? n + ' left' : m.checking ? 'checking…' : 'nothing left'; };
/** The head: "Setup · 7 left" / "Setup · nothing left". */
export function leftTitle(m) {
  if (!m || !m.known) return 'Setup';
  return 'Setup · ' + leftCount(m);
}
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four'];
/** The head's sentence: how the agents are, or what a new person does first. The number stands in the title and in What is left, never here. */
export function leftSentence(m) {
  if (!m || !m.known) return 'Setup could not be read just now.';
  if (m.red) return m.red + (m.red === 1 ? ' stops an agent from working.' : ' stop agents from working.');
  // "Your agents work" only when one is connected and has worked here (owner, second review Q1).
  const connected = (Array.isArray(m.agents) ? m.agents : []).filter((a) => a && a.kind === 'agent' && a.connected);
  const worked = connected.filter((a) => a.markKind !== 'waiting' && a.facts && str(a.facts.lastAsked));
  if (!connected.length) {
    const first = m.items.filter((i) => i.group === 'start').length;
    return first ? NUMBERS[first] + (first === 1 ? ' step to begin.' : ' steps to begin.') : 'No agent is connected on this computer yet.';
  }
  if (!worked.length) return (connected.length === 1 ? 'Your agent is connected' : 'Your agents are connected') + ', but none has worked here yet.';
  return worked.length === 1 ? 'Your agent works.' : 'Your agents work.';
}

/** A thing that is left, by name: "engine-sim · agent instructions". One naming for the card, the rows and a branch's own card. Pure. */
export function itemName(it) {
  return it.group === 'team-token' ? it.title + ' · Team project'
    : it.group === 'copy' ? it.title + ' · project folder'
      : it.kind === 'project' ? it.title + ' · agent instructions'
        : it.group === 'skills' ? it.title + ' · Curator skills'
          : it.unconfirmed ? it.title + ' didn’t confirm the connection'
            : it.lost ? it.title + LEFT_WORDS.lost : it.name || it.title;
}

/** What else is left, in one line under the narrow form's card: "1 more · 1 update", "Then: name your first domain". '' when nothing is. Pure. */
export function restWords(m, card) {
  const covered = new Set(card ? card.items.map((i) => i.key) : []);
  const more = m.needs.filter((i) => !covered.has(i.key));
  const later = m.later.filter((i) => i.kind !== 'sent');   // the grey cards are never counted
  const ups = later.filter((i) => i.markKind === 'update').length;
  const rest = later.length - ups;
  if (more.length === 1 && more[0].group === 'start' && !m.later.length) return 'Then: ' + more[0].title.charAt(0).toLowerCase() + more[0].title.slice(1);
  // Behind a card, the grey cards are named without a number (with no card they stand on level one themselves).
  const hints = card && !rest && m.later.length > later.length ? 'when you have time' : '';
  return [more.length ? more.length + ' more' : '', ups ? ups + (ups === 1 ? ' update' : ' updates') : '', rest ? rest + ' when you have time' : '', hints].filter(Boolean).join(' · ');
}

/**
 * The next card: the first thing that needs the person (never what can wait). An instruction update is asked ONE project
 * first (picture 03a: the first project that is yours alone, so the person
 * sees the new section once); once one was updated on this visit
 * (`o.seen` = the project names updated, newest first), ONE card covers the
 * rest together (picture 03b/06a) and the team repositories ask on it.
 * → {items, title, level, word, verb, index, of, seen} | null
 */
export function nextCard(m, o) {
  if (!m || !m.known || !m.needs.length) return null;
  const seen = o && Array.isArray(o.seen) ? o.seen.filter((x) => typeof x === 'string' && x) : [];
  let first = m.needs[0];
  let group = [first];
  if (first.group === 'instructions' && !first.adds) {
    const all = m.needs.filter((i) => i.group === 'instructions' && !i.adds);
    const solo = all.find((i) => !i.team);
    if (seen.length || !solo) group = all;
    else { group = [solo]; first = solo; }
  }
  // The title names the projects that are yours; the team repositories are asked on the card (03b, 06a).
  const own = group.filter((i) => !i.team);
  const names = (own.length ? own : group).map((i) => i.title);
  const title = group.length > 1 ? namesOf(names) + ' · agent instructions'
    : itemName(first);
  // A section's card opens its page (level 2): its verb is the section's own.
  // The card's word is its own projects' (03b: "Update available"), never the team repositories' amber.
  const face = own[0] || first;
  return { key: group.length > 1 ? 'instructions:all' : first.key, items: group, title, level: face.level, word: face.word, markKind: face.markKind, verb: first.verb, index: 1, of: m.count, first, seen: seen[0] || '' };
}

/** The rail's figure: {known, left, red}. */
export function railLeft(m) {
  return { known: !!(m && m.known), ...(m && m.checking ? { checking: true } : {}), left: m && m.known ? m.count : 0, red: m && m.known ? m.red : 0 };
}
