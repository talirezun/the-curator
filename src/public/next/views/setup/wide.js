// views/setup/wide.js — A BRANCH OF SETUP (v4.20.0, F47–F50; v4.22.0: the same
// page narrow and wide): What is left, a project, an agent; and the wide
// panel's frame (the head, the blocks of tree.js, the page).
//
// PURE and DOM-free: strings only (scripts/test-setup-tree.js). The layers'
// own pages are layers.js; the parts are parts.js.
//
// A PROJECT OR AN AGENT: its parts as marks (a ready part is a mark and a name;
// words stand only where something is wrong or can be changed), a project's
// optional parts, then the ONE next step. Nothing is written without the press
// on it.
//
// Pro adds facts under the same parts, never a control. Every need, refusal
// and outcome is on the page (data-never-pro).

import { button } from '../../shared/button.js';
import { markerShape, ENTRY_NOT_FOUND_WORD } from '../../shared/status.js';
import { BRAINS, railFooter } from '../../shared/brains.js';
import { nameBeside, placeSign } from '../../shared/agent-place.js';
import { liveLine } from './page.js';
import { nextCard, filesSentence, itemName, pageNeedWords } from './left.js';
import { cardHtml, commitButtonsHtml, commitCardHtml, sentCardHtml, sentUnknownHtml, cardOf, copyButton, doneLinesHtml, esc, fixAllLineHtml, heldHtml, hideButtonHtml, levelHead, manualCardHtml, needCardHtml, recentRowsHtml, removeButtonHtml, LEVEL_TEXT, REMOVABLE, REMOVE_TEXT, REPORT_WORDS } from './level.js';
import { actOf, headHtml, idOf, linesOf, openPartHtml, partsHtml, techHtml } from './parts.js';

// ── The door beside a branch's name ──────────────────────────────────────
const LAYER_PAGE = Object.freeze({ start: BRAINS.you.name, github: railFooter('sync').rail, team: BRAINS.team.name });
/** The page a row belongs to, as the words of its one door, or '' (What is left has none). Pure. */
export function doorWords(row) {
  const r = String(row || '');
  if (/^project:/.test(r)) return 'Open the project';
  if (/^harness:/.test(r)) return 'Open ' + BRAINS.agents.name;
  const page = /^layer:/.test(r) ? LAYER_PAGE[r.slice(6)] : '';
  return page ? 'Open ' + page : '';
}

/** The chosen branch's name and its one door. It names the region and takes the focus when nothing else can. */
export function titleHtml(title, door, row, hidden, menu, sub, sign) {
  // v4.21.0: a flow may say what its name covers beside it ("Claude & ChatGPT on your phone and the web").
  return '<div class="su-dhead"><h3 class="' + (hidden ? 'visually-hidden' : 'su-dh') + '" id="su-dh" tabindex="-1">' + (sign || '') + esc(title) + (sub ? ' <span class="su-dh-sub">' + esc(sub) + '</span>' : '') + '</h3>' +
    // A project's ··· menu, beside its name.
    (menu ? '<span class="su-dh-menu">' + menu + '</span>' : '') +
    (door ? doorHtml(door, row) : '') + '</div>';
}
/** The one door to the page a row belongs to. */
export const doorHtml = (door, row) => button({ kind: 'secondary', size: 'sm', label: door + ' ›', id: 'su-open-page', attrs: { 'data-su-act': 'open-page', 'data-su-value': row } }).replace(' ›</span>', ' <span aria-hidden="true">›</span></span>');

/** A page's last line: its door (narrow; wide has it beside the name) and its technical details, so the fold adds no line of its own. */
export const endHtml = (door, row, tech) => (!door && !tech ? '' : '<div class="su-end">' + (door ? '<p class="su-acts">' + doorHtml(door, row) + '</p>' : '') + (tech || '') + '</div>');

// ── A branch's parts ─────────────────────────────────────────────────────
const RANK = { error: 0, 'needs-you': 1, update: 2, off: 3, waiting: 3, unknown: 4, info: 5, ready: 6 };
const worst = (rows) => rows.slice().sort((a, b) => (RANK[a.kind || 'info'] ?? 5) - (RANK[b.kind || 'info'] ?? 5))[0];

/**
 * A project's parts on this computer, from its drill-in (items.js drillModel):
 * its folder, its agent instructions (ONE part, whatever files hold them),
 * every agent harness here, and what else needs the person. Pure.
 */
