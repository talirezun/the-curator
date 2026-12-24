/**
 * shared/map-door-wire.js — v4.24.1: the press on a Map door (shared/map-door.js draws it), and the way back. Loaded
 * once, with Ask (views/chat.js).
 */
import * as shell from '../app.js';
import { BRAINS, RAIL_HOME } from './brains.js';

/** The page a view id stands for, as "Back to …" says it. */
const PLACE = Object.freeze({ home: RAIL_HOME.rail, domains: BRAINS.you.rail, shared: BRAINS.team.rail });

/** Open the whole map of one domain. `from`: { view, id, brain } to come back to. */
export function goToMap(domain, from) {
  shell.requestChatScope(domain, { map: { view: from.view, id: from.id || null, brain: from.brain || null, label: 'Back to ' + (PLACE[from.view] || RAIL_HOME.rail) } });
  shell.navigate('chat');
}

/** Back from the map: the page, then the door that was pressed. */
export async function leaveMap(back) {
  // Team's brain opens its list on every visit; the one Shared Brain is asked for by name (loaded here: that page draws this door)
  if (back.view === 'shared' && back.brain) (await import('../views/shared.js')).goToTeamBrain(back.brain);
  else shell.navigate(back.view);
  shell.afterViewMount(() => {
    let n = 0;
    const find = () => { const el = back.id && document.getElementById(back.id); if (el) el.focus({ preventScroll: true }); else if (++n < 20) setTimeout(find, 50); };
    find();
  });
}

/** One listener for every door (a page's repaint needs no wiring). */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-map-door],[data-map-door-off]') : null;
    if (!b || b.disabled) return;
    if (b.hasAttribute('data-map-door-off')) { shell.requestSettingsSection('map'); shell.navigate('settings'); return; }
    goToMap(b.getAttribute('data-map-door'), { view: b.getAttribute('data-map-from'), id: b.id, brain: b.getAttribute('data-map-brain') });
  });
}
