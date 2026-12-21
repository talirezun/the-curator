// views/setup/flows/extension.js — THE CLAUDE APP'S CHAT BY A DESKTOP
// EXTENSION (v4.17.0, F; owner decision + A14, contract §3.5.5).
//
// 1 Preview (POST /extension/plan): what the file is and what it points at
//   (Pro: the paths). 2 Build it (POST /extension/apply: a .mcpb in The
//   Curator's own user-data folder, never in the Claude app's folder) and
//   open it with the Claude app (POST /extension/open): "The Claude app shows
//   a preview. Press Install there." — no quit needed. 3 The same live
//   checklist as Connect (the Claude app's first call turns it green).
// An existing settings entry keeps working and wins (A14): said, never removed.

import { button } from '../../../shared/button.js';
import { drawerFacts } from '../../../shared/drawer.js';
import { AI_APPS } from '../../../shared/words.js';
import { esc, words, railHtml, refusalHtml, mainActs, outcomeHtml, missing } from './common.js';

export const STEPS = Object.freeze(['What it is', 'Install it', 'Checking']);

/** The Claude app's own flow, in the words of the door this one was entered from. */
const back = (st) => ({ section: 'connect', item: 'harness:claude-desktop', ...(st.door === 'app' ? { flow: 'chat-app', args: {} } : { flow: 'harness', args: { harness: 'claude-desktop', role: 'knowledge' } }) });

export const flow = {
  id: 'extension',
  steps: STEPS,
  init(t) { return { door: (t && t.args && t.args.door) || null, step: 1, plan: null, loading: true, error: null, busy: false, built: null, opened: null }; },
  titleOf: (st) => (st.door === 'app' ? AI_APPS.connect : ''),
  async load(st, api) {
    const j = await api.post('/api/setup/connect/extension/plan', {}).catch(() => null);
    st.loading = false;
    if (missing(j)) st.error = { simple: 'The desktop extension is not on this build. Connect the Claude app with its settings entry instead.', pro: 'POST /extension/plan not found' };
    else if (j.ok === false) st.error = j.words || { simple: 'The desktop extension is not offered on this computer.' };
    else st.plan = j;
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const rail = railHtml('The Claude app’s desktop extension', STEPS, st.step);
    if (st.loading) return rail + '<p class="su-lead" aria-busy="true">Getting it ready…</p>';
    if (st.error) {
      return rail + refusalHtml(st.error, pro) + '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Connect it with its settings entry', id: 'su-ext-settings', attrs: { 'data-su-act': 'settings-entry' } }) + '</p>';
    }
    const p = st.plan.preview || {};
    if (st.step === 2) {
      return rail + (st.opened ? outcomeHtml('waiting', words(st.opened, false) || 'The Claude app shows a preview. Press Install there.', words(st.opened, true), pro) : outcomeHtml('ready', 'The extension file is ready.')) +
        (pro && st.built && st.built.file ? '<p class="su-pro-detail">' + esc(st.built.file) + '</p>' : '') +
        mainActs(st.opened ? { label: 'I pressed Install', id: 'su-ext-done', attrs: { 'data-su-act': 'installed' } }
          : st.built && st.built.open && st.built.open.available === false ? null : { label: st.busy ? 'Opening…' : 'Open it in the Claude app', id: 'su-ext-open', attrs: { 'data-su-act': 'open' }, disabled: st.busy });
    }
    return rail + '<p class="su-lead">A desktop extension connects the Claude app to The Curator without quitting the app. You press Install in the Claude app’s own window.</p>' +
      '<p class="su-line" data-never-pro>If the Claude app already has The Curator in its settings, that one keeps working and wins; nothing is removed.</p>' +
      (pro ? drawerFacts([{ k: 'Name', v: p.displayName || 'My Curator' }, { k: 'Version', v: p.version || '' }, { k: 'Server', v: p.serverPath || '' }, { k: 'Knowledge folder', v: p.domainsPath || '' }]) : '') +
      (st.applyError ? refusalHtml(st.applyError, pro) : '') +
      mainActs({ label: st.busy ? 'Building…' : 'Build the extension', id: 'su-ext-build', attrs: { 'data-su-act': 'build' }, disabled: st.busy });
  },
  async press(act, el, st, api) {
    if (act === 'settings-entry') { api.open(back(st)); return; }
    if (act === 'build') {
      if (!st.plan || !st.plan.token || st.busy) return;
      st.busy = true; api.render();
      const j = await api.post('/api/setup/connect/extension/apply', { token: st.plan.token }).catch(() => null);
      st.busy = false;
      if (!j || j.ok === false) { st.applyError = j && j.words ? j.words : { simple: 'The extension could not be built. Nothing was changed.' }; api.render(); return; }
      st.built = j; st.step = 2;
      api.changed({ section: 'connect', item: 'harness:claude-desktop', flow: 'extension' });
      api.render(); api.focus('su-ext-open'); return;
    }
    if (act === 'open') {
      st.busy = true; api.render();
      const j = await api.post('/api/setup/connect/extension/open', { token: st.built && st.built.open && st.built.open.token }).catch(() => null);
      st.busy = false;
      st.opened = j && j.ok !== false ? (j.words || { simple: 'The Claude app shows a preview. Press Install there.' }) : null;
      if (!st.opened) st.applyError = j && j.words ? j.words : { simple: 'The Claude app could not be opened from here. Open the file yourself (Pro view shows where it is).' };
      api.render(); return;
    }
    if (act === 'installed') { api.open({ ...back(st), step: 3 }); }
  },
};
