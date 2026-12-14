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

/** The one door's words, everywhere (DESIGN.md verb map: secondary, sm). */
export const FIX_IN_SETUP = 'Fix in Setup';
/** The project header's ONE action, always (owner A8 refinement 4; s01). */
export const SETUP_FOR_PROJECT = 'Setup for this project';

/** Contract §3.1 / §3.8: the section ids and the flow ids a door may name. */
export const SETUP_SECTIONS = Object.freeze(['get-started', 'your-brain', 'team', 'connect', 'agents-brain', 'backup', 'messaging', 'orchestrate']);
export const SETUP_FLOWS = Object.freeze(['goals', 'connect', 'harness', 'custom', 'extension', 'skills', 'folder', 'instructions',
  'add-computer', 'backup-connect', 'first-source', 'chat-app', 'api-key', 'knowledge-folder', 'new-domain', 'new-project',
  'sb-join', 'sb-start', 'sb-invite', 'sb-token', 'sb-rotate', 'sb-leave', 'backup-token', 'backup-disconnect', 'read-token', 'undo']);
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
  if (flow === 'folder') return { ...t, flow, args: { domain, project } };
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

/** A fix spec ({label, attrs}) that IS a door — for the needs-you rows. */
export function doorFix(target) {
  return { label: FIX_IN_SETUP, attrs: { 'data-setup-door': JSON.stringify(target) }, door: true };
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
  return doorFix(projectTarget(domain, project, cls, { harness: it && it.tool }));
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
