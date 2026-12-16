// views/projects/doors.js — v4.17.0 (package P1): THE DOORS INTO SETUP from
// Agents' brain and Home. "Pages show, Setup does" (owner A8, storyboard
// s01–s08): a page keeps every need VISIBLE, and the doing moves to Setup —
// ONE small "Fix in Setup" per need, and "Setup for this project" always in
// the project header. A door is a plain kit button carrying its Setup target
// as JSON in `data-setup-door`; views/projects/door-wire.js hands the press to
// `openSetupAt(target)` (contract §3.8). Nothing here opens, fetches or writes.
//
// DOM-FREE and PURE: scripts/test-doors-agents.js renders and checks it in Node.

import { button } from '../../shared/button.js';
import { needClass, FLOW_OF_CLASS } from '../../shared/project-mark.js';
import { LEFT_WORDS } from '../setup/left.js';
import { optionButton } from '../setup/page.js';

/** The one door's words, everywhere (DESIGN.md verb map: secondary, sm). */
export const FIX_IN_SETUP = 'Fix in Setup';
/** The project header's ONE action, always (owner A8 refinement 4; s01). */
export const SETUP_FOR_PROJECT = 'Setup for this project';

/** Contract §3.1 / §3.8: the section ids and the flow ids a door may name. */
export const SETUP_SECTIONS = Object.freeze(['get-started', 'your-brain', 'team', 'connect', 'agents-brain', 'backup', 'messaging', 'orchestrate', 'github']);
export const SETUP_FLOWS = Object.freeze(['goals', 'connect', 'harness', 'custom', 'extension', 'skills', 'folder', 'instructions',
  'add-computer', 'backup-connect', 'first-source', 'chat-app', 'api-key', 'knowledge-folder', 'new-domain', 'new-project',
  'sb-join', 'sb-start', 'sb-invite', 'sb-token', 'sb-rotate', 'sb-leave', 'backup-token', 'backup-disconnect', 'undo',
  // v4.20.0: one GitHub token (backup-token and sb-token lead to its row).
  'github-token',
  // v4.19.0: "Keep your computers in step"; a Team project (start, join, and leave or stop).
  'lane', 'team', 'team-join', 'team-leave']);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SLUG = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const isStr = (v) => typeof v === 'string' && v.length > 0;

/** The item id of a project (contract §3.1 grammar), or null. */
export function projectItemId(domain, project) {
  return SLUG.test(String(domain || '')) && SLUG.test(String(project || '')) ? 'project:' + domain + '/' + project : null;
}

/**
 * A door's target for one project: Setup › Agents' brain › that project, at
 * the flow that fixes `cls` (a need class, shared/project-mark.js) when it has
 * one — otherwise the project's item, where Setup offers what is left.
 */
export function projectTarget(domain, project, cls, o = {}) {
  const item = projectItemId(domain, project);
  const t = { section: 'agents-brain', item };
  // Another copy of the project on this computer is cured by choosing which
  // folder IS the project's (the folder flow); every other class as project-mark says.
  const flow = cls === 'copy' ? 'folder' : cls ? FLOW_OF_CLASS[cls] || null : null;
  if (!item) return t;
  // A harness's own need names it, so two harnesses' needs are two places in
  // Setup (never two doors to one place on one screen).
  const h = isStr(o.harness) ? { harness: o.harness } : {};
  // Another copy is a need of its own at the same step: Setup asks which of the two is the project's (F63).
  if (flow === 'folder') return { ...t, flow, args: { domain, project }, ...(cls === 'copy' ? { need: { cls } } : {}) };
  if (flow === 'instructions') return { ...t, flow, args: { domain, project, ...h } };
  // review m4: the project rides along, so the skills flow comes back to it (s04 → s04b).
  if (flow === 'skills' && isStr(o.harness)) return { ...t, flow, args: { harness: o.harness, domain, project } };
  if (flow === 'connect') return { ...t, flow, args: { domain, project, ...h } };
  return isStr(o.harness) ? { ...t, args: h } : t;
}

