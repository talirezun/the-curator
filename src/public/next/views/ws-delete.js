// views/ws-delete.js — the words of the press that deletes an agent's handoffs from an OLDER one (v4.24.1).
// The card itself is shared/delete-card.js (v4.26.0): one card for everything that goes to the Trash.
// DOM-free: an offline suite imports it in plain Node.

import { clipName } from '../shared/words.js';

/** The press under an OLDER handoff (v4.24.1): the same act takes every handoff of that name, so it says so. */
export function deleteAllPress(scope) {
  const n = clipName(scope);
  const whole = 'Delete all handoffs saved under “' + n.full + '” in this project';
  return { label: 'Delete all handoffs saved under “' + n.text + '”…', title: n.clipped ? whole : '', attrs: { 'aria-label': whole } };
}
