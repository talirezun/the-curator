// views/setup/tree.js — THE WIDE SETUP'S TREE (v4.20.0, F47–F50; pictures
// 15-setup-wide-*): every branch of Setup with its state, and where the panel
// is now.
//
// PURE and DOM-free (scripts/test-setup-tree.js). Narrow and wide are two
// forms of ONE state: `placeOf` reads the panel's own state (wire.js S: page,
// view, flow) and says which row of the tree that is. The tree keeps nothing.
//
// ORDER (owner, 2026-12-16): what needs something stands first, then the rest
// in the order of the projects list. A row says a word only when it is not
// fine: Ready and Connected are the mark alone.
//
// KEYS (wire.js treeKey): up and down move, right opens a group, left closes it
// or goes to the parent, Home and End, a letter jumps to the next name. Enter
// shows the branch. One row is in the Tab order (the roving tabindex).

import { markerShape, actionMarkKind } from '../../shared/status.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { KEEP_COMPUTERS_IN_STEP, AI_APPS } from '../../shared/words.js';
import { liveLine, optionButton } from './page.js';
import { LEVEL_TEXT, esc } from './level.js';
import { faceOf, hiddenLine } from './left.js';

export const TREE_WORDS = Object.freeze({ left: 'What is left', find: 'Find a project', none: 'No project has that name.', commit: 'Changes to commit' });
/** The search field appears only above this many projects (owner, 2026-12-16). */
export const FIND_OVER = 12;
/** Sections that are no branch: their lines are the two groups, and Orchestrate is a part of each project. */
const NO_BRANCH = Object.freeze(['connect', 'agents-brain', 'orchestrate']);
/** After the groups, in this order (what needs something first). */
const SECTION_ORDER = Object.freeze(['backup', 'team', 'github', 'your-brain', 'get-started', 'messaging']);

/** What a flow without a title of its own is called as a row and as the right side's title. */
const FLOW_TITLES = Object.freeze({ folder: 'Project folder', skills: 'Curator skills', instructions: 'Agent instructions', goals: 'What you came for',
  remove: LEVEL_TEXT.remove, lane: KEEP_COMPUTERS_IN_STEP, 'fix-all': LEVEL_TEXT.fixAll, 'backup-connect': 'Connect Backup', connect: 'Connect an agent harness',
  harness: 'Connect an agent harness', custom: 'Connect an agent harness', extension: 'Connect an agent harness', 'chat-app': AI_APPS.connect, undo: 'Undo' });
export function flowTitle(f) {
  if (!f) return '';
  if (f.st && f.st.door === 'app') return AI_APPS.connect;
  if (Object.prototype.hasOwnProperty.call(FLOW_TITLES, f.id)) return FLOW_TITLES[f.id];
  const m = f.mod || {};
  return (typeof m.titleOf === 'function' ? m.titleOf(f.st) : '') || (typeof m.title === 'string' ? m.title : '') || 'Setup';
}

// v4.21.0 (WP5): `phone` (Phone & web) is one of the agents' rows.
const isOne = (k) => /^(project|harness):/.test(String(k || '')) || k === 'phone';
const groupOf = (k) => (/^project:/.test(String(k || '')) ? 'projects' : /^harness:|^hidden$|^phone$/.test(String(k || '')) ? 'agents' : null);

/**
 * WHERE THE PANEL IS, as a row of the tree. Pure.
 *   s = { page, view, flow: {id, mod, st, target, card, auto}, itemTitle?: (id) => string }
 * → { row, kid }: `row` is 'left' | 'project:…' | 'harness:…' | 'section:…' |
 * 'group:projects' | 'group:agents'; `kid` the title of the step or item open under it, or null.
 * A preview Setup opened by itself (`auto`) is the branch itself, never a step.
 */
export function placeOf(s) {
  const pg = s && s.page;
  const f = s && s.flow && !s.flow.auto ? s.flow : null;
  if (f && !f.card) {
    const a = (f.target && f.target.args) || {};
    const kid = flowTitle(f);
    const item = String((f.target && f.target.item) || '');
    if (['orchestrate', 'team', 'team-leave'].indexOf(f.id) !== -1 && a.domain && a.project) return { row: 'project:' + a.domain + '/' + a.project, kid };
    // Phone & web's flow IS its row: no second row under it.
    if (item === 'phone' && f.id === 'phone') return { row: 'phone', kid: null };
    if (isOne(item)) return { row: item, kid };
    const sec = f.target && f.target.section;
    return { row: sec === 'connect' ? 'group:agents' : sec === 'agents-brain' ? 'group:projects' : !sec || sec === 'orchestrate' ? 'left' : 'section:' + sec, kid };
  }
  if (!pg || pg.kind === 'recent') return { row: 'left', kid: null };
  if (pg.kind === 'fixall') return { row: 'left', kid: LEVEL_TEXT.fixAll };
  if (pg.kind === 'item') {
    if (pg.key === 'commit') return { row: 'left', kid: TREE_WORDS.commit };
    // A card's own step has its own row only when it is another thing than the branch's one need.
    return { row: pg.key, kid: f && f.own ? flowTitle(f) : null };
  }
  const v = s.view;
  if (v && v.kind === 'item' && isOne(v.item)) return { row: v.item, kid: null };
  const row = pg.section === 'connect' ? 'group:agents' : pg.section === 'agents-brain' ? 'group:projects' : pg.section === 'orchestrate' ? 'left' : 'section:' + pg.section;
  const own = v && v.kind === 'item' && v.item !== pg.section ? (s.itemTitle ? s.itemTitle(v.item) : '') || v.item : pg.section === 'orchestrate' ? 'Orchestrate' : null;
  return { row, kid: own };
}

