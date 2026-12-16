/**
 * shared/steps-table.js — THE STEPS TABLE and THE FILE CHIPS (kit v2
 * addition, Projects round 3, P7-7 / P7-8, owner-approved 2026-12-02;
 * mockups d, d2). It replaces the four-pip readiness grid on the Agent
 * harnesses tab: the COLUMNS ARE THE LEGEND, so a ✓ needs no key.
 *
 *   stepsTable({ id, caption, columns, rows })
 *     columns  [{ id, label, sub? }] — the checks, in order ("Connected ·
 *              its settings file"); the first column (the harness) and the
 *              last (the outcome) are given as `lead` / `end` below.
 *     lead     { label } the first column's head ("Agent harness").
 *     end      { label } the outcome column's head ("Next session").
 *     rows     [{ id, name, sub?, openId?, targetId?, cells: { <col>: cell },
 *                end: { kind, word? } }]
 *              name     the harness (or computer) name; `openId` makes it a
 *                       button that opens its drawer (`data-kit-row-open`).
 *              sub      a plain line under the name ("Runs in Terminal ·
 *                       VS Code") — never pills (gate #9).
 *              cell     { kind, text?, line?, door?, doorId? }   door: the Setup target that fixes it (v4.19.1)
 *                         kind  a shared/status.js state; a needs-you cell is
 *                               tinted (the only amber).
 *                         text  a short word or figure beside the mark ("1 day",
 *                               "old", "another name"); absent = the mark alone
 *                               with its word for a screen reader.
 *                         line  a second, mono line ("AGENTS.md", "2 h ago,
 *                               under “main”").
 *                         unseen: true → the static can't-be-seen glyph.
 *              end      the outcome marker with its word (✓ Resumes, ◆ a
 *                       reason word from status.js NEEDS_REASONS, ○ …).
 *   A real <table>: headers are <th scope="col">, the harness is the row
 *   header; at phone width CSS stacks each row as a card.
 *
 *   fileChips({ files: [{ name, kind, word }] }) — the project's instruction
 *   files: "✓ CLAUDE.md · current + your edits", "◆ AGENTS.md · old".
 *
 * DOM-free: returns strings. Bad data THROWS.
 */

import { marker, markerShape, stateDoor, MARKER_WORDS, MARKER_KINDS, UNSEEN_WORD, safeKind } from './status.js';
import { infoTip } from './button.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const CHEV = '<svg class="kit-st-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

// v4.16.2: a table cell or a file chip may be any MARKER kind — the six plus
// the marker-only neutral `waiting` ("update ready": an optional update, never ◆).
// An unknown kind is status.js's vocabFault: throws under test, draws 'unknown' in the app.
function checkKind(where, kind) {
  return safeKind(where, kind, MARKER_KINDS);
}

/** One check cell: the mark, its short word or figure, and an optional mono line. */
export function stepsCell(c, label, about) {
  const cell = c && typeof c === 'object' ? c : null;
  const dl = str(label) ? ' data-label="' + escapeHtml(label) + '"' : '';
  if (!cell) return '<td role="cell" class="kit-st-cell is-empty"' + dl + '><span class="kit-st-none">—</span></td>';
  const ck = checkKind('stepsTable', cell.kind);
  if (ck !== cell.kind) return stepsCell({ ...cell, kind: ck }, label, about);
  const unseen = cell.unseen === true && cell.kind === 'unknown';
  const text = str(cell.text);
  // A check that holds says "Done" (never "Ready": "Resumes" is the outcome's word).
  const word = cell.kind === 'ready' ? 'Done' : MARKER_WORDS[cell.kind][0];
  const mark = markerShape(cell.kind, 14, unseen ? 'unseen' : undefined);
  return '<td role="cell" class="kit-st-cell is-' + cell.kind + (cell.kind === 'needs-you' ? ' kit-viz-need-cell' : '') + '" data-state="' + cell.kind + '"' + dl + '>'
    + '<span class="kit-st-in"><span class="kit-st-mark">'
    // v4.19.1 (F47): a check with a fix in Setup is its own door (`door`, from the model).
    + stateDoor(mark + (text ? '<span class="kit-st-word">' + escapeHtml(text) + '</span><span class="visually-hidden"> (' + escapeHtml(unseen ? UNSEEN_WORD : word) + ')</span>' : '<span class="visually-hidden">' + escapeHtml(unseen ? UNSEEN_WORD : word) + '</span>'),
      cell.door || null, { word: text || word, about, id: cell.doorId }) + tipHtml(cell.tip) + '</span>'
    + (str(cell.line) ? '<span class="kit-st-line">' + escapeHtml(cell.line) + '</span>' : '')
    + '</span></td>';
}

