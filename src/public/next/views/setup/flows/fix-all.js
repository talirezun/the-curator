// views/setup/flows/fix-all.js — "Fix everything on this computer…" (v4.17.1,
// package UI; owner D1, A31 picture 05): ONE combined preview, ONE press, ONE
// Undo. Each group says its verb (Connect, Update); anything that needs a
// person's choice (a team's repository) is listed under "Not in this run",
// never done for them.
//
// It reuses the routes the cards use, one plan each:
//   Connect  POST /api/setup/connect/plan {harness, role: 'knowledge'}
//   Skills   POST /api/setup/connect/plan {harnesses: [h], role: 'build', parts: ['skills']}
//   Instructions  POST /api/setup/instructions-all/plan {} (team repositories left)
// then applies them in order; the outcome line's Undo puts every run back
// (newest first). `args.items` = the fixAll items of views/setup/left.js.

import { button } from '../../../shared/button.js';
import { markerShape } from '../../../shared/status.js';
import { esc, refusalHtml } from './common.js';
import { keptWordsOf, keptWordsLine } from './instructions-all.js';

const step = (k, html) => '<li>' + markerShape(k, 14) + '<span>' + html + '</span></li>';

export const flow = {
  id: 'fix-all',
  steps: null,
  init(t) {
    const items = t && t.args && Array.isArray(t.args.items) ? t.args.items : [];
    return { items, plans: [], loading: true, busy: false, error: null, team: Array.isArray(t && t.args && t.args.team) ? t.args.team : [] };
  },
  async load(st, api) {
    const plans = [];
    for (const it of st.items) {
      if (it.group === 'connect') {
        const j = await api.post('/api/setup/connect/plan', { harness: it.harness, role: 'knowledge' }).catch(() => null);
        plans.push({ kind: 'connect', label: it.title, harness: it.harness, j });
      } else if (it.group === 'skills') {
        const j = await api.post('/api/setup/connect/plan', { harnesses: [it.harness], role: 'build', parts: ['skills'] }).catch(() => null);
        plans.push({ kind: 'skills', label: it.title, harness: it.harness, j });
      }
    }
    if (st.items.some((i) => i.group === 'instructions')) {
      const j = await api.post('/api/setup/instructions-all/plan', {}).catch(() => null);
      plans.push({ kind: 'instructions', label: 'Agent instructions', j });
    }
    st.plans = plans; st.loading = false;
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    if (st.loading) return '<p class="su-card-s" aria-busy="true">Reading what changes…</p>';
    let n = 0;
    const groups = st.plans.map((p) => {
      const ok = p.j && p.j.ok !== false && p.j.token;
      if (p.kind === 'instructions') {
        const ws = ok ? (p.j.projects || []).filter((x) => (x.files || []).some((f) => f.writes)) : [];
        if (!ws.length) return '';
        n += st.items.filter((i) => i.group === 'instructions').length;
        return '<div class="su-group"><p class="su-group-h">Agent instructions <small>Update</small></p><ul class="su-steps">' +
          ws.map((x) => {
            const files = (x.files || []).filter((f) => f.writes);
            // M1: the person's own words each update keeps, shown here too (never only on the card).
            const kept = keptWordsOf(files).map((k) => ' · ' + esc(keptWordsLine(k))).join('');
            return step('update', '<b>' + esc(x.project) + '</b> · ' + esc(files.map((f) => f.name).join(' and ')) + kept);
          }).join('') + '</ul></div>';
      }
      if (!ok) return '<div class="su-group"><p class="su-group-h">' + esc(p.label) + ' <small>' + (p.kind === 'connect' ? 'Connect' : 'Update') + '</small></p>' +
        '<ul class="su-steps">' + step('needs-you', esc((p.j && p.j.words && p.j.words.simple) || 'Not in this run: open its own card.')) + '</ul></div>';
      n += 1;
      const rows = (p.j.items || []).filter((i) => i && (i.action === 'add' || i.action === 'update'))
        .map((i) => step('update', esc(String((i.words && i.words.simple) || i.display || 'A change').split(' — ')[0])));
      return '<div class="su-group"><p class="su-group-h">' + esc(p.label) + ' <small>' + (p.kind === 'connect' ? 'Connect' : 'Update') + '</small></p><ul class="su-steps">' + rows.join('') + '</ul></div>';
    }).join('');
    const team = st.team.length ? '<div class="su-group"><p class="su-group-h">Not in this run <small>they need your choice</small></p><ul class="su-steps">' +
      step('needs-you', '<b>' + esc(st.team.join('</b> and <b>')) + '</b> · shared with your team. Their card asks you.') + '</ul></div>' : '';
    st.n = n;
    return groups + team + (st.error ? refusalHtml(st.error, pro) : '') +
      '<div class="su-total"><p data-never-pro>' + esc(n ? n + ' of what is left. A copy of every file they touch is kept: one Undo puts all ' + n + ' back, for 30 days.' : 'Nothing here can be done in one press now.') + '</p>' +
      (n ? button({ kind: 'primary', label: st.busy ? 'Working…' : 'Fix these ' + n, id: 'su-fx-go', disabled: st.busy, attrs: { 'data-su-act': 'fx-apply' } }) : '') + '</div>';
  },
  async press(act, el, st, api) {
    if (act !== 'fx-apply' || st.busy) return;
    st.busy = true; st.error = null; api.render();
    const runIds = [];
    let done = 0; let failed = 0;
    for (const p of st.plans) {
      if (!p.j || p.j.ok === false || !p.j.token) continue;
      const url = p.kind === 'instructions' ? '/api/setup/instructions-all/apply' : '/api/setup/connect/apply';
      const j = await api.post(url, { token: p.j.token }).catch(() => null);
      if (!j || j.ok === false) { failed++; continue; }
      if (j.runId) runIds.push(j.runId);
      if (p.kind === 'instructions' && j.commit) api.commit(j.commit);
      if (p.kind === 'connect' && j.connected && j.connected[p.harness] === false) failed++; else done++;
    }
    st.busy = false;
    if (!runIds.length && failed) { st.error = { simple: 'Nothing was changed. Open each card to see why.' }; api.render(); return; }
    api.done({ text: 'Fixed ' + done + (done === 1 ? ' thing' : ' things') + ' on this computer' + (failed ? ' · ' + failed + ' did not finish: its card says why' : ''), runIds, kind: failed ? 'error' : 'ready' });
  },
};