export function projectParts(dm, line, item) {
  const rows = dm && Array.isArray(dm.rows) ? dm.rows : [];
  const out = [];
  const by = (id) => rows.find((r) => r.id === id);
  const act = (r, kind) => (r && r.act && r.act.target ? actOf('su-row-' + idOf(r.id), r.act.words, r.act.target, kind) : null);
  const f = by('folder');
  if (f) out.push({ kind: line.word === 'Folder not set' ? 'off' : f.kind || 'ready', title: f.title, sub: f.kind === 'ready' ? (f.facts && f.facts.display) || '' : 'Not set', act: act(f, f.kind === 'ready' ? 'quiet' : 'secondary') });
  const files = rows.filter((r) => /^file:/.test(r.id));
  const eff = item || (line && line.step) || null;
  const said = eff && eff.group === 'instructions' ? eff : null;
  if (files.length || said) {
    const w = worst(files) || {};
    const shown = said ? said.markKind : w.kind || 'info';
    const reason = said ? (said.need ? said.need.split(': ')[0] : said.team ? 'Shared with your team' : said.adds ? filesSentence(said.files) || 'No Curator section yet' : said.word) : shown === 'ready' ? '' : w.title + ' · ' + w.sub;
    out.push({ kind: shown, title: 'Agent instructions', sub: reason, act: said ? null : act(w) });
  }
  for (const r of rows.filter((x) => /^harness:/.test(x.id))) {
    // "AGENTS.md is missing: Codex reads only AGENTS.md": the agent it is about says its half.
    const why = said && said.need ? said.need.split(': ').slice(1).join(': ') : '';
    const own = why.indexOf(r.title + ' reads') === 0 ? why.slice(r.title.length + 1) : '';
    const fine = r.kind === 'ready' && !own;
    out.push({ kind: own ? 'needs-you' : r.kind || 'info', title: nameBeside(r.title), sign: placeSign(r.id.slice(8)), sub: fine ? '' : own || r.sub || r.word || '', act: r.kind === 'ready' ? null : act(r) });
  }
  // A need only the project's page can answer (newer handoffs, a save under another name): said here, never "nothing is left".
  if (line.page && !line.counted) {
    out.push({ kind: 'needs-you', title: pageNeedWords(line.page), sub: 'On the project’s page', act: null });
  }
  const first = by('first-handoff');
  if (first && first.kind !== 'ready') {
    out.push({ kind: first.kind, title: first.title, sub: first.sub, act: first.act && first.act.copy === 'start-prompt' && first.act.target && first.act.target.args
      ? { id: 'su-row-first-handoff', label: first.act.words, kind: 'secondary', attrs: { 'data-su-act': 'copy-start', 'data-su-value': first.act.target.args.domain + '/' + first.act.target.args.project } } : null });
  }
  return out;
}

/**
 * An agent harness's parts on this computer: connection, skills, its last call, Setup's changes there. Pure.
 * How it stands is ONE answer, the tree's (left.js: `line`, and `item` when Setup counts something): a part that is not
 * fine never says another word for it, and ◆ stands only at what is counted. One that still calls with no entry found is
 * connected and needs nothing, so nothing is offered to connect it.
 */
export function agentParts(dm, item, line) {
  const rows = dm && Array.isArray(dm.rows) ? dm.rows : [];
  // The next step below does what these two offer; a second button for it would be two controls for one action.
  const taken = item ? ['mcp', 'skills'] : [];
  return rows.filter((r) => r.id !== 'last-save' && !(r.id === 'runs' && r.kind !== 'ready'))
    .map((r) => (r.id !== 'mcp' || r.kind === 'ready' ? r
      : item && item.group === 'connect' && item.level === 'grey' ? Object.assign({}, r, { kind: item.markKind, sub: item.word })
        : !item && line ? Object.assign({}, r, { kind: line.markKind, sub: line.word }, line.word === ENTRY_NOT_FOUND_WORD ? { act: null } : {}) : r))
    .map((r) => (r.kind !== 'needs-you' || (item && item.level !== 'grey' && (r.id === 'mcp') === (item.group === 'connect')) ? r : Object.assign({}, r, { kind: 'update' })))
    .map((r) => ({ kind: r.kind || 'info', title: r.id === 'skills' ? STEP_TITLE.skills : r.title, sub: r.sub || '', act: r.act && r.act.target && taken.indexOf(r.id) === -1 ? actOf('su-row-' + idOf(r.id), r.act.words, r.act.target, 'secondary') : null }));
}

