// views/setup/wide.js — THE WIDE SETUP (v4.20.0, F47–F50; pictures
// 15-setup-wide-*): the head, the tree (tree.js) and the chosen branch, whole.
//
// PURE and DOM-free: strings only (scripts/test-setup-tree.js). The same state,
// cards, flows and words as the narrow panel (level.js, page.js, flows/*);
// only the arrangement is its own.
//
// THE RIGHT SIDE of a project or an agent: its parts as marks (a ready part is
// a mark and a name; words stand only where something is wrong or can be
// changed), a project's optional parts, then the ONE next step with its change
// already read. Nothing is written without the press on it.
//
// Pro adds facts under the same parts, never a control. Every need, refusal
// and outcome is drawn in both layouts (data-never-pro).

import { button } from '../../shared/button.js';
import { markerShape } from '../../shared/status.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { BRAINS, railFooter } from '../../shared/brains.js';
import { liveLine, optionButton, targetAttr } from './page.js';
import { nextCard, filesSentence, pageNeedWords, LEFT_WORDS } from './left.js';
import { COMMIT_FACT, cardHtml, cardOf, copyButton, doneLinesHtml, esc, fixAllLineHtml, heldHtml, levelHead, manualCardHtml, needCardHtml, recentRowsHtml, removeButtonHtml, LEVEL_TEXT, REMOVABLE, REMOVE_TEXT, REPORT_WORDS } from './level.js';

const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');

// ── The door beside a branch's name ──────────────────────────────────────
const SECTION_PAGE = Object.freeze({ backup: railFooter('sync').rail, team: BRAINS.team.name, 'your-brain': BRAINS.you.name, 'get-started': railFooter('settings').rail });
/** The page a branch belongs to, as the words of its one door, or '' (What is left and Messaging have none). Pure. */
export function doorWords(row) {
  const r = String(row || '');
  if (/^project:/.test(r)) return 'Open the project';
  if (/^harness:/.test(r) || r === 'group:projects' || r === 'group:agents') return 'Open ' + BRAINS.agents.name;
  const page = /^section:/.test(r) ? SECTION_PAGE[r.slice(8)] : '';
  return page ? 'Open ' + page : '';
}

/** The chosen branch's name and its one door. It names the region and takes the focus when nothing else can. */
export function titleHtml(title, door, row, hidden, menu) {
  return '<div class="su-dhead"><h3 class="' + (hidden ? 'visually-hidden' : 'su-dh') + '" id="su-dh" tabindex="-1">' + esc(title) + '</h3>' +
    // A project's ··· menu, beside its name.
    (menu ? '<span class="su-dh-menu">' + menu + '</span>' : '') +
    (door ? button({ kind: 'secondary', size: 'sm', label: door + ' ›', id: 'su-open-page', attrs: { 'data-su-act': 'open-page', 'data-su-value': row } }).replace(' ›</span>', ' <span aria-hidden="true">›</span></span>') : '') + '</div>';
}

// ── Parts ────────────────────────────────────────────────────────────────
/** A small button whose spoken name also says what it is about: two "Connect…" on one screen are two things. */
function namedButton(o, about) {
  return button(o).replace(/<\/span><\/button>$/, '<span class="visually-hidden"> ' + esc(about) + '</span></span></button>');
}
const actOf = (id, label, target, kind) => ({ id, label, kind: kind || 'secondary', attrs: { 'data-su-act': 'target', 'data-su-target': targetAttr(target) } });

