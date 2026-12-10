/**
 * shared/folder-drawer.js — "Set the folder…" as a drawer (audit m5).
 *
 * Before, the press jumped to the Agent harnesses tab and opened a bare field
 * at the bottom of the page, labelled only by its placeholder. Now it opens
 * here, from any tab: what the folder is for, the folders found on this
 * computer, Choose… (the folder picker) or type one, Use.
 *
 *   folderDrawerContent(s) → a payload for app.js openReader. PURE.
 *     s = { project, word, checked, candidates: [{path, display, why}], draft,
 *           error, busy, pickUnavailable, pickable, current, returnFocusTo }
 *
 * Ids: #fd-path (the field), [data-fd-act="use|pick|use-found"].
 */
import { drawerContent, drawerGroup } from './drawer.js';
import { button } from './button.js';
import { browserPlatform } from './platform.js';

export const PATH_INPUT_ID = 'fd-path';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

export function folderDrawerContent(st) {
  const s = st || {};
  const project = str(s.project) || 'this project';
  const word = str(s.word) || 'computer';
  const found = Array.isArray(s.candidates) ? s.candidates.filter((c) => c && str(c.path)) : [];
  const list = found.length ? drawerGroup({
    label: 'Found on this ' + word + ' · ' + found.length,
    rows: found.map((c) => ({
      icon: 'folder', title: str(c.display) || c.path, sub: str(c.why) || undefined,
      action: { kind: 'secondary', label: 'Use this folder', attrs: { 'data-fd-act': 'use-found', 'data-path': c.path } },
    })),
  }) : '';
  const slug = project.replace(/[^A-Za-z0-9._-]+/g, '-');
  const example = browserPlatform() === 'win32' ? 'C:\\code\\' + slug : '/Users/you/code/' + slug;
  const field = '<div class="cn-field">' +
    '<label class="cn-label" for="' + PATH_INPUT_ID + '">Folder on this ' + escapeHtml(word) + '</label>' +
    '<input type="text" class="cn-input mono" id="' + PATH_INPUT_ID + '" spellcheck="false" autocomplete="off"' +
      (example ? ' placeholder="' + escapeHtml(example) + '"' : '') +
      ' value="' + escapeHtml(s.draft != null ? s.draft : (s.current || '')) + '"' +
      (s.error ? ' aria-invalid="true" aria-describedby="fd-error"' : '') + (s.busy ? ' disabled' : '') + '>' +
    (s.error ? '<p class="cn-error" id="fd-error" role="alert">' + escapeHtml(s.error) + '</p>' : '') +
    '<p class="cn-hint">Where ' + escapeHtml(project) + ' is checked out. ' +
      'It is kept on this ' + escapeHtml(word) + ' only, never synced, so The Curator can check ' + escapeHtml(str(s.checked) || 'its instruction file') + '.</p>' +
    (s.pickUnavailable ? '<p class="cn-hint" data-never-pro>' + escapeHtml(s.pickUnavailable) + '</p>' : '') +
    (s.pickable === false ? '' : '<div>' + button({ kind: 'secondary', size: 'sm', label: 'Choose…', attrs: { 'data-fd-act': 'pick' } }) + '</div>') +
    '</div>';
  return drawerContent({
    kicker: 'Project', brain: 'agents', title: 'Set the folder',
    line: 'The project’s folder on this ' + word,
    body: list + field,
    footer: { end: [
      { kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1' } },
      { kind: 'primary', label: s.busy ? 'Saving…' : 'Use this folder', id: 'fd-use', attrs: { 'data-fd-act': 'use' } },
    ] },
    returnFocusTo: s.returnFocusTo || undefined,
  });
}
