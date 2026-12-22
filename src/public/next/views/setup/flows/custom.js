// views/setup/flows/custom.js — A CUSTOM AGENT HARNESS (v4.17.0, F; owner A11).
//
// Every agent harness other than the four Setup connects by itself (Cursor
// included) is ONE path: its name, then the prompt to paste into it (package
// I's `my-curator setup --harness custom --name "<label>"`: it prints the
// manual steps for the connection and writes the skills and instructions by
// press). Ends in "Try it": the custom harness's first call shows on the
// Connect section like every other one.

import { AI_APPS } from '../../../shared/words.js';
import { esc, words, mainActs, fieldHtml, refusalHtml, saidLine } from './common.js';
import { techHtml } from '../parts.js';

export const NAME_ID = 'su-custom-name';

export const flow = {
  id: 'custom',
  steps: null,
  init(t) { return { door: (t.args && t.args.door) || null, name: (t.args && t.args.name) || '', prompt: '', busy: false, error: null, copied: null }; },
  titleOf: (st) => (st.door === 'app' ? AI_APPS.connect : ''),
  html(st, ctx) {
    return '<p class="su-lead">' + (st.door === 'app' ? 'Any other app connects by a prompt: paste it into the app, and' : 'Any other agent harness connects by a prompt: paste it into the harness, and') + ' it sets up its own connection with The Curator’s setup command, showing you each change first.</p>' +
      fieldHtml({ id: NAME_ID, label: 'Its name', placeholder: 'Cursor, Zed, …', value: st.name, hint: 'Only used in the prompt’s words.' }) +
      (st.error ? refusalHtml(st.error) : '') +
      saidLine(st.copied, st.copyFail) +
      (st.prompt && !st.copyFail ? techHtml('<pre class="su-pre su-pre-prompt">' + esc(st.prompt) + '</pre>', 'What it copies') : '') +
      mainActs({ label: st.busy ? 'Getting it…' : 'Copy the prompt', icon: 'copy', id: 'su-custom-copy', attrs: { 'data-su-act': 'custom-copy' }, disabled: st.busy });
  },
  async press(act, el, st, api) {
    if (act !== 'custom-copy') return;
    const name = String(api.value(NAME_ID) || '').trim().slice(0, 60);
    st.name = name; st.busy = true; st.error = null; api.render();
    const j = await api.get('/api/setup/connect/prompt?harness=custom' + (name ? '&name=' + encodeURIComponent(name) : '') + '&role=knowledge').catch(() => null);
    st.busy = false;
    if (!j || j.ok === false || typeof j.text !== 'string') {
      st.error = { simple: 'The prompt for a custom agent harness is not on this build yet. The user guide’s chapter on agent harnesses lists the steps.', pro: words(j && j.words, true) || 'GET /prompt?harness=custom refused' };
      api.render(); return;
    }
    st.prompt = j.text;
    const ok = await api.copy(j.text);
    st.copyFail = ok ? '' : st.prompt || '';
    st.copied = ok ? 'Copied. Paste it into ' + (name || (st.door === 'app' ? 'the app' : 'your agent harness')) + '.' : 'Could not copy here. The prompt is below: select it and copy it.';
    api.changed({ section: 'connect', item: null, flow: 'custom' });
    api.render();
  },
};
