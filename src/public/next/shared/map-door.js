/**
 * shared/map-door.js — v4.24.1 (owner, 2026-12-24): THE DOOR TO THE MAP, one sign and one name on every page that has a
 * brain on it: a domain, a Shared Brain's copy, Home's ask box, Pro's Home. The press opens Ask in that domain with its
 * whole map at full size (views/chat/map.js, `visit`); nothing is asked and nothing is sent to a model. "Back to …" on
 * the map returns to the page the press came from.
 *
 * DOM-free but for that one kept value; the press is map-door-wire.js's. Nothing of the map is loaded or read before the press: whether the map is switched off is what this browser kept from
 * the last reading of the setting (Ask reads it again and says so itself when the map turns out to be off).
 */
import { button } from './button.js';
import { MAP, OFF_LINE, OFF_ACTION, MAP_TIP } from './constellation/model.js';

/** What Ask and Settings keep in this browser of the map's setting. */
export const MAP_SETTING_KEY = 'curator-next-map-setting-v1';
export function mapIsOff() {
  try { const s = JSON.parse(localStorage.getItem(MAP_SETTING_KEY) || 'null'); return !!s && s.mode === 'off'; } catch { return false; }
}

/**
 * @param {{ domain: string, view: string, id: string, name?: string, brain?: string, not?: string }} o
 *   `view`: the page it stands on, where "Back to …" returns (`brain`: which Shared Brain's page, by its connection);
 *   `name`: what that page calls the brain, for the words "Back to …" (Home has none: "Back to Home");
 *   `not`: why there is no map yet ("add a source first"): the door stands, says it, and cannot be pressed.
 */
export function mapDoorHtml({ domain, view, id, name = '', brain = '', not = '', off = mapIsOff() }) {
  const no = !off && not;
  return button({ kind: 'secondary', icon: 'you', id, label: off ? OFF_LINE : no ? MAP + ' · ' + not : MAP, disabled: !!no,
    title: off ? OFF_ACTION : no ? MAP_TIP + ' · ' + not : MAP_TIP,
    attrs: off ? { 'data-open-map-off': '' } : { 'data-open-map': domain, 'data-map-from': view, ...(name ? { 'data-map-name': name } : {}), ...(brain ? { 'data-map-brain': brain } : {}) } });
}