/** One part: mark · name · quiet words · at most one small action (trusted HTML). */
function partHtml(p) {
  const never = p.kind === 'needs-you' || p.kind === 'error' ? ' data-never-pro' : '';
  return '<div class="su-part' + (p.all ? ' is-all' : '') + '"' + never + '>' + markerShape(p.kind || 'info', 16) +
    '<span class="su-li-text"><span class="su-li-t">' + esc(p.title) + '</span>' + (p.sub ? '<span class="su-li-s">' + esc(p.sub) + '</span>' : '') + '</span>' +
    (p.html || (p.act ? namedButton({ kind: p.act.kind, size: 'sm', label: p.act.label, id: p.act.id, attrs: p.act.attrs }, p.title) : '')) + '</div>';
}
export const partsHtml = (parts) => (parts.length ? '<div class="su-parts">' + parts.map(partHtml).join('') + '</div>' : '');
/** A part that opens something of its own (Orchestrate this project, Work with other people). */
function openPartHtml(l) {
  return optionButton({ cls: 'su-part', id: 'su-li-' + idOf(l.key), act: 'open-line', value: l.key,
    inner: markerShape(l.markKind || 'off', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(l.title) + '</span>' + (l.sub ? '<span class="su-li-s">' + esc(l.sub) + '</span>' : '') + '</span>' +
      '<span class="su-li-word">' + esc(l.word || '') + '</span>' + ROW_CHEVRON });
}

const RANK = { error: 0, 'needs-you': 1, update: 2, off: 3, waiting: 3, unknown: 4, info: 5, ready: 6 };
const worst = (rows) => rows.slice().sort((a, b) => (RANK[a.kind || 'info'] ?? 5) - (RANK[b.kind || 'info'] ?? 5))[0];

/**
 * A project's parts on this computer, from its drill-in (items.js drillModel):
 * its folder, its agent instructions (ONE part, whatever files hold them),
 * every agent harness here, and what else needs the person. Pure.
 */
export function projectParts(dm, line, item, pro) {
  const rows = dm && Array.isArray(dm.rows) ? dm.rows : [];
  const out = [];
  const by = (id) => rows.find((r) => r.id === id);
  const act = (r, kind) => (r && r.act && r.act.target ? actOf('su-row-' + idOf(r.id), r.act.words, r.act.target, kind) : null);
  const f = by('folder');
  if (f) out.push({ kind: line.word === 'Folder not set' ? 'off' : f.kind || 'ready', title: f.title, sub: f.kind === 'ready' ? (f.facts && f.facts.display) || '' : 'Not set', act: act(f, f.kind === 'ready' ? 'quiet' : 'secondary') });
  const files = rows.filter((r) => /^file:/.test(r.id));
  const said = item && item.group === 'instructions' ? item : null;
  if (files.length || said) {
    const w = worst(files) || {};
    const shown = said ? said.markKind : w.kind || 'info';
    const reason = said ? (said.need ? said.need.split(': ')[0] : said.team ? 'Shared with your team' : said.adds ? filesSentence(said.files) || 'No Curator section yet' : said.word) : shown === 'ready' ? '' : w.title + ' · ' + w.sub;
    const each = pro ? files.map((r) => r.title + ': ' + r.sub).join(' · ') : '';
    out.push({ kind: shown, title: 'Agent instructions', sub: [reason, each].filter(Boolean).join(' · '), act: said ? null : act(w) });
  }
  for (const r of rows.filter((x) => /^harness:/.test(x.id))) {
    // "AGENTS.md is missing: Codex reads only AGENTS.md": the agent it is about says its half.
    const why = said && said.need ? said.need.split(': ').slice(1).join(': ') : '';
    const own = why.indexOf(r.title + ' reads') === 0 ? why.slice(r.title.length + 1) : '';
    const fine = r.kind === 'ready' && !own;
    out.push({ kind: own ? 'needs-you' : r.kind || 'info', title: r.title, sub: fine ? (pro ? r.sub : '') : own || r.sub || r.word || '', act: r.kind === 'ready' ? null : act(r) });
  }
  if (line.word === LEFT_WORDS.commit) {
    out.push({ kind: 'info', title: COMMIT_FACT.title, sub: COMMIT_FACT.sub, act: { id: 'su-row-commit', label: COMMIT_FACT.open + '…', kind: 'secondary', attrs: { 'data-su-act': 'open-line', 'data-su-value': 'commit' } } });
  }
  // A need the project's page shows; another copy has its step here, the others theirs on the page (the door beside the name).
  if (line.page && (!line.counted || line.page === 'copy')) {
    out.push({ kind: 'needs-you', title: pageNeedWords(line.page), sub: line.page === 'copy' ? 'Choose which one is its folder' : 'On the project’s page', act: line.page === 'copy' && dm.id
      ? actOf('su-row-copy', 'Choose…', { section: 'agents-brain', item: line.key, flow: 'folder', args: { domain: line.domain, project: line.project }, need: { cls: 'copy' } }) : null });
  }
  const first = by('first-handoff');
  if (first && first.kind !== 'ready') {
    out.push({ kind: first.kind, title: first.title, sub: first.sub, act: first.act && first.act.copy === 'start-prompt' && first.act.target && first.act.target.args
      ? { id: 'su-row-first-handoff', label: first.act.words, kind: 'secondary', attrs: { 'data-su-act': 'copy-start', 'data-su-value': first.act.target.args.domain + '/' + first.act.target.args.project } } : null });
  }
  const token = by('read-token');
  if (token && token.kind !== 'off') out.push({ kind: token.kind, title: token.title, sub: token.sub, act: act(token) });
  return out;
}

/** An agent harness's parts on this computer: connection, skills, its last call, Setup's changes there. Pure. */
export function agentParts(dm, item) {
  const rows = dm && Array.isArray(dm.rows) ? dm.rows : [];
  // The next step below does what these two offer; a second button for it would be two controls for one action.
  const taken = item ? ['mcp', 'skills'] : [];
  return rows.filter((r) => r.id !== 'last-save' && !(r.id === 'runs' && r.kind !== 'ready'))
    // An agent nobody connected yet is no need (left.js): its one quiet word, as in the tree.
    .map((r) => (r.id === 'mcp' && item && item.group === 'connect' && item.level === 'grey' ? Object.assign({}, r, { kind: item.markKind, sub: item.word }) : r))
    .map((r) => ({ kind: r.kind || 'info', title: r.id === 'skills' ? STEP_TITLE.skills : r.title, sub: r.sub || '', act: r.act && r.act.target && taken.indexOf(r.id) === -1 ? actOf('su-row-' + idOf(r.id), r.act.words, r.act.target, 'secondary') : null }));
}

// ── The branches ─────────────────────────────────────────────────────────
const STEP_TITLE = { instructions: 'Agent instructions', skills: 'Curator skills', connect: 'Connection', 'team-token': 'Team project' };

/** The ONE next step under the parts. `x` = { flowHtml?, flow, open, settling }. While its outcome is being checked again, nothing is offered. */
function stepHtml(item, x) {
  // A need a door was pressed for stands above the parts with its own fix: until it is done there is no second one here.
  if (!item || x.settling || (x.need && !x.need.done)) return '';
  const open = x.open === item.key && x.flowHtml !== undefined;
  const says = item.level === 'red' || item.team === true || item.stops === true || item.lost === true || item.group === 'team-token';
  return cardHtml(cardOf(item, item.unconfirmed ? '' : STEP_TITLE[item.group]), { id: 'su-card-2', bare: true, says, open, flowHtml: open ? x.flowHtml : undefined, flow: x.flow });
}
/** Team's brain's own extra way in: a project somebody else started. */
export const joinHtml = (title, sub) => '<div class="su-parts su-parts-one">' + openPartHtml({ key: 'team-join', title, sub, word: '', markKind: 'off' }) + '</div>';
const reading = '<p class="su-card-s" aria-busy="true">Reading…</p>';

/** The need the person came for, first on its branch (level.js needCardHtml). */
const needHtml = (x) => (x.need ? needCardHtml(x.need, { flowHtml: x.open === x.need.key ? x.flowHtml : undefined, flow: x.flow }) : '');
const unread = (dm) => (dm.gone || dm.error ? liveLine('su-refusal', esc(dm.words || 'This could not be read just now.'), 'alert', ' data-never-pro') : '');

export function projectHtml(line, item, x) {
  const parts = !x.dm ? reading : unread(x.dm) || partsHtml(projectParts(x.dm, line, item, x.pro));
  const opt = Array.isArray(x.optional) && x.optional.length ? '<div class="su-parts su-parts-own">' + x.optional.map(openPartHtml).join('') + '</div>' : '';
  return needHtml(x) + parts + opt + stepHtml(item, x);
}

export function agentHtml(line, item, x) {
  if (!item && line.manual && !x.need) return manualCardHtml(line, { os: x.os });
  const parts = !x.dm ? reading : unread(x.dm) || partsHtml(agentParts(x.dm, item));
  const note = line.removed ? REMOVE_TEXT.after(line.title) : line.markKind === 'ready' && REMOVABLE.indexOf(line.harness) === -1 ? REMOVE_TEXT.custom(line.title) : '';
  return needHtml(x) + parts + stepHtml(item, x) + (note ? '<p class="su-card-s">' + esc(note) + '</p>' : '') + removeButtonHtml(line);
}

/** Everything else that is left, one line each with its own way forward (the first one is the card above). */
function restHtml(items) {
  const go = (it) => ({ id: 'su-go-' + idOf(it.key), label: (it.verb || 'Update') + '…', kind: 'secondary', attrs: { 'data-su-act': 'card-open', 'data-su-value': it.key } });
  return items.length ? '<div class="su-parts su-q">' + items.map((it) => {
    if (it.kind === 'commit') {
      return partHtml({ all: true, kind: 'info', title: it.title, sub: 'Your agent commits them, The Curator never does', html: copyButton({ id: 'su-commit-copy', size: 'sm', label: LEVEL_TEXT.commitCopy, attrs: { 'data-su-act': 'copy-commit' } }) +
        optionButton({ cls: 'kit-link', id: 'su-commit-done', act: 'commit-done', extra: ' data-kit-link', inner: esc(LEVEL_TEXT.commitDone) }) });
    }
    const name = it.group === 'skills' ? it.title + ' · Curator skills' : it.group === 'team-token' ? it.title + ' · Team project' : it.kind === 'project' ? it.title + ' · agent instructions' : it.title;
    if (it.unconfirmed) return partHtml({ all: true, kind: it.markKind, title: it.title, sub: it.detail, html: copyButton({ id: 'su-report-' + idOf(it.key), size: 'sm', label: REPORT_WORDS.copy, attrs: { 'data-su-act': 'copy-report', 'data-su-value': it.key } }) });
    return partHtml({ all: true, kind: it.markKind, title: name, sub: it.need || (it.team ? it.sub : it.adds && it.kind === 'project' ? it.detail : it.level === 'grey' ? it.word : it.detail || it.word), act: go(it) });
  }).join('') + '</div>' : '';
}

/** What is left: the first thing with its change open, the others, Fix everything, and what Setup changed lately. */
export function leftHtml(m, x) {
  const card = x.settling ? null : nextCard(m, { seen: x.seen });
  const open = !!card && x.open === card.key && x.flowHtml !== undefined;
  const covered = new Set(card ? card.items.map((i) => i.key) : []);
  const said = new Set((x.done || []).filter((d) => d.kind !== 'undone').flatMap((d) => d.runIds || []));
  const runs = Array.isArray(x.runs) ? x.runs.filter((r) => r && !said.has(r.runId)) : null;
  const recent = runs && (runs.some((r) => r.kind !== 'undo') || !m.items.length) ? '<h3 class="su-eyebrow">' + esc(LEVEL_TEXT.recent) + '</h3>' + recentRowsHtml(x.runs, said) : '';
  return (card ? cardHtml(card, { id: 'su-card', open, flowHtml: open ? x.flowHtml : undefined, flow: x.flow }) : '') +
    restHtml(m.items.filter((i) => !covered.has(i.key))) + fixAllLineHtml(m) + recent;
}

/**
 * The right side when a step is open (a flow with its own row in the tree):
 * the flow, and from its second step on Back beside its main button.
 */
export function flowHtml(id, html, back) {
  const b = back ? button({ kind: 'secondary', label: LEVEL_TEXT.back, id: 'su-level-back', attrs: { 'data-su-act': 'level-back' } }) : '';
  const at = html.lastIndexOf('<p class="su-acts su-acts-main">');
  const end = at === -1 ? -1 : html.indexOf('</p>', at);
  return '<div class="su-flow" data-su-flow="' + esc(id) + '">' + (!b ? html : end === -1 ? html + '<p class="su-acts">' + b + '</p>' : html.slice(0, end) + b + html.slice(end)) + '</div>';
}

/** The whole panel, wide: one head, the tree, the branch. `x` = { checking, tree, title, door, row, bodyHtml, done, held, hideTitle }. */
export function widePanelHtml(m, x) {
  return '<div class="su-panel su-w" data-su-mode="' + (x.pro ? 'pro' : 'simple') + '" data-su-form="wide">' + levelHead(m, { checking: x.checking, wide: true }) + (x.tree || '') +
    '<section class="su-d su-scroll" aria-labelledby="su-dh"><div class="su-dw su-body">' + titleHtml(x.title, x.door, x.row, x.hideTitle, x.menu) + heldHtml(x.held) + doneLinesHtml(x.done) + x.bodyHtml + '</div></section></div>';
}