// ── The branches ─────────────────────────────────────────────────────────
const STEP_TITLE = { instructions: 'Agent instructions', skills: 'Curator skills', connect: 'Connection', 'team-token': 'Team project' };

/** The ONE next step under the parts. `x` = { flowHtml?, flow, open, settling }. While its outcome is being checked again, nothing is offered. */
function stepHtml(item, x) {
  // A need a door was pressed for stands above the parts with its own fix: until it is done there is no second one here.
  if (!item || x.settling || (x.need && !x.need.done)) return '';
  const open = x.open === item.key && x.flowHtml !== undefined;
  const says = item.level === 'red' || item.team === true || item.stops === true || item.lost === true || item.group === 'team-token' || item.group === 'copy';
  return cardHtml(cardOf(item, item.unconfirmed ? '' : STEP_TITLE[item.group]), { id: 'su-card-2', bare: item.group !== 'copy', says, open, flowHtml: open ? x.flowHtml : undefined, flow: x.flow });
}
const reading = '<p class="su-card-s" aria-busy="true">Reading…</p>';

/** The need the person came for, first on its branch (level.js needCardHtml). */
const needHtml = (x) => (x.need ? needCardHtml(x.need, { flowHtml: x.open === x.need.key ? x.flowHtml : undefined, flow: x.flow }) : '');
const unread = (dm) => (dm.gone || dm.error ? liveLine('su-refusal', esc(dm.words || 'This could not be read just now.'), 'alert', ' data-never-pro') : '');

/** The precise words of a page's parts, in one fold: it stands on the page's last line, beside its door (endHtml). */
export const techLines = (dm) => techHtml(((dm && dm.tech) || []).map((t) => '<p class="su-pro-detail">' + esc(t) + '</p>').join(''));

export function projectHtml(line, item, x) {
  const eff = item || (line && line.step) || null;
  const parts = !x.dm ? reading : unread(x.dm) || partsHtml(projectParts(x.dm, line, eff));
  const opt = Array.isArray(x.optional) && x.optional.length ? '<div class="su-parts su-parts-own">' + x.optional.map(openPartHtml).join('') + '</div>' : '';
  // v4.21.1 (P1): its own changes to commit or push, the last step; not while a pressed need is open (F63).
  const commit = x.commit && !(x.need && !x.need.done) && !x.settling ? commitCardHtml(x.commit, line, eff ? 'su-card-commit' : 'su-card-2', x.here) : '';
  const sent = !commit && x.sent && !(x.need && !x.need.done) && !x.settling ? sentCardHtml(x.sent, { id: eff ? 'su-card-sent' : 'su-card-2', here: x.here, about: line.key }) : '';
  const unknown = !commit && !sent && x.sentUnknown && !(x.need && !x.need.done) && !x.settling ? sentUnknownHtml(x.sentUnknown) : '';
  return needHtml(x) + parts + opt + stepHtml(eff, x) + commit + sent + unknown;
}

export function agentHtml(line, item, x) {
  if (!item && line.manual && !x.need) return manualCardHtml(line, { os: x.os }) + hideButtonHtml(line);
  const has = x.agent || {};
  // v4.24.0: while the box "See that it works" stands here it says what to do next, once: neither the last line nor "Last call" repeats it.
  const proved = x.proofHere === true || !!(x.need && x.need.done && x.need.done.proof);
  const own = !x.dm ? [] : agentParts(x.dm, item, line).map((r) => (proved && has.tryIt && r.sub && r.sub.includes(has.tryIt.text) ? { ...r, sub: r.sub.replace(has.tryIt.text, '').replace(/^[ ·]+|[ ·]+$/g, '') } : r));
  const parts = !x.dm ? reading : unread(x.dm) || partsHtml(own);
  // v4.22.0 (C1 F1, F4): what the person does next until it first asks; an old entry of ours in another file of its settings.
  const tryIt = !proved && !item && line.markKind === 'waiting' && has.tryIt ? '<p class="su-card-s" data-never-pro>' + esc(has.tryIt.text + ' This turns ✓ by itself when it first asks.') + '</p>' : '';
  const strays = Array.isArray(has.strays) && has.strays.length ? has.strays.map((t) => '<p class="su-card-s" data-never-pro>' + esc(t) + '</p>').join('') +
    '<p class="su-acts">' + copyButton({ id: 'su-entry-copy', size: 'sm', label: 'Copy the entry', attrs: { 'data-su-act': 'copy-entry', 'data-su-value': line.harness || '' } }) + '</p>' : '';
  const note = line.removed ? REMOVE_TEXT.after(line.title) : line.markKind === 'ready' && REMOVABLE.indexOf(line.harness) === -1 ? REMOVE_TEXT.custom(line.title) : '';
  return needHtml(x) + parts + tryIt + strays + stepHtml(item, x) + (note ? '<p class="su-card-s">' + esc(note) + '</p>' : '') + removeButtonHtml(line) + hideButtonHtml(line);
}

