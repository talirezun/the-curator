// views/projects/pictures/travels.js — PRO'S PROJECT PAGE: HOW IT TRAVELS (v4.17.0 to v4.22.0; back in v4.24.0): this
// computer, the others, and the ways between them, from GET /api/setup/connect/travel, which the page reads anyway.
// The picture is shared/travel.js's. DOM-FREE.

import { button } from '../../../shared/button.js';
import { travelHtml } from '../../../shared/travel.js';

/** The whole picture. '' until the page has the reading. */
export function howItTravelsHtml(model) { return model ? travelHtml(model, { pro: true }) : ''; }

/** One quiet press that opens it on the right, for a page that has a plan (its first picture says who and where). */
export function travelPress(model) {
  return model ? button({ kind: 'quiet', size: 'sm', label: 'How it travels', icon: 'curator', id: 'prj-travel-open', attrs: { 'data-kit-row-open': 'travel', 'aria-haspopup': 'dialog' } }) : '';
}
