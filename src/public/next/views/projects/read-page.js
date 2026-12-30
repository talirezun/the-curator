/**
 * views/projects/read-page.js — WHAT THEY READ, drawn (v4.13.0, package P4).
 *
 * Pure HTML from read-model.js's models, ONLY from the kit's parts: rows
 * (shared/row.js), the table (shared/table.js), notices, buttons, the ⓘ
 * the stack bar
 * (shared/viz.js), drawer sections (shared/drawer.js), the shared listbox,
 * and the Markdown editor (shared/md-editor.js). DOM-free: the suite renders
 * every function in Node.
 */

import { row } from '../../shared/row.js';
import { table } from '../../shared/table.js';
import { notice } from '../../shared/notice.js';
import { button } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { optionButton } from '../setup/page.js';
import { stackBar } from '../../shared/viz.js';
import { filterChip } from '../../shared/labels.js';
import { drawerSection, drawerNote, drawerPart } from '../../shared/drawer.js';
import { renderMarkdown } from '../../shared/markdown.js';
import { mdEditorHtml } from '../../shared/md-editor.js';
import { renderListboxHtml } from '../../shared/listbox.js';
import { fmtCount } from '../../shared/format.js';
import { CHANGE_WINDOW, START_WORDS, START_HINTS, FIT_TO_BUDGET, ASK_AGENT_DRAFT, BRIEF_LIMIT_BYTES } from './read-model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const notices = (list) => (Array.isArray(list) ? list : []).filter(Boolean).map((n) => notice(n)).join('');
/** THE TILES on the project's page (tilesModel): each one press, its panel on the right. */
export function tilesHtml(tiles) {
  return '<div class="rd-tiles" data-rd-root>' + tiles.map((t) => optionButton({ cls: 'rd-tile' + (t.id === 'add' ? ' is-add' : '') + (t.whole ? ' is-whole' : ''), id: 'rd-row-' + t.id,
    extra: ' data-rd-tile="' + esc(t.id) + '" aria-haspopup="dialog" aria-expanded="' + (t.selected ? 'true' : 'false') + '"',
    inner: icon(t.icon, { size: 16 }) + '<strong>' + esc(t.title) + '</strong><span>' + esc(t.line) + '</span>' })).join('') + '</div>';
}

/**
 * HOW MUCH THEY READ: the body of its panel. The headline, the window chips, the start TO SCALE
 * against the window, then the same start enlarged with its legend.
 *   m = pictureModel(...) | null; o = { error, notices, quiet }
 */
export function figuresBody(m, o = {}) {
  const change = button({ kind: 'secondary', size: 'sm', label: CHANGE_WINDOW, id: 'rd-change-budget', attrs: { 'data-rd-dr': 'budget' } });
  if (!m) {
    return notices(o.notices) + (o.error
      ? notice({ tone: 'error', title: 'What an agent harness reads could not be measured.', line: String(o.error) })
      : '<section class="rd-card rd-picture" aria-busy="true"><p class="rd-wait">Measuring what an agent harness reads…</p><div class="rd-skel"></div><div class="rd-skel rd-skel-2"></div></section>');
  }
  const chips = '<span class="rd-chips" role="group" aria-label="Context window size"><span class="rd-chips-label">Context window size, tokens</span>'
    + m.chips.map((c) => filterChip({ id: 'rdwin-' + c.id, label: c.label, on: c.on })).join('') + '</span>';
  const top = '<div class="rd-top"><p class="rd-big"><span class="rd-big-n" data-rd-total>' + esc(m.headline) + '</span>'
    + '<span class="rd-sub"> · ' + esc(m.tokens) + ' · ' + esc(m.shareLine) + ' · ' + esc(m.leftLine) + '</span></p>' + chips + '</div>';
  const scale = '<div class="rd-scale" data-rd-scale="' + esc(m.share) + '">'
    + stackBar({ label: 'What they read against a ' + m.windowName + ' window', parts: m.scale.parts, total: m.scale.total, unit: m.unit, width: 1000, height: 10, fluid: true })
    + '<p class="rd-scale-cap" aria-hidden="true"><span>' + esc(m.scale.label) + '</span><span>' + esc(m.scale.end) + '</span></p></div>';
  const enlarged = '<p class="rd-cap">' + esc(m.enlargedCaption) + '</p>'
    + stackBar({ label: m.enlargedCaption, parts: m.parts.map((p) => ({ label: p.label, value: p.value, tone: p.tone })), unit: m.unit, width: 1000, height: 14, fluid: true, legend: true });
  return notices(o.notices) + (m.overLine ? notice({ tone: 'attention', title: 'The start does not fit this window.', line: m.overLine }) : '')
    + '<section class="rd-card rd-picture" aria-label="What they read at the start">' + top + scale + enlarged + '</section>'
    + (o.quiet ? '<p class="rd-quiet">' + esc(o.quiet) + '</p>' : '')
    + '<p class="rd-acts">' + (m.measured ? '<span class="rd-measured" data-rd-measured>' + esc(m.measured) + '</span>' : '') + change + '</p>';
}

