// views/setup/flows/prepare.js: PREPARE A PROJECT'S FOLDER IN ONE PRESS (v4.24.0).
//
// What an agent needs in the folder: that the folder IS this project (.curator-project), and how to work with it (The
// Curator's section in the instruction file its agents read). It adds no way of its own to write a file. It is the two
// steps Setup already has, one after the other without a choice that has only one good answer:
//   1 the folder    flows/folder.js, only while none is set on this computer
//   2 the files     flows/instructions.js as a card: the installer's own recommendation, its preview, ONE press
// The press, the backup copy, the refusals and Undo (30 days) are the installer's (src/brain/setup-install).

import { flow as folder } from './folder.js';
import { flow as instructions } from './instructions.js';
import { button } from '../../../shared/button.js';
import { esc, outcomeHtml, undoButton, undoHtml } from './common.js';

export const PREPARE = 'Prepare the folder';
const LEAD = (p) => 'What your agents need in ' + p + '’s folder: a mark that it is this project, and The Curator’s section in the file they read at the start.';

export const flow = {
  id: 'prepare',
  title: PREPARE,
  steps: null,
  init(t) {
    const a = { domain: t.args.domain, project: t.args.project };
    return { ...a, folder: folder.init({ args: a }), files: null, folderSaid: '' };
  },
  async load(st, api) {
    if (st.files) return flow.loadFiles(st, api);
    await folder.load(st.folder, { ...api, render: () => {} });
    if (st.folder.current) { st.folderSaid = st.folder.current; await flow.loadFiles(st, api); return; }
    api.render();
  },
  async loadFiles(st, api) {
    st.files = instructions.init({ args: { domain: st.domain, project: st.project, card: true } });
    api.render();
    await instructions.load(st.files, api);
  },
  settled: (st) => !!st.files && instructions.settled(st.files),
  html(st, ctx) {
    const lead = '<p class="su-lead">' + esc(LEAD(st.project)) + '</p>';
    if (!st.files) return st.folder.loading ? lead + '<p class="su-lead" aria-busy="true">Looking for the folder on this computer…</p>' : folder.html(st.folder, ctx);
    const f = st.files;
    const go = '<p class="su-acts su-acts-main">' + button({ kind: 'primary', size: 'md', label: 'Continue…', id: 'su-prep-continue', attrs: { 'data-continue': st.domain + '/' + st.project } });
    if (f.step === 3) {
      const undone = !!(f.undo && f.undo.result);
      return (f.outcome && !undone ? outcomeHtml(f.outcome.kind, f.outcome.text) + (f.outcome.share ? '<p class="su-line" data-never-pro>' + esc(f.outcome.share) + '</p>' : '') : '')
        + undoHtml(f, st.project) + (undone ? '' : go + undoButton(f) + '</p>');
    }
    if (flow.settled(st)) return outcomeHtml('ready', st.project + '’s folder is ready: ' + st.folderSaid + '.') + go + '</p>';
    return lead + '<p class="su-line" data-never-pro>The folder: ' + esc(st.folderSaid) + '</p>' + instructions.html(f, ctx).replace('>Update</', '>' + PREPARE + '</');
  },
  async press(act, el, st, api) {
    if (st.files) {
      await instructions.press(act, el, st.files, api);
      if (act === 'apply' && st.files.step === 3) { api.render(); api.focus('su-prep-continue'); }
      return;
    }
    // Choosing the folder ends that step here, not the whole flow.
    await folder.press(act, el, st.folder, { ...api, changed: () => {}, finish: async () => {
      await folder.load(st.folder, { ...api, render: () => {} });
      st.folderSaid = st.folder.current;
      await flow.loadFiles(st, api);
    } });
  },
};