const quiet = (w) => (w === 'Ready' || w === 'Connected' ? '' : w || '');
const branch = (l) => { const f = faceOf(l); return { key: l.key, title: l.title, word: quiet(f.word), markKind: f.markKind, dim: l.dim === true }; };

/** The projects as the tree lists them: what needs something first, then the projects list's own order. Pure. */
export function projectRows(m, order) {
  const need = new Map((m.items || []).map((i, n) => [i.key, n]));
  const at = new Map((Array.isArray(order) ? order : []).map((id, n) => [id, n]));
  const rank = (l, i) => (need.has(l.key) ? need.get(l.key) : (faceOf(l).markKind === 'needs-you' ? 1e5 : 1e6) + (at.has(l.key) ? at.get(l.key) : 1e4 + i));
  return m.projects.map((l, i) => ({ l, r: rank(l, i) })).sort((a, b) => a.r - b.r).map((x) => x.l);
}

/**
 * The tree's rows, top to bottom: [{ key, title, word, markKind?, dim, level, group?, open?, parent?, on, kid? }].
 *   m = leftModel(…), place = placeOf(…), o = { order: [ids], find: string, shut: {projects, agents} }
 * Pure; what the keyboard walks is exactly this list.
 */
export function treeRows(m, place, o) {
  const x = o || {};
  const shut = x.shut || {};
  const rows = [];
  const find = m.projects.length > FIND_OVER ? String(x.find || '').trim().toLowerCase() : '';
  const add = (r) => {
    const here = place.row === r.key;
    rows.push(Object.assign({ level: 1, dim: false, word: '' }, r, { on: here && !place.kid }));
    if (here && place.kid && !r.group) rows.push({ key: 'kid', title: place.kid, word: '', dim: false, level: (r.level || 1) + 1, parent: r.key, on: true, kid: true });
  };
  const group = (id, title, lines, n, last) => {
    const key = 'group:' + id;
    const open = find && id === 'projects' ? true : shut[id] !== true;
    add({ key, title, word: String(n), group: id, open });
    if (!open) return;
    for (const l of lines) add(Object.assign(branch(l), { level: 2, parent: key }));
    if (last) add(Object.assign(branch(last), { level: 2, parent: key }));
    if (place.row === key && place.kid) rows.push({ key: 'kid', title: place.kid, word: '', dim: false, level: 2, parent: key, on: true, kid: true });
  };
  add({ key: 'left', title: TREE_WORDS.left, word: m.count ? String(m.count) : '', markKind: m.red ? 'error' : m.amber ? 'needs-you' : m.count ? 'update' : 'ready' });
  const projects = projectRows(m, x.order);
  group('projects', LEVEL_TEXT.projects, find ? projects.filter((l) => String(l.title).toLowerCase().indexOf(find) !== -1) : projects, m.projects.length);
  // After them the one line for those the person hid on this computer (F35).
  group('agents', LEVEL_TEXT.agents, m.agents, m.agents.length, hiddenLine(m));
  const secs = m.sections.filter((s) => NO_BRANCH.indexOf(s.section) === -1);
  const pos = (s) => { const i = SECTION_ORDER.indexOf(s.section); return (s.counted ? 0 : 100) + (i === -1 ? 50 : i); };
  secs.slice().sort((a, b) => pos(a) - pos(b)).forEach((s, i) => add(Object.assign(branch(s), { gap: i === 0 })));
  return rows;
}

const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');
export const rowId = (key) => 'su-tn-' + idOf(key);

/**
 * A newer reading no longer lists the project on screen → where the person is now. Pure.
 *   gone = its key; before, after = the project keys of the two readings, in the tree's order
 * One gone and one new in the same domain is a new name; else the nearest project that stood
 * beside it (the next one, else the one before); '' when there is none.
 */
export function placeAfter(gone, before, after) {
  const home = (k) => k.slice(0, k.indexOf('/'));
  const lost = before.filter((k) => after.indexOf(k) === -1 && home(k) === home(gone));
  const born = after.filter((k) => before.indexOf(k) === -1 && home(k) === home(gone));
  if (lost.length === 1 && lost[0] === gone && born.length === 1) return { key: born[0], renamed: true };
  const i = before.indexOf(gone);
  const near = before.slice(i + 1).concat(before.slice(0, Math.max(0, i)).reverse()).find((k) => after.indexOf(k) !== -1);
  return { key: near || '', renamed: false };
}