/** ADD: what to add, a document or a brain. */
export function addBody() {
  return '<div class="rd-doors">' + [{ id: 'doc-add', icon: 'page', title: 'A document', meta: 'Its architecture, its conventions, its decisions: what every agent harness should know' },
    { id: 'brain-add', icon: 'domain', title: 'A brain', meta: 'A domain or a Shared Brain an agent harness may search when a task needs it' }]
    .map((d) => '<div class="rd-item">' + row({ ...d, opens: true, wrap: true, targetId: 'rd-' + d.id }) + '</div>').join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// DRAWER BODIES
// ═══════════════════════════════════════════════════════════════════════════

/** The brief, read (the reader with Edit in its footer). */
export function briefReadBody(text) {
  if (!text) return drawerNote('No brief yet. Write the standing instructions every agent harness reads first.');
  return drawerPart({ label: '', html: '<div class="rd-doc">' + renderMarkdown(text) + '</div>' });
}

/** The brief (or a written document), edited. o = { text, mode, saving, error, id, what, noun, label, dirty }. */
export function editorBody(o) {
  return mdEditorHtml({ id: o.id || 'rd-ed', text: o.text, mode: o.mode, saving: o.saving, error: o.error, dirty: o.dirty,
    limitBytes: Number.isInteger(o.limitBytes) ? o.limitBytes : BRIEF_LIMIT_BYTES, what: o.what || 'the brief’s limit', noun: o.noun || 'This brief', label: o.label || 'The brief (Markdown)' })
    + '<p class="rd-keys">⌘S saves · Esc asks before discarding</p>';
}

/** A new document's name, above the editor. */
export function newDocFields(o) {
  return '<div class="rd-field"><label class="rd-label" for="rd-new-title">Title</label>'
    + '<input class="rd-input" id="rd-new-title" type="text" autocomplete="off" value="' + esc(o.title || '') + '" placeholder="Conventions"></div>'
    + (o.slugError ? notice({ tone: 'error', title: 'Not a usable title.', line: o.slugError }) : '');
}

/** The At start picker of one document (the shared listbox). */
export function startPickerCfg(d, busy) {
  return {
    id: 'rd-start-' + d.slug.replace(/[^a-z0-9]+/gi, '-'),
    value: d.start,
    triggerText: busy ? 'Saving…' : START_WORDS[d.start],
    ariaLabel: 'At start, ' + d.title + ': ' + START_WORDS[d.start],
    disabled: !!busy,
    minWidth: 280,
    options: Object.keys(START_WORDS).map((k) => ({ value: k, label: START_WORDS[k],
      html: '<span class="rd-opt"><span class="rd-opt-name">' + esc(START_WORDS[k]) + '</span><span class="rd-opt-hint">' + esc(START_HINTS[k]) + '</span></span>' })),
  };
}

/**
 * FOUNDATIONAL DOCUMENTS (N-16): the table (Document · At start · size ·
 * Updated), each row opening that document; "Fit them to the budget" as a
 * preview you apply; Refresh for what is mirrored (refresh, refreshBusy, refreshFailed). o = { rows, readonly, busySlug, fit, fitBusy, fitError, applyBusy, manifestError, notices }.
 */
export function documentsBody(o) {
  const out = [notices(o.notices)];
  if (o.manifestError) out.push(notice({ tone: 'error', title: 'The list of documents could not be read.', line: String(o.manifestError) }));
  if (!o.rows.length) {
    out.push(drawerNote('No foundations yet. Add the ones every agent harness should know — how it is built, its conventions, its decisions.'));
  } else {
    out.push(table({
      id: 'rd-docs', caption: 'Foundations', opens: true,
      columns: [{ id: 'doc', label: 'Document', wide: true }, { id: 'start', label: 'At start' },
        { id: 'size', label: 'Words', numeric: true }, { id: 'updated', label: 'Updated' }],
      rows: o.rows.map((d) => ({ id: 'doc:' + d.slug, targetId: 'rd-doc-' + d.slug.replace(/[^a-z0-9]+/gi, '-'), cells: {
        doc: d.title + (d.mirrored ? ' · mirrored' : ''),
        start: { html: o.readonly ? esc(d.startWord) : '<span data-rd-start="' + esc(d.slug) + '">' + renderListboxHtml(startPickerCfg(d, o.busySlug === d.slug)) + '</span>', sort: d.startWord },
        size: { text: d.size, sort: d.sizeSort }, updated: { text: d.updated, sort: d.updatedSort },
      } })),
    }));
  }
  if (!o.readonly && o.refresh) {
    const r = o.refresh;
    out.push(drawerSection({ label: 'Mirrored documents', id: 'rd-refresh-sec', body:
      '<p class="rd-line">Agents read the copy kept here. Refresh reads the documents again from where they come from.'
      + (r.folder ? ' From a folder it takes the files as they are there now: of the branch that is open, with changes that are not committed.' : '') + '</p>'
      + (r.changed ? notice({ tone: 'attention', title: fmtCount(r.changed) + (r.changed === 1 ? ' document has' : ' documents have') + ' changed at the source.', line: 'Agents still read the older copy.' }) : '')
      + r.sources.map((s) => '<p class="rd-line" data-rd-source="' + esc(s.id) + '"><strong>' + esc(s.title) + '</strong> · ' + esc(s.meta) + '</p>').join('')
      + (o.refreshFailed || []).map((line) => notice({ tone: 'error', title: 'Not refreshed.', line: String(line), ok: { matter: 'not-done', done: () => { o.forget && o.forget('refreshFailed', line); } } })).join('')
      + '<div class="rd-acts">' + button({ kind: 'secondary', size: 'sm', label: o.refreshBusy ? 'Refreshing…' : 'Refresh', id: 'rd-refresh', disabled: !!o.refreshBusy, attrs: { 'data-rd-act': 'refresh' } }) + '</div>' }));
  }
  if (!o.readonly && o.rows.length) {
    const fit = o.fit;
    const sec = [];
    if (o.fitError) sec.push(notice({ tone: 'error', title: 'No proposal could be made.', line: String(o.fitError), ok: { matter: 'not-done', done: () => { o.forget && o.forget('fitError'); } } }));
    if (!fit) {
      sec.push('<p class="rd-line">Proposes which documents to always read so the start stays within the reading budget. Nothing changes until you apply it.</p>'
        + '<div class="rd-acts">' + button({ kind: 'secondary', size: 'sm', label: o.fitBusy ? 'Proposing…' : FIT_TO_BUDGET, id: 'rd-fit', disabled: !!o.fitBusy, attrs: { 'data-rd-act': 'fit' } }) + '</div>');
    } else {
      sec.push('<p class="rd-line" data-rd-fit-line><strong>' + esc(fit.line) + '</strong>' + (fit.figure ? ' · if applied: ' + esc(fit.figure) : '') + '</p>');
      if (fit.rows.some((r) => r.changes)) {
        sec.push(table({ id: 'rd-fit', caption: 'The proposal', compact: true,
          columns: [{ id: 'doc', label: 'Document', wide: true }, { id: 'now', label: 'Now' }, { id: 'next', label: 'Proposed' }, { id: 'why', label: 'Why' }],
          rows: fit.rows.filter((r) => r.changes).map((r) => ({ id: 'fit:' + r.slug, cells: { doc: r.title, now: r.now, next: { html: '<strong>' + esc(r.next) + '</strong>', sort: r.next }, why: r.reason } })) }));
      }
      for (const n of fit.notes) sec.push(notice({ tone: 'info', title: 'About this proposal', line: n }));
      if (o.applyError) sec.push(notice({ tone: 'error', title: 'Not all of it was applied.', line: String(o.applyError), ok: { matter: 'done-partly', done: () => { o.forget && o.forget('applyError'); } } }));
      sec.push('<div class="rd-acts">'
        + (fit.count ? button({ kind: 'primary', size: 'sm', label: o.applyBusy ? 'Applying…' : 'Apply ' + fmtCount(fit.count) + (fit.count === 1 ? ' change' : ' changes'), id: 'rd-fit-apply', disabled: !!o.applyBusy, attrs: { 'data-rd-act': 'fit-apply' } }) : '')
        + button({ kind: 'quiet', size: 'sm', label: fit.count ? 'Discard' : 'Close the proposal', id: 'rd-fit-discard', disabled: !!o.applyBusy, attrs: { 'data-rd-act': 'fit-discard' } }) + '</div>');
    }
    out.push(drawerSection({ label: FIT_TO_BUDGET, id: 'rd-fit-sec', body: sec.join('') }));
  }
  return out.join('');
}

/** ONE "Add a document" door → this choice (N-16, like Start or join). */
export const ADD_DOORS = Object.freeze([
  Object.freeze({ id: 'local', icon: 'computer', title: 'From this computer', meta: 'Pick a folder, tick the files — copied in once, or kept in sync with the folder' }),
  Object.freeze({ id: 'github', icon: 'git', title: 'From GitHub', meta: 'Name a repository, tick the files — mirrored, re-read when you refresh' }),
  Object.freeze({ id: 'write', icon: 'page', title: 'Write one here', meta: 'A new document, written in the editor' }),
  Object.freeze({ id: 'draft', icon: 'copy', title: ASK_AGENT_DRAFT, meta: 'Copies a request for your agent harness to write the missing documents. The Curator sends nothing.' }),
]);
export function addDocumentBody() {
  return '<div class="rd-doors" data-rd-doors>' + ADD_DOORS.map((d) => '<div class="rd-item">' + row({ id: 'door:' + d.id, icon: d.icon, title: d.title, meta: d.meta, opens: true, wrap: true, targetId: 'rd-door-' + d.id }) + '</div>').join('') + '</div>';
}

/** Ask your agent to draft them: what it does, the request, one Copy. */
export function draftBody(o) {
  return '<p class="rd-line">Paste this into your agent harness. It asks the agent to write this project’s missing foundations and save them to The Curator. The Curator sends nothing to a model.</p>'
    + '<pre class="rd-pre" id="rd-draft-text" tabindex="0">' + esc(o.text) + '</pre>'
    + (o.copied ? '<p class="rd-line" role="status">Copied. Paste it into your agent harness.</p>' : '');
}

/**
 * YOUR BRAIN AND TEAM’S BRAIN (N-17): what this project may search, each
 * "searched when needed, not read at the start", with Remove; Add a brain…
 * in the footer. o = { brains, readonly, busy, error, defaulted }.
 */
export function brainsBody(o) {
  const out = [];
  if (o.error) out.push(notice({ tone: 'error', title: 'The brains were not changed.', line: String(o.error), ok: { matter: 'not-done', done: () => {} } }));
  out.push('<p class="rd-line">An agent harness searches these when a task needs them. They are never read at the start, so they add nothing to the picture above.</p>');
  const can = !o.readonly && o.brains.length > 1;
  out.push('<div class="rd-brains">' + o.brains.map((b) => '<div class="rd-item">' + row({ id: 'brain:' + b.slug, icon: b.team ? 'team' : 'you', title: b.name,
    meta: [b.team ? 'Team’s brain' : 'Your brain', b.pages === null ? null : fmtCount(b.pages) + (b.pages === 1 ? ' page' : ' pages'), 'searched when needed'].filter(Boolean).join(' · '),
    action: can ? { label: o.busy === b.slug ? 'Removing…' : 'Remove', attrs: { 'data-rd-brain-remove': b.slug, 'aria-label': 'Remove ' + b.name } } : undefined }) + '</div>').join('') + '</div>');
  if (o.defaulted) out.push(drawerNote('Nothing chosen yet, so this project searches its own brain.'));
  return out.join('');
}

/** Add a brain…: two groups, Your brain · Team’s brain (the Shared Brains you are in). */
export function addBrainBody(o) {
  const grp = (label, list, team, empty) => drawerSection({ label, body: list.length
    ? '<div class="rd-brains">' + list.map((b) => '<div class="rd-item">' + row({ id: 'add:' + b.slug, icon: team ? 'team' : 'you', title: b.name,
      meta: (b.added ? 'Added · ' : '') + (b.pages === null ? '' : fmtCount(b.pages) + (b.pages === 1 ? ' page' : ' pages') + ' · ') + 'searched when needed, not read at the start',
      action: b.added
        ? (b.last || o.readonly ? undefined : { label: o.busy === b.slug ? 'Removing…' : 'Remove', attrs: { 'data-rd-brain-remove': b.slug, 'data-rd-from': 'add', 'aria-label': 'Remove ' + b.name } })
        : { label: o.busy === b.slug ? 'Adding…' : 'Add', attrs: { 'data-rd-brain-add': b.slug, 'aria-label': 'Add ' + b.name } } }) + '</div>').join('') + '</div>'
    : drawerNote(empty) });
  return (o.error ? notice({ tone: 'error', title: 'The brain was not added.', line: String(o.error), ok: { matter: 'not-done', done: () => {} } }) : '')
    + grp('Your brain', o.mine, false, 'You have no brain of your own yet.')
    + grp('Team’s brain', o.team, true, 'No Shared Brain to add. Join one in Team’s brain and its copy appears here.');
}

/** Change window or budget…: the three pickers (the Reading budget row's, N-14). */
export function budgetBody(o) {
  const ctl = (label, html, sub) => '<div class="rd-pick"><span class="rd-label">' + esc(label) + '</span>' + html + (sub ? '<span class="rd-pick-sub">' + esc(sub) + '</span>' : '') + '</div>';
  return notices(o.notices)
    + ctl('Context window', o.windowHtml, 'The context window of the model your agent harness uses. For this computer.')
    + ctl('Reading budget', o.budgetHtml, 'Caps only the foundations read at the start. For this project.')
    + ctl(o.shareLabel, o.shareHtml, 'Your estimate of what the agent harness itself puts in the window. Never measured; it changes only the picture.');
}
