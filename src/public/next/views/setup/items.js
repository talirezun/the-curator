// views/setup/items.js — A SECTION'S ITEMS AND AN ITEM'S DRILL-IN (v4.17.0,
// package F; owner A1, contract §3.1 Item and §3.4 DetailRow; s05, s06, s08).
//
// PURE and DOM-free. Every item a section lists is reachable INSIDE the panel
// (A1): a thing you OPEN (a domain, a Shared Brain, a project, an agent
// harness, Backup) is the app's pressable row (shared/row.js, `opens`) inside
// a drawer group's frame; a thing with a state and at most one action (the API
// key, the knowledge folder, Ask) is a drawer-group line (STYLE-AUDIT §3).
// Opening an item never leaves the panel: its drill-in is GET /item's rows,
// each a drawer line with ≤ 1 action (a SetupTarget) and its route mark.

import { KEEP_COMPUTERS_IN_STEP, OPEN_TO_NAME_IT, SKILLS_WORDS, UNNAMED_COMPUTER } from '../../shared/words.js';
import { fmtAgeSkew } from '../../shared/format.js';
import { kindOfState, wordsOf, allItems } from './model.js';
import { routeOf } from '../../shared/route.js';
import { sectionOfItem } from './target.js';

/** A filter box appears once a section lists more than this many items (A1). */
export const FILTER_OVER = 8;
/** Kinds whose row OPENS a drill-in inside the panel. */
export const OPENABLE = Object.freeze(['domain', 'sharedbrain', 'project', 'harness', 'backup']);
/** The tile icon per item kind (closed icon set). */
export const KIND_ICON = Object.freeze({ domain: 'domain', sharedbrain: 'team', project: 'project', harness: 'harness', backup: 'sync',
  'api-key': 'key', 'knowledge-folder': 'markdown', 'first-source': 'source', ask: 'chat', goals: 'choice', messages: 'send', coming: 'choice' });

/** The frame's label over a section's list (STYLE-AUDIT §7: open-able rows inside a drawer group's frame). */
export const GROUP_LABEL = Object.freeze({ 'your-brain': 'Domains', team: 'Shared Brains', connect: 'On this computer', backup: 'Backup', 'get-started': 'On this computer' });

/** Do these words already say an age (shared/format.js's ladder)? Then the row's route mark leaves its own out: one time per row. */
export const saysAge = (s) => /\b(just now|dated ahead|\d+ [a-z]+ ago)\b/i.test(String(s || ''));

const lc = (s) => String(s || '').toLowerCase();

/**
 * One item → a row spec. `idle` (a project not in use here) draws no mark and
 * no state word: only the fact (STYLE-AUDIT §8.1).
 */
export function itemRow(it, o) {
  const opts = o || {};
  const pro = !!opts.pro;
  const title = wordsOf(it.title, false) || it.id;
  const idle = it.group === 'idle';
  const summary = wordsOf(it.summary, pro);
  const kind = kindOfState(it.state);
  const markWord = it.mark && it.mark.word ? wordsOf(it.mark.word, pro) : '';
  // A project's mark is the ONE projectMark word (Home, the sidebar, the page, Setup agree).
  let meta = summary;
  if (it.kind === 'project' && markWord && !idle && summary.indexOf(markWord) !== 0) meta = markWord + (summary ? ' · ' + summary : '');
  const route = it.route ? routeOf(it, it.route, { aged: saysAge(summary) }) : null;
  return {
    id: it.id, kind: it.kind, title, meta, idle, state: it.state, markKind: idle ? null : kind,
    markWord: idle ? '' : (markWord || ''), opens: OPENABLE.indexOf(it.kind) !== -1,
    // Pro adds facts, not controls: the path / ids on a second meta line (s08).
    proLine: pro && it.title && it.title.pro && lc(it.title.pro) !== lc(title) ? wordsOf(it.title, true) : '',
    act: it.act && it.act.words ? { words: wordsOf(it.act.words, false), target: it.act.target || null, href: it.act.href || null, copy: it.act.copy || null } : null,
    route,
    icon: KIND_ICON[it.kind] || 'page',
  };
}

/** Does an item match the filter text (title, either words)? */
export function matches(it, q) {
  const t = lc(q).trim();
  if (!t) return true;
  return [wordsOf(it.title, false), wordsOf(it.title, true), wordsOf(it.summary, false)].some((x) => lc(x).indexOf(t) !== -1);
}

/**
 * A section's list: groups of rows, the filter box, the fold.
 *   st = { pro, filter: string, foldOpen: boolean|undefined }
 * → { filter: bool, groups: [{label, rows, fold?}], empty: bool, matchesNone: bool }
 * Agents' brain: "In use here" first, then the idle projects in a fold
 * ("N more projects, not in use here") that opens in Simple and Pro.
 */