/** v4.17.1 (A32): a harness's own Connect flow in Setup — Setup › Connect › that harness (the Reconnect door). */
export function harnessConnectTarget(harness) {
  return { section: 'connect', item: 'harness:' + harness, flow: 'harness', args: { harness } };
}

/** The header's target: the project's own item in Setup (s07). */
export function projectSetupTarget(domain, project) {
  return { section: 'agents-brain', item: projectItemId(domain, project) };
}

/**
 * v4.19.0 (F18) — WHERE A SIDEBAR ROW'S STATUS WORD LEADS: the same Setup
 * target the project page's own door and Setup use for that need, or null
 * when Setup has nothing to solve for it (✓ Ready, "Not checked here", a need
 * Setup has no step for) — that word stays a plain mark.
 *   state = projectRowState(…): { word, markKind, counted, needClass? }
 * `keepWork`: an unfinished step in an open panel is never thrown away by this press.
 */
export function statusTarget(domain, project, state) {
  const s = state || {};
  if (!projectItemId(domain, project)) return null;
  let t = null;
  if (s.needClass) t = hasSetupFlow(s.needClass) ? projectTarget(domain, project, s.needClass) : null;
  else if (s.word === 'Folder not set') t = projectTarget(domain, project, 'folder');
  else if (s.word === LEFT_WORDS.commit) t = { section: 'agents-brain', left: 'commit' };
  else if (s.counted === true) t = projectTarget(domain, project, 'instructions');
  return t ? { ...t, keepWork: true } : null;
}

/**
 * v4.19.0 (F18) — ONE state for a project's row, from Setup's line and the
 * needs Setup does NOT own (a save under another name, another copy, newer
 * handoffs waiting), which the Handoffs tab counts too. The stronger wins: an
 * optional "Update available" beside such a need reads "Needs you". A project
 * with no folder here is never a need (A31 rule 4). Pure.
 *   line   views/setup/left.js's project line
 *   other  { count, needClass } of the needs Setup does not own
 *   read   the need classes (shared/project-mark.js needClass) of the page's
 *          own finished check, or null. They decide only while Setup has not checked the project yet: the list
 *          said "Not checked here" beside a page that had just checked it and
 *          showed four needs. Same classes and words as Setup's line
 *          (views/setup/left.js projectEntry), so nothing changes when Setup's
 *          answer arrives.
 */
export function projectRowState(line, other, read = null) {
  const o = other || {};
  const known = line.markKind === 'unknown' && Array.isArray(read) ? read : null;
  const own = known ? (known.includes('instructions') ? { word: 'Needs you', markKind: 'needs-you', counted: true, needClass: 'instructions' }
    : { word: 'Ready', markKind: 'ready', counted: false }) : { word: line.word, markKind: line.markKind || 'off', counted: line.counted === true, ...(line.needClass ? { needClass: line.needClass } : {}) };
  if (!(o.count > 0) || line.word === 'Folder not set' || own.markKind === 'needs-you') return own;
  return { word: 'Needs you', markKind: 'needs-you', counted: true, needClass: o.needClass || 'other' };
}

/** The status word as its own press (a sibling of the row, shared/sidebar.js `asideHtml`). */
export function statusDoor(domain, project, state, markHtml) {
  const t = statusTarget(domain, project, state);
  if (!t) return '';
  const id = ('mem-fix-' + domain + '--' + project).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  return optionButton({ cls: 'cur-sb-fix', id, inner: markHtml,
    extra: ' data-setup-door="' + esc(JSON.stringify(t)) + '" data-mem-fix-domain="' + esc(domain) + '" data-mem-fix-project="' + esc(project) + '"' +
      ' aria-label="' + esc(state.word + ' for ' + project + ', open Setup') + '"' });
}

/**
 * Is a target well-formed against the contract's allow-lists? (The page's own
 * check; Setup's `setupTarget` is the authority when it opens.) PURE.
 */
