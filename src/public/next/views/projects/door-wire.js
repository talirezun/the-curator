// views/projects/door-wire.js — v4.17.0 (package P1, integration): the ONE
// listener that hands a door's press (views/projects/doors.js
// `data-setup-door`) to Setup.
//
// Contract §3.8: every page calls ONLY `openSetupAt({section, item?, flow?,
// step?, args?, from?})` (views/setup/wire.js, package F). The press's own
// element id is passed as `from`, so closing Setup returns focus to the door.
// The tray's deep link (`curator:open-setup`) is heard by views/setup/wire.js
// itself (bound at boot by initSetup), never here.

import { openSetupAt as setupOpenAt } from '../setup/wire.js';
import { closeReader } from '../../app.js';
import { wireContinue } from './continue/wire.js';
import { wireAgentUse } from './agent-use.js';
import { wireDayDoor } from './day/door.js';

/** Open Setup at a target (the §3.8 door). Never throws. */
export function openSetupAt(target) {
  const t = target && typeof target === 'object' ? target : { section: 'agents-brain' };
  try {
    Promise.resolve(setupOpenAt(t)).catch((err) => { try { console.error('[setup door] could not open Setup', err); } catch { /* no console */ } });
  } catch (err) {
    try { console.error('[setup door] could not open Setup', err); } catch { /* no console */ }
  }
}

// `var`, without a value: this module and the pages import each other in a circle, so a page may call wireSetupDoors()
// before this line has run. A `let` then stopped the whole app from starting (scripts/test-app-starts.js).
var bound;
/** Bind once, at the document: any `[data-setup-door]` press opens Setup there. */
export function wireSetupDoors() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
  wireContinue();
  wireAgentUse();
  wireDayDoor();
  document.addEventListener('click', (e) => {
    const el = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-setup-door]') : null;
    if (!el) return;
    let t = null;
    try { t = JSON.parse(el.getAttribute('data-setup-door') || 'null'); } catch { t = null; }
    if (!t || typeof t !== 'object') return;
    // The need's own words (doors.js needSaid), for Setup's first line.
    let said = null;
    try { said = JSON.parse(el.getAttribute('data-setup-need') || 'null'); } catch { said = null; }
    if (said && typeof said === 'object') t = { ...t, need: { ...(t.need || {}), title: said.title, line: said.line } };
    e.preventDefault();
    if (!el.id) el.id = 'setup-door-' + Math.random().toString(36).slice(2, 8);
    // v4.17.1 final gates (e2e-projects): a door inside the right-side reader (a drawer) would
    // open Setup UNDER that drawer, its card covered and unpressable — the drawer closes first,
    // and focus comes back to Setup's rail entry on close (the door itself is gone with the drawer).
    if (typeof el.closest === 'function' && el.closest('#reader-root')) {
      try { closeReader(); } catch { /* the shell refused: Setup still opens */ }
      openSetupAt({ ...t, from: 'rail-setup' });
      return;
    }
    openSetupAt({ ...t, from: el.id });
  });
}