/** Things that are left, one line each with its own way forward. */
function restHtml(items) {
  const go = (it) => ({ id: 'su-go-' + idOf(it.key), label: it.verb || 'Update', kind: 'secondary', asks: !it.opens, attrs: { 'data-su-act': 'card-open', 'data-su-value': it.key } });
  return linesOf(items.map((it) => {
    if (it.kind === 'commit') return { kind: it.markKind, title: it.title, sub: it.detail, html: commitButtonsHtml(it, 'sm') };
    if (it.unconfirmed) return { kind: it.markKind, title: it.title, sub: it.detail, html: copyButton({ id: 'su-report-' + idOf(it.key), size: 'sm', label: REPORT_WORDS.copy, attrs: { 'data-su-act': 'copy-report', 'data-su-value': it.key } }) };
    return { kind: it.markKind, title: itemName(it), act: go(it),
      sub: it.short || it.need || (it.team ? it.sub : it.adds && it.kind === 'project' ? it.detail : it.level === 'grey' ? it.word : it.detail || it.word) };
  }));
}

export const LATER = 'When you have time';
const NOTHING_LEFT = 'Nothing is left on this computer.';
const nothingHtml = (m) => '<p class="su-empty" data-never-pro>' + markerShape(m.checking ? 'unknown' : 'ready', 16) + '<span>' + (m.checking ? 'Checking your projects…' : NOTHING_LEFT) + '</span></p>';

/**
 * What is left: the first thing that needs the person, the others, what can wait, Fix everything, and what Setup
 * changed lately. Both forms: narrow, it is the page behind "1 more · 1 update".
 */
export function leftHtml(m, x) {
  const card = x.settling ? null : nextCard(m, { seen: x.seen });
  const open = !!card && x.open === card.key && x.flowHtml !== undefined;
  const covered = new Set(card ? card.items.map((i) => i.key) : []);
  const said = new Set((x.done || []).filter((d) => d.kind !== 'undone').flatMap((d) => d.runIds || []));
  const runs = Array.isArray(x.runs) ? x.runs.filter((r) => r && r.kind !== 'undo' && !said.has(r.runId)) : [];
  const sentLater = m.later.filter((i) => i.kind === 'sent');
  const otherLater = m.later.filter((i) => i.kind !== 'sent');
  return (card ? cardHtml(card, { id: 'su-card', here: x.here, open, flowHtml: open ? x.flowHtml : undefined, flow: x.flow }) : m.needs.length ? '' : nothingHtml(m)) +
    restHtml(m.needs.filter((i) => !covered.has(i.key))) +
    sentLater.map((it) => sentCardHtml(it, { here: x.here })).join('') +   // each card says "When you have time" itself
    (otherLater.length ? headHtml(LATER) + restHtml(otherLater) : '') +
    sentUnknownHtml(m.sentUnknown && m.sentUnknown.sentence) +
    fixAllLineHtml(m) +
    (runs.length ? headHtml(LEVEL_TEXT.recent) + recentRowsHtml(x.runs, said) : '');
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

/** The whole panel, wide: one head, the blocks, the page. `x` = { checking, tree, title, door, row, bodyHtml, done, held, hideTitle, sign }. */
export function widePanelHtml(m, x) {
  return '<div class="su-panel su-w" data-su-form="wide">' + levelHead(m, { checking: x.checking, wide: true }) + (x.tree ? '<div class="su-side">' + x.tree + '</div>' : '') +
    '<section class="su-d su-scroll" aria-labelledby="su-dh"><div class="su-dw su-body">' + titleHtml(x.title, x.door, x.row, x.hideTitle, x.menu, x.sub, x.sign) + heldHtml(x.held) + doneLinesHtml(x.done) + x.bodyHtml + endHtml('', '', x.tech) + '</div></section></div>';
}
