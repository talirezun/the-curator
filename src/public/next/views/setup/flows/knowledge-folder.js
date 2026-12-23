// views/setup/flows/knowledge-folder.js — THE KNOWLEDGE FOLDER ON THIS COMPUTER
// (v4.24.0: its one home; it was Settings › Knowledge folder).
//
// "Change…" on Setup › Start asks at once (`askForFolder`: the operating
// system's own picker, POST /api/config/pick-folder) and answers in its row.
// This step is what opens when there is no picker, or no folder yet: the picker
// again, and a field for a pasted path (POST /api/config/domains-path). The
// server vets both, moves nothing, and refuses while Backup is connected or
// something is being written.

import { button } from '../../../shared/button.js';
import { browserPlatform } from '../../../shared/platform.js';
import { esc, refusalHtml, fieldHtml, mainActs } from './common.js';

export const PATH_ID = 'su-kfolder-path';
export const FOLDER_WORDS = Object.freeze({ title: 'Knowledge folder', change: 'Change…', show: browserPlatform() === 'win32' ? 'Show in Explorer' : 'Show in Finder', waiting: 'Waiting for your choice…',
  moves: 'The Curator moves nothing: the files in the old folder stay where they are.' });

const refused = (j) => ({ simple: j ? [j.error, j.hint].filter((x) => typeof x === 'string' && x.trim()).join(' ') || (j.words && j.words.simple) || 'The folder was not changed.' : 'The Curator did not answer. The folder was not changed.', pro: (j && j.reason) || '', detail: j && j.detail, code: j && j.code });
const warned = (j) => (j && Array.isArray(j.warnings) ? j.warnings : []).map((w) => (w && typeof w.message === 'string' ? w.message.trim() : '')).filter(Boolean).slice(0, 5).join(' ');

/** What a route answered → { kind: 'cancelled' | 'set' | 'refused', path?, warning?, backup?, error? }. Pure. */
export function folderAnswer(j) {
  if (j && j.cancelled === true) return { kind: 'cancelled' };
  const path = j && j.ok === true ? j.path || j.domainsPath : '';
  if (path) return { kind: 'set', path, warning: warned(j) };
  return { kind: 'refused', backup: !!j && j.reason === 'sync-connected', error: refused(j) };
}
/** The operating system's picker. `post(url, body)` → the route's JSON or null. Never throws. */
export async function askForFolder(post) { return folderAnswer(await post('/api/config/pick-folder', {}).catch(() => null)); }
/** Said when it is done. */
export const folderSaid = (a) => 'The Curator now reads ' + a.path + '. ' + FOLDER_WORDS.moves + (a.warning ? ' ' + a.warning : '');

export const flow = {
  id: 'knowledge-folder',
  title: FOLDER_WORDS.title,
  steps: null,
  init: () => ({ path: '', draft: '', busy: false, error: null, backup: false }),
  async load(st, api) {
    const j = await api.get('/api/config').catch(() => null);
    st.path = j && typeof j.domainsPath === 'string' ? j.domainsPath : '';
    api.render();
  },
  html(st) {
    const lead = '<p class="su-lead">The folder on this computer that holds every domain as plain files. In Obsidian, open it as a vault. ' + esc(FOLDER_WORDS.moves) + '</p>';
    const now = st.path ? '<p class="su-line" data-never-pro>Now: <span class="mono">' + esc(st.path) + '</span></p>' : '';
    // Refused because Backup is connected: a pasted path follows the same rule, so there is no field, and the way out.
    if (st.backup) return lead + now + refusalHtml(st.error) + mainActs({ label: 'Open Backup', id: 'su-kfolder-backup', attrs: { 'data-su-act': 'backup' } });
    return lead + now + (st.error ? refusalHtml(st.error) : '') +
      '<p class="su-acts">' + button({ kind: 'primary', label: st.busy ? FOLDER_WORDS.waiting : 'Choose the folder…', id: 'su-kfolder-pick', disabled: st.busy, attrs: { 'data-su-act': 'pick' } }) + '</p>' +
      fieldHtml({ id: PATH_ID, label: 'Or paste its full path', mono: true, value: st.draft, busy: st.busy, placeholder: browserPlatform() === 'win32' ? 'C:\\Users\\you\\Curator' : '~/Documents/Curator'.replace('~', '/Users/you') }) +
      '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Use this path', id: 'su-kfolder-use', disabled: st.busy, attrs: { 'data-su-act': 'use' } }) + '</p>';
  },
  idle: (st) => !st.busy && !st.draft,
  input(el, st) { if (el.id === PATH_ID) st.draft = el.value; },
  async press(act, el, st, api) {
    if (act === 'backup') { api.page('backup'); return; }
    if (st.busy || (act !== 'pick' && act !== 'use')) return;
    const typed = act === 'use' ? String(api.value(PATH_ID) || '').trim() : '';
    if (act === 'use' && !typed) { st.error = { simple: 'Paste the full path of your knowledge folder first.' }; api.render(); api.focus(PATH_ID); return; }
    if (typed) st.draft = typed;
    st.busy = true; st.error = null; api.render();
    const a = act === 'pick' ? await askForFolder(api.post) : folderAnswer(await api.post('/api/config/domains-path', { path: typed }).catch(() => null));
    st.busy = false;
    if (a.kind === 'set') {
      st.draft = '';
      api.changed({ section: 'get-started', item: 'knowledge-folder', flow: 'knowledge-folder' });
      api.finish({ section: 'get-started', outcome: { kind: a.warning ? 'needs-you' : 'ready', text: folderSaid(a) } });
      return;
    }
    if (a.kind === 'refused') { st.error = a.error; st.backup = a.backup; }
    api.render();
    if (a.kind === 'refused') api.focus(a.backup ? 'su-kfolder-backup' : PATH_ID);
  },
};
