// views/setup/tree.js — SETUP IN LAYERS (v4.22.0; owner approval 2026-12-22,
// pictures setup-design/01–08): six blocks in one fixed order,
//
//   What is left · Start · GitHub and your computers · Agents · Team · Projects
//
// A block is a PAGE when it holds a few different things (one press shows it),
// and a LIST when it holds many of the same thing (its rows stand in it). Each
// layer needs only those above it; Projects is last, because it is the only
// list without a limit. A need never moves a row: its mark shows it in place,
// and What is left names it. (Replaces "what needs something stands first",
// owner 2026-12-16.)
//
// PURE and DOM-free (scripts/test-setup-tree.js). Narrow and wide draw the SAME
// blocks and are two forms of ONE state: `placeOf` reads the panel's own state
// (wire.js S: page, flow) and says which row that is. The tree keeps nothing.
//
// A row says a word only when it is not fine; the words of an empty ring are
// for a screen reader (nothing there needs the person).
//
// KEYS (wire.js treeKey): up and down move, right opens a list, left closes it
// or goes to its head, Home and End, a letter jumps to the next name. Enter
// shows the row. One row is in the Tab order (the roving tabindex).

import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { nameBeside, placeSign } from '../../shared/agent-place.js';
import { KEEP_COMPUTERS_IN_STEP, AI_APPS } from '../../shared/words.js';
import { liveLine, optionButton } from './page.js';
import { LEVEL_TEXT, esc } from './level.js';
import { faceOf } from './left.js';
import { idOf } from './parts.js';

export const TREE_WORDS = Object.freeze({ left: 'What is left', find: 'Find a project', none: 'No project has that name.', commit: 'Not sent yet',
  connect: 'Connect another…', connectTitle: 'Connect another agent harness', noProjects: 'None yet', away: (n) => n + ' without a folder here', fewer: 'Show fewer' });
/** The search field appears only above this many projects (owner, 2026-12-16). */
export const FIND_OVER = 12;

/** The layer a section belongs to: links keep the section's name, and land on its part of the layer's page. */
export const LAYER_OF = Object.freeze({ 'get-started': 'start', 'your-brain': 'start', backup: 'github', github: 'github', team: 'team', messaging: 'team' });
/** A layer's own section (what a press on its block opens). */
export const SECTION_OF = Object.freeze({ start: 'get-started', github: 'backup', team: 'team' });
const LOOK = Object.freeze({ start: { icon: 'key', brain: 'you' }, github: { icon: 'git', brain: '' }, team: { icon: 'team', brain: 'team' }, agents: { icon: 'agents', brain: 'agents' }, projects: { icon: 'project', brain: 'agents' } });

/** What a flow without a title of its own is called as the page's title. */
const FLOW_TITLES = Object.freeze({ folder: 'Project folder', prepare: 'Prepare the folder', skills: 'Curator skills', instructions: 'Agent instructions',
  remove: LEVEL_TEXT.remove, lane: KEEP_COMPUTERS_IN_STEP, 'fix-all': LEVEL_TEXT.fixAll, 'backup-connect': 'Connect Backup', connect: 'Connect an agent harness',
  harness: 'Connect an agent harness', custom: 'Connect an agent harness', extension: 'Connect an agent harness', 'chat-app': AI_APPS.connect, undo: 'Undo' });
export function flowTitle(f) {
  if (!f) return '';
  if (f.st && f.st.door === 'app') return AI_APPS.connect;
  if (Object.prototype.hasOwnProperty.call(FLOW_TITLES, f.id)) return FLOW_TITLES[f.id];
  const m = f.mod || {};
  return (typeof m.titleOf === 'function' ? m.titleOf(f.st) : '') || (typeof m.title === 'string' ? m.title : '') || 'Setup';
}

const isOne = (k) => /^(project|harness):/.test(String(k || '')) || k === 'phone';
/** A section as a row: its layer, or the list it is about. */
const rowOfSection = (sec) => (LAYER_OF[sec] ? 'layer:' + LAYER_OF[sec] : sec === 'connect' ? 'connect' : sec === 'agents-brain' ? 'projects' : 'left');

/**
 * WHERE THE PANEL IS, as a row of the tree. Pure.
 *   s = { page, flow: {id, mod, st, target, card, auto} }
 * → { row, kid }: `row` is 'left' | 'layer:…' | 'project:…' | 'harness:…' | 'phone' | 'connect' | 'projects';
 * `kid` the title of the step open there, or null: the page's title says it, never a row more.
 * A preview Setup opened by itself (`auto`) is the branch itself, never a step.
 */