export function validTarget(t) {
  if (!t || typeof t !== 'object' || !SETUP_SECTIONS.includes(t.section)) return false;
  if (t.item !== undefined && t.item !== null && !(isStr(t.item) && /^(project:[^/\s]+\/[^/\s]+|domain:\S+|sharedbrain:\S+|harness:\S+|backup|api-key|knowledge-folder|first-source|ask|goals|messages|coming)$/.test(t.item))) return false;
  if (t.flow !== undefined && t.flow !== null && !SETUP_FLOWS.includes(t.flow)) return false;
  if (t.args !== undefined && (t.args === null || typeof t.args !== 'object' || Array.isArray(t.args))) return false;
  return true;
}

/**
 * ONE door: a secondary sm kit button carrying its target. `id` lets focus
 * come back to it when Setup closes (contract §3.8 `from`).
 */
export function setupDoor(target, o = {}) {
  return button({ kind: 'secondary', size: o.size === 'md' ? 'md' : 'sm', label: o.label || FIX_IN_SETUP, icon: o.icon, id: o.id,
    attrs: { 'data-setup-door': JSON.stringify(target || { section: 'agents-brain' }), ...(o.attrs || {}) } });
}

/**
 * v4.20.0 (F63): the words of the need a door stands beside, carried with the press, so Setup shows the person
 * the need they came for in the same words (door-wire.js reads them; Setup cleans and escapes them). Never part of WHERE the door leads.
 */
export const needSaid = (title, line) => (isStr(title) ? { 'data-setup-need': JSON.stringify({ title, line: isStr(line) ? line : '' }) } : {});

/** A fix spec ({label, attrs}) that IS a door — for the needs-you rows. `said` = needSaid(…). */
export function doorFix(target, said) {
  return { label: FIX_IN_SETUP, attrs: { 'data-setup-door': JSON.stringify(target), ...(said || {}) }, door: true };
}

/**
 * A needs-you item's press: the runs and the page's own choices STAY (Back up
 * now, Check again, What they read's documents and budget — A8: they are not
 * setup); every setup fix becomes ONE "Fix in Setup" at the flow that fixes it.
 *   it    { id, fix, tool, reasonWord? }   cls: the item's need class
 */
const KEPT_SETUP_ACTS = new Set(['sync', 'check']);
const KEPT_PRJ_ACTS = new Set(['documents-open', 'budget-open', 'tab-kit', 'reload', 'copy-continue', 'history-open']);
export function needFix(it, domain, project, cls) {
  const a = it && it.fix && it.fix.attrs ? it.fix.attrs : {};
  if (KEPT_SETUP_ACTS.has(a['data-setup-act']) || KEPT_PRJ_ACTS.has(a['data-prj-act'])) return it.fix;
  // v4.17.0 review M1: a need Setup has NO step for (a save under another
  // name, the project mark not committed or not marked, …) keeps its own
  // message to copy — a door would open Setup where nothing fixes it.
  if (!hasSetupFlow(cls) && COPY_ACTS.has(a['data-setup-act'])) return it.fix;
  return doorFix(projectTarget(domain, project, cls, { harness: it && it.tool }), needSaid(it && it.reason, it && it.detail));
}

/** Does Setup have a flow for this need class? (The ONE test a door is offered by.) */
export function hasSetupFlow(cls) {
  return cls === 'copy' || !!(cls && FLOW_OF_CLASS[cls]);
}
/** The page's own copy actions: a message or command the user pastes — not a setup write. */
const COPY_ACTS = new Set(['copy-fix-message', 'copy-message', 'copy-marker', 'copy-command']);

/**
 * A needs-you item's class (shared/project-mark.js needClass), from what the
 * page knows: the folder item, the server's to-fix kind via its P7-4 reason
 * word, or a harness's own state word.
 */
export function classOfNeed(it, reasonWord) {
  if (!it) return 'other';
  if (it.id === 'folder') return 'folder';
  if (/^copy:/.test(String(it.id || ''))) return 'copy';
  return needClass({ needId: '', reason: reasonWord || undefined, tool: it.tool || undefined, title: it.reason || '' });
}

/** A Setup overview section → is it a counted, not-ready main section? (Home's Setup need.) */
export function setupSectionNeeds(sec) {
  return !!(sec && sec.place === 'main' && sec.counted === true && sec.state !== 'ready' && sec.state !== 'coming' && sec.state !== 'off');
}
