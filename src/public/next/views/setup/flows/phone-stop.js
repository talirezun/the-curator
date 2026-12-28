// views/setup/flows/phone-stop.js — Setup › Claude & ChatGPT › Remove: stop while saves wait (v4.25.0, T-F7).
//
// EXPENSIVE MISTAKE: a server deleted while the only copy of a saved text waits there, by a press that did not name the loss.
// Every guard below prevents that:
//   - isKnown && waiting === 0 || saves-older: only a known 0 or an older server (keeps nothing) shows the plain red button.
//   - store-asleep and silent Curator: no loss button — asleep wakes by itself, and an unreachable Curator cannot delete.
//   - saves-silent / switching / saves-no-key / unreadable answer: never treated as 0; shows notice, carries lose 'unknown' on explicit loss.
//   - heldBy: sends the person to the computer that fetched the saves, not local Backup.

import { notice } from '../../../shared/notice.js';
import { hhmm, isKnown } from './phone-saves.js';

export const STOP_CODES = new Set(['saves-wait', 'saves-silent', 'saves-no-key', 'store-asleep', 'switching']);
const AGAIN = { id: 'su-ph-stop-again', label: 'Try again', primary: true, attrs: { 'data-su-act': 'ph-stop-again' } };
const nOf = (s) => (Number.isSafeInteger(s.waiting) && s.waiting >= 0 ? s.waiting : null);
const upd = (st) => !!((st.check && st.check.ok && st.check.updateAvailable) || (st.status && st.status.updateAvailable === true));
const whyOf = (s) => { const t = s.wakesAt ? hhmm(s.wakesAt) : ''; return [s.words, s.fix].filter(Boolean).join(' ') + (t ? ' It wakes at ' + t + '.' : ''); };
const box = (tone, title, line, first, lose = null, label = '') => ({
  lose, label,
  html: notice({ tone, title, line, actions: lose === null ? [first] : [first, { id: 'su-ph-lose', label, danger: true, attrs: { 'data-su-act': 'ph-lose' } }] }),
});

/** Stop before Remove's red button: null when nothing waits, else { lose, label, html }. Pure. */
export function stopOf(st) {
  const s = st.saves;
  if (!s) return null;
  if ((isKnown(s) && s.waiting === 0) || s.code === 'saves-older') return null;
  const n = nOf(s), said = !!st.stopSaid;
  if ((isKnown(s) || s.code === 'saves-wait') && n > 0) {
    const one = n === 1, sv = n + (one ? ' save' : ' saves'), label = 'Remove and lose ' + sv;
    if (s.heldBy) {
      const who = typeof s.heldByName === 'string' && s.heldByName.trim() ? s.heldByName.trim() : 'Another computer';
      return box('attention', sv + (one ? ' is' : ' are') + ' only on your server', who + ' fetched some. They are not in your backup yet. Open The Curator there and press Back up now, then try again.' + (said ? ' Saving is off now.' : ''), AGAIN, n, label);
    }
    const line = said && (s.words || s.fix) ? [s.words, s.fix].filter(Boolean).join(' ') : 'Bring ' + (one ? 'it' : 'them') + ' home first: press Back up now, then come back here.';
    return box('attention', sv + (one ? ' is' : ' are') + ' only on your server', line, { id: 'su-ph-stop-backup', label: 'Open Backup', primary: true, attrs: { 'data-su-act': 'ph-stop-backup' } }, n, label);
  }
  if (s.code === 'store-asleep') return box('attention', 'Your server is asleep', whyOf(s), AGAIN);
  if (s.code === 'saves-no-key') {
    const u = upd(st);
    const line = said && (s.words || s.fix) ? [s.words, s.fix].filter(Boolean).join(' ') : 'Only the computer that shows the pairing codes can ask. Remove it there, or get the codes here first.';
    return box('attention', 'This computer cannot see whether saves wait', line, { id: 'su-ph-stop-key', label: u ? 'Update my server' : 'Show codes here instead', primary: true, attrs: { 'data-su-act': u ? 'ph-update' : 'ph-move' } }, 'unknown', 'Remove and lose what waits');
  }
  if (s.ok === false && !s.code) return box('error', 'The Curator did not answer.', '', AGAIN);
  const last = n !== null ? 'When last asked: ' + n + '.' : '';
  if (s.code === 'switching') return box('error', 'Your new server is not reached yet', [s.words, s.fix, last].filter(Boolean).join(' '), AGAIN, 'unknown', 'Remove and lose what waits');
  const line = said && (s.words || s.fix) ? [s.words, s.fix, last].filter(Boolean).join(' ') : ['Nobody can say how many saves wait there.', last].filter(Boolean).join(' ');
  return box('error', 'Your server did not answer', line, AGAIN, 'unknown', 'Remove and lose what waits');
}