/**
 * v4.12.1 (N-7, owner 2026-12-05): a cell's WHY is an ⓘ beside its marker,
 * never prose in the cell. `tip` = { id, text } on a "can’t check here"
 * cell — the kit's infoTip (shared/button.js): the explainer
 * `projects.cant-check` owns the words, `text` is this row's own fact (its
 * `detail`, escaped), so it stays reachable by pointer, keyboard and screen
 * reader.
 */
function tipHtml(tip) {
  if (!tip || typeof tip !== 'object' || !ID_RE.test(String(tip.id || ''))) return '';
  // v4.13.0 (owner T1): a tip may name its own explainer (`key`), e.g. "entry not found".
  const detail = str(tip.text) || undefined;
  return '<span class="kit-st-tip" data-tip-fixed>' + (tip.key === 'projects.entry-not-found'
    ? infoTip({ id: tip.id, key: 'projects.entry-not-found', detail })
    : infoTip({ id: tip.id, key: 'projects.cant-check', detail })) + '</span>';
}

export function stepsTable(o) {
  const opts = o || {};
  const id = str(opts.id);
  if (!ID_RE.test(id)) throw new Error('stepsTable: a valid id is required');
  const cols = Array.isArray(opts.columns) ? opts.columns : [];
  if (!cols.length) throw new Error('stepsTable: at least one check column');
  for (const c of cols) if (!c || !ID_RE.test(String(c.id || '')) || !str(c.label)) throw new Error('stepsTable: every column needs an id and a label');
  const rows = Array.isArray(opts.rows) ? opts.rows : [];
  const lead = (opts.lead && str(opts.lead.label)) || 'Agent harness';
  // v4.12.1 (N-7): `end: false` drops the outcome column (Pro's Agent
  // harnesses: the grid above already says, per computer, who resumes).
  const noEnd = opts.end === false;
  const end = (opts.end && str(opts.end.label)) || 'Next handoff';
  const head = '<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="kit-st-h kit-st-lead">' + escapeHtml(lead) + '</th>'
    + cols.map((c) => '<th scope="col" role="columnheader" class="kit-st-h">' + escapeHtml(c.label) + (str(c.sub) ? '<small>' + escapeHtml(c.sub) + '</small>' : '') + '</th>').join('')
    + (noEnd ? '' : '<th scope="col" role="columnheader" class="kit-st-h kit-st-end">' + escapeHtml(end) + '</th>') + '<th role="columnheader" class="kit-st-h kit-st-chev-h"><span class="visually-hidden">Open</span></th></tr></thead>';
  const body = rows.map((r) => {
    if (!r || !str(r.name)) throw new Error('stepsTable: every row needs a name');
    if (!r.end || typeof r.end !== 'object') throw new Error('stepsTable: every row says its outcome');
    const endKind = checkKind('stepsTable', r.end.kind);
    const oid = str(r.openId);
    const tid = str(r.targetId) && ID_RE.test(r.targetId) ? ' id="' + r.targetId + '"' : '';
    const nameHtml = oid
      ? '<button type="button" class="kit-st-open" data-kit-row-open="' + escapeHtml(oid) + '"' + tid + '>' + escapeHtml(r.name) + '</button>'
      : '<span class="kit-st-name">' + escapeHtml(r.name) + '</span>';
    const cells = r.cells && typeof r.cells === 'object' ? r.cells : {};
    return '<tr role="row" class="kit-st-row' + (endKind === 'needs-you' ? ' is-need' : '') + '"' + (str(r.id) ? ' data-kit-row="' + escapeHtml(r.id) + '"' : '') + '>'
      + '<th scope="row" role="rowheader" class="kit-st-lead">' + nameHtml + (str(r.sub) ? '<span class="kit-st-sub">' + escapeHtml(r.sub) + '</span>' : '') + '</th>'
      + cols.map((c) => stepsCell(cells[c.id], c.label, r.name)).join('')
      + (noEnd ? '' : '<td role="cell" class="kit-st-end" data-label="' + escapeHtml(end) + '">' + stateDoor(marker(endKind, r.end.word !== undefined ? { word: r.end.word } : undefined), r.end.door || null, { word: r.end.word, about: r.name, id: r.end.doorId })
        + (str(r.end.tip) && str(r.targetId) && ID_RE.test(r.targetId) ? tipHtml({ id: r.targetId + '-end-tip', key: r.end.tip }) : '') + '</td>')
      + '<td role="cell" class="kit-st-chev-c">' + (oid ? CHEV : '') + '</td></tr>';
  }).join('');
  return '<div class="kit-st-wrap"><table role="table" class="kit-st" id="' + id + '" data-part="steps-table"' + (str(opts.caption) ? ' aria-label="' + escapeHtml(opts.caption) + '"' : '') + '>'
    + head + '<tbody role="rowgroup">' + body + '</tbody></table></div>';
}

