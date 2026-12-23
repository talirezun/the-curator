// views/setup/items.js — ONE THING'S FACTS ON THIS COMPUTER (v4.17.0, package F;
// contract §3.4 DetailRow): GET /item's rows as the parts Setup draws, each
// with at most one action (a SetupTarget). PURE and DOM-free.

import { KEEP_COMPUTERS_IN_STEP, SKILLS_WORDS } from '../../shared/words.js';
import { kindOfState, wordsOf, allItems } from './model.js';
import { routeOf } from '../../shared/route.js';
import { sectionOfItem } from './target.js';

/** Do these words already say an age (shared/format.js's ladder)? Then the row's route mark leaves its own out: one time per row. */
export const saysAge = (s) => /\b(just now|dated ahead|\d+ [a-z]+ ago)\b/i.test(String(s || ''));

/** The title of a drill-in row by its fixed id (contract §3.4). */
const ROW_TITLES = Object.freeze({
  folder: 'Project folder', 'first-handoff': 'First handoff', brief: 'Brief',
  mcp: 'Connection', skills: 'Skills', 'last-call': 'Last call', 'last-save': 'Last save', runs: 'Setup’s changes',
  pages: 'Pages', sources: 'Sources', projects: 'Projects', backup: 'Backup', members: 'Members', 'last-update': 'Last update',
  token: 'GitHub token', shares: 'What it shares', 'send-get': 'Send and get', repository: 'Repository', 'last-backup': 'Last backup',
  automatic: 'Automatic backup', computers: 'Computers', 'add-computer': 'Use The Curator on another computer', lane: KEEP_COMPUTERS_IN_STEP,
});

const SHORT_SKILLS = Object.freeze([SKILLS_WORDS.part, SKILLS_WORDS.missing]);
/** Split "Claude Code · Can continue, 2 h ago" into a title and the rest. */
function splitDot(t) {
  const s = String(t || '');
  const i = s.indexOf(' · ');
  return i === -1 ? { title: s, rest: '' } : { title: s.slice(0, i), rest: s.slice(i + 3) };
}

/**
 * One DetailRow → a drawer line spec {kind|icon, title, sub, word, act, route, never}.
 * `info` rows are THINGS (an icon, no hollow circle that reads as a box).
 */
export function detailRow(r) {
  const id = String(r.id || '');
  const words = wordsOf(r.words, false);
  let title = ROW_TITLES[id] || '';
  let sub = words;
  if (!title) {
    if (/^file:/.test(id)) { title = id.slice(5); }
    else { const sp = splitDot(wordsOf(r.words, false)); title = sp.title || id; sub = sp.rest; }
  }
  // v4.19.0 (picture 01c): the lane's line says its state once; what it does is its card's business.
  const extra = r.sub && id !== 'lane' ? wordsOf(r.sub, false) : '';
  if (extra) sub = sub ? sub + ' · ' + extra : extra;
  const route = r.route ? routeOf(r, r.route, { aged: saysAge(sub) }) : null;
  const thing = r.state === 'info';
  return {
    // The precise words (versions, what is missing) when they say more: the page's "Technical details".
    tech: wordsOf(r.words, true) !== words && wordsOf(r.words, true) !== sub ? wordsOf(r.words, true) : '',
    id, title, sub, kind: thing ? undefined : kindOfState(r.state), icon: thing ? 'page' : undefined, state: r.state,
    // v4.18.0: the lane switch says its own state word (On / Off), never "Done".
    word: id === 'lane' && r.state !== 'needs-you' ? (r.state === 'off' ? 'Off' : 'On') : r.state === 'needs-you' ? 'Needs you' : r.state === 'update' ? (id === 'skills' && SHORT_SKILLS.indexOf(wordsOf(r.words, false)) !== -1 ? wordsOf(r.words, false) : 'Update available') : r.state === 'ready' ? 'Done' : undefined,
    act: r.act && r.act.words ? { words: wordsOf(r.act.words, false), target: r.act.target || null, copy: r.act.copy || null, lane: r.act.lane === 'off' ? 'off' : null } : null,
    route, never: r.never_pro === true,
    facts: r.facts && typeof r.facts === 'object' ? r.facts : null,
  };
}

/** The drill-in: {title, rows, actions, gone, checkedAt}. `ans` is GET /item's answer. */
export function drillModel(ans) {
  if (!ans) return { loading: true, rows: [], actions: [] };
  if (ans.ok === false) return { gone: ans.reason === 'item_gone', error: ans.reason !== 'item_gone', words: wordsOf(ans.words, false), rows: [], actions: [] };
  const rows = (Array.isArray(ans.rows) ? ans.rows : []).filter((r) => r && r.id)
    .map((r) => detailRow(r));
  // s03/s04: a project's folder that is set keeps ONE way to change it here.
  const pm = /^project:([^/]+)\/(.+)$/.exec(String(ans.id || ''));
  for (const r of rows) {
    if (pm && r.id === 'folder' && r.state === 'ready' && !r.act) {
      r.act = { words: 'Change…', target: { section: 'agents-brain', item: ans.id, flow: 'folder', args: { domain: pm[1], project: pm[2] } } };
    }
    // v4.24.0: no folder yet: its one press is the folder AND the files in it, one after the other (flows/prepare.js).
    if (pm && r.id === 'folder' && r.act && r.act.target && r.act.target.flow === 'folder' && r.state !== 'ready') {
      r.act = { ...r.act, words: 'Prepare the folder…', target: { ...r.act.target, flow: 'prepare' } };
    }
    // How a thing travels is shown only when it travels (git, The Curator).
    if (r.route && r.route.route === 'here') r.route = null;
  }
  return {
    id: ans.id, kind: ans.kind, section: sectionOfItem(ans.id),
    title: wordsOf(ans.title, false) || ans.id,
    rows,
    tech: rows.filter((r) => r.tech).map((r) => r.title + ': ' + r.tech),
    actions: (Array.isArray(ans.actions) ? ans.actions : []).filter((a) => a && a.words).map((a) => ({ id: a.id, words: wordsOf(a.words, false), href: a.href || null, target: a.target || null })),
    checkedAt: ans.checkedAt || null,
    mark: ans.mark || null,
  };
}

/** Find an item in an overview by id (list or fold). */
export function findItem(ov, id) {
  for (const s of (ov && Array.isArray(ov.sections) ? ov.sections : [])) {
    const it = allItems(s).find((i) => i && i.id === id);
    if (it) return { section: s, item: it };
  }
  return null;
}
