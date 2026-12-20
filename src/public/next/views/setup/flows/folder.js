// views/setup/flows/folder.js — A PROJECT'S FOLDER ON THIS COMPUTER, the
// standard way (owner A12; s02, s03; replaces shared/folder-drawer.js).
//
// ONE step: the folders found on this computer (a folder whose
// .curator-project names this project, a git remote that matches, …) as
// one-press picks; "Choose another folder…" opens the operating system's own
// picker (POST /api/config/pick-path, key `project`: Electron's dialog in the
// app, osascript / PowerShell / zenity on a local server; `no-dialog` → the
// path field is the answer); "Paste a path instead" (a fold) takes a typed or
// pasted path. The server vets it (PUT …/repo: absolute, a folder, never the
// knowledge folder, home or a harness's own folder). The outcome is said in
// place, above the project's items (s03): "Folder set: ~/code/exhibit-site."

import { button } from '../../../shared/button.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { renderFoldRow } from '../../../shared/section.js';
import { browserPlatform } from '../../../shared/platform.js';
import { esc, refusalHtml, fieldHtml, outcomeHtml } from './common.js';

export const PATH_ID = 'su-folder-path';

const WHY = { 'claude-code': 'Claude Code has opened it', foundations: 'a document source of this project',
  'hook-log': 'a hook ran there for this project', 'git-remote': 'its git remote matches this project’s documents', marker: 'It belongs to this project' };

/** The folders found on this computer for the project (GET /api/setup/projects/:d/:p). Pure. */
export function candidatesOf(data, project) {
  if (!data) return [];
  const list = Array.isArray(data.repoCandidates) ? data.repoCandidates.filter((c) => c && typeof c.path === 'string' && c.path)
    .map((c) => ({ path: c.path, display: typeof c.display === 'string' && c.display ? c.display : c.path,
      why: typeof c.whyText === 'string' && c.whyText ? c.whyText : c.why === 'marker' ? 'It belongs to ' + (project || 'this project') : (WHY[c.why] || 'found on this computer') }))
    : (Array.isArray(data.repoSuggestions) ? data.repoSuggestions : []).filter((s) => s && s.reachable && typeof s.root === 'string')
      .map((s) => ({ path: s.root, display: s.rootDisplay || s.root, why: 'a document source of this project' }));
  const seen = new Set();
  return list.filter((c) => (seen.has(c.path) ? false : (seen.add(c.path), true))).slice(0, 6);
}

/** Where the path field's example points (per OS). */
export function examplePath(project) {
  const slug = String(project || 'project').replace(/[^A-Za-z0-9._-]+/g, '-');
  return browserPlatform() === 'win32' ? 'C:\\code\\' + slug : '~/code/' + slug;
}

