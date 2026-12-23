// views/setup/proof/model.js: "TRY IT", with the answer (v4.24.0). A sentence to paste into the agent that was just
// connected, and what The Curator saw of it. Words and looks; DOM-FREE.
import { button } from '../../../shared/button.js';
import { markerShape } from '../../../shared/status.js';
import { fmtAge } from '../../../shared/format.js';
import { rowName } from '../../../shared/agent-name.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const SENTENCE = 'Look into my second brain with The Curator and tell me in three sentences what it holds.';
export const STOP_AFTER_MS = 10 * 60 * 1000;
/** Every 2 seconds for two minutes, then every 6. */
export const lookIn = (waited) => (waited < 120000 ? 2000 : 6000);
const what = (p) => (p.project ? 'the project ' + p.project : p.domain ? 'the domain ' + p.domain : 'your brain');

/** What is true now, in one line. Never "it works" without a reading that says so. → { kind, text } */
export function proofLine(p, label, { ended = false, now = Date.now() } = {}) {
  const s = p && p.state;
  if (s === 'read') return { kind: 'ready', text: label + ([null, 'just now'].includes(fmtAge(p.at, now)) ? ' just read ' + what(p) : ' read ' + what(p) + ' · ' + fmtAge(p.at, now)) };
  if (s === 'called') return { kind: ended ? 'waiting' : 'working', text: label + ' is connected. It has not read anything yet.' };
  if (s === 'refused') return { kind: 'error', text: label + ' asked, and The Curator could not answer. Ask it to try again.' };
  if (s === 'unread') return { kind: 'unknown', text: 'The Curator could not read its own log just now.' };
  if (ended) return { kind: 'waiting', text: 'Nothing came from ' + label + ' in 10 minutes. Quit and reopen it, then paste the sentence into a new conversation.' };
  if (p && p.someoneElse) return { kind: 'working', text: 'An agent just asked, but it did not say which one it is. Still waiting for ' + label + '.' };
  return { kind: 'working', text: 'Waiting for ' + label + '…' };
}

/** s = { harness, label, proof, ended, now } */
export function proofHtml(s) {
  const l = proofLine(s.proof, s.label, s);
  return '<h3 class="pf-h">See that it works</h3><p class="pf-how">Quit and reopen ' + esc(s.label) + ', then paste this into a new conversation:</p>'
    + '<div class="pf-say"><q>' + esc(SENTENCE) + '</q>' + button({ kind: 'secondary', size: 'sm', label: 'Copy', icon: 'copy', id: 'pf-copy-' + s.harness, attrs: { 'data-pf': 'copy', 'aria-label': 'Copy the sentence' } }) + '</div>'
    + '<p class="pf-state is-' + l.kind + '" aria-live="polite" data-pf-state="' + ((s.proof && s.proof.state) || 'nothing') + '"><span class="pf-mk">' + markerShape(l.kind === 'working' ? 'waiting' : l.kind) + '</span><span>' + esc(l.text) + '</span>'
    + (s.ended && (!s.proof || s.proof.state !== 'read') ? ' ' + button({ kind: 'quiet', size: 'sm', label: 'Look again', id: 'pf-again-' + s.harness, attrs: { 'data-pf': 'again' } }) : '') + '</p>';
}
/** The place on a page: views/setup/proof/wire.js fills it and looks only while it is on screen. */
export const proofSlot = (harness, label = rowName(harness)) => '<section class="pf" data-agent-proof="' + esc(harness) + '" data-proof-label="' + esc(label) + '" data-morph-owned="" aria-label="See that it works"></section>';