export function sectionList(sec, st) {
  const s = st || {};
  const pro = !!s.pro;
  const items = Array.isArray(sec && sec.items) ? sec.items : [];
  const fold = sec && sec.fold && Array.isArray(sec.fold.items) ? sec.fold : null;
  const total = items.length + (fold ? Number(fold.count) || fold.items.length : 0);
  const showFilter = total > FILTER_OVER;
  const q = showFilter ? String(s.filter || '') : '';
  const rows = items.filter((i) => i && matches(i, q)).map((i) => itemRow(i, { pro }));
  const groups = [];
  if (sec && sec.id === 'agents-brain') {
    if (rows.length) groups.push({ label: 'In use here', rows });
    if (fold && fold.items.length) {
      const fr = fold.items.filter((i) => i && matches(i, q)).map((i) => itemRow(Object.assign({}, i, { group: i.group || 'idle' }), { pro }));
      // The fold opens in Simple and Pro (A1); a filter opens it (a match must never hide in a closed fold).
      const open = q ? true : s.foldOpen === undefined ? true : !!s.foldOpen;
      if (fr.length || !q) groups.push({ label: 'Not in use here', rows: fr, fold: { open, words: wordsOf(fold.words, pro) || (fold.count + ' more projects, not in use here'), count: Number(fold.count) || fr.length } });
    }
  } else if (rows.length) {
    groups.push({ label: GROUP_LABEL[sec && sec.id] || null, rows });
  }
  const shown = groups.reduce((n, g) => n + g.rows.length, 0);
  return { filter: showFilter, query: q, groups, empty: total === 0, matchesNone: !!q && shown === 0 };
}