export function placeOf(s) {
  const pg = s && s.page;
  const f = s && s.flow && !s.flow.auto ? s.flow : null;
  if (f && !f.card) {
    const a = (f.target && f.target.args) || {};
    const item = String((f.target && f.target.item) || '');
    // Claude & ChatGPT's flow IS its page.
    if (item === 'phone' && f.id === 'phone') return { row: 'phone', kid: null };
    const row = ['orchestrate', 'team', 'team-leave'].indexOf(f.id) !== -1 && a.domain && a.project ? 'project:' + a.domain + '/' + a.project
      : isOne(item) ? item : rowOfSection(f.target && f.target.section);
    return { row, kid: flowTitle(f) };
  }
  if (!pg || pg.kind === 'recent' || pg.kind === 'left') return { row: 'left', kid: null };
  if (pg.kind === 'fixall') return { row: 'left', kid: LEVEL_TEXT.fixAll };
  if (pg.kind === 'item') {
    if (pg.key === 'commit') return { row: 'left', kid: TREE_WORDS.commit };
    // A card's own step names itself only when it is another thing than the branch's one need.
    return { row: pg.key, kid: f && f.own ? flowTitle(f) : null };
  }
  return { row: rowOfSection(pg.section), kid: null };
}

const branch = (l) => { const f = faceOf(l); return { key: l.key, title: l.title, word: f.word, markKind: f.markKind, dim: l.dim === true || f.markKind === 'off' }; };
/** A project with no folder on this computer: folded into one line at the end. */
export const isAway = (l) => l.word === 'Folder not set';

/**
 * The rows, top to bottom: [{ key, title, sub?, word, markKind?, dim, level, look?, group?, open?, parent?, add?, fold?, on }].
 *   m = leftModel(…), place = placeOf(…), o = { find: string, shut: {projects, agents}, away: boolean, left: boolean }
 * `away`: the projects without a folder here are shown; `left` false: the narrow form, whose card stands above.
 * Pure; what the keyboard walks is exactly this list.
 */
export function treeRows(m, place, o) {
  const x = o || {};
  const shut = x.shut || {};
  const rows = [];
  const add = (r) => rows.push(Object.assign({ level: 1, dim: false, word: '' }, r, { on: place.row === r.key }));
  const block = (id) => add(Object.assign({}, m.layers.find((l) => l.key === 'layer:' + id), { look: LOOK[id] }));
  const list = (id, title, n, lines) => {
    const key = 'group:' + id;
    const open = shut[id] !== true || (id === 'projects' && !!find);
    add({ key, title, word: String(n), group: id, open, look: LOOK[id] });
    if (open) for (const l of lines) add(Object.assign(l, { level: 2, parent: key }));
  };
  const find = m.projects.length > FIND_OVER ? String(x.find || '').trim().toLowerCase() : '';
  if (x.left !== false) add({ key: 'left', title: TREE_WORDS.left, word: m.count ? String(m.count) : '', markKind: m.red ? 'error' : m.count ? 'needs-you' : m.checking ? 'unknown' : 'ready' });
  block('start');
  block('github');
  list('agents', LEVEL_TEXT.agents, m.agents.length, m.agents.map((l) => Object.assign(branch(l), { title: nameBeside(l.title), lives: l.kind === 'phone' ? 'phone' : l.harness })).concat([{ key: 'connect', title: TREE_WORDS.connect, add: true }]));
  block('team');
  if (!m.projects.length) { add({ key: 'projects', title: LEVEL_TEXT.projects, sub: TREE_WORDS.noProjects, word: 'Not yet', markKind: 'off', look: LOOK.projects }); return rows; }
  if (find) list('projects', LEVEL_TEXT.projects, m.projects.length, m.projects.filter((l) => String(l.title).toLowerCase().indexOf(find) !== -1).map(branch));
  else {
    const gone = m.projects.filter(isAway);
    const shown = x.away === true || gone.some((l) => l.key === place.row);
    list('projects', LEVEL_TEXT.projects, m.projects.length, m.projects.filter((l) => !isAway(l)).map(branch)
      .concat(shown ? gone.map(branch) : [], gone.length ? [{ key: 'away', title: shown ? TREE_WORDS.fewer : TREE_WORDS.away(gone.length), dim: true, fold: true, open: shown }] : []));
  }
  return rows;
}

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

/** A row's state: its word (a ready one says nothing, an empty ring only to a screen reader) and its mark. */
const QUIET_KINDS = ['update', 'waiting', 'unknown'];   // their word is grey, not the row's ink
const wordHtml = (r) => (!r.word || r.markKind === 'ready' ? '' : r.markKind === 'off' ? '<span class="visually-hidden">' + esc(r.word) + '</span>' : (QUIET_KINDS.indexOf(r.markKind) !== -1 ? '<em class="is-quiet">' : '<em>') + esc(r.word) + '</em>');
const markHtml = (r) => (r.markKind ? markerShape(r.markKind, 16) : '');
const readyHtml = (r) => (r.markKind === 'ready' ? '<span class="visually-hidden">' + esc(r.word || 'Ready') + '</span>' : '');