export const flow = {
  id: 'folder',
  steps: null,
  init(t) {
    return { domain: t.args.domain, project: t.args.project, loading: true, candidates: [], current: '', error: null, busy: false,
      pickable: true, pickNote: null, pasteOpen: false, draft: '', currentPath: '',
      // v4.20.0 (F63): opened from "Another copy of ‹project› is on this computer": the question is which of them is its folder.
      copy: !!(t.need && t.need.cls === 'copy'), copies: [] };
  },
  async load(st, api) {
    const j = await api.get('/api/setup/projects/' + encodeURIComponent(st.domain) + '/' + encodeURIComponent(st.project)).catch(() => null);
    st.loading = false;
    st.candidates = candidatesOf(j, st.project);
    st.currentPath = j && j.repo && typeof j.repo.path === 'string' ? j.repo.path : '';
    st.copies = (j && Array.isArray(j.otherCopies) ? j.otherCopies : []).filter((c) => c && typeof c.path === 'string' && c.path)
      .map((c) => ({ path: c.path, display: typeof c.display === 'string' && c.display ? c.display : c.path, why: typeof c.whyText === 'string' ? c.whyText : '' }));
    st.answered = !!(j && Array.isArray(j.knownCopies) && j.knownCopies.length);   // asked before, and answered
    st.current = j && j.repo && typeof j.repo.path === 'string' ? (j.repo.display || j.repo.path) : '';
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const name = st.project;
    const lead = '<p class="su-lead">Set ' + esc(name) + '’s folder: the folder on this computer that holds its files. The Curator only records where it is.</p>';
    if (st.loading) return lead + '<p class="su-lead" aria-busy="true">Looking for it on this computer…</p>';
    if (this.settled(st)) return outcomeHtml('ready', st.answered ? name + '’s folder is ' + st.current + '. The other copy stays where it is; you are not asked about it again.' : 'There is no other copy of ' + name + ' on this computer any more.');
    const use = (p, i, label) => ({ kind: i === 0 ? 'primary' : 'secondary', label, id: 'su-folder-use-' + i, attrs: { 'data-su-act': 'use-found', 'data-su-value': p } });
    // Both copies, each with its answer. Keeping the one that is set is an answer too.
    const both = st.copy ? (st.currentPath ? [{ icon: 'source', title: st.current, sub: 'the folder that is set now', path: st.currentPath, label: 'Keep this folder' }] : [])
      .concat(st.copies.map((c) => ({ icon: 'source', title: c.display, sub: c.why, path: c.path, label: 'Use this folder' }))) : [];
    const found = both.length ? drawerGroup({ label: 'Which one is ' + name + '’s folder?', rows: both.map((c, i) => ({ icon: c.icon, title: c.title, sub: c.sub, action: use(c.path, i, c.label) })) })
      : st.candidates.length ? drawerGroup({
      label: 'Found on this computer',
      rows: st.candidates.map((c, i) => ({ icon: 'source', title: c.display, sub: c.why + (pro && c.display !== c.path ? ' · ' + c.path : ''),
        action: { kind: i === 0 ? 'primary' : 'secondary', label: 'Use this folder', id: 'su-folder-use-' + i, attrs: { 'data-su-act': 'use-found', 'data-su-value': c.path } } })),
    }) : '';
    const some = both.length > 0 || st.candidates.length > 0;
    const current = st.current && !both.length ? '<p class="su-line" data-never-pro>Now: ' + esc(st.current) + '</p>' : '';
    const pick = st.pickable ? '<p class="su-acts">' + button({ kind: some ? 'secondary' : 'primary', size: 'sm',
      label: some ? 'Choose another folder…' : 'Choose the folder…', id: 'su-folder-pick', attrs: { 'data-su-act': 'pick' }, disabled: st.busy }) + '</p>' : '';
    const field = fieldHtml({ id: PATH_ID, label: 'Folder on this computer', mono: true, placeholder: examplePath(name), value: st.draft, busy: st.busy,
      hint: 'Kept on this computer only. Paste the folder’s full path.' });
    const paste = renderFoldRow({ key: 'su-folder-paste', open: st.pasteOpen || !st.pickable, label: 'Paste a path instead', hostClass: 'su-fold',
      bodyHtml: field + '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: st.busy ? 'Saving…' : 'Use this path', id: 'su-folder-typed', attrs: { 'data-su-act': 'use-typed' }, disabled: st.busy }) + '</p>' });
    return (both.length ? '' : lead) + current + found + pick + (st.pickNote ? '<p class="su-line" data-never-pro>' + esc(st.pickNote) + '</p>' : '') + paste +
      (st.error ? refusalHtml(st.error, pro) : '');
  },
  /** The need this step was opened from is already over: nothing to choose. */
  settled: (st) => st.copy && !st.loading && !st.copies.length,
  async press(act, el, st, api) {
    if (act === 'use-found') return save(el.getAttribute('data-su-value') || '', st, api);
    if (act === 'use-typed') return save(String(api.value(PATH_ID) || '').trim(), st, api);
    if (act === 'pick') {
      st.busy = true; api.render();
      const got = await pickPath(api);
      st.busy = false;
      if (got.ok) return save(got.path, st, api);
      if (got.reason === 'no-dialog') { st.pickable = false; st.pasteOpen = true; st.pickNote = got.message || 'There is no folder picker here. Paste the folder’s full path instead.'; }
      else if (got.reason !== 'cancelled') st.error = { simple: 'The folder picker did not answer. Paste the path instead.', pro: got.message || 'pick-path failed' };
      api.render();
      if (!st.pickable) api.focus(PATH_ID);
      return null;
    }
    return null;
  },
};

/** The OS's own folder picker (A12), through the existing route; never throws. */
export async function pickPath(api) {
  const r = await api.post('/api/config/pick-path', { prompt: 'project' }).catch(() => null);
  if (r && r.ok === true && typeof r.path === 'string' && r.path.trim()) return { ok: true, path: r.path.trim() };
  const reason = r && typeof r.reason === 'string' ? r.reason : 'failed';
  return { ok: false, reason, message: r && (r.message || r.hint || r.error) ? String(r.message || r.hint || r.error) : '' };
}

async function save(p, st, api) {
  if (st.busy) return null;
  if (!p) { st.error = { simple: 'Paste the folder’s full path first.', pro: 'empty path' }; st.pasteOpen = true; api.render(); api.focus(PATH_ID); return null; }
  st.busy = true; st.error = null; st.draft = p; api.render();
  // v4.21.0 (F7): the same folder chosen again after "‹other› already uses this folder" is the answer.
  const j = await api.put('/api/setup/projects/' + encodeURIComponent(st.domain) + '/' + encodeURIComponent(st.project) + '/repo', { path: p, ...(st.shared === p ? { shared: true } : {}) }).catch(() => null);
  st.busy = false;
  if (j && j.reason === 'folder_in_use') st.shared = p;
  if (!j || j.ok !== true) {
    st.error = j && j.words ? j.words : { simple: (j && j.error) || 'The folder was not saved. Nothing was changed.', pro: (j && j.reason) || 'repo PUT failed' };
    st.pasteOpen = true;
    api.render();
    return null;
  }
  const shown = j.display || j.path || p;
  // Choosing the folder that is set already is an answer, and it is said as one.
  const same = !!st.currentPath && j.path === st.currentPath;
  const said = !same ? 'Folder set: ' + shown + '.' : st.copy ? 'Confirmed: ' + st.project + '’s folder is ' + shown + '. Open your agents there.' : 'Confirmed: ' + shown + ' already was ' + st.project + '’s folder.';
  api.changed({ section: 'agents-brain', item: 'project:' + st.domain + '/' + st.project, flow: 'folder' });
  api.finish({ item: 'project:' + st.domain + '/' + st.project, outcome: { kind: 'ready', text: said } });
  return null;
}
