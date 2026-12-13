// views/setup/flows/undo.js — PUT BACK ONE OF SETUP'S CHANGES (v4.17.0,
// review M4). The harness item's "N changes by Setup" row carries ONE
// "Undo the last change…" that opens this: the preview of what Undo puts
// back (POST /undo-plan), then "Undo these changes" (POST /undo) — the SAME
// Undo the Connect, skills and instructions flows end with (common.js),
// all-or-nothing, for 30 days, on this computer.

import { esc, undoHtml, undoPress } from './common.js';

export const flow = {
  id: 'undo',
  steps: null,
  init(t) {
    return { runId: t.args.runId || null, harness: t.args.harness || null, label: t.args.harness || 'Setup', undo: null, loading: true };
  },
  async load(st, api) {
    await undoPress('undo-plan', st, api);
    st.loading = false;
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const head = '<p class="su-lead">Put back what Setup changed for ' + esc(st.label) + ' on this computer.</p>';
    if (st.loading && !st.undo) return head + '<p class="su-lead" aria-busy="true">Reading what Undo would put back…</p>';
    return head + undoHtml(st, pro, st.label);
  },
  async press(act, el, st, api) {
    await undoPress(act, st, api, { section: 'connect', item: st.harness ? 'harness:' + st.harness : null, flow: 'undo' });
    if (act === 'undo-keep' || (act === 'undo-go' && st.undo && st.undo.result && st.undo.result.ok !== false)) {
      api.finish({ item: st.harness ? 'harness:' + st.harness : null, outcome: act === 'undo-keep' ? null : { kind: 'ready', text: 'Setup’s change was put back.' } });
    }
  },
};