function rowHtml(r, tab, kids, x) {
  // A project's own ··· menu (Rename…, Delete…) stands in the free room before its name: it covers no state and moves nothing.
  // Tab reaches the menu of the one row that is in the Tab order; the arrows take it along (wire.js treePress).
  const menu = x.menuOf && /^project:/.test(r.key) ? x.menuOf(r.key, r === tab) : '';
  const tile = r.look ? '<span class="su-ly-ic"' + (r.look.brain ? ' data-brain="' + r.look.brain + '"' : '') + ' aria-hidden="true">' + icon(r.look.icon, { size: 16 }) + '</span>' : '';
  const inner = r.key === 'left' ? '<span class="su-ly-ic is-mark">' + markHtml(r) + '</span><b>' + esc(r.title) + '</b>' + (r.word ? '<small>' + esc(r.word) + '</small>' : '')
    : r.group ? tile + '<b>' + esc(r.title) + '</b><small>' + esc(r.word) + '</small><span class="su-ly-fold">' + ROW_CHEVRON + '</span>'
      : r.look ? tile + '<span class="su-ly-t"><span><b>' + esc(r.title) + '</b>' + readyHtml(r) + markHtml(r) + '</span><span><small>' + esc(r.sub || '') + '</small>' + wordHtml(r) + '</span></span>'
        : (r.lives ? placeSign(r.lives, { size: 16 }) : '') + '<b>' + esc(r.title) + '</b>' + (r.word || r.markKind ? '<span class="su-tn-st">' + readyHtml(r) + wordHtml(r) + markHtml(r) + '</span>' : '') + (r.fold && !r.open ? ROW_CHEVRON : '');
  const top = r.level === 1;
  const act = r.group ? 'tree-fold' : r.fold ? 'tree-away' : 'branch';
  const find = r.group === 'projects' && r.open && x.findHtml ? x.findHtml : '';
  return '<li role="none"' + (top ? ' class="su-ly' + (r.key === 'left' ? ' is-left' : '') + '"' : menu ? ' class="su-tn-has"' : '') + '>' +
    optionButton({ cls: 'su-tn' + (top ? ' su-ly-h' : '') + (r.dim ? ' is-dim' : '') + (r.add ? ' is-add' : ''), id: rowId(r.key), act, value: r.group || r.key, inner,
      extra: ' role="treeitem" aria-level="' + r.level + '" aria-selected="' + (r.on ? 'true' : 'false') + '" tabindex="' + (r === tab ? '0' : '-1') + '"' +
        (r.group || r.fold ? ' aria-expanded="' + (r.open ? 'true' : 'false') + '"' : '') + (kids ? ' aria-owns="' + rowId(r.key) + '-in"' : '') }) +
    (menu ? '<span class="su-tn-menu">' + menu + '</span>' : '') + find +
    (kids ? '<ul role="group" class="su-ly-rows" id="' + rowId(r.key) + '-in">' + kids + '</ul>' : '') + '</li>';
}

/** The blocks. The search field (only above FIND_OVER projects) stands in the Projects block, above its rows. */
export function treeHtml(m, place, o) {
  const x = Object.assign({}, o);
  const rows = treeRows(m, place, x);
  const tab = tabRow(rows, x.focus);
  const none = m.projects.length > FIND_OVER && String(x.find || '').trim() && !rows.some((r) => /^project:/.test(r.key)) ? liveLine('su-line su-find-none', TREE_WORDS.none, 'status') : '';
  x.findHtml = m.projects.length > FIND_OVER
    ? '<div class="cn-field su-find"><label class="visually-hidden" for="su-tree-find">' + TREE_WORDS.find + '</label><input type="search" class="cn-input" id="su-tree-find" data-su-filter="tree" placeholder="' +
      TREE_WORDS.find + '…" autocomplete="off" spellcheck="false" value="' + esc(x.find || '') + '">' + none + '</div>' : '';
  const under = (key) => rows.filter((r) => r.parent === key).map((r) => rowHtml(r, tab, '', x)).join('');
  return '<ul class="su-tree" role="tree" aria-label="Setup">' + rows.filter((r) => !r.parent).map((r) => rowHtml(r, tab, under(r.key), x)).join('') + '</ul>';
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
/** The list a row stands in ('projects' | 'agents' | null): a closed list opens when the panel lands in it. */
export const groupOfRow = (row) => (/^project:/.test(String(row || '')) ? 'projects' : /^harness:|^phone$|^connect$/.test(String(row || '')) ? 'agents' : null);
