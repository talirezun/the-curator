// views/setup/flows/goals.js — "WHAT YOU CAME FOR" (v4.17.0, F; S2, p0).
//
// Four ticks (Your brain, Team's brain, Connect your AI agent, Agents' brain);
// Get started always counts. Stored per computer (PUT /goals), never synced;
// "Count the usual ones" goes back to the default (DELETE /goals). Changes
// only when the person presses here.

import { button } from '../../../shared/button.js';
import { GOALS, chosenGoals } from '../model.js';
import { esc, refusalHtml, mainActs, outcomeHtml } from './common.js';

export const flow = {
  id: 'goals',
  steps: null,
  init(t, ctx) { return { chosen: chosenGoals(ctx && ctx.overview), busy: false, error: null, outcome: null }; },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    if (st.outcome) return outcomeHtml(st.outcome.kind, st.outcome.text);
    return '<p class="su-lead">Tick what you came for. Setup counts these and walks you through them in order; the rest stays one press away under More.</p>' +
      '<div class="su-pick" role="group" aria-label="What you came for">' + GOALS.map((g) =>
        '<label class="su-opt"><input type="checkbox" class="cur-check" data-su-act="goal" data-su-value="' + esc(g.id) + '"' + (st.chosen.indexOf(g.id) !== -1 ? ' checked' : '') + '>' +
        '<b>' + esc(g.title) + '</b><span>' + esc(g.line) + '</span></label>').join('') + '</div>' +
      '<p class="su-line" data-never-pro>Counted on this computer only.</p>' +
      (st.error ? refusalHtml(st.error, pro) : '') +
      mainActs({ label: st.busy ? 'Saving…' : 'Continue', id: 'su-goals-save', attrs: { 'data-su-act': 'goals-save' }, disabled: st.busy }) +
      '<p class="su-acts">' + button({ kind: 'quiet', size: 'sm', label: 'Count the usual ones', id: 'su-goals-default', attrs: { 'data-su-act': 'goals-default' } }) + '</p>';
  },
  async press(act, el, st, api) {
    if (act === 'goal') {
      const id = el.getAttribute('data-su-value');
      st.chosen = el.checked ? Array.from(new Set(st.chosen.concat([id]))) : st.chosen.filter((x) => x !== id);
      return;
    }
    if (act !== 'goals-save' && act !== 'goals-default') return;
    st.busy = true; st.error = null; api.render();
    const j = act === 'goals-save' ? await api.put('/api/setup/connect/goals', { chosen: GOALS.map((g) => g.id).filter((g) => st.chosen.indexOf(g) !== -1) }).catch(() => null)
      : await api.del('/api/setup/connect/goals').catch(() => null);
    st.busy = false;
    if (!j || j.ok !== true) { st.error = j && j.words ? j.words : { simple: 'Those choices could not be saved.' }; api.render(); return; }
    api.changed({ section: 'get-started', item: 'goals', flow: 'goals' });
    api.finish({ section: 'get-started', outcome: { kind: 'ready', text: 'Setup now counts what you came for.' } });
  },
};