/** The row in the Tab order: where the keyboard was, else the row shown, else the first. Pure. */
export function tabRow(rows, focus) {
  return (focus && rows.find((r) => r.key === focus)) || rows.find((r) => r.on) || rows[0];
}

function rowHtml(r, tab, kids, menuOf) {
  // The place of a project's own ··· menu (Rename…, Delete…): beside the row, never inside it, in room every row keeps free.
  // Tab reaches the menu of the one row that is in the Tab order; the arrows take it along (wire.js treePress).
  const menu = menuOf && /^project:/.test(r.key) ? menuOf(r.key, r === tab) : '';
  const inner = (r.group ? ROW_CHEVRON : r.kid ? '' : markerShape(actionMarkKind(r.markKind || 'off', r.word), 14)) + '<b>' + esc(r.title) + '</b>' + (r.word ? '<small>' + esc(r.word) + '</small>' : '');
  const open = r.group ? r.open : kids ? true : null;
  return '<li role="none"' + (r.gap ? ' class="su-gap"' : menu ? ' class="su-tn-has"' : '') + '>' + optionButton({ cls: 'su-tn' + (r.group ? ' su-tg' : r.kid ? ' su-tk' : '') + (r.dim ? ' is-dim' : ''), id: rowId(r.key),
    act: r.group ? 'tree-fold' : r.kid ? 'tree-kid' : 'branch', value: r.group || r.key, inner,
    extra: ' role="treeitem" aria-level="' + r.level + '" aria-selected="' + (r.on ? 'true' : 'false') + '" tabindex="' + (r === tab ? '0' : '-1') + '"' +
      (open === null ? '' : ' aria-expanded="' + (open ? 'true' : 'false') + '"') + (kids ? ' aria-owns="' + rowId(r.key) + '-in"' : '') }) +
    (menu ? '<span class="su-tn-menu">' + menu + '</span>' : '') +
    (kids ? '<ul role="group" id="' + rowId(r.key) + '-in">' + kids + '</ul>' : '') + '</li>';
}

/** The left side: the search field (only above FIND_OVER projects), then the tree. */
export function treeHtml(m, place, o) {
  const x = o || {};
  const rows = treeRows(m, place, x);
  const tab = tabRow(rows, x.focus);
  const under = (key) => rows.filter((r) => r.parent === key).map((r) => rowHtml(r, tab, under(r.key), x.menuOf)).join('');
  const find = m.projects.length > FIND_OVER
    ? '<div class="cn-field su-find"><label class="visually-hidden" for="su-tree-find">' + TREE_WORDS.find + '</label><input type="search" class="cn-input" id="su-tree-find" data-su-filter="tree" placeholder="' +
      TREE_WORDS.find + '…" autocomplete="off" spellcheck="false" value="' + esc(x.find || '') + '"></div>' : '';
  const none = find && String(x.find || '').trim() && !rows.some((r) => /^project:/.test(r.key)) ? liveLine('su-line su-find-none', TREE_WORDS.none, 'status') : '';
  return '<div class="su-side">' + find + none + '<ul class="su-tree" role="tree" aria-label="Setup">' +
    rows.filter((r) => !r.parent).map((r) => rowHtml(r, tab, under(r.key), x.menuOf)).join('') + '</ul></div>';
}

/**
 * One key in the tree → what it does: { focus: key } | { fold: group } | null.
 *   rows = treeRows(…), at = the focused row's key, key = KeyboardEvent.key. Pure.
 */
export function treeKey(rows, at, key) {
  const i = rows.findIndex((r) => r.key === at);
  const r = rows[i];
  if (!r) return null;
  const to = (n) => (rows[n] ? { focus: rows[n].key } : null);
  switch (key) {
    case 'ArrowDown': return to(i + 1);
    case 'ArrowUp': return to(i - 1);
    case 'Home': return to(0);
    case 'End': return to(rows.length - 1);
    case 'ArrowRight': return r.group && !r.open ? { fold: r.group } : rows[i + 1] && rows[i + 1].parent === r.key ? to(i + 1) : null;
    case 'ArrowLeft': return r.group && r.open ? { fold: r.group } : r.parent ? { focus: r.parent } : null;
    default: break;
  }
  if (typeof key !== 'string' || key.length !== 1 || !/[\p{L}\p{N}]/u.test(key)) return null;
  const k = key.toLowerCase();
  for (let n = 1; n <= rows.length; n++) { const c = rows[(i + n) % rows.length]; if (String(c.title).toLowerCase().startsWith(k)) return { focus: c.key }; }
  return null;
}
/** The group a row stands in ('projects' | 'agents' | null): a closed group opens when the panel lands in it. */
export const groupOfRow = (row) => groupOf(row) || (/^group:/.test(String(row || '')) ? row.slice(6) : null);