/**
 * THE INSTRUCTIONS LINE (mockup d): the markdown tile, the file chips, ONE
 * action (TRUSTED: a shared/button.js button) and the › that opens the
 * instructions drawer (`openId`, with an element id `targetId` so the drawer
 * hands focus back to it).
 */
export function filesLine(o) {
  const opts = o || {};
  const oid = str(opts.openId);
  const tid = str(opts.targetId) && ID_RE.test(opts.targetId) ? ' id="' + opts.targetId + '"' : '';
  return '<div class="kit-files-line"><span class="kit-files-ic" aria-hidden="true">' + (typeof opts.iconHtml === 'string' ? opts.iconHtml : '') + '</span>'
    + fileChips({ files: opts.files })
    + '<span class="kit-files-act">' + (typeof opts.action === 'string' ? opts.action : '') + '</span>'
    + (oid ? '<button type="button" class="kit-files-open" data-kit-row-open="' + escapeHtml(oid) + '"' + tid + ' aria-label="' + escapeHtml(str(opts.openLabel) || 'Open') + '">' + CHEV + '</button>' : '')
    + '</div>';
}

/** The project's instruction files as chips: mark · name · its word. */
export function fileChips(o) {
  const files = o && Array.isArray(o.files) ? o.files : [];
  return '<ul class="kit-files">' + files.map((f) => {
    if (!f || !str(f.name)) throw new Error('fileChips: every file needs a name');
    const kind = checkKind('fileChips', f.kind);
    // v4.18.0 (P6): ONE ROW per file, every file the same shape — mark · name ·
    // ONE state word (never broken over two lines, no stray separator), then
    // ONE wrapped meta line (the route mark: TRUSTED, shared/route-mark.js).
    return '<li class="kit-file is-' + kind + '" data-state="' + kind + '">'
      + '<span class="kit-file-mk">' + markerShape(kind, 14) + '</span>'
      + '<span class="kit-file-name">' + escapeHtml(f.name) + '</span>'
      + (str(f.word) ? '<span class="kit-file-word">' + (f.door ? stateDoor('<span>' + escapeHtml(f.word) + '</span>', f.door, { word: f.word, about: f.name, id: 'kit-file-door-' + f.name }) : escapeHtml(f.word)) + '</span>' : '')
      + (typeof f.routeHtml === 'string' && f.routeHtml ? '<span class="kit-file-meta">' + f.routeHtml + '</span>' : '') + '</li>';
  }).join('') + '</ul>';
}