/** The title of a drill-in row by its fixed id (contract §3.4). */
const ROW_TITLES = Object.freeze({
  folder: 'Project folder', 'first-handoff': 'First handoff', brief: 'Brief', 'read-token': 'GitHub token for foundations',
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
export function detailRow(r, o) {
  const pro = !!(o && o.pro);
  const id = String(r.id || '');
  const words = wordsOf(r.words, pro);
  let title = ROW_TITLES[id] || '';
  let sub = words;
  if (!title) {
    if (/^file:/.test(id)) { title = id.slice(5); }
    else { const sp = splitDot(wordsOf(r.words, false)); title = sp.title || id; sub = pro ? words : sp.rest; }
  }
  // v4.19.0 (picture 01c): the lane's line says its state once; what it does is its card's business.
  const extra = r.sub && id !== 'lane' ? wordsOf(r.sub, pro) : '';
  if (extra) sub = sub ? sub + ' · ' + extra : extra;
  const route = r.route ? routeOf(r, r.route, { aged: saysAge(sub) }) : null;
  const thing = r.state === 'info';
  return {
    id, title, sub, kind: thing ? undefined : kindOfState(r.state), icon: thing ? 'page' : undefined, state: r.state,
    // v4.18.0: the lane switch says its own state word (On / Off), never "Done".
    word: id === 'lane' && r.state !== 'needs-you' ? (r.state === 'off' ? 'Off' : 'On') : r.state === 'needs-you' ? 'Needs you' : r.state === 'update' ? (id === 'skills' && SHORT_SKILLS.indexOf(wordsOf(r.words, false)) !== -1 ? wordsOf(r.words, false) : 'Update available') : r.state === 'ready' ? 'Done' : undefined,
    act: r.act && r.act.words ? { words: wordsOf(r.act.words, false), target: r.act.target || null, copy: r.act.copy || null, lane: r.act.lane === 'off' ? 'off' : null } : null,
    route, never: r.never_pro === true,
    facts: r.facts && typeof r.facts === 'object' ? r.facts : null,
  };
}

/**
 * v4.19.0 (F4, F5, F6; picture 01c) — BACKUP'S PAGE: this computer's lines and
 * your other computers, each with ONE plain time. "Last backup" is said on the
 * Automatic backup line (its own line only while nothing was backed up yet);
 * "Use The Curator on another computer" only while Backup knows one. Pure.
 */
export function backupGroups(rows, pro) {
  const by = (id) => rows.find((r) => r.id === id) || null;
  const here = [];
  const repo = by('repository');
  if (repo && repo.kind === 'ready') {
    const name = pro ? /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(repo.sub) : null;
    here.push(Object.assign({}, repo, { title: 'Connected to GitHub', sub: name ? 'repository ' + name[1] : '' }));
  } else if (repo) here.push(repo);
  const on = !!repo && repo.kind === 'ready';
  const last = by('last-backup');
  const auto = by('automatic');
  const said = last && last.kind === 'ready' ? 'last backup ' + last.sub.charAt(0).toLowerCase() + last.sub.slice(1) : '';
  if (on && last && !said) here.push(Object.assign({}, last, { route: null }));
  if (on && auto) here.push(Object.assign({}, auto, { title: auto.sub || auto.title, sub: said }));
  const lane = by('lane');
  if (lane) here.push(Object.assign({}, lane, { route: null }));
  const add = by('add-computer');
  if (on && add) here.push(add);
  const pcs = by('computers');
  const list = pcs && pcs.facts && Array.isArray(pcs.facts.computers) ? pcs.facts.computers : [];
  const others = list.filter((c) => c && c.here !== true).map((c, i) => {
    const age = c.lastBackupAt ? fmtAgeSkew(c.lastBackupAt) : '';
    const unnamed = !c.name || c.name === UNNAMED_COMPUTER;
    return { id: 'computer-' + i, icon: 'computer', title: unnamed ? UNNAMED_COMPUTER : c.name, sub: [age ? 'last backup ' + age : 'no backup yet', unnamed ? OPEN_TO_NAME_IT : ''].filter(Boolean).join(' · ') };
  });
  return [{ label: 'On this computer', rows: here }].concat(others.length ? [{ label: 'Your other computers', rows: others }] : []);
}

/** The drill-in: {title, rows, actions, gone, checkedAt}. `ans` is GET /item's answer. */
export function drillModel(ans, o) {
  const pro = !!(o && o.pro);
  if (!ans) return { loading: true, rows: [], actions: [] };
  if (ans.ok === false) return { gone: ans.reason === 'item_gone', error: ans.reason !== 'item_gone', words: wordsOf(ans.words, pro), rows: [], actions: [] };
  const rows = (Array.isArray(ans.rows) ? ans.rows : []).filter((r) => r && r.id)
    // read-token is a Pro row (S24 "Pro words") — Pro adds facts, never a control Simple lacks
    // unless it is a need (then it shows in both).
    .filter((r) => pro || r.id !== 'read-token' || r.state === 'needs-you')
    .map((r) => detailRow(r, { pro }));
  // s03/s04: a project's folder that is set keeps ONE way to change it here.
  const pm = /^project:([^/]+)\/(.+)$/.exec(String(ans.id || ''));
  for (const r of rows) {
    if (pm && r.id === 'folder' && r.state === 'ready' && !r.act) {
      r.act = { words: 'Change…', target: { section: 'agents-brain', item: ans.id, flow: 'folder', args: { domain: pm[1], project: pm[2] } } };
    }
    // Simple shows how a thing travels only when it travels (git, The Curator); Pro shows every route.
    if (!pro && r.route && r.route.route === 'here') r.route = null;
  }
  const groups = ans.kind === 'backup' ? backupGroups(rows, pro) : null;
  // Backup's own page is offered here only while something there needs a press (the first backup).
  const own = groups && rows.some((r) => r.id === 'last-backup' && r.kind === 'ready');
  return {
    ...(groups ? { groups } : {}),
    id: ans.id, kind: ans.kind, section: sectionOfItem(ans.id),
    title: wordsOf(ans.title, false) || ans.id, proTitle: pro ? wordsOf(ans.title, true) : '',
    rows,
    actions: (Array.isArray(ans.actions) ? ans.actions : []).filter((a) => a && a.words && !(own && a.id === 'open-page')).map((a) => ({ id: a.id, words: wordsOf(a.words, false), href: a.href || null, target: a.target || null })),
    checkedAt: ans.checkedAt || null,
    mark: ans.mark || null,
  };
}

/**
 * A project's facts on this computer, for its own page in Setup: its folder, its
 * instruction files and EVERY agent harness here. All of them: a cut after six hid
 * agents without a word. Left out by name, never by number: the brief, a first
 * handoff that is there and an unset GitHub token for foundations (they belong to the
 * project's page; nothing here needs them).
 * One word per state: a ready fact says "Ready", like every Setup line. Pure.
 */
export function factsOf(dm) {
  return (dm && Array.isArray(dm.rows) ? dm.rows : [])
    .filter((r) => r && r.title && r.id !== 'brief' && !(r.id === 'first-handoff' && r.kind === 'ready') && !(r.id === 'read-token' && r.kind === 'off'))
    .map((r) => ({ kind: r.kind || 'info', title: r.title, sub: r.sub || '', word: r.word === 'Done' ? 'Ready' : (r.word || (r.kind === 'ready' ? 'Ready' : '')) }));
}

/** Find an item in an overview by id (list or fold). */
export function findItem(ov, id) {
  for (const s of (ov && Array.isArray(ov.sections) ? ov.sections : [])) {
    const it = allItems(s).find((i) => i && i.id === id);
    if (it) return { section: s, item: it };
  }
  return null;
}
