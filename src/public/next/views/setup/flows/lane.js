// views/setup/flows/lane.js — "KEEP YOUR COMPUTERS IN STEP" turned on again
// (v4.18.0). Opened ONLY by the Backup item's line "Keep your computers in
// step · Off" (Turn on…): the SAME consent card Add this computer asks
// (LANE_CARD, picture 05a) — the fast lane is never switched on without that
// explicit press. Writes only POST /api/sync/lane {on:true}. Turning it off
// is the Backup line's own quiet "Turn off" (wire.js lane-off): one control
// per action, nowhere else (G1).

import { LANE_CARD, laneCardHtml } from './add-computer.js';
import { outcomeHtml, refusalHtml } from './common.js';

export const flow = {
  id: 'lane',
  title: 'Backup', // the crumb; the card asks its own question (never said twice)
  steps: null,
  init() { return { lane: null, laneBusy: false, laneError: null, done: false }; },
  async load(st, api) {
    if (st.lane) return;
    const j = await api.get('/api/sync/lane').catch(() => null);
    st.lane = j && typeof j === 'object' && j.ok !== false && typeof j.on === 'boolean' ? j : { on: false };
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    // Already on (another screen turned it on): said once; its switch is the Backup line.
    if (st.done || (st.lane && st.lane.on === true)) return outcomeHtml('ready', LANE_CARD.done);
    return laneCardHtml(st, pro) + (st.laneError ? refusalHtml(st.laneError, pro) : '');
  },
  async press(act, el, st, api) {
    if (act === 'lane-no') { api.finish({ item: 'backup' }); return; }
    if (act !== 'lane-on' || st.laneBusy) return;
    st.laneBusy = true; st.laneError = null; api.render();
    const j = await api.post('/api/sync/lane', { on: true }).catch(() => null);
    st.laneBusy = false;
    if (!j || j.ok !== true) {
      st.laneError = j && j.error ? { simple: String(j.error) } : { simple: 'Your computers could not be kept in step just now. Nothing changed.' };
      api.render(); return;
    }
    st.lane = j; st.done = true;
    api.changed({ section: 'backup', item: 'backup', flow: 'lane' });
    api.finish({ item: 'backup', outcome: { kind: 'ready', text: LANE_CARD.done } });
  },
};
