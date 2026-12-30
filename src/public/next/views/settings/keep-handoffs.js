// views/settings/keep-handoffs.js — Settings › General › "Keep every handoff in full" (v4.24.1; the owner's switch, on from
// the start, this computer only). `keepRowHtml` is DOM-free; `wireKeepHandoffs` reads the setting at each visit and answers
// a press.
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { segmented, wireSegmented } from '../../shared/tabs.js';

export const KEEP_TITLE = 'Keep every handoff in full';
/** s = { keep: true|false|null (the settings file cannot be read), loaded, failed (the reading), error } */
export function keepRowHtml(s) {
  const words = s.failed ? 'This computer’s setting could not be read. Open Settings again.' : !s.loaded ? 'Reading this computer’s setting…' : s.keep === null ? 'The settings file cannot be read, so nothing is kept.' : s.keep
    ? 'One file for each day and agent, in your knowledge folder and your backup' : 'Only an agent’s last two handoffs stay in full. What is kept already stays.';
  return '<div class="kit-set" data-stg-keep>' + row({ title: KEEP_TITLE, meta: words, wrapMeta: true,
    // Not known: no choice is drawn as chosen, so none is drawn.
    control: !s.loaded || s.keep === null ? '' : segmented({ id: 'stg-keep-choice', label: KEEP_TITLE, active: s.keep ? 'on' : 'off', items: [{ id: 'on', label: 'Keep all' }, { id: 'off', label: 'Latest only' }] }) })
    + (s.error ? notice({ tone: 'error', title: 'Nothing was changed', line: s.error, ok: { matter: 'not-done', done: () => { s.error = ''; } } }) : '') + '</div>';
}
export const keepState = { keep: null, loaded: false, error: '' };
export function wireKeepHandoffs(root) {
  const host = root && root.querySelector ? root.querySelector('#stg-keep-host') : null;
  if (!host || host.getAttribute('data-wired') === '1') return;
  host.setAttribute('data-wired', '1');
  const paint = () => { if (host.isConnected) host.innerHTML = keepRowHtml(keepState); };
  let busy = false;
  wireSegmented(host, async (choice) => {
    const keep = choice === 'on';
    if (busy || !keepState.loaded || keepState.keep === null) { paint(); return; }
    busy = true; keepState.error = '';
    let j = null; let good = false;
    try { const r = await fetch('/api/config/keep-handoffs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keep }) }); good = r.ok; j = await r.json().catch(() => null); } catch { j = null; }
    if (good && j && typeof j.keep === 'boolean') keepState.keep = j.keep; else keepState.error = (j && j.error) || 'The choice could not be saved on this computer. Try again.';
    busy = false; paint();
    const again = host.querySelector('[data-kit-seg="' + (keepState.keep ? 'on' : 'off') + '"]'); if (again) again.focus({ preventScroll: true });
  });
  fetch('/api/config/keep-handoffs').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { Object.assign(keepState, j ? { keep: typeof j.keep === 'boolean' ? j.keep : null, loaded: true, failed: false } : { failed: !keepState.loaded }); paint(); });
}
