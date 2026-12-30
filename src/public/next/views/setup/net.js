// views/setup/net.js — YOUR COMPUTERS AND GITHUB, DRAWN (v4.22.0; its own file since v4.24.0):
// a box per place, a line between them with its mark. PURE: strings only.

import { icon } from '../../shared/icons.js';
import { markerShape } from '../../shared/status.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** One place: its icon, its name, a line. `after` is trusted HTML. */
export const node = (ic, title, sub, cls, after) => '<div class="su-node' + (cls ? ' ' + cls : '') + '">' + icon(ic, { size: 20 }) + '<span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (after || '') + '</span></div>';
/** The line between two places, its mark, and its words for a screen reader. */
export const wire = (kind, word) => '<div class="su-wire' + (kind === 'off' || kind === 'needs-you' ? ' is-off' : '') + '"><span>' + markerShape(kind, 16) + '<span class="visually-hidden">' + esc(word) + '</span></span></div>';

/** The note for your agents is on this computer only: where it is, and what does not have it. `here`: this computer's name. */
export const notSentHtml = (here) => '<div class="su-net is-bare" role="group" aria-label="Where the note is">' + node('computer', here || 'This computer', 'changed here') + wire('needs-you', 'has not sent it yet to') +
  node('git', 'GitHub', 'doesn’t have it yet') + wire('off', 'so it is still missing on') + node('computer', 'Your other computers', 'get it from GitHub') + '</div>';

/** Remote-checked, only on this computer: This computer (lit) - - GitHub - - Your other computers. No amber. */
export const onlyHereNetHtml = () => '<div class="su-net is-bare is-way" role="group" aria-label="Where the instructions are">' +
  node('computer', 'This computer', '', 'is-lit') + wire('off', 'not yet on') +
  node('git', 'GitHub', '') + wire('off', 'not yet on') +
  node('computer', 'Your other computers', '') + '</div>';

/** Remote-checked, behind GitHub: GitHub (lit) - - This folder. No amber. */
export const behindNetHtml = () => '<div class="su-net is-bare is-way is-two" role="group" aria-label="Where the newer instructions are">' +
  node('git', 'GitHub', '', 'is-lit') + wire('off', 'is newer than') +
  node('folder', 'This folder', '') + '</div>';
