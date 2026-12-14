// views/setup/flows/lane.js — "KEEP YOUR COMPUTERS IN STEP" turned on again
// (v4.18.0). Opened ONLY by the Backup item's line "Keep your computers in
// step · Off" (Turn on…): the SAME consent card Add this computer asks
// (LANE_CARD, picture 05a) — the fast lane is never switched on without that
// explicit press. Writes only POST /api/sync/lane {on:true}. Turning it off
// is the Backup line's own quiet "Turn off" (wire.js lane-off): one control
// per action, nowhere else (G1).
//
// v4.18.0 audit M4/M5: the SAME line, when the lane is on but stopped, says
// so ("Needs you") and opens this flow on its FIX screen: the plain sentence
// (LANE_TROUBLE, one wording with the line) and ONE press —
//   · identity conflict → "Check" reads GitHub's copy (GET /api/sync/lane/restart);
//     only when it holds nothing this computer lacks does "Restart from this
//     computer" appear (POST …/restart {confirm: the checked snapshot}); a real
//     second writer is refused and nothing changes;
//   · every other stop → "Try again" (POST /api/sync/lane {on:true}: clears the
//     pause and asks git again).

import { LANE_CARD, laneCardHtml } from './add-computer.js';
import { outcomeHtml, refusalHtml, mainActs, esc } from './common.js';
import { LANE_TROUBLE } from '../../../shared/words.js';

/** The lane's stop, or null (off, ok, or unread). Pure. */
export function laneStop(lane) {
  return lane && lane.on === true && typeof lane.state === 'string' && lane.state !== 'ok' && lane.state !== 'off' ? (LANE_TROUBLE[lane.state] ? lane.state : 'refused') : null;
}
export const RESTART_WORDS = Object.freeze({
  safe: 'GitHub’s copy holds nothing this computer lacks: no other computer has written under this computer’s name. Restarting makes this computer’s handoffs the fast lane’s new start; nothing anyone sent is lost.',
  done: 'The fast lane runs again. Handoffs reach your other computers within about 2 minutes.',
  retried: 'Trying again. If it stops again, this line says why.',
});

export const flow = {
  id: 'lane',
  title: 'Backup', // the crumb; the card asks its own question (never said twice)
  steps: null,
  init() { return { lane: null, laneBusy: false, laneError: null, done: false, preview: null }; },
  async load(st, api) {
    if (st.lane) return;
    const j = await api.get('/api/sync/lane').catch(() => null);
    st.lane = j && typeof j === 'object' && j.ok !== false && typeof j.on === 'boolean' ? j : { on: false };
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const stop = !st.done ? laneStop(st.lane) : null;
    if (stop) {
      const t = LANE_TROUBLE[stop];
      const err = st.laneError ? refusalHtml(st.laneError, pro) : '';
      if (stop === 'identity-conflict') {
        const pv = st.preview;
        if (pv && pv.safe === true) {
          return '<p class="su-line" data-never-pro>' + esc(t.simple) + '</p>' + outcomeHtml('ready', RESTART_WORDS.safe) + err +
            mainActs({ label: st.laneBusy ? 'Restarting…' : 'Restart from this computer', id: 'su-lane-restart', disabled: !!st.laneBusy, attrs: { 'data-su-act': 'lane-restart' } }, { label: 'Not now', id: 'su-lane-no', act: 'lane-no' });
        }
        return '<p class="su-line" data-never-pro>' + esc(t.simple) + '</p>' + err +
          mainActs({ label: st.laneBusy ? 'Checking…' : 'Check', id: 'su-lane-check', disabled: !!st.laneBusy, attrs: { 'data-su-act': 'lane-check' } }, { label: 'Not now', id: 'su-lane-no', act: 'lane-no' });
      }
      const why = st.lane && st.lane.detail && typeof st.lane.detail.why === 'string' && stop !== 'git-too-old' ? ' ' + st.lane.detail.why : '';
      return '<p class="su-line" data-never-pro>' + esc(t.simple + why) + '</p>' + err +
        mainActs({ label: st.laneBusy ? 'Trying again…' : 'Try again', id: 'su-lane-retry', disabled: !!st.laneBusy, attrs: { 'data-su-act': 'lane-retry' } }, { label: 'Not now', id: 'su-lane-no', act: 'lane-no' });
    }
    // Already on (another screen turned it on): said once; its switch is the Backup line.
    if (st.done || (st.lane && st.lane.on === true)) return outcomeHtml('ready', LANE_CARD.done);
    return laneCardHtml(st, pro) + (st.laneError ? refusalHtml(st.laneError, pro) : '');
  },
  async press(act, el, st, api) {
    if (act === 'lane-no') { api.finish({ item: 'backup' }); return; }
    if ((act === 'lane-check' || act === 'lane-restart' || act === 'lane-retry') && st.laneBusy) return;
    if (act === 'lane-check') {
      st.laneBusy = true; st.laneError = null; api.render();
      const j = await api.get('/api/sync/lane/restart').catch(() => null);
      st.laneBusy = false;
      if (!j || j.ok !== true) { st.laneError = { simple: j && j.error ? String(j.error) : 'It could not be checked just now. Nothing changed.' }; api.render(); return; }
      st.preview = { tip: j.tip || null, safe: j.safe === true };
      if (!st.preview.safe) st.laneError = { simple: j.error ? String(j.error) : 'Another computer really is sending as this one. Nothing was changed.' };
      api.render(); return;
    }
    if (act === 'lane-restart') {
      if (!st.preview || st.preview.safe !== true) return;
      st.laneBusy = true; st.laneError = null; api.render();
      const j = await api.post('/api/sync/lane/restart', { confirm: st.preview.tip }).catch(() => null);
      st.laneBusy = false;
      if (!j || j.ok !== true) { st.preview = null; st.laneError = { simple: j && j.error ? String(j.error) : 'It could not be restarted just now. Nothing changed.' }; api.render(); return; }
      st.lane = j; st.done = true;
      api.changed({ section: 'backup', item: 'backup', flow: 'lane' });
      api.finish({ item: 'backup', outcome: { kind: 'ready', text: RESTART_WORDS.done } });
      return;
    }
    if (act === 'lane-retry') {
      st.laneBusy = true; st.laneError = null; api.render();
      const j = await api.post('/api/sync/lane', { on: true }).catch(() => null);
      st.laneBusy = false;
      if (!j || j.ok !== true) { st.laneError = { simple: j && j.error ? String(j.error) : 'It could not try again just now. Nothing changed.' }; api.render(); return; }
      st.lane = j; st.done = true;
      api.changed({ section: 'backup', item: 'backup', flow: 'lane' });
      api.finish({ item: 'backup', outcome: { kind: 'ready', text: RESTART_WORDS.retried } });
      return;
    }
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
